import assert from 'assert'
import * as ws from '../src/WStatistic.mjs'
import shrinkMean from '../src/shrinkMean.mjs'
import poolByGroup from '../src/poolByGroup.mjs'


//規則帳本 R6(位置對齊之序列函數)、R12(外部套件查核)、R17(收縮常數 opt.c 為嚴格鍵)、R18(opt 之讀取): shrinkMean、poolByGroup
//  收縮平均 = 合計 ÷ (次數 + c)(c 個值為 0 之虛擬觀測; 分母為 0 者回 0); 依群匯集 = 同群各項之合計之和 ÷ (次數之和 + c), 回給該群之每一項


//確定性PRNG(mulberry32)
function mulberry32(a) {
    return function() {
        a |= 0
        a = a + 0x6D2B79F5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}

//refPool, 依群匯集之對照(以 BigInt 精確加總整數資料後再除; 與受測之補償加總無共用)
function refPoolInt(sum, cnt, labels, c) {
    let gs = new Map()
    let gc = new Map()
    for (let i = 0; i < sum.length; i++) {
        let g = labels[i]
        if (g < 0) {
            continue
        }
        gs.set(g, (gs.get(g) || 0n) + BigInt(sum[i]))
        gc.set(g, (gc.get(g) || 0n) + BigInt(cnt[i]))
    }
    return labels.map((g) => {
        if (g < 0) {
            return NaN
        }
        let d = Number(gc.get(g)) + c
        return d > 0 ? Number(gs.get(g)) / d : 0
    })
}

//toUnit, 有限雙精度 → 以 2^-1074 為單位之精確整數(BigInt)
function toUnit(x) {
    let b = new DataView(new ArrayBuffer(8))
    b.setFloat64(0, x)
    let u = b.getBigUint64(0)
    let e = Number((u >> 52n) & 0x7ffn)
    let m = u & ((1n << 52n) - 1n)
    if (e !== 0) {
        m |= 1n << 52n
    }
    let v = m << BigInt(e === 0 ? 0 : e - 1)
    return (u >> 63n) === 1n ? -v : v
}

//exactRatio, 精確參考解: Σsum ÷ (Σcnt + c), 各值以 BigInt 精確表示與加總, 商另取 64 位元以上之有效位後轉雙精度(與受測之補償加總、縮放無共用)
function exactRatio(sum, cnt, c) {
    let S = sum.reduce((a, x) => a + toUnit(x), 0n)
    let D = cnt.reduce((a, x) => a + toUnit(x), toUnit(c))
    if (D === 0n || S === 0n) {
        return 0
    }
    let len = (v) => (v < 0n ? -v : v).toString(2).length
    let sh = Math.max(0, len(D) - len(S) + 64)
    let q = (S << BigInt(sh)) / D
    let h = Math.floor(sh / 2)
    return Number(q) * 2 ** -h * 2 ** -(sh - h)
}

//near, 相對誤差 <= 8 ε(Σ 之補償加總 2 ε、分母 2 ε、除法 ε 之和之上界)
let near = (a, b, tag) => {
    assert.ok(Math.abs(a - b) <= 8 * Number.EPSILON * Math.abs(b), `${tag}: got ${a}, exact ${b}`)
}

let secret = 'S3cr3t-Val'
let throwsFixed = (fn, msg) => {
    assert.throws(fn, (e) => {
        assert.strictEqual(e.message, msg)
        assert.ok(!e.message.includes(secret))
        return true
    })
}


describe(`shrinkMean 收縮平均`, function() {

    it(`定義: sum ÷ (cnt + c); opt.c 預設 5; c = 0 為平均; 分母為 0 回 0; 次數越多越近於平均`, function() {
        assert.deepStrictEqual(shrinkMean([10, -3], [5, 1]), [1, -0.5])
        assert.deepStrictEqual(shrinkMean([10, -3], [5, 1], { c: 0 }), [2, -3])
        assert.deepStrictEqual(shrinkMean([10, 0, 7], [5, 0, 0], { c: 0 }), [2, 0, 0])
        let mean = 2
        let prev = 0
        for (let m of [1, 10, 100, 1000]) {
            let v = shrinkMean([mean * m], [m])[0]
            assert.ok(v > prev && v < mean)
            prev = v
        }
    })

    it(`對照: 隨機資料(含小數、負數、0 次)之每項與直接公式逐位相同`, function() {
        let rnd = mulberry32(11)
        let n = 500
        let s = Array.from({ length: n }, () => (rnd() - 0.4) * 1000)
        let k = Array.from({ length: n }, () => Math.floor(rnd() * 20))
        for (let c of [0, 0.5, 5, 30]) {
            let r = shrinkMean(s, k, { c })
            for (let i = 0; i < n; i++) {
                let d = k[i] + c
                assert.strictEqual(r[i], d > 0 ? s[i] / d : 0)
            }
        }
    })

    it(`缺值保留位置(R6): sum 或 cnt 為非有效數字之項回 NaN, 其餘不受影響; 數字字串轉數值`, function() {
        let bads = [null, undefined, NaN, Infinity, -Infinity, 'x', '', true, {}, [], secret]
        for (let b of bads) {
            assert.deepStrictEqual(shrinkMean([b, 10], [1, 5]), [NaN, 1])
            assert.deepStrictEqual(shrinkMean([3, 10], [b, 5]), [NaN, 1])
        }
        assert.deepStrictEqual(shrinkMean(['10', ' -3 '], ['5', 1]), [1, -0.5])
        assert.deepStrictEqual(shrinkMean([], []), [])
        //缺值優先於「分母為 0 回 0」
        assert.deepStrictEqual(shrinkMean([null, 7], [0, null], { c: 0 }), [NaN, NaN])
        assert.deepStrictEqual(poolByGroup([null, 7], [0, null], [0, 1], 2, { c: 0 }), [NaN, NaN])
    })

    it(`輸入檢測: 非陣列、長度不符、cnt 負數拋固定訊息(不含值); 型別陣列可; 回傳一般陣列、不改動輸入`, function() {
        throwsFixed(() => shrinkMean(secret, [1]), 'invalid sum: must be an array')
        throwsFixed(() => shrinkMean([1], null), 'invalid cnt: must be an array')
        throwsFixed(() => shrinkMean([1, 2], [1]), 'invalid cnt: must be an array with the same length as sum')
        throwsFixed(() => shrinkMean([1, 2], [1, -1]), 'invalid cnt[1]: must be a non-negative number or a missing value')
        let p = Proxy.revocable([], {})
        p.revoke()
        throwsFixed(() => shrinkMean(p.proxy, [1]), 'invalid sum: must be a readable array')
        throwsFixed(() => shrinkMean([1], p.proxy), 'invalid cnt: must be a readable array')
        let s = Float64Array.from([10, -3])
        let k = Int32Array.from([5, 1])
        let r = shrinkMean(s, k)
        assert.ok(Array.isArray(r))
        assert.deepStrictEqual(r, [1, -0.5])
        assert.deepStrictEqual(Array.from(s), [10, -3])
        assert.deepStrictEqual(Array.from(k), [5, 1])
        let s1 = ['10', null]
        let k1 = ['5', 1]
        shrinkMean(s1, k1)
        assert.deepStrictEqual([s1, k1], [['10', null], ['5', 1]])
    })

    it(`參考解自驗: exactRatio 於手算值(含溢位量級與中途抵銷)正確`, function() {
        assert.strictEqual(exactRatio([10], [5], 5), 1)
        assert.strictEqual(exactRatio([-3], [1], 5), -0.5)
        assert.strictEqual(exactRatio([0], [0], 0), 0)
        assert.strictEqual(exactRatio([1e308, 1e308, -1e308], [1, 1, 1], 5), 1e308 / 8)
        assert.strictEqual(exactRatio([1e16, 1, -1e16], [1, 1, 1], 0), 1 / 3)
        assert.strictEqual(exactRatio([5e-324], [1], 0), 5e-324)
    })

    it(`極端量級: cnt + c 之和溢位時仍得可表示之真值(不得為 0)`, function() {
        assert.deepStrictEqual(shrinkMean([1e308], [1e308], { c: 1e308 }), [0.5])
        assert.deepStrictEqual(shrinkMean([-5e307, 6], [1e308, 1], { c: 1e308 }), [-0.25, exactRatio([6], [1], 1e308)])
        //cnt 與 c 不相等之溢位(兩向)
        let M = Number.MAX_VALUE
        near(shrinkMean([1e10], [M], { c: M / 2 })[0], exactRatio([1e10], [M], M / 2), 'cnt > c')
        near(shrinkMean([-1e10], [M / 2], { c: M })[0], exactRatio([-1e10], [M / 2], M), 'cnt < c')
    })

})


describe(`poolByGroup 依群匯集之收縮平均`, function() {

    it(`定義: 群內 Σsum ÷ (Σcnt + c) 給每個成員; −1 為不屬任何群(NaN); c = 0 為群之平均; 群之分母為 0 回 0`, function() {
        assert.deepStrictEqual(poolByGroup([10, 2, -3, 6], [5, 1, 1, 2], [0, 0, -1, 1], 2), [12 / 11, 12 / 11, NaN, 6 / 7])
        assert.deepStrictEqual(poolByGroup([10, 2], [5, 1], [0, 0], 1, { c: 0 }), [2, 2])
        assert.deepStrictEqual(poolByGroup([0, 0, 1], [0, 0, 1], [0, 0, 1], 2, { c: 0 }), [0, 0, 1])
    })

    it(`對照: 整數資料(多群、含 −1)與 BigInt 精確加總之結果逐位相同; 單一成員之群 = shrinkMean`, function() {
        let rnd = mulberry32(21)
        for (let K of [1, 3, 17]) {
            let n = 400
            let s = Array.from({ length: n }, () => Math.round((rnd() - 0.45) * 2000))
            let k = Array.from({ length: n }, () => Math.floor(rnd() * 30))
            let g = Array.from({ length: n }, () => Math.floor(rnd() * (K + 1)) - 1)
            for (let c of [0, 5, 12.5]) {
                assert.deepStrictEqual(poolByGroup(s, k, g, K, { c }), refPoolInt(s, k, g, c), `K ${K} c ${c}`)
            }
        }
        let s = [3, -7, 11]
        let k = [2, 0, 9]
        assert.deepStrictEqual(poolByGroup(s, k, [0, 1, 2], 3), shrinkMean(s, k))
    })

    it(`群內之合計為補償加總: [1e16, 1, −1e16] 之合計為 1(逐項相加得 0)、與成員之次序無關`, function() {
        let r = poolByGroup([1e16, 1, -1e16], [1, 1, 1], [0, 0, 0], 1, { c: 0 })
        assert.deepStrictEqual(r, [1 / 3, 1 / 3, 1 / 3])
        let naive = 1e16 + 1 + -1e16
        assert.strictEqual(naive, 0)
        let rnd = mulberry32(31)
        let n = 300
        let s = Array.from({ length: n }, () => (rnd() - 0.5) * 10 ** Math.floor(rnd() * 12))
        let k = Array.from({ length: n }, () => rnd() * 4)
        let g = Array.from({ length: n }, () => Math.floor(rnd() * 4))
        let a = poolByGroup(s, k, g, 4)
        let perm = Array.from({ length: n }, (_, i) => n - 1 - i)
        let b = poolByGroup(perm.map((i) => s[i]), perm.map((i) => k[i]), perm.map((i) => g[i]), 4)
        for (let i = 0; i < n; i++) {
            assert.strictEqual(a[i], b[n - 1 - i])
        }
    })

    it(`對照: 小數、負數、量級混雜之資料與 BigInt 精確有理數之相對差 <= 8 ε(多群、各 c)`, function() {
        let rnd = mulberry32(41)
        for (let K of [2, 9]) {
            let n = 300
            let s = Array.from({ length: n }, () => (rnd() - 0.45) * 10 ** Math.floor(rnd() * 8))
            let k = Array.from({ length: n }, () => rnd() * 20)
            let g = Array.from({ length: n }, () => Math.floor(rnd() * (K + 1)) - 1)
            for (let c of [0, 5, 0.3]) {
                let r = poolByGroup(s, k, g, K, { c })
                for (let i = 0; i < n; i++) {
                    if (g[i] < 0) {
                        assert.ok(Number.isNaN(r[i]))
                        continue
                    }
                    let idx = g.map((v, j) => [v, j]).filter(([v]) => v === g[i]).map(([, j]) => j)
                    near(r[i], exactRatio(idx.map((j) => s[j]), idx.map((j) => k[j]), c), `K ${K} c ${c} i ${i}`)
                }
            }
        }
    })

    it(`極端量級: 群之合計或分母中途溢位時, 真值可表示者不得為 NaN 或 0(正負、中途抵銷、次數、c)`, function() {
        let big = 1e308
        let cases = [
            { name: '合計溢位(正)', s: [big, big], k: [1, 1], c: 5 },
            { name: '合計溢位(負)', s: [-big, -big], k: [1, 1], c: 5 },
            { name: '合計中途溢位而抵銷', s: [big, big, -big], k: [1, 1, 1], c: 5 },
            { name: '次數之和溢位', s: [5e307, 0], k: [big, big], c: 5 },
            { name: '合計與次數之和皆溢位', s: [big, big], k: [big, big], c: 0 },
            { name: 'c 近上限', s: [6, 2], k: [1, 1], c: big },
            { name: '單一成員而 cnt + c 溢位', s: [big], k: [big], c: big },
            { name: '分母之和恰超過上限(c 與次數各半)', s: [-3, 9], k: [Number.MAX_VALUE, 0], c: Number.MAX_VALUE },
        ]
        for (let { name, s, k, c } of cases) {
            let r = poolByGroup(s, k, s.map(() => 0), 1, { c })
            let exp = exactRatio(s, k, c)
            assert.ok(Number.isFinite(exp), `${name}: 前提(真值可表示)`)
            for (let v of r) {
                near(v, exp, name)
            }
        }
        //極端之群不影響其他群
        let r = poolByGroup([big, big, 10, 2], [1, 1, 5, 1], [0, 0, 1, 1], 2)
        near(r[0], exactRatio([big, big], [1, 1], 5), '極端群')
        assert.deepStrictEqual([r[2], r[3]], [12 / 11, 12 / 11])
        //與 shrinkMean 於單一成員之群一致(含極端量級)
        assert.deepStrictEqual(poolByGroup([big], [big], [0], 1, { c: big }), shrinkMean([big], [big], { c: big }))
    })

    it(`量級近上限之正負相消而各步不溢位者: 極小之餘量不得因縮放而消失`, function() {
        let cases = [
            { s: [1e308, -1e308, 1e-300], k: [0, 0, 1] },
            { s: [1.5e308, -1.5e308, 1e-18], k: [1, 1, 2] },
            { s: [1e300, -1e300, 5e-324], k: [0, 0, 1] },
        ]
        for (let { s, k } of cases) {
            let exp = exactRatio(s, k, 0)
            assert.ok(exp > 0, '前提(餘量非 0)')
            assert.deepStrictEqual(poolByGroup(s, k, [0, 0, 0], 1, { c: 0 }), [exp, exp, exp])
        }
    })

    it(`量級近上限之正負項中途溢位而相消: 任一次序皆得餘量之精確值(含極小之餘量)`, function() {
        let perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])))
        for (let rest of [[1e-300], [-1e-10], [3], [-1e-300, -1e-300]]) {
            let base = [1e308, 1e308, -1e308, -1e308, ...rest]
            let k = base.map(() => 1)
            let exp = exactRatio(base, k, 0)
            assert.ok(exp !== 0, '前提(餘量非 0)')
            for (let s of perms(base)) {
                assert.strictEqual(poolByGroup(s, k, s.map(() => 0), 1, { c: 0 })[0], exp, JSON.stringify(s))
            }
        }
    })

    it(`成員之次序無關(逐位): 三層量級相消之群於全部次序皆得精確值`, function() {
        let perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((r) => [x, ...r])))
        let base = [2 ** 120, 2 ** 60, 1, -(2 ** 120), 3, -(2 ** 60)]
        let k = base.map(() => 1)
        let exp = exactRatio(base, k, 0)
        assert.strictEqual(exp, 4 / 6)
        for (let s of perms(base)) {
            assert.strictEqual(poolByGroup(s, k, s.map(() => 0), 1, { c: 0 })[0], exp, JSON.stringify(s))
        }
        //同絕對值之正負項之先後亦不得影響(固定次序之第二鍵)
        let ties = [-(2 ** 57), -8.000000000000002, 8.000000000000002, 8.000000000000002]
        let one = [1, 1, 1, 1]
        let r0 = poolByGroup(ties, one, [0, 0, 0, 0], 1, { c: 0 })[0]
        near(r0, exactRatio(ties, one, 0), '同絕對值')
        for (let s of perms(ties)) {
            assert.strictEqual(poolByGroup(s, one, [0, 0, 0, 0], 1, { c: 0 })[0], r0, JSON.stringify(s))
        }
        //分母側: 次數量級懸殊(c 一併合計)之各次序逐位相同
        let counts = [2 ** 60, 1, 2 ** 7, 3, 2 ** 60]
        let first = poolByGroup(counts.map(() => 1), counts, counts.map(() => 0), 1, { c: 0.5 })[0]
        for (let t of perms(counts)) {
            assert.strictEqual(poolByGroup(t.map(() => 1), t, t.map(() => 0), 1, { c: 0.5 })[0], first, JSON.stringify(t))
        }
    })

    it(`K 遠大於實際群數(含最大安全整數): 只依出現之群號分組`, function() {
        assert.deepStrictEqual(poolByGroup([10, 2, 7], [5, 1, 2], [0, -1, 0], Number.MAX_SAFE_INTEGER), [17 / 12, NaN, 17 / 12])
        assert.deepStrictEqual(poolByGroup([10], [5], [Number.MAX_SAFE_INTEGER - 1], Number.MAX_SAFE_INTEGER), [1])
    })

    it(`缺值保留位置(R6): sum / cnt 缺值之項不計入其群且回 NaN; labels 缺值同 −1; 群內無有效成員者其各項皆 NaN`, function() {
        assert.deepStrictEqual(poolByGroup([10, null, 2], [5, 3, 1], [0, 0, 0], 1, { c: 0 }), [2, NaN, 2])
        assert.deepStrictEqual(poolByGroup([10, 4, 2], [5, 'x', 1], [0, 0, 0], 1, { c: 0 }), [2, NaN, 2])
        assert.deepStrictEqual(poolByGroup([10, 4], [5, 1], [0, null], 2, { c: 0 }), [2, NaN])
        assert.deepStrictEqual(poolByGroup([NaN, NaN, 3], [1, 1, 1], [0, 0, 1], 2, { c: 0 }), [NaN, NaN, 3])
        assert.deepStrictEqual(poolByGroup(['10', ' 2 '], ['5', 1], ['0', ' 0 '], '1', { c: '0' }), [2, 2])
        assert.deepStrictEqual(poolByGroup([], [], [], 1), [])
    })

    it(`輸入檢測: 長度不符、cnt 負數、群號越界或非整數、K 無效拋固定訊息(不含值); 型別陣列可; 回傳一般陣列、不改動輸入`, function() {
        throwsFixed(() => poolByGroup([1, 2], [1], [0, 0], 1), 'invalid cnt: must be an array with the same length as sum')
        throwsFixed(() => poolByGroup([1, 2], [1, 1], [0], 1), 'invalid labels: must be an array with the same length as sum')
        throwsFixed(() => poolByGroup([1], [-2], [0], 1), 'invalid cnt[0]: must be a non-negative number or a missing value')
        for (let b of [2, -2, 0.5, '1.5', 1e300]) {
            throwsFixed(() => poolByGroup([1, 1], [1, 1], [0, b], 2), 'invalid labels[1]: must be an integer from -1 to K - 1 or a missing value')
        }
        for (let K of [0, -1, 1.5, 'x', secret, null, undefined, NaN, Infinity, true, []]) {
            throwsFixed(() => poolByGroup([1], [1], [0], K), 'invalid K: must be a positive integer')
        }
        throwsFixed(() => poolByGroup([1], [1], secret, 1), 'invalid labels: must be an array')
        let p = Proxy.revocable([], {})
        p.revoke()
        throwsFixed(() => poolByGroup(p.proxy, [1], [0], 1), 'invalid sum: must be a readable array')
        throwsFixed(() => poolByGroup([1], p.proxy, [0], 1), 'invalid cnt: must be a readable array')
        throwsFixed(() => poolByGroup([1], [1], p.proxy, 1), 'invalid labels: must be a readable array')
        let r = poolByGroup(Float64Array.from([10, 2]), Uint16Array.from([5, 1]), Int8Array.from([0, 0]), 1)
        assert.ok(Array.isArray(r))
        assert.deepStrictEqual(r, [12 / 11, 12 / 11])
        let s = [10, '2']
        let k = ['5', 1]
        let g = [0, '0']
        poolByGroup(s, k, g, 1)
        assert.deepStrictEqual([s, k, g], [[10, '2'], ['5', 1], [0, '0']])
    })

    it(`匯出: shrinkMean、poolByGroup 自 WStatistic.mjs 具名匯出`, function() {
        assert.strictEqual(ws.shrinkMean, shrinkMean)
        assert.strictEqual(ws.poolByGroup, poolByGroup)
    })

})


