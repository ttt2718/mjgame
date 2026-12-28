import {fromMjai} from './mjai.js'

const index=t=>t[0]==='z'?26+Number(t[1]):'mps'.indexOf(t[0])*9+(Number(t[1])||5)-1
const red=t=>t[1]==='0'?1:0
const physical=p=>index(fromMjai(p))
const blank=()=>[-1,-1,-1,-1,-1]

function legalAction(a,i) {
  const selection=a.draw?(a.tile?.[1]==='0'?4:3):(a.tile?.[1]==='0'?2:1)
  switch(a.type) {
  case 'discard':return [0,index(a.tile),selection,-1,i]
  case 'riichi':return [6,index(a.tile),selection,-1,i]
  case 'tsumo':return [7,-1,0,-1,i]
  case 'ron':return [8,-1,0,-1,i]
  case 'pass':return [9,-1,0,-1,i]
  case 'abort':return [10,-1,0,-1,i]
  case 'pon':return [2,index(a.meld.slice(0,2)),a.meld.includes('0')?2:1,-1,i]
  case 'chi':{
    const m=a.meld,mark=m.search(/[+=-]/),digits=[...m.matchAll(/\d/g)].map(x=>m[0]+x[0])
    return [1,index(digits[mark-2]),digits.some((d,n)=>n!==mark-2&&red(d))?2:1,Math.min(...digits.map(index)),i]
  }
  case 'kan':{
    const m=a.meld,tile=index(m.slice(0,2))
    if(/^\w\d{4}$/.test(m))return [4,tile,0,-1,i]
    if(m.length===6)return [5,tile,0,-1,i]
    return [3,tile,0,-1,i]
  }
  default:throw Error('Epsilon 未知动作 '+a.type)
  }
}

