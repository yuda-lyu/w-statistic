import map from 'lodash-es/map.js'
import times from 'lodash-es/times.js'
import isenum from 'wsemi/src/isenum.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import jt from './jStat.mjs'


//分布參數之種類: desc為失敗訊息之種類描述, spec為isenum之範圍
let kNum = { desc: 'a number', spec: {} }
let kPos = { desc: 'a positive number', spec: { gt: 0 } }
let kNonneg = { desc: 'a non-negative number', spec: { min: 0 } }


//chkAB, 兩鍵之大小關係: a須小於b
let chkAB = (p) => {
    if (!(p.a < p.b)) {
        throw new Error('invalid opt.b: must be greater than opt.a')
    }
}


//chkTriangular, 三角分布之關係: a<b且c(眾數)落在[a,b]
let chkTriangular = (p) => {
    chkAB(p)
    if (!(p.a <= p.c && p.c <= p.b)) {
        throw new Error('invalid opt.c: must be a number from opt.a to opt.b')
    }
}


//DISTS, 可抽樣之分布: keys為分布參數(讀取順序即jStat之sample引數順序), rel為跨鍵關係之檢查
let DISTS = new Map([
    ['beta', { keys: [['alpha', kPos], ['beta', kPos]] }],
    ['centralF', { keys: [['df1', kPos], ['df2', kPos]] }],
    ['cauchy', { keys: [['local', kNum], ['scale', kPos]] }],
    ['chisquare', { keys: [['dof', kPos]] }],
    ['exponential', { keys: [['rate', kPos]] }],
    ['gamma', { keys: [['shape', kPos], ['scale', kPos]] }],
    ['invgamma', { keys: [['shape', kPos], ['scale', kPos]] }],
    ['kumaraswamy', { keys: [['alpha', kPos], ['beta', kPos]] }],
    ['lognormal', { keys: [['mu', kNum], ['sigma', kNonneg]] }],
    ['normal', { keys: [['mu', kNum], ['sigma', kNonneg]] }],
    ['studentt', { keys: [['dof', kPos]] }],
    ['weibull', { keys: [['scale', kPos], ['shape', kPos]] }],
    ['uniform', { keys: [['a', kNum], ['b', kNum]], rel: chkAB }],
    ['poisson', { keys: [['l', kPos]] }],
    ['triangular', { keys: [['a', kNum], ['b', kNum], ['c', kNum]], rel: chkTriangular }],
    ['arcsine', { keys: [['a', kNum], ['b', kNum]], rel: chkAB }],
])


//NOSAMPLE, 有名稱而無抽樣方法之分布
let NOSAMPLE = ['pareto', 'tukey', 'binomial', 'negbin', 'hypgeom']


//MAX_TRIES, 給了low或up時, 每個樣本至多抽取次數
let MAX_TRIES = 1000000


