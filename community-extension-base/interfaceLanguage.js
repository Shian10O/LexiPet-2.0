(() => {
  const key='lexipet_plugin_language_v1',roots=new Set(),originals=new WeakMap();let language='zh-CN';
  const translate=s=>language==='en'?s:(globalThis.LexiPetPluginMessages[s]||s.replace(/^(\d+) saved browser contexts$/, '$1 条已存语境'));
  function apply(root){
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
    while(node=walker.nextNode()){
      const el=node.parentElement;if(!el||el.closest('style,script,textarea,input,option,.word,.def,.chinese-text,.context,.record p,.phon,.insight p'))continue;
      const prior=originals.get(node),current=node.nodeValue;
      const source=prior && (current===prior.source||current===prior.translated)?prior.source:current;
      const trimmed=source.trim(),mapped=translate(trimmed),next=source.replace(trimmed,mapped);
      originals.set(node,{source,translated:next});if(current!==next)node.nodeValue=next;
    }
    root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el=>{for(const attr of ['placeholder','title','aria-label']){if(!el.hasAttribute(attr))continue;const cacheKey='locale-'+attr;const current=el.getAttribute(attr),prior=el.getAttribute('data-'+cacheKey);if(!prior)el.setAttribute('data-'+cacheKey,current);const value=translate(prior||current);if(current!==value)el.setAttribute(attr,value);}});
    root.querySelectorAll('[data-plugin-language]').forEach(el=>{el.value=language;});
  }
  function observe(root){if(roots.has(root))return;roots.add(root);let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;apply(root);});}).observe(root,{subtree:true,childList:true,characterData:true});apply(root);}
  function controls(root){const label=document.createElement('label');label.style.cssText='display:block;font:12px system-ui;color:#64748b;margin:10px 2px';label.append(document.createTextNode('Interface Language'));const select=document.createElement('select');select.dataset.pluginLanguage='true';select.style.cssText='margin:5px 8px;font:inherit;border:1px solid #e2e8f0;border-radius:8px;padding:5px;background:white';select.innerHTML='<option value="zh-CN">简体中文</option><option value="en">English</option>';select.value=language;select.onchange=()=>chrome.storage.local.set({[key]:select.value});label.append(select);(root.querySelector('.card,main')||root).append(label);observe(root);}
  const ready=chrome.storage.local.get(key).then(v=>{language=v[key]==='en'?'en':'zh-CN';for(const root of roots)apply(root);});
  chrome.storage.onChanged.addListener((changes,area)=>{if(area==='local'&&changes[key]){language=changes[key].newValue==='en'?'en':'zh-CN';for(const root of roots)apply(root);}});
  globalThis.LexiPetPluginLocale={observe,controls,ready};
  if(document.querySelector('main #site-lookup')){controls(document);}
})();
