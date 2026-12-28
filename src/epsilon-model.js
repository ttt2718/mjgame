import '../epsilon/model.js'
import '../epsilon/tokenizer.js'

export function loadEpsilon(index, weights, table) {
  const Model=globalThis.EpsilonModel, Tokenizer=globalThis.EpsilonTokenizer
  Tokenizer.loadTables(table)
  const data=new Float32Array(weights.buffer,weights.byteOffset,weights.byteLength/4)
  const params=Model.params(index,data)
  return function evaluate(state) {
    const result=Model.forward(params,Tokenizer.tokenize(state,Model.V760),Model.V760)
    const n=state.legal_count,scores=Array.from(result.scores.slice(0,n))
    if(!Number.isInteger(result.chosen)||result.chosen<0||result.chosen>=n||scores.some(x=>!Number.isFinite(x)))
      throw Error('Epsilon 输出异常')
    return {chosen:result.chosen,scores}
  }
}
