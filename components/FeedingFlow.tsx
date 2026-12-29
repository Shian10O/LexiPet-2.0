import { tUi } from "../services/interfaceLanguage";
import type { TypingProgress } from "../services/typingGuidance";
import React, { useState } from "react";
import { CapturedWord, ErrorRecord, WordAnalysis } from "../types";
import LearningPetStage from "./LearningPetStage";
import {feedingRangeFinished,type LearningCompletion} from "../services/learningCompletion";
import { feedingPrompt } from "../services/feeding";
import { SentenceFeedback } from "../services/geminiService";
import SentencePracticeFlow, {
  type SentencePracticeResult,
} from "./SentencePracticeFlow";
import { DeleteContext } from "./DeleteContextButton";

interface Props {
  key?: string;
  onRestPractice?:()=>void;
  onDeleteContext: DeleteContext;
  words: CapturedWord[];
  onComplete: (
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
  onError: (error: ErrorRecord) => void;
  onProgress?: TypingProgress;
}
export default function FeedingFlow(props: Props) {
  const [completion,setCompletion]=useState<LearningCompletion>();
  const [savedBites]=useState(()=>new Set<string>());
  const [savedWords]=useState(()=>new Set<string>());
  const [choice, setChoice] = useState<{ wordId: string; contextId: string }>();
  const prompt = feedingPrompt(
    props.words,
    choice?.wordId === props.words[0]?.id ? choice?.contextId : undefined,
  );
  if (!prompt)
    return <LearningPetStage kind="feeding" completion={completion} onStudio={()=>props.onRestPractice?.()} />;
  return (
    <SentencePracticeFlow
      acceptWordAttempts
      onDeleteContext={props.onDeleteContext}
      key={prompt.key}
      prompt={prompt}
      draftScope="feeding"
      title={tUi("Feed one real sentence")}
      onChooseContext={(contextId) =>
        setChoice({ wordId: props.words[0].id, contextId })
      }
      onSaveInsight={props.onSaveInsight}
      onError={props.onError}
      onProgress={props.onProgress}
      onComplete={(result) => {
        props.onComplete(
          prompt.members.map((member) => member.word.id),
          Object.fromEntries(
            prompt.members
              .filter((member) => member.contextId)
              .map((member) => [member.word.id, member.contextId!]),
          ),
          result.rewrite,
          result.feedback,
          result,
        );
        savedBites.add(prompt.key);prompt.members.forEach(m=>savedWords.add(m.word.id));
        if(feedingRangeFinished(props.words,prompt.members))setCompletion({id:"feeding-set:"+result.practiceId,kind:"feeding",sentences:savedBites.size,words:savedWords.size});
      }}
    />
  );
}
