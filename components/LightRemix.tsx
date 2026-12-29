import {PUBLIC_DEMO} from "../services/deploymentPolicy";
import {usePublicAiAccess} from "../services/publicAiAccess";
import {writingRequest} from "../services/writingRequest";
import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useRef, useState } from "react";
import { CapturedWord } from "../types";
import {
  LightRemixSession,
  LIGHT_REMIX_KEY,
  createLightRemix,
  lightRemixSessionSchema,
  importLightRemix,
  changeRemixMode,
  remixCoverage,
  hasRemixInput,
  remixGenerationPrompt,
  remixFeedbackPrompt,
} from "../services/lightRemix";
import { sentenceTokens } from "../services/sentencePractice";
import type { TypingProgress } from "../services/typingGuidance";
import GooglePromptLink from "./GooglePromptLink";
import KeywordSentence from "./KeywordSentence";
import InsightPortal from "./InsightPortal";
import RemixInsight from "./RemixInsight";

export default function LightRemix({
  words,
  independent = false,
  emptyReason,
  parentId,
  onComplete,
  onProgress,
  savedPractice,
  lookupWords,
}: {
  words: CapturedWord[];
  independent?: boolean;
  emptyReason?: string;
  lookupWords?: CapturedWord[];
  parentId: string;
  onComplete: (session: LightRemixSession) => void;
  onProgress?: TypingProgress;
  savedPractice?: LightRemixSession;
}) {
  const aiAvailable = usePublicAiAccess(PUBLIC_DEMO, "remix.generate", true);

  const [session, setSession] = useState<LightRemixSession>(() => {
    if (savedPractice) return lightRemixSessionSchema.parse(savedPractice);
    try {
      const saved = lightRemixSessionSchema.parse(
        JSON.parse(localStorage.getItem(LIGHT_REMIX_KEY) || "null"),
      );
      if (saved.parentId === parentId || (independent && !saved.completedAt))
        return saved;
    } catch {}
    return createLightRemix(words, parentId);
  });
  useEffect(() => {
    if (
      independent &&
      !session.candidates.length &&
      !session.cards.length &&
      !session.originalInput &&
      words.length
    )
      setSession(createLightRemix(words, parentId));
  }, [words]);
  const [text, setText] = useState(session.originalInput);
  const [preview, setPreview] = useState<LightRemixSession>();
  const [editing, setEditing] = useState(false);
  const [boundaries, setBoundaries] = useState("");
  const [error, setError] = useState("");
  const [generating, setGenerating] = useState(false);
  const [reference, setReference] = useState<string>();
  const [optionalOpen, setOptionalOpen] = useState<Record<string, boolean>>({});
  const [insight, setInsight] = useState<{
    word: CapturedWord;
    sentence: string;
    anchor: HTMLElement;
  }>();
  const restoreFocus = useRef<HTMLElement>();
  const inspect = (itemId: string, sentence: string, anchor: HTMLElement) => {
    const word = (lookupWords || words).find((w) => w.id === itemId);
    if (!word) return;
    restoreFocus.current = anchor;
    setInsight({ word, sentence, anchor });
  };
  const closeInsight = () => {
    setInsight(undefined);
    requestAnimationFrame(() =>
      restoreFocus.current?.focus({ preventScroll: true }),
    );
  };
  const isExpanded = (card: LightRemixSession["cards"][number]) =>
    card.targets.length > 0 ||
    (optionalOpen[card.id] ??
      (card.started ||
        Object.values(card.inputs).some((input) => !!input.trim())));
  const inputs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const finish = useRef<HTMLButtonElement>(null);
  const saving = useRef(false);
  useEffect(() => {
    try {
      localStorage.setItem(LIGHT_REMIX_KEY, JSON.stringify(session));
    } catch {
      setError(tUi("Draft could not be saved. Keep this page open."));
    }
  }, [session]);
  useEffect(
    () => () =>
      onProgress?.("", { answerVisibility: "hidden", inputMode: "free" }),
    [],
  );
  const coverage = remixCoverage(session);
  const practiced = session.cards.filter(hasRemixInput).length;
  const advance = (index: number) => {
    const next = session.cards.slice(index + 1).find(isExpanded);
    if (next) {
      inputs.current[next.id]?.focus();
      inputs.current[next.id]?.scrollIntoView({ block: "center" });
    } else finish.current?.focus();
  };
  if (!session.candidates.length)
    return (
      <section className="bg-white rounded-3xl p-7 border">
        {emptyReason ||
          tUi("No eligible words in this session. Review remains available.")}
      </section>
    );
  return (
    <section className="space-y-5" aria-label={tUi("Lightweight Remix")}>
      <div className="candy-card space-y-3">
        <h3 className="font-bold text-xl text-indigo-900"> {tUi("Remix · light practice")} </h3>
        <p className="text-sm text-slate-600"> {tUi("AI-generated material ·")} {session.candidates.length} {tUi("candidate words. Original sources unchanged.")} </p>
        {!session.cards.length && (
          <>
            {PUBLIC_DEMO && <button type="button" className="candy-button disabled:opacity-40"
              disabled={!aiAvailable || generating} onClick={async () => {
                setGenerating(true); setError("");
                try {
                  const vocabularyBlock = session.candidates.map((item, index) =>
                    `${index + 1}. ${item.word}\nSaved usage: ${item.context}`).join("\n\n");
                  const generated = await writingRequest<string>("generateLightRemix", [vocabularyBlock], 120000, "companion.remix");
                  setText(generated);
                  setSession(previous => ({ ...previous, originalInput: generated }));
                  setPreview(importLightRemix(session, generated));
                } catch (reason) { setError(reason instanceof Error ? reason.message : tUi("AI is temporarily unavailable.")); }
                finally { setGenerating(false); }
              }}>{generating ? tUi("Generating…") : tUi("Generate with AI")}</button>}
            {!PUBLIC_DEMO && <GooglePromptLink
              prompt={remixGenerationPrompt(session)}
              label={tUi("Generate with Google AI ↗")}
            />}
            {PUBLIC_DEMO && !aiAvailable && <p className="text-sm text-slate-500">{tUi("Configure a supported AI provider in Settings to use optional Remix AI.")}</p>}
            <label className="block text-sm text-slate-600"> {tUi("Paste all generated paragraphs once, including Unused Words if present")} <textarea
                aria-label={tUi("Paste Google Remix text")}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                  setPreview(undefined);
                  setSession((s) => ({ ...s, originalInput: e.target.value }));
                }}
                className="block w-full h-48 border rounded-xl p-4 mt-2"
              />
            </label>
            <button
              disabled={!text.trim()}
              className="border rounded-xl px-5 py-3 disabled:opacity-40"
              onClick={() => {
                try {
                  setPreview(importLightRemix(session, text));
                  setError("");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            > {tUi("Preview sentences")} </button>
            {preview && (
              <div className="space-y-3" aria-label={tUi("Remix import preview")}>
                <p className="text-sm">
                  {preview.cards.length} {tUi("sentences ·")}{" "}
                  {
                    remixCoverage(preview).filter(
                      (w) => w.status !== "uncovered",
                    ).length
                  }{" "} {tUi("matched words ·")}{" "}
                  {
                    remixCoverage(preview).filter(
                      (w) => w.status === "uncovered",
                    ).length
                  }{" "} {tUi("unmatched")} </p>
                <p className="text-xs text-slate-500"> {tUi("Not matched in the body:")}{" "}
                  {remixCoverage(preview)
                    .filter((w) => w.status === "uncovered")
                    .map(
                      (w) =>
                        preview.candidates.find((c) => c.id === w.itemId)?.word,
                    )
                    .join(", ") || "none"} {tUi(". Uncertain forms are not counted as coverage.")} </p>
                <ol className="list-decimal pl-6 space-y-2">
                  {preview.cards.map((c) => (
                    <li key={c.id}>
                      {c.text}{" "}
                      <span className="text-xs text-indigo-700">
                        {c.targets.map((t) => t.surface).join(" · ")}
                      </span>
                    </li>
                  ))}
                </ol>
                <button
                  className="text-sm text-indigo-700 underline"
                  onClick={() => {
                    setBoundaries(
                      preview.cards
                        .map(
                          (c, i) =>
                            `${i && preview.cards[i - 1].paragraph !== c.paragraph ? "\n" : ""}${c.text}`,
                        )
                        .join("\n"),
                    );
                    setEditing(!editing);
                  }}
                > {tUi("Adjust sentence boundaries")} </button>
                {editing && (
                  <div>
                    <label className="block text-sm"> {tUi("One sentence per line. Blank lines preserve paragraphs.")} <textarea
                        aria-label={tUi("Edit Remix sentence boundaries")}
                        className="w-full h-40 border rounded-xl p-3"
                        value={boundaries}
                        onChange={(e) => setBoundaries(e.target.value)}
                      />
                    </label>
                    <button
                      className="border rounded-xl px-4 py-2"
                      onClick={() => {
                        try {
                          const adjusted = importLightRemix(
                            session,
                            boundaries,
                            true,
                          );
                          setPreview({
                            ...adjusted,
                            originalInput: text,
                            unusedText: preview.unusedText,
                          });
                          setEditing(false);
                        } catch (e) {
                          setError((e as Error).message);
                        }
                      }}
                    > {tUi("Apply boundaries")} </button>
                  </div>
                )}
                {preview.unusedText && (
                  <details>
                    <summary>{tUi("Unused Words (excluded from coverage)")}</summary>
                    <p className="whitespace-pre-wrap text-sm">
                      {preview.unusedText}
                    </p>
                  </details>
                )}
                <button
                  className="bg-indigo-600 text-white rounded-xl px-5 py-3"
                  disabled={!preview.cards.length}
                  onClick={() => {
                    setSession(preview);
                    setPreview(undefined);
                  }}
                > {tUi("Start continuous practice")} </button>
              </div>
            )}
          </>
        )}
        {session.cards.length > 0 && (
          <details className="text-xs text-slate-500">
            <summary className="cursor-pointer">{tUi("Keyboard help")}</summary>{tUi("Enter moves to the next sentence; Shift+Enter adds a line. Each mode keeps its own draft. Sentences without target words are optional.")} </details>
        )}
      </div>
      {session.cards.map((card, index) => {
        const tokens = sentenceTokens(card.text);
        const expanded = isExpanded(card);
        return (
          <article
            key={card.id}
            data-remix-card={index}
            className="candy-card space-y-4"
          >
            {(!index ||
              card.paragraph !== session.cards[index - 1].paragraph) && (
              <p className="text-xs uppercase tracking-wider text-slate-400"> {tUi("Paragraph")} {card.paragraph + 1} {tUi("· AI-generated")} </p>
            )}
            <div className="flex justify-between gap-3">
              <h4 className="font-bold text-indigo-900"> {tUi("Sentence")} {index + 1}
              </h4>
              <span className="text-sm text-slate-500">
                {card.skipped
                  ? "Skipped"
                  : card.done
                    ? "Practiced"
                    : card.started
                      ? "Draft"
                      : card.targets.length
                        ? "Ready"
                        : "Optional"}
              </span>
            </div>
            <p
              className="text-lg leading-loose [&_button]:font-semibold"
              aria-label={tUi("Remix original {n}",{n:index+1})}
            >
              <KeywordSentence
                sentence={card.text}
                anchors={[]}
                mode="compare"
                targetIds={tokens
                  .filter((token) =>
                    card.targets.some(
                      (t) =>
                        t.surface.toLowerCase() === token.text.toLowerCase(),
                    ),
                  )
                  .map((t) => t.id)}
                onInspect={(id) => {
                  const target = card.targets.find(
                    (t) =>
                      t.surface.toLowerCase() === tokens[id].text.toLowerCase(),
                  );
                  if (target)
                    inspect(
                      target.itemId,
                      card.text,
                      document.activeElement as HTMLElement,
                    );
                }}
              />
            </p>
            {card.targets.length > 0 && (
              <p className="text-sm text-indigo-700"> {tUi("Targets:")} {card.targets.map((t) => t.surface).join(" · ")}
              </p>
            )}
            {!card.targets.length && (
              <button
                type="button"
                className="text-sm text-slate-500 underline"
                aria-expanded={expanded}
                aria-controls={`practice-${card.id}`}
                onClick={() =>
                  setOptionalOpen((current) => ({
                    ...current,
                    [card.id]: !expanded,
                  }))
                }
              >
                {expanded
                  ? tUi("Collapse optional practice")
                  : tUi("Practice this sentence (optional)")}
              </button>
            )}
            {expanded && (
              <div id={`practice-${card.id}`} className="space-y-4">
                <div className="remix-entry">
                  <div
                    className="remix-modes"
                    aria-label={tUi("Task for sentence {n}",{n:index+1})}
                  >
                    {(
                      [
                        ["explain", tUi("Explain")],
                        ["replace", tUi("Replace")],
                        ["rewrite", tUi("Rewrite")],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        aria-pressed={card.mode === mode}
                        disabled={!!session.completedAt}
                        className="focus-visible:ring-2 focus-visible:ring-sky-300"
                        onClick={() =>
                          setSession((s) => ({
                            ...s,
                            cards: changeRemixMode(s.cards, card.id, mode),
                          }))
                        }
                      >
                        {tUi(label)}
                      </button>
                    ))}
                  </div>
                  <textarea
                    ref={(element) => {
                      inputs.current[card.id] = element;
                    }}
                    aria-label={tUi("Remix answer {n}",{n:index+1})}
                    placeholder={
                      card.mode === "explain"
                        ? tUi("Explain what the underlined words mean in this sentence…")
                        : card.mode === "replace"
                          ? tUi("Try other words or phrases for the target expressions…")
                          : tUi("Rewrite the sentence in your own words…")
                    }
                    value={card.inputs[card.mode]}
                    disabled={!!session.completedAt}
                    onFocus={() =>
                      onProgress?.("", {
                        answerVisibility: "hidden",
                        inputMode: "free",
                      })
                    }
                    onChange={(e) =>
                      setSession((s) => ({
                        ...s,
                        cards: s.cards.map((c) =>
                          c.id === card.id
                            ? {
                                ...c,
                                started: true,
                                done: false,
                                skipped: false,
                                inputs: {
                                  ...c.inputs,
                                  [c.mode]: e.target.value,
                                },
                              }
                            : c,
                        ),
                      }))
                    }
                    onKeyDown={(e) => {
                      if (
                        e.key !== "Enter" ||
                        e.shiftKey ||
                        e.ctrlKey ||
                        e.altKey ||
                        e.metaKey ||
                        e.nativeEvent.isComposing ||
                        e.nativeEvent.keyCode === 229 ||
                        e.repeat
                      )
                        return;
                      e.preventDefault();
                      e.stopPropagation();
                      setSession((s) => ({
                        ...s,
                        cards: s.cards.map((c) =>
                          c.id === card.id
                            ? {
                                ...c,
                                done: true,
                                skipped: !c.inputs[c.mode].trim(),
                              }
                            : c,
                        ),
                      }));
                      advance(index);
                    }}
                    className="outline-none"
                  />
                </div>
                <div className="flex gap-4 text-sm">
                  <button
                    type="button"
                    className="text-indigo-600 underline"
                    onClick={() =>
                      setReference(reference === card.id ? undefined : card.id)
                    }
                  > {tUi("Reference / Hint")} </button>
                  <button
                    type="button"
                    disabled={!!session.completedAt}
                    className="text-slate-500"
                    onClick={() => {
                      setSession((s) => ({
                        ...s,
                        cards: s.cards.map((c) =>
                          c.id === card.id
                            ? { ...c, skipped: true, done: true, started: true }
                            : c,
                        ),
                      }));
                      advance(index);
                    }}
                  > {tUi("Skip sentence")} </button>
                </div>
                {reference === card.id && (
                  <div className="text-sm bg-indigo-50 rounded-xl p-4 space-y-2">
                    {card.targets.map((t) => (
                      <p key={t.itemId}>
                        <strong>{t.surface}</strong>:{" "}
                        {session.candidates.find((w) => w.id === t.itemId)
                          ?.definition ||
                          tUi("No saved dictionary reference available.")}
                      </p>
                    ))}
                  </div>
                )}
              </div>
            )}
          </article>
        );
      })}
      {session.cards.length > 0 && (
        <footer className="bg-white border rounded-3xl p-6 space-y-4">
          <p>
            {practiced} {tUi("sentences with practice input ·")}{" "}
            {session.cards.length - practiced} {tUi("skipped / unstarted")} </p>
          <p className="text-sm text-slate-500">
            {coverage.filter((w) => w.status === "practiced").length} {tUi("words practiced ·")}{" "}
            {coverage.filter((w) => w.status === "covered_unpracticed").length}{" "} {tUi("covered without practice ·")}{" "}
            {coverage.filter((w) => w.status === "uncovered").length} {tUi("uncovered. No Good/Again rating is recorded.")} </p>
          <button
            ref={finish}
            disabled={!practiced || !!session.completedAt}
            className="bg-indigo-600 text-white rounded-xl px-5 py-3 disabled:opacity-40 focus-visible:ring-2 focus-visible:ring-indigo-400"
            onClick={() => {
              if (!practiced || saving.current) return;
              saving.current = true;
              try {
                const completed = { ...session, completedAt: Date.now() };
                onComplete(completed);
                setSession(completed);
              } catch (e) {
                setError((e as Error).message);
                saving.current = false;
              }
            }}
          >
            {session.completedAt ? tUi("Practice saved") : tUi("Complete Remix practice")}
          </button>
          {!practiced && (
            <p className="text-sm text-slate-500"> {tUi("Add at least one practice answer before completing. Opening Google or importing text does not count.")} </p>
          )}
          {!!session.completedAt && independent && (
            <div className="space-y-2">
              <button
                type="button"
                className="candy-button"
                disabled={!words.length}
                onClick={() => {
                  setSession(createLightRemix(words, parentId));
                  setText("");
                  setPreview(undefined);
                  setError("");
                }}
              > {tUi("New Remix")} </button>
              {!words.length && (
                <p className="text-sm text-slate-500">{emptyReason}</p>
              )}
            </div>
          )}
          {!!session.completedAt && (
            <GooglePromptLink
              prompt={remixFeedbackPrompt(session)}
              label={tUi("Whole-practice Google feedback ↗")}
            />
          )}
        </footer>
      )}
      {insight && (
        <InsightPortal>
          <RemixInsight {...insight} onClose={closeInsight} />
        </InsightPortal>
      )}
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
