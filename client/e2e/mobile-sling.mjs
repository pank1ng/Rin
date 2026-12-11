import puppeteer from 'puppeteer'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
const root=process.env.PREVIEW_URL||'http://127.0.0.1:4174', out=process.env.E2E_OUTPUT||'.codex-tmp/20261211-mobile-sling'
await fs.mkdir(out,{recursive:true})
const browser=await puppeteer.launch({headless:true,args:['--enable-unsafe-swiftshader','--use-angle=swiftshader']})
const errors=[], results=[]
const sessions=new WeakMap()
async function setup(mobile){
 const page=await browser.newPage();page.setDefaultTimeout(30000)
 await page.setViewport({width:mobile?390:1280,height:mobile?844:800,isMobile:mobile,hasTouch:mobile,deviceScaleFactor:1})
 await page.emulateMediaFeatures([{name:'prefers-reduced-motion',value:'reduce'}])
 page.on('pageerror',e=>errors.push(e.message));await page.setRequestInterception(true)
 page.on('request',req=>{const u=new URL(req.url());if(u.origin===root||u.protocol==='data:')return req.continue();if(req.method()==='OPTIONS')return req.respond({status:204,headers:{'Access-Control-Allow-Origin':root,'Access-Control-Allow-Headers':'authorization,content-type'}});if(u.pathname.startsWith('/feed'))return req.respond({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':root},body:'{"data":[],"hasNext":false}'});if(u.pathname==='/tag/')return req.respond({status:200,contentType:'application/json',headers:{'Access-Control-Allow-Origin':root},body:'[]'});return req.abort()})
 await page.goto(root+'/?room=room',{waitUntil:'domcontentloaded'});await page.waitForSelector('.basement-muse .sm-toggle');await page.waitForFunction(()=>!document.querySelector('.basement-original-loading'))
 return page
}
async function content(page){await page.$eval('.basement-area-page__scroll',p=>{p.scrollTop=document.querySelector('.basement-area-page__content').offsetTop+20});await page.waitForFunction(()=>document.querySelector('.basement-page-flips')?.dataset.inContent==='true')}
async function visible(page){return page.$eval('.basement-page-flips',el=>({visibility:getComputedStyle(el).visibility,opacity:getComputedStyle(el).opacity,inContent:el.dataset.inContent,hover:el.dataset.edgeHover}))}
async function drag(page,dy){
 await new Promise(r=>setTimeout(r,300));await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
 const c=await page.$eval('.sling-button__pad',e=>{const r=e.getBoundingClientRect();return{x:r.x+r.width/2,y:r.y+r.height/2}})
 let cdp=sessions.get(page);if(!cdp){cdp=await page.createCDPSession();sessions.set(page,cdp)};await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:c.x,y:c.y,id:1}]})
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:c.x,y:c.y+dy*i/8,id:1}]})
 await page.waitForFunction(()=>document.querySelector('.sling-button')?.hasAttribute('data-armed'))
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
}
try{
 const mobile=await setup(true);const touchMedia=await mobile.evaluate(()=>({coarse:matchMedia('(pointer:coarse)').matches,hoverNone:matchMedia('(hover:none)').matches}))
 assert(touchMedia.coarse&&touchMedia.hoverNone);assert.equal((await visible(mobile)).visibility,'hidden','3D hero must not show sling')
 await content(mobile);await mobile.waitForFunction(()=>getComputedStyle(document.querySelector('.basement-page-flips')).visibility==='visible');assert.equal((await visible(mobile)).hover,'false','touch visibility cannot depend on mouse hover')
 const hit=await mobile.$eval('.sling-button__pad',e=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.sling-button')!==null});assert(hit)
 await drag(mobile,-84);await mobile.waitForFunction(()=>{const p=document.querySelector('.basement-area-page__scroll');return p.scrollTop+p.clientHeight>=p.scrollHeight-3})
 await mobile.screenshot({path:out+'/mobile-bottom.jpg',type:'jpeg',quality:82})
 await drag(mobile,84);await mobile.waitForFunction(()=>document.querySelector('.basement-area-page__scroll').scrollTop<3);assert.equal((await visible(mobile)).visibility,'hidden')
 await content(mobile);await mobile.click('.basement-muse .sm-toggle');await mobile.waitForFunction(()=>document.querySelector('.basement-human')?.inert===true)
 assert(await mobile.$eval('.sling-button__pad',e=>Boolean(e.closest('[inert]'))),'menu must block sling underneath')
 await mobile.keyboard.press('Escape');await mobile.waitForFunction(()=>!document.querySelector('.basement-human')?.inert)
 results.push({device:'touch 390x844',touchMedia,hiddenIn3D:true,visibleIn2DWithoutHover:true,dragUpToBottom:true,dragDownToTop:true,menuBlocksBackground:true})
 await mobile.close()
 const desktop=await setup(false);await content(desktop);await desktop.mouse.move(100,300);assert.equal((await visible(desktop)).visibility,'hidden')
 await desktop.mouse.move(1270,490);await desktop.waitForFunction(()=>getComputedStyle(document.querySelector('.basement-page-flips')).visibility==='visible')
 await desktop.mouse.move(100,300);await desktop.waitForFunction(()=>getComputedStyle(document.querySelector('.basement-page-flips')).visibility==='hidden')
 results.push({device:'mouse 1280x800',edgeRevealPreserved:true});await desktop.close()
 assert.deepEqual(errors,[]);await fs.writeFile(out+'/result.json',JSON.stringify({status:'PASS',results,errors},null,2));console.log(JSON.stringify({status:'PASS',results,errors}))
}catch(e){console.error(e);for(const p of await browser.pages()){if(p.url().startsWith(root)){console.error(await p.evaluate(()=>({url:location.href,scroll:document.querySelector('.basement-area-page__scroll')?.scrollTop,flips:document.querySelector('.basement-page-flips')?.outerHTML.slice(0,220)})));await p.screenshot({path:out+'/failure.jpg',type:'jpeg',quality:82})}}throw e}finally{await browser.close()}
