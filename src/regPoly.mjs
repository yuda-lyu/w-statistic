import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'
import map from 'lodash-es/map.js'
import size from 'lodash-es/size.js'
import isenum from 'wsemi/src/isenum.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isarr1 from 'wsemi/src/isarr1.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import cint from 'wsemi/src/cint.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import ss from './simpleStatistics.mjs'
import { PolynomialRegression } from 'ml-regression-polynomial'
import { isArr } from './core/check.mjs'


/**
 * 針對x,y數據進行多項式回歸(y=b+m1*x+m2*x^2+...)
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/regPoly.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入點陣列，每列須為陣列[x, y]，非陣列之列(字串、物件、型別陣列等)整點不計入；只提取有效數字(或為字串的數字)進行計算，點內x或y為±Infinity(含'Infinity'、'1e400'等字串)或非數值者，該點不計入
 * @param {Integer} degree 輸入多項式次數正整數(安全整數，可為數字字串)，無效時失敗'invalid degree: must be a positive integer'
 * @param {Object} [opt={}] 輸入設定物件，預設{}；不可讀(如已撤銷之Proxy)或非一般物件之opt失敗'invalid opt: must be a readable object'；只讀自有屬性，其餘寬鬆鍵讀取拋錯視為未給
 * @param {Number} [opt.interpX=null] 輸入經由回歸結果內插指定x值數字，±Infinity視為未給，預設null
 * @param {Boolean} [opt.calcR2=false] 輸入是否計算r2值布林值，預設false
 * @param {Boolean} [opt.useRegIntercept=true] 輸入是否回歸使用截距布林值(決定擬合定義)，undefined、null為未給而用預設true，給了而非布林時失敗'invalid opt.useRegIntercept: must be a boolean'(同步版丟錯，否則reject該Error)；opt給了而非一般物件時失敗'invalid opt: must be a readable object'，預設true
 * @param {Boolean} [opt.useSync=false] 輸入是否使用同步函數布林值，預設false
 * @returns {Object|Promise} 若useSync=true回傳回歸結果物件，若useSync=false則回傳Promise，此時若成功則resolve回歸結果物件，若失敗則reject Error；arr非陣列或空陣列丟錯或reject Error('arr is not an effective array')，無任何有效點(含[null]、[undefined]、[{}])丟錯或reject Error('no effective data')
 * @example
 *
 * async function test() {
 *
 *     let arr
 *     let r
 *
 *     arr = [
 *         [50, 3.3], [50, 2.8],
 *         [50, 2.9], [70, 2.3],
 *         [70, 2.6], [70, 2.1],
 *         [80, 2.5], [80, 2.9],
 *         [80, 2.4], [90, 3],
 *         [90, 3.1], [90, 2.8],
 *         [100, 3.3], [100, 3.5],
 *         [100, 3]
 *     ]
 *     r = await regPoly(arr, 2)
 *     console.log(r)
 *     // => {
 *     //   b: 7.960481099654818,
 *     //   m1: -0.15371134020614285,
 *     //   m2: 0.0010756013745701653
 *     // }
 *
 *     arr = [
 *         [50, 3.3], [50, 2.8],
 *         [50, 2.9], [70, 2.3],
 *         [70, 2.6], [70, 2.1],
 *         [80, 2.5], [80, 2.9],
 *         [80, 2.4], [90, 3],
 *         [90, 3.1], [90, 2.8],
 *         [100, 3.3], [100, 3.5],
 *         [100, 3]
 *     ]
 *     r = await regPoly(arr, 3)
 *     console.log(r)
 *     // => {
 *     //   b: 21.051572327842386,
 *     //   m1: -0.7142872117740979,
 *     //   m2: 0.0087657232709057,
 *     //   m3: -0.000034014675054462467
 *     // }
 *
 *     arr = [
 *         [50, 3.3], [50, 2.8],
 *         [50, 2.9], [70, 2.3],
 *         [70, 2.6], [70, 2.1],
 *         [80, 2.5], [80, 2.9],
 *         [80, 2.4], [90, 3],
 *         [90, 3.1], [90, 2.8],
 *         [100, 3.3], [100, 3.5],
 *         [100, 3]
 *     ]
 *     r = await regPoly(arr, 2, { useRegIntercept: false }) //不使用截距, 也就是截距b=0
 *     console.log(r)
 *     // => { b: 0, m1: 0.06524644304242452, m2: -0.00035672260356343373 }
 *
 *     arr = [
 *         [50, 3.3], [50, 2.8],
 *         [50, 2.9], [70, 2.3],
 *         [70, 2.6], [70, 2.1],
 *         [80, 2.5], [80, 2.9],
 *         [80, 2.4], [90, 3],
 *         [90, 3.1], [90, 2.8],
 *         [100, 3.3], [100, 3.5],
 *         [100, 3]
 *     ]
 *     r = await regPoly(arr, 2, { interpX: 80 })
 *     console.log(r)
 *     // => {
 *     //   b: 7.960481099654818,
 *     //   m1: -0.15371134020614285,
 *     //   m2: 0.0010756013745701653,
 *     //   interpX: 80,
 *     //   interpY: 2.5474226804124473
 *     // }
 *
 *     arr = [
 *         [50, 3.3], [50, 2.8],
 *         [50, 2.9], [70, 2.3],
 *         [70, 2.6], [70, 2.1],
 *         [80, 2.5], [80, 2.9],
 *         [80, 2.4], [90, 3],
 *         [90, 3.1], [90, 2.8],
 *         [100, 3.3], [100, 3.5],
 *         [100, 3]
 *     ]
 *     r = await regPoly(arr, 2, { calcR2: true })
 *     console.log(r)
 *     // => {
 *     //   b: 7.960481099654818,
 *     //   m1: -0.15371134020614285,
 *     //   m2: 0.0010756013745701653,
 *     //   r2: 0.6732052768464256
 *     // }
 *
 *     arr = [
 *         [50, 3.3], [50, 2.8],
 *         [50, 2.9], [70, 2.3],
 *         [70, 2.6], [70, 2.1],
 *         [80, 2.5], [80, 2.9],
 *         [80, 2.4], [90, 3],
 *         [90, 3.1], [90, 2.8],
 *         [100, 3.3], [100, 3.5],
 *         [100, 3]
 *     ]
 *     r = regPoly(arr, 2, { useSync: true }) //使用同步函數(sync)
 *     console.log(r)
 *     // => {
 *     //   b: 7.960481099654818,
 *     //   m1: -0.15371134020614285,
 *     //   m2: 0.0010756013745701653
 *     // }
 *
 *     arr = [
 *         [1, 2.5],
 *         [2.5, 1.1],
 *         [4, 0.5],
 *     ]
 *     r = await regPoly(arr, 1)
 *     console.log(r)
 *     // => { b: 3.0333333333333314, m1: -0.666666666666666 }
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
function regPoly(arr, degree, opt = {}) {

    //rd, opt之讀取(V4: 只讀自有屬性; 不可讀或非一般物件之opt, 寬鬆鍵視為未給、嚴格鍵拋'invalid opt: must be a readable object'; 鍵讀取拋錯者寬鬆鍵亦視為未給)
    let rd = getOptReader('w-statistic regPoly', opt)

    //interpX, 非有效數字(含±Infinity)視為未給
    let interpX = rd.num('interpX', null, {}, 'a number')

    //calcR2
    let calcR2 = rd('calcR2', false, isbol, 'a boolean', 'false')

    //useSync
    let useSync = rd('useSync', false, isbol, 'a boolean', 'false')

    //嚴格鍵useRegIntercept於_sync內以rd.strict讀, 失敗依useSync之通道: 丟錯或reject

    //_sync
    let _sync = () => {

        //useRegIntercept, 是否回歸使用截距: 給了而非布林即拋錯
        let useRegIntercept = rd.strict('useRegIntercept', true, isbol, 'a boolean')

        //check arr, 只檢陣列且非空; 內無有效點者於過濾後報no effective data
        if (!isarr1(arr)) {
            throw new Error(`arr is not an effective array`)
        }

        //check degree, 正整數(安全整數, 可為數字字串)
        if (!iseint(degree, { min: 1 })) {
            throw new Error('invalid degree: must be a positive integer')
        }
        degree = cint(degree)

        //rs
        let rs = []
        each(arr, (v) => {
            if (!isArr(v)) { //列須為陣列, 字串等可用索引取得內容者亦不得當成點
                return
            }
            let x = get(v, 0)
            let y = get(v, 1)
            if (isenum(x) && isenum(y)) { //只取有限數值, 任一為±Infinity或非數值則該點不計入
                rs.push([Number(x), Number(y)])
            }
        })
        // console.log('rs', rs)

        //check
        if (size(rs) === 0) {
            throw new Error(`no effective data`)
        }

        //PolynomialRegression
        let x = map(rs, 0)
        let y = map(rs, 1)
        let optPR = {
            interceptAtZero: !useRegIntercept,
        }
        let regression = new PolynomialRegression(x, y, degree, optPR)
        // console.log('regression', regression)
        // console.log('regression.coefficients', regression.coefficients)
        // from 0 to degree, regression.coefficients[0] -> b, regression.coefficients[1] -> m1, regression.coefficients[2] -> m2, ...

        // console.log(regression.predict(80)) // Apply the model to some x value
        // console.log(regression.toString(10)) // Prints a human-readable version of the function.
        // console.log(regression.toLaTeX())
        // console.log(regression.score(x, y))

        //r
        let r = {}
        if (useRegIntercept) {
            each(regression.coefficients, (v, k) => {
                if (k === 0) {
                    r['b'] = v
                }
                else {
                    r[`m${k}`] = v
                }
            })
        }
        else {
            r['b'] = 0
            each(regression.coefficients, (v, k) => {
                r[`m${k + 1}`] = v
            })
        }
        // console.log('r', r)

        //interpX
        if (interpX !== null) {
            let interpY = regression.predict(interpX)
            r.interpX = interpX
            r.interpY = interpY
        }

        //calcR2
        if (calcR2) {
            // let ys = []
            // let yps = []
            // each(rs, ([x, y]) => {
            //     let yp = regression.predict(x)
            //     ys.push(y)
            //     yps.push(yp)
            // })
            // let r2 = ss.rSquared(ys, yps)
            let r2 = ss.rSquared(rs, (x) => regression.predict(x))
            r.r2 = r2
        }

        return r
    }

    //_async
    let _async = async () => {
        let r = null
        try {
            r = _sync()
            if (iseobj(r)) {
                return r
            }
            else {
                return Promise.reject(new Error(`no effective data`))
            }
        }
        catch (err) {
            return Promise.reject(err)
        }
    }

    if (useSync) {
        return _sync()
    }
    else {
        return _async()
    }
}


export default regPoly
