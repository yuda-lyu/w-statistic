import { fail, readGrades, readLabels, readInt, readObj, readList } from './check.mjs'


//內部共用(不對外匯出): 分級機率與分級平均之資料讀取與計數(fitGradeProbs、evalGradeProbs、fitGradeMeans 共用; 規則帳本 R8)


//readData, [{ grade, label, lo, hi }](多序列 / 多段): grade 之有效數字須為 [0, nGrade) 之整數; label 之有效數字須為 0 或 1; 非有效數字為缺值
//key、readY, 目標之欄名與其讀取函數(預設為 label 之 0 或 1; fitGradeMeans 為 value 之數值)
let readData = (data, nGrade, key = 'label', readY = readLabels) => {
    let L = readList(data, 'data')
    if (L.n < 1) {
        throw fail('data', `a non-empty array of { grade, ${key}, lo, hi }`)
    }
    let out = []
    for (let j = 0; j < L.n; j++) {
        let nm = `data[${j}]`
        let get = readObj(L.at(j), nm)
        let g = readGrades(get('grade'), `${nm}.grade`, nGrade, 'nGrade')
        let y = readY(get(key), `${nm}.${key}`)
        if (y.length !== g.length) {
            throw fail(`${nm}.${key}`, 'an array with the same length as grade')
        }
        let lo = readInt(get('lo'), `${nm}.lo`, { min: 0 }, 'a non-negative integer')
        let hi = readInt(get('hi'), `${nm}.hi`, { min: 0 }, 'a non-negative integer')
        if (!(lo < hi && hi <= g.length)) {
            throw fail(`${nm}.hi`, 'an integer with lo < hi <= the length of grade')
        }
        out.push({ g, y, lo, hi })
    }
    return out
}


//tally, 各級之根數與目標成立數(級與目標皆可算之根; 整數計數, 無捨入)
let tally = (D, nGrade) => {
    let cnt = new Array(nGrade).fill(0)
    let hit = new Array(nGrade).fill(0)
    for (let d of D) {
        for (let i = d.lo; i < d.hi; i++) {
            let g = d.g[i]
            let y = d.y[i]
            if (Number.isNaN(g) || Number.isNaN(y)) {
                continue
            }
            cnt[g]++
            hit[g] += y
        }
    }
    let N = 0
    let H = 0
    for (let g = 0; g < nGrade; g++) {
        N += cnt[g]
        H += hit[g]
    }
    return { cnt, hit, N, H }
}


export { readData, tally }
