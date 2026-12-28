import assert from 'assert/strict'
import regLine from '../src/regLine.mjs'
import regPoly from '../src/regPoly.mjs'
import regPower from '../src/regPower.mjs'
import regMpLine from '../src/regMpLine.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R4(統計類例外, 無效點整點略過): 迴歸之點(列)須為陣列 [x, y]; 非陣列之列(字串、包裝字串、物件、類陣列、型別陣列、函數等)不論能否以索引取得數字,
//一律整點不計入, 不使入口失敗; 全部之列皆無效時為 'no effective data'
//本檔每個述語之寫法: 「含非陣列之列之結果須與只含有效點者逐位相同」
describe(`unit-regRow 迴歸之列須為陣列(R4)`, function() {

    //PTS, 有效點(逐項互異, 皆大於 0, 含雜訊使擬合非退化)
    let PTS = [[1, 2.1], [2, 5.4], [3, 9.8], [4, 15.3], [5, 21.7], [6, 29.9]]

    //revoked, 已撤銷之 Proxy(讀取任何屬性皆拋錯)
    let revoked = (() => {
        let p = Proxy.revocable([3, 4], {})
        p.revoke()
        return p.proxy
    })()

    //NOT_ARR, 非陣列之列; 除末數項外, 以索引 0、1 皆取得到大於 0 之有效數字(列若被計入即改變結果)
    let NOT_ARR = [
        ['兩位數字之字串', '19'],
        ['較長之數字字串', '91234'],
        ['以逗號分隔之字串', '9,1'],
        ['包裝字串', Object('19')],
        ['以索引為鍵之物件', { 0: 9, 1: 1 }],
        ['類陣列', { 0: 9, 1: 1, length: 2 }],
        ['型別陣列', Float64Array.from([9, 1])],
        ['帶索引之函數', Object.assign(() => 1, { 0: 9, 1: 1 })],
        ['Map', new Map([[0, 9], [1, 1]])],
        ['數字', 91],
        ['布林', true],
        ['已撤銷之 Proxy', revoked],
    ]

    let FNS = {
        regLine: (a, o) => regLine(a, { calcR2: true, interpX: 2.5, ...o }),
        regLineNoIntercept: (a, o) => regLine(a, { useRegIntercept: false, ...o }),
        regPoly: (a, o) => regPoly(a, 2, { calcR2: true, interpX: 2.5, ...o }),
        regPower: (a, o) => regPower(a, { calcR2: true, interpX: 2.5, ...o }),
    }

    for (let [fn, f] of Object.entries(FNS)) {

        it(`${fn}: 非陣列之列(開頭、中間、結尾)整點不計入, 結果與只含有效點者逐位相同(同步、非同步)`, async function() {
            let want = f(PTS, { useSync: true })
            assert.ok(Object.values(want).flat().every((v) => Number.isFinite(v)), `前提: 結果皆為有限數值`)
            for (let [name, row] of NOT_ARR) {
                for (let at of [0, 3, PTS.length]) {
                    let a = [...PTS]
                    a.splice(at, 0, row)
                    assert.deepEqual(f(a, { useSync: true }), want, `${name} 於 ${at} 同步`)
                    assert.deepEqual(await f(a, {}), want, `${name} 於 ${at} 非同步`)
                }
            }
        })

        it(`${fn}: 全部之列皆非陣列時為 'no effective data'(同步丟錯、非同步 reject)`, async function() {
            for (let [name, row] of NOT_ARR) {
                let a = [row, row, row]
                let err = null
                try {
                    f(a, { useSync: true })
                }
                catch (e) {
                    err = e
                }
                assert.equal(errText(err), 'no effective data', `${name} 同步`)
                assert.equal(await f(a, {}).then(() => 'resolved', errText), 'no effective data', `${name} 非同步`)
            }
        })

    }

    it(`陣列之列照舊計入: 座標為數字字串、多於兩個元素、Proxy 包住之陣列`, function() {
        for (let f of Object.values(FNS)) {
            let want = f(PTS, { useSync: true })
            assert.deepEqual(f(PTS.map((v) => v.map(String)), { useSync: true }), want)
            assert.deepEqual(f(PTS.map((v) => [...v, 'x', 7]), { useSync: true }), want)
            assert.deepEqual(f(PTS.map((v) => new Proxy(v, {})), { useSync: true }), want)
        }
    })

    it(`regMpLine: 列為字串者以 Error 失敗, 不算出係數(本函數不過濾列)`, async function() {
        let X = [[1, 2], [2, 1], [3, 5], [4, 4]]
        let Y = [[1], [2], [4], [5]]
        assert.ok(Number.isFinite((await regMpLine(X, Y)).b), `前提: 有效輸入有結果`)
        for (let row of ['12', '3', Object('12'), Object('3')]) {
            for (let at of [0, 1, 3]) {
                let x = [...X]
                x[at] = row
                let y = [...Y]
                y[at] = row
                for (let p of [regMpLine(x, Y), regMpLine(X, y)]) {
                    let r = await p.then((v) => ({ v }), (e) => ({ m: errText(e) }))
                    assert.ok(typeof r.m === 'string', `${String(row)} 於 ${at}: 應失敗, 得 ${JSON.stringify(r.v)}`)
                }
            }
        }
    })

})
