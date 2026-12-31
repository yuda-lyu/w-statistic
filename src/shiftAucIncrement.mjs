import { finiteOf, readOpt } from './core/check.mjs'
import { maxAbs, meanFinite, nullSummary, readShifts, shiftedIndex } from './core/shift.mjs'
import { readSeries, valueOf, readCommonOpt } from './core/aucInc.mjs'


/**
 * 計算扣除共變量之分層AUC增量之循環位移檢驗(對照為分數於各序列之段內循環位移後之同一統計量)
 *
 * 統計量v同aucIncrement(各序列以分數對共變量迴歸取殘差、依分層之共變量之位階分層、層內AUC − 0.5以P×N加權、可計之序列等權平均)；可計之序列以實際之對齊判定，各位移沿用同一組序列。
 * 位移sh時，第i根(目標、共變量與層之位置)所配之分數取score[lo + ((i − lo) − (sh mod span)) mod span](span = hi − lo)：分數相對於「目標 + 共變量 + 層」整段循環平移，目標、共變量、層不動，迴歸與分層於每個位移重算；同一組位移用於全部序列(各序列於自身之段內取模)。
 * 與shiftAuc之配對相同(位移sh時，分數score[i]與目標label[i + sh]成對)：opt.regress為false且opt.layers為1、各序列皆可計、共變量沒有缺值且用於分層者皆在[0, 1]時，v、nul與shiftAuc之v、nul逐值相同(至捨入)，pHigh、pLow相同(任一共變量缺值之根不論opt.regress皆不計入，使兩種設定用同一批樣本；用於分層者超出[0, 1]即拋錯，只有1層時亦然)。shiftAuc之strata移動的是目標而層不動，檢的是整段之無關；本函數之層隨目標不動、分數移動，檢的是「扣除共變量並於層內比較後之增量」。
 * 單尾p = (對照 >= / <= v之個數 + 不可算之對照之個數 + 1) ÷ (S + 1)(同shiftAuc：S為位移之個數，pMin = 1 ÷ (S + 1)，不可算之對照兩尾皆算為不利於實際值)；比較時相差在1e-13 × 尺度內者算同值，尺度為下列各值之最大絕對值：實際值v、有限之對照值，及合成v之各項(各序列之值each)；z = (v − 對照之平均) ÷ 對照之母體標準差。
 * 位移之要求同shiftAuc：非負整數、對各段長取模後非0且相異；位移之產生用makeShifts，margin預設0(完整循環群)。零假設為「分數相對於目標 + 共變量於段內循環位移下可互換」；分數與目標皆持續(如位階化之慢分數)時，完整循環群亦可偏寬鬆(對照之獨立對齊少，p易偏低)，margin > 0更寬鬆；須以同結構之無訊號資料(如fitSurrogatePanel之合成)模擬校準。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：輸入之處置同aucIncrement；序列給phase時須給opt.step，且段內相位須連續，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-aucIncrement.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} series 輸入序列陣列，每個元素為{ score, label, covariates, lo, hi, phase }：同aucIncrement，另phase相位(選配，非負整數)
 * @param {Array} shifts 輸入位移陣列(例如makeShifts之結果)，非負整數，對各段長取模後皆非0且相異
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.layers=10] 輸入分層數，1至1000000之整數，給了而無效時拋錯(嚴格鍵)，預設10
 * @param {Integer} [opt.strataBy=0] 輸入分層之共變量於covariates之序，給了而無效時拋錯(嚴格鍵)，預設0
 * @param {Integer} [opt.minClass=30] 輸入可計之序列之正、負樣本數之下限正整數，給了而無效時拋錯(嚴格鍵)，預設30
 * @param {Boolean} [opt.regress=true] 輸入是否扣除共變量布林值，給了而非布林時拋錯(嚴格鍵)，預設true
 * @param {Integer} [opt.step=null] 輸入相位之單位正整數，給了才檢查段長與位移，給了而無效時拋錯(嚴格鍵)，預設null
 * @returns {Object} 回傳{ v, each, eligible, nul, shifts, mean, sd, z, pHigh, pLow, nShift, nMissing, pMin }：v實際之統計量、each各序列之值(不可計者NaN)、eligible各序列是否可計、nul各位移之統計量、shifts所用之位移(供familyMaxZ核對)，其餘同shiftAuc
 * @example
 *
 * let n = 40
 * let base = Array.from({ length: n }, (_, i) => ((i * 7) % 40 + 0.5) / 40)
 * let label = Array.from({ length: n }, (_, i) => (i % 2))
 * let score = base.map((b, i) => b + 0.05 * label[i])
 * let r = shiftAucIncrement([{ score, label, covariates: [base], lo: 0, hi: n }], [2, 4, 6, 8, 10, 12, 14], { layers: 2, minClass: 5 })
 * console.log(r.v, r.pHigh, r.nShift)
 * // => 0.5 0.125 7 (實際之增量高於全部7個對照)
 *
 */
function shiftAucIncrement(series, shifts, opt) {
    let rd = readOpt('shiftAucIncrement', opt)
    let { layers, strataBy, minClass, regress } = readCommonOpt(rd)
    let step = rd.strictInt('step', null, { min: 1 }, 'a positive integer')
    let { prep } = readSeries(series, layers, strataBy, true, step)
    let sh = readShifts(shifts, prep.map((p) => p.span), step)
    let act = prep.map((P) => valueOf(P, (i) => P.s[i], layers, regress, strataBy))
    let eligible = act.map((d) => d.nPos >= minClass && d.nNeg >= minClass)
    let each = act.map((d, j) => (eligible[j] ? d.v : NaN))
    let v = meanFinite(each)

    //stat, 位移 k 之統計量: 第 i 根配 score[i − (k mod span)](段內取模; 以 shiftedIndex 之正向位移 span − (k mod span) 表示)
    let stat = (k) => {
        let vals = prep.map((P, j) => {
            if (!eligible[j]) {
                return NaN
            }
            let back = P.span - (k % P.span)
            return valueOf(P, (i) => P.s[shiftedIndex(i, P.lo, P.span, back)], layers, regress, strataBy).v
        })
        return meanFinite(vals)
    }
    let nul = sh.map((k) => stat(k))
    return { v, each, eligible, nul, shifts: sh, ...nullSummary(v, nul, maxAbs(finiteOf(each))) }
}


export default shiftAucIncrement
