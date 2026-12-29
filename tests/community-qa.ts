import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import {randomUUID,randomBytes,createCipheriv,createDecipheriv} from "node:crypto";
import {createCommunityDemo} from "../server/communityDemo";
import {CommunityVault,windowsProtector} from "../server/communityVault";
import {prepareCommunityTask,validateCommunityOutput} from "../server/communityTasks";

const fakeKey="fixture-key-never-valid-anywhere";
let calls=0,mode:"ok"|"failure"|"echo"|"rewrite"|"timeout"="ok",checks=0,clock=Date.now();
const check=(condition:unknown,name:string)=>{assert.ok(condition,name);checks++};
const dir=path.resolve("qa-vault-"+randomUUID());
const vault=new CommunityVault({directory:dir,memoryOnly:true});
const server=await createCommunityDemo({vault,now:()=>clock,timeoutMs:60,lookup:word=>({word,lemma:word,found:true,definition:"fixture offline dictionary"}),adapter:async(cfg,plan,signal)=>{
  calls++;
  assert.equal(cfg.key,fakeKey);
  if(mode==="failure")throw Error("fake provider error containing "+cfg.key);
  if(mode==="echo")return cfg.key;
  if(mode==="timeout")return new Promise((_resolve,reject)=>signal.addEventListener("abort",()=>reject(Error("timeout")),{once:true}));
  if(mode==="rewrite")return JSON.stringify({dimensions:Object.fromEntries(["meaning","rewrite","language"].map(x=>[x,{status:"fully_achieved",reason:"Fixture"}])),notes:[]});
  assert.ok(plan.prompt.includes("lantern"));
  return plan.featureId==="insight.roots"?"1. Root\n2. Core":"Fixture explanation";
}});
await new Promise<void>(resolve=>server.listen(0,"127.0.0.1",resolve));
const address=server.address();assert.ok(address&&typeof address==="object");const port=address.port,origin="http://127.0.0.1:"+port;
let cookie="",csrf="";
async function call(route:string, opt:{method?:string,body?:unknown,headers?:Record<string,string>,web?:boolean}={}){
  const headers:Record<string,string>={...opt.headers};
  if(opt.web)Object.assign(headers,{Origin:origin,"Sec-Fetch-Site":"same-origin",Cookie:cookie,"X-Lexi-CSRF":csrf},opt.headers);
  let data:string|undefined;
  if(opt.body!==undefined){data=JSON.stringify(opt.body);headers["Content-Type"]="application/json";headers["Content-Length"]=String(Buffer.byteLength(data));}
  return new Promise<{status:number,text:string,headers:http.IncomingHttpHeaders}>( (resolve,reject)=>{
    const req=http.request(origin+route,{method:opt.method||"GET",headers},res=>{const chunks:Buffer[]=[];res.on("data",b=>chunks.push(b));res.on("end",()=>resolve({status:res.statusCode||0,text:Buffer.concat(chunks).toString("utf8"),headers:res.headers}));});req.on("error",reject);req.end(data);
  });
}
const body=(featureId="insight.context",entry="web.insight",requestId=randomUUID())=>({featureId,entry,requestId,input:{targetWord:"lantern",originalContext:"A lantern lit the room.",language:"en"}});
const config={provider:"openai" as const,model:"gpt-4o-mini",key:fakeKey,remember:false};
const get=(r:any)=>JSON.parse(r.text);
try{
  const health=await call("/healthz"); check(health.status===200,"health"); check(String(health.headers["content-security-policy"]).includes("worker-src")&&String(health.headers["content-security-policy"]).includes("base-uri 'none'")&&health.headers["x-frame-options"]==="DENY","CSP and frame protection actual HTTP");
  check(get(await call("/api/capabilities")).cloudSync===false,"cloud disabled");
  check((await call("/api/extension/lookup?word=lantern")).status===200,"dictionary with no key");
  check((await call("/api/community/session")).status===403,"session requires same origin");
  check((await call("/api/community/session",{headers:{Origin:"https://malicious.invalid","Sec-Fetch-Site":"cross-site"}})).status===403,"cross-site origin rejected");
  check((await call("/api/capabilities",{headers:{Host:"malicious.invalid:"+port}})).status===403,"DNS rebinding Host rejected");
  check((await call("/api/community/settings",{method:"POST",body:config})).status===403,"anonymous config rejected");
  const session=await call("/api/community/session",{headers:{"Sec-Fetch-Site":"same-origin"}});
  check(session.status===200,"session");
  cookie=session.headers["set-cookie"]![0].split(";")[0];csrf=get(session).csrf;
  check(/HttpOnly/.test(session.headers["set-cookie"]![0])&&/SameSite=Strict/.test(session.headers["set-cookie"]![0]),"cookie flags");
  check((await call("/api/community/settings",{web:true})).status===200,"settings authorized");
  check(get(await call("/api/ai/access",{web:true})).enabled===false,"no-key access disabled");
  check((await call("/api/ai/insight",{method:"POST",body:body(),web:true})).status===403,"no key no provider use");
  check(calls===0,"provider not invoked");
  check((await call("/api/community/settings",{method:"POST",body:config,web:true,headers:{"X-Lexi-CSRF":"wrong"}})).status===403,"wrong csrf rejected");
  check((await call("/api/community/settings",{method:"POST",body:{...config,provider:"custom"},web:true})).status===400,"unknown provider");
  check((await call("/api/community/settings",{method:"POST",body:{...config,url:"https://bad.invalid"},web:true})).status===400,"arbitrary URL rejected");
  check((await call("/api/community/settings",{method:"POST",body:{...config,key:"bad\nheader"},web:true})).status===400,"header injection rejected");
  check((await call("/api/community/settings",{method:"POST",body:{...config,remember:true},web:true})).status===503,"no unsafe persistence fallback");
  const save=await call("/api/community/settings",{method:"POST",body:config,web:true});
  check(save.status===200&&get(save).configured&&!save.text.includes(fakeKey),"save no key readback");
  check(get(await call("/api/ai/access",{web:true})).features.length===15,"supported features only");
  check(!(await call("/api/community/settings",{web:true})).text.includes(fakeKey),"settings key never readback");
  check((await call("/api/ai/admin-session",{method:"POST",body:{token:"fixture"},web:true})).status===404,"no admin route");
  check((await call("/api/analytics/event",{method:"POST",body:{},web:true})).status===404,"no telemetry");
  check((await call("/api/ai/task",{method:"POST",body:{featureId:"unsupported.feature",entry:"writing-clinic",requestId:randomUUID(),input:{}},web:true})).status===400,"unsupported capability fails closed");
  const b=body(),first=await call("/api/ai/insight",{method:"POST",body:b,web:true});
  check(first.status===200&&first.text.includes('"type":"delta"')&&first.text.includes('"type":"complete"'),"SSE actual success");
  check((await call("/api/ai/insight",{method:"POST",body:b,web:true})).status===409,"duplicate refused");
  check(calls===1,"duplicate not sent");
  const eid="a".repeat(32),eorigin="chrome-extension://"+eid;
  check((await call("/api/ai/extension-session",{method:"POST",body:{extensionId:eid},web:true,headers:{"X-Lexi-CSRF":"wrong"}})).status===403,"pairing needs csrf");
  const paired=await call("/api/ai/extension-session",{method:"POST",body:{extensionId:eid},web:true});
  check(paired.status===200&&!paired.text.includes(fakeKey),"opaque pair");
  const pairToken=get(paired).token,headers={"x-lexipet-extension-session":pairToken,Origin:eorigin};
  const preflight={"Origin":eorigin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,x-lexipet-extension-session"};
  const cors=await call("/api/ai/insight",{method:"OPTIONS",headers:preflight});
  check(cors.status===204&&cors.headers["access-control-allow-origin"]===eorigin,"paired narrow preflight");
  check((await call("/api/ai/insight",{method:"OPTIONS",headers:{...preflight,Origin:"chrome-extension://"+"b".repeat(32)}})).status===403,"unpaired origin preflight rejected");
  check((await call("/api/community/settings",{method:"OPTIONS",headers:preflight})).status===403,"extension settings preflight rejected");
  check((await call("/api/ai/insight",{method:"OPTIONS",headers:{...preflight,"Access-Control-Request-Headers":"x-lexipet-extension-session,x-other"}})).status===403,"unexpected CORS headers rejected");
  check(get(await call("/api/ai/access",{headers})).features.length===6,"extension only Insight");
  check((await call("/api/ai/access",{headers:{...headers,Origin:"chrome-extension://"+"b".repeat(32)}})).status===403,"wrong extension origin");
  check((await call("/api/ai/access",{headers:{Origin:eorigin}})).status===403,"wrong token");
  check((await call("/api/ai/insight",{method:"POST",body:body("insight.roots","extension.insight"),headers})).text.includes('"type":"complete"'),"paired extension insight");
  check((await call("/api/ai/insight",{method:"POST",body:body("insight.roots","web.insight"),headers})).status===400,"extension cannot spoof web entry");
  mode="failure"; const failed=await call("/api/ai/insight",{method:"POST",body:body(),web:true});
  check(failed.text.includes('"type":"error"')&&!failed.text.includes(fakeKey)&&!failed.text.includes('"type":"complete"'),"generic error no secret echo");
  mode="echo"; check(!(await call("/api/ai/insight",{method:"POST",body:body(),web:true})).text.includes(fakeKey),"provider echo blocked");
  mode="rewrite";
  const rewritten=await call("/api/ai/task",{method:"POST",web:true,body:{featureId:"rewrite.sentence",entry:"feeding",requestId:randomUUID(),input:{original:"The light glowed.",writing:"The light glowed.",anchors:[],rubric:null}}});
  check(rewritten.text.includes("not_yet_achieved")&&rewritten.text.includes('"type":"result"'),"actual original rewrite authority adjusts exact repetition");
  mode="timeout"; const timed=await call("/api/ai/insight",{method:"POST",body:body(),web:true});
  check(timed.text.includes('"type":"error"')&&!timed.text.includes('"type":"complete"'),"abort timeout");
  mode="ok";
  await call("/api/ai/insight",{method:"POST",body:body(),web:true});await call("/api/ai/insight",{method:"POST",body:body(),web:true});
  check((await call("/api/ai/insight",{method:"POST",body:body(),web:true})).status===429,"bounded rate");
  clock+=11*60000;
  check((await call("/api/ai/access",{headers})).status===403,"pair expiration");
  const next=get(await call("/api/ai/extension-session",{method:"POST",body:{extensionId:eid},web:true})).token;
  check((await call("/api/community/settings",{method:"DELETE",web:true})).status===200,"remove key");
  check((await call("/api/ai/access",{headers:{Origin:eorigin,"x-lexipet-extension-session":next}})).status===403,"remove revokes extension");
  check(get(await call("/api/ai/access",{web:true})).enabled===false,"remove disables AI");
  check((await call("/api/extension/lookup?word=lantern")).status===200,"learning preserved");
  const plan=prepareCommunityTask(body("insight.roots"),"insight",false)!;
  assert.throws(()=>validateCommunityOutput(plan,"unstructured"));
  checks++;
  console.log("PASS HTTP and task assertions: "+checks+"; stub calls="+calls+"; no real API.");
}finally{await new Promise<void>(resolve=>server.close(()=>resolve()));}
const testSecret=randomBytes(32);
const testProtector={
  seal:async(value:string)=>{const iv=randomBytes(12),c=createCipheriv("aes-256-gcm",testSecret,iv);const body=Buffer.concat([c.update(value,"utf8"),c.final()]);return Buffer.concat([iv,c.getAuthTag(),body]).toString("base64");},
  open:async(value:string)=>{const b=Buffer.from(value,"base64"),c=createDecipheriv("aes-256-gcm",testSecret,b.subarray(0,12));c.setAuthTag(b.subarray(12,28));return Buffer.concat([c.update(b.subarray(28)),c.final()]).toString("utf8");}
};
async function persistenceRoundtrip(protector:any, label:string){
  const secureVault=new CommunityVault({directory:dir,protector});await secureVault.initialize();
  try {
    assert.equal(secureVault.status().rememberAvailable,true);
    await secureVault.set(config,true);
    const bytes=await fs.readFile(secureVault.file,"utf8");
    assert.ok(!bytes.includes(fakeKey)&&!bytes.includes(config.model)&&secureVault.status().persistence==="windows-protected");
    const reopened=new CommunityVault({directory:dir,protector});await reopened.initialize();assert.equal(reopened.forRequest()?.key,fakeKey);
    await reopened.clear();await assert.rejects(fs.access(secureVault.file));
    console.log("PASS "+label+" encrypted fake credential, reopen and remove.");
  } finally {await fs.rm(secureVault.file,{force:true});await fs.rmdir(dir).catch(()=>{});}
}
await persistenceRoundtrip(testProtector,"Injected protector lifecycle");
if(process.platform==="win32"){
  const dpapi=windowsProtector()!,available=new CommunityVault({directory:dir,protector:dpapi});await available.initialize();
  if(available.status().rememberAvailable)await persistenceRoundtrip(dpapi,"Windows DPAPI");
  else {
    assert.equal(available.status().storageUnavailable,true);
    await assert.rejects(available.set(config,true));
    await available.set(config,false);assert.equal(available.status().persistence,"session-only");
    await available.clear();
    console.log("PASS current OS protection probe failed safely; session-only fallback verified. Windows DPAPI roundtrip NOT verified on this host.");
  }
}
