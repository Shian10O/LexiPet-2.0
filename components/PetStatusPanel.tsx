import { tUi } from "../services/interfaceLanguage";
import React from "react";
import { CompanionExpression } from "./CompanionSurface";
import { PetStats, PetState } from "../types";
import type { PetEngineState, PetNeed } from "../services/petStateEngine";

interface Props {
  stats: PetStats;
  petState: PetEngineState;
  onNeed: (need: PetNeed) => void;
  onPat?: () => void;
}

const PetStatusPanel: React.FC<Props> = ({
  stats,
  petState,
  onNeed,
  onPat = () => {},
}) => {
  const primary = petState.primaryNeed;
  const relationshipStage = petState.relationship?.stage || "new";
  const emphasis =
    primary === "feeding"
      ? "border-amber-200 bg-amber-50/40"
      : primary === "digestion"
        ? "border-emerald-200 bg-emerald-50/40"
        : primary === "companion"
          ? "border-indigo-200 bg-indigo-50/40"
          : "border-slate-100 bg-white";

  const getStatusLabel = () => {
    return {
      happy: tUi("Ready to learn with you"),
      excited: tUi("Enjoying our time together"),
      hungry: tUi("Would love a quick feeding"),
      uncomfortable: tUi("Has a little learning to digest"),
      playful: tUi("Wants some company"),
      sleepy: tUi("Resting until you return"),
      low_energy: tUi("A gentle moment together is welcome"),
      content: tUi("Staying close"),
    }[petState.mood];
  };

  const StatBar = ({
    label,
    value,
    color,
    icon,
  }: {
    label: string;
    value: number;
    color: string;
    icon: string;
  }) => (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
        <span className="flex items-center gap-1">
          <i className={icon}></i> {tUi(label)}
        </span>
        <span>{Math.round(value)}%</span>
      </div>
      <div
        role="progressbar"
        aria-label={tUi(label)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        data-pet-stat={label}
        className="w-full bg-slate-100 h-1.5 rounded-full overflow-hidden"
      >
        <div
          className={`h-full ${color} transition-all duration-1000`}
          style={{ width: `${value}%` }}
        ></div>
      </div>
    </div>
  );

  return (
    <div
      aria-label={tUi("Pet state")} data-ui-role={"Pet state"}
      data-pet-primary={primary}
      data-need-emphasis={primary === "none" ? undefined : primary}
      className={`rounded-2xl p-5 border shadow-sm space-y-4 ${emphasis}`}
    >
      <div className="flex flex-col items-center py-2 relative">
        <CompanionExpression
          physical={petState}
          name={stats.name}
          bond={petState.bond.value}
          relationship={petState.relationship}
          onPat={onPat}
        />
        <div className="text-center mt-2">
          <h3 className="font-black text-slate-800 tracking-tight">
            {stats.name}{" "}
            <span className="inline-block text-indigo-600"> {tUi("Lv.")}{petState.growth.displayedLevel}
              <span
                role="progressbar"
                aria-label={tUi("Level progress")}
                aria-valuemin={0}
                aria-valuemax={petState.growth.nextLevelXp}
                aria-valuenow={petState.growth.levelXp}
                data-lightweight-progress
                className="block h-0.5 bg-indigo-100 rounded-full overflow-hidden"
              >
                <span
                  className="block h-full bg-indigo-400"
                  style={{
                    width: `${Math.min(100, (petState.growth.levelXp / petState.growth.nextLevelXp) * 100)}%`,
                  }}
                />
              </span>
            </span>
          </h3>
          <p className="text-[10px] font-bold tracking-wide text-slate-500">
            {tUi(getStatusLabel())}
          </p>
          <span
            aria-label={`Bond: ${petState.bond.band}`}
            className="inline-flex items-center gap-1.5 text-[10px] text-slate-400 mt-1"
          >
            <span aria-hidden="true" className="text-pink-300 tracking-wider">
              {relationshipStage === "close" && petState.bond.band === "close"
                ? "♥♥♥"
                : relationshipStage !== "new"
                  ? "♥♥♡"
                  : "♥♡♡"}
            </span>
            {relationshipStage === "close" && petState.bond.band === "close"
              ? tUi("Close company")
              : relationshipStage !== "new"
                ? tUi("Familiar company")
                : tUi("Getting to know you")}
          </span>
        </div>
      </div>

      <div className="space-y-3">
        <StatBar
          label={tUi("Fullness")}
          value={petState.fullness}
          color="bg-orange-400"
          icon="fas fa-utensils"
        />
        <StatBar
          label={tUi("Digestion Health")}
          value={petState.digestionHealth ?? 100 - petState.digestionLoad}
          color={
            (petState.digestionHealth ?? 100 - petState.digestionLoad) < 35
              ? "bg-rose-300"
              : (petState.digestionHealth ?? 100 - petState.digestionLoad) < 70
                ? "bg-orange-300"
                : "bg-emerald-400"
          }
          icon="fas fa-leaf"
        />
      </div>
    </div>
  );
};

export default PetStatusPanel;
