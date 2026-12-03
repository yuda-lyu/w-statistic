import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import * as ws from '../src/WStatistic.mjs'


//規則帳本 R6(位置對齊之序列函數之類別例外)與 R11(opt 之逐鍵分類): 19 個函數之共通契約
//  ①opt 之嚴格鍵給了而無效即拋 'invalid opt.<鍵>: …'; opt 非一般物件時, 有嚴格鍵之函數拋 'invalid opt: must be a readable object', 只有調校值者視為未給
//  ②調校值(K3)給了而無效改用預設, opt.debug 為 true 時經 funLog 警告且不含傳入之值
//  ③不可讀之輸入以固定訊息拋錯(不外洩原生錯誤)、訊息不含傳入之值(K9)
//  ④回傳一般陣列(非型別陣列); 不改動輸入
describe(`seriesInput 位置對齊之序列函數之共通契約`, function() {

    let n = 30
    let s = Array.from({ length: n }, (_, i) => ((i * 37) % 11) / 10)
    let y = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 1 : 0))
    let rk = Array.from({ length: n }, (_, i) => ((i * 7) % 10) / 10)
    let gr = Array.from({ length: n }, (_, i) => i % 3)
    let shifts = [1, 2, 3, 4, 5]
    let cellOf = () => ws.shiftAuc([{ score: s, label: y, lo: 0, hi: n }], shifts)

    //cases: 函數 → (opt) => 呼叫; strict: 嚴格鍵 → 無效值; k3: 調校值 → [無效值, 預設之描述]
    let cases = {
        rocAuc: { call: (o) => ws.rocAuc(s, y, o), strict: { lo: -1, hi: 'x', mask: [1, 2] } },
        shiftCapacity: { call: (o) => ws.shiftCapacity(n, o), strict: { step: 0, margin: -1 } },
        makeShifts: { call: (o) => ws.makeShifts(n, o), strict: { count: 0, step: 1.5, margin: 'x', minDistinct: 0, seed: -1, rng: 5 } },
        shiftAuc: { call: (o) => ws.shiftAuc([{ score: s, label: y, lo: 0, hi: n }], shifts, o), strict: { step: 0 } },
        shiftMeanDiff: { call: (o) => ws.shiftMeanDiff([{ value: s, select: y, lo: 0, hi: n }], shifts, o), strict: { step: 'x' } },
        familyMaxZ: { call: (o) => ws.familyMaxZ([cellOf()], o), strict: { level: 1.5 } },
        trimRange: { call: (o) => ws.trimRange(0, n, o), strict: { step: 0, phase: [0, 'x'] } },
        gradeQuantile: { call: (o) => ws.gradeQuantile(rk, 3, o), strict: { reverse: 1 } },
        rollingRank: { call: (o) => ws.rollingRank(s, o), strict: { ties: 'x', phase: [0] }, k3: { window: [0, '180'] } },
        rollingCorr: { call: (o) => ws.rollingCorr(s, rk, o), k3: { window: [1, '42'] } },
        rollingCorrMean: { call: (o) => ws.rollingCorrMean([s], rk, o), k3: { window: ['x', '42'] } },
        fitGradeProbs: { call: (o) => ws.fitGradeProbs([{ grade: gr, label: y, lo: 0, hi: n }], 3, o), k3: { minCount: -1, } },
        segmentKnots: { call: (o) => ws.segmentKnots(s, 3, o), k3: { lambda: [-1, '0'] } },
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
        assert.strictEqual(nKey, 19)
    })

    it(`調校值(K3)給了而無效改用預設、不拋錯; opt.debug 時經 funLog 警告一次, 不含傳入之值; 只有調校值之函數之 opt 非物件時視為未給`, function() {
        let nKey = 0
        for (let [fn, c] of Object.entries(cases)) {
            for (let [k, v] of Object.entries(c.k3 || {})) {
                let bad = Array.isArray(v) ? v[0] : v
                let logs = []
                getOptReader.resetWarned() //同一行程內同鍵只警告一次(mocha --parallel 之 worker 跨檔重用)
                let a = c.call({ [k]: bad, debug: true, funLog: (m) => logs.push(m) })
                let b = c.call({})
                assert.deepStrictEqual(a, b, `${fn} opt.${k}`)
                assert.ok(logs.length === 1 && logs[0].includes(`invalid opt.${k}: must be `) && logs[0].includes('using default'), `${fn}: ${JSON.stringify(logs)}`)
                nKey++
            }
            if (!c.strict && c.k3) {
                assert.deepStrictEqual(c.call('x'), c.call({}), fn)
                assert.deepStrictEqual(c.call([1]), c.call({}), fn)
            }
        }
        assert.strictEqual(nKey, 5)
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
            ['values', () => ws.rollingRank(rv())],
            ['x', () => ws.rollingCorr(rv(), rk)],
            ['xs', () => ws.rollingCorrMean(rv(), rk)],
            ['y', () => ws.segmentKnots(rv(), 3)],
            ['knots', () => ws.regLinearSpline(s, rv())],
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
            ws.evalGradeProbs(ws.fitGradeProbs([{ grade: gr, label: y, lo: 0, hi: n }], 3), [{ grade: gr, label: y, lo: 0, hi: n }]).actual,
            ws.rollingRank(s, { window: 3 }),
            ws.rollingCorr(s, rk, { window: 3 }),
            ws.rollingCorrMean([s], rk, { window: 3 }),
            ws.segmentKnots(s, 3).knots,
            ws.regLinearSpline(s, [0, 10, n - 1]),
        ]
        for (let o of outs) {
            assert.ok(Array.isArray(o), '須為一般陣列')
        }
        assert.deepStrictEqual(s, s0)
        assert.deepStrictEqual(y, y0)
    })

    it(`匯出: 19 個新函數皆自 WStatistic.mjs 具名匯出; 內部共用(src/core)不匯出`, function() {
        let names = ['rocAuc', 'shiftCapacity', 'makeShifts', 'shiftAuc', 'shiftMeanDiff', 'familyMaxZ', 'oneTailP', 'trimRange',
            'gradeQuantile', 'gradeCount', 'gradeCell', 'fitGradeProbs', 'evalGradeProbs',
            'rollingRank', 'rollingCorr', 'rollingCorrMean', 'segmentKnots', 'segmentKnotsAvg', 'regLinearSpline']
        for (let k of names) {
            assert.strictEqual(typeof ws[k], 'function', k)
        }
        for (let k of ['check', 'shift', 'shiftGrid', 'grade', 'corr', 'seg', 'prefix', 'fitRange', 'polyFit', 'strataOf', 'auc']) {
            assert.strictEqual(ws[k], undefined, k)
        }
    })

})
