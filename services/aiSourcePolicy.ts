// C1: one product-core policy for both builds.
// Personal = full core + optional Google AI external workflow.
// Public  = the same core, unified API only.
import { PERSONAL_GOOGLE_ENABLED } from "./deploymentPolicy";

export type AiSource = "google" | "api";
export type ClinicAiMode = "none" | "api" | "google";

/** Personal builds keep the extra Google AI workflow; public/verify builds do not. */
export const personalMode = () => PERSONAL_GOOGLE_ENABLED;

export const insightSources = (): readonly AiSource[] =>
  personalMode() ? ["google", "api"] : ["api"];

/** Personal: local save, API feedback, Google external. Public: local save and API. */
export const clinicAiModes = (): readonly ClinicAiMode[] =>
  personalMode() ? ["none", "api", "google"] : ["none", "api"];

const KEYS = {
  insight: "lexipet_ai_source_insight",
  clinic: "lexipet_ai_mode_clinic",
} as const;

function readStored<T extends string>(
  key: string,
  allowed: readonly T[],
  fallback: T,
): T {
  try {
    const value = localStorage.getItem(key);
    return allowed.includes(value as T) ? (value as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeStored(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* storage may be unavailable; the in-memory choice still applies */
  }
}

/** Personal opens on Google AI; public opens on the unified API. */
export const readInsightSource = (): AiSource =>
  readStored(KEYS.insight, insightSources(), "api");
export const writeInsightSource = (value: AiSource) =>
  writeStored(KEYS.insight, "api");

export const readClinicAiMode = (): ClinicAiMode =>
  readStored(KEYS.clinic, clinicAiModes(), "none");
export const writeClinicAiMode = (value: ClinicAiMode) =>
  writeStored(KEYS.clinic, value === "api" ? "api" : "none");
