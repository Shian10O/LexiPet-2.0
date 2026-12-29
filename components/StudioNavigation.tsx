import { tUi } from "../services/interfaceLanguage";
import React from "react";
export type StudioTab = "WORD" | "SENTENCE" | "RECALL" | "CLINIC";
export default function StudioNavigation({
  active,
  onSelect,
}: {
  active: StudioTab | "MUSCLE_MEMORY";
  onSelect: (tab: StudioTab) => void;
}) {
  return (
    <nav
      aria-label={tUi("Studio sections")} data-ui-role={"Studio sections"}
      data-ui-studio={active}
      className="flex bg-white p-1.5 rounded-2xl shadow-sm border border-slate-100 mb-10 max-w-4xl mx-auto"
    >
      {(
        [
          ["WORD", tUi("Words")],
          ["SENTENCE", tUi("Sentence Typing")],
          ["RECALL", tUi("Rewrite")],
          ["CLINIC", tUi("Writing Clinic")],
        ] as const
      ).map(([tab, label]) => (
        <button
          type="button"
          key={tab}
          aria-pressed={active === tab}
          onClick={() => onSelect(tab)}
          className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${active === tab ? "bg-indigo-600 text-white shadow-md" : "text-slate-500 hover:bg-slate-50"}`}
        >
          {label}
        </button>
      ))}
    </nav>
  );
}
