import assert from 'assert/strict'
import histGen from '../src/histGen.mjs'
import arrNormHist from '../src/arrNormHist.mjs'
import arrLogNormHist from '../src/arrLogNormHist.mjs'
import arrGammaHist from '../src/arrGammaHist.mjs'
import refRng from './tools/refRng.mjs'
import { normalCdf } from './tools/independentCdf.mjs'


//規則帳本 R27(直方圖之密度與曲線):
//  1. arrLogNormHist 之曲線為對數常態密度 φ((ln x − μ) ÷ σ) ÷ (x × σ) 乘以「大於 0 者占全部有效數字之比例」, μ、σ 即 avg_log、std_log; 不隨 dx、n、min、max 改變
//  2. 曲線點數為 opt.nCurve + 1(nCurve 為切分數量)
//  3. 密度無從計算者為 0, 不得為 Infinity、NaN: 組寬為 0、範圍內無資料之直方圖, 資料全同之曲線
//參考解: 對數常態累積分布之數值微分(erfc 之級數與連分數, test/tools/independentCdf.mjs; 不引用 jStat)


//lognormals, 對數常態(mu, sigma)之亂數, Box-Muller
let lognormals = (n, mu, sigma, seed) => {
    let R = refRng(seed)
    return Array.from({ length: n }, () => Math.exp(mu + sigma * Math.sqrt(-2 * Math.log(1 - R())) * Math.cos(2 * Math.PI * R())))
}

//musd, 取對數後之平均與樣本標準差(定義式)
let musd = (vs) => {
    let ls = vs.map((v) => Math.log(v))
    let m = ls.reduce((a, v) => a + v, 0) / ls.length
    return { m, s: Math.sqrt(ls.reduce((a, v) => a + (v - m) ** 2, 0) / (ls.length - 1)) }
}

//refCdf, 對數常態累積分布
let refCdf = (x, { m, s }) => normalCdf(Math.log(x), m, s)

//refPdf, 累積分布之中央差分
let refPdf = (x, ms) => {
    let h = x * ms.s * 1e-4
    return (refCdf(x + h, ms) - refCdf(x - h, ms)) / (2 * h)
}

//area, 梯形積分
let area = (curves) => curves.slice(1).reduce((a, v, i) => a + (v.pdf + curves[i].pdf) / 2 * (v.x - curves[i].x), 0)

let relDiff = (a, b) => Math.abs(a / b - 1)

let zero = (p) => p.curveX.map(() => 0)


