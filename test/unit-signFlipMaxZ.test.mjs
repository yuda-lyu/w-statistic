import assert from 'assert/strict'
import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import * as ws from '../src/WStatistic.mjs'
import signFlipMaxZ from '../src/signFlipMaxZ.mjs'
import { exactSignFlip } from './tools/exactBlock.mjs'
import refRng from './tools/refRng.mjs'


//spec: 規則帳本 rulebook_series.md R26、src/signFlipMaxZ.mjs 之 JSDoc
//  參考解為 test/tools/exactBlock.mjs(定點 BigInt、遞迴列舉全部塊之 2^K 組正負號; 不匯入 src)


//gaussOf, 標準常態亂數(Box–Muller)
let gaussOf = (rnd) => () => Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd())


//sameP, p 逐一全同(NaN 對 NaN)
let sameP = (a, b, tag) => {
    assert.deepEqual(a, b, tag)
}


//randSeries, M 條長 T 之序列
let randSeries = (M, T, f) => Array.from({ length: M }, () => Array.from({ length: T }, f))


//naiveFlip, 定義式: 以指定之正負號組(flips[f][k])求 max-T 之個數(單一起點、全部塊皆參與), 供隨機抽之接線核對
let naiveFlip = (series, len, flips) => {
    let W = series.map((x) => {
        let b = []
        for (let t = 0; t < x.length; t += len) {
            b.push(x.slice(t, t + len).reduce((u, v) => u + v, 0))
        }
        let q = Math.sqrt(b.reduce((u, v) => u + v * v, 0))
        return b.map((v) => v / q)
    })
    let z = W.map((w) => w.reduce((u, v) => u + v, 0))
    let c = z.map(() => 0)
    for (let sg of flips) {
        let m = Math.max(...W.map((w) => w.reduce((u, v, k) => u + v * sg[k], 0)))
        z.forEach((v, j) => {
            c[j] += m >= v - 1e-9 ? 1 : 0
        })
    }
    return c
}


