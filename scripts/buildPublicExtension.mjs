import {verifyExtensionDirectory} from "./verifyExtensionDirectory.mjs";
import fs from "node:fs";
import crypto from "node:crypto";
import path from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
export function buildPublicExtension(
  origin = `http://127.0.0.1:${Number(process.env.LEXIPET_COMMUNITY_PORT || 4240)}`,
  out = ".local/public-extension",
) {
  const u = new URL(origin);
  if (u.origin !== origin || u.protocol !== "http:" || u.hostname !== "127.0.0.1" || !u.port) throw Error("Community extension requires its fixed local IPv4 origin.");
  fs.mkdirSync(out, { recursive: true });
  const base = "community-extension-base";
  for (const f of [
    "popup.html",
    "popup.css",
    "popup.js",
    "pet.js",
    "companion-icon.png",
    "THIRD_PARTY_NOTICES.txt",
  ])
    fs.copyFileSync(path.join(base, f), path.join(out, f));
  const raw = fs.readFileSync("services/interfaceMessages.ts", "utf8"),
    map = Function(
      "return (" + raw.slice(raw.indexOf("{"), raw.lastIndexOf(";")) + ")",
    )();
  Object.assign(map, {
    "Right here with you.": "就在这里陪着你。",
    "A little company, wherever you read.": "读到哪里，都有一点陪伴。",
    "Lexi is ready to collect": "Lexi 准备好采集啦",
    "Lexi is taking a break": "Lexi 正在休息",
    "Reading preference": "阅读偏好",
    "Go play with Lexi": "打开 LexiPet",
    "Connected to your local LexiPet.": "已连接 LexiPet。",
    "LexiPet is offline. Open it to save new words.":
      "请打开 LexiPet 并点击连接插件。",
    "Dictionary Core": "词典释义",
    "Save This Context": "保存此语境",
    "Restore This Context": "恢复此语境",
    "Add context or note": "添加语境或笔记",
    "Your context · optional": "你的语境 · 可选",
    "Private note · optional": "个人笔记 · 可选",
  });
  fs.writeFileSync(
    out + "/locale-messages.js",
    "globalThis.LexiPetPluginMessages=" + JSON.stringify(map) + ";",
  );
  let locale = fs
    .readFileSync("community-extension-base/interfaceLanguage.js", "utf8")
    .replace(
      "let language='zh-CN'",
      "let language=chrome.i18n.getUILanguage().startsWith('zh')?'zh-CN':'en'",
    )
    .replace(
      "language=v[key]==='en'?'en':'zh-CN'",
      "language=v[key]==='en'?'en':v[key]==='zh-CN'?'zh-CN':language",
    );
  const start = locale.indexOf("  function controls("),
    end = locale.indexOf("  const ready=", start);
  locale =
    locale.slice(0, start) +
    "  function controls(root){observe(root); }\n" +
    locale.slice(end);
  locale = locale.replace(
    "style,script,textarea,input,option,",
    "style,script,textarea,input,option,.ai-generated-answer,",
  );
  fs.writeFileSync(out + "/interfaceLanguage.js", locale);
  fs.writeFileSync(
    out + "/config.js",
    "globalThis.LEXIPET_PUBLIC_ORIGIN=" + JSON.stringify(origin) + ";",
  );
  let aiShared = fs
    .readFileSync("public/aiAnswer.js", "utf8")
    .replaceAll("export function", "function")
    .replaceAll("export async function", "async function");
  fs.writeFileSync(
    out + "/aiAnswer.js",
    "(()=>{" +
      aiShared +
      ";globalThis.LexiPetAiAnswer={pumpAiEvents,renderAiMarkdown,aiAnswerBackground};})();",
  );
  fs.copyFileSync("extension-public/insight.js", out + "/insight.js");
  for (const f of ["background.js", "bridge.js"])
    fs.copyFileSync("extension-public/" + f, out + "/" + f);
  let content = fs.readFileSync(base + "/content.js", "utf8");
  content = content.replace(
    'if (localSite && !["http://127.0.0.1:3005","http://localhost:3005"].includes(location.origin)) return;',
    "if(location.origin===LEXIPET_PUBLIC_ORIGIN)return;\n  if(localSite)return;",
  );
  const a = content.indexOf("    // Generated from the same pure query"),
    b = content.indexOf("    const status =", a);
  content =
    content.slice(0, a) +
    "    // Keep the original panels; access is resolved by the shared runtime.\n    globalThis.LexiPetPluginLocale.controls(root);\n    globalThis.LexiPetPublicInsight.mount(root,state);\n" +
    content.slice(b);
  content = content.replace(
    /<section class="google" aria-label="Explore with Google">[\s\S]*?<\/section>/,
    '<section class="ai-tools" aria-label="AI lookup"><div class="google-presets">' +
      [
        "Roots & Core Meaning",
        "Meaning in Context",
        "Usage & Alternatives",
        "Background & Facts",
      ]
        .map(
          (label, i) =>
            '<button type="button" disabled data-ai-feature="' +
            [
              "insight.roots",
              "insight.context",
              "insight.usage",
              "insight.background",
            ][i] +
            '">' +
            label +
            "</button>",
        )
        .join("") +
      '</div><div class="google-search-row"><input disabled aria-label="AI question" maxlength="300" placeholder="What would you like to understand?"><button type="button" class="search" disabled data-ai-empty-feature="insight.combined" data-ai-question-feature="insight.question">Search</button></div><p class="ai-status" role="status">AI is not available in Public Demo. You can practise and save without AI.</p></section>',
  );
  content = content.replaceAll(".google-presets a", ".google-presets button");
  content = content.replace(
    "</style>",
    ".ai-tools button:disabled{opacity:1;cursor:default}.ai-tools input:disabled{opacity:1;color:#64748b}.ai-status{font-size:11px;color:#64748b;line-height:1.5}</style>",
  );
  content = content.replace(
    "English definition is not available in the local dictionary.",
    "Local dictionary definition not available.",
  );
  fs.writeFileSync(out + "/content.js", content);
  fs.writeFileSync(
    out + "/popup.html",
    fs
      .readFileSync(out + "/popup.html", "utf8")
      .replace(
        '<script src="popup.js"></script>',
        '<script src="locale-messages.js"></script><script src="interfaceLanguage.js"></script><script src="popup.js"></script>',
      ),
  );
  fs.writeFileSync(
    out + "/popup.js",
    fs
      .readFileSync(out + "/popup.js", "utf8")
      .replace('"http://127.0.0.1:3005"', JSON.stringify(origin))
      .replace('"5.1 test"', '"Community 0.1.5 · " + SERVICE_ORIGIN')
      .replace('let enabled = true,', 'let connectionState;\nlet enabled = true,')
      .replace('"LexiPet is offline. Open it to save new words."', 'connectionState === "unconnected" ? "Lexi 找不到家啦！打开 LexiPet 后点击连接插件。" : "连接失败，请打开 LexiPet 并重新连接。"')
      .replace('document.querySelector("#open").onclick', 'document.querySelector("#open").textContent = "打开 LexiPet · 连接 / 重连";\ndocument.querySelector("#open").onclick')
      .replace(
        "running = !!result.ok;",
        "connectionState = result.data?.connection; running = connectionState === 'connected';",
      ),
  );
  fs.writeFileSync(
    out + "/manifest.json",
    JSON.stringify(
      {
        manifest_version: 3,
        name: "LexiPet · Community Collect",
        version: "0.1.5",
        permissions: ["storage"],
        host_permissions: [origin + "/*"],
        background: { service_worker: "background.js" },
        action: { default_popup: "popup.html" },
        content_scripts: [
          {
            matches: [origin + "/*"],
            js: ["config.js", "bridge.js"],
            all_frames: false,
          },
          {
            matches: ["http://*/*", "https://*/*"],
            js: [
              "config.js",
              "locale-messages.js",
              "interfaceLanguage.js",
              "aiAnswer.js",
              "insight.js",
              "content.js",
            ],
            all_frames: false,
          },
        ],
      },
      null,
      2,
    ),
  );
  verifyExtensionDirectory(out);
  const files = [
    "manifest.json",
    "background.js",
    "bridge.js",
    "config.js",
    "content.js",
    "interfaceLanguage.js",
    "locale-messages.js",
    "popup.html",
    "popup.css",
    "popup.js",
    "pet.js",
    "companion-icon.png",
    "THIRD_PARTY_NOTICES.txt",
    "aiAnswer.js",
    "insight.js",
  ];
  fs.writeFileSync(
    out + "/build-info.json",
    JSON.stringify(
      {
        version: "0.1.5",
        origin,
        sha256: Object.fromEntries(
          files.map((name) => [
            name,
            crypto
              .createHash("sha256")
              .update(fs.readFileSync(out + "/" + name))
              .digest("hex"),
          ]),
        ),
      },
      null,
      2,
    ),
  );
  const local = [],
    central = [];
  let offset = 0;
  for (const name of [...files, "build-info.json"]) {
    const bytes = fs.readFileSync(out + "/" + name),
      filename = Buffer.from(name),
      packed = deflateRawSync(bytes),
      h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50);
    h.writeUInt16LE(20, 4);
    h.writeUInt16LE(8, 8);
    h.writeUInt32LE(crc32(bytes), 14);
    h.writeUInt32LE(packed.length, 18);
    h.writeUInt32LE(bytes.length, 22);
    h.writeUInt16LE(filename.length, 26);
    const entry = Buffer.concat([h, filename, packed]);
    local.push(entry);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50);
    c.writeUInt16LE(20, 4);
    c.writeUInt16LE(20, 6);
    c.writeUInt16LE(8, 10);
    c.writeUInt32LE(crc32(bytes), 16);
    c.writeUInt32LE(packed.length, 20);
    c.writeUInt32LE(bytes.length, 24);
    c.writeUInt16LE(filename.length, 28);
    c.writeUInt32LE(offset, 42);
    central.push(Buffer.concat([c, filename]));
    offset += entry.length;
  }
  const c = Buffer.concat(central),
    e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50);
  e.writeUInt16LE(central.length, 8);
  e.writeUInt16LE(central.length, 10);
  e.writeUInt32LE(c.length, 12);
  e.writeUInt32LE(offset, 16);
  fs.mkdirSync("dist-demo/downloads", { recursive: true });
  fs.writeFileSync(
    "dist-demo/downloads/lexipet-public-extension.zip",
    Buffer.concat([...local, c, e]),
  );
}
