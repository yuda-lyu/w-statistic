import assert from 'assert'
import arrAverageWithNormCI from '../src/arrAverageWithNormCI.mjs'
import arrAverageWithLogNormCI from '../src/arrAverageWithLogNormCI.mjs'


//規則帳本 R16(平均之 t 信賴界: 三種模式之 p 皆為信賴水準; 雙尾回傳 [下界, 上界])
//  參考值: Student 之睡眠資料(R 之 sleep, 兩藥之差)之 R t.test 之 95% 區間 [0.7001142, 2.4598858](R 之說明文件之例);
//  t 分布表(四位小數): t(0.975, 4) = 2.7764、t(0.975, 9) = 2.2622、t(0.975, 10) = 2.2281、t(0.95, 10) = 1.8125


let SLEEP = [1.2, 2.4, 1.3, 1.3, 0.0, 1.0, 1.8, 0.8, 4.6, 1.4]
let ARR = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]


//msOf, 平均與標準誤(樣本標準差 ÷ √n)之定義式
let msOf = (a) => {
    let n = a.length
    let m = a.reduce((x, y) => x + y, 0) / n
    let s = Math.sqrt(a.reduce((x, y) => x + (y - m) ** 2, 0) / (n - 1))
    return { m, se: s / Math.sqrt(n) }
}


