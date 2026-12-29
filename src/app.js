import {callBuffer,readyCue} from './riichi.js'
import {icon,tile,tileName,tileKey,series,suits,tileDefs,logo,winds} from './art.js'
import {act,names,title,choices,strip,ranking,analysisDetail,readBoard,num,modes,progress,taketile,board,actionFor,waitsBox,labels} from './ui.js'
import {school,manual,historyPage,review,rivers,outcome} from './pages.js'
import {lessons} from './lessons.js'

const $=s=>document.querySelector(s)
const get=(k,v)=>{try{return JSON.parse(localStorage.getItem('queyan.'+k))??v}catch{return v}}
const put=(k,v)=>{try{localStorage.setItem('queyan.'+k,JSON.stringify(v))}catch{toast('存储空间不足，进度可能无法保存')}}
let toastTimer
function toast(t){clearTimeout(toastTimer);$('#toast').textContent=t;$('#toast').classList.add('visible');toastTimer=setTimeout(()=>$('#toast').classList.remove('visible'),2600)}
$('#symbols').innerHTML=tileDefs
const prefs={sound:true,liveHints:false,speed:'standard',dora:true,recommendModel:'epsilon',...get('prefs',{})}
const u={tab:'play',dialog:'',lesson:-1,answer:-1,done:get('done',{}),fromLesson:false,
 manual:get('manual',{hand:[],dora:[],visible:[],which:'hand',wind:1,round:0}),mi:0,ma:null,
 stats:get('stats',{rounds:0,wins:0,loss:0,gain:0}),reviews:get('reviews',[]),onlyDiff:false,ri:0,ra:null,
 config:{mode:'south',difficulty:'epsilon',dealer:0},rival:1,side:'coach'}
