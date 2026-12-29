import { scoredRewriteSchema, writingFeedbackSchema, type WritingFeedbackDocument as ClinicFeedback } from "../services/scoredWritingFeedback";
import {STANDARD_PRODUCT as PUBLIC_DEMO, PERSONAL_GOOGLE_ENABLED, VERIFY_PUBLIC} from "../services/deploymentPolicy";
import {refreshPublicAiAccess, usePublicAiAccess} from "../services/publicAiAccess";
import { tUi, getInterfaceLanguage } from "../services/interfaceLanguage";
import type { TypingProgress } from "../services/typingGuidance";
import { reportTypingProgress } from "../services/typingGuidance";
import { companionSignal } from "../services/companionInteraction";
import React, { useEffect, useRef, useState } from "react";
import { ErrorRecord, WordAnalysis } from "../types";
import { FeedingPrompt } from "../services/feeding";
import { normalizeText, contextsOf } from "../services/learning";
import { evaluateSentence, speakText } from "../services/geminiService";
import { googleRewriteFeedbackUrl } from "../services/googleRewriteFeedback";
import { typingError } from "../services/errors";
import {
  anchorSuggestion,
  sentenceTokens,
  suggestKeywordAnchors,
} from "../services/sentencePractice";
import InlineTyping from "./InlineTyping";
import KeywordSentence from "./KeywordSentence";
import { keywordLexicalHints } from "../services/dictionary";
import { advanceInlineTyping } from "../services/sentencePractice";
import InsightPanel from "./InsightPanel";
import FeedingHint from "./FeedingHint";
import InsightPortal from "./InsightPortal";
import ContextPicker from "./ContextPicker";
import RewriteFeedback from "./RewriteFeedback";
import ClinicFeedbackPanel from "./ClinicFeedbackPanel";
import GoogleExternalAi from "./GoogleExternalAi";
import {
  clinicFeedbackPrompt,
  validateClinicReply,
} from "../services/googleExternalAi";
import { evaluateClinicSentence } from "../services/clinicApi";
import type { RewriteAssessment as RewriteEvaluation } from "../services/rewriteAchievement";
import LetterWordInput from "./LetterWordInput";
import DeleteContextButton, { DeleteContext } from "./DeleteContextButton";
import {
  observeTypedValue,
  flushTypingEvidence,
} from "../services/typingEvidence";
import { RecallOutcome } from "../services/reviewScheduler";

type Stage = "words" | "ready" | "sentence" | "keywords" | "rewrite";
export interface SentencePracticeResult {
  practiceId?: string;
  recallOutcomes?: Record<string, RecallOutcome>;
  rewrite: string;
  feedback?: RewriteEvaluation;
  clinicFeedback?: ClinicFeedback;
  anchors: string[];
  hintedWordIds: string[];
  referenceViews?: number;
  typedSentence?: string;
  sentenceTypingCompleted?: boolean;
}
interface Props {
  key?: string;
  prompt: FeedingPrompt;
  draftScope: string;
  hideSourceUntilCompare?: boolean;
  initialStage?: "rewrite";
  title?: string;
  allowAiFeedback?: boolean;
  /** Use the phase-2 four-indicator contract instead of the legacy rewrite score. */
  clinicFeedbackMode?: boolean;
  sourceArticle?: string;
  /** C1: which AI source the clinic feedback uses. */
  feedbackSource?: "api" | "google" | "none";
  initialAnchorTexts?: string[];
  onComplete: (result: SentencePracticeResult) => void;
  onSaveInsight?: (
    wordId: string,
    contextId: string | undefined,
    analysis: WordAnalysis,
  ) => void;
  onError?: (error: ErrorRecord) => void;
  onChooseContext?: (id: string) => void;
  onProgress?: TypingProgress;
  acceptWordAttempts?: boolean;
  onDeleteContext?: DeleteContext;
  recallReview?: boolean;
  keywordSuggestion?: readonly [number, number];
  initialRecallOutcomes?: Record<string, RecallOutcome>;
  onRecallChange?: (outcomes: Record<string, RecallOutcome>) => void;
}

