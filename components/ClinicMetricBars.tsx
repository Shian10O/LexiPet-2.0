import React from "react";
import { taskMetricIds, metricRubrics } from "../services/clinicContract";
import { scoreLevel, writingLevelLabels, type WritingFeedbackDocument } from "../services/scoredWritingFeedback";
import { tUi } from "../services/interfaceLanguage";

const primary = {
  sentence: "effective_rephrasing",
  reconstruction: "coherence_organisation",
  transfer: "expression_transfer",
} as const;

export default function ClinicMetricBars({ document, labels = {} }: { document: WritingFeedbackDocument; density?: "compact" | "detailed"; labels?: Record<string,string> }) {
  const main = primary[document.taskType];
  const order = [main, ...taskMetricIds[document.taskType].filter(id => id !== main)];
  const colors = ["#e4baaf", "#bec7eb", "#bcdcca", "#e6cda7"];
  return (
    <section aria-label={tUi("Writing feedback indicators")} className="grid gap-3 sm:grid-cols-3">
      {order.map((id, index) => {
        const metric = document.metrics.find(metric => metric.id === id)!;
        const level = "score" in metric
          ? metric.score === null ? null : scoreLevel(metric.score)
          : "level" in metric ? metric.level : null;
        const fill = "score" in metric ? metric.score : level === null ? null : level * 25;
        const label = labels[id] || (id === "effective_rephrasing" ? "Rewrite"
          : document.taskType === "sentence" && id === "language_accuracy" ? "Grammar & Spelling"
          : document.taskType === "sentence" && id === "contextual_appropriateness" ? "Register & Style"
          : metricRubrics[id].en);
        const state = tUi(level === null ? "Not assessed" : writingLevelLabels[level]);
        return (
          <div key={id} className={index === 0 ? "rounded-2xl border bg-white/80 p-4 sm:col-span-3" : "rounded-xl border bg-white/80 p-3"}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className={index === 0 ? "text-base font-semibold" : "font-semibold"}>{tUi(label)}</h4>
              <div
                className={"relative isolate flex min-w-32 flex-1 items-center justify-center overflow-hidden rounded-full bg-slate-100 px-2 text-center text-xs text-slate-800 " + (index === 0 ? "min-h-9" : "min-h-7")}
                role={fill === null ? undefined : "progressbar"} aria-label={tUi(label)}
                aria-valuemin={fill === null ? undefined : 0}
                aria-valuemax={fill === null ? undefined : "score" in metric ? 100 : 4}
                aria-valuenow={fill === null ? undefined : "score" in metric ? metric.score! : level!}
                aria-valuetext={fill === null ? undefined : state}
              >
                {fill !== null && <span aria-hidden="true" className="absolute inset-y-0 left-0 -z-10" style={{width: fill + "%", background: colors[index]}} />}
                <span>{state}</span>
              </div>
            </div>
            <p className="mt-2 text-sm text-slate-600">{metric.evidence}</p>
          </div>
        );
      })}
    </section>
  );
}

