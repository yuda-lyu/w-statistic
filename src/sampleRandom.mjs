import map from 'lodash-es/map.js'
import times from 'lodash-es/times.js'
import isNumber from 'lodash-es/isNumber.js'
import isnum from 'wsemi/src/isnum.mjs'
import cdbl from 'wsemi/src/cdbl.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'
import jt from './jStat.mjs'


/**
 * 依照指定統計分布隨機產生值或陣列
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/sampleRandom.test.js Github}
 * @memberOf w-statistic
 * @param {String} name 輸入統計分布名稱；非支援之名稱reject'invalid name: must be a supported distribution name'(訊息不含傳入值)
 * @param {Object} [opt={}] 輸入設定物件，預設{}；不可讀(如已撤銷之Proxy)或非一般物件之opt失敗'invalid opt: must be a readable object'；只讀自有屬性，分布參數讀取拋錯視為未給
 * @param {Integer} [opt.num=1] 輸入產生亂數數量正整數(安全整數，可為數字字串)，undefined、null為未給而用1，給了而無效時reject Error('invalid opt.num: must be a positive integer')，預設1
 * @param {Number} [opt.low=null] 輸入亂數之最小限制值數字，給了而非數值時reject Error('invalid opt.low: must be a number')，預設null
 * @param {Number} [opt.up=null] 輸入亂數之最大限制值數字，同low(invalid opt.up)，預設null
 * @returns {Number|Array} 回傳亂數值或亂數值陣列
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

    //rd, opt之讀取(V4: 只讀自有屬性, 讀取拋錯視為未給); 本函數有嚴格鍵(num、low、up), 不可讀或非一般物件之opt於入口即拒'invalid opt: must be a readable object'
    let rd = getOptReader('w-statistic sampleRandom', opt)
    if (rd.opt === 'invalid' || rd.opt === 'unreadable') {
        rd.strictInt('num', 1, { min: 1 }, 'a positive integer') //rd.strictInt遇此即拋
    }

    //fun, sample
    let fun = null
    if (name === 'beta') {
        let alpha = rd.read('alpha')
        if (!isNumber(alpha)) {
            return Promise.reject(`opt.alpha is not a number`)
        }
        let beta = rd.read('beta')
        if (!isNumber(beta)) {
            return Promise.reject(`opt.beta is not a number`)
        }
        fun = () => {
            return jt[name].sample(alpha, beta)
        }
    }
    else if (name === 'centralF') {
        let df1 = rd.read('df1')
        if (!isNumber(df1)) {
            return Promise.reject(`opt.df1 is not a number`)
        }
        let df2 = rd.read('df2')
        if (!isNumber(df2)) {
            return Promise.reject(`opt.df2 is not a number`)
        }
        fun = () => {
            return jt[name].sample(df1, df2)
        }
    }
    else if (name === 'cauchy') {
        let local = rd.read('local')
        if (!isNumber(local)) {
            return Promise.reject(`opt.local is not a number`)
        }
        let scale = rd.read('scale')
        if (!isNumber(scale)) {
            return Promise.reject(`opt.scale is not a number`)
        }
        fun = () => {
            return jt[name].sample(local, scale)
        }
    }
    else if (name === 'chisquare') {
        let dof = rd.read('dof')
        if (!isNumber(dof)) {
            return Promise.reject(`opt.dof is not a number`)
        }
        fun = () => {
            return jt[name].sample(dof)
        }
    }
    else if (name === 'exponential') {
        let rate = rd.read('rate')
        if (!isNumber(rate)) {
            return Promise.reject(`opt.rate is not a number`)
        }
        fun = () => {
            return jt[name].sample(rate)
        }
    }
    else if (name === 'gamma') {
        let shape = rd.read('shape')
        if (!isNumber(shape)) {
            return Promise.reject(`opt.shape is not a number`)
        }
        let scale = rd.read('scale')
        if (!isNumber(scale)) {
            return Promise.reject(`opt.scale is not a number`)
        }
        fun = () => {
            return jt[name].sample(shape, scale)
        }
    }
    else if (name === 'invgamma') {
        let shape = rd.read('shape')
        if (!isNumber(shape)) {
            return Promise.reject(`opt.shape is not a number`)
        }
        let scale = rd.read('scale')
        if (!isNumber(scale)) {
            return Promise.reject(`opt.scale is not a number`)
        }
        fun = () => {
            return jt[name].sample(shape, scale)
        }
    }
    else if (name === 'kumaraswamy') {
        let alpha = rd.read('alpha')
        if (!isNumber(alpha)) {
            return Promise.reject(`opt.alpha is not a number`)
        }
        let beta = rd.read('beta')
        if (!isNumber(beta)) {
            return Promise.reject(`opt.beta is not a number`)
        }
        fun = () => {
            return jt[name].sample(alpha, beta)
        }
    }
    else if (name === 'lognormal') {
        let mu = rd.read('mu')
        if (!isNumber(mu)) {
            return Promise.reject(`opt.mu is not a number`)
        }
        let sigma = rd.read('sigma')
        if (!isNumber(sigma)) {
            return Promise.reject(`opt.sigma is not a number`)
        }
        fun = () => {
            return jt[name].sample(mu, sigma)
        }
    }
    else if (name === 'normal') {
        let mu = rd.read('mu')
        if (!isNumber(mu)) {
            return Promise.reject(`opt.mu is not a number`)
        }
        let sigma = rd.read('sigma')
        if (!isNumber(sigma)) {
            return Promise.reject(`opt.sigma is not a number`)
        }
        fun = () => {
            return jt[name].sample(mu, sigma)
        }
    }
    else if (name === 'pareto') {
        return Promise.reject(`invalid pareto.sample`)
    }
    else if (name === 'studentt') {
        let dof = rd.read('dof')
        if (!isNumber(dof)) {
            return Promise.reject(`opt.dof is not a number`)
        }
        fun = () => {
            return jt[name].sample(dof)
        }
    }
    else if (name === 'tukey') {
        return Promise.reject(`invalid tukey.sample`)
    }
    else if (name === 'weibull') {
        let scale = rd.read('scale')
        if (!isNumber(scale)) {
            return Promise.reject(`opt.scale is not a number`)
        }
        let shape = rd.read('shape')
        if (!isNumber(shape)) {
            return Promise.reject(`opt.shape is not a number`)
        }
        fun = () => {
            return jt[name].sample(scale, shape)
        }
    }
    else if (name === 'uniform') {
        let a = rd.read('a')
        if (!isNumber(a)) {
            return Promise.reject(`opt.a is not a number`)
        }
        let b = rd.read('b')
        if (!isNumber(b)) {
            return Promise.reject(`opt.b is not a number`)
        }
        fun = () => {
            return jt[name].sample(a, b)
        }
    }
    else if (name === 'binomial') {
        return Promise.reject(`invalid binomial.sample`)
    }
    else if (name === 'negbin') {
        return Promise.reject(`invalid negbin.sample`)
    }
    else if (name === 'hypgeom') {
        return Promise.reject(`invalid hypgeom.sample`)
    }
    else if (name === 'poisson') {
        let l = rd.read('l')
        if (!isNumber(l)) {
            return Promise.reject(`opt.l is not a number`)
        }
        fun = () => {
            return jt[name].sample(l)
        }
    }
    else if (name === 'triangular') {
        let a = rd.read('a')
        if (!isNumber(a)) {
            return Promise.reject(`opt.a is not a number`)
        }
        let b = rd.read('b')
        if (!isNumber(b)) {
            return Promise.reject(`opt.b is not a number`)
        }
        let c = rd.read('c')
        if (!isNumber(c)) {
            return Promise.reject(`opt.c is not a number`)
        }
        fun = () => {
            return jt[name].sample(a, b, c)
        }
    }
    else if (name === 'arcsine') {
        let a = rd.read('a')
        if (!isNumber(a)) {
            return Promise.reject(`opt.a is not a number`)
        }
        let b = rd.read('b')
        if (!isNumber(b)) {
            return Promise.reject(`opt.b is not a number`)
        }
        fun = () => {
            return jt[name].sample(a, b)
        }
    }
    else {
        return Promise.reject('invalid name: must be a supported distribution name')
    }

    //num、low、up, 決定回傳之個數與抽樣範圍(嚴格鍵): 給了而無效即拋錯(±Infinity之界依既有語意夾為±Number.MAX_VALUE, 規則帳本R3 S22)
    //num
    let num = rd.strictInt('num', 1, { min: 1 }, 'a positive integer')

    //low
    let low = rd.strict('low', null, isnum, 'a number')
    if (low !== null) {
        low = cdbl(low)
    }

    //up
    let up = rd.strict('up', null, isnum, 'a number')
    if (up !== null) {
        up = cdbl(up)
    }

    //check low>=up
    if (low !== null && up !== null) {
        if (low >= up) {
            throw new Error('invalid opt.up: must be greater than opt.low')
        }
    }

    //getNum
    let getNum = () => {
        let r = fun()
        if (low !== null) {
            if (r < low) {
                r = getNum()
            }
        }
        if (up !== null) {
            if (r > up) {
                r = getNum()
            }
        }
        return r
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
