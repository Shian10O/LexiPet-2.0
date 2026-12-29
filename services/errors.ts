import {achievementView,notePriority} from './rewriteAchievement';
import {
  ErrorCategory,
  ErrorOperation,
  ErrorRecord,
  ReviewEvent,
} from "../types";
import { issueText, type RewriteEvaluation } from "./rewriteEvaluation";

export const ERROR_GUIDANCE: Record<
  ErrorCategory,
  { label: string; description: string; action: string }
> = {
  mechanical: {
    label: "Typing slip",
    description: "A key, position, or finger movement was inaccurate.",
    action: "Use a short letter or rhythm drill.",
  },
  orthographic: {
    label: "Spelling pattern",
    description: "The written form or letter order is unstable.",
    action: "Compare the expected and typed forms, then rebuild the word.",
  },
  memory: {
    label: "Recall gap",
    description: "The word was not retrieved without help.",
    action: "Return to the original context and try an active recall prompt.",
  },
  grammar: {
    label: "Grammar pattern",
    description: "A rewrite exposed a reusable grammar issue.",
    action: "Review the correction and produce one new example.",
  },
  semantic: {
    label: "Meaning or usage",
    description: "The wording changed the meaning or did not fit the context.",
    action:
      "Compare meanings and rewrite with a context-appropriate expression.",
  },
};

export function classifyKeystroke(
  target: string,
  position: number,
  actual: string,
): ErrorOperation {
  const expected = target[position] || "";
  if (target[position + 1]?.toLowerCase() === actual.toLowerCase())
    return "omission";
  if (
    position > 0 &&
    target[position - 1]?.toLowerCase() === actual.toLowerCase()
  )
    return "insertion";
  if (
    position > 0 &&
    target[position - 1]?.toLowerCase() === expected.toLowerCase() &&
    target[position]?.toLowerCase() === actual.toLowerCase()
  )
    return "transposition";
  return "substitution";
}

export function typingError(input: {
  target: string;
  targetWord: string;
  actual: string;
  position: number;
  timestamp: number;
  wordId?: string;
  context?: string;
  mode: ErrorRecord["mode"];
}): ErrorRecord {
  return {
    id:
      globalThis.crypto?.randomUUID?.() ||
      `error-${input.timestamp}-${input.position}`,
    targetWord: input.targetWord,
    targetChar: input.target[input.position] || "",
    userTyped: input.actual,
    timestamp: input.timestamp,
    category: "mechanical",
    operation: classifyKeystroke(input.target, input.position, input.actual),
    position: input.position,
    wordId: input.wordId,
    context: input.context,
    mode: input.mode,
    corrected: false,
  };
}

export function errorsFromReview(
  event: ReviewEvent,
  targetWord: string,
): ErrorRecord[] {
  const base = {
    targetWord,
    targetChar: "",
    userTyped: event.answer,
    timestamp: event.timestamp,
    wordId: event.wordId,
    mode: event.mode,
    corrected: false,
  } as const;
  const errors: ErrorRecord[] = [];
  if (event.outcome === "hinted" || event.outcome === "forgotten")
    errors.push({
      ...base,
      id: `${event.id}-recall`,
      category: "memory",
      operation: "recall",
      note:
        event.outcome === "hinted"
          ? "Recalled after a hint"
          : "Could not recall",
    });
  if (event.rewriteFeedback) {
    const feedback = event.rewriteFeedback;
      if ("document" in feedback) {
        feedback.document.corrections.forEach((issue, index) => {
          if (issue.category !== "meaning" && issue.category !== "grammar") return;
          errors.push({
            ...base,
            id: `${event.id}-issue-${index}`,
            category: issue.category === "meaning" ? "semantic" : "grammar",
            operation: issue.category === "meaning" ? "meaning" : "rule",
            note: issue.reason,
          });
        });
        return errors;
      }
    const notes = 'dimensions' in feedback ? achievementView(feedback).notes : (feedback as RewriteEvaluation).issues;
    notes.forEach((issue, index) => {
      if ('dimensions' in feedback ? notePriority(issue) >= 5 || issue.category === "rewrite" : !('score_affecting' in issue && issue.score_affecting)) return;
      errors.push({
        ...base,
        id: `${event.id}-issue-${index}`,
        category: issue.category === "meaning" ? "semantic" : "grammar",
        operation: issue.category === "meaning" ? "meaning" : "rule",
        note: issueText({...issue,score_affecting:false}),
      });
    });
    return errors;
  }
  if (event.grammarCorrection)
    errors.push({
      ...base,
      id: `${event.id}-grammar`,
      category: "grammar",
      operation: "rule",
      note: event.grammarCorrection,
    });
  if (event.meaningPreserved === false)
    errors.push({
      ...base,
      id: `${event.id}-meaning`,
      category: "semantic",
      operation: "meaning",
      note: "The rewrite changed the original meaning",
    });
  return errors;
}

export function errorSummary(errors: ErrorRecord[]) {
  return (Object.keys(ERROR_GUIDANCE) as ErrorCategory[])
    .map((category) => ({
      category,
      ...ERROR_GUIDANCE[category],
      errors: errors.filter(
        (error) => (error.category || "mechanical") === category,
      ),
    }))
    .filter((group) => group.errors.length > 0);
}
