# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

**索引**(2026-12-03 起分冊):

| 檔 | 內容 | 條號 |
|---|---|---|
| `sgud/rule/rulebook.md`(本檔) | 第三方依賴、有限數值、統計類例外、第 7 型分位數、群集層級之比例信賴區間、平均之 t 信賴界之雙尾模式、決定口徑之鍵之嚴格性、opt 之讀取與固定訊息、不輸出 console | R1～R5、R15～R18、R21 |
| `sgud/rule/rulebook_hist.md` | 直方圖給 `opt.dx` 時之分組、分組之首末端與恰在組界之值 | R20、R24 |
| `sgud/rule/rulebook_gamma.md` | Gamma 擬合之尺度不變量、起點與失敗、反函數 | R23 |
| `sgud/rule/rulebook_series.md` | 位置對齊之序列函數(類別例外、循環位移檢驗、分級、滾動、分段回歸、opt 之逐鍵分類、外部套件查核、扣除共變量之分層 AUC 增量、無訊號之合成面板、滾動最小平方直線之殘差、收縮平均與依群匯集、相依序列之總和之塊和檢定、整塊翻號之族內校正) | R6～R14、R19、R22、R25、R26 |

## R1 第三方統計依賴之呼叫與空輸入語意

**規則**:本套件對外函式之結果與空輸入語意,不得隨第三方依賴之升版而改變;依賴之行為變更須在本套件內吸收(自行判空、自行實作原演算法),或明確列為破壞性變更經裁示後才改.

**站點全集**(盤點指令: Grep 工具搜 `ss\.|from 'simple-statistics'|from 'ml-regression` 於 `src/`):

| 站點 | 依賴函式 | 判定 | 說明 |
|---|---|---|---|
| `src/arrQuartile.mjs` | (原 `ss.quantile`) | 已套:自行實作 | simple-statistics 8.0.0 之 `quantile` 由「母體分位數(位置 n*p 非整數取 `x[ceil(n*p)-1]`)」改為線性內插(R type=7),同輸入結果不同;本函式 JSDoc 範例與既有測試皆為母體分位數,故於 `quantileSorted`(檔內區域函式)維持原演算法,不再委由依賴 |
| `src/regLine.mjs` | `linearRegression`, `linearRegressionLine`, `rSquared` | 已套:沿用依賴 | 8.0.0 之 `linearRegression` 改以平均值置中累加(數值更穩定,末位差異約 1e-14;x 偏移 1e9 時 7.8.8 得 NaN、8.0.0 正確) |
| `src/regPower.mjs` | `rSquared`(內部呼叫 `regLine`) | 已套:沿用依賴 | 同上 |
| `src/regPoly.mjs` | `rSquared`, `PolynomialRegression`(ml-regression-polynomial) | 已套:沿用依賴 | ml-regression-polynomial 4.0.0 為 ESM-only,本檔早已 `import`;3.0.2 與 4.0.0 於 6000 組隨機輸入下係數與 predict 逐位相同 |
| `src/WStatistic.mjs:25` | 整個 simple-statistics 模組(透傳為 `simpleStatistics`) | 刻意不套:不包裝 | 本套件未對透傳面之函式另做承諾;`quantileRank`/`quantileRankSorted`/`minSorted`/`maxSorted`/`extentSorted` 空輸入於 8.0.0 改丟錯(原回 NaN/undefined)、`inverseErrorFunction`/`probit` 精度提高,皆隨上游 |

**空輸入語意**(本套件對外承諾,測試須涵蓋):

- `arrQuartile`:`arr` 非陣列、空陣列、陣列內無有效數字、`ratio` 缺漏或非數字 → 回傳 `null`,不丟錯.
- `regLine`/`regPoly`/`regPower`:`arr` 非有效陣列 → reject(同步版丟錯)`arr is not an effective array`;陣列內無有效數據點 → `no effective data`;`regPoly` 之 `degree` 非正整數 → `invalid degree: must be a positive integer`(R18).

**失敗之通道**(2026-12-25):回 Promise 之函數,reject 之值一律為 `Error`,`message` 為固定文字(R18);不得以字串 reject,`catch` 得之錯誤原樣交出(`Promise.reject(err)`,不取其 `message`).故同一函數之同步版與非同步版失敗時之 `message` 相同.盤點:Grep `Promise\.reject\(` 於 `src/`(非註解列),引數只可為 `new Error(…)` 或 `err`(由 `test/unit-rejectError.test.mjs` 之掃描自動判定;現況 54 處、15 檔,皆已套;另 `histGen` 為 `async` 函數以 `throw` 失敗).

**測試**(指令:`npx mocha --no-parallel test/<檔>.test.mjs --timeout 180000`,全套 `npm test`):

| 規則內容 | 測試檔 |
|---|---|
| Promise 類 16 個函數之各種失敗皆為 `Error`、訊息逐字、同步版與非同步版訊息相同;`src` 之掃描(含掃描器自測) | `test/unit-rejectError.test.mjs`(斷言「失敗之值為 `Error`」之共用:`test/tools/errText.mjs`) |
| arrQuartile 母體分位數(JSDoc 範例與定義推導值)、空輸入皆回 null | `test/arrQuartile.test.mjs` |
| regLine 完全直線、x 偏移 1e9、單點、無有效數據 | `test/regLine.test.mjs` |
| regPoly 完全多項式還原、與獨立解法(正規方程式,`test/tools/polyFitNormalEq.mjs`)一致、無有效數據、點數不足、degree 非法 | `test/regPoly.test.mjs` |
| regPower 完全冪函數、無有效數據 | `test/regPower.test.mjs` |
| 透傳面 `simpleStatistics`:函式存在、8.0.0 空輸入丟錯、`probit`/`inverseErrorFunction` 對獨立參考值 | `test/simpleStatistics.test.mjs` |

**升版審查規則**(第三方依賴跨主版號升版時):不可只依上游 changelog 條列;須以舊版隔離副本(`npm pack <套件>@<舊版> --pack-destination ./tmp/...` 解壓)對本套件實際呼叫之函式做差異比對,見經驗檔.

**R2 ESM-only 依賴**:`ml-regression-polynomial` 4.x 為 ESM-only,一律以 `import` 引入,不得 `require`.盤點:Grep `require\(.ml-regression` 於 `src/`、`toolg/` 須為 0 筆(現況 0 筆).

## R3 統計量只取有限數值(`±Infinity` 不計入)

**規則**:本套件之統計量(平均、標準差、分位數、直方圖、分布擬合、迴歸、移動平均等)只取有限數值.`±Infinity`(含 `'Infinity'`、`'-Infinity'`、`'+Infinity'`、`'1e400'`、`'-1e400'` 等字串寫法)與非數值同樣排除:不入個數、不入計算;以選項給予之 `±Infinity`(`opt.min`、`opt.max`、`opt.dx`、`opt.interpX`)視為未給(`sampleRandom` 之分布參數與 `low`、`up` 不屬此類,依 R17 嚴格判定);迴歸之點若 x 或 y 為 `±Infinity` 則整點不計入.全部被排除時依各函數現行之「無可用數值」處置(`null`、`[]`、reject、拋錯),與全為非數值者相同.

**寫法**:取有限數值一律用 wsemi 之 `isenum`(單值判定,通過後取值用 `Number(v)`)或 `arrFilterByENum`(陣列),不自寫判定;須再取大於 0 者(幾何平均、取 log)用檔內共用函式 `src/_arrFilterByEPnum.mjs`、`src/_arrFilterByEPnumAndToLog.mjs`(內部呼叫 `arrFilterByENum` 再保留 `v > 0`,不對外匯出).不得再用 `isnum`、`cdbl`、`arrFilterByNum`、`arrFilterByPnum`、`arrFilterByPnumAndToLog` 取資料值:wsemi 之 `isnum` 依數學定義收 `Infinity`,`cdbl` 依其文件把 `±Infinity` 夾為 `±Number.MAX_VALUE`,故 `[1, Infinity]` 被當成 `[1, 1.797e308]`(修前 `arrAverage([1, Infinity])` 得 `8.99e307`).

