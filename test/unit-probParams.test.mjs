import assert from 'assert'
import arrQuartile from '../src/arrQuartile.mjs'
import arrNormInv from '../src/arrNormInv.mjs'
import arrLogNormInv from '../src/arrLogNormInv.mjs'
import arrGammaInv from '../src/arrGammaInv.mjs'
import arrGammaFit from '../src/arrGammaFit.mjs'
import studentTInv from '../src/studentTInv.mjs'
import arrAverageWithNormCI from '../src/arrAverageWithNormCI.mjs'
import arrAverageWithLogNormCI from '../src/arrAverageWithLogNormCI.mjs'
import histGen from '../src/histGen.mjs'
import bin from '../src/bin.mjs'
import regLine from '../src/regLine.mjs'
import regPoly from '../src/regPoly.mjs'
import regPower from '../src/regPower.mjs'
import regMpLine from '../src/regMpLine.mjs'
import familyMaxZ from '../src/familyMaxZ.mjs'
import segmentKnots from '../src/segmentKnots.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import jt from '../src/jStat.mjs'
import { normalCdf, gammaP } from './tools/independentCdf.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R17(機率類參數): 以isenum(v, { use: 'ratio' })判定、Number取值; 無效時之通道與訊息沿用現行
//反函數於0與1回數學上之極限值; 中間值沿用jStat
//回代驗證之累積分布函數取自 test/tools/independentCdf.mjs(級數與連分數, 與jStat無關);
//容差取機率之絕對誤差1e-12: 實測最大誤差常態2e-16、gamma 8e-14; jStat反函數於極小機率(p<=1e-12)之相對誤差大, 故不以相對誤差斷言


let arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
let garr = [12, 36, 9, 13, 6, 17, 7, 12, 31, 57, 44, 32, 16, 11, 10, 38, 31, 28, 26, 7]


//errOf, 取得失敗訊息; 未失敗回null
let errOf = async (f) => {
    try {
        await f()
        return null
    }
    catch (e) {
        return errText(e)
    }
}


//BADS, 非有效機率值(十六進位、下溢、包裝物件、BigInt、超出0~1等)
let BADS = [
    NaN, Infinity, -Infinity, 'Infinity', '', 'abc', '0x0', '0x1', '1e-400', true, false, [], [0.5], {},
    new Number(0.5), new String('0.5'), BigInt(0), BigInt(1), -5e-324, 1 + Number.EPSILON, -0.1, 1.1, '1.5', '-1', //eslint-disable-line no-new-wrappers
]


//CALLS, [呼叫, 無效時之訊息(null代表回null), 未給時是否採預設]
let CALLS = {
    arrQuartile: [(p) => arrQuartile(arr, p), null, false],
    arrNormInv: [(p) => arrNormInv(arr, p), 'invalid ratio: must be a number from 0 to 1', false],
    arrLogNormInv: [(p) => arrLogNormInv(arr, p), 'invalid ratio: must be a number from 0 to 1', false],
    arrGammaInv: [(p) => arrGammaInv(garr, p), 'invalid ratio: must be a number from 0 to 1', false],
    studentTInv: [(p) => studentTInv(35, p), 'invalid p: must be a number from 0 to 1', true],
    arrAverageWithNormCI: [(p) => arrAverageWithNormCI(arr, p), 'invalid p: must be a number from 0 to 1', false],
    arrAverageWithLogNormCI: [(p) => arrAverageWithLogNormCI(arr, p), 'invalid p: must be a number from 0 to 1', false],
}


