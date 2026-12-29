import { tUi } from "../services/interfaceLanguage";
import SoftPetHands from "./SoftPetHands";
import MoodFace from "./pet-visual/MoodFace";
import {petVisualStyles} from "./pet-visual/styles";
import {physicalPetLook,type PhysicalPet} from "../services/petPhysicalVisual";
import PetLifeToys from "./PetLifeToys";
import {usePetLifePresentation} from "../services/usePetLifePresentation";
import {petLifePresentation} from "../services/petLifePresentation";
import {facialExpression} from "../services/softPetFace";
import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import type { CompanionPresentation } from "../services/companionInteraction";
import { companionSignal } from "../services/companionInteraction";
import {
  poseForCue,
  poseDuration,
  restingExpression,
  sceneTint,
} from "../services/softPetRenderer";
import { intimateBond, liquidVitality, relationshipView } from "../services/relationshipGrowth";
import { petStageSurface } from "../services/petStageSurface";
import { softPetStyles } from "../services/softPetAssets";

/** The sole primary pet renderer. It reads the existing manager; it owns no pet facts or bubbles. */
export default function SoftPet({
  view,
  bond,
  onPat,
  name,
  relationship,
  surface = "anchor",
  physical,
}: {
  physical?: PhysicalPet;
  view: CompanionPresentation;
  bond: number;
  onPat: () => void;
  name: string;
  relationship?: ReturnType<typeof relationshipView>;
  surface?: "anchor"|"stage";
}) {

  const [faceSettled,setFaceSettled]=useState(false);
  const stageActive=useSyncExternalStore(petStageSurface.subscribe,petStageSurface.getSnapshot,petStageSurface.getSnapshot);
  const hiddenForStage=surface==="anchor"&&stageActive;
  const growth = relationship || relationshipView();
  const expressiveBond = intimateBond(bond, growth.stage);
  const life=usePetLifePresentation(growth, surface, physical);
  const look=physicalPetLook(physical || {fullness:100,digestionHealth:100,mood:view.mood});
  const limited=!["settled","peckish"].includes(look.condition);
  const priorCredits = useRef(growth.credits);
  const [heart, setHeart] = useState(0);
  useEffect(() => {
    // Initial load/restore is a snapshot, never a newly earned heart.
    if(growth.credits > priorCredits.current && Date.now()-growth.lastContributionAt<10000) setHeart(old=>old+1);
    priorCredits.current=growth.credits;
  },[growth.credits]);
  const host = useRef<HTMLDivElement>(null),
    stage = useRef<HTMLDivElement>(null);
  const [reach, setReach] = useState({ token: 0, x: 0, y: 0 });
  const [shadow, setShadow] = useState<ShadowRoot>(),
    [activeToken, setActiveToken] = useState<number>();
  const [suspended, setSuspended] = useState(
      () => typeof document !== "undefined" && document.hidden,
    ),
    [reduced, setReduced] = useState(
      () =>
        typeof matchMedia !== "undefined" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  useLayoutEffect(() => {
    if (host.current)
      setShadow(
        host.current.shadowRoot || host.current.attachShadow({ mode: "open" }),
      );
  }, []);
  useLayoutEffect(() => {
    if (
      !view.cue?.spatial ||
      window.innerWidth < 1050 ||
      document.hidden ||
      reduced ||
      view.typing
    ) {
      setReach({ token: 0, x: 0, y: 0 });
      return;
    }
    const bounds = host.current?.getBoundingClientRect(),
      main = document.querySelector("main");
    const card =
      main?.querySelector("[data-review-round],[data-sentence-flow]") || main;
    const rect = card?.getBoundingClientRect();
    const target =
      rect && main && card === main
        ? {
            left: rect.left + parseFloat(getComputedStyle(main).paddingLeft),
            top: rect.top + parseFloat(getComputedStyle(main).paddingTop),
          }
        : rect;
    if (bounds && target)
      setReach({
        token: view.cue.token,
        x: Math.max(0, Math.min(110, target.left - bounds.right + 12)),
        y: Math.max(-20, Math.min(24, target.top - bounds.top - 25)),
      });
  }, [view.cue?.token, view.scene, reduced]);
  useLayoutEffect(() => {
    const cue = view.cue;
    if (!cue) {
      setActiveToken(undefined);
      return;
    }
    setActiveToken(cue.token);
    const timer = setTimeout(
      () => setActiveToken(undefined),
      Math.min(cue.until - Date.now(), view.cue?.event==="digestion_completed"?1200:poseDuration[poseForCue(view, expressiveBond)]),
    );
    return () => clearTimeout(timer);
  }, [view.cue?.token, view.scene]);

  useEffect(() => {
    const hidden = () => {
      const pause = document.hidden;
      setSuspended(pause);
      if (pause) setActiveToken(undefined); // Never replay an interrupted large motion on return.
    };
    const focus = () => setSuspended(document.hidden);
    const pref = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => setReduced(pref.matches);
    window.addEventListener("blur", hidden);
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", hidden);
    pref.addEventListener("change", change);
    return () => {
      window.removeEventListener("blur", hidden);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", hidden);
      pref.removeEventListener("change", change);
    };
  }, []);
  const active = Boolean(view.cue && view.cue.token === activeToken);
  const pose = active
    ? poseForCue(view, expressiveBond)
    : view.typing
      ? "watching"
      : "idle";
  const excursion =
    active &&
    !view.typing &&
    !reduced &&
    !suspended &&
    reach.token === view.cue?.token &&
    reach.x > 0;
  const expression = active ? pose : restingExpression(view);
  const realAction=active && !["scene","ambient","hover"].includes(view.cue?.event || "");
  const facial = realAction ? facialExpression(view,true,faceSettled) : view.typing ? "quiet" : limited ? look.face : life.face || look.face;
  const gesture=realAction ? (view.cue?.event==='pat'?'pat':pose) : view.typing?'quiet':limited?`care-${look.condition}`:life.gesture||'rest';
  useLayoutEffect(() => {
    setFaceSettled(false);
    if(!view.cue)return;
    const timer=setTimeout(()=>setFaceSettled(true),1100);
    return()=>clearTimeout(timer);
  },[view.cue?.token]);
  useLayoutEffect(()=>{
    if(!active || reduced || suspended)return;
    // Restart only finite body motions on a fresh event. Keep SVG layers mounted for crossfades.
    stage.current?.querySelectorAll<HTMLElement>(".motion,.blob,.belly,.fold").forEach(node=>{
      node.getAnimations().forEach(animation=>{
        if(animation.effect?.getComputedTiming().iterations!==Infinity){animation.currentTime=0;animation.play();}
      });
    });
  },[view.cue?.token,active,reduced,suspended]);
  const pointer = (event: React.PointerEvent<HTMLButtonElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect();
    stage.current?.style.setProperty(
      "--look-x",
      `${Math.max(-4, Math.min(4, (event.clientX - bounds.left - bounds.width / 2) / 22))}px`,
    );
    stage.current?.style.setProperty(
      "--look-y",
      `${Math.max(-3, Math.min(3, (event.clientY - bounds.top - bounds.height / 2) / 27))}px`,
    );
  };
  return (
    <div
      ref={host}
      data-soft-pet
      data-facial-expression={facial}
      data-relationship-stage={growth.stage}
      data-liquid-fill={growth.fill.toFixed(4)}
      data-relationship-pending={growth.pending || undefined}
      data-companion-surface={surface}
      style={hiddenForStage?{display:"none"}:undefined}
      data-companion-reaction={view.reaction}
      data-soft-pose={pose}
      data-soft-excursion={excursion ? true : undefined}
    >
      {shadow &&
        createPortal(
          <>
            <style>{softPetStyles()+petVisualStyles}</style>
            <div
              className={`soft-pet${suspended || hiddenForStage ? " paused" : ""}${reduced ? " reduced" : ""}`}
              style={{ "--tint": sceneTint[view.scene], "--liquid-vitality":liquidVitality(view.mood,view.reaction) } as React.CSSProperties}
            >
              <div
                ref={stage}
                className={`pet-stage${excursion ? " excursion" : ""}`}
                style={
                  {
                    "--reach-x": `${reach.x}px`,
                    "--reach-y": `${reach.y}px`,
                  } as React.CSSProperties
                }
                data-feedback-scale={view.cue?.event==="digestion_completed"?"small":undefined}
                data-action={pose}
                data-expression={expression}
                data-face={facial}
                data-pet-life
                data-life={gesture}
                data-physical-condition={look.condition}
                data-physical-limited={limited}
                data-social-response={realAction}
                data-life-scene={life.scene}
                data-life-phase={life.phase}
                data-scene={view.scene}
                data-intensity={view.intensity}
              >
                <div className="ground" aria-hidden="true" />
                <button
                  type="button"
                  className="pet-button"
                  aria-label={tUi("Pat {name}",{name})}
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={onPat}
                  onPointerEnter={() => companionSignal({ type: "hover" })}
                  onPointerMove={(e)=>{pointer(e);petLifePresentation.touch();}}
                  onPointerLeave={() => {
                    stage.current?.style.setProperty("--look-x", "0px");
                    stage.current?.style.setProperty("--look-y", "0px");
                  }}
                >
                  <div
                    className="motion"
                  >
                    <div className="blob">
                      <svg className="relationship-liquid" viewBox="0 0 180 140" preserveAspectRatio="none" aria-hidden="true">
                        <defs><linearGradient id="liquid-candy" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#f1c7df"/><stop offset=".38" stopColor="#d4c9f3"/><stop offset=".7" stopColor="#b9e6de"/><stop offset="1" stopColor="#c6dcfa"/></linearGradient><radialGradient id="liquid-glow"><stop stopColor="#fff0c4" stopOpacity=".8"/><stop offset="1" stopColor="#fff0c4" stopOpacity="0"/></radialGradient></defs>
                        <g className="liquid-level" style={{transform:`translateY(${140*(1-growth.fill)}px)`}}>
                          <g className="liquid-sway"><path className="liquid-back" d="M-40 2 C-8 -6 20 7 48 1 S97 -5 127 2 S191 8 235 0 V200 H-40Z"/>
                          <path className="liquid-front" fill="url(#liquid-candy)" d="M-40 5 C-12 16 13 -10 44 2 S92 17 124 5 S186 -9 230 6 V200 H-40Z"/>
                          <path className="liquid-meniscus" d="M-30 5 C-12 16 13 -10 44 2 S92 17 124 5 S184 -9 215 5"/>
                          <ellipse className="liquid-volume" cx="125" cy="70" rx="83" ry="79"/><ellipse fill="url(#liquid-glow)" cx="44" cy="31" rx="96" ry="69"/>
                          <path className="liquid-caustic" d="M8 17 C41 1 70 30 115 14 S166 6 177 15"/></g>
                        </g>
                      </svg>
                      <div className="tint" />
                      <div className="shine" />
                      <div className="belly" />

                    </div>
                    <MoodFace kind={facial} condition={look.condition} social={realAction?1:0} paused={suspended||hiddenForStage||reduced} />
                    <SoftPetHands gesture={gesture} face={facial} paused={suspended||hiddenForStage} rate={limited?0.55:1} pose={limited?{gesture,strength:0.4}:undefined} token={active?view.cue?.token:undefined}/>
                  </div>
                </button>
                {!limited&&life.scene&&<PetLifeToys id={life.scene} phase={life.phase||0}/> }
                {heart > 0 && <span key={heart} className="growth-heart" aria-hidden="true">♡</span>}
                <div
                  key={`props-${activeToken}`}
                  className="pet-props"
                  aria-hidden="true"
                >
                  <div className="token"> {tUi("word")} <span>✦</span>
                  </div>
                  <div className="little-card">
                    <i />
                    <i />
                    <i />
                    <span>{tUi("for you ♡")}</span>
                  </div>
                  <div className="particles">
                    <i>✦</i>
                    <i>♡</i>
                    <i>✧</i>
                    <i>♡</i>
                    <i>✦</i>
                    <i>·</i>
                  </div>
                </div>
              </div>
            </div>
          </>,
          shadow,
        )}
    </div>
  );
}
