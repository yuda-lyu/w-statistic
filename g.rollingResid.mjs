import rollingResid from './src/rollingResid.mjs'

console.log(rollingResid([2, 4, 5, 4, 5], [1, 2, 3, 4, 5], { window: 3 }))
// => [ NaN, NaN, -0.16666666666666666, -0.3333333333333333, 0.3333333333333333 ]

console.log(rollingResid([2, 4, 5, 4, 5], [1, 2, 3, 4, 5], { window: 5, calcFit: true }))
// => {
//   resid: [ NaN, NaN, NaN, NaN, -0.2 ],
//   slope: [ NaN, NaN, NaN, NaN, 0.6 ],
//   intercept: [ NaN, NaN, NaN, NaN, 2.2 ]
// }

console.log(rollingResid([1, 3, null, 4, 6, 9], [1, 2, 3, 4, 5, 6], { window: 3 }))
// => [ NaN, NaN, NaN, NaN, NaN, 0.16666666666666666 ] (含缺值之視窗為NaN)

console.log(rollingResid([3, 5, 1, 7], [2, 2, 2, 4], { window: 3 }))
// => [ NaN, NaN, NaN, 0 ] (第三根之視窗x全同為NaN；第四根之視窗x為2、2、4，直線恰通過(2, 3)與(4, 7)，當根殘差為0)
