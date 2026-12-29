import type { CompanionPresentation } from "./companionInteraction";
export const facialKinds = [
  "calm",
  "curious",
  "focused",
  "encouraging",
  "happy",
  "enjoying",
  "surprised",
  "eating",
  "satisfied",
  "excited",
  "sleepy",
  "gentle_uneasy",
  "expectant",
  "shy",
  "proud",
  "puzzled",
  "mischievous",
  "reunion",
  "quiet",
] as const;
export type FacialKind = (typeof facialKinds)[number];
export const facialLabels: Record<FacialKind, string> = {
  shy: "A little bashful",
  proud: "Rather pleased",
  puzzled: "An interesting little puzzle",
  mischievous: "Just playing",
  reunion: "You are here",
  quiet: "Quietly watching",
  calm: "Quietly here",
  curious: "Looking closer",
  focused: "Watching you learn",
  encouraging: "Take your time",
  happy: "Happy to be patted",
  enjoying: "That feels lovely",
  surprised: "Oh! That tickles",
  eating: "A little bite",
  satisfied: "Feeling comfortable",
  excited: "We did it together",
  sleepy: "A soft little rest",
  gentle_uneasy: "Taking it gently",
  expectant: "Ready for your next sentence",
};
function moodFace(view: CompanionPresentation): FacialKind {
  if (view.typing) return "focused";
  if (view.mood === "sleepy" || view.mood === "low_energy") return "sleepy";
  if (view.mood === "uncomfortable") return "gentle_uneasy";
  if (
    view.mood === "hungry" ||
    (view.origin === "need" && view.reaction === "wants_company")
  )
    return "expectant";
  if (view.origin === "ambient" || view.origin === "need") {
    if (view.reaction === "idle_curious" || view.reaction === "attentive")
      return "curious";
    if (view.reaction === "sleepy") return "sleepy";
    if (view.reaction === "focused") return "focused";
    if (view.reaction === "playful") return "happy";
  }
  return view.mood === "happy" ||
    view.mood === "playful" ||
    view.mood === "excited"
    ? "satisfied"
    : "calm";
}
/** Presentation only. Original manager supplies reaction, priority, Pat burst and expiry. */
export function facialExpression(
  view: CompanionPresentation,
  active: boolean,
  settled = false,
): FacialKind {
  const event = active ? view.cue?.event : undefined;
  if (event === "pat")
    return view.reaction === "surprised"
      ? "surprised"
      : view.reaction === "playful"
        ? "enjoying"
        : "happy";
  if (
    event === "feeding_completed" ||
    (event === "learning_set_completed" &&
      (view.cue?.completedKind === "feeding" ||
        view.cue?.completedKind === "feast"))
  )
    return settled ? "satisfied" : "eating";
  if (
    event === "digestion_completed" ||
    (event === "learning_set_completed" &&
      view.cue?.completedKind === "digestion")
  )
    return "satisfied";
  if (
    event === "review_session_completed" ||
    (event === "learning_set_completed" &&
      view.cue?.completedKind === "companion")
  )
    return settled ? "happy" : "excited";
  if (event === "review_started") return "expectant";
  if (
    event === "capture" ||
    event === "practice_completed" ||
    event === "clinic_completed"
  )
    return "happy";
  if (event === "hover") return "curious";
  if (event === "scene")
    return view.scene === "digestion"
      ? "focused"
      : view.scene === "feeding" || view.scene === "companion"
        ? "expectant"
        : "curious";
  if (view.typing) return "focused";
  if (event === "ambient")
    return view.reaction === "sleepy"
      ? "sleepy"
      : view.reaction === "idle_curious"
        ? "curious"
        : view.reaction === "playful"
          ? "happy"
          : "satisfied";
  // Existing lightweight completions use the manager's generic input_completed cue.
  if (active && view.reaction === "small_success") return "happy";
  if (active && view.reaction === "delighted") return "happy";
  if (active && view.reaction === "relieved") return "satisfied";
  return moodFace(view);
}
