import { z } from "zod";
import { CapturedWord, ReviewEvent } from "../types";
import {
  LightRemixSession,
  lightRemixSessionSchema,
  hasRemixInput,
  remixCoverage,
} from "./lightRemix";
import { reviewScheduler, schedulerKey } from "./reviewScheduler";

export const remixPracticeSchema = z.object({
  eventId: z.string(),
  sessionId: z.string(),
  sourceType: z.literal("ai_generated_remix"),
  status: z.enum(["practiced", "covered_unpracticed", "uncovered"]),
  deferralPolicy: z.literal("practiced-only-v2").optional(),
  matchedSentenceIds: z.array(z.string()),
  practicedSentenceIds: z.array(z.string()),
  schedulerKey: z.string(),
  normalGoodAt: z.number().optional(),
  nextReviewAt: z.number().optional(),
  session: lightRemixSessionSchema.optional(),
});
export type RemixPracticeEvidence = z.infer<typeof remixPracticeSchema>;
// User explicitly approved 2026-10-17. This is an independent deferral, never an FSRS grade.
export const REMIX_INTERVAL_RATIO = 2 / 3;
export function predictGoodAt(word: CapturedWord, at: number) {
  const projected = reviewScheduler.recordReview(word, {
    eventId: `prediction-only:${word.id}:${at}`,
    itemId: word.id,
    timestamp: at,
    source: "companion",
    outcome: "recalled",
    sessionId: "prediction-only",
    segmentId: "prediction-only",
  });
  return projected.scheduler!.dueAt;
}
export function createRemixPracticeEvents(
  raw: LightRemixSession,
  words: CapturedWord[],
): ReviewEvent[] {
  const session = lightRemixSessionSchema.parse(raw);
  if (!session.completedAt || !session.cards.some(hasRemixInput))
    throw new Error("Add a practice answer before completing Remix.");
  const at = session.completedAt;
  return remixCoverage(session).map((coverage, index) => {
    const candidate = session.candidates.find((w) => w.id === coverage.itemId)!;
    const word = words.find((w) => w.id === candidate.id);
    const originalKey = schedulerKey(candidate.reviewState);
    const unchanged =
      word &&
      word.learningState !== "archived" &&
      word.learningState !== "foraged" &&
      schedulerKey(reviewScheduler.getReviewState(word, at)) === originalKey;
    const normalGoodAt = unchanged && coverage.status === "practiced" ? predictGoodAt(word, at) : undefined;
    const id = `light-remix:${session.id}:${candidate.id}`;
    return {
      id,
      wordId: candidate.id,
      mode: "rewrite",
      outcome: "practice",
      timestamp: at,
      answer: session.cards
        .filter((c) => coverage.practicedSentenceIds.includes(c.id))
        .map((c) => `${c.mode}: ${c.inputs[c.mode]}`)
        .join("\n"),
      remixPractice: {
        eventId: id,
        sessionId: session.id,
        sourceType: "ai_generated_remix",
        deferralPolicy: "practiced-only-v2",
        ...coverage,
        schedulerKey: originalKey,
        normalGoodAt,
        nextReviewAt:
          normalGoodAt == null
            ? undefined
            : at +
              Math.max(
                1,
                Math.floor((normalGoodAt - at) * REMIX_INTERVAL_RATIO),
              ),
        // One full snapshot per batch, not duplicated in every word's history.
        session: index === 0 ? session : undefined,
      },
    };
  });
}
export function applyRemixPractice(
  word: CapturedWord,
  event: ReviewEvent,
): CapturedWord {
  const evidence = event.remixPractice;
  if (
    !evidence ||
    event.outcome !== "practice" ||
    event.recallEvidence ||
    word.id !== event.wordId ||
    !Number.isFinite(evidence.nextReviewAt) ||
    (evidence.deferralPolicy === "practiced-only-v2" && evidence.status !== "practiced") ||
    word.learningState === "archived" ||
    word.learningState === "foraged" ||
    schedulerKey(reviewScheduler.getReviewState(word, event.timestamp)) !==
      evidence.schedulerKey ||
    (word.remixDeferral?.appliedAt ?? -Infinity) >= event.timestamp
  )
    return word;
  return {
    ...word,
    remixDeferral: {
      practiceId: event.id,
      sessionId: evidence.sessionId,
      until: evidence.nextReviewAt!,
      appliedAt: event.timestamp,
      schedulerKey: evidence.schedulerKey,
    },
  };
}
