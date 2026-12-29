import { CapturedWord, ReviewEvent } from "../types";
import { reviewScheduler } from "./reviewScheduler";
import { recordContextPractice } from "./learning";
import { applyRemixPractice, remixPracticeSchema } from "./remixPractice";

export const JOURNAL_KEY = "lexipet_companion_commit_v1";
export function applyCompanionEvent(
  word: CapturedWord,
  event: ReviewEvent,
): CapturedWord {
  if (event.remixPractice) return applyRemixPractice(word, event);
  const evidence = event.recallEvidence;
  if (
    !evidence ||
    word.id !== event.wordId ||
    evidence.outcome === "unreviewed" ||
    word.scheduler?.appliedEventIds.includes(event.id)
  )
    return word;
  return reviewScheduler.recordReview(
    evidence.source === "companion"
      ? recordContextPractice(
          word,
          event.contextId || evidence.contextId,
          event.timestamp,
        )
      : word,
    evidence,
  );
}
export function pendingCompanionEvents(): ReviewEvent[] {
  try {
    const parsed = JSON.parse(localStorage.getItem(JOURNAL_KEY) || "[]");
    return Array.isArray(parsed)
      ? parsed.filter(
          (event) =>
            typeof event.id === "string" &&
            ((event.recallEvidence?.eventId === event.id &&
              [
                "recalled",
                "self_corrected",
                "struggled",
                "unreviewed",
              ].includes(event.recallEvidence.outcome)) ||
              (event.outcome === "practice" &&
                event.remixPractice?.eventId === event.id &&
                remixPracticeSchema.safeParse(event.remixPractice).success)),
        )
      : [];
  } catch {
    return [];
  }
}
export function recoverCompanionWords(words: CapturedWord[]) {
  return pendingCompanionEvents().reduce(
    (current, event) => current.map((word) => applyCompanionEvent(word, event)),
    words,
  );
}
export function recoverCompanionReviews(events: ReviewEvent[]) {
  return [
    ...events,
    ...pendingCompanionEvents().filter(
      (pending) => !events.some((event) => event.id === pending.id),
    ),
  ];
}
export function journalCompanionEvent(event: ReviewEvent) {
  journalCompanionEvents([event]);
}
export function journalCompanionEvents(incoming: ReviewEvent[]) {
  const events = pendingCompanionEvents();
  const added = incoming.filter(
    (event) => !events.some((item) => item.id === event.id),
  );
  if (added.length)
    localStorage.setItem(JOURNAL_KEY, JSON.stringify([...events, ...added]));
}
