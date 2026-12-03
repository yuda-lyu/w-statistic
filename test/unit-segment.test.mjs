import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import MLR from 'ml-regression-multivariate-linear'
import segmentKnots from '../src/segmentKnots.mjs'
import segmentKnotsAvg from '../src/segmentKnotsAvg.mjs'
import regLinearSpline from '../src/regLinearSpline.mjs'
import { prefix, fitRange } from '../src/core/seg.mjs'
import { mulberry32, randnOf, segCostRef, bruteSegments } from './tools/refStat.mjs'


//規則帳本 R10(分段線性回歸)
describe(`segment 分段線性回歸之轉折點(segmentKnots、segmentKnotsAvg)`, function() {

    let R = mulberry32(20261203)
    let randn = randnOf(R)

    let walk = (n, sd) => {
        let s = 0
        return Array.from({ length: n }, () => {
            s += randn() * sd
            return s
        })
    }

    it(`與窮舉全部切法之最小成本一致: 160 案(n <= 14、minLen 1~4、lambda 0~1, 含缺值之點)`, function() {
        //R10「於所有切法中取各段殘差平方和之總和 + lambda × 段數最小者; 缺值之點不計入」之翻譯
        let worst = 0
        let cases = 0
        for (let t = 0; t < 160; t++) {
            let n = 4 + Math.floor(R() * 11)
            let minLen = 1 + Math.floor(R() * 4)
            let lambda = [0, 0.01, 0.1, 1][t % 4]
            let y = walk(n, 0.1)
            if (t % 2 === 1) {
                for (let k = 0; k < 2; k++) {
                    y[1 + Math.floor(R() * (n - 2))] = NaN
                }
            }
            let best = bruteSegments(y, minLen, lambda)
            if (best === Infinity) {
                continue
            }
            let r = segmentKnots(y, minLen, { lambda })
            let got = r.sse + lambda * (r.knots.length - 1)
            let f = y.filter(Number.isFinite)
            let my = f.reduce((u, v) => u + v, 0) / f.length
            let sst = f.reduce((u, v) => u + (v - my) ** 2, 0)
            worst = Math.max(worst, Math.abs(got - best) / Math.max(sst, 1e-300))
            cases++
            assert.strictEqual(r.knots[0], 0)
            assert.strictEqual(r.knots[r.knots.length - 1], n - 1)
            for (let s = 1; s < r.knots.length; s++) {
                assert.ok(r.knots[s] - r.knots[s - 1] >= minLen)
            }
        }
        assert.ok(cases >= 140)
        assert.ok(worst < 1e-9, `max |cost gap|/SST = ${worst}`)
    })

    it(`各段之 { a, b, n, slope, ya, yb, sse, sst } 與逐點之兩段式回歸一致`, function() {
        for (let t = 0; t < 40; t++) {
            let n = 30 + Math.floor(R() * 60)
            let y = walk(n, 1).map((v) => v + 100)
            if (t % 3 === 0) {
                y[5] = null
                y[17] = '-'
            }
            let r = segmentKnots(y, 3 + Math.floor(R() * 5), { lambda: 0.5 })
            let yy = y.map((v) => (typeof v === 'number' ? v : NaN))
            for (let g of r.segs) {
                let xs = []
                let ys = []
                for (let i = g.a; i <= g.b; i++) {
                    if (Number.isFinite(yy[i])) {
                        xs.push(i)
                        ys.push(yy[i])
                    }
                }
                let L = xs.length
                let mx = xs.reduce((u, v) => u + v, 0) / L
                let my = ys.reduce((u, v) => u + v, 0) / L
                let sxx = xs.reduce((u, x) => u + (x - mx) ** 2, 0)
                let sxy = xs.reduce((u, x, k) => u + (x - mx) * (ys[k] - my), 0)
                let slope = sxy / sxx
                assert.strictEqual(g.n, L)
                assert.ok(Math.abs(g.slope - slope) < 1e-9 * Math.max(1, Math.abs(slope)), `slope ${g.slope} vs ${slope}`)
                assert.ok(Math.abs(g.ya - (my + slope * (g.a - mx))) < 1e-9)
                assert.ok(Math.abs(g.yb - (my + slope * (g.b - mx))) < 1e-9)
                assert.ok(Math.abs(g.sse - segCostRef(yy, g.a, g.b)) < 1e-9)
                assert.ok(Math.abs(g.sst - ys.reduce((u, v) => u + (v - my) ** 2, 0)) < 1e-8)
            }
            assert.ok(Math.abs(r.sse - r.segs.reduce((u, g) => u + g.sse, 0)) < 1e-12)
        }
    })

    it(`前綴和之精度(審計 F10): n = 100000 之對數價(步長 0.01), 段之殘差平方和之相對誤差: 段長 >= 14 者 < 1e-7, 段長 3~7 者 < 1e-3`, function() {
        //R10「置中加補償之前綴和; 區間和之誤差不隨序列全長放大」之翻譯(修前未置中: 段長 >= 14 者 2.4e-4, 3~7 者達 1 以上, 審計 §2.3 與本輪量測)
        this.timeout(60000)
        let n = 100000
        let s = Math.log(30000)
        let y = Array.from({ length: n }, () => {
            s += randn() * 0.01
            return s
        })
        let P = prefix(Float64Array.from(y))
        let wl = 0
        let ws = 0
        for (let t = 0; t < 400; t++) {
            let L = [3, 7, 14, 30, 60][t % 5]
            let a = t % 2 === 0 ? n - L - Math.floor(R() * 2000) : Math.floor(n / 2) - Math.floor(R() * 1000)
            let b = a + L - 1
            let ref = segCostRef(y, a, b)
            let e = Math.abs(fitRange(P, a, b).sse - ref) / ref
            if (L >= 14) {
                wl = Math.max(wl, e)
            }
            else {
                ws = Math.max(ws, e)
            }
        }
        assert.ok(wl < 1e-7, `段長 >= 14 之最大相對誤差 ${wl}`)
        assert.ok(ws < 1e-3, `段長 3~7 之最大相對誤差 ${ws}`)
    })

    it(`退化: 全同值得一段或多段而 sse 為 0; 完全折線之資料還原轉折點; n − 1 < minLen 時只有一段`, function() {
        let r = segmentKnots([5, 5, 5, 5, 5, 5], 2, { lambda: 1 })
        assert.deepStrictEqual(r.knots, [0, 5])
        assert.strictEqual(r.sse, 0)
        let y = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 6]
        let r2 = segmentKnots(y, 2, { lambda: 0.01 })
        assert.deepStrictEqual(r2.knots, [0, 4, 8, 11])
        assert.ok(r2.sse < 1e-12, `sse ${r2.sse}`)
        assert.deepStrictEqual(segmentKnots([1, 2, 3], 5).knots, [0, 2])
        //極端量級: 切法與尺度無關(y 以 2 之冪縮放後計算)
        let big = y.map((v) => v * 1e150 + 1e160)
        assert.deepStrictEqual(segmentKnots(big, 2, { lambda: 1e290 }).knots, [0, 4, 8, 11])
        //完全共線而量級極大(審查之例 [h, 2h, 3h], h = 2^996): 修前 SSE 為 NaN; 現 SSE 為 0、斜率為 h
        let h = Math.pow(2, 996)
        let rh = segmentKnots([h, 2 * h, 3 * h], 2, { lambda: 1 })
        assert.deepStrictEqual(rh.knots, [0, 2])
        assert.strictEqual(rh.sse, 0)
        assert.ok(Math.abs(rh.segs[0].slope - h) < 1e-12 * h)
        //完全共線而量級 1e300(隨機斜率): 殘差之數值雜訊換回原單位時不得溢位為 Infinity, 須為 0
        let yl = [1.2727432732935996e+300, 1.2447195743210615e+300, 1.2166958753485233e+300, 1.1886721763759852e+300, 1.1606484774034472e+300, 1.132624778430909e+300, 1.1046010794583709e+300, 1.0765773804858328e+300, 1.0485536815132946e+300]
        let rl = segmentKnots(yl, 8)
        assert.strictEqual(rl.sse, 0)
        //斜率與兩端之值為有限且正確(總平方和之真值逾 Number.MAX_VALUE, 換回原單位為 Infinity, 屬可表示範圍之外)
        assert.ok(Math.abs(rl.segs[0].slope - (yl[8] - yl[0]) / 8) < 1e-12 * Math.abs(yl[0]))
        assert.ok(Math.abs(rl.segs[0].ya - yl[0]) < 1e-12 * yl[0])
        //殘差之數值雜訊非 0 之共線例(縮放後之殘差約 1e-32): 不截為 0 時換回原單位為 Infinity(1e300 量級)或 8.9e-16(原尺度)
        let yn = [-8.484164974652231e+299, -1.2057681432925165e+300, -1.56311978911981e+300, -1.9204714349471035e+300]
        assert.strictEqual(segmentKnots(yn, 3).sse, 0)
        let y1 = [-1.823891382664442, -1.7007838655263186, -1.577676348388195, -1.4545688312500715, -1.331461314111948, -1.2083537969738245, -1.085246279835701, -0.9621387626975775, -0.839031245559454, -0.7159237284213305, -0.5928162112832069, -0.4697086941450834, -0.3466011770069599, -0.2234936598688364, -0.10038614273071289, 0.02272137440741062, 0.14582889154553413, 0.26893640868365765]
        assert.strictEqual(segmentKnots(y1, 17).sse, 0)
        //搜尋之目標與回報之 sse 一致(外審第 2 輪之例): 近共線之 [0, 1, 2.0000001, 3, 4], lambda 1e-16; 各段之殘差皆 <= 1e-14 × sst 而視為 0, 故一段(1 × lambda)優於兩段
        let rc = segmentKnots([0, 1, 2.0000001, 3, 4], 2, { lambda: 1e-16 })
        assert.deepStrictEqual(rc.knots, [0, 4])
        assert.strictEqual(rc.sse, 0)
        //lambda = 0 不一定段數最多(轉折點為兩段共有, 段數多不一定 SSE 較小; 審查之例)
        let r0 = segmentKnots([0, 3, 1, 4, 2, 5], 2)
        let one = segCostRef([0, 3, 1, 4, 2, 5], 0, 5)
        assert.deepStrictEqual(r0.knots, [0, 5])
        assert.ok(Math.abs(r0.sse - one) < 1e-12)
    })

    it(`segmentKnotsAvg 與尺度無關(審查之例): 折線乘以 1e-300 ~ 1e300 皆得同一切法 [0, 4, 8]`, function() {
        //R10「切法與 y 之尺度無關」之翻譯(修前 ×1e-150、1e-300 得一段, ×1e300 之 SSE 為 NaN)
        let base = [0, 1, 2, 3, 4, 3, 2, 1, 0]
        for (let f of [1, 1e-10, 1e-20, 1e-150, 1e-300, 1e150, 1e300]) {
            let r = segmentKnotsAvg(base.map((u) => u * f), 4, 2)
            assert.deepStrictEqual(r.knots, [0, 4, 8], `×${f}`)
            //lambda 為原單位(縮放後之值 × 尺度²): ×1e300 時其真值逾 Number.MAX_VALUE 而為 Infinity, 屬可表示範圍之外
            assert.ok(Number.isFinite(r.sse) && (Number.isFinite(r.lambda) || f >= 1e300), `×${f}: sse ${r.sse} lambda ${r.lambda}`)
        }
    })

    it(`segmentKnotsAvg: 段數接近目標 round((n − 1) ÷ avgLen); 回傳之 lambda 以 segmentKnots 重算得同一切法`, function() {
        for (let t = 0; t < 12; t++) {
            let n = 200 + Math.floor(R() * 200)
            let y = walk(n, 1)
            let avgLen = [10, 20, 40][t % 3]
            let minLen = Math.max(3, Math.round(avgLen / 3))
            let r = segmentKnotsAvg(y, avgLen, minLen)
            assert.strictEqual(r.target, Math.max(1, Math.round((n - 1) / avgLen)))
            let m = r.knots.length - 1
            assert.ok(Math.abs(m - r.target) <= Math.max(2, 0.15 * r.target), `m ${m} target ${r.target}`)
            let again = segmentKnots(y, minLen, { lambda: r.lambda })
            assert.deepStrictEqual(again.knots, r.knots)
        }
    })

    it(`輸入: 缺值之點不計入(位置保留)、數字字串; y 有效值不足 2 個、minLen、avgLen 無效拋錯; lambda 無效改用預設並於 debug 警告`, function() {
        let y = [0, 1, 2, 3, 4, 3, 2, 1, 0]
        assert.deepStrictEqual(segmentKnots(y.map(String), '2', { lambda: '0.1' }).knots, segmentKnots(y, 2, { lambda: 0.1 }).knots)
        let a = segmentKnots([0, 1, null, 3, 4, 3, 'x', 1, 0], 2, { lambda: 0.1 })
        let b = segmentKnots([0, 1, NaN, 3, 4, 3, NaN, 1, 0], 2, { lambda: 0.1 })
        assert.deepStrictEqual(a, b)
        assert.deepStrictEqual(a.knots, [0, 4, 8])
        assert.throws(() => segmentKnots([1], 1), { message: 'invalid y: must be an array of at least 2 elements' })
        assert.throws(() => segmentKnots([1, null, null], 1), { message: 'invalid y: must be an array with at least 2 valid numbers' })
        assert.throws(() => segmentKnots(y, 0), { message: 'invalid minLen: must be a positive integer' })
        assert.throws(() => segmentKnotsAvg(y, 0.5, 2), { message: 'invalid avgLen: must be a number of at least 1' })
        assert.throws(() => segmentKnotsAvg(y, 4, '2.5'), { message: 'invalid minLen: must be a positive integer' })
        let logs = []
        getOptReader.resetWarned() //同一行程內同鍵只警告一次(mocha --parallel 之 worker 跨檔重用)
        let c = segmentKnots(y, 2, { lambda: -1, debug: true, funLog: (m) => logs.push(m) })
        assert.deepStrictEqual(c, segmentKnots(y, 2))
        assert.ok(logs.length === 1 && /invalid opt\.lambda: must be a non-negative number, using default 0/.test(logs[0]), JSON.stringify(logs))
    })

})


