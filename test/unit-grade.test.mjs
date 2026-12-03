import assert from 'assert'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import gradeQuantile from '../src/gradeQuantile.mjs'
import gradeCount from '../src/gradeCount.mjs'
import gradeCell from '../src/gradeCell.mjs'
import fitGradeProbs from '../src/fitGradeProbs.mjs'
import evalGradeProbs from '../src/evalGradeProbs.mjs'
import { mulberry32, same } from './tools/refStat.mjs'


//規則帳本 R8(分級與分級之機率函數)
describe(`grade 分級(gradeQuantile、gradeCount、gradeCell)`, function() {

    it(`gradeQuantile 與整數之精確判定逐格相同: 位階 c/W(W = 1~400)、k = 1~12, 含反轉`, function() {
        //R8「級 = min(k − 1, floor(r·k + 1e-9)), 恰在界上歸上一級」之翻譯: 精確解為 min(k − 1, floor(c·k ÷ W))(整數運算)
        let mis = 0
        let tot = 0
        for (let W = 1; W <= 400; W++) {
            let r = []
            for (let c = 0; c <= W; c++) {
                r.push(c / W)
            }
            for (let k = 1; k <= 12; k++) {
                let g = gradeQuantile(r, k)
                let gr = gradeQuantile(r, k, { reverse: true })
                for (let c = 0; c <= W; c++) {
                    let exact = Math.min(k - 1, Math.floor((c * k) / W))
                    tot += 2
                    if (g[c] !== exact) {
                        mis++
                    }
                    if (gr[c] !== k - 1 - exact) {
                        mis++
                    }
                }
            }
        }
        assert.ok(tot > 1900000)
        assert.strictEqual(mis, 0)
    })

    it(`gradeCount 含等號之門檻與整數之精確判定逐格相同(W = 1~400, thr = 0.1~0.9)`, function() {
        //R8「位階 >= thr 或 <= thr, 含等號以容差 1e-9 判定」之翻譯
        let mis = 0
        for (let W = 1; W <= 400; W++) {
            let r = []
            for (let c = 0; c <= W; c++) {
                r.push(c / W)
            }
            for (let t = 1; t <= 9; t++) {
                let thr = t / 10
                let gh = gradeCount([r], [{ side: 'high', thr }])
                let gl = gradeCount([r], [{ side: 'low', thr: String(thr) }])
                for (let c = 0; c <= W; c++) {
                    if (gh[c] !== (c * 10 >= t * W ? 1 : 0)) {
                        mis++
                    }
                    if (gl[c] !== (c * 10 <= t * W ? 1 : 0)) {
                        mis++
                    }
                }
            }
        }
        assert.strictEqual(mis, 0)
    })

    it(`rollingRank(half)之位階 (c/W + (c+e)/W) ÷ 2 恰在等分界上時歸上一級(與整數之精確判定逐格相同), 前提: 不加容差時確有低於界者`, function() {
        //R8「容差 1e-9 使恰在界上之位階歸上一級」之翻譯; §6.2 第 9 點之前提斷言(拿掉容差時須有案轉紅)
        let mis = 0
        let rawBelow = 0
        let onBoundary = 0
        for (let W = 1; W <= 120; W++) {
            let r = []
            let ce = []
            for (let c = 0; c <= W; c++) {
                for (let e = 0; c + e <= W; e++) {
                    r.push((c / W + (c + e) / W) / 2)
                    ce.push([c, e])
                }
            }
            for (let k = 2; k <= 12; k++) {
                let g = gradeQuantile(r, k)
                for (let i = 0; i < r.length; i++) {
                    let num = (2 * ce[i][0] + ce[i][1]) * k
                    let exact = Math.min(k - 1, Math.floor(num / (2 * W)))
                    if (g[i] !== exact) {
                        mis++
                    }
                    if (num % (2 * W) === 0) {
                        onBoundary++
                        if (Math.min(k - 1, Math.floor(r[i] * k)) !== exact) {
                            rawBelow++
                        }
                    }
                }
            }
        }
        assert.strictEqual(mis, 0)
        assert.ok(onBoundary > 10000 && rawBelow > 0, `onBoundary ${onBoundary} rawBelow ${rawBelow}: 找不到浮點下低於整數界之案, 容差之測試無鑑別力`)
    })

    it(`gradeCount: 互補量 1 − c/W 與門檻之相等案以容差判定(與整數之精確判定相同), 前提: 不加容差時確有不符者`, function() {
        let mis = 0
        let raw = 0
        for (let W = 1; W <= 400; W++) {
            let r = []
            for (let c = 0; c <= W; c++) {
                r.push(1 - c / W)
            }
            for (let t = 1; t <= 9; t++) {
                let gh = gradeCount([r], [{ side: 'high', thr: t / 10 }])
                for (let c = 0; c <= W; c++) {
                    let exact = (W - c) * 10 >= t * W ? 1 : 0
                    if (gh[c] !== exact) {
                        mis++
                    }
                    if ((r[c] >= t / 10 ? 1 : 0) !== exact) {
                        raw++
                    }
                }
            }
        }
        assert.strictEqual(mis, 0)
        assert.ok(raw > 0, '不加容差時無不符之案, 容差之測試無鑑別力')
    })

    it(`gradeCount: 多條件、缺值為 NaN、稀疏陣列之空位為缺值(審計 F17③不再拋原生 TypeError)`, function() {
        assert.deepStrictEqual(gradeCount([[0.9, 0.5, 0.1, null], [0.1, 0.1, 0.9, 0.5]], [{ side: 'high', thr: 0.8 }, { side: 'low', thr: 0.2 }]), [2, 1, 0, NaN])
        let sp = [0.9, 0.5, 0.1]
        delete sp[1]
        assert.deepStrictEqual(gradeCount([sp], [{ side: 'high', thr: 0.5 }]), [1, NaN, 0])
        let holes = new Array(2)
        assert.throws(() => gradeCount(holes, [{ side: 'high', thr: 0.5 }, { side: 'high', thr: 0.5 }]), { message: 'invalid ranks[0]: must be an array' })
        assert.throws(() => gradeCount([[0.5, 1.5]], [{ side: 'high', thr: 0.5 }]), { message: 'invalid ranks[0][1]: must be a rank within [0, 1] or a missing value' })
        assert.throws(() => gradeCount([[0.5], [0.5, 0.1]], [{ side: 'high', thr: 0.5 }, { side: 'low', thr: 0.5 }]), { message: 'invalid ranks[1]: must be an array with the same length as ranks[0]' })
        assert.throws(() => gradeCount([[0.5]], [{ side: 'up', thr: 0.5 }]), { message: `invalid conds[0].side: must be one of 'high', 'low'` })
        assert.throws(() => gradeCount([[0.5]], [{ side: 'high', thr: 1.2 }]), { message: 'invalid conds[0].thr: must be a number within [0, 1]' })
        assert.throws(() => gradeCount([[0.5]], []), { message: 'invalid conds: must be an array with one condition per rank array' })
    })

    it(`gradeCell: 混合進位之編號與定義一致; 乘積 > 2^53 拒收(審計 F21①: [4, 2^52] 曾碰撞); 乘積恰 2^53 時最大編號精確`, function() {
        let R = mulberry32(7)
        for (let t = 0; t < 50; t++) {
            let J = 1 + Math.floor(R() * 4)
            let sizes = Array.from({ length: J }, () => 1 + Math.floor(R() * 6))
            let n = 30
            let grades = sizes.map((s) => Array.from({ length: n }, () => (R() < 0.05 ? NaN : Math.floor(R() * s))))
            let got = gradeCell(grades, sizes)
            for (let i = 0; i < n; i++) {
                let c = 0
                let ok = true
                for (let j = 0; j < J; j++) {
                    if (Number.isNaN(grades[j][i])) {
                        ok = false
                    }
                    c = c * sizes[j] + grades[j][i]
                }
                assert.ok(same(got[i], ok ? c : NaN))
            }
        }
        //乘積須為安全整數(逐步相乘時檢查, 精確): 審計之 [4, 2^52]、審查之緊鄰界線 2^53、2^53 + 1(浮點乘積捨入為 2^53)、2^53 + 2 皆拒收
        let msgP = 'invalid sizes: must be positive integers whose product is a safe integer (at most 9007199254740991)'
        assert.throws(() => gradeCell([[0, 3], [0, 1]], [4, 2 ** 52]), { message: msgP })
        assert.throws(() => gradeCell([[1], [0]], [2, 2 ** 52]), { message: msgP })
        assert.throws(() => gradeCell([[2], [0]], [3, 3002399751580331]), { message: msgP })
        assert.throws(() => gradeCell([[1], [0]], [2, 4503599627370497]), { message: msgP })
        let g = gradeCell([[1, 1], [2 ** 52 - 2, 2 ** 52 - 3]], [2, 2 ** 52 - 1])
        assert.strictEqual(g[0], 2 ** 53 - 3)
        assert.strictEqual(g[1], 2 ** 53 - 4)
        //型別陣列之 sizes(R6 之容器)
        assert.deepStrictEqual(gradeCell([[0, 1, 2]], new Float64Array([3])), [0, 1, 2])
        assert.throws(() => gradeCell([['1.00000000000000001']], [3]), { message: 'invalid grades[0][0]: must be an integer within [0, sizes[0]) or a missing value' })
        assert.throws(() => gradeCell([[0, 3]], [3]), { message: 'invalid grades[0][1]: must be an integer within [0, sizes[0]) or a missing value' })
        assert.throws(() => gradeCell([[0, 1.5]], [3]), { message: 'invalid grades[0][1]: must be an integer within [0, sizes[0]) or a missing value' })
        assert.throws(() => gradeCell([[0]], [0]), { message: 'invalid sizes[0]: must be a positive integer' })
        assert.deepStrictEqual(gradeCell([['1', ' 0 '], ['1', 'x']], ['2', '2']), [3, NaN])
    })

    it(`gradeQuantile: 缺值與數字字串; k 無效、reverse 非布林、opt 非物件拋錯`, function() {
        assert.deepStrictEqual(gradeQuantile(['0.5', null, '-', 0.99], '4'), [2, NaN, NaN, 3])
        assert.throws(() => gradeQuantile([0.5], 0), { message: 'invalid k: must be an integer from 1 to 1000000' })
        //k 之上限(審查之例: k 極大時 r × k 之捨入使級錯一級): 上限內恰為精確值
        assert.throws(() => gradeQuantile([0.75], 9007199254740989), { message: 'invalid k: must be an integer from 1 to 1000000' })
        assert.deepStrictEqual(gradeQuantile([0.75, 1 / 3, 0.999999], 1000000), [750000, 333333, 999999])
        //上限之緊鄰(外審第 2 輪: 上限放寬一格之變異存活): 1000001 拋錯
        assert.throws(() => gradeQuantile([0.75], 1000001), { message: 'invalid k: must be an integer from 1 to 1000000' })
        assert.throws(() => gradeQuantile([0.5], 2, { reverse: 'y' }), { message: 'invalid opt.reverse: must be a boolean' })
        assert.throws(() => gradeQuantile([0.5], 2, 'x'), { message: 'invalid opt: must be a readable object' })
        assert.throws(() => gradeQuantile([-0.1], 2), { message: 'invalid rank[0]: must be a rank within [0, 1] or a missing value' })
    })

})


