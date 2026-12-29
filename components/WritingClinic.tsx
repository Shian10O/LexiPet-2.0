import { useContext } from "react";
import { TutorialStorage, usePracticeStorage } from "../services/tutorialSandbox";
import { writingFeedbackSchema as clinicFeedbackSchema, type WritingFeedbackDocument as ClinicFeedback } from "../services/scoredWritingFeedback";
import {STANDARD_PRODUCT as PUBLIC_DEMO, VERIFY_PUBLIC} from "../services/deploymentPolicy";
import { refreshPublicAiAccess, useAiAccessState, usePublicAiAccess } from "../services/publicAiAccess";
import { writingRequest } from "../services/writingRequest";
import { tUi } from "../services/interfaceLanguage";
import React, { useState, useEffect } from "react";
import { companionSignal } from "../services/companionInteraction";
import SentencePracticeFlow from "./SentencePracticeFlow";
import { textPracticePrompt } from "../services/feeding";
import { Passage, ReviewEvent } from "../types";
import GooglePromptLink from "./GooglePromptLink";
import AiSourceSwitch from "./AiSourceSwitch";
import GoogleExternalAi from "./GoogleExternalAi";
import {
  personalMode,
  readClinicAiMode,
  writeClinicAiMode,
  type ClinicAiMode,
} from "../services/aiSourcePolicy";
import {
  clinicFeedbackPrompt,
  clinicTransferPrompt,
  validateClinicReply,
  validateClinicTransferReply,
} from "../services/googleExternalAi";
import { getInterfaceLanguage } from "../services/interfaceLanguage";
import {
  clinicAnalysisPrompt,
  clinicApplicationFeedback,
} from "../services/clinicGoogle";
import { splitSentences } from "../services/learning";
import {
  transferGenerationSchema,
  type TransferGeneration,
  type TransferTask,
} from "../services/clinicContract";
import {
  evaluateClinicReconstruction,
  evaluateClinicTransfer,
  generateClinicTransferTask,
} from "../services/clinicApi";
import ClinicFeedbackPanel from "./ClinicFeedbackPanel";
import ClinicTransferTaskCard from "./ClinicTransferTaskCard";
import {
  checkPassageLogic,
  deconstructPassage,
  evaluateReconstruction,
  LabeledSentence,
  generateApplicationPrompt,
  evaluateApplication,
  FinalEvaluation,
} from "../services/geminiService";

interface WritingClinicProps {
  passages: Passage[];
  referencePassage?:Passage;
  onDefaultClinic?:()=>void;
  onComplete: (expReward: number) => void;
  onSavePractice?: (event: ReviewEvent) => void;
}

// Original sample passages written for this independent Community candidate.
// The earlier unverified-origin texts are not distributed here.
const BUILT_IN_VAULT = [
  {
    id: "builtin-1",
    title: "The Impact of Technology",
    content:
      "Small digital tools can make a distant conversation feel close. A shared calendar helps families plan a call, and a photo can carry news across time zones. Yet a screen cannot replace every moment of attention. Used thoughtfully, technology makes room for relationships rather than quietly taking that room away.",
  },
  {
    id: "builtin-2",
    title: "Benefits of Urban Green Spaces",
    content:
      "A shaded bench, a line of trees, and a small garden can change how a neighborhood feels. Green spaces give residents a place to walk, rest, and meet without paying for a ticket. They also provide cooler routes on hot days. For this reason, even modest parks can improve everyday life.",
  },
  {
    id: "builtin-3",
    title: "Value of Lifelong Learning",
    content:
      "Learning rarely happens in one uninterrupted leap. An adult who reads a few pages each evening or practices a new skill on weekends gradually builds confidence. New situations then become less intimidating because the habit of asking questions is familiar. Progress can be quiet and still make a lasting difference.",
  },
];

type Stage =
  "SOURCE" | "DECONSTRUCT" | "RECONSTRUCT" | "APPLICATION" | "FINISHED";

function readClinicSession(key="lexipet_clinic_session", storage: Storage = localStorage) {
  try {
    const value = JSON.parse(
      storage.getItem(key) || "null",
    );
    if (
      !value ||
      ![
        "SOURCE",
        "DECONSTRUCT",
        "RECONSTRUCT",
        "APPLICATION",
        "FINISHED",
      ].includes(value.stage) ||
      ![
        "selectedPassage",
        "reconstructInput",
        "applicationPrompt",
        "applicationInput",
      ].every((key) => typeof value[key] === "string") ||
      !Array.isArray(value.sentences) ||
      !value.sentences.every(
        (sentence) =>
          typeof sentence.original === "string" &&
          typeof sentence.label === "string" &&
          Array.isArray(sentence.keywords) &&
          sentence.keywords.every((keyword) => typeof keyword === "string"),
      ) ||
      !value.rephraseInputs ||
      typeof value.rephraseInputs !== "object" ||
      !Object.values(value.rephraseInputs).every(
        (text) => typeof text === "string",
      )
    )
      return null;
    if (
      value.stage === "FINISHED" &&
      !value.completedWithoutAI &&
      !clinicFeedbackSchema.safeParse(value.finalDoc).success &&
      (!value.finalEval ||
        typeof value.finalEval.feedback !== "string" ||
        (!value.finalEval.aiTextOnly &&
          (typeof value.finalEval.logicScore !== "number" ||
          typeof value.finalEval.languageScore !== "number")))
    )
      return null;
    return value;
  } catch {
    return null;
  }
}

