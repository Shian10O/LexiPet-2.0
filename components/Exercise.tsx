import { useContext } from "react";
import { TutorialStorage } from "../services/tutorialSandbox";
import { usePracticeStorage } from "../services/tutorialSandbox";
import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useRef, useState } from "react";
import type {
  CapturedWord,
  PetStats,
  ErrorRecord,
  ReviewEvent,
  WordAnalysis,
} from "../types";
import type { TypingProgress } from "../services/typingGuidance";
import { companionSignal } from "../services/companionInteraction";
import {
  studioMaterials,
  materialForSource,
  studioBatch,
  newStudioSession,
  studioSessionKey,
  studioSessionSchema,
  type StudioMode,
  type StudioMaterial,
  type StudioSession,
} from "../services/studioPractice";
import { contextsOf, clozeFor, practiceWord } from "../services/learning";
import {
  observeTypedValue,
  flushTypingEvidence,
} from "../services/typingEvidence";
import { typingError } from "../services/errors";
import { speakText } from "../services/geminiService";
import { textPracticePrompt } from "../services/feeding";
import { useLexicalEntry } from "./LexicalCard";
import SentencePracticeFlow from "./SentencePracticeFlow";
import DigestionPractice from "./DigestionPractice";
import InlineTyping from "./InlineTyping";
interface Props {
  words: CapturedWord[];
  targetWord?: CapturedWord | null;
  rewriteSentence?: string;
  petStats: PetStats;
  initialTab?: StudioMode | "MUSCLE_MEMORY";
  onSelectMode?: (mode: StudioMode) => void;
  onRecordReview: (event: ReviewEvent) => void;
  onSaveInsight: (
    id: string,
    contextId: string | undefined,
    a: WordAnalysis,
  ) => void;
  onLearningErrors: (errors: ErrorRecord[]) => void;
  onKeyboardVisibility: (v: boolean) => void;
  onProgress?: TypingProgress;
  onComplete: (n?: number, keys?: string[]) => void;
}
const steps = ["COPY", "LISTEN", "TRANSLATE", "CLOZE"] as const;

const modes: StudioMode[] = ["WORD", "SENTENCE", "RECALL"];
const materialKey = (mode: StudioMode, id: string) =>
  "lexipet_studio_material_v1:" + mode + ":" + id;
