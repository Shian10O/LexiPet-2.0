/**
 * Writing Clinic feedback contract, rubric and legacy compatibility layer.
 *
 * Product rules encoded here:
 * - No total score and no weighted 50/40/10 model. Each task shows four
 *   independent five-level indicators; levels never offset each other.
 * - A correct rewrite that barely changes the source must show high meaning
 *   preservation and low effective rephrasing, not one vague low score.
 * - Simple but correct English is not a language defect.
 * - Contextual fit is judged against a known genre; with no genre evidence the
 *   indicator is `insufficient_evidence` instead of an invented mismatch.
 * - Corrections only report grounded problems; improvements stay optional and
 *   can never carry error metadata.
 * - Legacy records keep their original shape and are never upgraded into
 *   four-metric data they never contained.
 */
import { z } from "zod";

export const CLINIC_FEEDBACK_SCHEMA_VERSION = "clinic-feedback-v1" as const;
export const CLINIC_RUBRIC_VERSION = "clinic-rubric-v1" as const;
export const CLINIC_TRANSFER_SCHEMA_VERSION = "clinic-transfer-task-v1" as const;
export const CLINIC_TRANSFER_ENVELOPE_VERSION =
  "clinic-transfer-generation-v1" as const;

export const feedbackLanguages = ["en", "zh-CN"] as const;
export type FeedbackLanguage = (typeof feedbackLanguages)[number];

export const clinicTaskTypes = ["sentence", "reconstruction", "transfer"] as const;
export type ClinicTaskType = (typeof clinicTaskTypes)[number];

/* ------------------------------------------------------------------ */
/* Metric ids and per-task sets                                       */
/* ------------------------------------------------------------------ */

export const metricIds = [
  "meaning_preservation",
  "effective_rephrasing",
  "language_accuracy",
  "contextual_appropriateness",
  "content_preservation",
  "coherence_organisation",
  "expression_register",
  "expression_transfer",
  "contextual_fit",
  "content_logic",
  "language_quality",
] as const;
export type MetricId = (typeof metricIds)[number];

export const taskMetricIds: Record<ClinicTaskType, readonly MetricId[]> = {
  sentence: [
    "meaning_preservation",
    "effective_rephrasing",
    "language_accuracy",
    "contextual_appropriateness",
  ],
  reconstruction: [
    "content_preservation",
    "coherence_organisation",
    "language_accuracy",
    "expression_register",
  ],
  transfer: [
    "expression_transfer",
    "contextual_fit",
    "content_logic",
    "language_quality",
  ],
};

/** These indicators depend on genre/audience evidence; the others never do. */
export const contextDependentMetrics: readonly MetricId[] = [
  "contextual_appropriateness",
  "expression_register",
  "contextual_fit",
];

/* ------------------------------------------------------------------ */
/* Five-level rubric and deterministic UI mapping                     */
/* ------------------------------------------------------------------ */

export const rubricLevels = [0, 1, 2, 3, 4] as const;
export type RubricLevel = (typeof rubricLevels)[number];

export const levelLabels = [
  "not_evident",
  "limited",
  "developing",
  "secure",
  "strong",
] as const;

/** Deterministic progress-bar value: 0, 25, 50, 75, 100. No AI percentages. */
export const levelProgressPercent = (level: RubricLevel) => level * 25;

export interface MetricRubricEntry {
  en: string;
  zh: string;
  /** One testable anchor sentence per level, 0 → 4. */
  levels: readonly [string, string, string, string, string];
}

