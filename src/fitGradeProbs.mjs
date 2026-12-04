import { fail, readInt, readOpt } from './core/check.mjs'
import { readData, tally } from './core/grade.mjs'


/**
 * 以一段資料定各級之機率(分級之機率函數)
 *
 * 各級之機率 = 該級之實際比例(目標成立之根數 ÷ 根數)；根數 < opt.minCount之級退回基本比例(全部可算之根之比例)。
 * 多條序列(或多段)合併計數；只計級與目標皆可算之根；可算之根為0者拋錯。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：grade、label之非有效數字視為缺值；grade之有效數字須為0至nGrade − 1之整數、label之有效數字須為0或1，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-grade.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} data 輸入資料陣列，每個元素為{ grade, label, lo, hi }：grade級、label目標(0、1或缺值)、lo起點(含)、hi終點(不含)
 * @param {Integer} nGrade 輸入級數，1至10000000之整數(可為數字字串)，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.minCount=30] 輸入一級之最少根數非負整數(可為數字字串；不足者退回基本比例)，決定哪些級退回基本比例(嚴格鍵)：undefined、null為未給而用預設30，其餘給了而無效時拋錯invalid opt.minCount: must be a non-negative integer，預設30
 * @returns {Object} 回傳{ nGrade, base, prob, count, hit, fallback }：base基本比例、prob各級之機率、count各級根數、hit各級成立數、fallback各級是否退回基本比例
 * @example
 *
 * let grade = [0, 0, 0, 0, 1, 1, 1, 1]
 * let label = [0, 0, 0, 1, 1, 1, 0, 1]
 * let m = fitGradeProbs([{ grade, label, lo: 0, hi: 8 }], 2, { minCount: 1 })
 * console.log(m.base, m.prob)
 * // => 0.5 [ 0.25, 0.75 ]
 *
 */
function fitGradeProbs(data, nGrade, opt) {
    let nG = readInt(nGrade, 'nGrade', { min: 1, max: 10000000 }, 'an integer from 1 to 10000000')
    let D = readData(data, nG)
    let rd = readOpt('fitGradeProbs', opt)
    let minCount = rd.strictInt('minCount', 30, { min: 0 }, 'a non-negative integer')
    let { cnt, hit, N, H } = tally(D, nG)
    if (!(N > 0)) {
        throw fail('data', 'data with at least one bar whose grade and label are both given')
    }
    let base = H / N
    let prob = []
    let fallback = []
    for (let g = 0; g < nG; g++) {
        let fb = !(cnt[g] >= minCount && cnt[g] > 0)
        prob.push(fb ? base : hit[g] / cnt[g])
        fallback.push(fb)
    }
    return { nGrade: nG, base, prob, count: cnt, hit, fallback }
}


export default fitGradeProbs
