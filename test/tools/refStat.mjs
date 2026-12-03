//測試用之獨立參考解(暴力定義式; 不經 src 之程式碼, 亦不經 simple-statistics, 以免與被測者同錯)
//來源: 審計 tt830 之 ref-checks.mjs(成對比較之 AUC、中位秩之 Mann-Whitney、顯式位移、往回走訪之位階、兩段式相關、窮舉切法), 依 w-statistic 之新契約改寫


//mulberry32, 固定種子之偽亂數([0, 1))
let mulberry32 = (a) => () => {
    a |= 0
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}


//randnOf, 以 R 產生標準常態(Box–Muller)
let randnOf = (R) => () => {
    let u = 0
    while (u === 0) {
        u = R()
    }
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * R())
}


//same, 同值(含兩者皆 NaN)
let same = (a, b) => Object.is(a, b) || (Number.isNaN(a) && Number.isNaN(b)) || (a === 0 && b === 0)


//aucPairs, 成對比較之 AUC(定義式): 只用 [lo, hi) 內分數為有限數、目標 0/1、mask 為 1(未給為全部)之根
let aucPairs = (s, y, lo, hi, mask) => {
    let pos = []
    let neg = []
    for (let i = lo; i < hi; i++) {
        if (!Number.isFinite(s[i]) || (mask && mask[i] !== 1)) {
            continue
        }
        if (y[i] === 1) {
            pos.push(s[i])
        }
        else if (y[i] === 0) {
            neg.push(s[i])
        }
    }
    if (!pos.length || !neg.length) {
        return NaN
    }
    let acc = 0
    for (let a of pos) {
        for (let b of neg) {
            acc += a > b ? 1 : (a === b ? 0.5 : 0)
        }
    }
    return acc / (pos.length * neg.length)
}


//aucMidrank, 中位秩之 Mann-Whitney(自寫之排序與同值組)
let aucMidrank = (s, y, lo, hi, mask) => {
    let pts = []
    for (let i = lo; i < hi; i++) {
        if (Number.isFinite(s[i]) && (!mask || mask[i] === 1) && (y[i] === 0 || y[i] === 1)) {
            pts.push({ v: s[i], y: y[i] })
        }
    }
    pts.sort((a, b) => (a.v < b.v ? -1 : (a.v > b.v ? 1 : 0)))
    let rk = new Array(pts.length)
    for (let i = 0; i < pts.length;) {
        let j = i
        while (j + 1 < pts.length && pts[j + 1].v === pts[i].v) {
            j++
        }
        for (let k = i; k <= j; k++) {
            rk[k] = (i + j) / 2 + 1
        }
        i = j + 1
    }
    let P = 0
    let Rp = 0
    for (let i = 0; i < pts.length; i++) {
        if (pts[i].y === 1) {
            P++
            Rp += rk[i]
        }
    }
    let N = pts.length - P
    if (!P || !N) {
        return NaN
    }
    return (Rp - P * (P + 1) / 2) / (P * N)
}


//meanOf, 有限值之平均(逐項相加)
let meanOf = (a) => {
    let f = a.filter(Number.isFinite)
    return f.length ? f.reduce((u, v) => u + v, 0) / f.length : NaN
}


//summaryOf, 對照之摘要(定義式): 母體標準差; 有限值全同(或無)者 z 為 NaN
//  不可算之對照(NaN)兩尾皆算為不利於實際值, S 為位移之個數(全部)
let summaryOf = (v, nul) => {
    let nf = nul.filter(Number.isFinite)
    let S = nul.length
    let nMiss = S - nf.length
    let F = nf.length
    let mean = F ? nf.reduce((u, x) => u + x, 0) / F : NaN
    let sd = F ? Math.sqrt(nf.reduce((u, x) => u + (x - mean) ** 2, 0) / F) : NaN
    let flat = F === 0 || new Set(nf).size === 1
    let ok = Number.isFinite(v) && S > 0
    return {
        mean,
        sd,
        z: Number.isFinite(v) && !flat ? (v - mean) / sd : NaN,
        pHigh: ok ? (nf.filter((x) => x >= v).length + nMiss + 1) / (S + 1) : NaN,
        pLow: ok ? (nf.filter((x) => x <= v).length + nMiss + 1) / (S + 1) : NaN,
        nShift: S,
        nMissing: nMiss,
    }
}


