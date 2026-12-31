import assert from 'assert'
import shiftCapacity from '../src/shiftCapacity.mjs'
import makeShifts from '../src/makeShifts.mjs'
import shiftAuc from '../src/shiftAuc.mjs'
import shiftMeanDiff from '../src/shiftMeanDiff.mjs'
import familyMaxZ from '../src/familyMaxZ.mjs'
import oneTailP from '../src/oneTailP.mjs'
import trimRange from '../src/trimRange.mjs'
import { nullSummary } from '../src/core/shift.mjs'
import { mulberry32, randnOf, same, refShiftAuc, refShiftMeanDiff, refFamilyMaxZ } from './tools/refStat.mjs'


//規則帳本 R7(循環位移檢驗): 位移之格、不重複抽樣、對照、族內校正、單尾 p、段之對齊
describe(`shiftTest 位移之格(shiftCapacity、makeShifts)`, function() {

    it(`可用位移 = 與 0 之循環距離 > margin 者(兩側對稱, 審計 F12), 個數 = max(0, m − 1 − 2·margin)`, function() {
        //R7「可用之位移為 min(k, m − k) > margin」之翻譯: 窮舉之集合與定義逐一相同
        for (let span of [3, 7, 20, 40, 41, 61]) {
            for (let step of [1, 2, 3]) {
                if (span % step !== 0) {
                    continue
                }
                for (let margin of [0, 1, 2, 5]) {
                    let m = span / step
                    let exp = []
                    for (let k = 1; k < m; k++) {
                        if (Math.min(k, m - k) > margin) {
                            exp.push(k * step)
                        }
                    }
                    assert.strictEqual(shiftCapacity(span, { step, margin }), exp.length)
                    if (exp.length >= 1) {
                        let got = makeShifts(span, { step, margin, minDistinct: 1, count: 10000000 })
                        assert.deepStrictEqual(got, exp, `span ${span} step ${step} margin ${margin}`)
                    }
                }
            }
        }
    })

    it(`預設 margin 0、count 300: 可用數 <= 300 時窮舉全部(含最接近 0 之位移 1 與 span − 1)`, function() {
        //R7「count >= 可用數時窮舉」(審計 F1、F2): 預設即完整循環群扣除實際之對齊
        let a = makeShifts(40)
        assert.strictEqual(a.length, 39)
        assert.strictEqual(a[0], 1)
        assert.strictEqual(a[38], 39)
        assert.strictEqual(shiftCapacity(40), 39)
    })

    it(`不重複抽樣(審計 F1): count < 可用數時恰 count 個相異、由小至大、皆為可用之位移`, function() {
        for (let seed = 1; seed <= 30; seed++) {
            let span = 50 + seed * 7
            let count = 5 + (seed % 20)
            let a = makeShifts(span, { count, seed, minDistinct: 1 })
            assert.strictEqual(a.length, count)
            assert.strictEqual(new Set(a).size, count, '位移須相異')
            for (let k = 1; k < a.length; k++) {
                assert.ok(a[k] > a[k - 1], '由小至大')
            }
            assert.ok(a.every((k) => Number.isSafeInteger(k) && k >= 1 && k <= span - 1))
        }
    })

    it(`抽樣之均勻性: 每個可用之位移被抽中之頻率約為 count ÷ 可用數`, function() {
        let span = 21
        let cnt = new Array(span).fill(0)
        let T = 4000
        for (let t = 1; t <= T; t++) {
            for (let k of makeShifts(span, { count: 5, seed: t, minDistinct: 1 })) {
                cnt[k]++
            }
        }
        //每個 1~20 期望 T × 5/20 = 1000, 標準差約 27
        for (let k = 1; k <= 20; k++) {
            assert.ok(Math.abs(cnt[k] - 1000) < 150, `位移 ${k} 之次數 ${cnt[k]}`)
        }
        assert.strictEqual(cnt[0], 0)
    })

    it(`同種子得同結果、不同種子得不同結果; 自給 rng 可用; seed 與 rng 擇一`, function() {
        let a = makeShifts(1000, { count: 50, seed: 7 })
        let b = makeShifts(1000, { count: 50, seed: 7 })
        let c = makeShifts(1000, { count: 50, seed: 8 })
        assert.deepStrictEqual(a, b)
        assert.ok(a.some((x, i) => x !== c[i]))
        let R = mulberry32(5)
        let d = makeShifts(1000, { count: 50, rng: R })
        assert.strictEqual(new Set(d).size, 50)
        assert.throws(() => makeShifts(1000, { seed: 1, rng: R }), { message: 'invalid opt.rng: must be omitted when opt.seed is given' })
        assert.throws(() => makeShifts(1000, { count: 5, rng: () => 1 }), { message: 'invalid opt.rng: must be a function that returns numbers within [0, 1)' })
        assert.throws(() => makeShifts(1000, { count: 5, rng: () => -0.25 }), { message: 'invalid opt.rng: must be a function that returns numbers within [0, 1)' })
        assert.throws(() => makeShifts(1000, { count: 5, rng: () => NaN }), { message: 'invalid opt.rng: must be a function that returns numbers within [0, 1)' })
        let rngThrow = () => {
            throw new Error('x')
        }
        assert.throws(() => makeShifts(1000, { count: 5, rng: rngThrow }), { message: 'invalid opt.rng: must be a function that returns numbers within [0, 1)' })
        assert.throws(() => makeShifts(1000, { count: 5, rng: 'x' }), { message: 'invalid opt.rng: must be a function' })
    })

    it(`拋錯: span 非正整數、非 step 之倍數、可用數 < minDistinct; opt 之嚴格鍵無效; 數字字串可用`, function() {
        assert.throws(() => makeShifts(0), { message: 'invalid span: must be a positive integer' })
        assert.throws(() => makeShifts(1.5), { message: 'invalid span: must be a positive integer' })
        assert.throws(() => makeShifts(40, { step: 6 }), { message: 'invalid span: must be a multiple of opt.step (align the segment with trimRange first)' })
        assert.throws(() => makeShifts(20), { message: 'invalid span: must be long enough to give at least opt.minDistinct distinct shifts (span / step - 1 - 2 * margin >= opt.minDistinct)' })
        assert.throws(() => makeShifts(100, { count: 0 }), { message: 'invalid opt.count: must be an integer from 1 to 10000000' })
        assert.throws(() => makeShifts(100, { margin: -1 }), { message: 'invalid opt.margin: must be a non-negative integer' })
        assert.throws(() => makeShifts(100, { seed: 1.5 }), { message: 'invalid opt.seed: must be an integer from 0 to 4294967295' })
        assert.throws(() => makeShifts(100, 5), { message: 'invalid opt: must be a readable object' })
        //候選位移於記憶體中建立, 段長之位置數上限 1e7(審查: 允許極大之安全整數段長而無資源上界)
        assert.throws(() => makeShifts(20000002, { step: 2 }), { message: 'invalid span: must be at most 10000000 times opt.step (the candidate shifts are built in memory)' })
        //上限之緊鄰(外審第 2 輪: m > 1e7 改為 m >= 1e7 之變異存活): 位置數恰為 1e7 者可用(只留中間 1 個候選)
        assert.deepStrictEqual(makeShifts(20000000, { step: 2, margin: 4999999, minDistinct: 1 }), [10000000])
        assert.deepStrictEqual(makeShifts('100', { count: '5', seed: '3' }), makeShifts(100, { count: 5, seed: 3 }))
        assert.strictEqual(shiftCapacity('42', { step: '6' }), 6)
    })

})


