import isenum from 'wsemi/src/isenum.mjs'
import { fail, readNums, readNonNegNums, readOpt } from './core/check.mjs'


/**
 * 逐項之收縮平均(向0收縮)：第i項 = sum[i] ÷ (cnt[i] + c)
 *
 * 即每項之平均(合計 ÷ 次數)加入c個值為0之虛擬觀測(先驗平均0、先驗權重c之貝氏平均；加法平滑)：次數多者近於原平均，次數少者向0收縮。分母(cnt[i] + c)為0者回0(先驗平均；cnt與c皆為0時即回0，不論sum)。分母之和超過Number.MAX_VALUE者仍得可表示之真值。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：sum、cnt之非有效數字(null、標記字串、NaN、±Infinity等)視為缺值並保留位置，該項回NaN；數字字串轉數值後使用。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shrinkMean.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} sum 輸入逐項之合計陣列(陣列或型別陣列)
 * @param {Array} cnt 輸入逐項之次數陣列，與sum等長，有效數字須>= 0，負數拋錯invalid cnt[i]: must be a non-negative number or a missing value
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Number} [opt.c=5] 輸入收縮常數(虛擬觀測之個數)，>= 0之數(可為數字字串)，決定輸出之口徑(嚴格鍵)：undefined、null為未給而用預設5，其餘給了而無效時拋錯invalid opt.c: must be a non-negative number，預設5
 * @returns {Array} 回傳逐項之收縮平均陣列(一般陣列；缺值之項為NaN)
 * @example
 *
 * console.log(shrinkMean([10, -3, 4], [5, 1, null]))
 * // => [ 1, -0.5, NaN ]
 *
 * console.log(shrinkMean([10, 0], [5, 0], { c: 0 }))
 * // => [ 2, 0 ] (分母為0者回0)
 *
 */
function shrinkMean(sum, cnt, opt) {
    let s = readNums(sum, 'sum')
    let k = readNonNegNums(cnt, 'cnt')
    if (k.length !== s.length) {
        throw fail('cnt', 'an array with the same length as sum')
    }
    let rd = readOpt('shrinkMean', opt)
    let c = Number(rd.strict('c', 5, (u) => isenum(u, { min: 0 }), 'a non-negative number'))
    let n = s.length
    let out = new Array(n)
    for (let i = 0; i < n; i++) {
        if (Number.isNaN(s[i]) || Number.isNaN(k[i])) {
            out[i] = NaN
            continue
        }
        let d = k[i] + c
        if (d === Infinity) {
            //次數與c之和溢位(量級近Number.MAX_VALUE): 分子分母各取半(此量級之取半為精確), 免得商成為0
            out[i] = (s[i] / 2) / (k[i] / 2 + c / 2)
            continue
        }
        out[i] = d > 0 ? s[i] / d : 0
    }
    return out
}


export default shrinkMean
