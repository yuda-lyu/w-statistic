import { sum as ssSum } from 'simple-statistics'
import { pow2Of } from './check.mjs'


//內部共用(不對外匯出): 與成員次序無關之補償加總(poolByGroup、fitGradeMeans 共用; 規則帳本 R8、R22)


//alternate, 正負交錯排列(部分和非負時取負項, 負時取正項): 同號項取盡前部分和不超過最大項, 其後朝總和單調, 故總和可表示時不中途溢位
let alternate = (a) => {
    let pos = a.filter((x) => x >= 0)
    let neg = a.filter((x) => x < 0)
    let out = []
    let p = 0
    let i = 0
    let j = 0
    while (i < pos.length || j < neg.length) {
        let x = j < neg.length && (p >= 0 || i >= pos.length) ? neg[j++] : pos[i++]
        out.push(x)
        p += x
    }
    return out
}


//sumScaled, 補償加總, 回{ v: 合計, s: 所乘之縮放因子 }: 各項先排為固定次序(絕對值由大到小, 同絕對值者依值), 使合計只由值決定、與成員次序無關; 得有限值者即用(simple-statistics sum 之值); 量級近 Number.MAX_VALUE 而中途溢位者(sum 得非有限值)改以正負交錯之次序重算; 總和本身超出範圍者再以 2 之冪縮小
let sumScaled = (a) => {
    let b = a.slice().sort((x, y) => Math.abs(y) - Math.abs(x) || x - y)
    let v = ssSum(b)
    if (!Number.isFinite(v)) {
        v = ssSum(alternate(b))
    }
    if (Number.isFinite(v)) {
        return { v, s: 1 }
    }
    let s = pow2Of(Math.abs(b[0]))
    return { v: ssSum(b.map((x) => x * s)), s }
}


export default sumScaled
