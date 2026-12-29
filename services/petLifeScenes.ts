import type { FacialKind } from "./softPetFace";
export const lifeScenes = [
  {
    id: "seeds",
    scene: "forage",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
        line: "Something new, very quietly.",
      },
      {
        face: "quiet",
        gesture: "sort",
        seconds: 3.2,
        line: "A little closer.",
      },
      {
        face: "satisfied",
        gesture: "proud",
        seconds: 3.2,
        line: "You can stay here.",
      },
    ],
  },
  {
    id: "scarf",
    scene: "feeding",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
        line: "There is more in here.",
      },
      {
        face: "quiet",
        gesture: "fold",
        seconds: 4,
      },
      {
        face: "mischievous",
        gesture: "boop",
        seconds: 3.2,
        line: "It has its own ideas.",
      },
    ],
  },
  {
    id: "knot",
    scene: "digestion",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
        line: "You again, little loop.",
      },
      {
        face: "focused",
        gesture: "tug",
        seconds: 3.2,
      },
      {
        face: "puzzled",
        gesture: "peek",
        seconds: 3.2,
        line: "I may have helped too much.",
      },
    ],
  },
  {
    id: "unwind",
    scene: "digestion",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
        line: "It feels different today.",
      },
      {
        face: "satisfied",
        gesture: "release",
        seconds: 4,
        line: "Haaa… that is better.",
      },
      {
        face: "enjoying",
        gesture: "hug",
        seconds: 3.2,
        line: "We can keep this bit.",
      },
    ],
  },
  {
    id: "friend",
    scene: "companion",
    beats: [
      {
        face: "reunion",
        gesture: "look",
        seconds: 3.2,
        line: "I remember this corner.",
      },
      {
        face: "shy",
        gesture: "offer",
        seconds: 3.2,
        line: "Our old sentence. Shall we look?",
      },
      {
        face: "satisfied",
        gesture: "proud",
        seconds: 3.2,
      },
    ],
  },
  {
    id: "boat",
    scene: "practice",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
        line: "Still you. New clothes.",
      },
      {
        face: "focused",
        gesture: "fold",
        seconds: 3.2,
      },
      {
        face: "proud",
        gesture: "boop",
        seconds: 3.2,
        line: "Off you go.",
      },
    ],
  },
  {
    id: "fort",
    scene: "forage",
    beats: [
      {
        face: "mischievous",
        gesture: "sort",
        seconds: 3.2,
      },
      {
        face: "focused",
        gesture: "fold",
        seconds: 3.2,
        line: "Two cards, one tiny roof.",
      },
      {
        face: "mischievous",
        gesture: "peek",
        seconds: 3.2,
        line: "No homework in here.",
      },
    ],
  },
  {
    id: "prism",
    scene: "forage",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
      },
      {
        face: "surprised",
        gesture: "boop",
        seconds: 3.2,
        line: "It moved first!",
      },
      {
        face: "calm",
        gesture: "look",
        seconds: 3.2,
        line: "Maybe it lives here too.",
      },
    ],
  },
  {
    id: "return",
    scene: "companion",
    beats: [
      {
        face: "reunion",
        gesture: "welcome",
        seconds: 3.2,
        line: "Oh. There you are.",
      },
      {
        face: "shy",
        gesture: "hug",
        seconds: 3.2,
        line: "I kept this one.",
      },
      {
        face: "enjoying",
        gesture: "welcome",
        seconds: 3.2,
        line: "We can just sit a moment.",
      },
    ],
  },
  {
    id: "pearl",
    scene: "digestion",
    beats: [
      {
        face: "satisfied",
        gesture: "release",
        seconds: 3.2,
      },
      {
        face: "surprised",
        gesture: "peek",
        seconds: 3.2,
        line: "…Oh!",
      },
      {
        face: "proud",
        gesture: "proud",
        seconds: 3.2,
        line: "A small masterpiece.",
      },
    ],
  },
  {
    id: "pinwheel",
    scene: "forage",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
      },
      {
        face: "curious",
        gesture: "blow",
        seconds: 4,
        line: "Just a little…",
      },
      {
        face: "enjoying",
        gesture: "look",
        seconds: 3.2,
        line: "It can take its time.",
      },
    ],
  },
  {
    id: "balance",
    scene: "forage",
    beats: [
      {
        face: "curious",
        gesture: "sort",
        seconds: 3.2,
      },
      {
        face: "puzzled",
        gesture: "balance",
        seconds: 4,
        line: "Steady… steady.",
      },
      {
        face: "proud",
        gesture: "hug",
        seconds: 3.2,
        line: "Two is a good number.",
      },
    ],
  },
  {
    id: "mend",
    scene: "companion",
    beats: [
      {
        face: "reunion",
        gesture: "look",
        seconds: 3.2,
        line: "This little corner again.",
      },
      {
        face: "quiet",
        gesture: "brush",
        seconds: 4,
      },
      {
        face: "shy",
        gesture: "proud",
        seconds: 3.2,
        line: "A little more loved.",
      },
    ],
  },
  {
    id: "drift",
    scene: "forage",
    beats: [
      {
        face: "curious",
        gesture: "look",
        seconds: 3.2,
      },
      {
        face: "puzzled",
        gesture: "brush",
        seconds: 3.2,
        line: "Oh. Hello.",
      },
      {
        face: "happy",
        gesture: "blow",
        seconds: 3.2,
        line: "Off you go, little thing.",
      },
    ],
  },
] as const;
export type LifeSceneId = (typeof lifeScenes)[number]["id"];
export const lifeScene = (id: LifeSceneId) =>
  lifeScenes.find((s) => s.id === id)!;
