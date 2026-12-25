import arrMax from 'wsemi/src/arrMax.mjs'
import arrMin from 'wsemi/src/arrMin.mjs'
import { mean as ssMean } from 'simple-statistics'
import jt from '../jStat.mjs'
import { fail, readRanks, readInt, readObj, readList } from './check.mjs'
import { corrWindows } from './corr.mjs'


//內部共用(不對外匯出): 無訊號之合成面板(fitSurrogatePanel、makeSurrogatePanel 共用; 規則帳本 R14)
//  面板 = 多條等長之位階序列(同一時間格點); 合成 = 各序列之 AR(1) + 跨序列之共同成分(高斯關聯結構), 經常態分布函數回到 0 ~ 1


//MIN_PAIRS, 相關之最少成對數: lag-1 與跨序列之相關皆須至少 30 對(含)有效值, 否則該相關不採用(lag-1 視為 0、跨序列之對不入平均)
let MIN_PAIRS = 30


//PHI_MAX, AR(1) 係數之夾值(|φ| <= 0.999, 使 √(1 − φ²) > 0); RHO_MAX, 共同成分之比例之上限(0.99, 使各序列仍有自身之成分)
let PHI_MAX = 0.999
let RHO_MAX = 0.99


//readPanel, 面板: [{ value, lo, hi }], value 為位階(0 ~ 1 或缺值; 非有效數字為缺值), 各序列等長(同一時間格點); 回傳 [{ v(Float64Array), lo, hi }]
let readPanel = (series) => {
    let L = readList(series, 'series')
    if (L.n < 1) {
        throw fail('series', 'a non-empty array of { value, lo, hi }')
    }
    let out = []
    let n = null
    for (let j = 0; j < L.n; j++) {
        let nm = `series[${j}]`
        let get = readObj(L.at(j), nm)
        let v = readRanks(get('value'), `${nm}.value`)
        if (n === null) {
            n = v.length
        }
        else if (v.length !== n) {
            throw fail(`${nm}.value`, 'an array with the same length as series[0].value')
        }
        let lo = readInt(get('lo'), `${nm}.lo`, { min: 0 }, 'a non-negative integer')
        let hi = readInt(get('hi'), `${nm}.hi`, { min: 0 }, 'a non-negative integer')
        if (!(lo < hi && hi <= v.length)) {
            throw fail(`${nm}.hi`, 'an integer with lo < hi <= the length of value')
        }
        out.push({ v, lo, hi })
    }
    return out
}


//clip, 夾於 [a, b]
let clip = (x, a, b) => Math.min(b, Math.max(a, x))


//toNormalCorr, 均勻尺度之相關(位階之皮爾森相關)⇒ 常態尺度之相關: 2 sin(π ρ ÷ 6)(高斯關聯結構下, 位階之相關 ρ_U 與常態之相關 ρ_N 之關係 ρ_U = (6 ÷ π) asin(ρ_N ÷ 2) 之反函數)
let toNormalCorr = (r) => 2 * Math.sin(Math.PI * r / 6)


//corrPairs, 成對之有限值(a、b 等長)之皮爾森相關: 少於 MIN_PAIRS 對或任一方全同者 NaN(core/corr.mjs 之單一視窗, 夾於 [−1, 1]; 其算法見該檔)
let corrPairs = (a, b) => {
    if (a.length < MIN_PAIRS) {
        return NaN
    }
    let r = corrWindows(a, b, a.length)
    return r[a.length - 1]
}


//lag1Of, 序列於 [lo, hi) 之 lag-1 自相關(相鄰兩根皆有值之對)
let lag1Of = (p) => {
    let a = []
    let b = []
    for (let i = p.lo; i + 1 < p.hi; i++) {
        if (Number.isFinite(p.v[i]) && Number.isFinite(p.v[i + 1])) {
            a.push(p.v[i])
            b.push(p.v[i + 1])
        }
    }
    return corrPairs(a, b)
}


//crossOf, 兩序列於範圍之交集內共同有值之位置之相關(共同有值之位置少於 MIN_PAIRS 者 NaN; 交集短於 MIN_PAIRS 根者必然如此, 不另判)
let crossOf = (p, q) => {
    let lo = Math.max(p.lo, q.lo)
    let hi = Math.min(p.hi, q.hi)
    let a = []
    let b = []
    for (let i = lo; i < hi; i++) {
        if (Number.isFinite(p.v[i]) && Number.isFinite(q.v[i])) {
            a.push(p.v[i])
            b.push(q.v[i])
        }
    }
    return corrPairs(a, b)
}


