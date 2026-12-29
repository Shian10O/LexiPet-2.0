import type { CapturedWord, WordAnalysis } from "../types";
import { contextsOf, normalizeText, normalizeWord } from "./learning";
import { learningStateOf } from "./domain";
export interface CaptureSnapshot {
  id: string;
  word: string;
  originalForm?: string;
  definition: string;
  phonetic: string;
  contextSentence: string;
  notes?: string;
  sourceKind?: CapturedWord["sourceKind"];
  sourceTitle: string;
  sourceUrl: string;
  capturedAt: number;
  updatedAt?: number;
  firstCollectedAt?: number;
  lastEncounteredAt?: number;
  encounterCount?: number;
  active: boolean;
  analysis?: WordAnalysis;
  wordNotes?: string;
  wordNotesUpdatedAt?: number;
}
/** Identity is the saved Word ID, not a newly received capture's generated ID. */
export function reconcileCaptureSnapshot(
  previous: CapturedWord[],
  captures: CaptureSnapshot[],
  deleting = new Set<string>(),
) {
  let next = previous;
  for (const c of captures) {
    if (deleting.has(c.id)) continue;
    if (!c.active) {
      next = next.flatMap((w) => {
        const contexts = contextsOf(w).filter((x) => x.externalId !== c.id);
        if (contexts.length === contextsOf(w).length) return [w];
        if (!contexts.length)
          return learningStateOf(w) === "foraged"
            ? []
            : [
                {
                  ...w,
                  contexts: [],
                  contextSentence: "",
                  sourceTitle: undefined,
                  sourceUrl: undefined,
                },
              ];
        return [
          {
            ...w,
            contexts,
            contextSentence: contexts[0].sentence,
            sourceTitle: contexts[0].sourceTitle,
            sourceUrl: contexts[0].sourceUrl,
            encounterCount: Math.max(
              contexts.length,
              (w.encounterCount || 1) - 1,
            ),
          },
        ];
      });
      continue;
    }
    const prior = next.find(
      (w) =>
        w.externalId === c.id ||
        contextsOf(w).some((x) => x.externalId === c.id) ||
        normalizeWord(w.word) === normalizeWord(c.word),
    );
    const oldContext =
      prior &&
      (contextsOf(prior).find((x) => x.externalId === c.id) ||
        contextsOf(prior).find(
          (x) =>
            normalizeText(x.sentence).toLowerCase() ===
            normalizeText(c.contextSentence).toLowerCase(),
        ));
    const context = {
      ...oldContext,
      id: oldContext?.id || c.id,
      externalId: c.id,
      sentence: c.contextSentence,
      notes: c.notes,
      sourceKind: c.sourceKind,
      sourceTitle: c.sourceTitle,
      sourceUrl: c.sourceUrl,
      collectedAt: c.capturedAt,
      updatedAt: c.updatedAt,
      analysis:
        (c.analysis?.generatedAt || 0) >=
        (oldContext?.analysis?.generatedAt || 0)
          ? c.analysis || oldContext?.analysis
          : oldContext?.analysis,
    };
    const analysis = c.analysis ||
      prior?.analysis || {
        word: c.word,
        definition: c.definition,
        phonetic: c.phonetic,
        morphology: "",
        usageNuance: "",
        relatedWords: [],
        exampleSentence: "",
        synonyms: [],
        antonyms: [],
      };
    if (prior) {
      const contexts = contextsOf(prior).filter(
        (x) => x.externalId !== c.id && x.id !== context.id,
      );
      contexts.push(context);
      contexts.sort((a, b) => b.collectedAt - a.collectedAt);
      const primary =
        contexts.find(
          (x) =>
            x.id ===
            contextsOf(prior).find((y) => y.sentence === prior.contextSentence)
              ?.id,
        ) || contexts[0];
      const updated = {
        ...prior,
        word: c.word,
        contexts,
        analysis: prior.analysis?.aiExplained ? prior.analysis : analysis,
        contextSentence: primary?.sentence || "",
        sourceTitle: primary?.sourceTitle,
        sourceUrl: primary?.sourceUrl,
        lastEncounteredAt: Math.max(
          prior.lastEncounteredAt || prior.capturedAt,
          c.lastEncounteredAt || c.capturedAt,
        ),
        encounterCount: Math.max(
          prior.encounterCount || 1,
          c.encounterCount || 1,
          contexts.length,
        ),
        ...((c.wordNotesUpdatedAt || 0) > (prior.notesUpdatedAt || 0)
          ? { notes: c.wordNotes, notesUpdatedAt: c.wordNotesUpdatedAt }
          : {}),
      };
      next = next.map((w) => (w === prior ? updated : w));
    } else
      next = [
        {
          id: "extension-" + c.id,
          externalId: c.id,
          word: c.word,
          originalForm: c.originalForm || c.word,
          source: "extension",
          sourceKind: c.sourceKind,
          sourceTitle: c.sourceTitle,
          sourceUrl: c.sourceUrl,
          contextSentence: c.contextSentence,
          notes: c.wordNotes ?? c.notes,
          notesUpdatedAt: c.wordNotesUpdatedAt,
          definition: c.definition,
          analysis,
          capturedAt: c.capturedAt,
          firstCollectedAt: c.firstCollectedAt || c.capturedAt,
          lastEncounteredAt: c.lastEncounteredAt || c.capturedAt,
          encounterCount: c.encounterCount || 1,
          contexts: [context],
          isReviewed: false,
          learningState: "foraged",
        },
        ...next,
      ];
  }
  // Incoming contexts have already been upserted by external identity, never appended twice.
  return JSON.stringify(next) === JSON.stringify(previous) ? previous : next;
}
/** One read at a time, with one coalesced follow-up for focus/restore signals. */
export function serialCaptureSync(run: () => Promise<void>) {
  let running = false,
    again = false,
    stopped = false;
  const request = async () => {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      do {
        again = false;
        await run();
      } while (again && !stopped);
    } finally {
      running = false;
    }
  };
  return {
    request,
    stop: () => {
      stopped = true;
      again = false;
    },
  };
}
