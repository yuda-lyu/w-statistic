import familyMaxZ from './src/familyMaxZ.mjs'

let nul = [-0.2, -0.1, 0, 0.1, 0.2, -0.15, 0.05, 0.15, -0.05, 0.12, -0.12, 0.08, -0.08, 0.02, -0.02, 0.18, -0.18, 0.04, -0.04, 0.01]
let shifts = nul.map((_, k) => k + 1)
let r = familyMaxZ([{ v: 0.9, nul, shifts }])
console.log(r.nShift, r.p[0], r.z[0] > r.thr)
// => 20 0.047619047619047616 true
