import {tUi} from "../services/interfaceLanguage";
import React from "react";
const rows = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L"],
  ["Z", "X", "C", "V", "B", "N", "M"],
];
export default function ErrorHeatmap({
  counts,
  letter,
  onSelect,
}: {
  counts: Record<string, number>;
  letter?: string;
  onSelect: (letter: string) => void;
}) {
  return (
    <div
      className="flex flex-col gap-1 bg-slate-50 p-6 rounded-3xl border border-slate-100 items-center mb-8"
      aria-label={tUi("Letter error heatmap")} data-ui-role={"Letter error heatmap"}
    >
      {rows.map((row, i) => (
        <div
          key={i}
          className="flex justify-center gap-1"
          style={{ paddingLeft: i * 15 }}
        >
          {row.map((key) => {
            const weight = counts[key] || 0;
            const color =
              weight > 10
                ? "bg-red-500 text-white border-red-400"
                : weight > 3
                  ? "bg-orange-300 text-white border-orange-200"
                  : weight > 0
                    ? "bg-indigo-100 text-indigo-500 border-indigo-200"
                    : "bg-white text-slate-300 border-slate-100";
            return (
              <button
                type="button"
                key={key}
                aria-label={tUi("{key}: {count} letter errors",{key,count:weight})}
                aria-pressed={letter === key}
                disabled={!weight}
                title={`${key} · ${weight}`}
                data-heat-letter={key}
                data-error-count={weight}
                onClick={() => onSelect(key)}
                className={`w-8 h-8 rounded-lg flex items-center justify-center font-bold text-xs border-b-2 ${color} ${letter === key ? "ring-2 ring-indigo-500" : ""}`}
              >
                {key}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
