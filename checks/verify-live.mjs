import { chromium,webkit } from 'playwright';
import { readFile,writeFile,mkdtemp,rm } from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import sharp from 'sharp';
import {randomBytes} from 'node:crypto';
import {unzipSync,strFromU8} from 'fflate';
const url=new URL(process.env.SHIPSITE_URL).origin, engine=process.env.SHIPSITE_BROWSER||'chromium';
const b=await ({chromium,webkit})[engine].launch(),dir=await mkdtemp(path.join(tmpdir(),'migration-'));
const controls=[],downloads=[],realInput=[],overflow=[],consoleErrors=[],failedRequests=[];
function check(name,ok,detail=''){controls.push({name,ok:!!ok,detail});if(!ok)throw Error(name+' '+detail)}
async function download(p,name){
 const [d]=await Promise.all([p.waitForEvent('download'),p.click('.proof .download')]);
 const bytes=await readFile(await d.path());const files=unzipSync(bytes);
 const ok=bytes.readUInt32LE()===0x04034b50&&!!files['index.html']?.length&&!!files['styles.css']?.length;
 downloads.push({name,ok,bytes:bytes.length,type:'ZIP'});check(name,ok,Object.keys(files).join(', '));return files;
}
const chapter=Array.from({length:285},(_,i)=>`<article><h2>Map ${i+1}</h2><p>Market buildings in the city archives. Map sheet ${i+1} was catalogued in 1998.</p></article>`).join('\n');
const html=`<!doctype html><html><head><title>Collection</title><link rel="stylesheet" href="archive.css"></head><body><h1>City archives</h1><img alt="scan" src="map.png"><img src="key.png"><img src="missing.png"><form><input></form>${chapter}</body></html>`;
const files=['city.html','north.html','archive.css','map.png','key.png'].map(n=>path.join(dir,n));
const raster=()=>sharp(randomBytes(768*768*3),{raw:{width:768,height:768,channels:3}}).png().toBuffer();
const data=[html,html.replace('City archives','North archives'),'body { color: navy }',await raster(),await raster()];
await Promise.all(files.map((f,i)=>writeFile(f,data[i])));
async function visit(mobile){
 const p=await b.newPage({viewport:mobile?{width:390,height:844}:{width:1440,height:900},hasTouch:mobile,isMobile:mobile,acceptDownloads:true});
 if(mobile)await p.addInitScript(()=>{delete Navigator.prototype.gpu});
 p.setDefaultTimeout(12000);
 p.on('pageerror',e=>consoleErrors.push(e.message));p.on('console',m=>{if(m.type()==='error'&&!/report.only/i.test(m.text()))consoleErrors.push(m.text())});
 p.on('requestfailed',r=>{if(r.url().startsWith(url+'/'))failedRequests.push(r.url()+' '+r.failure()?.errorText)});
 p.on('response',r=>{if(r.url().startsWith(url+'/')&&r.status()>=400)failedRequests.push(r.url()+' '+r.status())});
 async function size(){const n=await p.evaluate(()=>document.documentElement.scrollWidth-innerWidth);if(n>0)overflow.push([p.url(),mobile,n])}
 async function fits(sel){const bottom=await p.locator(sel).evaluate(e=>e.getBoundingClientRect().bottom);check(sel+' on screen',bottom<=(mobile?844:900),String(bottom))}
 const click=t=>p.getByText(t,{exact:true}).first().click();
 const run=async()=>{await p.click('.migration .ss-primary');await p.waitForSelector('.proof',{timeout:480000})};
 await p.goto(url);await p.waitForLoadState('networkidle');await size();await fits('.migration .ss-primary');
 if(engine==='chromium'&&!mobile&&process.env.SHIPSITE_FIXTURES){
 const m=JSON.parse(await readFile(process.env.SHIPSITE_FIXTURES,'utf8'));const a=m.assignments.filter(x=>x.tool==='local-migration');
 const file=input=>path.join(process.cwd(),m.dir,m.fixtures[a.find(x=>x.input===input).fixture].file);
 const story=await readFile(file('source'),'utf8');const start=Date.now();await p.setInputFiles('#files',file('files'));await p.fill('#source',story);await run();
 const out=await download(p,'Story export');const saved=strFromU8(out['index.html']).split('<body>')[1].split('</body>')[0];
 check('Plain text preserved; unsupported PDF reported',saved.trim()===story.trim().replaceAll('\r\n','\n').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')&&(await p.innerText('.proof dl')).includes(path.basename(file('files'))));
 realInput.push({tool:'local-migration',fixtures:a.map(x=>x.fixture),ok:true,finished:true,seconds:(Date.now()-start)/1000,detail:`${story.length} characters exported; PDF excluded from static site`});await click('Start again');
 }
 await p.setInputFiles('#files',files);await p.waitForSelector('#page');await p.selectOption('#page','1');check('Select HTML',(await p.inputValue('#source')).includes('North archives'));
 await p.fill('#source',data[1].replace('North archives','Edited maps'));await p.fill('.editors label:nth-child(2) textarea','body {color:teal}');await p.evaluate(()=>window.scrollTo(0,0));await fits('.migration .ss-primary');await run();await p.waitForTimeout(450);await size();
 for(const selector of ['.migration .ss-file','.proof .download','.switches',...(mobile?[]:['.proof'])])await fits(selector);
 check('Result title',await p.innerText('.proof h2')==='Edited maps');const report=await p.innerText('.proof dl');check('Report',['archive.css','map.png','key.png','missing.png','<form>'].every(s=>report.includes(s)));
 for(const width of [375,1024]){const btn=p.locator(`[data-width="${width}"]`);if(width===375)await btn.click();else await btn.press('Enter');await p.waitForSelector(`.viewport iframe[style*="width: ${width}px"]`);const frame=p.frameLocator('.viewport iframe');check('Preview '+width,(await frame.locator('h1').innerText())==='Edited maps'&&await frame.locator('img').first().evaluate(async e=>{await e.decode();return e.naturalWidth===768}));}
 const out=await download(p,'Project '+(mobile?'mobile':'desktop'));check('ZIP content',strFromU8(out['index.html']).includes('Map 285')&&!strFromU8(out['index.html']).includes('<form')&&strFromU8(out['styles.css']).includes('teal')&&Buffer.from(out['images/1-map.png']).equals(data[3])&&Buffer.from(out['images/2-key.png']).equals(data[4]));
 await click('Start again');await p.click('#sample');await run();check('Sample report',(await p.innerText('.proof dl')).includes('poster.png'));await click('More options');await p.fill('#source','https://example.org');await p.click('.migration .ss-primary');check('URL rejected',(await p.innerText('.migration [role=alert]')).includes('Live URLs'));await click('Start again');
 if(!mobile){await p.setInputFiles('#folder',dir);await p.waitForSelector('#page');await run();check('Folder mapped',(await p.innerText('.proof dl')).includes('archive.css'));}
 await p.waitForLoadState("networkidle");
 for(const route of ['about','privacy','terms','refund','cookies','pricing','contact']){
 await p.goto(`${url}/${route}/`);await p.waitForLoadState('networkidle');await size();if(route==='pricing'){await click('Yearly');check('Annual billing',(await p.innerText('main')).includes('$80'));await click('Monthly');check('Monthly billing',(await p.innerText('main')).includes('$16'));}
 }
 if(!mobile){await p.fill('#email','qa@example.org');await p.fill('#message',`Verification of local migration support form (${engine}). No reply needed.`);await p.click('.supportForm button');await p.getByText(/Message saved/).waitFor();check('Support submission',true)}
 await p.waitForLoadState("networkidle");
 await p.close();
}
try{await visit(false);if(engine==='chromium')await visit(true)}catch(e){console.error(e);controls.push({name:'Flow',ok:false,detail:e.message.slice(0,140)})}
finally{await b.close();await rm(dir,{recursive:true,force:true})}
console.log('VERIFY_LIVE '+JSON.stringify({controls,downloads,realInput,overflow,consoleErrors,failedRequests}));if(controls.some(c=>!c.ok)||overflow.length||consoleErrors.length||failedRequests.length)process.exitCode=1;
