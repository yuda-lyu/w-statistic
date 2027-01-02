# 規則帳本

本檔為套件設計與開發階段之規則帳本(藍圖),為要求程式碼須長成什麼樣,或由規格產出之測試(項目/說明/流程)有哪些,包含軸、單一擁有者、已知限制、破壞性變更紀錄,以及對應是哪些測試檔案或指令等,由agent自行編列、擴充與維護.當前已做到哪些記於`sgud/state/state.md`.過長時依類型拆為`rulebook_<類型>.md`,本檔只留索引.

**索引**(2026-12-03 起分冊):

| 檔 | 內容 | 條號 |
|---|---|---|
| `sgud/rule/rulebook.md`(本檔) | 第三方依賴、有限數值、統計類例外、第 7 型分位數、群集層級之比例信賴區間、平均之 t 信賴界之雙尾模式、決定口徑之鍵之嚴格性、opt 之讀取與固定訊息、不輸出 console、輸入於呼叫當下讀畢 | R1～R5、R15～R18、R21、R28〔2026-12-26 續拆:本檔現留 R1、R5、R15、R16、R21、R28;其餘見下列各列〕 |
| `sgud/rule/rulebook_input.md` | 統計量只取有限數值、資料陣列內之無效元素(統計類例外)、決定口徑之鍵與整數參數之嚴格性、opt 之讀取與固定訊息 | R3、R4、R17、R18 |
| `sgud/rule/rulebook_hist.md` | 直方圖給 `opt.dx` 時之分組、分組之首末端與恰在組界之值、密度與曲線 | R20、R24、R27 |
| `sgud/rule/rulebook_gamma.md` | Gamma 擬合之尺度不變量、起點與失敗、反函數 | R23 |
| `sgud/rule/rulebook_series.md` | 位置對齊之序列函數(類別例外、循環位移檢驗、分級、滾動、分段回歸、opt 之逐鍵分類、外部套件查核、扣除共變量之分層 AUC 增量、無訊號之合成面板、滾動最小平方直線之殘差、收縮平均與依群匯集、相依序列之總和之塊和檢定、整塊翻號之族內校正) | R6～R14、R19、R22、R25、R26〔2026-12-26 續拆:本檔現留 R6、R8、R11、R12、R22;其餘見下列各列〕 |
| `sgud/rule/rulebook_series_shift.md` | 循環位移檢驗、扣除共變量之分層 AUC 增量、無訊號之合成面板、塊和檢定、整塊翻號之族內校正 | R7、R13、R14、R25、R26 |
| `sgud/rule/rulebook_series_rolling.md` | 滾動位階與相關、分段線性回歸、滾動最小平方直線之殘差 | R9、R10、R19 |
| `sgud/rule/rulebook_passage.md` | 先到上界或下界之機率與平均步數(首次到達;平均固定或隨步數消退) | R29 |
| `sgud/rule/rulebook_regression.md` | 多變數迴歸各自變數之容許值(共線之判定) | R30 |
| `sgud/rule/rulebook_docs.md` | 公開函數之 JSDoc、README 之 API 表與程式相符、總入口只匯出公開之函數 | R31、R32 |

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

**使用端回呼之失敗**(晚於 1.0.123,st1855):使用端所給之函數拋出或拒絕之值,不得原樣成為本套件之失敗值,除非它就是 `Error`.

| 回呼 | 處置 |
|---|---|
| `histGen` 之 `fun`(`src/histGen.mjs` 之 `toErr`) | 真正之 `Error` 原樣交出(同一物件),判定為 `instanceof Error`(含 `DOMException`、以原型鏈承接 `Error` 者)或 wsemi `isErr(v, { useStrict: true })`(以內部槽判定,含其他執行環境之 `Error`);兩者皆不看 `Symbol.toStringTag`,亦不看有無 `message`、`name`.其餘(含恰有 `message`、`name` 之類別實例、已撤銷之 Proxy)以 wsemi `cvErr(v).err` 之文字成為 `Error`(`cvErr` 回傳一般物件而非 `Error`,故另以 `new Error` 包之;永不拋錯、文字已遮罩憑證).`src/` 內以 `isErr` 判定者只此一處(Grep `isErr` 於 `src/`) |
| `opt.rng`(`src/core/rng.mjs` 之 `uniformOf`) | 拋錯與回傳值無效同為固定訊息 `invalid opt.rng: must be a function that returns numbers within [0, 1)`(嚴格鍵之值域契約,R17;不取其文字).回傳 Promise 者(`async` 函數)亦為回傳值無效;拒收之前先以 wsemi `pm2resolve` 承接,其後拒絕不成為未處理之拒絕.檢查只此一份,讀 `opt.rng` 之四個函數(`makeShifts`、`makeSurrogatePanel`、`clusterPropCI`、`signFlipMaxZ`)皆以 `uniformOf(seed, rng)` 取亂數源,不另寫檢查(晚於 1.0.128) |
| `opt.funLog` | wsemi 忽略其拋錯與拒絕 |

