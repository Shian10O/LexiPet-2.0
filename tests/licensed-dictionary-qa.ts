import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createCommunityLicensedLookup } from '../server/communityLicensedLookup';
import { createCommunityDemo } from '../server/communityDemo';
import { CommunityVault } from '../server/communityVault';
import { emptyEnglish,emptyChinese,licensedLookup,verifiedEnglish,verifiedChinese } from '../services/communityLicensedLexicon';
const checks:string[]=[];const pass=(name:string,value:unknown)=>{assert.ok(value,name);checks.push(name)};
const load=createCommunityLicensedLookup();
const en=verifiedEnglish(JSON.parse(fs.readFileSync('public/wordnet-en.json','utf8')));
const zh=verifiedChinese(JSON.parse(fs.readFileSync('public/wiktionary-zh.json','utf8')));
pass('actual source maps populated',Object.keys(en.entries).length>100000&&Object.keys(zh.entries).length>60000);
for(const word of ['hesitant','resilient','fragile','gather','lantern','rival','versatile']){
 const e=load(word);
 pass('actual English '+word,e.found&&e.lexical.senses.length>0&&e.lexical.sources.some(s=>s.name==='Princeton WordNet 3.0')&&e.provenance.wordnet.length>0);
 pass('same original lexical card '+word,e.card.englishDefinition?.length>0&&e.card.word===e.lemma);
}
const gather=load('gather'),hesitant=load('hesitant'),missing=load('zzunrecognizedsyntheticwordzz');
pass('real bilingual gather sourced without AI',gather.lexical.chineseDefinition&&gather.provenance.chinese.length&&gather.lexical.sources.some(x=>x.url.startsWith('https://zh.wiktionary.org/wiki/')));
pass('ranked compact preview retains longer detailed senses',gather.card.englishDefinition.split('\n').length===6&&gather.lexical.senses.length>6&&gather.card.englishDefinition.includes(gather.lexical.senses[0].definition));
pass('English and Chinese source identities remain distinct',gather.lexical.sources.some(x=>x.license==='WordNet 3.0')&&gather.lexical.sources.some(x=>x.license==='CC BY-SA 4.0'));
pass('honest missed Chinese and IPA on hesitant',hesitant.found&&!hesitant.lexical.chineseDefinition&&!hesitant.lexical.ipa);
pass('unknown does not fabricate meanings pronunciation and allows collection',!missing.found&&!missing.lexical.senses.length&&!missing.lexical.chineseDefinition&&!missing.lexical.ipa&&/still collect/i.test(missing.definition));
const supplemental=load('incentivize');
pass('retains bilingual reviewed Wiktionary supplement',supplemental.found&&supplemental.lexical.chineseDefinition&&supplemental.lexical.sources.some(x=>x.url.startsWith('https://en.wiktionary.org/')));
const bad=licensedLookup('unknown',verifiedEnglish({schemaVersion:'wrong',entries:{unknown:{senses:[{definition:'invented'}]}}}),verifiedChinese({license:'wrong'}));
pass('invalid dataset metadata fails closed',!bad.found&&!bad.lexical.senses.length);
const wrong=licensedLookup('constructor',emptyEnglish,emptyChinese);
pass('prototype property is not a lexical entry',!wrong.found);
let providerCalls=0;const server=await createCommunityDemo({vault:new CommunityVault({memoryOnly:true}),adapter:async()=>{providerCalls++;throw Error('provider not permitted')}});
try {
 await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve)});
 const address=server.address();assert.ok(address&&typeof address!=='string');const base='http://127.0.0.1:'+address.port;
 const get=async(w:string)=>{const r=await fetch(base+'/api/extension/lookup?word='+encodeURIComponent(w));assert.equal(r.status,200);return r.json()};
 const h=await (await fetch(base+'/healthz')).json();pass('actual server has no configured AI',h.ok&&!h.aiEnabled);
 const a=await get('gather'),b=await get('hesitant'),c=await get('zzunrecognizedsyntheticwordzz');
 pass('web and extension route exposes actual bilingual card and source',a.found&&a.card.chineseDefinition===gather.card.chineseDefinition&&a.card.englishDefinition===gather.card.englishDefinition&&a.provenance.chinese.length>0);
 pass('real route preserves English-only and missing status',b.found&&!b.card.chineseDefinition&&!c.found&&/still collect/i.test(c.definition));
 pass('all dictionary queries triggered zero provider calls',providerCalls===0);
}finally{await new Promise<void>(resolve=>server.close(()=>resolve()))}
const r={passed:checks.length,checks,providerCalls,wordNet:Object.keys(en.entries).length,chinese:Object.keys(zh.entries).length,trueSources:true,actualLoopback:true,noEcdict:!fs.existsSync('public/dictionary.json')};assert.ok(r.noEcdict);fs.writeFileSync('qa/licensed-dictionary-result.json',JSON.stringify(r,null,2));console.log(JSON.stringify(r));