describe(`shiftTest 對照(shiftAuc、shiftMeanDiff)`, function() {

    let R = mulberry32(830)
    let randn = randnOf(R)

    //validShifts, 對每段長取模後非 0 且相異之位移(取自 1 ~ 最短段長 − 1)
    let validShifts = (minSpan, k) => {
        let pool = []
        for (let x = 1; x < minSpan; x++) {
            pool.push(x)
        }
        for (let i = pool.length - 1; i > 0; i--) {
            let j = Math.floor(R() * (i + 1))
            let t = pool[i]
            pool[i] = pool[j]
            pool[j] = t
        }
        return pool.slice(0, Math.min(k, pool.length))
    }

    it(`shiftAuc 與顯式位移之定義式一致: 60 案(1~3 條序列、分層、缺值、離散分數)`, function() {
        //R7「位移 sh 時第 i 根之目標取 label[lo + ((i − lo) + sh) mod span]、各層 AUC − 0.5 之平均之平均」之翻譯
        let maxd = 0
        let maxp = 0
        for (let t = 0; t < 60; t++) {
            let ns = 1 + Math.floor(R() * 3)
            let series = []
            for (let j = 0; j < ns; j++) {
                let n = 30 + Math.floor(R() * 60)
                let score = Array.from({ length: n }, () => (R() < 0.05 ? NaN : Math.floor(R() * 5)))
                let label = Array.from({ length: n }, () => (R() < 0.05 ? NaN : (R() < 0.35 ? 1 : 0)))
                let strata = R() < 0.5 ? Array.from({ length: n }, () => (R() < 0.05 ? NaN : Math.floor(R() * 3))) : undefined
                let lo = Math.floor(R() * 5)
                let hi = n - Math.floor(R() * 5)
                series.push({ score, label, lo, hi, strata })
            }
            let minSpan = Math.min(...series.map((o) => o.hi - o.lo))
            let shifts = validShifts(minSpan, 20)
            let a = shiftAuc(series, shifts)
            let b = refShiftAuc(series, shifts)
            assert.ok(same(a.v, b.v) || Math.abs(a.v - b.v) < 1e-12)
            for (let k = 0; k < shifts.length; k++) {
                assert.ok(same(a.nul[k], b.nul[k]) || Math.abs(a.nul[k] - b.nul[k]) < 1e-12)
            }
            maxd = Math.max(maxd, Number.isFinite(b.z) ? Math.abs(a.z - b.z) / Math.max(1, Math.abs(b.z)) : 0)
            maxp = Math.max(maxp, Math.abs(a.pHigh - b.pHigh) || 0, Math.abs(a.pLow - b.pLow) || 0)
            assert.strictEqual(a.nShift, b.nShift)
            assert.ok(same(a.pMin, b.nShift > 0 ? 1 / (b.nShift + 1) : NaN))
            assert.deepStrictEqual(a.shifts, shifts)
        }
        assert.ok(maxd < 1e-9, `z 之相對差[${maxd}]`)
        assert.ok(maxp < 1e-15, `p 之差[${maxp}]`)
    })

    it(`shiftAuc 單一序列有 40 萬層: 不拋錯, 統計量同分成 8 條序列者之平均`, function() {
        //每層 2 根; 整段之實際值為各層之平均, 故等長之 8 段各為一條序列時, 各序列之值之平均即為整段之值
        let nLayer = 400000
        let n = nLayer * 2
        let rnd = mulberry32(3)
        let score = Array.from({ length: n }, () => Math.floor(rnd() * 5))
        let label = score.map((_, i) => i % 2)
        let strata = score.map((_, i) => i >> 1)
        let whole = shiftAuc([{ score, label, strata, lo: 0, hi: n }], [1])
        let m = n / 8
        let parts = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => ({ score, label, strata, lo: k * m, hi: (k + 1) * m }))
        let cut = shiftAuc(parts, [1])
        assert.ok(whole.v !== 0 && Math.abs(whole.v - cut.v) < 1e-15, `${whole.v} ${cut.v}`)
        assert.strictEqual(whole.each[0], whole.v)
        //獨立算式: 每層恰一正一負, AUC 為 1、0.5 或 0
        let sum = 0
        for (let j = 0; j < nLayer; j++) {
            sum += Math.sign(score[2 * j + 1] - score[2 * j]) / 2
        }
        assert.ok(Math.abs(whole.v - sum / nLayer) < 1e-15, `${whole.v} ${sum / nLayer}`)
    })

    it(`shiftMeanDiff 與顯式位移之定義式一致: 60 案(含 base、缺值)`, function() {
        //R7「被選之值取 value[lo + ((q − lo) + sh) mod span]、減基準之平均(不動)」之翻譯
        for (let t = 0; t < 60; t++) {
            let n = 30 + Math.floor(R() * 60)
            let value = Array.from({ length: n }, () => (R() < 0.05 ? NaN : randn()))
            let select = Array.from({ length: n }, () => (R() < 0.2 ? 1 : 0))
            let base = R() < 0.5 ? Array.from({ length: n }, () => (R() < 0.8 ? 1 : 0)) : undefined
            let lo = Math.floor(R() * 5)
            let hi = n - Math.floor(R() * 5)
            let shifts = validShifts(hi - lo, 25)
            let a = shiftMeanDiff([{ value, select, base, lo, hi }], shifts)
            let b = refShiftMeanDiff([{ value, select, base, lo, hi }], shifts)
            assert.ok(same(a.v, b.v) || Math.abs(a.v - b.v) < 1e-12)
            for (let k = 0; k < shifts.length; k++) {
                assert.ok(same(a.nul[k], b.nul[k]) || Math.abs(a.nul[k] - b.nul[k]) < 1e-12, `nul[${k}]`)
            }
            assert.ok(same(a.pHigh, b.pHigh) && same(a.pLow, b.pLow))
        }
    })

    it(`位移先取模再相加(審計 F20): 極大之位移與其餘數之結果逐位相同`, function() {
        let n = 50
        let score = Array.from({ length: n }, () => randn())
        let label = Array.from({ length: n }, () => (R() < 0.4 ? 1 : 0))
        let value = Array.from({ length: n }, () => randn())
        let select = Array.from({ length: n }, () => (R() < 0.3 ? 1 : 0))
        //big ≡ 7 (mod 50), 且 big + 49 > 2^53(先相加會失去精度)
        let big = 9007199254740957
        assert.strictEqual(Number(BigInt(big) % BigInt(50)), 7)
        let a = shiftAuc([{ score, label, lo: 0, hi: n }], [big, 3])
        let b = shiftAuc([{ score, label, lo: 0, hi: n }], [7, 3])
        assert.strictEqual(a.nul[0], b.nul[0])
        let c = shiftMeanDiff([{ value, select, lo: 0, hi: n }], [big, 3])
        let d = shiftMeanDiff([{ value, select, lo: 0, hi: n }], [7, 3])
        assert.strictEqual(c.nul[0], d.nul[0])
        //參考解(BigInt 取模)亦同
        let e = refShiftAuc([{ score, label, lo: 0, hi: n }], [big])
        assert.ok(Math.abs(e.nul[0] - a.nul[0]) < 1e-12)
    })

    it(`位移之檢查: 重複、對段長取模為 0、取模後重複者拋錯(重複之位移會使 p 偏寬鬆, 審計 F1)`, function() {
        let o = { score: [1, 2, 3, 4, 5, 6], label: [0, 1, 0, 1, 1, 0], lo: 0, hi: 6 }
        let msg = (k) => `invalid shifts[${k}]: must be distinct and non-zero modulo the length (hi - lo) of every segment`
        assert.throws(() => shiftAuc([o], [1, 1]), { message: msg(1) })
        assert.throws(() => shiftAuc([o], [6]), { message: msg(0) })
        assert.throws(() => shiftAuc([o], [1, 7]), { message: msg(1) })
        assert.throws(() => shiftAuc([o], [2, 3, 9]), { message: msg(2) })
        assert.throws(() => shiftAuc([o], []), { message: 'invalid shifts: must be a non-empty array of non-negative integers' })
        assert.throws(() => shiftAuc([o], [1, -2]), { message: 'invalid shifts[1]: must be a non-negative integer' })
        assert.throws(() => shiftAuc([o], [1, 2.5]), { message: 'invalid shifts[1]: must be a non-negative integer' })
        assert.throws(() => shiftAuc([o], [2, 3], { step: 2 }), { message: 'invalid shifts[1]: must be a multiple of opt.step' })
        assert.throws(() => shiftAuc([{ ...o, hi: 5 }], [2], { step: 2 }), { message: 'invalid series[0].hi: must be an integer such that hi - lo is a multiple of opt.step (align the segment with trimRange first)' })
        assert.deepStrictEqual(shiftAuc([o], ['2', ' 4 ']).shifts, [2, 4])
    })

    it(`相位之連續(審計 F16): 段內相位跳號者拋錯; 給相位須給 opt.step; 連續者照算`, function() {
        let n = 24
        let score = Array.from({ length: n }, (_, i) => i % 7)
        let label = Array.from({ length: n }, (_, i) => (i % 5 === 0 ? 1 : 0))
        let phase = Array.from({ length: n }, (_, i) => i % 6)
        let r = shiftAuc([{ score, label, lo: 0, hi: 24, phase }], [6, 12, 18], { step: 6 })
        assert.ok(Number.isFinite(r.v))
        //缺一根: 第 10 根之後相位錯一格
        let gap = phase.map((p, i) => (i >= 10 ? (i + 1) % 6 : p))
        let msg = 'invalid series[0].phase[10]: must be continuous within [lo, hi) (phase[i] = (phase[lo] + i - lo) mod opt.step; fill missing bars with missing-value rows)'
        assert.throws(() => shiftAuc([{ score, label, lo: 0, hi: 24, phase: gap }], [6, 12, 18], { step: 6 }), { message: msg })
        assert.throws(() => shiftMeanDiff([{ value: score, select: label, lo: 0, hi: 24, phase: gap }], [6, 12, 18], { step: 6 }), { message: msg })
        assert.throws(() => shiftAuc([{ score, label, lo: 0, hi: 24, phase }], [6, 12, 18]), { message: 'invalid opt.step: must be a positive integer when a series has phase' })
    })

    it(`z、p、pMin、nShift 之定義; 對照全同者 z 為 NaN(判零只認全同, 微小而非零之變異照算)`, function() {
        let value = [1, 1, 1, 1, 5, 1, 1, 1]
        let select = [0, 0, 0, 0, 1, 0, 0, 0]
        let r = shiftMeanDiff([{ value, select, lo: 0, hi: 8 }], [1, 2, 3, 4, 5, 6, 7])
        assert.strictEqual(r.v, 3.5)
        assert.ok(Number.isNaN(r.z))
        assert.strictEqual(r.pHigh, 1 / 8)
        assert.strictEqual(r.pLow, 1)
        assert.strictEqual(r.nShift, 7)
        assert.strictEqual(r.pMin, 1 / 8)
        //微小之變異(1e-15 量級)不被判為 0
        let tiny = [0, 1e-15, 2e-15, 3e-15, 4e-15, 5e-15, 6e-15, 7e-15]
        let r2 = shiftMeanDiff([{ value: tiny, select, lo: 0, hi: 8 }], [1, 2, 3, 4, 5, 6, 7])
        assert.ok(Number.isFinite(r2.z))
        //同值容差: 數學上相等而差 1 ULP 之對照值(0.1 + 0.2 與 0.3)算入兩尾(保守); 前提: 兩值確實不等
        let v = 0.1 + 0.2
        assert.ok(v !== 0.3, '前提: 0.1 + 0.2 與 0.3 於浮點下不等')
        let ns = nullSummary(v, [0.3, 0.1, 0.5])
        assert.strictEqual(ns.pHigh, 3 / 4)
        assert.strictEqual(ns.pLow, 3 / 4)
        //極端量級(審查之例): 接近 1.7e308 之值之平均不溢位, 實際值與對照值有限
        let big = shiftMeanDiff([{ value: [1.7e308, 1.65e308, 1.6e308, 1.62e308], select: [1, 0, 0, 0], lo: 0, hi: 4 }], [1, 2, 3])
        assert.ok(Math.abs(big.v - 5.75e306) < 1e-9 * 5.75e306, `${big.v}`)
        assert.ok(big.nul.every(Number.isFinite) && big.nShift === 3)
        //值橫跨 ±1e308(減去基準之平均 0.25e308 會溢位)時不平移, 照原值算: 被選 1.6e308 − 0.25e308 = 1.35e308;
        //位移 1、2 取 0、1e308(−2.5e307、7.5e307); 位移 3 取 −1.6e308, 真值 −1.85e308 逾 Number.MAX_VALUE 為缺值(JSDoc 之定義)
        let wide = shiftMeanDiff([{ value: [-1.6e308, 1.6e308, 0, 1e308], select: [0, 1, 0, 0], lo: 0, hi: 4 }], [1, 2, 3])
        assert.ok(Math.abs(wide.v - 1.35e308) < 1e-12 * 1.35e308, `${wide.v}`)
        assert.ok(Math.abs(wide.nul[0] + 2.5e307) < 1e-12 * 2.5e307 && Math.abs(wide.nul[1] - 7.5e307) < 1e-12 * 7.5e307 && Number.isNaN(wide.nul[2]), JSON.stringify(wide.nul.map(String)))
    })

    it(`shiftMeanDiff 共同偏移大而差異接近機器精度(外審第 2 輪之例): 各位移統計量之次序與 p 同精確值`, function() {
        //R7「統計量為兩平均之差」對共同之常數不變: 值 = 1 + c·ε(c 為小整數), 精確之 p 以 c 本身算出(整數之平均與差無捨入之次序錯置)
        let e = Number.EPSILON
        let c = [-2, 0, -1, NaN, 0, NaN, -4, 2, 0]
        let value = c.map((u) => 1 + u * e)
        let select = [1, 1, 1, 0, 0, 1, 1, 1, 1]
        let shifts = [1, 2, 3, 4, 5, 6, 7, 8]
        let ex = refShiftMeanDiff([{ value: c, select, lo: 0, hi: 9 }], shifts)
        assert.strictEqual(ex.pHigh, 8 / 9, '前提: 精確之上尾 p 為 8/9(外審之推導)')
        let r = shiftMeanDiff([{ value, select, lo: 0, hi: 9 }], shifts)
        assert.strictEqual(r.pHigh, ex.pHigh)
        assert.strictEqual(r.pLow, ex.pLow)
        //各位移之統計量為精確值之 ε 倍(次序相同)
        let rank = (a) => a.map((x) => a.filter((y) => y < x).length)
        assert.deepStrictEqual(rank(r.nul), rank(ex.nul))
        //外審第 3 輪: 減中心須精確才減. [1e308, −1e308, 3] 減 1 時兩極值不變而平均錯; 精確之觀測 0、對照 0.25, 兩尾 (1, 1/2)
        let m1 = shiftMeanDiff([{ value: [1e308, -1e308, 3, 1.25, 1.25, 1.25, 1], select: [1, 1, 1, 0, 0, 0, 0], base: [0, 0, 0, 0, 0, 0, 1], lo: 0, hi: 7 }], [3])
        assert.ok(m1.v === 0 && m1.nul[0] === 0.25 && m1.pHigh === 1 && m1.pLow === 0.5, JSON.stringify(m1))
        //同型擴至 21 個 1.25、位移 3..22: 20 個對照皆大於觀測 0, 精確上尾 1、下尾 1/21(誤減中心得上尾 1/21, 改變 5% 之判定)
        let vals = [1e308, -1e308, 3].concat(new Array(21).fill(1.25), [1])
        let m2 = shiftMeanDiff([{ value: vals, select: vals.map((_, i) => (i < 3 ? 1 : 0)), base: vals.map((_, i) => (i === vals.length - 1 ? 1 : 0)), lo: 0, hi: vals.length }], Array.from({ length: 20 }, (_, k) => k + 3))
        assert.ok(m2.pHigh === 1 && m2.pLow === 1 / 21, `${m2.pHigh} ${m2.pLow}`)
        //段外之值不影響段內之減中心(外審第 3 輪: 段外之 −MAX 曾使段內不減而次序錯置): 共同偏移之例 × 2^1023, 段外加 −MAX, 上尾仍 8/9
        let big2 = c.map((u) => (1 + u * e) * 2 ** 1023).concat([-Number.MAX_VALUE])
        let m3 = shiftMeanDiff([{ value: big2, select: select.concat([0]), lo: 0, hi: 9 }], shifts)
        assert.strictEqual(m3.pHigh, ex.pHigh)
        //外審第 4 輪: 精確檢查只取實際用到之值. step 6、select 與 base 只在相位 0 時, 未用到之相位 1 之 1e308 不得使減中心失效(修前 (4/9, 8/9))
        let v6 = []
        let s6 = []
        let b6 = []
        let i6 = []
        for (let i = 0; i < 9; i++) {
            for (let p = 0; p < 6; p++) {
                v6.push(p === 0 ? 1 + c[i] * e : (p === 1 && i === 0 ? 1e308 : 1))
                i6.push(p === 0 ? c[i] : 0)
                s6.push(p === 0 ? select[i] : 0)
                b6.push(p === 0 ? 1 : 0)
            }
        }
        let sh6 = shifts.map((k) => 6 * k)
        let ph6 = v6.map((_, i) => i % 6)
        let ex6 = refShiftMeanDiff([{ value: i6, select: s6, base: b6, lo: 0, hi: 54 }], sh6)
        assert.ok(ex6.pHigh === 8 / 9, '前提: 整數版之精確上尾 8/9')
        let m4 = shiftMeanDiff([{ value: v6, select: s6, base: b6, phase: ph6, lo: 0, hi: 54 }], sh6, { step: 6 })
        assert.ok(m4.pHigh === ex6.pHigh && m4.pLow === ex6.pLow, `${m4.pHigh} ${m4.pLow}`)
        //用到之值含「只在位移下才被選到之根」: 位移 3 之窗為 [1e308, −1e308, 3](精確平均 1, 減基準 1 為 0), 須照原值算; 只看位移 0 之根而減中心者得 2/3(上尾錯)
        let w9 = [1 + e, 1 + e, 1 + e, 1e308, -1e308, 3, 1, 1, 1]
        let s9 = [1, 1, 1, 0, 0, 0, 0, 0, 0]
        let b9 = [0, 0, 0, 0, 0, 0, 1, 1, 1]
        let m6 = shiftMeanDiff([{ value: w9, select: s9, base: b9, lo: 0, hi: 9 }], [3])
        assert.ok(m6.v === e && m6.nul[0] === 0 && m6.pHigh === 0.5, JSON.stringify({ v: m6.v, nul: m6.nul, pHigh: m6.pHigh }))
        //外審第 4 輪: 用到之值有被減中心放大者(|u − ref| > |u|)不減(基準 2^52 而被選為小整數, 減後放大而多捨入; 兩序列之 2^52 相消時修前 pLow 5/11, 精確 3/11)
        let z0 = [1, 2, 2, 0, 2, 2, 3, 2, 2, 1, 1, 4, 4, 0, 1, 1, 3, 1, 2, 0, 1, 3, 4, 1]
        let sel25 = Array.from({ length: 25 }, (_, i) => (i < 11 ? 1 : 0))
        let bas25 = Array.from({ length: 25 }, (_, i) => (i === 24 ? 1 : 0))
        let sh10 = Array.from({ length: 10 }, (_, k) => k + 1)
        //位移 1..10 時被選之窗(0..20)不含基準之根(24), 兩序列之 ±2^52 恰相消: 精確之次序即「被選之小整數之平均」之次序
        let ex25 = refShiftMeanDiff([{ value: z0.concat([0]), select: sel25, base: bas25, lo: 0, hi: 25 }], sh10)
        assert.ok(ex25.pLow === 3 / 11, '前提: 精確之下尾 3/11')
        let m5 = shiftMeanDiff([{ value: z0.concat([2 ** 52]), select: sel25, base: bas25, lo: 0, hi: 25 }, { value: new Array(24).fill(0).concat([-(2 ** 52)]), select: sel25, base: bas25, lo: 0, hi: 25 }], sh10)
        assert.ok(m5.pHigh === ex25.pHigh && m5.pLow === ex25.pLow, `${m5.pHigh} ${m5.pLow}`)
        //平移不得吞掉小值(外審之溢位例): 基準只取 0 而被選之值 1e308 時, 對照 [-0.75, 0.75] 照原值; z = 1e308 ÷ 0.75 可表示, 不因中間溢位而為 Infinity
        let r2 = shiftMeanDiff([{ value: [1e308, -0.75, 0.75, 0], select: [1, 0, 0, 0], base: [0, 0, 0, 1], lo: 0, hi: 4 }], [1, 2])
        assert.deepStrictEqual(r2.nul, [-0.75, 0.75])
        assert.ok(Math.abs(r2.z - 1e308 / 0.75) < 1e-12 * (1e308 / 0.75), `${r2.z}`)
    })

    it(`z 之中心化(外審第 2 輪之例): 近常數之對照不失離差; nullSummary 與 familyMaxZ 之 z 同精確值`, function() {
        //R7「z = (v − mean) ÷ sd」: v = 1、對照 [1, 1 + ε] 之精確 z = −1; 對照 [1, 1, 1 + ε] 之精確 sd = ε√2 ÷ 3
        let e = Number.EPSILON
        assert.ok(Math.abs(nullSummary(1, [1, 1 + e]).z + 1) < 1e-12)
        let ns = nullSummary(1, [1, 1, 1 + e])
        assert.ok(Math.abs(ns.z + 1 / Math.sqrt(2)) < 1e-12 && Math.abs(ns.sd - e * Math.sqrt(2) / 3) < 1e-12 * e, JSON.stringify(ns))
        //familyMaxZ 之對稱標準化(實際值併入): [1, 1, 1 + ε] 之 z(1) = −1/√2
        let fz = familyMaxZ([{ v: 1, nul: [1, 1 + e], shifts: [1, 2] }]).z[0]
        assert.ok(Math.abs(fz + 1 / Math.sqrt(2)) < 1e-12, `${fz}`)
        //值橫跨 ±1.7e308(減中心會溢位)時不減中心, 照縮放計算
        let w = nullSummary(1.7e308, [-1.7e308, 0, 1.7e308])
        assert.ok(Math.abs(w.z - Math.sqrt(1.5)) < 1e-12 && w.mean === 0, JSON.stringify(w))
        //對照 [−1, 1, 1] × 1.7e308: 減中心(平均 0.567e308)時 −1.7e308 之離差溢位, 不減中心照縮放計算; z(0) = −1 ÷ (2√2)
        let w1 = nullSummary(0, [-1.7e308, 1.7e308, 1.7e308])
        assert.ok(Math.abs(w1.z + 1 / (2 * Math.sqrt(2))) < 1e-12 && Number.isFinite(w1.sd), JSON.stringify(w1))
        //v − 中心溢位而真值可表示: 對照 [1.7e308, 1.6e308](平均 1.65e308、sd 5e306), v = −1.7e308 之 z = −67
        let w2 = nullSummary(-1.7e308, [1.7e308, 1.6e308])
        assert.ok(Math.abs(w2.z + 67) < 1e-9, `${w2.z}`)
        //外審第 3 輪: 減中心不精確者不減. 對照 [1e308, −1e308, 3] 之精確平均 1, v = 1 之 z 為 0(單格與族內)
        let w3 = nullSummary(1, [1e308, -1e308, 3])
        assert.ok(w3.mean === 1 && w3.z === 0, JSON.stringify(w3))
        assert.strictEqual(familyMaxZ([{ v: 1, nul: [1e308, -1e308, 3], shifts: [1, 2, 3] }]).z[0], 0)
        //平方離差以補償加總(外審第 3 輪: 逐項累加時與次序有關): [1, −1] 與 50 萬個 ±2^-27 之 sd, 兩種次序皆為精確捨入值
        let alt = Array.from({ length: 500000 }, (_, i) => (i % 2 ? 2 ** -27 : -(2 ** -27)))
        let sdEx = 0.0019999960000258777
        assert.strictEqual(nullSummary(0, [1, -1].concat(alt)).sd, sdEx)
        assert.strictEqual(nullSummary(0, alt.concat([1, -1])).sd, sdEx)
    })

    it(`輸入: 數字字串與缺值(K7、R6)、select/base 非 0/1 拋錯並帶索引、series 非物件、不可讀之元素`, function() {
        let value = [1, 2, 3, 4, 5, 6, 7, 8]
        let select = [0, 1, 0, 0, 1, 0, 0, 1]
        let a = shiftMeanDiff([{ value, select, lo: 0, hi: 8 }], [1, 2, 3])
        let b = shiftMeanDiff([{ value: value.map(String), select: select.map(String), lo: '0', hi: '8' }], ['1', '2', '3'])
        assert.deepStrictEqual(a, b)
        let c = shiftMeanDiff([{ value: [1, null, 3, '-', 5, 6, 7, 8], select, lo: 0, hi: 8 }], [1, 2, 3])
        let d = shiftMeanDiff([{ value: [1, NaN, 3, NaN, 5, 6, 7, 8], select, lo: 0, hi: 8 }], [1, 2, 3])
        assert.deepStrictEqual(c, d)
        assert.throws(() => shiftMeanDiff([{ value, select: [0, 1, 2, 0, 1, 0, 0, 1], lo: 0, hi: 8 }], [1]), { message: 'invalid series[0].select[2]: must be 0 or 1' })
        assert.throws(() => shiftMeanDiff([{ value, select, base: [1, 1, 1, null, 1, 1, 1, 1], lo: 0, hi: 8 }], [1]), { message: 'invalid series[0].base[3]: must be 0 or 1' })
        assert.throws(() => shiftMeanDiff([5], [1]), { message: 'invalid series[0]: must be an object' })
        assert.throws(() => shiftMeanDiff([], [1]), { message: 'invalid series: must be a non-empty array of { value, select, lo, hi }' })
        assert.throws(() => shiftAuc([{ score: [1, 2], label: [0, 1], lo: 1, hi: 1 }], [1]), { message: 'invalid series[0].hi: must be an integer with lo < hi <= the length of score' })
        assert.throws(() => shiftAuc([{ score: [1, 2], label: [0, 1], lo: 0, hi: 2, strata: [0, -1] }], [1]), { message: 'invalid series[0].strata[1]: must be a non-negative integer or a missing value' })
        //轉換後有精度遺失之整數字串(K7、iseint)不得被當成整數
        assert.throws(() => shiftAuc([{ score: [1, 2], label: [0, 1], lo: 0, hi: 2, strata: [0, '1.00000000000000001'] }], [1]), { message: 'invalid series[0].strata[1]: must be a non-negative integer or a missing value' })
        let o = {}
        Object.defineProperty(o, 'score', {
            enumerable: true,
            get() {
                throw new Error('boom')
            },
        })
        assert.throws(() => shiftAuc([o], [1]), { message: 'invalid series[0]: must be a readable object' })
        //物件陣列之元素讀取拋錯: 訊息帶元素之索引(V19; 外審第 2 輪)
        let arr = [{ score: [1, 2], label: [0, 1], lo: 0, hi: 2 }, null]
        Object.defineProperty(arr, 1, {
            get() {
                throw new Error('boom')
            },
        })
        assert.throws(() => shiftAuc(arr, [1]), { message: 'invalid series[1]: must be a readable value' })
        //清單之 length 須為非負安全整數(外審第 3 輪: Proxy 之 length 為物件時轉型拋出傳入之訊息, NaN 時跳過非空檢查); 訊息不含傳入之字串(K9)
        let lenOf = (len) => new Proxy([{ score: [1, 2], label: [0, 1], lo: 0, hi: 2 }], {
            get(t, k) {
                return k === 'length' ? len : t[k]
            },
        })
        let bad = {
            valueOf() {
                throw new Error('SECRET-830')
            },
        }
        for (let len of [bad, NaN, 1.25, -1, 2 ** 53, '1']) {
            let msg = null
            try {
                shiftAuc(lenOf(len), [1])
            }
            catch (err) {
                msg = err.message
            }
            assert.ok(msg === 'invalid series: must be a readable array', '清單之 length 無效時應以固定訊息拋錯')
        }
    })

})


