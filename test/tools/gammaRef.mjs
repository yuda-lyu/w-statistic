import refRng from './refRng.mjs'
import { logGamma } from './independentCdf.mjs'


//說明: Gamma擬合(直方圖密度對Gamma密度之最小平方)之獨立參考, 供核對arrGammaFit
//
//獨立性: 不引用src與任何數值套件; 樣本以Marsaglia–Tsang法自mulberry32抽取, 密度經對數以自寫logGamma計算,
//        分組以逐界比較(非以組寬除算), 最小值以由粗到細之網格搜尋(非nelderMead). 參數以(shape, 平均)表示.


//gammaSample, 固定種子之Gamma樣本
let gammaSample = (n, shape, scale, seed) => {
    let rng = refRng(seed)
    let norm = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng())
    let one = (k) => {
        if (k < 1) {
            return one(k + 1) * Math.pow(1 - rng(), 1 / k)
        }
        let d = k - 1 / 3
        let c = 1 / Math.sqrt(9 * d)
        while (true) {
            let z = norm()
            let v = (1 + c * z) ** 3
            if (v > 0 && Math.log(1 - rng()) < 0.5 * z * z + d - d * v + d * Math.log(v)) {
                return d * v
            }
        }
    }
    return Array.from({ length: n }, () => one(shape) * scale)
}


//refHist, 於[lo,hi]等分n組: 首組含左端, 其後(下界,上界], 恰在組界(差在1e-12倍組寬或捨入內)者歸左組; 回傳計數與範圍內之值
let refHist = (vs, n, lo = Math.min(...vs), hi = Math.max(...vs)) => {
    let w = (hi - lo) / n
    let tol = 1e-12 * w + 4e-16 * Math.max(Math.abs(lo), Math.abs(hi))
    let counts = new Array(n).fill(0)
    let ins = []
    for (let v of vs) {
        if (v < lo || v > hi) {
            continue
        }
        let i = 0
        while (i < n - 1 && v > lo + (i + 1) * w + tol) {
            i++
        }
        counts[i]++
        ins.push(v)
    }
    return { lo, w, counts, ins }
}


//refNorm, 換至「除以範圍內平均」座標之組中心與密度, 及範圍內資料之動差估計(shape, 平均為1)
let refNorm = (h) => {
    let big = Math.max(...h.ins)
    let mean = big * (h.ins.reduce((s, v) => s + v / big, 0) / h.ins.length)
    let cv2 = h.ins.reduce((s, v) => s + (v / mean - 1) ** 2, 0) / h.ins.length
    let w = h.w / mean
    return {
        mean,
        cv2,
        w,
        xs: h.counts.map((_, i) => h.lo / mean + (i + 0.5) * w),
        ys: h.counts.map((c) => c / (h.ins.length * w)),
    }
}


//refSse, 平方差和(shape, 該座標之平均)
let refSse = (q) => (shape, mu) => {
    let scale = mu / shape
    let c = -logGamma(shape) - shape * Math.log(scale)
    return q.xs.reduce((s, x, i) => {
        let p = x <= 0 ? 0 : Math.exp((shape - 1) * Math.log(x) - x / scale + c)
        return s + (q.ys[i] - p) ** 2
    }, 0)
}


//refine, 自(shape, mu)起於對數座標逐步縮小步距之25點樣式搜尋, 直至步距小於1e-9; sdMin為標準差下限
let refine = (f, shape, mu, da, db, sdMin) => {
    let [a, b] = [Math.log(shape), Math.log(mu)]
    let y = f(shape, mu)
    for (let it = 0; it < 80 && da > 1e-9; it++) {
        let c = [y, a, b]
        for (let i = -2; i <= 2; i++) {
            for (let j = -2; j <= 2; j++) {
                let [a1, b1] = [a + i * da / 2, b + j * db / 2]
                if (Math.exp(b1 - a1 / 2) < sdMin) {
                    continue
                }
                let y1 = f(Math.exp(a1), Math.exp(b1))
                if (y1 < c[0]) {
                    c = [y1, a1, b1]
                }
            }
        }
        if (c[1] === a && c[2] === b) {
            da /= 2
            db /= 2
        }
        ;[y, a, b] = c
    }
    return { y, shape: Math.exp(a), mu: Math.exp(b) }
}


//refGrid, 全域: shape取0.01~1e9、平均取0.02~5之對數網格(平均之步距隨標準差縮小), 前8個最佳格點各自細化取最小; 標準差下限為一個組寬
let refGrid = (q) => {
    let f = refSse(q)
    let tops = []
    for (let lk = Math.log(0.01); lk < Math.log(1e9); lk += 0.15) {
        let rel = Math.exp(-lk / 2)
        if (5 * rel < q.w) {
            break
        }
        let step = Math.min(0.15, 0.25 * rel)
        for (let lm = Math.log(0.02); lm < Math.log(5); lm += step) {
            let mu = Math.exp(lm)
            if (mu * rel >= q.w) {
                tops.push([f(Math.exp(lk), mu), Math.exp(lk), mu, step])
            }
        }
    }
    return tops
        .sort((a, b) => a[0] - b[0])
        .slice(0, 8)
        .map(([, k, mu, step]) => refine(f, k, mu, 0.15, step, q.w))
        .reduce((a, b) => (b.y < a.y ? b : a))
}


//refLocal, 局部: 自(shape, mu)附近細化(shape 5%、平均0.05倍標準差起)
let refLocal = (q, shape, mu) => refine(refSse(q), shape, mu, 0.05, 0.05 / Math.sqrt(shape), 0)


export { gammaSample, refHist, refNorm, refSse, refGrid, refLocal }
