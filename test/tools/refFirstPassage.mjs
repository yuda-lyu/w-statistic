//測試用之參考解(firstPassage; 規則帳本 R29): 三種互相獨立之算法, 皆不匯入 src 之任何程式, 亦不引用數值套件
//  fixedExact: 固定平均; 雙精度輸入視為精確, 以 BigInt 有理數與定點(1,600 位元, 約 480 位小數)代入首達公式, 只在最後一步轉回雙精度
//  gridWalk: 平均消退(或固定); 不用任何首達公式, 於等距格點上逐步推進機率分佈(三點之隨機漫步), 累計到達兩端之量與未到達之量, 再外推至格距 0
//  seriesExact: 平均消退; 以[不計界線時之最終位置]為座標之級數解, 係數由兩端之條件以 BigInt 定點逐項求得(位元數隨所需之項數放大)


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


//frac, 雙精度之精確有理數 [分子, 分母]
let frac = (v) => {
    let dv = new DataView(new ArrayBuffer(8))
    dv.setFloat64(0, v)
    let b = dv.getBigUint64(0)
    let e = Number((b >> 52n) & 0x7ffn)
    let m = b & 0xfffffffffffffn
    if (e === 0) {
        e = 1
    }
    else {
        m |= 1n << 52n
    }
    e -= 1075
    let s = b >> 63n ? -m : m
    return e >= 0 ? [s << BigInt(e), 1n] : [s, 1n << BigInt(-e)]
}


//mulAll, 有理數之積: num 各項相乘 ÷ den 各項相乘
let mulAll = (num, den) => {
    let n = 1n
    let d = 1n
    for (let v of num) {
        let [a, b] = frac(v)
        n *= a
        d *= b
    }
    for (let v of den) {
        let [a, b] = frac(v)
        n *= b
        d *= a
    }
    return d < 0n ? [-n, -d] : [n, d]
}


//toNum, 有理數 n ÷ d 轉雙精度(取 64 位有效位元後轉換; 超出範圍得 ±Infinity, 低於最小正數得 0)
let toNum = (n, d) => {
    if (n === 0n) {
        return 0
    }
    let neg = n < 0n
    let a = neg ? -n : n
    let e = a.toString(2).length - d.toString(2).length - 64
    let q = e >= 0 ? a / (d << BigInt(e)) : (a << BigInt(-e)) / d
    let r = Number(q)
    while (e > 1000) {
        r *= 2 ** 1000
        e -= 1000
    }
    while (e < -1000) {
        r *= 2 ** -1000
        e += 1000
    }
    r *= 2 ** e
    return neg ? -r : r
}


//fixer, 定點運算(F 個小數位元)
let fixer = (F) => {
    let one = 1n << F
    let of = ([n, d]) => (n << F) / d
    let mul = (a, b) => (a * b) >> F
    let div = (a, b) => (a << F) / b
    let sqrt = (a) => isqrt(a << F)
    //expNeg, e^(−a), a >= 0: 減半至小於 2^-16 後以級數求, 再逐次平方
    let expNeg = (a) => {
        if (a > (F << F)) {
            return 0n
        }
        let k = 0n
        let r = a
        while (r > (one >> 16n)) {
            r >>= 1n
            k++
        }
        //減半所捨去之位元以加大之位數補回
        let G = F + k + 16n
        r = (a << (G - F)) >> k
        let s = 1n << G
        let t = s
        for (let i = 1n; t !== 0n; i++) {
            t = -((t * r) >> G) / i
            s += t
        }
        for (let i = 0n; i < k; i++) {
            s = (s * s) >> G
        }
        return s >> (G - F)
    }
    return { F, one, of, mul, div, sqrt, expNeg }
}


