import { z } from "zod";
import {
  clinicFeedbackSchema, clinicTaskTypes, correctionSchema, feedbackLanguages,
  improvementSchema, metricIds, validateClinicFeedback,
} from "./clinicContract.ts";

export const scoredFeedbackContract = "clinic-feedback-v2";
export const writingScore = z.number().int().min(0).max(100).multipleOf(5);
export function scoreLevel(score: number) {
  return score <= 20 ? 0 : score <= 40 ? 1 : score <= 60 ? 2 : score <= 80 ? 3 : 4;
}
export const writingLevelLabels = [
  "Not yet achieved", "Beginning", "Partially achieved", "Mostly achieved", "Fully achieved",
] as const;
const scoredMetric = z.object({
  id: z.enum(metricIds),
  score: writingScore.nullable(),
  status: z.enum(["assessed", "insufficient_evidence"]),
  evidence: z.string().trim().min(1).max(240),
}).strict();
const scoredFields = z.object({
  schemaVersion: z.literal(scoredFeedbackContract),
  rubricVersion: z.literal("clinic-rubric-v2"),
  taskType: z.enum(clinicTaskTypes),
  language: z.enum(feedbackLanguages),
  metrics: z.array(scoredMetric).length(4),
  corrections: z.array(correctionSchema).max(6),
  improvements: z.array(improvementSchema).max(4),
  referenceRewrite: z.string().trim().min(1).max(4000),
  transferTip: z.string().trim().min(1).max(240).nullable(),
}).strict();

type ScoredFields = z.infer<typeof scoredFields>;
function forLegacyValidation(document: ScoredFields) {
  return {
    ...document, schemaVersion: "clinic-feedback-v1", rubricVersion: "clinic-rubric-v1",
    metrics: document.metrics.map(({ score, ...metric }) => ({
      ...metric, level: score === null ? null : scoreLevel(score),
    })),
  };
}
export const scoredWritingFeedbackSchema = scoredFields.superRefine((document, context) => {
  const result = clinicFeedbackSchema.safeParse(forLegacyValidation(document));
  if (!result.success)
    for (const issue of result.error.issues) context.addIssue({code:"custom",path:issue.path,message:issue.message});
});
export const writingFeedbackSchema = z.union([scoredWritingFeedbackSchema, clinicFeedbackSchema]);
export type WritingFeedbackDocument = z.infer<typeof writingFeedbackSchema>;
export const scoredRewriteSchema = z.object({
  version: z.literal("rewrite-score-v2"),
  document: scoredWritingFeedbackSchema,
  grammarCorrection: z.null(),
  meaningPreserved: z.boolean(),
}).strict();
export type ScoredRewrite = {
  version: "rewrite-score-v2";
  document: ScoredFields;
  grammarCorrection: null;
  meaningPreserved: boolean;
};

export function validateScoredWriting(value: unknown, input: any, expectedTask: ScoredFields["taskType"]) {
  const document = scoredWritingFeedbackSchema.parse(value);
  validateClinicFeedback(forLegacyValidation(document), {
    writing: input.writing, expectedTask, expectedLanguage: input.language,
  });
  if (expectedTask === "sentence" && typeof input.original === "string" &&
      input.original.trim().replace(/\s+/g, " ") === input.writing?.trim().replace(/\s+/g, " ")) {
    const rewrite = document.metrics.find(metric => metric.id === "effective_rephrasing")!;
    if (rewrite.score === null || rewrite.score > 20)
      throw Error("An exact copy cannot receive rephrasing credit.");
  }
  return document;
}

export function validateScoredRewrite(value: unknown, input: any): ScoredRewrite {
  const document = validateScoredWriting(value, input, "sentence");
  return {
    version: "rewrite-score-v2", document, grammarCorrection: null,
    meaningPreserved: (document.metrics.find(metric => metric.id === "meaning_preservation")?.score ?? 0) >= 65,
  };
}
