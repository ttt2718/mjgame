const fs=require('node:fs'),http=require('node:http'),{webkit,chromium}=require('playwright'), assert=require('node:assert/strict')
const mime={webp:'image/webp',svg:'image/svg+xml',html:'text/html',js:'application/javascript',css:'text/css',webmanifest:'application/manifest+json',png:'image/png'}
;(async()=>{
 for(const browser of [webkit,chromium]){
 let requests=0,downloads=0
 const server=http.createServer((req,res)=>{
 requests++
 if(req.url.includes('/model/')||req.url.includes('/epsilon/data/'))downloads++
 const name=req.url.replace('/mjgame/','')||'index.html'
 res.setHeader('Content-Type',mime[name.split('.').pop()]||'text/plain')
 if(!/^[a-zA-Z0-9_.\/-]+$/.test(name)||name.includes('..')){res.statusCode=400;return res.end()}
 const path='dist/'+name
 if(fs.existsSync(path))res.end(fs.readFileSync(path))
 else{res.statusCode=404;res.end('not found')}
 })
 await new Promise(done=>server.listen(8096,'127.0.0.1',done))
 const b=await browser.launch(browser===chromium&&process.env.CHROME?{executablePath:process.env.CHROME}:{})
 const ctx=await b.newContext({isMobile:true,hasTouch:true,viewport:{width:390,height:844}})
 const p=await ctx.newPage()
 const warnings=[]
 ctx.on('console',m=>{if(m.type()==='warning'&&m.text().includes('Mortal'))warnings.push(m.text())})
 const validate=async page=>{
   await page.waitForFunction(()=>document.querySelectorAll('.rankrow').length===5 && document.querySelector('.offline.ready'))
   assert.match(await page.locator('.mode').textContent(),/Epsilon/)
   assert.match(await page.locator('#coach .ranktitle').textContent(),/Epsilon/)
   const n=await page.evaluate(async()=>{
     const cache=await caches.open((await caches.keys()).find(k=>k.startsWith('mj-weights:')))
     return (await cache.keys()).length
   })
   assert.equal(n,45)
   return page.locator('#coach .rankrow').allTextContents()
 }
 p.on('pageerror',m=>console.log(m))
 const url='http://127.0.0.1:8096/mjgame/'
 await p.goto(url)
 await p.locator('#quick .hintSwitch').tap()
 await p.waitForFunction(()=>!!navigator.serviceWorker.controller && document.querySelectorAll('.rankrow').length===5)
 const order=await validate(p)
 assert.equal(downloads,45)
 // Deliberately damage one cached part. The next start must repair just that part.
 await p.evaluate(async()=>{
   const cache=await caches.open((await caches.keys()).find(k=>k.startsWith('mj-weights:')))
   await cache.put((await cache.keys())[0],new Response('damaged'))
 })
 await p.reload()
 assert.deepEqual(await validate(p),order)
 assert.equal(downloads,46)
 const original=await p.evaluate(()=>localStorage['queyan.table'])
 console.log(browser.name(),'registered',await p.evaluate(async()=>[navigator.serviceWorker.controller.scriptURL,await caches.keys(),(await (await caches.open((await caches.keys())[0])).keys()).length]))
 server.closeAllConnections();server.close()
 const done=requests
 await p.reload({waitUntil:'domcontentloaded'})
 await p.waitForFunction(()=>document.querySelectorAll('.rankrow').length===5)
 assert.deepEqual(await validate(p),order)
 assert.equal(original,await p.evaluate(()=>localStorage['queyan.table']))
 const fresh=await ctx.newPage()
 await fresh.goto(url)
 await fresh.waitForFunction(()=>document.querySelectorAll('.rankrow').length===5)
 assert.deepEqual(await validate(fresh),order)
 assert.equal(original,await fresh.evaluate(()=>localStorage['queyan.table']))
 await fresh.locator('[data-do="settings"]').tap()
 await fresh.locator('[data-do="recommendModel:mortal"]').tap()
 await fresh.locator('button[data-do="close"]').tap()
 await fresh.waitForFunction(()=>document.querySelector('#coach .ranktitle')?.textContent.includes('Mortal'))
 assert.equal(await fresh.locator('#coach .rankrow').count(),5)
 assert.equal(await fresh.evaluate(()=>JSON.parse(localStorage['queyan.prefs']).recommendModel),'mortal')
 await fresh.locator('[data-do="settings"]').tap()
 await fresh.locator('[data-do="recommendModel:epsilon"]').tap()
 await fresh.locator('button[data-do="close"]').tap()
 await fresh.waitForFunction(()=>document.querySelector('#coach .ranktitle')?.textContent.includes('Epsilon'))
 assert.equal(await fresh.locator('#coach .rankrow').count(),5)
 await fresh.locator('.quickbar').tap()
 await fresh.locator('.modal [data-do="rank:0"]').tap()
 await fresh.locator('.modal [data-do="choose"]').tap()
 await fresh.locator('[data-do="confirm"]').tap()
 await fresh.waitForFunction(()=>document.querySelector('.pos0 .tile'))
 await fresh.waitForFunction(()=>document.querySelector('.actions button')||document.querySelector('.outcome')||document.querySelector('.pos1 .tile'))
 assert.equal(await fresh.evaluate(()=>JSON.parse(localStorage['queyan.reviews'])[0].decision.discards.length>=5),true)
 await fresh.locator('#quick [data-do="live"]').tap()
 await fresh.waitForSelector('.reader')
 assert.deepEqual(warnings,[])
 assert.equal(done,requests)
 console.log(browser.name(),'Reload + new tab OK with origin server turned off. Identical save.')
 await b.close()
 }
})().catch(e=>{console.error(e);process.exit(1)})
