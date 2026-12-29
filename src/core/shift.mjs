import { wilcoxonRankSum, mean as ssMean, sum as ssSum } from 'simple-statistics'
import { fail, readNonNegInts, finiteOf, allSame, pow2Of } from './check.mjs'


//內部共用(不對外匯出): AUC 與循環位移檢驗之計算核心(規則帳本 R6、R7)


//aucOf, 兩組分數之 AUC(同分取半) = U ÷ (P × N), U = R − P(P + 1) ÷ 2, R 為 simple-statistics wilcoxonRankSum 之秩和(同值取中位秩);
//任一組為空者 NaN。R 與 P(P + 1) ÷ 2 皆為整數或半整數, P × N <= 2^53 時相減無捨入
let aucOf = (pos, neg) => {
    let P = pos.length
    let N = neg.length
    if (P === 0 || N === 0) {
        return NaN
    }
    let R = wilcoxonRankSum(pos, neg)
    return (R - P * (P + 1) / 2) / (P * N)
}


//TIE_REL, 置換 p 計數時之同值容差(相對於本組數值與合成之各項之最大絕對值): 數學上相等之統計量因加總次序不同而差數個 ULP 時仍算同值(保守);
//AUC 之相鄰可能值至少相差 1 ÷ (P × N), P × N <= 1e12 時遠大於此容差
let TIE_REL = 1e-13


//maxAbs, 有限值之最大絕對值(無則 0)
let maxAbs = (f) => {
    let m = 0
    for (let x of f) {
        let u = Math.abs(x)
        if (u > m) {
            m = u
        }
    }
    return m
}


//meanFinite, 有限值之平均(simple-statistics mean; 先以 2 之冪縮放, 極大值之加總不溢位、極小值不下溢; 無有限值者 NaN)
let meanFinite = (a) => {
    let f = finiteOf(a)
    if (f.length === 0) {
        return NaN
    }
    let sc = pow2Of(maxAbs(f))
    return ssMean(f.map((x) => x * sc)) / sc
}


//subExact, x − r 是否為精確(無捨入; Knuth TwoSum 之誤差項為 0); 溢位者 false
let subExact = (x, r) => {
    let s = x - r
    if (!Number.isFinite(s)) {
        return false
    }
    let t = s - x
    return (x - (s - t)) + (-r - t) === 0
}


//centerOf, 一組值之減中心: 中心 r 取其有限值之平均, 只在每個有限值減 r 皆精確時採用(此時數學上與原值同一問題), 否則回 0(不減中心; 如 [1e308, −1e308, 3] 減 1 後兩極值不變而平均錯);
//減後有值被放大(|x − r| > |x|, 如一大值與數個小整數)者仍減: 離差之和以補償加總而精確, 且 z 之分子 v − 平均 不必於大量級捨入(外審第 4 輪後之實測: 此類輸入 5000 組中 z 之差異 150 組, 減者較近精確值 110 組、不減者 37 組)
let centerOf = (f) => {
    let r = meanFinite(f)
    if (!Number.isFinite(r) || r === 0) {
        return 0
    }
    for (let x of f) {
        if (Number.isFinite(x) && !subExact(x, r)) {
            return 0
        }
    }
    return r
}


//centeredStats, 一組有限值(非空)之平均與母體標準差(simple-statistics mean、sum), 及以之標準化任一值之 zAt(x) = (x − 平均) ÷ 標準差:
//  先減去中心(centerOf; 只在皆精確時): 共同偏移大而離差接近機器精度時(如 [1, 1 + ε]), 離差不在形成之前被捨入吞掉;
//  再以離差之 2 之冪縮放(精確; 極端量級不溢位); 平均與平方離差之和皆以 Kahan–Babuska 補償加總(simple-statistics sum), 與次序無關至約 ε;
//  絕對誤差約為 ε × 本組之最大絕對值(極端量級混合而相消者, 相對於真值可大; 遠小於最大值者於縮放後可下溢);
//  zAt 先以縮放後之單位計算, 中間溢位(x 遠大於本組, 而真值可表示)時改以原單位分開相除; 真值接近 Number.MAX_VALUE 者可因末位之誤差而為 ±Infinity; x 為 NaN 者 NaN
let centeredStats = (f) => {
    let r = centerOf(f)
    let d = r === 0 ? f : f.map((x) => x - r)
    let sc = pow2Of(maxAbs(d))
    let ds = d.map((x) => x * sc)
    let mS = ssMean(ds)
    let sdS = Math.sqrt(ssSum(ds.map((x) => (x - mS) * (x - mS))) / ds.length)
    let zAt = (x) => {
        let dx = x - r
        if (Number.isFinite(dx)) {
            let a = dx * sc
            if (Number.isFinite(a)) {
                return (a - mS) / sdS
            }
            return dx / (sdS / sc) - mS / sdS
        }
        let sd = sdS / sc
        return x / sd - r / sd - mS / sdS
    }
    return { mean: r + mS / sc, sd: sdS / sc, zAt }
}


