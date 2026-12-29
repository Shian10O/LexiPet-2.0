import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {createCommunityDemo} from '../server/communityDemo.ts';
import {CommunityVault} from '../server/communityVault.ts';
const origin='http://127.0.0.1:4240',qa=path.resolve('qa'),extension=path.resolve('.local/public-extension'),profile=path.join(qa,'profile-'+Date.now());
const browserBinary=process.env.LEXIPET_QA_BROWSER || chromium.executablePath();
let context,server,providerCalls=0,blocked=0;const checks=[];
const pass=(name,condition)=>{assert.ok(condition,name);checks.push(name);console.log('PASS',name)};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function screenshot(page,name){await page.screenshot({path:path.join(qa,name),animations:'disabled'});}
async function button(page,name){const x=page.getByRole('button',{name,exact:true}).filter({visible:true}).first();await x.waitFor({timeout:10000});return x;}
async function clickClosed(page,selector){
 const cdp=await context.newCDPSession(page);const {root}=await cdp.send('DOM.getDocument',{depth:-1,pierce:true});
 const scan=n=>{if(n.attributes?.includes('lexipet-forage-root'))return n;for(const x of [...(n.children||[]),...(n.shadowRoots||[])]){const y=scan(x);if(y)return y;}};
 const host=scan(root);assert.ok(host?.shadowRoots?.length,'actual closed extension card');const sr=host.shadowRoots[0];
 const {nodeId}=await cdp.send('DOM.querySelector',{nodeId:sr.nodeId,selector});assert.ok(nodeId,'real control '+selector);
 await cdp.send('DOM.scrollIntoViewIfNeeded',{nodeId}).catch(()=>{});const {model}=await cdp.send('DOM.getBoxModel',{nodeId});const q=model.content;const x=(q[0]+q[4])/2,y=(q[1]+q[5])/2;
 await page.mouse.click(x,y);await cdp.detach();
}
async function shadowText(page){const cdp=await context.newCDPSession(page);const {root}=await cdp.send('DOM.getDocument',{depth:-1,pierce:true});let sr;const find=n=>{if(n.attributes?.includes('lexipet-forage-root'))sr=n.shadowRoots?.[0];for(const c of [...(n.children||[]),...(n.shadowRoots||[])])find(c)};find(root);if(!sr){await cdp.detach();return '';}const {outerHTML}=await cdp.send('DOM.getOuterHTML',{nodeId:sr.nodeId});await cdp.detach();return outerHTML;}
async function reading(word){const page=await context.newPage();await page.goto('https://reader.lexi.invalid.test/'+word);await page.locator('#target').dblclick();await page.locator('#lexipet-forage-root').waitFor({timeout:15000});await wait(1800);return page;}
try{
 const vaultDir=path.join(qa,"credential-fixture-"+Date.now()); const vault=new CommunityVault({directory:vaultDir});server=await createCommunityDemo({vault,staticDir:path.resolve('dist-demo'),adapter:async(config,plan)=>{providerCalls++;assert.equal(config.key,'fixture-key-never-valid-anywhere');if(plan.input?.targetWord==='fragile')throw Error('synthetic failure');return plan.featureId==='insight.roots'?'1. Root\n2. Core: Synthetic verified coaching note 901.':plan.featureId==='insight.combined'?'1. Root\n2. Context\n3. Usage\n4. Background: Synthetic verified coaching note 901.':'Synthetic verified coaching note 901.';}});
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(4240,'127.0.0.1',resolve)});
 context=await chromium.launchPersistentContext(profile,{executablePath:browserBinary,headless:true,args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--disable-background-networking','--disable-sync','--no-first-run','--no-default-browser-check'],viewport:{width:1440,height:1000},locale:'en-US'});
 await context.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin===origin)return route.continue();if(url.hostname==='reader.lexi.invalid.test'){const word=['hesitant','resilient','fragile','gather','zzunrecognizedsyntheticwordzz'].includes(url.pathname.slice(1))?url.pathname.slice(1):'hesitant';return route.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="en"><head><title>Synthetic reading sample</title><style>body{font:22px system-ui;padding:70px 120px;line-height:1.6;background:#f9fafc;color:#283346}article{max-width:850px}</style></head><body><article><h1>Morning reading</h1><p>${word==='gather'?'Neighbors <span id="target">gather</span> at the community hall each Friday.':word==='fragile'?'She carefully wrapped the <span id="target">fragile</span> vase.':word==='resilient'?'The <span id="target">resilient</span> team recovered after a setback.':word==='zzunrecognizedsyntheticwordzz'?'In this fictional exercise, <span id="target">zzunrecognizedsyntheticwordzz</span> is a made-up label.':'The <span id="target">hesitant</span> student paused before answering the question.'}</p><p>This is an invented example for local product testing.</p></article></body></html>`});}blocked++;await route.abort();});
 const worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:15000});pass('actual MV3 service worker loaded',worker.url().startsWith('chrome-extension://'));
 const page=context.pages()[0]||await context.newPage();await page.goto(origin);await page.waitForLoadState('domcontentloaded');await wait(1700);
 const skip=page.getByRole('button',{name:'Skip tutorial',exact:true});if(await skip.isVisible()){await screenshot(page,'01-tutorial.png');await skip.click();} const closeWalkthrough=page.getByText("Close",{exact:true}).filter({visible:true}).first();if(await closeWalkthrough.count()&&await closeWalkthrough.isVisible())await closeWalkthrough.click();
 await wait(800);const connect=await button(page,'Connect extension');await connect.click();await page.getByRole('status').filter({hasText:/^Connected\b/i}).first().waitFor({timeout:10000});pass('real explicit extension connection',true);await screenshot(page,'02-forage-connected.png');
 let article=await reading('hesitant');pass('actual extension dictionary card, no key',await article.locator('#lexipet-forage-root').isVisible());await screenshot(article,'03-extension-no-key.png');pass('no AI provider called during lookup or collection',providerCalls===0);
 await page.bringToFront();await (await button(page,'Saved collections')).click();await page.getByText('hesitant',{exact:true}).first().waitFor({timeout:12000});pass('real extension selected word visible in app collection',true);await screenshot(page,'04-saved-collection.png');
 const beforeEvents=await page.evaluate(()=>{try{return JSON.parse(localStorage.getItem('lexipet_events')||'[]').length}catch{return 0}});
 await (await button(page,'Start Feeding')).click();await wait(450);
 await screenshot(page,'11-feeding-no-key.png');
 const missing=page.getByRole('textbox',{name:/Missing word/i}).first();if(await missing.count()&&await missing.isVisible()){await missing.focus();await missing.pressSequentially('hesitant',{delay:50});await wait(350);}
 const rewriteInstead=page.getByRole('button',{name:'Rewrite instead',exact:true}).filter({visible:true}).first();if(await rewriteInstead.count()&&await rewriteInstead.isVisible())await rewriteInstead.click();
 const yourRewrite=page.getByRole('textbox',{name:'Your rewrite',exact:true}).filter({visible:true}).first();await yourRewrite.waitFor({timeout:9000});await yourRewrite.fill('The student hesitated before responding to the question.');await screenshot(page,'11b-feeding-local-rewrite.png');
 await page.getByRole('button',{name:/Finish Rewrite/i}).filter({visible:true}).first().click();await wait(300);const save=page.getByRole('button',{name:'Save & Continue',exact:true}).filter({visible:true}).first();if(await save.count()&&await save.isVisible())await save.click();
 await wait(500);const afterEvents=await page.evaluate(()=>{try{return JSON.parse(localStorage.getItem('lexipet_events')||'[]').length}catch{return 0}});pass('no-key actual word and rewrite saved new learning evidence without provider',providerCalls===0&&afterEvents>beforeEvents);await wait(450);await screenshot(page,'11c-feeding-local-complete.png');
 const digestion0=page.locator('nav').getByRole('button',{name:/Digestion/i}).filter({visible:true}).first();await digestion0.click();await wait(450);await screenshot(page,'12-digestion-no-key.png');pass('actual Digestion after local learning',await page.locator('main').count()>0);

 await (await button(page,'Settings')).click();await page.getByText('Not configured',{exact:true}).waitFor({timeout:8000});pass('default no API key status',true);await screenshot(page,'05-settings-no-key.png');
 await page.getByLabel('Provider',{exact:true}).selectOption('openai');await page.getByLabel('Model ID',{exact:true}).fill('gpt-4o-mini');await page.locator('input[name="community-api-key"]').fill('fixture-key-never-valid-anywhere');const rem=page.getByLabel('Remember securely when supported by this device',{exact:true});if(await rem.count() && await rem.isEnabled())await rem.setChecked(true);await (await button(page,'Save API Key')).click();await page.getByText('Configured locally',{exact:true}).waitFor({timeout:10000});pass('UI configuration succeeded locally',true);pass('password field cleared',await page.locator('input[name="community-api-key"]').inputValue()==='');pass('save key did not call provider',providerCalls===0);if(vault.status().persistence==='windows-protected'){const file=await fsp.readFile(vault.file,'utf8');pass('actual settings-created encrypted vault has no plaintext',!file.includes('fixture-key-never-valid-anywhere'));const reopened=new CommunityVault({directory:vaultDir});await reopened.initialize();pass('actual fake key survives fresh vault instance',reopened.forRequest()?.key==='fixture-key-never-valid-anywhere');}else console.log('NOTE current host secure store unavailable, session-only');await screenshot(page,'06-settings-configured.png');await wait(1300);
 const article2=await reading('resilient');await screenshot(article2,'07-extension-configured.png');await clickClosed(article2,'[data-ai-feature]');for(let i=0;i<30 && providerCalls<1;i++)await wait(300);pass('real extension explicit AI button used scoped local adapter',providerCalls===1);for(let i=0;i<30 && !(await shadowText(article2)).includes('Synthetic verified coaching note 901.');i++)await wait(250);pass('AI result rendered in real extension card',/Synthetic verified coaching note 901\./.test(await shadowText(article2)));await screenshot(article2,'08-extension-ai-result.png');
 const article3=await reading('fragile');await clickClosed(article3,'[data-ai-feature]');for(let i=0;i<30 && providerCalls<2;i++)await wait(300);pass('synthetic provider failure reached only on click',providerCalls===2);await wait(700);pass('real failure state preserves work',/AI request failed|invalid answer|work is still here/i.test(await shadowText(article3)));await screenshot(article3,'09-extension-ai-failure.png');
 await page.bringToFront();await (await button(page,'Remove key')).click();await page.getByText('Not configured',{exact:true}).waitFor({timeout:10000});pass('remove API key through actual UI',true);pass('removal clears actual vault credentials',!vault.forRequest());await screenshot(page,'10-settings-removed.png');
 await page.reload();await wait(1000);pass('no key text in page or browser storage',!(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage))+JSON.stringify(Object.entries(sessionStorage)))).includes('fixture-key-never-valid-anywhere'));
 const bilingual=await reading('gather');
 const before=await shadowText(bilingual);
 pass('licensed Chinese entry available with original concealed control',/aria-expanded="false"/.test(before)&&/<span class="chinese-text concealed"[^>]*>[^<]*[\u3400-\u9fff]/.test(before));
 await clickClosed(bilingual,'.reveal');await wait(200);
 pass('original Chinese blur reveals sourced translation',/aria-expanded="true"/.test(await shadowText(bilingual)));
 await screenshot(bilingual,'13-licensed-bilingual.png');
 const unknown=await reading('zzunrecognizedsyntheticwordzz');
 pass('unknown word honest uncertain requires explicit consent',/Save anyway/.test(await shadowText(unknown)));
 await clickClosed(unknown,'.save');await wait(700);
 pass('unknown word explicitly saved in extension',!/Save anyway/.test(await shadowText(unknown))&&/Saved contexts/.test(await shadowText(unknown)));
 await screenshot(unknown,'14-licensed-unknown-saved.png');
 await page.bringToFront();
 const forage=page.locator('nav').getByRole('button',{name:/Forage/i}).filter({visible:true}).first();
 if(await forage.count())await forage.click();
 const collection=page.getByRole('button',{name:'Saved collections',exact:true}).filter({visible:true}).first();if(await collection.count()&&await collection.isVisible())await collection.click();
 await page.getByText('zzunrecognizedsyntheticwordzz',{exact:true}).first().waitFor({timeout:12000});
 pass('actual unknown word appears in local app collection without AI',providerCalls===2);
 await screenshot(page,'15-licensed-unknown-collection.png');
 const card=page.getByText('zzunrecognizedsyntheticwordzz',{exact:true}).first().locator('xpath=ancestor::div[.//button[normalize-space()="Start Feeding"]][1]');
 const unknownStart=card.getByRole('button',{name:'Start Feeding',exact:true}).first();
 await unknownStart.click();await wait(500);
 const unknownInput=page.getByRole('textbox',{name:/Missing word/i}).first();
 await unknownInput.waitFor({timeout:9000});await unknownInput.focus();await unknownInput.pressSequentially('zzunrecognizedsyntheticwordzz',{delay:25});await wait(450);
 pass('actual explicitly collected unknown word reaches original Feeding typing',providerCalls===2);
 await screenshot(page,'16-licensed-unknown-feeding.png');
 
 await fsp.writeFile(path.join(qa,'browser-result.json'),JSON.stringify({passed:checks.length,checks,providerCalls,blockedExternal:blocked,synthetic:true,actualBrowser:'Chromium-1208 isolated profile',realAPI:false},null,2));console.log('QA_COMPLETE',checks.length);
}catch(e){console.log('QA_STOP',String(e?.message||e).slice(0,450));try{const page=context?.pages()?.[0];if(page){await screenshot(page,'failure-state.png');console.log((await page.locator('body').innerText()).slice(0,1800));}}catch{};await fsp.writeFile(path.join(qa,'browser-result.json'),JSON.stringify({passed:checks.length,checks,providerCalls,blockedExternal:blocked,synthetic:true,failure:String(e?.message||e).slice(0,400)},null,2));process.exitCode=1;}
finally{if(context)await context.close();if(server)await new Promise(r=>server.close(r));}
