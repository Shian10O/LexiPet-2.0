import type { ErrorRecord } from "../types";
import { z } from "zod";
export const typingAttemptSchema = z.object({
  id: z.string(),
  practiceId: z.string(),
  condition: z.enum(["copy", "hidden", "reencoding"]),
  timestamp: z.number().finite(),
  opportunities: z.record(z.string(), z.number().int().nonnegative()),
  errors: z.record(z.string(), z.number().int().nonnegative()),
});
export type TypingAttempt = z.infer<typeof typingAttemptSchema>;
export type InputCondition = TypingAttempt["condition"];
const buffers = new Map<string, TypingAttempt>();
const dirty = new Set<string>();
let timer: ReturnType<typeof setTimeout> | undefined;
/** Counts expected-letter opportunities, including genuine retries, never calls AI or captures text. */
export function observeTypedValue(
  practiceId: string,
  taskId: string,
  condition: InputCondition,
  target: string,
  before: string,
  after: string,
) {
  let start = 0;
  while (
    start < before.length &&
    start < after.length &&
    before[start] === after[start]
  )
    start++;
  const id = practiceId + ":" + taskId + ":" + condition;
  const saved = (() => {
    if (buffers.has(id)) return undefined;
    try {
      return typingAttemptSchema
        .array()
        .parse(
          JSON.parse(localStorage.getItem("lexipet_stats") || "{}")
            .typingAttempts || [],
        )
        .find((a) => a.id === id);
    } catch {
      return undefined;
    }
  })();
  const record = buffers.get(id) ||
    saved || {
      id,
      practiceId,
      condition,
      timestamp: Date.now(),
      opportunities: {},
      errors: {},
    };
  for (let i = start; i < after.length; i++) {
    const expected = target[i]?.toLowerCase();
    if (!expected || !/^[a-z]$/.test(expected)) continue;
    record.opportunities[expected] = (record.opportunities[expected] || 0) + 1;
    if (after[i].toLowerCase() !== expected)
      record.errors[expected] = (record.errors[expected] || 0) + 1;
  }
  if (after.length > start) {
    record.timestamp = Date.now();
    buffers.set(id, record);
    dirty.add(id);
    if (typeof window !== "undefined" && !timer)
      timer = setTimeout(flushTypingEvidence, 1500);
  }
}
export function flushTypingEvidence() {
  if (timer) {
    clearTimeout(timer);
    timer = undefined;
  }
  if (typeof window !== "undefined" && dirty.size)
    window.dispatchEvent(
      new CustomEvent("lexipet-typing-evidence", {
        detail: [...dirty]
          .map((id) => buffers.get(id)!)
          .map((r) => ({
            ...r,
            opportunities: { ...r.opportunities },
            errors: { ...r.errors },
          })),
      }),
    );
  dirty.clear();
}
export function mergeTypingAttempts(
  previous: TypingAttempt[],
  incoming: TypingAttempt[],
) {
  return [
    ...new Map([...previous, ...incoming].map((v) => [v.id, v])).values(),
  ];
}
export const patternConfig = {
  windowDays: 30,
  candidateErrors: 3,
  candidatePractices: 2,
  recurringErrors: 5,
  recurringPractices: 3,
  minimumRelativeRate: 1.25,
  minimumErrorRate: 0.03,
};
export function summarizePatterns(
  errors: ErrorRecord[],
  attempts: TypingAttempt[] = [],
  now = Date.now(),
  allTime = false,
) {
  const start = allTime ? -Infinity : now - patternConfig.windowDays * 86400000;
  const recent = [
    ...new Map(
      errors
        .filter(
          (e) =>
            e.timestamp >= start &&
            e.timestamp <= now &&
            /^[a-z]$/i.test(e.targetChar) &&
            e.userTyped.length <= 1,
        )
        .map((e) => [
          e.id ||
            JSON.stringify([
              e.timestamp,
              e.targetWord,
              e.position,
              e.targetChar,
              e.userTyped,
            ]),
          e,
        ]),
    ).values(),
  ];
  const groups = new Map<string, ErrorRecord[]>();
  for (const e of recent) {
    const key = [
      e.inputCondition || "legacy",
      e.operation || "substitution",
      e.targetChar.toLowerCase(),
      e.userTyped.toLowerCase() || "∅",
    ].join(":");
    groups.set(key, [...(groups.get(key) || []), e]);
  }
  return [...groups]
    .map(([key, items]) => {
      const condition = items[0].inputCondition,
        letter = items[0].targetChar.toLowerCase(),
        active = attempts.filter(
          (a) =>
            a.timestamp >= start &&
            a.timestamp <= now &&
            a.condition === condition,
        );
      const opportunities = active.reduce(
          (sum, a) => sum + (a.opportunities[letter] || 0),
          0,
        ),
        letterErrors = active.reduce(
          (sum, a) => sum + (a.errors[letter] || 0),
          0,
        );
      const total = active.reduce(
          (sum, a) =>
            sum + Object.values(a.opportunities).reduce((x, y) => x + y, 0),
          0,
        ),
        totalErrors = active.reduce(
          (sum, a) => sum + Object.values(a.errors).reduce((x, y) => x + y, 0),
          0,
        );
      const practices = new Set(
          items.flatMap((e) => (e.practiceId ? [e.practiceId] : [])),
        ).size,
        words = new Set(items.map((e) => e.wordId || e.targetWord)).size;
      const rate = opportunities
          ? Math.min(1, items.length / opportunities)
          : undefined,
        baseline = total ? totalErrors / total : undefined;
      const segment = (min: number, max: number) => {
        const a = active.filter((r) => r.timestamp >= min && r.timestamp < max),
          n = a.reduce((s, r) => s + (r.opportunities[letter] || 0), 0),
          e = a.reduce((s, r) => s + (r.errors[letter] || 0), 0);
        return n ? e / n : undefined;
      };
      const recentRate = segment(now - 7 * 86400000, now + 1),
        priorRate = segment(start, now - 7 * 86400000);
      const improving =
        recentRate !== undefined &&
        priorRate !== undefined &&
        recentRate < priorRate * 0.6;
      const candidate =
        items.length >= patternConfig.candidateErrors &&
        practices >= patternConfig.candidatePractices;
      const recurring =
        candidate &&
        items.length >= patternConfig.recurringErrors &&
        practices >= patternConfig.recurringPractices &&
        rate !== undefined &&
        baseline !== undefined &&
        rate >=
          Math.max(
            patternConfig.minimumErrorRate,
            baseline * patternConfig.minimumRelativeRate,
          ) &&
        !improving;
      return {
        key,
        letter,
        actual: items[0].userTyped || "∅",
        condition: condition || "legacy",
        count: items.length,
        practices,
        words,
        sampleWords:[...new Set(items.map(e=>e.targetWord).filter(Boolean))],
        opportunities,
        rate,
        accuracy:
          rate === undefined
            ? undefined
            : 1 - Math.min(1, letterErrors / opportunities),
        baseline,
        recentRate,
        priorRate,
        improving,
        status: recurring
          ? "Recurring Pattern"
          : candidate
            ? "Practice Candidate"
            : "Observed",
      };
    })
    .sort((a, b) => b.count - a.count);
}
