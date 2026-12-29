import test from "node:test";
import assert from "node:assert/strict";
import type { CapturedWord } from "../types";
import {
  studioMaterials,
  studioBatch,
  materialForSource,
  newStudioSession,
  studioSessionSchema,
} from "../services/studioPractice";
const words = [
  "dormant",
  "linger",
  "salient",
  "reluctant",
  "contingent",
  "approval",
].map(
  (word, i) =>
    ({
      id: "w" + i,
      word,
      contextSentence:
        i < 2 ? "The dormant seeds linger." : `The ${word} example.`,
      contexts: [
        {
          id: "c" + i,
          sentence:
            i < 2 ? "The dormant seeds linger." : `The ${word} example.`,
          collectedAt: i + 1,
        },
      ],
      capturedAt: i,
      analysis: {},
      definition: "",
      isReviewed: false,
    }) as CapturedWord,
);
test("Studio groups only real saved sentences and carries every target's own Context ID", () => {
  const pool = studioMaterials(words, "SENTENCE"),
    m = pool.find((m) => m.sentence.includes("seeds"))!;
  assert.equal(pool.length, 5);
  assert.deepEqual(m.targets, [
    { wordId: "w0", contextId: "c0" },
    { wordId: "w1", contextId: "c1" },
  ]);
  assert.deepEqual(materialForSource(words, m.sentence), m);
  assert.deepEqual(
    materialForSource(words, "An external selected sentence.").targets,
    [],
  );
});
test("Studio batches cap at five distinct units, prefer unseen material and use the honest small-pool count", () => {
  const pool = studioMaterials(words, "WORD");
  const batch = studioBatch(pool, [], () => 0.7);
  assert.equal(batch.length, 5);
  assert.equal(new Set(batch.map((m) => m.wordId)).size, 5);
  const next = studioBatch(
    pool,
    batch.map((m) => m.id),
    () => 0.2,
  );
  assert.ok(!batch.some((m) => m.id === next[0].id));
  assert.equal(studioBatch(pool.slice(0, 2)).length, 2);
});
test("Studio snapshots retain input/stage/index independently from later source-array changes", () => {
  const s = {
    ...newStudioSession(studioBatch(studioMaterials(words, "WORD"))),
    index: 1,
    step: 3,
    input: "dr",
  };
  const restored = studioSessionSchema.parse(JSON.parse(JSON.stringify(s)));
  words[0].notes = "metadata";
  assert.equal(restored.index, 1);
  assert.equal(restored.step, 3);
  assert.equal(restored.input, "dr");
  assert.equal(restored.practiceId, s.practiceId);
  assert.equal(
    studioSessionSchema.safeParse({ ...s, index: 9 }).success,
    false,
  );
});

import { roundAnswerKey } from "../services/twoRoundReview";
test("Round 1 answers are scoped to the sentence: local slot zero must never reuse an earlier sentence answer", () => {
  const answers = { [roundAnswerKey("sentence A", "0")]: "contingent" };
  assert.equal(answers[roundAnswerKey("sentence B", "0")], undefined);
  assert.equal(answers[roundAnswerKey("sentence A", "0")], "contingent");
  assert.notEqual(roundAnswerKey("a:b", "c"), roundAnswerKey("a", "b:c"));
});
