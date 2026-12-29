import { tUi } from "../services/interfaceLanguage";
import React, {
  useState,
  useEffect,
  useRef,
  useLayoutEffect,
  useSyncExternalStore,
} from "react";
import { PetState } from "../types";
import { CompanionExpression } from "./CompanionSurface";
import { typingGuidance, guidedNextKey } from "../services/typingGuidance";
import {
  clampAidGeometry,
  defaultAidGeometry,
  restoreAidGeometry,
  TYPING_AID_GEOMETRY_KEY,
  AID_BASE_SIZE,
  type AidGeometry,
} from "../services/typingAidGeometry";

interface Props {
  nextChar?: string;
  isVisible: boolean;
  onClose: () => void;
  petState?: PetState;
  bond?: number;
  onPat?: () => void;
  restoreRequest?: number;
}

// Recovery controls must remain visible when an external icon font is blocked.
export function TypingAidIcon() {
  return (
    <svg
      width="20"
      height="16"
      viewBox="0 0 20 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.4"
      aria-hidden="true"
    >
      <rect x="1" y="2" width="18" height="12" rx="2" />
      <path d="M4 5h1m2 0h1m2 0h1m2 0h1m2 0h1M4 8h1m2 0h1m2 0h1m2 0h1m2 0h1M6 11h8" />
    </svg>
  );
}

const FINGER_ZONES: Record<string, string> = {
  // Pinky Zone
  Q: "bg-rose-100 text-rose-800",
  A: "bg-rose-100 text-rose-800",
  Z: "bg-rose-100 text-rose-800",
  P: "bg-rose-200 text-rose-900",
  ";": "bg-rose-200 text-rose-900",
  "/": "bg-rose-200 text-rose-900",

  // Ring Finger Zone
  W: "bg-amber-100 text-amber-800",
  S: "bg-amber-100 text-amber-800",
  X: "bg-amber-100 text-amber-800",
  O: "bg-amber-200 text-amber-900",
  L: "bg-amber-200 text-amber-900",
  ".": "bg-amber-200 text-amber-900",

  // Middle Finger Zone
  E: "bg-emerald-100 text-emerald-800",
  D: "bg-emerald-100 text-emerald-800",
  C: "bg-emerald-100 text-emerald-800",
  I: "bg-emerald-200 text-emerald-900",
  K: "bg-emerald-200 text-emerald-900",
  ",": "bg-emerald-200 text-emerald-900",

  // Index Finger Zone
  R: "bg-blue-100 text-blue-800",
  T: "bg-blue-100 text-blue-800",
  F: "bg-blue-100 text-blue-800",
  G: "bg-blue-100 text-blue-800",
  V: "bg-blue-100 text-blue-800",
  B: "bg-blue-100 text-blue-800",
  Y: "bg-blue-200 text-blue-900",
  U: "bg-blue-200 text-blue-900",
  H: "bg-blue-200 text-blue-900",
  J: "bg-blue-200 text-blue-900",
  N: "bg-blue-200 text-blue-900",
  M: "bg-blue-200 text-blue-900",

  " ": "bg-slate-100 text-slate-700",
};

const ROWS = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";"],
  ["Z", "X", "C", "V", "B", "N", "M", ",", ".", "/"],
];

