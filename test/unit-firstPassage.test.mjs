import assert from 'assert/strict'
import * as ws from '../src/WStatistic.mjs'
import firstPassage from '../src/firstPassage.mjs'
import errText from './tools/errText.mjs'
import { fixedExact, gridWalk, seriesExact } from './tools/refFirstPassage.mjs'


//規則帳本 R29(首次到達)、R17(opt.decay 為嚴格鍵)、R18(opt 之讀取與固定訊息)、R22 第 4 點(極端量級)
//  dX = μ(t) dt + sd dW, X(0) = 0, 第一次到達 +upper 或 −lower 即停止, 不限期限; 未給 opt.decay 時 μ(t) = mean, 給者 μ(t) = mean × e^(−t ÷ decay)
//  記號: x = |mean| × (upper + lower) ÷ sd², p = lower ÷ (upper + lower)(無平均時先到上界之機率), kappa = decay × sd² ÷ (upper + lower)²


//確定性PRNG(mulberry32)
function mulberry32(a) {
    return function() {
        a |= 0
        a = a + 0x6D2B79F5 | 0
        let t = Math.imul(a ^ a >>> 15, 1 | a)
        t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t
        return ((t ^ t >>> 14) >>> 0) / 4294967296
    }
}


//rel, 相對差; 兩者皆 0 或同為無限大者為 0
let rel = (v, t) => Object.is(v, t) ? 0 : Math.abs(v / t - 1)


//near, 機率之絕對差、步數之相對差皆不逾 tolP、tolT(NaN 亦判為不符)
let near = (r, t, tolP, tolT, msg) => {
    for (let k of ['upper', 'lower']) {
        assert.ok(Math.abs(r[k] - t[k]) <= tolP, `${msg} ${k}: 得 ${r[k]}, 應為 ${t[k]}`)
    }
    assert.ok(rel(r.steps, t.steps) <= tolT, `${msg} steps: 得 ${r.steps}, 應為 ${t.steps}`)
}


//nearRel, 三個值之相對差皆不逾 tol
let nearRel = (r, t, tol, msg) => {
    for (let k of ['upper', 'lower', 'steps']) {
        assert.ok(rel(r[k], t[k]) <= tol, `${msg} ${k}: 得 ${r[k]}, 應為 ${t[k]}`)
    }
}


//unit, 以 upper + lower = 1、sd = 1 表示之輸入(此時 steps 即以 (upper + lower)² ÷ sd² 為單位)
let unit = (x, kappa, p) => firstPassage(x, 1, 1 - p, p, kappa === Infinity ? {} : { decay: kappa })


//gridRef, 格點參考解(起點在第 k 格, 共 n 格)
let gridRef = (x, kappa, k, n) => {
    let g = gridWalk(x, kappa, k, n)
    return { upper: g.upper, lower: g.lower, steps: g.tau }
}


let allNaN = { upper: NaN, lower: NaN, steps: NaN }