export const metricRubrics: Record<MetricId, MetricRubricEntry> = {
  meaning_preservation: {
    en: "Meaning Preservation",
    zh: "语义保留",
    levels: [
      "The core meaning is contradicted or lost.",
      "Key propositions are missing or distorted.",
      "The main meaning survives, with imprecise detail or relation.",
      "Meaning is preserved; only minor, non-distorting shifts remain.",
      "Meaning is fully preserved, including key relations and nuance.",
    ],
  },
  effective_rephrasing: {
    en: "Effective Rephrasing",
    zh: "有效改写",
    levels: [
      "No rewriting: the original is copied or only trivially altered.",
      "Still mostly a copy; a few words are swapped.",
      "Some sentence-level restructuring, but the original frame is obvious.",
      "Clearly rewritten with your own structure and word choices.",
      "Fully recast in your own voice while keeping the meaning intact.",
    ],
  },
  language_accuracy: {
    en: "Language Accuracy",
    zh: "语言准确性",
    levels: [
      "Errors block understanding.",
      "Frequent errors interrupt reading.",
      "Some noticeable errors, but the message is still clear.",
      "Minor errors only; they do not disturb meaning.",
      "Accurate grammar, spelling and collocation throughout. Simple wording still counts as accurate.",
    ],
  },
  contextual_appropriateness: {
    en: "Contextual Appropriateness",
    zh: "语境适切性",
    levels: [
      "The register clashes with the stated genre or audience.",
      "Several choices do not fit the stated genre.",
      "Mixed fit: parts suit the genre, parts do not.",
      "Mostly fits the genre, with one or two debatable choices.",
      "Consistently fits the genre and audience. Formality or slang is judged only against that context.",
    ],
  },
  content_preservation: {
    en: "Content Preservation",
    zh: "内容保留",
    levels: [
      "The passage's central content is lost or reversed.",
      "Important content is missing or distorted.",
      "The main content survives; some details or links are thin.",
      "Content is preserved with minor, non-distorting gaps.",
      "All key content and its relations are preserved.",
    ],
  },
  coherence_organisation: {
    en: "Coherence & Organisation",
    zh: "篇章连贯与组织",
    levels: [
      "No usable organisation; ideas cannot be followed.",
      "Weak ordering; links between ideas are mostly missing.",
      "Recognisable order with uneven or repetitive linking.",
      "Clear organisation with mostly effective linking.",
      "Ideas progress logically and are linked precisely throughout.",
    ],
  },
  expression_register: {
    en: "Expression & Register",
    zh: "表达质量与文体",
    levels: [
      "Expression is unclear and the register is unsuitable.",
      "Plain or repetitive expression; register often slips.",
      "Serviceable expression with some register inconsistency.",
      "Clear, varied expression consistent with the register.",
      "Precise, economical expression fully suited to the register. Plain wording is not penalised by itself.",
    ],
  },
  expression_transfer: {
    en: "Expression Transfer",
    zh: "已学表达迁移",
    levels: [
      "Selected expressions are absent or used with a different meaning.",
      "One expression appears, but awkwardly or only as a quotation.",
      "Some selected expressions are reused correctly.",
      "Most selected expressions are reused naturally, with acceptable variants.",
      "Selected expressions are integrated naturally and accurately, including valid variants.",
    ],
  },
  contextual_fit: {
    en: "Contextual Fit",
    zh: "语境适配",
    levels: [
      "The writing answers a different situation from the new prompt.",
      "Parts of the response ignore the new prompt's situation.",
      "The response broadly fits, with some mismatched assumptions.",
      "The response fits the new situation with minor mismatches.",
      "The response is fully situated in the new prompt's context.",
    ],
  },
  content_logic: {
    en: "Content & Logic",
    zh: "内容与逻辑",
    levels: [
      "No clear position or reasoning.",
      "A position appears, but support is missing or contradictory.",
      "A workable argument with thin or uneven support.",
      "A clear argument with adequate support and ordering.",
      "A precise argument whose claims, reasons and examples connect throughout.",
    ],
  },
  language_quality: {
    en: "Language Quality",
    zh: "语言质量",
    levels: [
      "Errors block understanding.",
      "Frequent errors interrupt reading.",
      "Some noticeable errors, but the message is clear.",
      "Minor errors only; meaning is undisturbed.",
      "Accurate and readable throughout. Simple wording still counts as accurate.",
    ],
  },
};

