import React, { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { FacialKind } from "../../services/softPetFace";
import { faceRig, rigDistance, settleRig } from "./faceRigModel";
import { chooseMouth, mouthArt, type MouthKind } from "./mouthArt";

type MouthLayer = { id: number; kind: MouthKind; opacity: number };

/** Mounted via the existing Pet presentation slot. The existing body and liquid remain intact. */
export default function MoodFace({
  kind,
  openEyes = false,
  breath = 0,
  paused = false,
  condition,
  social = 0,
  vacuum = false,
}: {
  kind: FacialKind;
  openEyes?: boolean;
  breath?: number;
  paused?: boolean;
  condition?: import("../../services/petPhysicalVisual").CareCondition;
  social?: number;
  vacuum?: boolean;
}) {
  const anchor = useRef<HTMLSpanElement>(null);
  const [host, setHost] = useState<Element>();
  const [rig, setRig] = useState(() => faceRig(kind, openEyes, breath, condition, social, vacuum));
  const selectedMouth = chooseMouth(kind, condition, social, breath, vacuum);
  const [mouthLayers, setMouthLayers] = useState<MouthLayer[]>([
    { id: 0, kind: selectedMouth, opacity: 1 },
  ]);
  const visibleMouths = useRef(mouthLayers);
  const mouthAnimation = useRef(0);
  const mouthSequence = useRef(0);
  const current = useRef(rig),
    target = useRef(rig),
    animation = useRef(0);
  const [reduced, setReduced] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  target.current = faceRig(kind, openEyes, breath, condition, social, vacuum);
  useLayoutEffect(() => {
    setHost(anchor.current?.parentElement?.querySelector(".blob") || undefined);
  }, []);
  useLayoutEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useLayoutEffect(() => {
    cancelAnimationFrame(animation.current);
    if (reduced) {
      current.current = target.current;
      setRig(current.current);
      return;
    }
    // Paused scrubbing still settles to its new pose, then remains exactly still.
    let last = performance.now();
    const tick = (now: number) => {
      current.current = settleRig(
        current.current,
        target.current,
        Math.min(40, now - last),
      );
      last = now;
      const done = rigDistance(current.current, target.current) < 0.003;
      if (done) current.current = target.current;
      setRig(current.current);
      if (!done) animation.current = requestAnimationFrame(tick);
    };
    animation.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation.current);
  }, [kind, openEyes, breath, condition, social, vacuum, reduced]);
  useLayoutEffect(() => {
    cancelAnimationFrame(mouthAnimation.current);
    const show = (layers: MouthLayer[]) => {
      visibleMouths.current = layers;
      setMouthLayers(layers);
    };
    const prior = visibleMouths.current;
    if (prior.length === 1 && prior[0].kind === selectedMouth && prior[0].opacity === 1) return;
    if (reduced || paused) {
      show([{ id: ++mouthSequence.current, kind: selectedMouth, opacity: 1 }]);
      return;
    }
    // Old drawing disappears before the new one appears: overlapping strokes
    // otherwise look thicker and leave an awkward half-morphed expression.
    const outgoing = prior.filter((layer) => layer.kind !== selectedMouth && layer.opacity > 0.001);
    const incomingOpacity = Math.min(1, prior
      .filter((layer) => layer.kind === selectedMouth)
      .reduce((sum, layer) => sum + layer.opacity, 0));
    const incomingId = ++mouthSequence.current;
    const started = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - started) / 280);
      const ease = p * p * (3 - 2 * p);
      const out = Math.max(0, 1 - 2 * ease);
      const into = Math.max(0, 2 * ease - 1);
      const layers = [
        ...outgoing.map((layer) => ({ ...layer, opacity: layer.opacity * out })),
        { id: incomingId, kind: selectedMouth, opacity: incomingOpacity + (1 - incomingOpacity) * into },
      ].filter((layer) => layer.opacity > 0.001 || layer.id === incomingId);
      show(p === 1 ? [{ id: incomingId, kind: selectedMouth, opacity: 1 }] : layers);
      if (p < 1) mouthAnimation.current = requestAnimationFrame(tick);
    };
    mouthAnimation.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(mouthAnimation.current);
  }, [selectedMouth, reduced, paused]);
  const {
    eye,
    curve,
    eyeSize,
    cheerEye,
    brow,
    smile,
    roundness,
    blush,
    tilt,
    lift,
  } = rig;
  return (
    <>
      <span ref={anchor} hidden />
      {host &&
        createPortal(
          <svg
            className="face mood-face"
            viewBox="0 0 110 55"
            aria-hidden="true"
            data-mood-face={kind}
            data-eye-open={eye.toFixed(3)}
            data-cheer-eye={cheerEye.toFixed(3)}
            data-smile={smile.toFixed(3)}
            data-mouth-roundness={roundness.toFixed(3)}
            data-mouth-shape={selectedMouth}
            data-rig-distance={rigDistance(rig, target.current).toFixed(4)}
            data-looking={openEyes}
            data-paused={paused || reduced}
            style={{
              transform: `translate(calc(var(--look-x) - 2px),calc(var(--look-y) + ${lift}px)) rotate(${tilt - 2}deg)`,
            }}
          >
            <path
              className="face-bracket"
              d="M12 12 Q5 27 13 41 M98 11 Q105 25 97 40"
            />
            <g className="mood-features">
              <ellipse
                className="mood-cheek"
                cx="23"
                cy="35"
                rx="9"
                ry="4"
                opacity={blush}
              />
              <ellipse
                className="mood-cheek"
                cx="87"
                cy="34"
                rx="9"
                ry="4"
                opacity={blush}
              />
              {[33, 77].map((x, i) => (
                <g key={x} transform={`translate(${x} ${i ? 22 : 23})`}>
                  <g
                    className="mood-eye"
                    style={{ transformOrigin: "0px 0px" }}
                  >
                    <ellipse
                      className="mood-pupil"
                      rx={eyeSize}
                      ry={Math.max(0.04, 5.1 * eye)}
                      opacity={(eye <= 0.18 ? 0 : Math.min(1, (eye - 0.18) * 1.8)) * (1 - cheerEye)}
                    />
                    <circle
                      className="mood-glint"
                      cx="-1.2"
                      cy="-1.8"
                      r="1.1"
                      opacity={Math.max(0, (eye - 0.3) / 0.7) * 0.86 * (1 - cheerEye)}
                    />
                    <path
                      className="mood-lid"
                      d={`M-6 0 Q0 ${curve * 2} 6 0`}
                      opacity={(eye >= 0.18 ? 0 : 1 - eye / 0.18) * (1 - cheerEye)}
                    />
                    <path
                      className="mood-cheer-eye"
                      d={i ? "M5 -5 L-1 0 L5 5" : "M-5 -5 L1 0 L-5 5"}
                      opacity={cheerEye}
                    />
                    <path
                      className="mood-brow"
                      d="M-6 -11 Q0 -15 6 -11"
                      opacity={i ? brow : 0}
                    />
                  </g>
                </g>
              ))}
              {mouthLayers.map((layer) => (
                <path
                  key={layer.id}
                  className="mood-mouth"
                  data-mouth-layer={layer.kind}
                  data-mouth-active={layer.kind === selectedMouth}
                  d={mouthArt[layer.kind].path}
                  fill={"fill" in mouthArt[layer.kind] ? mouthArt[layer.kind].fill : "none"}
                  opacity={layer.opacity}
                />
              ))}
            </g>
          </svg>,
          host,
        )}
    </>
  );
}
