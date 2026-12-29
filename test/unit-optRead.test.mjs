import assert from 'assert'
import fs from 'fs'
import * as ws from '../src/WStatistic.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R18(opt 之讀取與訊息): 跨套件規格〈輸入參數之檢測機制〉
//  V4: opt 給了而非一般物件或不可讀(已撤銷之 Proxy、getPrototypeOf 陷阱)時, 寬鬆鍵視為未給; 有嚴格鍵之函數拒 'invalid opt: must be a readable object'(依原失敗通道);
//      只讀自有屬性, 鍵讀取拋錯者寬鬆鍵視為未給、嚴格鍵拒 'invalid opt.<鍵>: …'; 任何情形不外洩讀取時拋出之訊息
//  K9: 錯誤訊息不含傳入之值
//  R16: 單尾之分位為 ±Infinity 時不得得 NaN


let arr = [12, 36, 9, 13, 6, 17, 7, 12, 31, 57, 44, 32]
let pts = [[1, 2], [2, 3.5], [3, 3.9], [4, 6]]
let ser = { score: [1, 2, 3, 4, 5, 6], label: [0, 1, 0, 1, 0, 1], lo: 0, hi: 6 }
let rank = [0.1, 0.5, 0.9, 0.3, 0.7, 0.2]
let sur = [{ value: [0.1, 0.2, 0.3, 0.4], lo: 0, hi: 4 }]
let normal = { mu: 0, sigma: 1 }


