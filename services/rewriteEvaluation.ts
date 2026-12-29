/** Historical record compatibility only. Current evaluation uses rewriteAchievement.ts. */
import { z } from "zod";

export const EVALUATOR_VERSION = "rewrite-v1";
export const rubricSchema = z
  .object({
    semantic_units: z
      .array(
        z
          .object({
            id: z.string().min(1).max(20),
            meaning: z.string().min(1).max(240),
            weight: z.number().int().min(1).max(50),
            importance: z.enum(["high", "medium", "low"]),
          })
          .strict(),
      )
      .min(1)
      .max(7),
    entities: z.array(z.string().min(1).max(100)).max(12).default([]),
    technical_terms: z.array(z.string().min(1).max(100)).max(12).default([]),
  })
  .strict()
  .refine(
    (r) =>
      r.semantic_units.reduce((n, u) => n + u.weight, 0) === 50 &&
      new Set(r.semantic_units.map((u) => u.id)).size ===
        r.semantic_units.length,
    "Semantic weights must total 50 and IDs must be unique.",
  );
export type SemanticRubric = z.infer<typeof rubricSchema>;
export const recoverySchema = z.enum([
  "recovered",
  "mostly_recovered",
  "partial",
  "missing",
  "contradicted",
]);
export const issueCodes = [
  "core_contradiction",
  "major_omission",
  "precision_loss",
  "missing_detail",
  "missing_main_verb",
  "sentence_fragment",
  "agreement",
  "tense",
  "word_order",
  "unclear_expression",
  "too_close",
  "limited_structure",
  "typo",
  "capitalization",
  "punctuation",
  "proper_noun_spelling",
  "article",
  "plural",
  "formatting",
] as const;
export const issueSchema = z
  .object({
    category: z.enum(["meaning", "rewrite", "language"]),
    severity: z.enum(["high", "medium", "low"]),
    score_affecting: z.boolean(),
    code: z.enum(issueCodes),
    user_span: z.string().max(180).default(""),
    reference: z.string().max(240).default(""),
  })
  .strict();
export type RewriteIssue = z.infer<typeof issueSchema>;
export function categoryForIssue(
  code: RewriteIssue["code"],
): RewriteIssue["category"] {
  return [
    "core_contradiction",
    "major_omission",
    "precision_loss",
    "missing_detail",
  ].includes(code)
    ? "meaning"
    : ["too_close", "limited_structure"].includes(code)
      ? "rewrite"
      : "language";
}
/** One local repair for known issue codes; extra fields, IDs and all scores still validate strictly. */
export function repairJudgement(value: unknown): unknown {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  const raw = value as Record<string, unknown>;
  return {
    ...raw,
    issues: Array.isArray(raw.issues)
      ? raw.issues.map((issue) => {
          if (!issue || typeof issue !== "object" || Array.isArray(issue))
            return issue;
          const item = issue as Record<string, unknown>;
          const code = item.code ?? item.category;
          return issueCodes.includes(code as RewriteIssue["code"])
            ? {
                ...item,
                code,
                category: categoryForIssue(code as RewriteIssue["code"]),
                ...(typeof item.user_span === "string"
                  ? { user_span: item.user_span.slice(0, 180) }
                  : {}),
                ...(typeof item.reference === "string"
                  ? { reference: item.reference.slice(0, 240) }
                  : {}),
              }
            : issue;
        })
      : raw.issues,
  };
}
export const judgementSchema = z
  .object({
    rubric: rubricSchema.optional(),
    semantic_units: z
      .array(
        z
          .object({ id: z.string().min(1).max(20), status: recoverySchema })
          .strict(),
      )
      .min(1)
      .max(7),
    core_contradiction: z.boolean(),
    major_proposition_missing: z.boolean(),
    structural_rewrite: z.enum([
      "copied",
      "minimal",
      "moderate",
      "substantial",
      "major",
    ]),
    language: z.enum([
      "clear",
      "minor_issues",
      "noticeable_issue",
      "major_issue",
      "hard_to_understand",
    ]),
    issues: z.array(issueSchema).max(5),
  })
  .strict();
