import assert from 'assert'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import regLine from '../src/regLine.mjs'
import regPoly from '../src/regPoly.mjs'
import regPower from '../src/regPower.mjs'
import regMpLine from '../src/regMpLine.mjs'
import codeOnly from './tools/codeOnly.mjs'
import errText from './tools/errText.mjs'


//規則帳本 R21: 套件之函數於任何路徑(含失敗路徑)不輸出 console(診斷輸出與遮罩規格 D2: 預設不輸出資料值); 失敗只經 reject / throw
describe(`unit-noConsole 失敗路徑不輸出 console(R21)`, function() {

    //capture, 執行期間蒐集 console 之呼叫(不外印), 結束還原
    let capture = async (fn) => {
        let names = ['log', 'info', 'warn', 'error', 'debug', 'trace']
        let orig = {}
        let calls = []
        for (let k of names) {
            orig[k] = console[k]
            console[k] = (...a) => {
                calls.push([k, a])
            }
        }
        try {
            await fn()
        }
        finally {
            for (let k of names) {
                console[k] = orig[k]
            }
        }
        return calls
    }

    it(`迴歸之非同步失敗路徑(空陣列、無有效資料、無效選項): reject 為 Error、訊息不變且不輸出 console`, async function() {
        let pts = [[1, 2], [2, 4], [3, 6]]
        let cases = [
            ['regLine 空陣列', () => regLine([]), 'arr is not an effective array'],
            ['regLine 無有效資料', () => regLine([['a', 'b']]), 'no effective data'],
            ['regLine 無效選項', () => regLine(pts, { useRegIntercept: 'x' }), 'invalid opt.useRegIntercept: must be a boolean'],
            ['regPoly 空陣列', () => regPoly([], 2), 'arr is not an effective array'],
            ['regPoly 無有效資料', () => regPoly([['a', 'b']], 2), 'no effective data'],
            ['regPower 空陣列', () => regPower([]), 'arr is not an effective array'],
            ['regPower 無有效資料', () => regPower([['a', 'b']]), 'no effective data'],
            ['regMpLine 空陣列', () => regMpLine([], []), null],
            ['regMpLine 非數值元素', () => regMpLine([['abc']], [[1]]), null],
        ]
        for (let [name, f, msg] of cases) {
            let got = { rejected: false, value: null }
            let calls = await capture(async () => {
                try {
                    await f()
                }
                catch (err) {
                    got.rejected = true
                    got.value = err
                }
            })
            assert.ok(got.rejected, `${name}: 應 reject`)
            if (msg !== null) {
                assert.strictEqual(errText(got.value), msg, `${name}: reject 之訊息`)
            }
            assert.deepStrictEqual(calls.map((c) => c[0]), [], `${name}: 不得輸出 console`)
        }
    })

    let dirSrc = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src')
    let files = fs.readdirSync(dirSrc).filter((f) => f.endsWith('.mjs'))
        .concat(fs.readdirSync(path.join(dirSrc, 'core')).filter((f) => f.endsWith('.mjs')).map((f) => `core/${f}`))
        .sort()
    let hits = (text) => (codeOnly(text).match(/\bconsole\b/g) || []).length

    it(`掃描器自測: 抓得到點號、中括號、解構、別名、字串中含 // 之行; 不計註解與字串內容`, function() {
        assert.strictEqual(hits(`console.log(1)`), 1)
        assert.strictEqual(hits(`console['log'](1)`), 1)
        assert.strictEqual(hits(`let { log } = console`), 1)
        assert.strictEqual(hits(`let c = console\nc.log(1)`), 1)
        assert.strictEqual(hits(`let u = 'http://x'; console.log(u)`), 1)
        assert.strictEqual(hits(`let u = "\\"//"; console.warn(u)`), 1)
        assert.strictEqual(hits(`// console.log(1)\n/* console.log(2) */\n/**\n * console.log(3)\n */\nlet s = 'console'\nlet t = \`console\``), 0)
    })

    it(`src(含 core)之程式碼不得出現 console`, function() {
        assert.ok(files.length >= 40, `前提: 掃描檔數[${files.length}]`)
        let bad = []
        for (let f of files) {
            let n = hits(fs.readFileSync(path.join(dirSrc, f), 'utf8'))
            if (n > 0) {
                bad.push(`${f}: ${n}`)
            }
        }
        assert.deepStrictEqual(bad, [])
    })

})