//CALLS, 全部收 opt 之匯出函數: [呼叫, 嚴格鍵, 寬鬆鍵]; 無嚴格鍵者不拒不可讀之 opt
let CALLS = {
    arrGammaFit: [(o) => ws.arrGammaFit(arr, o), ['n'], ['shape0', 'scale0', 'min', 'max']],
    arrGammaHist: [(o) => ws.arrGammaHist(arr, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    arrGammaInv: [(o) => ws.arrGammaInv(arr, 0.5, o), ['n'], ['min', 'max']],
    arrLogNormHist: [(o) => ws.arrLogNormHist(arr, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    arrMovingAverage: [(o) => ws.arrMovingAverage(arr, o), ['mode', 'selectCountHalf', 'selectCount'], []],
    arrNormHist: [(o) => ws.arrNormHist(arr, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    aucIncrement: [(o) => ws.aucIncrement([{ ...ser, covariates: [rank] }], o), ['layers', 'minClass', 'strataBy', 'regress'], []],
    bin: [(o) => ws.bin(arr, 3, o), [], ['min', 'max']],
    blockSumTest: [(o) => ws.blockSumTest(arr, [1, 2], o), ['minBlock', 'minActive'], []],
    clusterPropCI: [(o) => ws.clusterPropCI([0.1, 0.2, 0.3], o), ['level', 'count', 'seed', 'rng'], []],
    familyMaxZ: [(o) => ws.familyMaxZ([{ v: 1, nul: [0, 1, 2], shifts: [1, 2, 3] }], o), ['level'], []],
    firstPassage: [(o) => ws.firstPassage(0.1, 1, 3, 2, o), ['decay'], []],
    fitGradeMeans: [(o) => ws.fitGradeMeans([{ grade: [0, 1], value: [0.5, 2], lo: 0, hi: 2 }], 2, o), ['minCount'], []],
    fitGradeProbs: [(o) => ws.fitGradeProbs([{ grade: [0, 1], label: [0, 1], lo: 0, hi: 2 }], 2, o), ['minCount'], []],
    gradeQuantile: [(o) => ws.gradeQuantile(rank, 3, o), ['reverse'], []],
    histGen: [(o) => ws.histGen(arr, () => 0, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    makeShifts: [(o) => ws.makeShifts(100, o), ['count', 'step', 'margin', 'minDistinct', 'seed', 'rng'], []],
    makeSurrogatePanel: [(o) => ws.makeSurrogatePanel({ rho: 0.2, phiC: 0.1, psi: [0.1] }, sur, o), ['seed', 'rng'], []],
    poolByGroup: [(o) => ws.poolByGroup(arr, arr, arr.map(() => 0), 1, o), ['c'], []],
    regLine: [(o) => ws.regLine(pts, o), ['useRegIntercept'], ['interpX', 'calcR2', 'useSync']],
    regMpLine: [(o) => ws.regMpLine([[1, 2], [2, 1], [3, 5]], [[3], [4], [9]], o), ['useRegIntercept'], ['interpX', 'useSync']],
    regPoly: [(o) => ws.regPoly(pts, 2, o), ['useRegIntercept'], ['interpX', 'calcR2', 'useSync']],
    regPower: [(o) => ws.regPower(pts, o), [], ['interpX', 'calcR2', 'useSync']],
    rocAuc: [(o) => ws.rocAuc(ser.score, ser.label, o), ['lo', 'hi', 'mask'], []],
    rollingCorr: [(o) => ws.rollingCorr(arr, arr, o), ['window'], []],
    rollingCorrMean: [(o) => ws.rollingCorrMean([arr], arr, o), ['window'], []],
    rollingRank: [(o) => ws.rollingRank(arr, o), ['window', 'ties', 'phase'], []],
    rollingResid: [(o) => ws.rollingResid(arr, arr.map((v, i) => i), o), ['window', 'calcFit'], []],
    sampleRandom: [(o) => ws.sampleRandom('normal', o), ['mu', 'sigma', 'num', 'low', 'up'], []],
    segmentKnots: [(o) => ws.segmentKnots(arr, 2, o), ['lambda'], []],
    shiftAuc: [(o) => ws.shiftAuc([ser], [1, 2], o), ['step'], []],
    shiftAucIncrement: [(o) => ws.shiftAucIncrement([{ ...ser, covariates: [rank] }], [1, 2], o), ['layers', 'strataBy', 'minClass', 'regress', 'step'], []],
    shiftCapacity: [(o) => ws.shiftCapacity(100, o), ['step', 'margin'], []],
    shiftMeanDiff: [(o) => ws.shiftMeanDiff([{ value: ser.score, select: ser.label, lo: 0, hi: 6 }], [1, 2], o), ['step'], []],
    shrinkMean: [(o) => ws.shrinkMean(arr, arr, o), ['c'], []],
    signFlipMaxZ: [(o) => ws.signFlipMaxZ([arr, rank.concat(rank).slice(0, arr.length)], 2, o), ['count', 'step', 'seed', 'rng'], []],
    trimRange: [(o) => ws.trimRange(0, 12, o), ['step', 'phase'], []],
}


let MSG = 'invalid opt: must be a readable object'


//settle, 呼叫並取得結果(同步與 Promise 皆可); 失敗者回 { err: 訊息字串 }
let settle = async (f) => {
    try {
        return { v: await f() }
    }
    catch (e) {
        return { err: errText(e) }
    }
}


let revoked = () => {
    let p = Proxy.revocable({}, {})
    p.revoke()
    return p.proxy
}
let protoThrow = () => new Proxy({}, {
    getPrototypeOf() {
        throw new Error('SECRET-proto')
    },
})


describe(`optRead opt 之讀取與固定訊息(R18)`, function() {

    let log = console.log
    before(function() {
        //迴歸函數失敗時印錯誤物件(既有行為), 本檔大量失敗案之輸出靜默
        console.log = () => {}
    })
    after(function() {
        console.log = log
    })

    //R18 盤點守門: src 第 1 層之匯出函數簽章含 opt 者須全數列入本表
    it(`盤點: 簽章含 opt 之匯出函數皆在本檔之表`, function() {
        let names = []
        for (let f of fs.readdirSync('./src').filter((n) => n.endsWith('.mjs') && n !== 'WStatistic.mjs')) {
            let m = /^(?:async )?function (\w+)\([^)]*\bopt\b/m.exec(fs.readFileSync(`./src/${f}`, 'utf8'))
            if (m && ws[m[1]]) {
                names.push(m[1])
            }
        }
        assert.ok(names.length >= 30, `前提: 掃到 ${names.length}`)
        assert.deepStrictEqual(names.sort(), Object.keys(CALLS).sort())
    })

    //V4: 不可讀之 opt
    it(`已撤銷之 Proxy、getPrototypeOf 陷阱: 有嚴格鍵者拒固定訊息, 只有寬鬆鍵者同未給`, async function() {
        for (let [fn, [call, strict]] of Object.entries(CALLS)) {
            for (let [kind, make] of [['revoked', revoked], ['protoThrow', protoThrow]]) {
                let r = await settle(() => call(make()))
                if (strict.length) {
                    assert.strictEqual(r.err, MSG, `${fn} ${kind}`)
                }
                else {
                    assert.deepStrictEqual(r, await settle(() => call(undefined)), `${fn} ${kind}`)
                }
            }
        }
    })

    //V4: 鍵讀取拋錯; get 陷阱不被諮詢; 不外洩拋出之訊息
    it(`鍵之存取器拋錯: 嚴格鍵拒 invalid opt.<鍵>, 寬鬆鍵同未給; get 陷阱不被諮詢; 拋出之訊息不外洩`, async function() {
        for (let [fn, [call, strict, loose]] of Object.entries(CALLS)) {
            let base = fn === 'sampleRandom' ? null : await settle(() => call(undefined))
            let optOf = (k) => {
                let o = fn === 'sampleRandom' ? { ...normal } : {}
                Object.defineProperty(o, k, {
                    get() {
                        throw new Error('SECRET-key')
                    },
                    enumerable: true,
                })
                return o
            }
            for (let k of strict) {
                let r = await settle(() => call(optOf(k)))
                assert.ok(r.err && r.err.startsWith(`invalid opt.${k}: must be `), `${fn} ${k}: ${r.err}`)
            }
            for (let k of loose) {
                let r = await settle(() => call(optOf(k)))
                assert.deepStrictEqual(r, base, `${fn} ${k}`)
            }
            let trap = new Proxy(fn === 'sampleRandom' ? { ...normal } : {}, {
                get() {
                    throw new Error('SECRET-get')
                },
            })
            let r = await settle(() => call(trap))
            if (fn === 'sampleRandom') {
                assert.ok(typeof r.v === 'number', `${fn} getTrap: ${r.err}`)
            }
            else {
                assert.deepStrictEqual(r, base, `${fn} getTrap`)
            }
        }
        //分布參數(必須參數)讀取拋錯 ⇒ 固定訊息
        let o = {}
        Object.defineProperty(o, 'mu', {
            get() {
                throw new Error('SECRET-mu')
            },
        })
        assert.strictEqual((await settle(() => ws.sampleRandom('normal', o))).err, 'invalid opt.mu: must be a number')
    })

    //V4: 只讀自有屬性(一般物件之寬鬆鍵仍生效; 非一般物件之寬鬆鍵視為未給)
    it(`一般物件之寬鬆鍵照常生效; 非一般物件(類別實例)之寬鬆鍵視為未給`, async function() {
        class Opt {
            min = 0

            max = 100

            useSync = true
        }
        assert.deepStrictEqual(ws.bin(arr, 3, new Opt()), ws.bin(arr, 3))
        let bs = ws.bin(arr, 4, { min: 0, max: 100 })
        assert.deepStrictEqual([bs[0].min, bs[bs.length - 1].max, bs.length], [0, 100, 4])
        let p = ws.regPower(pts, new Opt())
        assert.strictEqual(typeof p.then, 'function', '類別實例之 useSync 視為未給 ⇒ Promise')
        await p
        assert.ok(!('then' in ws.regPower(pts, { useSync: true })))
        assert.ok(Number.isFinite((await ws.regLine(pts, { interpX: 2.5 })).interpY))
        assert.ok(Number.isFinite((await ws.regPoly(pts, 2, { calcR2: true })).r2))
        assert.ok(Array.isArray((await ws.regMpLine([[1, 2], [2, 1], [3, 5]], [[3], [4], [9]], { interpX: [[1, 1]] })).interpY))
        let h = await ws.histGen(arr, () => 0, { min: 0, max: 100, n: 4 })
        assert.deepStrictEqual([h.min, Math.round(h.max)], [0, 100])
        let hd = await ws.histGen(arr, () => 0, { dx: 10 })
        assert.strictEqual(hd.barWidth, 10)
        let g = await ws.arrGammaFit(arr, { min: 0, max: 100, n: 5 })
        assert.deepStrictEqual([g.bs[0].min, g.bs.length], [0, 5])
        let gi = await ws.arrGammaInv(arr, 0.5, { min: 0, max: 100, n: 5 })
        assert.deepStrictEqual([gi.bs[0].min, gi.bs.length], [0, 5])
        let far = await ws.sampleRandom('normal', { mu: 1000, sigma: 1, num: 5 })
        assert.ok(far.every((v) => v > 990 && v < 1010), JSON.stringify(far))
    })

    //K9: 訊息為固定詞彙, 不含傳入之值
    it(`錯誤訊息不回顯傳入之值(studentTInv、regPoly、sampleRandom、信賴界、分位反函數)`, async function() {
        let S = 'SECRET-901'
        let data = [1, 2, 3, 4, 5]
        let msgP = 'invalid p: must be a number from 0 to 1'
        let msgR = 'invalid ratio: must be a number from 0 to 1'
        let msgN = 'invalid n: must be an integer of at least 2'
        let cases = [
            [() => ws.studentTInv(S, 0.5), msgN],
            [() => ws.studentTInv(1, 0.5), msgN],
            [() => ws.studentTInv(10, 97), msgP],
            [() => ws.studentTInv(10, -97), msgP],
            [() => ws.regPoly(pts, S), 'invalid degree: must be a positive integer'],
            [() => ws.regPoly(pts, Symbol(S)), 'invalid degree: must be a positive integer'],
            [() => ws.regPoly(pts, S, { useSync: true }), 'invalid degree: must be a positive integer'],
            [() => ws.sampleRandom(S, normal), 'invalid name: must be a supported distribution name'],
            [() => ws.sampleRandom('normal', { ...normal, low: 97, up: 13 }), 'invalid opt.up: must be greater than opt.low'],
            [() => ws.arrAverageWithNormCI(data, S), msgP],
            [() => ws.arrAverageWithNormCI(data, 97), msgP],
            [() => ws.arrAverageWithNormCI(data, -97), msgP],
            [() => ws.arrAverageWithLogNormCI(data, S), msgP],
            [() => ws.arrAverageWithLogNormCI(data, 97), msgP],
            [() => ws.arrAverageWithLogNormCI(data, -97), msgP],
            [() => ws.arrAverageWithNormCI(data, 0.5, S), `invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'`],
            [() => ws.arrAverageWithLogNormCI(data, 0.5, S), `invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'`],
            ...['arrGammaInv', 'arrLogNormInv', 'arrNormInv'].flatMap((fn) => [S, 97, -97].map((v) => [() => ws[fn](data, v), msgR])),
            [() => ws.arrNormInv([7.25, 7.25], 0.5), 'std <= 0'],
        ]
        for (let [f, msg] of cases) {
            let r = await settle(f)
            assert.strictEqual(r.err, msg)
        }
    })

    //R16: 單尾之全同資料於 p 為 0 或 1(分位 ±Infinity, s 為 0)取分位之方向, 不得 NaN
    it(`全同資料之單尾信賴界於 p 為 0、1: upper 為 -Infinity、Infinity; lower 反之; 對數版取 exp; 其餘 p 為該值`, async function() {
        for (let data of [[5, 5, 5], [2, 2, 2, 2]]) {
            let v = data[0]
            let want = { 'upper-tail': [-Infinity, v, Infinity], 'lower-tail': [Infinity, v, -Infinity] }
            for (let [mode, [p0, mid, p1]] of Object.entries(want)) {
                let got = []
                for (let p of [0, 0.5, 1]) {
                    got.push(await ws.arrAverageWithNormCI(data, p, mode))
                }
                assert.deepStrictEqual(got, [p0, mid, p1], mode)
                let lg = []
                for (let p of [0, 1]) {
                    lg.push(await ws.arrAverageWithLogNormCI(data, p, mode))
                }
                assert.deepStrictEqual(lg, [Math.exp(p0), Math.exp(p1)], `log ${mode}`)
            }
        }
        //非全同資料之端點同方向(既有行為)
        assert.strictEqual(await ws.arrAverageWithNormCI([1, 2, 3], 1, 'upper-tail'), Infinity)
        assert.strictEqual(await ws.arrAverageWithNormCI([1, 2, 3], 1, 'lower-tail'), -Infinity)
    })

})
