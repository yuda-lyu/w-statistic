# 規則帳本:直方圖之分組、密度與曲線(R20、R24、R27)

本檔為 `sgud/rule/rulebook.md` 之分冊(索引見該檔開頭).

## R20 直方圖給 `opt.dx` 時之分組(`histGen`、`arrNormHist`、`arrLogNormHist`、`arrGammaHist`)

**規則**:`opt.dx` 為正之有效數字時,組之邊界為 `dx` 之整數倍,組寬 `dx`,組數 = ⌈資料最大值 ÷ dx⌉ − ⌊資料最小值 ÷ dx⌋(兩者相等,即資料全同且為 `dx` 之倍數時 1 組),各有效值恰入一組((min, max],首組含左端),`barWidth` = `dx`、密度積分為 1;此時 `opt.min`、`opt.max`、`opt.n` 不用於直方圖之分組(`arrGammaHist` 之 Gamma 擬合仍依 `arrGammaFit` 用 `n`、`min`、`max`).`opt.dx` 非正數者(同非有限值、非數值,R3)視為未給.

**寫法**(`src/histGen.mjs` 之 `binByWidth`、`snapInt`):
- 商 `q = x ÷ dx` 與整數之差在 `min(8 ε |q|, 1e-6)` 內視為該整數(資料恰為倍數而除法捨入偏離,如 0.3 ÷ 0.1 = 2.9999999999999996).**容差相對於 |q|**:相對 `max(1, |q|)` 會把 `dx` 遠大於資料時之非倍數吸成 0.
- 邊界以乘法 `(kLo + i)·dx` 求得,**不累加**;首、末界再夾住資料之最小、最大(乘積捨入不得使端點落在組外).
- 分組經 `src/bin.mjs` 之內部函數 `binByEdges`(與 `binBy` 共用;不匯出);恰在內部組界之值歸左組之處置見 R24.
- 組數超出 4294967295(`rang` 之個數上限,含商溢位為 `Infinity`)者沿用原路徑(`binBy` → `rang` 改以 2 組),屬既有行為,不在本規則內.
- 首、末界非有限值(`dx` 之整數倍超出 `Number.MAX_VALUE`)者拒 `invalid opt.dx: must be small enough to keep the bin edges finite`(晚於 1.0.123,st1855;先前外露內部分組函數之訊息).只看首、末界即可:中間各界在兩者之間.邊界恰為 `Number.MAX_VALUE` 者照常分組.同形站點之盤點:Grep `\* dx\b` 於 `src/`(去註解列 6 列;`core/corr.mjs` 之 `dx` 為離差,無關):其餘為組數超出上限之路徑(溢位之界經 `binBy` 視為未給)、`個數 × dx`(R27 第 3 點)與 `arrGammaFit` 之密度分母(R23),皆不成為組邊界.

**盤點指令**(Grep 工具):`binByEdges|binByWidth` 於 `src/`,邊界之組法僅限 `src/bin.mjs`、`src/histGen.mjs`(2 檔).

**破壞性變更**(2026-12-05,第 897 項;先前之結果依文件語意為錯值):①範圍非整數倍時之組數與組寬(如 `dx` 0.1、資料 0.1～0.9 由 10 組寬 0.08〔最大值 0.9 漏計〕改為 8 組寬 0.1);②資料全同由 30 組寬 0 改為 1 組;③邊界由累加改為乘法(末位可不同,邊界上之值之歸屬可改變,漏計之端點現計入);④`dx` 非正數由密度 `Infinity`/負值改為視為未給.整數範圍且二進位可精確表示之 `dx` 結果不變(既有 `dx: 1` 之測試案逐位相同).README〈Breaking changes〉已載;下游(2026-12-05 盤點)無自有套件呼叫直方圖系.

