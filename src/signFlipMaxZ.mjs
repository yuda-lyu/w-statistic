import range from 'lodash-es/range.js'
import isfun from 'wsemi/src/isfun.mjs'
import { sum as ssSum } from 'simple-statistics'
import { fail, readNums, readInt, readList, readOpt, pow2Of } from './core/check.mjs'
import { uniformOf } from './core/rng.mjs'


//TIE_Z, 翻號後之統計量與實際者比較時之同值容差(z 無單位; 同 familyMaxZ): 數學上相等而因捨入相差數個 ULP 者算同值(保守)
let TIE_Z = 1e-9


//STEP_DESC, opt.step 之描述
let STEP_DESC = 'a positive integer less than len'


//scaleArr, 以 2 之冪縮放使最大絕對值落在 [1, 2)(統計量與尺度無關; 極端量級不溢位或下溢)
let scaleArr = (a) => {
    let m = 0
    for (let u of a) {
        m = Math.max(m, Math.abs(u))
    }
    let sc = pow2Of(m)
    return a.map((u) => u * sc)
}


//readSeries, 全部序列: 非空、等長、無缺值; 回傳縮放後之 Float64Array 陣列
let readSeries = (series) => {
    let L = readList(series, 'series')
    if (L.n < 1) {
        throw fail('series', 'a non-empty array of numeric arrays with the same length')
    }
    let xs = []
    for (let j = 0; j < L.n; j++) {
        let nm = `series[${j}]`
        let x = readNums(L.at(j), nm)
        if (x.length < 1) {
            throw fail(nm, 'a non-empty array')
        }
        if (j > 0 && x.length !== xs[0].length) {
            throw fail(nm, 'an array with the same length as series[0]')
        }
        let i = x.findIndex((u) => Number.isNaN(u))
        if (i >= 0) {
            throw fail(`${nm}[${i}]`, 'a number')
        }
        xs.push(scaleArr(x))
    }
    return xs
}


//weightsOf, 一條序列自起點 o 切塊之塊和 b ÷ √Σb²(頭塊 [0, o)、其後每 len 個一塊, 頭尾不足 len 之塊皆保留); 塊和全為 0 者回 null
let weightsOf = (x, len, o) => {
    let b = []
    if (o > 0) {
        b.push(ssSum(x.slice(0, o)))
    }
    for (let t = o; t < x.length; t += len) {
        b.push(ssSum(x.slice(t, t + len)))
    }
    let u = scaleArr(b)
    let q = ssSum(u.map((v) => v * v))
    return q > 0 ? u.map((v) => v / Math.sqrt(q)) : null
}


//flipAt, 單一起點之整塊翻號: 回傳各序列之 z、族內 p、各自之 p(塊和全為 0 之序列為 NaN), 與參與翻號之塊數 K、翻號次數、是否窮舉、可得之最小 p
let flipAt = (xs, len, o, count, src) => {
    let W = xs.map((x) => weightsOf(x, len, o))
    let use = []
    W.forEach((w, j) => {
        if (w !== null) {
            use.push(j)
        }
    })

    //參與翻號之塊: 全部序列之塊和皆為 0 之塊, 翻號對其無作用, 不計
    let keep = []
    if (use.length > 0) {
        W[use[0]].forEach((v, k) => {
            if (use.some((j) => W[j][k] !== 0)) {
                keep.push(k)
            }
        })
    }
    let K = keep.length
    let w = use.map((j) => keep.map((k) => W[j][k]))
    let z = w.map((a) => ssSum(a))

    //窮舉(含實際之一組)或隨機抽(另加實際之一組)
    let exact = 2 ** K <= count
    let nFlip = exact ? 2 ** K : count
    let base = exact ? 0 : 1
    let cp = z.map(() => base)
    let cr = z.map(() => base)
    let sg = new Float64Array(K)
    for (let f = 0; f < nFlip; f++) {
        for (let k = 0; k < K; k++) {
            sg[k] = (exact ? ((f >> k) & 1) === 0 : src() < 0.5) ? 1 : -1
        }
        let m = -Infinity
        for (let i = 0; i < w.length; i++) {
            let s = 0
            for (let k = 0; k < K; k++) {
                s += sg[k] * w[i][k]
            }
            m = Math.max(m, s)
            if (s >= z[i] - TIE_Z) {
                cr[i]++
            }
        }
        for (let i = 0; i < w.length; i++) {
            if (m >= z[i] - TIE_Z) {
                cp[i]++
            }
        }
    }
    let out = { z: xs.map(() => NaN), p: xs.map(() => NaN), pRaw: xs.map(() => NaN), K, nFlip, exact, pMin: 1 / (nFlip + base) }
    use.forEach((j, i) => {
        out.z[j] = z[i]
        out.p[j] = cp[i] / (nFlip + base)
        out.pRaw[j] = cr[i] / (nFlip + base)
    })
    return out
}