**盤點指令**(Grep 工具,於 `src/`):`arrFilterByNum|arrFilterByPnum|arrFilterByPnumAndToLog` 須為 0 筆;`cdbl|isnum` 之 import 僅限下表「刻意不改」所列之檔(現況只有 `arrCount`);`isenum|arrFilterByENum` 為取資料值之站點.以上三項由 `test/nonFinite.test.mjs` 之「原始碼掃描」自動檢查(以各檔釘住,新增或消失皆須同步本表).判定函式之呼叫盤點:Grep `\b(isnum|ispnum|cdbl)\(` 於 `src/` 須恰 1 列(`src/arrCount.mjs` 之 `isnum(v)`,類別計次);2026-12-22 實跑 1 列.

**站點全集**(2026-11-28 盤點,讀碼加修前實測):

| # | 站點 | 取值方式(修前) | 判定 | 說明 |
|---|---|---|---|---|
| S1 | `arrAverage`:42 | `arrFilterByNum` | 已套 | 修前 `[1, Infinity]` 得 8.99e307 |
| S2 | `arrStd`:46 | `isnum`+`cdbl` | 已套 | 修前 `[1,2,Infinity]` 得 `NaN`(離散平方和溢位) |
| S3 | `arrAverageWithNormCI`:98 | `arrFilterByNum`(取 n) | 已套 | n 含 `Infinity`;平均與標準差經 S1、S2 |
| S4 | `arrNormInv`:82 | `arrFilterByNum` | 已套 | 回傳之 `arr` 含 `Number.MAX_VALUE` |
| S5 | `arrQuartile`:108 | `arrFilterByNum` | 已套 | 修前 `[1,2,3,Infinity]` 之最大分位得 `Number.MAX_VALUE` |
| S6 | `arrGammaFit`:644 | `arrFilterByNum`+`v>0` | 已套 | `+Infinity` 受影響;`-Infinity` 修前已被 `v>0` 排除 |
| S7 | `arrGammaHist`:46 | 同上 | 已套 | 同上;`arrGammaInv` 經 S6 |
| S8 | `bin`:107 | `arrFilterByNum` | 已套 | `histGen`、`arrNormHist`、`arrLogNormHist`、`arrGammaHist`、`arrGammaFit` 之分組皆經此(R24) |
| S9 | `bin`:116-127(`opt.min`、`opt.max`) | `isnum`+`cdbl` | 已套 | `±Infinity` 修前當 `±Number.MAX_VALUE` 區間端點;現視為未給 |
| S10 | `histGen`:248 | `arrFilterByNum` | 已套 | |
| S11 | `histGen` 之 `opt.dx`(判定一處) | `isnum`+`cdbl` | 已套 | `dx=Infinity` 修前得無意義分組;現視為未給(非正數亦同,R20) |
| S12 | `regLine`(點、`opt.interpX`) | `isnum`+`cdbl` | 已套 | |
| S13 | `regPoly`(點、`opt.interpX`) | 同上 | 已套 | |
| S14 | `regPower`(點、`opt.interpX`) | 同上 | 已套 | 另:擬合用之取 log 陣列來自未過濾之原陣列,`0`、`''`、`null`、`false` 取 log 為 `-Infinity`,修前被 `regLine` 夾為 `-Number.MAX_VALUE` 而算出錯值;`regLine` 改後此類點被排除(結果與只含正值者相同),`regPower` 該處取值未動 |
| S15 | `arrMovingAverage`:169(EMA 首點) | `cdbl` | 已套 | 非有限首點與非數值同樣取 0;PMA、SMA 經 `arrAverage`(S1)已套 |
| S16 | `arrGeometricAverage`:38 | `arrFilterByPnum` | 已套 | `+Infinity` 修前當 `Number.MAX_VALUE`;`-Infinity` 修前已被 `>0` 排除 |
| S17 | `arrGeometricStd`:38 | `arrFilterByPnumAndToLog` | 已套 | 同上 |
| S18 | `arrLogNormInv`:82 | 同上 | 已套 | |
| S19 | `arrAverageWithLogNormCI`:95 | 同上 | 已套 | |
| S20 | `arrLogNormHist`:916 | 同上 | 已套 | |
| S21 | `ratio`/`p` 參數:`arrQuartile`、`arrNormInv`、`arrLogNormInv`、`arrGammaInv`、`arrAverageWithNormCI`、`arrAverageWithLogNormCI`、`studentTInv` | `isenum(v, { use: 'ratio' })` 判定、`Number` 取值 | 已套(2026-12-22,st1036) | 機率類一律 `isenum` 之 `ratio`(R17):`±Infinity`、十六進位、下溢字串、布林、包裝物件、超出 0~1 皆無效,各依原通道(`arrQuartile` 回 `null`,其餘 reject 原句).`arrQuartile` 之 `ratio` 0 回最小值(原回 `null`),大於 1 回 `null`(原夾為最大值) |
| S22 | `sampleRandom`(`opt.low`、`opt.up`) | `rd.strict`:有效數字,或 `low: -Infinity`、`up: Infinity` | 已套(2026-12-22,st1036) | 有效數字或代表該側無界之值;其餘(`low: Infinity`、`up: -Infinity`、`'Infinity'`、十六進位、下溢字串)拒 `invalid opt.low` / `invalid opt.up: must be a number`;`null`、`undefined` 為未給.範圍內抽不到者依 R17 之抽樣上限失敗 |
| S23 | `arrCount`:65 | `isnum`‖`isestr` 後 `cstr` | 刻意不改 | 類別計次,不做數值計算,`Infinity` 與 `'Infinity'` 為同一類別 |
| S24 | 整數參數 `n`、`nCurve`、`degree`、`num`、`studentTInv` 之 `n` | `ispint`(`isint`)+`cint` | 已套(2026-12-04,改 `iseint`,R17) | 修前 wsemi 之 `ispint`/`isp0int` 收 `Infinity`、`'Infinity'`、`1e300`、`'0x10'`(本條 2026-11-28 原載「`Infinity` 非安全整數,於判定即被擋」不實);`sampleRandom` 之 `num` 修前直接 `cint`.現全部改嚴格整數判定(見 R17) |
| S25 | `arrGammaFit`(`opt.shape0`、`opt.scale0`;`arrGammaHist` 經之) | `rd.num(鍵, null, { gt: 0 }, …)` | 已套(2026-12-22,st1036;預設於 2026-12-23,gf1481 改) | 最佳化起點之調校值(寬鬆鍵):大於 0 之有效數字才用(另作一個起點),其餘視為未給而只用資料之動差起點(R23;原預設為固定 1.原收負值而得無意義之擬合,`Infinity`、`'0x10'` 被最佳化器以 `invalid params` 拒絕) |
| S26 | `regMpLine`(`matX`、`matY`)、`simpleStatistics`、`jStat` 透傳 | 不經 `cdbl` | 範圍外 | 輸入原樣交第三方,`±Infinity` 之結果為 `NaN`/拋錯,不偽裝成有限值(見 R1) |
| S26a | `regMpLine` 之 `opt.interpX` | 原樣交第三方 | 已套(2026-12-25) | wsemi `chkValues` 之 `N2`(有效數字或數字字串,轉為數值):一點 `[x1, x2, …]` 或多點 `[[x1, x2, …], …]`,每點之個數須等於 `matX` 之欄數;任一元素無效、個數不符、空、非陣列、讀取拋錯者整個視為未給,不回 `interpX`、`interpY`(同 `regLine`、`regPoly`、`regPower`;`opt.debug: true` 時警告一次,訊息不含值).修前缺值得 `NaN` 或當 0、多出之元素被忽略而照算、數字字串失敗.回傳之 `interpX` 為轉數值後之副本 |
| S27 | `arrMovingAverage`:199-214(EMA 第 2 點起) | 直接以原值 `v * 2` 遞推(JS 隱式轉型) | 已套(2026-11-28) | 修前中段 `'abc'`、`'-'`、`undefined`、`NaN`、`{}`、`BigInt`(拋 `TypeError`)使其後全為 `NaN`,`±Infinity` 使其後全為 `±Infinity`,`null`、`false`、`''`、`[]`、`'1e-400'` 被當 0,`true` 當 1,`'0x10'` 當 16,`[3]`、數值包裝物件、`Date` 當其數值,皆靜默算錯;現改 `isenum(v)` 判定,無效點不入計算、輸出沿用前一點之 EMA(長度不變、皆為有限數,有效點之 EMA 等於「只取有效點之序列」之遞推) |
| S28 | `arrMovingAverage`:199-214(EMA 首點與首個有效點之前) | 首點無效取 0 為種子(`isenum(v) ? Number(v) : 0`) | 已套(2026-11-28,第二輪) | 修前首點無效時以 0 為種子,連續首段無效時其後有效點自 0 遞推而偏低(`[bad, 100, 100, 100, 100]` 得 `[0, 66.7, 88.9, 96.3, 98.8]`);現以**第一個有效點為種子**,其前各點尚無有效觀測、EMA 無定義而輸出 `null`(全部無效則全為 `null`,同 PMA/SMA 視窗內無有效值之 `null`),自第一個有效點起皆為有限數 |
| S29 | `regPower`:140-142(擬合用之 log 座標) | 取未過濾之原陣列 `map(arr, …Math.log(v[0])…)` | 已套(2026-11-28,第二輪) | 修前點之篩選 `rs`(`:121-131`,`isenum` 且 `>0`)只用於「無有效資料」判定與 `calcR2`,擬合另取原陣列,使 `true`、`'0x10'`、`[7]`、數值包裝物件、`Date` 之座標經隱式轉型計入擬合,整列為 `null`/`undefined` 拋 `TypeError`;現改取 `rs`,與 `regLine`、`regPoly` 一致整點不計入(此即 S14 所述「擬合另取原陣列」之根因) |

