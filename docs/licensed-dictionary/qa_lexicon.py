#!/usr/bin/env python3
"""Full provenance replay and fail-closed data checks; offline only."""
import argparse, collections, json, re, tarfile
from pathlib import Path
from build_lexicon import SOURCES, POS_WN, POS_ZH, HAN, normalize, page, sha

def verify(raw,out):
    m=json.loads((out/'manifest.json').read_text());en=json.loads((out/'wordnet-en.json').read_text());zh=json.loads((out/'wiktionary-zh.json').read_text());pos=json.loads((out/'community-pos.json').read_text())
    for k,v in m['outputs'].items():
        p=out/k;assert p.stat().st_size==v['bytes'] and sha(p)==v['sha256']
    for k,v in m['rawSources'].items():assert sha(raw/k)==v['sha256']==SOURCES[k][1]
    assert en['license']=='WordNet-3.0' and zh['license']=='CC-BY-SA-4.0'
    assert en['licenseText']==(out/'WORDNET-LICENSE.txt').read_bytes().decode('ascii')
    assert (out/'CC-BY-SA-4.0.txt').read_bytes()==(raw/'CC-BY-SA-4.0.txt').read_bytes()
    enrows=en['entries'];zhrows=zh['entries'];posrows=pos['entries']
    assert all(normalize(k)==k for k in enrows) and all(normalize(k)==k for k in zhrows)
    expected=collections.defaultdict(set);actual=collections.defaultdict(set);count=0
    for word,row in enrows.items():
        assert set(row)=={'senses'} and row['senses']
        for s in row['senses']:
            assert set(s)=={'pos','definition','source'} and set(s['source'])=={'synset','file'}
            assert isinstance(s['definition'],str) and s['definition'] and not re.search(r';\s+"',s['definition'])
            actual[word].add((s['source']['file'],s['source']['synset'],s['pos'],s['definition']));count+=1
    with tarfile.open(raw/'WordNet-3.0.tar.gz','r:gz') as t:
        read=lambda name:t.extractfile('WordNet-3.0/'+name).read().decode('ascii').splitlines()
        ranks={}; posfiles={'1':'data.noun','2':'data.verb','3':'data.adj','4':'data.adv','5':'data.adj'}
        for line in read('dict/index.sense'):
            sk,off,sn,tc=line.split();lemma,_,rest=sk.partition('%');w=normalize(lemma)
            if w:
                marker=(w,posfiles[rest[0]],off);r=(-int(tc),int(sn));ranks[marker]=min(ranks.get(marker,r),r)
        for word,row in enrows.items():
            order=[ranks.get((word,s['source']['file'],s['source']['synset'].split('-')[0]),(0,999999)) for s in row['senses']]
            assert order==sorted(order)
        for suffix in ['noun','verb','adj','adv']:
            records={}
            for line in read('dict/data.'+suffix):
                if not line or line[0].isspace():continue
                left,_,gloss=line.partition('|');a=left.split();o,st=a[0],a[2]
                records[o]=(f'data.{suffix}',o+'-'+st,POS_WN[st],re.split(r';\s+"',gloss.strip(),maxsplit=1)[0].strip())
            for line in read('dict/index.'+suffix):
                if not line or line[0].isspace():continue
                a=line.split();word=normalize(a[0]);pc=int(a[3]);offsets=a[6+pc:]
                if word:expected[word].update(records[o] for o in offsets)
    assert actual==expected and count==sum(len(x) for x in actual.values())==m['wordnet']['senses']
    refs=collections.defaultdict(lambda:collections.defaultdict(list));zhcount=ipacount=0
    for word,row in zhrows.items():
        assert set(row)<={'page','senses','ipa'} and (row['senses'] or row.get('ipa'))
        assert row['page'].startswith('https://zh.wiktionary.org/wiki/')
        for s in row['senses']:
            assert set(s)=={'pos','definition','source'} and HAN.search(s['definition'])
            assert not re.search(r'例句|例如|譬如|比方說|比方说|舉例|举例|(?:^|\s)e\.g\.|for example|[“”"《》「」『』]',s['definition'],re.I)
            src=s['source'];refs[src['file']][src['record']].append((word,'sense',s));zhcount+=1
        for p in row.get('ipa',[]):
            assert set(p)=={'value','source'};src=p['source'];refs[src['file']][src['record']].append((word,'ipa',p));ipacount+=1
    replayed=0
    for file,label in [('zhwiktionary-traditional.jsonl','英語'),('zhwiktionary-simplified.jsonl','英语')]:
        rr=refs[file]
        for r,line in enumerate((raw/file).open(encoding='utf8'),1):
            if r not in rr:continue
            e=json.loads(line);assert e['lang_code']=='en' and e['lang']==label
            for word,kind,value in rr.pop(r):
                assert normalize(e['word'])==word and value['source']['page']==page(e['word'])
                src=value['source']
                if kind=='sense':
                    s=e['senses'][src['sense']-1];g=s['glosses'][src['gloss']-1]
                    assert g.strip()==value['definition'] and POS_ZH.get(e.get('pos'),'unknown')==value['pos']
                    assert not s.get('form_of') and not s.get('alt_of') and not(set(s.get('tags') or [])&{'form-of','alt-of','no-gloss'})
                    if 'senseId' in src:assert src['senseId']==s['id']
                else:assert e['sounds'][src['sound']-1]['ipa'].strip()==value['value']
                replayed+=1
        assert not rr
    assert replayed==zhcount+ipacount and zhcount==m['zhwiktionary']['glosses'] and ipacount==m['zhwiktionary']['ipaValues']
    expected_pos={}
    for w in set(enrows)|set(zhrows):
        p=sorted({s['pos'] for x in (enrows.get(w,{}),zhrows.get(w,{})) for s in x.get('senses',[])})
        if p:expected_pos[w]=p
    assert posrows==expected_pos
    # Unknown/invalid inputs do not lead to manufactured entries or pronunciation.
    for x in [None,{},[],123,'',' ', '中文','<script>','a\x00b','/../../secret','a'*81]:assert normalize(x) is None
    unknown='zzzz-not-a-known-conlang-999';assert normalize(unknown)==unknown and unknown not in enrows and unknown not in zhrows and unknown not in posrows
    for word,present in m['panel']['entries'].items():assert present=={'english':word in enrows,'chinese':bool(zhrows.get(word,{}).get('senses')),'ipa':bool(zhrows.get(word,{}).get('ipa'))}
    result={'ok':True,'wordnet_senses_replayed':count,'zh_glosses_replayed':zhcount,'ipa_values_replayed':ipacount,'pos_keys_rebuilt':len(expected_pos),'negative_input_cases':12,'wordnet_rank_order_verified':True,'all_source_hashes_verified':True,'license_files_verified':True,'unknown_no_entry':unknown}
    print(json.dumps(result,indent=2));return result
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--raw',type=Path,required=True);p.add_argument('--out',type=Path,required=True);args=p.parse_args();r=verify(args.raw,args.out)
    (args.out/'qa-result.json').write_text(json.dumps(r,indent=2)+'\n',encoding='utf8')
