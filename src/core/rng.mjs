import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import { fail } from './check.mjs'


//內部共用(不對外匯出): 可播種之均勻亂數源(makeSurrogatePanel、clusterPropCI 共用)


//uniformOf, [0, 1) 之均勻亂數源: rng 為使用端之函數(每次回傳值逐一檢查, 拋錯或非 [0, 1) 之數皆拋固定訊息; 同 makeShifts), 否則以種子 seed(預設 1)之 wsemi pseudoRandom
let uniformOf = (seed, rng) => {
    if (rng === null) {
        return pseudoRandom(seed === null ? 1 : seed, true)
    }
    return () => {
        let u
        try {
            u = rng()
        }
        catch (err) {
            throw fail('opt.rng', 'a function that returns numbers within [0, 1)')
        }
        if (!(typeof u === 'number' && u >= 0 && u < 1)) {
            throw fail('opt.rng', 'a function that returns numbers within [0, 1)')
        }
        return u
    }
}


export { uniformOf }
