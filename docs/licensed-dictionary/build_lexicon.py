#!/usr/bin/env python3
"""Source-first independent EN/ZH lexical bundle; no network or other dictionaries."""
import argparse, collections, hashlib, json, re, tarfile, unicodedata
from pathlib import Path
from urllib.parse import quote

SOURCES = {
    'WordNet-3.0.tar.gz': ('https://wordnetcode.princeton.edu/3.0/WordNet-3.0.tar.gz', '640db279c949a88f61f851dd54ebbb22d003f8b90b85267042ef85a3781d3a52'),
    'zhwiktionary-traditional.jsonl': ('https://kaikki.org/zhwiktionary/%E8%8B%B1%E8%AA%9E/kaikki.org-dictionary-%E8%8B%B1%E8%AA%9E.jsonl', '6df5432e5eb8d1aa6d2c26d3aaaa11f4115974024c57c0be06ba75b566c7248c'),
    'zhwiktionary-simplified.jsonl': ('https://kaikki.org/zhwiktionary/%E8%8B%B1%E8%AF%AD/kaikki.org-dictionary-%E8%8B%B1%E8%AF%AD.jsonl', '812dff557e0fe527da4eee828205abccb19d51b6dfbfd3f8e39fa460d883c59b'),
    'CC-BY-SA-4.0.txt': ('https://creativecommons.org/licenses/by-sa/4.0/legalcode.txt', '28a9529c7d0bb4dc51f4bf5c116a3d16ef247a052f7591466768ddf563fd1cf5'),
}
WORDNET_LICENSE_URL='https://wordnet.princeton.edu/license-and-commercial-use'
KAIKKI_LICENSE_URL='https://kaikki.org/zhwiktionary/#Copyright_and_license'
CC_LICENSE_URL='https://creativecommons.org/licenses/by-sa/4.0/'
HEADWORD=re.compile(r"[A-Za-z][A-Za-z0-9'-]*(?: [A-Za-z0-9][A-Za-z0-9'-]*)*")
HAN=re.compile(r'[\u3400-\u4dbf\u4e00-\u9fff\U00020000-\U0002fa1f]')
POS_WN={'n':'noun','v':'verb','a':'adjective','s':'adjective','r':'adverb'}
POS_ZH={'noun':'noun','verb':'verb','adj':'adjective','adv':'adverb','unknown':'unknown','phrase':'phrase','prep_phrase':'prepositional phrase','name':'proper noun','abbrev':'abbreviation','intj':'interjection','num':'numeral','det':'determiner','prep':'preposition','pron':'pronoun','conj':'conjunction','particle':'particle','article':'article','contraction':'contraction','proverb':'proverb','postp':'postposition','classifier':'classifier','prefix':'prefix','suffix':'suffix','infix':'infix','interfix':'interfix','symbol':'symbol','char':'character','punct':'punctuation'}
PANEL='be have do make get go take give find think know see say use work play read write walk run eat learn friend house water time book school apple good bad big small happy sad hesitant resilient fragile gather lantern rival versatile'.split()

def sha(p):
    h=hashlib.sha256()
    with p.open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def normalize(word):
    if not isinstance(word,str):return None
    word=unicodedata.normalize('NFKC',word).replace('’',"'").replace('_',' ')
    word=' '.join(word.split())
    return word.lower() if len(word)<=80 and HEADWORD.fullmatch(word) else None

def dump(p,value):
    with p.open('w',encoding='utf-8',newline='\n') as out: json.dump(value,out,ensure_ascii=False,separators=(',',':'),sort_keys=True);out.write('\n')

def source_manifest(raw):
    metadata={}
    for name,(url,expected) in SOURCES.items():
        p=raw/name
        actual=sha(p)
        if actual!=expected:raise ValueError(f'Unverified {name}: SHA mismatch')
        metadata[name]={'url':url,'sha256':actual,'bytes':p.stat().st_size}
    return metadata

