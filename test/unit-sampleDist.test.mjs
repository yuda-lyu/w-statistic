import assert from 'assert'
import jstat from 'jstat'
import sampleRandom from '../src/sampleRandom.mjs'
import jt from '../src/jStat.mjs'
import refRng from './tools/refRng.mjs'
import { gammaP, logGamma } from './tools/independentCdf.mjs'


//規則帳本 R17(分布參數與抽樣範圍)之抽樣結果:
//  poisson、kumaraswamy 之樣本依其分布(對自寫之機率質量函數、累積分布函數檢定)
//  任一次抽得 NaN、±Infinity 即失敗 'invalid sample: must be a finite number', 不重抽, 有無 low、up 皆同


let J = jstat.jStat


//seeded, 以固定種子執行fn, 結束後還原; jStat之poisson於l>=10直接用Math.random(不經setRandom), 故兩者皆替換
let seeded = async (seed, fn) => {
    let org = Math.random
    let rng = refRng(seed)
    J.setRandom(rng)
    Math.random = rng
    try {
        return await fn()
    }
    finally {
        Math.random = org
        J.setRandom(org)
    }
}


//errOf, 取得失敗訊息; 未失敗回null
let errOf = async (p) => {
    try {
        await p
        return null
    }
    catch (e) {
        return e.message
    }
}


describe(`sampleRandom 之 poisson(R17): 對自寫之機率質量函數`, function() {

    let N = 100000

    //pmf, exp(k·ln l - l - lnΓ(k+1))
    let pmf = (k, l) => Math.exp(k * Math.log(l) - l - logGamma(k + 1))

    //chi2, 依序併格使每格期望數至少50(末格併尾端), 回傳統計量與自由度
    let chi2 = (vs, l) => {
        let obs = new Map()
        for (let v of vs) {
            obs.set(v, (obs.get(v) || 0) + 1)
        }
        let sd = Math.sqrt(l)
        let lo = Math.max(0, Math.floor(l - 10 * sd - 10))
        let hi = Math.ceil(l + 10 * sd + 10)
        let cells = []
        let c = [0, 0]
        let used = 0
        for (let k = lo; k <= hi; k++) {
            c[0] += obs.get(k) || 0
            c[1] += N * pmf(k, l)
            used += obs.get(k) || 0
            if (c[1] >= 50 && N - cells.reduce((s, v) => s + v[1], 0) - c[1] >= 50) {
                cells.push(c)
                c = [0, 0]
            }
        }
        assert.strictEqual(used, vs.length, '範圍(平均±10倍標準差)外無樣本')
        cells.push([c[0], N - cells.reduce((s, v) => s + v[1], 0)])
        return { x: cells.reduce((s, [o, e]) => s + (o - e) ** 2 / e, 0), df: cells.length - 1 }
    }

    //l未轉交時jStat之抽樣為無窮迴圈, 故本案置於各抽樣案之前, 以替身先驗接線
    it(`l 原樣轉交 jStat.poisson.sample, 並由 jStat.poisson 呼叫(保有其 this)`, async function() {
        let org = J.poisson.sample
        let calls = []
        J.poisson.sample = function(...args) {
            calls.push([this === J.poisson, args])
            return 4
        }
        try {
            assert.strictEqual(await sampleRandom('poisson', { l: 2.5 }), 4)
        }
        finally {
            J.poisson.sample = org
        }
        assert.deepStrictEqual(calls, [[true, [2.5]]])
    })

    //l之各值: 9.99、10、10.01為jStat兩種抽樣法之分界(l<10用連乘法, 其餘用變換拒絕法)
    //門檻: 平均、變異各取5倍標準誤(常態近似之誤判率約5.7e-7; 變異之標準誤為√((l+2l²)/N)), 卡方取右尾機率1e-4(誤判率1e-4); 種子固定, 結果為定值
    for (let l of [1e-3, 2, 9.99, 10, 10.01, 29.9, 30, 31, 500, 1e6]) {
        it(`l=${l}: ${N}個樣本皆為非負整數; 平均與變異皆為l; 卡方檢定不拒`, async function() {
            let vs = await seeded(20261223, () => sampleRandom('poisson', { l, num: N }))
            assert.strictEqual(vs.length, N)
            assert.ok(vs.every((v) => Number.isInteger(v) && v >= 0))
            let m = vs.reduce((s, v) => s + v, 0) / N
            let s2 = vs.reduce((s, v) => s + (v - m) ** 2, 0) / (N - 1)
            assert.ok(Math.abs(m - l) < 5 * Math.sqrt(l / N), `平均 ${m}`)
            assert.ok(Math.abs(s2 - l) < 5 * Math.sqrt((l + 2 * l * l) / N), `變異 ${s2}`)
            let { x, df } = chi2(vs, l)
            assert.ok(df >= 1)
            assert.ok(1 - gammaP(df / 2, x / 2) > 1e-4, `卡方 ${x} 自由度 ${df}`)
        })
    }

    it(`鑑別力: 同一檢定對平均差2%之分布會拒`, async function() {
        let vs = await seeded(20261223, () => sampleRandom('poisson', { l: 30, num: N }))
        let { x, df } = chi2(vs, 30.6)
        assert.ok(1 - gammaP(df / 2, x / 2) < 1e-10)
    })

    it(`low、up 與單一樣本: 範圍內、回傳數字`, async function() {
        let vs = await seeded(5, () => sampleRandom('poisson', { l: 2, num: 200, low: 1, up: 3 }))
        assert.deepStrictEqual([...new Set(vs)].sort(), [1, 2, 3])
        assert.ok(Number.isInteger(await seeded(5, () => sampleRandom('poisson', { l: 2 }))))
    })

    it(`公開之 jStat.poisson.sample、jStat.kumaraswamy.sample 可單獨取出呼叫`, async function() {
        let { sample } = jt.poisson
        let r = await seeded(9, () => [sample(2), sample(50)])
        let e = await seeded(9, () => [J.poisson.sample(2), J.poisson.sample(50)])
        assert.deepStrictEqual(r, e)
        let k = jt.kumaraswamy.sample
        let u = refRng(9)()
        assert.strictEqual(await seeded(9, () => k(2, 3)), Math.pow(1 - Math.pow(1 - u, 1 / 3), 1 / 2))
    })

})


