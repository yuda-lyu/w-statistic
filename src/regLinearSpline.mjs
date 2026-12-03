import { fail, readNums, readNonNegInts } from './core/check.mjs'


//fullRank, 帽形基底於有效點上之設計矩陣是否滿秩(結構上精確判定, 不依浮點之主元大小; 主元門檻於連續消去時誤差被放大而不可靠, 外審第 2 輪之反例):
//  轉折點 k 被「釘住」: 有效點恰在 k 上(w = 0, 或末段之終點 w = 1); 第 s 段之內部有效點(0 < w < 1)數 c[s]:
//  c[s] >= 2 時兩端皆可解(兩列 (1 − w, w) 之行列式 = w2 − w1 ≠ 0); c[s] = 1 時一端已可解則另一端可解(係數皆非 0); c[s] = 0 時兩端無關。
//  先標釘住者與 c >= 2 之兩端, 再沿 c = 1 之段向右、向左各傳一次; 全部可解即滿秩, 否則秩不足(未可解之連通段只有 k − 1 個方程)
let fullRank = (pin, c) => {
    let m = pin.length
    let D = pin.slice()
    for (let s = 0; s + 1 < m; s++) {
        if (c[s] >= 2) {
            D[s] = true
            D[s + 1] = true
        }
    }
    for (let s = 0; s + 1 < m; s++) {
        if (c[s] === 1 && D[s]) {
            D[s + 1] = true
        }
    }
    for (let s = m - 2; s >= 0; s--) {
        if (c[s] === 1 && D[s + 1]) {
            D[s] = true
        }
    }
    return D.every((u) => u)
}


/**
 * 計算給定轉折點之連續折線(一次樣條)之最小平方擬合，回傳各轉折點之值
 *
 * 以帽形基底(轉折點k_s處為1、相鄰轉折點處為0之折線)展開，求各轉折點之值使「連成折線(於轉折點相接)」之殘差平方和最小；每個資料點只計一次，只用第knots[0]至knots[末]點。
 * 設計矩陣每列只有相鄰兩行非0，以Givens旋轉之帶狀QR分解逐列加入(R為上雙對角)，O(n)求解，不形成正規方程式(條件數不平方)。外部套件之多元線性回歸(ml-regression-multivariate-linear)以稠密矩陣之SVD求解，轉折點m個時為O(n·m²)時間、O(n·m)記憶體，m達數千時不可行，故自寫(以其為小規模之參考解驗證，見規則帳本R10)。
 * 與regPoly(單一多項式)不同：本函數為分段一次、於轉折點連續。
 * 解不唯一(秩不足：例如某轉折點之相鄰兩段皆無有效點、只有兩個轉折點而有效點只有1個、有效點少於轉折點；單點之段可由相鄰之段傳遞者仍滿秩)時回傳全為NaN之陣列；秩不足以有效點之位置結構精確判定(釘住轉折點之點、各段之內部點數與其傳遞)，不依浮點之主元大小。
 * y先以2之冪縮放(精確)使最大絕對值約為2^511(指數範圍之中央)，上下各留約2^512倍之餘裕：旋轉與回代之外插不溢位，遠小於最大值之值不下溢(與1e308並存之次正規數仍下溢)；解之真值逾Number.MAX_VALUE者為±Infinity(全為Number.MAX_VALUE之常數亦可因末位之誤差而為Infinity)。
 * 相對精度約為「設計矩陣之條件數 × 機器精度」(例：兩有效點相鄰而轉折點相距1e6時約3e-11；良置之隨機輸入約2e-15)；條件數極大者(如各段只有靠右端之單點、由末段向左逐段傳遞之長鏈，每段放大約段長倍)誤差經回代逐段放大，可得極大之誤差，回代之中間量溢位者回全NaN。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：y之非有效數字視為缺值，該點不計入(整點不計，位置保留)；knots須為嚴格遞增之非負整數(至少2個，<= n − 1)，否則拋錯。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-segment.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} y 輸入序列陣列
 * @param {Array} knots 輸入轉折點陣列(例如segmentKnots之knots)
 * @returns {Array} 回傳各轉折點之值陣列(與knots等長)
 * @example
 *
 * let r = regLinearSpline([1, 2, 3, 4, 5, 4, 3, 2, 1], [0, 4, 8])
 * console.log(r.map((u) => Number(u.toFixed(10))))
 * // => [ 1, 5, 1 ]
 *
 */
