import { tUi } from "../services/interfaceLanguage";
import React, { useState } from "react";
import type {
  CapturedWord,
  LearningEvent,
  ReviewEvent,
  Passage,
} from "../types";
import { contextsOf } from "../services/learning";
import { contextWasFed } from "../services/contextFeeding";
import { reviewScheduler } from "../services/reviewScheduler";
import InsightPanel from "./InsightPanel";
export default function LearningLibrary({
  words,
  events,
  reviews,
  onStudio,
  onManageMaterials,
}: {
  onManageMaterials?: () => void;
  words: CapturedWord[];
  events: LearningEvent[];
  reviews: ReviewEvent[];
  onStudio: (
    sentence?: string,
    word?: CapturedWord,
    kind?: "WORD" | "SENTENCE" | "RECALL",
  ) => void;
}) {
  const [tab, setTab] = useState("Learned Words"),
    [selected, setSelected] = useState<{
      word: CapturedWord;
      sentence: string;
    }>();
  const learned = words.filter(
    (w) =>
      w.isReviewed ||
      w.fedAt ||
      events.some((e) => e.type === "FED" && e.wordId === w.id),
  );
  const studied = words.flatMap((word) =>
    contextsOf(word)
      .filter((c) => contextWasFed(word, c, events))
      .map((context) => ({ word, context })),
  );
  const history = reviews.filter((r) => r.answer.trim());
  const clinic = (() => {
    try {
      return JSON.parse(
        localStorage.getItem("lexipet_clinic_session") || "null",
      );
    } catch {
      return null;
    }
  })();
  return (
    <section className="space-y-4" aria-label={tUi("Learning Library")} data-ui-role={"Learning Library"}>
      <div className="flex gap-3 flex-wrap items-center">
        <p className="text-sm text-slate-500"> {tUi("Actually studied contexts and saved learning history. Collect original material in Forage; practise independently in Studio.")} </p>
        {onManageMaterials && (
          <button className="candy-button" onClick={onManageMaterials}> {tUi("Manage source contexts")} </button>
        )}
      </div>
      <nav className="flex gap-2 flex-wrap">
        {["Learned Words", "Studied Contexts", "Practice History"].map((t) => (
          <button
            className="candy-button"
            aria-pressed={tab === t}
            key={t}
            onClick={() => setTab(t)}
          >
            {tUi(t)}
          </button>
        ))}
      </nav>
      {tab === "Learned Words" &&
        learned.map((w) => (
          <article key={w.id} className="candy-card flex justify-between gap-3">
            <button
              className="font-bold underline"
              onClick={() =>
                setSelected({ word: w, sentence: w.contextSentence })
              }
            >
              {w.word}
            </button>
            <span className="text-xs text-slate-500"> {tUi("Next review ·")}{" "}
              {new Date(reviewScheduler.getNextReview(w)).toLocaleDateString()}{" "}
              ·{" "}
              {
                reviews.filter(
                  (r) =>
                    r.wordId === w.id &&
                    r.recallEvidence &&
                    r.recallEvidence.outcome !== "unreviewed",
                ).length
              }{" "} {tUi("recall records")} </span>
            <button
              className="text-sm"
              onClick={() => onStudio(undefined, w, "WORD")}
            > {tUi("Studio Words")} </button>
          </article>
        ))}
      {tab === "Studied Contexts" &&
        studied.map(({ word, context }) => (
          <article key={word.id + context.id} className="candy-card space-y-2">
            <button
              className="text-left"
              onClick={() => setSelected({ word, sentence: context.sentence })}
            >
              {context.sentence}
            </button>
            <p className="text-xs text-slate-400">
              {context.sourceTitle || tUi("Original context")}
            </p>
            <button
              className="text-sm underline"
              onClick={() => onStudio(context.sentence, word, "RECALL")}
            > {tUi("Studio Rewrite")} </button>
          </article>
        ))}
      {tab === "Practice History" && (
        <>
          {history.map((r) => (
            <article key={r.id} className="candy-card space-y-2">
              <p className="text-xs text-slate-400">
                {r.practiceSource === "clinic"
                  ? tUi("Writing Clinic")
                  : r.remixPractice
                    ? tUi("AI-generated Remix")
                    : r.reviewPhase === "meaning"
                      ? (r.expressionPractice ? `${r.expressionPractice.mode[0].toUpperCase()+r.expressionPractice.mode.slice(1)} · Meaning & Expression` : tUi("Meaning in Context"))
                      : r.recallEvidence
                        ? tUi("Word Recall")
                        : tUi("Saved practice")}{" "}
                · {new Date(r.timestamp).toLocaleString()}
              </p>
              <p>{r.contextSentence}</p>
              <p className="whitespace-pre-wrap">{r.answer}</p>
            </article>
          ))}
          {clinic && (
            <article className="candy-card">
              <h4 className="font-semibold"> {tUi("Writing Clinic ·")}{" "}
                {clinic.stage === "FINISHED"
                  ? "saved work"
                  : "current draft (unfinished)"}
              </h4>
              {Object.values(clinic.rephraseInputs || {}).map(
                (text: any, i) => (
                  <p key={i}>{text}</p>
                ),
              )}
              <p>{clinic.reconstructInput}</p>
              <p>{clinic.applicationInput}</p>
            </article>
          )}
        </>
      )}
      {((tab === "Learned Words" && !learned.length) ||
        (tab === "Studied Contexts" && !studied.length) ||
        (tab === "Practice History" && !history.length && !clinic)) && (
        <p className="text-slate-500"> {tUi("No learned material here yet. Your original collections stay in Forage / Archive.")} </p>
      )}
      {selected && (
        <div
          role="dialog"
          aria-label={tUi("Library Insight")}
          className="fixed inset-0 z-[100] bg-slate-900/20 p-5 flex items-center justify-center"
        >
          <div className="bg-white rounded-3xl max-h-[85vh] overflow-auto p-5 max-w-2xl w-full">
            <button
              className="candy-button float-right"
              onClick={() => setSelected(undefined)}
            > {tUi("Close Insight")} </button>
            <InsightPanel
              word={selected.word.word}
              sentence={selected.sentence}
              initial={selected.word.analysis}
              savedContexts={selected.word.contexts}
            />
          </div>
        </div>
      )}
    </section>
  );
}
