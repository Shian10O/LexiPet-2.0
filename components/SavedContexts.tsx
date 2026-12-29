import { tUi } from "../services/interfaceLanguage";
import React from "react";
import type { CapturedContext } from "../types";
import DeleteContextButton, { type DeleteContext } from "./DeleteContextButton";
export type ContextManagement = { wordId: string; onDelete: DeleteContext };

/** Read-only by default; Forage collection management explicitly supplies delete. */
export default function SavedContexts({
  contexts,
  management,
}: {
  contexts: CapturedContext[];
  management?: ContextManagement;
}) {
  return (
    <section
      aria-label={tUi("Saved contexts")}
      className="rounded-2xl border border-indigo-100/70 bg-slate-50/60 p-5 space-y-3"
    >
      <h4 className="text-lg font-semibold text-slate-900">{tUi("Saved contexts")}</h4>
      {contexts.length ? (
        contexts.map((context) => (
          <blockquote
            key={context.id}
            className="rounded-xl border border-white/80 bg-white/70 p-3 space-y-2"
          >
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm leading-relaxed text-slate-700">
                {context.sentence || tUi("Word only")}
                {context.notes && <span className="block">{tUi("Note:")} {context.notes}</span>}
              </p>
              {management && (
                <DeleteContextButton
                  iconOnly
                  wordId={management.wordId}
                  contextId={context.id}
                  onDelete={management.onDelete}
                />
              )}
            </div>
            {context.sourceKind === "generated" && <p className="text-xs text-slate-500">{tUi("Generated content · not an original web source")}</p>}
            <p className="text-xs text-slate-400">
              {context.sourceUrl && /^https?:\/\//i.test(context.sourceUrl) ? (
                <a
                  href={context.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  {context.sourceTitle || tUi("Original source")}
                </a>
              ) : (
                context.sourceKind === "generated" ? tUi("Generated content") : context.sourceKind === "manual" ? tUi("User-provided context") : context.sourceTitle || tUi("Forage")
              )}
              {context.collectedAt
                ? ` · ${new Date(context.collectedAt).toLocaleDateString()}`
                : ""}
            </p>
          </blockquote>
        ))
      ) : (
        <p className="text-sm text-slate-500">{tUi("No saved contexts yet.")}</p>
      )}
    </section>
  );
}
