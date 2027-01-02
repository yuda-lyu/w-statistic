import assert from 'assert/strict'
import fs from 'fs'
import path from 'path'
import { spawnSync } from 'child_process'
import * as ws from '../src/WStatistic.mjs'


//規則帳本 R32(總入口只匯出公開函數): src/WStatistic.mjs 由 toolg/gPackageIndex.mjs 產生, 底線開頭之檔為內部模組而不匯出


//NAMES, 公開之匯出名稱全集; 增減匯出時同步改本表
let NAMES = [
    'arrAverage', 'arrAverageWithLogNormCI', 'arrAverageWithNormCI', 'arrCount', 'arrGammaFit', 'arrGammaHist', 'arrGammaInv',
    'arrGeometricAverage', 'arrGeometricStd', 'arrLogNormHist', 'arrLogNormInv', 'arrMovingAverage', 'arrNormHist', 'arrNormInv',
    'arrQuantile7', 'arrQuartile', 'arrStd', 'aucIncrement', 'bin', 'blockSumTest', 'clusterPropCI', 'evalGradeProbs', 'familyMaxZ',
    'firstPassage', 'fitGradeMeans', 'fitGradeProbs', 'fitSurrogatePanel', 'gradeCell', 'gradeCount', 'gradeQuantile', 'histGen',
    'jStat', 'makeShifts', 'makeSurrogatePanel', 'oneTailP', 'poolByGroup', 'regLine', 'regLinearSpline', 'regMpLine', 'regPoly',
    'regPower', 'rocAuc', 'rollingCorr', 'rollingCorrMean', 'rollingRank', 'rollingResid', 'sampleRandom', 'segmentKnots',
    'segmentKnotsAvg', 'shiftAuc', 'shiftAucIncrement', 'shiftCapacity', 'shiftMeanDiff', 'shrinkMean', 'signFlipMaxZ',
    'simpleStatistics', 'studentTInv', 'trimRange',
]


describe(`unit-index 總入口(R32)`, function() {

    let fd = path.resolve('./test/_tmp/unit-index')

    after(function() {
        fs.rmSync(fd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
    })

    it(`匯出名稱恰為公開之全集, 沒有底線開頭者`, function() {
        let got = Object.keys(ws)
        assert.deepEqual(got.filter((k) => k.startsWith('_')), [])
        assert.deepEqual(got.sort(), [...NAMES].sort())
        for (let k of NAMES) {
            assert.ok(ws[k] !== undefined && ws[k] !== null, k)
        }
    })

    it(`src 第 1 層之檔, 除總入口與底線開頭者外皆有匯出`, function() {
        let files = fs.readdirSync('./src').filter((f) => f.endsWith('.mjs'))
        let inner = files.filter((f) => f.startsWith('_'))
        assert.ok(inner.length >= 2, `前提: 有底線開頭之檔 ${inner.length}`)
        assert.deepEqual(files.filter((f) => f !== 'WStatistic.mjs' && !inner.includes(f)).map((f) => f.replace('.mjs', '')).sort(), [...NAMES].sort())
    })

    it(`產生腳本之輸出與 src/WStatistic.mjs 逐字相同(於暫存夾以同名之空檔執行)`, function() {
        fs.rmSync(fd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 })
        fs.mkdirSync(path.join(fd, 'src', 'core'), { recursive: true })
        for (let f of fs.readdirSync('./src').filter((n) => n.endsWith('.mjs'))) {
            fs.writeFileSync(path.join(fd, 'src', f), '')
        }
        fs.writeFileSync(path.join(fd, 'src', 'core', 'inner.mjs'), '')
        let r = spawnSync(process.execPath, [path.resolve('./toolg/gPackageIndex.mjs')], { cwd: fd, windowsHide: true, timeout: 60000, encoding: 'utf8' })
        assert.equal(r.status, 0, r.stderr)
        let lines = (fp) => fs.readFileSync(fp, 'utf8').replace(/\r\n/g, '\n')
        assert.equal(lines(path.join(fd, 'src', 'WStatistic.mjs')), lines('./src/WStatistic.mjs'))
    })

})
