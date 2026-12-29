import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useRef, useState } from "react";
import type { Passage } from "../types";
import type { TypingProgress } from "../services/typingGuidance";
import {
  advanceFeast,
  skipFeast,
  feastSegments,
  startFeast,
  validFeastProgress,
  type FeastProgress,
} from "../services/grandFeast";
import LearningPetStage from "./LearningPetStage";
import type { LearningCompletion } from "../services/learningCompletion";
interface Props {
  passage: Passage;
  onSave: (progress: FeastProgress) => void;
  onProgress: TypingProgress;
  onLeave: () => void;
  onStudio: () => void;
}
const GrandFeast: React.FC<Props> = ({
  passage,
  onSave,
  onProgress,
  onLeave,
  onStudio,
}) => {
  const [progress, setProgress] = useState(
    () =>
      validFeastProgress(passage.content, passage.feastProgress) ||
      startFeast(passage.content),
  );
  const [completion, setCompletion] = useState<LearningCompletion>();
  const [paused, setPaused] = useState(false),
    [notice, setNotice] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const lastKeyAt = useRef<number>();
  const chunks = feastSegments(passage.content),
    target = chunks[progress.segment]?.text || "",
    exact = progress.typed === target,
    finished = !!progress.completedAt || !!progress.finishedAt;
  const commit = (p: FeastProgress) => {
    setProgress(p);
    onSave(p);
  };
  useEffect(() => {
    if (!finished && !paused) {
      input.current?.focus({ preventScroll: true });
      input.current?.setSelectionRange(
        progress.typed.length,
        progress.typed.length,
      );
    }
  }, [progress.segment, paused]);
  useEffect(() => {
    onProgress(paused || finished ? "" : target[progress.typed.length] || "", {
      answerVisibility: "visible",
      inputMode: "copy",
    });
    return () =>
      onProgress("", { answerVisibility: "hidden", inputMode: "free" });
  }, [target, progress.typed, paused, finished]);
  useEffect(() => {
    const focus = (e: KeyboardEvent) => {
      if (
        e.code !== "Space" ||
        e.isComposing ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        finished ||
        paused
      )
        return;
      const t = e.target as HTMLElement;
      if (
        t?.closest(
          "input,textarea,button,a,select,[contenteditable=true],[role=dialog]",
        )
      )
        return;
      e.preventDefault();
      input.current?.focus({ preventScroll: true });
    };
    document.addEventListener("keydown", focus);
    return () => document.removeEventListener("keydown", focus);
  }, [finished, paused]);
  const next = () => {
    const p = advanceFeast(passage.content, progress);
    if (p === progress) return;
    commit(p);
    if (p.completedAt)
      setCompletion({
        id: "feast:" + passage.id + ":" + p.practiceId,
        kind: "feast",
      });
  };
  const skipped = progress.skips || [];
  const completedChars = chunks.slice(0, progress.segment).reduce((sum, chunk) => sum + chunk.text.length, 0);
  let correctPrefix = 0;
  while (correctPrefix < progress.typed.length && progress.typed[correctPrefix] === target[correctPrefix]) correctPrefix++;
  const accurateChars = completedChars + correctPrefix - skipped.reduce((sum, item) => {
    if (item.segment > progress.segment) return sum;
    const end = item.segment < progress.segment ? item.end : Math.min(item.end, correctPrefix);
    return sum + Math.max(0, end - item.start);
  }, 0);
  const seconds = Math.floor((progress.elapsedTypingMs || 0) / 1000);
  const wpm = seconds > 0 ? Math.round(Math.max(0, accurateChars) * 12 / seconds) : 0;
  useEffect(() => {
    const area = viewport.current, caret = area?.querySelector<HTMLElement>(".next");
    if (!area || !caret) return;
    const box = area.getBoundingClientRect(), mark = caret.getBoundingClientRect();
    if (mark.bottom > box.bottom - 22) area.scrollTop += mark.bottom - box.bottom + 30;
    if (mark.top < box.top + 10) area.scrollTop -= box.top - mark.top + 20;
  }, [progress.segment, progress.typed]);
  const skip = (kind: "character" | "paragraph") => {
    lastKeyAt.current = undefined;
    commit(skipFeast(passage.content, progress, kind));
    input.current?.focus({preventScroll: true});
  };
  return (
    <section data-grand-feast className="grand-feast">
      <header>
        <div>
          <span className="feast-eyebrow">{tUi("Saved passages · Grand Feast")}</span>
          <h2>{passage.title}</h2>
        </div>
        <button type="button" onClick={onLeave}> {tUi("Back to saved passages")} </button>
      </header>
      {finished && !progress.completedAt ? <div className="space-y-3"><h3>{tUi('Practice saved with skipped text')}</h3><p>{tUi('Skipped text is recorded. This is not a fully accurate completion and earns no full-passage reward.')}</p><button onClick={onLeave}>{tUi('Back to saved passages')}</button></div> : finished ? (
        <LearningPetStage
          kind="feast"
          completion={completion}
          onStudio={onStudio}
          extra={
            <button className="feast-return" onClick={onLeave}> {tUi("Return to Forage")} </button>
          }
        />
      ) : (
        <>
          <details className="text-xs text-slate-600"><summary className="cursor-pointer">{tUi("Typing statistics")}</summary><p>{seconds}s · {wpm} WPM</p></details>
          <div className="feast-controls">
            <button type="button" onClick={() => {lastKeyAt.current = undefined; setPaused(v => !v);}}>
              {paused ? tUi("Resume typing") : "Pause"}
            </button>
            <button type="button" disabled={paused||exact} onClick={()=>skip('character')}>{tUi('Skip this character')}</button>
            <button type="button" disabled={paused||exact} onClick={()=>skip('paragraph')}>{tUi('Skip remaining paragraph')}</button>
            <span> {tUi("Saved as you type · Enter continues a completed paragraph")} </span>
          </div>
          {!!progress.skips?.length&&<p role="status" className="text-sm text-slate-500">{tUi('Skipped text is saved separately and does not count as accurate typing.')}</p>}
          <div
            className="feast-copy"
            data-paused={paused || undefined}
            onClick={() =>
              !paused && input.current?.focus({ preventScroll: true })
            }
          >
            <div ref={viewport} className="feast-target max-h-[54vh] overflow-y-auto" aria-hidden="true">
              {chunks.map((chunk, segment) => {
                const active = segment === progress.segment;
                const typed = active ? progress.typed : "";
                let offset = 0;
                return <React.Fragment key={segment}>{Array.from(chunk.text, char => {
                  const i = offset;
                  offset += char.length;
                  const wasSkipped = skipped.some(item => item.segment === segment && i >= item.start && i < item.end);
                  const state = wasSkipped ? "skipped" : segment < progress.segment ? "typed"
                    : active && i < typed.length ? typed.slice(i, offset) === char ? "typed" : "incorrect" : "";
                  const caret = active && i === typed.length;
                  return <span key={i} className={state + (caret ? " next" : "")}>
                    {state === "incorrect" ? typed.slice(i, offset) : char}
                  </span>;
                })}{active && typed.length >= chunk.text.length && <span className="next incorrect">{typed.slice(chunk.text.length) || "↵"}</span>}
                {chunk.separator}</React.Fragment>;
              })}
            </div>
            <textarea
              ref={input}
              aria-label={tUi("Grand Feast typing")}
              value={progress.typed}
              readOnly={paused}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              onPaste={(e) => {
                e.preventDefault();
                setNotice(
                  tUi("Use your physical keyboard for this typing practice. Pasting does not count."),
                );
              }}
              onDrop={(e) => {
                e.preventDefault();
                setNotice(tUi("Type this paragraph with your physical keyboard."));
              }}
              onBeforeInput={(e) => {
                const type = (e.nativeEvent as InputEvent).inputType;
                if (type === "insertFromPaste" || type === "insertFromDrop") {
                  e.preventDefault();
                  setNotice(tUi("Pasting does not count as typing practice."));
                }
              }}
              onChange={(e) => {
                if (!paused) {
                  setNotice("");
                  const now = Date.now();
                  const elapsed = lastKeyAt.current === undefined ? 0 : Math.min(now - lastKeyAt.current, 3000);
                  lastKeyAt.current = now;
                  commit({
                    ...progress,
                    elapsedTypingMs: (progress.elapsedTypingMs || 0) + elapsed,
                    typed: e.target.value,
                    updatedAt: now,
                  });
                }
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.ctrlKey &&
                  !e.metaKey &&
                  !e.altKey &&
                  !e.repeat &&
                  !e.nativeEvent.isComposing &&
                  e.nativeEvent.keyCode !== 229 &&
                  exact &&
                  !paused
                ) {
                  e.preventDefault();
                  next();
                }
              }}
            />
          </div>
          {notice && <p role="status">{notice}</p>}
          <button
            className="feast-continue"
            disabled={!exact || paused}
            onClick={next}
          >
            {progress.segment === chunks.length - 1
              ? tUi("Complete Grand Feast")
              : tUi("Next paragraph")}{" "}
            ↵
          </button>
        </>
      )}
      {finished && <details className="feast-reference">
        <summary>{tUi("Original passage")}</summary>
        <pre>{passage.content}</pre>
      </details>}
    </section>
  );
};

export default GrandFeast;
