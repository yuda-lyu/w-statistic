import isenum from 'wsemi/src/isenum.mjs'
import { fail, readNums, readNonNegInts, readObj, readList, readOpt, toNum, allSame, finiteOf } from './core/check.mjs'
import { centeredStats } from './core/shift.mjs'


//EPS_P, 判定 p <= 1 − level 時之相對容差(只吸收 1 − level 與乘積之浮點捨入; p 之相鄰可能值至少相差 1 ÷ (S + 1))
let EPS_P = 1e-9


//TIE_Z, 最大|z|與實際之|z|比較時之同值容差(z 無單位): 數學上相等而因捨入相差數個 ULP 者算同值(保守)
let TIE_Z = 1e-9


/**
 * 計算多格之循環位移檢驗之族內校正(全族最大|z|之對照分佈，Westfall–Young之max-T)
 *
 * 同時試多格(多個分數、門檻或視窗；同一組位移)時，各格先以「實際值與全部有限對照值」之平均與母體標準差標準化(實際值與對照值同等對待，使完整循環群下之排名可互換)，
 * 每個位移取全族各格之|標準化之對照值|之最大，得最大|z|之分佈；實際值標準化後為該格之z(回傳)。
 * 實際值不可算、或實際值與對照值之有限值全同之格不參與最大值且p為NaN(判零只認全同)；參與之格於某位移之對照值不可算(NaN)者，該位移之最大|z|視為Infinity(不利於實際值，保守；不剔除位移，剔除會使p偏寬鬆)；S為位移之個數，無參與之格者S = 0。
 * 各格之族內p = (最大|z| >= 該格之|z|之位移數 + 1) ÷ (S + 1)(同值容差1e-9；解析度下限1 ÷ (S + 1))；S = 0者NaN。
 * 發現之判定:令k為該格之「最大|z| >= |z|」之位移數(p = (k + 1) ÷ (S + 1))，K* = floor((1 − level) × (S + 1) × (1 + 1e-9)) − 1，k <= K*為發現(即p <= 1 − level，以1e-9之相對容差吸收1 − level與乘積之捨入；以浮點直接比較p與1 − level者，於邊界之1e-9相對範圍內可不同)；
 * thr為與之一致之門檻(已含同值容差)，回傳之z滿足|z| > thr恰等價於k <= K*；K* < 0(約S + 1 < 1 ÷ (1 − level))時無從達到，thr為Infinity；K* >= S(1 − level於相對容差內為1，即level極接近0)時一律為發現，thr為-Infinity。
 * 各格須來自同一組位移且次序相同(cells[j].shifts與cells[0].shifts逐一相同，即shiftAuc、shiftMeanDiff之回傳)，否則拋錯；各格須對同一對(預測, 結果)之關係施同一方向之位移(shiftAuc移目標、shiftMeanDiff移值)。
 * 有效性繼承各格之循環位移檢驗(見shiftAuc之零假設與前提；margin > 0、固定子集之抽樣或兩側皆持續時可偏寬鬆)。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} cells 輸入各格陣列，每個元素為shiftAuc或shiftMeanDiff之結果(讀{ v, nul, shifts })，nul等長且至少1個；須有v之自有欄(沒有者拋錯)，v為有效數字(可為數字字串)，缺值(含undefined、null)與其他非有效數字視為不可算
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Number} [opt.level=0.95] 輸入門檻之信賴水準，大於0且小於1(可為數字字串)，給了而無效時拋錯(檢驗設計之嚴格鍵)，預設0.95
 * @returns {Object} 回傳{ thr, maxZ, nShift, p, z }：thr門檻、maxZ留下之位移之最大|z|(由小至大)、nShift為S、p各格之族內p、z各格之實際值之標準化值
 * @example
 *
 * let nul = [-0.2, -0.1, 0, 0.1, 0.2, -0.15, 0.05, 0.15, -0.05, 0.12, -0.12, 0.08, -0.08, 0.02, -0.02, 0.18, -0.18, 0.04, -0.04, 0.01]
 * let shifts = nul.map((_, k) => k + 1)
 * let r = familyMaxZ([{ v: 0.9, nul, shifts }])
 * console.log(r.nShift, r.p[0], r.z[0] > r.thr)
 * // => 20 0.047619047619047616 true
 *
 */
