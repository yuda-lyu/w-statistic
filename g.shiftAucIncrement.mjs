import shiftAucIncrement from './src/shiftAucIncrement.mjs'

let n = 40
let base = Array.from({ length: n }, (_, i) => ((i * 7) % 40 + 0.5) / 40)
let label = Array.from({ length: n }, (_, i) => (i % 2))
let score = base.map((b, i) => b + 0.05 * label[i])
let r = shiftAucIncrement([{ score, label, covariates: [base], lo: 0, hi: n }], [2, 4, 6, 8, 10, 12, 14], { layers: 2, minClass: 5 })
console.log(r.v, r.pHigh, r.nShift)
// => 0.5 0.125 7 (實際之增量高於全部7個對照)
