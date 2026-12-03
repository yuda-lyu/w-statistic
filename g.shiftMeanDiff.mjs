import shiftMeanDiff from './src/shiftMeanDiff.mjs'

let value = [1, 1, 1, 1, 5, 1, 1, 1]
let select = [0, 0, 0, 0, 1, 0, 0, 0]
let r = shiftMeanDiff([{ value, select, lo: 0, hi: 8 }], [1, 2, 3, 4, 5, 6, 7])
console.log(r.v, r.pHigh)
// => 3.5 0.125 (被選之值5減全部之平均1.5)
