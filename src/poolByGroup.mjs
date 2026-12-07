import { sum as ssSum } from 'simple-statistics'
import iseint from 'wsemi/src/iseint.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import { fail, readArr, toNum, readNums, readNonNegNums, readInt, readOpt, pow2Of } from './core/check.mjs'


//alternate, 正負交錯排列(部分和非負時取負項, 負時取正項): 同號項取盡前部分和不超過最大項, 其後朝總和單調, 故總和可表示時不中途溢位
let alternate = (a) => {
    let pos = a.filter((x) => x >= 0)
    let neg = a.filter((x) => x < 0)
    let out = []
    let p = 0
    let i = 0
    let j = 0
    while (i < pos.length || j < neg.length) {
        let x = j < neg.length && (p >= 0 || i >= pos.length) ? neg[j++] : pos[i++]
        out.push(x)
        p += x
    }
    return out
}


//sumScaled, 補償加總, 回{ v: 合計, s: 所乘之縮放因子 }: 各項先排為固定次序(絕對值由大到小, 同絕對值者依值), 使合計只由值決定、與成員次序無關; 得有限值者即用(simple-statistics sum 之值); 量級近 Number.MAX_VALUE 而中途溢位者(sum 得非有限值)改以正負交錯之次序重算; 總和本身超出範圍者再以 2 之冪縮小
let sumScaled = (a) => {
    let b = a.slice().sort((x, y) => Math.abs(y) - Math.abs(x) || x - y)
    let v = ssSum(b)
    if (!Number.isFinite(v)) {
        v = ssSum(alternate(b))
    }
    if (Number.isFinite(v)) {
        return { v, s: 1 }
    }
    let s = pow2Of(Math.abs(b[0]))
    return { v: ssSum(b.map((x) => x * s)), s }
}


/**
 * 依群匯集之收縮平均：群g之分數 = 群內各項之sum之合計 ÷ (群內各項之cnt之合計 + c)，回給該群之每一項
 *
 * 即把同群之各項併為一份資料後再取收縮平均(同shrinkMean：加入c個值為0之虛擬觀測、向0收縮；分母為0者回0)。群內之合計先把各項依絕對值由大到小(同絕對值者依值)排列，再以simple-statistics之sum(Kahan–Babuska補償加總)求得，故結果與各項之次序無關(逐位相同)；補償加總非任意精度，正負大量相消而餘量遠小於各項者仍可能有捨入誤差。量級近Number.MAX_VALUE而合計中途溢位者，改以正負交錯之次序重算，總和本身超出範圍者再以2之冪縮小，真值可表示時不因溢位而成為NaN或0。
 * labels之−1表示不屬任何群，該項回NaN。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：sum、cnt之非有效數字視為缺值並保留位置，該項不計入其群之合計且回NaN；labels之非有效數字(null、NaN等)視為缺值(同−1)；數字字串轉數值後使用。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shrinkMean.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} sum 輸入逐項之合計陣列(陣列或型別陣列)
 * @param {Array} cnt 輸入逐項之次數陣列，與sum等長，有效數字須>= 0，負數拋錯invalid cnt[i]: must be a non-negative number or a missing value
 * @param {Array} labels 輸入逐項之群號陣列，與sum等長，有效數字須為−1至K − 1之整數(−1為不屬任何群)，其餘拋錯invalid labels[i]: must be an integer from -1 to K - 1 or a missing value
 * @param {Integer} K 輸入群號之個數(群號0至K − 1)，正整數(可為數字字串)，無效拋錯invalid K: must be a positive integer
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Number} [opt.c=5] 輸入收縮常數，>= 0之數(可為數字字串)，決定輸出之口徑(嚴格鍵)：undefined、null為未給而用預設5，其餘給了而無效時拋錯invalid opt.c: must be a non-negative number，預設5
 * @returns {Array} 回傳逐項之所屬群之收縮平均陣列(一般陣列；不屬任何群或缺值之項為NaN)
 * @example
 *
 * console.log(poolByGroup([10, 2, -3, 6], [5, 1, 1, 2], [0, 0, -1, 1], 2))
 * // => [ 1.0909090909090908, 1.0909090909090908, NaN, 0.8571428571428571 ]
 *
 * console.log(poolByGroup([10, 2], [5, 1], [0, 0], 1, { c: 0 }))
 * // => [ 2, 2 ]
 *
 */
function poolByGroup(sum, cnt, labels, K, opt) {
    let s = readNums(sum, 'sum')
    let k = readNonNegNums(cnt, 'cnt')
    if (k.length !== s.length) {
        throw fail('cnt', 'an array with the same length as sum')
    }
    let nK = readInt(K, 'K', { min: 1 }, 'a positive integer')
    let g = readArr(labels, 'labels', (x, i) => {
        let u = toNum(x)
        if (Number.isNaN(u) || iseint(x, { min: -1, max: nK - 1 })) {
            return u
        }
        throw fail(`labels[${i}]`, 'an integer from -1 to K - 1 or a missing value')
    })
    if (g.length !== s.length) {
        throw fail('labels', 'an array with the same length as sum')
    }
    let rd = readOpt('poolByGroup', opt)
    let c = Number(rd.strict('c', 5, (u) => isenum(u, { min: 0 }), 'a non-negative number'))
    let n = s.length

    //各群之成員之合計與次數(只取群號 >= 0 且 sum、cnt 皆有效之項)
    let ok = (i) => g[i] >= 0 && !Number.isNaN(s[i]) && !Number.isNaN(k[i])
    let gS = new Map()
    let gC = new Map()
    for (let i = 0; i < n; i++) {
        if (!ok(i)) {
            continue
        }
        if (!gS.has(g[i])) {
            gS.set(g[i], [])
            gC.set(g[i], [])
        }
        gS.get(g[i]).push(s[i])
        gC.get(g[i]).push(k[i])
    }
    let score = new Map()
    for (let [gi, arr] of gS) {
        let num = sumScaled(arr)
        let den = sumScaled([...gC.get(gi), c]) //分母之各項(次數與c)一起合計
        score.set(gi, den.v > 0 ? (num.v / den.v) * (den.s / num.s) : 0)
    }

    let out = new Array(n)
    for (let i = 0; i < n; i++) {
        out[i] = ok(i) ? score.get(g[i]) : NaN
    }
    return out
}


export default poolByGroup
