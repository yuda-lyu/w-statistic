import arrAverageWithNormCI from './src/arrAverageWithNormCI.mjs'

async function test() {

    let arr

    arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
    console.log(await arrAverageWithNormCI(arr, 0.95))
    // => [ 22.51794821345089, 43.84568815018547 ]

    arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
    console.log(await arrAverageWithNormCI(arr, 0.95, 'upper-tail'))
    // => 41.85625495776645

    arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
    console.log(await arrAverageWithNormCI(arr, 0.95, 'lower-tail'))
    // => 24.507381405869904

    arr = [18.7261764705882, 18.6629411764705, 19.3983050847457, 18.5099999999999, 18.9986446886446, 18.9083937823834, 19.1957837837837, 19.0423529411764, 19.2320588235294, 18.8526470588235, 18.7982198952879, 19.0423529411764, 19.075, 18.945238095238, 20.6691240875912]
    console.log(await arrAverageWithNormCI(arr, 0.95, 'upper-tail'))
    // => 19.297020890880212

    arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
    console.log(await arrAverageWithNormCI(arr, 0.25))
    // => [ 31.614124697938454, 34.74951166569791 ]

    arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
    console.log(await arrAverageWithNormCI(arr, 0.5))
    // => [ 29.832518451526187, 36.53111791211017 ]

    arr = [6, 47, 49, 15, 42, 41, 7, 39, 43, 40, 36]
    console.log(await arrAverageWithNormCI(arr, 0.75))
    // => [ 27.336891234600518, 39.026745129035845 ]

    arr = ['abc', '-2.5', -2.5, '-1', -1, '-0.1', -0.1, '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
    console.log(await arrAverageWithNormCI(arr, 0.50))
    // => [ 0.4299331599212357, 2.5700668400787645 ]

    arr = ['abc', '0', 0, '0.1', 0.1, '1', 1, '2.5', 2.5, 22.5, 'xyz']
    console.log(await arrAverageWithNormCI(arr, 0.50))
    // => [ 1.5883177135228952, 5.011682286477105 ]

    arr = [1.2, 2.4, 1.3, 1.3, 0.0, 1.0, 1.8, 0.8, 4.6, 1.4] //Student之睡眠資料(R之sleep)兩藥之差，R之t.test得95%區間[0.7001142, 2.4598858]
    console.log(await arrAverageWithNormCI(arr, 0.95))
    // => [ 0.7001142385042536, 2.4598857614957463 ]

}
test()
    .catch((err) => {
        console.log(err)
    })

//node g.arrAverageWithNormCI.mjs
