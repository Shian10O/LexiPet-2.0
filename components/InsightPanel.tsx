import {STANDARD_PRODUCT as PUBLIC_DEMO } from "../services/deploymentPolicy";
import { personalMode, readInsightSource, writeInsightSource } from "../services/aiSourcePolicy";
import AiSourceSwitch from "./AiSourceSwitch";
import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useState, useRef } from "react";
import { companionSignal } from "../services/companionInteraction";
import type { CapturedContext, WordAnalysis } from "../types";
import SavedContexts, { type ContextManagement } from "./SavedContexts";
import {
  loadInsight,
  explainContext,
  explainOrigin,
} from "../services/insight";
import WordNotes from "./WordNotes";
import GoogleLookupActions from "./GoogleLookupActions";
import { lexicalCore } from "../services/lexical";
import LexicalCard, { useLexicalEntry } from "./LexicalCard";
import { sentenceTokens } from "../services/sentencePractice";
import { candidates } from "../services/dictionary";

export default function InsightPanel({
  word,
  sentence,
  initial,
  onSave,
  allowAI = true,
  sourceTitle,
  sourceUrl,
  collectedAt,
  selectedText,
  savedContexts = [],
  contextManagement,
}: {
  word: string;
  sentence: string;
  initial: WordAnalysis;
  onSave?: (analysis: WordAnalysis) => void;
  allowAI?: boolean;
  sourceTitle?: string;
  sourceUrl?: string;
  collectedAt?: number;
  selectedText?: string;
  savedContexts?: CapturedContext[];
  contextManagement?: ContextManagement;
}) {
  const core = useLexicalEntry(word, initial.lexical);
  const [source, setSource] = useState(() => readInsightSource());
  const [analysis, setAnalysis] = useState(initial);
  const latestAnalysis = useRef(analysis);
  latestAnalysis.current = analysis;
  const [loadingFacts, setLoadingFacts] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [factsError, setFactsError] = useState("");
  useEffect(() => {
    companionSignal({ type: "detail_opened" });
    return () => companionSignal({ type: "detail_closed" });
  }, []);
  useEffect(() => {
    let active = true;
    setAnalysis(initial);
    setError("");
    setFactsError("");
    setLoadingFacts(true);
    loadInsight(word)
      .then((facts) => {
        if (!active) return;
        const sameContext = initial.exampleSentence === sentence;
        const next = {
          ...facts,
          ...(sameContext
            ? {
                usageNuance: initial.usageNuance,
                contextExplanation: initial.contextExplanation,
                aiExplained: initial.aiExplained,
              }
            : {}),
          originExplanation: initial.lexical?.origins.length
            ? initial.originExplanation
            : undefined,
          exampleSentence: sentence,
        };
        const previous = latestAnalysis.current;
        const merged = {
          ...next,
          ...(previous.aiExplained && previous.exampleSentence === sentence
            ? {
                contextExplanation: previous.contextExplanation,
                usageNuance: previous.usageNuance,
                aiExplained: true,
                originExplanation: previous.originExplanation,
              }
            : {}),
          originExplanation: next.lexical?.origins.length
            ? previous.originExplanation || next.originExplanation
            : undefined,
        };
        setAnalysis(merged);
        onSave?.(merged);
      })
      .catch((e) => {
        if (active) setFactsError(e.message);
      })
      .finally(() => {
        if (active) setLoadingFacts(false);
      });
    return () => {
      active = false;
    };
  }, [word, sentence]);
  const action = async (kind: "context" | "origin") => {
    companionSignal({ type: "ai_started" });
    setError("");
    setBusy(
      kind === "context"
        ? tUi("Explaining this context…")
        : tUi("Explaining the sourced origin…"),
    );
    try {
      const next =
        kind === "context"
          ? {
              ...(await explainContext(word, sentence)),
              originExplanation: analysis.originExplanation,
            }
          : { ...analysis, originExplanation: await explainOrigin(word) };
      setAnalysis(next);
      onSave?.(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : tUi("Try again later."));
    } finally {
      companionSignal({ type: "ai_finished" });
      setBusy("");
    }
  };
  const entry = analysis.lexical || core || lexicalCore(word);
  const tokens = sentenceTokens(sentence);
  let cursor = 0;
  const context: React.ReactNode[] = [];
  for (const token of tokens) {
    context.push(sentence.slice(cursor, token.position));
    context.push(
      candidates(token.text).includes(word.toLowerCase()) ? (
        <mark
          key={token.id}
          className="bg-indigo-100 text-indigo-900 rounded px-0.5"
        >
          {token.text}
        </mark>
      ) : (
        token.text
      ),
    );
    cursor = token.position + token.text.length;
  }
  context.push(sentence.slice(cursor));
  const sameDisplayedContext = analysis.exampleSentence === sentence;
  const explanation =
    sameDisplayedContext && analysis.aiExplained
      ? analysis.contextExplanation
      : undefined;
  return (
    <div className="space-y-4">
      {entry ? (
        <LexicalCard entry={entry} />
      ) : (
        <p role="status" className="text-sm text-slate-500">
          {" "}
          {tUi("Loading the local dictionary…")}{" "}
        </p>
      )}
      {personalMode() && (
        <AiSourceSwitch
          label={tUi("Insight AI source")}
          value={source}
          options={[
            { id: "google" as const, label: "Google AI" },
            { id: "api" as const, label: "Unified API" },
          ]}
          onChange={(value) => {
            setSource(value);
            writeInsightSource(value);
          }}
        />
      )}
      <GoogleLookupActions
        key={word + "|" + sentence}
        selection={selectedText || word}
        sentence={sentence}
        source={source}
      />
      <WordNotes word={word} />
      <SavedContexts contexts={savedContexts} management={contextManagement} />
      {!PUBLIC_DEMO && (!personalMode() || source === "api") && (
        <>
          <section
            aria-label={tUi("Your Context")}
            className="rounded-2xl border border-indigo-100/70 bg-gradient-to-br from-indigo-50/60 to-rose-50/40 p-5 space-y-3"
          >
            <h4 className="text-lg font-semibold text-slate-900">
              {tUi("Your Context")}
            </h4>
            <button
              disabled={PUBLIC_DEMO || !allowAI || !!busy || !sentence}
              onClick={() => action("context")}
              className="text-sm font-semibold text-indigo-800 border border-indigo-200/70 bg-white/80 rounded-xl px-4 py-3 shadow-sm disabled:opacity-40"
            >
              {" "}
              {tUi("✨ Explain this context")}{" "}
            </button>
            <p className="text-xs text-slate-400">
              {" "}
              {tUi(
                "Optional AI · only this word, sentence and retrieved dictionary facts are sent.",
              )}{" "}
            </p>

            <blockquote className="text-base leading-relaxed bg-slate-50 rounded-xl p-4">
              {context}
            </blockquote>
            {(sourceTitle || sourceUrl || collectedAt) && (
              <p className="text-xs text-slate-400">
                {sourceUrl && /^https?:\/\//.test(sourceUrl) ? (
                  <a
                    className="underline"
                    href={sourceUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {sourceTitle || tUi("Original source")}
                  </a>
                ) : (
                  sourceTitle
                )}
                {collectedAt
                  ? ` · ${new Date(collectedAt).toLocaleDateString()}`
                  : ""}
              </p>
            )}
            {(explanation ||
              (sameDisplayedContext &&
                analysis.aiExplained &&
                analysis.usageNuance)) && (
              <div
                aria-label={tUi("AI context explanation")}
                className="space-y-4 text-sm"
              >
                <section>
                  <h5 className="font-semibold">{tUi("Meaning here")}</h5>
                  <p className="mt-1 text-slate-600">
                    {explanation?.meaningHere || analysis.usageNuance}
                  </p>
                </section>
                <section>
                  <h5 className="font-semibold">{tUi("Sentence meaning")}</h5>
                  <p className="mt-1 text-slate-600">
                    {explanation?.sentenceMeaning ||
                      tUi(
                        "Re-explain this context for a complete sentence paraphrase.",
                      )}
                  </p>
                </section>
                <section>
                  <h5 className="font-semibold">
                    {tUi("Other ways to say it here")}
                  </h5>
                  {explanation ? (
                    <ul className="mt-1 space-y-2 text-slate-600">
                      {explanation.alternatives.map((text, i) => (
                        <li key={i}>{text}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-1 text-slate-600">
                      {" "}
                      {tUi(
                        "Re-explain this context for natural alternative sentences.",
                      )}{" "}
                    </p>
                  )}
                </section>
              </div>
            )}
          </section>
          <section
            aria-label={tUi("Origin & Structure")}
            className="rounded-2xl border border-emerald-100/70 bg-gradient-to-br from-emerald-50/60 to-sky-50/40 p-5 space-y-3"
          >
            <h4 className="text-lg font-semibold text-slate-900">
              {" "}
              {tUi("Origin & Structure")}{" "}
            </h4>
            {factsError && (
              <p role="status" className="text-xs text-slate-500">
                {factsError}{" "}
                {tUi("Context explanation is still available.")}{" "}
              </p>
            )}
            {entry?.origins.length ? (
              entry.origins.map((origin, i) => (
                <div key={i} className="text-sm space-y-2">
                  {entry.origins.length > 1 && (
                    <p className="text-xs font-semibold text-slate-400">
                      {origin.pos} {tUi("· origin")} {i + 1}
                    </p>
                  )}
                  <p className="leading-relaxed">{origin.text}</p>
                  {origin.structures.length > 0 && (
                    <p>
                      <span className="font-medium">
                        {tUi("Verified structure:")}{" "}
                      </span>
                      {origin.structures.join(" · ")}
                    </p>
                  )}
                  {origin.relatedForms.length > 0 && (
                    <p className="text-slate-500">
                      <span className="font-medium">
                        {tUi("Related forms:")}{" "}
                      </span>
                      {origin.relatedForms.join(" · ")}
                    </p>
                  )}
                  <a
                    href={origin.source.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-xs text-slate-400 underline"
                  >
                    {origin.source.name} · {origin.source.license}
                  </a>
                </div>
              ))
            ) : (
              <p className="text-sm text-slate-500">
                {" "}
                {tUi("Reliable origin information is not available.")}{" "}
                {entry?.originStatus === "offline" &&
                  " The structured source is currently unavailable; you can keep practising."}
              </p>
            )}
            {entry?.origins.length ? (
              <>
                <button
                  disabled={PUBLIC_DEMO || !allowAI || !!busy}
                  onClick={() => action("origin")}
                  className="text-sm text-indigo-600 disabled:opacity-40"
                >
                  {" "}
                  {tUi("✨ Explain simply")}{" "}
                </button>
                {analysis.originExplanation && (
                  <p className="text-sm text-slate-600">
                    {analysis.originExplanation}
                  </p>
                )}
              </>
            ) : null}
          </section>
        </>
      )}
      {!PUBLIC_DEMO && loadingFacts && (
        <p role="status" className="text-xs text-slate-400">
          {" "}
          {tUi("Loading origin information…")}{" "}
        </p>
      )}
      {busy && (
        <p role="status" className="text-xs text-slate-400">
          {busy}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {tUi(error)}
        </p>
      )}
      <footer className="border-t border-slate-100 pt-4 text-xs text-slate-400 space-y-1">
        {entry?.sources.map((source, i) => (
          <p key={i}>
            <a
              href={source.url}
              target="_blank"
              rel="noreferrer"
              className="underline"
            >
              {source.name}
            </a>{" "}
            · {source.license}
          </p>
        ))}
      </footer>
    </div>
  );
}
