import gradeQuantile from './src/gradeQuantile.mjs'

console.log(gradeQuantile([0, 0.2, 1 / 3, 0.9, 1, null], 3))
// => [ 0, 0, 1, 2, 2, NaN ] (1/3恰在界上歸級1)

console.log(gradeQuantile([0, 0.5, 1], 2, { reverse: true }))
// => [ 1, 0, 0 ]