盤點:Grep `isfun\.mjs` 於 `src/`(5 檔:`histGen` 與上列讀 `opt.rng` 之四個函數);Grep `uniformOf\(seed, rng\)` 於 `src/*.mjs`(4 檔,同上列四個函數);Grep `pseudoRandom\.mjs` 於 `src/`(只有 `core/rng.mjs`).

**測試**(指令:`npx mocha --no-parallel test/<檔>.test.mjs --timeout 180000`,全套 `npm test`):

| 規則內容 | 測試檔 |
|---|---|
| Promise 類 16 個函數之各種失敗皆為 `Error`、訊息逐字、同步版與非同步版訊息相同;`src` 之掃描(含掃描器自測);`histGen` 之 `fun` 拋出、拒絕 `Error` 與非 `Error` 之值 | `test/unit-rejectError.test.mjs`(斷言「失敗之值為 `Error`」之共用:`test/tools/errText.mjs`) |
| `histGen` 之 `fun` 拋出或拒絕者是否為真正之 `Error`:類別實例(含其他執行環境者)與標籤為 `Error` 之物件轉為 `Error`,子類別、原型鏈承接者、`DOMException`、帶標籤之 `Error`(含其他執行環境者)原樣 | `test/unit-foreignValues.test.mjs` |
| `opt.rng` 四個函數:非同步失敗 5 種不留未處理之拒絕、回傳值無效與拋錯之固定訊息、只有 `then` 之物件不被執行、有效值與種子之結果、檢查只有一份之掃描 | `test/unit-rngSource.test.mjs` |
| arrQuartile 母體分位數(JSDoc 範例與定義推導值)、空輸入皆回 null | `test/arrQuartile.test.mjs` |
| regLine 完全直線、x 偏移 1e9、單點、無有效數據 | `test/regLine.test.mjs` |
| regPoly 完全多項式還原、與獨立解法(正規方程式,`test/tools/polyFitNormalEq.mjs`)一致、無有效數據、點數不足、degree 非法 | `test/regPoly.test.mjs` |
| regPower 完全冪函數、無有效數據 | `test/regPower.test.mjs` |
| 透傳面 `simpleStatistics`:函式存在、8.0.0 空輸入丟錯、`probit`/`inverseErrorFunction` 對獨立參考值 | `test/simpleStatistics.test.mjs` |

**升版審查規則**(第三方依賴跨主版號升版時):不可只依上游 changelog 條列;須以舊版隔離副本(`npm pack <套件>@<舊版> --pack-destination ./tmp/...` 解壓)對本套件實際呼叫之函式做差異比對,見經驗檔.

**R2 ESM-only 依賴**:`ml-regression-polynomial` 4.x 為 ESM-only,一律以 `import` 引入,不得 `require`.盤點:Grep `require\(.ml-regression` 於 `src/`、`toolg/` 須為 0 筆(現況 0 筆).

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

**規則**:三種模式之 `p` 皆為信賴水準.`'two-tailed'` 回傳 `[下界, 上界]` = 平均 ∓ t((1 + p) ÷ 2, n − 1) × s ÷ √n(s 為樣本標準差 n − 1;t 經 `studentTInv`);`'upper-tail'`、`'lower-tail'` 回傳 平均 ± t(p, n − 1) × s ÷ √n(不變).故雙尾之信賴水準 p 之兩界逐位等於單尾之信賴水準 (1 + p) ÷ 2 之下界與上界;p 為 0 時兩界皆為平均,p 為 1 時為 [-Infinity, Infinity](對數常態版為 [0, Infinity]).`arrAverageWithLogNormCI` 取 log 後交 `arrAverageWithNormCI` 再取 exp,隨之修正,本身之程式不改.`mode` 為 `undefined`、`null` 時用預設 `'two-tailed'`(K2、K3;`null` 自晚於 1.0.122 起,先前拒收),其餘非列舉值拒收.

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

