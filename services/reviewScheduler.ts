import { createEmptyCard, fsrs, Rating, type Card } from "ts-fsrs";
import { z } from "zod";
import { CapturedWord } from "../types";
import { contextsOf } from "./learning";
import { companionConfig } from "./companionConfig";

export type RecallOutcome =
  "recalled" | "self_corrected" | "struggled" | "unreviewed";
export const schedulerStateSchema = z.object({
  version: z.literal(1),
  engine: z.literal("ts-fsrs"),
  dueAt: z.number().finite(),
  stability: z.number().finite().nonnegative(),
  difficulty: z.number().finite().nonnegative(),
  elapsedDays: z.number().finite().nonnegative(),
  scheduledDays: z.number().finite().nonnegative(),
  repetitions: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  learningSteps: z.number().int().nonnegative(),
  phase: z.number().int().min(0).max(3),
  lastReviewAt: z.number().finite().optional(),
  initializedAt: z.number().finite(),
  firstReviewPending: z.boolean(),
  appliedEventIds: z.array(z.string()),
});
export type SchedulerState = z.infer<typeof schedulerStateSchema>;
export const schedulerKey = (state: SchedulerState) =>
  JSON.stringify(schedulerStateSchema.parse(state));
export interface RecallEvidence {
  eventId: string;
  itemId: string;
  timestamp: number;
  source: "companion" | "remix";
  outcome: RecallOutcome;
  sessionId: string;
  segmentId: string;
  contextId?: string;
  packId?: string;
}
export interface ReviewScheduler {
  initializeItem: (word: CapturedWord, at: number) => CapturedWord;
  getReviewState: (word: CapturedWord, now?: number) => SchedulerState;
  recordReview: (word: CapturedWord, evidence: RecallEvidence) => CapturedWord;
  getDueItems: (words: CapturedWord[], now?: number) => CapturedWord[];
  getNextReview: (word: CapturedWord, now?: number) => number;
}

const engine = fsrs({ enable_fuzz: false });
const fromCard = (
  card: Card,
  metadata: Pick<
    SchedulerState,
    "initializedAt" | "firstReviewPending" | "appliedEventIds"
  >,
): SchedulerState => ({
  version: 1,
  engine: "ts-fsrs",
  dueAt: card.due.getTime(),
  stability: card.stability,
  difficulty: card.difficulty,
  elapsedDays: card.elapsed_days,
  scheduledDays: card.scheduled_days,
  repetitions: card.reps,
  lapses: card.lapses,
  learningSteps: card.learning_steps,
  phase: card.state,
  lastReviewAt: card.last_review?.getTime(),
  ...metadata,
});
export function firstReviewAt(
  at: number,
  policy = companionConfig.firstReview,
): number {
  const date = new Date(at);
  date.setDate(date.getDate() + policy.localDayOffset);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}
const initialize = (at: number, dueAt: number) =>
  fromCard(
    { ...createEmptyCard(new Date(at)), due: new Date(dueAt) },
    {
      initializedAt: at,
      firstReviewPending: true,
      appliedEventIds: [],
    },
  );

/** FSRS is isolated here. Lazy migration preserves old due timestamps, including overdue. */
export const reviewScheduler: ReviewScheduler = {
  initializeItem(word, at) {
    if (word.scheduler) return word;
    return { ...word, scheduler: initialize(at, firstReviewAt(at)) };
  },
  getReviewState(word, now = Date.now()) {
    const valid = schedulerStateSchema.safeParse(word.scheduler);
    if (valid.success) return valid.data;
    const origin = word.fedAt || word.reviewedAt || word.capturedAt || now;
    return initialize(origin, word.review?.dueAt ?? firstReviewAt(origin));
  },
  getNextReview(word, now) {
    const state = this.getReviewState(word, now);
    const deferral = word.remixDeferral;
    return deferral &&
      Number.isFinite(deferral.until) &&
      deferral.schedulerKey === schedulerKey(state)
      ? Math.max(state.dueAt, deferral.until)
      : state.dueAt;
  },
  getDueItems(words, now = Date.now()) {
    return words
      .filter(
        (word) =>
          (word.learningState === "fed" ||
            word.learningState === "reviewing" ||
            (!word.learningState && word.isReviewed)) &&
          contextsOf(word).some((context) => context.sentence.trim()) &&
          this.getNextReview(word, now) <= now,
      )
      .sort(
        (a, b) =>
          this.getNextReview(a, now) - this.getNextReview(b, now) ||
          a.id.localeCompare(b.id),
      );
  },
  recordReview(word, evidence) {
    if (evidence.itemId !== word.id || evidence.outcome === "unreviewed")
      return word;
    const state = this.getReviewState(word, evidence.timestamp);
    if (state.appliedEventIds.includes(evidence.eventId)) return word;
    const card: Card = {
      due: new Date(state.dueAt),
      stability: state.stability,
      difficulty: state.difficulty,
      elapsed_days: state.elapsedDays,
      scheduled_days: state.scheduledDays,
      reps: state.repetitions,
      lapses: state.lapses,
      learning_steps: state.learningSteps,
      state: state.phase,
      last_review:
        state.lastReviewAt == null ? undefined : new Date(state.lastReviewAt),
    };
    const result = engine.next(
      card,
      new Date(evidence.timestamp),
      evidence.outcome === "recalled"
        ? Rating.Good
        : evidence.outcome === "self_corrected"
          ? Rating.Hard
          : Rating.Again,
    );
    const scheduler = fromCard(result.card, {
      initializedAt: state.initializedAt,
      firstReviewPending: false,
      appliedEventIds: [...state.appliedEventIds, evidence.eventId],
    });
    return {
      ...word,
      scheduler,
      learningState: "reviewing",
      isReviewed: true,
      review: {
        dueAt: scheduler.dueAt,
        intervalDays: scheduler.scheduledDays,
        repetitions: scheduler.repetitions,
        lapses: scheduler.lapses,
      },
    };
  },
};
