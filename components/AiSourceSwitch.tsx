import React from "react";
import { tUi } from "../services/interfaceLanguage";

/** Accessible segmented control shared by Insight and Writing Clinic. */
export default function AiSourceSwitch<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: readonly { id: T; label: string }[];
  onChange: (value: T) => void;
}) {
  return (
    <div
      role="tablist"
      aria-label={label}
      className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-white/70 p-1"
    >
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          role="tab"
          aria-selected={value === option.id}
          data-testid={`ai-source-${option.id}`}
          className={`rounded-lg px-3 py-2 text-sm font-semibold ${
            value === option.id
              ? "bg-indigo-600 text-white"
              : "text-slate-600 hover:bg-slate-100"
          }`}
          onClick={() => onChange(option.id)}
        >
          {tUi(option.label)}
        </button>
      ))}
    </div>
  );
}
