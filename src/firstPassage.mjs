import { readNum, readOpt } from './core/check.mjs'
import { passFixed, passDecay } from './core/passage.mjs'


/**
 * 計算先到上界或先到下界之機率與平均步數(首次到達)
 *
 * 由0出發之量，每一步平均變動mean、標準差sd，第一次到達+upper或-lower即停止，不限期限。以連續時間之擴散過程dX = μ(t)dt + sd·dW計算，t以步為單位：未給opt.decay時μ(t) = mean；給opt.decay時μ(t) = mean × e^(-t ÷ opt.decay)。
 * 限制：為連續模型，不計一步跨過界線之超出量，故sd相對於upper、lower不小時，與逐步累加之實際結果有差；每一步之標準差固定；不限期限。
 * 性質：未給opt.decay時，upper機率 × upper - lower機率 × lower = mean × steps。
 * 精度：未給opt.decay時三個值之相對誤差皆在1e-12內(mean趨近0時亦同)，兩個機率各自計算，接近0者仍有相對精度。給opt.decay時為數值解，機率之絕對誤差、步數之相對誤差皆在1e-6內；接近0之機率只有絕對精度。
 * 超出範圍之值：
 *   steps之真值大於Number.MAX_VALUE者為Infinity；機率或steps之真值小於最小正數(Number.MIN_VALUE)者取0與最小正數中較接近者，即不足最小正數之一半者為0，其餘為最小正數。
 *   給opt.decay而|mean| × (upper + lower) ÷ sd²大於500者，數值解不保證上述精度，三個值皆為NaN；其中消退極慢(|mean| × opt.decay大於(upper + lower)之1e12倍，同未給opt.decay)與消退極快(2 × opt.decay × mean² ÷ sd²不大於1)者另有解法，不受此限。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-firstPassage.test.mjs Github}
 * @memberOf w-statistic
 * @param {Number} mean 輸入每一步之平均變動數字(帶號，可為0，可為數字字串)，無效時拋錯invalid mean: must be a number
 * @param {Number} sd 輸入每一步之標準差數字，須大於0(可為數字字串)，無效時拋錯invalid sd: must be a positive number
 * @param {Number} upper 輸入起點至上界之距離數字，須大於0(可為數字字串)，無效時拋錯invalid upper: must be a positive number
 * @param {Number} lower 輸入起點至下界之距離數字，須大於0(可為數字字串；下界之位置為-lower)，無效時拋錯invalid lower: must be a positive number
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Number} [opt.decay=null] 輸入平均變動降為1/e所需之步數，須大於0(可為數字字串)，決定輸出之口徑(嚴格鍵)：undefined、null為未給而不消退，其餘給了而無效時拋錯invalid opt.decay: must be a positive number，預設null
 * @returns {Object} 回傳結果物件，upper為先到上界之機率，lower為先到下界之機率(兩者皆在0至1之間)，steps為到達任一界線之平均步數
 * @example
 *
 * let r = firstPassage(0, 1, 3, 2)
 * console.log(r)
 * // => { upper: 0.4, lower: 0.6, steps: 6 }
 *
 * r = firstPassage(0.1, 1, 3, 2)
 * console.log(r.upper.toFixed(6), r.lower.toFixed(6), r.steps.toFixed(6))
 * // => 0.521546 0.478454 6.077300
 *
 * r = firstPassage(0.1, 1, 3, 2, { decay: 5 })
 * console.log(r.upper.toFixed(6), r.lower.toFixed(6), r.steps.toFixed(6))
 * // => 0.459426 0.540574 6.118259
 *
 */
function firstPassage(mean, sd, upper, lower, opt) {
    let mu = readNum(mean, 'mean', {}, 'a number')
    let s = readNum(sd, 'sd', { gt: 0 }, 'a positive number')
    let a = readNum(upper, 'upper', { gt: 0 }, 'a positive number')
    let b = readNum(lower, 'lower', { gt: 0 }, 'a positive number')
    let decay = readOpt('firstPassage', opt).strictNum('decay', null, { gt: 0 }, 'a positive number')
    //run, 平均不為負者之結果(平均為負者由下方對調上下界)
    let run = (m, up, lo) => decay === null ? passFixed(m, s, up, lo) : passDecay(m, s, up, lo, decay)
    if (mu < 0) {
        let [hit, miss, steps] = run(-mu, b, a)
        return { upper: miss, lower: hit, steps }
    }
    let [hit, miss, steps] = run(mu, a, b)
    return { upper: hit, lower: miss, steps }
}


export default firstPassage