describe(`segment 連續折線之擬合(regLinearSpline)`, function() {

    let R = mulberry32(8303)
    let randn = randnOf(R)

    //refSpline, 以帽形基底之設計矩陣交 ml-regression-multivariate-linear(無截距; SVD)求解: 外部套件為參考解
    let refSpline = (y, knots) => {
        let m = knots.length
        let X = []
        let Y = []
        for (let t = knots[0]; t <= knots[m - 1]; t++) {
            if (!Number.isFinite(y[t])) {
                continue
            }
            let row = new Array(m).fill(0)
            for (let s = 0; s + 1 < m; s++) {
                let a = knots[s]
                let b = knots[s + 1]
                if (t >= a && t <= b) {
                    let w = (t - a) / (b - a)
                    row[s] = 1 - w
                    row[s + 1] = w
                    break
                }
            }
            X.push(row)
            Y.push([y[t]])
        }
        let r = new MLR(X, Y, { intercept: false, statistics: false })
        return r.weights.map((w) => w[0])
    }

    it(`與外部套件之多元線性回歸(帽形基底之設計矩陣)一致: 60 案(含缺值之點、轉折點不從 0 起)`, function() {
        //R10「連成折線之殘差平方和最小; 每點只計一次」之翻譯
        let maxd = 0
        for (let t = 0; t < 60; t++) {
            let n = 20 + Math.floor(R() * 60)
            let s = 0
            let y = Array.from({ length: n }, () => {
                s += randn()
                return s
            })
            if (t % 2 === 1) {
                y[3] = NaN
                y[n - 4] = NaN
            }
            let knots = [t % 3 === 0 ? 2 : 0]
            while (knots[knots.length - 1] < n - 1 - 4) {
                knots.push(knots[knots.length - 1] + 3 + Math.floor(R() * 8))
            }
            if (knots[knots.length - 1] > n - 1) {
                knots[knots.length - 1] = n - 1
            }
            if (knots[knots.length - 1] < n - 1 && t % 3 !== 0) {
                knots.push(n - 1)
            }
            let a = regLinearSpline(y, knots)
            let b = refSpline(y, knots)
            for (let k = 0; k < knots.length; k++) {
                maxd = Math.max(maxd, Math.abs(a[k] - b[k]) / Math.max(1, Math.abs(b[k])))
            }
        }
        assert.ok(maxd < 1e-8, `maxdiff[${maxd}]`)
    })

    it(`完全折線之資料: 還原各轉折點之值; 加常數與乘常數之等變`, function() {
        let knots = [0, 4, 8, 11]
        let y = [0, 1, 2, 3, 4, 3, 2, 1, 0, 2, 4, 6]
        let v = regLinearSpline(y, knots)
        assert.ok(Math.abs(v[0]) < 1e-12 && Math.abs(v[1] - 4) < 1e-12 && Math.abs(v[2]) < 1e-12 && Math.abs(v[3] - 6) < 1e-12, JSON.stringify(v))
        let w = regLinearSpline(y.map((u) => 3 * u + 7), knots)
        v.forEach((u, k) => assert.ok(Math.abs(w[k] - (3 * u + 7)) < 1e-12))
    })

    it(`解不唯一(某轉折點之相鄰兩段皆無有效點)時回傳全為 NaN; 兩個轉折點時等同直線回歸`, function() {
        let y = [1, 2, NaN, NaN, NaN, NaN, NaN, 3, 4]
        assert.deepStrictEqual(regLinearSpline(y, [0, 2, 4, 6, 8]).every(Number.isNaN), true)
        //兩轉折點間只有 1 個有效點(秩不足): 主元為 0 或捨入所得之極小正數, 皆須為全 NaN(不得為 ±Infinity 或極大之錯值)
        for (let yy of [[NaN, 86.09344786964357, NaN, NaN], [NaN, -0.00020431174826808274, NaN, NaN], [NaN, NaN, 354.3070894666016, NaN], [NaN, 0.1, NaN, NaN, NaN, NaN, NaN]]) {
            let v = regLinearSpline(yy, [0, yy.length - 1])
            assert.ok(v.every(Number.isNaN), JSON.stringify(v.map(String)))
        }
        //有效點少於轉折點(秩不足)而捨入使主元為極小正數者: 以絕對門檻(主元 > 0)會得任意之有限值, 須為全 NaN
        let v1 = regLinearSpline([NaN, NaN, 57.5, NaN, NaN, 37.4, NaN, 55.4, NaN], [0, 3, 6, 8])
        assert.ok(v1.every(Number.isNaN), JSON.stringify(v1.map(String)))
        let v2 = regLinearSpline([95.5, NaN, -98.6, NaN, NaN, -9.4, NaN, NaN, 42.2], [0, 1, 3, 6, 8])
        assert.ok(v2.every(Number.isNaN), JSON.stringify(v2.map(String)))
        //外審第 2 輪之反例: 有效點 24、49, 轉折點 [0, 25, 50](秩 2 < 3); 修前之主元門檻因連續消去之誤差放大而放行, 得任意之有限值
        let y6 = new Array(51).fill(NaN)
        y6[24] = 1
        y6[49] = 2
        assert.ok(regLinearSpline(y6, [0, 25, 50]).every(Number.isNaN))
        //滿秩而須沿單點之段傳遞(結構判秩之正、反兩向): 與外部套件之參考解一致
        let yb = [NaN, NaN, 1, NaN, NaN, NaN, NaN, 2, NaN, NaN, 3]
        let yf = [1, NaN, 2, NaN, NaN, NaN, NaN, 3, NaN, NaN, NaN]
        for (let yy of [yb, yf]) {
            let got = regLinearSpline(yy, [0, 5, 10])
            let ref = refSpline(yy, [0, 5, 10])
            assert.ok(got.every((u, k) => Math.abs(u - ref[k]) < 1e-9), JSON.stringify({ got, ref }))
        }
        //合法而病態(審查之例): 兩有效點相鄰(500000、500001)而轉折點相距 1e6, 唯一解 [-499999, 500001](主元比約 4e-12, 高於門檻 1e-13; 修前回全 NaN);
        //設計矩陣之條件數約 1e6, QR 之精度約 條件數 × 機器精度(實測約 2.7e-11), 以相對誤差 1e-8 核對(正規方程式之條件數為其平方, 實測誤差約 2.4e-5, 不過)
        let y3 = new Array(1000001).fill(NaN)
        y3[500000] = 1
        y3[500001] = 2
        let v3 = regLinearSpline(y3, [0, 1000000])
        assert.ok(Math.abs(v3[0] - (-499999)) < 1e-8 * 499999 && Math.abs(v3[1] - 500001) < 1e-8 * 500001, JSON.stringify(v3))
        //外審第 2 輪之另一反例: 各段只有靠右端之 1 個有效點而末轉折點釘住(結構滿秩, 唯一解為全 1); 正規方程式之消去使主元連續縮小而修前回全 NaN
        let y7 = new Array(446).fill(NaN)
        for (let i of [88, 177, 266, 355, 444, 445]) {
            y7[i] = 1
        }
        let v7 = regLinearSpline(y7, [0, 89, 178, 267, 356, 445])
        assert.ok(v7.length === 6 && v7.every((u) => Math.abs(u - 1) < 1e-12), JSON.stringify(v7))
        //極大量級(審查之例): 常數 1.7e308 之右端加總修前溢位, 現縮放後得原值
        let v4 = regLinearSpline([1.7e308, 1.7e308, 1.7e308], [0, 2])
        assert.ok(v4.every((u) => Math.abs(u - 1.7e308) < 1e-12 * 1.7e308), JSON.stringify(v4))
        let v5 = regLinearSpline([0, 1e-310, 2e-310, 3e-310], [0, 3])
        assert.ok(Math.abs(v5[0]) < 1e-320 && Math.abs(v5[1] - 3e-310) < 1e-320, JSON.stringify(v5))
        //只在需要時縮放(外審第 3 輪: 一律縮至 [1, 2) 時, 與 1e308 並存之 1e-100 下溢為 0): 單位設計之精確解即輸入
        assert.deepStrictEqual(regLinearSpline([1e308, 1e-100], [0, 1]), [1e308, 1e-100])
        assert.deepStrictEqual(regLinearSpline([3, 1e-300], [0, 1]), [3, 1e-300])
        //外審第 4 輪: 縮放須留回代之餘裕. 16 點在直線 y = 3e305 × (t − 500) 上, 轉折點 [0, 1000] 之精確解 ±1.5e308(外插 100 倍; 修前回全 NaN)
        let y8 = new Array(1001).fill(NaN)
        for (let t = 492; t <= 507; t++) {
            y8[t] = (t - 500) * 3e305
        }
        let v8 = regLinearSpline(y8, [0, 1000])
        assert.ok(Math.abs(v8[0] + 1.5e308) < 1e-12 * 1.5e308 && Math.abs(v8[1] - 1.5e308) < 1e-12 * 1.5e308, JSON.stringify(v8))
        //同型而最大值較大(400 點、外插 100 倍; 修前縮小後仍回全 NaN)
        let y9 = new Array(40001).fill(NaN)
        for (let t = 19800; t <= 20199; t++) {
            y9[t] = (t - 20000) * 8e303
        }
        let v9 = regLinearSpline(y9, [0, 40000])
        assert.ok(Math.abs(v9[0] + 1.6e308) < 1e-12 * 1.6e308 && Math.abs(v9[1] - 1.6e308) < 1e-12 * 1.6e308, JSON.stringify(v9))
        //外審第 4 輪: 次正規數之值須於旋轉前放大(修前 2^-900 以上不放大, 相對誤差 41%): 釘住 2^-900 與 0, 單點 MIN 於 w = 0.01 定出 100 × MIN
        for (let a0 of [2 ** -900, 2 ** -901, 2 ** -1000]) {
            let y10 = new Array(102).fill(NaN)
            y10[0] = a0
            y10[1] = 0
            y10[2] = Number.MIN_VALUE
            let v10 = regLinearSpline(y10, [0, 1, 101])
            assert.ok(v10[0] === a0 && v10[1] === 0 && v10[2] === 100 * Number.MIN_VALUE, JSON.stringify(v10.map(String)))
        }
        let z = [1, 3, 2, 5, 4]
        let v = regLinearSpline(z, [0, 4])
        let mx = 2
        let my = 3
        let sl = (z.reduce((u, q, i) => u + (i - mx) * (q - my), 0)) / 10
        assert.ok(Math.abs(v[0] - (my - 2 * sl)) < 1e-12 && Math.abs(v[1] - (my + 2 * sl)) < 1e-12)
    })

    it(`輸入: knots 須為嚴格遞增之非負整數(至少 2 個、<= n − 1), 否則拋錯; 數字字串與缺值`, function() {
        let y = [0, 1, 2, 3, 4]
        assert.throws(() => regLinearSpline(y, [0]), { message: 'invalid knots: must be an array of at least 2 strictly increasing integers' })
        assert.throws(() => regLinearSpline(y, [0, 0, 4]), { message: 'invalid knots[1]: must be greater than the previous knot (strictly increasing)' })
        assert.throws(() => regLinearSpline(y, [0, 5]), { message: 'invalid knots[1]: must be an integer within [0, the length of y - 1]' })
        assert.throws(() => regLinearSpline(y, [0, 1.5, 4]), { message: 'invalid knots[1]: must be a non-negative integer' })
        assert.deepStrictEqual(regLinearSpline(y.map(String), ['0', '4']), regLinearSpline(y, [0, 4]))
        assert.deepStrictEqual(regLinearSpline([0, null, 2, '-', 4], [0, 4]), regLinearSpline([0, NaN, 2, NaN, 4], [0, 4]))
    })

})
