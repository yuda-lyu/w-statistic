import isbol from 'wsemi/src/isbol.mjs'
import { fail, readNums, readOpt } from './core/check.mjs'
import { residWindows } from './core/resid.mjs'


/**
 * 計算滾動最小平方直線之殘差(只用當根及其以前之資料)
 *
 * 第i根 = y[i] − (a + b·x[i])，其中直線y = a + b·x為x與y於近W根(第i − W + 1至i根，含當根)之最小平方迴歸。
 * 引數次序依迴歸之慣例：被解釋量y(取殘差者)在前、解釋量x在後，與對稱之rollingCorr(x, y)之次序相反；照rollingCorr之(x, y)寫法呼叫rollingResid，得到的是反向迴歸(x對y)之殘差。
 * 用途為扣除另一量之線性部分後之剩餘，例如檢驗某量是否只是另一量之換寫(殘差相對於y之離散很小者，y大致可由x線性決定)。視窗以根數計，與序列之時間基底無關，任何週期之序列皆可直接用。
 * 視窗不足W根、視窗內任一對(x, y)有缺值、或x於視窗內全同者為NaN(判零只認全同，不以帶尺度之容差判定)；y於視窗內全同者殘差為0；W = 2時直線通過兩點，殘差恆為0(兩點之x相同者為NaN)。
 * W <= 4096且視窗內之值皆為0或絕對值在[2^−200, 2^200]者為O(n)(與視窗長度無關)，算法同rollingCorr：序列切成長W之區塊，視窗之五個和(離差和、平方和、乘積和)由前一區塊之後綴與本區塊之前綴相加(以雙倍精度累加)，只做加入、不自累加和移出舊值，故移出視窗之離群值不留下相消之誤差；累加以區塊首值(必在視窗內)為原點，大偏移而小變異(如1e12加上微小變動)時平均之捨入不使離差失真；斜率之分子分母與當根之離差皆於雙倍精度相消。
 * 其餘之視窗(W > 4096，或含如1e300、1e-300、次正規數之值)逐窗直算(減首值〔相減溢位時不平移〕、2之冪縮放、交simple-statistics之sum補償加總之修正兩段式)，故極大或極小之量級不溢位或下溢(量級混雜至浮點極限時最小之項仍可失去)；大視窗之直算為O(n·W)。
 * 殘差為差值：y與a + b·x相近時，其絕對誤差約為機器精度乘以視窗內y之離差(完全落在直線上之資料得恰為0或機器精度量級之值，非恆為0)；截距(opt.calcFit)於x遠離0時為相消之量，其絕對誤差約為機器精度乘以斜率與視窗內x平均之積；斜率之真值超出雙精度範圍時為±Infinity(截距仍以y之平均減斜率與x平均之積求之，該積可表示者截距為有限)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：x、y之非有效數字(null、標記字串、NaN、±Infinity等)視為缺值NaN並保留位置，數字字串轉數值後使用。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-rollingResid.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} y 輸入序列陣列，取殘差之量
 * @param {Array} x 輸入序列陣列，與y等長，被扣除其線性部分之量
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.window=180] 輸入視窗根數，>= 2之整數(可為數字字串)，決定輸出之口徑(嚴格鍵)：undefined、null為未給而用預設180，其餘給了而無效時拋錯invalid opt.window: must be an integer of at least 2，預設180
 * @param {Boolean} [opt.calcFit=false] 輸入是否同時回傳各視窗之斜率與截距布林值，決定回傳之形(嚴格鍵)：undefined、null為未給而用預設false，給了而非布林時拋錯invalid opt.calcFit: must be a boolean，預設false
 * @returns {Array|Object} calcFit為false回傳殘差陣列；為true回傳{ resid, slope, intercept }，三者皆為陣列且與y等長，各視窗之直線y = intercept + slope·x，可算之根相同(不可算者皆NaN)
 * @example
 *
 * console.log(rollingResid([2, 4, 5, 4, 5], [1, 2, 3, 4, 5], { window: 3 }))
 * // => [ NaN, NaN, -0.16666666666666666, -0.3333333333333333, 0.3333333333333333 ]
 *
 * console.log(rollingResid([2, 4, 5, 4, 5], [1, 2, 3, 4, 5], { window: 5, calcFit: true }))
 * // => {
 * //   resid: [ NaN, NaN, NaN, NaN, -0.2 ],
 * //   slope: [ NaN, NaN, NaN, NaN, 0.6 ],
 * //   intercept: [ NaN, NaN, NaN, NaN, 2.2 ]
 * // }
 *
 * console.log(rollingResid([1, 3, null, 4, 6, 9], [1, 2, 3, 4, 5, 6], { window: 3 }))
 * // => [ NaN, NaN, NaN, NaN, NaN, 0.16666666666666666 ] (含缺值之視窗為NaN)
 *
 * console.log(rollingResid([3, 5, 1, 7], [2, 2, 2, 4], { window: 3 }))
 * // => [ NaN, NaN, NaN, 0 ] (第三根之視窗x全同為NaN；第四根之視窗x為2、2、4，直線恰通過(2, 3)與(4, 7)，當根殘差為0)
 *
 */
function rollingResid(y, x, opt) {
    let b = readNums(y, 'y')
    let a = readNums(x, 'x')
    if (a.length !== b.length) {
        throw fail('x', 'an array with the same length as y')
    }
    let rd = readOpt('rollingResid', opt)
    let W = rd.strictInt('window', 180, { min: 2 }, 'an integer of at least 2')
    let calcFit = rd.strict('calcFit', false, isbol, 'a boolean')
    let r = residWindows(b, a, W, calcFit)
    if (calcFit) {
        return { resid: r.resid, slope: r.slope, intercept: r.intercept }
    }
    return r.resid
}


export default rollingResid
