import React, { useLayoutEffect, useState } from "react";
import { createPortal } from "react-dom";
/** Sibling of the animated page, never inside its transformed containing block. */
export default function InsightPortal({children}: {children: React.ReactNode}) {
  const [target, setTarget] = useState<HTMLDivElement>();
  useLayoutEffect(() => {
    const node = document.createElement("div");
    node.dataset.insightPortal = "true";
    node.style.setProperty("display", "contents", "important");
    const scene = document.querySelector("[data-ui-scene]");
    if (scene) {
      const theme = getComputedStyle(scene);
      for (const key of ["--ui-page", "--ui-soft", "--ui-solid", "--ui-border", "--ui-ring"]) {
        const value = theme.getPropertyValue(key);
        if (value) node.style.setProperty(key, value);
      }
    }
    (document.getElementById("root") || document.body).append(node);
    setTarget(node);
    return () => node.remove();
  }, []);
  return target ? createPortal(children, target) : null;
}
