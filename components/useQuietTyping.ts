import { useEffect, type RefObject } from "react";

/** A non-React presentation flag, applied after the input's own event handler. */
export function useQuietTyping(root: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let pause: ReturnType<typeof setTimeout> | undefined;
    const activity = (event: Event) => {
      const surface = root.current;
      if (!surface) return;
      const target = event.target as HTMLElement | null;
      const field = target?.closest?.('main,[role="dialog"]');
      const physicalPractice =
        target === document.body &&
        ["Feeding", "Studio", "Companion Time", "Digestion"].includes(
          surface.dataset.uiScene || "",
        );
      if (!field && !physicalPractice) return;
      if (
        event instanceof KeyboardEvent &&
        (event.ctrlKey ||
          event.metaKey ||
          event.altKey ||
          (event.key.length !== 1 && event.key !== "Backspace"))
      )
        return;
      surface.dataset.uiTyping = "true";
      clearTimeout(pause);
      pause = setTimeout(() => delete surface.dataset.uiTyping, 2400);
    };
    // Bubble phase deliberately follows the React input handler; no state/store update.
    document.addEventListener("input", activity, { passive: true });
    document.addEventListener("keydown", activity, { passive: true });
    return () => {
      clearTimeout(pause);
      document.removeEventListener("input", activity);
      document.removeEventListener("keydown", activity);
      if (root.current) delete root.current.dataset.uiTyping;
    };
  }, [root]);
}
