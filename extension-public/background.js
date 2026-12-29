importScripts("config.js", "aiAnswer.js");
const STORE = "lexipet_public_captures_v1:" + LEXIPET_PUBLIC_ORIGIN,
  CONNECTED = "lexipet_public_connected_v1:" + LEXIPET_PUBLIC_ORIGIN,
  LANG = "lexipet_plugin_language_v1";
let queue = Promise.resolve();
const AI_SESSION = "lexipet_public_ai_session:" + LEXIPET_PUBLIC_ORIGIN;
const sessionStore = () => chrome.storage.session;
async function aiHeaders() {
  const s = (await sessionStore()?.get(AI_SESSION))?.[AI_SESSION];
  return s?.kind === "extension" && s.expiresAt > Date.now() ? {"x-lexipet-extension-session":s.token} : {};
}

const normalize = (s) =>
  String(s || "")
    .normalize("NFKC")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
const trusted = (sender) =>
  sender.frameId === 0 &&
  (() => {
    try {
      return new URL(sender.url).origin === LEXIPET_PUBLIC_ORIGIN;
    } catch {
      return false;
    }
  })();
const read = async () => (await chrome.storage.local.get(STORE))[STORE] || [];
const connected = async () =>
  !!(await chrome.storage.local.get(CONNECTED))[CONNECTED];
