import { useLayoutEffect, useRef } from "react";
/** Bounded presentation-only head tracking; paused in hidden documents, no input listeners or state writes. */
export function usePetDialoguePosition(
  anchorSelector: string,
  content: string | undefined,
  token?: number,
  disabled = false,
) {
  const element = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = element.current;
    if (!el || disabled || !content) return;
    const anchor = el.closest(anchorSelector),
      host = anchor?.querySelector("[data-soft-pet]");
    if (!anchor || !host) return;
    let frame = 0,
      last = 0;
    const start = performance.now();
    const position = (time: number) => {
      if (time - last > 65 && !document.hidden) {
        last = time;
        const body = host.shadowRoot?.querySelector(".blob");
        if (!body) {
          frame = requestAnimationFrame(position);
          return;
        }
        const a = anchor.getBoundingClientRect(),
          b = body.getBoundingClientRect(),
          bubble = el.getBoundingClientRect();
        const x = Math.max(
          6,
          Math.min(
            a.width - bubble.width - 6,
            b.left - a.left + b.width * 0.5 - bubble.width * 0.5 + 9,
          ),
        );
        el.style.setProperty("--bubble-x", `${x}px`);
        el.style.setProperty(
          "--bubble-y",
          `${Math.max(0, b.top - a.top - bubble.height - 11)}px`,
        );
      }
      if (time - start < 21000) frame = requestAnimationFrame(position);
    };
    frame = requestAnimationFrame(position);
    return () => cancelAnimationFrame(frame);
  }, [anchorSelector, content, token, disabled]);
  return element;
}
