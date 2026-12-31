import get from 'lodash-es/get.js'
import map from 'lodash-es/map.js'
import min from 'lodash-es/min.js'
import max from 'lodash-es/max.js'
import sum from 'lodash-es/sum.js'
import size from 'lodash-es/size.js'
import last from 'lodash-es/last.js'
import floor from 'lodash-es/floor.js'
import round from 'lodash-es/round.js'
import ceil from 'lodash-es/ceil.js'
import ispint from 'wsemi/src/ispint.mjs'
import isfun from 'wsemi/src/isfun.mjs'
import isErr from 'wsemi/src/isErr.mjs'
import cint from 'wsemi/src/cint.mjs'
import cvErr from 'wsemi/src/cvErr.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import arrFilterByENum from 'wsemi/src/arrFilterByENum.mjs'
import rang from 'wsemi/src/rang.mjs'
import { binBy, binByEdges } from './bin.mjs'


//MAX_BINS, 給dx時自行組邊界之組數上限(同rang之個數上限); 超出者沿用既有之路徑(binBy → rang改以預設個數分組)
let MAX_BINS = 4294967295


//snapInt, 商q與整數之相對差在數個ulp內者視為該整數: 資料恰為dx之倍數而除法之捨入偏離, 如0.3 ÷ 0.1 = 2.9999999999999996
//(容差相對於|q|: |q|遠小於1之值不得吸成0〔dx遠大於資料時〕; 上限1e-6使|q|極大時不吸附真實之小數位置)
let snapInt = (q) => {
    let k = Math.round(q)
    return Math.abs(q - k) <= Math.min(8 * Number.EPSILON * Math.abs(q), 1e-6) ? k : q
}


//binByWidth, 組寬dx(> 0)之分組(規則帳本R20): 組邊界為dx之整數倍(各以乘法求得, 不累加), 組數 = ⌈最大值 ÷ dx⌉ − ⌊最小值 ÷ dx⌋(兩者相等時1組),
//首、末邊界不窄於資料之最小、最大(乘積之捨入不得使端點之資料落在組外)
let binByWidth = (rs, dx) => {
    let dataMin = min(rs)
    let dataMax = max(rs)
    let kLo = Math.floor(snapInt(dataMin / dx))
    let kHi = Math.ceil(snapInt(dataMax / dx))
    let n = Math.max(1, kHi - kLo)
    if (n <= MAX_BINS) {
        let edges = Array.from({ length: n + 1 }, (_, i) => (kLo + i) * dx)
        edges[0] = Math.min(edges[0], dataMin)
        edges[n] = Math.max(edges[n], dataMax)
        if (!Number.isFinite(edges[0]) || !Number.isFinite(edges[n])) { //dx之整數倍超出有限數值, 首末邊界溢位即無從分組
            throw new Error('invalid opt.dx: must be small enough to keep the bin edges finite')
        }
        return binByEdges(rs, edges)
    }
    //組數超出上限(含商溢位為Infinity): 沿用既有之行為, 推得之組數非使用端輸入, 非正整數時用30組, 經binBy不檢查
    let rmin = floor(dataMin / dx) * dx
    let rmax = ceil(dataMax / dx) * dx
    let m = round(rmax - rmin) / dx
    m = ispint(m) ? cint(m) : 30
    return binBy(rs, m, { min: rmin, max: rmax })
}


//toErr, 使用端回呼所拋之值: 真正之Error(instanceof, 或以內部槽判定之其他執行環境之Error)原樣回傳, 其餘(含恰有message與name之物件或類別實例, 及無從判定者如已撤銷之Proxy)以其文字成為Error(cvErr永不拋錯, 其文字已遮罩憑證)
let toErr = (v) => {
    let b = false
    try {
        b = v instanceof Error || isErr(v, { useStrict: true })
    }
    catch (err) {}
    return b ? v : new Error(cvErr(v).err)
}


