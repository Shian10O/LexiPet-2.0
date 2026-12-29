import type {
  CompanionPresentation,
  CompanionReaction,
} from "./companionInteraction";

// Species-independent business semantics end here. A future renderer can replace
// these visual pools without changing module events or persistent pet facts.
const pools: Record<CompanionReaction, string[]> = {
  idle_content: ["(◕‿◕)", "(•‿•)"],
  idle_curious: ["(・ω・)", "(•ᴗ•)"],
  watching: ["(•‿•)", "(・ω・)"],
  focused: ["(•̀ᴗ•́)و", "( •̀ ω •́ )"],
  attentive: ["(・ω・)", "(•ᴗ•)"],
  encouraging: ["(•‿•)づ", "(ง •̀ᴗ•́)ง"],
  small_success: ["(ᵔᴗᵔ)", "(•ᴗ•)و"],
  delighted: ["(≧▽≦)", "ヾ(⌐■_■)ノ♪", "(＾▽＾)"],
  excited: ["ヽ(≧▽≦)ﾉ", "٩(ˊᗜˋ*)و", "ヾ(＾∇＾)ノ"],
  relieved: ["(˘▾˘)", "( ⁎ᵕᴗᵕ⁎ )"],
  wants_company: ["(•‿•)ノ", "(＾ω＾)づ"],
  patted: ["(˘ᴗ˘)", "(ᵔᵕᵔ)"],
  playful: ["(≧ω≦)", "(ﾉ◕ヮ◕)ﾉ"],
  surprised: ["(⊙▽⊙)", "(°◡°)"],
  sleepy: ["(－_－)zZ", "( ˘ω˘ )"],
};
const warm = ["(๑˃ᴗ˂)ﻭ", "(⁎ᵕᴗᵕ⁎)"];
const close = ["(づ◕‿◕)づ", "(♡˙︶˙♡)", "(つ≧▽≦)つ"];
const affectionate = new Set<CompanionReaction>([
  "patted",
  "playful",
  "delighted",
  "excited",
  "small_success",
]);
export function createKaomojiRenderer() {
  let key = "",
    last = "",
    result = { text: "(◕‿◕)", motion: "none" };
  return (view: CompanionPresentation, bond: number) => {
    const nextKey = `${view.version}:${view.reaction}:${view.intensity}:${bond >= 65 ? "close" : bond >= 30 ? "warm" : "normal"}`;
    if (nextKey === key) return result;
    key = nextKey;
    const pool = [
      ...pools[view.reaction],
      ...(affectionate.has(view.reaction)
        ? bond >= 65
          ? close
          : bond >= 30
            ? warm
            : []
        : []),
    ];
    // Higher Bond favors affection, but low Bond remains friendly and expressive.
    const offset =
      affectionate.has(view.reaction) && bond >= 30
        ? pools[view.reaction].length
        : 0;
    let index = (offset + view.version) % pool.length;
    if (pool[index] === last) index = (index + 1) % pool.length;
    last = pool[index];
    result = {
      text: last,
      motion:
        view.origin === "action" &&
        [
          "delighted",
          "excited",
          "playful",
          "patted",
          "surprised",
          "relieved",
        ].includes(view.reaction)
          ? view.intensity === "excited" || view.reaction === "excited"
            ? "celebrate"
            : "soft"
          : "none",
    };
    return result;
  };
}
export const kaomojiRenderer = createKaomojiRenderer();
