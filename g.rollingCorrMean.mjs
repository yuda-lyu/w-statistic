import rollingCorrMean from './src/rollingCorrMean.mjs'

console.log(rollingCorrMean([[1, 2, 3, 4], [4, 3, 2, 1]], [1, 2, 3, 4], { window: 4 }))
// => [ NaN, NaN, NaN, 0 ]