//refShiftAuc, 以顯式位移後之目標陣列與成對比較之 AUC 重算
let refShiftAuc = (series, shifts) => {
    let stat = (k) => {
        let each = series.map((o) => {
            let span = o.hi - o.lo
            let yk = o.label.slice()
            for (let i = o.lo; i < o.hi; i++) {
                //以 BigInt 算 (i − lo + k) mod span, 不受位移之大小影響
                yk[i] = o.label[o.lo + Number((BigInt(i - o.lo) + BigInt(k)) % BigInt(span))]
            }
            let groups = new Map()
            for (let i = o.lo; i < o.hi; i++) {
                let g = o.strata ? o.strata[i] : 0
                if (!Number.isFinite(g)) {
                    continue
                }
                if (!groups.has(g)) {
                    groups.set(g, [])
                }
                groups.get(g).push(i)
            }
            let vals = []
            for (let idx of groups.values()) {
                let m = new Array(o.score.length).fill(0)
                for (let i of idx) {
                    m[i] = 1
                }
                vals.push(aucPairs(o.score, yk, o.lo, o.hi, m) - 0.5)
            }
            return meanOf(vals)
        })
        return meanOf(each)
    }
    let v = stat(0)
    let nul = shifts.map(stat)
    return { v, nul, ...summaryOf(v, nul) }
}


//refShiftMeanDiff, 以顯式位移與定義式重算
let refShiftMeanDiff = (series, shifts) => {
    let stat = (k) => {
        let each = series.map((o) => {
            let span = o.hi - o.lo
            let bm = []
            for (let i = o.lo; i < o.hi; i++) {
                if (!o.base || o.base[i] === 1) {
                    bm.push(o.value[i])
                }
            }
            let baseMean = meanOf(bm)
            let xs = []
            for (let i = o.lo; i < o.hi; i++) {
                if (o.select[i] === 1) {
                    xs.push(o.value[o.lo + Number((BigInt(i - o.lo) + BigInt(k)) % BigInt(span))])
                }
            }
            return meanOf(xs) - baseMean
        })
        return meanOf(each)
    }
    let v = stat(0)
    let nul = shifts.map(stat)
    return { v, nul, ...summaryOf(v, nul) }
}


//refFamilyMaxZ, 族內最大|z|之定義式(對稱標準化: 各格以「實際值與有限之對照值」之平均與母體標準差標準化; 實際值不可算或全同之格不參與);
//p 之計數以 >= |z| − 1e-9(同值容差)
let refFamilyMaxZ = (cells) => {
    let S0 = cells[0].nul.length
    let std = cells.map((c) => {
        if (!Number.isFinite(c.v)) {
            return null
        }
        let all = [c.v].concat(c.nul.filter(Number.isFinite))
        if (new Set(all).size === 1) {
            return null
        }
        let mean = all.reduce((u, x) => u + x, 0) / all.length
        let sd = Math.sqrt(all.reduce((u, x) => u + (x - mean) ** 2, 0) / all.length)
        return { mean, sd, z: (c.v - mean) / sd }
    })
    //參與之格於某位移之標準化對照值不可算者, 該位移之最大 |z| 為 Infinity; 無參與之格者無位移
    let mx = []
    if (std.some((t) => t !== null)) {
        for (let s = 0; s < S0; s++) {
            let vals = []
            cells.forEach((c, j) => {
                if (std[j] === null) {
                    return
                }
                let u = Math.abs((c.nul[s] - std[j].mean) / std[j].sd)
                vals.push(Number.isFinite(u) ? u : Infinity)
            })
            mx.push(Math.max(...vals))
        }
    }
    mx.sort((u, v) => u - v)
    let S = mx.length
    let z = std.map((t) => (t === null ? NaN : t.z))
    let p = z.map((zz) => (Number.isFinite(zz) && S ? (mx.filter((m) => m >= Math.abs(zz) - 1e-9).length + 1) / (S + 1) : NaN))
    return { mx, S, p, z }
}


