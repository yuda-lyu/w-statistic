import rocAuc from './src/rocAuc.mjs'

console.log(rocAuc([1, 2, 3, 4], [0, 0, 1, 1]))
// => 1

console.log(rocAuc([1, 2, 3, 4], [1, 0, 0, 1]))
// => 0.5

console.log(rocAuc([3, 3, 3, 3], [1, 0, 1, 0]))
// => 0.5 (同分計1/2)

console.log(rocAuc([1, '2', null, 4, 5], [0, 1, 1, 0, 1]))
// => 0.75 (null為缺值, 該根不用; '2'轉數值)

console.log(rocAuc([1, 2, 3, 4, 5, 6], [0, 0, 1, 1, 0, 1], { lo: 1, hi: 5 }))
// => 0.5 (只用第1至4根)

console.log(rocAuc([1, 2, 3], [1, 1, 1]))
// => NaN (無不成立之根)