function regLinearSpline(y, knots) {
    let v = readNums(y, 'y')
    let n = v.length
    let K = readNonNegInts(knots, 'knots')
    let m = K.length
    if (m < 2) {
        throw fail('knots', 'an array of at least 2 strictly increasing integers')
    }
    for (let s = 0; s < m; s++) {
        if (!(K[s] <= n - 1)) {
            throw fail(`knots[${s}]`, 'an integer within [0, the length of y - 1]')
        }
        if (s > 0 && !(K[s] > K[s - 1])) {
            throw fail(`knots[${s}]`, 'greater than the previous knot (strictly increasing)')
        }
    }

    //sc, 以 2 之冪縮放 y(精確), 解換回原單位: 最大絕對值縮放至約 2^511(指數範圍之中央; 縮放之指數至多 1023),
    //上下各留約 2^512 之餘裕: 旋轉之右端(至多 √n × 最大值)與回代之外插(解可為最大值之數百倍以上)不溢位, 遠小於最大值之值(如與 1e308 並存之 1e-100、與 2^-900 並存之次正規數)不下溢;
    //與 1e308 並存之次正規數仍下溢(兩者相差逾 2^1585 倍, 單一縮放無法兼顧)
    let ma = 0
    for (let t = K[0]; t <= K[m - 1]; t++) {
        if (Number.isFinite(v[t]) && Math.abs(v[t]) > ma) {
            ma = Math.abs(v[t])
        }
    }
    //k >= 511 − 1023(ma <= MAX), 下限不會越界; 上限 1023 防 2^k 溢位(ma 為次正規數時 k 可達 1585)
    let sc = 1
    if (ma > 0) {
        sc = 2 ** Math.min(1023, 511 - Math.floor(Math.log2(ma)))
    }

    //Givens 旋轉之帶狀 QR(逐列加入; 不形成正規方程式, 條件數不平方): R 為上雙對角, Rd 主對角、Ru 次對角、Rb 為 Qᵀy(縮放後之單位)
    //各列只在第 j、j + 1 行非 0 且依 j 遞增加入, 旋轉後之餘列只剩第 j + 1 行, 再與第 j + 1 列旋轉時第 j + 2 行尚未被觸及(為 0)即止, 每列至多兩次旋轉, O(n)
    let Rd = new Float64Array(m)
    let Ru = new Float64Array(m)
    let Rb = new Float64Array(m)
    let addRow = (j, a, b, yv) => {
        while (j < m) {
            if (a === 0) {
                if (b === 0) {
                    return
                }
                j++
                a = b
                b = 0
                continue
            }
            if (Rd[j] === 0) {
                Rd[j] = a
                Ru[j] = b
                Rb[j] = yv
                return
            }
            let h = Math.hypot(Rd[j], a)
            let cs = Rd[j] / h
            let sn = a / h
            let u = Ru[j]
            let rb = Rb[j]
            Rd[j] = h
            Ru[j] = cs * u + sn * b
            Rb[j] = cs * rb + sn * yv
            a = -sn * u + cs * b
            yv = -sn * rb + cs * yv
            b = 0
            j++
        }
    }
    let pin = new Array(m).fill(false)
    let c = new Array(m - 1).fill(0)
    for (let s = 0; s + 1 < m; s++) {
        let a = K[s]
        let b = K[s + 1]
        let last = s + 2 === m ? b : b - 1
        for (let t = a; t <= last; t++) {
            if (!Number.isFinite(v[t])) {
                continue
            }
            if (t === a) {
                pin[s] = true
            }
            else if (t === b) {
                pin[s + 1] = true
            }
            else {
                c[s]++
            }
            let w = (t - a) / (b - a)
            addRow(s, 1 - w, w, v[t] * sc)
        }
    }

    //秩不足(解不唯一)回全 NaN; 滿秩時 R 之主對角皆非 0, 回代之結果非有限者為數值上無法求解, 亦回全 NaN
    let bad = () => new Array(m).fill(NaN)
    if (!fullRank(pin, c)) {
        return bad()
    }
    let out = new Array(m)
    out[m - 1] = Rb[m - 1] / Rd[m - 1]
    for (let i = m - 2; i >= 0; i--) {
        out[i] = (Rb[i] - Ru[i] * out[i + 1]) / Rd[i]
    }
    if (!out.every((u) => Number.isFinite(u))) {
        return bad()
    }
    //換回原單位(除以 2 之冪, 精確; 真值逾 Number.MAX_VALUE 者為 ±Infinity)
    return out.map((u) => u / sc)
}


export default regLinearSpline
