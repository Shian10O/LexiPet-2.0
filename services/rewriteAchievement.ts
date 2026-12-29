import type { ScoredRewrite } from "./scoredWritingFeedback.ts";
import { z } from "zod";
import {
  categoryForIssue,
  issueCodes,
  issuePriority,
  issueText,
  type RewriteEvaluation,
} from "./rewriteEvaluation.ts";
export const achievementStatuses = [
  "fully_achieved",
  "mostly_achieved",
  "partially_achieved",
  "not_yet_achieved",
] as const;
const dimension = z
  .object({
    status: z.enum(achievementStatuses),
    reason: z.string().trim().min(1).max(600),
    nextStep: z.string().max(400).optional(),
  })
  .strict();
const note = z
  .object({
    category: z.enum(["meaning", "rewrite", "language"]),
    severity: z.enum(["high", "medium", "low"]),
    code: z.enum(issueCodes),
    user_span: z.string().max(300).default(""),
    reference: z.string().max(400).default(""),
  })
  .strict();
export const achievementResponseSchema = z
  .object({
    dimensions: z
      .object({ meaning: dimension, rewrite: dimension, language: dimension })
      .strict(),
    notes: z.array(note).max(8),
  })
  .strict();
export const rewriteAchievementSchema = achievementResponseSchema
  .extend({
    version: z.literal("rewrite-achievement-v1"),
    grammarCorrection: z.null(),
    meaningPreserved: z.boolean(),
  })
  .strict();
export type AchievementResponse = z.infer<typeof achievementResponseSchema>;
export type RewriteAchievement = AchievementResponse & {
  version: "rewrite-achievement-v1";
  grammarCorrection: null;
  meaningPreserved: boolean;
};
export type HistoricalRewriteAssessment = RewriteAchievement | RewriteEvaluation;
export type RewriteAssessment = HistoricalRewriteAssessment | ScoredRewrite;
const minor = new Set([
  "typo",
  "capitalization",
  "punctuation",
  "proper_noun_spelling",
  "formatting",
]);
export function assessRewrite(
  value: unknown,
  original: string,
  writing: string,
): RewriteAchievement {
  const parsed = achievementResponseSchema.parse(value);
  const notes = parsed.notes.map((n) => ({
    ...n,
    category: categoryForIssue(n.code),
    severity: minor.has(n.code) ? ("low" as const) : n.severity,
    user_span: n.user_span && writing.includes(n.user_span) ? n.user_span : "",
  }));
  const dimensions = structuredClone(parsed.dimensions);
  const exact =
    original.normalize("NFKC").trim().replace(/\s+/g, " ") ===
    writing.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (exact) {
    dimensions.meaning = {
      status: "fully_achieved",
      reason: "The original meaning is preserved.",
    };
    dimensions.rewrite = {
      status: "not_yet_achieved",
      reason: "This repeats the original sentence.",
      nextStep: "Try expressing the same idea in your own words.",
    };
  }
  if (notes.some((n) => n.code === "core_contradiction"))
    dimensions.meaning.status = "not_yet_achieved";
  const languageNotes = notes.filter((n) => n.category === "language");
  if (
    languageNotes.length &&
    languageNotes.every((n) => minor.has(n.code)) &&
    ["partially_achieved", "not_yet_achieved"].includes(
      dimensions.language.status,
    )
  )
    dimensions.language.status = "mostly_achieved";
  return {
    version: "rewrite-achievement-v1",
    dimensions,
    notes,
    grammarCorrection: null,
    meaningPreserved: ["fully_achieved", "mostly_achieved"].includes(
      dimensions.meaning.status,
    ),
  };
}
/** Read historical records without rewriting them or using historical point totals. */
export function achievementView(value: HistoricalRewriteAssessment): RewriteAchievement {
  if ("dimensions" in value) return value as RewriteAchievement;
  const legacy = value as RewriteEvaluation;
  const meaning = legacy.core_contradiction
    ? "not_yet_achieved"
    : legacy.major_proposition_missing
      ? "partially_achieved"
      : legacy.semantic_units.every((u) => u.status === "recovered")
        ? "fully_achieved"
        : legacy.semantic_units.some((u) =>
              ["missing", "contradicted"].includes(u.status),
            )
          ? "partially_achieved"
          : "mostly_achieved";
  const rewrite =
    legacy.structural_rewrite === "copied"
      ? "not_yet_achieved"
      : legacy.structural_rewrite === "minimal"
        ? "partially_achieved"
        : "mostly_achieved";
  const language =
    legacy.language === "clear"
      ? "fully_achieved"
      : legacy.language === "minor_issues"
        ? "mostly_achieved"
        : legacy.language === "hard_to_understand"
          ? "not_yet_achieved"
          : "partially_achieved";
  return {
    version: "rewrite-achievement-v1",
    dimensions: {
      meaning: {
        status: meaning,
        reason: legacy.core_contradiction
          ? "A core meaning is reversed."
          : legacy.major_proposition_missing
            ? "A main point is missing."
            : "Compare the recovered meaning with the source.",
      },
      rewrite: {
        status: rewrite,
        reason:
          legacy.structural_rewrite === "copied"
            ? "Try expressing the idea in your own words."
            : "Some wording or structure has been reorganised.",
      },
      language: {
        status: language,
        reason: "Focus on clarity; small slips can be revised.",
      },
    },
    notes: legacy.issues.map(({ score_affecting, ...n }) => n),
    grammarCorrection: null,
    meaningPreserved: legacy.meaningPreserved,
  };
}
export const achievementLabel = (s: (typeof achievementStatuses)[number]) =>
  ({
    fully_achieved: "Fully achieved",
    mostly_achieved: "Mostly achieved",
    partially_achieved: "Partially achieved",
    not_yet_achieved: "Not yet achieved",
  })[s];
export function notePriority(n: AchievementResponse["notes"][number]) {
  return minor.has(n.code) ? 5 : issuePriority({ ...n, score_affecting: true });
}
export function noteText(n: AchievementResponse["notes"][number]) {
  return issueText({ ...n, score_affecting: false });
}
