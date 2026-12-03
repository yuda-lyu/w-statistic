import { fail, readNums, readInt, readNum } from './core/check.mjs'
import { prefix, sstAll, knotsDp } from './core/seg.mjs'


/**
 * 以平均段長定尺度之分段線性回歸之轉折點
 *
 * 段數之目標 = max(1, round((n − 1) ÷ avgLen))；各段之長短由資料決定(相鄰轉折點之間距 >= minLen)。
 * 作法：對每段之懲罰lambda做二分(段數隨lambda單調不增)，每次以segmentKnots之動態規劃求解，取段數最接近目標者(同樣接近時取段數較多者)；至多48次。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：y之讀法同segmentKnots。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-segment.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} y 輸入序列陣列(至少2個元素，有效值至少2個)
 * @param {Number} avgLen 輸入平均段長，>= 1之數(可為數字字串)，無效時拋錯
 * @param {Integer} minLen 輸入相鄰轉折點之最小間距正整數，無效時拋錯
 * @returns {Object} 回傳{ knots, sse, lambda, target, segs }：lambda為所採之懲罰、target為段數之目標，其餘同segmentKnots
 * @example
 *
 * let y = [0, 1, 2, 3, 4, 3, 2, 1, 0]
 * let r = segmentKnotsAvg(y, 4, 2)
 * console.log(r.knots, r.target)
 * // => [ 0, 4, 8 ] 2
 *
 */
function segmentKnotsAvg(y, avgLen, minLen) {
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
    let al = readNum(avgLen, 'avgLen', { min: 1 }, 'a number of at least 1')
    let ml = readInt(minLen, 'minLen', { min: 1 }, 'a positive integer')
    let n = v.length
    let target = Math.max(1, Math.round((n - 1) / al))
    //二分於縮放後之單位進行(上界取全段之總平方和, 停止條件為相對寬度), 與 y 之尺度無關; 回傳之 lambda 換回原單位
    let P = prefix(v)
    let hi = sstAll(P) * (1 + 1e-12) + 1e-300
    let lo = 0
    let pick = null
    let consider = (lam) => {
        let r = knotsDp(P, ml, lam)
        let m = r.knots.length - 1
        let d = Math.abs(m - target)
        if (pick === null || d < pick.d || (d === pick.d && m > pick.m)) {
            pick = { r, lambdaS: lam, d, m }
        }
        return m
    }
    if (consider(0) > target) {
        for (let it = 0; it < 48 && pick.d > 0; it++) {
            let mid = it === 0 ? hi / 1000 : (lo > 0 ? Math.sqrt(lo * hi) : hi / 2)
            let m = consider(mid)
            if (m > target) {
                lo = mid
            }
            else {
                hi = mid
            }
            if (hi - lo < 1e-15 * hi) {
                break
            }
        }
    }
    let inv = 1 / P.sc
    return { knots: pick.r.knots, sse: pick.r.sse, lambda: (pick.lambdaS * inv) * inv, target, segs: pick.r.segs }
}


export default segmentKnotsAvg
