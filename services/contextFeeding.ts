import type { CapturedWord, CapturedContext, LearningEvent } from "../types";
import { contextsOf } from "./learning";
export const FEEDING_RECOMMENDATION_DAYS = 3;
export function contextWasFed(
  word: CapturedWord,
  context: CapturedContext,
  events: LearningEvent[] = [],
) {
  if (context.fedAt) return true;
  if (
    events.some(
      (e) =>
        e.type === "FED" &&
        e.wordId === word.id &&
        e.metadata?.contextId === context.id,
    )
  )
    return true;
  // Legacy facts: never infer that every later context was learned from a word-level flag.
  if (
    !word.isReviewed &&
    word.learningState !== "fed" &&
    word.learningState !== "reviewing"
  )
    return false;
  const learnedAt = word.fedAt || word.reviewedAt;
  return (
    !!learnedAt &&
    context.collectedAt <= learnedAt &&
    (contextsOf(word).length === 1 ||
      (!!context.lastPracticedAt && context.lastPracticedAt <= learnedAt))
  );
}
export function feedingCandidates(
  words: CapturedWord[],
  events: LearningEvent[] = [],
  now = Date.now(),
  includeOlder = false,
) {
  return words
    .filter((w) => w.learningState !== "archived")
    .flatMap((word) => {
      const contexts = contextsOf(word).filter(
        (c) =>
          !!c.sentence.trim() && !contextWasFed(word, c, events) &&
          (includeOlder ||
            now - c.collectedAt <= FEEDING_RECOMMENDATION_DAYS * 86400000),
      );
      return contexts.length ? [{ ...word, contexts }] : [];
    });
}
