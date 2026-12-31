
import iseint from 'wsemi/src/iseint.mjs'
import isenum from 'wsemi/src/isenum.mjs'
import cint from 'wsemi/src/cint.mjs'
import jt from './jStat.mjs'


/**
 * 基於Student-T累加分布計算指定位置之反函數值
 *
 * Unit Test: {@link https://github.com/yuda-lyu/w-statistic/blob/master/test/studentTInv.test.js Github}
 * @memberOf w-statistic
 * @param {Integer} n 輸入樣本數整數(安全整數，可為數字字串)，需大於1，否則reject Error('invalid n: must be an integer of at least 2')(訊息不含傳入值)
 * @param {Number|String} [p=0.95] 輸入信賴水準浮點數，需為有效數字(有限數或十進位數字字串)且介於0至1之間；undefined、null為未給而用0.95，給了而非有效數字或超出0至1時reject Error('invalid p: must be a number from 0 to 1')
 * @returns {Promise} 回傳Promise，resolve反函數值；p為0、1時為-Infinity、Infinity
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
        return Promise.reject(new Error('invalid n: must be an integer of at least 2'))
    }
    n = cint(n)
    if (n <= 1) {
        return Promise.reject(new Error('invalid n: must be an integer of at least 2'))
    }
    // console.log('n', n)

    //check p, 決定分位(帶預設之位置參數): 未給(undefined、null)用預設0.95, 給了而非有效數字或超出0~1即拋錯
    if (p === undefined || p === null) {
        p = 0.95
    }
    if (!isenum(p, { use: 'ratio' })) {
        return Promise.reject(new Error(`invalid p: must be a number from 0 to 1`))
    }
    p = Number(p)

    //degrees of freedom為自由度, 為樣本數n-1
    let df = n - 1

    // //r, 等同於Excel的r=T.INV(p,df)
    // let studentt = await wd.Studentt(df)
    // let r = studentt.inv(p)
    let r = jt.studentt.inv(p, df)

    return r
}


export default studentTInv
