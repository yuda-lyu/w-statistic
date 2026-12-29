import { fail, readNums, readInt, readOpt } from './core/check.mjs'
import { readData } from './core/grade.mjs'
import sumScaled from './core/sum.mjs'


//meanOf, 平均: 先合計再除以個數(合計溢位者先縮放, 除後還原)
let meanOf = (a) => {
    let { v, s } = sumScaled(a)
    let r = v / a.length / s
    return r === 0 ? 0 : r
}


/**
 * 以一段資料定各級之平均值(fitGradeProbs之數值版：目標為任意數值而非0或1)
 *
 * 各級之平均值 = 該級之值之合計 ÷ 根數；根數 < opt.minCount之級退回全體之平均(全部可算之根之平均)。
 * 多條序列(或多段)合併計數；只計級與值皆可算之根；可算之根為0者拋錯。合計採補償加總，且各項先依絕對值由大到小排列，故結果與序列及各根之先後無關。
 * 值恰為0或1時，base、mean與fitGradeProbs之base、prob相同。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：grade、value之非有效數字視為缺值；grade之有效數字須為0至nGrade − 1之整數，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-grade.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} data 輸入資料陣列，每個元素為{ grade, value, lo, hi }：grade級、value值(數字或缺值)、lo起點(含)、hi終點(不含)
 * @param {Integer} nGrade 輸入級數，1至10000000之整數(可為數字字串)，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.minCount=30] 輸入一級之最少根數非負整數(可為數字字串；不足者退回全體之平均)，決定哪些級退回全體之平均(嚴格鍵)：undefined、null為未給而用預設30，其餘給了而無效時拋錯invalid opt.minCount: must be a non-negative integer，預設30
 * @returns {Object} 回傳{ nGrade, base, mean, count, fallback }：base全體之平均、mean各級之平均值、count各級根數、fallback各級是否退回全體之平均
 * @example
 *
 * let grade = [0, 0, 0, 1, 1, NaN]
 * let value = [-1, 2, 0.5, 3, 1.5, 9]
 * let m = fitGradeMeans([{ grade, value, lo: 0, hi: 6 }], 2, { minCount: 1 })
 * console.log(m.base, m.mean, m.count)
 * // => 1.2 [ 0.5, 2.25 ] [ 3, 2 ]
 *
 */
function fitGradeMeans(data, nGrade, opt) {
    let nG = readInt(nGrade, 'nGrade', { min: 1, max: 10000000 }, 'an integer from 1 to 10000000')
    let D = readData(data, nG, 'value', readNums)
    let rd = readOpt('fitGradeMeans', opt)
    let minCount = rd.strictInt('minCount', 30, { min: 0 }, 'a non-negative integer')
    let count = new Array(nG).fill(0)
    let vs = new Map()
    let all = []
    for (let d of D) {
        for (let i = d.lo; i < d.hi; i++) {
            let g = d.g[i]
            let y = d.y[i]
            if (Number.isNaN(g) || Number.isNaN(y)) {
                continue
            }
            count[g]++
            if (!vs.has(g)) {
                vs.set(g, [])
            }
            vs.get(g).push(y)
            all.push(y)
        }
    }
    if (all.length < 1) {
        throw fail('data', 'data with at least one bar whose grade and value are both given')
    }
    let base = meanOf(all)
    let mean = []
    let fallback = []
    for (let g = 0; g < nG; g++) {
        let fb = !(count[g] >= minCount && count[g] > 0)
        mean.push(fb ? base : meanOf(vs.get(g)))
        fallback.push(fb)
    }
    return { nGrade: nG, base, mean, count, fallback }
}


export default fitGradeMeans
