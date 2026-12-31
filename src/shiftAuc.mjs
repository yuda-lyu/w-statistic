import { fail, finiteOf, readNums, readLabels, readStrata, readNonNegInts, readInt, readObj, readList, readOpt } from './core/check.mjs'
import { aucOf, maxAbs, meanFinite, nullSummary, readShifts, chkSegPhase, shiftedIndex } from './core/shift.mjs'


/**
 * 計算AUC之循環位移檢驗(對照為目標序列於段內循環位移後之同一統計量)
 *
 * 統計量v = 各序列之「各層之AUC − 0.5之平均」之平均(皆取有限值之平均；AUC經simple-statistics之wilcoxonRankSum，同rocAuc)。
 * 第j條序列只用[lo, hi)內分數為有效數字之根；給strata時依層分組(層為缺值者不用)，層內比較。
 * 位移sh時，第i根之目標取label[lo + ((i − lo) + (sh mod span)) mod span](span = hi − lo；分數與層不動，目標移動；先取模再相加，位移極大時不失精度)。
 * 零假設：目標序列與「分數、層」之配對於段內循環位移下可互換(目標與分數無關)。分層時目標之位移跨層，故檢驗的是「整段之無關」而非「層內無增量」；要檢層內增量者須改以層內位移，或以同結構之無訊號資料模擬校準。
 * 有效性之前提：目標相對於分數於段內循環位移時聯合分佈不變(循環可互換)；實務上分數與目標至少一方之持續長度遠短於段長；兩側皆持續(如趨勢狀態配位階化之分數)時，即使完整循環群亦可偏寬鬆，須以同結構之無訊號資料模擬校準。
 * 單段(或各段等長)、margin為0且以全部可用位移時p為精確之置換p；以抽樣之位移時為對抽樣之平均(位移須與資料無關地均勻抽出，見makeShifts)。
 * z = (v − 對照之平均) ÷ 對照之母體標準差(單格之描述，對照之有限值全同者NaN；族內校正由familyMaxZ另以實際值與對照值一起標準化)；單尾p = (對照 >= / <= v之個數 + 不可算之對照之個數 + 1) ÷ (S + 1)，S為位移之個數，解析度下限pMin = 1 ÷ (S + 1)；不可算之對照(位移後之統計量為NaN，如位移後無成立之根)兩尾皆算為不利於實際值(保守；自S剔除會使p偏寬鬆)，個數為nMissing；比較時相差在1e-13 × 尺度內者算同值(保守)，尺度為下列各值之最大絕對值：實際值v、有限之對照值，及合成v之各項(各序列各層之AUC − 0.5)；故各層或各序列相消而v理應為0、只剩捨入者，與同為0之對照值算同值。平均與標準差先減去對照之平均(只在每個值之相減皆精確時；近常數之對照不失離差)、再以2之冪縮放後以補償加總計算，極端量級不溢位；絕對誤差約為ε × 對照之最大絕對值(極端量級混合而相消者相對於真值可大)；z之中間量溢位時改以原單位相除，真值接近Number.MAX_VALUE者仍可因末位之誤差而為±Infinity。
 * 位移須為非負整數、對每段之長度取模後皆非0且彼此相異(重複之位移會使p偏寬鬆，故拒收)；給opt.step時，段長與位移須為其倍數；序列給phase時須給opt.step，且段內相位須連續(phase[i] = (phase[lo] + i − lo) mod step)，否則拋錯(缺根須先以缺值之列補齊格點)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：score之無效元素視為缺值；label之有效數字須為0或1；strata之有效數字須為非負整數。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} series 輸入序列陣列，每個元素為{ score, label, lo, hi, strata, phase }：score分數、label目標(0、1或缺值)、lo起點(含)、hi終點(不含，lo < hi <= 長度)、strata層(選配，非負整數或缺值)、phase相位(選配，非負整數)，各陣列等長
 * @param {Array} shifts 輸入位移陣列(例如makeShifts之結果)，非負整數，對各段長取模後皆非0且相異
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.step=null] 輸入相位之單位正整數，給了才檢查段長與位移，給了而無效時拋錯(嚴格鍵)，預設null
 * @returns {Object} 回傳{ v, each, nul, shifts, mean, sd, z, pHigh, pLow, nShift, nMissing, pMin }：v實際之統計量、each各序列之值、nul各位移之統計量、shifts所用之位移(供familyMaxZ核對)、nShift為S、nMissing為不可算之對照之個數
 * @example
 *
 * let score = [1, 2, 3, 4, 5, 6, 7, 8]
 * let label = [0, 0, 0, 0, 1, 1, 1, 1]
 * let r = shiftAuc([{ score, label, lo: 0, hi: 8 }], [1, 2, 3, 4, 5, 6, 7])
 * console.log(r.v, r.pHigh, r.nShift)
 * // => 0.5 0.125 7 (實際之AUC = 1, 高於全部7個對照)
 *
 */
