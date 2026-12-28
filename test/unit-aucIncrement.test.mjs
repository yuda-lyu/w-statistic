import assert from 'assert'
import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import MLR from 'ml-regression-multivariate-linear'
import * as ws from '../src/WStatistic.mjs'
import aucIncrement from '../src/aucIncrement.mjs'
import shiftAucIncrement from '../src/shiftAucIncrement.mjs'
import shiftAuc from '../src/shiftAuc.mjs'
import rocAuc from '../src/rocAuc.mjs'
import makeShifts from '../src/makeShifts.mjs'
import { COLLINEAR_REL, FIT_REL, resid1 } from '../src/core/aucInc.mjs'


//規則帳本 R13(扣除共變量之分層 AUC 增量與其循環位移檢驗)
//  參考解: 迴歸以 ml-regression-multivariate-linear(正規方程式, 與實作之 simple-statistics / Frisch–Waugh–Lovell 不同路徑; 只用於條件良好之合成資料),
//  層以定義式 min(k − 1, floor(r k + 1e-9)), 層內 AUC 以 O(P × N) 之兩兩比較(同值取半)
//  合成資料各欄逐筆相異、含同值(分數取 1/40 之格點)、含缺值(分數、目標、共變量), 序列長度與起點各不相同


//refValue, 一序列之值之獨立參考解
let refValue = (sr, { layers = 10, strataBy = 0, regress = true } = {}) => {
    let pts = []
    for (let i = sr.lo; i < sr.hi; i++) {
        let y = sr.label[i]
        let s = sr.score[i]
        let xs = sr.covariates.map((c) => c[i])
        if ((y === 0 || y === 1) && Number.isFinite(s) && xs.every(Number.isFinite)) {
            pts.push({ y, s, xs })
        }
    }
    let res = pts.map((p) => p.s)
    if (regress) {
        let w = new MLR(pts.map((p) => p.xs), pts.map((p) => [p.s]), { intercept: true, statistics: false }).weights
        let k = sr.covariates.length
        res = pts.map((p) => p.s - (w[k][0] + p.xs.reduce((a, x, c) => a + w[c][0] * x, 0)))
    }
    let num = 0
    let den = 0
    for (let g = 0; g < layers; g++) {
        let pos = []
        let neg = []
        pts.forEach((p, t) => {
            if (Math.min(layers - 1, Math.floor(p.xs[strataBy] * layers + 1e-9)) === g) {
                (p.y === 1 ? pos : neg).push(res[t])
            }
        })
        if (pos.length && neg.length) {
            let u = 0
            for (let a of pos) {
                for (let b of neg) {
                    u += a > b ? 1 : (a === b ? 0.5 : 0)
                }
            }
            num += u - 0.5 * pos.length * neg.length
            den += pos.length * neg.length
        }
    }
    return den > 0 ? num / den : NaN
}


//seriesOf, 合成之一序列: 基準 b(位階)、參照 f(與 b 相關且帶超出 b 之目標資訊)、目標 y、分數 s = 0.5 f + 0.3 b + signal y + 雜訊(1/40 格點), 含缺值
let seriesOf = (n, seed, { signal = 0.25, lo = 0, hi = n } = {}) => {
    let rnd = pseudoRandom(seed, true)
    let b = new Array(n)
    let f = new Array(n)
    let y = new Array(n)
    let s = new Array(n)
    for (let i = 0; i < n; i++) {
        b[i] = rnd()
        f[i] = Math.min(0.999999, Math.max(0, 0.6 * b[i] + 0.4 * rnd()))
        y[i] = rnd() < 0.15 + 0.3 * b[i] + 0.4 * f[i] ? 1 : 0
        s[i] = Math.round((0.5 * f[i] + 0.3 * b[i] + signal * y[i] + 0.4 * rnd()) * 40) / 40
        if (rnd() < 0.05) {
            s[i] = null
        }
        if (rnd() < 0.03) {
            y[i] = '-'
        }
        if (rnd() < 0.02) {
            f[i] = NaN
        }
    }
    return { score: s, label: y, covariates: [b, f], lo, hi }
}


//num, 將合成之序列之值轉為數值(缺值 NaN), 供參考解使用
let numOf = (sr) => ({
    ...sr,
    score: sr.score.map((v) => (typeof v === 'number' ? v : NaN)),
    label: sr.label.map((v) => (typeof v === 'number' ? v : NaN)),
    covariates: sr.covariates.map((c) => c.map((v) => (typeof v === 'number' ? v : NaN))),
})


//rotated, 分數相對於目標之循環位移 k(第 i 根配 score[lo + ((i − lo − k) mod span)])之序列(定義式)
let rotated = (sr, k) => {
    let span = sr.hi - sr.lo
    let r = k % span
    let s = sr.score.slice()
    for (let i = sr.lo; i < sr.hi; i++) {
        s[i] = sr.score[sr.lo + (((i - sr.lo - r) % span) + span) % span]
    }
    return { ...sr, score: s }
}