describe(`機率類參數之檢測(R17)`, function() {

    for (let [name, [call, msg, hasDef]] of Object.entries(CALLS)) {

        it(`${name}: 非有效機率值一律${msg === null ? '回null' : `拒 '${msg}'`}`, async function() {
            let list = hasDef ? BADS : [...BADS, undefined, null]
            for (let v of list) {
                if (msg === null) {
                    assert.strictEqual(call(v), null, `p=${String(v)}`)
                }
                else {
                    assert.strictEqual(await errOf(() => call(v)), msg, `p=${String(v)}`)
                }
            }
        })

        it(`${name}: 數字字串與同值數字結果逐位相同(含前後空白、指數寫法)`, async function() {
            for (let [s, n] of [['0.5', 0.5], [' 0.25 ', 0.25], ['5e-1', 0.5], ['0', 0], ['1', 1]]) {
                assert.deepStrictEqual(await call(s), await call(n), `'${s}'`)
            }
        })

    }

    it(`studentTInv 之 p 未給(undefined、null)用預設0.95`, async function() {
        let d = await studentTInv(35, 0.95)
        assert.strictEqual(await studentTInv(35), d)
        assert.strictEqual(await studentTInv(35, null), d)
    })

})


describe(`反函數於0與1之極限值`, function() {

    it(`arrNormInv: 0為-Infinity、1為Infinity(含字串與-0)`, async function() {
        for (let [p, e] of [[0, -Infinity], [-0, -Infinity], ['0', -Infinity], [1, Infinity], ['1', Infinity]]) {
            assert.strictEqual((await arrNormInv([1, 2, 3, 4, 5, 6, 7], p)).inv, e, `p=${String(p)}`)
        }
    })

    it(`arrLogNormInv: 0為0、1為Infinity`, async function() {
        for (let [p, e] of [[0, 0], [-0, 0], ['0', 0], [1, Infinity], ['1', Infinity]]) {
            assert.strictEqual((await arrLogNormInv(arr, p)).inv, e, `p=${String(p)}`)
        }
    })

    it(`arrGammaInv: 0為0、1為Infinity; 其餘欄位同擬合結果`, async function() {
        let fit = await arrGammaFit(garr)
        for (let [p, e] of [[0, 0], [-0, 0], ['0', 0], [1, Infinity], ['1', Infinity]]) {
            let r = await arrGammaInv(garr, p)
            assert.strictEqual(r.inv, e, `p=${String(p)}`)
            let { inv, ...rest } = r
            assert.deepStrictEqual(rest, fit)
        }
    })

    it(`studentTInv: 0為-Infinity、1為Infinity`, async function() {
        for (let n of [2, 35, 1000]) {
            assert.strictEqual(await studentTInv(n, 0), -Infinity)
            assert.strictEqual(await studentTInv(n, 1), Infinity)
        }
    })

    it(`arrAverageWithNormCI: p=1之雙尾區間為(-Infinity, Infinity)`, async function() {
        assert.deepStrictEqual(await arrAverageWithNormCI(arr, 1), [-Infinity, Infinity])
        assert.deepStrictEqual(await arrAverageWithLogNormCI(arr, 1), [0, Infinity])
    })

})


//grid, 反函數之取樣機率(含最小次正規數、1e-300、1e-16、0.5、1-2**-53)
let grid = () => {
    let g = [0, 5e-324, 1e-300, 1e-16, 1]
    for (let k = 1; k <= 53; k++) {
        g.push(2 ** -k, 1 - 2 ** -k)
    }
    for (let i = 1; i < 100; i++) {
        g.push(i / 100)
    }
    return [...new Set(g)].sort((a, b) => a - b)
}


