import oneTailP from './src/oneTailP.mjs'

console.log(oneTailP({ pHigh: 0.02, pLow: 0.99 }, 1))
// => 0.02

console.log(oneTailP({ pHigh: 0.02, pLow: 0.99 }, -1))
// => 0.99
