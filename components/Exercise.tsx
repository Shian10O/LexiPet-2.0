
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { CapturedWord, PetStats, ErrorRecord } from '../types';
import { speakText, analyzeMorphology, generateContextDrill, MorphologyOption } from '../services/geminiService';

interface Props {
  words: CapturedWord[];
  targetWord?: CapturedWord | null;
  petStats: PetStats;
  onComplete: (recoveredDigestion?: number) => void;
  onProgress?: (nextChar: string) => void;
  initialTab?: 'WORD' | 'SENTENCE' | 'MUSCLE_MEMORY';
}

type ExerciseTab = 'WORD' | 'SENTENCE' | 'MUSCLE_MEMORY';
type MuscleMode = 'MENU' | 'FOCUS' | 'MORPH' | 'CONTEXT';
type WordStep = 'COPY' | 'TRANSLATE' | 'CLOZE' | 'LISTEN';

const KEYBOARD_LAYOUT = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

const Exercise: React.FC<Props> = ({ words, targetWord, petStats, onComplete, onProgress, initialTab }) => {
  const [activeTab, setActiveTab] = useState<ExerciseTab>(initialTab || 'WORD');
  const [wordMode, setWordMode] = useState<'SEQUENTIAL' | 'SHUFFLE'>('SEQUENTIAL');
  
  // Standard Exercise State
  const [currentStepIdx, setCurrentStepIdx] = useState(0);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [userInput, setUserInput] = useState("");
  const [isSuccess, setIsSuccess] = useState(false);
  const [sessionWords, setSessionWords] = useState<CapturedWord[]>([]);
  
  // Muscle Memory State
  const [muscleMode, setMuscleMode] = useState<MuscleMode>('MENU');
  const [isGenerating, setIsGenerating] = useState(false);
  
  // Data for Muscle Modes
  const [focusList, setFocusList] = useState<string[]>([]); // Words to drill in Focus/Context
  const [morphOptions, setMorphOptions] = useState<MorphologyOption[]>([]);
  const [selectedMorph, setSelectedMorph] = useState<MorphologyOption | null>(null);
  const [contextSentences, setContextSentences] = useState<Array<{ text: string, wordsUsed: string[] }>>([]);

  const steps: WordStep[] = ['COPY', 'TRANSLATE', 'CLOZE', 'LISTEN'];

  // Reset logic when tab changes
  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (activeTab !== 'MUSCLE_MEMORY') {
      if (targetWord) setSessionWords([targetWord]);
      else setSessionWords(words.length > 5 ? [...words].sort(() => 0.5 - Math.random()).slice(0, 5) : words);
      setCurrentIndex(0);
      setCurrentStepIdx(0);
      setUserInput("");
    } else {
        setMuscleMode('MENU');
    }
  }, [words, targetWord, activeTab]);

  const currentWord = sessionWords[currentIndex];
  const currentStep = steps[currentStepIdx];

  // Helper: Highlight Root
  const renderHighlightedWord = (word: string, root: string) => {
    const escapedRoot = root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const parts = word.split(new RegExp(`(${escapedRoot})`, 'gi'));
    return (
        <span>
            {parts.map((part, i) => 
                part.toLowerCase() === root.toLowerCase() 
                ? <span key={i} className="text-indigo-600 font-black bg-indigo-50 px-1 rounded-md mx-0.5">{part}</span> 
                : <span key={i} className="text-slate-700">{part}</span>
            )}
        </span>
    );
  };

  // --- Input Logic ---
  const getTargetText = () => {
    if (activeTab === 'MUSCLE_MEMORY') {
        if (muscleMode === 'FOCUS') return focusList[currentIndex] || "";
        if (muscleMode === 'MORPH' && selectedMorph) return selectedMorph.words[currentIndex]?.word || "";
        if (muscleMode === 'CONTEXT') return contextSentences[currentIndex]?.text || "";
        return "";
    }
    if (!currentWord) return "";
    if (activeTab === 'SENTENCE') return currentWord.contextSentence;
    return currentWord.word;
  };

  useEffect(() => {
    if (onProgress) {
        const target = getTargetText();
        if (target) onProgress(target[userInput.length]);
    }
  }, [userInput, activeTab, muscleMode, currentIndex, selectedMorph, focusList, contextSentences]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUserInput(val);
    const target = getTargetText();
    
    if (val.trim().toLowerCase() === target.toLowerCase().trim()) {
      setIsSuccess(true);
      setTimeout(() => {
        setIsSuccess(false);
        setUserInput("");
        
        // --- Muscle Memory Flow ---
        if (activeTab === 'MUSCLE_MEMORY') {
            if (muscleMode === 'FOCUS') {
                if (currentIndex < focusList.length - 1) setCurrentIndex(prev => prev + 1);
                else { onComplete(20); setMuscleMode('MENU'); }
            } else if (muscleMode === 'MORPH' && selectedMorph) {
                if (currentIndex < selectedMorph.words.length - 1) setCurrentIndex(prev => prev + 1);
                else { 
                    // Finished one root, go back to Morph Options or Menu
                    setSelectedMorph(null); // Back to options
                    onComplete(10);
                }
            } else if (muscleMode === 'CONTEXT') {
                if (currentIndex < contextSentences.length - 1) setCurrentIndex(prev => prev + 1);
                else { onComplete(30); setMuscleMode('MENU'); }
            }
            return;
        }

        // --- Standard Flow ---
        if (activeTab === 'WORD' && wordMode === 'SEQUENTIAL') {
          if (currentStepIdx < 3) setCurrentStepIdx(prev => prev + 1);
          else {
            if (currentIndex < sessionWords.length - 1) {
              setCurrentStepIdx(0);
              setCurrentIndex(prev => prev + 1);
            } else onComplete();
          }
        } else {
          if (currentIndex < sessionWords.length - 1) {
            if (activeTab === 'WORD') setCurrentStepIdx(Math.floor(Math.random() * 4));
            setCurrentIndex(prev => prev + 1);
          } else onComplete();
        }
      }, 800);
    }
  };

  // --- Muscle Memory Handlers ---
  const startFocusMode = () => {
    const focusItems = petStats.focusWords && petStats.focusWords.length > 0 
        ? petStats.focusWords 
        : ["practice", "focus", "vocabulary"]; // Fallback
    setFocusList(focusItems);
    setCurrentIndex(0);
    setMuscleMode('FOCUS');
    setUserInput("");
  };

  const startMorphMode = async () => {
    setIsGenerating(true);
    try {
        // Use last 50 errors for long-term analysis
        const history = petStats.errorRecords.slice(-50);
        const options = await analyzeMorphology(history);
        setMorphOptions(options);
        setMuscleMode('MORPH');
        setSelectedMorph(null);
    } catch (e) {
        console.error(e);
    } finally {
        setIsGenerating(false);
    }
  };

  const startContextMode = async () => {
    setIsGenerating(true);
    try {
        const focusItems = petStats.focusWords || [];
        // If not enough focus words, grab some from general history or defaults
        const drillWords = focusItems.length > 0 ? focusItems : ["focus", "energy", "persistent"];
        const sentences = await generateContextDrill(drillWords);
        setContextSentences(sentences);
        setCurrentIndex(0);
        setMuscleMode('CONTEXT');
        setUserInput("");
    } catch (e) {
        console.error(e);
    } finally {
        setIsGenerating(false);
    }
  };

  // --- HEATMAP Logic for Morph Mode ---
  const errorMap = useMemo(() => {
      const map: Record<string, number> = {};
      petStats.errorRecords.forEach(e => {
          const c = e.targetChar.toUpperCase();
          map[c] = (map[c] || 0) + 1;
      });
      return map;
  }, [petStats.errorRecords]);

  // --- Render Functions ---

  const renderMuscleMenu = () => (
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in zoom-in-95 duration-300">
          <div onClick={startFocusMode} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-xl hover:border-indigo-500 hover:shadow-indigo-100 cursor-pointer transition-all group">
              <div className="w-16 h-16 bg-indigo-50 rounded-full flex items-center justify-center text-indigo-600 text-2xl mb-6 group-hover:bg-indigo-600 group-hover:text-white transition-colors">
                  <i className="fas fa-crosshairs"></i>
              </div>
              <h3 className="text-xl font-black text-slate-800 mb-2">Focus Vocabulary</h3>
              <p className="text-sm text-slate-500 mb-4">Drill specific words marked for review or chronic errors.</p>
              <span className="text-xs font-bold text-indigo-500 bg-indigo-50 px-3 py-1 rounded-full">
                  {petStats.focusWords?.length || 0} Items Pending
              </span>
          </div>

          <div onClick={startMorphMode} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-xl hover:border-purple-500 hover:shadow-purple-100 cursor-pointer transition-all group">
              {isGenerating && muscleMode === 'MORPH' ? (
                  <div className="flex flex-col items-center justify-center h-full">
                      <div className="w-10 h-10 border-4 border-purple-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                      <span className="text-xs font-black text-purple-400 uppercase tracking-widest">Analyzing Roots...</span>
                  </div>
              ) : (
                <>
                    <div className="w-16 h-16 bg-purple-50 rounded-full flex items-center justify-center text-purple-600 text-2xl mb-6 group-hover:bg-purple-600 group-hover:text-white transition-colors">
                        <i className="fas fa-dna"></i>
                    </div>
                    <h3 className="text-xl font-black text-slate-800 mb-2">Morphological Mastery</h3>
                    <p className="text-sm text-slate-500">Heal chronic issues by targeting linguistic roots and affixes.</p>
                </>
              )}
          </div>

          <div onClick={startContextMode} className="bg-white p-8 rounded-[40px] border border-slate-100 shadow-xl hover:border-amber-500 hover:shadow-amber-100 cursor-pointer transition-all group">
             {isGenerating && muscleMode === 'CONTEXT' ? (
                  <div className="flex flex-col items-center justify-center h-full">
                      <div className="w-10 h-10 border-4 border-amber-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                      <span className="text-xs font-black text-amber-400 uppercase tracking-widest">Weaving Sentences...</span>
                  </div>
              ) : (
                <>
                    <div className="w-16 h-16 bg-amber-50 rounded-full flex items-center justify-center text-amber-600 text-2xl mb-6 group-hover:bg-amber-600 group-hover:text-white transition-colors">
                        <i className="fas fa-layer-group"></i>
                    </div>
                    <h3 className="text-xl font-black text-slate-800 mb-2">Context Drill</h3>
                    <p className="text-sm text-slate-500">Practice your focus words inside AI-generated sentences.</p>
                </>
              )}
          </div>
      </div>
  );

  const renderVerticalListDrill = (
      title: string, 
      items: Array<{ display: React.ReactNode, raw: string, subtitle?: string }>, 
      onBack: () => void
    ) => (
      <div className="max-w-2xl mx-auto space-y-6 animate-in slide-in-from-right-8">
          <button onClick={onBack} className="flex items-center gap-2 text-slate-400 hover:text-indigo-600 transition-colors text-sm font-bold mb-4">
              <i className="fas fa-arrow-left"></i> Back to Menu
          </button>
          
          <div className="bg-white rounded-[40px] border border-slate-100 shadow-xl p-8 min-h-[500px]">
             <h3 className="text-2xl font-black text-slate-800 mb-6 text-center">{title}</h3>
             <div className="space-y-4">
                 {items.map((item, idx) => {
                     const isActive = idx === currentIndex;
                     const isDone = idx < currentIndex;
                     return (
                        <div key={idx} className={`p-5 border-b border-slate-50 flex items-center justify-between transition-all duration-300 ${isActive ? 'bg-slate-50 shadow-inner rounded-xl scale-[1.02]' : 'opacity-50'}`}>
                            <div className="flex items-center gap-5">
                                <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black shadow-sm transition-all ${isDone ? 'bg-green-500 text-white' : isActive ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-400'}`}>
                                    {isDone ? <i className="fas fa-check"></i> : idx + 1}
                                </div>
                                <div className="flex-1">
                                    <div className="text-lg font-bold text-slate-800 tracking-tight">{item.display}</div>
                                    {item.subtitle && <div className="text-xs text-slate-500 mt-1">{item.subtitle}</div>}
                                </div>
                            </div>
                            {isActive && (
                                <input 
                                    autoFocus
                                    value={userInput}
                                    onChange={handleInputChange}
                                    className={`bg-white border-2 rounded-xl px-3 py-2 outline-none text-right font-bold text-indigo-900 shadow-sm transition-all w-full max-w-[200px] ${isSuccess ? 'border-green-500 text-green-600 ring-2 ring-green-100' : 'border-indigo-100 focus:border-indigo-400'}`}
                                    placeholder="Type..."
                                />
                            )}
                        </div>
                     );
                 })}
             </div>
          </div>
      </div>
  );

  return (
    <div className="max-w-4xl mx-auto py-6">
      <div className="flex bg-white p-1.5 rounded-2xl shadow-sm border border-slate-100 mb-10">
        {['WORD', 'SENTENCE', 'MUSCLE_MEMORY'].map(tab => (
          <button key={tab} onClick={() => setActiveTab(tab as ExerciseTab)} className={`flex-1 py-3 rounded-xl font-bold text-sm transition-all ${activeTab === tab ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}>
            {tab.replace('_', ' ')}
          </button>
        ))}
      </div>

      <div className="flex flex-col items-center">
        {activeTab === 'MUSCLE_MEMORY' ? (
          <div className="w-full">
              {muscleMode === 'MENU' && renderMuscleMenu()}
              
              {muscleMode === 'FOCUS' && renderVerticalListDrill(
                  "Focus Vocabulary", 
                  focusList.map(w => ({ display: w, raw: w })), 
                  () => setMuscleMode('MENU')
              )}

              {muscleMode === 'CONTEXT' && renderVerticalListDrill(
                  "Context Drill",
                  contextSentences.map(s => ({ 
                      display: <span className="italic">"{s.text}"</span>, 
                      raw: s.text,
                      subtitle: `Uses: ${s.wordsUsed.join(', ')}`
                  })),
                  () => setMuscleMode('MENU')
              )}

              {muscleMode === 'MORPH' && (
                  !selectedMorph ? (
                      // Heatmap & Selection View
                      <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in">
                          <button onClick={() => setMuscleMode('MENU')} className="text-slate-400 hover:text-indigo-600 text-sm font-bold"><i className="fas fa-arrow-left"></i> Menu</button>
                          
                          <div className="bg-white rounded-[40px] border border-slate-100 shadow-xl p-8">
                             <h3 className="text-center font-black text-slate-800 mb-6">Historical Error Heatmap</h3>
                             <div className="flex flex-col gap-1 bg-slate-50 p-6 rounded-3xl border border-slate-100 items-center mb-8">
                                {KEYBOARD_LAYOUT.map((row, i) => (
                                    <div key={i} className="flex justify-center gap-1" style={{ paddingLeft: i*15 }}>
                                        {row.map(char => {
                                            const weight = errorMap[char] || 0;
                                            let color = 'bg-white text-slate-300 border-slate-100';
                                            if (weight > 10) color = 'bg-red-500 text-white border-red-400';
                                            else if (weight > 3) color = 'bg-orange-300 text-white border-orange-200';
                                            else if (weight > 0) color = 'bg-indigo-100 text-indigo-400 border-indigo-200';
                                            return <div key={char} className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs border-b-2 ${color}`}>{char}</div>;
                                        })}
                                    </div>
                                ))}
                             </div>

                             <h4 className="text-sm font-black text-slate-400 uppercase tracking-widest text-center mb-4">Detected Linguistic Fractures</h4>
                             <div className="grid grid-cols-1 gap-4">
                                {morphOptions.map((opt, i) => (
                                    <div key={i} onClick={() => setSelectedMorph(opt)} className="bg-white p-5 rounded-2xl border border-slate-100 hover:border-purple-400 hover:shadow-lg cursor-pointer flex justify-between items-center group active:scale-95 transition-all">
                                        <div>
                                            <span className="text-2xl font-black text-slate-800 group-hover:text-purple-600">{opt.root}</span>
                                            <p className="text-xs text-slate-500 italic">"{opt.rootMeaning}"</p>
                                        </div>
                                        <div className="bg-slate-50 text-slate-400 px-3 py-1 rounded-lg text-xs font-bold group-hover:bg-purple-100 group-hover:text-purple-600">
                                            {opt.words.length} Words
                                        </div>
                                    </div>
                                ))}
                             </div>
                          </div>
                      </div>
                  ) : (
                      // Drill View
                      renderVerticalListDrill(
                          `Root Mastery: ${selectedMorph.root}`,
                          selectedMorph.words.map(w => ({
                              display: renderHighlightedWord(w.word, selectedMorph.root),
                              raw: w.word,
                              subtitle: w.definition
                          })),
                          () => setSelectedMorph(null)
                      )
                  )
              )}
          </div>
        ) : (
          // --- Standard Exercise View (Keep Existing Logic) ---
          <div className="w-full bg-white rounded-[40px] p-10 shadow-xl border border-slate-100 min-h-[400px] flex flex-col justify-between animate-in fade-in duration-300">
             {sessionWords[currentIndex] ? (
               <>
                 <div>
                    <div className="flex justify-between items-center mb-10">
                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest">
                            Progress: {currentIndex + 1} / {sessionWords.length}
                        </span>
                        {activeTab === 'WORD' && wordMode === 'SEQUENTIAL' && (
                            <div className="flex gap-1.5">
                                {steps.map((_, i) => (
                                    <div key={i} className={`w-10 h-2 rounded-full transition-all duration-500 ${i <= currentStepIdx ? 'bg-indigo-500' : 'bg-slate-100'}`}></div>
                                ))}
                            </div>
                        )}
                    </div>

                    {activeTab === 'SENTENCE' ? (
                        <h3 className="text-2xl italic text-slate-600 leading-relaxed text-center font-medium">
                            {sessionWords[currentIndex].contextSentence}
                        </h3>
                    ) : (
                        <div className="text-center">
                            {currentStep === 'COPY' && (
                                <div className="space-y-2">
                                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Visual Copy</span>
                                    <h3 className="text-6xl font-black text-indigo-900 tracking-tighter">{currentWord.word}</h3>
                                </div>
                            )}
                            {currentStep === 'TRANSLATE' && (
                                <div className="space-y-2">
                                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Recall Polish</span>
                                    <h3 className="text-5xl font-black text-slate-800 tracking-tight">{currentWord.definition}</h3>
                                </div>
                            )}
                            {currentStep === 'CLOZE' && (
                                <div className="space-y-2">
                                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Context Stabilization</span>
                                    <p className="text-2xl italic text-slate-600 leading-relaxed px-4">
                                        "{currentWord.contextSentence.replace(new RegExp(`\\b${currentWord.word}\\b`, 'gi'), "____")}"
                                    </p>
                                </div>
                            )}
                            {currentStep === 'LISTEN' && (
                                <div className="space-y-4">
                                    <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">Aural Verification</span>
                                    <button onClick={() => speakText(currentWord.word)} className="w-20 h-20 bg-indigo-50 text-indigo-600 rounded-full hover:bg-indigo-100 transition-all flex items-center justify-center mx-auto shadow-inner text-2xl">
                                        <i className="fas fa-volume-up"></i>
                                    </button>
                                </div>
                            )}
                        </div>
                    )}
                 </div>
                 <div className="relative mt-12">
                    <input autoFocus type="text" value={userInput} onChange={handleInputChange} className="w-full bg-slate-50 border-b-4 focus:border-indigo-500 rounded-2xl py-8 px-4 text-4xl font-black text-center outline-none transition-all text-indigo-900" placeholder="Type pattern..." disabled={isSuccess} />
                    {isSuccess && <div className="absolute inset-0 flex items-center justify-center bg-white/80 rounded-2xl animate-in fade-in"><i className="fas fa-cookie text-amber-500 text-5xl"></i></div>}
                 </div>
               </>
             ) : (
               <div className="flex flex-col items-center justify-center h-full text-slate-300 font-bold space-y-4">
                 <i className="fas fa-box-open text-5xl"></i>
                 <p>All items digested.</p>
               </div>
             )}
          </div>
        )}
      </div>
    </div>
  );
};

export default Exercise;
