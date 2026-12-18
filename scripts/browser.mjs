import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';
const browser = await chromium.launch({channel:'chrome',headless:true});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(process.env.FOG_URL ?? 'http://127.0.0.1:4173/');
  await page.getByRole('button',{name:'Try a sample journey'}).click();
  const readings = [];
  async function read(clock, action, version, ageA, ageB, bTime) {
    await page.getByText('Synthetic timetable · ' + clock + ' IST').waitFor({timeout:95000});
    assert.equal(await page.getByRole('heading',{name:action,exact:true,level:1}).count(),1);
    assert.equal(await page.locator('.tag').innerText().then(t=>t.toLowerCase()),'demo journey');
    const versionText = await page.locator('footer span').last().innerText();
    assert.ok(versionText.startsWith('Decision v' + version + ' · '));
    const ages = await page.locator('.legs small').allInnerTexts();
    assert.deepEqual(ages,['Report age ' + ageA + ' min','Report age ' + ageB + ' min']);
    const times = await page.locator('.time').allInnerTexts();
    assert.deepEqual(times,[clock === '18:10' ? '18:12' : '18:32',bTime]);
    readings.push({clock,action,versionText,ages,times});
  }
  await read('18:10','Keep the original plan',1,0,0,'18:40');
  assert.equal(await page.locator('.controls > span').innerText(),'Alerts off');
  const id = await page.locator('details code').textContent();
  await page.getByRole('button',{name:/^Enable .* alerts$/}).click();
  await page.getByText(/alerts enabled$/).waitFor();
  await page.getByRole('button',{name:'Start replay'}).click();
  await read('18:11','Prepare the backup now',2,0,1,'18:40');
  assert.match(await page.locator('aside').innerText(),/Check the 19:25 service/);
  assert.match(await page.locator('aside').innerText(),/Seat availability unknown/);
  if (process.env.FOG_SCREENSHOT) await page.screenshot({path:process.env.FOG_SCREENSHOT,fullPage:true});
  await read('18:12','Prepare the backup now',2,1,2,'18:40');
  await read('18:13','Keep the original plan',3,2,0,'19:00');
  await page.reload();
  await page.getByText('Replay complete').waitFor();
  console.log(JSON.stringify({id,readings,reload:'Replay complete'},null,2));
} finally {await browser.close();}
