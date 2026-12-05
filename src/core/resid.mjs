import { sum } from 'simple-statistics'
import { pow2Of } from './check.mjs'
import { scanWindows, centered, prodErr, SX, SY, SXX, SXY } from './corr.mjs'


//內部共用(不對外匯出): 近 W 根(含當根)之滾動最小平方直線(y = a + b·x)之當根殘差(rollingResid; 規則帳本 R19)
//
//視窗之掃描與五個和(Σdx、Σdy、Σdx²、Σdy²、Σdx·dy; d = 值 − 區塊原點)之累加同 corr.mjs 之 scanWindows(區塊分解、雙倍精度、O(n)、W <= 4096 且視窗內之值皆在值域內):
//  斜率 b = Cxy ÷ Cxx(Cxy = W·Σdxdy − ΣdxΣdy, Cxx = W·Σdx² − (Σdx)², 皆於雙倍精度相消); 當根殘差 = (W·dy − Σdy) ÷ W − b·(W·dx − Σdx) ÷ W,
//  其中 W·d − Σd 以 TwoProduct 取回乘積之誤差、與高低兩位之和相消, 再相減; 大偏移而小變異時 d 為與原點之差, 不失真; 截距 = (y0 + Σdy ÷ W) − b·(x0 + Σdx ÷ W)。
//直算路徑(W > 4096 或視窗內有值域外之值): 逐窗 ①減視窗首值(相減溢位時不平移) ②以 2 之冪縮放使最大絕對值落在 [1, 2)(精確; 指數限 ±1020, 同 corr.mjs 之 pow2Of) ③平均(simple-statistics sum, 補償加總)
//  ④離差 ⑤離差之和與其平方和、乘積和(補償加總; 以離差之和修正平均之捨入: Σe² − (Σe)² ÷ W, 即修正之兩段式) ⑥殘差 = (ey − Σey ÷ W) − b·(ex − Σex ÷ W), 除以 y 之縮放因子還原。
//  減首值與離差和之修正互為備援(只做其一, 偏移 2^300 上 ulp 級之變動之誤差皆 <= 4e-16 × 尺度; 兩者皆不做誤差達 0.3 ~ 1); 保留兩者: 減首值使全同者之離差恰為 0(x 全同之判定、y 全同之殘差恰為 0 倚賴之, 與快速路徑一致)。
//x 於視窗內全同者無值(判零只認全同: 快速路徑之 Cxx 恰為 0、直算路徑減首值後離差恰為 0; 不以帶尺度之容差判定); y 全同者殘差為 0。
//W = 2 時直線通過兩點, 殘差恰為 0(不留浮點之捨入); 兩點之 x 相同者無值。
//只用當根及其以前之資料。


//noNegZero, -0 化為 0
let noNegZero = (v) => (v === 0 ? 0 : v)


