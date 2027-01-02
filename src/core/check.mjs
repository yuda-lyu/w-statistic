import isenum from 'wsemi/src/isenum.mjs'
import iseint from 'wsemi/src/iseint.mjs'
import isPlainObj from 'wsemi/src/isPlainObj.mjs'
import getOptReader from 'wsemi/src/getOptReader.mjs'


//內部共用(不對外匯出, 不入 src/WStatistic.mjs): 位置對齊之序列函數之輸入檢測(規則帳本 R6〈位置對齊之序列函數〉)
//  - 數值序列之元素: wsemi isenum 為 true 者取 Number(…)(數字字串亦可, K7、K4), 其餘(null、undefined、標記字串、NaN、±Infinity、布林、物件等)視為缺值 NaN 並保留位置(不使入口失敗)
//  - 事件旗標與遮罩(select、base、mask)、位移、相位: 結構類, 元素無效即拋錯, 訊息帶索引(V19)
//  - 目標(0/1)、位階(0~1)、級(整數)、層(非負整數): 非有效數字者視為缺值 NaN; 有效數字而超出值域者拋錯(值域外為誤用)
//  - 訊息一律 'invalid <名稱>: must be <描述>', 只含程式常數, 不含傳入之值(K9、V20)


//PKG, opt 讀取函數之標籤前綴
let PKG = 'w-statistic'


//fail, 固定訊息之錯誤
let fail = (name, desc) => new Error(`invalid ${name}: must be ${desc}`)


//isArr, 是否為陣列; 不看內部標籤(帶自訂標籤之真陣列亦是), 已撤銷之 Proxy 為否(Array.isArray 對它拋錯)
let isArr = (v) => {
    try {
        return Array.isArray(v)
    }
    catch (err) {
        return false
    }
}


//isArrLike, 陣列或型別陣列(不含 DataView)
let isArrLike = (v) => Array.isArray(v) || (ArrayBuffer.isView(v) && !(v instanceof DataView))


//LEN_MAX, 陣列長度之上限(2^32 − 1)
let LEN_MAX = 4294967295


//readLen, 陣列或型別陣列(呼叫端已判型)之長度, 只讀一次: 讀取拋錯、非 0 ~ LEN_MAX 之整數皆拋 'a readable array'
//  Proxy 可回傳任意之 length: 非數之值於後續比較時轉型會拋出傳入之訊息, NaN 會跳過非空之檢查, 極大值使走訪不止或先嘗試配置大量記憶體
let readLen = (v, name) => {
    let n
    try {
        n = v.length
    }
    catch (err) {
        throw fail(name, 'a readable array')
    }
    if (!(Number.isSafeInteger(n) && n >= 0 && n <= LEN_MAX)) {
        throw fail(name, 'a readable array')
    }
    return n
}


//readArr, 逐元素讀取並轉換為 Float64Array(只讀一次, 其後只用副本): 非陣列拋 'an array'; 判型、讀長度或讀元素拋錯(已撤銷之 Proxy、存取器等)拋 'a readable array'; conv(x, i) 為元素之轉換(無效者由 conv 拋錯)
let readArr = (v, name, conv) => {
    let ok
    try {
        ok = isArrLike(v)
    }
    catch (err) {
        throw fail(name, 'a readable array')
    }
    if (!ok) {
        throw fail(name, 'an array')
    }
    let n = readLen(v, name)
    //length 合法而無法配置(Proxy 回傳極大之 length): 原生之 RangeError 含長度之值, 改以固定訊息拋錯
    let out
    try {
        out = new Float64Array(n)
    }
    catch (err) {
        throw fail(name, 'a readable array')
    }
    for (let i = 0; i < n; i++) {
        let x
        try {
            x = v[i]
        }
        catch (err) {
            throw fail(`${name}[${i}]`, 'a readable value')
        }
        out[i] = conv(x, i)
    }
    return out
}


//pow2Of, 使最大絕對值 M 落在 [1, 2) 之 2 之冪(縮放為精確運算; 指數限於 ±1020 使縮放因子為正規數); M 非正或非有限者 1
let pow2Of = (M) => {
    if (!(M > 0) || !Number.isFinite(M)) {
        return 1
    }
    let e = Math.floor(Math.log2(M))
    if (e > 1020) {
        e = 1020
    }
    if (e < -1020) {
        e = -1020
    }
    return Math.pow(2, -e)
}


