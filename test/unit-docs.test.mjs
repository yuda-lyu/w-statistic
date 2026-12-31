import assert from 'assert/strict'
import fs from 'fs'
import * as ws from '../src/WStatistic.mjs'
import { arr, ser, rank, sur, normal, CALLS, PLAIN } from './tools/optCalls.mjs'


//規則帳本 R31(公開函數之文件與程式相符): JSDoc 之 @param、@returns 與 README〈API 一覽〉為使用者唯一之介面說明
//  - 程式所讀之鍵 = JSDoc 所列之鍵(雙向): opt 之鍵, 及傳入之物件(series、data、cells、conds、model、res)之欄
//  - README 之表 = JSDoc 之 @param
//  - @returns 之型別 = 實際回傳者(async 函數為 Promise)
//opt.debug、opt.funLog 為全部函數共通, 載於 README〈Numeric handling〉, 不逐函數列


//EXCLUDED, 不查之匯出: 第三方之透傳物件, 與帶底線之內部函數
let EXCLUDED = ['_arrFilterByEPnum', '_arrFilterByEPnumAndToLog', 'jStat', 'simpleStatistics']


//docOf, 函數之 JSDoc(匯出函數之前最近之區塊)與簽章之參數名
let docOf = (fn) => {
    let t = fs.readFileSync(`./src/${fn}.mjs`, 'utf8').replace(/\r\n/g, '\n')
    let at = new RegExp(`^(?:async )?function ${fn}\\(([^)]*)\\)`, 'm').exec(t)
    let i = t.lastIndexOf('/**', at.index)
    let lines = t.slice(i, at.index).split('\n').map((l) => l.replace(/^ \* ?/, ''))
    let params = lines.filter((l) => l.startsWith('@param ')).map((l) => {
        let m = /^@param \{([^}]+)\} (\[?)([\w.]+)[^\s]* (.*)$/.exec(l)
        return { type: m[1], optional: m[2] === '[', name: m[3], text: m[4] }
    })
    let ret = lines.filter((l) => l.startsWith('@returns ')).map((l) => /^@returns \{([^}]+)\}/.exec(l)[1])
    let args = at[1].split(',').map((s) => s.split('=')[0].trim()).filter(Boolean)
    return { lines, params, ret, args }
}


//spy, 記錄被讀之鍵(字串鍵)
let spy = (target, seen) => {
    let note = (k) => {
        if (typeof k === 'string') {
            seen.add(k)
        }
    }
    return new Proxy(target, {
        getOwnPropertyDescriptor(t, k) {
            note(k)
            return Reflect.getOwnPropertyDescriptor(t, k)
        },
        get(t, k) {
            note(k)
            return Reflect.get(t, k)
        },
        has(t, k) {
            note(k)
            return Reflect.has(t, k)
        },
    })
}


let sorted = (vs) => [...vs].sort()


