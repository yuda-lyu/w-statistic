import segmentKnotsAvg from './src/segmentKnotsAvg.mjs'

let y = [0, 1, 2, 3, 4, 3, 2, 1, 0]
let r = segmentKnotsAvg(y, 4, 2)
console.log(r.knots, r.target)
// => [ 0, 4, 8 ] 2
