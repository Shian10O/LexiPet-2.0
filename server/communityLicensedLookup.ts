import fs from 'node:fs';
import path from 'node:path';
import { lexicalEntrySchema, type LexicalEntry, type StructuredLexicalRecord } from '../services/lexical';
import { verifiedEnglish,verifiedChinese,licensedLookup } from '../services/communityLicensedLexicon';
const read=(name:string):unknown=>{try{return JSON.parse(fs.readFileSync(name,'utf8'))}catch{return undefined}};
export function createCommunityLicensedLookup(dir=path.resolve('public')) {
 const en=verifiedEnglish(read(path.join(dir,'wordnet-en.json'))),zh=verifiedChinese(read(path.join(dir,'wiktionary-zh.json')));
 const raw=read(path.join(dir,'lexical-index.json'));
 const structured=(raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}) as Record<string,StructuredLexicalRecord>;
 const supplement:Record<string,LexicalEntry>=Object.create(null),s=read(path.join(dir,'dictionary-supplement.json')) as {entries?:unknown[]}|undefined;
 for(const v of Array.isArray(s?.entries)?s.entries:[]){const p=lexicalEntrySchema.safeParse(v);if(p.success)supplement[p.data.word]=p.data}
 return (word:string)=>licensedLookup(word,en,zh,structured,supplement);
}
