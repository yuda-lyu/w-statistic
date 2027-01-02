import size from 'lodash-es/size.js'
import map from 'lodash-es/map.js'
import isarr from 'wsemi/src/isarr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import arrFilterByEPnum from './_arrFilterByEPnum.mjs'
import arrGammaFit from './arrGammaFit.mjs'
import histGen from './histGen.mjs'
import jt from './jStat.mjs'


/**
 * 基於Gamma分布計算陣列數據分組直方圖、統計與趨勢線數據
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrGammaHist.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {Number} [opt.dx=null] 輸入直方圖分組(x軸)寬度正數，分組規則同histGen之opt.dx(組邊界為dx之整數倍)；非有限值(含±Infinity)、非數值與非正數視為未給；組邊界超出有限數值者reject Error('invalid opt.dx: must be small enough to keep the bin edges finite')；給定時直方圖之分組不使用opt.min、opt.max與opt.n(Gamma擬合仍使用，同arrGammaFit)，預設null
 * @param {Integer} [opt.n=30] 輸入直方圖分組(x軸)數量1至4294967295之整數(可為數字字串)，Gamma擬合(arrGammaFit)之分組亦用之，undefined、null為未給而用預設30，其餘給了而無效時reject Error('invalid opt.n: must be a positive integer')，預設30
 * @param {Integer} [opt.nCurve=100] 輸入擬合曲線之切分數量1至4294967295之整數(可為數字字串)，曲線點數為opt.nCurve + 1(含兩端)，同opt.n之處置(invalid opt.nCurve)；opt給了而非一般物件時reject Error('invalid opt: must be a readable object')，預設100
 * @param {Number} [opt.min=null] 輸入直方圖分組(x軸)最小值數字，若不給則使用數據最小值，非有限值(含±Infinity)與非數值視為未給，預設null
 * @param {Number} [opt.max=null] 輸入直方圖分組(x軸)最大值數字，若不給則使用數據最大值，非有限值(含±Infinity)與非數值視為未給，預設null
 * @param {Number|String} [opt.shape0=null] 輸入最佳化起點之shape(調校值，資料之原座標)，同arrGammaFit之opt.shape0，預設null
 * @param {Number|String} [opt.scale0=null] 輸入最佳化起點之scale(調校值，資料之原座標)，同arrGammaFit之opt.scale0，預設null
 * @returns {Promise} 回傳Promise，resolve直方圖與Gamma曲線物件{ shape, scale, arr, min, max, barWidth, ratioForCountToPdf, bins, curves }：shape、scale為arrGammaFit之擬合參數，arr為大於0之有效數字陣列，min、max為首末組邊界，barWidth為組寬，ratioForCountToPdf為計數換算密度之比例，bins為各組{ min, max, avg, arr, counts, pdf }，curves為曲線點{ x, pdf }；arr非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無大於0之有效數字reject Error('no effective data')，範圍內無資料或範圍之寬度不大於0reject Error('r <= 0')，無法擬合reject Error('can not fit gamma distribution')(皆同arrGammaFit)
 * @example
 *
 * async function test() {

 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function arrGammaHist(arr, opt = {}) {

    //check arr
    if (!isarr(arr)) {
        return Promise.reject(new Error('arr is not an array'))
    }
    if (size(arr) === 0) {
        return Promise.reject(new Error('arr is not an effective array'))
    }

    //o, opt於呼叫當下之快照(每鍵只讀一次): 擬合期間呼叫端改動opt不影響結果, 擬合與直方圖用同一組值
    let o = getOptReader('w-statistic arrGammaHist', opt).assertOpt().pick(['n', 'nCurve', 'dx', 'min', 'max', 'shape0', 'scale0', 'debug', 'funLog'])

    //rs, 只取大於0之有限數值, ±Infinity與非數值同樣排除
    let rs = arrFilterByEPnum(arr)

    //arrGammaFit
    let rf = await arrGammaFit(arr, o)

    //histGen
    let r = await histGen(rs, (params) => {
        // console.log('params', params)

        //curveY
        let curveY = map(params.curveX, (x) => {
            let y = jt.gamma.pdf(x, rf.shape, rf.scale)
            return y
        })

        return curveY
    }, o)

    //merge pdfs
    let bins = map(r.bins, (v, k) => {
        v.pdf = r.pdfs[k]
        return v
    })

    //merge curveX, curveY
    let curves = map(r.curveX, (v, k) => {
        return {
            x: v,
            pdf: r.curveY[k],
        }
    })

    //res
    let res = {
        shape: rf.shape,
        scale: rf.scale,
        arr: r.arr,
        min: r.min,
        max: r.max,
        barWidth: r.barWidth,
        ratioForCountToPdf: r.ratioForCountToPdf,
        bins,
        curves,
    }

    return res
}


export default arrGammaHist
