import { sampleCorrelation } from 'simple-statistics'
import { pow2Of } from './check.mjs'


//內部共用(不對外匯出): 視窗內之皮爾森相關(rollingCorr、rollingCorrMean 共用; 規則帳本 R9)


//sameAll, 視窗內之值是否全同
let sameAll = (a) => {
    for (let i = 1; i < a.length; i++) {
        if (a[i] !== a[0]) {
            return false
        }
    }
    return true
}


//prepWin, 視窗之前處理(相關係數對平移與正比例縮放不變, 故不改變結果):
//  ①減去視窗之首值: 大偏移而小變異(如 1 + ε、1e6 + 1e-7·sin)時, 平均之捨入會使離差失真, 減去首值後偏移消失(兩值相差在 2 倍以內時相減無捨入, Sterbenz);
//    相減溢位(如 −1.7e308 與 1.7e308)時不平移
//  ②以 2 之冪縮放使最大絕對值落在 [1, 2)(精確), 極大或極小之量級不溢位或下溢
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


//corrWindows, 近 W 根(含當根)之皮爾森相關(a、b 已為副本、等長): 視窗不足、含缺值、任一方於視窗內全同者 NaN;
//其餘經 prepWin 後交 simple-statistics sampleCorrelation(先平均再離差之兩段式); 結果夾於 [−1, 1](捨入可使 |r| 略大於 1)
let corrWindows = (a, b, W) => {
    let n = a.length
    let bad = new Int32Array(n + 1)
    for (let i = 0; i < n; i++) {
        bad[i + 1] = bad[i] + (Number.isFinite(a[i]) && Number.isFinite(b[i]) ? 0 : 1)
    }
    let r = new Array(n).fill(NaN)
    for (let i = W - 1; i < n; i++) {
        if (bad[i + 1] - bad[i - W + 1] > 0) {
            continue
        }
        let xs = Array.from(a.slice(i - W + 1, i + 1))
        let ys = Array.from(b.slice(i - W + 1, i + 1))
        if (sameAll(xs) || sameAll(ys)) {
            continue
        }
        let c = sampleCorrelation(prepWin(xs), prepWin(ys))
        if (!Number.isFinite(c)) {
            continue
        }
        r[i] = c > 1 ? 1 : (c < -1 ? -1 : c)
    }
    return r
}


export { corrWindows }
