import fitGradeMeans from './src/fitGradeMeans.mjs'

let grade = [0, 0, 0, 1, 1, NaN]
let value = [-1, 2, 0.5, 3, 1.5, 9]
let m = fitGradeMeans([{ grade, value, lo: 0, hi: 6 }], 2, { minCount: 1 })
console.log(m.base, m.mean, m.count)
// => 1.2 [ 0.5, 2.25 ] [ 3, 2 ]
