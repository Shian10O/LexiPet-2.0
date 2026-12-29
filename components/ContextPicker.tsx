import { tUi } from "../services/interfaceLanguage";
import React from "react";
import { CapturedWord } from "../types";
import { contextsOf } from "../services/learning";

export default function ContextPicker({
  word,
  value,
  onChange,
  disabled = false,
  hideSentence = false,
}: {
  word: CapturedWord;
  value: string;
  onChange: (id: string) => void;
  disabled?: boolean;
  hideSentence?: boolean;
}) {
  const contexts = contextsOf(word).filter((context) =>
    context.sentence.trim(),
  );
  return (
    <div className="space-y-2">
      {contexts.length > 1 && (
        <label className="block text-sm text-slate-600"> {tUi("Practice context")} <select
            aria-label={tUi("Practice context")}
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            className="block w-full mt-2 border rounded-xl p-3 bg-white"
          >
            {contexts.map((context, index) => (
              <option key={context.id} value={context.id}>
                {index + 1}.{" "}
                {hideSentence ? tUi("Saved context") : context.sentence.slice(0, 90)}{" "}
                · {context.sourceTitle || tUi("Forage")} {tUi("· Practiced")}{" "}
                {context.practiceCount || 0} {tUi("times")} </option>
            ))}
          </select>
          <span className="text-xs"> {tUi("Starts with a less-practiced context. Choose any saved sentence.")} </span>
        </label>
      )}
      {word.sourceUrl && /^https?:\/\//i.test(word.sourceUrl) && (
        <a
          href={word.sourceUrl}
          target="_blank"
          rel="noreferrer"
          className="text-xs text-indigo-600 underline"
        > {tUi("Open original source")} </a>
      )}
    </div>
  );
}