// Only compact scores go in the save. Review snapshots never contain the wall.
u.career=get('career',{matches:[],places:[0,0,0,0]})
let match,archiveDB
function archive(id,rows){
 if(!archiveDB)archiveDB=new Promise((resolve,reject)=>{
   const req=indexedDB.open('queyan-hand-reviews',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('hands')
   req.onsuccess=()=>resolve(req.result)
   req.onerror=()=>reject(req.error)
 })
 return archiveDB.then(db=>new Promise((resolve,reject)=>{
   const tx=db.transaction('hands',rows===undefined?'readonly':'readwrite')
   const s=tx.objectStore('hands')
   const request=rows===undefined?s.get(id):rows===null?s.delete(id):s.put(rows,id)
   tx.oncomplete=()=>resolve(request.result)
   tx.onabort=()=>reject(tx.error)
 }))
}
function forgetMatch(m){
 for(const h of m?.hands||[])archive(h.id,null).catch(()=>{})
}
function trackMatch(type,payload,save){
 if(type==='new'&&match&&!match.rank)forgetMatch(match)
 if(type==='restore'||type==='new'||!match)
  match=type==='restore'&&payload.matchReview||{id:crypto.randomUUID(),hands:[],partial:type==='restore'}
 if(g.mode!=='south')return
 const r=g.result
 if(r){
   let h=match.hands.find(x=>x.id===handId)
   if(!h){
    h={id:handId,label:title(g)+' · '+save.start.honba+' 本场',results:[]}
    match.hands.push(h)
   }
   const text=(r.winner==null?'':names[r.winner]+' ')+r.name
   if(!h.results.includes(text))h.results.push(text)
   h.win=!!(h.win||r.winner===0)
   h.loss=!!(h.loss||r.from===0)
   h.score=r.scores[0];h.delta=h.score-save.start.scores[0]
   const rows=u.reviews.filter(x=>x.handId===handId)
   h.count=rows.length;h.diff=rows.filter(x=>!x.same).length
   archive(h.id,rows).catch(()=>toast('单局存档失败，仍可查看最近出牌'))
 }
 if(g.end&&!match.rank){
   match.rank=g.end.rank[0];match.scores=g.end.scores;match.date=new Date().toLocaleDateString('zh-CN')
   const c=u.career
   if(!c.matches.some(m=>m.id===match.id)){
    c.places[match.rank-1]++
    c.matches.unshift(match)
    if(c.matches.length>20)forgetMatch(c.matches.pop())
    put('career',c)
   }
 }
 save.matchReview=match
}
function showMatch(m,settlement){
 u.match=m;u.archive=null;u.scope=null;u.onlyDiff=false;u.settlement=settlement
 setTab('replay')
}
async function showRound(h){
 if(!h)return
 const rows=await archive(h.id).catch(()=>null)
 if(u.tab!=='replay'||!u.match?.hands.includes(h))return
 u.archive=rows||u.reviews.filter(x=>x.handId===h.id)
 u.scope=h.id;u.onlyDiff=false
 if(u.archive.length<h.count)toast('本机仅保留了部分出牌')
 $('#main').scrollTop=0;paint()
}
// A hand survives reload, multiple winners and final standings.
let handId,handStart
function trackHand(type,payload,save){
 const start=save.start
 const stamp=[start.round,start.hand,start.honba].join('/')
 if(type==='restore')handId=payload.reviewId||legacyHand(start,g)
 if(!handId||type==='new'||(type!=='restore'&&stamp!==handStart))handId=crypto.randomUUID()
 handStart=stamp
 save.reviewId=handId
}
let g=null,a=null,busy=false,riichi=false,selected=-1,timer,offline=false,rankIndex=0,scene=0
let shell=false, models=null, durable=false, cacheReady=false
const installProgress={epsilon:0,mortal:0},installTotal=13820790+43374780
const modelLabel=name=>({epsilon:'Epsilon-Prism',mortal:'Mortal S42'}[name]||'牌效分析')
function connection(){
 offline=shell&&cacheReady&&models?.epsilon.cached&&models?.mortal.cached&&durable
 header()
 if(u.dialog==='offline')paintDialog()
}
function loading(value=0){
 if(!g && u.tab==='play'){
  if(!$('#installbar'))$('#main').innerHTML=`<div class="loading install">
    ${logo}<h2>正在准备 Epsilon-Prism</h2>
    <progress id="installbar" value="0" max="100"></progress>
    <strong id="installpct"></strong>
    <p>两套模型共约 58 MB，缓存后均可离线使用。<br>按需启动模型，中途关闭可继续下载。</p>
    ${act('skip','先用规则对手练习','secondary')}</div>`
  $('#installbar').value=value
  $('#installpct').textContent=value===100?'正在启动模型…':value+'%'
 }
}
let audio,master,localCall,announcement,callUntil=0
function announce(){
 const fallback=()=>{
  if(!prefs.sound||!audio||performance.now()>callUntil)return
  const src=audio.createBufferSource()
  src.buffer=localCall??=callBuffer(audio)
  src.connect(master);src.start()
 }
 const synth=window.speechSynthesis
 const voice=synth?.getVoices().find(v=>v.localService&&/^ja[-_]/i.test(v.lang))
 if(!voice){fallback();return}
 const line=new SpeechSynthesisUtterance('リーチ！')
 line.voice=voice;line.lang='ja-JP';line.volume=1;line.pitch=1.15;line.rate=.99
 let started=false
 line.onstart=()=>{started=true}
 line.onerror=()=>{if(announcement===line&&!started){announcement=null;fallback()}}
 announcement=line
 synth.speak(line)
 setTimeout(()=>{
  if(!started&&announcement===line){
   announcement=null;synth.cancel();fallback()
  }
 },220)
}
function muteTable(){
 announcement=null
 window.speechSynthesis?.cancel()
 if(master)master.gain.value=0
}
function notice(before,after,type){
 if(type==='restore'||after.result||after.end)return
 const d=after.last
 if(d?.type==='discard'&&d.riichi&&after.discards.length>(before?.discards?.length||0)){
  callUntil=performance.now()+1050
  sound('reach')
  const board=$('.board')
  if(board&&u.tab==='play'){
   const banner=document.createElement('div')
   banner.className='reachBanner';banner.setAttribute('role','status')
   banner.innerHTML=`<small>${winds[after.players[d.player].wind]}家 · ${names[d.player]}</small><b>立直</b>`
   board.appendChild(banner)
   setTimeout(()=>banner.remove(),1080)
  }
 }else if(after.phase==='discard'&&after.actions.some(a=>a.type==='riichi'))sound('ready')
}
function sound(kind){
 if(!prefs.sound)return
 try{
   audio??=new (window.AudioContext||window.webkitAudioContext)()
   if(!master){master=audio.createGain();master.connect(audio.destination)}
   if(audio.state!=='running')audio.resume().catch(()=>{})
   if(kind==='ready')return readyCue(audio,master)
   if(kind==='reach')return announce()
   if(!kind)return
   const d=kind==='place'?.09:.045
   const b=audio.createBuffer(1,Math.floor(audio.sampleRate*d),audio.sampleRate),arr=b.getChannelData(0)
   for(let i=0;i<arr.length;i++){
     const t=i/audio.sampleRate
     arr[i]=(.45*(Math.random()-.5)+.55*Math.sin(t*(kind==='place'?6200:9600))+.28*Math.sin(t*14860))*Math.exp(-t*95)*.34
   }
   const src=audio.createBufferSource();src.buffer=b;src.connect(master);src.start()
 }catch{}
}
const worker=new Worker('./worker.js')
let seq=0
const callbacks=new Map()
worker.onmessage=({data})=>{
 if(data.modelProgress){
   installProgress[data.modelProgress.name]=data.modelProgress.loaded
   loading(Math.floor(100*(installProgress.epsilon+installProgress.mortal)/installTotal));return
 }
 if(data.cacheReady){cacheReady=true;durable=data.durable}
 if(data.models){
   const previous=models;models=data.models;durable=data.durable
   for(const name of ['epsilon','mortal'])if(models[name].error&&models[name].error!==previous?.[name]?.error)
     toast(modelLabel(name)+' 未启动，已明确降级')
   connection();if(u.dialog==='settings'||u.dialog==='offline')paintDialog(true)
   return
 }
 if(data.fallback)toast('本次对手动作改用强档计算')
 const cb=callbacks.get(data.id);callbacks.delete(data.id);cb?.(data)
}
worker.onerror=()=>{busy=false;toast('计算模块加载失败，联网刷新后重试')}
function ask(type,payload,cb){const id=++seq;callbacks.set(id,cb);worker.postMessage({id,type,payload,recommend:prefs.recommendModel})}
function schedule(){
 clearTimeout(timer)
 if(!g||g.phase!=='auto'||busy||u.dialog||u.tab!=='play'||document.hidden)return
 const delay={slow:1250,standard:620,fast:115}[prefs.speed]
 timer=setTimeout(()=>move('step'),Math.max(callUntil-performance.now(),g.last?.type==='draw'?delay*.26:delay))
}
function move(type,payload){
 if(busy)return
 busy=true;clearTimeout(timer)
 if(type==='act'){selected=-1;riichi=false;document.body.classList.add('moving')}
 ask(type,payload,data=>{
   busy=false
   document.body.classList.remove('moving')
   if(data.error){
    if(type==='restore'){toast('未能读取旧对局，已另开新局');move('new',u.config);return}
    toast(data.error);paint();return
   }
   const previous=g
   g=data.state
   const count=++scene
   trackHand(type,payload,data.save)
   trackMatch(type,payload,data.save)
   put('table',data.save)
   a=null;rankIndex=0;selected=-1;riichi=false
   if(type!=='restore'&&g.last?.type==='discard')sound('place')
   if(g.result&&type!=='restore'){
     const s=u.stats,r=g.result
     if(!r.more)s.rounds++
     if(r.winner===0)s.wins++
     if(r.from===0&&!r.more)s.loss++
     // Include the riichi deposit, and in double ron book the net change once.
     if(!r.more)s.gain+=r.scores[0]-data.save.start.scores[0]
     put('stats',s)
   }else if(g.end&&previous?.result&&type==='step'){
     u.stats.gain+=g.end.scores[0]-previous.result.scores[0]
     put('stats',u.stats)
   }
   if(!g.result&&!g.end)ask('analyze',null,d=>{
     if(scene!==count)return
     if(d.error){toast(d.error);return}
     a=d.analysis
     if(selected!==-1)rankIndex=a.rows.findIndex(r=>r.tile===g.hand[selected])
     if(u.tab==='play')paintCoach()
     if(['coach','live'].includes(u.dialog))paintDialog(true)
   })
   if(u.tab==='play')paint()
   notice(previous,g,type)
   schedule()
 })
}
function send(action){
 if(!action||busy)return
 if(['discard','riichi'].includes(action.type)){
   const state=g,id=handId
   const record=analysis=>{
   const best=analysis?.rows[0]
   if(!best)return
   u.reviews.unshift({handId:id,label:title(state)+' · '+state.honba+' 本场',turn:state.players[0].river.length+1,state,pick:action,
    decision:analysis.decision,best:{tile:best.tile,riichi:best.riichi},same:best.tile===action.tile&&best.riichi===(action.type==='riichi')})
   u.reviews.length=Math.min(u.reviews.length,80);put('reviews',u.reviews)
   }
   if(a)record(a)
   else ask('analyze',null,d=>record(d.analysis))
 }
 move('act',action)
}
const portrait=matchMedia('(orientation: portrait)')
const compactSidebar=matchMedia('(max-width: 970px), (max-height: 605px)')
const desktopSidebar=()=>!compactSidebar.matches
const rotated=()=>portrait.matches && document.body.classList.contains('landscape')
const handAxis=e=>rotated()?e.clientY:e.clientX
function header(){
 const buttons={play:'对局',scan:'读牌器',lessons:'进阶课',replay:'复盘'}
 $('#header').innerHTML=`<div class="top">
 ${act('tab:play',logo+'<span>雀研<small>RIICHI LAB</small></span>','brand','雀研 · 返回牌桌')}
 <nav>${Object.entries(buttons).map(([k,t])=>act('tab:'+k,icon(k,19)+t,k===u.tab?'on':'')).join('')}</nav>
 <div class="tools">${act('offline','<i></i>'+(offline?'双模型离线就绪':models&&Object.values(models).some(m=>m.error)?'模型降级':!cacheReady?'离线安装':'缓存不足'),'offline '+(offline?'ready':''))}
 ${act('landscape',icon('rotate',18)+(document.body.classList.contains('landscape')?'还原':'横屏'),'turnscreen',document.body.classList.contains('landscape')?'恢复自动方向':'切换横屏')}
 ${act('sound',icon(prefs.sound?'sound':'mute',21),'icon',prefs.sound?'静音':'打开音效')}${act('settings',icon('gear',22),'icon','设置')}
 ${act('new',icon('plus',17)+' 新对局','newgame')}</div></div>`
}
function hintSwitch(){
 return `<button type="button" class="hintSwitch" role="switch" aria-checked="${!!prefs.liveHints}" aria-label="实时推荐" data-do="toggle">推荐<i class="switch ${prefs.liveHints?'on':''}"></i></button>`
}
function coach(full=false){
 if(!prefs.liveHints)return `<div class="emptyState">${icon('eyeoff',38)}<h3>自主练习中</h3><p>推荐已隐藏，每次选择仍会记入复盘。</p>${act('live',icon('scan',18)+' 实时读牌器','secondary')}</div>`
 if(!a)return '<div class="emptyState">'+(g?.result||g?.end?'本局已结束':'正在读牌…')+'</div>'
 const row=a.rows[rankIndex]||a.rows[0]
 const top=a.rows[0]||a
 const special=a.decision && !['discard','riichi'].includes(a.decision.pick.type)
 const message=!row || rankIndex===0 && (special || !a.decision && g.actions.some(x=>['tsumo','ron','abort','kan'].includes(x.type))) ? a.advice:row.reason+'。'
 return `<div class="metrics"><div><span>当前牌形</span><b>${progress(a.shanten)}</b></div><div><span>${a.rows.length?'首选进张':'有效进张'}</span><b>${top.total}<small> 枚</small></b></div><div><span>巡目</span><b>${g.players[0].river.length+(g.phase==='discard'?1:0)}<small> 巡</small></b></div></div>
 ${a.rows.length?`<div class="between ranktitle"><h3>${a.decision?modelLabel(a.decision.model):'牌效分析'} <small>TOP ${Math.min(5,a.rows.length)}</small></h3>${act('method',icon('info',17),'icon','分析方法')}</div>${ranking(a,rankIndex,'rank',true)}`:''}
 <div class="reason"><div class="between"><strong>${icon('ai',16)} ${special && !rankIndex?modelLabel(a.decision.model)+' 建议':row?(row.riichi?'立直 · ':'')+'切'+tileName(row.tile)+(row.furiten?' · 振听':''):a.decision?modelLabel(a.decision.model)+' 建议':'局面分析'}</strong>${!full?act('coach','查看进张'+icon('right',13),'inlineLink'):''}</div><p>${message}</p></div>
 ${full?waitsBox(row||a):''}
 ${full&&row?act('choose',row.riichi?'选择立直切'+tileName(row.tile):'选中'+tileName(row.tile),'gold wide'):''}
 ${act('live',icon('scan',18)+' 读牌器 <span>余牌与防守</span>'+icon('right',16),'readbtn')}`
}
function sideTabs(){
 return `<div class="sideTabs" aria-label="牌桌分析">${act('side:coach',icon('ai',17)+' 推荐',u.side==='coach'?'on':'')}${act('side:reader',icon('scan',17)+' 读牌器',u.side==='reader'?'on':'')}</div>`
}
function paintCoach(){
 if(!g||!$('#coach'))return
 if(u.side==='reader'){
   $('#coach').innerHTML=sideTabs()+readBoard(g,a,u.rival)
 }else{
   const title=a?.decision?modelLabel(a.decision.model):'AI 教练'
   $('#coach').innerHTML=sideTabs()+`<div class="between coachheading"><h2>${icon('ai',23)} ${title}</h2>${hintSwitch()}</div>${coach()}`
 }
 const t=a?.rows[0]
 const outcomeHint=a?.decision ? (['discard','riichi'].includes(a.decision.pick.type)?'':a.advice) : g.actions.some(x=>x.type==='tsumo'||x.type==='ron')?'可以和牌':a?.advice?.startsWith('可考虑')?'查看杠牌建议':''
 const title=a?.decision?modelLabel(a.decision.model):'AI 教练'
 const quick=$('#quick')
 const reader=act('live',icon('scan',19),'icon','实时读牌器')
 if(!prefs.liveHints){
   quick.innerHTML='<span class="solo">'+icon('eyeoff',17)+'自主练习</span>'+hintSwitch()+reader
   return
 }
 const detail=!a?'<span>正在读牌…</span>':outcomeHint?'<b>'+outcomeHint+'</b>':t?
   tile(t.tile)+'<b>'+(t.riichi?'立直':'切')+tileName(t.tile)+'</b><span>'+progress(t.shanten)+' · '+t.total+' 枚</span>':
   '<span>'+a.advice+'</span>'
 const label=a && g.actions.length && !a.decision?'牌效':title
 quick.innerHTML=act('coach',icon('ai',19)+'<strong>'+label+'</strong>'+detail+icon('up',16),'quickbar','查看实时推荐')+hintSwitch()+reader
}
function paint(){
 document.body.dataset.tab=u.tab
 header()
 if(u.tab==='play'){
  if(!g)return
  $('#main').innerHTML=`<div class="tablewrap">${board(g,selected,riichi,prefs,busy)}<aside id="coach"></aside><div id="quick"></div></div>`
  highlightTiles()
  paintCoach()
 }else $('#main').innerHTML=u.tab==='lessons'?school(u):u.tab==='scan'?manual(u):historyPage(u)
 paintDialog()
}
let controller=navigator.serviceWorker?.controller,checking=false,upgrade=false
function updateButton(){
 const label=upgrade?'新版已就绪，点击刷新':checking?'正在检查更新…':'检查更新'
 return act('checkUpdate',label+icon('redo',18),'setting')
}
function refreshUpdateButton(){
 if(['settings','offline'].includes(u.dialog))paintDialog(true)
}
navigator.serviceWorker?.addEventListener('controllerchange',()=>{
 const next=navigator.serviceWorker.controller
 if(controller&&next&&next!==controller){
  const ready=()=>{if(next.state==='activated'){upgrade=true;refreshUpdateButton()}}
  next.addEventListener('statechange',ready);ready()
 }
 controller=next
 refreshUpdateButton()
})
async function checkUpdate(){
 if(upgrade){
  if(busy)return toast('请等当前操作结束后再刷新')
  location.reload()
  return
 }
 if(checking)return
 if(!navigator.serviceWorker)return toast('当前浏览器不支持离线更新')
 if(!navigator.onLine)return toast('当前离线，请联网后检查更新')
 checking=true;refreshUpdateButton()
 try{
  const reg=await navigator.serviceWorker.getRegistration('./')
  if(!reg?.active)return toast('离线安装尚未完成，请稍后重试')
  const old=reg.active
  let next=reg.installing||reg.waiting
  if(!next){
   await reg.update()
   next=reg.installing||reg.waiting||(reg.active!==old?reg.active:null)
  }
  if(next&&next.state!=='activated'){
   toast('正在下载新版，完成后可刷新')
   await new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>done(false),45000)
    function done(ok){
     clearTimeout(timer);next.removeEventListener('statechange',changed)
     if(ok)resolve();else reject(new Error('Update incomplete'))
    }
    function changed(){
     if(next.state==='activated')done(true)
     if(next.state==='redundant')done(false)
    }
    next.addEventListener('statechange',changed);changed()
   })
  }
  if(next)upgrade=true
  toast(upgrade?'新版已就绪，点击刷新即可使用':'已是最新版本')
 }catch{toast('检查更新未完成，请联网后重试')}
 finally{checking=false;refreshUpdateButton()}
}
function dialogContent(){
 switch(u.dialog){
 case 'new':return ['新对局',`<h3>对局长度</h3>${choices('mode',modes,u.config.mode)}<p class="sub">一局战打完一手结算。东风战打东场，半庄战打东、南两场。连庄或延长会增加局数。</p>
 <h3>对手模型</h3>${choices('difficulty',{epsilon:'Epsilon',mortal:'Mortal',strong:'强档',normal:'标准'},u.config.difficulty)}
 <p class="sub">${['mortal','epsilon'].includes(u.config.difficulty)?(models?.[u.config.difficulty]?.error?modelLabel(u.config.difficulty)+' 未启动，当前使用强档。联网后可重试。':'三家使用 '+modelLabel(u.config.difficulty)+'，本机运行。'+ (u.config.difficulty==='epsilon'?'Epsilon-Prism v760 为四人半庄正式权重。':'Mortal v4 · S42；东风战与一局战不具备同等的终局判断。')):u.config.difficulty==='strong'?'三家 AI 会向后搜索牌形变化，考虑和牌价值与防守。':'按一巡牌效和役种路线出牌，适合熟悉规则。'}</p>
 <h3>开局庄家</h3>${choices('dealer',{0:'自己',random:'随机'},u.config.dealer)}
 <p class="sub">开始后会替换当前牌局，保留已记录的复盘与进度。</p>${act('start','开始对局','gold wide')}`]
 case 'settings':return ['设置',`${updateButton()}<p class="sub">${models?.epsilon.loaded?'Epsilon v760 已启动':'Epsilon 未启动'} · ${models?.mortal.loaded?'Mortal S42 已启动':'Mortal 未启动'} · ${offline?'双模型离线就绪':'正在检查离线安装'}</p><h3>前五推荐引擎</h3>${choices('recommendModel',{epsilon:'Epsilon-Prism',mortal:'Mortal S42'},prefs.recommendModel)}<p class="sub">对手与推荐分别保存。切换推荐后按当前公开信息重新计算。</p><h3>对手出牌速度</h3>${choices('speed',{slow:'慢速',standard:'标准',fast:'快速'},prefs.speed)}
 ${[['sound','牌桌音效'],['toggle','实时 AI 推荐'],['doraSwitch','高亮手中宝牌']].map(([k,t],i)=>act(k,t+'<i class="switch '+([prefs.sound,prefs.liveHints,prefs.dora][i]?'on':'')+'"></i>','setting')).join('')}
 ${act('tab:replay','生涯复盘'+icon('right',17),'setting')}${act('help','打法与规则'+icon('right',17),'setting')}${act('method','AI 如何判断'+icon('right',17),'setting')}${act('offline','安装与离线使用'+icon('right',17),'setting')}
 <p class="sub">雀研 2.1 · 本机存档<br>Epsilon-Prism v760 © KoutaChan（MIT 权重，GPL-3.0 推理移植）；Mortal © Equim · S42 权重由 haor 训练，使用 xzhe121 转换版。<a href="https://github.com/ttt2718/mjgame" target="_blank" rel="noopener">完整源代码</a> · <a href="./LICENSE.AGPL.txt" target="_blank" rel="noopener">AGPLv3+</a> · <a href="./NOTICE.txt" target="_blank" rel="noopener">模型与依赖许可</a><br>牌桌规则和标准、强档基于 Satoshi Kobayashi 的 majiang-core 和 majiang-ai。<a href="./LICENSE-majiang.txt" target="_blank" rel="noopener">MIT 许可</a></p>`]
 case 'offline':return ['安装到 iPhone',`${updateButton()}<h3>${offline?'Epsilon 与 Mortal 已缓存，可离线切换':!cacheReady?'正在下载并校验两套模型':!durable?'模型运行中，缓存不完整':'两套模型尚未全部缓存'}</h3>
 ${!offline?'<p>请确保有足够的可用空间，联网重试。存档会自动恢复，已校验的分块会保留。</p>'+act('retry','重新加载模型','gold wide'):''}
 <p class="sub">Epsilon ${models?.epsilon.cached?'已缓存':'未缓存'} · Mortal ${models?.mortal.cached?'已缓存':'未缓存'}</p>
 <p>在 Safari 中打开当前页面，点分享菜单，选择「添加到主屏幕」，如有「作为网页 App 打开」请开启。</p><p>从主屏幕打开一次，保持联网直到右上角显示「双模型离线就绪」。起飞前可以开飞行模式，关闭再打开确认。</p>
 <p class="sub">首次联网约需 58 MB。对局、两套模型、课程和读牌器都在本机运行。浏览器与主屏幕应用的进度可能分开保存。清除网站数据或系统回收空间会影响缓存和存档。</p>`]
 case 'help':return ['打法与规则',`<p>点牌选中，再点一次或按「打出」确认。手机上可以长按手牌放大，左右滑动挑牌，松手只选中。摸到的牌单独放在最右侧。点击对手可查看牌河和副露。鸣牌时选择组合，点「过」放弃。</p>
 <p>集齐四组面子和一对雀头，或完成七对子、国士无双。和牌必须有役。门清听牌可先点「立直」，再选择亮起的宣言牌。立直后自动摸切，能自摸、荣和或合法暗杠时停下。</p>
 <p>每家 25,000 点，有赤五、食断、里宝牌和一发。禁止食替，可双响，三家和流局。流局听牌连庄，有击飞与延长。</p>${act('tab:lessons','开始学习','gold wide')}`]
 case 'method':return ['如何读懂推荐',`<p>实战中，${modelLabel(prefs.recommendModel)} 按当前座位的手牌和公开信息给动作评分。每种物理切牌只列一次，最多五种，赤五与普通五分别处理。Epsilon 直接比较普通切牌与立直动作；Mortal 首选立直时再计算宣言牌。和牌、杠牌与鸣牌另给建议。</p>
 <p>向听越小，离听牌越近。进张是能使向听下降的未见牌，还可能在对手手里或王牌中。听牌后列出的是形状上的待牌，需另看是否有役和振听。</p>
 <p>推荐栏风险综合三家的实际威胁。读牌器中每家的风险按假设对方听牌时评估。进张、牌形点评与风险由读牌器独立计算，无法还原神经网络的思考过程。模型分数不代表胜率。未加载模型时会标为「牌效分析」。</p>`]
 case 'coach':return [a?.decision?modelLabel(a.decision.model)+' 教练':'AI 教练',coach(true)]
 case 'live':return ['实时读牌器',readBoard(g,a,u.rival)]
 case 'dora':return ['宝牌指示',`<p>每枚指示牌的下一张是宝牌。数牌 9 接 1，风牌东南西北循环，三元牌白发中循环。</p><h3>指示牌</h3>${strip(g.dora)}<h3>本局宝牌</h3>${strip(g.dora.map(taketile))}<p class="sub">手中的金色标记表示宝牌或赤五。宝牌加番，单独不能构成役。</p>`]
 case 'log':return ['本局记录',rivers(g)]
 case 'player':return [names[u.player]+'的牌河',rivers(g,[u.player])+(u.player?act('live','分析这家风险','gold wide'):'')]
 case 'review':return ['出牌复盘',review(u)]
 default:return []
 }
}
function paintDialog(keep=false){
 const layer=$('#layer')
 const y=keep?$('.modal')?.scrollTop||0:0
 const result=!u.dialog&&u.tab==='play'&&(g?.result||g?.end)
 if(!u.dialog&&!result){layer.innerHTML='';return}
 const [heading,content]=result?['',outcome(g)]:dialogContent()
 layer.innerHTML=`<div class="shade" ${result?'':'data-do="close"'}></div><section role="dialog" aria-modal="true" aria-label="${heading||'结算'}" class="modal ${u.dialog==='coach'?'coachdial':''}">${result?'':`<div class="between modalhead"><h2>${heading}</h2>${act('close',icon('close',20),'icon','关闭')}</div>`}${content}</section>`
 $('.modal').scrollTop=y
}
function open(name){u.dialog=name;paintDialog();schedule()}
function setTab(t){
 u.tab=t;u.dialog=''
 if(t==='lessons')u.lesson=-1
 if(t==='scan'){u.fromLesson=false;manualCalc()}
 paint();$('#main').scrollTop=0;schedule()
}
let manualId=0
function manualCalc(){
 const id=++manualId
 u.ma=null;u.mi=0;u.maError='';put('manual',u.manual)
 if(u.manual.hand.length<13)return
 ask('manual',u.manual,d=>{
    if(id!==manualId)return
    u.ma=d.analysis;u.maError=d.error
    if(u.tab==='scan')paint()
 })
}
function useHand(hand,example=false) {
 u.manual={hand:[...hand],which:'hand',dora:[],visible:[],wind:1,round:0}
 u.fromLesson=example;u.tab='scan';manualCalc();paint();$('#main').scrollTop=0
}
function select(i){
 if(g.phase!=='discard'||!actionFor(g,i,riichi))return
 if(i===selected){send(actionFor(g,i,riichi));return}
 selected=i;rankIndex=a?.rows.findIndex(r=>r.tile===g.hand[i])??0
 sound('tap');paint()
}
function selectRow(i,close=false){
 const row=a?.rows[i]
 if(!row)return
 const idx=g.hand.findIndex((t,n)=>t===row.tile&&!!(g.draw&&n===g.hand.length-1)===!!row.action.draw)
 if(idx<0)return
 rankIndex=i;selected=idx;riichi=!!row.riichi
 if(close)u.dialog=''
 paint();schedule()
}
function prefsChange(){put('prefs',prefs);paint()}
function handle(k,v){
 const n=Number(v),m=u.manual
 switch(k) {
 case 'landscape':document.body.classList.toggle('landscape');header();return
 case 'matchend':return showMatch(match,true)
 case 'match':return showMatch(u.career.matches[n],false)
 case 'matchhand':return showRound(u.match.hands[n])
 case 'backmatch':return showMatch(u.match,u.settlement)
 case 'handreview':
   u.match=null;u.archive=null
   u.scope=handId;u.onlyDiff=false;u.settlement=true;return setTab('replay')
 case 'allhands':u.match=null;u.archive=null;$('#main').scrollTop=0;u.scope=null;u.onlyDiff=false;u.settlement=false;return paint()
 case 'group':u.scope=(u.archive||u.reviews)[n].handId;u.onlyDiff=false;$('#main').scrollTop=0;return paint()
 case 'tab':if(v==='replay'){u.match=null;u.archive=null;u.scope=null;u.settlement=false;u.onlyDiff=false}
   if(g)setTab(v);return
 case 'close':return open('')
 case 'checkUpdate':return checkUpdate()
 case 'retry':if(!busy)location.reload();return
 case 'skip':worker.postMessage({type:'skip'});return
 case 'new':if(busy||!g)return;u.config={mode:g.mode,difficulty:g.difficulty,dealer:'0'};return open('new')
 case 'start':if(busy)return;u.dialog='';u.tab='play';paintDialog();return move('new',{...u.config,dealer:u.config.dealer==='random'?Math.floor(Math.random()*4):0})
 case 'mode':case 'dealer':case 'difficulty':u.config[k]=v;return paintDialog(true)
 case 'sound':
   prefs.sound=!prefs.sound
   if(!prefs.sound)muteTable()
   else {master=null;sound('tap')}
   return prefsChange()
 case 'speed':prefs.speed=v;return prefsChange()
 case 'recommendModel':{
   prefs.recommendModel=v;put('prefs',prefs);a=null;const ticket=++scene;paint()
   if(u.tab==='scan')manualCalc()
   else if(g&&!g.result&&!g.end)ask('analyze',null,d=>{if(ticket!==scene)return;a=d.analysis;paintCoach();if(u.dialog)paintDialog(true)})
   return
 }
 case 'toggle':prefs.liveHints=!prefs.liveHints;return prefsChange()
 case 'doraSwitch':prefs.dora=!prefs.dora;return prefsChange()
 case 'side':u.side=v;u.dialog='';paint();schedule();return
 case 'live':
   if(u.dialog!=='player')u.rival=a?.rivals.find(r=>r.threat==='高')?.id||1
   if(desktopSidebar()){u.side='reader';u.dialog='';paint();schedule();return}
   return open(k)
 case 'player':u.player=n;u.rival=n||1;return open(k)
 case 'settings':case 'offline':case 'method':case 'help':case 'log':case 'dora':return open(k)
 case 'coach':if(prefs.liveHints)open(k);return
 case 'focus':u.rival=n
   if(u.side==='reader'&&!u.dialog&&desktopSidebar()){paintCoach();return}
   return paintDialog(true)
 case 'rank':if(prefs.liveHints)selectRow(n);return
 case 'choose':if(prefs.liveHints)selectRow(rankIndex,true);return
 case 'tile':if(!busy)return select(n);return
 case 'riichi':riichi=!riichi;selected=-1;rankIndex=0;return paint()
 case 'confirm':return send(actionFor(g,selected,riichi))
 case 'action':return send(g.actions[n])
 case 'next':return move('step')
 case 'lesson':u.lesson=n;u.answer=-1;paint();$('#main').scrollTop=0;return
 case 'example':return useHand(lessons[u.lesson].blocks[n].tiles,true)
 case 'backlesson':u.tab='lessons';u.fromLesson=false;paint();$('#main').scrollTop=0;return
 case 'answer':u.answer=n
   if(n===lessons[u.lesson].quiz.answer){u.done[u.lesson]=true;put('done',u.done)}
   paint();$('#quiz').scrollIntoView({block:'nearest'});return
 case 'sample':return useHand(['m2','m3','m4','m6','m7','m9','p1','p2','p3','p5','p5','s3','s4','s6'])
 case 'analysisjump':$('.manualAnalysis')?.scrollIntoView({block:'start',behavior:'smooth'});return
 case 'manualrank':u.mi=n;return paint()
 case 'field':m.which=v;return paint()
 case 'wind':case 'round':m[k]=n;break
 case 'remove':m[m.which].splice(n,1);break
 case 'undo':m[m.which].pop();break
 case 'clear':m[m.which]=[];break
 case 'add':{
    const all=[...m.hand,...m.dora,...m.visible]
    if(m[m.which].length>={hand:14,dora:5,visible:123}[m.which])return toast('当前栏已满，点已有牌面移除')
    if(all.filter(t=>tileKey(t)===tileKey(v)).length>=4)return toast('同一种牌最多四枚')
    if(v[1]==='0'&&all.includes(v))return toast('每个花色只有一枚赤五')
    m[m.which].push(v);sound('tap');break
 }
 case 'togglemiss':u.onlyDiff=!u.onlyDiff;return paint()
 case 'review':if(!(u.archive||u.reviews)[n])return;u.review=n;u.ri=0;u.ra=null;open('review')
   return ask('review',{state:(u.archive||u.reviews)[n].state,decision:(u.archive||u.reviews)[n].decision},d=>{if(u.dialog==='review'&&u.review===n){u.ra=d.analysis;paintDialog(true)}})
 case 'reviewrank':u.ri=n;return paintDialog(true)
 default:return
 }
 manualCalc();paint()
}

