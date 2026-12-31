import size from 'lodash-es/size.js'
import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import arrGammaFit from './arrGammaFit.mjs'
import jt from './jStat.mjs'


//gammaInv, Gamma累加分布之反函數; jStat之級數項數正比於shape(1e8約1.4秒, 1e10逾2分鐘), 故shape逾1e7時改用Wilson–Hilferty近似
//(此範圍於ratio為1e-6至1-1e-6時, 與真值之差小於標準差之1e-7倍; 更極端者受jStat常態反函數之誤差所限, 約為標準差之0.03倍)
let gammaInv = (ratio, shape, scale) => {
    if (ratio === 0 || shape <= 1e7) {
        return jt.gamma.inv(ratio, shape, scale)
    }
    let c = 1 / (9 * shape)
    return shape * scale * (1 - c + jt.normal.inv(ratio, 0, 1) * Math.sqrt(c)) ** 3
}


/**
 * 基於Gamma累加分布計算指定位置之反函數值
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrGammaInv.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Number|String} ratio 輸入指定位置浮點數，需為有效數字(有限數或十進位數字字串)且介於0至1之間，否則reject Error('invalid ratio: must be a number from 0 to 1')(訊息不含傳入值)
 * @param {Object} [opt={}] 輸入設定物件，預設{}；不讀shape0、scale0；給了而非一般物件時reject
 * @param {Integer} [opt.n=30] 輸入直方圖分組數量1至4294967295之整數(可為數字字串)，undefined、null為未給而用預設30，其餘給了而無效時reject Error('invalid opt.n: must be a positive integer')
 * @param {Number|String} [opt.min=null] 輸入直方圖分組最小值數字(有效數字)，非有效數字視為未給(用數據最小值)
 * @param {Number|String} [opt.max=null] 輸入直方圖分組最大值數字(有效數字)，非有效數字視為未給(用數據最大值)
 * @returns {Promise} 回傳Promise，resolve物件，鍵inv為反函數值，其餘鍵同arrGammaFit之結果；ratio為0、1時inv為0、Infinity；arr非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無大於0之有效數字reject Error('no effective data')，範圍內無資料或範圍之寬度不大於0reject Error('r <= 0')，無法擬合reject Error('can not fit gamma distribution')(皆同arrGammaFit)，反函數為NaN(ratio約1e-300以下且shape約100以上)reject Error('can not compute inverse')
 * @example
 *
 * async function test() {
 *
 *     let arr
 *     let r
 *
 *     arr = [12, 36, 9, 13, 6, 17, 7, 12, 31, 57, 44, 32, 16, 11, 10, 38, 31, 28, 26, 7, 16, 16, 16, 13, 7, 8, 12, 17, 11, 20, 7, 6, 14, 7, 37, 11, 7, 8, 8, 32, 29, 52, 20, 6, 11, 12, 33, 48, 10, 27, 11, 24, 17, 11, 23, 20, 13, 16, 16, 17, 13, 15, 13, 26, 11, 13, 29, 18, 18, 13, 11, 12, 9, 17, 19, 14, 19, 9, 37, 32, 14, 20, 13, 22, 12, 14, 33, 15, 20, 37, 24, 19, 15, 15, 5, 11, 13, 60, 39, 17, 6, 18, 40, 21, 18, 17, 12, 12, 10, 39, 27, 10, 8, 44, 36, 18, 11, 8, 13, 9, 25, 11, 10, 55, 54, 13, 8, 19, 38, 9, 17, 14, 9, 12, 54, 22, 11, 19, 50, 18, 12, 40, 52, 12, 15, 7, 12, 15, 18, 19, 11, 43, 23, 14, 25, 32, 23, 15, 12, 20, 14, 10, 12, 24, 50, 40, 16, 14, 9, 27, 9, 11, 17, 19, 12, 17, 14, 5, 24, 22, 60, 20, 9, 11, 11, 6, 7, 8, 31, 10, 12, 9, 11, 26, 14, 7, 14, 57, 19, 9, 10, 9, 19, 19, 15, 21, 48, 23, 26, 14, 46, 51, 10, 10, 9, 7, 19, 46, 27, 18, 12, 10, 36, 15, 5, 11, 13, 21, 15, 15, 16, 29, 44, 42, 7, 14, 9, 6, 22, 24, 18, 39, 7, 50, 33, 11, 20, 17, 18, 48, 8, 21, 20, 12, 41, 11, 18, 11, 58, 18, 21, 23, 12, 67, 35]
 *     r = await arrGammaInv(arr, 0.5, {
 *         n: 69,
 *         min: 1,
 *         max: 70,
 *     })
 *     console.log(r.inv)
 *     // => 14.297184125000033
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function arrGammaInv(arr, ratio, opt = {}) {

    //n, 決定分組數(嚴格鍵): 給了而無效即reject, 先於資料之檢查
    let rd = getOptReader('w-statistic arrGammaInv', opt)
    let bin_n = rd.strictInt('n', 30, { use: 'count', min: 1 }, 'a positive integer')

    //check arr
    if (!isarr(arr)) {
        return Promise.reject(new Error('arr is not an array'))
    }
    if (size(arr) === 0) {
        return Promise.reject(new Error('arr is not an effective array'))
    }

    //check ratio, 機率類參數: 有效數字且在0~1
    if (!isenum(ratio, { use: 'ratio' })) {
        return Promise.reject(new Error('invalid ratio: must be a number from 0 to 1'))
    }
    ratio = Number(ratio)

    //bin_min, 寬鬆鍵(V4): 無效視為未給
    let bin_min = rd.num('min', null, {}, 'a number')

    //bin_max
    let bin_max = rd.num('max', null, {}, 'a number')

    //arrGammaFit
    let rf = await arrGammaFit(arr, {
        n: bin_n,
        min: bin_min,
        max: bin_max,
    })
    // => {
    //   shape,
    //   scale,
    //   arrPdf: rstPdf,
    //   arrCounts: rstCounts,
    //   dx,
    //   bs
    // }

    //jt.gamma.inv, ratio為1時取數學極限Infinity(jStat於此以有限值代替無窮大; ratio為0時jStat回0)
    let r = ratio === 1 ? Infinity : gammaInv(ratio, rf.shape, rf.scale)

    //check, jStat於極小之ratio(約1e-300以下)且shape大(約100以上)時得NaN
    if (Number.isNaN(r)) {
        return Promise.reject(new Error('can not compute inverse'))
    }

    return {
        inv: r,
        ...rf,
    }
}


export default arrGammaInv
