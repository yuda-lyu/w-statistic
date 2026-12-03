import assert from 'assert'
import { wilcoxonRankSum } from 'simple-statistics'
import rocAuc from '../src/rocAuc.mjs'
import { mulberry32, randnOf, same, aucPairs, aucMidrank } from './tools/refStat.mjs'


//規則帳本 R6、R7(rocAuc): AUC = P(正 > 負) + ½P(相等), 經 simple-statistics wilcoxonRankSum 之包裝; 位置對齊之序列函數之缺值與檢測
describe(`rocAuc`, function() {

    let R = mulberry32(20261203)
    let randn = randnOf(R)

    it(`與兩種獨立參考解(成對比較、自寫中位秩)一致: 400 案(1~6 級多同值、缺值、mask、lo/hi)`, function() {
        //R7「AUC = P(正 > 負) + ½P(相等)」之翻譯
        let maxd = 0
        let nanMis = 0
        let nCase = 0
        for (let t = 0; t < 400; t++) {
            let n = 5 + Math.floor(R() * 120)
            let lev = 1 + Math.floor(R() * 6)
            let s = Array.from({ length: n }, () => (R() < 0.1 ? NaN : Math.floor(R() * lev)))
            let y = Array.from({ length: n }, () => (R() < 0.1 ? NaN : (R() < 0.3 ? 1 : 0)))
            let mask = R() < 0.5 ? Array.from({ length: n }, () => (R() < 0.7 ? 1 : 0)) : null
            let lo = Math.floor(R() * n / 3)
            let hi = lo + Math.floor(R() * (n - lo + 1))
            let opt = { lo, hi }
            if (mask) {
                opt.mask = mask
            }
            let a = rocAuc(s, y, opt)
            let b = aucPairs(s, y, lo, hi, mask)
            let c = aucMidrank(s, y, lo, hi, mask)
            if (Number.isNaN(b)) {
                if (!(Number.isNaN(a) && Number.isNaN(c))) {
                    nanMis++
                }
                continue
            }
            nCase++
            maxd = Math.max(maxd, Math.abs(a - b), Math.abs(a - c))
        }
        assert.ok(nCase >= 300, `可算之案數[${nCase}]過少, 換種子`)
        assert.strictEqual(nanMis, 0)
        assert.ok(maxd < 1e-12, `maxdiff[${maxd}]`)
    })

    it(`包裝之換算: AUC = (R − P(P+1)/2) ÷ (P·N), R 為 wilcoxonRankSum 之秩和(逐位相同)`, function() {
        //R7「計算經 wilcoxonRankSum」之翻譯: 與直接呼叫外部函數之換算逐位相同
        for (let t = 0; t < 100; t++) {
            let n = 10 + Math.floor(R() * 50)
            let s = Array.from({ length: n }, () => Math.floor(R() * 5))
            let y = Array.from({ length: n }, (_, i) => (i % 3 === 0 ? 1 : 0))
            let pos = s.filter((_, i) => y[i] === 1)
            let neg = s.filter((_, i) => y[i] === 0)
            let w = (wilcoxonRankSum(pos, neg) - pos.length * (pos.length + 1) / 2) / (pos.length * neg.length)
            assert.ok(Object.is(rocAuc(s, y), w))
        }
    })

    it(`退化: 全同分得 0.5; 只有成立或只有不成立得 NaN; 空段得 NaN; 單一正負各一`, function() {
        assert.strictEqual(rocAuc([3, 3, 3, 3], [1, 0, 1, 0]), 0.5)
        assert.ok(Number.isNaN(rocAuc([1, 2, 3], [1, 1, 1])))
        assert.ok(Number.isNaN(rocAuc([1, 2, 3], [0, 0, 0])))
        assert.ok(Number.isNaN(rocAuc([1, 2, 3], [1, 0, 1], { lo: 1, hi: 1 })))
        assert.ok(Number.isNaN(rocAuc([], [])))
        assert.strictEqual(rocAuc([2, 1], [1, 0]), 1)
        assert.strictEqual(rocAuc([1, 2], [1, 0]), 0)
        assert.ok(Number.isNaN(rocAuc([NaN, NaN], [1, 0])))
    })

    it(`極端量級: ±1e308、次正規數、-0 與 0 同值, 與成對比較一致`, function() {
        let s = [1e308, -1e308, 5e-324, 0, -0, 1e-300, -5e-324, 1.7976931348623157e308]
        let y = [1, 0, 1, 0, 1, 0, 1, 0]
        assert.strictEqual(rocAuc(s, y), aucPairs(s, y, 0, s.length, null))
        assert.strictEqual(rocAuc([0, -0], [1, 0]), 0.5)
    })

    it(`長序列 n=20000(多同值)與自寫中位秩一致`, function() {
        let n = 20000
        let s = Array.from({ length: n }, () => Math.round(randn() * 3))
        let y = Array.from({ length: n }, () => (R() < 0.2 ? 1 : 0))
        let a = rocAuc(s, y)
        let c = aucMidrank(s, y, 0, n, null)
        assert.ok(Math.abs(a - c) < 1e-12, `${a} vs ${c}`)
    })

    it(`缺值保留位置: null、undefined、標記字串、NaN、±Infinity、布林、物件、稀疏陣列之空位與 NaN 同結果`, function() {
        //R6「數值序列之無效元素視為缺值 NaN、保留位置」之翻譯
        let base = rocAuc([1, NaN, 3, 4, 5], [0, 1, 1, 0, 1])
        for (let bad of [null, undefined, '-', 'NP', '', NaN, Infinity, -Infinity, '0x10', true, {}, [2], new Number(2)]) { // eslint-disable-line no-new-wrappers
            assert.ok(same(rocAuc([1, bad, 3, 4, 5], [0, 1, 1, 0, 1]), base), `元素[${String(typeof bad)}]`)
        }
        let sp = [1, 2, 3, 4, 5]
        delete sp[1]
        assert.ok(same(rocAuc(sp, [0, 1, 1, 0, 1]), base))
        //目標之缺值
        assert.ok(same(rocAuc([1, 2, 3, 4, 5], [0, null, 1, 0, 1]), rocAuc([1, 2, 3, 4, 5], [0, NaN, 1, 0, 1])))
    })

    it(`數字字串轉數值(K7): 結果與數值輸入逐位相同(含 lo、hi、mask、label 之字串)`, function() {
        let s = [1, 5, 2, 8, 3, 9]
        let y = [0, 1, 0, 1, 1, 0]
        let a = rocAuc(s, y, { lo: 1, hi: 6, mask: [1, 1, 0, 1, 1, 1] })
        let b = rocAuc(s.map((v) => ` ${v} `), y.map(String), { lo: '1', hi: '6', mask: ['1', '1', '0', '1', '1', '1'] })
        assert.strictEqual(a, b)
    })

    it(`拋錯: label 之有效數字非 0/1(帶索引)、mask 元素非 0/1(帶索引)、長度不符、opt 非物件、lo/hi 無效; 訊息不含傳入之值`, function() {
        assert.throws(() => rocAuc([1, 2, 3], [0, 2, 1]), { message: 'invalid label[1]: must be 0, 1 or a missing value' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 0.5, 1]), { message: 'invalid label[1]: must be 0, 1 or a missing value' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1]), { message: 'invalid label: must be an array with the same length as score' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], { mask: [1, 'x', 1] }), { message: 'invalid opt.mask[1]: must be 0 or 1' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], { mask: [1, null, 1] }), { message: 'invalid opt.mask[1]: must be 0 or 1' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], { mask: [1, 1] }), { message: 'invalid opt.mask: must be an array of 0 or 1 with the same length as score' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], 'abc'), { message: 'invalid opt: must be a readable object' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], [1]), { message: 'invalid opt: must be a readable object' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], { lo: 4 }), { message: 'invalid opt.lo: must be an integer within [0, the length of score]' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], { lo: 'a' }), { message: 'invalid opt.lo: must be an integer within [0, the length of score]' })
        assert.throws(() => rocAuc([1, 2, 3], [0, 1, 1], { lo: 2, hi: 1 }), { message: 'invalid opt.hi: must be an integer not less than opt.lo' })
        assert.throws(() => rocAuc('abc', [0, 1, 1]), { message: 'invalid score: must be an array' })
        assert.throws(() => rocAuc(undefined, [0, 1, 1]), { message: 'invalid score: must be an array' })
        //opt 為 null 或 {} 取預設
        assert.strictEqual(rocAuc([1, 2], [0, 1], null), 1)
        assert.strictEqual(rocAuc([1, 2], [0, 1], {}), 1)
    })

    it(`不可讀之輸入(已撤銷之 Proxy、拋錯之存取器)以固定訊息拋錯`, function() {
        let { proxy, revoke } = Proxy.revocable([1, 2], {})
        revoke()
        let msg = null
        try {
            rocAuc(proxy, [0, 1])
        }
        catch (err) {
            msg = err.message
        }
        assert.ok(msg === 'invalid score: must be a readable array', '已撤銷之 Proxy 應以固定訊息拋錯')
        //數值陣列之 length 為合法之安全整數而無法配置(外審第 4 輪: 原生 RangeError 外洩長度之值): 以固定訊息拋錯
        let huge = new Proxy([1, 2], {
            get(t, k) {
                return k === 'length' ? Number.MAX_SAFE_INTEGER : t[k]
            },
        })
        let msg2 = null
        try {
            rocAuc(huge, [0, 1])
        }
        catch (err) {
            msg2 = err.message
        }
        assert.ok(msg2 === 'invalid score: must be a readable array', 'length 無法配置時應以固定訊息拋錯')
        let arr = [1, 2]
        Object.defineProperty(arr, 1, {
            get() {
                throw new Error('boom')
            },
        })
        assert.throws(() => rocAuc(arr, [0, 1]), { message: 'invalid score[1]: must be a readable value' })
    })

    it(`型別陣列可用; 不改動輸入`, function() {
        let s = new Float64Array([1, 2, 3, 4])
        let y = new Float64Array([0, 1, 0, 1])
        assert.strictEqual(rocAuc(s, y), 0.75)
        let s2 = [3, 1, 2]
        let y2 = [1, 0, 0]
        rocAuc(s2, y2)
        assert.deepStrictEqual(s2, [3, 1, 2])
        assert.deepStrictEqual(y2, [1, 0, 0])
    })

})
