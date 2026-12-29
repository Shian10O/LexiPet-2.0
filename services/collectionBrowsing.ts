import type { CapturedWord } from "../types";
import { contextFormFor, contextsOf } from "./learning";
export function collectionGroups(
  words: CapturedWord[],
  query = "",
  notesOnly = false,
  grouping: "cards" | "date" | "letter" = "cards",
) {
  const q = query.trim().toLocaleLowerCase();
  const initials = /^(?:[a-z][ ,]+)*[a-z]$/.test(q) ? q.split(/[ ,]+/) : [];
  const filtered = words.filter((w) => {
    const notes = [w.notes, ...contextsOf(w).map((c) => c.notes)]
      .filter(Boolean)
      .join(" ");
    return (
      (!notesOnly || notes.trim()) &&
      (!q || (initials.length ? initials.some(letter => w.word.trim().toLocaleLowerCase().startsWith(letter)) :
        [w.word, w.definition, notes, ...contextsOf(w).map((c) => c.sentence)]
          .join(" ")
          .toLocaleLowerCase()
          .includes(q)))
    );
  });
  const groups = new Map<string, CapturedWord[]>();
  for (const w of filtered) {
    // A multi-context word appears under each actual collection day; selection still uses Word ID.
    const keys =
      grouping === "date"
        ? [
            ...new Set(
              (contextsOf(w).length
                ? contextsOf(w).map((c) => c.collectedAt)
                : [w.capturedAt]
              ).map((at) => new Date(at).toLocaleDateString("sv-SE")),
            ),
          ]
        : [
            grouping === "letter"
              ? /^[a-z]/i.test(w.word)
                ? w.word[0].toUpperCase()
                : "#"
              : "All words",
          ];
    for (const key of keys) groups.set(key, [...(groups.get(key) || []), w]);
  }
  return [...groups].sort(([a], [b]) =>
    grouping === "date" ? b.localeCompare(a) : a.localeCompare(b),
  );
}
export function usableCollectionContext(word: CapturedWord) {
  return contextsOf(word).some(
    (c) =>
      !!c.sentence.trim() &&
      !!contextFormFor({
        ...word,
        contextSentence: c.sentence,
        originalForm: undefined,
      }) &&
      (c.sentence.match(/\p{L}+/gu) || []).length > 1,
  );
}
export function selectCollectionWords(words: CapturedWord[], ids: string[]) {
  const chosen = [
    ...new Map(
      words.filter((w) => ids.includes(w.id)).map((w) => [w.id, w]),
    ).values(),
  ];
  return {
    ready: chosen.filter(usableCollectionContext),
    missing: chosen.filter((w) => !usableCollectionContext(w)),
  };
}
