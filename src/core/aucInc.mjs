import { wilcoxonRankSum, linearRegression } from 'simple-statistics'
import isbol from 'wsemi/src/isbol.mjs'
import gradeQuantile from '../gradeQuantile.mjs'
import { fail, readNums, readLabels, readRanks, readInt, readObj, readList, readNonNegInts, allSame, pow2Of } from './check.mjs'
import { chkSegPhase } from './shift.mjs'
import { corrWindows } from './corr.mjs'


//內部共用(不對外匯出): 扣除共變量之分層 AUC 增量(aucIncrement、shiftAucIncrement 共用; 規則帳本 R13)
//  一序列之值: 於評估之根(目標為 0 / 1、各共變量皆為有效數字, 且分數為有效數字者)上,
//    ①以最小平方把分數對 1 ~ 2 個共變量(含截距)迴歸、取殘差(simple-statistics linearRegression; 兩個時以 Frisch–Waugh–Lovell 組三次單變量迴歸);
//    ②依指定之共變量(須為 [0, 1] 之位階)之 k 等分分層(gradeQuantile, 同其容差);
//    ③各層內殘差對目標之 U(Mann–Whitney, 同值取半; simple-statistics wilcoxonRankSum 之秩和 − P(P + 1) ÷ 2),
//    值 = (Σ U − 0.5 Σ P×N) ÷ Σ P×N(各層之 AUC − 0.5 以「正樣本數 × 負樣本數」加權之平均; 無正負皆有之層者 NaN)


//COLLINEAR_REL, 兩共變量之共線之判準: 兩者於所用之根之相關 r 滿足 1 − r² <= 1e-12 時視為共線, 只以一個共變量迴歸(先取分層之共變量, 其無變異時取另一個);
//完全共線時兩者之配適值相同, 殘差與取哪一個無關; 共線時第二步之殘差(x2 對 x1)只剩捨入, 其斜率任意, 故須先判
let COLLINEAR_REL = 1e-12


//FIT_REL, 完全由共變量解釋之判準: 殘差平方和 <= 1e-16 × 分數之離差平方和(殘差之均方根 <= 1e-8 × 分數之離差均方根)時殘差全取 0(增量為 0);
//完全解釋時之殘差只剩捨入(單變量之置中迴歸與 Frisch–Waugh–Lovell 皆約 ε 之量級, 近共線至 1 − r² = 1e-12 亦然: 兩共變量之線性組合, 1 − r² 為 1e-2 ~ 1e-12 者實測 SSE ÷ SST <= 6e-21), 其次序任意, 不截零則位階型之 AUC 會把捨入變成 ±0.5 以內之假增量;
//代價: 真實之殘差小於分數離差之 1e-8 者亦視為 0(位階型之分數之解析度為 1 ÷ 視窗長, 遠大於此)
let FIT_REL = 1e-16


//meanSeq, 依序加總之平均(simple-statistics linearRegression 內部之平均同式, 使單一共變量之殘差 (y − ȳ) − m (x − x̄) 與其斜率同一中心)
let meanSeq = (a) => {
    let s = 0
    for (let i = 0; i < a.length; i++) {
        s += a[i]
    }
    return s / a.length
}


//scaled, 迴歸前之正規化(含截距之最小平方對平移與正之縮放不變, 殘差只差一個正之常數倍):
//  ①減去首值: 大偏移而小變異時(如分數 1e12 + 8u)逐項加總之平均之捨入會成為殘差之常數位移, 使完全解釋判不出來而把捨入當增量; 兩值相差在 2 倍以內時相減無捨入(Sterbenz); 相減溢位時不平移
//  ②以 2 之冪縮放使最大絕對值落在 [1, 2)(core/check.mjs 之 pow2Of; 精確)
let scaled = (a) => {
    let d = Array.from(a, (v) => v - a[0])
    if (!d.every(Number.isFinite)) {
        d = Array.from(a)
    }
    let M = 0
    for (let i = 0; i < d.length; i++) {
        let u = Math.abs(d[i])
        if (u > M) {
            M = u
        }
    }
    let sc = pow2Of(M)
    return d.map((v) => v * sc)
}


