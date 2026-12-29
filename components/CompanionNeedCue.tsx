import { tUi } from "../services/interfaceLanguage";
import {usePetDialoguePosition} from "./usePetDialoguePosition";
import React, { useSyncExternalStore, useEffect, useState } from "react";
import { companionInteractions } from "../services/companionInteraction";
import {petLifePresentation} from "../services/petLifePresentation";
import { petStageSurface } from "../services/petStageSurface";
import type { PetNeed } from "../services/petStateEngine";

/** One reactive surface. Greetings have no inherited navigation action. */
export default function CompanionNeedCue({
  name,
  primaryNeed,
  contentReady,
  onNeed,
  invitation,
  onLater,
}: {
  name: string;
  primaryNeed: PetNeed;
  contentReady: boolean;
  onNeed: (need: Exclude<PetNeed, "none">) => void;
  invitation?: "morning" | "evening";
  onLater: () => void;
}) {
  const stageActive=useSyncExternalStore(petStageSurface.subscribe,petStageSurface.getSnapshot,petStageSurface.getSnapshot);
  const view = useSyncExternalStore(
    companionInteractions.subscribe,
    companionInteractions.getSnapshot,
    companionInteractions.getSnapshot,
  );
  const life=useSyncExternalStore(petLifePresentation.subscribe,petLifePresentation.getSnapshot,petLifePresentation.getSnapshot);
  const lifeLine=!view.typing&&!view.bubble&&primaryNeed==="none"&&!contentReady?life.line:undefined;
  const need =
    primaryNeed !== "none" ? primaryNeed : contentReady ? "companion" : "none";
  const [needVisible, setNeedVisible] = useState(true);
  useEffect(() => {setNeedVisible(true); const id = setTimeout(() => setNeedVisible(false), 20000); return () => clearTimeout(id);}, [need]);
  const action = lifeLine ? undefined : view.bubble
    ? view.bubble.action
    : need !== "none"
      ? need
      : undefined;
  const text =
    view.bubble?.text || lifeLine ||
    (needVisible && need === "feeding"
      ? tUi("One bite together?")
      : needVisible && need === "digestion"
        ? tUi("A little digestion?")
        : needVisible && need === "companion"
          ? `${name}${tUi(" wants some company?")}`
          : undefined);
  const label =
    action === "feeding"
      ? tUi("Feed together")
      : action === "digestion"
        ? tUi("Digest together")
        : tUi("Spend a moment together");
  const [shown,setShown]=useState<{text:string;action:typeof action}>(()=>text?{text,action}:undefined);
  useEffect(()=>{if(text){setShown({text,action});return;}const timer=setTimeout(()=>setShown(undefined),220);return()=>clearTimeout(timer);},[text,action]);
  const element=usePetDialoguePosition(".companion-anchor",shown?.text,view.cue?.token,stageActive);
  if (!shown || stageActive) return null;
  const displayedAction=shown.action;

  return (
    <div
      ref={element}
      data-bubble-leaving={!text||undefined}
      data-companion-need-cue
      data-companion-bubble={view.bubble ? true : undefined}
      data-bubble-kind={action ? "need" : "ordinary"}
      data-cue-need={need}
      data-need-emphasis={primaryNeed !== "none" ? primaryNeed : undefined}
      role="status"
    >
      {displayedAction ? (
        <button
          type="button"
          data-need-bubble
          data-primary-action={action}
          aria-label={label}
          title={label}
          onClick={() => displayedAction && text && onNeed(displayedAction)}
        >
          {tUi(shown.text)}
          <span aria-hidden="true"> ↗</span>
        </button>
      ) : (
        <p className="relative text-sm">{tUi(shown.text)}</p>
      )}
      {invitation && (
        <div
          data-reminder-window={invitation}
          className="text-xs mt-2 space-y-2"
        >
          <details><summary>{invitation === "morning"?tUi("Morning company"):tUi("Evening company")}</summary>{action !== "companion" ? (
            <button
              type="button"
              data-reminder-bubble
              aria-label={tUi("Spend a moment together")}
              onClick={() => onNeed("companion")}
            >
              {invitation === "morning"
                ? tUi("A little company whenever you have a moment.")
                : tUi("A moment together before the day winds down?")}
            </button>
          ) : (
            <p>
              {invitation === "morning"
                ? tUi("A little company whenever you have a moment.")
                : tUi("A moment together before the day winds down?")}
            </p>
          )}
          </details><button type="button" onClick={onLater} className="text-slate-400"> {tUi("Later")} </button>
        </div>
      )}
    </div>
  );
}
