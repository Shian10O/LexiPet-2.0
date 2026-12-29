import type { CompanionPresentation } from "./companionInteraction";

/** Static tiny phrases only; never inspect answers, drafts or typing targets. */
export function keyboardCompanionLine(
  view: Pick<CompanionPresentation, "typing" | "bubble" | "mood" | "origin">,
  elapsedMs: number,
): string | undefined {
  if (view.typing) return;
  if (view.bubble) return view.bubble.text;
  // Reuse the manager tick, with a five-second window every 45 seconds.
  if (elapsedMs % 45000 < 28000 || elapsedMs % 45000 >= 33000) return;
  const pool =
    view.mood === "sleepy"
      ? ["A soft little pause.", "Resting here."]
      : [
          "Right here.",
          "Easy does it.",
          "A little company.",
          "Take your time.",
        ];
  return pool[Math.floor(elapsedMs / 45000) % pool.length];
}
