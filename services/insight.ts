import { writingRequest } from "./writingRequest";
import { WordAnalysis } from "../types";
export async function loadInsight(
  word: string,
  refresh = false,
): Promise<WordAnalysis> {
  const response = await fetch(
    `/api/insight?word=${encodeURIComponent(word)}${refresh ? "&refresh=1" : ""}`,
    { signal: AbortSignal.timeout(25000) },
  );
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Dictionary sources are unavailable.");
  return data.result;
}
export async function explainContext(
  word: string,
  sentence: string,
): Promise<WordAnalysis> {
  return writingRequest<WordAnalysis>("explainWord", [word, sentence]);
}

export async function explainOrigin(word: string): Promise<string> {
  const result = await writingRequest<{ simpleExplanation: string }>(
    "explainOrigin",
    [word],
  );
  return result.simpleExplanation;
}
