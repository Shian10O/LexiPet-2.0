import { test } from "node:test";
import assert from "node:assert/strict";
import { CapturedWord } from "../types";
import { removeCapturedContext } from "../services/contextRemoval";

const word = {
  id: "word",
  word: "gather",
  contextSentence: "We gather here.",
  capturedAt: 1,
  isReviewed: false,
  learningState: "foraged",
  contexts: [
    { id: "one", sentence: "We gather here.", collectedAt: 1 },
    { id: "two", sentence: "They gathered outside.", collectedAt: 2 },
  ],
} as CapturedWord;

test("context deletion preserves siblings, is idempotent and removes empty unlearned capture", () => {
  const remaining = removeCapturedContext(word, "one")!;
  assert.equal(remaining.contexts!.length, 1);
  assert.equal(remaining.contextSentence, "They gathered outside.");
  assert.equal(word.contexts!.length, 2);
  assert.equal(removeCapturedContext(remaining, "one"), remaining);
  assert.equal(removeCapturedContext(remaining, "two"), null);
});

test("collection management can remove the last learned context without changing default deletion", () => {
  const learned = { ...word, isReviewed: true, learningState: "fed" as const };
  const one = removeCapturedContext(learned, "one", {
    deleteRecordWhenEmpty: true,
  })!;
  assert.equal(one.contexts!.length, 1);
  assert.equal(one.isReviewed, true);
  assert.equal(
    removeCapturedContext(one, "two", { deleteRecordWhenEmpty: true }),
    null,
  );
  assert.equal(
    removeCapturedContext(learned, "missing", { deleteRecordWhenEmpty: true }),
    learned,
  );
  assert.equal(learned.contexts!.length, 2);
});

test("last-context deletion preserves learned state and legacy captures are supported", () => {
  const learned = {
    ...word,
    contexts: undefined,
    isReviewed: true,
    learningState: "fed" as const,
  };
  const remaining = removeCapturedContext(learned, learned.id)!;
  assert.equal(remaining.learningState, "fed");
  assert.equal(remaining.isReviewed, true);
  assert.equal(remaining.contextSentence, "");
  assert.deepEqual(remaining.contexts, []);
});
