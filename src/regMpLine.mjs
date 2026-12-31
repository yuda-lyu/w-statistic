import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'
import flatten from 'lodash-es/flatten.js'
import range from 'lodash-es/range.js'
import isbol from 'wsemi/src/isbol.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import chkValues from 'wsemi/src/chkValues.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import MLR from 'ml-regression-multivariate-linear'
import tolerancesOf from './core/tolerance.mjs'


//readInterpRow, 一個內插點(各自變數之值): 個數須等於自變數個數nx且皆為有效數字(數字字串轉為數值), 否則回null
let readInterpRow = (v, nx) => {
    let r = chkValues(v, 'N2', 'interpX', { nonEmpty: true })
    if (!r.ok || r.vs.length !== nx) {
        return null
    }
    return r.vs.map((u) => (u === 0 ? 0 : u)) //-0為0
}


//readInterpX, 內插點: 一點[x1,x2,...]或多點[[x1,x2,...],...], 任一元素無效或個數不符者回null(視為未給, 同regLine等之interpX); 回傳為副本
let readInterpX = (v, nx) => {
    let one = readInterpRow(v, nx)
    if (one !== null) {
        return one
    }
    try {
        if (!isearr(v)) {
            return null
        }
        let rows = Array.from(v, (u) => readInterpRow(u, nx))
        return rows.includes(null) ? null : rows
    }
    catch (err) {
        return null //讀取拋錯視為未給
    }
}


