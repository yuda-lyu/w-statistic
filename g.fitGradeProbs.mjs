import fitGradeProbs from './src/fitGradeProbs.mjs'

let grade = [0, 0, 0, 0, 1, 1, 1, 1]
let label = [0, 0, 0, 1, 1, 1, 0, 1]
let m = fitGradeProbs([{ grade, label, lo: 0, hi: 8 }], 2, { minCount: 1 })
console.log(m.base, m.prob)
// => 0.5 [ 0.25, 0.75 ]
