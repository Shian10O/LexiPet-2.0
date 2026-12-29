import {createCommunityLicensedLookup} from "./communityLicensedLookup";
import http,{type IncomingMessage,type ServerResponse} from "node:http";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import {randomBytes,timingSafeEqual} from "node:crypto";



import {CommunityVault,parseConfig} from "./communityVault";
import {features,prepareCommunityTask,validateCommunityOutput,callCommunityProvider,type AiAdapter} from "./communityTasks";
const COOKIE="lexipet_community_sid";
const SESSION_MS=8*60*60*1000,PAIR_MS=10*60*1000,MAX_BODY=64000;
const token=()=>randomBytes(32).toString("base64url");
type Session={csrf:string,expiresAt:number};
type Pair={extensionId:string,sid:string,expiresAt:number};
const equal=(a:unknown,b:string)=>typeof a==="string"&&/^[A-Za-z0-9_-]{43}$/.test(a)&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
const extensionOrigin=(v:unknown):v is string=>typeof v==="string"&&/^chrome-extension:\/\/[a-p]{32}$/.test(v);
function json(res:ServerResponse,status:number,body:unknown) {
  if(res.destroyed || res.writableEnded)return;
  res.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
  res.end(JSON.stringify(body));
}
function reject(res:ServerResponse,status:number,code:string) {
  json(res,status,{code,error:({bad_input:"Check the selected material and try again.",auth:"Local authorization required.",unconfigured:"Configure your own API key in Settings. Learning works without AI.",busy:"Please wait for the current request.",duplicate:"This request was already submitted.",rate:"Please wait before trying again.",storage:"Secure local storage unavailable.",not_available:"This feature is not available in Community."} as Record<string,string>)[code]||"Request could not be completed."});
}
async function readJSON(req:IncomingMessage) {
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers["content-type"]||"")))throw Error("Invalid type");
  if(Number(req.headers["content-length"]||0)>MAX_BODY)throw Error("Too large");
  const chunks:Buffer[]=[];let n=0;
  for await(const piece of req){const b=Buffer.from(piece);n+=b.length;if(n>MAX_BODY)throw Error("Too large");chunks.push(b)}
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
const one=(v:unknown)=>typeof v==="string"?v:undefined;
const validId=(v:unknown)=>typeof v==="string"&&/^[a-p]{32}$/.test(v);
const exactKeys=(x:any,wanted:string[])=>x&&typeof x==="object"&&!Array.isArray(x)&&Object.keys(x).sort().join(",")===wanted.sort().join(",");
export type CommunityOptions={
  vault?:CommunityVault; adapter?:AiAdapter; staticDir?:string; lookup?:(word:string)=>any;
  now?:()=>number; timeoutMs?:number;
};
export async function createCommunityDemo(options:CommunityOptions={}) {
  const vault=options.vault || new CommunityVault();
  await vault.initialize();
  const adapter=options.adapter||callCommunityProvider, now=options.now||Date.now;
  const lookup=options.lookup||createCommunityLicensedLookup();
  const staticDir=path.resolve(options.staticDir||"dist-demo");
  const sessions=new Map<string,Session>(), pairs=new Map<string,Pair>(), seen=new Map<string,number>(), rate:number[]=[];
  let configBusy=false, active:AbortController|undefined;
  function purge(){
    const t=now(); for(const [k,v] of sessions)if(v.expiresAt<=t)sessions.delete(k);
    for(const [k,v] of pairs)if(v.expiresAt<=t||!sessions.has(v.sid))pairs.delete(k);
    for(const [k,v] of seen)if(v<=t)seen.delete(k);
    while(rate.length&&rate[0]<=t-60000)rate.shift();
  }
  function sidOf(req:IncomingMessage){
    const raw=String(req.headers.cookie||"").split(";").map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+"="));
    if(raw.length!==1)return undefined;
    const sid=raw[0].slice(COOKIE.length+1);
    return /^[A-Za-z0-9_-]{43}$/.test(sid)&&sessions.has(sid)?sid:undefined;
  }
  function sessionOrigin(req:IncomingMessage,origin:string) {
    // Same-origin GET normally lacks Origin; require actual same-origin fetch metadata then.
    const o=req.headers.origin, site=req.headers["sec-fetch-site"];
    return (o===origin || (o===undefined&&site==="same-origin")) && (site===undefined||site==="same-origin");
  }
  function webAuth(req:IncomingMessage,origin:string) {
    const sid=sidOf(req);
    return sid&&sessionOrigin(req,origin)&&equal(req.headers["x-lexi-csrf"],sessions.get(sid)!.csrf)?sid:undefined;
  }
  function pairAuth(req:IncomingMessage) {
    const t=one(req.headers["x-lexipet-extension-session"]);
    const pair=t&&pairs.get(t);
    // Chrome service-worker GET can omit Origin. A high-entropy scoped token is still mandatory.
    if(!pair)return undefined;
    const origin=req.headers.origin;
    if(origin!==undefined&&origin!=="chrome-extension://"+pair.extensionId)return undefined;
    // Never accept a web origin even when it has a stolen or injected extension token.
    if(req.headers["sec-fetch-site"]==="same-origin")return undefined;
    return pair;
  }
  function setPairHeaders(req:IncomingMessage,res:ServerResponse,pair:Pair) {
    if(req.headers.origin==="chrome-extension://"+pair.extensionId){
      res.setHeader("Access-Control-Allow-Origin",req.headers.origin);
      res.setHeader("Vary","Origin");
      res.setHeader("Access-Control-Allow-Credentials","true");
    }
  }
  const resetAuthority=()=>{pairs.clear(); active?.abort();};
  const server=http.createServer(async(req,res)=>{
    res.setHeader("X-Content-Type-Options","nosniff");
    res.setHeader("Referrer-Policy","no-referrer");
    res.setHeader("X-Frame-Options","DENY");
    res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const expectedHost="127.0.0.1:"+req.socket.localPort, origin="http://"+expectedHost;
    if(req.socket.remoteAddress!=="127.0.0.1" || req.headers.host!==expectedHost){reject(res,403,"auth");return;}
    if(!req.url?.startsWith("/")||req.url.startsWith("//")){reject(res,400,"bad_input");return;}
    let url:URL;try{url=new URL(req.url,origin)}catch{reject(res,400,"bad_input");return;}
    if(url.origin!==origin){reject(res,400,"bad_input");return;}
    purge();
    const route=url.pathname,method=req.method;
    try {
      const dictionaryRoute=["/api/extension/lookup","/api/insight","/api/extension/insight"].includes(route);
      if(route==="/healthz"&&method==="GET"){
        if(req.headers.origin&&req.headers.origin!==origin&&!extensionOrigin(req.headers.origin)){reject(res,403,"auth");return;}
        json(res,200,{ok:true,mode:"public-demo",aiEnabled:vault.status().configured});return;
      }
      if(route.startsWith("/api/") && req.headers.origin!==undefined && req.headers.origin!==origin &&
        !(extensionOrigin(req.headers.origin)&&(dictionaryRoute||["/api/ai/access","/api/ai/insight"].includes(route)))){
        reject(res,403,"auth");return;
      }
      // CORS preflight does not contain the bearer token. Permit only an already
      // paired extension origin for the two scoped AI routes. Actual requests
      // still require the pair token; no configuration or learning routes allowed.
      if(method==="OPTIONS"&&["/api/ai/access","/api/ai/insight"].includes(route)){
        const requestedMethod=req.headers["access-control-request-method"];
        const requestedHeaders=String(req.headers["access-control-request-headers"]||"").toLowerCase().split(",").map(x=>x.trim()).filter(Boolean);
        const paired=[...pairs.values()].find(p=>req.headers.origin==="chrome-extension://"+p.extensionId);
        if(!paired||requestedMethod!==(route.endsWith("access")?"GET":"POST")||requestedHeaders.some(h=>!["content-type","x-lexipet-extension-session"].includes(h))){reject(res,403,"auth");return;}
        setPairHeaders(req,res,paired);
        res.writeHead(204,{"Access-Control-Allow-Methods":String(requestedMethod),"Access-Control-Allow-Headers":"Content-Type, X-Lexipet-Extension-Session","Cache-Control":"no-store"});res.end();return;
      }
      if(route==="/api/capabilities"&&method==="GET"){json(res,200,{environment:"public-demo",policyVersion:"community-byok-v1",aiEnabled:vault.status().configured,googleLinks:false,accounts:false,cloudSync:false});return;}
      if(route==="/api/settings"&&method==="GET"){json(res,200,{deploymentMode:"public-demo",aiReady:vault.status().configured,eudicReady:false});return;}
      if(route==="/api/extension/captures"&&method==="GET"){json(res,200,{captures:[]});return;}
      if(dictionaryRoute&&method==="GET"){
        const word=url.searchParams.get("word");
        if(!word||word.length>100){reject(res,400,"bad_input");return;}
        const entry=lookup(word);
        if(extensionOrigin(req.headers.origin)){res.setHeader("Access-Control-Allow-Origin",req.headers.origin);res.setHeader("Vary","Origin");}
        json(res,200,route.endsWith("/lookup")?{...entry,captures:[]}:{result:{...entry,morphology:"",usageNuance:"",relatedWords:[],exampleSentence:"",synonyms:[],antonyms:[]}});return;
      }
      if(route==="/api/community/session"&&method==="GET"){
        if(!sessionOrigin(req,origin)){reject(res,403,"auth");return;}
        let sid=sidOf(req);
        if(!sid){
          if(sessions.size>=64){reject(res,429,"rate");return;}
          sid=token();sessions.set(sid,{csrf:token(),expiresAt:now()+SESSION_MS});
          res.setHeader("Set-Cookie",COOKIE+"="+sid+"; HttpOnly; SameSite=Strict; Path=/; Max-Age="+SESSION_MS/1000);
        }
        json(res,200,{csrf:sessions.get(sid)!.csrf});return;
      }
      if(route==="/api/community/settings"){
        if(!webAuth(req,origin)){reject(res,403,"auth");return;}
        if(method==="GET"){json(res,200,vault.status());return;}
        if(method!=="POST"&&method!=="DELETE"){reject(res,405,"not_available");return;}
        if(configBusy){reject(res,409,"busy");return;}
        configBusy=true;
        try {
          if(method==="POST"){
            let value:any;try{value=await readJSON(req)}catch{reject(res,400,"bad_input");return;}
            const cfg=parseConfig(value);
            if(!cfg||!exactKeys(value,["provider","model","key","remember"])||typeof value.remember!=="boolean"){reject(res,400,"bad_input");return;}
            await vault.set(cfg,value.remember);resetAuthority();
          } else {resetAuthority();await vault.clear();}
          json(res,200,vault.status());
        }catch{reject(res,503,"storage");}
        finally{configBusy=false;}
        return;
      }
      if(route==="/api/ai/extension-session"&&method==="POST"){
        const sid=webAuth(req,origin);
        if(!sid){reject(res,403,"auth");return;}
        let body:any;try{body=await readJSON(req)}catch{reject(res,400,"bad_input");return;}
        if(!exactKeys(body,["extensionId"])||!validId(body.extensionId)){reject(res,400,"bad_input");return;}
        // Refresh rotates the token for the same explicit extension and browser session.
        for(const [k,p] of pairs)if(p.sid===sid&&p.extensionId===body.extensionId)pairs.delete(k);
        if(pairs.size>=64){reject(res,429,"rate");return;}
        const t=token(), expiresAt=now()+PAIR_MS;
        pairs.set(t,{extensionId:body.extensionId,sid,expiresAt});
        json(res,200,{token:t,expiresAt,kind:"extension"});return;
      }
      if(route==="/api/ai/access"&&method==="GET"){
        const web=webAuth(req,origin), pair=!web?pairAuth(req):undefined;
        if(!web&&!pair){reject(res,403,"auth");return;}
        if(pair)setPairHeaders(req,res,pair);
        // This local capability flag is used by the original UI; no admin API is exposed.
        const enabled=vault.status().configured;
        json(res,200,{enabled,reason:enabled?null:"configuration_missing",administrator:!!web,features:enabled?(pair?features.filter(x=>x.startsWith("insight.")):features):[]});return;
      }
      if(["/api/ai/insight","/api/ai/task"].includes(route)&&method==="POST"){
        const web=webAuth(req,origin),pair=!web?pairAuth(req):undefined;
        if(!web&&!pair){reject(res,403,"auth");return;}
        if(pair)setPairHeaders(req,res,pair);
        if(configBusy||active){reject(res,409,"busy");return;}
        const cfg=vault.forRequest();if(!cfg){reject(res,403,"unconfigured");return;}
        let body:any;try{body=await readJSON(req)}catch{reject(res,400,"bad_input");return;}
        const plan=prepareCommunityTask(body,route.endsWith("insight")?"insight":"task",!!pair);
        if(!plan){reject(res,400,"bad_input");return;}
        // Re-check after waiting on body; config may have changed.
        if(configBusy||active||(web?!webAuth(req,origin):!pairAuth(req))||JSON.stringify(vault.forRequest())!==JSON.stringify(cfg)){reject(res,409,"busy");return;}
        if(seen.has(plan.requestId)){reject(res,409,"duplicate");return;}
        if(rate.length>=8||seen.size>=512){reject(res,429,"rate");return;}
        seen.set(plan.requestId,now()+10*60*1000);rate.push(now());
        const controller=new AbortController();active=controller;
        const timer=setTimeout(()=>controller.abort(),options.timeoutMs||90000);
        res.on("close",()=>{if(!res.writableEnded)controller.abort()});
        const send=(type:string,data:Record<string,unknown>={})=>{if(!res.destroyed&&!res.writableEnded)res.write("data: "+JSON.stringify({type,...data})+"\n\n");}
        res.writeHead(200,{"Content-Type":"text/event-stream; charset=utf-8","Cache-Control":"no-store","X-Accel-Buffering":"no"});
        res.flushHeaders();send("start",{revision:"community-byok-v1",modelId:cfg.model,promptId:plan.featureId});
        try {
          const output=await adapter(cfg,plan,controller.signal);
          if(controller.signal.aborted)throw Error("cancelled");
          // Defensive: never relay any provider text containing the actual secret.
          if(typeof output!=="string"||output.includes(cfg.key))throw Error("Invalid model output");
          const result=validateCommunityOutput(plan,output);
          if(plan.structured)send("result",{result});
          else send("delta",{text:result});
          send("complete");
        }catch{send("error",{message:controller.signal.aborted?"AI was cancelled or timed out. Your work is still here.":"AI request failed or returned an invalid answer. Your work is still here."});}
        finally{clearTimeout(timer);active=undefined;if(!res.destroyed&&!res.writableEnded)res.end();}
        return;
      }
      if(route.startsWith("/api/")){reject(res,404,"not_available");return;}
      if(method!=="GET"&&method!=="HEAD"){reject(res,405,"not_available");return;}
      let pathname:string;
      try{pathname=decodeURIComponent(route)}catch{reject(res,400,"bad_input");return;}
      if(pathname.includes("\\")||pathname.includes("\0")||pathname.split("/").some(x=>x.startsWith("."))){reject(res,404,"not_available");return;}
      const file=path.resolve(staticDir,pathname==="."||pathname==="/"?"index.html":"."+pathname);
      if(!file.startsWith(staticDir+path.sep)){reject(res,404,"not_available");return;}
      let stat:fs.Stats;try{stat=await fsp.lstat(file);}catch{reject(res,404,"not_available");return;}
      if(!stat.isFile()||stat.isSymbolicLink()){reject(res,404,"not_available");return;}
      // Refuse symlink/junction traversal and any file outside the built artifact.
      const realDir=await fsp.realpath(staticDir),realFile=await fsp.realpath(file);
      if(!realFile.startsWith(realDir+path.sep)){reject(res,404,"not_available");return;}
      const mime=({".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".svg":"image/svg+xml",".webp":"image/webp",".woff2":"font/woff2",".ttf":"font/ttf",".mp4":"video/mp4",".zip":"application/zip",".md":"text/plain; charset=utf-8",".txt":"text/plain; charset=utf-8"} as Record<string,string>)[path.extname(file).toLowerCase()];
      if(!mime){reject(res,404,"not_available");return;}
      res.writeHead(200,{"Content-Type":mime,"Content-Length":stat.size,"Cache-Control":"no-store"});
      if(method==="HEAD")res.end();
      else{const stream=fs.createReadStream(file);stream.on("error",()=>res.destroy());stream.pipe(res);}
    }catch{if(!res.headersSent)reject(res,500,"error");else if(!res.writableEnded)res.end();}
  });
  server.requestTimeout=120000;server.headersTimeout=10000;server.maxHeadersCount=64;
  server.on("close",()=>{active?.abort();pairs.clear();sessions.clear();});
  return server;
}
