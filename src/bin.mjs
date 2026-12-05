import get from 'lodash-es/get.js'
import map from 'lodash-es/map.js'
import min from 'lodash-es/min.js'
import max from 'lodash-es/max.js'
import size from 'lodash-es/size.js'
import cint from 'wsemi/src/cint.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import arrFilterByENum from 'wsemi/src/arrFilterByENum.mjs'
import arrGroupByMaxmin from 'wsemi/src/arrGroupByMaxmin.mjs'
import rang from 'wsemi/src/rang.mjs'


/**
 * 針對陣列數據分組
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrGammaInv.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Integer} [n=30] 輸入分組數量正整數(安全整數，可為數字字串)，undefined、null為未給而用預設30，其餘給了而無效時拋錯invalid n: must be a positive integer，預設30
 * @param {Object} [opt={}] 輸入設定物件，預設{}；只讀自有屬性；不可讀(如已撤銷之Proxy)或非一般物件之opt、讀取拋錯之鍵視為未給
 * @param {Number} [opt.min=null] 輸入分組最小值數字，非有限值(含±Infinity)視為未給，預設null
 * @param {Number} [opt.max=null] 輸入分組最大值數字，非有限值(含±Infinity)視為未給，預設null
 * @returns {Object} 回傳數據分組資訊物件，無有效數字時回傳空陣列[]
 * @example
 *
 * let arr
 *
 * arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 * console.log(bin(arr, 4))
 * // => [
 * //   {
 * //     min: -2.5,
 * //     max: 3.75,
 * //     avg: 0.625,
 * //     arr: [
 * //       -2.5, -2.5, -1, -1,
 * //       -0.1, -0.1,  0,  0,
 * //        0.1,  0.1,  1,  1,
 * //        2.5,  2.5
 * //     ]
 * //   },
 * //   { min: 3.75, max: 10, avg: 6.875, arr: [] },
 * //   { min: 10, max: 16.25, avg: 13.125, arr: [] },
 * //   { min: 16.25, max: 22.5, avg: 19.375, arr: [ 22.5 ] }
 * // ]
 *
 * arr = [1.1, 2.2, 3.3, 4.4, 5.5, 6.6]
 * console.log(bin(arr, 3))
 * // => [
 * //   {
 * //     min: 1.1,
 * //     max: 2.9333333333333336,
 * //     avg: 2.0166666666666666,
 * //     arr: [ 1.1, 2.2 ]
 * //   },
 * //   {
 * //     min: 2.9333333333333336,
 * //     max: 4.766666666666667,
 * //     avg: 3.85,
 * //     arr: [ 3.3, 4.4 ]
 * //   },
 * //   {
 * //     min: 4.766666666666667,
 * //     max: 6.6,
 * //     avg: 5.683333333333334,
 * //     arr: [ 5.5, 6.6 ]
 * //   }
 * // ]
 *
 * arr = [1.1, 2.2, 3.3, 4.4, 5.5, 6.6]
 * console.log(bin(arr, 5))
 * // => [
 * //   { min: 1.1, max: 2.2, avg: 1.6500000000000001, arr: [ 1.1, 2.2 ] },
 * //   { min: 2.2, max: 3.3000000000000003, avg: 2.75, arr: [ 3.3 ] },
 * //   {
 * //     min: 3.3000000000000003,
 * //     max: 4.4,
 * //     avg: 3.8500000000000005,
 * //     arr: [ 4.4 ]
 * //   },
 * //   { min: 4.4, max: 5.5, avg: 4.95, arr: [ 5.5 ] },
 * //   { min: 5.5, max: 6.6, avg: 6.05, arr: [ 6.6 ] }
 * // ]
 *
 * arr = [1.1, 2.2, 3.3, 4.4, 5.5, 6.6]
 * console.log(bin(arr, 5, { min: 0, max: 10 }))
 * // => [
 * //   { min: 0, max: 2, avg: 1, arr: [ 1.1 ] },
 * //   { min: 2, max: 4, avg: 3, arr: [ 2.2, 3.3 ] },
 * //   { min: 4, max: 6, avg: 5, arr: [ 4.4, 5.5 ] },
 * //   { min: 6, max: 8, avg: 7, arr: [ 6.6 ] },
 * //   { min: 8, max: 10, avg: 9, arr: [] }
 * // ]
 *
 */
function bin(arr, n = 30, opt = {}) {

    //check n, 決定分組數(帶預設之位置參數): 未給(含null)用預設30, 給了而無效即拋錯
    if (n === null) {
        n = 30
    }
    if (!iseint(n, { min: 1 })) {
        throw new Error('invalid n: must be a positive integer')
    }
    n = cint(n)
    // console.log('n', n)

    //opt之min、max(皆寬鬆鍵; V4: 只讀自有屬性, 不可讀或非一般物件之opt、讀取拋錯者視為未給)
    let rd = getOptReader('w-statistic bin', opt)

    return binBy(arr, n, { min: rd.read('min'), max: rd.read('max') })
}


//binBy, 組數 n 已定之分組(bin 檢查 n 後呼叫; histGen 亦直接用之, 不經 bin 之使用端輸入檢查; 不隨套件匯出)
function binBy(arr, n, opt = {}) {

    //arrFilterByENum, 只取有限數值, ±Infinity與非數值同樣排除
    let rs = arrFilterByENum(arr)

    //check rs
    if (size(rs) === 0) {
        return []
    }

    //rmin, 非有限數值(含±Infinity)視為未給, 改用數據最小值
    let rmin = get(opt, 'min', null)
    if (!isenum(rmin)) {
        rmin = min(rs)
    }
    rmin = Number(rmin)
    // console.log('rmin', rmin)

    //rmax, 非有限數值(含±Infinity)視為未給, 改用數據最大值
    let rmax = get(opt, 'max', null)
    if (!isenum(rmax)) {
        rmax = max(rs)
    }
    rmax = Number(rmax)
    // console.log('rmax', rmax)

    //rang
    let ts = rang(rmin, rmax, n)
    // console.log('ts', ts)

    return binByEdges(rs, ts)
}


//binByEdges, 邊界 ts(遞增)已定之分組, rs 為已過濾之有限數值(binBy 與 histGen 給 dx 時之路徑共用; 不隨套件匯出): 首組含左端, 其後各組為 (min, max]
function binByEdges(rs, ts) {

    //mm
    let mm = []
    for (let i = 0; i < size(ts) - 1; i++) {
        let minType = i === 0 ? '>=' : '>'
        let maxType = '<='
        let m = {
            min: ts[i],
            max: ts[i + 1],
            avg: (ts[i] + ts[i + 1]) / 2,
            minType,
            maxType,
        }
        mm.push(m)
    }
    // console.log('mm', mm)

    //arrGroupByMaxmin
    let gs = arrGroupByMaxmin(rs, mm)
    // console.log('gs', gs)

    //bs
    let bs = map(gs, (v) => {
        return {
            min: v.min,
            max: v.max,
            avg: v.avg,
            arr: get(v, 'items', []),
        }
    })

    return bs
}


export { binBy, binByEdges }
export default bin