def build_wordnet(raw,out,metadata):
    entries=collections.defaultdict(list); metrics=collections.Counter(); rank={}; pos_file={'1':'data.noun','2':'data.verb','3':'data.adj','4':'data.adv','5':'data.adj'}
    with tarfile.open(raw/'WordNet-3.0.tar.gz','r:gz') as t:
        read=lambda name:t.extractfile('WordNet-3.0/'+name).read()
        license_bytes=read('LICENSE'); license_text=license_bytes.decode('ascii')
        if 'WordNet 3.0 Copyright 2006 by Princeton University' not in license_text:raise ValueError('WordNet 3.0 license not found')
        (out/'WORDNET-LICENSE.txt').write_bytes(license_bytes)
        for line in read('dict/index.sense').decode('ascii').splitlines():
            parts=line.split()
            if len(parts)!=4:raise ValueError('Malformed sense rank index')
            sense_key,offset,sense_no,tag_count=parts
            lemma,sep,rest=sense_key.partition('%'); key=normalize(lemma)
            if not sep or rest[0] not in pos_file:raise ValueError('Invalid WordNet sense key')
            if key:
                marker=(key,pos_file[rest[0]],offset); value=(-int(tag_count),int(sense_no))
                rank[marker]=min(rank.get(marker,value),value)
        metrics['source_rank_rows']=len(rank)
        for file in ['noun','verb','adj','adv']:
            records={}
            for line in read('dict/data.'+file).decode('ascii').splitlines():
                if not line or line[0].isspace():continue
                fields,sep,gloss=line.partition('|')
                if not sep:raise ValueError('Missing synset gloss separator')
                a=fields.split(); offset,ss_type=a[0],a[2]
                if not re.fullmatch(r'\d{8}',offset) or ss_type not in POS_WN:raise ValueError('Invalid WordNet synset')
                # WordNet gloss convention: definition followed by quoted usage examples separated by semicolons.
                # Preserve original definition exactly, excluding the quoted-example suffix; no generated examples.
                definition=re.split(r';\s+"',gloss.strip(),maxsplit=1)[0].strip()
                if not definition:raise ValueError('Empty definition')
                metrics['synsets']+=1
                metrics['quoted_example_suffixes_removed']+=definition!=gloss.strip()
                records[offset]={'pos':POS_WN[ss_type],'definition':definition,'source':{'synset':offset+'-'+ss_type,'file':'data.'+file}}
            for line in read('dict/index.'+file).decode('ascii').splitlines():
                if not line or line[0].isspace():continue
                a=line.split(); lemma=a[0]; n=int(a[2]); p_count=int(a[3]); offsets=a[6+p_count:]
                if len(offsets)!=n:raise ValueError('Index/synset count mismatch')
                key=normalize(lemma)
                if not key:metrics['index_rows_omitted_non_latin_or_length']+=1;continue
                metrics['index_rows_retained']+=1
                for offset in offsets:entries[key].append(records[offset])
    result={}
    for k,v in sorted(entries.items()):
        unique=list({(s['source']['file'],s['source']['synset']):s for s in v}.values())
        def sense_order(s):
            marker=(k,s['source']['file'],s['source']['synset'].split('-')[0]); return rank.get(marker,(0,999999))
        # Stable cross-POS order by original sense index tagged-corpus count, then sense number; ties retain index order.
        # This is WordNet historical tagged-corpus evidence, not present-day frequency or contextual disambiguation.
        metrics['ranked_senses']+=sum((k,s['source']['file'],s['source']['synset'].split('-')[0]) in rank for s in unique)
        result[k]={'senses':sorted(unique,key=sense_order)}
    dump(out/'wordnet-en.json',{'schemaVersion':'lexipet-wordnet-v1','license':'WordNet-3.0','licenseUrl':WORDNET_LICENSE_URL,'licenseText':license_text,'source':metadata['WordNet-3.0.tar.gz'],'changes':'Selected Latin-script headwords/phrases, normalized lowercase lookup keys, stable cross-POS order by original index.sense tagged-corpus count (descending) and sense number (ascending), then original index order; not modern frequency or context ranking; excluded quoted examples, retained original definitions + synset IDs; no IPA or Chinese added.','entries':result})
    return result,dict(metrics)

