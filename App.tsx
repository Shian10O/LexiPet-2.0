import MainNavigation from "./components/MainNavigation";
import FirstTutorial, { persistTutorial, readTutorial } from "./components/FirstTutorial";
import { Activity } from "react";
import {usePublicAiAccess} from "./services/publicAiAccess";
import PublicExtensionInstall from "./components/PublicExtensionInstall";
import {publicExtensionHasCapture,publicExtensionRequest}from "./services/publicExtension";
import {LocalCaptureContext}from "./services/localCapture";
import {PUBLIC_DEMO} from "./services/deploymentPolicy";
import { useInterfaceLanguage, tUi } from "./services/interfaceLanguage";
import {currentStorageEvent,shouldWriteDataset} from './services/storageSync';
import {WordNotesContext} from "./components/WordNotes";
import {reconcileCaptureSnapshot,serialCaptureSync} from "./services/captureSync";
import CompanionNeedCue from "./components/CompanionNeedCue";
import { useQuietTyping } from "./components/useQuietTyping";
import {
  companionSignal,
  type CompanionScene,
} from "./services/companionInteraction";
import {usePetLifeEvidence} from "./services/usePetLifeEvidence";
import { useCompanionInteraction } from "./services/useCompanionInteraction";
import { reportTypingProgress } from "./services/typingGuidance";
import { TYPING_AID_VISIBLE_KEY } from "./services/typingAidGeometry";
import { petStateConfig } from "./services/petStateConfig";
import { localClock } from "./services/notificationPolicy";
import type { SentencePracticeResult } from "./components/SentencePracticeFlow";
import {
  mergeTypingAttempts,
  typingAttemptSchema,
} from "./services/typingEvidence";
import { createRelationship } from "./services/relationshipGrowth";
import { selectCollectionWords } from "./services/collectionBrowsing";
import { contextWasFed, feedingCandidates } from "./services/contextFeeding";
import React, {
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
} from "react";
import { removeCapturedContext } from "./services/contextRemoval";
import { betaExtensionRequest as privateBetaExtensionRequest } from "./services/betaExtension";
import { reviewScheduler } from "./services/reviewScheduler";
import {
  applyCompanionEvent,
  journalCompanionEvents,
  recoverCompanionReviews,
  recoverCompanionWords,
  pendingCompanionEvents,
  JOURNAL_KEY,
} from "./services/companionLedger";
import { SESSION_KEY } from "./services/companionSession";
import {
  errorEvidenceKey,
  migratePetFacts,
  reconcilePetFacts,
  type PetNeed,
} from "./services/petStateEngine";
import {
  AppMode,
  CapturedWord,
  WordAnalysis,
  PetStats,
  PetState,
  Passage,
  ErrorRecord,
  ReviewEvent,
  LearningEvent,
} from "./types";
import RelationshipPreview from "./components/RelationshipPreview";
import Connections from "./components/Connections";
import {
  collapseDuplicateCaptures,
  mergeCaptures,
  readSaved,
  scheduleReview,
  recordContextPractice,
  contextsOf,
} from "./services/learning";
import { warmDictionary } from "./services/dictionary";
import { installProductAnalytics, surfaceForMode, trackProductEvent } from "./services/productAnalytics";
import { errorsFromReview } from "./services/errors";
import { SentenceFeedback } from "./services/geminiService";
import { Backup } from "./services/backup";
import Reader from "./components/Reader";
import { LearningPetAppearance } from "./components/LearningPetStage";
import FeedingDigestion from "./components/FeedingDigestion";
import Archive from "./components/Archive";
import StudioNavigation from "./components/StudioNavigation";
import Exercise from "./components/Exercise";
import PetStatusPanel from "./components/PetStatusPanel";
import VirtualKeyboard, { TypingAidIcon } from "./components/VirtualKeyboard";
import WritingClinic from "./components/WritingClinic";
import CompanionTime from "./components/CompanionTime";
import { LIGHT_REMIX_KEY, LightRemixSession } from "./services/lightRemix";
import { createRemixPracticeEvents } from "./services/remixPractice";
import { stopAllAudio, checkQuotaStatus } from "./services/geminiService";
import {
  learningStateOf,
  markFed,
  markReviewing,
  newLearningEvent,
  projectCompanion,
} from "./services/domain";

const betaExtensionRequest=PUBLIC_DEMO?publicExtensionRequest:privateBetaExtensionRequest;
const INITIAL_PET_STATS: PetStats = {
  level: 1,
  exp: 0,
  nextLevelExp: 200,
  hunger: 50,
  happiness: 80,
  digestion: 0,
  vitality: 100,
  lastFedAt: Date.now(),
  lastInteractionAt: Date.now(),
  lastDetoxAt: 0,
  lastUpdatedAt: Date.now(),
  state: PetState.HAPPY,
  name: "Lexi",
  errorRecords: [],
  focusWords: [], // New focus words list
};

