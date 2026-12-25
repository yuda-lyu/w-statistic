import assert from 'assert'
import fs from 'fs'
import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import jstat from 'jstat'
import * as ws from '../src/WStatistic.mjs'
import fitSurrogatePanel from '../src/fitSurrogatePanel.mjs'
import makeSurrogatePanel from '../src/makeSurrogatePanel.mjs'
import refRng from './tools/refRng.mjs'


//規則帳本 R14(無訊號之合成面板)
//  參考解: 相關以兩段式之直接公式(與實作之 core/corr.mjs 之減首值、縮放、simple-statistics sampleCorrelation 不同路徑); 合成以「先依序取出全部常態亂數、再組裝」之結構(與實作之就地遞推不同)


//pearsonRef, 兩段式之皮爾森相關(全同者 NaN)
let pearsonRef = (a, b) => {
    let n = a.length
    let ma = a.reduce((s, x) => s + x, 0) / n
    let mb = b.reduce((s, x) => s + x, 0) / n
    let sab = 0
    let saa = 0
    let sbb = 0
    for (let i = 0; i < n; i++) {
        sab += (a[i] - ma) * (b[i] - mb)
        saa += (a[i] - ma) ** 2
        sbb += (b[i] - mb) ** 2
    }
    return sab / Math.sqrt(saa * sbb)
}


//fitRef, 參數之定義式
let fitRef = (series) => {
    let clip = (x, a, b) => Math.min(b, Math.max(a, x))
    let tn = (r) => 2 * Math.sin(Math.PI * r / 6)
    let phi = series.map((s) => {
        let a = []
        let b = []
        for (let i = s.lo; i + 1 < s.hi; i++) {
            if (Number.isFinite(s.value[i]) && Number.isFinite(s.value[i + 1])) {
                a.push(s.value[i])
                b.push(s.value[i + 1])
            }
        }
        let r = a.length >= 30 ? pearsonRef(a, b) : NaN
        return clip(Number.isFinite(r) ? tn(r) : 0, -0.999, 0.999)
    })
    let cs = []
    for (let p = 0; p < series.length; p++) {
        for (let q = p + 1; q < series.length; q++) {
            let lo = Math.max(series[p].lo, series[q].lo)
            let hi = Math.min(series[p].hi, series[q].hi)
            let a = []
            let b = []
            for (let i = lo; i < hi; i++) {
                if (Number.isFinite(series[p].value[i]) && Number.isFinite(series[q].value[i])) {
                    a.push(series[p].value[i])
                    b.push(series[q].value[i])
                }
            }
            if (hi - lo >= 30 && a.length >= 30) {
                let r = pearsonRef(a, b)
                if (Number.isFinite(r)) {
                    cs.push(r)
                }
            }
        }
    }
    let rhoU = cs.length ? cs.reduce((s, x) => s + x, 0) / cs.length : 0
    let rho = clip(tn(rhoU), 0, 0.99)
    let phiC = clip(phi.reduce((s, x) => s + x, 0) / phi.length, -0.999, 0.999)
    let psi = phi.map((f) => clip((f - rho * phiC) / (1 - rho), -0.999, 0.999))
    return { phi, rho, phiC, psi, rhoU, nPair: cs.length }
}


//panelOfTruth, 已知結構之位階面板(高斯關聯之 AR(1) + 共同成分; 各欄逐筆相異; 部分位置缺值; 各序列之範圍不同)
let panelOfTruth = (n, K, seed, { phiC = 0.85, psi = 0.6, rho = 0.4 } = {}) => {
    let rnd = pseudoRandom(seed, true)
    let g = () => {
        let u = 0
        while (u <= 1e-300) {
            u = rnd()
        }
        return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rnd())
    }
    let ar = (a) => {
        let x = g()
        return Array.from({ length: n }, (_, i) => {
            if (i > 0) {
                x = a * x + Math.sqrt(1 - a * a) * g()
            }
            return x
        })
    }
    let c = ar(phiC)
    return Array.from({ length: K }, (_, j) => {
        let e = ar(psi)
        let value = e.map((x, i) => ((i + 13 * j) % 97 === 0 ? null : jstat.jStat.normal.cdf(Math.sqrt(rho) * c[i] + Math.sqrt(1 - rho) * x, 0, 1)))
        return { value, lo: 7 * j, hi: n - 5 * j }
    })
}