const WritingClinic: React.FC<WritingClinicProps> = ({
  passages,
  referencePassage,onDefaultClinic,
  onComplete,
  onSavePractice,
}) => {
  const localStorage = usePracticeStorage();
  const tutorial = !!useContext(TutorialStorage);
  const access = useAiAccessState(!tutorial && (PUBLIC_DEMO || VERIFY_PUBLIC));
  const aiAvailable = access.enabled && !!access.features?.includes("writing.source-analysis");
  const publicTrial = !personalMode() ? access.writingTrial : undefined;
  // Application writing is administrator-only in the public build; the transfer
  // evaluation itself uses clinic.transfer.evaluate.
  const applicationAvailable = usePublicAiAccess(!tutorial && (PUBLIC_DEMO || VERIFY_PUBLIC), "writing.application", true);
  const reconstructionAvailable = usePublicAiAccess(
    !tutorial && (PUBLIC_DEMO || VERIFY_PUBLIC),
    "clinic.reconstruct",
  );
  const transferAvailable = usePublicAiAccess(
    !tutorial && (PUBLIC_DEMO || VERIFY_PUBLIC),
    "clinic.transfer.evaluate",
  );
  const [aiMode, setAiMode] = useState<ClinicAiMode>(() => readClinicAiMode());
  const storageKey=referencePassage?"lexipet_clinic_reference:"+referencePassage.id:"lexipet_clinic_session";
  const [resume] = useState(()=>readClinicSession(storageKey, localStorage));
  const [stage, setStage] = useState<Stage>(resume?.stage || "SOURCE");
  const [storageError, setStorageError] = useState("");
  const [completedWithoutAI, setCompletedWithoutAI] = useState(
    resume?.completedWithoutAI === true,
  );

  const [clinicId, setClinicId] = useState<string>(
    resume?.clinicId || crypto.randomUUID(),
  );

  // Stage 1 State
  const [selectedPassage, setSelectedPassage] = useState<string>(
    resume?.selectedPassage ?? referencePassage?.content ?? "",
  );
  const [aiAssisted,setAiAssisted]=useState(resume?.aiAssisted===true);
  const [sentenceAnchors,setSentenceAnchors]=useState<Record<number,string[]>>(resume?.sentenceAnchors||{});
  const [paragraphInputs,setParagraphInputs]=useState<Record<number,string>>(resume?.paragraphInputs||{});
  const [practiceFeedback, setPracticeFeedback] = useState<Record<string, ClinicFeedback>>(() =>
    Object.fromEntries(Object.entries(resume?.practiceFeedback ?? {}).flatMap(([part, value]) => {
      const result = clinicFeedbackSchema.safeParse(value);
      return result.success ? [[part, result.data]] : [];
    })),
  );
  const rememberFeedback = (part: string, document?: ClinicFeedback) => {
    if (document) setPracticeFeedback(previous => ({ ...previous, [part]: document }));
  };
  const savedFeedback = (part: string) => practiceFeedback[part] && (
    <details className="mt-3">
      <summary className="cursor-pointer text-sm">{tUi("Clinic feedback")}</summary>
      <ClinicFeedbackPanel document={practiceFeedback[part]} />
    </details>
  );
  const paragraphTexts=selectedPassage.replace(/\r\n/g,"\n").split(/\n[ \t]*\n+/).map(text=>text.trim()).filter(Boolean);
  const paragraphOf=(index:number)=>{let offset=0;for(let p=0;p<paragraphTexts.length;p++){const count=splitSentences(paragraphTexts[p]).length;if(index<offset+count)return {paragraph:p,sentence:index-offset};offset+=count;}return {paragraph:0,sentence:index};};
  const activeParagraph=paragraphTexts.findIndex((_,i)=>!paragraphInputs[i]);
  const allParagraphs=paragraphTexts.length>0&&activeParagraph<0;
  const [isValidating, setIsValidating] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState<number | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Stage 2 State
  const [sentences, setSentences] = useState<LabeledSentence[]>(
    resume?.sentences || [],
  );
  const [rephraseInputs, setRephraseInputs] = useState<Record<number, string>>(
    resume?.rephraseInputs || {},
  );

  // Stage 3 State (Reconstruct)
  const [reconstructInput, setReconstructInput] = useState<string>(
    resume?.reconstructInput || "",
  );
  const [reconstructionFeedback, setReconstructionFeedback] = useState<{score:number;feedback:string}|null>(null);
  const [reconstructionDoc, setReconstructionDoc] = useState<ClinicFeedback | null>(
    clinicFeedbackSchema.safeParse(resume?.reconstructionDoc).success
      ? (resume.reconstructionDoc as ClinicFeedback)
      : null,
  );
  const [transferEnvelope, setTransferEnvelope] = useState<TransferGeneration | null>(
    transferGenerationSchema.safeParse(resume?.transferEnvelope).success
      ? (resume.transferEnvelope as TransferGeneration)
      : null,
  );
  const [finalDoc, setFinalDoc] = useState<ClinicFeedback | null>(
    clinicFeedbackSchema.safeParse(resume?.finalDoc).success
      ? (resume.finalDoc as ClinicFeedback)
      : null,
  );
  const [isEvaluatingReconstruction, setIsEvaluatingReconstruction] = useState(false);

  // Stage 4 State (Application)
  const [applicationPrompt, setApplicationPrompt] = useState<string>(
    resume?.applicationPrompt || "",
  );
  const [applicationInput, setApplicationInput] = useState<string>(
    resume?.applicationInput || "",
  );
  const [isEvaluatingApp, setIsEvaluatingApp] = useState(false);
  const [finalEval, setFinalEval] = useState<FinalEvaluation | null>(
    resume?.finalEval || null,
  );

  useEffect(() => {
    try {
      localStorage.setItem(
        storageKey,
        JSON.stringify({
          stage,
          selectedPassage,
          sentences,
          rephraseInputs,
          reconstructInput,
          applicationPrompt,
          applicationInput,
          finalEval,
          reconstructionDoc,
          transferEnvelope,
          finalDoc,
          completedWithoutAI,
          aiAssisted,sentenceAnchors,paragraphInputs,practiceFeedback,
          clinicId,
        }),
      );
    } catch {
      setStorageError(
        tUi("This clinic session could not be saved. Keep this page open until you finish."),
      );
    }
  }, [
    stage,
    selectedPassage,
    sentences,
    rephraseInputs,
    reconstructInput,
    applicationPrompt,
    applicationInput,
    finalEval,
    reconstructionDoc,
    transferEnvelope,
    finalDoc,
    completedWithoutAI,
    aiAssisted,sentenceAnchors,paragraphInputs,practiceFeedback,
    clinicId,
  ]);

  const handleSelectPassage = async (content: string) => {
    setSelectedPassage(content);
    setClinicId(crypto.randomUUID());
    setSentences([]);setSentenceAnchors({});setParagraphInputs({});setAiAssisted(false);
    setRephraseInputs({});
    setPracticeFeedback({});
    setReconstructInput("");
    setReconstructionFeedback(null);
    setReconstructionDoc(null);
    setTransferEnvelope(null);
    setFinalDoc(null);
    setApplicationPrompt("");
    setApplicationInput("");
    setFinalEval(null);
    setCompletedWithoutAI(false);
    setValidationError(null);
  };

  const handleValidateAndProceed = async () => {
    if (!selectedPassage) return;
    if (PUBLIC_DEMO && (paragraphTexts.length > 8 || selectedPassage.length > 6000)) {
      setValidationError("AI analysis supports up to 8 paragraphs and 6000 characters.");
      return;
    }
    setAiAssisted(true);
    setIsValidating(true);
    setAnalysisProgress(null);
    setValidationError(null);
    try {
      const { isLogical, reason } = PUBLIC_DEMO
        ? { isLogical: true, reason: "" }
        : await checkPassageLogic(selectedPassage);
      if (!isLogical) {
        setValidationError(
          reason ||
            tUi("This passage lacks a clear logical structure. Please try a built-in text."),
        );
      } else {
        const deconstructed:LabeledSentence[]=[];
        const article = PUBLIC_DEMO
          ? await writingRequest<LabeledSentence[][]>("analyseArticle", [selectedPassage])
          : null;
        for(const [index, paragraph] of paragraphTexts.entries()){
          setAnalysisProgress(index + 1);
          const analyzed=article ? article[index] : await deconstructPassage(paragraph);
          const expected=splitSentences(paragraph);
          if(analyzed.length!==expected.length || analyzed.some((item,i)=>item.original.replace(/\s+/g," ").trim()!==expected[i].replace(/\s+/g," ").trim()))throw new Error(tUi("AI analysis did not preserve sentence boundaries. Your original is retained."));
          deconstructed.push(...analyzed);
        }
        setSentences(deconstructed);
        setStage("DECONSTRUCT");
        void refreshPublicAiAccess();
      }
    } catch (e) {
      setValidationError(e instanceof Error ? e.message : tUi("Failed to analyze passage. Please try again."));
    } finally {
      setIsValidating(false);
      setAnalysisProgress(null);
    }
  };

  const startSentencePractice = (assisted = false) => {
    setAiAssisted(assisted);
    const originals = paragraphTexts.flatMap(text=>splitSentences(text));
    if (!originals.length) return;
    setSentences(
      originals.map((original) => ({
        original,
        label: "",
        keywords: [],
      })),
    );
    setStage("DECONSTRUCT");
  };
  const allRephrased =
    sentences.length > 0 &&
    sentences.every((_, i) => rephraseInputs[i]?.trim());
  const reconstructedWriting = paragraphTexts
    .map((_, i) => paragraphInputs[i] || "")
    .join("\n\n");

  const handleProceedToReconstruct = () => {
    setStage("RECONSTRUCT");
  };

  const handleProceedToApplication = () => {
    if(!aiAssisted){setCompletedWithoutAI(true);setStage("FINISHED");return;}
    setStage("APPLICATION");
    if (!applicationPrompt && !PUBLIC_DEMO && aiMode === "api") void generatePromptWithAI();
    else if (!applicationPrompt && (PUBLIC_DEMO || aiMode !== "google"))
      setApplicationPrompt(
        "Write a short paragraph about a related topic using the same logical structure as the original text.",
      );
  };
  const selectedExpressions = () => {
    const all = Object.keys(sentenceAnchors).flatMap(
      (key) => sentenceAnchors[Number(key)] || [],
    );
    const chosen = [...new Set(all.map((item) => String(item).trim()).filter(Boolean))];
    if (chosen.length) return chosen;
    // Public build hides the source while the learner rewrites, so a learner can
    // reach the transfer stage without ever selecting an expression. Fall back to
    // the source keywords the analysis produced (they are verbatim source
    // substrings) instead of handing the generator an empty selection, which it
    // can only reject.
    const fromAnalysis = sentences
      .flatMap((sentence) => (sentence as any).keywords || [])
      .map((word: unknown) => String(word).trim())
      .filter(Boolean);
    return [...new Set(fromAnalysis)] as string[];
  };
  const generatePromptWithAI = async () => {
    setIsValidating(true);
    setValidationError(null);
    try {
      // P1: both builds generate the transfer task through the unified gateway
      // with the same contract. The public build used to fall back to a legacy
      // free-text prompt, which skipped the deterministic target checks and made
      // the four-indicator transfer feedback impossible.
      const envelope = await generateClinicTransferTask(
        selectedPassage,
        selectedExpressions(),
      );
      setTransferEnvelope(envelope);
      setApplicationPrompt(
        envelope.decision === "accept" && envelope.candidate
          ? envelope.candidate.prompt
          : "",
      );
    } catch (e) {
      setValidationError(
        e instanceof Error
          ? e.message
          : tUi("AI prompt generation failed. Your existing prompt and writing are preserved."),
      );
    } finally {
      setIsValidating(false);
    }
  };

  const saveOutput = (part: string, answer: string, source = selectedPassage) =>
    onSavePractice?.({
      id: "clinic:" + clinicId + ":" + part,
      wordId: "clinic:" + clinicId,
      practiceSource: "clinic",
      mode: "rewrite",
      outcome: "practice",
      answer,
      contextSentence: source,
      timestamp: Date.now(),
    });
  const handleEvaluateApplication = async () => {
    if (!applicationInput.trim()) return;
    setIsEvaluatingApp(true);
    try {
      // P1: the four-indicator transfer feedback requires the generated target
      // expressions, so the public build must use the same contract path as the
      // personal build instead of the legacy 100-point application score.
      if (
        transferEnvelope?.decision === "accept" &&
        transferEnvelope.candidate
      ) {
        const doc = await evaluateClinicTransfer(
          applicationPrompt,
          applicationInput,
          transferEnvelope.candidate.targetExpressions.map((target) => ({
            expression: target.expression,
            variants: target.variants,
          })),
          selectedPassage,
        );
        saveOutput("application", applicationInput, applicationPrompt);
        setFinalDoc(doc);
        setFinalEval(null);
        setStage("FINISHED");
        onComplete(500);
        return;
      }
      const expectedLogic = sentences.map((s) => s.label);
      const result = await evaluateApplication(
        applicationPrompt,
        applicationInput,
        expectedLogic,
      );
      saveOutput("application", applicationInput, applicationPrompt);
      setFinalEval(result);
      setFinalDoc(null);
      setStage("FINISHED");
      onComplete(500); // Massive EXP reward
    } catch (e) {
      setValidationError(
        e instanceof Error
          ? e.message
          : tUi("AI feedback failed. Your writing is saved locally; Google feedback and Save work remain available."),
      );
    } finally {
      setIsEvaluatingApp(false);
    }
  };

  return (
    <div className="w-full p-4 md:p-6 bg-white/50 backdrop-blur-sm rounded-3xl shadow-sm border border-slate-100">
      {/* Header */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-indigo-900 tracking-tight flex items-center gap-3">
          <i className="fas fa-pen-nib text-indigo-500"></i> {tUi("Writing Clinic")} </h2>
        <p className="text-slate-500 mt-2"> {tUi("Deepen your structural writing skills through deconstruction and application.")} </p>
        {stage !== "SOURCE" && (
          <button
            className="mt-3 text-sm text-indigo-600 underline"
            onClick={() => setStage("SOURCE")}
          > {tUi("Choose another passage")} </button>
        )}
        {storageError && (
          <p role="alert" className="text-red-700 mt-3">
            {tUi(storageError)}
          </p>
        )}
      </div>

      {validationError && stage !== "SOURCE" && (
        <p role="alert" className="text-amber-800 bg-amber-50 rounded-xl p-3">
          {tUi(validationError)}
        </p>
      )}
      {selectedPassage&&<section className="clinic-reference" aria-label={tUi("Reference Material")}><header><strong>{tUi("Reference Material")}</strong>{referencePassage&&<button onClick={onDefaultClinic}>{tUi("Return to my other Clinic draft")}</button>}</header><p>{selectedPassage===referencePassage?.content?referencePassage.title:tUi("Selected source · not your own writing")}</p><details open={stage==="SOURCE"}><summary>{tUi("Read the full reference")}</summary><pre>{selectedPassage}</pre></details></section>}
      {/* STAGE 1: THE SOURCE */}
      {stage === "SOURCE" && (
        <div className="space-y-8 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-4"> {tUi("Phase 1: The Source")} </h3>

            <div className="grid md:grid-cols-2 gap-6">
              {/* Built-in Vault */}
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <i className="fas fa-vault text-amber-500"></i> {tUi("Built-in Vault")} </h4>
                <div className="space-y-3">
                  {BUILT_IN_VAULT.map((b) => (
                    <button
                      key={b.id}
                      disabled={isValidating}
                      onClick={() => handleSelectPassage(b.content)}
                      className={`w-full text-left p-4 rounded-xl border transition-all ${selectedPassage === b.content ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200" : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"}`}
                    >
                      <div className="font-medium text-slate-800">
                        {b.title}
                      </div>
                      <div className="text-sm text-slate-500 line-clamp-2 mt-1">
                        {b.content}
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* My Archive */}
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <i className="fas fa-archive text-indigo-500"></i> {tUi("Collected passages")} </h4>
                {passages.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-300 text-slate-500 text-center text-sm"> {tUi("Your archive is empty. Forage passages first to practice with them.")} </div>
                ) : (
                  <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                    {passages.map((p) => (
                      <button
                        key={p.id}
                        disabled={isValidating}
                        onClick={() => handleSelectPassage(p.content)}
                        className={`w-full text-left p-4 rounded-xl border transition-all ${selectedPassage === p.content ? "border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200" : "border-slate-200 hover:border-indigo-300 hover:bg-slate-50"}`}
                      >
                        <div className="font-medium text-slate-800">
                          {p.title}
                        </div>
                        <div className="text-sm text-slate-500 line-clamp-2 mt-1">
                          {p.content}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {validationError && (
              <div className={"mt-6 p-4 rounded-xl flex items-start gap-3 border " + (/AI 试用次数|仅适用于本次/.test(validationError) ? "bg-slate-50 text-slate-700 border-slate-200" : "bg-amber-50 text-amber-800 border-amber-200")}>
                <i className="fas fa-exclamation-triangle mt-1"></i>
                <p>{tUi(validationError)}</p>
              </div>
            )}

            <div className="mt-6 space-y-3">
              {publicTrial && !publicTrial.analysisUsed && (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                  {tUi("The AI writing trial covers one article. Choose what you would like to practise before starting.")}
                </p>
              )}
              {publicTrial && selectedPassage && splitSentences(selectedPassage).length > publicTrial.sentenceRemaining && (
                <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
                  {tUi("Sentence AI feedback remaining")}: {publicTrial.sentenceRemaining}. {tUi("You can continue practising without AI.")}
                </p>
              )}
              {personalMode() && (
                <AiSourceSwitch
                  label={tUi("Clinic AI source")}
                  value={aiMode}
                  options={[
                    { id: "none" as const, label: "Save locally" },
                    { id: "api" as const, label: "API AI feedback" },
                    { id: "google" as const, label: "Google AI external" },
                  ]}
                  onChange={(value) => {
                    setAiMode(value);
                    writeClinicAiMode(value);
                  }}
                />
              )}
            </div>
            <div
              className="mt-4 grid items-stretch gap-3 sm:grid-cols-2"
              aria-label={tUi("Clinic source actions")} data-ui-role={"Clinic source actions"}
            >
                <button
                  onClick={() => {
                    if (!personalMode() || aiMode === "api") void handleValidateAndProceed();
                    else startSentencePractice(aiMode === "google");
                  }}
                  disabled={(PUBLIC_DEMO && (!personalMode() || aiMode === "api") && !aiAvailable) || !selectedPassage || isValidating}
                  className="candy-button disabled:opacity-40"
                >
                  {isValidating ? `${tUi("Analysing…")}${analysisProgress === null ? "" : ` ${analysisProgress}/${paragraphTexts.length}`}` : (personalMode() && aiMode !== "api" ? tUi("Start practice") : tUi("Analyse with AI"))}
                </button>
              <button
                type="button"
                disabled={!selectedPassage || isValidating}
                className="candy-button disabled:opacity-40"
                onClick={() => startSentencePractice(false)}
              > {tUi("Start Sentence Practice")} </button>
              <div className="empty:hidden sm:col-span-2">
                {aiMode === "api" && (
                  <GooglePromptLink
                    prompt={clinicAnalysisPrompt(selectedPassage)}
                    label={tUi("Analyse with Google")}
                    disabled={!selectedPassage}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: DECONSTRUCT & REPHRASE */}
      {stage === "DECONSTRUCT" && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600">
              <i className="fas fa-hammer"></i>
            </div>
            <p className="text-indigo-900 font-medium"> {tUi(PUBLIC_DEMO ? (aiAssisted ? "Step 1: Analyse & Rewrite" : "Step 1: Rewrite") : "Phase 2: Deconstruct & Rephrase. Rewrite each logical block in your own words.")} </p>
          </div>

          <div className="space-y-6">
            {sentences.map((sentence, i) => (
              <div
                key={i}
                className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200"
              >
                {(i===0||paragraphOf(i-1).paragraph!==paragraphOf(i).paragraph)&&<header className="mb-4"><h3>{tUi("Paragraph")} {paragraphOf(i).paragraph+1}</h3>{aiAssisted&&<p>{(sentence as any).paragraphRole || tUi("No paragraph analysis available.")}</p>}</header>}
                <div className="mb-3"><strong>{tUi("Sentence")} {paragraphOf(i).sentence+1}</strong>{aiAssisted&&<p>{sentence.label}</p>}</div>
                {rephraseInputs[i] ? (
                  <div className="bg-green-50 rounded-xl p-4">
                    <p className="text-xs text-green-700 mb-2">{tUi("Rewrite saved")}</p>
                    <p>{rephraseInputs[i]}</p>
                    {savedFeedback("sentence:" + i)}
                  </div>
                ) : i ===
                  sentences.findIndex((_, index) => !rephraseInputs[index]) ? (
                  <SentencePracticeFlow
                    sourceArticle={selectedPassage} key={sentence.original}
                    prompt={textPracticePrompt(
                      sentence.original,
                      sentence.keywords,
                      false,
                    )}
                    initialStage="rewrite" allowAiFeedback={aiAssisted}
                    clinicFeedbackMode={aiAssisted}
                    feedbackSource={aiMode === "google" ? "google" : aiMode === "none" ? "none" : "api"}
                    initialAnchorTexts={PUBLIC_DEMO && aiAssisted ? [] : undefined}
                    draftScope={"clinic-sentence:"+clinicId+":"+i}
                    onComplete={(result) => {
                      rememberFeedback("sentence:" + i, result.clinicFeedback);
                      setSentenceAnchors(previous=>({...previous,[i]:result.anchors}));
                      setRephraseInputs((previous) => ({
                        ...previous,
                        [i]: result.rewrite,
                      }));
                      saveOutput(
                        "sentence:" + i,
                        result.rewrite,
                        sentence.original,
                      );
                      companionSignal({ type: "clinic_completed" });
                    }}
                  />
                ) : (
                  <p className="text-sm text-slate-500">{tUi("Coming next")}</p>
                )}
              </div>
            ))}
          </div>

          {allRephrased && (
            <div className="mt-8 flex justify-end">
              <button
                onClick={handleProceedToReconstruct}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
              > {tUi("Proceed to Reconstruct Paragraph")}{" "}
                <i className="fas fa-arrow-right"></i>
              </button>
            </div>
          )}
        </div>
      )}

      {/* STAGE 3: RECONSTRUCT */}
      {stage === "RECONSTRUCT" && <section className="space-y-6">
        <h2>{tUi(PUBLIC_DEMO ? "Step 2: Reconstruct" : "Paragraph reconstruction")}</h2>
        {reconstructInput&&<details><summary>{tUi("Previous reconstruction draft")}</summary><p className="whitespace-pre-wrap">{reconstructInput}</p></details>}
        {paragraphTexts.map((paragraph,pIndex)=>{
          const sentenceIndices=sentences.map((_,i)=>i).filter(i=>paragraphOf(i).paragraph===pIndex);
          return <article key={pIndex} className="bg-white rounded-2xl p-6 border border-slate-200 space-y-4">
            <h3>{tUi("Paragraph")} {pIndex+1}</h3>
            {aiAssisted&&<p>{(sentences[sentenceIndices[0]] as any)?.paragraphRole || tUi("No paragraph analysis available.")}</p>}
            {sentenceIndices.map(i=><div key={i}><strong>{tUi("Sentence")} {paragraphOf(i).sentence+1}</strong>{aiAssisted&&<p>{sentences[i].label}</p>}<p>{(sentenceAnchors[i]||[]).join(" · ")||tUi("No keywords selected.")}</p></div>)}
            {paragraphInputs[pIndex]?<><p className="bg-green-50 rounded-xl p-4 whitespace-pre-wrap">{paragraphInputs[pIndex]}</p>{savedFeedback("paragraph:" + pIndex)}<details><summary>{tUi("Original passage")}</summary><p className="whitespace-pre-wrap">{paragraph}</p></details></>:pIndex===activeParagraph?<SentencePracticeFlow sourceArticle={selectedPassage} key={clinicId+":paragraph:"+pIndex} prompt={textPracticePrompt(paragraph,sentenceIndices.flatMap(i=>sentenceAnchors[i]||[]),false)} initialStage="rewrite" hideSourceUntilCompare={PUBLIC_DEMO && aiAssisted} allowAiFeedback={aiAssisted} clinicFeedbackMode={aiAssisted} feedbackSource={aiMode === "google" ? "google" : aiMode === "none" ? "none" : "api"} initialAnchorTexts={sentenceIndices.flatMap(i=>sentenceAnchors[i]||[])} draftScope={"clinic-paragraph:"+clinicId+":"+pIndex} onComplete={result=>{rememberFeedback("paragraph:" + pIndex, result.clinicFeedback);setParagraphInputs(prev=>({...prev,[pIndex]:result.rewrite}));saveOutput("paragraph:"+pIndex,result.rewrite,paragraph);companionSignal({type:"clinic_completed"});}}/>:<p>{tUi("Coming next")}</p>}
          </article>;
        })}
        {allParagraphs&&<button type="button" className="candy-button" onClick={()=>{if(aiAssisted){setStage("APPLICATION");if(!applicationPrompt)void generatePromptWithAI();}else{setCompletedWithoutAI(true);setStage("FINISHED");}}}>{aiAssisted?tUi("Transfer practice"):tUi("Finish practice")}</button>}
        {allParagraphs&&aiAssisted&&reconstructionAvailable&&<div className="space-y-3">
          {aiMode === "google" ? (
            <GoogleExternalAi
              testId="clinic-reconstruct-google"
              gatewayTask={{featureId:"clinic.reconstruct",input:{original:selectedPassage,writing:reconstructedWriting,language:getInterfaceLanguage()}}}
              title={tUi("Google AI · full reconstruction feedback")}
              prompt={clinicFeedbackPrompt(
                "reconstruction",
                getInterfaceLanguage() as "en" | "zh-CN",
                {
                  passage: selectedPassage,
                  writing: reconstructedWriting,
                  taskType: "reconstruction",
                  language: getInterfaceLanguage(),
                },
              )}
              validate={(raw) =>
                validateClinicReply(raw, {
                  writing: reconstructedWriting,
                  taskType: "reconstruction",
                  language: getInterfaceLanguage() as "en" | "zh-CN",
                })
              }
              onApply={(doc: ClinicFeedback) => setReconstructionDoc(doc)}
              disabled={!reconstructedWriting.trim()}
            />
          ) : (
          <button type="button" className="candy-button disabled:opacity-40" disabled={isEvaluatingReconstruction} onClick={async()=>{
            setIsEvaluatingReconstruction(true);setValidationError(null);
            try {
              const reconstructed = reconstructedWriting;
              // P1: the public build must use the same four-indicator contract as
              // the personal build. Falling back to the legacy score/feedback text
              // silently dropped the four indicators the public product promises.
              setReconstructionDoc(await evaluateClinicReconstruction(selectedPassage, reconstructed));
              setReconstructionFeedback(null);
            }
            catch(e) { setValidationError(e instanceof Error?e.message:tUi("AI feedback failed. Your writing is preserved.")); }
            finally { setIsEvaluatingReconstruction(false); }
          }}>{isEvaluatingReconstruction?tUi("Analysing…"):tUi("Full reconstruction feedback")}</button>
          )}
          {reconstructionDoc&&<ClinicFeedbackPanel document={reconstructionDoc} density="detailed" />}
          {reconstructionFeedback&&<p className="rounded-xl border border-slate-200 bg-slate-50 p-4 whitespace-pre-wrap">{reconstructionFeedback.feedback}</p>}
        </div>}
      </section>}

      {/* STAGE 4: LOGIC APPLICATION */}
      {stage === "APPLICATION" && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600">
              <i className="fas fa-brain"></i>
            </div>
            <p className="text-indigo-900 font-medium"> {tUi(PUBLIC_DEMO ? "Step 3: Transfer & Apply" : "Phase 4: Logic Application. Use the same logical structure on a related topic.")} </p>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            {transferEnvelope ? (
              <div className="mb-5">
                <ClinicTransferTaskCard
                  envelope={transferEnvelope}
                  busy={isValidating}
                  onRetry={() => void generatePromptWithAI()}
                  onUseFallback={(task: TransferTask) =>
                    setTransferEnvelope({
                      ...transferEnvelope,
                      candidate: task,
                      decision: "accept",
                      rejectionReasons: [],
                    })
                  }
                />
                {isValidating && (
                  <p role="status" className="mt-3 text-sm text-slate-500">
                    {tUi("Generating…")}
                  </p>
                )}
              </div>
            ) : (
              <>
                <h3 className="text-slate-500 font-semibold mb-2 uppercase tracking-wider text-sm"> {tUi("Your Writing Prompt")} </h3>
                <p className="text-xl text-slate-800 font-medium mb-6">
                  {applicationPrompt || (PUBLIC_DEMO ? (
                    <span role="status">{tUi(isValidating ? "Generating…" : applicationAvailable ? "Choose Generate writing prompt to start." : "AI prompt generation is not available for this session.")}</span>
                  ) : (
                    <span className="text-slate-400 italic"> {tUi("Generating prompt...")}{" "}
                      <i className="fas fa-spinner fa-spin"></i>
                    </span>
                  ))}
                </p>

                {aiMode === "google" ? (
                  <div className="mb-4">
                    <GoogleExternalAi
                      testId="clinic-transfer-google"
                      gatewayTask={{featureId:"clinic.transfer.generate",input:{passage:selectedPassage,selectedExpressions:selectedExpressions(),language:getInterfaceLanguage()}}}
                      title={tUi("Google AI · create the transfer task")}
                      prompt={clinicTransferPrompt(
                        getInterfaceLanguage() as "en" | "zh-CN",
                        {
                          passage: selectedPassage,
                          selectedExpressions: selectedExpressions(),
                        },
                      )}
                      validate={(raw) =>
                        validateClinicTransferReply(raw, {
                          passage: selectedPassage,
                          selectedExpressions: selectedExpressions(),
                        })
                      }
                      onApply={(envelope: TransferGeneration) => {
                        setTransferEnvelope(envelope);
                        setApplicationPrompt(envelope.candidate?.prompt || "");
                      }}
                    />
                  </div>
                ) : (
                <button
                  type="button"
                  disabled={isValidating || (PUBLIC_DEMO && !!applicationPrompt)}
                  className="text-sm underline text-slate-500 mb-4"
                  onClick={generatePromptWithAI}
                >
                  {isValidating
                    ? tUi("Generating…")
                    : tUi(PUBLIC_DEMO ? "Generate writing prompt" : "Generate another prompt with AI (optional)")}
                </button>
                )}
                <div className="mb-4">
                  <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2"> {tUi("Required Structure:")} </h4>
                  <div className="flex flex-wrap gap-2">
                    {sentences.map((s, i) => (
                      <span
                        key={i}
                        className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg border border-slate-200"
                      >
                        {i + 1}. {s.label}
                      </span>
                    ))}
                  </div>
                </div>
              </>
            )}

            <textarea
              value={applicationInput}
              disabled={(PUBLIC_DEMO || !!transferEnvelope) && !applicationPrompt}
              onChange={(e) => setApplicationInput(e.target.value)}
              placeholder={tUi("Write your paragraph here...")}
              className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all resize-y h-48"
            />

            <div className="mt-6 flex flex-wrap gap-3 justify-end">
              {aiMode !== "google" && (
                <button
                  onClick={handleEvaluateApplication}
                  disabled={(PUBLIC_DEMO && !(transferAvailable || applicationAvailable)) || isEvaluatingApp || !applicationInput.trim()}
                  className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
                >
                  {isEvaluatingApp ? (
                    <>
                      <i className="fas fa-spinner fa-spin"></i> {tUi("Evaluating...")} </>
                  ) : (
                    <> {tUi("Optional AI Feedback")} <i className="fas fa-check-circle"></i>
                    </>
                  )}
                </button>
              )}
              {aiMode === "google" ? (
                <GoogleExternalAi
                  testId="clinic-transfer-evaluate-google"
                  gatewayTask={{featureId:"clinic.transfer.evaluate",input:{prompt:applicationPrompt,writing:applicationInput,targetExpressions:transferEnvelope?.candidate?.targetExpressions || [],language:getInterfaceLanguage()}}}
                  title={tUi("Google AI · transfer feedback")}
                  prompt={clinicFeedbackPrompt(
                    "transfer",
                    getInterfaceLanguage() as "en" | "zh-CN",
                    {
                      prompt: applicationPrompt,
                      writing: applicationInput,
                      targetExpressions:
                        transferEnvelope?.candidate?.targetExpressions || [],
                      taskType: "transfer",
                      language: getInterfaceLanguage(),
                    },
                  )}
                  validate={(raw) =>
                    validateClinicReply(raw, {
                      writing: applicationInput,
                      taskType: "transfer",
                      language: getInterfaceLanguage() as "en" | "zh-CN",
                    })
                  }
                  onApply={(doc: ClinicFeedback) => {
                    saveOutput("application", applicationInput, applicationPrompt);
                    setFinalDoc(doc);
                    setFinalEval(null);
                    setStage("FINISHED");
                    onComplete(500);
                  }}
                  disabled={!applicationInput.trim()}
                />
              ) : (
                <GooglePromptLink
                  prompt={clinicApplicationFeedback(
                    applicationPrompt,
                    applicationInput,
                    sentences.map((s) => s.label),
                  )}
                  label="Google AI ↗"
                  disabled={!applicationInput.trim()}
                />
              )}
              <button
                type="button"
                className="candy-button"
                disabled={!applicationInput.trim() || isEvaluatingApp}
                onClick={() => {
                  saveOutput("application", applicationInput, applicationPrompt);
                  setCompletedWithoutAI(true);
                  setStage("FINISHED");
                  onComplete(500);
                }}
              > {tUi("Save work")} </button>
            </div>
          </div>
        </div>
      )}

      {stage === "FINISHED" && completedWithoutAI && !finalEval && !finalDoc && (
        <section className="candy-card">
          <h3 className="font-bold">{tUi("Writing saved")}</h3>
          <p className="whitespace-pre-wrap">{applicationInput}</p>
          <p className="text-sm text-slate-500">{tUi("Saved without AI feedback.")}</p>
        </section>
      )}
      {stage === "FINISHED" && finalDoc && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 md:p-8 shadow-sm border border-slate-200">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-3 text-3xl">
                <i className="fas fa-trophy"></i>
              </div>
              <h2 className="text-2xl font-bold text-slate-800 mb-1"> {tUi("Clinic Completed!")} </h2>
              <p className="text-slate-500 text-sm"> {tUi("Meaning, Rewrite and Language")} </p>
            </div>
            <ClinicFeedbackPanel document={finalDoc} density="detailed" />
            <div className="mt-6 text-emerald-600 font-bold flex items-center justify-center gap-2">
              <i className="fas fa-arrow-up"></i> {tUi("Massive EXP Gained!")} </div>
          </div>
        </div>
      )}
      {/* FINISHED STAGE */}
      {stage === "FINISHED" && finalEval && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 text-center">
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">
              <i className="fas fa-trophy"></i>
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2"> {tUi("Clinic Completed!")} </h2>
            <p className="text-slate-500 mb-8"> {tUi("You successfully transferred the logical structure to a new context.")} </p>

            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-6 text-left max-w-2xl mx-auto">
              <h3 className="font-semibold text-indigo-900 mb-2"> {tUi("Instructor Feedback")} </h3>
              <p className="text-indigo-800 leading-relaxed">
                {finalEval.feedback}
              </p>
            </div>

            <div className="mt-8 text-emerald-600 font-bold flex items-center justify-center gap-2">
              <i className="fas fa-arrow-up"></i> {tUi("Massive EXP Gained!")} </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default WritingClinic;