//fixedExact, 固定平均之精確值 { upper, lower, steps }: θ = 2 × mean ÷ sd², 先到上界 = (1 − e^(−θb)) ÷ (1 − e^(−θ(a + b))), 先到下界 = (e^(−θb) − e^(−θ(a + b))) ÷ (同分母), 步數 = (a × 先到上界 − b × 先到下界) ÷ mean
let fixedExact = (mean, sd, a, b) => {
    let [an, ad] = frac(a)
    let [bn, bd] = frac(b)
    let ln = an * bd + bn * ad
    if (mean === 0) {
        let [tn, td] = mulAll([a, b], [sd, sd])
        return { upper: toNum(bn * ad, ln), lower: toNum(an * bd, ln), steps: toNum(tn, td) }
    }
    let c = fixer(1600n)
    //平均為負者以 e^(θ…) 表示, 使指數恆為負
    let m = Math.abs(mean)
    let [A, B] = mean > 0 ? [a, b] : [b, a]
    let ea = c.expNeg(c.of(mulAll([2, m, A], [sd, sd])))
    let eb = c.expNeg(c.of(mulAll([2, m, B], [sd, sd])))
    let nHit = c.one - eb
    let nMiss = eb - c.mul(ea, eb)
    let d = c.one - c.mul(ea, eb)
    let hit = toNum(nHit, d)
    let miss = toNum(nMiss, d)
    let [An, Ad] = frac(A)
    let [Bn, Bd] = frac(B)
    let [mn, md] = frac(m)
    let steps = toNum((An * Bd * nHit - Bn * Ad * nMiss) * md, Ad * Bd * d * mn)
    return mean > 0 ? { upper: hit, lower: miss, steps } : { upper: miss, lower: hit, steps }
}


//walkOnce, 上下界之和分為 n 格, 起點在第 k 格(自下界起算), 每步之時間為格距平方之三分之一(使前四階動差與常態增量相符):
//  x = mean × (上界 + 下界) ÷ sd², kappa = decay × sd² ÷ (上界 + 下界)²(未消退給 Infinity); 回傳先到上界、先到下界、步數 ÷ ((上界 + 下界)² ÷ sd²)
let walkOnce = (x, kappa, k, n) => {
    let h = 1 / n
    let dt = h * h / 3
    let u = new Float64Array(n + 1)
    let v = new Float64Array(n + 1)
    u[k] = 1
    let up = 0
    let lo = 0
    let time = 0
    let mass = 1
    //q, 每過一步平均所剩之比例; m, 一步內之平均位移(對時間積分之精確值)
    let q = kappa === Infinity ? 1 : Math.exp(-dt / kappa)
    let m = kappa === Infinity ? x * dt : -x * kappa * Math.expm1(-dt / kappa)
    while (mass > 1e-14) {
        let s = (dt + m * m) / (h * h)
        let pu = (s + m / h) / 2
        let pd = (s - m / h) / 2
        let p0 = 1 - s
        time += mass * dt
        up += u[n - 1] * pu
        lo += u[1] * pd
        mass = 0
        for (let i = 1; i < n; i++) {
            let w = u[i] * p0 + u[i - 1] * pu + u[i + 1] * pd
            v[i] = w
            mass += w
        }
        let t = u
        u = v
        v = t
        m *= q
    }
    return [up, lo, time]
}


//gridWalk, 格數 n、2n、4n 各推進一次, 依誤差為格距 4 次方、6 次方之展開外推至格距 0; err 為外推前後之差(參考解自身誤差之估計)
let gridWalk = (x, kappa, k, n) => {
    let r = [1, 2, 4].map((j) => walkOnce(x, kappa, k * j, n * j))
    let ex = (i) => {
        let [f1, f2, f4] = r.map((v) => v[i])
        let g1 = f2 + (f2 - f1) / 15
        let g2 = f4 + (f4 - f2) / 15
        return [g2 + (g2 - g1) / 63, Math.abs(g2 - f4)]
    }
    let [upper, e1] = ex(0)
    let [lower, e2] = ex(1)
    let [tau, e3] = ex(2)
    return { upper, lower, tau, err: Math.max(e1, e2, e3 / tau) }
}


