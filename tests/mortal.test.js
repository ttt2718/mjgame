import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Engine} from '../src/engine.js';
import {mjaiEvents} from '../src/mjai.js';
import {loadEncoder} from '../src/encoder.js';
import {loadNetwork, parts, verified} from '../src/network.js';
import {policy} from '../src/mortal.js';

const read = path => readFileSync(new URL('../'+path,import.meta.url));
const readPart = part => read('network/model/'+part.name);
const encode = await loadEncoder(read('encoder/riichi.wasm'));
const evaluate = await loadNetwork(read('network/s42.wasm'),readPart);
const decide = policy(encode,evaluate);
const dealer = 'm147p147s147z1234';
const pinfu = 'm123456p45s789z33';
const near = [38000,17500,18000,26500];
const far = [38000,15000,20000,27000];

// Reuse the engine's physical tile set. Supply hands in current wind order.
// At South 4 id 0 is the dealer, id 1 is South and was the original dealer.
function deal(hands,draw,scores) {
  const save = new Engine({mode:'south',difficulty:'normal'}).save();
  const wall = save.start.tiles.sort();
  const dealt = hands.map(s => s.match(/[mpsz]\d+/g)
    .flatMap(group => [...group.slice(1)].map(n => group[0]+n)));
  const marker = 'z6';
  for (const h of dealt) assert.equal(h.length,13);
  for (const tile of [...dealt.flat(),draw,marker]) {
    const i = wall.indexOf(tile);
    assert.notEqual(i,-1,'too many copies of '+tile);
    wall.splice(i,1);
  }
  while (dealt.length<4) dealt.push(wall.splice(0,13));
  wall.splice(4,0,marker);
  wall.push(draw,...dealt.flat().reverse());
  assert.equal(wall.length,136);
  save.config.difficulty='mortal';
  if (scores) {
    save.config.dealer=1;
    Object.assign(save.start,{round:1,hand:3,scores});
  }
  const calls = [];
  const engine = Engine.restore(save,(view,moves,mode) => {
    const result = decide(view,moves,mode);
    calls.push({seat:view.seat,moves,...result});
    return result;
  });
  return {engine,calls};
}

test('real S42 parts reject truncation and corruption', async () => {
  const part=parts[0], bytes=readPart(part);
  assert.equal(await verified(part,bytes),true);
  assert.equal(await verified(part,bytes.subarray(1)),false);
  bytes[0]^=1;
  assert.equal(await verified(part,bytes),false);
});

test('South 4: take 1000 to overtake third, pass on the same hand if it locks fourth', () => {
  for (const scores of [near,far]) {
    const {engine,calls} = deal([dealer,pinfu,'m268p258s258z1256','m369p369s369z1247'],'p3',scores);
    engine.act({type:'discard',tile:'p3',draw:true});
    const south = calls.find(c => c.seat===0);
    assert.ok(south.moves.some(a => a.type==='ron'));
    assert.equal(south.guarded,scores===far);
    assert.equal(south.pick.type,scores===near?'ron':'pass');
    // The policy combines S42 with Mortal's all-last agari guard.
    const s = engine.step();
    if (scores===near) {
      assert.equal(s.result.winner,1);
      assert.equal(s.result.points,1000);
      assert.equal(engine.step().end.rank[1],3);
    } else {
      assert.equal(s.result,null);
      assert.deepEqual(s.last,{type:'draw',player:1});
    }
    assert.equal(engine.game.fallbacks,0);
  }
});

test('two-stage riichi picks the better wait and ranks five distinct legal discards', () => {
  const {engine} = deal([pinfu],'p7');
  const s = engine.state();
  const {pick,discards} = decide(mjaiEvents(engine.game,0),s.actions,s.mode);
  assert.deepEqual(s.actions.filter(a=>a.type==='riichi').map(a=>a.tile),['p4','p7']);
  assert.deepEqual(pick,{type:'riichi',tile:'p7',draw:true});
  assert.equal(discards[0].action,pick);
  assert.deepEqual(discards.slice(0,5).map(d=>d.action.tile),['p7','z3','p4','p5','s9']);
  assert.equal(new Set(discards.map(d=>d.action.tile)).size,discards.length);
  assert.ok(discards.every(d=>s.actions.includes(d.action) && Number.isFinite(d.q)));
  assert.equal(engine.act(pick).players[0].river[0],'p7_*');
  assert.equal(engine.game.fallbacks,0);
});

test('two legal concealed kans trigger kan selection and a replacement draw', () => {
  const {engine} = deal(['m2222p1111s456z33'],'z4');
  const s = engine.state();
  const {pick} = decide(mjaiEvents(engine.game,0),s.actions,s.mode);
  assert.deepEqual(s.actions.filter(a=>a.type==='kan').map(a=>a.meld),['m2222','p1111']);
  assert.deepEqual(pick,{type:'kan',meld:'p1111'});
  engine.act(pick);
  const replacement=engine.step();
  assert.equal(replacement.dora.length,2);
  assert.equal(replacement.last.type,'draw');
  assert.equal(engine.game.fallbacks,0);
});

test('Mortal calls pon and evaluates the post-call discard even after restoring pending replies', () => {
  const {engine,calls} = deal([dealer,'m123p1456s456z755','m268p258s258z1267','m369p369s369z1247'],'z5',near);
  engine.act({type:'discard',tile:'z5',draw:true});
  assert.deepEqual(calls[0].pick,{type:'pon',meld:'z555-'});
  const clone = Engine.restore(engine.save(),decide);
  const s = engine.step();
  assert.deepEqual(s,clone.step());
  assert.equal(s.last.type,'pon');
  assert.equal(calls.at(-1).pick.type,'discard');
  const after=engine.step();
  assert.deepEqual(after,clone.step());
  assert.equal(after.last.tile,calls.find(c=>c.pick.type==='discard').pick.tile);
  assert.equal(engine.game.fallbacks+clone.game.fallbacks,0);
});
