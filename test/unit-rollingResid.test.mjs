import assert from 'assert'
import * as ss from 'simple-statistics'
import * as ws from '../src/WStatistic.mjs'
import rollingResid from '../src/rollingResid.mjs'
import { mulberry32, randnOf, same } from './tools/refStat.mjs'
import { exactResid, exactResidDev } from './tools/exactResid.mjs'


//規則帳本 R19(滾動最小平方直線之殘差 rollingResid; 區塊分解之掃描與 rollingCorr 共用, R9)
//  參考解: test/tools/exactResid.mjs(BigInt 有理數, 視雙精度值為精確, 不經任何浮點運算), 另以和式與離差式兩式互證
//  容差: 殘差為差值, 其誤差隨相消之項之大小而非隨殘差本身, 故以「視窗之相消尺度」為單位: 尺度 = 視窗內 y 之離差與 斜率·x 之離差之最大絕對值;
//    殘差之絕對差 <= TOL × 尺度(TOL = 4e-15, 約 18 個 ulp; 實測最大 4.4e-16, 見規則帳本 R19 之採用判準)
describe(`rollingResid 滾動最小平方直線之殘差(R19)`, function() {

    let TOL = 4e-15
    let R = mulberry32(190205)
    let randn = randnOf(R)
    let E = Number.EPSILON
    let seq = (n, f) => Array.from({ length: n }, (_, i) => f(i))
    let near = (a, b, tol) => Math.abs(a - b) <= tol

    //meanOf, 平均(先除後加, 近 MAX 之值不溢位)
    let meanOf = (a) => a.reduce((u, v) => u + v / a.length, 0)

    //scaleOf, 視窗之相消尺度
    let scaleOf = (xs, ys, slope) => {
        let W = xs.length
        let mx = meanOf(xs)
        let my = meanOf(ys)
        let s = 0
        for (let k = 0; k < W; k++) {
            //半值相減再乘 2: ±1.7e308 之值相減不溢位
            s = Math.max(s, 2 * Math.abs(ys[k] / 2 - my / 2), 2 * Math.abs(slope * (xs[k] / 2 - mx / 2)))
        }
        return s || 1
    }

    //refOf, 定義: 視窗不足、含非有限值、x 於視窗內全同者 null; 其餘為精確值(殘差、斜率、截距)與尺度
    let refOf = (x, y, W, i) => {
        if (i < W - 1) {
            return null
        }
        let xs = x.slice(i - W + 1, i + 1)
        let ys = y.slice(i - W + 1, i + 1)
        if (!xs.every(Number.isFinite) || !ys.every(Number.isFinite) || new Set(xs).size === 1) {
            return null
        }
        let e = exactResid(xs, ys)
        return { ...e, scale: scaleOf(xs, ys, e.slope), mx: meanOf(xs), my: meanOf(ys) }
    }

    //check, 逐根對參考解(殘差、斜率、截距); 回傳 { fin, bad, maxd, maxs, maxa }
    let check = (x, y, W, idx) => {
        let a = rollingResid(y, x, { window: W, calcFit: true })
        let b = rollingResid(y, x, { window: W })
        assert.deepStrictEqual(b, a.resid, `W${W}: calcFit 不改變殘差`)
        assert.strictEqual(a.resid.length, x.length)
        let fin = 0
        let bad = []
        let maxd = 0
        let maxs = 0
        let maxa = 0
        for (let i of idx || x.keys()) {
            let e = refOf(x, y, W, i)
            if ((e === null) !== Number.isNaN(a.resid[i]) || Number.isNaN(a.slope[i]) !== Number.isNaN(a.resid[i]) || Number.isNaN(a.intercept[i]) !== Number.isNaN(a.resid[i])) {
                bad.push(`W${W} 根${i}: 實得 ${a.resid[i]}、${a.slope[i]}、${a.intercept[i]}, 參考 ${e === null ? 'NaN' : e.resid}`)
                continue
            }
            if (e !== null) {
                fin++
                maxd = Math.max(maxd, Math.abs(a.resid[i] - e.resid) / e.scale)
                //斜率之誤差以其對直線之影響度量(× x 之離差之最大絕對值, 與殘差同單位)
                let xs = x.slice(i - W + 1, i + 1)
                let ds = a.slope[i] - e.slope
                maxs = Math.max(maxs, ...xs.map((u) => 2 * Math.abs(ds * (u / 2 - e.mx / 2)) / e.scale))
                //截距: 相消之量, 容許 TOL × 尺度, 另加其大項(|ȳ|、|斜率·x̄|)之 8 個 ulp; maxa 為誤差對容許量之比(須 <= 1)
                maxa = Math.max(maxa, Math.abs(a.intercept[i] - e.intercept) / (TOL * e.scale + 8 * E * (Math.abs(e.my) + Math.abs(e.slope * e.mx))))
            }
        }
        return { fin, bad, maxd, maxs, maxa }
    }

    let cases = (name, x, y, Ws, idxOf) => {
        it(`${name}: 逐根與精確有理數之殘差、斜率、截距相符, NaN 樣式與定義一致(W = ${Ws.join('、')})`, function() {
            let fin = 0
            for (let W of Ws) {
                let r = check(x, y, W, idxOf ? idxOf(W) : null)
                assert.deepStrictEqual(r.bad, [])
                assert.ok(r.maxd <= TOL, `W${W} 殘差 maxd[${r.maxd}]`)
                assert.ok(r.maxs <= 8 * TOL, `W${W} 斜率 maxd[${r.maxs}]`)
                assert.ok(r.maxa <= 1, `W${W} 截距誤差對容許量之比[${r.maxa}]`)
                fin += r.fin
            }
            assert.ok(fin >= (idxOf ? 6 : 50), `前提: 有限視窗數[${fin}]`)
        })
    }

    //手算之小例與參考解自驗
    it(`手算之小例: 視窗 3 與 5(x 為 1..5, y 為 2、4、5、4、5)之殘差、斜率、截距`, function() {
        //R19「第 i 根 = y[i] − (a + b·x[i]), 直線為近 W 根之最小平方迴歸」之翻譯(手算: W = 3 之 i = 2: x̄ = 2, ȳ = 11/3, Sxy = 3, Sxx = 2, b = 3/2, 殘差 = 5 − 11/3 − 3/2 = −1/6;
        //  i = 3: b = 0, 殘差 = 4 − 13/3 = −1/3; i = 4: b = 0, 殘差 = 5 − 14/3 = 1/3; W = 5: x̄ = 3, ȳ = 4, Sxy = 6, Sxx = 10, b = 0.6, a = 2.2, 殘差 = 5 − 5.2 = −0.2)
        let y = [2, 4, 5, 4, 5]
        let x = [1, 2, 3, 4, 5]
        let a = rollingResid(y, x, { window: 3 })
        assert.strictEqual(a.length, 5)
        assert.ok(Number.isNaN(a[0]) && Number.isNaN(a[1]))
        assert.ok(near(a[2], -1 / 6, 1e-15) && near(a[3], -1 / 3, 1e-15) && near(a[4], 1 / 3, 1e-15), String(a))
        let f = rollingResid(y, x, { window: 5, calcFit: true })
        for (let k of ['resid', 'slope', 'intercept']) {
            assert.strictEqual(f[k].length, 5)
            assert.ok(f[k].slice(0, 4).every(Number.isNaN), k)
        }
        assert.ok(near(f.resid[4], -0.2, 1e-15) && near(f.slope[4], 0.6, 1e-15) && near(f.intercept[4], 2.2, 1e-15), JSON.stringify(f))
    })

    it(`手算之小例: x 不等距(0、1、3)、y 為 1、3、4 之殘差 −3/14 與斜率 13/14; y 與 x 相同或為 2x + 1 時殘差為 0`, function() {
        //x̄ = 4/3, ȳ = 8/3, Sxy = 13/3, Sxx = 14/3, b = 13/14, 殘差 = 4/3 − (13/14)(5/3) = −3/14
        let f = rollingResid([1, 3, 4], [0, 1, 3], { window: 3, calcFit: true })
        assert.ok(near(f.resid[2], -3 / 14, 1e-15) && near(f.slope[2], 13 / 14, 1e-15), JSON.stringify(f))
        let v = seq(60, () => randn())
        let r1 = rollingResid(v, v, { window: 10 })
        assert.ok(r1.slice(9).every((u) => u === 0), 'y = x 之殘差恰為 0')
        let r2 = rollingResid(v.map((u) => 2 * u + 1), v, { window: 10 })
        assert.ok(r2.slice(9).every((u) => Math.abs(u) <= 1e-14), `y = 2x + 1 之殘差 maxabs[${Math.max(...r2.slice(9).map(Math.abs))}]`)
        let r3 = rollingResid([1, 2, 3, 4, 5, 6], [2, 4, 6, 8, 10, 12], { window: 4 })
        assert.ok(r3.slice(3).every((u) => Math.abs(u) <= 1e-15), String(r3))
    })

    it(`參考解自驗: 和式與離差式一致, 已知例, x 全同為 null`, function() {
        for (let t = 0; t < 150; t++) {
            let W = 2 + Math.floor(R() * 12)
            let xs = seq(W, () => randn())
            let ys = xs.map((v) => 0.5 * v + randn())
            let a = exactResid(xs, ys)
            let b = exactResidDev(xs, ys)
            assert.ok(Math.abs(a.resid - b.resid) <= 1e-15 && Math.abs(a.slope - b.slope) <= 1e-15)
        }
        assert.deepStrictEqual(exactResid([1, 2, 3, 4, 5], [2, 4, 5, 4, 5]), { resid: -0.2, slope: 0.6, intercept: 2.2 })
        assert.strictEqual(exactResid([0, 1, 3], [1, 3, 4]).resid, -3 / 14)
        assert.strictEqual(exactResid([1, 2, 3], [-2, -4, -6]).slope, -2)
        assert.strictEqual(exactResid([5, 5, 5], [1, 2, 3]), null)
        assert.strictEqual(exactResid([1, 1, 1 + E], [1, 1, 1 + 2 * E]).slope, 2)
    })

    //與獨立之暴力寫法對拍(每窗直接解正規方程; 平均先行之兩段式, 只適用無大偏移之資料)
    it(`與暴力寫法(每窗解正規方程)對拍: 60 組隨機序列(正規、整數、含缺值、含全同段), 視窗 2 至整長, 差 <= 1e-12`, function() {
        let brute = (y, x, W) => {
            let out = new Array(x.length).fill(NaN)
            for (let i = W - 1; i < x.length; i++) {
                let xs = x.slice(i - W + 1, i + 1)
                let ys = y.slice(i - W + 1, i + 1)
                if (!xs.every(Number.isFinite) || !ys.every(Number.isFinite) || new Set(xs).size === 1) {
                    continue
                }
                let mx = xs.reduce((u, v) => u + v, 0) / W
                let my = ys.reduce((u, v) => u + v, 0) / W
                let sxx = 0
                let sxy = 0
                for (let k = 0; k < W; k++) {
                    sxx += (xs[k] - mx) ** 2
                    sxy += (xs[k] - mx) * (ys[k] - my)
                }
                let b = sxy / sxx
                out[i] = ys[W - 1] - (my + b * (xs[W - 1] - mx))
            }
            return out
        }
        let nWin = 0
        let maxd = 0
        for (let t = 0; t < 60; t++) {
            let n = 130
            let x = seq(n, () => (t % 3 === 1 ? Math.floor(R() * 5) : randn()))
            let y = x.map((u) => 0.4 * u + (t % 3 === 2 ? Math.floor(R() * 3) : randn()))
            if (t % 4 === 0) {
                x[40] = NaN
                y[90] = Infinity
            }
            if (t % 5 === 0) {
                for (let i = 60; i < 80; i++) {
                    x[i] = 3
                }
            }
            let W = [2, 3, 5, 13, 42, 100, 129, 130][t % 8]
            let a = rollingResid(y, x, { window: W })
            let e = brute(y, x, W)
            for (let i = 0; i < n; i++) {
                assert.strictEqual(Number.isNaN(a[i]), Number.isNaN(e[i]), `組${t} W${W} 根${i}: NaN 樣式`)
                if (!Number.isNaN(e[i])) {
                    nWin++
                    maxd = Math.max(maxd, Math.abs(a[i] - e[i]))
                }
            }
        }
        assert.ok(nWin > 1500, `前提: 有限視窗數[${nWin}]`)
        assert.ok(maxd <= 1e-12, `maxdiff[${maxd}]`)
    })

    let nA = 130
    cases('隨機序列(視窗 2 至整長, 區塊界之各種對齊)', seq(nA, () => randn()), seq(nA, () => randn()), [2, 3, 5, 13, 26, 65, 129, 130])
    let xa = seq(160, () => randn())
    cases('相關序列(y = 0.6x + 噪音)', xa, xa.map((u) => 0.6 * u + 0.3 * randn()), [2, 3, 5, 12, 42, 100])
    cases('離散多同值', seq(160, () => Math.floor(R() * 3)), seq(160, () => Math.floor(R() * 4)), [2, 3, 4, 12])
    cases('近定值(1 附近數 ulp)', seq(150, () => 1 + E * Math.floor(R() * 4)), seq(150, () => 1 + E * Math.floor(R() * 4)), [3, 5, 12, 40])
    cases('尖峰(1e12)進出視窗: 移出後不留下相消之誤差', seq(150, (i) => (i % 37 === 5 ? 1e12 : randn())), seq(150, () => randn()), [3, 12, 42])
    cases('y 之尖峰(1e10)進出視窗', seq(150, () => randn()), seq(150, (i) => (i % 29 === 3 ? 1e10 : randn())), [3, 12, 42])
    cases('尖峰恰為區塊首值與前一區塊末值', seq(168, (i) => (i % 42 === 0 || i % 42 === 41 ? 1e10 : randn())), seq(168, () => randn()), [42])
    cases('階梯位準(1 → 1e8 → 1)', seq(150, (i) => (i < 50 ? 1 : (i < 100 ? 1e8 : 1)) + 1e-3 * randn()), seq(150, (i) => (i < 70 ? 1 : 1e6) + 1e-3 * randn()), [3, 12, 42])
    let xl = seq(120, () => 1e3 + randn())
    cases('完全線性(前半正向、後半反向)', xl, xl.map((v, i) => (i < 60 ? 3 * v + 7 : -2 * v + 1)), [3, 12, 30])
    let w0 = 4.6
    cases('序號對隨機漫步(對數價之型)', seq(200, (i) => i), seq(200, () => (w0 += 0.01 * randn())), [7, 42, 100])

    //值域外之值與極端量級(走直算路徑)
    cases('值域外之值混雜(1e300、1e-300、次正規、2^±201)與值域內', seq(150, (i) => {
        let k = i % 23
        return k === 0 ? 1e300 : (k === 7 ? -1e-300 : (k === 11 ? 5e-324 : (k === 15 ? 2 ** 201 : (k === 19 ? 2 ** -201 : randn()))))
    }), seq(150, () => randn()), [3, 12, 42])
    cases('整段超出值域(2^300 與 2^-300)', seq(100, () => randn() * Math.pow(2, 300)), seq(100, () => randn() * Math.pow(2, -300)), [3, 12])
    cases('整段超出值域(x 為 2^-300、y 為 2^300)', seq(100, () => randn() * Math.pow(2, -300)), seq(100, () => randn() * Math.pow(2, 300)), [3, 12])
    cases('值域外之大偏移小變異(2^300 與 2^-300 位準上之 ulp 級變異)', seq(120, (i) => (i < 60 ? 2 ** 300 : 2 ** -300) * (1 + E * (i % 5))), seq(120, (i) => (i < 60 ? 2 ** 300 : 2 ** -300) * (1 + E * ((i * 3) % 7))), [3, 12, 30])
    cases('值域邊界兩側(2^±200 附近)', seq(120, (i) => (i % 17 === 0 ? 2 ** 201 : 2 ** 200 * (0.5 + 0.5 * R()))), seq(120, (i) => (i % 19 === 0 ? 2 ** -201 : 2 ** -200 * (1 + R()))), [3, 12, 30])
    cases('相減溢位(±1.7e308 之 x)不平移', seq(60, (i) => (i % 2 ? 1.7e308 : -1.7e308) * (0.5 + 0.5 * R())), seq(60, () => randn()), [3, 12])
    //只有一方超出值域(另一方在值域內)亦須走直算(快速路徑之乘積誤差項於 1e300 量級溢位)
    cases('只有 y 超出值域(1e300 量級; x 在值域內)', seq(120, () => randn()), seq(120, () => randn() * 1e300), [3, 12, 30])
    cases('只有 x 超出值域(1e300 量級; y 在值域內)', seq(120, () => randn() * 1e300), seq(120, () => randn()), [3, 12, 30])
    cases('只有 y 含一個超出值域之尖峰(1e300)', seq(120, () => randn()), seq(120, (i) => (i % 31 === 9 ? 1e300 : randn())), [3, 12, 30])

    //次正規數之量級: 殘差與斜率下溢為 0 者不得為 -0
    it(`次正規量級之輸入: 下溢為 0 之殘差與斜率為 +0(不得為 -0)`, function() {
        let y = [0, 5e-324, 5e-324, 5e-324, 0, 1e-323, 5e-324, 0]
        let x = [1, 2, 3, 4, 5, 6, 7, 8]
        let a = rollingResid(y, x, { window: 3, calcFit: true })
        for (let k of ['resid', 'slope', 'intercept']) {
            for (let i = 2; i < 8; i++) {
                assert.ok(!Object.is(a[k][i], -0), `${k}[${i}] 為 -0`)
            }
        }
        assert.ok(a.resid.slice(2).every((v) => Object.is(v, 0)), String(a.resid))
        //前提: 首個視窗之精確殘差(−8.3e-325)小於最小次正規數之一半, 其雙精度值為 -0(未正規化之輸出會是 -0)
        let e = exactResid(x.slice(0, 3), y.slice(0, 3))
        assert.ok(Object.is(e.resid, -0), `前提: 精確殘差 ${e.resid}`)
    })

    //大視窗: 抽樣視窗(含區塊界前後)對精確值
    describe(`大視窗(W 至 5000, n = 6000; 抽樣視窗)`, function() {
        let nn = 6000
        let idxOf = (W) => [W - 1, W, W + 1, 2 * W - 1, 2 * W, Math.floor(1.5 * W), nn - 1].filter((i) => i >= W - 1 && i < nn)
        let u = seq(nn, (i) => i)
        let w = 4.6
        let z = seq(nn, () => (w += 0.01 * randn()))
        let rw = 0
        let walk = seq(nn, () => (rw += randn()))
        cases('序號對漫步', u, z, [1000, 2500, 4096, 4097, 5000], idxOf)
        cases('漫步對序號', walk, u, [1000, 4096, 4097, 5000], idxOf)
        cases('偏移 2^40 之格點(x、y)', seq(nn, () => 2 ** 40 + Math.floor(R() * 4096) / 1024), seq(nn, () => 2 ** 40 + Math.floor(R() * 4096) / 1024), [2500, 4096, 4097, 5000], idxOf)
        cases('大離差混大量微小交錯', seq(nn, (i) => (i % 1000 === 7 ? 1e6 : 1e-3 * ((i % 2) ? 1 : -1))), seq(nn, () => randn()), [4096, 4097], idxOf)
    })

    //[類①] 大偏移而小變異: 偏移不改變殘差(精確可表之格點, 結果須與無偏移者一致), 且與精確值相符
    describe(`[類①] 大偏移而小變異`, function() {
        let n = 300
        let x0 = seq(n, () => Math.floor(R() * 4096) / 1024)
        let y0 = x0.map((u) => 0.5 * u + Math.floor(R() * 2048) / 1024)
        let Ws = [2, 3, 5, 13, 42, 100]

        for (let [name, ox, oy] of [['x、y 加 2^40(約 1.1e12)', 2 ** 40, 2 ** 40], ['x 加 2^40', 2 ** 40, 0], ['y 加 2^40', 0, 2 ** 40], ['x、y 加 1e12', 1e12, 1e12], ['x 加 2^30、y 加 -2^35', 2 ** 30, -(2 ** 35)]]) {
            cases(name, x0.map((u) => u + ox), y0.map((u) => u + oy), Ws)
            it(`${name}: 殘差與無偏移者一致(偏移不改變殘差, 格點恰可表示)`, function() {
                let x = x0.map((u) => u + ox)
                let y = y0.map((u) => u + oy)
                let nv = 0
                for (let W of Ws) {
                    let a = rollingResid(y, x, { window: W })
                    let b = rollingResid(y0, x0, { window: W })
                    for (let i = 0; i < n; i++) {
                        assert.strictEqual(Number.isNaN(a[i]), Number.isNaN(b[i]), `W${W} 根${i}`)
                        if (!Number.isNaN(a[i])) {
                            nv++
                            let sc = scaleOf(x0.slice(i - W + 1, i + 1), y0.slice(i - W + 1, i + 1), exactResid(x0.slice(i - W + 1, i + 1), y0.slice(i - W + 1, i + 1)).slope)
                            assert.ok(Math.abs(a[i] - b[i]) <= TOL * sc, `W${W} 根${i}: ${a[i]} vs ${b[i]}`)
                        }
                    }
                }
                assert.ok(nv > 1000, `前提: 有限視窗數[${nv}]`)
            })
        }

        //1e-12 量級之變動(1 + k·2^-40, 恰可表示): 與整數格點之結果差一個 2^-40 之縮放
        let kx = seq(n, () => Math.floor(R() * 4096))
        let ky = kx.map((k) => Math.floor(0.5 * k) + Math.floor(R() * 2048))
        let x = kx.map((k) => 1 + k * 2 ** -40)
        let y = ky.map((k) => 1 + k * 2 ** -40)
        cases('1e-12 量級之變動(1 + k·2^-40)', x, y, Ws)
        it(`1e-12 量級之變動(1 + k·2^-40): 殘差 = 2^-40 × 整數格點之殘差`, function() {
            let nv = 0
            for (let W of Ws) {
                let a = rollingResid(y, x, { window: W })
                let b = rollingResid(ky, kx, { window: W })
                for (let i = 0; i < n; i++) {
                    assert.strictEqual(Number.isNaN(a[i]), Number.isNaN(b[i]), `W${W} 根${i}`)
                    if (!Number.isNaN(a[i])) {
                        nv++
                        let xs = kx.slice(i - W + 1, i + 1)
                        let ys = ky.slice(i - W + 1, i + 1)
                        let sc = scaleOf(xs, ys, exactResid(xs, ys).slope)
                        assert.ok(Math.abs(a[i] - b[i] * 2 ** -40) <= TOL * sc * 2 ** -40, `W${W} 根${i}: ${a[i]} vs ${b[i] * 2 ** -40}`)
                    }
                }
            }
            assert.ok(nv > 1000, `前提: 有限視窗數[${nv}]`)
        })

        it(`前提: 外部之單窗迴歸(simple-statistics linearRegression, 平均先行之兩段式)於同一偏移之誤差遠大於本函數(規則帳本 R12 自寫之理由之一)`, function() {
            let W = 42
            let x = x0.map((u) => u + 2 ** 40)
            let y = y0.map((u) => u + 2 ** 40)
            let worst = 0
            let worstMine = 0
            let mine = rollingResid(y, x, { window: W })
            for (let i = W - 1; i < n; i++) {
                let xs = x.slice(i - W + 1, i + 1)
                let ys = y.slice(i - W + 1, i + 1)
                let e = exactResid(xs, ys)
                let r = ss.linearRegression(xs.map((u, k) => [u, ys[k]]))
                worst = Math.max(worst, Math.abs(y[i] - (r.b + r.m * x[i]) - e.resid))
                worstMine = Math.max(worstMine, Math.abs(mine[i] - e.resid))
            }
            assert.ok(worst > 1e-6, `前提: 外部誤差[${worst}]`)
            assert.ok(worstMine <= 1e-14, `本函數誤差[${worstMine}]`)
        })

        it(`移出視窗之離群值不留下相消之誤差: 與「該值改為他值」之序列於不含該值之視窗逐位相同(只做加入)`, function() {
            let x = seq(200, () => randn())
            let y = seq(200, () => randn())
            let x2 = x.slice()
            let y2 = y.slice()
            x2[73] = 1e12
            y2[73] = -1e12
            for (let W of [3, 12, 42]) {
                let a = rollingResid(y2, x2, { window: W })
                let b = rollingResid(y, x, { window: W })
                for (let i = 0; i < 200; i++) {
                    if (i < 73 || i >= 73 + W) {
                        assert.ok(same(a[i], b[i]), `W${W} 根${i}`)
                    }
                }
                assert.ok(a.slice(73 + W).some(Number.isFinite), `前提 W${W}`)
            }
        })

        //W·d − Σd 之相消: 區塊首值(原點, 必在視窗內)為遠離之離群值時, 當根之離差遠小於 W·d; 差值可精確表示時乘積之誤差與和之低位須取回
        it(`區塊首值為遠離之離群值(2^40)而其餘為 1/1024 之格點(差值可精確表示): 以當根之尺度(|y − ȳ| + |斜率|·|x − x̄|)衡量, 誤差 <= TOL(視窗 1000、3000 非 2 之冪; 4096 為 2 之冪)`, function() {
            let M = 2 ** 40
            let nv = 0
            for (let W of [1000, 3000, 4096]) {
                let n = 2 * W
                let x = seq(n, (i) => (i % W === 0 ? M : Math.floor(R() * 4096) / 1024))
                let y = seq(n, (i) => (i % W === 0 ? M / 2 : 0.5 * (Math.floor(R() * 4096) / 1024) + Math.floor(R() * 2048) / 1024))
                let a = rollingResid(y, x, { window: W })
                for (let i = W - 1; i < n; i++) {
                    if (![3, Math.floor(W / 2), W - 1].includes(i % W)) {
                        continue
                    }
                    let xs = x.slice(i - W + 1, i + 1)
                    let ys = y.slice(i - W + 1, i + 1)
                    let e = exactResid(xs, ys)
                    let sc = Math.abs(ys[W - 1] - meanOf(ys)) + Math.abs(e.slope) * Math.abs(xs[W - 1] - meanOf(xs))
                    assert.ok(Math.abs(a[i] - e.resid) <= TOL * sc, `W${W} 根${i}: ${a[i]} vs ${e.resid}(當根尺度 ${sc})`)
                    nv++
                }
            }
            assert.ok(nv >= 9, `前提: 比對數[${nv}]`)
        })

        it(`2 之冪縮放不變(逐位): x、y 各乘 2^k 後, 殘差乘 2^(y 之 k), NaN 樣式相同(含超出快速路徑值域之縮放)`, function() {
            let x = seq(300, () => randn())
            let y = x.map((v) => 0.3 * v + randn())
            let nv = 0
            for (let W of [2, 3, 13, 42, 100]) {
                let a = rollingResid(y, x, { window: W })
                for (let [kx, ky] of [[-40, 7], [30, -25], [100, 100], [-100, 60], [250, -250], [-290, 290]]) {
                    let b = rollingResid(y.map((v) => v * 2 ** ky), x.map((v) => v * 2 ** kx), { window: W })
                    for (let i = 0; i < a.length; i++) {
                        if (Number.isNaN(a[i])) {
                            assert.ok(Number.isNaN(b[i]), `W${W} ${kx}/${ky} 根${i}`)
                        }
                        else {
                            nv++
                            //快速路徑與直算路徑之捨入不同(量級超出值域者走直算): 逐位相同限同一路徑, 否則於尺度之 TOL 內
                            assert.ok(Math.abs(a[i] * 2 ** ky - b[i]) <= 4 * TOL * Math.abs(2 ** ky) * 4, `W${W} ${kx}/${ky} 根${i}: ${a[i] * 2 ** ky} vs ${b[i]}`)
                        }
                    }
                }
            }
            assert.ok(nv > 3000, `前提: 比對數[${nv}]`)
            //同一路徑(皆在值域內)者逐位相同
            let a = rollingResid(y, x, { window: 13 })
            let b = rollingResid(y.map((v) => v * 2 ** 7), x.map((v) => v * 2 ** -40), { window: 13 })
            assert.ok(a.every((v, i) => same(v * 2 ** 7, b[i])), '值域內之縮放逐位相同')
        })
    })

    //[類②] 退化之輸入
    describe(`[類②] 退化之輸入`, function() {

        it(`x 於視窗內全同 ⇒ 無值(NaN): 全同段之視窗為 NaN、含兩個相異值之視窗有值; 全同之判定只認全同(非二進位分數 0.1 亦然)`, function() {
            let x = seq(120, (i) => (i >= 30 && i < 80 ? 0.1 : randn()))
            let y = seq(120, () => randn())
            for (let W of [2, 3, 10, 30]) {
                let a = rollingResid(y, x, { window: W })
                for (let i = 0; i < 120; i++) {
                    let allSame = i >= W - 1 && new Set(x.slice(i - W + 1, i + 1)).size === 1
                    assert.strictEqual(Number.isNaN(a[i]), i < W - 1 || allSame, `W${W} 根${i}`)
                }
            }
            //前提: 平均先行之兩段式對全同之 0.1(30 筆)得非 0 之離差平方和(以此判零會把全同誤判為有變異)
            let m = Array(30).fill(0.1).reduce((u, v) => u + v, 0) / 30
            assert.ok(m !== 0.1, '前提: 30 個 0.1 之平均不等於 0.1')
            for (let v of [0.1, 0.2, 0.3, 1 / 3, 1e300, 5e-324, 2 ** 300, -7.7e-5, 1e12 + 0.3]) {
                for (let W of [2, 5, 30, 100]) {
                    let a = rollingResid(seq(150, () => randn()), seq(150, () => v), { window: W })
                    assert.ok(a.every(Number.isNaN), `全同 ${v} W${W}`)
                }
            }
        })

        it(`y 於視窗內全同 ⇒ 殘差恰為 0、斜率恰為 0、截距為該值; x、y 皆全同 ⇒ NaN; 全同之段落外之視窗不受影響`, function() {
            for (let v of [0.1, 7, -3.3, 1e300, 5e-324, 2 ** -300, 1e12 + 0.3]) {
                let x = seq(100, () => randn())
                let y = seq(100, () => v)
                for (let W of [2, 3, 13, 42]) {
                    let a = rollingResid(y, x, { window: W, calcFit: true })
                    for (let i = W - 1; i < 100; i++) {
                        assert.ok(Object.is(a.resid[i], 0), `y = ${v} W${W} 根${i}: 殘差 ${a.resid[i]}`)
                        assert.ok(Object.is(a.slope[i], 0), `y = ${v} W${W} 根${i}: 斜率 ${a.slope[i]}`)
                        assert.ok(near(a.intercept[i], v, Math.abs(v) * 4 * E), `y = ${v} W${W} 根${i}: 截距 ${a.intercept[i]}`)
                    }
                }
                assert.ok(rollingResid(y, seq(100, () => v), { window: 5 }).every(Number.isNaN))
            }
            //y 之全同段(3 個值全同)之視窗為 0, 其餘視窗與精確值一致
            let x = seq(100, () => randn())
            let y = seq(100, (i) => (i >= 40 && i < 60 ? 5 : randn()))
            let r = check(x, y, 10)
            assert.deepStrictEqual(r.bad, [])
            assert.ok(r.maxd <= TOL)
            let a = rollingResid(y, x, { window: 10 })
            assert.ok(a.slice(49, 60).every((v) => Object.is(v, 0)))
        })

        it(`空陣列、單根、視窗不足: 回空陣列或全 NaN(calcFit 時三者皆同); 不改動輸入; 回傳一般陣列`, function() {
            assert.deepStrictEqual(rollingResid([], [], { window: 3 }), [])
            assert.deepStrictEqual(rollingResid([], [], { window: 3, calcFit: true }), { resid: [], slope: [], intercept: [] })
            assert.deepStrictEqual(rollingResid([1], [2], { window: 2 }), [NaN])
            assert.deepStrictEqual(rollingResid([1, 2], [2, 3]), [NaN, NaN])
            let y = [3, 1, 4, 1, 5, 9, 2, 6]
            let x = [2, 7, 1, 8, 2, 8, 1, 8]
            let y0 = y.slice()
            let x0 = x.slice()
            let a = rollingResid(y, x, { window: 4, calcFit: true })
            assert.deepStrictEqual(y, y0)
            assert.deepStrictEqual(x, x0)
            for (let k of ['resid', 'slope', 'intercept']) {
                assert.ok(Array.isArray(a[k]) && a[k].length === 8, k)
            }
            assert.deepStrictEqual(Object.keys(a), ['resid', 'slope', 'intercept'])
            assert.ok(Array.isArray(rollingResid(y, x, { window: 4 })))
            //型別陣列為有效輸入
            assert.deepStrictEqual(rollingResid(Float64Array.from(y), Float64Array.from(x), { window: 4 }), rollingResid(y, x, { window: 4 }))
        })

        it(`完全線性之殘差為機器精度量級, 斜率與截距還原真值; 兩個相異之 x 值(二元 x)與精確值相符`, function() {
            let x = seq(120, () => 1e3 + randn())
            let y = x.map((v) => 3 * v + 7)
            let f = rollingResid(y, x, { window: 30, calcFit: true })
            for (let i = 29; i < 120; i++) {
                assert.ok(Math.abs(f.resid[i]) <= 1e-12, `根${i}: ${f.resid[i]}`)
                assert.ok(near(f.slope[i], 3, 1e-12) && near(f.intercept[i], 7, 1e-8), `根${i}: ${f.slope[i]}, ${f.intercept[i]}`)
            }
            let xb = seq(100, () => (R() < 0.5 ? 2 : 5))
            let yb = seq(100, () => randn())
            for (let W of [3, 12, 40]) {
                let r = check(xb, yb, W)
                assert.deepStrictEqual(r.bad, [])
                assert.ok(r.maxd <= TOL && r.fin > 50, `W${W}`)
            }
        })

        it(`視窗 2: 直線通過兩點, 殘差恆為 0(不留捨入); 斜率 Δy ÷ Δx、截距通過兩點; 兩點 x 相同者 NaN`, function() {
            let f = rollingResid([1, 3, 2, 8], [0, 1, 3, 3], { window: 2, calcFit: true })
            assert.deepStrictEqual(f.resid, [NaN, 0, 0, NaN])
            assert.deepStrictEqual(f.slope, [NaN, 2, -0.5, NaN])
            assert.deepStrictEqual(f.intercept, [NaN, 1, 3.5, NaN])
            //非二進位分數之兩點: 殘差仍恰為 0
            let x = seq(200, () => randn())
            let y = seq(200, () => randn())
            let a = rollingResid(y, x, { window: 2 })
            assert.ok(a.slice(1).every((v) => Object.is(v, 0)))
            //量級極端之兩點(走直算路徑)
            assert.deepStrictEqual(rollingResid([1e300, -1e300, 3e-300], [2e-300, 5e-300, 1e300], { window: 2 }), [NaN, 0, 0])
            //量級超出快速路徑之值域之隨機兩點(直算路徑亦不留捨入)
            let b = rollingResid(y.map((v) => v * 2 ** -300), x.map((v) => v * 2 ** 300), { window: 2 })
            assert.ok(b.slice(1).every((v) => Object.is(v, 0)))
        })

        it(`量級超出可表示範圍之斜率(x 次正規而 y 近 2^996): 三個回傳陣列之 NaN 位置相同, 斜率溢位為 ±Infinity, 恰為 0 之斜率與有限之截距不得成為 NaN`, function() {
            //R19「true 回 { resid, slope, intercept }(三個一般陣列, 等長, NaN 之位置相同)」: 斜率溢位或恰為 0 時, 截距之 Inf × 0 與斜率之 0 × Inf 皆為 NaN 而 resid 有值, 違反本句
            let t = 2 ** -1060
            let u = 2 ** 996
            let rows = [
                //y 兩端相同而中間為 0: 斜率恰 0(直算路徑之縮放因子之比超出雙精度範圍), 截距為 y 之平均
                { name: '斜率恰為 0', y: [u, 0, u], x: [0, t, 2 * t], slope: 0, intercept: 2 * u / 3 },
                //x、y 皆對稱於 0: 斜率真值 2^2056 溢位, 截距真值恰 0
                { name: '斜率溢位而 x 平均為 0', y: [-u, 0, u], x: [-t, 0, t], slope: Infinity, intercept: 0 },
                //過原點之直線: 斜率溢位, 截距真值恰 0(x 平均非 0)
                { name: '斜率溢位、過原點', y: [u, 2 * u, 3 * u], x: [t, 2 * t, 3 * t], slope: Infinity, intercept: 0 },
                //負斜率之溢位, 截距真值 2^998(有限)
                { name: '負斜率溢位而截距有限', y: [3 * u, 2 * u, u], x: [t, 2 * t, 3 * t], slope: -Infinity, intercept: 4 * u },
            ]
            for (let row of rows) {
                let f = rollingResid(row.y, row.x, { window: 3, calcFit: true })
                for (let k of ['resid', 'slope', 'intercept']) {
                    assert.ok(Number.isNaN(f[k][0]) && Number.isNaN(f[k][1]) && !Number.isNaN(f[k][2]), `${row.name} ${k}: ${f[k]}`)
                }
                assert.ok(Object.is(f.slope[2], row.slope), `${row.name} slope: ${f.slope[2]}`)
                assert.ok(Math.abs(f.intercept[2] - row.intercept) <= 1e-15 * Math.abs(row.intercept) && (row.intercept !== 0 || Object.is(f.intercept[2], 0)), `${row.name} intercept: ${f.intercept[2]}`)
                //參考解(BigInt 有理數)相符
                let e = exactResid(row.x, row.y)
                assert.ok(Object.is(e.slope, row.slope) && Math.abs(f.resid[2] - e.resid) <= 1e-15 * Math.abs(e.resid), `${row.name} 參考解: slope ${e.slope}, resid ${e.resid} vs ${f.resid[2]}`)
            }
            //斜率下溢為 0(真值 5e-601)而截距有限: 截距 = ȳ − 斜率·x̄ = 2e-300 − 1e-300; 以下溢後之斜率相乘得 2e-300(差一倍)
            let y = [1e-300, 3e-300, 2e-300]
            let x = [1e300, 2e300, 3e300]
            let f = rollingResid(y, x, { window: 3, calcFit: true })
            let e = exactResid(x, y)
            assert.strictEqual(f.slope[2], 0)
            assert.strictEqual(e.slope, 0)
            assert.ok(Math.abs(f.intercept[2] - e.intercept) <= 4e-15 * 2e-300, `截距: ${f.intercept[2]} vs ${e.intercept}`)
        })

    })

    //[類③] 參數之極端
    describe(`[類③] 參數之極端`, function() {

        let x = seq(300, () => randn())
        let y = x.map((u) => 0.5 * u + randn())
        let MSG = 'invalid opt.window: must be an integer of at least 2'

        it(`視窗等於序列長度: 只有最後一根有值, 且與精確值相符; 視窗大於序列長度或為極大之安全整數: 全為 NaN(不配置視窗大小之記憶體)`, function() {
            for (let n of [2, 3, 50, 300]) {
                let a = rollingResid(y.slice(0, n), x.slice(0, n), { window: n })
                assert.ok(a.slice(0, n - 1).every(Number.isNaN))
                let e = exactResid(x.slice(0, n), y.slice(0, n))
                assert.ok(Math.abs(a[n - 1] - e.resid) <= TOL * scaleOf(x.slice(0, n), y.slice(0, n), e.slope), `n${n}`)
                assert.ok(rollingResid(y.slice(0, n), x.slice(0, n), { window: n + 1 }).every(Number.isNaN))
            }
            for (let W of [301, 5000, Number.MAX_SAFE_INTEGER, String(Number.MAX_SAFE_INTEGER), '1000000000']) {
                assert.deepStrictEqual(rollingResid(y, x, { window: W }), seq(300, () => NaN))
            }
            assert.deepStrictEqual(rollingResid(y, x, { window: 300, calcFit: true }).slope.slice(0, 299), seq(299, () => NaN))
        })

        it(`視窗給了而無效(非整數、小於 2、非數值、非數字字串、非安全整數、物件、陣列、包裝物件、讀取拋錯)即拋固定訊息, 不退回預設, 訊息不含傳入之值`, function() {
            let bads = [-1, 0, 1, 2.5, '2.5', '1', '0', 'abc', '', '  ', '0x10', '1,000', NaN, Infinity, -Infinity, 'Infinity', 1e300, 2 ** 53, '9007199254740993',
                true, false, [5], {}, Object(5), () => 5, 5n, Symbol('SECRET-873')]
            for (let v of bads) {
                assert.throws(() => rollingResid(y, x, { window: v }), (e) => e.message === MSG, `window ${String(v)}`)
            }
            let o = {}
            Object.defineProperty(o, 'window', {
                enumerable: true,
                get() {
                    throw new Error('SECRET-GETTER')
                },
            })
            assert.throws(() => rollingResid(y, x, o), (e) => e.message === MSG)
            assert.throws(() => rollingResid(y, x, { window: 'SECRET-873' }), (e) => e.message === MSG && !e.message.includes('SECRET'))
        })

        it(`視窗 2 為最小有效值; 數字字串、前後空白與數值同結果; undefined、null 為未給(預設 180, 與不帶該鍵同)`, function() {
            let a2 = rollingResid(y, x, { window: 2 })
            assert.ok(Number.isNaN(a2[0]) && a2.slice(1).every((v) => v === 0))
            for (let k of [2, 7, 42]) {
                let r = rollingResid(y, x, { window: k })
                assert.deepStrictEqual(rollingResid(y, x, { window: String(k) }), r)
                assert.deepStrictEqual(rollingResid(y, x, { window: ` ${k} ` }), r)
            }
            let none = rollingResid(y, x)
            assert.deepStrictEqual(rollingResid(y, x, {}), none)
            assert.deepStrictEqual(rollingResid(y, x, { window: undefined }), none)
            assert.deepStrictEqual(rollingResid(y, x, { window: null }), none)
            assert.deepStrictEqual(rollingResid(y, x, { window: 180 }), none)
            assert.ok(none.slice(0, 179).every(Number.isNaN) && Number.isFinite(none[179]))
            assert.notDeepStrictEqual(rollingResid(y, x, { window: 181 }), none, '前提: 預設值之鄰值結果不同')
        })

        it(`calcFit 給了而非布林(含 0、1、'true'、'y'、物件)即拋固定訊息; undefined、null 為未給(回陣列); true 回物件; false 回陣列`, function() {
            for (let v of [0, 1, 'true', 'false', 'y', 'n', '', [], {}, () => true, Object(true), 5n]) {
                assert.throws(() => rollingResid(y, x, { window: 5, calcFit: v }), (e) => e.message === 'invalid opt.calcFit: must be a boolean', String(v))
            }
            assert.ok(Array.isArray(rollingResid(y, x, { window: 5, calcFit: undefined })))
            assert.ok(Array.isArray(rollingResid(y, x, { window: 5, calcFit: null })))
            assert.ok(Array.isArray(rollingResid(y, x, { window: 5, calcFit: false })))
            let f = rollingResid(y, x, { window: 5, calcFit: true })
            assert.ok(!Array.isArray(f) && Array.isArray(f.resid))
            assert.deepStrictEqual(f.resid, rollingResid(y, x, { window: 5 }))
            //直線 y = intercept + slope·x 與殘差一致: resid = y − (intercept + slope·x)
            for (let i = 4; i < 300; i++) {
                assert.ok(Math.abs(y[i] - (f.intercept[i] + f.slope[i] * x[i]) - f.resid[i]) <= 1e-12, `根${i}`)
            }
        })

        it(`opt 給了而非一般物件拋 'invalid opt: must be a readable object'; null 與 {} 同; 輸入陣列之檢查: 非陣列、長度不等、不可讀、元素讀取拋錯`, function() {
            for (let bad of ['x', 5, [1], () => 1, new Map()]) {
                assert.throws(() => rollingResid(y, x, bad), { message: 'invalid opt: must be a readable object' })
            }
            assert.deepStrictEqual(rollingResid(y, x, null), rollingResid(y, x, {}))
            for (let bad of [null, undefined, 'abc', 5, {}, new Set([1])]) {
                assert.throws(() => rollingResid(bad, x, { window: 3 }), { message: 'invalid y: must be an array' })
                assert.throws(() => rollingResid(y, bad, { window: 3 }), { message: 'invalid x: must be an array' })
            }
            assert.throws(() => rollingResid([1, 2, 3], [1, 2], { window: 2 }), { message: 'invalid x: must be an array with the same length as y' })
            let rv = () => {
                let p = Proxy.revocable([1, 2, 3], {})
                p.revoke()
                return p.proxy
            }
            assert.throws(() => rollingResid(rv(), [1, 2, 3]), { message: 'invalid y: must be a readable array' })
            assert.throws(() => rollingResid([1, 2, 3], rv()), { message: 'invalid x: must be a readable array' })
            let tr = [1, 2, 3]
            Object.defineProperty(tr, 1, {
                get() {
                    throw new Error('SECRET-ELEM')
                },
            })
            assert.throws(() => rollingResid([1, 2, 3], tr, { window: 2 }), (e) => e.message === 'invalid x[1]: must be a readable value')
        })

    })

    //[類④] 非有效值
    describe(`[類④] 非有效值(NaN、±Infinity 等)`, function() {

        let n = 200
        let x = seq(n, () => randn())
        let y = x.map((u) => 0.4 * u + randn())
        let finite = 0.123456

        //NaN 樣式: 視窗含非有效值之根為 NaN; 其餘之根與「該值改為有限值」者逐位相同(不影響窗外之根)
        for (let [label, bad] of [['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity], ['null', null], ['undefined', undefined], [`'-'`, '-'], [`'NP'`, 'NP'], [`''`, ''],
            ['true', true], ['{}', {}], ['[]', []], [`'Infinity'`, 'Infinity'], [`'0x10'`, '0x10'], [`'abc'`, 'abc'], ['BigInt', 5n], ['包裝物件', Object(5)]]) {
            it(`非有效值 ${label}(x 與 y 之各個位置、含區塊界): 含它之視窗為 NaN, 其餘逐位同「改為有限值」者`, function() {
                for (let W of [2, 3, 12, 42]) {
                    for (let p of [0, W - 1, W, 2 * W - 1, 2 * W, 77, n - 1]) {
                        for (let which of ['x', 'y']) {
                            let xb = x.slice()
                            let yb = y.slice()
                            let xf = x.slice()
                            let yf = y.slice()
                            if (which === 'x') {
                                xb[p] = bad
                                xf[p] = finite
                            }
                            else {
                                yb[p] = bad
                                yf[p] = finite
                            }
                            let a = rollingResid(yb, xb, { window: W, calcFit: true })
                            let f = rollingResid(yf, xf, { window: W, calcFit: true })
                            for (let k of ['resid', 'slope', 'intercept']) {
                                for (let i = 0; i < n; i++) {
                                    if (i >= p && i < p + W) {
                                        assert.ok(Number.isNaN(a[k][i]), `${which}[${p}] W${W} ${k} 根${i}: 含非有效值應為 NaN`)
                                    }
                                    else {
                                        assert.ok(same(a[k][i], f[k][i]), `${which}[${p}] W${W} ${k} 根${i}`)
                                    }
                                }
                            }
                        }
                    }
                }
            })
        }

        it(`多處非有效值(兩側皆有)與全為非有效值: NaN 樣式以定義為準; 全為非有效值全為 NaN`, function() {
            let xb = x.slice()
            let yb = y.slice()
            for (let i of [10, 50, 51, 120]) {
                xb[i] = NaN
            }
            for (let i of [30, 119, 150]) {
                yb[i] = Infinity
            }
            for (let W of [3, 12, 42]) {
                let r = check(xb, yb, W)
                assert.deepStrictEqual(r.bad, [])
                assert.ok(r.maxd <= TOL && r.fin > 30, `W${W}`)
            }
            assert.ok(rollingResid(seq(60, () => NaN), x.slice(0, 60), { window: 5 }).every(Number.isNaN))
            assert.ok(rollingResid(y.slice(0, 60), seq(60, () => null), { window: 5, calcFit: true }).intercept.every(Number.isNaN))
        })

        it(`數字字串(含前後空白、科學記號)為有效數字, 與數值同結果; 標記字串為缺值`, function() {
            let ys = y.slice(0, 80)
            let xs = x.slice(0, 80)
            let a = rollingResid(ys, xs, { window: 12 })
            let b = rollingResid(ys.map((v) => ` ${v} `), xs.map((v) => String(v)), { window: 12 })
            assert.deepStrictEqual(b, a)
            assert.deepStrictEqual(rollingResid(['1e0', '+3', ' 2.5 ', '4'], [0, 1, '2', '3e0'], { window: 3 }), rollingResid([1, 3, 2.5, 4], [0, 1, 2, 3], { window: 3 }))
        })

    })

    //只用當根及其以前之資料
    it(`只用當根及以前之資料(逐位): 改動第 K 根以後(逐根不同之改動, 含值域外、缺值、全同), K 以前之輸出不變, 其後至少一處改變; 各 K 跨越區塊界之各種位置`, function() {
        let n = 400
        let x = seq(n, () => randn())
        let y = x.map((u) => 0.5 * u + randn())
        for (let W of [2, 5, 42]) {
            let a = rollingResid(y, x, { window: W, calcFit: true })
            for (let K of [W - 2, W - 1, W, 2 * W - 1, 2 * W, 150, 299]) {
                if (K < 0) {
                    continue
                }
                for (let mode of ['scale', 'wild', 'bad', 'flat']) {
                    let px = x.map((v, i) => (i > K ? (mode === 'scale' ? v * (1 + 0.01 * i) + 0.3 * Math.sin(i) : (mode === 'wild' ? (i % 3 === 0 ? 1e300 : v * 1e-300) : (mode === 'bad' ? (i % 4 === 0 ? NaN : v) : 7))) : v))
                    let py = y.map((v, i) => (i > K ? (mode === 'scale' ? v * (1 + 0.02 * i) - 0.1 * Math.cos(i) : (mode === 'wild' ? (i % 5 === 0 ? -1e300 : v) : v)) : v))
                    let b = rollingResid(py, px, { window: W, calcFit: true })
                    for (let k of ['resid', 'slope', 'intercept']) {
                        for (let i = 0; i <= K; i++) {
                            assert.ok(same(a[k][i], b[k][i]), `W${W} K${K} ${mode} ${k} 根${i}`)
                        }
                    }
                    //前提: 改動確有影響(視窗 2 之殘差恆為 0, 以斜率、截距為準)
                    assert.ok(['resid', 'slope', 'intercept'].some((k) => a[k].some((v, i) => i > K && !same(v, b[k][i]))), `前提 W${W} K${K} ${mode}`)
                }
            }
        }
    })

    //快速路徑為 O(n)
    it(`快速路徑為 O(n): n = 100000、W = 4096 於 4 秒內完成(逐窗直算者約 4e8 次累加, 遠逾之)`, function() {
        let n = 100000
        let x = seq(n, () => randn())
        let y = seq(n, () => randn())
        let t0 = Date.now()
        let a = rollingResid(y, x, { window: 4096 })
        assert.ok(Date.now() - t0 < 4000, `耗時[${Date.now() - t0}ms]`)
        assert.ok(a.slice(4095).every(Number.isFinite))
    })

    //匯出
    it(`自 WStatistic.mjs 具名匯出; 內部共用(src/core/resid.mjs)不匯出`, function() {
        assert.strictEqual(typeof ws.rollingResid, 'function')
        assert.strictEqual(ws.rollingResid, rollingResid)
        for (let k of ['resid', 'residWindows', 'scanWindows']) {
            assert.strictEqual(ws[k], undefined, k)
        }
    })

})
