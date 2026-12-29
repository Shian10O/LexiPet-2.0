import { z } from "zod";
import type { CapturedWord, LearningEvent, ReviewEvent } from "../types";
import { contextsOf } from "./learning";
import { localClock } from "./notificationPolicy";
export const relationshipConfig = Object.freeze({
  targetCredits: 16,
  initialFill: 0.15,
  exponent: 1.5,
  learning: 1,
  forage: 0.5,
  pat: 0.25,
  dailyCap: 1,
  familiarCredits: 4,
  closeCredits: 12,
});
const receiptSchema = z.object({
  at: z.number().finite().nonnegative(),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  value: z.union([z.literal(0.25), z.literal(0.5), z.literal(1)]),
});
export const relationshipSchema = z.object({
  version: z.literal(1),
  startedAt: z.number().finite().nonnegative(),
  timeZone: z.string().refine((value) => {
    try {
      new Intl.DateTimeFormat("en", { timeZone: value });
      return true;
    } catch {
      return false;
    }
  }),
  receipts: z.record(z.string(), receiptSchema),
});
export type RelationshipProgress = z.infer<typeof relationshipSchema>;
export type RelationshipStage = "new" | "familiar" | "close";
export function createRelationship(
  at: number,
  timeZone: string,
): RelationshipProgress {
  return relationshipSchema.parse({
    version: 1,
    startedAt: at,
    timeZone,
    receipts: {},
  });
}
export function relationshipView(progress?: RelationshipProgress) {
  const days: Record<string, number> = {};
  for (const receipt of Object.values(progress?.receipts || {}))
    days[receipt.day] = Math.max(days[receipt.day] || 0, receipt.value);
  const credits = Object.values(days).reduce(
      (sum, value) => sum + Math.min(relationshipConfig.dailyCap, value),
      0,
    ),
    p = Math.min(1, credits / relationshipConfig.targetCredits);
  return {
    credits,
    days,
    lastContributionAt: Object.values(progress?.receipts || {}).reduce(
      (latest, r) => Math.max(latest, r.at),
      0,
    ),
    fill:
      relationshipConfig.initialFill +
      (1 - relationshipConfig.initialFill) *
        (1 - (1 - p) ** relationshipConfig.exponent),
    stage: (credits >= relationshipConfig.closeCredits
      ? "close"
      : credits >= relationshipConfig.familiarCredits
        ? "familiar"
        : "new") as RelationshipStage,
    pending: !progress,
  };
}
type Evidence = { id: string; at: number; value: 0.25 | 0.5 | 1 };
/** Only persisted facts. Unreviewed/skip records, page views, drafts and animation signals are excluded. */
export function relationshipEvidence(
  words: CapturedWord[],
  events: LearningEvent[],
  reviews: ReviewEvent[],
): Evidence[] {
  const evidence: Evidence[] = [];
  for (const w of words) {
    const contexts = contextsOf(w);
    for (const c of contexts)
      evidence.push({
        id: "capture:" + (c.externalId || c.id),
        at: c.collectedAt,
        value: relationshipConfig.forage,
      });
    if (!contexts.length)
      evidence.push({
        id: "capture:" + (w.externalId || w.id),
        at: w.firstCollectedAt || w.capturedAt,
        value: relationshipConfig.forage,
      });
  }
  for (const e of events) {
    if (!e.id || e.metadata?.outcome === "unreviewed") continue;
    if (e.type === "PET_INTERACTED")
      evidence.push({
        id: "event:" + e.id,
        at: e.timestamp,
        value: relationshipConfig.pat,
      });
    else if (
      ["FED", "REVIEWED", "REWRITTEN", "PRACTICE_COMPLETED"].includes(e.type)
    ) {
      if (
        e.metadata?.source === "light_remix" &&
        !(Number(e.metadata.sentencesPracticed) > 0)
      )
        continue;
      if (
        e.type === "PRACTICE_COMPLETED" &&
        !e.wordId &&
        !e.metadata?.source &&
        !e.metadata?.mode
      )
        continue;
      evidence.push({
        id: "event:" + e.id,
        at: e.timestamp,
        value: relationshipConfig.learning,
      });
    }
  }
  for (const review of reviews) {
    const validRecall =
      review.recallEvidence &&
      review.recallEvidence.eventId === review.id &&
      review.recallEvidence.outcome !== "unreviewed";
    if (review.recallEvidence && !validRecall) continue;
    if (validRecall || review.answer?.trim())
      evidence.push({
        id: "review:" + review.id,
        at: review.timestamp,
        value: relationshipConfig.learning,
      });
  }
  return evidence
    .filter((e) => e.id && Number.isFinite(e.at) && e.at > 0)
    .sort((a, b) => a.at - b.at || a.id.localeCompare(b.id));
}
export function reconcileRelationship(
  progress: RelationshipProgress,
  words: CapturedWord[],
  events: LearningEvent[],
  reviews: ReviewEvent[],
  now: number,
) {
  let receipts = progress.receipts;
  for (const e of relationshipEvidence(words, events, reviews)) {
    if (e.at < progress.startedAt || e.at > now || receipts[e.id]) continue;
    if (receipts === progress.receipts) receipts = { ...receipts };
    // Accounting timezone is pinned at initialization, so travel/import cannot re-date a fact.
    receipts[e.id] = {
      at: e.at,
      day: localClock(e.at, progress.timeZone).day,
      value: e.value,
    };
  }
  return receipts === progress.receipts ? progress : { ...progress, receipts };
}
/** Read-only evidence preview. Never applied by rendering/reconciliation for legacy users. */
export function previewRelationshipMigration(
  words: CapturedWord[],
  events: LearningEvent[],
  reviews: ReviewEvent[],
  now: number,
  timeZone: string,
) {
  const historical = reconcileRelationship(
    createRelationship(0, timeZone),
    words,
    events,
    reviews,
    now,
  );
  return {
    historical,
    view: relationshipView(historical),
    receipts: Object.keys(historical.receipts).length,
    warning:
      "Historical records may be incomplete. No days are inferred from Bond, level or elapsed calendar time.",
  };
}
/** A caller must explicitly choose a policy; no automatic UI path calls this migration. */
export function approveRelationshipMigration(
  preview: ReturnType<typeof previewRelationshipMigration>,
  policy: "reliable-history" | "start-now",
  now: number,
) {
  return policy === "reliable-history"
    ? preview.historical
    : createRelationship(now, preview.historical.timeZone);
}
/** Import reconciliation: a stable event has one original date; never sum duplicates. */
export function mergeRelationship(
  left: RelationshipProgress,
  right: RelationshipProgress,
) {
  const merged = {
    ...left,
    startedAt: Math.min(left.startedAt, right.startedAt),
    receipts: { ...left.receipts },
  };
  for (const [id, receipt] of Object.entries(right.receipts)) {
    const old = merged.receipts[id];
    if (!old)
      merged.receipts[id] = {
        ...receipt,
        day: localClock(receipt.at, left.timeZone).day,
      };
    else if (receipt.at < old.at)
      merged.receipts[id] = {
        ...receipt,
        day: localClock(receipt.at, left.timeZone).day,
      };
  }
  return merged;
}
export function intimateBond(bond: number, stage: RelationshipStage) {
  return Math.min(bond, stage === "new" ? 39 : stage === "familiar" ? 64 : 100);
}
export function liquidVitality(mood: string, reaction: string) {
  const base: Record<string, number> = {
    uncomfortable: 0.5,
    hungry: 0.65,
    sleepy: 0.55,
    low_energy: 0.5,
    content: 0.8,
    happy: 0.95,
    playful: 0.95,
    excited: 1,
  };
  return Math.min(
    1,
    (base[mood] ?? 0.8) +
      (["delighted", "excited", "patted", "relieved"].includes(reaction)
        ? 0.08
        : 0),
  );
}