//residWindows, 近 W 根(含當根)之滾動直線殘差(y、x 已為副本、等長, W >= 2)
//回傳 { resid, slope, intercept }: 視窗不足、含缺值、x 於視窗內全同者為 NaN; slope、intercept 於 calcFit 為 false 時為 null
let residWindows = (y, x, W, calcFit) => {
    let n = x.length
    let resid = new Array(n).fill(NaN)
    let slope = calcFit ? new Array(n).fill(NaN) : null
    let intercept = calcFit ? new Array(n).fill(NaN) : null

    //put, 寫入一根之結果
    let put = (i, r, b, a) => {
        resid[i] = noNegZero(r)
        if (calcFit) {
            slope[i] = noNegZero(b)
            intercept[i] = noNegZero(a)
        }
    }

    //nOf, W·d − Σ(雙倍精度之相消): d 為當根與原點之差, s[k]、s[k + 1] 為和之高位與低位
    let nOf = (d, s, k) => {
        let p = W * d
        return (p - s[k]) + (prodErr(W, d, p) - s[k + 1])
    }

    //快速路徑之回呼
    let onFast = (i, win, x0, y0) => {
        let cxx = centered(win, W, SX, SX, SXX)
        if (!(cxx > 0)) {
            return //x 全同(Cxx 恰為 0)
        }
        let cxy = centered(win, W, SX, SY, SXY)
        let b = cxy / cxx
        let r = 0
        if (W > 2) {
            r = (nOf(y[i] - y0, win, SY) - b * nOf(x[i] - x0, win, SX)) / W
        }
        let a = NaN
        if (calcFit) {
            a = (y0 + (win[SY] + win[SY + 1]) / W) - b * (x0 + (win[SX] + win[SX + 1]) / W)
        }
        put(i, r, b, a)
    }

    //直算路徑之緩衝(首次用到時才配置; W <= n, 長度受輸入所限)
    let bx = null
    let by = null
    let bt = null

    //prep, 視窗(自 s 起 W 根)減首值並縮放後寫入 buf; org 回傳原點與縮放因子
    let org = { o: 0, sc: 1 }
    let prep = (a, s, buf) => {
        let o = a[s]
        let m = 0
        let fin = true
        for (let k = 0; k < W; k++) {
            let u = a[s + k] - o
            if (!Number.isFinite(u)) {
                fin = false
                break
            }
            u = Math.abs(u)
            if (u > m) {
                m = u
            }
        }
        if (!fin) {
            //相減溢位: 不平移
            o = 0
            m = 0
            for (let k = 0; k < W; k++) {
                let u = Math.abs(a[s + k])
                if (u > m) {
                    m = u
                }
            }
        }
        let sc = pow2Of(m)
        for (let k = 0; k < W; k++) {
            buf[k] = (a[s + k] - o) * sc
        }
        org.o = o
        org.sc = sc
    }

    //直算路徑之回呼
    let onDirect = (i, s) => {
        if (bx === null) {
            bx = new Float64Array(W)
            by = new Float64Array(W)
            bt = new Float64Array(W)
        }
        prep(x, s, bx)
        let ox = org.o
        let scx = org.sc
        prep(y, s, by)
        let oy = org.o
        let scy = org.sc

        //離差(以平均之捨入誤差修正之兩段式)
        let mx = sum(bx) / W
        let my = sum(by) / W
        for (let k = 0; k < W; k++) {
            bx[k] -= mx
            by[k] -= my
        }
        let cx = sum(bx)
        let cy = sum(by)
        for (let k = 0; k < W; k++) {
            bt[k] = bx[k] * bx[k]
        }
        let sxx = sum(bt) - cx * cx / W
        if (!(sxx > 0)) {
            return //x 全同(減首值後離差恆為 0)
        }
        for (let k = 0; k < W; k++) {
            bt[k] = bx[k] * by[k]
        }
        let sxy = sum(bt) - cx * cy / W
        let b = sxy / sxx
        let r = 0
        if (W > 2) {
            r = ((by[W - 1] - cy / W) - b * (bx[W - 1] - cx / W)) / scy
        }
        let bo = NaN
        let a = NaN
        if (calcFit) {
            //斜率 = b·(x 之縮放因子 ÷ y 之縮放因子); b 恰為 0 者直接取 0(兩因子之比可超出雙精度範圍, 0 × Infinity 為 NaN 而 resid 有值)
            bo = b === 0 ? 0 : b * (scx / scy)
            //截距 = y 之平均 − 斜率·x 之平均; 以縮放後之 x 平均(ox·scx + mx')求積後除以 y 之縮放因子, 不經可能溢位之斜率(否則 Infinity × 0 為 NaN, 有限之截距成為 ±Infinity)
            a = (oy + (my + cy / W) / scy) - (b * (ox * scx + (mx + cx / W))) / scy
        }
        put(i, r, bo, a)
    }

    scanWindows(x, y, W, onFast, onDirect)
    return { resid, slope, intercept }
}


export { residWindows }
