import React, { useState } from 'react';
import { CapturedWord, Passage } from '../types';
import Collection from './Collection';
import Library from './Library';

interface Props {
  words: CapturedWord[];
  passages: Passage[];
  onFeast: (p: Passage) => void;
  onReviewWord: (w: CapturedWord) => void;
}

const Archive: React.FC<Props> = ({ words, passages, onFeast, onReviewWord }) => {
  const [activeTab, setActiveTab] = useState<'WORDS' | 'PASSAGES'>('WORDS');

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex bg-white p-1.5 rounded-2xl shadow-sm border border-slate-100 mb-8 max-w-sm mx-auto">
        <button 
          onClick={() => setActiveTab('WORDS')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'WORDS' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          Words
        </button>
        <button 
          onClick={() => setActiveTab('PASSAGES')}
          className={`flex-1 py-2.5 rounded-xl font-bold text-sm transition-all ${activeTab === 'PASSAGES' ? 'bg-indigo-600 text-white shadow-md' : 'text-slate-500 hover:bg-slate-50'}`}
        >
          Passages
        </button>
      </div>

      {activeTab === 'WORDS' ? (
        <Collection words={words} onReviewWord={onReviewWord} />
      ) : (
        <Library passages={passages} onFeast={onFeast} />
      )}
    </div>
  );
};

export default Archive;