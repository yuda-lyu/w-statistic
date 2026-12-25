# 規則帳本:位置對齊之序列函數(R6～R14、R19、R22、R25、R26)

本檔為 `sgud/rule/rulebook.md` 之分冊(索引見該檔開頭).2026-12-03 收入交易趨勢評估方法庫之原型(Gitea #274)中之一般統計函數 19 個(跨套件規格〈函數歸屬與數值計算來源〉一:同類函數歸同一自有套件;二:成熟外部套件所提供之函數優先).

## R6 位置對齊之序列函數之類別例外(跨套件規格〈函數歸屬與數值計算來源〉一.5)

**範圍(有界,只限下列函數)**:`rocAuc`、`shiftCapacity`、`makeShifts`、`shiftAuc`、`shiftMeanDiff`、`familyMaxZ`、`oneTailP`、`trimRange`、`gradeQuantile`、`gradeCount`、`gradeCell`、`fitGradeProbs`、`evalGradeProbs`、`rollingRank`、`rollingCorr`、`rollingCorrMean`、`segmentKnots`、`segmentKnotsAvg`、`regLinearSpline`;另 `aucIncrement`、`shiftAucIncrement`(R13)與 `fitSurrogatePanel`、`makeSurrogatePanel`(R14)與 `rollingResid`(R19)與 `shrinkMean`、`poolByGroup`(R22;2026-12-07,使用端之需求〔Gitea #317〕:輸入為逐項對應之合計、次數、群號,輸出逐項對應,略過即錯位)與 `blockSumTest`(R25)、`signFlipMaxZ`(R26;依位置切塊,略過即使其後各塊錯位).內部共用置於 `src/core/`(`check.mjs`、`shift.mjs`、`shiftGrid.mjs`、`grade.mjs`、`corr.mjs`、`resid.mjs`、`seg.mjs`、`aucInc.mjs`、`surrogate.mjs`、`rng.mjs`),`toolg/gPackageIndex.mjs` 只取 `src/` 第 1 層,故不匯出(審計 F4:未檢之內部組件不得匯出).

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

- 容器:陣列或型別陣列(不含 `DataView`;物件之清單如 `series`、`cells` 須為陣列);非陣列拋 `invalid <名>: must be an array`;判型或讀長度拋錯(已撤銷之 Proxy)、或長度非非負安全整數(Proxy 可回傳任意之 length;外審第 3 輪:物件之清單之 length 為會拋錯之物件時外洩其訊息、為 NaN 時跳過非空之檢查)拋 `invalid <名>: must be a readable array`;讀第 i 個元素拋錯(拋錯之存取器)拋 `invalid <名>[i]: must be a readable value`(數值陣列與物件之清單皆然;外審第 2 輪:修前物件之清單只報整個欄位).位移重複、相位跳號、轉折點不遞增或越界、`familyMaxZ` 之格之位移與第 0 格不同(等長時報第一個不同之 `cells[j].shifts[k]`)之訊息亦帶索引(外審:修前只報整個欄位).物件元素(`series[j]`、`cells[j]`、`data[j]`、`conds[j]`、`model`、`res`)非一般物件拋 `must be an object`,判型(已撤銷之 Proxy、`getPrototypeOf` 陷阱拋錯)或讀欄位拋錯拋 `must be a readable object`.
- 失敗通道:同步數值計算 throw Error(§5.1),訊息 V19、元素帶索引、不含傳入之值.
- 輸出:一般陣列(非型別陣列),不可算者 `NaN`;不改動輸入.
- 有效元素不足時:依各函數 JSDoc(`rocAuc` 等回 `NaN`;`segmentKnots` 有效值 < 2 拋錯;`fitGradeProbs`、`evalGradeProbs` 可算之根為 0 拋錯).

**盤點指令**:Grep `from './core/check.mjs'` 於 `src/`,命中之檔須恰為上列函數之檔(含 `rollingResid.mjs`、`shrinkMean.mjs`、`poolByGroup.mjs`、`blockSumTest.mjs`、`signFlipMaxZ.mjs`)、`src/core/` 內之檔與 `clusterPropCI.mjs`(R15;非位置對齊,只用其讀取與訊息之函數);`fitSurrogatePanel` 經 `core/surrogate.mjs` 間接使用;`test/nonFinite.test.mjs`〈原始碼掃描〉之檔案清單含 `src/core/*.mjs`(以 `core/<檔>` 表示).

**測試**:`test/unit-seriesInput.test.mjs`(2026-12-03 之 19 個函數與 `blockSumTest`、`signFlipMaxZ` 之共通契約:嚴格鍵、不可讀之陣列、K9、回傳一般陣列、匯出;R13、R14、R22 之函數之同類案在 `test/unit-aucIncrement.test.mjs`、`test/unit-surrogatePanel.test.mjs`、`test/unit-shrinkMean.test.mjs`);各函數之測試檔內之「缺值保留位置」「數字字串」「拋錯帶索引」案;視窗鍵與非視窗鍵之嚴格性另見 R17 之 `test/unit-windowOpt.test.mjs`、`test/unit-strictOpt.test.mjs`.

## R7 循環位移檢驗(`shiftCapacity`、`makeShifts`、`shiftAuc`、`shiftMeanDiff`、`familyMaxZ`、`oneTailP`、`trimRange`)

**定義**:
- 位移之格:段長 `span` 須為 `step` 之倍數;m = span ÷ step;可用之位移 = {k × step : 1 <= k <= m − 1, min(k, m − k) > margin},個數 width = max(0, m − 1 − 2·margin)(兩側對稱,審計 F12).
- `makeShifts`:count >= width 時窮舉(由小至大);否則以 simple-statistics `sample`(Fisher–Yates,亂數源為 wsemi `pseudoRandom(seed)` 或 `opt.rng`)**不重複**抽 count 個,排序後回傳(審計 F1).`margin` 預設 0(審計 F2;主控定保留選項).
- 對照:位移 sh 時,第 i 根之目標(或被選之值)取 `lo + ((i − lo) + (sh mod span)) mod span`(先取模再相加,審計 F20).
- 位移之檢查:非空、非負整數、對每段長取模後非 0 且彼此相異,否則拋錯(重複之位移即 F1 之寬鬆來源;含實際對齊之 0 使 p 之 +1 重複計入).給 `opt.step` 時段長與位移須為其倍數.序列給 `phase` 時須給 `opt.step`,且 `phase[i] = (phase[lo] + i − lo) mod step`(審計 F16;`trimRange` 對齊後之段亦同檢).
- **不可算之對照**(位移後之統計量為 NaN,如分數含缺值使位移後段內無成立之根):不自 S 剔除,`pHigh`、`pLow` 兩尾皆算為不利於實際值(等同 NaN 視為最不利之值;保守而有效),`nShift` 為位移之個數(全部)、`nMissing` 為不可算之個數;`familyMaxZ` 中參與之格於某位移之標準化對照值不可算者,該位移之最大 |z| 為 Infinity.外審第 2 輪之反例:修前剔除 NaN 使 S = 19、p 下限 1/20 = 0.05,完整群之真零假設下 5% 檢驗拒絕 2/21.
- 摘要(單格之描述):對照之有限值之平均與母體標準差(simple-statistics `mean`、`sum`;先減去對照之平均(中心;只在每個值之相減皆精確時,同 `shiftMeanDiff`,外審第 3 輪:對照 [1e308, −1e308, 3] 無條件減中心時平均得 1.67,精確 1)再以離差之 2 之冪縮放,平方離差之和以 Kahan–Babuska 補償加總(外審第 3 輪:`standardDeviation` 之逐項累加與次序有關,50 萬項之例相對誤差 7e-12);絕對誤差約為 ε × 本組之最大絕對值,極端量級混合而相消者相對於真值可大、次正規數之量級可錯排(已知限制);摘要之減中心不另設「不放大」條件(與 `shiftMeanDiff` 不同):離差之和以補償加總而精確,z 之分子 v − 平均 亦不必於大量級捨入——外審第 4 輪後實測一大值與數個小整數之 5000 組,z 之差異 150 組中減者較近精確值 110 組、加「不放大」條件者 37 組;外審之對拍 1658 組:平均較不減者差 0 組、sd 差 21 組(<= 1 ulp)、z 差 17 組(約 1.4 ulp 以內);z 之真值接近 `Number.MAX_VALUE` 者可因末位之誤差而為 ±Infinity:±1e300 量級不溢位、1e-300 不下溢,近常數之對照不失離差;外審第 2 輪:修前與實際值一起縮放,實際值 1e300、對照值 1e-300 時對照之標準差下溢為 0;修前未減中心,v = 1、對照 [1, 1 + ε] 之 z 得 0(精確 −1),[1, 1, 1 + ε] 之 sd 多約 22.5%;減中心溢位(值橫跨 ±1e308)時不減);z 於對照之有限值全同時為 NaN(判零只認全同),真值可表示者不因中間溢位而為 ±Infinity(外審第 2 輪:修前 v·sc 先溢位,v = 1e308、對照 [−0.75, 0.75] 之 z 得 Infinity,精確 1.33e308);`pHigh`/`pLow` = (對照 >=/<= 實際之個數 + 不可算之對照之個數 nMissing + 1) ÷ (S + 1),比較含同值容差(相對於本組數值之最大絕對值 1e-13;數學上相等而因加總次序差數個 ULP 者算同值,保守);回傳 `nShift`(S)、`pMin`(1 ÷ (S + 1))、`shifts`.平均(含 `shiftMeanDiff` 之被選與基準之平均)亦先縮放,接近 1.7e308 之值不溢位.`shiftMeanDiff` 各序列之值先減去其基準之平均(統計量不變),**只在實際用到之值(基準之根,及被選之根於位移 0 與各位移下所取之根)之相減皆精確(TwoSum 之誤差項為 0)、且每個值之絕對值皆不變大(|u − ref| <= |u|)時才減**,否則照原值(外審第 4 輪:①原以整段 [lo, hi) 為檢查範圍,step 6 而只用相位 0 時,未用到之相位 1 之 1e308 使減中心失效,共同偏移例之兩尾由 (8/9, 3/9) 劣化為 (4/9, 8/9);②基準 2^52 而被選為小整數時減後放大而多捨入,兩序列之 ±2^52 相消之例 pLow 5/11,精確 3/11;改後外審之隨機對拍 7 類(含近常數、極端量級、次正規數、近 MAX、基準子集)兩尾較不減者變差 0 案;平均之絕對誤差減與不減皆約為 ε × 用到之值之最大絕對值,多序列之大值相消時次序可錯排,屬已知限制)(外審第 3 輪:無條件減中心時 [1e308, −1e308, 3] 減 1 後兩極值不變而平均錯,上尾 p 由精確 1 變 1/21;段外之 −MAX 曾使段內不減,故只檢段內);外審第 2 輪:值 = 1 + c·ε 之共同偏移下,修前各位移之統計量之次序被平均之捨入錯置,上尾 p 得 4/9,精確 8/9;改以段內第一個有效值為中心之中間版會吞掉遠小於該值之對照,外審之溢位例之對照得 [0, 0],故取基準之平均;相減溢位時不減).
- `familyMaxZ`:各格須帶相同之 `shifts`(值與次序;審計 F18);**各格以「實際值與有限之對照值」一起求平均與母體標準差(對稱標準化;同摘要先減中心再縮放,外審第 2 輪:v = 1、對照 [1, 1 + ε] 修前 z 得 0,精確 −1/√2)**,實際值與對照值同等排名,完整循環群下可互換(外審第 1 輪之反例:修前以對照值單獨標準化,n = 21 之真零假設下單格族 5% 檢驗拒絕 2/21 = 9.52%);實際值不可算或全同之格不參與且 p 為 NaN;族內 p = (最大 |z| + 1e-9 >= 該格之 |z| 之位移數 + 1) ÷ (S + 1);回傳各格之 `z`(對稱標準化);`thr` 與 p 一致:K* = floor((1 − level)(S + 1)(1 + 1e-9)) − 1,K* < 0 時 Infinity、K* >= S 時 -Infinity,否則為第 K* + 1 大之(最大 |z| + 1e-9),`|z| > thr` 恰等價於 `p <= 1 − level`(審計 F19;外審指出 level 1e-12、S = 2 時修前為 undefined).cells 之 `v` 收數字字串與缺值(K7).
- 零假設與前提(寫於 JSDoc 與 README;審計 F22、F23):目標相對於分數於段內循環位移時聯合分佈不變(循環可互換);實務上至少一側之持續長度遠短於段長;分層時位移跨層,檢的是整段之無關而非層內增量;`base` 只用於扣除項(寫於 `shiftMeanDiff` 之 JSDoc).
- 精確性:單段(或各段等長)、margin 為 0 且以全部可用位移時為精確之置換 p(外審第 2 輪:margin > 0 而窮舉候選者,5% 檢驗實際拒絕 2/23);抽樣之位移時為對抽樣之平均(位移須與資料無關地均勻抽出),固定種子之同一組位移用於特定資料時條件錯誤率可偏離名目(外審構造之例:1% 檢驗得 1.223%);多段不等長時以最短段長產生之位移對其他段非完整循環群,p 為近似.`makeShifts` 之位置數 m 上限 1e7(候選位移於記憶體中建立).

**自寫之理由**(〈函數歸屬與數值計算來源〉二.3):已依賴之外部套件無循環位移之對照、無 max-T 族內校正(simple-statistics `permutationTest` 為打散合併樣本之兩組平均差、不保留自相關,定義不同;其第 5 參數 `randomSource` 可給種子).統計量(AUC、平均)與抽樣用外部函數;標準差以外部之補償加總(simple-statistics `sum`)組母體公式(`standardDeviation` 之逐項累加與次序有關,外審第 3 輪).

**第一型錯誤之校準**(判準事先寫定:二項 95% 下界 <= α 為通過;前提案為下界 > α;固定種子):

| 案 | 設定 | 判準 | 新碼 | 原型(修前) |
|---|---|---|---|---|
| C1(F1) | iid、段長 40、margin 10、R = 2000 | α = 0.05、0.01 下界 <= α | 4.65%、0.00% | 6.50%(下界 5.42%)、4.40%(下界 3.50%):紅 |
| C2(F2) | AR(0.99) 分數 × 4 格共用 AR(0.9) 門檻化目標、段長 240、預設位移、R = 200 | 族內錯誤率下界 <= 0.05 | 5.50% | 22.0%(下界 16.3%):紅 |
| C2' 前提 | 同 C2 但 margin 10 | 下界 > 0.05 | 23.0%(下界 17.2%;對稱標準化前 23.5%) | 22.0% |
| 精確反例(外審) | n = 21、分數 [1, −1, 0 × 19]、唯一正例逐一置於 21 個位置、單格族 | 5% 拒絕數 <= floor(0.05 × 21) = 1 | 0 | 2(修前之 null-only 標準化) |

**已知限制**:兩側皆持續(如趨勢狀態配位階化之分數)而生成機制非循環平穩時,完整循環群亦可偏寬鬆(循環可互換——共同旋轉後聯合分佈不變——成立時完整循環群仍精確,兩側皆持續亦然;所引之數字來自非循環平穩之生成機制;審計 §2.2b:段長 240 時 AR(0.99) 對 AR(0.99) 族內 10.0%、隨機漫步對隨機漫步 21.5%),須以同結構之無訊號資料模擬校準,本套件不代為校準.

**測試**:`test/unit-shiftTest.test.mjs`(格、抽樣、與顯式位移之定義式對拍、F12、F16、F18、F19、F20、位移之檢查、`trimRange`、對稱標準化之精確反例〔n = 21 全部 21 個位置窮舉〕、全同之格、近同值之 |z|、同值容差、極端量級)、`test/unit-shiftCalib.test.mjs`(C1、C2、C2').指令:`npx mocha --no-parallel test/unit-shiftTest.test.mjs test/unit-shiftCalib.test.mjs --timeout 180000`.

## R8 分級與分級之機率函數(`gradeQuantile`、`gradeCount`、`gradeCell`、`fitGradeProbs`、`evalGradeProbs`)

- `gradeQuantile`:級 = min(k − 1, floor(r·k + 1e-9)),`opt.reverse` 反轉;**亦為分層函數**(原型之 `strataOf` 與之同式,合一,審計 F13).容差 1e-9:位階為 c ÷ W 之有理數,相鄰可能值至少差 1 ÷ W;`rollingRank`(half)之位階為兩比例之平均,於等分界上有 2121 組(W <= 200、k <= 12)浮點低於界,容差使其歸上一級(測試之前提斷言).
- `gradeCount`:位階 >= thr − 1e-9(high)或 <= thr + 1e-9(low)之個數;互補量 1 − c/W 有 120 組不加容差即判錯(前提斷言).稀疏陣列之空位為缺值(審計 F17③).
- `gradeCell`:混合進位;各級數之乘積須為安全整數(逐步相乘、各步 `Number.isSafeInteger`,精確:真值 <= 2^53 − 1 時浮點乘積即真值,真值 >= 2^53 時浮點乘積 >= 2^53;審計 F21①之 `[4, 2^52]` 與外審之 `[3, 3002399751580331]`〔真值 2^53 + 1,修前浮點乘積捨入為 2^53 而放行〕皆拒收);`sizes` 收型別陣列.
- 級與層之整數判定用 wsemi `iseint`(數字字串轉換後有精度遺失者如 `'1.00000000000000001'` 不算整數);`gradeQuantile` 之 k 上限 1e6(r × k 之捨入誤差 <= 1.1e-10,遠小於容差 1e-9;外審指出 k 近 2^53 時錯一級).
- `fitGradeProbs`:各級之實際比例,根數 < `minCount` 退回基本比例;整數計數.
- `evalGradeProbs`:涵蓋率、實際比例、級序、校準(Σ n_k|p_k − ō_k| ÷ N)、Brier、`skill`(參考 = `model.base`,事前可得;兩平方和各以其最大差縮放後求比,機率 1e-300 量級時不因各自下溢而失效)、另回傳 `climate`(評估段之 ō)、`uncertainty` = ō(1 − ō)、`skillClim` = 1 − brier ÷ uncertainty、`reliability`、`resolution`(Murphy:brier = reliability − resolution + uncertainty;審計 F9).
- `oneTailP`:`res.pHigh`/`pLow` 須有此欄;值收數字字串,缺值(含 JSON 往返後之 null)回 NaN,有效數字不在 (0, 1] 者拋錯(外審:修前回傳 −3).
- 自寫之理由:外部套件無分級、無 Brier 與 Murphy 分解;皆為整數計數與平方和,無接近奇異之運算.
- 測試:`test/unit-grade.test.mjs`(與整數之精確判定逐格比對約 200 萬格、逐根定義式、Murphy 恆等式、樣本內、基本比例漂移、退化).

## R9 滾動位階與相關(`rollingRank`、`rollingCorr`、`rollingCorrMean`)

- `rollingRank`:前 W 個同相位有效值(不含當根);**以 jStat `percentileOfScore` 包裝**:strict = 視窗中 < 當根之比例,half = (< 之比例 + <= 之比例) ÷ 2;`ties` 預設 `'half'`(審計 F8:離散量之 strict 兩端不對稱);只用當根及以前之資料.
- `rollingCorr`:近 W 根(含當根);視窗不足 W 根、視窗內任一方有缺值、或任一方於視窗內全同者 NaN(判零只認全同,審計 F11);結果夾於 [−1, 1](捨入可得 1.0000000000000002).`opt.window` 為嚴格鍵(R17).
  - **快速路徑(2026-12-04,第 873 項;`src/core/corr.mjs`)**:`W <= 4096` 且視窗內之值皆為 0 或絕對值在 [2^−200, 2^200] 者,整體 O(n)、與 W 無關——序列切成長 W 之區塊,結尾於區塊 k 之視窗 = 區塊 k−1 之後綴 + 區塊 k 之前綴,各累加 `d = 值 − 原點` 之 Σdx、Σdy、Σdx²、Σdy²、Σdx·dy 再相加.**只做加入、不自累加和移出舊值**:視窗外之值(含缺值、離群值)不參與,離群值移出後不留相消誤差.原點為區塊首值(必在視窗內),大偏移而小變異(1 + ε 級)不失真.五個和以雙倍精度(高位 + 低位;TwoSum 取加法誤差、Dekker TwoProduct 取乘積誤差,同 Ogita–Rump–Oishi 之 Sum2/Dot2)累加,`n·Σd² − (Σd)²` 之相消亦於雙倍精度進行;`r = Cxy ÷ √(Cxx·Cyy)`(先乘後開方,值域內乘積不溢位、不下溢).
  - **直算路徑**:`W > 4096`,或視窗含值域外之值(極大、極小、次正規)者,逐窗直算——減視窗首值(相減溢位時不平移)、2 之冪縮放(指數限 ±1020)、交 simple-statistics `sampleCorrelation`,**與 2026-12-03 版逐位相同**.兩路徑之分流只看當根及其以前(前綴計數),故未來之值不改變過去輸出之逐位.整體 O(n + F·W),F 為實際走直算之完整且無缺值之視窗數(W > 4096 時為全部此類視窗).
  - **W 上限之理由**:直算自身累加離差平方之一階誤差上界約 2·W·2^−53,W = 4096 時約 9.1e-13;快速路徑貼近精確值,兩者之差因而保持在 1e-12 內;W 更大時直算自身可偏逾 1e-12(構造例 W = 12000 偏 1.07e-12),故沿用直算而不改變輸出.
  - **全同**:原點在視窗內,全同一方之 d 恰為 0,其和與平方和恰為 0,得 0 ÷ 0 = NaN(不另設判斷;直算路徑減首值後全為 0 亦同).
  - **缺值**:另有缺值前綴計數直接給 NaN,只為免去直算之耗時(NaN 於累加與直算皆傳播為 NaN;移除該檢查之變異 K12 逐位無差異,列為等價).
  - **已知限制**:與原點(區塊首值或視窗首值)差距懸殊之微小差異可被減法吞掉(絕對誤差為機器精度量級);直算路徑量級混雜(相減溢位而不平移、縮放後極小項下溢)時小項可失去;W > 4096 之直算(同前一版)於構造例之誤差可略逾 1e-12(覆審之例 W = n = 56475、序號對階梯值,R² 偏 1.25e-12,新版與前一版逐位相同),改之須另訂與前一版之相容判準.
  - **採用判準(量測前寫定,未放寬)與結果**:缺值樣式一致;對前一版之絕對差 <= 1e-12;小視窗對 BigInt 精確值凡前一版 <= 1e-12 者新版亦 <= 1e-12;性質案全過.首版(Welford + Chan 之單精度累加、不限 W)經外審構造出跨區塊大視窗偏 1.1e-12、序號對斜坡之 R² 偏 1.3e-12 之反例,改雙倍精度與 W 上限後:固定種子語料 60 萬窗對前一版最大 3.6e-15、隨機模糊 39 萬窗最大 1.9e-15、缺值樣式 0 不一致;W <= 4096 之構造例新版對精確值最大 2.2e-16(前一版 4.2e-13);常見之「滑動加減和」寫法於量級混雜語料誤差可達 1.44,不採.
- `rollingCorrMean`:各 `rollingCorr` 之平均,任一不可算者 NaN.
- 逐視窗之掃描(區塊分解、五個和之累加、缺值與值域外之分流)為 `src/core/corr.mjs` 之 `scanWindows`(回呼式;2026-12-05 自 `corrWindows` 抽出,供 `rollingResid`〔R19〕共用而不另寫一份);`corrWindows` 於其上組相關,算術不變:對前一版逐位相同(隨機語料 16500 組、非 NaN 之視窗 8,944,477 個,Object.is 全同,含缺值、偏移、極端量級、全同段、W = 2 至整長與 4097).
- 測試:`test/unit-rolling.test.mjs`(往回走訪之參考解、兩段式參考解、F8、F11、夾值、因果)、`test/unit-rollingCorrBlock.test.mjs`(對 BigInt 精確值之逐根對拍:區塊界、量級混雜、值域邊界、全同段、缺值、大視窗、因果逐位、O(n))、`test/tools/exactCorr.mjs`(參考解).指令:`npx mocha --no-parallel test/unit-rolling.test.mjs test/unit-rollingCorrBlock.test.mjs --timeout 180000`.

## R10 分段線性回歸(`segmentKnots`、`segmentKnotsAvg`、`regLinearSpline`)

- `segmentKnots(y, minLen, opt)`:最小化 Σ 各段 SSE + lambda × 段數之動態規劃(全域最佳),每段之成本以前綴和 O(1);lambda 之單位為 y 之平方(y 乘 c 時須乘 c² 才得同一切法;`segmentKnotsAvg` 回傳之 lambda 亦為原單位);缺值之點不計入(整點不計、位置保留);回傳 `{ knots, sse, segs }`,`segs[s] = { a, b, n, slope, ya, yb, sse, sst }`(供下游之真值趨勢使用,不另匯出前綴和與區間擬合).
- **尺度**:y 先以 2 之冪縮放(精確)使最大絕對值落在 [1, 2)(縮放之指數限 ±1020,極值時落在此範圍外),動態規劃與 `segmentKnotsAvg` 之 lambda 二分皆於縮放後之單位進行(二分之上界取全段總平方和、停止條件為相對寬度),切法與 y 之尺度無關;輸出(斜率、兩端之值、sse、sst、lambda)換回原單位,真值逾 `Number.MAX_VALUE` 者為 Infinity、極小者依就近捨入為 0 或次正規數(外審第 2 輪:×1e-300、×1e300 之 `segmentKnotsAvg` 回傳之 lambda 為 0 或 Infinity,切法仍正確而 lambda 無法用於重現).外審之例:折線 ×1e-150、×1e-300 修前得一段,×1e300 修前 SSE 為 NaN;`[h, 2h, 3h]`(h = 2^996)修前 SSE 為 NaN.
- **殘差之雜訊**:各段之 sse <= 1e-14 × 該段之 sst 者視為 0(完全共線之資料於原尺度之殘差約 8.9e-16、於 1e300 量級換回原單位時溢位為 Infinity);動態規劃之段成本同樣截零(外審第 2 輪:修前只截回報之 sse,切法與回報不一致).
- lambda = 0 時取 SSE 最小之切法,段數不一定最多(轉折點為相鄰兩段共有;外審之例 `[0, 3, 1, 4, 2, 5]`、minLen 2 一段之 SSE 8.57 小於兩段之 9.17).
- **精度**(審計 F10):前綴和以置中之座標(x' = i − (n − 1) ÷ 2、y' = y − 有效值之平均)與 Neumaier 補償累加,區間和 = (h[b] − h[a]) + (l[b] − l[a]).實測(n = 100000、對數價步長 0.01,段取於末端與中點):段長 >= 14 之 SSE 相對誤差 <= 3e-9(原型 2.4e-4)、段長 3～7 <= 1.3e-5(原型達 1 以上);n = 12609 時各 <= 2e-10、<= 7e-8.剩餘誤差為段內之相消(cyy − slope·cxy),SSE 極小之短段之相對誤差較大,近同值之切法仍可能互換.
- `segmentKnotsAvg(y, avgLen, minLen)`:對 lambda 二分,段數最接近 round((n − 1) ÷ avgLen).
- `regLinearSpline(y, knots)`(原型 `polyFit` 改名,審計 F13):連續折線(一次樣條)之最小平方;設計矩陣每列只有相鄰兩行非 0,以 Givens 旋轉之帶狀 QR 逐列加入(R 為上雙對角,每列至多兩次旋轉,O(n);不形成正規方程式,條件數不平方);y 以 2 之冪縮放使最大絕對值約為 2^511(指數範圍之中央;縮放之指數至多 1023),上下各留約 2^512 倍之餘裕——旋轉之右端(至多 √n × 最大值)與回代之外插不溢位、遠小於最大值之值不下溢(外審之例:常數 1.7e308 修前右端加總溢位而回 NaN;外審第 4 輪:前一版「只在需要時縮放」只防旋轉、未留回代之餘裕,16 點而外插 100 倍、精確解 ±1.5e308 之例回全 NaN,且 2^-900 附近不放大使並存之次正規數於旋轉中失準 30%～41%;改中央縮放後兩者皆精確,外審之隨機對拍 1000 組無新增之 NaN;外審第 3 輪:一律縮至 [1, 2) 時,單位設計 `[1e308, 1e-100]` 之 1e-100 下溢為 0,中央縮放下精確.與 1e308 並存之次正規數仍下溢(相差逾 2^1585 倍)、全為 MAX 之常數之解還原時可因末位之誤差溢位為 Infinity,已知限制);秩不足(某轉折點之相鄰兩段皆無有效點、只有兩個轉折點而有效點只有 1 個、有效點少於轉折點)時回全 NaN(單點之段若可由相鄰之段傳遞則仍滿秩,見下).**秩以有效點之位置結構精確判定**(轉折點上之有效點「釘住」該點;第 s 段之內部有效點數 c[s] >= 2 則兩端可解;c[s] = 1 則一端可解即另一端可解;向右、向左各傳一次,全部可解即滿秩),不依浮點之主元大小.沿革:①第 1 版以「主元 > 0」判奇異,3 萬組含缺值之隨機輸入中有 22 組因捨入得極小正主元而回傳任意之有限值;②改相對門檻(1e-10、後 1e-13)後,外審第 1 輪指出合法之病態例(兩有效點相鄰而轉折點相距 1e6,主元比約 4e-12)被誤判,第 2 輪再指出秩不足之例(有效點 24、49,轉折點 [0, 25, 50])因前一主元僅為主對角之 1.7e-3、連續消去使末主元之誤差放大而越過門檻——固定門檻兩頭不可靠;③結構判秩與 BigInt 有理數消去之秩於 8001 組隨機輸入逐一相同(秩不足 5340、滿秩 2661,0 不符),滿秩者之解皆為有限;④外審第 2 輪指出 Thomas 消去(正規方程式)於結構滿秩之例(轉折點 [0, 89, 178, 267, 356, 445]、各段只有靠右端之 1 個有效點而末點釘住,唯一解全 1)主元連續縮小而回全 NaN,改 Givens 帶狀 QR 後得全 1.病態時之相對精度約為「設計矩陣之條件數 × 機器精度」(上例兩有效點相鄰而轉折點相距 1e6:Thomas 相對誤差約 2.4e-5,QR 約 2.7e-11,外部 QR 約 2.5e-10);資料恰在折線上時結果亦可帶約 1e-16 之相對捨入(JSDoc 範例因而以 toFixed 顯示);條件數極大者(外審第 3 輪:轉折點間距 89、各段只在右轉折點前一根有效、末段兩點,由末段向左逐段傳遞,每段放大約 88 倍)8 個轉折點時首值誤差 0.6%、12 個時極大、170 個時溢位回全 NaN——此為問題本身之病態(回代無漏項),已知限制.外審第 3 輪以有理數精確解對拍:隨機 2000 組(滿秩 1177 組誤差 <= 2.1e-15、秩不足 823 組全 NaN)、窮舉 456 種(滿秩 236 組 <= 7.9e-16).
- **自寫之理由**(〈函數歸屬與數值計算來源〉二.3):simple-statistics `linearRegression`、ml-regression-multivariate-linear、ml-regression-polynomial 皆為單次回歸(每段 O(段長)),動態規劃須評估 O(n²) 段,總 O(n³);ml-regression-multivariate-linear 可解連續折線(帽形基底之設計矩陣),但以稠密 SVD 求解,轉折點 m 個時 O(n·m²) 時間、O(n·m) 記憶體,m 達數千時不可行.外部套件於測試中作參考解.
- 測試:`test/unit-segment.test.mjs`(窮舉切法、逐點之兩段式回歸、F10 精度、退化、`regLinearSpline` 對 ml-regression-multivariate-linear).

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
| `minCount` | `fitGradeProbs` | 嚴格 | 決定哪些級退回基本比例(口徑;R17) |
| `lambda` | `segmentKnots` | 嚴格 | 決定切法(口徑;R17) |
| `layers`、`strataBy`、`minClass`、`regress` | `aucIncrement`、`shiftAucIncrement` | 嚴格 | 決定統計量之口徑(層、迴歸、可計之序列;R13) |
| `c` | `shrinkMean`、`poolByGroup` | 嚴格 | 決定收縮之量(口徑;R17、R22) |
| `minBlock`、`minActive` | `blockSumTest` | 嚴格 | 檢驗設計(何時不給結論;R25) |
| `count`、`step` | `signFlipMaxZ` | 嚴格 | 檢驗設計(翻號次數、起點之步長;R26) |

- 嚴格鍵以 wsemi `getOptReader` 之 `rd.strict`／`rd.strictInt` 讀(給了而無效拋 `invalid opt.<鍵>: must be …`;有嚴格鍵之函數拒非一般物件之 opt:`invalid opt: must be a readable object`,V4);2026-12-04 起上表各鍵皆嚴格(原調校值 `window`、`minCount`、`lambda` 改嚴格,R17),本冊函數已無調校值鍵.數值鍵收數字字串(K7).
- 測試:`test/unit-seriesInput.test.mjs`(嚴格鍵 32 個)、`test/unit-strictOpt.test.mjs`、`test/unit-shrinkMean.test.mjs`(`opt.c`).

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

**盤點指令**:新增 `src/` 之計算函數時,於報告附本表之新列;Grep `from 'simple-statistics'|from 'jstat'|ml-regression` 於 `src/` 得現行採用外部之站點.

## R13 扣除共變量之分層 AUC 增量與其循環位移檢驗(`aucIncrement`、`shiftAucIncrement`)

2026-12-04 收入(使用端之原型之一般統計部分;〈函數歸屬與數值計算來源〉一).屬 R6 之位置對齊之序列函數;內部共用 `src/core/aucInc.mjs`.

**定義**:
- 一序列之值:評估之根 = [lo, hi) 內目標為 0 或 1、各共變量皆為有效數字者;其中分數為有效數字之根上,①分數對 1 ~ 2 個共變量(含截距)最小平方取殘差;②依分層之共變量(`covariates[opt.strataBy]`,須為 [0, 1] 之位階;其他共變量為一般數值)之 k 等分(`opt.layers`,預設 10)分層,層之式即 `gradeQuantile`(含容差 1e-9,R8);③各層之 U(Mann–Whitney,同值取半)= simple-statistics `wilcoxonRankSum` 之秩和 − P(P + 1) ÷ 2(秩與秩和為半整數,P × N <= 2^53 時無捨入);值 = (Σ U − 0.5 Σ P×N) ÷ Σ P×N(無正負皆有之層者 NaN).
- 統計量 = 可計之序列(上列之根中正、負皆 >= `opt.minClass`,預設 30)之值之等權平均(有限值;同 `shiftAuc` 之 `meanFinite`).`opt.regress` 為 false 時不迴歸,`opt.layers` 為 1 時不分層;兩者皆是時一序列之值即 AUC − 0.5.
- 檢驗:位移 sh 時第 i 根(目標、共變量、層之位置)配 `score[lo + ((i − lo) − (sh mod span)) mod span]`(分數移動、其餘不動;與 `shiftAuc` 之「目標移 +sh」為同一組配對),迴歸與分層於每個位移重算;可計之序列以實際之對齊判定、各位移沿用(實際不可計者不入任何對照);位移之檢查、單尾 p、z、`nMissing` 皆沿用 `core/shift.mjs`(`readShifts`、`nullSummary`;R7).回傳之形同 `shiftAuc` 另加 `eligible`.
- 單層、無迴歸、各序列皆可計時與 `shiftAuc` 之讀數:v、nul 差至多 1 ulp(本函數以 (Σ U − 0.5 Σ W) ÷ Σ W 一次相除,`shiftAuc` 為 U ÷ W − 0.5),p、`nShift`、`nMissing`、`pMin` 相同(同值容差 1e-13 遠大於 1 ulp).

**退化與接近奇異之處置(自寫之部分;寫明判準)**:
- 分數於所用之根全同 ⇒ 殘差全為 0(`exact` 為 true).
- 共變量於所用之根全同 ⇒ 不入迴歸(無變異,與截距共線);兩者皆有變異而 1 − r² <= 1e-12(`COLLINEAR_REL`;r 為兩者之相關,經本套件之 `core/corr.mjs` 單一視窗,R9)⇒ 視為共線,只以分層之共變量迴歸(其全同時改用另一個);完全共線時兩者之配適值相同,殘差與取哪一個無關.
- 無共變量可用 ⇒ 只有截距,殘差之次序同分數,直接以分數計(免減法之捨入合併相異之值).
- 殘差平方和 <= 1e-16 × 分數之離差平方和(`FIT_REL`)⇒ 視為完全由共變量解釋,殘差全取 0.理由:完全解釋時之殘差只剩捨入,其次序任意,位階型之 AUC 會把捨入變成 ±0.5 以內之假增量(使用端之原型於「分數 = 1 − 共變量」得非 0 之值,其測試亦註明此類殘差「無定義之意義」).實測(兩共變量之線性組合,1 − r² 為 1e-2 ~ 1e-12):未截零之 SSE ÷ SST <= 6e-21;加上 1e-6 之真實殘差者不截零(72 例 0 誤截).代價:真實殘差小於分數離差之 1e-8 者亦視為 0(位階型分數之解析度為 1 ÷ 視窗長,遠大於此).
- 迴歸前分數與各共變量先各減首值(相減溢位時不平移)、再以 2 之冪縮放使最大絕對值落在 [1, 2)(含截距之最小平方對平移與正之縮放不變,殘差只差正之常數倍,次序不變);平方和於 2^±700 之量級不溢位或下溢.減首值之理由(2026-12-04 審計):大偏移而小變異時(分數 1e12 + 8u 恰為共變量 u 之仿射)逐項加總之平均之捨入成為殘差之常數位移,SSE 計入之而判不出完全解釋,殘差之末位次序被 AUC 讀成 −0.147 之假增量.

**外部套件查核(R12 之新列;2026-12-04,版本同 R12)**:

| 函數 | simple-statistics | jstat | ml-regression-multivariate-linear | ml-regression-polynomial | 採用 |
|---|---|---|---|---|---|
| `aucIncrement`、`shiftAucIncrement` 之迴歸 | `linearRegression`:單變量、置中累加(斜率與殘差之中心同式) | `models.ols`:可多變量,但以 `jStat.QR` 之完整 Householder 分解形成 n × n 之 Q(n = 6000 時 3600 萬元素),O(n²) 之記憶體與時間,於序列長度數千至數萬不可行;另無共線之防護(`jStat.inv` 遇奇異回 NaN) | 可多變量,但以正規方程式(X'X 之 SVD 反矩陣)求解,條件數平方:兩共變量之完全線性組合,1 − r² 為 1e-8、1e-12 時殘差之均方根達分數離差之 1.5e-8、2.4e-4(實測;置中與縮放後亦同),截零之判準分不出捨入與真實之殘差,屬「外部實作有缺陷而無法以包裝避開」 | 單變量多項式,無多變量 | **外部**:`linearRegression`;兩共變量以 Frisch–Waugh–Lovell 定理組三次(數學上即含截距之兩變量最小平方,不形成正規方程式);ml-regression-multivariate-linear 作測試之參考解(條件良好之資料) |
| 層內 U | `wilcoxonRankSum`(同值中位秩) | 無 | 無 | 無 | **外部**:`wilcoxonRankSum`(同 R12 之 `rocAuc`) |
| 層 | — | — | — | — | 本套件之 `gradeQuantile`(R8) |
| 共線之判準之相關 | `sampleCorrelation` | `corrcoeff`(無補償) | 無 | 無 | 本套件之 `core/corr.mjs`(R9) |
| 位移、p、z | — | — | — | — | 本套件之 `core/shift.mjs`(R7) |

**同類函數之現有落點查核**:`rocAuc`(單序列 AUC)、`shiftAuc`(AUC 之循環位移檢驗;其 `strata` 移動目標而層不動,檢整段之無關,不檢層內增量)、`gradeQuantile`(分層)、`regLine`(單變量迴歸,預設回 Promise,過濾無效點而非位置對齊,只回係數)、`regMpLine`(多變量,透傳 ml-regression-multivariate-linear 而有上列之條件數問題、不過濾);皆不提供「扣除共變量後之層內增量」,故新增;分層、U、位移、p 皆沿用上列既有之函數與內部共用.

**已知限制**:分數與目標皆持續(如位階化之慢分數)時,對照之獨立對齊少,完整循環群亦可偏寬鬆(R7 之已知限制);`makeShifts` 之 `margin` 預設 0,`margin` > 0 剔除最近之對照而更寬鬆(使用端之原型曾以最小位移〔數十日之 margin〕換取對照之獨立性,本函數不內建);須以同結構之無訊號資料模擬校準.層之容差與使用端原型之「floor(k r)」不同:浮點恰低於等分界之位階(如視窗 180 之 (1 + 71) ÷ 360)本套件歸上一層、原型歸下一層(與 `gradeQuantile` 一致,R8).

**使用端原型之對拍(2026-12-04;原型之程式只讀;合成資料)**:單序列之值(1 共變量,含無迴歸單層)80 值、(2 共變量,依第 2 個分層)40 值皆逐位相同;多序列之循環位移(主統計量與兩共變量,各 4 組 × 60 個位移)488 值,差至多 5.6e-17(跨序列之平均:原型為依序加總,本套件為縮放後之補償加總),p 8 / 8 相同;以 `rollingRank`(視窗 180)產生之位階 20 組逐位相同(56400 根中無界下之位階).對拍時為減首值修正前之版本;修正後與修正前於合成資料 120 組(含位階化而多同值之分數、位移檢驗)720 值逐位相同.

**測試**:`test/unit-aucIncrement.test.mjs`(參考解對拍〔ml-regression-multivariate-linear + 窮舉 AUC + 定義式之層〕6 組種子 × 6 種設定、跨序列與可計、退化〔rocAuc − 0.5、分數 = 共變量之仿射、全同、兩共變量之線性組合含近共線、偏移遠大於變異之精確仿射〕、共線之判準、層之容差、量級 2^±700(含相減溢位之值)、方向、缺值與數字字串、輸入之檢查與 K9、不可讀之陣列、匯出;檢驗:與 `shiftAuc` 之讀數、位移之定義式與方向、可計之沿用、不可算之對照、相位、完整循環群之第一型錯誤).收件時變異 22 項皆殺(鏡像上;見 `sgud/exp/experience.md`),審計修正另 5 項皆殺.合成資料與抽樣之位移(`makeShifts`)經 wsemi `pseudoRandom`(1.9.100 起為標準 MT19937);測試不寫死依 seed 而來之值,鑑別力之前提取跨種子之最大差、統計之門檻寬於抽樣誤差,已於 1.9.100 之原序列與種子位移之序列下跑過.本函數本身不用亂數(位移由呼叫端給).指令:`npx mocha --no-parallel test/unit-aucIncrement.test.mjs --timeout 180000`.

## R14 無訊號之合成面板(`fitSurrogatePanel`、`makeSurrogatePanel`)

2026-12-04 收入(使用端之原型之一般統計部分;〈函數歸屬與數值計算來源〉一).屬 R6 之位置對齊之序列函數(位階序列之缺值保留位置);內部共用 `src/core/surrogate.mjs`.

**定義**:
- 面板 = 多條等長(同一時間格點)之位階序列 `{ value, lo, hi }`(value 之有效數字須在 [0, 1];各序列只用 [lo, hi)).
- `fitSurrogatePanel`:各序列之 lag-1 自相關 r(相鄰兩根皆有值之對,至少 30 對,否則 0)換到常態尺度 φ = 2 sin(π r ÷ 6)(高斯關聯結構下,位階之相關與常態之相關之關係),夾於 ±0.999;每兩序列於範圍之交集內共同有值之位置(至少 30 對)之相關之平均 rhoU,rho = 2 sin(π rhoU ÷ 6) 夾於 [0, 0.99](無可用之對者 0);phiC = φ 之平均(夾於 ±0.999);psi = (φ − rho × phiC) ÷ (1 − rho)(夾於 ±0.999).回傳 `{ phi, rho, phiC, psi, rhoU, nPair }`.
- `makeSurrogatePanel(model, series, opt)`:共同成分 c 為係數 phiC 之平穩、單位變異之 AR(1)(首根 N(0, 1),其後 x = a x + √(1 − a²) N(0, 1)),範圍為各序列 [lo, hi) 之聯集之首末;各序列成分 e 為係數 psi[j] 之 AR(1),範圍為該序列之 [lo, hi);值 = Φ(√rho c + √(1 − rho) e);只在 [lo, hi) 內 value 為有效數字之位置有值,其餘 NaN.常態亂數之次序固定:先共同成分、再依序列之序.
- 亂數:`opt.seed`(預設 1;wsemi `pseudoRandom`)或 `opt.rng`(自給之 [0, 1) 函數,回傳值逐一檢查;與 seed 擇一;同 `makeShifts`).可播種之均勻亂數歸 wsemi(套件主控之裁定:同類函數歸同一自有套件,各套件不自寫).相依下限 `wsemi ^1.9.100`(2026-12-04):1.9.99 以前之 `pseudoRandom`(`mag01` 未給 `[0, MATRIX_A]`)非 MT19937 且品質有缺陷(300 個種子各 20000 個均勻亂數,KS 超過 99.9% 臨界值者 17 個;1.9.100 者 0 個),不得降回.本套件之測試不寫死依 seed 而來之值(合成以「同一亂數源之參考實作」比對;凡斷言統計性質之案以 `test/tools/refRng.mjs` 經 `opt.rng` 傳入,KS 之門檻取 99.9% 之臨界值),1.9.100 之原序列與種子位移之序列下皆綠.
- **Box–Muller 之歸屬**(套件主責 2026-12-04 定,原則 16、18):留本套件(`src/core/surrogate.mjs`)——均勻換常態之抽樣屬統計分布之抽樣,目前只有本套件使用;可播種之均勻亂數仍用 wsemi.他套件需要時再依 wsemi 收錄原則提升.使用端之 `rng` 持續回 0(屬 [0, 1) 之值)時重取以 1000 次為限,逾限拋 `invalid opt.rng: must be a function that returns non-zero numbers within [0, 1)`(修前無窮重取而卡死).

**外部套件查核(R12 之新列;2026-12-04,版本同 R12)**:

| 部分 | simple-statistics | jstat | 本套件既有 | 採用 |
|---|---|---|---|---|
| 相關(lag-1、跨序列) | `sampleCorrelation`(全同時捨入可得 ±1) | `corrcoeff`(無補償) | `core/corr.mjs`(R9;全同者 NaN、夾值) | 本套件既有之包裝(單一視窗) |
| 平均(rhoU、phiC) | `mean`(補償加總) | `mean` | — | **外部**:`mean` |
| 常態分布函數 Φ | `normalDistribution(x, 0, 1, true)`、`errorFunction`:erfc 之有理近似,相對誤差約 1.2e-7;`cumulativeStdNormalProbability`:四位小數之查表 | `normal.cdf` = 0.5(1 + erf(x ÷ √2)),erf 之級數近似 | `src/jStat.mjs` 之 `normal.cdf` | **外部**:jStat `normal.cdf`(較 simple-statistics 精確;使用端之原型用與 `errorFunction` 同式之近似,其差即對拍之 4.2e-8) |
| 常態亂數 | 無常態抽樣(有 `sample`、`shuffle` 等) | `normal.sample`、`randn`:亂數源為模組全域之 `jStat._random_fn`(`setRandom` 改之即改到同一行程之其他使用者,非可重入,不能逐次播種) | `sampleRandom('normal')`:經 jStat、不可播種、回 Promise | **自寫**:Box–Muller(兩行之定義式;理由:已依賴之套件無可逐次播種之常態抽樣);以 KS 檢定(均勻性)與參考實作逐位相同驗證 |
| AR(1)、組合 | 無 | 無 | 無 | 自寫(遞推之定義式) |

**同類函數之現有落點查核**:`sampleRandom`(依分布抽樣,不可播種、無自相關與共同成分)、`makeShifts`(循環位移之對照,另一種無訊號之對照);皆非「保留自相關與同時相關之合成面板」,故新增.

**已知限制**:AR(1) 只保留 lag-1 之記憶(長記憶之慢分數之合成會比實際「快」,以之校準可能仍偏寬鬆);跨序列只保留平均之同時相關(各對不同時以平均代之),不保留落後之交叉相關;均勻亂數之解析度 2^-32 使常態之尾端約至 ±6.7;合成之值經 Φ 後可為極接近 0 或 1 之值.

**使用端原型之對拍(2026-12-04;原型之程式只讀;合成資料 8 組、序列 3 ~ 6 條、長度 3000 ~ 3959)**:參數 104 值,最大差 2.2e-15(相關之算法不同:原型為直接公式,本套件為 `core/corr.mjs` 單一視窗);合成之面板以原型之亂數源為 `opt.rng`(餵原型之參數)372336 值,最大差 4.2e-8,全部為 Φ 之近似之差(以 jStat 之反函數還原 x 後以原型之 Φ 重算,差至多 6.7e-16);缺值之位置 379896 / 379896 相同.

**測試**:`test/unit-surrogatePanel.test.mjs`(參數對定義式之參考解〔兩段式之相關〕4 組種子、對數不足 30、全同、負相關之夾值、phi 之夾值、交集之長度、psi 之式;合成對參考實作〔先取全部常態亂數再組裝〕逐位相同〔seed 與 rng、序列之序反轉〕、缺值之位置、值域、再估計 ≈ 原參數、無結構時之 KS 均勻性、均勻亂數為 0 之重取、輸入之檢查與 K9、不可讀之陣列、匯出).變異 22 項皆殺(鏡像上).指令:`npx mocha --no-parallel test/unit-surrogatePanel.test.mjs --timeout 180000`.

## R19 滾動最小平方直線之殘差(`rollingResid`)

2026-12-05 新增(使用端之回饋:檢驗某量是否只是另一量之換寫,視窗以根數為單位、與時間基底無關,各週期之序列皆可直接用).屬 R6 之位置對齊之序列函數;內部共用 `src/core/resid.mjs`,逐視窗之掃描共用 `src/core/corr.mjs` 之 `scanWindows`(R9,不另寫一份).

**定義**:
- `rollingResid(y, x, opt)`:第 i 根 = y[i] − (a + b·x[i]),直線 y = a + b·x 為 x 與 y 於近 W 根(第 i − W + 1 至 i 根,含當根)之最小平方迴歸.視窗不足 W 根、視窗內任一對(x, y)有缺值、x 於視窗內全同者 NaN(判零只認全同,不以帶尺度之容差判定,同 R9);y 於視窗內全同者殘差恰為 0;W = 2 時直線通過兩點,殘差恰為 0(兩點 x 相同者 NaN).輸出之 −0 一律為 +0(次正規量級之殘差下溢為帶號之 0).
- **引數次序**:迴歸之慣例(被解釋量在前):y 為取殘差之量,x 為被扣除其線性部分之量;與對稱之 `rollingCorr(x, y)` 不同,JSDoc 與 README 載明(照 `rollingCorr` 之 (x, y) 寫法呼叫得反向迴歸之殘差).
- **opt**:`window`(整數 >= 2,預設 180 同 `rollingRank`,嚴格鍵,R11、R17;失敗訊息 `invalid opt.window: must be an integer of at least 2`);`calcFit`(布林,預設 false,嚴格鍵:決定回傳之形;誤給時下游取欄得 undefined 而不報錯,故不依 K3 退回預設,同 `useRegIntercept`)——true 時回 `{ resid, slope, intercept }`(三個一般陣列,等長,NaN 之位置相同),否則回殘差陣列.
- **輸入**:x、y 依 R6(非有效數字為缺值、保留位置;數字字串轉數值),先檢 y 再檢 x,長度須相等(`invalid x: must be an array with the same length as y`),再讀 opt.只用當根及其以前之資料.

**算法**:
- 快速路徑(`W <= 4096` 且視窗內之值皆為 0 或絕對值在 [2^−200, 2^200]):`scanWindows` 之回呼取得視窗之五和(Σdx、Σdy、Σdx²、Σdy²、Σdx·dy;d = 值 − 區塊首值,雙倍精度,只做加入,R9).斜率 b = Cxy ÷ Cxx(Cxy = W·Σdxdy − ΣdxΣdy、Cxx = W·Σdx² − (Σdx)²,皆於雙倍精度相消);殘差 = [(W·dy − Σdy) − b·(W·dx − Σdx)] ÷ W,其中 W·d − Σd 以 TwoProduct 取回乘積之誤差並計和之低位;截距 = (y0 + Σdy ÷ W) − b·(x0 + Σdx ÷ W).O(n),與 W 無關.`resid`、`slope`、`intercept` 只用 Σdx、Σdy、Σdxdy、Σdx²,不用 Σdy²(其平方於 y 達 1e300 量級時溢位,故值域判斷須兩方皆看).
- 直算路徑(其餘之視窗,含 `W > 4096`):逐窗 ①減視窗首值(相減溢位時不平移) ②2 之冪縮放使最大絕對值落在 [1, 2) ③補償加總(simple-statistics `sum`)之平均 ④離差之和、平方和、乘積和(以離差之和修正平均之捨入:Σe² − (Σe)² ÷ W) ⑤殘差除以 y 之縮放因子還原.O(W) 每窗.
- **直算路徑之 `calcFit`**(2026-12-05 收件修):斜率 = b·(x 之縮放因子 ÷ y 之縮放因子),b 恰為 0 者直接取 0;截距 = ȳ − (b·(ox·scx + x̄'))÷ scy,即以縮放後之 x 平均求積、不經斜率.兩因子之比可超出雙精度範圍(x 次正規而 y 近 2^996 等):原式 0 × Infinity 與 Infinity × 0 使 `slope`/`intercept` 為 NaN 而 `resid` 有值(違反「NaN 之位置相同」),有限之截距成為 ±Infinity,斜率下溢時截距差一倍.斜率之真值超出範圍者為 ±Infinity.**減首值與離差和之修正互為備援**(各只做其一者,誤差皆 <= 4.4e-16 × 尺度,62,200 個對抗之窗中無一窗只有其一失準;兩者皆不做,誤差達 0.3 ~ 1,測試之變異 O11 殺),保留兩者:減首值使全同者之離差恰為 0.
- **為何自寫(R12)**:已依賴之 4 個外部套件皆只有單一視窗之迴歸,無滾動、無殘差輸出;simple-statistics 8.0.0 之 `linearRegression` 為平均先行之兩段式(無補償、輸入為 [x, y] 對之陣列,逐窗 O(n·W) 且每窗配置 W 個對),於大偏移而小變異之誤差(對 BigInt 精確值之殘差誤差,W = 42 之格點資料):無偏移 0、偏移 2^30 為 1e-7、2^40 為 5e-5(另一組 W = 10 ~ 100 之格點得 3e-7 ~ 9e-4);jStat `models.ols` 77(2^30)、3e8(2^40);ml-regression-polynomial degree 1 為 NaN(2^30)、7e-2(2^40);ml-regression-multivariate-linear 0.5(2^30 與 2^40).本函數對同資料之誤差 <= 2.2e-16.須 O(n) 方與 `rollingCorr` 同族之使用量相稱(合成之 [0, 1] 內之量,n = 200000:平均先行之直算於視窗 180 為 42 ms、視窗 1080 為 221 ms;本函數 43 ms、30 ms).

**採用判準(量測前寫定,未放寬)與結果**:
- 殘差之誤差以「視窗之相消尺度」S = max_k(|y_k − ȳ|, |b·(x_k − x̄)|) 為單位:|r − r_exact| <= 4e-15 × S(約 18 ulp);斜率誤差 × x 離差 <= 8 × TOL × S;截距誤差 <= TOL × S + 8 ε (|ȳ| + |b x̄|).參考解:`test/tools/exactResid.mjs`(BigInt 有理數,雙精度視為精確,和式與離差式互證;商取 134 位元以上,不因量級溢位).
- 實測(對抗語料,逐根對精確值):隨機、相關、離散、近定值(1 + 數 ulp)、偏移 2^30、2^40、1e12 之格點(x、y 各自或皆偏移)、1 + k·2^-40(1e-12 量級之變動)、尖峰(1e12、1e10)進出視窗、階梯位準、完全線性、序號對漫步、2^±300 與 1e±300 量級、次正規數、值域邊界(2^±200)、相減溢位(±1.7e308)、W 至 5000(含 4096、4097 之界)——殘差之最大誤差 4.4e-16 × S.
- **當根尺度**(區塊首值為遠離之離群值而差值可精確表示,2^40 對 1/1024 之格點):以 |y_i − ȳ| + |b||x_i − x̄| 為尺度,本函數 4e-17 ~ 9e-17;不取回乘積之誤差者 4.6e-14(W = 1000)、2.0e-13(W = 3000),不計和之低位者 3.3e-14 ~ 1.3e-13(W = 1000、3000、4096).兩者於窗尺度下 <= 2.5e-16,窗尺度測不到,故另設此案(測試「區塊首值為遠離之離群值」).
- **對 `rollingCorr` 之不變**:`scanWindows` 抽出後 `rollingCorr`、`rollingCorrMean` 對前一版逐位相同:16,500 組(W = 2、3、5、13、42、100、4096、4097、n、n + 1;缺值、偏移、2^±300 與 1e±300 混雜、全同段),非 NaN 之視窗 8,944,477 個,`Object.is` 全同.
- **對「平均先行之兩段式逐窗直算」(simple-statistics `linearRegression` 之算法)之逐值重現**(2026-12-05;合成之 [0, 1] 內之量,n = 200000,視窗 180 與 1080):有值/無值之位置 0 不符;逐位相同者 2.2%、0.8%(運算次序不同,不可能逐位相同);最大絕對差 1.2e-15、3.4e-15(量之尺度為 1);相對差超過 1e-12 者 330、822 個,皆為殘差 1e-7 量級之近相消值(最大相對差 2.7e-10、5.2e-8);對精確值(抽 1004、1007 個):直接寫法之最大絕對誤差 7.8e-16、2.1e-15,本函數 1.1e-16、1.7e-16,本函數較近者 91%、97%——差異之來源為直接寫法自身之捨入.
- **變異驗證**(47 項,錨點各恰 1 次;對 `test/unit-rollingResid.test.mjs`):殺 40,存活 7 項皆有據:O2、O7(直算路徑不減首值)、O8(不修正平均之捨入)為互為備援(各只做其一者精度同,成對移除之 O11 殺;隨機對拍 62,200 窗 0 窗只有其一失準);P5(移除「視窗大於序列長度即返回」)等價(其後之迴圈不進入:`W > 4096` 時直算之迴圈 0 次,`W <= 4096` 時 `s < 0` 全跳過,只多配置記憶體);N6(缺值前置判斷只看 y)等價(x 缺值經 NaN 傳播使 Cxx 為 NaN 而無值);Q8(截距不計和之低位)等價於 ulp 之下;Q9(`W > 4096` 改走快速路徑)精度等價(W = 4097、5000 之抽樣仍 <= TOL,只影響速度).殺者之要點:N5(缺值前置判斷整個移除)被殺——W = 2 時殘差取 0 而不讀 y,缺值前置判斷為必要而非冗餘;N7(值域判斷只看 x)被殺:y 為 1e300 量級時快速路徑之 TwoProduct 於 `SPLIT × a` 溢位而使 Σdxdy 為 NaN.
- 另:修前紅(未實作之版本):新增測試檔於 pristine 之 `src` 載入失敗(`ERR_MODULE_NOT_FOUND`);修改之三個既有測試檔對 pristine 之 `src`:`unit-seriesInput` 失敗 4 案、`unit-optRead` 失敗 3 案、`unit-windowOpt` 載入失敗.

**收件之獨立重驗(2026-12-05)**:`rollingCorr`、`rollingCorrMean` 對 1.0.100 之 `src` 另以自寫差分(兩組種子,30,444 組、非 NaN 之位置 3,579,170 個,`Object.is` 0 不同;工具先以 1 ulp 之變異證明會偵出);變異抽樣 15 項(四類各 >= 3)皆殺,另自行植入 8 項殺 7、存活 1(區塊走訪次序反轉:各區塊自成一體、結果依索引寫入,等價);存活者之等價理由以對抗窗(全同、ulp 級變動、混雜量級)與逐位對拍重驗:O2、O7、O8、P5、N6、Q8 同輸出或同精度,Q9 於 W = 4097、5000 之抽樣 <= 2.6e-16 × 尺度,成對移除(O11)誤差 0.83 × 尺度.本檔所載 R12 之偏移誤差另以格點資料重量:`linearRegression` 於 2^30 約 3e-7、2^40 為 5e-4 ~ 1.3e-3,本函數 5.6e-17 ~ 2.2e-16.

**已知限制**:①殘差為差值,絕對誤差約 ε × 視窗內 y 與 b·x 之離差,殘差幾乎相消時相對誤差大(上列對直接寫法之相對差即此);②截距於 x 遠離 0 時為相消之量(約 ε × |b·x 平均|,2^40 偏移之格點資料對精確值 <= 8 ε(|ȳ| + |b x̄|),等於其值之 ulp 級);③`W > 4096` 逐窗直算 O(n·W)(上限沿用 `rollingCorr` 之 4096,為使 `rollingCorr` 對前一版之相容;套件主控 2026-12-05 裁定維持,不提高);④區塊首值(原點)為遠離之離群值而 `值 − 原點` 不可精確表示時,其餘值之細節被捨去(同 R9;原點必在視窗內,故其影響與離群值之槓桿同量級);⑤次正規數量級之結果可錯排或下溢.

**測試**:`test/unit-rollingResid.test.mjs`(76 案,含極端量級之斜率溢位/下溢與三陣列 NaN 位置一致:手算之小例〔−1/6、−1/3、1/3、−0.2、斜率 0.6、截距 2.2、−3/14、13/14〕、參考解自驗、對暴力寫法 60 組、隨機等 ~30 族對精確值〔逐根、殘差 + 斜率 + 截距〕、[類①]大偏移(5 種偏移、1e-12 量級之變動、前提:外部單窗迴歸之誤差、離群值移出不留誤差、2 之冪縮放、當根尺度之案)、[類②]退化(x 全同〔含 0.1 等〕、y 全同、空陣列、完全線性、視窗 2、次正規)、[類③]參數(視窗 = n 與超出、無效值全表、預設、calcFit、opt 與輸入陣列之檢查)、[類④]非有效值 16 種於 x、y 之各位置與區塊界、因果、O(n)、匯出);既有之 `unit-seriesInput`(嚴格鍵 26 個)、`unit-windowOpt`(rollingResid 之視窗鍵 4 案)、`unit-optRead`(盤點守門)同步.指令:`npx mocha --no-parallel test/unit-rollingResid.test.mjs --timeout 180000`.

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

## R25 相依序列之總和之塊和檢定(`blockSumTest`;2026-12-25)

**三層表**:

| 層 | 內容 |
|---|---|
| 定義 | 相鄰各期相依之序列 x(n 個)之總和之標準誤,以連續而等長之塊之和之變異數估計:塊長 L 時 se = √(V × n ÷ L),z = Σx ÷ se,於自由度 floor(n ÷ L) − 1 之 t 分布求單尾 p |
| 演算法 | 重疊批次平均(overlapping batch means):V 為每個尚有 `minBlock` 個完整塊之切點(0 … min(L, n − minBlock × L + 1) − 1)之完整塊和之樣本變異數之平均;多個塊長取 se 最大者(同值取 `lens` 中較前者).已知缺陷:塊數少時變異數之估計起伏大;相依長於塊長時低估;取最大者之自由度隨資料改變 |
| 實作 | `src/blockSumTest.mjs`:先以 2 之冪縮放;視窗和 O(n)(區塊後綴 + 前綴,雙倍精度之累加用 `core/corr.mjs` 之 `addInto`);變異數為 simple-statistics `sampleVariance`(各切點先減其首塊之和);p 為 jStat `beta.cdf` |

**規則**:
1. **p 不用 jStat `studentt.cdf`**:其內部以 −z + √(z² + df) 組引數,z = 1e8 時相消而得 0;自由度 1e6 且 z 近 0 時誤差 3.5%.改用恆等式 P(T >= z) = I_{df ÷ (df + z²)}(df ÷ 2, 1 ÷ 2) ÷ 2(`beta.cdf`),與高精度參考值之相對差 <= 3e-7(p 自 1e-130 至 0.5).p 之下限為 `Number.MIN_VALUE`,不回 0(`oneTailP` 只收 (0, 1]).
2. **判零只認全同**(同 `shiftMeanDiff`):不設與尺度有關之容差.x 全同者全部統計量 NaN;某塊長之各切點之塊和皆全同者(如週期恰為該塊長),該塊長 NaN 且不參與取最大.**視窗和不得改為前綴和相減**:相距塊長整數倍之視窗須以相同次序運算,內容相同之塊才得位元相同之和,否則捨入之殘差被當成變異.
3. 缺值:`sum` 與統計量皆 NaN,`nMissing` 為個數;不略過、不當 0.完整塊數 < `opt.minBlock` 之塊長使整體亦 NaN,**不改用較短之塊**(改用短塊即改用較寬鬆之檢驗而不告知).`nActive` 以最短塊長、起點 0 計,末塊不足亦計.
4. 起點無關:V 對全部切點取平均,結論不取決於自哪一個元素起切;仍隨塊長改變,故回傳 `each`.
5. 不四捨五入;真值逾 `Number.MAX_VALUE` 者 NaN.

**與原算法之對拍**(塊長 7、14、28;8 種序列各 400 筆,長度 40 ~ 309;有值之時機、總和、標準誤、z、所取之塊長全同):差異只有——原算法四捨五入至 6 位(p 最大差 5e-7)、以 `null` 表示不可算(本函數 NaN)、以相對於尺度 1e-12 之容差判零(本函數只認全同).

**誤判率與檢出率**(模擬;判準與條件先寫定;`lens` [7, 14, 28]、期望值 0、單尾 p <= 0.05;各 20,000 組,標準誤 <= 0.36 個百分點;人造序列):

| 序列 | 182 個元素 | 301 個元素 |
|---|---|---|
| 逐元素獨立 | 3.3% | 3.7% |
| 每 14 個元素換一次狀態 | 5.5% | 5.9% |
| 狀態長度隨機,平均 14 | 9.5% | 10.2% |
| 狀態長度隨機,平均 21 | 12.6% | 12.7% |
| 每 56 個元素換一次狀態(長於最長之塊) | 16.7% | 15.4% |
| 整塊偏態:每 28 個元素一塊,0.9 之機率 +1/3、0.1 之機率 −3 | 48.6% | 32.2% |
| 同上而正負號相反 | 1.5% | 1.9% |

檢出率(期望總和為標準差之 2.5 倍、每 14 個元素換一次狀態):56、84、182、301 個元素為 44.6%、60.0%、76.1%、79.8%;標準差已知時約 81%.

**測試**:`test/unit-blockSumTest.test.mjs`(與 `test/tools/exactBlock.mjs` 之 BigInt 定點參考解逐值比對;手算例;同值取較前者;判零;缺值、塊數不足、活躍塊數;極端量級;輸入檢測).指令:`npx mocha --no-parallel test/unit-blockSumTest.test.mjs --timeout 180000`.

## R26 整塊翻號之族內校正(`signFlipMaxZ`;2026-12-25)

**三層表**:

| 層 | 內容 |
|---|---|
| 定義 | M 條同一時間軸之序列,零假設為各塊之和以 0 為中心對稱且塊間獨立;統計量 z = Σb ÷ √(Σb²)(b 為塊和);族內單尾 p 為翻號後「全部序列之最大 z」不小於該序列之 z 之比例(Westfall–Young 之 max-T,重抽方式為整塊翻號) |
| 演算法 | 同一塊之正負號用於全部序列;2^K <= `count` 時窮舉(含實際之一組),p = 個數 ÷ 2^K;否則抽 `count` 次,p = (1 + 個數) ÷ (1 + `count`) |
| 實作 | `src/signFlipMaxZ.mjs`;各序列與其塊和各以 2 之冪縮放;亂數 `core/rng.mjs`;同值容差 1e-9(同 `familyMaxZ`,算同值,保守) |

**規則**:
1. 頭尾不足 `len` 之塊**皆保留**:各起點之分子皆為序列之總和.捨去者各起點檢的是不同之量.
2. K 只計「至少一條序列之塊和不為 0」之塊:全部皆 0 之塊翻號無作用,計入只使 `pMin` 虛低、並使應窮舉者改為抽樣.塊和全為 0 之序列之 z、p、pRaw 為 NaN,不參與最大值.
3. 缺值、長度不一、空者拋錯(帶索引):缺一個元素即使該塊之和無意義,補值由呼叫端決定.
4. 不併入 `familyMaxZ`:該函數雙尾、以循環位移為對照,零假設不同.
5. **起點**:預設塊界自第 0 個元素起算.給 `opt.step` 時另取起點 step、2 × step、…(小於 `len`),各序列之 p 與 pRaw 取**各起點之最大者**;z 取 p 所在之起點者;`nBlock`、`nFlip`、`pMin` 為塊數最少之起點者(塊和全為 0 之起點沒有參與檢定,不計;否則 p 會小於 `pMin`);`exact` 為各起點皆窮舉.不得改為取平均或中位數(下表:誤判率逾名目).
6. **捨入殘差不判為 0**:理論上為 0 而只剩捨入殘差之序列照常給 p(判零只認全同,同 `blockSumTest`);由呼叫端先歸零,寫於 JSDoc.

**起點合併法之選擇**(判準先寫定再模擬:①每格誤判率 <= 5% + 2 倍標準誤〔5.31%;超過在 2 ~ 3 倍標準誤間者以 4 倍次數重跑,實際無此情形〕;②符合者取平均檢出率最高者,差在 2 倍標準誤內者取對起點最不敏感者,再同者取最簡單者).塊長 28、步長 7、各起點窮舉;每格 20,000 組,誤判率之標準誤 0.154 個百分點;序列互相獨立;效果為一條序列之期望總和為其標準差之 2.5 倍.每格為「誤判率/檢出率」(%):

| 序列 | 元素個數 | 條數 | 只用起點 0 | 取最大 | 取平均 | 取中位數 | 2 × 平均 |
|---|---|---|---|---|---|---|---|
| 獨立 | 182 | 1 | 4.92/68.42 | 1.79/53.94 | 3.81/69.30 | 4.12/69.53 | 1.30/46.46 |
| 獨立 | 182 | 6 | 4.51/29.75 | 0.49/12.32 | 1.66/24.24 | 2.17/26.92 | 0.39/10.35 |
| 獨立 | 182 | 20 | 4.76/13.11 | 0.20/2.80 | 0.80/7.07 | 1.45/9.24 | 0.14/2.25 |
| 獨立 | 301 | 1 | 4.80/75.04 | 2.50/66.22 | 4.26/75.42 | 4.46/75.86 | 1.74/60.34 |
| 獨立 | 301 | 6 | 5.00/39.41 | 1.30/25.46 | 3.15/36.94 | 3.69/38.99 | 1.19/23.71 |
| 獨立 | 301 | 20 | 4.88/21.98 | 0.60/10.06 | 1.84/17.77 | 2.65/20.04 | 0.58/9.72 |
| 14 個元素成塊 | 182 | 1 | **6.36**/75.75 | 3.44/65.80 | **5.75**/76.34 | **5.92**/76.53 | 2.40/58.10 |
| 14 個元素成塊 | 182 | 6 | **7.08**/38.52 | 1.90/23.64 | 4.24/36.33 | 5.03/38.48 | 1.46/20.32 |
| 14 個元素成塊 | 182 | 20 | **7.17**/19.03 | 0.94/7.51 | 2.71/14.63 | 3.75/16.78 | 0.71/6.25 |
| 14 個元素成塊 | 301 | 1 | **6.42**/79.80 | 4.33/74.17 | **6.36**/80.44 | **6.51**/80.72 | 3.36/68.28 |
| 14 個元素成塊 | 301 | 6 | **7.63**/48.70 | 3.37/37.45 | **6.13**/48.16 | **6.71**/49.85 | 2.85/34.91 |
| 14 個元素成塊 | 301 | 20 | **8.52**/28.87 | 2.46/18.50 | 5.12/27.14 | **6.45**/29.40 | 2.29/17.52 |

| 合計 | 只用起點 0 | 取最大 | 取平均 | 取中位數 | 2 × 平均 |
|---|---|---|---|---|---|
| 逾上限之格數(粗體;皆逾 3 倍標準誤) | 6 | 0 | 3 | 4 | 0 |
| 平均檢出率 | 44.87 | 33.16 | 42.81 | 44.36 | 29.85 |
| 對起點之敏感度(塊界移動 7 或 4 個元素後結論改變之比例,取較大者,12 格平均) | 13.05 | 5.48 | 3.48 | 4.33 | 3.63 |

結論:符合誤判率上限者為「取最大」與「2 × 平均」,前者之檢出率高 3.31 個百分點(配對差之標準誤 0.04),故採取最大.另列而不參與選擇:6 條序列兩兩相關 0.5、14 個元素成塊者,誤判率依序 6.36/2.13/4.46/5.00/1.56(182)、7.50/3.60/6.43/6.98/2.96(301).

**已知限制**:預設(不移動起點)於塊界切開狀態時誤判率 6.4% ~ 8.5%,逾名目;須嚴守名目者給 `opt.step`.前提不成立時失效(各 20,000 組,不移動起點,名目 5%):整塊偏態(同 R25 之表,塊界對齊)1 條 47.9%(182)、31.0%(301),6 條 98.0%、89.5%;每 42 個元素換一次狀態 1 條 12.3%、12.5%,6 條 21.1%、22.4%.

**測試**:`test/unit-signFlipMaxZ.test.mjs`(與 BigInt 有理數窮舉之參考解比對 z、p、pRaw,含 `opt.step`;手算例;抽樣之計數與亂數次序;全為 0 之塊與序列;同值容差;極端量級;輸入檢測).指令:`npx mocha --no-parallel test/unit-signFlipMaxZ.test.mjs --timeout 180000`.
