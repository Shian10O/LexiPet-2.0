(() => {
  if (window !== top || location.origin !== LEXIPET_PUBLIC_ORIGIN) return;
  const peer = {
    extensionId: chrome.runtime.id,
    version: chrome.runtime.getManifest().version,
    origin: location.origin,
    protocol: 2,
  };
  let synchronizing = false;
  async function syncAiSession() {
    if (synchronizing || document.visibilityState === "hidden") return;
    synchronizing = true;
    try {
      const connection = await chrome.runtime.sendMessage({type:"publicBridge",action:"status"});
      if (!connection?.ok || !connection.data?.connected) return;
      const sessionResponse = await fetch("/api/community/session", { credentials:"same-origin", cache:"no-store" });
      if (!sessionResponse.ok) throw Error("Local session unavailable");
      const {csrf} = await sessionResponse.json();
      const response = await fetch("/api/ai/extension-session", {
        method:"POST", credentials:"same-origin", headers:{"Content-Type":"application/json","X-Lexi-CSRF":csrf}, body:JSON.stringify({extensionId:chrome.runtime.id}),
      });
      const session = response.ok ? await response.json() : null;
      await chrome.runtime.sendMessage({type:"publicBridge",action:"ai-session",payload:session});
    } catch {
      await chrome.runtime.sendMessage({type:"publicBridge",action:"ai-session",payload:null}).catch(()=>{});
    } finally {
      synchronizing = false;
    }
  }
  syncAiSession();
  document.addEventListener("lexipet-ai-access-ready", syncAiSession);
  window.addEventListener("focus", syncAiSession);
  setInterval(syncAiSession, 30000);
  window.addEventListener("message", (e) => {
    const m = e.data;
    if (
      e.source !== window ||
      e.origin !== location.origin ||
      m?.source !== "lexipet-public-web-v2" ||
      m.protocol !== 2 ||
      typeof m.id !== "string" ||
      m.id.length > 100 ||
      ![
        "hello",
        "status",
        "connect",
        "captures",
        "language",
        "remove",
        "analysis",
        "notes",
      ].includes(m.action)
    )
      return;
    if (m.action === "hello") {
      window.postMessage(
        {
          source: "lexipet-public-extension-v2",
          protocol: 2,
          id: m.id,
          peer,
          ok: true,
          data: { peer },
        },
        location.origin,
      );
      return;
    }
    if (m.extensionId !== chrome.runtime.id) return;
    chrome.runtime.sendMessage(
      { type: "publicBridge", action: m.action, payload: m.payload },
      (reply) => {
        if (m.action === "connect" && reply?.ok) syncAiSession();
        window.postMessage(
          {
            source: "lexipet-public-extension-v2",
            protocol: 2,
            peer,
            id: m.id,
            ...(chrome.runtime.lastError
              ? {
                  ok: false,
                  error: "Reload this tab after installing the extension.",
                }
              : reply),
          },
          location.origin,
        );
      },
    );
  });
  chrome.runtime.onMessage.addListener((m) => {
    if (m.type === "public-captures-changed")
      window.postMessage(
        {
          source: "lexipet-public-extension-v2",
          protocol: 2,
          peer,
          changed: true,
        },
        location.origin,
      );
  });
})();
