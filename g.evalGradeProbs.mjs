import evalGradeProbs from './src/evalGradeProbs.mjs'

let model = { nGrade: 2, base: 0.5, prob: [0.25, 0.75] }
let grade = [0, 0, 0, 0, 1, 1, 1, 1]
let label = [0, 0, 0, 1, 1, 1, 0, 1]
let e = evalGradeProbs(model, [{ grade, label, lo: 0, hi: 8 }])
console.log(e.brier, e.skill, e.calibration, e.monotone)
// => 0.1875 0.25 0 true
