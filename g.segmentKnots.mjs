import segmentKnots from './src/segmentKnots.mjs'

let y = [0, 1, 2, 3, 4, 3, 2, 1, 0]
let r = segmentKnots(y, 2, { lambda: 0.1 })
console.log(r.knots, r.sse)
// => [ 0, 4, 8 ] 0
