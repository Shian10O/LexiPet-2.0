
import React, { useState, useEffect, useRef } from 'react';
import { PetState } from '../types';

interface Props {
  nextChar?: string;
  isVisible: boolean;
  onClose: () => void;
  petState: PetState;
}

const FINGER_ZONES: Record<string, string> = {
  // Pinky Zone
  'Q': 'bg-rose-100 text-rose-800',
  'A': 'bg-rose-100 text-rose-800',
  'Z': 'bg-rose-100 text-rose-800',
  'P': 'bg-rose-200 text-rose-900',
  ';': 'bg-rose-200 text-rose-900',
  '/': 'bg-rose-200 text-rose-900',
  
  // Ring Finger Zone
  'W': 'bg-amber-100 text-amber-800',
  'S': 'bg-amber-100 text-amber-800',
  'X': 'bg-amber-100 text-amber-800',
  'O': 'bg-amber-200 text-amber-900',
  'L': 'bg-amber-200 text-amber-900',
  '.': 'bg-amber-200 text-amber-900',
  
  // Middle Finger Zone
  'E': 'bg-emerald-100 text-emerald-800',
  'D': 'bg-emerald-100 text-emerald-800',
  'C': 'bg-emerald-100 text-emerald-800',
  'I': 'bg-emerald-200 text-emerald-900',
  'K': 'bg-emerald-200 text-emerald-900',
  ',': 'bg-emerald-200 text-emerald-900',
  
  // Index Finger Zone
  'R': 'bg-blue-100 text-blue-800',
  'T': 'bg-blue-100 text-blue-800',
  'F': 'bg-blue-100 text-blue-800',
  'G': 'bg-blue-100 text-blue-800',
  'V': 'bg-blue-100 text-blue-800',
  'B': 'bg-blue-100 text-blue-800',
  'Y': 'bg-blue-200 text-blue-900',
  'U': 'bg-blue-200 text-blue-900',
  'H': 'bg-blue-200 text-blue-900',
  'J': 'bg-blue-200 text-blue-900',
  'N': 'bg-blue-200 text-blue-900',
  'M': 'bg-blue-200 text-blue-900',
  
  ' ': 'bg-slate-100 text-slate-700',
};

const ROWS = [
  ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
  ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L', ';'],
  ['Z', 'X', 'C', 'V', 'B', 'N', 'M', ',', '.', '/']
];

