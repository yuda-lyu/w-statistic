import { readOpt } from './core/check.mjs'
import { meanFinite } from './core/shift.mjs'
import { readSeries, valueOf, readCommonOpt } from './core/aucInc.mjs'


/**
 * 計算扣除共變量之分層AUC增量(分數對目標之區隔力中，超出1 ~ 2個共變量所能解釋者)
 *
 * 一序列之值：於評估之根([lo, hi)內目標為0或1、各共變量皆為有效數字，且分數為有效數字者)上，①以最小平方把分數對共變量(含截距)迴歸、取殘差(經simple-statistics之linearRegression；兩個共變量時依Frisch–Waugh–Lovell定理以三次單變量迴歸求得，不形成正規方程式)；②依分層之共變量(covariates[opt.strataBy]，須為0至1之位階)之k等分分層(同gradeQuantile，含其容差1e-9)；③各層內殘差對目標之AUC − 0.5(同值取半；U經simple-statistics之wilcoxonRankSum)，以「正樣本數 × 負樣本數」加權平均，即(Σ U − 0.5 Σ P×N) ÷ Σ P×N(無正負皆有之層者NaN)。
 * 統計量v = 可計之序列(正、負樣本皆 >= opt.minClass；於上列評估之根上計數)之值之等權平均(有限值之平均)；無可計之序列者NaN。
 * 退化之處置：兩共變量於所用之根之相關r滿足1 − r² <= 1e-12時視為共線，只以分層之共變量迴歸(其於所用之根全同時改用另一個)；於所用之根全同之共變量不入迴歸；分數全同者殘差全為0；殘差平方和 <= 1e-16 × 分數之離差平方和者視為完全由共變量解釋，殘差全取0(捨入之殘差次序任意，不截零則AUC會把捨入變成假增量；代價為真實殘差小於分數離差之1e-8者亦視為0)。
 * opt.regress為false時不迴歸(殘差即分數)；opt.layers為1時不分層；兩者皆是時一序列之值即AUC − 0.5(同rocAuc − 0.5)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：score與非分層之共變量之無效元素視為缺值；分層之共變量之有效數字須在0至1；label之有效數字須為0或1。檢驗見shiftAucIncrement。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-aucIncrement.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} series 輸入序列陣列，每個元素為{ score, label, covariates, lo, hi }：score分數、label目標(0、1或缺值)、covariates為1或2個共變量序列之陣列(各序列之個數須相同；分層之共變量為0至1之位階或缺值)、lo起點(含)、hi終點(不含，lo < hi <= 長度)，各陣列等長
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.layers=10] 輸入分層數，1至1000000之整數，給了而無效時拋錯(決定口徑之嚴格鍵)，預設10
 * @param {Integer} [opt.strataBy=0] 輸入分層之共變量於covariates之序，非負整數且小於covariates之個數，給了而無效時拋錯(嚴格鍵)，預設0
 * @param {Integer} [opt.minClass=30] 輸入可計之序列之正、負樣本數之下限正整數，給了而無效時拋錯(嚴格鍵)，預設30
 * @param {Boolean} [opt.regress=true] 輸入是否扣除共變量(迴歸取殘差)布林值，給了而非布林時拋錯(嚴格鍵)，預設true
 * @returns {Object} 回傳{ v, each, eligible, detail }：v統計量、each各序列之值(不可計者NaN)、eligible各序列是否可計、detail各序列之{ v, nPos, nNeg, w(Σ P×N), layers: [{ nPos, nNeg, u }](u為該層之U，正或負為空者NaN), cov(實際入迴歸之共變量之序), exact(是否判為完全解釋) }
 * @example
 *
 * let base = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95]
 * let label = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]
 * let score = base.map((b, i) => b + 0.01 * label[i])
 * let r = aucIncrement([{ score, label, covariates: [base], lo: 0, hi: 10 }], { layers: 1, minClass: 1 })
 * console.log(r.v)
 * // => 0.5 (扣除基準後之殘差完全區隔目標)
 *
 * let r2 = aucIncrement([{ score: base, label, covariates: [base], lo: 0, hi: 10 }], { layers: 1, minClass: 1 })
 * console.log(r2.v, r2.detail[0].exact)
 * // => 0 true (分數即基準: 無增量)
 *
 */
function aucIncrement(series, opt) {
    let rd = readOpt('aucIncrement', opt)
    let { layers, strataBy, minClass, regress } = readCommonOpt(rd)
    let { prep } = readSeries(series, layers, strataBy, false, null)
    let detail = prep.map((P) => valueOf(P, (i) => P.s[i], layers, regress, strataBy))
    let eligible = detail.map((d) => d.nPos >= minClass && d.nNeg >= minClass)
    let each = detail.map((d, j) => (eligible[j] ? d.v : NaN))
    return { v: meanFinite(each), each, eligible, detail }
}


export default aucIncrement
