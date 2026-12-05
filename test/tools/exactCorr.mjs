//測試用之精確皮爾森相關(BigInt 有理數): 雙精度值視為精確, 不經任何浮點之加減乘除, 只在最後一步轉回雙精度
//相關係數對各序列分別乘一個正數不變, 故各序列以其最小之指數化為整數:
//  N = n·Σxy − Σx·Σy、Dx = n·Σx² − (Σx)²、Dy 同理, r = N ÷ √(Dx·Dy)
//(另一式 deviations: 以整數 n·x_i − Σx 為離差, 與上式為不同之算術路徑, 測試以兩式互證)


//parts, 雙精度拆為整數尾數與二進位指數: v = m × 2^e
let parts = (v) => {
    let dv = new DataView(new ArrayBuffer(8))
    dv.setFloat64(0, v)
    let b = dv.getBigUint64(0)
    let neg = (b >> 63n) === 1n
    let ex = Number((b >> 52n) & 0x7ffn)
    let frac = b & ((1n << 52n) - 1n)
    if (ex === 0x7ff) {
        throw new Error('not finite')
    }
    let m = ex === 0 ? frac : frac + (1n << 52n)
    let e = (ex === 0 ? 1 : ex) - 1075
    return { m: neg ? -m : m, e }
}


//toInts, 序列化為整數(同乘 2^-eMin)
let toInts = (a) => {
    let ps = a.map(parts)
    let eMin = 0
    let first = true
    for (let p of ps) {
        if (p.m !== 0n && (first || p.e < eMin)) {
            eMin = p.e
            first = false
        }
    }
    return ps.map((p) => (p.m === 0n ? 0n : p.m << BigInt(p.e - eMin)))
}


//isqrt, 整數平方根(下取整; Newton)
let isqrt = (v) => {
    if (v < 2n) {
        return v
    }
    let x = 1n << BigInt((v.toString(2).length + 1) >> 1)
    while (true) {
        let y = (x + v / x) >> 1n
        if (y >= x) {
            return x
        }
        x = y
    }
}


//ratio, N ÷ √(Dx·Dy) 轉雙精度(定點 160 位元)
let ratio = (N, Dx, Dy) => {
    if (Dx === 0n || Dy === 0n) {
        return NaN
    }
    let K = 160n
    let q = ((N * N) << (2n * K)) / (Dx * Dy)
    let s = Number(isqrt(q)) / 2 ** Number(K)
    return N < 0n ? -s : s
}


//exactCorr, 精確皮爾森相關(和式); 任一序列全同回 NaN
let exactCorr = (x, y) => {
    let X = toInts(x)
    let Y = toInts(y)
    let n = BigInt(X.length)
    let sx = 0n
    let sy = 0n
    let sxx = 0n
    let syy = 0n
    let sxy = 0n
    for (let i = 0; i < X.length; i++) {
        sx += X[i]
        sy += Y[i]
        sxx += X[i] * X[i]
        syy += Y[i] * Y[i]
        sxy += X[i] * Y[i]
    }
    return ratio(n * sxy - sx * sy, n * sxx - sx * sx, n * syy - sy * sy)
}


//exactCorrDev, 精確皮爾森相關(離差式, 與和式互證)
let exactCorrDev = (x, y) => {
    let X = toInts(x)
    let Y = toInts(y)
    let n = BigInt(X.length)
    let sx = X.reduce((u, v) => u + v, 0n)
    let sy = Y.reduce((u, v) => u + v, 0n)
    let N = 0n
    let Dx = 0n
    let Dy = 0n
    for (let i = 0; i < X.length; i++) {
        let dx = n * X[i] - sx
        let dy = n * Y[i] - sy
        N += dx * dy
        Dx += dx * dx
        Dy += dy * dy
    }
    return ratio(N, Dx, Dy)
}


export { exactCorr, exactCorrDev, parts }
