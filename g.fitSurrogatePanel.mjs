import fitSurrogatePanel from './src/fitSurrogatePanel.mjs'

let a = Array.from({ length: 200 }, (_, i) => (Math.sin(i / 10) + 1) / 2)
let b = a.map((v, i) => (i % 2 === 0 ? v : 1 - v))
let m = fitSurrogatePanel([{ value: a, lo: 0, hi: 200 }, { value: b, lo: 0, hi: 200 }])
console.log(m.phi[0] > 0.99, m.phi[1] < 0, m.nPair)
// => true true 1
