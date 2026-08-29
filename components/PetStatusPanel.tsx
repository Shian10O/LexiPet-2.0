
import React from 'react';
import { PetStats, PetState } from '../types';

interface Props {
  stats: PetStats;
}

const PetStatusPanel: React.FC<Props> = ({ stats }) => {
  const isBloated = stats.digestion > 50;
  
  const getAvatar = () => {
    switch (stats.state) {
      case PetState.HAPPY: return "ヾ(⌐■_■)ノ♪";
      case PetState.BLOATED: return "(🤢)";
      case PetState.HUNGRY: return "(っ˘̩╭╮˘̩)っ";
      case PetState.LONELY: return "(╥﹏╥)";
      case PetState.SLEEPING: return "(－_－) zzZ";
      default: return "(◕‿◕)";
    }
  };

  const getStatusLabel = () => {
    switch (stats.state) {
      case PetState.HAPPY: return "Full & Happy";
      case PetState.BLOATED: return "Indigestion";
      case PetState.HUNGRY: return "Starving";
      case PetState.LONELY: return "Lonely...";
      case PetState.SLEEPING: return "Resting";
      default: return "Active";
    }
  };

  const StatBar = ({ label, value, color, icon }: { label: string, value: number, color: string, icon: string }) => (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
        <span className="flex items-center gap-1"><i className={icon}></i> {label}</span>
        <span>{Math.round(value)}%</span>
      </div>
      <div className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden">
        <div className={`h-full ${color} transition-all duration-1000`} style={{ width: `${value}%` }}></div>
      </div>
    </div>
  );

  return (
    <div className="bg-white rounded-2xl p-5 border border-slate-100 shadow-sm space-y-4">
      <div className="flex flex-col items-center py-2">
        <div className={`text-4xl h-12 flex items-center transition-all duration-500 
          ${stats.state === PetState.HAPPY ? 'pet-bounce' : ''} 
          ${isBloated ? 'sick-filter' : ''}`}>
          {getAvatar()}
        </div>
        <div className="text-center mt-2">
          <h3 className="font-black text-slate-800 tracking-tight">{stats.name} <span className="text-indigo-600">Lv.{stats.level}</span></h3>
          <p className={`text-[10px] font-bold uppercase tracking-widest ${isBloated ? 'text-green-600' : 'text-indigo-500'}`}>
            {getStatusLabel()}
          </p>
        </div>
      </div>

      <div className="space-y-3">
        <StatBar label="EXP" value={(stats.exp / stats.nextLevelExp) * 100} color="bg-indigo-500" icon="fas fa-star" />
        <StatBar label="Hunger" value={stats.hunger} color="bg-orange-400" icon="fas fa-meat" />
        <StatBar label="Happiness" value={stats.happiness} color="bg-pink-400" icon="fas fa-heart" />
        <StatBar label="Vitality" value={stats.vitality} color="bg-gradient-to-r from-purple-400 to-cyan-400" icon="fas fa-heartbeat" />
        <StatBar label="Digestion" value={100 - stats.digestion} color={stats.digestion > 50 ? "bg-red-400" : "bg-green-400"} icon="fas fa-leaf" />
      </div>
    </div>
  );
};

export default PetStatusPanel;
