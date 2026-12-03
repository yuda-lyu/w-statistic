import { fail, readInt } from './check.mjs'


//內部共用(不對外匯出): 位移之格(shiftCapacity、makeShifts 共用; 規則帳本 R7)
//  段長 span 須為 step 之倍數, m = span ÷ step 個相位對齊之位置 k = 0 … m − 1(位移 = k × step; k = 0 為實際之對齊)。
//  可用之位移 = 與 0 之循環距離 min(k, m − k) 大於 margin 者(兩側對稱排除), 個數 width = max(0, m − 1 − 2 × margin)。
//  margin = 0(預設)為完整循環群扣除實際之對齊; margin > 0 剔除最接近實際之對照值, 使檢定偏寬鬆(審計 F2 實測), 只供自行以模擬校準者使用。
let readShiftGrid = (rd, span) => {
    let sp = readInt(span, 'span', { min: 1 }, 'a positive integer')
    let step = rd.strictInt('step', 1, { min: 1 }, 'a positive integer')
    let margin = rd.strictInt('margin', 0, { min: 0 }, 'a non-negative integer')
    if (sp % step !== 0) {
        throw fail('span', 'a multiple of opt.step (align the segment with trimRange first)')
    }
    let m = sp / step
    let width = Math.max(0, m - 1 - 2 * margin)
    return { span: sp, step, margin, m, width }
}


export default readShiftGrid
