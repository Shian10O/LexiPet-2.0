import { errorEvidenceKey } from "./petStateEngine";
import type { CapturedWord, ReviewEvent, PetStats, Passage } from "../types";
export interface LifeEvidence {
  familiarCard: boolean;
  journey: boolean;
  repeatedPattern: boolean;
  returning: boolean;
  reliefAt: number;
  pending?: { id: string; scene: "scarf" | "boat"; at: number };
}
export const emptyLifeEvidence: LifeEvidence = {
  familiarCard: false,
  journey: false,
  repeatedPattern: false,
  returning: false,
  reliefAt: 0,
};
/** Read-only projection, not a new fact ledger or mastery score. */
export function projectLifeEvidence(
  reviews: readonly ReviewEvent[],
  stats: PetStats,
) {
  const visits = new Map<string, Set<string>>(),
    modes = new Map<string, Set<string>>();
  for (const r of reviews) {
    if (!r.contextId) continue;
    const key = r.contextId;
    if (r.recallEvidence && r.recallEvidence.outcome !== "unreviewed") {
      const set = visits.get(key) || new Set<string>();
      set.add(r.recallEvidence.sessionId);
      visits.set(key, set);
    }
    const set = modes.get(key) || new Set<string>();
    if (r.studioPractice?.kind === "word") set.add("word");
    if (r.mode === "type") set.add("type");
    if (r.mode === "rewrite") set.add("rewrite");
    modes.set(key, set);
  }
  const journeys = [...modes]
    .filter(([, s]) => s.has("word") && s.has("type") && s.has("rewrite"))
    .map(([k]) => k);
  const errors = new Map<string, number>();
  const resolved = new Set(stats.petFacts?.resolvedErrorKeys || []);
  for (const e of stats.errorRecords || [])
    if (!resolved.has(errorEvidenceKey(e)))
      errors.set(e.targetWord, (errors.get(e.targetWord) || 0) + 1);
  return {
    familiarCard: [...visits.values()].some((s) => s.size >= 2),
    journey: journeys.length > 0,
    journeyIds: journeys,
    repeatedPattern: [...errors.values()].some((n) => n >= 3),
  };
}
export function createLifeObserver() {
  let current: LifeEvidence = { ...emptyLifeEvidence },
    previous:
      | {
          passages: Set<string>;
          journeys: Set<string>;
          resolved: number;
          health: number;
        }
      | undefined;
  return {
    get: () => current,
    observe(input: {
      reviews: readonly ReviewEvent[];
      stats: PetStats;
      passages: readonly Passage[];
      health: number;
      inactivityDays: number;
      now: number;
      digestionCompletedAt?: number;
    }) {
      const { journeyIds, ...facts } = projectLifeEvidence(
          input.reviews,
          input.stats,
        ),
        passages = new Set(input.passages.map((p) => p.id)),
        journeys = new Set(journeyIds),
        resolved = input.stats.petFacts?.resolvedErrorKeys?.length || 0;
      let pending = current.pending,
        reliefAt = current.reliefAt;
      if (previous) {
        const newPassage = input.passages.find(
          (p) =>
            !previous!.passages.has(p.id) &&
            p.createdAt >= input.now - 10000 &&
            p.createdAt <= input.now,
        );
        const newJourney = journeyIds.find(
          (id) =>
            !previous!.journeys.has(id) &&
            input.reviews.some(
              (r) =>
                r.contextId === id &&
                r.timestamp >= input.now - 10000 &&
                r.timestamp <= input.now,
            ),
        );
        if (newPassage)
          pending = {
            id: "passage:" + newPassage.id,
            scene: "scarf",
            at: input.now,
          };
        if (newJourney)
          pending = {
            id: "journey:" + newJourney,
            scene: "boat",
            at: input.now,
          };
        if (
          resolved > previous.resolved &&
          input.health > previous.health &&
          input.digestionCompletedAt &&
          input.now - input.digestionCompletedAt < 10000
        )
          reliefAt = input.now;
      }
      current = {
        ...facts,
        returning:
          input.inactivityDays >= 7 &&
          (input.stats.petFacts?.lifetimeXp || 0) > 0,
        reliefAt,
        pending,
      };
      previous = { passages, journeys, resolved, health: input.health };
      return current;
    },
  };
}
export const petLifeEvidence = createLifeObserver();
