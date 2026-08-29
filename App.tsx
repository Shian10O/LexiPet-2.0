
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { AppMode, CapturedWord, PetStats, PetState, Passage, ErrorRecord } from './types';
import Reader from './components/Reader';
import FeedingDigestion from './components/FeedingDigestion';
import Archive from './components/Archive';
import Exercise from './components/Exercise';
import PetStatusPanel from './components/PetStatusPanel';
import VirtualKeyboard from './components/VirtualKeyboard';
import WritingClinic from './components/WritingClinic';
import { stopAllAudio, checkQuotaStatus } from './services/geminiService';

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
  state: PetState.HAPPY,
  name: "Lexi",
  errorRecords: [],
  focusWords: [] // New focus words list
};

const App: React.FC = () => {
  const [mode, setMode] = useState<AppMode>('READER');
  const [activePassage, setActivePassage] = useState<Passage | null>(null);
  const [exerciseTarget, setExerciseTarget] = useState<CapturedWord | null>(null);
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [nextCharHint, setNextCharHint] = useState<string | undefined>();
  const [isQuotaLimited, setIsQuotaLimited] = useState(false);
  
  const [sessionErrors, setSessionErrors] = useState<ErrorRecord[]>([]);
  
  const [exerciseInitialTab, setExerciseInitialTab] = useState<'WORD' | 'SENTENCE' | 'MUSCLE_MEMORY'>('WORD');
  
  const [passages, setPassages] = useState<Passage[]>(() => {
    const saved = localStorage.getItem('lexipet_passages');
    return saved ? JSON.parse(saved) : [];
  });
  const [capturedWords, setCapturedWords] = useState<CapturedWord[]>(() => {
    const saved = localStorage.getItem('lexipet_words');
    return saved ? JSON.parse(saved) : [];
  });
  const [petStats, setPetStats] = useState<PetStats>(() => {
    const saved = localStorage.getItem('lexipet_stats');
    return saved ? JSON.parse(saved) : INITIAL_PET_STATS;
  });

  useEffect(() => {
    stopAllAudio();
    setIsQuotaLimited(checkQuotaStatus());
    
    if (mode === 'READER' || mode === 'ARCHIVE') {
      setShowKeyboard(false);
    } else {
      setShowKeyboard(true);
    }

    if (mode === 'FEEDING' && !activePassage && sessionErrors.length > 0) {
        // Optional: clear session errors here if needed
    }
  }, [mode]);

  const handleSetMode = (newMode: AppMode) => {
      if (newMode === 'FEEDING' && mode !== 'FEEDING') {
          setSessionErrors([]);
      }
      setMode(newMode);
  };

  useEffect(() => {
    localStorage.setItem('lexipet_passages', JSON.stringify(passages));
    localStorage.setItem('lexipet_words', JSON.stringify(capturedWords));
    localStorage.setItem('lexipet_stats', JSON.stringify(petStats));
  }, [passages, capturedWords, petStats]);

  useEffect(() => {
    const tick = () => {
      setPetStats(prev => {
        const hoursSinceActive = (Date.now() - prev.lastInteractionAt) / (1000 * 60 * 60);
        const newHunger = Math.max(0, prev.hunger - 0.3); 
        const newHappiness = Math.max(0, prev.happiness - (hoursSinceActive > 5 ? 1 : 0.1));
        
        let newVitality = prev.vitality;
        const lastErrorTime = prev.errorRecords[0]?.timestamp || 0;
        const timeSinceError = Date.now() - lastErrorTime;
        if (timeSinceError > 1000 * 60 * 60) {
            newVitality = Math.min(100, prev.vitality + 1);
        }

        let newState = prev.state;
        const currentDigestionHealth = 100 - prev.digestion;
        const isDetoxedToday = (Date.now() - prev.lastDetoxAt) < (24 * 60 * 60 * 1000);
        const sicknessThreshold = isDetoxedToday ? 20 : 50;

        if (prev.state !== PetState.PLAYING) {
           if (currentDigestionHealth < sicknessThreshold) newState = PetState.BLOATED;
           else if (newHunger < 20) newState = PetState.HUNGRY;
           else if (newHappiness < 30) newState = PetState.LONELY;
           else if (hoursSinceActive > 12) newState = PetState.SLEEPING;
           else newState = PetState.HAPPY;
        }

        return { ...prev, hunger: newHunger, happiness: newHappiness, vitality: newVitality, state: newState };
      });
      setIsQuotaLimited(checkQuotaStatus());
    };
    const timer = setInterval(tick, 30000);
    return () => clearInterval(timer);
  }, []);

  const handleCapture = useCallback((word: CapturedWord) => {
    setCapturedWords(prev => [word, ...prev]);
    setPetStats(prev => ({ 
      ...prev, 
      digestion: Math.min(100, prev.digestion + 5),
      lastInteractionAt: Date.now(),
      happiness: Math.min(100, prev.happiness + 2) 
    }));
  }, []);

  const handleSavePassage = useCallback((title: string, content: string) => {
    setPassages(prev => {
      const exists = prev.some(p => p.content.trim() === content.trim());
      if (exists) return prev;
      const newPassage: Passage = { id: crypto.randomUUID(), title, content, createdAt: Date.now() };
      return [newPassage, ...prev];
    });
  }, []);

  const handleTypingError = useCallback((error: ErrorRecord) => {
    setSessionErrors(prev => [...prev, error]); 

    setPetStats(prev => {
      const errorCountForWord = prev.errorRecords.filter(e => e.targetWord === error.targetWord).length + 1;
      const isChronic = errorCountForWord > 3;

      // Auto-add to Focus Words if chronic > 3 and not already in list
      let newFocusWords = prev.focusWords || [];
      if (isChronic && !newFocusWords.includes(error.targetWord)) {
          newFocusWords = [...newFocusWords, error.targetWord];
      }

      const vitalityPenalty = isChronic ? 2 : 0.1;

      return {
        ...prev,
        errorRecords: [error, ...prev.errorRecords].slice(0, 1000), 
        digestion: Math.min(100, prev.digestion + 1.2), 
        vitality: Math.max(0, (prev.vitality || 100) - vitalityPenalty),
        focusWords: newFocusWords
      };
    });
  }, []);

  const handleFinishReview = useCallback((wordIds: string[], isFeast: boolean = false) => {
    setCapturedWords(prev => prev.map(w => 
      wordIds.includes(w.id) ? { ...w, isReviewed: true, reviewedAt: Date.now() } : w
    ));

    setPetStats(prev => {
      const currentDigestionHealth = 100 - prev.digestion;
      const isDetoxedToday = (Date.now() - prev.lastDetoxAt) < (24 * 60 * 60 * 1000);
      const sicknessThreshold = isDetoxedToday ? 20 : 50;
      const isBloated = currentDigestionHealth < sicknessThreshold;
      
      let expGain = isBloated ? 0 : (isFeast ? 15 : 5 * wordIds.length);
      let hungerGain = isFeast ? 8 : 4 * wordIds.length;
      let newExp = prev.exp + expGain;
      let newLevel = prev.level;
      let newNextLevelExp = prev.nextLevelExp;

      if (newExp >= prev.nextLevelExp) {
        newLevel += 1;
        newExp -= prev.nextLevelExp;
        newNextLevelExp = Math.floor(prev.nextLevelExp * 1.3);
      }

      return {
        ...prev,
        level: newLevel,
        exp: newExp,
        nextLevelExp: newNextLevelExp,
        hunger: Math.min(100, prev.hunger + hungerGain),
        happiness: Math.min(100, prev.happiness + 5),
        lastFedAt: Date.now(),
        lastInteractionAt: Date.now(),
      };
    });
  }, []);

  const handleExerciseComplete = useCallback((recoveredDigestion: number = 15) => {
    setPetStats(prev => ({
      ...prev,
      digestion: Math.max(0, prev.digestion - recoveredDigestion),
      happiness: Math.min(100, prev.happiness + 15),
      lastInteractionAt: Date.now(),
      lastDetoxAt: Date.now(), 
      state: PetState.HAPPY
    }));
    setExerciseTarget(null);
  }, []);

  const unreviewedWords = useMemo(() => capturedWords.filter(w => !w.isReviewed), [capturedWords]);
  const reviewedWords = useMemo(() => capturedWords.filter(w => w.isReviewed), [capturedWords]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50 text-slate-900">
      {isQuotaLimited && (
        <div className="fixed top-0 left-0 w-full bg-red-600 text-white py-1.5 px-4 z-[100] text-[10px] font-black uppercase tracking-[0.2em] text-center shadow-lg">
          <i className="fas fa-exclamation-circle mr-2"></i> Metabolic Link Saturated (Quota Exhausted) - Limited Insight Functions Enabled
        </div>
      )}
      
      <div className="w-full md:w-80 bg-white border-b md:border-r border-slate-200 p-6 flex flex-col gap-6 shrink-0 z-20">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg">
            <i className="fas fa-paw text-xl"></i>
          </div>
          <h1 className="text-2xl font-bold text-indigo-900 tracking-tight">LexiPet</h1>
        </div>

        <PetStatusPanel stats={petStats} />

        <nav className="flex flex-col gap-1.5">
          <button 
            onClick={() => { handleSetMode('READER'); setActivePassage(null); }} 
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === 'READER' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-plus-circle w-5"></i> Forager
          </button>
          
          <button 
            onClick={() => { handleSetMode('FEEDING'); setActivePassage(null); setExerciseInitialTab('WORD'); }} 
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === 'FEEDING' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-utensils w-5"></i> Feeding & Digestion
            {unreviewedWords.length > 0 && (
              <span className="ml-auto bg-amber-500 text-white text-[10px] px-2 py-0.5 rounded-full">{unreviewedWords.length}</span>
            )}
          </button>

          <button 
            onClick={() => { handleSetMode('EXERCISE'); setActivePassage(null); setExerciseInitialTab('WORD'); }} 
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === 'EXERCISE' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-dumbbell w-5"></i> Exercise Room
          </button>

          <button 
            onClick={() => { handleSetMode('ARCHIVE'); setActivePassage(null); }} 
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === 'ARCHIVE' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-archive w-5"></i> Archive
          </button>

          <button 
            onClick={() => { handleSetMode('WRITING_CLINIC'); setActivePassage(null); }} 
            className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${mode === 'WRITING_CLINIC' ? 'bg-indigo-50 text-indigo-700 font-bold' : 'text-slate-500 hover:bg-slate-50'}`}
          >
            <i className="fas fa-pen-nib w-5"></i> Writing Clinic
          </button>
        </nav>
      </div>

      <main className={`flex-1 overflow-y-auto p-4 md:p-8 transition-all ${isQuotaLimited ? 'pt-12 md:pt-14' : ''}`}>
        {mode === 'READER' && (
          <Reader onCapture={handleCapture} onSavePassage={handleSavePassage} capturedWords={capturedWords} />
        )}

        {mode === 'FEEDING' && (
          <FeedingDigestion 
            unreviewedWords={unreviewedWords}
            activePassage={activePassage}
            petStats={petStats}
            sessionErrors={sessionErrors}
            onFinishReview={handleFinishReview}
            onCaptureWord={handleCapture}
            capturedWordList={capturedWords}
            onProgress={(char) => setNextCharHint(char)}
            onError={handleTypingError}
            onReviewNow={(w) => {
                setExerciseTarget(w);
                handleSetMode('EXERCISE');
                setExerciseInitialTab('WORD');
            }}
            onCompleteFeast={() => { 
              setActivePassage(null); 
              setPetStats(p => ({ ...p, hunger: Math.min(100, p.hunger + 15), exp: p.exp + ( (100-p.digestion) < 50 ? 0 : 50 ) })); 
            }}
            onGymGo={(tab) => {
              setExerciseInitialTab(tab || 'WORD');
              handleSetMode('EXERCISE');
            }}
            onDetoxComplete={(recovery) => handleExerciseComplete(recovery)}
          />
        )}

        {mode === 'EXERCISE' && (
          <Exercise 
            words={reviewedWords} 
            targetWord={exerciseTarget}
            petStats={petStats}
            initialTab={exerciseInitialTab}
            onProgress={(char) => setNextCharHint(char)}
            onComplete={handleExerciseComplete} 
          />
        )}

        {mode === 'ARCHIVE' && (
          <Archive 
            words={reviewedWords}
            passages={passages}
            onFeast={(p) => { setActivePassage(p); handleSetMode('FEEDING'); }}
            onReviewWord={(w) => { 
              setExerciseTarget(w);
              handleSetMode('EXERCISE');
              setExerciseInitialTab('WORD');
            }} 
          />
        )}

        {mode === 'WRITING_CLINIC' && (
          <WritingClinic 
            passages={passages}
            onComplete={(expReward) => {
              setPetStats(prev => {
                let newExp = prev.exp + expReward;
                let newLevel = prev.level;
                let newNextLevelExp = prev.nextLevelExp;
                if (newExp >= prev.nextLevelExp) {
                  newLevel += 1;
                  newExp -= prev.nextLevelExp;
                  newNextLevelExp = Math.floor(prev.nextLevelExp * 1.3);
                }
                return {
                  ...prev,
                  level: newLevel,
                  exp: newExp,
                  nextLevelExp: newNextLevelExp
                };
              });
            }}
          />
        )}
      </main>

      <VirtualKeyboard 
        isVisible={showKeyboard} 
        onClose={() => setShowKeyboard(false)} 
        nextChar={nextCharHint}
        petState={petStats.state}
      />
    </div>
  );
};

export default App;
