import { test } from "node:test";
import assert from "node:assert/strict";
import { CapturedWord } from "../types";
import {
  createLightRemix,
  importLightRemix,
  changeRemixMode,
  remixCoverage,
  remixGenerationPrompt,
  remixFeedbackPrompt,
  googlePromptUrl,
  GOOGLE_REMIX_URL_LIMIT,
} from "../services/lightRemix";
const words = ["gather", "child", "assessment", "allocate", "unused"].map(
  (word, i) =>
    ({
      id: `w${i}`,
      word,
      definition: word,
      contextSentence: `We discuss ${word}.`,
      capturedAt: 1,
      fedAt: 1,
      isReviewed: true,
      learningState: "fed",
      analysis: {
        word,
        definition: word,
        exampleSentence: `We discuss ${word}.`,
        relatedWords: [],
        synonyms: [],
        antonyms: [],
        morphology: "",
        usageNuance: "",
        phonetic: "",
      },
    }) as CapturedWord,
);
const base = () => createLightRemix(words, "parent", 1000);
test("One paste preserves paragraph order, abbreviations, reliable inflections and excludes inline Unused Words", () => {
  const session = importLightRemix(
    base(),
    "Dr. Maya Chen gathered the children in the U.S. office. They assessed the results.\n\nNASA allocated $5 million in 2025.\n\n**Unused Words:** unused, assessment",
  );
  assert.equal(session.cards.length, 3);
  assert.match(session.cards[0].text, /^Dr\. Maya/);
  assert.deepEqual(
    session.cards.map((c) => c.paragraph),
    [0, 0, 1],
  );
  const status = remixCoverage(session);
  assert.equal(
    status.find((s) => s.itemId === "w0")?.status,
    "covered_unpracticed",
  );
  assert.equal(
    status.find((s) => s.itemId === "w1")?.status,
    "covered_unpracticed",
  );
  assert.equal(status.find((s) => s.itemId === "w2")?.status, "uncovered"); // assessed is not assessment
  assert.equal(status.find((s) => s.itemId === "w4")?.status, "uncovered");
  assert.match(session.unusedText, /assessment/);
  assert.ok(session.cards[0].targets.some((t) => t.surface === "children"));
});
test("Task inheritance changes only later unstarted cards and retains all per-mode drafts", () => {
  let cards = importLightRemix(
    base(),
    "They gather. The children play. We allocate funds.",
  ).cards;
  cards[1].started = true;
  cards[1].inputs.explain = "young people";
  cards = changeRemixMode(cards, cards[0].id, "replace");
  assert.deepEqual(
    cards.map((c) => c.mode),
    ["replace", "explain", "replace"],
  );
  cards = changeRemixMode(cards, cards[0].id, "rewrite");
  assert.equal(cards[1].inputs.explain, "young people");
  cards[0].inputs.rewrite = "People meet.";
  cards = changeRemixMode(cards, cards[0].id, "explain");
  assert.equal(cards[0].inputs.rewrite, "People meet.");
});
test("Coverage distinguishes practice, skipped/unstarted coverage, and missing words; no prompt truncation", () => {
  assert.throws(() => importLightRemix(base(), "Unused Words: gather, child"));
  assert.equal(createLightRemix([], "empty").candidates.length, 0);
  assert.ok(
    importLightRemix(
      base(),
      "This gatheringstone is imaginary.",
    ).uncertainIds.includes("w0"),
  );
  const session = importLightRemix(base(), "They gather. The children play.");
  assert.ok(remixCoverage(session).every((s) => s.status !== "practiced"));
  session.cards[0].inputs.explain = "come together";
  assert.equal(remixCoverage(session)[0].status, "practiced");
  session.cards[0].skipped = true;
  assert.equal(remixCoverage(session)[0].status, "covered_unpracticed");
  const prompt =
    remixGenerationPrompt(session) + "\n" + "长文本 ".repeat(3000) + "TAIL";
  // Community explicitly does not expose the old Personal Google launch.
  assert.throws(() => googlePromptUrl(prompt), /unavailable in Community/);
  assert.match(remixFeedbackPrompt(session), /Task: explain/);
  const adjusted = importLightRemix(
    base(),
    "Dr. Chen arrived. This stays on one card.\n\nWe gather.",
    true,
  );
  assert.equal(adjusted.cards.length, 2);
});
