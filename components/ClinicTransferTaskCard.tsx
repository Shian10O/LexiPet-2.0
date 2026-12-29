import React from "react";
import { tUi } from "../services/interfaceLanguage";
import type { TransferGeneration, TransferTask } from "../services/clinicContract";

/**
 * Transfer task card: English prompt + checkable requirements + the learner's
 * selected expressions. Optional reference expressions start collapsed.
 * fitnessBasis is internal quality evidence and is never rendered.
 */
export default function ClinicTransferTaskCard({
  envelope,
  busy,
  onRetry,
  onUseFallback,
}: {
  envelope: TransferGeneration;
  busy?: boolean;
  onRetry: () => void;
  onUseFallback: (task: TransferTask) => void;
}) {
  const task = envelope.decision === "accept" ? envelope.candidate : null;

  if (!task)
    return (
      <section
        aria-label={tUi("Transfer task unavailable")}
        className="rounded-2xl border border-amber-200 bg-amber-50/70 p-5 space-y-3"
      >
        <h3 className="font-semibold text-amber-900">
          {tUi("This task did not pass the quality check")}
        </h3>
        <ul className="list-disc pl-5 text-sm text-amber-900/90 space-y-1">
          {envelope.rejectionReasons.map((reason, index) => (
            <li key={index}>{reason}</li>
          ))}
        </ul>
        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            className="candy-button disabled:opacity-40"
            disabled={busy}
            onClick={onRetry}
          >
            {tUi("Try another task")}
          </button>
          {envelope.fallback && (
            <button
              type="button"
              className="rounded-xl border border-amber-300 px-4 py-2 text-sm font-semibold text-amber-900 disabled:opacity-40"
              disabled={busy}
              onClick={() => onUseFallback(envelope.fallback!)}
            >
              {tUi("Use the safer task")}
            </button>
          )}
        </div>
      </section>
    );

  return (
    <section aria-label={tUi("Transfer task")} className="space-y-4">
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          {tUi("Your Writing Prompt")}
        </h3>
        <p className="text-lg leading-relaxed text-slate-800">{task.prompt}</p>
      </div>

      <div>
        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
          {tUi("Task requirements")}
        </h4>
        <ol className="list-decimal pl-5 space-y-1 text-slate-700">
          {task.taskRequirements.map((requirement) => (
            <li key={requirement.id}>{requirement.text}</li>
          ))}
        </ol>
      </div>

      {task.targetExpressions.length > 0 && (
        <div>
          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            {tUi("Expressions to reuse")}
          </h4>
          <div className="flex flex-wrap gap-2">
            {task.targetExpressions.map((target) => (
              <span
                key={target.expression}
                className="rounded-lg border border-indigo-100 bg-indigo-50 px-3 py-1 text-sm text-indigo-900"
              >
                {target.expression}
              </span>
            ))}
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {tUi("Natural inflections are fine; do not force a phrase that does not fit.")}
          </p>
        </div>
      )}

      {task.referenceExpressions.length > 0 && (
        <details className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 text-sm">
          <summary className="cursor-pointer text-slate-600">
            {tUi("Optional expressions (reference only)")}
          </summary>
          <ul className="mt-2 space-y-1">
            {task.referenceExpressions.map((item) => (
              <li key={item.expression}>
                <span className="font-medium text-slate-700">{item.expression}</span>
                {item.note && <span className="text-slate-500"> · {item.note}</span>}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