describe(`docs 文件與程式相符(R31)`, function() {

    let fns = Object.keys(ws).filter((k) => !EXCLUDED.includes(k))

    it(`盤點: 全部匯出函數皆在本檔所用之呼叫表`, function() {
        assert.ok(fns.length >= 56, `前提: 匯出 ${fns.length}`)
        assert.deepEqual(sorted([...Object.keys(CALLS), ...Object.keys(PLAIN)]), sorted(fns))
    })

    it(`JSDoc 之位置參數 = 函數簽章(名稱與次序)`, function() {
        for (let fn of fns) {
            let d = docOf(fn)
            assert.deepEqual(d.params.filter((p) => !p.name.includes('.')).map((p) => p.name), d.args, fn)
        }
    })

    it(`opt: 程式所讀之鍵 = JSDoc 所列之鍵 = 呼叫表所列之鍵`, async function() {
        for (let [fn, [call, strict, loose]] of Object.entries(CALLS)) {
            let seen = new Set()
            await call(spy(fn === 'sampleRandom' ? { ...normal } : {}, seen))
            seen.delete('debug')
            seen.delete('funLog')
            let listed = docOf(fn).params.filter((p) => p.name.startsWith('opt.')).map((p) => p.name.slice(4))
            if (fn === 'sampleRandom') {
                listed.push('mu', 'sigma') //分布參數鍵另列於說明, 見下案
            }
            assert.deepEqual(sorted(seen), sorted(listed), `${fn} 所讀與 JSDoc 所列`)
            assert.deepEqual(sorted([...strict, ...loose]), sorted(listed), `${fn} 呼叫表`)
        }
    })

    it(`sampleRandom: 各分布所讀之參數鍵 = 說明所列之鍵`, async function() {
        let all = { alpha: 2, beta: 2, df1: 5, df2: 5, local: 0, scale: 1, dof: 5, rate: 1, shape: 2, mu: 0, sigma: 1, a: 0, b: 2, c: 1, l: 3 }
        let rows = docOf('sampleRandom').lines.map((l) => /^- (\w+): (.+)$/.exec(l)).filter(Boolean)
        assert.equal(rows.length, 16)
        for (let [, name, text] of rows) {
            let listed = new Set(text.split('(')[0].split(', ')[0].match(/[a-z]\w*/g))
            let seen = new Set()
            assert.equal(typeof await ws.sampleRandom(name, spy({ ...all }, seen)), 'number', name)
            let common = ['debug', 'funLog', 'num', 'low', 'up']
            assert.deepEqual(sorted([...seen].filter((k) => !common.includes(k))), sorted(listed), name)
        }
    })

    it(`傳入之物件: 程式所讀之欄 = JSDoc 所列之欄`, function() {
        //[函數, 參數名, 以該物件呼叫]
        let cell = { grade: [0, 1], label: [0, 1], lo: 0, hi: 2 }
        let model = { nGrade: 2, base: 0.5, prob: [0.3, 0.6] }
        let panel = { rho: 0.2, phiC: 0.1, psi: [0.1] }
        let table = [
            ['aucIncrement', 'series', { ...ser, covariates: [rank] }, (o) => ws.aucIncrement([o])],
            ['clusterPropCI', 'data', { hit: 1, n: 3 }, (o) => ws.clusterPropCI([o, 0.2, 0.3])],
            ['evalGradeProbs', 'model', model, (o) => ws.evalGradeProbs(o, [cell])],
            ['evalGradeProbs', 'data', cell, (o) => ws.evalGradeProbs(model, [o])],
            ['familyMaxZ', 'cells', { v: 1, nul: [0, 1, 2], shifts: [1, 2, 3] }, (o) => ws.familyMaxZ([o])],
            ['fitGradeMeans', 'data', { grade: [0, 1], value: [0.5, 2], lo: 0, hi: 2 }, (o) => ws.fitGradeMeans([o], 2)],
            ['fitGradeProbs', 'data', cell, (o) => ws.fitGradeProbs([o], 2)],
            ['fitSurrogatePanel', 'series', sur[0], (o) => ws.fitSurrogatePanel([o])],
            ['gradeCount', 'conds', { side: 'high', thr: 0.5 }, (o) => ws.gradeCount([rank], [o])],
            ['makeSurrogatePanel', 'model', panel, (o) => ws.makeSurrogatePanel(o, sur)],
            ['makeSurrogatePanel', 'series', sur[0], (o) => ws.makeSurrogatePanel(panel, [o])],
            ['oneTailP', 'res', { pHigh: 0.2, pLow: 0.9 }, (o) => [ws.oneTailP(o, 1), ws.oneTailP(o, -1)]],
            ['shiftAuc', 'series', ser, (o) => ws.shiftAuc([o], [1, 2])],
            ['shiftAucIncrement', 'series', { ...ser, covariates: [rank] }, (o) => ws.shiftAucIncrement([o], [1, 2])],
            ['shiftMeanDiff', 'series', { value: ser.score, select: ser.label, lo: 0, hi: 6 }, (o) => ws.shiftMeanDiff([o], [1, 2])],
        ]
        for (let [fn, name, obj, call] of table) {
            let seen = new Set()
            call(spy(obj, seen))
            let text = docOf(fn).params.find((p) => p.name === name).text
            let brace = /\{ ([^}]*) \}/.exec(text)
            let listed = brace ? brace[1].split(', ').map((s) => s.split(':')[0]) : /(?:讀|用其)([\w、]+)/.exec(text)[1].split('、')
            assert.deepEqual(sorted(seen), sorted(listed), `${fn} ${name}`)
        }
    })

    it(`README〈API 一覽〉= JSDoc 之 @param`, function() {
        let rows = new Map(fs.readFileSync('./README.md', 'utf8').split(/\r?\n/)
            .map((l) => /^\| (\w+) \| ([^|]*) \| /.exec(l))
            .filter((m) => m && ws[m[1]] && !EXCLUDED.includes(m[1]))
            .map((m) => [m[1], m[2]]))
        for (let fn of fns) {
            assert.equal(rows.get(fn), docOf(fn).params.map((p) => (p.optional ? `[${p.name}]` : p.name)).join(', '), fn)
        }
    })

    it(`@returns 之型別 = 實際回傳者`, async function() {
        let typeOf = (r) => {
            if (typeof r === 'number') {
                return Number.isInteger(r) ? 'Integer' : 'Number'
            }
            return Array.isArray(r) ? 'Array' : (typeof r.then === 'function' ? 'Promise' : 'Object')
        }
        for (let fn of fns) {
            let d = docOf(fn)
            assert.equal(d.ret.length, 1, `${fn} 恰一個 @returns`)
            //依選項回傳兩種型別者, 兩種皆須出現
            let calls = fn in PLAIN ? [PLAIN[fn]] : [() => CALLS[fn][0](fn === 'sampleRandom' ? { ...normal } : {})]
            if (d.ret[0].includes('|')) {
                calls.push(() => CALLS[fn][0]({ useSync: true, calcFit: true }))
            }
            let got = []
            for (let f of calls) {
                let r = f()
                got.push(typeOf(r))
                await r
            }
            let same = (a, b) => a === b || (a === 'Integer' && b === 'Number')
            let want = d.ret[0].split('|')
            assert.ok(got.every((g) => want.some((w) => same(g, w))) && want.every((w) => got.some((g) => same(g, w))), `${fn}: @returns ${d.ret[0]}, 實際 ${got}`)
        }
    })

    it(`有效數字只有 1 個、標準差為 0: 失敗訊息如 JSDoc 之 @returns 所載`, async function() {
        let table = [
            ['arrAverageWithNormCI', [5], 'sigma is not a number'],
            ['arrAverageWithNormCI', ['x', 5, null], 'sigma is not a number'],
            ['arrAverageWithLogNormCI', [5], 'sigma is not a number'],
            ['arrAverageWithLogNormCI', [5, -1, 0], 'sigma is not a number'],
            ['arrNormInv', [5], 'std is not a number'],
            ['arrNormInv', [5, 5, 5], 'std <= 0'],
            ['arrLogNormInv', [5], 'std is not a number'],
            ['arrLogNormInv', [5, -1, 0], 'std is not a number'],
            ['arrLogNormInv', [5, 5, 5], 'std <= 0'],
        ]
        for (let [fn, v, msg] of table) {
            await assert.rejects(() => ws[fn](v, 0.5), (err) => err instanceof Error && err.message === msg, `${fn} ${JSON.stringify(v)}`)
            let ret = docOf(fn).lines.find((l) => l.startsWith('@returns '))
            assert.ok(ret.includes(`reject Error('${msg}')`), `${fn} 之 @returns 未載 ${msg}`)
        }
    })

    it(`@returns 所列之結果欄 = 實際之欄(arrNormInv、arrLogNormInv、arrGammaFit、arrGammaInv)`, async function() {
        for (let fn of ['arrNormInv', 'arrLogNormInv', 'arrGammaFit']) {
            let ret = docOf(fn).lines.find((l) => l.startsWith('@returns '))
            let r = await (PLAIN[fn] ?? CALLS[fn][0])()
            assert.deepEqual(Object.keys(r), /resolve物件\{ ([^}]*) \}/.exec(ret)[1].split(', '), fn)
        }
        assert.deepEqual(Object.keys(await ws.arrGammaInv(arr, 0.5)), ['inv', ...Object.keys(await ws.arrGammaFit(arr))])
    })

})
