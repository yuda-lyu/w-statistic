import size from 'lodash-es/size.js'
import map from 'lodash-es/map.js'
import min from 'lodash-es/min.js'
import max from 'lodash-es/max.js'
import isarr from 'wsemi/src/isarr.mjs'
import arrAverage from './arrAverage.mjs'
import arrStd from './arrStd.mjs'
import histGen from './histGen.mjs'
// import jt from './jStat.mjs'


/**
 * 基於常態分布計算陣列數據分組直方圖、統計與趨勢線數據
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrNormHist.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入；非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無任何有效數字reject Error('no effective data')
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {Number} [opt.dx=null] 輸入直方圖分組(x軸)寬度正數，分組規則同histGen之opt.dx(組邊界為dx之整數倍)；給定時opt.min、opt.max與opt.n不使用；非有限值(含±Infinity)、非數值與非正數視為未給；組邊界超出有限數值者reject Error('invalid opt.dx: must be small enough to keep the bin edges finite')，預設null
 * @param {Integer} [opt.n=30] 輸入直方圖分組(x軸)數量1至4294967295之整數(可為數字字串；給dx時不使用)，undefined、null為未給而用預設30，其餘給了而無效時reject Error('invalid opt.n: must be a positive integer')，預設30
 * @param {Integer} [opt.nCurve=100] 輸入擬合曲線之切分數量1至4294967295之整數(可為數字字串)，曲線點數為opt.nCurve + 1(含兩端)，同opt.n之處置(invalid opt.nCurve)；opt給了而非一般物件時reject Error('invalid opt: must be a readable object')，預設100
 * @param {Number} [opt.min=null] 輸入直方圖分組(x軸)最小值數字，若不給則使用數據最小值，非有限值(含±Infinity)視為未給，預設null
 * @param {Number} [opt.max=null] 輸入直方圖分組(x軸)最大值數字，若不給則使用數據最大值，非有限值(含±Infinity)視為未給，預設null
 * @returns {Promise} 回傳Promise，resolve直方圖與常態曲線物件{ avg, std, arr, min, max, barWidth, ratioForCountToPdf, bins, curves }：avg、std為有效數字之平均與樣本標準差，arr為有效數字陣列，min、max為首末組邊界，barWidth為組寬，ratioForCountToPdf為計數換算密度之比例，bins為各組{ min, max, avg, arr, counts, pdf }，curves為曲線點{ x, pdf }；密度無從計算者pdf為0(各組者同histGen；資料全同者之曲線皆為0)；arr非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無有效數字reject Error('no effective data')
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
async function arrNormHist(arr, opt = {}) {

    //check arr
    if (!isarr(arr)) {
        return Promise.reject(new Error('arr is not an array'))
    }
    if (size(arr) === 0) {
        return Promise.reject(new Error('arr is not an effective array'))
    }

    //histGen
    let avg = null
    let std = null
    let r = await histGen(arr, (params) => {
        // console.log('params', params)

        //avg, 得使用callback內arr為有效數據
        avg = arrAverage(params.arr)

        //std, 得使用callback內arr為有效數據
        std = arrStd(params.arr)

        //ry, 資料全同者取0: 其標準差可因捨入而為極小之非0值(如3個0.1得1.7e-17), 密度無意義
        let ry = min(params.arr) === max(params.arr) ? 0 : std * Math.sqrt(2 * Math.PI)

        //curveY
        let curveY = map(params.curveX, (x) => {
            let y = 0
            if (ry !== 0) {
                y = 1 / ry * Math.exp(-((x - avg) ** 2) / (2 * std ** 2))
            }
            return y
        })

        return curveY
    }, opt)

    //check, 陣列內無有效數字時histGen回傳null, 須以固定訊息reject(同arrGammaHist等), 不得讀null.bins而外洩內部TypeError
    if (r === null) {
        return Promise.reject(new Error('no effective data'))
    }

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
        avg,
        std,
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


export default arrNormHist
