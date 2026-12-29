import React, { useEffect, useState } from "react";
import type { CaptureSnapshot } from "../services/captureSync";
import { personalExtensionStatus } from "../services/personalExtensionStatus";
import { publicExtensionRequest } from "../services/publicExtension";
import { getInterfaceLanguage, tUi, useInterfaceLanguage } from "../services/interfaceLanguage";

type Status = "checking" | "connected" | "disconnected" | "unknown";
const labels: Record<Status,string> = {
  checking: "Checking connection…", connected: "Connected",
  disconnected: "Not connected", unknown: "Connection not verified",
};
const colors: Record<Status,string> = {
  checking: "border-slate-200 bg-slate-100", unknown: "border-slate-200 bg-slate-100",
  connected: "border-emerald-200 bg-emerald-50", disconnected: "border-rose-200 bg-rose-50",
};

const lastVerified = new Map<boolean, {status: Status; version: string}>();

export default function PublicExtensionInstall({ wordCount = 0, onSync, personal = false, tutorial = false }: {
  wordCount?: number; onSync?: (captures: CaptureSnapshot[]) => void; personal?: boolean; tutorial?: boolean;
}) {
  const language = useInterfaceLanguage();
  const [status, setStatus] = useState<Status>(tutorial ? lastVerified.get(personal)?.status ?? "unknown" : "checking");
  const [open, setOpen] = useState(() => !tutorial && localStorage.getItem("lexipet_extension_help_v1") === "open");
  const [version, setVersion] = useState(tutorial ? lastVerified.get(personal)?.version ?? "" : "");
  const [message, setMessage] = useState("");
  const [captureCount, setCaptureCount] = useState<number>();

  function report(next: Status, extensionVersion = "") {
    lastVerified.set(personal,{status:next,version:extensionVersion});
    setStatus(next);
    setVersion(extensionVersion);
    if (next !== "checking" && localStorage.getItem("lexipet_extension_help_v1") === null) {
      const initiallyOpen = next === "disconnected" || next === "unknown";
      localStorage.setItem("lexipet_extension_help_v1", initiallyOpen ? "open" : "closed");
      setOpen(initiallyOpen);
    }
  }

  async function check(accept: () => boolean = () => true) {
    try {
      const state = personal
        ? await personalExtensionStatus()
        : await publicExtensionRequest<{connected: boolean;version: string}>("status");
      if (accept()) report(!state ? "unknown" : state.connected ? "connected" : "disconnected", state?.version);
    } catch {
      if (accept()) report("unknown");
    }
  }

  useEffect(() => {
    if (tutorial) return;
    let active = true;
    const refresh = () => void check(() => active);
    refresh();
    const timer = setInterval(refresh, 15000);
    window.addEventListener("focus", refresh);
    const changed=(e:MessageEvent)=>{if(e.source===window&&e.origin===location.origin&&e.data?.source==="lexipet-public-extension-v2"&&e.data?.protocol===2&&e.data?.changed===true)refresh();};
    window.addEventListener("message",changed);
    return () => { active = false; clearInterval(timer); window.removeEventListener("focus",refresh); window.removeEventListener("message",changed); };
  }, [personal,tutorial]);
  useEffect(() => {
    if (!tutorial && !personal && status === "connected")
      publicExtensionRequest("language",{language}).catch(() => {});
  }, [personal,status,language,tutorial]);

  const connect = async () => {
    setStatus("checking");
    setMessage("");
    if (personal) { await check(); return; }
    try {
      const result = await publicExtensionRequest<any>("connect",{language:getInterfaceLanguage()});
      const verified = await publicExtensionRequest<any>("status");
      const snapshot = await publicExtensionRequest<any>("captures");
      if (!result.connected || !verified.connected || result.extensionId !== verified.extensionId ||
          snapshot.extensionId !== verified.extensionId || !Array.isArray(snapshot.captures))
        throw Error("The collection could not be connected. Reload the extension and try again.");
      onSync?.(snapshot.captures);
      setCaptureCount(snapshot.captures.filter((capture: CaptureSnapshot) => capture.active).length);
      report("connected",verified.version);
      setOpen(false);
      window.dispatchEvent(new Event("lexipet-public-connected"));
    } catch (error) {
      report("unknown");
      setMessage(error instanceof Error ? error.message : "Connection not verified");
    }
  };

  return <section aria-label={tUi("Browser Extension")} className="text-sm">
    <div className={"flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 " + colors[status]}>
      <button type="button" disabled={tutorial} aria-expanded={open} className="flex flex-wrap items-center gap-2 py-1" onClick={() => {
        localStorage.setItem("lexipet_extension_help_v1", open ? "closed" : "open");
        setOpen(!open);
      }}>
        <span aria-hidden="true">{open ? "▾" : "▸"}</span>
        <strong>{tUi("Browser Extension")}</strong>
        <span role="status">{tUi(labels[status])}</span>
      </button>
      {status !== "connected" && <button type="button" disabled={tutorial || status === "checking"} className="rounded-lg border bg-white/70 px-3 py-1"
        onClick={connect}>{tUi(personal ? "Check connection" : "Connect extension")}</button>}
    </div>
    {open && <div className="space-y-2 px-3 py-3 text-slate-600">
      <ol className="list-decimal space-y-2 pl-5">
        {personal ? <>
          <li>{language === "en" ? "Open Chrome and enter chrome://extensions in the address bar." : "打开谷歌浏览器，在地址栏输入 chrome://extensions。"}</li>
          <li>{language === "en" ? "Find your installed Mini Lexi and click 【Reload】." : "找到已安装的 Mini Lexi，点击【重新加载】。"}</li>
          <li>{language === "en" ? "Refresh LexiPet and your reading page, then click 【Check connection】 above." : "刷新 LexiPet 和阅读页面，再点击上方【检查连接】。"}</li>
        </> : <>
          <li><a className="underline" href="/downloads/lexipet-public-extension.zip" download>{language === "en" ? "Click 【Download extension】 to save the ZIP file." : "点击【下载扩展】保存压缩包。"}</a></li>
          <li>{language === "en" ? "Right-click the downloaded ZIP file and choose 【Extract All】. Keep the extracted folder in a permanent location." : "右键点击下载的压缩包，选择【全部解压缩】，将解压后的文件夹保存在固定位置。"}</li>
          <li>{language === "en" ? "Open Chrome and enter chrome://extensions in the address bar." : "打开谷歌浏览器，在地址栏输入 chrome://extensions。"}</li>
          <li>{language === "en" ? "Turn on 【Developer mode】 in the top-right corner." : "打开右上角【开发者模式】。"}</li>
          <li>{language === "en" ? "Click 【Load unpacked】, select the extracted folder containing manifest.json, then click 【Select Folder】." : "点击【加载已解压的扩展程序】，选中包含 manifest.json 的解压后文件夹，再点击【选择文件夹】。"}</li>
          <li>{language === "en" ? "Refresh this LexiPet page and click 【Connect extension】 above. The status will show 【Connected】 after verification." : "刷新此 LexiPet 页面，点击上方【连接扩展】。验证成功后，状态会显示【已连接】。"}</li>
        </>}
        <li>{language === "en" ? "Click Chrome’s 【Extensions】 puzzle icon, then click 【Pin】 next to LexiPet. Refresh your reading page before collecting words." : "点击浏览器工具栏的【扩展程序】拼图图标，再点击 LexiPet 旁的【固定】。刷新阅读页面后即可采集单词。"}</li>
      </ol>
      {version && <p>{version} · {location.origin}</p>}
      {captureCount !== undefined && <p>{tUi("Saved extension contexts")}: {captureCount} · {tUi("Words on this page")}: {wordCount}</p>}
      {message && <p role="status">{tUi(message)}</p>}
    </div>}
  </section>;
}

