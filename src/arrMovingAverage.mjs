import get from 'lodash-es/get.js'
import each from 'lodash-es/each.js'
import size from 'lodash-es/size.js'
import cloneDeep from 'lodash-es/cloneDeep.js'
import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import arrAverage from './arrAverage.mjs'


/**
 * 計算陣列內有效數字之移動平均值
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrMovingAverage.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入視窗之平均；mode為EMA時，非有效數字(含±Infinity)不入遞推，以第一個有效點為種子，其後之無效點輸出沿用前一點之EMA，第一個有效點之前尚無有效觀測故輸出null(全部無效則全為null，同PMA、SMA視窗內無有效值時之null)，輸出長度恆等於輸入長度且自第一個有效點起皆為有限數
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {String} [opt.mode='PMA'] 輸入移動平均模式字串，可選'PMA'(前後各取點之置中平均)、'SMA'(取當前點與其前點之簡單平均)、'EMA'(指數移動平均，以selectCountHalf為期數N，權重alpha=2/(N+1))，決定平均之定義(嚴格鍵)：undefined、null為未給而用'PMA'，給了而非此三者時拋錯invalid opt.mode: must be one of 'PMA', 'SMA', 'EMA'，預設'PMA'
 * @param {Integer} [opt.selectCountHalf=2] 輸入視窗點數整數(可為數字字串)：PMA為上下各取之點數(>= 0，總取點數2*selectCountHalf+1)，SMA為含當前點之取點數、EMA為期數N(>= 1)；決定輸出之口徑(嚴格鍵)：undefined、null為未給而用預設2，其餘給了而無效時拋錯invalid opt.selectCountHalf: must be a non-negative integer(PMA)或must be a positive integer(SMA、EMA)；給了selectCount之PMA亦檢查本鍵，預設2(PMA取5點)
 * @param {Integer} [opt.selectCount] 輸入總取點數正整數(可為數字字串)，僅mode為PMA時使用，有給時優先於selectCountHalf；奇數N前後各取(N-1)/2點，偶數N前取N/2點、後取N/2-1點(同MATLAB movmean之偶數窗慣例)，邊界處截斷後以實際點數平均；決定輸出之口徑(嚴格鍵)：undefined、null為未給，其餘給了而無效時拋錯invalid opt.selectCount: must be a positive integer(SMA、EMA亦檢查)
 * @returns {Array} 回傳移動平均值陣列(長度恆等於arr之長度)，arr非陣列或空陣列回傳空陣列[](opt之檢查在此之前)；PMA、SMA視窗內無有效數字之點為null，EMA第一個有效點之前之點為null
 * @example
 *
 * let arr
 *
 * arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 * console.log(arrMovingAverage(arr))
 * // => [
 * //                   -2.5,                   -2,
 * //                  -1.75,                -1.42,
 * //    -0.9399999999999998, -0.44000000000000006,
 * //   -0.24000000000000005,                -0.02,
 * //                   0.02,                 0.24,
 * //    0.44000000000000006,   0.9400000000000001,
 * //                   1.42,                  5.9,
 * //                  7.125,    9.166666666666666,
 * //                   12.5
 * // ]
 *
 * arr = ['abc', '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 * console.log(arrMovingAverage(arr, { selectCountHalf: 1 }))
 * // => [
 * //   0,
 * //   0,
 * //   0.03333333333333333,
 * //   0.06666666666666667,
 * //   0.39999999999999997,
 * //   0.7000000000000001,
 * //   1.5,
 * //   2,
 * //   9.166666666666666,
 * //   12.5,
 * //   22.5
 * // ]
 *
 * arr = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]
 * console.log(arrMovingAverage(arr, { selectCount: 4 }))
 * // => [
 * //   1.5, 2, 2.5, 3.5,
 * //   4.5, 5.5, 6.5, 7.5,
 * //   8.5, 9
 * // ]
 *
 * arr = [10, 12, 'abc', 13, 12]
 * console.log(arrMovingAverage(arr, { mode: 'EMA', selectCountHalf: 2 }))
 * // => [
 * //   10,
 * //   11.333333333333334,
 * //   11.333333333333334, (非有效數字'abc'不入計算, 沿用前一點)
 * //   12.444444444444445,
 * //   12.148148148148147
 * // ]
 *
 * arr = ['x', null, 12, 'z', 11]
 * console.log(arrMovingAverage(arr, { mode: 'EMA', selectCountHalf: 2 }))
 * // => [
 * //   null, (尚無有效觀測, EMA無定義)
 * //   null,
 * //   12, (第一個有效點為種子)
 * //   12, (非有效數字'z'不入計算, 沿用前一點)
 * //   11.333333333333334
 * // ]
 *
 * arr = [10, 12, 'abc', null, Infinity, 13, '-']
 * console.log(arrMovingAverage(arr, { mode: 'EMA', selectCountHalf: 2 }))
 * // => [
 * //   10,
 * //   11.333333333333334,
 * //   11.333333333333334,
 * //   11.333333333333334,
 * //   11.333333333333334,
 * //   12.444444444444445,
 * //   12.444444444444445
 * // ]
 *
 */
