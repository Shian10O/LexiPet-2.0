import { validateScoredWriting, validateScoredRewrite } from "../../services/scoredWritingFeedback.ts";
import { z } from "zod";
import {assessRewrite} from "../../services/rewriteAchievement.ts";
import {
  judgementSchema,
  evaluationSchema,
  repairJudgement,
  rubricSchema,
  scoreRewrite,
  entityAliases,
  EVALUATOR_VERSION,
} from "../../services/rewriteEvaluation.ts";
import {
  adaptClinicFeedbackOutput,
  adaptTransferGenerationOutput,
} from "../clinicFeedbackAdapter.mjs";
const brief = z.string().max(1600),
  index = z.number().int().nonnegative().nullable();
const location = z
  .object({ quote: z.string().max(500), start: index, end: index })
  .strict();
export const rewriteFeedbackSchema = z
  .object({
    judgement: judgementSchema,
    feedback: z
      .object({
        summary: brief,
        strength: brief,
        actualErrors: z
          .array(
            location
              .extend({
                issueIndex: z.number().int().min(0).max(4),
                explanation: brief,
                suggestion: brief.optional(),
              })
              .strict(),
          )
          .max(3),
        optionalImprovements: z
          .array(
            location
              .extend({ explanation: brief, alternative: brief })
              .strict(),
          )
          .max(2),
      })
      .strict(),
  })
  .strict();
export const sourceAnalysisSchema = z
  .object({
    paragraphType: brief,
    sentences: z
      .array(
        z
          .object({
            original: z.string().min(1).max(16000),
            role: brief,
            explanation: brief,
            keywords: z.array(z.string().min(1).max(300)).max(4),
          })
          .strict(),
      )
      .min(1)
      .max(150),
    logicSummary: brief,
    weaknesses: z.array(brief).max(2),
  })
  .strict();
export function locateSpan(rewrite, span) {
  if (
    span.start !== null &&
    span.end !== null &&
    span.start <= span.end &&
    span.end <= rewrite.length &&
    span.quote &&
    rewrite.slice(span.start, span.end) === span.quote
  )
    return { ...span, located: true };
  if (!span.quote) return { ...span, start: null, end: null, located: false };
  const first = rewrite.indexOf(span.quote);
  if (first >= 0 && rewrite.indexOf(span.quote, first + 1) < 0)
    return {
      ...span,
      start: first,
      end: first + span.quote.length,
      located: true,
    };
  return { ...span, start: null, end: null, located: false };
}
export function adaptRewriteOutput(value, input, authoritativeEvaluation) {
  const parsed = rewriteFeedbackSchema.parse(value),
    given = input.rubric
      ? rubricSchema.parse(
          typeof input.rubric === "string"
            ? JSON.parse(input.rubric)
            : input.rubric,
        )
      : null;
  const judgement = judgementSchema.parse(repairJudgement(parsed.judgement)),
    rubric = given || judgement.rubric;
  if (!rubric) throw Error("First evaluation requires a semantic rubric");
  if (
    given &&
    judgement.rubric &&
    JSON.stringify(given) !== JSON.stringify(judgement.rubric)
  )
    throw Error("Authoritative rubric changed");
  const normal = (s) => s.normalize("NFKC").toLowerCase().replace(/\s+/g, " ");
  if (
    [...rubric.entities, ...rubric.technical_terms].some(
      (t) => !normal(input.original).includes(normal(t)),
    )
  )
    throw Error("Protected terms must occur in source");
  const anchorText = String(input.anchors || "").trim();
  const anchors = Array.isArray(input.anchors)
    ? input.anchors
    : anchorText.startsWith("[")
      ? JSON.parse(anchorText)
      : anchorText.split(",").map((x) => x.trim()).filter(Boolean);
  if (!Array.isArray(anchors) || anchors.some((a) => typeof a !== "string" || !a.trim() || !input.original.includes(a)))
    throw Error("Anchors must come from original");
  const evaluation = authoritativeEvaluation
    ? evaluationSchema.parse(authoritativeEvaluation)
    : scoreRewrite(
        input.original,
        input.writing,
        anchors,
        rubric,
        judgement,
        entityAliases(input.original, input.writing, rubric.entities),
      );
  if (!authoritativeEvaluation) {
    evaluation.rubric_reused = !!given;
    evaluation.rubric_cached = false;
  }
  for (const e of parsed.feedback.actualErrors)
    if (!judgement.issues[e.issueIndex]) throw Error("Unknown issue reference");
  return {
    schemaVersion: "rewrite-feedback-v2",
    scorerVersion: EVALUATOR_VERSION,
    original: input.original,
    rewrite: input.writing,
    evaluation,
    rubric,
    feedback: {
      ...parsed.feedback,
      actualErrors: parsed.feedback.actualErrors.map((e) =>
        locateSpan(input.writing, e),
      ),
      optionalImprovements: parsed.feedback.optionalImprovements.map((e) => ({
        ...locateSpan(input.writing, e),
        scoreAffecting: false,
      })),
    },
  };
}
export function adaptSourceAnalysis(value, passage) {
  const parsed = sourceAnalysisSchema.parse(value);
  let cursor = 0;
  const warnings = [];
  const sentences = parsed.sentences.map((s) => {
    const start = passage.indexOf(s.original, cursor);
    if (start < 0 || passage.slice(cursor, start).trim())
      throw Error("Source sentence changed, omitted or reordered");
    cursor = start + s.original.length;
    const keywords = s.keywords.filter((k) => {
      const valid = s.original.includes(k);
      if (!valid) warnings.push("Discarded non-source keyword");
      return valid;
    });
    return { ...s, start, end: cursor, keywords: [...new Set(keywords)] };
  });
  if (passage.slice(cursor).trim())
    throw Error("Source analysis omitted passage tail");
  return {
    ...parsed,
    schemaVersion: "source-analysis-v2",
    sentences,
    warnings,
    anchorPolicy: "source-exact-only",
  };
}
/**
 * Model replies sometimes arrive inside a single Markdown JSON fence even when
 * the prompt asks for bare JSON. The contract itself is unchanged: only one
 * enclosing ```json ... ``` / ``` ... ``` wrapper is removed, then JSON.parse
 * must still succeed and every field is validated downstream.
 */
