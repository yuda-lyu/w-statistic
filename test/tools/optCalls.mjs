import * as ws from '../../src/WStatistic.mjs'


//說明: 全部匯出函數各一個可算之呼叫, 供「逐函數」之守門測試共用(unit-optRead、unit-docs)


let arr = [12, 36, 9, 13, 6, 17, 7, 12, 31, 57, 44, 32]
let pts = [[1, 2], [2, 3.5], [3, 3.9], [4, 6]]
let ser = { score: [1, 2, 3, 4, 5, 6], label: [0, 1, 0, 1, 0, 1], lo: 0, hi: 6 }
let rank = [0.1, 0.5, 0.9, 0.3, 0.7, 0.2]
let sur = [{ value: [0.1, 0.2, 0.3, 0.4], lo: 0, hi: 4 }]
let normal = { mu: 0, sigma: 1 }


//CALLS, 全部收 opt 之匯出函數: [呼叫, 嚴格鍵, 寬鬆鍵]; 無嚴格鍵者不拒不可讀之 opt
let CALLS = {
    arrGammaFit: [(o) => ws.arrGammaFit(arr, o), ['n'], ['shape0', 'scale0', 'min', 'max']],
    arrGammaHist: [(o) => ws.arrGammaHist(arr, o), ['n', 'nCurve'], ['dx', 'min', 'max', 'shape0', 'scale0']],
    arrGammaInv: [(o) => ws.arrGammaInv(arr, 0.5, o), ['n'], ['min', 'max']],
    arrLogNormHist: [(o) => ws.arrLogNormHist(arr, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    arrMovingAverage: [(o) => ws.arrMovingAverage(arr, o), ['mode', 'selectCountHalf', 'selectCount'], []],
    arrNormHist: [(o) => ws.arrNormHist(arr, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    aucIncrement: [(o) => ws.aucIncrement([{ ...ser, covariates: [rank] }], o), ['layers', 'minClass', 'strataBy', 'regress'], []],
    bin: [(o) => ws.bin(arr, 3, o), [], ['min', 'max']],
    blockSumTest: [(o) => ws.blockSumTest(arr, [1, 2], o), ['minBlock', 'minActive'], []],
    clusterPropCI: [(o) => ws.clusterPropCI([0.1, 0.2, 0.3], o), ['level', 'count', 'seed', 'rng'], []],
    familyMaxZ: [(o) => ws.familyMaxZ([{ v: 1, nul: [0, 1, 2], shifts: [1, 2, 3] }], o), ['level'], []],
    firstPassage: [(o) => ws.firstPassage(0.1, 1, 3, 2, o), ['decay'], []],
    fitGradeMeans: [(o) => ws.fitGradeMeans([{ grade: [0, 1], value: [0.5, 2], lo: 0, hi: 2 }], 2, o), ['minCount'], []],
    fitGradeProbs: [(o) => ws.fitGradeProbs([{ grade: [0, 1], label: [0, 1], lo: 0, hi: 2 }], 2, o), ['minCount'], []],
    gradeQuantile: [(o) => ws.gradeQuantile(rank, 3, o), ['reverse'], []],
    histGen: [(o) => ws.histGen(arr, () => 0, o), ['n', 'nCurve'], ['dx', 'min', 'max']],
    makeShifts: [(o) => ws.makeShifts(100, o), ['count', 'step', 'margin', 'minDistinct', 'seed', 'rng'], []],
    makeSurrogatePanel: [(o) => ws.makeSurrogatePanel({ rho: 0.2, phiC: 0.1, psi: [0.1] }, sur, o), ['seed', 'rng'], []],
    poolByGroup: [(o) => ws.poolByGroup(arr, arr, arr.map(() => 0), 1, o), ['c'], []],
    regLine: [(o) => ws.regLine(pts, o), ['useRegIntercept'], ['interpX', 'calcR2', 'useSync']],
    regMpLine: [(o) => ws.regMpLine([[1, 2], [2, 1], [3, 5]], [[3], [4], [9]], o), ['useRegIntercept'], ['interpX', 'useSync']],
    regPoly: [(o) => ws.regPoly(pts, 2, o), ['useRegIntercept'], ['interpX', 'calcR2', 'useSync']],
    regPower: [(o) => ws.regPower(pts, o), [], ['interpX', 'calcR2', 'useSync']],
    rocAuc: [(o) => ws.rocAuc(ser.score, ser.label, o), ['lo', 'hi', 'mask'], []],
    rollingCorr: [(o) => ws.rollingCorr(arr, arr, o), ['window'], []],
    rollingCorrMean: [(o) => ws.rollingCorrMean([arr], arr, o), ['window'], []],
    rollingRank: [(o) => ws.rollingRank(arr, o), ['window', 'ties', 'phase'], []],
    rollingResid: [(o) => ws.rollingResid(arr, arr.map((v, i) => i), o), ['window', 'calcFit'], []],
    sampleRandom: [(o) => ws.sampleRandom('normal', o), ['mu', 'sigma', 'num', 'low', 'up'], []],
    segmentKnots: [(o) => ws.segmentKnots(arr, 2, o), ['lambda'], []],
    shiftAuc: [(o) => ws.shiftAuc([ser], [1, 2], o), ['step'], []],
    shiftAucIncrement: [(o) => ws.shiftAucIncrement([{ ...ser, covariates: [rank] }], [1, 2], o), ['layers', 'strataBy', 'minClass', 'regress', 'step'], []],
    shiftCapacity: [(o) => ws.shiftCapacity(100, o), ['step', 'margin'], []],
    shiftMeanDiff: [(o) => ws.shiftMeanDiff([{ value: ser.score, select: ser.label, lo: 0, hi: 6 }], [1, 2], o), ['step'], []],
    shrinkMean: [(o) => ws.shrinkMean(arr, arr, o), ['c'], []],
    signFlipMaxZ: [(o) => ws.signFlipMaxZ([arr, rank.concat(rank).slice(0, arr.length)], 2, o), ['count', 'step', 'seed', 'rng'], []],
    trimRange: [(o) => ws.trimRange(0, 12, o), ['step', 'phase'], []],
}


//PLAIN, 不收 opt 之匯出函數之呼叫
let PLAIN = {
    arrAverage: () => ws.arrAverage(arr),
    arrAverageWithLogNormCI: () => ws.arrAverageWithLogNormCI(arr, 0.95),
    arrAverageWithNormCI: () => ws.arrAverageWithNormCI(arr, 0.95),
    arrCount: () => ws.arrCount(arr),
    arrGeometricAverage: () => ws.arrGeometricAverage(arr),
    arrGeometricStd: () => ws.arrGeometricStd(arr),
    arrLogNormInv: () => ws.arrLogNormInv(arr, 0.5),
    arrNormInv: () => ws.arrNormInv(arr, 0.5),
    arrQuantile7: () => ws.arrQuantile7(arr, 0.5),
    arrQuartile: () => ws.arrQuartile(arr, 0.5),
    arrStd: () => ws.arrStd(arr),
    evalGradeProbs: () => ws.evalGradeProbs({ nGrade: 2, base: 0.5, prob: [0.3, 0.6] }, [{ grade: [0, 1], label: [0, 1], lo: 0, hi: 2 }]),
    fitSurrogatePanel: () => ws.fitSurrogatePanel(sur),
    gradeCell: () => ws.gradeCell([[0, 1], [1, 0]], [2, 2]),
    gradeCount: () => ws.gradeCount([rank], [{ side: 'high', thr: 0.5 }]),
    oneTailP: () => ws.oneTailP({ pHigh: 0.2, pLow: 0.9 }, 1),
    regLinearSpline: () => ws.regLinearSpline(arr, [0, 5, 11]),
    segmentKnotsAvg: () => ws.segmentKnotsAvg(arr, 4, 2),
    studentTInv: () => ws.studentTInv(35, 0.95),
}


export { arr, pts, ser, rank, sur, normal, CALLS, PLAIN }