function familyMaxZ(cells, opt) {
    let L = readList(cells, 'cells')
    if (L.n < 1) {
        throw fail('cells', 'a non-empty array of { v, nul, shifts }')
    }
    let rd = readOpt('familyMaxZ', opt)
    let level = Number(rd.strict('level', 0.95, (v) => isenum(v, { gt: 0, lt: 1 }), 'a number between 0 and 1 (exclusive)'))
    let C = []
    let sh0 = null
    for (let j = 0; j < L.n; j++) {
        let nm = `cells[${j}]`
        let get = readObj(L.at(j), nm)
        let nul = readNums(get('nul'), `${nm}.nul`)
        let shv = readNonNegInts(get('shifts'), `${nm}.shifts`)
        if (nul.length < 1 || shv.length !== nul.length) {
            throw fail(`${nm}.nul`, 'a non-empty array with the same length as shifts')
        }
        if (sh0 === null) {
            sh0 = shv
        }
        else if (shv.length !== sh0.length) {
            throw fail(`${nm}.shifts`, 'the same shifts as cells[0].shifts (same values in the same order)')
        }
        else {
            let k = shv.findIndex((u, i) => u !== sh0[i])
            if (k >= 0) {
                throw fail(`${nm}.shifts[${k}]`, 'the same shift as cells[0].shifts (same values in the same order)')
            }
        }
        //v: 須有此自有欄(沒有即非 shiftAuc 等之結果); 值為缺值(含 undefined、null)者該格不可算
        if (!get.has('v')) {
            throw fail(`${nm}.v`, 'a number (the result of shiftAuc or shiftMeanDiff)')
        }
        let v0 = get('v')
        C.push({ v: toNum(v0), nul })
    }

    //對稱標準化: 實際值與有限之對照值一起求平均與母體標準差(centeredStats: 減去中心後縮放計算, 近常數之格不失離差、極端量級不溢位或下溢)
    let S0 = sh0.length
    let use = []
    let z = C.map((c) => {
        if (!Number.isFinite(c.v)) {
            return NaN
        }
        let all = [c.v].concat(finiteOf(c.nul))
        if (allSame(all)) {
            return NaN
        }
        let st = centeredStats(all)
        let zs = (k) => st.zAt(c.nul[k])
        use.push(zs)
        return st.zAt(c.v)
    })
    //每個位移之最大|z|: 參與之格於該位移之標準化對照值不可算者(對照為 NaN)視為 +Infinity(不利於實際值, 保守; 不剔除該位移, 剔除會使 p 偏寬鬆)
    let kept = []
    if (use.length > 0) {
        for (let s = 0; s < S0; s++) {
            let m = 0
            for (let zs of use) {
                let u = Math.abs(zs(s))
                if (!Number.isFinite(u)) {
                    m = Infinity
                    break
                }
                if (u > m) {
                    m = u
                }
            }
            kept.push(m)
        }
    }
    let mx = Float64Array.from(kept).sort()
    let S = mx.length
    //mxT, 含同值容差之最大|z|: 計數與門檻皆用之, 使 |z| > thr 恰等價於 p <= 1 − level
    let mxT = mx.map((u) => u + TIE_Z)
    let p = z.map((zc) => {
        if (!Number.isFinite(zc) || S === 0) {
            return NaN
        }
        let az = Math.abs(zc)
        let k = 0
        for (let s = 0; s < S; s++) {
            if (mxT[s] >= az) {
                k++
            }
        }
        return (k + 1) / (S + 1)
    })
    //thr: p <= α ⇔ k + 1 <= α(S + 1) ⇔ k <= K* = floor(α(S + 1)(1 + 容差)) − 1 ⇔ |z| > 第 K* + 1 大之 mxT
    let thr = NaN
    if (S > 0) {
        let alpha = 1 - level
        let Ks = Math.floor(alpha * (S + 1) * (1 + EPS_P)) - 1
        if (Ks < 0) {
            thr = Infinity
        }
        else if (Ks >= S) {
            thr = -Infinity
        }
        else {
            thr = mxT[S - 1 - Ks]
        }
    }
    return { thr, maxZ: Array.from(mx), nShift: S, p, z }
}


export default familyMaxZ