describe(`反函數之不變量`, function() {

    let mean = arr.reduce((s, v) => s + v, 0) / arr.length
    let std = Math.sqrt(arr.reduce((s, v) => s + (v - mean) ** 2, 0) / (arr.length - 1))
    let lg = arr.map((v) => Math.log(v))
    let lmean = lg.reduce((s, v) => s + v, 0) / lg.length
    let lstd = Math.sqrt(lg.reduce((s, v) => s + (v - lmean) ** 2, 0) / (lg.length - 1))

    it(`獨立累積分布函數之自我檢查(已知值)`, function() {
        assert.ok(Math.abs(normalCdf(0, 0, 1) - 0.5) < 1e-15)
        assert.ok(Math.abs(normalCdf(1.959963984540054, 0, 1) - 0.975) < 1e-12)
        assert.ok(Math.abs(gammaP(1, 1) - (1 - Math.exp(-1))) < 1e-12)
        assert.ok(Math.abs(gammaP(3, 10) - (1 - Math.exp(-10) * 61)) < 1e-12)
    })

    it(`arrNormInv: 單調不減、以獨立累積分布函數回代得回ratio`, async function() {
        let prev = -Infinity
        for (let p of grid()) {
            let x = (await arrNormInv(arr, p)).inv
            assert.ok(x >= prev, `p=${p} x=${x} prev=${prev}`)
            prev = x
            if (p > 0 && p < 1) {
                assert.ok(Math.abs(normalCdf(x, mean, std) - p) <= 1e-12, `p=${p}`)
            }
        }
    })

    it(`arrNormInv: 對平均值對稱(p=2**-k與1-p)`, async function() {
        for (let k = 1; k <= 53; k++) {
            let p = 2 ** -k
            let a = (await arrNormInv(arr, p)).inv
            let b = (await arrNormInv(arr, 1 - p)).inv
            assert.ok(Math.abs((a + b) / 2 - mean) <= 1e-12 * std, `k=${k}`)
        }
    })

    it(`arrLogNormInv: 單調不減、回代得回ratio`, async function() {
        let prev = 0
        for (let p of grid()) {
            let x = (await arrLogNormInv(arr, p)).inv
            assert.ok(x >= prev, `p=${p}`)
            prev = x
            if (p > 0 && p < 1) {
                assert.ok(Math.abs(normalCdf(Math.log(x), lmean, lstd) - p) <= 1e-12, `p=${p}`)
            }
        }
    })

    it(`arrGammaInv: 單調不減、回代得回ratio`, async function() {
        let fit = await arrGammaFit(garr)
        let prev = 0
        for (let p of grid()) {
            let x = (await arrGammaInv(garr, p)).inv
            assert.ok(x >= prev, `p=${p} x=${x} prev=${prev}`)
            prev = x
            if (p > 0 && p < 1) {
                assert.ok(Math.abs(gammaP(fit.shape, x / fit.scale) - p) <= 1e-12, `p=${p}`)
            }
        }
    })

    it(`中間值直接取jStat之反函數值(接線)`, async function() {
        let fit = await arrGammaFit(garr)
        for (let p of [0.001, 0.25, 0.5, 0.75, 0.999]) {
            assert.strictEqual((await arrNormInv(arr, p)).inv, jt.normal.inv(p, mean, std))
            assert.strictEqual((await arrGammaInv(garr, p)).inv, jt.gamma.inv(p, fit.shape, fit.scale))
            assert.strictEqual(await studentTInv(35, p), jt.studentt.inv(p, 34))
        }
    })

})


describe(`arrQuartile 之分位界`, function() {

    it(`ratio 0回最小值、1回最大值; 超出0~1回null`, function() {
        assert.strictEqual(arrQuartile(arr, 0), 6)
        assert.strictEqual(arrQuartile(arr, '0'), 6)
        assert.strictEqual(arrQuartile(arr, 1), 49)
        assert.strictEqual(arrQuartile(arr, 1.0000001), null)
        assert.strictEqual(arrQuartile(arr, -0.0000001), null)
    })

})


describe(`arrGammaFit 之 shape0、scale0(寬鬆鍵)`, function() {

    let bads = [-1, 0, -0, NaN, Infinity, -Infinity, '', 'abc', '0x10', '1e-400', true, [], {}, null, undefined]

    it(`無效一律視為未給(結果與不給逐位相同); 數字字串同數值`, async function() {
        let ref = await arrGammaFit(garr)
        for (let v of bads) {
            assert.deepStrictEqual(await arrGammaFit(garr, { shape0: v }), ref, `shape0=${String(v)}`)
            assert.deepStrictEqual(await arrGammaFit(garr, { scale0: v }), ref, `scale0=${String(v)}`)
        }
        assert.deepStrictEqual(await arrGammaFit(garr, { shape0: '3', scale0: '5' }), await arrGammaFit(garr, { shape0: 3, scale0: 5 }))
    })

    it(`有效值確實用作另一個最佳化起點(起點給為更佳解時改採該起點之收斂值, 逐鍵)`, async function() {
        let ref = await arrGammaFit(garr)
        for (let v of [2, 3]) {
            let r = await arrGammaFit(garr, { shape0: v })
            assert.notStrictEqual(r.shape, ref.shape, `shape0=${v}`)
            assert.ok(Math.abs(r.shape / ref.shape - 1) < 1e-4, `shape0=${v}: ${r.shape}`)
        }
    })

})