/**
 * 計算多條同一時間軸之序列之整塊翻號檢定之族內校正(全部序列之最大統計量；單尾，檢總和大於0者)
 *
 * 同時檢多條序列(如多個方案之逐期超額)之總和而挑最好者時，逐條之p會偏寬鬆；本函數把時間軸切成連續而長len之塊，同一塊之值整塊一起變號，
 * 同一塊之正負號用於全部序列(保留序列間之相依)，以「全部序列之統計量之最大值」之分布作為對照(max-T)。
 * 統計量z = Σb ÷ √(Σb²)，b為該序列之各塊之和；分母不隨翻號改變。頭尾不足len之塊皆保留(各起點之分子皆為序列之總和)。
 * 族內p = 翻號後之最大統計量 >= 該序列之z之比例；pRaw為只看該序列自己者(同值容差1e-9，算同值，保守)。
 * 參與翻號之塊數為K(全部序列之塊和皆為0之塊，翻號無作用，不計)：2^K <= opt.count時窮舉全部正負號(含實際之一組)，p = 個數 ÷ 2^K；否則隨機抽opt.count次，p = (1 + 個數) ÷ (1 + opt.count)。
 * p不小於pMin(窮舉為1 ÷ 2^K；隨機為1 ÷ (1 + opt.count))，如K為7時不小於0.0078；窮舉時各序列之p另不小於1 ÷ 2^(該序列之塊和非0之塊數)。序列愈多，須愈多塊才看得到同樣之效果。
 *
 * 起點：預設塊界自第0個元素起算；同一筆資料換一個起點，結論可能不同。給opt.step時，另取起點step、2 × step、…(小於len)各算一次，各序列之p與pRaw取各起點之最大者(最保守；len為step之倍數時，塊界平移step之倍數不改變窮舉所得之結論；隨機抽者另有抽樣誤差，結論仍可能改變，要不變須使opt.count不小於2^K)，
 * z取p所在之起點者(同值取較前之起點)；nBlock、nFlip、pMin為塊數最少之起點者(塊和全為0之起點不計)，exact為各起點皆窮舉；各起點之塊數不同，故p可能出自另一個起點，不一定能由nFlip還原。
 * 兩者之比較(模擬：len 28、step 7，元素個數182與301，1、6、20條互相獨立之序列，窮舉，各20000組，名目5%)：
 * - 逐元素獨立者，族內誤判率為不移動4.5%～5.0%、移動0.2%～2.5%。
 * - 每14個元素換一次狀態者(塊界切開狀態，鄰塊略相依)，不移動6.4%～8.5%(高於名目)、移動0.9%～4.3%。
 * - 檢出率(一條序列之期望總和為其標準差之2.5倍)平均為不移動44.9%、移動33.2%；塊界移動7個元素時，不移動者有13.0%之資料改變結論，移動者不變。
 * 鄰塊可能相依，或要結論不隨起點改變時，給opt.step；代價為檢出率較低。
 *
 * 前提：①無效果時各塊之和以0為中心對稱；②塊與塊之間獨立(len須長於相依之長度)。不符者p偏寬鬆，序列愈多愈嚴重；以下為模擬之族內誤判率(名目5%，len 28，不移動起點，元素個數182與301，各20000組)：
 * - 平時小賺而少數塊大賠者(各塊以0.9之機率為1/3、0.1之機率為-3，塊界與len對齊)失效：1條47.9%與31.0%，6條98.0%與89.5%。
 * - 相依長於塊長者(每42個元素換一次狀態)：1條12.3%與12.5%，6條21.1%與22.4%。
 * 本函數以翻號為對照而檢單尾之總和，familyMaxZ以循環位移為對照而檢雙尾之配對關係，兩者之零假設不同，不可互代。
 * 亂數：預設以種子opt.seed之偽亂數(wsemi之pseudoRandom，同種子得同結果)；或以opt.rng自給[0, 1)之亂數函數(與opt.seed擇一)；每次翻號依塊之次序各取一數，小於0.5者為正。窮舉者不用亂數。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：各序列等長且不得有缺值(有缺值即拋錯；缺一根即使該塊之和無意義，由呼叫端決定補值)。塊和全為0之序列(含全零)之z、p、pRaw為NaN，不參與最大值；理論上為0而只剩捨入殘差者(如0.1 + 0.2 - 0.3)不視為0，照常給p，須由呼叫端先歸零。全同之非0序列與幾乎為常數者不屬退化，照常給值：z等於或趨近±√K，窮舉時正者pRaw為可得之最小值1 ÷ 2^K(K為12者0.00024)、負者pRaw為1；p為族內校正後之值，另有序列者可大於pRaw；blockSumTest對全同值則為NaN。各序列先以2之冪縮放，尺度不影響結果。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-signFlipMaxZ.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} series 輸入序列陣列，每個元素為等長之數值陣列或型別陣列(可為數字字串)，非空、等長且無缺值，無效時拋錯(訊息帶索引)
 * @param {Integer} len 輸入塊長(元素個數)正整數(可為數字字串)，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.count=1000] 輸入翻號次數，1至10000000之整數，>= 2^K時窮舉，給了而無效時拋錯(檢驗設計之嚴格鍵)，預設1000
 * @param {Integer} [opt.step=null] 輸入起點之步長，小於len之正整數，給了才移動起點，給了而無效時拋錯(嚴格鍵)，預設null
 * @param {Integer} [opt.seed=1] 輸入種子，0至4294967295之整數，給了而無效時拋錯(決定可重現性之嚴格鍵)，預設1
 * @param {Function} [opt.rng=null] 輸入自給之亂數函數，回傳[0, 1)之數，與opt.seed擇一，給了而非函數或回傳值無效時拋錯(嚴格鍵)，預設null
 * @returns {Object} 回傳{ z, p, pRaw, nBlock, nFlip, exact, pMin }：z、p(族內)、pRaw(各序列自己)為依輸入次序之陣列，nBlock為參與翻號之塊數，nFlip為翻號次數，exact為是否窮舉，pMin為可得之最小p
 * @example
 *
 * let a = [3, 1, 2, 2, 4, 1, 1, 3, 2, 2, 5, 1]
 * let b = [1, -2, 0, 1, -1, 2, 1, -1, 0, -2, 1, 1]
 * let r = signFlipMaxZ([a, b], 2)
 * console.log(r.p, r.pRaw, r.nBlock, r.exact, r.pMin)
 * // => [ 0.015625, 0.65625 ] [ 0.015625, 0.5 ] 6 true 0.015625
 *
 * let r2 = signFlipMaxZ([a, b], 4, { step: 2 })
 * console.log(r2.p, r2.nBlock, r2.pMin)
 * // => [ 0.125, 0.6875 ] 3 0.125
 *
 */
