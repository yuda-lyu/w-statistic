import assert from 'assert'
import arrGammaFit from '../src/arrGammaFit.mjs'
import arrGammaInv from '../src/arrGammaInv.mjs'
import arrGammaHist from '../src/arrGammaHist.mjs'
import jt from '../src/jStat.mjs'
import { gammaSample, refHist, refNorm, refSse, refGrid, refLocal } from './tools/gammaRef.mjs'
import { logGamma } from './tools/independentCdf.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R23(Gamma擬合):
//  擬合法為「直方圖密度對Gamma密度之最小平方」; 於資料除以其平均(範圍內者)之座標內自動差起點擬合, 使用端給之shape0、scale0另作一個起點, 取較小者
//  換單位不變量: fit(c×arr) 與 fit(arr) 之 shape 相同、scale 為 c 倍(相對誤差1e-6內), opt.min、opt.max 一併乘 c
//  shape、scale 為有限正數且優於密度全為0者, 否則 'can not fit gamma distribution', 不回起點值充數
//
//TOL_Y, 目標函數對獨立參考最小值之容許相對超出: 最佳化停在參數相對精度約1e-5處, 目標函數於最小值附近為二次,
//  超出量約為參數偏離量(以標準差計)之平方; 1e-6相當於偏離1e-3倍標準差以內(實測最大4e-10)
let TOL_Y = 1e-6


let SHAPES = [0.3, 1, 3, 20, 300]
let SCALES = [1e-150, 1e-6, 0.01, 1, 40, 1e5, 1e150]


let FAIL = 'can not fit gamma distribution'


//errOf, 取得失敗訊息; 未失敗回null
let errOf = async (p) => {
    try {
        await p
        return null
    }
    catch (e) {
        return errText(e)
    }
}


//rel, 相對差
let rel = (a, b) => Math.abs(a / b - 1)


//chk, 核對擬合結果: 參數為有限正數, 目標函數不大於動差起點處, 且不大於參考最小值(kind為grid取全域網格, local取結果附近之細化)
let chk = (r, vs, { n = 30, min, max, kind = 'grid' } = {}, tag = '') => {
    assert.ok(Number.isFinite(r.shape) && r.shape > 0 && Number.isFinite(r.scale) && r.scale > 0, `${tag} (${r.shape}, ${r.scale})`)
    let h = refHist(vs, n, min, max)
    let q = refNorm(h)
    assert.deepStrictEqual(r.bs.map((b) => b.counts), h.counts, `${tag} counts`)
    let f = refSse(q)
    let y = f(r.shape, r.shape * r.scale / q.mean)
    let y0 = f(1 / q.cv2, 1)
    assert.ok(!Number.isFinite(y0) || y <= y0 * (1 + 1e-9), `${tag} y=${y} 動差起點 y0=${y0}`)
    let g = kind === 'grid' ? refGrid(q) : refLocal(q, r.shape, r.shape * r.scale / q.mean)
    let yy = q.ys.reduce((s, v) => s + v * v, 0) //密度全為0者之目標函數; 可完全貼合者最小值為0, 另給其1e-10倍之絕對容差
    assert.ok(y <= g.y * (1 + TOL_Y) + 1e-10 * yy, `${tag} y=${y} 參考最小值=${g.y}(shape ${g.shape}) 所得shape ${r.shape}`)
    return { y, g, q }
}


