import { writingFeedbackSchema as clinicFeedbackSchema, type WritingFeedbackDocument as ClinicFeedback } from "./scoredWritingFeedback";
import { gatewayHeaders } from "./gatewaySession";
// Client API for the phase-2 Writing Clinic contracts, routed through the
// UNIFIED AI Gateway (/api/ai/task) exactly like every other public task.
// In the isolated verify environment a dev admin token is fetched once; in
// public builds the gateway answers without it. Explanations follow the UI
// language; English writing content stays English.
import { pumpAiEvents } from "../public/aiAnswer.js";
import { getInterfaceLanguage } from "./interfaceLanguage";
import { transferGenerationSchema } from "./clinicContract";
import type {
  TransferGeneration,
  FeedbackLanguage,
} from "./clinicContract";

const language = () => getInterfaceLanguage() as FeedbackLanguage;

async function gatewayRequest<T>(
  featureId: string,
  input: unknown,
  parse: (value: unknown) => T,
  sourceArticle?: string,
): Promise<T> {
  const headers = await gatewayHeaders();
  let result: unknown;
  let complete = false;
  const response = await fetch("/api/ai/task", {
    method: "POST",
    headers,
    body: JSON.stringify({
      featureId,
      entry: "writing-clinic",
      requestId: crypto.randomUUID(),
      input,
      sourceArticle,
    }),
  });
  if (!response.ok) {
    let message = `AI gateway rejected the request (${response.status}).`;
    try {
      const body = await response.json();
      if (body?.error) message = String(body.error);
    } catch {}
    throw new Error(message);
  }
  await pumpAiEvents(
    response,
    (event) => {
      if (event.type === "result") result = event.result;
      if (event.type === "error") throw new Error(event.message);
      if (event.type === "complete") complete = true;
    },
    undefined,
  );
  if (!complete || result === undefined)
    throw new Error("AI feedback was interrupted. Your writing is still here.");
  return parse(result);
}

export const evaluateClinicSentence = (
  original: string,
  writing: string,
  anchors: string[],
  sourceArticle?: string,
) =>
  gatewayRequest(
    "clinic.sentence",
    { original, writing, anchors, language: language() },
    (value) => clinicFeedbackSchema.parse(value),
    sourceArticle,
  );

export const evaluateClinicReconstruction = (passage: string, writing: string) =>
  gatewayRequest(
    "clinic.reconstruct",
    { original: passage, writing, language: language() },
    (value) => clinicFeedbackSchema.parse(value),
  );

export const generateClinicTransferTask = (
  passage: string,
  selectedExpressions: string[],
) =>
  gatewayRequest(
    "clinic.transfer.generate",
    { passage, selectedExpressions, language: language() },
    (value) => transferGenerationSchema.parse(value),
  );

export const evaluateClinicTransfer = (
  prompt: string,
  writing: string,
  targets: { expression: string; variants?: string[] }[],
  sourceArticle?: string,
) =>
  gatewayRequest(
    "clinic.transfer.evaluate",
    {
      prompt,
      writing,
      targetExpressions: targets.map((item) => item.expression),
      language: language(),
    },
    (value) => clinicFeedbackSchema.parse(value),
    sourceArticle,
  );