**S27 之決定**(沿用前值,不輸出 `null`):EMA 為遞推之水準估計,無新觀測時估計不變;輸出 `null` 會使序列出現非數值而下游(繪圖、再計算)須另行處理,且與 PMA/SMA 於無效點仍輸出視窗平均之語意不一致;沿用前值使有效點之結果與「先剔除無效點」之序列逐位相同(可驗證之不變式).

**S28 之決定**(首個有效點之前輸出 `null`,不輸出 0、不回填):依跨套件規格〈統計類例外〉「遞推型(EMA)該點不入遞推、輸出沿用前值,首個有效點為種子」,首個有效點之前無「前值」可沿用;輸出 0 會偽造一個不存在之估計(舊行為即因此使其後偏低),以首個有效點回填則以未來資料估計過去(非因果);輸出 `null` 同「有效元素不足依無可用數值通道失敗(回 `null`)」與 PMA/SMA 之處置,下游以 `null` 判斷尚無估計.輸出長度仍恆等於輸入長度.

**破壞性變更**(2026-11-28,允許:先前結果為錯值,無使用端可依賴):
1. 含 `±Infinity` 之輸入:S1-S20 之結果由錯值(`Number.MAX_VALUE` 量級或 `null`/`NaN`)改為只依有限值計算之結果.
2. 取值規則改依 wsemi `isenum`(十進位寫法):`'0x10'`、`'0b11'`(修前依 `isnum` 計為 16、3)與 `'1e-400'`(修前計為 0)不再計入;包裝物件(`new Number(1)`)不再計入(修前 `cdbl` 拆包後計入);EMA 首點為包裝物件時亦同.
3. `regPower` 含 `0`、`''`、`null`、`false` 座標之點:修前因取 log 為 `-Infinity` 被夾為 `-Number.MAX_VALUE` 而得錯誤擬合,現與只含正值之點者相同.
4. `arrMovingAverage` EMA 第 2 點起遇非有效數字(S27,2026-11-28):由「其後輸出全為 `NaN`/`±Infinity`」或「被當 0、1、他值而靜默算錯」改為沿用前一點之 EMA(先前結果為錯值,無使用端可依賴);`mode` 為 `'PMA'`、`'SMA'` 及全部為有效數字之 EMA 結果不變.
5. `arrMovingAverage` EMA 首點無效(S28,2026-11-28,第二輪):首點與首段無效點之輸出由 `0` 改為 `null`,其後各點由「自 0 遞推」改為「自第一個有效點遞推」(結果改變,輸出含 `null`;先前以 0 為種子之結果為偏低之錯值).輸入首點為有效數字者不變.
6. `regPower` 含無效座標之點(R4,2026-11-28,第二輪):`true`、`'0x10'`、`[7]`、數值包裝物件、`Date` 之座標修前被隱式轉型後計入擬合(結果錯),整列為 `null`/`undefined` 修前拋 `TypeError`;現與其他迴歸一致整點不計入.只含有效點者不變(逐位相同).
7. `arrNormHist`、`arrLogNormHist` 無有效數字時(R4,2026-11-28,第二輪):reject 之值由內部 `TypeError` 訊息(`Cannot read properties of null (reading 'bins')`)改為固定字串 `'no effective data'`;`arrLogNormHist` 有有效數字但皆不大於 0 時由 `'arr is not an effective array'` 改為 `'no effective data'`.

**測試**(指令:`npx mocha --no-parallel test/nonFinite.test.mjs --timeout 180000`,全套 `npm test`):

| 規則內容 | 測試 |
|---|---|
| S1-S20 每個函數:含 `+Infinity`(4 種寫法 × 開頭/中間/結尾)、含 `-Infinity`(3 種寫法 × 3 位置)、正負混含、全為非有限值(與全為非數值者之處置相同)四類案,期望值為「只含有限值者之結果」 | `test/nonFinite.test.mjs` 前段之 `specs` 表 |
| 獨立期望值(不依賴被測函數另一次呼叫):`arrAverage`、`arrStd`、`arrQuartile`、`arrGeometricAverage`、`arrGeometricStd`、`arrNormInv`、迴歸擬合 | 同檔 `獨立期望值` |
| S9、S11、S12-S14、S15:`opt.min`、`opt.max`、`opt.dx`、`opt.interpX`、迴歸之點(x、y、兩者、`calcR2`)、EMA 首點 | 同檔 `迴歸` 與 `選項` 兩段 |
| S21-S23 之現況(機率類與 `arrCount`) | 同檔 `刻意不改之站點`;機率類之檢測另見 `test/unit-probParams.test.mjs`,`low`、`up` 見 `test/unit-distParams.test.mjs` |
| 原始碼掃描(禁用識別字、`cdbl`/`isnum`/`isenum`/`arrFilterByENum` 之 import 以各檔釘住、掃描器盲點自測;新增 `src/arrQuantile7.mjs`(R5)已同步釘住表) | 同檔 `原始碼掃描` |
| S27、S28:EMA 之無效元素(25 種無效值 × 6 組位置 × 期數 N=1、2、3、5 與獨立期望值對拍;手算例;首點無效時第一個有效點為種子、之前為 `null`、全無效全為 `null`、不再自 0 遞推;數字字串為有效;不改輸入;固定種子隨機對拍 600 組) | `test/arrMovingAverageEma.test.mjs`(指令:`npx mocha --no-parallel test/arrMovingAverageEma.test.mjs --timeout 180000`) |

**待辦**:wsemi 若增 `arrFilterByEPnum`/`arrFilterByEPnumAndToLog`(取大於 0 之有限數值,可含取 log),本套件之兩個內部共用函式可改用之(見 `sgud/feedback/feedback.md`).

## R4 資料陣列內之無效元素:統計類例外(跨套件規格〈輸入參數之檢測機制〉§3.2〈統計類例外〉之引用與站點)

**依據**:跨套件規格〈輸入參數之檢測機制〉§3.2〈統計類例外〉(主控 2026-11-28 定):彙總、分布、擬合、移動平均函數,資料陣列之元素逐一依 `isenum` 判定,非有效者(含標記字串、`null`、`undefined`、布林、物件、`NaN`、`±Infinity`)**不入計算、不使入口失敗**(M3 之擴充);迴歸之點對任一座標非有效則整點不計入;遞推型(EMA)該點不入遞推、輸出沿用前值,首個有效點為種子;有效元素不足(0 個,或該擬合所需之最少點數)時依各函數之無可用數值通道失敗(回 `null`/`[]` 或 reject,依各函數之 JSDoc);須於 JSDoc 與帳本載明;`arrCount` 屬類別計次,不在此列.全部無效/空陣列之通道維持下表現況(主控 2026-11-28 裁示,不改為 throw).

