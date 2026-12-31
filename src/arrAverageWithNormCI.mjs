import size from 'lodash-es/size.js'
import isNumber from 'lodash-es/isNumber.js'
import isarr from 'wsemi/src/isarr.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import arrFilterByENum from 'wsemi/src/arrFilterByENum.mjs'
import arrAverage from './arrAverage.mjs'
import arrStd from './arrStd.mjs'
import studentTInv from './studentTInv.mjs'


/**
 * 基於Student-T累加分布之信賴水準(p)以及指定左右單尾條件下，計算樣本平均值之信賴界。Student-T需用於常態分佈樣本。此時左尾代表樣本平均值可小於等於母數平均值，而右尾代表樣本平均值可大於等於母數平均值
 *
 * 三種模式之p皆為信賴水準(例如0.95)，s為樣本標準差(n − 1)，t_q為自由度n − 1之Student-T之q分位(studentTInv)：'two-tailed'回傳[平均 − t_((1 + p) / 2) × s ÷ √n, 平均 + t_((1 + p) / 2) × s ÷ √n](下界在前；兩尾各留(1 − p) ÷ 2)；'upper-tail'回傳平均 + t_p × s ÷ √n；'lower-tail'回傳平均 − t_p × s ÷ √n。故雙尾之信賴水準p之兩界等於單尾之信賴水準(1 + p) ÷ 2之下界與上界；p為0時雙尾兩界皆為平均，p為1時為[-Infinity, Infinity](資料全同、s為0時亦同；p與1之差小於約1e-16者(1 + p) / 2捨入為1，亦同)。單尾之分位為±Infinity(p為0或1)時回傳該方向之±Infinity(資料全同亦然)。
 * 破壞性變更(2026-12-04，規則帳本R16)：修前雙尾誤以p ÷ 2之分位計算，p = 0.95得約5%之窄區間且回傳[上界, 下界]；修前以p = α(如0.05)取得雙尾區間者，改給1 − α(如0.95)並以[下界, 上界]讀取，其值與修前之兩值對調後相同(至捨入)；單尾模式不變。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrAverageWithNormCI.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Number|String} p 輸入信賴水準浮點數(三種模式皆同；雙尾者為兩尾合計之信賴水準)，需為有效數字(有限數或十進位數字字串)且介於0至1之間，否則reject Error('invalid p: must be a number from 0 to 1')(mode無效reject Error("invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'")；訊息不含傳入值)
 * @param {String} mode 輸入檢定模式字串，可選'two-tailed'、'upper-tail'、'lower-tail'，undefined、null為未給而用預設，預設'two-tailed'
 * @returns {Promise} 回傳Promise，resolve信賴界(陣列或數值)：'two-tailed'為[下界, 上界]，'upper-tail'為上界，'lower-tail'為下界；arr非陣列reject Error('arr is not an array')，空陣列reject Error('arr is not an effective array')，無有效數字reject Error('no effective data')，有效數字只有1個reject Error('sigma is not a number')
 * @example
 *
 * async function test() {
 *
 *     let arr
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithNormCI(arr, 0.95))
 *     // => [ 22.51794821345089, 43.84568815018547 ]
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithNormCI(arr, 0.95, 'upper-tail'))
 *     // => 41.85625495776645
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithNormCI(arr, 0.95, 'lower-tail'))
 *     // => 24.507381405869904
 *
 *     arr = [18.7261764705882, 18.6629411764705, 19.3983050847457, 18.5099999999999, 18.9986446886446, 18.9083937823834, 19.1957837837837, 19.0423529411764, 19.2320588235294, 18.8526470588235, 18.7982198952879, 19.0423529411764, 19.075, 18.945238095238, 20.6691240875912]
 *     console.log(await arrAverageWithNormCI(arr, 0.95, 'upper-tail'))
 *     // => 19.297020890880212
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithNormCI(arr, 0.25))
 *     // => [ 31.614124697938454, 34.74951166569791 ]
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithNormCI(arr, 0.5))
 *     // => [ 29.832518451526187, 36.53111791211017 ]
 *
 *     arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
 *     console.log(await arrAverageWithNormCI(arr, 0.75))
 *     // => [ 27.336891234600518, 39.026745129035845 ]
 *
 *     arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 *     console.log(await arrAverageWithNormCI(arr, 0.50))
 *     // => [ 0.4299331599212357, 2.5700668400787645 ]
 *
 *     arr = ['abc', '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
 *     console.log(await arrAverageWithNormCI(arr, 0.50))
 *     // => [ 1.5883177135228952, 5.011682286477105 ]
 *
 *     arr = [1.2, 2.4, 1.3, 1.3, 0.0, 1.0, 1.8, 0.8, 4.6, 1.4] //Student之睡眠資料(R之sleep)兩藥之差，R之t.test得95%區間[0.7001142, 2.4598858]
 *     console.log(await arrAverageWithNormCI(arr, 0.95))
 *     // => [ 0.7001142385042536, 2.4598857614957463 ]
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function arrAverageWithNormCI(arr, p, mode = 'two-tailed') {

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

    //rs, 只取有限數值, ±Infinity與非數值同樣排除
    let rs = arrFilterByENum(arr)

    //n
    let n = size(rs)

    //check
    if (n === 0) {
        return Promise.reject(new Error(`no effective data`))
    }

    //avg, sigma
    let avg = arrAverage(arr)
    let sigma = arrStd(arr) //sigma為樣本標準差(用n-1)

    //check avg
    if (!isNumber(avg)) {
        return Promise.reject(new Error('avg is not a number'))
    }

    //check sigma
    if (!isNumber(sigma)) {
        return Promise.reject(new Error('sigma is not a number'))
    }

    //halfOf, 半寬 t × s ÷ √n; 分位為±Infinity(p為0或1, 或(1 + p) / 2捨入為1)時取分位本身, 免全同資料(sigma為0)之Infinity × 0得NaN(單尾與雙尾同)
    let halfOf = (tav) => (Number.isFinite(tav) ? tav * sigma / Math.sqrt(n) : tav)

    //r
    let r = null
    if (mode === 'upper-tail' || mode === 'lower-tail') {
        //upper-tail: 右單尾
        //lower-tail: 左單尾

        //tav
        let tav = await studentTInv(n, p) //單尾

        //r
        if (mode === 'upper-tail') {
            r = avg + halfOf(tav)
        }
        else { //左單尾
            r = avg - halfOf(tav)
        }

    }
    else if (mode === 'two-tailed') {
        //雙尾: two-tailed

        //tav, 雙尾信賴水準p之分位為(1 + p) / 2(兩尾各留(1 - p) / 2); 修前誤取p / 2, 使p = 0.95得約5%之窄區間且上下界顛倒(規則帳本R16)
        let tav = await studentTInv(n, (1 + p) / 2) //雙尾

        //h, 半寬
        let h = halfOf(tav)

        //r, [下界, 上界]
        r = [avg - h, avg + h]

    }

    return r
}


export default arrAverageWithNormCI
