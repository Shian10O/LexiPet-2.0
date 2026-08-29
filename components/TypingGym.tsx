
import React, { useState, useEffect, useRef, useMemo } from 'react';
import { CapturedWord, PetState, WordAnalysis, Passage, ErrorRecord } from '../types';
import WordAnalysisModal from './WordAnalysisModal';
import { analyzeWord, speakText } from '../services/geminiService';

interface Props {
  words: CapturedWord[];
  passage?: Passage | null;
  onFinishReview: (wordIds: string[], isFeast?: boolean) => void;
  onCompleteFeast?: () => void;
  onReviewNow?: (word: CapturedWord) => void;
  onCaptureWord?: (word: CapturedWord) => void;
  onProgress?: (nextChar: string) => void;
  onError?: (error: ErrorRecord) => void;
  petState: PetState;
  capturedWordList?: CapturedWord[];
}

const TypingGym: React.FC<Props> = ({ words, passage, onFinishReview, onCompleteFeast, onReviewNow, onCaptureWord, onProgress, onError, petState, capturedWordList }) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userInput, setUserInput] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [isDeepAnalyzing, setIsDeepAnalyzing] = useState(false);
  const [deepAnalysis, setDeepAnalysis] = useState<WordAnalysis | null>(null);
  const [lookupContext, setLookupContext] = useState("");
  const [sessionTypedSentences, setSessionTypedSentences] = useState<Set<string>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  const currentWord = !passage ? words[currentIndex] : null;
  const currentTarget = passage ? passage.content : currentWord?.contextSentence || "";

  // Check if current sentence was already successfully typed in THIS session
  const canSkip = useMemo(() => {
    return !passage && currentWord && sessionTypedSentences.has(currentWord.contextSentence);
  }, [currentWord, sessionTypedSentences, passage]);

  const handleNext = (isSkipped = false) => {
    if (!passage && currentWord) {
      if (!isSkipped) {
        setSessionTypedSentences(prev => new Set(prev).add(currentWord.contextSentence));
      }
      
      onFinishReview([currentWord.id]);
      
      if (currentIndex < words.length - 1) {
        setCurrentIndex(prev => prev + 1);
        setUserInput("");
        setIsSuccess(false);
      }
    } else if (onCompleteFeast) {
      onCompleteFeast();
    }
  };

  useEffect(() => {
    if (onProgress && currentTarget) {
      const next = currentTarget[userInput.length];
      onProgress(next);
    }
  }, [userInput, currentTarget, onProgress]);

  useEffect(() => {
    if (!passage && currentWord && !isSuccess) {
      speakText(currentWord.word);
    }
  }, [currentIndex, passage, !!currentWord]);

  useEffect(() => {
    if (scrollRef.current) {
        const activeChar = scrollRef.current.querySelector('.typing-cursor');
        if (activeChar) {
            activeChar.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
    }
  }, [userInput]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Tab key skip logic
      if (e.key === 'Tab' && canSkip) {
        e.preventDefault();
        handleNext(true);
        return;
      }

      if (deepAnalysis || isSuccess) return;

      if (e.key === "Backspace") {
        setUserInput(prev => prev.slice(0, -1));
      } else if (e.key.length === 1) {
        const expected = currentTarget[userInput.length];
        const actual = e.key;

        if (actual === " " && expected && /[^\x20-\x7E]/.test(expected)) {
           e.preventDefault();
           let nextIndex = userInput.length;
           while (nextIndex < currentTarget.length && /[^\x20-\x7E]/.test(currentTarget[nextIndex])) {
               nextIndex++;
           }
           if (nextIndex < currentTarget.length && currentTarget[nextIndex] === " ") {
               nextIndex++;
           }
           const skippedChars = currentTarget.slice(userInput.length, nextIndex);
           const nextInput = userInput + skippedChars;
           setUserInput(nextInput);
           if (nextInput.trim() === currentTarget.trim()) {
               setIsSuccess(true);
               setTimeout(() => handleNext(), 1000);
           }
           return;
        }

        if (expected && actual !== expected && onError) {
          onError({
            targetWord: passage ? passage.title : (currentWord?.word || "passage"),
            targetChar: expected,
            userTyped: actual,
            timestamp: Date.now()
          });
        }

        const nextInput = userInput + actual;
        setUserInput(nextInput);

        if (nextInput.trim() === currentTarget.trim()) {
          setIsSuccess(true);
          setTimeout(() => handleNext(), 1000);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [userInput, currentTarget, deepAnalysis, isSuccess, passage, currentIndex, words, currentWord, onFinishReview, onCompleteFeast, onError, canSkip]);

  const handleDeepDive = async (wordToLookup?: string) => {
    const textToAnalyze = (wordToLookup || currentWord?.word)?.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
    if (!textToAnalyze || textToAnalyze.length < 2) return;

    const context = passage ? passage.content : (currentWord?.contextSentence || "");
    speakText(textToAnalyze);
    setLookupContext(context);
    setIsDeepAnalyzing(true);
    try {
      const analysis = await analyzeWord(textToAnalyze, context, true);
      setDeepAnalysis(analysis);
    } catch (err) {
      console.error(err);
    } finally {
      setIsDeepAnalyzing(false);
    }
  };

  const handleTextInteraction = () => {
    const selection = window.getSelection()?.toString().trim();
    if (selection && selection.length > 1 && !selection.includes(" ")) {
      handleDeepDive(selection);
    }
  };

  if (!passage && words.length === 0) return (
    <div className="h-[60vh] flex flex-col items-center justify-center text-center">
      <div className="text-7xl mb-6 font-mono">(ᵔ◡ᵔ)</div>
      <h2 className="text-3xl font-black text-slate-800 mb-2">Lexi is Satisfied!</h2>
      <p className="text-slate-500 max-w-xs">Collect more ingredients or find a grand feast in the Library.</p>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto flex flex-col items-center py-6 select-text">
      <div className="mb-10 text-center">
        <div className={`text-8xl mb-6 transition-all duration-500 ${isSuccess ? 'scale-125' : 'scale-100'} ${petState === PetState.HAPPY ? 'pet-bounce' : ''}`}>
          {isSuccess ? "（*＾ワ＾*）" : petState === PetState.BLOATED ? "(🤢)" : petState === PetState.HUNGRY ? "(っ˘̩╭╮˘̩)っ" : "(◕‿◕)"}
        </div>
      </div>

      <div className={`w-full bg-white rounded-[40px] p-8 md:p-14 shadow-2xl border border-slate-100 relative ${passage ? 'min-h-[60vh]' : ''}`}>
        <div className="absolute top-0 left-0 w-full h-2 bg-slate-50 rounded-t-[40px] overflow-hidden">
          <div className="h-full bg-indigo-500 transition-all duration-500" style={{ width: `${(userInput.length / currentTarget.length) * 100}%` }}></div>
        </div>

        <div className="flex justify-between items-start mb-10">
          <div>
            <span className="text-xs font-black text-indigo-400 uppercase tracking-widest mb-1 block">
              {passage ? "GRAND FEAST" : "INGREDIENT PROCESSING"}
            </span>
            <div className="flex items-center gap-3">
              <h2 className={`font-black text-indigo-900 tracking-tighter ${passage ? 'text-2xl' : 'text-3xl'}`}>
                {passage ? passage.title : `Words: ${currentWord?.word}`}
              </h2>
              {!passage && currentWord && (
                <button 
                  onClick={() => handleDeepDive()}
                  className="bg-indigo-50 text-indigo-600 w-8 h-8 rounded-full hover:bg-indigo-100 transition-all flex items-center justify-center shadow-sm border border-indigo-100"
                  title="Deep Insight"
                >
                  <i className="fas fa-lightbulb text-xs"></i>
                </button>
              )}
              
              {/* Skip button UI */}
              {canSkip && !isSuccess && (
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => handleNext(true)}
                    className="w-8 h-8 bg-indigo-600 text-white rounded-lg flex items-center justify-center hover:bg-indigo-700 transition-all shadow-md active:scale-90"
                    title="Skip Sentence (Tab)"
                  >
                    <i className="fas fa-caret-right text-lg"></i>
                  </button>
                  <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">[Tab] Skip</span>
                </div>
              )}
            </div>
          </div>
          
          {!passage && (
            <div className="text-right">
              <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Review Progress</span>
              <span className="text-sm font-bold text-slate-600">
                {currentIndex + 1} / {words.length} <span className="text-slate-300 ml-1">Remaining</span>
              </span>
            </div>
          )}
        </div>

        <div 
          ref={scrollRef}
          className="bg-slate-50/50 rounded-3xl p-10 mb-10 border border-slate-100 min-h-[300px] max-h-[500px] overflow-y-auto relative group cursor-text custom-scrollbar selection:bg-indigo-100 selection:text-indigo-900"
          onMouseUp={handleTextInteraction}
        >
          <p className="text-2xl md:text-3xl leading-relaxed font-medium tracking-tight whitespace-pre-wrap relative z-10">
            {currentTarget.split("").map((char, i) => {
              let color = "text-slate-300";
              let extraClass = "";
              const isTargetWordPart = !passage && currentWord && 
                  currentTarget.substring(i).toLowerCase().startsWith(currentWord.word.toLowerCase());
              
              if (i < userInput.length) {
                color = userInput[i] === char ? "text-indigo-600 font-bold" : "text-red-500 bg-red-50";
              } else if (i === userInput.length) {
                color = "text-slate-900 border-b-2 border-indigo-600";
                extraClass = "typing-cursor";
              }
              
              return (
                <span 
                  key={i} 
                  className={`${color} ${extraClass} transition-colors duration-75 ${isTargetWordPart ? 'underline decoration-indigo-200' : ''}`}
                >
                  {char}
                </span>
              );
            })}
          </p>
        </div>
        
        <div className="text-center text-xs text-slate-400 font-bold uppercase tracking-widest animate-pulse">
           {passage ? "Type to complete the feast..." : "Contextual feed in progress..."}
        </div>
      </div>

      {isDeepAnalyzing && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white px-10 py-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4">
            <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="font-bold text-indigo-900 tracking-widest uppercase text-xs">Identifying Essence...</p>
          </div>
        </div>
      )}

      {deepAnalysis && (
        <WordAnalysisModal 
          analysis={deepAnalysis} 
          onClose={() => setDeepAnalysis(null)} 
          onCapture={onCaptureWord ? (a) => onCaptureWord({ id: crypto.randomUUID(), word: a.word, contextSentence: lookupContext, definition: a.definition, analysis: a, capturedAt: Date.now(), isReviewed: false }) : undefined}
          isAlreadyCaptured={capturedWordList?.some(cw => cw.word.toLowerCase() === deepAnalysis.word.toLowerCase())}
          mode="HINT" 
          contextSentence={lookupContext}
        />
      )}
    </div>
  );
};

export default TypingGym;
