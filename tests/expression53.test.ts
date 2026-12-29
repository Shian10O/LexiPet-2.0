import { test } from "node:test";
import assert from "node:assert/strict";
import { reviewScheduler } from "../services/reviewScheduler";
import {
  recallEvent,
  groupedRecall,
  roundReviewEventSchema,
} from "../services/twoRoundReview";
import { applyCompanionEvent } from "../services/companionLedger";
import { currentRemixCandidates } from "../services/lightRemix";
import { schedulerKey } from "../services/reviewScheduler";
const now = Date.now(),
  word: any = reviewScheduler.initializeItem(
    {
      id: "w1",
      word: "dormant",
      definition: "",
      contextSentence: "The seeds remained dormant.",
      capturedAt: now - 4 * 86400000,
      fedAt: now - 3 * 86400000,
      learningState: "fed",
      isReviewed: true,
      analysis: { word: "dormant" } as any,
    },
    now - 3 * 86400000,
  );
test("All three expression modes preserve Round 1 scheduler byte-for-byte and never carry Remix deferral", () => {
  const group = groupedRecall([word])[0];
  const first = recallEvent("s", group, word.id, "dormant", "recalled", now);
  const scheduled = applyCompanionEvent(word, first);
  assert.equal(applyCompanionEvent(scheduled, first), scheduled);
  for (const mode of ["explain", "replace", "rewrite"] as const) {
    const event = {
      ...recallEvent(
        "s",
        group,
        word.id,
        "My actual answer",
        "unreviewed",
        now,
        true,
      ),
      expressionPractice: {
        mode,
        groupId: group.id,
        targetWordIds: [word.id],
        inputs: { [word.id]: "My actual answer" },
        anchors: [1],
      },
    };
    const parsed = roundReviewEventSchema.parse(event);
    assert.equal(parsed.expressionPractice!.mode, mode);
    assert.equal(applyCompanionEvent(scheduled, event), scheduled);
    assert.equal(event.recallEvidence.outcome, "unreviewed");
    assert.equal((event as any).remixPractice, undefined);
  }
});
test("Remix eligibility uses live due/deferral, independent of a cleared UI session", () => {
  assert.equal(currentRemixCandidates([word], now).eligible.length, 1);
  const def = {
    ...word,
    remixDeferral: {
      sessionId: "r",
      until: now + 100000,
      appliedAt: now,
      schedulerKey: schedulerKey(reviewScheduler.getReviewState(word, now)),
    },
  };
  assert.equal(currentRemixCandidates([def], now).eligible.length, 0);
  assert.match(
    currentRemixCandidates([def], now).reason,
    /temporarily deferred/,
  );
  const next = applyCompanionEvent(
    word,
    recallEvent(
      "s",
      groupedRecall([word])[0],
      word.id,
      "dormant",
      "recalled",
      now,
    ),
  );
  assert.equal(currentRemixCandidates([next], now).eligible.length, 0);
  assert.match(currentRemixCandidates([next], now).reason, /Round 1/);
});
