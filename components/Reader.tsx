
import React, { useState } from 'react';
import { quickLookup, speakText, generatePassageTitle } from '../services/geminiService';
import { CapturedWord, WordAnalysis } from '../types';
import WordAnalysisModal from './WordAnalysisModal';

interface Props {
  onCapture: (word: CapturedWord) => void;
  onSavePassage: (title: string, content: string) => void;
  capturedWords: CapturedWord[];
}

const Reader: React.FC<Props> = ({ onCapture, onSavePassage, capturedWords }) => {
  const [inputText, setInputText] = useState("");
  const [content, setContent] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [selectedQuickView, setSelectedQuickView] = useState<{ word: string, definition: string, phonetic: string } | null>(null);
  const [activeSentence, setActiveSentence] = useState("");

  const handleProcessText = async () => {
    if (!inputText.trim()) return;
    setIsAnalyzing(true);
    try {
      const title = await generatePassageTitle(inputText);
      const sentences = inputText.match(/[^.!?]+[.!?]+/g) || [inputText];
      setContent(sentences);
      onSavePassage(title, inputText);
      setInputText("");
    } catch (e) {
      console.error(e);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleProcessText();
    }
  };

  const handleWordClick = async (word: string, sentence: string) => {
    const cleanWord = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").trim();
    if (!cleanWord || cleanWord.length < 2) return;

    setIsAnalyzing(true);
    setActiveSentence(sentence);
    speakText(cleanWord);

    try {
      const result = await quickLookup(cleanWord);
      setSelectedQuickView(result);
    } catch (error) {
      console.error("Lookup failed", error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleConfirmCapture = () => {
    if (!selectedQuickView) return;
    onCapture({
      id: crypto.randomUUID(),
      word: selectedQuickView.word,
      contextSentence: activeSentence,
      definition: selectedQuickView.definition,
      analysis: {
        word: selectedQuickView.word,
        definition: selectedQuickView.definition,
        phonetic: selectedQuickView.phonetic,
        morphology: "",
        usageNuance: "",
        relatedWords: [],
        exampleSentence: "",
        synonyms: [],
        antonyms: []
      },
      capturedAt: Date.now(),
      isReviewed: false
    });
    setSelectedQuickView(null);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-100">
        <h2 className="text-xl font-bold text-indigo-900 mb-4 flex items-center gap-2">
          <i className="fas fa-feather-alt text-indigo-400"></i> New Foraging Passage
        </h2>
        {content.length === 0 ? (
          <div className="space-y-4">
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Paste article text here... (Enter to Process)"
              className="w-full h-40 p-5 bg-slate-50 border border-slate-200 rounded-2xl focus:ring-2 focus:ring-indigo-500 outline-none transition-all text-slate-700 leading-relaxed"
            />
            <div className="flex justify-end">
              <button onClick={handleProcessText} disabled={!inputText.trim()} className="bg-indigo-600 hover:bg-indigo-700 text-white px-8 py-3 rounded-xl font-bold transition-all shadow-lg shadow-indigo-100 disabled:opacity-50">
                Start Foraging
              </button>
            </div>
          </div>
        ) : (
          <div className="relative group">
            <div className="absolute -top-4 -right-4 flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
              <button onClick={() => setContent([])} className="bg-white border border-slate-200 text-red-500 w-10 h-10 rounded-full shadow-sm flex items-center justify-center hover:bg-red-50">
                <i className="fas fa-trash"></i>
              </button>
            </div>
            <div className="bg-white rounded-2xl leading-loose text-xl text-slate-700 selection:bg-indigo-100">
              {content.map((sentence, sIdx) => (
                <span key={sIdx} className="mr-1">
                  {sentence.split(/\s+/).map((word, wIdx) => {
                    const clean = word.replace(/[.,\/#!$%\^&\*;:{}=\-_`~()]/g, "").toLowerCase();
                    const captured = capturedWords.some(cw => cw.word.toLowerCase() === clean);
                    return (
                      <span
                        key={wIdx}
                        onClick={() => handleWordClick(word, sentence)}
                        className={`cursor-pointer px-1 rounded transition-colors inline-block ${captured ? 'bg-indigo-100 text-indigo-700 font-bold' : 'hover:bg-indigo-50 hover:text-indigo-600'}`}
                      >
                        {word}{' '}
                      </span>
                    );
                  })}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {isAnalyzing && (
        <div className="fixed inset-0 bg-slate-900/40 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="bg-white px-10 py-8 rounded-3xl shadow-2xl flex flex-col items-center gap-4">
            <div className="w-10 h-10 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
            <p className="font-bold text-indigo-900">Identifying...</p>
          </div>
        </div>
      )}

      {selectedQuickView && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-[60] flex items-center justify-center p-4" onClick={() => setSelectedQuickView(null)}>
           <div className="bg-white w-full max-w-sm rounded-3xl p-8 shadow-2xl animate-in zoom-in-95 duration-200" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-start mb-6">
                <div>
                  <h3 className="text-4xl font-black text-indigo-900 tracking-tighter">{selectedQuickView.word}</h3>
                  <span className="text-xs font-mono text-indigo-400 font-bold">{selectedQuickView.phonetic}</span>
                </div>
                <button onClick={() => setSelectedQuickView(null)} className="text-slate-300 hover:text-slate-500 transition-colors">
                  <i className="fas fa-times text-xl"></i>
                </button>
              </div>
              <p className="text-2xl font-bold text-slate-800 mb-8">{selectedQuickView.definition}</p>
              <button 
                onClick={handleConfirmCapture}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-2xl font-black text-lg transition-all shadow-xl shadow-indigo-100 flex items-center justify-center gap-3"
              >
                <i className="fas fa-plus"></i> Forage Word
              </button>
           </div>
        </div>
      )}
    </div>
  );
};

export default Reader;
