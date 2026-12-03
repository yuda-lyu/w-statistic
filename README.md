# w-statistic
A tool for statistical analysis.

![language](https://img.shields.io/badge/language-JavaScript-orange.svg) 
[![npm version](http://img.shields.io/npm/v/w-statistic.svg?style=flat)](https://npmjs.org/package/w-statistic) 
[![license](https://img.shields.io/npm/l/w-statistic.svg?style=flat)](https://npmjs.org/package/w-statistic) 
[![npm download](https://img.shields.io/npm/dt/w-statistic.svg)](https://npmjs.org/package/w-statistic) 
[![npm download](https://img.shields.io/npm/dm/w-statistic.svg)](https://npmjs.org/package/w-statistic) 
[![jsdelivr download](https://img.shields.io/jsdelivr/npm/hm/w-statistic.svg)](https://www.jsdelivr.com/package/npm/w-statistic)

## Documentation
To view documentation or get support, visit [docs](https://yuda-lyu.github.io/w-statistic/w-statistic.html).

## Numeric handling
Functions that take a numeric array (or numeric options) only use finite numbers. `±Infinity` (including the strings `'Infinity'`, `'-Infinity'` and `'1e400'`) is treated like any other non-numeric value: it is not counted and not used in the calculation, and an option given as `±Infinity` (for example `opt.min`, `opt.max`, `opt.dx`, `opt.interpX`) is treated as not given. When no usable number is left, each function keeps its usual no-data result (for example `null`, `[]` or a rejected promise). Numeric strings follow `isenum` of wsemi: decimal notation only, so `'0x10'` is not counted.

```alias
arrAverage([1, 2, 3, Infinity, -Infinity]) // => 2
```

An element that is not a valid number (a marker string such as `'-'`, `null`, a boolean, an object, `NaN`, `±Infinity`) never makes a call fail: it is left out of the calculation. For regression (`regLine`, `regPoly`, `regPower`) a point is left out as a whole when either coordinate is not a valid number (`regPower` also needs both coordinates greater than 0). `regMpLine` hands its matrices to a third-party package as they are and does not skip elements.

For the exponential moving average (`arrMovingAverage` with `mode: 'EMA'`), a point that is not a valid number is left out of the recursion and its output repeats the previous EMA. The first valid point is the seed; the points before it have no EMA yet and their output is `null` (all `null` when no point is valid, like the other two modes). The output always keeps the length of the input and is finite from the first valid point on.

```alias
arrMovingAverage([10, 12, 'abc', 13, 12], { mode: 'EMA', selectCountHalf: 2 })
// => [10, 11.333333333333334, 11.333333333333334, 12.444444444444445, 12.148148148148147]
arrMovingAverage(['x', null, 12, 'z', 11], { mode: 'EMA', selectCountHalf: 2 })
// => [null, null, 12, 12, 11.333333333333334]
```

`arrNormHist` and `arrLogNormHist` reject with `'no effective data'` when no valid number is left (`arrLogNormHist` also when no valid number is greater than 0).

## Quantile (type 7)
`arrQuantile7(arr, ratio)` returns the type 7 quantile (the default of R `quantile` and numpy `quantile`): the sorted valid numbers are interpolated linearly at position `(n - 1) * ratio`. It differs from `arrQuartile`, which returns the nearest original value (population quantile). Only finite numbers are used; it returns `null` for a non-array, an empty array, no valid number, or a `ratio` that is not a number from 0 to 1.

```alias
arrQuantile7([3, 6, 7, 8, 8, 10, 13, 15, 16, 20], 0.25) // => 7.25
arrQuartile([3, 6, 7, 8, 8, 10, 13, 15, 16, 20], 0.25) // => 7
```

## Position-aligned series functions
These functions take series whose elements line up bar by bar, so an element can never be dropped. Unlike the functions above, an element that is not a valid number (`null`, `undefined`, a marker string, `NaN`, `±Infinity`, a boolean, an object, a hole of a sparse array) is kept in place as a missing value (`NaN`); numeric strings are converted. Event flags and masks (`select`, `base`, `opt.mask`), shifts and phases must be valid (0/1 or non-negative integers) or the call throws `invalid <name>[i]: must be …` (the message never contains the given value). Results are plain arrays with `NaN` where a value cannot be computed.

| Group | Functions |
|---|---|
| Discrimination | `rocAuc(score, label, opt)`: ROC AUC, ties count 1/2, via the Wilcoxon rank sum of simple-statistics |
| Circular-shift tests | `shiftCapacity`, `makeShifts`, `shiftAuc`, `shiftMeanDiff`, `familyMaxZ`, `oneTailP`, `trimRange` |
| Grades and their probabilities | `gradeQuantile` (also used for strata), `gradeCount`, `gradeCell`, `fitGradeProbs`, `evalGradeProbs` |
| Rolling | `rollingRank` (via jStat `percentileOfScore`), `rollingCorr`, `rollingCorrMean` (via simple-statistics `sampleCorrelation`) |
| Segmented regression | `segmentKnots`, `segmentKnotsAvg`, `regLinearSpline` |

### Circular-shift tests
The null distribution is the same statistic with the target (or value) series rotated inside its segment. `makeShifts(span)` uses the whole cyclic group without the actual alignment by default (`margin` 0): when the number of usable shifts (`shiftCapacity`) is at most `count` (300) it returns all of them, otherwise it draws `count` distinct shifts (simple-statistics `sample`, seeded). The one-tailed p is `(k + 1) / (S + 1)`, where `S` is the number of shifts and `k` counts the controls at least as extreme as the observed value plus the controls that cannot be computed (`nMissing`, counted against the observed value); its lowest possible value is `pMin = 1 / (S + 1)`. For a single segment (or segments of equal length), `margin` 0 and all usable shifts it is an exact permutation p; with segments of unequal length the shifts do not form the whole group of the longer segments and p is approximate; with drawn shifts it is valid on average over a uniform draw from the whole group (`margin` 0) made without looking at the data (`makeShifts` needs at least `minDistinct`, by default 20, usable shifts), and a fixed seed reused on particular data can deviate slightly (a constructed case gave 1.22% for a 1% test). Statistics that are equal up to rounding (within 1e-13 relative) count as ties, which keeps p conservative. Means and standard deviations use compensated sums after removing a common center (only when that subtraction is exact for every value used; for `shiftMeanDiff` also only when no value grows in magnitude) and power-of-two scaling, so their absolute error is about machine epsilon times the largest absolute value involved; values of extreme magnitudes that cancel each other can still give a large relative error, subnormal values can be misordered, and a `z` whose true value is close to `Number.MAX_VALUE` can come out as `±Infinity`. `shiftAuc` and `shiftMeanDiff` reject repeated shifts and shifts equal to 0 modulo a segment length, because both make the test too liberal.

- `margin > 0` removes the controls closest to the actual alignment and makes the test liberal (family error about twice the nominal rate at margin 10 in simulations); keep 0 unless you calibrate with simulated no-signal data.
- The test assumes that rotating one side inside the segment leaves the joint distribution unchanged. In practice at least one side (score or target) should be short-memory compared with the segment; when both persist (for example a trend state against a ranked score), even the full group can be liberal: calibrate with no-signal data of the same structure.
- With `strata`, the target is rotated across strata, so the null is "no association in the whole segment", not "no increment within strata".
- `familyMaxZ(cells)` corrects for many cells tried on the same shifts (max-T); all cells must carry the same `shifts` in the same order and rotate the outcome side the same way. Each cell is standardized with its observed value and its controls together, so the observed value and the controls are ranked alike. Decide with `p <= 1 - level`, evaluated as `k <= floor((1 - level) * (S + 1) * (1 + 1e-9)) - 1` with `p = (k + 1) / (S + 1)` (the 1e-9 absorbs rounding, so that for example `p` 0.2 passes `level` 0.8; a plain floating-point comparison of `p` and `1 - level` can differ within 1e-9 of the boundary); `thr` is the matching threshold for the returned `z` (`|z| > thr` exactly when `p <= 1 - level`), `Infinity` when `S` is too small for any discovery and `-Infinity` only when `1 - level` is 1 within that tolerance (every cell passes).
- With a phase (for example the bar of the day, `opt.step` 6 for 4-hour bars), `trimRange` aligns a segment and both test functions check that the phase is continuous inside it; fill missing bars with missing-value rows first.

```alias
let sh = makeShifts(240, { step: 6 }) // => [6, 12, …, 234] (39 shifts)
let r = shiftAuc([{ score, label, lo: 0, hi: 240 }], sh, { step: 6 })
r.pHigh // one-tailed p, r.pMin = 1 / 40
```

### Rolling and grades
`rollingRank` counts ties as 1/2 by default (`ties: 'half'`, mid-rank), so both ends of a discrete measure are symmetric; `'strict'` counts only smaller values. `rollingCorr` is `NaN` when a window is incomplete (fewer than `window` bars, or a missing value in either series) or one side is all equal within the window (no scale-dependent tolerance); each window is first shifted by its first value (so a large offset with a tiny variation keeps its deviations; differences far below the machine precision of that first value can round away: a constructed window with an exact correlation of about `1.4e-17` gives 0) and scaled by a power of two, so values near `1e±300` neither overflow nor underflow. `evalGradeProbs` reports the Brier skill against the fitted base rate (`skill`, known in advance) and against the evaluated segment's own climatology (`skillClim`), with the Murphy decomposition `brier = reliability - resolution + uncertainty`.

### Segmented regression
`segmentKnots(y, minLen, { lambda })` finds the globally best piecewise-linear segmentation (dynamic programming, `O(n²)`; with `lambda` 0 it minimizes the residual sum of squares, where a segment's residual sum of squares below `1e-14` of its total sum of squares counts as 0, which does not always mean the most segments because neighbouring segments share their knot), and returns each segment's fit (`slope`, `ya`, `yb`, `sse`, `sst`). `y` is scaled by a power of two first, so the segmentation does not depend on the scale of `y` (the penalty `lambda` is in units of `y` squared: scaling `y` by `c` needs `lambda` times `c²` for the same segmentation; a returned `lambda` outside the range of numbers becomes 0 or `Infinity`). Segment sums come from centered, compensated prefix sums: for `n = 100000` the relative error of a segment's residual sum of squares stays below about `1e-8` for segments of 14 points or more and about `1e-5` for 3 to 7 points or for a long segment with only a few valid points (5 valid points in 100001 gave about `2e-5`). `regLinearSpline(y, knots)` fits a continuous broken line (linear spline) through given knots by least squares (a banded QR with Givens rotations, `O(n)`, so the conditioning is not squared as with normal equations) and returns the values at the knots (all `NaN` when the knots are not determined by the valid points); it is not the polynomial fit of `regPoly`. `y` is scaled by a power of two so that its largest absolute value is about `2^511`, which leaves room both for extrapolated knot values (hundreds of times the data) and for values far smaller than the largest one; subnormal values next to values near `1e308` still underflow, a solution whose true value exceeds `Number.MAX_VALUE` (even a constant `Number.MAX_VALUE` through rounding) comes out as `±Infinity`, and a badly conditioned chain (each segment determined only by a single point next to its right knot) amplifies errors segment by segment and can return all `NaN`.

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
