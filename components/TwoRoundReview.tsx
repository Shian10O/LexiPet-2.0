import { usePracticeStorage } from "../services/tutorialSandbox";
import { tUi } from "../services/interfaceLanguage";
import MeaningExpression from "./MeaningExpression";
import LearningPetStage from "./LearningPetStage";
import {
  completeTwoRounds,
  type LearningCompletion,
} from "../services/learningCompletion";
import SavedMeaning from "./SavedMeaning";
import React, { useEffect, useRef, useState } from "react";
import { z } from "zod";
import type { CapturedWord, ErrorRecord, ReviewEvent } from "../types";
import {
  groupedRecall,
  roundAnswerKey,
  reviewGroupSchema,
  roundReviewEventSchema,
  recallEvent,
  recallGrade,
} from "../services/twoRoundReview";
import {
  observeTypedValue,
  flushTypingEvidence,
} from "../services/typingEvidence";
import { typingError } from "../services/errors";
import { speakText } from "../services/geminiService";
import { companionSignal } from "../services/companionInteraction";
import type { TypingProgress } from "../services/typingGuidance";
import LetterWordInput from "./LetterWordInput";
import FeedingHint from "./FeedingHint";
import InsightPanel from "./InsightPanel";
const schema = z.object({
  version: z.literal(2),
  sessionId: z.string(),
  groups: z.array(reviewGroupSchema),
  round: z.enum(["form", "meaning", "done"]),
  index: z.number().int().nonnegative(),
  answers: z.record(z.string(), z.string()),
  done: z.array(z.string()),
  hinted: z.array(z.string()),
  revealed: z.array(z.string()),
  slips: z.array(z.string()),
  meanings: z.record(z.string(), z.string()),
  expressionModes: z
    .record(z.string(), z.enum(["explain", "replace", "rewrite"]))
    .default({}),
  replacements: z.record(z.string(), z.string()).default({}),
  rewrites: z.record(z.string(), z.string()).default({}),
  expressionAnchors: z
    .record(z.string(), z.array(z.number().int().nonnegative()))
    .default({}),
  references: z.array(z.string()),
  events: z.array(roundReviewEventSchema),
  skippedTargets: z.array(z.string()).default([]),
  completionProofVersion: z.literal(1).optional(),
});
export default function TwoRoundReview({
  words,
  initialWords,
  sessionId,
  onRecord,
  onErrors,
  onProgress,
  onStudio,
}: {
  key?: string;
  words: CapturedWord[];
  initialWords: CapturedWord[];
  sessionId: string;
  onRecord: (events: ReviewEvent[]) => void;
  onErrors: (errors: ErrorRecord[]) => void;
  onProgress?: TypingProgress;
  onStudio: (
    sentence?: string,
    word?: CapturedWord,
    kind?: "WORD" | "SENTENCE" | "RECALL",
  ) => void;
}) {
  const localStorage = usePracticeStorage();
  const [completion, setCompletion] = useState<LearningCompletion>();
  const key = "lexipet_companion_rounds_v2:" + sessionId;
  const [state, setState] = useState(() => {
    try {
      const saved = schema.parse(
        JSON.parse(localStorage.getItem(key) || "null"),
      );
      if (saved.sessionId === sessionId) return saved;
    } catch {}
    return schema.parse({
      version: 2,
      completionProofVersion: 1,
      sessionId,
      groups: groupedRecall(initialWords),
      round: "form",
      index: 0,
      answers: {},
      done: [],
      hinted: [],
      revealed: [],
      slips: [],
      meanings: {},
      references: [],
      events: [],
    });
  });
  useEffect(() => {
    // Let App establish its presentation scene first; never alter the learning session.
    const timer = setTimeout(() => {
      if (state.groups.length && state.round !== "done")
        companionSignal({ type: "review_started", id: sessionId });
    }, 0);
    return () => {
      clearTimeout(timer);
      companionSignal({ type: "review_ended", id: sessionId });
    };
  }, [sessionId]);
  const current = useRef(state);
  current.current = state;
  const [error, setError] = useState("");
  const [hint, setHint] = useState<string>();
  const [insight, setInsight] = useState<CapturedWord>();
  const inputs = useRef<Record<string, HTMLInputElement | null>>({});
  const focusedTarget = useRef<string>();
  const meaningInputs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const save = (next: typeof state) => {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      current.current = next;
      setState(next);
      setError("");
      return true;
    } catch {
      setError(
        tUi("This session could not be saved. Keep the page open and retry."),
      );
      return false;
    }
  };
  useEffect(() => {
    if (!localStorage.getItem(key)) save(current.current);
  }, [key]);
  useEffect(() => {
    const pending = current.current.events.filter(
      (e: any) => e?.recallEvidence?.eventId === e.id,
    );
    if (pending.length)
      try {
        onRecord(pending);
      } catch {
        setError(tUi("Saved evidence is waiting to sync. Retry before leaving."));
      }
  }, []);
  const meaningGroups = state.groups.filter((g) =>
    g.wordIds.some((id) =>
      state.events.some(
        (e: any) => e.wordId === id && e.reviewPhase === "form",
      ),
    ),
  );
  const group =
    state.round === "form"
      ? state.groups[state.index]
      : meaningGroups[state.index];
  const answerKey = (id: string) => roundAnswerKey(group!.id, id);
  const word = (id: string) => words.find((w) => w.id === id);
  useEffect(() => {
    onProgress?.("", {
      answerVisibility: "hidden",
      inputMode: state.round === "form" ? "recall" : "free",
    });
    return () =>
      onProgress?.("", { answerVisibility: "hidden", inputMode: "free" });
  }, [state.round, state.index]);
  useEffect(() => {
    const target =
      state.round === "form"
        ? group?.targets.find(
            (t) =>
              t.id === focusedTarget.current && !state.done.includes(t.wordId),
          ) || group?.targets.find((t) => !state.done.includes(t.wordId))
        : undefined;
    const visible = !!target && state.revealed.includes(target.wordId);
    onProgress?.(
      visible
        ? target!.answer[(state.answers[answerKey(target!.id)] || "").length] ||
            ""
        : "",
      {
        answerVisibility: visible ? "visible" : "hidden",
        inputMode: visible
          ? "copy"
          : state.round === "form"
            ? "recall"
            : "free",
      },
    );
  }, [state.round, state.index, state.answers, state.revealed, state.done]);
  const commit = (event: ReviewEvent, next: typeof state) => {
    if (
      !save({
        ...next,
        events: [...next.events.filter((e: any) => e.id !== event.id), event],
      })
    )
      return false;
    try {
      onRecord([event]);
      return true;
    } catch {
      setError(
        tUi("Evidence is saved in this draft. Retry sync before continuing."),
      );
      return false;
    }
  };
  const grade = (
    target: NonNullable<typeof group>["targets"][number],
    value: string,
    forceReveal = false,
  ) => {
    const previous = current.current;
    if (previous.done.includes(target.wordId)) return;
    const right = value.toLowerCase() === target.answer.toLowerCase(),
      hasEvent = previous.events.some(
        (e: any) => e.wordId === target.wordId && e.reviewPhase === "form",
      );
    if (hasEvent) {
      if (right)
        save({
          ...previous,
          answers: { ...previous.answers, [answerKey(target.id)]: value },
          done: [...previous.done, target.wordId],
        });
      return;
    }
    const outcome = recallGrade({
      hint: previous.hinted.includes(target.wordId) || forceReveal,
      failed: !right,
      selfCorrected: previous.slips.includes(target.wordId),
    });
    const e = recallEvent(sessionId, group!, target.wordId, value, outcome);
    const next = {
      ...previous,
      answers: {
        ...previous.answers,
        [answerKey(target.id)]: right ? value : "",
      },
      done: right ? [...previous.done, target.wordId] : previous.done,
      revealed: !right
        ? [...new Set([...previous.revealed, target.wordId])]
        : previous.revealed,
    };
    commit(e, next);
    companionSignal({
      type: right ? "review_completed" : "support",
      ...(right ? { id: e.id } : {}),
    });
  };
  useEffect(() => () => flushTypingEvidence(), []);
  const advanceForm = () => {
    flushTypingEvidence();
    const previous = current.current;
    if (!group) return;
    const next = previous.index + 1;
    save({
      ...previous,
      skippedTargets: [
        ...new Set([
          ...previous.skippedTargets,
          ...group.wordIds.filter((id) => !previous.done.includes(id)),
        ]),
      ],
      done: [...new Set([...previous.done, ...group.wordIds])],
      index: next >= previous.groups.length ? 0 : next,
      round: next >= previous.groups.length ? "meaning" : "form",
    });
  };
  useEffect(() => {
    if (state.round !== "form" || !group) return;
    if (group.wordIds.every((id) => state.done.includes(id))) {
      const timer = setTimeout(advanceForm, 450);
      return () => clearTimeout(timer);
    }
    const next = group.targets.find((t) => !state.done.includes(t.wordId));
    if (next) inputs.current[next.id]?.focus();
  }, [state.round, state.index, state.done.join("|")]);
  const advanceMeaning = () => {
    if (!group) return;
    const previous = current.current;
    const pending = group.wordIds.filter((id) =>
      previous.events.some(
        (event: any) => event.wordId === id && event.reviewPhase === "form",
      ),
    );
    if (
      pending.length &&
      pending.every((id) =>
        previous.events.some(
          (e) => e.wordId === id && e.reviewPhase === "meaning",
        ),
      )
    ) {
      try {
        onRecord(
          previous.events.filter(
            (e) => pending.includes(e.wordId) && e.reviewPhase === "meaning",
          ),
        );
        return true;
      } catch {
        setError(tUi("Meaning answers are saved. Retry sync before leaving."));
        return false;
      }
    }
    const modeFor = (id: string) =>
      previous.expressionModes[id] ||
      previous.expressionModes[group.id] ||
      "explain";
    const inputs = Object.fromEntries(
      pending.map((id) => [
        id,
        modeFor(id) === "rewrite"
          ? previous.rewrites[group.id] || ""
          : modeFor(id) === "replace"
            ? previous.replacements[id] || ""
            : previous.meanings[id] || "",
      ]),
    );
    if (!pending.every((id) => inputs[id]?.trim())) return;
    const events = pending.map((id) => {
      const mode = modeFor(id);
      const linked = pending.filter((other) => modeFor(other) === mode);
      return {
        ...recallEvent(
          sessionId,
          group,
          id,
          inputs[id],
          "unreviewed",
          Date.now(),
          true,
        ),
        expressionPractice: {
          mode,
          groupId: group.id,
          targetWordIds: linked,
          inputs: Object.fromEntries(
            linked.map((other) => [other, inputs[other]]),
          ),

        },
      };
    });
    if (
      save({
        ...previous,
        events: [...previous.events, ...events],
        references: [...new Set([...previous.references, group.id])],
      })
    ) {
      try {
        onRecord(events);
        return true;
      } catch {
        setError(tUi("Meaning answers are saved. Retry sync before leaving."));
      }
    }
    return false;
  };
  const finish = () => {
    const previous = current.current;
    if (save({ ...previous, round: "done" }) && completeTwoRounds(previous))
      setCompletion({
        id: "two-round-set:" + sessionId,
        kind: "companion",
        sentences: previous.groups.length,
        words: new Set(previous.groups.flatMap((g) => g.wordIds)).size,
      });
  };
  const continueMeaning = () => {
    if (!group) return;
    if (!current.current.references.includes(group.id)) {
      save({
        ...current.current,
        references: [...current.current.references, group.id],
      });
      return;
    }
    if (!advanceMeaning()) return;
    if (current.current.index + 1 >= meaningGroups.length) finish();
    else save({ ...current.current, index: current.current.index + 1 });
  };
  const summary = () => (
    <LearningPetStage
      kind="companion"
      completion={completion}
      onStudio={() => onStudio(undefined, undefined, "WORD")}
    />
  );
  if (state.round === "done" || !group) return summary();
  let position = 0;
  return (
    <section
      className="candy-card space-y-5"
      aria-label={tUi("Companion two-round review")}
      data-review-round={state.round}
    >
      <header className="flex justify-between">
        <h3 className="font-bold">
          {state.round === "form"
            ? tUi("Round 1 · Word Recall")
            : tUi("Round 2 · Meaning & Expression")}
        </h3>
        <span className="text-xs text-slate-400">{tUi("Original context")}</span>
      </header>
      {error && (
        <p role="alert" className="text-rose-700">
          {tUi(error)}
          <button
            onClick={() => {
              try {
                onRecord(state.events);
                setError("");
              } catch {}
            }}
          > {tUi("Retry sync")} </button>
        </p>
      )}
      {state.round === "form" ? (
        <>
          <p
            className="text-xl leading-loose"
            aria-label={tUi("Companion recall sentence")}
          >
            {group.targets.map((t, i) => {
              const gap =
                t.position < 0
                  ? group.sentence.slice(position) +
                    " · Collected word (not located in this sentence): "
                  : group.sentence.slice(position, t.position);
              position =
                t.position < 0
                  ? group.sentence.length
                  : t.position + t.answer.length;
              const done = state.done.includes(t.wordId),
                reencoding = state.revealed.includes(t.wordId) && !done;
              return (
                <React.Fragment key={t.id}>
                  {gap}
                  <LetterWordInput
                    key={answerKey(t.id)}
                    inlineHelp={false}
                    id={String(i)}
                    answer={t.answer}
                    value={
                      done ? t.answer : state.answers[answerKey(t.id)] || ""
                    }
                    resolved={done}
                    reencoding={reencoding}
                    inputRef={(e) => (inputs.current[t.id] = e)}
                    onFocus={() => {
                      focusedTarget.current = t.id;
                      onProgress?.(
                        reencoding
                          ? t.answer[
                              (state.answers[answerKey(t.id)] || "").length
                            ] || ""
                          : "",
                        {
                          answerVisibility: reencoding ? "visible" : "hidden",
                          inputMode: reencoding ? "copy" : "recall",
                        },
                      );
                    }}
                    onSubmit={() =>
                      grade(t, state.answers[answerKey(t.id)] || "")
                    }
                    onShowWord={() => {
                      grade(t, state.answers[answerKey(t.id)] || "", true);
                      inputs.current[t.id]?.focus();
                    }}
                    onChange={(value, composing) => {
                      const previous = current.current;
                      const prior = previous.answers[answerKey(t.id)] || "";
                      if (!composing)
                        observeTypedValue(
                          sessionId,
                          group.id + ":" + t.wordId,
                          previous.revealed.includes(t.wordId)
                            ? "reencoding"
                            : "hidden",
                          t.answer,
                          prior,
                          value,
                        );
                      const wrong =
                        value.length > prior.length &&
                        value.at(-1)?.toLowerCase() !==
                          t.answer[value.length - 1]?.toLowerCase();
                      save({
                        ...previous,
                        answers: {
                          ...previous.answers,
                          [answerKey(t.id)]: value,
                        },
                        slips: wrong
                          ? [...new Set([...previous.slips, t.wordId])]
                          : previous.slips,
                      });
                      if (wrong)
                        onErrors([
                          {
                            ...typingError({
                              target: t.answer,
                              targetWord: word(t.wordId)?.word || "",
                              actual: value.at(-1)!,
                              position: value.length - 1,
                              timestamp: Date.now(),
                              wordId: t.wordId,
                              context: group.sentence,
                              mode: "cloze",
                            }),
                            practiceId: sessionId,
                            inputCondition: previous.revealed.includes(t.wordId)
                              ? "reencoding"
                              : "hidden",
                          },
                        ]);
                      if (!composing && value.length >= t.answer.length)
                        grade(t, value);
                    }}
                  />
                </React.Fragment>
              );
            })}
            {group.sentence.slice(position)}
          </p>
          <div className="flex flex-wrap gap-3">
            {group.wordIds
              .filter((id) => !state.done.includes(id))
              .map((id, i) => (
                <div
                  key={id}
                  data-target-help={id}
                  className="text-xs flex flex-wrap gap-2 items-center"
                >
                  <span>{tUi("Word")} {group.wordIds.indexOf(id) + 1}</span>
                  <button
                    onClick={() => {
                      setHint(hint === id ? undefined : id);
                      save({
                        ...state,
                        hinted: [...new Set([...state.hinted, id])],
                      });
                      companionSignal({ type: "support" });
                    }}
                  > {tUi("Hint")} </button>
                  <button
                    aria-label={"Pronunciation " + (i + 1)}
                    onClick={() => {
                      speakText(word(id)?.word || "");
                      save({
                        ...state,
                        hinted: [...new Set([...state.hinted, id])],
                      });
                    }}
                  >
                    🔊
                  </button>
                  {state.revealed.includes(id) ? (
                    <strong data-revealed-answer={id}>
                      {group.targets.find((t) => t.wordId === id)?.answer}
                    </strong>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        const target = group.targets.find(
                          (t) => t.wordId === id,
                        );
                        if (target) {
                          grade(target, "", true);
                          inputs.current[target.id]?.focus();
                        }
                      }}
                    > {tUi("Reveal / Forgot")} </button>
                  )}
                </div>
              ))}
          </div>
          {hint && word(hint) && <FeedingHint word={word(hint)!} />}
          <button type="button" className="candy-button" onClick={advanceForm}>
            {group.wordIds.every((id) => state.done.includes(id))
              ? tUi("Next sentence")
              : tUi("Skip remaining in this sentence")}
          </button>
        </>
      ) : (
        <MeaningExpression
          group={group}
          ids={group.wordIds.filter((id) =>
            state.events.some(
              (e) => e.wordId === id && e.reviewPhase === "form",
            ),
          )}
          state={state}
          save={save}
          onContinue={continueMeaning}
          word={word}
          onInspect={setInsight}
        />
      )}
      {insight && (
        <div
          role="dialog"
          aria-label={tUi("Review Insight")}
          className="fixed inset-0 z-[100] bg-slate-900/20 flex items-center justify-center p-5"
        >
          <div className="bg-white rounded-3xl p-5 w-full max-w-2xl max-h-[85vh] overflow-auto">
            <button
              className="candy-button float-right"
              onClick={() => setInsight(undefined)}
            > {tUi("Close Insight")} </button>
            <InsightPanel
              word={insight.word}
              initial={insight.analysis}
              sentence={group.sentence}
              savedContexts={insight.contexts}
            />
          </div>
        </div>
      )}
    </section>
  );
}
