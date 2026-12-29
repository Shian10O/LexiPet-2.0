import { CapturedWord } from "../types";

export interface EudicEntry {
  word: string;
  exp?: string;
  add_time?: string;
  contexts?: Array<{ src?: string; trans?: string; word_in_context?: string }>;
}

export function plainText(html: string): string {
  // Interpret formatting as text. Never inject third-party dictionary HTML into the page.
  return html
    .replace(/<br\s*\/?\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .trim();
}

export function convertEntries(
  entries: EudicEntry[],
  now = Date.now(),
): CapturedWord[] {
  return entries.flatMap((entry) => {
    const word = plainText(entry.word);
    if (!word) return [];
    const contexts =
      entry.contexts?.filter((context) => !!plainText(context.src || "")) || [];
    return (contexts.length ? contexts : [{}]).map((context) => {
      const definition = plainText(entry.exp || "");
      const date = Date.parse(entry.add_time || "");
      return {
        id: crypto.randomUUID(),
        word,
        originalForm: plainText(context.word_in_context || word),
        contextSentence: plainText(context.src || ""),
        contextTranslation: plainText(context.trans || ""),
        definition,
        analysis: {
          word,
          definition,
          phonetic: "",
          morphology: "",
          usageNuance: "",
          relatedWords: [],
          exampleSentence: "",
          synonyms: [],
          antonyms: [],
        },
        capturedAt: Number.isFinite(date) ? date : now,
        isReviewed: false,
        source: "eudic" as const,
        sourceTitle: "Eudic Dictionary",
      };
    });
  });
}
