import type { FacialKind } from "./softPetFace";
export const idleLifeConfig = Object.freeze({
  firstMs: 4200,
  slotMs: 8200,
  actionMs: 3400,
});
const moments = [
  {
    gesture: "idle-look",
    face: "curious",
    label: "Following a small reflection",
  },
  { gesture: "idle-groom", face: "enjoying", label: "A tiny cheek rub" },
  { gesture: "idle-stretch", face: "satisfied", label: "Stretch, and settle" },
  { gesture: "idle-sway", face: "calm", label: "Finding a comfortable spot" },
  {
    gesture: "idle-listen",
    face: "curious",
    label: "Something caught its attention",
  },
] as const;
export interface IdleMoment {
  key: string;
  gesture: string;
  face: FacialKind;
  label: string;
}
/** Presentation only: no facts, rewards, or a queue. Gaps are intentionally quiet. */
export function idleMoment(
  idleMs: number,
  rotation: number,
): IdleMoment | undefined {
  const age = idleMs - idleLifeConfig.firstMs;
  if (age < 0) return;
  const slot = Math.floor(age / idleLifeConfig.slotMs);
  if (age % idleLifeConfig.slotMs >= idleLifeConfig.actionMs) return;
  const choice = (slot + rotation) % moments.length;
  return { ...moments[choice], key: rotation + ":" + slot };
}