export type RewriteJudgement = z.infer<typeof judgementSchema>;
export const evaluationSchema = z.object({
  version: z.literal(EVALUATOR_VERSION),
  scores: z.object({
    meaning: z.number().min(0).max(50),
    rewrite: z.number().min(0).max(40),
    language: z.number().min(0).max(10),
    total: z.number().min(0).max(100),
    uncapped_total: z.number().min(0).max(100),
    cap: z.union([z.literal(59), z.literal(74)]).nullable(),
  }),
  semantic_units: z.array(z.object({ id: z.string(), status: recoverySchema })),
  core_contradiction: z.boolean(),
  major_proposition_missing: z.boolean(),
  structural_rewrite: judgementSchema.shape.structural_rewrite,
  language: judgementSchema.shape.language,
  issues: z.array(issueSchema),
  lexical: z.object({
    copy_ratio: z.number().min(0).max(1),
    score: z.number().min(0).max(20),
    exact_copy: z.boolean(),
  }),
  rubric_reused: z.boolean(),
  rubric_cached: z.boolean(),
  // Compatibility for existing learning-error records; never a polished answer.
  grammarCorrection: z.string().nullable(),
  meaningPreserved: z.boolean(),
});
export type RewriteEvaluation = z.infer<typeof evaluationSchema>;
export interface EntityAlias {
  typed: string;
  canonical: string;
}
export interface EvaluationContext {
  rubric: SemanticRubric | null;
  entity_aliases: EntityAlias[];
}

const stopWords = new Set(
  "a an the and or but as at by for from in into of on onto to with without is are was were be been being do does did have has had it its this that these those i you he she they we me him her them our their your my who which what when where how so than then".split(
    " ",
  ),
);
const minorCodes = new Set([
  "typo",
  "capitalization",
  "punctuation",
  "proper_noun_spelling",
  "article",
  "plural",
  "formatting",
]);
const tokens = (text: string) =>
  text
    .normalize("NFKC")
    .toLowerCase()
    .match(/[\p{L}\p{N}]+/gu) || [];
