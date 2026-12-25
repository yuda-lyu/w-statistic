import assert from 'assert'
import jstat from 'jstat'
import sampleRandom from '../src/sampleRandom.mjs'
import refRng from './tools/refRng.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R17(分布參數與抽樣範圍):
//  每個分布參數必給, 須為有效數字(有限數或十進位數字字串)且在定義域內; 失敗訊息固定 'invalid opt.<鍵>: must be <種類>', 不含傳入值
//  low、up: 有效數字, 或 low:-Infinity、up:Infinity; 抽不到(每樣本至多1,000,000次)時 'invalid opt.low, opt.up: no sample found within the range'
//  抽取順序與jStat直接抽樣相同(範圍內抽樣為依序抽取、超出即捨)
//註: jStat之亂數源於載入時擷取Math.random, 故固定種子須經 jstat.jStat.setRandom, 改寫Math.random無效


let J = jstat.jStat


//seeded, 以固定種子之亂數源執行fn, 結束後還原
let seeded = async (seed, fn) => {
    J.setRandom(refRng(seed))
    try {
        return await fn()
    }
    finally {
        J.setRandom(Math.random)
    }
}


//stubbed, 以指定之亂數函數執行fn, 結束後還原
let stubbed = async (rng, fn) => {
    J.setRandom(rng)
    try {
        return await fn()
    }
    finally {
        J.setRandom(Math.random)
    }
}


//DISTS, 依規格列之定義域表: 鍵 => [種類, 基準有效值]; 鍵序即jStat之sample引數順序
let DISTS = {
    beta: { alpha: ['pos', 2], beta: ['pos', 3] },
    centralF: { df1: ['pos', 5], df2: ['pos', 7] },
    cauchy: { local: ['num', 1], scale: ['pos', 2] },
    chisquare: { dof: ['pos', 4] },
    exponential: { rate: ['pos', 2] },
    gamma: { shape: ['pos', 2], scale: ['pos', 3] },
    invgamma: { shape: ['pos', 3], scale: ['pos', 2] },
    kumaraswamy: { alpha: ['pos', 2], beta: ['pos', 3] },
    lognormal: { mu: ['num', 0], sigma: ['nonneg', 1] },
    normal: { mu: ['num', 10], sigma: ['nonneg', 2] },
    studentt: { dof: ['pos', 5] },
    weibull: { scale: ['pos', 2], shape: ['pos', 3] },
    uniform: { a: ['num', 1], b: ['num', 5] },
    poisson: { l: ['pos', 4] },
    triangular: { a: ['num', 0], b: ['num', 10], c: ['num', 3] },
    arcsine: { a: ['num', 0], b: ['num', 2] },
}


//SAMPLE_ERR, 樣本非有限數時之固定訊息
let SAMPLE_ERR = 'invalid sample: must be a finite number'


//MIN_INF, 參數取界內最小值5e-324時, 樣本之真值大於雙精度上限而為Infinity者(鍵 => 使樣本為Infinity之均勻亂數)
let MIN_INF = {
    'centralF.df2': [0.3],
    'exponential.rate': [0.3],
    'invgamma.shape': [0.3],
    'studentt.dof': [0.3],
    'weibull.shape': [0.1], //亂數大於1/e時樣本為0
}


//direct, jStat直接抽樣; jStat無kumaraswamy之抽樣, 以反函數定義式(1-(1-u)^(1/beta))^(1/alpha)代之
let direct = (name, args) => {
    if (name === 'kumaraswamy') {
        let [a, b] = args
        return Math.pow(1 - Math.pow(1 - J._random_fn(), 1 / b), 1 / a)
    }
    return J[name].sample(...args)
}


let KIND_DESC = { num: 'a number', pos: 'a positive number', nonneg: 'a non-negative number' }


//BAD, 非有效數字之值(每種分布每鍵皆須拒)
let BAD = [
    ['未給', undefined],
    ['null', null],
    ['NaN', NaN],
    ['Infinity', Infinity],
    ['-Infinity', -Infinity],
    [`'Infinity'`, 'Infinity'],
    [`''`, ''],
    [`'abc'`, 'abc'],
    [`'0x10'`, '0x10'],
    [`'1e-400'`, '1e-400'],
    ['true', true],
    ['[]', []],
    ['{}', {}],
    ['new Number(1)', new Number(1)], //eslint-disable-line no-new-wrappers
    [`new String('1')`, new String('1')], //eslint-disable-line no-new-wrappers
    ['BigInt', BigInt(1)],
]


//base, 取得某分布之有效參數
let base = (name) => Object.fromEntries(Object.entries(DISTS[name]).map(([k, [, v]]) => [k, v]))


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


//reach, 通過參數檢查之正向證據: 回傳有限數
let reach = async (name, ps) => {
    let r = await sampleRandom(name, ps)
    assert.ok(Number.isFinite(r), `${name} ${r}`)
    return r
}