//toNum, 單一元素: 有效數字(isenum)取其值, 其餘為 NaN(缺值)
let toNum = (x) => {
    if (!isenum(x)) {
        return NaN
    }
    let v = Number(x)
    return v === 0 ? 0 : v
}


//readNums, 數值序列(缺值 NaN, 保留位置)
let readNums = (v, name) => readArr(v, name, (x) => toNum(x))


//is01, 是否恰為 0 或 1(數字字串亦可); 數字先以全等判斷(長序列逐筆判斷, iseint 約慢 10 倍)
let is01 = (x) => x === 0 || x === 1 || iseint(x, { min: 0, max: 1 })


//readLabels, 目標序列: 有效數字須恰為 0 或 1(wsemi iseint; 轉換有精度遺失之數字字串如 '1.00000000000000001' 不算), 非有效數字為缺值 NaN
let readLabels = (v, name) => readArr(v, name, (x, i) => {
    let u = toNum(x)
    if (Number.isNaN(u) || is01(x)) {
        return u
    }
    throw fail(`${name}[${i}]`, '0, 1 or a missing value')
})


//readFlags, 事件旗標或遮罩: 元素須恰為 0 或 1(數字字串亦可; wsemi iseint, 轉換有精度遺失者不算), 其餘拋錯
let readFlags = (v, name) => readArr(v, name, (x, i) => {
    if (is01(x)) {
        return toNum(x)
    }
    throw fail(`${name}[${i}]`, '0 or 1')
})


//readRanks, 位階序列: 有效數字須在 [0, 1], 非有效數字為缺值 NaN
let readRanks = (v, name) => readArr(v, name, (x, i) => {
    let u = toNum(x)
    if (Number.isNaN(u) || (u >= 0 && u <= 1)) {
        return u
    }
    throw fail(`${name}[${i}]`, 'a rank within [0, 1] or a missing value')
})


//readGrades, 級序列: 有效數字須為 [0, size) 之整數(wsemi iseint; 數字字串轉換後有精度遺失者如 '1.00000000000000001' 不算整數), 非有效數字為缺值 NaN;
//sizeDesc 為描述上限之程式常數字串(不含傳入之值)
let readGrades = (v, name, size, sizeDesc) => readArr(v, name, (x, i) => {
    let u = toNum(x)
    if (Number.isNaN(u) || (iseint(x, { min: 0 }) && u < size)) {
        return u
    }
    throw fail(`${name}[${i}]`, `an integer within [0, ${sizeDesc}) or a missing value`)
})


//readStrata, 層序列: 有效數字須為非負整數(wsemi iseint), 非有效數字為缺值 NaN(該根不用)
let readStrata = (v, name) => readArr(v, name, (x, i) => {
    let u = toNum(x)
    if (Number.isNaN(u) || iseint(x, { min: 0 })) {
        return u
    }
    throw fail(`${name}[${i}]`, 'a non-negative integer or a missing value')
})


//readNonNegNums, 非負之數值序列(次數、權重; shrinkMean、poolByGroup 之 cnt): 有效數字須 >= 0, 非有效數字為缺值 NaN
let readNonNegNums = (v, name) => readArr(v, name, (x, i) => {
    let u = toNum(x)
    if (Number.isNaN(u) || u >= 0) {
        return u
    }
    throw fail(`${name}[${i}]`, 'a non-negative number or a missing value')
})


//readNonNegInts, 非負整數序列(位移、相位): 元素須為非負之安全整數(數字字串亦可), 其餘拋錯
let readNonNegInts = (v, name) => readArr(v, name, (x, i) => {
    if (iseint(x, { min: 0 })) {
        let u = Number(x)
        return u === 0 ? 0 : u
    }
    throw fail(`${name}[${i}]`, 'a non-negative integer')
})


//readInt, 整數之位置參數(iseint 之範圍 spec; 數字字串亦可), 無效拋錯
let readInt = (v, name, spec, desc) => {
    if (!iseint(v, spec)) {
        throw fail(name, desc)
    }
    let u = Number(v)
    return u === 0 ? 0 : u
}


