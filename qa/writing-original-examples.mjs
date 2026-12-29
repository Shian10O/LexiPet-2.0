import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {createCommunityDemo} from '../server/communityDemo.ts';
import {CommunityVault} from '../server/communityVault.ts';
let calls=0,browser,server;const checks=[];
const samples=[
 ['The Impact of Technology','Small digital tools can make a distant conversation feel close.'],
 ['Benefits of Urban Green Spaces','A shaded bench, a line of trees, and a small garden can change how a neighborhood feels.'],
 ['Value of Lifelong Learning','Learning rarely happens in one uninterrupted leap.']
];
try {
 server=await createCommunityDemo({vault:new CommunityVault({memoryOnly:true}),adapter:async()=>{calls++;throw Error('No real provider permitted')}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({headless:true,executablePath:process.env.LEXIPET_QA_BROWSER||chromium.executablePath(),args:['--disable-background-networking','--no-first-run']});
 for(const [title,first] of samples){
  const ctx=await browser.newContext({viewport:{width:1440,height:1000},locale:'en-US'});
  try{
   await ctx.route('**/*',r=>new URL(r.request().url()).origin===origin?r.continue():r.abort());
   const page=await ctx.newPage();await page.goto(origin);await page.waitForLoadState('domcontentloaded');await page.waitForTimeout(1000);
   const skip=page.getByRole('button',{name:'Skip tutorial',exact:true});if(await skip.isVisible())await skip.click();
   const close=page.getByText('Close',{exact:true}).filter({visible:true}).first();if(await close.count()&&await close.isVisible())await close.click();
   await page.waitForTimeout(800);
   const studio=page.getByText('Studio',{exact:true}).filter({visible:true}).first();
   if(!await studio.count()){console.log('Visible synthetic page', (await page.locator('body').innerText()).slice(0,1800));await page.screenshot({path:'qa/writing-no-studio.png'});}
   await studio.click({timeout:8000});
   await page.getByRole('button',{name:'Writing Clinic',exact:true}).first().click();
   const button=page.getByRole('button',{name:new RegExp(title)}).filter({visible:true}).first();await button.waitFor({timeout:10000});assert.ok((await button.innerText()).includes(first),title+' new original text');await button.click();
   const next=page.getByRole('button',{name:'Start Sentence Practice',exact:true});await next.waitFor({timeout:7000});assert.ok(await next.isEnabled());await next.click();
   await page.waitForTimeout(500);assert.ok((await page.locator('body').innerText()).includes(first),title+' original practice uses selected new sentence');checks.push(title);
   if(checks.length===1)await page.screenshot({path:'qa/17-original-writing-example.png'});
  }finally{await ctx.close()}
 }
 assert.equal(calls,0);
 const result={passed:checks.length,checks,actualBrowser:true,providerCalls:0,originalWritingExamples:true};await fs.writeFile('qa/writing-original-examples-result.json',JSON.stringify(result));console.log(JSON.stringify(result));
}finally{if(browser)await browser.close();if(server)await new Promise(r=>server.close(r))}