//seriesExact, 平均消退之級數解: 令 ζ 為[不再計入界線時之最終位置之期望值](以下界為 0、上界為 1), 則
//  先到上界 = ζ + δ × Σ_k (α_k e^(−λ_k ζ) + β_k e^(λ_k (ζ − 1))), λ_k = √(2k ÷ κ), δ = x × κ; 步數同形(自 ζ(1 − ζ) 起)
//  α_k、β_k 由[起點在下界或上界時, 對任意大小之平均皆恆為邊界值]逐次比對平均之各次冪而得
//  回傳 { upper, lower, steps }(雙精度)與末 5 項之大小 tail; 項數 nMax 內未收斂者 tail 不小
let seriesExact = (mean, sd, a, b, decay, nMax = 400, bits = 1200n) => {
    let c = fixer(bits)
    let { one, of, mul, div, sqrt, expNeg } = c
    let sgn = mean < 0 ? -1n : 1n
    let m = Math.abs(mean)
    let eps = sqrt(of(mulAll([2, decay, m, m], [sd, sd])))
    let lp = sqrt(of(mulAll([2, b, b], [sd, sd, decay])))
    let lq = sqrt(of(mulAll([2, a, a], [sd, sd, decay])))
    let l1 = lp + lq
    let p = div(lp, l1)
    let q = one - p
    let delta = sgn * div(eps, l1)
    //各 k 之 √k
    let rt = [0n]
    for (let k = 1n; k <= BigInt(nMax); k++) {
        rt.push(sqrt(k << c.F))
    }
    let solve = (lo1, lo2, up1, up2) => {
        //al[k]、be[k] 為第 k 項之係數; ta、tb 為 α_k (−ε√k)^j ÷ j! 與 β_k (ε√k)^j ÷ j!(隨 n 遞進)
        let al = []
        let be = []
        let ta = []
        let tb = []
        let E = []
        for (let n = 1; n <= nMax; n++) {
            let rl = n === 1 ? lo1 : n === 2 ? lo2 : 0n
            let ru = n === 1 ? up1 : n === 2 ? up2 : 0n
            for (let k = 1; k < n; k++) {
                let f = sgn * mul(eps, rt[k])
                let j = BigInt(n - k)
                ta[k] = -mul(ta[k], f) / j
                tb[k] = mul(tb[k], f) / j
                rl -= ta[k] + mul(E[k], tb[k])
                ru -= mul(E[k], ta[k]) + tb[k]
            }
            E[n] = expNeg(mul(l1, rt[n]))
            let det = one - mul(E[n], E[n])
            al[n] = ta[n] = div(rl - mul(E[n], ru), det)
            be[n] = tb[n] = div(ru - mul(E[n], rl), det)
        }
        let s = 0n
        let tail = 0n
        for (let k = 1; k <= nMax; k++) {
            let f = mul(eps, rt[k])
            let ea = expNeg(mul(lp, rt[k]))
            let eb = expNeg(mul(lq, rt[k]))
            let ef = expNeg(f)
            let g = sgn > 0n ? [ef, div(one, ef)] : [div(one, ef), ef]
            let t = mul(al[k], mul(ea, g[0])) + mul(be[k], mul(eb, g[1]))
            s += t
            if (k > nMax - 5) {
                tail += t < 0n ? -t : t
            }
        }
        return [s, tail]
    }
    let [s1, t1] = solve(-one, 0n, -one, 0n)
    let [s2, t2] = solve(-one, delta, one, delta)
    let up = p + delta + mul(delta, s1)
    let tau = mul(p + delta, q - delta) + mul(delta, s2)
    let [tn, td] = mulAll([decay], [])
    //步數 = tau × (a + b)² ÷ sd², 而 (a + b)² ÷ sd² = λ1² × decay ÷ 2
    let steps = toNum(mul(tau, mul(l1, l1)) * tn, 2n * one * td)
    return { upper: toNum(up, one), lower: toNum(one - up, one), steps, tail: toNum(t1 + t2, one) }
}


export {
    fixedExact,
    walkOnce,
    gridWalk,
    seriesExact
}
