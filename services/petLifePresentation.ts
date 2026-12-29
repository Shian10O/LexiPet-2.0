import {physicalPetLook,type PhysicalPet} from "./petPhysicalVisual";
import {
  companionInteractions,
  type CompanionPresentation,
} from "./companionInteraction";
import { lifeScene, type LifeSceneId } from "./petLifeScenes";
import { idleMoment } from "./petLifeIdle";
import {
  petLifeEvidence,
  type LifeEvidence,
  emptyLifeEvidence,
} from "./petLifeEvidence";
import type { FacialKind } from "./softPetFace";
export interface LifeDisplay {
  scene?: LifeSceneId;
  phase?: number;
  gesture?: string;
  face?: FacialKind;
  line?: string;
}
const empty: LifeDisplay = Object.freeze({});
export function createLifePresentation(start: number, random:()=>number = Math.random) {
  let snapshot: LifeDisplay = empty,
    lastActivity = start,
    lastAuto = -Infinity,
    lastLine = -Infinity,
    auto = 0,
    previousScene = "",
    lastToken = 0,
    lastPending = "",
    returnShown = false,
    lastRare = -Infinity;
  let episode:
    | {
        id: LifeSceneId;
        at: number;
        duration: number;
        source: "event" | "idle";
        body: boolean;
      }
    | undefined;
  let hidden = false;
  const listeners = new Set<() => void>();
  const set = (next: LifeDisplay) => {
    if (JSON.stringify(next) === JSON.stringify(snapshot)) return;
    snapshot = next;
    listeners.forEach((f) => f());
  };
  const play = (
    id: LifeSceneId,
    at: number,
    duration: number,
    source: "event" | "idle",
    body = true,
  ) => {
    episode = { id, at, duration, source, body };
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (f: () => void) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    touch(now: number) {
      lastActivity = now;
      if (episode?.source === "idle") {
        episode = undefined;
        set(empty);
      } else if (!episode && snapshot.gesture?.startsWith("idle-")) set(empty);
    },
    update(
      view: CompanionPresentation,
      now: number,
      options: { hidden: boolean; credits: number; evidence?: LifeEvidence; physical?: PhysicalPet },
    ) {
      const facts = options.evidence || emptyLifeEvidence;
      if (hidden !== options.hidden) {
        hidden = options.hidden;
        episode = undefined;
        lastActivity = now;
        set(empty);
      }
      if (previousScene !== view.scene) {
        previousScene = view.scene;
        episode = undefined;
        lastActivity = now;
        set(empty);
      }
      if (view.bubble) lastLine = now;
      const token = view.cue?.token;
      if (token && token !== lastToken) {
        lastToken = token;
        lastActivity = now;
        const event = view.cue!.event;
        if (["pat", "hover", "review_ended", "scene"].includes(event))
          episode = undefined;
        else if (event === "capture") play("seeds", now, 3300, "event");
        else if (event === "review_started" && facts.familiarCard)
          play("friend", now, 3200, "event");
        else if (event === "learning_set_completed") {
          const kind = view.cue?.completedKind;
          if (kind === "feast") play("scarf", now, 3400, "event", false);
          else if (kind === "digestion") {
            const rare =
              options.credits >= 12 &&
              now - facts.reliefAt < 10000 &&
              facts.reliefAt > 0 &&
              now - lastRare > 480000;
            play(rare ? "pearl" : "unwind", now, 3400, "event", false);
            if (rare) lastRare = now;
          } else episode = undefined;
        } else if (
          [
            "feeding_completed",
            "digestion_completed",
            "review_session_completed",
            "review_completed",
            "clinic_completed",
            "input_completed",
          ].includes(event)
        )
          episode = undefined;
      }
      const condition=options.physical?physicalPetLook(options.physical).condition:'settled';
      const lowCapacity=!['settled','peckish'].includes(condition);
      if(lowCapacity && episode?.source==='idle') episode=undefined;
      // These presentation projections never submit a learning event or mutate scheduling.
      if (view.typing || hidden) {
        episode = undefined;
        lastActivity = now;
        set(view.typing ? { gesture: "quiet", face: "quiet" } : empty);
        return snapshot;
      }
      if (episode && now - episode.at >= episode.duration) {
        episode = undefined;
        lastActivity = now;
      }
      const strong =
        !!view.cue &&
        now < view.cue.until &&
        view.origin === "action" &&
        view.cue.event !== "capture";
      const quietScene =
        view.scene === "practice" ||
        view.scene === "clinic" ||
        view.scene === "settings";
      if (
        !episode &&
        !strong &&
        facts.pending &&
        facts.pending.id !== lastPending
      ) {
        lastPending = facts.pending.id;
        if (now - facts.pending.at < 15000 && !quietScene)
          play(facts.pending.scene, now, 3400, "event");
      }
      if (
        !episode &&
        !strong &&
        !quietScene &&
        !lowCapacity &&
        now - lastActivity >= 18000 &&
        now - lastAuto >= 32000
      ) {
        let pool: LifeSceneId[] =
          view.scene === "digestion"
            ? [
                "prism",
                "drift",
                ...(facts.repeatedPattern ? ["knot" as const] : []),
              ]
            : [
                "pinwheel",
                "drift",
                "balance",
                "fort",
                "prism",
                ...(facts.familiarCard ? ["mend" as const] : []),
                ...(facts.journey ? ["boat" as const] : []),
              ];
        const id =
          facts.returning && !returnShown
            ? "return"
            : pool[Math.floor(random()*pool.length)];
        auto++;
        if (id === "return") returnShown = true;
        const total =
          lifeScene(id).beats.reduce((n, b) => n + b.seconds, 0) * 1000;
        play(id, now, total, "idle");
        lastAuto = now;
      }
      if (episode) {
        const scene = lifeScene(episode.id),
          total = scene.beats.reduce((n, b) => n + b.seconds, 0),
          elapsed = ((now - episode.at) / episode.duration) * total;
        let used = 0,
          index = 0;
        for (let i = 0; i < scene.beats.length; i++) {
          index = i;
          if (elapsed < used + scene.beats[i].seconds) break;
          used += scene.beats[i].seconds;
        }
        const beat = scene.beats[index];
        let line: string | undefined;
        if (
          episode.source === "idle" &&
          now - lastLine >= 25000 &&
          elapsed - used < 2.2 &&
          !quietScene &&
          view.origin !== "need"
        ) {
          line = "line" in beat ? beat.line : undefined;
          if (line) lastLine = now;
        }
        // Once emitted, a bubble has a short, bounded lifetime, independent of every animation frame.
        if (
          snapshot.scene === scene.id &&
          snapshot.phase === index &&
          snapshot.line &&
          now - episode.at < episode.duration &&
          elapsed - used < 2.2
        )
          line = snapshot.line;
        set({
          scene: scene.id,
          phase: index,
          ...(episode.body ? { face: beat.face, gesture: beat.gesture } : {}),
          line,
        });
        return snapshot;
      }
      if (strong) {
        set(empty);
        return snapshot;
      }
      const micro = idleMoment(now - lastActivity, auto);
      const needFace =
        view.mood === "uncomfortable"
          ? "gentle_uneasy"
          : view.mood === "sleepy" || view.mood === "low_energy"
            ? "sleepy"
            : undefined;
      set(
        micro
          ? { gesture: micro.gesture, face: needFace || micro.face }
          : { gesture: "rest" },
      );
      return snapshot;
    },
  };
}
const actor = createLifePresentation(
  typeof performance !== "undefined" ? Date.now() : 0,
);
let timer: ReturnType<typeof setInterval> | undefined,
  users = 0;
let credits = 0;
let physical: PhysicalPet | undefined;
export const petLifePresentation = {
  ...actor,
  configure(value: number, state?: PhysicalPet) {
    credits = value;
    physical = state;
  },
  attach() {
    users++;
    if (!timer && typeof window !== "undefined") {
      const tick = () =>
        actor.update(companionInteractions.getSnapshot(), Date.now(), {
          hidden: document.hidden,
          credits,
          physical,
          evidence: petLifeEvidence.get(),
        });
      timer = setInterval(tick, 250);
      const unsubscribe = companionInteractions.subscribe(tick);
      const visibility = () => tick();
      document.addEventListener("visibilitychange", visibility);
      (this as any).dispose = () => {
        clearInterval(timer);
        timer = undefined;
        unsubscribe();
        document.removeEventListener("visibilitychange", visibility);
      };
      tick();
    }
    return () => {
      users--;
      if (users === 0) (this as any).dispose?.();
    };
  },
  touch() {
    actor.touch(Date.now());
  },
};
