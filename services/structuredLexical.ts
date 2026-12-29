import type { StructuredLexicalRecord, LexicalOrigin } from "./lexical";

export const structuredWordUrl = (word: string) => {
  const chars = Array.from(word);
  return `https://kaikki.org/dictionary/English/meaning/${encodeURIComponent(chars[0])}/${encodeURIComponent(chars.slice(0, 2).join(""))}/${encodeURIComponent(word)}.jsonl`;
};
const strings = (items: unknown[], limit: number) =>
  [
    ...new Set(
      items.filter((v): v is string => typeof v === "string" && !!v.trim()),
    ),
  ].slice(0, limit);
/** Only explicit English templates justify decomposition; no letter-pattern guesses. */
export function compactStructuredRecords(
  records: any[],
  word: string,
): StructuredLexicalRecord {
  const entries = records.filter(
    (record) =>
      record.word === word &&
      (record.lang_code === "en" || record.lang === "English"),
  );
  const origins: LexicalOrigin[] = [];
  const senses: StructuredLexicalRecord["senses"] = [];
  let ipa = "";
  for (const entry of entries) {
    const modern = (entry.senses || []).filter(
      (sense: any) =>
        !(sense.tags || []).some((tag: string) =>
          ["obsolete", "archaic", "rare"].includes(tag),
        ),
    );
    if (!modern.length) continue;
    for (const sense of modern)
      for (const gloss of sense.glosses || []) {
        if (
          typeof gloss === "string" &&
          gloss.length <= 1000 &&
          senses.length < 6
        )
          senses.push({ pos: entry.pos || "", definition: gloss });
      }
    ipa ||=
      entry.sounds?.find((sound: any) => typeof sound.ipa === "string")?.ipa ||
      "";
    const structures = strings(
      (entry.etymology_templates || [])
        .filter(
          (template: any) =>
            [
              "affix",
              "prefix",
              "suffix",
              "compound",
              "confix",
              "surf",
            ].includes(template.name) && template.args?.["1"] === "en",
        )
        .map((template: any) => template.expansion),
      4,
    );
    const text =
      typeof entry.etymology_text === "string"
        ? entry.etymology_text.slice(0, 3500)
        : "";
    if (!text && !structures.length) continue;
    const relatedForms = strings(
      [...(entry.derived || []), ...(entry.related || [])].map(
        (item: any) => item.word,
      ),
      8,
    );
    const origin: LexicalOrigin = {
      pos: entry.pos || "",
      text,
      structures,
      relatedForms,
      source: {
        name: "Wiktionary via Kaikki · structured export",
        url: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}#English`,
        license: "CC BY-SA 4.0 / GFDL",
      },
    };
    if (
      !origins.some(
        (existing) =>
          existing.text === text &&
          existing.structures.join() === structures.join(),
      ) &&
      origins.length < 3
    )
      origins.push(origin);
  }
  return { senses, ipa, origins };
}
