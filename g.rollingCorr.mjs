import rollingCorr from './src/rollingCorr.mjs'

console.log(rollingCorr([1, 2, 3, 4, 5], [2, 4, 6, 8, 11], { window: 3 }))
// => [ NaN, NaN, 1, 1, 0.9933992677987828 ]

console.log(rollingCorr([1, 1, 1, 2], [1, 2, 3, 4], { window: 3 }))
// => [ NaN, NaN, NaN, 0.8660254037844387 ] (前一視窗之x全同)
