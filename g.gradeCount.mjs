import gradeCount from './src/gradeCount.mjs'

console.log(gradeCount([[0.9, 0.5, 0.1], [0.1, 0.1, 0.9]], [{ side: 'high', thr: 0.8 }, { side: 'low', thr: 0.2 }]))
// => [ 2, 1, 0 ]
