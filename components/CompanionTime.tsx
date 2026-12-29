import { usePracticeStorage } from "../services/tutorialSandbox";
import { tUi } from "../services/interfaceLanguage";
import { currentRemixCandidates } from "../services/lightRemix";
import type { TypingProgress } from "../services/typingGuidance";
import { companionSignal } from "../services/companionInteraction";
import React, { useEffect, useRef, useState } from "react";
import { CapturedWord, ErrorRecord, ReviewEvent, WordAnalysis } from "../types";
import SentencePracticeFlow, {
  SentencePracticeResult,
} from "./SentencePracticeFlow";
import { feedingPrompt } from "../services/feeding";
import { errorsFromReview } from "../services/errors";
import {
  companionSessionSchema,
  createCompanionSession,
  remainingItems,
  settleSegment,
  SESSION_KEY,
} from "../services/companionSession";
import { remixPrompt } from "../services/remix";
import LightRemix from "./LightRemix";
import LearningPetStage from "./LearningPetStage";
import TwoRoundReview from "./TwoRoundReview";
import LearningLibrary from "./LearningLibrary";
import type { LearningEvent } from "../types";
import type { LightRemixSession } from "../services/lightRemix";
import { refreshCompanionSnapshot } from "../services/companionResume";
import { companionConfig } from "../services/companionConfig";

