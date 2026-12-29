import { tUi } from "../services/interfaceLanguage";
import React, { useEffect, useRef } from "react";
import {
  observeTypedValue,
  flushTypingEvidence,
} from "../services/typingEvidence";
import { sameTypingChar } from "../services/sentencePractice";

/** The original itself is the typing surface; no second sentence input. */
export default function InlineTyping({
  text,
  practiceId,
  value,
  onChange,
  onMistake,
  onComplete,
  label = tUi("Type on the sentence"),
  tone = "default",
  preview = false,
  onWordClick,
}: {
  key?: string;
  text: string;
  practiceId?: string;
  value: string;
  onChange: (value: string) => void;
  onMistake?: (actual: string, position: number) => void;
  onComplete: () => void;
  label?: string;
  tone?: "default" | "studio";
  preview?: boolean;
  onWordClick?: (position: number) => void;
}) {
  const surface = useRef<HTMLDivElement>(null);
  const ownPractice = useRef(practiceId || crypto.randomUUID());
  useEffect(
    () => () => {
      if (!preview) flushTypingEvidence();
    },
    [preview],
  );
  useEffect(() => {
    surface.current?.focus();
  }, []);
  const append = (input: string) => {
    let next = value;
    for (const char of input) {
      if (next.length >= text.length) break;
      const expected = text[next.length];
      if (!sameTypingChar(char, expected)) onMistake?.(char, next.length);
      next += sameTypingChar(char, expected) ? expected : char;
    }
    if (!preview)
      observeTypedValue(
        ownPractice.current,
        "sentence",
        "copy",
        text,
        value,
        next,
      );
    onChange(next);
    if (next === text && !preview) flushTypingEvidence();
    if (next === text) onComplete();
  };
  useEffect(() => {
    const virtualSpace = (event: KeyboardEvent) => {
      if (event.isTrusted || event.target !== window || event.key !== " ")
        return;
      append(" ");
      surface.current?.focus();
    };
    window.addEventListener("keydown", virtualSpace);
    return () => window.removeEventListener("keydown", virtualSpace);
  }, [text, value]);
  return (
    <div className="space-y-3">
      <div
        ref={surface}
        tabIndex={0}
        role="group"
        aria-label={label}
        className={`text-2xl leading-loose whitespace-pre-wrap outline-none rounded-xl focus:ring-2 p-3 cursor-text ${tone === "studio" ? "focus:ring-emerald-200 border border-emerald-200" : "focus:ring-indigo-200"}`}
        onClick={() => surface.current?.focus()}
        onCompositionEnd={(event) => append(event.data)}
        onKeyDown={(event) => {
          if (
            event.nativeEvent.isComposing ||
            event.ctrlKey ||
            event.metaKey ||
            event.altKey
          )
            return;
          if (event.key === "Backspace") {
            event.preventDefault();
            onChange(value.slice(0, -1));
          } else if (
            event.key.length === 1 ||
            (event.key === "Enter" && text[value.length] === "\n")
          ) {
            event.preventDefault();
            append(event.key === "Enter" ? "\n" : event.key);
          }
        }}
      >
        {text.split("").map((char, index) => (
          <span
            key={index}
            onClick={() => onWordClick?.(index)}
            data-typed={
              index < value.length
                ? value[index] === char
                  ? "correct"
                  : "incorrect"
                : "pending"
            }
            className={`${index < value.length ? (value[index] === char ? "text-indigo-900 bg-indigo-50" : "text-red-700 bg-red-100") : "text-slate-300"} ${index === value.length ? "border-l-2 border-indigo-500" : ""}`}
          >
            {char}
          </span>
        ))}
      </div>
      <p className="text-xs text-slate-500">
        {" "}
        {tUi(
          "Click the sentence and type. Each character gains color as you go. Use Backspace to correct a slip.",
        )}{" "}
      </p>
    </div>
  );
}
