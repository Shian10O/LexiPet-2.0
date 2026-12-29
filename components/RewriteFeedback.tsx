import ClinicFeedbackPanel from "./ClinicFeedbackPanel";
import React from "react";
import { tUi } from "../services/interfaceLanguage";
import {
  achievementView,
  achievementLabel,
  notePriority,
  noteText,
  type RewriteAssessment,
} from "../services/rewriteAchievement";
export default function RewriteFeedback({
  feedback,
}: {
  feedback: RewriteAssessment;
}) {
  if ("document" in feedback) return <ClinicFeedbackPanel document={feedback.document} label="Rewrite feedback" />;
  const view = achievementView(feedback),
    main = view.notes
      .filter((n) => notePriority(n) < 5)
      .sort((a, b) => notePriority(a) - notePriority(b))
      .slice(0, 3),
    other = view.notes.filter((n) => !main.includes(n));
  return (
    <section
      aria-label={tUi("Rewrite feedback")}
      className="space-y-5 rounded-2xl border border-indigo-100 bg-white p-5"
    >
      <div className="grid gap-4 md:grid-cols-3">
        {(["meaning", "rewrite", "language"] as const).map((key) => {
          const d = view.dimensions[key];
          return (
            <div key={key} className="space-y-2">
              <h4 className="font-semibold text-indigo-900">
                {tUi(
                  key === "meaning"
                    ? "Meaning"
                    : key === "rewrite"
                      ? "Rewrite"
                      : "Language",
                )}
              </h4>
              <span
                className={
                  "inline-block rounded-full px-3 py-1 text-sm " +
                  (d.status === "fully_achieved"
                    ? "bg-emerald-50 text-emerald-800"
                    : d.status === "mostly_achieved"
                      ? "bg-indigo-50 text-indigo-800"
                      : "bg-amber-50 text-amber-800")
                }
              >
                {tUi(achievementLabel(d.status))}
              </span>
              <p className="text-sm text-slate-600">{tUi(d.reason)}</p>
              {d.nextStep && (
                <p className="text-sm text-slate-500">{tUi(d.nextStep)}</p>
              )}
            </div>
          );
        })}
      </div>
      {!!main.length && (
        <div>
          <h4 className="font-semibold text-indigo-900">
            {tUi("Things to fix")}
          </h4>
          <ul className="mt-2 space-y-2 text-sm">
            {main.map((n, i) => (
              <li key={i}>
                {tUi(noteText(n))}
                {n.user_span && (
                  <span className="text-slate-500"> · “{n.user_span}”</span>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {!!other.length && (
        <details className="text-sm text-slate-500">
          <summary>{tUi("Minor notes")}</summary>
          <ul className="mt-2 space-y-2">
            {other.map((n, i) => (
              <li key={i}>{tUi(noteText(n))}</li>
            ))}
          </ul>
        </details>
      )}
      <p className="text-xs text-slate-500">
        {tUi(
          "Use the suggestions to revise. Saving remains available without AI approval.",
        )}
      </p>
    </section>
  );
}