export function parseClinicJson(output) {
  const text = String(output ?? "").trim();
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(text);
  return JSON.parse(fenced ? fenced[1].trim() : text);
}
export function validateOutput(prompt, input, output) {
  if (prompt.outputContract === "rewrite-score-v2")
    return { schemaVersion: "rewrite-score-v2", evaluation: validateScoredRewrite(parseClinicJson(output), input) };
  if (prompt.outputContract === "clinic-feedback-v2")
    return validateScoredWriting(parseClinicJson(output), input, input.taskType);
  if (prompt.outputContract === "rewrite-achievement-v1") {
    const value = JSON.parse(output.replace(/^\s*```(?:json)?\s*\n([\s\S]*?)\n```\s*$/, '$1'));
    return {schemaVersion:'rewrite-achievement-v1',evaluation:assessRewrite(value,input.original,input.writing)};
  }
  if (prompt.outputContract === "clinic-feedback-v1") {
    const taskType = input.taskType;
    if (!["sentence", "reconstruction", "transfer"].includes(taskType))
      throw Error("clinic-feedback-v1 needs a taskType");
    return adaptClinicFeedbackOutput(parseClinicJson(output), {
      writing: input.writing,
      taskType,
      language: input.language,
    });
  }
  if (prompt.outputContract === "clinic-transfer-generation-v1")
    return adaptTransferGenerationOutput(parseClinicJson(output), {
      passage: input.passage,
      selectedExpressions: Array.isArray(input.selectedExpressions)
        ? input.selectedExpressions
        : [],
    });
  if (prompt.outputContract === "rewrite-feedback-v2") {
    const rubric = String(input.rubric || "").trim();
    return adaptRewriteOutput(JSON.parse(output), {
      ...input,
      rubric: !rubric || rubric === "null" ? null : rubric,
    });
  }
  if (prompt.outputContract === "source-analysis-v2")
    return adaptSourceAnalysis(JSON.parse(output), input.passage);
  if (prompt.outputContract === "insight-four-v1") {
    const headings = [
      ...output.matchAll(/^(?:#{1,6}\s*)?([1-9])[).、]\s*/gm),
    ].map((m) => m[1]);
    if (headings.join(",") !== "1,2,3,4")
      throw Error("Expected exactly four top-level numbered sections");
  }
  if (prompt.outputContract === "roots-two-part-v1") {
    const headings = [
      ...output.matchAll(/^(?:#{1,6}\s*)?([1-9])[).、]\s*/gm),
    ].map((m) => m[1]);
    if (headings.join(",") !== "1,2")
      throw Error("Expected exactly two top-level sections");
  }
  return null;
}
export const ioContracts = {
  "rewrite-score-v2": { input: "source and rewrite", output: "four writing indicators with independent scores" },
  "clinic-feedback-v2": { input: "typed Clinic writing task", output: "four task-specific indicators with independent scores" },
  "rewrite-achievement-v1": {input:{original:'source sentence',writing:'learner rewrite',anchors:'optional exact source strings'},output:{type:'JSON',dimensions:['meaning','rewrite','language'],numericScores:false}},
  "roots-two-part-v1": {
    input: {
      targetWord: "string",
      originalContext: "string optional",
      dictionary: "sourced material optional",
      language: "zh-CN|en",
    },
    output: { type: "text", sections: 2 },
  },
  "background-brief-v1": {
    input: {
      targetWord: "string",
      originalContext: "string",
      dictionary: "optional evidence",
      language: "zh-CN|en",
    },
    output: {
      type: "text",
      policy: "necessary context; six object types; no live claims",
    },
  },
  "insight-four-v1": {
    input: {
      targetWord: "string",
      originalContext: "string",
      dictionary: "optional evidence",
      language: "zh-CN|en",
    },
    output: { type: "text", sections: 4 },
  },
  "context-brief-v1": {
    input: {
      targetWord: "string",
      originalContext: "string",
      dictionary: "optional evidence",
      language: "zh-CN|en",
    },
    output: { type: "text", target: "2-3 sentences" },
  },
  "usage-brief-v1": {
    input: {
      targetWord: "string",
      originalContext: "string optional",
      dictionary: "optional evidence",
      language: "zh-CN|en",
    },
    output: {
      type: "text",
      target: "2-3 high-value points (V2 permits 2-4; no content overwrite)",
    },
  },
  "context-question-v1": {
    input: {
      targetWord: "string",
      originalContext: "string",
      question: "string",
      language: "zh-CN|en",
      dictionary: "optional evidence",
    },
    output: { type: "text", retrieval: false },
  },
  "rewrite-feedback-v2": {
    input: {
      original: "string",
      writing: "original user string",
      anchors: "source-exact strings",
      rubric: "authoritative rubric or null",
      language: "zh-CN|en",
    },
    output: {
      type: "JSON",
      model: "judgement + feedback; no scores",
      host: "adaptRewriteOutput -> evaluation + feedback; UTF-16 spans",
    },
  },
  "source-analysis-v2": {
    input: { passage: "string", language: "zh-CN|en" },
    output: {
      type: "JSON",
      model: "paragraphType/sentences/logicSummary/weaknesses",
      host: "adaptSourceAnalysis; exact source spans/anchors",
    },
  },
  "legacy-text-v1": {
    input: { note: "See embedded prompt variables" },
    output: {
      type: "text",
      status: "legacy-adapter; integration review required",
    },
  },
  // Phase 1 contracts. Prepared for a later prompt/publication phase; no
  // published configuration selects them yet.
  "clinic-feedback-v1": {
    input: {
      original: "string",
      writing: "original user string",
      anchors: "source-exact strings",
      taskType: "sentence|reconstruction|transfer",
      language: "zh-CN|en (explanations only)",
    },
    output: {
      type: "JSON",
      model:
        "four independent indicators + corrections + improvements + referenceRewrite + optional transferTip; no total score",
      host: "adaptClinicFeedbackOutput; quotes must exist in writing",
    },
  },
  "clinic-transfer-generation-v1": {
    input: {
      passage: "string",
      selectedExpressions: "learner-selected source expressions (primary basis)",
      language: "zh-CN|en (explanations only)",
    },
    output: {
      type: "JSON",
      model: "new English prompt + 1-4 target expressions + requirements",
      host:
        "adaptTransferGenerationOutput; deterministic quality checks + fallback",
    },
  },
};
