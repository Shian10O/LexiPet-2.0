import { tUi } from "../services/interfaceLanguage";
import React, { createContext, useContext, useEffect, useState } from "react";
import type { CapturedWord } from "../types";
export const WordNotesContext = createContext<{
  words: CapturedWord[];
  save: (id: string, note: string, remove: boolean) => Promise<void>;
} | null>(null);
export default function WordNotes({
  word,
  wordId,
}: {
  word: string;
  wordId?: string;
}) {
  const store = useContext(WordNotesContext);
  const saved = store?.words.find((w) =>
    wordId ? w.id === wordId : w.word.toLowerCase() === word.toLowerCase(),
  );
  if (!saved || !store) return null;
  return (
    <WordNoteEditor
      key={saved.id}
      value={saved.notes || ""}
      onSave={(text, remove) => store.save(saved.id, text, remove)}
    />
  );
}
export function WordNoteEditor({
  value,
  onSave,
}: {
  key?: string;
  value: string;
  onSave: (text: string, remove: boolean) => Promise<void>;
}) {
  const [draft, setDraft] = useState(value),
    [dirty, setDirty] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [status, setStatus] = useState("");
  useEffect(() => {
    if (!dirty) setDraft(value);
  }, [value]);
  const submit = async (remove = false) => {
    if (busy) return;
    if (!remove && !draft.trim()) {
      setError(tUi("Write a note, or use Delete note to remove it."));
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(remove ? "" : draft.trim(), remove);
      setDraft(remove ? "" : draft.trim());
      setDirty(false);
      setStatus(remove ? tUi("Note deleted.") : tUi("Note saved."));
    } catch (e) {
      setError(
        e instanceof Error ? e.message : tUi("Could not save. Your input is kept."),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="rounded-xl border border-slate-100 p-3" data-word-notes>
      <summary className="cursor-pointer text-sm font-semibold"> {tUi("Personal note")}{value.trim() ? " · saved" : ""}
      </summary>
      <label className="block text-xs text-slate-500 mt-3"> {tUi("Word note · independent of this context")} <textarea
          aria-label={tUi("Personal word note")}
          maxLength={5000}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setDirty(true);
            setStatus("");
          }}
          className="w-full rounded-xl border p-3 mt-2 text-sm"
          rows={3}
        />
      </label>
      <div className="flex gap-3 mt-2">
        <button
          type="button"
          className="candy-button"
          disabled={busy}
          onClick={() => submit()}
        > {tUi("Save note")} </button>
        {!!value.trim() && (
          <button
            type="button"
            className="text-sm"
            disabled={busy}
            onClick={() => submit(true)}
          > {tUi("Delete note")} </button>
        )}
      </div>
      {status && (
        <p role="status" className="text-xs mt-2">
          {status}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-700 mt-2">
          {tUi(error)}
        </p>
      )}
    </details>
  );
}
