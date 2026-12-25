import assert from 'assert/strict'


//errText, 失敗之值(同步丟錯或reject)須為Error(本套件之reject一律為Error; 規則帳本R1), 回傳其訊息供逐字比對; 非Error者(如字串)斷言失敗
let errText = (err) => {
    assert.ok(err instanceof Error, `失敗之值須為Error, 得${typeof err}`)
    return err.message
}


export default errText
