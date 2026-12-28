import {loadEncoder} from './encoder.js'
import {loadNetwork,parts,verified} from './network.js'
import {policy as mortalPolicy} from './mortal.js'
import {loadEpsilon} from './epsilon-model.js'
import {epsilonPolicy} from './epsilon.js'

export const modelBytes={mortal:parts.reduce((n,p)=>n+p.size,0),epsilon:13820790}
const epsilonFiles=[
  {name:'w4p.json',size:2724,hash:'40a0e9d92d111326646802a8cfc440aa498a2cfe7f75fa1bf44557914f0ecabe'},
  {name:'w4p.bin',size:7066440,hash:'cbdeca1ffd3ccf06c94dc45aeb03eeb79410d02e322a3a81b5551a356d6607e4'},
  {name:'hand-shape-v4.bin',size:6751626,hash:'a59b5d4a5e87d60da8f8ed113f28eba4bb04430446d5abb0226235b88aa5d84c'}
]

export function createModels(signal,notify=()=>{}) {
  const scope=new URL('./',self.location.href)
  let cache=null,durable=true,opened=Promise.resolve()
  const state={
    mortal:{loaded:false,cached:false,loading:false,error:''},
    epsilon:{loaded:false,cached:false,loading:false,error:''}
  }
  const downloads={},instances={},policies={}
  try { opened=caches.open('mj-weights:'+scope.href).then(c=>{cache=c}).catch(()=>{durable=false}) } catch { durable=false }
  const emit=()=>notify({models:JSON.parse(JSON.stringify(state)),durable})
  async function fetchBytes(path) {
    const ctrl=new AbortController(),stop=()=>ctrl.abort(),timer=setTimeout(stop,30000)
    signal.addEventListener('abort',stop)
    try {
      if(signal.aborted)throw Error('跳过安装')
      const response=await fetch(new URL(path,scope),{signal:ctrl.signal})
      if(!response.ok)throw Error('资源下载失败 '+response.status)
      return await response.arrayBuffer()
    } finally {signal.removeEventListener('abort',stop);clearTimeout(timer)}
  }
  async function read(path,part) {
    await opened
    const url=new URL(path,scope).href
    if(cache)try {
      const stored=await cache.match(url)
      if(stored) {
        const data=await stored.arrayBuffer()
        if(await verified(part,data))return data
        await cache.delete(url)
      }
    } catch {durable=false}
    let data
    for(let i=0;i<2;i++)try {
      data=await fetchBytes(url)
      if(await verified(part,data))break
      throw Error('模型数据损坏 '+part.name)
    } catch(error){if(i||signal.aborted)throw error}
    if(cache)try{await cache.put(url,new Response(data))}catch{durable=false}
    return data
  }
  async function downloadMortal() {
    let next=0,loaded=0
    async function run(){while(next<parts.length){const p=parts[next++];await read('model/'+p.name,p);loaded+=p.size;notify({modelProgress:{name:'mortal',loaded,total:modelBytes.mortal}})}}
    await Promise.all(Array.from({length:4},run))
  }
  async function downloadEpsilon() {
    let loaded=0
    for(const p of epsilonFiles){await read('epsilon/data/'+p.name,p);loaded+=p.size;notify({modelProgress:{name:'epsilon',loaded,total:modelBytes.epsilon}})}
  }
  async function download(name) {
    state[name].loading=true;state[name].error='';emit()
    try {
      await (name==='mortal'?downloadMortal():downloadEpsilon())
      state[name].cached=true
    } catch(error) {
      state[name].error=error.message||'模型下载失败'
      delete downloads[name]
      throw error
    } finally {state[name].loading=false;emit()}
  }
  async function instantiate(name) {
    state[name].loading=true;emit()
    try {
      if(name==='mortal') {
        const [encode,evaluate]=await Promise.all([
          fetchBytes('riichi.wasm').then(loadEncoder),
          fetchBytes('s42.wasm').then(wasm=>loadNetwork(wasm,p=>read('model/'+p.name,p)))
        ])
        policies[name]=mortalPolicy(encode,evaluate)
      } else {
        const [index,weights,table]=await Promise.all(epsilonFiles.map(p=>read('epsilon/data/'+p.name,p)))
        policies[name]=epsilonPolicy(loadEpsilon(JSON.parse(new TextDecoder().decode(index)),new Uint8Array(weights),table))
      }
      state[name].loaded=true;state[name].error=''
      return policies[name]
    } catch(error) {
      state[name].error=error.message||'模型启动失败'
      delete instances[name]
      throw error
    } finally {state[name].loading=false;emit()}
  }
  async function ensure(name,instantiatePolicy=true) {
    if(!Object.hasOwn(state,name))throw Error('未知模型 '+name)
    downloads[name]??=download(name)
    await downloads[name]
    if(!instantiatePolicy)return
    if(!policies[name])instances[name]??=instantiate(name)
    return instances[name]
  }
  function releaseExcept(names) {
    for(const name of Object.keys(policies))if(!names.includes(name)) {
      delete policies[name];delete instances[name];state[name].loaded=false
    }
    emit()
  }
  return {ensure,releaseExcept,state,get durable(){return durable}}
}
