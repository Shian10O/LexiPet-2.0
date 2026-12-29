import { tUi } from "../services/interfaceLanguage";
import { usePetDialoguePosition } from "./usePetDialoguePosition";
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
  useRef,
} from "react";
import type { PetEngineState } from "../services/petStateEngine";
import {
  companionInteractions,
  companionSignal,
} from "../services/companionInteraction";
import { petStageSurface } from "../services/petStageSurface";
import {
  claimCelebration,
  type LearningCompletion,
  type CompletionKind,
} from "../services/learningCompletion";
import SoftPet from "./SoftPet";
export const LearningPetAppearance = createContext<{
  name: string;
  state: PetEngineState;
  pat: () => void;
} | null>(null);
export default function LearningPetStage({
  kind,
  completion,
  onStudio,
  extra,
}: {
  kind: CompletionKind;
  completion?: LearningCompletion;
  onStudio: () => void;
  extra?: React.ReactNode;
}) {
  const pet = useContext(LearningPetAppearance);
  const view = useSyncExternalStore(
    companionInteractions.subscribe,
    companionInteractions.getSnapshot,
    companionInteractions.getSnapshot,
  );
  const [celebrating, setCelebrating] = useState(false);
  const ownCelebration = useRef<{ id: string; until: number }>();
  useEffect(() => petStageSurface.enter(), []);
  useEffect(() => {
    if (!completion) {
      setCelebrating(false);
      return;
    }
    if (ownCelebration.current?.id !== completion.id) {
      if (!claimCelebration(completion.id)) return;
      ownCelebration.current = { id: completion.id, until: Date.now() + 6500 };
      companionSignal({
        type: "learning_set_completed",
        id: completion.id,
        kind,
      });
    }
    const remaining = ownCelebration.current.until - Date.now();
    setCelebrating(remaining > 0);
    const timer = setTimeout(
      () => setCelebrating(false),
      Math.max(0, remaining),
    );
    return () => clearTimeout(timer);
  }, [completion?.id]);
  const speech =
    view.bubble && (celebrating || view.cue?.event === "pat")
      ? view.bubble.text
      : undefined;
  const dialogue = usePetDialoguePosition(
    "[data-stage-actor]",
    speech,
    view.cue?.token,
  );
  const label =
    kind === "digestion"
      ? tUi("Want to type together?")
      : kind === "companion"
        ? tUi("Let's play with words!")
        : tUi("Try a little rewriting?");
  const resting =
    kind === "digestion"
      ? tUi("A quiet moment for my tummy.")
      : kind === "companion"
        ? tUi("I'm here whenever the next card is ready.")
        : tUi("A little pause tastes good, too.");
  return (
    <section
      data-learning-pet-stage
      data-completion-kind={kind}
      data-celebrating={celebrating || undefined}
      className="learning-pet-stage"
      aria-label={celebrating ? tUi("Learning completed") : tUi("Lexi resting")}
    >
      <div data-stage-actor>
        {pet && (
          <SoftPet
            physical={pet.state}
            view={view}
            bond={pet.state.bond.value}
            relationship={pet.state.relationship}
            name={pet.name}
            onPat={pet.pat}
            surface="stage"
          />
        )}
        {speech && (
          <div ref={dialogue} className="stage-dialogue" role="status">
            {tUi(speech)}
          </div>
        )}
      </div>
      <div className="stage-caption">
        <h3>
          {celebrating
            ? kind === "feast"
              ? tUi("A whole passage, together.")
              : kind === "companion"
                ? tUi("Both rounds, together.")
                : kind === "digestion"
                  ? tUi("All digested!")
                  : tUi("One lovely feeding, finished.")
            : tUi(resting)}
        </h3>
        {completion && (completion.sentences || completion.words) ? (
          <p>
            {completion.sentences
              ? `${completion.sentences} ${kind === "digestion" ? tUi("practice groups") : completion.sentences === 1 ? tUi("sentence") : tUi("sentences")}`
              : ""}
            {completion.words
              ? ` · ${completion.words} ${completion.words === 1 ? tUi("word") : tUi("words")}`
              : ""}{" "} {tUi("saved")} </p>
        ) : null}
      </div>
      <button type="button" className="stage-next" onClick={onStudio}>
        {tUi(label)}
        <span aria-hidden="true"> ↗</span>
      </button>
      {extra}
    </section>
  );
}
