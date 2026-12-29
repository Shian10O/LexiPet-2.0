import { z } from "zod";
import type { CapturedWord } from "../types";
import {
  contextsOf,
  normalizeText,
  practiceWord,
  contextFormFor,
} from "./learning";
export const studioMaterialSchema = z.object({
  id: z.string(),
  wordId: z.string().optional(),
  contextId: z.string().optional(),
  sentence: z.string(),
  targets: z.array(
    z.object({ wordId: z.string(), contextId: z.string().optional() }),
  ),
});
export type StudioMaterial = z.infer<typeof studioMaterialSchema>;
export type StudioMode = "WORD" | "SENTENCE" | "RECALL";
export const studioSessionSchema = z
  .object({
    version: z.literal(1),
    batch: z.array(studioMaterialSchema),
    index: z.number().int().nonnegative(),
    step: z.number().int().min(0).max(3),
    input: z.string(),
    practiceId: z.string(),
    completed: z.boolean().default(false),
  })
  .refine((s) => s.index < s.batch.length || !s.batch.length);
export type StudioSession = z.infer<typeof studioSessionSchema>;
export function studioMaterials(
  words: CapturedWord[],
  mode: StudioMode,
): StudioMaterial[] {
  if (mode === "WORD")
    return words.map((w) => {
      const chosen = practiceWord(w),
        context = contextsOf(w).find(
          (c) => c.sentence === chosen.contextSentence,
        );
      return {
        id: "word:" + w.id + ":" + (context?.id || ""),
        wordId: w.id,
        contextId: context?.id,
        sentence: context?.sentence || "",
        targets: [{ wordId: w.id, contextId: context?.id }],
      };
    });
  const map = new Map<string, StudioMaterial>();
  for (const w of words)
    for (const c of contextsOf(w)) {
      if (!c.sentence.trim()) continue;
      const key = normalizeText(c.sentence);
      let m = map.get(key);
      if (!m) {
        m = {
          id: "sentence:" + JSON.stringify([w.id, c.id]),
          wordId: w.id,
          contextId: c.id,
          sentence: c.sentence,
          targets: [],
        };
        map.set(key, m);
      }
      if (
        !m.targets.some((t) => t.wordId === w.id) &&
        contextFormFor({ ...w, contextSentence: c.sentence })
      )
        m.targets.push({ wordId: w.id, contextId: c.id });
    }
  return [...map.values()];
}
export function materialForSource(
  words: CapturedWord[],
  sentence: string,
  word?: CapturedWord,
): StudioMaterial {
  const found = studioMaterials(words, "SENTENCE").find(
    (m) => normalizeText(m.sentence) === normalizeText(sentence),
  );
  return (
    found || { id: "text:" + sentence, wordId: word?.id, sentence, targets: [] }
  );
}
export function studioBatch(
  pool: StudioMaterial[],
  previous: string[] = [],
  random = Math.random,
): StudioMaterial[] {
  const rows = [...new Map(pool.map((m) => [m.id, m])).values()];
  for (let i = rows.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [rows[i], rows[j]] = [rows[j], rows[i]];
  }
  rows.sort(
    (a, b) => Number(previous.includes(a.id)) - Number(previous.includes(b.id)),
  );
  if (rows.length > 1 && rows[0].id === previous[0])
    [rows[0], rows[1]] = [rows[1], rows[0]];
  return rows.slice(0, 5);
}
export function newStudioSession(batch: StudioMaterial[]): StudioSession {
  return {
    version: 1,
    batch,
    index: 0,
    step: 0,
    input: "",
    practiceId: crypto.randomUUID(),
    completed: false,
  };
}
export const studioSessionKey = (mode: StudioMode) =>
  "lexipet_studio_v1:" + mode;