describe(`unit-aucIncrement 扣除共變量之分層AUC增量(R13)`, function() {

    it(`一序列之值與獨立之參考解相同(1、2 個共變量, 依任一共變量分層, 無迴歸, 單層; 6 組種子)`, function() {
        let nCase = 0
        let maxDiff = [0, 0, 0, 0, 0, 0]
        for (let seed = 1; seed <= 6; seed++) {
            let sr = seriesOf(700 + 37 * seed, seed, { lo: 3 * seed, hi: 690 + 30 * seed })
            let nr = numOf(sr)
            let cfgs = [
                [{ covariates: [sr.covariates[0]] }, {}],
                [{}, { strataBy: 1 }],
                [{}, { strataBy: 0 }],
                [{}, { regress: false, strataBy: 1 }],
                [{}, { layers: 1, strataBy: 1 }],
                [{}, { layers: 7, strataBy: 1 }],
            ]
            let vals = []
            for (let [over, opt] of cfgs) {
                let s1 = { ...sr, ...over }
                let n1 = { ...nr, covariates: over.covariates ? [nr.covariates[0]] : nr.covariates }
                let v = aucIncrement([s1], { minClass: 1, ...opt }).v
                let ref = refValue(n1, opt)
                assert.ok(Number.isFinite(v) && Math.abs(v - ref) < 1e-12, `seed ${seed} ${JSON.stringify(opt)}: ${v} vs ${ref}`)
                vals.push(v)
                nCase++
            }
            for (let k of [0, 2, 3, 4]) {
                maxDiff[k] = Math.max(maxDiff[k], Math.abs(vals[k] - vals[1]))
            }
        }
        //前提(鑑別力): 漏掉參照之迴歸、改依基準分層、不迴歸、不分層, 各與正解(第 2 組)之差於 6 組種子中至少一組 > 1e-3
        //(逐種子要求時, 差偶爾小於 1e-4 而換一條亂數序列即紅〔替代序列 30 條中 9 條〕, 故取跨種子之最大)
        for (let k of [0, 2, 3, 4]) {
            assert.ok(maxDiff[k] > 1e-3, `前提: 第 ${k} 組之設定須與正解不同(換種子)`)
        }
        assert.strictEqual(nCase, 36)
    })

    it(`跨序列: v = 可計之序列(正、負各 >= minClass)之值之等權平均; 不可計者 each 為 NaN、eligible 為 false`, function() {
        let A = seriesOf(600, 21)
        let B = seriesOf(600, 22, { signal: 0 })
        //C: 正樣本只有 12 個(minClass 30 時不可計)
        let C = seriesOf(600, 23)
        let cnt = 0
        C.label = C.label.map((v) => {
            if (v === 1) {
                cnt++
                return cnt <= 12 ? 1 : 0
            }
            return v
        })
        let r = aucIncrement([A, B, C], { strataBy: 1 })
        let va = refValue(numOf(A), { strataBy: 1 })
        let vb = refValue(numOf(B), { strataBy: 1 })
        assert.deepStrictEqual(r.eligible, [true, true, false])
        assert.ok(Number.isNaN(r.each[2]))
        assert.ok(Math.abs(r.v - (va + vb) / 2) < 1e-12)
        //minClass 為 1 時 C 亦可計
        let r1 = aucIncrement([A, B, C], { strataBy: 1, minClass: 1 })
        assert.deepStrictEqual(r1.eligible, [true, true, true])
        assert.ok(Math.abs(r1.v - (va + vb + refValue(numOf(C), { strataBy: 1 })) / 3) < 1e-12)
        //detail: 各層之計數之和 = 正、負之數; w = Σ P × N
        let d = r.detail[0]
        assert.strictEqual(d.layers.reduce((a, l) => a + l.nPos, 0), d.nPos)
        assert.strictEqual(d.layers.reduce((a, l) => a + l.nNeg, 0), d.nNeg)
        assert.strictEqual(d.layers.reduce((a, l) => a + (Number.isNaN(l.u) ? 0 : l.nPos * l.nNeg), 0), d.w)
        assert.deepStrictEqual(d.cov, [0, 1])
    })

    it(`退化: 單層、無迴歸 = rocAuc − 0.5; 分數 = 共變量 ⇒ 0; 分數 = 共變量之仿射(含反向)⇒ 0; 分數全同 ⇒ 0`, function() {
        let sr = numOf(seriesOf(800, 31))
        let roc = rocAuc(sr.score.map((v, i) => (Number.isFinite(sr.covariates[0][i]) && Number.isFinite(sr.covariates[1][i]) ? v : NaN)), sr.label)
        let v1 = aucIncrement([sr], { minClass: 1, layers: 1, regress: false }).v
        assert.ok(Math.abs(v1 - (roc - 0.5)) <= Math.pow(2, -52), `${v1} vs ${roc - 0.5}`)
        let b = sr.covariates[0]
        for (let s of [b, b.map((x) => 1 - x), b.map((x) => 3.7 * x - 2.1), b.map((x) => -0.001 * x + 5)]) {
            let r = aucIncrement([{ ...sr, score: s, covariates: [b] }], { minClass: 1 })
            assert.strictEqual(r.v, 0)
            assert.strictEqual(r.detail[0].exact, true)
        }
        //分數全同(0.3: 依序加總之平均有捨入, 減平均後之離差不為 0)⇒ 殘差全為 0; 1、2 個共變量
        for (let [cov, opt] of [[[b], {}], [sr.covariates, { strataBy: 1 }]]) {
            let rc = aucIncrement([{ ...sr, score: sr.score.map(() => 0.3), covariates: cov }], { minClass: 1, ...opt })
            assert.strictEqual(rc.v, 0)
            assert.strictEqual(rc.detail[0].exact, true)
            assert.deepStrictEqual(rc.detail[0].cov, [])
        }
        //共變量全同(1 或 2 個)而分數不全同 ⇒ 無共變量入迴歸, 殘差之次序同分數(值 = 分數於單層之 AUC − 0.5)
        let flat = b.map((x) => (Number.isFinite(x) ? 0.4 : x))
        let raw = rocAuc(sr.score.map((v, i) => (Number.isFinite(flat[i]) ? v : NaN)), sr.label)
        for (let cov of [[flat], [flat, flat]]) {
            let rf = aucIncrement([{ ...sr, covariates: cov }], { minClass: 1 })
            assert.deepStrictEqual([rf.detail[0].cov, rf.detail[0].exact], [[], false])
            assert.ok(Math.abs(rf.v - (raw - 0.5)) <= Math.pow(2, -52), `${rf.v} vs ${raw - 0.5}`)
        }
        //正負總數達 minClass 而各層皆單類: eligible 為 true, 值為 NaN
        let one = { score: [1, 2, 3, 4], label: [0, 0, 1, 1], covariates: [[0.1, 0.1, 0.9, 0.9]], lo: 0, hi: 4 }
        let ro = aucIncrement([one], { minClass: 2, layers: 2 })
        assert.deepStrictEqual([ro.eligible, ro.detail[0].w, Number.isNaN(ro.v)], [[true], 0, true])
    })

    //R13「迴歸前各序列減首值」: 分數或非分層之共變量偏移大而變異小時, 平均之捨入不得成為殘差而生假增量(精確仿射 ⇒ 0; 資料以定式產生, 不依亂數)
    it(`退化: 分數或非分層之共變量偏移大(1e12、2^45)而與共變量精確仿射 ⇒ 0; 有真實之超出時照算`, function() {
        let n = 800
        let u = Array.from({ length: n }, (_, i) => ((i * 421) % 1024) / 1024)
        let label = u.map((v, i) => ((i * 7919) % 1024 < v * 1024 ? 1 : 0))
        for (let off of [1e6, 1e12, 2 ** 45]) {
            let score = u.map((v) => off + 8 * v)
            for (let opt of [{ layers: 4 }, { layers: 1 }]) {
                let r = aucIncrement([{ score, label, covariates: [u], lo: 0, hi: n }], { minClass: 1, ...opt })
                assert.strictEqual(r.v, 0, `分數偏移 ${off} layers ${opt.layers}`)
                assert.strictEqual(r.detail[0].exact, true)
            }
            //非分層之共變量偏移大: 分數 = 其本身
            let z = u.map((v, i) => off + ((i * 331) % 1024) / 128)
            let r2 = aucIncrement([{ score: z, label, covariates: [u, z], lo: 0, hi: n }], { minClass: 1, layers: 4 })
            assert.strictEqual(r2.v, 0, `共變量偏移 ${off}`)
            assert.strictEqual(r2.detail[0].exact, true)
            assert.deepStrictEqual(r2.detail[0].cov, [0, 1])
        }
        //有真實之超出(與目標有關之成分): 偏移不改變讀數
        let s0 = u.map((v, i) => v + 0.25 * label[i] + ((i * 131) % 97) / 512)
        let base = aucIncrement([{ score: s0, label, covariates: [u], lo: 0, hi: n }], { minClass: 1, layers: 4 })
        let moved = aucIncrement([{ score: s0.map((v) => 2 ** 40 + v), label, covariates: [u], lo: 0, hi: n }], { minClass: 1, layers: 4 })
        assert.ok(base.v > 0.2 && Math.abs(moved.v - base.v) <= 1e-3, `${base.v} vs ${moved.v}`)
    })

    it(`退化: 兩共變量之線性組合(含近共線, 1 − r² 約 1e-10)⇒ 0; 加上真實之殘差(1e-6)則不截零`, function() {
        let rnd = pseudoRandom(41, true)
        let n = 900
        let b = Array.from({ length: n }, () => rnd())
        let label = b.map((x) => (rnd() < 0.2 + 0.6 * x ? 1 : 0))
        for (let delta of [0.3, 1e-5]) {
            let f = b.map((x) => Math.min(1, Math.max(0, x + delta * (rnd() - 0.5))))
            let s = b.map((x, i) => 0.3 * x + 0.7 * f[i])
            let r = aucIncrement([{ score: s, label, covariates: [b, f], lo: 0, hi: n }], { minClass: 1, strataBy: 1 })
            assert.deepStrictEqual(r.detail[0].cov, [0, 1], `delta ${delta}: 兩個共變量皆入迴歸`)
            assert.strictEqual(r.v, 0, `delta ${delta}`)
            assert.strictEqual(r.detail[0].exact, true)
            //前提: 未截零之殘差(Frisch–Waugh–Lovell)之 AUC 不為 0.5(截零確有作用)
            let raw = resid1(resid1(s, b), resid1(f, b))
            let roc = rocAuc(raw, label)
            assert.ok(Math.abs(roc - 0.5) > 1e-3, `前提: 捨入之殘差之 AUC 須偏離 0.5(得 ${roc})`)
            //真實之殘差: 與目標有關之 1e-6
            let s2 = s.map((x, i) => x + 1e-6 * label[i])
            let r2 = aucIncrement([{ score: s2, label, covariates: [b, f], lo: 0, hi: n }], { minClass: 1, strataBy: 1 })
            assert.strictEqual(r2.detail[0].exact, false)
            assert.ok(r2.v > 0.45, `delta ${delta}: ${r2.v}`)
        }
        assert.strictEqual(FIT_REL, 1e-16)
    })

    it(`共線之判準(1 − r² <= 1e-12, COLLINEAR_REL)⇒ 只以分層之共變量迴歸; 分層之共變量全同 ⇒ 改用另一個、單層`, function() {
        assert.strictEqual(COLLINEAR_REL, 1e-12)
        let sr = numOf(seriesOf(800, 51))
        let b = sr.covariates[0]
        let one = aucIncrement([{ ...sr, covariates: [b] }], { minClass: 1 })
        //完全共線: [b, b]、[b, 2b + 1](分層依 b)
        for (let x2 of [b, b.map((x) => 2 * x + 1)]) {
            let r = aucIncrement([{ ...sr, covariates: [b, x2] }], { minClass: 1, strataBy: 0 })
            assert.deepStrictEqual(r.detail[0].cov, [0])
            assert.strictEqual(r.v, one.v)
        }
        //分層之共變量為第 2 個且共線: 只留第 2 個
        let r2 = aucIncrement([{ ...sr, covariates: [b.map((x) => 2 * x + 1), b] }], { minClass: 1, strataBy: 1 })
        assert.deepStrictEqual(r2.detail[0].cov, [1])
        assert.strictEqual(r2.v, one.v)
        //近共線而未達門檻(1 − r² 約 1e-9)⇒ 兩個皆入
        let rnd = pseudoRandom(52, true)
        let near = b.map((x) => x + 3e-5 * (rnd() - 0.5))
        let r3 = aucIncrement([{ ...sr, covariates: [b, near] }], { minClass: 1, strataBy: 0 })
        assert.deepStrictEqual(r3.detail[0].cov, [0, 1])
        //分層之共變量為常數 ⇒ 只以另一個迴歸、全落同一層
        let cst = b.map(() => 0.42)
        let r4 = aucIncrement([{ ...sr, covariates: [b, cst] }], { minClass: 1, strataBy: 1 })
        let r5 = aucIncrement([{ ...sr, covariates: [b] }], { minClass: 1, layers: 1 })
        assert.deepStrictEqual(r4.detail[0].cov, [0])
        assert.strictEqual(r4.v, r5.v)
        assert.strictEqual(r4.detail[0].layers.filter((l) => l.nPos + l.nNeg > 0).length, 1)
    })

    it(`層 = gradeQuantile(分層之共變量, layers)(含容差 1e-9: 以 rollingRank 之算式構造之界下之位階歸上一層)`, function() {
        let sr = numOf(seriesOf(400, 57))
        //(a ÷ W + b ÷ W) ÷ 2 之界下值(W = 180): 浮點低於 0.2、0.1、0.4
        let edge = [(1 / 180 + 71 / 180) / 2, (2 / 180 + 34 / 180) / 2, (1 / 180 + 143 / 180) / 2]
        //前提: 這些值之 floor(10 r) 落在下一層(容差有作用)
        assert.deepStrictEqual(edge.map((v) => Math.floor(10 * v)), [1, 0, 3], '前提: 界下之值不加容差須歸下一層')
        let f = sr.covariates[1].map((v, i) => (i % 5 === 0 ? edge[(i / 5) % 3] : v))
        let r = aucIncrement([{ ...sr, covariates: [sr.covariates[0], f] }], { minClass: 1, strataBy: 1 })
        let g = ws.gradeQuantile(f, 10)
        let want = Array.from({ length: 10 }, () => 0)
        for (let i = sr.lo; i < sr.hi; i++) {
            if ((sr.label[i] === 0 || sr.label[i] === 1) && Number.isFinite(sr.score[i]) && Number.isFinite(sr.covariates[0][i]) && Number.isFinite(f[i])) {
                want[g[i]]++
            }
        }
        assert.deepStrictEqual(r.detail[0].layers.map((l) => l.nPos + l.nNeg), want)
    })

    it(`量級: 分數與非分層之共變量乘 2 之冪(2^660、2^-700; 平方和不縮放即溢位或下溢)⇒ 結果逐位相同`, function() {
        let sr = numOf(seriesOf(600, 56))
        let base = aucIncrement([sr], { minClass: 1, strataBy: 1 })
        for (let [ks, kx] of [[660, 0], [0, 660], [-700, 0], [0, -700], [660, -700]]) {
            let s2 = { ...sr, score: sr.score.map((v) => v * Math.pow(2, ks)), covariates: [sr.covariates[0].map((v) => v * Math.pow(2, kx)), sr.covariates[1]] }
            let r = aucIncrement([s2], { minClass: 1, strataBy: 1 })
            assert.strictEqual(r.v, base.v, `2^${ks}, 2^${kx}`)
        }
        //分數為 1 − 位階 × 2^660 之完全解釋亦截零
        let b = sr.covariates[0]
        let r2 = aucIncrement([{ ...sr, score: b.map((x) => (1 - x) * Math.pow(2, 660)), covariates: [b] }], { minClass: 1 })
        assert.strictEqual(r2.v, 0)
        assert.ok(Number.isFinite(base.v))
        //減首值相減溢位(正負值之絕對值和超過最大有限值)者不平移, 仍與同數值縮小者逐位相同
        let spread = (a) => {
            let f = a.filter(Number.isFinite)
            let [lo, hi] = [Math.min(...f), Math.max(...f)]
            return a.map((v, i) => (i % 2 ? 1 : -1) * (1.5 + 0.4 * (v - lo) / (hi - lo)))
        }
        let sm = { ...sr, score: spread(sr.score), covariates: [spread(sr.covariates[0]), sr.covariates[1]] }
        let big = { ...sm, score: sm.score.map((v) => v * Math.pow(2, 1023)), covariates: [sm.covariates[0].map((v) => v * Math.pow(2, 1023)), sm.covariates[1]] }
        let fin = big.score.filter(Number.isFinite)
        assert.ok(Math.max(...fin) - Math.min(...fin) === Infinity && !big.score.some((v) => v === Infinity || v === -Infinity), '前提: 相減溢位而各值有限')
        let small = aucIncrement([sm], { minClass: 1, strataBy: 1 })
        assert.ok(Number.isFinite(small.v))
        assert.strictEqual(aucIncrement([big], { minClass: 1, strataBy: 1 }).v, small.v)
    })

    it(`方向: 分數帶目標之成分 ⇒ > 0; 反向 ⇒ < 0; 只是共變量之單調函數加雜訊 ⇒ 未扣除者 > 0 而扣除後近 0`, function() {
        let sr = numOf(seriesOf(2000, 61))
        let b = sr.covariates[0]
        let rnd = pseudoRandom(62, true)
        let up = b.map((x, i) => x + 0.5 * (sr.label[i] === 1 ? 1 : 0) + 0.3 * rnd())
        let dn = b.map((x, i) => x - 0.5 * (sr.label[i] === 1 ? 1 : 0) + 0.3 * rnd())
        assert.ok(aucIncrement([{ ...sr, score: up, covariates: [b] }], { minClass: 1 }).v > 0.2)
        assert.ok(aucIncrement([{ ...sr, score: dn, covariates: [b] }], { minClass: 1 }).v < -0.2)
        let mono = b.map((x) => x * x + 0.01 * rnd())
        let raw = aucIncrement([{ ...sr, score: mono, covariates: [b] }], { minClass: 1, layers: 1, regress: false }).v
        let adj = aucIncrement([{ ...sr, score: mono, covariates: [b] }], { minClass: 1 }).v
        //未扣除者約 0.18, 扣除後之殘差只剩層內之曲率與雜訊(替代序列 30 條中 |adj| 至多約 0.032; 門檻取 0.06 與 raw 之 1/3)
        assert.ok(raw > 0.1, `raw ${raw}`)
        assert.ok(Math.abs(adj) < 0.06 && Math.abs(adj) < raw / 3, `adj ${adj}`)
    })

    it(`缺值: 缺一類、全缺、共變量之缺值排除該根; 數字字串同數值(K7)`, function() {
        let sr = seriesOf(500, 71)
        let noPos = { ...sr, label: sr.label.map((v) => (v === 1 ? 0 : v)) }
        let r = aucIncrement([noPos], { minClass: 1 })
        assert.deepStrictEqual(r.eligible, [false])
        assert.ok(Number.isNaN(r.v) && Number.isNaN(r.each[0]))
        let allMiss = { ...sr, score: sr.score.map(() => 'NP') }
        let r2 = aucIncrement([allMiss], { minClass: 1 })
        assert.ok(Number.isNaN(r2.v) && r2.detail[0].nPos === 0 && r2.detail[0].nNeg === 0)
        //數字字串(含頭尾空白、科學記號)與數值相同
        let str = { ...sr, score: sr.score.map((v) => (typeof v === 'number' ? ` ${v.toExponential()} ` : v)), covariates: sr.covariates.map((c) => c.map((v) => (Number.isFinite(v) ? String(v) : v))) }
        assert.deepStrictEqual(aucIncrement([str], { minClass: 1, strataBy: 1 }), aucIncrement([sr], { minClass: 1, strataBy: 1 }))
        //共變量之缺值: 該根不入(與把該根之目標設為缺值相同)
        let x1 = sr.covariates[1].map((v, i) => (i % 9 === 0 ? undefined : v))
        let viaLabel = { ...sr, label: sr.label.map((v, i) => (i % 9 === 0 ? null : v)) }
        assert.strictEqual(aucIncrement([{ ...sr, covariates: [sr.covariates[0], x1] }], { minClass: 1, strataBy: 1 }).v, aucIncrement([viaLabel], { minClass: 1, strataBy: 1 }).v)
    })

    it(`輸入之檢查: 拋錯訊息帶索引且不含傳入之值(K9); 嚴格鍵; 不可讀之陣列`, function() {
        let sr = seriesOf(60, 81)
        let SECRET = 'SECRET-813'
        let bad = [
            [() => aucIncrement([{ ...sr, label: sr.label.map((v, i) => (i === 5 ? 2 : v)) }]), 'invalid series[0].label[5]: must be 0, 1 or a missing value'],
            [() => aucIncrement([{ ...sr, covariates: [sr.covariates[0].map((v, i) => (i === 7 ? 1.5 : v))] }]), 'invalid series[0].covariates[0][7]: must be a rank within [0, 1] or a missing value'],
            [() => aucIncrement([{ ...sr, covariates: [] }]), 'invalid series[0].covariates: must be an array of 1 or 2 covariate series'],
            [() => aucIncrement([{ ...sr, covariates: [sr.covariates[0], sr.covariates[1], sr.covariates[0]] }]), 'invalid series[0].covariates: must be an array of 1 or 2 covariate series'],
            [() => aucIncrement([sr, { ...sr, covariates: [sr.covariates[0]] }]), 'invalid series[1].covariates: must be an array with the same number of covariate series as series[0].covariates'],
            [() => aucIncrement([{ ...sr, covariates: [sr.covariates[0].slice(1)] }]), 'invalid series[0].covariates[0]: must be an array with the same length as score'],
            [() => aucIncrement([sr], { strataBy: 2 }), 'invalid opt.strataBy: must be an index of the covariate series (less than the length of covariates)'],
            [() => aucIncrement([{ ...sr, hi: 61 }]), 'invalid series[0].hi: must be an integer with lo < hi <= the length of score'],
            [() => aucIncrement([]), 'invalid series: must be a non-empty array of { score, label, covariates, lo, hi }'],
            [() => aucIncrement([sr], { layers: 0 }), 'invalid opt.layers: must be an integer from 1 to 1000000'],
            [() => aucIncrement([sr], { strataBy: -1 }), 'invalid opt.strataBy: must be a non-negative integer'],
            [() => aucIncrement([sr], { minClass: 0 }), 'invalid opt.minClass: must be a positive integer'],
            [() => aucIncrement([sr], { regress: 'false' }), 'invalid opt.regress: must be a boolean'],
            [() => aucIncrement([sr], 'x'), 'invalid opt: must be a readable object'],
            [() => shiftAucIncrement([sr], [1, 2], { step: 0 }), 'invalid opt.step: must be a positive integer'],
            [() => shiftAucIncrement([sr], [1, 61]), 'invalid shifts[1]: must be distinct and non-zero modulo the length (hi - lo) of every segment'],
            [() => shiftAucIncrement([{ ...sr, phase: sr.score.map((_, i) => i % 6) }], [6]), 'invalid opt.step: must be a positive integer when a series has phase'],
        ]
        for (let [f, msg] of bad) {
            assert.throws(f, { message: msg })
        }
        //K9: 以特殊字串為無效之目標、層之共變量、位移
        for (let f of [
            () => aucIncrement([{ ...sr, label: [SECRET, ...sr.label.slice(1)].map((v, i) => (i === 0 ? 7 : v)) }]),
            () => aucIncrement([sr], { layers: SECRET }),
            () => shiftAucIncrement([sr], [SECRET]),
        ]) {
            let msg = null
            try {
                f()
            }
            catch (err) {
                msg = err.message
            }
            assert.ok(typeof msg === 'string' && msg.startsWith('invalid ') && !msg.includes(SECRET), '訊息須為固定詞彙且不含傳入之值')
        }
        //不可讀之陣列(已撤銷之 Proxy)
        let rv = () => {
            let { proxy, revoke } = Proxy.revocable([1, 2, 3], {})
            revoke()
            return proxy
        }
        for (let [name, f] of [
            ['series', () => aucIncrement(rv())],
            ['series[0].score', () => aucIncrement([{ ...sr, score: rv() }])],
            ['series[0].covariates', () => aucIncrement([{ ...sr, covariates: rv() }])],
            ['series[0].covariates[1]', () => aucIncrement([{ ...sr, covariates: [sr.covariates[0], rv()] }])],
            ['shifts', () => shiftAucIncrement([sr], rv())],
        ]) {
            assert.throws(f, { message: `invalid ${name}: must be a readable array` }, name)
        }
    })

    it(`回傳一般陣列; 不改動輸入; 自 WStatistic.mjs 具名匯出, 內部共用不匯出`, function() {
        let sr = seriesOf(120, 91)
        let copy = JSON.parse(JSON.stringify(sr))
        let r = aucIncrement([sr], { minClass: 1 })
        let t = shiftAucIncrement([sr], [3, 7, 11], { minClass: 1 })
        for (let a of [r.each, r.eligible, r.detail, r.detail[0].layers, r.detail[0].cov, t.each, t.eligible, t.nul, t.shifts]) {
            assert.ok(Array.isArray(a))
        }
        assert.deepStrictEqual(JSON.parse(JSON.stringify(sr)), copy)
        assert.strictEqual(typeof ws.aucIncrement, 'function')
        assert.strictEqual(typeof ws.shiftAucIncrement, 'function')
        for (let k of ['aucInc', 'residualOf', 'resid1', 'valueOf', 'readSeries']) {
            assert.strictEqual(ws[k], undefined, k)
        }
    })

})


