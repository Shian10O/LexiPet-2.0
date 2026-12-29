import { tUi } from "../services/interfaceLanguage";
import React, { useState } from "react";
import InsightPanel from "./InsightPanel";
import InsightPortal from "./InsightPortal";
import type { ContextManagement } from "./SavedContexts";
import type { CapturedContext, WordAnalysis } from "../types";

interface Props {
  previewContent?: React.ReactNode;
  key?: string;
  analysis: WordAnalysis;
  onClose: () => void;
  onCapture?: (analysis: WordAnalysis) => void;
  onReview?: () => void;
  mode: "FORAGE" | "HINT" | "COLLECTION";
  isAlreadyCaptured?: boolean;
  contextSentence?: string;
  sourceTitle?: string;
  sourceUrl?: string;
  collectedAt?: number;
  onSave?: (analysis: WordAnalysis) => void;
  selectedText?: string;
  savedContexts?: CapturedContext[];
  contextManagement?: ContextManagement;
}
export default function WordAnalysisModal({
  previewContent,
  analysis: initial,
  onClose,
  onCapture,
  onReview,
  mode,
  isAlreadyCaptured,
  contextSentence,
  sourceTitle,
  sourceUrl,
  collectedAt,
  onSave,
  selectedText,
  savedContexts,
  contextManagement,
}: Props) {
  const [analysis, setAnalysis] = useState(initial);
  return (
    <InsightPortal><div
      data-tutorial-controls={previewContent ? true : undefined}
      data-tutorial-modal={previewContent ? true : undefined}
      role="dialog"
      aria-label={tUi("Word Detail")}
      className="fixed inset-0 bg-slate-900/35 backdrop-blur-sm z-[160] flex items-center justify-center p-4"
      onClick={onClose}
      onKeyDown={(event) => { event.stopPropagation(); if (event.key === "Escape") onClose(); }}
    >
      <div
        className="bg-white/90 backdrop-blur-xl w-full max-w-2xl max-h-[90vh] rounded-3xl shadow-xl flex flex-col border border-slate-100"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex justify-between items-center border-b border-slate-100 px-6 py-3 shrink-0">
          <span className="text-xs text-slate-400 tracking-wider uppercase"> {tUi("Word Detail")} </span>
          <button
            aria-label={
              mode === "FORAGE" ? tUi("Close lookup") : tUi("Close Word Detail")
            }
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 rounded-lg text-2xl w-9 h-9"
          >
            ×
          </button>
        </header>
        <div className="p-6 md:p-8 overflow-auto">
          {previewContent || <InsightPanel
            word={analysis.word}
            sentence={contextSentence || analysis.exampleSentence}
            initial={analysis}
            selectedText={selectedText}
            savedContexts={savedContexts}
            contextManagement={contextManagement}
            sourceTitle={sourceTitle}
            sourceUrl={sourceUrl}
            collectedAt={collectedAt}
            onSave={(next) => {
              setAnalysis(next);
              onSave?.(next);
            }}
          />}
        </div>
        {((!isAlreadyCaptured && onCapture) ||
          (mode === "COLLECTION" && onReview)) && (
          <footer className="border-t border-slate-100 p-4 shrink-0">
            <button
              className="w-full border border-indigo-100 rounded-xl py-2 text-indigo-700"
              onClick={() => {
                if (!isAlreadyCaptured && onCapture) onCapture(analysis);
                else {
                  onReview?.();
                  onClose();
                }
              }}
            >
              {!isAlreadyCaptured && onCapture
                ? mode === "FORAGE"
                  ? tUi("Forage Word")
                  : "Forage & Collect"
                : tUi("Start Feeding")}
            </button>
          </footer>
        )}
      </div>
    </div></InsightPortal>
  );
}