const ProductApp: React.FC<{onRestartTutorial:()=>void}> = ({onRestartTutorial}) => {
  const interfaceLanguage=useInterfaceLanguage();
  useEffect(()=>{if(PUBLIC_DEMO)publicExtensionRequest("language",{language:interfaceLanguage}).catch(()=>{});},[interfaceLanguage]);
  const appearanceRef = useRef<HTMLDivElement>(null);
  useQuietTyping(appearanceRef);
  const captureRevision = useRef(0);
  const deletingCaptures = useRef(new Set<string>());
  usePublicAiAccess(PUBLIC_DEMO);
  const [showConnections, setShowConnections] = useState(false);
  const [storageError, setStorageError] = useState("");
  const [reviewEvents, setReviewEvents] = useState<ReviewEvent[]>(() =>
    recoverCompanionReviews(readSaved("lexipet_reviews", [])),
  );
  const [learningEvents, setLearningEvents] = useState<LearningEvent[]>(() =>
    readSaved("lexipet_events", []),
  );
  const [clock, setClock] = useState(Date.now());
  useEffect(() => {
    warmDictionary();
  }, []);
  useEffect(() => {
    installProductAnalytics();
  }, []);
  const [tutorial, setTutorial] = useState<ReturnType<typeof readTutorial>>(readTutorial);
  useEffect(() => persistTutorial(tutorial), [tutorial]);
  const [mode, setMode] = useState<AppMode>(() => {
    if (new URLSearchParams(location.search).has("companion"))
      return "DAILY_REVIEW";
    return "READER";
  });
  const lastTrackedMode = useRef<string>();
  useEffect(() => {
    if (lastTrackedMode.current === mode) return;
    lastTrackedMode.current = mode;
    const surface = surfaceForMode(mode);
    trackProductEvent("surface_view", { surface });
    if (mode === "FEEDING") trackProductEvent("feeding_start", { surface });
    if (mode === "WRITING_CLINIC") trackProductEvent("writing_clinic_open", { surface });
  }, [mode]);
  const [invitation, setInvitation] = useState<{
    window: "morning" | "evening";
    day: string;
  }>();
  const [petNavigation, setPetNavigation] = useState<{
    tab: "FEEDING" | "DIGESTION";
    key: number;
  }>({ tab: "FEEDING", key: 0 });
  const [petNotificationAllowed, setPetNotificationAllowed] = useState(false);
  const [activePassage, setActivePassage] = useState<Passage | null>(null);
  const [readerPassage,setReaderPassage]=useState<Passage>();
  const reopenReader=(p:Passage)=>{setReaderPassage(p);setForageTab("read");handleSetMode("READER");};
  const [clinicReference,setClinicReference]=useState<Passage>();
  const [studioSentence, setStudioSentence] = useState("");
  const [forageTab, setForageTab] = useState<"read" | "saved">("read");
  const [materialsReturn, setMaterialsReturn] = useState<
    "READER" | "DAILY_REVIEW"
  >("READER");
  const [companionSection, setCompanionSection] = useState<
    "review" | "library"
  >("review");
  const [exerciseTarget, setExerciseTarget] = useState<CapturedWord | null>(
    null,
  );
  const [keyboardAvailable, setKeyboardAvailable] = useState(false);
  const [keyboardRestoreRequest, setKeyboardRestoreRequest] = useState(0);
  const [collectionFeedingIds, setCollectionFeedingIds] = useState<string[]>([]);
  const [collectionFeedingDone, setCollectionFeedingDone] = useState<string[]>([]);
  const [collectionNotice, setCollectionNotice] = useState("");
  const [feedingScene, setFeedingScene] = useState<"feeding" | "digestion">(
    "feeding",
  );
  const [keyboardEnabled, setKeyboardEnabled] = useState(() => {
    try {
      return localStorage.getItem(TYPING_AID_VISIBLE_KEY) !== "false";
    } catch {
      return true;
    }
  });
  const setKeyboardPreference = (value: boolean) => {
    setKeyboardEnabled(value);
    try {
      localStorage.setItem(TYPING_AID_VISIBLE_KEY, String(value));
    } catch {}
  };
  const lastPatReward = useRef(-Infinity);
  const [isQuotaLimited, setIsQuotaLimited] = useState(false);

  const [sessionErrors, setSessionErrors] = useState<ErrorRecord[]>([]);

  const [exerciseInitialTab, setExerciseInitialTab] = useState<
    "WORD" | "SENTENCE" | "MUSCLE_MEMORY" | "RECALL"
  >("WORD");

  const [passages, setPassages] = useState<Passage[]>(() => {
    return readSaved("lexipet_passages", []);
  });
  const [capturedWords, setCapturedWords] = useState<CapturedWord[]>(() => {
    return recoverCompanionWords(
      collapseDuplicateCaptures(readSaved<CapturedWord[]>("lexipet_words", [])),
    );
  });
  const [petStats, setPetStats] = useState<PetStats>(() => {
    const stored = {
      ...INITIAL_PET_STATS,
      ...readSaved("lexipet_stats", INITIAL_PET_STATS),
    };
    const fresh = !localStorage.getItem("lexipet_stats") && !capturedWords.length && !learningEvents.length && !reviewEvents.length;
    const facts = migratePetFacts(
        stored,
        learningEvents,
        Date.now(),
        capturedWords,
      );
    return {...stored, petFacts: fresh ? {...facts,relationship:createRelationship(Date.now(),Intl.DateTimeFormat().resolvedOptions().timeZone)} : facts};
  });
  useEffect(() => {
    setPetStats((previous) => {
      const next = reconcilePetFacts(
        previous,
        capturedWords,
        learningEvents,
        reviewEvents,
        Date.now(),
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
      return next === previous.petFacts ||
        JSON.stringify(next) === JSON.stringify(previous.petFacts)
        ? previous
        : { ...previous, petFacts: next };
    });
  }, [capturedWords, learningEvents, reviewEvents]);

  useEffect(() => {
    reportTypingProgress("", { answerVisibility: "hidden", inputMode: "free" });
    stopAllAudio();
    setIsQuotaLimited(checkQuotaStatus());

    if (mode === "READER" || mode === "ARCHIVE" || mode === "SETTINGS") {
      setKeyboardAvailable(false);
    } else {
      setKeyboardAvailable(true);
    }

    if (mode === "FEEDING" && !activePassage && sessionErrors.length > 0) {
      // Optional: clear session errors here if needed
    }
  }, [mode]);

  const handleSetMode = (newMode: AppMode) => {
    if (newMode === "FEEDING" && mode !== "FEEDING") {
      setSessionErrors([]);
      // Ordinary navigation retains the original default Feeding tab.
      setPetNavigation((current) => ({ tab: "FEEDING", key: current.key + 1 }));
    }
    if(newMode==="WRITING_CLINIC")setClinicReference(undefined);
    setMode(newMode);
  };

  const receivedStorage = useRef(new Map<string,string>());
  const saveData = (key: string, value: unknown) => {
    try {
      const serialized=JSON.stringify(value);
      const received=receivedStorage.current.get(key);
      receivedStorage.current.delete(key);
      if(shouldWriteDataset(serialized,localStorage.getItem(key),received))localStorage.setItem(key,serialized);
    } catch {
      setStorageError(tUi(PUBLIC_DEMO
        ? "Browser storage is full. This change may not be saved."
        : "Browser storage is full. This change may not be saved. Export a backup first."));
    }
  };
  // Each dataset is written only when it changes. Idle pet ticks cannot overwrite words.
  useEffect(() => {
    saveData("lexipet_passages", passages);
  }, [passages]);
  useEffect(() => {
    saveData("lexipet_words", capturedWords);
  }, [capturedWords]);
  useEffect(() => {
    saveData("lexipet_stats", petStats);
  }, [petStats]);
  useEffect(() => {
    saveData("lexipet_reviews", reviewEvents);
  }, [reviewEvents]);
  useEffect(() => {
    saveData("lexipet_events", learningEvents);
  }, [learningEvents]);
  useEffect(() => {
    const sync = (event: StorageEvent) => {
      if (!event.key || !event.newValue || !currentStorageEvent(event.newValue,localStorage.getItem(event.key))) return;
      if(!["lexipet_words","lexipet_passages","lexipet_reviews","lexipet_events","lexipet_stats"].includes(event.key))return;
      receivedStorage.current.set(event.key,event.newValue);
      try {
        const value = JSON.parse(event.newValue);
        if (event.key === "lexipet_words" && Array.isArray(value)) {
          if(PUBLIC_DEMO)captureRevision.current++;
          setCapturedWords(value);
        }
        if (event.key === "lexipet_passages" && Array.isArray(value))
          setPassages(value);
        if (event.key === "lexipet_reviews" && Array.isArray(value))
          setReviewEvents(value);
        if (event.key === "lexipet_events" && Array.isArray(value))
          setLearningEvents(value);
        if (
          event.key === "lexipet_stats" &&
          value &&
          typeof value.exp === "number"
        )
          setPetStats({ ...INITIAL_PET_STATS, ...value });
      } catch {
        /* Ignore invalid external updates; the current state remains intact. */
      }
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {

    const privateBeta = PUBLIC_DEMO || import.meta.env.VITE_PRIVATE_BETA === "1";
    let lastBetaSnapshot = "";
    let lastBetaRevision = -1;
    let lastLocalSnapshot = "";
    let lastLocalRevision = -1;
    let stopped = false;
    const captureSync = serialCaptureSync(async () => {
      const revision = captureRevision.current;
      try {
        const response = privateBeta
          ? undefined
          : await fetch("/api/extension/captures", {
              cache: "no-store",
            });
        if (response && !response.ok) return;
        const payload = (
          privateBeta
            ? await betaExtensionRequest("captures")
            : await response!.json()
        ) as {
          captures?: Array<{
            id: string;
            word: string;
            originalForm?: string;
            definition: string;
            phonetic: string;
            contextSentence: string;
            notes?: string;
            wordNotes?:string; wordNotesUpdatedAt?:number;
            sourceKind?: CapturedWord["sourceKind"];
            sourceTitle: string;
            sourceUrl: string;
            capturedAt: number;
            updatedAt?: number;
            firstCollectedAt?: number;
            lastEncounteredAt?: number;
            encounterCount?: number;
            active: boolean;
            analysis?: WordAnalysis;
          }>;
        };
        if (
          stopped ||
          revision !== captureRevision.current ||
          !Array.isArray(payload.captures)
        )
          return;
        const previousCaptureSnapshot = privateBeta ? lastBetaSnapshot : lastLocalSnapshot;
        const previousActiveCaptures = previousCaptureSnapshot
          ? new Set((JSON.parse(previousCaptureSnapshot) as typeof payload.captures).filter(capture => capture.active).map(capture => capture.id))
          : undefined;
        if (privateBeta) {
          const snapshot = JSON.stringify(payload.captures);
          if (snapshot === lastBetaSnapshot && (!PUBLIC_DEMO || revision===lastBetaRevision)) return;
          lastBetaSnapshot = snapshot;
          lastBetaRevision = revision;
        } else {
          const snapshot = JSON.stringify(payload.captures);
          if (snapshot === lastLocalSnapshot && revision === lastLocalRevision)
            return;
          lastLocalSnapshot = snapshot;
          lastLocalRevision = revision;
        }
        setCapturedWords(previous => reconcileCaptureSnapshot(previous, payload.captures!, deletingCaptures.current));
        if (previousActiveCaptures) {
          const saved = payload.captures.find(capture => capture.active && !previousActiveCaptures.has(capture.id));
          if (saved) companionSignal({ type: "capture", id: "extension:" + saved.id + ":" + (saved.lastEncounteredAt || saved.capturedAt) });
        }
      } catch {
        // The web app remains usable when the local extension bridge is unavailable.
      }
    });
    const syncExtensionCaptures = captureSync.request;
    syncExtensionCaptures();
    const timer = window.setInterval(syncExtensionCaptures, 4000);
    window.addEventListener("focus", syncExtensionCaptures);
    const extensionChanged = (event: MessageEvent) => {
      if (
        privateBeta &&
        event.source === window &&
        event.origin === location.origin &&
        event.data?.source === (PUBLIC_DEMO?"lexipet-public-extension-v2":"lexipet-beta-extension") &&
        event.data.changed === true
      )
        void syncExtensionCaptures();
    };
    if (privateBeta) window.addEventListener("message", extensionChanged);
    window.addEventListener("lexipet-public-connected",syncExtensionCaptures);
    return () => {
      window.removeEventListener("lexipet-public-connected",syncExtensionCaptures);
      stopped = true;
      captureSync.stop();
      window.clearInterval(timer);
      window.removeEventListener("focus", syncExtensionCaptures);
      window.removeEventListener("message", extensionChanged);
    };
  }, []);

  const handleImport = (incoming: CapturedWord[]) =>
    setCapturedWords((prev) => mergeCaptures(prev, incoming).words);
  const handleCompanionBatch = (incoming: ReviewEvent[]) => {
    const events = incoming.filter(
      (event) => !recordedCompanion.current.has(event.id),
    );
    if (!events.length) return;
    companionSignal({
      type: "review_completed",
      id: events.map((event) => event.id).join("|"),
    });
    journalCompanionEvents(events);
    events.forEach((event) => recordedCompanion.current.add(event.id));
    setReviewEvents((previous) => [
      ...previous,
      ...events.filter(
        (event) => !previous.some((item) => item.id === event.id),
      ),
    ]);
    setCapturedWords((previous) =>
      events.reduce(
        (words, event) => words.map((word) => applyCompanionEvent(word, event)),
        previous,
      ),
    );
    setLearningEvents((previous) => [
      ...previous,
      ...events.map((event) => ({
        id: `learning:${event.id}`,
        type:
          event.recallEvidence!.outcome === "unreviewed"
            ? ("PRACTICE_COMPLETED" as const)
            : ("REVIEWED" as const),
        timestamp: event.timestamp,
        wordId: event.wordId,
        sessionId: event.recallEvidence!.sessionId,
        metadata: {
          outcome: event.recallEvidence!.outcome,
          source: event.recallEvidence!.source,
        },
      })),
    ]);
    if (
      events.some((event) => event.recallEvidence!.outcome !== "unreviewed")
    ) {
      setInvitation(undefined);
      fetch("/api/extension/companion/activity", { method: "POST" }).catch(
        () => {},
      );
    }
  };
  const recordedPracticeIds = useRef(new Set(reviewEvents.map(event => event.id)));
  recordedPracticeIds.current = new Set(reviewEvents.map(event => event.id));
  const handleRecordReview = (event: ReviewEvent) => {
    if (event.recallEvidence) {
      handleCompanionBatch([event]);
      return;
    }
    if (recordedPracticeIds.current.has(event.id)) return;
    recordedPracticeIds.current.add(event.id);
    companionSignal({ type: "practice_completed", id: event.id });
    setReviewEvents((prev) => [...prev, event]);
    setCapturedWords((prev) =>
      prev.map((word) =>
        word.id === event.wordId
          ? event.outcome === "practice"
            ? recordContextPractice(word, event.contextId, event.timestamp)
            : markReviewing(
                scheduleReview(
                  recordContextPractice(word, event.contextId, event.timestamp),
                  event,
                ),
              )
          : word,
      ),
    );
    setLearningEvents((prev) => [
      ...prev,
      newLearningEvent(
        event.outcome === "practice" ? "PRACTICE_COMPLETED" : "REVIEWED",
        event.timestamp,
        {
          wordId: event.wordId,
          metadata: {
            outcome: event.outcome,
            mode: event.mode,
            contextId: event.contextId || "",
          },
        },
      ),
    ]);
    if (exerciseTarget && event.outcome !== "forgotten") {
      const keys = petStats.errorRecords
        .filter(
          (error) =>
            error.wordId === event.wordId ||
            error.targetWord.toLowerCase() ===
              exerciseTarget.word.toLowerCase(),
        )
        .map(errorEvidenceKey);
      if (keys.length)
        setLearningEvents((previous) => [
          ...previous,
          newLearningEvent("PRACTICE_COMPLETED", event.timestamp, {
            metadata: { source: "digestion", errorKeys: JSON.stringify(keys) },
          }),
        ]);
    }
  };
  const handleBackup = () => {
    const content = JSON.stringify(
      {
        version: 2,
        exportedAt: new Date().toISOString(),
        words: capturedWords,
        passages,
        petStats,
        reviewEvents,
        learningEvents,
      },
      null,
      2,
    );
    const url = URL.createObjectURL(
      new Blob([content], { type: "application/json" }),
    );
    const link = document.createElement("a");
    link.href = url;
    link.download =
      "LexiPet-backup-" + new Date().toISOString().slice(0, 10) + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const handleRestore = (backup: Backup) => {
    if (import.meta.env.VITE_PRIVATE_BETA !== "1") captureRevision.current++;
    localStorage.removeItem(LIGHT_REMIX_KEY);
    localStorage.removeItem(SESSION_KEY);
    localStorage.removeItem(JOURNAL_KEY);
    recordedCompanion.current = new Set(
      backup.reviewEvents.map((event) => event.id),
    );
    setCapturedWords(backup.words);
    setPassages(backup.passages);
    setPetStats(backup.petStats);
    setReviewEvents(backup.reviewEvents);
    setLearningEvents(backup.learningEvents || []);
    setExerciseTarget(null);
    setActivePassage(null);
  };

  // Time changes the displayed companion state, but no longer writes decaying
  // numbers to storage every 30 seconds.
  useEffect(() => {
    const timer = setInterval(() => {
      setClock(Date.now());
      setIsQuotaLimited(checkQuotaStatus());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  const handleCapture = useCallback((word: CapturedWord) => {
    companionSignal({ type: "capture", id: word.id });
    const captured = { ...word, learningState: "foraged" as const };
    setCapturedWords((prev) => {
      const result = mergeCaptures(prev, [captured]);
      if (result.added > 0) {
        trackProductEvent("forage_capture", { surface: "forage", feature: captured.source || "reader" });
        setLearningEvents((events) => [
          ...events,
          newLearningEvent("CAPTURED", captured.capturedAt || Date.now(), {
            wordId: captured.id,
            metadata: { source: captured.source || "reader" },
          }),
        ]);
      }
      return result.words;
    });
  }, []);

  const handleSavePassage = useCallback((title:string,content:string):Passage=>{
    const saved=passages.find(p=>p.content.trim()===content.trim());if(saved)return saved;
    const passage:Passage={id:crypto.randomUUID(),title,content,createdAt:Date.now()};setPassages(prev=>[passage,...prev]);trackProductEvent("learning_save",{surface:"forage",feature:"passage"});return passage;
  },[passages]);
  const openFeast=(p:Passage)=>{setActivePassage(p);handleSetMode("FEEDING");};
  const openPassageWriting=(p:Passage)=>{setClinicReference(p);setMode("WRITING_CLINIC");};
  const saveFeast=(progress:import("./services/grandFeast").FeastProgress)=>{
    if(!activePassage)return;
    setPassages(previous=>{const next=previous.map(p=>p.id===activePassage.id?{...p,feastProgress:progress}:p);saveData("lexipet_passages",next);return next;});
  };

  const handleTypingError = useCallback((error: ErrorRecord) => {
    setSessionErrors((prev) => [...prev, error]);

    setPetStats((prev) => {
      const errorCountForWord =
        prev.errorRecords.filter((e) => e.targetWord === error.targetWord)
          .length + 1;
      const isChronic = errorCountForWord > 3;

      // Auto-add to Focus Words if chronic > 3 and not already in list
      let newFocusWords = prev.focusWords || [];
      if (isChronic && !newFocusWords.includes(error.targetWord)) {
        newFocusWords = [...newFocusWords, error.targetWord];
      }

      const vitalityPenalty = isChronic ? 2 : 0.1;

      return {
        ...prev,
        errorRecords: [error, ...prev.errorRecords],
        vitality: prev.vitality, // Typing slips are practice signals, not health penalties.
        focusWords: newFocusWords,
      };
    });
  }, []);

  useEffect(() => {
    const receive = (e: Event) => {
      const parsed = typingAttemptSchema
        .array()
        .safeParse((e as CustomEvent).detail);
      if (parsed.success)
        setPetStats((previous) => ({
          ...previous,
          typingAttempts: mergeTypingAttempts(
            previous.typingAttempts || [],
            parsed.data,
          ),
        }));
    };
    window.addEventListener("lexipet-typing-evidence", receive);
    return () => window.removeEventListener("lexipet-typing-evidence", receive);
  }, []);

  const handleLearningErrors = useCallback((errors: ErrorRecord[]) => {
    if (!errors.length) return;
    setPetStats((prev) => ({
      ...prev,
      errorRecords: [...errors, ...prev.errorRecords],
    }));
  }, []);

  const handleFinishReview = useCallback(
    (
      wordIds: string[],
      isFeast: boolean = false,
      contextId?: string,
      contextIds?: Record<string, string>,
    ) => {
      const completedAt = Date.now();
      trackProductEvent("companion_review", { surface: "companion", feature: isFeast ? "feast" : "review" });
      const sentenceKey = JSON.stringify(
        wordIds.map((id) => [id, contextIds?.[id] || contextId || ""]).sort(),
      );
      const collectedCount = capturedWords.filter((w) =>
        contextsOf(w).some((c) => completedAt - c.collectedAt <= 86400000),
      ).length;
      setCapturedWords((prev) =>
        prev.map((w) =>
          wordIds.includes(w.id)
            ? markFed(
                recordContextPractice(
                  {
                    ...w,
                    contexts: contextsOf(w).map((c) =>
                      c.id === (contextIds?.[w.id] || contextId)
                        ? { ...c, fedAt: c.fedAt || (contextWasFed(w,c,learningEvents) ? w.fedAt || w.reviewedAt : undefined) || completedAt }
                        : c,
                    ),
                  },
                  contextIds?.[w.id] || contextId,
                  completedAt,
                ),
                completedAt,
              )
            : w,
        ),
      );
      setLearningEvents((events) => [
        ...events,
        ...wordIds.filter(wordId => {
          const word = capturedWords.find(w=>w.id===wordId);
          const context = word && contextsOf(word).find(c=>c.id===(contextIds?.[wordId] || contextId));
          return !!word && (!context || !contextWasFed(word, context, events));
        }).map((wordId) =>
          newLearningEvent("FED", completedAt, {
            wordId,
            sessionId: "feeding:" + sentenceKey,
            metadata: {
              feedingVersion: 2,
              sentenceKey,
              collectedCount,
              sessionType: isFeast ? "feast" : "feeding",
              contextId: contextIds?.[wordId] || contextId || "",
            },
          }),
        ),
      ]);
    },
    [capturedWords],
  );

  const handleDeleteContext = async (
    wordId: string,
    contextId: string,
    deleteRecordWhenEmpty = false,
  ) => {
    const word = capturedWords.find((item) => item.id === wordId);
    const context =
      word && contextsOf(word).find((item) => item.id === contextId);
    if (!context) return;
    const externalId = context.externalId;
    if (externalId && deletingCaptures.current.has(externalId)) return;
    captureRevision.current++;
    if (externalId) deletingCaptures.current.add(externalId);
    try {
      if (externalId) {
        if (PUBLIC_DEMO) {
          if (await publicExtensionHasCapture(externalId))
            await publicExtensionRequest("remove", { id: externalId });
        } else if (import.meta.env.VITE_PRIVATE_BETA === "1")
          await betaExtensionRequest("remove", { id: externalId });
        else {
          const response = await fetch(
            `/api/extension/captures/${encodeURIComponent(externalId)}`,
            { method: "DELETE" },
          );
          if (!response.ok) throw new Error(tUi("Context deletion failed"));
        }
      }
      setCapturedWords((previous) =>
        previous.flatMap((item) => {
          if (item.id !== wordId) return [item];
          const remaining = removeCapturedContext(item, contextId, {
            deleteRecordWhenEmpty,
          });
          return remaining ? [remaining] : [];
        }),
      );
    } finally {
      captureRevision.current++;
      if (externalId) deletingCaptures.current.delete(externalId);
    }
  };

  const handleDeleteCollectionContext = (wordId: string, contextId: string) =>
    handleDeleteContext(wordId, contextId, true);

  const wordsForNotes=useRef(capturedWords); wordsForNotes.current=capturedWords;
  const handleSaveWordNotes=async(wordId:string,note:string,remove:boolean)=>{
    if(!remove&&!note.trim())throw Error(tUi("An empty input will not replace your note. Use Delete note."));
    trackProductEvent("learning_save", { surface: "forage", feature: "word-note" });
    const selected=wordsForNotes.current.find(w=>w.id===wordId);
    if(!selected)throw Error(tUi("This word is no longer in your collections."));
    captureRevision.current++;
    let updatedAt=Date.now();
    if(PUBLIC_DEMO && contextsOf(selected).some(c=>c.externalId)){const result=await publicExtensionRequest<{updatedAt:number}>("notes",{word:selected.word,notes:remove?"":note});updatedAt=result.updatedAt;}
    if(!PUBLIC_DEMO && (selected.source==="extension" || contextsOf(selected).some(c=>c.externalId))){
      const response=await fetch(`/api/extension/words/${encodeURIComponent(selected.word)}/notes`,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({notes:remove?"":note,remove})});
      const payload=await response.json();if(!response.ok)throw Error(payload.error||tUi("Note was not saved. Your input is kept."));updatedAt=payload.updatedAt;
    }
    const next=wordsForNotes.current.map(w=>w.id===wordId?{...w,notes:remove?"":note,notesUpdatedAt:updatedAt}:w);
    localStorage.setItem("lexipet_words",JSON.stringify(next));
    captureRevision.current++;wordsForNotes.current=next;setCapturedWords(next);
  };
  const handleSaveInsight = (
    wordId: string,
    contextId: string | undefined,
    analysis: WordAnalysis,
  ) => {
    trackProductEvent("learning_save", { surface: "forage", feature: "insight" });
    const selected = capturedWords
      .find((word) => word.id === wordId)
      ?.contexts?.find((context) => context.id === contextId);
    setCapturedWords((words) =>
      words.map((word) =>
        word.id === wordId
          ? {
              ...word,
              analysis:
                word.contextSentence === analysis.exampleSentence
                  ? analysis
                  : word.analysis,
              contexts: word.contexts?.map((context) =>
                context.id === contextId ? { ...context, analysis } : context,
              ),
            }
          : word,
      ),
    );
    if (selected?.externalId) {
      const sync =
        PUBLIC_DEMO
          ? publicExtensionHasCapture(selected.externalId).then((exists) =>
              exists
                ? publicExtensionRequest("analysis", {
                    id: selected.externalId,
                    analysis,
                  })
                : undefined,
            )
          : import.meta.env.VITE_PRIVATE_BETA === "1"
          ? betaExtensionRequest("analysis", {
              id: selected.externalId,
              analysis,
            })
          : fetch(
              `/api/extension/captures/${encodeURIComponent(selected.externalId)}/analysis`,
              {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(analysis),
              },
            );
      sync
        .then((response) => {
          if (response instanceof Response && !response.ok)
            throw new Error("sync");
        })
        .catch(() => {
          if (!PUBLIC_DEMO)
            setStorageError(
              tUi("Insight saved in this browser. Extension sync failed; reopen Insight to retry."),
            );
        });
    }
  };
  const startCollectionFeeding = (ids: string[]) => {
    const {ready, missing} = selectCollectionWords(capturedWords, ids);
    if (missing.length) {
      setCollectionNotice("Add a context before Feeding: " + missing.map(w=>w.word).join(", ") + tUi(". Your selection is kept; no words were silently skipped."));
      return;
    }
    setCollectionNotice(""); setCollectionFeedingDone([]); setCollectionFeedingIds(ready.map(w=>w.id));
    setActivePassage(null); setFeedingScene("feeding"); handleSetMode("FEEDING");
  };
  const handleCompleteFeeding = (
    ids: string[],
    contexts: Record<string, string>,
    rewrite: string,
    feedback?: SentenceFeedback,
    details?: SentencePracticeResult,
  ) => {
    trackProductEvent("practice_complete", { surface: "feeding", feature: "feeding" });
    companionSignal({
      type: "feeding_completed",
      id: `feeding:${ids.join("|")}:${Object.values(contexts).join("|")}`,
      moreAvailable: capturedWords.some(
        (word) => learningStateOf(word) === "foraged" && !ids.includes(word.id),
      ),
    });
    handleFinishReview(ids, false, undefined, contexts);
    const done = [...new Set([...collectionFeedingDone, ...ids.map(id=>id+":"+contexts[id])])];
    setCollectionFeedingDone(done);
    setCollectionFeedingIds(previous => previous.filter(id => capturedWords.find(w=>w.id===id)?.contexts?.some(c=>c.sentence.trim() && !done.includes(id+":"+c.id))));
    const timestamp = Date.now();
    const events: ReviewEvent[] = ids.map((wordId, index) => {
      const word = capturedWords.find((word) => word.id === wordId)!;
      return {
        id: details?.practiceId
          ? "feeding:" + details.practiceId + ":" + wordId
          : crypto.randomUUID(),
        wordId,
        sentenceEvidence:
          index === 0 && details
            ? {
                referenceViews: details.referenceViews,
                typedSentence: details.typedSentence,
                sentenceTypingCompleted: details.sentenceTypingCompleted,
                visibleAnchors: details.anchors,
                hintedWordIds: details.hintedWordIds,
              }
            : undefined,
        contextId: contexts[wordId],
        contextSentence:
          word.contexts?.find((context) => context.id === contexts[wordId])
            ?.sentence || word.contextSentence,
        mode: "rewrite",
        outcome: "practice",
        answer: rewrite,
        timestamp,
        grammarCorrection: feedback?.grammarCorrection,
        meaningPreserved: feedback?.meaningPreserved,
        rewriteFeedback: index === 0 ? feedback : undefined,
      };
    });
    setReviewEvents((previous) => [...previous, ...events]);
    setLearningEvents((previous) => [
      ...previous,
      ...events.map((event) =>
        newLearningEvent("PRACTICE_COMPLETED", timestamp, {
          wordId: event.wordId,
          metadata: {
            mode: "feeding-rewrite",
            contextId: event.contextId || "",
          },
        }),
      ),
    ]);
    if (feedback && events[0])
      handleLearningErrors(
        errorsFromReview(
          events[0],
          capturedWords.find((word) => word.id === ids[0])!.word,
        ),
      );
  };

  const handleExerciseComplete = useCallback(
    (_recoveredDigestion: number = 15, errorKeys: string[] = []) => {
      trackProductEvent("practice_complete", { surface: "exercise", feature: "exercise" });
      if (errorKeys.length) companionSignal({ type: "digestion_completed" });
      if (errorKeys.length)
        setLearningEvents((previous) => [
          ...previous,
          newLearningEvent("PRACTICE_COMPLETED", Date.now(), {
            metadata: {
              source: "digestion",
              errorKeys: JSON.stringify(errorKeys),
            },
          }),
        ]);
      setExerciseTarget(null);
    },
    [],
  );

  const handleCompanionReward = useCallback(() => {
    // Saved recall evidence is the sole pet reward source, including Remix.
  }, []);

  const unreviewedWords = useMemo(
    () => feedingCandidates(capturedWords, learningEvents, clock),
    [capturedWords, learningEvents, clock],
  );
  const reviewedWords = useMemo(
    () => capturedWords.filter((w) => learningStateOf(w) !== "foraged"),
    [capturedWords],
  );
  const companion = useMemo(
    () =>
      projectCompanion(petStats, capturedWords, clock, {
        events: learningEvents,
        reviews: reviewEvents,
        notificationAllowed: petNotificationAllowed,
      }),
    [
      petStats,
      capturedWords,
      clock,
      learningEvents,
      reviewEvents,
      petNotificationAllowed,
    ],
  );
  const companionScene: CompanionScene = showConnections || mode === "SETTINGS"
    ? "settings"
    : mode === "READER"
      ? "forage"
      : mode === "ARCHIVE"
        ? "archive"
        : mode === "WRITING_CLINIC"
          ? "clinic"
          : mode === "DAILY_REVIEW"
            ? "companion"
            : mode === "EXERCISE"
              ? "practice"
              : feedingScene;
  useCompanionInteraction(companionScene, companion.petState);
  usePetLifeEvidence(capturedWords,reviewEvents,companion.stats,passages,companion.petState,learningEvents);
  const patCompanion = () => {
    companionSignal({ type: "pat" });
    const at = Date.now(),
      day = localClock(
        at,
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      ).day;
    const earned = petStats.petFacts?.dailyPatBond[day] || 0;
    if (
      at - lastPatReward.current < 20000 ||
      earned >= petStateConfig.bond.patDailyCap
    )
      return;
    lastPatReward.current = at;
    setLearningEvents((previous) => [
      ...previous,
      newLearningEvent("PET_INTERACTED", at),
    ]);
  };
  const recordedCompanion = useRef(
    new Set(reviewEvents.map((event) => event.id)),
  );
  const contentReady = useMemo(
    () => reviewScheduler.getDueItems(capturedWords, clock).length > 0,
    [capturedWords, clock],
  );
  useEffect(() => {
    const pending = pendingCompanionEvents();
    if (!pending.length) return;
    try {
      const savedWords = readSaved<CapturedWord[]>("lexipet_words", []);
      const savedEvents = readSaved<ReviewEvent[]>("lexipet_reviews", []);
      const remaining = pending.filter(
        (event) =>
          !savedEvents.some((item) => item.id === event.id) ||
          (event.recallEvidence?.outcome !== "unreviewed" &&
            savedWords.some((word) => word.id === event.wordId) &&
            !savedWords
              .find((word) => word.id === event.wordId)
              ?.scheduler?.appliedEventIds.includes(event.id)),
      );
      localStorage.setItem(JOURNAL_KEY, JSON.stringify(remaining));
    } catch {}
  }, [capturedWords, reviewEvents]);
  useEffect(() => {
    let stopped = false;
    const sync = async () => {
      try {
        const items = capturedWords
          .filter(
            (word) =>
              (word.learningState === "fed" ||
                word.learningState === "reviewing" ||
                (!word.learningState && word.isReviewed)) &&
              contextsOf(word).some((context) => context.sentence.trim()),
          )
          .map((word) => ({
            id: word.id,
            dueAt: reviewScheduler.getNextReview(word),
          }));
        const syncResponse = await fetch("/api/extension/companion/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            items,
            timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            lastFeedingAt:
              Math.max(
                learningEvents.reduce(
                  (latest, event) =>
                    event.type === "FED"
                      ? Math.max(latest, event.timestamp)
                      : latest,
                  0,
                ),
                capturedWords.reduce(
                  (latest, word) => Math.max(latest, word.fedAt || 0),
                  0,
                ),
              ) || undefined,
            lastActivityAt:
              reviewEvents.reduce(
                (latest, event) =>
                  event.recallEvidence &&
                  event.recallEvidence.outcome !== "unreviewed"
                    ? Math.max(latest, event.timestamp)
                    : latest,
                0,
              ) || undefined,
          }),
        });
        const policy = await syncResponse.json();
        if (!stopped) {
          setPetNotificationAllowed(policy.notificationAllowed === true);
          setInvitation((current) =>
            current &&
            (!policy.contentReady ||
              policy.state?.activity ||
              policy.state?.fedToday ||
              current.day !== policy.state?.day ||
              current.window !== policy.window)
              ? undefined
              : current,
          );
        }
        if (
          stopped ||
          mode === "DAILY_REVIEW" ||
          !policy.notificationAllowed ||
          mode === "FEEDING" ||
          mode === "EXERCISE" ||
          mode === "WRITING_CLINIC" ||
          document.visibilityState !== "visible"
        )
          return;
        const response = await fetch("/api/extension/companion/claim", {
          method: "POST",
        });
        const status = await response.json();
        if (!stopped)
          setPetNotificationAllowed(
            !status.claimed && status.notificationAllowed === true,
          );
        // A committed shared claim must survive a data-sync effect restart.
        // The cue stays in the sidebar and is hidden while practice is active.
        if (status.claimed)
          setInvitation({ window: status.window, day: status.state.day });
      } catch {
        /* An unavailable notification channel never interrupts practice. */
      }
    };
    sync();
    const timer = window.setInterval(sync, 60000);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [capturedWords, mode, reviewEvents, learningEvents]);

  const openPetNeed = (need: PetNeed) => {
    setActivePassage(null);
    if (need === "companion") {
      setInvitation(undefined);
      handleSetMode("DAILY_REVIEW");
    } else if (need === "feeding" || need === "digestion") {
      handleSetMode("FEEDING");
      setPetNavigation((current) => ({
        tab: need === "feeding" ? "FEEDING" : "DIGESTION",
        key: current.key + 1,
      }));
    }
  };
  const primaryNeed = companion.petState.primaryNeed;
  const openStudio = (
    sentence?: string,
    word?: CapturedWord,
    kind: "WORD" | "SENTENCE" | "RECALL" = "RECALL",
  ) => {
    trackProductEvent("studio_open", { surface: "studio", feature: kind });
    // Keep the saved context identity; never invent a replacement Context ID.
    setExerciseTarget(word ? {...word, contextSentence: sentence || word.contextSentence} : null);
    setStudioSentence(sentence || "");
    handleSetMode("EXERCISE");
    setExerciseInitialTab(kind);
  };

  const visualScene =
    mode === "SETTINGS" ? "Settings" : mode === "FEEDING"
      ? feedingScene === "digestion"
        ? "Digestion"
        : "Feeding"
      : mode === "DAILY_REVIEW"
        ? "Companion Time"
        : mode === "EXERCISE" || mode === "WRITING_CLINIC"
          ? "Studio"
          : "Forage";

  return (
    <LocalCaptureContext.Provider value={PUBLIC_DEMO?handleCapture:null}><WordNotesContext.Provider value={{words:capturedWords,save:handleSaveWordNotes}}>
    <LearningPetAppearance.Provider value={{name:petStats.name,state:companion.petState,pat:patCompanion}}><div
      ref={appearanceRef}
      data-ui-scene={visualScene}
      className="min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-900"
    >
      {isQuotaLimited && (
        <div className="fixed top-0 left-0 w-full bg-red-600 text-white py-1.5 px-4 z-[100] text-[10px] font-black uppercase tracking-[0.2em] text-center shadow-lg">
          <i className="fas fa-exclamation-circle mr-2"></i> {tUi("Metabolic Link Saturated (Quota Exhausted) - Limited Insight Functions Enabled")} </div>
      )}


      <div className="app-sidebar w-full md:w-80 bg-white border-b md:border-r border-slate-200 p-6 flex flex-col gap-6 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg">
            <i className="fas fa-paw text-xl"></i>
          </div>
          <h1 className="text-2xl font-bold text-indigo-900 tracking-tight">
            LexiPet
          </h1>
        </div>

        <div className="companion-anchor">
          <PetStatusPanel
            stats={companion.stats}
            petState={companion.petState}
            onNeed={openPetNeed}
            onPat={patCompanion}
          />
          <CompanionNeedCue
            name={petStats.name}
            primaryNeed={primaryNeed}
            contentReady={contentReady}
            onNeed={(need) => {
              if (need === "companion") setInvitation(undefined);
              openPetNeed(need);
            }}
            invitation={
              contentReady &&
              invitation &&
              ![
                "FEEDING",
                "EXERCISE",
                "WRITING_CLINIC",
                "DAILY_REVIEW",
              ].includes(mode)
                ? invitation.window
                : undefined
            }
            onLater={() => setInvitation(undefined)}
          />
        </div>

        <MainNavigation mode={mode} feedingScene={feedingScene} primaryNeed={primaryNeed} unreviewedCount={unreviewedWords.length} contentReady={contentReady} onNavigate={{
          forage:()=>{handleSetMode("READER");setActivePassage(null);},
          feeding:()=>{openPetNeed("feeding");setExerciseInitialTab("WORD");},
          digestion:()=>openPetNeed("digestion"),
          companion:()=>{setCompanionSection("review");handleSetMode("DAILY_REVIEW");setActivePassage(null);},
          studio:()=>{setStudioSentence("");handleSetMode("EXERCISE");setActivePassage(null);setExerciseInitialTab("WORD");},
        }}/>
        <nav aria-label={tUi("Tools")} className="sidebar-tools"><button type="button" aria-current={mode==="SETTINGS"?"page":undefined} onClick={()=>handleSetMode("SETTINGS")}><i className="fas fa-gear" aria-hidden="true"/> {tUi("Settings")}</button></nav>
      </div>

      {showConnections && (
        <Connections
          relationshipPreview={!petStats.petFacts?.relationship ? <RelationshipPreview words={capturedWords} events={learningEvents} reviews={reviewEvents} /> : undefined}
          words={capturedWords}
          onImport={handleImport}
          onClose={() => setShowConnections(false)}
          onBackup={handleBackup}
          onRestore={handleRestore}
        />
      )}
      <main
        className={`flex-1 overflow-y-auto p-4 md:p-8 transition-all ${isQuotaLimited ? "pt-12 md:pt-14" : ""}`}
      >
        {storageError && (
          <p
            role="alert"
            className="bg-red-50 text-red-700 p-4 rounded-xl mb-4"
          >
            {tUi(storageError)}{" "}
            {!PUBLIC_DEMO && <button onClick={handleBackup} className="underline">{tUi("Download Learning Backup")}</button>}
          </p>
        )}

        {mode === "SETTINGS" && (
          <Connections dataOnly words={capturedWords} onImport={handleImport}
            onClose={() => handleSetMode("READER")} onBackup={handleBackup} onRestore={handleRestore}
            onRestartTutorial={onRestartTutorial}
            relationshipPreview={!petStats.petFacts?.relationship ? <RelationshipPreview words={capturedWords} events={learningEvents} reviews={reviewEvents} /> : undefined}
          />
        )}
        {mode === "READER" && (
          <section
            className="max-w-5xl mx-auto space-y-6"
            aria-label={tUi("Forage workspace")} data-ui-role={"Forage workspace"}
          >
            {PUBLIC_DEMO && <p className="text-xs text-slate-500" role="note">{tUi("Local-first community edition. No account or cloud sync. Learning stays in this browser. Export a Learning Backup in Settings before changing devices.")}</p>}
            <PublicExtensionInstall personal={!PUBLIC_DEMO} wordCount={capturedWords.length} onSync={(captures)=>{captureRevision.current++;setCapturedWords(previous=>reconcileCaptureSnapshot(previous,captures,deletingCaptures.current));}}/>
            <nav
              aria-label={tUi("Forage pages")} data-ui-role={"Forage pages"}
              className="flex bg-white p-1.5 rounded-2xl border gap-2"
            >
              {(
                [
                  ["read", tUi("Read & collect")],
                  ["saved", tUi("Saved collections")],
                ] as const
              ).map(([tab, label]) => (
                <button
                  key={tab}
                  type="button"
                  aria-pressed={forageTab === tab}
                  onClick={() => setForageTab(tab)}
                  className={`flex-1 py-3 rounded-xl font-bold text-sm ${forageTab === tab ? "bg-indigo-600 text-white" : "text-slate-500"}`}
                >
                  {tUi(label)}
                </button>
              ))}
            </nav>
            <div hidden={forageTab !== "read"}>
              <Reader initialPassage={readerPassage}
                onCapture={handleCapture}
                onSavePassage={handleSavePassage}
                onFeast={openFeast} onWriting={openPassageWriting}
                capturedWords={capturedWords}
                onOpenConnections={() => setShowConnections(true)}
                onBackup={handleBackup}
              />
            </div>
            {collectionNotice && <p role="alert" className="rounded-xl p-3 bg-amber-50">{collectionNotice}</p>}
            {forageTab === "saved" && (
              <Archive onRead={reopenReader} onWriting={openPassageWriting}
                words={capturedWords}
                onStartFeeding={startCollectionFeeding}
                passages={passages}
                onDeleteContext={handleDeleteCollectionContext}
                onSaveInsight={handleSaveInsight}
                onFeast={(p) => {
                  setActivePassage(p);
                  handleSetMode("FEEDING");
                }}
                onReviewWord={(w) => openStudio(undefined, w, "WORD")}
              />
            )}
          </section>
        )}

        {mode === "DAILY_REVIEW" && (
          <CompanionTime
            initialSection={companionSection}
            onOpenMaterials={() => {
              setMaterialsReturn("DAILY_REVIEW");
              setCompanionSection("library");
              handleSetMode("ARCHIVE");
            }}
            reviewEvents={reviewEvents}
            learningEvents={learningEvents}
            onProgress={reportTypingProgress}
            words={reviewedWords}
            petName={petStats.name}
            onRecordBatch={handleCompanionBatch}
            onRemixComplete={(practice: LightRemixSession) => {
              const events = createRemixPracticeEvents(
                practice,
                capturedWords,
              ).filter((e) => !recordedCompanion.current.has(e.id));
              if (!events.length) return;
              journalCompanionEvents(events); // Persist before changing either words or practice history.
              events.forEach((event) =>
                recordedCompanion.current.add(event.id),
              );
              setReviewEvents((previous) => [
                ...previous,
                ...events.filter(
                  (e) => !previous.some((old) => old.id === e.id),
                ),
              ]);
              setCapturedWords((previous) =>
                events.reduce(
                  (words, event) =>
                    words.map((word) => applyCompanionEvent(word, event)),
                  previous,
                ),
              );
              setLearningEvents((previous) => [
                ...previous,
                newLearningEvent("PRACTICE_COMPLETED", practice.completedAt!, {
                  sessionId: practice.id,
                  metadata: {
                    source: "light_remix",
                    sentencesPracticed: practice.cards.filter(
                      (c) => !c.skipped && c.inputs[c.mode].trim(),
                    ).length,
                  },
                }),
              ]);
              companionSignal({ type: "practice_completed", id: practice.id });
            }}
            onReward={handleCompanionReward}
            onOpenFreePractice={openStudio}
            onSaveInsight={handleSaveInsight}
            onLearningErrors={handleLearningErrors}
          />
        )}

        {mode === "FEEDING" && (
          <FeedingDigestion
            requestedTab={petNavigation.tab}
            onCompanionSceneChange={setFeedingScene}
            navigationKey={petNavigation.key}
            onDeleteContext={handleDeleteContext}
            unreviewedWords={collectionFeedingIds.length ? capturedWords.filter(w=>collectionFeedingIds.includes(w.id)).map(w=>({...w, contexts:contextsOf(w).filter(c=>c.sentence.trim() && !collectionFeedingDone.includes(w.id+":"+c.id))})) : unreviewedWords}
            storedWords={feedingCandidates(
              capturedWords,
              learningEvents,
              clock,
              true,
            )}
            activePassage={activePassage?(passages.find(p=>p.id===activePassage.id)||activePassage):null}
            onSaveFeast={saveFeast}
            petStats={companion.stats}
            sessionErrors={sessionErrors}
            learningErrors={petStats.errorRecords}
            onFinishReview={(...args) => {
              handleFinishReview(...args);
              companionSignal({ type: "feeding_completed" });
            }}
            onCompleteFeeding={handleCompleteFeeding}
            onRestPractice={(kind)=>openStudio(undefined,undefined,kind)}
            onKeyboardVisibility={setKeyboardAvailable}
            onSaveInsight={handleSaveInsight}
            onCaptureWord={handleCapture}
            capturedWordList={capturedWords}
            onProgress={reportTypingProgress}
            onError={handleTypingError}
            onReviewNow={(w) => {
              setExerciseTarget(w);
              handleSetMode("EXERCISE");
              setExerciseInitialTab("WORD");
            }}
            onPracticeError={(w) => {
              setExerciseTarget(w);
              handleSetMode("EXERCISE");
              setExerciseInitialTab("RECALL");
            }}
            onCompleteFeast={() => {
              setActivePassage(null);setForageTab("saved");handleSetMode("READER");
            }}
            onGymGo={(tab) => {
              setExerciseInitialTab(tab || "WORD");
              handleSetMode("EXERCISE");
            }}
            onDigestionTrainingProgress={progress=>setPetStats(previous=>({...previous,digestionTraining:progress}))}
            onDetoxComplete={handleExerciseComplete}
          />
        )}

        {(mode === "EXERCISE" || mode === "WRITING_CLINIC") && (
          <StudioNavigation
            active={mode === "WRITING_CLINIC" ? "CLINIC" : exerciseInitialTab}
            onSelect={(tab) => {
              setActivePassage(null);
              if (tab === "CLINIC") handleSetMode("WRITING_CLINIC");
              else {
                setExerciseInitialTab(tab);
                handleSetMode("EXERCISE");
              }
            }}
          />
        )}
        {mode === "EXERCISE" && (
          <Exercise
            words={capturedWords}
            targetWord={exerciseTarget}
            rewriteSentence={studioSentence}
            petStats={companion.stats}
            initialTab={exerciseInitialTab}
            onSelectMode={setExerciseInitialTab}
            onSaveInsight={handleSaveInsight}
            onRecordReview={handleRecordReview}
            onLearningErrors={handleLearningErrors}
            onKeyboardVisibility={setKeyboardAvailable}
            onProgress={reportTypingProgress}
            onComplete={handleExerciseComplete}
          />
        )}

        {mode === "ARCHIVE" && (
          <>
            <header className="max-w-5xl mx-auto mb-6">
              <button
                className="text-sm text-indigo-700 underline mb-3"
                onClick={() => handleSetMode(materialsReturn)}
              >
                {materialsReturn === "DAILY_REVIEW"
                  ? tUi("Back to Library")
                  : tUi("Back to Forage")}
              </button>
              <h2 className="text-2xl font-bold">{tUi("Collection management")}</h2>
              <p className="text-sm text-slate-500"> {tUi("Original collections and passages · Archive. Manage individual contexts here; studied material and practice history are in Companion Time → Library.")} </p>
            </header>
            <Archive onRead={reopenReader} onWriting={openPassageWriting}
              onSaveInsight={handleSaveInsight}
              onDeleteContext={handleDeleteCollectionContext}
              words={capturedWords}
              passages={passages}
              onFeast={(p) => {
                setActivePassage(p);
                handleSetMode("FEEDING");
              }}
              onStartFeeding={startCollectionFeeding}
              onReviewWord={(w) => {
                setExerciseTarget(w);
                handleSetMode("EXERCISE");
                setExerciseInitialTab("WORD");
              }}
            />
          </>
        )}

        {mode === "WRITING_CLINIC" && (
          <WritingClinic key={clinicReference?.id||"default"}
            referencePassage={clinicReference} onDefaultClinic={()=>setClinicReference(undefined)}
            passages={passages}
            onSavePractice={(event) => {
              trackProductEvent("learning_save", { surface: "writing-clinic", feature: "writing-clinic" });
              setReviewEvents((previous) => [
                ...previous.filter((old) => old.id !== event.id),
                event,
              ]);
            }}
            onComplete={() => {
              trackProductEvent("writing_clinic_complete", { surface: "writing-clinic", feature: "writing-clinic" });
              companionSignal({ type: "clinic_completed" });
              /* Clinic completion is not a pet XP action. */
            }}
          />
        )}
      </main>

      {keyboardAvailable && (
        <button
          type="button"
          aria-label={tUi("Show typing aid")}
          title={tUi("Show or bring typing aid into view")}
          onClick={() => {
            setKeyboardPreference(true);
            setKeyboardRestoreRequest((request) => request + 1);
          }}
          className="fixed right-5 bottom-5 z-[101] flex items-center gap-2 bg-white/90 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-500 shadow-sm"
        >
          <TypingAidIcon /> {tUi("Typing aid")} </button>
      )}
      <VirtualKeyboard
        isVisible={keyboardAvailable && keyboardEnabled}
        restoreRequest={keyboardRestoreRequest}
        onClose={() => setKeyboardPreference(false)}
        bond={companion.petState.bond.value}
        onPat={patCompanion}
      />
    </div></LearningPetAppearance.Provider>
    </WordNotesContext.Provider></LocalCaptureContext.Provider>
  );
};

const App: React.FC = () => {
  const [tutorial,setTutorial]=useState(readTutorial);
  const [opened,setOpened]=useState(tutorial!=="active");
  const [notice,setNotice]=useState(false);
  const active=tutorial==="active";
  const finish=useCallback((result:"completed"|"skipped")=>{
    persistTutorial(result);setTutorial(result);setOpened(true);setNotice(true);
  },[]);
  const restart=useCallback(()=>{
    persistTutorial("active");setTutorial("active");setNotice(false);
  },[]);
  useEffect(()=>persistTutorial(tutorial),[tutorial]);
  return <>
    {opened&&<Activity mode={active?"hidden":"visible"}><ProductApp onRestartTutorial={restart}/></Activity>}
    {active&&<FirstTutorial onExit={finish}/>}
    {notice&&!active&&<aside role="status" className="fixed bottom-4 left-4 right-4 z-[190] mx-auto max-w-xl rounded-xl border bg-white p-4 text-sm shadow-lg">
      {tUi("Restart this walkthrough in Settings → Restart Tutorial. Open Detailed Guide there for more help.")}
      <button className="ml-3 underline" onClick={()=>setNotice(false)}>{tUi("Close")}</button>
    </aside>}
  </>;
};
export default App;
