//測試用之參考解(regMpLine 之 tolerances; 規則帳本 R30): 以 BigInt 精確計算, 不匯入 src 之任何程式, 亦不用正交化
//  容許值 = 1 − R²(第 j 欄對其餘各欄) = Gram 矩陣之行列式比 det(其餘各欄與 j) ÷ (G_jj × det(其餘各欄));
//  雙精度輸入視為精確, 換為整數後以無分數消去(Bareiss)求行列式, 遇其餘各欄本身相依(主元為 0)者略過該欄


//toInts, 一欄之雙精度值 ⇒ 同乘 2 之冪之整數(容許值與欄之尺度無關)
let toInts = (vs) => {
    let parts = vs.map((v) => {
        let e = 0
        while (!Number.isInteger(v)) {
            v *= 2
            e++
        }
        return [BigInt(v), e]
    })
    let top = Math.max(...parts.map((p) => p[1]))
    return parts.map(([m, e]) => m << BigInt(top - e))
}


//exactTolerances, rows 為各列; intercept 為 true 時各欄先減平均(乘以列數使仍為整數)
let exactTolerances = (rows, intercept) => {
    let n = BigInt(rows.length)
    let cols = rows[0].map((_, j) => {
        let xs = toInts(rows.map((row) => row[j]))
        if (!intercept) {
            return xs
        }
        let s = xs.reduce((a, b) => a + b, 0n)
        return xs.map((x) => x * n - s)
    })
    let gram = cols.map((a) => cols.map((b) => a.reduce((s, x, i) => s + x * b[i], 0n)))
    return cols.map((_, j) => {
        if (gram[j][j] === 0n) {
            return 0
        }
        //其餘各欄在前, 第 j 欄在末
        let ids = [...cols.keys()].filter((k) => k !== j).concat(j)
        let m = ids.map((a) => ids.map((b) => gram[a][b]))
        let last = ids.length - 1
        let prev = 1n
        for (let k = 0; k < last; k++) {
            let p = m[k][k]
            if (p === 0n) {
                continue
            }
            for (let a = k + 1; a <= last; a++) {
                for (let b = k + 1; b <= last; b++) {
                    m[a][b] = (m[a][b] * p - m[a][k] * m[k][b]) / prev
                }
            }
            prev = p
        }
        return Number((m[last][last] << 300n) / (prev * gram[j][j])) / 2 ** 300
    })
}


export default exactTolerances