const VirtualKeyboard: React.FC<Props> = ({
  isVisible,
  onClose,
  bond = 0,
  onPat = () => {},
  restoreRequest = 0,
}) => {
  const viewport = () => ({
    width: window.innerWidth,
    height: window.innerHeight,
  });
  const [geometry, setGeometry] = useState<AidGeometry>(() => {
    try {
      return restoreAidGeometry(
        localStorage.getItem(TYPING_AID_GEOMETRY_KEY),
        viewport(),
      );
    } catch {
      return defaultAidGeometry(viewport());
    }
  });
  const [isMinimized, setIsMinimized] = useState(() => {
    try {
      return localStorage.getItem("lexipet_typing_aid_minimized") === "true";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem("lexipet_typing_aid_minimized", String(isMinimized));
    } catch {}
  }, [isMinimized]);
  const [pressedKey, setPressedKey] = useState<string | null>(null);
  const panel = useRef<HTMLDivElement>(null);
  const current = useRef(geometry),
    base = useRef(AID_BASE_SIZE);
  const pointer = useRef<{
    id: number;
    mode: "drag" | "resize";
    x: number;
    y: number;
    start: AidGeometry;
  }>();
  const frame = useRef(0);
  const task = useSyncExternalStore(
    typingGuidance.subscribe,
    typingGuidance.getSnapshot,
    typingGuidance.getSnapshot,
  );
  const normalizedNext = guidedNextKey(task).toUpperCase();
  const save = (value: AidGeometry) => {
    try {
      localStorage.setItem(TYPING_AID_GEOMETRY_KEY, JSON.stringify(value));
    } catch {}
  };
  useEffect(() => {
    if (!restoreRequest) return;
    const value = clampAidGeometry(current.current, viewport(), base.current);
    current.current = value;
    setGeometry(value);
    setIsMinimized(false);
    save(value);
  }, [restoreRequest]);
  useLayoutEffect(() => {
    if (!isVisible || isMinimized || !panel.current) return;
    base.current = {
      width: panel.current.offsetWidth,
      height: panel.current.offsetHeight,
    };
    const value = clampAidGeometry(current.current, viewport(), base.current);
    current.current = value;
    setGeometry(value);
  }, [isVisible, isMinimized]);
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.isTrusted) setPressedKey(event.key.toUpperCase());
    };
    const up = () => setPressedKey(null);
    const resize = () => {
      const value = clampAidGeometry(current.current, viewport(), base.current);
      current.current = value;
      setGeometry(value);
      save(value);
    };
    window.addEventListener("keydown", down);
    window.addEventListener("keyup", up);
    window.addEventListener("blur", up);
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("keydown", down);
      window.removeEventListener("keyup", up);
      window.removeEventListener("blur", up);
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(frame.current);
    };
  }, []);
  const handleDoubleClick = (event: React.MouseEvent) => {
    if (
      (event.target as HTMLElement).closest("[data-key],button") &&
      !isMinimized
    )
      return;
    const value = defaultAidGeometry(viewport());
    current.current = value;
    setGeometry(value);
    setIsMinimized(false);
    save(value);
  };
  const begin = (event: React.PointerEvent, mode: "drag" | "resize") => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    panel.current?.setPointerCapture(event.pointerId);
    pointer.current = {
      id: event.pointerId,
      mode,
      x: event.clientX,
      y: event.clientY,
      start: current.current,
    };
  };
  const move = (event: React.PointerEvent) => {
    const active = pointer.current;
    if (!active || active.id !== event.pointerId) return;
    const dx = event.clientX - active.x,
      dy = event.clientY - active.y;
    const horizontal = dx / base.current.width;
    const vertical = dy / base.current.height;
    const resizeDelta =
      Math.abs(horizontal) > Math.abs(vertical) ? horizontal : vertical;
    const value = clampAidGeometry(
      active.mode === "drag"
        ? { ...active.start, x: active.start.x + dx, y: active.start.y + dy }
        : {
            ...active.start,
            scale: active.start.scale + resizeDelta,
          },
      viewport(),
      base.current,
    );
    current.current = value;
    if (!frame.current)
      frame.current = requestAnimationFrame(() => {
        frame.current = 0;
        setGeometry(current.current);
      });
  };
  const end = () => {
    if (!pointer.current) return;
    pointer.current = undefined;
    save(current.current);
    setGeometry(current.current);
  };
  if (!isVisible) return null;

  return (
    <div
      ref={panel}
      data-typing-aid
      role={isMinimized ? "button" : "region"}
      aria-label={isMinimized ? tUi("Restore typing aid") : tUi("Visual typing aid")}
      tabIndex={isMinimized ? 0 : undefined}
      onClick={isMinimized ? () => setIsMinimized(false) : undefined}
      onKeyDown={(event) => {
        if (isMinimized && ["Enter", " "].includes(event.key)) {
          event.preventDefault();
          event.stopPropagation();
          setIsMinimized(false);
        }
      }}
      onPointerDown={(event) => {
        if (isMinimized) {
          event.preventDefault();
          return;
        }
        const target = event.target as HTMLElement;
        if (!target.closest('[data-key],button,[role="separator"]'))
          begin(event, "drag");
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
      style={{
        left: isMinimized ? "50%" : geometry.x,
        top: isMinimized ? "auto" : geometry.y,
        bottom: isMinimized ? "20px" : "auto",
        transform: isMinimized
          ? "translateX(-50%)"
          : `scale(${geometry.scale})`,
        transformOrigin: "top left",
        touchAction: "none",
      }}
      onDoubleClick={handleDoubleClick}
      className={`fixed z-[100] transition-transform duration-100 ease-out
        ${isMinimized ? "w-24 h-12 rounded-full bg-slate-800 flex items-center justify-center cursor-pointer hover:scale-105 shadow-xl border border-slate-700" : "w-auto px-4 py-3 bg-white/60 backdrop-blur-2xl border border-white/60 rounded-[30px] shadow-[0_8px_32px_rgba(0,0,0,0.1)]"}
        select-none`}
    >
      {isMinimized ? (
        <div className="text-white text-xl flex items-center justify-center">
          <TypingAidIcon />
        </div>
      ) : (
        <>
          <div data-aid-controls>
            <button
              type="button"
              aria-label={tUi("Minimize typing aid")}
              title={tUi("Minimize")}
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => setIsMinimized(true)}
            >
              −
            </button>
            <button
              type="button"
              aria-label={tUi("Close typing aid")}
              title={tUi("Hide typing aid")}
              onPointerDown={(e) => e.preventDefault()}
              onClick={onClose}
            >
              ×
            </button>
          </div>
          <div className="space-y-1.5 relative">
            <div className="flex flex-col gap-1.5 items-start w-fit mx-auto">
              {ROWS.map((row, rIdx) => {
                const indentClass =
                  rIdx === 1 ? "ml-[12px]" : rIdx === 2 ? "ml-[30px]" : "";
                return (
                  <div key={rIdx} className={`flex gap-1.5 ${indentClass}`}>
                    {row.map((key) => {
                      const isNext = normalizedNext === key;
                      const zoneClass =
                        FINGER_ZONES[key] || "bg-slate-100/40 text-slate-500";
                      return (
                        <div
                          key={key}
                          data-key={key}
                          onPointerDown={(event) => event.preventDefault()}
                          className={`w-8 h-9 rounded-lg border-b-[3px] flex items-center justify-center text-[11px] font-bold transition-all ${zoneClass} ${pressedKey === key ? "translate-y-0.5 border-b-0 brightness-95" : ""} ${isNext ? "ring-2 ring-indigo-500 ring-offset-1 z-10" : "opacity-80"}`}
                        >
                          {key}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>

            <div
              data-drag-region
              title={tUi("Drag")}
              aria-label={tUi("Move typing aid")}
              className="absolute -top-3 left-0 right-6 h-2 cursor-grab"
            />
            <div className="flex items-center justify-center pt-1">
              <div
                data-key=" "
                className={`relative cursor-pointer w-72 h-9 rounded-lg border-b-[3px] flex items-center justify-center text-xs font-medium tracking-wider ${FINGER_ZONES[" "]} ${pressedKey === " " ? "translate-y-0.5 border-b-0" : ""} ${normalizedNext === " " ? "ring-2 ring-indigo-500 ring-offset-1" : "opacity-80"}`}
              >
                <CompanionExpression secondary bond={bond} onPat={onPat} />
                {(["Left", "Right"] as const).map((hand) => (
                  <div
                    key={hand}
                    data-finger-guidance={hand}
                    className={`absolute bottom-1 flex gap-0.5 opacity-60 pointer-events-none ${hand === "Left" ? "left-2" : "right-2 flex-row-reverse"}`}
                  >
                    {[
                      "pinky",
                      "ring finger",
                      "middle finger",
                      "index finger",
                    ].map((finger, index) => (
                      <span
                        key={finger}
                        title={`${hand} ${finger}`}
                        className={`w-1.5 h-1.5 rounded-full border border-slate-200 ${(hand === "Left" ? ["bg-rose-100", "bg-amber-100", "bg-emerald-100", "bg-blue-100"] : ["bg-rose-200", "bg-amber-200", "bg-emerald-200", "bg-blue-200"])[index]}`}
                      />
                    ))}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <span
            role="separator"
            data-aid-resize
            aria-label={tUi("Resize typing aid")}
            title={tUi("Drag to resize")}
            onPointerDown={(event) => begin(event, "resize")}
          >
            <svg
              width="17"
              height="17"
              viewBox="0 0 18 18"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <path d="M4 14 14 4M9 14l5-5M13 14l1-1" />
            </svg>
          </span>
        </>
      )}
    </div>
  );
};

export default VirtualKeyboard;
