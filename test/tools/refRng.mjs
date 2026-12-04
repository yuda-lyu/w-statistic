//說明: 測試用之可重現均勻亂數源(mulberry32), 回傳 [0, 1) 之函數
//
//緣由: 凡斷言「輸出之統計性質」(均勻性、自助分位接近精確分布)之測試, 驗的是被測函數而非套件之預設亂數源;
//      以本檔自給之亂數源經 opt.rng 傳入, 預設亂數源(wsemi pseudoRandom)之序列或品質改變時不受影響.
//      預設亂數源之接線另由「與同一亂數源之定義式逐位相同」之案涵蓋.


//refRng, mulberry32
let refRng = (seed = 1) => {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6D2B79F5) | 0
        let t = Math.imul(a ^ (a >>> 15), 1 | a)
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}


export default refRng