//nullSummary, 對照之分佈之摘要(單格之描述; 族內校正另依 familyMaxZ 之對稱標準化):
//  mean、sd: 有限之對照值之平均與母體標準差(centeredStats: 減去中心後以離差之 2 之冪縮放計算, 近常數之對照不失離差、極端量級不溢位或下溢)
//  z: (v − mean) ÷ sd; 對照之有限值全同(含無有限值)或 v 不可算者 NaN(判零只認全同, 不以帶尺度之容差判定); 真值逾 Number.MAX_VALUE 者為 ±Infinity, 真值可表示者不因中間溢位而為 ±Infinity
//  pHigh / pLow: (對照 >= / <= v 之個數 + 不可算之對照之個數 + 1) ÷ (S + 1), S = 位移之個數(全部; 下限 pMin = 1 ÷ (S + 1));
//    不可算之對照(位移後統計量為 NaN, 如位移後段內無成立之根)兩尾皆算為不利於實際值(保守; 不自 S 剔除, 剔除會使 p 偏寬鬆);
//    比較含相對容差 TIE_REL(同值算入); v 不可算或 S = 0 者 NaN
//  scale 為合成 v 之各項(各序列、各層之值)之最大絕對值, 不給即只看 v 與對照: 各項相消而 v 理應為 0 者只剩捨入, 容差若只取 v 與對照之大小, 同為 0 者會被當成有高低;
//  只供 AUC 類(各項在 0.5 以內, 相鄰可能值之間距遠大於容差)使用; 兩平均之差沒有最小間距, 微小之差可為真(如共同偏移大者), 不給
let nullSummary = (v, nul, scale = 0) => {
    let S = nul.length
    let f = finiteOf(nul)
    let nMissing = S - f.length
    let okv = Number.isFinite(v)
    if (S === 0) {
        return { mean: NaN, sd: NaN, z: NaN, pHigh: NaN, pLow: NaN, nShift: 0, nMissing: 0, pMin: NaN }
    }
    let mean = NaN
    let sd = NaN
    let z = NaN
    if (f.length > 0) {
        let st = centeredStats(f)
        mean = st.mean
        sd = st.sd
        if (okv && !allSame(f)) {
            z = st.zAt(v)
        }
    }
    let tol = TIE_REL * Math.max(okv ? Math.abs(v) : 0, maxAbs(f), scale)
    let hi = nMissing
    let lo = nMissing
    for (let x of f) {
        if (x >= v - tol) {
            hi++
        }
        if (x <= v + tol) {
            lo++
        }
    }
    return {
        mean,
        sd,
        z,
        pHigh: okv ? (hi + 1) / (S + 1) : NaN,
        pLow: okv ? (lo + 1) / (S + 1) : NaN,
        nShift: S,
        nMissing,
        pMin: 1 / (S + 1),
    }
}


//readShifts, 位移: 非空之非負整數陣列; 對每段之長度 span 取模後須皆非 0 且彼此相異(對照為完整循環群之子集、不含實際對齊, 故 p 之 +1 恰為實際值);
//給 step 時須皆為其倍數
let readShifts = (v, spans, step) => {
    let sh = readNonNegInts(v, 'shifts')
    if (sh.length < 1) {
        throw fail('shifts', 'a non-empty array of non-negative integers')
    }
    if (step !== null) {
        for (let k = 0; k < sh.length; k++) {
            if (sh[k] % step !== 0) {
                throw fail(`shifts[${k}]`, 'a multiple of opt.step')
            }
        }
    }
    for (let span of spans) {
        let seen = new Set()
        for (let k = 0; k < sh.length; k++) {
            let r = sh[k] % span
            if (r === 0 || seen.has(r)) {
                throw fail(`shifts[${k}]`, 'distinct and non-zero modulo the length (hi - lo) of every segment')
            }
            seen.add(r)
        }
    }
    return Array.from(sh)
}


//chkSegPhase, 段之長度與相位: 給 step 時段長須為其倍數; 給相位(phase)時須給 step, 且段內相位連續(phase[i] = (phase[lo] + i − lo) mod step; 缺根須以缺值之列補齊格點)
let chkSegPhase = (name, lo, hi, step, phase) => {
    if (step !== null && (hi - lo) % step !== 0) {
        throw fail(`${name}.hi`, 'an integer such that hi - lo is a multiple of opt.step (align the segment with trimRange first)')
    }
    if (phase === null) {
        return
    }
    if (step === null) {
        throw fail('opt.step', 'a positive integer when a series has phase')
    }
    let p0 = phase[lo]
    for (let i = lo; i < hi; i++) {
        if (phase[i] !== (p0 + i - lo) % step) {
            throw fail(`${name}.phase[${i}]`, 'continuous within [lo, hi) (phase[i] = (phase[lo] + i - lo) mod opt.step; fill missing bars with missing-value rows)')
        }
    }
}


//shiftedIndex, 位移 sh(已先對 span 取模為 r)後第 i 根所取之根: lo + ((i − lo) + r) mod span(先取模再相加, 位移極大時不失精度)
let shiftedIndex = (i, lo, span, r) => lo + ((i - lo) + r) % span


export { TIE_REL, aucOf, maxAbs, meanFinite, subExact, centerOf, centeredStats, nullSummary, readShifts, chkSegPhase, shiftedIndex }
