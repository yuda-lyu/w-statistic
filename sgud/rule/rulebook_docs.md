# 規則帳本:公開函數之文件與總入口(R31、R32)

本檔為 `sgud/rule/rulebook.md` 之分冊(索引見該檔開頭).

## R31 公開函數之 JSDoc、README 之 API 表與程式相符(2026-12-31)

**規則**:每個匯出函數之 JSDoc 與程式逐項相同,由測試比對,不靠人工記憶.

| 項目 | 要求 | 測試(`test/unit-docs.test.mjs`) |
|---|---|---|
| 位置參數 | JSDoc 之 `@param` 與簽章同名、同次序 | 已套:全部匯出函數 |
| `opt` 之鍵 | 程式所讀之鍵 = JSDoc 所列之鍵 = 呼叫表 `test/tools/optCalls.mjs` 所列之鍵(雙向);轉交下層函數而生效之鍵亦須列出 | 已套:全部收 `opt` 之函數;鍵依分布而異之 `sampleRandom` 逐分布比對 |
| 傳入之物件 | 清單元素之欄位(如 `{ score, label, lo, hi }`)與程式所讀者相同 | 已套 |
| 回傳型別 | 回 Promise 之函數寫 `{Promise}`(文字寫明 resolve 之內容);陣列寫 `{Array}` | 已套:以實際呼叫判定 |
| 結果之欄位 | 回傳物件者,JSDoc 所列之欄 = 實際之欄 | 已套:`arrNormInv`、`arrLogNormInv`、`arrGammaFit`、`arrGammaInv`;其餘函數由各自之測試比對鍵清單 |
| 失敗訊息 | 有效數字只有 1 個、標準差為 0 之訊息載於 `@returns` | 已套:4 個函數 |
| README 之 API 表 | 與 JSDoc 相同 | 已套;表由 `toolg/modifyReadme.mjs` 自 JSDoc 產生,不手改 |

**刻意不比對**:說明文字之內容(如容差、適用範圍)無法機械判定,改程式時須逐一重讀該函數之 JSDoc 與 README 對應段落;`simpleStatistics`、`jStat`(透傳).

**呼叫表**:`test/tools/optCalls.mjs` 為全部收 `opt` 之匯出函數各一個可算之呼叫與其嚴格鍵、寬鬆鍵,`unit-optRead`(R18)與 `unit-docs` 共用;新增函數或鍵時只改此表.

**測試指令**:`npx mocha --no-parallel test/unit-docs.test.mjs --timeout 180000`.

## R32 總入口只匯出公開之函數(2027-01-02)

**規則**:`src/WStatistic.mjs` 由 `toolg/gPackageIndex.mjs` 產生,不手改;匯出 `src/` 第 1 層之每個檔,檔名以底線開頭者為內部共用,不匯出.新增之內部共用放 `src/core/`.

**現況**:已套.匯出 58 個名稱:56 個函數,與透傳之 `jStat`、`simpleStatistics`.底線開頭者 3 檔:內部共用之 `_arrFilterByEPnum`、`_arrFilterByEPnumAndToLog`(只由 `src/` 內各檔直接匯入),與只有 JSDoc 類別說明之 `_class`.

**破壞性變更**(晚於 1.0.128):上列兩個底線開頭之名稱不再匯出;其餘 58 個名稱不變.改用 wsemi `arrFilterByENum` 再保留大於 0 者.

**盤點指令**:`ls src/_*.mjs`(3 檔);Grep `_arr` 於 `src/WStatistic.mjs`(0 列).

**測試**:`test/unit-index.test.mjs`(匯出名稱恰為全集、第 1 層之檔無遺漏、產生腳本之輸出與總入口逐字相同).指令:`npx mocha --no-parallel test/unit-index.test.mjs --timeout 180000`.新增或移除公開函數時同改該檔之名稱表.
