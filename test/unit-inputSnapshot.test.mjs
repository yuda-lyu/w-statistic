import assert from 'assert/strict'
import fs from 'fs'
import * as ws from '../src/WStatistic.mjs'
import codeOnly from './tools/codeOnly.mjs'


//規則帳本 R28(輸入於呼叫當下讀畢): 回 Promise 之函數於第一次 await 之前讀畢資料陣列與 opt, 其後呼叫端改動兩者不影響該次結果


//CALLS, 內部有 await 之匯出函數全集(由盤點案列舉): [呼叫, 該函數可用之 opt]
let CALLS = {
    arrAverageWithNormCI: [(a) => ws.arrAverageWithNormCI(a, 0.95), {}],
    arrAverageWithLogNormCI: [(a) => ws.arrAverageWithLogNormCI(a, 0.95), {}],
    arrGammaFit: [(a, o) => ws.arrGammaFit(a, o), { n: 6, min: 1, max: 60, shape0: 2, scale0: 9 }],
    arrGammaHist: [(a, o) => ws.arrGammaHist(a, o), { n: 6, nCurve: 5, min: 1, max: 60 }],
    arrGammaInv: [(a, o) => ws.arrGammaInv(a, 0.5, o), { n: 6, min: 1, max: 60 }],
    arrLogNormHist: [(a, o) => ws.arrLogNormHist(a, o), { n: 6, nCurve: 5, min: 1, max: 60 }],
    arrLogNormInv: [(a) => ws.arrLogNormInv(a, 0.5), {}],
    arrNormHist: [(a, o) => ws.arrNormHist(a, o), { n: 6, nCurve: 5, min: 1, max: 60 }],
    histGen: [(a, o) => ws.histGen(a, async (p) => p.curveX.map((x) => x * 2), o), { n: 6, nCurve: 5, min: 1, max: 60 }],
}

//不讀資料陣列或 opt 之 async 函數, 或函數內無 await 者
let NO_AWAIT = ['arrNormInv', 'sampleRandom', 'studentTInv']


