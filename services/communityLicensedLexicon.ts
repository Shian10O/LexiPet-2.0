import { normalizeWord } from './learning';
import { lexicalCore, lexicalView, type LexicalEntry, type StructuredLexicalRecord, type LexicalSource } from './lexical';
export interface EnglishSense {pos:string; definition:string; source:{synset:string;file:string}}
export interface ChineseSense {pos:string; definition:string;source:{file:string;record:number;sense:number;gloss:number}}
export interface ChineseIPA {value:string;source:{file:string;record:number;sound:number}}
export interface EnglishWord {senses:EnglishSense[]}
export interface ChineseWord {page:string;senses:ChineseSense[];ipa?:ChineseIPA[]}
export interface WordNetData {schemaVersion:'lexipet-wordnet-v1';license:'WordNet-3.0'; entries:Record<string,EnglishWord>}
export interface ChineseData {schemaVersion:'lexipet-zhwiktionary-v1';license:'CC-BY-SA-4.0';entries:Record<string,ChineseWord>}
export const emptyEnglish:WordNetData={schemaVersion:'lexipet-wordnet-v1',license:'WordNet-3.0',entries:{}};
export const emptyChinese:ChineseData={schemaVersion:'lexipet-zhwiktionary-v1',license:'CC-BY-SA-4.0',entries:{}};
const own=<T>(obj:Record<string,T>,key:string)=>Object.prototype.hasOwnProperty.call(obj,key)?obj[key]:undefined;
const text=(v:unknown,max=1800)=>typeof v==='string'?v.replace(/[\u0000-\u001f]/g,' ').trim().slice(0,max):'';
const wordnetSource:LexicalSource={name:'Princeton WordNet 3.0',url:'https://wordnet.princeton.edu/license-and-commercial-use',license:'WordNet 3.0'};
const wikiSource=(w:string,record?:ChineseWord):LexicalSource=>{
 let url='https://zh.wiktionary.org/wiki/'+encodeURIComponent(w);
 try{const p=new URL(record?.page||url);if(p.protocol==='https:'&&p.hostname==='zh.wiktionary.org'&&p.pathname.startsWith('/wiki/')) url=p.toString()}catch{}
 return {name:'Wiktionary contributors (Chinese edition)',url,license:'CC BY-SA 4.0'};
};
export function verifiedEnglish(v:unknown):WordNetData{
 const d=v as WordNetData; return d?.schemaVersion==='lexipet-wordnet-v1'&&d.license==='WordNet-3.0'&&d.entries&&typeof d.entries==='object'&&!Array.isArray(d.entries)?d:emptyEnglish;
}
export function verifiedChinese(v:unknown):ChineseData {
 const d=v as ChineseData;return d?.schemaVersion==='lexipet-zhwiktionary-v1'&&d.license==='CC-BY-SA-4.0'&&d.entries&&typeof d.entries==='object'&&!Array.isArray(d.entries)?d:emptyChinese;
}
export function candidates(word: string) {
  const w = normalizeWord(word);
  const forms = [w];
  if (w.endsWith("ies")) forms.push(w.slice(0, -3) + "y");
  if (w.endsWith("es")) forms.push(w.slice(0, -2));
  if (w.endsWith("s")) forms.push(w.slice(0, -1));
  for (const suffix of ["ing", "ed"])
    if (w.endsWith(suffix)) {
      const base = w.slice(0, -suffix.length);
      forms.push(base, base + "e");
      if (base.at(-1) === base.at(-2)) forms.push(base.slice(0, -1));
      if (suffix === "ed" && base.endsWith("i"))
        forms.push(base.slice(0, -1) + "y");
    }
  const irregular: Record<string, string> = {
    went: "go",
    gone: "go",
    was: "be",
    were: "be",
    been: "be",
    had: "have",
    did: "do",
    done: "do",
    saw: "see",
    seen: "see",
    took: "take",
    taken: "take",
    wrote: "write",
    written: "write",
    children: "child",
    men: "man",
    women: "woman",
    better: "good",
    best: "good",
  };
  if (irregular[w]) forms.push(irregular[w]);
  return [...new Set(forms)];
}

/** Local source-specific lookup, no ECDICT data, no generated translation, no network. */
export function licensedLookup(input:string,en:WordNetData,zh:ChineseData,structured:Record<string,StructuredLexicalRecord>={},supplements:Record<string,LexicalEntry>={}) {
 const word=normalizeWord(input), forms=candidates(word);
 const matches=(w:string)=>own(en.entries,w)||own(zh.entries,w)||own(structured,w)||own(supplements,w);
 const lemma=forms.find(matches)||word;
 const wn=own(en.entries,lemma),cn=own(zh.entries,lemma),alt=own(structured,lemma),supp=own(supplements,lemma);
 const base=lexicalCore(lemma,undefined,alt);
 const english=Array.isArray(wn?.senses)?wn!.senses.filter(s=>text(s?.definition)&&text(s?.source?.synset,30)&&text(s?.source?.file,40)).map(s=>({pos:text(s.pos,40),definition:text(s.definition),source:s.source})).slice(0,24):[];
 const chinese=Array.isArray(cn?.senses)?cn!.senses.filter(s=>text(s?.definition)&&s?.source&&text(s.source.file,180)).map(s=>({pos:text(s.pos,40),definition:text(s.definition),source:s.source})).slice(0,24):[];
 const ipa=Array.isArray(cn?.ipa)?cn!.ipa.find(v=>text(v?.value,200)&&text(v?.source?.file,180)):undefined;
 const fromWiki=!!(chinese.length||ipa);
 const senses=english.length?english.map(s=>({pos:s.pos,definition:s.definition})):base.senses.length?base.senses:supp?.senses||[];
 const translation=chinese.length? [...new Set(chinese.map(x=>x.definition))].join('\n'):supp?.chineseDefinition||'';
 const sources:LexicalSource[]=[...(english.length?[wordnetSource]:[]),...base.sources,...(fromWiki?[wikiSource(lemma,cn)]:[]),...(supp?.sources||[])];
 const unique=sources.filter((s,i)=>sources.findIndex(t=>s.name===t.name&&s.url===t.url&&s.license===t.license)===i);
 const lexical:LexicalEntry={...base,word,lemma,senses,ipa:base.ipa||text(ipa?.value,200)||supp?.ipa||'',chineseDefinition:translation,sources:unique};
 const fullCard=lexicalView(lexical),found=!!(senses.length||translation);
 // Keep the old compact extension card legible, with the source-ranked first six
 // preview definitions. Full matched lexical senses remain in the detailed entry.
 const card={...fullCard,englishDefinition:fullCard.englishDefinition.split('\n').slice(0,6).join('\n')};
 return {word,lemma,definition:translation||card.englishDefinition||'Not found in the local dictionary. You can still collect it and add your own definition.',phonetic:lexical.ipa,englishDefinition:card.englishDefinition,found,lexical,card,provenance:{wordnet:english.map(s=>s.source),chinese:chinese.map(s=>s.source),ipa:ipa?.source||null}};
}
