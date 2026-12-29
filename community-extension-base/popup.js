const SERVICE_ORIGIN = "http://127.0.0.1:3005";
const send = (message) =>
  new Promise((resolve) =>
    chrome.runtime.sendMessage(message, (response) => {
      const error = chrome.runtime.lastError;
      resolve(
        error ? { ok: false, error: error.message } : response || { ok: false },
      );
    }),
  );
const status = document.querySelector("#status"),
  key = "lexipet_capture_enabled",
  connection = document.querySelector("#connection");
document.querySelector("#version").textContent = "5.1 test";
let enabled = true,
  running;
const render = () => {
  status.classList.toggle("paused", !enabled);
  status.setAttribute("aria-pressed", String(enabled));
  document.querySelector("#status-icon").textContent = enabled ? "✓" : "Ⅱ";
  document.querySelector("#status-label").textContent = enabled
    ? "Lexi is ready to collect"
    : "Lexi is taking a break";
  document.querySelector("#status-hint").textContent = enabled
    ? "Click anywhere here to pause."
    : "Click anywhere here to resume.";
  connection.textContent =
    running === undefined
      ? "Connecting to your LexiPet…"
      : running
        ? "Connected to your local LexiPet."
        : "LexiPet is offline. Open it to save new words.";
  connection.classList.toggle("offline", running === false);
};
(async () => {
  enabled = (await chrome.storage.local.get(key))[key] !== false;
  render();
  status.disabled = false;
  const result = await send({ type: "status" });
  running = !!result.ok;
  render();
  if (result.ok) {
    const list = await send({ type: "captures" });
    if (list.ok && Array.isArray(list.data?.captures))
      document.querySelector("#count").textContent =
        `${list.data.captures.filter((item) => item.active).length} saved browser contexts`;
  }
})().catch(() => {
  connection.textContent =
    "Could not read capture settings. Reopen to try again.";
});
status.onclick = async () => {
  status.disabled = true;
  try {
    const next = !enabled;
    await chrome.storage.local.set({ [key]: next });
    enabled = next;
    render();
  } catch {
    connection.textContent = "Could not change capture. Please try again.";
  } finally {
    status.disabled = false;
  }
};
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes[key]) {
    enabled = changes[key].newValue !== false;
    render();
  }
});
const site = document.querySelector("#site-lookup");
chrome.storage.local
  .get("lexipet_site_lookup")
  .then((v) => (site.checked = v.lexipet_site_lookup === true));
site.onchange = () =>
  chrome.storage.local.set({ lexipet_site_lookup: site.checked });
document.querySelector("#open").onclick = async () => {
  const alternate = SERVICE_ORIGIN.replace("127.0.0.1", "localhost");
  try {
    const tabs = await chrome.tabs.query({
      url: [SERVICE_ORIGIN + "/*", alternate + "/*"],
    });
    const existing = tabs.find((t) => t.active) || tabs[0];
    if (existing) {
      await chrome.tabs.update(existing.id, { active: true });
      if (existing.windowId !== undefined)
        await chrome.windows.update(existing.windowId, { focused: true });
      return;
    }
  } catch {
    /* A tab can close between query and activation. */
  }
  await chrome.tabs.create({ url: SERVICE_ORIGIN + "/" });
};
