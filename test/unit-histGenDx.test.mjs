import assert from 'assert'
import histGen from '../src/histGen.mjs'
import arrNormHist from '../src/arrNormHist.mjs'
import arrGammaHist from '../src/arrGammaHist.mjs'
import arrLogNormHist from '../src/arrLogNormHist.mjs'
import refRng from './tools/refRng.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R20: histGen 給 opt.dx(正之有效數字)時之分組——組之邊界為 dx 之整數倍, 組寬 dx, 組數 = ⌈最大值 ÷ dx⌉ − ⌊最小值 ÷ dx⌋(兩者相等時 1 組),
//首、末邊界不窄於資料之最小、最大, 每個有效數值恰入一組; barWidth = dx; 密度積分為 1。opt.dx 非正數者視為未給。
describe(`histGen 給 opt.dx 之分組(R20)`, function() {

    let fun = (p) => p.curveX.map(() => 0)
    let near = (a, b, tol) => Math.abs(a - b) <= tol
    let run = (arr, opt) => histGen(arr, fun, opt)
    let widthsOf = (r) => r.bins.map((b) => b.max - b.min)

    //expect: 組數、各組之計數、首末邊界、組寬; 另驗密度積分為 1、barWidth、計數總和(每個有效值恰入一組)
    let check = (r, { dx, counts, lo, hi }, nData) => {
        assert.strictEqual(r.bins.length, counts.length, `組數`)
        assert.deepStrictEqual(r.counts, counts, `各組計數`)
        assert.strictEqual(counts.reduce((u, v) => u + v, 0), nData, `前提: 期望之計數總和即資料個數`)
        assert.strictEqual(r.counts.reduce((u, v) => u + v, 0), nData, `每個有效值恰入一組`)
        assert.strictEqual(r.barWidth, dx)
        assert.ok(near(r.min, lo, 1e-12) && near(r.max, hi, 1e-12), `首末邊界 ${r.min}, ${r.max}`)
        for (let w of widthsOf(r)) {
            assert.ok(near(w, dx, 1e-9 * Math.max(1, Math.abs(dx))), `組寬 ${w} 應為 ${dx}`)
        }
        assert.ok(near(r.pdfs.reduce((u, v) => u + v * dx, 0), 1, 1e-12), `密度積分`)
    }

    it(`dx 0.1、資料 0.1～0.9(使用端回報之缺陷): 8 組、寬 0.1, 最大值 0.9 計入`, async function() {
        let a = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
        let r = await run(a, { dx: 0.1 })
        //(min, max] 之慣例(首組含左端): 0.1、0.2 於首組, 其後每值一組
        check(r, { dx: 0.1, counts: [2, 1, 1, 1, 1, 1, 1, 1], lo: 0.1, hi: 0.9 }, a.length)
        assert.ok(near(r.pdfs[0], 2 / (9 * 0.1), 1e-12))
    })

    it(`範圍非整數之各案: dx 0.3 得 3 組、dx 0.5 得 9 組(修前依 round(範圍) ÷ dx 推組數)`, async function() {
        let a = [0.1, 0.2, 0.3, 0.45, 0.55, 0.7, 0.8, 0.9]
        check(await run(a, { dx: 0.3 }), { dx: 0.3, counts: [3, 2, 3], lo: 0, hi: 0.9 }, a.length)
        let b = [0, 1.2, 2.2, 4.4]
        check(await run(b, { dx: 0.5 }), { dx: 0.5, counts: [1, 0, 1, 0, 1, 0, 0, 0, 1], lo: 0, hi: 4.5 }, b.length)
    })

    it(`資料全同: 1 組, 組寬 dx(修前 30 組寬 0 或寬 dx ÷ 30)`, async function() {
        check(await run([5, 5, 5], { dx: 1 }), { dx: 1, counts: [3], lo: 5, hi: 6 }, 3)
        check(await run([0.25, 0.25], { dx: 0.1 }), { dx: 0.1, counts: [2], lo: 0.2, hi: 0.3 }, 2)
    })

    it(`資料恰為 dx 之倍數而商之捨入偏下(0.3 ÷ 0.1 = 2.9999999999999996): 邊界仍取該倍數, 不多出空組`, async function() {
        assert.ok(0.3 / 0.1 < 3, `前提: 商之捨入偏下`)
        check(await run([0.3, 0.7], { dx: 0.1 }), { dx: 0.1, counts: [1, 0, 0, 1], lo: 0.3, hi: 0.7 }, 2)
        let a = [-0.9, -0.5, -0.1]
        check(await run(a, { dx: 0.1 }), { dx: 0.1, counts: [1, 0, 0, 1, 0, 0, 0, 1], lo: -0.9, hi: -0.1 }, a.length)
    })

    it(`整數範圍與大偏移(修前即正確之組數不變)`, async function() {
        check(await run([1, 2, 3, 7, 11], { dx: 1 }), { dx: 1, counts: [2, 1, 0, 0, 0, 1, 0, 0, 0, 1], lo: 1, hi: 11 }, 5)
        check(await run([0, 1, 5], { dx: 2 }), { dx: 2, counts: [2, 0, 1], lo: 0, hi: 6 }, 3)
        check(await run([1e12, 1e12 + 5], { dx: 1 }), { dx: 1, counts: [1, 0, 0, 0, 1], lo: 1e12, hi: 1e12 + 5 }, 2)
    })

    it(`參考解(整數運算)對拍: 隨機之千分位資料與千分位組寬, 組數 = ⌈max ÷ m⌉ − ⌊min ÷ m⌋(至少 1), 每個值恰入一組, 組寬 dx`, async function() {
        let R = refRng(944003)
        let nCase = 0
        let nExact = 0
        for (let t = 0; t < 400; t++) {
            let m = 1 + Math.floor(R() * (t % 3 === 0 ? 7 : 400))
            let nData = 1 + Math.floor(R() * 12)
            let V = Array.from({ length: nData }, () => {
                let v = Math.floor(R() * 4000) - 2000
                return R() < 0.4 ? Math.round(v / m) * m : v //四成恰為倍數
            })
            let vmin = Math.min(...V)
            let vmax = Math.max(...V)
            if ((vmax - vmin) / m > 200) {
                continue
            }
            let kLo = Math.floor(vmin / m)
            let kHi = Math.ceil(vmax / m)
            let nBin = Math.max(1, kHi - kLo)
            nExact += V.filter((v) => v % m === 0).length
            let dx = m / 1000
            let r = await run(V.map((v) => v / 1000), { dx })
            let tag = `m=${m} V=${V}`
            assert.strictEqual(r.bins.length, nBin, `組數 ${tag}`)
            assert.strictEqual(r.counts.reduce((u, v) => u + v, 0), nData, `每值入組 ${tag}`)
            assert.ok(near(r.min, kLo * m / 1000, 1e-9) && near(r.max, Math.max(kHi, kLo + 1) * m / 1000, 1e-9), `首末邊界 ${tag}: ${r.min}, ${r.max}`)
            for (let w of widthsOf(r)) {
                assert.ok(near(w, dx, 1e-9), `組寬 ${w} ${tag}`)
            }
            nCase++
        }
        assert.ok(nCase > 250 && nExact > 100, `前提: 有效案數 ${nCase}、恰為倍數之值 ${nExact}`)
    })

    it(`組寬遠大於資料: 非倍數之值不得視為 0 之倍數(商之容差相對於商, 不是絕對值), 組寬仍為 dx`, async function() {
        let r = await run([-2, -1], { dx: 1e300 })
        assert.deepStrictEqual(r.counts, [2])
        assert.deepStrictEqual([r.min, r.max], [-1e300, 0])
        let s = await run([1, 2], { dx: 1e300 })
        assert.deepStrictEqual(s.counts, [2])
        assert.deepStrictEqual([s.min, s.max], [0, 1e300])
    })

    it(`opt.dx 非正數(0、負數)視為未給, 同非數值(修前密度為 Infinity 或負值)`, async function() {
        let a = [1, 2, 3, 4, 7]
        for (let base of [{}, { n: 5 }]) {
            let want = await run(a, base)
            for (let dx of [0, -0, -1, '-0.5', '0']) {
                assert.deepStrictEqual(await run(a, { ...base, dx }), want, `dx ${String(dx)}`)
            }
        }
    })

    it(`直方圖系(arrNormHist、arrLogNormHist、arrGammaHist)之 dx 同一分組`, async function() {
        let a = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]
        for (let [name, f] of [['arrNormHist', arrNormHist], ['arrGammaHist', arrGammaHist], ['arrLogNormHist', arrLogNormHist]]) {
            let r = await f(a, { dx: 0.1 })
            assert.strictEqual(r.bins.length, 8, name)
            assert.strictEqual(r.bins.reduce((u, b) => u + b.counts, 0), a.length, `${name} 每值入組`)
            assert.ok(near(r.barWidth, 0.1, 0), name)
        }
    })

    it(`交予 fun 之物件含 arr、min、max、barWidth、bins、counts、pdfs、curveX, 皆同回傳之同名欄位(給與不給 dx)`, async function() {
        let a = [0.1, 0.2, 0.3, 'x', 0.45, 0.9]
        for (let opt of [{ dx: 0.3 }, { n: 4, nCurve: 6 }]) {
            let got = null
            let r = await histGen(a, (p) => {
                got = p
                return p.curveX
            }, opt)
            let keys = ['arr', 'min', 'max', 'barWidth', 'bins', 'counts', 'pdfs', 'curveX']
            assert.deepStrictEqual(Object.keys(got), keys)
            for (let k of keys) {
                assert.ok(got[k] !== undefined, k)
                assert.deepStrictEqual(got[k], r[k], k)
            }
            assert.deepStrictEqual(r.curveY, r.curveX)
        }
    })

    it(`組邊界(dx 之整數倍)超出有限數值, 以 opt.dx 之固定訊息失敗, 直方圖系相同, 不外露內部函數之訊息`, async function() {
        let MSG = 'invalid opt.dx: must be small enough to keep the bin edges finite'
        let MAX = Number.MAX_VALUE
        let failOf = (p) => p.then(() => 'resolved', errText)
        for (let [name, arr, dx] of [
            ['上界溢位, 資料全同', [1.5e308, 1.5e308], 1e308],
            ['下界溢位, 資料全同', [-1.5e308, -1.5e308], 1e308],
            ['上界溢位, 資料為 dx 之倍數', [1e308, 1e308], 1e308],
            ['上界溢位, 多組', [1, 1.5e308], 1e308],
            ['下界溢位, 多組', [-1.5e308, 1], 1e308],
            ['兩側皆溢位', [-MAX, MAX], 1e308],
            ['數字字串之 dx', [1.5e308, 1.5e308], '1e308'],
        ]) {
            for (let [fn, f] of [['histGen', run], ['arrNormHist', arrNormHist], ['arrLogNormHist', arrLogNormHist]]) {
                assert.strictEqual(await failOf(f(arr, { dx })), MSG, `${fn} ${name}`)
            }
        }
        //arrGammaHist 先以資料擬合再分組, 用可擬合之資料
        let a = [1e307, 2e307, 3e307, 5e307, 9e307, 1.2e308, 1.5e308]
        assert.strictEqual(await failOf(arrGammaHist(a, { dx: 1e308 })), MSG)
    })

    it(`組邊界恰為最大之有限數值者照常分組(不多拒)`, async function() {
        let MAX = Number.MAX_VALUE
        let r = await run([MAX / 2, MAX], { dx: MAX / 2 })
        assert.deepStrictEqual([r.min, r.max, r.counts], [MAX / 2, MAX, [2]])
        let s = await run([-MAX, MAX], { dx: MAX })
        assert.deepStrictEqual([s.min, s.max, s.counts], [-MAX, MAX, [1, 1]])
    })

})
