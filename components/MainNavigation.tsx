import React from "react";
import { tUi } from "../services/interfaceLanguage";
import { PUBLIC_DEMO } from "../services/deploymentPolicy";
export default function MainNavigation({
  mode,
  feedingScene,
  primaryNeed,
  unreviewedCount = 0,
  contentReady = false,
  onNavigate,
}: {
  mode: string;
  feedingScene?: string;
  primaryNeed?: string;
  unreviewedCount?: number;
  contentReady?: boolean;
  onNavigate: Record<
    "forage" | "feeding" | "digestion" | "companion" | "studio",
    () => void
  >;
}) {
  return (
    <nav
      aria-label={tUi("Main navigation")}
      data-ui-role={"Main navigation"}
      className="flex flex-col gap-1.5"
    >
      <p className="px-4 text-[10px] text-slate-400 uppercase tracking-widest">
        {" "}
        {tUi("Pet Life")}{" "}
      </p>
      <button
        onClick={onNavigate.forage}
        className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === "READER" || mode === "ARCHIVE" ? "bg-indigo-50 text-indigo-700 font-bold" : "text-slate-500 hover:bg-slate-50"}`}
      >
        <i className="fas fa-plus-circle w-5"></i> {tUi("Forage")}{" "}
      </button>

      <button
        onClick={onNavigate.feeding}
        data-need-emphasis={
          primaryNeed === "feeding" || primaryNeed === "digestion"
            ? primaryNeed
            : undefined
        }
        className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${primaryNeed === "feeding" ? "ring-1 ring-amber-200" : primaryNeed === "digestion" ? "ring-1 ring-emerald-200" : ""} ${mode === "FEEDING" && feedingScene !== "digestion" ? "bg-indigo-50 text-indigo-700 font-bold" : "text-slate-500 hover:bg-slate-50"}`}
      >
        <i className="fas fa-utensils w-5"></i> {tUi("Feeding")}{" "}
        {unreviewedCount > 0 && (
          <span
            className={`ml-auto text-[10px] px-2 py-0.5 rounded-full ${primaryNeed === "feeding" ? "bg-amber-500 text-white" : "bg-slate-100 text-slate-500"}`}
          >
            {unreviewedCount}
          </span>
        )}
      </button>

      <button
        data-tutorial-target="digestion"
        type="button"
        className={`flex items-center gap-3 px-4 py-3 rounded-xl text-slate-500 ${mode === "FEEDING" && feedingScene === "digestion" ? "bg-emerald-50" : ""}`}
        onClick={onNavigate.digestion}
      >
        <i className="fas fa-leaf w-5" /> {tUi("Digestion")}{" "}
      </button>
      <button
        data-tutorial-target="companion"
        onClick={onNavigate.companion}
        data-need-emphasis={
          primaryNeed === "companion" ? "companion" : undefined
        }
        className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${primaryNeed === "companion" ? "ring-1 ring-indigo-200" : ""} ${mode === "DAILY_REVIEW" ? "bg-indigo-50 text-indigo-700 font-bold" : "text-slate-500 hover:bg-slate-50"}`}
      >
        <i className="fas fa-heart w-5"></i> {tUi("Companion Time")}{" "}
        {contentReady && (!PUBLIC_DEMO || primaryNeed === "companion") && (
          <span
            aria-label={tUi("Companion content ready")}
            className={`ml-auto h-2 w-2 rounded-full ${primaryNeed === "companion" ? "bg-indigo-500" : "bg-slate-300"}`}
          />
        )}
      </button>

      <p className="px-4 mt-3 text-[10px] text-slate-400 uppercase tracking-widest">
        {" "}
        {tUi("Personal Learning")}{" "}
      </p>
      <button
        data-tutorial-target="studio"
        onClick={onNavigate.studio}
        className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === "EXERCISE" || mode === "WRITING_CLINIC" ? "bg-indigo-50 text-indigo-700 font-bold" : "text-slate-500 hover:bg-slate-50"}`}
      >
        <i className="fas fa-dumbbell w-5"></i> {tUi("Studio")}{" "}
      </button>
    </nav>
  );
}