**規則**:資料陣列內不屬有效數字(wsemi `isenum` 為 false:非數值、標記字串、`null`、`undefined`、布林、`NaN`、`±Infinity`、物件、陣列、包裝物件、`BigInt`、`'0x10'`、下溢字串)之元素不入計算,**不使入口失敗**:彙總與分布類不計入個數與計算;迴歸類任一座標無效(`regPower` 另須座標大於 0)則整點不計入;移動平均之 PMA/SMA 不計入視窗、EMA 不入遞推(R3 S27、S28).全部無效時依各函數之無可用數值通道(下表,已寫入各函數 JSDoc 之 `@returns`).數字字串依 `isenum` 轉數值後使用.`regMpLine` 透傳第三方、不過濾元素,不在本例外之略過範圍(JSDoc 已載明).

**現況表**(2026-11-28 實測,18 種無效元素各插入於有效陣列中段,結果與只含有效值者逐位相同者記「略過」;探測以 `isenum` 為準;第二輪修正後 `regPower`、`arrNormHist`、`arrLogNormHist`、EMA 之列已更新):

| 函數 | 無效元素 | 全部無效 | 空陣列 | 非陣列 |
|---|---|---|---|---|
| `arrAverage`、`arrStd`、`arrQuartile`、`arrGeometricAverage`、`arrGeometricStd`、`arrQuantile7` | 略過 | `null` | `null` | `null` |
| `arrAverageWithNormCI`、`arrAverageWithLogNormCI`、`arrNormInv`、`arrLogNormInv`、`arrGammaFit`、`arrGammaHist`、`arrGammaInv` | 略過 | reject `no effective data` | reject `arr is not an effective array` | reject `arr is not an array` |
| `arrNormHist`、`arrLogNormHist` | 略過 | reject `no effective data`(第二輪修正;修前外洩內部 `TypeError` 訊息 `Cannot read properties of null (reading 'bins')`;`arrLogNormHist` 另於有效數字皆不大於 0 時亦 reject `no effective data`,修前為 `arr is not an effective array`) | reject `arr is not an effective array` | reject `arr is not an array` |
| `bin` | 略過 | `[]` | `[]` | `[]` |
| `histGen` | 略過 | `null` | `null` | `null` |
| `arrCount`(類別計次,非數值計算) | 數字、數字字串與標記字串(含 `±Infinity`、`'0x10'`)各為一類別(R3 S23);`null`、`undefined`、布林、`NaN`、物件、陣列略過 | 僅含被略過者(如 `[null, true, NaN, {}]`)回 `[]`;含字串或 `±Infinity` 者為類別而非空 | `[]` | `[]` |
| `regLine`、`regPoly` | 整列為無效、任一座標無效皆略過該點(含只有一個空值元素如 `[null]`、`[undefined]`、`['']`、`[{}]`、`[[]]`) | throw/reject `no effective data` | throw/reject `arr is not an effective array` | 同左 |
| `regPower` | 略過整點(第二輪修正,R3 S29;修前擬合之 log 陣列取自未過濾之原陣列,`true`、`'0x10'`、`[7]`、包裝物件之座標被當 `1`、`16`、`7` 計入擬合,`b` 由 0.993 變 0.35~0.69,整列為 `null`/`undefined` 拋 `TypeError`) | throw/reject `no effective data` | 同 `regLine` | 同左 |
| `regMpLine` | 不過濾(透傳第三方):`null`、`'abc'`、`'-'`、布林、數字字串 `'3'` 拋 `Input data contains non-numeric values`;`NaN`、`±Infinity` 靜默得全 `NaN` 係數(R3 S26) | 第三方之錯誤訊息或 `NaN` 係數 | throw/reject `matX is not an effective array` | 同左 |
| `arrMovingAverage`(PMA、SMA) | 視窗內略過;視窗內無有效值時該點為 `null`(`arrAverage` 之結果) | 全為 `null` | `[]` | `[]` |
| `arrMovingAverage`(EMA) | 無效點不入遞推:已有種子則沿用前一點;第一個有效點為種子,其前之點(含首點無效者)為 `null`(R3 S27、S28) | 全為 `null` | `[]` | `[]` |
| `clusterPropCI`(R15) | 略過(缺值之群,計入 `nSkip`);有效數字不在 [0, 1] 與不合之 `{ hit, n }` 拋錯 | 界皆 NaN(`k` 0) | 界皆 NaN | throw `invalid data: must be an array` |

**與〈輸入參數之檢測機制〉之關係**:原差距三項之處置——①全部無效或空陣列之通道:維持回 `null`/`[]`/reject(不改為 Q3-a 之 throw;規格〈統計類例外〉已載「依各函數之無可用數值通道」);②迴歸類(規格 §3.7 屬 N2):以〈統計類例外〉為準,略過整點(`regPower` 已與其他迴歸一致);③失敗訊息格式(V19)與非陣列之處置:不在本例外,維持現況(`arr is not an array` 等固定字串,不回顯值).其餘登記於規格之項目:`arrQuantile7` 對無效 `ratio` 回 `null`(R5,與 `arrQuartile` 一致).

**測試**(指令:`npx mocha --no-parallel test/<檔>.test.mjs --timeout 180000`,全套 `npm test`):

| 規則內容 | 測試檔 |
|---|---|
| `regPower` 點對任一座標非有效(24 種無效值 × x/y/整列/雙座標/缺 y × 3 個位置,同步與非同步)則整點不計入,結果與只含有效點者逐位相同(含 `calcR2`、`interpX`);獨立期望值(log 空間最小平方,不呼叫 `regPower`/`regLine`);鑑別前提斷言(無效座標被計入時 `b` 之差大於 0.01);數字字串座標為有效;不大於 0 之座標不計入(含 `calcR2`);全無效之通道不變;整列 `null`/`undefined` 不拋 `TypeError` | `test/regPowerInvalidPoint.test.mjs` |
| `arrNormHist`、`arrLogNormHist` 全部元素無效(7 組)與有給 `opt` 時 reject 固定字串 `no effective data`、與 `arrGammaHist`/`arrNormInv` 通道一致、非陣列/空陣列處置不變、有效元素充足時不受影響;`arrLogNormHist` 有有效數字但皆不大於 0 時 reject `no effective data`,只有 1 個正數時不被誤擋 | `test/arrNormHistNoData.test.mjs` |
| EMA(R3 S27、S28) | `test/arrMovingAverageEma.test.mjs` |
| `±Infinity` 與非數值同處置(R3) | `test/nonFinite.test.mjs` |

**盤點指令**(重跑現況表):對各函數於「有效陣列中段插入單一無效元素」比對「只含有效值者之結果」,無效元素取上列 18 種(另加布林、`Date`、`Symbol`、`BigInt` 等);彙總類(`arrAverage` 等,含 `null`、布林、物件)之元素種類以 `test/unit-invalidElem.test.mjs`(逐種類:標記字串、`null`、布林、物件、`NaN`、±Infinity,各插於開頭、中間、結尾;期望值為獨立算式;全為該類時之通道逐字;含 `regMpLine` 透傳之現況)為證.

## R5 第 7 型分位數之單一擁有者

**規則**:第 7 型分位數(R `quantile` 之 type=7、numpy `quantile` 之 linear)由 `src/arrQuantile7.mjs` 之 `arrQuantile7(arr, ratio)` 單一擁有,使用端不自寫.定義:有限數值排序後取位置 `h = (n-1) * ratio`,於 `x[⌊h⌋]` 與 `x[⌊h⌋+1]` 間線性內插,`h` 為整數時即 `x[h]`.契約:①只取有限數值(`isenum`,同 R3);②`arr` 非陣列、空陣列、無有效數字、`ratio` 非有效數字或不在 0 至 1(含端點)→ 回 `null`,不丟錯(同 `arrQuartile`);③`h` 與整數相差在 `4 * Number.EPSILON * max(1, h)` 內者視為整數(浮點乘積誤差:`n=101`、`ratio=k/100` 時有 8 個 `k` 之 `100*(k/100)` 不等於 `k`);④相鄰兩點之差溢位(如 `-1.7e308` 與 `1.7e308`)時改以加權平均,使有限輸入之結果恆為有限;⑤不改動輸入陣列.

**與既有者之界線**(不合併):`arrQuartile` 為母體分位數(位置 `n*p` 非整數取 `x[ceil(n*p)-1]`,R1 釘住);透傳之 `simpleStatistics.quantile`(8.0.0 起即 type 7)不過濾非有限值、空輸入與超出範圍丟錯、不收數字字串,不具上列契約,故另立 `arrQuantile7`.

