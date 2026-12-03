import shiftAuc from './src/shiftAuc.mjs'

let score = [1, 2, 3, 4, 5, 6, 7, 8]
let label = [0, 0, 0, 0, 1, 1, 1, 1]
let r = shiftAuc([{ score, label, lo: 0, hi: 8 }], [1, 2, 3, 4, 5, 6, 7])
console.log(r.v, r.pHigh, r.nShift)
// => 0.5 0.125 7 (實際之AUC = 1, 高於全部7個對照)