export const rubricPolicies = {
  independence:
    "The four indicators are reported separately. Never sum, average, cap or convert them into a total score.",
  verbatim:
    "When a rewrite is correct but nearly identical to the source, report high meaning preservation and low effective rephrasing instead of one low overall judgement.",
  simplicity:
    "Simple wording is not an error. Language accuracy measures correctness, not sophistication; do not downgrade plain but correct English.",
  genre:
    "Judge contextual fit only against the stated genre, audience and purpose. Do not reward formality, advanced vocabulary or slang by default.",
  insufficientContext:
    "When genre or audience is unknown, use insufficient_evidence with a short reason. Never invent a register or style error.",
  optionalImprovements:
    "Improvements are optional. They must not carry error metadata and must not repeat a correction.",
  transfer:
    "The transfer task reuses the learner's selected expressions first; the source's logical structure is only a secondary aid. Never force unsuitable vocabulary to reach a target count.",
} as const;

/* ------------------------------------------------------------------ */
/* Primitive validators                                               */
/* ------------------------------------------------------------------ */

const cjkPattern =
  /[\u2E80-\u303F\u3040-\u30FF\u3400-\u4DBF\u4E00-\u9FFF\uF900-\uFAFF\uFF00-\uFFEF]/;

export const hasCjk = (value: string) => cjkPattern.test(value);

/** English writing content: never replaced by the UI language. */
export const englishContent = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine(
      (value) => !hasCjk(value),
      "English writing content must not contain CJK characters; only explanations may use the UI language.",
    );

/** Explanations may use zh-CN or en, decided by the UI language. */
export const explanationText = (max: number) =>
  z.string().trim().min(1).max(max);

const normalizeForCompare = (value: string) =>
  value.normalize("NFKC").toLowerCase().replace(/\s+/g, " ").trim();

/* ------------------------------------------------------------------ */
/* Feedback document                                                  */
/* ------------------------------------------------------------------ */

export const correctionCategories = [
  "grammar",
  "spelling",
  "collocation",
  "punctuation",
  "meaning",
  "other",
] as const;

export const correctionSchema = z
  .object({
    original: englishContent(1, 300),
    correction: englishContent(1, 300),
    reason: explanationText(160),
    category: z.enum(correctionCategories),
  })
  .strict()
  .refine(
    (item) => normalizeForCompare(item.original) !== normalizeForCompare(item.correction),
    "A correction must actually change the wording.",
  );

export const improvementSchema = z
  .object({
    original: englishContent(1, 300),
    suggestion: englishContent(1, 300),
    reason: explanationText(160),
  })
  .strict()
  .refine(
    (item) => normalizeForCompare(item.original) !== normalizeForCompare(item.suggestion),
    "An improvement must offer different wording.",
  );

export const metricSchema = z
  .object({
    id: z.enum(metricIds),
    level: z.number().int().min(0).max(4).nullable(),
    status: z.enum(["assessed", "insufficient_evidence"]),
    evidence: explanationText(240),
  })
  .strict()
  .refine(
    (metric) =>
      metric.status === "assessed" ? metric.level !== null : metric.level === null,
    "An assessed indicator needs a level; an unassessed indicator must not carry one.",
  );

export const clinicFeedbackSchema = z
  .object({
    schemaVersion: z.literal(CLINIC_FEEDBACK_SCHEMA_VERSION),
    rubricVersion: z.literal(CLINIC_RUBRIC_VERSION),
    taskType: z.enum(clinicTaskTypes),
    language: z.enum(feedbackLanguages),
    metrics: z.array(metricSchema).min(4).max(4),
    corrections: z.array(correctionSchema).max(6).default([]),
    improvements: z.array(improvementSchema).max(4).default([]),
    referenceRewrite: englishContent(1, 4000),
    transferTip: explanationText(240).nullable().default(null),
  })
  .strict()
  .superRefine((document, context) => {
    const expected = new Set(taskMetricIds[document.taskType]);
    const seen = new Set<string>();
    for (const metric of document.metrics) {
      if (!expected.has(metric.id))
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["metrics"],
          message: `Indicator ${metric.id} does not belong to ${document.taskType}.`,
        });
      if (seen.has(metric.id))
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["metrics"],
          message: `Duplicate indicator ${metric.id}.`,
        });
      seen.add(metric.id);
      if (
        metric.status === "insufficient_evidence" &&
        !contextDependentMetrics.includes(metric.id)
      )
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["metrics"],
          message: `${metric.id} is not context-dependent and must be assessed.`,
        });
    }
    if (seen.size !== expected.size)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["metrics"],
        message: "All four indicators for this task are required.",
      });

    const reasons: string[] = [];
    for (const item of [...document.corrections, ...document.improvements])
      reasons.push(normalizeForCompare(item.reason));
    if (new Set(reasons).size !== reasons.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["corrections"],
        message: "The same explanation must not be repeated across items.",
      });

    const corrected = new Set(
      document.corrections.map((item) => normalizeForCompare(item.original)),
    );
    for (const item of document.improvements)
      if (corrected.has(normalizeForCompare(item.original)))
        context.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["improvements"],
          message:
            "An optional improvement must not target text already reported as an error.",
        });

    if (document.language === "en")
      for (const metric of document.metrics)
        if (hasCjk(metric.evidence))
          context.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["metrics"],
            message: "English feedback explanations must be written in English.",
          });
  });

