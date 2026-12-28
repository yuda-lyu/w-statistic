import assert from 'assert/strict'
import * as ws from '../src/WStatistic.mjs'
import blockSumTest from '../src/blockSumTest.mjs'
import oneTailP from '../src/oneTailP.mjs'
import { exactBlockSum, tTail } from './tools/exactBlock.mjs'
import refRng from './tools/refRng.mjs'


//spec: 規則帳本 rulebook_series.md R25、src/blockSumTest.mjs 之 JSDoc
//  參考解為 test/tools/exactBlock.mjs(BigInt 有理數與 1200 位元定點; 不匯入 src)


//STAT, 整體之統計量欄; ENUM, 各塊長之統計量欄
let STAT = ['se', 'z', 'pHigh', 'pLow']
let PICK = ['len', 'df', 'nBlock', 'nCut']


//gaussOf, 標準常態亂數(Box–Muller)
let gaussOf = (rnd) => () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())


//rel, 相對差
let rel = (a, b) => (a === b ? 0 : Math.abs(a - b) / Math.abs(b))


//sameProb, p 與參考解相符: 相對差 <= 5e-7(jStat 之連分數); 小於 1e-300 者只核對仍在該範圍且不為 0
let sameProb = (a, b) => (b < 1e-300 ? a > 0 && a < 1e-299 : rel(a, b) <= 5e-7)


//allNaN, 指定欄皆為 NaN
let allNaN = (o, ks, tag) => {
    for (let k of ks) {
        assert.ok(Number.isNaN(o[k]), `${tag} ${k} 應為 NaN, 得 ${o[k]}`)
    }
}


//chkRef, 與參考解逐值比對(各塊長與整體): se、z 相對差 <= 1e-13, p 相對差 <= 5e-7(jStat 之連分數)
let chkRef = (x, lens, opt, tag) => {
    let mb = opt && opt.minBlock ? opt.minBlock : 2
    let g = blockSumTest(x, lens, opt)
    let best = null
    let lack = false
    assert.equal(g.each.length, lens.length, tag)
    lens.forEach((L, i) => {
        let e = exactBlockSum(x, L, mb)
        let h = g.each[i]
        assert.equal(h.len, L, tag)
        assert.equal(h.nBlock, e.nBlock, `${tag} L=${L} nBlock`)
        assert.equal(h.nCut, e.nCut, `${tag} L=${L} nCut`)
        if (e.nCut === 0) {
            lack = true
            assert.ok(Number.isNaN(h.df), `${tag} L=${L} df`)
        }
        else {
            assert.equal(h.df, e.df, `${tag} L=${L} df`)
        }
        if (Number.isNaN(e.se)) {
            allNaN(h, STAT, `${tag} L=${L}`)
            return
        }
        assert.ok(rel(h.se, e.se) <= 1e-13, `${tag} L=${L} se ${h.se} 參考 ${e.se}`)
        assert.ok(rel(h.z, e.z) <= 1e-13 || Math.abs(h.z - e.z) <= 1e-15, `${tag} L=${L} z ${h.z} 參考 ${e.z}`)
        assert.ok(sameProb(h.pHigh, e.pHigh) && sameProb(h.pLow, e.pLow), `${tag} L=${L} p ${h.pHigh} ${h.pLow} 參考 ${e.pHigh} ${e.pLow}`)
        if (best === null || e.se > best.e.se) {
            best = { e, h }
        }
    })
    if (lack || best === null) {
        allNaN(g, STAT.concat(PICK), `${tag} 整體`)
    }
    else {
        for (let k of STAT.concat(PICK)) {
            assert.equal(g[k], best.h[k], `${tag} 整體之 ${k} 為標準誤最大者`)
        }
        assert.ok(rel(g.sum, best.e.sum) <= 1e-13 || Math.abs(g.sum - best.e.sum) <= 1e-13 * best.e.se, `${tag} sum`)
    }
    return g
}


