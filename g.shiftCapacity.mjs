import shiftCapacity from './src/shiftCapacity.mjs'

console.log(shiftCapacity(40))
// => 39

console.log(shiftCapacity(240, { step: 6 }))
// => 39

console.log(shiftCapacity(40, { margin: 10 }))
// => 19
