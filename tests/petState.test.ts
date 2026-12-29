import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyPetActivity,
  derivePetState,
  errorEvidenceKey,
  migratePetFacts,
  petActivities,
  petContextSnapshot,
  petFactsSchema,
  reconcilePetFacts,
  type PetFacts,
  type PetActivity,
} from "../services/petStateEngine";
import { petStateConfig } from "../services/petStateConfig";
import { reviewScheduler } from "../services/reviewScheduler";
import {
  PetState,
  type PetStats,
  type CapturedWord,
  type ErrorRecord,
  type ReviewEvent,
  type LearningEvent,
} from "../types";
import { parseBackup } from "../services/backup";

const DAY = 86400000,
  now = Date.parse("2026-10-05T10:00:00+08:00"),
  zone = "Asia/Shanghai";
const stats: PetStats = {
  name: "Lexi",
  level: 1,
  exp: 0,
  nextLevelExp: 200,
  hunger: 100,
  happiness: 80,
  digestion: 0,
  vitality: 100,
  lastFedAt: now,
  lastInteractionAt: now,
  lastDetoxAt: 0,
  state: PetState.HAPPY,
  errorRecords: [],
  focusWords: [],
};
const fresh = (extra: Partial<PetFacts> = {}): PetFacts => ({
  ...migratePetFacts(stats, [], now),
  createdAt: now - 200 * DAY,
  ...extra,
});
const word = (id: string, pending = true, at = now): CapturedWord => ({
  id,
  word: id,
  capturedAt: at,
  contextSentence: `We saw ${id}.`,
  definition: "test",
  analysis: {} as any,
  isReviewed: !pending,
  learningState: pending ? "foraged" : "fed",
  fedAt: pending ? undefined : now - 3 * DAY,
});
const pending = (count: number, days = 0) =>
  Array.from({ length: count }, (_, i) =>
    word(`word${i}`, true, now - days * DAY),
  );
const error = (id = "typo", letter = "x"): ErrorRecord => ({
  id,
  targetWord: "example",
  targetChar: letter,
  userTyped: "a",
  category: "mechanical",
  operation: "substitution",
  timestamp: now,
});
const activity = (
  kind: PetActivity["kind"],
  id: string = kind,
  at = now,
  extra: Partial<PetActivity> = {},
): PetActivity => ({ id, kind, at, ...extra });
const derive = (
  facts = fresh(),
  words: CapturedWord[] = [],
  errors: ErrorRecord[] = [],
  at = now,
  activities: PetActivity[] = [],
) =>
  derivePetState(facts, { words, errors, now: at, activities, timeZone: zone });

test("Fullness decays continuously without a backlog penalty after migration", () => {
  const facts = fresh();
  assert.equal(derive(facts).fullness, 100);
  assert.equal(derive(facts, pending(100, 14)).fullness, 100);
  assert.equal(derive(facts, [], [], now + DAY).fullness, 25);
  assert.equal(derive(facts, [], [], now + 3 * DAY).fullness, 1.5625);
});

