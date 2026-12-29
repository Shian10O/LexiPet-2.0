import { tUi } from "../services/interfaceLanguage";
import React, { useMemo } from "react";
import type { CapturedWord, LearningEvent, ReviewEvent } from "../types";
import { previewRelationshipMigration } from "../services/relationshipGrowth";
export default function RelationshipPreview({
  words,
  events,
  reviews,
}: {
  words: CapturedWord[];
  events: LearningEvent[];
  reviews: ReviewEvent[];
}) {
  const preview = useMemo(
    () =>
      previewRelationshipMigration(
        words,
        events,
        reviews,
        Date.now(),
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      ),
    [words, events, reviews],
  );
  return (
    <details
      className="border rounded-xl p-3 text-sm"
      aria-label={tUi("Relationship migration preview")}
    >
      <summary>{tUi("Long-term relationship · migration preview")}</summary>
      <div className="space-y-2 mt-3">
        <p>{tUi("No migration has been applied.")}</p>
        <p> {tUi("Reliable saved facts:")} {preview.receipts} ·{" "}
          {Object.keys(preview.view.days).length} {tUi("active dates ·")}{" "}
          {preview.view.credits.toFixed(2)} {tUi("credits.")} </p>
        <p> {tUi("Option A: use reliable history →")} {Math.round(preview.view.fill * 100)} {tUi("% liquid. Option B: start from now → 15% liquid.")} </p>
        <p>{preview.warning}</p>
        <p> {tUi("Awaiting your explicit approval before either option is applied. Existing Bond and progress remain unchanged.")} </p>
      </div>
    </details>
  );
}
