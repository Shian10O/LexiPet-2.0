
import React, { useState, useEffect } from 'react';
import { WordAnalysis } from '../types';
import { speakText, analyzeWord } from '../services/geminiService';

interface Props {
  analysis: WordAnalysis;
  onClose: () => void;
  onCapture?: (analysis: WordAnalysis) => void;
  onReview?: () => void;
  mode: 'FORAGE' | 'HINT' | 'COLLECTION';
  isAlreadyCaptured?: boolean;
  contextSentence?: string; // Passed from parent if missing in analysis
}

const WordAnalysisModal: React.FC<Props> = ({ analysis: initialAnalysis, onClose, onCapture, onReview, mode, isAlreadyCaptured, contextSentence }) => {
  const [analysis, setAnalysis] = useState<WordAnalysis>(initialAnalysis);
  const [isLoadingDeep, setIsLoadingDeep] = useState(false);
  const isHint = mode === 'HINT' || mode === 'COLLECTION';

  // Automatically "Deepen" the analysis if we are in detailed view and data is shallow
  useEffect(() => {
    const fetchDeepData = async () => {
      if (isHint && (!analysis.morphology || analysis.morphology.includes('available in Deep Insight'))) {
        setIsLoadingDeep(true);
        try {
          const deepData = await analyzeWord(analysis.word, contextSentence || analysis.exampleSentence || "");
          setAnalysis(deepData);
        } catch (err) {
          console.error("Deepening failed", err);
        } finally {
          setIsLoadingDeep(false);
        }
      }
    };
    fetchDeepData();
  }, [isHint, analysis.word, contextSentence]);
  
  return (
    <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-xl z-[60] flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-2xl rounded-[40px] shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300 border border-slate-100" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div className="bg-indigo-600 p-8 text-white relative">
          <button onClick={onClose} className="absolute top-6 right-6 hover:bg-white/20 w-10 h-10 rounded-full transition-colors flex items-center justify-center">
            <i className="fas fa-times text-xl"></i>
          </button>
          <div className="space-y-2">
            <span className="text-indigo-200 text-xs font-black uppercase tracking-widest block">Linguistic Profile</span>
            <div className="flex items-center gap-4">
              <h2 className="text-5xl font-black tracking-tighter">{analysis.word}</h2>
              <button 
                onClick={() => speakText(analysis.word)}
                className="w-12 h-12 bg-white/10 hover:bg-white/20 rounded-2xl flex items-center justify-center transition-all shadow-inner border border-white/10"
              >
                <i className="fas fa-volume-up text-xl"></i>
              </button>
            </div>
            <div className="flex items-center gap-2">
               <span className="bg-white/20 px-4 py-1 rounded-full text-xs font-mono font-bold tracking-widest">{analysis.phonetic}</span>
            </div>
          </div>
        </div>

        <div className="p-8 space-y-8 max-h-[65vh] overflow-y-auto custom-scrollbar bg-white">
          {isLoadingDeep ? (
            <div className="py-20 flex flex-col items-center justify-center gap-4">
              <div className="w-8 h-8 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin"></div>
              <p className="text-sm font-bold text-slate-400 animate-pulse uppercase tracking-widest">Enhancing Lexical Data...</p>
            </div>
          ) : (
            <>
              {/* Top Section: Semantic Essence */}
              <section className="bg-indigo-50/50 p-7 rounded-[32px] border border-indigo-100 shadow-sm shadow-indigo-50/50">
                <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-3 flex items-center gap-2">
                  <i className="fas fa-book-open"></i> Semantic Essence
                </h4>
                <p className="text-xl font-medium text-slate-800 leading-relaxed font-sans">
                  {analysis.definition}
                </p>
              </section>

              {/* Middle Section: Split Columns */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Morphology & Origins */}
                <section className="bg-slate-50 p-6 rounded-[32px] border border-slate-100 flex flex-col">
                  <h4 className="text-[10px] font-black text-indigo-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <i className="fas fa-dna"></i> Morphology & Origins
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium">
                    {analysis.morphology || "Basic info only. Use Deep Insight for details."}
                  </p>
                </section>

                {/* Usage Nuance */}
                <section className="bg-amber-50/30 p-6 rounded-[32px] border border-amber-100/50 flex flex-col">
                  <h4 className="text-[10px] font-black text-amber-600 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <i className="fas fa-comment-dots"></i> Usage & Context
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed font-medium">
                    {analysis.usageNuance || "Common context and usage patterns."}
                  </p>
                </section>
              </div>

              {/* Bottom Section: Metadata Stack */}
              <div className="pt-6 border-t border-slate-100 space-y-6">
                <div className="grid grid-cols-2 gap-6">
                  <section>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Synonyms</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {analysis.synonyms?.length > 0 ? analysis.synonyms.map(s => <span key={s} className="bg-slate-50 border border-slate-200 px-3 py-1 rounded-xl text-[11px] font-bold text-slate-600">{s}</span>) : <span className="text-slate-300 italic text-[10px]">None provided</span>}
                    </div>
                  </section>
                  <section>
                    <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3">Antonyms</h4>
                    <div className="flex flex-wrap gap-1.5">
                      {analysis.antonyms?.length > 0 ? analysis.antonyms.map(a => <span key={a} className="bg-slate-50 border border-slate-200 px-3 py-1 rounded-xl text-[11px] font-bold text-slate-600">{a}</span>) : <span className="text-slate-300 italic text-[10px]">None provided</span>}
                    </div>
                  </section>
                </div>

                {analysis.relatedWords && analysis.relatedWords.length > 0 && (
                  <section className="bg-indigo-50/30 p-5 rounded-2xl border border-indigo-100/50">
                    <h4 className="text-[10px] font-black text-indigo-400 uppercase tracking-widest mb-3">Related Branches</h4>
                    <div className="flex flex-wrap gap-2">
                      {analysis.relatedWords.map(r => <span key={r} className="bg-white border border-indigo-100 px-3 py-1 rounded-xl text-[11px] font-bold text-indigo-600 shadow-sm">{r}</span>)}
                    </div>
                  </section>
                )}

                {analysis.exampleSentence && (
                  <section className="italic text-slate-500 text-sm leading-relaxed px-2">
                    <h4 className="text-[10px] font-black text-slate-300 uppercase tracking-widest mb-1 not-italic">Example</h4>
                    "{analysis.exampleSentence}"
                  </section>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-8 bg-slate-50 border-t border-slate-100 flex gap-4">
          {!isAlreadyCaptured && onCapture ? (
             <button onClick={() => onCapture(analysis)} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-5 rounded-2xl font-black text-lg transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-3">
               <i className="fas fa-plus"></i> Forage & Collect
             </button>
          ) : mode === 'COLLECTION' && onReview ? (
            <button onClick={() => { onReview(); onClose(); }} className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-5 rounded-2xl font-black text-lg transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-3">
               <i className="fas fa-dumbbell"></i> Start Exercise
            </button>
          ) : (
            <button onClick={onClose} className="w-full bg-white border border-slate-200 text-slate-700 py-5 rounded-2xl font-black text-lg transition-all hover:bg-slate-50">
              Close
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default WordAnalysisModal;
