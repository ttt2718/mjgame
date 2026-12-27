// One network in the game worker. Keep all 40 residual blocks resident and
// fill the WASM arena directly instead of duplicating a full model buffer.
import parts from '../network/model/parts.json' with {type:'json'}
export {parts}
export const bytes = parts.reduce((n,p)=>n+p.size,0)
export async function verified(part, data) {
  if (data.byteLength!==part.size) return false
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',data))
  return part.hash===Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('')
}

export async function loadNetwork(binary, readPart, progress=()=>{}) {
  const {instance} = await WebAssembly.instantiate(binary,{env:{expf:Math.exp}})
  const w = instance.exports
  const arena = new Uint8Array(w.memory.buffer, w.weights(), bytes)
  let next=0,offset=0,loaded=0
  async function load() {
    while (next < parts.length) {
      const part = parts[next++], start=offset
      offset += part.size
      const block = await readPart(part)
      if (!await verified(part,block)) throw Error('Mortal 模型校验失败')
      arena.set(new Uint8Array(block),start)
      loaded += part.size
      progress(loaded,bytes)
    }
  }
  await Promise.all(Array.from({length:4},load))
  const input = new Float32Array(w.memory.buffer,w.input(),1012*34)
  return function evaluate({obs,mask}) {
    if (obs.length!==input.length || mask.length!==46 || !mask.some(Boolean)) throw Error('Mortal 输入无效')
    input.set(obs)
    const head = new Float32Array(w.memory.buffer,w.forward(),47)
    let sum=0,count=0
    for(let i=0;i<46;i++) if(mask[i]){sum+=head[i+1];count++}
    if (!Number.isFinite(sum+head[0])) throw Error('Mortal 输出异常')
    const center=sum/count
    return Float32Array.from(mask,(legal,i)=>legal ? head[0]+head[i+1]-center : -Infinity)
  }
}
