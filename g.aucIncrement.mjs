import aucIncrement from './src/aucIncrement.mjs'

let base = [0.05, 0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 0.95]
let label = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1]
let score = base.map((b, i) => b + 0.01 * label[i])
let r = aucIncrement([{ score, label, covariates: [base], lo: 0, hi: 10 }], { layers: 1, minClass: 1 })
console.log(r.v)
// => 0.5 (扣除基準後之殘差完全區隔目標)

let r2 = aucIncrement([{ score: base, label, covariates: [base], lo: 0, hi: 10 }], { layers: 1, minClass: 1 })
console.log(r2.v, r2.detail[0].exact)
// => 0 true (分數即基準: 無增量)
