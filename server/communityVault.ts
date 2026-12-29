import { spawn } from "node:child_process";
import { randomBytes,createHash } from "node:crypto";
import fs from "node:fs/promises";
import { existsSync,lstatSync,readFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";

export const providers = [
  { id: "openai", label: "OpenAI", url: "https://api.openai.com/v1/chat/completions" },
  { id: "zhipu", label: "Zhipu (BigModel)", url: "https://open.bigmodel.cn/api/paas/v4/chat/completions" },
] as const;
export type ProviderId = typeof providers[number]["id"];
export type Configuration = { provider: ProviderId; model: string; key: string };
export type Protector = { seal: (plain: string) => Promise<string>; open: (sealed: string) => Promise<string> };
export function parseConfig(input: unknown): Configuration | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const x = input as Record<string, unknown>;
  if (typeof x.provider !== "string" || !providers.some(p => p.id === x.provider) ||
      typeof x.model !== "string" || !/^[A-Za-z0-9._:-]{1,100}$/.test(x.model) ||
      typeof x.key !== "string" || !/^[\x21-\x7e]{8,512}$/.test(x.key)) return null;
  return { provider: x.provider as ProviderId, model: x.model, key: x.key };
}
function dpapi(mode: "seal" | "open", input: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const ps7=path.join(process.env.ProgramFiles || "C:\\Program Files","PowerShell","7","pwsh.exe");
    const modern=existsSync(ps7);
    const exe = modern ? ps7 : path.join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
    // $input uses standard pipeline input. No credential is an argument, file, or environment variable.
    const common='$ErrorActionPreference="Stop"; $v=($input | Out-String).Trim(); ';
    const script = mode === "seal"
      ? common+'$s=ConvertTo-SecureString -String $v -AsPlainText -Force; ConvertFrom-SecureString -SecureString $s'
      : modern
      ? common+'$s=ConvertTo-SecureString -String $v; ConvertFrom-SecureString -SecureString $s -AsPlainText'
      : common+'$s=ConvertTo-SecureString -String $v; $b=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s); try { [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }';
    const child = spawn(exe, ["-NoProfile","-NonInteractive","-Command",script], { windowsHide:true, stdio:["pipe","pipe","ignore"] });
    let output = ""; let finished = false;
    const complete = (error?: Error, value?: string) => { if (finished) return; finished = true; clearTimeout(timer); error ? reject(error) : resolve(value!); };
    const failure = () => complete(new Error("Secure local storage unavailable."));
    const timer = setTimeout(() => { child.kill(); failure(); }, 10000);
    child.on("error", failure); child.stdin.on("error", failure);
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => { output += chunk; if (output.length > 8192) { child.kill(); failure(); } });
    child.on("close", code => code === 0 && output.trim() ? complete(undefined, output.trim()) : failure());
    child.stdin.end(input, "utf8");
  });
}
function nativeDpapi(exe:string,mode:"seal"|"open",input:string):Promise<string> {
  return new Promise((resolve,reject)=>{
    // Helper was compiled from the bundled source, using Windows CurrentUser
    // ProtectedData. No shell, no arguments containing keys, no environment key.
    const child=spawn(exe,[mode],{windowsHide:true,stdio:["pipe","pipe","ignore"]});
    const chunks:Buffer[]=[];let size=0,finished=false;
    const fail=()=>{if(!finished){finished=true;clearTimeout(timer);reject(Error("Secure local storage unavailable."));}};
    const timer=setTimeout(()=>{child.kill();fail()},10000);
    child.on("error",fail);child.stdin.on("error",fail);
    child.stdout.on("data",b=>{const data=Buffer.from(b);size+=data.length;if(size>12000){child.kill();fail();}else chunks.push(data);});
    child.on("close",code=>{if(finished)return;if(code!==0||!size){fail();return;}finished=true;clearTimeout(timer);resolve(Buffer.concat(chunks).toString("utf8"));});
    child.stdin.end(input,"utf8");
  });
}
export function windowsProtector(): Protector | undefined {
  if(process.platform!=="win32")return;
  const exe=path.resolve("runtime/community-dpapi.exe");
  const marker=path.resolve("runtime/community-dpapi.sha256");
  if(existsSync(exe)||existsSync(marker)){
    // Actual source-first build records the artifact hash. A missing/altered
    // helper is a failed storage capability; never execute or bypass it.
    try {
      const file=lstatSync(exe),hashFile=lstatSync(marker);
      if(!file.isFile()||file.isSymbolicLink()||!hashFile.isFile()||hashFile.isSymbolicLink()||hashFile.size>100||file.size>1024*1024)throw Error("Invalid helper");
      const expected=readFileSync(marker,"utf8").trim();
      if(!/^[a-f0-9]{64}$/.test(expected)||createHash("sha256").update(readFileSync(exe)).digest("hex")!==expected)throw Error("Invalid helper");
      return {seal:value=>nativeDpapi(exe,"seal",value),open:value=>nativeDpapi(exe,"open",value)};
    }catch {
      const unavailable=async(_value:string):Promise<string>=>{throw Error("Secure local storage unavailable.")};
      return {seal:unavailable,open:unavailable};
    }
  }
  return {seal: plain => dpapi("seal",plain),open: sealed => dpapi("open",sealed)};
}
export class CommunityVault {
  private current?:Configuration;
  private remembered=false;
  private unavailable=false;
  readonly file: string;
  private protector?: Protector;
  private readonly memoryOnly:boolean;
  constructor(options: { directory?:string, protector?:Protector, memoryOnly?:boolean }={}) {
    this.file=path.join(options.directory || path.join(os.homedir(), ".lexipet-community"),"provider-v1.dpapi.json");
    this.memoryOnly=!!options.memoryOnly;
    this.protector=this.memoryOnly ? undefined : options.protector || windowsProtector();
  }
  async initialize() {
    if (!this.protector) return;
    // Verify the OS facility before offering persistence. Failure is safe session-only,
    // never a plaintext or platform-policy bypass.
    try {
      const probe="lexipet-community-probe-"+randomBytes(12).toString("hex");
      if(await this.protector.open(await this.protector.seal(probe))!==probe)throw Error("Probe failed");
    } catch { this.protector=undefined;this.unavailable=true;return; }
    try {
      const info=await fs.lstat(this.file);
      if (!info.isFile() || info.isSymbolicLink() || info.size > 12000) throw Error("Invalid vault");
      const parsed=JSON.parse(await fs.readFile(this.file,"utf8"));
      if(parsed.version!==1 || typeof parsed.sealed!=="string" || parsed.sealed.length>10000) throw Error("Invalid vault");
      const cfg=parseConfig(JSON.parse(await this.protector.open(parsed.sealed)));
      if(!cfg) throw Error("Invalid vault");
      this.current=cfg; this.remembered=true;
    } catch(error:any) { if(error?.code!=="ENOENT") this.unavailable=true; }
  }
  status() {
    return { configured:!!this.current, provider:this.current?.provider ?? null,
      model:this.current?.model ?? null, persistence:this.remembered?"windows-protected":"session-only",
      rememberAvailable:!!this.protector, storageUnavailable:this.unavailable,
      providers:providers.map(({id,label})=>({id,label})) };
  }
  // Never exposed by an HTTP handler or serialized.
  forRequest():Configuration|undefined { return this.current ? {...this.current} : undefined; }
  async set(cfg:Configuration,remember:boolean) {
    if(remember) {
      if(!this.protector) throw Error("Secure persistent storage unavailable.");
      const sealed=await this.protector.seal(JSON.stringify(cfg));
      if(!sealed || sealed.length>10000) throw Error("Secure persistent storage unavailable.");
      await fs.mkdir(path.dirname(this.file),{recursive:true,mode:0o700});
      const temp=this.file+"."+randomBytes(8).toString("hex")+".tmp";
      try {
        await fs.writeFile(temp, JSON.stringify({version:1,sealed}), {flag:"wx",mode:0o600});
        await fs.rename(temp,this.file);
      } finally { await fs.rm(temp,{force:true}).catch(()=>{}); }
    } else {
      // A session-only change must not resurrect an old remembered credential on restart.
      if(!this.memoryOnly) await fs.rm(this.file,{force:true});
    }
    this.current={...cfg}; this.remembered=remember; this.unavailable=false;
  }
  async clear() {
    this.current=undefined; this.remembered=false;
    // Failure is surfaced: restart could otherwise restore the previous credential.
    if(!this.memoryOnly) await fs.rm(this.file,{force:true});
    this.unavailable=false;
  }
}