describe('unit-firstPassage: 首次到達', function() {

    describe('輸入與回傳', function() {

        it('主入口有匯出, 且同步回傳只含 upper、lower、steps 之物件', function() {
            assert.ok(ws.firstPassage === firstPassage)
            let r = firstPassage(0.1, 1, 3, 2)
            assert.deepEqual(Object.keys(r), ['upper', 'lower', 'steps'])
            assert.deepEqual(Object.keys(firstPassage(-0.1, 1, 3, 2, { decay: 5 })), ['upper', 'lower', 'steps'])
        })

        it('必須參數無效時拋固定訊息', function() {
            let good = [0.1, 1, 3, 2]
            let names = ['mean', 'sd', 'upper', 'lower']
            let bad = [undefined, null, '', 'abc', NaN, Infinity, -Infinity, true, [], {}, () => 1]
            names.forEach((name, i) => {
                let desc = i === 0 ? 'a number' : 'a positive number'
                for (let v of i === 0 ? bad : [...bad, 0, '0', -1, '-1']) {
                    let args = [...good]
                    args[i] = v
                    let msg = null
                    try {
                        firstPassage(...args)
                    }
                    catch (err) {
                        msg = errText(err)
                    }
                    assert.equal(msg, `invalid ${name}: must be ${desc}`, `${name} = ${String(v)}`)
                }
            })
        })

        it('mean 可為 0 與負數; 四個參數與 opt.decay 皆可為數字字串', function() {
            assert.deepEqual(firstPassage('0.1', '1', '3', '2', { decay: '5' }), firstPassage(0.1, 1, 3, 2, { decay: 5 }))
            assert.deepEqual(firstPassage('-0.1', '1', '3', '2'), firstPassage(-0.1, 1, 3, 2))
            assert.deepEqual(firstPassage('0', 1, 3, 2), firstPassage(0, 1, 3, 2))
        })

        it('opt.decay: undefined、null 同未給, 給了而無效時拋固定訊息, 不靜默改用不消退', function() {
            let def = firstPassage(0.1, 1, 3, 2)
            for (let opt of [undefined, {}, { decay: undefined }, { decay: null }]) {
                assert.deepEqual(firstPassage(0.1, 1, 3, 2, opt), def)
            }
            for (let v of [0, '0', -1, NaN, Infinity, '', 'abc', true, [], {}]) {
                for (let mean of [0.1, 0, -0.1]) {
                    let msg = null
                    try {
                        firstPassage(mean, 1, 3, 2, { decay: v })
                    }
                    catch (err) {
                        msg = errText(err)
                    }
                    assert.equal(msg, 'invalid opt.decay: must be a positive number', `decay = ${String(v)}`)
                }
            }
        })

    })

    describe('固定平均', function() {

        it('mean 為 0: 先到上界為 lower ÷ (upper + lower), 先到下界為 upper ÷ (upper + lower), 步數為 upper × lower ÷ sd²', function() {
            assert.deepEqual(firstPassage(0, 1, 3, 2), { upper: 0.4, lower: 0.6, steps: 6 })
            assert.deepEqual(firstPassage(0, 2, 1, 3), { upper: 0.75, lower: 0.25, steps: 0.75 })
            assert.deepEqual(firstPassage(0, 1, 3, 2, { decay: 5 }), { upper: 0.4, lower: 0.6, steps: 6 })
        })

        it('對 BigInt 參考解: 三個值之相對差皆 <= 1e-12, 含接近 0 之機率與兩種計算式之分界兩側', function() {
            //2 × |mean| × (upper + lower) ÷ sd² 自 1e-16 至 700(計算式之分界為 0.5), upper ÷ lower 自 1e-3 至 1e3
            for (let w of [1e-16, 1e-10, 1e-5, 1e-3, 0.1, 0.4, 0.4999999, 0.5000001, 0.6, 1, 3, 10, 36, 100, 700]) {
                for (let r of [1e-3, 0.1, 1, 7, 1e3]) {
                    for (let sg of [1, -1]) {
                        let [sd, lower] = [0.37, 1.7]
                        let upper = lower * r
                        let mean = sg * w * sd * sd / 2 / (upper + lower)
                        nearRel(firstPassage(mean, sd, upper, lower), fixedExact(mean, sd, upper, lower), 1e-12, `w ${w} r ${r} sg ${sg}`)
                    }
                }
            }
        })

        it('定義之核對: 每步 +1 之機率為 g、−1 為 1 − g 之賭徒破產問題, 取 sd² = 2(2g − 1) ÷ ln(g ÷ (1 − g)) 時機率與步數全同', function() {
            //破產問題以其差分方程求解(三對角), 不用首達公式: v_i = 1 + g v_(i + 1) + (1 − g) v_(i − 1), 機率同式而無常數項
            let ruin = (g, z, n) => {
                let solve = (c, last) => {
                    let e = [0]
                    let f = [0]
                    for (let i = 1; i < n; i++) {
                        let d = 1 - (1 - g) * e[i - 1]
                        e[i] = g / d
                        f[i] = (c + (1 - g) * f[i - 1]) / d
                    }
                    let v = last
                    for (let i = n - 1; i >= z; i--) {
                        v = e[i] * v + f[i]
                    }
                    return v
                }
                let upper = solve(0, 1)
                return { upper, lower: 1 - upper, steps: solve(1, 0) }
            }
            for (let [g, z, n] of [[0.45, 9, 10], [0.45, 90, 100], [0.45, 99, 100], [0.4, 90, 100], [0.4, 99, 100], [0.55, 3, 10], [0.6, 1, 20]]) {
                let mean = 2 * g - 1
                let sd = Math.sqrt(2 * mean / Math.log(g / (1 - g)))
                near(firstPassage(mean, sd, n - z, z), ruin(g, z, n), 1e-12, 1e-12, `g ${g} z ${z} n ${n}`)
            }
        })

        it('性質: upper 機率 × upper − lower 機率 × lower = mean × steps', function() {
            let rnd = mulberry32(11)
            for (let i = 0; i < 300; i++) {
                let [mean, sd, a, b] = [(rnd() - 0.5) * 2, 0.2 + rnd() * 3, 0.1 + rnd() * 9, 0.1 + rnd() * 9]
                let r = firstPassage(mean, sd, a, b)
                assert.ok(Math.abs(r.upper * a - r.lower * b - mean * r.steps) <= 1e-13 * (a + b), `${mean} ${sd} ${a} ${b}`)
            }
        })

    })

    describe('平均消退', function() {

        it('格點參考解本身: 固定平均時與 BigInt 參考解相符; 消退時與 BigInt 之級數解相符', function() {
            for (let [x, k, n] of [[0, 15, 30], [3, 9, 30], [10, 27, 30], [-3, 9, 30]]) {
                near(gridRef(x, Infinity, k, n), fixedExact(x, 1, 1 - k / n, k / n), 1e-8, 1e-8, `x ${x} k ${k}`)
            }
            for (let [x, kappa, k, n] of [[1, 0.2, 12, 30], [3, 0.05, 21, 30], [-3, 0.05, 12, 30]]) {
                let s = seriesExact(x, 1, 1 - k / n, k / n, kappa, 120, 600n)
                assert.ok(s.tail < 1e-12)
                near(gridRef(x, kappa, k, n), s, 1e-8, 1e-8, `x ${x} kappa ${kappa}`)
            }
        })

        it('對格點參考解: 機率之絕對差、步數之相對差皆 <= 1e-6(平均弱至中等)', function() {
            for (let x of [0.3, 3, 10]) {
                for (let [k, n] of [[20, 21], [12, 20], [4, 20], [1, 21]]) {
                    for (let rho of [1e-3, 0.03, 0.3, 3, 1e3]) {
                        let p = k / n
                        let kappa = rho * p * (1 - p)
                        near(unit(x, kappa, p), gridRef(x, kappa, k, n), 1e-6, 1e-6, `x ${x} p ${p} rho ${rho}`)
                    }
                }
            }
        })

        it('對格點參考解: 平均強至 x = 500 者亦同', function() {
            for (let [x, kappa, k, n] of [[50, 0.1, 57, 60], [50, 1, 3, 60], [500, 0.003, 270, 300], [500, 1, 150, 300], [500, 100, 15, 300]]) {
                near(unit(x, kappa, k / n), gridRef(x, kappa, k, n), 1e-6, 1e-6, `x ${x} kappa ${kappa} k ${k}`)
            }
            //需時較長者為凍結值: 同一格點參考解以 320、240、140 格算得
            near(unit(500, 0.003, 0.1), { upper: 1, lower: 0, steps: 0.0027607272763 }, 1e-9, 1e-7, 'x 500 kappa 0.003')
            near(unit(500, 0.0005, 0.9), { upper: 0.9999999553, lower: 4.47e-8, steps: 2.5854944627e-4 }, 1e-9, 1e-7, 'x 500 kappa 0.0005')
            near(unit(200, 0.001, 0.5), { upper: 0.6999997111694, lower: 0.3000002888306, steps: 0.2100002889976 }, 1e-9, 1e-9, 'x 200 kappa 0.001')
        })

        it('對 BigInt 之級數解: 平均弱或消退快者之差 <= 1e-11(含起點極近任一界線)', function() {
            for (let [x, kappa] of [[0.02, 90], [0.5, 1.9], [1, 0.4], [7, 0.01], [-7, 0.01], [40, 3e-4], [-700, 1e-6]]) {
                for (let p of [1e-3, 0.3, 0.5, 0.9, 0.999]) {
                    let s = seriesExact(x, 1, 1 - p, p, kappa, 100, 500n)
                    assert.ok(s.tail < 1e-13)
                    near(unit(x, kappa, p), s, 1e-11, 1e-11, `x ${x} kappa ${kappa} p ${p}`)
                }
            }
        })

        it('decay 極大趨近固定平均: 差與 decay 成反比, 無門檻處之跳動', function() {
            for (let x of [2, -20]) {
                let t = firstPassage(x, 1, 0.6, 0.4)
                let d0 = null
                for (let e = 3; e <= 7; e++) {
                    let r = firstPassage(x, 1, 0.6, 0.4, { decay: 10 ** e })
                    let d = Math.abs(r.steps / t.steps - 1)
                    if (d0 !== null) {
                        assert.ok(Math.abs(d0 / d - 10) < 0.2, `x ${x} decay 1e${e}: 差 ${d0} 之後為 ${d}`)
                    }
                    d0 = d
                }
                for (let e of [11, 12, 13, 100, 300]) {
                    near(firstPassage(x, 1, 0.6, 0.4, { decay: 10 ** e }), t, 1e-9, 1e-9, `x ${x} decay 1e${e}`)
                }
            }
        })

        it('平均極弱而消退極慢: 與固定平均相同(級數於此大數相消, 須走推進之解法)', function() {
            for (let [x, kappa] of [[1e-6, 4e11], [1e-8, 4e15], [1e-10, 4e19]]) {
                for (let p of [0.1, 0.4, 0.9]) {
                    near(unit(x, kappa, p), unit(x, Infinity, p), 1e-12, 1e-12, `x ${x} kappa ${kappa} p ${p}`)
                }
            }
        })

        it('decay 極小趨近無平均: 差與 decay 成正比, 至 0 為止無跳動', function() {
            let d0 = null
            for (let e = 2; e <= 12; e++) {
                let r = firstPassage(3, 1, 0.6, 0.4, { decay: 10 ** -e })
                //最終位置之期望值增加 mean × decay, 故先到上界之機率增加 mean × decay ÷ (upper + lower)
                let d = r.upper - 0.4
                assert.ok(Math.abs(d / (3 * 10 ** -e) - 1) < (e < 4 ? 0.1 : 1e-3), `decay 1e-${e}: ${d}`)
                assert.ok(d0 === null || d < d0)
                d0 = d
            }
            near(firstPassage(3, 1, 0.6, 0.4, { decay: 1e-300 }), { upper: 0.4, lower: 0.6, steps: 0.24 }, 1e-15, 1e-15, 'decay 1e-300')
        })

        it('兩種解法與固定平均之交界兩側相接', function() {
            let near2 = (f, v, msg) => near(f(v * (1 - 1e-9)), f(v * (1 + 1e-9)), 3e-9, 3e-8, msg)
            for (let p of [0.02, 0.5, 0.98]) {
                //2 × decay × mean² ÷ sd² = 1
                near2((x) => unit(x, 0.02, p), 5, `p ${p} 平均之界`)
                near2((x) => unit(-x, 5e-5, p), 100, `p ${p} 平均之界`)
                near2((x) => unit(x, 5e-6, p), 316.22776601683796, `p ${p} 平均之界`)
                //√(2 ÷ kappa) = 0.15
                near2((kappa) => unit(0.05, kappa, p), 2 / 0.0225, `p ${p} 消退之界`)
                //mean × decay 為上下界間距之 1e12 倍
                near2((kappa) => unit(4, kappa, p), 2.5e11, `p ${p} 極慢消退之界`)
            }
            //起點在正中之兩側(級數由較近之一側起算)
            near(unit(1, 0.3, 0.5 - 1e-12), unit(1, 0.3, 0.5 + 1e-12), 1e-11, 1e-11, '正中')
        })

    })

    describe('兩者共通之性質', function() {

        it('鏡射: mean 反號且上下界對調, 兩機率對調而步數不變(逐位相同)', function() {
            let rnd = mulberry32(21)
            for (let i = 0; i < 400; i++) {
                let [mean, sd, a, b] = [rnd() * 3, 0.3 + rnd() * 3, 0.1 + rnd() * 9, 0.1 + rnd() * 9]
                let opt = i % 2 ? {} : { decay: 10 ** (rnd() * 6 - 3) }
                let r = firstPassage(mean, sd, a, b, opt)
                assert.deepEqual(firstPassage(-mean, sd, b, a, opt), { upper: r.lower, lower: r.upper, steps: r.steps })
            }
        })

        it('縮放: mean、sd、upper、lower 同乘 c 不變; mean × k、sd × √k、decay ÷ k 時機率不變而步數 ÷ k(含 1e±150)', function() {
            let sets = [[0.1, 1, 3, 2], [-2, 1, 3, 2], [0.001, 0.7, 0.2, 5], [0, 1, 1, 3], [20, 1, 1, 1]]
            for (let [mean, sd, a, b] of sets) {
                for (let decay of [null, 0.03, 5, 400]) {
                    let base = firstPassage(mean, sd, a, b, { decay })
                    //固定平均三個值皆有相對精度; 消退者之機率為絕對精度
                    let same = (r, t, msg) => decay === null ? nearRel(r, t, 1e-13, msg) : near(r, t, 1e-11, 1e-9, msg)
                    for (let c of [2 ** 40, 2 ** -900]) {
                        //2 之冪之縮放為精確運算: 逐位相同
                        assert.deepEqual(firstPassage(mean * c, sd * c, a * c, b * c, { decay }), base)
                    }
                    for (let c of [1e-150, 1e-7, 1e150, 1e300]) {
                        same(firstPassage(mean * c, sd * c, a * c, b * c, { decay }), base, `c ${c} mean ${mean} decay ${decay}`)
                    }
                    for (let k of [1e-150, 1e-7, 1e7, 1e150]) {
                        let r = firstPassage(mean * k, sd * Math.sqrt(k), a, b, { decay: decay === null ? null : decay / k })
                        same(r, { ...base, steps: base.steps / k }, `k ${k} mean ${mean} decay ${decay}`)
                    }
                }
            }
        })

        it('恆等: 兩機率之和為 1(固定平均 1e-14, 消退 1e-9), 且皆在 0 至 1 之間', function() {
            let rnd = mulberry32(31)
            for (let i = 0; i < 1500; i++) {
                let x = 10 ** (rnd() * 5 - 2.5)
                let [p, kappa] = [rnd(), 10 ** (rnd() * 8 - 5)]
                let r = unit(x, i % 3 ? Infinity : kappa, p)
                assert.ok(Math.abs(r.upper + r.lower - 1) <= (i % 3 ? 1e-14 : 1e-9), `x ${x} kappa ${kappa} p ${p}`)
                assert.ok(r.upper >= 0 && r.upper <= 1 && r.lower >= 0 && r.lower <= 1 && r.steps > 0, `x ${x} kappa ${kappa} p ${p}`)
            }
        })

        it('單調: mean 愈大, 或 mean 為正時 decay 愈大, 先到上界之機率愈大(隨機 2,000 組)', function() {
            let rnd = mulberry32(41)
            let nMean = 0
            let nDecay = 0
            for (let i = 0; i < 2000; i++) {
                let p = 0.02 + rnd() * 0.96
                let x = (rnd() - 0.4) * 10
                let kappa = 10 ** (rnd() * 5 - 3)
                let r = unit(x, kappa, p)
                //增量取 1% 至 20%, 使真值之差遠大於計算誤差; 已極近 0 或 1 者只要求不減
                let grow = 1.01 + rnd() * 0.19
                let more = (v, msg) => {
                    let sat = Math.min(r.upper, r.lower) < 1e-6 || Math.abs(x) * kappa < 1e-6
                    assert.ok(sat ? v >= r.upper - 1e-9 : v > r.upper, `${msg}: x ${x} kappa ${kappa} p ${p}`)
                    return sat ? 0 : 1
                }
                nMean += more(unit(x + Math.abs(x) * (grow - 1), kappa, p).upper, 'mean')
                if (x > 0) {
                    nDecay += more(unit(x, kappa * grow, p).upper, 'decay')
                }
                more(firstPassage(x + Math.abs(x) * (grow - 1), 1, 1 - p, p).upper - firstPassage(x, 1, 1 - p, p).upper + r.upper, 'mean(固定)')
            }
            assert.ok(nMean > 1800 && nDecay > 1000, `有鑑別力之組數 ${nMean}、${nDecay}`)
        })

    })

    describe('極端輸入', function() {

        it('中途溢位或下溢而真值可表示者照常計算', function() {
            let cases = [
                [0, 1e-200, 3e-200, 2e-200],
                [1e-201, 1e-200, 3e-200, 2e-200],
                [1e199, 1e200, 3e200, 2e200],
                [0, 1, 1e308, 1.5e308 / 1e308],
                [0, 1e200, 1.7e308, 1.7e308],
                [1e-300, 1e-150, 1e-10, 1e-300],
                [1e300, 1e10, 1, 1e-280],
                [1, 1e-160, 1e-10, 3],
                [-1, 1e-160, 1e-10, 3],
                [1e-160, 1, 1e162, 1e162],
                [0, 1e-160, 1e-320, 1],
            ]
            for (let [mean, sd, a, b] of cases) {
                nearRel(firstPassage(mean, sd, a, b), fixedExact(mean, sd, a, b), 1e-12, `${mean} ${sd} ${a} ${b}`)
            }
            //平均低於捨入者同無平均
            for (let mean of [5e-324, -5e-324, 1e-310, 1e-30]) {
                for (let decay of [null, 1e-300, 1e-3, 5, 1e5, 1e300]) {
                    nearRel(firstPassage(mean, 1, 3, 2, { decay }), { upper: 0.4, lower: 0.6, steps: 6 }, 1e-15, `mean ${mean} decay ${decay}`)
                }
            }
        })

        it('起點極近界線: 該側之機率與步數仍有相對精度(固定平均與消退)', function() {
            for (let b of [1e-9, 1e-100, 1e-300]) {
                nearRel(firstPassage(0.7, 1, 2, b), fixedExact(0.7, 1, 2, b), 1e-12, `lower ${b}`)
                nearRel(firstPassage(-0.7, 1, 2, b), fixedExact(-0.7, 1, 2, b), 1e-12, `lower ${b}`)
                //消退: lower 為極小時, 先到上界之機率與步數皆與 lower 成正比
                for (let [mean, decay] of [[0.7, 0.5], [0.7, 20], [-4, 3]]) {
                    let t = firstPassage(mean, 1, 2, 1e-7, { decay })
                    let r = firstPassage(mean, 1, 2, b / 100, { decay })
                    assert.ok(rel(r.upper / (b / 100), t.upper / 1e-7) < 1e-5, `lower ${b} decay ${decay}`)
                    assert.ok(rel(r.steps / (b / 100), t.steps / 1e-7) < 1e-5, `lower ${b} decay ${decay}`)
                }
            }
            //lower ÷ (upper + lower) 本身低於最小正數而機率可表示者
            let r = firstPassage(400, 1, 1, 1e-323, { decay: 1 })
            assert.ok(r.upper > 6e-321 && r.upper < 1.1e-320, `得 ${r.upper}`)
        })

        it('真值為最小正數之 0.3 至 3 倍: 三個值皆為最接近真值之浮點數(低於其一半者 0), 對 BigInt 參考解', function() {
            let MIN = Number.MIN_VALUE
            let lnMin = -1074 * Math.LN2
            let rnd = mulberry32(7)
            //每組回傳 [四個參數, 所看之值]; f 為該值與最小正數之比, 自 0.3 至 3
            let groups = {
                平均強: (f) => {
                    let v = 10 ** (rnd() * 4 - 3)
                    let u = -lnMin - Math.log(f) + Math.log(-Math.expm1(-v))
                    let [sd, m] = [0.5 + rnd(), 0.5 + rnd()]
                    return [[m, sd, v * sd * sd / 2 / m, u * sd * sd / 2 / m], 'lower']
                },
                起點極近上界: (f) => {
                    let u = rnd() < 0.5 ? 0.6 + rnd() * 6 : 3 + rnd() * 600 //前者之 v 本身低於最小正規數, 先捨入即可差 1 個最小正數
                    let v = Math.exp((lnMin + u) / 2 + Math.log(f) + Math.log(-Math.expm1(-u))) * Math.exp((lnMin + u) / 2)
                    let [sd, m] = [0.5 + rnd(), 0.5 + rnd()]
                    return [[m, sd, Math.max(v * sd * sd / 2 / m, MIN), u * sd * sd / 2 / m], 'lower']
                },
                起點極近下界: () => {
                    let sd = 1 + rnd() * 2
                    return [[1, sd, (0.5 + rnd() * 600) / 2 * sd * sd, Math.ceil(rnd() * 4) * MIN], 'upper']
                },
                平均弱: () => {
                    let b = 50 + rnd() * 300
                    return [[rnd() * 0.45 / 2 / b, 1, Math.ceil(rnd() * 400) * MIN, b], 'lower']
                },
                步數: (f) => {
                    let c = Math.sqrt(f) * 2 ** -537
                    let [a, b] = [c * (0.5 + rnd()), c * (0.5 + rnd())]
                    return [[rnd() * 2 ** 537, 1, a, b], 'steps']
                },
            }
            for (let [name, make] of Object.entries(groups)) {
                let n = 0
                let seen = new Set()
                for (let i = 0; i < 1200; i++) {
                    let [args, key] = make(0.3 + rnd() * 2.7)
                    let t = fixedExact(...args)
                    let r = firstPassage(...args)
                    if (t[key] > 3 * MIN) {
                        continue
                    }
                    n++
                    seen.add(t[key] / MIN)
                    assert.equal(r[key], t[key], `${name} ${args}: 得 ${r[key]}, 應為 ${t[key]}`)
                }
                assert.ok(n > 200 && [0, 1, 2, 3].every((k) => seen.has(k)), `前提: ${name} ${n} 組, 倍數 ${[...seen]}`)
            }
        })

        it('機率皆在 0 至 1 之間, 兩者之和與 1 之差至多 4.5e-16(固定平均, 隨機 60,000 組)', function() {
            let rnd = mulberry32(11)
            let nOne = 0
            for (let i = 0; i < 60000; i++) {
                let x = 10 ** (rnd() * 4 - 2) * (i % 4 < 2 ? 1 : -1)
                let p = 10 ** (rnd() * (i % 2 ? -3 : -20)) //一側之界線極近起點者(約 1e-16 以下), 另一側之機率之捨入可使公式之值略逾 1
                let r = firstPassage(x, 1, 1 - p, p)
                assert.ok(r.upper >= 0 && r.upper <= 1 && r.lower >= 0 && r.lower <= 1, `x ${x} p ${p}: ${r.upper} ${r.lower}`)
                assert.ok(Math.abs(r.upper + r.lower - 1) <= 4.5e-16, `x ${x} p ${p}: ${r.upper} ${r.lower}`)
                nOne += r.upper === 1 || r.lower === 1 ? 1 : 0
            }
            assert.ok(nOne > 100, `前提: 有取 1 者 ${nOne}`)
            for (let mean of [0.01, -0.01]) {
                assert.equal(firstPassage(mean, 1, 1.5, 1e-16).lower, 1)
                assert.equal(firstPassage(mean, 1, 1e-16, 1.5).upper, 1)
            }
        })

        it('真值超出浮點範圍: 步數為 Infinity 或 0, 機率為 0', function() {
            assert.deepEqual(firstPassage(0, 1, 1e200, 1e200), { upper: 0.5, lower: 0.5, steps: Infinity })
            assert.deepEqual(firstPassage(0, 1e200, 1, 1), { upper: 0.5, lower: 0.5, steps: 0 })
            //先到下界之真值為最小正數之 0.60、0.45 倍: 取較接近者, 即最小正數、0
            assert.deepEqual(firstPassage(1, 1, 1, 372.4), { upper: 1, lower: Number.MIN_VALUE, steps: 1 })
            assert.deepEqual(firstPassage(1, 1, 1, 372.55), { upper: 1, lower: 0, steps: 1 })
            assert.deepEqual(firstPassage(1, 1, 1, 400), { upper: 1, lower: 0, steps: 1 })
            assert.deepEqual(firstPassage(-1, 1, 400, 1), { upper: 0, lower: 1, steps: 1 })
            assert.deepEqual(firstPassage(0, 1, 2 ** 997, 2 ** -100), { upper: 0, lower: 1, steps: 2 ** 897 })
            assert.deepEqual(firstPassage(1e-300, 1e-200, 1e10, 1e10), { upper: 1, lower: 0, steps: Infinity })
            assert.deepEqual(firstPassage(0, 1, 1e200, 1e200, { decay: 1 }), { upper: 0.5, lower: 0.5, steps: Infinity })
        })

        it('消退而平均強度 |mean| × (upper + lower) ÷ sd² 大於 500: 三個值皆為 NaN; 500 以內者有值', function() {
            for (let mean of [250, -250]) {
                let r = firstPassage(mean, 1, 1, 1, { decay: 1 })
                near(r, { upper: mean > 0 ? 1 : 0, lower: mean > 0 ? 0 : 1, steps: 0.004 }, 1e-9, 1e-2, 'x 500')
                assert.deepEqual(firstPassage(mean * 1.000001, 1, 1, 1, { decay: 1 }), allNaN)
                assert.deepEqual(firstPassage(mean * 1e6, 1, 1, 1, { decay: 1 }), allNaN)
            }
            assert.deepEqual(firstPassage(1e200, 1e-200, 1, 1, { decay: 1e-190 }), allNaN)
        })

        it('大於 500 而消退極慢或極快者不受此限', function() {
            //mean × decay 大於 (upper + lower) 之 1e12 倍: 同未給 decay
            for (let [mean, sd, a, b] of [[300, 1, 1, 1], [-300, 1, 1, 1], [1, 1e-160, 1e-10, 3]]) {
                assert.deepEqual(firstPassage(mean, sd, a, b, { decay: 1e13 }), firstPassage(mean, sd, a, b))
            }
            assert.deepEqual(firstPassage(300, 1, 1, 1, { decay: 6e9 }), allNaN)
            //2 × decay × mean² ÷ sd² 不大於 1
            let s = seriesExact(1000, 1, 1, 1, 5e-7, 100, 500n)
            near(firstPassage(1000, 1, 1, 1, { decay: 5e-7 }), s, 1e-11, 1e-11, '極快消退')
            assert.deepEqual(firstPassage(1000, 1, 1, 1, { decay: 5.01e-7 }), allNaN)
        })

        it('消退而其他量極端: 有值者皆有限且合理, 不出現半套之 NaN', function() {
            let vs = [5e-324, 1e-310, 1e-200, 1e-20, 1, 1e20, 1e200, 1.7e308]
            let n = 0
            let nNaN = 0
            for (let mean of [0, ...vs]) {
                for (let sd of vs) {
                    for (let a of vs) {
                        for (let decay of vs) {
                            for (let b of [a, 1]) {
                                let r = firstPassage(mean, sd, a, b, { decay })
                                n++
                                let bad = [r.upper, r.lower, r.steps].filter((v) => Number.isNaN(v)).length
                                let msg = `${mean} ${sd} ${a} ${b} ${decay}: ${JSON.stringify(r)}`
                                assert.ok(bad === 0 || bad === 3, msg)
                                if (bad) {
                                    nNaN++
                                    //只有平均強度逾 500 者可為 NaN(以對數計, 不溢位)
                                    let lx = Math.log10(mean) + Math.log10(Math.max(a, b)) - 2 * Math.log10(sd)
                                    assert.ok(lx > 2, msg)
                                }
                                else {
                                    assert.ok(Math.abs(r.upper + r.lower - 1) <= 1e-9 && r.steps >= 0, msg)
                                }
                            }
                        }
                    }
                }
            }
            assert.ok(nNaN > 0 && nNaN < n / 2, `${nNaN} ÷ ${n}`)
        })

    })

})
