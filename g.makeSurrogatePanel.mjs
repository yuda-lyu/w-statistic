import fitSurrogatePanel from './src/fitSurrogatePanel.mjs'
import makeSurrogatePanel from './src/makeSurrogatePanel.mjs'

let a = Array.from({ length: 200 }, (_, i) => (Math.sin(i / 10) + 1) / 2)
let series = [{ value: a, lo: 0, hi: 200 }, { value: a.map((v) => 1 - v), lo: 50, hi: 200 }]
let m = fitSurrogatePanel(series)
let u = makeSurrogatePanel(m, series, { seed: 7 })
console.log(u.length, u[1].length, Number.isNaN(u[1][0]), u[0].every((v) => v > 0 && v < 1))
// => 2 200 true true
