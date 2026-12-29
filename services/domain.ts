import { CapturedWord, LearningEvent, LearningState, PetStats } from "../types";
import { reviewScheduler } from "./reviewScheduler";
import {
  compatiblePetStats,
  derivePetState,
  migratePetFacts,
  petActivities,
  type PetEngineState,
} from "./petStateEngine";
import type { ReviewEvent } from "../types";

export function learningStateOf(word: CapturedWord): LearningState {
  if (word.learningState) return word.learningState;
  return word.isReviewed ? "fed" : "foraged";
}

export function markFed(word: CapturedWord, at: number): CapturedWord {
  return reviewScheduler.initializeItem(
    {
      ...word,
      learningState: word.learningState === "reviewing" ? "reviewing" : "fed",
      fedAt: word.fedAt || at,
      isReviewed: true,
      reviewedAt: word.reviewedAt || at,
    },
    at,
  );
}

export function markReviewing(word: CapturedWord): CapturedWord {
  return {
    ...word,
    learningState: "reviewing",
    isReviewed: true,
  };
}

export function newLearningEvent(
  type: LearningEvent["type"],
  at: number,
  details: Omit<LearningEvent, "id" | "type" | "timestamp"> = {},
): LearningEvent {
  return {
    id: globalThis.crypto?.randomUUID?.() || `${type}-${at}-${Math.random()}`,
    type,
    timestamp: at,
    ...details,
  };
}

export type FeedingPrompt = "none" | "available" | "gentle" | "asking";

export interface CompanionProjection {
  petState: PetEngineState;
  stats: PetStats;
  feedingPrompt: FeedingPrompt;
  pendingFeeding: number;
  fedToday: boolean;
}

function sameLocalDay(a: number, b: number) {
  const left = new Date(a);
  const right = new Date(b);
  return (
    left.getFullYear() === right.getFullYear() &&
    left.getMonth() === right.getMonth() &&
    left.getDate() === right.getDate()
  );
}

/**
 * Computes presentation state without mutating storage every few seconds.
 * Stored values are baselines; elapsed time and the current queue are applied at read time.
 */
export function projectCompanion(
  stored: PetStats,
  words: CapturedWord[],
  now = Date.now(),
  facts: {
    events?: LearningEvent[];
    reviews?: ReviewEvent[];
    timeZone?: string;
    notificationAllowed?: boolean;
  } = {},
): CompanionProjection {
  const pending = words.filter((word) => learningStateOf(word) === "foraged");
  const pendingFeeding = pending.length;
  const storedFacts = migratePetFacts(stored, facts.events, now, words);
  const fedToday = sameLocalDay(storedFacts.lastFeedingAt, now);
  const hours = new Date(now).getHours();
  const petState = derivePetState(storedFacts, {
    words,
    errors: stored.errorRecords,
    typingAttempts: stored.typingAttempts,
    now,
    activities: petActivities(words, facts.events || [], facts.reviews || []),
    timeZone:
      facts.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    notificationAllowed: facts.notificationAllowed,
  });

  let feedingPrompt: FeedingPrompt = "none";
  if (pendingFeeding > 0) {
    if (fedToday) feedingPrompt = "available";
    else if (hours >= 22) feedingPrompt = "asking";
    else if (hours >= 18) feedingPrompt = "gentle";
    else feedingPrompt = "available";
  }

  return {
    stats: compatiblePetStats(stored, petState),
    petState,
    feedingPrompt,
    pendingFeeding,
    fedToday,
  };
}
