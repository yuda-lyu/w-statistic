import { fail, readArr, readGrades, readInt, readList } from './core/check.mjs'


/**
 * 以多條件之級之交集定格之編號
 *
 * 各條件之級依序組成格之編號(混合進位：((g0 × s1 + g1) × s2 + g2) …，s為各條件之級數)；任一級為缺值者為NaN。
 * 各條件之級數之乘積須為安全整數(<= 2^53 − 1 = 9007199254740991，逐步相乘時檢查，結果精確)，使格之編號皆為安全整數而不碰撞，否則拋錯。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：級之非有效數字視為缺值NaN並保留位置；有效數字須為0至該條件之級數 − 1之整數，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-grade.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} grades 輸入各條件之級陣列之陣列(等長)
 * @param {Array} sizes 輸入各條件之級數陣列(正整數，可為數字字串)，與grades一一對應
 * @returns {Array} 回傳格之編號陣列(0至Π sizes − 1之整數或NaN)
 * @example
 *
 * console.log(gradeCell([[0, 1, 2, null], [1, 0, 1, 1]], [3, 2]))
 * // => [ 1, 2, 5, NaN ]
 *
 */
function gradeCell(grades, sizes) {
    let S = Array.from(readArr(sizes, 'sizes', (x, i) => readInt(x, `sizes[${i}]`, { min: 1 }, 'a positive integer')))
    if (S.length < 1) {
        throw fail('sizes', 'a non-empty array of positive integers')
    }
    //prod, 逐步相乘: 各步之真值 <= 2^53 − 1 時浮點乘積即真值(整數且可精確表示); 真值 >= 2^53 時浮點乘積 >= 2^53, 非安全整數而拒收
    let prod = 1
    for (let s of S) {
        prod *= s
        if (!Number.isSafeInteger(prod)) {
            throw fail('sizes', 'positive integers whose product is a safe integer (at most 9007199254740991)')
        }
    }
    let LG = readList(grades, 'grades')
    if (LG.n !== S.length) {
        throw fail('grades', 'an array with one grade array per size')
    }
    let G = []
    for (let j = 0; j < LG.n; j++) {
        let a = readGrades(LG.at(j), `grades[${j}]`, S[j], `sizes[${j}]`)
        if (j > 0 && a.length !== G[0].length) {
            throw fail(`grades[${j}]`, 'an array with the same length as grades[0]')
        }
        G.push(a)
    }
    let n = G[0].length
    let out = new Array(n)
    for (let i = 0; i < n; i++) {
        let c = 0
        let ok = true
        for (let j = 0; j < G.length; j++) {
            let g = G[j][i]
            if (Number.isNaN(g)) {
                ok = false
                break
            }
            c = c * S[j] + g
        }
        out[i] = ok ? c : NaN
    }
    return out
}


export default gradeCell
