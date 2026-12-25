import signFlipMaxZ from './src/signFlipMaxZ.mjs'

let a = [3, 1, 2, 2, 4, 1, 1, 3, 2, 2, 5, 1]
let b = [1, -2, 0, 1, -1, 2, 1, -1, 0, -2, 1, 1]
let r = signFlipMaxZ([a, b], 2)
console.log(r.p, r.pRaw, r.nBlock, r.exact, r.pMin)
// => [ 0.015625, 0.65625 ] [ 0.015625, 0.5 ] 6 true 0.015625

//另取起點2, 取各起點之最大p
let r2 = signFlipMaxZ([a, b], 4, { step: 2 })
console.log(r2.p, r2.nBlock, r2.pMin)
// => [ 0.125, 0.6875 ] 3 0.125
