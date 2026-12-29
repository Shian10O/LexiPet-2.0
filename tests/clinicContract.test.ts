import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CLINIC_FEEDBACK_SCHEMA_VERSION,
  CLINIC_RUBRIC_VERSION,
  CLINIC_TRANSFER_SCHEMA_VERSION,
  canSaveClinicWorkWithoutAi,
  classifyClinicDocument,
  clinicEvaluationVisibility,
  clinicFeedbackSchema,
  clinicMetricsOf,
  evaluateTransferCandidate,
  finalizeTransferGeneration,
  levelProgressPercent,
  metricView,
  readClinicDocument,
  shouldRegenerateForUiLanguage,
  taskMetricIds,
  transferGenerationSchema,
  transferTaskSchema,
  validateClinicFeedback,
  type ClinicFeedback,
  type FeedbackLanguage,
} from "../services/clinicContract";
import {
  adaptClinicFeedbackOutput,
  adaptTransferGenerationOutput,
} from "../server/clinicFeedbackAdapter.mjs";

const SOURCE =
  "Communication technology has altered the routines of people who work far from home. A shared calendar can make calls easier to arrange across different time zones. Yet a busy screen can distract someone from a conversation nearby.";

const GREEN =
  "Well-planned neighborhood trees play a critical role in cooling busy streets. Community gardens provide essential areas for quiet walks and conversation. Their soil and leaves can contribute by filtering pollutants from nearby roads.";

function sentenceFeedback(
  overrides: Partial<ClinicFeedback> = {},
): ClinicFeedback {
  return {
    schemaVersion: CLINIC_FEEDBACK_SCHEMA_VERSION,
    rubricVersion: CLINIC_RUBRIC_VERSION,
    taskType: "sentence",
    language: "zh-CN",
    metrics: [
      {
        id: "meaning_preservation",
        level: 4,
        status: "assessed",
        evidence: "原意完整保留。",
      },
      {
        id: "effective_rephrasing",
        level: 0,
        status: "assessed",
        evidence: "几乎逐字照抄，没有自己的改写。",
      },
      {
        id: "language_accuracy",
        level: 4,
        status: "assessed",
        evidence: "语法与拼写正确。",
      },
      {
        id: "contextual_appropriateness",
        level: 3,
        status: "assessed",
        evidence: "符合学术说明文的文体。",
      },
    ],
    corrections: [],
    improvements: [],
    referenceRewrite:
      "Digital tools have reshaped daily routines for people who work at a distance.",
    transferTip: null,
    ...overrides,
  };
}

function transferTask(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: CLINIC_TRANSFER_SCHEMA_VERSION,
    prompt:
      "Write a short proposal explaining why a neighbourhood should keep its public library open. Describe the library's role and its benefits for residents.",
    taskRequirements: [
      { id: "r1", text: "State one clear reason to keep the library open." },
      { id: "r2", text: "Support that reason with a concrete detail." },
    ],
    targetExpressions: [
      {
        expression: "play a critical role in",
        sourceQuote: "play a critical role in",
        variants: ["plays a critical role in"],
        required: true,
        fitnessBasis: "A library can play a critical role in community learning.",
      },
      {
        expression: "provide essential areas for",
        sourceQuote: "provide essential areas for",
        variants: [],
        required: true,
        fitnessBasis: "The library provides essential areas for quiet study.",
      },
    ],
    logicalStructure: [
      { role: "State the main benefit" },
      { role: "Add supporting reasons" },
    ],
    referenceExpressions: [
      { expression: "play a critical role in", note: "Use with a noun phrase." },
    ],
    ...overrides,
  };
}

test("four independent indicators replace any total or weighted score", () => {
  const feedback = sentenceFeedback();
  const parsed = clinicFeedbackSchema.parse(feedback);
  assert.equal("total" in parsed, false);
  assert.equal("score" in parsed, false);
  assert.deepEqual(
    parsed.metrics.map((metric) => metric.id),
    [...taskMetricIds.sentence],
  );
  const view = metricView(parsed);
  assert.deepEqual(
    view.map((metric) => metric.percent),
    [100, 0, 100, 75],
  );
  assert.equal(levelProgressPercent(0), 0);
  assert.equal(levelProgressPercent(4), 100);
});

