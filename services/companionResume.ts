import type { CapturedWord } from "../types";
import {
  createCompanionSession,
  remainingItems,
  type CompanionSession,
} from "./companionSession";
import { reviewScheduler } from "./reviewScheduler";
export function hasPendingReviewDraft(raw: any) {
  if (
    !raw ||
    raw.round === "done" ||
    !Array.isArray(raw.groups) ||
    !Array.isArray(raw.events)
  )
    return false;
  if (
    raw.round === "form" &&
    raw.groups.some((g: any) =>
      g.wordIds.some((id: string) => !raw.done?.includes(id)),
    )
  )
    return true;
  if(raw.round==="meaning" && raw.groups.length)return true;
  return raw.groups.some((g: any) =>
    g.wordIds.some(
      (id: string) =>
        raw.events.some(
          (e: any) => e.wordId === id && e.reviewPhase === "form",
        ) &&
        !raw.events.some(
          (e: any) => e.wordId === id && e.reviewPhase === "meaning",
        ),
    ),
  );
}
export function refreshCompanionSnapshot(
  session: CompanionSession,
  words: CapturedWord[],
  draft: any,
  now = Date.now(),
  entering = false,
) {
  if (hasPendingReviewDraft(draft) || remainingItems(session, words).length)
    return session;
  const due = reviewScheduler.getDueItems(words, now);
  if (
    due.some(
      (w) =>
        entering ||
        !session.dueAtSessionStart.includes(w.id) ||
        reviewScheduler.getNextReview(w, now) > session.startedAt,
    )
  )
    return createCompanionSession(words, now);
  return session;
}
