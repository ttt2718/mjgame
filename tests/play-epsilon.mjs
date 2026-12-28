import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Engine} from '../src/engine.js'
import {mjaiEvents} from '../src/mjai.js'
import {loadEpsilon} from '../src/epsilon-model.js'
import {epsilonPolicy} from '../src/epsilon.js'

let seed=Number(process.env.SEED)||760
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const evaluate=loadEpsilon(JSON.parse(read('epsilon/data/w4p.json')),new Uint8Array(read('epsilon/data/w4p.bin')),read('epsilon/data/hand-shape-v4.bin'))
const decide=epsilonPolicy(evaluate),times=[],counts={},seats=[0,0,0,0]
function choose(view,actions,mode){
  const start=performance.now(),result=decide(view,actions,mode)
  times.push(performance.now()-start);seats[view.seat]++
  assert(actions.includes(result.pick))
  assert(result.discards.every(c=>actions.includes(c.action)&&Number.isFinite(c.q)))
  assert.equal(new Set(result.discards.map(c=>c.action.tile)).size,result.discards.length)
  if(['discard','riichi'].includes(result.pick.type))assert.equal(result.pick,result.discards[0].action,JSON.stringify(result))
  counts[result.pick.type]=(counts[result.pick.type]||0)+1
  return result
}
let engine=new Engine({mode:'south',difficulty:'epsilon',dealer:0},null,choose)
let state=engine.state(),steps=0,hands=0
while(state.phase!=='end'){
  assert(++steps<8000)
  assert.equal(engine.game.fallbacks,0)
  if(steps===37){const saved=engine.save();engine=Engine.restore(saved,choose);assert.deepEqual(engine.state(),state)}
  if(state.result){hands++;console.log('hand',hands,state.result.name,state.result.points,steps)}
  if(!state.actions.length)state=engine.step()
  else state=engine.act(choose(mjaiEvents(engine.game,0,true),state.actions,state.mode).pick)
}
assert.equal(state.end.scores.reduce((a,b)=>a+b,0),100000)
times.sort((a,b)=>a-b)
console.log(JSON.stringify({steps,hands,seats,counts,inferences:times.length,medianMs:times[Math.floor(times.length*.5)],p95Ms:times[Math.floor(times.length*.95)],node:process.version,platform:process.platform,arch:process.arch}))
