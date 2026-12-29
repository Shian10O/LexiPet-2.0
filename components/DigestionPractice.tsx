import {digestionGroups} from "../services/digestionPresentation";
import { tUi } from "../services/interfaceLanguage";
import type { TypingProgress } from "../services/typingGuidance";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { CapturedWord, ErrorRecord } from "../types";
import {
  reconcileDigestionTasks,
  pendingDigestionTasks,
  completeDigestionTask,
  attachDigestionPracticeErrors,
  type DigestionTraining,
} from "../services/digestionTasks";
import LearningPetStage from "./LearningPetStage";
import type { LearningCompletion } from "../services/learningCompletion";
import PatternSummary from "./PatternSummary";
import ErrorHeatmap from "./ErrorHeatmap";
import {
  observeTypedValue,
  flushTypingEvidence,
  type TypingAttempt,
} from "../services/typingEvidence";
import { typingError } from "../services/errors";
import { errorSummary } from "../services/errors";
import { errorEvidenceKey } from "../services/petStateEngine";
import {
  letterErrorCounts,
  morphologyDrills,
  MorphologyDrill,
} from "../services/heatmapDrills";

export default function DigestionPractice({
  errors,
  onRestPractice,
  resolvedKeys = [],
  trainingProgress,
  onTrainingProgress,
  attempts,
  onTypingErrors,
  words,
  onComplete,
  onPracticeWord,
  onProgress,
}: {
  key?: number;
  onRestPractice?: () => void;
  resolvedKeys?: string[];
  trainingProgress?: DigestionTraining;
  onTrainingProgress?: (state: DigestionTraining) => void;
  errors: ErrorRecord[];
  attempts?: TypingAttempt[];
  onTypingErrors?: (errors: ErrorRecord[]) => void;
  words: CapturedWord[];
  onComplete: (recovery: number, errorKeys?: string[]) => void;
  onPracticeWord?: (word: CapturedWord) => void;
  onProgress?: TypingProgress;
}) {
  const [completion, setCompletion] = useState<LearningCompletion>();
  const [view, setView] = useState<"practice" | "patterns">("practice");
  const historyCounts = useMemo(() => letterErrorCounts(errors), [errors]);
  const historyDrills = useMemo(
    () => morphologyDrills(errors, words),
    [errors, words],
  );
  const otherGroups = useMemo(
    () =>
      errorSummary(errors.filter((error) => !error.corrected)).filter(
        (group) => !["mechanical", "orthographic"].includes(group.category),
      ),
    [errors],
  );
  const [training, setTraining] = useState(() =>
    reconcileDigestionTasks(trainingProgress, errors, words, resolvedKeys),
  );
  const latestInputs = useRef({training, errors, words, resolvedKeys});
  latestInputs.current = {training, errors, words, resolvedKeys};
  const drills = digestionGroups(pendingDigestionTasks(training));
  const pendingKeys = new Set(drills.flatMap((t) => t.errorKeys));
  const pendingLetters = new Set(drills.flatMap(t => t.letters));
  const counts = Object.fromEntries(Object.entries(letterErrorCounts(
    errors.filter((e) => pendingKeys.has(errorEvidenceKey(e))),
  )).filter(([key]) => pendingLetters.has(key)));
  const historicalGroups = useMemo(
    () =>
      errorSummary(errors).filter(
        (group) => !["mechanical", "orthographic"].includes(group.category),
      ),
    [errors],
  );
  const [letter, setLetter] = useState<string>();
  const [selected, setSelected] = useState<MorphologyDrill>();
  const [index, setIndex] = useState(0);
  const [typed, setTyped] = useState("");
  const [success, setSuccess] = useState(false);
  const [detail, setDetail] = useState<string>();
  const locked = useRef(false);
  const practiceId = useRef(crypto.randomUUID());
  const selectedTask = useRef<string[]>([]);
  const [visibleCount,setVisibleCount]=useState(3);
  useEffect(() => {
    if (!selected)
      setTraining((old) =>
        reconcileDigestionTasks(old, errors, words, resolvedKeys),
      );
  }, [errors, words, resolvedKeys, !!selected]);
  useEffect(() => {
    if (training !== trainingProgress) onTrainingProgress?.(training);
  }, [training]);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  useEffect(() => {
    onProgress?.(
      view === "practice"
        ? selected?.words[index]?.word[typed.length] || ""
        : "",
      {
        answerVisibility: view === "practice" ? "visible" : "hidden",
        inputMode: view === "practice" ? "copy" : "free",
      },
    );
  }, [selected, index, typed, onProgress, view]);
  const stop = () => {
    if (timer.current) clearTimeout(timer.current);
    locked.current = false;
    setSuccess(false);
    setSelected(undefined);
    setTyped("");
  };
  const choose = (drill: MorphologyDrill) => {
    setCompletion(undefined);
    stop();
    practiceId.current = crypto.randomUUID();
    const pending =
      drills.find((t) => t.id === (drill as any).id) ||
      drills.find((t) => t.root === drill.root);
    selectedTask.current = pending?.taskIds || [];
    const unique=[...new Map((pending||drill).words.map(word=>[word.word.toLowerCase(),word])).values()];setVisibleCount(3);
    setSelected({...pending||drill,words:unique});
    setIndex(0);
  };
  const type = (value: string) => {
    if (!selected || locked.current) return;
    const target = selected.words[index].word;
    observeTypedValue(practiceId.current, target, "copy", target, typed, value);
    if (value.length > typed.length) {
      const mistakes: ErrorRecord[] = [];
      for (let pos = typed.length; pos < value.length; pos++)
        if (value[pos].toLowerCase() !== target[pos]?.toLowerCase())
          mistakes.push({
            ...typingError({
              target,
              targetWord: target,
              actual: value[pos],
              position: pos,
              timestamp: Date.now(),
              mode: "type",
            }),
            practiceId: practiceId.current,
            inputCondition: "copy",
          });
      if (mistakes.length) {
        const ids = selectedTask.current, currentPracticeId = practiceId.current;
        setTraining(old => attachDigestionPracticeErrors(old, ids, currentPracticeId, mistakes));
        onTypingErrors?.(mistakes);
      }
    }
    setTyped(value);
    if (value.trim().toLowerCase() !== selected.words[index].word.toLowerCase())
      return;
    flushTypingEvidence();
    locked.current = true;
    setSuccess(true);
    timer.current = setTimeout(() => {
      locked.current = false;
      setSuccess(false);
      setTyped("");
      if (index + 1 < selected.words.length) {
        setIndex(index + 1);
        setVisibleCount(count => Math.max(count, Math.ceil((index + 2) / 3) * 3));
      }
      else {
        setSelected(undefined);
        onComplete(
          10,
          errors
            .filter(
              (error) =>
                (!error.category ||
                  ["mechanical", "orthographic"].includes(error.category)) &&
                selected.letters.some(
                  (letter) => letterErrorCounts([error])[letter],
                ),
            )
            .map(errorEvidenceKey),
        );
        if (selectedTask.current.length) {
          const latest = latestInputs.current;
          const completed = selectedTask.current.reduce((state,id)=>completeDigestionTask(state,id,practiceId.current),latest.training);
          // An independent new learning error must still block a full celebration.
          const next = reconcileDigestionTasks(completed, latest.errors, latest.words, latest.resolvedKeys);
          setTraining(next);
          if (next !== latest.training && !pendingDigestionTasks(next).length)
            setCompletion({
              id: "digestion-batch:" + next.batch!.id,
              kind: "digestion",
              sentences: next.batch!.tasks.length,
            });
        }
      }
    }, 500);
  };
  const highlight = (word: string, root: string) => {
    const stem = root.replace(/^-|-$/g, "");
    const start = root.startsWith("-")
      ? word.length - stem.length
      : root.endsWith("-")
        ? 0
        : word.toLowerCase().indexOf(stem.toLowerCase());
    return (
      <>
        {word.slice(0, start)}
        <span className="text-indigo-600 font-black bg-indigo-50 px-1 rounded-md mx-0.5">
          {word.slice(start, start + stem.length)}
        </span>
        {word.slice(start + stem.length)}
      </>
    );
  };
  const signal = otherGroups.find((group) => group.category === detail);
  const matchingWord =
    signal &&
    words.find((word) =>
      signal.errors.some(
        (error) =>
          error.wordId === word.id ||
          error.targetWord.toLowerCase() === word.word.toLowerCase(),
      ),
    );
  return (
    <div
      className="max-w-2xl mx-auto space-y-6 animate-in fade-in"
      data-digestion-practice
    >
      <nav
        aria-label={tUi("Digestion pages")} data-ui-role={"Digestion pages"}
        className="flex bg-white p-1.5 rounded-2xl border gap-2"
      >
        {(
          [
            ["practice", tUi("Heatmap & practice")],
            ["patterns", tUi("My Patterns")],
          ] as const
        ).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            aria-pressed={view === tab}
            onClick={() => setView(tab)}
            className={`flex-1 py-3 rounded-xl font-bold text-sm ${view === tab ? "bg-indigo-600 text-white" : "text-slate-500"}`}
          >
            {tUi(label)}
          </button>
        ))}
      </nav>
      {view === "practice" && !selected && !drills.length && (
        <LearningPetStage
          kind="digestion"
          completion={completion}
          onStudio={() => onRestPractice?.()}
        />
      )}
      {view === "patterns" && (
        <section className="space-y-6" aria-label={tUi("My Patterns page")}>
          <div className="bg-white rounded-3xl border border-slate-100 p-8">
            <h2 className="font-bold text-xl mb-2">{tUi("All-time letter history")}</h2>
            <p className="text-xs text-slate-500 mb-5"> {tUi("All saved letter errors, including practised history. Every letter is shown. Select a highlighted letter to practise.")} </p>
            <ErrorHeatmap
              counts={historyCounts}
              letter={letter}
              onSelect={(key) => {
                setLetter(key.toUpperCase());
                setView("practice");
              }}
            />
          </div>
          {historicalGroups.map((group) => (
            <section
              key={group.category}
              className="candy-card text-sm"
              aria-label={group.label + " history"}
            >
              <h3 className="font-semibold">{group.label}</h3>
              <p>
                {group.errors.length} {tUi("lifetime errors ·")}{" "}
                {
                  group.errors.filter(
                    (e) => Date.now() - e.timestamp <= 30 * 86400000,
                  ).length
                }{" "} {tUi("in recent 30 days")} </p>
              <div className="mt-3 space-y-2">
                {[
                  ...new Map<string, ErrorRecord>(
                    group.errors.map((e) => [e.wordId || e.targetWord, e]),
                  ).values(),
                ].map((error) => {
                  const word = words.find(
                    (w) =>
                      w.id === error.wordId ||
                      w.word.toLowerCase() === error.targetWord.toLowerCase(),
                  );
                  return (
                    <div
                      key={error.wordId || error.targetWord}
                      className="rounded-xl bg-white/70 p-3"
                    >
                      <strong>{error.targetWord}</strong>
                      <p>{error.note || group.description}</p>
                      {word && onPracticeWord ? (
                        <button
                          className="underline"
                          onClick={() => onPracticeWord(word)}
                        > {tUi("Practice this context")} </button>
                      ) : (
                        <p className="text-xs text-slate-500"> {tUi("Add an original context to practise this item.")} </p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
          <PatternSummary
            canPractice={(letter) =>
              historyDrills.some((d) =>
                d.letters.includes(letter.toUpperCase()),
              )
            }
            errors={errors}
            attempts={attempts}
            onPractice={(key) => {
              setLetter(key.toUpperCase());
              const drill = historyDrills.find((d) =>
                d.letters.includes(key.toUpperCase()),
              );
              if (drill) choose(drill);
              setView("practice");
            }}
          />
        </section>
      )}
      <div hidden={view !== "practice" || (!selected && !drills.length)}>
        {selected ? (
          <div className="space-y-6 animate-in slide-in-from-right-8">
            <button
              onClick={stop}
              className="flex items-center gap-2 text-slate-400 hover:text-indigo-600 text-sm font-bold"
            >
              <i className="fas fa-arrow-left" aria-hidden="true" /> {tUi("Back to Heatmap")} </button>
            <div className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100 text-center relative overflow-hidden">
              <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block mb-2"> {tUi("Root / Affix")} </span>
              <h3 className="text-3xl font-black text-indigo-900 mb-2">
                {selected.root}
              </h3>
              <p className="text-slate-600 font-medium italic">
                {tUi(selected.meaning === "Formation recorded in your dictionary sources" ? "Formation recorded; a reliable root meaning is not available." : selected.meaning)}
              </p>
              <a
                href={selected.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-block mt-3 text-xs text-indigo-600 underline"
              > {tUi("Dictionary source")} </a>
            </div>
            <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
              {selected.words.slice(0,visibleCount).map((item, itemIndex) => (
                <div
                  key={item.word}
                  className={`p-5 border-b border-slate-50 flex flex-wrap gap-3 items-center justify-between ${itemIndex === index ? "bg-slate-50 shadow-inner" : "opacity-50"}`}
                >
                  <div className="flex items-center gap-5">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black ${itemIndex < index ? "bg-green-500 text-white" : itemIndex === index ? "bg-indigo-600 text-white" : "bg-slate-200 text-slate-400"}`}
                    >
                      {itemIndex < index ? "✓" : itemIndex + 1}
                    </div>
                    <div>
                      <p className="text-xl font-bold text-slate-800">
                        {highlight(item.word, selected.root)}
                      </p>
                      <p className="text-xs text-slate-500 mt-1">
                        {item.definition}
                      </p>
                    </div>
                  </div>
                  {itemIndex === index && (
                    <input
                      key={item.word}
                      autoFocus
                      aria-label={tUi("Type the family word")}
                      autoComplete="off"
                      spellCheck={false}
                      value={typed}
                      onChange={(event) => type(event.target.value)}
                      className={`w-40 bg-white border-2 rounded-xl px-3 py-2 outline-none text-right font-bold text-indigo-900 shadow-sm ${success ? "border-green-500 text-green-600" : "border-indigo-100 focus:border-indigo-400"}`}
                      placeholder={tUi("Type…")}
                    />
                  )}
                </div>
              ))}
              {visibleCount < selected.words.length && (
                <button type="button" className="candy-button m-4" disabled={success} onClick={()=>setVisibleCount(count=>Math.min(count+3,selected.words.length))}>{tUi("Load More")}</button>
              )}
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-[40px] border border-slate-100 shadow-xl p-8">
            <h2 className="text-center font-black text-slate-800 mb-2"> {tUi("Current practice heatmap")} </h2>
            <p className="text-center text-xs text-slate-400 mb-6"> {tUi("Your current practice list. Completed groups leave this page; history stays in My Patterns.")} </p>
            <ErrorHeatmap
              counts={counts}
              letter={letter}
              onSelect={(key) =>
                setLetter((previous) => (previous === key ? undefined : key))
              }
            />
            <div className="flex items-center justify-between gap-3 mb-4">
              <h3 className="text-sm font-black text-slate-400 uppercase tracking-widest">
                {letter ? `${tUi("Roots & Affixes")} · ${letter}` : tUi("Roots & Affixes")}
              </h3>
              {letter && (
                <button
                  onClick={() => setLetter(undefined)}
                  className="text-xs text-indigo-600 underline"
                > {tUi("Show all")} </button>
              )}
            </div>
            <div className="grid grid-cols-1 gap-4">
              {drills
                .filter((drill) => !letter || drill.letters.includes(letter))
                .map((drill) => (
                  <button
                    data-digestion-task={drill.id}
                    key={drill.id}
                    onClick={() => choose(drill)}
                    aria-label={`${tUi("Practice")} ${drill.root}`}
                    className="bg-white p-5 rounded-2xl border border-slate-100 hover:border-purple-400 hover:shadow-lg flex justify-between items-center gap-4 group active:scale-95 transition-all text-left"
                  >
                    <div>
                      <span className="text-2xl font-black text-slate-800 group-hover:text-purple-600">
                        {drill.root}
                      </span>
                      <p className="text-xs text-slate-500 italic mt-1">
                        {tUi(drill.meaning === "Formation recorded in your dictionary sources" ? "Formation recorded; a reliable root meaning is not available." : drill.meaning)}
                      </p>
                      <p className="text-[10px] text-indigo-400 mt-2"> {tUi("Letters:")} {drill.letters.join(" · ")}
                      </p>
                    </div>
                    <span className="bg-slate-50 text-slate-400 px-3 py-1 rounded-lg text-xs font-bold group-hover:bg-purple-100 group-hover:text-purple-600 shrink-0">
                      {`${drill.words.length} ${tUi("words")}`}
                    </span>
                  </button>
                ))}
            </div>
            {!drills.length && (
              <p className="text-sm text-slate-500 text-center py-5"> {tUi("Current practice is digested. Your history stays in My Patterns.")} </p>
            )}
            {otherGroups.length > 0 && (
              <div className="mt-8 pt-6 border-t border-slate-100">
                <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3"> {tUi("Other practice")} </p>
                <div className="flex flex-wrap gap-2">
                  {otherGroups.map((group) => (
                    <button
                      key={group.category}
                      onClick={() => setDetail(group.category)}
                      className="text-xs border rounded-xl px-3 py-2 text-slate-500 hover:text-indigo-600"
                    >
                      {group.label} · {group.errors.length} →
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
        {signal && (
          <div
            className="bg-white rounded-3xl p-6 border space-y-3"
            role="region"
            aria-label={tUi("Detailed error practice")}
          >
            <button
              onClick={() => setDetail(undefined)}
              className="text-xs text-slate-400"
            > {tUi("Close details")} </button>
            <h3 className="font-bold text-indigo-900">{signal.label}</h3>
            <p className="text-sm text-slate-500">{signal.action}</p>
            {signal.errors.slice(0, 10).map((error, i) => (
              <div
                key={error.id || i}
                className="bg-slate-50 rounded-xl p-3 text-sm"
              >
                <strong>{error.targetWord}</strong>
                <p className="mt-1 text-slate-500">
                  {error.note || signal.description}
                </p>
              </div>
            ))}
            {matchingWord && onPracticeWord && (
              <button
                onClick={() => onPracticeWord(matchingWord)}
                className="bg-indigo-600 text-white px-4 py-2 rounded-xl text-sm"
              > {tUi("Practice the original context")} </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
