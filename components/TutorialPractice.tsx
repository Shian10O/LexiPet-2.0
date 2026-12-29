import React from "react";
import { getInterfaceLanguage, tUi } from "../services/interfaceLanguage";
import {
  sampleSentence,
  sampleRewrite,
  type TutorialStage,
} from "../services/tutorial";
import { ReadingText } from "./Reader";
import LexicalCard from "./LexicalCard";
import WordAnalysisModal from "./WordAnalysisModal";
import PublicInsightActions from "./PublicInsightActions";
import LetterWordInput from "./LetterWordInput";
import InlineTyping from "./InlineTyping";
import KeywordSentence from "./KeywordSentence";
import { sentenceTokens } from "../services/sentencePractice";
import ClinicMetricBars from "./ClinicMetricBars";
import type { WritingFeedbackDocument } from "../services/scoredWritingFeedback";
const en = () => getInterfaceLanguage() === "en";
export type TutorialPracticeState = {
  word: string;
  typed: string;
  anchors: number[];
  draft: string;
  example: string;
  insight: string;
  wordOpened: boolean;
  feedback: boolean;
  saved: boolean;
};
export const emptyTutorialPractice = (): TutorialPracticeState => ({
  word: "",
  typed: "",
  anchors: [],
  draft: "",
  example: "",
  insight: "",
  wordOpened: false,
  feedback: false,
  saved: false,
});
export function TutorialReading({
  state,
  stage,
  onChange,
  onInsight,
}: {
  state: TutorialPracticeState;
  stage: TutorialStage;
  onChange: (patch: Partial<TutorialPracticeState>) => void;
  onInsight: () => void;
}) {
  return (
    <div className="space-y-5">
      <div
        data-tutorial-target={!state.wordOpened ? "read" : undefined}
        data-tutorial-controls={stage === "read" || undefined}
        className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100"
      >
        <h2 className="text-xl font-bold text-indigo-900 mb-4">
          {en() ? "A morning by the river" : "河边的清晨"}
        </h2>
        <div
          className="leading-loose text-xl text-slate-700"
          data-tutorial-reading
        >
          <ReadingText
            sentences={[sampleSentence]}
            onWordClick={(word) => {
              if (word === "lingered") onChange({ wordOpened: true });
            }}
          />
        </div>
        <p className="mt-3 text-xs text-slate-500">
          {en()
            ? "Tutorial sample · nothing is collected"
            : "教学示例 · 不会收藏任何资料"}
        </p>
      </div>
      {state.wordOpened && ["insight", "insight-result"].includes(stage) && (
        <WordAnalysisModal mode="HINT" onClose={() => onChange({wordOpened: false})}
          analysis={{word:"lingered",definition:"to stay somewhere longer because you want to",phonetic:"/ˈlɪŋɡə/",morphology:"",usageNuance:"",relatedWords:[],exampleSentence:sampleSentence,synonyms:[],antonyms:[]}}
          previewContent={<div className="space-y-4">
            <LexicalCard preview entry={{language:"en",word:"lingered",lemma:"linger",senses:[{pos:"verb",definition:"to stay somewhere longer because you want to"}],ipa:"/ˈlɪŋɡə/",chineseDefinition:"逗留，流连",sources:[],origins:[],originStatus:"offline"}} />
            <blockquote className="rounded-xl bg-slate-50 p-3 text-sm">{sampleSentence}</blockquote>
            <PublicInsightActions selection="lingered" sentence={sampleSentence} tutorial={{text:state.insight,onRun:onInsight}} />
          </div>}
        />
      )}
    </div>
  );
}
export function TutorialFeeding({
  state,
  stage,
  onChange,
  onFeedback,
  onSkipTyping,
  onSave,
}: {
  state: TutorialPracticeState;
  stage: TutorialStage;
  onChange: (patch: Partial<TutorialPracticeState>) => void;
  onFeedback: () => void;
  onSave: () => void;
  onSkipTyping: () => void;
}) {
  const feedback: WritingFeedbackDocument = {
    schemaVersion: "clinic-feedback-v2",
    rubricVersion: "clinic-rubric-v2",
    taskType: "sentence",
    language: en() ? "en" : "zh-CN",
    metrics: [
      {
        id: "effective_rephrasing",
        score: 90,
        status: "assessed",
        evidence: en()
          ? "The rewrite leads with the birds drawing Maya’s attention and moves the cold to the end."
          : "改写先交代鸟儿吸引 Maya，再把寒冷移到句尾，结构有明显变化。",
      },
      {
        id: "meaning_preservation",
        score: 100,
        status: "assessed",
        evidence: en()
          ? "Maya stays by the river to watch birds despite the cold."
          : "保留了天冷、留在河边和观鸟这几层原意。",
      },
      {
        id: "language_accuracy",
        score: 100,
        status: "assessed",
        evidence: en()
          ? "Despite correctly introduces a noun phrase."
          : "despite 后接名词短语，语法正确。",
      },
      {
        id: "contextual_appropriateness",
        score: 90,
        status: "assessed",
        evidence: en()
          ? "The calm, descriptive style fits this reading passage."
          : "平实的描述语气符合这段阅读材料。",
      },
    ],
    corrections: [],
    improvements: [],
    referenceRewrite: sampleRewrite,
    transferTip: null,
  };
  const isRewrite = ["rewrite", "feedback", "feedback-result", "save"].includes(stage);
  return (
    <section
      className="rounded-3xl border border-slate-200 bg-white p-5 space-y-5"
      aria-label={en() ? "Feeding tutorial practice" : "投喂教学练习"}
    >
      <header>
        <h2 className="text-xl font-semibold">
          {tUi("Feed one real sentence")}
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          {en()
            ? "Tutorial sample · no learning records or rewards"
            : "教学示例 · 不产生学习记录或奖励"}
        </p>
      </header>
      {stage === "words" && (
        <div
          data-tutorial-target="words"
          data-tutorial-controls
          className="text-2xl leading-loose p-3"
        >
          Although the morning was cold, Maya{" "}
          <LetterWordInput
            id="tutorial"
            answer="lingered"
            value={state.word}
            resolved={state.word === "lingered"}
            onChange={(word) => onChange({ word })}
            onSubmit={() => {}}
            inputRef={() => {}}
            inlineHelp={false}
          />{" "}
          by the river to watch the birds.
        </div>
      )}
      {stage === "sentence" && (
        <div data-tutorial-target="sentence" data-tutorial-controls>
          <InlineTyping
            preview
            onWordClick={(position) => {
              const token = sentenceTokens(sampleSentence).find(
                (t) =>
                  position >= t.position &&
                  position < t.position + t.text.length,
              );
              if (token) {
                onChange({ anchors: [token.id] });
                onSkipTyping();
              }
            }}
            text={sampleSentence}
            value={state.typed}
            onChange={(typed) => onChange({ typed })}
            onComplete={() => {}}
          />
        </div>
      )}
      {stage === "keywords" && (
        <div
          data-tutorial-target="keywords"
          data-tutorial-controls
          className="text-2xl leading-loose"
        >
          <KeywordSentence
            sentence={sampleSentence}
            anchors={state.anchors}
            mode="select"
            onToggle={(id) =>
              onChange({
                anchors: state.anchors.includes(id)
                  ? state.anchors.filter((x) => x !== id)
                  : [...state.anchors, id],
              })
            }
          />
        </div>
      )}
      {isRewrite && (
        <>
          <div className="text-xl leading-loose">
            <KeywordSentence
              sentence={sampleSentence}
              anchors={state.anchors}
              mode="masked"
            />
          </div>
          <div
            data-tutorial-target="rewrite"
            data-tutorial-controls={stage === "rewrite" || undefined}
          >
            <label
              className="block text-sm font-semibold mb-2"
              htmlFor="tutorial-rewrite"
            >
              {tUi("Your rewrite")}
            </label>
            <textarea
              id="tutorial-rewrite"
              value={state.draft}
              onChange={(e) => onChange({ draft: e.target.value })}
              placeholder={tUi("Rewrite this sentence in your own words…")}
              className="w-full min-h-28 rounded-2xl border bg-white p-4"
            />
            {state.example && (
              <div className="mt-3 rounded-xl bg-indigo-50 p-4">
                <p className="text-xs text-slate-500 mb-2">
                  {en()
                    ? "One possible rewrite · your text is kept above"
                    : "一种改写范例 · 你的输入保留在上方"}
                </p>
                <p data-tutorial-example>{state.example}</p>
              </div>
            )}
          </div>
          <div
            data-tutorial-target={stage === "feedback-result" ? "feedback-result" : undefined}
            data-tutorial-controls={stage === "feedback" || stage === "feedback-result" || undefined}
          >
            <button data-tutorial-target="feedback" className="candy-button" type="button" onClick={onFeedback}>
              {tUi("Optional AI Feedback")}
            </button>
            {state.feedback && (
              <section
                className="mt-4 space-y-3"
                aria-label={en() ? "Tutorial feedback sample" : "教学反馈示例"}
              >
                <p className="text-xs text-slate-500">
                  {en()
                    ? "Prepared feedback for the sample rewrite only"
                    : "仅针对预设改写的教学反馈"}
                </p>
                <ClinicMetricBars
                  document={feedback}
                  labels={{ meaning_preservation: en() ? "Meaning" : "原意保留" }}
                />
                <section className="mt-4 rounded-xl bg-indigo-50 p-4">
                  <h4>{en() ? "Refine the meaning" : "让原意更准确"}</h4>
                  <p>
                    {en()
                      ? "Chose to stay makes Maya’s decision explicit. Keep by the river and the morning chill so the place and contrast remain clear."
                      : "chose to stay 突出了 Maya 主动留下的选择。保留河边和清晨的寒意，地点与转折就更完整。"}
                  </p>
                </section>
                <section className="rounded-xl bg-emerald-50 p-4">
                  <h4>{en() ? "Stretch your expression" : "表达再提升"}</h4>
                  <p>
                    {en()
                      ? "Drawn by the birds, Maya lingered beside the river despite the morning chill. This connects her reason and her action."
                      : "Drawn by the birds, Maya lingered beside the river despite the morning chill. 把原因与行动自然地连接起来。"}
                  </p>
                </section>
              </section>
            )}
          </div>
          {stage === "save" && <div
            data-tutorial-controls
          >
            <button
              className="candy-button"
              type="button"
              data-tutorial-target="save"
              onClick={onSave}
            >
              {tUi("Save & Continue")}
            </button>
            {state.saved && (
              <p role="status" className="mt-3 rounded-xl bg-slate-100 p-3">
                {en()
                  ? "Sample complete. Your real learning data has not changed."
                  : "示例完成。真实学习数据没有改变。"}
              </p>
            )}
          </div>}
        </>
      )}
    </section>
  );
}
