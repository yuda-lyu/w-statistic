import iseint from 'wsemi/src/iseint.mjs'
import { mean as ssMean, sum as ssSum, sampleVariance } from 'simple-statistics'
import jt from './jStat.mjs'
import { fail, readArr, readNums, readOpt, allSame, pow2Of } from './core/check.mjs'
import { addInto } from './core/corr.mjs'


//LENS_DESC, lens 之描述
let LENS_DESC = 'a non-empty array of distinct positive integers'


//readLens, 塊長: 非空、相異之正整數(數字字串亦可)
let readLens = (v) => {
    let out = Array.from(readArr(v, 'lens', (x, i) => {
        if (!iseint(x, { min: 1 })) {
            throw fail(`lens[${i}]`, 'a positive integer')
        }
        return Number(x)
    }))
    if (out.length < 1) {
        throw fail('lens', LENS_DESC)
    }
    let seen = new Set()
    for (let i = 0; i < out.length; i++) {
        if (seen.has(out[i])) {
            throw fail(`lens[${i}]`, 'different from the other elements of lens')
        }
        seen.add(out[i])
    }
    return out
}


//outOf, 換回原單位後逾 Number.MAX_VALUE 者為 NaN(不回 ±Infinity)
let outOf = (v) => (Number.isFinite(v) ? v : NaN)


//tailT, 自由度 df 之 t 分布之右尾機率 P(T >= z)(z >= 0) = I_{df ÷ (df + z²)}(df ÷ 2, 1 ÷ 2) ÷ 2(jStat 之 beta.cdf), 下限為最小正數
//不以 studentt.cdf(−z, df) 求: 其內部之 −z + √(z² + df) 於 z 大時相消(z = 1e8 時得 0), df 逾 1e5 時於 z 近 0 處其連分數未收斂
let tailT = (z, df) => Math.max(jt.beta.cdf(df / (df + z * z), df / 2, 0.5) / 2, Number.MIN_VALUE)


//winSums, 全部長 L 之視窗 [t, t + L) 之和(t = 0 … n − L), 以高位 h 與低位 l 表示; O(n), 與 L 無關
//以 L 為區塊, 視窗和 = 前一區塊自 t 起之後綴 + 後一區塊至 t + L 止之前綴(只做加入, 同 core/corr.mjs):
//相距 L 之整數倍之視窗其運算次序相同, 內容相同之塊必得位元相同之和(判零不因捨入而失準)
let winSums = (y, L) => {
    let m = y.length - L + 1
    let h = new Float64Array(m)
    let l = new Float64Array(m)
    let suf = new Float64Array(2 * L)
    let acc = new Float64Array(2)
    let win = new Float64Array(2)
    for (let st = 0; st < m; st += L) {
        acc.fill(0)
        for (let k = L - 1; k >= 0; k--) {
            addInto(acc, 0, y[st + k], 0)
            suf.set(acc, 2 * k)
        }
        h[st] = acc[0]
        l[st] = acc[1]
        acc.fill(0)
        for (let k = 1; k < L && st + k < m; k++) {
            addInto(acc, 0, y[st + L + k - 1], 0)
            win.set(acc)
            addInto(win, 0, suf[2 * k], suf[2 * k + 1])
            h[st + k] = win[0]
            l[st + k] = win[1]
        }
    }
    return { h, l }
}


//seOf, 塊長 L 之總和之標準誤: 對切點 0 … nCut − 1 各取其全部完整塊之和之樣本變異數, 平均後乘 n ÷ L 再開方
//各切點之塊和先減去該切點之首塊之和(變異數不變; 共同之大偏移不使小變異失真, 塊和全同者恰為 0), 再以 2 之冪縮放使平方不溢位、不下溢; 各切點之塊和皆全同者回 0
let seOf = (y, L, nCut) => {
    let n = y.length
    let { h, l } = winSums(y, L)
    let ds = []
    let D = 0
    for (let c = 0; c < nCut; c++) {
        let d = []
        for (let t = c; t + L <= n; t += L) {
            let u = (h[t] - h[c]) + (l[t] - l[c])
            D = Math.max(D, Math.abs(u))
            d.push(u)
        }
        ds.push(d)
    }
    if (D === 0) {
        return 0
    }
    let sc = pow2Of(D)
    let v = ssMean(ds.map((d) => sampleVariance(d.map((u) => u * sc))))
    return Math.sqrt(v * n / L) / sc
}


