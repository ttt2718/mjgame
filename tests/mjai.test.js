import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Engine, options} from '../src/engine.js';
import {loadEncoder} from '../src/encoder.js';
import {mjaiEvents, tileIndex, tileAt, toMjai, fromMjai, actionIndex} from '../src/mjai.js';

const ids = [0,1,2,3];
const hidden = () => Array(13).fill('?');
const secret = () => assert.fail('read a concealed tile of another seat');

test('Mortal tile and action IDs include separate red fives and all call shapes', () => {
  const notation = [...'mps'].flatMap(s => Array.from({length:9},(_,n) => (n+1)+s))
    .concat([...'ESWNPFC'],'5mr','5pr','5sr');
  for (const [i,pai] of notation.entries()) {
    const tile = tileAt(i);
    assert.equal(tileIndex(tile),i);
    assert.equal(toMjai(tile+'_*'),pai);
    assert.equal(fromMjai(pai),tile);
    assert.equal(actionIndex({type:'discard',tile}),i);
  }
  assert.deepEqual(['m3-40','m34-0','m340-'].map(meld => actionIndex({type:'chi',meld})),[38,39,40]);
  assert.deepEqual(['riichi','pon','kan','ron','tsumo','abort','pass'].map(type => actionIndex({type})),
    [37,41,42,43,43,44,45]);
  assert.throws(() => tileAt(37));
  assert.throws(() => toMjai('z8'));
  assert.throws(() => fromMjai('?'));
});

test('seat, scores, wind, initial hand and hidden draws survive dealer rotation and resume', () => {
  const save = new Engine({difficulty:'normal', mode:'south', dealer:2}).save();
  Object.assign(save.start, {round:1, hand:3, honba:2, sticks:1, scores:[23000,18000,29000,29000]});
  const {game} = Engine.restore(save);
  const {qipai:q} = game._paipu.log[0][0];
  assert.deepEqual(game.model.player_id,[1,2,3,0]);
  for (const id of ids) {
    const {seat,events:[start,draw]} = mjaiEvents(game,id);
    assert.equal(seat,(id+2)%4);
    assert.deepEqual(start.scores,[29000,29000,23000,18000]);
    assert.equal(start.bakaze,'S');
    assert.equal(start.oya,3);
    assert.equal(start.kyoku,4);
    assert.equal(start.honba,2);
    assert.equal(start.kyotaku,1);
    assert.equal(start.dora_marker,toMjai(q.baopai));
    assert.equal(start.tehais[seat].length,13);
    assert.deepEqual(start.tehais[seat].map(fromMjai),
      q.shoupai[(id+3)%4].match(/[mpsz]\d+/g).flatMap(g => [...g.slice(1)].map(n => g[0]+n)));
    for (const other of ids.filter(x => x!==seat)) assert.deepEqual(start.tehais[other],hidden());
    assert.deepEqual(draw,{type:'tsumo',actor:3,pai:id === 1 ? toMjai(save.start.tiles.at(-53)) : '?'});
  }
});

// Replay small fragments to isolate log conventions including delayed dora
// notifications. Trap access to anything that is not public to the viewer.
function replay(...fragment) {
  const shoupai = ['m1230p134s244z167'];
  for (const i of [1,2,3]) Object.defineProperty(shoupai,i,{get:secret});
  const qipai = {zhuangfeng:0, jushu:0, changbang:0, lizhibang:1,
    defen:[23000,18000,29000,29000], baopai:'z6', shoupai};
  const game = {model:{qijia:0,get shan(){return secret()}},_paipu:{log:[[{qipai}, ...fragment]]}};
  return mjaiEvents(game,0).events.slice(1);
}

test('riichi sticks are paid only once a discard survives, including when called', () => {
  const declaration = [{zimo:{l:1,get p(){return secret()}}},{dapai:{l:1,p:'p0_*'}}];
  const pending = [
    {type:'tsumo',actor:1,pai:'?'},
    {type:'reach',actor:1},
    {type:'dahai',actor:1,pai:'5pr',tsumogiri:true}
  ];
  assert.deepEqual(replay(...declaration),pending);
  assert.deepEqual(replay(...declaration,{fulou:{l:2,m:'p40-6'}}),
    [...pending,{type:'reach_accepted',actor:1},{type:'chi',actor:2,target:1,pai:'5pr',consumed:['4p','6p']}]);
  assert.deepEqual(replay(...declaration,{hule:{l:3,baojia:1,fenpei:[0,-8000,0,8000]}}),
    [...pending,{type:'hora',actor:3,target:1,deltas:[0,-8000,0,8000],ura_markers:[]},{type:'end_kyoku'}]);
});

