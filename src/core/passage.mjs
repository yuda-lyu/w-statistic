import { pow2Of } from './check.mjs'


//內部共用(不對外匯出, 不入 src/WStatistic.mjs): firstPassage 之計算(規則帳本 R29), 輸入須為已檢測之有效數字且平均 m >= 0(平均為負者由呼叫端對調上下界), 回傳 [先到上界之機率, 先到下界之機率, 平均步數]
//  記號: a、b 為起點至上界、下界之距離, L = a + b, p = b ÷ L, q = a ÷ L; x = m × L ÷ sd² 為平均之強度, κ = decay × sd² ÷ L² 為消退之快慢
//  消退者以 S、h 表示: 先到上界 = p(1 + qS), 先到下界 = q(1 − pS), 步數 = (a × b ÷ sd²) × h; 界線處為 0 之因子先提出, 起點極近界線時步數仍有相對精度


//SERIES_TERMS, 級數之項數; 於所用範圍截斷與捨入之誤差合計約 1e-13
let SERIES_TERMS = 50


//X_MAX, 消退之數值求解所驗證過之 x 上限; 逾此者捨入誤差漸增而步數不保證 1e-6, 回 NaN
let X_MAX = 500


//LEVELS, 外插之層數: 各層之步數為基本步數之 1、2、…、LEVELS 倍; 再多則外插放大捨入誤差
let LEVELS = 7


//MIN_NORMAL, 最小之正規數; 低於此者每多一次捨入即可差 1 個最小正數
let MIN_NORMAL = 2 ** -1022


//scaled, num 各項之積 ÷ den 各項之積(皆為非負): 逐項拆為 1 附近之值與 2 之冪, 最後才合併, 故只有真值超出範圍時才得 Infinity 或 0
let scaled = (num, den) => {
    let r = 1
    let e = 0
    for (let v of num) {
        let f = pow2Of(v)
        r *= v * f
        e -= Math.log2(f)
    }
    for (let v of den) {
        let f = pow2Of(v)
        r /= v * f
        e += Math.log2(f)
    }
    //2 之冪分段乘, 每段之因子皆為正規數
    while (Math.abs(e) > 1000) {
        let d = Math.sign(e) * 1000
        r *= 2 ** d
        e -= d
    }
    return r * 2 ** e
}


//phi, (1 − e^(−z)) ÷ z
let phi = (z) => z === 0 ? 1 : -Math.expm1(-z) / z


//atMost1, 機率之真值不逾 1, 因捨入而略逾者取 1
let atMost1 = (p) => Math.min(p, 1)


//spanOf, 上下界之間距 L = l ÷ s(s 為 2 之冪, 使 a + b 不溢位)
let spanOf = (a, b) => {
    let s = pow2Of(Math.max(a, b))
    return { s, l: a * s + b * s }
}


//passFixed, 固定平均: u = 2mb ÷ sd², v = 2ma ÷ sd², w = u + v, 先到上界 = (1 − e^(−u)) ÷ (1 − e^(−w)), 先到下界 = e^(−u)(1 − e^(−v)) ÷ (1 − e^(−w)), 步數 = (a × b ÷ sd²) × h, h = 2(φ(u) − e^(−u)φ(v)) ÷ (1 − e^(−w))
let passFixed = (m, sd, a, b) => {
    let u = scaled([2, m, b], [sd, sd])
    let v = scaled([2, m, a], [sd, sd])
    let w = u + v
    if (u > 746) {
        //e^(−u) 低於最小正數: 必先到上界, 步數為 a ÷ m
        return [1, 0, scaled([a], [m])]
    }
    let g = Math.exp(-u)
    if (w < 0.5) {
        //平均趨近 0: h 之分子為相近兩數之差, 改用展開式 h = 2 Σ_(k >= 1) (−w)^(k − 1)(1 + p + … + p^(k − 1)) ÷ (k + 1)! ÷ φ(w)
        let { s, l } = spanOf(a, b)
        let p = b * s / l
        let r = phi(w)
        let h = 0
        let t = 1
        let c = 1
        for (let k = 1; k <= 16; k++) {
            h += t * c
            t *= -w / (k + 2)
            c = 1 + p * c
        }
        return [atMost1(scaled([b, s, phi(u)], [l, r])), atMost1(scaled([a, s, g * phi(v)], [l, r])), scaled([a, b, h], [sd, sd, r])]
    }
    let d = -Math.expm1(-w)
    let hit = -Math.expm1(-u) / d
    let miss = -g * Math.expm1(-v) / d
    //次正規數之機率: 上兩式逐步捨入, 改以 scaled 重算, 只於最後一步捨入(e^(−u) 拆為兩個 e^(−u ÷ 2), 皆為正規數; 1 − e^(−z) 於 z 小時取 z × φ(z), 使 z 本身低於最小正規數者亦不先捨入)
    if (hit < MIN_NORMAL) {
        hit = scaled([2, m, b], [sd, sd, d]) //此時 u 極小, φ(u) 為 1
    }
    if (miss < MIN_NORMAL) {
        let r = Math.exp(-u / 2)
        miss = v < 1 ? scaled([2, m, a, phi(v), r, r], [sd, sd, d]) : scaled([-Math.expm1(-v), r, r], [d])
    }
    return [atMost1(hit), atMost1(miss), scaled([a, b, 2 * (phi(u) - g * phi(v))], [sd, sd, d])]
}