export const normalizedEntity = (text: string) => tokens(text).join("");
export function editDistance(a: string, b: string) {
  let prior = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++)
      row[j] = Math.min(
        row[j - 1] + 1,
        prior[j] + 1,
        prior[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    prior = row;
  }
  return prior[b.length];
}
export function sourceEntities(original: string) {
  const found = [
    ...original.matchAll(/\b[A-Z][\p{L}\p{N}]*(?:\s+[A-Z][\p{L}\p{N}]*)*/gu),
  ];
  return [
    ...new Set(
      found.flatMap((m) => {
        const name = m[0].replace(/^(?:The|A|An|Recent|Multiple)\s+/, "");
        const special =
          /[a-z][A-Z]|^[A-Z]{2,}$/.test(name) || name.includes(" ");
        return name.length > 2 &&
          (special ||
            (m.index! > 0 && !/[.!?]\s*$/.test(original.slice(0, m.index))))
          ? [name]
          : [];
      }),
    ),
  ].slice(0, 12);
}
export function entityAliases(
  original: string,
  rewrite: string,
  extra: string[] = [],
): EntityAlias[] {
  const names = [...new Set([...sourceEntities(original), ...extra])];
  const words = [...rewrite.matchAll(/[\p{L}\p{N}]+/gu)];
  const candidates: Array<{
    typed: string;
    canonical: string;
    distance: number;
  }> = [];
  for (const name of names) {
    if (rewrite.includes(name)) continue;
    const canonical = normalizedEntity(name);
    const length = tokens(name).length;
    for (let start = 0; start < words.length; start++)
      for (let count = 1; count <= Math.min(6, length + 1); count++) {
        const last = words[start + count - 1];
        if (!last) break;
        const typed = rewrite.slice(
          words[start].index!,
          last.index! + last[0].length,
        );
        const normal = normalizedEntity(typed);
        const distance = editDistance(canonical, normal);
        const threshold =
          canonical.length < 5
            ? 0
            : Math.min(2, Math.round(canonical.length * 0.22));
        if (
          typed === name ||
          distance > threshold ||
          Math.abs(canonical.length - normal.length) > threshold
        )
          continue;
        if (
          names.some(
            (other) =>
              other !== name &&
              editDistance(normalizedEntity(other), normal) <= distance,
          )
        )
          continue;
        candidates.push({ typed, canonical: name, distance });
      }
  }
  return candidates
    .sort((a, b) => a.distance - b.distance || b.typed.length - a.typed.length)
    .filter(
      (candidate, index, all) =>
        !all
          .slice(0, index)
          .some(
            (prior) =>
              prior.typed.includes(candidate.typed) ||
              prior.canonical === candidate.canonical,
          ),
    )
    .map(({ typed, canonical }) => ({ typed, canonical }));
}
function lemma(word: string) {
  if (word.length > 5 && word.endsWith("ies")) return word.slice(0, -3) + "y";
  if (word.length > 5 && word.endsWith("ing"))
    return word.slice(0, -3).replace(/([a-z])\1$/, "$1");
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("s") && !/(ss|us|is)$/.test(word))
    return word.slice(0, -1);
  return word;
}
function adjacentSwap(a: string, b: string) {
  if (a.length !== b.length) return false;
  const positions = [...a].flatMap((char, index) =>
    char !== b[index] ? [index] : [],
  );
  return (
    positions.length === 2 &&
    positions[1] === positions[0] + 1 &&
    a[positions[0]] === b[positions[1]] &&
    a[positions[1]] === b[positions[0]]
  );
}
export function lexicalVariation(
  original: string,
  rewrite: string,
  anchors: string[],
  protectedTerms: string[] = [],
) {
  const copyText = (text: string) =>
    text
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/\s+/g, " ")
      .trim();
  const exact_copy = copyText(original) === copyText(rewrite);
  if (exact_copy) return { copy_ratio: 1, score: 0, exact_copy };
  const excluded = new Set(
    [...anchors, ...protectedTerms, ...sourceEntities(original)]
      .flatMap(tokens)
      .map(lemma),
  );
  const content = (text: string) =>
    tokens(text)
      .filter((t) => !stopWords.has(t))
      .map(lemma)
      .filter((t) => !excluded.has(t));
  const a = content(original);
  const b = content(rewrite).map((t) =>
    a.includes(t)
      ? t
      : a.find(
          (u) =>
            u.length >= 5 &&
            t.length >= 5 &&
            (editDistance(u, t) <= 1 || adjacentSwap(u, t)),
        ) || t,
  );
  if (!a.length) return { copy_ratio: 1, score: 0, exact_copy: false };
  const bag = new Map<string, number>();
  a.forEach((t) => bag.set(t, (bag.get(t) || 0) + 1));
  let intersection = 0;
  for (const t of b)
    if (bag.get(t)) {
      intersection++;
      bag.set(t, bag.get(t)! - 1);
    }
  const overlap = intersection / Math.max(a.length, b.length, 1);
  // Bounded text input, rolling LCS rows rather than a quadratic memory matrix.
  let row = new Array(b.length + 1).fill(0);
  for (const word of a) {
    const next = [0];
    for (let j = 1; j <= b.length; j++)
      next[j] =
        word === b[j - 1] ? row[j - 1] + 1 : Math.max(row[j], next[j - 1]);
    row = next;
  }
  const lcs = row[b.length] / Math.max(a.length, b.length, 1);
  const grams = (list: string[]) =>
    list.slice(1).map((t, i) => `${list[i]} ${t}`);
  const ag = grams(a),
    bg = grams(b),
    available = new Map<string, number>();
  ag.forEach((g) => available.set(g, (available.get(g) || 0) + 1));
  let common = 0;
  for (const g of bg)
    if (available.get(g)) {
      common++;
      available.set(g, available.get(g)! - 1);
    }
  const phrases = ag.length
    ? common / Math.max(ag.length, bg.length, 1)
    : overlap;
  const copy_ratio = Math.max(
    0,
    Math.min(1, 0.4 * overlap + 0.4 * lcs + 0.2 * phrases),
  );
  return {
    copy_ratio: Math.round(copy_ratio * 1000) / 1000,
    score: Math.round(20 * (1 - copy_ratio)),
    exact_copy: false,
  };
}
export function issueText(issue: RewriteIssue) {
  const q = (s: string) => `“${s}”`;
  const templates: Record<RewriteIssue["code"], string> = {
    core_contradiction:
      "A core relationship or event has been reversed. Compare who did what and why.",
    major_omission: "Restore the missing main point.",
    precision_loss:
      issue.user_span && issue.reference
        ? `${q(issue.user_span)} is less precise than ${q(issue.reference)}.`
        : "Restore the more precise detail from the original.",
    missing_detail: "One detail from the original is missing.",
    missing_main_verb: "This sentence needs a main verb.",
    sentence_fragment: "Give this fragment a complete main clause.",
    agreement: "Check subject–verb agreement.",
    tense: "Check that the tense fits the original events.",
    word_order: "Adjust the word order so the relationship is clear.",
    unclear_expression: "Make this expression easier to understand.",
    too_close:
      "Try another way to express the sentence; much of the wording is copied.",
    limited_structure:
      "Try changing the sentence structure as well as individual words.",
    typo: "Check this spelling.",
    capitalization: "Check this capitalization.",
    punctuation: "Check this punctuation.",
    proper_noun_spelling:
      issue.user_span && issue.reference
        ? `${q(issue.user_span)} → ${q(issue.reference)}`
        : "Check the spelling of this name.",
    article: "Check the article here.",
    plural: "Check the singular or plural form.",
    formatting: "Check this small formatting detail.",
  };
  return templates[issue.code];
}
export function issuePriority(issue: RewriteIssue) {
  if (issue.code === "core_contradiction") return 0;
  if (issue.code === "major_omission") return 1;
  if (
    issue.category === "language" &&
    issue.severity === "high" &&
    !minorCodes.has(issue.code)
  )
    return 2;
  if (issue.category === "rewrite") return 3;
  if (issue.category === "meaning") return 4;
  return 5;
}
export function scoreRewrite(
  original: string,
  rewrite: string,
  anchors: string[],
  rubric: SemanticRubric,
  judgement: RewriteJudgement,
  aliases: EntityAlias[] = [],
): RewriteEvaluation {
  const ids = rubric.semantic_units.map((u) => u.id);
  if (
    judgement.semantic_units.length !== ids.length ||
    new Set(judgement.semantic_units.map((u) => u.id)).size !== ids.length ||
    judgement.semantic_units.some((u) => !ids.includes(u.id))
  )
    throw new Error("Judgement does not match the semantic rubric.");
  let normalizedRewrite = rewrite;
  aliases.forEach((a) => {
    normalizedRewrite = normalizedRewrite.split(a.typed).join(a.canonical);
  });
  const lexical = lexicalVariation(original, normalizedRewrite, anchors, [
    ...rubric.entities,
    ...rubric.technical_terms,
  ]);
  const units = lexical.exact_copy
    ? ids.map((id) => ({ id, status: "recovered" as const }))
    : judgement.semantic_units;
  const status = new Map(units.map((u) => [u.id, u.status]));
  const multiplier = {
    recovered: 1,
    mostly_recovered: 0.8,
    partial: 0.5,
    missing: 0,
    contradicted: 0,
  };
  const meaning =
    Math.round(
      rubric.semantic_units.reduce(
        (n, u) => n + u.weight * multiplier[status.get(u.id)!],
        0,
      ) * 10,
    ) / 10;
  const core =
    !lexical.exact_copy &&
    (judgement.core_contradiction ||
      rubric.semantic_units.some(
        (u) => u.importance === "high" && status.get(u.id) === "contradicted",
      ));
  const missing =
    !lexical.exact_copy &&
    (judgement.major_proposition_missing ||
      rubric.semantic_units.some(
        (u) => u.importance === "high" && status.get(u.id) === "missing",
      ));
  const originalTokens = tokens(original),
    rewriteTokens = tokens(normalizedRewrite);
  const spellingOnlyCopy =
    originalTokens.length === rewriteTokens.length &&
    originalTokens.every((word, index) => {
      const typed = rewriteTokens[index];
      return (
        word === typed ||
        (word.length >= 5 &&
          typed.length >= 5 &&
          (editDistance(word, typed) <= 1 || adjacentSwap(word, typed)))
      );
    });
  const structure =
    lexical.exact_copy || spellingOnlyCopy
      ? "copied"
      : judgement.structural_rewrite;
  const rewriteScore =
    lexical.score +
    { copied: 0, minimal: 5, moderate: 10, substantial: 15, major: 20 }[
      structure
    ];
  const issues = judgement.issues.map((raw) => {
    const majorGrammar =
      raw.code === "missing_main_verb" || raw.code === "sentence_fragment";
    const category = categoryForIssue(raw.code);
    const i = {
      ...raw,
      category,
      severity: majorGrammar ? ("high" as const) : raw.severity,
      score_affecting:
        majorGrammar || (category === "meaning" && meaning < 50)
          ? true
          : raw.score_affecting,
    };
    return minorCodes.has(i.code)
      ? {
          ...i,
          severity: "low" as const,
          score_affecting:
            i.code !== "proper_noun_spelling" && i.score_affecting,
        }
      : i;
  });
  aliases.forEach((a) => {
    if (
      !issues.some(
        (i) => i.code === "proper_noun_spelling" && i.user_span === a.typed,
      )
    )
      issues.push({
        category: "language",
        severity: "low",
        score_affecting: false,
        code: "proper_noun_spelling",
        user_span: a.typed,
        reference: a.canonical,
      });
  });
  if (core && !issues.some((i) => i.code === "core_contradiction"))
    issues.push({
      category: "meaning",
      severity: "high",
      score_affecting: true,
      code: "core_contradiction",
      user_span: "",
      reference: "",
    });
  if (missing && !issues.some((i) => i.code === "major_omission"))
    issues.push({
      category: "meaning",
      severity: "high",
      score_affecting: true,
      code: "major_omission",
      user_span: "",
      reference: "",
    });
  if (rewriteScore < 15 && !issues.some((i) => i.category === "rewrite"))
    issues.push({
      category: "rewrite",
      severity: "medium",
      score_affecting: true,
      code: "too_close",
      user_span: "",
      reference: "",
    });
  const languageIssues = issues.filter((i) => i.category === "language");
  const onlyMinor =
    languageIssues.length > 0 &&
    languageIssues.every((i) => minorCodes.has(i.code));
  const majorLanguage = languageIssues.some(
    (i) =>
      i.severity === "high" && i.score_affecting && !minorCodes.has(i.code),
  );
  const language =
    majorLanguage && ["clear", "minor_issues"].includes(judgement.language)
      ? "noticeable_issue"
      : onlyMinor && judgement.language !== "clear"
        ? "minor_issues"
        : judgement.language;
  const languageScore = {
    clear: 10,
    minor_issues: 9,
    noticeable_issue: 7,
    major_issue: 4,
    hard_to_understand: 1,
  }[language];
  const uncapped =
    Math.round((meaning + rewriteScore + languageScore) * 10) / 10;
  const cap = core ? 59 : missing ? 74 : null;
  const grammar = issues.find(
    (i) =>
      i.category === "language" && i.score_affecting && !minorCodes.has(i.code),
  );
  return {
    version: EVALUATOR_VERSION,
    scores: {
      meaning,
      rewrite: rewriteScore,
      language: languageScore,
      total: Math.min(uncapped, cap ?? 100),
      uncapped_total: uncapped,
      cap,
    },
    semantic_units: units,
    core_contradiction: core,
    major_proposition_missing: missing,
    structural_rewrite: structure,
    language,
    issues: issues.sort((a, b) => issuePriority(a) - issuePriority(b)),
    lexical,
    rubric_reused: false,
    rubric_cached: false,
    grammarCorrection: grammar ? issueText(grammar) : null,
    meaningPreserved: !core && !missing,
  };
}
export function totalLabel(total: number) {
  return total >= 90
    ? "Strong rewrite"
    : total >= 80
      ? "Very good"
      : total >= 70
        ? "Mostly right"
        : total >= 60
          ? "Needs more rewriting"
          : "Try again";
}