export type ClinicFeedback = z.infer<typeof clinicFeedbackSchema>;

/** Corrections and improvements must quote text that really exists. */
export function ungroundedFeedbackItems(
  document: ClinicFeedback,
  writing: string,
): string[] {
  const haystack = normalizeForCompare(writing);
  return [...document.corrections, ...document.improvements]
    .map((item) => item.original)
    .filter((original) => !haystack.includes(normalizeForCompare(original)));
}

export function validateClinicFeedback(
  value: unknown,
  options: {
    writing?: string;
    expectedTask?: ClinicTaskType;
    expectedLanguage?: FeedbackLanguage;
  } = {},
): ClinicFeedback {
  const document = clinicFeedbackSchema.parse(value);
  if (options.expectedTask && document.taskType !== options.expectedTask)
    throw new Error(
      `Feedback task mismatch: expected ${options.expectedTask}, received ${document.taskType}.`,
    );
  if (options.expectedLanguage && document.language !== options.expectedLanguage)
    throw new Error(
      `Feedback language mismatch: expected ${options.expectedLanguage}, received ${document.language}.`,
    );
  if (options.writing !== undefined) {
    const ungrounded = ungroundedFeedbackItems(document, options.writing);
    if (ungrounded.length)
      throw new Error(
        `Feedback quotes text that is not in the learner's writing: ${ungrounded.join(" | ")}`,
      );
  }
  return document;
}

/** Convenience for UI: ordered metrics and deterministic progress values. */
export function metricView(document: ClinicFeedback) {
  return taskMetricIds[document.taskType].map((id) => {
    const metric = document.metrics.find((item) => item.id === id)!;
    return {
      id,
      label: metricRubrics[id],
      status: metric.status,
      level: metric.level,
      percent:
        metric.status === "assessed" && metric.level !== null
          ? levelProgressPercent(metric.level as RubricLevel)
          : null,
      evidence: metric.evidence,
    };
  });
}

/* ------------------------------------------------------------------ */
/* Legacy compatibility                                              */
/* ------------------------------------------------------------------ */

export type ClinicDocumentKind =
  | "clinic-feedback-v1"
  | "rewrite-feedback-v2"
  | "rewrite-evaluation-v1"
  | "legacy-rephrase"
  | "legacy-reconstruction"
  | "legacy-application"
  | "text-only"
  | "unknown";

export interface LegacyDocumentView {
  kind: Exclude<ClinicDocumentKind, "clinic-feedback-v1">;
  raw: unknown;
  /** Legacy numeric data stays visible exactly where it existed. */
  scores: Record<string, number> | null;
  text: string | null;
}

export type ClinicDocumentView =
  | {
      kind: "clinic-feedback-v1";
      raw: unknown;
      document: ClinicFeedback;
      scores: null;
      text: null;
    }
  | LegacyDocumentView;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === "object" && !Array.isArray(value);
const numeric = (value: unknown) => typeof value === "number" && Number.isFinite(value);

