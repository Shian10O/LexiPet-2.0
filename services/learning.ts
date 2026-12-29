import { CapturedContext, CapturedWord, ReviewEvent } from "../types";

export const normalizeText = (text: string) =>
  text
    .normalize("NFKC")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/\s+/g, " ")
    .trim();
export const normalizeWord = (text: string) =>
  normalizeText(text)
    .replace(/^[^\p{L}]+|[^\p{L}]+$/gu, "")
    .toLowerCase();
export const escapeRegex = (text: string) =>
  text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const baseForms = (value: string) => {
  const word = normalizeWord(value);
  const forms = [word];
  if (word.endsWith("ies")) forms.push(word.slice(0, -3) + "y");
  if (word.endsWith("es")) forms.push(word.slice(0, -2));
  if (word.endsWith("s")) forms.push(word.slice(0, -1));
  for (const suffix of ["ing", "ed"]) {
    if (!word.endsWith(suffix)) continue;
    const base = word.slice(0, -suffix.length);
    forms.push(base, base + "e");
    if (base.length > 1 && base.at(-1) === base.at(-2))
      forms.push(base.slice(0, -1));
    if (suffix === "ed" && base.endsWith("i"))
      forms.push(base.slice(0, -1) + "y");
  }
  const irregular: Record<string, string> = {
    went: "go",
    gone: "go",
    was: "be",
    were: "be",
    been: "be",
    had: "have",
    did: "do",
    done: "do",
    saw: "see",
    seen: "see",
    took: "take",
    taken: "take",
    wrote: "write",
    written: "write",
    children: "child",
    men: "man",
    women: "woman",
  };
  if (irregular[word]) forms.push(irregular[word]);
  return [...new Set(forms)];
};

