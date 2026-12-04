import assert from 'assert'
import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import * as ws from '../src/WStatistic.mjs'
import clusterPropCI from '../src/clusterPropCI.mjs'
import refRng from './tools/refRng.mjs'


//規則帳本 R15(群集層級之比例信賴區間)
//  參考解: t 之分位以 t 分布表之值(四位小數); 自助法以同一亂數源之定義式(索引 floor(u × k)、依序加總之平均、排序、第 7 型分位之直接式); 小 k 以窮舉全部重抽之精確分布


//q7, 已排序陣列之第 7 型分位(直接式)
let q7 = (s, p) => {
    let h = (s.length - 1) * p
    let a = Math.floor(h)
    return a + 1 < s.length ? s[a] + (h - a) * (s[a + 1] - s[a]) : s[a]
}


//bootRef, 自助法之定義式
let bootRef = (rates, B, rnd, level = 0.95) => {
    let k = rates.length
    let bs = []
    for (let b = 0; b < B; b++) {
        let s = 0
        for (let j = 0; j < k; j++) {
            s += rates[Math.floor(rnd() * k)]
        }
        bs.push(s / k)
    }
    bs.sort((x, y) => x - y)
    return { lo: q7(bs, (1 - level) / 2), hi: q7(bs, (1 + level) / 2) }
}


//ratesOf, 合成之各群之比例(群內 20 個量; 群之命中率各異)
let ratesOf = (k, seed, pMax = 0.3) => {
    let rnd = pseudoRandom(seed, true)
    return Array.from({ length: k }, () => {
        let p = pMax * rnd()
        let h = 0
        for (let j = 0; j < 20; j++) {
            if (rnd() < p) {
                h++
            }
        }
        return h / 20
    })
}


