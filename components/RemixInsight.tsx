import { tUi } from "../services/interfaceLanguage";
import React, { useLayoutEffect, useRef, useState } from "react";
import type { CapturedWord } from "../types";
import InsightPanel from "./InsightPanel";

/** Viewport-positioned lookup: page transforms and paragraph length cannot move it away. */
export default function RemixInsight({
  word,
  sentence,
  anchor,
  onClose,
}: {
  word: CapturedWord;
  sentence: string;
  anchor: HTMLElement;
  onClose: () => void;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const [position, setPosition] = useState({ left: 16, top: 16 });
  useLayoutEffect(() => {
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    const previousGutter = root.style.scrollbarGutter;
    root.style.scrollbarGutter = "stable";
    root.style.overflow = "hidden";
    const place = () => {
      if (!panel.current) return;
      const bounds = anchor.getBoundingClientRect();
      const box = panel.current.getBoundingClientRect();
      const viewport = window.visualViewport;
      const x = viewport?.offsetLeft || 0,
        y = viewport?.offsetTop || 0;
      const width = viewport?.width || window.innerWidth;
      const height = viewport?.height || window.innerHeight;
      const below = bounds.bottom + 10;
      const above = bounds.top - box.height - 10;
      setPosition({
        left: Math.max(
          x + 16,
          Math.min(bounds.left, x + width - box.width - 16),
        ),
        top: Math.max(
          y + 16,
          Math.min(
            below + box.height <= y + height - 16
              ? below
              : above >= y + 16
                ? above
                : below,
            y + height - box.height - 16,
          ),
        ),
      });
    };
    place();
    close.current?.focus({ preventScroll: true });
    const observer = new ResizeObserver(place);
    if (panel.current) observer.observe(panel.current);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    window.visualViewport?.addEventListener("resize", place);
    window.visualViewport?.addEventListener("scroll", place);
    return () => {
      root.style.overflow = previousOverflow;
      root.style.scrollbarGutter = previousGutter;
      observer.disconnect();
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
      window.visualViewport?.removeEventListener("resize", place);
      window.visualViewport?.removeEventListener("scroll", place);
    };
  }, [anchor]);
  return (
    <div
      className="fixed inset-0 z-[160] bg-slate-900/20 backdrop-blur-sm"
      onClick={onClose}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") onClose();
        if (event.key !== "Tab" || !panel.current) return;
        const controls = [
          ...panel.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), a[href], input:not(:disabled), textarea:not(:disabled), summary, [tabindex="0"]',
          ),
        ].filter((node) => node.getClientRects().length);
        const first = controls[0],
          last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last?.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first?.focus();
        }
      }}
    >
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={tUi("Remix Insight")}
        className="fixed bg-white rounded-3xl shadow-xl border border-slate-100 flex flex-col"
        style={{
          ...position,
          width: "min(42rem, calc(100vw - 32px))",
          maxHeight: "min(70dvh, calc(100dvh - 32px))",
        }}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="flex justify-between items-center gap-4 p-4 border-b border-slate-100 shrink-0">
          <h3 className="font-bold text-xl">{word.word}</h3>
          <button
            ref={close}
            type="button"
            className="candy-button"
            onClick={onClose}
          > {tUi("Close Insight")} </button>
        </header>
        <div className="overflow-auto min-h-0 p-5">
          <InsightPanel
            word={word.word}
            sentence={sentence}
            initial={word.analysis}
            savedContexts={word.contexts}
          />
          <p className="text-xs text-slate-400 mt-3"> {tUi("AI-generated practice context · original sources unchanged")} </p>
        </div>
      </div>
    </div>
  );
}