function signFlipMaxZ(series, len, opt) {
    let xs = readSeries(series)
    let ln = readInt(len, 'len', { min: 1 }, 'a positive integer')
    let rd = readOpt('signFlipMaxZ', opt)
    let count = rd.strictInt('count', 1000, { min: 1, max: 10000000 }, 'an integer from 1 to 10000000')
    let step = rd.strictInt('step', null, { min: 1 }, STEP_DESC)
    if (step !== null && step >= ln) {
        throw fail('opt.step', STEP_DESC)
    }
    let seed = rd.strictInt('seed', null, { min: 0, max: 4294967295 }, 'an integer from 0 to 4294967295')
    let rng = rd.strict('rng', null, isfun, 'a function')
    if (seed !== null && rng !== null) {
        throw fail('opt.rng', 'omitted when opt.seed is given')
    }
    let src = uniformOf(seed, rng)

    //其餘起點 step、2 × step … < len; 不小於序列長度之起點只切得一塊, 與起點 0 之切法相同, 不重算
    let starts = step === null ? [] : range(step, Math.min(ln, xs[0].length), step)

    //各序列之 p、pRaw 取各起點之最大者
    let r = flipAt(xs, ln, 0, count, src)
    for (let o of starts) {
        let q = flipAt(xs, ln, o, count, src)
        for (let j = 0; j < xs.length; j++) {
            if (Number.isNaN(r.p[j]) || q.p[j] > r.p[j]) {
                r.p[j] = q.p[j]
                r.z[j] = q.z[j]
            }
            if (Number.isNaN(r.pRaw[j]) || q.pRaw[j] > r.pRaw[j]) {
                r.pRaw[j] = q.pRaw[j]
            }
        }
        if (q.K > 0 && (r.K === 0 || q.K < r.K)) { //塊和全為 0 之起點沒有參與檢定, 不取
            r.K = q.K
            r.nFlip = q.nFlip
            r.pMin = q.pMin
        }
        r.exact = r.exact && q.exact
    }
    return { z: r.z, p: r.p, pRaw: r.pRaw, nBlock: r.K, nFlip: r.nFlip, exact: r.exact, pMin: r.pMin }
}


export default signFlipMaxZ
