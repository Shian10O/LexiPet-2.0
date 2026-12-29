import { writingRequest } from "./writingRequest";
import { z } from "zod";
import { CapturedWord } from "../types";
import { companionConfig } from "./companionConfig";
import {
  contextFormFor,
  escapeRegex,
  normalizeText,
  practiceWord,
} from "./learning";
import { FeedingPrompt } from "./feeding";

export const remixItemSchema = z
  .object({
    itemId: z.string().min(1).max(200),
    word: z.string().min(1).max(100),
    context: z.string().min(1).max(5000),
  })
  .strict();
export type RemixItem = z.infer<typeof remixItemSchema>;
export const reviewPackSchema = z
  .object({
    id: z.string().min(1).max(200),
    sourceType: z.literal("ai_generated_remix"),
    packs: z
      .array(
        z
          .object({
            id: z.string().min(1).max(100),
            segments: z
              .array(
                z
                  .object({
                    id: z.string().min(1).max(100),
                    text: z.string().trim().min(1).max(5000),
                    targets: z
                      .array(
                        z
                          .object({
                            itemId: z.string().min(1).max(200),
                            surfaceForm: z.string().min(1).max(100),
                          })
                          .strict(),
                      )
                      .min(1),
                  })
                  .strict(),
              )
              .min(1),
          })
          .strict(),
      )
      .min(1),
  })
  .strict();
export type ReviewPack = z.infer<typeof reviewPackSchema>;
export type RemixSegment = ReviewPack["packs"][number]["segments"][number];
export function selectRemixItems(
  words: CapturedWord[],
  budget = companionConfig.remix,
): RemixItem[] {
  const items: RemixItem[] = [];
  let chars = 0,
    tokens = 0;
  for (const word of words) {
    const item = {
      itemId: word.id,
      word: word.word,
      context: practiceWord(word).contextSentence,
    };
    const cost = Math.ceil(JSON.stringify(item).length / 3) + 20;
    if (
      !item.context ||
      items.length >= budget.maxItems ||
      chars + item.context.length > budget.maxContextChars ||
      tokens + cost > budget.maxEstimatedTokens
    )
      continue;
    items.push(item);
    chars += item.context.length;
    tokens += cost;
  }
  return items;
}
export function validateRemix(raw: unknown, items: RemixItem[]): ReviewPack {
  // Safe wrapper repair only; semantic or mapping problems never silently repaired.
  if (typeof raw === "string")
    raw = JSON.parse(
      raw
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  const data = raw as Record<string, unknown>;
  const pack = reviewPackSchema.parse({
    ...data,
    id: data?.id || crypto.randomUUID(),
    sourceType: "ai_generated_remix",
  });
  const allowed = new Map(items.map((item) => [item.itemId, item]));
  const used = new Set<string>(),
    segmentIds = new Set<string>(),
    packIds = new Set<string>();
  let length = 0;
  for (const group of pack.packs) {
    if (packIds.has(group.id)) throw new Error("Duplicate pack ID");
    packIds.add(group.id);
    for (const segment of group.segments) {
      length += segment.text.length;
      if (
        segmentIds.has(segment.id) ||
        segment.text.split(/\s+/).length > companionConfig.remix.maxSegmentWords
      )
        throw new Error("Invalid segment");
      segmentIds.add(segment.id);
      const spans: Array<[number, number]> = [];
      for (const target of segment.targets) {
        const item = allowed.get(target.itemId);
        if (!item || used.has(item.itemId))
          throw new Error("Unknown or duplicate target");
        const word = {
          word: item.word,
          originalForm: target.surfaceForm,
          contextSentence: item.context,
        } as CapturedWord;
        // Validate the generated form against the lemma, rather than trusting model mapping.
        const form = contextFormFor({
          ...word,
          originalForm: undefined,
          contextSentence: target.surfaceForm,
        });
        if (
          !form ||
          normalizeText(form).toLowerCase() !==
            normalizeText(target.surfaceForm).toLowerCase()
        )
          throw new Error("Invalid target inflection");
        const match = segment.text.match(
          new RegExp(
            `(?<![\\p{L}])${escapeRegex(target.surfaceForm)}(?![\\p{L}])`,
            "iu",
          ),
        );
        if (!match) throw new Error("Target surface missing");
        const span: [number, number] = [
          match.index!,
          match.index! + match[0].length,
        ];
        if (spans.some(([start, end]) => span[0] < end && start < span[1]))
          throw new Error("Conflicting target spans");
        spans.push(span);
        used.add(item.itemId);
      }
    }
  }
  if (length > companionConfig.remix.maxOutputChars)
    throw new Error("Generated text exceeds budget");
  return pack;
}
export function remixPrompt(
  segment: RemixSegment,
  words: CapturedWord[],
  packId: string,
): FeedingPrompt {
  const members = segment.targets.flatMap((target) => {
    const word = words.find((word) => word.id === target.itemId);
    return word
      ? [
          {
            word: {
              ...word,
              originalForm: target.surfaceForm,
              contextSentence: segment.text,
              analysis: {
                ...word.analysis,
                usageNuance: "",
                aiExplained: false,
                exampleSentence: segment.text,
              },
            },
            contextId: undefined,
          },
        ]
      : [];
  });
  const slots = segment.targets
    .flatMap((target, index) => {
      const match = segment.text.match(
        new RegExp(
          `(?<![\\p{L}])${escapeRegex(target.surfaceForm)}(?![\\p{L}])`,
          "iu",
        ),
      );
      return match && members.some((member) => member.word.id === target.itemId)
        ? [
            {
              id: String(index),
              wordId: target.itemId,
              answer: match[0],
              position: match.index!,
            },
          ]
        : [];
    })
    .sort((a, b) => a.position - b.position);
  return {
    sentence: segment.text,
    selected: members[0]?.word || words[0],
    members,
    slots,
    missing: [],
    key: `${packId}:${segment.id}`,
  };
}
export async function generateRemix(items: RemixItem[]): Promise<ReviewPack> {
  const result = await writingRequest<unknown>(
    "generateRemix",
    [items],
    110000,
  );
  return validateRemix(result, items);
}
