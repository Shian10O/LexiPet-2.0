import type {
  CompanionCue,
  CompanionPresentation,
} from "./companionInteraction";

export type SoftPetPose =
  | "idle"
  | "watching"
  | "hover"
  | "pat-low"
  | "pat-high"
  | "save"
  | "feeding"
  | "fed"
  | "digesting"
  | "relief"
  | "offer"
  | "celebrate"
  | "happy"
  | "stretch"
  | "sleepy";
// Pure presentation mapping. No learning fields, persistent state, rewards or AI.
export function poseForCue(
  view: CompanionPresentation,
  bond: number,
): SoftPetPose {
  switch (view.cue?.event) {
    case "learning_set_completed":
      return view.cue?.completedKind==="digestion"?"relief":view.cue?.completedKind==="companion"?"celebrate":"fed";
    case "pat":
      return bond >= 65 ? "pat-high" : "pat-low";
    case "capture":
      return "save";
    case "feeding_completed":
      return "fed";
    case "digestion_completed":
      return "relief";
    case "review_session_completed":
      return "celebrate";
    case "review_started":
      return "offer";
    case "hover":
      return "hover";
    case "scene":
      return view.scene === "digestion" ? "digesting" : "hover";
    case "ambient":
      return view.scene === "digestion"
        ? "digesting"
        : view.scene === "companion"
          ? "hover"
          : view.reaction === "sleepy"
            ? "sleepy"
            : "stretch";
    default:
      return "happy";
  }
}
export const poseDuration: Record<SoftPetPose, number> = {
  idle: 0,
  watching: 0,
  hover: 1800,
  "pat-low": 2300,
  "pat-high": 2800,
  save: 2500,
  feeding: 3700,
  fed: 2900,
  digesting: 3400,
  relief: 3100,
  offer: 3200,
  celebrate: 3400,
  happy: 2300,
  stretch: 2700,
  sleepy: 3300,
};
export function restingExpression(view: CompanionPresentation): SoftPetPose {
  if (view.typing) return "watching";
  if (view.reaction === "sleepy") return "sleepy";
  if (view.reaction === "relieved") return "relief";
  if (
    ["small_success", "delighted", "excited", "patted", "playful"].includes(
      view.reaction,
    )
  )
    return "happy";
  return "idle";
}
export const sceneTint: Record<CompanionPresentation["scene"], string> = {
  forage: "#f5cde4",
  feeding: "#ffdeaa",
  digestion: "#b4eddb",
  companion: "#cbcff7",
  practice: "#d2e7fb",
  clinic: "#d2e7fb",
  archive: "#f5cde4",
  settings: "#d2e7fb",
};
export function faceFor(expression: SoftPetPose, cue?: CompanionCue) {
  const mouths: Partial<Record<SoftPetPose, string>> = {
    feeding: "M50 29 C50 25 61 25 61 30 C61 35 50 35 50 29 Z",
    save: "M51 29 C51 24 60 24 60 29 C60 34 51 34 51 29 Z",
    "pat-low": "M46 29 Q55 42 65 28",
    "pat-high": "M44 28 Q55 46 67 27",
    fed: "M45 29 Q55 42 65 28",
    relief: "M46 30 Q55 39 65 29",
    celebrate: "M43 27 Q55 49 68 26",
    happy: "M46 29 Q55 42 65 28",
    offer: "M45 28 Q55 43 66 27",
    sleepy: "M49 31 Q55 34 61 30",
  };
  const soft = ["sleepy", "relief", "stretch"].includes(expression);
  return {
    mouth: mouths[expression] || "M46 29 Q54 41 64 28",
    leftEye:
      expression === "celebrate"
        ? "M-6 -3 L1 1 L-6 5"
        : soft
          ? "M-6 0 Q0 5 6 0"
          : "M-6 1 Q0 -7 6 1",
    rightEye:
      expression === "celebrate"
        ? "M6 -3 L-1 1 L6 5"
        : soft
          ? "M-6 0 Q0 5 6 0"
          : "M-6 1 Q0 -7 6 1",
    label:
      cue?.event === "pat"
        ? "Happy to see you"
        : expression === "relief"
          ? "Feeling lighter"
          : expression === "offer"
            ? "Ready to spend time together"
            : expression === "fed"
              ? "Enjoying a sentence together"
              : expression === "celebrate"
                ? "Lovely company"
                : "Here with you",
  };
}
