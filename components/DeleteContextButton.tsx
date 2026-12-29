import {tUi} from "../services/interfaceLanguage";
import React, { useRef, useState } from "react";

export type DeleteContext = (
  wordId: string,
  contextId: string,
) => Promise<void>;

export default function DeleteContextButton({
  wordId,
  contextId,
  onDelete,
  iconOnly = false,
}: {
  wordId: string;
  contextId: string;
  onDelete: DeleteContext;
  iconOnly?: boolean;
}) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        aria-label={iconOnly ? tUi("Delete This Context") : undefined}
        title={iconOnly ? tUi("Delete this context") : undefined}
        className={`text-xs text-slate-500 hover:text-red-600 disabled:opacity-50 ${iconOnly ? "p-2 rounded-lg hover:bg-rose-50" : "py-2"}`}
        onClick={async (event) => {
          event.stopPropagation();
          if (pending.current) return;
          pending.current = true;
          setBusy(true);
          setError("");
          try {
            await onDelete(wordId, contextId);
          } catch {
            setError(tUi("Could not delete. Click Delete This Context to retry."));
          } finally {
            pending.current = false;
            setBusy(false);
          }
        }}
      >
        {iconOnly ? (
          <i
            aria-hidden="true"
            className={busy ? "fas fa-spinner fa-spin" : "far fa-trash-alt"}
          />
        ) : busy ? (
          tUi("Deleting this context…")
        ) : (
          tUi("Delete This Context")
        )}
      </button>
      {error && (
        <span role="alert" className="text-xs text-red-600">
          {error}
        </span>
      )}
    </span>
  );
}
