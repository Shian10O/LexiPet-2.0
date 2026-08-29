
export interface WordAnalysis {
  word: string;
  definition: string;
  phonetic: string;
  morphology: string;
  usageNuance: string;
  relatedWords: string[]; 
  exampleSentence: string;
  synonyms: string[];
  antonyms: string[];
}

export interface ErrorRecord {
  targetWord: string;
  targetChar: string;
  userTyped: string;
  timestamp: number;
}

export interface CapturedWord {
  id: string;
  word: string;
  contextSentence: string;
  definition: string;
  analysis: WordAnalysis;
  capturedAt: number;
  isReviewed: boolean;
  reviewedAt?: number;
}

export interface Passage {
  id: string;
  title: string;
  content: string;
  createdAt: number;
}

export enum PetState {
  HAPPY = 'HAPPY',
  BLOATED = 'BLOATED',
  HUNGRY = 'HUNGRY',
  LONELY = 'LONELY',
  SICK = 'SICK',
  SLEEPING = 'SLEEPING',
  PLAYING = 'PLAYING'
}

export interface PetStats {
  level: number;
  exp: number;
  nextLevelExp: number;
  hunger: number;
  happiness: number;
  digestion: number; // 0 (Healthy) to 100 (Bloated) - Short Term
  vitality: number;  // 0 (Weak) to 100 (Robust) - Long Term Health
  lastFedAt: number;
  lastInteractionAt: number;
  lastDetoxAt: number; // Support health buffer
  state: PetState;
  name: string;
  errorRecords: ErrorRecord[];
  focusWords: string[]; // List of word strings marked for Focus Vocabulary
}

export type AppMode = 'READER' | 'FEEDING' | 'EXERCISE' | 'ARCHIVE' | 'WRITING_CLINIC';
