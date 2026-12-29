let active = 0;
const listeners = new Set<() => void>();
export const petStageSurface = {
  getSnapshot: () => active > 0,
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  },
  enter: () => {
    active++;
    listeners.forEach((fn) => fn());
    return () => {
      active = Math.max(0, active - 1);
      listeners.forEach((fn) => fn());
    };
  },
};
