
import React from 'react';
import { Passage } from '../types';

interface Props {
  passages: Passage[];
  onFeast: (p: Passage) => void;
}

const Library: React.FC<Props> = ({ passages, onFeast }) => {
  if (passages.length === 0) return (
    <div className="h-[60vh] flex flex-col items-center justify-center text-center opacity-50">
      <i className="fas fa-book-open text-6xl mb-4 text-slate-300"></i>
      <h2 className="text-xl font-bold">Your Library is Empty</h2>
      <p>Go to Forager to start collecting passages.</p>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-black text-indigo-900 tracking-tight">Passage Archive</h2>
          <p className="text-slate-500">Transform full articles into a grand feast for your pet.</p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {passages.map(p => (
          <div key={p.id} className="bg-white p-6 rounded-3xl border border-slate-100 hover:shadow-xl transition-all group flex flex-col">
            <div className="flex justify-between items-start mb-4">
              <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">{new Date(p.createdAt).toLocaleDateString()}</span>
              <div className="bg-amber-100 text-amber-600 px-2 py-0.5 rounded text-[9px] font-bold">FEAST POTENTIAL</div>
            </div>
            <h3 className="text-xl font-bold text-slate-800 mb-3 group-hover:text-indigo-600 transition-colors">{p.title}</h3>
            <p className="text-sm text-slate-500 line-clamp-3 leading-relaxed mb-6 flex-grow">{p.content}</p>
            <button 
              onClick={() => onFeast(p)}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white py-4 rounded-2xl font-black text-sm transition-all shadow-lg shadow-indigo-100 flex items-center justify-center gap-2"
            >
              <i className="fas fa-utensils"></i>
              Start Grand Feast
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Library;
