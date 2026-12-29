(() => {
  if (globalThis.__lexipetForageLoaded) return;
  globalThis.__lexipetForageLoaded = true;
  // Personal-only, opt-in explicit selection on the local Forage reading surface.
  const localSite = /^(127\.0\.0\.1|localhost)$/.test(location.hostname);
  if (localSite && !["http://127.0.0.1:3005","http://localhost:3005"].includes(location.origin)) return;
  let siteLookup = false;
  const sitePreference = chrome.storage.local.get("lexipet_site_lookup").then(values=>{
    siteLookup=values.lexipet_site_lookup===true;
    if(localSite)document.documentElement.dataset.lexipetSiteLookup=String(siteLookup);
  });
  chrome.storage.onChanged.addListener((changes,area)=>{
    if(area==="local"&&changes.lexipet_site_lookup){
      siteLookup=changes.lexipet_site_lookup.newValue===true;
      if(localSite)document.documentElement.dataset.lexipetSiteLookup=String(siteLookup);
      close();
    }
  });

  // Personal lookup input guards
  // Let explicit selection finish before the Web reader's single-click handler opens Insight.
  document.addEventListener("click", event => {
    if(!localSite || !siteLookup || !captureEnabled)return;
    const target=event.target;
    if(target instanceof Element && target.closest('[data-lookup-region]') && !target.closest('input,textarea,select,[contenteditable],button,a'))event.stopPropagation();
  },true);
  let host, selectionTimer;
  let generation = 0;
  const targetLanguage = "en";
  const normalize = (value) =>
    value
      .normalize("NFKC")
      .replace(/[‘’]/g, "'")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase();
  const send = (message) =>
    new Promise((resolve) =>
      chrome.runtime.sendMessage(message, (response) => {
        const error = chrome.runtime.lastError;
        resolve(
          error
            ? { ok: false, error: error.message }
            : response || { ok: false, error: "LexiPet did not respond." },
        );
      }),
    );
  let captureEnabled = true;
  let preferenceUpdated = false;
  const capturePreference = send({ type: "capturePreference" }).then((result) => {
    if (!preferenceUpdated && result.ok)
      captureEnabled = result.data.enabled;
  });
  chrome.runtime.onMessage.addListener((message) => {
    if (message.type !== "capturePreferenceChanged") return;
    preferenceUpdated = true;
    captureEnabled = message.enabled;
    clearTimeout(selectionTimer);
    close(); // Also invalidates pending lookups, so they cannot reopen the card.
  });
  const speak = (value) => {
    if (!window.speechSynthesis) return;
    speechSynthesis.cancel();
    const voice = new SpeechSynthesisUtterance(value);
    voice.lang = "en-US";
    speechSynthesis.speak(voice);
  };
  function selectedWord(selection) {
    const value = selection.toString().normalize("NFKC").trim();
    return value.length <= 100
      ? value.replace(/^[-']+|[-']+$/g, "") || value
      : "";
  }

  function sentenceAround(selection) {
    const range = selection.getRangeAt(0);
    const node =
      range.startContainer.nodeType === Node.TEXT_NODE
        ? range.startContainer.parentElement
        : range.startContainer;
    const block =
      node?.closest?.("p,li,blockquote,figcaption,article,section,div") || node;
    const text = (block?.textContent || selection.toString())
      .replace(/\s+/g, " ")
      .trim();
    let index = Math.max(
      0,
      text.toLowerCase().indexOf(selection.toString().trim().toLowerCase()),
    );
    try {
      const before = document.createRange();
      before.selectNodeContents(block);
      before.setEnd(range.startContainer, range.startOffset);
      index = before.toString().replace(/\s+/g, " ").trimStart().length;
    } catch {}
    const boundaries = [...text.matchAll(/[.!?]["'”’)]?\s+/g)];
    const left = boundaries
      .filter((match) => match.index + match[0].length <= index)
      .at(-1);
    const right = boundaries.find(
      (match) => match.index >= index + selection.toString().trim().length,
    );
    return text
      .slice(
        left ? left.index + left[0].length : 0,
        right ? right.index + right[0].trimEnd().length : text.length,
      )
      .trim()
      .slice(0, 5000);
  }

  function close() {
    generation++;
    host?.remove();
    host = undefined;
  }
  function show(rect, state) {
    host?.remove();
    const element = document.createElement("div");
    host = element;
    element.id = "lexipet-forage-root";
    element.style.cssText = `position:absolute;z-index:2147483647;left:${Math.max(12, Math.min(scrollX + rect.left, document.documentElement.scrollWidth - 362))}px;top:${scrollY + rect.bottom + 10}px`;
    const root = element.attachShadow({ mode: "closed" });
    root.addEventListener("focusin", event => {
      if(event.target instanceof Element && event.target.matches('input,textarea,[contenteditable]')){
        clearTimeout(selectionTimer);
        generation++; // A late lookup must never replace an editor being used.
      }
    });
    // Preserve native paste, dictation/IME and drop defaults, while keeping page shortcuts out.
    for(const type of ['keydown','keypress','keyup','beforeinput','input','compositionstart','compositionupdate','compositionend','paste','cut','drop'])root.addEventListener(type,event=>{
      if(event.target instanceof Element && event.target.closest('input,textarea,[contenteditable]'))event.stopPropagation();
    });
    root.innerHTML = `<style>
    :host{all:initial}*{box-sizing:border-box}[hidden]{display:none!important}
    .card{width:350px;max-height:75vh;overflow:auto;padding:14px;border:1px solid #ffffffcc;border-radius:22px;background:linear-gradient(145deg,#fafaffee,#f5f9ffee);backdrop-filter:blur(18px);color:#26324a;font:14px/1.5 system-ui;box-shadow:0 14px 45px #26315929}
    .top{display:flex;gap:8px;align-items:center;position:sticky;top:-14px;background:#fafaffed;padding:8px 0;z-index:1;backdrop-filter:blur(12px)}
    .word{font-size:23px;font-weight:800;flex:1;overflow-wrap:anywhere}.def{white-space:pre-line;margin:9px 0}.phon,.status,.source{font-size:12px;color:#64748b}.source{font-size:11px}.status{margin:10px 2px}
    .section,.core,.google{margin-top:12px;padding:12px;border:1px solid #e3e8f1aa;border-radius:16px;background:linear-gradient(135deg,#eef2ff99,#fff1f266)}
    .core{margin-top:2px;background:linear-gradient(135deg,#f0f9ff99,#faf5ff88)}.origin{background:linear-gradient(135deg,#ecfdf599,#f0f9ff88)}.google{background:linear-gradient(135deg,#fffbebaa,#fff1f288)}
    h3{font-size:14px;margin:0 0 8px;font-weight:700}p{margin:8px 0}.chinese{font-size:13px;color:#64748b}.concealed{filter:blur(4px);user-select:none}.reveal{display:block;width:100%;text-align:left;background:#ffffff66;border-color:#e2e8f088;color:#64748b}.reveal small{display:block;margin-top:4px;font-size:10px;color:#94a3b8}
    .record{padding:10px;background:#f5f7fcbb;border:1px solid #e2e8f0aa;border-radius:12px;margin:8px 0;font-size:12px}.records{margin-top:14px}.error{color:#b42318}
    button,a,input,textarea{font:inherit}button{cursor:pointer;border:1px solid #dbe2f3;background:#ffffffa8;color:#4f46e5;border-radius:10px;padding:8px;margin:3px 2px}button:disabled{opacity:.5;cursor:wait}a{color:#4f46e5;margin-right:10px}nav{margin-top:12px;font-size:11px}a.search{display:inline-block;background:#ffffffbb;border:1px solid #f3dfbd;border-radius:10px;padding:7px 12px;text-decoration:none;margin:5px 0}
    input,textarea{display:block;width:100%;margin:5px 0 8px;padding:8px;border:1px solid #ffffffcc;border-radius:10px;background:#ffffffaa;color:#334155;resize:vertical}label,.note{font-size:11px;color:#64748b}.remove-context{font-size:11px;padding:3px 5px;float:right}.insight{font-size:13px}.section p{white-space:pre-wrap}mark{background:#e0e7ff;color:#3730a3;border-radius:3px;padding:0 2px}
    .google-presets{display:grid;grid-template-columns:1fr 1fr;gap:7px;margin-bottom:10px}.google-presets a{display:flex;align-items:center;min-height:46px;padding:8px;border:1px solid #ffffffcc;border-radius:12px;font-size:11px;font-weight:600;line-height:1.35;text-decoration:none;margin:0;color:#334155;background:linear-gradient(135deg,#ede9feaa,#fce7f388)}.google-presets a:nth-child(2){background:linear-gradient(135deg,#dbeafeaa,#e0e7ff88)}.google-presets a:nth-child(3){background:linear-gradient(135deg,#d1fae5aa,#e0f2fe88)}.google-presets a:nth-child(4){background:linear-gradient(135deg,#fef3c7aa,#ffe4e688)}
    .google-search-row{display:flex;gap:8px;align-items:stretch}.google-search-row input{flex:1;min-width:0;width:0;margin:0}.google-search-row .search{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;white-space:nowrap;margin:0;padding:7px 10px}
    </style>
    <div class="card"><div class="top"><span class="word"></span><button class="speak" title="Play pronunciation">🔊</button><button class="delete-current" type="button" title="Delete current context" aria-label="Delete current context" hidden><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/></svg></button><button class="close" title="Close" aria-label="Close">×</button></div><section class="core" aria-label="Dictionary Core"><h3>Dictionary Core</h3><div class="phon"></div><div class="def"></div><div class="chinese"><button class="reveal" aria-label="Reveal Chinese definition" aria-expanded="false"><span class="chinese-text concealed" aria-hidden="true"></span><small>Click to reveal / conceal Chinese</small></button></div></section><div class="context" hidden></div><p class="status" role="status"></p><button class="save"></button><details class="capture-editor"><summary>Add context or note</summary><label>Your context · optional<textarea class="manual-context" maxlength="5000" rows="2"></textarea></label><label>Private note · optional<textarea class="capture-note" maxlength="5000" rows="2"></textarea></label></details><section class="google" aria-label="Explore with Google"><h3>Google AI Mode</h3><div class="google-presets" aria-label="Google AI Mode presets"></div><div class="google-search-row"><input aria-label="Google question" maxlength="300" placeholder="What would you like to understand?"><a class="search" aria-label="Search Google" target="_blank" rel="noopener noreferrer">Search ↗</a></div></section><div class="insight"></div><nav aria-label="Other dictionaries"></nav><section class="records" aria-label="Saved contexts"></section></div>`;
    const q = (selector) => root.querySelector(selector);
    q(".word").textContent = state.word;
    q(".def").textContent =
      state.card?.englishDefinition ||
      "English definition is not available in the local dictionary.";
    q(".chinese").hidden = !state.card?.chineseDefinition;
    q(".chinese-text").textContent = state.card?.chineseDefinition || "";
    q(".reveal").onclick = () => {
      const revealed = q(".reveal").getAttribute("aria-expanded") !== "true";
      q(".reveal").setAttribute("aria-expanded", String(revealed));
      q(".reveal").setAttribute(
        "aria-label",
        revealed ? "Conceal Chinese definition" : "Reveal Chinese definition",
      );
      q(".chinese-text").classList.toggle("concealed", !revealed);
      q(".chinese-text").setAttribute("aria-hidden", String(!revealed));
    };
    q(".context").textContent = state.context;
    q(".phon").textContent = [
      state.card?.pos,
      state.card?.ipa || state.phonetic,
    ]
      .filter(Boolean)
      .join(" · ");
    q(".close").onclick = close;
    if (state.validation?.status === "invalid") {
      q(".status").textContent = state.validation.message;
      for (const selector of [
        ".save",
        ".capture-editor",
        ".speak",
        ".delete-current",
        ".google",
        ".core",
        "nav",
        ".context",
        ".def",
        ".chinese",
        ".phon",
        ".records",
      ])
        q(selector).hidden = true;
      document.documentElement.append(element);
      return;
    }
    q(".speak").onclick = () => speak(state.originalForm || state.word);
    // Generated from the same pure query constructor used by Web Insight.
    const google = globalThis.LexiPetGoogleSearch;
    if (google) {
      const selectedText = state.originalForm || state.word;
      const question = q('[aria-label="Google question"]');
      const context = { value: "" };
      context.value = google.googleContext(selectedText, state.context);
      const presets = q(".google-presets");
      for (const preset of google.personalPresets) {
        const link = document.createElement("a");
        link.textContent = preset.label;
        link.dataset.preset = preset.id;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        presets.append(link);
      }
      const updateSearch = () => {
        for (const link of presets.querySelectorAll("a"))
          link.href = google.presetUrl(link.dataset.preset, selectedText, context.value);
        q(".search").href = google.googleSearchUrl(
          selectedText,
          question.value,
          context.value,
        );
      };
      question.oninput = updateSearch;
      question.onkeydown = (event) => {
        if (!google.isGoogleSearchKey(event)) return;
        event.preventDefault();
        event.stopPropagation();
        updateSearch();
        q(".search").click();
      };
      updateSearch();
    } else q(".google").hidden = true;
    const status = (text) => {
      q(".status").textContent = text;
      q(".status").hidden = text.startsWith("Word saved ·");
    };
    let busy = false;
    let captures = state.captures || [];
    let capture = state.capture;
    let current = state.current;
    q(".manual-context").value = capture?.contextSentence || "";
    q(".capture-note").value = capture?.notes || "";
    let contextEdited = false;
    q(".manual-context").oninput = () => {contextEdited = true; q(".save").hidden = false;};
    q(".capture-note").oninput = () => {q(".save").hidden = false;};
    function records() {
      const active = captures.filter((item) => item.active);
      const saved = active.length > 0;
      status(
        state.error ||
          (!current?.active && state.validation?.status === "uncertain"
            ? state.validation.message
            : "") ||
          (saved
            ? `Word saved · ${active.length} contexts. Revisit them below.`
            : captures.length
              ? "Previously collected · no saved contexts remain."
              : "This word has not been saved yet."),
      );
      const button = q(".save");
      button.hidden = !!current?.active || !capture;
      q(".capture-editor").hidden = !capture;
      button.textContent = current
        ? "Restore This Context"
        : state.validation?.status === "uncertain"
          ? "Save anyway"
          : "Save This Context";
      const list = q(".records");
      list.replaceChildren();
      const title = document.createElement("strong");
      title.textContent = "Saved contexts";
      list.append(title);
      if (!active.length) {
        const empty = document.createElement("p");
        empty.className = "note";
        empty.textContent = "No saved contexts yet.";
        list.append(empty);
      }
      active.forEach((item) => {
        const row = document.createElement("div");
        row.className = "record";
        const sentence = document.createElement("p");
        sentence.textContent = item.contextSentence || "Word only";
        if (item.notes) {const note = document.createElement("p"); note.textContent = item.notes; row.append(note);}
        const source = document.createElement("small");
        source.textContent = [
          item.sourceTitle,
          item.capturedAt ? new Date(item.capturedAt).toLocaleDateString() : "",
        ]
          .filter(Boolean)
          .join(" · ");
        row.append(sentence, source);
        list.append(row);
      });
      q(".save").disabled = busy;
      q(".delete-current").hidden = !current?.active;
      q(".delete-current").disabled = busy;
    }
    q(".delete-current").onclick = async () => {
      if (busy || !current?.active) return;
      const deleting = current;
      busy = true;
      state.error = "";
      records();
      status("Deleting this context…");
      const result = await send({ type: "remove", id: deleting.id });
      busy = false;
      if (result.ok) {
        deleting.active = false;
        // A pending request must never close a newer lookup popup.
        if (host === element) close();
      } else {
        state.error =
          (result.error || "Could not delete this context.") +
          " Use the trash button to retry.";
        records();
      }
    };
    q(".save").onclick = async () => {
      if (busy) return;
      busy = true;
      records();
      status("Saving this context…");
      const result = await send({
        type: "capture",
        capture: {
          ...capture,
          contextSentence: q(".manual-context").value.trim(),
          notes: q(".capture-note").value.trim(),
          ...(contextEdited ? {sourceKind:"manual",sourceTitle:"User-provided context",sourceUrl:""} : {}),
          id: contextEdited ? crypto.randomUUID() : current?.id || capture.id,
          restore: true,
          targetLanguage,
          confirmUncertain: state.validation?.status === "uncertain",
        },
      });
      busy = false;
      if (result.ok) {
        current = result.data;
        captures = captures.filter((item) => item.id !== current.id);
        captures.push(current);
        state.error = "";
      } else state.error = result.error + " Click Save/Restore to retry.";
      records();
    };
    for (const [name, url] of [
      ["Cambridge", "https://dictionary.cambridge.org/dictionary/english/"],
      ["Merriam-Webster", "https://www.merriam-webster.com/dictionary/"],
      ["Wiktionary", "https://en.wiktionary.org/wiki/"],
    ]) {
      const a = document.createElement("a");
      a.textContent = name;
      a.href = url + encodeURIComponent(state.word);
      a.target = "_blank";
      a.rel = "noreferrer";
      q("nav").append(a);
    }
    q(".insight").remove();
    q("nav").remove();
    records();
    document.documentElement.append(element);
  }
  document.addEventListener(
    "mousedown",
    (event) => {
      if (host && !host.contains(event.target)) close();
    },
    true,
  );
  async function handleSelection() {
    if(host && document.activeElement===host)return;
    await capturePreference;
    await sitePreference;
    if (!captureEnabled) return;
    const selection = getSelection();
    const selectedNode=selection?.anchorNode?.nodeType===Node.TEXT_NODE?selection.anchorNode.parentElement:selection?.anchorNode;
    if(selectedNode?.closest?.('input,textarea,select,[contenteditable]'))return;
    if(localSite && (!siteLookup || selection?.isCollapsed || !selectedNode?.closest?.('[data-lookup-region]')))return;
    const word = selection && selectedWord(selection);
    if (!word || !selection.rangeCount) return;
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (!rect.width) return;
    const token = ++generation;
    // Google AI word-only capture policy
    const googleGenerated = /(^|\.)google\.[^/]+$/.test(location.hostname) && (new URLSearchParams(location.search).get("udm") === "50" || !!document.querySelector('[role="tab"][aria-selected="true"][aria-label="AI Mode"],[aria-current="page"][aria-label="AI Mode"]'));
    const context = googleGenerated ? "" : sentenceAround(selection);
    const lookup = await send({ type: "lookup", word, targetLanguage });
    if (token !== generation) return;
    if (!lookup.ok)
      return show(rect, {
        word,
        definition: "Open LexiPet first, then select again.",
        context,
        error: lookup.error,
      });
    const entry = lookup.data;
    const validation = entry.validation;
    if (validation?.status === "invalid")
      return show(rect, { word, validation });
    const capture = {
      id: crypto.randomUUID(),
      word: entry.lemma,
      originalForm: word,
      definition: entry.definition,
      phonetic: entry.phonetic || "",
      contextSentence: context && normalize(context) !== normalize(word) ? context : "",
      sourceKind: googleGenerated ? "word-only" : (context && normalize(context) !== normalize(word) ? "web" : "word-only"),
      sourceTitle: googleGenerated ? "" : (document.title || location.hostname).slice(0,500),
      sourceUrl: !googleGenerated && location.href.length <= 3000 ? location.href : "",
      capturedAt: Date.now(),
    };
    let current = entry.captures.find(
      (item) =>
        normalize(item.contextSentence) === normalize(capture.contextSentence),
    );
    let captures = entry.captures;
    let error = "";
    if (!current && validation?.status === "valid") {
      const saved = await send({
        type: "capture",
        capture: { ...capture, targetLanguage },
      });
      if (saved.ok) {
        current = saved.data;
        captures = [...captures, current];
      } else error = saved.error;
    }
    if (token !== generation) return;
    show(rect, {
      ...capture,
      context: capture.contextSentence,
      capture,
      current,
      captures,
      error,
      validation,
      card: entry.card,
      lexical: entry.lexical,
    });
    speak(word);
  }
  function scheduleSelection(event) {
    if (!captureEnabled) return;
    if (host && (host.contains(event.target) || document.activeElement===host)) {
      clearTimeout(selectionTimer);
      return;
    }
    clearTimeout(selectionTimer);
    selectionTimer = setTimeout(handleSelection, 50);
  }
  document.addEventListener("mouseup", scheduleSelection, true);
  document.addEventListener("dblclick", scheduleSelection, true);
})();