describe(`sampleRandom 之分布參數(R17)`, function() {

    for (let [name, keys] of Object.entries(DISTS)) {

        describe(name, function() {

            for (let [key, [kind]] of Object.entries(keys)) {

                let msg = `invalid opt.${key}: must be ${KIND_DESC[kind]}`

                it(`${key}: 未給、非有效數字(含包裝物件、BigInt、十六進位、下溢字串)皆拒 '${msg}'`, async function() {
                    for (let [label, v] of BAD) {
                        let ps = base(name)
                        if (label === '未給') {
                            delete ps[key]
                        }
                        else {
                            ps[key] = v
                        }
                        assert.strictEqual(await errOf(sampleRandom(name, ps)), msg, `${key}=${label}`)
                    }
                })

                it(`${key}: 讀取拋錯之 getter 同拒, 不外洩原訊息`, async function() {
                    let ps = base(name)
                    Object.defineProperty(ps, key, {
                        get() {
                            throw new Error('secret text')
                        },
                        enumerable: true,
                    })
                    assert.strictEqual(await errOf(sampleRandom(name, ps)), msg)
                })

                if (kind !== 'num') {

                    it(`${key}: 定義域之界外值拒`, async function() {
                        let outs = kind === 'pos' ? [0, -0, -5e-324, -1, '0', '-1'] : [-5e-324, -1, '-1']
                        for (let v of outs) {
                            let ps = { ...base(name), [key]: v }
                            assert.strictEqual(await errOf(sampleRandom(name, ps)), msg, `${key}=${v}`)
                        }
                    })

                    it(`${key}: 定義域之界內最小值通過參數檢查(到達抽樣: 得有限數, 或樣本為Infinity者得抽樣之固定訊息)`, async function() {
                        let ps = { ...base(name), [key]: kind === 'pos' ? 5e-324 : 0 }
                        let us = MIN_INF[`${name}.${key}`]
                        if (us === undefined) {
                            await reach(name, ps)
                            return
                        }
                        for (let u of us) {
                            await stubbed(() => u, async () => {
                                assert.strictEqual(await errOf(sampleRandom(name, ps)), SAMPLE_ERR)
                            })
                        }
                    })

                }

            }

            it(`基準參數: 回傳數字`, async function() {
                await reach(name, base(name))
            })

            it(`數字字串與同值之數字, 固定種子下逐位相同(含多樣本與範圍)`, async function() {
                let ps = base(name)
                let str = Object.fromEntries(Object.entries(ps).map(([k, v]) => [k, ` ${v} `]))
                let opts = [{ num: 5 }, { num: 1 }]
                for (let o of opts) {
                    let r0 = await seeded(11, () => sampleRandom(name, { ...ps, ...o }))
                    let r1 = await seeded(11, () => sampleRandom(name, { ...str, ...o }))
                    assert.deepStrictEqual(r1, r0)
                }
            })

            it(`固定種子下與jStat直接抽樣之序列逐位相同(抽取順序與引數順序)`, async function() {
                let ps = base(name)
                let args = Object.values(ps)
                let ref = await seeded(7, () => Array.from({ length: 6 }, () => direct(name, args)))
                let r = await seeded(7, () => sampleRandom(name, { ...ps, num: 6 }))
                assert.deepStrictEqual(r, ref)
            })

        })

    }

})


describe(`sampleRandom 之跨鍵關係(R17)`, function() {

    let AB = `invalid opt.b: must be greater than opt.a`
    let C = `invalid opt.c: must be a number from opt.a to opt.b`

    it(`uniform、arcsine: a<b, 否則拒(a=b、a>b); 相鄰浮點數之 a<b 可過`, async function() {
        for (let name of ['uniform', 'arcsine']) {
            for (let ps of [{ a: 1, b: 1 }, { a: 5, b: 1 }, { a: '2', b: '1' }]) {
                assert.strictEqual(await errOf(sampleRandom(name, ps)), AB, `${name} ${JSON.stringify(ps)}`)
            }
            let r = await sampleRandom(name, { a: 1, b: 1 + Number.EPSILON })
            assert.strictEqual(typeof r, 'number')
        }
    })

    it(`triangular: a<b 否則拒 b; c 超出 [a,b] 拒 c; c=a、c=b 可過`, async function() {
        assert.strictEqual(await errOf(sampleRandom('triangular', { a: 1, b: 1, c: 1 })), AB)
        assert.strictEqual(await errOf(sampleRandom('triangular', { a: 5, b: 1, c: 3 })), AB)
        for (let c of [-5e-324, 10 + 2 * 10 * Number.EPSILON, 9999, -1]) {
            assert.strictEqual(await errOf(sampleRandom('triangular', { a: 0, b: 10, c })), C, `c=${c}`)
        }
        assert.strictEqual(await errOf(sampleRandom('triangular', { a: 0, b: 1, c: 9 })), C)
        for (let c of [0, 10, '0', '10']) {
            let r = await sampleRandom('triangular', { a: 0, b: 10, c })
            assert.ok(r >= 0 && r <= 10, `c=${c} r=${r}`)
        }
    })

    it(`極大值之 num 參數通過參數檢查(±Number.MAX_VALUE)`, async function() {
        let r = await sampleRandom('normal', { mu: Number.MAX_VALUE, sigma: 0 })
        assert.strictEqual(r, Number.MAX_VALUE)
        let s = await sampleRandom('normal', { mu: -Number.MAX_VALUE, sigma: 0 })
        assert.strictEqual(s, -Number.MAX_VALUE)
    })

    it(`normal、lognormal 之 sigma=0 回定值`, async function() {
        assert.deepStrictEqual(await sampleRandom('normal', { mu: 100, sigma: 0, num: 4 }), [100, 100, 100, 100])
        assert.strictEqual(await sampleRandom('lognormal', { mu: 1, sigma: '0' }), Math.exp(1))
    })

})