export function classifyClinicDocument(value: unknown): ClinicDocumentKind {
  if (!isRecord(value)) return "unknown";
  if (value.schemaVersion === CLINIC_FEEDBACK_SCHEMA_VERSION)
    return clinicFeedbackSchema.safeParse(value).success
      ? "clinic-feedback-v1"
      : "unknown";
  if (value.schemaVersion === "rewrite-feedback-v2") return "rewrite-feedback-v2";
  if (value.version === "rewrite-v1" && isRecord(value.scores))
    return "rewrite-evaluation-v1";
  if (numeric(value.logicScore) && numeric(value.languageScore) && "feedback" in value)
    return "legacy-application";
  if (value.aiTextOnly === true && typeof value.feedback === "string")
    return "text-only";
  if (numeric(value.score) && typeof value.feedback === "string")
    return "legacy-reconstruction";
  if (typeof value.grammarCorrection !== "undefined" || numeric(value.diversityScore))
    return "legacy-rephrase";
  return "unknown";
}

/**
 * Reads any stored clinic feedback without changing its shape. Legacy records
 * keep their own numbers; they are never upgraded into four metrics.
 */
export function readClinicDocument(value: unknown): ClinicDocumentView {
  const kind = classifyClinicDocument(value);
  if (kind === "clinic-feedback-v1")
    return {
      kind,
      raw: value,
      document: clinicFeedbackSchema.parse(value),
      scores: null,
      text: null,
    };
  if (!isRecord(value)) return { kind: "unknown", raw: value, scores: null, text: null };
  if (kind === "rewrite-feedback-v2") {
    const evaluation = isRecord(value.evaluation) ? value.evaluation : null;
    const scores = evaluation && isRecord(evaluation.scores)
      ? Object.fromEntries(
          Object.entries(evaluation.scores).filter(([, item]) => numeric(item)),
        ) as Record<string, number>
      : null;
    const feedback = isRecord(value.feedback) ? value.feedback : null;
    return {
      kind,
      raw: value,
      scores,
      text: feedback && typeof feedback.summary === "string" ? feedback.summary : null,
    };
  }
  if (kind === "rewrite-evaluation-v1")
    return {
      kind,
      raw: value,
      scores: Object.fromEntries(
        Object.entries(value.scores as Record<string, unknown>).filter(([, item]) =>
          numeric(item),
        ),
      ) as Record<string, number>,
      text: null,
    };
  if (kind === "legacy-application")
    return {
      kind,
      raw: value,
      scores: {
        logicScore: value.logicScore as number,
        languageScore: value.languageScore as number,
      },
      text: value.feedback as string,
    };
  if (kind === "legacy-reconstruction")
    return {
      kind,
      raw: value,
      scores: { score: value.score as number },
      text: value.feedback as string,
    };
  if (kind === "legacy-rephrase")
    return {
      kind,
      raw: value,
      scores: numeric(value.diversityScore)
        ? { diversityScore: value.diversityScore as number }
        : null,
      text:
        typeof value.grammarCorrection === "string"
          ? value.grammarCorrection
          : null,
    };
  if (kind === "text-only")
    return { kind, raw: value, scores: null, text: value.feedback as string };
  return { kind: "unknown", raw: value, scores: null, text: null };
}

/** Four-metric data only exists in the new version; legacy returns null. */
export function clinicMetricsOf(value: unknown) {
  const view = readClinicDocument(value);
  return view.kind === "clinic-feedback-v1" ? metricView(view.document) : null;
}

/**
 * Switching the UI language changes only how future explanations are requested.
 * It never invalidates stored feedback.
 */
export function shouldRegenerateForUiLanguage(
  _currentLanguage: FeedbackLanguage,
  _nextLanguage: FeedbackLanguage,
): false {
  return false;
}

export function feedbackLanguageLabel(language: FeedbackLanguage) {
  return language === "zh-CN" ? "中文解释" : "English explanations";
}

/* ------------------------------------------------------------------ */
/* Visibility and saving                                              */
/* ------------------------------------------------------------------ */

export type ClinicVisibility =
  | { show: true; document: ClinicFeedback }
  | { show: false; reason: "not_requested" | "no_current_feedback" | "task_mismatch" };

/**
 * The evaluation panel appears only when the learner explicitly requested AI
 * feedback for this task and a current-version document exists. Saving a draft
 * never depends on this function.
 */