describe(`sampleRandom 之 kumaraswamy(R17): 對自寫之累積分布函數作 Kolmogorov–Smirnov 檢定`, function() {

    let N = 20000

    //cdf, 1-(1-x^a)^b
    let cdf = (x, a, b) => 1 - Math.pow(1 - Math.pow(x, a), b)

    //ks, 經驗分布與cdf之最大差
    let ks = (vs, f) => {
        let s = [...vs].sort((x, y) => x - y)
        return Math.max(...s.map((v, i) => Math.max((i + 1) / s.length - f(v), f(v) - i / s.length)))
    }

    //門檻: 右尾機率1e-4之漸近臨界值√(-ln(1e-4/2)/2)/√N(每案誤判率1e-4); 種子固定, 結果為定值
    let D = Math.sqrt(-Math.log(1e-4 / 2) / 2) / Math.sqrt(N)

    for (let [alpha, beta] of [[2, 3], [0.5, 0.5], [5, 1], [1, 5], [0.2, 4], [30, 0.3]]) {
        it(`alpha=${alpha}, beta=${beta}: ${N}個樣本皆於[0,1], 檢定不拒; 對 alpha、beta 對調或改變10%之分布則拒`, async function() {
            let vs = await seeded(31, () => sampleRandom('kumaraswamy', { alpha, beta, num: N }))
            assert.ok(vs.every((v) => v >= 0 && v <= 1))
            let d = ks(vs, (x) => cdf(x, alpha, beta))
            assert.ok(d < D, `D=${d} 門檻 ${D}`)
            assert.ok(ks(vs, (x) => cdf(x, alpha * 1.1, beta)) > D)
            assert.ok(ks(vs, (x) => cdf(x, alpha, beta * 1.1)) > D)
            if (alpha !== beta) {
                assert.ok(ks(vs, (x) => cdf(x, beta, alpha)) > D)
            }
        })
    }

    it(`亂數源為 jStat 之亂數源: jStat.setRandom 對其有效(同種子逐位相同, 且每個樣本恰取一個亂數)`, async function() {
        let n = 0
        J.setRandom(() => {
            n++
            return 0.25
        })
        try {
            let vs = await sampleRandom('kumaraswamy', { alpha: 2, beta: 3, num: 7 })
            assert.strictEqual(vs.length, 7)
            assert.ok(vs.every((v) => Math.abs(v - Math.sqrt(1 - Math.cbrt(0.75))) < 1e-15), String(vs))
            assert.strictEqual(n, 7)
        }
        finally {
            J.setRandom(Math.random)
        }
    })

})


describe(`sampleRandom 之非有限樣本(R17)`, function() {

    let MSG = 'invalid sample: must be a finite number'

    //withSampler, 以替身抽樣器(依序回傳vs, 用盡後續回0.5)執行fn, 回傳[失敗訊息或null, 抽取次數]
    let withSampler = async (vs, opt) => {
        let org = jt.normal.sample
        let n = 0
        jt.normal.sample = () => (n < vs.length ? vs[n++] : (n++, 0.5))
        try {
            return [await errOf(sampleRandom('normal', { mu: 0, sigma: 1, ...opt })), n]
        }
        finally {
            jt.normal.sample = org
        }
    }

    it(`beta(0.001, 0.001): 逐一與直接抽樣對照, 抽得NaN者失敗, 其餘回傳該值; 有無 low、up 皆同(NaN 約占四分之一)`, async function() {
        for (let o of [{}, { low: -1 }, { up: 2 }, { low: 0, up: 1 }]) {
            let bad = 0
            for (let sd = 1; sd <= 200; sd++) {
                let e = await seeded(sd, () => J.beta.sample(0.001, 0.001))
                let p = seeded(sd, () => sampleRandom('beta', { alpha: 0.001, beta: 0.001, ...o }))
                if (Number.isNaN(e)) {
                    bad++
                    await assert.rejects(p, (err) => err instanceof Error && err.message === MSG, `sd=${sd}`)
                }
                else {
                    assert.strictEqual(await p, e, `sd=${sd}`)
                }
            }
            assert.ok(bad > 25 && bad < 80, `NaN ${bad}/200`)
        }
    })

    it(`替身抽樣器: 第一個非有限值即失敗且不再抽(不重抽); 多樣本者整批失敗`, async function() {
        for (let v of [NaN, Infinity, -Infinity]) {
            for (let o of [{}, { low: -5 }, { up: 5 }, { low: -5, up: 5 }, { low: -Infinity, up: Infinity }]) {
                assert.deepStrictEqual(await withSampler([v], o), [MSG, 1], `${v} ${Object.keys(o)}`)
                assert.deepStrictEqual(await withSampler([1, 2, v, 3], { ...o, num: 4 }), [MSG, 3], `${v} ${Object.keys(o)} num=4`)
            }
        }
    })

    it(`超出範圍之有限樣本照舊重抽; 其後抽得NaN仍失敗`, async function() {
        assert.deepStrictEqual(await withSampler([9, -9, 0.25], { low: 0, up: 1 }), [null, 3])
        assert.deepStrictEqual(await withSampler([9, -9, NaN], { low: 0, up: 1 }), [MSG, 3])
    })

})