describe(`arrGammaFit 之擬合(R23): shape 5種 × scale 7種 × 樣本數 3種`, function() {

    for (let n of [30, 400]) {
        it(`樣本數 ${n}: 目標函數不大於全域網格搜尋(由粗到細, 獨立寫法)之最小值`, async function() {
            for (let k of SHAPES) {
                for (let c of SCALES) {
                    let a = gammaSample(n, k, c, 100 + n)
                    chk(await arrGammaFit(a), a, {}, `shape=${k} scale=${c}`)
                }
            }
        })
    }

    //5個值分30組時最小平方有多個局部解(尖峰貼合單一組), 只自動差起點擬合者不保證為全域最小, 故核對其為局部最小且不劣於起點
    it(`樣本數 5: 目標函數不大於動差起點處, 且為局部最小(所得附近之獨立細化不能更小)`, async function() {
        for (let k of SHAPES) {
            for (let c of SCALES) {
                let a = gammaSample(5, k, c, 105)
                chk(await arrGammaFit(a), a, { kind: 'local' }, `shape=${k} scale=${c}`)
            }
        }
    })

    it(`樣本數 400: 擬合之中位數(arrGammaInv)與資料中位數相差35%內`, async function() {
        for (let k of SHAPES) {
            for (let c of SCALES) {
                let a = gammaSample(400, k, c, 500)
                let s = [...a].sort((x, y) => x - y)
                let r = await arrGammaInv(a, 0.5)
                assert.ok(rel(r.inv, (s[199] + s[200]) / 2) < 0.35, `shape=${k} scale=${c} inv=${r.inv}`)
            }
        }
    })

    it(`資料遠離原點者之中位數: 100~105 約102.5, 45~51 約48, gamma(20, 40) 400個樣本約787; 年份亦同(原皆停在起點而為0.693)`, async function() {
        let seq = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
        for (let [arr, m, tol] of [[seq(100, 105), 102.5, 0.01], [seq(45, 51), 48, 0.01], [gammaSample(400, 20, 40, 9), 787, 0.05], [seq(2015, 2024), 2019.5, 0.001]]) {
            let r = await arrGammaInv(arr, 0.5)
            assert.ok(rel(r.inv, m) < tol, `${m} inv=${r.inv}`)
        }
    })

})


describe(`arrGammaFit 之換單位不變量(R23)`, function() {

    let CS = [1e-150, 1e-20, 1e-6, 0.01, 3, 40, 1e5, 1e20, 1e150]

    //inv, 核對各倍率; mm為範圍(原座標), 一併乘c
    let inv = async (a, o, tag) => {
        let r = await arrGammaFit(a, o)
        for (let c of CS) {
            let oc = { ...o }
            for (let key of ['min', 'max']) {
                if (o[key] !== undefined) {
                    oc[key] = o[key] * c
                }
            }
            let rc = await arrGammaFit(a.map((v) => v * c), oc)
            assert.ok(rel(rc.shape, r.shape) < 1e-6, `${tag} c=${c} shape ${rc.shape} 對 ${r.shape}`)
            assert.ok(rel(rc.scale / c, r.scale) < 1e-6, `${tag} c=${c} scale ${rc.scale / c} 對 ${r.scale}`)
            assert.deepStrictEqual(rc.bs.map((b) => b.counts), r.bs.map((b) => b.counts), `${tag} c=${c} counts`)
            assert.ok(rel(rc.dx / c, r.dx) < 1e-12, `${tag} c=${c} dx`)
        }
    }

    it(`連續資料: shape 5種 × 樣本數 2、5、30、400 × 種子 4種`, async function() {
        for (let k of SHAPES) {
            for (let n of [2, 5, 30, 400]) {
                for (let sd of [1, 2, 3, 4]) {
                    await inv(gammaSample(n, k, 1, sd), {}, `shape=${k} n=${n} sd=${sd}`)
                }
            }
        }
    })

    it(`整數資料(值恰在組邊界): 1~7、45~51、100~105 等, 分組不隨單位改變`, async function() {
        for (let [a, b] of [[1, 7], [45, 51], [100, 105], [1, 31], [3, 10]]) {
            for (let n of [3, 6, 30]) {
                await inv(Array.from({ length: b - a + 1 }, (_, i) => a + i), { n }, `${a}~${b} n=${n}`)
            }
        }
    })

    it(`給 opt.min、opt.max(含只給其一)者一併乘 c`, async function() {
        let a = gammaSample(200, 3, 1, 8)
        for (let o of [{ min: 0.7, max: 5.1 }, { min: 1.3 }, { max: 4 }, { min: 0, max: 10, n: 7 }, { min: -1, max: 6 }]) {
            await inv(a, o, JSON.stringify(o))
        }
    })

})


