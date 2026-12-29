import React, { useLayoutEffect, useRef, useEffect, useState } from "react";
import { contourPath, handFrame } from "../services/softPetHands";
/** Lives only in the Lab context slot, in the same deforming body coordinate system. */
export default function MochiHands({
  gesture,
  face,
  paused,
  rate = 1,
  token,
  pose,
}: {
  gesture: string;
  face: string;
  paused: boolean;
  rate?: number;
  token?: number;
  pose?: { gesture: string; strength: number };
}) {
  const svg = useRef<SVGSVGElement>(null);
  const key = `${gesture}:${face}:${token || 0}:${pose?.strength.toFixed(4) || "free"}`;
  const env = useRef({ gesture, face, paused, rate, key, pose });
  env.current = { gesture, face, paused, rate, key, pose };
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  useEffect(() => {
    const pref = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(pref.matches);
    pref.addEventListener("change", change);
    return () => pref.removeEventListener("change", change);
  }, []);
  useLayoutEffect(() => {
    const el = svg.current!;
    const paths = [...el.querySelectorAll<SVGPathElement>("[data-hand-path]")];
    let frame = 0,
      last = 0,
      elapsed = 0,
      previousKey = "",
      lastPaint = 0;
    let current = handFrame("rest", "calm", 0),
      frozen = false;
    const paint = (now: number) => {
      const e = env.current,
        changed = previousKey !== e.key;
      if (changed) {
        elapsed = e.paused ? 1.4 : 0;
        previousKey = e.key;
        frozen = false;
      }
      const delta = last ? Math.min(50, now - last) / 1000 : 0;
      last = now;
      if (!document.hidden && !e.paused) elapsed += delta * e.rate;
      if (
        (changed || now - lastPaint >= 30) &&
        !document.hidden &&
        (!e.paused || !frozen)
      ) {
        const target = handFrame(
          e.pose?.gesture || e.gesture,
          e.face,
          e.pose ? 1.7 : elapsed,
          reduced,
        );
        if (e.pose) {
          const rest = handFrame("rest", e.face, 0);
          target.left = target.left.map(
            (n, i) => rest.left[i] + (n - rest.left[i]) * e.pose!.strength,
          );
          target.right = target.right.map(
            (n, i) => rest.right[i] + (n - rest.right[i]) * e.pose!.strength,
          );
        }
        // Crossfade the geometry itself, so an interrupted touch cannot jump or detach.
        const mix =
          reduced || (changed && e.paused)
            ? 1
            : 1 - Math.exp(-Math.max(0.016, (now - lastPaint) / 1000) * 16);
        current = {
          ...target,
          left: current.left.map((n, i) => n + (target.left[i] - n) * mix),
          right: current.right.map((n, i) => n + (target.right[i] - n) * mix),
        };
        for (const path of paths) {
          const contour =
            path.dataset.side === "left" ? current.left : current.right;
          path.setAttribute("d", contourPath(contour));
        }
        el.dataset.handGesture = e.gesture;
        el.dataset.handTime = elapsed.toFixed(2);
        lastPaint = now;
        frozen = e.paused;
      }
      frame = requestAnimationFrame(paint);
    };
    frame = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(frame);
  }, [reduced]);
  const rest = handFrame("rest", "calm", 0);
  return (
    <>
      <style>{`.pet-stage:has([data-connected-hands]) .fold{display:none!important}.mochi-hands{position:absolute;inset:0;width:182px;height:147px;overflow:visible;pointer-events:none;z-index:5}`}</style>
      <svg
        ref={svg}
        className="mochi-hands"
        viewBox="0 0 182 147"
        aria-hidden="true"
        data-hand-renderer="small-flip-v1"
        data-connected-hands
      >
        {(["left", "right"] as const).map((side) => (
          <g
            key={side}
            transform={
              side === "right" ? "translate(182 1.5) scale(-1 1)" : "translate(0 1.5)"
            }
          >
            <path
              data-side={side}
              data-hand-path="crease"
              d={contourPath(rest[side])}
              fill="none"
              stroke="#5e6179"
              strokeOpacity=".48"
              strokeWidth="1.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>
        ))}
      </svg>
    </>
  );
}
