# 規則帳本:Gamma 擬合與其反函數(R23)

本檔為 `sgud/rule/rulebook.md` 之分冊(索引見該檔開頭).

## R23 Gamma 擬合之尺度不變量、起點與失敗(`arrGammaFit`、`arrGammaInv`、`arrGammaHist`;2026-12-23,gf1481)

**規則**:
1. **擬合法**為「直方圖密度對 Gamma 密度之最小平方」,不改為最大概似.
2. **換單位不變量**:`fit(c × arr)` 與 `fit(arr)` 之 `shape` 相同、`scale` 為 c 倍(相對誤差 1e-6 內),c 自 1e-150 至 1e150,`opt.min`、`opt.max` 給了者一併乘 c.故起點、最佳化之變數、收斂門檻與分組之歸屬皆不得隨資料之單位改變;函數內不得有帶單位之固定值.
3. **起點**由資料之動差估計(`shape` = 平均² ÷ 變異,`scale` = 變異 ÷ 平均).`opt.shape0`、`opt.scale0`(寬鬆鍵,R3 S25;以原座標解讀)任一有給者另作一個起點,未給之一方取動差值;兩個起點各擬合一次,取目標函數較小者.
4. **失敗**:所得不優於「密度全為 0」、`scale` 非有限正數、`shape` 小於 1e-5 或逾 1e12 者 reject 固定字串 `can not fit gamma distribution`,不得回起點值充數.範圍之寬度不大於 0(如資料全同而未給 `opt.min`、`opt.max`,或只給一端而與資料同值)或範圍內無資料者拒 `Error('r <= 0')`;資料全同而給了有寬度之範圍者照常擬合(`shape` 甚大之尖峰,平均為該值),不拒收(2026-12-28,st1721 更正文字:先前寫為「全部相同之資料」一律拒).
5. **輸出**之 `arrPdf`、`arrCounts`、`bs`、`dx` 為原座標之值;範圍內之值恰計入一組.
6. **`arrGammaInv`** 之反函數為 `NaN` 者 reject 固定字串 `can not compute inverse`;`ratio` 0、1 仍為 `0`、`Infinity`(R17).

**寫法**(`src/arrGammaFit.mjs`、`src/arrGammaInv.mjs`):
- 於「資料除以範圍內資料之平均」之座標內擬合再換回;平均以「先除以最大值」求得(`moments`),不溢位.
- 該座標之組寬、左端與動差取 12 位有效數字(`round12`):換單位之末位捨入若進入最佳化之路徑,解近乎不唯一時會收斂到不同之解.
- 最佳化之變數取 `shape` 與平均(`shape × scale`)對起點比值之對數,平均以起點之變異係數為單位.直接以 `shape`、`scale` 為變數時,兩者之解落在「乘積為平均」之窄谷,`shape` 越大越早停住(約 1e9 以上停在起點).
- 分組用 `src/bin.mjs` 之 `binBy`(與 `bin`、`histGen` 同一實作,R24):最大值不漏計、恰在組界之值不隨單位換組,方符第 2 條.2026-12-23 第 947 項前為檔內自寫之 `groupByWidth`.
- 變異至少取組寬內均勻分布者(d² ÷ 12);`opt.min` 為負而某組中心為 0、且動差之 `shape` 小於 1 者,改自同平均之指數分布起(密度於 0 處發散).
- `shape` 逾 1e7 之反函數用 Wilson–Hilferty 近似:jStat `gammapinv` 之級數項數正比於 `shape`(1e8 約 1.4 秒,1e10 推算逾 2 分鐘).

**自寫而不用外部套件或既有函數者**(跨套件規格〈數值與統計計算來源〉須逐條寫明理由):`moments`——先加總或先平方之平均、變異於量級約 1e150 以上溢位,且第 2 條需要相對變異而非變異;`gammaInv` 之近似式——jStat 之反函數於大 `shape` 不能在合理時間內完成.密度、其餘反函數、常態反函數與最佳化仍取 jStat、w-optimization.

