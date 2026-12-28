import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import * as ws from '../src/WStatistic.mjs'


//規則帳本 R1(錯誤之通道): Promise 類函數之 reject 一律為 Error, 訊息為固定文字; 不以字串 reject
describe(`unit-rejectError Promise 類函數之 reject 一律為 Error(R1)`, function() {

    let NA = 'arr is not an array'
    let NE = 'arr is not an effective array'
    let ND = 'no effective data'
    let BP = 'invalid p: must be a number from 0 to 1'
    let BR = 'invalid ratio: must be a number from 0 to 1'
    let BM = `invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'`
    let BI = 'invalid opt.useRegIntercept: must be a boolean'
    let NF = 'can not fit gamma distribution'
    let ok = [1.2, 2.4, 1.3, 3.1, 0.9]
    let pts = [[1, 2], [2, 4], [3, 7]]
    let bad = ['a', null]

    //cases: 函數 → [呼叫, 訊息]
    let cases = {
        arrAverageWithNormCI: [[() => ws.arrAverageWithNormCI('x', 0.95), NA], [() => ws.arrAverageWithNormCI([], 0.95), NE], [() => ws.arrAverageWithNormCI(ok, 2), BP], [() => ws.arrAverageWithNormCI(ok, 0.95, 'x'), BM], [() => ws.arrAverageWithNormCI(bad, 0.95), ND]],
        arrAverageWithLogNormCI: [[() => ws.arrAverageWithLogNormCI('x', 0.95), NA], [() => ws.arrAverageWithLogNormCI([], 0.95), NE], [() => ws.arrAverageWithLogNormCI(ok, 2), BP], [() => ws.arrAverageWithLogNormCI(ok, 0.95, 'x'), BM], [() => ws.arrAverageWithLogNormCI([-1, 0], 0.95), ND]],
        arrGammaFit: [[() => ws.arrGammaFit('x'), NA], [() => ws.arrGammaFit([]), NE], [() => ws.arrGammaFit(bad), ND], [() => ws.arrGammaFit(ok, { min: -1.7e308, max: 1.7e308 }), NF], [() => ws.arrGammaFit([1, 2, 3], { min: 0, max: 1e12 }), NF], [() => ws.arrGammaFit(ok, { n: 0 }), 'invalid opt.n: must be a positive integer']],
        arrGammaHist: [[() => ws.arrGammaHist('x'), NA], [() => ws.arrGammaHist([]), NE], [() => ws.arrGammaHist(bad), ND]],
        arrGammaInv: [[() => ws.arrGammaInv('x', 0.5), NA], [() => ws.arrGammaInv([], 0.5), NE], [() => ws.arrGammaInv(ok, 2), BR], [() => ws.arrGammaInv(bad, 0.5), ND], [() => ws.arrGammaInv([1, 2, 3], 0.5, { min: 0, max: 1e12 }), NF]],
        arrLogNormHist: [[() => ws.arrLogNormHist('x'), NA], [() => ws.arrLogNormHist([]), NE], [() => ws.arrLogNormHist([-1, 0]), ND]],
        arrLogNormInv: [[() => ws.arrLogNormInv('x', 0.5), NA], [() => ws.arrLogNormInv([], 0.5), NE], [() => ws.arrLogNormInv(ok, 'x'), BR], [() => ws.arrLogNormInv([-1, 0], 0.5), ND]],
        arrNormHist: [[() => ws.arrNormHist('x'), NA], [() => ws.arrNormHist([]), NE], [() => ws.arrNormHist(bad), ND]],
        arrNormInv: [[() => ws.arrNormInv('x', 0.5), NA], [() => ws.arrNormInv([], 0.5), NE], [() => ws.arrNormInv(ok, -1), BR], [() => ws.arrNormInv(bad, 0.5), ND], [() => ws.arrNormInv([3, 3], 0.5), 'std <= 0']],
        sampleRandom: [[() => ws.sampleRandom('x'), 'invalid name: must be a supported distribution name'], [() => ws.sampleRandom('pareto', { scale: 1, shape: 2 }), 'invalid pareto.sample'], [() => ws.sampleRandom('normal', { mu: 0 }), 'invalid opt.sigma: must be a non-negative number']],
        studentTInv: [[() => ws.studentTInv('x'), 'invalid n: must be an integer of at least 2'], [() => ws.studentTInv(1), 'invalid n: must be an integer of at least 2'], [() => ws.studentTInv(5, 2), BP]],
        regLine: [[() => ws.regLine([]), NE], [() => ws.regLine([bad]), ND], [() => ws.regLine(pts, { useRegIntercept: 1 }), BI]],
        regPoly: [[() => ws.regPoly([], 2), NE], [() => ws.regPoly([bad], 2), ND], [() => ws.regPoly(pts, 0), null], [() => ws.regPoly(pts, 2, { useRegIntercept: 1 }), BI]],
        regPower: [[() => ws.regPower([]), NE], [() => ws.regPower([bad]), ND]],
        regMpLine: [[() => ws.regMpLine('x', [[1]]), 'matX is not an effective array'], [() => ws.regMpLine([[1], [2]], [[1], ['x']]), 'Input data contains non-numeric values'], [() => ws.regMpLine([[1], [2]], [[1], [2]], { useRegIntercept: 1 }), BI]],
        histGen: [[() => ws.histGen(ok, 5), 'invalid fun'], [() => ws.histGen(ok, () => 0, { n: 0 }), 'invalid opt.n: must be a positive integer']],
    }

    for (let [fn, list] of Object.entries(cases)) {
        it(`${fn}: ${list.length} 種失敗皆為 Error, 訊息為固定文字`, async function() {
            for (let [f, msg] of list) {
                let r = { ok: true }
                try {
                    await f()
                }
                catch (err) {
                    r = { err }
                }
                assert.ok(!r.ok, `${fn} 應失敗: ${msg}`)
                assert.ok(r.err instanceof Error, `${fn} ${msg}: 失敗之值須為 Error, 得 ${typeof r.err}`)
                if (msg !== null) {
                    assert.equal(r.err.message, msg, fn)
                }
            }
        })
    }

    it(`同步版(useSync)丟出之訊息與非同步版相同`, async function() {
        for (let f of [(o) => ws.regLine([bad], o), (o) => ws.regPoly([bad], 2, o), (o) => ws.regPower([bad], o), (o) => ws.regMpLine('x', [[1]], o)]) {
            let a = null
            let b = null
            try {
                f({ useSync: true })
            }
            catch (err) {
                a = err
            }
            await f({}).catch((err) => {
                b = err
            })
            assert.ok(a instanceof Error && b instanceof Error)
            assert.equal(a.message, b.message)
        }
    })

    //failOf, 失敗之值; 成功者斷言失敗
    let failOf = async (p) => {
        let r = null
        try {
            await p
        }
        catch (err) {
            r = { err }
        }
        assert.ok(r !== null, '應失敗')
        return r.err
    }

    //thrown, 使用端回呼 fun 之兩種失敗: 同步拋出、回傳之 Promise 被拒絕
    let thrown = (v) => [
        ['拋出', () => {
            throw v
        }],
        ['拒絕', () => Promise.reject(v)],
    ]

    it(`histGen: 使用端之 fun 拋出或拒絕非 Error 者, 失敗之值為 Error, 訊息為該值之文字`, async function() {
        for (let [v, msg] of [
            ['boom', 'boom'],
            [404, '404'],
            [undefined, 'undefined'],
            [null, 'null'],
            [{ a: 1 }, '{"a":1}'],
            [{ code: 5, message: 'm' }, 'm'],
        ]) {
            for (let [kind, fun] of thrown(v)) {
                let err = await failOf(ws.histGen(ok, fun))
                assert.ok(err instanceof Error, `${kind} ${msg}: 得 ${typeof err}`)
                assert.equal(err.message, msg, kind)
            }
        }
    })

    it(`histGen: 使用端之 fun 拋出或拒絕 Error 者(含其子類別)原樣交出, 不另包一層`, async function() {
        class MyError extends Error {}
        for (let e of [new Error('a'), new TypeError('b'), Object.assign(new MyError('c'), { code: 'E_C' })]) {
            for (let [kind, fun] of thrown(e)) {
                assert.ok(await failOf(ws.histGen(ok, fun)) === e, `${kind} ${e.message}`)
            }
        }
    })

    it(`histGen: 使用端之 fun 拋出無法判讀之值, 失敗之值仍為 Error 而有訊息`, async function() {
        let p = Proxy.revocable({}, {})
        p.revoke()
        let noText = {
            toString() {
                throw new Error('x')
            },
            toJSON() {
                throw new Error('x')
            },
        }
        for (let v of [p.proxy, noText, Symbol('s'), () => 1]) {
            for (let [kind, fun] of thrown(v)) {
                let err = await failOf(ws.histGen(ok, fun))
                assert.ok(err instanceof Error && typeof err.message === 'string' && err.message !== '', kind)
            }
        }
    })

    it(`histGen: fun 之回傳值照舊(非 Promise 者原樣, Promise 者取其值)`, async function() {
        let thenable = {
            then: 'x',
            a: 1,
        }
        for (let v of [0, null, undefined, 'x', thenable]) {
            assert.ok((await ws.histGen(ok, () => v)).curveY === v)
            assert.ok((await ws.histGen(ok, async () => v)).curveY === v)
        }
    })

    //掃描: Promise.reject 之引數只可為 new Error(…) 或 catch 所得之 err
    let badRejects = (text) => {
        let out = []
        for (let ln of text.split('\n')) {
            if (/^\s*(\*|\/\/)/.test(ln)) {
                continue
            }
            for (let m of ln.matchAll(/\breject\(\s*([^\s][^\n]*)/g)) {
                if (!/^(new Error\(|err\))/.test(m[1])) {
                    out.push(ln.trim())
                }
            }
        }
        return out
    }

    it(`掃描器自測: 抓得到字串、樣板字串、err.message; 放行 new Error 與 err; 不計註解`, function() {
        for (let s of [`return Promise.reject('x')`, 'return Promise.reject(`x`)', 'Promise.reject(err.message)', 'reject( "x")', 'reject(msg)']) {
            assert.equal(badRejects(s).length, 1, s)
        }
        for (let s of [`Promise.reject(new Error('x'))`, 'Promise.reject(err)', ` * reject('x')`, `    //reject('x')`]) {
            assert.equal(badRejects(s).length, 0, s)
        }
    })

    it(`src 內無以字串 reject 之站點`, function() {
        let dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
        let files = fs.readdirSync(dir).filter((f) => f.endsWith('.mjs')).concat(fs.readdirSync(path.join(dir, 'core')).map((f) => `core/${f}`))
        let nSite = 0
        let bads = []
        for (let f of files) {
            let text = fs.readFileSync(path.join(dir, f), 'utf8')
            nSite += (text.match(/Promise\.reject\(/g) || []).length
            bads.push(...badRejects(text).map((s) => `${f}: ${s}`))
        }
        assert.ok(files.length >= 60 && nSite >= 40, `前提: 掃 ${files.length} 檔 ${nSite} 站點`)
        assert.deepEqual(bads, [])
    })

})
