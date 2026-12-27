// Headless self-play in the actual production JS / WASM stack.
// Pass a second argument to collect observation/mask/Q records for reference.py.
import {readFileSync,openSync,writeSync,closeSync} from 'node:fs'
import assert from 'node:assert/strict'
import {Engine} from '../src/engine.js'
import {mjaiEvents} from '../src/mjai.js'
import {policy} from '../src/mortal.js'
import {loadEncoder} from '../src/encoder.js'
import {loadNetwork} from '../src/network.js'

let seed=+process.env.SEED||73917
Math.random=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32)
const encode=await loadEncoder(readFileSync('encoder/riichi.wasm'))
const evalNet=await loadNetwork(readFileSync('network/s42.wasm'),p=>readFileSync('network/model/'+p.name))
const file=process.argv[3]?openSync(process.argv[3],'w'):null
const times=[],counts={},seats=[0,0,0,0]
const policyFn=policy(encode,state=>{
  const start=performance.now(),q=evalNet(state)
  times.push(performance.now()-start)
  if(file!==null) writeSync(file, Buffer.from(Float32Array.from([...state.obs,...state.mask,...q]).buffer))
  return q
})
function decide(view, actions, mode) {
  seats[view.seat]++
  const r=policyFn(view,actions,mode)
  assert(actions.includes(r.pick))
  assert.equal(new Set(r.discards.map(d=>d.action.tile)).size,r.discards.length)
  assert(r.discards.every(c=>Number.isFinite(c.q)))
  if (['discard','riichi'].includes(r.pick.type)) assert.equal(r.pick,r.discards[0].action)
  counts[r.pick.type]=(counts[r.pick.type]||0)+1
  return r
}
const n=+(process.argv[2]||1)
for (let match=0;match<n;match++){
  const mode=process.env.MODE||'single'
  let engine=new Engine({mode,difficulty:'mortal',dealer:match%4},null,decide)
  let g=engine.state(),steps=0
  while(g.phase!=='end'){
    assert(++steps<8000)
    assert.equal(engine.game.fallbacks,0)
    if(steps===33){
      const saved=engine.save()
      engine=Engine.restore(saved,decide)
      assert.deepEqual(engine.state(),g)
    }
    if(g.result) console.log(match,g.round,g.handNo,g.result.name,g.result.points,g.result.scores,steps)
    if(!g.actions.length)g=engine.step()
    else g=engine.act(decide(mjaiEvents(engine.game,0),g.actions,mode).pick)
  }
  assert.equal(g.end.scores.reduce((a,b)=>a+b),100000)
}
if(file!==null)closeSync(file)
times.sort((a,b)=>a-b)
console.log({seats,counts,inferences:times.length,median:times[Math.floor(times.length*.5)],p95:times[Math.floor(times.length*.95)]})