describe(`unit-aucIncrement 循環位移檢驗(shiftAucIncrement; R13)`, function() {

    it(`單層、無迴歸、各序列皆可計: v、nul 與 shiftAuc 逐值相同(至 1 ulp), pHigh、pLow、nShift、nMissing、pMin 相同`, function() {
        let list = [seriesOf(720, 101, { lo: 60, hi: 660 }), seriesOf(720, 102, { lo: 30, hi: 630 }), seriesOf(720, 103, { lo: 0, hi: 600, signal: 0 })]
        //共變量於整段皆有值(使兩邊之評估之根相同)
        list = list.map((s) => ({ ...s, covariates: [s.covariates[0]] }))
        let shifts = makeShifts(600, { count: 40, seed: 5 })
        let a = shiftAucIncrement(list, shifts, { layers: 1, regress: false, minClass: 1 })
        let b = shiftAuc(list.map((s) => ({ score: s.score, label: s.label, lo: s.lo, hi: s.hi })), shifts)
        assert.ok(Math.abs(a.v - b.v) <= Math.pow(2, -52))
        a.nul.forEach((v, k) => assert.ok(Math.abs(v - b.nul[k]) <= Math.pow(2, -52), `位移 ${shifts[k]}`))
        for (let k of ['pHigh', 'pLow', 'nShift', 'nMissing', 'pMin']) {
            assert.strictEqual(a[k], b[k], k)
        }
        assert.ok(Math.abs(a.z - b.z) <= 1e-9 * Math.abs(b.z))
        assert.deepStrictEqual(a.shifts, b.shifts)
    })

    it(`單層、無迴歸時與 shiftAuc 相同之前提: 共變量有缺值之根不計入(等同該根之目標為缺值); 用於分層之共變量須在 [0, 1]`, function() {
        let sr = seriesOf(720, 104, { lo: 60, hi: 660 })
        sr = { ...sr, covariates: [sr.covariates[0]] }
        let shifts = makeShifts(600, { count: 40, seed: 5 })
        let opt = { layers: 1, regress: false, minClass: 1 }
        let gap = (a, bad) => a.map((v, i) => (i % 9 === 4 ? bad : v))
        let same = (a, b) => {
            assert.ok(Math.abs(a.v - b.v) <= Math.pow(2, -52), `v ${a.v} ${b.v}`)
            a.nul.forEach((v, k) => assert.ok(Math.abs(v - b.nul[k]) <= Math.pow(2, -52), `位移 ${shifts[k]}`))
            assert.strictEqual(a.pHigh, b.pHigh)
        }
        let full = shiftAuc([{ score: sr.score, label: sr.label, lo: sr.lo, hi: sr.hi }], shifts)
        let miss = shiftAucIncrement([{ ...sr, covariates: [gap(sr.covariates[0], null)] }], shifts, opt)
        same(miss, shiftAuc([{ score: sr.score, label: gap(sr.label, null), lo: sr.lo, hi: sr.hi }], shifts))
        assert.ok(Math.abs(miss.v - full.v) > 1e-6, `前提: 剔除之根改變讀數`)
        //不用於分層之共變量只須為有限數值, 其缺值同樣剔除該根
        let wide = sr.covariates[0].map((v) => v * 100 - 50)
        same(shiftAucIncrement([{ ...sr, covariates: [sr.covariates[0], wide] }], shifts, opt), full)
        same(shiftAucIncrement([{ ...sr, covariates: [sr.covariates[0], gap(wide, NaN)] }], shifts, opt), miss)
        //用於分層者超出 [0, 1] 即拋錯(只有 1 層時亦然)
        assert.throws(() => shiftAucIncrement([{ ...sr, covariates: [wide] }], shifts, opt), /^Error: invalid series\[0\]\.covariates\[0\]\[\d+\]: must be /)
        assert.throws(() => shiftAucIncrement([{ ...sr, covariates: [sr.covariates[0], wide] }], shifts, { ...opt, strataBy: 1 }), /^Error: invalid series\[0\]\.covariates\[1\]\[\d+\]: must be /)
    })

    it(`定義: 第 k 個對照 = 分數相對於目標 + 共變量 + 層循環位移 −shifts[k] 後之統計量(參考解); 反向之位移不同`, function() {
        let list = [seriesOf(400, 111, { lo: 10, hi: 370 }), seriesOf(400, 112, { lo: 40, hi: 400 })]
        let shifts = [7, 50, 123, 200, 333]
        let r = shiftAucIncrement(list, shifts, { strataBy: 1, minClass: 1 })
        shifts.forEach((k, t) => {
            let ref = (refValue(numOf(rotated(list[0], k)), { strataBy: 1 }) + refValue(numOf(rotated(list[1], k)), { strataBy: 1 })) / 2
            assert.ok(Math.abs(r.nul[t] - ref) < 1e-12, `位移 ${k}: ${r.nul[t]} vs ${ref}`)
        })
        assert.ok(Math.abs(r.v - (refValue(numOf(list[0]), { strataBy: 1 }) + refValue(numOf(list[1]), { strataBy: 1 })) / 2) < 1e-12)
        //反向(+k)之位移與 −k 不同
        let rev = shifts.map((k) => (refValue(numOf(rotated(list[0], 360 - k)), { strataBy: 1 }) + refValue(numOf(rotated(list[1], 360 - k)), { strataBy: 1 })) / 2)
        assert.ok(rev.some((v, t) => Math.abs(v - r.nul[t]) > 1e-6))
    })

    it(`可計之序列以實際之對齊判定, 各位移沿用: 實際不可計之序列不入任何對照`, function() {
        let A = seriesOf(300, 121)
        let B = seriesOf(300, 122)
        //C: 實際之對齊下分數只在正樣本有值(負樣本 0 個 ⇒ 不可計), 位移後則正負皆有
        let C0 = seriesOf(300, 123)
        let C = { ...C0, score: C0.score.map((v, i) => (C0.label[i] === 1 ? 0.5 + 0.001 * i : null)) }
        let shifts = [5, 17, 101]
        let r = shiftAucIncrement([A, B, C], shifts, { minClass: 3 })
        let r2 = shiftAucIncrement([A, B], shifts, { minClass: 3 })
        assert.deepStrictEqual(r.eligible, [true, true, false])
        assert.deepStrictEqual(r.nul, r2.nul)
        //前提: C 於位移下可算(否則本案無鑑別力)
        assert.ok(Number.isFinite(aucIncrement([rotated(C, 5)], { minClass: 3 }).v), '前提: C 於位移 5 須可算')
    })

    it(`不可算之對照(位移後無正負皆有之層)兩尾皆算為不利(nMissing; 同 shiftAuc)`, function() {
        //分數只在前 10 根有值: 位移後與目標之有值之根錯開者不可算
        let n = 40
        let label = Array.from({ length: n }, (_, i) => (i < 20 ? i % 2 : null))
        let b = Array.from({ length: n }, (_, i) => ((i * 7) % 40 + 0.5) / 40)
        let score = Array.from({ length: n }, (_, i) => (i < 10 ? b[i] + 0.1 * (label[i] || 0) : null))
        let shifts = [5, 15, 25]
        let r = shiftAucIncrement([{ score, label, covariates: [b], lo: 0, hi: n }], shifts, { minClass: 1, layers: 1 })
        assert.ok(r.nMissing >= 1, `nMissing ${r.nMissing}`)
        let fin = r.nul.filter(Number.isFinite)
        assert.strictEqual(r.pHigh, (fin.filter((x) => x >= r.v - 1e-13 * Math.max(Math.abs(r.v), ...fin.map(Math.abs))).length + r.nMissing + 1) / (shifts.length + 1))
    })

    it(`相位: 給 opt.step 時段長與位移須為其倍數, 段內相位須連續`, function() {
        let sr = seriesOf(120, 131)
        let ph = sr.score.map((_, i) => i % 6)
        let ok = shiftAucIncrement([{ ...sr, phase: ph }], [6, 12, 18], { step: 6, minClass: 1 })
        assert.strictEqual(ok.nShift, 3)
        assert.throws(() => shiftAucIncrement([{ ...sr, phase: ph }], [6, 7], { step: 6 }), { message: 'invalid shifts[1]: must be a multiple of opt.step' })
        let ph2 = ph.slice()
        ph2[50] = 0
        assert.throws(() => shiftAucIncrement([{ ...sr, phase: ph2 }], [6], { step: 6 }), { message: /^invalid series\[0\]\.phase\[50\]: must be continuous/ })
    })

    it(`第一型錯誤(完整循環群、無訊號之 iid 資料): 5% 檢驗之拒絕率之二項 95% 下界 <= 5%`, function() {
        let rnd = pseudoRandom(141, true)
        let n = 40
        let R = 300
        let rej = 0
        let shifts = makeShifts(n, { minDistinct: 1 })
        for (let t = 0; t < R; t++) {
            let b = Array.from({ length: n }, () => rnd())
            let label = b.map((x) => (rnd() < 0.3 + 0.4 * x ? 1 : 0))
            let score = b.map((x) => Math.round((0.7 * x + 0.5 * rnd()) * 20) / 20)
            let r = shiftAucIncrement([{ score, label, covariates: [b], lo: 0, hi: n }], shifts, { layers: 2, minClass: 3 })
            if (r.pHigh <= 0.05) {
                rej++
            }
        }
        let p = rej / R
        let lo = p - 1.96 * Math.sqrt(p * (1 - p) / R)
        assert.ok(lo <= 0.05, `拒絕率 ${p}(下界 ${lo})`)
        //前提: 檢驗確會拒絕(完整群之精確 p 下名目約 2 / 40)
        assert.ok(rej > 0, '前提: 拒絕數須大於 0')
    })

})
