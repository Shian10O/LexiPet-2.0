import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRelationship,
  reconcileRelationship,
  relationshipView,
  previewRelationshipMigration,
  approveRelationshipMigration,
  mergeRelationship,
  intimateBond,
  liquidVitality,
  relationshipSchema,
} from "../services/relationshipGrowth";
import { migratePetFacts, reconcilePetFacts } from "../services/petStateEngine";
import { parseBackup } from "../services/backup";
import { PetState } from "../types";
const t = Date.parse("2026-10-01T12:00:00+08:00"),
  day = 86400000,
  zone = "Asia/Shanghai";
const event = (id: string, kind = "PRACTICE_COMPLETED", at = t) =>
  ({
    id,
    type: kind,
    timestamp: at,
    wordId: "w",
    metadata: { mode: "type" },
  }) as any;
const word = (at = t) =>
  ({
    id: "w",
    word: "test",
    definition: "",
    contextSentence: "A test.",
    analysis: {
      word: "test",
      definition: "",
      phonetic: "",
      morphology: "",
      usageNuance: "",
      relatedWords: [],
      exampleSentence: "A test.",
      synonyms: [],
      antonyms: [],
    },
    capturedAt: at,
    isReviewed: false,
    contexts: [
      {
        id: "c",
        externalId: "external-c",
        collectedAt: at,
        sentence: "A test.",
      },
    ],
  }) as any;
const stats: any = {
  name: "Lexi",
  level: 1,
  exp: 0,
  nextLevelExp: 200,
  hunger: 100,
  happiness: 80,
  digestion: 0,
  vitality: 100,
  lastFedAt: t,
  lastInteractionAt: t,
  lastDetoxAt: 0,
  state: PetState.HAPPY,
  errorRecords: [],
  focusWords: [],
};
test("daily strongest contribution upgrades .25 → .5 → 1; repeated events and burst activity do not add", () => {
  let p = createRelationship(t - 1, zone);
  p = reconcileRelationship(p, [], [event("p", "PET_INTERACTED")], [], t);
  assert.equal(relationshipView(p).credits, 0.25);
  p = reconcileRelationship(p, [word()], [event("p", "PET_INTERACTED")], [], t);
  assert.equal(relationshipView(p).credits, 0.5);
  const events = Array.from({ length: 50 }, (_, i) => event("learning-" + i));
  p = reconcileRelationship(p, [word()], events, [], t);
  assert.equal(relationshipView(p).credits, 1);
  assert.deepEqual(reconcileRelationship(p, [word()], events, [], t), p);
});
test("Pat alone needs 64 effective days; daily learning fills on day 16 and offline does not lower liquid", () => {
  for (const [kind, count] of [
    ["PRACTICE_COMPLETED", 16],
    ["PET_INTERACTED", 64],
  ] as const) {
    const events = Array.from({ length: count }, (_, i) =>
      event(String(i), kind, t + i * day),
    );
    const p = reconcileRelationship(
      createRelationship(t - 1, zone),
      [],
      events,
      [],
      t + count * day,
    );
    assert.equal(relationshipView(p).fill, 1);
    assert.deepEqual(
      reconcileRelationship(p, [], events, [], t + 500 * day),
      p,
    );
  }
});
test("skips, unsaved input, idle and zero completed Remix do not count", () => {
  const events = [
    { ...event("skip"), metadata: { outcome: "unreviewed" } },
    {
      ...event("remix"),
      metadata: { source: "light_remix", sentencesPracticed: 0 },
    },
  ];
  const reviews: any[] = [
    {
      id: "r",
      timestamp: t,
      answer: "",
      recallEvidence: { eventId: "r", outcome: "unreviewed" },
    },
  ];
  assert.equal(
    relationshipView(
      reconcileRelationship(
        createRelationship(t - 1, zone),
        [],
        events,
        reviews,
        t,
      ),
    ).credits,
    0,
  );
});
test("timezone pinned; stable event retains its date across travel/merge and repeated import", () => {
  const a = reconcileRelationship(
    createRelationship(t - 1, zone),
    [],
    [event("one")],
    [],
    t,
  );
  const b = reconcileRelationship(
    createRelationship(t - 1, "America/Los_Angeles"),
    [],
    [event("one")],
    [],
    t,
  );
  assert.equal(Object.keys(mergeRelationship(a, b).receipts).length, 1);
  assert.equal(relationshipView(mergeRelationship(a, b)).credits, 1);
  assert.deepEqual(mergeRelationship(a, a), a);
});
test("legacy migration remains preview-only; no days inferred from Bond=100", () => {
  const legacy = { ...stats, happiness: 100 };
  const facts = migratePetFacts(legacy, [], t);
  assert.equal(
    reconcilePetFacts({ ...legacy, petFacts: facts }, [], [], [], t, zone)
      .relationship,
    undefined,
  );
  const preview = previewRelationshipMigration([], [], [], t, zone);
  assert.equal(preview.view.credits, 0);
  assert.equal(
    relationshipView(approveRelationshipMigration(preview, "start-now", t))
      .fill,
    0.15,
  );
  const history = previewRelationshipMigration(
    [],
    Array.from({ length: 8 }, (_, i) => event(String(i), "FED", t - i * day)),
    [],
    t,
    zone,
  );
  assert.equal(history.view.credits, 8);
  assert.equal(history.view.fill, 0.15 + 0.85 * (1 - 0.5 ** 1.5));
});
test("old backup reads unchanged; new backup roundtrips ledger without changing original Bond", () => {
  const old = {
    version: 2,
    words: [word()],
    passages: [],
    petStats: { ...stats, petFacts: migratePetFacts(stats, [], t) },
    reviewEvents: [],
    learningEvents: [],
  };
  const parsed = parseBackup(JSON.stringify(old));
  assert.equal(parsed.petStats.petFacts?.relationship, undefined);
  const progress = reconcileRelationship(
    createRelationship(t - 1, zone),
    [word()],
    [event("learn")],
    [],
    t,
  );
  const backup = {
    ...old,
    petStats: {
      ...old.petStats,
      petFacts: { ...old.petStats.petFacts, relationship: progress },
    },
  };
  const next = parseBackup(JSON.stringify(backup));
  assert.deepEqual(next.petStats.petFacts?.relationship, progress);
  assert.equal(next.petStats.petFacts?.bond, 80);
  assert.ok(relationshipSchema.safeParse(progress).success);
});
test("new relationship stage gates intimacy; Mood changes vitality but never liquid height", () => {
  assert.equal(intimateBond(100, "new"), 39);
  assert.equal(intimateBond(100, "familiar"), 64);
  assert.equal(intimateBond(80, "close"), 80);
  assert.ok(
    liquidVitality("uncomfortable", "idle_content") <
      liquidVitality("happy", "delighted"),
  );
  const p = reconcileRelationship(
    createRelationship(t - 1, zone),
    [],
    [event("a")],
    [],
    t,
  );
  const height = relationshipView(p).fill;
  liquidVitality("sleepy", "sleepy");
  assert.equal(relationshipView(p).fill, height);
});