describe(`opt.c 之讀取(shrinkMean、poolByGroup)`, function() {

    //資料之各項、各群於 c 之不同值下結果皆不同(可辨「用了哪個 c」); calls 之 a 為「簽章中 opt 之位置起」之引數
    let calls = [
        ['shrinkMean', (...a) => shrinkMean([10, -3, 7], [5, 1, 0], ...a), (c) => [10 / (5 + c), -3 / (1 + c), 7 / c]],
        ['poolByGroup', (...a) => poolByGroup([10, -3, 7], [5, 1, 0], [0, 0, 1], 2, ...a), (c) => [7 / (6 + c), 7 / (6 + c), 7 / c]],
    ]

    it(`未給、null、{}、{ c: undefined }、{ c: null }、只含他鍵者用預設 5; 數字與數字字串之 c 生效; -0 同 0`, function() {
        let none = Object.create(null)
        for (let [fn, call, want] of calls) {
            assert.deepStrictEqual(call(), want(5), `${fn} 不傳`)
            for (let [i, o] of [undefined, null, {}, none, { c: undefined }, { c: null }, { C: 0 }].entries()) {
                assert.deepStrictEqual(call(o), want(5), `${fn} #${i}`)
            }
            assert.deepStrictEqual(call({ c: 12.5 }), want(12.5), `${fn} 12.5`)
            assert.deepStrictEqual(call({ c: '12.5' }), want(12.5), `${fn} '12.5'`)
            assert.deepStrictEqual(call({ c: ' 2 ' }), want(2), `${fn} ' 2 '`)
            none.c = 2
            assert.deepStrictEqual(call(none), want(2), `${fn} 無原型之物件`)
            delete none.c
            assert.deepStrictEqual(call({ c: -0 }), call({ c: 0 }), `${fn} -0`)
        }
        assert.deepStrictEqual(shrinkMean([7], [0], { c: -0 }), [0])
        assert.deepStrictEqual(poolByGroup([7], [0], [0], 1, { c: -0 }), [0])
    })

    it(`嚴格鍵: opt.c 給了而無效(負數、NaN、±Infinity、非數字字串、布林、陣列、物件、函數)拋 invalid opt.c(不含值)`, function() {
        let bads = [-1, -5e-324, '-1', NaN, Infinity, -Infinity, 'x', 'NaN', '', '0x5', secret, true, false, [], [5], {}, () => 5]
        for (let [, call] of calls) {
            for (let c of bads) {
                throwsFixed(() => call({ c }), 'invalid opt.c: must be a non-negative number')
            }
        }
    })

    it(`opt 非一般物件拋 invalid opt(舊寫法之位置數字亦同, 不得當成未給而用預設)`, function() {
        class Opt {
            c = 0
        }
        //舊寫法: c 為 shrinkMean 之第 3、poolByGroup 之第 5 個位置引數
        let bads = [5, 0, 12.5, -1, NaN, '5', '0', '', secret, true, false, [], [0], () => 0, new Map([['c', 0]]), new Opt(), Object.create({ c: 0 })]
        for (let [, call] of calls) {
            for (let o of bads) {
                throwsFixed(() => call(o), 'invalid opt: must be a readable object')
            }
        }
        //opt 之後之引數不讀(poolByGroup 之第 6 個引數)
        assert.deepStrictEqual(poolByGroup([10], [5], [0], 1, undefined, 0), [1])
        assert.deepStrictEqual(shrinkMean([10], [5], undefined, 0), [1])
    })

})
