import isenum from 'wsemi/src/isenum.mjs'
import { fail, readArr, readInt, readObj } from './core/check.mjs'
import { readData, tally } from './core/grade.mjs'


/**
 * 於另一段評估分級之機率函數(涵蓋率、實際比例、級序、校準、Brier分數與其分解)
 *
 * 只計級與目標皆可算之根(nValid根；段內全部根數為nAll)。各級之涵蓋率 = 該級之根數 ÷ nValid；實際比例ō_k = 該級之成立數 ÷ 該級之根數(無根者NaN)。
 * 級序monotone：實際比例可算之各級依級序排列，每一級皆嚴格大於前一個可算之級者為true，可算之級不足2個者為null。
 * 校準calibration = Σ 各級根數 × |所定機率p_k − ō_k| ÷ nValid(比例，非百分點)。
 * Brier分數brier = Σ (y − p_k)² ÷ nValid；skill = 1 − brier ÷ brierRef，brierRef以model.base(定機率之段之基本比例)為恆定之機率(事前可得之參考；他段之基本比例漂移時會高估)。
 * 另回傳以評估段之氣候值ō(本段之成立比例，事後才知)為參考者：uncertainty = ō(1 − ō)，skillClim = 1 − brier ÷ uncertainty(uncertainty為0者NaN)；
 * 與Murphy分解：reliability = Σ n_k(p_k − ō_k)² ÷ nValid，resolution = Σ n_k(ō_k − ō)² ÷ nValid，brier = reliability − resolution + uncertainty(各級內機率為定值時恆成立)。
 * nValid為0者拋錯(不回傳空之評估)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：data之讀法同fitGradeProbs。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-grade.test.mjs Github}
 * @memberOf w-statistic
 * @param {Object} model 輸入fitGradeProbs之結果(讀nGrade、base、prob)
 * @param {Array} data 輸入資料陣列，每個元素為{ grade, label, lo, hi }
 * @returns {Object} 回傳{ nAll, nValid, count, hit, coverage, actual, monotone, calibration, brier, brierRef, skill, climate, uncertainty, skillClim, reliability, resolution }
 * @example
 *
 * let model = { nGrade: 2, base: 0.5, prob: [0.25, 0.75] }
 * let grade = [0, 0, 0, 0, 1, 1, 1, 1]
 * let label = [0, 0, 0, 1, 1, 1, 0, 1]
 * let e = evalGradeProbs(model, [{ grade, label, lo: 0, hi: 8 }])
 * console.log(e.brier, e.skill, e.calibration, e.monotone)
 * // => 0.1875 0.25 0 true
 *
 */
function evalGradeProbs(model, data) {
    let get = readObj(model, 'model')
    let nG = readInt(get('nGrade'), 'model.nGrade', { min: 1, max: 10000000 }, 'an integer from 1 to 10000000')
    let base0 = get('base')
    if (!isenum(base0, { min: 0, max: 1 })) {
        throw fail('model.base', 'a number within [0, 1]')
    }
    let base = Number(base0)
    let ph = readArr(get('prob'), 'model.prob', (x, i) => {
        if (!isenum(x, { min: 0, max: 1 })) {
            throw fail(`model.prob[${i}]`, 'a number within [0, 1]')
        }
        return Number(x)
    })
    if (ph.length !== nG) {
        throw fail('model.prob', 'an array whose length is model.nGrade')
    }
    let D = readData(data, nG)
    let { cnt, hit, N, H } = tally(D, nG)
    if (!(N > 0)) {
        throw fail('data', 'data with at least one bar whose grade and label are both given')
    }
    let ob = H / N
    //Brier 之平方和以各自之最大差縮放後加總(機率極小如 1e-300 時平方不下溢; skill 為兩者之比, 以縮放後之比與縮放因子之比求之)
    let tb = []
    let tr = []
    for (let g = 0; g < nG; g++) {
        let n = cnt[g]
        let h = hit[g]
        if (h > 0) {
            tb.push([h, 1 - ph[g]])
        }
        if (n - h > 0) {
            tb.push([n - h, ph[g]])
        }
    }
    if (H > 0) {
        tr.push([H, 1 - base])
    }
    if (N - H > 0) {
        tr.push([N - H, base])
    }
    let scaledSS = (terms) => {
        let M = 0
        for (let t of terms) {
            M = Math.max(M, Math.abs(t[1]))
        }
        let s = 0
        if (M > 0) {
            for (let t of terms) {
                s += t[0] * (t[1] / M) ** 2
            }
        }
        return { M, s }
    }
    let SB = scaledSS(tb)
    let SR = scaledSS(tr)
    let bs = SB.s * SB.M * SB.M
    let br = SR.s * SR.M * SR.M
    let skill = SR.M > 0 ? 1 - (SB.s / SR.s) * (SB.M / SR.M) * (SB.M / SR.M) : NaN
    let cal = 0
    let rel = 0
    let res = 0
    for (let g = 0; g < nG; g++) {
        let n = cnt[g]
        let h = hit[g]
        if (n > 0) {
            let ok = h / n
            cal += n * Math.abs(ph[g] - ok)
            rel += n * (ph[g] - ok) ** 2
            res += n * (ok - ob) ** 2
        }
    }
    let actual = cnt.map((n, g) => (n > 0 ? hit[g] / n : NaN))
    let fin = actual.filter(Number.isFinite)
    let monotone = fin.length < 2 ? null : fin.every((v, k) => k === 0 || v > fin[k - 1])
    let nAll = D.reduce((u, d) => u + (d.hi - d.lo), 0)
    let unc = ob * (1 - ob)
    let brier = bs / N
    return {
        nAll,
        nValid: N,
        count: cnt,
        hit,
        coverage: cnt.map((n) => n / N),
        actual,
        monotone,
        calibration: cal / N,
        brier,
        brierRef: br / N,
        skill,
        climate: ob,
        uncertainty: unc,
        skillClim: unc > 0 ? 1 - brier / unc : NaN,
        reliability: rel / N,
        resolution: res / N,
    }
}


export default evalGradeProbs