//sumSq, 平方和
let sumSq = (a) => {
    let s = 0
    for (let i = 0; i < a.length; i++) {
        s += a[i] * a[i]
    }
    return s
}


//resid1, y 對單一共變量 x(等長之有限值, x 非全同)之含截距最小平方之殘差: 斜率 m 取 simple-statistics linearRegression(置中累加),
//殘差 (y − ȳ) − m (x − x̄)(ȳ、x̄ 與其內部同式, 置中之形式免 y − (m x + b) 之相消)
let resid1 = (y, x) => {
    let m = y.length
    let pairs = new Array(m)
    for (let i = 0; i < m; i++) {
        pairs[i] = [x[i], y[i]]
    }
    let slope = linearRegression(pairs).m
    let my = meanSeq(y)
    let mx = meanSeq(x)
    let r = new Array(m)
    for (let i = 0; i < m; i++) {
        r[i] = (y[i] - my) - slope * (x[i] - mx)
    }
    return r
}


//corrOf, 兩組有限值(等長, 皆非全同)之皮爾森相關(core/corr.mjs 之單一視窗, 夾於 [−1, 1]; 其算法見該檔)
let corrOf = (a, b) => {
    let r = corrWindows(a, b, a.length)
    return r[a.length - 1]
}


//residualOf, 分數 y 對共變量 X(各為與 y 等長之有限值陣列)之最小平方殘差(含截距); regress 為 false 時回傳 y 本身; si 為分層之共變量之序
//  回傳 { r(殘差), cov(實際採用之共變量之序), exact(是否判為完全解釋而取 0) }
//  ①y 全同: 殘差全為 0(只有截距即完全解釋)
//  ②去除於所用之根上全同之共變量(無變異, 與截距共線); 兩個皆有變異而共線(COLLINEAR_REL)者只留一個(先分層之共變量)
//  ③無共變量可用: 只有截距, 殘差 = y − 平均, 其次序與 y 相同, 故直接回傳 y(免減法之捨入合併相異之值)
//  ④一個: resid1(simple-statistics linearRegression 之斜率, 置中之殘差)
//  ⑤兩個: Frisch–Waugh–Lovell, 三次 resid1(數學上同含截距之兩變量最小平方); 不用 ml-regression-multivariate-linear: 其以正規方程式(X'X 之 SVD 反矩陣)求解, 條件數平方,
//    兩共變量 1 − r² 為 1e-8、1e-12 之完全解釋例之殘差均方根達分數離差之 1.5e-8、2.4e-4(實測; 置中與 2 之冪縮放亦同), 截零之判準分不出捨入與真實之殘差
//  ⑥殘差平方和 <= FIT_REL × y 之離差平方和者殘差全取 0
let residualOf = (y, X, regress, si) => {
    let m = y.length
    if (!regress) {
        return { r: Array.from(y), cov: [], exact: false }
    }
    if (allSame(y)) {
        return { r: new Array(m).fill(0), cov: [], exact: true }
    }
    let act = []
    for (let c = 0; c < X.length; c++) {
        if (!allSame(X[c])) {
            act.push(c)
        }
    }
    if (act.length === 2) {
        let rr = corrOf(X[act[0]], X[act[1]])
        if (!(1 - rr * rr > COLLINEAR_REL)) {
            act = [act.includes(si) ? si : act[0]]
        }
    }
    if (act.length === 0) {
        return { r: Array.from(y), cov: [], exact: false }
    }
    //y 與各共變量各減首值、以 2 之冪縮放(見 scaled; 殘差只差一個正之常數倍, 次序與 AUC 不變; 免平方和於極端量級溢位或下溢)
    let ys = scaled(y)
    let r
    if (act.length === 1) {
        r = resid1(ys, scaled(X[act[0]]))
    }
    else {
        //Frisch–Waugh–Lovell: 含截距之兩變量最小平方之殘差 = (y 對 x1 之殘差) 對 (x2 對 x1 之殘差) 之殘差; 三次皆為單變量之置中迴歸
        let x1 = scaled(X[act[0]])
        r = resid1(resid1(ys, x1), resid1(scaled(X[act[1]]), x1))
    }
    let my = meanSeq(ys)
    let sse = sumSq(r)
    let sst = sumSq(Array.from(ys, (v) => v - my))
    if (!(sse > FIT_REL * sst)) {
        return { r: new Array(m).fill(0), cov: act, exact: true }
    }
    return { r, cov: act, exact: false }
}


