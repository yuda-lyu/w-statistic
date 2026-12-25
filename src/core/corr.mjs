import { sampleCorrelation } from 'simple-statistics'
import { pow2Of } from './check.mjs'


//內部共用(不對外匯出): 近 W 根(含當根)之滾動皮爾森相關(rollingCorr、rollingCorrMean 共用; 規則帳本 R9)
//逐視窗之掃描(區塊分解與五個和之累加)為 scanWindows, 另供 resid.mjs(rollingResid; R19)取視窗之五和, 不重寫一份
//
//快速路徑(O(n), 與 W 無關): 序列切成長 W 之區塊, 結尾於區塊 k 之視窗 = 區塊 k−1 之後綴 + 區塊 k 之前綴, 各累加 Σdx、Σdy、Σdx²、Σdy²、Σdx·dy
//  再相加(只做加入, 從不自累加和移出舊值: 視窗外之值〔含缺值、離群值〕不參與, 離群值移出視窗後不留下相消之誤差)。原點取區塊 k 之首值
//  (必在該視窗內), d = 值 − 原點。五個和以雙倍精度(高位 + 低位; 加法以 Knuth 之 TwoSum、乘積以 Dekker 之 TwoProduct 取回捨入誤差,
//  同 Ogita–Rump–Oishi 之 Sum2/Dot2)累加, n·Σd² − (Σd)² 之相消亦於雙倍精度進行, 結果與 W 之大小無關地貼近以 d 為輸入之精確值。
//適用範圍: W <= FAST_MAX_W 且視窗內之值皆為 0 或絕對值落在 [2^−200, 2^200](平方、乘積與誤差項不溢位、不下溢)。
//直算路徑(其餘之視窗): 逐窗減首值、2 之冪縮放後交 simple-statistics sampleCorrelation(先平均再離差之兩段式), 與前一版逐位相同;
//  大視窗亦走此路徑, 因直算本身之捨入(累加離差平方, 一階上界約 2·W·2^−53)於 W 大時可逾 1e-12, 快速路徑與之相差不再受限。
//判零只認全同; 結果夾於 [−1, 1]。兩路徑只用當根及其以前之資料。


//FAST_MAX_W, 快速路徑之最大視窗: 直算之一階誤差上界 2·W·2^−53 於 W = 4096 約 9.1e-13, 使兩路徑之差保持在 1e-12 內
let FAST_MAX_W = 4096


//MILD_LO, MILD_HI, 快速路徑之值域(絕對值)
let MILD_LO = Math.pow(2, -200)
let MILD_HI = Math.pow(2, 200)


//SPLIT, Veltkamp 分割常數(2^27 + 1)
let SPLIT = 134217729


//isMild, 0 或絕對值落在值域內(NaN 為否)
let isMild = (v) => {
    let u = Math.abs(v)
    return u === 0 || (u >= MILD_LO && u <= MILD_HI)
}


//clamp, 夾於 [−1, 1]; 非有限者 NaN
let clamp = (c) => {
    if (!Number.isFinite(c)) {
        return NaN
    }
    return c > 1 ? 1 : (c < -1 ? -1 : c)
}


//prodErr, 乘積 p = a·b 之捨入誤差(Dekker TwoProduct): a·b = p + prodErr(a, b, p)
let prodErr = (a, b, p) => {
    let ta = SPLIT * a
    let ah = ta - (ta - a)
    let al = a - ah
    let tb = SPLIT * b
    let bh = tb - (tb - b)
    let bl = b - bh
    return ((ah * bh - p) + ah * bl + al * bh) + al * bl
}


//SX..SXY, 五個和於 Float64Array 中之欄位(高位; 低位為其後一欄)
let SX = 0
let SY = 2
let SXX = 4
let SYY = 6
let SXY = 8
let NF = 10


//addInto, 把 (h, l) 加入 s[k](高位)、s[k + 1](低位): TwoSum 取回加法之誤差, 併低位後重新正規化(blockSumTest 之塊和亦用之)
let addInto = (s, k, h, l) => {
    let a = s[k]
    let t = a + h
    let bv = t - a
    let e = (a - (t - bv)) + (h - bv) + s[k + 1] + l
    let r = t + e
    s[k] = r
    s[k + 1] = e - (r - t)
}


//addPair, 把一組(dx, dy)加入五個和
let addPair = (s, dx, dy) => {
    let xx = dx * dx
    let yy = dy * dy
    let xy = dx * dy
    addInto(s, SX, dx, 0)
    addInto(s, SY, dy, 0)
    addInto(s, SXX, xx, prodErr(dx, dx, xx))
    addInto(s, SYY, yy, prodErr(dy, dy, yy))
    addInto(s, SXY, xy, prodErr(dx, dy, xy))
}


//centered, n·Σuv − Σu·Σv(雙倍精度之相消), s 為五和, ku、kv 為 Σu、Σv 之欄位, kuv 為 Σuv 之欄位
let centered = (s, n, ku, kv, kuv) => {
    let p = n * s[kuv]
    let pe = prodErr(n, s[kuv], p) + n * s[kuv + 1]
    let q = s[ku] * s[kv]
    let qe = prodErr(s[ku], s[kv], q) + s[ku] * s[kv + 1] + s[ku + 1] * s[kv]
    return (p - q) + (pe - qe)
}


