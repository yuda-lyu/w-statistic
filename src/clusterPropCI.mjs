import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import { mean as ssMean, sampleStandardDeviation, sampleWithReplacement } from 'simple-statistics'
import jt from './jStat.mjs'
import arrQuantile7 from './arrQuantile7.mjs'
import { fail, toNum, readObj, readList, readInt, readOpt } from './core/check.mjs'
import { uniformOf } from './core/rng.mjs'


//readRates, 各群之比例: 元素為一般物件者為 { hit, n }(hit 為 0 至 n 之整數, n 為正整數, 比例 = hit ÷ n); 其餘元素之有效數字(wsemi isenum; 數字字串亦可)須在 [0, 1] 為比例;
//非有效數字(null、undefined、標記字串、NaN、±Infinity、布林、陣列、非一般物件等)為缺值之群, 不計入(統計類例外, 規則帳本 R4); 讀元素拋錯者拋 'a readable value'
let readRates = (data) => {
    let L = readList(data, 'data')
    let rates = []
    let nSkip = 0
    for (let i = 0; i < L.n; i++) {
        let nm = `data[${i}]`
        let x = L.at(i)
        let obj
        try {
            obj = isPlainObj(x)
        }
        catch (err) {
            throw fail(nm, 'a readable value')
        }
        if (obj) {
            let get = readObj(x, nm)
            let n = readInt(get('n'), `${nm}.n`, { min: 1 }, 'a positive integer')
            let hit = readInt(get('hit'), `${nm}.hit`, { min: 0, max: n }, `an integer from 0 to ${nm}.n`)
            rates.push(hit / n)
            continue
        }
        let u = toNum(x)
        if (Number.isNaN(u)) {
            nSkip++
            continue
        }
        if (!(u >= 0 && u <= 1)) {
            throw fail(nm, 'a proportion within [0, 1], an object { hit, n } or a missing value')
        }
        rates.push(u)
    }
    return { rates, nSkip }
}


/**
 * 計算群集層級之比例之信賴區間(以群為獨立單位：各群之比例之等權平均之t區間與群集自助法區間，判定取兩者之較嚴者)
 *
 * 適用於「同一群內之各量非獨立(如共用同一組對齊或錯開而同時命中)、群與群之間才獨立」之比例：以k個群之比例p_1 … p_k為k個獨立之觀測，平均m = Σ p ÷ k(各群等權，不依群內之量數加權)。
 * t區間：m ± t × s ÷ √k，s為各群之比例之樣本標準差(n − 1；simple-statistics之sampleStandardDeviation)，t為自由度k − 1之Student-t之(1 + level) ÷ 2分位(jStat之studentt.inv，同studentTInv所用)；常態近似，界可落在0至1之外(不夾值)。
 * 群集自助法(百分位法)：重抽k個群(可重複；simple-statistics之sampleWithReplacement)共opt.count次，各次取比例之平均，取其(1 − level) ÷ 2與(1 + level) ÷ 2之第7型分位(同arrQuantile7)；界不超出各群之比例之最小值與最大值。
 * lo = 兩法之下界之較大者，hi = 兩法之上界之較小者(兩區間之交集)：以「下界不高於門檻c」判定比例不超過c、以「上界不低於c」判定比例不低於c時，皆為兩法中較嚴者。兩區間不相交時(level甚小、各群比例甚偏)lo > hi。
 * 檢定力：k小時兩法皆粗(k = 10時t之係數約2.26)，只抓得到嚴重之偏離；自助法於k小時偏窄(未乘√(k ÷ (k − 1)))、t法於比例接近0或1時偏離常態，故取兩者之交集。
 * 亂數：預設以種子opt.seed之偽亂數(wsemi之pseudoRandom，本套件所需之wsemi 1.9.100起為標準MT19937序列，同種子得同結果)，或以opt.rng自給[0, 1)之亂數函數(與opt.seed擇一)；須跨亂數源版本逐位重現者以opt.rng自給亂數源。
 * 元素：一般物件為{ hit, n }(比例 = hit ÷ n)；其餘元素之有效數字須為0至1之比例(可為數字字串)；非有效數字之元素為缺值之群，不計入(nSkip)；有效之群少於2個時t與自助法之界皆為NaN。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-clusterPropCI.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} data 輸入各群之比例陣列，元素為0至1之比例(可為數字字串)或{ hit, n }(hit為0至n之整數，n為正整數)，無效時拋錯(訊息帶索引)；非有效數字之元素視為缺值之群
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Number} [opt.level=0.95] 輸入雙尾之信賴水準，0至1之間(不含端點)之數，給了而無效時拋錯(檢驗設計之嚴格鍵)，預設0.95
 * @param {Integer} [opt.count=20000] 輸入自助法之重抽次數，1至10000000之整數，給了而無效時拋錯(嚴格鍵)，預設20000
 * @param {Integer} [opt.seed=1] 輸入種子，0至4294967295之整數，給了而無效時拋錯(決定可重現性之嚴格鍵)，預設1
 * @param {Function} [opt.rng=null] 輸入自給之亂數函數，回傳[0, 1)之數，與opt.seed擇一，給了而非函數或回傳值無效時拋錯(嚴格鍵)，預設null
 * @returns {Object} 回傳{ k, nSkip, rates, mean, sd, t: { q, lo, hi }, boot: { lo, hi }, lo, hi }：k為計入之群數、nSkip為缺值之群數、rates為計入之各群之比例、mean為其平均(k為0時NaN)、sd為樣本標準差、t.q為t之分位、lo與hi為兩法之交集之下界與上界
 * @example
 *
 * let r = clusterPropCI([0, 0.05, 0.15, 0, 0, 0, 0.1, 0, 0, 0.3])
 * console.log(r.k, r.mean.toFixed(3), r.t.lo.toFixed(4), r.boot.lo.toFixed(4), r.lo === Math.max(r.t.lo, r.boot.lo))
 * // => 10 0.060 -0.0111 0.0100 true (自助法之界依預設之亂數源wsemi 1.9.100之pseudoRandom；舊亂數源(1.9.99以前)之此例亦為0.0100)
 *
 * let r2 = clusterPropCI([{ hit: 3, n: 20 }, { hit: 0, n: 20 }, { hit: 1, n: 20 }], { level: 0.9, count: 5000, seed: 7 })
 * console.log(r2.rates, r2.t.q.toFixed(4))
 * // => [ 0.15, 0, 0.05 ] 2.9200
 *
 */