const VirtualKeyboard: React.FC<Props> = ({ nextChar, isVisible, onClose, petState }) => {
  const [position, setPosition] = useState({ x: window.innerWidth / 2 - 150, y: window.innerHeight - 250 });
  const [scale, setScale] = useState(1);
  const [isMinimized, setIsMinimized] = useState(false);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  
  const dragRef = useRef({ isDragging: false, startX: 0, startY: 0 });

  const getPetEmoji = () => {
    switch (petState) {
      case PetState.HAPPY: return "(◕‿◕)";
      case PetState.BLOATED: return "(🤢)";
      case PetState.HUNGRY: return "(っ˘̩╭╮˘̩)っ";
      case PetState.LONELY: return "(╥﹏╥)";
      case PetState.SLEEPING: return "(－_－)zZ";
      default: return "(•_•)";
    }
  };

  useEffect(() => {
    const handleDown = (e: KeyboardEvent) => setPressedKey(e.key.toUpperCase());
    const handleUp = () => setPressedKey(null);
    window.addEventListener('keydown', handleDown);
    window.addEventListener('keyup', handleUp);
    return () => {
      window.removeEventListener('keydown', handleDown);
      window.removeEventListener('keyup', handleUp);
    };
  }, []);

  const handleDoubleClick = () => {
    // Reset position if lost
    setPosition({ x: window.innerWidth / 2 - 150, y: window.innerHeight - 350 });
    setIsMinimized(false);
  };

  const startDrag = (e: React.MouseEvent) => {
    dragRef.current = { 
      isDragging: true, 
      startX: e.clientX - position.x, 
      startY: e.clientY - position.y 
    };
    e.preventDefault();
  };

  useEffect(() => {
    const handleMove = (e: MouseEvent) => {
      if (dragRef.current.isDragging) {
        setPosition({ 
          x: Math.max(0, Math.min(window.innerWidth - 300, e.clientX - dragRef.current.startX)), 
          y: Math.max(0, Math.min(window.innerHeight - 50, e.clientY - dragRef.current.startY)) 
        });
      }
    };
    const handleEnd = () => { dragRef.current.isDragging = false; };
    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', handleEnd);
    return () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', handleEnd);
    };
  }, []);

  if (!isVisible) return null;

  const normalizedNext = nextChar?.toUpperCase() || '';

  return (
    <div 
      style={{ 
        left: isMinimized ? '50%' : position.x, 
        top: isMinimized ? 'auto' : position.y,
        bottom: isMinimized ? '20px' : 'auto',
        transform: isMinimized ? 'translateX(-50%)' : `scale(${scale})`, 
        transformOrigin: 'bottom center'
      }}
      onDoubleClick={handleDoubleClick}
      className={`fixed z-[100] transition-transform duration-100 ease-out 
        ${isMinimized ? 'w-24 h-12 rounded-full bg-slate-800 flex items-center justify-center cursor-pointer hover:scale-105 shadow-xl border border-slate-700' : 'w-auto px-4 py-3 bg-white/60 backdrop-blur-2xl border border-white/60 rounded-[30px] shadow-[0_8px_32px_rgba(0,0,0,0.1)]'} 
        select-none`}
    >
      {isMinimized ? (
        <div className="text-white text-xl flex items-center justify-center">
          <i className="fas fa-keyboard"></i>
        </div>
      ) : (
        <div className="space-y-1.5 relative">
            <div className="flex flex-col gap-1.5 items-start w-fit mx-auto">
              {ROWS.map((row, rIdx) => {
                const indentClass = rIdx === 1 ? 'ml-[12px]' : rIdx === 2 ? 'ml-[30px]' : '';
                return (
                  <div key={rIdx} className={`flex gap-1.5 ${indentClass}`}>
                    {row.map(key => {
                      const isNext = normalizedNext === key;
                      const zoneClass = FINGER_ZONES[key] || 'bg-slate-100/40 text-slate-500';
                      return (
                        <div key={key} className={`w-8 h-9 rounded-lg border-b-[3px] flex items-center justify-center text-[11px] font-bold transition-all ${zoneClass} ${pressedKey === key ? 'translate-y-0.5 border-b-0 brightness-95' : ''} ${isNext ? 'ring-2 ring-indigo-500 ring-offset-1 z-10' : 'opacity-80'}`}>
                          {key}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
            
            <div className="flex items-center justify-center gap-1.5 pt-1">
                {/* Control Group */}
                <div className="flex items-center gap-0.5 bg-slate-200/50 rounded-lg p-0.5 border border-white/40">
                    <button 
                      onMouseDown={startDrag} 
                      className="w-8 h-8 bg-white text-slate-400 hover:text-indigo-600 rounded flex items-center justify-center cursor-grab active:cursor-grabbing hover:bg-white" 
                      title="Drag"
                    >
                        <i className="fas fa-arrows-alt text-[10px]"></i>
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setScale(s => Math.min(1.5, s + 0.05)); }} 
                      className="w-8 h-8 bg-white text-slate-500 hover:text-indigo-600 rounded flex items-center justify-center font-bold text-sm hover:bg-white"
                    >
                      +
                    </button>
                    <button 
                      onClick={(e) => { e.stopPropagation(); setScale(s => Math.max(0.6, s - 0.05)); }} 
                      className="w-8 h-8 bg-white text-slate-500 hover:text-indigo-600 rounded flex items-center justify-center font-bold text-sm hover:bg-white"
                    >
                      -
                    </button>
                </div>

                {/* Spacebar */}
                <div 
                  onClick={(e) => { e.stopPropagation(); window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' })); }}
                  className={`cursor-pointer w-32 h-9 rounded-lg border-b-[3px] flex items-center justify-center text-xs font-medium tracking-wider ${FINGER_ZONES[' ']} ${pressedKey === ' ' ? 'translate-y-0.5 border-b-0' : ''} ${normalizedNext === ' ' ? 'ring-2 ring-indigo-500 ring-offset-1' : 'opacity-80'}`}
                >
                    {getPetEmoji()}
                </div>

                {/* Minimize */}
                <button onClick={(e) => { e.stopPropagation(); setIsMinimized(true); }} className="w-9 h-9 bg-slate-200/50 hover:bg-slate-300/50 text-slate-500 hover:text-slate-700 rounded-lg flex items-center justify-center transition-colors">
                    <i className="fas fa-minus text-[10px]"></i>
                </button>
            </div>

            {/* Hand Legend */}
            <div className="flex items-center justify-between px-1 pt-3 mt-1 opacity-70 cursor-default">
               <div className="flex gap-1">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-100 border border-slate-200" title="左小指"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-100 border border-slate-200" title="左无名指"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-100 border border-slate-200" title="左中指"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-100 border border-slate-200" title="左食指"></div>
               </div>
               
               <div className="text-[9px] text-slate-400 font-bold uppercase tracking-widest px-2 mix-blend-multiply opacity-60">
                 Fingers Layer
               </div>

               <div className="flex gap-1 flex-row-reverse">
                  <div className="w-2.5 h-2.5 rounded-full bg-rose-200 border border-slate-200" title="右小指"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-amber-200 border border-slate-200" title="右无名指"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-emerald-200 border border-slate-200" title="右中指"></div>
                  <div className="w-2.5 h-2.5 rounded-full bg-blue-200 border border-slate-200" title="右食指"></div>
               </div>
            </div>
        </div>
      )}
    </div>
  );
};

export default VirtualKeyboard;
