import jstat from 'jstat'
import { fail, readNums, readNonNegInts, readOpt, readOptArr } from './core/check.mjs'


//percentileOfScore, jStat 之 percentileOfScore(arr, score, kind): kind 'strict' 為 arr 中 < score 之比例, 其餘為 <= score 之比例
let percentileOfScore = jstat.jStat.percentileOfScore


/**
 * 計算滾動位階(只用當根及其以前之資料)
 *
 * 第i根之位階 = 當根之值於「同相位之前W個有效值(不含當根)」中之位置，值域0至1：
 * ties為'half'(預設)時 = (小於之個數 + 0.5 × 等於之個數) ÷ W(中位秩，高低兩端對稱)；'strict'時 = 小於之個數 ÷ W(同值不計，離散或多同值之量會使兩端不對稱)。
 * 計算經jStat之percentileOfScore(視窗中 < 當根之比例、<= 當根之比例)：strict取前者，half取兩者之平均。
 * 給opt.phase時只與相同相位之根比(例如4小時線之日內第幾根；W = 180即前180日之同一時段)；未給為不分相位。
 * 當根為缺值或其前之同相位有效值不足W個者為NaN；缺值之根不計入他根之視窗(視窗往前延伸到湊足W個有效值)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：values之非有效數字(null、標記字串、NaN、±Infinity等)視為缺值NaN並保留位置，數字字串轉數值後使用。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-rolling.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} values 輸入序列陣列
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.window=180] 輸入視窗(同相位之有效值之個數)正整數(可為數字字串)，決定輸出之口徑(嚴格鍵)：undefined、null為未給而用預設180，其餘給了而無效時拋錯invalid opt.window: must be a positive integer，預設180
 * @param {Array} [opt.phase=null] 輸入各根之相位陣列，非負整數，與values等長，給了而無效時拋錯(對齊之嚴格鍵)，預設null
 * @param {String} [opt.ties='half'] 輸入同值之處置字串，'half'或'strict'，給了而無效時拋錯(決定位階之定義之嚴格鍵)，預設'half'
 * @returns {Array} 回傳位階陣列(0至1；不可算者NaN)
 * @example
 *
 * console.log(rollingRank([1, 2, 3, 2, 5], { window: 2 }))
 * // => [ NaN, NaN, 1, 0.25, 1 ]
 *
 * console.log(rollingRank([1, 2, 3, 2, 5], { window: 2, ties: 'strict' }))
 * // => [ NaN, NaN, 1, 0, 1 ]
 *
 * console.log(rollingRank([1, null, 2, 3], { window: 2 }))
 * // => [ NaN, NaN, NaN, 1 ]
 *
 */
function rollingRank(values, opt) {
    let v = readNums(values, 'values')
    let n = v.length
    let rd = readOpt('rollingRank', opt)
    let phase = readOptArr(rd, 'phase', readNonNegInts, 'an array of non-negative integers with the same length as values')
    if (phase !== null && phase.length !== n) {
        throw fail('opt.phase', 'an array of non-negative integers with the same length as values')
    }
    let ties = rd.strict('ties', 'half', (x) => x === 'strict' || x === 'half', `one of 'half', 'strict'`)
    let W = rd.strictInt('window', 180, { min: 1 }, 'a positive integer')
    let half = ties === 'half'

    //groups, 各相位之有效根之根序(依時間)
    let groups = new Map()
    for (let i = 0; i < n; i++) {
        if (!Number.isFinite(v[i])) {
            continue
        }
        let p = phase === null ? 0 : phase[i]
        let g = groups.get(p)
        if (g === undefined) {
            g = []
            groups.set(p, g)
        }
        g.push(i)
    }
    let r = new Array(n).fill(NaN)
    for (let idx of groups.values()) {
        for (let x = W; x < idx.length; x++) {
            let win = new Array(W)
            for (let y = 0; y < W; y++) {
                win[y] = v[idx[x - W + y]]
            }
            let a = v[idx[x]]
            let ps = percentileOfScore(win, a, 'strict')
            r[idx[x]] = half ? (ps + percentileOfScore(win, a)) / 2 : ps
        }
    }
    return r
}


export default rollingRank