**`dx`／`min`／`max` 非數值視為未給(R3)之檢視**(2026-12-05,第 897 項②):維持,理由:①與 `±Infinity` 視為未給為同一處置(R3 明列),只改非數值會使同一鍵兩種無效值處置不同;②`min`、`max` 常由使用端自資料推得,全無有效資料時為 `null`/`NaN`,改嚴格會使原本可執行之流程改為失敗,而未觀察到因此算錯之情形;③下游自有套件無直方圖呼叫,改嚴格無可得之效益.`dx` 非正數屬超出種類範圍(K3),改視為未給,同上一處置.

不給 `dx` 之分組見 R24.

**測試**:`test/unit-histGenDx.test.mjs`(12 案,含晚於 1.0.123 之組邊界溢位、恰為最大值者與交予 `fun` 之物件之欄位 3 案;原 9 案:缺陷案、範圍非整數、全同、商偏下、整數與大偏移、千分位資料之整數運算參考解 400 案、`dx` 遠大於資料、非正數 `dx`、直方圖系同一分組;修前紅 7/8,綠者為原本即正確之整數範圍);`test/unit-strictOpt.test.mjs` 之 `dx` 0.3 案改為 3 組.變異 9 項(不吸附、不夾首、不夾末、累加、不擋非正數、不保底 1、回到修前公式、下界取四捨五入、容差改 `max(1, |q|)`)皆殺.指令:`npx mocha --no-parallel test/unit-histGenDx.test.mjs --timeout 180000`.

## R24 直方圖類分組之共同規則:首末端、計數、恰在組界之值(`bin`、`histGen` 系、`arrGammaFit`;2026-12-23,第 947 項)

**規則**:
1. 不給 `dx` 者,首組左端即資料最小值(或 `opt.min`)、末組右端即資料最大值(或 `opt.max`);範圍內之每個有效數值恰入一組.
2. 首組含左端,其後各組為 (min, max]:**數學上恰在內部組界之值一律歸左組**,不因組界或資料之末位捨入、也不因資料之單位而換組.給 `dx` 者同.
3. `avg` 為兩界之中點,兩界相加溢位者仍為有限值;`histGen` 之 `barWidth` = (末界 − 首界) ÷ 組數.

**寫法**(`src/bin.mjs`):
- 組界取 wsemi `rang`(1.9.124 起首末兩點即為所給之值,中間各點兩端加權).
- `snapEdges`:內部組界之容差內有資料值者,取其中最大者為該組界;首末兩端不動,各組界不倒退.容差為兩端絕對值較大者之 8 個相對捨入單位,上限為平均組寬之 1e-6(組寬相對於數值極小者,如微秒時間戳以 1 分組,不得吸附鄰近之相異值).
- 三處分組(`bin`、`histGen` 之 `dx` 與 `n` 兩路徑、`arrGammaFit`)皆經 `binByEdges`,不另寫.

**盤點指令**(Grep 工具):`binBy|binByEdges|snapEdges|rang\(` 於 `src/`;分組之實作僅限 `src/bin.mjs`,`histGen.mjs`、`arrGammaFit.mjs` 只呼叫.

**破壞性變更**(先前之結果依文件語意為錯值;README〈Breaking changes〉已載):①最大值不再漏計(隨機 30 個值分 30 組,修前 3,000 組中約 47% 漏 1 筆);②恰在內部組界之值固定歸左組(十進位資料且半數之值在組界上時,修前約四成之資料有計數錯置);③組界可等於某一資料值(與修前差末位);④大數值之 `avg` 由 `Infinity` 改為有限值;`barWidth` 末位可不同.`arrGammaFit` 之輸出不變(374 組新舊對拍,計數全同、參數差 0、失敗訊息相同).

**界線**:數學上之組界無法以浮點數表示者(例:4e15 附近之最小間隔為 0.5,組界 298.9 只能表示為 299),以回傳之組界為準,與其相等之值歸左組.可精確表示之組界不受數值大小影響(wsemi 1.9.125 起之 `rang`;先前於約 1e15 以上恰在組界之值可差一組).

