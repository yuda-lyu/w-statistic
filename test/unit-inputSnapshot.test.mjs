import assert from 'assert/strict'
import fs from 'fs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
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


describe(`unit-inputSnapshot opt 之快照逐鍵讀取(R28)`, function() {

    let base = [12, 36, 9, 13, 6, 17, 7, 12, 31, 57, 44, 32]

    //KEYS, 各函數文件所載之 opt 鍵; VALS, 各鍵之有效值(單獨給時皆使結果不同於未給, 由下列案之前提斷言)
    let HIST = ['n', 'nCurve', 'dx', 'min', 'max']
    let KEYS = { arrLogNormHist: HIST, arrGammaHist: [...HIST, 'shape0', 'scale0'] }
    let VALS = { n: 6, nCurve: 5, dx: 7, min: 1, max: 60, shape0: 0.5, scale0: 0.5 }

    //dataOf, shape0、scale0 之起點只在部分資料改變擬合結果
    let dataOf = (k) => (k === 'shape0' || k === 'scale0' ? [3, 3.2, 9, 9.1, 9.3] : base)

    //hidden, 各鍵為不可列舉之自有鍵
    let hidden = (o) => {
        let r = {}
        for (let k of Object.keys(o)) {
            Object.defineProperty(r, k, { value: o[k], enumerable: false })
        }
        return r
    }

    //noList, 鍵不能列舉而能逐一讀取之 opt
    let noList = (o) => new Proxy(o, {
        ownKeys() {
            throw new Error('no list')
        },
    })

    //outOf, 結果或失敗之訊息
    let outOf = async (f) => {
        try {
            return { v: await f() }
        }
        catch (e) {
            assert.ok(e instanceof Error)
            return { m: e.message }
        }
    }

    it(`不可列舉之自有鍵、鍵不能列舉之 opt: 每個鍵皆照讀, 結果同一般物件`, async function() {
        for (let [name, keys] of Object.entries(KEYS)) {
            for (let k of keys) {
                let a = dataOf(k)
                let o = { [k]: VALS[k] }
                let want = await ws[name](a, { ...o })
                assert.notDeepEqual(want, await ws[name](a, {}), `前提: ${name} 之 ${k} 使結果不同於未給`)
                assert.deepEqual(await ws[name](a, hidden(o)), want, `${name} 不可列舉之 ${k}`)
                assert.deepEqual(await ws[name](a, noList(o)), want, `${name} 不能列舉之 ${k}`)
            }
        }
    })

    it(`不可列舉之自有鍵、鍵不能列舉之 opt: 無效之嚴格鍵照拒, 與 arrNormHist 相同`, async function() {
        for (let name of ['arrNormHist', ...Object.keys(KEYS)]) {
            for (let k of ['n', 'nCurve']) {
                for (let wrap of [hidden, noList]) {
                    let r = await outOf(() => ws[name](base, wrap({ [k]: 0 })))
                    assert.deepEqual(r, { m: `invalid opt.${k}: must be a positive integer` }, `${name} ${k}`)
                }
            }
        }
    })

    it(`讀取拋錯之鍵: 嚴格鍵(n、nCurve)照拒, 其餘視為未給, 與 arrNormHist 相同`, async function() {
        let bad = (k) => Object.defineProperty({}, k, {
            enumerable: true,
            get() {
                throw new Error('secret')
            },
        })
        for (let [name, keys] of Object.entries({ arrNormHist: HIST, ...KEYS })) {
            let plain = await ws[name](base, {})
            for (let k of keys) {
                let r = await outOf(() => ws[name](base, bad(k)))
                if (k === 'n' || k === 'nCurve') {
                    assert.deepEqual(r, { m: `invalid opt.${k}: must be a positive integer` }, `${name} ${k}`)
                }
                else {
                    assert.deepEqual(r, { v: plain }, `${name} ${k}`)
                }
            }
        }
    })

    it(`opt 為 null、undefined 視為未給`, async function() {
        for (let name of Object.keys(KEYS)) {
            let plain = await ws[name](base, {})
            assert.deepEqual(await ws[name](base, null), plain, `${name} null`)
            assert.deepEqual(await ws[name](base, undefined), plain, `${name} undefined`)
        }
    })

    it(`debug、funLog 照轉交: 無效之寬鬆鍵警告一次, 出口為 opt.funLog(不可列舉者亦同)`, async function() {
        for (let [name, tag] of [['arrLogNormHist', 'histGen'], ['arrGammaHist', 'arrGammaFit']]) {
            for (let wrap of [(o) => o, hidden, noList]) {
                getOptReader.resetWarned()
                let msgs = []
                await ws[name](base, wrap({ min: 'SECRET', debug: true, funLog: (m) => msgs.push(String(m)) }))
                assert.equal(msgs.filter((m) => m.includes(`w-statistic ${tag}`) && m.includes('opt.min')).length, 1, `${name}: ${msgs.join(' | ')}`)
                assert.ok(!msgs.join('').includes('SECRET'))
                msgs.length = 0
                getOptReader.resetWarned()
                await ws[name](base, wrap({ min: 'SECRET', debug: 1, funLog: (m) => msgs.push(String(m)) }))
                assert.deepEqual(msgs, [], `${name}: debug 非 true 不警告`)
            }
        }
        getOptReader.resetWarned()
    })

    it(`守門: 快照之鍵表 = 下層函數所讀之鍵全集; src 內不以 rest() 取快照`, function() {
        //codeOf, 去除註解列之原始碼(保留字串內容, 供取鍵名)
        let codeOf = (f) => fs.readFileSync(`./src/${f}`, 'utf8').split(/\r?\n/).filter((s) => !/^\s*(\/\/|\/?\*)/.test(s)).join('\n')
        //下層以讀取器讀之鍵: rd('鍵'…)、rd.<型>('鍵'…)
        let readsOf = (f) => [...codeOf(f).matchAll(/\brd(?:\.\w+)?\('(\w+)'/g)].map((m) => m[1])
        let hist = readsOf('histGen.mjs')
        let fit = readsOf('arrGammaFit.mjs')
        assert.deepEqual([...hist].sort(), [...HIST].sort())
        assert.deepEqual([...fit].sort(), ['max', 'min', 'n', 'scale0', 'shape0'])
        let listOf = (f) => {
            let m = /getOptReader\('[^']+', opt\)\.assertOpt\(\)\.pick\(\[([^\]]*)\]\)/.exec(codeOf(f))
            assert.ok(m, `${f} 應以讀取器之 pick 取快照`)
            let ks = m[1].split(',').map((s) => s.trim().replace(/'/g, ''))
            assert.deepEqual(ks.slice(-2), ['debug', 'funLog'], `${f} 應一併轉交 debug、funLog`)
            return ks.slice(0, -2)
        }
        assert.deepEqual(listOf('arrLogNormHist.mjs').sort(), [...new Set(hist)].sort())
        assert.deepEqual(listOf('arrGammaHist.mjs').sort(), [...new Set([...hist, ...fit])].sort())
        let files = fs.readdirSync('./src').filter((n) => n.endsWith('.mjs')).concat(fs.readdirSync('./src/core').map((n) => `core/${n}`))
        assert.ok(files.length >= 60, `前提: 掃 ${files.length} 檔`)
        let useRest = (text) => /\brest\s*\(/.test(codeOnly(text))
        assert.ok(useRest('let o = rd.rest()') && useRest('let o = getOptReader(tag, opt).assertOpt().rest([])') && !useRest('//以 rest() 取'), '掃描樣式自測')
        assert.deepEqual(files.filter((f) => useRest(fs.readFileSync(`./src/${f}`, 'utf8'))), [])
    })

})
