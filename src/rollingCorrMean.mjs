import { fail, readNums, readList, readOpt } from './core/check.mjs'
import { corrWindows } from './core/corr.mjs'


/**
 * 計算多個序列各自與y之滾動皮爾森相關之平均(只用當根及其以前之資料)
 *
 * 第i根 = (Σ_k rollingCorr(xs[k], y)[i]) ÷ K；任一個不可算者該根為NaN。各相關之算法同rollingCorr。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：xs之各序列與y之非有效數字視為缺值NaN並保留位置。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-rolling.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} xs 輸入K條序列之陣列(各與y等長，K >= 1)
 * @param {Array} y 輸入序列陣列
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.window=42] 輸入視窗根數，>= 2之整數(可為數字字串)，決定輸出之口徑(嚴格鍵)：undefined、null為未給而用預設42，其餘給了而無效時拋錯invalid opt.window: must be an integer of at least 2，預設42
 * @returns {Array} 回傳相關之平均陣列(不可算者NaN)
 * @example
 *
 * console.log(rollingCorrMean([[1, 2, 3, 4], [4, 3, 2, 1]], [1, 2, 3, 4], { window: 4 }))
 * // => [ NaN, NaN, NaN, 0 ]
 *
 */
function rollingCorrMean(xs, y, opt) {
    let b = readNums(y, 'y')
    let L = readList(xs, 'xs')
    if (L.n < 1) {
        throw fail('xs', 'a non-empty array of arrays with the same length as y')
    }
    let X = []
    for (let k = 0; k < L.n; k++) {
        let a = readNums(L.at(k), `xs[${k}]`)
        if (a.length !== b.length) {
            throw fail(`xs[${k}]`, 'an array with the same length as y')
        }
        X.push(a)
    }
    let rd = readOpt('rollingCorrMean', opt)
    let W = rd.strictInt('window', 42, { min: 2 }, 'an integer of at least 2')
    let R = X.map((a) => corrWindows(a, b, W))
    let out = new Array(b.length).fill(NaN)
    for (let i = 0; i < b.length; i++) {
        let s = 0
        let ok = true
        for (let r of R) {
            if (Number.isNaN(r[i])) {
                ok = false
                break
            }
            s += r[i]
        }
        if (ok) {
            out[i] = s / R.length
        }
    }
    return out
}


export default rollingCorrMean