//readSeries, 讀入 series(aucIncrement、shiftAucIncrement 共用): 各元素 { score, label, covariates, lo, hi, phase }
//  回傳 { prep(各序列之評估之根等), nCov }; layers、strataBy 已檢; shift 為 true 時(shiftAucIncrement)另讀 phase 並以 step(null 或正整數)檢查段長與相位
let readSeries = (series, layers, strataBy, shift, step) => {
    let L = readList(series, 'series')
    if (L.n < 1) {
        throw fail('series', 'a non-empty array of { score, label, covariates, lo, hi }')
    }
    let prep = []
    let nCov = null
    for (let j = 0; j < L.n; j++) {
        let nm = `series[${j}]`
        let get = readObj(L.at(j), nm)
        let s = readNums(get('score'), `${nm}.score`)
        let n = s.length
        let y = readLabels(get('label'), `${nm}.label`)
        if (y.length !== n) {
            throw fail(`${nm}.label`, 'an array with the same length as score')
        }
        let CL = readList(get('covariates'), `${nm}.covariates`)
        if (CL.n < 1 || CL.n > 2) {
            throw fail(`${nm}.covariates`, 'an array of 1 or 2 covariate series')
        }
        if (nCov === null) {
            nCov = CL.n
        }
        else if (CL.n !== nCov) {
            throw fail(`${nm}.covariates`, 'an array with the same number of covariate series as series[0].covariates')
        }
        if (strataBy >= CL.n) {
            throw fail('opt.strataBy', 'an index of the covariate series (less than the length of covariates)')
        }
        let X = []
        for (let c = 0; c < CL.n; c++) {
            let cn = `${nm}.covariates[${c}]`
            let xc = c === strataBy ? readRanks(CL.at(c), cn) : readNums(CL.at(c), cn)
            if (xc.length !== n) {
                throw fail(cn, 'an array with the same length as score')
            }
            X.push(xc)
        }
        let lo = readInt(get('lo'), `${nm}.lo`, { min: 0 }, 'a non-negative integer')
        let hi = readInt(get('hi'), `${nm}.hi`, { min: 0 }, 'a non-negative integer')
        if (!(lo < hi && hi <= n)) {
            throw fail(`${nm}.hi`, 'an integer with lo < hi <= the length of score')
        }
        //相位: 只循環位移檢驗用(shift 為 true; 同 shiftAuc 之檢查), 統計量本身不位移故不讀
        if (shift) {
            let ph = null
            let vph = get('phase')
            if (vph !== undefined && vph !== null) {
                ph = readNonNegInts(vph, `${nm}.phase`)
                if (ph.length !== n) {
                    throw fail(`${nm}.phase`, 'an array with the same length as score')
                }
            }
            chkSegPhase(nm, lo, hi, step, ph)
        }
        //層: 分層之共變量之 k 等分(gradeQuantile; 其已為 [0, 1] 之位階或缺值)
        let g = gradeQuantile(X[strataBy], layers)
        //評估之根: 目標為 0 / 1 且各共變量皆為有效數字
        let idx = []
        for (let i = lo; i < hi; i++) {
            if (Number.isNaN(y[i])) {
                continue
            }
            let ok = true
            for (let c = 0; c < X.length; c++) {
                if (Number.isNaN(X[c][i])) {
                    ok = false
                    break
                }
            }
            if (ok) {
                idx.push(i)
            }
        }
        let K = idx.length
        let lab = new Uint8Array(K)
        let lay = new Int32Array(K)
        let xs = X.map(() => new Float64Array(K))
        for (let k = 0; k < K; k++) {
            let i = idx[k]
            lab[k] = y[i]
            lay[k] = g[i]
            for (let c = 0; c < X.length; c++) {
                xs[c][k] = X[c][i]
            }
        }
        prep.push({ s, lo, span: hi - lo, idx: Int32Array.from(idx), lab, lay, xs })
    }
    return { prep, nCov }
}


