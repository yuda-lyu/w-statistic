import { readPanel, fitOf } from './core/surrogate.mjs'


/**
 * 估計無訊號之合成面板之參數(各序列之AR(1) + 跨序列之共同成分；供makeSurrogatePanel產生合成之位階序列)
 *
 * 面板為多條等長(同一時間格點)之位階序列(0至1，如rollingRank之結果)，各序列只用[lo, hi)。
 * 各序列之lag-1自相關r(相鄰兩根皆有值之對，至少30對，否則視為0)換到常態尺度：φ = 2 sin(π r ÷ 6)(高斯關聯結構下位階之相關與常態之相關之關係)，夾於[−0.999, 0.999]。
 * 跨序列之同時相關：每兩條序列於範圍之交集(至少30根)內共同有值之位置(至少30對)之相關，取其平均rhoU，換到常態尺度rho = 2 sin(π rhoU ÷ 6)，夾於[0, 0.99](無可用之對者為0)。
 * 共同成分之係數phiC = φ之平均(夾於±0.999)；各序列成分之係數psi = (φ − rho × phiC) ÷ (1 − rho)(夾於±0.999)，使x = √rho × 共同 + √(1 − rho) × 各自之lag-1約為φ。
 * 相關經本套件之滾動相關之單一視窗(同rollingCorr，任一方全同者不可算)；平均經simple-statistics之mean。
 * 限制：AR(1)只保留lag-1之記憶，長記憶(如慢分數)之結構不保留；跨序列只保留平均之同時相關(各對之相關不同時以平均代之)，不保留落後之交叉相關。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：value之非有效數字視為缺值；有效數字須在0至1，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-surrogatePanel.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} series 輸入序列陣列，每個元素為{ value, lo, hi }：value位階序列(0至1或缺值；各序列等長)、lo起點(含)、hi終點(不含，lo < hi <= 長度)
 * @returns {Object} 回傳{ phi, rho, phiC, psi, rhoU, nPair }：phi各序列之常態尺度之lag-1係數、rho常態尺度之共同成分之比例、phiC共同成分之AR(1)係數、psi各序列成分之AR(1)係數、rhoU位階之同時相關之平均、nPair採用之序列對數
 * @example
 *
 * let a = Array.from({ length: 200 }, (_, i) => (Math.sin(i / 10) + 1) / 2)
 * let b = a.map((v, i) => (i % 2 === 0 ? v : 1 - v))
 * let m = fitSurrogatePanel([{ value: a, lo: 0, hi: 200 }, { value: b, lo: 0, hi: 200 }])
 * console.log(m.phi[0] > 0.99, m.phi[1] < 0, m.nPair)
 * // => true true 1
 *
 */
function fitSurrogatePanel(series) {
    return fitOf(readPanel(series))
}


export default fitSurrogatePanel
