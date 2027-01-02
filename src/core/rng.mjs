import pseudoRandom from 'wsemi/src/pseudoRandom.mjs'
import pm2resolve from 'wsemi/src/pm2resolve.mjs'
import { fail } from './check.mjs'


//內部共用(不對外匯出): 可播種之均勻亂數源(makeShifts、makeSurrogatePanel、clusterPropCI、signFlipMaxZ 共用; 規則帳本 R1〈使用端回呼之失敗〉)


//DESC_RNG, opt.rng 之失敗訊息之描述
let DESC_RNG = 'a function that returns numbers within [0, 1)'


//uniformOf, [0, 1) 之均勻亂數源: rng 為使用端之函數(每次回傳值逐一檢查, 拋錯或非 [0, 1) 之數皆拋固定訊息), 否則以種子 seed(預設 1)之 wsemi pseudoRandom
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
            throw fail('opt.rng', DESC_RNG)
        }
        if (!(typeof u === 'number' && u >= 0 && u < 1)) {
            pm2resolve(() => u)() //rng 為非同步之函數時 u 為 Promise: 拒收前先承接, 其後失敗不成為未處理之拒絕
            throw fail('opt.rng', DESC_RNG)
        }
        return u
    }
}


export { uniformOf }