export function clinicEvaluationVisibility(options: {
  requested: boolean;
  document: unknown;
  taskType?: ClinicTaskType;
}): ClinicVisibility {
  if (!options.requested) return { show: false, reason: "not_requested" };
  const view = readClinicDocument(options.document);
  if (view.kind !== "clinic-feedback-v1")
    return { show: false, reason: "no_current_feedback" };
  if (options.taskType && view.document.taskType !== options.taskType)
    return { show: false, reason: "task_mismatch" };
  return { show: true, document: view.document };
}

/** Saving is always allowed: no AI approval is a precondition. */
export const canSaveClinicWorkWithoutAi = () => true;

/* ------------------------------------------------------------------ */
/* Transfer practice contract                                         */
/* ------------------------------------------------------------------ */

export const transferCheckIds = [
  "natural_fit",
  "new_context",
  "suitable_targets",
  "clear_task",
  "structure_not_topic",
] as const;
export type TransferCheckId = (typeof transferCheckIds)[number];

export const targetExpressionSchema = z
  .object({
    expression: englishContent(1, 80),
    sourceQuote: englishContent(1, 160),
    // Two shapes are legal on the wire:
    //   "decreased"                  (recorded fixtures, prompt-trained shape)
    //   { value: "decreased", note }  (the AI Lab schema, so Lab-approved
    //                                  revisions must not fail here)
    // Both normalise to plain strings: the learner only ever sees the value, and
    // the note exists to explain the inflection to a human reviewer.
    variants: z
      .array(
        z.union([
          englishContent(1, 80),
          z
            .object({
              value: englishContent(1, 80),
              note: z.string().trim().max(200).optional(),
            })
            .strict()
            .transform((entry) => entry.value),
        ]),
      )
      .max(4)
      .default([]),
    required: z.boolean().default(true),
    /** Why this expression fits the NEW situation; at least 20 characters. */
    fitnessBasis: explanationText(200),
  })
  .strict();

export const transferRequirementSchema = z
  .object({
    id: z.string().trim().min(1).max(40),
    text: explanationText(200),
  })
  .strict();

export const transferStructureStepSchema = z
  .object({
    role: explanationText(80),
  })
  .strict();

export const referenceExpressionSchema = z
  .object({
    expression: englishContent(1, 80),
    note: explanationText(160).optional(),
  })
  .strict();

export const transferTaskSchema = z
  .object({
    schemaVersion: z.literal(CLINIC_TRANSFER_SCHEMA_VERSION),
    prompt: englishContent(20, 600),
    taskRequirements: z.array(transferRequirementSchema).min(1).max(4),
    /** Primary basis: the learner's own selected expressions (1–4, never padded). */
    targetExpressions: z.array(targetExpressionSchema).min(1).max(4),
    /** Secondary aid only: the abstract rhetorical move, not the topic. */
    logicalStructure: z.array(transferStructureStepSchema).max(6).default([]),
    /** Collapsed by default and never mandatory. */
    referenceExpressions: z.array(referenceExpressionSchema).max(6).default([]),
  })
  .strict();

export type TransferTask = z.infer<typeof transferTaskSchema>;

export interface TransferCheckResult {
  id: TransferCheckId;
  passed: boolean;
  note: string;
}

export interface TransferCandidateEvaluation {
  passed: boolean;
  checks: TransferCheckResult[];
  warnings: string[];
}

