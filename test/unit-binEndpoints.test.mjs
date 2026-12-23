import assert from 'assert/strict'
import bin from '../src/bin.mjs'
import histGen from '../src/histGen.mjs'
import arrNormHist from '../src/arrNormHist.mjs'
import refRng from './tools/refRng.mjs'


//規則帳本 R24: 直方圖類之分組——依組數分組者首組左端即資料最小值(或 opt.min)、末組右端即資料最大值(或 opt.max);
//範圍內之每個有效數值恰入一組(首組含左端, 其後各組為 (min, max]), 數學上恰在內部組界之值一律歸左組, 不因捨入或資料之單位而換組。
describe(`直方圖類之分組: 首末端、計數與組界之值(R24)`, function() {

    let run = (arr, opt) => histGen(arr, (p) => p.curveX.map(() => 0), opt)
    let total = (gs) => gs.reduce((u, v) => u + v.arr.length, 0)

    //check: 每個值恰入一組且組別合乎 (min, max] 之慣例, 首末端恰為 lo、hi
    let check = (gs, vs, { n, lo, hi }, tag) => {
        assert.equal(gs.length, n, `組數 ${tag}`)
        assert.deepEqual([gs[0].min, gs[n - 1].max], [lo, hi], `首末端 ${tag}`)
        let got = gs.flatMap((v) => v.arr).sort((x, y) => x - y)
        let want = vs.filter((v) => v >= lo && v <= hi).sort((x, y) => x - y)
        assert.deepEqual(got, want, `範圍內之值各計入一次 ${tag}`)
        gs.forEach((g, i) => {
            assert.ok(g.arr.every((v) => (i === 0 ? v >= g.min : v > g.min) && v <= g.max), `第 ${i} 組之值在組內 ${tag}`)
        })
    }

    it(`0.1～0.9 分為原會漏計最大值之各組數: 9 個值全數計入, 末組含 0.9`, function() {
        let a = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
        for (let n of [3, 4, 6, 8, 10, 12, 18, 21, 24, 30, 31, 38]) {
            let gs = bin(a, n)
            check(gs, a, { n, lo: 0.1, hi: 0.9 }, `n=${n}`)
            assert.ok(gs[n - 1].arr.includes(0.9), `末組含最大值 n=${n}`)
        }
    })

    it(`隨機資料 600 組(個數 5、30、400, 組數 1～60, 數值大小跨 12 個數量級): 每個值恰入一組, 首末端即資料之最小與最大`, function() {
        let R = refRng(947001)
        for (let k = 0; k < 600; k++) {
            let m = [5, 30, 400][k % 3]
            let n = 1 + Math.floor(R() * 60)
            let scale = 10 ** Math.floor(R() * 12 - 6)
            let shift = (R() - 0.5) * scale * 10
            let a = Array.from({ length: m }, () => shift + R() * scale)
            check(bin(a, n), a, { n, lo: Math.min(...a), hi: Math.max(...a) }, `k=${k} n=${n} m=${m}`)
        }
    })

    it(`給 opt.min、opt.max: 首末端即所給之值, 恰在兩端之值計入, 範圍外者不計`, function() {
        let R = refRng(947002)
        for (let k = 0; k < 200; k++) {
            let n = 1 + Math.floor(R() * 40)
            let lo = R() * 0.3
            let hi = 0.6 + R() * 0.3
            let a = [lo, hi, ...Array.from({ length: 30 }, () => R())]
            let gs = bin(a, n, { min: lo, max: hi })
            check(gs, a, { n, lo, hi }, `k=${k} n=${n}`)
            assert.ok(total(gs) < a.length, `前提: 有範圍外之值 k=${k}`)
        }
    })

    it(`數字字串與無效值混雜: 只計有效數值, 最大值(字串 '0.9')計入`, function() {
        let gs = bin(['0.1', 0.2, 'abc', null, '0.9', Infinity, 0.5], 8)
        assert.deepEqual([total(gs), gs[7].max, gs[7].arr], [4, 0.9, [0.9]])
    })

    it(`histGen 不給 dx(預設 30 組與指定 n)與 arrNormHist: 計數總和即資料個數, 末端即資料最大值`, async function() {
        let R = refRng(947003)
        for (let k = 0; k < 60; k++) {
            let a = Array.from({ length: 40 }, () => R() * 3 - 1)
            let hi = Math.max(...a)
            for (let opt of [undefined, { n: 8 }, { n: 41 }]) {
                let r = await run(a, opt)
                assert.deepEqual([r.counts.reduce((u, v) => u + v, 0), r.max], [a.length, hi], `histGen k=${k} ${JSON.stringify(opt)}`)
            }
            let h = await arrNormHist(a)
            assert.deepEqual([h.bins.reduce((u, v) => u + v.counts, 0), h.max], [a.length, hi], `arrNormHist k=${k}`)
        }
    })

    //refCounts, 以整數精確運算之參考解: V、lo、hi 皆為整數, 組別 = ⌈(v − lo)·n ÷ (hi − lo)⌉ − 1, 限於 0..n−1
    let refCounts = (V, lo, hi, n) => {
        let c = Array(n).fill(0)
        for (let v of V) {
            let p = BigInt(v - lo) * BigInt(n)
            let q = BigInt(hi - lo)
            let i = Number(p / q) + (p % q ? 1 : 0) - 1
            c[Math.min(Math.max(i, 0), n - 1)]++
        }
        return c
    }
    let countsOf = (gs) => gs.map((g) => g.arr.length)

    it(`恰在組界之值歸左組(使用端常見之十進位資料): 1.1～6.6 分 5 組, 4.4 於 (3.3, 4.4]`, function() {
        let gs = bin([1.1, 2.2, 3.3, 4.4, 5.5, 6.6], 5)
        assert.deepEqual(gs.map((g) => g.arr), [[1.1, 2.2], [3.3], [4.4], [5.5], [6.6]])
    })

    let units = { '÷1000': (v) => v / 1000, '÷1000 再 ×3.7': (v) => v / 1000 * 3.7, '÷1000 再 ×1e-9': (v) => v / 1000 * 1e-9, '+1e8 再 ÷1000': (v) => (v + 1e8) / 1000, '×1': (v) => v }
    for (let [tag, f] of Object.entries(units)) {
        it(`與整數精確運算之參考解對拍(${tag}): 1000 組資料之各組計數全同, 其中約半數之值恰在組界`, function() {
            let R = refRng(947004)
            let ri = (a, b) => a + Math.floor(R() * (b - a + 1))
            let nEdge = 0
            for (let k = 0; k < 1000; k++) {
                let n = ri(1, 40)
                let st = ri(1, 60)
                let lo = ri(-3000, 3000)
                let hi = lo + n * st
                let V = [lo, hi, ...Array.from({ length: ri(1, 40) }, () => (R() < 0.5 ? lo + ri(0, n) * st : ri(lo, hi)))]
                nEdge += V.filter((v) => v > lo && v < hi && (v - lo) % st === 0).length
                let gs = bin(V.map(f), n)
                assert.deepEqual(countsOf(gs), refCounts(V, lo, hi, n), `k=${k} lo=${lo} hi=${hi} n=${n}`)
                check(gs, V.map(f), { n, lo: f(lo), hi: f(hi) }, `k=${k}`)
            }
            assert.ok(nEdge > 5000, `前提: 恰在內部組界之值 ${nEdge}`)
        })
    }

    it(`histGen 給 dx: 恰為 dx 倍數之值歸左組, 1000 組與參考解全同(原 0.7 × 3 = 2.0999999999999996 而 2.1 歸右組)`, async function() {
        let R = refRng(947005)
        let ri = (a, b) => a + Math.floor(R() * (b - a + 1))
        assert.ok(0.7 * 3 < 2.1, '前提')
        assert.deepEqual((await run([0, 2.1, 2.8], { dx: 0.7 })).counts, [1, 0, 1, 1])
        for (let k = 0; k < 1000; k++) {
            let m = ri(20, 400)
            let V = Array.from({ length: ri(1, 14) }, () => {
                let v = ri(-2000, 2000)
                return R() < 0.5 ? Math.round(v / m) * m : v
            })
            let kLo = Math.floor(Math.min(...V) / m)
            let n = Math.max(1, Math.ceil(Math.max(...V) / m) - kLo)
            let r = await run(V.map((v) => v / 1000), { dx: m / 1000 })
            assert.deepEqual(r.counts, refCounts(V, kLo * m, (kLo + n) * m, n), `k=${k} m=${m} V=${V}`)
        }
    })

    it(`大整數(微秒時間戳量級)以 1～3 分組: 鄰近之相異整數不得因容差而併入同一側`, async function() {
        let R = refRng(947006)
        let ri = (a, b) => a + Math.floor(R() * (b - a + 1))
        for (let base of [1.79e12, 1.79e15, 4e15]) {
            for (let k = 0; k < 100; k++) {
                let dx = ri(1, 3)
                let lo = Math.ceil(base / dx) * dx
                let n = ri(2, 40)
                let hi = lo + n * dx
                let V = [lo, hi, ...Array.from({ length: 30 }, () => ri(0, hi - lo) + lo)]
                assert.deepEqual((await run(V, { dx })).counts, refCounts(V, lo, hi, n), `base=${base} k=${k} dx=${dx} n=${n}`)
            }
        }
    })

    it(`大整數不給 dx: 組寬為整數與半整數(組界皆可精確表示)者, 恰在內部組界之值皆歸左組, 與參考解全同`, function() {
        let R = refRng(947008)
        let ri = (a, b) => a + Math.floor(R() * (b - a + 1))
        let nEdge = 0
        for (let base of [-4e15, -1.79e15, 1.79e12, 1.79e15, 4e15]) {
            for (let k = 0; k < 200; k++) {
                //w2 為組寬之 2 倍: 絕對值小於 2^52 者以 0.5 為最小間隔, 組界恰為 0.5 之倍數方可精確表示; span 須為整數
                let n = ri(2, 40)
                let w2 = ri(1, 120)
                w2 = (w2 * n) % 2 === 0 ? w2 : w2 + 1
                let span = w2 * n / 2
                let lo = base + ri(-1000, 1000)
                let hi = lo + span
                let edges = Array.from({ length: n - 1 }, (_, i) => (i + 1) * span / n).filter(Number.isInteger)
                let V = [lo, hi, ...Array.from({ length: 30 }, () => (edges.length > 0 && R() < 0.5 ? lo + edges[ri(0, edges.length - 1)] : lo + ri(0, span)))]
                nEdge += V.filter((v) => edges.includes(v - lo)).length
                assert.deepEqual(countsOf(bin(V, n)), refCounts(V, lo, hi, n), `base=${base} k=${k} n=${n} span=${span}`)
            }
        }
        assert.ok(nEdge > 5000, `前提: 恰在內部組界之值 ${nEdge}`)
    })

    it(`資料只差捨入誤差(0.3 與 0.1 + 0.2)時每個值仍恰入一組`, function() {
        let a = [0.3, 0.1 + 0.2, 0.3, 0.3]
        check(bin(a), a, { n: 30, lo: 0.3, hi: 0.1 + 0.2 }, '預設 30 組')
        let R = refRng(947007)
        for (let k = 0; k < 500; k++) {
            let c = R() + 0.5
            let vs = Array.from({ length: 20 }, () => c + Math.floor(R() * 30) * Number.EPSILON / 2)
            let n = 2 + Math.floor(R() * 59)
            let lo = Math.min(...vs)
            let hi = Math.max(...vs)
            if (hi > lo) {
                check(bin(vs, n), vs, { n, lo, hi }, `k=${k} n=${n}`)
            }
        }
    })

    it(`全部相同: 首組收下全部之值; opt.min 大於 opt.max: 各組皆空`, function() {
        assert.deepEqual(countsOf(bin([0.7, 0.7, 0.7], 4)), [3, 0, 0, 0])
        assert.deepEqual(countsOf(bin([1, 2, 3], 3, { min: 3, max: 1 })), [0, 0, 0])
    })

    it(`組之兩端相加溢位時中點仍為有限值`, function() {
        let gs = bin([0, 1.7e308], 2)
        gs.forEach((g, i) => assert.ok(Math.abs(g.avg / [4.25e307, 1.275e308][i] - 1) < 1e-15, `第 ${i} 組 ${g.avg}`))
    })

    it(`最小之資料值恰在內部組界(組界算得略低於該值, opt.min 低於資料): 仍歸左組`, function() {
        let gs = bin([0.1, 0.3], 3, { min: 0, max: 0.3 })
        assert.deepEqual(gs.map((g) => g.arr), [[0.1], [], [0.3]])
        assert.equal(gs[0].max, 0.1)
    })

    it(`極小值(次正規數)之中點不因先除再加而失真`, function() {
        let gs = bin([5e-324, 5e-324], 1)
        assert.deepEqual([gs.length, gs[0].avg, gs[0].arr.length], [1, 5e-324, 2])
    })

    it(`histGen 不給 dx: 組寬為全範圍除以組數, 不受首個內部組界取資料值影響`, async function() {
        let r = await run([1.1, 4.3999999999999995, 4.4, 6.6, 2.2], { n: 5 })
        assert.equal(r.barWidth, (6.6 - 1.1) / 5)
        let q = await run([0, 0.1 + 0.2, 0.9], { n: 3 })
        assert.deepEqual([q.bins[0].max, q.barWidth, q.counts], [0.1 + 0.2, 0.9 / 3, [2, 0, 1]])
    })

})
