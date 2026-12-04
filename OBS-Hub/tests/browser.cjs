const {chromium}=require('playwright');const {spawn}=require('node:child_process');const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
(async()=>{const data=fs.mkdtempSync(path.join(os.tmpdir(),'ranks-')),child=spawn(process.execPath,[path.join(__dirname,'../server.cjs')],{env:{...process.env,RANK_DATA_DIR:data}});let browser;
try{
 await new Promise((resolve,reject)=>{child.stdout.once('data',resolve);child.once('exit',()=>reject(Error('server exited')));});
 browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
 const page=await browser.newPage({viewport:{width:1440,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:17893/');await page.waitForSelector('#f-rank1Name');
 await page.locator('#f-testName').fill('xelennum');await page.locator('#f-rank1Name').fill('Адепт');await page.locator('#pin').click();
 const frame=page.frameLocator('iframe');await frame.locator('#thanks-card').waitFor({state:'visible'});assert.equal(await frame.locator('#thanks-name').textContent(),'xelennum');
 const obs=await browser.newPage({viewport:{width:1920,height:1080}});await obs.goto('http://127.0.0.1:17893/overlay');await obs.locator('#thanks-card').waitFor({state:'visible'});
 await page.getByText('Тест: Небожитель',{exact:true}).click();await obs.waitForFunction(()=>document.querySelector('#thanks-title').textContent==='Небожитель');
 await obs.reload();await obs.locator('#thanks-card').waitFor({state:'visible'});
 await page.locator('#hide').click();await obs.locator('#thanks-card').waitFor({state:'hidden'});
 const forbidden=await fetch('http://127.0.0.1:17893/api/reset',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:'{}'});assert.equal(forbidden.status,403);
 assert.equal((await fetch('http://127.0.0.1:17893/data/config.json')).status,404);
 assert.deepEqual(errors,[]);await page.screenshot({path:'/workspace/output/rank-settings.png',fullPage:true});console.log('PASS: settings, pin, OBS, 3rd rank, reload, hide, origin and private files');
}finally{await browser?.close();child.kill('SIGTERM');await new Promise(r=>child.once('exit',r));fs.rmSync(data,{recursive:true,force:true});}})().catch(e=>{console.error(e);process.exit(1);});