/**
 * 檢定相鄰各期相依之序列之總和是否為0(以塊和之起伏估計總和之標準誤)
 *
 * 逐期之值彼此相依時，以逐期之標準差估計總和之標準誤會低估；本函數把序列切成連續而等長之塊，以塊和之變異數估計之(重疊批次平均法，overlapping batch means；相依短於塊長時塊和近乎獨立)。
 * 對每種塊長L：對每一個尚有opt.minBlock個完整塊之切點(自第0、1、…個元素起切，至多L個)，取其全部完整塊之和之樣本變異數，再對切點取平均得V(結論不隨起點改變)；
 * se = √(V × n ÷ L)、df = floor(n ÷ L) − 1、z = sum ÷ se，p由自由度df之t分布(pHigh為總和大於0之單尾p，pLow為小於0者；方向須事先指定，可以oneTailP取之)。n為元素個數。
 * 整體取se最大之塊長(同值取lens中較前者)，其se、z、p、df、nBlock、nCut即該塊長者；各塊長之結果見each。
 * 塊長之選法：最長之塊須長於相依之長度，且至少留下數個完整塊；多給數種塊長而取se最大者，是為了不必事先知道相依有多長。
 *
 * 前提：無效果時各塊之和近似對稱而彼此獨立。不符者偏寬鬆或失效；以下為模擬之單尾p <= 0.05之比例(期望值為0，lens為[7, 14, 28]，元素個數182與301，各20000組，標準誤不逾0.4個百分點；人造序列，每種狀態另加逐元素之雜訊)：
 * - 逐元素獨立者3.3%與3.7%；每14個元素換一次狀態者5.5%與5.9%。
 * - 相依長於最長之塊，或狀態長短不一者，仍低估標準誤：狀態長度隨機而平均14個元素者9.5%與10.2%、平均21個元素者12.6%與12.7%；每56個元素換一次狀態者16.7%與15.4%。
 * - 整塊之值偏態者失效：每28個元素一塊，多數塊小賺而少數塊大賠(0.9之機率為1/3、0.1之機率為-3)者48.6%與32.2%；方向相反者1.5%與1.9%(偏嚴)。
 * - 塊數少時檢出率低：期望總和為其標準差之2.5倍、每14個元素換一次狀態，元素個數56、84、182、301者檢出44.6%、60.0%、76.1%、79.8%(標準差已知時約81%)。
 * 所取之len隨資料而變，自由度亦隨之改變，資料略有更動p即可能跳動：判讀須連同each各塊長之結果。
 *
 * 缺值與退化：x含缺值時sum與全部統計量為NaN(不略過也不當0；nMissing為個數)；全同值(含全零)與空陣列之統計量為NaN(判零只認全同)；某塊長之各塊之和於每個切點皆相同者，該塊長之統計量為NaN且不參與取最大；
 * 任一塊長之完整塊數 < opt.minBlock時，該塊長與整體之統計量皆為NaN(不改用較短之塊)；非零塊數nActive < opt.minActive時全部統計量為NaN。整體沒有可取之塊長時len、df、nBlock、nCut亦為NaN。
 * 幾乎為常數之序列不屬全同，照常計算：非0之常數而只差捨入殘差者(如0.1與0.3 - 0.2混用)se極小而不為0、|z|極大、單尾p極小(84個元素、lens為[7, 14, 28]者實測|z|逾1e17、p小於1e-35)，看似極顯著而只反映捨入；捨入殘差之排列使各塊之和皆相同者(如兩值逐根交替而塊長為2)則同全同之塊，se為NaN；理論上應為常數者，須由呼叫端先四捨五入。值皆在0附近而只剩捨入殘差者亦照常計算，不視為0。
 * 計算前先以2之冪縮放，極大或極小之量級不溢位或下溢；sum、se、z不四捨五入，其真值逾Number.MAX_VALUE者為NaN；p之相對誤差約3e-7(jStat之連分數；自由度1000以內、|z|小於1e154者，自由度一千萬時約7e-6)，下限為Number.MIN_VALUE，不回0。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：x之無效元素視為缺值並保留位置。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-blockSumTest.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} x 輸入等間距之序列(陣列或型別陣列)，有效數字(可為數字字串)以外者為缺值
 * @param {Array} lens 輸入塊長(元素個數)陣列，非空且相異之正整數(可為數字字串)，無效時拋錯
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時拋錯
 * @param {Integer} [opt.minBlock=2] 輸入每種塊長至少須有之完整塊數，2以上之整數，給了而無效時拋錯(檢驗設計之嚴格鍵)，預設2
 * @param {Integer} [opt.minActive=0] 輸入至少須有之非零塊數(以lens中最短者自第0個元素起切，末塊不足亦計，塊內有任一有效之非零值即計)，非負整數，給了而無效時拋錯(嚴格鍵)，預設0
 * @returns {Object} 回傳{ sum, se, z, pHigh, pLow, len, df, nBlock, nActive, nCut, nMissing, each }：sum總和、se其標準誤、z、pHigh、pLow、len所取之塊長、df自由度、nBlock自第0個元素起之完整塊數、nActive非零塊數、nCut所用之切點數、nMissing缺值個數、each各塊長之{ len, se, z, df, nBlock, nCut, pHigh, pLow }(依lens之次序)
 * @example
 *
 * let x = Array.from({ length: 84 }, (_, d) => (d % 7 === 0 ? 1 + Math.floor(d / 7) % 4 : 0))
 * let r = blockSumTest(x, [7, 14, 28])
 * console.log(r.sum, r.se.toFixed(4), r.z.toFixed(4), r.len, r.df, r.nBlock, r.pHigh.toExponential(2))
 * // => 30 3.9040 7.6843 7 11 12 4.78e-6
 * console.log(r.each.map((v) => [v.len, v.se.toFixed(4), v.df, v.nCut].join(' ')))
 * // => [ '7 3.9040 11 7', '14 3.7947 5 14', '28 NaN 2 28' ](此例之週期為28，塊長28之各塊和全同，故為NaN)
 *
 * console.log(blockSumTest([1, null, 2, 3], [2]).nMissing)
 * // => 1
 *
 */
