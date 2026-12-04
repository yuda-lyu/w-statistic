import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'
import size from 'lodash-es/size.js'
import isenum from 'wsemi/src/isenum.mjs'
import isbol from 'wsemi/src/isbol.mjs'
import iseobj from 'wsemi/src/iseobj.mjs'
import isearr from 'wsemi/src/isearr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import ss from './simpleStatistics.mjs'


/**
 * 針對x,y數據進行線性回歸(y=mx+b)
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/regLine.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，點內x或y為±Infinity(含'Infinity'、'1e400'等字串)或非數值者，該點不計入
 * @param {Object} [opt={}] 輸入設定物件，預設{}；不可讀(如已撤銷之Proxy)或非一般物件之opt失敗'invalid opt: must be a readable object'；只讀自有屬性，其餘寬鬆鍵讀取拋錯視為未給
 * @param {Number} [opt.interpX=null] 輸入經由回歸結果內插指定x值數字，±Infinity視為未給，預設null
 * @param {Boolean} [opt.calcR2=false] 輸入是否計算r2值布林值，預設false
 * @param {Boolean} [opt.useRegIntercept=true] 輸入是否回歸使用截距布林值(決定擬合定義)，undefined、null為未給而用預設true，給了而非布林時失敗'invalid opt.useRegIntercept: must be a boolean'(同步版丟錯，否則reject該訊息字串)；opt給了而非一般物件時失敗'invalid opt: must be a readable object'，預設true
 * @param {Boolean} [opt.useSync=false] 輸入是否使用同步函數布林值，預設false
 * @returns {Object|Promise} 若useSync=true回傳回歸結果物件，若useSync=false則回傳Promise，此時若成功則resolve回歸結果物件，若失敗則reject錯誤訊息；arr非有效陣列(含空陣列)丟錯或reject'arr is not an effective array'，無任何有效點丟錯或reject'no effective data'
 * @example
 *
 * async function test() {
 *
 *     let arr
 *     let r
 *
 *     arr = [
 *         [1, 2.5],
 *         [2.5, 1.1],
 *         [4, 0.5],
 *     ]
 *     r = await regLine(arr)
 *     console.log(r)
 *     // => { m: -0.6666666666666664, b: 3.0333333333333323 }
 *
 *     arr = [
 *         [1, 0.5],
 *         [2.5, 1.1],
 *         [4, 2.5],
 *     ]
 *     r = await regLine(arr)
 *     console.log(r)
 *     // => { m: 0.666666666666667, b: -0.3000000000000007 }
 *
 *     arr = [
 *         [1, 0.5],
 *         [2.5, 1.1],
 *         [4, 2.5],
 *     ]
 *     r = await regLine(arr, { useRegIntercept: false }) //不使用截距, 也就是截距=0
 *     console.log(r)
 *     // => { m: 0.5698924731182796, b: 0 }
 *
 *     arr = [
 *         [1, 2.5],
 *         [2.5, 1.1],
 *         [4, 0.5],
 *     ]
 *     r = await regLine(arr, { interpX: 2 })
 *     console.log(r)
 *     // => {
 *     //   m: -0.6666666666666664,
 *     //   b: 3.0333333333333323,
 *     //   interpY: 1.6999999999999995
 *     // }
 *
 *     arr = [
 *         [1, 2.5],
 *         [2.5, 1.1],
 *         [4, 0.5],
 *     ]
 *     r = await regLine(arr, { calcR2: true })
 *     console.log(r)
 *     // => {
 *     //   m: -0.6666666666666664,
 *     //   b: 3.0333333333333323,
 *     //   r2: 0.949367088607595
 *     // }
 *
 *     arr = [
 *         [1, 2.5],
 *         [2.5, 1.1],
 *         [4, 0.5],
 *     ]
 *     r = regLine(arr, { useSync: true }) //使用同步函數(sync)
 *     console.log(r)
 *     // => { m: -0.6666666666666664, b: 3.0333333333333323 }
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
function regLine(arr, opt = {}) {

    //rd, opt之讀取(V4: 只讀自有屬性; 不可讀或非一般物件之opt, 寬鬆鍵視為未給、嚴格鍵拋'invalid opt: must be a readable object'; 鍵讀取拋錯者寬鬆鍵亦視為未給)
    let rd = getOptReader('w-statistic regLine', opt)

    //interpX
    let interpX = rd.read('interpX')
    if (!isenum(interpX)) { //非有限數值(含±Infinity)視為未給
        interpX = null
    }

    //calcR2
    let calcR2 = rd.read('calcR2')
    if (!isbol(calcR2)) {
        calcR2 = false
    }

    //useSync
    let useSync = rd.read('useSync')
    if (!isbol(useSync)) {
        useSync = false
    }

    //嚴格鍵useRegIntercept於_sync內以rd.strict讀, 失敗依useSync之通道: 丟錯或reject

    //_sync
    let _sync = () => {

        //useRegIntercept, 是否回歸使用截距: 給了而非布林即拋錯
        let useRegIntercept = rd.strict('useRegIntercept', true, isbol, 'a boolean')

        //check arr
        if (!isearr(arr)) {
            throw new Error(`arr is not an effective array`)
        }

        //rs
        let rs = []
        each(arr, (v) => {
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

        //r
        let r = null

        //useRegIntercept
        if (!useRegIntercept) {

            //無截距算斜率m
            let sumx2 = 0
            let sumxy = 0
            each(rs, (v) => {
                sumx2 += v[0] ** 2
                sumxy += v[0] * v[1]
            })
            let m = null
            if (sumx2 !== 0) {
                m = sumxy / sumx2
            }
            r = {
                m,
                b: 0,
            }
            // console.log('r(no b)', r)

        }
        else {

            //linearRegression
            r = ss.linearRegression(rs)
            // console.log('r', r)

        }

        //interpX
        if (isenum(interpX)) {
            interpX = Number(interpX)
            let interpY = ss.linearRegressionLine(r)(interpX)
            r.interpY = interpY
        }

        //calcR2
        if (calcR2) {
            let r2 = ss.rSquared(rs, (x) => ss.linearRegressionLine(r)(x))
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
                return Promise.reject(`no effective data`)
            }
        }
        catch (err) {
            console.log(err)
            return Promise.reject(err.message)
        }
    }

    if (useSync) {
        return _sync()
    }
    else {
        return _async()
    }
}


export default regLine
