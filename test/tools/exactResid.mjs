//測試用之精確最小平方直線之殘差(BigInt 有理數): 雙精度值視為精確, 不經任何浮點之加減乘除, 只在最後一步轉回雙精度
//x、y 各以其最小之指數化為整數(X_k·2^eX、Y_k·2^eY); n 為視窗根數, 和式:
//  Sx = ΣX、Sy = ΣY、Sxx = ΣX²、Sxy = ΣXY, Dxx = n·Sxx − Sx², Dxy = n·Sxy − Sx·Sy
//  斜率 b = (Dxy ÷ Dxx)·2^(eY − eX); 當根(第 n 個)殘差 = 2^eY ÷ (n·Dxx)·[(n·Y_i − Sy)·Dxx − Dxy·(n·X_i − Sx)]; 截距 = 2^eY ÷ (n·Dxx)·(Sy·Dxx − Dxy·Sx)
//(另一式 deviations: 以整數 n·X_k − Sx、n·Y_k − Sy 為離差, 與上式為不同之算術路徑, 測試以兩式互證)
import { parts } from './exactCorr.mjs'


//toInts, 序列化為整數(同乘 2^-e; 全為 0 者 e = 0)
let toInts = (a) => {
    let ps = a.map(parts)
    let e = Infinity
    for (let p of ps) {
        if (p.m !== 0n && p.e < e) {
            e = p.e
        }
    }
    if (e === Infinity) {
        e = 0
    }
    return { v: ps.map((p) => (p.m === 0n ? 0n : p.m << BigInt(p.e - e))), e }
}


//ldexp, v × 2^e(分段乘, 避免 2^e 本身溢位或下溢)
let ldexp = (v, e) => {
    while (e > 1000) {
        v *= 2 ** 1000
        e -= 1000
    }
    while (e < -1000) {
        v *= 2 ** -1000
        e += 1000
    }
    return v * 2 ** e
}


//toDouble, N ÷ D × 2^e(D > 0)轉雙精度(商取 130 位元以上, 最後一步 Number(BigInt) 就近捨入)
let toDouble = (N, D, e) => {
    if (N === 0n) {
        return 0
    }
    let neg = N < 0n
    if (neg) {
        N = -N
    }
    let bl = N.toString(2).length - D.toString(2).length
    let sh = 134 - bl
    let q = sh >= 0 ? (N << BigInt(sh)) / D : N / (D << BigInt(-sh))
    let v = ldexp(Number(q), e - sh)
    return neg ? -v : v
}


//fitOf, 視窗之整數和; x 全同者(Dxx = 0)回 null
let fitOf = (xs, ys) => {
    let X = toInts(xs)
    let Y = toInts(ys)
    let n = BigInt(xs.length)
    let sx = 0n
    let sy = 0n
    let sxx = 0n
    let sxy = 0n
    for (let k = 0; k < xs.length; k++) {
        sx += X.v[k]
        sy += Y.v[k]
        sxx += X.v[k] * X.v[k]
        sxy += X.v[k] * Y.v[k]
    }
    let Dxx = n * sxx - sx * sx
    let Dxy = n * sxy - sx * sy
    if (Dxx === 0n) {
        return null
    }
    return { X, Y, n, sx, sy, Dxx, Dxy }
}


//exactResid, 最後一根(視窗之第 n 個)之殘差、斜率、截距之精確值; x 全同者 null
let exactResid = (xs, ys) => {
    let f = fitOf(xs, ys)
    if (f === null) {
        return null
    }
    let { X, Y, n, sx, sy, Dxx, Dxy } = f
    let last = xs.length - 1
    let Q = (n * Y.v[last] - sy) * Dxx - Dxy * (n * X.v[last] - sx)
    return {
        resid: toDouble(Q, n * Dxx, Y.e),
        slope: toDouble(Dxy, Dxx, Y.e - X.e),
        intercept: toDouble(sy * Dxx - Dxy * sx, n * Dxx, Y.e),
    }
}


//exactResidDev, 離差式(與和式互證): 離差 u_k = n·X_k − Sx、w_k = n·Y_k − Sy, Σu² = n·Dxx、Σuw = n·Dxy
let exactResidDev = (xs, ys) => {
    let X = toInts(xs)
    let Y = toInts(ys)
    let n = BigInt(xs.length)
    let sx = X.v.reduce((u, v) => u + v, 0n)
    let sy = Y.v.reduce((u, v) => u + v, 0n)
    let uu = 0n
    let uw = 0n
    let last = xs.length - 1
    for (let k = 0; k < xs.length; k++) {
        let u = n * X.v[k] - sx
        let w = n * Y.v[k] - sy
        uu += u * u
        uw += u * w
    }
    if (uu === 0n) {
        return null
    }
    //殘差 = 2^eY ÷ n·[w_last − (Σuw ÷ Σu²)·u_last]
    let ul = n * X.v[last] - sx
    let wl = n * Y.v[last] - sy
    return { resid: toDouble(wl * uu - uw * ul, n * uu, Y.e), slope: toDouble(uw, uu, Y.e - X.e) }
}


export { exactResid, exactResidDev }
