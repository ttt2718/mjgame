// majiang-core uses suit first and 0 for an aka five. Mortal's discard IDs
// have the same order as its MJAI tile enum, with aka fives at the end.
import M from '@kobalab/majiang-core'
const tiles = [...'mps'].flatMap(s => [...'123456789'].map(n => s+n))
  .concat([...'1234567'].map(n => 'z'+n), ['m0','p0','s0']);
const pais = tiles.map(([s,n]) =>
  s === 'z' ? 'ESWNPFC'[n-1] : n === '0' ? '5'+s+'r' : n+s);
const indexes = new Map(tiles.map((t,i) => [t,i]));
const seats = [0,1,2,3];

export function tileIndex(tile) {
  const i = indexes.get(tile.slice(0,2));
  if (i == null) throw new Error('无效牌 '+tile);
  return i;
}

export function tileAt(index) {
  if (!Number.isInteger(index) || !tiles[index]) throw new Error('无效牌序号 '+index);
  return tiles[index];
}

export const toMjai = tile => pais[tileIndex(tile)];
export const fromMjai = pai => tileAt(pais.indexOf(pai));

// Reach is a decision of its own. To score the following discard, append a
// reach event to a fresh perspective and evaluate the resulting state again.
export function actionIndex(action) {
  switch (action.type) {
    case 'discard': return tileIndex(action.tile);
    case 'riichi': return 37;
    case 'chi': return 38 + action.meld.indexOf('-') - 2;
    case 'pon': return 41;
    case 'kan': return 42;
    case 'ron': case 'tsumo': return 43;
    case 'abort': return 44;
    case 'pass': return 45;
    default: throw new Error('未知动作 '+action.type);
  }
}

function handTiles(str) {
  const result = str.match(/[mpsz]\d+/g)
    .flatMap(g => [...g.slice(1)].map(n => toMjai(g[0]+n)));
  if (result.length !== 13) throw new Error('起手牌张数无效');
  return result;
}

function meldEvent(actor, m) {
  const consumed = m.match(/\d/g).map(n => toMjai(m[0]+n));
  // For triplets/quads put red first like Mortal. A chi must keep rank order.
  const redFirst = () => consumed.sort((a,b) => b.length - a.length);
  const mark = m.search(/[+=-]/);
  if (mark < 0) return {type:'ankan', actor, consumed:redFirst()};
  if (mark === 4 && m.length === 6) {
    const pai = consumed.pop(); // kakan's last digit, not the old called tile
    return {type:'kakan', actor, pai, consumed:redFirst()};
  }
  const [pai] = consumed.splice(mark-2,1);
  const target = (actor + '_+=-'.indexOf(m[mark])) % 4;
  const type = consumed.length === 3 ? 'daiminkan'
    : /^(\d)\1\1/.test(m.slice(1).replaceAll('0','5')) ? 'pon' : 'chi';
  return {type, actor, target, pai, consumed:type === 'chi' ? consumed : redFirst()};
}

// Rebuild one seat's view from this hand only, also after restoring a save.
// Only read that seat's initial hand and draws. Never inspect the wall,
// pending replies, final concealed hands or other seats' private draws.
export function mjaiEvents(game, id, withEpsilonFacts = false) {
  if (!seats.includes(id)) throw new Error('座位无效');
  const log = game._paipu.log.at(-1), q = log[0].qipai;
  const seat = (id + 4 - game.model.qijia) % 4;
  // Core messages use the current wind index. MJAI player 0 must stay the
  // original dealer even as the dealer rotates (including score tie breaks).
  const actorOf = l => (l + q.jushu) % 4;
  const windOf = a => (a + 4 - q.jushu) % 4;
  const canonical = xs => seats.map(a => xs[windOf(a)]);
  const events = [{
    type:'start_kyoku', bakaze:'ESWN'[q.zhuangfeng], kyoku:q.jushu+1,
    honba:q.changbang, kyotaku:q.lizhibang, oya:q.jushu, scores:canonical(q.defen),
    dora_marker:toMjai(q.baopai),
    tehais:seats.map(a => a === seat ? handTiles(q.shoupai[windOf(a)]) : Array(13).fill('?'))
  }];
  let pendingReach = null, lastRinshan = false;
  for (let i=1; i<log.length; i++) {
    const e = log[i];
    // The core logs kaigang *after* the action that triggers it, but sends
    // the dora notification first. Preserve the decision as the final event.
    if (e.kaigang) continue;
    // Declaration sticks are paid only once the ron window has passed.
    if (pendingReach !== null && !e.hule && e.pingju?.name !== '三家和') {
      events.push({type:'reach_accepted', actor:pendingReach});
    }
    pendingReach = null;
    const dora = log[i+1]?.kaigang;
    if (dora) events.push({type:'dora', dora_marker:toMjai(dora.baopai)});
    const draw = e.zimo || e.gangzimo;
    const meld = e.fulou || e.gang;
    if (draw) {
      const actor = actorOf(draw.l);
      lastRinshan = !!e.gangzimo;
      events.push({type:'tsumo', actor, pai:actor === seat ? toMjai(draw.p) : '?'});
    } else if (e.dapai) {
      const {l,p} = e.dapai, actor = actorOf(l);
      if (p.endsWith('*')) {
        events.push({type:'reach', actor});
        pendingReach = actor;
      }
      events.push({type:'dahai', actor, pai:toMjai(p), tsumogiri:p.includes('_')});
    } else if (meld) {
      events.push(meldEvent(actorOf(meld.l),meld.m));
    } else if (e.hule) {
      const h = e.hule;
      events.push({type:'hora', actor:actorOf(h.l), target:actorOf(h.baojia ?? h.l),
        deltas:canonical(h.fenpei), ura_markers:(h.fubaopai || []).map(toMjai)});
    } else if (e.pingju) {
      events.push({type:'ryukyoku', deltas:canonical(e.pingju.fenpei)});
    }
  }
  if (log.at(-1).pingju || (log.at(-1).hule && !game._hule?.length)) {
    events.push({type:'end_kyoku'});
  }
  if (game._status === 'jieju') events.push({type:'end_game'});
  if(!withEpsilonFacts)return {seat,events};
  const wind=game.model.player_id.indexOf(id), hand=game.model.shoupai[wind];
  const draw=hand._zimo?.length===2?hand._zimo:null;
  const before=draw?hand.clone().dapai(draw):hand;
  const temporary=!game._neng_rong[wind] && M.Util.tingpai(before).some(p=>!game.model.he[wind].find(p));
  return {seat, events, wall:game.model.shan.paishu, temporary, rinshan:lastRinshan};
}
