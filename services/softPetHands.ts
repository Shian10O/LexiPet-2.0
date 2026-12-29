/** Lab only: one small, stable hand shape; gestures rotate/shift it inside the body. */
export type HandContour = readonly number[];
const rest = [
  29, 101, 37, 102, 49, 106, 49, 110, 49, 113, 45, 114, 39, 117, 33, 117, 29,
  117,
] as const;
export const handContours = { rest };
export function contourPath(p: HandContour) {
  const f = p.map((n) => Number(n.toFixed(2)));
  return `M${f.slice(0, 2).join(" ")} C${f.slice(2, 8).join(" ")} Q${f.slice(8, 12).join(" ")} C${f.slice(12, 18).join(" ")}`;
}
const ease = (n: number) => {
  const t = Math.max(0, Math.min(1, n));
  return t * t * (3 - 2 * t);
};
function envelope(t: number, end = 3.4) {
  return ease(t / 0.75) * (1 - ease((t - (end - 0.7)) / 0.7));
}
type Pose = readonly [number, number, number]; // angle, inward movement, lift
const still: Pose = [0, 0, 0],
  lift: Pose = [-40, 0, -5],
  cheek: Pose = [-58, 3, -2],
  cup: Pose = [18, 2, 1],
  reach: Pose = [-16, 0, -2];
function contour(pose: Pose, strength: number, wobble: number, turn: number) {
  const angle = ((pose[0] * strength + wobble) * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return rest.map((n, i) => {
    const x = rest[i - (i % 2)] - 29,
      y = rest[i - (i % 2) + 1] - 109;
    return i % 2
      ? 109 + x * s + y * c + pose[2] * strength
      : 29 +
          (x * c - y * s) * Math.cos(turn * Math.PI * strength) +
          pose[1] * strength -
          5 * turn * strength;
  });
}
export function handFrame(
  gesture: string,
  face: string,
  seconds: number,
  reduced = false,
) {
  let left: Pose = still,
    right: Pose = still,
    strength = envelope(seconds);
  let leftTurn = 0,
    rightTurn = 0;
  if (gesture === "offer") rightTurn = 1;
  const aliases: Record<string, string> = {
    "care-anticipate": "offer",
    "care-bite": "hug",
    "care-vacuum": "hug",
    "care-fed": "hand-cheer",
    "care-relief": "release",
    "care-belly": "hug",
    "pat-high": "pat",
    "pat-low": "pat",
    fed: "hug",
    feeding: "hug",
    digesting: "hug",
    relief: "release",
    celebrate: "hand-cheer",
    stretch: "idle-stretch",
  };
  gesture = aliases[gesture] || gesture;
  switch (gesture) {
    case "hand-head":
    case "idle-head":
      left = [-32, 1, -7];
      right = cup;
      break;
    case "hand-cheek":
    case "idle-groom":
    case "peek":
      left = cheek;
      right = cheek;
      break;
    case "hand-cheer":
    case "release":
    case "idle-stretch":
      left = lift;
      right = lift;
      break;
    case "offer":
    case "welcome":
      right = [0, 0, -2];
      rightTurn = 1;
      break;
    case "idle-listen":
      right = lift;
      break;
    case "hug":
    case "sort":
      left = cup;
      right = cup;
      break;
    case "fold":
      left = still;
      right = still;
      leftTurn = 1;
      rightTurn = 1;
      break;
    case "balance":
      left = cup;
      right = still;
      rightTurn = 1;
      break;
    case "tug":
    case "boop":
      right = [0, 0, -2];
      rightTurn = 1;
      break;
    case "brush":
      right = cheek;
      break;
    case "pat":
      if (face === "surprised") {
        left = cheek;
        right = lift;
      } else if (face === "enjoying") {
        left = cheek;
        right = cheek;
      } else {
        left = cup;
        right = lift;
      }
      strength = envelope(seconds, 2.4);
      break;
  }
  if (reduced) strength = gesture === "quiet" || gesture === "rest" ? 0 : 0.8;
  const movement = reduced ? 0 : Math.sin(seconds * 4) * 1.3 * strength;
  return {
    left: contour(left, strength, left === still ? 0 : movement, leftTurn),
    right: contour(right, strength, right === still ? 0 : -movement, rightTurn),
  };
}