describe(`迴歸函數之資料陣列(無有效點一律 no effective data)`, function() {

    let CALLS = {
        regLine: (a, o) => regLine(a, o),
        regPoly: (a, o) => regPoly(a, 2, o),
        regPower: (a, o) => regPower(a, o),
    }

    for (let [name, call] of Object.entries(CALLS)) {

        it(`${name}: [null]、[null, null]、[undefined]、[{}] 為 'no effective data'; [] 與非陣列為 'arr is not an effective array'; useSync 同訊息`, async function() {
            for (let useSync of [false, true]) {
                for (let a of [[null], [null, null], [undefined], [''], [{}], [[]], [[1]], ['ab']]) {
                    assert.strictEqual(await errOf(() => call(a, { useSync })), 'no effective data', `${JSON.stringify(a)} useSync=${useSync}`)
                }
                for (let a of [[], null, undefined, {}, 'ab', 5]) {
                    assert.strictEqual(await errOf(() => call(a, { useSync })), 'arr is not an effective array', `${String(a)} useSync=${useSync}`)
                }
            }
        })

    }

})


//warns, 以opt.debug與funLog收集警告, 回傳[結果, 警告之[fn, key]清單]
let warns = async (call) => {
    let list = []
    let r = await call({ debug: true, funLog: (msg, m) => list.push([m.fn, m.key]) })
    return [r, list]
}


describe(`收斂至讀取器後之寬鬆鍵: 行為不變, opt.debug 時多出無效鍵之警告`, function() {

    let pts = [[1, 2], [2, 3.5], [3, 3.9], [4, 6]]

    it(`regLine、regPoly、regPower: interpX、calcR2、useSync`, async function() {
        let CALLS = [
            ['regLine', (o) => regLine(pts, o)],
            ['regPoly', (o) => regPoly(pts, 2, o)],
            ['regPower', (o) => regPower(pts, o)],
        ]
        for (let [name, call] of CALLS) {
            let bad = { interpX: 'abc', calcR2: 'true', useSync: 1 }
            let ref = await call({})
            let [r, list] = await warns((d) => call({ ...bad, ...d }))
            assert.deepStrictEqual(r.ms, ref.ms)
            assert.strictEqual(r.r2, undefined)
            assert.strictEqual(r.interpY, undefined)
            assert.deepStrictEqual(list, [
                [`w-statistic ${name}`, 'interpX'],
                [`w-statistic ${name}`, 'calcR2'],
                [`w-statistic ${name}`, 'useSync'],
            ])
        }
    })

    it(`regMpLine: useSync`, async function() {
        let x = [[1, 2], [2, 1], [3, 5], [4, 3]]
        let y = [[3], [4], [9], [8]]
        let ref = await regMpLine(x, y)
        let [r, list] = await warns((d) => regMpLine(x, y, { useSync: 'x', ...d }))
        assert.deepStrictEqual(r.ms, ref.ms)
        assert.deepStrictEqual(list, [['w-statistic regMpLine', 'useSync']])
    })

    it(`bin: min、max`, async function() {
        let ref = bin(arr, 3)
        let [r, list] = await warns((d) => bin(arr, 3, { min: 'x', max: {}, ...d }))
        assert.deepStrictEqual(r, ref)
        assert.deepStrictEqual(list, [['w-statistic bin', 'min'], ['w-statistic bin', 'max']])
    })

    it(`histGen: dx、min、max(dx 無效時讀 min、max)`, async function() {
        let f = (params) => params.curveX.map(() => 0)
        let ref = await histGen(arr, f)
        let [r, list] = await warns((d) => histGen(arr, f, { dx: -1, min: 'x', max: true, ...d }))
        assert.deepStrictEqual(r.counts, ref.counts)
        assert.deepStrictEqual([r.min, r.max, r.barWidth], [ref.min, ref.max, ref.barWidth])
        assert.deepStrictEqual(list, [['w-statistic histGen', 'dx'], ['w-statistic histGen', 'min'], ['w-statistic histGen', 'max']])
    })

    it(`arrGammaFit: shape0、scale0、min、max`, async function() {
        let ref = await arrGammaFit(garr)
        let [r, list] = await warns((d) => arrGammaFit(garr, { shape0: -1, scale0: 'x', min: 'x', max: [], ...d }))
        assert.deepStrictEqual(r, ref)
        assert.deepStrictEqual(list, [
            ['w-statistic arrGammaFit', 'shape0'],
            ['w-statistic arrGammaFit', 'scale0'],
            ['w-statistic arrGammaFit', 'min'],
            ['w-statistic arrGammaFit', 'max'],
        ])
    })

    it(`arrGammaInv: min、max 只由本函數警告一次(下傳者已解析)`, async function() {
        let ref = await arrGammaInv(garr, 0.5)
        let [r, list] = await warns((d) => arrGammaInv(garr, 0.5, { min: 'x', max: 'y', ...d }))
        assert.deepStrictEqual(r, ref)
        assert.deepStrictEqual(list, [['w-statistic arrGammaInv', 'min'], ['w-statistic arrGammaInv', 'max']])
    })

})