test("F/G: one typo is tiny; repeated patterns carry more load than unrelated slips", () => {
  assert.ok(derive(fresh(), [], [error()]).digestionLoad < 5);
  const repeated = Array.from({ length: 8 }, (_, i) => error(`${i}`, "x"));
  const scattered = repeated.map((e, i) => ({
    ...e,
    targetChar: String.fromCharCode(97 + i),
  }));
  assert.ok(
    derive(fresh(), [], repeated).digestionLoad >
      derive(fresh(), [], scattered).digestionLoad,
  );
});
test("H/I: targeted practice resolves only related evidence and preserves history; time decay is slower", () => {
  const errors = Array.from({ length: 8 }, (_, i) => error(`${i}`));
  const before = JSON.stringify(errors);
  const resolved = applyPetActivity(
    fresh(),
    activity("digestion", "done", now, {
      errorKeys: errors.map(errorEvidenceKey),
    }),
    zone,
  );
  assert.equal(resolved.resolvedErrorKeys.length, 8);
  const original = derive(fresh(), [], errors).digestionLoad;
  const after = derive(resolved, [], errors).digestionLoad;
  assert.ok(after < original * 0.3);
  assert.ok(derive(fresh(), [], errors, now + DAY).digestionLoad > after);
  assert.equal(JSON.stringify(errors), before);
  const partial = applyPetActivity(
    fresh(),
    activity("digestion", "partial", now, { errorKeys: ["0"] }),
    zone,
  );
  assert.equal(partial.resolvedErrorKeys.includes("1"), false);
});
test("Digestion uses actual input opportunities; word counts cannot fabricate a denominator", () => {
  const errors = Array.from({ length: 8 }, (_, i) => error(String(i)));
  assert.equal(
    derive(
      fresh(),
      Array.from({ length: 100 }, (_, i) => word(String(i), false)),
      errors,
    ).digestionLoad,
    derive(
      fresh(),
      Array.from({ length: 10 }, (_, i) => word(String(i), false)),
      errors,
    ).digestionLoad,
  );
  const rate = (n: number) =>
    derivePetState(fresh(), {
      words: [],
      errors,
      now,
      timeZone: zone,
      typingAttempts: [
        {
          id: "typing",
          practiceId: "practice",
          condition: "copy",
          timestamp: now,
          opportunities: { x: n },
          errors: { x: 8 },
        },
      ],
    }).digestionLoad;
  assert.ok(rate(100) < rate(10));
});

