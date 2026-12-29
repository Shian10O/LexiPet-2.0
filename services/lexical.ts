import { z } from "zod";

export interface LexicalSource {
  name: string;
  url: string;
  license: string;
}
export interface LexicalOrigin {
  pos: string;
  text: string;
  structures: string[];
  relatedForms: string[];
  source: LexicalSource;
}
export interface LexicalEntry {
  language: "en";
  word: string;
  lemma: string;
  senses: { pos: string; definition: string }[];
  ipa: string;
  chineseDefinition: string;
  sources: LexicalSource[];
  origins: LexicalOrigin[];
  originStatus: "available" | "not-available" | "offline";
}
export const lexicalSourceSchema = z.object({
  name: z.string(),
  url: z.string().url(),
  license: z.string(),
});
export const lexicalOriginSchema = z.object({
  pos: z.string(),
  text: z.string(),
  structures: z.array(z.string()),
  relatedForms: z.array(z.string()),
  source: lexicalSourceSchema,
});
export const lexicalEntrySchema = z.object({
  language: z.literal("en"),
  word: z.string(),
  lemma: z.string(),
  senses: z.array(z.object({ pos: z.string(), definition: z.string() })),
  ipa: z.string(),
  chineseDefinition: z.string(),
  sources: z.array(lexicalSourceSchema),
  origins: z.array(lexicalOriginSchema),
  originStatus: z.enum(["available", "not-available", "offline"]),
});
export type DictionaryRow = [string, string, string, string];
export interface StructuredLexicalRecord {
  senses: LexicalEntry["senses"];
  ipa: string;
  origins: LexicalOrigin[];
}
export const structuredLexicalSchema = z.object({
  senses: lexicalEntrySchema.shape.senses,
  ipa: z.string(),
  origins: z.array(lexicalOriginSchema),
}) as z.ZodType<StructuredLexicalRecord>;
export const contextExplanationSchema = z
  .object({
    meaningHere: z.string().trim().min(1).max(1200),
    sentenceMeaning: z.string().trim().min(1).max(1600),
    alternatives: z.array(z.string().trim().min(1).max(1600)).min(1).max(3),
  })
  .strict();
export type ContextExplanation = z.infer<typeof contextExplanationSchema>;
export const originExplanationSchema = z
  .object({ simpleExplanation: z.string().trim().min(1).max(1800) })
  .strict();

export const dictionaryText = (value = "") =>
  value.replace(/\\n/g, "\n").trim();
const parts: Record<string, string> = {
  n: "noun",
  v: "verb",
  vt: "verb",
  vi: "verb",
  a: "adjective",
  s: "adjective",
  adj: "adjective",
  adv: "adverb",
  r: "adverb",
  pron: "pronoun",
  prep: "preposition",
  conj: "conjunction",
  interj: "interjection",
};
export function dictionarySenses(definition: string): LexicalEntry["senses"] {
  return dictionaryText(definition)
    .split("\n")
    .filter(Boolean)
    .slice(0, 6)
    .map((line) => {
      const match = line.match(/^([a-z]+)\.\s*(.+)$/i);
      return {
        pos: match ? parts[match[1]] || match[1] : "",
        definition: match ? match[2] : line,
      };
    });
}
export function lexicalCore(
  word: string,
  row?: DictionaryRow,
  structured?: StructuredLexicalRecord,
): LexicalEntry {
  const ecdict = {
    name: "ECDICT · local dictionary",
    url: "https://github.com/skywind3000/ECDICT",
    license: "MIT",
  };
  const senses = row?.[3] ? dictionarySenses(row[3]) : structured?.senses || [];
  const origins = structured?.origins || [];
  return {
    language: "en",
    word,
    lemma: row?.[0] || word,
    senses,
    ipa: structured?.ipa || row?.[2] || "",
    chineseDefinition: dictionaryText(row?.[1]),
    sources: [
      ...(row ? [ecdict] : []),
      ...(structured
        ? [
            {
              name: "Wiktionary via Kaikki · structured data",
              url: `https://en.wiktionary.org/wiki/${encodeURIComponent(row?.[0] || word)}#English`,
              license: "CC BY-SA 4.0 / GFDL",
            },
          ]
        : []),
    ],
    origins,
    originStatus: origins.length ? "available" : "not-available",
  };
}
/** Shared view contract for React and the extension's native content script. */
export function lexicalView(entry: LexicalEntry) {
  return {
    word: entry.lemma,
    pos: [
      ...new Set(entry.senses.map((sense) => sense.pos).filter(Boolean)),
    ].join(" · "),
    ipa: entry.ipa,
    englishDefinition: entry.senses
      .map(
        (sense) => `${sense.pos ? sense.pos + " · " : ""}${sense.definition}`,
      )
      .join("\n"),
    chineseDefinition: entry.chineseDefinition,
    chineseRevealed: false,
  };
}
export function necessaryLexicalFacts(entry: LexicalEntry) {
  return {
    senses: entry.senses.slice(0, 4),
    origins: entry.origins
      .slice(0, 2)
      .map((origin) => ({
        pos: origin.pos,
        text: origin.text,
        structures: origin.structures,
        source: origin.source,
      })),
  };
}
