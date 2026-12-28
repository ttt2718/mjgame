import {Engine} from './engine.js'
import {analyze,manualState} from './analysis.js'
import {createModels} from './store.js'
import {mjaiEvents,toMjai} from './mjai.js'

let engine,engineDecide,last,lastError,recommendation='epsilon'
const neural={},boot=new AbortController()
const models=createModels(boot.signal,data=>self.postMessage(data))
Promise.allSettled([models.ensure('epsilon',false),models.ensure('mortal',false)]).then(()=>{
  self.postMessage({cacheReady:true,models:models.state,durable:models.durable})
})
function manualView(state){
  const seat=state.players[0].wind
  return {seat,events:[{
    type:'start_kyoku',bakaze:'ES'[state.round],kyoku:1,oya:0,honba:0,kyotaku:0,
    scores:[25000,25000,25000,25000],dora_marker:toMjai(state.dora[0]),
    tehais:state.players.map((_,i)=>i===seat?state.hand.slice(0,13).map(toMjai):Array(13).fill('?'))
  },{type:'tsumo',actor:seat,pai:toMjai(state.draw)}]}
}
function decide(view,actions,mode,name){
  if(!neural[name])throw Error(name+' 未启动')
  return neural[name](view,actions,mode)
}
async function requireModel(name){
  if(!['mortal','epsilon'].includes(name))return null
  return neural[name]??=await models.ensure(name)
}
async function activate(names){
  models.releaseExcept(names)
  for(const name of Object.keys(neural))if(!names.includes(name))delete neural[name]
}
async function advise(state) {
  let decision
  const manual=state.manual
  const eligible=!manual||state.draw&&state.round<2&&!state.visible.length&&state.dora.length===1
  if(eligible&&state.actions.length){
    try{
      await requireModel(recommendation)
      await activate([...new Set([engine?.config.difficulty,recommendation].filter(x=>['mortal','epsilon'].includes(x)))])
      const view=manual?manualView(state):mjaiEvents(engine.game,0,recommendation==='epsilon')
      decision=decide(view,state.actions,state.mode,recommendation)
    }catch(error){console.warn(recommendation+' 本手改用牌效分析',error.message)}
  }
  return analyze(state,decision)
}
self.onmessage=async ({data:{id,type,payload,recommend:selected}})=>{
  if(type==='skip'){boot.abort();return}
  try {
    if(selected&&selected!==recommendation){recommendation=selected;last=null}
    if(type==='manual'||type==='analyze'||type==='review'){
      let analysis
      if(type==='manual')analysis=await advise(manualState(payload.hand,payload.dora,payload))
      else if(type==='review')analysis=analyze(payload.state,payload.decision)
      else analysis=last??=await advise(engine.state())
      self.postMessage({id,analysis})
      return
    }
    last=null
    if(type==='new'||type==='restore'){
      const config=type==='new'?payload:payload.config
      if(type==='restore'&&config?.difficulty==='strong'&&!payload.modelVersion)config.difficulty='epsilon'
      let policy=null
      if(['mortal','epsilon'].includes(config.difficulty)){
        try{policy=await requireModel(config.difficulty);await activate([config.difficulty])}
        catch(error){console.warn(config.difficulty+' 加载失败，使用强档',error.message)}
      }else await activate([])
      engineDecide=policy?decide:null
    }
    if(type==='new')engine=new Engine(payload,null,engineDecide)
    else if(type==='restore')engine=Engine.restore(payload,engineDecide)
    else if(type==='step')engine.step()
    else if(type==='act')engine.act(payload)
    else throw Error('未知请求')
    const state=engine.state()
    if(['mortal','epsilon'].includes(state.difficulty)&&(!engineDecide||engine.game.fallbacks>0))state.effective='strong'
    const error=engine.game.fallbacks>0&&lastError!==engine.game.fallbacks
    lastError=engine.game.fallbacks
    self.postMessage({id,state,save:{...engine.save(),modelVersion:2},fallback:error})
  }catch(error){self.postMessage({id,error:error.message||'暂时无法计算'})}
}
