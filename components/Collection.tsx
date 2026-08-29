
import React, { useState } from 'react';
import { CapturedWord } from '../types';
import WordAnalysisModal from './WordAnalysisModal';

interface Props {
  words: CapturedWord[];
  // Added onReviewWord to Props to satisfy the component usage in App.tsx
  onReviewWord?: (word: CapturedWord) => void;
}

const Collection: React.FC<Props> = ({ words, onReviewWord }) => {
  const [selectedWord, setSelectedWord] = useState<CapturedWord | null>(null);

  if (words.length === 0) {
    return (
      <div className="h-[60vh] flex flex-col items-center justify-center text-center max-w-md mx-auto">
        <div className="w-20 h-20 bg-slate-100 rounded-3xl flex items-center justify-center text-slate-300 mb-6">
          <i className="fas fa-box-open text-4xl"></i>
        </div>
        <h2 className="text-2xl font-bold text-slate-800 mb-2">Empty Gallery</h2>
        <p className="text-slate-500">Your pet hasn't digested any knowledge yet. Finish your review in the Feeding Gym!</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-black text-indigo-900">Digested Knowledge</h2>
          <p className="text-slate-500 font-medium">Your collection of {words.length} refined insights.</p>
        </div>
        <div className="bg-indigo-600 text-white px-4 py-2 rounded-2xl font-bold text-sm shadow-lg">
          Mastered: {words.length}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {words.map(word => (
          <div 
            key={word.id}
            onClick={() => setSelectedWord(word)}
            className="group bg-white p-6 rounded-3xl border border-slate-100 hover:border-indigo-200 hover:shadow-xl hover:shadow-indigo-50/50 transition-all cursor-pointer relative overflow-hidden"
          >
            <div className="absolute top-0 left-0 w-1 h-full bg-indigo-100 group-hover:bg-indigo-500 transition-colors"></div>
            <div className="flex justify-between items-start mb-2">
              <h3 className="text-xl font-bold text-indigo-900">{word.word}</h3>
              <span className="text-[10px] text-slate-300 font-bold uppercase tracking-widest">
                {new Date(word.reviewedAt || Date.now()).toLocaleDateString()}
              </span>
            </div>
            <p className="text-sm text-slate-600 mb-4 line-clamp-1">{word.definition}</p>
            <div className="bg-slate-50 p-3 rounded-xl border border-slate-100 group-hover:bg-indigo-50/50 transition-colors">
              <p className="text-xs text-slate-500 italic leading-relaxed">
                "{word.contextSentence}"
              </p>
            </div>
          </div>
        ))}
      </div>

      {selectedWord && (
        <WordAnalysisModal 
          analysis={selectedWord.analysis} 
          onClose={() => setSelectedWord(null)} 
          // Link the review action to the provided onReviewWord prop
          onReview={() => onReviewWord?.(selectedWord)}
          mode="COLLECTION"
        />
      )}
    </div>
  );
};

export default Collection;
