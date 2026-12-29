export interface TypingGuidance {
  answerVisibility: "hidden" | "visible";
  inputMode: "recall" | "copy" | "free";
  nextChar?: string;
}
export const guidedNextKey = (task: TypingGuidance) =>
  task.answerVisibility === "visible" && task.inputMode === "copy"
    ? task.nextChar || ""
    : "";
export type TypingProgress = (
  nextChar: string,
  task?: Omit<TypingGuidance, "nextChar">,
) => void;
let current: TypingGuidance = {
  answerVisibility: "hidden",
  inputMode: "free",
  nextChar: "",
};
const subscribers = new Set<() => void>();
export const typingGuidance = {
  getSnapshot: () => current,
  subscribe: (listener: () => void) => {
    subscribers.add(listener);
    return () => {
      subscribers.delete(listener);
    };
  },
};
export const reportTypingProgress: TypingProgress = (nextChar, task) => {
  // Missing task metadata fails closed, so future recall modes cannot leak answers.
  const next = {
    nextChar: nextChar || "",
    ...(task || {
      answerVisibility: "hidden" as const,
      inputMode: "free" as const,
    }),
  };
  if (JSON.stringify(current) === JSON.stringify(next)) return;
  current = next;
  subscribers.forEach((listener) => listener());
};