//seriesDecay, 消退之級數解(消退快或平均弱者): 令 ζ 為不計界線時最終位置之期望值(下界為 0、上界為 1), 則先到上界 − ζ 與步數 − ζ(1 − ζ) 皆為 Σ_k (平均)^k (α_k e^(−λ_k ζ) + β_k e^(λ_k (ζ − 1))), λ_k = √(2k ÷ κ);
//  α_k、β_k 由「起點在界線上時, 對任意大小之平均皆恆為邊界值」逐次比對平均之各次冪而得, 不需格點. ep = x√(2κ)(帶號), lp = λ_1 p, lq = λ_1 q; 須 p <= q; 回傳 [S, h]
let seriesDecay = (ep, lp, lq, q) => {
    let l1 = lp + lq
    let delta = ep / l1
    //run, 下界、上界之條件於平均 1 次冪之係數為 −1、c1, 於 2 次冪之係數皆為 c2, 更高次者為 0
    let run = (c1, c2) => {
        let al = []
        let be = []
        let ex = []
        let s = 0
        for (let n = 1; n <= SERIES_TERMS; n++) {
            let rl = [0, -1, c2][n] || 0
            let ru = [0, c1, c2][n] || 0
            for (let k = 1; k < n; k++) {
                //al[k]、be[k] 遞進為 α_k (−ep√k)^(n − k) ÷ (n − k)! 與 β_k (ep√k)^(n − k) ÷ (n − k)!
                let f = ep * Math.sqrt(k) / (n - k)
                al[k] *= -f
                be[k] *= f
                rl -= al[k] + ex[k] * be[k]
                ru -= ex[k] * al[k] + be[k]
            }
            let r = Math.sqrt(n)
            ex[n] = Math.exp(-l1 * r)
            let det = -Math.expm1(-2 * l1 * r)
            al[n] = (rl - ex[n] * ru) / det
            be[n] = (ru - ex[n] * rl) / det
            s += ep * r * phi(lp * r) * (be[n] * Math.exp(ep * r - lq * r) - al[n] * Math.exp(-ep * r))
        }
        return s / q
    }
    return [run(-1, 0), 1 - 2 * delta / q + run(1, delta)]
}


