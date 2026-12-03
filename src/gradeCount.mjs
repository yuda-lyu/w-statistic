import isenum from 'wsemi/src/isenum.mjs'
import { fail, readRanks, readObj, readList } from './core/check.mjs'


//EPS, 含等號之門檻之容差(同 gradeQuantile): 只吸收浮點之捨入
let EPS = 1e-9


/**
 * 以多個條件之符合數定級
 *
 * 第j個條件為「位階 >= thr」(side 'high')或「位階 <= thr」(side 'low')，含等號以容差1e-9判定(例如W = 10之位階0.8與thr 0.8)；級 = 符合之條件數(0至條件數)；任一位階為缺值者為NaN。
 * 本函數屬位置對齊之序列函數(規則帳本R6)：各位階之非有效數字視為缺值NaN並保留位置；有效數字不在0至1者拋錯；稀疏陣列之空位視為缺值。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/unit-grade.test.mjs Github}
 * @memberOf w-statistic
 * @param {Array} ranks 輸入各條件之位階陣列之陣列(等長)
 * @param {Array} conds 輸入條件陣列，每個元素為{ side: 'high'或'low', thr: 0至1(可為數字字串) }，與ranks一一對應
 * @returns {Array} 回傳級陣列(整數或NaN)
 * @example
 *
 * console.log(gradeCount([[0.9, 0.5, 0.1], [0.1, 0.1, 0.9]], [{ side: 'high', thr: 0.8 }, { side: 'low', thr: 0.2 }]))
 * // => [ 2, 1, 0 ]
 *
 */
function gradeCount(ranks, conds) {
    let L = readList(ranks, 'ranks')
    if (L.n < 1) {
        throw fail('ranks', 'a non-empty array of rank arrays with the same length')
    }
    let R = []
    for (let j = 0; j < L.n; j++) {
        let r = readRanks(L.at(j), `ranks[${j}]`)
        if (j > 0 && r.length !== R[0].length) {
            throw fail(`ranks[${j}]`, 'an array with the same length as ranks[0]')
        }
        R.push(r)
    }
    let LC = readList(conds, 'conds')
    if (LC.n !== R.length) {
        throw fail('conds', 'an array with one condition per rank array')
    }
    let C = []
    for (let j = 0; j < LC.n; j++) {
        let get = readObj(LC.at(j), `conds[${j}]`)
        let side = get('side')
        if (!(side === 'high' || side === 'low')) {
            throw fail(`conds[${j}].side`, `one of 'high', 'low'`)
        }
        let thr = get('thr')
        if (!isenum(thr, { min: 0, max: 1 })) {
            throw fail(`conds[${j}].thr`, 'a number within [0, 1]')
        }
        C.push({ side, thr: Number(thr) })
    }
    let n = R[0].length
    let out = new Array(n)
    for (let i = 0; i < n; i++) {
        let g = 0
        let ok = true
        for (let j = 0; j < R.length; j++) {
            let r = R[j][i]
            if (Number.isNaN(r)) {
                ok = false
                break
            }
            if (C[j].side === 'high' ? r >= C[j].thr - EPS : r <= C[j].thr + EPS) {
                g++
            }
        }
        out[i] = ok ? g : NaN
    }
    return out
}


export default gradeCount
