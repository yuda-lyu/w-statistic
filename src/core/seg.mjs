import { mean as ssMean } from 'simple-statistics'
import { finiteOf, pow2Of } from './check.mjs'


//內部共用(不對外匯出): 分段線性回歸之前綴和與區間擬合(segmentKnots、segmentKnotsAvg 共用; 規則帳本 R10)
//  x 取索引; 缺值(NaN)之點不計入(整點不計, 位置保留)。
//  y 先以 2 之冪縮放(精確)使最大絕對值落在 [1, 2): 極大或極小之量級不溢位或下溢, 且切法與尺度無關; 輸出換回原單位。
//  前綴和以置中之座標累加: x' = i − (n − 1) ÷ 2, y' = y − 有效值之平均(simple-statistics mean), 並以 Neumaier 補償, 降低區間差分之相消(審計 F10);
//  剩餘之相消(長序列遠離中點之短段)為已知限制, 量測見規則帳本 R10。


//SNAP, 區間之殘差平方和 <= SNAP × 該區間之總平方和者視為 0(數值雜訊; 完全共線之資料於極端量級換回原單位時不因雜訊溢位)
let SNAP = 1e-14


//cumComp, 補償之前綴和(Neumaier): 回 { h, l }, 第 i 個前綴和 = h[i] + l[i](l 為累積之捨入誤差); 區間和 = (h[b] − h[a]) + (l[b] − l[a]),
//使區間和之誤差約為「區間本身之量級 × 機器精度」, 不再隨前綴和之量級(序列全長)放大(審計 F10 之短段相消)
let cumComp = (vals) => {
    let n = vals.length
    let h = new Float64Array(n + 1)
    let l = new Float64Array(n + 1)
    let s = 0
    let c = 0
    for (let i = 0; i < n; i++) {
        let v = vals[i]
        let t = s + v
        if (Math.abs(s) >= Math.abs(v)) {
            c += (s - t) + v
        }
        else {
            c += (v - t) + s
        }
        s = t
        h[i + 1] = s
        l[i + 1] = c
    }
    return { h, l }
}


//prefix, 前綴和(縮放後之單位): s0(有效點數)、s1(Σy')、sx(Σx')、sxx、sxy、syy(後五者為補償之前綴和); sc 為縮放因子(原值 × sc = 縮放後之值)
let prefix = (y) => {
    let n = y.length
    let f = finiteOf(y)
    let m = 0
    for (let u of f) {
        if (Math.abs(u) > m) {
            m = Math.abs(u)
        }
    }
    let sc = pow2Of(m)
    let ybar = f.length > 0 ? ssMean(f.map((u) => u * sc)) : 0
    let c = (n - 1) / 2
    let s0 = new Float64Array(n + 1)
    let v1 = new Float64Array(n)
    let vx = new Float64Array(n)
    let vxx = new Float64Array(n)
    let vxy = new Float64Array(n)
    let vyy = new Float64Array(n)
    for (let i = 0; i < n; i++) {
        let ok = Number.isFinite(y[i])
        let x = i - c
        let v = ok ? y[i] * sc - ybar : 0
        s0[i + 1] = s0[i] + (ok ? 1 : 0)
        v1[i] = v
        vx[i] = ok ? x : 0
        vxx[i] = ok ? x * x : 0
        vxy[i] = ok ? x * v : 0
        vyy[i] = v * v
    }
    return { n, c, sc, ybar, s0, s1: cumComp(v1), sx: cumComp(vx), sxx: cumComp(vxx), sxy: cumComp(vxy), syy: cumComp(vyy) }
}


//rs, 補償之前綴和之區間和(第 a ~ b 點)
let rs = (C, a, b) => (C.h[b + 1] - C.h[a]) + (C.l[b + 1] - C.l[a])


