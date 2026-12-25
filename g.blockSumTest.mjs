import blockSumTest from './src/blockSumTest.mjs'

let x = Array.from({ length: 84 }, (_, d) => (d % 7 === 0 ? 1 + Math.floor(d / 7) % 4 : 0))
let r = blockSumTest(x, [7, 14, 28])
console.log(r.sum, r.se.toFixed(4), r.z.toFixed(4), r.len, r.df, r.nBlock, r.pHigh.toExponential(2))
// => 30 3.9040 7.6843 7 11 12 4.78e-6

//各塊長之結果: 此例之週期為28, 塊長28之各塊和全同, 故為NaN
console.log(r.each.map((v) => [v.len, v.se.toFixed(4), v.df, v.nCut].join(' ')))
// => [ '7 3.9040 11 7', '14 3.7947 5 14', '28 NaN 2 28' ]

//缺值不略過也不當0
console.log(blockSumTest([1, null, 2, 3], [2]).nMissing)
// => 1