/**
 * 針對矩陣X與矩陣Y數據進行多變數線性回歸，單1種y時(y=b+m1*x1+m2*x2+...)，多種y時[ (y1=b1+m11*x1+m12*x2+...), (y2=b2+m21*x1+m22*x2+...),... ]
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/regMpLine.test.js Github}
 * @memberOf w-statistic
 * @param {Array} matX 輸入X二維陣列，為[ [x11,x12,x13,...], [x21,x22,x23,...],... ]；元素不過濾、原樣交第三方(本函數不屬統計類例外之略過範圍)：非數值(含數字字串、null、undefined、布林、物件)時由第三方丟錯'Input data contains non-numeric values'，NaN、±Infinity不報錯而回傳之係數全為NaN，需略過缺值者由呼叫端先過濾整列
 * @param {Array} matY 輸入Y二維陣列，為[ [y11,y12,...], [y21,y22,...],... ]；元素之處置同matX
 * @param {Object} [opt={}] 輸入設定物件，預設{}；不可讀(如已撤銷之Proxy)或非一般物件之opt失敗'invalid opt: must be a readable object'；只讀自有屬性，其餘寬鬆鍵讀取拋錯視為未給
 * @param {Array} [opt.interpX=null] 輸入經由回歸結果內插指定x陣列，為一點[x1,x2,x3,...]或多點[[x1,x2,x3,...],...]，每點之個數須等於matX之欄數且皆為有效數字(可為數字字串)，任一元素無效或個數不符者視為未給(不回傳interpX、interpY；opt.debug為true時警告，每個行程只警告一次)，預設null
 * @param {Boolean} [opt.useRegIntercept=true] 輸入是否回歸使用截距布林值(決定擬合定義)，undefined、null為未給而用預設true，給了而非布林時失敗'invalid opt.useRegIntercept: must be a boolean'(同步版丟錯，否則reject該Error)；opt給了而非一般物件時失敗'invalid opt: must be a readable object'，預設true
 * @param {Boolean} [opt.useSync=false] 輸入是否使用同步函數布林值，預設false
 * @returns {Object|Promise} 若useSync=true回傳回歸結果物件，若useSync=false則回傳Promise，此時若成功則resolve回歸結果物件，若失敗則reject Error；結果物件之tolerances為各自變數之容許值，依matX之欄順序，第j個為1 − R²，R²為第j欄對其餘各欄以最小平方迴歸之判定係數(useRegIntercept為true時該迴歸含截距，為false時不含截距且R²以不減平均之平方和計)，值在0至1之間，愈小則該欄愈能由其餘各欄算得，變異膨脹因子(VIF)為其倒數；可由其餘各欄恰好算得(共線)之欄、全同之欄(有截距時)、全為0之欄皆為0，此時coes不唯一；其餘各欄皆不提供資訊(如只有1欄)者為1；共線欄之數值若帶捨入，且各值之共同偏移遠大於其變動(如100000000.1、100000000.2)，其值為極小之正數而非0，故判斷共線宜用門檻(如小於1e-9)；matX含NaN、±Infinity時全為NaN；本函數不過濾元素(透傳第三方套件，不在統計類例外之元素略過範圍)：matX、matY非有效陣列丟錯或reject Error('matX is not an effective array')等，含非數值元素時由第三方套件丟錯，含NaN、±Infinity時係數為NaN
 * @example
 *
 * async function test() {
 *
 *     let arrX
 *     let arrY
 *     let r
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0],
 *         [2],
 *         [4],
 *         [6],
 *     ]
 *     r = await regMpLine(arrX, arrY)
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515 ],
 *     //     [ -1.4210854715202004e-14 ],
 *     //     [ 3.552713678800501e-15 ]
 *     //   ],
 *     //   m1: 2.0000000000000515,
 *     //   m2: -1.4210854715202004e-14,
 *     //   b: 3.552713678800501e-15,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0, 0],
 *         [2, 4],
 *         [4, 6],
 *         [6, 8],
 *     ]
 *     r = await regMpLine(arrX, arrY)
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515, 3.552713678800501e-14 ],
 *     //     [ -1.4210854715202004e-14, 1.9999999999999716 ],
 *     //     [ 3.552713678800501e-15, 0 ]
 *     //   ],
 *     //   m11: 2.0000000000000515,
 *     //   m21: 3.552713678800501e-14,
 *     //   m12: -1.4210854715202004e-14,
 *     //   m22: 1.9999999999999716,
 *     //   b1: 3.552713678800501e-15,
 *     //   b2: 0,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0, 0, 0],
 *         [2, 4, 3],
 *         [4, 6, 5],
 *         [6, 8, 7],
 *     ]
 *     r = await regMpLine(arrX, arrY)
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515, 3.552713678800501e-14, 1.0000000000000426 ],
 *     //     [ -1.4210854715202004e-14, 1.9999999999999716, 0.9999999999999591 ],
 *     //     [ 3.552713678800501e-15, 0, 7.105427357601002e-15 ]
 *     //   ],
 *     //   m11: 2.0000000000000515,
 *     //   m21: 3.552713678800501e-14,
 *     //   m31: 1.0000000000000426,
 *     //   m12: -1.4210854715202004e-14,
 *     //   m22: 1.9999999999999716,
 *     //   m32: 0.9999999999999591,
 *     //   b1: 3.552713678800501e-15,
 *     //   b2: 0,
 *     //   b3: 7.105427357601002e-15,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0],
 *         [2],
 *         [4],
 *         [6],
 *     ]
 *     r = await regMpLine(arrX, arrY, { useRegIntercept: false }) //不使用截距, 也就是截距b=0
 *     console.log(r)
 *     // => {
 *     //   coes: [ [ 1.9999999999999716 ], [ 1.4210854715202004e-14 ] ],
 *     //   m1: 1.9999999999999716,
 *     //   m2: 1.4210854715202004e-14,
 *     //   b: 0,
 *     //   tolerances: [ 0.01477832512315271, 0.014778325123152707 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0],
 *         [2],
 *         [4],
 *         [6],
 *     ]
 *     r = await regMpLine(arrX, arrY, { interpX: [0, 0] })
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515 ],
 *     //     [ -1.4210854715202004e-14 ],
 *     //     [ 3.552713678800501e-15 ]
 *     //   ],
 *     //   m1: 2.0000000000000515,
 *     //   m2: -1.4210854715202004e-14,
 *     //   b: 3.552713678800501e-15,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ],
 *     //   interpX: [ 0, 0 ],
 *     //   interpY: [ 3.552713678800501e-15 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0],
 *         [2],
 *         [4],
 *         [6],
 *     ]
 *     r = await regMpLine(arrX, arrY, { interpX: [100, 0] })
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515 ],
 *     //     [ -1.4210854715202004e-14 ],
 *     //     [ 3.552713678800501e-15 ]
 *     //   ],
 *     //   m1: 2.0000000000000515,
 *     //   m2: -1.4210854715202004e-14,
 *     //   b: 3.552713678800501e-15,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ],
 *     //   interpX: [ 100, 0 ],
 *     //   interpY: [ 200.00000000000514 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0],
 *         [2],
 *         [4],
 *         [6],
 *     ]
 *     r = await regMpLine(arrX, arrY, { interpX: [0, 100] })
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515 ],
 *     //     [ -1.4210854715202004e-14 ],
 *     //     [ 3.552713678800501e-15 ]
 *     //   ],
 *     //   m1: 2.0000000000000515,
 *     //   m2: -1.4210854715202004e-14,
 *     //   b: 3.552713678800501e-15,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ],
 *     //   interpX: [ 0, 100 ],
 *     //   interpY: [ -1.4175327578413999e-12 ]
 *     // }
 *
 *     arrX = [
 *         [0, 0],
 *         [1, 2],
 *         [2, 3],
 *         [3, 4],
 *     ]
 *     arrY = [
 *         [0],
 *         [2],
 *         [4],
 *         [6],
 *     ]
 *     r = regMpLine(arrX, arrY, { useSync: true }) //使用同步函數(sync)
 *     console.log(r)
 *     // => {
 *     //   coes: [
 *     //     [ 2.0000000000000515 ],
 *     //     [ -1.4210854715202004e-14 ],
 *     //     [ 3.552713678800501e-15 ]
 *     //   ],
 *     //   m1: 2.0000000000000515,
 *     //   m2: -1.4210854715202004e-14,
 *     //   b: 3.552713678800501e-15,
 *     //   tolerances: [ 0.034285714285714294, 0.034285714285714294 ]
 *     // }
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
function regMpLine(matX, matY, opt = {}) {

    //rd, opt之讀取(V4: 只讀自有屬性; 不可讀或非一般物件之opt, 寬鬆鍵視為未給、嚴格鍵拋'invalid opt: must be a readable object'; 鍵讀取拋錯者寬鬆鍵亦視為未給)
    let rd = getOptReader('w-statistic regMpLine', opt)

    //interpX, 自變數個數於擬合後才知, 於_sync內檢測
    let interpX = rd.read('interpX')

    //useSync
    let useSync = rd('useSync', false, isbol, 'a boolean', 'false')

    //嚴格鍵useRegIntercept於_sync內以rd.strict讀, 失敗依useSync之通道: 丟錯或reject

    //_sync
    let _sync = () => {

        //useRegIntercept, 是否回歸使用截距: 給了而非布林即拋錯
        let useRegIntercept = rd.strict('useRegIntercept', true, isbol, 'a boolean')

        //check matX
        if (!isearr(matX)) {
            throw new Error(`matX is not an effective array`)
        }
        let matX0 = get(matX, 0, [])
        if (!isearr(matX0)) {
            throw new Error(`matX[0] is not an effective array`)
        }

        //check matY
        if (!isearr(matY)) {
            throw new Error(`matY is not an effective array`)
        }
        let matY0 = get(matY, 0, [])
        if (!isearr(matY0)) {
            throw new Error(`matY[0] is not an effective array`)
        }

        //MLR
        let optMlr = {
            intercept: useRegIntercept,
        }
        let regression = new MLR(matX, matY, optMlr)
        // console.log('regression', regression)
        // console.log(regression.predict(X)) // Apply the model to X
        // weights: [
        //   [ 0.4367273586800948 ],
        //   [ 1.4356527329046394 ],
        //   [ -0.10327272210504645 ]
        // ],

        //r
        let r = {
            coes: regression.weights,
        }
        if (useRegIntercept) {
            if (regression.outputs === 1) {
                let vs = flatten(regression.weights)
                each(vs, (v, ir) => {
                    if (ir === regression.inputs) {
                        r['b'] = v
                    }
                    else {
                        r[`m${ir + 1}`] = v
                    }
                })
            }
            else {
                each(range(regression.inputs + 1), (ir) => {
                    each(range(regression.outputs), (ic) => {
                        let v = regression.weights[ir][ic]
                        if (ir === regression.inputs) {
                            r[`b${ic + 1}`] = v
                        }
                        else {
                            r[`m${ic + 1}${ir + 1}`] = v
                        }
                    })
                })
            }
        }
        else {
            if (regression.outputs === 1) {
                let vs = flatten(regression.weights)
                each(vs, (v, ir) => {
                    r[`m${ir + 1}`] = v
                })
                r['b'] = 0
            }
            else {
                each(range(regression.inputs), (ir) => { //weights沒有截距列
                    each(range(regression.outputs), (ic) => {
                        r[`m${ic + 1}${ir + 1}`] = regression.weights[ir][ic]
                    })
                })
                each(range(regression.outputs), (ic) => {
                    r[`b${ic + 1}`] = 0
                })
            }
        }
        // console.log('r', r)

        //tolerances, 各自變數之容許值
        r.tolerances = tolerancesOf(matX, regression.inputs, useRegIntercept)

        //interpX, 無效者視為未給(opt.debug為true時警告)
        if (interpX !== undefined && interpX !== null) {
            let xs = readInterpX(interpX, regression.inputs)
            if (xs !== null) {
                r.interpX = xs
                r.interpY = regression.predict(xs)
            }
            else {
                rd.warn('interpX', 'an array of numbers (one per column of matX) or an array of such arrays', 'null')
            }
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


export default regMpLine
