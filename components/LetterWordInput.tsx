import { tUi } from "../services/interfaceLanguage";
import React, { useRef } from "react";

export default function LetterWordInput({
  id,
  answer,
  value,
  resolved,
  onChange,
  onSubmit,
  inputRef,
  autoFocus,
  reencoding = false,
  inlineHelp = true,
  onShowWord,
  onFocus,
}: {
  key?: string;
  id: string;
  answer: string;
  value: string;
  resolved: boolean;
  autoFocus?: boolean;
  reencoding?: boolean;
  inlineHelp?: boolean;
  onShowWord?: () => void;
  onFocus?: () => void;
  onChange: (value: string, composing?: boolean) => void;
  onSubmit: () => void;
  inputRef: (element: HTMLInputElement | null) => void;
}) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <span
      className="inline-flex flex-col align-middle mx-1 gap-1"
      data-letter-word={id}
    >
      {inlineHelp && reencoding && !resolved && (
        <span className="text-sm text-slate-600" data-reencoding-word={id}> {tUi("Look and type once:")} <strong>{answer}</strong>
        </span>
      )}
      <span
        className="relative inline-flex flex-wrap gap-1 cursor-text"
        onClick={() => field.current?.focus()}
      >
        <input
          ref={(element) => {
            field.current = element;
            inputRef(element);
          }}
          aria-label={tUi("Missing word {id}",{id})}
          value={value}
          maxLength={answer.length}
          autoFocus={autoFocus}
          autoComplete="off"
          onFocus={onFocus}
          spellCheck={false}
          disabled={resolved}
          onChange={(event) =>
            onChange(event.target.value, event.nativeEvent.isComposing)
          }
          onCompositionEnd={(event) => onChange(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.nativeEvent.isComposing &&
              event.nativeEvent.keyCode !== 229 &&
              !event.repeat
            ) {
              event.preventDefault();
              event.stopPropagation();
              onSubmit();
            }
          }}
          className="absolute inset-0 w-full h-full opacity-0 cursor-text peer"
        />
        {Array.from(answer).map((letter, index) => {
          const wrong =
            resolved &&
            (value[index] || "").toLowerCase() !== letter.toLowerCase();
          return (
            <span
              key={index}
              aria-hidden="true"
              data-letter-result={
                resolved ? (wrong ? "wrong" : "correct") : "pending"
              }
              className={`inline-flex flex-col items-center justify-center w-8 min-h-10 text-xl rounded-md border peer-focus:ring-1 peer-focus:ring-indigo-400 ${resolved ? (wrong ? "bg-red-50 border-red-300 text-indigo-900" : "bg-emerald-50 border-emerald-200 text-indigo-900") : "bg-indigo-50 border-indigo-200 text-indigo-900"}`}
            >
              {wrong && (
                <span className="text-xs text-red-600 line-through">
                  {value[index] || "·"}
                </span>
              )}
              {resolved ? letter : value[index] || "\u00a0"}
            </span>
          );
        })}
      </span>
      {inlineHelp && !resolved && (
        <button
          type="button"
          onClick={onSubmit}
          className="text-xs text-indigo-600 self-start underline"
        >
          {value
            ? tUi("Submit word")
            : reencoding
              ? tUi("Type the shown word")
              : tUi("Show Word / Forgot")}
        </button>
      )}
      {inlineHelp && !resolved && !!value && !reencoding && onShowWord && (
        <button
          type="button"
          onClick={onShowWord}
          className="text-xs text-slate-500 self-start underline"
        > {tUi("Show Word / Forgot")} </button>
      )}
      {resolved && value.toLowerCase() !== answer.toLowerCase() && (
        <span role="status" className="text-xs leading-normal text-red-700"> {tUi("You typed:")} {value || "(skipped)"} {tUi("· Correct:")} {answer}
        </span>
      )}
    </span>
  );
}