/**
 * 數據陣列進行直方圖分組，並基於外部提供函數產生擬合數據
 *
 * 範圍內之每個有效數字恰入一組：首組含左端，其後各組為(min, max]，恰在內部組界之值(含計算捨入之微小差異)一律歸左組
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/arrGammaInv.test.js Github}
 * @memberOf w-statistic
 * @param {Array} arr 輸入陣列，只提取有效數字(或為字串的數字)進行計算，±Infinity(含'Infinity'、'1e400'等字串)與非數值同樣不計入
 * @param {Function} fun 輸入產生擬合函數，收到{ arr, min, max, barWidth, bins, counts, pdfs, curveX }，回傳曲線之值(可為Promise)；其拋出或拒絕之值為Error者(含子類別、DOMException與其他執行環境之Error)原樣reject，非Error者(含恰有message與name之物件或類別實例)reject以該值之文字(遮罩憑證)為訊息之Error
 * @param {Object} [opt={}] 輸入設定物件，預設{}；給了而非一般物件時reject
 * @param {Number} [opt.dx=null] 輸入直方圖分組(x軸)寬度正數，給定時組邊界為dx之整數倍(商與整數差數個ulp內視為整數)、組寬dx、組數 = ⌈資料最大值 ÷ dx⌉ − ⌊資料最小值 ÷ dx⌋(資料全同且為dx之倍數時1組)，各有效值恰入一組((min, max]，首組含左端)，此時opt.min、opt.max與opt.n不使用；非有限值(含±Infinity)、非數值與非正數視為未給；組邊界超出有限數值者reject Error('invalid opt.dx: must be small enough to keep the bin edges finite')，預設null
 * @param {Integer} [opt.n=30] 輸入直方圖分組(x軸)數量1至4294967295之整數(可為數字字串；給dx時不使用)，undefined、null為未給而用預設30，其餘給了而無效時reject Error('invalid opt.n: must be a positive integer')，預設30
 * @param {Integer} [opt.nCurve=100] 輸入擬合曲線之切分數量1至4294967295之整數(可為數字字串)，曲線點數為opt.nCurve + 1(含兩端)，同opt.n之處置(invalid opt.nCurve)，預設100
 * @param {Number} [opt.min=null] 輸入直方圖分組(x軸)最小值數字，若不給則使用數據最小值，非有限值(含±Infinity)視為未給，預設null
 * @param {Number} [opt.max=null] 輸入直方圖分組(x軸)最大值數字，若不給則使用數據最大值，非有限值(含±Infinity)視為未給，預設null
 * @returns {Promise} 回傳Promise，若成功則resolve數據分組與統計數據物件，若失敗則reject Error；無有效數字時resolve null(不reject)；密度無從計算者(資料全同而未給opt.dx等使組寬為0，或opt.min至opt.max內無資料)pdfs與ratioForCountToPdf皆為0，此時資料全同者給opt.dx即可得密度
 * @example
 *
 * async function test() {
 *
 *     let arr
 *     let opt
 *     let r
 *
 *     arr = [13.8, 19.5, 16.7, 14.3, 17.5, 14.5, 12.6, 15.6, 8.9, 13.3, 17.1, 15, 16.3, 18.3, 18.7, 16.7, 20.9, 12.3, 22.3, 14.6, 20.1, 16.7, 16.8, 24.2, 21.2, 20.7, 18.6, 18.3, 15.9, 17.2, 18.8, 16.3, 20.5, 14.7, 17.5, 24.1, 14.6, 21.1, 17, 19.6, 21.2, 16, 16.5, 9.3, 16.2, 14.9, 16.3, 13.9, 18.4, 19.2, 24.6, 20.2, 12.8, 12.9, 14.1, 18.5, 13.4, 17.1, 9.9, 21.9, 19.6, 18.3, 19.7, 16.6, 21.7, 11.8, 15.9, 11.4, 14.3, 17.4, 16.4, 20.7, 18.6, 22, 17.9, 16.3, 15.4, 17.2, 17.3, 18.3, 16.8, 20.9, 15, 15.1, 18.6, 17.5, 14.7, 17.4, 13.8, 18.3, 17.2, 13.4, 12.5, 22.8, 18.6, 16.3, 16.1, 15.7, 20.8, 16.4]
 *     opt = {
 *         n: 10,
 *         min: 12,
 *         max: 23,
 *     }
 *     r = await histGen(arr, (params) => {
 *         // console.log('params', params)
 *         let avg = arrAverage(params.arr)
 *         let std = arrStd(params.arr)
 *         let ry = (std * Math.sqrt(2 * Math.PI))
 *         let curveY = params.curveX.map((x) => {
 *             let y = 0
 *             if (ry !== 0) {
 *                 y = 1 / ry * Math.exp(-((x - avg) ** 2) / (2 * std ** 2))
 *             }
 *             return y
 *         })
 *         return curveY
 *     }, opt)
 *     // let c = ''
 *     // r.curveX.forEach((v, k) => {
 *     //     let x = r.curveX[k]
 *     //     let y = r.curveY[k]
 *     //     c += `${x}, ${y}\n`
 *     // })
 *     // console.log(c)
 *     console.log(r)
 *     // => {
 *     //   arr: [
 *     //     13.8, 19.5, 16.7, 14.3, 17.5, 14.5, 12.6, 15.6,  8.9, 13.3,
 *     //     17.1,   15, 16.3, 18.3, 18.7, 16.7, 20.9, 12.3, 22.3, 14.6,
 *     //     20.1, 16.7, 16.8, 24.2, 21.2, 20.7, 18.6, 18.3, 15.9, 17.2,
 *     //     18.8, 16.3, 20.5, 14.7, 17.5, 24.1, 14.6, 21.1,   17, 19.6,
 *     //     21.2,   16, 16.5,  9.3, 16.2, 14.9, 16.3, 13.9, 18.4, 19.2,
 *     //     24.6, 20.2, 12.8, 12.9, 14.1, 18.5, 13.4, 17.1,  9.9, 21.9,
 *     //     19.6, 18.3, 19.7, 16.6, 21.7, 11.8, 15.9, 11.4, 14.3, 17.4,
 *     //     16.4, 20.7, 18.6,   22, 17.9, 16.3, 15.4, 17.2, 17.3, 18.3,
 *     //     16.8, 20.9,   15, 15.1, 18.6, 17.5, 14.7, 17.4, 13.8, 18.3,
 *     //     17.2, 13.4, 12.5, 22.8, 18.6, 16.3, 16.1, 15.7, 20.8, 16.4
 *     //   ],
 *     //   min: 12,
 *     //   max: 23,
 *     //   barWidth: 1.1,
 *     //   bins: [
 *     //     { min: 12, max: 13.1, avg: 12.55, arr: [Array], counts: 5 },
 *     //     {
 *     //       min: 13.1,
 *     //       max: 14.2,
 *     //       avg: 13.649999999999999,
 *     //       arr: [Array],
 *     //       counts: 7
 *     //     },
 *     //     { min: 14.2, max: 15.3, avg: 14.75, arr: [Array], counts: 11 },
 *     //     { min: 15.3, max: 16.4, avg: 15.85, arr: [Array], counts: 15 },
 *     //     { min: 16.4, max: 17.5, avg: 16.95, arr: [Array], counts: 19 },
 *     //     { min: 17.5, max: 18.6, avg: 18.05, arr: [Array], counts: 12 },
 *     //     { min: 18.6, max: 19.7, avg: 19.15, arr: [Array], counts: 7 },
 *     //     { min: 19.7, max: 20.8, avg: 20.25, arr: [Array], counts: 6 },
 *     //     { min: 20.8, max: 21.9, avg: 21.35, arr: [Array], counts: 7 },
 *     //     { min: 21.9, max: 23, avg: 22.45, arr: [Array], counts: 3 }
 *     //   ],
 *     //   counts: [
 *     //      5, 7, 11, 15, 19,
 *     //     12, 7,  6,  7,  3
 *     //   ],
 *     //   pdfs: [
 *     //     0.04940711462450593,
 *     //     0.0691699604743083,
 *     //     0.10869565217391304,
 *     //     0.1482213438735178,
 *     //     0.18774703557312253,
 *     //     0.11857707509881422,
 *     //     0.0691699604743083,
 *     //     0.05928853754940711,
 *     //     0.0691699604743083,
 *     //     0.029644268774703556
 *     //   ],
 *     //   ratioForCountToPdf: 0.009881422924901186,
 *     //   curveX: [
 *     //        12, 12.11, 12.22, 12.33, 12.44, 12.55, 12.66, 12.77,
 *     //     12.88, 12.99,  13.1, 13.21, 13.32, 13.43, 13.54, 13.65,
 *     //     13.76, 13.87, 13.98, 14.09,  14.2, 14.31, 14.42, 14.53,
 *     //     14.64, 14.75, 14.86, 14.97, 15.08, 15.19,  15.3, 15.41,
 *     //     15.52, 15.63, 15.74, 15.85, 15.96, 16.07, 16.18, 16.29,
 *     //      16.4, 16.51, 16.62, 16.73, 16.84, 16.95, 17.06, 17.17,
 *     //     17.28, 17.39,  17.5, 17.61, 17.72, 17.83, 17.94, 18.05,
 *     //     18.16, 18.27, 18.38, 18.49,  18.6, 18.71, 18.82, 18.93,
 *     //     19.04, 19.15, 19.26, 19.37, 19.48, 19.59,  19.7, 19.81,
 *     //     19.92, 20.03, 20.14, 20.25, 20.36, 20.47, 20.58, 20.69,
 *     //      20.8, 20.91, 21.02, 21.13, 21.24, 21.35, 21.46, 21.57,
 *     //     21.68, 21.79,  21.9, 22.01, 22.12, 22.23, 22.34, 22.45,
 *     //     22.56, 22.67, 22.78, 22.89,
 *     //     ... 1 more item
 *     //   ],
 *     //   curveY: [
 *     //      0.03539347632001737,    0.037383482855803,  0.03943782205345791,
 *     //      0.04155494476232442,  0.04373298478206552,  0.04596975107654179,
 *     //      0.04826272158141879,  0.05060903873486482, 0.053005506852505206,
 *     //     0.055448591457992955,  0.05793442066916151,   0.0604587887267911,
 *     //      0.06301716173861911,   0.0656046856954441,  0.06821619679912572,
 *     //      0.07084623412410308,  0.07348905461489275,  0.07613865040205575,
 *     //      0.07878876839852811,  0.08143293211719642,  0.08406446562938268,
 *     //      0.08667651956270615,  0.08926209901585401,  0.09181409324734996,
 *     //      0.09432530697570583,  0.09678849310961464,  0.09919638670933054,
 *     //      0.10154173996430742,  0.10381735795775297,  0.10601613497620027,
 *     //      0.10813109111168681,  0.11015540889583114,  0.11208246969914772,
 *     //      0.11390588962545704,  0.11561955463032422,  0.11721765459414868,
 *     //        0.118694716084862,  0.12004563355216925,  0.12126569870485297,
 *     //      0.12235062783478289,  0.12329658686584222,  0.12410021392285935,
 *     //      0.12475863923466614,   0.1252695022064042,  0.12563096551895458,
 *     //      0.12584172613764155,   0.1259010231379035,  0.12580864228215802,
 *     //      0.12556491730933664,  0.12517072792622594,  0.12462749451753417,
 *     //      0.12393716961919908,  0.12310222622656906,  0.12212564303543257,
 *     //      0.12101088673915837,  0.11976189152917399,  0.11838303596839983,
 *     //      0.11687911742784539,  0.11525532429515069,  0.11351720618024261,
 *     //      0.11167064235732042,  0.10972180869396193,  0.10767714332716122,
 *     //      0.10554331135251312,   0.1033271687965148,  0.10103572614307174,
 *     //      0.09867611168380588,  0.09625553495773481,  0.09378125053941595,
 *     //      0.09126052242585651,  0.08870058926151528,  0.08610863062774687,
 *     //      0.08349173460824325,  0.08085686682562174,  0.07821084112650992,
 *     //      0.07556029207351928,  0.07291164938261199,  0.07027111442379601,
 *     //       0.0676446388820688,  0.06503790565431078,  0.06245631203663772,
 *     //     0.059904955235779746, 0.057388620217581614,  0.05491176988590651,
 *     //      0.05247853756626517, 0.050092721750546944,  0.04775778304244819,
 *     //     0.045476843227704004,  0.04325268637914237,  0.04108776189397512,
 *     //      0.03898418934969037,  0.03694376505545348,  0.03496797016808558,
 *     //      0.03305798023546862, 0.031214676025613747, 0.029438655496582863,
 *     //      0.02773024676092867, 0.026089521898245125,  0.02451631147072102,
 *     //     0.023010219599171725,
 *     //     ... 1 more item
 *     //   ]
 *     // }
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function histGen(arr, fun, opt = {}) {

    //check fun
    if (!isfun(fun)) {
        throw new Error(`invalid fun`)
    }

    //n、nCurve, 決定分組與曲線之點數(嚴格鍵): 給了而無效即reject, 先於資料之檢查
    let rd = getOptReader('w-statistic histGen', opt)
    let nBins = rd.strictInt('n', 30, { use: 'count', min: 1 }, 'a positive integer')
    let nCurve = rd.strictInt('nCurve', 100, { use: 'count', min: 1 }, 'a positive integer')

    //arrFilterByENum, 只取有限數值, ±Infinity與非數值同樣排除
    let rs = arrFilterByENum(arr)

    //check rs
    if (size(rs) === 0) {
        return null
    }

    //dx, 寬鬆鍵: 不可讀、讀取拋錯視為未給(V4); 非有限數值(含±Infinity)、非數值與非正數(組寬須為正)視為未給
    let dx = rd.num('dx', null, { gt: 0 }, 'a positive number')
    // console.log('dx', dx)
    let useDx = dx !== null

    //bs
    let bs
    if (useDx) {

        //bs, 組邊界為dx之整數倍
        bs = binByWidth(rs, dx)

    }
    else {
        //若不提供dx, 則需讀取n, min, max, 並由直方圖數據取得當前dx

        //rmin, 寬鬆鍵: 非有效數字視為未給
        let rmin = rd.num('min', null, {}, 'a number')
        // console.log('rmin', rmin)

        //rmax
        let rmax = rd.num('max', null, {}, 'a number')
        // console.log('rmax', rmax)

        //bs, n為嚴格讀得之opt.n
        bs = binBy(rs, nBins, { min: rmin, max: rmax })

        //dx, 以全範圍除以組數求得(首組之右界可為資料值, 見binByEdges)
        dx = (get(last(bs), 'max') - get(bs, '0.min')) / size(bs)
        // console.log('dx', dx)

    }
    // console.log('bs', bs)

    //add counts
    bs = map(bs, (v) => {
        v.counts = size(v.arr)
        return v
    })
    // console.log('bs', bs)

    //barMin, barMax
    let rsTemp = [...map(bs, 'min'), ...map(bs, 'max')]
    let barMin = min(rsTemp)
    let barMax = max(rsTemp)
    // console.log('barMin', barMin, 'barMax', barMax)

    //counts
    let counts = map(bs, 'counts')
    // console.log('counts', counts)

    //r
    let r = sum(counts) * dx
    // console.log('r', r, 'dx', dx)

    //hasPdf, 組寬為0(資料全同而未給dx等)或範圍內無資料時密度無從計算, 密度與換算比例取0(除以0會得Infinity、NaN)
    let hasPdf = r > 0

    //pdfs
    let pdfs = map(counts, (v) => {
        return hasPdf ? v / r : 0
    })

    //curveX
    let curveX = rang(barMin, barMax, nCurve)
    // console.log('curveX', curveX)

    //curveY, 使用端之fun拋出或拒絕之值非Error者轉為Error(規則帳本R1); 一律await, 不先判定是否為Promise(判不出者其拒絕即漏出本函數)
    let curveY
    try {
        curveY = await fun({
            arr: rs,
            min: barMin,
            max: barMax,
            barWidth: dx,
            bins: bs,
            counts,
            pdfs,
            curveX,
        })
    }
    catch (err) {
        throw toErr(err)
    }
    // console.log('curveY', curveY)

    return {
        arr: rs,
        min: barMin,
        max: barMax,
        barWidth: dx,
        bins: bs,
        counts,
        pdfs,
        ratioForCountToPdf: hasPdf ? 1 / r : 0,
        curveX,
        curveY,
    }
}


export default histGen
