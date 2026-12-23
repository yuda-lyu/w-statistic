import isfun from 'wsemi/src/isfun.mjs'
import { fail, readObj, readList, readNum, readOpt } from './core/check.mjs'
import { uniformOf } from './core/rng.mjs'
import { readPanel, gaussOf, panelOf } from './core/surrogate.mjs'


//readModel, fitSurrogatePanel 之結果(只用 rho、phiC、psi): rho 為 [0, 1) 之數, phiC 與 psi 之各元素為 (−1, 1) 之數(皆收數字字串), psi 之個數須同序列數
let readModel = (model, nSeries) => {
    let get = readObj(model, 'model')
    let rho = readNum(get('rho'), 'model.rho', { min: 0, lt: 1 }, 'a number within [0, 1)')
    let phiC = readNum(get('phiC'), 'model.phiC', { gt: -1, lt: 1 }, 'a number within (-1, 1)')
    let L = readList(get('psi'), 'model.psi')
    if (L.n !== nSeries) {
        throw fail('model.psi', 'an array with one coefficient for each series')
    }
    let psi = []
    for (let j = 0; j < L.n; j++) {
        psi.push(readNum(L.at(j), `model.psi[${j}]`, { gt: -1, lt: 1 }, 'a number within (-1, 1)'))
    }
    return { rho, phiC, psi }
}


/**
 * 產生無訊號之合成面板(各序列之AR(1) + 跨序列之共同成分，經常態分布函數回到0至1之位階)
 *
 * 以fitSurrogatePanel之結果model產生與series同形之合成位階：共同成分c為係數model.phiC之平穩、單位變異之AR(1)，範圍為各序列之[lo, hi)之聯集之首末；各序列成分e為係數model.psi[j]之AR(1)，範圍為該序列之[lo, hi)；值 = Φ(√rho × c + √(1 − rho) × e)(Φ為jStat之常態分布函數)。
 * 缺值之位置與輸入相同：只在[lo, hi)內value為有效數字之位置有值，其餘為NaN；回傳之長度同輸入。合成與目標無關，供以同結構之無訊號資料校準檢驗(如shiftAucIncrement、shiftAuc之偏寬鬆)。
 * 常態亂數以Box–Muller(每兩個均勻亂數得兩個，u <= 1e-300者重取；連續1000次仍如此者拋錯invalid opt.rng: must be a function that returns non-zero numbers within [0, 1))自均勻亂數產生，產生之次序固定(先共同成分、再依序列之序)；均勻亂數預設以種子opt.seed之偽亂數(wsemi之pseudoRandom，本套件所需之wsemi 1.9.100起為標準MT19937序列，同種子得同結果)，或以opt.rng自給[0, 1)之亂數函數(與opt.seed擇一)；須跨亂數源版本逐位重現者以opt.rng自給亂數源。
 * 限制：見fitSurrogatePanel(AR(1)不保留長記憶；跨序列只保留平均之同時相關)；均勻亂數之解析度為2^-32時常態之尾端約至±6.7。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：series之處置同fitSurrogatePanel。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-surrogatePanel.test.mjs Github}
 * @memberOf w-statistic
 * @param {Object} model 輸入fitSurrogatePanel之結果(用其rho、phiC、psi；rho須在[0, 1)，phiC與psi之元素須在(−1, 1)，psi之個數須同序列數)，無效時拋錯
 * @param {Array} series 輸入序列陣列，每個元素為{ value, lo, hi }(同fitSurrogatePanel；value只用以決定缺值之位置)
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.seed=1] 輸入種子，0至4294967295之整數，給了而無效時拋錯(決定可重現性之嚴格鍵)，預設1
 * @param {Function} [opt.rng=null] 輸入自給之亂數函數，回傳[0, 1)之數，與opt.seed擇一，給了而非函數或回傳值無效時拋錯(嚴格鍵)，預設null
 * @returns {Array} 回傳合成之位階序列之陣列(與series逐一對應，各為一般陣列，無值處為NaN)
 * @example
 *
 * let a = Array.from({ length: 200 }, (_, i) => (Math.sin(i / 10) + 1) / 2)
 * let series = [{ value: a, lo: 0, hi: 200 }, { value: a.map((v) => 1 - v), lo: 50, hi: 200 }]
 * let m = fitSurrogatePanel(series)
 * let u = makeSurrogatePanel(m, series, { seed: 7 })
 * console.log(u.length, u[1].length, Number.isNaN(u[1][0]), u[0].every((v) => v > 0 && v < 1))
 * // => 2 200 true true
 *
 */
function makeSurrogatePanel(model, series, opt) {
    let rd = readOpt('makeSurrogatePanel', opt)
    let seed = rd.strictInt('seed', null, { min: 0, max: 4294967295 }, 'an integer from 0 to 4294967295')
    let rng = rd.strict('rng', null, isfun, 'a function')
    if (seed !== null && rng !== null) {
        throw fail('opt.rng', 'omitted when opt.seed is given')
    }
    let P = readPanel(series)
    let M = readModel(model, P.length)
    return panelOf(P, M, gaussOf(uniformOf(seed, rng)))
}


export default makeSurrogatePanel