//marchDecay, 消退之數值求解: 以「起點 z、當下之平均 μ」為變數, 先到上界 − z 與步數 − z(1 − z) 滿足 (μ ÷ κ) ∂g ÷ ∂μ = ½ g″ + μ g′ + μ r(r 分別為 1 與 1 − 2z), μ 為 0 時 g 為 0;
//  空間: Legendre–Galerkin(基底 c_k(L_k − L_(k + 2)), c_k = 1 ÷ √(4k + 6)), 矩陣為五對角;
//  推進: μ 自 0 至 x 之隱式 Euler, 格點 c²(e^(t ÷ c) − 1)(c = 1 + 1 ÷ √κ; t 等分)為平滑映射, 誤差可依步數之倒數展開, 故只對起點處之值外插
//  回傳 [S, h]
let marchDecay = (x, kappa, p, q) => {
    let N = Math.ceil(16 + 8 * Math.sqrt(x))
    //各陣列首尾各留 2 格 0, 使邊緣之列不需另行判斷; 基底 k 存於 k + 2
    let make = () => new Float64Array(N + 4)
    let m0 = make()
    let m2 = make()
    let c1 = make()
    let wt = make()
    let ck = (k) => 1 / Math.sqrt(4 * k + 6)
    let y = p - q
    let [l0, l1, d0, d1] = [1, y, 0, 1]
    for (let k = 0; k < N; k++) {
        let i = k + 2
        m0[i] = ck(k) * ck(k) * (2 / (2 * k + 1) + 2 / (2 * k + 5))
        //m2[i]、c1[i]: 基底 k 與 k − 2 之質量項、k 與 k − 1 之平移項
        m2[i] = k >= 2 ? -2 * ck(k - 2) * ck(k) / (2 * k + 1) : 0
        c1[i] = k >= 1 ? 4 * ck(k - 1) * ck(k) : 0
        //wt: 基底於起點之值 ÷ (p q) = 4 c_k (2k + 3) ÷ ((k + 1)(k + 2)) × L′_(k + 1)(y)
        let n = k + 1
        wt[i] = 4 * ck(k) * (2 * k + 3) / (n * (k + 2)) * d1;
        [l0, l1, d0, d1] = [l1, ((2 * n + 1) * y * l1 - n * l0) / (n + 1), d1, d0 + (2 * n + 1) * l1]
    }
    let c = 1 + 1 / Math.sqrt(kappa)
    let len = Math.log1p(x / (c * c))
    let base = Math.ceil(14 * c * len)
    let diag = make().fill(1)
    let sup = make()
    //march, 分 n 步推進, 回傳兩未知函數於起點之值 ÷ (p q)
    let march = (n) => {
        let g = [make(), make()]
        let b = [make(), make()]
        let mu0 = 0
        for (let j = 1; j <= n; j++) {
            let mu = c * c * Math.expm1(len * j / n)
            let w = 1 / (kappa * (mu - mu0))
            mu0 = mu
            for (let i = 2; i < N + 2; i++) {
                let e = w * m2[i]
                let t2 = e / diag[i - 2]
                let t1 = (c1[i] - t2 * sup[i - 2]) / diag[i - 1]
                diag[i] = w * m0[i] + 2 / mu - t2 * e - t1 * sup[i - 1]
                sup[i] = -c1[i + 1] - t1 * w * m2[i + 1]
                for (let f = 0; f < 2; f++) {
                    let u = g[f]
                    b[f][i] = w * (m0[i] * u[i] + m2[i] * u[i - 2] + m2[i + 2] * u[i + 2]) - t2 * b[f][i - 2] - t1 * b[f][i - 1]
                }
                //右端: r 為 1 者只有基底 0 之項, r 為 1 − 2z 者只有基底 1 之項
                if (i === 2) {
                    b[0][i] += 2 * ck(0)
                }
                if (i === 3) {
                    b[1][i] -= 2 * ck(1) / 3
                }
            }
            for (let i = N + 1; i >= 2; i--) {
                for (let f = 0; f < 2; f++) {
                    b[f][i] = (b[f][i] - sup[i] * b[f][i + 1] - w * m2[i + 2] * b[f][i + 2]) / diag[i]
                }
            }
            [g, b] = [b, g]
        }
        return g.map((u) => u.reduceRight((t, v, i) => t + v * wt[i], 0))
    }
    //各層之值以 Aitken–Neville 外插至步數無限; row[k] 為前一層之第 k 次外插值
    let rows = [[], []]
    for (let j = 1; j <= LEVELS; j++) {
        march(base * j).forEach((v, f) => {
            let row = rows[f]
            for (let k = 0; k < j - 1; k++) {
                let o = row[k]
                row[k] = v
                v += (v - o) * (j - k - 1) / (k + 1)
            }
            row.push(v)
        })
    }
    return [rows[0][LEVELS - 1], 1 + rows[1][LEVELS - 1]]
}


//passDecay, 平均依 e^(−步數 ÷ decay) 消退; 級數只用於 λ_1 >= 0.15 者, 消退極慢(λ_1 趨近 0)時級數大數相消而步數失準
let passDecay = (m, sd, a, b, decay) => {
    let { s, l } = spanOf(a, b)
    let p = b * s / l
    let q = a * s / l
    let x = scaled([m, l], [sd, sd, s])
    if (x < 1e-17 || scaled([m, decay, s], [l]) > 1e12) {
        //平均之影響低於捨入, 或消退前可推移之距離逾上下界間距之 1e12 倍: 消退與否之差低於 1e-12
        return passFixed(m, sd, a, b)
    }
    let ep = Math.sqrt(scaled([2, decay, m, m], [sd, sd]))
    let lp = Math.sqrt(scaled([2, b, b], [sd, sd, decay]))
    let lq = Math.sqrt(scaled([2, a, a], [sd, sd, decay]))
    let S
    let h
    if (ep <= 1 && lp + lq >= 0.15) {
        //級數須起點距下界較近: 距上界較近者對調上下界, 平均與 S 隨之反號
        if (p <= q) {
            [S, h] = seriesDecay(ep, lp, lq, q)
        }
        else {
            [S, h] = seriesDecay(-ep, lq, lp, p)
            S = -S
        }
    }
    else if (x <= X_MAX) {
        [S, h] = marchDecay(x, scaled([decay, sd, sd, s, s], [l, l]), p, q)
    }
    else {
        return [NaN, NaN, NaN]
    }
    //消退之解為絕對精度, 極近 0 或 1 之機率可因捨入略為超出 [0, 1]
    let part = (v, f) => Math.min(scaled([v, s, Math.max(f, 0)], [l]), 1)
    return [part(b, 1 + q * S), part(a, 1 - p * S), scaled([a, b, h], [sd, sd])]
}


export {
    passFixed,
    passDecay
}
