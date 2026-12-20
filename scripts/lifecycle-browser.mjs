import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({channel:'chrome', headless:true});
try {
  const page = await browser.newPage({viewport:{width:390,height:844}});
  await page.goto(process.env.FOG_URL ?? 'http://127.0.0.1:4173/');
  await page.getByText('Enter dated services',{exact:true}).click();
  await page.getByLabel('Onward train',{exact:true}).click();await page.getByPlaceholder('Search trains…').fill('E');await page.getByText('Use “E”').click();
  await page.getByRole('button',{name:'Assess connection'}).click();
  await page.getByText('Inbound arrives at NDLS but onward departs DLI').waitFor();
  await page.getByRole('button',{name:'Use Train B at NDLS'}).click();
  await page.getByRole('button',{name:'Assess connection'}).click();
  await page.getByRole('heading',{name:'Keep the original plan'}).waitFor();
  await page.getByRole('button',{name:'Explore time and walking allowance'}).click();
  const slider=page.getByRole('slider',{name:'Extra walking minutes'});
  await slider.focus();
  for(let n=0;n<5;n++)await slider.press('ArrowRight');
  await page.getByRole('button',{name:'Use this allowance'}).click();
  await page.getByText(/Allow 17–23 min/).waitFor();
  await page.getByRole('button',{name:'Start replay'}).click();
  await page.getByRole('heading',{name:'Prepare the backup now'}).waitFor();
  await page.getByText('Train details and booking links',{exact:true}).click();
  await page.getByRole('button',{name:'Monitor backup C'}).click();
  await page.getByRole('heading',{name:'Verify the named train'}).waitFor();
  await page.getByText('Train C · Platform 2').waitFor();
  await page.getByText('Manage journey',{exact:true}).click();
  await page.getByRole('button',{name:'Monitor original'}).click();
  await page.getByText('Train B · Platform 2').waitFor();
  await page.getByRole('button',{name:'End monitoring'}).click();
  await page.getByRole('heading',{name:'Journey complete'}).waitFor();
  await page.getByRole('button',{name:'Unknown',exact:true}).click();
  await page.getByText('Reported outcome · unknown').waitFor();
  await page.reload();
  await page.getByText('Reported outcome · unknown').waitFor();
  assert.equal(await page.getByRole('button',{name:'Start replay'}).count(),0);
  console.log('PASS · terminal correction NDLS/DLI → manual A/B → +5 minutes → monitor C → return to B → end → voluntary unknown → reload');
} finally {
  await browser.close();
}