describe(`unit-clusterPropCI 群集層級之比例信賴區間(R15)`, function() {

    it(`t 區間: 平均、樣本標準差(n − 1)、自由度 k − 1 之雙尾分位(對 t 分布表之值)`, function() {
        //t 分布表(雙尾 95%: 自由度 1、2、9、29; 雙尾 90%: 自由度 9)
        let table = [[2, 0.95, 12.7062], [3, 0.95, 4.3027], [10, 0.95, 2.2622], [30, 0.95, 2.0452], [10, 0.9, 1.8331]]
        for (let [k, level, tq] of table) {
            let rates = k === 2 ? [0.05, 0.3] : (k === 3 ? [0.1, 0, 0.25] : ratesOf(k, 10 + k))
            let r = clusterPropCI(rates, { level, count: 10 })
            let m = rates.reduce((a, b) => a + b, 0) / k
            let sd = Math.sqrt(rates.reduce((a, b) => a + (b - m) ** 2, 0) / (k - 1))
            assert.ok(Math.abs(r.mean - m) < 1e-15 && Math.abs(r.sd - sd) < 1e-15)
            assert.ok(Math.abs(r.t.q - tq) < 5e-5, `k ${k} level ${level}: ${r.t.q}`)
            assert.ok(Math.abs(r.t.lo - (m - r.t.q * sd / Math.sqrt(k))) < 1e-15 && Math.abs(r.t.hi - (m + r.t.q * sd / Math.sqrt(k))) < 1e-15)
            assert.ok(sd > 0, '前提: 各群之比例不全同')
        }
    })

    it(`群集自助法: 與同一亂數源之定義式(重抽 k 群、平均、第 7 型分位)相同; opt.seed 與 opt.rng`, function() {
        for (let seed of [1, 2, 3]) {
            let rates = ratesOf(10, seed)
            let r = clusterPropCI(rates, { seed, count: 4000 })
            let ref = bootRef(rates, 4000, pseudoRandom(seed, true))
            assert.ok(Math.abs(r.boot.lo - ref.lo) <= 1e-15 && Math.abs(r.boot.hi - ref.hi) <= 1e-15, `seed ${seed}`)
            let r2 = clusterPropCI(rates, { rng: pseudoRandom(seed + 100, true), count: 4000, level: 0.8 })
            let ref2 = bootRef(rates, 4000, pseudoRandom(seed + 100, true), 0.8)
            assert.ok(Math.abs(r2.boot.lo - ref2.lo) <= 1e-15 && Math.abs(r2.boot.hi - ref2.hi) <= 1e-15)
        }
        //分位非整數位置之內插: count 21、level 0.9 ⇒ (20 × 0.05) = 1 為整數; count 23 ⇒ 1.1(內插)
        let rates = ratesOf(6, 9)
        let r = clusterPropCI(rates, { seed: 4, count: 23, level: 0.9 })
        let ref = bootRef(rates, 23, pseudoRandom(4, true), 0.9)
        assert.ok(Math.abs(r.boot.lo - ref.lo) <= 1e-15 && Math.abs(r.boot.hi - ref.hi) <= 1e-15)
    })

    it(`群集自助法之分位接近窮舉之精確分布(k = 4, 全部 4^4 種重抽; 重抽 20 萬次)`, function() {
        let rates = [0, 0.05, 0.2, 0.6]
        let all = []
        for (let a = 0; a < 4; a++) {
            for (let b = 0; b < 4; b++) {
                for (let c = 0; c < 4; c++) {
                    for (let d = 0; d < 4; d++) {
                        all.push((rates[a] + rates[b] + rates[c] + rates[d]) / 4)
                    }
                }
            }
        }
        all.sort((x, y) => x - y)
        let F = (x) => all.filter((v) => v <= x + 1e-12).length / all.length
        //均勻亂數由測試自給(opt.rng): 本案驗重抽與分位之取法, 不驗預設亂數源之品質(定義式之逐位相同另見上一案)
        let r = clusterPropCI(rates, { count: 200000, rng: refRng(5) })
        //下界之精確累積機率在 2.5% 附近(重抽之誤差與分布之離散)
        assert.ok(F(r.boot.lo) >= 0.015 && F(r.boot.lo - 1e-9) <= 0.035, `下界 ${r.boot.lo} 之累積機率 ${F(r.boot.lo)}`)
        assert.ok(F(r.boot.hi) >= 0.965 && F(r.boot.hi - 1e-9) <= 0.985, `上界 ${r.boot.hi} 之累積機率 ${F(r.boot.hi)}`)
    })

    it(`判定取較嚴者: lo = 兩法之下界之較大者, hi = 兩法之上界之較小者(兩方向之交錯皆有案)`, function() {
        let cases = [
            [...Array(28).fill(1), 0, 0],
            [...Array(40).fill(0), 1, 1],
            [0, 0.05, 0.15, 0, 0, 0, 0.1, 0, 0, 0.3],
            [...Array(9).fill(0.5), 0],
            //下列兩案之大小關係不依亂數源(自助分位落在固定之原子附近, t 界之差距大於離散): 左偏 ⇒ t 之下界較高、上界較高; 右偏者相反
            [...Array(30).fill(0.9), 0, 0.05],
            [...Array(30).fill(0.1), 1, 0.95],
        ]
        let seen = { tLo: 0, bLo: 0, tHi: 0, bHi: 0 }
        for (let rates of cases) {
            //均勻亂數由測試自給(opt.rng): 本案驗合併之邏輯, 前提(兩方向皆出現)不依預設亂數源
            let r = clusterPropCI(rates, { rng: refRng(2) })
            assert.strictEqual(r.lo, Math.max(r.t.lo, r.boot.lo))
            assert.strictEqual(r.hi, Math.min(r.t.hi, r.boot.hi))
            seen[r.t.lo > r.boot.lo ? 'tLo' : 'bLo']++
            seen[r.t.hi < r.boot.hi ? 'tHi' : 'bHi']++
            //自助法之界不出各群之比例之範圍; t 之界可出 [0, 1](不夾值)
            assert.ok(r.boot.lo >= Math.min(...rates) && r.boot.hi <= Math.max(...rates))
        }
        //前提: 兩法之下界、上界之大小關係兩方向皆出現
        assert.ok(seen.tLo > 0 && seen.bLo > 0 && seen.tHi > 0 && seen.bHi > 0, JSON.stringify(seen))
        let r = clusterPropCI(cases[2])
        assert.ok(r.t.lo < 0, '前提: t 之下界可小於 0(不夾值)')
    })

    it(`退化與缺值: 全同 ⇒ 界皆為該值; 1 群 ⇒ 界為 NaN; 0 群 ⇒ 平均亦 NaN; 非有效之元素不計入(nSkip); { hit, n } 與數字字串同數值`, function() {
        let r = clusterPropCI([0.2, 0.2, 0.2, '0.2'])
        assert.deepStrictEqual([r.k, r.sd, r.t.lo, r.t.hi, r.boot.lo, r.boot.hi, r.lo, r.hi], [4, 0, 0.2, 0.2, 0.2, 0.2, 0.2, 0.2])
        //全同而群數非 2 之冪: 總和之捨入不得使界超出原值(0.2 三個之總和 ÷ 3 為 0.20000000000000004)、標準差為 0
        for (let [v, k] of [[0.2, 3], [0.1, 3], [0.7, 6], [0.3, 7]]) {
            let r3 = clusterPropCI(Array(k).fill(v))
            assert.deepStrictEqual([r3.mean, r3.sd, r3.t.lo, r3.t.hi, r3.boot.lo, r3.boot.hi, r3.lo, r3.hi], [v, 0, v, v, v, v, v, v], `${v} × ${k}`)
        }
        //level 極近 1: (1 + level) ÷ 2 捨入成 1, 仍須有限之分位(全同者界仍為該值, 不得 NaN)
        let top = 1 - 2 ** -53
        let rt = clusterPropCI([0.2, 0.2, 0.2], { level: top })
        assert.deepStrictEqual([rt.t.lo, rt.t.hi, rt.lo, rt.hi], [0.2, 0.2, 0.2, 0.2])
        let rs = clusterPropCI([0.1, 0.2, 0.3, 0.4], { level: top })
        assert.ok(Number.isFinite(rs.t.q) && rs.t.q > clusterPropCI([0.1, 0.2, 0.3, 0.4], { level: 0.999999 }).t.q && Number.isFinite(rs.t.hi))
        //level 為數字字串
        assert.deepStrictEqual(clusterPropCI([0.1, 0.2, 0.3], { level: '0.9' }), clusterPropCI([0.1, 0.2, 0.3], { level: 0.9 }))
        //level 甚小而各群比例甚偏: 兩區間不相交, lo > hi
        let rd = clusterPropCI([0.845, 0, 0, 0.033, 0.005], { level: 0.001, rng: refRng(3) })
        assert.ok(rd.lo > rd.hi, `lo ${rd.lo} hi ${rd.hi}`)
        let r1 = clusterPropCI([0.3, null])
        assert.ok(r1.k === 1 && r1.mean === 0.3 && r1.nSkip === 1 && [r1.sd, r1.t.lo, r1.boot.hi, r1.lo, r1.hi].every(Number.isNaN))
        let r0 = clusterPropCI(['-', 'NP', NaN])
        assert.ok(r0.k === 0 && r0.nSkip === 3 && Number.isNaN(r0.mean) && Number.isNaN(r0.lo))
        let rates = ratesOf(10, 21)
        let base = clusterPropCI(rates, { seed: 3 })
        let junk = [null, undefined, '-', 'NP', '', NaN, Infinity, -Infinity, '1e400', true, false, [0.5], new Map(), new Date(0), '0x10']
        let mixed = []
        rates.forEach((v, i) => {
            mixed.push(v)
            mixed.push(junk[i % junk.length])
        })
        mixed.push(...junk.slice(10))
        let r2 = clusterPropCI(mixed, { seed: 3 })
        assert.strictEqual(r2.nSkip, junk.length)
        assert.deepStrictEqual({ ...r2, nSkip: 0 }, { ...base, nSkip: 0 })
        //{ hit, n } 與數字字串
        let objs = rates.map((v) => ({ hit: Math.round(v * 20), n: 20 }))
        assert.deepStrictEqual(clusterPropCI(objs, { seed: 3 }), base)
        assert.deepStrictEqual(clusterPropCI(rates.map((v) => ` ${v} `), { seed: 3 }), base)
        assert.deepStrictEqual(clusterPropCI(rates.map((v) => ({ hit: String(Math.round(v * 20)), n: '20' })), { seed: 3 }), base)
        //群內之量數不等: 各群等權(不依 n 加權、不合併為總命中 ÷ 總量數)
        let ru = clusterPropCI([{ hit: 1, n: 10 }, { hit: 30, n: 100 }, { hit: 0, n: 5 }], { count: 10 })
        assert.strictEqual(ru.k, 3)
        assert.deepStrictEqual(ru.rates, [0.1, 0.3, 0])
        assert.ok(Math.abs(ru.mean - 0.4 / 3) < 1e-15 && Math.abs(ru.mean - 31 / 115) > 0.1, '等權平均 ≠ 合併之比例')
    })

    it(`可重現: 同種子同結果, 異種子之自助法之界不同; 預設種子 1; 不改動輸入`, function() {
        //連續之比例(各值相異, 自助法之平均之分布近連續, 異種子之分位才會不同)
        let rnd = pseudoRandom(31, true)
        let rates = Array.from({ length: 12 }, () => 0.6 * rnd())
        let copy = rates.slice()
        let a = clusterPropCI(rates, { seed: 8, count: 3000 })
        assert.deepStrictEqual(clusterPropCI(rates, { seed: 8, count: 3000 }), a)
        let b = clusterPropCI(rates, { seed: 9, count: 3000 })
        assert.ok(a.boot.lo !== b.boot.lo || a.boot.hi !== b.boot.hi)
        assert.deepStrictEqual(clusterPropCI(rates, { count: 3000 }), clusterPropCI(rates, { seed: 1, count: 3000 }))
        //預設重抽次數 20000(連續之比例下, 次數不同則分位不同)
        assert.deepStrictEqual(clusterPropCI(rates), clusterPropCI(rates, { count: 20000 }))
        assert.notDeepStrictEqual(clusterPropCI(rates).boot, clusterPropCI(rates, { count: 2000 }).boot)
        assert.deepStrictEqual(rates, copy)
        assert.ok(Array.isArray(a.rates) && a.rates !== rates)
    })

    it(`輸入之檢查: 拋錯帶索引且不含傳入之值(K9); 嚴格鍵; 不可讀之陣列`, function() {
        let SECRET = 'SECRET-815'
        let thrower = () => {
            throw new Error(SECRET)
        }
        let bad = [
            [() => clusterPropCI([0.1, 1.2]), 'invalid data[1]: must be a proportion within [0, 1], an object { hit, n } or a missing value'],
            [() => clusterPropCI([0.1, -0.1]), 'invalid data[1]: must be a proportion within [0, 1], an object { hit, n } or a missing value'],
            [() => clusterPropCI([{ hit: 3, n: 2 }]), 'invalid data[0].hit: must be an integer from 0 to data[0].n'],
            [() => clusterPropCI([0.1, { hit: 1.5, n: 2 }]), 'invalid data[1].hit: must be an integer from 0 to data[1].n'],
            [() => clusterPropCI([{ hit: 0, n: 0 }]), 'invalid data[0].n: must be a positive integer'],
            [() => clusterPropCI([{ hit: 1 }]), 'invalid data[0].n: must be a positive integer'],
            [() => clusterPropCI('x'), 'invalid data: must be an array'],
            [() => clusterPropCI([0.1], { level: 1 }), 'invalid opt.level: must be a number between 0 and 1 (exclusive)'],
            [() => clusterPropCI([0.1], { level: 0 }), 'invalid opt.level: must be a number between 0 and 1 (exclusive)'],
            [() => clusterPropCI([0.1], { count: 0 }), 'invalid opt.count: must be an integer from 1 to 10000000'],
            [() => clusterPropCI([0.1], { seed: 1.5 }), 'invalid opt.seed: must be an integer from 0 to 4294967295'],
            [() => clusterPropCI([0.1], { rng: 'x' }), 'invalid opt.rng: must be a function'],
            [() => clusterPropCI([0.1], { seed: 1, rng: () => 0.5 }), 'invalid opt.rng: must be omitted when opt.seed is given'],
            [() => clusterPropCI([0.1, 0.2], { rng: () => 1 }), 'invalid opt.rng: must be a function that returns numbers within [0, 1)'],
            [() => clusterPropCI([0.1, 0.2], { rng: thrower }), 'invalid opt.rng: must be a function that returns numbers within [0, 1)'],
            [() => clusterPropCI([0.1], 5), 'invalid opt: must be a readable object'],
        ]
        for (let [f, msg] of bad) {
            assert.throws(f, { message: msg })
        }
        for (let f of [() => clusterPropCI([0.1], { level: SECRET }), () => clusterPropCI([{ hit: SECRET, n: 2 }]), () => clusterPropCI([0.1], { count: SECRET })]) {
            let msg = null
            try {
                f()
            }
            catch (err) {
                msg = err.message
            }
            assert.ok(typeof msg === 'string' && msg.startsWith('invalid ') && !msg.includes(SECRET), '訊息須為固定詞彙且不含傳入之值')
        }
        let rv = () => {
            let { proxy, revoke } = Proxy.revocable([1, 2, 3], {})
            revoke()
            return proxy
        }
        assert.throws(() => clusterPropCI(rv()), { message: 'invalid data: must be a readable array' })
        //元素為已撤銷之 Proxy: 非一般物件、非有效數字 ⇒ 缺值之群(同 R6 之元素之處置), 不拋錯
        let rp = clusterPropCI([0.1, rv(), 0.2])
        assert.ok(rp.k === 2 && rp.nSkip === 1)
        //讀元素拋錯(存取器)
        let arr = [0.1, 0.2]
        Object.defineProperty(arr, 1, { get: thrower })
        assert.throws(() => clusterPropCI(arr), { message: 'invalid data[1]: must be a readable value' })
    })

    it(`自 WStatistic.mjs 具名匯出`, function() {
        assert.strictEqual(typeof ws.clusterPropCI, 'function')
    })

})
