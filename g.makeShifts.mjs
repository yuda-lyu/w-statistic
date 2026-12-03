import makeShifts from './src/makeShifts.mjs'

console.log(makeShifts(6, { minDistinct: 1 }))
// => [ 1, 2, 3, 4, 5 ] (可用5個, count 300 >= 5 故窮舉)

console.log(makeShifts(24, { step: 6, minDistinct: 1 }))
// => [ 6, 12, 18 ]

console.log(makeShifts(10, { margin: 2, minDistinct: 1 }))
// => [ 3, 4, 5, 6, 7 ] (排除與0之循環距離 <= 2 者)

let a = makeShifts(1000, { count: 5, seed: 7 })
let b = makeShifts(1000, { count: 5, seed: 7 })
console.log(a.length, a.join() === b.join())
// => 5 true (同種子得同結果)