test('chi, pon and all three kan types preserve called/added tile, direction and red fives', () => {
  assert.deepEqual(replay(
    {fulou:{l:0,m:'m3-40'}}, {fulou:{l:2,m:'p505+'}}, {gang:{l:2,m:'p505+5'}},
    {fulou:{l:1,m:'s5550='}}, {gang:{l:0,m:'z3333'}}, {gang:{l:0,m:'m555-0'}}
  ), [
    {type:'chi',actor:0,target:3,pai:'3m',consumed:['4m','5mr']},
    {type:'pon',actor:2,target:3,pai:'5p',consumed:['5pr','5p']},
    {type:'kakan',actor:2,pai:'5p',consumed:['5pr','5p','5p']},
    {type:'daiminkan',actor:1,target:3,pai:'5sr',consumed:['5s','5s','5s']},
    {type:'ankan',actor:0,consumed:['W','W','W','W']},
    {type:'kakan',actor:0,pai:'5mr',consumed:['5m','5m','5m']}
  ]);
});

test('dora is announced before the action being evaluated for immediate and delayed flips', () => {
  assert.deepEqual(replay({gang:{l:0,m:'m5550'}},{gangzimo:{l:0,p:'z3'}},{kaigang:{baopai:'s0'}}), [
    {type:'ankan',actor:0,consumed:['5mr','5m','5m','5m']},
    {type:'dora',dora_marker:'5sr'},
    {type:'tsumo',actor:0,pai:'W'}
  ]);
  assert.deepEqual(replay({fulou:{l:3,m:'z5555+'}},{gangzimo:{l:3,get p(){return secret()}}},
    {dapai:{l:3,p:'z6'}},{kaigang:{baopai:'m2'}}), [
    {type:'daiminkan',actor:3,target:0,pai:'P',consumed:['P','P','P']},
    {type:'tsumo',actor:3,pai:'?'},
    {type:'dora',dora_marker:'2m'},
    {type:'dahai',actor:3,pai:'F',tsumogiri:false}
  ]);
});

// MJAI_HANDS=64 node --test tests/mjai.test.js for the full stress run.
// Compare both decision stages with the rule authority at all four seats.
// One network token can represent several legal physical tiles or melds.
test('engine decisions agree with Mortal v4 WASM across complete seeded hands', async t => {
  const encode = await loadEncoder(readFileSync(new URL('../encoder/riichi.wasm',import.meta.url)));
  const hands = Number(process.env.MJAI_HANDS || 2);
  let seed = 23423, decisions = 0, reaches = 0;
  const random = Math.random;
  const play = ['tsumo','ron','riichi','kan','pon','chi','pass','discard'];
  function verify(seat, events, choices) {
    const {mask} = encode(seat, events);
    assert.deepEqual([...mask.keys()].filter(k => mask[k]), [...new Set(choices)].sort((a,b) => a-b),
      JSON.stringify({seat,last:events.at(-1)}));
  }
  Math.random = () => ((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/2**32);
  try {
    for (let i=0; i<hands; i++) {
      const engine = new Engine({mode:'single',difficulty:'normal',dealer:i%4});
      const g = engine.game;
      let s = engine.state();
      for (let n=0; s.phase !== 'end'; n++) {
        assert(n < 200);
        for (const id of ids) {
          const moves = options(g,g.model.player_id.indexOf(id));
          if (!moves.length) continue;
          const {seat,events} = mjaiEvents(g,id);
          verify(seat,events,moves.map(actionIndex));
          decisions++;
          const reach = moves.filter(a => a.type === 'riichi');
          if (reach.length) {
            verify(seat,[...events,{type:'reach',actor:seat}],reach.map(a => tileIndex(a.tile)));
            reaches++;
          }
        }
        const move = play.map(type => s.actions.find(a => a.type === type)).find(Boolean);
        s = move ? engine.act(move) : engine.step();
      }
    }
  } finally {
    Math.random = random;
  }
  assert(decisions > 0);
  t.diagnostic(`${hands} hands · ${decisions} decisions · ${reaches} post-reach masks`);
});
