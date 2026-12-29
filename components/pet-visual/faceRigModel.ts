import type { FacialKind } from "../../services/softPetFace";
import type { CareLook } from "../../services/petPhysicalVisual";

/** Pet presentation numeric rig: one pair of eyes and one mouth, never two overlaid faces. */
export interface FaceRig {
  eye: number;
  curve: number;
  eyeSize: number;
  cheerEye: number;
  brow: number;
  smile: number;
  open: number;
  width: number;
  roundness: number;
  laugh: number;
  w: number;
  blush: number;
  tilt: number;
  lift: number;
}
const neutral: FaceRig = {
  eye: 1,
  curve: 2,
  eyeSize: 4.1,
  cheerEye: 0,
  brow: 0,
  smile: 5,
  open: 0,
  width: 17,
  roundness: 0,
  laugh: 0,
  w: 0,
  blush: 0.4,
  tilt: 0,
  lift: 0,
};
const poses: Record<FacialKind, Partial<FaceRig>> = {
  calm: { smile: 6, blush: 0.48 },
  quiet: { smile: 5 },
  focused: { smile: 3, eye: 0.85 },
  encouraging: { eye: 0.95, curve: -3, smile: 8, blush: 0.55 },
  happy: {
    eye: 1,
    eyeSize: 4.7,
    curve: -4,
    smile: 4,
    open: 9,
    width: 24,
    laugh: 1,
    blush: 0.74,
    lift: -0.6,
  },
  enjoying: {
    eye: 0,
    curve: 4,
    smile: 6,
    w: 4,
    width: 23,
    blush: 0.84,
    tilt: 1.5,
  },
  satisfied: { eye: 0.95, curve: 3.5, smile: 7, width: 20, blush: 0.66 },
  sleepy: { eye: 0.03, curve: 1, smile: 2, width: 13, blush: 0.28, lift: 1 },
  gentle_uneasy: { eye: 0.72, smile: 0, width: 16, blush: 0.22, lift: 1 },
  expectant: { eyeSize: 4.5, smile: 4, open: 1, blush: 0.45 },
  curious: { eyeSize: 4.5, smile: 3, open: 1, brow: 0.6, blush: 0.45 },
  puzzled: { eyeSize: 4.4, smile: -1, brow: 0.85, width: 13, blush: 0.28 },
  surprised: {
    eyeSize: 5.2,
    smile: 0,
    open: 10,
    width: 12,
    brow: 0.2,
    blush: 0.8,
    lift: -1,
  },
  eating: { smile: 1, open: 6, width: 15, blush: 0.68 },
  excited: {
    eye: 0,
    cheerEye: 1,
    curve: -5,
    smile: 4,
    open: 12,
    width: 27,
    laugh: 1,
    blush: 0.9,
    lift: -0.7,
  },
  shy: { eye: 0.05, curve: 3, smile: 6, width: 15, blush: 0.92, tilt: 1.3 },
  proud: { eye: 0.9, curve: -3, smile: 7, width: 21, blush: 0.65, tilt: -1 },
  mischievous: {
    eye: 0.85,
    curve: -4,
    smile: 8,
    open: 2,
    width: 22,
    blush: 0.58,
  },
  reunion: { eye: 1, eyeSize: 4.6, curve: -4, smile: 5, open: 9, width: 22, blush: 0.85 },
};
export function faceRig(
  kind: FacialKind,
  openEyes = false,
  breath = 0,
  condition?: CareLook["condition"],
  social = 0,
  vacuum = false,
): FaceRig {
  const rig = { ...neutral, ...poses[kind] };
  // Attention opens the existing expression; it does not replace its emotional tone.
  if (openEyes) {
    rig.eye = condition && condition !== "settled" ? 0.72 : 1;
    if (kind !== "excited") rig.cheerEye = 0;
    rig.curve = 2;
    rig.brow = 0;
  }
  // A social invitation can be welcome even when the body is tired or hungry.
  // It changes the face briefly; it never changes physical facts or movement capacity.
  if (condition && condition !== "settled" && social > 0) {
    rig.smile = Math.max(rig.smile, 1 + 3 * social);
    rig.blush = Math.max(rig.blush, 0.32 + 0.25 * social);
    rig.eye = Math.min(rig.eye, condition === "famished" || condition === "drowsy" ? 0.56 : 0.72);
    rig.open = Math.min(rig.open, 2.5 * social);
  }
  const air = Math.max(0, Math.min(1, breath));
  rig.width += (10 - rig.width) * air;
  rig.smile *= 1 - air;
  rig.w *= 1 - air;
  rig.open += (8 - rig.open) * air;
  if (vacuum) {
    // The last mouthful uses the same interpolating face rig, so its round O
    // settles into the later happy face without switching SVG layers.
    rig.roundness = 1;
    rig.open = 18;
    rig.width = 18;
  }
  return rig;
}
export function blendRig(from: FaceRig, to: FaceRig, amount: number): FaceRig {
  return Object.fromEntries(
    Object.keys(from).map((key) => {
      const k = key as keyof FaceRig;
      return [k, from[k] + (to[k] - from[k]) * amount];
    }),
  ) as unknown as FaceRig;
}
/** Delta time rather than render count; interruption continues from the currently visible pose. */
export function settleRig(from: FaceRig, to: FaceRig, elapsed: number) {
  return blendRig(from, to, 1 - Math.exp(-Math.max(0, elapsed) / 145));
}
export function rigDistance(a: FaceRig, b: FaceRig) {
  return Math.max(
    ...Object.keys(a).map((key) =>
      Math.abs(a[key as keyof FaceRig] - b[key as keyof FaceRig]),
    ),
  );
}
export function restingFace(look: CareLook, gesture?: string): FacialKind {
  if (!["settled", "peckish"].includes(look.condition)) return look.face;
  return gesture && /groom|head|stretch|belly/.test(gesture)
    ? "enjoying"
    : look.face;
}