//valueOf, 一序列之值: P = readSeries 之 prep[j]; sAt(i) = 第 i 根(目標之位置)所配之分數(NaN 為缺值); layers 為層數; regress、si 見 residualOf
//  回傳 { v, nPos, nNeg, w(Σ P×N), layers: [{ nPos, nNeg, u }](u 為該層之 U, 正或負為空者 NaN), cov, exact }
let valueOf = (P, sAt, layers, regress, si) => {
    let K = P.idx.length
    let keep = []
    for (let k = 0; k < K; k++) {
        if (Number.isFinite(sAt(P.idx[k]))) {
            keep.push(k)
        }
    }
    let m = keep.length
    let ys = new Array(m)
    let X = P.xs.map(() => new Array(m))
    for (let t = 0; t < m; t++) {
        let k = keep[t]
        ys[t] = sAt(P.idx[k])
        for (let c = 0; c < P.xs.length; c++) {
            X[c][t] = P.xs[c][k]
        }
    }
    let fit = m > 0 ? residualOf(ys, X, regress, si) : { r: [], cov: [], exact: false }
    let pos = Array.from({ length: layers }, () => [])
    let neg = Array.from({ length: layers }, () => [])
    for (let t = 0; t < m; t++) {
        let k = keep[t]
        if (P.lab[k] === 1) {
            pos[P.lay[k]].push(fit.r[t])
        }
        else {
            neg[P.lay[k]].push(fit.r[t])
        }
    }
    let sumU = 0
    let sumW = 0
    let nPos = 0
    let nNeg = 0
    let det = []
    for (let g = 0; g < layers; g++) {
        let np = pos[g].length
        let nn = neg[g].length
        nPos += np
        nNeg += nn
        if (np === 0 || nn === 0) {
            det.push({ nPos: np, nNeg: nn, u: NaN })
            continue
        }
        //U = 秩和 − P(P + 1) ÷ 2(秩與秩和為整數或半整數, P × N <= 2^53 時無捨入)
        let u = wilcoxonRankSum(pos[g], neg[g]) - np * (np + 1) / 2
        sumU += u
        sumW += np * nn
        det.push({ nPos: np, nNeg: nn, u })
    }
    let v = sumW > 0 ? (sumU - 0.5 * sumW) / sumW : NaN
    return { v, nPos, nNeg, w: sumW, layers: det, cov: fit.cov, exact: fit.exact }
}


//readCommonOpt, 兩函數共用之 opt 之嚴格鍵(決定統計量之口徑): layers、strataBy、minClass、regress
let readCommonOpt = (rd) => {
    let layers = rd.strictInt('layers', 10, { min: 1, max: 1000000 }, 'an integer from 1 to 1000000')
    let strataBy = rd.strictInt('strataBy', 0, { min: 0 }, 'a non-negative integer')
    let minClass = rd.strictInt('minClass', 30, { min: 1 }, 'a positive integer')
    let regress = rd.strict('regress', true, isbol, 'a boolean')
    return { layers, strataBy, minClass, regress }
}


export { COLLINEAR_REL, FIT_REL, resid1, residualOf, readSeries, valueOf, readCommonOpt }
