import assert from 'assert'
import vm from 'vm'
import * as w from '../src/WStatistic.mjs'


//帶自訂標籤或來自其他執行環境之值: 以值之種類判定, 不以內部標籤(規則帳本R1、R6之輸入與回呼)
describe('unit-foreignValues', function() {

    //tag, 給物件加上自訂標籤
    let tag = (v) => {
        Object.defineProperty(v, Symbol.toStringTag, { value: 'Custom' })
        return v
    }

    //regs, 三個迴歸函數各以固定引數呼叫(regPoly須給次數)
    let regs = {
        regLine: (d) => w.regLine(d),
        regPoly: (d) => w.regPoly(d, 2),
        regPower: (d) => w.regPower(d),
    }

    it('列為帶自訂標籤之真陣列者照常計入: regLine、regPoly、regPower同一般陣列', async function() {
        let pts = [[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.8], [5, 10.1]]
        for (let [name, reg] of Object.entries(regs)) {
            let mkArr = (f) => pts.map((v, i) => i % 2 ? f([...v]) : [...v])
            assert.deepStrictEqual(await reg(mkArr(tag)), await reg(mkArr((v) => v)), name)
        }
    })

    it('列為已撤銷之Proxy者同其他非陣列之列: 略過', async function() {
        let rv = Proxy.revocable([9, 9], {})
        rv.revoke()
        let pts = [[1, 2.1], [2, 3.9], [3, 6.2], [4, 7.8]]
        for (let [name, reg] of Object.entries(regs)) {
            assert.deepStrictEqual(await reg([...pts, rv.proxy]), await reg([...pts, 'x']), name)
        }
    })

    it('histGen: fun回傳帶自訂標籤之Promise者, 解出之值即曲線, 拒絕即由histGen之Promise拒絕', async function() {
        let r = await w.histGen([1, 2, 3], () => tag(Promise.resolve([7])))
        assert.deepStrictEqual(r.curveY, [7])
        let e = new Error('from-fun')
        await assert.rejects(w.histGen([1, 2, 3], () => tag(Promise.reject(e))), (err) => err === e)
        r = await w.histGen([1, 2, 3], () => ({ then: (ok) => ok([8]) })) //有then之一般物件亦等候
        assert.deepStrictEqual(r.curveY, [8])
    })

    it('histGen: fun以其他執行環境之Error拋出或拒絕者原樣reject', async function() {
        let e = vm.runInNewContext('new TypeError("other-realm")')
        assert.ok(!(e instanceof Error))
        await assert.rejects(w.histGen([1, 2, 3], () => {
            throw e
        }), (err) => err === e)
        await assert.rejects(w.histGen([1, 2, 3], () => Promise.reject(e)), (err) => err === e)
    })

    it('histGen: fun拋出或拒絕者是否為真正之Error, 不以有無message與name判定: 類別實例轉為Error(訊息為其文字), Error之子類別與DOMException原樣', async function() {
        class Boom {
            constructor() {
                this.name = 'Boom'
                this.message = 'boom'
            }
        }
        class MyError extends Error {}
        //不以 class 而以原型鏈承接 Error 之寫法: 為 instanceof Error 而無內部槽
        let OldError = function() {
            this.message = 'boom'
        }
        OldError.prototype = Object.create(Error.prototype)
        let via = [
            (v) => w.histGen([1, 2, 3], () => {
                throw v
            }),
            (v) => w.histGen([1, 2, 3], () => Promise.reject(v)),
        ]
        let others = {
            類別實例: new Boom(),
            其他執行環境之類別實例: vm.runInNewContext('class B { constructor() { this.name = "B"; this.message = "boom" } } new B()'),
            標籤為Error之物件: Object.defineProperty({ name: 'E', message: 'boom' }, Symbol.toStringTag, { value: 'Error' }),
        }
        let errors = {
            Error之子類別: new MyError('boom'),
            以原型鏈承接Error者: new OldError(),
            DOMException: new DOMException('boom', 'AbortError'),
            帶標籤之Error: tag(new Error('boom')),
            其他執行環境之帶標籤之Error: tag(vm.runInNewContext('new RangeError("boom")')),
        }
        for (let run of via) {
            for (let [name, v] of Object.entries(others)) {
                await assert.rejects(run(v), (err) => err instanceof Error && err !== v && err.message === 'boom', name)
            }
            for (let [name, v] of Object.entries(errors)) {
                await assert.rejects(run(v), (err) => err === v, name)
            }
        }
    })

    it('各項相消而統計量理應為0者, 與對照之0算同值: shiftAuc與shiftAucIncrement之p相同', function() {
        let series = [
            { score: [1, 2, 3, 4], label: [0, 1, 0, 0] },
            { score: [1, 4, 3, 2], label: [0, 0, 1, 0] },
        ].map((s) => ({ ...s, lo: 0, hi: 4, covariates: [[0.5, 0.5, 0.5, 0.5]] }))
        let a = w.shiftAucIncrement(series, [1, 2, 3], { layers: 1, regress: false, minClass: 1 })
        let b = w.shiftAuc(series, [1, 2, 3])
        assert.ok(Math.abs(b.v) < 1e-15 && b.nul.every((v) => Math.abs(v) < 1e-15), JSON.stringify(b))
        assert.deepStrictEqual([b.pHigh, b.pLow], [1, 1])
        assert.deepStrictEqual([a.pHigh, a.pLow], [1, 1])
    })

    it('shiftAuc: 同一序列之兩層相消者亦同(實際值與對照值誰帶捨入殘差皆然)', function() {
        for (let [score, label, k] of [
            [[3, 1, 4, 2, 3, 3, 1, 3], [1, 0, 0, 0, 1, 0, 1, 1], 7],
            [[3, 4, 4, 4, 4, 4, 4, 3], [1, 0, 1, 0, 1, 1, 0, 0], 2],
            [[1, 3, 4, 1, 2, 4, 1, 4], [0, 1, 0, 0, 1, 0, 0, 0], 4],
        ]) {
            let r = w.shiftAuc([{ score, label, strata: [0, 0, 0, 0, 1, 1, 1, 1], lo: 0, hi: 8 }], [k])
            assert.ok(r.v !== r.nul[0] && Math.abs(r.v) < 1e-15 && Math.abs(r.nul[0]) < 1e-15, JSON.stringify(r))
            assert.deepStrictEqual([r.pHigh, r.pLow], [1, 1])
        }
    })

    it('shiftAucIncrement: 各序列之增量相消者亦同', function() {
        for (let [rows, k] of [
            [[['22433412', '00000010'], ['34123223', '01001111'], ['34311441', '10000000']], 5],
            [[['22132442', '11011001'], ['34313122', '00010101'], ['43212432', '11100000']], 7],
        ]) {
            let series = rows.map(([score, label]) => ({ score: [...score].map(Number), label: [...label].map(Number), lo: 0, hi: 8, covariates: [[0, 0, 0, 0, 1, 1, 1, 1]] }))
            let r = w.shiftAucIncrement(series, [k], { layers: 2, regress: false, minClass: 1 })
            assert.ok(r.v !== r.nul[0] && Math.abs(r.v) < 1e-15 && Math.abs(r.nul[0]) < 1e-15, JSON.stringify(r))
            assert.deepStrictEqual([r.pHigh, r.pLow], [1, 1])
        }
    })

    it('shiftMeanDiff 不套用各項之容差: 兩平均之差沒有最小間距, 微小之真差異照分高低', function() {
        let select = [1, 0, 0, 0]
        let r = w.shiftMeanDiff([{ value: [1 + 1e-15, 1, 1, 1], select, lo: 0, hi: 4 }, { value: [1, 1, 1, 1], select, lo: 0, hi: 4 }], [1, 2, 3])
        assert.ok(r.v > 0 && r.v < 1e-14, JSON.stringify(r))
        assert.deepStrictEqual([r.pHigh, r.pLow], [0.25, 1])
    })

})
