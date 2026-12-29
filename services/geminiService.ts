import { writingRequest } from "./writingRequest";
// Compatibility facade: existing components keep their imports while responsibilities are separated.
import { companionSignal } from "./companionInteraction";
export { quickLookup, analyzeWord } from "./dictionary";
export { analyzeMorphology, generateContextDrill } from "./drills";
export type { MorphologyOption } from "./drills";
export type {
  LabeledSentence,
  RephraseEvaluation,
  ReconstructionEvaluation,
  FinalEvaluation,
} from "../server/writingAi";

export const checkQuotaStatus = () => false;
export const stopAllAudio = () => window.speechSynthesis?.cancel();
export const speakText = (text: string) => {
  stopAllAudio();
  if (!window.speechSynthesis) return;
  const voice = new SpeechSynthesisUtterance(text);
  voice.lang = "en-US";
  voice.rate = 0.9;
  window.speechSynthesis.speak(voice);
};
export const generatePassageTitle = async (text: string) =>
  text.trim().split(/\s+/).slice(0, 7).join(" ").slice(0, 80) ||
  "Untitled Passage";

async function writing<T>(action: string, args: unknown[], entry?: string): Promise<T> {
  companionSignal({ type: "ai_started" });
  try {
    return await writingRequest<T>(action, args, 70000, entry);
  } finally {
    companionSignal({ type: "ai_finished" });
  }
}
export const checkPassageLogic = (text: string) =>
  writing<{ isLogical: boolean; reason: string }>("checkPassageLogic", [text]);
export const deconstructPassage = (text: string) =>
  writing<import("../server/writingAi").LabeledSentence[]>(
    "deconstructPassage",
    [text],
  );
export const evaluateRephrase = (original: string, answer: string) =>
  writing<import("../server/writingAi").RephraseEvaluation>(
    "evaluateRephrase",
    [original, answer],
  );
export const evaluateReconstruction = (original: string, answer: string) =>
  writing<import("../server/writingAi").ReconstructionEvaluation>(
    "evaluateReconstruction",
    [original, answer],
  );
export const generateApplicationPrompt = (original: string, labels: string[]) =>
  writing<string>("generateApplicationPrompt", [original, labels]);
export const evaluateApplication = (
  prompt: string,
  answer: string,
  labels: string[],
) =>
  writing<import("../server/writingAi").FinalEvaluation>(
    "evaluateApplication",
    [prompt, answer, labels],
  );
export interface SubstitutionFeedback {
  grammarCorrection: string | null;
  meaningPreserved: boolean;
  feedback: string;
  targetAvoided?: boolean;
}
export type SentenceFeedback = import("./rewriteAchievement").RewriteAssessment;
export type { RewriteEvaluation } from "./rewriteEvaluation";
export const evaluateSentence = (
  original: string,
  answer: string,
  keywords: string[],
  entry?: string,
) =>
  writing<import("./rewriteAchievement").RewriteAssessment>("evaluateSentence", [
    original,
    answer,
    keywords,
  ], entry);

export const evaluateSubstitution = (
  original: string,
  answer: string,
  target: string,
) =>
  writing<SubstitutionFeedback>("evaluateSubstitution", [
    original,
    answer,
    target,
  ]);
