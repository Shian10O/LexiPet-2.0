import {tUi} from "../services/interfaceLanguage";
import {contextsOf} from "../services/learning";
import {FEEDING_RECOMMENDATION_DAYS} from "../services/contextFeeding";
import type { TypingProgress } from "../services/typingGuidance";
import React, { useEffect, useState } from "react";
import {
  CapturedWord,
  PetStats,
  Passage,
  ErrorRecord,
  WordAnalysis,
} from "../types";
import { SentenceFeedback } from "../services/geminiService";
import FeedingFlow from "./FeedingFlow";
import type { SentencePracticeResult } from "./SentencePracticeFlow";
import GrandFeast from "./GrandFeast";
import type {FeastProgress} from "../services/grandFeast";
import DigestionPractice from "./DigestionPractice";
import { DeleteContext } from "./DeleteContextButton";
interface Props {
  onRestPractice?: (kind:"SENTENCE"|"RECALL")=>void;
  onDigestionTrainingProgress?:(state:import("../services/digestionTasks").DigestionTraining)=>void;
  onCompanionSceneChange?: (scene: "feeding" | "digestion") => void;
  requestedTab?: "FEEDING" | "DIGESTION";
  navigationKey?: number;
  onDeleteContext: DeleteContext;
  onKeyboardVisibility: (visible: boolean) => void;
  onCompleteFeeding: (
    ids: string[],
    contexts: Record<string, string>,
    rewrite: string,
    feedback?: SentenceFeedback,
    details?: SentencePracticeResult,
  ) => void;
  onSaveInsight: (
    wordId: string,
    contextId: string | undefined,
    analysis: WordAnalysis,
  ) => void;
  unreviewedWords: CapturedWord[];
  storedWords?: CapturedWord[];
  activePassage: Passage | null;
  petStats: PetStats;
  onFinishReview: (
    wordIds: string[],
    isFeast?: boolean,
    contextId?: string,
  ) => void;
  onCaptureWord: (word: CapturedWord) => void;
  capturedWordList: CapturedWord[];
  onProgress: TypingProgress;
  onError: (error: ErrorRecord) => void;
  onReviewNow: (word: CapturedWord) => void;
  onPracticeError: (word: CapturedWord) => void;
  onCompleteFeast: () => void;
  onSaveFeast:(progress:FeastProgress)=>void;
  onGymGo: (tab?: "MUSCLE_MEMORY") => void;
  onDetoxComplete: (recovery: number, errorKeys?: string[]) => void;
  sessionErrors: ErrorRecord[];
  learningErrors: ErrorRecord[];
}

const FeedingDigestion: React.FC<Props> = (props) => {
  const [includeOlder, setIncludeOlder] = useState(false);
  const activeTab = props.requestedTab || "FEEDING";
  const olderWords=(props.storedWords || props.unreviewedWords).flatMap(word=>{
    const contexts=contextsOf(word).filter(c=>Date.now()-c.collectedAt>FEEDING_RECOMMENDATION_DAYS*86400000);
    return contexts.length?[{...word,contexts}]:[];
  });
  const olderCount=olderWords.reduce((n,w)=>n+contextsOf(w).length,0);
  useEffect(() => {
    props.onKeyboardVisibility(true);
    props.onCompanionSceneChange?.(
      activeTab === "DIGESTION" ? "digestion" : "feeding",
    );
  }, [
    activeTab,
    props.activePassage,
    props.onKeyboardVisibility,
    props.onCompanionSceneChange,
  ]);
  return (
    <div className="max-w-5xl mx-auto">
      {activeTab === "DIGESTION" ? (
        <DigestionPractice
          key={props.navigationKey}
          onRestPractice={()=>props.onRestPractice?.("SENTENCE")}
          resolvedKeys={props.petStats.petFacts?.resolvedErrorKeys}
          trainingProgress={props.petStats.digestionTraining} onTrainingProgress={props.onDigestionTrainingProgress}
          errors={props.learningErrors}
          attempts={props.petStats.typingAttempts}
          onTypingErrors={(errors) => errors.forEach(props.onError)}
          words={props.capturedWordList}
          onComplete={props.onDetoxComplete}
          onPracticeWord={props.onPracticeError}
          onProgress={props.onProgress}
        />
      ) : props.activePassage ? (
        <GrandFeast key={props.activePassage.id} passage={props.activePassage} onSave={props.onSaveFeast} onProgress={props.onProgress} onLeave={props.onCompleteFeast} onStudio={()=>props.onRestPractice?.("RECALL")} />
      ) : (
        <div className="space-y-3">
          <button
            type="button"
            className="text-xs text-slate-500 underline"
            aria-pressed={includeOlder}
            onClick={() => setIncludeOlder((v) => !v)}
          >
            {includeOlder
              ? tUi("Recent three-day recommendations")
              : tUi("Browse older stored contexts ({count})",{count:olderCount})}
          </button>
          {includeOlder && <p className="text-xs text-slate-500" role="status">{olderCount ? tUi("{count} unlearned contexts collected more than 3 days ago.",{count:olderCount}) : tUi("No older unlearned contexts. Recent sentences are in the three-day recommendations.")}</p>}
          <FeedingFlow key={includeOlder ? "older" : "recent"}
            onRestPractice={()=>props.onRestPractice?.("RECALL")}
            onDeleteContext={props.onDeleteContext}
            words={
              includeOlder
                ? olderWords
                : props.unreviewedWords
            }
            onComplete={props.onCompleteFeeding}
            onSaveInsight={props.onSaveInsight}
            onError={props.onError}
            onProgress={props.onProgress}
          />
        </div>
      )}
    </div>
  );
};
export default FeedingDigestion;
