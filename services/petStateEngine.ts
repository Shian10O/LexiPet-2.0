import { z } from "zod";
import { relationshipSchema, reconcileRelationship, relationshipView } from "./relationshipGrowth";
import { fullnessSchema, fullnessAt, feedFullness } from "./fullness";
import { summarizePatterns, type TypingAttempt } from "./typingEvidence";
import type {
  CapturedWord,
  ErrorRecord,
  LearningEvent,
  PetStats,
  ReviewEvent,
} from "../types";
import { PetState } from "../types";
import { petStateConfig, type PetStateConfig } from "./petStateConfig";
import { reviewScheduler } from "./reviewScheduler";
import { localClock } from "./notificationPolicy";

const DAY = 86400000;
const clamp = (n: number) => Math.max(0, Math.min(100, n));
const age = (now: number, at: number) => Math.max(0, (now - at) / DAY);
const saturated = (n: number, scale: number) =>
  1 - Math.exp(-Math.max(0, n) / scale);
const finite = z.number().finite().nonnegative();
export const petFactsSchema = z.object({
  relationship: relationshipSchema.optional(),
  version: z.literal(1),
  fullnessState: fullnessSchema.optional(),
  lifetimeXp: finite,
  historicalHighestLevel: finite,
  bond: finite.max(100),
  historicalPeakBond: finite.max(100),
  lastBondAt: finite,
  lastMeaningfulLearningAt: finite,
  lastFeedingAt: finite,
  createdAt: finite,
  recoveryPenalty: z.number().int().min(0).max(3),
  lastRecoveryDay: z.string(),
  appliedActivityIds: z.array(z.string()),
  resolvedErrorKeys: z.array(z.string()),
  dailyForageXp: z.record(z.string(), finite),
  dailyPatBond: z.record(z.string(), finite),
  reactionTimes: z.record(z.string(), finite),
  lastReaction: z
    .object({
      id: z.string(),
      kind: z.enum([
        "interest",
        "happy",
        "excited",
        "supportive",
        "relief",
        "affection",
      ]),
      at: finite,
    })
    .optional(),
});
export type PetFacts = z.infer<typeof petFactsSchema>;
export type PetActivityKind =
  "forage" | "feeding" | "companion" | "digestion" | "pat";
export interface PetActivity {
  id: string;
  kind: PetActivityKind;
  at: number;
  units?: number;
  recalledUnits?: number;
  struggled?: boolean;
  errorKeys?: string[];
  wordIds?: string[];
  collectedCount?: number;
  sentenceKey?: string;
}
export type PetNeed = "feeding" | "digestion" | "companion" | "none";
export type PetMood =
  | "happy"
  | "excited"
  | "hungry"
  | "uncomfortable"
  | "playful"
  | "sleepy"
  | "low_energy"
  | "content";
export interface PetEngineState {
  relationship?: ReturnType<typeof relationshipView>;
  growth: {
    lifetimeXp: number;
    baseLevel: number;
    displayedLevel: number;
    historicalHighestLevel: number;
    levelXp: number;
    nextLevelXp: number;
    temporaryPenalty: number;
  };
  fullness: number;
  digestionLoad: number;
  digestionHealth?: number;
  reviewNeed: number;
  bond: {
    value: number;
    historicalPeak: number;
    band: "close" | "familiar" | "growing";
  };
  inactivityDays: number;
  mood: PetMood;
  primaryNeed: PetNeed;
  secondaryNeeds: Exclude<PetNeed, "none">[];
  suggestedAction:
    "open_feeding" | "open_digestion" | "open_companion" | "none";
  availablePetReaction?: PetFacts["lastReaction"];
  contentReady: boolean;
  notificationAllowed: boolean;
  evidence: {
    pendingFeeding: number;
    oldestPendingDays: number;
    recentLearningUnits: number;
    unresolvedWeightedErrors: number;
    dueCount: number;
    oldestOverdueDays: number;
  };
}
export interface PetContextSnapshot {
  petName: string;
  species?: string;
  level: number;
  bondBand: string;
  fullnessBand: string;
  digestionBand: string;
  reviewNeedBand: string;
  mood: PetMood;
  primaryNeed: PetNeed;
  recentActivity?: PetFacts["lastReaction"];
}

