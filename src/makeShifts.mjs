import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import { sample as ssSample } from 'simple-statistics'
import { fail, readOpt } from './core/check.mjs'
import readShiftGrid from './core/shiftGrid.mjs'


/**
 * 產生循環位移檢驗之位移(不重複抽樣)
 *
 * 可用之位移為k × step，k與0之循環距離min(k, m − k)大於margin(m = span ÷ step；見shiftCapacity)，共width個。
 * count >= width時窮舉全部可用之位移(margin為0時即完整循環群扣除實際之對齊；單段或各段等長且margin為0時，配合shiftAuc等之p = (b + 1) ÷ (S + 1)即為精確之置換p；margin > 0之窮舉無此保證)；
 * count < width時以simple-statistics之sample(Fisher–Yates)自可用之位移中不重複抽出count個。回傳之位移皆相異，並由小至大排序。
 * 抽樣時p之有效性為對抽樣之平均(位移須自完整循環群(margin為0)之可用位移中與資料無關地均勻抽出；margin > 0之候選集即使均勻抽樣亦可偏寬鬆)；以同一組(固定種子)位移檢驗特定資料時，條件錯誤率可偏離名目(審查構造之例：1%檢驗得1.22%)，要精確者令margin為0且count >= 可用數(窮舉)。
 * 多段長度不同時，以最短段長產生之位移對其他段並非完整循環群，p為近似。段長m = span ÷ step上限10000000(候選位移於記憶體中建立)。
 * 可用之位移數width < opt.minDistinct時拋錯(對照太少時p之解析度1 ÷ (S + 1)無意義)。
 * 亂數：預設以種子opt.seed之偽亂數(wsemi之pseudoRandom，同種子得同結果)；或以opt.rng自給[0, 1)之亂數函數(與opt.seed擇一)。wsemi 1.9.100起之序列為標準MT19937，與更早版本不同，同一seed抽樣(count < 可用數)之位移隨之不同(窮舉者不受影響)。
 * margin > 0會剔除最接近實際之對照值而使檢定偏寬鬆(審計實測：margin 10之族內錯誤率約為名目之2倍)，預設0；有使用端以margin換檢定力時，須自行以同結構之無訊號資料模擬校準。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Integer} span 輸入段長正整數(多段同用一組位移時取最短者；可為數字字串)，須為opt.step之倍數，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.count=300] 輸入位移之個數，1至10000000之整數，>= 可用數時窮舉，給了而無效時拋錯(檢驗設計之嚴格鍵)，預設300
 * @param {Integer} [opt.step=1] 輸入位移之單位正整數，給了而無效時拋錯(嚴格鍵)，預設1
 * @param {Integer} [opt.margin=0] 輸入兩側各排除之循環距離非負整數，給了而無效時拋錯(嚴格鍵)，預設0
 * @param {Integer} [opt.minDistinct=20] 輸入可用之相異位移數之下限正整數，給了而無效時拋錯(嚴格鍵)，預設20
 * @param {Integer} [opt.seed=1] 輸入種子，0至4294967295之整數，給了而無效時拋錯(決定可重現性之嚴格鍵)，預設1
 * @param {Function} [opt.rng=null] 輸入自給之亂數函數，回傳[0, 1)之數，與opt.seed擇一，給了而非函數或回傳值無效時拋錯(嚴格鍵)，預設null
 * @returns {Array} 回傳位移陣列(相異之非負整數，由小至大)
 * @example
 *
 * console.log(makeShifts(6, { minDistinct: 1 }))
 * // => [ 1, 2, 3, 4, 5 ] (可用5個, count 300 >= 5 故窮舉)
 *
 * console.log(makeShifts(24, { step: 6, minDistinct: 1 }))
 * // => [ 6, 12, 18 ]
 *
 * console.log(makeShifts(10, { margin: 2, minDistinct: 1 }))
 * // => [ 3, 4, 5, 6, 7 ] (排除與0之循環距離 <= 2 者)
 *
 * let a = makeShifts(1000, { count: 5, seed: 7 })
 * let b = makeShifts(1000, { count: 5, seed: 7 })
 * console.log(a.length, a.join() === b.join())
 * // => 5 true (同種子得同結果)
 *
 */
function makeShifts(span, opt) {
    let rd = readOpt('makeShifts', opt)
    let { step, margin, m, width } = readShiftGrid(rd, span)
    if (m > 10000000) {
        throw fail('span', 'at most 10000000 times opt.step (the candidate shifts are built in memory)')
    }
    let count = rd.strictInt('count', 300, { min: 1, max: 10000000 }, 'an integer from 1 to 10000000')
    let minDistinct = rd.strictInt('minDistinct', 20, { min: 1 }, 'a positive integer')
    let seed = rd.strictInt('seed', null, { min: 0, max: 4294967295 }, 'an integer from 0 to 4294967295')
    let rng = rd.strict('rng', null, isfun, 'a function')
    if (seed !== null && rng !== null) {
        throw fail('opt.rng', 'omitted when opt.seed is given')
    }
    if (!(width >= minDistinct)) {
        throw fail('span', 'long enough to give at least opt.minDistinct distinct shifts (span / step - 1 - 2 * margin >= opt.minDistinct)')
    }

    //cand, 可用之位移(由小至大)
    let cand = []
    for (let k = margin + 1; k <= m - margin - 1; k++) {
        cand.push(k * step)
    }

    //窮舉
    if (count >= width) {
        return cand
    }

    //不重複抽樣: 亂數函數之回傳值逐一檢查(拋錯或非[0, 1)之數皆拋固定訊息)
    let gen = rng !== null ? rng : pseudoRandom(seed === null ? 1 : seed, true)
    let src = () => {
        let u
        try {
            u = gen()
        }
        catch (err) {
            throw fail('opt.rng', 'a function that returns numbers within [0, 1)')
        }
        if (!(typeof u === 'number' && u >= 0 && u < 1)) {
            throw fail('opt.rng', 'a function that returns numbers within [0, 1)')
        }
        return u
    }
    let out = ssSample(cand, count, src)
    out.sort((a, b) => a - b)
    return out
}


export default makeShifts