describe(`arrGammaFit 之分組與原座標輸出(R23)`, function() {

    it(`arrPdf、arrCounts、bs、dx 為原座標之值: 組界、組中心、計數、密度逐組核對(獨立寫法)`, async function() {
        for (let c of [1, 1e5, 1e-6]) {
            let a = gammaSample(60, 3, c, 21)
            let [lo, hi] = [0.5 * c, 6 * c]
            let r = await arrGammaFit(a, { n: 11, min: lo, max: hi })
            let h = refHist(a, 11, lo, hi)
            let N = h.ins.length
            assert.ok(N < 60) //有範圍外之值
            assert.deepStrictEqual(Object.keys(r), ['shape', 'scale', 'arr', 'arrPdf', 'arrCounts', 'dx', 'bs'])
            assert.deepStrictEqual(r.arr, a)
            assert.ok(rel(r.dx, 5.5 * c / 11) < 1e-12)
            assert.strictEqual(r.bs.length, 11)
            assert.strictEqual(r.bs[0].min, lo)
            assert.strictEqual(r.bs[10].max, hi)
            assert.deepStrictEqual(r.bs.flatMap((b) => b.arr).sort((x, y) => x - y), [...h.ins].sort((x, y) => x - y))
            for (let i = 0; i < 11; i++) {
                let b = r.bs[i]
                let x = lo + (i + 0.5) * r.dx
                let pdf = Math.exp((r.shape - 1) * Math.log(x) - x / r.scale - logGamma(r.shape) - r.shape * Math.log(r.scale))
                assert.deepStrictEqual(Object.keys(b), ['min', 'max', 'avg', 'arr', 'counts', 'pdf'])
                assert.ok(rel(b.max - b.min, r.dx) < 1e-9 && rel(b.avg, x) < 1e-12, `組${i}`)
                assert.strictEqual(b.counts, h.counts[i])
                assert.strictEqual(b.arr.length, b.counts)
                assert.ok(b.arr.every((v) => v >= b.min && v <= b.max))
                let e = h.counts[i] / (N * r.dx)
                assert.ok(Math.abs(b.pdf - e) <= 1e-12 * e, `組${i} pdf`)
                assert.deepStrictEqual([r.arrPdf[i][0], r.arrPdf[i][1], r.arrCounts[i][0]], [b.avg, b.pdf, b.avg])
                assert.ok(rel(r.arrPdf[i][2], pdf) < 1e-9, `組${i} 擬合密度`)
                assert.ok(Math.abs(r.arrCounts[i][1] - b.counts) < 1e-9)
                assert.ok(rel(r.arrCounts[i][2], pdf * N * r.dx) < 1e-9, `組${i} 擬合計數`)
            }
        }
    })

    it(`首組含左端, 其後(下界,上界]: 恰在內部組界者歸左組, 最大值必計入(100組隨機資料與整數資料)`, async function() {
        let r = await arrGammaFit([1, 2, 3, 4, 5, 6, 7], { n: 6 })
        assert.deepStrictEqual(r.bs.map((b) => b.arr), [[1, 2], [3], [4], [5], [6], [7]])
        for (let sd = 1; sd <= 100; sd++) {
            let a = gammaSample(40, 2, 1, sd)
            let q = await arrGammaFit(a)
            assert.strictEqual(q.bs.reduce((s, b) => s + b.counts, 0), 40, `sd=${sd}`)
            assert.ok(q.bs[29].arr.includes(Math.max(...a)), `sd=${sd}`)
        }
    })

})


