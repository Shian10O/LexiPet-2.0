import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useRef, useState } from "react";
import { STANDARD_PRODUCT as PUBLIC_DEMO, PERSONAL_GOOGLE_ENABLED } from "../services/deploymentPolicy";
import { usePublicAiAccess } from "../services/publicAiAccess";
import { evaluateSentence } from "../services/geminiService";
import RewriteFeedback from "./RewriteFeedback";
import type { RewriteAssessment as RewriteEvaluation } from "../services/rewriteAchievement";
import type { CapturedWord } from "../types";
import type { ReviewGroup } from "../services/twoRoundReview";
import SavedMeaning from "./SavedMeaning";
import { googleRewriteFeedbackUrl } from '../services/googleRewriteFeedback';
export default function MeaningExpression({
  group,
  ids,
  state,
  save,
  onContinue,
  word,
  onInspect,
}: {
  group: ReviewGroup;
  ids: string[];
  state: any;
  save: (s: any) => boolean;
  onContinue: () => void;
  word: (id: string) => CapturedWord | undefined;
  onInspect: (w: CapturedWord) => void;
}) {
  const rewriteInput = useRef<HTMLTextAreaElement>(null);
  const aiAvailable = usePublicAiAccess(PUBLIC_DEMO, "rewrite.sentence");
  const [feedback, setFeedback] = useState<RewriteEvaluation>();
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState("");
  const feedbackRevision = useRef(0);
  useEffect(() => { feedbackRevision.current++; setFeedback(undefined); setAiError(""); }, [group.id, state.rewrites[group.id]]);
  // Older drafts store one group choice. Preserve it until a target is changed.
  const modeFor = (id: string) =>
    state.expressionModes[id] || state.expressionModes[group.id] || "explain";
  const compared = state.references.includes(group.id);
  const staged = state.events.some(
    (e: any) => e.reviewPhase === "meaning" && group.wordIds.includes(e.wordId),
  );
  const rewriteIds = ids.filter((id) => modeFor(id) === "rewrite");
  const valid = ids.every((id) =>
    (modeFor(id) === "rewrite"
      ? state.rewrites[group.id]
      : modeFor(id) === "replace"
        ? state.replacements[id]
        : state.meanings[id]
    )?.trim(),
  );
  const enter = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      e.key !== "Enter" ||
      e.shiftKey ||
      e.ctrlKey ||
      e.altKey ||
      e.metaKey ||
      e.repeat ||
      e.nativeEvent.isComposing ||
      e.nativeEvent.keyCode === 229
    )
      return;
    e.preventDefault();
    if (valid) onContinue();
  };
  let cursor = 0;
  const original: React.ReactNode[] = [];
  group.targets
    .filter((t) => t.position >= 0)
    .sort((a, b) => a.position - b.position)
    .forEach((t) => {
      if (t.position < cursor) return;
      original.push(group.sentence.slice(cursor, t.position));
      original.push(
        <button
          type="button"
          key={t.id}
          onClick={() => word(t.wordId) && onInspect(word(t.wordId)!)}
          className="underline decoration-sky-300 underline-offset-4 font-semibold"
        >
          {group.sentence.slice(t.position, t.position + t.answer.length)}
        </button>,
      );
      cursor = t.position + t.answer.length;
    });
  original.push(group.sentence.slice(cursor));
  return (
    <div className="space-y-5" data-meaning-expression="per-target">
      <p
        className="text-xl leading-loose"
        aria-label={tUi("Companion expression sentence")}
      >
        {original}
      </p>
      {ids.map((id) => {
        const mode = modeFor(id);
        const ownsRewrite = mode === "rewrite" && id === rewriteIds[0];
        const label =
          mode === "rewrite"
            ? tUi("Companion sentence rewrite")
            : (mode === "replace" ? tUi("Replacement for")+" " : tUi("Meaning for")+" ") +
              (word(id)?.word || id);
        const value =
          mode === "rewrite"
            ? state.rewrites[group.id] || ""
            : (mode === "replace"
                ? state.replacements[id]
                : state.meanings[id]) || "";
        return (
          <section
            key={group.id + id}
            data-expression-target={id}
            className="border rounded-2xl p-4 space-y-3 bg-white/70"
          >
            <h3 className="font-semibold">{word(id)?.word || id}</h3>
            <div className="expression-workspace" data-active-mode={mode}>
              <nav
                aria-label={"Practice mode for " + (word(id)?.word || id)}
                className="expression-tabs"
              >
                {["explain", "replace", "rewrite"].map((m) => (
                  <button
                    type="button"
                    key={m}
                    data-expression-mode={m}
                    disabled={staged}
                    aria-pressed={mode === m}
                    onClick={() =>
                      save({
                        ...state,
                        expressionModes: { ...state.expressionModes, [id]: m },
                        references: state.references.filter(
                          (g: string) => g !== group.id,
                        ),
                      })
                    }
                  >
                    {tUi(m[0].toUpperCase() + m.slice(1))}
                  </button>
                ))}
              </nav>
              <div
                className="expression-editor"
                data-shared-rewrite={ownsRewrite ? "true" : undefined}
              >
                {mode !== "rewrite" || ownsRewrite ? (
                  <textarea
                    key={group.id + id + mode}
                    ref={ownsRewrite ? rewriteInput : undefined}
                    readOnly={staged}
                    aria-label={label}
                    value={value}
                    onKeyDown={enter}
                    onChange={(e) =>
                      save({
                        ...state,
                        [mode === "rewrite"
                          ? "rewrites"
                          : mode === "replace"
                            ? "replacements"
                            : "meanings"]: {
                          ...(mode === "rewrite"
                            ? state.rewrites
                            : mode === "replace"
                              ? state.replacements
                              : state.meanings),
                          [mode === "rewrite" ? group.id : id]: e.target.value,
                        },
                      })
                    }
                    placeholder={
                      mode === "rewrite"
                        ? tUi("Rewrite the sentence in your own words.")
                        : mode === "replace"
                          ? tUi("An alternative word or phrase, not a full sentence.")
                          : tUi("What does it mean here? 中文或 English 都可以。")
                    }
                  />
                ) : (
                  <div className="expression-shared-note">
                    <button
                      type="button"
                      onClick={() => rewriteInput.current?.focus()}
                    > {tUi("The same sentence rewrite also covers")}{" "}
                      {word(id)?.word || id}. ↗
                    </button>
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      })}
      {compared &&
        ids.map((id) => (
          <React.Fragment key={id}>
            <SavedMeaning
              word={word(id)}
              sentence={group.sentence}
              contextId={group.contextIds[id]}
            />
          </React.Fragment>
        ))}
      <button
        type="button"
        className="candy-button"
        disabled={!valid}
        onClick={onContinue}
      >
        {compared ? tUi("Save & Continue") : tUi("Compare with saved reference")}
      </button>
      {PUBLIC_DEMO && rewriteIds.length > 0 && <>
        <button type="button" className="candy-button disabled:opacity-40"
          disabled={!aiAvailable || aiBusy || !state.rewrites[group.id]?.trim()}
          onClick={async () => {
            if (!/[\p{L}\p{N}]/u.test(state.rewrites[group.id] || '')) {setAiError(tUi('Enter a complete thought with words, not punctuation alone.'));return;}
            const revision = feedbackRevision.current;
            setAiBusy(true); setAiError(""); setFeedback(undefined);
            try { const result = await evaluateSentence(group.sentence, state.rewrites[group.id], [], "companion"); if(revision===feedbackRevision.current)setFeedback(result); }
            catch (reason) { if(revision===feedbackRevision.current)setAiError(reason instanceof Error ? reason.message : tUi("AI is temporarily unavailable.")); }
            finally { setAiBusy(false); }
          }}>{aiBusy ? tUi("Checking…") : tUi("Optional AI Feedback")}</button>
        {aiError && <p role="alert">{aiError}</p>}
        {feedback && <><RewriteFeedback feedback={feedback} />
          {(feedback as any).aiFeedback?.summary && <p className="whitespace-pre-wrap">{(feedback as any).aiFeedback.summary}</p>}</>}
      </>}
        {PERSONAL_GOOGLE_ENABLED && (
          <button
            type="button"
            className="border rounded-xl px-5 py-3 disabled:opacity-40"
            disabled={!state.rewrites[group.id]?.trim()}
            onClick={() => window.open(
              googleRewriteFeedbackUrl(group.sentence, state.rewrites[group.id], []),
              "_blank",
              "noopener,noreferrer",
            )}
          >
            {tUi("Google AI Mode ↗")}
          </button>
        )}
    </div>
  );
}
