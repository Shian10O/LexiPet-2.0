import { z } from "zod";
import type { CapturedWord, ErrorRecord } from "../types";
import { errorEvidenceKey } from "./petStateEngine";
import {
  morphologyDrills,
  letterErrorCounts,
  type MorphologyDrill,
} from "./heatmapDrills";
const taskSchema = z.object({
  id: z.string(),
  root: z.string(),
  meaning: z.string(),
  sourceUrl: z.string().url(),
  words: z.array(z.object({ word: z.string(), definition: z.string() })).min(1),
  letters: z.array(z.string()),
  errorKeys: z.array(z.string()),
});
export const digestionTrainingSchema = z.object({
  version: z.literal(1),
  settledErrorKeys: z.array(z.string()),
  batch: z
    .object({
      id: z.string(),
      startedAt: z.number().finite(),
      tasks: z.array(taskSchema),
      completed: z.record(z.string(), 
        z.object({ practiceId: z.string(), at: z.number().finite() }),
      ),
    })
    .optional(),
});
export interface DigestionTraining {
  version: 1;
  settledErrorKeys: string[];
  batch?: {
    id: string;
    startedAt: number;
    tasks: (MorphologyDrill & { id: string; errorKeys: string[] })[];
    completed: Record<string, { practiceId: string; at: number }>;
  };
}
export const pendingDigestionTasks = (p: DigestionTraining) =>
  p.batch?.tasks.filter((t) => !p.batch!.completed[t.id]) || [];
/** Presentation/training progress only. Never clears errors, computes health, schedules or grants rewards. */
export function reconcileDigestionTasks(
  saved: DigestionTraining | undefined,
  errors: ErrorRecord[],
  words: CapturedWord[],
  resolvedKeys: string[],
  now = Date.now(),
  id: () => string = () => crypto.randomUUID(),
): DigestionTraining {
  let state = saved || { version: 1 as const, settledErrorKeys: [] };
  const covered = new Set([
    ...state.settledErrorKeys,
    ...(state.batch?.tasks.flatMap((t) => t.errorKeys) || []),
  ]);
  const fresh = [
    ...new Map(errors.map((e) => [errorEvidenceKey(e), e])).values(),
  ].filter(
    (e) =>
      !e.corrected &&
      e.timestamp <= now &&
      !resolvedKeys.includes(errorEvidenceKey(e)) &&
      !covered.has(errorEvidenceKey(e)),
  );
  const drills = morphologyDrills(fresh, words);
  if (!drills.length) return state;
  const tasks = drills.map((drill) => ({
    ...drill,
    id: id(),
    errorKeys: fresh
      .filter((e) => {
        const counts = letterErrorCounts([e]);
        return drill.letters.some((letter) => !!counts[letter]);
      })
      .map(errorEvidenceKey),
  }));
  const batch = pendingDigestionTasks(state).length
    ? { ...state.batch!, tasks: [...state.batch!.tasks, ...tasks] }
    : { id: id(), startedAt: now, tasks, completed: {} };
  return { ...state, batch };
}
export function completeDigestionTask(
  state: DigestionTraining,
  taskId: string,
  practiceId: string,
  at = Date.now(),
): DigestionTraining {
  const batch = state.batch;
  if (
    !batch ||
    batch.completed[taskId] ||
    !batch.tasks.some((t) => t.id === taskId)
  )
    return state;
  const next = {
    ...state,
    batch: {
      ...batch,
      completed: { ...batch.completed, [taskId]: { practiceId, at } },
    },
  };
  if (!pendingDigestionTasks(next).length)
    next.settledErrorKeys = [
      ...new Set([
        ...state.settledErrorKeys,
        ...batch.tasks.flatMap((t) => t.errorKeys),
      ]),
    ];
  return next;
}

/** A typo made inside a family drill belongs to that same practice, not a new
 * recommendation batch. Keep the original error and attach only its key to
 * the pending task; leaving early never completes it or grants any reward.
 */
export function attachDigestionPracticeErrors(
  state: DigestionTraining,
  taskIds: string[],
  practiceId: string,
  errors: ErrorRecord[],
): DigestionTraining {
  const batch = state.batch;
  const task = batch?.tasks.find(
    (t) => taskIds.includes(t.id) && !batch.completed[t.id],
  );
  if (!batch || !task) return state;
  const covered = new Set([
    ...state.settledErrorKeys,
    ...batch.tasks.flatMap((t) => t.errorKeys),
  ]);
  const keys = [
    ...new Set(
      errors.filter((e) => e.practiceId === practiceId).map(errorEvidenceKey),
    ),
  ].filter((key) => !covered.has(key));
  if (!keys.length) return state;
  return {
    ...state,
    batch: {
      ...batch,
      tasks: batch.tasks.map((t) =>
        t.id === task.id ? { ...t, errorKeys: [...t.errorKeys, ...keys] } : t,
      ),
    },
  };
}
