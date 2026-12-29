import {lessons} from './lessons.js'
import {icon,tile,tileName,tileKey,series,meld,suits,winds} from './art.js'
import {act,av,names,title,choices,strip,ranking,analysisDetail,waitsBox,num,modes,progress,taketile} from './ui.js'
const number=i=>String(i+1).padStart(2,'0')
const decisionName=d=>d?.model==='epsilon'?'Epsilon-Prism v760':d?'Mortal S42':'牌效分析'
export function school(u){
 let l=lessons[u.lesson]
 if(!l){
   const groups=[...new Set(lessons.map(l=>l.group))]
   const n=Object.keys(u.done).length
   return `<div class="page"><div class="banner"><div><small>RIICHI ACADEMY</small><h1>进阶课</h1><p>从第一组面子，到最后一局的顺位判断。</p></div><div class="complete"><b>${n}</b> / ${lessons.length} 课<progress max="${lessons.length}" value="${n}"></progress></div></div>
   <div class="courses">${groups.map((g,k)=>`<section class="sheet"><h3><small>${number(k)}</small>${g}</h3>${lessons.map((l,j)=>l.group===g?act('lesson:'+j,`<span>${number(j)}</span>${l.title}${u.done[j]?icon('check',18):icon('right',15)}`,'course '+(u.done[j]?'done':'')):'').join('')}</section>`).join('')}</div></div>`
 }
 const q=l.quiz
 const illustration=(o,i)=>o.tiles?`${strip(o.tiles)}${o.tiles.length>=13&&![2,11,20].includes(u.lesson+1)?act('example:'+i,'在读牌器中练习 '+icon('right',14),'inlineLink'):''}`:''
 return `<article class="page narrow"><div class="between">${act('lesson:-1',icon('left',16)+' 课程目录','plain')}<small>第 ${u.lesson+1} / ${lessons.length} 课</small></div>
 <div class="banner"><div><small>${l.group}　/　${number(u.lesson)}</small><h1>${l.title}</h1><p>${l.intro}</p></div></div>
 <section class="sheet lesson">${l.blocks.map((b,i)=>`<div><h3>${b.title}</h3><p>${b.text}</p>${illustration(b,i)}</div>`).join('')}</section>
 <section class="sheet quiz" id="quiz"><h3>试一手</h3><p>${q.question}</p>${q.tiles?strip(q.tiles):''}
 ${q.options.map((o,i)=>act('answer:'+i,'ABC'[i]+'　'+o,'option '+(u.answer===i?(i===q.answer?'correct':'wrong'):''))).join('')}
 ${u.answer!==-1?`<p class="response">${u.answer===q.answer?'答对了。'+q.explain:'再想一步。可以回看上面的牌例后重试。'}</p>`:''}
 ${u.answer===q.answer||u.done[u.lesson]?act('lesson:'+(u.lesson+1===lessons.length?-1:u.lesson+1),(u.lesson+1===lessons.length?'返回目录':'下一课')+icon('right',16),'gold wide'):''}</section></article>`
}
export function manual(u) {
 const m=u.manual,a=u.ma,which=m.which
 const fields={hand:'手牌',dora:'宝牌指示',visible:'其他已见'}
 const order=t=>'mpsz'.indexOf(t[0])*10+(Number(t[1])||5)
 const keys=[...suits.slice(0,3).map(s=>[...s,s[0][0]+'0']),suits[3]]
 return `<section class="page">
 <div class="between"><h1>读牌器</h1>${act('live',icon('play',17)+' 读取当前对局','secondary')}</div>
 <div class="cols"><div class="sheet entry">
 <div class="between"><h3>手动录牌</h3>${act('sample','载入示例','inlineLink')}</div>
 <p class="sub">录入 13 张看进张，14 张比较切牌。手动按门清分析。东、南场录满 14 张，填一张宝牌指示且不填其他已见牌，可用所选模型模拟首巡。</p>
 ${choices('field',Object.fromEntries(Object.keys(fields).map(k=>[k,fields[k]+' '+m[k].length])),which)}
 <div class="inputbox">${m[which].map((t,i)=>({t,i})).sort((a,b)=>order(a.t)-order(b.t)).map(({t,i})=>act('remove:'+i,tile(t),'','移除'+tileName(t))).join('')||'<span>点下方牌面添加'+fields[which]+'</span>'}</div>
 <div class="between edit">${act('undo',icon('left',15)+'撤回','plain')}${a?act('analysisjump','查看分析'+icon('down',14),'inlineLink jump'):''}${act('clear','清空当前栏','plain')}</div>
 <div class="keypad">${keys.map(row=>'<div>'+row.map(t=>act('add:'+t,tile(t),'',tileName(t))).join('')+'</div>').join('')}</div>
 <div class="windset">场风 ${choices('round',['东','南','西','北'],m.round)}</div>
 <div class="windset">自风 ${choices('wind',['东','南','西','北'],m.wind)}</div>
 ${u.fromLesson?act('backlesson',icon('left',15)+' 回到例题','secondary wide'):''}
 </div>
 <div class="sheet manualAnalysis"><h3>${icon('ai')} 牌形分析</h3>
 ${which!=='hand'&&m.hand.length?strip(m.hand):''}
 ${m.dora.length?'<h4>宝牌</h4>'+strip(m.dora.map(taketile)):''}
 ${a?`<p class="sub">${a.decision?decisionName(a.decision)+' · 首巡模拟，四家均为 25,000 点，无牌河。':'牌效分析 · 仅依据录入牌面。'}</p><p>${a.advice}</p>${ranking(a,u.mi,'manualrank')}${analysisDetail(a,u.mi)}`:`<div class="emptyState">${icon('scan',46)}<h3>${m.hand.length} / 14 张</h3><p>${u.maError||(m.hand.length<13?'再录入 '+(13-m.hand.length)+' 张，开始计算进张。':'正在分析…')}</p></div>`}
 </div></div></section>`
}
function reviewList(u){
 const items=(u.archive||u.reviews).map((r,i)=>({r,i})).filter(({r})=>(!u.scope||r.handId===u.scope)&&(!u.onlyDiff||!r.same))
 return u.scope?items.reverse():items
}
const statsGrid=items=>`<div class="stats sheet">${items.map(([k,v])=>`<div><b>${v}</b><span>${k}</span></div>`).join('')}</div>`
function careerSummary(c){
 const count=c.places.reduce((a,b)=>a+b,0)
 const avg=c.places.reduce((a,b,i)=>a+b*(i+1),0)
 return `<h3>半庄成绩</h3>${statsGrid([['完成半庄',count],['平均顺位',count?(avg/count).toFixed(2):'—'],['一位率',count?Math.round(100*c.places[0]/count)+'%':'—'],['四位率',count?Math.round(100*c.places[3]/count)+'%':'—']])}
 <p class="sub">半庄顺位从本版开始统计，保留最近 20 场半庄明细。</p>
 ${c.matches.length?`<div class="sheet">${c.matches.map((m,i)=>act('match:'+i,`<span>${m.date} · 第 ${m.rank} 名</span><b>${num(m.scores[0])} 点 ›</b>`,'setting')).join('')}</div>`:''}`
}
function matchPage(u){
 const m=u.match,hs=m.hands
 return `<section class="page narrow"><div class="banner"><div><small>${m.date}</small><h1>半庄复盘 · 第 ${m.rank} 名</h1>
 <div class="buttons">${act('tab:play',u.settlement?'返回结算':'返回牌桌','gold')}${act('allhands','生涯复盘','secondary')}</div></div></div>
 ${statsGrid([['最终点数',num(m.scores[0])],['记录局数',hs.length],['和牌',hs.filter(h=>h.win).length],['放铳',hs.filter(h=>h.loss).length]])}
 ${m.partial?'<p class="sub">旧存档仅包含升级后记录的局。</p>':''}
 <div class="sheet">${m.scores.map((score,i)=>`<div class="between"><span>${names[i]}</span><b>${num(score)} 点</b></div>`).join('')}</div>
 <h3>逐局回顾</h3><div class="sheet">${hs.map((h,i)=>act('matchhand:'+i,`<span class="reviewhead">${h.label}<small>${h.results.join('、')}</small></span><span>${h.count} 手<small> · ${h.diff} 手不同</small></span><b class="${h.delta<0?'negative':'positive'}">${h.delta>0?'+':''}${num(h.delta)} ›</b>`,'reviewrow')).join('')||'暂无单局记录'}</div>
 <p class="sub">点数变化按每局结算统计，终局剩余供托另计。「不同」指与当时首选不一致。</p></section>`
}
export function historyPage(u) {
 if(u.match&&!u.scope)return matchPage(u)
 const s=u.stats,hand=(u.archive||u.reviews).find(r=>r.handId===u.scope)
 const items=reviewList(u)
 let last
 return `<section class="page narrow"><div class="banner"><div><small>REVIEW</small><h1>${u.scope?hand?.label||u.match?.hands.find(h=>h.id===u.scope)?.label||'本局复盘':'生涯复盘'}</h1>
 ${u.scope?`<div class="buttons">${u.match?act('backmatch','返回半庄','gold'):act('tab:play',u.settlement?'返回结算':'返回牌桌','gold')}${act('allhands','全部记录','secondary')}</div>`:'<p>按出牌当时可见的信息，逐手对比。</p>'}</div></div>
 ${u.scope?'':`<div class="stats sheet">${[['完成局数',s.rounds],['和牌',s.wins],['放铳',s.loss],['累计得点',(s.gain>0?'+':'')+num(s.gain)]].map(([n,v])=>`<div><b>${v}</b><span>${n}</span></div>`).join('')}</div>`}
 ${u.scope?'':careerSummary(u.career)}
 <div class="between"><h3>${u.scope?'本局出牌 · '+items.length+' 手':'最近出牌'}</h3>${act('togglemiss',u.onlyDiff?'查看全部':'只看与首选不同','secondary')}</div>
 <div class="sheet reviewlist">${items.map(({r,i})=>{
    const group=!u.scope&&last!==r.handId?act('group:'+i,`<b>${r.label}</b><span>单局复盘 ›</span>`,'setting'):''
    last=r.handId
    return group+act('review:'+i,`<span class="reviewhead">第 ${r.turn} 巡<small>${r.same?'与首选一致':'有其他选择'}</small></span>
    <span>你切 ${tile(r.pick.tile)} ${r.pick.type==='riichi'?'立直':''}</span><span>${r.decision?'AI':'牌效'}首选 ${tile(r.best.tile)} ${r.best.riichi?'立直':''}</span>${icon('right',15)}`,'reviewrow')
 }).join('')||`<div class="emptyState">${icon('replay',42)}<h3>${u.onlyDiff?'没有不同选择':u.scope?'本局暂无可复盘的出牌':'暂无记录'}</h3></div>`}</div>
 <p class="sub">最近出牌保留 80 手，半庄明细单独保存。AI 首选仅供参考。</p></section>`
}
function turnNav(u){
 const list=reviewList(u),at=list.findIndex(x=>x.i===u.review)
 if(at<0)return ''
 const link=(idx,label)=>list[idx]?act('review:'+list[idx].i,label,'secondary'):'<span></span>'
 return `<div class="between">${link(at-1,'上一手')}${act('close','回到列表','secondary')}${link(at+1,'下一手')}</div>`
}
// Observable trade-offs only. Never treat model scores as causal explanations.
export function reviewReasons(r,a,you,ai){
 if(!r.decision||!you||!ai)return ''
 const reach=r.pick.type==='riichi',declare=!!r.best.riichi
 const same=ai.tile===you.tile
 if(same&&reach===declare)return ''
 const pros=[],costs=[]
 const compare=(delta,more,less)=>{if(delta)(delta>0?pros:costs).push(delta>0?more:less)}
 if(same){
  if(declare){pros.push('立直可增加一番，并有机会获得里宝牌');costs.push('需支付 1000 点供托，之后通常不能换牌')}
  else{pros.push('暂不立直可保留改听和弃和的选择');costs.push('若没有其他役，默听不能荣和')}
 }else{
  const diff=ai.total-you.total
  if(ai.shanten!==you.shanten){
   (ai.shanten<you.shanten?pros:costs).push('从'+progress(you.shanten)+'变为'+progress(ai.shanten))
  }else{
   compare(diff,'多 '+diff+' 枚进张','少 '+(-diff)+' 枚进张')
   if(ai.shanten===0&&ai.furiten!==you.furiten)compare(you.furiten?1:-1,'避免振听','会振听，不能荣和')
  }
  const bonus=t=>Number(t[1]==='0')+(r.state.dora||[]).filter(d=>taketile(d)===tileKey(t)).length
  const gain=bonus(you.tile)-bonus(ai.tile)
  compare(gain,'手中多保留 '+gain+' 枚宝牌（含赤宝牌）','手中少保留 '+(-gain)+' 枚宝牌（含赤宝牌）')
  const risk=['现物','低','中','高']
  const level=t=>t==='现物'?t:t+'危'
  if(risk.includes(ai.danger)&&risk.includes(you.danger)){
   const change='当前切牌风险估计从'+level(you.danger)+'变为'+level(ai.danger)
   compare(risk.indexOf(you.danger)-risk.indexOf(ai.danger),change,change)
  }
  const safe=(a.rivals||[]).filter(p=>p.safe.includes(tileKey(you.tile))&&!p.safe.includes(tileKey(ai.tile)))
  if(!declare&&safe.length&&r.state.hand.filter(t=>tileKey(t)===tileKey(you.tile)).length===1)
   pros.push('留下的'+tileName(you.tile)+'对'+safe.map(p=>names[p.id]).join('、')+'是现物，后续可用于防守')
  if(!pros.length&&ai.shanten===you.shanten){
   const extra=ai.waits.filter(w=>!you.waits.some(v=>v.tile===w.tile))
   if(extra.length)pros.push('保留了摸到'+extra.slice(0,3).map(w=>tileName(w.tile)).join('、')+'的进张机会')
  }
 }
 const benefit=pros.slice(0,2).join('，')||'仅凭可见信息，无法判断模型偏好这手的原因'
 const cost=costs.length?'。需要权衡的是，'+costs.slice(0,2).join('，'):''
 return `<div class="reason"><strong>可能原因 · 牌面推测</strong><p>${pros.length?'按 AI 的打法，':''}${benefit}${cost}。</p></div>`
}
export function review(u){
 const r=(u.archive||u.reviews)[u.review],a=u.ra
 if(!r)return ''
 const rows=a?.rows||[]
 const picked=rows.find(row=>row.tile===r.pick.tile)
 const best=rows.find(row=>row.tile===r.best.tile)
 const peers=rows.filter(row=>row.shanten===picked?.shanten)
 const widest=picked&&peers.length>1&&picked.total>0&&peers.every(row=>row.total<=picked.total)
 const tied=peers.some(row=>row!==picked&&row.total===picked?.total)
 const note=widest?'同向听中进张'+(tied?'并列':'')+'最多':picked?.reason
 const line=(label,t,reach,row,detail)=>`<div class="reason"><strong>${label} · ${reach?'立直切':''}${tileName(t)}${row?' ｜ '+progress(row.shanten)+' · '+row.total+' 枚进张':''}</strong>${detail?`<p>${detail}</p>`:''}</div>`
 return `${u.scope?turnNav(u):''}<h3>${r.label} · 第 ${r.turn} 巡</h3>${strip(r.state.hand)}
 ${r.state.players[0].melds.map(meld).join('')}
 ${line('你的选择',r.pick.tile,r.pick.type==='riichi',picked,note)}
 ${line(r.decision?'AI 首选':'牌效首选',r.best.tile,r.best.riichi,best,r.decision?decisionName(r.decision)+' 综合评分最高。':'按当时的牌效分析排序。')}
 ${reviewReasons(r,a,picked,best)}
 ${a?`${ranking(a,u.ri,'reviewrank')}${analysisDetail(a,u.ri)}`:'<p>正在复算…</p>'}
 <h3>当时的牌河</h3>${rivers(r.state)}`
}
export function rivers(g,ids=[0,1,2,3]){
 return ids.map(i=>{
 const p=g.players[i]
 return `<div class="log"><div class="between"><b>${winds[p.wind]} · ${names[i]}　${p.riichi?'立直':''}</b><span>${num(p.score)}</span></div>
 <div class="logriver">${p.river.map(t=>tile(t,(t.includes('*')?'declaration ':'')+(/[+=-]$/.test(t)?'claimed':'')+(t.includes('_')?' tsumogiri':''))).join('')||'<small>还没有打牌</small>'}</div>
 ${p.melds.length?'<div class="showmelds">'+p.melds.map(meld).join('')+'</div>':''}</div>`
 }).join('')+'<p class="sub">红线表示立直宣言，蓝点表示摸切。半透明牌已被鸣走。</p>'
}
export function outcome(g) {
 const r=g.result,e=g.end
 const scores=r?.scores||e.scores
 return `<div class="outcome"><div class="resultTitle"><small>${modes[g.mode]} · ${title(g)}</small><h2>${r?(r.winner!=null?names[r.winner]+' ':'')+r.name:'终局 · 第 '+e.rank[0]+' 名'}</h2>
 ${r&&r.type!=='draw'?`<h3>${r.yakuman?r.yakuman+' 倍役满':r.fan+' 番 '+(r.fu?r.fu+' 符':'')}　${num(r.points)} 点</h3>${strip(r.hand)}<div class="showmelds">${r.melds.map(meld).join('')}</div>
 <div class="yakus">${r.yaku.map(y=>`<span>${y.name} ${typeof y.fan==='number'?y.fan+'番':'役满'}</span>`).join('')}</div>
 <div class="indicators">指示牌 ${series(g.dora)}${r.ura.length?'　里指示牌 '+series(r.ura):''}</div>`:''}</div>
 ${[0,1,2,3].sort((i,j)=>e?e.rank[i]-e.rank[j]:scores[j]-scores[i]).map(i=>{
 const net=r?r.delta[i]:e.points[i]
 return `<div class="scorerow">${av(i)}<strong>${names[i]}</strong><small>${e?'第 '+e.rank[i]+' 名':r.from===i?'放铳':r.winner===i?r.name:r.tenpai.includes(i)?'听牌':''}</small><b>${num(scores[i])}</b><span class="${net>0?'positive':net<0?'negative':''}">${net>0?'+':''}${num(net)}${e?'pt':''}</span></div>`
 }).join('')}
 <div class="buttons">${e&&g.mode==='south'?act('matchend','半庄复盘','secondary'):act('handreview','复盘本局','secondary')}${act(r?'next':'new',r?r.more?'下一家和牌':'继续':'再来一场','gold')}</div></div>`
}
