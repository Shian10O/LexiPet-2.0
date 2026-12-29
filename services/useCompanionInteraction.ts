import { useEffect, useRef } from "react";
import {
  companionInteractions,
  companionSignal,
  type CompanionScene,
} from "./companionInteraction";
import type { PetEngineState } from "./petStateEngine";

export function useCompanionInteraction(
  scene: CompanionScene,
  state: PetEngineState,
) {
  const currentScene = useRef(scene);
  currentScene.current = scene;
  useEffect(() => {
    companionInteractions.configure(state);
  }, [state.primaryNeed, state.mood]);
  useEffect(() => {
    companionSignal({ type: "scene", scene });
  }, [scene]);
  useEffect(() => {
    let lastSignal = 0;
    const typing = (event: Event) => {
      const target = event.target as HTMLElement;
      const field = target?.closest?.(
        'input:not([type="file"]),textarea,[contenteditable="true"],[role="group"][tabindex]',
      );
      const globalPractice =
        event instanceof KeyboardEvent &&
        target === document.body &&
        ["feeding", "practice", "digestion"].includes(currentScene.current);
      if (!field && !globalPractice) return;
      if (
        event instanceof KeyboardEvent &&
        (event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          ["Shift", "Control", "Alt", "Meta", "Tab", "Escape"].includes(
            event.key,
          ))
      )
        return;
      if (Date.now() - lastSignal < 400) return;
      lastSignal = Date.now();
      // A new task lets the field consume input before any synchronous store render.
      // A newer completion/support event keeps its original presentation priority.
      const before = companionInteractions.getSnapshot();
      setTimeout(() => {
        if (companionInteractions.getSnapshot() === before)
          companionSignal({ type: "typing" });
      }, 0);
    };
    window.addEventListener("keydown", typing, true);
    window.addEventListener("input", typing, true);
    const timer = window.setInterval(() => companionInteractions.tick(), 1000);
    return () => {
      clearInterval(timer);
      window.removeEventListener("keydown", typing, true);
      window.removeEventListener("input", typing, true);
    };
  }, []);
}