describe(`unit-signFlipMaxZ 整塊翻號之族內單尾 p(R26)`, function() {

    it(`手算之例: 塊和、z = Σb ÷ √Σb²、窮舉 2^K、族內 p 與各自之 p`, function() {
        //a 之塊和(塊長 2) 3, 1, 2; z = 6 ÷ √14; 翻號後之和 >= 6 者只有全正 1 組 ⇒ pRaw = 1/8
        //b 之塊和 2, -1, 0 (z = 1 ÷ √5): 翻號後 2s1 − s2 >= 1 者 (s1 正): 2 組(s2 任意) × s3 任意 2 = 4 ⇒ pRaw = 1/2
        let a = [1, 2, 0, 1, 2, 0]
        let b = [1, 1, 0, -1, 3, -3]
        let r = signFlipMaxZ([a, b], 2)
        assert.ok(Math.abs(r.z[0] - 6 / Math.sqrt(14)) < 1e-15 && Math.abs(r.z[1] - 1 / Math.sqrt(5)) < 1e-15)
        assert.deepEqual(r.pRaw, [1 / 8, 1 / 2])
        //族內: 逐組列舉 max(3s1 + s2 + 2s3 之 z, 2s1 − s2 之 z)
        let cnt = [0, 0]
        for (let s1 of [1, -1]) {
            for (let s2 of [1, -1]) {
                for (let s3 of [1, -1]) {
                    let m = Math.max((3 * s1 + s2 + 2 * s3) / Math.sqrt(14), (2 * s1 - s2) / Math.sqrt(5))
                    cnt[0] += m >= 6 / Math.sqrt(14) - 1e-9 ? 1 : 0
                    cnt[1] += m >= 1 / Math.sqrt(5) - 1e-9 ? 1 : 0
                }
            }
        }
        assert.deepEqual(r.p, cnt.map((c) => c / 8))
        assert.deepEqual([r.nBlock, r.nFlip, r.exact, r.pMin], [3, 8, true, 1 / 8])
        assert.deepEqual(Object.keys(r), ['z', 'p', 'pRaw', 'nBlock', 'nFlip', 'exact', 'pMin'])
    })

    it(`與參考解逐值相符(4 種序列 × 條數 × 長度 × 塊長; 含頭尾不足之塊、和為 0 之塊、全零之序列)`, function() {
        let r = refRng(31)
        let gens = [() => r() - 0.45, () => Math.round(r() * 4 - 2), () => (r() < 0.7 ? 0 : r() - 0.4), () => (r() - 0.5) * 10 ** Math.floor(r() * 10)]
        let seen = { nan: 0, less: 0, part: 0 }
        for (let it = 0; it < 160; it++) {
            let T = 3 + Math.floor(r() * 40)
            let M = 1 + Math.floor(r() * 4)
            let len = Math.max(1, Math.ceil(T / (1 + Math.floor(r() * 7))))
            let s = randSeries(M, T, gens[it % 4])
            let g = signFlipMaxZ(s, len)
            let e = exactSignFlip(s, len, 0)
            let tag = `it=${it} T=${T} M=${M} len=${len}`
            sameP(g.p, e.p, tag)
            sameP(g.pRaw, e.pRaw, tag)
            g.z.forEach((v, j) => assert.ok(Number.isNaN(e.z[j]) ? Number.isNaN(v) : Math.abs(v - e.z[j]) < 1e-13, `${tag} z`))
            assert.ok(g.exact && g.nFlip === 2 ** g.nBlock && g.pMin === 1 / g.nFlip, tag)
            seen.nan += e.z.some((v) => Number.isNaN(v)) ? 1 : 0
            seen.less += g.nBlock < e.K ? 1 : 0
            seen.part += T % len !== 0 ? 1 : 0
        }
        assert.ok(seen.nan > 0 && seen.less > 0 && seen.part > 0, `前提: 三種情形皆出現 ${JSON.stringify(seen)}`)
    })

    it(`opt.step: 起點 0、step、2 × step…(小於 len)各算一次, p 與 pRaw 取最大, z 取 p 所在之起點`, function() {
        let r = refRng(7)
        let diff = 0
        for (let it = 0; it < 60; it++) {
            let T = 8 + Math.floor(r() * 24)
            let M = 1 + Math.floor(r() * 3)
            let len = 4 + Math.floor(r() * 4)
            let step = 1 + Math.floor(r() * (len - 1))
            let s = randSeries(M, T, () => r() - 0.4)
            let g = signFlipMaxZ(s, len, { step })
            let all = []
            for (let o = 0; o < len; o += step) {
                all.push(exactSignFlip(s, len, o))
            }
            let tag = `it=${it} T=${T} len=${len} step=${step}`
            for (let j = 0; j < M; j++) {
                let mp = Math.max(...all.map((q) => q.p[j]))
                assert.equal(g.p[j], mp, tag)
                assert.equal(g.pRaw[j], Math.max(...all.map((q) => q.pRaw[j])), tag)
                assert.ok(Math.abs(g.z[j] - all.find((q) => q.p[j] === mp).z[j]) < 1e-13, `${tag} z`)
            }
            let Kmin = Math.min(...all.map((q) => q.K))
            assert.deepEqual([g.nBlock, g.nFlip, g.pMin, g.exact], [Kmin, 2 ** Kmin, 1 / 2 ** Kmin, true], tag)
            diff += g.p.join() !== signFlipMaxZ(s, len).p.join() ? 1 : 0
        }
        assert.ok(diff > 20, `前提: 多數資料換起點後 p 不同(${diff})`)
        //起點 0 之非零塊為 2, 其餘起點併為 1: 塊數、次數、最小 p 取塊數最少者
        let few = signFlipMaxZ([[0, 0, 0, 1, 1, 0, 0, 0]], 4, { step: 1 })
        assert.deepEqual([few.p, few.nBlock, few.nFlip, few.pMin, few.exact], [[0.5], 1, 2, 0.5, true])
        //起點 0 之塊數 3 可窮舉而起點 2 之塊數 4 不可: exact 為 false
        let s3 = [[3, 1, 2, 2, 4, 1, 1, 3, 2, 2, 5, 1]]
        assert.equal(signFlipMaxZ(s3, 4, { count: 8 }).exact, true)
        assert.equal(signFlipMaxZ(s3, 4, { count: 8, step: 2 }).exact, false)
        assert.equal(signFlipMaxZ(s3, 4, { count: 16, step: 2 }).exact, true)
        //len 遠大於序列長度: 不小於序列長度之起點不重算(結果同 len 恰為序列長度者)
        assert.deepEqual(signFlipMaxZ(s3, 2 ** 40, { step: 1, count: 4 }), signFlipMaxZ(s3, 12, { step: 1, count: 4 }))
        //結論不隨塊界整組平移 step 之倍數而改變: 前補 step 個 0 與後補者(len 為 step 之倍數)之 p 相同
        let s = randSeries(2, 24, () => r() - 0.4)
        let pre = s.map((x) => [0, 0, ...x, 0, 0, 0, 0, 0, 0])
        let post = s.map((x) => [0, 0, 0, 0, ...x, 0, 0, 0, 0])
        sameP(signFlipMaxZ(pre, 8, { step: 2 }).p, signFlipMaxZ(post, 8, { step: 2 }).p, '平移 step')
    })

    it(`窮舉與隨機之分界: 2^K <= count 窮舉; 否則隨機抽 count 次, p = (1 + 個數) ÷ (1 + count)`, function() {
        let r = refRng(12)
        let s = randSeries(3, 24, () => r() - 0.4)
        let ex = signFlipMaxZ(s, 4, { count: 64 })
        assert.deepEqual([ex.nBlock, ex.exact, ex.nFlip, ex.pMin], [6, true, 64, 1 / 64])
        let rd = signFlipMaxZ(s, 4, { count: 63 })
        assert.deepEqual([rd.nBlock, rd.exact, rd.nFlip, rd.pMin], [6, false, 63, 1 / 64])
        //隨機者以同一亂數源之定義式逐值核對(每次翻號依塊之次序各取一數, 小於 0.5 為正)
        let src = pseudoRandom(5, true)
        let flips = Array.from({ length: 40 }, () => Array.from({ length: 6 }, () => (src() < 0.5 ? 1 : -1)))
        let c = naiveFlip(s, 4, flips)
        let q = signFlipMaxZ(s, 4, { count: 40, seed: 5 })
        sameP(q.p, c.map((v) => (1 + v) / 41), '隨機')
        //同種子得同結果; 不同種子不同; 預設種子為 1; opt.rng 取代
        assert.deepEqual(signFlipMaxZ(s, 4, { count: 40, seed: 5 }), q)
        assert.deepEqual(signFlipMaxZ(s, 4, { count: 40 }), signFlipMaxZ(s, 4, { count: 40, seed: 1 }))
        assert.notDeepEqual(signFlipMaxZ(s, 4, { count: 40, seed: 6 }).p, q.p)
        assert.deepEqual(signFlipMaxZ(s, 4, { count: 40, rng: pseudoRandom(5, true) }), q)
        //隨機次數多時接近窮舉
        let big = signFlipMaxZ(randSeries(2, 40, () => r() - 0.4), 2, { count: 1000 })
        assert.deepEqual([big.nBlock, big.exact, big.nFlip], [20, false, 1000])
        let nr = signFlipMaxZ(s, 2, { count: 4095, seed: 3 })
        let ne = signFlipMaxZ(s, 2, { count: 4096 })
        assert.ok(!nr.exact && ne.exact)
        nr.p.forEach((v, j) => assert.ok(Math.abs(v - ne.p[j]) < 0.04, `隨機 ${v} 窮舉 ${ne.p[j]}`))
        //極小之 p 亦不為 0
        let one = signFlipMaxZ([new Array(40).fill(1)], 1, { count: 50 })
        assert.deepEqual([one.p[0], one.pMin], [1 / 51, 1 / 51])
    })

    it(`族內校正: p >= pRaw; 單條序列兩者相等; 加入序列只會使 p 變大或不變; 同一塊之正負號用於全部序列(完全相同之序列不增加 p)`, function() {
        let r = refRng(77)
        for (let it = 0; it < 30; it++) {
            let s = randSeries(4, 21, () => r() - 0.4)
            let g = signFlipMaxZ(s, 4)
            g.p.forEach((v, j) => assert.ok(v >= g.pRaw[j]))
            let one = signFlipMaxZ([s[0]], 4)
            assert.equal(one.p[0], one.pRaw[0])
            assert.equal(one.pRaw[0], g.pRaw[0], '各自之 p 與他序列無關')
            assert.ok(g.p[0] >= signFlipMaxZ(s.slice(0, 2), 4).p[0] && signFlipMaxZ(s.slice(0, 2), 4).p[0] >= one.p[0])
            assert.equal(signFlipMaxZ([s[0], s[0], s[0]], 4).p[0], one.p[0], '相同之序列')
        }
    })

    it(`塊: 頭尾不足 len 之塊皆保留(分子為序列之總和); len 不小於長度者只有一塊, p 不小於 1/2`, function() {
        let x = [1, 2, 3, 4, 5]
        let r = signFlipMaxZ([x], 2)
        assert.ok(Math.abs(r.z[0] - 15 / Math.sqrt(9 + 49 + 25)) < 1e-15, '塊和 3, 7, 5')
        assert.equal(r.nBlock, 3)
        let r2 = signFlipMaxZ([x], 9)
        assert.deepEqual([r2.nBlock, r2.p[0], r2.pMin, r2.z[0]], [1, 0.5, 0.5, 1])
    })

    it(`全部序列之塊和皆為 0 之塊不計入 nBlock(pMin 為真正可得者); 塊和全為 0 之序列為 NaN 且不參與最大值`, function() {
        //8 塊中只有 3 塊有值
        let x = [1, 0, 0, 2, 0, 0, 0, 3]
        let r = signFlipMaxZ([x], 1, { count: 10 })
        assert.deepEqual([r.nBlock, r.nFlip, r.exact, r.pMin, r.p[0]], [3, 8, true, 1 / 8, 1 / 8])
        assert.equal(r.p[0], exactSignFlip([x], 1, 0).p[0], '與列舉全部 8 塊者相同')
        let z = new Array(8).fill(0)
        let canc = [1, -1, 2, -2, 0, 0, 3, -3]
        let g = signFlipMaxZ([z, x, canc], 2)
        assert.ok(Number.isNaN(g.z[0]) && Number.isNaN(g.p[0]) && Number.isNaN(g.pRaw[0]))
        assert.ok(Number.isNaN(g.z[2]) && Number.isNaN(g.p[2]) && Number.isNaN(g.pRaw[2]), '塊和全為 0')
        assert.deepEqual([g.p[1], g.pRaw[1]], [signFlipMaxZ([x], 2).p[0], signFlipMaxZ([x], 2).pRaw[0]])
        let all = signFlipMaxZ([z, z], 2, { step: 1 })
        assert.deepEqual([all.p, all.nBlock, all.nFlip, all.exact, all.pMin], [[NaN, NaN], 0, 1, true, 1])
    })

    it(`opt.step: 塊和全為 0 之起點不取其塊數與 pMin(各 p 恆不小於 pMin); 全部起點皆為 0 者照舊`, function() {
        //塊長 2、起點 0 之塊和皆為 0; 起點 1 之塊和為 1、0、-1
        assert.deepEqual(signFlipMaxZ([[1, -1, 1, -1]], 2, { step: 1 }), { z: [0], p: [0.75], pRaw: [0.75], nBlock: 2, nFlip: 4, exact: true, pMin: 0.25 })
        //起點 1 之塊和皆為 0(前後各補一個 0)
        assert.deepEqual(signFlipMaxZ([[0, 1, -1, 1, -1, 0]], 2, { step: 1 }), { z: [0], p: [0.75], pRaw: [0.75], nBlock: 2, nFlip: 4, exact: true, pMin: 0.25 })
        assert.deepEqual(signFlipMaxZ([[0, 0, 0, 0]], 2, { step: 1 }), { z: [NaN], p: [NaN], pRaw: [NaN], nBlock: 0, nFlip: 1, exact: true, pMin: 1 })
        let r = refRng(77)
        for (let i = 0; i < 400; i++) {
            let q = signFlipMaxZ([Array.from({ length: 6 }, () => Math.floor(r() * 3) - 1)], 2, { step: 1 })
            assert.ok(q.p.every((v) => Number.isNaN(v) || v >= q.pMin), JSON.stringify(q))
        }
    })

    it(`尺度不影響結果: 各序列乘以 1e300、1e-300、次正規數之量級; 塊和遠小於各值者不下溢`, function() {
        let r = refRng(4)
        let s = randSeries(2, 24, () => Math.round(r() * 20 - 8))
        let ref = signFlipMaxZ(s, 4)
        //×2^1020: 各值可表示而塊和溢位
        for (let c of [2 ** 1020, 2 ** 1010, 2 ** -1000, 2 ** -1074]) {
            assert.deepEqual(signFlipMaxZ(s.map((x) => x.map((v) => v * c)), 4), ref, `×${c}`)
            assert.deepEqual(signFlipMaxZ([s[0].map((v) => v * c), s[1]], 4), ref, `只有一條 ×${c}`)
        }
        let q = signFlipMaxZ([[1, -1, 1e-200, 1, -1, 1e-200]], 3)
        assert.ok(Math.abs(q.z[0] - Math.SQRT2) < 1e-15 && q.p[0] === 0.25, JSON.stringify(q))
    })

    it(`同值容差 1e-9: 數學上相等而捨入不同之翻號算同值(保守)`, function() {
        //塊和 0.1、0.2、0.3: 翻號後 0.3 + 0.2 + 0.1 為唯一最大; 塊和 0.1、0.2、-0.3 之總和 ≈ 0: 0.1 + 0.2 − 0.3 與 −0.1 − 0.2 + 0.3 皆算 >= 0
        let r = signFlipMaxZ([[0.1, 0.2, -0.3]], 1)
        assert.ok(Math.abs(r.z[0]) < 1e-15)
        assert.equal(r.p[0], 5 / 8, '等於 0 者 2 組、大於 0 者 3 組')
        assert.equal(signFlipMaxZ([[1, 2, -3]], 1).p[0], 5 / 8, '整數之同一例')
    })

    it(`全同之非 0 序列與幾乎為常數者不屬退化: z 趨近 ±√K, 正者 p 為可得之最小值, 負者為 1`, function() {
        let n = 84
        for (let [k, x] of [
            ['全同', new Array(n).fill(0.1)],
            ['只差捨入殘差', Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 0.3 - 0.2 : 0.1))],
            ['微小起伏', Array.from({ length: n }, (_, i) => 1 + 1e-6 * Math.sin(i * i))],
        ]) {
            let r = signFlipMaxZ([x], 7, { count: 5000 })
            assert.deepEqual([r.nBlock, r.exact, r.pMin], [12, true, 1 / 4096], k)
            assert.ok(Math.abs(r.z[0] - Math.sqrt(12)) < 1e-9, `${k} z ${r.z[0]}`)
            assert.deepEqual([r.p[0], r.pRaw[0]], [r.pMin, r.pMin], k)
            let m = signFlipMaxZ([x.map((v) => -v)], 7, { count: 5000 })
            assert.ok(Math.abs(m.z[0] + Math.sqrt(12)) < 1e-9, `${k} 負 z ${m.z[0]}`)
            assert.deepEqual([m.p[0], m.pRaw[0]], [1, 1], `${k} 負`)
        }
    })

    it(`數字字串與型別陣列; 不改寫輸入`, function() {
        let s = [[1, 2, 3, -1], [0, 1, -2, 5]]
        let ref = signFlipMaxZ(s, 2)
        assert.deepEqual(signFlipMaxZ(s.map((x) => x.map(String)), '2', { count: '100', seed: '3' }), signFlipMaxZ(s, 2, { count: 100, seed: 3 }))
        assert.deepEqual(signFlipMaxZ(s.map((x) => Float64Array.from(x)), 2), ref)
        assert.deepEqual(s, [[1, 2, 3, -1], [0, 1, -2, 5]])
    })

    it(`參數無效者拋固定訊息(帶索引, 不含傳入之值)`, function() {
        let s = [[1, 2, 3], [4, 5, 6]]
        let NE = 'invalid series: must be a non-empty array of numeric arrays with the same length'
        let cases = [
            [() => signFlipMaxZ(null, 1), 'invalid series: must be an array'],
            [() => signFlipMaxZ([], 1), NE],
            [() => signFlipMaxZ([1, 2, 3], 1), 'invalid series[0]: must be an array'],
            [() => signFlipMaxZ([[]], 1), 'invalid series[0]: must be a non-empty array'],
            [() => signFlipMaxZ([[1, 2, 3], [1, 2]], 1), 'invalid series[1]: must be an array with the same length as series[0]'],
            [() => signFlipMaxZ([[1, 2, 3], []], 1), 'invalid series[1]: must be a non-empty array'],
            [() => signFlipMaxZ(s), 'invalid len: must be a positive integer'],
            [() => signFlipMaxZ(s, 0), 'invalid len: must be a positive integer'],
            [() => signFlipMaxZ(s, 1.5), 'invalid len: must be a positive integer'],
            [() => signFlipMaxZ(s, 2, []), 'invalid opt: must be a readable object'],
            [() => signFlipMaxZ(s, 2, { count: 0 }), 'invalid opt.count: must be an integer from 1 to 10000000'],
            [() => signFlipMaxZ(s, 2, { count: 1e7 + 1 }), 'invalid opt.count: must be an integer from 1 to 10000000'],
            [() => signFlipMaxZ(s, 2, { seed: -1 }), 'invalid opt.seed: must be an integer from 0 to 4294967295'],
            [() => signFlipMaxZ(s, 2, { rng: 5 }), 'invalid opt.rng: must be a function'],
            [() => signFlipMaxZ(s, 2, { seed: 1, rng: Math.random }), 'invalid opt.rng: must be omitted when opt.seed is given'],
            [() => signFlipMaxZ(s, 1, { count: 2, rng: () => 1 }), 'invalid opt.rng: must be a function that returns numbers within [0, 1)'],
        ]
        for (let v of [0, 2, 3, -1, 0.5, 'abc', NaN]) {
            cases.push([() => signFlipMaxZ(s, 2, { step: v }), 'invalid opt.step: must be a positive integer less than len'])
        }
        cases.push([() => signFlipMaxZ(s, 1, { step: 1 }), 'invalid opt.step: must be a positive integer less than len'])
        for (let v of [null, undefined, NaN, Infinity, 'abc', '', true]) {
            cases.push([() => signFlipMaxZ([[1, 2, 3], [1, v, 3]], 1), 'invalid series[1][1]: must be a number'])
        }
        for (let [f, msg] of cases) {
            assert.throws(f, (e) => e instanceof Error && e.message === msg, msg)
        }
        assert.deepEqual(signFlipMaxZ(s, 2, { count: null, step: undefined, seed: null, rng: null }), signFlipMaxZ(s, 2))
        assert.equal(ws.signFlipMaxZ, signFlipMaxZ, '由 WStatistic 具名匯出')
    })

    it(`統計性質: 6 條獨立序列、無效果: 族內最小 p <= 5% 之比例不逾名目, 未校正者嚴重偏鬆(固定種子)`, function() {
        let r = refRng(2027)
        let g = gaussOf(r)
        let N = 600
        let c = { fam: 0, raw: 0, step: 0 }
        for (let i = 0; i < N; i++) {
            let s = randSeries(6, 56, g)
            let q = signFlipMaxZ(s, 8)
            c.fam += Math.min(...q.p) <= 0.05 ? 1 : 0
            c.raw += Math.min(...q.pRaw) <= 0.05 ? 1 : 0
            c.step += Math.min(...signFlipMaxZ(s, 8, { step: 4 }).p) <= 0.05 ? 1 : 0
        }
        //名目 5%, 600 組之標準誤約 0.9 個百分點; 上限取 8%(3 個標準誤以上)
        assert.ok(c.fam / N < 0.08 && c.step <= c.fam, JSON.stringify(c))
        assert.ok(c.raw / N > 0.15, `前提: 未校正者偏鬆 ${JSON.stringify(c)}`)
    })

})