//fitOf, 合成之參數: phi(各序列之常態尺度之 lag-1 係數)、rhoU(跨序列之位階之同時相關之平均)、rho(常態尺度, 夾於 [0, 0.99])、phiC(共同成分之係數 = phi 之平均)、psi(各序列成分之係數)、nPair(採用之對數)
let fitOf = (P) => {
    let phi = P.map((p) => {
        let r = lag1Of(p)
        return clip(Number.isFinite(r) ? toNormalCorr(r) : 0, -PHI_MAX, PHI_MAX)
    })
    let cs = []
    for (let a = 0; a < P.length; a++) {
        for (let b = a + 1; b < P.length; b++) {
            let r = crossOf(P[a], P[b])
            if (Number.isFinite(r)) {
                cs.push(r)
            }
        }
    }
    let rhoU = cs.length > 0 ? ssMean(cs) : 0
    let rho = clip(toNormalCorr(rhoU), 0, RHO_MAX)
    let phiC = clip(ssMean(phi), -PHI_MAX, PHI_MAX)
    let psi = phi.map((f) => clip((f - rho * phiC) / (1 - rho), -PHI_MAX, PHI_MAX))
    return { phi, rho, phiC, psi, rhoU, nPair: cs.length }
}


//ZERO_RETRY, u 連續重取之上限: 使用端之 rng 持續回 0(屬 [0, 1) 之值)時無窮重取即卡死, 逾限拋固定訊息(預設之亂數源不會發生)
let ZERO_RETRY = 1000


//gaussOf, 標準常態亂數(Box–Muller; 每次取兩個均勻亂數 u、w, 先回 √(−2 ln u) cos(2π w)、再回 sin 之一; u <= 1e-300 者重取, 免 ln 0)
let gaussOf = (rnd) => {
    let spare = null
    return () => {
        if (spare !== null) {
            let v = spare
            spare = null
            return v
        }
        let u = 0
        for (let t = 0; u <= 1e-300; t++) {
            if (t >= ZERO_RETRY) {
                throw fail('opt.rng', 'a function that returns non-zero numbers within [0, 1)')
            }
            u = rnd()
        }
        let w = rnd()
        let rad = Math.sqrt(-2 * Math.log(u))
        spare = rad * Math.sin(2 * Math.PI * w)
        return rad * Math.cos(2 * Math.PI * w)
    }
}


//ar1Fill, 以平穩、單位變異之 AR(1)(係數 a)填 out[lo ~ hi): 首根取 N(0, 1), 其後 x = a x + √(1 − a²) N(0, 1)
let ar1Fill = (out, lo, hi, a, gauss) => {
    let e = Math.sqrt(1 - a * a)
    let x = gauss()
    for (let i = lo; i < hi; i++) {
        if (i > lo) {
            x = a * x + e * gauss()
        }
        out[i] = x
    }
}


//panelOf, 合成之面板: 共同成分 c(係數 phiC, 範圍為各序列之 [lo, hi) 之聯集之首末)先產生, 再依序列之序產生各序列成分 e(係數 psi[j], 範圍 [lo, hi));
//值 = Φ(√rho c + √(1 − rho) e)(Φ 為 jStat 之常態分布函數), 只填 [lo, hi) 內實際有值之位置, 其餘 NaN; 回傳一般陣列之陣列
let panelOf = (P, M, gauss) => {
    let n = P[0].v.length
    let lo = arrMin(P.map((p) => p.lo))
    let hi = arrMax(P.map((p) => p.hi))
    let c = new Float64Array(n)
    ar1Fill(c, lo, hi, M.phiC, gauss)
    let a = Math.sqrt(M.rho)
    let b = Math.sqrt(1 - M.rho)
    return P.map((p, j) => {
        let e = new Float64Array(n)
        ar1Fill(e, p.lo, p.hi, M.psi[j], gauss)
        let u = new Array(n).fill(NaN)
        for (let i = p.lo; i < p.hi; i++) {
            if (Number.isFinite(p.v[i])) {
                u[i] = jt.normal.cdf(a * c[i] + b * e[i], 0, 1)
            }
        }
        return u
    })
}


export { MIN_PAIRS, PHI_MAX, RHO_MAX, ZERO_RETRY, readPanel, toNormalCorr, lag1Of, crossOf, fitOf, gaussOf, ar1Fill, panelOf }