const contentWords = (value: string) =>
  normalizeForCompare(value)
    .replace(/[^\p{L}\p{N}\s']/gu, " ")
    .split(/\s+/)
    .filter(Boolean);

/** Any run of 8+ shared words means the prompt recycles the source text. */
function sharesLongSpan(prompt: string, source: string, size = 8) {
  const sourceWords = contentWords(source);
  const promptWords = contentWords(prompt);
  if (promptWords.length < size || sourceWords.length < size) return false;
  const spans = new Set<string>();
  for (let i = 0; i + size <= sourceWords.length; i++)
    spans.add(sourceWords.slice(i, i + size).join(" "));
  for (let i = 0; i + size <= promptWords.length; i++)
    if (spans.has(promptWords.slice(i, i + size).join(" "))) return true;
  return false;
}

/** Capitalised tokens that occur away from sentence starts behave as topic names. */
function sourceTopicNames(source: string): string[] {
  const names = new Set<string>();
  for (const sentence of source.split(/(?<=[.!?])\s+/)) {
    const words = sentence.split(/\s+/);
    words.forEach((word, index) => {
      const cleaned = word.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "");
      if (!cleaned || index === 0) return;
      if (/^[A-Z][\p{L}'-]*$/u.test(cleaned) && cleaned.length > 2)
        names.add(cleaned.toLowerCase());
    });
  }
  return [...names];
}

export function evaluateTransferCandidate(
  task: TransferTask,
  sourcePassage: string,
  selectedExpressions: readonly string[] = [],
): TransferCandidateEvaluation {
  const checks: TransferCheckResult[] = [];
  const warnings: string[] = [];
  const source = normalizeForCompare(sourcePassage);

  const grounded = task.targetExpressions.filter((target) =>
    source.includes(normalizeForCompare(target.sourceQuote)),
  );
  const fromSelection = task.targetExpressions.filter((target) =>
    selectedExpressions.some(
      (selected) =>
        normalizeForCompare(selected) === normalizeForCompare(target.sourceQuote) ||
        normalizeForCompare(selected) === normalizeForCompare(target.expression),
    ),
  );
  const naturalFit =
    grounded.length === task.targetExpressions.length &&
    (selectedExpressions.length === 0 ||
      fromSelection.length >= Math.ceil(task.targetExpressions.length / 2));
  checks.push({
    id: "natural_fit",
    passed: naturalFit,
    note: naturalFit
      ? "Target expressions come from the learner's selection and the source."
      : "Target expressions must be source-grounded and mostly taken from the learner's selection.",
  });
  if (selectedExpressions.length === 0)
    warnings.push("No selected expressions were supplied; the task cannot prove learner reuse.");

  const newContext =
    !sharesLongSpan(task.prompt, sourcePassage) &&
    normalizeForCompare(task.prompt) !== normalizeForCompare(sourcePassage);
  checks.push({
    id: "new_context",
    passed: newContext,
    note: newContext
      ? "The prompt creates a new situation instead of copying the source."
      : "The prompt copies an 8-word run from the source; create a genuinely new situation.",
  });

  const justified = task.targetExpressions.every(
    (target) => target.fitnessBasis.trim().length >= 20,
  );
  const reasonableCount =
    task.targetExpressions.length >= 1 && task.targetExpressions.length <= 4;
  checks.push({
    id: "suitable_targets",
    passed: justified && reasonableCount,
    note:
      justified && reasonableCount
        ? "Every target expression is justified for the new situation."
        : "Each target needs a concrete fit explanation; never pad the list to reach a count.",
  });

  const taskVerb =
    /(write|describe|explain|argue|compare|discuss|draft|compose|recommend|outline|justify|evaluate)/i.test(
      task.prompt,
    );
  const requirementsClear =
    task.taskRequirements.length >= 1 &&
    task.taskRequirements.length <= 4 &&
    task.taskRequirements.every((item) => item.text.trim().length >= 8);
  checks.push({
    id: "clear_task",
    passed: taskVerb && requirementsClear,
    note:
      taskVerb && requirementsClear
        ? "The prompt states an action and 1–4 checkable requirements."
        : "The prompt needs a clear writing action and 1–4 checkable requirements.",
  });

  const topicNames = sourceTopicNames(sourcePassage);
  const leaked = task.logicalStructure
    .map((step) => step.role)
    .filter((role) =>
      topicNames.some((name) =>
        normalizeForCompare(role).split(/\s+/).includes(name),
      ),
    );
  const structureOk = leaked.length === 0;
  checks.push({
    id: "structure_not_topic",
    passed: structureOk,
    note: structureOk
      ? "The structure is abstract; source-specific topic names stay out of it."
      : `The structure repeats source-specific topic names: ${leaked.join(", ")}.`,
  });

  if (task.targetExpressions.length === 1)
    warnings.push("Only one target expression: acceptable when one expression truly fits.");
  if (task.targetExpressions.length === 4)
    warnings.push("Four target expressions is the ceiling; verify none was added to fill a quota.");

  return { passed: checks.every((check) => check.passed), checks, warnings };
}

export const transferGenerationSchema = z
  .object({
    schemaVersion: z.literal(CLINIC_TRANSFER_ENVELOPE_VERSION),
    sourcePassage: z.string().trim().min(1).max(6000),
    /** What the learner actively picked in the source. */
    selectedExpressions: z.array(englishContent(1, 120)).max(12).default([]),
    candidate: transferTaskSchema.nullable(),
    decision: z.enum(["accept", "reject"]),
    rejectionReasons: z.array(explanationText(240)).max(5).default([]),
    /** Safe alternative kept for a later retry; never auto-published. */
    fallback: transferTaskSchema.nullable().default(null),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.decision === "accept" && !value.candidate)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["candidate"],
        message: "An accepted decision needs a candidate task.",
      });
    if (value.decision === "accept" && value.rejectionReasons.length)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReasons"],
        message: "An accepted decision must not carry rejection reasons.",
      });
    if (value.decision === "reject" && value.rejectionReasons.length === 0)
      context.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rejectionReasons"],
        message: "A rejected candidate needs at least one reason.",
      });
  });