function clusterPropCI(data, opt) {
    let rd = readOpt('clusterPropCI', opt)
    let level = Number(rd.strict('level', 0.95, (v) => {
        let u = toNum(v)
        return u > 0 && u < 1
    }, 'a number between 0 and 1 (exclusive)'))
    let count = rd.strictInt('count', 20000, { min: 1, max: 10000000 }, 'an integer from 1 to 10000000')
    let seed = rd.strictInt('seed', null, { min: 0, max: 4294967295 }, 'an integer from 0 to 4294967295')
    let rng = rd.strict('rng', null, (v) => typeof v === 'function', 'a function')
    if (seed !== null && rng !== null) {
        throw fail('opt.rng', 'omitted when opt.seed is given')
    }
    let { rates, nSkip } = readRates(data)
    let k = rates.length
    //meanOf, 平均; 總和之捨入可使結果超出原值之範圍(如 0.2 三個得 0.20000000000000004), 夾回 [最小, 最大]
    let mn = rates[0]
    let mx = rates[0]
    for (let i = 1; i < k; i++) {
        mn = Math.min(mn, rates[i])
        mx = Math.max(mx, rates[i])
    }
    let meanOf = (a) => Math.min(mx, Math.max(mn, ssMean(a)))
    let out = { k, nSkip, rates, mean: k > 0 ? meanOf(rates) : NaN, sd: NaN, t: { q: NaN, lo: NaN, hi: NaN }, boot: { lo: NaN, hi: NaN }, lo: NaN, hi: NaN }
    if (k < 2) {
        return out
    }
    let m = out.mean
    //全同者標準差為 0(同上, 不留捨入)
    let sd = mn === mx ? 0 : sampleStandardDeviation(rates)
    //(1 + level) ÷ 2 之分位以下尾 (1 − level) ÷ 2 求之(t 分布對稱; level 近 1 時 (1 + level) ÷ 2 捨入成 1 而得 Infinity)
    let q = -jt.studentt.inv((1 - level) / 2, k - 1)
    let half = q * sd / Math.sqrt(k)
    let t = { q, lo: m - half, hi: m + half }
    let src = uniformOf(seed, rng)
    let bs = new Array(count)
    for (let b = 0; b < count; b++) {
        bs[b] = meanOf(sampleWithReplacement(rates, k, src))
    }
    let boot = { lo: arrQuantile7(bs, (1 - level) / 2), hi: arrQuantile7(bs, (1 + level) / 2) }
    return { ...out, sd, t, boot, lo: Math.max(t.lo, boot.lo), hi: Math.min(t.hi, boot.hi) }
}


export default clusterPropCI