// Long press or scrub on a touch screen to preview a full-size tile.
// Releasing only selects it. Confirm requires another deliberate action.
let touch=null, ignoreOnce=false
// Compare only rendered faces. Red and plain fives share a visual key.
function highlightTiles(face){
 const board=$('.board')
 if(!board)return
 const kind=(face||board.querySelector('.piece.selected .tile'))?.dataset.kind
 for(const t of board.querySelectorAll('.tile[data-kind]'))
  t.classList.toggle('matching',t.dataset.kind===kind)
}
function boardFace(el){
 return el?.closest?.('.board .tile')||el?.closest?.('.board .piece')?.querySelector('.tile')
}
document.addEventListener('pointerover',e=>{
 const face=boardFace(e.target)
 if(face&&e.isPrimary)highlightTiles(face)
})
document.addEventListener('pointerout',e=>{
 if(e.isPrimary&&boardFace(e.target)&&!boardFace(e.relatedTarget))highlightTiles()
})
window.addEventListener('blur',()=>highlightTiles())
function preview(index){
 if(!touch)return
 const b=$('.piece[data-do="tile:'+index+'"]')
 if(!b)return
 highlightTiles(b.querySelector('.tile'))
 touch.index=index;touch.shown=true
 let zoom=$('#zoom')
 if(!zoom){zoom=document.createElement('div');zoom.id='zoom';$('#app').appendChild(zoom)}
 const rect=b.getBoundingClientRect(),t=g.hand[index]
 zoom.innerHTML=tile(t)+'<b>'+tileName(t)+'</b>'
 const app=$('#app'),area=app.getBoundingClientRect()
 const x=rotated()?rect.top+rect.height/2-area.top:rect.left+rect.width/2-area.left
 const y=rotated()?area.right-rect.right:rect.top-area.top
 zoom.style.left=Math.max(40,Math.min(app.clientWidth-40,x))+'px'
 zoom.style.top=(y-13)+'px'
}
document.addEventListener('pointerdown',e=>{
 if(prefs.sound&&audio?.state!=='running')sound()
 ignoreOnce=false
 const b=e.target.closest('.piece.legal')
 if(!b||e.pointerType!=='touch'||busy||!e.isPrimary)return
 touch={x:handAxis(e),index:+b.dataset.do.split(':')[1],id:e.pointerId}
 touch.timer=setTimeout(()=>{if(touch)preview(touch.index)},225)
})
document.addEventListener('pointermove',e=>{
 if(!touch||e.pointerId!==touch.id||(!touch.shown&&Math.abs(handAxis(e)-touch.x)<5))return
 const pieces=[...document.querySelectorAll('.piece.legal')]
 let closest=Infinity,idx=touch.index
 for(const b of pieces){
  const r=b.getBoundingClientRect(),d=Math.abs((rotated()?r.top+r.height/2:r.left+r.width/2)-handAxis(e))
  if(d<closest){closest=d;idx=+b.dataset.do.split(':')[1]}
 }
 if(!touch.shown||idx!==touch.index)preview(idx)
})
function endTouch(e){
 if(!touch||e.pointerId!==touch.id)return
 const {index,shown,timer}=touch;touch=null;clearTimeout(timer);$('#zoom')?.remove()
 if(shown&&e.type==='pointerup'){
  ignoreOnce=true
  if(selected!==index)select(index)
 }
}
document.addEventListener('pointerup',endTouch)
document.addEventListener('pointercancel',endTouch)
document.addEventListener('click',e=>{
 if(ignoreOnce){ignoreOnce=false;return}

 const b=e.target.closest('[data-do]');if(!b)return
 sound();handle(...b.dataset.do.split(':'))
})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){if(u.dialog)open('');else {selected=-1;riichi=false;rankIndex=0;paint()}}
 if(u.dialog||u.tab!=='play'||busy||!g)return
 if(e.key==='Enter'&&selected>=0&&e.target===document.body)send(actionFor(g,selected,riichi))
})
document.addEventListener('visibilitychange',schedule)
if('serviceWorker'in navigator){
 navigator.serviceWorker.register('./sw.js',{scope:'./',updateViaCache:'none'}).then(()=>navigator.serviceWorker.ready).then(()=>{
  shell=true;connection()
 }).catch(()=>toast('未能缓存离线资源，联网后请刷新'))
}
header();loading()
const save=get('table',null)
// Older versions stored individual decisions without hand IDs. Group
// contiguous turns and link an active legacy save only on a matching log.
let older,group
for(const r of [...u.reviews].reverse()){
 if(!r.handId){
  if(!older||older.label!==r.label||older.turn>=r.turn)group=crypto.randomUUID()
  r.handId=group
 }
 older=r;group=r.handId
}
if(older)put('reviews',u.reviews)
function legacyHand(h,game){
 if(!older)return

 const s=older.state
 const discards=(game.discards||[]).map(d=>d.tile)
 const prefix=[...(s.discards||[]).map(d=>d.tile),older.pick.tile]
 if(s.round===h.round&&s.handNo===h.hand+1&&s.honba===h.honba&&prefix.length>=2&&prefix.every((t,i)=>t===discards[i]))return older.handId
}
move(save?'restore':'new',save||u.config)