describe(`arrGammaFit 之對抗輸入(R23)`, function() {

    let base = gammaSample(400, 20, 1, 77)

    it(`分組數 1、2、30、500: 目標函數不大於網格最小值`, async function() {
        for (let n of [1, 2, 30, 500]) {
            chk(await arrGammaFit(base, { n }), base, { n }, `n=${n}`)
        }
    })

    it(`離群值: 不限範圍者仍為最小; 以 max 排除離群值者, 與無離群值之資料逐位相同`, async function() {
        for (let out of [200, 1e4, 1e12]) {
            let a = [...base, out]
            chk(await arrGammaFit(a), a, { kind: 'local' }, `離群 ${out}`)
        }
        let o = { min: 0, max: 60 }
        let r = await arrGammaFit(base, o)
        for (let out of [200, 1e12, 1e300]) {
            let q = await arrGammaFit([...base, out], o)
            assert.deepStrictEqual([q.shape, q.scale, q.arrPdf], [r.shape, r.scale, r.arrPdf], `離群 ${out}`)
        }
    })

    it(`min、max 使多數資料落在範圍外: 只以範圍內者擬合, 目標函數不大於網格最小值`, async function() {
        for (let [min, max] of [[10, 14], [25, 30], [0, 13], [28, 60]]) {
            let r = await arrGammaFit(base, { min, max, n: 10 })
            let cnt = r.bs.reduce((s, b) => s + b.counts, 0)
            assert.ok(cnt > 0 && cnt < 120, `${min}~${max} 計入 ${cnt}`)
            chk(r, base, { min, max, n: 10 }, `${min}~${max}`)
        }
    })

    it(`min 為負且某組中心恰為 0、資料之 shape 小於 1: 不因該處密度發散而失敗, 所得為有限值`, async function() {
        for (let sd of [5, 6, 7]) {
            let a = gammaSample(400, 0.5, 1, sd)
            for (let c of [1, 3, 7, 0.01, 1e-6, 1e5]) {
                let r = await arrGammaFit(a.map((v) => v * c), { min: -0.5 * c, max: 5.5 * c, n: 6 })
                assert.strictEqual(r.bs[0].avg, 0)
                assert.ok(r.shape >= 1 && r.shape < 1.01, `shape=${r.shape}`) //中心為0處之密度於shape小於1時為無窮大, 最佳落在邊界
                assert.ok(r.arrPdf.every((v) => v.every(Number.isFinite)))
            }
        }
    })

    //組寬0.478961、資料平均為1時, 左端可使組中心之計算值恰等於組寬之1e-6倍(雙精度下多數組寬不可能相等)
    it(`組中心之捨入殘值: 小於組寬之1e-6倍者視為 0(shape 不小於1), 恰為1e-6倍及以上者照其值`, async function() {
        let a = [0.125, 0.125, 0.125, 0.125, 0.25, 0.25, 2, 5]
        let d = 0.478961
        let at = async (t) => {
            let min = Number(((t - 0.5) * d).toPrecision(12))
            return (await arrGammaFit(a, { n: 12, min, max: min + 12 * d })).shape
        }
        assert.ok(Math.abs(await at(0) - 1) < 1e-6 && Math.abs(await at(0.99e-6) - 1) < 1e-6)
        assert.ok(await at(1e-6) < 0.95 && rel(await at(1e-6), await at(1.01e-6)) < 1e-3)
    })

    it(`兩個元素: 有限正數且為局部最小`, async function() {
        for (let a of [[1, 2], [2, 1], [1, 1000], [99, 100], [1e-300, 2e-300], [1e300, 2e300]]) {
            chk(await arrGammaFit(a), a, { kind: 'local' }, JSON.stringify(a))
        }
    })

    it(`全部相同、單一元素、範圍無效或範圍內無資料: Error 'r <= 0'(同改前); 給含該值之範圍者可擬合`, async function() {
        for (let [a, o] of [[[5, 5, 5], {}], [[5], {}], [[1, 2, 3], { min: 5, max: 9 }], [[1, 2, 3], { min: 3, max: 1 }], [[1, 2, 3], { min: 2, max: 2 }]]) {
            await assert.rejects(arrGammaFit(a, o), (e) => e instanceof Error && e.message === 'r <= 0', JSON.stringify([a, o]))
        }
        for (let a of [[5, 5, 5], [5, 5, 5, 100]]) {
            let r = await arrGammaFit(a, { min: 0, max: 10 })
            assert.ok(rel(r.shape * r.scale, 5) < 0.05, `平均 ${r.shape * r.scale}`)
            chk(r, a, { min: 0, max: 10, kind: 'local' }, JSON.stringify(a))
        }
        //只給一端: 寬度大於 0 者可擬合, 給了該值本身者寬度仍為 0
        for (let o of [{ min: 0 }, { max: 10 }]) {
            let r = await arrGammaFit([5, 5, 5], o)
            assert.ok(r.shape > 0 && r.scale > 0 && r.bs.reduce((s, v) => s + v.counts, 0) === 3, JSON.stringify(o))
        }
        for (let o of [{ min: 5 }, { max: 5 }]) {
            await assert.rejects(arrGammaFit([5, 5, 5], o), { message: 'r <= 0' }, JSON.stringify(o))
        }
    })

    it(`含字串數字與無效值: 只取大於0之有效數字, 與純數值逐位相同`, async function() {
        let r = await arrGammaFit([1, 2, 3.5, 4, 7])
        let q = await arrGammaFit(['1', 2, null, 'abc', ' 3.5 ', NaN, Infinity, -3, 0, '4', undefined, {}, 7, '1e400'])
        assert.deepStrictEqual(q, r)
    })

    it(`次正規數: 不拋內部錯誤, 個數不漏`, async function() {
        let r = await arrGammaFit([1e-310, 2e-310, 3e-310])
        assert.deepStrictEqual([r.bs[0].counts, r.bs.reduce((s, b) => s + b.counts, 0)], [1, 3])
        assert.ok(rel(r.shape * r.scale, 2e-310) < 0.5)
    })

})


