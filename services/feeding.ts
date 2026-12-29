import { CapturedWord } from "../types";
import {
  contextsOf,
  practiceWord,
  normalizeText,
  clozeFor,
  escapeRegex,
} from "./learning";
import { sentenceTokens } from "./sentencePractice";

/** Clinic material uses real words from its chosen source; it is not a capture. */
export function textPracticePrompt(sentence: string, keywords: string[] = [], recall = true) {
  if(!recall) return {sentence,selected:{id:"practice-text",word:"",contextSentence:sentence} as CapturedWord,members:[],slots:[],missing:[],key:JSON.stringify([sentence,"rewrite"])};
  const tokens = sentenceTokens(sentence);
  const chosen = tokens
    .filter((token) =>
      keywords.some(
        (keyword) => keyword.toLowerCase() === token.text.toLowerCase(),
      ),
    )
    .slice(0, 3);
  const targets = chosen.length
    ? chosen
    : tokens.filter((token) => token.text.length >= 4).slice(0, 1);
  const words: CapturedWord[] = [
    ...new Map(
      targets.map((token) => [token.text.toLowerCase(), token]),
    ).values(),
  ].map((token) => ({
    id: `clinic-${token.position}`,
    word: token.text,
    originalForm: token.text,
    contextSentence: sentence,
    definition: "Word from the selected passage",
    capturedAt: 0,
    isReviewed: false,
    analysis: {
      word: token.text,
      definition: "",
      phonetic: "",
      morphology: "",
      usageNuance: "",
      relatedWords: [],
      exampleSentence: sentence,
      synonyms: [],
      antonyms: [],
    },
  }));
  // Even punctuation-only material can use typing, anchors and rewrite.
  return (
    feedingPrompt(words) || {
      sentence,
      selected: {
        id: "clinic-text",
        word: "",
        contextSentence: sentence,
      } as CapturedWord,
      members: [],
      slots: [],
      missing: [],
      key: JSON.stringify([sentence, []]),
    }
  );
}

export function feedingPrompt(words: CapturedWord[], contextId?: string) {
  if (!words.length) return undefined;
  const selected = practiceWord(words[0], contextId);
  const sentence = selected.contextSentence || selected.word;
  const members = words.flatMap((word) => {
    const context = contextsOf(word).find(
      (context) =>
        normalizeText(context.sentence).toLowerCase() ===
        normalizeText(sentence).toLowerCase(),
    );
    return context || word.id === selected.id
      ? [
          {
            word: context ? practiceWord(word, context.id) : selected,
            contextId: context?.id,
          },
        ]
      : [];
  });
  const forms = [
    ...new Set(members.map((member) => clozeFor(member.word).answer)),
  ].sort((a, b) => b.length - a.length);
  const regex = new RegExp(
    `(?<![\\p{L}])(?:${forms.map(escapeRegex).join("|")})(?![\\p{L}])`,
    "giu",
  );
  const slots = [...sentence.matchAll(regex)].map((match, index) => ({
    id: String(index),
    answer: match[0],
    position: match.index!,
    wordId: members.find(
      (member) =>
        clozeFor(member.word).answer.toLowerCase() === match[0].toLowerCase(),
    )!.word.id,
  }));
  const missing = members.filter(
    (member) => !slots.some((slot) => slot.wordId === member.word.id),
  );
  return {
    sentence,
    selected,
    members,
    slots,
    missing,
    key: JSON.stringify([
      normalizeText(sentence),
      members.map((member) => [member.word.id, member.contextId]),
    ]),
  };
}
export type FeedingPrompt = NonNullable<ReturnType<typeof feedingPrompt>>;
