// Isolated gate: real app assets, HTTP handlers, SQLite and Chrome. No passenger database access.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {once} from 'node:events';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {chromium} from 'playwright-core';
import {LocalStore} from '../dist/local/store.js';
import {advance,modify,applyBatch,settings} from '../dist/app/journey.js';
import {at,onward,change,events,inbound,prediction} from '../dist/fixtures/ndls.js';
import {departures} from '../dist/app/catalog.js';

const dir=await mkdtemp(join(tmpdir(),'fog-passenger-'));
const file=join(dir,'fixture.sqlite');
const db=new LocalStore(file);
db.db.prepare('INSERT INTO scheduler VALUES(1)').run();
const server=spawn(process.execPath,['dist/local/server.js'],{env:{...process.env,PORT:'0',FOG_DB:file},stdio:['ignore','pipe','inherit']});
const report=[], problems=[];
const evidence=process.env.FOG_EVIDENCE_DIR ?? 'evidence/05';
let browser;
try {
  const [chunk]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('server failed to start');})]);
  const url=chunk.toString().match(/http:\/\/127\.0\.0\.1:\d+\//)[0];
  browser=await chromium.launch({channel:'chrome',headless:true});
  for(const width of [390,1280]){
    const mobile=width===390;
    const context=await browser.newContext({viewport:{width,height:mobile?844:900},hasTouch:mobile,isMobile:mobile,reducedMotion:'reduce'});
    const page=await context.newPage();
    page.setDefaultTimeout(7500);
    page.on('pageerror',e=>problems.push(e.message));
    const button=name=>page.getByRole('button',{name,exact:true});
    const heading=name=>page.getByRole('heading',{name,exact:true}).waitFor();
    const open=()=>button('Explore time and walking allowance').click();
    const text=str=>page.getByText(str,{exact:true}).waitFor();
    const shot=async name=>{await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:join(evidence,name+'.png'),fullPage:true});};
    const card=async()=>(await context.request.get(url+'api/card')).json();
    await page.goto(url);
    if(mobile)await button('Try a sample journey').tap();
    else {
      await page.getByText('Enter dated services',{exact:true}).click();
      await page.getByLabel('Onward train',{exact:true}).click();await page.getByPlaceholder('Search trains…').fill('E');await page.getByText('Use “E”').click();
      await button('Assess connection').click();
      await text('Inbound arrives at NDLS but onward departs DLI');
      assert.equal(await page.locator('[aria-invalid="true"]').count(),1);
      await button('Use Train B at NDLS').click();await button('Assess connection').click();
    }
    await heading('Keep the original plan');await text('Alerts off');
    assert.equal(await page.evaluate(()=>document.activeElement.id),'action-heading');
    const id=(await card()).id;
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await button('Enable local test inbox alerts').click();await text('Local test inbox alerts enabled');
    await button('Start replay').click();await text('Replay running');
    const slot=(await db.get(id)).lastTick;
    await advance(db,id,slot+1,'risk');await heading('Prepare the backup now');
    await heading('Check the 19:25 service');
    assert.deepEqual(await page.locator('.legs small').allTextContents(),['Report age 0 min','Report age 1 min']);
    await page.getByText('Why this changed',{exact:true}).click();
    await text('Previously: Keep the original plan at 18:10 IST.');
    await page.getByText('Why this changed',{exact:true}).click();
    const contrast=await page.evaluate(()=>{
      function luminance(rgb){
        const c=rgb.match(/[\d.]+/g).slice(0,3).map(v=>Number(v)/255)
          .map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
        return c[0]*0.2126+c[1]*0.7152+c[2]*0.0722;
      }
      const ratios=[];
      for(const el of document.querySelectorAll('main *')){
        if(!el.checkVisibility() || ![...el.childNodes].some(n=>n.nodeType===3 && n.textContent.trim()))continue;
        let bg=el;
        while(bg && getComputedStyle(bg).backgroundColor==='rgba(0, 0, 0, 0)')bg=bg.parentElement;
        const a=luminance(getComputedStyle(el).color), b=luminance(bg?getComputedStyle(bg).backgroundColor:'rgb(255,255,255)');
        ratios.push((Math.max(a,b)+0.05)/(Math.min(a,b)+0.05));
      }
      return Math.min(...ratios);
    });
    assert.ok(contrast>=4.5,'visible warning card text contrast '+contrast);
    assert.equal(await page.locator('.departure-point').evaluate(el=>getComputedStyle(el).transitionDuration),'0s');
    if(mobile)await shot('phone-warning');
    await page.getByText('Train details and booking links',{exact:true}).click();
    await text('NDLS → DEMO-EAST');await text('2026-12-18');
    assert.match(await page.locator('.backup').innerText(),/Seat availability unknown/);
    assert.equal(await page.getByRole('link',{name:/Open IRCTC booking/}).getAttribute('href'),'https://www.irctc.co.in/');
    assert.equal((await card()).monitored.train,'B');
    if(!mobile)await shot('desktop-backup');
    await advance(db,id,slot+2,'duplicate');await advance(db,id,slot+3,'recovery');await advance(db,id,slot+4,'late');
    await text('Connection restored');await page.getByText('Synthetic timetable · 18:14 IST').waitFor();
    // Include the asynchronous live render receipt before comparing the entire persisted trip.
    for(let n=0;n<50 && !(await db.get(id)).exposures.some(e=>e.version===3);n++)
      await new Promise(resolve=>setTimeout(resolve,40));
    const before=await db.get(id);
    assert.equal(before.exposures.at(-1).version,3);
    await open();await heading('Explore this transfer');
    const extra=page.getByRole('slider',{name:/Extra walking minutes/}),scrub=page.getByRole('slider',{name:/Reports known by/});
    await extra.focus();
    for(let n=0;n<5;n++)await extra.press('ArrowRight');
    await scrub.press('Home');await scrub.press('ArrowRight');
    await heading('Prepare the backup now');await text('9–15 minutes short of the transfer allowance.');
    assert.deepEqual(await page.locator('.time').allTextContents(),['18:32','18:40']);
    assert.equal(await scrub.getAttribute('aria-valuenow'),String(Date.parse('2026-12-18T18:11:00+05:30')));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'scrub');
    const beforePoll=await page.locator('[role=status]').allTextContents();
    await page.waitForResponse(r=>r.url().endsWith('/api/card'));
    assert.equal(await page.evaluate(()=>document.activeElement.id),'scrub');
    assert.deepEqual(await page.locator('[role=status]').allTextContents(),beforePoll);
    if(!mobile)await shot('desktop-preview');
    await button('Back to current status').click();await heading('Keep the original plan');
    await page.waitForFunction(()=>document.activeElement.id==='explore');
    assert.deepEqual(await db.get(id),before);
    await open();
    for(let n=0;n<5;n++)await extra.press('ArrowRight');
    assert.equal(await extra.getAttribute('aria-valuenow'),'5');
    await page.getByRole('checkbox').click();
    assert.equal(await page.getByRole('checkbox').getAttribute('aria-checked'),'true');
    await button('Use this allowance').click();await button('Explore time and walking allowance').waitFor();
    assert.equal((await card()).extraMinutes,5);
    assert.equal(await page.locator('.summary').innerText(),'28 min to change · Allow 17–23 min');
    assert.equal(await page.evaluate(()=>localStorage.getItem('fog-extra-minutes')),'5');
    const after=await db.get(id);
    assert.equal(after.preferenceVersion,2);assert.equal(after.settings.extraMinutes,5);
    assert.equal(after.outbox.length,before.outbox.length);
    // An injected browser wall clock ages the saved report; the simulated railway clock is unchanged.
    await context.setOffline(true);
    await page.addInitScript(()=>{const real=Date.now.bind(Date);Date.now=()=>real()+12*60000;});
    await page.reload();
    await text('Stale saved assessment · offline or refresh unavailable');
    assert.match(await page.locator('.offline').innerText(),/Saved .*IST · 12 min ago/);
    assert.ok((await page.locator('.legs small').allInnerTexts()).every(s=>Number(s.match(/\d+/)[0])>=12));
    assert.equal(await page.locator('article button:enabled').count(),0);
    if(mobile)await shot('phone-offline');
    const separate=await context.newPage();await separate.goto(url);
    await separate.getByText('Connection unavailable. There is no saved assessment for this session.').waitFor();
    assert.equal(await separate.locator('.time').count(),0);await separate.close();
    await context.setOffline(false);await button('Explore time and walking allowance').waitFor();
    const feed=async(clock,observations,unknown=false)=>modify(db,id,row=>{
      if(unknown)row.settings={...settings(row),boarding:'unknown'};
      applyBatch(row,observations,at(clock),'edge-feed');return true;
    });
    await feed('18:23',[]);await heading('Verify the named train');
    await page.getByRole('link',{name:/official train enquiry/}).waitFor();
    await feed('18:24',[change(onward,'departed','18:24')],true);await heading('Did you board?');
    await button('I’m still inbound').click();await heading('Check a later service');
    await feed('18:25',[change(onward,'cancelled','18:25'),...departures.filter(c=>['C','D'].includes(c.train)).map(c=>change(c,'cancelled','18:25'))]);
    await text('Onward cancellation confirmed.');await text('Reliable inbound arrival needed to check reachability.');
    await feed('18:26',[prediction('A-fresh',inbound,'18:32','18:26')]);
    await text('No eligible later departure in the journey search window.');
    await feed('18:27',[{...prediction('B-return',onward,'19:00','18:27'),report:{kind:'change',status:'confirmed',change:'running'}},
      {...prediction('A-absent',inbound,'18:32','18:27'),report:{...events.A2.report,time:null,platform:null}}]);
    await heading('Verify the named train');await text('Train A · Platform unknown');await text('invalid or missing time');
    await page.getByText('Manage journey',{exact:true}).click();await button('End monitoring').click();
    await heading('Journey complete');await page.getByLabel('Transfer duration (optional)').click();await page.getByRole('option',{name:'12–18 minutes'}).click();
    await button('Unknown').click();await text('Reported outcome · unknown');assert.equal((await card()).outcome.durationBand,'12-18');
    await button('New sample journey').click();await heading('Keep the original plan');
    await open();
    await heading('Explore this transfer');
    assert.equal(await page.evaluate(()=>localStorage.getItem('fog-extra-minutes')),'5');
    assert.equal((await card()).extraMinutes,0);
    await button('Try saved +5 min').click();await page.getByText(/Allow 17–23 min/).waitFor();
    await button('Back to current status').click();assert.equal((await card()).extraMinutes,0);
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches));
    assert.ok((await button('Explore time and walking allowance').boundingBox()).height>=44);
    await context.close();
    report.push({viewport:width,entry:mobile?'touch sample':'corrected manual',checked:'warning, backup detail, repeated event, recovery, historical preview, explicit apply, offline reload, expiry, unknown boarding, cancellation, empty backup, voluntary outcome, saved allowance reuse',
      minimumWarningTextContrast:+contrast.toFixed(2),preview:{unchangedEntireRow:true,decision:before.decision.version,preference:before.preferenceVersion,alerts:before.outbox.length},
      applied:{extra:5,preference:after.preferenceVersion,alerts:after.outbox.length},offlineClockAdvanceMinutes:12});
    console.log('PASS',width);
  }
  assert.deepEqual(problems,[]);
  await writeFile(join(evidence,'browser.json'),JSON.stringify({browser:browser.version(),report,pageErrors:problems},null,2)+'\n');
}finally{
  await browser?.close();server.kill();await once(server,'close');db.db.close();await rm(dir,{recursive:true,force:true});
}