//收斂鍵之警告全文: 固定詞彙(函數名、鍵名、種類描述、所採之預設), 不含傳入值
describe(`收斂鍵之警告全文`, function() {

    let pts = [[1, 2], [2, 3.5], [3, 3.9], [4, 6]]
    let f = (params) => params.curveX.map(() => 0)

    //msgs, 以opt.debug與funLog收集警告全文
    let msgs = async (call) => {
        getOptReader.resetWarned()
        let list = []
        await call({ debug: true, funLog: (msg) => list.push(msg) })
        return list
    }

    let line = (fn, key, desc, def) => `[w-statistic ${fn}] invalid opt.${key}: must be ${desc}, using default ${def}`

    let CASES = [
        ['arrGammaFit', (d) => arrGammaFit(garr, { shape0: -1, scale0: 0, min: 'x', max: [], ...d }), [
            ['shape0', 'a positive number', 'null'], ['scale0', 'a positive number', 'null'], ['min', 'a number', 'null'], ['max', 'a number', 'null'],
        ]],
        ['arrGammaInv', (d) => arrGammaInv(garr, 0.5, { min: 'x', max: 'y', ...d }), [['min', 'a number', 'null'], ['max', 'a number', 'null']]],
        ['bin', (d) => bin(arr, 3, { min: 'x', max: {}, ...d }), [['min', 'a number', 'null'], ['max', 'a number', 'null']]],
        ['histGen', (d) => histGen(arr, f, { dx: -1, min: 'x', max: true, ...d }), [
            ['dx', 'a positive number', 'null'], ['min', 'a number', 'null'], ['max', 'a number', 'null'],
        ]],
        ['regMpLine', (d) => regMpLine([[1, 2], [2, 1], [3, 5], [4, 3]], [[3], [4], [9], [8]], { useSync: 'x', ...d }), [['useSync', 'a boolean', 'false']]],
        ...['regLine', 'regPoly', 'regPower'].map((name) => {
            let call = { regLine: (o) => regLine(pts, o), regPoly: (o) => regPoly(pts, 2, o), regPower: (o) => regPower(pts, o) }[name]
            return [name, (d) => call({ interpX: 'abc', calcR2: 'true', useSync: 1, ...d }), [
                ['interpX', 'a number', 'null'], ['calcR2', 'a boolean', 'false'], ['useSync', 'a boolean', 'false'],
            ]]
        }),
    ]

    for (let [name, call, keys] of CASES) {
        it(`${name}: ${keys.map((k) => k[0]).join('、')}`, async function() {
            assert.deepStrictEqual(await msgs(call), keys.map(([key, desc, def]) => line(name, key, desc, def)))
        })
    }

    it(`arrGammaFit: 起點為 0、-0.5 者無效, 兩鍵皆警告`, async function() {
        for (let v of [0, -0.5]) {
            assert.deepStrictEqual(
                await msgs((d) => arrGammaFit(garr, { shape0: v, scale0: v, ...d })),
                ['shape0', 'scale0'].map((key) => line('arrGammaFit', key, 'a positive number', 'null')),
                String(v),
            )
        }
    })

    it(`arrGammaFit: 大於0之起點(含小於1者)為有效值, 不警告`, async function() {
        assert.deepStrictEqual(await msgs((d) => arrGammaFit(garr, { shape0: 0.5, scale0: 1e-3, ...d })), [])
    })

})


