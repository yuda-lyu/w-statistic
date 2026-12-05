//原始碼掃描用: 去除註解與字串內容後之程式碼(字串之引號保留、內容清空), 供以識別字比對
//已知盲點: 不辨識正規表達式字面量(內含引號或 // 時可能誤判後文); 樣板字串之 ${...} 內之程式碼隨樣板內容清除;
//以字串組出之屬性名(如 globalThis['con' + 'sole'])掃不到


//codeOnly, 回傳去除註解與字串內容後之程式碼
let codeOnly = (text) => {
    let out = ''
    let i = 0
    let n = text.length
    while (i < n) {
        let c = text[i]
        let d = text[i + 1]
        if (c === '/' && d === '/') {
            while (i < n && text[i] !== '\n') {
                i++
            }
            continue
        }
        if (c === '/' && d === '*') {
            let e = text.indexOf('*/', i + 2)
            i = e < 0 ? n : e + 2
            out += ' '
            continue
        }
        if (c === '\'' || c === '"' || c === '`') {
            i++
            while (i < n && text[i] !== c) {
                if (text[i] === '\\') {
                    i++
                }
                i++
            }
            i++
            out += c + c
            continue
        }
        out += c
        i++
    }
    return out
}


export default codeOnly
