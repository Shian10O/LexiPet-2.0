// Server-side adapter for the Writing Clinic feedback contract.
// Phase 1 scope: validate model output and deterministic transfer-task checks.
// It is not yet selected by any published configuration.
import {
  CLINIC_FEEDBACK_SCHEMA_VERSION,
  CLINIC_TRANSFER_SCHEMA_VERSION,
  clinicFeedbackSchema,
  finalizeTransferGeneration,
  transferTaskSchema,
  validateClinicFeedback,
} from "../services/clinicContract.ts";

const normalizedLanguage = (value) => (value === "zh-CN" ? "zh-CN" : "en");

/**
 * Validates model JSON for clinic-feedback-v1 and returns the stored document.
 * Throws on: wrong version, wrong task, wrong explanation language, invalid
 * indicator sets, duplicate explanations, or quotes missing from the writing.
 */
export function adaptClinicFeedbackOutput(value, input = {}) {
  const document = validateClinicFeedback(value, {
    writing: typeof input.writing === "string" ? input.writing : undefined,
    expectedTask: input.taskType,
    expectedLanguage: input.language
      ? normalizedLanguage(input.language)
      : undefined,
  });
  return document;
}

/** Accepts either a bare task or a full generation envelope. */
export function adaptTransferGenerationOutput(value, input = {}) {
  const sourcePassage = String(input.passage || "");
  if (!sourcePassage) throw Error("Transfer generation needs the source passage.");
  const selectedExpressions = Array.isArray(input.selectedExpressions)
    ? input.selectedExpressions.map(String)
    : [];
  let candidate = value;
  let fallback = null;
  if (value && typeof value === "object") {
    if ("candidate" in value || "fallback" in value) {
      candidate = value.candidate ?? null;
      fallback = value.fallback ?? null;
    } else if (value.schemaVersion !== CLINIC_TRANSFER_SCHEMA_VERSION) {
      throw Error("Unsupported transfer task version.");
    }
  }
  // Compatibility only: an earlier prompt template asked for variants as
  // {value, note} objects while the contract stores plain strings. Flatten that
  // one legacy shape; every other field stays under the strict schema.
  const normalizeVariants = (task) => {
    if (!task || typeof task !== "object" || !Array.isArray(task.targetExpressions))
      return task;
    return {
      ...task,
      targetExpressions: task.targetExpressions.map((target) =>
        target && typeof target === "object" && Array.isArray(target.variants)
          ? {
              ...target,
              variants: target.variants.map((variant) =>
                variant && typeof variant === "object"
                  ? String(variant.value ?? "")
                  : variant,
              ),
            }
          : target,
      ),
    };
  };
  const result = finalizeTransferGeneration({
    sourcePassage,
    selectedExpressions,
    candidate: normalizeVariants(candidate),
    fallback: normalizeVariants(fallback),
  });
  // Return only envelope fields; checks/warnings are internal quality evidence
  // and must not leak into the strict client transferGenerationSchema.
  return {
    schemaVersion: result.schemaVersion,
    sourcePassage: result.sourcePassage,
    selectedExpressions: result.selectedExpressions,
    candidate: result.candidate,
    decision: result.decision,
    rejectionReasons: result.rejectionReasons,
    fallback: result.fallback,
  };
}

export function parseClinicFeedbackStrict(value) {
  return clinicFeedbackSchema.parse(value);
}

export function parseTransferTaskStrict(value) {
  return transferTaskSchema.parse(value);
}

export const clinicContractVersions = Object.freeze({
  feedback: CLINIC_FEEDBACK_SCHEMA_VERSION,
  transfer: CLINIC_TRANSFER_SCHEMA_VERSION,
});
