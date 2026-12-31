import size from 'lodash-es/size.js'
import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import arrFilterByEPnumAndToLog from './_arrFilterByEPnumAndToLog.mjs'
import arrAverageWithNormCI from './arrAverageWithNormCI.mjs'


/**
 * 基於Student-T累加分布之信賴水準(p)以及指定左右單尾條件下，計算樣本平均值。Student-T需用於常態分佈樣本，故數據是取log後為常態分佈才能以此計算，而於取log後座標算出樣本平均值，會再取其指數(exp)值回傳。此時左尾代表樣本平均值可小於等於母數平均值，而右尾代表樣本平均值可大於等於母數平均值
 *
 * 取log後交arrAverageWithNormCI計算再取exp，故p之語意同之(三種模式皆為信賴水準)：'two-tailed'回傳[下界, 上界](log座標之t區間之兩界之exp)，'upper-tail'回傳上界，'lower-tail'回傳下界；p為1時雙尾為[0, Infinity]。
 * 破壞性變更(2026-12-04，規則帳本R16)：隨arrAverageWithNormCI之修正，修前雙尾以p ÷ 2之分位計算(p = 0.95得約5%之窄區間且回傳[上界, 下界])；修前以p = α取得雙尾區間者改給1 − α並以[下界, 上界]讀取；單尾模式不變。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrAverageWithLogNormCI.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Number|String} p 輸入信賴水準浮點數(三種模式皆同；雙尾者為兩尾合計之信賴水準)，需為有效數字(有限數或十進位數字字串)且介於0至1之間，否則reject Error('invalid p: must be a number from 0 to 1')(mode無效reject Error("invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'")；訊息不含傳入值)；單尾之p為0或1時界取exp(±Infinity)即Infinity或0(資料全同亦然)
 * @param {String} mode 輸入檢定模式字串，可選'two-tailed'、'upper-tail'、'lower-tail'，undefined、null為未給而用預設，預設'two-tailed'
 * @returns {Promise} 回傳Promise，resolve信賴界(陣列或數值)：'two-tailed'為[下界, 上界]，'upper-tail'為上界，'lower-tail'為下界；arr非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無大於0之有效數字reject Error('no effective data')，大於0之有效數字只有1個reject Error('sigma is not a number')
 * @example
 *
 * async function test() {
 *
 *     let arr
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.95))
 *     // => [ 16.13044434576755, 45.87192611134671 ]
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.95, 'upper-tail'))
 *     // => 41.610938902127394
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.95, 'lower-tail'))
 *     // => 17.782212338746568
 *
 *     arr = [18.7261764705882, 18.6629411764705, 19.3983050847457, 18.5099999999999, 18.9986446886446, 18.9083937823834, 19.1957837837837, 19.0423529411764, 19.2320588235294, 18.8526470588235, 18.7982198952879, 19.0423529411764, 19.075, 18.945238095238, 20.6691240875912]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.95, 'upper-tail'))
 *     // => 19.28628574730297
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.25))
 *     // => [ 25.190264640613567, 29.373829998564737 ]
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.5))
 *     // => [ 23.084277065874097, 32.05361593350904 ]
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithLogNormCI(arr, 0.75))
 *     // => [ 20.42696800987406, 36.223415575653085 ]
 *
 *     arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 *     console.log(await arrAverageWithLogNormCI(arr, 0.50))
 *     // => [ 0.6249032382061773, 1.7639684225556826 ]
 *
 *     arr = ['abc', '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 *     console.log(await arrAverageWithLogNormCI(arr, 0.50))
 *     // => [ 0.6249032382061773, 1.7639684225556826 ]
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function arrAverageWithLogNormCI(arr, p, mode = 'two-tailed') {

    //check arr
    if (!isarr(arr)) {
        return Promise.reject(new Error('arr is not an array'))
    }
    if (size(arr) === 0) {
        return Promise.reject(new Error('arr is not an effective array'))
    }

    //check p, 機率類參數: 有效數字且在0~1
    if (!isenum(p, { use: 'ratio' })) {
        return Promise.reject(new Error('invalid p: must be a number from 0 to 1'))
    }
    p = Number(p)

    //check mode, 決定信賴界之模式(帶預設之位置參數): 未給(含null)用預設'two-tailed', 給了而無效即拋錯
    if (mode === null) {
        mode = 'two-tailed'
    }
    if (mode !== 'two-tailed' && mode !== 'upper-tail' && mode !== 'lower-tail') {
        return Promise.reject(new Error(`invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'`))
    }

    //取大於0之有限數值並取log, ±Infinity與非數值同樣排除
    let rs = arrFilterByEPnumAndToLog(arr)
    // console.log('arrFilterByEPnumAndToLog', rs)

    //n
    let n = size(rs)

    //check
    if (n === 0) {
        return Promise.reject(new Error(`no effective data`))
    }

    //arrAverageWithNormCI
    let r = await arrAverageWithNormCI(rs, p, mode)
    // console.log('arrAverageWithNormCI', r)

    //exp
    if (isarr(r)) {
        r = [
            Math.exp(r[0]),
            Math.exp(r[1]),
        ]
    }
    else {
        r = Math.exp(r)
    }

    return r
}


export default arrAverageWithLogNormCI