export function contextFormFor(word: CapturedWord): string | undefined {
  const literal = word.originalForm || word.word;
  const exact = word.contextSentence.match(
    new RegExp(`(?<![\\p{L}])${escapeRegex(literal)}(?![\\p{L}])`, "iu"),
  );
  if (exact) return exact[0];
  const preferred = normalizeWord(word.originalForm || "");
  const lemma = normalizeWord(word.word);
  if (!/^\p{L}+$/u.test(lemma)) return undefined;
  const tokens =
    word.contextSentence.match(/[\p{L}]+(?:['’-][\p{L}]+)*/gu) || [];
  return tokens.find((token) => {
    const normalized = normalizeWord(token);
    return (
      normalized === preferred ||
      normalized === lemma ||
      baseForms(token).includes(lemma)
    );
  });
}

export function keywordsFor(word: CapturedWord): string[] {
  const target = word.originalForm || word.word;
  const stop = new Set(
    "a an the this that these those i you he she it we they my your his her its our their is am are was were be been being have has had do does did will would can could should may might must to of in on at for from with by and or but as if than then not very also".split(
      " ",
    ),
  );
  const tokens =
    word.contextSentence.match(/[\p{L}]+(?:['’-][\p{L}]+)*/gu) || [];
  return [
    ...new Set([
      target,
      ...tokens
        .map((t) => t.toLowerCase())
        .filter(
          (t) =>
            t.length > 3 &&
            !stop.has(t) &&
            normalizeWord(t) !== normalizeWord(target),
        ),
    ]),
  ].slice(0, 4);
}

export function clozeFor(word: CapturedWord): {
  text: string;
  answer: string;
  available: boolean;
} {
  const answer = contextFormFor(word) || word.originalForm || word.word;
  const regex = new RegExp(
    `(?<![\\p{L}])${escapeRegex(answer)}(?![\\p{L}])`,
    "giu",
  );
  const available = !!word.contextSentence && regex.test(word.contextSentence);
  regex.lastIndex = 0;
  return {
    text: available ? word.contextSentence.replace(regex, "____") : "",
    answer,
    available,
  };
}

// A transparent first-stage schedule. Copying/rewriting is practice, not evidence of recall.
// This small scheduler can later be replaced by FSRS without changing review event history.
export function scheduleReview(
  word: CapturedWord,
  event: ReviewEvent,
): CapturedWord {
  if (event.outcome === "practice") return word;
  const prior = word.review || {
    dueAt: 0,
    intervalDays: 0,
    repetitions: 0,
    lapses: 0,
  };
  const intervalDays =
    event.outcome === "forgotten"
      ? 0
      : event.outcome === "hinted"
        ? 1
        : Math.min(90, prior.intervalDays ? prior.intervalDays * 2 : 1);
  return {
    ...word,
    review: {
      dueAt:
        event.timestamp + (intervalDays ? intervalDays * 86400000 : 600000),
      intervalDays,
      repetitions: prior.repetitions + 1,
      lapses: prior.lapses + Number(event.outcome === "forgotten"),
    },
  };
}

export const captureKey = (word: CapturedWord) =>
  `${normalizeWord(word.word)}\u0000${normalizeText(word.contextSentence)}`;

const learningRank = (word: CapturedWord) => {
  const state = word.learningState || (word.isReviewed ? "fed" : "foraged");
  return { foraged: 0, fed: 1, reviewing: 2, archived: 3 }[state];
};

export const contextsOf = (word: CapturedWord): CapturedContext[] =>
  word.contexts?.length
    ? word.contexts
    : word.contextSentence
      ? [
          {
            id: word.externalId || word.id,
            sentence: word.contextSentence,
            sourceTitle: word.sourceTitle,
            sourceUrl: word.sourceUrl,
            collectedAt: word.capturedAt,
            externalId: word.externalId,
          },
        ]
      : [];

export function practiceWord(
  word: CapturedWord,
  contextId?: string,
): CapturedWord {
  const contexts = contextsOf(word).filter((context) =>
    context.sentence.trim(),
  );
  const context =
    contexts.find((context) => context.id === contextId) ||
    [...contexts].sort(
      (a, b) =>
        (a.practiceCount || 0) - (b.practiceCount || 0) ||
        (a.lastPracticedAt || 0) - (b.lastPracticedAt || 0) ||
        a.collectedAt - b.collectedAt,
    )[0];
  if (!context) return word;
  const selected = {
    ...word,
    contextSentence: context.sentence,
    sourceTitle: context.sourceTitle,
    sourceUrl: context.sourceUrl,
    capturedAt: context.collectedAt,
    originalForm: undefined,
    analysis:
      context.analysis ||
      (word.analysis.exampleSentence === context.sentence
        ? word.analysis
        : {
            ...word.analysis,
            usageNuance: "",
            aiExplained: false,
            generatedAt: undefined,
          }),
  };
  return { ...selected, originalForm: contextFormFor(selected) || word.word };
}

export function recordContextPractice(
  word: CapturedWord,
  contextId: string | undefined,
  timestamp: number,
): CapturedWord {
  if (!contextId) return word;
  return {
    ...word,
    contexts: contextsOf(word).map((context) =>
      context.id === contextId
        ? {
            ...context,
            practiceCount: (context.practiceCount || 0) + 1,
            lastPracticedAt: timestamp,
          }
        : context,
    ),
  };
}

export function companionBatch(
  words: CapturedWord[],
  minutes: number,
  now: number,
): CapturedWord[] {
  return words
    .filter(
      (word) =>
        (word.learningState === "fed" ||
          word.learningState === "reviewing" ||
          (!word.learningState && word.isReviewed)) &&
        (!word.review || word.review.dueAt <= now) &&
        contextsOf(word).some((context) => context.sentence.trim()),
    )
    .sort((a, b) => (a.review?.dueAt || 0) - (b.review?.dueAt || 0))
    .slice(0, Math.max(1, Math.floor(minutes)));
}

export function collapseDuplicateCaptures(words: CapturedWord[]) {
  const groups = new Map<string, CapturedWord>();
  for (const word of words) {
    const key = normalizeWord(word.word);
    const existing = groups.get(key);
    if (!existing) {
      const contexts = contextsOf(word);
      groups.set(key, {
        ...word,
        contexts,
        firstCollectedAt: word.firstCollectedAt || word.capturedAt,
        lastEncounteredAt: word.lastEncounteredAt || word.capturedAt,
        encounterCount: word.encounterCount || Math.max(1, contexts.length),
      });
      continue;
    }
    const preferred =
      learningRank(word) > learningRank(existing) ? word : existing;
    const other = preferred === word ? existing : word;
    const existingContextKeys = new Set(
      contextsOf(existing).map((context) =>
        normalizeText(context.sentence).toLowerCase(),
      ),
    );
    const incomingContextKeys = contextsOf(word).map((context) =>
      normalizeText(context.sentence).toLowerCase(),
    );
    const overlaps = incomingContextKeys.some((key) =>
      existingContextKeys.has(key),
    );
    const contexts = new Map<string, CapturedContext>();
    for (const context of [...contextsOf(existing), ...contextsOf(word)]) {
      const contextKey = normalizeText(context.sentence).toLowerCase();
      const prior = contexts.get(contextKey);
      contexts.set(
        contextKey,
        prior
          ? {
              ...prior,
              ...context,
              id: prior.id,
              notes: (context.updatedAt || 0) > (prior.updatedAt || 0) ? context.notes : prior.notes ?? context.notes,
              sourceKind: (context.updatedAt || 0) > (prior.updatedAt || 0) ? context.sourceKind : prior.sourceKind ?? context.sourceKind,
              updatedAt: Math.max(context.updatedAt || 0,prior.updatedAt || 0),
              analysis:
                (context.analysis?.generatedAt || 0) >=
                (prior.analysis?.generatedAt || 0)
                  ? context.analysis || prior.analysis
                  : prior.analysis,
              externalId: context.externalId || prior.externalId,
              collectedAt: Math.min(prior.collectedAt, context.collectedAt),
              practiceCount: Math.max(
                prior.practiceCount || 0,
                context.practiceCount || 0,
              ),
              lastPracticedAt:
                Math.max(
                  prior.lastPracticedAt || 0,
                  context.lastPracticedAt || 0,
                ) || undefined,
            }
          : context,
      );
    }
    const contextList = [...contexts.values()].sort(
      (a, b) => b.collectedAt - a.collectedAt,
    );
    const newest = contextList[0];
    groups.set(key, {
      ...other,
      ...preferred,
      capturedAt: Math.min(existing.capturedAt, word.capturedAt),
      firstCollectedAt: Math.min(
        existing.firstCollectedAt || existing.capturedAt,
        word.firstCollectedAt || word.capturedAt,
      ),
      lastEncounteredAt: Math.max(
        existing.lastEncounteredAt || existing.capturedAt,
        word.lastEncounteredAt || word.capturedAt,
      ),
      encounterCount: overlaps
        ? Math.max(
            existing.encounterCount || 1,
            word.encounterCount || 1,
            contextList.length,
          )
        : (existing.encounterCount || 1) + (word.encounterCount || 1),
      contexts: contextList,
      notes: (word.notesUpdatedAt || existing.notesUpdatedAt) ? ((word.notesUpdatedAt||0) > (existing.notesUpdatedAt||0) ? word.notes : existing.notes) : contextList.some(c=>c.notes!==undefined) ? [...new Set(contextList.map(c=>c.notes).filter(Boolean))].join("\n") : preferred.notes,
      notesUpdatedAt: Math.max(word.notesUpdatedAt||0,existing.notesUpdatedAt||0)||undefined,
      contextSentence: newest?.sentence || preferred.contextSentence,
      sourceUrl: newest?.sourceUrl || preferred.sourceUrl || other.sourceUrl,
      sourceTitle:
        newest?.sourceTitle || preferred.sourceTitle || other.sourceTitle,
      review:
        (word.review?.repetitions || 0) > (existing.review?.repetitions || 0)
          ? word.review
          : existing.review,
    });
  }
  return [...groups.values()];
}
export function mergeCaptures(
  existing: CapturedWord[],
  incoming: CapturedWord[],
) {
  const seen = new Set(
    existing.flatMap((word) =>
      contextsOf(word).map(
        (context) =>
          `${normalizeWord(word.word)}\u0000${normalizeText(context.sentence)}`,
      ),
    ),
  );
  let addedContexts = 0;
  const added = incoming.map((word) => {
    const key = captureKey(word);
    if (!seen.has(key)) addedContexts++;
    seen.add(key);
    return word;
  });
  return {
    words: collapseDuplicateCaptures([...added, ...existing]),
    added: addedContexts,
    duplicates: incoming.length - addedContexts,
  };
}

export function readSaved<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    // Preserve unreadable legacy data for recovery before the app starts saving again.
    try {
      const raw = localStorage.getItem(key);
      if (raw) localStorage.setItem(`${key}_unreadable`, raw);
    } catch {}
    return fallback;
  }
}

export function splitSentences(text: string): string[] {
  if (typeof Intl.Segmenter === "function")
    return Array.from(
      new Intl.Segmenter("en", { granularity: "sentence" }).segment(text),
      (item) => item.segment.trim(),
    ).filter(Boolean);
  return (
    text
      .match(/[^.!?]+(?:[.!?]+|$)/g)
      ?.map((s) => s.trim())
      .filter(Boolean) || []
  );
}
