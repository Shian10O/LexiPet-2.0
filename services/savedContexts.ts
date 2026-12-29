import type { CapturedWord } from "../types";
import { candidates } from "./dictionary";
import { contextsOf, normalizeWord } from "./learning";

/** Read-only lookup of saved encounters, including the existing lemma fallback. */
export function savedContextsFor(
  words: CapturedWord[],
  selection: string,
  lemma = selection,
) {
  const selectedForms = candidates(selection);
  const canonical = normalizeWord(lemma);
  return words
    .filter(
      (word) =>
        selectedForms.includes(normalizeWord(word.word)) ||
        candidates(word.word).includes(canonical),
    )
    .flatMap(contextsOf);
}
