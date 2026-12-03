import { readNums, readLabels, readFlags, readOpt, readOptArr, fail } from './core/check.mjs'
import { aucOf } from './core/shift.mjs'


/**
 * 計算分數對二元目標之判別力AUC(ROC曲線下面積)
 *
 * AUC = 任取一個目標成立(1)之根與一個不成立(0)之根，前者分數較高之機率，同分計1/2(Mann-Whitney U ÷ (P × N))。0.5為無區隔，1為完全區隔。
 * 計算經simple-statistics之wilcoxonRankSum(同值取中位秩之秩和)：AUC = (R − P(P + 1) ÷ 2) ÷ (P × N)，P、N為成立與不成立之根數。
 * 只用[lo, hi)內分數為有效數字、目標為0或1，且mask為1之根；成立或不成立之根為0個時回傳NaN。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：score與label逐根對應，元素之缺值(null、undefined、NaN、±Infinity、標記字串、非數值)視為缺值NaN而保留位置(不使入口失敗)，數字字串轉數值後使用；label之有效數字須為0或1、mask之元素須為0或1，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-rocAuc.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} score 輸入分數陣列，元素為有效數字(或數字字串)，其餘視為缺值
 * @param {Array} label 輸入目標陣列，與score等長，元素為0、1(或其數字字串)，非有效數字視為缺值，其他數字拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯(含嚴格鍵)
 * @param {Integer} [opt.lo=0] 輸入段之起點(含)整數，0至score長度，給了而無效時拋錯(決定樣本集合之嚴格鍵)，預設0
 * @param {Integer} [opt.hi=score長度] 輸入段之終點(不含)整數，lo至score長度，給了而無效時拋錯(嚴格鍵)，預設score長度
 * @param {Array} [opt.mask=null] 輸入遮罩陣列，與score等長，元素為0或1，只用mask為1之根，給了而無效時拋錯(嚴格鍵)，預設null
 * @returns {Number} 回傳AUC，0至1，成立或不成立之根為0個時為NaN
 * @example
 *
 * console.log(rocAuc([1, 2, 3, 4], [0, 0, 1, 1]))
 * // => 1
 *
 * console.log(rocAuc([1, 2, 3, 4], [1, 0, 0, 1]))
 * // => 0.5
 *
 * console.log(rocAuc([3, 3, 3, 3], [1, 0, 1, 0]))
 * // => 0.5 (同分計1/2)
 *
 * console.log(rocAuc([1, '2', null, 4, 5], [0, 1, 1, 0, 1]))
 * // => 0.75 (null為缺值, 該根不用; '2'轉數值)
 *
 * console.log(rocAuc([1, 2, 3, 4, 5, 6], [0, 0, 1, 1, 0, 1], { lo: 1, hi: 5 }))
 * // => 0.5 (只用第1至4根)
 *
 * console.log(rocAuc([1, 2, 3], [1, 1, 1]))
 * // => NaN (無不成立之根)
 *
 */
function rocAuc(score, label, opt) {
    let s = readNums(score, 'score')
    let y = readLabels(label, 'label')
    let n = s.length
    if (y.length !== n) {
        throw fail('label', 'an array with the same length as score')
    }
    let rd = readOpt('rocAuc', opt)
    let lo = rd.strictInt('lo', 0, { min: 0, max: n }, 'an integer within [0, the length of score]')
    let hi = rd.strictInt('hi', n, { min: 0, max: n }, 'an integer within [0, the length of score]')
    if (!(hi >= lo)) {
        throw fail('opt.hi', 'an integer not less than opt.lo')
    }
    let mask = readOptArr(rd, 'mask', readFlags, 'an array of 0 or 1 with the same length as score')
    if (mask !== null && mask.length !== n) {
        throw fail('opt.mask', 'an array of 0 or 1 with the same length as score')
    }
    let pos = []
    let neg = []
    for (let i = lo; i < hi; i++) {
        if (!Number.isFinite(s[i]) || (mask !== null && mask[i] !== 1)) {
            continue
        }
        if (y[i] === 1) {
            pos.push(s[i])
        }
        else if (y[i] === 0) {
            neg.push(s[i])
        }
    }
    return aucOf(pos, neg)
}


export default rocAuc
