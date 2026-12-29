import React,{useEffect,useState} from "react";
import { gatewayHeaders } from "../services/gatewaySession";
import { refreshPublicAiAccess } from "../services/publicAiAccess";
import { getInterfaceLanguage } from "../services/interfaceLanguage";

type Provider = { id:string,label:string,defaultModel?:string };
type Status = {configured:boolean,provider?:string,model?:string,persistence?:string,rememberAvailable?:boolean,storageUnavailable?:boolean,providers:Provider[]};
const empty:Status = {configured:false,providers:[]};
export default function CommunityAiSettings(){
 const zh = getInterfaceLanguage()==="zh-CN", t=(en:string,cn:string)=>zh?cn:en;
 const [status,setStatus]=useState<Status>(empty),[provider,setProvider]=useState(""),[model,setModel]=useState(""),[key,setKey]=useState(""),[remember,setRemember]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 async function load(){
  const response=await fetch("/api/community/settings",{cache:"no-store",credentials:"same-origin",headers:await gatewayHeaders()});
  if(!response.ok)throw Error("settings unavailable");
  const data=await response.json() as Status;
  if(typeof data.configured!=="boolean"||!Array.isArray(data.providers))throw Error("invalid settings");
  setStatus(data); const chosen=data.provider||data.providers[0]?.id||"";setProvider(chosen);setModel(data.model||data.providers.find(x=>x.id===chosen)?.defaultModel||"");
 }
 useEffect(()=>{let active=true;load().catch(()=>{if(active){setFailed(true);setMessage(t("Local AI settings unavailable.","本机 AI 设置暂不可用。"));}});return()=>{active=false};},[]);
 async function update(remove=false){
  if(busy)return;setBusy(true);setFailed(false);setMessage("");
  // The key exists transiently only in this password input/request, never localStorage, extension or URL.
  const body=remove?undefined:JSON.stringify({provider,model:model.trim(),key:key.trim(),remember:remember&&status.rememberAvailable===true});setKey("");
  try{
   const response=await fetch("/api/community/settings",{method:remove?"DELETE":"POST",headers:await gatewayHeaders(),credentials:"same-origin",...(body?{body}:{})});
   if(!response.ok)throw Error("configuration rejected");
   await load();await refreshPublicAiAccess();
   document.dispatchEvent(new Event("lexipet-ai-access-ready"));
   setMessage(remove?t("API key removed. Your learning is unchanged.","已移除 API Key，学习记录不变。") : t("Saved locally. Connection will be verified only when you use an AI action.","已在本机保存，实际使用 AI 时才验证连接。"));
  }catch{setFailed(true);setMessage(t("Unable to change the local AI settings. No provider was called.","未能更新本机 AI 设置，未调用模型。"));}
  finally{setBusy(false);}
 }
 const configured=status.configured,usable=status.providers.some(x=>x.id===provider)&&model.trim().length>0&&key.trim().length>0;
 return <section className="space-y-3 border-b pb-5" aria-label={t("AI API Key","AI API Key")}>
  <header className="flex items-center justify-between"><h3>{t("AI API Key","AI API Key")}</h3><span className="text-xs text-slate-600" role="status">{configured?t("Configured locally","本机已配置"):t("Not configured","未配置")}</span></header>
  <p className="text-sm text-slate-600">{t("Optional. Learning stays free and local. Only an AI action sends its selected input to your provider; provider charges may apply.","可选。核心学习免费且留在本机；仅主动使用 AI 时向你选的服务发送所需内容，可能产生该服务的费用。")}</p>
  <form className="grid gap-3" onSubmit={e=>{e.preventDefault();if(usable)void update();}}>
   <label className="grid gap-1 text-sm"><span>{t("Provider","服务提供方")}</span><select aria-label={t("Provider","服务提供方")} className="rounded-xl border px-3 py-2" value={provider} disabled={busy||!status.providers.length} onChange={e=>{setProvider(e.target.value);setModel(status.providers.find(x=>x.id===e.target.value)?.defaultModel||"");setKey("")}}>{status.providers.map(x=><option key={x.id} value={x.id}>{x.label}</option>)}</select></label>
   <label className="grid gap-1 text-sm"><span>{t("Model ID","模型 ID")}</span><input className="rounded-xl border px-3 py-2" aria-label={t("Model ID","模型 ID")} value={model} autoComplete="off" maxLength={100} disabled={busy} onChange={e=>setModel(e.target.value)} /></label>
   <label className="grid gap-1 text-sm"><span>{configured?t("Replace API key","替换 API Key"):t("API key","API Key")}</span><input type="password" name="community-api-key" aria-label={t("API key","API Key")} className="rounded-xl border px-3 py-2" value={key} autoComplete="new-password" spellCheck={false} maxLength={500} placeholder={configured?t("Enter a new key to replace it","输入新 Key 可替换"):t("Your provider key","个人服务 API Key")} disabled={busy} onChange={e=>setKey(e.target.value)} /></label>
   <label className="flex gap-2 items-center text-sm"><input type="checkbox" checked={remember&&status.rememberAvailable===true} onChange={e=>setRemember(e.target.checked)} disabled={busy||!status.rememberAvailable}/>{t("Remember securely when supported by this device","设备支持时安全保存")}</label>
   {status.storageUnavailable&&<p className="text-xs text-amber-700">{t("Secure storage could not be opened. Re-enter your own key for this session.","无法读取安全储存，请重新输入个人 Key 用于本机会话。")}</p>}
   {configured&&status.persistence&&<p className="text-xs text-slate-600">{status.persistence==="windows-protected"?t("Saved with Windows protection.","由 Windows 安全保护保存。") : t("Available for this local session only.","仅当前本机会话可用。")}</p>}
   <div className="flex items-center gap-2 flex-wrap"><button type="submit" className="rounded-xl border px-4 py-2 text-sm font-semibold" disabled={!usable||busy}>{busy?t("Saving…","保存中…"):t("Save API Key","保存 API Key")}</button>{configured&&<button type="button" className="rounded-xl border px-3 py-2 text-sm" disabled={busy} onClick={()=>void update(true)}>{t("Remove key","移除 Key")}</button>}</div>
  </form>
  {message&&<p className="text-xs" role={failed?"alert":"status"}>{message}</p>}
 </section>
}