export type TransferGeneration = z.infer<typeof transferGenerationSchema>;

/** Runs the deterministic checks and returns a vetted envelope. */
export function finalizeTransferGeneration(input: {
  sourcePassage: string;
  selectedExpressions: string[];
  candidate: unknown;
  fallback?: unknown;
}): TransferGeneration & { checks: TransferCheckResult[]; warnings: string[] } {
  const warnings: string[] = [];
  // The envelope caps a learner's selection at 12 entries of at most 120 chars.
  // A long passage can collect more keyword anchors, so normalise the list here
  // instead of failing the whole generation with a schema error. Deduplication
  // keeps the learner's original order.
  const selectedExpressions = [
    ...new Set(
      input.selectedExpressions
        .map((item) => String(item).trim())
        .filter((item) => item.length > 0 && item.length <= 120),
    ),
  ].slice(0, 12);
  let parsed: TransferTask | null = null;
  try {
    parsed = input.candidate ? transferTaskSchema.parse(input.candidate) : null;
  } catch (error) {
    warnings.push(
      "Candidate failed schema validation: " +
        (error instanceof Error ? error.message : "unknown error"),
    );
    // Local diagnostics only: field paths and messages, never learner/model text.
    const issues =
      error && typeof error === "object" && Array.isArray((error as any).issues)
        ? (error as any).issues.slice(0, 6).map((i: any) => `${i.path.join(".")}: ${i.message}`)
        : [];
    console.warn("Invalid AI transfer candidate; safe fallback retained.");
  }
  let fallback: TransferTask | null = null;
  if (input.fallback) {
    try {
      fallback = transferTaskSchema.parse(input.fallback);
    } catch {
      warnings.push("Fallback task was invalid and was discarded.");
    }
  }
  if (!parsed)
    return {
      ...transferGenerationSchema.parse({
        schemaVersion: CLINIC_TRANSFER_ENVELOPE_VERSION,
        sourcePassage: input.sourcePassage,
        selectedExpressions,
        candidate: null,
        decision: "reject",
        rejectionReasons: ["No valid candidate was produced."],
        fallback,
      }),
      checks: [],
      warnings,
    };
  const evaluation = evaluateTransferCandidate(
    parsed,
    input.sourcePassage,
    input.selectedExpressions,
  );
  const envelope = transferGenerationSchema.parse({
    schemaVersion: CLINIC_TRANSFER_ENVELOPE_VERSION,
    sourcePassage: input.sourcePassage,
    selectedExpressions,
    candidate: parsed,
    decision: evaluation.passed ? "accept" : "reject",
    rejectionReasons: evaluation.passed
      ? []
      : evaluation.checks.filter((check) => !check.passed).map((check) => check.note),
    fallback,
  });
  return { ...envelope, checks: evaluation.checks, warnings: [...warnings, ...evaluation.warnings] };
}

/** UI rule: reference expressions start collapsed and are never required. */
export const transferReferenceDefaultCollapsed = true;