//makeRef, 合成之參考實作: 先依「共同成分之根數 + 各序列之根數」之次序取出全部常態亂數(Box–Muller 成對), 再組裝
let makeRef = (model, series, rnd) => {
    let n = series[0].value.length
    let lo = Math.min(...series.map((s) => s.lo))
    let hi = Math.max(...series.map((s) => s.hi))
    let need = (hi - lo) + series.reduce((a, s) => a + (s.hi - s.lo), 0)
    let z = []
    while (z.length < need) {
        let u = 0
        while (u <= 1e-300) {
            u = rnd()
        }
        let w = rnd()
        let rad = Math.sqrt(-2 * Math.log(u))
        z.push(rad * Math.cos(2 * Math.PI * w), rad * Math.sin(2 * Math.PI * w))
    }
    let k = 0
    let ar = (a, len) => {
        let out = []
        let x = 0
        for (let t = 0; t < len; t++) {
            x = t === 0 ? z[k++] : a * x + Math.sqrt(1 - a * a) * z[k++]
            out.push(x)
        }
        return out
    }
    let c = ar(model.phiC, hi - lo)
    return series.map((s, j) => {
        let e = ar(model.psi[j], s.hi - s.lo)
        return Array.from({ length: n }, (_, i) => (i >= s.lo && i < s.hi && Number.isFinite(s.value[i]) ? jstat.jStat.normal.cdf(Math.sqrt(model.rho) * c[i - lo] + Math.sqrt(1 - model.rho) * e[i - s.lo], 0, 1) : NaN))
    })
}


//numOf, 缺值轉 NaN
let numOf = (series) => series.map((s) => ({ ...s, value: s.value.map((v) => (typeof v === 'number' ? v : NaN)) }))


