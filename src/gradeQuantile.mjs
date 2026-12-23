import isbol from 'wsemi/src/isbol.mjs'
import { readRanks, readInt, readOpt } from './core/check.mjs'


//EPS, 等分之容差: 位階為 c ÷ W 之有理數, 相鄰之可能值至少相差 1 ÷ W; 1e-9 遠小於之, 只吸收浮點之捨入, 使恰在界上之位階歸上一級
let EPS = 1e-9


/**
 * 以位階之k等分定級(亦用於依位階分層)
 *
 * 級 = min(k − 1, floor(r × k + 1e-9))(容差1e-9使恰在界上之位階歸上一級，例如r = 1/3、k = 3得級1；位階為視窗W < 1e9之有理數時相鄰可能值之差遠大於容差，任意[0, 1]之值與界之差小於1e-9 ÷ k者亦歸上一級)；opt.reverse為true時級 = k − 1 − 該值(有利之一端在低位階者用)。
 * 位階為缺值者為NaN。供分級(gradeCount、gradeCell、fitGradeProbs)與分層(shiftAuc之strata，層內比較)共用，不另設分層函數。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：rank之非有效數字視為缺值NaN並保留位置；有效數字不在0至1者拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-grade.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} rank 輸入位階陣列，0至1或缺值
 * @param {Integer} k 輸入等分數，1至1000000之整數(可為數字字串；上限使r × k之捨入誤差遠小於容差1e-9)，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Boolean} [opt.reverse=false] 輸入是否反轉級序布林值，給了而非布林時拋錯(決定級之方向之嚴格鍵)，預設false
 * @returns {Array} 回傳級陣列(0至k − 1之整數或NaN)
 * @example
 *
 * console.log(gradeQuantile([0, 0.2, 1 / 3, 0.9, 1, null], 3))
 * // => [ 0, 0, 1, 2, 2, NaN ] (1/3恰在界上歸級1)
 *
 * console.log(gradeQuantile([0, 0.5, 1], 2, { reverse: true }))
 * // => [ 1, 0, 0 ]
 *
 */
function gradeQuantile(rank, k, opt) {
    let a = readRanks(rank, 'rank')
    let kk = readInt(k, 'k', { min: 1, max: 1000000 }, 'an integer from 1 to 1000000')
    let rd = readOpt('gradeQuantile', opt)
    let reverse = rd.strict('reverse', false, isbol, 'a boolean')
    let out = new Array(a.length)
    for (let i = 0; i < a.length; i++) {
        if (Number.isNaN(a[i])) {
            out[i] = NaN
            continue
        }
        let g = Math.min(kk - 1, Math.floor(a[i] * kk + EPS))
        out[i] = reverse ? kk - 1 - g : g
    }
    return out
}


export default gradeQuantile