**盤點指令**(Grep 工具):`quantile7|quantile\(` 於 `src/`,第 7 型之實作僅限 `src/arrQuantile7.mjs`(`arrQuartile.mjs` 之 `quantileSorted` 為母體分位數,`jStat.mjs` 之 `emquantile` 為另一估計法).

**測試**(指令:`npx mocha --no-parallel test/arrQuantile7.test.mjs --timeout 180000`):

| 規則內容 | 測試 |
|---|---|
| 手算例(`[1,2,3,4]`、10 筆與 11 筆樣本之 0.25、0.5、0.75,單點、兩點、重複值、字典序陷阱)與 `arrQuartile` 之差異 | `手算例` 段 |
| 無效元素 28 種 × 7 個 ratio × 開頭/中間/結尾,與只含有效值者逐位相同;數字字串;全無效回 `null` | `只取有限數值` 段 |
| 非陣列、空陣列、27 種無效 ratio 回 `null`;ratio 為 `0`、`1`、`-0`、數字字串;不改輸入;極大值溢位;次正規數 | `邊界與無效輸入` 段 |
| `n=101`、`ratio=k/100` 等 `h` 為整數時恰為 `x[h]`(含前提斷言:確有浮點乘積不等於整數者);不得把真實小數位置吸附為整數 | `h為整數` 段 |
| 獨立期望值:BigInt 精確有理數(整數資料,`ratio=k/D`)、依賴 `simple-statistics` 之 `quantile`(type 7)隨機對拍、性質(單調、界內、順序無關、平移與縮放等變) | `對拍` 段 |
| 具名匯出 | `匯出` 段 |

## R15 群集層級之比例信賴區間(`clusterPropCI`)

2026-12-04 收入(使用端之一般統計計算;〈函數歸屬與數值計算來源〉一).適用於「同一群內之各量非獨立(如共用同一組對齊而同時命中)、群與群之間才獨立」之比例,以群為獨立單位.

**定義**:
- 各群之比例 p_1 … p_k(元素為 0 至 1 之比例,或一般物件 `{ hit, n }` 之 hit ÷ n);平均 m = Σ p ÷ k(各群等權,不依群內之量數加權、不合併為總命中 ÷ 總量數).
- t 區間:m ± t × s ÷ √k,s 為樣本標準差(n − 1;simple-statistics `sampleStandardDeviation`),t 為自由度 k − 1 之 (1 + level) ÷ 2 分位(jStat `studentt.inv`,經 `src/jStat.mjs`;同 `studentTInv` 所用);常態近似,不夾值(界可在 [0, 1] 外).
- 群集自助法(百分位法):重抽 k 群(可重複;simple-statistics `sampleWithReplacement`,索引 floor(u × k))`opt.count` 次(預設 20000),各取平均(simple-statistics `mean`),取 (1 − level) ÷ 2 與 (1 + level) ÷ 2 之第 7 型分位(本套件之 `arrQuantile7`,R5);界不出各群之比例之範圍.捨入之處置:平均與各次重抽之平均夾回各群之比例之 [最小, 最大](總和之捨入可使 0.2 三個得 0.20000000000000004),全同者 sd 取 0;t 分位以下尾 −inv((1 − level) ÷ 2) 求之(level 近 1 時 (1 + level) ÷ 2 捨入成 1 而得 `Infinity`,全同者遂得 `NaN`).
- lo = max(t 下界, 自助法下界)、hi = min(t 上界, 自助法上界)(兩區間之交集):判定「比例不超過 c」以 lo <= c、「不低於 c」以 hi >= c,皆取兩法中較嚴者.
- 元素之處置:一般物件為 `{ hit, n }`(n 為正整數、hit 為 0 至 n 之整數,數字字串亦可;不合即拋錯,訊息帶索引);其餘元素依 `isenum`(經 `core/check.mjs` 之 `toNum`):有效數字須在 [0, 1](否則拋錯),非有效數字(含陣列、非一般物件、已撤銷之 Proxy)為缺值之群,不計入(`nSkip`;統計類例外,R4);讀元素拋錯者拋 `invalid data[i]: must be a readable value`.有效之群少於 2 時 t 與自助法之界皆 NaN(k 為 1 時 `mean` 為該比例).
- opt:`level`(0 至 1 不含端點,預設 0.95)、`count`(1 至 1e7 之整數)、`seed`(0 至 4294967295)、`rng`(自給之 [0, 1) 函數,與 seed 擇一;回傳值逐一檢查)皆為嚴格鍵(檢驗設計與可重現性,R11 之分類);opt 非一般物件拋 `invalid opt: must be a readable object`.
- 亂數源:可播種之均勻亂數歸 wsemi(套件主控之裁定),預設用 wsemi `pseudoRandom`.相依下限 `wsemi ^1.9.100`(2026-12-04):1.9.99 以前之 `pseudoRandom` 非 MT19937 且品質有缺陷(k = 4 之自助分布重抽 20 萬次,100 個種子中 80 個之累積機率偏差超過 4 σ;1.9.100 者 0 個),不得降回.凡斷言統計性質之案以測試自給之亂數源(`test/tools/refRng.mjs`)經 `opt.rng` 傳入(驗被測函數而非亂數源),預設亂數源之接線以「同一亂數源之定義式」逐位比對;1.9.100 之序列於原序列與 80 條種子位移下 8 檔 180 案、校準檔 20 條位移下皆綠.

**外部套件查核(R12 之格式;2026-12-04,版本同 R12)**:

| 部分 | simple-statistics | jstat | 本套件既有 | 採用 |
|---|---|---|---|---|
| 平均、樣本標準差 | `mean`(補償加總)、`sampleStandardDeviation` | `mean`、`stdev(arr, true)` | `arrAverage`、`arrStd`(過濾無效、回 null) | **外部**:simple-statistics |
| t 分位 | 無 | `studentt.inv` | `studentTInv`(回 Promise;同一 jStat 函數) | **外部**:jStat `studentt.inv`(經 `src/jStat.mjs`;本函數為同步) |
| 自助法之重抽 | `sampleWithReplacement(x, n, randomSource)`(可給亂數源) | 無可播種之重抽 | — | **外部**:`sampleWithReplacement`;亂數源為 wsemi `pseudoRandom` 或 `opt.rng` |
| 分位 | `quantileSorted`(type 7,不過濾) | `percentile` | `arrQuantile7`(type 7,R5) | 本套件之 `arrQuantile7` |
| t 與自助法之組合、元素之讀取 | 無 | 無 | `core/check.mjs` 之讀取與訊息 | 自寫(組合為兩行之定義式) |

**同類函數之現有落點查核**:`arrAverageWithNormCI`(平均之 t 區間)可求 t 之部分,但未採用:回 Promise,本函數為同步;t 之部分為一行之定義式,直接用 jStat 之分位(與 `studentTInv` 同一函數).其雙尾模式之 p 語意缺陷(先前以 `p ÷ 2` 取分位)由 R16 於同日修正.

**使用端之計算之對拍(2026-12-04;合成之 300 組,10 群 × 每群 20 量;以其線性同餘之亂數源為 `opt.rng`)**:自助法之下界 219 / 300 逐位相同、其餘差至多 2.8e-17(使用端為依序加總之平均,本套件為補償加總;第 7 型分位與使用端之「排序後第 floor(0.025 B) 個」於此類離散之平均無差);t 之下界差至多 2.3e-6(使用端之 t 係數取四位小數之 2.2622);判定用之下界差至多 2.8e-17,「下界 <= 5%」之判定 300 / 300 相同.

**已知限制**:k 小時兩法皆粗(k = 10 時 t 之係數約 2.26),只抓得到嚴重之偏離;百分位之自助法於 k 小時偏窄(未乘 √(k ÷ (k − 1))),t 法於比例接近 0 或 1 時偏離常態,故取交集;各群等權之平均於群內之量數差異大時不是合併之比例.

**測試**:`test/unit-clusterPropCI.test.mjs`(t 之分位對 t 分布表〔自由度 1、2、9、29;雙尾 95%、90%〕、平均與樣本標準差之定義式;自助法對同一亂數源之定義式〔seed 與 rng、非整數位置之內插〕;小 k〔4^4 種重抽〕之窮舉精確分布;交集之兩方向皆有案〔前提斷言〕;全同、1 群、0 群、缺值之群〔15 種非有效元素〕、`{ hit, n }` 與數字字串、群內量數不等之等權;可重現;輸入之檢查與 K9、不可讀之陣列、存取器;匯出).變異 20 項皆殺(鏡像上).指令:`npx mocha --no-parallel test/unit-clusterPropCI.test.mjs --timeout 180000`.