/**
 * 依照指定統計分布隨機產生值或陣列
 *
 * 各分布之參數皆必給, 須為有效數字(有限數或十進位數字字串)且在定義域內; 未給、非有效數字或超出定義域者reject Error('invalid opt.<鍵>: must be <種類>')，訊息不含傳入值, 種類為'a number'、'a positive number'或'a non-negative number'。
 * 參數化沿用jStat, 各分布之鍵與定義域:
 * - beta: alpha>0、beta>0
 * - centralF: df1>0、df2>0
 * - cauchy: local任意數、scale>0
 * - chisquare: dof>0
 * - exponential: rate>0(率, 平均為1/rate)
 * - gamma: shape>0、scale>0(尺度, 平均為shape*scale)
 * - invgamma: shape>0、scale>0(gamma之倒數)
 * - kumaraswamy: alpha>0、beta>0
 * - lognormal: mu任意數、sigma>=0(對數尺度之平均與標準差, sigma為0時回定值)
 * - normal: mu任意數、sigma>=0(平均與標準差, sigma為0時回定值)
 * - studentt: dof>0
 * - weibull: scale>0、shape>0
 * - uniform: a<b, 不符者'invalid opt.b: must be greater than opt.a'
 * - poisson: l>0(平均)
 * - triangular: a<b且a<=c<=b(c為眾數), c不符者'invalid opt.c: must be a number from opt.a to opt.b'
 * - arcsine: a<b, 同uniform
 *
 * 抽樣用jStat之抽樣方法; kumaraswamy無抽樣方法, 以jStat之均勻亂數代入其反函數。
 * 任一次抽得NaN或±Infinity即reject Error('invalid sample: must be a finite number')而不重抽(重抽會使分布偏掉), 如beta之alpha、beta皆為0.001時約四分之一為NaN。
 * 已知限制: jStat之亂數源可由jStat.setRandom替換, 但poisson於l>=10時直接用Math.random, 不受其控制。
 * pareto、tukey、binomial、negbin、hypgeom無抽樣方法, reject Error('invalid <name>.sample')。
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/sampleRandom.test.js Github}
 * @memberOf w-statistic
 * @param {String} name 輸入統計分布名稱；非支援之名稱reject Error('invalid name: must be a supported distribution name')(訊息不含傳入值)
 * @param {Object} [opt={}] 輸入設定物件，預設{}；不可讀(如已撤銷之Proxy)或非一般物件之opt失敗'invalid opt: must be a readable object'；只讀自有屬性，各鍵讀取拋錯時reject該鍵之訊息；分布參數鍵見上列
 * @param {Integer} [opt.num=1] 輸入產生亂數數量正整數(安全整數，可為數字字串)，undefined、null為未給而用1，給了而無效時reject Error('invalid opt.num: must be a positive integer')，預設1
 * @param {Number|String} [opt.low=null] 輸入亂數之最小限制值，須為有效數字，或-Infinity代表下側無界；其餘reject Error('invalid opt.low: must be a number')，預設null
 * @param {Number|String} [opt.up=null] 輸入亂數之最大限制值，須為有效數字，或Infinity代表上側無界；其餘reject Error('invalid opt.up: must be a number')，預設null
 * @returns {Promise} 回傳Promise，opt.num為1時resolve亂數值，大於1時resolve亂數值陣列；low、up皆給而low>=up時reject Error('invalid opt.up: must be greater than opt.low')；任一樣本連抽1,000,000次皆落在範圍外時reject Error('invalid opt.low, opt.up: no sample found within the range')
 * @example
 *
 * async function test() {
 *
 *     let r
 *
 *     r = await sampleRandom('normal', { mu: 100, sigma: 50 })
 *     console.log(r)
 *     // => maybe: 94.99873795683716 136.81783120735003 49.94186751166804,...
 *
 *     r = await sampleRandom('normal', { mu: 100, sigma: 50, low: 90 })
 *     console.log(r)
 *     // => maybe: 143.11557161592685 95.05143199643211 103.90352980637562,...
 *
 *     r = await sampleRandom('normal', { mu: 100, sigma: 50, low: 90, up: 110 })
 *     console.log(r)
 *     // => maybe: 99.45744560964987 95.98664948248341 95.69403830457458,...
 *
 *     r = await sampleRandom('normal', { mu: 0, sigma: 1, num: 5 })
 *     console.log(r)
 *     // => maybe: [
 *     //   0.28480054449658343,
 *     //   -1.6656082612520913,
 *     //   -1.4973558587107332,
 *     //   0.9279728382322514,
 *     //   0.4704840133724234
 *     // ]
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function sampleRandom(name, opt = {}) {

    //rd, opt之讀取(V4: 只讀自有屬性); 本函數之鍵皆為嚴格鍵, 不可讀或非一般物件之opt於入口即拒'invalid opt: must be a readable object'
    let rd = getOptReader('w-statistic sampleRandom', opt)
    if (rd.opt === 'invalid' || rd.opt === 'unreadable') {
        rd.strictInt('num', 1, { min: 1 }, 'a positive integer') //rd.strictInt遇此即拋
    }

    //dist
    let dist = DISTS.get(name)
    if (dist === undefined) {
        if (NOSAMPLE.includes(name)) {
            return Promise.reject(new Error(`invalid ${name}.sample`))
        }
        return Promise.reject(new Error('invalid name: must be a supported distribution name'))
    }

    //ps, 分布參數(嚴格鍵): 未給、無效皆拋錯; 檢測之值即使用之值
    let ps = {}
    for (let [key, kind] of dist.keys) {
        let v = rd.strictNum(key, undefined, kind.spec, kind.desc)
        if (v === undefined) {
            throw new Error(`invalid opt.${key}: must be ${kind.desc}`)
        }
        ps[key] = v
    }
    if (dist.rel !== undefined) {
        dist.rel(ps)
    }
    let args = dist.keys.map(([key]) => ps[key])
    let fun = () => {
        return jt[name].sample(...args)
    }

    //num
    let num = rd.strictInt('num', 1, { min: 1 }, 'a positive integer')

    //low, up, 抽樣範圍(嚴格鍵): 有效數字, 或low給-Infinity、up給Infinity代表該側無界
    let low = rd.strict('low', null, (v) => v === -Infinity || isenum(v), 'a number')
    if (low !== null) {
        low = Number(low)
    }
    let up = rd.strict('up', null, (v) => v === Infinity || isenum(v), 'a number')
    if (up !== null) {
        up = Number(up)
    }

    //check low>=up
    if (low !== null && up !== null) {
        if (low >= up) {
            throw new Error('invalid opt.up: must be greater than opt.low')
        }
    }

    //getNum, 抽一個落在範圍內之樣本(超出任一界即整個重抽), 至多MAX_TRIES次
    let getNum = () => {
        for (let i = 0; i < MAX_TRIES; i++) {
            let r = fun()
            if (!Number.isFinite(r)) {
                throw new Error('invalid sample: must be a finite number') //不重抽: 重抽會使分布偏掉; NaN亦會通過low、up之比較
            }
            if ((low !== null && r < low) || (up !== null && r > up)) {
                continue
            }
            return r
        }
        throw new Error('invalid opt.low, opt.up: no sample found within the range')
    }

    //rs
    let rs = map(times(num), () => {
        return getNum()
    })
    if (num === 1) {
        rs = rs[0]
    }

    return rs
}


export default sampleRandom
