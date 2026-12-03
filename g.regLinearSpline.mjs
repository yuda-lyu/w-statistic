import regLinearSpline from './src/regLinearSpline.mjs'

let r = regLinearSpline([1, 2, 3, 4, 5, 4, 3, 2, 1], [0, 4, 8])
console.log(r.map((u) => Number(u.toFixed(10))))
// => [ 1, 5, 1 ]
