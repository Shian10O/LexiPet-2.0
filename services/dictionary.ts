import { normalizeWord } from './learning';
import { WordAnalysis } from '../types';
import { lexicalEntrySchema, type StructuredLexicalRecord, type LexicalEntry } from './lexical';
import { candidates, licensedLookup, emptyEnglish, emptyChinese } from './communityLicensedLexicon';
export { candidates };
let cachedPos:Record<string,string[]>={},cachedStructured:Record<string,StructuredLexicalRecord>={},cachedSupplement:Record<string,LexicalEntry>={};
let posLoad:Promise<unknown>|undefined,structuredLoad:Promise<unknown>|undefined,suppLoad:Promise<unknown>|undefined;
const loadPos=()=>posLoad ||= fetch('/community-pos.json').then(r=>r.ok?r.json():{}).then((v:unknown)=>{
 if(v&&typeof v==='object'&&'entries' in v&&v.entries&&typeof v.entries==='object')cachedPos=v.entries as Record<string,string[]>;
}).catch(()=>{});
const loadStructured=()=>structuredLoad ||= fetch('/lexical-index.json').then(r=>r.ok?r.json():{}).then((v:unknown)=>{
 if(v&&typeof v==='object'&&!Array.isArray(v))cachedStructured=v as Record<string,StructuredLexicalRecord>;
}).catch(()=>{});
const loadSupplement=()=>suppLoad ||= fetch('/dictionary-supplement.json').then(r=>r.ok?r.json():{}).then((v:unknown)=>{
 const entries=v&&typeof v==='object'&&'entries' in v&&Array.isArray(v.entries)?v.entries:[];
 for(const e of entries){const p=lexicalEntrySchema.safeParse(e);if(p.success)cachedSupplement[p.data.word]=p.data}
}).catch(()=>{});
export const warmDictionary=()=>{void loadPos();void loadStructured();void loadSupplement()};
export function keywordLexicalHints(words:string[]) {
 const nouns=new Set<string>(),properNouns=new Set<string>();
 for(const raw of words) {
  const key=candidates(raw).find(w=>Object.hasOwn(cachedPos,w)||Object.hasOwn(cachedStructured,w));
  if(!key)continue;
  const pos=[...(cachedPos[key]||[]),...(cachedStructured[key]?.senses||[]).map(s=>s.pos)];
  if(pos.includes('noun'))nouns.add(raw.toLowerCase());
  if(pos.some(s=>/proper[ _-]?noun/i.test(s)))properNouns.add(raw.toLowerCase());
 }
 return {nouns,properNouns};
}
export async function quickLookup(word:string) {
 try{
  const response=await fetch('/api/extension/lookup?word='+encodeURIComponent(word)+'&targetLanguage=en',{signal:AbortSignal.timeout(5000)});
  if(response.ok){
   const result=await response.json();
   const entry=lexicalEntrySchema.safeParse(result?.lexical);
   if(entry.success&&typeof result.found==='boolean'&&typeof result.lemma==='string')return result;
  }
 }catch{/* Local cached English structured entries remain available. */}
 await Promise.all([loadStructured(),loadSupplement()]);
 return licensedLookup(normalizeWord(word),emptyEnglish,emptyChinese,cachedStructured,cachedSupplement);
}
export async function analyzeWord(word:string,context:string,_deep=false):Promise<WordAnalysis> {
 const entry=await quickLookup(word);
 return {word:entry.word,definition:entry.definition,phonetic:entry.phonetic,lexical:entry.lexical,englishDefinition:entry.card.englishDefinition,morphology:'',usageNuance:'',relatedWords:[],exampleSentence:context,synonyms:[],antonyms:[]};
}