//moments, 區間之中心化矩(縮放後之單位): { L, Sx, S1, cxx, cxy, cyy }
let moments = (P, a, b) => {
    let L = P.s0[b + 1] - P.s0[a]
    let S1 = rs(P.s1, a, b)
    let Sx = rs(P.sx, a, b)
    let Sxx = rs(P.sxx, a, b)
    let Sxy = rs(P.sxy, a, b)
    let Syy = rs(P.syy, a, b)
    return { L, Sx, S1, cxx: Sxx - Sx * Sx / L, cxy: Sxy - Sx * S1 / L, cyy: Syy - S1 * S1 / L }
}


//fitRange, 第 a ~ b 點(含兩端)之有效點之直線回歸(原單位): 回 { a, b, n(有效點數), slope, ya, yb(直線於兩端之值), sse(殘差平方和), sst(總平方和) };
//有效點 < 2 者斜率為 0(1 點時直線為該值; 0 點時 ya、yb 為 NaN); sse <= SNAP × sst 者為 0
let fitRange = (P, a, b) => {
    let L = P.s0[b + 1] - P.s0[a]
    if (L === 0) {
        return { a, b, n: 0, slope: 0, ya: NaN, yb: NaN, sse: 0, sst: 0 }
    }
    let M = moments(P, a, b)
    let slope = L >= 2 && M.cxx > 0 ? M.cxy / M.cxx : 0
    let icpt = (M.S1 - slope * M.Sx) / L
    let sst = L >= 2 ? Math.max(0, M.cyy) : 0
    let sse = L >= 2 ? Math.max(0, M.cyy - slope * M.cxy) : 0
    if (sse <= SNAP * sst) {
        sse = 0
    }
    let inv = 1 / P.sc
    return {
        a,
        b,
        n: L,
        slope: slope * inv,
        ya: (icpt + slope * (a - P.c) + P.ybar) * inv,
        yb: (icpt + slope * (b - P.c) + P.ybar) * inv,
        sse: sse * inv * inv,
        sst: sst * inv * inv,
    }
}


//sseOf, 只求殘差平方和(縮放後之單位; 動態規劃之內圈用, 不配置物件); 與 fitRange 同樣把 <= SNAP × sst 者視為 0, 使搜尋之目標與回報之 sse 一致
let sseOf = (P, a, b) => {
    let L = P.s0[b + 1] - P.s0[a]
    if (L < 2) {
        return 0
    }
    let M = moments(P, a, b)
    let slope = M.cxx > 0 ? M.cxy / M.cxx : 0
    let sse = Math.max(0, M.cyy - slope * M.cxy)
    return sse <= SNAP * Math.max(0, M.cyy) ? 0 : sse
}


//sstAll, 全段之總平方和(縮放後之單位)
let sstAll = (P) => {
    let L = P.s0[P.n]
    if (L < 2) {
        return 0
    }
    return Math.max(0, moments(P, 0, P.n - 1).cyy)
}


//knotsDp, 動態規劃求最佳之轉折點: 最小化「各段之殘差平方和之總和 + lambdaS × 段數」(皆為縮放後之單位), 相鄰轉折點之間距 >= minLen(n − 1 < minLen 時只有一段);
//回 { knots, sse(原單位), segs(原單位) }
let knotsDp = (P, minLen, lambdaS) => {
    let n = P.n
    let best = new Float64Array(n).fill(Infinity)
    let from = new Int32Array(n).fill(-1)
    best[0] = 0
    for (let b = 1; b < n; b++) {
        for (let a = b - minLen; a >= 0; a--) {
            if (best[a] === Infinity) {
                continue
            }
            let c = best[a] + sseOf(P, a, b) + lambdaS
            if (c < best[b]) {
                best[b] = c
                from[b] = a
            }
        }
    }
    let knots
    if (best[n - 1] === Infinity) {
        knots = [0, n - 1]
    }
    else {
        knots = [n - 1]
        for (let k = n - 1; k > 0; k = from[k]) {
            knots.push(from[k])
        }
        knots.reverse()
    }
    let segs = []
    let sse = 0
    for (let s = 0; s + 1 < knots.length; s++) {
        let f = fitRange(P, knots[s], knots[s + 1])
        segs.push(f)
        sse += f.sse
    }
    return { knots, sse, segs }
}


export { prefix, fitRange, sseOf, sstAll, knotsDp }