export function growthFromXp(
  xp: number,
  config: PetStateConfig = petStateConfig,
) {
  let level = 1,
    remaining = xp,
    cost = config.xp.initialLevelXp;
  while (remaining >= cost) {
    remaining -= cost;
    level++;
    cost = Math.floor(cost * config.xp.levelMultiplier);
  }
  return { level, remaining, cost };
}
function legacyFullness(
  lastFeedingAt: number,
  words: CapturedWord[],
  now: number,
  config: PetStateConfig = petStateConfig,
) {
  const pending = words.filter(
      (w) =>
        w.learningState === "foraged" || (!w.learningState && !w.isReviewed),
    ),
    oldest = pending.length
      ? Math.max(
          ...pending.map((w) => age(now, w.firstCollectedAt || w.capturedAt)),
        )
      : 0,
    f = config.fullness;
  return clamp(
    100 -
      f.countWeight * saturated(pending.length, f.countScale) -
      f.ageWeight *
        saturated(oldest, f.ageScaleDays) *
        Math.min(1, pending.length / f.ageCountScale) -
      f.timeWeight *
        saturated(
          Math.max(0, age(now, lastFeedingAt) - f.timeGraceDays),
          f.timeScaleDays,
        ),
  );
}

export function migratePetFacts(
  stats: PetStats,
  events: LearningEvent[] = [],
  now = Date.now(),
  words: CapturedWord[] = [],
): PetFacts {
  const existing = petFactsSchema.safeParse(stats.petFacts);
  if (existing.success)
    return existing.data.fullnessState
      ? existing.data
      : {
          ...existing.data,
          fullnessState: {
            version: 2,
            value: legacyFullness(existing.data.lastFeedingAt, words, now),
            at: now,
            frozenCollected: 0,
            wordIds: [],
            bonusPaid: 0,
            sentenceKeys: [],
          },
        };
  let xp = Math.max(0, stats.exp),
    cost = petStateConfig.xp.initialLevelXp;
  for (let level = 1; level < Math.max(1, stats.level); level++) {
    xp += cost;
    cost = Math.floor(cost * petStateConfig.xp.levelMultiplier);
  }
  // A damaged auxiliary field must never reset an otherwise readable XP total.
  const previousXp = stats.petFacts?.lifetimeXp;
  if (Number.isFinite(previousXp) && previousXp >= 0)
    xp = Math.max(xp, previousXp);
  const meaningful = [
    ...events
      .filter((e) => e.type === "FED" || e.type === "REVIEWED")
      .map((e) => e.timestamp),
    ...words.flatMap((w) =>
      w.fedAt || w.reviewedAt ? [w.fedAt || w.reviewedAt!] : [],
    ),
  ];
  const last = meaningful.length
    ? meaningful.reduce((latest, at) => Math.max(latest, at), 0)
    : stats.lastFedAt || now;
  const bond = clamp(stats.happiness);
  return {
    version: 1,
    lifetimeXp: xp,
    fullnessState: {
      version: 2,
      value: legacyFullness(stats.lastFedAt || now, words, now),
      at: now,
      frozenCollected: 0,
      wordIds: [],
      bonusPaid: 0,
      sentenceKeys: [],
    },
    historicalHighestLevel: Math.max(
      stats.level,
      growthFromXp(xp).level,
      Number.isFinite(stats.petFacts?.historicalHighestLevel)
        ? stats.petFacts.historicalHighestLevel
        : 1,
    ),
    bond,
    historicalPeakBond: bond,
    lastBondAt: stats.lastInteractionAt || now,
    lastMeaningfulLearningAt: last,
    lastFeedingAt: stats.lastFedAt || now,
    createdAt: now,
    recoveryPenalty: 0,
    lastRecoveryDay: "",
    appliedActivityIds: [],
    resolvedErrorKeys: [],
    dailyForageXp: {},
    dailyPatBond: {},
    reactionTimes: {},
  };
}
export function errorEvidenceKey(error: ErrorRecord): string {
  return (
    error.id ||
    JSON.stringify([
      error.timestamp,
      error.wordId || error.targetWord,
      error.category || "mechanical",
      error.operation || "substitution",
      error.targetChar,
      error.userTyped,
      error.position ?? -1,
    ])
  );
}
function penalty(facts: PetFacts, now: number, config: PetStateConfig) {
  const days = Math.floor(age(now, facts.lastMeaningfulLearningAt));
  const newPenalty =
    days <= config.inactivity.graceDays
      ? 0
      : Math.ceil(
          (days - config.inactivity.graceDays) / config.inactivity.intervalDays,
        );
  return Math.min(
    config.inactivity.maxPenalty,
    facts.recoveryPenalty + newPenalty,
  );
}
function bondAt(facts: PetFacts, now: number, config: PetStateConfig) {
  return Math.max(
    facts.historicalPeakBond * config.bond.retainedPeakRatio,
    facts.bond -
      Math.max(0, age(now, facts.lastBondAt) - config.bond.graceDays) *
        config.bond.decayPerDay,
  );
}
export function applyPetActivity(
  facts: PetFacts,
  activity: PetActivity,
  timeZone: string,
  config: PetStateConfig = petStateConfig,
): PetFacts {
  if (
    facts.appliedActivityIds.includes(activity.id) ||
    activity.at < facts.createdAt
  )
    return facts;
  if (
    !Number.isFinite(activity.at) ||
    activity.at < 0 ||
    !Number.isFinite(activity.units ?? 1) ||
    (activity.units ?? 1) < 1
  )
    return facts;
  const day = localClock(activity.at, timeZone).day;
  const units = Math.max(1, Math.floor(activity.units || 1));
  const meaningful = ["feeding", "companion", "digestion"].includes(
    activity.kind,
  );
  const xp =
    activity.kind === "forage"
      ? Math.min(
          config.xp.forage,
          Math.max(
            0,
            config.xp.forageDailyCap - (facts.dailyForageXp[day] || 0),
          ),
        )
      : activity.kind === "pat"
        ? 0
        : activity.kind === "companion" && activity.struggled
          ? config.xp.companion * (activity.recalledUnits || 0) +
            config.xp.struggled * (units - (activity.recalledUnits || 0))
          : config.xp[activity.kind] * units;
  const bondGain =
    activity.kind === "pat"
      ? Math.min(
          config.bond.pat,
          Math.max(0, config.bond.patDailyCap - (facts.dailyPatBond[day] || 0)),
        )
      : config.bond[activity.kind];
  const bond =
    activity.kind === "forage"
      ? facts.bond
      : clamp(bondAt(facts, activity.at, config) + bondGain);
  const kind =
    activity.kind === "forage"
      ? "interest"
      : activity.kind === "pat"
        ? "affection"
        : activity.kind === "digestion"
          ? "relief"
          : activity.struggled
            ? "supportive"
            : activity.kind === "companion"
              ? "excited"
              : "happy";
  const cooldown =
    activity.kind === "forage"
      ? config.reaction.forageCooldownMs
      : config.reaction.learningCooldownMs;
  const react =
    activity.at - (facts.reactionTimes[activity.kind] ?? -Infinity) >= cooldown;
  const lifetimeXp = facts.lifetimeXp + xp;
  return {
    ...facts,
    fullnessState:
      activity.kind === "feeding" && activity.sentenceKey && facts.fullnessState
        ? feedFullness(facts.fullnessState, {
            at: activity.at,
            id: activity.sentenceKey,
            words: activity.wordIds || [],
            collected: activity.collectedCount || 0,
          })
        : facts.fullnessState,
    lifetimeXp,
    historicalHighestLevel: Math.max(
      facts.historicalHighestLevel,
      growthFromXp(lifetimeXp, config).level,
    ),
    bond,
    historicalPeakBond: Math.max(facts.historicalPeakBond, bond),
    lastBondAt:
      activity.kind === "forage"
        ? facts.lastBondAt
        : Math.max(facts.lastBondAt, activity.at),
    lastMeaningfulLearningAt: meaningful
      ? Math.max(activity.at, facts.lastMeaningfulLearningAt)
      : facts.lastMeaningfulLearningAt,
    lastFeedingAt:
      activity.kind === "feeding"
        ? Math.max(activity.at, facts.lastFeedingAt)
        : facts.lastFeedingAt,
    recoveryPenalty:
      meaningful && activity.at >= facts.lastMeaningfulLearningAt
        ? Math.max(
            0,
            penalty(facts, activity.at, config) -
              (facts.lastRecoveryDay === day
                ? 0
                : config.inactivity.recoveryPerActiveDay),
          )
        : facts.recoveryPenalty,
    lastRecoveryDay:
      meaningful && activity.at >= facts.lastMeaningfulLearningAt
        ? day
        : facts.lastRecoveryDay,
    appliedActivityIds: [...facts.appliedActivityIds, activity.id],
    resolvedErrorKeys: [
      ...new Set([
        ...facts.resolvedErrorKeys,
        ...(activity.kind === "digestion" ? activity.errorKeys || [] : []),
      ]),
    ],
    dailyForageXp:
      activity.kind === "forage"
        ? {
            ...facts.dailyForageXp,
            [day]: (facts.dailyForageXp[day] || 0) + xp,
          }
        : facts.dailyForageXp,
    dailyPatBond:
      activity.kind === "pat"
        ? {
            ...facts.dailyPatBond,
            [day]: (facts.dailyPatBond[day] || 0) + bondGain,
          }
        : facts.dailyPatBond,
    ...(react
      ? {
          lastReaction: { id: activity.id, kind, at: activity.at },
          reactionTimes: {
            ...facts.reactionTimes,
            [activity.kind]: activity.at,
          },
        }
      : {}),
  };
}

