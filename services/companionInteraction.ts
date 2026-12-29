import {completionDialogue} from "./learningCompletion";
import { keyboardCompanionLine } from "./keyboardCompanion";
import type { PetEngineState } from "./petStateEngine";

export const reactionVocabulary = [
  "idle_content",
  "idle_curious",
  "watching",
  "focused",
  "attentive",
  "encouraging",
  "small_success",
  "delighted",
  "excited",
  "relieved",
  "wants_company",
  "patted",
  "playful",
  "surprised",
  "sleepy",
] as const;
export type CompanionReaction = (typeof reactionVocabulary)[number];
export type CompanionScene =
  | "forage"
  | "feeding"
  | "digestion"
  | "companion"
  | "practice"
  | "clinic"
  | "archive"
  | "settings";
type Intensity = "calm" | "engaged" | "cheerful" | "excited";
export type CompanionEvent =
  | { type: "scene"; scene: CompanionScene }
  | { type: "typing" }
  | { type: "input_finished" }
  | { type: "input_completed" }
  | { type: "detail_opened" | "detail_closed" | "ai_started" | "ai_finished" }
  | {
      type:
        | "capture"
        | "feeding_completed"
        | "digestion_completed"
        | "review_completed"
        | "review_session_completed"
        | "practice_completed"
        | "clinic_completed";
      id?: string;
      moreAvailable?: boolean;
    }
  | { type: "hover" | "review_started" | "review_ended"; id?: string }
  | { type: "pat" }
  | { type:"learning_set_completed"; id:string; kind:import("./learningCompletion").CompletionKind }
  | { type: "support" }; // Hint/Forgot/Again/typo are never negative or intensity penalties.
export type CompanionVisualEvent = CompanionEvent["type"] | "ambient";
export interface CompanionCue {
  event: CompanionVisualEvent;
  token: number;
  spatial?: true;
  completedKind?: import("./learningCompletion").CompletionKind;
  startedAt: number;
  until: number;
}
export interface CompanionPresentation {
  scene: CompanionScene;
  mood: PetEngineState["mood"];
  cue?: CompanionCue;
  reaction: CompanionReaction;
  origin: "action" | "interaction" | "need" | "ambient";
  intensity: Intensity;
  version: number;
  typing: boolean;
  keyboardLine?: string;
  bubble?: {
    text: string;
    until: number;
    action?: "feeding" | "digestion" | "companion";
  };
}
const learningScenes = new Set<CompanionScene>([
  "feeding",
  "digestion",
  "companion",
  "practice",
  "clinic",
]);
export const companionInteractionConfig = {
  crossRegionCooldownMs: 8 * 60 * 1000,
  bubbleCooldownMs: 25000,
  bubbleDurationMs: 4500,
  invitationDurationMs: 11000,
  actionDurationMs: 6500,
  expressionCooldownMs: 1800,
  typingPauseMs: 2400,
  ambientPeriodMs: 45000,
  intensityDecayMs: 90000,
  patBurstMs: 1800,
};

