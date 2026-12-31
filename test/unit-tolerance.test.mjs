import assert from 'assert/strict'
import regMpLine from '../src/regMpLine.mjs'
import exactTolerances from './tools/exactTolerance.mjs'
import { mulberry32 } from './tools/refStat.mjs'


//規則帳本 R30(regMpLine 之 tolerances): 第 j 個為 1 − R²(matX 第 j 欄對其餘各欄之最小平方迴歸; useRegIntercept 為 true 時含截距, 為 false 時不減平均), 0 至 1
//  參考解 exactTolerances 以 BigInt 算行列式比(src 為正交化, 兩種算法互相獨立)


//tol, 以任意之 matY 取 tolerances(與 matY 無關)
let tol = (matX, useRegIntercept = true) => {
    return regMpLine(matX, matX.map((_, i) => [i * i % 7]), { useRegIntercept, useSync: true }).tolerances
}


//gen, n 列 p 欄
let gen = (n, p, f) => Array.from({ length: n }, (_, i) => Array.from({ length: p }, (_, j) => f(i, j)))


describe('unit-tolerance: regMpLine 之 tolerances', function() {

    //cmp, 逐欄對精確解; relTol 為相對差之上限
    let cmp = (rows, icpt, relTol, msg) => {
        let got = tol(rows, icpt)
        let want = exactTolerances(rows, icpt)
        assert.equal(got.length, want.length, msg)
        got.forEach((v, j) => {
            let ok = want[j] <= 1e-16 ? v === 0 : Math.abs(v - want[j]) <= relTol * want[j]
            assert.ok(ok, `${msg} 第 ${j} 欄: 得 ${v}, 應為 ${want[j]}`)
        })
        return want
    }

    it('手算之值: 兩欄之相關係數平方為 42.25 ÷ 43.75 者皆為 1.5 ÷ 43.75; 不含截距者為 1 − 20² ÷ (14 × 29)', function() {
        let X = [[0, 0], [1, 2], [2, 3], [3, 4]]
        for (let v of tol(X)) {
            assert.ok(Math.abs(v - 1.5 / 43.75) < 1e-15, `${v}`)
        }
        for (let v of tol(X, false)) {
            assert.ok(Math.abs(v - 6 / 406) < 1e-15, `${v}`)
        }
    })

    it('對 BigInt 參考解: 1 至 6 欄、含截距與不含截距、一般至近共線(容許值 1e-8 以下)', function() {
        let rnd = mulberry32(5)
        let low = 1
        for (let i = 0; i < 300; i++) {
            let p = 1 + i % 6
            let n = p + 2 + Math.floor(rnd() * 15)
            cmp(gen(n, p, () => rnd() * 10 - 5), i % 4 > 1, 1e-11, `一般 ${i}`)
            let rows = gen(12, 4, () => rnd() * 10 - 5)
            for (let r of rows) {
                r[2] = r[0] - 2 * r[1] + 1e-4 * r[2]
            }
            low = Math.min(low, ...cmp(rows, i % 2 === 0, 1e-9, `近共線 ${i}`))
        }
        assert.ok(low < 1e-8, `前提: 最小之容許值 ${low}`)
    })

    it('欄多(12 欄)而部分欄相依: 相依之欄為 0, 其餘同參考解', function() {
        let rnd = mulberry32(9)
        for (let icpt of [true, false]) {
            for (let dep of [[0, 1, 11], [3, 7, 8], [10, 5, 0]]) {
                let rows = gen(30, 12, () => Math.floor(rnd() * 100))
                for (let r of rows) {
                    r[dep[0]] = 3 * r[dep[1]] - 2 * r[dep[2]]
                }
                let want = cmp(rows, icpt, 1e-13, `相依 ${dep}`)
                assert.deepEqual(want.map((v, j) => v === 0 ? j : -1).filter((j) => j >= 0), [...dep].sort((a, b) => a - b))
            }
        }
    })

    it('共線者為 0: 重複之欄、線性組合、全同之欄(含截距)、全為 0 之欄、列數不足', function() {
        let a = [3, 1, 4, 1, 5, 9, 2, 6]
        let b = [2, 7, 1, 8, 2, 8, 1, 8]
        let mk = (...cols) => a.map((_, i) => cols.map((c) => c[i]))
        let same = a.map(() => 0.1)
        let zero = a.map(() => 0)
        let isZero = (rows, icpt) => {
            cmp(rows, icpt, 1e-13, JSON.stringify(rows[0]))
            return tol(rows, icpt).map((v) => v === 0)
        }
        for (let icpt of [true, false]) {
            assert.deepEqual(isZero(mk(a, b, a), icpt), [true, false, true])
            assert.deepEqual(isZero(mk(a, b, a.map((v, i) => 0.1 * v + 0.2 * b[i])), icpt), [true, true, true])
            assert.deepEqual(isZero(mk(a, zero, b), icpt), [false, true, false])
            assert.deepEqual(isZero(mk(a, zero), icpt), [false, true])
            assert.deepEqual(isZero(gen(3, 5, (i, j) => (i * 7 + j * j * 3) % 11 + i * j), icpt), [true, true, true, true, true])
        }
        assert.deepEqual(isZero(mk(a, same, b), true), [false, true, false])
        assert.deepEqual(isZero(mk(a, same, b), false), [false, false, false])
        assert.deepEqual(tol([[1, 2]]), [0, 0])
    })

    it('其餘各欄不提供資訊者為 1: 只有 1 欄、另一欄全同、彼此正交', function() {
        assert.deepEqual(tol([[1], [2], [4]]), [1])
        assert.deepEqual(tol([[1], [2], [4]], false), [1])
        assert.deepEqual(tol([[1, 5], [2, 5], [4, 5]]), [1, 0])
        for (let icpt of [true, false]) {
            assert.deepEqual(tol([[1, 1], [1, -1], [-1, 1], [-1, -1]], icpt), [1, 1])
        }
    })

    it('不受欄之尺度、平移(含截距)影響: 極大、極小與相差懸殊之欄, 共同偏移 1e8', function() {
        let rnd = mulberry32(21)
        for (let i = 0; i < 40; i++) {
            cmp(gen(10, 3, (_, j) => (rnd() - 0.5) * 10 ** (j * 90 - 90)), i % 2 === 0, 1e-12, `尺度懸殊 ${i}`)
            cmp(gen(10, 3, () => 1e8 + Math.floor(rnd() * 1000) / 8), true, 1e-12, `偏移 ${i}`)
        }
        let X = gen(8, 2, () => Math.floor(rnd() * 50) - 25)
        let base = tol(X)
        for (let k of [2 ** 1018, 2 ** -1060]) {
            assert.deepEqual(tol(X.map((r) => [r[0] * k, r[1]])), base, `第 0 欄乘 ${k}`)
        }
    })

    it('帶捨入而共同偏移大之共線欄為極小之正數, 遠低於文件所建議之門檻 1e-9', function() {
        let rows = Array.from({ length: 12 }, (_, i) => {
            let [a, b] = [1e8 + (i * 7 % 12) / 10, 1e8 + (i * 5 % 11) / 10]
            return [a, b, 0.1 * a + 0.2 * b]
        })
        cmp(rows, true, 1e-6, '偏移')
        assert.ok(tol(rows).every((v) => v > 0 && v < 1e-9), `${tol(rows)}`)
    })

    it('matX 含 NaN、±Infinity 者全為 NaN, 其他欄位照舊', function() {
        for (let v of [NaN, Infinity, -Infinity]) {
            assert.deepEqual(tol([[1, 2], [2, v], [3, 5], [4, 1]]), [NaN, NaN])
            assert.deepEqual(tol([[1, 2], [v, 2], [3, 5], [4, 1]]), [NaN, NaN]) //只在第一欄
        }
    })

    it('彼此正交之各欄為 1, 不因捨入而逾 1(8 列之兩水準全因子設計, 水準為 ±3: 不取上限者為 1.0000000000000004)', function() {
        let rows = Array.from({ length: 8 }, (_, i) => [0, 1, 2].map((j) => ((i >> j) & 1 ? 3 : -3)))
        for (let useRegIntercept of [true, false]) {
            assert.deepEqual(tol(rows, useRegIntercept), [1, 1, 1])
        }
    })

    it('與 matY、interpX、useSync 無關; matY 多欄者亦同; 不改寫輸入', async function() {
        let X = [[1, 2], [2, 3], [3, 5], [4, 4]]
        let copy = structuredClone(X)
        let want = tol(X)
        assert.deepEqual((await regMpLine(X, [[5, 1], [8, 1], [13, 1], [12, 4]])).tolerances, want)
        assert.deepEqual((await regMpLine(X, [[5], [8], [13], [12]], { interpX: [1, 1] })).tolerances, want)
        assert.deepEqual(X, copy)
    })

})