describe(`unit-inputSnapshot 輸入於呼叫當下讀畢(R28)`, function() {

    let base = [12, 36, 9, 13, 6, 17, 7, 12, 31, 57, 44, 32]

    it(`盤點: async 之匯出函數皆在本檔之表; 內部無 await 者確無 await`, function() {
        let names = []
        let noAwait = []
        for (let f of fs.readdirSync('./src').filter((n) => n.endsWith('.mjs') && n !== 'WStatistic.mjs')) {
            let code = codeOnly(fs.readFileSync(`./src/${f}`, 'utf8'))
            let m = /\basync function (\w+)\(/.exec(code)
            if (m) {
                names.push(m[1])
                if (!/\bawait\b/.test(code)) {
                    noAwait.push(m[1])
                }
            }
        }
        assert.deepEqual(names.sort(), [...Object.keys(CALLS), ...NO_AWAIT].sort())
        assert.deepEqual(noAwait.sort(), NO_AWAIT)
    })

    it(`呼叫後清空、增加、改寫資料陣列, 結果與未改動者相同`, async function() {
        for (let [name, [call, opt]] of Object.entries(CALLS)) {
            let want = await call([...base], { ...opt })
            for (let [kind, change] of [
                ['清空', (a) => a.splice(0)],
                ['增加', (a) => a.push(1000)],
                ['改寫', (a) => a.fill(-1)],
            ]) {
                let a = [...base]
                let p = call(a, { ...opt })
                change(a)
                assert.deepEqual(await p, want, `${name} ${kind}`)
            }
        }
    })

    it(`呼叫後增加、改寫(含改為無效值)、刪除 opt 之鍵, 結果與未改動者相同`, async function() {
        for (let [name, [call, opt]] of Object.entries(CALLS).filter(([, [, o]]) => Object.keys(o).length > 0)) {
            let want = await call([...base], { ...opt })
            for (let [kind, change] of [
                ['增加 dx', (o) => Object.assign(o, { dx: 7 })],
                ['改 n', (o) => Object.assign(o, { n: 9 })],
                ['改 nCurve', (o) => Object.assign(o, { nCurve: 9 })],
                ['n 改無效', (o) => Object.assign(o, { n: 0 })],
                ['nCurve 改無效', (o) => Object.assign(o, { nCurve: 'x' })],
                ['刪除全部', (o) => Object.keys(o).forEach((k) => delete o[k])],
            ]) {
                let o = { ...opt }
                let p = call([...base], o)
                change(o)
                assert.deepEqual(await p, want, `${name} ${kind}`)
            }
        }
    })

    it(`呼叫當下未給之鍵, 呼叫後才加上者不生效`, async function() {
        for (let [name, [call, opt]] of Object.entries(CALLS).filter(([, [, o]]) => Object.keys(o).length > 0)) {
            let want = await call([...base], {})
            for (let key of [...Object.keys(opt), 'dx']) {
                let o = {}
                let p = call([...base], o)
                o[key] = key === 'dx' ? 7 : opt[key]
                assert.deepEqual(await p, want, `${name} 後加 ${key}`)
            }
        }
    })

    it(`arrLogNormHist、arrGammaHist 之 opt 每鍵只讀一次(存取器每次回不同值時, 檢查與使用為同一值)`, async function() {
        for (let name of ['arrLogNormHist', 'arrGammaHist']) {
            let [call, opt] = CALLS[name]
            let want = await call([...base], { ...opt })
            let cnt = {}
            let o = {}
            for (let k of Object.keys(opt)) {
                Object.defineProperty(o, k, {
                    enumerable: true,
                    get() {
                        cnt[k] = (cnt[k] || 0) + 1
                        return opt[k] + cnt[k] - 1
                    },
                })
            }
            assert.deepEqual(await call([...base], o), want, name)
            assert.deepEqual(cnt, { n: 1, nCurve: 1, min: 1, max: 1 }, name)
        }
    })

    it(`arrLogNormHist、arrGammaHist 之檢查次序與訊息不變: 資料之型別、opt 本身、n、資料之有效性, 再 nCurve`, async function() {
        let msgOf = async (f) => {
            try {
                await f()
            }
            catch (e) {
                assert.ok(e instanceof Error)
                return e.message
            }
            return 'resolved'
        }
        let N = 'invalid opt.n: must be a positive integer'
        let C = 'invalid opt.nCurve: must be a positive integer'
        let O = 'invalid opt: must be a readable object'
        for (let f of [ws.arrLogNormHist, ws.arrGammaHist]) {
            assert.equal(await msgOf(() => f('x', 5)), 'arr is not an array')
            assert.equal(await msgOf(() => f([], 5)), 'arr is not an effective array')
            assert.equal(await msgOf(() => f(['x'], 5)), O)
            assert.equal(await msgOf(() => f(base, [])), O)
            assert.equal(await msgOf(() => f(base, { n: 0, nCurve: 0 })), N)
            assert.equal(await msgOf(() => f(['x'], { n: 0 })), N)
            assert.equal(await msgOf(() => f(base, { nCurve: 0 })), C)
            assert.equal(await msgOf(() => f(['x'], {})), 'no effective data')
        }
        assert.equal(await msgOf(() => ws.arrLogNormHist([-1, 0], { nCurve: 0 })), C)
        assert.equal(await msgOf(() => ws.arrGammaHist([-1, 0], { nCurve: 0 })), 'no effective data')
    })

    it(`arrGammaHist 轉交 shape0、scale0 予擬合`, async function() {
        let a = [3, 3.2, 9, 9.1, 9.3]
        for (let o of [{ n: 30, shape0: 400, scale0: 0.02 }, { n: 30, shape0: 0.5 }]) {
            let rf = await ws.arrGammaFit(a, o)
            let r = await ws.arrGammaHist(a, o)
            assert.deepEqual([r.shape, r.scale], [rf.shape, rf.scale])
        }
    })

})