## R21 函數不輸出 console(診斷輸出與遮罩規格 D2;2026-12-05,第 897 項③)

**規則**:`src/`(含 `core/`)之程式碼不得呼叫 `console`;失敗只經 reject / throw(固定字串),不另印傳入值或錯誤物件.

**盤點指令**(Grep 工具):`console` 於 `src/`,命中須全在註解(JSDoc 範例與被註解掉之行);由測試之掃描器自動判定.

**測試**:`test/unit-noConsole.test.mjs`(迴歸四函數之非同步失敗路徑不輸出且 reject 值不變;`src` 之掃描〔`test/tools/codeOnly.mjs` 去註解與字串後比對識別字,含別名、中括號、解構、字串中含 `//` 之自測;盲點寫在該檔檔頭〕).指令:`npx mocha --no-parallel test/unit-noConsole.test.mjs --timeout 180000`.

## R28 輸入於呼叫當下讀畢(回 Promise 之函數;2026-12-28,st1721)

**規則**:回 Promise 之匯出函數於第一次 `await` 之前讀畢資料陣列與 `opt`;其後只用自己之副本.呼叫端於 Promise 完成前改動兩者,不影響該次結果.`opt` 每鍵只讀一次(V11):檢查之值即使用之值.

**寫法**:
- 資料:取第一個被呼叫函數回傳之有效數字(`r.arr`),不重讀 `arr`.
- `opt` 須交給一個以上之函數,或於 `await` 之後才用到者:先以 wsemi 讀取器之 `let o = getOptReader('w-statistic <函數>', opt).assertOpt().pick([<鍵>, …])` 取快照,其後一律讀 `o`;鍵表須為各下層函數所讀之鍵之聯集(測試以掃描核對).不得於 `await` 之後再用原讀取器(`rd.strictInt` 等):讀取器只記得已讀過之鍵,呼叫當下未給而其後才加上之鍵會被讀到.
- 不以讀取器之 `rest()` 取快照:它靠列舉 `opt` 之鍵,不可列舉之自有鍵被略過,鍵不能列舉之 `opt` 則得空物件,兩者皆使選項無訊息地失效,連無效之嚴格鍵也不拒(1.0.123 之 `arrLogNormHist`、`arrGammaHist`;晚於 1.0.123 改正).`pick` 逐鍵讀取,不列舉;讀取即拋錯之鍵於快照中亦為讀取即拋錯,使下層照原規則處置(嚴格鍵拒收,寬鬆鍵視為未給),檢查之次序、訊息、警告與直接交 `opt` 者相同.

**全集**(12 個 `async` 匯出函數;由測試之盤點案列舉):

| 函數 | 現況 |
|---|---|
| `arrLogNormHist` | 已套:先前於 `await` 後重讀 `arr`,2026-12-28 修正 |
| `arrGammaHist` | 已套:先前於擬合之後才由 `histGen` 再讀 `opt`,2026-12-28 修正;與 `arrLogNormHist` 皆以讀取器之 `pick` 取快照(全部站點,2 處) |
| `arrAverageWithNormCI`、`arrAverageWithLogNormCI`、`arrGammaFit`、`arrGammaInv`、`arrLogNormInv`、`arrNormHist`、`histGen` | 原已合:`await` 之後不讀輸入 |
| `arrNormInv`、`sampleRandom`、`studentTInv` | 原已合:函數內無 `await` |

`regLine`、`regPoly`、`regPower`、`regMpLine` 不在上表:其內部之非同步包裝無 `await`,於呼叫當下即算畢.

**盤點指令**(Grep 工具):`\bawait\b` 於 `src/*.mjs`(略去註解列),逐一看其後有無 `arr`、`opt`;`\.pick\(` 於 `src/*.mjs` 恰 2 列,`\brest\(` 於 `src/` 之程式碼為 0 列.

**測試**:`test/unit-inputSnapshot.test.mjs`(`async` 函數之盤點、呼叫後改動資料與 `opt`、呼叫當下未給而其後才加上之鍵、每鍵只讀一次、檢查次序與訊息不變;不可列舉之鍵與鍵不能列舉之 `opt` 逐鍵生效、無效嚴格鍵照拒、讀取拋錯之鍵、警告之出口;鍵表與下層所讀之鍵一致、`src` 不用 `rest()` 之掃描).指令:`npx mocha --no-parallel test/unit-inputSnapshot.test.mjs --timeout 180000`.