//prepWin, 直算路徑之視窗前處理(相關係數對平移與正比例縮放不變, 故不改變結果):
//  ①減去視窗之首值: 大偏移而小變異時平均之捨入不使離差失真; 相減溢位(如 −1.7e308 與 1.7e308)時不平移
//  ②以 2 之冪縮放使最大絕對值落在 [1, 2)(精確; 指數限 ±1020), 極大或極小之量級不溢位或下溢
let prepWin = (a) => {
    let x0 = a[0]
    let d = a.map((u) => u - x0)
    if (!d.every(Number.isFinite)) {
        d = Array.from(a)
    }
    let m = 0
    for (let u of d) {
        if (Math.abs(u) > m) {
            m = Math.abs(u)
        }
    }
    let sc = pow2Of(m)
    return d.map((u) => u * sc)
}


//corrDirect, 單一視窗 [s, s + W) 直算; 呼叫端須已排除缺值之視窗; 任一方全同者減首值後全為 0, 得 NaN
let corrDirect = (a, b, s, W) => {
    let xs = Array.from(a.slice(s, s + W))
    let ys = Array.from(b.slice(s, s + W))
    return clamp(sampleCorrelation(prepWin(xs), prepWin(ys)))
}


//scanWindows, 逐視窗之掃描(corrWindows 與 resid.mjs 之 residWindows 共用; 規則帳本 R9、R19): a、b 已為副本、等長, W >= 2
//對每個結尾 i 之完整(i >= W − 1)且 a、b 皆無缺值之視窗呼叫一次回呼, 視窗不足、含缺值者不呼叫(呼叫端之輸出維持 NaN):
//  快速路徑(W <= FAST_MAX_W 且視窗內之值皆在值域內): onFast(i, win, x0, y0), win 為視窗之五和(高位、低位交錯; 欄位 SX..SXY), x0、y0 為區塊原點(區塊首值, 必在視窗內; 和為 d = 值 − 原點之和);
//    win 為共用之緩衝, 回呼須立即用完, 不得保留
//  直算路徑(其餘): onDirect(i, s), s = i − W + 1 為視窗首根
//兩路徑之分流只看當根及其以前(前綴計數), 回呼之呼叫次序為 i 遞增
let scanWindows = (a, b, W, onFast, onDirect) => {
    let n = a.length
    if (W > n) {
        return
    }

    //bad、wild, 缺值與值域外之前綴計數(只依賴當根及其以前; Float64 之計數於任意長度皆精確)
    let bad = new Float64Array(n + 1)
    let wild = new Float64Array(n + 1)
    for (let i = 0; i < n; i++) {
        let fin = Number.isFinite(a[i]) && Number.isFinite(b[i])
        bad[i + 1] = bad[i] + (fin ? 0 : 1)
        wild[i + 1] = wild[i] + (isMild(a[i]) && isMild(b[i]) ? 0 : 1)
    }
    let hasBad = (s, i) => bad[i + 1] - bad[s] > 0

    //大視窗: 全部直算
    if (W > FAST_MAX_W) {
        for (let i = W - 1; i < n; i++) {
            let s = i - W + 1
            if (!hasBad(s, i)) {
                onDirect(i, s)
            }
        }
        return
    }

    //suf[t], 前一區塊自第 t 根(t >= 1)起至區塊末之五和; pre, 本區塊自首根至當根之五和; win, 視窗之五和
    let suf = new Float64Array(W * NF)
    let acc = new Float64Array(NF)
    let pre = new Float64Array(NF)
    let win = new Float64Array(NF)

    for (let st = 0; st < n; st += W) {

        //原點
        let x0 = a[st]
        let y0 = b[st]

        //後綴: 自前一區塊之末根向前加入(起點為 st − W 之視窗不存在, 該視窗之結尾在前一區塊)
        if (st > 0) {
            acc.fill(0)
            for (let j = st - 1; j > st - W; j--) {
                addPair(acc, a[j] - x0, b[j] - y0)
                suf.set(acc, (j - st + W) * NF)
            }
        }

        //前綴: 本區塊自首根向後加入, 每根即一個視窗之結尾
        pre.fill(0)
        let end = Math.min(st + W, n)
        for (let i = st; i < end; i++) {
            addPair(pre, a[i] - x0, b[i] - y0)

            //視窗 [s, i]
            let s = i - W + 1
            if (s < 0 || hasBad(s, i)) {
                continue
            }
            if (wild[i + 1] - wild[s] > 0) {
                onDirect(i, s)
                continue
            }

            //視窗之五和 = 本區塊之前綴 + 前一區塊自 s 起之後綴(s < st 時)
            win.set(pre)
            if (s < st) {
                let o = (s - st + W) * NF
                for (let k = 0; k < NF; k += 2) {
                    addInto(win, k, suf[o + k], suf[o + k + 1])
                }
            }
            onFast(i, win, x0, y0)

        }

    }

}


//corrWindows, 近 W 根(含當根)之皮爾森相關(a、b 已為副本、等長, W >= 2): 視窗不足、含缺值、任一方於視窗內全同者 NaN
//(快速路徑之全同: 原點在視窗內, 該方之各 d 恰為 0, 其和與平方和恰為 0, 得 0 ÷ 0)
let corrWindows = (a, b, W) => {
    let r = new Array(a.length).fill(NaN)
    scanWindows(a, b, W, (i, win) => {
        let cxy = centered(win, W, SX, SY, SXY)
        let cxx = centered(win, W, SX, SX, SXX)
        let cyy = centered(win, W, SY, SY, SYY)
        r[i] = clamp(cxy / Math.sqrt(cxx * cyy)) //先乘後開方: 少一次捨入; 值域內之乘積不溢位、不下溢
    }, (i, s) => {
        r[i] = corrDirect(a, b, s, W)
    })
    return r
}


export { corrWindows, scanWindows, centered, prodErr, addInto, SX, SY, SXX, SXY }