describe(`機率類參數無效優先於 mode 無效與無有效資料(沿用現行次序)`, function() {

    it(`arrAverageWithNormCI、arrAverageWithLogNormCI、arrNormInv、arrLogNormInv`, async function() {
        for (let v of [1.1, -0.1, 'abc']) {
            let pMsg = 'invalid p: must be a number from 0 to 1'
            let rMsg = 'invalid ratio: must be a number from 0 to 1'
            assert.strictEqual(await errOf(() => arrAverageWithNormCI(arr, v, 'x')), pMsg, `p=${v}`)
            assert.strictEqual(await errOf(() => arrAverageWithLogNormCI(arr, v, 'x')), pMsg, `p=${v}`)
            assert.strictEqual(await errOf(() => arrAverageWithLogNormCI([-1, 0], v)), pMsg, `p=${v}`)
            assert.strictEqual(await errOf(() => arrNormInv(['x'], v)), rMsg, `ratio=${v}`)
            assert.strictEqual(await errOf(() => arrLogNormInv([-1, 0], v)), rMsg, `ratio=${v}`)
        }
    })

})


describe(`收斂至 rd.strictNum 之鍵: 預設值與開區間`, function() {

    //cell, 對照分布之v與20個位移(同familyMaxZ之範例)
    let nul = [-0.2, -0.1, 0, 0.1, 0.2, -0.15, 0.05, 0.15, -0.05, 0.12, -0.12, 0.08, -0.08, 0.02, -0.02, 0.18, -0.18, 0.04, -0.04, 0.01]
    let cell = { v: 0.9, nul, shifts: nul.map((_, k) => k + 1) }

    it(`familyMaxZ: level 預設0.95; 須大於0且小於1`, function() {
        let def = familyMaxZ([cell])
        assert.deepStrictEqual(def, familyMaxZ([cell], { level: 0.95 }))
        assert.notDeepStrictEqual(def.thr, familyMaxZ([cell], { level: 0.5 }).thr)
        for (let level of [0, -0.5, 1, 1.5]) {
            assert.throws(() => familyMaxZ([cell], { level }), { message: 'invalid opt.level: must be a number between 0 and 1 (exclusive)' }, `level=${level}`)
        }
    })

    it(`segmentKnots: lambda 預設0(只受minLen限制, 取殘差平方和最小之切法)`, function() {
        //y之量級小, 使lambda為1即併為單段
        let y = [0, 0.1, 0.2, 0.3, 0.2, 0.1, 0, 0.1, 0.2, 0.3]
        let def = segmentKnots(y, 2)
        assert.deepStrictEqual(def, segmentKnots(y, 2, { lambda: 0 }))
        assert.deepStrictEqual(def.knots, [0, 3, 6, 9])
        assert.strictEqual(def.sse, 0)
        assert.deepStrictEqual(segmentKnots(y, 2, { lambda: 1 }).knots, [0, 9])
    })

})