export function petActivities(
  words: CapturedWord[],
  events: LearningEvent[],
  reviews: ReviewEvent[],
): PetActivity[] {
  const activities: PetActivity[] = words.flatMap((w) =>
    w.contexts?.length
      ? w.contexts.map((c) => ({
          id: `forage:${w.id}:${c.id}`,
          kind: "forage" as const,
          at: c.collectedAt,
        }))
      : [{ id: `forage:${w.id}`, kind: "forage" as const, at: w.capturedAt }],
  );
  const groups = new Map<string, PetActivity>();
  for (const event of new Map(
    events.map((event) => [event.id, event]),
  ).values()) {
    if (event.type === "FED") {
      const id = `feeding:${event.sessionId || event.timestamp}`;
      const previous = groups.get(id);
      groups.set(id, {
        id,
        kind: "feeding",
        at: event.timestamp,
        units:
          event.metadata?.feedingVersion === 2 ? 1 : (previous?.units || 0) + 1,
        wordIds: [
          ...new Set([
            ...(previous?.wordIds || []),
            ...(event.wordId ? [event.wordId] : []),
          ]),
        ],
        sentenceKey:
          typeof event.metadata?.sentenceKey === "string"
            ? event.metadata.sentenceKey
            : undefined,
        collectedCount: Number(event.metadata?.collectedCount || 0),
      });
    } else if (
      event.type === "PRACTICE_COMPLETED" &&
      event.metadata?.source === "digestion"
    ) {
      let keys: string[] = [];
      try {
        keys = JSON.parse(String(event.metadata.errorKeys || "[]"));
      } catch {}
      activities.push({
        id: event.id,
        kind: "digestion",
        at: event.timestamp,
        errorKeys: keys,
      });
    } else if (event.type === "PET_INTERACTED")
      activities.push({ id: event.id, kind: "pat", at: event.timestamp });
  }
  const uniqueReviews = [...new Map(reviews.map((r) => [r.id, r])).values()];
  for (const event of uniqueReviews) {
    const evidence = event.recallEvidence;
    if (!evidence || evidence.outcome === "unreviewed") continue;
    const id = `companion:${evidence.sessionId}:${evidence.segmentId}`;
    const previous = groups.get(id);
    groups.set(id, {
      id,
      kind: "companion",
      at: event.timestamp,
      units: (previous?.units || 0) + 1,
      recalledUnits:
        (previous?.recalledUnits || 0) +
        (evidence.outcome === "recalled" ? 1 : 0),
      struggled:
        previous?.struggled || false || evidence.outcome === "struggled",
    });
  }
  return [...activities, ...groups.values()].sort(
    (a, b) => a.at - b.at || a.id.localeCompare(b.id),
  );
}
export function reconcilePetFacts(
  stats: PetStats,
  words: CapturedWord[],
  events: LearningEvent[],
  reviews: ReviewEvent[],
  now: number,
  timeZone: string,
): PetFacts {
  const reconciled = petActivities(words, events, reviews)
    .filter((activity) => activity.at <= now)
    .reduce(
      (facts, activity) => applyPetActivity(facts, activity, timeZone),
      migratePetFacts(stats, events, now, words),
    );
  // No historical migration on load. Only an already-initialized ledger receives new facts.
  return reconciled.relationship ? {...reconciled, relationship:reconcileRelationship(reconciled.relationship,words,events,reviews,now)} : reconciled;
}

