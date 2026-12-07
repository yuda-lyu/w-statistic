import shrinkMean from './src/shrinkMean.mjs'

console.log(shrinkMean([10, -3, 4], [5, 1, null]))
// => [ 1, -0.5, NaN ]

console.log(shrinkMean([10, 0], [5, 0], { c: 0 }))
// => [ 2, 0 ] (分母為0者回0)
