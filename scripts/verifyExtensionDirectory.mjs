import fs from "node:fs";
import path from "node:path";
export function verifyExtensionDirectory(directory) {
  const root = path.resolve(directory),
    manifest = JSON.parse(
      fs.readFileSync(path.join(root, "manifest.json"), "utf8"),
    );
  const references = new Set();
  const add = (value) => {
    if (
      typeof value === "string" &&
      !/^(?:https?:|data:|chrome:|#)/.test(value)
    )
      references.add(value.split(/[?#]/)[0]);
  };
  for (const entry of manifest.content_scripts || [])
    for (const file of [...(entry.js || []), ...(entry.css || [])]) add(file);
  add(manifest.background?.service_worker);
  add(manifest.action?.default_popup);
  add(manifest.options_page);
  for (const file of Object.values(manifest.icons || {})) add(file);
  const icons = manifest.action?.default_icon;
  for (const file of typeof icons === "string"
    ? [icons]
    : Object.values(icons || {}))
    add(file);
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (!entry.isFile() || !/.(?:html|css|js)$/.test(entry.name)) continue;
    const text = fs.readFileSync(path.join(root, entry.name), "utf8");
    const patterns = entry.name.endsWith(".html")
      ? [/\b(?:src|href)=["']([^"']+)["']/g]
      : entry.name.endsWith(".js")
        ? [/chrome\.runtime\.getURL\(["']([^"']+)["']\)/g]
        : [/url\(["']?([^"')]+)["']?\)/g];
    for (const pattern of patterns)
      for (const match of text.matchAll(pattern)) add(match[1]);
  }
  add("THIRD_PARTY_NOTICES.txt");
  for (const ref of references) {
    const file = path.resolve(root, ref);
    if (
      !file.startsWith(root + path.sep) ||
      !fs.existsSync(file) ||
      !fs.statSync(file).isFile()
    )
      throw Error("Extension resource missing: " + ref);
  }
  return {
    name: manifest.name,
    version: manifest.version,
    referencedFiles: references.size,
  };
}
