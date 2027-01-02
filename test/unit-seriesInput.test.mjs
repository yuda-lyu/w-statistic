import assert from 'assert'
import * as ws from '../src/WStatistic.mjs'


//規則帳本 R6(位置對齊之序列函數之類別例外)與 R11(opt 之逐鍵分類): 2026-12-03 收入之 19 個函數之共通契約
//  ①opt 之鍵皆決定口徑(嚴格鍵): 給了而無效即拋 'invalid opt.<鍵>: …'; opt 非一般物件拋 'invalid opt: must be a readable object'; null 為未給
//  ②不可讀之輸入以固定訊息拋錯(不外洩原生錯誤)、訊息不含傳入之值(K9)
//  ③回傳一般陣列(非型別陣列); 不改動輸入
describe(`seriesInput 位置對齊之序列函數之共通契約`, function() {

    let n = 30
    let s = Array.from({ length: n }, (_, i) => ((i * 37) % 11) / 10)
    let y = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 1 : 0))
    let rk = Array.from({ length: n }, (_, i) => ((i * 7) % 10) / 10)
    let gr = Array.from({ length: n }, (_, i) => i % 3)
    let shifts = [1, 2, 3, 4, 5]
    let cellOf = () => ws.shiftAuc([{ score: s, label: y, lo: 0, hi: n }], shifts)

    //cases: 函數 → (opt) => 呼叫; strict: 嚴格鍵 → 無效值
    let cases = {
        rocAuc: { call: (o) => ws.rocAuc(s, y, o), strict: { lo: -1, hi: 'x', mask: [1, 2] } },
        shiftCapacity: { call: (o) => ws.shiftCapacity(n, o), strict: { step: 0, margin: -1 } },
        makeShifts: { call: (o) => ws.makeShifts(n, o), strict: { count: 0, step: 1.5, margin: 'x', minDistinct: 0, seed: -1, rng: 5 } },
        shiftAuc: { call: (o) => ws.shiftAuc([{ score: s, label: y, lo: 0, hi: n }], shifts, o), strict: { step: 0 } },
        shiftMeanDiff: { call: (o) => ws.shiftMeanDiff([{ value: s, select: y, lo: 0, hi: n }], shifts, o), strict: { step: 'x' } },
        familyMaxZ: { call: (o) => ws.familyMaxZ([cellOf()], o), strict: { level: 1.5 } },
        trimRange: { call: (o) => ws.trimRange(0, n, o), strict: { step: 0, phase: [0, 'x'] } },
        gradeQuantile: { call: (o) => ws.gradeQuantile(rk, 3, o), strict: { reverse: 1 } },
        rollingRank: { call: (o) => ws.rollingRank(s, o), strict: { ties: 'x', phase: [0], window: 0 } },
        rollingCorr: { call: (o) => ws.rollingCorr(s, rk, o), strict: { window: 1 } },
        rollingCorrMean: { call: (o) => ws.rollingCorrMean([s], rk, o), strict: { window: 'x' } },
        rollingResid: { call: (o) => ws.rollingResid(s, rk, o), strict: { window: 1, calcFit: 'x' } },
        fitGradeMeans: { call: (o) => ws.fitGradeMeans([{ grade: gr, value: s, lo: 0, hi: n }], 3, o), strict: { minCount: -1 } },
        fitGradeProbs: { call: (o) => ws.fitGradeProbs([{ grade: gr, label: y, lo: 0, hi: n }], 3, o), strict: { minCount: -1 } },
        segmentKnots: { call: (o) => ws.segmentKnots(s, 3, o), strict: { lambda: -1 } },
        blockSumTest: { call: (o) => ws.blockSumTest(s, [2, 5], o), strict: { minBlock: 1, minActive: -1 } },
        signFlipMaxZ: { call: (o) => ws.signFlipMaxZ([s, rk], 5, o), strict: { count: 0, step: 5, seed: -1, rng: 5 } },
    }

    it(`嚴格鍵給了而無效即拋 'invalid opt.<鍵>: …'(K3 例外, §11); opt 非一般物件時有嚴格鍵者拋錯`, function() {
        let nKey = 0
        for (let [fn, c] of Object.entries(cases)) {
            for (let [k, bad] of Object.entries(c.strict || {})) {
                let msg = null
                try {
                    c.call({ [k]: bad })
                }
                catch (err) {
                    msg = err.message
                }
                assert.ok(msg !== null && (msg.startsWith(`invalid opt.${k}: must be `) || msg.startsWith(`invalid opt.${k}[`)), `${fn} opt.${k}: ${msg}`)
                nKey++
            }
            if (c.strict) {
                for (let bad of ['x', 5, [1], () => 1, new Map()]) {
                    assert.throws(() => c.call(bad), { message: 'invalid opt: must be a readable object' }, `${fn}`)
                }
            }
        }
        assert.strictEqual(nKey, 33)
        //null 為未給
        for (let [fn, c] of Object.entries(cases)) {
            for (let k of Object.keys(c.strict || {})) {
                assert.deepStrictEqual(c.call({ [k]: null }), c.call({}), `${fn} opt.${k}: null`)
            }
        }
    })

    it(`不可讀之陣列(已撤銷之 Proxy)於每個陣列參數皆以固定訊息拋錯`, function() {
        let rv = () => {
            let { proxy, revoke } = Proxy.revocable([1, 2, 3], {})
            revoke()
            return proxy
        }
        let calls = [
            ['score', () => ws.rocAuc(rv(), y)],
            ['label', () => ws.rocAuc(s, rv())],
            ['series', () => ws.shiftAuc(rv(), shifts)],
            ['shifts', () => ws.shiftAuc([{ score: s, label: y, lo: 0, hi: n }], rv())],
            ['cells', () => ws.familyMaxZ(rv())],
            ['rank', () => ws.gradeQuantile(rv(), 3)],
            ['ranks', () => ws.gradeCount(rv(), [])],
            ['sizes', () => ws.gradeCell([gr], rv())],
            ['data', () => ws.fitGradeProbs(rv(), 3)],
            ['data', () => ws.fitGradeMeans(rv(), 3)],
            ['values', () => ws.rollingRank(rv())],
            ['x', () => ws.rollingCorr(rv(), rk)],
            ['xs', () => ws.rollingCorrMean(rv(), rk)],
            ['y', () => ws.rollingResid(rv(), rk)],
            ['x', () => ws.rollingResid(s, rv())],
            ['y', () => ws.segmentKnots(rv(), 3)],
            ['knots', () => ws.regLinearSpline(s, rv())],
            ['x', () => ws.blockSumTest(rv(), [2])],
            ['lens', () => ws.blockSumTest(s, rv())],
            ['series', () => ws.signFlipMaxZ(rv(), 2)],
            ['series[1]', () => ws.signFlipMaxZ([[1, 2, 3], rv()], 2)],
        ]
        for (let [name, f] of calls) {
            let msg = null
            try {
                f()
            }
            catch (err) {
                msg = err.message
            }
            assert.ok(msg === `invalid ${name}: must be a readable array`, `${name}: 應以固定訊息拋錯`)
        }
    })

    it(`陣列之長度(R6): 不是 0 ~ 4294967295 之整數者(Proxy 可回傳任意之 length), 物件之清單與數值序列皆以固定訊息拋錯而不走訪`, function() {
        let touched = 0
        let lenArr = (n) => new Proxy([0.1, 0.2, 0.3], {
            get(t, k) {
                if (k === 'length') {
                    return n
                }
                if (typeof k === 'string' && /^\d+$/.test(k)) {
                    touched++
                    throw new Error('SECRET-item')
                }
                return t[k]
            },
        })
        let lists = {
            'series': (v) => ws.shiftMeanDiff(v, shifts),
            'cells': (v) => ws.familyMaxZ(v),
            'data': (v) => ws.clusterPropCI(v),
            'xs': (v) => ws.rollingCorrMean(v, [1, 2, 3], { window: 2 }),
        }
        let nums = {
            'score': (v) => ws.rocAuc(v, [0, 1, 1]),
            'x': (v) => ws.blockSumTest(v, [1]),
            'series[0]': (v) => ws.signFlipMaxZ([v], 1),
        }
        let bads = [4294967296, 17179869184, Number.MAX_SAFE_INTEGER, 2 ** 53, 1e300, Infinity, NaN, -1, 1.5, '3', null, undefined, {}, 3n, Symbol('L')]
        for (let [name, call] of Object.entries({ ...lists, ...nums })) {
            for (let n of bads) {
                if (n === 4294967296 && nums[name]) {
                    continue //數值序列之檢查若失效, 此長度會實際配置 32 GB; 界限由物件之清單驗(兩者共用同一檢查)
                }
                assert.throws(() => call(lenArr(n)), { name: 'Error', message: `invalid ${name}: must be a readable array` }, `${name} length=${String(n)}`)
            }
        }
        assert.equal(touched, 0, '不走訪元素')
        //上限之內者照收: 走訪至讀取拋錯之第 0 個元素
        for (let [name, call] of Object.entries(lists)) {
            assert.throws(() => call(lenArr(4294967295)), { name: 'Error', message: `invalid ${name}[0]: must be a readable value` }, name)
        }
        assert.equal(touched, Object.keys(lists).length)
    })

    it(`事件旗標、遮罩與目標須恰為 0 或 1(R6): 轉換有精度遺失之數字字串拋帶索引之固定訊息; '1.0'、'1e0'、' 1 ' 等值恰為 0、1 者照收`, function() {
        //calls: 名稱 → 以 v 為第 1 個元素之呼叫; 其餘元素沿用 y
        let withFirst = (v) => [v, ...y.slice(1)]
        let calls = {
            'series[0].select': [(v) => ws.shiftMeanDiff([{ value: s, select: withFirst(v), lo: 0, hi: n }], shifts), '0 or 1'],
            'series[0].base': [(v) => ws.shiftMeanDiff([{ value: s, select: y, base: withFirst(v), lo: 0, hi: n }], shifts), '0 or 1'],
            'opt.mask': [(v) => ws.rocAuc(s, y, { mask: withFirst(v) }), '0 or 1'],
            'label': [(v) => ws.rocAuc(s, withFirst(v)), '0, 1 or a missing value'],
            'series[0].label': [(v) => ws.shiftAuc([{ score: s, label: withFirst(v), lo: 0, hi: n }], shifts), '0, 1 or a missing value'],
        }
        for (let [name, [f, desc]] of Object.entries(calls)) {
            for (let bad of ['1.00000000000000001', '0.99999999999999999', '0.99999999999999999999']) {
                assert.ok(Number(bad) === 1, `前提: ${bad} 轉為數字即為 1`)
                assert.throws(() => f(bad), { message: `invalid ${name}[0]: must be ${desc}` }, `${name} ${bad}`)
            }
            for (let [ok, v] of [['1.0', 1], ['1e0', 1], [' 1 ', 1], ['10e-1', 1], ['0', 0], ['0.0', 0], [-0, 0]]) {
                assert.deepStrictEqual(f(ok), f(v), `${name} ${JSON.stringify(ok)} 應與 ${v} 同`)
            }
        }
    })

    it(`不可讀之物件(R6): 已撤銷之 Proxy 與判型即拋錯者報 a readable object, 非一般物件報 an object`, function() {
        let rv = () => {
            let { proxy, revoke } = Proxy.revocable({}, {})
            revoke()
            return proxy
        }
        let getPrototypeOf = () => {
            throw new Error('SECRET-831')
        }
        let trap = () => new Proxy({}, { getPrototypeOf })
        let calls = [
            ['series[0]', (o) => ws.shiftMeanDiff([o], shifts)],
            ['series[0]', (o) => ws.shiftAuc([o], shifts)],
            ['cells[0]', (o) => ws.familyMaxZ([o])],
            ['conds[0]', (o) => ws.gradeCount([rk], [o])],
            ['model', (o) => ws.evalGradeProbs(o, gr, y)],
            ['res', (o) => ws.oneTailP(o, 1)],
        ]
        for (let [name, f] of calls) {
            for (let mk of [rv, trap]) {
                assert.throws(() => f(mk()), { message: `invalid ${name}: must be a readable object` }, name)
            }
            for (let bad of [[1], 5, 'x', null, new Map(), () => 1]) {
                assert.throws(() => f(bad), { message: `invalid ${name}: must be an object` }, `${name} 非一般物件`)
            }
        }
    })

    it(`訊息不含傳入之值(K9): 以特殊字串為無效之旗標、目標、位移、相位、級`, function() {
        let SECRET = 'SECRET-830'
        let calls = [
            () => ws.rocAuc(s, y, { mask: [SECRET] }),
            () => ws.shiftMeanDiff([{ value: s, select: [SECRET], lo: 0, hi: 1 }], [1]),
            () => ws.shiftAuc([{ score: s, label: y, lo: 0, hi: n }], [SECRET]),
            () => ws.trimRange(0, 1, { phase: [SECRET] }),
            () => ws.gradeCell([[SECRET]], [SECRET]),
            () => ws.oneTailP({ pHigh: 0.1, pLow: 0.2 }, SECRET),
            () => ws.makeShifts(SECRET),
            () => ws.rollingRank(s, { ties: SECRET }),
            () => ws.gradeCount([[0.5]], [{ side: SECRET, thr: 0.5 }]),
            () => ws.blockSumTest(s, [SECRET]),
            () => ws.signFlipMaxZ([[1, SECRET]], 1),
            () => ws.signFlipMaxZ([s], SECRET),
        ]
        for (let f of calls) {
            let msg = null
            try {
                f()
            }
            catch (err) {
                msg = err.message
            }
            assert.ok(typeof msg === 'string' && msg.startsWith('invalid ') && !msg.includes(SECRET), '訊息須為固定詞彙且不含傳入之值')
        }
    })

    it(`回傳一般陣列(非型別陣列); 不改動輸入`, function() {
        let s0 = s.slice()
        let y0 = y.slice()
        let outs = [
            ws.makeShifts(n, { minDistinct: 1 }),
            cellOf().nul,
            cellOf().shifts,
            ws.familyMaxZ([cellOf()]).maxZ,
            ws.familyMaxZ([cellOf()]).p,
            ws.gradeQuantile(rk, 3),
            ws.gradeCount([rk], [{ side: 'high', thr: 0.5 }]),
            ws.gradeCell([gr], [3]),
            ws.fitGradeProbs([{ grade: gr, label: y, lo: 0, hi: n }], 3).prob,
            ws.fitGradeMeans([{ grade: gr, value: s, lo: 0, hi: n }], 3).mean,
            ws.evalGradeProbs(ws.fitGradeProbs([{ grade: gr, label: y, lo: 0, hi: n }], 3), [{ grade: gr, label: y, lo: 0, hi: n }]).actual,
            ws.rollingRank(s, { window: 3 }),
            ws.rollingCorr(s, rk, { window: 3 }),
            ws.rollingCorrMean([s], rk, { window: 3 }),
            ws.rollingResid(s, rk, { window: 3 }),
            ws.rollingResid(s, rk, { window: 3, calcFit: true }).slope,
            ws.segmentKnots(s, 3).knots,
            ws.regLinearSpline(s, [0, 10, n - 1]),
            ws.blockSumTest(s, [2, 5]).each,
            ws.signFlipMaxZ([s, rk], 5).z,
            ws.signFlipMaxZ([s, rk], 5).p,
            ws.signFlipMaxZ([s, rk], 5, { step: 2 }).pRaw,
        ]
        for (let o of outs) {
            assert.ok(Array.isArray(o), '須為一般陣列')
        }
        assert.deepStrictEqual(s, s0)
        assert.deepStrictEqual(y, y0)
    })

    it(`匯出: 19 個新函數與 fitGradeMeans(R8)、rollingResid(R19)、blockSumTest(R25)、signFlipMaxZ(R26)皆自 WStatistic.mjs 具名匯出; 內部共用(src/core)不匯出`, function() {
        let names = ['rocAuc', 'shiftCapacity', 'makeShifts', 'shiftAuc', 'shiftMeanDiff', 'familyMaxZ', 'oneTailP', 'trimRange',
            'gradeQuantile', 'gradeCount', 'gradeCell', 'fitGradeProbs', 'fitGradeMeans', 'evalGradeProbs',
            'rollingRank', 'rollingCorr', 'rollingCorrMean', 'rollingResid', 'segmentKnots', 'segmentKnotsAvg', 'regLinearSpline', 'blockSumTest', 'signFlipMaxZ']
        for (let k of names) {
            assert.strictEqual(typeof ws[k], 'function', k)
        }
        for (let k of ['check', 'shift', 'shiftGrid', 'grade', 'corr', 'seg', 'prefix', 'fitRange', 'polyFit', 'strataOf', 'auc', 'sum']) {
            assert.strictEqual(ws[k], undefined, k)
        }
    })

})
