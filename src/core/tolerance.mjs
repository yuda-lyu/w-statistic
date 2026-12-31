import { pow2Of } from './check.mjs'


//內部共用(不對外匯出, 不入 src/WStatistic.mjs): 多變數迴歸各自變數之容許值 = 1 − R²(該欄對其餘各欄之最小平方迴歸; 規則帳本 R30), 變異膨脹因子為其倒數
//  以正交化直接求各欄之殘差平方和(1 − R² 不以 1 減相近之數求得, 極小者仍有相對精度), 不經正規方程式(條件數不平方)


//TIED_REL, 殘差平方和佔該欄平方和之比不逾此者只剩捨入, 視為可由其餘各欄算得(容許值 0; 同 core/aucInc.mjs 之 FIT_REL)
let TIED_REL = 1e-16


//DEP_REL, 正交化時殘差之長不逾此(各欄為單位長)者方向只由捨入決定, 不作為基底
let DEP_REL = 1e-14


let dot = (a, b) => {
    let s = 0
    for (let i = 0; i < a.length; i++) {
        s += a[i] * b[i]
    }
    return s
}


//unitCol, 第 j 欄化為單位長: 先以 2 之冪縮放(平方和不溢位); 有截距者先減首值再減平均(大偏移時不失精度, 全同者恰為 0); 無變動(無截距者為全 0)回 null
let unitCol = (rows, j, intercept) => {
    let v = Float64Array.from(rows, (row) => row[j])
    let sc = pow2Of(v.reduce((m, x) => Math.max(m, Math.abs(x)), 0))
    let ref = intercept ? v[0] * sc : 0
    let d = v.map((x) => x * sc - ref)
    if (intercept) {
        let mean = d.reduce((s, x) => s + x, 0) / d.length
        d = d.map((x) => x - mean)
    }
    let len = Math.sqrt(dot(d, d))
    return len === 0 ? null : d.map((x) => x / len)
}


//residOf, x 扣除基底(彼此正交之單位向量)之部分; 投影以當下之殘差計(不以 x 計, 否則近共線時失去正交). 實測再扣一次不使結果更準(誤差來自各欄化為單位長時之捨入)
let residOf = (x, basis) => {
    let r = Float64Array.from(x)
    for (let q of basis) {
        let c = dot(r, q)
        for (let i = 0; i < r.length; i++) {
            r[i] -= c * q[i]
        }
    }
    return r
}


//extend, 基底加入各欄
let extend = (basis, cols) => {
    let out = [...basis]
    for (let x of cols) {
        let r = residOf(x, out)
        let len = Math.sqrt(dot(r, r))
        if (len > DEP_REL) {
            out.push(r.map((u) => u / len))
        }
    }
    return out
}


//tolerancesOf, rows 為各列(nx 欄, 皆為數字), 回傳各欄之容許值(0 ~ 1); 任一元素非有限數值者全為 NaN
let tolerancesOf = (rows, nx, intercept) => {
    let out = new Array(nx).fill(0)
    for (let row of rows) {
        for (let j = 0; j < nx; j++) {
            if (!Number.isFinite(row[j])) {
                return out.fill(NaN)
            }
        }
    }
    let cols = out.map((_, j) => unitCol(rows, j, intercept))
    let used = out.map((_, j) => j).filter((j) => cols[j] !== null) //無變動之欄不參與, 容許值為 0
    //各欄改以全部欄之基底之座標表示(長度由列數減為至多欄數, 長與夾角不變), 其後之正交化不再隨列數增加
    let all = extend([], used.map((j) => cols[j]))
    for (let j of used) {
        cols[j] = Float64Array.from(all, (q) => dot(cols[j], q))
    }
    //solve, ids 各欄對[basis 與 ids 之其餘各欄]之殘差: 對半分, 各半以[已加入另一半之基底]續分, 故全部欄只需加入約 nx × log2(nx) 次
    let solve = (basis, ids) => {
        if (ids.length > 1) {
            let h = ids.length >> 1
            let [a, b] = [ids.slice(0, h), ids.slice(h)]
            solve(extend(basis, b.map((j) => cols[j])), a)
            solve(extend(basis, a.map((j) => cols[j])), b)
            return
        }
        for (let j of ids) {
            let r = residOf(cols[j], basis)
            let t = basis.length === 0 ? 1 : dot(r, r)
            out[j] = t > TIED_REL ? Math.min(t, 1) : 0
        }
    }
    solve([], used)
    return out
}


export default tolerancesOf
