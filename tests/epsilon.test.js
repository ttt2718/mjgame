import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadEpsilon} from '../src/epsilon-model.js'
import {epsilonPolicy,epsilonState} from '../src/epsilon.js'
import {Engine} from '../src/engine.js'
import {mjaiEvents} from '../src/mjai.js'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const evaluate=loadEpsilon(JSON.parse(read('epsilon/data/w4p.json')),new Uint8Array(read('epsilon/data/w4p.bin')),read('epsilon/data/hand-shape-v4.bin'))
const references=JSON.parse(read('tests/epsilon-reference.json'))

function dealtGame(hand,draw){
  const save=new Engine({mode:'south',difficulty:'normal'}).save(),wall=save.start.tiles.sort()
  const dealt=hand.match(/[mpsz]\d+/g).flatMap(g=>[...g.slice(1)].map(n=>g[0]+n))
  const others=[]
  for(const tile of [...dealt,draw]){const i=wall.indexOf(tile);assert.notEqual(i,-1);wall.splice(i,1)}
  while(others.length<3)others.push(wall.splice(0,13))
  save.start.tiles=[...wall,draw,...[...dealt,...others.flat()].reverse()]
  save.config.difficulty='epsilon'
  return Engine.restore(save)
}

test('Epsilon v760 matches all 59 upstream state, score and action samples',{timeout:120000},()=>{
  let checked=0
  for(const sample of references.samples){
    const result=evaluate(sample.state),n=sample.state.legal_count
    assert.equal(result.scores.length,n,sample.name)
    const gap=n<2?Infinity:[...sample.scores].sort((a,b)=>b-a)[0]-[...sample.scores].sort((a,b)=>b-a)[1]
    for(let i=0;i<n;i++)assert.ok(Math.abs(result.scores[i]-sample.scores[i])<1e-4,`${sample.name} action ${i}: ${result.scores[i]} != ${sample.scores[i]}`)
    if(gap>=2e-3)assert.equal(result.chosen,sample.chosen,sample.name)
    assert.equal(sample.state.legal[result.chosen][4],sample.state.legal[sample.chosen][4],sample.name)
    checked++
  }
  assert.equal(checked,59)
})

test('live MJAI view becomes a legal Epsilon state with hidden seats redacted',()=>{
  const engine=new Engine({mode:'south',difficulty:'epsilon'}),state=engine.state()
  const view=mjaiEvents(engine.game,0,true),input=epsilonState(view,state.actions)
  assert.equal(input.hand.reduce((a,b)=>a+b,0),14)
  assert.equal(input.round[6],69)
  assert.equal(input.round[0],0)
  assert.equal(input.legal_count,state.actions.length)
  assert.equal(input.event_count,0)
  assert(view.events[0].tehais.every((h,i)=>i===view.seat||h.every(t=>t==='?')))
  const decision=epsilonPolicy(evaluate)(view,state.actions,'south')
  assert(state.actions.includes(decision.pick))
  assert.equal(decision.model,'epsilon')
  assert(new Set(decision.discards.map(d=>d.action.tile)).size,decision.discards.length)
})


test('real Epsilon scores concealed kans and keeps red and ordinary fives distinct',()=>{
  const kan=dealtGame('m2222p1111s456z33','z4'),actions=kan.state().actions
  const view=mjaiEvents(kan.game,0,true),input=epsilonState(view,actions)
  assert.deepEqual(input.legal.slice(0,2).map(a=>a.slice(0,2)),[[4,1],[4,9]])
  const decision=epsilonPolicy(evaluate)(view,actions,'south')
  assert(actions.includes(decision.pick))
  assert.equal(input.legal[actions.indexOf(decision.pick)][4],actions.indexOf(decision.pick))
  const ankan=actions.find(a=>a.type==='kan')
  assert.equal(kan.act(ankan).last.type,'kan')

  const red=dealtGame('m012p123s12345z55','m5'),redView=mjaiEvents(red.game,0,true)
  const ranked=epsilonPolicy(evaluate)(redView,red.state().actions,'south').discards
  assert(ranked.some(c=>c.action.tile==='m0'))
  assert(ranked.some(c=>c.action.tile==='m5'))
  assert.equal(new Set(ranked.map(c=>c.action.tile)).size,ranked.length)
})

test('kakan replaces its pon and chankan preserves ippatsu',()=>{
  const start=mjaiEvents(new Engine({difficulty:'normal'}).game,0).events[0]
  const events=[start,
    {type:'tsumo',actor:1,pai:'?'},{type:'dahai',actor:1,pai:'1m',tsumogiri:true},
    {type:'pon',actor:2,target:1,pai:'1m',consumed:['1m','1m']},
    {type:'tsumo',actor:0,pai:'E'},{type:'reach',actor:0},{type:'dahai',actor:0,pai:'E',tsumogiri:true},{type:'reach_accepted',actor:0},
    {type:'tsumo',actor:2,pai:'?'},{type:'kakan',actor:2,pai:'1m',consumed:['1m','1m','1m']}
  ]
  const input=epsilonState({seat:0,events},[{type:'ron'}])
  assert.equal(input.round[0],2)
  assert.equal(input.ippatsu[0],true)
  assert.deepEqual(input.melds[2][0],[4,0,0,3,0])
  assert.deepEqual(input.events[3],[5,2,0,0,0,0,-1,0,1,0])
})