describe(`unit-blockSumTest 以塊和之起伏檢定總和(R25)`, function() {

    it(`手算之例: 切點平均、se = √(V × n ÷ L)、df = floor(n ÷ L) − 1、z、t 分布之兩側 p`, function() {
        //x = 1,2,3,4,5(n = 5), L = 2: 切點0之塊和 3,7(變異數 8); 切點1之塊和 5,9(變異數 8); V = 8, se = √(8 × 5 ÷ 2) = √20
        let r = blockSumTest([1, 2, 3, 4, 5], [2])
        assert.equal(r.sum, 15)
        assert.ok(rel(r.se, Math.sqrt(20)) < 1e-15)
        assert.ok(rel(r.z, 15 / Math.sqrt(20)) < 1e-15)
        assert.deepEqual([r.len, r.df, r.nBlock, r.nCut, r.nActive, r.nMissing], [2, 1, 2, 2, 3, 0])
        //自由度 1 之 t 分布(柯西)之右尾 = 1/2 − atan(z) ÷ π
        let p = 0.5 - Math.atan(r.z) / Math.PI
        assert.ok(rel(r.pHigh, p) < 5e-7 && rel(r.pLow, 1 - p) < 5e-7, `${r.pHigh} ${p}`)
        //切點0只有 2 個完整塊、切點1只有 1 個(n = 4): 只用切點0
        let r2 = blockSumTest([1, 2, 3, 4], [2])
        assert.deepEqual([r2.nCut, r2.df], [1, 1])
        assert.ok(rel(r2.se, 4) < 1e-15, `塊和 3,7 之變異數 8, se = √(8 × 4 ÷ 2) = 4, 得 ${r2.se}`)
        assert.deepEqual(Object.keys(r), ['sum', 'se', 'z', 'pHigh', 'pLow', 'len', 'df', 'nBlock', 'nActive', 'nCut', 'nMissing', 'each'])
        assert.deepEqual(Object.keys(r.each[0]), ['len', 'se', 'z', 'df', 'nBlock', 'nCut', 'pHigh', 'pLow'])
    })

    it(`參考解自驗: t 分布之尾機率與封閉式(自由度 1、2)一致`, function() {
        for (let z of [0, 0.3, 1, 2.5, 7, 40]) {
            assert.ok(rel(tTail(z, 2), 0.5 * (1 - z / Math.sqrt(2 + z * z))) < 1e-12, `df 2 z ${z}`)
            assert.ok(Math.abs(tTail(z, 1) - (0.5 - Math.atan(z) / Math.PI)) < 1e-15, `df 1 z ${z}`)
            assert.ok(Math.abs(tTail(-z, 5) + tTail(z, 5) - 1) < 1e-15)
        }
    })

    it(`與 BigInt 有理數之參考解逐值相符(6 種序列 × 長度 × 塊長 × minBlock), 整體取 se 最大之塊長`, function() {
        let r = refRng(20)
        let g = gaussOf(r)
        let gens = {
            uniform: () => r() - 0.5,
            integer: () => Math.round(r() * 6 - 3),
            sparse: () => (r() < 0.8 ? 0 : r() - 0.3),
            normal: () => g(),
            offset: () => 1000 + g(),
            mixed: () => (r() - 0.4) * 10 ** Math.floor(r() * 12 - 6),
        }
        let picked = new Set()
        for (let nm of Object.keys(gens)) {
            for (let it = 0; it < 40; it++) {
                let n = 4 + Math.floor(r() * 90)
                let x = Array.from({ length: n }, gens[nm])
                let lens = [[1, 2, 3], [7, 14, 28], [5], [14, 1, 7]][it % 4]
                let q = chkRef(x, lens, { minBlock: 2 + it % 3 }, `${nm} n=${n} lens=${lens}`)
                picked.add(q.len)
            }
        }
        assert.ok([1, 7, 14, 28].every((L) => picked.has(L)) && picked.has(NaN), `前提: 各塊長與無可取者皆出現 ${[...picked]}`)
    })

    it(`極端量級: 1e300、1e-300、次正規數、大偏移而小變異、大小混合, 皆與參考解相符`, function() {
        let g = gaussOf(refRng(3))
        let base = Array.from({ length: 40 }, g)
        for (let c of [1e300, 1e-300, 1e150, 1e-160]) {
            chkRef(base.map((v) => v * c), [1, 4, 8], null, `×${c}`)
        }
        chkRef(Array.from({ length: 12 }, (_, i) => (i % 5) * 5e-324), [1, 3], null, '次正規數')
        chkRef(Array.from({ length: 12 }, (_, i) => 4503599627370496 + (i * i) % 5), [1, 3], null, '2^52 + 小整數')
        chkRef([1, 1e-200, 1, 2e-200, 1, 5e-200, 1, 3e-200], [2], null, '塊和之差遠小於塊和')
        //2 之冪縮放不改變 z、p
        let r = blockSumTest(base, [1, 4, 8])
        let r2 = blockSumTest(base.map((v) => v * 2 ** 900), [1, 4, 8])
        assert.deepEqual([r2.z, r2.pHigh, r2.pLow, r2.len], [r.z, r.pHigh, r.pLow, r.len])
        assert.equal(r2.se, r.se * 2 ** 900)
        //真值逾 Number.MAX_VALUE: sum、se 為 NaN 而 z、p 仍有效
        let r3 = blockSumTest([1.7e308, 1e308, 1.7e308, 0.5e308], [1])
        assert.ok(Number.isNaN(r3.sum) && Number.isFinite(r3.z) && r3.pHigh > 0 && r3.pHigh < 1, JSON.stringify(r3))
    })

    it(`p 恆在 (0, 1]: z 極大時不為 0(下限 Number.MIN_VALUE), 可交 oneTailP; 總和為負者兩側互換`, function() {
        let x = Array.from({ length: 400 }, (_, i) => 1e9 + (i * i) % 7)
        let r = blockSumTest(x, [1])
        assert.equal(r.pHigh, Number.MIN_VALUE)
        assert.equal(r.pLow, 1)
        assert.equal(oneTailP(r, 1), Number.MIN_VALUE)
        let g = gaussOf(refRng(8))
        let y = Array.from({ length: 60 }, () => g() + 0.3)
        let a = blockSumTest(y, [5, 10])
        let b = blockSumTest(y.map((v) => -v), [5, 10])
        assert.deepEqual([b.sum, b.se, b.z, b.pHigh, b.pLow], [-a.sum, a.se, -a.z, a.pLow, a.pHigh])
        assert.ok(a.z > 0 && a.pHigh < 0.5 && Math.abs(a.pHigh + a.pLow - 1) < 1e-15)
        //總和恰為 0: 兩側皆 0.5
        let c = blockSumTest([1, -1, 2, -2, 3, -3], [1])
        assert.deepEqual([c.sum, c.z, c.pHigh, c.pLow], [0, 0, 0.5, 0.5])
    })

    it(`se 之真值逾 Number.MAX_VALUE 者為 NaN(不回 Infinity), 其餘欄位照給`, function() {
        let r = blockSumTest([1.7e308, -1.7e308, 1.7e308, -1.7e308], [1])
        assert.ok(Number.isNaN(r.se) && Number.isNaN(r.each[0].se), JSON.stringify(r))
        assert.deepEqual([r.sum, r.z, r.pHigh, r.pLow], [0, 0, 0.5, 0.5])
    })

    it(`大自由度(逾 1e5)之 p 與參考解相符(z 近 0 處 studentt.cdf 未收斂)`, function() {
        let n = 1000001
        let x = Float64Array.from({ length: n }, (_, i) => (i % 2 === 0 ? 1 : -1))
        let r = blockSumTest(x, [1])
        assert.equal(r.df, n - 1)
        assert.ok(Math.abs(r.pHigh - 0.4996) < 1e-4, `z=${r.z} 之常態近似為 0.49960, 得 ${r.pHigh}`)
    })

    it(`整體取 se 最大者; 恰同值時取 lens 中較前者`, function() {
        let x = [1, 0, 0, 0, -1, 0, -1, -1]
        let r = blockSumTest(x, [1, 2])
        assert.equal(r.each[0].se, r.each[1].se, '前提: 兩種塊長之標準誤恰同')
        assert.ok(r.each[0].se > 0)
        assert.equal(r.len, 1)
        assert.equal(blockSumTest(x, [2, 1]).len, 2)
    })

    it(`退化: 空陣列 sum 為 0; 全同值(含全零、小數)之統計量 NaN; 各塊之和皆相同之塊長 NaN 且不參與取最大`, function() {
        let e = blockSumTest([], [1, 2])
        assert.equal(e.sum, 0)
        assert.deepEqual([e.nMissing, e.nActive], [0, 0])
        allNaN(e, STAT.concat(PICK), '空')
        assert.deepEqual(e.each.map((v) => [v.len, v.nBlock, v.nCut]), [[1, 0, 0], [2, 0, 0]])
        for (let c of [0, 3, 0.1, -1e-300, 1e300]) {
            let r = blockSumTest(new Array(20).fill(c), [1, 3, 7])
            allNaN(r, STAT.concat(PICK), `全同 ${c}`)
            r.each.forEach((v) => allNaN(v, STAT, `全同 ${c} L=${v.len}`))
            assert.ok(rel(r.sum, c * 20) < 1e-15, `全同 ${c} 之 sum`)
            assert.equal(r.nActive, c === 0 ? 0 : 20)
        }
        //週期 7 之小數樣式: 塊長 7、14 之塊和於每個切點皆相同(捨入不得使之成為極小之標準誤); 塊長 3 仍有值
        let x = Array.from({ length: 70 }, (_, i) => [0.1, 0.2, 0.3, 0, -0.1, 0.7, 1 / 3][i % 7])
        let r = blockSumTest(x, [7, 14])
        allNaN(r, STAT.concat(PICK), '週期')
        let r2 = blockSumTest(x, [7, 3, 14])
        assert.equal(r2.len, 3)
        allNaN(r2.each[0], STAT, 'L=7')
        allNaN(r2.each[2], STAT, 'L=14')
        assert.deepEqual([r2.each[0].df, r2.each[0].nBlock, r2.each[0].nCut], [9, 10, 7])
    })

    it(`幾乎為常數(非 0 之常數只差捨入殘差): 不屬全同, 照常計算而 se 極小、|z| 極大、p 極小; 0 附近之捨入殘差亦照常計算`, function() {
        let n = 84
        let L = [7, 14, 28]
        let one = new Array(n).fill(0.1)
        one[40] = 0.1 + Math.pow(2, -56)
        let mix = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 0.3 - 0.2 : 0.1))
        assert.ok(one[40] !== 0.1 && 0.3 - 0.2 !== 0.1, '前提: 與 0.1 只差捨入')
        for (let [k, x] of [['一個元素不同', one], ['兩種寫法混用', mix]]) {
            let r = blockSumTest(x, L)
            assert.ok(r.se > 0 && r.se < 1e-14, `${k} se ${r.se}`)
            assert.ok(r.z > 1e14 && r.pHigh > 0 && r.pHigh < 1e-30 && r.pLow === 1, `${k} z ${r.z} pHigh ${r.pHigh} pLow ${r.pLow}`)
            let m = blockSumTest(x.map((v) => -v), L)
            assert.deepEqual([m.z, m.pHigh, m.pLow], [-r.z, r.pLow, r.pHigh], `${k} 負值者兩側互換`)
            //呼叫端先歸平後即為全同
            allNaN(blockSumTest(x.map((v) => Number(v.toFixed(12))), L), STAT, `${k} 歸平`)
        }
        let r0 = blockSumTest(Array.from({ length: n }, (_, i) => 1e-17 * Math.sin(i * i)), L)
        assert.ok(Math.abs(r0.z) < 5 && r0.pHigh > 0.01 && r0.pLow > 0.01, `0 附近 z ${r0.z}`)
    })

    it(`缺值: sum 與全部統計量 NaN, 不略過也不當 0, nMissing 為個數; 數字字串有效; 型別陣列`, function() {
        let x = [1, 3, 2, 5, 4, 7, 6, 9]
        for (let bad of [null, undefined, NaN, Infinity, 'abc', '', true, {}, []]) {
            let y = x.slice()
            y[3] = bad
            y[6] = bad
            let r = blockSumTest(y, [1, 2])
            assert.equal(r.nMissing, 2)
            allNaN(r, ['sum'].concat(STAT, PICK), String(bad))
            r.each.forEach((v) => allNaN(v, STAT, String(bad)))
            assert.equal(r.nActive, 6, '缺值不計為非零')
        }
        let ref = blockSumTest(x, [1, 2])
        assert.deepEqual(blockSumTest(x.map(String), ['1', '2'], { minBlock: '2', minActive: '3' }), ref)
        assert.deepEqual(blockSumTest(Float64Array.from(x), Int32Array.from([1, 2])), ref)
        assert.deepEqual(x, [1, 3, 2, 5, 4, 7, 6, 9], '不改寫輸入')
    })

    it(`minBlock: 任一塊長不足者該塊長與整體皆 NaN(不改用較短之塊), 其餘塊長照給`, function() {
        let g = gaussOf(refRng(2))
        let x = Array.from({ length: 27 }, g)
        let r = blockSumTest(x, [7, 14])
        assert.ok(Number.isFinite(r.each[0].se))
        assert.deepEqual([r.each[1].nBlock, r.each[1].nCut], [1, 0])
        allNaN(r.each[1], STAT.concat('df'), 'L=14')
        allNaN(r, STAT.concat(PICK), '整體')
        assert.ok(Number.isFinite(r.sum))
        //恰足
        let r2 = blockSumTest(x.concat(g()), [7, 14])
        assert.deepEqual([r2.each[1].nBlock, r2.each[1].nCut], [2, 1])
        assert.ok(Number.isFinite(r2.se))
        //minBlock 4: 塊長 7 恰 4 塊(切點只有 1 個), 塊長 14 不足
        let r3 = blockSumTest(x.concat(g()), [7], { minBlock: 4 })
        assert.deepEqual([r3.nBlock, r3.nCut, r3.df], [4, 1, 3])
        allNaN(blockSumTest(x, [7], { minBlock: 4 }), STAT, 'minBlock 4 不足')
    })

    it(`minActive: 以最短塊長、自第 0 個元素起切, 末塊不足亦計; 不足者全部統計量 NaN 而 sum、nActive 照給`, function() {
        //n = 11, 最短塊長 3: 塊 [0-2][3-5][6-8][9-10]; 非零於 0、3、10(末塊不足 3 個); 以塊長 4 切則只有 2 塊非零
        let x = [2, 0, 0, -1, 0, 0, 0, 0, 0, 0, 5]
        let r = blockSumTest(x, [4, 3], { minActive: 3 })
        assert.equal(r.nActive, 3)
        assert.ok(Number.isFinite(r.se))
        let r2 = blockSumTest(x, [4, 3], { minActive: 4 })
        assert.deepEqual([r2.nActive, r2.sum], [3, 6])
        allNaN(r2, STAT.concat(PICK), 'minActive')
        r2.each.forEach((v) => allNaN(v, STAT, 'minActive each'))
        assert.deepEqual(r2.each.map((v) => [v.len, v.df, v.nBlock, v.nCut]), r.each.map((v) => [v.len, v.df, v.nBlock, v.nCut]))
        //塊內正負相消(塊和為 0)仍為活躍
        assert.equal(blockSumTest([1, -1, 0, 0, 3, 0], [2]).nActive, 2)
    })

    it(`參數: x、lens、opt 無效者拋固定訊息(不含傳入之值)`, function() {
        let x = [1, 2, 3, 4, 6]
        let cases = [
            [() => blockSumTest(null, [1]), 'invalid x: must be an array'],
            [() => blockSumTest('123', [1]), 'invalid x: must be an array'],
            [() => blockSumTest(x), 'invalid lens: must be an array'],
            [() => blockSumTest(x, 7), 'invalid lens: must be an array'],
            [() => blockSumTest(x, []), 'invalid lens: must be a non-empty array of distinct positive integers'],
            [() => blockSumTest(x, [1, 0]), 'invalid lens[1]: must be a positive integer'],
            [() => blockSumTest(x, [1.5]), 'invalid lens[0]: must be a positive integer'],
            [() => blockSumTest(x, [2, null]), 'invalid lens[1]: must be a positive integer'],
            [() => blockSumTest(x, [2, 1, '2']), 'invalid lens[2]: must be different from the other elements of lens'],
            [() => blockSumTest(x, [1], 5), 'invalid opt: must be a readable object'],
        ]
        for (let v of [1, 0, 2.5, 'abc', NaN, true]) {
            cases.push([() => blockSumTest(x, [1], { minBlock: v }), 'invalid opt.minBlock: must be an integer not less than 2'])
        }
        for (let v of [-1, 0.5, 'abc', NaN, true]) {
            cases.push([() => blockSumTest(x, [1], { minActive: v }), 'invalid opt.minActive: must be a non-negative integer'])
        }
        for (let [f, msg] of cases) {
            assert.throws(f, (e) => e instanceof Error && e.message === msg, msg)
        }
        assert.deepEqual(blockSumTest(x, [1], { minBlock: null, minActive: undefined }), blockSumTest(x, [1]))
        assert.deepEqual(blockSumTest(x, [1], null), blockSumTest(x, [1]))
        assert.equal(ws.blockSumTest, blockSumTest, '由 WStatistic 具名匯出')
    })

    it(`統計性質: 逐日獨立時單尾 5% 之誤判率不逾名目; 14 日成塊時以逐日之標準誤嚴重偏鬆而本函數不然(固定種子)`, function() {
        let r = refRng(99)
        let g = gaussOf(r)
        let N = 600
        let c = { ind: 0, blk: 0, naive: 0 }
        for (let i = 0; i < N; i++) {
            let a = Array.from({ length: 182 }, g)
            c.ind += blockSumTest(a, [7, 14, 28]).pHigh <= 0.05 ? 1 : 0
            let k = Math.floor(r() * 14)
            let s = g()
            let b = Array.from({ length: 182 }, () => {
                if (k === 14) {
                    k = 0
                    s = g()
                }
                k++
                return s + g()
            })
            c.blk += blockSumTest(b, [7, 14, 28]).pHigh <= 0.05 ? 1 : 0
            c.naive += blockSumTest(b, [1]).pHigh <= 0.05 ? 1 : 0
        }
        //名目 5%, 600 組之標準誤約 0.9 個百分點; 上限取 8%(3 個標準誤以上)
        assert.ok(c.ind / N < 0.08 && c.blk / N < 0.08, JSON.stringify(c))
        assert.ok(c.naive / N > 0.2, `前提: 以塊長 1 者偏鬆 ${JSON.stringify(c)}`)
    })

})
