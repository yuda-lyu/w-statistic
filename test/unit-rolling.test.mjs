import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import rollingRank from '../src/rollingRank.mjs'
import rollingCorr from '../src/rollingCorr.mjs'
import rollingCorrMean from '../src/rollingCorrMean.mjs'
import { mulberry32, randnOf, same, rankCounts, corrTwoPass } from './tools/refStat.mjs'


//規則帳本 R9(滾動位階、滾動相關)
describe(`rolling 滾動位階(rollingRank)`, function() {

    let R = mulberry32(20261203)
    let randn = randnOf(R)

    it(`與往回走訪之參考解一致: 80 序列(離散多同值、缺值、相位), half 與 strict`, function() {
        //R9「前 W 個同相位有效值中小於當根者之比例(half 等於者計半)」之翻譯; 參考解以整數計數, 比對容差 1e-15(jStat 之兩比例平均之捨入)
        let cnt = 0
        let bad = 0
        let maxd = 0
        for (let t = 0; t < 80; t++) {
            let n = 50 + Math.floor(R() * 300)
            let lev = 2 + Math.floor(R() * 8)
            let v = Array.from({ length: n }, () => (R() < 0.07 ? NaN : Math.floor(R() * lev)))
            let W = 1 + Math.floor(R() * 25)
            let phase = R() < 0.5 ? Array.from({ length: n }, (_, i) => i % 6) : null
            let ref = rankCounts(v, W, phase)
            for (let ties of ['half', 'strict']) {
                let opt = { window: W, ties }
                if (phase) {
                    opt.phase = phase
                }
                let a = rollingRank(v, opt)
                for (let i = 0; i < n; i++) {
                    cnt++
                    if (ref[i] === null) {
                        if (!Number.isNaN(a[i])) {
                            bad++
                        }
                        continue
                    }
                    let e = ties === 'half' ? (ref[i].c + 0.5 * ref[i].e) / W : ref[i].c / W
                    maxd = Math.max(maxd, Math.abs(a[i] - e))
                }
            }
        }
        assert.ok(cnt > 30000)
        assert.strictEqual(bad, 0)
        assert.ok(maxd <= 2e-16, `maxdiff[${maxd}]`)
    })

    it(`預設 ties 為 half(審計 F8): 離散之 iid 量之位階高低兩端對稱; strict 不對稱`, function() {
        //R9「預設 half(中位秩)使兩端對稱」之翻譯: 11 個等距值之 iid 量、W = 180
        let n = 60000
        let v = Array.from({ length: n }, () => Math.floor(R() * 11) / 10)
        let stat = (r) => {
            let f = r.filter(Number.isFinite)
            return {
                hi: f.filter((x) => x >= 0.8 - 1e-9).length / f.length,
                lo: f.filter((x) => x <= 0.2 + 1e-9).length / f.length,
                mean: f.reduce((u, x) => u + x, 0) / f.length,
            }
        }
        let d = stat(rollingRank(v, { window: 180 }))
        let s = stat(rollingRank(v, { window: 180, ties: 'strict' }))
        assert.ok(Math.abs(d.hi - d.lo) < 0.01 && Math.abs(d.mean - 0.5) < 0.005, JSON.stringify(d))
        assert.ok(s.lo - s.hi > 0.05 && s.mean < 0.47, JSON.stringify(s))
    })

    it(`只用當根及其以前之資料: 改動第 K 根以後(逐根不同之改動), 第 K 根以前之輸出不變, 其後至少一處改變`, function() {
        let n = 600
        let K = 400
        let x = Array.from({ length: n }, () => randn())
        let px = x.map((v, i) => (i > K ? v * (1 + 0.01 * i) + 0.3 * Math.sin(i) : v))
        let phase = x.map((_, i) => i % 6)
        let a = rollingRank(x, { window: 50, phase })
        let b = rollingRank(px, { window: 50, phase })
        for (let i = 0; i <= K; i++) {
            assert.ok(same(a[i], b[i]), `第 ${i} 根`)
        }
        assert.ok(a.some((v, i) => i > K && !same(v, b[i])))
    })

    it(`缺值保留位置(R6)、數字字串; 相位之元素無效拋錯並帶索引; ties 無效拋錯; window 無效改用預設並於 debug 警告`, function() {
        let v = [1, 2, 3, 2, 5, 4, 1, 6]
        let a = rollingRank(v, { window: 2 })
        assert.deepStrictEqual(rollingRank(v.map((x) => ` ${x} `), { window: '2' }), a)
        let b = rollingRank([1, 2, null, 3, '-', 2, Infinity, 5], { window: 2 })
        let c = rollingRank([1, 2, NaN, 3, NaN, 2, NaN, 5], { window: 2 })
        assert.deepStrictEqual(b, c)
        assert.throws(() => rollingRank(v, { phase: [0, 1, 2, 0, 1, 2, 0, -1] }), { message: 'invalid opt.phase[7]: must be a non-negative integer' })
        assert.throws(() => rollingRank(v, { phase: [0, 1] }), { message: 'invalid opt.phase: must be an array of non-negative integers with the same length as values' })
        assert.throws(() => rollingRank(v, { ties: 'Half' }), { message: `invalid opt.ties: must be one of 'half', 'strict'` })
        assert.throws(() => rollingRank(v, 'x'), { message: 'invalid opt: must be a readable object' })
        let logs = []
        getOptReader.resetWarned() //同一行程內同鍵只警告一次(mocha --parallel 之 worker 跨檔重用)
        let d = rollingRank(v, { window: 0, debug: true, funLog: (m) => logs.push(m) })
        assert.deepStrictEqual(d, rollingRank(v))
        assert.ok(logs.length === 1 && /invalid opt\.window: must be a positive integer, using default 180/.test(logs[0]), JSON.stringify(logs))
    })

    it(`退化: 全同值得 0.5(half)與 0(strict); 空陣列得空陣列; 視窗不足全為 NaN`, function() {
        assert.deepStrictEqual(rollingRank([7, 7, 7, 7], { window: 3 }), [NaN, NaN, NaN, 0.5])
        assert.deepStrictEqual(rollingRank([7, 7, 7, 7], { window: 3, ties: 'strict' }), [NaN, NaN, NaN, 0])
        assert.deepStrictEqual(rollingRank([], { window: 3 }), [])
        assert.deepStrictEqual(rollingRank([1, 2], { window: 3 }), [NaN, NaN])
        //極端量級
        assert.deepStrictEqual(rollingRank([-1e308, 1e308, 5e-324, 0], { window: 3 }), [NaN, NaN, NaN, 1 / 3])
    })

})


