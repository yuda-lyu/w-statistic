import { fail, readInt, readOpt, readOptArr, readNonNegInts } from './core/check.mjs'


/**
 * 對齊循環位移檢驗之段之起訖
 *
 * 給opt.phase時，起點往後移到第一個相位為0之根；再把終點往前截到「長度為opt.step之倍數」，使位移取step之倍數時段內之相位不變。段為[lo, hi)(含lo、不含hi)。
 * 給opt.phase時另檢查對齊後之段內相位連續：phase[i] = (i − lo) mod step(相位之值須為0至step − 1，例如4小時線之日內第幾根配step 6)；有缺根(相位跳號)者拋錯，須先以缺值之列補齊格點。
 * 找不到相位0之根、或對齊後為空段者拋錯(不回傳空段，免得下游靜默得NaN)。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Integer} lo 輸入起點(含)非負整數(可為數字字串)，無效時拋錯
 * @param {Integer} hi 輸入終點(不含)整數，須 >= lo，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Array} [opt.phase=null] 輸入各根之相位陣列，非負整數，長度須 >= hi，給了而無效時拋錯(對齊之嚴格鍵)，預設null
 * @param {Integer} [opt.step=1] 輸入長度之單位正整數(例如4小時線取6)，給了而無效時拋錯(嚴格鍵)，預設1
 * @returns {Object} 回傳{ lo, hi }
 * @example
 *
 * console.log(trimRange(0, 20, { step: 6 }))
 * // => { lo: 0, hi: 18 }
 *
 * let phase = [3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1]
 * console.log(trimRange(0, 17, { phase, step: 6 }))
 * // => { lo: 3, hi: 15 }
 *
 */
function trimRange(lo, hi, opt) {
    let a0 = readInt(lo, 'lo', { min: 0 }, 'a non-negative integer')
    let b0 = readInt(hi, 'hi', { min: 0 }, 'a non-negative integer')
    if (!(b0 >= a0)) {
        throw fail('hi', 'an integer not less than lo')
    }
    let rd = readOpt('trimRange', opt)
    let phase = readOptArr(rd, 'phase', readNonNegInts, 'an array of non-negative integers whose length is at least hi')
    if (phase !== null && phase.length < b0) {
        throw fail('opt.phase', 'an array of non-negative integers whose length is at least hi')
    }
    let step = rd.strictInt('step', 1, { min: 1 }, 'a positive integer')
    let a = a0
    if (phase !== null) {
        while (a < b0 && phase[a] !== 0) {
            a++
        }
        if (a >= b0) {
            throw fail('opt.phase', 'an array that has a bar of phase 0 within [lo, hi)')
        }
    }
    let b = b0 - ((b0 - a) % step)
    if (!(b > a)) {
        throw fail('hi', 'far enough from lo to keep at least one step after alignment')
    }
    if (phase !== null) {
        for (let i = a; i < b; i++) {
            if (phase[i] !== (i - a) % step) {
                throw fail(`opt.phase[${i}]`, 'continuous within the aligned range (phase[i] = (i - lo) mod opt.step; fill missing bars with missing-value rows)')
            }
        }
    }
    return { lo: a, hi: b }
}


export default trimRange
