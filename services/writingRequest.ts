import { gatewayHeaders } from "./gatewaySession";
import { STANDARD_PRODUCT as PUBLIC_DEMO } from "./deploymentPolicy";
import { getInterfaceLanguage } from "./interfaceLanguage";
import { pumpAiEvents } from "../public/aiAnswer.js";

async function publicWritingRequest<T>(action: string, args: unknown[], timeout: number, entry: string): Promise<T> {
  const featureId = action === "evaluateSentence" ? "rewrite.sentence" :
    (action === "deconstructPassage" || action === "analyseArticle") ? "writing.source-analysis" :
    action === "generateLightRemix" ? "remix.generate" :
    action === "evaluateReconstruction" ? "writing.reconstruct" :
    (action === "evaluateApplication" || action === "generateTransfer") ? "writing.application" : "";
  if (!featureId) throw Error("This AI task is not connected to the published configuration yet.");
  const input = featureId === "rewrite.sentence"
    ? { original: args[0], writing: args[1], anchors: args[2] || [], rubric: null, language: getInterfaceLanguage() }
    : featureId === "writing.source-analysis" ? { passage: args[0], language: getInterfaceLanguage(), ...(action === "analyseArticle" ? { wholeArticle: true } : {}) }
    : featureId === "writing.reconstruct" ? { passage: args[0], writing: args[1] }
    : action === "generateTransfer" ? { operation: "transfer", passage: args[0], structure: args[1], language: getInterfaceLanguage() }
    : featureId === "writing.application" ? { writingPrompt: args[0], writing: args[1],
      structure: Array.isArray(args[2]) ? args[2].join(" → ") : "" }
    : { vocabularyBlock: args[0] };
  const controller = new AbortController();
  // The shared Zhipu release has a reviewed 300 s server deadline.
  // Leave a small response window so the browser does not cancel first.
  const timer = setTimeout(() => controller.abort(), Math.max(timeout, 310000));
  let result: any, complete = false;
  try {
    const response = await fetch("/api/ai/task", {
      method: "POST",
      headers: await gatewayHeaders(),
      body: JSON.stringify({ featureId, entry, requestId: crypto.randomUUID(), input }),
      signal: controller.signal,
    });
    await pumpAiEvents(response, event => {
      if (event.type === "result") result = event.result;
      if (event.type === "error") throw Error(event.message);
      if (event.type === "complete") complete = true;
    }, controller.signal);
    if (!complete || !result) throw Error("AI feedback was interrupted. Your draft is still here.");
    if (featureId === "remix.generate") return result as T;
    if (featureId === "writing.reconstruct") return result as T;
    if (action === "generateTransfer") {
      if (typeof result !== "string" || !result.trim() || result.length > 1200)
        throw Error("AI prompt generation failed. Your existing prompt and writing are preserved.");
      return result.trim() as T;
    }
    if (featureId === "writing.application") return { feedback: result, aiTextOnly: true } as T;
    if (featureId === "rewrite.sentence") return { ...result.evaluation, aiFeedback: result.feedback } as T;
    const mapParagraph = (paragraph: any) => paragraph.sentences.map((sentence: any) => ({
      original: sentence.original, label: sentence.role, keywords: sentence.keywords,
      paragraphRole: paragraph.paragraphType,
    }));
    return (action === "analyseArticle" ? result.paragraphs.map(mapParagraph) : mapParagraph(result)) as T;
  } catch (error) {
    if (controller.signal.aborted || (error instanceof Error && /TimeoutError|AbortError/.test(error.name)))
      throw new Error("The AI request timed out. Your work is still here; try again later.");
    throw error;
  } finally { clearTimeout(timer); }
}

/** Same authenticated relative route in local and Beta builds. Never carries a key. */
export async function writingRequest<T>(
  action: string,
  args: unknown[],
  timeout = 70000,
  entry = "writing-clinic",
): Promise<T> {
  if (PUBLIC_DEMO) return publicWritingRequest<T>(action, args, timeout, entry);
  let response: Response;
  try {
    response = await fetch("/api/writing", {
      method: "POST",
      headers: await gatewayHeaders(),
      body: JSON.stringify({ action, args }),
      signal: AbortSignal.timeout(timeout),
    });
  } catch (error) {
    throw new Error(
      error instanceof Error && /TimeoutError|AbortError/.test(error.name)
        ? "The AI request timed out. Your work is still here; try again later."
        : "Cannot reach LexiPet. Check the connection; your work is still here.",
    );
  }
  let data: any;
  try {
    data = await response.json();
  } catch {
    throw new Error(
      "LexiPet returned an unreadable response. Reopen the site and try again; your work is still here.",
    );
  }
  if (!response.ok)
    throw new Error(
      data.error ||
        (response.status === 401
          ? "Reopen Private Beta and enter your invitation again."
          : "AI is temporarily unavailable. Your work is still here."),
    );
  return data.result;
}
