// Mortal v4's 46 actions are not a flat list of physical tile combinations.
// Choose the action first; reach and a choice of self-kans require another
// observation. Never compare unnormalized Q values across different states.
import {actionIndex, tileIndex} from './mjai.js'

function prefer(action) {
  return Number(!!action.draw || !!action.meld?.includes('0'))
}
function ranked(actions, scores, index) {
  const choices=new Map()
  for (const action of actions) {
    const i=index(action), q=scores[i]
    if (!Number.isFinite(q)) continue
    const old=choices.get(i)
    if (!old || prefer(action)>prefer(old.action)) choices.set(i,{action,q,i})
  }
  return [...choices.values()].sort((a,b)=>b.q-a.q || a.i-b.i)
}

export function policy(encode, evaluate) {
  return function decide({seat, events}, actions, mode) {
    const state=encode(seat,events,4)
    const scores=evaluate(state)
    const guarded=mode==='south' && state.mask[43] && !state.agariGuard
    const candidates=ranked(actions,scores,actionIndex)
    if (!candidates.length) throw Error('Mortal 与牌桌没有共同的合法动作')
    const primary=candidates.find(c=>!guarded || c.i!==43) || candidates[0]
    let pick=primary.action
    const discards=candidates.filter(c=>c.i<37)
    if (primary.i===37) {
      const declared=encode(seat,[...events,{type:'reach',actor:seat}],4)
      const selection=ranked(actions.filter(a=>a.type==='riichi'),evaluate(declared),a=>tileIndex(a.tile))
      if (!selection.length) throw Error('找不到合法立直宣言牌')
      pick=selection[0].action
      // A single entry represents the two-stage reach policy. Subsequent
      // distinct tiles keep their original no-reach Q ordering.
      const same=discards.findIndex(c=>c.action.tile===pick.tile)
      if (same>=0) discards.splice(same,1)
      discards.unshift({action:pick,q:primary.q,i:37})
    } else if (primary.i===42) {
      const kans=actions.filter(a=>a.type==='kan')
      if (kans.length>1) {
        const selection=ranked(kans,evaluate(encode(seat,events,4,true)),
          a=>tileIndex(a.meld.slice(0,2).replace('0','5')))
        if (!selection.length) throw Error('找不到合法杠牌')
        pick=selection[0].action
      }
    }
    return {pick,discards,guarded:!!guarded,model:'mortal'}
  }
}
