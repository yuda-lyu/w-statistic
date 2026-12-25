import { parts } from './exactCorr.mjs'


//測試用之參考解(blockSumTest、signFlipMaxZ): 雙精度輸入視為精確, 以 BigInt 有理數求塊和、變異數, 以定點 BigInt(1200 位元, 尾機率小至最小正數仍有精度)求平方根與 t 分布之尾機率
//不匯入 src 之任何程式, 亦不引用數值套件; 只在最後一步轉回雙精度


//F, 定點之小數位元數; ONE 為 1
let F = 1200n
let ONE = 1n << F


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


//ldexp, m × 2^e(分段相乘, 中途不溢位、不下溢)
let ldexp = (m, e) => {
    while (e > 1000) {
        m *= 2 ** 1000
        e -= 1000
    }
    while (e < -1000) {
        m *= 2 ** -1000
        e += 1000
    }
    return m * 2 ** e
}


//bigToNum, 整數 q × 2^e 轉雙精度(取前 64 位元)
let bigToNum = (q, e) => {
    let neg = q < 0n
    let u = neg ? -q : q
    let k = u.toString(2).length - 64
    if (k > 0) {
        u >>= BigInt(k)
        e += k
    }
    let r = ldexp(Number(u), e)
    return neg ? -r : r
}


//toInts, 序列化為整數與共同之二進位指數: v = X × 2^e
let toInts = (a) => {
    let ps = a.map(parts)
    let es = ps.filter((p) => p.m !== 0n).map((p) => p.e)
    let e = es.length > 0 ? es.reduce((u, v) => Math.min(u, v), Infinity) : 0
    return { X: ps.map((p) => (p.m === 0n ? 0n : p.m << BigInt(p.e - e))), e }
}


//sqrtFrac, √(N ÷ D) 之定點值
let sqrtFrac = (N, D) => isqrt((N << (2n * F)) / D)


//atanF, 定點之反正切(u >= 0): 半角公式縮小引數後以泰勒級數
let atanF = (u) => {
    let k = 0n
    while (u > (ONE >> 10n)) {
        u = (u << F) / (ONE + isqrt((ONE << F) + u * u))
        k++
    }
    let u2 = (u * u) >> F
    let t = u
    let s = 0n
    for (let i = 1n; t !== 0n; i += 2n) {
        s += (i % 4n === 1n ? t : -t) / i
        t = (t * u2) >> F
    }
    return s << k
}


//PI, 定點之圓周率(4 × atan 1)
let PI = 4n * atanF(ONE)


//tTailFixed, 自由度 df(整數)之 t 分布之右尾 P(T >= z), z² = N ÷ D(z >= 0), 定點值
//有限級數(Abramowitz–Stegun 26.7.3、26.7.4): sin²θ = z² ÷ (df + z²)、cos²θ = df ÷ (df + z²)
let tTailFixed = (N, D, df) => {
    let v = BigInt(df)
    let den = v * D + N
    let c2 = ((v * D) << F) / den
    let sin = sqrtFrac(N, den)
    let cos = isqrt(c2 << F)
    let odd = df % 2 === 1
    //sum, 1 + (a1)cos² + (a1a2)cos⁴ + …
    let sum = 0n
    let t = ONE
    let top = odd ? df - 3 : df - 2
    for (let k = 0; k <= top; k += 2) {
        sum += t
        let num = BigInt(odd ? k + 2 : k + 1)
        let dn = BigInt(odd ? k + 3 : k + 2)
        t = ((t * c2) >> F) * num / dn
    }
    let A
    if (odd) {
        let theta = N === 0n ? 0n : (cos === 0n ? PI / 2n : atanF((sin << F) / cos))
        let u = theta + ((((sin * cos) >> F) * sum) >> F)
        A = ((2n * u) << F) / PI
    }
    else {
        A = (sin * sum) >> F
    }
    return (ONE - A) / 2n
}


//tTail, 同上而 z 為雙精度, 回傳雙精度(z < 0 者為 1 − 右尾)
let tTail = (z, df) => {
    let p = parts(Math.abs(z))
    let N = p.m * p.m
    let D = 1n
    if (p.e >= 0) {
        N <<= BigInt(2 * p.e)
    }
    else {
        D <<= BigInt(-2 * p.e)
    }
    let q = tTailFixed(N, D, df)
    return bigToNum(z < 0 ? ONE - q : q, -Number(F))
}