describe(`unit-histCurve 直方圖之密度與曲線(R27)`, function() {

    let data = lognormals(20000, 1, 0.8, 1721)
    let ms = musd(data)
    let lo = Math.min(...data)
    let hi = Math.max(...data)
    //直方圖之各種給法, 皆不影響曲線
    let OPTS = [{}, { dx: 0.5 }, { dx: 2 }, { n: 7 }, { n: 200 }, { min: 0, max: 10 }, { min: 2 }, { max: 5 }, { n: 12, min: 1, max: 100 }, { min: 1000, max: 2000 }, { min: 5, max: 5 }]

    describe(`arrLogNormHist 之曲線`, function() {

        it(`梯形積分面積為 1(兩端以外之尾部除外), 不隨 dx、n、min、max 改變`, async function() {
            let want = refCdf(hi, ms) - refCdf(lo, ms)
            assert.ok(want > 0.9998 && want < 1, `前提: 兩端之間之機率 ${want}`)
            for (let opt of OPTS) {
                let r = await arrLogNormHist(data, opt)
                assert.ok(Math.abs(area(r.curves) - want) < 1e-3, `${JSON.stringify(opt)} 面積 ${area(r.curves)}`)
                let f = await arrLogNormHist(data, { ...opt, nCurve: 4000 })
                assert.ok(Math.abs(area(f.curves) - want) < 1e-6, `${JSON.stringify(opt)} nCurve 4000 面積 ${area(f.curves)}`)
            }
        })

        it(`逐點等於累積分布之數值微分; 各種直方圖給法之曲線逐位相同`, async function() {
            let base = (await arrLogNormHist(data)).curves
            assert.equal(base.length, 101)
            for (let v of base) {
                assert.ok(relDiff(v.pdf, refPdf(v.x, ms)) < 1e-6, `x=${v.x} 得 ${v.pdf} 應 ${refPdf(v.x, ms)}`)
            }
            for (let opt of OPTS) {
                assert.deepEqual((await arrLogNormHist(data, opt)).curves, base, JSON.stringify(opt))
            }
        })

        it(`多種 μ、σ 與量級(σ 0.01 ~ 3, 平均 1e-9 ~ 1e9)皆等於數值微分`, async function() {
            for (let [mu, sigma] of [[0, 0.01], [-20, 0.3], [20, 0.5], [3, 1.5], [-2, 3]]) {
                let a = lognormals(300, mu, sigma, 7)
                let q = musd(a)
                let r = await arrLogNormHist(a, { dx: Math.exp(mu) })
                for (let v of r.curves) {
                    assert.ok(relDiff(v.pdf, refPdf(v.x, q)) < 1e-6, `mu=${mu} sigma=${sigma} x=${v.x} 得 ${v.pdf} 應 ${refPdf(v.x, q)}`)
                }
            }
        })

        it(`教科書值: 取對數後平均 0、樣本標準差 1 者, x = 1 之密度為 1 ÷ √(2π) = 0.3989422804`, async function() {
            //ln x 為 −1、0、1: 平均 0、樣本標準差 1; 曲線自 1/e 至 e 分 2 段, 中點 x = 1
            let r = await arrLogNormHist([Math.exp(-1), 1, Math.E], { nCurve: 2 })
            assert.deepEqual(r.curves.map((v) => v.x), [Math.exp(-1), 1, Math.E])
            //兩端: φ(∓1) ÷ x = 0.2419707245 × e、0.2419707245 ÷ e
            let want = [0.24197072451914337 * Math.E, 0.3989422804014327, 0.24197072451914337 / Math.E]
            r.curves.forEach((v, i) => assert.ok(relDiff(v.pdf, want[i]) < 1e-14, `第 ${i} 點 ${v.pdf}`))
            //曲線所用之平均與標準差即回傳之 avg_log、std_log
            assert.ok(Math.abs(r.avg_log) < 1e-15, `avg_log ${r.avg_log}`)
            assert.ok(Math.abs(r.std_log - 1) < 1e-15, `std_log ${r.std_log}`)
        })

        it(`資料含 0 與負數: 曲線乘以大於 0 者占有效數字之比例(無效元素不計), 可與直方圖疊圖`, async function() {
            let more = [...data, ...Array.from({ length: 4000 }, () => 0), ...Array.from({ length: 1000 }, () => -3)]
            let base = (await arrLogNormHist(data)).curves
            let r = await arrLogNormHist([...more, 'x', null, Infinity], { dx: 0.5 })
            assert.equal(r.arr.length, 25000)
            r.curves.forEach((v, i) => assert.ok(v.x === base[i].x && relDiff(v.pdf, base[i].pdf * 0.8) < 1e-14, `第 ${i} 點`))
            //與直方圖之密度相符: 個數逾 500 之組, 差在 10% 內(抽樣誤差約 4%)
            let bins = r.bins.filter((b) => b.min >= 0.5 && b.counts > 500)
            assert.ok(bins.length >= 8, `前提: ${bins.length} 組`)
            for (let b of bins) {
                let want = 0.8 * (refCdf(b.max, ms) - refCdf(b.min, ms)) / 0.5
                assert.ok(relDiff(b.pdf, want) < 0.1, `組 ${b.min} 直方圖 ${b.pdf} 曲線 ${want}`)
            }
        })

        it(`範圍寬度溢位(±1.7e308)時, 曲線仍依大於 0 者與 opt.nCurve 算出`, async function() {
            let a = [-1.7e308, 1, 2, 3, 4]
            let b = [...a, 1.7e308]
            let r = await arrLogNormHist(b, { nCurve: 7 })
            assert.equal(r.curves.length, 8)
            assert.ok(r.curves.every((v) => Number.isFinite(v.pdf)))
            assert.equal((await arrLogNormHist(b)).curves.length, 101)
        })

    })

    describe(`曲線點數`, function() {

        it(`opt.nCurve 為切分數量, 曲線點數為 nCurve + 1; 未給為 101 點; 四個函數皆同`, async function() {
            let a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 3, 4, 5, 4, 5, 6]
            let fns = {
                histGen: async (o) => (await histGen(a, zero, o)).curveX,
                arrNormHist: async (o) => (await arrNormHist(a, o)).curves.map((v) => v.x),
                arrLogNormHist: async (o) => (await arrLogNormHist(a, o)).curves.map((v) => v.x),
                arrGammaHist: async (o) => (await arrGammaHist(a, o)).curves.map((v) => v.x),
            }
            for (let [name, f] of Object.entries(fns)) {
                for (let [o, n] of [[{ nCurve: 1 }, 2], [{ nCurve: 5 }, 6], [{ nCurve: '20' }, 21], [{ nCurve: 250, dx: 1 }, 251], [{ nCurve: null }, 101], [{}, 101], [undefined, 101], [null, 101]]) {
                    let xs = await f(o)
                    assert.equal(xs.length, n, `${name} ${JSON.stringify(o)}`)
                    assert.ok(relDiff(xs[0], 1) < 1e-14 && relDiff(xs[n - 1], 10) < 1e-14, `${name} ${JSON.stringify(o)} 兩端 ${xs[0]} ${xs[n - 1]}`)
                }
            }
        })

        it(`arrLogNormHist 之曲線點於對數座標等距`, async function() {
            let r = await arrLogNormHist([1, 2, 4, 8, 16], { nCurve: 4 })
            r.curves.forEach((v, i) => assert.ok(relDiff(v.x, 2 ** i) < 1e-14, `第 ${i} 點 ${v.x}`))
        })

    })

    describe(`密度無從計算者為 0`, function() {

        //finite, 結果內之數值皆為有限值(std、std_log 於只有 1 個值時為 null)
        let finite = (r, tag) => {
            let nums = [r.ratioForCountToPdf, r.barWidth, ...(r.pdfs || r.bins.map((b) => b.pdf)), ...(r.curves || []).flatMap((v) => [v.x, v.pdf])]
            assert.ok(nums.every((v) => Number.isFinite(v)), `${tag}: ${nums.filter((v) => !Number.isFinite(v)).slice(0, 3).join(', ')}`)
        }

        //組寬為 0 或範圍內無資料之各種情形: [資料, opt, 各組個數之和]
        let CASES = [
            [[5, 5, 5], {}, 3],
            [[5], { n: 3 }, 1],
            [['7', 7], { nCurve: 4 }, 2],
            [[0.1, 0.1, 0.1], {}, 3],
            [[1, 2, 3], { min: 10, max: 20 }, 0],
            [[1, 2, 3], { min: 3, max: 1 }, 0],
            [[1, 2, 3], { min: 2, max: 2 }, 1],
        ]

        it(`histGen: pdfs 與 ratioForCountToPdf 為 0, 分組與個數照舊; 傳給 fun 之 pdfs 亦同`, async function() {
            for (let [a, o, n] of CASES) {
                let tag = JSON.stringify([a, o])
                let got = null
                let r = await histGen(a, (p) => {
                    got = p.pdfs
                    return zero(p)
                }, o)
                finite(r, tag)
                assert.equal(r.counts.reduce((x, y) => x + y, 0), n, tag)
                assert.ok(r.pdfs.length === (o.n || 30) && r.pdfs.every((v) => v === 0), tag)
                assert.deepEqual(got, r.pdfs, tag)
                assert.equal(r.ratioForCountToPdf, 0, tag)
            }
        })

        it(`arrNormHist、arrLogNormHist: 各組之 pdf 為 0`, async function() {
            for (let [a, o, n] of CASES) {
                for (let f of [arrNormHist, arrLogNormHist]) {
                    let tag = `${f.name} ${JSON.stringify([a, o])}`
                    let r = await f(a, o)
                    finite(r, tag)
                    assert.ok(r.bins.every((b) => b.pdf === 0) && r.ratioForCountToPdf === 0, tag)
                    assert.equal(r.bins.reduce((x, b) => x + b.counts, 0), n, tag)
                }
            }
        })

        it(`資料全同(含標準差因捨入而為極小之非 0 值者、只有 1 個值者): 曲線之 pdf 皆為 0, 有無 dx 皆同`, async function() {
            for (let a of [[5, 5, 5], [5], [0.1, 0.1, 0.1], [0.2, 0.2, 0.2], [1.1, 1.1, 1.1, 1.1, 1.1, 1.1], [1e-7, 1e-7, 1e-7], [3e20, 3e20, 3e20]]) {
                for (let o of [{}, { dx: a[0] / 4 }, { min: a[0] / 2, max: a[0] * 2 }]) {
                    for (let f of [arrNormHist, arrLogNormHist]) {
                        let r = await f(a, o)
                        let tag = `${f.name} ${JSON.stringify([a, o])}`
                        assert.equal(r.curves.length, 101, tag)
                        assert.ok(r.curves.every((v) => v.pdf === 0), `${tag} ${r.curves.find((v) => v.pdf !== 0)?.pdf}`)
                    }
                }
            }
            //大於 0 者全同而另有 0 與負數: 對數常態曲線為 0, 直方圖照常
            for (let a of [[-3, 0, 5], [-3, 0, 5, 5], [0, 0.1, 0.1, 0.1]]) {
                let r = await arrLogNormHist(a)
                assert.ok(r.curves.every((v) => v.pdf === 0), JSON.stringify(a))
                assert.ok(r.ratioForCountToPdf > 0)
            }
        })

        it(`只有兩個相異值時密度與曲線照常計算`, async function() {
            let n = await arrNormHist([1, 2], { n: 2 })
            assert.deepEqual(n.bins.map((b) => b.pdf), [1, 1])
            assert.equal(n.ratioForCountToPdf, 1)
            assert.ok(n.curves.every((v) => v.pdf > 0))
            let l = await arrLogNormHist([1, 2], { n: 2 })
            assert.ok(l.curves.every((v) => v.pdf > 0))
        })

    })

})
