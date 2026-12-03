import { fail, readNums, readOpt } from './core/check.mjs'
import { corrWindows } from './core/corr.mjs'


/**
 * 計算兩序列之滾動皮爾森相關(只用當根及其以前之資料)
 *
 * 第i根 = x與y於近W根(第i − W + 1至i根，含當根)之皮爾森相關，經simple-statistics之sampleCorrelation(先平均再離差之兩段式)計算。
 * 視窗不足W根或視窗內任一方有缺值者為NaN；任一方於視窗內全同者相關無定義，為NaN(判零只認全同，不以帶尺度之容差判定，故大偏移而小變異之序列仍照算)。
 * x、y於每個視窗各先減去視窗之首值(大偏移而小變異時平均之捨入不使離差失真，如1 + ε)、再以2之冪縮放(精確、不改變相關係數)後才計算，極大(如1e200)或極小(如1e-200)之量級不溢位或下溢；結果夾於[−1, 1]。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：x、y之非有效數字(null、標記字串、NaN、±Infinity等)視為缺值NaN並保留位置，數字字串轉數值後使用。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-rolling.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} x 輸入序列陣列
 * @param {Array} y 輸入序列陣列，與x等長
 * @param {Object} [opt={}] 輸入設定物件，預設{}
 * @param {Integer} [opt.window=42] 輸入視窗根數，>= 2之整數，非預期之輸入改用預設(調校值，opt.debug為true時警告)，預設42
 * @returns {Array} 回傳相關陣列(−1至1；不可算者NaN)
 * @example
 *
 * console.log(rollingCorr([1, 2, 3, 4, 5], [2, 4, 6, 8, 11], { window: 3 }))
 * // => [ NaN, NaN, 1, 1, 0.9933992677987827 ]
 *
 * console.log(rollingCorr([1, 1, 1, 2], [1, 2, 3, 4], { window: 3 }))
 * // => [ NaN, NaN, NaN, 0.8660254037844385 ] (前一視窗之x全同)
 *
 */
function rollingCorr(x, y, opt) {
    let a = readNums(x, 'x')
    let b = readNums(y, 'y')
    if (b.length !== a.length) {
        throw fail('y', 'an array with the same length as x')
    }
    let rd = readOpt('rollingCorr', opt)
    let W = rd.int('window', 42, { min: 2 }, 'an integer of at least 2')
    return corrWindows(a, b, W)
}


export default rollingCorr
