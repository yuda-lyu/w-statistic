import assert from 'assert'
import regMpLine from '../src/regMpLine.mjs'
import assertApprox from './tools/assertApprox.mjs'
import errText from './tools/errText.mjs'


describe(`regMpLine`, function() {

    let k
    let kpArrX = {}
    let kpArrY = {}
    let kpOut = {}

    k = 0
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0],
        [2],
        [4],
        [6],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515],
            [-1.4210854715202004e-14],
            [3.552713678800501e-15]
        ],
        m1: 2.0000000000000515,
        m2: -1.4210854715202004e-14,
        b: 3.552713678800501e-15,
        tolerances: [1.5 / 43.75, 1.5 / 43.75]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}`, async function() {
        let k = 0
        let r = await regMpLine(kpArrX[k], kpArrY[k])
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 1
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0, 0],
        [2, 4],
        [4, 6],
        [6, 8],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515, 3.552713678800501e-14],
            [-1.4210854715202004e-14, 1.9999999999999716],
            [3.552713678800501e-15, 0]
        ],
        m11: 2.0000000000000515,
        m21: 3.552713678800501e-14,
        m12: -1.4210854715202004e-14,
        m22: 1.9999999999999716,
        b1: 3.552713678800501e-15,
        b2: 0,
        tolerances: [1.5 / 43.75, 1.5 / 43.75]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}`, async function() {
        let k = 1
        let r = await regMpLine(kpArrX[k], kpArrY[k])
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 2
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0, 0, 0],
        [2, 4, 3],
        [4, 6, 5],
        [6, 8, 7],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515, 3.552713678800501e-14, 1.0000000000000426],
            [-1.4210854715202004e-14, 1.9999999999999716, 0.9999999999999591],
            [3.552713678800501e-15, 0, 7.105427357601002e-15]
        ],
        m11: 2.0000000000000515,
        m21: 3.552713678800501e-14,
        m31: 1.0000000000000426,
        m12: -1.4210854715202004e-14,
        m22: 1.9999999999999716,
        m32: 0.9999999999999591,
        b1: 3.552713678800501e-15,
        b2: 0,
        b3: 7.105427357601002e-15,
        tolerances: [1.5 / 43.75, 1.5 / 43.75]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}`, async function() {
        let k = 2
        let r = await regMpLine(kpArrX[k], kpArrY[k])
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 3
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0],
        [2],
        [4],
        [6],
    ]
    kpOut[k] = {
        coes: [[1.9999999999999716], [1.4210854715202004e-14]],
        m1: 1.9999999999999716,
        m2: 1.4210854715202004e-14,
        b: 0,
        tolerances: [6 / 406, 6 / 406]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}, { useRegIntercept: false }`, async function() {
        let k = 3
        let r = await regMpLine(kpArrX[k], kpArrY[k], { useRegIntercept: false })
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 4
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0],
        [2],
        [4],
        [6],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515],
            [-1.4210854715202004e-14],
            [3.552713678800501e-15]
        ],
        m1: 2.0000000000000515,
        m2: -1.4210854715202004e-14,
        b: 3.552713678800501e-15,
        tolerances: [1.5 / 43.75, 1.5 / 43.75],
        interpX: [0, 0],
        interpY: [3.552713678800501e-15]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}, { interpX: [0, 0] }`, async function() {
        let k = 4
        let r = await regMpLine(kpArrX[k], kpArrY[k], { interpX: [0, 0] })
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 5
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0],
        [2],
        [4],
        [6],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515],
            [-1.4210854715202004e-14],
            [3.552713678800501e-15]
        ],
        m1: 2.0000000000000515,
        m2: -1.4210854715202004e-14,
        b: 3.552713678800501e-15,
        tolerances: [1.5 / 43.75, 1.5 / 43.75],
        interpX: [100, 0],
        interpY: [200.00000000000514]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}, { interpX: [100, 0] }`, async function() {
        let k = 5
        let r = await regMpLine(kpArrX[k], kpArrY[k], { interpX: [100, 0] })
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 6
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0],
        [2],
        [4],
        [6],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515],
            [-1.4210854715202004e-14],
            [3.552713678800501e-15]
        ],
        m1: 2.0000000000000515,
        m2: -1.4210854715202004e-14,
        b: 3.552713678800501e-15,
        tolerances: [1.5 / 43.75, 1.5 / 43.75],
        interpX: [0, 100],
        interpY: [-1.4175327578413999e-12]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}, { interpX: [0, 100] }`, async function() {
        let k = 6
        let r = await regMpLine(kpArrX[k], kpArrY[k], { interpX: [0, 100] })
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    k = 7
    kpArrX[k] = [
        [0, 0],
        [1, 2],
        [2, 3],
        [3, 4],
    ]
    kpArrY[k] = [
        [0],
        [2],
        [4],
        [6],
    ]
    kpOut[k] = {
        coes: [
            [2.0000000000000515],
            [-1.4210854715202004e-14],
            [3.552713678800501e-15]
        ],
        m1: 2.0000000000000515,
        m2: -1.4210854715202004e-14,
        b: 3.552713678800501e-15,
        tolerances: [1.5 / 43.75, 1.5 / 43.75]
    }
    it(`should return ${JSON.stringify(kpOut[k])} when input ${JSON.stringify(kpArrX[k])}, ${JSON.stringify(kpArrY[k])}, { useSync: true }`, async function() {
        let k = 7
        let r = await regMpLine(kpArrX[k], kpArrY[k], { useSync: true })
        let rr = kpOut[k]
        assertApprox(r, rr)
    })

    //interpX: 任一元素無效或個數與自變數個數不同者視為未給(與 regLine、regPoly、regPower 一致)
    let X2 = [[0, 0], [1, 2], [2, 3], [3, 4]]
    let Y1 = [[0], [2], [4], [6]]
    let Y2 = [[0, 0], [2, 4], [4, 6], [6, 8]]

    it(`matY 有多欄且 useRegIntercept 為 false: 各欄之係數等於該欄單獨擬合, 截距皆為 0, interpY 為擬合式代入`, async function() {
        let matX = [[1, 2], [2, 3], [3, 5], [4, 4]]
        let matY = [[5, 1], [8, 1], [13, 1], [12, 4]]
        let r = await regMpLine(matX, matY, { useRegIntercept: false, interpX: [2, 1] })
        assert.deepStrictEqual(Object.keys(r), ['coes', 'm11', 'm21', 'm12', 'm22', 'b1', 'b2', 'tolerances', 'interpX', 'interpY'])
        assert.deepStrictEqual([r.b1, r.b2, r.coes.length], [0, 0, 2])
        for (let c of [0, 1]) {
            let q = await regMpLine(matX, matY.map((v) => [v[c]]), { useRegIntercept: false })
            for (let k of [1, 2]) {
                assert.ok(Math.abs(r[`m${c + 1}${k}`] - q[`m${k}`]) < 1e-9, `m${c + 1}${k}`)
            }
            assert.ok(Math.abs(r.interpY[c] - (2 * q.m1 + q.m2)) < 1e-9)
        }
        assert.deepStrictEqual(regMpLine(matX, matY, { useRegIntercept: false, interpX: [2, 1], useSync: true }), r)
    })

    it(`interpX: 一點與多點、數字字串(轉為數值), 其值為擬合式代入`, async function() {
        for (let [Y, useRegInterceptAll] of [[Y1, [true, false]], [Y2, [true]]]) {
            for (let useRegIntercept of useRegInterceptAll) {
                let base = await regMpLine(X2, Y, { useRegIntercept })
                let at = (x) => Y[0].map((_, c) => base.coes[0][c] * x[0] + base.coes[1][c] * x[1] + (useRegIntercept ? base.coes[2][c] : 0))
                let one = await regMpLine(X2, Y, { useRegIntercept, interpX: [5, 7] })
                assert.deepStrictEqual(one, { ...base, interpX: [5, 7], interpY: one.interpY })
                assertApprox(one.interpY, at([5, 7]))
                let two = await regMpLine(X2, Y, { useRegIntercept, interpX: [[5, 7], [1, -2], [0, 0]] })
                assert.deepStrictEqual(two.interpX, [[5, 7], [1, -2], [0, 0]])
                assertApprox(two.interpY, [at([5, 7]), at([1, -2]), at([0, 0])])
                assert.deepStrictEqual(await regMpLine(X2, Y, { useRegIntercept, interpX: ['5', ' 7 '] }), one)
                assert.deepStrictEqual(regMpLine(X2, Y, { useRegIntercept, interpX: [['5', 7], [1, '-2'], [0, 0]], useSync: true }), two)
            }
        }
        //單一自變數: 一點 [x] 與多點 [[x], …]
        let r = await regMpLine([[1], [2], [3]], [[2], [4], [6]], { interpX: [10] })
        assertApprox(r.interpY, [20])
        let r2 = await regMpLine([[1], [2], [3]], [[2], [4], [6]], { interpX: [[10], [20]] })
        assertApprox(r2.interpY, [[20], [40]])
    })

    it(`interpX: 任一元素無效、個數不符、空者視為未給, 不回 interpX 與 interpY`, async function() {
        let base = await regMpLine(X2, Y1)
        let bads = [
            [NaN, 1], [1, null], [undefined, 1], [1, Infinity], [1, 'abc'], [1, ''], ['0x10', 1], [true, 1], [{}, 1], [1, [2]],
            [1], [1, 2, 3], [], [[]], [[1]], [[1, 2, 3]], [[1, 2], [3]], [[1, 2], [3, NaN]], [[1, 2], [3, 'x']], [[1, 2], 5], [1, [1, 2]], [[1, 2], null],
            5, 'abc', '12', true, {}, null, undefined, Object.assign(new Array(2), { 1: 1 }), new Float64Array([1, 2]), { length: 2, 0: 1, 1: 2 }
        ]
        for (let v of bads) {
            assert.deepStrictEqual(await regMpLine(X2, Y1, { interpX: v }), base, JSON.stringify(v) || String(v))
        }
        //讀取拋錯者同
        let p = Proxy.revocable([1, 2], {})
        p.revoke()
        let g = [1, 2]
        Object.defineProperty(g, 1, {
            get() {
                throw new Error('SECRET')
            },
            enumerable: true
        })
        for (let v of [p.proxy, g, [[1, 2], p.proxy], [[1, 2], g]]) {
            assert.deepStrictEqual(await regMpLine(X2, Y1, { interpX: v }), base, '讀取拋錯')
        }
    })

    it(`interpX: 回傳者為副本, 不改寫輸入; 無效且 opt.debug 為 true 時警告一次, 訊息不含傳入之值`, async function() {
        let v = [5, '7']
        let r = await regMpLine(X2, Y1, { interpX: v })
        assert.deepStrictEqual(r.interpX, [5, 7])
        assert.deepStrictEqual(v, [5, '7'])
        let ws = []
        await regMpLine(X2, Y1, { interpX: ['SECRET', 1], debug: true, funLog: (m) => ws.push(m) })
        assert.strictEqual(ws.length, 1)
        let text = typeof ws[0] === 'string' ? ws[0] : JSON.stringify(ws[0])
        assert.ok(text.includes('interpX') && !text.includes('SECRET'), text)
        await regMpLine(X2, Y1, { interpX: [5, 7], debug: true, funLog: (m) => ws.push(m) })
        assert.strictEqual(ws.length, 1, '有效者不警告')
    })

    it(`should catch when input ''`, async function() {
        let r
        await regMpLine('')
            .catch((err) => {
                r = errText(err)
            })
        let rr = 'matX is not an effective array'
        assertApprox(r, rr)
    })

    it(`should catch when input []`, async function() {
        let r
        await regMpLine([])
            .catch((err) => {
                r = errText(err)
            })
        let rr = 'matX is not an effective array'
        assertApprox(r, rr)
    })

    it(`should catch when input {}`, async function() {
        let r
        await regMpLine({})
            .catch((err) => {
                r = errText(err)
            })
        let rr = 'matX is not an effective array'
        assertApprox(r, rr)
    })

    it(`should catch when input null`, async function() {
        let r
        await regMpLine(null)
            .catch((err) => {
                r = errText(err)
            })
        let rr = 'matX is not an effective array'
        assertApprox(r, rr)
    })

    it(`should catch when input undefined`, async function() {
        let r
        await regMpLine(undefined)
            .catch((err) => {
                r = errText(err)
            })
        let rr = 'matX is not an effective array'
        assertApprox(r, rr)
    })

})