describe(`rolling 滾動相關(rollingCorr、rollingCorrMean)`, function() {

    let R = mulberry32(8302)
    let randn = randnOf(R)

    it(`與兩段式之參考解一致: 40 序列(偏移 0、1e3、1e6, 含全同之段與缺值)`, function() {
        //R9「近 W 根之皮爾森相關, 經 sampleCorrelation」之翻譯; 參考解為自寫之兩段式
        let maxd = 0
        let nanMis = 0
        for (let t = 0; t < 40; t++) {
            let n = 200
            let off = [0, 1e3, 1e6][t % 3]
            let x = Array.from({ length: n }, () => off + randn())
            let y = x.map((u) => 0.3 * u + randn())
            if (t % 5 === 0) {
                for (let i = 50; i < 100; i++) {
                    x[i] = off + 1
                }
            }
            if (t % 7 === 0) {
                x[120] = NaN
            }
            let W = 2 + Math.floor(R() * 60)
            let a = rollingCorr(x, y, { window: W })
            for (let i = 0; i < n; i++) {
                if (i < W - 1) {
                    if (!Number.isNaN(a[i])) {
                        nanMis++
                    }
                    continue
                }
                let xs = x.slice(i - W + 1, i + 1)
                let ys = y.slice(i - W + 1, i + 1)
                let r = xs.some(Number.isNaN) || ys.some(Number.isNaN) || new Set(xs).size === 1 || new Set(ys).size === 1 ? NaN : corrTwoPass(xs, ys)
                if (Number.isNaN(r) !== Number.isNaN(a[i])) {
                    nanMis++
                    continue
                }
                if (!Number.isNaN(r)) {
                    maxd = Math.max(maxd, Math.abs(a[i] - r))
                }
            }
        }
        assert.strictEqual(nanMis, 0)
        assert.ok(maxd < 1e-9, `maxdiff[${maxd}]`)
    })

    it(`判零只認全同(審計 F11): 大偏移而小變異(1e6 + 1e-7·sin)照算且接近真值; 全同之視窗為 NaN`, function() {
        let n = 100
        let s = Array.from({ length: n }, (_, i) => Math.sin(i))
        let x = s.map((v) => 1e6 + 1e-7 * v)
        let y = s.map((v) => v + 0.01 * randn())
        let a = rollingCorr(x, y, { window: 42 })
        let ref = rollingCorr(s, y, { window: 42 })
        let fin = 0
        for (let i = 41; i < n; i++) {
            assert.ok(Number.isFinite(a[i]), `第 ${i} 根`)
            fin++
            //x 之離差受 1e6 之捨入(ulp 約 1.2e-10, 相對於 1e-7 約 1e-3)所限
            assert.ok(Math.abs(a[i] - ref[i]) < 5e-3, `第 ${i} 根 ${a[i]} vs ${ref[i]}`)
        }
        assert.strictEqual(fin, 59)
        assert.deepStrictEqual(rollingCorr([1, 1, 1, 1], [1, 2, 3, 4], { window: 4 }), [NaN, NaN, NaN, NaN])
        assert.deepStrictEqual(rollingCorr([0.1, 0.1, 0.1], [1, 2, 4], { window: 3 }), [NaN, NaN, NaN])
    })

    it(`極端量級(審計 F11): ×1e100、×1e200、×1e-200、×1e-300、近 Number.MAX_VALUE 皆得 ±1, 不溢位或下溢`, function() {
        //修前(審計實測): ×1e100 得 0(vx·vy 溢位)、×1e-13 得 NaN(帶尺度之判零); 現須為 ±1(容差 1e-12, 末位捨入)
        for (let f of [1e100, 1e200, 1e-13, 1e-200, 1e-300, 1e300]) {
            let x = [1, 2, 3].map((v) => v * f)
            let p = rollingCorr(x, x, { window: 3 })[2]
            let q = rollingCorr(x, x.map((v) => -v), { window: 3 })[2]
            assert.ok(Math.abs(p - 1) < 1e-12, `×${f}: ${p}`)
            assert.ok(Math.abs(q + 1) < 1e-12, `×${f}: ${q}`)
        }
        let big = [1.7e308, -1.7e308, 1e308]
        let r = rollingCorr(big, [1, -1, 0.6], { window: 3 })[2]
        assert.ok(Number.isFinite(r) && Math.abs(r - corrTwoPass([1.7, -1.7, 1], [1, -1, 0.6])) < 1e-12, `${r}`)
        //次正規數(兩個序列各一案)
        let sub = [5e-324, 1e-323, 1.5e-323]
        assert.strictEqual(rollingCorr(sub, [1, 2, 3], { window: 3 })[2], 1)
        assert.strictEqual(rollingCorr([1, 2, 3], sub, { window: 3 })[2], 1)
        //近常數而偏移約 1 ULP(審查之例): 完全線性, 真值為 1(修前得 0.5773502691896257、平均得 0.7886751345948129)
        let e = Number.EPSILON
        let xc = [1, 1, 1 + e]
        let yc = [1, 1, 1 + 2 * e]
        assert.ok(Math.abs(rollingCorr(xc, yc, { window: 3 })[2] - 1) < 1e-12)
        assert.ok(Math.abs(rollingCorrMean([xc, yc], yc, { window: 3 })[2] - 1) < 1e-12)
        //大偏移而小變異之一般案: 與先減去首值後之兩段式參考解一致
        let xo = [1e9 + 1e-6, 1e9 + 3e-6, 1e9 + 2e-6, 1e9 + 5e-6]
        let yo = [2, 4, 3, 7]
        let ref = corrTwoPass(xo.map((u) => u - xo[0]), yo)
        assert.ok(Math.abs(rollingCorr(xo, yo, { window: 4 })[3] - ref) < 1e-9)
    })

    it(`結果夾於 [−1, 1]: 200 組完全線性之視窗, |r| <= 1`, function() {
        for (let t = 0; t < 200; t++) {
            let W = 2 + Math.floor(R() * 30)
            let a = R() * 10 - 5 || 1
            let x = Array.from({ length: W }, () => randn() * 1e3 + 1e5)
            let y = x.map((v) => a * v + 7)
            let r = rollingCorr(x, y, { window: W })[W - 1]
            assert.ok(Math.abs(r) <= 1 && Math.abs(Math.abs(r) - 1) < 1e-9, `${r}`)
        }
    })

    it(`只用當根及其以前之資料; rollingCorrMean = 各 rollingCorr 之平均, 任一不可算者 NaN`, function() {
        let n = 300
        let K = 200
        let x = Array.from({ length: n }, () => randn())
        let y = Array.from({ length: n }, () => randn())
        let x2 = Array.from({ length: n }, () => randn())
        let px = x.map((v, i) => (i > K ? v * (1 + 0.02 * i) : v))
        let a = rollingCorr(x, y, { window: 20 })
        let b = rollingCorr(px, y, { window: 20 })
        for (let i = 0; i <= K; i++) {
            assert.ok(same(a[i], b[i]))
        }
        assert.ok(a.some((v, i) => i > K && !same(v, b[i])))
        x2[150] = null
        let m = rollingCorrMean([x, x2], y, { window: 20 })
        let r1 = rollingCorr(x, y, { window: 20 })
        let r2 = rollingCorr(x2, y, { window: 20 })
        for (let i = 0; i < n; i++) {
            let e = Number.isNaN(r1[i]) || Number.isNaN(r2[i]) ? NaN : (r1[i] + r2[i]) / 2
            assert.ok(same(m[i], e) || Math.abs(m[i] - e) < 1e-15, `第 ${i} 根`)
        }
        assert.ok(Number.isNaN(m[155]))
    })

    it(`輸入: 數字字串與缺值(R6)、長度不符拋錯; window 無效改用預設(調校值, K3); opt 非物件視為未給`, function() {
        let x = [1, 3, 2, 5, 4, 6]
        let y = [2, 1, 4, 3, 6, 5]
        let a = rollingCorr(x, y, { window: 3 })
        assert.deepStrictEqual(rollingCorr(x.map(String), y.map((v) => ` ${v} `), { window: '3' }), a)
        assert.deepStrictEqual(rollingCorr([1, null, 2, '-', 4, 6], y, { window: 3 }), rollingCorr([1, NaN, 2, NaN, 4, 6], y, { window: 3 }))
        assert.throws(() => rollingCorr(x, [1, 2]), { message: 'invalid y: must be an array with the same length as x' })
        assert.throws(() => rollingCorrMean([x, [1]], y), { message: 'invalid xs[1]: must be an array with the same length as y' })
        assert.throws(() => rollingCorrMean([], y), { message: 'invalid xs: must be a non-empty array of arrays with the same length as y' })
        assert.deepStrictEqual(rollingCorr(x, y, { window: 1 }), rollingCorr(x, y))
        assert.deepStrictEqual(rollingCorr(x, y, 'x'), rollingCorr(x, y))
        assert.deepStrictEqual(rollingCorrMean([x], y, [1]), rollingCorrMean([x], y))
    })

})