interface Props {
  initialSection?: "review" | "library";
  onOpenMaterials?: () => void;
  onProgress?: TypingProgress;
  words: CapturedWord[];
  reviewEvents: ReviewEvent[];
  learningEvents?: LearningEvent[];
  petName: string;
  onRecordBatch: (events: ReviewEvent[]) => void;
  onReward: () => void;
  onRemixComplete?: (session: LightRemixSession) => void;
  onOpenFreePractice: (
    sentence?: string,
    word?: CapturedWord,
    kind?: "WORD" | "SENTENCE" | "RECALL",
  ) => void;
  onLearningErrors: (errors: ErrorRecord[]) => void;
  onSaveInsight: (
    wordId: string,
    contextId: string | undefined,
    analysis: WordAnalysis,
  ) => void;
}
export default function CompanionTime(props: Props) {
  const localStorage = usePracticeStorage();
  const [session, setSession] = useState(() => {
    try {
      const saved = companionSessionSchema.parse(
        JSON.parse(localStorage.getItem(SESSION_KEY) || "null"),
      );
      const committed = props.reviewEvents.filter(
        (event) => event.recallEvidence?.sessionId === saved.id,
      );
      const batchIds = new Set(
        props.reviewEvents.flatMap((event) =>
          event.remixPractice?.session?.parentId === saved.id
            ? [event.remixPractice.sessionId]
            : [],
        ),
      );
      const remixCommitted = props.reviewEvents.filter(
        (event) =>
          event.remixPractice && batchIds.has(event.remixPractice.sessionId),
      );
      const refreshed = refreshCompanionSnapshot(
        saved,
        props.words,
        JSON.parse(
          localStorage.getItem("lexipet_companion_rounds_v2:" + saved.id) ||
            "null",
        ),
        Date.now(),
        true,
      );
      if (refreshed !== saved) return refreshed;
      return {
        ...saved,
        ended: false,
        completedThisSession: [
          ...new Set([
            ...saved.completedThisSession,
            ...remixCommitted
              .filter((event) => event.remixPractice!.status === "practiced")
              .map((event) => event.wordId),
            ...committed
              .filter((event) => event.recallEvidence?.outcome !== "unreviewed")
              .map((event) => event.wordId),
          ]),
        ],
        skippedThisSession: [
          ...new Set([
            ...saved.skippedThisSession,
            ...remixCommitted
              .filter(
                (event) =>
                  event.remixPractice!.status !== "practiced" &&
                  !event.remixPractice!.deferralPolicy,
              )
              .map((event) => event.wordId),
            ...committed
              .filter((event) => event.recallEvidence?.outcome === "unreviewed")
              .map((event) => event.wordId),
          ]),
        ],
        savedSegments: [
          ...new Set([
            ...saved.savedSegments,
            ...[...batchIds].map((id) => `light-remix:${id}`),
            ...committed.map((event) => event.recallEvidence!.segmentId),
          ]),
        ],
      };
    } catch {
      return createCompanionSession(props.words);
    }
  });
  const [tab, setTab] = useState<"review" | "remix" | "library">(
    props.initialSection || "review",
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [storageError, setStorageError] = useState("");
  const generationBusy = useRef(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      props.onProgress?.("");
    };
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      setStorageError("");
    } catch {
      setStorageError(
        tUi("This session could not be saved. Keep this page open until you finish."),
      );
    }
  }, [session]);
  useEffect(() => {
    const refresh = () =>
      setSession((old) => {
        let draft;
        try {
          draft = JSON.parse(
            localStorage.getItem("lexipet_companion_rounds_v2:" + old.id) ||
              "null",
          );
        } catch {
          return old;
        }
        return refreshCompanionSnapshot(old, props.words, draft);
      });
    const timer = setInterval(refresh, 30000);
    refresh();
    return () => clearInterval(timer);
  }, [props.words]);
  const remaining = remainingItems(session, props.words);
  const remixCandidates = currentRemixCandidates(props.words);
  const segments = session.pack?.packs.flatMap((pack) => pack.segments) || [];
  const remixSegment = segments.find(
    (segment, index) =>
      index >= session.remixIndex &&
      !session.savedSegments.includes(
        `remix:${session.pack!.id}:${segment.id}`,
      ) &&
      segment.targets.some((target) =>
        remaining.some((word) => word.id === target.itemId),
      ),
  );
  const prompt =
    tab === "review"
      ? feedingPrompt(remaining, session.reviewContextId)
      : remixSegment && session.pack
        ? remixPrompt(remixSegment, remaining, session.pack.id)
        : null;
  const segmentId =
    tab === "review"
      ? `review:${prompt?.members.map((member) => `${member.word.id}:${member.contextId || ""}`).join("|")}`
      : `remix:${session.pack?.id}:${remixSegment?.id}`;
  const scope = `companion:${session.id}:${tab}`;
  const legacyReviewDraft = Object.keys(localStorage).some((key) =>
    key.startsWith(
      "lexipet_sentence_draft:companion:" + session.id + ":review:",
    ),
  );
  const complete = (result: SentencePracticeResult) => {
    if (!prompt || session.savedSegments.includes(segmentId)) return;
    const timestamp = Date.now();
    const completed: string[] = [],
      skipped: string[] = [];
    const events: ReviewEvent[] = [];
    prompt.members.forEach((member, index) => {
      const outcome = result.recallOutcomes?.[member.word.id] || "unreviewed";
      if (outcome === "unreviewed") {
        skipped.push(member.word.id);
      }
      const id = `${session.id}:${segmentId}:${member.word.id}`;
      const event: ReviewEvent = {
        id,
        wordId: member.word.id,
        mode: "rewrite",
        outcome: "practice",
        timestamp,
        contextId: tab === "review" ? member.contextId : undefined,
        contextSentence: tab === "review" ? prompt.sentence : undefined,
        answer: index === 0 ? result.rewrite : "",
        rewriteFeedback: index === 0 ? result.feedback : undefined,
        meaningPreserved:
          index === 0 ? result.feedback?.meaningPreserved : undefined,
        grammarCorrection:
          index === 0 ? result.feedback?.grammarCorrection : undefined,
        recallEvidence: {
          eventId: id,
          itemId: member.word.id,
          timestamp,
          source: tab === "review" ? "companion" : "remix",
          outcome,
          sessionId: session.id,
          segmentId,
          contextId: tab === "review" ? member.contextId : undefined,
          packId: tab === "remix" ? session.pack?.id : undefined,
        },
      };
      events.push(event);
      if (outcome !== "unreviewed") completed.push(member.word.id);
      const errors = errorsFromReview(event, member.word.word);
      if (errors.length) props.onLearningErrors(errors);
    });
    props.onRecordBatch(events);
    if (
      remaining.every(
        (word) => completed.includes(word.id) || skipped.includes(word.id),
      )
    )
      companionSignal({
        type: "review_session_completed",
        id: `review-session:${session.id}`,
      });
    setSession((previous) => ({
      ...settleSegment(previous, segmentId, completed, skipped),
      remixIndex:
        tab === "remix" && remixSegment
          ? segments.indexOf(remixSegment) + 1
          : previous.remixIndex,
    }));
    setSession((previous) => ({ ...previous, reviewContextId: undefined }));
    if (completed.length) props.onReward();
  };
  const remix = () => {
    setTab("remix");
  };
  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <nav aria-label={tUi("Companion sections")} data-ui-role={"Companion sections"} className="flex gap-3 items-center">
        <button
          disabled={busy}
          aria-pressed={tab !== "library"}
          className={`border rounded-xl px-5 py-3 ${tab !== "library" ? "bg-indigo-600 text-white" : "bg-white"}`}
          onClick={() => setTab("review")}
        > {tUi("Review")} </button>
        <button
          type="button"
          className="candy-button"
          aria-pressed={tab === "library"}
          onClick={() => setTab("library")}
        > {tUi("Library")} </button>
      </nav>
      <header className="flex flex-wrap gap-3 items-center justify-between">
        <h2 className="text-2xl font-bold text-slate-800">{tUi("Companion Time")}</h2>
      </header>
      {tab !== "library" && (
        <div aria-label={tUi("Review modes")} data-ui-role={"Review modes"} className="flex items-center gap-3">
          <button
            disabled={busy}
            className="candy-button"
            aria-pressed={tab === "review"}
            onClick={() => setTab("review")}
          > {tUi("Review together")} </button>
          <button
            disabled={busy}
            className="candy-button"
            aria-pressed={tab === "remix"}
            onClick={remix}
          > {tUi("Remix")} </button>
        </div>
      )}
      {tab !== "library" &&
        remaining.length >= companionConfig.backlogHintThreshold && (
          <p className="text-sm text-slate-500"> {tUi("A lot came back today. You can also remix them.")} </p>
        )}
      {storageError && (
        <p role="alert" className="text-red-700">
          {tUi(storageError)}
        </p>
      )}
      {error && (
        <p role="alert" className="text-slate-600">
          {tUi(error)}
        </p>
      )}
      {tab === "library" ? (
        <LearningLibrary
          words={props.words}
          events={props.learningEvents || []}
          reviews={props.reviewEvents}
          onStudio={props.onOpenFreePractice}
          onManageMaterials={props.onOpenMaterials}
        />
      ) : tab === "remix" ? (
        <LightRemix
          words={remixCandidates.eligible}
          emptyReason={remixCandidates.reason}
          independent
          lookupWords={props.words}
          parentId="companion-remix-independent"
          onProgress={props.onProgress}
          onComplete={(practice) => {
            props.onRemixComplete?.(practice);
            const practiced = new Set(
              practice.cards
                .filter((c) => !c.skipped && c.inputs[c.mode].trim())
                .flatMap((c) => c.targets.map((t) => t.itemId)),
            );
            setSession((previous) =>
              settleSegment(
                previous,
                `light-remix:${practice.id}`,
                practice.candidates
                  .filter((w) => practiced.has(w.id))
                  .map((w) => w.id),
                [], // Unpracticed words remain available in normal Review.
              ),
            );
          }}
        />
      ) : tab === "review" && !legacyReviewDraft ? (
        <TwoRoundReview
          key={session.id}
          sessionId={session.id}
          words={props.words}
          initialWords={remaining}
          onRecord={(events) => {
            props.onRecordBatch(events);
            const ids = events
              .filter(
                (e) =>
                  e.reviewPhase === "form" &&
                  e.recallEvidence?.outcome !== "unreviewed",
              )
              .map((e) => e.wordId);
            if (ids.length)
              setSession((previous) => ({
                ...previous,
                completedThisSession: [
                  ...new Set([...previous.completedThisSession, ...ids]),
                ],
              }));
          }}
          onErrors={props.onLearningErrors}
          onProgress={props.onProgress}
          onStudio={props.onOpenFreePractice}
        />
      ) : busy ? (
        <p role="status">{tUi("Preparing AI-generated practice…")}</p>
      ) : prompt?.members.length ? (
        <>
          {tab === "remix" && (
            <p className="text-xs text-slate-500"> {tUi("AI-generated Remix · Segment")} {segments.indexOf(remixSegment!) + 1}{" "} {tUi("of")} {segments.length}{tUi(". Original reading sources stay unchanged.")} </p>
          )}
          <button
            className="text-sm text-slate-500"
            onClick={() => {
              setSession((previous) => ({
                ...settleSegment(
                  previous,
                  segmentId,
                  [],
                  prompt.members.map((member) => member.word.id),
                ),
                remixIndex:
                  tab === "remix" && remixSegment
                    ? segments.indexOf(remixSegment) + 1
                    : previous.remixIndex,
                reviewContextId: undefined,
              }));
            }}
          > {tUi("Try another sentence →")} </button>
          <SentencePracticeFlow
            key={`${session.id}:${prompt.key}`}
            prompt={prompt}
            draftScope={scope}
            recallReview
            initialRecallOutcomes={Object.fromEntries(
              prompt.members.flatMap((member) =>
                session.provisionalOutcomes[member.word.id]
                  ? [
                      [
                        member.word.id,
                        session.provisionalOutcomes[member.word.id],
                      ],
                    ]
                  : [],
              ),
            )}
            onRecallChange={(outcomes) =>
              setSession((previous) => {
                const provisionalOutcomes = {
                  ...previous.provisionalOutcomes,
                  ...outcomes,
                };
                return JSON.stringify(provisionalOutcomes) ===
                  JSON.stringify(previous.provisionalOutcomes)
                  ? previous
                  : { ...previous, provisionalOutcomes };
              })
            }
            keywordSuggestion={
              tab === "remix"
                ? prompt.sentence.split(/\s+/).length <=
                  companionConfig.keywords.shortSentenceWords
                  ? companionConfig.keywords.short
                  : companionConfig.keywords.normal
                : undefined
            }
            onChooseContext={
              tab === "review"
                ? (contextId) =>
                    setSession((previous) => ({
                      ...previous,
                      reviewContextId: contextId,
                    }))
                : undefined
            }
            onSaveInsight={tab === "review" ? props.onSaveInsight : undefined}
            onError={(error) => props.onLearningErrors([error])}
            onProgress={props.onProgress}
            onComplete={complete}
          />
        </>
      ) : (
        <LearningPetStage
          kind="companion"
          onStudio={() =>
            props.onOpenFreePractice(undefined, undefined, "WORD")
          }
        />
      )}
    </div>
  );
}