export function epsilonState(view,actions) {
  const {seat,events}=view,start=events[0]
  if(start?.type!=='start_kyoku')throw Error('Epsilon 局面缺少开局')
  if(!actions.length||actions.length>32)throw Error('Epsilon 合法动作数量超出范围')
  const rel=a=>(a-seat+4)%4
  const hand=start.tehais[seat].map(physical),counts=Array(34).fill(0)
  for(const t of hand)counts[t]++
  const heldRed=[false,false,false]
  for(const p of start.tehais[seat])if(p.endsWith('r'))heldRed[Math.floor(physical(p)/9)]=true
  const scores=start.scores.slice(),riichi=[0,0,0,0],ippatsu=[false,false,false,false]
  const melds=Array.from({length:4},()=>[]),log=[]
  let lastDiscard=-1,draws=0,chankanWindow=false
  const remove=p=>{const t=physical(p);counts[t]--;if(p.endsWith('r'))heldRed[Math.floor(t/9)]=false}
  const add=(kind,e)=>{
    const actor=e.actor,tile=physical(e.pai??e.consumed[0]),target=e.target
    if(actor===seat) {
      if(kind===5)remove(e.pai)
      else for(const p of e.consumed)remove(p)
    }
    const prior=kind===5?melds[actor].find(m=>m[1]===tile):null
    const called=kind===5?prior[2]:kind===4?-1:tile
    const source=kind===4?-1:kind===5?prior[3]:(target-actor+4)%4
    let aka=kind===5?prior[4]:0
    if(kind===5&&e.pai.endsWith('r'))aka=3
    else if(kind!==5) {
      if(e.pai?.endsWith('r'))aka=1
      else if(e.consumed.some(p=>p.endsWith('r')))aka=2
    }
    const m=[kind-1,tile,called,source,aka]
    if(kind===5)melds[actor][melds[actor].indexOf(prior)]=m
    else melds[actor].push(m)
    if(lastDiscard>=0&&kind<=3)log[lastDiscard][6]=rel(actor)
    const publicSource=kind===4?-1:kind===5?rel(prior[3]+actor):rel(target)
    log.push([kind,rel(actor),tile,0,0,0,-1,called,publicSource,aka])
    if(kind===5)chankanWindow=true
    else ippatsu.fill(false)
  }
  const dora=e=>log.push([6,-1,physical(e.dora_marker),e.dora_marker.endsWith('r')?1:0,0,0,-1,-1,-1,-1])
  for(let i=1;i<events.length;i++) {
    const e=events[i]
    if(e.type==='dora'&&['ankan','kakan','daiminkan'].includes(events[i+1]?.type)) {
      add({ankan:4,kakan:5,daiminkan:3}[events[i+1].type],events[++i]);dora(e);continue
    }
    switch(e.type) {
    case 'tsumo':
      if(chankanWindow){ippatsu.fill(false);chankanWindow=false}
      draws++
      if(e.actor===seat){counts[physical(e.pai)]++;if(e.pai.endsWith('r'))heldRed[Math.floor(physical(e.pai)/9)]=true}
      break
    case 'dahai':{
      if(e.actor===seat)remove(e.pai)
      const declaration=e.riichi||events[i-1]?.type==='reach'&&events[i-1].actor===e.actor
      if(ippatsu[e.actor])ippatsu[e.actor]=false
      log.push([0,rel(e.actor),physical(e.pai),red(fromMjai(e.pai)),+e.tsumogiri,+declaration,-1,-1,-1,-1])
      lastDiscard=log.length-1
      if(declaration) {
        const before=log.slice(0,-1).filter(x=>x[0]!==6)
        const first=before.every(x=>x[0]===0)&&new Set(before.map(x=>x[1])).size===before.length&&before.length<4
        riichi[e.actor]=first?2:1;ippatsu[e.actor]=true
      }
      break
    }
    case 'reach_accepted':scores[e.actor]-=1000;break
    case 'chi':case 'pon':case 'daiminkan':add({chi:1,pon:2,daiminkan:3}[e.type],e);break
    case 'ankan':case 'kakan':add({ankan:4,kakan:5}[e.type],e);break
    case 'dora':dora(e);break
    }
  }
  const last=events.at(-1),post=['chi','pon'].includes(last?.type),chankan=last?.type==='kakan'
  const turn=last?.type==='tsumo'&&last.actor===seat
  const round=Array(15).fill(0)
  round[0]=post?3:turn?0:chankan?2:1
  round[1]=seat;round[2]=rel(start.oya);round[3]='ESWN'.indexOf(start.bakaze)*4+start.kyoku-1
  round[4]=start.honba;round[5]=start.kyotaku;round[6]=view.wall??70-draws;round[7]=view.temporary?1:0
  round[13]=-1
  if(turn){round[8]=1;round[9]=0;round[10]=physical(last.pai);round[11]=red(fromMjai(last.pai));round[12]=last.rinshan||view.rinshan?1:0}
  else if(post){round[8]=0;round[9]=-1;round[10]=-1}
  else {
    const e=chankan?last:[...events].reverse().find(e=>e.type==='dahai')
    if(!e)throw Error('Epsilon 响应缺少目标牌')
    round[8]=chankan?3:2;round[9]=rel(e.actor);round[10]=physical(chankan?e.pai:e.pai);round[11]=red(fromMjai(chankan?e.pai:e.pai))
    if(chankan)round[13]=1
  }
  const paddedMelds=Array.from({length:4},()=>Array.from({length:4},blank))
  if(log.length>128)throw Error('Epsilon 公开事件超过 128 个')
  for(let a=0;a<4;a++)melds[a].slice(0,4).forEach((m,i)=>paddedMelds[rel(a)][i]=m)
  const legal=Array.from({length:32},()=>[-1,-1,-1,-1,-1])
  actions.forEach((a,i)=>legal[i]=legalAction(a,i))
  return {round,scores:[0,1,2,3].map(i=>scores[(seat+i)%4]),hand:counts,hand_red:heldRed,
    riichi:[0,1,2,3].map(i=>riichi[(seat+i)%4]),ippatsu:[0,1,2,3].map(i=>ippatsu[(seat+i)%4]),
    initial_indicator:[physical(start.dora_marker),+start.dora_marker.endsWith('r')],
    events:[...log,...Array.from({length:128-log.length},()=>Array(10).fill(-1))],event_head:0,event_count:log.length,
    melds:paddedMelds,legal,legal_count:actions.length}
}

export function epsilonPolicy(evaluate) {
  return function decide(view,actions) {
    const result=evaluate(epsilonState(view,actions))
    const candidates=actions.map((action,i)=>({action,q:result.scores[i],i}))
      .sort((a,b)=>b.q-a.q||Number(b.i===result.chosen)-Number(a.i===result.chosen)||a.i-b.i)
    const pick=candidates[0]?.action
    if(!pick)throw Error('Epsilon 与牌桌没有共同的合法动作')
    const byTile=new Map()
    for(const c of candidates)if(['discard','riichi'].includes(c.action.type)&&!byTile.has(c.action.tile))byTile.set(c.action.tile,c)
    const discards=[...byTile.values()]
    if(['discard','riichi'].includes(pick.type)&&pick!==discards[0]?.action)throw Error('Epsilon 切牌排序异常')
    return {pick,discards,model:'epsilon'}
  }
}
