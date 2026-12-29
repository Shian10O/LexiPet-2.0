import { PERSONAL_GOOGLE_ENABLED } from "../services/deploymentPolicy";
import type { AiSource } from "../services/aiSourcePolicy";
import { googleSearchUrl, presetUrl, personalPresets } from "../services/personalGoogleSearch";
import { gatewayHeaders } from "../services/gatewaySession";
import {
  usePublicAiAccess,
  publicAiUnavailableMessage,
} from "../services/publicAiAccess";
import React, { useEffect, useRef, useState, useContext } from "react";
import { tUi, getInterfaceLanguage } from "../services/interfaceLanguage";
import { insightFeatures, insightIntent } from "../services/publicAiIntent";
import {
  pumpAiEvents,
  renderAiMarkdown,
  aiAnswerBackground,
} from "../public/aiAnswer.js";
import { companionSignal } from "../services/companionInteraction";
import { trackProductEvent } from "../services/productAnalytics";
import { LearningPetAppearance } from "./LearningPetStage";
export default function PublicInsightActions({
  selection,
  sentence,
  source,
  tutorial,
}: {
  tutorial?: { text: string; onRun: () => void };
  selection: string;
  sentence: string;
  source?: AiSource;
}) {
  const external = PERSONAL_GOOGLE_ENABLED && source === "google";
  const apiEnabled = usePublicAiAccess(!external && !tutorial);
  const enabled = !!tutorial || external || apiEnabled;
  const [question, setQuestion] = useState(""),
    [text, setText] = useState(""),
    [status, setStatus] = useState(""),
    [pending, setPending] = useState(false),
    [meta, setMeta] = useState<any>(null);
  const unavailable = !enabled || (pending && !external);
  const root = useRef<HTMLElement>(null),
    answer = useRef<HTMLDivElement>(null),
    abort = useRef<AbortController>(),
    pet = useContext(LearningPetAppearance),
    waiting = useRef(false),
    [background, setBackground] = useState("");
  const finishWaiting = () => {
    if (waiting.current) {
      waiting.current = false;
      companionSignal({ type: "ai_finished" });
    }
  };
  useEffect(
    () => () => {
      abort.current?.abort();
      finishWaiting();
    },
    [],
  );
  useEffect(() => {
    if (answer.current) renderAiMarkdown(answer.current, tutorial?.text ?? text);
  }, [text, external, tutorial?.text]);
  async function run(featureId: string) {
    if (tutorial) { if (featureId === insightFeatures[1]) tutorial.onRun(); return; }
    if (external) {
      const preset = personalPresets.find(({ id }) => "insight." + id === featureId);
      const url = preset
        ? presetUrl(preset.id, selection, sentence, question)
        : googleSearchUrl(selection, question, sentence);
      window.open(url, "_blank", "noopener,noreferrer");
      return;
    }
    abort.current?.abort();
    finishWaiting();
    const controller = new AbortController();
    abort.current = controller;
    setText("");
    setPending(true);
    setMeta(null);
    setStatus(tUi("Preparing an answer…"));
    setBackground(
      aiAnswerBackground(
        root.current!.querySelectorAll("[data-ai-feature]"),
        featureId,
      ),
    );
    if (
      pet?.state.primaryNeed === "none" &&
      !["tired", "sleepy", "unwell"].includes(pet.state.mood)
    ) {
      waiting.current = true;
      companionSignal({ type: "ai_started" });
    }
    const timer = setTimeout(() => {
      if (!controller.signal.aborted)
        setStatus(
          tUi(
            "This answer is taking a little longer. You can cancel at any time.",
          ),
        );
    }, 15000);
    try {
      let content = "",
        complete = false;
      trackProductEvent("insight_request", { surface: "forage", feature: featureId });
      const response = await fetch("/api/ai/insight", {
        method: "POST",
        headers: await gatewayHeaders(),
        body: JSON.stringify({
          featureId,
          entry: "web.insight",
          requestId: crypto.randomUUID(),
          input: {
            targetWord: selection,
            originalContext: sentence || "",
            question,
            language: getInterfaceLanguage(),
          },
        }),
        signal: controller.signal,
      });
      await pumpAiEvents(
        response,
        (event) => {
          if (abort.current !== controller) return;
          if (event.type === "start") setMeta(event);
          if (event.type === "delta") {
            clearTimeout(timer);
            finishWaiting();
            content += event.text;
            setText(content);
            setStatus("");
          }
          if (event.type === "error") throw Error(event.message);
          if (event.type === "complete") complete = true;
        },
        controller.signal,
      );
      if (!complete)
        throw Error(tUi("The answer was interrupted. Please try again later."));
    } catch (e: any) {
      if (abort.current === controller)
        setStatus(
          controller.signal.aborted
            ? tUi("Cancelled. This request may already have incurred charges.")
            : e.message,
        );
    } finally {
      clearTimeout(timer);
      if (abort.current === controller) {
        setPending(false);
        finishWaiting();
      }
    }
  }
  return (
    <section ref={root} className="space-y-3" aria-label={tUi("AI lookup")}>
      <div className="grid grid-cols-2 gap-2">
        {[
          "Roots & Core Meaning",
          "Meaning in Context",
          "Usage & Alternatives",
          "Background & Facts",
        ].map((label, i) => (
          <button
            type="button"
            key={label}
            disabled={unavailable}
            data-tutorial-target={tutorial && i === 1 ? "insight" : undefined}
            data-ai-feature={insightFeatures[i]}
            className={
              "candy-preset " +
              [
                "candy-roots",
                "candy-context",
                "candy-usage",
                "candy-background",
              ][i]
            }
            onClick={() => run(insightFeatures[i])}
          >
            {tUi(tutorial && i === 1 ? "✨ Explain this context" : label)}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          disabled={!enabled}
          aria-label={tUi("AI question")}
          maxLength={300}
          placeholder={tUi("What would you like to understand?")}
          className="min-w-0 flex-1 rounded-xl border bg-white/70 p-3 text-sm disabled:opacity-100"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (
              e.key === "Enter" &&
              !e.nativeEvent.isComposing &&
              !unavailable
            ) {
              e.preventDefault();
              run(insightIntent(question));
            }
          }}
        />
        <button
          type="button"
          disabled={unavailable}
          data-ai-empty-feature="insight.combined"
          data-ai-question-feature="insight.question"
          className="candy-button"
          onClick={() => run(insightIntent(question))}
        >
          {tUi("Search")}
        </button>
      </div>
      {!enabled && (
        <p role="status" className="text-sm text-slate-500">
          {tUi(publicAiUnavailableMessage())}
        </p>
      )}
      {!external && (pending || text || status || tutorial?.text) && (
        <section
          className="rounded-2xl border p-4 text-sm text-slate-700"
          aria-label={tutorial ? tUi("Tutorial Insight sample") : "AI answer"}
          data-tutorial-target={tutorial?.text ? "insight-result" : undefined}
          style={{ background, height: tutorial ? "auto" : "22rem", overflowY: "auto" }}
        >
          <p role="status" aria-live="polite">
            {status}
          </p>
          {pending && (
            <button
              type="button"
              className="underline text-sm"
              onClick={() => abort.current?.abort()}
            >
              {tUi("Cancel")}
            </button>
          )}
          <div ref={answer} />
        </section>
      )}
    </section>
  );
}
