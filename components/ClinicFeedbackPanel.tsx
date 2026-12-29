import type { WritingFeedbackDocument as ClinicFeedback } from "../services/scoredWritingFeedback";
import React from "react";
import { getInterfaceLanguage, tUi } from "../services/interfaceLanguage";
import ClinicMetricBars from "./ClinicMetricBars";

const zh = () => getInterfaceLanguage() === "zh-CN";

/**
 * Shared feedback body for sentence, reconstruction and transfer.
 * The task’s independent indicators, corrections, optional polish and reference.
 */
export default function ClinicFeedbackPanel({
  document,
  density = "compact",
  label = "Clinic feedback",
}: {
  document: ClinicFeedback;
  density?: "compact" | "detailed";
  label?: string;
}) {
  const compact = density === "compact";
  const minorCategories = new Set(["spelling", "punctuation", "capitalization"]);
  const important = document.corrections.filter(item => !minorCategories.has(item.category));
  const primary = important.slice(0, 3);
  const minor = [...important.slice(3), ...document.corrections.filter(item => minorCategories.has(item.category))];
  const correction = (item: typeof document.corrections[number], index: number) => <li key={index} className="leading-relaxed"><span className="text-rose-700">{item.original}</span><span aria-hidden="true" className="mx-1 text-slate-400">→</span><span className="font-medium text-emerald-700">{item.correction}</span><span className="text-slate-500"> · {item.reason}</span></li>;
  return (
    <section
      aria-label={tUi(label)}
      className={`space-y-4 ${compact ? "text-sm" : "text-base"}`}
    >
      <ClinicMetricBars document={document} density={density} />

      {primary.length > 0 && (
        <section aria-label={tUi("Actual corrections")}>
          <h4 className="mb-2 font-semibold text-indigo-900">{tUi("Actual corrections")}</h4>
          <ul className="space-y-2">
            {primary.map((item, index) => (
              <li key={index} className="leading-relaxed">
                <span className="text-rose-700 line-through decoration-rose-300">
                  {item.original}
                </span>
                <span aria-hidden="true" className="mx-1 text-slate-400">
                  →
                </span>
                <span className="font-medium text-emerald-700">{item.correction}</span>
                <span className="text-slate-500"> · {item.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {minor.length > 0 && <details><summary className="cursor-pointer font-semibold text-slate-600">{tUi("Minor notes")}</summary><ul className="mt-2 space-y-2">{minor.map(correction)}</ul></details>}

      {document.improvements.length > 0 && (
        <section aria-label={tUi("Expression improvements")}>
          <h4 className="mb-2 font-semibold text-indigo-900">{tUi("Expression improvements")}</h4>
          <ul className="space-y-2">
            {document.improvements.map((item, index) => (
              <li key={index} className="leading-relaxed">
                <span className="text-slate-600">{item.original}</span>
                <span aria-hidden="true" className="mx-1 text-slate-400">
                  →
                </span>
                <span className="font-medium text-indigo-700">{item.suggestion}</span>
                <span className="text-slate-500"> · {item.reason}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label={tUi("Suggested rewrite")}>
        <h4 className="mb-2 font-semibold text-indigo-900">{tUi("Suggested rewrite")}</h4>
        <p
          className={`whitespace-pre-wrap rounded-xl bg-indigo-50/70 p-4 text-slate-800 ${
            compact ? "text-sm" : "text-base"
          }`}
        >
          {document.referenceRewrite}
        </p>
      </section>

      {document.transferTip && (
        <aside className="rounded-xl border border-amber-100 bg-amber-50/70 p-4 text-slate-700">
          <strong className="mr-2 text-amber-900">{tUi("Try this next time")}</strong>
          {document.transferTip}
        </aside>
      )}

      <p className="text-xs text-slate-400">
        {zh()
          ? "保存作品不需要 AI 批准。"
          : "Saving never needs AI approval."}
      </p>
    </section>
  );
}
