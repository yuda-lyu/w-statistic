import isenum from 'wsemi/src/isenum.mjs'
import { fail, readNums, readInt, readOpt } from './core/check.mjs'
import { prefix, knotsDp } from './core/seg.mjs'


/**
 * 計算分段線性回歸之最佳轉折點(動態規劃求全域最佳)
 *
 * 把序列(x取索引)切成一段段，各段各自做最小平方之直線回歸，於所有切法中取「各段殘差平方和之總和 + lambda × 段數」最小者；相鄰轉折點之間距 >= minLen。
 * 轉折點k_0 = 0 < k_1 < … < k_m = n − 1；第s段涵蓋第k_s至k_{s+1}點(含兩端，轉折點為相鄰兩段所共有)。lambda = 0(預設)時只受minLen限制，取殘差平方和最小之切法(轉折點為相鄰兩段共有，段數多不一定較小，故不一定段數最多)，lambda越大段數越少；n − 1 < minLen時只有一段。
 * 每段之成本以前綴和O(1)算出(y先以2之冪縮放、置中之座標並以補償求和，以降低相消；切法與y之尺度無關；外部套件之回歸為每段O(段長)，動態規劃須O(n²)段，故自寫)，全體O(n²)。長序列(n約1e5)中之短段(3至7點)，其殘差平方和之相對誤差可達1e-5，近同值之切法可能互換(見規則帳本R10)。各段之殘差平方和 <= 1e-14 × 該段之總平方和者於搜尋與回報皆視為0(低於計算之精度之數值雜訊；搜尋之目標與回報之sse一致)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：y之非有效數字視為缺值，該點不計入各段之回歸(整點不計，位置保留)；有效值不足2個時拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-segment.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} y 輸入序列陣列(至少2個元素)
 * @param {Integer} minLen 輸入相鄰轉折點之最小間距正整數(可為數字字串)，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Number} [opt.lambda=0] 輸入每段之懲罰非負數(可為數字字串；單位為y之平方：y乘c時須乘c²才得同一切法)，決定切法(嚴格鍵)：undefined、null為未給而用預設0，其餘給了而無效時拋錯invalid opt.lambda: must be a non-negative number，預設0
 * @returns {Object} 回傳{ knots, sse, segs }：knots轉折點陣列、sse各段殘差平方和之總和(不含懲罰)、segs各段之{ a, b, n(有效點數), slope, ya, yb(直線於兩端之值), sse, sst }
 * @example
 *
 * let y = [0, 1, 2, 3, 4, 3, 2, 1, 0]
 * let r = segmentKnots(y, 2, { lambda: 0.1 })
 * console.log(r.knots, r.sse)
 * // => [ 0, 4, 8 ] 0
 *
 */
function segmentKnots(y, minLen, opt) {
    let v = readNums(y, 'y')
    if (v.length < 2) {
        throw fail('y', 'an array of at least 2 elements')
    }
    let nv = 0
    for (let i = 0; i < v.length; i++) {
        if (Number.isFinite(v[i])) {
            nv++
        }
    }
    if (nv < 2) {
        throw fail('y', 'an array with at least 2 valid numbers')
    }
    let ml = readInt(minLen, 'minLen', { min: 1 }, 'a positive integer')
    let rd = readOpt('segmentKnots', opt)
    let lambda = Number(rd.strict('lambda', 0, (u) => isenum(u, { min: 0 }), 'a non-negative number'))
    let P = prefix(v)
    //lambdaS, 縮放後之單位之懲罰(原單位 × sc²; 溢位為 Infinity 時即只有一段)
    let lambdaS = (lambda * P.sc) * P.sc
    return knotsDp(P, ml, lambdaS)
}


export default segmentKnots