/** Ephemeral presentation only: no storage, AI, learning facts or engine writes. */
export function createCompanionManager(now: () => number = Date.now) {
  const config = companionInteractionConfig;
  const sessionStarted = now();
  let scene: CompanionScene = "forage",
    details = 0,
    aiPending = 0;
  let need: PetEngineState["primaryNeed"] = "none",
    mood: PetEngineState["mood"] = "content";
  type Candidate = {
    reaction: CompanionReaction;
    until: number;
    cue?: CompanionCue;
  };
  let action: Candidate | undefined, interaction: Candidate | undefined;
  let cueSequence = 0,
    lastActivity = now(),
    lastAmbient = now(),
    lastHover = -Infinity;
  let lastCrossRegion = -Infinity;
  const startedReviews = new Set<string>();
  const cue = (event: CompanionVisualEvent, duration: number): CompanionCue => {
    const important =
      event === "feeding_completed" || event === "review_session_completed";
    const spatial =
      important && now() - lastCrossRegion >= config.crossRegionCooldownMs;
    if (spatial) lastCrossRegion = now();
    return {
      event,
      token: ++cueSequence,
      startedAt: now(),
      until: now() + duration,
      ...(spatial ? { spatial: true as const } : {}),
    };
  };
  let bubble: CompanionPresentation["bubble"];
  let lastBubble = -Infinity,
    lastExpression = -Infinity,
    lastTyped = -Infinity;
  let completions = 0,
    lastCompletion = now(),
    lastPat = -Infinity,
    patBurst = 0;
  let version = 0;
  const seen = new Set<string>(),
    listeners = new Set<() => void>();
  let snapshot: CompanionPresentation = {
    scene,
    mood,
    reaction: "idle_content",
    origin: "ambient",
    intensity: "calm",
    version: 0,
    typing: false,
  };
  const intensity = (): Intensity =>
    completions >= 6
      ? "excited"
      : completions >= 3
        ? "cheerful"
        : completions >= 1
          ? "engaged"
          : "calm";
  const publish = () => {
    const at = now(),
      typing = at - lastTyped < config.typingPauseMs;
    if (action && action.until <= at) action = undefined;
    if (interaction && interaction.until <= at) interaction = undefined;
    if (bubble && (bubble.until <= at || typing)) bubble = undefined;
    if (completions && at - lastCompletion >= config.intensityDecayMs) {
      completions = Math.max(0, completions - 1);
      lastCompletion = at;
    }
    let reaction: CompanionReaction, origin: CompanionPresentation["origin"];
    if (action) {
      reaction = action.reaction;
      origin = "action";
    } else if (aiPending) {
      reaction = "attentive";
      origin = "interaction";
    } else if (typing && learningScenes.has(scene)) {
      reaction = scene === "digestion" ? "focused" : "watching";
      origin = "interaction";
    } else if (interaction) {
      reaction = interaction.reaction;
      origin = "interaction";
    } else if (need !== "none" && !details && scene !== "settings") {
      reaction =
        need === "companion"
          ? "wants_company"
          : need === "digestion"
            ? "focused"
            : "encouraging";
      origin = "need";
    } else {
      reaction =
        mood === "sleepy"
          ? "sleepy"
          : details || Math.floor(at / config.ambientPeriodMs) % 3 === 1
            ? "idle_curious"
            : (
                [
                  "idle_content",
                  "idle_curious",
                  "playful",
                  "idle_content",
                  "sleepy",
                ] as const
              )[Math.floor(at / config.ambientPeriodMs) % 5];
      origin = "ambient";
    }
    // Low-frequency, presentation-only idle motion. Never a learning event or reward.
    if (
      origin === "ambient" &&
      !typing &&
      !details &&
      ["forage", "feeding", "digestion", "companion"].includes(scene) &&
      at - lastActivity >= 22000 &&
      at - lastAmbient >= 30000
    ) {
      interaction = { reaction, until: at + 2800, cue: cue("ambient", 2800) };
      lastAmbient = at;
      origin = "interaction";
    }
    const changed =
      reaction !== snapshot.reaction ||
      origin !== snapshot.origin ||
      intensity() !== snapshot.intensity;
    if (changed) version++;
    const next = {
      scene,
      mood,
      ...((
        origin === "action"
          ? action?.cue
          : origin === "interaction" && !typing && !aiPending
            ? interaction?.cue
            : undefined
      )
        ? { cue: (origin === "action" ? action!.cue : interaction!.cue)! }
        : {}),
      reaction,
      origin,
      intensity: intensity(),
      version,
      typing,
      ...(bubble ? { bubble } : {}),
      keyboardLine: keyboardCompanionLine(
        { typing, bubble, mood, origin },
        at - sessionStarted,
      ),
    };
    if (JSON.stringify(next) !== JSON.stringify(snapshot)) {
      snapshot = next;
      listeners.forEach((listener) => listener());
    }
  };
  const show = (
    reaction: CompanionReaction,
    text?: string,
    bypass = false,
    invitation?: CompanionPresentation["bubble"]["action"],
    event: CompanionVisualEvent = "input_completed",
  ) => {
    const at = now();
    action = {
      reaction,
      until: at + config.actionDurationMs,
      cue: cue(event, config.actionDurationMs),
    };
    lastActivity = at;
    // An accepted action can vary its visual variant even when the semantic is unchanged.
    version++;
    lastExpression = at;
    if (
      text &&
      at - lastTyped >= config.typingPauseMs &&
      (bypass || at - lastBubble >= config.bubbleCooldownMs)
    ) {
      bubble = {
        text,
        until:
          at +
          (invitation ? config.invitationDurationMs : config.bubbleDurationMs),
        ...(invitation ? { action: invitation } : {}),
      };
      lastBubble = at;
    }
    publish();
  };
  return {
    getSnapshot: () => snapshot,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    configure(state: Pick<PetEngineState, "primaryNeed" | "mood">) {
      need = state.primaryNeed;
      mood = state.mood;
      publish();
    },
    tick: publish,
    dispatch(event: CompanionEvent) {
      const at = now();
      if (event.type === "support") return;
      if (event.type === "scene") {
        if (scene === event.scene) return;
        scene = event.scene;
        completions = 0;
        lastCompletion = at;
        lastTyped = -Infinity;
        action = undefined;
        interaction = undefined;
        lastActivity = lastAmbient = at;
        bubble = undefined;
        aiPending = 0;
        publish();
        // A navigation acknowledgement, never a new reminder schedule or background invitation.
        if (scene === "feeding")
          show("encouraging", "One bite?", false, undefined, "scene");
        else if (scene === "digestion") {
          interaction = {
            reaction: "focused",
            until: at + 3400,
            cue: cue("scene", 3400),
          };
          publish();
        } else if (scene === "companion" && need === "companion")
          show("wants_company", "Play?", true, "companion", "scene");
        return;
      }
      if (event.type === "hover") {
        if (
          action ||
          interaction ||
          at - lastTyped < config.typingPauseMs ||
          at - lastHover < 6000
        )
          return;
        lastHover = at;
        interaction = {
          reaction: "idle_curious",
          until: at + 1800,
          cue: cue("hover", 1800),
        };
        publish();
        return;
      }
      if (event.type === "review_started") {
        if (event.id && startedReviews.has(event.id)) return;
        if (event.id) {
          startedReviews.add(event.id);
          if (startedReviews.size > 1000)
            startedReviews.delete(startedReviews.values().next().value!);
        }
        lastActivity = at;
        if (action?.cue?.event === "scene") action = undefined;
        interaction = {
          reaction: "wants_company",
          until: at + 3200,
          cue: cue("review_started", 3200),
        };
        if(!action && at-lastTyped>=config.typingPauseMs){bubble={text:"Let's try this one!",until:at+config.bubbleDurationMs};lastBubble=at;}
        publish();
        return;
      }
      if (event.type === "review_ended") {
        // Keep the presentation receipt: switching modes never re-offers this same session.
        if (scene === "companion") {
          action = interaction = undefined;
          bubble = undefined;
          completions = 0;
          lastActivity = at;
          publish();
        }
        return;
      }
      if (event.type === "typing") {
        lastTyped = lastActivity = at;
        // Interrupt motion without changing the semantic reaction or retaining a replay queue.
        if (action) action.cue = undefined;
        interaction = undefined;
        publish();
        return;
      }
      if (event.type === "input_finished") {
        lastTyped = -Infinity;
        publish();
        return;
      }
      if (event.type === "input_completed") {
        lastTyped = -Infinity;
        publish();
        if (!action && at - lastExpression >= config.expressionCooldownMs)
          show("small_success");
        return;
      }
      if (event.type === "detail_opened" || event.type === "detail_closed") {
        details = Math.max(
          0,
          details + (event.type === "detail_opened" ? 1 : -1),
        );
        publish();
        return;
      }
      if (event.type === "ai_started") {
        aiPending++;
        publish();
        return;
      }
      if (event.type === "ai_finished") {
        aiPending = Math.max(0, aiPending - 1);
        publish();
        if (!action && at - lastExpression >= config.expressionCooldownMs)
          show("small_success");
        return;
      }
      if (event.type === "pat") {
        patBurst = at - lastPat < config.patBurstMs ? patBurst + 1 : 1;
        lastPat = at;
        show(
          patBurst >= 5 ? "surprised" : patBurst >= 2 ? "playful" : "patted",
          patBurst >= 5
            ? "Tickles!"
            : patBurst >= 2
              ? "Hi again."
              : "Hello there.",
          false,
          undefined,
          "pat",
        );
        return;
      }
      if ("id" in event && event.id) {
        if (seen.has(event.id)) return;
        seen.add(event.id);
        if (seen.size > 1000) seen.delete(seen.values().next().value!);
      }
      if (event.type === "learning_set_completed") {
        lastTyped=-Infinity;
        show(event.kind==="digestion"?"relieved":"delighted",completionDialogue[event.kind],true,undefined,"learning_set_completed");
        if(action?.cue)action.cue.completedKind=event.kind;
        publish();return;
      }
      if (event.type === "capture") {
        if (at - lastExpression >= config.expressionCooldownMs && !action)
          show("small_success", undefined, false, undefined, "capture");
        return;
      }
      // Completion is a meaningful input boundary, even when the last physical key was Enter.
      lastTyped = -Infinity;
      completions++;
      lastCompletion = at;
      if (event.type === "feeding_completed")
        show(
          intensity() === "excited" ? "excited" : "delighted",
          event.moreAvailable ? "One more?" : "Got it.",
          false,
          event.moreAvailable ? "feeding" : undefined,
          "feeding_completed",
        );
      else if (event.type === "digestion_completed"){
        show("relieved", "Better.", false, undefined, "digestion_completed");
        if(action){action.until=at+1200;if(action.cue)action.cue.until=at+1200;}publish();
      }
      else if (event.type === "review_session_completed")
        show(
          "excited",
          "Lovely company.",
          true,
          undefined,
          "review_session_completed",
        );
      else if (event.type === "review_completed")
        show(
          "delighted",
          "Nice time together.",
          false,
          undefined,
          "review_completed",
        );
      else if (event.type === "clinic_completed")
        show("small_success", undefined, false, undefined, "clinic_completed");
      else show("small_success", scene === "clinic" ? undefined : "Nice work.");
    },
  };
}
export const companionInteractions = createCompanionManager();
export const companionSignal = (event: CompanionEvent) =>
  companionInteractions.dispatch(event);
