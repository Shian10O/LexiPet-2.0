import React, { useState, useEffect } from 'react';
import { Passage } from '../types';
import {
  checkPassageLogic,
  deconstructPassage,
  LabeledSentence,
  evaluateRephrase,
  RephraseEvaluation,
  generateApplicationPrompt,
  evaluateApplication,
  FinalEvaluation,
  evaluateReconstruction,
  ReconstructionEvaluation
} from '../services/geminiService';

interface WritingClinicProps {
  passages: Passage[];
  onComplete: (expReward: number) => void;
}

const BUILT_IN_VAULT = [
  {
    id: 'builtin-1',
    title: 'The Impact of Technology',
    content: "The rapid advancement of technology has profoundly altered the way we communicate. Primarily, it has dissolved geographical barriers, allowing instantaneous global interaction. However, this shift has also led to a decrease in face-to-face interactions, potentially weakening deep interpersonal bonds. Therefore, while technology connects us broadly, we must consciously maintain close personal relationships."
  },
  {
    id: 'builtin-2',
    title: 'Benefits of Urban Green Spaces',
    content: "Urban green spaces play a critical role in enhancing the quality of city life. They provide essential areas for recreation and physical activity, which are vital for public health. Furthermore, parks and gardens act as the 'lungs of the city', filtering pollutants and reducing the urban heat island effect. Ultimately, investing in green infrastructure is not merely an aesthetic choice but a public health necessity."
  },
  {
    id: 'builtin-3',
    title: 'Value of Lifelong Learning',
    content: "In today's rapidly changing economy, lifelong learning is no longer optional but essential for career sustainability. The constant evolution of industries means that skills can quickly become obsolete. By continuously acquiring new knowledge, individuals can adapt to market demands and remain competitive. Consequently, fostering a mindset of continuous education is the most effective strategy for long-term professional success."
  }
];

type Stage = 'SOURCE' | 'DECONSTRUCT' | 'RECONSTRUCT' | 'APPLICATION' | 'FINISHED';