describe(`arrGammaFit 之使用端起點(R23)`, function() {

    let base = gammaSample(400, 20, 1, 77)

    it(`很差之起點(兩鍵、只給一鍵)結果與未給者逐位相同(原會停在該起點)`, async function() {
        for (let c of [1, 1e5, 1e-6]) {
            let a = base.map((v) => v * c)
            let r = await arrGammaFit(a)
            for (let o of [
                { shape0: 1e-3, scale0: 1e3 * c }, { shape0: 1e300, scale0: 1e300 }, { shape0: 1e-300, scale0: 1e-300 }, { shape0: 5000, scale0: 1e-9 * c },
                { shape0: 1e-9 }, { shape0: 1e9 }, { scale0: 1e-9 * c }, { scale0: 1e9 * c },
            ]) {
                let q = await arrGammaFit(a, o)
                assert.deepStrictEqual([q.shape, q.scale], [r.shape, r.scale], `c=${c} ${JSON.stringify(o)}`)
            }
        }
    })

    it(`無效之起點視為未給`, async function() {
        let r = await arrGammaFit(base)
        for (let v of [0, -1, NaN, Infinity, 'abc', '', null, undefined, true, []]) {
            let q = await arrGammaFit(base, { shape0: v, scale0: v })
            assert.deepStrictEqual([q.shape, q.scale], [r.shape, r.scale], String(v))
        }
    })

    //5個值分30組時有較低之尖峰解: 由該處起者應採之
    it(`兩起點取目標函數較小者: 給全域網格解為起點時採之, 且起點以資料之原座標解讀(各單位皆同)`, async function() {
        for (let c of [1, 1e5, 1e-6]) {
            let a = gammaSample(5, 20, c, 105)
            let q = refNorm(refHist(a, 30))
            let g = refGrid(q)
            let f = refSse(q)
            let y = (r) => f(r.shape, r.shape * r.scale / q.mean)
            let r0 = await arrGammaFit(a)
            let r1 = await arrGammaFit(a, { shape0: g.shape, scale0: g.mu * q.mean / g.shape })
            assert.ok(y(r0) > g.y * 1.02, '測試前提: 未給者停在另一局部解')
            assert.ok(y(r1) <= g.y * (1 + TOL_Y), `c=${c} y=${y(r1)} 網格 ${g.y}`)
        }
    })

    it(`只給 scale0 者 shape 起點取動差值: 可到達較低之局部解`, async function() {
        let found = 0
        for (let sd = 1; sd <= 40; sd++) {
            let a = gammaSample(5, 3, 1, sd)
            let q = refNorm(refHist(a, 30))
            let g = refGrid(q)
            let f = refSse(q)
            let y = (r) => f(r.shape, r.shape * r.scale / q.mean)
            let y0 = y(await arrGammaFit(a))
            let y1 = y(await arrGammaFit(a, { scale0: g.mu * q.mean / g.shape }))
            assert.ok(y1 <= y0 * (1 + 1e-9), `sd=${sd} 給起點後不得變差: ${y1} 對 ${y0}`)
            found += y1 < y0 * 0.98 ? 1 : 0
        }
        assert.ok(found >= 1)
    })

    //未給者之起點即動差估計: 使用端給與之相同之起點者, 第二次擬合與第一次逐位相同而不改變結果; 起點若不同, 收斂處之末位即不同.
    //資料之平均皆為2之冪, 使 scale0 除以平均無捨入
    it(`未給者之起點: 範圍內之動差, 變異至少取組寬²÷12; 組中心含0而 shape 小於1者改自指數分布; 給與之相同者結果逐位相同`, async function() {
        let CASES = [
            //變異小於組寬²÷12: [資料, 選項, 起點之shape(自資料另計)]
            [[1, 2, 2, 2, 2, 2, 3], { n: 1 }, 12],
            [[3, 3.5, 1.25, 3.5, 3.75, 3.5, 4, 9.5], { n: 1 }, 12 * (4 / 8.25) ** 2],
            [[3.25, 4, 4, 3.5, 1.5, 3, 3.75, 9], { n: 1 }, 12 * (4 / 7.5) ** 2],
            //一般
            [[1, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 8, 15], { n: 4 }, 36 * 64 / 98],
            [[0.25, 1, 8.5, 2.25, 0.75, 3, 5, 11.25], { n: 5, min: -1.5, max: 13.5 }, 1.14798206278],
            //組中心不含0: shape小於1者仍自動差起
            [[0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 11.5], { n: 5 }, 2.56 / 10.89],
            //組中心含0: shape為1以上者自動差起, 小於1者自指數分布起
            [[1.5, 0.25, 4.25, 5.75, 0.5, 0.25, 3, 0.5], { n: 3, min: -1.5, max: 7.5 }, 1.03225806452],
            [[0.5, 4.75, 1, 0.25, 0.5, 11.5, 12, 1.5], { n: 6, min: -1.5, max: 16.5 }, 1],
        ]
        for (let [a, opt, k] of CASES) {
            let m = a.reduce((s, v) => s + v, 0) / a.length
            let ms = Number((1 / k).toPrecision(12))
            let r = await arrGammaFit(a, opt)
            let q = await arrGammaFit(a, { ...opt, shape0: 1 / ms, scale0: ms * m })
            assert.deepStrictEqual([q.shape, q.scale], [r.shape, r.scale], JSON.stringify([a, opt]))
        }
    })

})


