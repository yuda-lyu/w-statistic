import rollingRank from './src/rollingRank.mjs'

console.log(rollingRank([1, 2, 3, 2, 5], { window: 2 }))
// => [ NaN, NaN, 1, 0.25, 1 ]

console.log(rollingRank([1, 2, 3, 2, 5], { window: 2, ties: 'strict' }))
// => [ NaN, NaN, 1, 0, 1 ]

console.log(rollingRank([1, null, 2, 3], { window: 2 }))
// => [ NaN, NaN, NaN, 1 ]
