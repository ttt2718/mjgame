import {Engine} from './engine.js'
import {analyze,manualState} from './analysis.js'
import {install} from './store.js'
import {mjaiEvents,toMjai} from './mjai.js'

let engine, decide, last, lastError
const boot=new AbortController()
const startup=install(boot.signal,(n,max)=>{
  if(!boot.signal.aborted)self.postMessage({progress:Math.floor(100*n/max)})
}).then(result=>{
  decide=result.decide
  self.postMessage({model:true,durable:result.durable})
}).catch(error=>{
  if(!boot.signal.aborted)console.warn('Mortal 加载失败',error.message)
  boot.abort()
  self.postMessage({model:false})
})
function manualView(state){
  const seat=state.players[0].wind
  return {seat,events:[{
    type:'start_kyoku',bakaze:'ES'[state.round],kyoku:1,oya:0,honba:0,kyotaku:0,
    scores:[25000,25000,25000,25000],dora_marker:toMjai(state.dora[0]),
    tehais:state.players.map((_,i)=>i===seat?state.hand.slice(0,13).map(toMjai):Array(13).fill('?'))
  },{type:'tsumo',actor:seat,pai:toMjai(state.draw)}]}
}
function advise(state) {
  let decision
  const manual=state.manual
  const eligible=!manual || state.draw && state.round<2 && !state.visible.length && state.dora.length===1
  if(decide && eligible && state.actions.length){
    try{
      const view=manual ? manualView(state) : mjaiEvents(engine.game,0)
      decision=decide(view,state.actions,state.mode)
    } catch(error){console.warn('本手改用牌效分析',error.message)}
  }
  return analyze(state,decision)
}
self.onmessage=async ({data:{id,type,payload}})=>{
  if(type==='skip'){boot.abort();return}
  try {
    await startup
    if(type==='manual'||type==='analyze'||type==='review'){
      let analysis
      if(type==='manual') analysis=advise(manualState(payload.hand,payload.dora,payload))
      else if(type==='review') analysis=analyze(payload.state,payload.decision)
      else analysis=last??=advise(engine.state())
      self.postMessage({id,analysis})
      return
    }
    last=null
    if(type==='new')engine=new Engine(payload,null,decide)
    else if(type==='restore'){
      // Upgrade v1 strong seats on the next decision. Prior replies and
      // committed scores stay intact, including in the middle of a hand.
      if(payload.config?.difficulty==='strong' && !payload.modelVersion)payload.config.difficulty='mortal'
      engine=Engine.restore(payload,decide)
    }
    else if(type==='step')engine.step()
    else if(type==='act')engine.act(payload)
    else throw Error('未知请求')
    const state=engine.state()
    const fallback=state.difficulty==='mortal' && !decide
    if(fallback)state.effective='strong'
    const error=engine.game.fallbacks>0 && lastError!==engine.game.fallbacks
    lastError=engine.game.fallbacks
    self.postMessage({id,state,save:{...engine.save(),modelVersion:1},fallback:error})
  }catch(error){self.postMessage({id,error:error.message||'暂时无法计算'})}
}