//exactBlockSum, 單一塊長 L 之參考解: 逐一列舉切點 c = 0 … L − 1, 有 minBlock 個以上完整塊者各求樣本變異數(有理數)再平均
//回傳 { sum, se, z, df, nBlock, nCut, pHigh, pLow }; 變異數為 0 者 se、z、p 為 NaN
let exactBlockSum = (x, L, minBlock) => {
    let { X, e } = toInts(x)
    let n = X.length
    let S = X.reduce((u, v) => u + v, 0n)
    let N = 0n
    let D = 1n
    let nCut = 0
    for (let c = 0; c < L; c++) {
        let bs = []
        for (let t = c; t + L <= n; t += L) {
            bs.push(X.slice(t, t + L).reduce((u, v) => u + v, 0n))
        }
        if (bs.length < minBlock) {
            continue
        }
        nCut++
        let m = BigInt(bs.length)
        let s1 = bs.reduce((u, v) => u + v, 0n)
        let s2 = bs.reduce((u, v) => u + v * v, 0n)
        let d = m * (m - 1n)
        N = N * d + (m * s2 - s1 * s1) * D
        D = D * d
    }
    let nBlock = Math.floor(n / L)
    let r = { sum: bigToNum(S, e), se: NaN, z: NaN, df: nBlock - 1, nBlock, nCut, pHigh: NaN, pLow: NaN }
    if (nCut === 0 || N === 0n) {
        return r
    }
    //se² = N ÷ (D × nCut) × n ÷ L
    let sN = N * BigInt(n)
    let sD = D * BigInt(nCut) * BigInt(L)
    r.se = bigToNum(sqrtFrac(sN, sD), e - Number(F))
    let zN = S * S * sD
    let z = bigToNum(sqrtFrac(zN, sN), -Number(F))
    r.z = S < 0n ? -z : z
    let q = tTailFixed(zN, sN, nBlock - 1)
    let hi = bigToNum(q, -Number(F))
    let lo = bigToNum(ONE - q, -Number(F))
    r.pHigh = S >= 0n ? hi : lo
    r.pLow = S >= 0n ? lo : hi
    return r
}


//exactBlocks, 各序列自起點 o 切成長 len 之塊之和(頭塊 [0, o)、尾塊不足者皆保留), 整數
let exactBlocks = (X, len, o) => {
    let out = []
    let cuts = [0]
    for (let t = o === 0 ? len : o; t < X.length; t += len) {
        cuts.push(t)
    }
    cuts.push(X.length)
    for (let i = 0; i + 1 < cuts.length; i++) {
        out.push(X.slice(cuts[i], cuts[i + 1]).reduce((u, v) => u + v, 0n))
    }
    return out
}


//exactSignFlip, 整塊翻號之族內單尾 p 之參考解: 對全部塊(含和為 0 者)遞迴列舉 2^K 組正負號, 統計量以定點 BigInt 求(分母 √Σb²), 同值容差 1e-9
//回傳 { z, p, pRaw, K }; Σb² 為 0 之序列為 NaN 而不參與最大值
let exactSignFlip = (series, len, o) => {
    let B = series.map((x) => exactBlocks(toInts(x).X, len, o))
    let K = B[0].length
    let W = B.map((b) => {
        let q = b.reduce((u, v) => u + v * v, 0n)
        return q === 0n ? null : b.map((v) => (v < 0n ? -1n : 1n) * sqrtFrac(v * v, q))
    })
    let tie = ONE / 1000000000n
    let z = W.map((w) => (w === null ? null : w.reduce((u, v) => u + v, 0n)))
    let cp = W.map(() => 0)
    let cr = W.map(() => 0)
    let rec = (k, cur) => {
        if (k === K) {
            let m = null
            for (let c of cur) {
                if (c !== null && (m === null || c > m)) {
                    m = c
                }
            }
            for (let j = 0; j < W.length; j++) {
                if (W[j] !== null) {
                    cp[j] += m >= z[j] - tie ? 1 : 0
                    cr[j] += cur[j] >= z[j] - tie ? 1 : 0
                }
            }
            return
        }
        rec(k + 1, cur.map((c, j) => (c === null ? null : c + W[j][k])))
        rec(k + 1, cur.map((c, j) => (c === null ? null : c - W[j][k])))
    }
    rec(0, W.map((w) => (w === null ? null : 0n)))
    let n = 2 ** K
    return {
        z: z.map((v) => (v === null ? NaN : bigToNum(v, -Number(F)))),
        p: W.map((w, j) => (w === null ? NaN : cp[j] / n)),
        pRaw: W.map((w, j) => (w === null ? NaN : cr[j] / n)),
        K
    }
}


export { exactBlockSum, exactBlocks, exactSignFlip, tTail }
