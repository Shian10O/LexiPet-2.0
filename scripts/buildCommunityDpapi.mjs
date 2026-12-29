import {spawnSync} from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
// No download. Build the tiny helper with the installed Windows .NET Framework
// compiler. If unavailable/denied, leave secure persistence unavailable.
if(process.platform==="win32"){
  const base=path.join(process.env.SystemRoot||"C:\\Windows","Microsoft.NET","Framework64","v4.0.30319");
  const compiler=path.join(base,"csc.exe"),reference=path.join(base,"System.Security.dll");
  const source=path.resolve("secure-store/CommunityDpapi.cs"),out=path.resolve("runtime/community-dpapi.exe");
  if(fs.existsSync(compiler)&&fs.existsSync(reference)&&fs.existsSync(source)){
    fs.mkdirSync(path.dirname(out),{recursive:true});
    const build=spawnSync(compiler,["/nologo","/target:exe","/optimize+","/reference:"+reference,"/out:"+out,source],{windowsHide:true,stdio:"ignore",timeout:30000});
    if(build.status===0){fs.writeFileSync(path.resolve("runtime/community-dpapi.sha256"),createHash("sha256").update(fs.readFileSync(out)).digest("hex")+"\n",{mode:0o600});console.log("Built local Windows DPAPI helper from source.");}
    else{console.log("Windows DPAPI helper unavailable; session-only if no other protected store can be verified."); process.exitCode=1;}
  } else console.log("Windows DPAPI compiler unavailable; secure store capability will be probed at runtime.");
}
