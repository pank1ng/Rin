import puppeteer from 'puppeteer'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const root=process.env.PREVIEW_URL||'http://127.0.0.1:4174',out=process.env.E2E_OUTPUT||'.codex-tmp/20261211-menu'
await fs.mkdir(out,{recursive:true})
const browser=await puppeteer.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[],results=[]
async function pageFor(width,height,reduced){
 const page=await browser.newPage();await page.setViewport({width,height});page.setDefaultTimeout(30000)
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:reduced?'reduce':'no-preference'}])
 page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true)
 page.on('request',req=>{const u=new URL(req.url());if(u.origin===root||u.protocol==='data:')return req.continue();if(u.pathname.startsWith('/feed'))return req.respond({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'{"data":[],"hasNext":false}'});if(u.pathname==='/tag/')return req.respond({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':'*'},body:'[]'});return req.abort()})
 return page
}
async function open(page){await page.click('.basement-muse .sm-toggle');await page.waitForFunction(()=>document.querySelector('.basement-muse')?.hasAttribute('data-open'));await page.waitForFunction(()=>{const p=document.querySelector('.basement-muse .staggered-menu-panel');return p&&!p.inert&&Math.abs(p.getBoundingClientRect().right-innerWidth)<2});await new Promise(r=>setTimeout(r,1200))}
try{
 const page=await pageFor(1280,800,false)
 await page.goto(root+'/?room=room',{waitUntil:'domcontentloaded'});await page.waitForSelector('.basement-muse .sm-toggle')
 assert.equal(await page.$('[data-clock-toggle]'),null)
 assert.equal(await page.$('.basement-header .basement-language-cycle'),null)
 assert.equal(await page.$('.basement-header .basement-light-switch'),null)
 assert(await page.$eval('.staggered-menu-panel',e=>e.inert))

 await open(page);await page.click('.basement-muse__setting-toggle');await page.waitForSelector('.basement-muse__languages button',{visible:true})
 const overlayPoint=await page.$eval('.basement-muse__languages button',e=>{const r=e.getBoundingClientRect();return {x:r.left+r.width/2,y:r.top+r.height/2}})
 assert(await page.evaluate(({x,y})=>Boolean(document.elementFromPoint(x,y)?.closest('.basement-muse')),overlayPoint))
 await page.hover('.basement-muse .sm-panel-item[href="/?room=blog"]');await new Promise(r=>setTimeout(r,300))
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.basement-muse .sm-panel-item[href="/?room=blog"]')).color==='rgb(17, 16, 14)' && getComputedStyle(document.querySelector('.basement-muse .sm-panel-item[href="/?room=blog"]'),'::before').transform==='matrix(1, 0, 0, 1, 0, 0)')
 await page.waitForFunction(()=>getComputedStyle(document.querySelector('.basement-muse .sm-panel-item[href="/?room=blog"]')).backgroundColor==='rgb(234, 229, 217)')
 await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const inversion=await page.$eval('.basement-muse .sm-panel-item[href="/?room=blog"]',e=>({color:getComputedStyle(e).color,before:getComputedStyle(e,'::before').transform}))
 assert.equal(inversion.color,'rgb(17, 16, 14)');assert.equal(inversion.before,'matrix(1, 0, 0, 1, 0, 0)')
 await new Promise(r=>setTimeout(r,500));await page.screenshot({path:out+'/desktop.jpg',type:'jpeg',quality:82})
 await page.click('.basement-muse__languages button[lang="en"]');await page.waitForFunction(()=>document.querySelector('main')?.lang==='en');await page.click('.basement-muse__languages button[lang="ja"]');await page.waitForFunction(()=>document.querySelector('main')?.lang==='ja');await page.click('.basement-muse__languages button[lang="zh-CN"]');await page.waitForFunction(()=>document.querySelector('main')?.lang==='zh-CN')
 await page.click('.basement-muse__setting-row [role="switch"]');await page.waitForFunction(()=>document.querySelector('main')?.dataset.pageTheme==='light')
 assert(await page.$eval('.basement-muse',e=>e.hasAttribute('data-open')))
 await page.keyboard.press('Escape');await page.waitForFunction(()=>!document.querySelector('.basement-muse')?.hasAttribute('data-open'));assert.equal(await page.$eval('main',e=>e.dataset.activeRoom),'room')
 await page.reload({waitUntil:'domcontentloaded'});await page.waitForSelector('.basement-muse .sm-toggle');assert.equal(await page.$eval('main',e=>e.dataset.pageTheme),'light')
 await open(page);await page.click('.sm-panel-item[href="/?room=blog"]');await page.waitForFunction(()=>document.querySelector('main')?.dataset.activeRoom==='blog');await page.waitForFunction(()=>!document.querySelector('.basement-muse')?.hasAttribute('data-open'))
 assert.equal(new URL(page.url()).searchParams.get('room'),'blog')
 await open(page)
 for (const width of [900,1280]) {
  await page.setViewport({width,height:800});await new Promise(r=>setTimeout(r,400))
  const aligned=await page.evaluate(()=>{const panel=document.querySelector('.staggered-menu-panel').getBoundingClientRect(),layers=document.querySelector('.sm-prelayers').getBoundingClientRect();return Math.abs(panel.left-layers.left)<1&&Math.abs(panel.width-layers.width)<1&&Math.abs(panel.right-innerWidth)<2})
  assert(aligned,'resize with menu open must preserve panel/prelayer width and anchoring')
 }
 await page.keyboard.press('Escape')
 results.push({viewport:'1280x800',clockRemoved:true,settingsMoved:true,languages:3,themePersistent:true,hoverInversion:inversion,roomNavigation:true});await page.close()
 for (const width of [1080, 1024, 900, 760, 540]) {
  const narrow=await pageFor(width,820,false);await narrow.goto(root+'/?room=room',{waitUntil:'domcontentloaded'});await narrow.waitForSelector('.basement-muse .sm-toggle');
  assert.equal(await narrow.$('.basement-header__rooms'),null,'top-level duplicate room nav removed');await open(narrow);
  const layout=await narrow.$eval('.staggered-menu-panel',panel=>({panel:panel.getBoundingClientRect().toJSON(),viewport:innerWidth,panelColor:getComputedStyle(panel).backgroundColor,layerWidth:document.querySelector('.sm-prelayers').getBoundingClientRect().width,layerLeft:document.querySelector('.sm-prelayers').getBoundingClientRect().x,layer:[...document.querySelectorAll('.sm-prelayer')].map(e=>getComputedStyle(e).backgroundColor)}));
  assert(Math.abs(layout.panel.x-layout.layerLeft)<1,'panel and prelayers must share an anchor');assert(Math.abs(layout.panel.width-layout.layerWidth)<1,'panel and all prelayers must have equal width');assert(layout.panel.width<=layout.viewport+1,'panel must not overflow viewport');assert(layout.panel.width>=Math.min(520,layout.viewport)-1,'panel must span the intended responsive width');
  assert(!layout.layer.some(color=>{const m=color.match(/\d+/g)?.map(Number);return m&&m[0]>120&&m[0]>m[1]*1.4&&m[0]>m[2]*1.4}),'stagger layers must not expose orange blank panel');
  await narrow.screenshot({path:out+`/narrow-${width}.jpg`,type:'jpeg',quality:82});results.push({viewport:`${width}x820`,topNavRemoved:true,panelWidth:layout.panel.width,darkLayers:layout.layer});await narrow.close()
 }
 const mobile=await pageFor(390,844,true);await mobile.goto(root+'/?room=room',{waitUntil:'domcontentloaded'});await mobile.waitForSelector('.basement-muse .sm-toggle');await open(mobile);await mobile.click('.basement-muse__setting-toggle');await mobile.waitForSelector('.basement-muse__languages button',{visible:true});await mobile.screenshot({path:out+'/mobile.jpg',type:'jpeg',quality:82});assert(await mobile.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await mobile.keyboard.press('Tab');const focus=await mobile.evaluate(()=>Boolean(document.activeElement?.closest('.basement-muse')));assert(focus);await mobile.keyboard.press('Escape');await mobile.waitForFunction(()=>!document.querySelector('.basement-muse')?.hasAttribute('data-open'));assert(await mobile.$eval('.staggered-menu-panel',e=>e.inert));results.push({viewport:'390x844',reducedMotion:true,noOverflow:true,keyboardFocusTrapped:true,escapeClose:true});await mobile.close()
 assert.deepEqual(errors,[]);await fs.writeFile(out+'/result.json',JSON.stringify({status:'PASS',results,errors},null,2));console.log(JSON.stringify({status:'PASS',results,errors}))
}catch(error){for(const page of await browser.pages()){if(page.url().startsWith(root)){console.error('FAIL',await page.evaluate(()=>({active:document.activeElement?.outerHTML?.slice(0,300),room:document.querySelector('main')?.dataset.activeRoom,open:document.querySelector('.basement-muse')?.hasAttribute('data-open')})));await page.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:82})}}throw error}finally{await browser.close()}
