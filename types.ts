import type { RewriteAssessment as RewriteEvaluation } from "./services/rewriteAchievement";
import type { LexicalEntry, ContextExplanation } from "./services/lexical";
import type {
  SchedulerState,
  RecallEvidence,
} from "./services/reviewScheduler";
export interface WordAnalysis {
  lexical?: LexicalEntry;
  contextExplanation?: ContextExplanation;
  originExplanation?: string;
  word: string;
  definition: string;
  phonetic: string;
  morphology: string;
  usageNuance: string;
  relatedWords: string[];
  exampleSentence: string;
  synonyms: string[];
  antonyms: string[];
  collocations?: string[];
  sources?: Array<{ name: string; url: string; license?: string }>;
  generatedAt?: number;
  aiExplained?: boolean;
  englishDefinition?: string;
}

export interface ErrorRecord {
  practiceId?: string;
  inputCondition?: "copy" | "hidden" | "reencoding";
  id?: string;
  targetWord: string;
  targetChar: string;
  userTyped: string;
  timestamp: number;
  category?: ErrorCategory;
  operation?: ErrorOperation;
  mode?:
    | "quick-feeding"
    | "full-sentence"
    | "cloze"
    | "rewrite"
    | "replace"
    | "type"
    | "free-practice";
  position?: number;
  wordId?: string;
  context?: string;
  corrected?: boolean;
  note?: string;
}

export type ErrorCategory =
  "mechanical" | "orthographic" | "memory" | "grammar" | "semantic";

export type ErrorOperation =
  | "substitution"
  | "omission"
  | "insertion"
  | "transposition"
  | "recall"
  | "rule"
  | "meaning";

export interface CapturedWord {
  remixDeferral?: {
    practiceId: string;
    sessionId: string;
    until: number;
    appliedAt: number;
    schedulerKey: string;
  };
  scheduler?: SchedulerState;
  id: string;
  word: string;
  contextSentence: string;
  notes?: string;
  notesUpdatedAt?: number;
  sourceKind?: "web" | "manual" | "word-only" | "generated";
  definition: string;
  analysis: WordAnalysis;
  capturedAt: number;
  isReviewed: boolean;
  reviewedAt?: number;
  learningState?: LearningState;
  fedAt?: number;
  originalForm?: string;
  source?: "reader" | "eudic" | "extension";
  externalId?: string;
  sourceUrl?: string;
  sourceTitle?: string;
  contextTranslation?: string;
  firstCollectedAt?: number;
  lastEncounteredAt?: number;
  encounterCount?: number;
  contexts?: CapturedContext[];
  review?: {
    dueAt: number;
    intervalDays: number;
    repetitions: number;
    lapses: number;
  };
}

export interface CapturedContext {
  updatedAt?: number;
  notes?: string;
  sourceKind?: "web" | "manual" | "word-only" | "generated";
  fedAt?: number;
  id: string;
  sentence: string;
  sourceTitle?: string;
  sourceUrl?: string;
  collectedAt: number;
  externalId?: string;
  practiceCount?: number;
  lastPracticedAt?: number;
  analysis?: WordAnalysis;
}

export type LearningState = "foraged" | "fed" | "reviewing" | "archived";

export interface LearningEvent {
  id: string;
  type:
    | "CAPTURED"
    | "UNCAPTURED"
    | "FED"
    | "REVIEWED"
    | "REWRITTEN"
    | "ERROR_OBSERVED"
    | "PRACTICE_COMPLETED"
    | "PET_INTERACTED";
  timestamp: number;
  wordId?: string;
  sessionId?: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface ReviewEvent {
  studioPractice?: { kind: "word"; steps: ("COPY" | "LISTEN" | "TRANSLATE" | "CLOZE")[] };
  expressionPractice?: import("zod").infer<typeof import("./services/twoRoundReview").expressionPracticeSchema>;
  reviewPhase?: "form" | "meaning";
  practiceSource?: "clinic";
  sentenceEvidence?: {
    referenceViews?: number;
    typedSentence?: string;
    sentenceTypingCompleted?: boolean;
    visibleAnchors?: string[];
    hintedWordIds?: string[];
  };
  remixPractice?: import("./services/remixPractice").RemixPracticeEvidence;
  recallEvidence?: RecallEvidence;
  id: string;
  wordId: string;
  mode: "cloze" | "rewrite" | "replace" | "type";
  contextId?: string;
  contextSentence?: string;
  outcome: "remembered" | "hinted" | "forgotten" | "practice";
  answer: string;
  timestamp: number;
  grammarCorrection?: string | null;
  meaningPreserved?: boolean;
  rewriteFeedback?: RewriteEvaluation;
}

export interface Passage {
  id: string;
  title: string;
  content: string;
  createdAt: number;
  feastProgress?: import("./services/grandFeast").FeastProgress;
}

export enum PetState {
  HAPPY = "HAPPY",
  BLOATED = "BLOATED",
  HUNGRY = "HUNGRY",
  LONELY = "LONELY",
  SICK = "SICK",
  SLEEPING = "SLEEPING",
  PLAYING = "PLAYING",
}

export interface PetStats {
  digestionTraining?: import("./services/digestionTasks").DigestionTraining;
  typingAttempts?: import("./services/typingEvidence").TypingAttempt[];
  petFacts?: import("./services/petStateEngine").PetFacts;
  level: number;
  exp: number;
  nextLevelExp: number;
  hunger: number;
  happiness: number;
  digestion: number; // 0 (Healthy) to 100 (Bloated) - Short Term
  vitality: number; // 0 (Weak) to 100 (Robust) - Long Term Health
  lastFedAt: number;
  lastInteractionAt: number;
  lastDetoxAt: number; // Support health buffer
  lastUpdatedAt?: number;
  state: PetState;
  name: string;
  errorRecords: ErrorRecord[];
  focusWords: string[]; // List of word strings marked for Focus Vocabulary
}

export type AppMode =
  | "READER"
  | "FEEDING"
  | "DAILY_REVIEW"
  | "EXERCISE"
  | "ARCHIVE"
  | "WRITING_CLINIC"
  | "SETTINGS";
