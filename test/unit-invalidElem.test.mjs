import assert from 'assert'
import arrAverage from '../src/arrAverage.mjs'
import arrStd from '../src/arrStd.mjs'
import arrQuartile from '../src/arrQuartile.mjs'
import arrGeometricAverage from '../src/arrGeometricAverage.mjs'
import arrGeometricStd from '../src/arrGeometricStd.mjs'
import arrAverageWithNormCI from '../src/arrAverageWithNormCI.mjs'
import arrAverageWithLogNormCI from '../src/arrAverageWithLogNormCI.mjs'
import arrNormInv from '../src/arrNormInv.mjs'
import arrLogNormInv from '../src/arrLogNormInv.mjs'
import arrGammaFit from '../src/arrGammaFit.mjs'
import arrGammaInv from '../src/arrGammaInv.mjs'
import arrGammaHist from '../src/arrGammaHist.mjs'
import arrNormHist from '../src/arrNormHist.mjs'
import arrLogNormHist from '../src/arrLogNormHist.mjs'
import bin from '../src/bin.mjs'
import histGen from '../src/histGen.mjs'
import regMpLine from '../src/regMpLine.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R4〈統計類例外〉(跨套件規格〈輸入參數之檢測機制〉〈統計類例外〉): 彙總、分布、擬合函數之資料陣列內不屬有效數字之元素不入個數與計算、不使入口失敗;
//全部無效時依各函數之無可用數值通道(arrAverage 等回 null; 信賴區間、反函數與擬合 reject 'no effective data'; bin 回 []; histGen 回 null)。
//本檔逐種類(標記字串、null、布林、物件、NaN、±Infinity)各一案; 期望值為只含有效值 [1, 2, 4, 8] 之獨立算式(非另一次呼叫)
describe(`unit-invalidElem 彙總類函數之逐種類無效元素(R4)`, function() {

    let BASE = [1, 2, 4, 8]

    //各種類之無效元素, 插於開頭、中間與結尾
    let KINDS = [
        { kind: '標記字串', vals: ['NP', '-', 'N/A', '<0.5', 'abc'] },
        { kind: 'null', vals: [null] },
        { kind: '布林', vals: [true, false] },
        { kind: '物件', vals: [{}, [], [5], { a: 1 }, new Number(5)] }, // eslint-disable-line no-new-wrappers -- 刻意以包裝物件為無效元素
        { kind: 'NaN', vals: [NaN] },
        { kind: '±Infinity', vals: [Infinity, -Infinity, 'Infinity', '-Infinity', '1e400'] },
    ]
    let mix = (vals) => {
        let out = []
        for (let i = 0; i < vals.length; i++) {
            out.push(vals[i])
        }
        out.push(1, 2)
        out.push(...vals)
        out.push(4, 8)
        out.push(...vals)
        return out
    }

    let near = (a, b, tol = 1e-12) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(b))
    let sd = Math.sqrt(28.75 / 3) //[1,2,4,8] 之樣本標準差: 平均 3.75, 離差平方和 28.75
    let T3 = 3.182446305284263 //t(0.975, 3)
    let half = T3 * sd / 2
    let LN2 = Math.log(2)
    let sdLn = LN2 * Math.sqrt(5 / 3) //ln 值 = LN2·[0,1,2,3] 之樣本標準差
    let meanLn = 1.5 * LN2

    //各函數對含無效元素之輸入, 結果為只含有效值者之獨立期望值
    let checkSkip = async (arr, tag) => {
        assert.strictEqual(arrAverage(arr), 3.75, `${tag} arrAverage`)
        assert.ok(near(arrStd(arr), sd), `${tag} arrStd ${arrStd(arr)}`)
        assert.strictEqual(arrQuartile(arr, 0.5), 3, `${tag} arrQuartile 中位`)
        assert.strictEqual(arrQuartile(arr, 1), 8, `${tag} arrQuartile 最大`)
        assert.ok(near(arrGeometricAverage(arr), Math.exp(meanLn)), `${tag} arrGeometricAverage`)
        assert.ok(near(arrGeometricStd(arr), Math.exp(sdLn)), `${tag} arrGeometricStd`)
        let ci = await arrAverageWithNormCI(arr, 0.95)
        //t 分位以教科書值對照 jStat 之反函數(兩者差約 3e-10), 容差 1e-8
        assert.ok(near(ci[0], 3.75 - half, 1e-8) && near(ci[1], 3.75 + half, 1e-8), `${tag} arrAverageWithNormCI ${ci}`)
        let cil = await arrAverageWithLogNormCI(arr, 0.95)
        let hl = T3 * sdLn / 2
        assert.ok(near(cil[0], Math.exp(meanLn - hl), 1e-8) && near(cil[1], Math.exp(meanLn + hl), 1e-8), `${tag} arrAverageWithLogNormCI ${cil}`)
        let ni = await arrNormInv(arr, 0.5)
        assert.ok(near(ni.inv, 3.75) && ni.avg === 3.75 && near(ni.std, sd), `${tag} arrNormInv`)
        assert.deepStrictEqual(ni.arr, BASE, `${tag} arrNormInv arr`)
        let li = await arrLogNormInv(arr, 0.5)
        assert.ok(near(li.inv, Math.exp(meanLn), 1e-10), `${tag} arrLogNormInv ${li.inv}`)
        let gf = await arrGammaFit(arr, { n: 2 })
        assert.deepStrictEqual(gf.arr, BASE, `${tag} arrGammaFit arr`)
        assert.deepStrictEqual(gf, await arrGammaFit(BASE, { n: 2 }), `${tag} arrGammaFit`)
        let gi = await arrGammaInv(arr, 0.5, { n: 2 })
        assert.deepStrictEqual(gi.arr, BASE, `${tag} arrGammaInv arr`)
        assert.strictEqual(gi.inv, (await arrGammaInv(BASE, 0.5, { n: 2 })).inv, `${tag} arrGammaInv`)
        let gh = await arrGammaHist(arr, { n: 2 })
        assert.deepStrictEqual(gh.arr, BASE, `${tag} arrGammaHist arr`)
        assert.deepStrictEqual(gh.bins.map((b) => b.counts), [3, 1], `${tag} arrGammaHist counts`)
        let nh = await arrNormHist(arr, { n: 2 })
        assert.deepStrictEqual(nh.arr, BASE, `${tag} arrNormHist arr`)
        assert.deepStrictEqual(nh.bins.map((b) => b.counts), [3, 1], `${tag} arrNormHist counts`)
        assert.ok(nh.avg === 3.75 && near(nh.std, sd), `${tag} arrNormHist avg std`)
        let lh = await arrLogNormHist(arr, { n: 2 })
        assert.deepStrictEqual(lh.arr, BASE, `${tag} arrLogNormHist arr`)
        assert.ok(lh.avg === 3.75 && near(lh.avg_geo, Math.exp(meanLn)) && near(lh.avg_log, meanLn), `${tag} arrLogNormHist`)
        assert.deepStrictEqual(bin(arr, 2), [
            { min: 1, max: 4.5, avg: 2.75, arr: [1, 2, 4] },
            { min: 4.5, max: 8, avg: 6.25, arr: [8] },
        ], `${tag} bin`)
        let h = await histGen(arr, (p) => p.curveX.map(() => 0), { n: 2 })
        assert.deepStrictEqual(h.arr, BASE, `${tag} histGen arr`)
        assert.deepStrictEqual(h.counts, [3, 1], `${tag} histGen counts`)
        assert.deepStrictEqual([h.min, h.max, h.barWidth], [1, 8, 3.5], `${tag} histGen 邊界`)
    }

    //全部無效時之通道(逐字)
    let checkNone = async (arr, tag) => {
        assert.strictEqual(arrAverage(arr), null, `${tag} arrAverage`)
        assert.strictEqual(arrStd(arr), null, `${tag} arrStd`)
        assert.strictEqual(arrQuartile(arr, 0.5), null, `${tag} arrQuartile`)
        assert.strictEqual(arrGeometricAverage(arr), null, `${tag} arrGeometricAverage`)
        assert.strictEqual(arrGeometricStd(arr), null, `${tag} arrGeometricStd`)
        let rejects = [
            ['arrAverageWithNormCI', () => arrAverageWithNormCI(arr, 0.95)],
            ['arrAverageWithLogNormCI', () => arrAverageWithLogNormCI(arr, 0.95)],
            ['arrNormInv', () => arrNormInv(arr, 0.5)],
            ['arrLogNormInv', () => arrLogNormInv(arr, 0.5)],
            ['arrGammaFit', () => arrGammaFit(arr)],
            ['arrGammaInv', () => arrGammaInv(arr, 0.5)],
            ['arrGammaHist', () => arrGammaHist(arr)],
            ['arrNormHist', () => arrNormHist(arr)],
            ['arrLogNormHist', () => arrLogNormHist(arr)],
        ]
        for (let [name, f] of rejects) {
            await assert.rejects(f, (e) => errText(e) === 'no effective data', `${tag} ${name}`)
        }
        assert.deepStrictEqual(bin(arr, 2), [], `${tag} bin`)
        assert.strictEqual(await histGen(arr, () => 0), null, `${tag} histGen`)
    }

    it(`regMpLine 不過濾元素(透傳第三方, 非統計類例外之略過範圍; JSDoc 載明): 非數值丟錯, NaN 與 ±Infinity 靜默得 NaN 係數`, function() {
        let X = [[1, 2], [2, 1], [3, 5], [4, 4]]
        let Y = [[3], [4], [9], [10]]
        for (let bad of ['abc', '3', null, undefined, true, {}]) {
            let x = X.map((r) => r.slice())
            x[1][0] = bad
            assert.throws(() => regMpLine(x, Y, { useSync: true }), { message: 'Input data contains non-numeric values' }, String(bad))
        }
        for (let bad of [NaN, Infinity, -Infinity]) {
            let x = X.map((r) => r.slice())
            x[1][0] = bad
            let r = regMpLine(x, Y, { useSync: true })
            assert.ok(Number.isNaN(r.m1) && Number.isNaN(r.m2) && Number.isNaN(r.b), String(bad))
        }
    })

    for (let { kind, vals } of KINDS) {
        it(`${kind}: 插於開頭、中間、結尾時不入個數與計算, 結果為只含有效值者; 全為此類時依無可用數值通道失敗`, async function() {
            await checkSkip(mix(vals), kind)
            await checkNone(vals.concat(vals), `${kind}(全部)`)
        })
    }

})