describe(`unit-averageCI 平均之 t 信賴界之雙尾模式(R16)`, function() {

    it(`教科書之例: 睡眠資料之雙尾 95% = R t.test 之 [0.7001142, 2.4598858](下界在前)`, async function() {
        let r = await arrAverageWithNormCI(SLEEP, 0.95)
        assert.ok(Array.isArray(r) && r.length === 2)
        assert.ok(Math.abs(r[0] - 0.7001142) < 5e-8 && Math.abs(r[1] - 2.4598858) < 5e-8, JSON.stringify(r))
        //預設模式即雙尾
        assert.deepStrictEqual(await arrAverageWithNormCI(SLEEP, 0.95, 'two-tailed'), r)
    })

    it(`t 分布表: 雙尾 95% 之兩界 = 平均 ∓ t((1 + p) ÷ 2, n − 1) × 標準誤(自由度 4、10; 含 [22.52, 43.85] 之例)`, async function() {
        for (let [a, tq] of [[ARR, 2.2281], [[1, 2, 3, 4, 5], 2.7764]]) {
            let { m, se } = msOf(a)
            let r = await arrAverageWithNormCI(a, 0.95)
            assert.ok(Math.abs(r[0] - (m - tq * se)) < 6e-5 * se && Math.abs(r[1] - (m + tq * se)) < 6e-5 * se, JSON.stringify(r))
        }
        let r = await arrAverageWithNormCI(ARR, 0.95)
        assert.strictEqual(r[0].toFixed(2), '22.52')
        assert.strictEqual(r[1].toFixed(2), '43.85')
    })

    it(`單尾模式不變: p 為單尾之信賴水準(對 t 表; 與修正前之值逐位相同)`, async function() {
        let { m, se } = msOf(ARR)
        let up = await arrAverageWithNormCI(ARR, 0.95, 'upper-tail')
        let lo = await arrAverageWithNormCI(ARR, 0.95, 'lower-tail')
        assert.ok(Math.abs(up - (m + 1.8125 * se)) < 6e-5 * se && Math.abs(lo - (m - 1.8125 * se)) < 6e-5 * se)
        //修正前之輸出(單尾之 JSDoc 範例)
        assert.strictEqual(up, 41.85625495776645)
        assert.strictEqual(lo, 24.507381405869904)
    })

    it(`雙尾之信賴水準 p 之兩界 = 單尾之信賴水準 (1 + p) ÷ 2 之下界與上界(逐位相同); 下界 < 上界、隨 p 變寬; p 為 0 兩界皆為平均、p 為 1 為 [-Infinity, Infinity]`, async function() {
        let prev = 0
        for (let p of [0.1, 0.5, 0.8, 0.9, 0.95, 0.99, 0.999]) {
            let r = await arrAverageWithNormCI(SLEEP, p)
            let q = (1 + p) / 2
            assert.strictEqual(r[0], await arrAverageWithNormCI(SLEEP, q, 'lower-tail'), `p ${p}`)
            assert.strictEqual(r[1], await arrAverageWithNormCI(SLEEP, q, 'upper-tail'), `p ${p}`)
            assert.ok(r[0] < r[1] && r[1] - r[0] > prev, `p ${p}`)
            prev = r[1] - r[0]
        }
        let { m } = msOf(SLEEP)
        let r0 = await arrAverageWithNormCI(SLEEP, 0)
        assert.ok(Math.abs(r0[0] - m) < 1e-15 && Math.abs(r0[1] - m) < 1e-15)
        assert.deepStrictEqual(await arrAverageWithNormCI(SLEEP, 1), [-Infinity, Infinity])
        //全同資料(sigma 為 0): p 為 1 仍為 [-Infinity, Infinity](分位 Infinity × 0 不得成 NaN); 其餘 p 兩界皆為該值
        assert.deepStrictEqual(await arrAverageWithNormCI([5, 5, 5], 1), [-Infinity, Infinity])
        assert.deepStrictEqual(await arrAverageWithNormCI([5, 5, 5], 0.95), [5, 5])
        assert.deepStrictEqual(await arrAverageWithLogNormCI([5, 5, 5], 1), [0, Infinity])
    })

    it(`遷移: 修正前以 p = α 取得之雙尾區間(上界在前)= 修正後以 1 − α 取得者之兩值對調(至捨入)`, async function() {
        //修正前之輸出(修正前之 JSDoc 範例與測試所釘之值)
        let old = [[0.25, [39.026745129035845, 27.336891234600518]], [0.5, [36.53111791211017, 29.832518451526187]], [0.75, [34.74951166569791, 31.614124697938454]]]
        for (let [pOld, [hi, lo]] of old) {
            let r = await arrAverageWithNormCI(ARR, 1 - pOld)
            assert.ok(Math.abs(r[0] - lo) < 1e-12 && Math.abs(r[1] - hi) < 1e-12, `p ${pOld}`)
        }
    })

    it(`對數常態版: 雙尾 = 取 log 後之雙尾之 exp(下界在前); 睡眠資料之 exp 之 95% = exp([0.7001142, 2.4598858]); p 為 1 為 [0, Infinity]; 單尾不變`, async function() {
        let x = SLEEP.map(Math.exp)
        let r = await arrAverageWithLogNormCI(x, 0.95)
        let n = await arrAverageWithNormCI(x.map(Math.log), 0.95)
        assert.deepStrictEqual(r, [Math.exp(n[0]), Math.exp(n[1])])
        assert.ok(Math.abs(r[0] / Math.exp(0.7001142) - 1) < 1e-7 && Math.abs(r[1] / Math.exp(2.4598858) - 1) < 1e-7, JSON.stringify(r))
        assert.ok(r[0] < r[1])
        assert.deepStrictEqual(await arrAverageWithLogNormCI(x, 1), [0, Infinity])
        //單尾(修正前之 JSDoc 範例之值)
        assert.strictEqual(await arrAverageWithLogNormCI(ARR, 0.95, 'upper-tail'), 41.610938902127394)
        assert.strictEqual(await arrAverageWithLogNormCI(ARR, 0.95, 'lower-tail'), 17.782212338746568)
    })

    //帶預設之位置參數: undefined、null 為未給而用預設(跨套件規格〈輸入參數之檢測機制〉K2、K3)
    it(`mode 為 undefined、null 時同未給(雙尾); 其餘非三種字串者仍失敗`, async function() {
        for (let f of [arrAverageWithNormCI, arrAverageWithLogNormCI]) {
            let want = await f(ARR, 0.95, 'two-tailed')
            assert.ok(Array.isArray(want) && want[0] < want[1])
            for (let mode of [undefined, null]) {
                assert.deepStrictEqual(await f(ARR, 0.95, mode), want, `${f.name} ${mode}`)
            }
            for (let mode of ['', 'null', 'Two-tailed', 0, false, NaN, {}, ['two-tailed']]) {
                await assert.rejects(f(ARR, 0.95, mode), { message: `invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'` }, `${f.name} ${String(mode)}`)
            }
        }
    })

})