async function lookup(word) {
  if (typeof word !== "string" || !word.trim() || word.length > 100)
    throw Error("Select one word.");
  const r = await fetch(
    LEXIPET_PUBLIC_ORIGIN +
      "/api/extension/lookup?word=" +
      encodeURIComponent(word),
    { signal: AbortSignal.timeout(8000) },
  );
  if (!r.ok) throw Error("Dictionary unavailable.");
  const entry = await r.json();
  return {
    ...entry,
    validation: {
      status: entry.found ? "valid" : "uncertain",
      message: entry.found
        ? ""
        : "No local dictionary entry yet. You can still save this word.",
    },
    captures: (await read()).filter((c) => c.word === entry.lemma),
  };
}
async function changed() {
  for (const tab of await chrome.tabs.query({
    url: LEXIPET_PUBLIC_ORIGIN + "/*",
  }))
    chrome.tabs
      .sendMessage(tab.id, { type: "public-captures-changed" })
      .catch(() => {});
}
async function mutate(fn) {
  const work = queue.then(async () => {
    const rows = await read(),
      value = await fn(rows);
    if (rows.length > 5000)
      throw Error("Local collection limit reached. Export a backup first.");
    await chrome.storage.local.set({ [STORE]: rows });
    await changed();
    return value;
  });
  queue = work.catch(() => {});
  return work;
}
async function dispatch(m, sender) {
  if (sender.id !== chrome.runtime.id) throw Error("Unknown sender.");
  if (m.type === "ai-access")
    return (await connected()) && (await aiHeaders())["x-lexipet-extension-session"]
      ? (
          await fetch(LEXIPET_PUBLIC_ORIGIN + "/api/ai/access", {
            credentials: "include",
            headers: await aiHeaders(),
          })
        ).json()
      : { enabled: false, reason: "extension_not_connected" };
  if (sender.id !== chrome.runtime.id) throw Error("Unknown sender.");
  if (m.type === "publicBridge") {
    if (!trusted(sender))
      throw Error("Only the connected LexiPet site can access these records.");
    if (m.action === "ai-session") {
      if (!sessionStore()) return { ok: false };
      const v = m.payload;
      if (
        v &&
        typeof v.token === "string" &&
        v.token.length <= 512 &&
        v.kind === "extension" && v.expiresAt > Date.now()
      )
        await sessionStore().set({ [AI_SESSION]: {token:v.token,expiresAt:v.expiresAt,kind:"extension"} });
      else await sessionStore().remove(AI_SESSION);
      return { ok: true };
    }
    if (m.action === "status")
      return { connected: await connected(), origin: LEXIPET_PUBLIC_ORIGIN };
    if (m.action === "connect") {
      await chrome.storage.local.set({
        [CONNECTED]: true,
        [LANG]: m.payload?.language === "en" ? "en" : "zh-CN",
      });
      return { connected: true };
    }
    if (!(await connected())) throw Error("Click Connect extension first.");
    if (m.action === "language") {
      if (!["en", "zh-CN"].includes(m.payload?.language))
        throw Error("Invalid language.");
      await chrome.storage.local.set({ [LANG]: m.payload.language });
      return { ok: true };
    }
    if (m.action === "captures") return { captures: await read() };
    if (m.action === "remove")
      return mutate((rows) => {
        const row = rows.find((c) => c.id === m.payload?.id);
        if (!row) throw Error("Context not found.");
        row.active = false;
        row.updatedAt = Date.now();
        return { ok: true };
      });
    if (m.action === "analysis")
      return mutate((rows) => {
        const row = rows.find((c) => c.id === m.payload?.id),
          analysis = m.payload?.analysis;
        if (
          !row ||
          analysis?.word !== row.word ||
          JSON.stringify(analysis).length > 64000
        )
          throw Error("Invalid analysis.");
        row.analysis = analysis;
        row.updatedAt = Date.now();
        return { ok: true };
      });
    if (m.action === "notes")
      return mutate((rows) => {
        if (
          typeof m.payload?.notes !== "string" ||
          m.payload.notes.length > 5000
        )
          throw Error("Invalid note.");
        const at = Date.now();
        for (const row of rows.filter((c) => c.word === m.payload.word)) {
          row.wordNotes = m.payload.notes;
          row.wordNotesUpdatedAt = at;
        }
        return { updatedAt: at };
      });
    throw Error("Unsupported action.");
  }
  if (m.type === "status") {
    if (!(await connected())) return { connection: "unconnected" };
    try {
      const response = await fetch(LEXIPET_PUBLIC_ORIGIN + "/healthz", {
        cache: "no-store", signal: AbortSignal.timeout(5000),
      });
      const health = response.ok && await response.json();
      if (health?.ok === true && health.mode === "public-demo")
        return { connected: true, connection: "connected" };
    } catch {}
    return { connection: "failed" };
  }
  if (m.type === "capturePreference")
    return {
      enabled:
        (await chrome.storage.local.get("lexipet_capture_enabled"))
          .lexipet_capture_enabled !== false,
    };
  if (m.type === "captures") return { captures: await read() };
  if (m.type === "lookup") return lookup(m.word);
  if (m.type === "capture")
    return mutate(async (rows) => {
      if (!(await connected()))
        throw Error("Open LexiPet and click Connect extension first.");
      const input = m.capture;
      if (
        !input ||
        typeof input.id !== "string" ||
        !Number.isSafeInteger(input.capturedAt) ||
        typeof input.contextSentence !== "string" ||
        input.contextSentence.length > 5000 ||
        (typeof input.notes === "string" && input.notes.length > 5000)
      )
        throw Error("Invalid capture.");
      const entry = await lookup(input.originalForm || input.word);
      if (!entry.found && !input.confirmUncertain)
        throw Error("Confirm Save anyway first.");
      const old = rows.find(
        (c) =>
          normalize(c.word) === normalize(entry.lemma) &&
          normalize(c.contextSentence) === normalize(input.contextSentence),
      );
      const source = input.sourceUrl ? new URL(input.sourceUrl) : null;
      if (source && !["https:", "http:"].includes(source.protocol))
        throw Error("Invalid source.");
      const next = {
        id: old?.id || input.id,
        word: entry.lemma,
        originalForm: input.originalForm || input.word,
        definition: entry.definition,
        phonetic: entry.phonetic || "",
        contextSentence: input.contextSentence.trim(),
        notes: input.notes || "",
        sourceKind: input.sourceKind || "web",
        sourceTitle: String(input.sourceTitle || "").slice(0, 500),
        sourceUrl: source ? source.origin + source.pathname : "",
        capturedAt: old?.capturedAt || input.capturedAt,
        firstCollectedAt: old?.firstCollectedAt || input.capturedAt,
        lastEncounteredAt: old?.lastEncounteredAt || input.capturedAt,
        encounterCount: old?.encounterCount || 1,
        active: old ? old.active || input.restore === true : true,
        updatedAt: Date.now(),
        ...(old?.analysis ? { analysis: old.analysis } : {}),
      };
      const i = rows.findIndex((c) => c.id === next.id);
      if (i < 0) rows.push(next);
      else rows[i] = { ...old, ...next };
      return next;
    });
  if (m.type === "remove")
    return mutate((rows) => {
      const row = rows.find((c) => c.id === m.id);
      if (row) {
        row.active = false;
        row.updatedAt = Date.now();
      }
      return { ok: true };
    });
  throw Error("AI is not available in Public Demo.");
}
chrome.runtime.onMessage.addListener((m, sender, reply) => {
  dispatch(m, sender)
    .then((data) => reply({ ok: true, data }))
    .catch((e) => reply({ ok: false, error: e.message }));
  return true;
});

chrome.runtime.onConnect.addListener((port) => {
  if (
    port.name !== "lexipet-ai" ||
    port.sender?.id !== chrome.runtime.id ||
    port.sender?.frameId !== 0
  ) {
    port.disconnect();
    return;
  }
  const controller = new AbortController();
  let started = false;
  port.onDisconnect.addListener(() => controller.abort());
  const send = (event) => {
    try {
      port.postMessage(event);
    } catch {
      controller.abort();
    }
  };
  port.onMessage.addListener(async (message) => {
    if (started) return;
    started = true;
    try {
      if (!(await connected()) || !(await aiHeaders())["x-lexipet-extension-session"]) throw Error("请先在 LexiPet 连接插件。");
      const response = await fetch(LEXIPET_PUBLIC_ORIGIN + "/api/ai/insight", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json", ...(await aiHeaders()) },
        body: JSON.stringify(message),
        signal: controller.signal,
      });
      await globalThis.LexiPetAiAnswer.pumpAiEvents(
        response,
        send,
        controller.signal,
      );
    } catch (e) {
      if (!controller.signal.aborted)
        send({ type: "error", message: e.message });
    }
  });
});