describe(`sampleRandom 之名稱與無抽樣方法之分布`, function() {

    it(`pareto 等回 'invalid <name>.sample'; 非支援名稱回固定訊息(不含傳入值)`, async function() {
        for (let name of ['pareto', 'tukey', 'binomial', 'negbin', 'hypgeom']) {
            assert.strictEqual(await errOf(sampleRandom(name, {})), `invalid ${name}.sample`)
        }
        for (let name of ['abc', '', 'constructor', 'toString', '__proto__', undefined, 1]) {
            assert.strictEqual(await errOf(sampleRandom(name, {})), 'invalid name: must be a supported distribution name', String(name))
        }
    })

    it(`分布名稱之檢查先於參數檢查; 參數無效時 num、low 不讀`, async function() {
        let reads = []
        let opt = {}
        for (let k of ['mu', 'sigma', 'num', 'low', 'up']) {
            Object.defineProperty(opt, k, {
                get() {
                    reads.push(k)
                    return k === 'mu' ? NaN : 1
                },
                enumerable: true,
            })
        }
        assert.strictEqual(await errOf(sampleRandom('normal', opt)), 'invalid opt.mu: must be a number')
        assert.deepStrictEqual(reads, ['mu'])
    })

    it(`單次呼叫內每個鍵只讀一次`, async function() {
        let reads = {}
        let opt = {}
        for (let [k, v] of Object.entries({ a: 0, b: 10, c: 3, num: 3, low: 1, up: 9 })) {
            Object.defineProperty(opt, k, {
                get() {
                    reads[k] = (reads[k] || 0) + 1
                    return v
                },
                enumerable: true,
            })
        }
        await sampleRandom('triangular', opt)
        assert.deepStrictEqual(reads, { a: 1, b: 1, c: 1, num: 1, low: 1, up: 1 })
    })

})