describe(`grade 分級之機率函數(fitGradeProbs、evalGradeProbs)`, function() {

    let R = mulberry32(20261203)

    let mk = (n, nG) => ({
        grade: Array.from({ length: n }, () => (R() < 0.05 ? NaN : Math.floor(R() * nG))),
        label: Array.from({ length: n }, () => (R() < 0.05 ? NaN : (R() < 0.3 ? 1 : 0))),
        lo: 0,
        hi: n,
    })

    it(`與逐根之定義式一致: 50 案(多段合併、minCount 退回基本比例、Brier、技巧分數、校準)`, function() {
        //R8「各級之機率 = 實際比例, 不足 minCount 退回基本比例; Brier = Σ(y − p)² ÷ nValid」之翻譯
        let maxd = 0
        for (let t = 0; t < 50; t++) {
            let nG = 2 + Math.floor(R() * 6)
            let A = [mk(300, nG), mk(200, nG)]
            let B = [mk(250, nG)]
            let minCount = Math.floor(R() * 60)
            let m = fitGradeProbs(A, nG, { minCount })
            let cnt = new Array(nG).fill(0)
            let hit = new Array(nG).fill(0)
            for (let d of A) {
                for (let i = d.lo; i < d.hi; i++) {
                    if (Number.isFinite(d.grade[i]) && Number.isFinite(d.label[i])) {
                        cnt[d.grade[i]]++
                        hit[d.grade[i]] += d.label[i]
                    }
                }
            }
            let N = cnt.reduce((u, v) => u + v, 0)
            let base = hit.reduce((u, v) => u + v, 0) / N
            let prob = cnt.map((c, g) => (c >= minCount && c > 0 ? hit[g] / c : base))
            maxd = Math.max(maxd, Math.abs(m.base - base))
            prob.forEach((p, g) => {
                maxd = Math.max(maxd, Math.abs(m.prob[g] - p))
                assert.strictEqual(m.fallback[g], !(cnt[g] >= minCount && cnt[g] > 0))
            })
            let e = evalGradeProbs(m, B)
            let bs = 0
            let br = 0
            let nv = 0
            let c2 = new Array(nG).fill(0)
            let h2 = new Array(nG).fill(0)
            for (let i = 0; i < B[0].grade.length; i++) {
                let g = B[0].grade[i]
                let y = B[0].label[i]
                if (!Number.isFinite(g) || !Number.isFinite(y)) {
                    continue
                }
                nv++
                bs += (y - prob[g]) ** 2
                br += (y - base) ** 2
                c2[g]++
                h2[g] += y
            }
            let cal = c2.reduce((u, c, g) => u + (c ? c * Math.abs(prob[g] - h2[g] / c) : 0), 0) / nv
            let ob = h2.reduce((u, v) => u + v, 0) / nv
            maxd = Math.max(maxd, Math.abs(e.brier - bs / nv), Math.abs(e.brierRef - br / nv), Math.abs(e.skill - (1 - bs / br)), Math.abs(e.calibration - cal))
            maxd = Math.max(maxd, Math.abs(e.climate - ob), Math.abs(e.uncertainty - ob * (1 - ob)), Math.abs(e.skillClim - (1 - (bs / nv) / (ob * (1 - ob)))))
            assert.strictEqual(e.nValid, nv)
            assert.strictEqual(e.nAll, 250)
        }
        assert.ok(maxd < 1e-12, `maxdiff[${maxd}]`)
    })

    it(`minCount 之界線: 根數恰等於 minCount 之級不退回基本比例, 少 1 者退回(變異 >= 改 > 之鑑別)`, function() {
        //R8「根數 < minCount 之級退回基本比例」之翻譯(含等號之界線)
        let grade = [0, 0, 0, 0, 1, 1, 1, 2, 2, 2, 2, 2]
        let label = [1, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 1]
        let m = fitGradeProbs([{ grade, label, lo: 0, hi: 12 }], 3, { minCount: 4 })
        assert.deepStrictEqual(m.fallback, [false, true, false])
        assert.strictEqual(m.prob[0], 0.75)
        assert.strictEqual(m.prob[1], m.base)
        assert.strictEqual(m.prob[2], 0.8)
        assert.deepStrictEqual(fitGradeProbs([{ grade, label, lo: 0, hi: 12 }], 3, { minCount: 0 }).fallback, [false, false, false])
    })

    it(`Murphy 分解: brier = reliability − resolution + uncertainty(200 案, 隨機機率表)`, function() {
        //R8「reliability、resolution、uncertainty 為 Murphy 分解」之翻譯: 恆等式為必要條件
        let maxd = 0
        for (let t = 0; t < 200; t++) {
            let nG = 1 + Math.floor(R() * 6)
            let model = { nGrade: nG, base: R(), prob: Array.from({ length: nG }, () => R()) }
            let e = evalGradeProbs(model, [mk(100 + Math.floor(R() * 200), nG)])
            maxd = Math.max(maxd, Math.abs(e.brier - (e.reliability - e.resolution + e.uncertainty)))
            let rel = 0
            for (let g = 0; g < nG; g++) {
                if (e.count[g] > 0) {
                    rel += e.count[g] * (model.prob[g] - e.actual[g]) ** 2
                }
            }
            maxd = Math.max(maxd, Math.abs(e.reliability - rel / e.nValid))
        }
        assert.ok(maxd < 1e-12, `maxdiff[${maxd}]`)
    })

    it(`樣本內: 機率 = 實際比例 ⇒ calibration 與 reliability 為 0, skillClim = resolution ÷ uncertainty(審計 V7)`, function() {
        let n = 5000
        let g = Array.from({ length: n }, () => Math.floor(R() * 4))
        let y = g.map((x) => (R() < 0.1 + 0.15 * x ? 1 : 0))
        let m = fitGradeProbs([{ grade: g, label: y, lo: 0, hi: n }], 4, { minCount: 0 })
        let e = evalGradeProbs(m, [{ grade: g, label: y, lo: 0, hi: n }])
        assert.ok(Math.abs(e.calibration) < 1e-15)
        assert.ok(Math.abs(e.reliability) < 1e-15)
        assert.ok(Math.abs(e.skillClim - e.resolution / e.uncertainty) < 1e-12)
        //定機率之段即評估段 ⇒ 兩種參考相同
        assert.ok(Math.abs(e.skill - e.skillClim) < 1e-12)
        assert.strictEqual(e.monotone, true)
    })

    it(`基本比例漂移(審計 F9): 他段之比例整體上移時, 以定機率之段為參考之 skill 高於以評估段之氣候值為參考之 skillClim`, function() {
        let n = 5000
        let g = Array.from({ length: n }, () => Math.floor(R() * 4))
        let y = g.map((x) => (R() < 0.1 + 0.15 * x ? 1 : 0))
        let m = fitGradeProbs([{ grade: g, label: y, lo: 0, hi: n }], 4, { minCount: 0 })
        let y2 = g.map((x) => (R() < 0.25 + 0.15 * x ? 1 : 0))
        let e2 = evalGradeProbs(m, [{ grade: g, label: y2, lo: 0, hi: n }])
        assert.ok(e2.skill > e2.skillClim + 0.03, `skill ${e2.skill} skillClim ${e2.skillClim}`)
        assert.ok(e2.reliability > 0.01)
    })

    it(`退化: 可算之根為 0 拋錯; 全部成立時 uncertainty 為 0 而 skillClim 為 NaN; 可算之級不足 2 個時 monotone 為 null`, function() {
        assert.throws(() => fitGradeProbs([{ grade: [NaN, 1], label: [1, NaN], lo: 0, hi: 2 }], 2), { message: 'invalid data: must be data with at least one bar whose grade and label are both given' })
        let e = evalGradeProbs({ nGrade: 2, base: 0.5, prob: [0.5, 0.9] }, [{ grade: [1, 1, 1], label: [1, 1, 1], lo: 0, hi: 3 }])
        assert.strictEqual(e.uncertainty, 0)
        assert.ok(Number.isNaN(e.skillClim))
        assert.strictEqual(e.monotone, null)
        assert.ok(Number.isNaN(e.actual[0]))
        //極小之機率(審查之例): 平方和各自下溢時, skill 仍為可表示之比值 1 − (2e-300 / 1e-300)² = −3
        let tinyE = evalGradeProbs({ nGrade: 1, base: 1e-300, prob: [2e-300] }, [{ grade: [0, 0, 0], label: [0, 0, 0], lo: 0, hi: 3 }])
        assert.ok(Math.abs(tinyE.skill - (-3)) < 1e-12, `${tinyE.skill}`)
    })

    it(`輸入: 數字字串、缺值、級與目標超出值域拋錯(帶索引); model 無效拋錯; minCount 無效改用預設並於 opt.debug 警告`, function() {
        let d1 = [{ grade: [0, 1, 1, 0], label: [0, 1, 1, 1], lo: 0, hi: 4 }]
        let d2 = [{ grade: ['0', '1', ' 1 ', 0], label: ['0', 1, '1', '1'], lo: '0', hi: '4' }]
        assert.deepStrictEqual(fitGradeProbs(d1, 2, { minCount: 1 }), fitGradeProbs(d2, '2', { minCount: '1' }))
        assert.throws(() => fitGradeProbs([{ grade: [0, 2], label: [0, 1], lo: 0, hi: 2 }], 2), { message: 'invalid data[0].grade[1]: must be an integer within [0, nGrade) or a missing value' })
        assert.throws(() => fitGradeProbs([{ grade: [0, 1], label: [0, 3], lo: 0, hi: 2 }], 2), { message: 'invalid data[0].label[1]: must be 0, 1 or a missing value' })
        assert.throws(() => fitGradeProbs(d1, 0), { message: 'invalid nGrade: must be an integer from 1 to 10000000' })
        assert.throws(() => evalGradeProbs({ nGrade: 2, base: 0.5, prob: [0.5] }, d1), { message: 'invalid model.prob: must be an array whose length is model.nGrade' })
        assert.throws(() => evalGradeProbs({ nGrade: 2, base: 0.5, prob: [0.5, NaN] }, d1), { message: 'invalid model.prob[1]: must be a number within [0, 1]' })
        assert.throws(() => evalGradeProbs({ nGrade: 2, base: 2, prob: [0.5, 0.5] }, d1), { message: 'invalid model.base: must be a number within [0, 1]' })
        assert.throws(() => evalGradeProbs(null, d1), { message: 'invalid model: must be an object' })
        //minCount 為調校值(K3): 無效改用預設 30, debug 時經 funLog 警告(不含值)
        let logs = []
        getOptReader.resetWarned() //同一行程內同鍵只警告一次(mocha --parallel 之 worker 跨檔重用)
        let a = fitGradeProbs(d1, 2, { minCount: 'abc', debug: true, funLog: (msg) => logs.push(msg) })
        let b = fitGradeProbs(d1, 2)
        assert.deepStrictEqual(a, b)
        assert.ok(logs.length === 1 && /invalid opt\.minCount: must be a non-negative integer, using default 30/.test(logs[0]), JSON.stringify(logs))
        assert.ok(!logs[0].includes('abc'))
        //opt 非物件(只有調校值之函數): 視為未給, 不拋錯
        assert.deepStrictEqual(fitGradeProbs(d1, 2, 'x'), b)
    })

})