//rankRef, 由當根往回走訪之位階(c、e 為整數計數; 回傳 { c, e } 或 null)
let rankCounts = (v, Wn, phase) => {
    let n = v.length
    let out = new Array(n).fill(null)
    for (let i = 0; i < n; i++) {
        if (!Number.isFinite(v[i])) {
            continue
        }
        let c = 0
        let e = 0
        let got = 0
        for (let j = i - 1; j >= 0 && got < Wn; j--) {
            if (!Number.isFinite(v[j]) || (phase && phase[j] !== phase[i])) {
                continue
            }
            got++
            if (v[j] < v[i]) {
                c++
            }
            else if (v[j] === v[i]) {
                e++
            }
        }
        if (got === Wn) {
            out[i] = { c, e }
        }
    }
    return out
}


//corrTwoPass, 兩段式之皮爾森相關(逐項相加; 任一方之離差平方和為 0 者 NaN)
let corrTwoPass = (xs, ys) => {
    let W = xs.length
    let mx = xs.reduce((u, v) => u + v, 0) / W
    let my = ys.reduce((u, v) => u + v, 0) / W
    let sxy = 0
    let sxx = 0
    let syy = 0
    for (let k = 0; k < W; k++) {
        sxy += (xs[k] - mx) * (ys[k] - my)
        sxx += (xs[k] - mx) ** 2
        syy += (ys[k] - my) ** 2
    }
    return sxx === 0 || syy === 0 ? NaN : sxy / Math.sqrt(sxx) / Math.sqrt(syy)
}


//segCostRef, 第 a ~ b 點之有效點之直線回歸之殘差平方和(兩段式, 逐點)
let segCostRef = (y, a, b) => {
    let xs = []
    let ys = []
    for (let t = a; t <= b; t++) {
        if (Number.isFinite(y[t])) {
            xs.push(t)
            ys.push(y[t])
        }
    }
    let L = xs.length
    if (L < 2) {
        return 0
    }
    let mx = xs.reduce((u, v) => u + v, 0) / L
    let my = ys.reduce((u, v) => u + v, 0) / L
    let sxx = 0
    let sxy = 0
    for (let k = 0; k < L; k++) {
        sxx += (xs[k] - mx) ** 2
        sxy += (xs[k] - mx) * (ys[k] - my)
    }
    let sl = sxx > 0 ? sxy / sxx : 0
    let sse = 0
    for (let k = 0; k < L; k++) {
        sse += (ys[k] - my - sl * (xs[k] - mx)) ** 2
    }
    return sse
}


//bruteSegments, 窮舉全部切法之最小成本(各段殘差平方和 + lambda × 段數; 相鄰轉折點之間距 >= minLen); 無可行切法者 Infinity
let bruteSegments = (y, minLen, lambda) => {
    let n = y.length
    let best = Infinity
    let rec = (k, acc) => {
        if (k === n - 1) {
            best = Math.min(best, acc)
            return
        }
        for (let b = k + minLen; b <= n - 1; b++) {
            rec(b, acc + segCostRef(y, k, b) + lambda)
        }
    }
    rec(0, 0)
    return best
}


//lowerBound95, 二項比例之 95% 常態近似下界
let lowerBound95 = (k, R) => {
    let r = k / R
    return r - 1.96 * Math.sqrt(r * (1 - r) / R)
}


export {
    mulberry32,
    randnOf,
    same,
    aucPairs,
    aucMidrank,
    meanOf,
    summaryOf,
    refShiftAuc,
    refShiftMeanDiff,
    refFamilyMaxZ,
    rankCounts,
    corrTwoPass,
    segCostRef,
    bruteSegments,
    lowerBound95
}