describe(`shiftTest 族內校正(familyMaxZ)與單尾 p(oneTailP)`, function() {

    let R = mulberry32(8301)
    let randn = randnOf(R)

    let mkCell = (S, scale, shifts) => {
        let nul = Array.from({ length: S }, () => (R() < 0.03 ? NaN : randn() * scale))
        return { v: randn() * 2.5 * scale, nul, shifts }
    }

    it(`與定義式一致: 50 案(1~5 格、尺度不同、含全同之格、實際值不可算之格與缺值)`, function() {
        //R7「各格以實際值與對照值一起標準化, 每個位移取全族之最大 |z|、族內 p = (≥ 之個數 + 1) ÷ (S + 1)」之翻譯
        for (let t = 0; t < 50; t++) {
            let K = 1 + Math.floor(R() * 5)
            let S = 20 + Math.floor(R() * 100)
            let shifts = Array.from({ length: S }, (_, k) => k + 1)
            let cells = Array.from({ length: K }, (_, c) => mkCell(S, 1 + c, shifts))
            if (R() < 0.3) {
                cells[0].nul = cells[0].nul.map(() => 0.25)
                cells[0].v = 0.25
            }
            if (K > 1 && R() < 0.3) {
                cells[K - 1].v = NaN
            }
            let a = familyMaxZ(cells)
            let b = refFamilyMaxZ(cells)
            assert.strictEqual(a.nShift, b.S)
            a.maxZ.forEach((x, s) => assert.ok(x === b.mx[s] || Math.abs(x - b.mx[s]) < 1e-12, `maxZ[${s}]`))
            a.p.forEach((x, j) => assert.ok(same(x, b.p[j]), `p[${j}]`))
            a.z.forEach((x, j) => assert.ok(same(x, b.z[j]) || Math.abs(x - b.z[j]) < 1e-12, `z[${j}]`))
        }
    })

    it(`對稱標準化之精確案(審查之反例): 完整循環群、真零假設下, 單格族之拒絕次數不超過 floor(α × 群之大小)`, function() {
        //R7「完整循環群下實際值與對照值可互換 ⇒ P(p <= α) <= α」之翻譯: 分數 [1, −1, 0 × 19]、唯一之正例(或被選之根)逐一放在 21 個位置(均勻)
        //修前(對照值單獨標準化): 兩個極端位置之族內 p 皆為 1/21, 5% 檢驗拒絕 2/21 = 9.52%
        let n = 21
        let score = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : (i === 1 ? -1 : 0)))
        let sh = makeShifts(n, { minDistinct: 1 })
        assert.strictEqual(sh.length, 20)
        let rejA = 0
        let rejM = 0
        for (let j = 0; j < n; j++) {
            let label = Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))
            let a = shiftAuc([{ score, label, lo: 0, hi: n }], sh)
            let m = shiftMeanDiff([{ value: score, select: label, lo: 0, hi: n }], sh)
            rejA += familyMaxZ([a]).p[0] <= 0.05 ? 1 : 0
            rejM += familyMaxZ([m]).p[0] <= 0.05 ? 1 : 0
        }
        assert.ok(rejA <= Math.floor(0.05 * n), `AUC 之拒絕 ${rejA}/${n}`)
        assert.ok(rejM <= Math.floor(0.05 * n), `平均差之拒絕 ${rejM}/${n}`)
    })

    it(`不可算之對照(外審第 2 輪之反例): 分數含缺值使部分位移之統計量為 NaN 時, 不自 S 剔除而算為不利於實際值; 完整群下單尾與族內之拒絕數皆不超過 floor(α × 21)`, function() {
        //R7「不可算之對照兩尾皆算為不利於實際值」之翻譯: 修前剔除 NaN 使 S = 19, pHigh 下限 1/20 = 0.05 而拒絕
        let n = 21
        let score = Array.from({ length: n }, (_, i) => (i === 0 ? 1 : (i === 1 ? -1 : (i === n - 1 ? NaN : 0))))
        let sh = makeShifts(n, { minDistinct: 1 })
        let rejH = 0
        let rejF = 0
        let missSeen = 0
        for (let j = 0; j < n; j++) {
            let label = Array.from({ length: n }, (_, i) => (i === j ? 1 : 0))
            let a = shiftAuc([{ score, label, lo: 0, hi: n }], sh)
            missSeen += a.nMissing
            rejH += a.pHigh <= 0.05 ? 1 : 0
            rejF += familyMaxZ([a]).p[0] <= 0.05 ? 1 : 0
            assert.strictEqual(a.nShift, 20)
        }
        assert.ok(missSeen > 0, '前提: 確有不可算之對照')
        assert.ok(rejH <= 1, `單尾之拒絕 ${rejH}/${n}`)
        assert.ok(rejF <= 1, `族內之拒絕 ${rejF}/${n}`)
        //正例在分數 1 之根: 實際值為最大, 1 個對照不可算 ⇒ pHigh = (0 + 1 + 1) ÷ 21、pLow = (19 + 1 + 1) ÷ 21(兩尾皆計入不可算者)
        let top = shiftAuc([{ score, label: score.map((_, i) => (i === 0 ? 1 : 0)), lo: 0, hi: n }], sh)
        assert.strictEqual(top.nMissing, 1)
        assert.strictEqual(top.pHigh, 2 / 21)
        assert.strictEqual(top.pLow, 21 / 21)
    })

    it(`門檻與 p 之判定一致(審計 F19): |z| > thr ⇔ p <= 1 − level, 各 level 與 S(含 thr 為 ±Infinity 之兩端)`, function() {
        //R7「發現之判定以 p 為準, thr 為等價之門檻(回傳之 z)」之翻譯
        let nCmp = 0
        for (let level of [1e-12, 0.5, 0.8, 0.9, 0.95, 0.99]) {
            for (let S of [2, 3, 5, 10, 19, 20, 21, 39, 99, 100, 199]) {
                let shifts = Array.from({ length: S }, (_, k) => k + 1)
                let cell = mkCell(S, 1, shifts)
                cell.nul = cell.nul.map((x) => (Number.isFinite(x) ? x : 0.1))
                for (let vv of [0, 0.3, 0.5, 1, 1.5, 2, 2.5, 3, 5, 100, -4]) {
                    let r = familyMaxZ([{ ...cell, v: vv }], { level })
                    let byP = r.p[0] <= (1 - level) * (1 + 1e-9)
                    let byThr = Math.abs(r.z[0]) > r.thr
                    assert.strictEqual(byThr, byP, `level ${level} S ${S} v ${vv}: thr ${r.thr} p ${r.p[0]}`)
                    nCmp++
                }
                let r0 = familyMaxZ([cell], { level })
                if (r0.thr === Infinity) {
                    assert.ok((1 / (S + 1)) > (1 - level) * (1 + 1e-9), 'thr 為 Infinity 時 p 之下限須大於 α')
                }
                if (r0.thr === -Infinity) {
                    assert.ok((1 - level) * (1 + 1e-9) >= 1, 'thr 為 -Infinity 時 p 之上限須不大於 α')
                }
                assert.ok(r0.thr !== undefined && !Number.isNaN(r0.thr), `thr 不得為 undefined 或 NaN(level ${level} S ${S})`)
            }
        }
        assert.ok(nCmp > 600)
        //審查之例: level 1e-12、S = 2 時 thr 須為 -Infinity(修前為 undefined)
        assert.strictEqual(familyMaxZ([{ v: 0.5, nul: [0, 1], shifts: [1, 2] }], { level: 1e-12 }).thr, -Infinity)
        //審計 F19 之例: S = 10, 實際值超過全部對照, p = 1/11 > 0.05, thr 為 Infinity
        let shifts = Array.from({ length: 10 }, (_, k) => k + 1)
        let cell = mkCell(10, 1, shifts)
        cell.nul = cell.nul.map((x) => (Number.isFinite(x) ? x : 0.2))
        let r = familyMaxZ([{ ...cell, v: 50 }])
        assert.strictEqual(r.p[0], 1 / 11)
        assert.strictEqual(r.thr, Infinity)
    })

    it(`各格須來自同一組位移且次序相同(審計 F18): 次序不同、值不同、缺 shifts 或 v 者拋錯; v 收數字字串(K7)與缺值`, function() {
        let shifts = [1, 2, 3, 4, 5]
        let a = mkCell(5, 1, shifts)
        //等長而值或次序不同者, 訊息帶第一個不同之索引(V19)
        let b = mkCell(5, 2, [2, 1, 3, 4, 5])
        assert.throws(() => familyMaxZ([a, b]), { message: 'invalid cells[1].shifts[0]: must be the same shift as cells[0].shifts (same values in the same order)' })
        let c = mkCell(5, 2, [1, 2, 3, 4, 6])
        assert.throws(() => familyMaxZ([a, c]), { message: 'invalid cells[1].shifts[4]: must be the same shift as cells[0].shifts (same values in the same order)' })
        let c2 = { v: 1, nul: [0.1, 0.2, 0.3, 0.4], shifts: [1, 2, 3, 4] }
        assert.throws(() => familyMaxZ([a, c2]), { message: 'invalid cells[1].shifts: must be the same shifts as cells[0].shifts (same values in the same order)' })
        let d = { ...a }
        delete d.shifts
        assert.throws(() => familyMaxZ([d]), { message: 'invalid cells[0].shifts: must be an array' })
        let e = { ...a }
        delete e.v
        assert.throws(() => familyMaxZ([e]), { message: 'invalid cells[0].v: must be a number (the result of shiftAuc or shiftMeanDiff)' })
        assert.throws(() => familyMaxZ([{ ...a, nul: [1, 2] }]), { message: 'invalid cells[0].nul: must be a non-empty array with the same length as shifts' })
        assert.throws(() => familyMaxZ([a], { level: 1 }), { message: 'invalid opt.level: must be a number between 0 and 1 (exclusive)' })
        assert.throws(() => familyMaxZ([a], 'x'), { message: 'invalid opt: must be a readable object' })
        assert.deepStrictEqual(familyMaxZ([a], { level: '0.9' }), familyMaxZ([a], { level: 0.9 }))
        assert.deepStrictEqual(familyMaxZ([{ ...a, v: String(a.v) }]), familyMaxZ([a]))
        assert.ok(Number.isNaN(familyMaxZ([{ ...a, v: null }]).p[0]))
        //自有之 v 為 undefined 亦為缺值(R6; 外審第 3 輪), 與沒有 v 之欄(拋錯)分開
        assert.ok(Number.isNaN(familyMaxZ([{ ...a, v: undefined }]).p[0]))
    })

    it(`與 shiftAuc 串接: 同一組位移之多格可直接傳入; 極端量級之格之 z 有限`, function() {
        let n = 120
        let label = Array.from({ length: n }, () => (R() < 0.3 ? 1 : 0))
        let sh = makeShifts(n, { count: 50, seed: 3 })
        let cells = [0, 1, 2].map(() => shiftAuc([{ score: Array.from({ length: n }, () => randn()), label, lo: 0, hi: n }], sh))
        let r = familyMaxZ(cells)
        assert.strictEqual(r.nShift, 50)
        assert.strictEqual(r.p.length, 3)
        //審查之例: 對照值 ±1e300 量級時, 母體標準差修前溢位為 Infinity(z 為 0)
        let big = familyMaxZ([{ v: -1.5e300, nul: [-5e299, 5e299, 1.5e300], shifts: [1, 2, 3] }])
        assert.ok(Number.isFinite(big.z[0]) && big.z[0] < -1, `${big.z[0]}`)
        //單格之描述(nullSummary)亦以縮放計算: z ≈ −2.449489742783178(修前 ×1e300 為 0、×1e-300 為 −Infinity)
        for (let f of [1, 1e300, 1e-300]) {
            let ns = nullSummary(-1.5 * f, [-0.5 * f, 0.5 * f, 1.5 * f])
            assert.ok(Math.abs(ns.z - (-2 / Math.sqrt(2 / 3))) < 1e-12 && Number.isFinite(ns.sd) && ns.sd > 0, `×${f}: z ${ns.z} sd ${ns.sd}`)
        }
        //實際值極大而對照值極小(外審第 2 輪之例): 對照之平均與標準差以對照值本身之量級計算, 不因與實際值一起縮放而下溢為 0
        let hs = nullSummary(1e300, [1e-300, 2e-300, 3e-300])
        assert.ok(Math.abs(hs.mean - 2e-300) < 1e-312 && Math.abs(hs.sd - 8.16496580927726e-301) < 1e-312, `mean ${hs.mean} sd ${hs.sd}`)
        assert.strictEqual(hs.pHigh, 1 / 4)
    })

    it(`對稱標準化之邊界: 全同之格(平均不精確者)p 為 NaN; |z| 之近同值(差數個 ULP)算同值`, function() {
        //全同之值於縮放後之平均可不精確(1/37 × 19 個), 須以「全同」判定排除, 不得得 ±Infinity 或極大之 z
        let x = 1 / 37
        let flat = familyMaxZ([{ v: x, nul: new Array(18).fill(x), shifts: Array.from({ length: 18 }, (_, k) => k + 1) }])
        assert.ok(Number.isNaN(flat.p[0]) && Number.isNaN(flat.z[0]), `p ${flat.p[0]} z ${flat.z[0]}`)
        //近同值: 實際值 0.1 與對照值 0.7 對平均 0.4 數學上對稱, 浮點之 |z| 差約 7e-16; 須算同值, p = 2/5(不得為 1/5)
        let r = familyMaxZ([{ v: 0.1, nul: [0.7, 0.4, 0.4, 0.4], shifts: [1, 2, 3, 4] }])
        let d = Math.abs(r.z[0]) - Math.max(...r.maxZ)
        assert.ok(d !== 0 && Math.abs(d) < 1e-12, `前提: 兩 |z| 於浮點下不等而差極小(${d})`)
        assert.strictEqual(r.p[0], 2 / 5)
    })

    it(`oneTailP: 1 取 pHigh、-1 取 pLow(數字字串亦可; 缺值回 NaN); p 不在 (0, 1] 或缺欄者拋錯`, function() {
        let res = { pHigh: 0.02, pLow: 0.99 }
        assert.strictEqual(oneTailP(res, 1), 0.02)
        assert.strictEqual(oneTailP(res, -1), 0.99)
        assert.strictEqual(oneTailP(res, '-1'), 0.99)
        assert.strictEqual(oneTailP({ pHigh: '0.17', pLow: '0.9' }, 1), 0.17)
        assert.ok(Number.isNaN(oneTailP({ pHigh: null, pLow: null }, 1)), 'JSON 往返後之 null 為缺值')
        //單一類別之 shiftAuc 之實際回傳: 兩尾皆 NaN, 取出亦須為 NaN(不得變成 1)
        let one = shiftAuc([{ score: [1, 2, 3, 4], label: [1, 1, 1, 1], lo: 0, hi: 4 }], [1, 2, 3])
        assert.ok(Number.isNaN(oneTailP(one, 1)) && Number.isNaN(oneTailP(one, -1)))
        assert.throws(() => oneTailP({ pHigh: -3, pLow: 0.5 }, 1), { message: 'invalid res.pHigh: must be a p value within (0, 1] or a missing value' })
        assert.throws(() => oneTailP({ pHigh: 0.5, pLow: 0 }, 1), { message: 'invalid res.pLow: must be a p value within (0, 1] or a missing value' })
        assert.throws(() => oneTailP(res, 0), { message: 'invalid sign: must be 1 or -1' })
        assert.throws(() => oneTailP(res, 2), { message: 'invalid sign: must be 1 or -1' })
        assert.throws(() => oneTailP({ pHigh: 0.1 }, 1), { message: 'invalid res: must be a result of shiftAuc or shiftMeanDiff' })
        //有此自有欄而值為 undefined(R6 之缺值)回 NaN, 與沒有此欄(拋錯)分開(外審第 2 輪)
        assert.ok(Number.isNaN(oneTailP({ pHigh: undefined, pLow: 0.3 }, 1)))
        assert.strictEqual(oneTailP({ pHigh: undefined, pLow: 0.3 }, -1), 0.3)
        //只認自有欄(JSDoc「須有此二自有欄」): 非一般物件已先拒收; 一般物件之原型欄只可能來自被汙染之 Object.prototype, 亦視為沒有此欄(同步執行, finally 還原)
        assert.throws(() => oneTailP(Object.assign(Object.create({ pHigh: 0.1 }), { pLow: 0.2 }), 1), { message: 'invalid res: must be an object' })
        let polluted = null
        try {
            Object.prototype.pHigh = 0.1 // eslint-disable-line no-extend-native
            try {
                oneTailP({ pLow: 0.2 }, 1)
            }
            catch (err) {
                polluted = err.message
            }
        }
        finally {
            delete Object.prototype.pHigh
        }
        assert.strictEqual(polluted, 'invalid res: must be a result of shiftAuc or shiftMeanDiff')
        assert.throws(() => oneTailP(null, 1), { message: 'invalid res: must be an object' })
    })

})