def page(word):return 'https://zh.wiktionary.org/wiki/'+quote(word.replace(' ','_'),safe='')

def build_chinese(raw,out,metadata):
    entries={}; seen_s=collections.defaultdict(set);seen_p=collections.defaultdict(set); metrics=collections.Counter(); byfile={}
    for file,label in [('zhwiktionary-traditional.jsonl','英語'),('zhwiktionary-simplified.jsonl','英语')]:
        sub=collections.Counter()
        with (raw/file).open(encoding='utf-8') as f:
            for record, line in enumerate(f,1):
                e=json.loads(line);sub['records']+=1
                if not isinstance(e,dict) or e.get('lang_code')!='en' or e.get('lang')!=label:sub['language_rejected']+=1;continue
                word=e.get('word'); key=normalize(word)
                if not key:sub['headword_rejected']+=1;continue
                pos=POS_ZH.get(e.get('pos'),'unknown')
                # Do not invent lexical POS or treat proper names as ordinary lower-case words.
                if pos in {'proper noun','symbol','character','punctuation'}:sub['non_lexical_or_proper_name_rejected']+=1;continue
                url=page(word)
                row=entries.setdefault(key,{'page':url,'senses':[]})
                for sn,s in enumerate(e.get('senses',[]),1):
                    if not isinstance(s,dict):sub['malformed_senses']+=1;continue
                    if s.get('form_of') or s.get('alt_of') or set(s.get('tags') or [])&{'form-of','alt-of','no-gloss'}:sub['non_definitional_senses_rejected']+=1;continue
                    for gn,g in enumerate(s.get('glosses') or [],1):
                        if not isinstance(g,str):sub['malformed_gloss']+=1;continue
                        g=g.strip()
                        if not g or len(g)>1000 or not HAN.search(g):sub['non_chinese_or_length_rejected']+=1;continue
                        # Conservative exclusion of inline illustrative/quotation material rather than copying it.
                        if re.search(r'例句|例如|譬如|比方說|比方说|舉例|举例|(?:^|\s)e\.g\.|for example|[“”"《》「」『』]',g,re.I):sub['inline_example_or_quotation_rejected']+=1;continue
                        mark=(pos,g)
                        if mark in seen_s[key]:sub['duplicate_glosses']+=1;continue
                        seen_s[key].add(mark)
                        source={'file':file,'record':record,'sense':sn,'gloss':gn,'page':url}
                        if isinstance(s.get('id'),str):source['senseId']=s['id']
                        row['senses'].append({'pos':pos,'definition':g,'source':source});sub['glosses_retained']+=1
                for si,sound in enumerate(e.get('sounds',[]),1):
                    if not isinstance(sound,dict):continue
                    value=sound.get('ipa')
                    if not isinstance(value,str):continue
                    value=value.strip()
                    if len(value)>120 or not re.fullmatch(r'(?:/[^/\r\n]+/|\[[^\[\]\r\n]+\])',value) or not all(ord(c)>=32 for c in value):sub['ipa_format_rejected']+=1;continue
                    if value in seen_p[key]:sub['duplicate_ipa']+=1;continue
                    seen_p[key].add(value)
                    row.setdefault('ipa',[]).append({'value':value,'source':{'file':file,'record':record,'sound':si,'page':url}});sub['ipa_retained']+=1
        byfile[file]=dict(sub);metrics.update(sub)
    entries={k:v for k,v in sorted(entries.items()) if v['senses'] or v.get('ipa')}
    (out/'CC-BY-SA-4.0.txt').write_bytes((raw/'CC-BY-SA-4.0.txt').read_bytes())
    dump(out/'wiktionary-zh.json',{'schemaVersion':'lexipet-zhwiktionary-v1','license':'CC-BY-SA-4.0','licenseUrl':CC_LICENSE_URL,'attribution':'Chinese Wiktionary contributors (linked entry pages and histories), via Wiktextract/Kaikki.org; extracted 2026-12-18 from 2026-12-01 zhwiktionary dump.','sourceLicenseUrl':KAIKKI_LICENSE_URL,'sources':{k:metadata[k] for k in byfile},'changes':'Combined two English-label JSONL extracts; retained actual Chinese-language definitional glosses and delimiter-valid IPA strings only; excluded examples/quotations, form/alternative-of pseudo-senses, media, etymologies, unrelated languages, proper names/symbols; deduplicated verbatim strings; normalized lookup keys, not gloss language. Per-source record/sense/gloss/sound positions are 1-based; per-source page links give attribution; raw dump revision IDs unavailable.','entries':entries})
    return entries,dict(metrics),byfile

