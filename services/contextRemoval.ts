import { CapturedWord } from "../types";
import { contextsOf } from "./learning";

/** Preserve sibling contexts; collection callers may remove an empty record. Event history is stored separately. */
export function removeCapturedContext(
  word: CapturedWord,
  contextId: string,
  options: { deleteRecordWhenEmpty?: boolean } = {},
): CapturedWord | null {
  const all = contextsOf(word);
  const contexts = all.filter((context) => context.id !== contextId);
  if (contexts.length === all.length) return word;
  if (
    !contexts.length &&
    (options.deleteRecordWhenEmpty ||
      (word.learningState || (word.isReviewed ? "fed" : "foraged")) ===
        "foraged")
  )
    return null;
  const newest = [...contexts].sort((a, b) => b.collectedAt - a.collectedAt)[0];
  return {
    ...word,
    contexts,
    contextSentence: newest?.sentence || "",
    sourceTitle: newest?.sourceTitle,
    sourceUrl: newest?.sourceUrl,
    encounterCount: contexts.length,
    lastEncounteredAt: newest?.collectedAt || word.lastEncounteredAt,
  };
}
