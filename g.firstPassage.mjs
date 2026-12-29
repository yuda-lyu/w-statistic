import firstPassage from './src/firstPassage.mjs'

let show = (r) => console.log(r.upper.toFixed(6), r.lower.toFixed(6), r.steps.toFixed(6))

//每步之平均變動為0: 先到上界之機率為 lower ÷ (upper + lower), 平均步數為 upper × lower ÷ sd²
console.log(firstPassage(0, 1, 3, 2))
// => { upper: 0.4, lower: 0.6, steps: 6 }

//每步之平均變動固定為0.1
let r = firstPassage(0.1, 1, 3, 2)
show(r)
// => 0.521546 0.478454 6.077300

//平均變動固定時: upper機率 × upper - lower機率 × lower = mean × steps
console.log((r.upper * 3 - r.lower * 2).toFixed(6), (0.1 * r.steps).toFixed(6))
// => 0.607730 0.607730

//平均變動隨步數消退, 每5步降為1/e
show(firstPassage(0.1, 1, 3, 2, { decay: 5 }))
// => 0.459426 0.540574 6.118259

//消退極慢者趨近固定平均, 極快者趨近平均為0
show(firstPassage(0.1, 1, 3, 2, { decay: 1e9 }))
// => 0.521546 0.478454 6.077300
show(firstPassage(0.1, 1, 3, 2, { decay: 1e-9 }))
// => 0.400000 0.600000 6.000000