test("correct but near-copy writing keeps high meaning and low rephrasing", () => {
  const parsed = validateClinicFeedback(sentenceFeedback(), {
    writing:
      "Communication technology has altered the routines of people who work far from home.",
    expectedTask: "sentence",
  });
  const metrics = Object.fromEntries(
    metricView(parsed).map((metric) => [metric.id, metric]),
  );
  assert.equal(metrics.meaning_preservation.level, 4);
  assert.equal(metrics.effective_rephrasing.level, 0);
  assert.equal(metrics.language_accuracy.level, 4);
});

test("a correct expression cannot be reported as a correction", () => {
  const noOp = sentenceFeedback({
    corrections: [
      {
        original: "technology",
        correction: "technology",
        reason: "重复同一个词。",
        category: "grammar",
      },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(noOp).success, false);

  const ungrounded = sentenceFeedback({
    corrections: [
      {
        original: "impact of global warming",
        correction: "effect of global warming",
        reason: "搭配更自然。",
        category: "collocation",
      },
    ],
  });
  assert.throws(
    () =>
      validateClinicFeedback(ungrounded, {
        writing:
          "Communication technology has altered the routines of people who work far from home.",
      }),
    /not in the learner's writing/,
  );
});

test("optional improvements cannot masquerade as errors", () => {
  const withSeverity = sentenceFeedback({
    improvements: [
      {
        original: "altered",
        suggestion: "reshaped",
        reason: "更具体，但原表达正确。",
        severity: "high",
      } as never,
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(withSeverity).success, false);

  const duplicated = sentenceFeedback({
    corrections: [
      {
        original: "altered",
        correction: "changed",
        reason: "这里的搭配需要动词原形。",
        category: "grammar",
      },
    ],
    improvements: [
      {
        original: "altered",
        suggestion: "reshaped",
        reason: "可选：更具体的动词。",
      },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(duplicated).success, false);

  const repeatedReason = sentenceFeedback({
    improvements: [
      { original: "altered", suggestion: "reshaped", reason: "更具体。" },
      { original: "profoundly", suggestion: "deeply", reason: "更具体。" },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(repeatedReason).success, false);
});

test("contextual fit needs genre evidence and never invents a mismatch", () => {
  const unknownGenre = sentenceFeedback({
    metrics: [
      { id: "meaning_preservation", level: 4, status: "assessed", evidence: "完整。" },
      { id: "effective_rephrasing", level: 3, status: "assessed", evidence: "已改写。" },
      { id: "language_accuracy", level: 4, status: "assessed", evidence: "正确。" },
      {
        id: "contextual_appropriateness",
        level: null,
        status: "insufficient_evidence",
        evidence: "没有提供文体或读者信息，无法判断语境适切性。",
      },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(unknownGenre).success, true);

  const academicEmail = sentenceFeedback({
    metrics: [
      { id: "meaning_preservation", level: 4, status: "assessed", evidence: "完整。" },
      { id: "effective_rephrasing", level: 4, status: "assessed", evidence: "已改写。" },
      { id: "language_accuracy", level: 4, status: "assessed", evidence: "正确。" },
      {
        id: "contextual_appropriateness",
        level: 1,
        status: "assessed",
        evidence: "目标文体是学术说明文，kinda 与 Hey 不符合该语境。",
      },
    ],
    improvements: [],
  });
  assert.equal(clinicFeedbackSchema.safeParse(academicEmail).success, true);
});

test("only context-dependent indicators may be left unassessed", () => {
  const invalid = sentenceFeedback({
    metrics: [
      {
        id: "meaning_preservation",
        level: null,
        status: "insufficient_evidence",
        evidence: "没有语境。",
      },
      { id: "effective_rephrasing", level: 3, status: "assessed", evidence: "已改写。" },
      { id: "language_accuracy", level: 4, status: "assessed", evidence: "正确。" },
      { id: "contextual_appropriateness", level: 3, status: "assessed", evidence: "合适。" },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(invalid).success, false);
});

test("transferTip is optional and may be omitted or null", () => {
  const omitted = sentenceFeedback();
  delete (omitted as Record<string, unknown>).transferTip;
  assert.equal(clinicFeedbackSchema.parse(omitted).transferTip, null);

  const explicit = sentenceFeedback({ transferTip: null });
  assert.equal(clinicFeedbackSchema.parse(explicit).transferTip, null);

  const advised = sentenceFeedback({
    transferTip: "用 while 对比两件事时，主句和从句的主语要保持清楚。",
  });
  assert.equal(
    clinicFeedbackSchema.parse(advised).transferTip,
    "用 while 对比两件事时，主句和从句的主语要保持清楚。",
  );
});

test("UI language governs explanations, never the English writing content", () => {
  const chinese = sentenceFeedback({
    improvements: [
      { original: "altered", suggestion: "reshaped", reason: "可选：更具体。" },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(chinese).success, true);

  const chineseInEnglishField = sentenceFeedback({
    referenceRewrite: "科技改变了我们的沟通方式。",
  });
  assert.equal(clinicFeedbackSchema.safeParse(chineseInEnglishField).success, false);

  const englishWithChineseReason = sentenceFeedback({
    language: "en",
    improvements: [
      { original: "altered", suggestion: "reshaped", reason: "可选：更具体。" },
    ],
  });
  assert.equal(clinicFeedbackSchema.safeParse(englishWithChineseReason).success, false);

  // Switching the UI language after feedback exists must not force regeneration.
  assert.equal(
    shouldRegenerateForUiLanguage("zh-CN" as FeedbackLanguage, "en" as FeedbackLanguage),
    false,
  );
  assert.equal(clinicFeedbackSchema.safeParse(chinese).success, true);
});

test("feedback documents are bounded and deduplicated", () => {
  const tooLong = sentenceFeedback({
    referenceRewrite: "word ".repeat(900),
  });
  assert.equal(clinicFeedbackSchema.safeParse(tooLong).success, false);

  const sevenCorrections = sentenceFeedback({
    corrections: Array.from({ length: 7 }, (_, index) => ({
      original: "technology " + index,
      correction: "tech " + index,
      reason: "第 " + index + " 项说明。",
      category: "other" as const,
    })),
  });
  assert.equal(clinicFeedbackSchema.safeParse(sevenCorrections).success, false);
});

test("deterministic transfer checks accept a natural new task", () => {
  const task = transferTaskSchema.parse(transferTask());
  const evaluation = evaluateTransferCandidate(task, GREEN, [
    "play a critical role in",
    "provide essential areas for",
  ]);
  assert.equal(evaluation.passed, true);
  assert.deepEqual(
    evaluation.checks.map((check) => check.id),
    ["natural_fit", "new_context", "suitable_targets", "clear_task", "structure_not_topic"],
  );
  assert.equal(evaluation.warnings.length, 0);
});

test("transfer checks reject copied prompts, padded targets and topic-bound structure", () => {
  const copied = transferTaskSchema.parse(
    transferTask({
      prompt:
        "Well-planned neighborhood trees play a critical role in cooling busy streets, so write about them.",
    }),
  );
  assert.equal(
    evaluateTransferCandidate(copied, GREEN, ["play a critical role in"]).checks.find(
      (check) => check.id === "new_context",
    )?.passed,
    false,
  );

  const unjustified = transferTaskSchema.parse(
    transferTask({
      targetExpressions: [
        {
          expression: "play a critical role in",
          sourceQuote: "play a critical role in",
          variants: [],
          required: true,
          fitnessBasis: "fits",
        },
      ],
    }),
  );
  assert.equal(
    evaluateTransferCandidate(unjustified, GREEN, ["play a critical role in"]).checks.find(
      (check) => check.id === "suitable_targets",
    )?.passed,
    false,
  );

  const source =
    "Maya Chen resigned from Northstar after several safety incidents. The resignation concerned AI risks, prompting lawmakers to demand oversight.";
  const topicBound = transferTaskSchema.parse(
    transferTask({
      targetExpressions: [
        {
          expression: "play a critical role in",
          sourceQuote: "play a critical role in",
          variants: [],
          required: true,
          fitnessBasis: "This expression can describe the board's influence.",
        },
      ],
      logicalStructure: [{ role: "Explain the Northstar oversight chain" }],
    }),
  );
  assert.equal(
    evaluateTransferCandidate(topicBound, source, ["play a critical role in"]).checks.find(
      (check) => check.id === "structure_not_topic",
    )?.passed,
    false,
  );

  const offSelection = evaluateTransferCandidate(
    transferTaskSchema.parse(transferTask()),
    GREEN,
    ["filtering pollutants"],
  );
  assert.equal(
    offSelection.checks.find((check) => check.id === "natural_fit")?.passed,
    false,
  );
});

test("a rejected candidate keeps reasons and a safe fallback", () => {
  const rejected = finalizeTransferGeneration({
    sourcePassage: GREEN,
    selectedExpressions: ["play a critical role in"],
    candidate: transferTask({
      prompt:
        "Well-planned neighborhood trees play a critical role in cooling busy streets, so write about them.",
    }),
    fallback: transferTask(),
  });
  assert.equal(rejected.decision, "reject");
  assert.ok(rejected.rejectionReasons.length >= 1);
  assert.notEqual(rejected.fallback, null);
  assert.equal(transferTaskSchema.safeParse(rejected.fallback).success, true);

  const accepted = finalizeTransferGeneration({
    sourcePassage: GREEN,
    selectedExpressions: ["play a critical role in", "provide essential areas for"],
    candidate: transferTask(),
  });
  assert.equal(accepted.decision, "accept");
  assert.equal(accepted.rejectionReasons.length, 0);
});

test("finalizeTransferGeneration bounds an oversized selection list", () => {
  const selections = Array.from({ length: 15 }, (_, index) => `anchor-${index}`);
  const result = finalizeTransferGeneration({
    sourcePassage: GREEN,
    selectedExpressions: selections,
    candidate: transferTask(),
  });
  // The envelope must satisfy its own strict schema instead of throwing.
  const { checks, warnings, ...envelope } = result;
  assert.equal(transferGenerationSchema.safeParse(envelope).success, true);
  assert.equal(result.selectedExpressions.length, 12);
  assert.deepEqual(result.selectedExpressions.slice(0, 2), ["anchor-0", "anchor-1"]);
});

test("transfer envelope supports explicit rejection without a candidate", () => {
  const result = adaptTransferGenerationOutput(
    {
      schemaVersion: CLINIC_TRANSFER_SCHEMA_VERSION,
      prompt: "Too short",
      taskRequirements: [],
      targetExpressions: [],
    },
    { passage: GREEN, selectedExpressions: [] },
  );
  assert.equal(result.decision, "reject");
  assert.ok(result.rejectionReasons.length >= 1);
});

test("legacy records keep their own shape and never gain four metrics", () => {
  const legacyV2 = {
    schemaVersion: "rewrite-feedback-v2",
    scorerVersion: "rewrite-v1",
    evaluation: {
      version: "rewrite-v1",
      scores: { meaning: 45, rewrite: 30, language: 9, total: 84, uncapped_total: 84, cap: null },
      issues: [],
      meaningPreserved: true,
    },
    feedback: { summary: "Meaning is clear.", strength: "Accurate.", actualErrors: [], optionalImprovements: [] },
  };
  assert.equal(classifyClinicDocument(legacyV2), "rewrite-feedback-v2");
  const legacyView = readClinicDocument(legacyV2);
  assert.equal(legacyView.kind, "rewrite-feedback-v2");
  assert.equal(legacyView.scores?.total, 84);
  assert.equal(legacyView.scores?.meaning, 45);
  assert.equal(legacyView.text, "Meaning is clear.");
  assert.equal(clinicMetricsOf(legacyV2), null);

  const legacyApplication = {
    logicScore: 80,
    languageScore: 70,
    feedback: "Good structure.",
  };
  const applicationView = readClinicDocument(legacyApplication);
  assert.equal(applicationView.kind, "legacy-application");
  assert.deepEqual(applicationView.scores, { logicScore: 80, languageScore: 70 });
  assert.equal(applicationView.text, "Good structure.");
  assert.equal(clinicMetricsOf(legacyApplication), null);

  const legacyRephrase = {
    grammarCorrection: null,
    diversityScore: 55,
    advancedExamples: ["A more precise alternative."],
  };
  const rephraseView = readClinicDocument(legacyRephrase);
  assert.equal(rephraseView.kind, "legacy-rephrase");
  assert.equal(rephraseView.scores?.diversityScore, 55);
  assert.equal(clinicMetricsOf(legacyRephrase), null);

  const legacyReconstruction = { score: 72, feedback: "Clear but thin." };
  assert.equal(classifyClinicDocument(legacyReconstruction), "legacy-reconstruction");
  assert.equal(readClinicDocument(legacyReconstruction).scores?.score, 72);

  const textOnly = { feedback: "Saved.", aiTextOnly: true };
  assert.equal(classifyClinicDocument(textOnly), "text-only");
  assert.equal(readClinicDocument(textOnly).text, "Saved.");
  assert.equal(clinicMetricsOf(textOnly), null);
});

test("a mixed history renders old and new records side by side", () => {
  const history = [
    { logicScore: 80, languageScore: 70, feedback: "Good structure." },
    sentenceFeedback(),
    { score: 72, feedback: "Clear but thin." },
  ];
  const kinds = history.map((item) => readClinicDocument(item).kind);
  assert.deepEqual(kinds, [
    "legacy-application",
    "clinic-feedback-v1",
    "legacy-reconstruction",
  ]);
  assert.notEqual(clinicMetricsOf(history[1]), null);
  assert.equal(clinicMetricsOf(history[0]), null);
  assert.equal(clinicMetricsOf(history[2]), null);
});

test("the evaluation panel only appears for requested, current feedback", () => {
  const document = sentenceFeedback();
  assert.deepEqual(clinicEvaluationVisibility({ requested: false, document }), {
    show: false,
    reason: "not_requested",
  });
  assert.deepEqual(clinicEvaluationVisibility({ requested: true, document: null }), {
    show: false,
    reason: "no_current_feedback",
  });
  assert.deepEqual(
    clinicEvaluationVisibility({
      requested: true,
      document: { logicScore: 80, languageScore: 70, feedback: "Legacy." },
    }),
    { show: false, reason: "no_current_feedback" },
  );
  assert.deepEqual(
    clinicEvaluationVisibility({
      requested: true,
      document,
      taskType: "reconstruction",
    }),
    { show: false, reason: "task_mismatch" },
  );
  const visible = clinicEvaluationVisibility({
    requested: true,
    document,
    taskType: "sentence",
  });
  assert.equal(visible.show, true);
  assert.equal(canSaveClinicWorkWithoutAi(), true);
});

test("server adapter validates new feedback and quotes from the writing", () => {
  const document = sentenceFeedback({
    improvements: [
      { original: "altered", suggestion: "reshaped", reason: "可选：更具体的动词。" },
    ],
  });
  const adapted = adaptClinicFeedbackOutput(document, {
    writing: SOURCE,
    taskType: "sentence",
    language: "zh-CN",
  });
  assert.equal(adapted.schemaVersion, CLINIC_FEEDBACK_SCHEMA_VERSION);

  assert.throws(
    () =>
      adaptClinicFeedbackOutput(
        sentenceFeedback({
          improvements: [
            { original: "not in the text", suggestion: "missing", reason: "x" },
          ],
        }),
        { writing: SOURCE, taskType: "sentence", language: "zh-CN" },
      ),
    /not in the learner's writing/,
  );

  assert.throws(
    () =>
      adaptClinicFeedbackOutput(document, {
        writing: SOURCE,
        taskType: "reconstruction",
        language: "zh-CN",
      }),
    /task mismatch/,
  );
});

test("reconstruction and transfer task indicator sets are enforced", () => {
  const reconstruction = {
    ...sentenceFeedback(),
    taskType: "reconstruction" as const,
    metrics: [
      { id: "content_preservation", level: 4, status: "assessed", evidence: "完整。" },
      { id: "coherence_organisation", level: 3, status: "assessed", evidence: "清楚。" },
      { id: "language_accuracy", level: 4, status: "assessed", evidence: "正确。" },
      { id: "expression_register", level: 3, status: "assessed", evidence: "合适。" },
    ],
  };
  assert.equal(clinicFeedbackSchema.safeParse(reconstruction).success, true);

  const wrongSet = {
    ...reconstruction,
    metrics: sentenceFeedback().metrics,
  };
  assert.equal(clinicFeedbackSchema.safeParse(wrongSet).success, false);

  const transfer = {
    schemaVersion: CLINIC_FEEDBACK_SCHEMA_VERSION,
    rubricVersion: CLINIC_RUBRIC_VERSION,
    taskType: "transfer" as const,
    language: "en" as const,
    metrics: [
      { id: "expression_transfer", level: 3, status: "assessed", evidence: "Two expressions reused." },
      { id: "contextual_fit", level: 4, status: "assessed", evidence: "Fits the library scenario." },
      { id: "content_logic", level: 3, status: "assessed", evidence: "Reason then detail." },
      { id: "language_quality", level: 4, status: "assessed", evidence: "Accurate throughout." },
    ],
    corrections: [],
    improvements: [],
    referenceRewrite: "A short model paragraph that keeps the learner's best lines.",
    transferTip: null,
  };
  assert.equal(clinicFeedbackSchema.safeParse(transfer).success, true);
});
