import { useEffect } from "react";
import type {
  CapturedWord,
  ReviewEvent,
  PetStats,
  Passage,
  LearningEvent,
} from "../types";
import type { PetEngineState } from "./petStateEngine";
import { petLifeEvidence } from "./petLifeEvidence";
export function usePetLifeEvidence(
  words: CapturedWord[],
  reviews: ReviewEvent[],
  stats: PetStats,
  passages: Passage[],
  state: PetEngineState,
  events: LearningEvent[],
) {
  useEffect(() => {
    petLifeEvidence.observe({
      reviews,
      stats,
      passages,
      health: state.digestionHealth || 0,
      inactivityDays: state.inactivityDays,
      now: Date.now(),
      digestionCompletedAt: events
        .filter(
          (e) =>
            e.type === "PRACTICE_COMPLETED" &&
            e.metadata?.source === "digestion",
        )
        .reduce((at, e) => Math.max(at, e.timestamp), 0),
    });
  }, [
    events,
    words,
    reviews,
    stats,
    passages,
    state.digestionHealth,
    state.inactivityDays,
  ]);
}
