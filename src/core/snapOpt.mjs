import getOptReader from 'wsemi/src/getOptReader.mjs'


//snapOpt, opt於呼叫當下之快照(規則帳本R28), 供opt須交給一個以上之函數或於await之後才用到者:
//以讀取器逐一讀出keys所列之鍵(每鍵一次, 只取自有鍵, 不論可否列舉), 不列舉opt之鍵; opt給了而非一般物件者拋'invalid opt: must be a readable object'
//讀取即拋錯之鍵於快照中亦為讀取即拋錯, 使下層之處置與直接收到opt者相同(嚴格鍵拒收, 寬鬆鍵視為未給); 本函數不檢查各鍵之值亦不警告, 皆由下層為之
let snapOpt = (opt, keys) => {
    let rd = getOptReader('w-statistic', opt, { keys }).assertOpt()
    let o = { debug: rd.debug, funLog: rd.funLog }
    for (let k of keys) {
        Object.defineProperty(o, k, { get: () => rd.strictRaw(k) })
    }
    return o
}


export default snapOpt