const WritingClinic: React.FC<WritingClinicProps> = ({ passages, onComplete }) => {
  const [stage, setStage] = useState<Stage>('SOURCE');
  
  // Stage 1 State
  const [selectedPassage, setSelectedPassage] = useState<string>('');
  const [isValidating, setIsValidating] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Stage 2 State
  const [sentences, setSentences] = useState<LabeledSentence[]>([]);
  const [rephraseInputs, setRephraseInputs] = useState<Record<number, string>>({});
  const [rephraseEvals, setRephraseEvals] = useState<Record<number, RephraseEvaluation>>({});
  const [isEvaluatingRephrase, setIsEvaluatingRephrase] = useState<Record<number, boolean>>({});

  // Stage 3 State (Reconstruct)
  const [reconstructInput, setReconstructInput] = useState<string>('');
  const [isEvaluatingReconstruct, setIsEvaluatingReconstruct] = useState(false);
  const [reconstructEval, setReconstructEval] = useState<ReconstructionEvaluation | null>(null);

  // Stage 4 State (Application)
  const [applicationPrompt, setApplicationPrompt] = useState<string>('');
  const [applicationInput, setApplicationInput] = useState<string>('');
  const [isEvaluatingApp, setIsEvaluatingApp] = useState(false);
  const [finalEval, setFinalEval] = useState<FinalEvaluation | null>(null);

  const handleSelectPassage = async (content: string) => {
    setSelectedPassage(content);
    setValidationError(null);
  };

  const handleValidateAndProceed = async () => {
    if (!selectedPassage) return;
    setIsValidating(true);
    setValidationError(null);
    try {
      const { isLogical, reason } = await checkPassageLogic(selectedPassage);
      if (!isLogical) {
        setValidationError(reason || "This passage lacks a clear logical structure. Please try a built-in text.");
      } else {
        const deconstructed = await deconstructPassage(selectedPassage);
        setSentences(deconstructed);
        setStage('DECONSTRUCT');
      }
    } catch (e) {
      setValidationError("Failed to analyze passage. Please try again.");
    } finally {
      setIsValidating(false);
    }
  };

  const handleEvaluateRephrase = async (index: number) => {
    const input = rephraseInputs[index];
    if (!input || input.trim() === '') return;

    setIsEvaluatingRephrase(prev => ({ ...prev, [index]: true }));
    try {
      const original = sentences[index].original;
      const result = await evaluateRephrase(original, input);
      setRephraseEvals(prev => ({ ...prev, [index]: result }));
    } catch (e) {
      console.error(e);
    } finally {
      setIsEvaluatingRephrase(prev => ({ ...prev, [index]: false }));
    }
  };

  const allRephrased = sentences.length > 0 && sentences.every((_, i) => rephraseEvals[i]);

  const handleProceedToReconstruct = () => {
    setStage('RECONSTRUCT');
  };

  const handleEvaluateReconstruct = async () => {
    if (!reconstructInput.trim()) return;
    setIsEvaluatingReconstruct(true);
    try {
      const result = await evaluateReconstruction(selectedPassage, reconstructInput);
      setReconstructEval(result);
    } catch (e) {
      console.error(e);
    } finally {
      setIsEvaluatingReconstruct(false);
    }
  };

  const handleProceedToApplication = async () => {
    setStage('APPLICATION');
    try {
      const logicStructure = sentences.map(s => s.label);
      const prompt = await generateApplicationPrompt(selectedPassage, logicStructure);
      setApplicationPrompt(prompt);
    } catch (e) {
      setApplicationPrompt("Write a short paragraph about a related topic using the same logical structure as the original text.");
    }
  };

  const handleEvaluateApplication = async () => {
    if (!applicationInput.trim()) return;
    setIsEvaluatingApp(true);
    try {
      const expectedLogic = sentences.map(s => s.label);
      const result = await evaluateApplication(applicationPrompt, applicationInput, expectedLogic);
      setFinalEval(result);
      setStage('FINISHED');
      onComplete(500); // Massive EXP reward
    } catch (e) {
      console.error(e);
    } finally {
      setIsEvaluatingApp(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 md:p-6 bg-white/50 backdrop-blur-sm rounded-3xl shadow-sm border border-slate-100">
      
      {/* Header */}
      <div className="mb-8">
        <h2 className="text-3xl font-bold text-indigo-900 tracking-tight flex items-center gap-3">
          <i className="fas fa-pen-nib text-indigo-500"></i> Writing Clinic
        </h2>
        <p className="text-slate-500 mt-2">Deepen your structural writing skills through deconstruction and application.</p>
      </div>

      {/* STAGE 1: THE SOURCE */}
      {stage === 'SOURCE' && (
        <div className="space-y-8 animate-fade-in">
          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-100">
            <h3 className="text-lg font-bold text-slate-800 mb-4">Phase 1: The Source</h3>
            
            <div className="grid md:grid-cols-2 gap-6">
              {/* Built-in Vault */}
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <i className="fas fa-vault text-amber-500"></i> Built-in Vault
                </h4>
                <div className="space-y-3">
                  {BUILT_IN_VAULT.map(b => (
                    <button
                      key={b.id}
                      onClick={() => handleSelectPassage(b.content)}
                      className={`w-full text-left p-4 rounded-xl border transition-all ${selectedPassage === b.content ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'}`}
                    >
                      <div className="font-medium text-slate-800">{b.title}</div>
                      <div className="text-sm text-slate-500 line-clamp-2 mt-1">{b.content}</div>
                    </button>
                  ))}
                </div>
              </div>

              {/* My Archive */}
              <div>
                <h4 className="font-semibold text-slate-700 mb-3 flex items-center gap-2">
                  <i className="fas fa-archive text-indigo-500"></i> My Archive
                </h4>
                {passages.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-300 text-slate-500 text-center text-sm">
                    Your archive is empty. Forage passages first to practice with them.
                  </div>
                ) : (
                  <div className="space-y-3 max-h-[400px] overflow-y-auto pr-2">
                    {passages.map(p => (
                      <button
                        key={p.id}
                        onClick={() => handleSelectPassage(p.content)}
                        className={`w-full text-left p-4 rounded-xl border transition-all ${selectedPassage === p.content ? 'border-indigo-500 bg-indigo-50 ring-2 ring-indigo-200' : 'border-slate-200 hover:border-indigo-300 hover:bg-slate-50'}`}
                      >
                        <div className="font-medium text-slate-800">{p.title}</div>
                        <div className="text-sm text-slate-500 line-clamp-2 mt-1">{p.content}</div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {validationError && (
              <div className="mt-6 p-4 bg-amber-50 text-amber-800 rounded-xl flex items-start gap-3 border border-amber-200">
                <i className="fas fa-exclamation-triangle mt-1"></i>
                <p>{validationError}</p>
              </div>
            )}

            <div className="mt-8 flex justify-end">
              <button
                onClick={handleValidateAndProceed}
                disabled={!selectedPassage || isValidating}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
              >
                {isValidating ? <><i className="fas fa-spinner fa-spin"></i> Analyzing Logic...</> : <>Deconstruct Text <i className="fas fa-arrow-right"></i></>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE 2: DECONSTRUCT & REPHRASE */}
      {stage === 'DECONSTRUCT' && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600"><i className="fas fa-hammer"></i></div>
            <p className="text-indigo-900 font-medium">Phase 2: Deconstruct & Rephrase. Rewrite each logical block in your own words.</p>
          </div>

          <div className="space-y-6">
            {sentences.map((sentence, i) => (
              <div key={i} className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
                <div className="flex items-center gap-2 mb-3">
                  <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold uppercase tracking-wider rounded-lg border border-slate-200">
                    {sentence.label}
                  </span>
                </div>
                <p className="text-lg text-slate-800 font-medium mb-4">{sentence.original}</p>
                
                <div className="space-y-3">
                  <textarea
                    value={rephraseInputs[i] || ''}
                    onChange={(e) => setRephraseInputs(prev => ({ ...prev, [i]: e.target.value }))}
                    placeholder="Rephrase this sentence..."
                    className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all resize-none h-24"
                    disabled={!!rephraseEvals[i]}
                  />
                  
                  {!rephraseEvals[i] ? (
                    <button
                      onClick={() => handleEvaluateRephrase(i)}
                      disabled={isEvaluatingRephrase[i] || !rephraseInputs[i]}
                      className="px-4 py-2 bg-slate-800 hover:bg-slate-900 text-white rounded-lg text-sm font-medium transition-all disabled:opacity-50"
                    >
                      {isEvaluatingRephrase[i] ? <i className="fas fa-spinner fa-spin"></i> : "Submit for Review"}
                    </button>
                  ) : (
                    <div className="mt-4 bg-emerald-50 border border-emerald-100 rounded-xl p-4 space-y-3">
                      <div className="flex justify-between items-center">
                        <span className="font-semibold text-emerald-800">Feedback</span>
                        <span className="bg-emerald-200 text-emerald-800 px-2 py-1 rounded-md text-xs font-bold">Diversity: {rephraseEvals[i].diversityScore}/100</span>
                      </div>
                      
                      {rephraseEvals[i].grammarCorrection && (
                        <div className="text-sm text-red-700 bg-red-50 p-2 rounded-lg border border-red-100">
                          <span className="font-semibold">Grammar Fix:</span> {rephraseEvals[i].grammarCorrection}
                        </div>
                      )}
                      
                      <div>
                        <span className="text-xs font-bold text-emerald-700 uppercase tracking-wider">Advanced Alternatives:</span>
                        <ul className="list-disc list-inside text-sm text-emerald-900 mt-1 space-y-1">
                          {rephraseEvals[i].advancedExamples.map((ex, exIdx) => (
                            <li key={exIdx}>{ex}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>

          {allRephrased && (
            <div className="mt-8 flex justify-end">
              <button
                onClick={handleProceedToReconstruct}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
              >
                Proceed to Reconstruct Paragraph <i className="fas fa-arrow-right"></i>
              </button>
            </div>
          )}
        </div>
      )}

      {/* STAGE 3: RECONSTRUCT */}
      {stage === 'RECONSTRUCT' && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600"><i className="fas fa-layer-group"></i></div>
            <p className="text-indigo-900 font-medium">Phase 3: Reconstruct the Whole Paragraph. Use the logical skeleton and keywords below to rewrite the entire text from memory.</p>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <h3 className="text-slate-500 font-semibold mb-4 uppercase tracking-wider text-sm">Logical Skeleton</h3>
            
            <div className="flex flex-col gap-4 mb-8">
              {sentences.map((s, i) => (
                <div key={i} className="flex items-start gap-4">
                  <div className="flex flex-col items-center">
                    <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-700 font-bold flex items-center justify-center border border-indigo-200">
                      {i + 1}
                    </div>
                    {i < sentences.length - 1 && <div className="w-0.5 h-full bg-slate-200 my-1"></div>}
                  </div>
                  <div className="pb-4">
                    <span className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold uppercase tracking-wider rounded-lg border border-slate-200">
                      {s.label}
                    </span>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {s.keywords?.map((kw, kwi) => (
                        <span key={kwi} className="text-sm text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md border border-indigo-100">
                          {kw}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <textarea
              value={reconstructInput}
              onChange={(e) => setReconstructInput(e.target.value)}
              placeholder="Rewrite the entire paragraph here, combining your rephrased sentences..."
              className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all resize-y h-48"
              disabled={!!reconstructEval}
            />

            {!reconstructEval ? (
              <div className="mt-6 flex justify-end">
                <button
                  onClick={handleEvaluateReconstruct}
                  disabled={isEvaluatingReconstruct || !reconstructInput.trim()}
                  className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
                >
                  {isEvaluatingReconstruct ? <><i className="fas fa-spinner fa-spin"></i> Evaluating...</> : <>Submit Reconstruction <i className="fas fa-check"></i></>}
                </button>
              </div>
            ) : (
              <div className="mt-6 bg-emerald-50 border border-emerald-100 rounded-xl p-6">
                <div className="flex justify-between items-center mb-4">
                  <h4 className="font-bold text-emerald-800 text-lg">Reconstruction Score</h4>
                  <div className="text-2xl font-black text-emerald-600">{reconstructEval.score}/100</div>
                </div>
                <p className="text-emerald-900 leading-relaxed">{reconstructEval.feedback}</p>
                
                <div className="mt-6 flex justify-end">
                  <button
                    onClick={handleProceedToApplication}
                    className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
                  >
                    Proceed to Logic Application <i className="fas fa-arrow-right"></i>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* STAGE 4: LOGIC APPLICATION */}
      {stage === 'APPLICATION' && (
        <div className="space-y-6 animate-fade-in">
           <div className="bg-indigo-50 p-4 rounded-xl border border-indigo-100 flex items-center gap-3">
            <div className="bg-indigo-100 p-2 rounded-lg text-indigo-600"><i className="fas fa-brain"></i></div>
            <p className="text-indigo-900 font-medium">Phase 4: Logic Application. Use the same logical structure on a related topic.</p>
          </div>

          <div className="bg-white rounded-2xl p-6 shadow-sm border border-slate-200">
            <h3 className="text-slate-500 font-semibold mb-2 uppercase tracking-wider text-sm">Your Writing Prompt</h3>
            <p className="text-xl text-slate-800 font-medium mb-6">
              {applicationPrompt || <span className="text-slate-400 italic">Generating prompt... <i className="fas fa-spinner fa-spin"></i></span>}
            </p>

            <div className="mb-4">
              <h4 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Required Structure:</h4>
              <div className="flex flex-wrap gap-2">
                {sentences.map((s, i) => (
                  <span key={i} className="px-3 py-1 bg-slate-100 text-slate-600 text-xs font-bold rounded-lg border border-slate-200">
                    {i + 1}. {s.label}
                  </span>
                ))}
              </div>
            </div>

            <textarea
              value={applicationInput}
              onChange={(e) => setApplicationInput(e.target.value)}
              placeholder="Write your paragraph here..."
              className="w-full p-4 rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:ring-2 focus:ring-indigo-500 focus:outline-none transition-all resize-y h-48"
            />

            <div className="mt-6 flex justify-end">
              <button
                onClick={handleEvaluateApplication}
                disabled={isEvaluatingApp || !applicationInput.trim()}
                className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-slate-300 text-white font-semibold rounded-xl transition-all shadow-sm flex items-center gap-2"
              >
                {isEvaluatingApp ? <><i className="fas fa-spinner fa-spin"></i> Evaluating...</> : <>Submit Final Work <i className="fas fa-check-circle"></i></>}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FINISHED STAGE */}
      {stage === 'FINISHED' && finalEval && (
        <div className="space-y-6 animate-fade-in">
          <div className="bg-white rounded-2xl p-8 shadow-sm border border-slate-200 text-center">
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-4 text-4xl">
              <i className="fas fa-trophy"></i>
            </div>
            <h2 className="text-2xl font-bold text-slate-800 mb-2">Clinic Completed!</h2>
            <p className="text-slate-500 mb-8">You successfully transferred the logical structure to a new context.</p>

            <div className="grid grid-cols-2 gap-4 max-w-lg mx-auto mb-8">
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="text-sm text-slate-500 font-semibold uppercase tracking-wider mb-1">Logic Score</div>
                <div className="text-3xl font-black text-indigo-600">{finalEval.logicScore}/100</div>
              </div>
              <div className="bg-slate-50 p-4 rounded-xl border border-slate-100">
                <div className="text-sm text-slate-500 font-semibold uppercase tracking-wider mb-1">Language Score</div>
                <div className="text-3xl font-black text-indigo-600">{finalEval.languageScore}/100</div>
              </div>
            </div>

            <div className="bg-indigo-50 border border-indigo-100 rounded-xl p-6 text-left max-w-2xl mx-auto">
              <h3 className="font-semibold text-indigo-900 mb-2">Instructor Feedback</h3>
              <p className="text-indigo-800 leading-relaxed">{finalEval.feedback}</p>
            </div>

            <div className="mt-8 text-emerald-600 font-bold flex items-center justify-center gap-2">
              <i className="fas fa-arrow-up"></i> Massive EXP Gained!
            </div>
          </div>
        </div>
      )}

    </div>
  );
};

export default WritingClinic;
