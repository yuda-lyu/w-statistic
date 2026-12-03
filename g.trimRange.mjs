import trimRange from './src/trimRange.mjs'

console.log(trimRange(0, 20, { step: 6 }))
// => { lo: 0, hi: 18 }

let phase = [3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1, 2, 3, 4, 5, 0, 1]
console.log(trimRange(0, 17, { phase, step: 6 }))
// => { lo: 3, hi: 15 }
