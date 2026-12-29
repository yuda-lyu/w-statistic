import assert from 'assert'
import fs from 'fs'
import segmentKnots from '../src/segmentKnots.mjs'
import fitGradeMeans from '../src/fitGradeMeans.mjs'
import fitGradeProbs from '../src/fitGradeProbs.mjs'
import arrMovingAverage from '../src/arrMovingAverage.mjs'
import regLine from '../src/regLine.mjs'
import regPoly from '../src/regPoly.mjs'
import regMpLine from '../src/regMpLine.mjs'
import bin from '../src/bin.mjs'
import histGen from '../src/histGen.mjs'
import arrNormHist from '../src/arrNormHist.mjs'
import arrLogNormHist from '../src/arrLogNormHist.mjs'
import arrGammaHist from '../src/arrGammaHist.mjs'
import arrGammaFit from '../src/arrGammaFit.mjs'
import arrGammaInv from '../src/arrGammaInv.mjs'
import studentTInv from '../src/studentTInv.mjs'
import sampleRandom from '../src/sampleRandom.mjs'
import makeSurrogatePanel from '../src/makeSurrogatePanel.mjs'
import rollingRank from '../src/rollingRank.mjs'
import refRng from './tools/refRng.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R17(決定口徑之鍵與整數參數一律嚴格; 輸入參數之檢測機制 K3 之例外):
//  給了而無效即失敗(固定訊息, 依函數原有之通道: 同步丟錯, Promise 類 reject), 不退回預設; undefined、null 為未給; 數字字串轉數值(整數類以 wsemi iseint: 十進位安全整數)
describe(`strictOpt 決定口徑之非視窗鍵與整數參數(R17)`, function() {

    //badInt, 任何整數參數皆無效之值(下限 1 者另含 0)
    let badInt = [-1, 2.5, '2.5', 'abc', '', '0x10', '1,000', NaN, Infinity, 'Infinity', 1e300, 2 ** 53, true, [5], {}, Object(5), 0, '0']

    let pts = [[1, 2.5], [2, 3.1], [3, 4.4], [4, 4.9], [5, 6.2]]
    let data = Array.from({ length: 40 }, (_, i) => 1 + ((i * 7) % 23) / 3)

    let msgOf = async (f) => {
        try {
            await f()
        }
        catch (err) {
            return errText(err)
        }
        return null
    }

    it(`segmentKnots 之 lambda、fitGradeProbs 與 fitGradeMeans 之 minCount、arrMovingAverage 之 mode: 給了而無效即拋; null 與未給同`, function() {
        let y = [0, 1, 2, 3, 2, 1, 0, 2, 5]
        for (let v of [-1, 'abc', '', NaN, Infinity, true, {}, [1]]) {
            assert.throws(() => segmentKnots(y, 2, { lambda: v }), { message: 'invalid opt.lambda: must be a non-negative number' }, String(v))
        }
        assert.deepStrictEqual(segmentKnots(y, 2, { lambda: ' 0.5 ' }), segmentKnots(y, 2, { lambda: 0.5 }))
        assert.deepStrictEqual(segmentKnots(y, 2, { lambda: null }), segmentKnots(y, 2))
        let d = [{ grade: [0, 0, 1, 1, 1], label: [0, 1, 1, 0, 1], lo: 0, hi: 5 }]
        for (let v of [-1, 2.5, 'abc', Infinity, 1e300, '0x10', true]) {
            assert.throws(() => fitGradeProbs(d, 2, { minCount: v }), { message: 'invalid opt.minCount: must be a non-negative integer' }, String(v))
            assert.throws(() => fitGradeMeans([{ ...d[0], value: d[0].label }], 2, { minCount: v }), { message: 'invalid opt.minCount: must be a non-negative integer' }, String(v))
        }
        assert.deepStrictEqual(fitGradeProbs(d, 2, { minCount: '1' }), fitGradeProbs(d, 2, { minCount: 1 }))
        assert.deepStrictEqual(fitGradeProbs(d, 2, { minCount: null }), fitGradeProbs(d, 2))
        for (let v of ['pma', 'sma', '', 'WMA', 1, true, {}, ['SMA']]) {
            assert.throws(() => arrMovingAverage([1, 2, 3], { mode: v }), { message: `invalid opt.mode: must be one of 'PMA', 'SMA', 'EMA'` }, String(v))
        }
        assert.deepStrictEqual(arrMovingAverage([1, 4, 2], { mode: null }), arrMovingAverage([1, 4, 2], { mode: 'PMA' }))
    })

    it(`regLine、regPoly、regMpLine 之 useRegIntercept 給了而非布林即失敗(同步丟錯、Promise 類 reject); opt 非一般物件亦然; null 為預設 true`, async function() {
        let calls = {
            regLine: (o) => regLine(pts, o),
            regPoly: (o) => regPoly(pts, 2, o),
            regMpLine: (o) => regMpLine(pts.map((p) => [p[0]]), pts.map((p) => [p[1]]), o),
        }
        for (let [fn, f] of Object.entries(calls)) {
            for (let v of ['false', 'true', 'n', 0, 1, {}, Object(false)]) {
                assert.throws(() => f({ useRegIntercept: v, useSync: true }), { message: 'invalid opt.useRegIntercept: must be a boolean' }, `${fn} ${String(v)}`)
                assert.strictEqual(await msgOf(() => f({ useRegIntercept: v })), 'invalid opt.useRegIntercept: must be a boolean', `${fn} async ${String(v)}`)
            }
            assert.strictEqual(await msgOf(() => f('x')), 'invalid opt: must be a readable object', fn)
            let base = await f({})
            assert.deepStrictEqual(await f({ useRegIntercept: null }), base, fn)
            assert.deepStrictEqual(await f({ useRegIntercept: true }), base, fn)
            assert.notDeepStrictEqual(await f({ useRegIntercept: false }), base, `${fn} 前提: 截距與否結果不同`)
        }
    })

    it(`regPoly 之 degree: 非正整數(含 '0x10'、Infinity、1e300)即失敗; 數字字串同數值`, async function() {
        for (let v of badInt.filter((v) => typeof v !== 'object')) {
            assert.strictEqual(await msgOf(() => regPoly(pts, v)), 'invalid degree: must be a positive integer', String(v))
        }
        assert.deepStrictEqual(await regPoly(pts, '2'), await regPoly(pts, 2))
    })

    it(`bin 之 n: 給了而無效即丟錯; null、未給為 30; 數字字串同數值`, function() {
        for (let v of badInt) {
            assert.throws(() => bin(data, v), { message: 'invalid n: must be a positive integer' }, String(v))
        }
        assert.deepStrictEqual(bin(data, null), bin(data))
        assert.deepStrictEqual(bin(data), bin(data, 30))
        assert.deepStrictEqual(bin(data, '4'), bin(data, 4))
    })

    it(`直方圖系之 n、nCurve: 給了而無效即 reject(固定訊息); 有效值與數字字串照算`, async function() {
        let fun = () => 0
        let calls = {
            histGen: (o) => histGen(data, fun, o),
            arrNormHist: (o) => arrNormHist(data, o),
            arrLogNormHist: (o) => arrLogNormHist(data, o),
            arrGammaHist: (o) => arrGammaHist(data, o),
        }
        for (let [fn, f] of Object.entries(calls)) {
            for (let k of ['n', 'nCurve']) {
                for (let v of badInt) {
                    assert.strictEqual(await msgOf(() => f({ [k]: v })), `invalid opt.${k}: must be a positive integer`, `${fn} ${k} ${String(v)}`)
                }
            }
            assert.deepStrictEqual(await f({ n: '5', nCurve: '7' }), await f({ n: 5, nCurve: 7 }), fn)
            assert.deepStrictEqual(await f({ n: null, nCurve: null }), await f({}), fn)
            assert.strictEqual(await msgOf(() => f('x')), 'invalid opt: must be a readable object', fn)
        }
        for (let [fn, f] of [['arrGammaFit', (o) => arrGammaFit(data, o)], ['arrGammaInv', (o) => arrGammaInv(data, 0.5, o)]]) {
            for (let v of badInt) {
                assert.strictEqual(await msgOf(() => f({ n: v })), 'invalid opt.n: must be a positive integer', `${fn} ${String(v)}`)
            }
            assert.deepStrictEqual(await f({ n: '8' }), await f({ n: 8 }), fn)
        }
    })

    it(`組數與曲線點數之上限為 4294967295(陣列長度之上限): 逾者即失敗, 恰為上限者通過檢查`, async function() {
        //上限之檢查先於資料之檢查: 以空資料驗, 不實際配置
        for (let v of [4294967296, '4294967296', 2 ** 40, Number.MAX_SAFE_INTEGER]) {
            assert.throws(() => bin([], v), { message: 'invalid n: must be a positive integer' }, String(v))
            assert.strictEqual(await msgOf(() => histGen([], () => 0, { n: v })), 'invalid opt.n: must be a positive integer')
            assert.strictEqual(await msgOf(() => histGen([], () => 0, { nCurve: v })), 'invalid opt.nCurve: must be a positive integer')
            assert.strictEqual(await msgOf(() => arrGammaFit([], { n: v })), 'invalid opt.n: must be a positive integer')
            assert.strictEqual(await msgOf(() => arrGammaInv([], 0.5, { n: v })), 'invalid opt.n: must be a positive integer')
        }
        for (let v of [4294967295, '4294967295']) {
            assert.deepStrictEqual(bin([], v), [])
            assert.strictEqual(await histGen([], () => 0, { n: v, nCurve: v }), null)
            assert.strictEqual(await msgOf(() => arrGammaFit([], { n: v })), 'arr is not an effective array')
            assert.strictEqual(await msgOf(() => arrGammaInv([], 0.5, { n: v })), 'arr is not an effective array')
        }
    })

    it(`列舉鍵(arrMovingAverage 之 mode、rollingRank 之 ties): 訊息列出全部可用值; 讀法一律為 rd.strictEnum(不自寫比對)`, function() {
        for (let v of ['HALF', '', 1, true, ['half']]) {
            assert.throws(() => rollingRank([1, 2, 3], { window: 2, ties: v }), { message: `invalid opt.ties: must be one of 'half', 'strict'` }, String(v))
        }
        for (let v of ['half', 'strict']) {
            //末元素 2 對其前 2 個 [1, 2]: 小於者 1、等於者 1 ⇒ half (1 + 0.5) ÷ 2, strict 1 ÷ 2
            assert.strictEqual(rollingRank([1, 2, 2], { window: 2, ties: v })[2], v === 'half' ? 0.75 : 0.5)
        }
        assert.deepStrictEqual(rollingRank([1, 2, 2], { window: 2, ties: null }), rollingRank([1, 2, 2], { window: 2, ties: 'half' }))
        //掃描: 以 rd.strict 自寫比對者, 其描述以 one of 起首
        let hits = (text) => (text.match(/\.strict\([^\n]*one of /g) || []).length
        assert.strictEqual(hits(`let a = rd.strict('k', 'x', (v) => v === 'x', 'one of x, y')`), 1, '掃描器自測')
        assert.strictEqual(hits(`let a = rd.strictEnum('k', 'x', ['x', 'y'])`), 0, '掃描器自測')
        let files = fs.readdirSync('./src').filter((f) => f.endsWith('.mjs'))
        assert.ok(files.length >= 50, '前提: 掃描範圍')
        assert.deepStrictEqual(files.filter((f) => hits(fs.readFileSync(`./src/${f}`, 'utf8')) > 0), [])
    })

    it(`histGen 給 dx 時組數由 dx 推得(非使用端輸入; R20 之分組); 推得值過大(超出安全整數、Infinity)者照舊回結果, 不經 bin 之檢查`, async function() {
        let r = await histGen([0.1, 0.2, 0.3, 0.45, 0.55, 0.7, 0.8, 0.9], () => 0, { dx: 0.3 })
        assert.strictEqual(r.bins.length, 3) //R20: ⌈0.9 ÷ 0.3⌉ − ⌊0.1 ÷ 0.3⌋ = 3(修前 round(0.9)/0.3 非整數而退回 30 組, 組寬 0.03)
        for (let [arr, dx] of [[[0, 2 ** 53], 1], [[0, 1e100], 1e-250]]) {
            let big = await histGen(arr, () => 0, { dx })
            assert.strictEqual(big.bins.length, 2, `dx ${dx}`)
        }
    })

    it(`直方圖系與 arrGammaFit、arrGammaInv: opt 先於資料檢查(arrGammaFit、arrGammaInv、histGen); 非一般物件之 opt 拒收(含帶分布參數之類別實例)`, async function() {
        let n0 = 'invalid opt.n: must be a positive integer'
        for (let [fn, f] of [['arrGammaFit', () => arrGammaFit([], { n: 0 })], ['arrGammaInv', () => arrGammaInv([], 0.5, { n: 0 })], ['histGen', () => histGen([], () => 0, { n: 0 })]]) {
            assert.strictEqual(await msgOf(f), n0, fn)
        }
        let bad = 'invalid opt: must be a readable object'
        class Opt {
            mu = 0

            sigma = 1
        }
        for (let [fn, f] of [['arrGammaFit', () => arrGammaFit(data, 'x')], ['arrGammaInv', () => arrGammaInv(data, 0.5, [1])], ['sampleRandom', () => sampleRandom('normal', new Opt())]]) {
            assert.strictEqual(await msgOf(f), bad, fn)
        }
    })

    it(`studentTInv: n 非安全整數(含 '0x10'、Infinity、1e300)即 reject; p 給了而非數值即 reject(不退回 0.95); null 為 0.95`, async function() {
        for (let v of ['0x10', Infinity, 'Infinity', 1e300, 2 ** 53, 2.5]) {
            assert.strictEqual(await msgOf(() => studentTInv(v, 0.95)), 'invalid n: must be an integer of at least 2', String(v))
        }
        for (let v of ['abc', '', true, {}]) {
            assert.strictEqual(await msgOf(() => studentTInv(10, v)), 'invalid p: must be a number from 0 to 1', String(v))
        }
        assert.strictEqual(await studentTInv(10, null), await studentTInv(10, 0.95))
        assert.strictEqual(await studentTInv(10), await studentTInv(10, 0.95))
        assert.strictEqual(await studentTInv('10', '0.9'), await studentTInv(10, 0.9))
    })

    it(`sampleRandom: num、low、up 給了而無效即 reject; num 數字字串同數值, null 為 1 個純量`, async function() {
        let base = { mu: 0, sigma: 1 }
        for (let v of badInt) {
            assert.strictEqual(await msgOf(() => sampleRandom('normal', { ...base, num: v })), 'invalid opt.num: must be a positive integer', String(v))
        }
        for (let k of ['low', 'up']) {
            for (let v of ['abc', '', true, {}, [0]]) {
                assert.strictEqual(await msgOf(() => sampleRandom('normal', { ...base, [k]: v })), `invalid opt.${k}: must be a number`, `${k} ${String(v)}`)
            }
        }
        assert.strictEqual((await sampleRandom('normal', { ...base, num: '3' })).length, 3)
        assert.strictEqual(typeof await sampleRandom('normal', { ...base, num: null }), 'number')
        let r = await sampleRandom('uniform', { a: 0, b: 1, num: 50, low: '0.25', up: 0.75 })
        assert.ok(r.every((v) => v >= 0.25 && v <= 0.75))
    })

    //R14「rng 持續回 0 者有限次後拋固定訊息」(不得無窮重取); u <= 1e-300 皆重取
    it(`makeSurrogatePanel: rng 持續回 0 時第 1000 次後拋固定訊息; 999 次 0 之後仍成功; 0 < u <= 1e-300 亦重取`, function() {
        let model = { rho: 0.3, phiC: 0.5, psi: [0.2] }
        let series = [{ value: [0.1, 0.2, 0.3], lo: 0, hi: 3 }]
        let calls = 0
        let rng = () => {
            if (++calls > 100000) {
                throw new Error('loop')
            }
            return 0
        }
        assert.throws(() => makeSurrogatePanel(model, series, { rng }), { message: 'invalid opt.rng: must be a function that returns non-zero numbers within [0, 1)' })
        assert.strictEqual(calls, 1000)
        let seqOf = (head) => {
            let tail = refRng(5)
            let k = 0
            return () => (k < head.length ? head[k++] : tail())
        }
        let base = makeSurrogatePanel(model, series, { rng: seqOf([]) })
        assert.deepStrictEqual(makeSurrogatePanel(model, series, { rng: seqOf(Array(999).fill(0)) }), base)
        assert.deepStrictEqual(makeSurrogatePanel(model, series, { rng: seqOf([1e-310, 1e-300]) }), base)
    })

})
