import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useState } from "react";
import type { LexicalEntry } from "../services/lexical";
import { lexicalView } from "../services/lexical";
import { quickLookup } from "../services/dictionary";
import { speakText } from "../services/geminiService";

export function useLexicalEntry(word: string, initial?: LexicalEntry, preview = false) {
  const [entry, setEntry] = useState<LexicalEntry | undefined>(initial);
  useEffect(() => {
    let active = true;
    setEntry(initial);
    if (preview) return;
    quickLookup(word)
      .then((value) => {
        if (active) setEntry(value.lexical);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [word, preview]);
  return entry;
}
export default function LexicalCard({
  entry,
  compact = false,
  concealWord = false,
  hintAction,
  preview = false,
}: {
  entry: LexicalEntry;
  compact?: boolean;
  concealWord?: boolean;
  hintAction?: React.ReactNode;
  preview?: boolean;
}) {
  const view = lexicalView(entry);
  const [revealed, setRevealed] = useState(false);
  useEffect(() => setRevealed(false), [entry.lemma]);
  return (
    <section
      aria-label={tUi("Dictionary Core")}
      data-lexical-card={entry.lemma}
      className="space-y-3 text-slate-700"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3
            className={
              compact
                ? "text-sm font-semibold"
                : "text-3xl font-bold text-slate-900"
            }
          >
            {concealWord ? hintAction || tUi("Word hint") : view.word}
          </h3>
          <p className="text-xs text-slate-500 mt-1">
            {[view.pos, view.ipa].filter(Boolean).join(" · ") ||
              tUi("Pronunciation information not available")}
          </p>
        </div>
        <button
          type="button"
          aria-label={tUi("Play pronunciation")}
          disabled={preview}
          onClick={() => { if (!preview) speakText(entry.lemma); }}
          className="rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-slate-50"
        >
          🔊
        </button>
      </div>
      <p
        className="text-sm leading-relaxed whitespace-pre-line"
        data-english-definition
      >
        {(compact
          ? view.englishDefinition.split("\n").slice(0, 2).join("\n")
          : view.englishDefinition) ||
          tUi("An English definition is not available in the local dictionary.")}
      </p>
      <div className="text-sm">
        <span className="text-xs text-slate-400 block mb-1"> {tUi("Chinese · optional")} </span>
        {view.chineseDefinition ? (
          <button
            type="button"
            aria-label={
              revealed
                ? tUi("Conceal Chinese definition")
                : tUi("Reveal Chinese definition")
            }
            aria-expanded={revealed}
            onClick={() => setRevealed((value) => !value)}
            className="text-left rounded-lg px-2 py-1 bg-slate-50 max-w-full"
          >
            <span
              data-chinese-state={revealed ? "revealed" : "concealed"}
              aria-hidden={!revealed}
              style={
                revealed
                  ? undefined
                  : { filter: "blur(4px)", userSelect: "none" }
              }
              className="whitespace-pre-line"
            >
              {view.chineseDefinition}
            </span>
            {!revealed && (
              <span className="block text-xs text-slate-500 mt-1"> {tUi("Click to reveal")} </span>
            )}
          </button>
        ) : (
          <span className="text-slate-400 text-xs"> {tUi("Chinese definition not available.")} </span>
        )}
      </div>
    </section>
  );
}
export function LexicalDefinition({
  word,
  initial,
}: {
  word: string;
  initial?: LexicalEntry;
}) {
  const entry = useLexicalEntry(word, initial);
  return (
    <>
      {entry?.senses[0]?.definition ||
        tUi("Open details for dictionary information.")}
    </>
  );
}