describe(`arrGammaFit 之無法擬合(R23): 固定訊息 '${FAIL}', 不回起點值`, function() {

    it(`範圍寬度溢位、scale 下溢為 0: 拒`, async function() {
        assert.strictEqual(await errOf(arrGammaFit([1, 2, 3], { min: -1.7e308, max: 1.7e308 })), FAIL)
        assert.strictEqual(await errOf(arrGammaFit([1e-322, 1.1e-322], { n: 1 })), FAIL)
    })

    it(`變異係數極小(shape 逾 1e12, 密度受捨入誤差支配): 拒; 界內者與同形狀而變異係數較大之資料一致`, async function() {
        let zs = gammaSample(400, 1e4, 1, 3).map((v) => (v - 1e4) / 100) //近似標準常態
        let at = (cv) => arrGammaFit(zs.map((z) => 100 * (1 + cv * z)))
        let ref = await at(1e-3)
        for (let cv of [1e-4, 1e-5, 3e-6]) {
            let r = await at(cv)
            assert.ok(rel(r.shape * cv ** 2, ref.shape * 1e-6) < 0.01, `cv=${cv} ${r.shape * cv ** 2} 對 ${ref.shape * 1e-6}`)
        }
        for (let cv of [5e-7, 1e-7, 1e-8, 1e-9, 1e-11]) {
            assert.strictEqual(await errOf(at(cv)), FAIL, `cv=${cv}`)
        }
        assert.strictEqual(await errOf(arrGammaFit([1, 1 + Number.EPSILON])), FAIL)
    })

    it(`scale 換回原座標後上溢: 拒; 同形狀而量級較小者可擬合`, async function() {
        let a = [1.6e308, 1.7e308, 1e300]
        assert.strictEqual(await errOf(arrGammaFit(a, { n: 5 })), FAIL)
        let r = await arrGammaFit(a.map((v) => v / 1e10), { n: 5 })
        assert.ok(r.shape < 1 && r.scale > 1.8e298)
    })

    //範圍寬度逾平均約1e5倍時, 動差起點處之密度幾近0, 最佳化可能停在該處; 該處之shape皆不逾約1e-6
    it(`範圍遠寬於資料而停在密度幾近0之處: 拒, 不回無意義之值; 成功者之目標函數明顯優於密度全為0`, async function() {
        let fails = 0
        let oks = 0
        for (let n of [1, 2, 3, 30]) {
            for (let e = 2; e <= 14; e += 0.5) {
                let max = 10 ** e
                let r = null
                try {
                    r = await arrGammaFit([1, 2, 3], { n, min: 0, max })
                }
                catch (err) {
                    assert.strictEqual(errText(err), FAIL, `n=${n} max=1e${e}`)
                    fails++
                    continue
                }
                let q = refNorm(refHist([1, 2, 3], n, 0, max))
                let y0 = q.ys.reduce((s, v) => s + v * v, 0)
                assert.ok(refSse(q)(r.shape, r.shape * r.scale / q.mean) < 0.99 * y0, `n=${n} max=1e${e} (${r.shape}, ${r.scale})`)
                oks++
            }
        }
        assert.ok(fails > 10 && oks > 10, `失敗 ${fails} 成功 ${oks}`)
        assert.strictEqual(await errOf(arrGammaFit([1, 2, 3], { min: 0, max: 1e12 })), FAIL)
    })

    //以替身密度使所得shape恰為指定值K: 僅shape為K時密度等於直方圖(1組, 資料除以平均後組寬為1, 密度為1), 其餘為0; 故自shape0=K起者停在起點
    it(`shape 之界線: 1e-5 與 1e12 為可接受, 界外拒; 不優於密度全為0者拒`, async function() {
        let at = async (K, hit = 1) => {
            let org = jt.gamma.pdf
            jt.gamma.pdf = (x, k) => (k === K ? hit : 0)
            try {
                return (await arrGammaFit([1, 2, 3], { n: 1, shape0: K })).shape
            }
            catch (err) {
                return errText(err)
            }
            finally {
                jt.gamma.pdf = org
            }
        }
        for (let K of [1e-5, 1, 1e12]) {
            assert.strictEqual(await at(K), K)
        }
        for (let K of [9.99e-6, 1e12 + 1]) {
            assert.strictEqual(await at(K), FAIL, `K=${K}`)
        }
        assert.strictEqual(await at(1, 0), FAIL)
    })

    it(`arrGammaInv、arrGammaHist 沿用同一失敗`, async function() {
        let a = [1e13, 1e13 + 1, 1e13 + 2, 1e13 + 3]
        assert.strictEqual(await errOf(arrGammaInv(a, 0.5)), FAIL)
        assert.strictEqual(await errOf(arrGammaHist(a)), FAIL)
    })

})


