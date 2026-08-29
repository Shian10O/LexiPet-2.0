
import React, { useState, useEffect, useMemo } from 'react';
import { CapturedWord, PetStats, Passage, ErrorRecord } from '../types';
import TypingGym from './TypingGym';
import { analyzeMorphology, MorphologyOption } from '../services/geminiService';

interface Props {
  unreviewedWords: CapturedWord[];
  activePassage: Passage | null;
  petStats: PetStats;
  onFinishReview: (wordIds: string[], isFeast?: boolean) => void;
  onCaptureWord: (word: CapturedWord) => void;
  capturedWordList: CapturedWord[];
  onProgress: (char: string) => void;
  onError: (error: ErrorRecord) => void;
  onReviewNow: (word: CapturedWord) => void;
  onCompleteFeast: () => void;
  onGymGo: (tab?: 'MUSCLE_MEMORY') => void;
  onDetoxComplete: (recovery: number) => void;
  sessionErrors: ErrorRecord[]; 
}

const KEYBOARD_LAYOUT = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M']
];

const FeedingDigestion: React.FC<Props> = (props) => {
  const [activeTab, setActiveTab] = useState<'FEEDING' | 'DIGESTION'>('FEEDING');
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  
  // Digestion State
  const [morphologyOptions, setMorphologyOptions] = useState<MorphologyOption[]>([]);
  const [selectedOption, setSelectedOption] = useState<MorphologyOption | null>(null);
  
  // Drill State (active only when selectedOption is set)
  const [drillIndex, setDrillIndex] = useState(0);
  const [userInput, setUserInput] = useState("");
  const [isDrillSuccess, setIsDrillSuccess] = useState(false);

  const digestionHealth = 100 - props.petStats.digestion;

  // Auto-switch logic
  const handleFinishReviewBatch = (wordIds: string[], isFeast?: boolean) => {
    props.onFinishReview(wordIds, isFeast);
    if (props.unreviewedWords.length <= wordIds.length && !props.activePassage) {
        startDigestionAnalysis();
    }
  };

  const handleCompleteFeastLocal = () => {
    props.onCompleteFeast();
    startDigestionAnalysis();
  };

  const startDigestionAnalysis = async () => {
    setActiveTab('DIGESTION');
    if (props.sessionErrors.length === 0) return; 
    
    setIsAnalyzing(true);
    try {
      // Analyze and get MULTIPLE options
      const options = await analyzeMorphology(props.sessionErrors);
      setMorphologyOptions(options);
      setSelectedOption(null); // Ensure we start at selection screen
    } catch (e) {
      console.error(e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleSelectOption = (option: MorphologyOption) => {
    setSelectedOption(option);
    setDrillIndex(0);
    setUserInput("");
  };

  const handleBackToOptions = () => {
    setSelectedOption(null);
    setUserInput("");
  };

  const handleDrillType = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setUserInput(val);
    
    if (!selectedOption) return;
    const target = selectedOption.words[drillIndex].word;
    
    if (val.trim().toLowerCase() === target.toLowerCase()) {
      setIsDrillSuccess(true);
      setTimeout(() => {
        setIsDrillSuccess(false);
        setUserInput("");
        if (drillIndex < selectedOption.words.length - 1) {
            setDrillIndex(prev => prev + 1);
        } else {
            // Completed ONE root drill
            props.onDetoxComplete(15); 
            // Return to options to pick another or finish
            handleBackToOptions(); 
            // Mark this option as done visually? (Optional optimization: remove it from list)
            setMorphologyOptions(prev => prev.filter(o => o.root !== selectedOption.root));
        }
      }, 800);
    }
  };

  // Improved Highlighting logic
  const renderHighlightedWord = (word: string, root: string) => {
    // Escape regex characters in root to avoid crashes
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

  // Session Heatmap Logic
  const sessionErrorWeights = useMemo(() => {
    const map: Record<string, number> = {};
    props.sessionErrors.forEach(e => {
        const c = e.targetChar.toUpperCase();
        map[c] = (map[c] || 0) + 1;
    });
    return map;
  }, [props.sessionErrors]);

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex bg-white p-1.5 rounded-2xl shadow-sm border border-slate-100 mb-8 max-w-sm mx-auto">
        <button 
          onClick={() => setActiveTab('FEEDING')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'FEEDING' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          Feeding
        </button>
        <button 
          onClick={() => setActiveTab('DIGESTION')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'DIGESTION' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          Digestion
        </button>
      </div>

      {activeTab === 'FEEDING' ? (
        <TypingGym 
          words={props.unreviewedWords}
          passage={props.activePassage}
          petState={props.petStats.state}
          onFinishReview={handleFinishReviewBatch}
          onCaptureWord={props.onCaptureWord}
          capturedWordList={props.capturedWordList}
          onProgress={props.onProgress}
          onError={props.onError}
          onReviewNow={props.onReviewNow}
          onCompleteFeast={handleCompleteFeastLocal}
        />
      ) : (
        <div className="max-w-2xl mx-auto space-y-8 animate-in fade-in duration-500">
          <div className="bg-white rounded-[40px] border border-slate-100 shadow-xl p-10 min-h-[500px]">
            {/* Header / Health Status */}
            {!selectedOption && (
                <div className="text-center mb-10">
                    <div className={`text-7xl mb-6 inline-block transition-all duration-700 ${digestionHealth < 50 ? 'grayscale brightness-75 rotate-12' : ''}`}>
                    {digestionHealth < 30 ? "🤮" : digestionHealth < 50 ? "🤢" : "🧬"}
                    </div>
                    <h2 className="text-2xl font-black text-indigo-900 mb-2">Metabolic Status</h2>
                    <div className="max-w-xs mx-auto mb-8">
                    <div className="w-full bg-slate-100 h-5 rounded-full overflow-hidden border border-slate-200 shadow-inner">
                        <div 
                        className={`h-full transition-all duration-1000 ${digestionHealth < 50 ? 'bg-amber-400' : 'bg-green-400'}`} 
                        style={{ width: `${digestionHealth}%` }}
                        />
                    </div>
                    </div>

                    {/* Session Heatmap (Only show on selection screen) */}
                    {props.sessionErrors.length > 0 && (
                        <div className="mb-8 animate-in fade-in">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-4">Acute Indigestion Source</span>
                            <div className="flex flex-col gap-1 bg-slate-50 p-4 rounded-3xl border border-slate-100 items-center">
                                {KEYBOARD_LAYOUT.map((row, i) => (
                                    <div key={i} className="flex justify-center gap-1" style={{ paddingLeft: i*10 }}>
                                        {row.map(char => {
                                            const weight = sessionErrorWeights[char] || 0;
                                            let colorClass = 'bg-white text-slate-300 border-slate-100';
                                            if (weight > 3) colorClass = 'bg-red-500 text-white border-red-400 animate-pulse';
                                            else if (weight > 0) colorClass = 'bg-red-300 text-white border-red-200';
                                            return <div key={char} className={`w-6 h-6 rounded flex items-center justify-center font-bold text-[10px] border-b ${colorClass}`}>{char}</div>;
                                        })}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {/* Analysis Loading State */}
            {isAnalyzing ? (
               <div className="flex flex-col items-center py-20">
                   <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
                   <p className="mt-6 text-xs font-black text-slate-400 uppercase tracking-widest animate-pulse">Scanning Molecular Structure...</p>
               </div>
            ) : selectedOption ? (
                // --- PHASE 2: DRILL VIEW ---
                <div className="space-y-6 animate-in slide-in-from-right-8">
                    <button onClick={handleBackToOptions} className="flex items-center gap-2 text-slate-400 hover:text-indigo-600 transition-colors text-sm font-bold mb-4">
                        <i className="fas fa-arrow-left"></i> Back to Compounds
                    </button>

                    <div className="bg-indigo-50 p-8 rounded-3xl border border-indigo-100 text-center relative overflow-hidden">
                        <div className="absolute top-0 right-0 p-4 opacity-10 text-indigo-900 text-9xl font-black select-none pointer-events-none -mt-4 -mr-4">
                            {selectedOption.root}
                        </div>
                        <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest block mb-2">Active Compound</span>
                        <h3 className="text-3xl font-black text-indigo-900 mb-2">
                           {selectedOption.root}
                        </h3>
                        <p className="text-slate-600 font-medium italic">"{selectedOption.rootMeaning}"</p>
                    </div>

                    <div className="bg-white rounded-3xl border border-slate-100 overflow-hidden shadow-sm">
                        {selectedOption.words.map((item, idx) => {
                            const isActive = idx === drillIndex;
                            const isDone = idx < drillIndex;
                            return (
                                <div key={idx} className={`p-5 border-b border-slate-50 flex items-center justify-between transition-all duration-300 ${isActive ? 'bg-slate-50 shadow-inner' : 'opacity-50'}`}>
                                    <div className="flex items-center gap-5">
                                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-black shadow-sm transition-all ${isDone ? 'bg-green-500 text-white scale-110' : isActive ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-400'}`}>
                                            {isDone ? <i className="fas fa-check"></i> : idx + 1}
                                        </div>
                                        <div>
                                            <p className="text-xl font-bold text-slate-800 tracking-tight">
                                                {renderHighlightedWord(item.word, selectedOption.root)}
                                            </p>
                                            <p className="text-xs text-slate-500 font-medium mt-0.5">{item.definition}</p>
                                        </div>
                                    </div>
                                    {isActive && (
                                        <input 
                                            autoFocus
                                            value={userInput}
                                            onChange={handleDrillType}
                                            className={`w-40 bg-white border-2 rounded-xl px-3 py-2 outline-none text-right font-bold text-indigo-900 shadow-sm transition-all ${isDrillSuccess ? 'border-green-500 text-green-600 ring-2 ring-green-100' : 'border-indigo-100 focus:border-indigo-400'}`}
                                            placeholder="Type..."
                                        />
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            ) : morphologyOptions.length > 0 ? (
                // --- PHASE 1: SELECTION CARDS ---
                <div className="space-y-6 animate-in slide-in-from-bottom-4">
                     <div className="text-center mb-6">
                        <h3 className="text-xl font-black text-slate-800">Detected Indigestible Elements</h3>
                        <p className="text-sm text-slate-400 mt-1">Select a compound to break down.</p>
                     </div>

                     <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {morphologyOptions.map((opt, i) => (
                            <div 
                                key={i}
                                onClick={() => handleSelectOption(opt)}
                                className="group bg-white p-6 rounded-3xl border border-slate-200 hover:border-indigo-500 hover:shadow-xl hover:shadow-indigo-100/50 cursor-pointer transition-all relative overflow-hidden active:scale-95"
                            >
                                <div className="absolute top-0 right-0 w-16 h-16 bg-gradient-to-br from-slate-50 to-indigo-50 rounded-bl-[40px] -mr-4 -mt-4 transition-colors group-hover:from-indigo-100 group-hover:to-indigo-200"></div>
                                
                                <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-1 block group-hover:text-indigo-400">Root / Affix</span>
                                <h4 className="text-3xl font-black text-slate-800 mb-2 group-hover:text-indigo-900">{opt.root}</h4>
                                <p className="text-sm text-slate-500 italic mb-4">"{opt.rootMeaning}"</p>
                                
                                <div className="flex items-center justify-between mt-4 pt-4 border-t border-slate-50">
                                    <div className="flex -space-x-2">
                                        <div className="w-6 h-6 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[8px] font-bold text-slate-400">Aa</div>
                                        <div className="w-6 h-6 rounded-full bg-slate-100 border-2 border-white flex items-center justify-center text-[8px] font-bold text-slate-400">Bb</div>
                                        <div className="w-6 h-6 rounded-full bg-indigo-100 border-2 border-white flex items-center justify-center text-[8px] font-bold text-indigo-600">+{opt.words.length}</div>
                                    </div>
                                    <span className="text-xs font-bold text-indigo-600 opacity-0 group-hover:opacity-100 transition-opacity transform translate-x-2 group-hover:translate-x-0">
                                        Dissolve <i className="fas fa-arrow-right ml-1"></i>
                                    </span>
                                </div>
                            </div>
                        ))}
                     </div>

                     <div className="text-center pt-4">
                        <button 
                            onClick={startDigestionAnalysis} 
                            className="text-xs font-black text-slate-400 uppercase tracking-widest hover:text-indigo-500 transition-colors flex items-center justify-center gap-2 mx-auto"
                        >
                            <i className="fas fa-sync-alt"></i> Load More Patterns
                        </button>
                     </div>
                </div>
            ) : (
                // --- INTRO / EMPTY STATE ---
                <div className="text-center space-y-6 py-10">
                    {props.sessionErrors.length === 0 ? (
                        <div>
                            <i className="fas fa-check-circle text-5xl text-green-400 mb-4"></i>
                            <p className="text-slate-500 font-bold">Perfect digestion! No acute errors detected.</p>
                        </div>
                    ) : (
                         <div className="space-y-4">
                             <p className="text-slate-500">Unprocessed elements detected in recent intake.</p>
                             <button 
                                onClick={startDigestionAnalysis}
                                className="bg-indigo-600 hover:bg-indigo-700 text-white px-10 py-4 rounded-2xl font-black text-lg transition-all shadow-xl shadow-indigo-200 active:scale-95"
                            >
                                <i className="fas fa-microscope mr-2"></i> Analyze Indigestion
                            </button>
                         </div>
                    )}
                </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FeedingDigestion;
