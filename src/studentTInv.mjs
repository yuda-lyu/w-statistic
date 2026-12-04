
import iseint from 'wsemi/src/iseint.mjs'
import isnum from 'wsemi/src/isnum.mjs'
import cint from 'wsemi/src/cint.mjs'
import cdbl from 'wsemi/src/cdbl.mjs'
import jt from './jStat.mjs'


/**
 * 基於Student-T累加分布計算指定位置之反函數值
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/studentTInv.test.js Github}
 * @memberOf w-statistic
 * @param {Integer} n 輸入樣本數整數(安全整數，可為數字字串)，需大於1，否則reject'invalid n: must be an integer of at least 2'(訊息不含傳入值)
 * @param {Number} [p=0.95] 輸入信賴水準浮點數，需介於0至1之間；undefined、null為未給而用0.95，給了而非數值或超出0至1時reject'invalid p: must be a number from 0 to 1'
 * @returns {Number} 回傳反函數值
 * @example
 *
 * async function test() {
 *
 *     console.log(await studentTInv(35, 0.95))
 *     // => 1.6909241978049958
 *
 *     console.log(await studentTInv(35, 0.5))
 *     // => -0
 *
 *     console.log(await studentTInv(35, 0.05))
 *     // => -1.6909241978049974
 *
 *     console.log(await studentTInv(15, 0.95))
 *     // => 1.7613101151015698
 *
 * }
 * test()
 *     .catch((err) => {
 *         console.log(err)
 *     })
 *
 */
async function studentTInv(n, p) {

    //check n, 安全整數(可為數字字串)
    if (!iseint(n, { min: 1 })) {
        return Promise.reject('invalid n: must be an integer of at least 2')
    }
    n = cint(n)
    if (n <= 1) {
        return Promise.reject('invalid n: must be an integer of at least 2')
    }
    // console.log('n', n)

    //check p, 決定分位(帶預設之位置參數): 未給(undefined、null)用預設0.95, 給了而非數值即拋錯
    if (p === undefined || p === null) {
        p = 0.95
    }
    if (!isnum(p)) {
        return Promise.reject(`invalid p: must be a number from 0 to 1`)
    }
    p = cdbl(p)
    if (p < 0) {
        return Promise.reject('invalid p: must be a number from 0 to 1')
    }
    if (p > 1) {
        return Promise.reject('invalid p: must be a number from 0 to 1')
    }

    //degrees of freedom為自由度, 為樣本數n-1
    let df = n - 1

    // //r, 等同於Excel的r=T.INV(p,df)
    // let studentt = await wd.Studentt(df)
    // let r = studentt.inv(p)
    let r = jt.studentt.inv(p, df)

    return r
}


export default studentTInv
