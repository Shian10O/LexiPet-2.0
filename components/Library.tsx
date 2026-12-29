import { tUi } from "../services/interfaceLanguage";

import React from 'react';
import { Passage } from '../types';
import PassagePracticeActions from './PassagePracticeActions';

interface Props {
  passages: Passage[];
  onRead?: (p:Passage)=>void;
  onFeast: (p: Passage) => void;
  onWriting:(p:Passage)=>void;
}

const Library: React.FC<Props> = ({ passages, onFeast, onWriting, onRead }) => {
  if (passages.length === 0) return (
    <div className="h-[60vh] flex flex-col items-center justify-center text-center opacity-50">
      <i className="fas fa-book-open text-6xl mb-4 text-slate-300"></i>
      <h2 className="text-xl font-bold">{tUi("No saved passages yet")}</h2>
      <p>{tUi("Collect passages in Forage. Manage the originals here.")}</p>
    </div>
  );

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h2 className="text-3xl font-black text-indigo-900 tracking-tight">{tUi("Passage Archive")}</h2>
          <p className="text-slate-500">{tUi("Your saved passages. Grand Feast is an optional full-passage typing practice.")}</p>
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {passages.map(p => (
          <div key={p.id} className="bg-white p-6 rounded-3xl border border-slate-100 hover:shadow-xl transition-all group flex flex-col">
            <div className="flex justify-between items-start mb-4">
              <span className="text-[10px] font-black text-indigo-400 uppercase tracking-widest">{new Date(p.createdAt).toLocaleDateString()}</span>
            </div>
            <button type="button" className="text-left" onClick={()=>onRead?.(p)} aria-label={"Read "+p.title}><h3 className="text-xl font-bold text-slate-800 mb-3 group-hover:text-indigo-600 transition-colors">{p.title}</h3>
            <p className="text-sm text-slate-500 line-clamp-3 leading-relaxed mb-6 flex-grow">{p.content}</p></button>
            <PassagePracticeActions passage={p} onFeast={onFeast} onWriting={onWriting}/>
          </div>
        ))}
      </div>
    </div>
  );
};

export default Library;
