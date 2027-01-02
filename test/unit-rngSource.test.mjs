import assert from 'assert/strict'
import fs from 'fs'
import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import { sample } from 'simple-statistics'
import * as ws from '../src/WStatistic.mjs'
import codeOnly from './tools/codeOnly.mjs'


//規則帳本 R1〈使用端回呼之失敗〉之 opt.rng: 拋錯、回傳值非 [0, 1) 之數(含非同步函數之 Promise)皆拋固定訊息, 且不留未處理之拒絕; 檢查只有一份(src/core/rng.mjs)
describe(`unit-rngSource 自給之亂數函數(R1)`, function() {

    let MSG = 'invalid opt.rng: must be a function that returns numbers within [0, 1)'
    let rates = [0.02, 0.1, 0.05, 0, 0.2, 0.08]
    let x = Array.from({ length: 60 }, (_, i) => ((i * 37) % 11) / 10 - 0.45)
    let series = [{ value: Array.from({ length: 30 }, (_, i) => ((i * 7) % 10) / 10), lo: 0, hi: 30 }]

    //USES, 收 opt.rng 之全部函數(由末案之掃描核對)
    let USES = {
        clusterPropCI: (rng) => ws.clusterPropCI(rates, { count: 20, rng }),
        makeShifts: (rng) => ws.makeShifts(1000, { count: 5, rng }),
        makeSurrogatePanel: (rng) => ws.makeSurrogatePanel({ rho: 0.3, phiC: 0.5, psi: [0.2] }, series, { rng }),
        signFlipMaxZ: (rng) => ws.signFlipMaxZ([x], 5, { count: 20, rng }),
    }

    //rejectionsOf, 執行 f 期間與其後兩輪事件迴圈內未處理之拒絕
    let rejectionsOf = async (f) => {
        let got = []
        let on = (reason) => got.push(reason)
        process.on('unhandledRejection', on)
        try {
            f()
            for (let i = 0; i < 3; i++) {
                await new Promise((resolve) => setImmediate(resolve))
            }
        }
        finally {
            process.off('unhandledRejection', on)
        }
        return got
    }

    it(`前提: 拒絕而無人承接者, 本檔之收集器收得到`, async function() {
        let got = await rejectionsOf(() => {
            Promise.reject(new Error('probe')).finally(() => {})
        })
        assert.ok(got.length > 0)
    })

    it(`非同步之亂數函數失敗: 只拋固定訊息, 不留未處理之拒絕`, async function() {
        let secret = () => new Error('SECRET-rng')
        let kinds = {
            'async 函數拋錯': () => async () => {
                throw secret()
            },
            '回傳已拒絕之 Promise': () => () => Promise.reject(secret()),
            '以 null 拒絕': () => () => Promise.reject(null), //eslint-disable-line prefer-promise-reject-errors
            '其後才拒絕': () => () => new Promise((resolve, reject) => setImmediate(() => reject(secret()))),
            '前三次正常, 第四次拒絕': () => {
                let k = 0
                return () => (++k > 3 ? Promise.reject(secret()) : 0.3)
            },
        }
        for (let [name, call] of Object.entries(USES)) {
            for (let [kind, mk] of Object.entries(kinds)) {
                let got = await rejectionsOf(() => {
                    assert.throws(() => call(mk()), { name: 'Error', message: MSG }, `${name} ${kind}`)
                })
                assert.equal(got.length, 0, `${name} ${kind}: 未處理之拒絕`)
            }
        }
    })

    it(`拋錯、非 [0, 1) 之數、非數之值皆拋固定訊息; 只有 then 之物件不被執行`, function() {
        let run = 0
        let revoked = Proxy.revocable({}, {})
        revoked.revoke()
        let bads = [1, -0.25, NaN, Infinity, '0.5', null, undefined, true, {}, [0.5], 5n, Symbol('s'), () => 0.5, revoked.proxy, Promise.resolve(0.5),
            {
                then: () => {
                    run++
                },
            },
            {
                get then() {
                    throw new Error('SECRET-then')
                },
            },
        ]
        for (let [name, call] of Object.entries(USES)) {
            for (let [i, v] of bads.entries()) {
                assert.throws(() => call(() => v), { name: 'Error', message: MSG }, `${name} #${i}`)
            }
            assert.throws(() => call(() => {
                throw new Error('SECRET-throw')
            }), { name: 'Error', message: MSG }, `${name} 拋錯`)
        }
        assert.equal(run, 0)
    })

    it(`有效之值照用: 0 與小於 1 之最大數皆收, 結果同直接以該亂數源計算`, function() {
        for (let u of [0, 1 - 2 ** -53]) {
            assert.equal(ws.makeShifts(1000, { count: 5, rng: () => u }).length, 5)
        }
        let cand = Array.from({ length: 999 }, (_, i) => i + 1)
        let want = (gen) => sample(cand, 50, gen).sort((a, b) => a - b)
        for (let seed of [1, 7, 4294967295]) {
            assert.deepEqual(ws.makeShifts(1000, { count: 50, seed }), want(pseudoRandom(seed, true)), `seed ${seed}`)
            assert.deepEqual(ws.makeShifts(1000, { count: 50, rng: pseudoRandom(seed, true) }), want(pseudoRandom(seed, true)), `rng ${seed}`)
        }
        assert.deepEqual(ws.makeShifts(1000, { count: 50 }), want(pseudoRandom(1, true)), '未給種子即 1')
    })

    it(`守門: 讀 opt.rng 之函數皆經 core/rng.mjs, 其外不另寫檢查`, function() {
        let files = fs.readdirSync('./src').filter((n) => n.endsWith('.mjs')).concat(fs.readdirSync('./src/core').map((n) => `core/${n}`))
        assert.ok(files.length >= 60, `前提: 掃 ${files.length} 檔`)
        let textOf = (f) => fs.readFileSync(`./src/${f}`, 'utf8')
        let readers = files.filter((f) => /rd\.\w+\('rng'/.test(textOf(f)))
        assert.deepEqual(readers.map((f) => f.replace('.mjs', '')).sort(), Object.keys(USES).sort())
        for (let f of readers) {
            assert.ok(/\buniformOf\(seed, rng\)/.test(codeOnly(textOf(f))), `${f} 應用 uniformOf`)
        }
        assert.deepEqual(files.filter((f) => /\bpseudoRandom\b/.test(codeOnly(textOf(f)))), ['core/rng.mjs'])
    })

})
