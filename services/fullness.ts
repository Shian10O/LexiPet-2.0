import { z } from "zod";
export const fullnessConfig = {
  dayMs: 86400000,
  decayBase: 4,
  windowMs: 86400000,
  firstBite: 55,
  normalBite: 18,
  bonusMax: 25,
  collectionFloor: 10,
};
export const fullnessSchema = z.object({
  version: z.literal(2),
  value: z.number().finite().min(0).max(100),
  at: z.number().finite(),
  windowAt: z.number().finite().optional(),
  frozenCollected: z.number().finite().nonnegative(),
  wordIds: z.array(z.string()),
  bonusPaid: z.number().finite().nonnegative(),
  sentenceKeys: z.array(z.string()),
});
export type FullnessFacts = z.infer<typeof fullnessSchema>;
export const fullnessAt = (facts: FullnessFacts, now: number) =>
  facts.value *
  Math.pow(
    fullnessConfig.decayBase,
    -Math.max(0, now - facts.at) / fullnessConfig.dayMs,
  );
export function feedFullness(
  previous: FullnessFacts,
  input: { at: number; id: string; words: string[]; collected: number },
): FullnessFacts {
  if (previous.sentenceKeys.includes(input.id) || input.at < previous.at)
    return previous;
  const fresh =
    previous.windowAt === undefined ||
    input.at - previous.windowAt >= fullnessConfig.windowMs;
  const old = fresh
    ? {
        ...previous,
        windowAt: input.at,
        frozenCollected: Math.max(0, input.collected),
        wordIds: [],
        bonusPaid: 0,
      }
    : previous;
  const words = [...new Set([...old.wordIds, ...input.words])];
  const bonus =
    fullnessConfig.bonusMax *
    Math.sqrt(
      words.length /
        Math.max(
          fullnessConfig.collectionFloor,
          old.frozenCollected,
          words.length,
        ),
    );
  return {
    ...old,
    value: Math.min(
      100,
      fullnessAt(previous, input.at) +
        (fresh ? fullnessConfig.firstBite : fullnessConfig.normalBite) +
        Math.max(0, bonus - old.bonusPaid),
    ),
    at: input.at,
    wordIds: words,
    bonusPaid: Math.max(old.bonusPaid, bonus),
    sentenceKeys: [...previous.sentenceKeys, input.id],
  };
}
