# w-statistic
A tool for statistical analysis.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-statistic.svg?style=flat)](https://npmjs.org/package/w-statistic) 
[![license](https://img.shields.io/npm/l/w-statistic.svg?style=flat)](https://npmjs.org/package/w-statistic) 
[![npm download](https://img.shields.io/npm/dt/w-statistic.svg)](https://npmjs.org/package/w-statistic) 
[![npm download](https://img.shields.io/npm/dm/w-statistic.svg)](https://npmjs.org/package/w-statistic) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-statistic.svg)](https://www.jsdelivr.com/package/npm/w-statistic)

## 定位
統計分析與迴歸計算之工具套件

## 何時用 / 不適用
- 適用:陣列之敘述統計(平均、標準差、分位數、移動平均;略過非有限值),以及次數少者向 0 收縮之平均(`shrinkMean`,同群併為一份用 `poolByGroup`)
- 適用:直方圖與常態、對數常態、Gamma 配適,反累積分布與信賴界限
- 適用:線性、多項式、冪次、多變量線性與分段線性迴歸
- 適用:時間序列之判別力分析(`rocAuc`、環狀位移檢定、滾動排名與相關、分級機率)
- 適用:相鄰各期相依之序列之總和是否為 0(單一序列用 `blockSumTest`,多條序列挑最好者用 `signFlipMaxZ`)
- 適用:每步有固定之平均變動與標準差之量,先到上界或先到下界之機率與平均步數(`firstPassage`;平均變動可隨步數消退)
- 不適用:分群與主成分分析(PCA),請用 `w-cluster`
- 不適用:函數求極小與搜尋,請用 `w-optimization`
- 不適用:空間內插請用 `w-kriging`(僅 Windows),傅立葉轉換與濾波請用 `w-fft`

## API 一覽
<!-- wpt:api:start -->

| 名稱 | 參數 | 說明 |
| --- | --- | --- |
| arrAverage | arr | 計算陣列內有效數字之平均值 |
| arrAverageWithLogNormCI | arr, p, mode | 基於Student-T累加分布之信賴水準(p)以及指定左右單尾條件下，計算樣本平均值。Student-T需用於常態分佈樣本，故數據是取log後為常態分佈才能以此計算，而於取log後座標算出樣本平均值，會再取其指數(exp)值回傳。此時左尾代表樣本平均值可小於等於母數平均值，而右尾代表樣本平均值可大於等於母數平均值 |
| arrAverageWithNormCI | arr, p, mode | 基於Student-T累加分布之信賴水準(p)以及指定左右單尾條件下，計算樣本平均值之信賴界。Student-T需用於常態分佈樣本。此時左尾代表樣本平均值可小於等於母數平均值，而右尾代表樣本平均值可大於等於母數平均值 |
| arrCount | arr | 計算陣列內有效字串依照不重複值進行群組化後，回傳各值之出現次數值 |
| arrGammaFit | arr, [opt], [opt.n], [opt.min], [opt.max], [opt.shape0], [opt.scale0] | 計算擬合Gamma分布之參數 |
| arrGammaHist | arr, [opt], [opt.dx], [opt.n], [opt.nCurve], [opt.min], [opt.max], [opt.shape0], [opt.scale0] | 基於Gamma分布計算陣列數據分組直方圖、統計與趨勢線數據 |
| arrGammaInv | arr, ratio, [opt], [opt.n], [opt.min], [opt.max] | 基於Gamma累加分布計算指定位置之反函數值 |
| arrGeometricAverage | arr | 計算陣列內有效數字之幾何平均值 |
| arrGeometricStd | arr | 計算陣列內有效數字之幾何標準差 |
| arrLogNormHist | arr, [opt], [opt.dx], [opt.n], [opt.nCurve], [opt.min], [opt.max] | 基於對數常態分布計算陣列數據分組直方圖、統計與趨勢線數據 |
| arrLogNormInv | arr, ratio | 基於對數常態累加分布計算指定位置之反函數值，會先計算陣列內有效數字取對數(log)後之平均值和標準差，並基於其為常態累加分布，計算指定位置之反函數值後，再取指數(exp)值 |
| arrMovingAverage | arr, [opt], [opt.mode], [opt.selectCountHalf], [opt.selectCount] | 計算陣列內有效數字之移動平均值 |
| arrNormHist | arr, [opt], [opt.dx], [opt.n], [opt.nCurve], [opt.min], [opt.max] | 基於常態分布計算陣列數據分組直方圖、統計與趨勢線數據 |
| arrNormInv | arr, ratio | 基於常態累加分布計算指定位置之反函數值 |
| arrQuantile7 | arr, ratio | 計算陣列內有效數字之第7型分位數值(Quantile type 7) |
| arrQuartile | arr, ratio | 計算陣列內有效數字之分位數值 |
| arrStd | arr | 計算陣列內有效數字之標準差 |
| aucIncrement | series, [opt], [opt.layers], [opt.strataBy], [opt.minClass], [opt.regress] | 計算扣除共變量之分層AUC增量(分數對目標之區隔力中，超出1 ~ 2個共變量所能解釋者) |
| bin | arr, [n], [opt], [opt.min], [opt.max] | 針對陣列數據分組 |
| blockSumTest | x, lens, [opt], [opt.minBlock], [opt.minActive] | 檢定相鄰各期相依之序列之總和是否為0(以塊和之起伏估計總和之標準誤) |
| clusterPropCI | data, [opt], [opt.level], [opt.count], [opt.seed], [opt.rng] | 計算群集層級之比例之信賴區間(以群為獨立單位：各群之比例之等權平均之t區間與群集自助法區間，判定取兩者之較嚴者) |
| evalGradeProbs | model, data | 於另一段評估分級之機率函數(涵蓋率、實際比例、級序、校準、Brier分數與其分解) |
| familyMaxZ | cells, [opt], [opt.level] | 計算多格之循環位移檢驗之族內校正(全族最大\|z\|之對照分佈，Westfall–Young之max-T) |
| firstPassage | mean, sd, upper, lower, [opt], [opt.decay] | 計算先到上界或先到下界之機率與平均步數(首次到達) |
| fitGradeMeans | data, nGrade, [opt], [opt.minCount] | 以一段資料定各級之平均值(fitGradeProbs之數值版：目標為任意數值而非0或1) |
| fitGradeProbs | data, nGrade, [opt], [opt.minCount] | 以一段資料定各級之機率(分級之機率函數) |
| fitSurrogatePanel | series | 估計無訊號之合成面板之參數(各序列之AR(1) + 跨序列之共同成分；供makeSurrogatePanel產生合成之位階序列) |
| gradeCell | grades, sizes | 以多條件之級之交集定格之編號 |
| gradeCount | ranks, conds | 以多個條件之符合數定級 |
| gradeQuantile | rank, k, [opt], [opt.reverse] | 以位階之k等分定級(亦用於依位階分層) |
| histGen | arr, fun, [opt], [opt.dx], [opt.n], [opt.nCurve], [opt.min], [opt.max] | 數據陣列進行直方圖分組，並基於外部提供函數產生擬合數據 |
| makeShifts | span, [opt], [opt.count], [opt.step], [opt.margin], [opt.minDistinct], [opt.seed], [opt.rng] | 產生循環位移檢驗之位移(不重複抽樣) |
| makeSurrogatePanel | model, series, [opt], [opt.seed], [opt.rng] | 產生無訊號之合成面板(各序列之AR(1) + 跨序列之共同成分，經常態分布函數回到0至1之位階) |
| oneTailP | res, sign | 依方向取循環位移檢驗之單尾p |
| poolByGroup | sum, cnt, labels, K, [opt], [opt.c] | 依群匯集之收縮平均：群g之分數 = 群內各項之sum之合計 ÷ (群內各項之cnt之合計 + c)，回給該群之每一項 |
| regLine | arr, [opt], [opt.interpX], [opt.calcR2], [opt.useRegIntercept], [opt.useSync] | 針對x,y數據進行線性回歸(y=mx+b) |
| regLinearSpline | y, knots | 計算給定轉折點之連續折線(一次樣條)之最小平方擬合，回傳各轉折點之值 |
| regMpLine | matX, matY, [opt], [opt.interpX], [opt.useRegIntercept], [opt.useSync] | 針對矩陣X與矩陣Y數據進行多變數線性回歸，單1種y時(y=b+m1*x1+m2*x2+...)，多種y時[ (y1=b1+m11*x1+m12*x2+...), (y2=b2+m21*x1+m22*x2+...),... ] |
| regPoly | arr, degree, [opt], [opt.interpX], [opt.calcR2], [opt.useRegIntercept], [opt.useSync] | 針對x,y數據進行多項式回歸(y=b+m1*x+m2*x^2+...) |
| regPower | arr, [opt], [opt.interpX], [opt.calcR2], [opt.useSync] | 針對x,y數據進行乘冪(Power)回歸(y=ax^b) |
| rocAuc | score, label, [opt], [opt.lo], [opt.hi], [opt.mask] | 計算分數對二元目標之判別力AUC(ROC曲線下面積) |
| rollingCorr | x, y, [opt], [opt.window] | 計算兩序列之滾動皮爾森相關(只用當根及其以前之資料) |
| rollingCorrMean | xs, y, [opt], [opt.window] | 計算多個序列各自與y之滾動皮爾森相關之平均(只用當根及其以前之資料) |
| rollingRank | values, [opt], [opt.window], [opt.phase], [opt.ties] | 計算滾動位階(只用當根及其以前之資料) |
| rollingResid | y, x, [opt], [opt.window], [opt.calcFit] | 計算滾動最小平方直線之殘差(只用當根及其以前之資料) |
| sampleRandom | name, [opt], [opt.num], [opt.low], [opt.up] | 依照指定統計分布隨機產生值或陣列 |
| segmentKnots | y, minLen, [opt], [opt.lambda] | 計算分段線性回歸之最佳轉折點(動態規劃求全域最佳) |
| segmentKnotsAvg | y, avgLen, minLen | 以平均段長定尺度之分段線性回歸之轉折點 |
| shiftAuc | series, shifts, [opt], [opt.step] | 計算AUC之循環位移檢驗(對照為目標序列於段內循環位移後之同一統計量) |
| shiftAucIncrement | series, shifts, [opt], [opt.layers], [opt.strataBy], [opt.minClass], [opt.regress], [opt.step] | 計算扣除共變量之分層AUC增量之循環位移檢驗(對照為分數於各序列之段內循環位移後之同一統計量) |
| shiftCapacity | span, [opt], [opt.step], [opt.margin] | 計算循環位移檢驗可用之相異位移數 |
| shiftMeanDiff | series, shifts, [opt], [opt.step] | 計算平均差之循環位移檢驗(對照為值序列於段內循環位移後之同一統計量) |
| shrinkMean | sum, cnt, [opt], [opt.c] | 逐項之收縮平均(向0收縮)：第i項 = sum[i] ÷ (cnt[i] + c) |
| signFlipMaxZ | series, len, [opt], [opt.count], [opt.step], [opt.seed], [opt.rng] | 計算多條同一時間軸之序列之整塊翻號檢定之族內校正(全部序列之最大統計量；單尾，檢總和大於0者) |
| studentTInv | n, [p] | 基於Student-T累加分布計算指定位置之反函數值 |
| trimRange | lo, hi, [opt], [opt.phase], [opt.step] | 對齊循環位移檢驗之段之起訖 |

<!-- wpt:api:end -->

## Numeric handling
Functions that take a numeric array (or numeric options) only use finite numbers. `±Infinity` (including the strings `'Infinity'`, `'-Infinity'` and `'1e400'`) is treated like any other non-numeric value: it is not counted and not used in the calculation, and an option given as `±Infinity` (for example `opt.min`, `opt.max`, `opt.dx`, `opt.interpX`) is treated as not given (`opt.dx` also when it is not greater than 0; the distribution parameters and the `low` / `up` bounds of `sampleRandom` are checked strictly instead, see Breaking changes). `opt.interpX` of `regMpLine` holds one value per column of `matX` (or an array of such rows); when any of them is not a valid number, or a row has another length, the whole option is treated as not given. When no usable number is left, each function keeps its usual no-data result (for example `null`, `[]` or a rejected promise). Numeric strings follow `isenum` of wsemi: decimal notation only, so `'0x10'` is not counted.

```alias
arrAverage([1, 2, 3, Infinity, -Infinity]) // => 2
```

An element that is not a valid number (a marker string such as `'-'`, `null`, a boolean, an object, `NaN`, `±Infinity`) never makes a call fail: it is left out of the calculation. For regression (`regLine`, `regPoly`, `regPower`) every point is an array `[x, y]`; a row that is not an array (a string, an object, a typed array) is left out, and a point is left out as a whole when either coordinate is not a valid number (`regPower` also needs both coordinates greater than 0). `regMpLine` hands its matrices to a third-party package as they are and does not skip elements.

For the exponential moving average (`arrMovingAverage` with `mode: 'EMA'`), a point that is not a valid number is left out of the recursion and its output repeats the previous EMA. The first valid point is the seed; the points before it have no EMA yet and their output is `null` (all `null` when no point is valid, like the other two modes). The output always keeps the length of the input and is finite from the first valid point on.

```alias
arrMovingAverage([10, 12, 'abc', 13, 12], { mode: 'EMA', selectCountHalf: 2 })
// => [10, 11.333333333333334, 11.333333333333334, 12.444444444444445, 12.148148148148147]
arrMovingAverage(['x', null, 12, 'z', 11], { mode: 'EMA', selectCountHalf: 2 })
// => [null, null, 12, 12, 11.333333333333334]
```

`arrNormHist` and `arrLogNormHist` reject with `'no effective data'` when no valid number is left (`arrLogNormHist` also when no valid number is greater than 0).

Every function that returns a promise rejects with an `Error`; the fixed texts quoted in this document are its `message`. This includes a failure of your own `fun` in `histGen`: an `Error` is passed on as it is, and any other value it throws or rejects with becomes the text of an `Error`.

With `opt.debug: true`, an invalid option that is replaced by its default writes a warning (to `opt.funLog` when it is a function, otherwise to the console). The same option of the same function warns once per process, not at every call, and no more than 256 different warnings are written; use it to find a wrong option during development, not to count how often it happens.

## Quantile (type 7)
`arrQuantile7(arr, ratio)` returns the type 7 quantile (the default of R `quantile` and numpy `quantile`): the sorted valid numbers are interpolated linearly at position `(n - 1) * ratio`. It differs from `arrQuartile`, which returns the nearest original value (population quantile). Only finite numbers are used; it returns `null` for a non-array, an empty array, no valid number, or a `ratio` that is not a number from 0 to 1.

```alias
arrQuantile7([3, 6, 7, 8, 8, 10, 13, 15, 16, 20], 0.25) // => 7.25
arrQuartile([3, 6, 7, 8, 8, 10, 13, 15, 16, 20], 0.25) // => 7
```

## Mean confidence bounds (Student t)
`arrAverageWithNormCI(arr, p, mode)` (and `arrAverageWithLogNormCI`, the same on the logarithms with the bounds exponentiated) takes `p` as the confidence level in every mode. `'two-tailed'` (the default) returns `[lower, upper]` = mean ∓ t((1 + p) / 2, n − 1) × s / √n, so `p = 0.95` gives the usual 95% interval; `'upper-tail'` and `'lower-tail'` return the one-sided bound with t(p, n − 1). With `p` 0 or 1 the quantile is infinite and the bound is the corresponding ±Infinity (0 or Infinity for the log version), also when all values are equal.

**Breaking change (two-tailed only)**: earlier versions used the quantile `p / 2`, so `p = 0.95` gave a narrow interval of about 5% coverage with the bounds reversed (`[upper, lower]`). A caller that passed `α` (for example 0.05) to get the 95% interval should pass `1 − α` (0.95) and read `[lower, upper]`; the values are those of the old call swapped (up to rounding). The one-sided modes are unchanged.

```alias
await arrAverageWithNormCI([1.2, 2.4, 1.3, 1.3, 0.0, 1.0, 1.8, 0.8, 4.6, 1.4], 0.95)
// => [ 0.7001142385042536, 2.4598857614957463 ] (R t.test on the sleep data: 0.7001142 2.4598858)
```


## Collinear columns in multiple regression
`regMpLine` also returns `tolerances`, one number per column of `matX` in the same order: the tolerance `1 − R²`, where `R²` is that of the least-squares regression of the column on all the other columns (with an intercept when `opt.useRegIntercept` is `true`; without one, and with sums of squares not centered on the mean, when it is `false`). The variance inflation factor is `1 / tolerance`.

- The values are within 0 to 1. The smaller the value, the closer the column is to a linear combination of the others. It is 1 when the other columns say nothing about the column, for example when `matX` has one column.
- It is 0 for a column that is a linear combination of the others (collinear), for a column whose values are all equal (with an intercept) and for a column of zeros. The coefficients are then not unique.
- When the values of a collinear column are rounded and share an offset much larger than their variation (for example 100000000.1, 100000000.2), the result is a tiny positive number instead of 0. Compare with a threshold such as `1e-9`, not with 0.
- All of them are `NaN` when `matX` holds `NaN` or `±Infinity`.

```alias
let r = await regMpLine([[0, 0, 0], [1, 2, 4], [2, 3, 7], [3, 4, 10], [4, 1, 9]], [[0], [2], [4], [6], [5]]) // the third column is 2 × the first + the second
// r.tolerances => [ 0, 0, 0 ]
r = await regMpLine([[0, 0], [1, 2], [2, 3], [3, 4], [4, 1]], [[0], [2], [4], [6], [5]])
// r.tolerances => [ 0.84, 0.84 ] (rounded)
```


## Cluster-level proportion interval
`clusterPropCI(data, opt)` gives a confidence interval for a proportion whose independent units are clusters (for example many measurements that share one alignment and hit together), not the single measurements. `data` holds one proportion per cluster (a number from 0 to 1, or `{ hit, n }`); the clusters count equally. It returns the Student-t interval of the mean (`t`, with k − 1 degrees of freedom; it can fall outside 0 to 1) and the percentile interval of the cluster bootstrap (`boot`, `opt.count` resamples of k clusters with simple-statistics `sampleWithReplacement`, type 7 quantiles, seeded by `opt.seed` or `opt.rng`), and their intersection `lo = max(t.lo, boot.lo)`, `hi = min(t.hi, boot.hi)` (the default uniform source is wsemi `pseudoRandom`, the standard MT19937 since wsemi 1.9.100, which this package requires; pass `opt.rng` to use your own generator): judging "the proportion is at most c" by `lo <= c` (or "at least c" by `hi >= c`) uses the stricter of the two methods (at a very small `level` the two intervals may not overlap, giving `lo > hi`). An element that is not a valid number is a missing cluster and is not counted (`nSkip`); with fewer than 2 clusters the bounds are `NaN`. With few clusters both methods are coarse and only catch large deviations.

```alias
clusterPropCI([0, 0.05, 0.15, 0, 0, 0, 0.1, 0, 0, 0.3]).lo // => 0.01 (the bootstrap bound; the t bound is -0.011)
```


## First passage to two bounds
`firstPassage(mean, sd, upper, lower, opt)` (versions after 1.0.126) is about a quantity that starts at 0 and changes on each step by `mean` on average with standard deviation `sd`, and that stops when it first reaches `+upper` or `-lower`. It returns `{ upper, lower, steps }`: the probability of reaching the upper bound first, the probability of reaching the lower bound first, and the average number of steps. The calculation uses the continuous process `dX = μ(t) dt + sd dW` with `t` counted in steps.

- Without `opt.decay` the mean stays fixed, `μ(t) = mean`, and the result comes from the closed form. Each of the three values has a relative error of at most 1e-12, also when `mean` is close to 0; the two probabilities are computed separately, so one that is close to 0 keeps its relative accuracy; both are within 0 to 1. With `mean` 0 they are `lower / (upper + lower)`, `upper / (upper + lower)` and `upper × lower / sd²`.
- With `opt.decay` the mean fades, `μ(t) = mean × e^(-t / opt.decay)`, and the equation is solved numerically (no approximation by an average mean). The absolute error of the probabilities and the relative error of `steps` are at most 1e-6; a probability close to 0 has absolute accuracy only. One call takes from a fraction of a millisecond to some tens of milliseconds, the more the stronger the mean. `opt.decay` decides what is computed: `undefined`/`null` mean no fading, any other invalid value throws.
- Without `opt.decay`, `probability of upper × upper - probability of lower × lower = mean × steps`.

Limits of the model:

- It is continuous. The amount by which a single step jumps past a bound is not counted, so when `sd` is not small compared with `upper` and `lower` the result differs from adding up real steps.
- The standard deviation of a step is fixed.
- There is no time limit: it waits until one of the bounds is reached.

Values outside the range:

| Case | Result |
|---|---|
| the true `steps` is above `Number.MAX_VALUE` | `steps` is `Infinity` |
| a true probability or the true `steps` is below about 2.2e-308, where numbers have fewer digits (without `opt.decay`) | the nearest number; below `Number.MIN_VALUE` that is 0 or `Number.MIN_VALUE`, and 0 when the true value is less than half of it |
| `opt.decay` is given and `\|mean\| × (upper + lower) / sd²` is above 500, where the accuracy above is not guaranteed | all three values are `NaN` |
| the same, but the mean fades extremely slowly (`\|mean\| × opt.decay` above 1e12 × `(upper + lower)`) | same as without `opt.decay` |
| the same, but the mean fades extremely fast (`2 × opt.decay × mean² / sd²` at most 1) | computed as usual |

```alias
let r = firstPassage(0.1, 1, 3, 2)
// r.upper => 0.521546, r.lower => 0.478454, r.steps => 6.077300 (rounded)
r = firstPassage(0.1, 1, 3, 2, { decay: 5 })
// r.upper => 0.459426, r.lower => 0.540574, r.steps => 6.118259 (rounded)
```


## Position-aligned series functions
These functions take series whose elements line up bar by bar, so an element can never be dropped. Unlike the functions above, an element that is not a valid number (`null`, `undefined`, a marker string, `NaN`, `±Infinity`, a boolean, an object, a hole of a sparse array) is kept in place as a missing value (`NaN`); numeric strings are converted. Event flags and masks (`select`, `base`, `opt.mask`), shifts and phases must be valid (0/1 or non-negative integers) or the call throws `invalid <name>[i]: must be …` (the message never contains the given value). Results are plain arrays with `NaN` where a value cannot be computed.

| Group | Functions |
|---|---|
| Discrimination | `rocAuc(score, label, opt)`: ROC AUC, ties count 1/2, via the Wilcoxon rank sum of simple-statistics |
| Circular-shift tests | `shiftCapacity`, `makeShifts`, `shiftAuc`, `shiftMeanDiff`, `familyMaxZ`, `oneTailP`, `trimRange` |
| Grades, their probabilities and averages | `gradeQuantile` (also used for strata), `gradeCount`, `gradeCell`, `fitGradeProbs`, `evalGradeProbs`, `fitGradeMeans` (the average of any value per grade; versions after 1.0.125) |
| Rolling | `rollingRank` (via jStat `percentileOfScore`), `rollingCorr`, `rollingCorrMean` (`O(n)` for `window <= 4096`; longer windows and windows with extreme magnitudes one by one via simple-statistics `sampleCorrelation`), `rollingResid` (residual of the rolling least-squares line; same blocks as `rollingCorr`) |
| Segmented regression | `segmentKnots`, `segmentKnotsAvg`, `regLinearSpline` |
| Covariate-adjusted increment | `aucIncrement` (stratified AUC of the residual after 1 or 2 covariates), `shiftAucIncrement` (its circular-shift test) |
| Sums of dependent series | `blockSumTest` (standard error of a sum from the spread of block sums), `signFlipMaxZ` (max-T over several series by flipping the sign of whole blocks) |
| No-signal panel | `fitSurrogatePanel` (AR(1) of each rank series and the mean cross-series correlation), `makeSurrogatePanel` (seeded synthetic ranks of the same structure) |
| Shrunken means | `shrinkMean(sum, cnt, opt)`: `sum[i] / (cnt[i] + c)` per item (a mean pulled towards 0 by `c = opt.c` pseudo-observations of value 0, default 5); `poolByGroup(sum, cnt, labels, K, opt)`: the same on each group (group sum of `sum` / (group sum of `cnt` + `c`), given to every member; label `-1` = no group, `NaN`), the group sums with the compensated `sum` of simple-statistics (when a total overflows near `Number.MAX_VALUE` it is summed again with positive and negative terms alternated, and scaled by a power of two if the total itself is out of range, so overflow does not turn a representable result into `NaN` or 0; terms are summed in a fixed order of magnitude, so the result does not depend on the order of the items; compensated summation is not arbitrary precision, so heavily cancelling terms can still carry rounding error). A zero denominator gives 0. `cnt` must be a non-negative number or missing and `labels` an integer from `-1` to `K - 1` or missing (otherwise the call throws); an item whose `sum` or `cnt` is missing is `NaN` and is not counted in its group. `opt.c` decides what is computed: `undefined`/`null` take 5, any other invalid value throws `invalid opt.c: must be a non-negative number`, and an `opt` that is not a plain object (a bare number included) throws `invalid opt: must be a readable object` |

### Circular-shift tests
The null distribution is the same statistic with the target (or value) series rotated inside its segment. `makeShifts(span)` uses the whole cyclic group without the actual alignment by default (`margin` 0): when the number of usable shifts (`shiftCapacity`) is at most `count` (300) it returns all of them, otherwise it draws `count` distinct shifts (simple-statistics `sample`, seeded). The one-tailed p is `(k + 1) / (S + 1)`, where `S` is the number of shifts and `k` counts the controls at least as extreme as the observed value plus the controls that cannot be computed (`nMissing`, counted against the observed value); its lowest possible value is `pMin = 1 / (S + 1)`. For a single segment (or segments of equal length), `margin` 0 and all usable shifts it is an exact permutation p; with segments of unequal length the shifts do not form the whole group of the longer segments and p is approximate; with drawn shifts it is valid on average over a uniform draw from the whole group (`margin` 0) made without looking at the data (`makeShifts` needs at least `minDistinct`, by default 20, usable shifts), and a fixed seed reused on particular data can deviate slightly (a constructed case gave 1.22% for a 1% test). Statistics that are equal up to rounding count as ties, which keeps p conservative: the difference is at most 1e-13 times the largest magnitude among the actual statistic, the finite shifted ones and, for `shiftAuc` and `shiftAucIncrement`, the parts of the actual statistic (AUC − 0.5 of each layer of each series, and the value of each series). Means and standard deviations use compensated sums after removing a common center (only when that subtraction is exact for every value used; for `shiftMeanDiff` also only when no value grows in magnitude) and power-of-two scaling, so their absolute error is about machine epsilon times the largest absolute value involved; values of extreme magnitudes that cancel each other can still give a large relative error, subnormal values can be misordered, and a `z` whose true value is close to `Number.MAX_VALUE` can come out as `±Infinity`. `shiftAuc` and `shiftMeanDiff` reject repeated shifts and shifts equal to 0 modulo a segment length, because both make the test too liberal.

- `margin > 0` removes the controls closest to the actual alignment and makes the test liberal (family error about twice the nominal rate at margin 10 in simulations); keep 0 unless you calibrate with simulated no-signal data.
- The test assumes that rotating one side inside the segment leaves the joint distribution unchanged. In practice at least one side (score or target) should be short-memory compared with the segment; when both persist (for example a trend state against a ranked score), even the full group can be liberal: calibrate with no-signal data of the same structure.
- With `strata`, the target is rotated across strata, so the null is "no association in the whole segment", not "no increment within strata" (for the latter see `shiftAucIncrement` below).
- `familyMaxZ(cells)` corrects for many cells tried on the same shifts (max-T); all cells must carry the same `shifts` in the same order and rotate the outcome side the same way. Each cell is standardized with its observed value and its controls together, so the observed value and the controls are ranked alike. Decide with `p <= 1 - level`, evaluated as `k <= floor((1 - level) * (S + 1) * (1 + 1e-9)) - 1` with `p = (k + 1) / (S + 1)` (the 1e-9 absorbs rounding, so that for example `p` 0.2 passes `level` 0.8; a plain floating-point comparison of `p` and `1 - level` can differ within 1e-9 of the boundary); `thr` is the matching threshold for the returned `z` (`|z| > thr` exactly when `p <= 1 - level`), `Infinity` when `S` is too small for any discovery and `-Infinity` only when `1 - level` is 1 within that tolerance (every cell passes).
- With a phase (for example the bar of the day, `opt.step` 6 for 4-hour bars), `trimRange` aligns a segment and both test functions check that the phase is continuous inside it; fill missing bars with missing-value rows first.

```alias
let sh = makeShifts(240, { step: 6 }) // => [6, 12, …, 234] (39 shifts)
let r = shiftAuc([{ score, label, lo: 0, hi: 240 }], sh, { step: 6 })
r.pHigh // one-tailed p, r.pMin = 1 / 40
```

### Sums of dependent series
`blockSumTest(x, lens, opt)` tests whether the sum of a series is 0 when neighbouring elements depend on each other (for example the daily results of a rule that keeps a position for days), where a standard error from the single elements is too small. For each block length `L` in `lens` it takes the sample variance of the sums of the complete blocks, averages it over every possible cut point (overlapping batch means; the result does not depend on where the blocks start) to get `V`, and uses `se = √(V × n / L)` with `floor(n / L) − 1` degrees of freedom. The block length with the largest `se` decides `z = sum / se` and the one-tailed `pHigh` / `pLow` (Student t; take one with `oneTailP`, the direction fixed in advance); `each` holds the reading of every block length. The longest block should be longer than the dependence and still leave several complete blocks.

- A missing value makes `sum` and every statistic `NaN` (`nMissing` counts them); it is neither skipped nor taken as 0. All-equal data (also all 0) and an empty series give `NaN`. Data that are constant except for rounding (for example `0.1` mixed with `0.3 - 0.2`) are not all equal: `se` is tiny but not 0, so `z` is huge and `p` close to 0 although only rounding varies (when the rounding pattern gives every block the same sum, that block length gives `NaN`); round such values first. When one of the block lengths leaves fewer than `opt.minBlock` (default 2) complete blocks the overall result is `NaN`; shorter blocks are not used instead. `opt.minActive` asks for at least that many blocks with a nonzero element.
- Share of simulated series without effect that reach `pHigh <= 0.05` (`lens` [7, 14, 28]; 182 and 301 elements; 20000 series each, standard error at most 0.4 percentage points; artificial series, calibrate on data like yours before relying on a borderline p):

| Series | 182 elements | 301 elements |
|---|---|---|
| independent elements | 3.3% | 3.7% |
| a state that changes every 14 elements | 5.5% | 5.9% |
| states of random length, 14 elements on average | 9.5% | 10.2% |
| states of random length, 21 elements on average | 12.6% | 12.7% |
| a state that changes every 56 elements (longer than the longest block) | 16.7% | 15.4% |
| skewed blocks of 28 elements: most gain a little, a few lose a lot (+1/3 with probability 0.9, −3 with 0.1) | 48.6% | 32.2% |
| the same with the signs reversed | 1.5% | 1.9% |

- It is therefore not valid when the gains are skewed at the level of whole blocks, and still too liberal when the dependence is longer than the longest block. With few blocks it detects little: an expected sum of 2.5 standard deviations is found in 44.6%, 60.0%, 76.1% and 79.8% of the series with 56, 84, 182 and 301 elements (about 81% if the standard deviation were known).
- The chosen `len` depends on the data, and the degrees of freedom change with it, so a small change of the data can move p by a jump: read `each` as well.

`signFlipMaxZ(series, len, opt)` tests several series on one time axis together (for example many variants of a rule, of which the best is reported). The axis is cut into blocks of `len` elements (incomplete blocks at the ends are kept), a block keeps or changes its sign as a whole, and the same signs are used for all series. With `z = Σb / √(Σb²)` over the block sums `b`, the family-wise one-tailed `p` of a series is the share of sign patterns whose largest `z` over all series is at least its own `z`; `pRaw` looks at the series alone. When `2^K <= opt.count` (default 1000; `K` = `nBlock`, the blocks whose sum is not 0 in at least one series) all patterns are enumerated, including the actual one, otherwise `opt.count` patterns are drawn (`opt.seed` or `opt.rng`) and `p = (1 + k) / (1 + count)`. `p` cannot be below `pMin`, which is `1 / 2^K` when enumerated (0.0078 for 7 blocks): more series need more blocks. Missing values and series of different lengths throw.

- It assumes that without effect the block sums are symmetric around 0 and that blocks are independent. Both matter more as the number of series grows. Simulated family-wise error at a nominal 5% (`len` 28, 182 and 301 elements, 20000 runs each): skewed blocks (as in the table above, here aligned with the blocks of the test) 47.9% and 31.0% with 1 series, 98.0% and 89.5% with 6; a state that changes every 42 elements 12.3% and 12.5% with 1 series, 21.1% and 22.4% with 6.
- By default blocks start at element 0, and another start can change the conclusion. With `opt.step` the starts 0, `step`, 2 × `step`, … below `len` are all computed and each series takes its largest `p`. Simulated with `len` 28, `step` 7, 182 and 301 elements and 1, 6 and 20 independent series: the family-wise error is 4.5% to 5.0% by default and 0.2% to 2.5% with `step` for independent elements, and 6.4% to 8.5% against 0.9% to 4.3% for a state that changes every 14 elements; the detection rate for an expected sum of 2.5 standard deviations is 44.9% against 33.2% on average; moving the blocks by 7 elements changes the conclusion in 13.0% of the data by default and never with `step`. These numbers are for enumerated sign patterns; when the patterns are drawn (for example 301 elements with the default `count`, where `K` is 11) `p` also has a sampling error and the conclusion can still change, so give a `count` of at least `2^K` to rule that out. With `step`, `nBlock`, `nFlip` and `pMin` belong to the start with the fewest blocks and `exact` tells whether every start was enumerated, so `p` may come from another start.
- A series that is constant, or constant except for rounding, and not 0 is not a special case (`blockSumTest` gives `NaN` for all-equal data): `z` is ±√K or close to it, and with enumerated patterns `pRaw` is `pMin` when the values are positive and 1 when they are negative; `p` is family-wise and can be larger when there are other series.
- It is not a replacement for `familyMaxZ`: that one is two-tailed and compares with circular shifts of paired series.

```alias
let r = blockSumTest(x, [7, 14, 28]) // x: one value per day
r.pHigh // one-tailed p of "the sum is greater than 0"; r.each for every block length
let f = signFlipMaxZ([x1, x2, x3], 28, { step: 7, count: 5000 })
f.p // family-wise p of each series, f.pMin = the lowest possible p
```

### Rolling and grades
`rollingRank` counts ties as 1/2 by default (`ties: 'half'`, mid-rank), so both ends of a discrete measure are symmetric; `'strict'` counts only smaller values. `opt.window` of `rollingRank`, `rollingCorr` and `rollingCorrMean` decides what the result measures, so a given value that is not valid throws instead of falling back to the default (see Breaking changes). `rollingCorr` is `NaN` when a window is incomplete (fewer than `window` bars, or a missing value in either series) or one side is all equal within the window (no scale-dependent tolerance). For `window <= 4096` and windows whose nonzero values lie within `2^-200` to `2^200` in magnitude it runs in `O(n)`, independent of the window: the series is cut into blocks of `window` bars, each window is the end of one block plus the start of the next, and their sums are accumulated in double-double precision (values are only added, never subtracted, so an outlier that has left the window leaves no cancellation behind). The accumulation is relative to the first value of the block, which lies inside the window, so a large offset with a tiny variation keeps its deviations; differences far below the machine precision of that reference value can round away. Other windows (`window > 4096`, or a window holding a value such as `1e300`, `1e-300` or a subnormal) are computed directly, one by one, as in earlier versions (shifted by their first value, scaled by a power of two, then `sampleCorrelation` of simple-statistics), which costs `O(window)` each and keeps extreme values from overflowing or underflowing (when subtracting the first value would overflow, the window is not shifted, and when a window mixes magnitudes near the limits of floating point the smallest terms can still be lost). With windows longer than 4096 the rounding of that direct computation can leave errors slightly above `1e-12` on constructed inputs (a `window` of 56475 gave an `R²` off by `1.25e-12`), unchanged from earlier versions. `evalGradeProbs` reports the Brier skill against the fitted base rate (`skill`, known in advance) and against the evaluated segment's own climatology (`skillClim`), with the Murphy decomposition `brier = reliability - resolution + uncertainty`.

`rollingResid(y, x, opt)` is, at each bar, the residual `y[i] - (a + b * x[i])` of the least-squares line fitted on the last `window` bars (including the current one; default 180, an integer `>= 2`, strict like the other `window` options). The argument order follows the regression convention (the quantity whose residual is taken, `y`, comes first; the one removed from it, `x`, second), which is the opposite of the symmetric `rollingCorr(x, y)`; calling it like `rollingCorr` gives the residual of `x` regressed on `y`. It removes the part of `y` that is linear in `x`; a residual that stays small relative to the spread of `y` means that `y` is little more than a linear rewriting of `x`. The window counts bars, not time, so series of any period can use it. The result is `NaN` when the window is incomplete, when a value is missing in either series, or when `x` is all equal within the window (no scale-dependent tolerance); when `y` is all equal the residual is exactly 0, and with `window` 2 the line passes through both points, so the residual is exactly 0. It uses the same block decomposition and double-double sums as `rollingCorr` (`O(n)` for `window <= 4096` and values within `2^-200` to `2^200` in magnitude; other windows one by one in `O(window)` each: shifted by their first value, scaled by a power of two and summed with compensated sums), so a large offset with a small variation, an outlier that has left the window and extreme magnitudes do not spoil it: shifting both series by 2^40 (on a grid that is exactly representable) gives the residuals of the unshifted series to within about `2e-16` for data of unit spread, whereas the mean-first two-pass formula (which is also what `linearRegression` of simple-statistics computes in each window) is off by about `5e-4` to `1e-3` there. The residual is a difference, so its absolute error is about machine epsilon times the spread of `y` (and of `slope * x`) in the window, not times the residual itself; a residual that nearly cancels has a large relative error. `opt.calcFit: true` returns `{ resid, slope, intercept }` (three arrays of the same length, `NaN` at the same bars) instead of the residual array; the intercept of a line far from `x = 0` is a cancelling quantity (absolute error about machine epsilon times `slope * mean(x)`). A slope whose true value is outside the range of numbers comes out as `±Infinity`, and the intercept is still computed as mean of `y` minus the product of slope and mean of `x`, so it stays finite when that product is representable.

### Segmented regression
`segmentKnots(y, minLen, { lambda })` finds the globally best piecewise-linear segmentation (dynamic programming, `O(n²)`; with `lambda` 0 it minimizes the residual sum of squares, where a segment's residual sum of squares below `1e-14` of its total sum of squares counts as 0, which does not always mean the most segments because neighbouring segments share their knot), and returns each segment's fit (`slope`, `ya`, `yb`, `sse`, `sst`). `y` is scaled by a power of two first, so the segmentation does not depend on the scale of `y` (the penalty `lambda` is in units of `y` squared: scaling `y` by `c` needs `lambda` times `c²` for the same segmentation; a returned `lambda` outside the range of numbers becomes 0 or `Infinity`). Segment sums come from centered, compensated prefix sums: for `n = 100000` the relative error of a segment's residual sum of squares stays below about `1e-8` for segments of 14 points or more and about `1e-5` for 3 to 7 points or for a long segment with only a few valid points (5 valid points in 100001 gave about `2e-5`). `regLinearSpline(y, knots)` fits a continuous broken line (linear spline) through given knots by least squares (a banded QR with Givens rotations, `O(n)`, so the conditioning is not squared as with normal equations) and returns the values at the knots (all `NaN` when the knots are not determined by the valid points); it is not the polynomial fit of `regPoly`. `y` is scaled by a power of two so that its largest absolute value is about `2^511`, which leaves room both for extrapolated knot values (hundreds of times the data) and for values far smaller than the largest one; subnormal values next to values near `1e308` still underflow, a solution whose true value exceeds `Number.MAX_VALUE` (even a constant `Number.MAX_VALUE` through rounding) comes out as `±Infinity`, and a badly conditioned chain (each segment determined only by a single point next to its right knot) amplifies errors segment by segment and can return all `NaN`.

### Covariate-adjusted AUC increment
`aucIncrement(series, opt)` measures how much a score separates the target beyond what 1 or 2 covariates already explain. For each series the score is regressed on the covariates (least squares with an intercept, via simple-statistics `linearRegression`; with two covariates the residual is obtained through the Frisch–Waugh–Lovell theorem from three one-covariate regressions, so the condition number is not squared as with normal equations), the residual is compared with the target inside each of the `layers` (default 10) equal parts of the ranks of `covariates[strataBy]` (the same layers as `gradeQuantile`), and the layer values AUC − 0.5 are averaged with the weights (positives × negatives). The statistic is the equal-weight mean over the series that have at least `minClass` (default 30) positives and negatives. Two covariates whose correlation satisfies 1 − r² <= 1e-12 are treated as collinear and only the stratifying one is used; a residual sum of squares at most 1e-16 of the score's (the score is fully explained, the rest is rounding) counts as no increment, so a residual smaller than 1e-8 of the score's spread is treated as 0.

`shiftAucIncrement(series, shifts, opt)` tests it by rotating the score inside each series' segment while the target, the covariates and the layers stay; the regression and the layers are recomputed for every shift, and the series that qualify are fixed by the actual alignment. The p values follow `shiftAuc` (with `regress: false`, `layers: 1`, all series qualifying, no missing value in the covariates and the stratifying covariate within 0 to 1, both give the same readings; an element with a missing covariate is left out whatever `regress` is, so that both settings use the same samples). Unlike `strata` of `shiftAuc` (which rotates the target across the layers), it tests the increment within the layers. With the default `margin` 0 of `makeShifts` the test uses the whole cyclic group; slow (persistent) scores still leave few independent alignments and make it liberal, which no margin fixes: calibrate with no-signal data of the same structure.


### No-signal panel
`fitSurrogatePanel(series)` reads a panel of rank series on one time grid (values within 0 to 1, for example from `rollingRank`; each series uses its own `[lo, hi)`) and estimates a no-signal model: each series' lag-1 autocorrelation (at least 30 pairs, otherwise 0) and the mean same-time correlation over the pairs of series (each pair needs at least 30 common values), both moved from the uniform scale to the normal scale by `2 sin(π r / 6)` (Gaussian copula). `makeSurrogatePanel(model, series, { seed })` then draws `x = √rho × common + √(1 − rho) × own` with a stationary AR(1) for the common part and for each series, maps it back with the normal distribution function (jStat) and keeps the missing positions of the input. Normal draws come from Box–Muller on a seeded uniform source (wsemi `pseudoRandom`, the standard MT19937 since wsemi 1.9.100, or your own `opt.rng`), in a fixed order (the common part first, then the series in order), so the same seed gives the same panel; pass `opt.rng` when a panel must be reproduced bit for bit across changes of the generator. The synthetic ranks have no relation to any target and serve to calibrate tests such as `shiftAuc` with no-signal data of the same structure. Only lag-1 memory and the mean same-time correlation are kept: long memory and lagged cross-correlation are not.

```alias
let m = fitSurrogatePanel(series) // series = [{ value, lo, hi }, …]
let u = makeSurrogatePanel(m, series, { seed: 4201 }) // one synthetic panel per seed
```


## Installation

### Using npm(ES6 module):
```alias
npm i w-statistic
```

### In a browser(UMD module):

Add script for w-statistic.
```alias
<script src="https://yuda-lyu.github.io/w-statistic/dist/w-statistic.umd.js"></script>
```

## 用法
```alias
import ws from 'w-statistic'

async function test() {

    let arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
    console.log(ws.arrAverage(arr))
    // => 1.5

    let ps = [[1, 2.5], [2.5, 1.1], [4, 0.5]]
    console.log(await ws.regLine(ps))
    // => { m: -0.6666666666666666, b: 3.033333333333333 }

}

test()
    .catch((err) => {
        console.log(err)
    })
```

## Breaking changes

### Random functions that return promises, list lengths and internal names (after 1.0.128)

| call | before | now | migration |
|---|---|---|---|
| `makeShifts`, `makeSurrogatePanel`, `clusterPropCI`, `signFlipMaxZ` with an `opt.rng` that returns a promise which is later rejected (for example an `async` function that fails) | threw `invalid opt.rng: must be a function that returns numbers within [0, 1)`, and the rejection was also reported as unhandled | throws the same error; the rejection is handled | none; `opt.rng` must return each number directly, not in a promise |
| functions that take a list of series, cells, ranks or records (for example `shiftAuc`, `familyMaxZ`, `fitGradeProbs`) with an array-like value whose `length` is above 4294967295, which no real array can have | the message named the first element that could not be used | `invalid <name>: must be a readable array`, and no element is read | none, unless you compare the message |
| `_arrFilterByEPnum`, `_arrFilterByEPnumAndToLog` in the package entry | exported, although they were internal and not documented | not exported | use `arrFilterByENum(arr).filter((v) => v > 0)` with `arrFilterByENum` of wsemi, and apply `Math.log` to each value for the second one |

### Class instances thrown by callbacks, first-passage probabilities and tolerances (after 1.0.127)

| call | before | now | migration |
|---|---|---|---|
| `histGen` when `fun` throws or rejects with an object that has `message` and `name` but is not an `Error` (an instance of a class that does not extend `Error`) | rejected with that object | rejected with an `Error` whose `message` is the `message` of the object | let the class extend `Error` to get the object back unchanged; subclasses of `Error` and `DOMException` are passed on as before |
| `firstPassage` without `opt.decay` | a probability could be 1.0000000000000002 | at most 1 | none |
| `firstPassage` without `opt.decay` when a true probability or the true `steps` is below about 2.2e-308 | could differ from the nearest number by `Number.MIN_VALUE` | the nearest number | none |
| `shiftAuc` with a series that has more than about 100000 layers | could throw `RangeError` | computed | none |
| `regMpLine` | — | the result has the additional field `tolerances` | allow for it where the whole result is compared or its fields are listed |

### Ties at zero, callback values and tagged rows (after 1.0.126)

| call | before | now | migration |
|---|---|---|---|
| `shiftAuc`, `shiftAucIncrement` when the parts of the statistic (layers or series) cancel to 0 and only rounding is left | the tie tolerance was relative to the statistic itself, so an actual 0 and a shifted 0 could be ranked as higher or lower | the tolerance is relative to the largest part, so they count as ties; `pHigh` and `pLow` can only become larger | recompute stored p values if such series are used |
| `histGen` when `fun` returns a promise with its own `Symbol.toStringTag`, or any other object with a `then` method | the object itself was used as `curveY` | it is awaited, and its value is `curveY` | none |
| `histGen` when `fun` throws or rejects with an `Error` made in another realm (for example a `vm` context or an `iframe`) | rejected with a new `Error` | rejected with that `Error` unchanged | none |
| `regLine`, `regPoly`, `regPower` with a row that is a real array carrying its own `Symbol.toStringTag` | the row was left out | the row is used like any array | none |

### Bin edges, regression points, callbacks and options read by name (after 1.0.123)

| call | before | now | migration |
|---|---|---|---|
| `regLine`, `regPoly`, `regPower` with a row that is not an array: a string such as `'12'`, an object with the keys 0 and 1, a typed array | its first two characters or elements were used as a point | the row is left out, like any invalid point; when no point is left the call fails with `no effective data` | give each point as an array `[x, y]`; convert a typed array with `Array.from(row)` |
| `histGen`, `arrNormHist`, `arrLogNormHist`, `arrGammaHist` with an `opt.dx` so large that a bin edge (a multiple of `opt.dx`) exceeds the largest number | rejected with a message about an internal argument | rejected with `invalid opt.dx: must be small enough to keep the bin edges finite` | none, unless you compare the message |
| `histGen` when `fun` throws or rejects with a value that is not an `Error` | rejected with that value | rejected with an `Error` whose `message` is the text of the value | read `err.message`; throw an `Error` from `fun` to get it back unchanged |
| `arrLogNormHist` and `arrGammaHist` with options that are not enumerable, or an `opt` whose keys cannot be listed | 1.0.123 ignored these options, including an invalid `opt.n` or `opt.nCurve` | each option is read by its name, as in 1.0.122 and in the other histogram functions | none |

### Log-normal curve and histogram density (after 1.0.122)

| call | before | now | migration |
|---|---|---|---|
| `curves` of `arrLogNormHist` | `pdf` was the normal density of `ln x` times a ratio of bar widths: it changed with `opt.dx`, `opt.n`, `opt.min` and `opt.max`, and its shape was not that of a log-normal distribution (for one data set the area under the curve was 0.32 without `opt`, 1.57 with `dx: 0.5` and 0.39 with `dx: 2`) | `pdf` is the log-normal density with `avg_log` and `std_log`, times the share of the values that are above 0 (1 when all of them are), so it can be drawn over the histogram; it does not depend on how the bins are made. The `x` of the points is unchanged | recompute stored curves, and remove any rescaling you added |
| `opt.nCurve` of `arrLogNormHist` | checked but not used: always 101 points | used: `nCurve + 1` points, as in the other histogram functions | none, unless you relied on 101 points while passing another `nCurve` |
| `histGen`, `arrNormHist`, `arrLogNormHist` when no density can be calculated: all values equal and no `opt.dx`, or no value inside `opt.min`..`opt.max` | `pdfs` (the `pdf` of `bins`) and `ratioForCountToPdf` were `Infinity` or `NaN` | 0; the bins, the counts and `barWidth` are unchanged | test `ratioForCountToPdf === 0` instead of `Number.isFinite` |
| `curves` when all values are equal: `arrLogNormHist`, and `arrNormHist` with values such as `[0.1, 0.1, 0.1]`, whose standard deviation is only a rounding remainder | `pdf` was `NaN` (`arrLogNormHist`) or a very large number (about 1e16) | 0, as `arrNormHist` already gave for `[5, 5, 5]` | none |
| `arrLogNormHist` and `arrGammaHist` when `arr` or `opt` is changed after the call and before the promise settles | old and new values could be mixed, or a valid call was rejected | both are read during the call; later changes have no effect | none |
| `mode` of `arrAverageWithNormCI` and `arrAverageWithLogNormCI` given as `null` | rejected with `invalid mode…` | the default `'two-tailed'`, as for `undefined` | none |

`opt.nCurve` of all histogram functions is the number of segments of the curve, so the curve has `nCurve + 1` points (101 by default). The documentation used to call it the number of points; only the text was corrected.

### Promise functions always reject with an `Error` (after 1.0.119)
These functions used to reject with a string, or with a string for some failures and an `Error` for others. They now always reject with an `Error` whose `message` is the same text as before:

| Group | Functions |
|---|---|
| Regression (without `opt.useSync`) | `regLine`, `regPoly`, `regPower`, `regMpLine` |
| Mean confidence bounds and inverses | `arrAverageWithNormCI`, `arrAverageWithLogNormCI`, `arrNormInv`, `arrLogNormInv`, `arrGammaInv`, `studentTInv` |
| Histograms and gamma fit | `arrNormHist`, `arrLogNormHist`, `arrGammaHist`, `arrGammaFit` |
| Sampling | `sampleRandom` |

**What you need to do**: where the rejected value is compared with or used as a string (`err === 'no effective data'`, `err.includes(…)`), read `err.message`. Text built from the value (`'failed: ' + err`) now starts with `Error: `. The synchronous functions, and the regression functions with `useSync: true`, already threw an `Error`.

### `opt.interpX` of `regMpLine` must be valid as a whole (after 1.0.119)
As in `regLine`, `regPoly` and `regPower`, an `opt.interpX` with any element that is not a valid number, or whose number of values is not the number of columns of `matX`, is now treated as not given: the result has no `interpX` and no `interpY` (with `opt.debug: true` a warning is written, once per process). Before, the call failed with the message of the third-party package (also for numeric strings), or `interpY` was `NaN`, or a value computed as if a missing element were 0 or an extra element were not there.

- One point `[x1, x2, …]` and several points `[[x1, x2, …], …]` are both accepted, numeric strings are converted, and the returned `interpX` is a copy that holds numbers.

### `regMpLine` with several columns in `matY` and `opt.useRegIntercept: false` (after 1.0.119)
This combination failed with an internal error; it now returns the coefficients of every column and `b1`, `b2`, … as 0.

### Upper limit of the number of bins (after 1.0.119)
`n` of `bin`, `opt.n` and `opt.nCurve` of `histGen`, `arrNormHist`, `arrLogNormHist` and `arrGammaHist`, and `opt.n` of `arrGammaFit` and `arrGammaInv` accept integers up to 4294967295 (the longest array); a larger value now fails with `must be a positive integer` like any other invalid value, before any bin or curve is built (`arrGammaHist` checks `opt.nCurve` after the gamma fit).

### Event flags, masks and labels must be exactly 0 or 1 (after 1.0.118)
This applies to `label` and `opt.mask` of `rocAuc`, `select` and `base` of `shiftMeanDiff`, and `label` of `shiftAuc`, `aucIncrement` and `shiftAucIncrement`. A numeric string that only rounds to 0 or 1, such as `'1.00000000000000001'`, used to count as 1 and now throws `invalid <name>[<i>]: must be 0 or 1` (labels: `0, 1 or a missing value`). `'1'`, `'1.0'` and `'1e0'` are accepted as before.

An object argument that cannot be read at all, such as a revoked `Proxy`, now throws `invalid <name>: must be a readable object` instead of `must be an object`.

### Probability arguments, distribution parameters and inverse functions at 0 and 1 (after 1.0.117)
`ratio`, `p`, the distribution parameters and the sampling bounds must be finite numbers or decimal numeric strings (`isenum` of wsemi: no hexadecimal, no underflowing text such as `'1e-400'`, no booleans, `BigInt` or wrapper objects).

| call | before | now | migration |
|---|---|---|---|
| `sampleRandom` with a distribution parameter that is `NaN`, `±Infinity`, or outside its domain (for example `sigma: -1`, `rate: 0`, `shape: -5`, `uniform` with `a >= b`, `triangular` with `c` outside `[a, b]`) | returned `NaN`, `±Infinity` or a value that does not belong to the distribution, or threw an internal `TypeError` | rejects with `invalid opt.<key>: must be a number` / `a positive number` / `a non-negative number` (relations: `invalid opt.b: must be greater than opt.a`, `invalid opt.c: must be a number from opt.a to opt.b`) | pass values inside the domain (table below) and handle the rejection |
| `sampleRandom` with a distribution parameter that is missing or not a number | rejected with the string `opt.<key> is not a number` | rejects with an `Error` whose message is `invalid opt.<key>: must be <kind>` (the same channel as `num`, `low` and `up`) | match `error.message` instead of the string |
| `sampleRandom` with a parameter given as a numeric string such as `mu: '100'` | rejected | accepted | none |
| `sampleRandom` with `low: '0x32'`, or `low: Infinity`, `up: -Infinity` | used as 50 / `Maximum call stack size exceeded` | rejects with `invalid opt.low: must be a number` (`opt.up`); `low: -Infinity` and `up: Infinity` still mean "no bound" | pass decimal numbers |
| `sampleRandom` when no sample can fall inside `low`..`up` (or almost none) | `Maximum call stack size exceeded` | each sample is drawn at most 1,000,000 times, then rejects with `invalid opt.low, opt.up: no sample found within the range` (the worst case takes about `num` × 1,000,000 draws) | handle the rejection |
| `ratio` of `arrNormInv`, `arrLogNormInv`, `arrGammaInv`; `p` of `studentTInv`, `arrAverageWithNormCI`, `arrAverageWithLogNormCI` given as `'0x1'` or `'1e-400'` | used as 1 / 0 | rejects with the same message as any other invalid value | pass decimal numbers |
| `arrQuartile(arr, ratio)` with `ratio` 0 | `null` | the smallest value | none |
| `arrQuartile(arr, ratio)` with `ratio` above 1, `Infinity`, or `'0x1'` | the largest value | `null` | clamp `ratio` to 0..1 first if you relied on it |
| `arrNormInv`, `arrLogNormInv`, `arrGammaInv` at `ratio` 0 and 1 | finite stand-in values (for `1..7`: `-301.5` and `309.5`; `arrGammaInv` at 1: `max(100, a + 100·√a)` times the scale) | the limits: `arrNormInv` `-Infinity` / `Infinity`, `arrLogNormInv` `0` / `Infinity`, `arrGammaInv` `0` / `Infinity` | check `Number.isFinite` before use |
| `regLine`, `regPoly`, `regPower` with a single empty element (`[null]`, `[undefined]`, `['']`, `[{}]`, `[[]]`) | `arr is not an effective array` | `no effective data` (`[]` is still `arr is not an effective array`) | match the new message |
| `arrGammaFit` (also `arrGammaHist`) `opt.shape0`, `opt.scale0` that is not a positive number | a negative start gave a meaningless fit (`shape: -1`); hexadecimal or `Infinity` rejected with `invalid params[…]` | treated as not given (see Gamma fit below) | none |
| `opt.min`, `opt.max` of `bin`, `histGen`, `arrGammaFit`, `arrGammaInv`, `arrGammaHist`, and `opt.interpX` of `regPoly`, `regPower`, given as `-0` | where the result repeats the given value it was `-0`; `regPower` with a negative odd exponent gave `interpY: -Infinity` | `0`; that `interpY` is `Infinity` | none, unless the sign of zero matters to you |

Domains of the `sampleRandom` parameters (parameterization of jStat):

| name | parameters |
|---|---|
| `beta` | `alpha > 0`, `beta > 0` |
| `centralF` | `df1 > 0`, `df2 > 0` |
| `cauchy` | `local` any number, `scale > 0` |
| `chisquare`, `studentt` | `dof > 0` |
| `exponential` | `rate > 0` (mean `1 / rate`) |
| `gamma`, `invgamma` | `shape > 0`, `scale > 0` (`gamma` mean `shape × scale`) |
| `kumaraswamy` | `alpha > 0`, `beta > 0` |
| `lognormal`, `normal` | `mu` any number, `sigma >= 0` (0 gives a constant) |
| `weibull` | `scale > 0`, `shape > 0` |
| `uniform`, `arcsine` | `a < b` |
| `poisson` | `l > 0` |
| `triangular` | `a < b`, `a <= c <= b` (`c` is the mode) |

Known limitation: with extreme parameters inside the domain, jStat can still return a finite but wrong value (for example `beta` with both parameters near `1e308`). `poisson` with `l >= 10` takes its random numbers from `Math.random` inside jStat, so `jStat.setRandom` does not make those samples repeatable.

### Gamma fit and non-finite samples (after 1.0.117)
`arrGammaFit` still fits the histogram density by least squares, but the search now starts from the moments of the data (`shape = mean² / variance`, `scale = variance / mean`) and runs on the data divided by their mean. Changing the unit of the data (multiplying `arr`, and `opt.min` / `opt.max` when given, by a positive number) therefore keeps `shape` and multiplies `scale` by the same number.

| call | before | now | migration |
|---|---|---|---|
| `arrGammaFit`, `arrGammaInv`, `arrGammaHist` with data far from 0 (values above about 50, or a very large or very small unit) | the search stopped at its fixed start and returned `shape: 1, scale: 1` (`arrGammaInv([100, 101, 102, 103, 104, 105], 0.5)` gave `inv` 0.693) | the fitted gamma distribution (the same call gives 102.3) | recompute stored results |
| the same functions with other data | — | `shape`, `scale`, `inv` and the fitted curves change in the last digits (relative difference below 1e-4 when the histogram of the fit is the same and the search had converged) | compare with a tolerance |
| the histogram used by the fit (`bs`, `arrPdf`, `arrCounts`) | edges were added up step by step, so the largest value could be left out, and a value exactly on an edge could fall on either side depending on the unit | every value inside `opt.min`..`opt.max` is counted once, and a value on an inner edge belongs to the bin on its left; where this changes a count, the fit changes too (`1..7`: `shape` 1.953 → 1.710) | recompute stored results |
| `opt.shape0`, `opt.scale0` of `arrGammaFit` | the only start of the search (default 1); a poor start was returned as the result | an additional start: both are fitted and the one with the smaller sum of squares is returned; a key that is not given is taken from the moments of the data | the keys are no longer needed to get a fit |
| data that cannot be fitted (for example a coefficient of variation below about 1e-6, some `min`–`max` ranges wider than about 1e5 times the mean, or a range that overflows) | returned the start values or meaningless values | rejects with `can not fit gamma distribution` | handle the rejection |
| `sampleRandom` with `poisson` or `kumaraswamy` | rejected with an internal `TypeError` | returns samples | none |
| `sampleRandom` when jStat draws `NaN` or `±Infinity` (for example `beta` with `alpha = beta = 0.001`, `invgamma` with `shape: 0.001`) | the value was returned; with `low` / `up`, `NaN` was returned and `±Infinity` was drawn again | rejects with `invalid sample: must be a finite number`, with or without `low` / `up`; the sample is not drawn again because that would distort the distribution | use less extreme parameters and handle the rejection |
| `arrGammaInv` when the inverse is `NaN` (`ratio` of about `1e-300` or below with a fitted shape of about 100 or more) | `inv: NaN` | rejects with `can not compute inverse` | handle the rejection |

When the fitted shape is above 1e7, `arrGammaInv` uses the Wilson–Hilferty approximation (within 1e-7 standard deviations for `ratio` from 1e-6 to 1 − 1e-6), because the time of jStat's inverse grows with the shape. With far fewer values than bins (for example 5 values in 30 bins) the sum of squares has several local minima and the result is the one near the moments of the data; use a smaller `opt.n`.

### Histogram bins: the largest value and values on an edge (after 1.0.117)
This applies to `bin`, `histGen`, `arrNormHist`, `arrLogNormHist` and `arrGammaHist`. Every valid value in range is now counted in exactly one bin, and a value that lies on an inner edge always belongs to the bin on its left. Before, rounding of the edges could leave the largest value out, or move a value on an edge to the next bin.

| input | before | now |
|---|---|---|
| `bin([0.1, 0.2, …, 0.9], 8)` | the value 0.9 is not counted | all 9 values are counted |
| 30 random values in 30 bins | the largest value was left out in almost half of the data sets | always counted |
| values on inner edges, with or without `opt.dx` | left or right bin, depending on rounding and on the unit of the data | always the left bin |

- The ends of the first and last bin are exactly the smallest and largest value (or `opt.min` and `opt.max`). An inner edge can equal a data value, and edges can differ in the last digit from earlier versions.
- `avg` of a bin is finite also where the sum of its edges overflows (it was `Infinity`). `barWidth` can differ in the last digit.
- Counts, densities (`pdfs`) and `ratioForCountToPdf` change with the counts. **What you may need to do**: recompute stored histograms and expected values that were produced by earlier versions. No argument changes.
- For integers larger than about 1e15 this also holds without `opt.dx` (after 1.0.118; before, a value on an inner edge could be off by one bin). An edge that has no exact floating-point value, such as 298.9 above 4e15, is rounded to the nearest one, and the returned edge decides.

The fit of `arrGammaFit` does not change.

### Histogram bins with `opt.dx`
`histGen`, `arrNormHist`, `arrLogNormHist` and `arrGammaHist` with `opt.dx` now make bins of width `dx` whose edges are multiples of `dx`: the number of bins is `ceil(max / dx) - floor(min / dx)` (one bin when all the data are the same multiple of `dx`), and every valid value is counted in exactly one bin (`(min, max]`, the first bin also includes its left edge). Before, the number of bins was taken as `round(rmax - rmin) / dx`, which is wrong whenever the range is not a whole number:

| input | before | now |
|---|---|---|
| `0.1, 0.2, …, 0.9`, `dx: 0.1` | 10 bins of width 0.08; the value 0.9 was not counted | 8 bins of width 0.1, all 9 values counted |
| `[0.1, 0.2, 0.3, 0.45, 0.55, 0.7, 0.8, 0.9]`, `dx: 0.3` | 30 bins of width 0.03 | 3 bins of width 0.3 |
| `[0, 1.2, 2.2, 4.4]`, `dx: 0.5` | 10 bins of width 0.45 | 9 bins of width 0.5 |
| `[5, 5, 5]`, `dx: 1` | 30 bins of width 0 | 1 bin `[5, 6]` |
| `dx: 0` or negative | counts with infinite or negative densities | `dx` is treated as not given (`n`, `min`, `max` apply) |

`barWidth`, `pdfs` and `ratioForCountToPdf` follow from the bins. Bin edges are now computed by multiplication instead of repeated addition, so edges can differ in the last digit from earlier versions. Results with a whole-number range and a binary-exact `dx` (such as `dx: 1` over data that span integers) are unchanged.

### No console output on failures
`regLine`, `regPoly`, `regPower`, `regMpLine`, `arrGammaFit` and `arrGeometricAverage` no longer write to the console when they fail; the error messages are unchanged.

### Seeded random sequence (wsemi 1.9.100)
`makeShifts` draws shifts with wsemi `pseudoRandom`, and this package now requires wsemi 1.9.100, which fixes that generator to the standard MT19937 sequence. For the same `seed` the drawn shifts differ from earlier releases (for example `makeShifts(1000, { count: 5, seed: 7 })` was `[208, 262, 650, 832, 895]` and is now `[160, 203, 279, 565, 697]`), and so do statistics computed from them (`shiftAuc`, `shiftMeanDiff`, `familyMaxZ`). Full enumeration (when `count` is at least the number of usable shifts) is unchanged. To reproduce an earlier run, keep its shift array and pass it again, or give your own generator in `opt.rng`.

### Two-tailed mean confidence bounds
`arrAverageWithNormCI` and `arrAverageWithLogNormCI` in `'two-tailed'` mode (the default) now treat `p` as the confidence level and return `[lower, upper]` (see Mean confidence bounds above). Migration: a call that passed `α` (for example 0.05) should pass `1 − α` and read `[lower, upper]`. One-sided modes are unchanged.

### Options that decide what is computed are strict
Besides the window and period options below, these now fail with a fixed message instead of using a default, ignoring the value or taking it literally. `undefined` and `null` still mean "not given"; numeric strings are accepted. Synchronous functions throw, promise functions reject.

| Function | Parameter | Valid values |
|---|---|---|
| `arrMovingAverage` | `opt.mode` | `'PMA'`, `'SMA'` or `'EMA'` (before: anything else was `'PMA'`) |
| `segmentKnots` | `opt.lambda` | number `>= 0` |
| `fitGradeProbs` | `opt.minCount` | integer `>= 0` |
| `regLine`, `regPoly`, `regMpLine` | `opt.useRegIntercept` | `true` or `false` (before: for example `'false'` kept the intercept) |
| `regPoly` | `degree` | integer `>= 1` |
| `bin` | `n` | integer `>= 1` |
| `histGen`, `arrNormHist`, `arrLogNormHist`, `arrGammaHist` | `opt.n`, `opt.nCurve` | integer `>= 1` |
| `arrGammaFit`, `arrGammaInv` | `opt.n` | integer `>= 1` |
| `studentTInv` | `n`, `p` | integer `>= 2`; a number for `p` (before: a non-number `p` was 0.95) |
| `sampleRandom` | `opt.num`, `opt.low`, `opt.up` | integer `>= 1`; numbers for the bounds, `low` also `-Infinity`, `up` also `Infinity` (before: ignored); the distribution parameters are covered above |

"Integer" means a safe integer given as a number or a decimal numeric string: `Infinity`, `1e300` and `'0x10'`, which several of these accepted before, are rejected (the numbers of bins have an upper limit, see above). The functions that read these options also reject an `opt` that is not a plain object (`invalid opt: must be a readable object`); see also Unreadable options below. `arrNormHist`, `arrLogNormHist` and `arrGammaHist` check `arr` before the options.

Migration for `arrMovingAverage` `selectCount`: a value that is not a positive integer used to fall back to `selectCountHalf`; leave the key out (or pass `null`) to get that behaviour.

### Unreadable options
All functions that take `opt` now read only the own properties of a plain object, each once, and never pass on an error thrown while reading it:
- An `opt` that is revoked or not a plain object, or a key whose getter throws, counts as not given for keys such as `dx`, `min`, `max`, `shape0`, `scale0`, `interpX`, `calcR2` and `useSync`. Functions with strict keys (see above) reject it with `invalid opt: must be a readable object` (a throwing strict key gives `invalid opt.<key>: must be …`).
- Before, `regLine`, `regPoly`, `regMpLine`, `regPower`, `bin` and `sampleRandom` threw a raw `TypeError` for a revoked `Proxy`, and several functions passed on the error thrown by a getter or a `get` trap. A `get` trap of a `Proxy` is no longer consulted.
- `regPower` and `bin` have no strict key, so they now ignore a class instance used as `opt` (for example `useSync` on it: `regPower` then returns a Promise).

### Error messages no longer contain the given value
These messages are now fixed strings (they used to contain the value):

| Function | New message |
|---|---|
| `studentTInv` | `invalid n: must be an integer of at least 2`; `invalid p: must be a number from 0 to 1` |
| `regPoly` | `invalid degree: must be a positive integer` |
| `sampleRandom` | `invalid name: must be a supported distribution name`; `invalid opt.up: must be greater than opt.low` |
| `arrAverageWithNormCI`, `arrAverageWithLogNormCI` | `invalid p: must be a number from 0 to 1`; `invalid mode: must be one of 'two-tailed', 'upper-tail', 'lower-tail'` |
| `arrNormInv`, `arrLogNormInv`, `arrGammaInv` | `invalid ratio: must be a number from 0 to 1` (`arrNormInv` also `std <= 0`) |
| `arrGammaFit` | `r <= 0` |

### One-tailed bounds of constant data
`arrAverageWithNormCI` and `arrAverageWithLogNormCI` in one-tailed modes returned `NaN` for all-equal data with `p` 0 or 1; they now return the infinite bound (see Mean confidence bounds).

### Window and period options are strict
The options that decide the window (or period) of a result are no longer replaced by their default when the given value is not valid; the call now throws `invalid opt.<key>: must be …` (the message never contains the given value). `undefined` and `null` still mean "not given" and use the default; numeric strings such as `'42'` or `' 42 '` are accepted and converted. This applies to:

| Function | Option | Valid values | Default |
|---|---|---|---|
| `rollingRank` | `window` | integer `>= 1` | `180` |
| `rollingCorr`, `rollingCorrMean` | `window` | integer `>= 2` | `42` |
| `arrMovingAverage` (`PMA`) | `selectCountHalf` | integer `>= 0` | `2` |
| `arrMovingAverage` (`SMA`, `EMA`) | `selectCountHalf` | integer `>= 1` | `2` |
| `arrMovingAverage` | `selectCount` | integer `>= 1` | not given |

"Integer" means a safe integer given as a number or a decimal numeric string (`iseint` of wsemi): values such as `-1`, `2.5`, `'abc'`, `''`, `'0x10'`, `true`, `NaN`, `Infinity` or `1e300` are rejected, and so is anything below the minimum in the table (`0` is valid only for `selectCountHalf` in `PMA` mode). `arrMovingAverage` checks `opt` before the data; the rolling functions check their input arrays first.

Other differences from earlier versions:
- Before, `rollingRank`, `rollingCorr` and `rollingCorrMean` used the default window for an invalid value (with a warning only when `opt.debug` was `true`).
- Before, `arrMovingAverage` used the default `selectCountHalf` or ignored `selectCount` for most invalid values, and took `Infinity`, `1e300` or hexadecimal strings such as `'0x10'` as a real window. `selectCountHalf: 0` in `SMA` or `EMA` mode produced meaningless output (an `SMA` of `null`, an `EMA` that oscillates).
- `selectCountHalf` and `selectCount` are checked whenever they are given, even when the mode does not use them (`selectCount` in `SMA` or `EMA`, `selectCountHalf` in `PMA` with `selectCount`), and before the data is looked at.
- An `opt` that is given but is not a plain object (a string, a number, an array, a class instance) now throws `invalid opt: must be a readable object` for these four functions (`rollingRank` already did). Only own properties of `opt` are read, once each, through their property descriptors (a `get` trap of a `Proxy` is not consulted).
- `rollingCorr` and `rollingCorrMean` use a faster algorithm for `window <= 4096`; results can differ from earlier versions in the last digits (within `1e-12`; at most about `4e-15` in our random comparisons, up to about `4e-13` on constructed near-constant inputs with large windows, where the new value is the closer one to the exact result). Positions of `NaN` are unchanged, and larger windows give bit-identical results. A window longer than the series still gives all `NaN`.

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-statistic/w-statistic.html).
