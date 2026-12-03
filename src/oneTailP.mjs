import { fail, readObj, readInt, toNum } from './core/check.mjs'


/**
 * 依方向取循環位移檢驗之單尾p
 *
 * sign = 1取pHigh(= (對照 >= 實際之個數 + 不可算之對照之個數 + 1) ÷ (S + 1))，sign = −1取pLow(<=)。方向須事先指定(通常為發現段之統計量之正負號)，不得看過結果再選較小之一側。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Object} res 輸入shiftAuc或shiftMeanDiff之結果(讀pHigh、pLow；須有此二自有欄(沒有者拋錯)，值為(0, 1]之有效數字(可為數字字串)或缺值，缺值(含undefined、JSON往返後之null)回NaN，其餘拋錯)
 * @param {Integer} sign 輸入方向，1或-1(可為數字字串)，無效時拋錯
 * @returns {Number} 回傳p
 * @example
 *
 * console.log(oneTailP({ pHigh: 0.02, pLow: 0.99 }, 1))
 * // => 0.02
 *
 * console.log(oneTailP({ pHigh: 0.02, pLow: 0.99 }, -1))
 * // => 0.99
 *
 */
function oneTailP(res, sign) {
    let get = readObj(res, 'res')
    //readP, p 之欄: 須有此自有欄(沒有即非 shiftAuc 等之結果); 有效數字須在 (0, 1](數字字串亦可), 缺值(undefined、null、NaN 等; JSON 往返後 NaN 變 null)回 NaN
    let readP = (key) => {
        if (!get.has(key)) {
            throw fail('res', 'a result of shiftAuc or shiftMeanDiff')
        }
        let u = toNum(get(key))
        if (Number.isNaN(u) || (u > 0 && u <= 1)) {
            return u
        }
        throw fail(`res.${key}`, 'a p value within (0, 1] or a missing value')
    }
    let pHigh = readP('pHigh')
    let pLow = readP('pLow')
    let sg = readInt(sign, 'sign', { min: -1, max: 1 }, '1 or -1')
    if (sg === 0) {
        throw fail('sign', '1 or -1')
    }
    return sg === 1 ? pHigh : pLow
}


export default oneTailP
