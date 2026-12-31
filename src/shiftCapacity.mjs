import { readOpt } from './core/check.mjs'
import readShiftGrid from './core/shiftGrid.mjs'


/**
 * 計算循環位移檢驗可用之相異位移數
 *
 * 段長span須為step之倍數，m = span ÷ step為相位對齊之位置數(位移 = k × step，k = 0 … m − 1，k = 0為實際之對齊)。
 * 可用之位移為與0之循環距離min(k, m − k)大於margin者(兩側對稱排除)，個數 = max(0, m − 1 − 2 × margin)，即makeShifts所能產生之相異位移之全部。
 * margin = 0(預設)為完整循環群扣除實際之對齊；margin > 0會剔除最接近實際之對照值，使檢定偏寬鬆(見README〈Circular-shift tests〉)，只供自行以模擬校準者使用。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Integer} span 輸入段長正整數(可為數字字串)，須為opt.step之倍數，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.step=1] 輸入位移之單位正整數(保留相位，例如4小時線取6)，給了而無效時拋錯(嚴格鍵)，預設1
 * @param {Integer} [opt.margin=0] 輸入兩側各排除之循環距離非負整數，給了而無效時拋錯(嚴格鍵)，預設0
 * @returns {Integer} 回傳可用之相異位移數
 * @example
 *
 * console.log(shiftCapacity(40))
 * // => 39
 *
 * console.log(shiftCapacity(240, { step: 6 }))
 * // => 39
 *
 * console.log(shiftCapacity(40, { margin: 10 }))
 * // => 19
 *
 */
function shiftCapacity(span, opt) {
    let rd = readOpt('shiftCapacity', opt)
    return readShiftGrid(rd, span).width
}


export default shiftCapacity
