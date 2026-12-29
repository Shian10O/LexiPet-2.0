import { tUi } from "../services/interfaceLanguage";
import React from "react";
import type { Passage } from "../types";
export default function PassagePracticeActions({
  passage,
  onFeast,
  onWriting,
}: {
  passage: Passage;
  onFeast: (p: Passage) => void;
  onWriting: (p: Passage) => void;
}) {
  if (!passage.content.trim()) return null;
  return (
    <div
      className="passage-practice-actions"
      aria-label={tUi("Practise this passage")}
    >
      <button className="passage-feast" onClick={() => onFeast(passage)}>
        <span aria-hidden="true">♨</span>
        <strong>{tUi("Grand Feast")}</strong>
        <small>
          {passage.feastProgress && !passage.feastProgress.completedAt
            ? tUi("Continue your full-passage typing")
            : tUi("Type the whole passage, one paragraph at a time")}
        </small>
      </button>
      <button className="passage-writing" onClick={() => onWriting(passage)}>
        <span aria-hidden="true">✎</span>
        <strong>{tUi("Practice Writing")}</strong>
        <small>{tUi("Bring this reference into Writing Clinic")}</small>
      </button>
    </div>
  );
}