export function derivePetState(
  facts: PetFacts,
  input: {
    words: CapturedWord[];
    errors: ErrorRecord[];
    typingAttempts?: TypingAttempt[];
    activities?: PetActivity[];
    now: number;
    timeZone: string;
    notificationAllowed?: boolean;
  },
  config: PetStateConfig = petStateConfig,
): PetEngineState {
  const { words, errors, now, timeZone } = input;
  const pending = words.filter(
    (w) => w.learningState === "foraged" || (!w.learningState && !w.isReviewed),
  );
  const oldestPendingDays = pending.length
    ? Math.max(
        ...pending.map((w) => age(now, w.firstCollectedAt || w.capturedAt)),
      )
    : 0;
  const f = config.fullness;
  const fullness = facts.fullnessState
    ? fullnessAt(facts.fullnessState, now)
    : clamp(
        100 -
          f.countWeight * saturated(pending.length, f.countScale) -
          f.ageWeight *
            saturated(oldestPendingDays, f.ageScaleDays) *
            Math.min(1, pending.length / f.ageCountScale) -
          f.timeWeight *
            saturated(
              Math.max(0, age(now, facts.lastFeedingAt) - f.timeGraceDays),
              f.timeScaleDays,
            ),
      );
  const d = config.digestion;
  const unresolved = [
    ...new Map(errors.map((e) => [errorEvidenceKey(e), e])).values(),
  ].filter((e) => !e.corrected && e.timestamp <= now);
  const patterns = new Map<string, number>();
  for (const e of unresolved) {
    if (facts.resolvedErrorKeys.includes(errorEvidenceKey(e))) continue;
    const key = `${e.category || "mechanical"}:${e.operation || "substitution"}:${e.category === "memory" ? e.targetWord : e.targetChar}`;
    patterns.set(
      key,
      (patterns.get(key) || 0) +
        Math.pow(0.5, age(now, e.timestamp) / d.halfLifeDays),
    );
  }
  let weighted = 0;
  for (const e of unresolved) {
    const key = `${e.category || "mechanical"}:${e.operation || "substitution"}:${e.category === "memory" ? e.targetWord : e.targetChar}`;
    const resolved = facts.resolvedErrorKeys.includes(errorEvidenceKey(e));
    weighted +=
      d.categoryWeights[e.category || "mechanical"] *
      Math.pow(0.5, age(now, e.timestamp) / d.halfLifeDays) *
      (resolved
        ? d.resolvedWeight
        : Math.min(
            d.maxRepeatMultiplier,
            1 + Math.max(0, (patterns.get(key) || 0) - 1) * d.repeatMultiplier,
          ));
  }
  const recordedUnits = (input.activities || [])
    .filter(
      (a) =>
        a.at <= now &&
        age(now, a.at) <= d.halfLifeDays &&
        ["feeding", "companion", "digestion"].includes(a.kind),
    )
    .reduce((sum, a) => sum + (a.units || 1), 0);
  // Imported legacy fedAt/reviewedAt facts provide a conservative minimum,
  // without adding the same completion twice or minting historical XP.
  const knownFedUnits = words.filter((word) => {
    const at = word.fedAt || word.reviewedAt;
    return at && at <= now && age(now, at) <= d.halfLifeDays;
  }).length;
  const recentLearningUnits = Math.max(recordedUnits, knownFedUnits);
  const repeats = [...patterns.values()].reduce(
    (sum, count) => sum + Math.max(0, count - 1),
    0,
  );
  const legacyDigestionLoad = clamp(
    d.countWeight * saturated(weighted, d.countScale) +
      d.ratioWeight *
        Math.min(1, weighted / Math.max(d.volumeFloor, recentLearningUnits)) +
      d.repeatWeight * saturated(repeats, d.repeatScale),
  );
  const attempts = (input.typingAttempts || []).filter(
    (a) => a.timestamp <= now && now - a.timestamp <= 30 * DAY,
  );
  const recentAttempts = attempts.filter((a) => now - a.timestamp <= 7 * DAY);
  const opportunities = recentAttempts.reduce(
    (sum, a) => sum + Object.values(a.opportunities).reduce((s, n) => s + n, 0),
    0,
  );
  const inputErrors = recentAttempts.reduce(
    (sum, a) => sum + Object.values(a.errors).reduce((s, n) => s + n, 0),
    0,
  );
  const activePatterns = summarizePatterns(errors, attempts, now).filter(
    (p) => p.status === "Recurring Pattern",
  ).length;
  const recentLegacy = unresolved
    .filter((e) => now - e.timestamp < 7 * DAY)
    .reduce((sum, e) => {
      const key = `${e.category || "mechanical"}:${e.operation || "substitution"}:${e.category === "memory" ? e.targetWord : e.targetChar}`;
      return (
        sum +
        d.categoryWeights[e.category || "mechanical"] *
          Math.pow(0.5, age(now, e.timestamp) / 2) *
          (facts.resolvedErrorKeys.includes(errorEvidenceKey(e))
            ? d.resolvedWeight
            : Math.min(
                d.maxRepeatMultiplier,
                1 +
                  Math.max(0, (patterns.get(key) || 0) - 1) *
                    d.repeatMultiplier,
              ))
      );
    }, 0);
  const digestionLoad = opportunities
    ? clamp(
        (80 * inputErrors) / opportunities + Math.min(20, activePatterns * 4),
      )
    : clamp(50 * (1 - Math.exp(-recentLegacy / 8)));
  const digestionHealth = 100 - digestionLoad;
  const due = reviewScheduler.getDueItems(words, now);
  const oldestOverdueDays = due.length
    ? Math.max(
        ...due.map((w) => age(now, reviewScheduler.getNextReview(w, now))),
      )
    : 0;
  const r = config.review;
  const reviewNeed = due.length
    ? clamp(
        r.base +
          r.countWeight * saturated(due.length, r.countScale) +
          r.ageWeight * saturated(oldestOverdueDays, r.ageScaleDays),
      )
    : 0;
  const { hour, day } = localClock(now, timeZone);
  const needs: Exclude<PetNeed, "none">[] = [];
  if (
    pending.length &&
    fullness <= config.needs.feedingFullness &&
    ((pending.length >= config.needs.feedingCount &&
      fullness <= config.needs.feedingFullness) ||
      oldestPendingDays >= config.needs.feedingAgeDays ||
      (hour >= config.needs.eveningHour &&
        pending.length >= config.needs.eveningCount &&
        localClock(facts.lastFeedingAt, timeZone).day !== day))
  )
    needs.push("feeding");
  if (digestionLoad >= config.needs.digestionLoad) needs.push("digestion");
  if (due.length && reviewNeed >= config.needs.reviewNeed)
    needs.push("companion");
  const primaryNeed = needs[0] || "none";
  const inactivityDays = age(now, facts.lastMeaningfulLearningAt);
  const reaction =
    facts.lastReaction &&
    now >= facts.lastReaction.at &&
    now - facts.lastReaction.at < config.reaction.durationMs
      ? { ...facts.lastReaction }
      : undefined;
  const bond = bondAt(facts, now, config);
  const mood: PetMood =
    reaction && ["happy", "excited", "relief"].includes(reaction.kind)
      ? reaction.kind === "excited"
        ? "excited"
        : "happy"
      : inactivityDays >= config.inactivity.sleepyDays
        ? "sleepy"
        : inactivityDays >= config.inactivity.lowEnergyDays
          ? "low_energy"
          : primaryNeed === "feeding"
            ? "hungry"
            : primaryNeed === "digestion"
              ? "uncomfortable"
              : primaryNeed === "companion"
                ? "playful"
                : "content";
  const growth = growthFromXp(facts.lifetimeXp, config);
  const temporaryPenalty = penalty(facts, now, config);
  return {
    relationship: relationshipView(facts.relationship),
    growth: {
      lifetimeXp: facts.lifetimeXp,
      baseLevel: growth.level,
      displayedLevel: Math.max(1, growth.level - temporaryPenalty),
      historicalHighestLevel: facts.historicalHighestLevel,
      levelXp: growth.remaining,
      nextLevelXp: growth.cost,
      temporaryPenalty,
    },
    fullness,
    digestionLoad,
    digestionHealth,
    reviewNeed,
    bond: {
      value: bond,
      historicalPeak: facts.historicalPeakBond,
      band:
        bond >= config.bond.closeThreshold
          ? "close"
          : bond >= config.bond.familiarThreshold
            ? "familiar"
            : "growing",
    },
    inactivityDays,
    mood:
      mood === "content" && bond >= config.bond.closeThreshold ? "happy" : mood,
    primaryNeed,
    secondaryNeeds: needs.slice(1),
    suggestedAction: primaryNeed === "none" ? "none" : `open_${primaryNeed}`,
    availablePetReaction: reaction,
    contentReady: due.length > 0,
    notificationAllowed: input.notificationAllowed ?? false,
    evidence: {
      pendingFeeding: pending.length,
      oldestPendingDays,
      recentLearningUnits,
      unresolvedWeightedErrors: weighted,
      dueCount: due.length,
      oldestOverdueDays,
    },
  };
}
export function petContextSnapshot(
  state: PetEngineState,
  petName: string,
  species?: string,
): Readonly<PetContextSnapshot> {
  const band = (n: number) =>
    n >= petStateConfig.bands.high
      ? "high"
      : n >= petStateConfig.bands.medium
        ? "medium"
        : "low";
  return Object.freeze({
    petName,
    species,
    level: state.growth.displayedLevel,
    bondBand: state.bond.band,
    fullnessBand: band(state.fullness),
    digestionBand: band(state.digestionLoad),
    reviewNeedBand: band(state.reviewNeed),
    mood: state.mood,
    primaryNeed: state.primaryNeed,
    recentActivity: state.availablePetReaction
      ? Object.freeze({ ...state.availablePetReaction })
      : undefined,
  });
}
export function compatiblePetStats(
  stats: PetStats,
  state: PetEngineState,
): PetStats {
  return {
    ...stats,
    level: state.growth.displayedLevel,
    exp: state.growth.levelXp,
    nextLevelExp: state.growth.nextLevelXp,
    hunger: state.fullness,
    happiness: state.bond.value,
    digestion: state.digestionLoad,
    state:
      state.mood === "hungry"
        ? PetState.HUNGRY
        : state.mood === "uncomfortable"
          ? PetState.BLOATED
          : ["sleepy", "low_energy"].includes(state.mood)
            ? PetState.SLEEPING
            : state.mood === "playful"
              ? PetState.PLAYING
              : PetState.HAPPY,
  };
}