function shiftAuc(series, shifts, opt) {
    let L = readList(series, 'series')
    if (L.n < 1) {
        throw fail('series', 'a non-empty array of { score, label, lo, hi }')
    }
    let rd = readOpt('shiftAuc', opt)
    let step = rd.strictInt('step', null, { min: 1 }, 'a positive integer')
    let prep = []
    for (let j = 0; j < L.n; j++) {
        let nm = `series[${j}]`
        let get = readObj(L.at(j), nm)
        let s = readNums(get('score'), `${nm}.score`)
        let n = s.length
        let y = readLabels(get('label'), `${nm}.label`)
        if (y.length !== n) {
            throw fail(`${nm}.label`, 'an array with the same length as score')
        }
        let lo = readInt(get('lo'), `${nm}.lo`, { min: 0 }, 'a non-negative integer')
        let hi = readInt(get('hi'), `${nm}.hi`, { min: 0 }, 'a non-negative integer')
        if (!(lo < hi && hi <= n)) {
            throw fail(`${nm}.hi`, 'an integer with lo < hi <= the length of score')
        }
        let st = null
        let vst = get('strata')
        if (vst !== undefined && vst !== null) {
            st = readStrata(vst, `${nm}.strata`)
            if (st.length !== n) {
                throw fail(`${nm}.strata`, 'an array with the same length as score')
            }
        }
        let ph = null
        let vph = get('phase')
        if (vph !== undefined && vph !== null) {
            ph = readNonNegInts(vph, `${nm}.phase`)
            if (ph.length !== n) {
                throw fail(`${nm}.phase`, 'an array with the same length as score')
            }
        }
        chkSegPhase(nm, lo, hi, step, ph)
        //groups, 層 → 段內分數有效之根(依根序)
        let groups = new Map()
        for (let i = lo; i < hi; i++) {
            if (!Number.isFinite(s[i])) {
                continue
            }
            let g = st === null ? 0 : st[i]
            if (Number.isNaN(g)) {
                continue
            }
            if (!groups.has(g)) {
                groups.set(g, [])
            }
            groups.get(g).push(i)
        }
        let keys = [...groups.keys()].sort((a, b) => a - b)
        prep.push({ s, y, lo, span: hi - lo, groups: keys.map((g) => groups.get(g)) })
    }
    let sh = readShifts(shifts, prep.map((p) => p.span), step)

    //stat, 位移 k 之統計量
    let stat = (k) => {
        let terms = []
        let each = prep.map((p) => {
            let r = k % p.span
            let vals = p.groups.map((idx) => {
                let pos = []
                let neg = []
                for (let i of idx) {
                    let lab = p.y[shiftedIndex(i, p.lo, p.span, r)]
                    if (lab === 1) {
                        pos.push(p.s[i])
                    }
                    else if (lab === 0) {
                        neg.push(p.s[i])
                    }
                }
                return aucOf(pos, neg) - 0.5
            })
            for (let v of finiteOf(vals)) { //逐一加入: 層數可達數十萬, 展開為引數會超出呼叫堆疊
                terms.push(v)
            }
            return meanFinite(vals)
        })
        return { v: meanFinite(each), each, terms }
    }
    let r0 = stat(0)
    let nul = sh.map((k) => stat(k).v)
    return { v: r0.v, each: r0.each, nul, shifts: sh, ...nullSummary(r0.v, nul, maxAbs(r0.terms)) }
}


export default shiftAuc
