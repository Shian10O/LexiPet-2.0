import fs from "node:fs";
import path from "node:path";
import { lexicalEntrySchema, lexicalView } from "../services/lexical";
import { createExtensionBridge } from "./extensionBridge";
/** Public-only reviewed supplement; no network requests, AI, captures or data migration. */
export function createPublicDictionaryLookup(
  bridge = createExtensionBridge({ memoryOnly: true }),
  file = path.resolve("public/dictionary-supplement.json"),
) {
  const rows = JSON.parse(fs.readFileSync(file, "utf8")).entries.map((e: any) =>
    lexicalEntrySchema.parse(e),
  );
  const entries = new Map<string, any>(rows.map((e: any) => [e.word, e]));
  return (input: string) => {
    const base = bridge.lookup(input);
    if (base.found && base.card.englishDefinition) return base;
    const match = base.word.match(/^incentivi([sz])(?:e|es|ed|ing)$/),
      key = entries.has(base.word)
        ? base.word
        : match
          ? "incentivi" + match[1] + "e"
          : base.word;
    const saved = entries.get(key);
    if (!saved) return base;
    const lexical = { ...saved, word: base.word },
      card = lexicalView(lexical);
    return {
      ...base,
      lemma: saved.lemma,
      found: true,
      definition: saved.chineseDefinition,
      englishDefinition: card.englishDefinition,
      phonetic: card.ipa,
      lexical,
      card,
    };
  };
}
