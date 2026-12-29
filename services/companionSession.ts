import { z } from "zod";
import { CapturedWord } from "../types";
import { reviewScheduler } from "./reviewScheduler";
import { reviewPackSchema } from "./remix";

export const companionSessionSchema = z.object({
  version: z.literal(1),
  id: z.string(),
  startedAt: z.number(),
  dueAtSessionStart: z.array(z.string()),
  completedThisSession: z.array(z.string()),
  skippedThisSession: z.array(z.string()),
  savedSegments: z.array(z.string()),
  ended: z.boolean(),
  pack: reviewPackSchema.optional(),
  remixIndex: z.number().int().nonnegative().default(0),
  reviewContextId: z.string().optional(),
  provisionalOutcomes: z
    .record(z.string(), z.enum(["recalled", "self_corrected", "struggled", "unreviewed"]))
    .default({}),
});
export type CompanionSession = z.infer<typeof companionSessionSchema>;
export const SESSION_KEY = "lexipet_companion_session_v1";
export function createCompanionSession(
  words: CapturedWord[],
  now = Date.now(),
): CompanionSession {
  return {
    version: 1,
    id: crypto.randomUUID(),
    startedAt: now,
    dueAtSessionStart: reviewScheduler
      .getDueItems(words, now)
      .map((word) => word.id),
    completedThisSession: [],
    skippedThisSession: [],
    savedSegments: [],
    ended: false,
    remixIndex: 0,
    provisionalOutcomes: {},
  };
}
export function remainingItems(
  session: CompanionSession,
  words: CapturedWord[],
) {
  return session.dueAtSessionStart.flatMap((id) => {
    const word = words.find((item) => item.id === id);
    return word &&
      !session.completedThisSession.includes(id) &&
      !session.skippedThisSession.includes(id) &&
      word.learningState !== "foraged" &&
      word.learningState !== "archived" &&
      (word.contexts?.length || word.contextSentence)
      ? [word]
      : [];
  });
}
export function settleSegment(
  session: CompanionSession,
  segmentId: string,
  completed: string[],
  skipped: string[] = [],
): CompanionSession {
  if (session.savedSegments.includes(segmentId)) return session;
  return {
    ...session,
    completedThisSession: [
      ...new Set([...session.completedThisSession, ...completed]),
    ],
    skippedThisSession: [
      ...new Set([...session.skippedThisSession, ...skipped]),
    ],
    savedSegments: [...session.savedSegments, segmentId],
  };
}
