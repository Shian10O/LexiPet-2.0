import { CapturedWord, ErrorRecord } from "../types";

export interface MorphologyDrill {
  root: string;
  meaning: string;
  sourceUrl: string;
  words: Array<{ word: string; definition: string }>;
  letters: string[];
}

// Source-backed spelling families: selecting one is letter training, not a
// claim that the user's original error word has this etymology.
const families = [
  [
    "-graph",
    "Writing or recording",
    "-graph",
    [
      ["autograph", "A person's signature"],
      ["photograph", "A recorded image"],
      ["seismograph", "An instrument recording earthquakes"],
    ],
  ],
  [
    "sub-",
    "Under or below",
    "sub-",
    [
      ["submarine", "A vessel operating underwater"],
      ["subsoil", "Soil beneath the surface"],
      ["subway", "An underground passage or railway"],
    ],
  ],
  [
    "ject",
    "Throw; a Latin-derived stem",
    "eject",
    [
      ["eject", "Throw or force out"],
      ["inject", "Introduce into something"],
      ["reject", "Refuse to accept"],
    ],
  ],
  [
    "-like",
    "Resembling something",
    "-like",
    [
      ["childlike", "Resembling a child"],
      ["lifelike", "Resembling real life"],
      ["dreamlike", "Resembling a dream"],
    ],
  ],
  [
    "mis-",
    "Wrongly or incorrectly",
    "mis-",
    [
      ["misread", "Read incorrectly"],
      ["misjudge", "Judge incorrectly"],
      ["misunderstand", "Understand incorrectly"],
    ],
  ],
  [
    "anti-",
    "Against or opposing",
    "anti-",
    [
      ["antiwar", "Opposing war"],
      ["antivirus", "Protecting against viruses"],
      ["antisocial", "Opposed to social interaction or norms"],
    ],
  ],
  [
    "over-",
    "Too much; beyond",
    "over-",
    [
      ["overwork", "Work too much"],
      ["overcook", "Cook too much"],
      ["overestimate", "Estimate too highly"],
    ],
  ],
  [
    "-ward",
    "In a direction",
    "-ward",
    [
      ["homeward", "Toward home"],
      ["outward", "Toward the outside"],
      ["upward", "Toward a higher place"],
    ],
  ],
  [
    "-ize",
    "Make or become",
    "-ize",
    [
      ["modernize", "Make modern"],
      ["legalize", "Make legal"],
      ["standardize", "Make conform to a standard"],
    ],
  ],
  [
    "-ly",
    "In the manner of",
    "-ly",
    [
      ["quietly", "In a quiet manner"],
      ["slowly", "At a slow pace"],
      ["clearly", "In a clear manner"],
    ],
  ],
  [
    "-ful",
    "Having the stated quality",
    "-ful",
    [
      ["hopeful", "Having hope"],
      ["helpful", "Giving help"],
      ["careful", "Taking care"],
    ],
  ],
  [
    "equi-",
    "Equal or equally",
    "equi-",
    [
      ["equidistant", "At equal distances"],
      ["equilateral", "Having equal sides"],
      ["equiprobable", "Having equal probabilities"],
    ],
  ],
  [
    "ex-",
    "Former",
    "ex-",
    [
      ["ex-president", "A former president"],
      ["ex-partner", "A former partner"],
      ["ex-colleague", "A former colleague"],
    ],
  ],
] as const;

export function letterErrorCounts(errors: ErrorRecord[]) {
  const counts: Record<string, number> = {};
  const add = (letter: string) => {
    if (/^[a-z]$/i.test(letter)) {
      const key = letter.toUpperCase();
      counts[key] = (counts[key] || 0) + 1;
    }
  };
  for (const error of errors) {
    if (/^[a-z]$/i.test(error.targetChar)) add(error.targetChar);
    // Old recall records may contain whole answers instead of targetChar.
    else if (
      error.mode === "cloze" &&
      /^[a-z-]+$/i.test(error.targetWord) &&
      /^[a-z-]*$/i.test(error.userTyped) &&
      error.targetWord.toLowerCase() !== error.userTyped.toLowerCase()
    ) {
      for (let position = 0; position < error.targetWord.length; position++)
        if (
          error.targetWord[position]?.toLowerCase() !==
          error.userTyped[position]?.toLowerCase()
        )
          add(error.targetWord[position]);
    }
  }
  return counts;
}

export function morphologyDrills(
  errors: ErrorRecord[],
  captured: CapturedWord[] = [],
): MorphologyDrill[] {
  const counts = letterErrorCounts(errors);
  const hot = Object.keys(counts);
  if (!hot.length) return [];
  const candidates: MorphologyDrill[] = [];
  // Reuse explicit formations the user has already collected, without tying
  // the choice to the location or category of the original typo.
  for (const word of captured) {
    const source = word.analysis.sources?.find((source) =>
      /wiktionary/i.test(source.name),
    );
    if (!source) continue;
    const forms = [
      ...word.analysis.morphology.matchAll(
        /(?:^|[\s+(])(-[a-z]{2,}|[a-z]{2,}-)(?=$|[\s+).,;])/gi,
      ),
    ].map((match) => match[1].toLowerCase());
    for (const root of forms) {
      const letters = root.replace(/-/g, "");
      if (
        !(root.startsWith("-")
          ? word.word.toLowerCase().endsWith(letters)
          : word.word.toLowerCase().startsWith(letters))
      )
        continue;
      const existing = candidates.find((candidate) => candidate.root === root);
      if (existing) {
        if (!existing.words.some(item => item.word.toLowerCase() === word.word.toLowerCase())) existing.words.push({ word: word.word, definition: word.definition });
      }
      else
        candidates.push({
          root,
          meaning: "Formation recorded; a reliable root meaning is not available.",
          sourceUrl: source.url,
          words: [{ word: word.word, definition: word.definition }],
          letters: hot.filter((letter) =>
            letters.includes(letter.toLowerCase()),
          ),
        });
    }
  }
  for (const [root, meaning, page, examples] of families) {
    const letters = hot.filter((letter) => root.includes(letter.toLowerCase()));
    if (!letters.length) continue;
    const existing = candidates.find((candidate) => candidate.root === root);
    const words = examples.map(([word, definition]) => ({ word, definition }));
    if (existing) {
      existing.meaning=meaning;
      existing.words = [
        ...new Map(
          [...existing.words, ...words].map((word) => [
            word.word.toLowerCase(),
            word,
          ]),
        ).values(),
      ];
    } else
      candidates.push({
        root,
        meaning,
        sourceUrl: `https://en.wiktionary.org/wiki/${page}`,
        words,
        letters,
      });
  }
  const score = (drill: MorphologyDrill) =>
    drill.letters.reduce((sum, letter) => sum + counts[letter], 0);
  const sorted = candidates
    .filter((drill) => drill.letters.length)
    .sort((a, b) => score(b) - score(a));
  const chosen: MorphologyDrill[] = [];
  const uncovered = new Set(hot);
  // The first few families cover the hottest letters; every missed letter
  // has at least one available family, including J/K/Q/X/Z.
  for (const drill of sorted)
    if (
      chosen.length < 3 ||
      drill.letters.some((letter) => uncovered.has(letter))
    ) {
      chosen.push(drill);
      drill.letters.forEach((letter) => uncovered.delete(letter));
    }
  return chosen;
}
