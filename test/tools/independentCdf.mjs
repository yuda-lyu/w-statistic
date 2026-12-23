//與jStat無關之累積分布函數, 供反函數回代之獨立驗證(級數與Lentz連分數; 不引用任何數值套件)


//erfSeries, |x|<2時之erf級數
let erfSeries = (x) => {
    let t = x
    let s = x
    for (let n = 1; n < 200; n++) {
        t *= -x * x / n
        s += t / (2 * n + 1)
    }
    return s * 2 / Math.sqrt(Math.PI)
}


//erfcCF, x>=2時之erfc連分數
let erfcCF = (x) => {
    let tiny = 1e-300
    let f = x
    let C = x
    let D = 0
    for (let n = 1; n < 500; n++) {
        let a = n / 2
        D = x + a * D
        D = D === 0 ? tiny : D
        C = x + a / C
        C = C === 0 ? tiny : C
        D = 1 / D
        let d = C * D
        f *= d
        if (Math.abs(d - 1) < 1e-17) {
            break
        }
    }
    return Math.exp(-x * x) / Math.sqrt(Math.PI) / f
}


let erfc = (x) => {
    if (x < 0) {
        return 2 - erfc(-x)
    }
    return x < 2 ? 1 - erfSeries(x) : erfcCF(x)
}


//normalCdf
let normalCdf = (x, mean, std) => 0.5 * erfc(-(x - mean) / std / Math.SQRT2)


//logGamma, Lanczos近似(g=7)
let logGamma = (z) => {
    let c = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059, 12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7]
    if (z < 0.5) {
        return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z)
    }
    let w = z - 1
    let x = c[0]
    for (let i = 1; i < 9; i++) {
        x += c[i] / (w + i)
    }
    let t = w + 7.5
    return 0.5 * Math.log(2 * Math.PI) + (w + 0.5) * Math.log(t) - t + Math.log(x)
}


//gammaP, 正規化下不完全gamma函數P(a, x): x<a+1用級數, 否則1減連分數
let gammaP = (a, x) => {
    if (x <= 0) {
        return 0
    }
    if (!Number.isFinite(x)) {
        return 1
    }
    let k = Math.exp(a * Math.log(x) - x - logGamma(a))
    if (x < a + 1) {
        let term = 1 / a
        let s = term
        for (let n = 1; n < 10000; n++) {
            term *= x / (a + n)
            s += term
            if (Math.abs(term) < Math.abs(s) * 1e-17) {
                break
            }
        }
        return k * s
    }
    let tiny = 1e-300
    let b = x + 1 - a
    let C = 1 / tiny
    let D = 1 / b
    let h = D
    for (let i = 1; i < 10000; i++) {
        let an = -i * (i - a)
        b += 2
        D = an * D + b
        D = Math.abs(D) < tiny ? tiny : D
        C = b + an / C
        C = Math.abs(C) < tiny ? tiny : C
        D = 1 / D
        let d = D * C
        h *= d
        if (Math.abs(d - 1) < 1e-17) {
            break
        }
    }
    return 1 - k * h
}


export { normalCdf, gammaP, erfc, logGamma }