describe(`shiftTest 段之對齊(trimRange)`, function() {

    it(`起點移到相位 0、終點截到 step 之倍數; 段內相位連續才通過(審計 F16)`, function() {
        assert.deepStrictEqual(trimRange(0, 20, { step: 6 }), { lo: 0, hi: 18 })
        assert.deepStrictEqual(trimRange(5, 20), { lo: 5, hi: 20 })
        let phase = [3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1]
        assert.deepStrictEqual(trimRange(0, 17, { phase, step: 6 }), { lo: 3, hi: 15 })
        assert.deepStrictEqual(trimRange('0', '17', { phase: phase.map(String), step: '6' }), { lo: 3, hi: 15 })
        //缺一根(第 8 根之後相位錯位)
        let gap = [3, 4, 5, 0, 1, 2, 3, 4, 0, 1, 2, 3, 4, 5, 0, 1, 2]
        assert.throws(() => trimRange(0, 17, { phase: gap, step: 6 }), { message: 'invalid opt.phase[8]: must be continuous within the aligned range (phase[i] = (i - lo) mod opt.step; fill missing bars with missing-value rows)' })
    })

    it(`拋錯: 無相位 0、對齊後為空段、hi < lo、phase 長度不足或元素無效`, function() {
        assert.throws(() => trimRange(0, 3, { phase: [1, 2, 3], step: 6 }), { message: 'invalid opt.phase: must be an array that has a bar of phase 0 within [lo, hi)' })
        assert.throws(() => trimRange(0, 5, { step: 6 }), { message: 'invalid hi: must be far enough from lo to keep at least one step after alignment' })
        assert.throws(() => trimRange(5, 4), { message: 'invalid hi: must be an integer not less than lo' })
        assert.throws(() => trimRange(0, 5, { phase: [0, 1] }), { message: 'invalid opt.phase: must be an array of non-negative integers whose length is at least hi' })
        assert.throws(() => trimRange(0, 2, { phase: [0, 'a'] }), { message: 'invalid opt.phase[1]: must be a non-negative integer' })
        assert.throws(() => trimRange(-1, 5), { message: 'invalid lo: must be a non-negative integer' })
        assert.throws(() => trimRange(0, 5, [1]), { message: 'invalid opt: must be a readable object' })
    })

})