def main():
    p=argparse.ArgumentParser();p.add_argument('--raw',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    raw,out=args.raw,args.out; metadata=source_manifest(raw)
    en,wn_metrics=build_wordnet(raw,out,metadata);zh,zh_metrics,byfile=build_chinese(raw,out,metadata)
    pos={}
    for key in set(en)|set(zh):
        values=sorted({s['pos'] for r in (en.get(key,{}),zh.get(key,{})) for s in r.get('senses',[])})
        if values:pos[key]=values
    dump(out/'community-pos.json',{'format':1,'sources':['wordnet-3.0','zhwiktionary-cc-by-sa-4.0'],'sourceLicenses':[WORDNET_LICENSE_URL,CC_LICENSE_URL],'entries':pos,'changes':'Derived per-lookup POS union from separate source-specific licensed datasets, not semantic sense alignment. Treat POS data incorporating Wiktionary as CC BY-SA 4.0, retain WordNet license and notices.'})
    panel={w:{'english':w in en,'chinese':bool(zh.get(w,{}).get('senses')),'ipa':bool(zh.get(w,{}).get('ipa'))} for w in PANEL}
    chinese={k for k,v in zh.items() if v['senses']};ipa={k for k,v in zh.items() if v.get('ipa')}
    summary={'rawSources':metadata,'wordnet':{'entries':len(en),'senses':sum(len(v['senses']) for v in en.values()),'metrics':wn_metrics},'zhwiktionary':{'entries':len(zh),'chineseHeadwords':len(chinese),'ipaHeadwords':len(ipa),'glosses':sum(len(v['senses']) for v in zh.values()),'ipaValues':sum(len(v.get('ipa',[])) for v in zh.values()),'metrics':zh_metrics,'byfile':byfile},'coverage':{'totalUnique':len(set(en)|set(zh)),'englishChineseOverlap':len(set(en)&chinese),'englishIPAOverlap':len(set(en)&ipa),'chineseIPAOverlap':len(chinese&ipa),'chineseOnlyWithoutEnglish':len(chinese-set(en)),'ipaOnlyEntries':len(set(zh)-chinese),'posIndexEntries':len(pos)},'panel':{'definition':'Fixed representative 42 common verbs/nouns/adjectives + user-tested words; presence only, not frequency-weighted or quality comparison.','entries':panel,'totals':{k:sum(x[k] for x in panel.values()) for k in ['english','chinese','ipa']}},'outputs':{x.name:{'bytes':x.stat().st_size,'sha256':sha(x)} for x in sorted(out.iterdir()) if x.is_file() and x.name!='manifest.json'}}
    dump(out/'manifest.json',summary);print(json.dumps({k:v for k,v in summary.items() if k not in ('panel','rawSources')},indent=2,ensure_ascii=False));print('panel',summary['panel']['totals'],len(panel))
if __name__=='__main__':main()
