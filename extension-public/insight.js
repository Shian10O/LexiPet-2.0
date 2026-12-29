(() => {
  const labels = [
    "insight.roots",
    "insight.context",
    "insight.usage",
    "insight.background",
  ];
  globalThis.LexiPetPublicInsight = {
    mount(root, state) {
      const tools = root.querySelector(".ai-tools");
      if (!tools) return;
      const buttons = tools.querySelectorAll("[data-ai-feature]"),
        input = tools.querySelector("input"),
        search = tools.querySelector(".search"),
        notice = tools.querySelector(".ai-status");
      let port = null,
        pending = false,
        timer = null;
      const locale = (s) => s; // actual language observer handles UI translation.
      const answer = document.createElement("section"),
        status = document.createElement("p"),
        cancel = document.createElement("button"),
        body = document.createElement("div"),
        meta = document.createElement("p");
      answer.setAttribute("aria-label", "AI answer");
      answer.style.cssText =
        "border:1px solid #e3e8f1aa;border-radius:16px;padding:12px;height:260px;overflow:auto;color:#334155;font-size:12px";
      body.className = "ai-generated-answer";
      answer.hidden = true;
      cancel.textContent = locale("Cancel");
      cancel.type = "button";
      meta.style.cssText = "font-size:10px;color:#64748b";
      status.setAttribute("role", "status");
      answer.append(status, cancel, body, meta);
      tools.append(answer);
      const controls = (disabled) => {
        for (const b of buttons) b.disabled = disabled;
        search.disabled = disabled;
        input.disabled = disabled;
      };
      let enabled = false,
        accessReason = "Checking AI access…";
      async function refreshAccess() {
        if (pending) return;
        try {
          const r = await chrome.runtime.sendMessage({ type: "ai-access" });
          enabled = !!(r?.ok && r.data?.enabled);
          const reasons = {
            configuration_missing: "Add your API key in LexiPet Settings to use optional AI.",
            admin_required:
              "Connect the extension in your local LexiPet app first.",
            extension_not_connected: "Connect this extension in LexiPet first.",
            stopped: "AI has been paused.",
          };
          accessReason =
            reasons[r?.data?.reason] || "AI access is unavailable.";
        } catch {
          enabled = false;
          accessReason = "Reload the extension and this reading page.";
        }
        controls(!enabled);
        notice.hidden = enabled;
        notice.textContent = locale(accessReason);
      }
      refreshAccess();
      const accessTimer = setInterval(refreshAccess, 15000);
      function stop() {
        port?.disconnect();
        port = null;
        clearTimeout(timer);
        pending = false;
        cancel.hidden = true;
        controls(!enabled);
      }
      cancel.onclick = () => {
        stop();
        status.textContent =
          "Cancelled. This request may already have incurred charges.";
      };
      function run(featureId) {
        if (pending || !enabled) return;
        pending = true;
        controls(true);
        input.disabled = false;
        answer.hidden = false;
        body.replaceChildren();
        meta.textContent = "";
        status.textContent = "Preparing an answer…";
        cancel.hidden = false;
        answer.style.background = globalThis.LexiPetAiAnswer.aiAnswerBackground(
          buttons,
          featureId,
        );
        port = chrome.runtime.connect({ name: "lexipet-ai" });
        let text = "",
          complete = false;
        timer = setTimeout(
          () =>
            (status.textContent =
              "This answer is taking a little longer. You can cancel at any time."),
          15000,
        );
        port.onMessage.addListener((event) => {
          if (event.type === "start")
            meta.textContent = event.modelId + " · " + event.promptId;
          if (event.type === "delta") {
            clearTimeout(timer);
            text += event.text;
            status.textContent = "";
            globalThis.LexiPetAiAnswer.renderAiMarkdown(body, text);
          }
          if (event.type === "error") {
            status.textContent = event.message;
            stop();
          }
          if (event.type === "complete") {
            complete = true;
            status.textContent = "";
            stop();
          }
        });
        port.onDisconnect.addListener(() => {
          if (pending) {
            status.textContent = complete
              ? ""
              : "The connection was interrupted. Please try again later.";
            pending = false;
            clearTimeout(timer);
            cancel.hidden = true;
            controls(!enabled);
          }
        });
        port.postMessage({
          featureId,
          entry: "extension.insight",
          requestId: crypto.randomUUID(),
          input: {
            targetWord: state.originalForm || state.word,
            originalContext: state.context || "",
            question: input.value,
          },
        });
      }
      buttons.forEach((b, i) => (b.onclick = () => run(labels[i])));
      search.onclick = () =>
        run(input.value.trim() ? "insight.question" : "insight.combined");
      input.onkeydown = (e) => {
        if (
          e.key === "Enter" &&
          !e.isComposing &&
          !pending &&
          !search.disabled
        ) {
          e.preventDefault();
          run(input.value.trim() ? "insight.question" : "insight.combined");
        }
      };
      // Removing the original flyout must abort upstream and release its request slot.
      const observer = new MutationObserver(() => {
        if (!root.host?.isConnected) {
          stop();
          clearInterval(accessTimer);
          observer.disconnect();
        }
      });
      observer.observe(document.documentElement, { childList: true });
    },
  };
})();