test("J/K/L: review need exclusively reads Scheduler due, saturates, and never mutates FSRS", () => {
  assert.equal(derive().reviewNeed, 0);
  const due = reviewScheduler.initializeItem(word("due", false), now - 3 * DAY);
  const before = JSON.stringify(due);
  const initial = derive(fresh(), [due]);
  assert.ok(initial.reviewNeed > 0);
  assert.equal(initial.contentReady, true);
  const many = Array.from({ length: 50 }, (_, i) => ({
    ...due,
    id: String(i),
  }));
  assert.ok(derive(fresh(), many).reviewNeed < 100);
  assert.equal(JSON.stringify(due), before);
  assert.equal(
    derive(fresh(), [{ ...due, learningState: "archived" }]).reviewNeed,
    0,
  );
});
test("M/N: effective learning earns XP, Forage is capped and replay is idempotent", () => {
  const initial = fresh();
  const fed = applyPetActivity(initial, activity("feeding"), zone);
  assert.equal(fed.lifetimeXp - initial.lifetimeXp, 12);
  assert.strictEqual(applyPetActivity(fed, activity("feeding"), zone), fed);
  let forage = initial;
  for (let i = 0; i < 1000; i++)
    forage = applyPetActivity(forage, activity("forage", `${i}`), zone);
  assert.equal(forage.lifetimeXp - initial.lifetimeXp, 5);
  assert.equal(
    forage.lastMeaningfulLearningAt,
    initial.lastMeaningfulLearningAt,
  );
  assert.equal(
    applyPetActivity(initial, activity("pat"), zone).lifetimeXp,
    initial.lifetimeXp,
  );
});
test("O/P/Q: 29 days keeps level; day 31/45/59 gives at most -1/-2/-3, XP and peak survive", () => {
  const f = fresh({ lifetimeXp: 10000, historicalHighestLevel: 12 });
  const base = derive(f).growth.baseLevel;
  assert.equal(derive(f, [], [], now + 29 * DAY).growth.displayedLevel, base);
  for (const [days, penalty] of [
    [31, 1],
    [44, 1],
    [45, 2],
    [58, 2],
    [59, 3],
    [500, 3],
  ]) {
    const state = derive(f, [], [], now + days * DAY);
    assert.equal(state.growth.temporaryPenalty, penalty);
    assert.equal(state.growth.lifetimeXp, f.lifetimeXp);
    assert.equal(state.growth.historicalHighestLevel, 12);
  }
});
test("R: penalty recovers once per real learning day; Forage and pat cannot recover", () => {
  let f = fresh({ lifetimeXp: 10000 });
  const returned = now + 60 * DAY;
  f = applyPetActivity(f, activity("feeding", "day1", returned), zone);
  assert.equal(derive(f, [], [], returned).growth.temporaryPenalty, 2);
  f = applyPetActivity(
    f,
    activity("companion", "same-day", returned + 1000),
    zone,
  );
  assert.equal(derive(f, [], [], returned + 1000).growth.temporaryPenalty, 2);
  f = applyPetActivity(f, activity("digestion", "day2", returned + DAY), zone);
  assert.equal(derive(f, [], [], returned + DAY).growth.temporaryPenalty, 1);
  f = applyPetActivity(
    f,
    activity("feeding", "day3", returned + 2 * DAY),
    zone,
  );
  assert.equal(
    derive(f, [], [], returned + 2 * DAY).growth.temporaryPenalty,
    0,
  );
  for (const kind of ["forage", "pat"] as const)
    assert.equal(
      derive(
        applyPetActivity(fresh(), activity(kind, kind, returned), zone),
        [],
        [],
        returned,
      ).growth.temporaryPenalty,
      3,
    );
});
test("S/T/U: pat raises Bond a little, daily cap prevents spam; Companion earns more", () => {
  const initial = fresh();
  const pat = applyPetActivity(initial, activity("pat"), zone);
  assert.equal(pat.lifetimeXp, initial.lifetimeXp);
  assert.ok(pat.bond > initial.bond);
  let spam = initial;
  for (let i = 0; i < 1000; i++)
    spam = applyPetActivity(spam, activity("pat", `${i}`), zone);
  assert.ok(spam.bond - initial.bond <= petStateConfig.bond.patDailyCap + 1e-8);
  assert.ok(
    applyPetActivity(initial, activity("companion"), zone).bond > pat.bond,
  );
});
test("V/W/X: Bond grace, gentle decay and historical retention never affect learning", () => {
  const f = fresh({ bond: 100, historicalPeakBond: 100 });
  assert.equal(derive(f, [], [], now + 3 * DAY).bond.value, 100);
  assert.equal(derive(f, [], [], now + 4 * DAY).bond.value, 99.9);
  assert.equal(derive(f, [], [], now + 1000 * DAY).bond.value, 78);
  const words = [
    word("pending"),
    reviewScheduler.initializeItem(word("due", false), now - DAY * 3),
  ];
  const before = JSON.stringify(words);
  const a = derive(f, words),
    b = derive({ ...f, bond: 0, historicalPeakBond: 0 }, words);
  assert.equal(a.primaryNeed, b.primaryNeed);
  assert.equal(a.fullness, b.fullness);
  assert.equal(a.digestionLoad, b.digestionLoad);
  assert.equal(a.reviewNeed, b.reviewNeed);
  assert.equal(JSON.stringify(words), before);
});
test("Y/Z/AA/AB: needs are thresholded Feeding > Digestion > Companion; single typo cannot take priority", () => {
  const due = reviewScheduler.initializeItem(word("due", false), now - DAY * 3);
  const errors = Array.from({ length: 8 }, (_, i) => error(`${i}`));
  const all = derive(
    { ...fresh(), fullnessState: { ...fresh().fullnessState!, value: 20 } },
    [...pending(5), due],
    errors,
  );
  assert.equal(all.primaryNeed, "feeding");
  assert.deepEqual(all.secondaryNeeds, ["digestion", "companion"]);
  assert.equal(derive(fresh(), [due], errors).primaryNeed, "digestion");
  assert.equal(derive(fresh(), [due]).primaryNeed, "companion");
  assert.equal(derive(fresh(), [due], [error()]).primaryNeed, "companion");
  assert.equal(derive(fresh(), pending(1)).primaryNeed, "none");
});
test("AC/AD/AE: offline deterministic derivation, sleepy return, read-only snapshot and reload", () => {
  const fetcher = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls++;
    throw new Error("Pet engine must be offline");
  };
  try {
    const f = fresh();
    const state = derive(f, [], [], now + 60 * DAY);
    assert.equal(state.mood, "sleepy");
    assert.deepEqual(
      derive(
        petFactsSchema.parse(JSON.parse(JSON.stringify(f))),
        [],
        [],
        now + 60 * DAY,
      ),
      state,
    );
    const snapshot = petContextSnapshot(state, "Lexi");
    assert.equal(Object.isFrozen(snapshot), true);
    assert.equal(snapshot.primaryNeed, state.primaryNeed);
    assert.equal(calls, 0);
  } finally {
    globalThis.fetch = fetcher;
  }
});
test("Reaction cooldown/expiry and supportive struggle, never shame or per-keystroke rewards", () => {
  const a = applyPetActivity(fresh(), activity("forage", "one"), zone);
  const b = applyPetActivity(a, activity("forage", "two", now + 1000), zone);
  assert.equal(b.lastReaction?.id, "one");
  assert.equal(
    derive(b, [], [], now + petStateConfig.reaction.durationMs)
      .availablePetReaction,
    undefined,
  );
  const struggle = applyPetActivity(
    b,
    activity("companion", "try", now + 3000, { struggled: true }),
    zone,
  );
  assert.equal(struggle.lastReaction?.kind, "supportive");
  assert.equal(derive(struggle, [], [], now + 3000).mood, "happy");
});
test("Migration retains old earned XP and historical facts; backup and refresh do not award old history twice", () => {
  const legacy = { ...stats, level: 3, exp: 27 };
  const f = migratePetFacts(legacy, [], now);
  assert.equal(f.lifetimeXp, 200 + 260 + 27);
  assert.equal(
    migratePetFacts(
      {
        ...legacy,
        petFacts: { ...f, lifetimeXp: 5000, lastRecoveryDay: null } as any,
      },
      [],
      now,
    ).lifetimeXp,
    5000,
  );
  const old: LearningEvent[] = [
    { id: "old-fed", type: "FED", timestamp: now - DAY, wordId: "old" },
  ];
  const migrated = reconcilePetFacts(legacy, [], old, [], now, zone);
  assert.equal(migrated.lifetimeXp, f.lifetimeXp);
  const body = {
    version: 2,
    words: [],
    passages: [],
    petStats: { ...legacy, petFacts: migrated },
    reviewEvents: [],
    learningEvents: old,
  };
  const restored = parseBackup(JSON.stringify(body));
  assert.deepEqual(restored.petStats.petFacts, migrated);
  assert.equal(
    parseBackup(JSON.stringify({ ...body, petStats: legacy })).petStats
      .petFacts,
    undefined,
  );
  assert.throws(() =>
    parseBackup(
      JSON.stringify({
        ...body,
        petStats: { ...legacy, petFacts: { ...migrated, lifetimeXp: -1 } },
      }),
    ),
  );
});
test("Companion/Remix uses saved segment evidence, unreviewed/generation/feedback have zero rewards", () => {
  const review = (
    id: string,
    outcome: "recalled" | "struggled" | "unreviewed",
  ): ReviewEvent => ({
    id,
    wordId: id,
    mode: "rewrite",
    outcome: "practice",
    answer: "rewritten",
    timestamp: now,
    recallEvidence: {
      eventId: id,
      itemId: id,
      timestamp: now,
      sessionId: "s",
      segmentId: "segment",
      source: "remix",
      outcome,
    },
  });
  const reviews = [
    review("r", "recalled"),
    review("s", "struggled"),
    review("u", "unreviewed"),
  ];
  const activities = petActivities([], [], [...reviews, reviews[0]]);
  assert.equal(activities.length, 1);
  const f = applyPetActivity(fresh(), activities[0], zone);
  assert.equal(f.lifetimeXp, 11);
  assert.equal(f.bond - fresh().bond, 1.5);
  assert.equal(petActivities([], [], [reviews[2]]).length, 0);
  const reconciled = reconcilePetFacts(
    { ...stats, petFacts: fresh() },
    [],
    [],
    reviews,
    now,
    zone,
  );
  assert.deepEqual(
    reconcilePetFacts(
      { ...stats, petFacts: reconciled },
      [],
      [],
      reviews,
      now,
      zone,
    ),
    reconciled,
  );
});
