// Model chunks are content-addressed and survive shell-only releases. The
// service worker handles shell files. Loading chunks here avoids a second
// 43 MB transfer on a fresh, as yet uncontrolled, PWA installation.
import {loadEncoder} from './encoder.js'
import {loadNetwork,verified} from './network.js'
import {policy} from './mortal.js'

export async function install(signal, progress) {
  const scope=new URL('./',self.location.href)
  let cache=null, durable=true
  try { cache=await caches.open('mj-weights:'+scope.href) } catch { durable=false }
  const fetchBytes=async path=>{
    const ctrl=new AbortController()
    const stop=()=>ctrl.abort()
    const timer=setTimeout(stop,30000)
    signal.addEventListener('abort',stop)
    try {
      if (signal.aborted) throw Error('跳过安装')
      const response=await fetch(new URL(path,scope),{signal:ctrl.signal})
      if (!response.ok) throw Error('资源下载失败 '+response.status)
      return await response.arrayBuffer()
    } finally {
      signal.removeEventListener('abort',stop)
      clearTimeout(timer)
    }
  }
  async function read(part) {
    const url=new URL('model/'+part.name,scope).href
    if(cache){
      try {
        const stored=await cache.match(url)
        if(stored){
          const data=await stored.arrayBuffer()
          if(await verified(part,data)) return data
          await cache.delete(url)
        }
      }catch { durable=false }
    }
    let data
    for(let i=0;i<2;i++) {
      try{
        data=await fetchBytes(url)
        if(await verified(part,data)) break
        throw Error('模型分块损坏')
      }catch(error){ if(i || signal.aborted)throw error }
    }
    if(cache) {
      try {await cache.put(url,new Response(data))}catch{durable=false}
    }
    return data
  }
  const [encode,evaluate]=await Promise.all([
    fetchBytes('riichi.wasm').then(loadEncoder),
    fetchBytes('s42.wasm').then(wasm=>loadNetwork(wasm,read,progress))
  ])
  if(signal.aborted)throw Error('跳过安装')
  return {decide:policy(encode,evaluate),durable}
}
