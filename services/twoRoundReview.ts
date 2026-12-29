import { z } from "zod";
import type { CapturedWord, ReviewEvent } from "../types";
import { feedingPrompt } from "./feeding";
import { normalizeText } from "./learning";
export const expressionPracticeSchema=z.object({mode:z.enum(["explain","replace","rewrite"]),groupId:z.string(),targetWordIds:z.array(z.string()),inputs:z.record(z.string(), z.string()),anchors:z.array(z.number().int().nonnegative()).optional()});
export const roundReviewEventSchema = z
  .object({
    id: z.string(),
    wordId: z.string(),
    mode: z.literal("cloze"),
    outcome: z.literal("practice"),
    answer: z.string(),
    timestamp: z.number().finite(),
    contextId: z.string().optional(),
    contextSentence: z.string().optional(),
    reviewPhase: z.enum(["form", "meaning"]),
    expressionPractice:expressionPracticeSchema.optional(),
    recallEvidence: z.object({
      eventId: z.string(),
      itemId: z.string(),
      timestamp: z.number().finite(),
      source: z.literal("companion"),
      outcome: z.enum([
        "recalled",
        "self_corrected",
        "struggled",
        "unreviewed",
      ]),
      sessionId: z.string(),
      segmentId: z.string(),
      contextId: z.string().optional(),
    }),
  })
  .refine(
    (event) =>
      event.id === event.recallEvidence.eventId &&
      event.wordId === event.recallEvidence.itemId &&
      (event.reviewPhase !== "meaning" ||
        event.recallEvidence.outcome === "unreviewed"),
  );

export const reviewGroupSchema = z.object({
  id: z.string(),
  sentence: z.string(),
  wordIds: z.array(z.string()),
  contextIds: z.record(z.string(), z.string()),
  targets: z.array(
    z.object({
      id: z.string(),
      wordId: z.string(),
      answer: z.string(),
      position: z.number(),
    }),
  ),
});
export type ReviewGroup = z.infer<typeof reviewGroupSchema>;
export function groupedRecall(words: CapturedWord[]): ReviewGroup[] {
  const groups: ReviewGroup[] = [];
  let remaining = [...words];
  while (remaining.length) {
    const p = feedingPrompt(remaining);
    if (!p) break;
    const wordIds = p.members.map((m) => m.word.id);
    groups.push({
      id: normalizeText(p.sentence),
      sentence: p.sentence,
      wordIds,
      contextIds: Object.fromEntries(
        p.members
          .filter((m) => m.contextId)
          .map((m) => [m.word.id, m.contextId!]),
      ),
      targets: [
        ...p.slots,
        ...p.missing.map((m) => ({
          id: m.word.id,
          wordId: m.word.id,
          answer: m.word.originalForm || m.word.word,
          position: -1,
        })),
      ],
    });
    remaining = remaining.filter((w) => !wordIds.includes(w.id));
  }
  return groups;
}
export function recallGrade({
  hint,
  failed,
  selfCorrected,
}: {
  hint: boolean;
  failed: boolean;
  selfCorrected: boolean;
}) {
  return hint || failed
    ? ("struggled" as const)
    : selfCorrected
      ? ("self_corrected" as const)
      : ("recalled" as const);
}
export function recallEvent(
  sessionId: string,
  group: ReviewGroup,
  wordId: string,
  answer: string,
  outcome: "recalled" | "self_corrected" | "struggled" | "unreviewed",
  at = Date.now(),
  meaning = false,
): ReviewEvent {
  const id = sessionId + ":" + (meaning ? "meaning" : "round1") + ":" + wordId;
  return {
    id,
    wordId,
    mode: "cloze",
    outcome: "practice",
    answer,
    timestamp: at,
    contextId: group.contextIds[wordId],
    contextSentence: group.sentence,
    reviewPhase: meaning ? "meaning" : "form",
    recallEvidence: {
      eventId: id,
      itemId: wordId,
      timestamp: at,
      source: "companion",
      outcome,
      sessionId,
      segmentId: (meaning ? "meaning:" : "round1:") + group.id,
      contextId: group.contextIds[wordId],
    },
  };
}

/** Slot numbers restart in each sentence; answers must never cross sentence cards. */
export const roundAnswerKey = (groupId: string, targetId: string) => JSON.stringify([groupId, targetId]);
