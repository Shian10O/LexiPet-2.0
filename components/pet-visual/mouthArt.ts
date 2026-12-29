import type { FacialKind } from "../../services/softPetFace";
import type { CareCondition } from "../../services/petPhysicalVisual";

/** Pet presentation drawings. Each expression has its own finished curve; transitions fade between drawings. */
export const mouthArt = {
  quiet: { path: "M46 30 C46 35 50 39 55 39 C60 39 64 35 64 30" },
  content: { path: "M45 29 C45 34.5 49.5 39 55 39 C60.5 39 65 34.5 65 29" },
  focus: { path: "M49 32 C53 33 57 33 61 31" },
  encouraging: { path: "M46 29 C50 30 51 39 55 39 C59 39 61 30 65 29" },
  laugh: {
    path: "M44 28 C49 30 51 31 55 31 C59 31 62 30 67 28 C66 37 62 44 55 44 C48 44 45 37 44 28Z",
    fill: "#edc1d0",
  },
  cheer: {
    path: "M42 27 C48 30 51 31 55 31 C59 31 64 30 69 27 C67 39 63 47 55 47 C47 47 43 39 42 27Z",
    fill: "#ecbed0",
  },
  enjoying: { path: "M44 29 C49 39 51 39 55 31 C59 39 61 39 67 29" },
  sleepy: { path: "M50 31 C53 33 57 34 61 30" },
  uneasy: { path: "M49 32 C53 31 58 32 63 31" },
  weakSmile: { path: "M48 30 C51 31 52 35 55 35 C58 35 60 31 63 30" },
  puzzled: { path: "M50 32 C53 29 57 29 60 31" },
  smallOpen: {
    path: "M50 29 C50 25 61 25 61 29 C61 36 50 36 50 29Z",
    fill: "#efd2de",
  },
  eating: {
    path: "M48 29 C48 24 63 24 63 29 C63 36 48 36 48 29Z",
    fill: "#e7bdc9",
  },
  surprised: {
    path: "M50 31 C50 23 61 23 61 31 C61 41 50 41 50 31Z",
    fill: "#ecc5d4",
  },
  intake: {
    path: "M55 25 C62 25 64 30 64 34 C64 41 60 43 55 43 C50 43 46 41 46 34 C46 30 48 25 55 25Z",
    fill: "#ecc5d4",
  },
  blow: {
    path: "M55 27 C60 27 62 30 62 33 C62 38 59 40 55 40 C51 40 48 38 48 33 C48 30 50 27 55 27Z",
    fill: "#ecc5d4",
  },
  shy: { path: "M50 30 C53 35 58 35 62 29" },
  proud: { path: "M46 30 C51 33 56 37 65 26" },
  mischievous: { path: "M45 29 C50 35 59 42 67 26" },
  reunion: {
    path: "M46 28 C50 31 52 32 55 32 C59 32 62 30 66 28 C65 37 61 42 55 42 C49 42 47 37 46 28Z",
    fill: "#efc6d2",
  },
} as const;
export type MouthKind = keyof typeof mouthArt;

export function chooseMouth(
  kind: FacialKind,
  condition?: CareCondition,
  social = 0,
  breath = 0,
  vacuum = false,
): MouthKind {
  if (vacuum) return "intake";
  if (breath > 0.35) return "blow";
  if (condition && condition !== "settled" && social > 0 &&
      ["happy", "excited", "reunion"].includes(kind)) return "weakSmile";
  switch (kind) {
    case "calm": case "quiet": return "quiet";
    case "satisfied": return "content";
    case "focused": return "focus";
    case "encouraging": return "encouraging";
    case "happy": return "laugh";
    case "excited": return "cheer";
    case "enjoying": return "enjoying";
    case "sleepy": return "sleepy";
    case "gentle_uneasy": return "uneasy";
    case "expectant": case "curious": return "smallOpen";
    case "puzzled": return "puzzled";
    case "surprised": return "surprised";
    case "eating": return "eating";
    case "shy": return "shy";
    case "proud": return "proud";
    case "mischievous": return "mischievous";
    case "reunion": return "reunion";
  }
}
