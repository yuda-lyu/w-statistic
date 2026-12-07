import poolByGroup from './src/poolByGroup.mjs'

console.log(poolByGroup([10, 2, -3, 6], [5, 1, 1, 2], [0, 0, -1, 1], 2))
// => [ 1.0909090909090908, 1.0909090909090908, NaN, 0.8571428571428571 ]

console.log(poolByGroup([10, 2], [5, 1], [0, 0], 1, { c: 0 }))
// => [ 2, 2 ]
