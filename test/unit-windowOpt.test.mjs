import assert from 'assert'
import rollingRank from '../src/rollingRank.mjs'
import rollingCorr from '../src/rollingCorr.mjs'
import rollingCorrMean from '../src/rollingCorrMean.mjs'
import rollingResid from '../src/rollingResid.mjs'
import arrMovingAverage from '../src/arrMovingAverage.mjs'


//規則帳本 R17(決定視窗／期數之鍵一律嚴格; 輸入參數之檢測機制 K3 之例外, 決定輸出之口徑):
//  ①給了而無效(非整數、小於下限、非數值、非數字字串、非安全整數、物件、陣列、包裝物件、讀取拋錯)即拋 'invalid opt.<鍵>: must be <種類>'(V19), 訊息不含傳入之值(K9)
//  ②undefined、null 為未給, 用預設; ③數字字串轉數值後使用(R-NUM-INPUT-01), 與數值輸入結果相同(K4); ④opt 給了而非一般物件即拋 'invalid opt: must be a readable object'
describe(`windowOpt 決定視窗與期數之鍵一律嚴格(R17)`, function() {

    let n = 240
    let x = Array.from({ length: n }, (_, i) => Math.sin(i * 1.3) + ((i * 7) % 11) / 10)
    let y = Array.from({ length: n }, (_, i) => Math.cos(i * 0.7) + ((i * 3) % 13) / 10)

    let intDesc = 'a non-negative integer'
    let posDesc = 'a positive integer'

    //keys, 全集: 每個函數每個決定視窗／期數之鍵; min 為下限, dflt 為預設值(未給時之等價輸入)
    let keys = [
        { nm: 'rollingRank window', key: 'window', min: 1, dflt: 180, desc: posDesc, call: (o) => rollingRank(x, o) },
        { nm: 'rollingCorr window', key: 'window', min: 2, dflt: 42, desc: 'an integer of at least 2', call: (o) => rollingCorr(x, y, o) },
        { nm: 'rollingCorrMean window', key: 'window', min: 2, dflt: 42, desc: 'an integer of at least 2', call: (o) => rollingCorrMean([x, y], y, o) },
        { nm: 'rollingResid window', key: 'window', min: 2, dflt: 180, desc: 'an integer of at least 2', call: (o) => rollingResid(y, x, o) },
        { nm: 'arrMovingAverage PMA selectCountHalf', key: 'selectCountHalf', min: 0, dflt: 2, desc: intDesc, call: (o) => arrMovingAverage(x, o) },
        { nm: 'arrMovingAverage SMA selectCountHalf', key: 'selectCountHalf', min: 1, dflt: 2, desc: posDesc, base: { mode: 'SMA' }, call: (o) => arrMovingAverage(x, o) },
        { nm: 'arrMovingAverage EMA selectCountHalf', key: 'selectCountHalf', min: 1, dflt: 2, desc: posDesc, base: { mode: 'EMA' }, call: (o) => arrMovingAverage(x, o) },
        { nm: 'arrMovingAverage PMA selectCount', key: 'selectCount', min: 1, dflt: null, desc: posDesc, call: (o) => arrMovingAverage(x, o) },
        { nm: 'arrMovingAverage SMA selectCount', key: 'selectCount', min: 1, dflt: null, desc: posDesc, base: { mode: 'SMA' }, call: (o) => arrMovingAverage(x, o) },
        { nm: 'arrMovingAverage EMA selectCount', key: 'selectCount', min: 1, dflt: null, desc: posDesc, base: { mode: 'EMA' }, call: (o) => arrMovingAverage(x, o) },
    ]
    let optOf = (c, v) => ({ ...(c.base || {}), [c.key]: v })

    //bads, 任何下限皆無效之值(0、1、2.5 之適用性依下限另列)
    let bads = [
        ['-1', -1], ['2.5', 2.5], [`'2.5'`, '2.5'], [`'abc'`, 'abc'], [`''`, ''], [`'  '`, '  '], [`'0x10'`, '0x10'], [`'1,000'`, '1,000'],
        ['NaN', NaN], ['Infinity', Infinity], ['-Infinity', -Infinity], [`'Infinity'`, 'Infinity'], ['1e300', 1e300], ['2**53', 2 ** 53], [`'9007199254740993'`, '9007199254740993'],
        ['true', true], ['false', false], ['[5]', [5]], ['{}', {}], ['包裝物件 Object(5)', Object(5)], ['function', () => 5], ['BigInt', 5n],
    ]

    for (let c of keys) {

        it(`${c.nm}: 給了而無效即拋固定訊息, 不退回預設`, function() {
            let msg = `invalid opt.${c.key}: must be ${c.desc}`
            let list = bads.slice()
            //小於下限之整數
            if (c.min >= 1) {
                list.push(['0', 0], [`'0'`, '0'])
            }
            if (c.min >= 2) {
                list.push(['1', 1], [`'1'`, '1'])
            }
            for (let [label, v] of list) {
                assert.throws(() => c.call(optOf(c, v)), (e) => e.message === msg, `${c.nm} ${label}`)
            }
        })

        it(`${c.nm}: 下限值有效; 數字字串與數值同結果; undefined、null 為未給(與不帶該鍵相同)`, function() {
            let low = c.min
            let a = c.call(optOf(c, low))
            assert.ok(Array.isArray(a) && a.length === n, `${c.nm} 下限 ${low}`)
            for (let k of [low, 7, 12]) {
                let r = c.call(optOf(c, k))
                assert.deepStrictEqual(c.call(optOf(c, String(k))), r, `${c.nm} '${k}'`)
                assert.deepStrictEqual(c.call(optOf(c, ` ${k} `)), r, `${c.nm} ' ${k} '`)
            }
            let none = c.call(c.base ? { ...c.base } : {})
            assert.deepStrictEqual(c.call(optOf(c, undefined)), none, `${c.nm} undefined`)
            assert.deepStrictEqual(c.call(optOf(c, null)), none, `${c.nm} null`)
            if (c.dflt !== null) {
                //預設值即 JSDoc 所載之值
                assert.deepStrictEqual(c.call(optOf(c, c.dflt)), none, `${c.nm} 預設 ${c.dflt}`)
                assert.notDeepStrictEqual(c.call(optOf(c, c.dflt + 1)), none, `${c.nm} 前提: 預設值之鄰值結果不同`)
            }
        })

        it(`${c.nm}: 鍵只讀一次, 檢測之值即使用之值(K4、V4)`, function() {
            let reads = 0
            let o = { ...(c.base || {}) }
            Object.defineProperty(o, c.key, {
                enumerable: true,
                get() {
                    reads++
                    return reads === 1 ? 7 : 12
                },
            })
            let a = c.call(o)
            assert.strictEqual(reads, 1, c.nm)
            assert.deepStrictEqual(a, c.call(optOf(c, 7)), c.nm)
        })

        it(`${c.nm}: 讀取拋錯之鍵即拒; 訊息不含傳入之值(K9)`, function() {
            let msg = `invalid opt.${c.key}: must be ${c.desc}`
            let o = { ...(c.base || {}) }
            Object.defineProperty(o, c.key, {
                enumerable: true,
                get() {
                    throw new Error('SECRET-GETTER')
                },
            })
            assert.throws(() => c.call(o), (e) => e.message === msg, c.nm)
            assert.throws(() => c.call(optOf(c, 'SECRET-873')), (e) => e.message === msg && !e.message.includes('SECRET'), c.nm)
        })

    }

    it(`opt 給了而非一般物件即拋 'invalid opt: must be a readable object'; undefined、null 與 {} 同`, function() {
        let calls = {
            rollingRank: (o) => rollingRank(x, o),
            rollingCorr: (o) => rollingCorr(x, y, o),
            rollingCorrMean: (o) => rollingCorrMean([x], y, o),
            rollingResid: (o) => rollingResid(y, x, o),
            arrMovingAverage: (o) => arrMovingAverage(x, o),
        }
        class K {}
        let rv = Proxy.revocable({}, {})
        rv.revoke()
        for (let [fn, f] of Object.entries(calls)) {
            for (let [label, v] of [['字串', 'x'], ['數字', 5], ['陣列', [1]], ['函數', () => 1], ['Map', new Map()], ['類別實例', new K()], ['已撤銷之 Proxy', rv.proxy]]) {
                assert.throws(() => f(v), (e) => e.message === 'invalid opt: must be a readable object', `${fn} ${label}`)
            }
            assert.deepStrictEqual(f(undefined), f({}), fn)
            assert.deepStrictEqual(f(null), f({}), fn)
        }
        //預設參數: 未帶 opt
        assert.deepStrictEqual(arrMovingAverage(x), arrMovingAverage(x, {}))
    })

    it(`arrMovingAverage: opt 之檢查先於資料之檢查(arr 非陣列或空陣列時無效之視窗仍拋錯; 有效 opt 時維持回 [])`, function() {
        for (let arr of [null, undefined, 'x', {}, []]) {
            assert.throws(() => arrMovingAverage(arr, { selectCountHalf: -1 }), (e) => e.message === 'invalid opt.selectCountHalf: must be a non-negative integer', String(arr))
            assert.deepStrictEqual(arrMovingAverage(arr, { selectCountHalf: 3 }), [], String(arr))
        }
    })

    it(`arrMovingAverage: mode 給了而非三者即拋(嚴格鍵); null 為 PMA(其下限 0); selectCount 有效時 selectCountHalf 仍檢查`, function() {
        let a = [1, 3, 2, 5, 4, 6]
        assert.throws(() => arrMovingAverage(a, { mode: 'pma', selectCountHalf: 0 }), (e) => e.message === `invalid opt.mode: must be one of 'PMA', 'SMA', 'EMA'`)
        assert.deepStrictEqual(arrMovingAverage(a, { mode: null, selectCountHalf: 0 }), a)
        assert.throws(() => arrMovingAverage(a, { selectCount: 3, selectCountHalf: -1 }), (e) => e.message === 'invalid opt.selectCountHalf: must be a non-negative integer')
        assert.throws(() => arrMovingAverage(a, { mode: 'SMA', selectCountHalf: 0 }), (e) => e.message === 'invalid opt.selectCountHalf: must be a positive integer')
    })

    //R17「下限值有效」: 下限值之已知輸出(手算), 使「下限之值被改用他值」之寫法轉紅
    it(`下限值之已知輸出: window 與期數即所給之值, 不改用他值; selectCount 蓋過 selectCountHalf`, function() {
        assert.deepStrictEqual(rollingCorr([0, 1], [0, 1], { window: 2 }), [NaN, 1])
        assert.deepStrictEqual(rollingCorrMean([[0, 1]], [0, 1], { window: 2 }), [NaN, 1])
        assert.deepStrictEqual(rollingResid([0, 1], [0, 1], { window: 2 }), [NaN, 0])
        assert.deepStrictEqual(rollingRank([1, 3, 2], { window: 1 }), [NaN, 1, 0])
        assert.deepStrictEqual(arrMovingAverage([1, 3, 2], { selectCountHalf: 0 }), [1, 3, 2])
        assert.deepStrictEqual(arrMovingAverage([1, 3, 2], { mode: 'SMA', selectCountHalf: 1 }), [1, 3, 2])
        assert.deepStrictEqual(arrMovingAverage([1, 3, 2], { mode: 'EMA', selectCountHalf: 1 }), [1, 3, 2])
        assert.deepStrictEqual(arrMovingAverage([1, 3], { selectCount: 1 }), [1, 3])
        assert.deepStrictEqual(arrMovingAverage([1, 3], { selectCount: '1', selectCountHalf: 5 }), [1, 3])
    })

    it(`rollingCorr、rollingCorrMean、rollingResid: 超過序列長度之視窗為有效值(全為 NaN), 不拋錯`, function() {
        let a = [1, 2, 3]
        assert.deepStrictEqual(rollingResid(a, a, { window: 4 }), [NaN, NaN, NaN])
        assert.deepStrictEqual(rollingResid(a, a, { window: Number.MAX_SAFE_INTEGER }), [NaN, NaN, NaN])
        assert.deepStrictEqual(rollingCorr(a, a, { window: 4 }), [NaN, NaN, NaN])
        assert.deepStrictEqual(rollingCorrMean([a], a, { window: '1000000000' }), [NaN, NaN, NaN])
        assert.deepStrictEqual(rollingCorr(a, a, { window: Number.MAX_SAFE_INTEGER }), [NaN, NaN, NaN])
        assert.deepStrictEqual(rollingRank(a, { window: Number.MAX_SAFE_INTEGER }), [NaN, NaN, NaN])
    })

})
