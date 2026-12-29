import { test } from "node:test";
import assert from "node:assert/strict";
import {
  feedingRangeFinished,
  completeTwoRounds,
} from "../services/learningCompletion";
import { hasPendingReviewDraft } from "../services/companionResume";
test("Feeding completion means every available context in this range, not merely every Word ID", () => {
  const word: any = {
    id: "w",
    contexts: [
      { id: "a", sentence: "One." },
      { id: "b", sentence: "Two." },
    ],
  };
  assert.equal(feedingRangeFinished([word], [{ word, contextId: "a" }]), false);
  assert.equal(
    feedingRangeFinished(
      [{ ...word, contexts: [word.contexts[0]] }],
      [{ word, contextId: "a" }],
    ),
    true,
  );
});
test("two-round celebration requires all form/meaning evidence and no skip, never a legacy unknown or first-round only", () => {
  const state: any = {
    completionProofVersion: 1,
    skippedTargets: [],
    groups: [{ id: "g", wordIds: ["w"], targets: [] }],
    references: ["g"],
    answers: {},
    events: [
      { wordId: "w", reviewPhase: "form", answer: "word" },
      { wordId: "w", reviewPhase: "meaning", answer: "meaning" },
    ],
  };
  assert.equal(completeTwoRounds(state), true);
  assert.equal(completeTwoRounds({ ...state, skippedTargets: ["w"] }), false);
  assert.equal(
    completeTwoRounds({ ...state, events: state.events.slice(0, 1) }),
    false,
  );
  assert.equal(
    completeTwoRounds({ ...state, completionProofVersion: undefined }),
    false,
  );
  assert.equal(
    hasPendingReviewDraft({
      ...state,
      round: "meaning",
      events: state.events.slice(0, 1),
    }),
    true,
  );
  assert.equal(hasPendingReviewDraft({ ...state, round: "done" }), false);
});

test("new due work refreshes an empty snapshot but cannot interrupt unfinished Round2 or its transition", async () => {
  const { refreshCompanionSnapshot } =
    await import("../services/companionResume");
  const { createCompanionSession } =
    await import("../services/companionSession");
  const { reviewScheduler } = await import("../services/reviewScheduler");
  const now = Date.now();
  const session = createCompanionSession([], now),
    w: any = reviewScheduler.initializeItem(
      {
        id: "due",
        word: "word",
        isReviewed: true,
        fedAt: now - 3 * 86400000,
        capturedAt: now - 4 * 86400000,
        contextSentence: "A word.",
        learningState: "fed",
      } as any,
      now - 3 * 86400000,
    );
  assert.notEqual(refreshCompanionSnapshot(session, [w], null, now), session);
  const pending = {
    round: "form",
    done: ["w"],
    groups: [{ wordIds: ["w"] }],
    events: [{ wordId: "w", reviewPhase: "form" }],
  };
  assert.equal(hasPendingReviewDraft(pending), true);
  assert.equal(refreshCompanionSnapshot(session, [w], pending, now), session);
});


test("celebration receipt claims are presentation-only and idempotent across remounts",async()=>{
 const {claimCelebration}=await import("../services/learningCompletion");assert.equal(claimCelebration("fixture-unique-completion"),true);assert.equal(claimCelebration("fixture-unique-completion"),false);
});
