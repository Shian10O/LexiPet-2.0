import { tUi } from "../services/interfaceLanguage";
import React, { useState } from "react";
import { CapturedWord, Passage, WordAnalysis } from "../types";
import Collection from "./Collection";
import Library from "./Library";
import { DeleteContext } from "./DeleteContextButton";

interface Props {
  onRead?: (p:Passage)=>void;
  onSaveInsight?: (
    wordId: string,
    contextId: string | undefined,
    analysis: WordAnalysis,
  ) => void;
  onDeleteContext: DeleteContext;
  words: CapturedWord[];
  passages: Passage[];
  onFeast: (p: Passage) => void;
  onWriting:(p:Passage)=>void;
  onReviewWord: (w: CapturedWord) => void;
  onStartFeeding?: (ids: string[]) => void;
}

const Archive: React.FC<Props> = ({
  onRead,
  words,
  passages,
  onFeast,
  onWriting,
  onReviewWord,
  onDeleteContext,
  onSaveInsight,
  onStartFeeding,
}) => {
  const [activeTab, setActiveTab] = useState<"WORDS" | "PASSAGES">("WORDS");

  return (
    <div className="w-full">
      <div className="flex bg-white p-1.5 rounded-2xl shadow-sm border border-slate-100 mb-8 max-w-sm mx-auto">
        <button
          onClick={() => setActiveTab("WORDS")}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === "WORDS" ? "bg-indigo-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"}`}
        > {tUi("Words")} </button>
        <button
          onClick={() => setActiveTab("PASSAGES")}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === "PASSAGES" ? "bg-indigo-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"}`}
        > {tUi("Passages")} </button>
      </div>

      {activeTab === "WORDS" ? (
        <Collection
          onSaveInsight={onSaveInsight}
          words={words}
          onStartFeeding={onStartFeeding}
          onReviewWord={onReviewWord}
          onDeleteContext={onDeleteContext}
        />
      ) : (
        <Library onRead={onRead} passages={passages} onFeast={onFeast} onWriting={onWriting} />
      )}
    </div>
  );
};

export default Archive;
