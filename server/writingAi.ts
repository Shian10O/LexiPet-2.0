// Type-only compatibility for the original learning UI.
import type { EvaluationContext, RewriteJudgement } from "../services/rewriteEvaluation";
export interface LabeledSentence {
  paragraphRole?:string;
  original: string;
  label: string;
  keywords: string[];
}
export interface RephraseEvaluation {
  grammarCorrection: string | null;
  diversityScore: number;
  advancedExamples: string[];
}
export interface ReconstructionEvaluation {
  score: number;
  feedback: string;
}
export interface FinalEvaluation {
  logicScore: number;
  languageScore: number;
  feedback: string;
}
