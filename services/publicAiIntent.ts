/** Stable Lab feature IDs. No provider, prompt or network side effects. */
export const insightFeatures = [
  "insight.roots",
  "insight.context",
  "insight.usage",
  "insight.background",
] as const;
export type InsightPreset = "roots" | "context" | "usage" | "background";
export function insightIntent(question = "", preset?: InsightPreset) {
  if (preset) return `insight.${preset}` as const;
  return question.trim() ? "insight.question" : "insight.combined";
}
