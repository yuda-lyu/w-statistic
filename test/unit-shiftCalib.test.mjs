import assert from 'assert'
import makeShifts from '../src/makeShifts.mjs'
import shiftAuc from '../src/shiftAuc.mjs'
import familyMaxZ from '../src/familyMaxZ.mjs'
import { mulberry32, randnOf, lowerBound95 } from './tools/refStat.mjs'


//規則帳本 R7(循環位移檢驗之第一型錯誤): 無訊號之資料上, 拒絕率不得顯著高於名目 α(審計 F1、F2 之校準; 縮小版之審計 sim.mjs)
//判準事先寫定(2026-12-03 10:18, 早於執行): 二項 95% 常態近似之下界 <= α 為通過(不顯著偏寬鬆); 前提案之判準為下界 > α
//亂數固定種子, 結果決定性
describe(`shiftCalib 第一型錯誤之校準`, function() {

    it(`C1(審計 F1): iid 之分數與目標、段長 40、margin 10(可用約 20 個位移), pHigh 之拒絕率於 α = 0.05、0.01 不顯著高於 α`, function() {
        //R7「位移不重複抽樣; count >= 可用數時窮舉」之翻譯: 有放回抽 300 個時 α = 0.01 實得約 4.8%(審計 H1), 不重複時不超過 α
        let R = mulberry32(830)
        let randn = randnOf(R)
        let n = 40
        let REPS = 2000
        let k05 = 0
        let k01 = 0
        let distinctMin = Infinity
        for (let r = 0; r < REPS; r++) {
            let score = Array.from({ length: n }, () => randn())
            let label = Array.from({ length: n }, () => (R() < 0.3 ? 1 : 0))
            let sh = makeShifts(n, { margin: 10, minDistinct: 1, seed: r + 1 })
            distinctMin = Math.min(distinctMin, new Set(sh).size)
            let a = shiftAuc([{ score, label, lo: 0, hi: n }], sh)
            k05 += a.pHigh <= 0.05 ? 1 : 0
            k01 += a.pHigh <= 0.01 ? 1 : 0
        }
        let lb05 = lowerBound95(k05, REPS)
        let lb01 = lowerBound95(k01, REPS)
        assert.ok(lb05 <= 0.05, `α=0.05: 拒絕率 ${(k05 / REPS).toFixed(4)}, 下界 ${lb05.toFixed(4)} 顯著高於 0.05`)
        assert.ok(lb01 <= 0.01, `α=0.01: 拒絕率 ${(k01 / REPS).toFixed(4)}, 下界 ${lb01.toFixed(4)} 顯著高於 0.01`)
        assert.ok(distinctMin >= 15, `相異位移數之最小[${distinctMin}]過少, 情境未落在「相異位移少」之範圍`)
    })

    //genAr99, AR(1) φ = 0.99 之分數(平穩起點)
    let genAr = (randn, n, phi) => {
        let u = randn() / Math.sqrt(1 - phi * phi)
        return Array.from({ length: n }, () => {
            u = phi * u + randn()
            return u
        })
    }

    //genLabel, AR(1) φ = 0.9 之門檻化(平穩分佈之 80 分位以上為 1)
    let genLabel = (randn, n) => {
        let sd = 1 / Math.sqrt(1 - 0.81)
        let u = randn() * sd
        let out = []
        for (let i = 0; i < n; i++) {
            u = 0.9 * u + randn()
            out.push(u > 0.8416 * sd ? 1 : 0)
        }
        return out
    }

    //fwer, 族內錯誤率: 每族 4 格(4 條獨立之 AR(0.99) 分數共用一條目標), 任一格之族內 p <= 0.05 之比例
    let fwer = (seed, REPS, shiftOpt) => {
        let R = mulberry32(seed)
        let randn = randnOf(R)
        let n = 240
        let k = 0
        for (let r = 0; r < REPS; r++) {
            let label = genLabel(randn, n)
            let sh = makeShifts(n, { ...shiftOpt, seed: r + 1 })
            let cells = [0, 1, 2, 3].map(() => shiftAuc([{ score: genAr(randn, n, 0.99), label, lo: 0, hi: n }], sh))
            let fz = familyMaxZ(cells)
            k += fz.p.some((p) => p <= 0.05) ? 1 : 0
        }
        return k
    }

    it(`C2(審計 F2): 自相關之分數與持續型目標、每族 4 格、位移全用預設, 族內錯誤率不顯著高於 0.05`, function() {
        //R7「margin 預設 0(完整循環群扣除實際之對齊)」之翻譯: 原型預設 margin 10 時族內錯誤率約 9~12.5%(審計 H4)
        this.timeout(180000)
        let REPS = 200
        let k = fwer(831, REPS, {})
        let lb = lowerBound95(k, REPS)
        assert.ok(lb <= 0.05, `族內錯誤率 ${(k / REPS).toFixed(4)}, 下界 ${lb.toFixed(4)} 顯著高於 0.05`)
    })

    it(`C2' 前提(鑑別力): 同情境明給 margin 10 時族內錯誤率顯著高於 0.05(情境分得出 margin 之偏寬鬆)`, function() {
        //前提斷言: 不成立時 C2 無鑑別力, 須改情境
        this.timeout(180000)
        let REPS = 200
        let k = fwer(831, REPS, { margin: 10, minDistinct: 1 })
        let lb = lowerBound95(k, REPS)
        assert.ok(lb > 0.05, `margin 10 之族內錯誤率 ${(k / REPS).toFixed(4)}, 下界 ${lb.toFixed(4)} 未顯著高於 0.05: 情境無鑑別力`)
    })

})