describe(`sampleRandom 之抽樣範圍(R17)`, function() {

    let NONE = `invalid opt.low, opt.up: no sample found within the range`
    let LOW = `invalid opt.low: must be a number`
    let UP = `invalid opt.up: must be a number`
    let LE = `invalid opt.up: must be greater than opt.low`

    let normal = { mu: 0, sigma: 1 }

    //ref, 依序直接抽jStat, 超出範圍即捨, 取前n個(每個至多1,000,000次)
    let ref = (seed, name, args, n, low, up) => seeded(seed, () => {
        return Array.from({ length: n }, () => {
            for (let i = 0; i < 1000000; i++) {
                let v = J[name].sample(...args)
                if (!((low !== null && v < low) || (up !== null && v > up))) {
                    return v
                }
            }
            return NONE
        })
    })

    it(`low、up 非有效數字且非單側無界者拒(固定訊息)`, async function() {
        let bads = [NaN, '', 'abc', '0x32', '1e-400', true, [], {}, 'Infinity', '-Infinity', new Number(1), BigInt(1)] //eslint-disable-line no-new-wrappers
        for (let v of bads) {
            assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, low: v })), LOW, `low=${String(v)}`)
            assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, up: v })), UP, `up=${String(v)}`)
        }
        assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, low: Infinity })), LOW)
        assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, up: -Infinity })), UP)
        let thr = { ...normal }
        Object.defineProperty(thr, 'low', {
            get() {
                throw new Error('secret text')
            },
            enumerable: true,
        })
        assert.strictEqual(await errOf(sampleRandom('normal', thr)), LOW)
    })

    it(`low:-Infinity、up:Infinity、null、undefined 為無界, 與不給逐位相同`, async function() {
        let r0 = await seeded(3, () => sampleRandom('normal', { ...normal, num: 20 }))
        for (let o of [{ low: -Infinity }, { up: Infinity }, { low: -Infinity, up: Infinity }, { low: null, up: undefined }]) {
            let r = await seeded(3, () => sampleRandom('normal', { ...normal, num: 20, ...o }))
            assert.deepStrictEqual(r, r0, JSON.stringify(o))
        }
    })

    it(`low>=up 拒; 單側、雙邊範圍取前n個落在範圍內之樣本, 與直接抽樣逐位相同`, async function() {
        assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, low: 1, up: 1 })), LE)
        assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, low: 2, up: 1 })), LE)
        assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, low: '2', up: '1' })), LE)
        for (let [low, up] of [[0.5, null], [null, -0.5], [-0.3, 0.3]]) {
            let o = { ...(low === null ? {} : { low }), ...(up === null ? {} : { up }) }
            let r = await seeded(5, () => sampleRandom('normal', { ...normal, num: 30, ...o }))
            let e = await ref(5, 'normal', [0, 1], 30, low, up)
            assert.deepStrictEqual(r, e, JSON.stringify(o))
            assert.ok(r.every((v) => (low === null || v >= low) && (up === null || v <= up)))
        }
    })

    it(`low、up 恰等於樣本值時接受(含端點)`, async function() {
        await stubbed(() => 0.5, async () => {
            assert.strictEqual(await sampleRandom('uniform', { a: 0, b: 1, low: 0.5 }), 0.5)
            assert.strictEqual(await sampleRandom('uniform', { a: 0, b: 1, up: 0.5 }), 0.5)
            assert.strictEqual(await sampleRandom('uniform', { a: 0, b: 1, low: '0.5', up: 0.75 }), 0.5)
        })
    })

    it(`支撐端點與支撐之外: 支撐之內照抽, exponential 之 up:-1 失敗`, async function() {
        assert.strictEqual(typeof await sampleRandom('exponential', { rate: 2, low: 0 }), 'number')
        let r = await seeded(2, () => sampleRandom('triangular', { a: 0, b: 10, c: 3, low: 0, up: 10, num: 5 }))
        assert.strictEqual(r.length, 5)
        assert.strictEqual(await errOf(sampleRandom('exponential', { rate: 2, up: -1 })), NONE)
        assert.strictEqual(await errOf(sampleRandom('uniform', { a: 0, b: 1, low: 2 })), NONE)
    })

    it(`normal 之 low:3(稀而可行)、num:1000 之 low:2`, async function() {
        let r = await seeded(1, () => sampleRandom('normal', { ...normal, low: 3 }))
        assert.deepStrictEqual([r], await ref(1, 'normal', [0, 1], 1, 3, null))
        let s = await seeded(1, () => sampleRandom('normal', { ...normal, low: 2, num: 1000 }))
        assert.strictEqual(s.length, 1000)
        assert.ok(s.every((v) => v >= 2))
        assert.deepStrictEqual(s, await ref(1, 'normal', [0, 1], 1000, 2, null))
    })

    it(`normal 之 low:4.5(每次命中率約3.4e-6, 1,000,000次內抽不到之機率約3.3%): 固定種子下成功且等於直接抽樣之首個>=4.5者`, async function() {
        let r = await seeded(1, () => sampleRandom('normal', { ...normal, low: 4.5 }))
        assert.ok(r >= 4.5)
        assert.deepStrictEqual([r], await ref(1, 'normal', [0, 1], 1, 4.5, null))
    })

    it(`normal 之 low:50 不爆堆疊, 以固定訊息失敗`, async function() {
        assert.strictEqual(await errOf(sampleRandom('normal', { ...normal, low: 50 })), NONE)
    })

    it(`每個樣本恰至多抽1,000,000次: 第1,000,000次命中仍成功, 再多一次即失敗`, async function() {
        //uniform 之每個樣本恰取一個亂數
        let n = 0
        let at = (k) => () => {
            n++
            return n === k ? 0.75 : 0
        }
        await stubbed(at(1000000), async () => {
            assert.strictEqual(await sampleRandom('uniform', { a: 0, b: 1, low: 0.5 }), 0.75)
        })
        assert.strictEqual(n, 1000000)
        n = 0
        await stubbed(at(1000001), async () => {
            assert.strictEqual(await errOf(sampleRandom('uniform', { a: 0, b: 1, low: 0.5 })), NONE)
        })
        assert.strictEqual(n, 1000000)
    })

    it(`上限為每個樣本各自計, 非整批總計`, async function() {
        let n = 0
        await stubbed(() => {
            n++
            return n % 600000 === 0 ? 0.75 : 0
        }, async () => {
            assert.deepStrictEqual(await sampleRandom('uniform', { a: 0, b: 1, low: 0.5, num: 2 }), [0.75, 0.75])
        })
        assert.strictEqual(n, 1200000)
    })

})
