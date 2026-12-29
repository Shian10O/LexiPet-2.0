// Shared Web/extension stream decoder and safe DOM Markdown. Never evaluates HTML.
export async function pumpAiEvents(response, onEvent, signal) {
  if (!response.ok) {
    let message = "AI 暂不可用，请稍后再试。";
    try {
      message = (await response.json()).error || message;
    } catch {}
    throw Error(message);
  }
  const reader = response.body.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      signal?.throwIfAborted();
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let i;
      while ((i = buffer.indexOf("\n\n")) >= 0) {
        const frame = buffer.slice(0, i);
        buffer = buffer.slice(i + 2);
        for (const line of frame.split("\n"))
          if (line.startsWith("data: ")) onEvent(JSON.parse(line.slice(6)));
      }
    }
  } finally {
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}
export function renderAiMarkdown(host, text) {
  const fragment = document.createDocumentFragment();
  const inline = (node, line) => {
    const parts = line.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
    for (const part of parts) {
      let el;
      if (part.startsWith("**") && part.endsWith("**")) {
        el = document.createElement("strong");
        el.textContent = part.slice(2, -2);
      } else if (part.startsWith("`") && part.endsWith("`")) {
        el = document.createElement("code");
        el.textContent = part.slice(1, -1);
      } else if (part.startsWith("*") && part.endsWith("*")) {
        el = document.createElement("em");
        el.textContent = part.slice(1, -1);
      } else el = document.createTextNode(part);
      node.append(el);
    }
  };
  for (const line of text.split("\n")) {
    const h = line.match(/^#{1,6}\s+(.*)/),
      list = line.match(/^\s*(?:[-*]|\d+[.)])\s+(.*)/);
    const el = document.createElement(h ? "h4" : list ? "p" : "p");
    el.style.cssText = "margin:.55em 0;line-height:1.7;overflow-wrap:anywhere";
    if (h) el.style.fontWeight = "700";
    inline(el, h ? h[1] : list ? "• " + list[1] : line);
    fragment.append(el);
  }
  host.replaceChildren(fragment);
}
export function aiAnswerBackground(buttons, featureId) {
  const index = [
    "insight.roots",
    "insight.context",
    "insight.usage",
    "insight.background",
  ].indexOf(featureId);
  if (index >= 0 && buttons[index])
    return getComputedStyle(buttons[index]).backgroundImage;
  return "linear-gradient(120deg, #f9e6edaa, #e1f2e8aa, #fff0d9aa, #eee8fbaa)";
}
