import { tUi } from "../services/interfaceLanguage";
import React, { useState } from "react";
import type { CapturedWord } from "../types";
import { contextsOf } from "../services/learning";
export default function SavedMeaning({
  word,
  sentence,
  contextId,
}: {
  word?: CapturedWord;
  sentence: string;
  contextId?: string;
}) {
  const [reveal, setReveal] = useState(false);
  if (!word) return <p>{tUi("Original word is no longer available.")}</p>;
  const context = contextsOf(word).find((c) => c.id === contextId);
  const analysis =
    context?.analysis ||
    (word.analysis.exampleSentence === sentence ? word.analysis : undefined);
  const explanation =
    analysis?.contextExplanation?.meaningHere || analysis?.usageNuance;
  const english =
    word.analysis.lexical?.senses.map((s) => s.definition).join("; ") ||
    word.analysis.englishDefinition;
  const chinese = word.analysis.lexical?.chineseDefinition || word.definition;
  return (
    <div
      aria-label={"Saved reference " + word.id}
      className="bg-emerald-50 p-3 rounded-xl text-sm space-y-2"
    >
      {explanation && <p>{explanation}</p>}
      {english && <p>{english}</p>}
      {chinese && (
        <button
          type="button"
          aria-label={tUi("Reveal saved Chinese reference")}
          onClick={() => setReveal((v) => !v)}
        >
          <span
            style={
              reveal ? undefined : { filter: "blur(4px)", userSelect: "none" }
            }
          >
            {chinese}
          </span>
        </button>
      )}
      {!explanation && !english && !chinese && (
        <p>{tUi("No saved reference available.")}</p>
      )}
    </div>
  );
}