//readNum, 數值之位置參數(isenum 之範圍 spec; 數字字串亦可), 無效拋錯
let readNum = (v, name, spec, desc) => {
    if (!isenum(v, spec)) {
        throw fail(name, desc)
    }
    let u = Number(v)
    return u === 0 ? 0 : u
}


//readObj, 一般物件之自有欄位讀取函數: 非一般物件拋 'an object'; 判型或讀欄位拋錯拋 'a readable object'; 回傳 get(key)(每欄只讀一次由呼叫端負責)
let readObj = (o, name) => {
    let ok
    try {
        if (o !== null && (typeof o === 'object' || typeof o === 'function')) {
            //判型即拋錯者(已撤銷之 Proxy、getPrototypeOf 陷阱拋錯)為不可讀(isPlainObj 對其回 false, 須先分辨)
            Object.getPrototypeOf(o)
        }
        ok = isPlainObj(o)
    }
    catch (err) {
        throw fail(name, 'a readable object')
    }
    if (!ok) {
        throw fail(name, 'an object')
    }
    let get = (key) => {
        try {
            return o[key]
        }
        catch (err) {
            throw fail(name, 'a readable object')
        }
    }
    //get.has, 是否有此自有欄(值可為 undefined); 讀取拋錯同上
    get.has = (key) => {
        try {
            return Object.prototype.hasOwnProperty.call(o, key)
        }
        catch (err) {
            throw fail(name, 'a readable object')
        }
    }
    return get
}


//readList, 物件陣列之容器(series、cells、data、conds 等): 回傳 { n, at(i) }
let readList = (v, name) => {
    let ok
    try {
        ok = Array.isArray(v)
    }
    catch (err) {
        throw fail(name, 'a readable array')
    }
    if (!ok) {
        throw fail(name, 'an array')
    }
    let n = readLen(v, name)
    let at = (i) => {
        try {
            return v[i]
        }
        catch (err) {
            throw fail(`${name}[${i}]`, 'a readable value')
        }
    }
    return { n, at }
}


//readOpt, opt 之讀取函數(wsemi getOptReader): 嚴格鍵以 rd.strict / rd.strictInt 讀(opt 給了而非一般物件即拋 'invalid opt: must be a readable object'), 一般鍵(調校值)以 rd / rd.int 讀(非預期改用預設, opt.debug 為 true 時警告)
let readOpt = (fn, opt) => getOptReader(`${PKG} ${fn}`, opt)


//readOptArr, 陣列型之嚴格鍵(mask、phase): 未給回 null; opt 非一般物件、讀取拋錯拋錯; 給了者以 reader(v, 'opt.<key>') 檢測(元素無效之訊息帶索引)
let readOptArr = (rd, key, reader, desc) => {
    //先以 rd.strict 觸發 opt 本身之檢查(opt 非一般物件時拋 'invalid opt: must be a readable object')
    rd.strict(key, null, () => true, desc)
    let st = rd.status(key)
    if (st === 'absent') {
        return null
    }
    if (st === 'unreadable') {
        throw fail(`opt.${key}`, desc)
    }
    return reader(rd.read(key), `opt.${key}`)
}


//allSame, 有限值是否全同(無有限值者亦為 true)
let allSame = (a) => {
    let first = null
    for (let i = 0; i < a.length; i++) {
        let x = a[i]
        if (!Number.isFinite(x)) {
            continue
        }
        if (first === null) {
            first = x
        }
        else if (x !== first) {
            return false
        }
    }
    return true
}


//finiteOf, 取有限值(陣列)
let finiteOf = (a) => {
    let out = []
    for (let i = 0; i < a.length; i++) {
        if (Number.isFinite(a[i])) {
            out.push(a[i])
        }
    }
    return out
}


export {
    PKG,
    fail,
    isArr,
    isArrLike,
    readArr,
    toNum,
    readNums,
    readLabels,
    readFlags,
    readRanks,
    readGrades,
    readStrata,
    readNonNegNums,
    readNonNegInts,
    readInt,
    readNum,
    readObj,
    readList,
    readOpt,
    readOptArr,
    allSame,
    finiteOf,
    pow2Of
}