## R16 平均之 t 信賴界之雙尾模式之 p(`arrAverageWithNormCI`、`arrAverageWithLogNormCI`)

**規則**:三種模式之 `p` 皆為信賴水準.`'two-tailed'` 回傳 `[下界, 上界]` = 平均 ∓ t((1 + p) ÷ 2, n − 1) × s ÷ √n(s 為樣本標準差 n − 1;t 經 `studentTInv`);`'upper-tail'`、`'lower-tail'` 回傳 平均 ± t(p, n − 1) × s ÷ √n(不變).故雙尾之信賴水準 p 之兩界逐位等於單尾之信賴水準 (1 + p) ÷ 2 之下界與上界;p 為 0 時兩界皆為平均,p 為 1 時為 [-Infinity, Infinity](對數常態版為 [0, Infinity]).`arrAverageWithLogNormCI` 取 log 後交 `arrAverageWithNormCI` 再取 exp,隨之修正,本身之程式不改.

**緣由**:修前雙尾以 `studentTInv(n, p ÷ 2)` 取分位:JSDoc 所稱之信賴水準 p = 0.95 得 t(0.475) ≈ −0.06,回傳約 5% 之窄區間且 `[上界, 下界]`(JSDoc 之範例 `[33.49, 32.87]`;同資料之 95% 區間為 [22.52, 43.85]);只有給 p = α(0.05)才得 95% 區間,而單尾模式之 p 為信賴水準,同一參數兩種語意.2026-12-04 主控裁定另案修正.

**兩案之比較**(擇 A):

| | A 改行為(雙尾取 (1 + p) ÷ 2、回傳 [下界, 上界]) | B 改文件以符合現行(雙尾之 p 寫為 α、回傳寫為 [上界, 下界]) |
|---|---|---|
| 與 JSDoc 既有之語意(「信賴水準」)| 相符(三種模式同一語意) | 雙尾與單尾之 p 語意相反,須於同一參數寫兩種意思 |
| 與 `studentTInv`、`arrAverageWithNormCI` 單尾、統計慣例(R `t.test` 之 `conf.level`、Excel `CONFIDENCE.T` 之 alpha 另為參數)之一致 | 一致(信賴水準) | 不一致;且回傳之上界在前,與區間之慣例相反 |
| 既有呼叫之影響 | 以 0.95 呼叫者(依文件)之結果由無意義變為正確;以 α 呼叫者(依現行)須改 1 − α 並對調讀取 | 無數值改變;依文件以 0.95 呼叫者之錯誤持續 |
| 使用端盤點(2026-12-04;使用端與主控端之各自有套件之 `src`) | 無呼叫(只有本套件之定義、`arrAverageWithLogNormCI` 之內部呼叫與索引之轉匯出) | 同左 |
| 安全性 | 破壞性變更,但無已知之呼叫端;遷移規則為一行(p → 1 − p、對調) | 不改程式,但保留易誤用之介面(依文件呼叫得 5% 區間而無任何訊息) |

**破壞性變更**(2026-12-04,主控裁定;先前之雙尾之結果依文件之語意為錯值,盤點無使用端):
1. `arrAverageWithNormCI`、`arrAverageWithLogNormCI` 之 `'two-tailed'`(含未給 `mode`):回傳由 `[平均 − t(p ÷ 2) s ÷ √n, 平均 + t(p ÷ 2) s ÷ √n]`(p < 1 時為 [上界, 下界])改為 `[平均 − t((1 + p) ÷ 2) s ÷ √n, 平均 + t((1 + p) ÷ 2) s ÷ √n]`(下界在前).
2. 遷移:修前以 p = α 取得雙尾區間者改給 1 − α,並以 `[下界, 上界]` 讀取;新值與修前之兩值對調後相同(t 分位之對稱,實測差 < 1e-12).修前以 0.95 等信賴水準呼叫者無須改動(結果由約 5% 之窄區間變為 95% 區間).
3. `'upper-tail'`、`'lower-tail'` 逐位不變;p 之檢查與拒收訊息不變.
4. 雙尾之分位為 `Infinity`(p 為 1,或 (1 + p) ÷ 2 捨入為 1)時半寬取 `Infinity`,資料全同(s 為 0)亦得 [−Infinity, Infinity],不得為 `NaN`.單尾亦同(2026-12-04):分位為 ±Infinity(p 為 0 或 1)時回傳該方向之 ±Infinity(對數常態版取 exp 得 0 或 Infinity),全同資料不得得 `NaN`;實作為單一半寬函數(分位非有限時取分位本身)供三種模式.

**測試**:`test/unit-averageCI.test.mjs`(R `t.test` 之睡眠資料之 95% 區間、t 分布表〔自由度 4、10;雙尾與單尾〕、雙尾 = 單尾之 (1 + p) ÷ 2 之兩界〔逐位〕、下界 < 上界且隨 p 變寬、p 為 0 與 1、遷移〔修前之值對調〕、對數常態版〔= exp,睡眠資料之 exp〕);`test/arrAverageWithNormCI.test.mjs`、`test/arrAverageWithLogNormCI.test.mjs` 之雙尾之 6 案之期望值改為修正後(修前之值為現狀之指紋,依文件之語意為錯值).修前紅:新測試 5 紅 1 綠(綠者為單尾不變之案),既有兩檔各 6 紅 13 綠;變異 8 項(回到 p ÷ 2、取 p、取 1 − p ÷ 2、對調、√(n − 1)、單尾改分位、對數常態不取 exp、對數常態對調)皆殺.指令:`npx mocha --no-parallel test/unit-averageCI.test.mjs test/arrAverageWithNormCI.test.mjs test/arrAverageWithLogNormCI.test.mjs --timeout 180000`.

## R17 決定口徑之鍵與整數參數一律嚴格(K3 之例外;2026-12-04,第 873 項,Gitea #279;原編號 R13)

**規則**:決定輸出口徑(算的是什麼量、取哪些資料、回傳幾個)之 opt 鍵與帶預設之位置參數,不是調校值;依跨套件規格〈輸入參數之檢測機制〉K3 之例外(決定資料口徑者給了而無效即拒):`undefined`、`null` 為未給(用預設);給了而無效即失敗(固定訊息 V19,依函數原有之通道:同步丟錯,Promise 類 reject),不退回預設.整數類以 wsemi `iseint`(經 `getOptReader` 之 `rd.strictInt`)判定:十進位之安全整數或其數字字串(R-NUM-INPUT-01),`'0x10'`、`Infinity`、`1e300`、`2**53`、小數、布林、陣列、包裝物件皆無效(**不用** `ispint`/`isp0int`:其收 `Infinity`、`'0x10'`).讀 opt 者經 `getOptReader`(只讀自有屬性、每鍵讀一次;Proxy 之 `get` 陷阱不被諮詢),opt 非一般物件失敗 `invalid opt: must be a readable object`(V4).

**全集**(盤點:Grep `get\(opt|rd(\.strict|\.strictInt|\.int)?\(|ispint|isp0int|cint\(` 於 `src/`;新增決定口徑之鍵須登入本表):

