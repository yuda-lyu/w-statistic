import size from 'lodash-es/size.js'
import isNumber from 'lodash-es/isNumber.js'
import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import arrFilterByENum from 'wsemi/src/arrFilterByENum.mjs'
import arrAverage from './arrAverage.mjs'
import arrStd from './arrStd.mjs'
import jt from './jStat.mjs'


/**
 * 基於常態累加分布計算指定位置之反函數值
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrNormInv.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Number|String} ratio 輸入指定位置浮點數，需為有效數字(有限數或十進位數字字串)且介於0至1之間，否則reject Error('invalid ratio: must be a number from 0 to 1')(訊息不含傳入值)
 * @returns {Promise} 回傳Promise，resolve物件{ inv, avg, std, arr }：inv為反函數值(ratio為0、1時為數學極限-Infinity、Infinity)，avg、std為有效數字之平均與樣本標準差，arr為有效數字陣列；arr非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無有效數字reject Error('no effective data')，有效數字只有1個reject Error('std is not a number')，標準差不大於0(如有效數字為全同之整數)reject Error('std <= 0')
 * @example
 *
 * async function test() {
 *
 *     let arr
 *     let r
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     r = await arrNormInv(arr, 0.25)
 *     console.log(r.inv)
 *     // => 22.47539788913989
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     r = await arrNormInv(arr, 0.5)
 *     console.log(r.inv)
 *     // => 33.18181818181818
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     r = await arrNormInv(arr, 0.75)
 *     console.log(r.inv)
 *     // => 43.88823847449647
 *
 *     arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 *     r = await arrNormInv(arr, 0.5)
 *     console.log(r.inv)
 *     // => 1.4999999999999996
 *
 *     arr = ['abc', '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 *     r = await arrNormInv(arr, 0.5)
 *     console.log(r.inv)
 *     // => 3.2999999999999994
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function arrNormInv(arr, ratio) {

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

    //rs, 只取有限數值, ±Infinity與非數值同樣排除
    let rs = arrFilterByENum(arr)

    //n
    let n = size(rs)

    //check
    if (n === 0) {
        return Promise.reject(new Error(`no effective data`))
    }

    //avg, std
    let avg = arrAverage(rs)
    let std = arrStd(rs) //std為樣本標準差(用n-1)
    // console.log('avg', avg, 'std', std)

    //check avg
    if (!isNumber(avg)) {
        return Promise.reject(new Error('avg is not a number'))
    }

    //check std
    if (!isNumber(std)) {
        return Promise.reject(new Error('std is not a number'))
    }

    //check std, 計算wd.Normal時標準差不能小於等於0
    if (std <= 0) {
        return Promise.reject(new Error('std <= 0'))
    }

    // //Normal
    // let normal3_0025 = await wd.Normal(2.947834716, 0.025418535) //mean=2.947834716,arrStd deviation=0.025418535
    // let r = normal3_0025.inv(0.25)
    // console.log(`normal3_0025.inv(0.25)`, r)
    // // => 2.9306901746775

    //r, 等同於Excel的r=NORM.INV(p,mean,arrStd)
    // let nm = await wd.Normal(avg, std)
    // let r = nm.inv(ratio)
    //  ratio為0、1時取數學極限(jStat於此以有限值代替無窮大)
    let r = null
    if (ratio === 0) {
        r = -Infinity
    }
    else if (ratio === 1) {
        r = Infinity
    }
    else {
        r = jt.normal.inv(ratio, avg, std)
    }

    return {
        inv: r,
        avg,
        std,
        arr: rs,
    }
}


export default arrNormInv
