import assert from 'assert'
import * as ss from 'simple-statistics'
import rollingCorr from '../src/rollingCorr.mjs'
import rollingCorrMean from '../src/rollingCorrMean.mjs'
import { mulberry32, randnOf, same } from './tools/refStat.mjs'
import { exactCorr, exactCorrDev } from './tools/exactCorr.mjs'


//規則帳本 R9(滾動相關: W <= 4096 之值域內視窗以區塊分解與雙倍精度累加為 O(n); 其餘逐窗直算)
//  參考解: test/tools/exactCorr.mjs(BigInt 有理數, 視雙精度值為精確), 另以和式與離差式兩式互證
//  容差: 絕對差 1e-12(R9 之採用判準), 相關係數無量綱且夾於 [-1, 1]
describe(`rollingCorr 區塊分解之滾動相關(R9)`, function() {

    let TOL = 1e-12
    let R = mulberry32(87301)
    let randn = randnOf(R)
    let E = Number.EPSILON
    let seq = (n, f) => Array.from({ length: n }, (_, i) => f(i))

    //refOf, 定義: 視窗不足、含非有限值、任一方全同者 NaN; 其餘為精確相關
    let refOf = (x, y, W, i) => {
        if (i < W - 1) {
            return NaN
        }
        let xs = x.slice(i - W + 1, i + 1)
        let ys = y.slice(i - W + 1, i + 1)
        if (!xs.every(Number.isFinite) || !ys.every(Number.isFinite) || new Set(xs).size === 1 || new Set(ys).size === 1) {
            return NaN
        }
        return exactCorr(xs, ys)
    }

    //check, 逐根對參考解; 回傳 { fin, bad, maxd }
    let check = (x, y, W, idx) => {
        let a = rollingCorr(x, y, { window: W })
        assert.strictEqual(a.length, x.length)
        let fin = 0
        let bad = []
        let maxd = 0
        for (let i of idx || x.keys()) {
            let e = refOf(x, y, W, i)
            if (Number.isNaN(e) !== Number.isNaN(a[i])) {
                bad.push(`W${W} 根${i}: 實得 ${a[i]}, 參考 ${e}`)
                continue
            }
            if (!Number.isNaN(e)) {
                fin++
                maxd = Math.max(maxd, Math.abs(a[i] - e))
                if (!(Math.abs(a[i]) <= 1)) {
                    bad.push(`W${W} 根${i}: 超出 [-1, 1] ${a[i]}`)
                }
            }
        }
        return { fin, bad, maxd }
    }

    let cases = (name, x, y, Ws) => {
        it(`${name}: 逐根與精確有理數之相關差 <= 1e-12, NaN 樣式與定義一致(W = ${Ws.join('、')})`, function() {
            let fin = 0
            for (let W of Ws) {
                let r = check(x, y, W)
                assert.deepStrictEqual(r.bad, [])
                assert.ok(r.maxd <= TOL, `W${W} maxdiff[${r.maxd}]`)
                fin += r.fin
            }
            assert.ok(fin >= 50, `前提: 有限視窗數[${fin}]`)
        })
    }

    it(`參考解自驗: 和式與離差式一致, 完全線性為 ±1, 全同為 NaN, 已知例`, function() {
        for (let t = 0; t < 100; t++) {
            let W = 3 + Math.floor(R() * 10)
            let x = seq(W, () => randn())
            let y = x.map((v) => 0.5 * v + randn())
            assert.ok(Math.abs(exactCorr(x, y) - exactCorrDev(x, y)) <= 1e-15)
        }
        assert.strictEqual(exactCorr([1, 2, 3], [2, 4, 6]), 1)
        assert.strictEqual(exactCorr([1, 2, 3], [-2, -4, -6]), -1)
        assert.ok(Number.isNaN(exactCorr([5, 5, 5], [1, 2, 3])))
        assert.strictEqual(exactCorr([1, 2, 3], [1, 3, 2]), 0.5)
        assert.strictEqual(exactCorr([1, 1, 1 + E], [1, 1, 1 + 2 * E]), 1)
    })

    let nA = 130
    cases('隨機序列(視窗 2 至整長, 區塊界之各種對齊)', seq(nA, () => randn()), seq(nA, () => randn()), [2, 3, 5, 13, 26, 65, 129, 130])
    cases('離散多同值', seq(160, () => Math.floor(R() * 3)), seq(160, () => Math.floor(R() * 2)), [2, 3, 4, 12])
    cases('近定值(1 附近數 ulp)', seq(150, () => 1 + E * Math.floor(R() * 4)), seq(150, () => 1 + E * Math.floor(R() * 4)), [3, 5, 12, 40])
    cases('大偏移小變異(1e6 + 1e-7·sin; 1e15 附近整數)', seq(150, (i) => 1e6 + 1e-7 * Math.sin(i)), seq(150, () => 1e15 + Math.floor(R() * 8)), [3, 12, 42])
    cases('尖峰(1e12)進出視窗: 移出後不留下相消之誤差', seq(150, (i) => (i % 37 === 5 ? 1e12 : randn())), seq(150, () => randn()), [3, 12, 42])
    cases('尖峰恰為區塊首值與前一區塊末值', seq(168, (i) => (i % 42 === 0 || i % 42 === 41 ? 1e10 : randn())), seq(168, () => randn()), [42])
    cases('階梯位準(1 → 1e8 → 1)', seq(150, (i) => (i < 50 ? 1 : (i < 100 ? 1e8 : 1)) + 1e-3 * randn()), seq(150, (i) => (i < 70 ? 1 : 1e6) + 1e-3 * randn()), [3, 12, 42])
    cases('值域外之值混雜(1e300、1e-300、次正規、2^±201)與值域內', seq(150, (i) => {
        let k = i % 23
        return k === 0 ? 1e300 : (k === 7 ? -1e-300 : (k === 11 ? 5e-324 : (k === 15 ? 2 ** 201 : (k === 19 ? 2 ** -201 : randn()))))
    }), seq(150, () => randn()), [3, 12, 42])
    //超出快速路徑值域之整段序列: 2^±300 之平方和乘積於雙精度仍可表示, 兩者之積則溢位或下溢, 須走直算路徑
    cases('整段超出值域(2^300 與 2^-300)', seq(100, () => randn() * Math.pow(2, 300)), seq(100, () => randn() * Math.pow(2, 300)), [3, 12])
    cases('整段超出值域(2^-300)', seq(100, () => randn() * Math.pow(2, -300)), seq(100, () => randn() * Math.pow(2, -300)), [3, 12])
    cases('值域外之全同段(1e300、2^-300、0.1 各占一段; 任一方全同者 NaN)', seq(140, (i) => (i < 30 ? 1e300 : (i < 60 ? 2 ** -300 : (i < 90 ? 0.1 : randn())))), seq(140, (i) => (i > 110 ? 1e300 : randn())), [2, 3, 12])
    //直算路徑之大偏移小變異: 值域外之位準(2^300、2^-300)上之數個 ulp 差
    cases('值域外之大偏移小變異(2^300 與 2^-300 位準上之 ulp 級變異)', seq(120, (i) => (i < 60 ? 2 ** 300 : 2 ** -300) * (1 + E * (i % 5))), seq(120, (i) => (i < 60 ? 2 ** 300 : 2 ** -300) * (1 + E * ((i * 3) % 7))), [3, 12, 30])
    cases('值域邊界兩側(2^±200 附近)', seq(120, (i) => (i % 17 === 0 ? 2 ** 201 : 2 ** 200 * (0.5 + 0.5 * R()))), seq(120, (i) => (i % 19 === 0 ? 2 ** -201 : 2 ** -200 * (1 + R()))), [3, 12, 30])
    cases('含缺值與全同段(缺值、全同恰跨區塊界)', seq(160, (i) => (i % 41 === 40 || i % 41 === 0 ? NaN : (i % 50 < 14 ? 7 : randn()))), seq(160, (i) => (i % 33 < 13 ? -1 : randn())), [2, 3, 12, 20])
    let xl = seq(120, () => 1e3 + randn())
    cases('完全線性(前半正向、後半反向)', xl, xl.map((v, i) => (i < 60 ? 3 * v + 7 : -2 * v + 1)), [3, 12, 30])

    it(`完全線性之短整數例恰為 ±1(先乘後開方)`, function() {
        assert.deepStrictEqual(rollingCorr([1, 2, 3, 4], [2, 4, 6, 8], { window: 3 }), [NaN, NaN, 1, 1])
        assert.deepStrictEqual(rollingCorr([1, 2, 3, 4], [8, 6, 4, 2], { window: 3 }), [NaN, NaN, -1, -1])
    })

    it(`大視窗(1000、2500, n = 3000): 隨機漫步與序號對漫步, 抽樣視窗(含區塊界前後)與精確值差 <= 1e-12`, function() {
        let n = 3000
        let v = 0
        let u = seq(n, () => (v += randn()))
        let i0 = seq(n, (i) => i)
        let w = 0
        let z = seq(n, () => 4.6 + (w += 0.01 * randn()))
        for (let [x, y] of [[u, seq(n, () => randn())], [i0, z]]) {
            for (let W of [1000, 2500]) {
                let idx = [W - 1, W, 2 * W - 2, 2 * W - 1, Math.floor((n - 1 + W) / 2), n - 1].filter((i) => i < n)
                let r = check(x, y, W, idx)
                assert.deepStrictEqual(r.bad, [])
                assert.ok(r.fin === idx.length && r.maxd <= TOL, `W${W} maxdiff[${r.maxd}]`)
            }
        }
    })

    //R9「直算路徑以 2 之冪縮放, 極大之值不溢位」於大視窗亦同(前一版此例為 1; 不縮放時平方溢位而得 0 或 NaN)
    it(`大視窗之直算亦經縮放: W = n = 4097, 末項 1e300 對 1、其餘為 0, 末值為 1`, function() {
        let x = seq(4097, (i) => (i === 4096 ? 1e300 : 0))
        let y = seq(4097, (i) => (i === 4096 ? 1 : 0))
        assert.strictEqual(rollingCorr(x, y, { window: 4097 })[4096], 1)
    })

    it(`只用當根及以前之資料(逐位): 第 K 根以後改為值域外、缺值與全同, K 以前之輸出逐位不變; 各 K 跨越區塊界之各種位置`, function() {
        let n = 200
        let W = 17
        let x = seq(n, () => randn())
        let y = seq(n, () => randn())
        let base = rollingCorr(x, y, { window: W })
        for (let K of [16, 17, 33, 34, 50, 67, 68, 101, 150]) {
            for (let [label, f] of [['值域外', () => 1e300], ['缺值', () => NaN], ['全同', () => 3], ['改值', (i) => x[i] * 1000 + i]]) {
                let px = x.map((v, i) => (i > K ? f(i) : v))
                let b = rollingCorr(px, y, { window: W })
                for (let i = 0; i <= K; i++) {
                    assert.ok(same(base[i], b[i]), `K=${K} ${label} 第 ${i} 根 ${base[i]} vs ${b[i]}`)
                }
            }
        }
    })

    it(`rollingCorrMean 與逐序列 rollingCorr 之平均一致(同一累加)`, function() {
        let n = 150
        let x1 = seq(n, () => randn())
        let x2 = seq(n, (i) => (i % 19 === 0 ? 1e300 : randn()))
        let y = seq(n, () => randn())
        for (let W of [3, 12, 42]) {
            let m = rollingCorrMean([x1, x2], y, { window: W })
            let a = rollingCorr(x1, y, { window: W })
            let b = rollingCorr(x2, y, { window: W })
            for (let i = 0; i < n; i++) {
                let e = Number.isNaN(a[i]) || Number.isNaN(b[i]) ? NaN : (a[i] + b[i]) / 2
                assert.ok(same(m[i], e) || Math.abs(m[i] - e) < 1e-15, `W${W} 第 ${i} 根`)
            }
        }
    })

    //R9「W <= 4096 且視窗內值皆在 [2^-200, 2^200] 者為 O(n), 與 W 無關」: 逐窗直算於此規模需約 4 × 10^8 次元素運算(十秒以上)
    //量級 1、2^180、2^-180 各驗(值域之上下限若被縮窄, 後兩者即落回直算而逾時)
    for (let [label, f] of [['量級 1', 1], ['量級 2^180', 2 ** 180], ['量級 2^-180', 2 ** -180]]) {
        it(`快速路徑為 O(n)(${label}): n = 100000、W = 4096 於 4 秒內完成`, function() {
            let n = 100000
            let x = seq(n, (i) => f * (Math.sin(i * 0.001) + ((i * 7919) % 101) / 101))
            let y = seq(n, (i) => f * (Math.cos(i * 0.0017) + ((i * 104729) % 211) / 211))
            let t0 = Date.now()
            let r = rollingCorr(x, y, { window: 4096 })
            let ms = Date.now() - t0
            assert.ok(Number.isFinite(r[n - 1]))
            assert.ok(ms < 4000, `耗時 ${ms} ms`)
        })
    }

    //R9「雙倍精度之累加: 快速路徑上限附近之構造例仍貼近精確值」(外審第 873 項之反例形狀: 大離差之外有大量微小交錯, 逐筆捨去之累加偏 1e-12 級)
    it(`快速路徑之精度: 大離差混大量微小交錯(W = 4000、4096, 跨區塊與 W = n)與精確值差 <= 1e-15`, function() {
        let worst = 0
        let cnt = 0
        for (let W of [4000, 4096]) {
            for (let tiny of [1e-6, 1e-8]) {
                //末端大離差, 中間大量微小交錯(跨區塊)
                let mk1 = (s) => [0, ...seq(W - 3, (i) => 1 + s * (i % 2 ? -1 : 1) * tiny), 0, 2, 1]
                //兩序列以 [0, 2] 開頭(W = n)
                let mk2 = (s) => [0, 2, ...seq(W - 2, (i) => 1 + s * (i % 2 ? -1 : 1) * tiny)]
                for (let mk of [mk1, mk2]) {
                    let x = mk(1)
                    let y = mk(-1)
                    let i = x.length - 1
                    let r = check(x, y, W, [W - 1, i])
                    assert.deepStrictEqual(r.bad, [])
                    worst = Math.max(worst, r.maxd)
                    cnt += r.fin
                }
            }
        }
        assert.ok(cnt >= 12 && worst <= 1e-15, `有限 ${cnt}、maxdiff[${worst}]`)
    })

    //R9「W > 4096 逐窗直算(減首值、2 之冪縮放後交 sampleCorrelation), 與前一版逐位相同」: 參考式為縮放(精確)不改變位元故省略之同式
    it(`大視窗(W = 4097、6000)與直算式逐位相同; 缺值仍 NaN`, function() {
        let n = 6200
        let x = seq(n, () => randn())
        let y = x.map((v) => 0.4 * v + randn())
        x[6150] = NaN
        for (let W of [4097, 6000]) {
            let r = rollingCorr(x, y, { window: W })
            let fin = 0
            for (let i = W - 1; i < n; i++) {
                let s = i - W + 1
                if (i >= 6150) {
                    assert.ok(Number.isNaN(r[i]), `W${W} 根${i}`)
                    continue
                }
                if ((i - W + 1) % 97 !== 0 && i !== 6149) {
                    continue
                }
                let xs = x.slice(s, i + 1).map((v) => v - x[s])
                let ys = y.slice(s, i + 1).map((v) => v - y[s])
                let e = Math.max(-1, Math.min(1, ss.sampleCorrelation(xs, ys)))
                assert.ok(same(r[i], e), `W${W} 根${i}: ${r[i]} vs ${e}`)
                fin++
            }
            assert.ok(fin >= 2, `前提: 抽到之窗數[${fin}]`)
        }
    })

})