| 函數 | 鍵或參數 | 種類(下限) | 預設 | 失敗訊息之種類描述 |
|---|---|---|---|---|
| `rollingRank` | `window` | 整數 >= 1 | 180 | `a positive integer` |
| `rollingCorr`、`rollingCorrMean` | `window` | 整數 >= 2 | 42 | `an integer of at least 2` |
| `rollingResid`(R19) | `window` | 整數 >= 2 | 180 | `an integer of at least 2` |
| `rollingResid`(R19) | `calcFit` | 布林(`true`/`false`) | `false` | `a boolean` |
| `arrMovingAverage` | `mode` | `'PMA'`/`'SMA'`/`'EMA'`(`rd.strictEnum`) | `'PMA'` | `one of 'PMA', 'SMA', 'EMA'` |
| `rollingRank` | `ties` | `'half'`/`'strict'`(`rd.strictEnum`) | `'half'` | `one of 'half', 'strict'` |
| `arrMovingAverage`(PMA) | `selectCountHalf` | 整數 >= 0 | 2 | `a non-negative integer` |
| `arrMovingAverage`(SMA、EMA) | `selectCountHalf` | 整數 >= 1 | 2 | `a positive integer` |
| `arrMovingAverage` | `selectCount` | 整數 >= 1 | 未給 | `a positive integer` |
| `segmentKnots` | `lambda` | `isenum` >= 0 | 0 | `a non-negative number` |
| `fitGradeProbs` | `minCount` | 整數 >= 0 | 30 | `a non-negative integer` |
| `regLine`、`regPoly`、`regMpLine` | `useRegIntercept` | 布林(`true`/`false`) | `true` | `a boolean` |
| `regPoly` | `degree`(必須參數) | 整數 >= 1 | — | `invalid degree: must be a positive integer`(R18) |
| `bin` | `n`(位置參數) | 整數 1 ~ 4294967295 | 30 | `invalid n: must be a positive integer` |
| `histGen`、`arrNormHist`、`arrLogNormHist`、`arrGammaHist` | `n`、`nCurve` | 整數 1 ~ 4294967295 | 30、100 | `a positive integer` |
| `arrGammaFit`、`arrGammaInv` | `n` | 整數 1 ~ 4294967295 | 30 | `a positive integer` |
| `studentTInv` | `n`(必須參數) | 整數 >= 2 | — | `invalid n: must be an integer of at least 2`(R18) |
| `studentTInv` | `p`(位置參數) | `isenum` 之 `ratio` | 0.95 | `invalid p: must be a number from 0 to 1` |
| `arrQuartile`、`arrNormInv`、`arrLogNormInv`、`arrGammaInv`(`ratio`);`arrAverageWithNormCI`、`arrAverageWithLogNormCI`(`p`) | 必須參數 | `isenum` 之 `ratio` | — | `arrQuartile` 回 `null`;其餘 `invalid ratio` / `invalid p: must be a number from 0 to 1` |
| `sampleRandom` | `num` | 整數 >= 1 | 1 | `a positive integer` |
| `sampleRandom` | `low`、`up` | 有效數字,或 `low: -Infinity`、`up: Infinity`(R3 S22) | 無界 | `a number` |
| `sampleRandom` | 分布參數(必須參數,下表) | `isenum` 且在定義域內 | — | `invalid opt.<鍵>: must be a number` / `a positive number` / `a non-negative number` |
| `shrinkMean`、`poolByGroup`(R22) | `c` | `isenum` >= 0 | 5 | `a non-negative number` |
| `poolByGroup`(R22) | `K`(必須參數) | 整數 >= 1 | — | `invalid K: must be a positive integer` |
| `blockSumTest`(R25) | `lens`(必須參數) | 相異之整數 >= 1,非空 | — | `invalid lens: must be a non-empty array of distinct positive integers`;元素 `invalid lens[i]: must be a positive integer` / `different from the other elements of lens` |
| `blockSumTest`(R25) | `minBlock`、`minActive` | 整數 >= 2、>= 0 | 2、0 | `an integer not less than 2`、`a non-negative integer` |
| `signFlipMaxZ`(R26) | `len`(必須參數) | 整數 >= 1 | — | `invalid len: must be a positive integer` |
| `signFlipMaxZ`(R26) | `count` | 整數 1 ~ 10000000 | 1000 | `an integer from 1 to 10000000` |
| `signFlipMaxZ`(R26) | `step` | 整數 1 ~ len − 1 | 未給 | `a positive integer less than len` |

- **個數類之上限**(2026-12-25):組數與曲線點數以 `rd.strictInt(…, { use: 'count', min: 1 }, …)`(位置參數為 `iseint(v, { use: 'count', min: 1 })`)判定,上限 4294967295(陣列長度之上限);逾者於配置組或曲線之前即失敗(`arrGammaHist` 之 `nCurve` 於擬合之後才檢查),訊息文字不變.
- **列舉鍵**一律用 `rd.strictEnum(鍵, 預設, 可用值)`,不以 `rd.strict` 自寫比對與描述(由 `test/unit-strictOpt.test.mjs` 掃描 `src/`).
- **SMA／EMA 之下限為 1**(第 873 項自定;主控認可):0 點之 SMA 除末點外全為 `null`、期數 0 之 EMA 權重 `alpha = 2` 使序列震盪,皆無意義.PMA 之 0 為只取當前點,有效.
- **給了就檢測、與 mode 無關**(K3):`selectCount` 於 SMA／EMA、`selectCountHalf` 於給了 `selectCount` 之 PMA、`histGen` 給 `dx` 時之 `n`,雖不使用,給了而無效仍失敗.
- **檢查順序**:`arrMovingAverage`、`histGen`、`arrGammaFit`、`arrGammaInv` 先檢 opt 再檢資料;`arrNormHist`、`arrLogNormHist`、`arrGammaHist` 先檢 `arr` 再經 `histGen`(`arrGammaFit`)檢 opt;`rolling*` 與 `segmentKnots`、`fitGradeProbs` 沿既有順序先檢資料;`shrinkMean`、`poolByGroup` 先檢位置參數再讀 opt;迴歸三函數於擬合之前讀 `useRegIntercept`,失敗依 `useSync` 之通道.
- **內部推得之值不屬本條**:`histGen` 給 `dx` 時由 `dx` 推得之組數(非使用端輸入),分組規則見 R20(`sgud/rule/rulebook_hist.md`);組數超出 `rang` 之個數上限者沿用 `binBy`(不檢查;照舊回結果,不因 `bin` 收嚴而改拋錯).
- **不屬本條**:直方圖之 `dx`、`min`、`max` 與迴歸之 `interpX`(非有限或非數值視為未給,R3 之規定);`calcR2`、`useSync`(只改回傳之形,不改量);`arrGammaFit` 之 `shape0`、`scale0`(最佳化起點之調校值);已為嚴格之位移檢驗、分級、AUC 等之鍵(R11);其他必須參數(原已拋錯).
- **`sampleRandom` 之分布參數與定義域**(2026-12-22,st1036;每鍵必給,讀取順序即 jStat `sample` 之引數順序;參數化以 jStat 之 `pdf`/`mean` 核對;修前收 `NaN`、`±Infinity`、定義域外之值而回錯值;缺漏或非數字者修前 reject 字串 `opt.<鍵> is not a number`,現拋 Error〔與 `num`、`low`、`up` 同通道,README 破壞性變更〕):

  | 名稱 | 鍵(定義域) | jStat 參數化備註 |
  |---|---|---|
  | `beta` | `alpha`>0、`beta`>0 | |
  | `centralF` | `df1`>0、`df2`>0 | |
  | `cauchy` | `local` 任意、`scale`>0 | |
  | `chisquare`、`studentt` | `dof`>0 | |
  | `exponential` | `rate`>0 | 率(平均 1/rate) |
  | `gamma`、`invgamma` | `shape`>0、`scale`>0 | 尺度(gamma 平均 shape×scale);invgamma 為 scale ÷ gamma(shape,1) |
  | `kumaraswamy` | `alpha`>0、`beta`>0 | jStat 無抽樣器,於 `src/jStat.mjs` 以 `uniform.sample(0, 1)` 代入 `kumaraswamy.inv`(2026-12-23,gf1481) |
  | `lognormal`、`normal` | `mu` 任意、`sigma`>=0 | 對數尺度／一般之平均與標準差;`sigma` 0 回定值 |
  | `weibull` | `scale`>0、`shape`>0 | 順序為 (尺度, 形狀) |
  | `uniform`、`arcsine` | `a`<`b` | 不符:`invalid opt.b: must be greater than opt.a` |
  | `poisson` | `l`>0 | 抽樣器以 `this` 取用內部方法,包裝須由 `jStat.poisson` 呼叫、不可只取出方法(2026-12-23,gf1481);`l`>=10 直接用 `Math.random`,不受 `jStat.setRandom` 控制 |
  | `triangular` | `a`<`b`、`a`<=`c`<=`b` | `c` 為眾數;不符:`invalid opt.c: must be a number from opt.a to opt.b` |

  `pareto`、`tukey`、`binomial`、`negbin`、`hypgeom` 無抽樣方法,reject `invalid <name>.sample`(不屬本表).