describe(`arrGammaInv 之反函數`, function() {

    let NOINV = 'can not compute inverse'

    it(`ratio 極小且 shape 大而反函數為 NaN 者: '${NOINV}'; 同資料之 0、1 仍為 0、Infinity`, async function() {
        let a = gammaSample(400, 300, 1, 12)
        for (let p of [5e-324, 1e-310]) {
            assert.strictEqual(await errOf(arrGammaInv(a, p)), NOINV, `ratio=${p}`)
        }
        assert.strictEqual((await arrGammaInv(a, 0)).inv, 0)
        assert.strictEqual((await arrGammaInv(a, 1)).inv, Infinity)
        assert.ok((await arrGammaInv(a, 1e-6)).inv > 0)
    })

    //大shape時jStat之反函數其耗時正比於shape(1e10逾2分鐘), 改用近似式; 期望值以Cornish–Fisher展開(獨立)計算, 分位點為常態分布表值
    it(`shape 逾 1e7: 不呼叫 jStat 之 gamma.inv, 結果與獨立展開式相差不逾標準差之1e-6倍; 0、1 之極限不變`, async function() {
        let ZS = [[1e-6, -4.753424308822899], [0.01, -2.3263478740408408], [0.5, 0], [0.99, 2.3263478740408408], [0.999999, 4.753424308822899]]
        let cf = (k, z) => k + z * Math.sqrt(k) + (z * z - 1) / 3 + (z ** 3 - 7 * z) / (36 * Math.sqrt(k)) - (3 * z ** 4 + 7 * z * z - 16) / (810 * k)
        let zs = gammaSample(400, 1e4, 1, 3).map((v) => (v - 1e4) / 100)
        let org = jt.gamma.inv
        let calls = 0
        jt.gamma.inv = (...args) => {
            calls++
            assert.ok(args[0] === 0 || args[1] <= 1e7, `以 shape=${args[1]} 呼叫`)
            return org(...args)
        }
        try {
            for (let cv of [1e-4, 1e-5]) {
                let a = zs.map((z) => 100 * (1 + cv * z))
                for (let [p, z] of ZS) {
                    let r = await arrGammaInv(a, p)
                    assert.ok(r.shape > 1e7)
                    let d = (r.inv - cf(r.shape, z) * r.scale) / (Math.sqrt(r.shape) * r.scale)
                    assert.ok(Math.abs(d) < 1e-6, `cv=${cv} ratio=${p} 差 ${d}`)
                }
                assert.strictEqual((await arrGammaInv(a, 0)).inv, 0)
                assert.strictEqual((await arrGammaInv(a, 1)).inv, Infinity)
            }
            calls = 0
            let r = await arrGammaInv(zs.map((z) => 100 * (1 + 1e-3 * z)), 0.99) //shape約1e6, 仍用jStat
            assert.ok(r.shape > 1e5 && r.shape < 1e7 && calls === 1)
            assert.ok(Math.abs(r.inv - cf(r.shape, ZS[3][1]) * r.scale) < 1e-6 * Math.sqrt(r.shape) * r.scale)
        }
        finally {
            jt.gamma.inv = org
        }
    })

    //資料為 1±√(1/K), 動差起點之shape即K(末位捨入內); 替身密度僅於起點(首次呼叫者)處等於直方圖, 使所得shape即起點
    it(`shape 恰為 1e7 者用 jStat 之 gamma.inv, 1e7+0.5 者用近似式`, async function() {
        let { pdf, inv } = jt.gamma
        let calls = []
        try {
            for (let [K, tol] of [[1e7, 0], [1e7 + 0.5, 1e-6]]) {
                let s = Math.sqrt(1 / K)
                let first = null
                jt.gamma.pdf = (x, k) => {
                    first ??= k
                    return k === first ? 1 / (2 * s) : 0
                }
                jt.gamma.inv = (ratio, k) => {
                    calls.push(k)
                    return 1
                }
                let r = await arrGammaInv([1 - s, 1 + s], 0.5, { n: 1 })
                assert.ok(r.shape === first && Math.abs(first - K) <= tol, `shape=${r.shape}`)
            }
        }
        finally {
            jt.gamma.pdf = pdf
            jt.gamma.inv = inv
        }
        assert.deepStrictEqual(calls, [1e7])
    })

})