function arrMovingAverage(arr, opt = {}) {

    //rd, 決定視窗(期數)之鍵為嚴格鍵(決定輸出之口徑, 給了而無效即拋錯, 先於資料之檢查); opt給了而非一般物件即拋錯
    let rd = getOptReader('w-statistic arrMovingAverage', opt)

    //mode, 決定平均之定義(嚴格鍵): 未給為'PMA', 給了而非三者之一即拋錯
    let mode = rd.strict('mode', 'PMA', (v) => v === 'PMA' || v === 'SMA' || v === 'EMA', `one of 'PMA', 'SMA', 'EMA'`)

    //selectCountHalf, PMA為左右各取之點數(0即只取當前點); SMA之取點數與EMA之期數至少為1(0點無平均, alpha=2/(0+1)=2不是平滑係數)
    let isPMA = mode === 'PMA'
    let selectCountHalf = rd.strictInt('selectCountHalf', 2, { min: isPMA ? 0 : 1 }, isPMA ? 'a non-negative integer' : 'a positive integer')

    //selectCount, 僅PMA使用, 為總取點數, 有給時優先於selectCountHalf
    let selectCount = rd.strictInt('selectCount', null, { min: 1 }, 'a positive integer')
    let useSelectCount = selectCount !== null

    //check
    if (!isarr(arr)) {
        return []
    }
    if (size(arr) === 0) {
        return []
    }

    //n
    let n = size(arr)

    //check
    if (n === 0) {
        return []
    }

    //rs
    let rs = cloneDeep(arr)

    //arrAverage
    each(arr, (v, k) => {

        let r = 0
        if (mode === 'PMA') {

            //nBefore, nAfter, 以selectCount取點時: 奇數前後各(N-1)/2點, 偶數前取N/2點、後取N/2-1點
            let nBefore = selectCountHalf
            let nAfter = selectCountHalf
            if (useSelectCount) {
                nBefore = Math.floor(selectCount / 2)
                nAfter = selectCount - 1 - nBefore
            }

            //kStart, kEnd
            let kStart = k - nBefore
            kStart = Math.max(kStart, 0)
            kStart = Math.min(kStart, n - 1)
            let kEnd = Math.max(k + nAfter, 0)
            kEnd = Math.max(kEnd, 0)
            kEnd = Math.min(kEnd, n - 1)
            // console.log('mode', mode)
            // console.log('kStart', kStart)
            // console.log('kEnd', kEnd)

            //arrt
            let arrt = []
            for (let i = kStart; i <= kEnd; i++) {
                arrt.push(arr[i])
            }

            //arrAverage
            r = arrAverage(arrt)
            // console.log(k, kStart, kEnd, 'arrt', arrt, 'avg', r)

        }
        else if (mode === 'SMA') {

            //kStart, kEnd
            let kStart = k - (selectCountHalf - 1) //-1是因為selectCountHalf要把當前點也算進去
            kStart = Math.max(kStart, 0)
            kStart = Math.min(kStart, n - 1)
            let kEnd = k
            // console.log('mode', mode)
            // console.log('kStart', kStart)
            // console.log('kEnd', kEnd)

            //arrt
            let arrt = []
            for (let i = kStart; i <= kEnd; i++) {
                arrt.push(arr[i])
            }
            // console.log('size(arrt)', size(arrt))

            //arrAverage
            r = arrAverage(arrt)
            // console.log(k, kStart, kEnd, 'arrt', arrt, 'SMA', r)

        }
        else if (mode === 'EMA') {

            //前個ema, 為null表示尚無有效觀測(第一個有效點之前, 含首點), 其後各點必為有限數值(無效點沿用前個ema)
            let _ema = (k === 0) ? null : get(rs, k - 1)
            if (isenum(v)) {
                if (_ema === null) {
                    r = Number(v) //第一個有效點為種子
                }
                else {
                    r = (_ema * (selectCountHalf - 1) + Number(v) * 2) / (selectCountHalf + 1)
                }
            }
            else {
                r = _ema //非有效數字(含NaN、±Infinity與非數值)不入計算: 已有種子則沿用前個ema, 尚無種子則為null(無有效觀測, EMA無定義), 輸出長度不變
            }
            // console.log(k, kStart, kEnd, 'arrt', arrt, 'EMA', r)

        }

        //save
        rs[k] = r

    })

    return rs
}


export default arrMovingAverage