export default function Exercise({
  words,
  targetWord,
  rewriteSentence,
  petStats,
  initialTab = "WORD",
  onSelectMode,
  onRecordReview,
  onSaveInsight,
  onLearningErrors,
  onKeyboardVisibility,
  onProgress,
  onComplete,
}: Props) {
  const localStorage = usePracticeStorage();
  const tutorial = !!useContext(TutorialStorage);
  const [activeTab, setActiveTab] = useState(initialTab);
  const [notice, setNotice] = useState("");
  const [storageError, setStorageError] = useState("");
  const [picker, setPicker] = useState(false),
    [query, setQuery] = useState(""),
    [filter, setFilter] = useState("recent");
  const [sessions, setSessions] = useState<Record<StudioMode, StudioSession>>(
    () =>
      Object.fromEntries(
        modes.map((mode) => {
          let saved: StudioSession | undefined;
          try {
            saved = studioSessionSchema.parse(
              JSON.parse(
                localStorage.getItem(studioSessionKey(mode)) || "null",
              ),
            );
          } catch {}
          let source: StudioMaterial | undefined;
          if (mode === initialTab) {
            if (mode === "WORD" && targetWord)
              source = studioMaterials([targetWord], "WORD")[0];
            else if (rewriteSentence)
              source = materialForSource(
                words,
                rewriteSentence,
                targetWord || undefined,
              );
          }
          if (source && saved?.batch[saved.index]?.id !== source.id) {
            try {
              if (saved)
                localStorage.setItem(
                  materialKey(mode, saved.batch[saved.index].id),
                  JSON.stringify(saved),
                );
            } catch {}
            saved = newStudioSession([source]);
          }
          return [
            mode,
            saved ||
              newStudioSession(
                source ? [source] : studioBatch(studioMaterials(words, mode)),
              ),
          ];
        }),
      ) as Record<StudioMode, StudioSession>,
  );
  const sessionsRef = useRef(sessions);
  sessionsRef.current = sessions;
  const [chineseVisible, setChineseVisible] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const mode: StudioMode = activeTab === "MUSCLE_MEMORY" ? "WORD" : activeTab;
  const session = sessions[mode],
    material = session.batch[session.index];
  const sourceWord =
    words.find((w) => w.id === material?.wordId) ||
    (targetWord?.id === material?.wordId ? targetWord : undefined);
  const currentWord = sourceWord
    ? {
        ...sourceWord,
        contextSentence: material.sentence,
        originalForm: clozeFor({
          ...sourceWord,
          contextSentence: material.sentence,
        }).answer,
      }
    : undefined;
  const step = steps[session.step];
  const lexical = useLexicalEntry(
    currentWord?.word || "",
    currentWord?.analysis.lexical,
    tutorial,
  );
  const save = (m: StudioMode, next: StudioSession, retainInput = false) => {
    try {
      localStorage.setItem(studioSessionKey(m), JSON.stringify(next));
      const updated = { ...sessionsRef.current, [m]: next };
      sessionsRef.current = updated;
      setSessions(updated);
      setStorageError("");
      return true;
    } catch {
      if (retainInput) {
        const updated = { ...sessionsRef.current, [m]: next };
        sessionsRef.current = updated;
        setSessions(updated);
      }
      setStorageError(
        tUi("This draft could not be saved. Keep this page open and retry before changing material."),
      );
      return false;
    }
  };
  useEffect(() => {
    for (const m of modes)
      if (!localStorage.getItem(studioSessionKey(m)))
        save(m, sessionsRef.current[m]);
  }, []);
  useEffect(() => {
    setActiveTab(initialTab);
    setPicker(false);
  }, [initialTab]);
  useEffect(() => {
    onKeyboardVisibility(true);
  }, [activeTab]);
  useEffect(() => () => { if (!tutorial) flushTypingEvidence(); }, [tutorial]);
  useEffect(() => {
    setChineseVisible(false);
    if (mode === "WORD") field.current?.focus();
  }, [mode, material?.id, session.step]);
  useEffect(() => {
    if (mode === "RECALL" || activeTab === "MUSCLE_MEMORY") return;
    const visible = mode === "SENTENCE" || step === "COPY";
    const target =
      mode === "SENTENCE"
        ? material?.sentence
        : step === "CLOZE" && currentWord
          ? clozeFor(currentWord).answer
          : currentWord?.word;
    onProgress?.(visible ? target?.[session.input.length] || "" : "", {
      answerVisibility: visible ? "visible" : "hidden",
      inputMode: visible ? "copy" : "recall",
    });
  }, [mode, material?.id, session.step, session.input]);
  // Bootstrap an empty pool once asynchronous source data arrives; never reset an active snapshot.
  useEffect(() => {
    for (const m of modes)
      if (!sessionsRef.current[m].batch.length && words.length)
        save(m, newStudioSession(studioBatch(studioMaterials(words, m))));
  }, [words]);
  const preserve = (m: StudioMode) => {
    const s = sessionsRef.current[m];
    try {
      const card = s.batch[s.index];
      if (card) {
        const key = materialKey(m, card.id);
        // A fresh random card must not overwrite an older unfinished draft of the same material.
        const older = studioSessionSchema.safeParse(
          JSON.parse(localStorage.getItem(key) || "null"),
        );
        if (
          s.input ||
          s.step > 0 ||
          s.completed ||
          !older.success ||
          older.data.completed
        )
          localStorage.setItem(key, JSON.stringify(s));
      }
      return true;
    } catch {
      setStorageError(
        tUi("Your draft could not be saved. Material was not changed."),
      );
      return false;
    }
  };
  const switchMaterial = (m: StudioMode, next: StudioMaterial) => {
    if (!preserve(mode)) return;
    let restored: StudioSession | undefined;
    try {
      restored = studioSessionSchema.parse(
        JSON.parse(localStorage.getItem(materialKey(m, next.id)) || "null"),
      );
      if (restored.completed) restored = undefined;
    } catch {}
    // A restored card keeps its own progress, not the batch index of another material.
    const nextSession = restored
      ? {
          ...restored,
          batch: restored.batch.map((m, i) =>
            i === restored!.index ? next : m,
          ),
        }
      : newStudioSession([next]);
    if (save(m, nextSession)) {
      setActiveTab(m);
      onSelectMode?.(m);
      setPicker(false);
      setNotice(
        tUi("Previous draft kept on this device. Choose that material to resume it."),
      );
    }
  };
  const newBatch = () => {
    if (!preserve(mode)) return;
    const current = sessionsRef.current[mode];
    const previous = [
      current.batch[current.index]?.id,
      ...current.batch.map((m) => m.id),
    ].filter(Boolean);
    if (
      save(
        mode,
        newStudioSession(studioBatch(studioMaterials(words, mode), previous)),
      )
    )
      setNotice(tUi("Previous drafts kept. A new small batch is ready."));
  };
  const nextCard = () => {
    const s = sessionsRef.current[mode];
    if (!preserve(mode)) return;
    if (s.index + 1 < s.batch.length)
      save(mode, {
        ...s,
        index: s.index + 1,
        step: 0,
        input: "",
        completed: false,
        practiceId: crypto.randomUUID(),
      });
    else {
      companionSignal({
        type: "practice_completed",
        id: s.practiceId + ":batch",
      });
      newBatch();
    }
  };
  const record = (
    s: StudioSession,
    m: StudioMaterial,
    kind: "word" | "sentence",
    answer: string,
  ) => {
    const targets =
      kind === "word"
        ? [{ wordId: m.wordId!, contextId: m.contextId }]
        : m.targets;
    (targets.length
      ? targets
      : [{ wordId: "studio-text", contextId: undefined }]
    ).forEach((t) =>
      onRecordReview({
        id: s.practiceId + ":" + kind + ":" + t.wordId,
        wordId: t.wordId,
        contextId: t.contextId,
        contextSentence: m.sentence,
        mode: "type",
        outcome: "practice",
        answer,
        timestamp: Date.now(),
        ...(kind === "word"
          ? { studioPractice: { kind: "word", steps: [...steps] } }
          : {
              sentenceEvidence: {
                typedSentence: answer,
                sentenceTypingCompleted: true,
              },
            }),
      }),
    );
  };
  const target =
    mode === "SENTENCE"
      ? material?.sentence
      : currentWord
        ? step === "CLOZE"
          ? clozeFor(currentWord).answer
          : currentWord.word
        : "";
  const correct =
    !!target &&
    (mode === "SENTENCE"
      ? session.input === target
      : session.input.trim().toLowerCase() === target.toLowerCase());
  useEffect(() => {
    if (mode !== "WORD" || !correct || !material || !currentWord || session.completed) return;
    const timer = setTimeout(() => {
      const s = sessionsRef.current.WORD;
      if (s.step < 3) save("WORD", { ...s, step: s.step + 1, input: "" });
      else {
        record(s, material, "word", currentWord.word);
        save("WORD", {...s, completed:true});
      }
    }, 650);
    return () => clearTimeout(timer);
  }, [mode, material?.id, session.step, correct, session.completed]);
  const changeWord = (value: string) => {
    if (correct || !currentWord || !material) return;
    const condition = step === "COPY" ? "copy" : "hidden";
    observeTypedValue(
      session.practiceId,
      currentWord.id + ":" + step,
      condition,
      target || "",
      session.input,
      value,
    );
    if (value.length > session.input.length) {
      const errors: ErrorRecord[] = [];
      for (let i = session.input.length; i < value.length; i++)
        if (value[i]?.toLowerCase() !== target?.[i]?.toLowerCase())
          errors.push({
            ...typingError({
              target: target || "",
              targetWord: currentWord.word,
              actual: value[i],
              position: i,
              timestamp: Date.now(),
              wordId: currentWord.id,
              context: material.sentence,
              mode: "free-practice",
            }),
            practiceId: session.practiceId,
            inputCondition: condition,
          });
      if (errors.length) onLearningErrors(errors);
    }
    save("WORD", { ...session, input: value }, true);
  };
  const finishSentence = () => {
    const s = sessionsRef.current.SENTENCE,
      m = s.batch[s.index];
    if (s.completed || s.input !== m.sentence) return;
    flushTypingEvidence();
    record(s, m, "sentence", s.input);
    save("SENTENCE", { ...s, completed: true });
  };
  useEffect(() => {
    if (mode === "SENTENCE" && correct && !session.completed) finishSentence();
  }, [mode, material?.id, correct, session.completed]);
  if (activeTab === "MUSCLE_MEMORY")
    return (
      <DigestionPractice
        errors={petStats.errorRecords}
        attempts={petStats.typingAttempts}
        words={words}
        onTypingErrors={onLearningErrors}
        onComplete={onComplete}
        onProgress={onProgress}
        onPracticeWord={(w) =>
          switchMaterial("WORD", studioMaterials([w], "WORD")[0])
        }
      />
    );
  const errorWords = new Set(
    petStats.errorRecords.flatMap((e) =>
      e.wordId
        ? [e.wordId]
        : words
            .filter((w) => w.word.toLowerCase() === e.targetWord.toLowerCase())
            .map((w) => w.id),
    ),
  );
  const pool = studioMaterials(words, mode)
    .filter((m) => {
      const w = words.find((w) => w.id === m.wordId);
      return (
        (filter !== "learned" || !!w?.fedAt || !!w?.isReviewed) &&
        (filter !== "errors" ||
          m.targets.some((t) => errorWords.has(t.wordId))) &&
        (!query ||
          ((w?.word || "") + " " + m.sentence)
            .toLowerCase()
            .includes(query.toLowerCase()))
      );
    })
    .sort(
      (a, b) =>
        (words.find((w) => w.id === b.wordId)?.capturedAt || 0) -
        (words.find((w) => w.id === a.wordId)?.capturedAt || 0),
    );
  const prompt = material
    ? {
        ...textPracticePrompt(material.sentence, [], false),
        key: "studio:" + material.id,
      }
    : undefined;
  return (
    <div className="w-full py-6 space-y-5" data-studio-practice={mode}>
      <div
        className="flex flex-wrap gap-4 items-center text-sm text-slate-500"
        aria-label={tUi("Studio material tools")}
      >
        <button
          type="button"
          className="underline underline-offset-4"
          onClick={newBatch}
        > {tUi("Surprise me")} </button>
        <button
          type="button"
          className="underline underline-offset-4"
          aria-expanded={picker}
          onClick={() => setPicker((v) => !v)}
        > {tUi("Choose material")} </button>
        {notice && (
          <span role="status" className="text-xs">
            {tUi(notice)}
          </span>
        )}
      </div>
      {storageError && <p role="alert">{tUi(storageError)}</p>}
      {picker && (
        <section
          aria-label={tUi("Choose Studio material")}
          className="border rounded-2xl p-4 space-y-3 bg-white/80"
        >
          <div className="flex flex-wrap gap-3">
            <input
              aria-label={tUi("Find practice material")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tUi("Find a word or sentence")}
              className="border rounded-xl p-2 flex-1"
            />
            <select
              aria-label={tUi("Material source")}
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="border rounded-xl p-2"
            >
              <option value="recent">{tUi("Recent collections")}</option>
              <option value="learned">{tUi("Learned material")}</option>
              <option value="errors">{tUi("Past mistakes")}</option>
            </select>
          </div>
          <div className="max-h-72 overflow-auto space-y-2">
            {pool.map((m) => (
              <button
                type="button"
                className="block text-left w-full p-3 rounded-xl hover:bg-slate-50"
                key={m.id}
                onClick={() => switchMaterial(mode, m)}
              >
                <strong>{words.find((w) => w.id === m.wordId)?.word}</strong>
                {mode !== "WORD" && (
                  <span className="block text-sm text-slate-500">
                    {m.sentence}
                  </span>
                )}
              </button>
            ))}
            {!pool.length && <p>{tUi("No saved material matches this filter.")}</p>}
          </div>
        </section>
      )}
      {!material ? (
        <p className="p-8 bg-white border rounded-3xl">
          {mode === "WORD"
            ? tUi("Collect a word in Forage first.")
            : tUi("Add a real sentence to a collection first.")}
        </p>
      ) : mode === "RECALL" && prompt ? (
        <>
          <SentencePracticeFlow
            key={material.id + session.practiceId}
            prompt={prompt}
            initialStage="rewrite"
            title={tUi("Rewrite this sentence")}
            draftScope="studio-rewrite"
            onProgress={onProgress}
            onError={(e) => onLearningErrors([e])}
            onSaveInsight={onSaveInsight}
            onComplete={(result) => {
              material.targets.forEach((t, i) =>
                onRecordReview({
                  id:
                    (result.practiceId || session.practiceId) +
                    ":rewrite:" +
                    t.wordId,
                  wordId: t.wordId,
                  contextId: t.contextId,
                  contextSentence: material.sentence,
                  mode: "rewrite",
                  outcome: "practice",
                  answer: result.rewrite,
                  timestamp: Date.now(),
                  rewriteFeedback: i === 0 ? result.feedback : undefined,
                }),
              );
              if (!material.targets.length)
                onRecordReview({
                  id: (result.practiceId || session.practiceId) + ":rewrite",
                  wordId: "studio-text",
                  contextSentence: material.sentence,
                  mode: "rewrite",
                  outcome: "practice",
                  answer: result.rewrite,
                  timestamp: Date.now(),
                  rewriteFeedback: result.feedback,
                });
              if (!save("RECALL", { ...session, completed: true }))
                throw new Error(tUi("Studio progress could not be saved"));
              nextCard();
            }}
          />
        </>
      ) : (
        <section
          className={
            (mode === "WORD" ? "max-w-4xl mx-auto " : "") +
            "w-full bg-white rounded-[40px] p-6 md:p-10 shadow-xl border border-slate-100 min-h-[400px] space-y-8"
          }
          data-studio-card={mode}
        >
          <div className="flex flex-wrap gap-4 justify-between items-center">
            <span className="text-xs text-slate-500">
              {mode === "WORD" ? tUi("Word") : tUi("Sentence")} {session.index + 1} {tUi("of")}{" "}
              {session.batch.length}
            </span>
            {mode === "WORD" && (
              <div
                role="progressbar"
                aria-label={tUi("Word practice stages")}
                aria-valuemin={0}
                aria-valuemax={4}
                aria-valuenow={session.step + (correct ? 1 : 0)}
                className="word-stage-battery"
              >
                {steps.map((step, i) => (
                  <span
                    key={step}
                    data-stage-lit={
                      i < session.step || (correct && i === session.step)
                        ? "true"
                        : "false"
                    }
                    aria-hidden="true"
                  />
                ))}
              </div>
            )}
          </div>
          {mode === "SENTENCE" ? (
            <>
              <InlineTyping tone="studio"
                key={material.id + session.practiceId}
                practiceId={session.practiceId}
                text={material.sentence}
                value={session.input}
                onChange={(value) => {
                  if (!session.completed)
                    save("SENTENCE", { ...session, input: value }, true);
                }}
                onComplete={finishSentence}
                onMistake={(actual, position) =>
                  onLearningErrors([
                    {
                      ...typingError({
                        target: material.sentence,
                        targetWord: currentWord?.word || "",
                        actual,
                        position,
                        timestamp: Date.now(),
                        wordId: material.wordId,
                        context: material.sentence,
                        mode: "full-sentence",
                      }),
                      practiceId: session.practiceId,
                      inputCondition: "copy",
                    },
                  ])
                }
              />
              {(session.completed || correct) && (
                <div
                  className="space-y-4"
                  aria-label={tUi("Sentence practice result")}
                >
                  <p>{tUi("Sentence complete.")}</p>
                  <div className="flex flex-wrap gap-3">
                    {material.targets.length === 1 && (
                      <button
                        className="candy-button"
                        onClick={() => {
                          const w = words.find(
                            (w) => w.id === material.targets[0].wordId,
                          );
                          if (w)
                            switchMaterial("WORD", {
                              ...material,
                              id:
                                "word:" +
                                w.id +
                                ":" +
                                (material.targets[0].contextId || ""),
                              wordId: w.id,
                              contextId: material.targets[0].contextId,
                            });
                        }}
                      > {tUi("Practice this word")} </button>
                    )}
                    {material.targets.length > 1 && (
                      <label className="text-sm"> {tUi("Practice this word")}{" "}
                        <select
                          aria-label={tUi("Practice this word")}
                          value=""
                          className="border rounded-xl p-2"
                          onChange={(e) => {
                            const t = material.targets.find(
                              (t) => t.wordId === e.target.value,
                            );
                            if (t)
                              switchMaterial("WORD", {
                                ...material,
                                id:
                                  "word:" +
                                  t.wordId +
                                  ":" +
                                  (t.contextId || ""),
                                wordId: t.wordId,
                                contextId: t.contextId,
                              });
                          }}
                        >
                          <option value="" disabled> {tUi("Choose a word")} </option>
                          {material.targets.map((t) => (
                            <option key={t.wordId} value={t.wordId}>
                              {words.find((w) => w.id === t.wordId)?.word}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                    <button
                      className="candy-button"
                      onClick={() => switchMaterial("RECALL", material)}
                    > {tUi("Rewrite this sentence")} </button>
                    <button className="candy-button" onClick={nextCard}> {tUi("Next sentence")} </button>
                  </div>
                </div>
              )}
            </>
          ) : currentWord ? (
            <>
              <div className="text-center space-y-4" data-word-stage={step}>
                {step === "COPY" && (
                  <h3 className="text-6xl font-black text-indigo-900 tracking-tighter">
                    {currentWord.word}
                  </h3>
                )}
                {step === "LISTEN" && (
                  <button
                    type="button"
                    aria-label={tUi("Play word pronunciation")}
                    className="candy-button"
                    onClick={() => speakText(currentWord.word)}
                  > {tUi("🔊 Play pronunciation")} </button>
                )}
                {step === "TRANSLATE" && (
                  <>
                    <p className="text-xl leading-relaxed">
                      {lexical?.senses.map((s) => s.definition).join("; ") ||
                        currentWord.analysis.englishDefinition ||
                        tUi("No saved English definition.")}
                    </p>
                    <button
                      type="button"
                      aria-label={tUi("Reveal Chinese definition")}
                      onClick={() => setChineseVisible((v) => !v)}
                    >
                      <span
                        style={
                          chineseVisible
                            ? undefined
                            : { filter: "blur(4px)", userSelect: "none" }
                        }
                      >
                        {lexical?.chineseDefinition || currentWord.definition}
                      </span>
                    </button>
                  </>
                )}
                {step === "CLOZE" && (
                  <div className="space-y-4" data-context-card>
                    <p className="text-2xl leading-relaxed">
                      {clozeFor(currentWord).text ||
                        tUi("This word has no saved sentence. Recall its spelling to finish.")}
                    </p>
                    {session.completed && material.contextId && clozeFor(currentWord).available && (
                      <div className="flex flex-wrap gap-3 justify-center">
                        <button
                          className="candy-button"
                          onClick={() =>
                            switchMaterial(
                              "SENTENCE",
                              materialForSource(
                                words,
                                material.sentence,
                                currentWord,
                              ),
                            )
                          }
                        > {tUi("Type this sentence")} </button>
                        <button
                          className="candy-button"
                          onClick={() =>
                            switchMaterial(
                              "RECALL",
                              materialForSource(
                                words,
                                material.sentence,
                                currentWord,
                              ),
                            )
                          }
                        > {tUi("Rewrite this sentence")} </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <input
                ref={field}
                aria-label={tUi("Word practice answer")}
                onKeyDown={e=>{if(e.key==="Enter" && !e.nativeEvent.isComposing && !e.ctrlKey && !e.altKey && !e.metaKey && session.completed){e.preventDefault();nextCard();}}}
                autoComplete="off"
                spellCheck={false}
                value={session.input}
                onChange={(e) => {
                  if (!e.nativeEvent.isComposing) changeWord(e.target.value);
                  else save("WORD", { ...session, input: e.target.value });
                }}
                onCompositionEnd={(e) => changeWord(e.currentTarget.value)}
                placeholder={tUi("Type pattern...")}
                readOnly={correct}
                className="w-full bg-slate-50 border-b-4 focus:border-indigo-500 rounded-2xl py-6 px-4 text-3xl font-bold text-center outline-none text-indigo-900"
              />
              {session.completed && <button type="button" className="candy-button" aria-label={tUi("Skip Next")} onClick={nextCard}>{tUi("▶ Skip Next · Enter")}</button>}
            </>
          ) : (
            <p> {tUi("This saved word is no longer available. Choose another material.")} </p>
          )}
        </section>
      )}
    </div>
  );
}
