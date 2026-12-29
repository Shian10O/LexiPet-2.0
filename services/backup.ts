import { scoredRewriteSchema } from "./scoredWritingFeedback";
import { z } from "zod";
import {expressionPracticeSchema} from "./twoRoundReview";
import {digestionTrainingSchema} from "./digestionTasks";
import {feastProgressSchema,validFeastProgress} from "./grandFeast";
import { typingAttemptSchema } from "./typingEvidence";
import { evaluationSchema } from "./rewriteEvaluation";
import { rewriteAchievementSchema } from './rewriteAchievement';
import { schedulerStateSchema } from "./reviewScheduler";
import { petFactsSchema } from "./petStateEngine";
import { remixPracticeSchema } from "./remixPractice";
import {
  CapturedWord,
  LearningEvent,
  Passage,
  PetStats,
  ReviewEvent,
} from "../types";
const analysis = z
  .object({
    word: z.string(),
    definition: z.string(),
    phonetic: z.string(),
    morphology: z.string(),
    usageNuance: z.string(),
    relatedWords: z.array(z.string()),
    exampleSentence: z.string(),
    synonyms: z.array(z.string()),
    antonyms: z.array(z.string()),
  })
  .passthrough();
const word = z
  .object({
    id: z.string(),
    word: z.string(),
    contextSentence: z.string(),
    definition: z.string(),
    analysis,
    capturedAt: z.number(),
    isReviewed: z.boolean(),
    scheduler: schedulerStateSchema.optional(),
    remixDeferral: z
      .object({
        practiceId: z.string(),
        sessionId: z.string(),
        until: z.number().finite(),
        appliedAt: z.number().finite(),
        schedulerKey: z.string(),
      })
      .optional(),
  })
  .passthrough();
const stats = z
  .object({
    petFacts: petFactsSchema.optional(),
    digestionTraining:digestionTrainingSchema.optional(),
    typingAttempts: typingAttemptSchema.array().optional(),
    level: z.number(),
    exp: z.number(),
    nextLevelExp: z.number(),
    hunger: z.number().min(0).max(100),
    happiness: z.number().min(0).max(100),
    digestion: z.number().min(0).max(100),
    vitality: z.number().min(0).max(100),
    lastFedAt: z.number(),
    lastInteractionAt: z.number(),
    lastDetoxAt: z.number(),
    state: z.enum([
      "HAPPY",
      "BLOATED",
      "HUNGRY",
      "LONELY",
      "SICK",
      "SLEEPING",
      "PLAYING",
    ]),
    name: z.string(),
    errorRecords: z.array(
      z
        .object({
          targetWord: z.string(),
          targetChar: z.string(),
          userTyped: z.string(),
          timestamp: z.number(),
        })
        .passthrough(),
    ),
    focusWords: z.array(z.string()),
  })
  .passthrough();
const schema = z.object({
  version: z.union([z.literal(1), z.literal(2)]),
  words: z.array(word),
  passages: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      content: z.string(),
      createdAt: z.number(),
      feastProgress:feastProgressSchema.optional(),
    }).refine(p=>!p.feastProgress||!!validFeastProgress(p.content,p.feastProgress),"Passage typing progress does not match its original source."),
  ),
  petStats: stats,
  reviewEvents: z
    .array(
      z.object({
        id: z.string(),
        wordId: z.string(),
        mode: z.enum(["cloze", "rewrite", "replace", "type"]),
        contextId: z.string().optional(),
        contextSentence: z.string().optional(),
        meaningPreserved: z.boolean().optional(),
        outcome: z.enum(["remembered", "hinted", "forgotten", "practice"]),
        answer: z.string(),
        timestamp: z.number(),
        grammarCorrection: z.string().nullable().optional(),
        rewriteFeedback: z.union([scoredRewriteSchema,rewriteAchievementSchema,evaluationSchema]).optional(),
        remixPractice: remixPracticeSchema.optional(),
        reviewPhase: z.enum(["form", "meaning"]).optional(),
        expressionPractice:expressionPracticeSchema.optional(),
        practiceSource: z.literal("clinic").optional(),
        studioPractice: z.object({kind:z.literal("word"),steps:z.array(z.enum(["COPY","LISTEN","TRANSLATE","CLOZE"]))}).optional(),
        sentenceEvidence: z
          .object({
            referenceViews: z.number().int().nonnegative().optional(),
            typedSentence: z.string().optional(),
            sentenceTypingCompleted: z.boolean().optional(),
            visibleAnchors: z.array(z.string()).optional(),
            hintedWordIds: z.array(z.string()).optional(),
          })
          .optional(),
        recallEvidence: z
          .object({
            eventId: z.string(),
            itemId: z.string(),
            timestamp: z.number(),
            source: z.enum(["companion", "remix"]),
            outcome: z.enum([
              "recalled",
              "self_corrected",
              "struggled",
              "unreviewed",
            ]),
            sessionId: z.string(),
            segmentId: z.string(),
            contextId: z.string().optional(),
            packId: z.string().optional(),
          })
          .optional(),
      }),
    )
    .default([]),
  learningEvents: z
    .array(
      z.object({
        id: z.string(),
        type: z.enum([
          "CAPTURED",
          "UNCAPTURED",
          "FED",
          "REVIEWED",
          "REWRITTEN",
          "ERROR_OBSERVED",
          "PRACTICE_COMPLETED",
          "PET_INTERACTED",
        ]),
        timestamp: z.number(),
        wordId: z.string().optional(),
        sessionId: z.string().optional(),
        metadata: z
          .record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()]))
          .optional(),
      }),
    )
    .default([]),
});
export interface Backup {
  version: 1 | 2;
  words: CapturedWord[];
  passages: Passage[];
  petStats: PetStats;
  reviewEvents: ReviewEvent[];
  learningEvents: LearningEvent[];
}
export function parseBackup(text: string): Backup {
  const data = schema.parse(JSON.parse(text));
  if (new Set(data.words.map((w) => w.id)).size !== data.words.length)
    throw new Error("The backup contains duplicate record identifiers.");
  return data as Backup;
}
