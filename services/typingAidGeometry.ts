export interface AidGeometry {
  x: number;
  y: number;
  scale: number;
}
export const TYPING_AID_GEOMETRY_KEY = "lexipet_typing_aid_geometry";
export const TYPING_AID_VISIBLE_KEY = "lexipet_typing_aid_visible";
export const AID_BASE_SIZE = { width: 438, height: 230 };
export function clampAidGeometry(
  value: AidGeometry,
  viewport: { width: number; height: number },
  size = AID_BASE_SIZE,
): AidGeometry {
  const fit = Math.max(
    0.3,
    Math.min(
      (viewport.width - 16) / size.width,
      (viewport.height - 16) / size.height,
    ),
  );
  const max = Math.min(
    1.45,
    fit,
    Math.max(0.85, (viewport.width * 0.65) / size.width),
    Math.max(0.85, (viewport.height * 0.4) / size.height),
  );
  const min = Math.min(0.85, max);
  const scale = Math.max(
    min,
    Math.min(max, Number.isFinite(value.scale) ? value.scale : 1),
  );
  return {
    scale,
    x: Math.max(
      8,
      Math.min(
        Math.max(8, viewport.width - size.width * scale - 8),
        Number.isFinite(value.x) ? value.x : 8,
      ),
    ),
    y: Math.max(
      8,
      Math.min(
        Math.max(8, viewport.height - size.height * scale - 8),
        Number.isFinite(value.y) ? value.y : 8,
      ),
    ),
  };
}
export function defaultAidGeometry(viewport: {
  width: number;
  height: number;
}): AidGeometry {
  return clampAidGeometry(
    {
      x: viewport.width / 2 - AID_BASE_SIZE.width / 2,
      y: viewport.height - AID_BASE_SIZE.height - 24,
      scale: 1,
    },
    viewport,
  );
}
export function restoreAidGeometry(
  saved: string | null,
  viewport: { width: number; height: number },
): AidGeometry {
  try {
    const value = JSON.parse(saved || "null");
    if (value && [value.x, value.y, value.scale].every(Number.isFinite))
      return clampAidGeometry(value, viewport);
  } catch {}
  return defaultAidGeometry(viewport);
}
