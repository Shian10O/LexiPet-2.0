import { CapturedWord, ErrorRecord } from "../types";
import { sentenceTokens } from "./sentencePractice";
export interface MorphologyOption {
  root: string;
  rootMeaning: string;
  words: Array<{ word: string; definition: string }>;
}
// These are letter drills, explicitly not inferred etymology or diagnoses.
export interface TargetedDrill extends MorphologyOption {
  kind: "affix" | "pattern" | "word";
  sourceUrl?: string;
}
export function targetedDrills(
  errors: ErrorRecord[],
  captured: CapturedWord[] = [],
): TargetedDrill[] {
  const originals = new Map<
    string,
    {
      word: string;
      positions: Set<number>;
      definition: string;
      analysis?: CapturedWord["analysis"];
    }
  >();
  for (const error of errors) {
    if (
      error.corrected ||
      !["mechanical", "orthographic"].includes(error.category || "mechanical")
    )
      continue;
    const token =
      error.mode === "full-sentence" && error.context && error.position != null
        ? sentenceTokens(error.context).find(
            (token) =>
              error.position! >= token.position &&
              error.position! < token.position + token.text.length,
          )
        : undefined;
    const text = (token?.text || error.targetWord).toLowerCase();
    if (!/^[\p{L}]+(?:['’\-][\p{L}]+)*$/u.test(text)) continue;
    const saved = captured.find(
      (word) =>
        word.word.toLowerCase() === text ||
        word.originalForm?.toLowerCase() === text,
    );
    const entry = originals.get(text) || {
      word: text,
      positions: new Set<number>(),
      definition: saved?.definition || "From your typing history",
      analysis: saved?.analysis,
    };
    const position = token ? error.position! - token.position : error.position;
    if (position != null && position >= 0 && position < text.length)
      entry.positions.add(position);
    else
      for (let index = 0; index < text.length; index++)
        if (text[index] === error.targetChar.toLowerCase())
          entry.positions.add(index);
    originals.set(text, entry);
  }
  const groups = new Map<string, TargetedDrill>();
  for (const item of originals.values()) {
    const source = item.analysis?.sources?.find((source) =>
      /wiktionary/i.test(source.name),
    );
    const affixes = source
      ? [
          ...(item.analysis?.morphology || "").matchAll(
            /(?:^|[\s+(])(-[a-z]{2,}|[a-z]{2,}-)(?=$|[\s+).,;])/gi,
          ),
        ].map((match) => match[1].toLowerCase())
      : [];
    const affix = affixes.find((form) => {
      const letters = form.replace(/-/g, "");
      const start = form.startsWith("-")
        ? item.word.length - letters.length
        : 0;
      return (
        (form.startsWith("-")
          ? item.word.endsWith(letters)
          : item.word.startsWith(letters)) &&
        [...item.positions].some(
          (position) => position >= start && position < start + letters.length,
        )
      );
    });
    const positions = [...item.positions].sort((a, b) => a - b);
    const nearby = positions.find(
      (position, index) => positions[index + 1] === position + 1,
    );
    const pattern = nearby != null ? item.word.slice(nearby, nearby + 2) : "";
    const kind = affix ? "affix" : pattern ? "pattern" : "word";
    const root = affix || pattern || item.word;
    const key = `${kind}:${root}`;
    const group = groups.get(key) || {
      root,
      kind,
      rootMeaning: affix
        ? `Dictionary formation includes ${affix}. Practice it in your original words.`
        : pattern
          ? `Adjacent letters from your own typing slips: ${pattern}.`
          : "Rebuild the original word where a typing slip occurred.",
      words: [],
      sourceUrl: affix ? source?.url : undefined,
    };
    group.words.push({ word: item.word, definition: item.definition });
    groups.set(key, group);
  }
  return [...groups.values()].sort(
    (a, b) =>
      (a.kind === "affix" ? 0 : a.kind === "pattern" ? 1 : 2) -
      (b.kind === "affix" ? 0 : b.kind === "pattern" ? 1 : 2),
  );
}
export async function analyzeMorphology(
  errors: ErrorRecord[],
): Promise<MorphologyOption[]> {
  const counts = new Map<string, number>();
  for (const error of errors)
    if (/^[a-z]$/i.test(error.targetChar)) {
      const key = error.targetChar.toLowerCase();
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  return [...counts]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([letter, count]) => ({
      root: letter,
      rootMeaning: `Letter drill: ${letter} was mistyped ${count} times. This does not mean the word meaning was forgotten.`,
      words: [...new Set(errors.map((e) => e.targetWord.toLowerCase()))]
        .filter((word) => /^[a-z-]+$/.test(word) && word.includes(letter))
        .slice(0, 8)
        .map((word) => ({ word, definition: "" })),
    }))
    .filter((option) => option.words.length > 0);
}
export async function generateContextDrill(words: string[]) {
  // Reuse actual collected sentences. No fabricated personal reading contexts.
  const saved = JSON.parse(localStorage.getItem("lexipet_words") || "[]");
  const wanted = new Set(words.map((w) => w.toLowerCase()));
  const sentences = new Map<string, string[]>();
  for (const item of saved)
    if (
      typeof item.contextSentence === "string" &&
      item.contextSentence.trim() &&
      wanted.has(item.word.toLowerCase())
    ) {
      sentences.set(item.contextSentence, [
        ...(sentences.get(item.contextSentence) || []),
        item.word,
      ]);
    }
  return [...sentences]
    .slice(0, 5)
    .map(([text, wordsUsed]) => ({ text, wordsUsed }));
}
