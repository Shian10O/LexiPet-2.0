// C1: Google AI external workflow adapter (personal only).
// Export the SAME task prompt, let the learner finish it in Google AI, then
// paste the reply back. Replies are validated with the SAME contracts as the
// unified API. No second model API is called from this code.
import {
  clinicFeedbackSystem,
  clinicFeedbackUser,
  transferTaskSystem,
  transferTaskUser,
} from "../server/clinicPrompts";
import {
  finalizeTransferGeneration,
  validateClinicFeedback,
  type ClinicFeedback,
  type ClinicTaskType,
  type FeedbackLanguage,
  type TransferGeneration,
} from "./clinicContract";
import { personalQuery, type PersonalPreset } from "./personalGoogleSearch";

/**
 * A single enclosing Markdown fence is tolerated (models often add one); any
 * other prose still fails, so the contract check is not weakened.
 */
export function parseExternalJson(raw: string): unknown {
  const text = String(raw ?? "").trim();
  const fenced = /^```(?:json)?\s*\n?([\s\S]*?)\n?```$/i.exec(text);
  return JSON.parse(fenced ? fenced[1].trim() : text);
}

export const clinicFeedbackPrompt = (
  taskType: ClinicTaskType,
  language: FeedbackLanguage,
  input: Record<string, unknown>,
) =>
  `${clinicFeedbackSystem(taskType, language)}\n\n${clinicFeedbackUser(
    input as any,
  )}`;

export const clinicTransferPrompt = (
  language: FeedbackLanguage,
  input: { passage: string; selectedExpressions: string[] },
) => `${transferTaskSystem(language)}\n\n${transferTaskUser({ ...input, language })}`;

export const insightExternalPrompt = (
  selection: string,
  question: string,
  sentence: string,
  preset?: PersonalPreset,
) => personalQuery(selection, question, sentence, preset);

export function validateClinicReply(
  raw: string,
  options: {
    writing: string;
    taskType: ClinicTaskType;
    language: FeedbackLanguage;
  },
): ClinicFeedback {
  return validateClinicFeedback(parseExternalJson(raw), {
    writing: options.writing,
    expectedTask: options.taskType,
    expectedLanguage: options.language,
  });
}

/** Legacy {value,note} variants are flattened; every other field stays strict. */
function normalizeVariants(task: any) {
  if (!task || typeof task !== "object" || !Array.isArray(task.targetExpressions))
    return task;
  return {
    ...task,
    targetExpressions: task.targetExpressions.map((target: any) =>
      target && typeof target === "object" && Array.isArray(target.variants)
        ? {
            ...target,
            variants: target.variants.map((variant: any) =>
              variant && typeof variant === "object"
                ? String(variant.value ?? "")
                : variant,
            ),
          }
        : target,
    ),
  };
}

export function validateClinicTransferReply(
  raw: string,
  options: { passage: string; selectedExpressions: string[] },
): TransferGeneration {
  const parsed: any = parseExternalJson(raw);
  const candidate = normalizeVariants(
    parsed && typeof parsed === "object" && "candidate" in parsed
      ? parsed.candidate
      : parsed,
  );
  const fallback =
    parsed && typeof parsed === "object" && "fallback" in parsed
      ? normalizeVariants(parsed.fallback)
      : null;
  const envelope = finalizeTransferGeneration({
    sourcePassage: options.passage,
    selectedExpressions: options.selectedExpressions,
    candidate,
    fallback,
  });
  if (!envelope.candidate)
    throw Error(
      envelope.rejectionReasons.join(" ") ||
        "The pasted task did not pass the contract check.",
    );
  return {
    schemaVersion: envelope.schemaVersion,
    sourcePassage: envelope.sourcePassage,
    selectedExpressions: envelope.selectedExpressions,
    candidate: envelope.candidate,
    decision: "accept",
    rejectionReasons: [],
    fallback: null,
  };
}

/** Insight answers are free text; there is no scored contract, so only basic
 * sanity checks apply and the UI labels them as externally produced. */
export function validateInsightReply(raw: string): string {
  const text = String(raw ?? "").trim();
  if (text.length < 20)
    throw Error("The pasted answer is too short to use. Paste the full reply.");
  return text;
}
