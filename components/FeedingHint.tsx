import { tUi } from "../services/interfaceLanguage";
import React from "react";
import LexicalCard, { useLexicalEntry } from "./LexicalCard";
import type { CapturedWord } from "../types";
export default function FeedingHint({
  word,
  onReveal,
  revealed,
}: {
  word: CapturedWord;
  onReveal?: () => void;
  revealed?: string;
}) {
  const entry = useLexicalEntry(word.word, word.analysis.lexical);
  const action = onReveal ? (
    <span className="flex flex-wrap items-center gap-3">
      {revealed ? (
        <strong data-hint-answer>{revealed}</strong>
      ) : (
        <button type="button" onClick={onReveal} className="underline"> {tUi("Reveal word")} </button>
      )}
    </span>
  ) : undefined;
  return (
    <div className="border border-slate-100 rounded-xl p-4 bg-white min-w-64 max-w-md">
      {entry ? (
        <LexicalCard entry={entry} compact concealWord hintAction={action} />
      ) : (
        <>
          {action}
          <p role="status" className="text-sm text-slate-500"> {tUi("Loading the local dictionary…")} </p>
        </>
      )}
    </div>
  );
}
