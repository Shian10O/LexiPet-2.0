import { test } from "node:test";
import assert from "node:assert/strict";
import { CapturedWord } from "../types";
import { reviewScheduler, schedulerKey } from "../services/reviewScheduler";
import { createLightRemix, importLightRemix } from "../services/lightRemix";
import {
  createRemixPracticeEvents,
  applyRemixPractice,
  predictGoodAt,
} from "../services/remixPractice";
import {
  journalCompanionEvents,
  recoverCompanionWords,
  recoverCompanionReviews,
} from "../services/companionLedger";
const now = Date.UTC(2026, 9, 17, 4);
const word = (id: string, text = "gather") =>
  reviewScheduler.initializeItem(
    {
      id,
      word: text,
      definition: "come together",
      contextSentence: `We ${text}.`,
      capturedAt: now - 86400000,
      fedAt: now - 86400000,
      isReviewed: true,
      learningState: "fed",
      analysis: {
        word: text,
        definition: "come together",
        exampleSentence: `We ${text}.`,
        relatedWords: [],
        synonyms: [],
        antonyms: [],
        morphology: "",
        usageNuance: "",
        phonetic: "",
      },
    } as CapturedWord,
    now - 86400000,
  );
test("Approved 2/3 delay is separate from every FSRS field and records honest coverage", () => {
  const words = [word("one"), word("two", "travel"), word("three", "allocate")];
  const before = JSON.stringify(words);
  const session = importLightRemix(
    createLightRemix(words, "parent", now),
    "We gathered. We travel.",
  );
  assert.throws(() =>
    createRemixPracticeEvents({ ...session, completedAt: now }, words),
  );
  session.cards[0].inputs.explain = "come together";
  session.completedAt = now;
  const events = createRemixPracticeEvents(session, words);
  assert.deepEqual(
    events.map((e) => e.remixPractice?.status),
    ["practiced", "covered_unpracticed", "uncovered"],
  );
  assert.equal(events.filter((e) => e.remixPractice?.session).length, 1);
  for (const [index, event] of events.entries()) {
    assert.equal(event.outcome, "practice");
    assert.equal(event.recallEvidence, undefined);
    const changed = applyRemixPractice(words[index], event);
    assert.deepEqual(changed.scheduler, words[index].scheduler);
    assert.deepEqual(changed.review, words[index].review);
    assert.equal(changed.learningState, words[index].learningState);
    if(index>0){
      assert.equal(changed,words[index]);
      assert.equal(event.remixPractice?.nextReviewAt,undefined);
      assert.equal(reviewScheduler.getDueItems([changed],now).length,1);
      continue;
    }
    const interval = predictGoodAt(words[index], now) - now;
    assert.equal(
      reviewScheduler.getNextReview(changed, now),
      now + Math.floor((interval * 2) / 3),
    );
    assert.equal(reviewScheduler.getDueItems([changed], now).length, 0);
    assert.equal(
      reviewScheduler.getDueItems(
        [changed],
        reviewScheduler.getNextReview(changed),
      ).length,
      1,
    );
    assert.deepEqual(applyRemixPractice(changed, event), changed);
  }
  assert.equal(JSON.stringify(words), before);
  session.cards.forEach((c) => (c.skipped = true));
  assert.throws(() => createRemixPracticeEvents(session, words));
});
test("A real review supersedes a deferral; stale batches cannot postpone changed memory states", () => {
  const original = word("one");
  const session = importLightRemix(
    createLightRemix([original], "parent", now),
    "We gather.",
  );
  session.cards[0].inputs.replace = "meet";
  session.cards[0].mode = "replace";
  session.completedAt = now;
  const event = createRemixPracticeEvents(session, [original])[0];
  const deferred = applyRemixPractice(original, event);
  const reviewed = reviewScheduler.recordReview(deferred, {
    eventId: "real",
    itemId: original.id,
    timestamp: now + 1,
    source: "companion",
    outcome: "recalled",
    sessionId: "real",
    segmentId: "real",
  });
  assert.notEqual(
    schedulerKey(reviewed.scheduler!),
    event.remixPractice?.schedulerKey,
  );
  assert.equal(
    reviewScheduler.getNextReview(reviewed),
    reviewed.scheduler?.dueAt,
  );
  assert.equal(applyRemixPractice(reviewed, event), reviewed);
  const stale = createRemixPracticeEvents(session, [reviewed])[0];
  assert.equal(stale.remixPractice?.nextReviewAt, undefined);
});
test("Journal recovery keeps practice snapshot and independent delay without fake recall evidence", () => {
  const values = new Map<string, string>();
  const previous = globalThis.localStorage;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k: string) => values.get(k) || null,
      setItem: (k: string, v: string) => values.set(k, v),
    },
  });
  try {
    const original = word("one");
    const session = importLightRemix(
      createLightRemix([original], "p", now),
      "We gather.",
    );
    session.cards[0].inputs.explain = "meet";
    session.completedAt = now;
    const events = createRemixPracticeEvents(session, [original]);
    journalCompanionEvents(events);
    assert.equal(recoverCompanionReviews([]).length, 1);
    const restored = recoverCompanionWords([original])[0];
    assert.deepEqual(restored.scheduler, original.scheduler);
    assert.equal(restored.remixDeferral?.practiceId, events[0].id);
    assert.deepEqual(recoverCompanionWords([restored]), [restored]);
  } finally {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: previous,
    });
  }
});