function blockSumTest(x, lens, opt) {
    let a = readNums(x, 'x')
    let Ls = readLens(lens)
    let rd = readOpt('blockSumTest', opt)
    let minBlock = rd.strictInt('minBlock', 2, { min: 2 }, 'an integer not less than 2')
    let minActive = rd.strictInt('minActive', 0, { min: 0 }, 'a non-negative integer')
    let n = a.length

    //缺值個數、最大絕對值、非零塊(以最短塊長自第0個元素起切)
    let Lmin = Ls.reduce((m, L) => Math.min(m, L), Infinity)
    let nMissing = 0
    let M = 0
    let act = new Set()
    for (let i = 0; i < n; i++) {
        if (Number.isNaN(a[i])) {
            nMissing++
            continue
        }
        if (a[i] !== 0) {
            M = Math.max(M, Math.abs(a[i]))
            act.add(Math.floor(i / Lmin))
        }
    }
    let nActive = act.size

    //以 2 之冪縮放
    let sc = pow2Of(M)
    let y = a.map((u) => u * sc)
    let S = nMissing > 0 ? NaN : ssSum(y)
    let can = nMissing === 0 && !allSame(y) && nActive >= minActive

    let each = []
    let best = null
    let lack = false
    for (let L of Ls) {
        let nBlock = Math.floor(n / L)
        let ok = nBlock >= minBlock
        let nCut = ok ? Math.min(L, n - minBlock * L + 1) : 0
        let e = { len: L, se: NaN, z: NaN, df: ok ? nBlock - 1 : NaN, nBlock, nCut, pHigh: NaN, pLow: NaN }
        if (!ok) {
            lack = true
        }
        let se = ok && can ? seOf(y, L, nCut) : 0
        if (se > 0) {
            let z = S / se
            let t = tailT(Math.abs(z), e.df)
            e.se = outOf(se / sc)
            e.z = outOf(z)
            e.pHigh = z >= 0 ? t : 1 - t
            e.pLow = z >= 0 ? 1 - t : t
            if (best === null || se > best.se) {
                best = { se, e }
            }
        }
        each.push(e)
    }
    let g = best !== null && !lack ? best.e : { len: NaN, se: NaN, z: NaN, df: NaN, nBlock: NaN, nCut: NaN, pHigh: NaN, pLow: NaN }
    return { sum: outOf(S / sc), se: g.se, z: g.z, pHigh: g.pHigh, pLow: g.pLow, len: g.len, df: g.df, nBlock: g.nBlock, nActive, nCut: g.nCut, nMissing, each }
}


export default blockSumTest
