# 規則帳本:位置對齊之序列函數(R6～R14、R19、R22、R25、R26)

本檔為 `sgud/rule/rulebook.md` 之分冊(索引見該檔開頭).2026-12-03 收入交易趨勢評估方法庫之原型(Gitea #274)中之一般統計函數 19 個(跨套件規格〈函數歸屬與數值計算來源〉一:同類函數歸同一自有套件;二:成熟外部套件所提供之函數優先).

本檔於 2026-12-26 續拆為 `rulebook_series.md`(本檔)、`rulebook_series_shift.md`、`rulebook_series_rolling.md`(只搬移,標題與內容不變);各條所在之檔見 `rulebook.md` 之索引,或以條號 Grep 本資料夾.

## R6 位置對齊之序列函數之類別例外(跨套件規格〈函數歸屬與數值計算來源〉一.5)

**範圍(有界,只限下列函數)**:`rocAuc`、`shiftCapacity`、`makeShifts`、`shiftAuc`、`shiftMeanDiff`、`familyMaxZ`、`oneTailP`、`trimRange`、`gradeQuantile`、`gradeCount`、`gradeCell`、`fitGradeProbs`、`evalGradeProbs`、`rollingRank`、`rollingCorr`、`rollingCorrMean`、`segmentKnots`、`segmentKnotsAvg`、`regLinearSpline`;另 `aucIncrement`、`shiftAucIncrement`(R13)與 `fitSurrogatePanel`、`makeSurrogatePanel`(R14)與 `rollingResid`(R19)與 `shrinkMean`、`poolByGroup`(R22;2026-12-07,使用端之需求〔Gitea #317〕:輸入為逐項對應之合計、次數、群號,輸出逐項對應,略過即錯位)與 `blockSumTest`(R25)、`signFlipMaxZ`(R26;依位置切塊,略過即使其後各塊錯位)與 `fitGradeMeans`(R8;2026-12-29,Gitea #436).內部共用置於 `src/core/`(`check.mjs`、`shift.mjs`、`shiftGrid.mjs`、`grade.mjs`、`sum.mjs`、`corr.mjs`、`resid.mjs`、`seg.mjs`、`aucInc.mjs`、`surrogate.mjs`、`rng.mjs`),`toolg/gPackageIndex.mjs` 只取 `src/` 第 1 層,故不匯出(審計 F4:未檢之內部組件不得匯出).

**為何不適用 R4〈統計類例外〉之「略過」**:這些函數之輸入為逐根對應之序列(分數與目標、值與旗標、各條件之位階、相位),輸出亦逐根對應或以位置計算(位移、視窗、轉折點之索引);略過一個元素即錯位,結果全錯.故以「缺值佔位、保留位置」代替「略過」.

**契約**(輸入參數之檢測機制 K4、K7、K9、V19、V20;實作於 `src/core/check.mjs`):

| 參數種類 | 有效數字(wsemi `isenum`;數字字串轉數值) | 非有效數字(`null`、`undefined`、標記字串、`NaN`、`±Infinity`、布林、物件、陣列、包裝物件、稀疏陣列之空位) |
|---|---|---|
| 數值序列(`score`、`value`、`values`、`x`、`y`、`xs[k]`、`nul`;`rollingResid` 之 `y`、`x`;`blockSumTest` 之 `x`;`signFlipMaxZ` 之 `series[j]` 另不得有缺值,見 R26) | 取其值 | 缺值 `NaN`,保留位置,不使入口失敗 |
| 目標(`label`) | 須恰為 0 或 1(wsemi `iseint`;數字字串轉換後有精度遺失者如 `'1.00000000000000001'` 不算),其餘拋錯 `invalid <名>[i]: must be 0, 1 or a missing value` | 缺值 `NaN` |
| 位階(`rank`、`ranks[j]`) | 須在 [0, 1],其餘拋錯 | 缺值 `NaN` |
| 級(`grade`、`grades[j]`) | 須為 [0, 級數) 之整數,其餘拋錯 | 缺值 `NaN` |
| 層(`strata`) | 須為非負整數,其餘拋錯 | 缺值 `NaN`(該根不用) |
| 次數(`cnt`;R22) | 須 >= 0,其餘拋錯 `invalid cnt[i]: must be a non-negative number or a missing value` | 缺值 `NaN`(該項回 `NaN`、不計入群) |
| 群號(`labels`;R22) | 須為 −1 ~ K − 1 之整數(−1 為不屬任何群),其餘拋錯 | 缺值 `NaN`(同 −1) |
| 事件旗標與遮罩(`select`、`base`、`opt.mask`) | 須恰為 0 或 1(判法同目標) | **拋錯**(決定口徑,主控 2026-12-03 定) |
| 位移、相位、轉折點(`shifts`、`phase`、`opt.phase`、`knots`) | 須為非負整數(wsemi `iseint`) | **拋錯** |

- 容器:陣列或型別陣列(不含 `DataView`;物件之清單如 `series`、`cells` 須為陣列);非陣列拋 `invalid <名>: must be an array`;判型或讀長度拋錯(已撤銷之 Proxy)、或長度不是 0 ~ 4294967295 之整數(陣列長度之上限,晚於 1.0.128;數值陣列與物件之清單共用 `src/core/check.mjs` 之 `readLen`,長度只讀一次;Proxy 可回傳任意之 length;外審第 3 輪:物件之清單之 length 為會拋錯之物件時外洩其訊息、為 NaN 時跳過非空之檢查)拋 `invalid <名>: must be a readable array`;讀第 i 個元素拋錯(拋錯之存取器)拋 `invalid <名>[i]: must be a readable value`(數值陣列與物件之清單皆然;外審第 2 輪:修前物件之清單只報整個欄位).位移重複、相位跳號、轉折點不遞增或越界、`familyMaxZ` 之格之位移與第 0 格不同(等長時報第一個不同之 `cells[j].shifts[k]`)之訊息亦帶索引(外審:修前只報整個欄位).物件元素(`series[j]`、`cells[j]`、`data[j]`、`conds[j]`、`model`、`res`)非一般物件拋 `must be an object`,判型(已撤銷之 Proxy、`getPrototypeOf` 陷阱拋錯)或讀欄位拋錯拋 `must be a readable object`.
- 失敗通道:同步數值計算 throw Error(§5.1),訊息 V19、元素帶索引、不含傳入之值.
- 輸出:一般陣列(非型別陣列),不可算者 `NaN`;不改動輸入.
- 有效元素不足時:依各函數 JSDoc(`rocAuc` 等回 `NaN`;`segmentKnots` 有效值 < 2 拋錯;`fitGradeProbs`、`evalGradeProbs`、`fitGradeMeans` 可算之根為 0 拋錯).

**盤點指令**:Grep `from './core/check.mjs'` 於 `src/`,命中之檔須恰為上列函數之檔(含 `rollingResid.mjs`、`shrinkMean.mjs`、`poolByGroup.mjs`、`blockSumTest.mjs`、`signFlipMaxZ.mjs`)、`src/core/` 內之檔與 `clusterPropCI.mjs`(R15;非位置對齊,只用其讀取與訊息之函數)、`firstPassage.mjs`(R29;輸入皆為單一數值,同上);`fitSurrogatePanel` 經 `core/surrogate.mjs` 間接使用;`test/nonFinite.test.mjs`〈原始碼掃描〉之檔案清單含 `src/core/*.mjs`(以 `core/<檔>` 表示).

**測試**:`test/unit-seriesInput.test.mjs`(2026-12-03 之 19 個函數與 `blockSumTest`、`signFlipMaxZ` 之共通契約:嚴格鍵、不可讀之陣列、K9、回傳一般陣列、匯出;R13、R14、R22 之函數之同類案在 `test/unit-aucIncrement.test.mjs`、`test/unit-surrogatePanel.test.mjs`、`test/unit-shrinkMean.test.mjs`);各函數之測試檔內之「缺值保留位置」「數字字串」「拋錯帶索引」案;視窗鍵與非視窗鍵之嚴格性另見 R17 之 `test/unit-windowOpt.test.mjs`、`test/unit-strictOpt.test.mjs`.

## R8 分級、分級之機率函數與分級之平均值(`gradeQuantile`、`gradeCount`、`gradeCell`、`fitGradeProbs`、`evalGradeProbs`、`fitGradeMeans`)

- `gradeQuantile`:級 = min(k − 1, floor(r·k + 1e-9)),`opt.reverse` 反轉;**亦為分層函數**(原型之 `strataOf` 與之同式,合一,審計 F13).容差 1e-9:位階為 c ÷ W 之有理數,相鄰可能值至少差 1 ÷ W;`rollingRank`(half)之位階為兩比例之平均,於等分界上有 2121 組(W <= 200、k <= 12)浮點低於界,容差使其歸上一級(測試之前提斷言).
- `gradeCount`:位階 >= thr − 1e-9(high)或 <= thr + 1e-9(low)之個數;互補量 1 − c/W 有 120 組不加容差即判錯(前提斷言).稀疏陣列之空位為缺值(審計 F17③).
- `gradeCell`:混合進位;各級數之乘積須為安全整數(逐步相乘、各步 `Number.isSafeInteger`,精確:真值 <= 2^53 − 1 時浮點乘積即真值,真值 >= 2^53 時浮點乘積 >= 2^53;審計 F21①之 `[4, 2^52]` 與外審之 `[3, 3002399751580331]`〔真值 2^53 + 1,修前浮點乘積捨入為 2^53 而放行〕皆拒收);`sizes` 收型別陣列.
- 級與層之整數判定用 wsemi `iseint`(數字字串轉換後有精度遺失者如 `'1.00000000000000001'` 不算整數);`gradeQuantile` 之 k 上限 1e6(r × k 之捨入誤差 <= 1.1e-10,遠小於容差 1e-9;外審指出 k 近 2^53 時錯一級).
- `fitGradeProbs`:各級之實際比例,根數 < `minCount` 退回基本比例;整數計數.
- `fitGradeMeans`(2026-12-29,Gitea #436;晚於 1.0.125):`fitGradeProbs` 之數值版,目標為任意數值(欄名 `value`),回 `{ nGrade, base, mean, count, fallback }`;`minCount` 之意義、預設與退回規則同 `fitGradeProbs`,值恰為 0 或 1 時兩者之 `base` 與 `prob`／`mean` 相同.資料讀取與 `fitGradeProbs` 共用 `src/core/grade.mjs` 之 `readData`(欄名與讀取函數為參數);合計用 `src/core/sum.mjs` 之 `sumScaled`(原在 `poolByGroup.mjs`,搬出共用,內容不變):各項先排為固定次序再補償加總,故結果與序列及各根之先後無關,合計溢位者縮放後再算.
- `evalGradeProbs`:涵蓋率、實際比例、級序、校準(Σ n_k|p_k − ō_k| ÷ N)、Brier、`skill`(參考 = `model.base`,事前可得;兩平方和各以其最大差縮放後求比,機率 1e-300 量級時不因各自下溢而失效)、另回傳 `climate`(評估段之 ō)、`uncertainty` = ō(1 − ō)、`skillClim` = 1 − brier ÷ uncertainty、`reliability`、`resolution`(Murphy:brier = reliability − resolution + uncertainty;審計 F9).
- `oneTailP`:`res.pHigh`/`pLow` 須有此欄;值收數字字串,缺值(含 JSON 往返後之 null)回 NaN,有效數字不在 (0, 1] 者拋錯(外審:修前回傳 −3).
- 自寫之理由:外部套件無分級、無 Brier 與 Murphy 分解;皆為整數計數與平方和,無接近奇異之運算.
- 測試:`test/unit-grade.test.mjs`(與整數之精確判定逐格比對約 200 萬格、逐根定義式、Murphy 恆等式、樣本內、基本比例漂移、退化;`fitGradeMeans`: 以 BigInt 合計為參考解、與 `fitGradeProbs` 之對應、先後無關、大數相消與溢位、`minCount` 之界線、輸入檢測).

## R11 opt 之逐鍵分類(K3、§11;審計 F3、F6、F17 之教訓)

| 鍵 | 函數 | 分類 | 理由 |
|---|---|---|---|
| `lo`、`hi`、`mask` | `rocAuc` | 嚴格 | 決定樣本集合 |
| `step` | `shiftCapacity`、`makeShifts`、`shiftAuc`、`shiftMeanDiff`、`trimRange`、`shiftAucIncrement` | 嚴格 | 決定對齊(相位) |
| `margin`、`count`、`minDistinct` | `shiftCapacity`、`makeShifts` | 嚴格 | 檢驗設計 |
| `seed`、`rng` | `makeShifts`、`makeSurrogatePanel`、`signFlipMaxZ` | 嚴格 | 決定可重現性(§11) |
| `level` | `familyMaxZ` | 嚴格 | 檢驗設計(門檻) |
| `phase` | `trimRange`、`rollingRank` | 嚴格 | 決定對齊 |
| `reverse` | `gradeQuantile` | 嚴格 | 決定級之方向(口徑) |
| `ties` | `rollingRank` | 嚴格 | 決定位階之定義(口徑) |
| `window` | `rollingRank`、`rollingCorr`、`rollingCorrMean`、`rollingResid` | 嚴格 | 決定輸出之口徑(不同視窗即不同之量,第 873 項;R17) |
| `calcFit` | `rollingResid` | 嚴格 | 決定回傳之形(陣列或 `{ resid, slope, intercept }`;誤給時下游取欄為 undefined 而不報錯,故不依 K3 退回預設;R19) |
| `minCount` | `fitGradeProbs`、`fitGradeMeans` | 嚴格 | 決定哪些級退回基本比例(口徑;R17) |
| `lambda` | `segmentKnots` | 嚴格 | 決定切法(口徑;R17) |
| `layers`、`strataBy`、`minClass`、`regress` | `aucIncrement`、`shiftAucIncrement` | 嚴格 | 決定統計量之口徑(層、迴歸、可計之序列;R13) |
| `c` | `shrinkMean`、`poolByGroup` | 嚴格 | 決定收縮之量(口徑;R17、R22) |
| `minBlock`、`minActive` | `blockSumTest` | 嚴格 | 檢驗設計(何時不給結論;R25) |
| `count`、`step` | `signFlipMaxZ` | 嚴格 | 檢驗設計(翻號次數、起點之步長;R26) |
| `decay` | `firstPassage` | 嚴格 | 決定平均是否消退與其快慢(口徑;R17、R29) |

- 嚴格鍵以 wsemi `getOptReader` 之 `rd.strict`／`rd.strictInt` 讀(給了而無效拋 `invalid opt.<鍵>: must be …`;有嚴格鍵之函數拒非一般物件之 opt:`invalid opt: must be a readable object`,V4);2026-12-04 起上表各鍵皆嚴格(原調校值 `window`、`minCount`、`lambda` 改嚴格,R17),本冊函數已無調校值鍵.數值鍵收數字字串(K7).
- 測試:`test/unit-seriesInput.test.mjs`(嚴格鍵 33 個)、`test/unit-strictOpt.test.mjs`、`test/unit-shrinkMean.test.mjs`(`opt.c`).

## R12 新增或搬入計算函數須先查已依賴之外部套件(〈函數歸屬與數值計算來源〉二)

**規則**:新增或搬入數值、統計計算之函數前,以本機 `node_modules` 之原始碼查 `package.json` 之 `dependencies` 中之外部套件(現為 `jstat`、`simple-statistics`、`ml-regression-multivariate-linear`、`ml-regression-polynomial`)是否提供同一定義之函數;有則包裝,自寫者須於帳本寫明理由(外部無此函數/定義或契約不同/外部有無法以包裝避開之缺陷)並以外部套件或獨立定義式為參考解.查核表逐函數 × 逐套件記錄.

**查核表**(2026-12-03;版本 jstat 1.9.6、simple-statistics 8.0.0、ml-regression-multivariate-linear 2.0.4、ml-regression-polynomial 4.0.0):

| 函數 | simple-statistics | jstat | ml-regression-multivariate-linear | ml-regression-polynomial | 採用 |
|---|---|---|---|---|---|
| `rocAuc` | `wilcoxonRankSum`:秩和(同值中位秩),AUC = (R − P(P+1)/2)/(P·N) 為恆等式 | 無(只有 `rank`) | 無 | 無 | **外部**:`wilcoxonRankSum`;包裝段、遮罩、缺值 |
| `shiftCapacity` | 無 | 無 | 無 | 無 | 自寫(整數算式) |
| `makeShifts` | `sample`(不重複,Fisher–Yates,可給亂數源) | 無不重複抽樣 | 無 | 無 | **外部**:`sample`;種子用 wsemi `pseudoRandom` |
| `shiftAuc` | `permutationTest`:打散合併樣本之兩組平均差、不保留自相關(定義不同;可給 `randomSource`);`wilcoxonRankSum`、`mean`、`standardDeviation` | 無 | 無 | 無 | 統計量**外部**;循環位移與 p 之計數自寫;摘要之標準差以 `sum`(Kahan–Babuska)組平方離差(`standardDeviation` 之逐項累加與次序有關,外審第 3 輪) |
| `shiftMeanDiff` | 同上;`mean`(補償求和) | `mean`(無補償) | 無 | 無 | 平均**外部**(`mean`);位移自寫 |
| `familyMaxZ` | 無 max-T | 無 | 無 | 無 | 自寫(計數、排序) |
| `oneTailP` | 無 | 無 | 無 | 無 | 自寫(取欄) |
| `trimRange` | 無 | 無 | 無 | 無 | 自寫(整數) |
| `gradeQuantile` | `quantileRank` 為值→位階,非位階→級 | 無 | 無 | 無 | 自寫 |
| `gradeCount` | 無 | 無 | 無 | 無 | 自寫 |
| `gradeCell` | 無 | 無 | 無 | 無 | 自寫 |
| `fitGradeProbs` | 無 | 無 | 無 | 無 | 自寫(整數計數) |
| `fitGradeMeans` | `mean`(單一陣列,無分級) | `mean`(單一陣列,無補償) | 無 | 無 | 分級自寫;合計**外部** simple-statistics `sum`(補償加總) |
| `evalGradeProbs` | 無 Brier、Murphy | 無 | 無 | 無 | 自寫(平方和) |
| `rollingRank` | `quantileRank`/`quantileRankSorted`:值在陣列中時 (c + e/2 + 1/2)/n、不在時 c/n,前後不一致(定義不同);無滾動、無相位 | `percentileOfScore(arr, s, 'strict')` = c/n、預設 = (c+e)/n:strict 取前者、half 取兩者平均 | 無 | 無 | **外部**:jStat `percentileOfScore` |
| `rollingCorr`、`rollingCorrMean` | `sampleCorrelation`(兩段式、補償平均;只算單一陣列,逐窗呼叫為 O(n·W));`combineMeans`、`combineVariances` 只合併平均與變異數,無共變異數之合併 | `corrcoeff`(無補償、單一陣列) | 無 | 無 | **自寫**快速路徑(區塊分解 + 雙倍精度之累加,O(n);理由:外部無滾動相關,R9);大視窗與值域外之視窗仍**外部** `sampleCorrelation`;參考解為 BigInt 精確值與兩段式 |
| `rollingResid` | `linearRegression`(8.0.0:平均先行之兩段式、無補償、單一視窗、輸入為 [x, y] 對之陣列,逐窗呼叫為 O(n·W) 且每窗配置 W 個對;無殘差、無滾動;大偏移之誤差見 R19);`linearRegressionLine`、`rSquared` 只作單一視窗之求值 | `models.ols`(正規方程,大偏移時誤差更大;無滾動);`corrcoeff`、`covariance` 無補償 | ml-regression-multivariate-linear(稠密 SVD,單一視窗;2^40 偏移時殘差誤差 0.5);ml-regression-polynomial degree 1(2^40 偏移時誤差 7e-2、2^30 時回 NaN) | **自寫**(沿用 R9 之區塊分解與雙倍精度和,O(n);理由:已依賴之四個外部套件皆只有單一視窗之迴歸、無滾動、無殘差,且於大偏移而小變異之誤差遠大於 TOL〔實測見 R19〕;須 O(n) 方符 `rollingCorr` 同族之使用量);直算路徑之和以 simple-statistics `sum`(補償加總)組;參考解為 BigInt 精確值 |
| `segmentKnots`、`segmentKnotsAvg` | `linearRegression`(單段 O(L)) | `models.ols`(單段 O(L));無分段 | 單段可解 | `PolynomialRegression` degree 1 單段 | 自寫(前綴和 DP;理由見 R10);外部作參考解 |
| `regLinearSpline` | 無 | `cubic_spline` 為三次內插、`QR`/`cholesky` 為一般矩陣原語,皆非帽形一次樣條之最小平方 | 可解(稠密 SVD,O(n·m²)) | 無 | 自寫(Givens 帶狀 QR;理由見 R10);外部作參考解 |
| `shrinkMean`(2026-12-07,R22) | 無收縮平均(`mean` 為無先驗之平均;`bayesianClassifier` 為分類器).`combineMeans(sum/cnt, cnt, 0, c)` 與 `weightedMean([sum/cnt, 0], [cnt, c])` 數學上等於本定義,但契約不同:收「平均」而非「合計」,須先除 `sum ÷ cnt`(`cnt` 為 0 即 NaN,本定義得 `sum ÷ c`)、多兩次捨入(隨機 20 萬組有 12539 組與直接除法差,最大相對差 3.5e-16) | 無(`pooledvariance`、`pooledstdev` 為合併變異數) | 無(最小平方,無嶺迴歸之懲罰項) | 無 | 自寫(單一除法 `sum ÷ (cnt + c)`);參考解為直接公式與 BigInt 精確有理數 |
| `poolByGroup`(2026-12-07,R22) | 無依群號之匯集;群內之合計**外部** `sum`(Kahan–Babuska 補償加總) | `sum`(無補償);`pooledvariance` 收「陣列之陣列」而非群號、求變異數 | 無 | 無 | 群之分組與除法自寫(外部無依群匯集之函數);合計外部 `sum`;參考解為 BigInt 精確加總 |
| `blockSumTest`(2026-12-25,R25) | 無批次平均、無依塊之標準誤;`tTest` 只回獨立樣本之 t 值而無 p;`sampleVariance`、`mean`、`sum` 為單一陣列之統計量 | `studentt.cdf`:z 很大時內部相消而得 0、自由度很大而 z 近 0 時連分數未收斂(實測見 R25);`beta.cdf` 可用 | 無 | 無 | 塊長 × 切點之結構自寫(外部無);變異數、平均、總和**外部** `sampleVariance`、`mean`、`sum`;p **外部** `beta.cdf`;參考解為 BigInt 定點 |
| `signFlipMaxZ`(2026-12-25,R26) | `permutationTest` 為打散兩組樣本之平均差(定義不同);無翻號、無 max-T | 無 | 無 | 無 | 翻號、計數、族內最大值自寫(外部無);總和**外部** `sum`;亂數用 `core/rng.mjs`;參考解為 BigInt 有理數之窮舉 |
| `firstPassage`(2026-12-29,R29;simple-statistics 8.0.1) | 無(以 first-passage、hitting、absorb、gambler、ruin、wiener、brownian、inverse gauss、drift 搜尋原始碼皆 0 列) | 無(同左) | 無(同左) | 無(同左) | 自寫(外部無此函數);參考解為 BigInt 定點之公式、格點機率分佈逐步推進、賭徒破產之差分方程 |
| `regMpLine` 之 `tolerances`(2026-12-31,R30;simple-statistics 8.0.1) | 無(以 tolerance、vif、inflation、collinear 搜尋原始碼皆無此統計量) | 無(同左) | 無(同左;結果只有係數、標準誤、t、F) | 無 | 自寫(外部無此函數);參考解為 BigInt 之行列式比 |

**盤點指令**:新增 `src/` 之計算函數時,於報告附本表之新列;Grep `from 'simple-statistics'|from 'jstat'|ml-regression` 於 `src/` 得現行採用外部之站點.

## R22 收縮平均與依群匯集(`shrinkMean`、`poolByGroup`;2026-12-07,使用端之需求,Gitea #317)

**依據**:跨套件規格〈函數歸屬與數值計算來源〉一(統計函數歸本庫;「只有一個使用端」「連動成本」不是留在使用端之理由)、二(外部查核見 R12 表);〈輸入參數之檢測機制〉§3.2 統計類例外之位置對齊版(R6)、K2(選填者放 opt)、K3 之例外(R17:`opt.c` 決定口徑)、V4(R18)、V19、V20.

**三層表**:

| 層 | `shrinkMean` | `poolByGroup` |
|---|---|---|
| 定義 | 逐項之收縮平均 sum ÷ (cnt + c):加 c 個值為 0 之虛擬觀測之平均(先驗平均 0、先驗權重 c 之貝氏平均;加法平滑);分母為 0 者回 0(先驗平均) | 群 g 之 Σsum ÷ (Σcnt + c),給群內每一項;群號 −1 或缺值者 NaN |
| 演算法 | 逐項一次除法;分母之和溢位時分子分母各取半 | 依群分組;群內 Σsum、(Σcnt + c) 各項先排為固定次序再以補償加總(合計中途溢位者改以正負交錯之次序重算,總和本身超出範圍者再以 2 之冪縮小);一次除法再還原縮放 |
| 實作 | `src/shrinkMean.mjs`(輸入檢測經 `core/check.mjs` 之 `readNums`、`readNonNegNums`、`readOpt`;`opt.c` 以 `rd.strict` 加 wsemi `isenum` 判定) | `src/poolByGroup.mjs`(群之合計為 simple-statistics `sum`〔Kahan–Babuska〕;縮放因子用 `core/check.mjs` 之 `pow2Of`;群號以 wsemi `iseint` 判定) |

**規則**:
1. 位置對齊(R6):`sum`、`cnt` 之非有效數字為缺值,該項回 `NaN`、不計入其群;`cnt` 之有效數字須 >= 0(負數拋 `invalid cnt[i]: must be a non-negative number or a missing value`);`labels` 之有效數字須為 −1 ~ K − 1 之整數(其餘拋 `invalid labels[i]: must be an integer from -1 to K - 1 or a missing value`),缺值同 −1.長度不符拋 `invalid cnt: must be an array with the same length as sum`(`labels` 同).
2. `opt.c`(收縮常數,預設 5)決定口徑,為嚴格鍵(R17、R18):`undefined`、`null`(含未給 `opt`、`{}`)為未給,其餘給了而非 >= 0 之有效數字(數字字串可)拋 `invalid opt.c: must be a non-negative number`;`opt` 給了而非一般物件或不可讀拋 `invalid opt: must be a readable object`;`K`(必須參數)為正整數,否則拋 `invalid K: must be a positive integer`.
3. 分母為 0(次數之和與 c 皆為 0)回 0;回傳一般陣列,不改動輸入.**為何不是 R6 之「不可算者 NaN」**:定義即「無任何觀測時為先驗平均 0」,對任何 c >= 0 成立(c 趨近 0 時 0 ÷ c 之極限亦 0);此處之 0 是定義之值,不是 R3 S28 所拒之偽造估計.次數為 0 而 `sum` 非 0(輸入自相矛盾)於 c = 0 時亦回 0,不回 ±Infinity.群號 −1 或缺值者不屬任何群,回 NaN(要逐項之收縮平均者另呼叫 `shrinkMean`);群號有效而本項缺值者亦回 NaN(缺值佔位).
4. **極端量級**:真值可表示者不因中途溢位成為 NaN、0 或 ±Infinity(同 R7 之準則).simple-statistics `sum` 中途溢位得 NaN(實測 `sum([1e308, 1e308, -1e308])` 得 NaN,真值 1e308),`d > 0` 之判斷會把 NaN 吞成 0(收件稿:次數之和溢位時整群得 0;`shrinkMean` 之 `cnt + c` 溢位亦得 0),故合計分三階,**只在前一階得非有限值時**進下一階:①依固定次序(第 5 點)`sum`;②正負交錯排列後 `sum`(部分和非負時取負項、負時取正項,部分和不超過最大項與總和);③總和本身超出範圍者乘 `pow2Of`(精確)再 `sum`,商乘回兩縮放因子之比.`shrinkMean` 之 `cnt + c` 溢位時分子分母各取半.**不可改為「最大絕對值超過某門檻即先縮放」或略過②直接縮放**:大值相消而只剩小量時,縮放使餘量下溢(`[1e308, -1e308, 1e-300]` 各步不溢位;`[1e308, 1e308, -1e308, -1e308, 1e-300]` 中途溢位;真值皆非 0,縮放得 0;後者為外審所指).未溢位之合計即 simple-statistics `sum` 之值(整數與一般小數資料各 6 萬值對收件稿之照原次序合計 0 差異;量級混雜者差至多約 2 ulp,分母改為一次合計而非「合計 + c」兩次捨入).量級近上限之隨機資料 18,083 個真值可表示之輸出對 BigInt 精確值(尺度取 Σ|sum| ÷ 分母)超 8 ε 者 0(收件稿 10,489,其中 NaN 3,504、誤得 0 者 6,985).真值超出範圍者為 ±Infinity.
5. **合計與成員次序無關(逐位)**:群內各項(分母含 `c`)先排為固定次序——絕對值由大到小、同絕對值者依值——再交 `sum`,合計只由值決定.**不可拿掉排序改為照輸入次序**:Kahan–Babuska 非任意精度,三層以上量級懸殊而大量相消者照輸入次序會隨次序而異(實測 2^120、2^60、1、3 之混合,真值 4,依次序得 0、1、3、4;同一組資料之結果隨順序而變者是缺陷).排序不提高精度之保證:誤差約 2 ε |Σ| + n ε² Σ|x|,正負大量相消而餘量遠小於各項者仍可能有捨入(JSDoc 載明).走縮小重算者(第 4 點之③)僅限總和本身超出範圍,其時小項遠低於 ε |Σ|,縮小之下溢不影響結果.
6. 使用端原型(提出端自述:對無效元素一律拋錯、群之合計為逐項相加)與本庫之差:依 R6 改為缺值佔位、依 R12 改為補償加總;整數資料之結果相同.使用端要「無效即拋錯」者於自己之入口檢查後再呼叫.
7. **簽章**(2026-12-07 主控裁定;改定時尚未發布):`shrinkMean(sum, cnt, opt)`、`poolByGroup(sum, cnt, labels, K, opt)`——必須參數在位置、可選項在 `opt`(R6 一族之慣例;〈輸入參數之檢測機制〉K2),**不得改回帶預設之位置參數**.`opt` 之判準同本庫有嚴格鍵之函數(R18):`undefined`、`null` 為未給;一般物件(原型為 `Object.prototype` 或 `null`)才讀其自有屬性;其餘(數字、字串、布林、陣列、函數、類別實例、`Map`、不可讀之 Proxy)拒.故收件稿之寫法(第 3 或第 5 個位置引數給數字或數字字串)拋錯,不會被當成未給而靜默用預設 5.

**測試**:`test/unit-shrinkMean.test.mjs`(定義與收縮之單調、隨機資料與直接公式逐位相同、整數資料與 BigInt 精確加總逐位相同〔K = 1、3、17;c = 0、5、12.5〕、單一成員之群 = shrinkMean、補償加總〔[1e16, 1, −1e16] 之和為 1〕與次序無關、缺值保留位置〔11 種無效值〕、分母為 0、空陣列、輸入檢測〔長度、負次數、群號越界、K、不可讀之陣列、訊息不含值〕、型別陣列、回傳一般陣列、匯出;`opt.c`〔未給、`null`、`{}`、`{ c: undefined }`、`{ c: null }` 用預設;數字字串與 -0;無效值拋 `invalid opt.c`;`opt` 非一般物件〔含舊寫法之位置數字〕拋 `invalid opt`;不可讀之 `opt` 與鍵存取器拋錯由 R18 之 `test/unit-optRead.test.mjs` 列舉〕;參考解 `exactRatio`〔BigInt 以 2^-1074 為單位精確加總,先自驗手算值〕與小數、量級混雜資料之相對差 <= 8 ε;極端量級 8 組與「極端之群不影響他群」〔合計或分母中途溢位、c 近上限、單一成員〕、`shrinkMean` 之 `cnt + c` 溢位〔含 cnt 與 c 不相等兩向〕;大值相消之極小餘量逐位等於精確值〔各步不溢位者;中途溢位者之 120 種次序〕;K 至最大安全整數;三個陣列參數之不可讀與不改動輸入;成員次序無關之逐位案〔三層量級相消之 720 種次序得精確值;次數量級懸殊之 120 種次序〕).指令:`npx mocha --no-parallel test/unit-shrinkMean.test.mjs --timeout 180000`.
