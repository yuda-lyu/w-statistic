import clusterPropCI from './src/clusterPropCI.mjs'

let r = clusterPropCI([0, 0.05, 0.15, 0, 0, 0, 0.1, 0, 0, 0.3])
console.log(r.k, r.mean.toFixed(3), r.t.lo.toFixed(4), r.boot.lo.toFixed(4), r.lo === Math.max(r.t.lo, r.boot.lo))
// => 10 0.060 -0.0111 0.0100 true (自助法之界依預設之亂數源wsemi 1.9.100之pseudoRandom；舊亂數源(1.9.99以前)之此例亦為0.0100)

let r2 = clusterPropCI([{ hit: 3, n: 20 }, { hit: 0, n: 20 }, { hit: 1, n: 20 }], { level: 0.9, count: 5000, seed: 7 })
console.log(r2.rates, r2.t.q.toFixed(4))
// => [ 0.15, 0, 0.05 ] 2.9200