export default function SentencePracticeFlow({
  prompt,
  draftScope,
  hideSourceUntilCompare = false,
  initialStage,
  allowAiFeedback=true,
  clinicFeedbackMode = false,
  sourceArticle,
  feedbackSource = "api",
  initialAnchorTexts,
  title = tUi("Make this sentence your own"),
  onComplete,
  onSaveInsight,
  onError: rawOnError,
  onChooseContext,
  onProgress,
  acceptWordAttempts = false,
  onDeleteContext,
  recallReview = false,
  keywordSuggestion,
  initialRecallOutcomes,
  onRecallChange,
}: Props) {
  // Clinic feedback travels the clinic.* features; the plain Studio rewrite flow
  // still uses rewrite.sentence. Checking the wrong id would leave the button
  // permanently disabled (or wrongly enabled) in the public build.
  const aiAvailable = usePublicAiAccess(
    PUBLIC_DEMO || VERIFY_PUBLIC,
    clinicFeedbackMode ? "clinic.sentence" : "rewrite.sentence",
  );
  const storageKey = `lexipet_sentence_draft:${draftScope}:${prompt.key}`;
  const targets = [
    ...prompt.slots,
    ...prompt.missing.map((member) => ({
      id: member.word.id,
      answer: member.word.originalForm || member.word.word,
      wordId: member.word.id,
      position: 0,
    })),
  ];
  const tokens = sentenceTokens(prompt.sentence);
  const matches = (answer: string, value: string) =>
    normalizeText(value).toLowerCase() === normalizeText(answer).toLowerCase();
  const readDraft = () => {
    try {
      const value = JSON.parse(
        localStorage.getItem(storageKey) ||
          (initialStage && draftScope === "studio-rewrite" ? localStorage.getItem(`lexipet_sentence_draft:studio-rewrite:${JSON.stringify([prompt.sentence,"rewrite"])}`) : null) ||
          (draftScope === "feeding"
            ? localStorage.getItem(`lexipet_feeding_draft:${prompt.key}`)
            : null) ||
          "null",
      );
      if (
        !value ||
        !["words", "ready", "sentence", "keywords", "rewrite"].includes(
          value.stage,
        ) ||
        typeof value.typed !== "string" ||
        typeof value.rewrite !== "string" ||
        !value.answers ||
        typeof value.answers !== "object" ||
        targets.some(
          (t) =>
            value.answers[t.id] != null &&
            typeof value.answers[t.id] !== "string",
        )
      )
        return null;
      const anchors = Array.isArray(value.anchors)
        ? value.anchors.filter(
            (id: unknown) =>
              Number.isInteger(id) && tokens.some((token) => token.id === id),
          )
        : [];
      const attempted =
        acceptWordAttempts && Array.isArray(value.attempted)
          ? value.attempted.filter((id: unknown) =>
              targets.some((t) => t.id === id),
            )
          : [];
      const complete = targets.every(
        (t) =>
          attempted.includes(t.id) ||
          matches(t.answer, value.answers[t.id] || ""),
      );
      return {
        ...value,
        recallOutcomes: recallReview
          ? Object.fromEntries(
              prompt.members.flatMap((member) => {
                const outcome = value.recallOutcomes?.[member.word.id];
                return ["recalled", "struggled", "unreviewed"].includes(outcome)
                  ? [[member.word.id, outcome]]
                  : [];
              }),
            )
          : {},
        attempted,
        anchors,
        stage: !complete
          ? "words"
          : value.stage === "keywords"
            ? "ready"
            : value.stage,
        hints: Array.isArray(value.hints)
          ? value.hints.filter((id: unknown) =>
              prompt.members.some((member) => member.word.id === id),
            )
          : [],
      };
    } catch {
      return null;
    }
  };
  const [draft] = useState(readDraft);
  const [practiceId] = useState<string>(
    draft?.practiceId || crypto.randomUUID(),
  );
  const observedValues = useRef<Record<string, string>>({ ...draft?.answers });
  const onError = (error: ErrorRecord) =>
    rawOnError?.({
      ...error,
      practiceId,
      inputCondition:
        error.mode === "full-sentence"
          ? "copy"
          : targets.some(
                (t) => t.wordId === error.wordId && reencoding.includes(t.id),
              )
            ? "reencoding"
            : "hidden",
    });
  useEffect(() => () => flushTypingEvidence(), []);
  const [stage, setStage] = useState<Stage>(
    draft?.stage || initialStage || (targets.length ? "words" : "ready"),
  );
  const [answers, setAnswers] = useState<Record<string, string>>(
    draft?.answers || {},
  );
  const [recallOutcomes, setRecallOutcomes] = useState<
    Record<string, RecallOutcome>
  >(
    recallReview
      ? { ...(draft?.recallOutcomes || {}), ...initialRecallOutcomes }
      : {},
  );
  useEffect(() => {
    if (recallReview) onRecallChange?.(recallOutcomes);
  }, [recallOutcomes]);
  const [attempted, setAttempted] = useState<string[]>(draft?.attempted || []);
  const [focusedWord, setFocusedWord] = useState<string>();
  const [typed, setTyped] = useState<string>(draft?.typed || "");
  const [anchors, setAnchors] = useState<number[]>(draft?.anchors || []);
  const [anchorsInitialized, setAnchorsInitialized] = useState<boolean>(
    draft?.anchorsInitialized ??
      (draft?.stage === "keywords" || draft?.stage === "rewrite"),
  );
  useEffect(() => {
    if (stage === "words" || anchorsInitialized) return;
    setAnchors(
      initialAnchorTexts !== undefined ? tokens.filter(token=>initialAnchorTexts.some(text=>text.toLowerCase()===token.text.toLowerCase())).map(token=>token.id) : suggestKeywordAnchors(
        prompt.sentence,
        [],
        keywordLexicalHints(tokens.map((t) => t.text)),
      ),
    );
    setAnchorsInitialized(true);
  }, [stage, anchorsInitialized, prompt.key]);
  const [hints, setHints] = useState<string[]>(draft?.hints || []);
  const [feedingHints, setFeedingHints] = useState<string[]>([]);
  const [selectingAnchors, setSelectingAnchors] = useState(!!initialStage && !draft?.rewrite);
  const [reencoding, setReencoding] = useState<string[]>(
    acceptWordAttempts && Array.isArray(draft?.reencoding)
      ? draft.reencoding.filter((id: unknown) =>
          targets.some((target) => target.id === id),
        )
      : [],
  );
  const [rewrite, setRewrite] = useState<string>(draft?.rewrite || "");
  const [comparing, setComparing] = useState(
    draft?.stage === "rewrite" && draft?.comparing === true,
  );
  const [referenceViews, setReferenceViews] = useState<number>(
    Number.isInteger(draft?.referenceViews) ? draft.referenceViews : 0,
  );
  const [insight, setInsight] = useState<string>();
  const previousStage = useRef(stage);
  useEffect(() => {
    if (
      previousStage.current !== stage &&
      (stage === "sentence" || stage === "keywords")
    )
      companionSignal({ type: "input_completed" });
    previousStage.current = stage;
  }, [stage]);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<RewriteEvaluation>(() => scoredRewriteSchema.safeParse(draft?.scoredFeedback).data);
  const [clinicFeedback, setClinicFeedback] = useState<ClinicFeedback>(() => writingFeedbackSchema.safeParse(draft?.clinicFeedback).data);
  const [error, setError] = useState("");
  const active = useRef(true);
  const saved = useRef(false);
  const rewriteInput = useRef<HTMLTextAreaElement>(null);
  const practiceSection = useRef<HTMLElement>(null);
  const wordInputs = useRef<Record<string, HTMLInputElement>>({});
  const inputMemory = useRef<{node: HTMLInputElement | HTMLTextAreaElement; start: number | null; end: number | null}>();
  const restorePracticeFocus = () => {
    if (insight) return;
    const old = inputMemory.current;
    const target = stage === "rewrite" ? rewriteInput.current
      : stage === "words" ? (old?.node.isConnected ? old.node : (Object.values(wordInputs.current) as HTMLInputElement[]).find(n => n.isConnected))
      : practiceSection.current;
    target?.focus({preventScroll: true});
    if (old && target === old.node && old.start !== null) old.node.setSelectionRange(old.start, old.end);
  };
  useEffect(() => {
    const capture = () => {
      const n = document.activeElement;
      if ((n instanceof HTMLInputElement || n instanceof HTMLTextAreaElement) && practiceSection.current?.contains(n))
        inputMemory.current = {node:n, start:n.selectionStart, end:n.selectionEnd};
    };
    const space = (event: KeyboardEvent) => {
      if (event.key !== " " || event.repeat || event.defaultPrevented || event.isComposing || event.keyCode === 229 || event.ctrlKey || event.metaKey || event.altKey || insight) return;
      if ((event.target as HTMLElement)?.closest("input,textarea,select,button,a,summary,[contenteditable=true],[role=dialog],[role=button]")) return;
      event.preventDefault(); restorePracticeFocus();
    };
    document.addEventListener("pointerdown", capture, true);
    window.addEventListener("keydown", space);
    return () => {document.removeEventListener("pointerdown",capture,true);window.removeEventListener("keydown",space);};
  }, [stage, insight]);
  const wasInspecting=useRef(false);
  useEffect(() => { const closing=wasInspecting.current && !insight; wasInspecting.current=!!insight; if (closing) { const id=requestAnimationFrame(restorePracticeFocus); return ()=>cancelAnimationFrame(id); } }, [insight]);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      reportTypingProgress("", {
        answerVisibility: "hidden",
        inputMode: "free",
      });
      onProgress?.("");
    };
  }, []);
  useEffect(() => {
    if (saved.current) return;
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          stage,
          practiceId,
          answers,
          typed,
          anchors,
          anchorsInitialized,
          hints,
          rewrite,
          comparing,
          referenceViews,
          attempted,
          recallOutcomes,
          reencoding,
          scoredFeedback: feedback && "document" in feedback ? feedback : undefined,
          clinicFeedback,
        }),
      );
    } catch {
      setError(
        tUi("Draft could not be saved. Keep this page open until you finish."),
      );
    }
  }, [
    storageKey,
    stage,
    answers,
    typed,
    anchors,
    anchorsInitialized,
    hints,
    rewrite,
    comparing,
    referenceViews,
    attempted,
    recallOutcomes,
    reencoding,
    feedback,
    clinicFeedback,
  ]);
  useEffect(() => {
    if (stage === "rewrite" && !busy && !initialStage) rewriteInput.current?.focus();
    if (stage === "ready" || stage === "keywords")
      practiceSection.current?.focus();
  }, [stage, busy]);
  useEffect(() => {
    const unresolved = targets.filter(
      (target) =>
        !attempted.includes(target.id) &&
        !matches(target.answer, answers[target.id] || ""),
    );
    const next =
      unresolved.find((target) => target.id === focusedWord) || unresolved[0];
    const copyingWord =
      stage === "words" && !!next && reencoding.includes(next.id);
    const task = {
      answerVisibility:
        stage === "sentence" || copyingWord
          ? ("visible" as const)
          : ("hidden" as const),
      inputMode:
        stage === "sentence" || copyingWord
          ? ("copy" as const)
          : stage === "words"
            ? ("recall" as const)
            : ("free" as const),
    };
    const nextChar =
      stage === "sentence"
        ? prompt.sentence[typed.length] || ""
        : copyingWord
          ? next.answer[(answers[next.id] || "").length] || ""
          : "";
    reportTypingProgress(nextChar, task);
    onProgress?.(nextChar, task);
  }, [stage, typed, answers, attempted, reencoding, focusedWord, prompt.key]);
  const hint = (id: string) => {
    if (recallReview && stage === "words")
      setRecallOutcomes((previous) =>
        previous[id] ? previous : { ...previous, [id]: "struggled" },
      );
    if (stage === "words")
      setHints((previous) => [...new Set([...previous, id])]);
  };
  const change = (
    target: (typeof targets)[number],
    value: string,
    composing = false,
  ) => {
    if (!composing) {
      const before = observedValues.current[target.id] || "";
      let pos = 0;
      while (
        pos < before.length &&
        pos < value.length &&
        before[pos] === value[pos]
      )
        pos++;
      observeTypedValue(
        practiceId,
        target.id,
        reencoding.includes(target.id) ? "reencoding" : "hidden",
        target.answer,
        before,
        value,
      );
      for (let i = pos; i < value.length; i++)
        if (value[i].toLowerCase() !== target.answer[i]?.toLowerCase())
          onError(
            typingError({
              target: target.answer,
              targetWord:
                prompt.members.find((m) => m.word.id === target.wordId)?.word
                  .word || "",
              actual: value[i],
              position: i,
              timestamp: Date.now(),
              wordId: target.wordId,
              context: prompt.sentence,
              mode: "quick-feeding",
            }),
          );
      observedValues.current[target.id] = value;
    }
    if (acceptWordAttempts) {
      setAnswers((previous) => ({ ...previous, [target.id]: value }));
      if (!composing && value.length >= target.answer.length)
        submitAttempt(target, value);
      return;
    }
    const previous = answers[target.id] || "";
    const next = { ...answers, [target.id]: value };
    if (recallReview && matches(target.answer, value)) {
      setRecallOutcomes((previous) => ({
        ...previous,
        [target.wordId]:
          previous[target.wordId] ||
          (hints.includes(target.wordId) ? "struggled" : "recalled"),
      }));
    }
    setAnswers(next);
    if (targets.every((t) => matches(t.answer, next[t.id] || "")))
      setStage("ready");
    else if (matches(target.answer, value)) {
      const remaining = targets.find(
        (t) => !matches(t.answer, next[t.id] || ""),
      );
      if (remaining) wordInputs.current[remaining.id]?.focus();
    }
  };
  const resolveRecall = (
    target: (typeof targets)[number],
    forgot = false,
    skip = false,
  ) => {
    if (!recallReview) return;
    const value = answers[target.id] || "";
    setRecallOutcomes((previous) => ({
      ...previous,
      [target.wordId]:
        previous[target.wordId] ||
        (skip
          ? "unreviewed"
          : forgot || !matches(target.answer, value)
            ? "struggled"
            : "recalled"),
    }));
    const next = { ...answers, [target.id]: target.answer };
    setAnswers(next);
    if (targets.every((t) => matches(t.answer, next[t.id] || "")))
      setStage("ready");
    else {
      const remaining = targets.find(
        (t) => !matches(t.answer, next[t.id] || ""),
      );
      if (remaining) wordInputs.current[remaining.id]?.focus();
    }
  };
  const submitAttempt = (
    target: (typeof targets)[number],
    value = answers[target.id] || "",
  ) => {
    if (attempted.includes(target.id)) return;
    if (!value) {
      setAnswers((previous) => ({ ...previous, [target.id]: "" }));
      setReencoding((previous) => [...new Set([...previous, target.id])]);
      setHints((previous) => [...new Set([...previous, target.wordId])]);
      wordInputs.current[target.id]?.focus();
      return;
    }
    const member = prompt.members.find((m) => m.word.id === target.wordId)!;
    if (value.length < target.answer.length)
      observeTypedValue(
        practiceId,
        target.id,
        "hidden",
        target.answer,
        value,
        value.padEnd(target.answer.length, "\u0000"),
      );
    for (
      let position = value.length;
      position < target.answer.length;
      position++
    ) {
      if (
        (value[position] || "").toLowerCase() ===
        (target.answer[position] || "").toLowerCase()
      )
        continue;
      const record = typingError({
        target: target.answer,
        targetWord: member.word.word,
        actual: value[position] || "",
        position,
        timestamp: Date.now(),
        wordId: target.wordId,
        context: prompt.sentence,
        mode: "quick-feeding",
      });
      onError?.({
        ...record,
        category: !value ? "memory" : "mechanical",
        operation: !value ? "recall" : record.operation,
        note: `Typed: ${value || "(skipped)"}; correct: ${target.answer}`,
      });
    }
    if (!value)
      setHints((previous) => [...new Set([...previous, target.wordId])]);
    const done = [...attempted, target.id];
    const nextAnswers = { ...answers, [target.id]: value };
    setAttempted(done);
    setAnswers(nextAnswers);
    const remaining = targets.find(
      (t) =>
        !done.includes(t.id) && !matches(t.answer, nextAnswers[t.id] || ""),
    );
    if (remaining) wordInputs.current[remaining.id]?.focus();
    else if (targets.every((t) => matches(t.answer, nextAnswers[t.id] || "")))
      setStage("ready");
    else setStage("ready");
  };
  const recordSentenceMistake = (actual: string, position: number) =>
    onError?.(
      typingError({
        target: prompt.sentence,
        targetWord: prompt.selected.word,
        actual,
        position,
        timestamp: Date.now(),
        wordId: prompt.selected.id,
        context: prompt.sentence,
        mode: "full-sentence",
      }),
    );
  const beginCopy = (input: string) => {
    observeTypedValue(
      practiceId,
      "sentence",
      "copy",
      prompt.sentence,
      typed,
      typed + input,
    );
    const progress = advanceInlineTyping(prompt.sentence, typed, input);
    progress.mistakes.forEach((m) =>
      recordSentenceMistake(m.actual, m.position),
    );
    setTyped(progress.value);
    setStage(progress.complete ? "rewrite" : "sentence");
  };
  const readyKey = (event: React.KeyboardEvent<HTMLElement>) => {
    if (stage !== "ready" && stage !== "keywords") return;
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    const element = event.target as HTMLElement;
    if (
      element.closest("input,textarea,select,a,summary,[contenteditable=true]")
    )
      return;
    if (
      element.closest("button") &&
      (event.key === " " || event.key === "Enter")
    )
      return;
    if (event.key.length === 1) {
      event.preventDefault();
      beginCopy(event.key);
    } else if (event.key === "Backspace" && typed) {
      event.preventDefault();
      setTyped(typed.slice(0, -1));
      setStage("sentence");
    }
  };
  const check = async () => {
    if (busy || !rewrite.trim()) return;
    if (!/[\p{L}\p{N}]/u.test(rewrite)) {setError(tUi('Enter a complete thought with words, not punctuation alone.'));return;}
    setComparing(true);
    setBusy(true);
    setError("");
    try {
      const anchorTexts = tokens
        .filter((t) => anchors.includes(t.id))
        .map((t) => t.text);
      if (clinicFeedbackMode) {
        const doc = await evaluateClinicSentence(prompt.sentence, rewrite, anchorTexts, sourceArticle);
        if (active.current) {
          setClinicFeedback(doc);
          setFeedback(undefined);
        }
      } else {
        const result = await evaluateSentence(
          prompt.sentence,
          rewrite,
          anchorTexts,
          draftScope === "feeding" ? "feeding" :
            draftScope.startsWith("clinic-") ? "writing-clinic" :
            draftScope.startsWith("studio-") ? "studio.free-practice" : "companion",
        );
        if (active.current) {
          setFeedback(result);
          setClinicFeedback(undefined);
        }
      }
      void refreshPublicAiAccess();
    } catch (e) {
      if (active.current)
        setError(e instanceof Error ? e.message : tUi("Try again later."));
    } finally {
      if (active.current) setBusy(false);
    }
  };
  const finish = () => {
    if (saved.current || !rewrite.trim()) return;
    saved.current = true;
    flushTypingEvidence();
    try {
      onComplete({
        practiceId,
        rewrite,
        feedback,
        clinicFeedback,
        anchors: tokens
          .filter((t) => anchors.includes(t.id))
          .map((t) => t.text),
        hintedWordIds: hints,
        referenceViews,
        typedSentence: typed,
        sentenceTypingCompleted: typed === prompt.sentence,
        recallOutcomes: recallReview ? recallOutcomes : undefined,
      });
      localStorage.removeItem(storageKey);
      if (draftScope === "feeding")
        localStorage.removeItem(`lexipet_feeding_draft:${prompt.key}`);
    } catch {
      saved.current = false;
      setError(
        tUi("Your practice could not be saved. Your draft is still here; please try Save again."),
      );
    }
  };
  const nextStep = () => {
    if (saved.current || (busy && stage !== "rewrite")) return;
    if (stage === "words") {
      if (recallReview) {
        const focused = targets.find(
          (t) => wordInputs.current[t.id] === document.activeElement,
        );
        if (focused) {
          resolveRecall(focused);
          return;
        }
      }
      const next = targets.find(
        (t) =>
          !attempted.includes(t.id) && !matches(t.answer, answers[t.id] || ""),
      );
      if (next) wordInputs.current[next.id]?.focus();
      else setStage("ready");
    } else if (
      stage === "sentence" ||
      stage === "ready" ||
      stage === "keywords"
    ) {
      setStage("rewrite");
    } else if (rewrite.trim()) {
      if (comparing) finish();
      else setComparing(true);
    }
  };
  const handleEnter = (event: React.KeyboardEvent<HTMLElement>) => {
    if (
      event.key !== "Enter" ||
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229 ||
      event.shiftKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey
    )
      return;
    // Keep secondary controls' native keyboard actions, such as AI and keyword changes.
    const target = event.target as HTMLElement;
    if (target.closest("summary,a,select")) return;
    const button = target.closest("button");
    if (
      button &&
      !button.hasAttribute("data-flow-next") &&
      !button.hasAttribute("aria-pressed")
    )
      return;
    event.preventDefault();
    if (event.repeat) return;
    nextStep();
  };
  const selectedInsight = prompt.members.find((m) => m.word.id === insight);
  let cursor = 0;
  const blanks: React.ReactNode[] = [];
  for (const slot of prompt.slots) {
    blanks.push(prompt.sentence.slice(cursor, slot.position));
    blanks.push(
      acceptWordAttempts ? (
        <LetterWordInput
          inlineHelp={false}
          key={slot.id}
          id={slot.id}
          onFocus={() => setFocusedWord(slot.id)}
          answer={slot.answer}
          value={answers[slot.id] || ""}
          resolved={attempted.includes(slot.id)}
          reencoding={reencoding.includes(slot.id)}
          autoFocus={slot.id === "0"}
          onChange={(value, composing) => change(slot, value, composing)}
          onSubmit={() => submitAttempt(slot)}
          onShowWord={() => submitAttempt(slot, "")}
          inputRef={(element) => {
            if (element) wordInputs.current[slot.id] = element;
          }}
        />
      ) : (
        <input
          key={slot.id}
          ref={(element) => {
            if (element) wordInputs.current[slot.id] = element;
          }}
          aria-label={tUi("Missing word {id}",{id:slot.id})}
          autoFocus={slot.id === "0"}
          autoComplete="off"
          spellCheck={false}
          value={answers[slot.id] || ""}
          onChange={(event) => change(slot, event.target.value)}
          className="inline-block border-b-2 border-indigo-400 bg-indigo-50 px-2 mx-1 outline-none text-indigo-900"
          style={{
            width: `${Math.max(6, slot.answer.length + 2)}ch`,
            maxWidth: "90%",
          }}
        />
      ),
    );
    cursor = slot.position + slot.answer.length;
  }
  blanks.push(prompt.sentence.slice(cursor));
  const renderTokens = (masked: boolean, comparison = false) => (
    <KeywordSentence
      sentence={prompt.sentence}
      anchors={anchors}
      mode={comparison ? "compare" : masked ? "masked" : "select"}
      onReveal={() => setReferenceViews((value) => value + 1)}
      onToggle={(id) =>
        setAnchors((previous) =>
          previous.includes(id)
            ? previous.filter((value) => value !== id)
            : [...previous, id],
        )
      }
    />
  );
  const [suggestMin, suggestMax] =
    keywordSuggestion || anchorSuggestion(tokens.length);
  return (
    <div className="space-y-5" data-sentence-flow={stage}>
      <header className="bg-white rounded-3xl p-6 border space-y-4">
        <h2 className="text-2xl font-bold text-indigo-900">{title}</h2>
        <div className="flex flex-wrap gap-4">
          {prompt.members.map((member, index) => (
            <div
              key={member.word.id}
              className="flex items-center gap-3 rounded-2xl bg-slate-50 px-4 py-3"
            >
              {stage === "words" ? (
                <div className="space-y-2">
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-slate-400"> {tUi("Collected word")} {index + 1}
                    </span>
                    <button
                      aria-label={tUi("Hint {n}",{n:index+1})}
                      onClick={() => {
                        hint(member.word.id);
                        requestAnimationFrame(restorePracticeFocus);
                        setFeedingHints((previous) =>
                          previous.includes(member.word.id)
                            ? previous.filter((id) => id !== member.word.id)
                            : [...previous, member.word.id],
                        );
                      }}
                      className="text-sm text-indigo-600"
                    > {tUi("Hint")} </button>
                  </div>
                  {feedingHints.includes(member.word.id) && (
                    <FeedingHint word={member.word}
                      revealed={targets.filter(t => t.wordId === member.word.id && reencoding.includes(t.id)).map(t => t.answer).join(" / ")}
                      onReveal={() => {
                        targets.filter(t => t.wordId === member.word.id).forEach(t => submitAttempt(t, ""));
                        const target = targets.find(t => t.wordId === member.word.id);
                        requestAnimationFrame(() => {
                          if (target) { const node = wordInputs.current[target.id]; node?.focus(); if(node) inputMemory.current={node,start:node.value.length,end:node.value.length}; }
                        });
                      }} />
                  )}
                </div>
              ) : (
                <>
                  <span
                    aria-label={
                      stage === "words" ? tUi("Hidden target word") : undefined
                    }
                    aria-hidden={stage === "words"}
                    className="text-2xl font-bold text-indigo-900"
                    style={
                      stage === "words"
                        ? { filter: "blur(6px)", userSelect: "none" }
                        : undefined
                    }
                  >
                    {member.word.word}
                  </span>
                  <button
                    aria-label={tUi("Hear target word")}
                    onClick={() => {
                      hint(member.word.id);
                      speakText(member.word.originalForm || member.word.word);
                    }}
                    className="text-indigo-600 p-2"
                  >
                    <i className="fas fa-volume-up" aria-hidden="true" />
                  </button>
                  <button
                    onClick={() => {
                      hint(member.word.id);
                      setInsight(member.word.id);
                    }}
                    className="text-indigo-700 text-sm font-semibold px-2 py-2"
                  > {tUi("Insight")} </button>
                </>
              )}
            </div>
          ))}
        </div>
        {onChooseContext && (
          <ContextPicker
            word={prompt.selected}
            hideSentence
            value={
              prompt.members.find((m) => m.word.id === prompt.selected.id)
                ?.contextId || ""
            }
            onChange={onChooseContext}
            disabled={busy}
          />
        )}
        {onDeleteContext && (
          <div className="flex flex-wrap gap-4">
            {prompt.members
              .filter((member) => member.contextId)
              .map((member, index) => (
                <div key={member.word.id} className="text-xs text-slate-500">
                  <span className="mr-2">
                    {stage === "words"
                      ? tUi("Collected word {n}",{n:index+1})
                      : member.word.word}{" "} {tUi("· current context")} </span>
                  <DeleteContextButton
                    wordId={member.word.id}
                    contextId={member.contextId!}
                    onDelete={onDeleteContext}
                  />
                </div>
              ))}
          </div>
        )}
        {!initialStage && <ol
          className="flex flex-wrap gap-3 text-xs text-slate-500"
          aria-label={tUi("Practice steps")}
        >
          {(
            [
              ["words", tUi("Complete words")],
              ["ready", tUi("Type or rewrite")],
              ["rewrite", tUi("Rewrite")],
            ] as const
          ).map(([id, label], index) => (
            <li
              key={id}
              aria-current={stage === id ? "step" : undefined}
              className={stage === id ? "text-indigo-700 font-bold" : ""}
            >
              {index + 1} · {label}
            </li>
          ))}
        </ol>}
      </header>
      <section
        ref={practiceSection}
        tabIndex={stage === "words" ? -1 : 0}
        className="bg-white border rounded-3xl p-6 space-y-4 outline-none"
        onKeyDown={(event) => {
          readyKey(event);
          handleEnter(event);
        }}
        onCompositionEnd={(event) => {
          if (
            (stage === "ready" || stage === "keywords") &&
            !(event.target as HTMLElement).closest(
              "input,textarea,[contenteditable=true]",
            ) &&
            event.data
          )
            beginCopy(event.data);
        }}
      >
        {stage === "words" && (
          <>
            <h3 className="font-bold text-indigo-900"> {tUi("Complete the collected words")} </h3>
            <p className="text-2xl leading-loose">{blanks}</p>
            {prompt.missing.map((member) => (
              <label className="block" key={member.word.id}> {tUi("Target word")} {""}
                {acceptWordAttempts ? (
                  <LetterWordInput
          inlineHelp={false}
                    id={member.word.id}
                    onFocus={() => setFocusedWord(member.word.id)}
                    answer={
                      targets.find((t) => t.id === member.word.id)!.answer
                    }
                    value={answers[member.word.id] || ""}
                    resolved={attempted.includes(member.word.id)}
                    reencoding={reencoding.includes(member.word.id)}
                    onShowWord={() =>
                      submitAttempt(
                        targets.find((target) => target.id === member.word.id)!,
                        "",
                      )
                    }
                    onChange={(value, composing) =>
                      change(
                        targets.find((t) => t.id === member.word.id)!,
                        value,
                        composing,
                      )
                    }
                    onSubmit={() =>
                      submitAttempt(
                        targets.find((t) => t.id === member.word.id)!,
                      )
                    }
                    inputRef={(element) => {
                      if (element) wordInputs.current[member.word.id] = element;
                    }}
                  />
                ) : (
                  <input
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={tUi("Missing word {id}",{id:member.word.id})}
                    ref={(element) => {
                      if (element) wordInputs.current[member.word.id] = element;
                    }}
                    value={answers[member.word.id] || ""}
                    onChange={(e) =>
                      change(
                        targets.find((t) => t.id === member.word.id)!,
                        e.target.value,
                      )
                    }
                    className="border-b-2 border-indigo-400 bg-indigo-50 p-2 mx-2"
                  />
                )}
              </label>
            ))}
            {recallReview && (
              <div className="flex flex-wrap gap-3">
                {targets
                  .filter(
                    (target) =>
                      !matches(target.answer, answers[target.id] || ""),
                  )
                  .map((target) => (
                    <div
                      key={target.id}
                      className="flex gap-2 items-center text-sm"
                    >
                      <span> {tUi("Target")}{" "}
                        {Number.isNaN(Number(target.id))
                          ? "word"
                          : Number(target.id) + 1}
                      </span>
                      <button
                        className="border rounded-lg px-3 py-2"
                        onClick={() => resolveRecall(target)}
                      > {tUi("Submit target")} </button>
                      <button
                        className="text-slate-500 px-3 py-2"
                        onClick={() => resolveRecall(target, true)}
                      > {tUi("Forgot")} </button>
                      <button
                        className="text-slate-500 px-3 py-2"
                        onClick={() => resolveRecall(target, false, true)}
                      > {tUi("Skip target")} </button>
                    </div>
                  ))}
              </div>
            )}
            <p className="text-xs text-slate-500">
              {acceptWordAttempts
                ? tUi("One box per letter. A full attempt is checked automatically; Enter submits early. Wrong answers are recorded and shown correctly, so you can keep going.")
                : tUi("Complete all blanks to continue automatically. Open Hint for a definition, pronunciation or optional Chinese meaning.")}
            </p>
            {acceptWordAttempts &&
              targets.every(
                (t) =>
                  attempted.includes(t.id) ||
                  matches(t.answer, answers[t.id] || ""),
              ) && (
                <button
                  data-flow-next
                  onClick={nextStep}
                  className="bg-indigo-600 text-white rounded-xl px-5 py-3"
                > {tUi("Continue to Sentence")} </button>
              )}
          </>
        )}
        {stage !== "words" && (
          <>
            {(stage === "ready" || stage === "keywords") &&
              targets.some(
                (t) =>
                  attempted.includes(t.id) &&
                  !matches(t.answer, answers[t.id] || ""),
              ) && (
                <div
                  aria-label={tUi("Word attempt comparison")}
                  className="text-sm rounded-xl bg-amber-50 p-3 space-y-1"
                >
                  {targets
                    .filter(
                      (t) =>
                        attempted.includes(t.id) &&
                        !matches(t.answer, answers[t.id] || ""),
                    )
                    .map((t) => (
                      <p key={t.id}> {tUi("Your attempt:")}{" "}
                        <span className="font-mono">
                          {[...(answers[t.id] || "—")].map((c, i) => (
                            <span
                              key={i}
                              className={
                                c.toLowerCase() !== t.answer[i]?.toLowerCase()
                                  ? "bg-rose-100 text-rose-700"
                                  : ""
                              }
                            >
                              {c}
                            </span>
                          ))}
                        </span>
                        {" → "}
                        <strong>{t.answer}</strong>
                      </p>
                    ))}
                </div>
              )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-bold text-indigo-900">
                {stage === "rewrite"
                  ? tUi("Make it your own")
                  : stage === "sentence"
                    ? tUi("Type directly on the sentence")
                    : tUi("Your sentence")}
              </h3>
              {stage === "sentence" && (
                <button
                  type="button"
                  className="text-sm text-indigo-700 underline"
                  onClick={() => rewriteInput.current?.focus()}
                > {tUi("Rewrite instead")} </button>
              )}
            </div>
            {stage === "sentence" ? (
              <InlineTyping
                practiceId={practiceId}
                text={prompt.sentence}
                value={typed}
                onChange={setTyped}
                onComplete={() => setStage("rewrite")}
                onMistake={recordSentenceMistake}
              />
            ) : (!hideSourceUntilCompare || comparing) && (
              <p
                className="text-2xl leading-loose"
                aria-label={
                  stage === "rewrite"
                    ? comparing
                      ? tUi("Original sentence for comparison")
                      : tUi("Original with chosen keywords visible")
                    : tUi("Choose keyword anchors")
                } data-ui-role={
                  stage === "rewrite"
                    ? comparing
                      ? "Original sentence for comparison"
                      : "Original with chosen keywords visible"
                    : "Choose keyword anchors"
                }
              >
                {renderTokens(
                  stage === "rewrite" && !comparing && !(initialStage && selectingAnchors),
                  stage === "rewrite" && comparing,
                )}
              </p>
            )}
            {(stage === "ready" || stage === "keywords") && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                <span> {tUi("Type on the sentence, or rewrite below. Click words to adjust anchors.")} </span>
                <span>
                  {anchors.length} {tUi("selected · suggested")} {suggestMin}–
                  {suggestMax}
                </span>
              </div>
            )}
            {stage === "rewrite" && !hideSourceUntilCompare && (
              <div className="flex flex-wrap gap-3 items-center text-xs text-slate-500">
                <button
                  type="button"
                  className="text-indigo-700 underline"
                  disabled={busy}
                  onClick={() => {
                    setComparing(false);
                    setFeedback(undefined);
                    setClinicFeedback(undefined);
                    if (initialStage) setSelectingAnchors(value => !value);
                    else setStage("ready");
                  }}
                >
                  {initialStage && selectingAnchors ? tUi("Keep these keywords") : tUi("Change keywords")}
                </button>
                {!initialStage && <button
                  type="button"
                  className="text-indigo-700 underline"
                  disabled={busy}
                  onClick={() => setStage("sentence")}
                >{tUi("Continue sentence typing")}</button>}
                <span> {tUi("Try new expressions for your keywords; click blurred words to look back.")} </span>
              </div>
            )}
            {comparing && stage === "rewrite" && (
              <p className="text-sm text-indigo-700" role="status"> {tUi("The original is visible again. Compare with your rewrite; AI feedback is optional.")} </p>
            )}
            <textarea
              ref={rewriteInput}
              aria-label={tUi("Your rewrite")}
              value={rewrite}
              maxLength={15000}
              onFocus={() => {
                setSelectingAnchors(false);
                if (stage !== "rewrite") setStage("rewrite");
              }}
              onChange={(event) => {
                setRewrite(event.target.value);
                setFeedback(undefined);
                setClinicFeedback(undefined);
              }}
              disabled={busy}
              placeholder={tUi("Rewrite this sentence in your own words…")}
              className="w-full h-32 border rounded-xl p-4 focus:ring-2 focus:ring-indigo-200 outline-none"
            />
            {stage === "rewrite" && (
              <>
                {matches(prompt.sentence, rewrite) && (
                  <p className="text-amber-700 text-sm"> {tUi("This matches the original. Try a different expression if you can; this is guidance, not a score.")} </p>
                )}
                <div className="flex flex-wrap gap-3">
                  <button
                    data-flow-next
                    onClick={nextStep}
                    disabled={!rewrite.trim() || saved.current}
                    className="bg-indigo-600 text-white rounded-xl px-5 py-3 disabled:opacity-40"
                  >
                    {comparing ? tUi("Save & Continue") : tUi("Finish Rewrite")}
                  </button>
                  {feedbackSource === "api" && (
                    <button
                      onClick={check}
                      disabled={(PUBLIC_DEMO && !aiAvailable) || !allowAiFeedback || !rewrite.trim() || busy} hidden={!allowAiFeedback}
                      className="border rounded-xl px-5 py-3 disabled:opacity-40"
                    >
                      {busy ? tUi("Checking…") : tUi("Optional AI Feedback")}
                    </button>
                  )}
                  {feedbackSource === "google" && clinicFeedbackMode && (
                    <GoogleExternalAi
                      testId="clinic-sentence-google"
                      gatewayTask={{featureId:"clinic.sentence",input:{original:prompt.sentence,writing:rewrite,anchors:tokens.filter(t=>anchors.includes(t.id)).map(t=>t.text),language:getInterfaceLanguage()}}}
                      title={tUi("Google AI · sentence feedback")}
                      prompt={clinicFeedbackPrompt(
                        "sentence",
                        getInterfaceLanguage() as "en" | "zh-CN",
                        {
                          original: prompt.sentence,
                          writing: rewrite,
                          anchors: tokens
                            .filter((t) => anchors.includes(t.id))
                            .map((t) => t.text),
                          taskType: "sentence",
                          language: getInterfaceLanguage(),
                        },
                      )}
                      validate={(raw) =>
                        validateClinicReply(raw, {
                          writing: rewrite,
                          taskType: "sentence",
                          language: getInterfaceLanguage() as "en" | "zh-CN",
                        })
                      }
                      onApply={(doc: ClinicFeedback) => {
                        setClinicFeedback(doc);
                        setFeedback(undefined);
                      }}
                    />
                  )}
                  {PERSONAL_GOOGLE_ENABLED && !clinicFeedbackMode && allowAiFeedback && (
                    <button
                      type="button"
                      className="border rounded-xl px-5 py-3 disabled:opacity-40"
                      disabled={!rewrite?.trim()}
                      onClick={() => window.open(
                        googleRewriteFeedbackUrl(prompt.sentence, rewrite, tokens.filter(t => anchors.includes(t.id)).map(t => t.text)),
                        "_blank",
                        "noopener,noreferrer",
                      )}
                    >
                      {tUi("Google AI Mode ↗")}
                    </button>
                  )}
                </div>
                {PUBLIC_DEMO && draftScope.startsWith("clinic-") && busy && <p role="status">{tUi("Feedback is optional. You can save and continue while it is being checked.")}</p>}
                {!PUBLIC_DEMO && <details className="text-xs text-slate-500">
                  <summary className="cursor-pointer"> {tUi("Keyboard & reference help")} </summary>
                  <p> {tUi("Enter reveals the original; Enter again saves. Shift+Enter adds a line. Blurred words may stay the same; try alternatives for selected keywords. Saving needs no AI.")} </p>
                </details>}
                {clinicFeedback && <ClinicFeedbackPanel document={clinicFeedback} density="compact" />}
                {feedback && <><RewriteFeedback feedback={feedback} />
                  {PUBLIC_DEMO && (feedback as any).aiFeedback && <p role="status" className="text-sm text-slate-700 whitespace-pre-wrap">{(feedback as any).aiFeedback.summary}</p>}
                </>}
              </>
            )}
          </>
        )}
      </section>
      {error && (
        <p role="alert" className={error.includes("AI 试用次数") ? "rounded-xl bg-slate-100 p-3 text-slate-700" : "text-red-700"}>
          {tUi(error)}
        </p>
      )}
      {selectedInsight && (
        <InsightPortal><div
          role="dialog"
          aria-label={tUi("Word insight")}
          className="fixed inset-0 bg-slate-900/60 z-[160] flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-3xl w-full max-w-2xl max-h-[85vh] flex flex-col">
            <header className="border-b border-slate-100 p-3 flex justify-end shrink-0">
              <button
                aria-label={tUi("Close Word Detail")}
                className="text-slate-400 text-2xl w-9 h-9"
                onClick={() => setInsight(undefined)}
              >
                ×
              </button>
            </header>
            <div className="p-6 overflow-auto">
              <InsightPanel
                allowAI={!recallReview}
                word={selectedInsight.word.word}
                savedContexts={
                  selectedInsight.word.contexts ||
                  (selectedInsight.contextId &&
                  selectedInsight.word.capturedAt > 0
                    ? contextsOf(selectedInsight.word)
                    : [])
                }
                sentence={prompt.sentence}
                initial={selectedInsight.word.analysis}
                sourceTitle={selectedInsight.word.sourceTitle}
                sourceUrl={selectedInsight.word.sourceUrl}
                collectedAt={selectedInsight.word.capturedAt}
                onSave={(analysis) =>
                  onSaveInsight?.(
                    selectedInsight.word.id,
                    selectedInsight.contextId,
                    analysis,
                  )
                }
              />
            </div>
          </div>
        </div></InsightPortal>
      )}
    </div>
  );
}
