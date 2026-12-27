import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import {loadEncoder} from '../src/encoder.js'

const wasm = readFileSync(new URL('riichi.wasm',import.meta.url))
const encode = await loadEncoder(wasm)
const allowed = mask => [...mask].flatMap((v,i) => v ? [i] : [])
const begin = (hand, params={}) => ({
  type:'start_kyoku',bakaze:'E',kyoku:1,honba:0,kyotaku:0,oya:0,
  scores:[25000,25000,25000,25000],dora_marker:'F',
  tehais:[hand.split(' '), ...[1,2,3].map(()=>Array(13).fill('?'))], ...params,
})
const draw = (pai,actor=0) => ({type:'tsumo',actor,pai})

test('No host functions. MJAI input validates seat, version and event format', () => {
  assert.deepEqual(WebAssembly.Module.imports(new WebAssembly.Module(wasm)),[])
  assert.throws(()=>encode(4,[]))
  assert.throws(()=>encode(1,[],5))
  assert.throws(()=>encode(1,[draw('?')]), /start_kyoku/)
  assert.throws(()=>encode(1,[{type:'test'}]), /unknown variant/)
})

test('Mortal v4 features, independent copies, red five and riichi stages', () => {
  const deal = begin('1m 2m 3m 4m 5mr 6m 4p 5p 7s 8s 9s W W')
  const ev = [deal, draw('N')]
  const {obs,mask} = encode(0,ev)
  assert.equal(obs.length, 1012*34)
  assert.equal(mask.length, 46)
  assert.ok(obs.every(v=> v>=0 && v<=1))
  assert.deepEqual(allowed(mask),[0,1,2,3,5,12,13,24,25,26,29,30,34,37])
  assert.equal(obs[4],1)  // deaka count
  assert.equal(obs[34+29],1) // second W
  assert.equal(obs[4*34],1) // 5mr flag
  const reach = encode(0,[...ev,{type:'reach',actor:0}])
  assert.equal(reach.mask[37],0)
  assert.equal(reach.mask[30],1)
  assert.equal(mask[37],1)
  assert.deepEqual(encode(0,ev),{obs,mask,agariGuard:false})
})

test('All-last agari guard distinguishes a rank gain from locking fourth', () => {
  for (const [scores,canImprove] of [[[17500,18000,26500,38000],true],[[15000,20000,27000,38000],false]]) {
    const deal = begin('1m 2m 3m 4m 5m 6m 4p 5p 7s 8s 9s W W',
      {bakaze:'S',kyoku:4,oya:3,scores})
    const {mask,agariGuard} = encode(0,[deal,draw('?',3),
      {type:'dahai',actor:3,pai:'3p',tsumogiri:true}])
    assert.deepEqual(allowed(mask),[38,43,45])
    assert.equal(agariGuard,canImprove)
  }
})

test('Two concealed quads use the distinct kan selection stage', () => {
  const ev = [begin('1m 1m 1m 1m 2p 2p 2p 2p 4s 5s 6s W W'),draw('9m')]
  assert.equal(encode(0,ev).mask[42],1)
  assert.deepEqual(allowed(encode(0,ev,4,true).mask),[0,10])
})
