import type { CapturedWord, ReviewEvent } from "../types";
import type { ReviewGroup } from "./twoRoundReview";
import { contextsOf } from "./learning";
export type CompletionKind = "feeding" | "digestion" | "companion" | "feast";
export interface LearningCompletion {
  id: string;
  kind: CompletionKind;
  sentences?: number;
  words?: number;
}
const seen = new Set<string>();
/** Presentation receipts only: never a learning reward, scheduler or historical migration. */
export function claimCelebration(id: string) {
  if (seen.has(id)) return false;
  try {
    const saved = JSON.parse(
      sessionStorage.getItem("lexipet_celebration_receipts") || "[]",
    );
    if (saved.includes(id)) return false;
    sessionStorage.setItem(
      "lexipet_celebration_receipts",
      JSON.stringify([...saved, id]),
    );
  } catch {}
  seen.add(id);
  return true;
}
export function feedingRangeFinished(
  words: CapturedWord[],
  members: { word: CapturedWord; contextId?: string }[],
) {
  const completed = new Set(
    members.map((m) => m.word.id + ":" + (m.contextId || "")),
  );
  return words.every((w) =>
    contextsOf(w)
      .filter((c) => c.sentence.trim())
      .every((c) => completed.has(w.id + ":" + c.id)),
  );
}
export function completeTwoRounds(state: {
  groups: ReviewGroup[];
  events: ReviewEvent[];
  answers: Record<string, string>;
  references: string[];
  skippedTargets?: string[];
  completionProofVersion?: number;
}) {
  return (
    state.completionProofVersion === 1 &&
    !state.skippedTargets?.length &&
    state.groups.length > 0 &&
    state.groups.every(
      (g) =>
        state.references.includes(g.id) &&
        g.wordIds.every(
          (id) =>
            state.events.some(
              (e) => e.wordId === id && e.reviewPhase === "form",
            ) &&
            state.events.some(
              (e) =>
                e.wordId === id &&
                e.reviewPhase === "meaning" &&
                e.answer.trim(),
            ),
        ),
    )
  );
}
export const completionDialogue = {
  feeding: "That was delicious! ♡",
  digestion: "I feel so much better! ♡",
  companion: "That was fun! Let's play again soon!",
  feast: "A whole feast. Delicious! ♡",
} as const;
