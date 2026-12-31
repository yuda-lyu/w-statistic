import { fail, readNums, readFlags, readNonNegInts, readInt, readObj, readList, readOpt } from './core/check.mjs'
import { meanFinite, subExact, nullSummary, readShifts, chkSegPhase, shiftedIndex } from './core/shift.mjs'


/**
 * 計算平均差之循環位移檢驗(對照為值序列於段內循環位移後之同一統計量)
 *
 * 統計量v = 各序列之「被選之根之值之平均 − 基準之根之值之平均」之平均(皆取有限值之平均，經simple-statistics之mean)。
 * 第j條序列之被選之根為[lo, hi)內select為1者；基準為[lo, hi)內base為1(未給為全部)且值有效之根，基準之平均不隨位移改變。
 * 位移sh時，被選之第q根之值取value[lo + ((q − lo) + (sh mod span)) mod span](span = hi − lo；先取模再相加)；值為缺值者不計。
 * 零假設：值序列與select之配對於段內循環位移下可互換。base只用於扣除項：位移後被選之值可取自base以外之根；要限制對照之取值範圍者，須另以遮罩處理或改用他法。
 * 基準宜取整段(或事件之前)之根；以同期之子集(含事件以後之資料)為基準時，統計量於無結構時之期望可不為0。
 * z、pHigh、pLow、nShift、nMissing、pMin、位移與相位之檢查同shiftAuc，惟同值容差之尺度只取實際值v與有限之對照值之最大絕對值，不計各序列之值(兩平均之差沒有最小間距，各序列相消後所餘之微小差異可為真)。被選之平均減基準之平均之真值逾Number.MAX_VALUE(值橫跨±1e308)時為缺值。
 * 計算時各值先減去該序列之基準之平均(統計量不變；共同偏移大而差異接近機器精度時，各位移之統計量之次序不因平均之捨入而錯置)；只在實際用到之值(基準之根與各位移下被選之根)之相減皆為精確、且每個值之絕對值皆不變大時減，否則照原值計算。平均以Kahan–Babuska補償加總，絕對誤差約為ε × 用到之值之最大絕對值(減與不減皆然；極端量級混合者相對於統計量可大，多序列之大值相消時次序可錯排；次正規數之量級可錯排)。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：value之無效元素視為缺值；select、base之元素須為0或1，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-shiftTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} series 輸入序列陣列，每個元素為{ value, select, lo, hi, base, phase }：value值、select被選旗標(0或1)、lo起點(含)、hi終點(不含)、base基準旗標(選配，0或1，預設全部)、phase相位(選配)，各陣列等長
 * @param {Array} shifts 輸入位移陣列，非負整數，對各段長取模後皆非0且相異
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.step=null] 輸入相位之單位正整數，給了才檢查段長與位移，給了而無效時拋錯(嚴格鍵)，預設null
 * @returns {Object} 回傳{ v, each, nul, shifts, mean, sd, z, pHigh, pLow, nShift, nMissing, pMin }
 * @example
 *
 * let value = [1, 1, 1, 1, 5, 1, 1, 1]
 * let select = [0, 0, 0, 0, 1, 0, 0, 0]
 * let r = shiftMeanDiff([{ value, select, lo: 0, hi: 8 }], [1, 2, 3, 4, 5, 6, 7])
 * console.log(r.v, r.pHigh)
 * // => 3.5 0.125 (被選之值5減全部之平均1.5)
 *
 */
function shiftMeanDiff(series, shifts, opt) {
    let L = readList(series, 'series')
    if (L.n < 1) {
        throw fail('series', 'a non-empty array of { value, select, lo, hi }')
    }
    let rd = readOpt('shiftMeanDiff', opt)
    let step = rd.strictInt('step', null, { min: 1 }, 'a positive integer')
    let prep = []
    for (let j = 0; j < L.n; j++) {
        let nm = `series[${j}]`
        let get = readObj(L.at(j), nm)
        let v = readNums(get('value'), `${nm}.value`)
        let n = v.length
        let sel = readFlags(get('select'), `${nm}.select`)
        if (sel.length !== n) {
            throw fail(`${nm}.select`, 'an array with the same length as value')
        }
        let lo = readInt(get('lo'), `${nm}.lo`, { min: 0 }, 'a non-negative integer')
        let hi = readInt(get('hi'), `${nm}.hi`, { min: 0 }, 'a non-negative integer')
        if (!(lo < hi && hi <= n)) {
            throw fail(`${nm}.hi`, 'an integer with lo < hi <= the length of value')
        }
        let base = null
        let vb = get('base')
        if (vb !== undefined && vb !== null) {
            base = readFlags(vb, `${nm}.base`)
            if (base.length !== n) {
                throw fail(`${nm}.base`, 'an array with the same length as value')
            }
        }
        let ph = null
        let vph = get('phase')
        if (vph !== undefined && vph !== null) {
            ph = readNonNegInts(vph, `${nm}.phase`)
            if (ph.length !== n) {
                throw fail(`${nm}.phase`, 'an array with the same length as value')
            }
        }
        chkSegPhase(nm, lo, hi, step, ph)
        let pos = []
        let bi = []
        for (let i = lo; i < hi; i++) {
            if (sel[i] === 1) {
                pos.push(i)
            }
            if (base === null || base[i] === 1) {
                bi.push(i)
            }
        }
        prep.push({ v, lo, span: hi - lo, pos, bi })
    }
    let sh = readShifts(shifts, prep.map((p) => p.span), step)

    //減去基準之平均 ref(統計量為兩平均之差, 對共同之常數不變): 共同偏移大而差異接近機器精度時, 平均之捨入不使各位移之統計量之次序錯置;
    //只在「實際用到之值」(基準之根, 及被選之根於位移 0 與各位移下所取之根)減 ref 皆精確、且每個值之絕對值皆不變大(|u − ref| <= |u|)時採用
    //(此時與原值為同一問題而每項之量級不增), 否則照原值: 不精確者(如 [1e308, −1e308, 3] 減 1)、有值被放大者(如基準 2^52 而被選為小整數, 減後放大而多捨入);
    //未用到之值(段外、step 之他相位)不檢
    for (let p of prep) {
        let used = new Set(p.bi)
        for (let k of [0].concat(sh)) {
            let r = k % p.span
            for (let q of p.pos) {
                used.add(shiftedIndex(q, p.lo, p.span, r))
            }
        }
        let ref = meanFinite(p.bi.map((i) => p.v[i]))
        let ok = Number.isFinite(ref) && ref !== 0
        for (let i of used) {
            let u = p.v[i]
            if (!ok) {
                break
            }
            if (Number.isFinite(u) && !(subExact(u, ref) && Math.abs(u - ref) <= Math.abs(u))) {
                ok = false
            }
        }
        if (ok) {
            p.v = p.v.map((u) => u - ref)
        }
        p.baseMean = meanFinite(p.bi.map((i) => p.v[i]))
    }

    //stat, 位移 k 之統計量
    let stat = (k) => {
        let each = prep.map((p) => {
            let r = k % p.span
            let xs = p.pos.map((q) => p.v[shiftedIndex(q, p.lo, p.span, r)])
            return meanFinite(xs) - p.baseMean
        })
        return { v: meanFinite(each), each }
    }
    let r0 = stat(0)
    let nul = sh.map((k) => stat(k).v)
    return { v: r0.v, each: r0.each, nul, shifts: sh, ...nullSummary(r0.v, nul) }
}


export default shiftMeanDiff