**測試**:`test/unit-binEndpoints.test.mjs`(隨機資料之計數與首末端、與整數精確運算之參考解對拍五種單位各 1000 組、`dx` 路徑、大整數(給與不給 `dx`)、相異值極接近、全同、`min`／`max` 顛倒、溢位中點、`barWidth`);`test/arrLogNormHist.test.mjs` 之密度期望值為獨立重算(修前漏計最大值,分母少 1).指令:`npx mocha --no-parallel test/unit-binEndpoints.test.mjs --timeout 180000`.

## R27 直方圖之密度與曲線(`histGen`、`arrNormHist`、`arrLogNormHist`、`arrGammaHist`;2026-12-28,st1721)

**規則**:
1. **對數常態曲線**之 `pdf` = 對數常態密度 exp(−((ln x − μ) ÷ σ)² ÷ 2) ÷ (x × σ × √(2π)) × (大於 0 者之個數 ÷ 有效數字之個數);μ、σ 為回傳之 `avg_log`、`std_log`(樣本標準差).不隨 `opt.dx`、`n`、`min`、`max` 改變.全部大於 0 者全域面積為 1;回傳之曲線只及於大於 0 者之最小至最大,兩端以外之尾部不在內.
2. **曲線點數**為 `opt.nCurve` + 1:`nCurve` 為切分數量(同 wsemi `rang` 之 `num`),四個函數皆同.
3. **密度無從計算者取 0**:個數合計 × 組寬不大於 0(資料全同而未給 `dx`、範圍內無資料)時,`pdfs`、`ratioForCountToPdf` 為 0,不得為 `Infinity`、`NaN`;組、個數、`barWidth` 照舊.
4. **資料全同者之曲線 `pdf` 為 0**(常態與對數常態;只有 1 個值者同).以「最小 = 最大」判定,不以標準差是否為 0 判定:全同之非二進位分數之標準差為捨入之殘值.

**寫法**:
- `src/arrLogNormHist.mjs`:密度取 jStat `lognormal.pdf(x, μ, σ)`(以其原始碼核對為同一定義),不自寫;點於對數座標等距(`rang` 後取 exp).
- `src/histGen.mjs` 之 `hasPdf`;`src/arrNormHist.mjs` 之 `ry`.

**盤點指令**(Grep 工具,於 `src/`):`jt\.lognormal\.pdf\(` 恰 1 列(`arrLogNormHist.mjs`);`hasPdf \?` 恰 2 列(`histGen.mjs`,即除以密度分母之全部站點);`rang\(.*nCurve\)` 恰 2 列(`histGen.mjs`、`arrLogNormHist.mjs`).

**破壞性變更**(晚於 1.0.122;README〈Breaking changes〉已載):先前之對數常態曲線為 ln x 之常態密度乘以固定之組寬比值,隨組寬改變而形狀亦不對,已存之曲線須重算;`arrLogNormHist` 之 `opt.nCurve` 先前只檢查而不使用.

**界線**:
- 資料範圍為次正規數等級者,未乘「大於 0 者之占比」前之密度逾 `Number.MAX_VALUE` 即為 `Infinity`(乘占比後之真值可表示者亦同;主控裁定 2026-12-29:不改,只在次正規數等級發生).
- 資料範圍之寬度溢位(約 ±1.7e308)者,分組與 `barWidth` 屬既有行為,不在本條內;對數常態曲線不受影響.
- Gamma 曲線不經第 3、4 點:該情形由 `arrGammaFit` 拒 `r <= 0`(R23).

**測試**:`test/unit-histCurve.test.mjs`(各種 `dx`、`n`、`min`、`max` 之梯形積分面積;與累積分布之數值微分逐點比對;多種 μ、σ 與量級;教科書值;含 0 與負數之占比;四函數之點數;密度無從計算者;全同資料);`test/arrLogNormHist.test.mjs` 之曲線期望值依定義式獨立重算.指令:`npx mocha --no-parallel test/unit-histCurve.test.mjs --timeout 180000`.