- **抽樣範圍與上限**(2026-12-22,st1036):給了 `low`、`up` 者依序抽取、超出即捨,每個樣本至多 1,000,000 次,仍抽不到失敗 `invalid opt.low, opt.up: no sample found within the range`(迴圈,不遞迴);抽取順序與 jStat 直接抽樣相同.最壞耗時(各分布 1,000,000 次)實測約 0.05~0.25 秒(兩次量測).
- **非有限樣本**(2026-12-23,gf1481):任一次抽得 `NaN`、`±Infinity` 即失敗 `invalid sample: must be a finite number`,不重抽(重抽會使分布偏掉),有無 `low`、`up` 皆同;判定在範圍比較之前(`NaN` 會通過 `low`、`up` 之比較).測試 `test/unit-sampleDist.test.mjs`(另含 `poisson` 之平均、變異、卡方,`kumaraswamy` 之 Kolmogorov–Smirnov).
- **反函數於 0 與 1**(2026-12-22,st1036):`arrNormInv` 回 `-Infinity`、`Infinity`,`arrLogNormInv` 回 `0`、`Infinity`,`arrGammaInv` 回 `0`、`Infinity`(jStat 之 `erfcinv`、`gammapinv` 以有限值代替無窮大,故於套件內明給);`studentTInv` 之 `∓Infinity` 由 jStat 原生.中間值仍取 jStat.
- **讀取之收斂**(2026-12-22,st1036;行為不變,除 `opt.debug: true` 時無效鍵多出警告):寬鬆數值鍵用 `rd.num`、布林用 `rd(鍵, false, isbol, …)`、嚴格非整數用 `rd.strictNum`、函數判定用 `isfun`、布林判定用 `isbol`、資料陣列非空用 `isarr1`;取大於 0 之有限數值用 `_arrFilterByEPnum`.盤點:Grep `rd\.read\(` 於 `src/` 恰 2 列(`src/core/check.mjs` 之共用檢查器、`src/regMpLine.mjs` 之 `interpX` 陣列);`Number\(rd\.strict` 於 `src/` 須 0 列(2026-12-22 實跑 2 列、0 列).wsemi 讀取器之轉值將 `-0` 轉為 `0`,故 `-0` 之輸入於結果回顯處得 `0`,`regPower` 之冪次為負奇數而 `interpX: -0` 者 `interpY` 由 `-Infinity` 變 `Infinity`(其餘計算值不變;README 破壞性變更;是否保留 `-0` 待裁).
- **破壞性變更**(2026-12-04):上表之無效值由改用預設、忽略或當真值(`Infinity`、`1e300`、`'0x10'`)改為失敗;上列函數(`getOptReader` 讀者)之 opt 非一般物件改為失敗;`arrMovingAverage` 之 `selectCount` 非正整數由沿用 `selectCountHalf` 改為失敗(取代 Gitea #124 建議案之「非正整數視為未給」;遷移:不要給該鍵或給正整數);SMA／EMA 之 `selectCountHalf: 0` 改為失敗;`studentTInv` 之 `p` 無效由用 0.95 改為失敗.README〈Breaking changes〉已載.下游盤點(2026-12-04):各自有套件之呼叫點無一傳入上列之無效值.
- **測試(分布參數、抽樣範圍、機率類參數、反函數)**:`test/unit-distParams.test.mjs`(每分布每鍵 × 非有效值與定義域界值、跨鍵關係、數字字串、抽取順序、上限恰為 1,000,000)、`test/unit-probParams.test.mjs`(機率類無效值、0/1 極限、單調/對稱/回代、`shape0`/`scale0`、迴歸資料陣列、收斂鍵之 debug 警告;回代用 `test/tools/independentCdf.mjs`,容差 1e-12 絕對機率).
- **測試**:`test/unit-windowOpt.test.mjs`(視窗／期數之鍵:無效值全表、下限、數字字串同結果、`undefined`/`null`、預設值、讀取拋錯、訊息不含值、檢查順序)、`test/unit-strictOpt.test.mjs`(其餘各鍵與整數參數)、`test/unit-seriesInput.test.mjs`(嚴格鍵 32 個)、`test/arrMovingAverageSelectCount.test.mjs`、`test/unit-shrinkMean.test.mjs`(`opt.c`).指令:`npx mocha --no-parallel test/unit-windowOpt.test.mjs test/unit-strictOpt.test.mjs --timeout 180000`.

## R18 opt 之讀取與固定訊息(V4、K9;2026-12-04,第 873 項,Gitea #279)

**規則**(跨套件規格〈輸入參數之檢測機制〉):
- 讀 opt 一律經 wsemi `getOptReader`(只讀一般物件之自有屬性、每鍵一次;Proxy 之 `get` 陷阱不被諮詢);不得以 `lodash-es/get` 直接讀使用端之 opt.
- opt 給了而非一般物件或不可讀(已撤銷之 Proxy、`getPrototypeOf` 陷阱):寬鬆鍵視為未給;有嚴格鍵之函數拒 `invalid opt: must be a readable object`(依原失敗通道);鍵讀取拋錯:寬鬆鍵視為未給、嚴格鍵拒 `invalid opt.<鍵>: …`;讀取時拋出之訊息不得外洩.`sampleRandom` 之分布參數(必須參數)讀取拋錯拒其固定訊息.
- 錯誤訊息只含程式常數(參數名、索引、種類),不含傳入之值,亦不含由資料推得之值.

**全集**(盤點:Grep `get\(opt|\$\{[^}]*\}` 於 `src/`;收 opt 之匯出函數由測試之盤點守門列舉):

| 函數 | 修前(違反 V4/K9) | 現況 |
|---|---|---|
| `regLine`、`regPoly`、`regMpLine`、`regPower` | 撤銷之 Proxy 同步拋 `TypeError`;鍵讀取拋錯外洩 | 經 `getOptReader` |
| `bin` | 同上 | 經 `getOptReader`(無嚴格鍵) |
| `histGen`(含 `arrNormHist`、`arrLogNormHist`、`arrGammaHist`)之 `dx`/`min`/`max`;`arrGammaFit` 之 `shape0`/`scale0`/`min`/`max`;`arrGammaInv` 之 `min`/`max` | 鍵讀取拋錯外洩 | 經同一讀者 |
| `sampleRandom` | 分布參數以 `get` 讀(撤銷之 Proxy 拋 `TypeError`) | 經讀者;不可讀或非一般物件之 opt 於入口拒 |
| 其餘 18 個收 opt 之匯出函數 | 原已合 | 不變 |
| 訊息:`studentTInv`、`regPoly`、`sampleRandom`、`arrAverageWithNormCI`、`arrAverageWithLogNormCI`、`arrNormInv`、`arrLogNormInv`、`arrGammaInv`、`arrGammaFit` | 回顯傳入值或推得值 | 固定字串(README〈Breaking changes〉列全) |

**破壞性變更**(2026-12-04):上列訊息改字;迴歸與 `bin`、`sampleRandom` 之不可讀 opt 由原始錯誤改為依 V4;`bin`、`regPower` 之非一般物件 opt 由讀其屬性改為視為未給(`regPower` 之類別實例 `useSync` 因而回 Promise).合法輸入之輸出不變(修前修後 3780 組對拍:只有訊息字串不同).

**測試**:`test/unit-optRead.test.mjs`(盤點守門〔簽章含 opt 之匯出函數須在表〕、撤銷與 `getPrototypeOf` 陷阱、各鍵讀取拋錯與 `get` 陷阱、自有屬性與寬鬆鍵照常生效、各固定訊息不含值、全同資料單尾).指令:`npx mocha --no-parallel test/unit-optRead.test.mjs --timeout 180000`.

## R21 函數不輸出 console(診斷輸出與遮罩規格 D2;2026-12-05,第 897 項③)

**規則**:`src/`(含 `core/`)之程式碼不得呼叫 `console`;失敗只經 reject / throw(固定字串),不另印傳入值或錯誤物件.

**盤點指令**(Grep 工具):`console` 於 `src/`,命中須全在註解(JSDoc 範例與被註解掉之行);由測試之掃描器自動判定.

**測試**:`test/unit-noConsole.test.mjs`(迴歸四函數之非同步失敗路徑不輸出且 reject 值不變;`src` 之掃描〔`test/tools/codeOnly.mjs` 去註解與字串後比對識別字,含別名、中括號、解構、字串中含 `//` 之自測;盲點寫在該檔檔頭〕).指令:`npx mocha --no-parallel test/unit-noConsole.test.mjs --timeout 180000`.