describe(`unit-surrogatePanel 無訊號之合成面板(R14)`, function() {

    it(`fitSurrogatePanel: 與定義式之參考解相同(4 組種子, 序列數 2 ~ 5, 含缺值與不同之範圍); 估計接近已知之結構`, function() {
        for (let seed = 1; seed <= 4; seed++) {
            let S = panelOfTruth(2000 + 91 * seed, 1 + seed, seed)
            let m = fitSurrogatePanel(S)
            let ref = fitRef(numOf(S))
            for (let k of ['rho', 'phiC', 'rhoU']) {
                assert.ok(Math.abs(m[k] - ref[k]) < 1e-12, `seed ${seed} ${k}: ${m[k]} vs ${ref[k]}`)
            }
            assert.strictEqual(m.nPair, ref.nPair)
            assert.strictEqual(m.nPair, (1 + seed) * seed / 2)
            m.phi.forEach((v, j) => assert.ok(Math.abs(v - ref.phi[j]) < 1e-12))
            m.psi.forEach((v, j) => assert.ok(Math.abs(v - ref.psi[j]) < 1e-12))
            //常態尺度之換算確有作用: rho 與 rhoU 不同、phi 與位階之 lag-1 不同
            assert.ok(Math.abs(m.rho - m.rhoU) > 1e-3, '前提: 常態尺度與均勻尺度須不同')
            //接近已知之結構(phiC 0.85、rho 0.4; 抽樣誤差內)
            assert.ok(Math.abs(m.rho - 0.4) < 0.12, `rho ${m.rho}`)
            assert.ok(Math.abs(m.phiC - (0.4 * 0.85 + 0.6 * 0.6)) < 0.08, `phiC ${m.phiC}`)
        }
    })

    it(`fitSurrogatePanel: 對數不足 30 ⇒ 該相關不用(phi 0、對不計); 全同 ⇒ 不可算; 負之同時相關 ⇒ rho 夾為 0; phi 夾於 ±0.999; 單一序列`, function() {
        let n = 400
        let up = Array.from({ length: n }, (_, i) => (i + 0.5) / n)
        //lag-1 之對 29 個(只有 30 根有值)⇒ phi 0; 30 個 ⇒ 採用(平滑 ⇒ 夾為 0.999)
        let few = up.map((v, i) => (i < 30 ? v : null))
        let ok = up.map((v, i) => (i < 31 ? v : null))
        let m1 = fitSurrogatePanel([{ value: few, lo: 0, hi: n }])
        let m2 = fitSurrogatePanel([{ value: ok, lo: 0, hi: n }])
        assert.strictEqual(m1.phi[0], 0)
        assert.strictEqual(m2.phi[0], 0.999)
        //全同 ⇒ phi 0
        assert.strictEqual(fitSurrogatePanel([{ value: up.map(() => 0.3), lo: 0, hi: n }]).phi[0], 0)
        //lag-1 為 −1(高低交替)⇒ phi 夾為 −0.999; 兩序列相同(平滑)⇒ rhoU 近 1、rho 夾為 0.99
        assert.strictEqual(fitSurrogatePanel([{ value: up.map((v, i) => (i % 2 ? 0.9 : 0.1)), lo: 0, hi: n }]).phi[0], -0.999)
        assert.strictEqual(fitSurrogatePanel([{ value: up, lo: 0, hi: n }, { value: up, lo: 0, hi: n }]).rho, 0.99)
        //單一序列: nPair 0、rho 0、psi = phi
        assert.deepStrictEqual([m2.nPair, m2.rho, m2.psi[0]], [0, 0, m2.phi[0]])
        //負之同時相關 ⇒ rho 夾為 0(rhoU 仍報實際值)
        let rnd = pseudoRandom(3, true)
        let a = up.map(() => rnd())
        let m3 = fitSurrogatePanel([{ value: a, lo: 0, hi: n }, { value: a.map((v) => 1 - v), lo: 0, hi: n }])
        assert.ok(m3.rhoU < -0.99 && m3.rho === 0)
        //交集短於 30 根 ⇒ 不計對
        let m4 = fitSurrogatePanel([{ value: a, lo: 0, hi: 230 }, { value: a, lo: 201, hi: n }])
        assert.strictEqual(m4.nPair, 0)
        let m5 = fitSurrogatePanel([{ value: a, lo: 0, hi: 231 }, { value: a, lo: 201, hi: n }])
        assert.strictEqual(m5.nPair, 1)
        //psi 之式與夾值: rho 大而 phi 小者夾為 −0.999
        let b = a.map((v, i) => (i % 2 ? v : 1 - v))
        let m6 = fitSurrogatePanel([{ value: up, lo: 0, hi: n }, { value: up, lo: 0, hi: n }, { value: b, lo: 0, hi: n }])
        m6.psi.forEach((p, j) => assert.strictEqual(p, Math.min(0.999, Math.max(-0.999, (m6.phi[j] - m6.rho * m6.phiC) / (1 - m6.rho)))))
    })

    it(`makeSurrogatePanel: 與參考實作(先取全部常態亂數再組裝)逐位相同(opt.rng 與 opt.seed); 同種子同結果、異種子不同`, function() {
        let S = panelOfTruth(800, 3, 11)
        let m = fitSurrogatePanel(S)
        let a = makeSurrogatePanel(m, S, { seed: 4201 })
        assert.deepStrictEqual(a, makeRef(m, numOf(S), pseudoRandom(4201, true)))
        assert.deepStrictEqual(makeSurrogatePanel(m, S, { seed: 4201 }), a)
        let b = makeSurrogatePanel(m, S, { seed: 4202 })
        assert.ok(b[0].some((v, i) => Number.isFinite(v) && v !== a[0][i]))
        //opt.rng
        let rng = pseudoRandom(99, true)
        assert.deepStrictEqual(makeSurrogatePanel(m, S, { rng }), makeRef(m, numOf(S), pseudoRandom(99, true)))
        //預設種子 1
        assert.deepStrictEqual(makeSurrogatePanel(m, S), makeSurrogatePanel(m, S, { seed: 1 }))
        //序列之序反轉(第 1 條之範圍不是聯集): 共同成分之範圍仍為聯集之首末
        let Sr = S.slice().reverse()
        let mr = fitSurrogatePanel(Sr)
        assert.ok(Sr[0].lo > 0 && Sr[0].hi < 800, '前提: 第 1 條之範圍須小於聯集')
        assert.deepStrictEqual(makeSurrogatePanel(mr, Sr, { seed: 5 }), makeRef(mr, numOf(Sr), pseudoRandom(5, true)))
    })

    it(`makeSurrogatePanel: 缺值之位置同輸入、範圍外為 NaN; 值在 (0, 1); 合成之結構接近輸入(lag-1、同時相關); 再估計 ≈ 原參數`, function() {
        let S = panelOfTruth(6000, 4, 21)
        let m = fitSurrogatePanel(S)
        let U = makeSurrogatePanel(m, S, { seed: 7 })
        U.forEach((u, j) => {
            assert.strictEqual(u.length, S[j].value.length)
            for (let i = 0; i < u.length; i++) {
                let has = i >= S[j].lo && i < S[j].hi && typeof S[j].value[i] === 'number'
                assert.strictEqual(Number.isFinite(u[i]), has)
                if (has) {
                    assert.ok(u[i] > 0 && u[i] < 1)
                }
            }
        })
        let m2 = fitSurrogatePanel(U.map((u, j) => ({ value: u, lo: S[j].lo, hi: S[j].hi })))
        assert.ok(Math.abs(m2.rho - m.rho) < 0.12, `rho ${m2.rho} vs ${m.rho}`)
        m2.phi.forEach((p, j) => assert.ok(Math.abs(p - m.phi[j]) < 0.06, `phi[${j}] ${p} vs ${m.phi[j]}`))
    })

    it(`makeSurrogatePanel: 無結構(rho 0、psi 0)時各值為獨立之均勻 (0, 1)(KS 統計量 < 1.95 ÷ √n); 均勻亂數為 0 時重取(不得出現 0、1 或 NaN)`, function() {
        let n = 20000
        let S = [{ value: Array.from({ length: n }, () => 0.5), lo: 0, hi: n }]
        //均勻亂數由測試自給(opt.rng): 本案驗合成(Φ 與遞推)之均勻性, 不驗預設亂數源之品質
        let u = makeSurrogatePanel({ rho: 0, phiC: 0, psi: [0] }, S, { rng: refRng(31) })[0]
        let s = u.slice().sort((x, y) => x - y)
        let D = 0
        s.forEach((v, i) => {
            D = Math.max(D, Math.abs((i + 1) / n - v), Math.abs(v - i / n))
        })
        //門檻取 KS 之 99.9% 臨界值 1.95 ÷ √n(不取 95% 之 1.36: 換亂數源之種子時, 真均勻亦有 5% 之機率超出而偶紅)
        assert.ok(D < 1.95 / Math.sqrt(n), `KS ${D}`)
        //前提: 若 Φ 換成其他(如不經 Φ 之夾值)則 KS 遠大於門檻
        let s2 = u.map((v) => Math.min(1, Math.max(0, jstat.jStat.normal.inv(v, 0, 1) * 0.2 + 0.5))).sort((x, y) => x - y)
        let D2 = 0
        s2.forEach((v, i) => {
            D2 = Math.max(D2, Math.abs((i + 1) / n - v))
        })
        assert.ok(D2 > 0.05, '前提: 非均勻者之 KS 須大')
        //均勻亂數之序列以 0 起首: 首次之 u 為 0 須重取
        let seq = [0, 0.25, 0.5, 0, 0.75, 0.125, 0.3, 0.6, 0.9, 0.1]
        let k = 0
        let v = makeSurrogatePanel({ rho: 0.3, phiC: 0.5, psi: [0.2] }, [{ value: [0.1, 0.2, 0.3], lo: 0, hi: 3 }], { rng: () => seq[k++ % seq.length] })[0]
        assert.ok(v.every((x) => Number.isFinite(x) && x > 0 && x < 1), JSON.stringify(v))
    })

    it(`輸入之檢查: 拋錯帶索引且不含傳入之值(K9); 嚴格鍵; model; 不可讀之陣列`, function() {
        let S = [{ value: [0.1, 0.2, 0.3, 0.4], lo: 0, hi: 4 }, { value: [0.5, 0.6, 0.7, 0.8], lo: 1, hi: 4 }]
        let m = fitSurrogatePanel(S)
        let SECRET = 'SECRET-814'
        let thrower = () => {
            throw new Error(SECRET)
        }
        let bad = [
            [() => fitSurrogatePanel([{ value: [0.1, 1.2], lo: 0, hi: 2 }]), 'invalid series[0].value[1]: must be a rank within [0, 1] or a missing value'],
            [() => fitSurrogatePanel([S[0], { value: [0.1], lo: 0, hi: 1 }]), 'invalid series[1].value: must be an array with the same length as series[0].value'],
            [() => fitSurrogatePanel([{ value: [0.1, 0.2], lo: 1, hi: 1 }]), 'invalid series[0].hi: must be an integer with lo < hi <= the length of value'],
            [() => fitSurrogatePanel([]), 'invalid series: must be a non-empty array of { value, lo, hi }'],
            [() => fitSurrogatePanel([5]), 'invalid series[0]: must be an object'],
            [() => makeSurrogatePanel(m, S, { seed: -1 }), 'invalid opt.seed: must be an integer from 0 to 4294967295'],
            [() => makeSurrogatePanel(m, S, { rng: 5 }), 'invalid opt.rng: must be a function'],
            [() => makeSurrogatePanel(m, S, { seed: 1, rng: () => 0.5 }), 'invalid opt.rng: must be omitted when opt.seed is given'],
            [() => makeSurrogatePanel(m, S, { rng: () => 1 }), 'invalid opt.rng: must be a function that returns numbers within [0, 1)'],
            [() => makeSurrogatePanel(m, S, { rng: thrower }), 'invalid opt.rng: must be a function that returns numbers within [0, 1)'],
            [() => makeSurrogatePanel(m, S, 'x'), 'invalid opt: must be a readable object'],
            [() => makeSurrogatePanel({ ...m, rho: 1 }, S), 'invalid model.rho: must be a number within [0, 1)'],
            [() => makeSurrogatePanel({ ...m, phiC: -1 }, S), 'invalid model.phiC: must be a number within (-1, 1)'],
            [() => makeSurrogatePanel({ ...m, psi: [0.1] }, S), 'invalid model.psi: must be an array with one coefficient for each series'],
            [() => makeSurrogatePanel({ ...m, psi: [0.1, SECRET] }, S), 'invalid model.psi[1]: must be a number within (-1, 1)'],
            [() => makeSurrogatePanel(null, S), 'invalid model: must be an object'],
        ]
        for (let [f, msg] of bad) {
            assert.throws(f, { message: msg })
        }
        //數字字串(K7): model 與 value
        let a = makeSurrogatePanel({ rho: String(m.rho), phiC: ` ${m.phiC} `, psi: m.psi.map(String) }, S.map((s) => ({ ...s, value: s.value.map(String) })), { seed: 3 })
        assert.deepStrictEqual(a, makeSurrogatePanel(m, S, { seed: 3 }))
        assert.deepStrictEqual(fitSurrogatePanel(S.map((s) => ({ ...s, value: s.value.map(String) }))), m)
        //不可讀之陣列
        let rv = () => {
            let { proxy, revoke } = Proxy.revocable([1, 2, 3], {})
            revoke()
            return proxy
        }
        assert.throws(() => fitSurrogatePanel(rv()), { message: 'invalid series: must be a readable array' })
        assert.throws(() => fitSurrogatePanel([{ value: rv(), lo: 0, hi: 1 }]), { message: 'invalid series[0].value: must be a readable array' })
        assert.throws(() => makeSurrogatePanel({ ...m, psi: rv() }, S), { message: 'invalid model.psi: must be a readable array' })
    })

    it(`序列數很多時照算(範圍之聯集以 arrMin、arrMax 取得, 不以展開呼叫 Math.min、Math.max: 引數個數有上限); src 內無該寫法`, function() {
        let m = 200000
        let S = Array.from({ length: m }, (_, i) => ({ value: [0.5, 0.5, 0.5], lo: i === m - 1 ? 0 : 1, hi: i === m - 2 ? 3 : 2 }))
        let U = makeSurrogatePanel({ rho: 0.5, phiC: 0.5, psi: S.map(() => 0) }, S, { seed: 1 })
        assert.strictEqual(U.length, m)
        //範圍之聯集為 [0, 3): 首末各由一條序列決定, 其值皆須有
        assert.deepStrictEqual(U[m - 1].map((v) => Number.isFinite(v)), [true, true, false])
        assert.deepStrictEqual(U[m - 2].map((v) => Number.isFinite(v)), [false, true, true])
        assert.deepStrictEqual(U[0].map((v) => Number.isFinite(v)), [false, true, false])
        //掃描
        let spread = (text) => (text.match(/Math\.(min|max)\(\s*\.\.\./g) || []).length
        assert.strictEqual(spread('let a = Math.min(...arr) + Math.max( ...arr)'), 2, '掃描器自測')
        assert.strictEqual(spread('let a = Math.min(b, c)'), 0, '掃描器自測')
        let files = fs.readdirSync('./src').filter((f) => f.endsWith('.mjs')).concat(fs.readdirSync('./src/core').map((f) => `core/${f}`))
        assert.ok(files.length >= 60, '前提: 掃描範圍')
        assert.deepStrictEqual(files.filter((f) => spread(fs.readFileSync(`./src/${f}`, 'utf8')) > 0), [])
    })

    it(`回傳一般陣列; 不改動輸入; 自 WStatistic.mjs 具名匯出, 內部共用不匯出`, function() {
        let S = panelOfTruth(300, 2, 41)
        let copy = JSON.parse(JSON.stringify(S))
        let m = fitSurrogatePanel(S)
        let U = makeSurrogatePanel(m, S, { seed: 1 })
        for (let x of [m.phi, m.psi, U, U[0], U[1]]) {
            assert.ok(Array.isArray(x))
        }
        assert.deepStrictEqual(JSON.parse(JSON.stringify(S)), copy)
        assert.strictEqual(typeof ws.fitSurrogatePanel, 'function')
        assert.strictEqual(typeof ws.makeSurrogatePanel, 'function')
        for (let k of ['surrogate', 'fitOf', 'panelOf', 'gaussOf']) {
            assert.strictEqual(ws[k], undefined, k)
        }
    })

})
