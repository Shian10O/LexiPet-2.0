import {tUi} from "../services/interfaceLanguage";
import SoftPet from "./SoftPet";
import React, { useSyncExternalStore } from "react";
import { companionInteractions } from "../services/companionInteraction";
import { kaomojiRenderer } from "../services/companionRenderer";

export function CompanionExpression({
  bond,
  secondary = false,
  onPat,
  name = "Lexi",
  relationship,
  physical,
}: {
  physical?: import("../services/petPhysicalVisual").PhysicalPet;
  bond: number;
  secondary?: boolean;
  onPat: () => void;
  name?: string;
  relationship?: ReturnType<typeof import("../services/relationshipGrowth").relationshipView>;
}) {
  const view = useSyncExternalStore(
    companionInteractions.subscribe,
    companionInteractions.getSnapshot,
    companionInteractions.getSnapshot,
  );
  if (!secondary)
    return <SoftPet view={view} bond={bond} onPat={onPat} name={name} relationship={relationship} physical={physical} />;
  const visual = kaomojiRenderer(view, bond);
  return (
    <button
      type="button"
      aria-label={secondary ? tUi("Pat keyboard companion") : `Pat ${name}`}
      data-companion-surface={secondary ? "keyboard" : "anchor"}
      data-companion-reaction={view.reaction}
      onPointerDown={(event) => event.preventDefault()}
      onClick={onPat}
      className={
        secondary
          ? "w-full h-full flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg"
          : "text-4xl h-12 flex items-center outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg"
      }
    >
      <span
        key={view.version}
        className={
          visual.motion === "celebrate"
            ? "companion-celebrate"
            : visual.motion === "soft"
              ? "companion-soft"
              : (view.origin === "ambient" || view.origin === "need") &&
                  !view.typing
                ? "companion-idle"
                : ""
        }
      >
        {visual.text}
      </span>
      {secondary && view.keyboardLine && (
        <span data-keyboard-line>{tUi(view.keyboardLine)}</span>
      )}
    </button>
  );
}
export function CompanionBubble({
  onAction,
}: {
  onAction: (action: "feeding" | "digestion" | "companion") => void;
}) {
  const view = useSyncExternalStore(
    companionInteractions.subscribe,
    companionInteractions.getSnapshot,
    companionInteractions.getSnapshot,
  );
  if (!view.bubble) return null;
  const { bubble } = view;
  return (
    <div
      data-companion-bubble
      role="status"
      className="absolute top-0 right-0 max-w-[170px] rounded-xl border border-slate-100 bg-white shadow-sm px-2 py-1 text-xs text-slate-500 z-10"
    >
      {bubble.action ? (
        <button
          type="button"
          className="text-indigo-600"
          onClick={() => onAction(bubble.action!)}
        >
          {tUi(bubble.text)}
        </button>
      ) : (
        tUi(bubble.text)
      )}
    </div>
  );
}