**數值依據**(實測):
- `shape` 上限 1e12:jStat `gamma.pdf` 之相對誤差於 `shape` 1e11、1e12、1e13 約為 4e-4、4e-3、8e-2,再大則目標函數無從比較.
- `shape` 下限 1e-5:範圍寬度(`opt.min` 至 `opt.max`)逾資料平均約 1e5 倍時,動差起點處之密度幾近 0,最佳化可能停在該處,所得之目標函數只比「密度全為 0」小 1e-6 倍以下而 `shape` 皆不逾 1e-6;真正擬合所得者,於對數跨度 3 ~ 600 個十進位之資料(2151 組)最小為 4.3e-3.
- Wilson–Hilferty 於 `shape` >= 1e7、`ratio` 1e-6 ~ 1 − 1e-6 與 Cornish–Fisher 展開之差 <= 8.6e-8 倍標準差;`ratio` 更極端者受 jStat `normal.inv` 之誤差所限(約 0.03 倍標準差).

**已知限制**:資料個數少於分組數甚多(如 5 個值分 30 組)時,目標函數有多個局部最小,所得為動差起點附近者,不保證為全域最小(樣本數 5 之 `shape` 20、300 各一例,全域最小值低 4 ~ 5%);是否增加起點待裁示.

**盤點指令**(Grep 工具,於 `src/`):`nelderMead\(` 恰 1 列(`arrGammaFit.mjs`);`jt\.gamma\.inv\(` 恰 1 列(`arrGammaInv.mjs`);`can not fit gamma distribution` 之 `Promise.reject` 恰 1 列.

**測試**(指令:`npx mocha --no-parallel test/unit-gammaFit.test.mjs --timeout 180000`):

| 規則內容 | 測試 |
|---|---|
| 第 1、3 條:5 種 `shape` × 7 種 `scale` × 樣本數 5、30、400;樣本數 30、400 不大於獨立之由粗到細網格最小值(容差 1e-6),樣本數 5 不大於動差起點處且為局部最小;樣本數 400 之中位數 | `test/unit-gammaFit.test.mjs`〈之擬合〉,參考解 `test/tools/gammaRef.mjs` |
| 第 2 條:連續資料、整數資料(值恰在組界)、`opt.min`/`opt.max` 一併乘 c;c 為 1e-150 ~ 1e150 | 同檔〈之換單位不變量〉 |
| 第 5 條:逐組核對組界、組中心、計數、密度;組界歸屬與最大值 | 同檔〈之分組與原座標輸出〉 |
| 離群值、分組數 1/2/30/500、範圍外、負 `min`、兩個元素、全部相同、字串數字與無效值、次正規數 | 同檔〈之對抗輸入〉 |
| 第 3 條之 `shape0`、`scale0`:很差之起點、只給一鍵、無效值、取較小者;未給者之起點即動差估計(含組寬² ÷ 12 之下限與組中心含 0 者) | 同檔〈之使用端起點〉;無效值全表與警告見 `test/unit-probParams.test.mjs` |
| 第 4、6 條(含 `shape` 1e-5、1e12 與反函數 1e7 之界線、範圍遠寬於資料、`scale` 上溢) | 同檔〈之無法擬合〉與其後之反函數段 |
| 文件範例之數值 | `test/arrGammaFit.test.mjs`、`test/arrGammaInv.test.mjs`、`test/arrGammaHist.test.mjs` |

**破壞性變更**(2026-12-23;README〈Breaking changes〉已載):原停在固定起點 (1, 1) 而回錯值者改為擬合所得;直方圖漏計最大值或組界歸屬改變者之擬合隨之改變;其餘只改末位;`shape0`、`scale0` 由唯一起點改為另一個起點;新增兩個固定失敗訊息.下游(任務書所載之盤點):無自有套件使用 Gamma 類函數.
