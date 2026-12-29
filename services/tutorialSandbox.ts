import { createContext, useContext } from "react";
/** Tutorial-only storage. Product components continue using the native store by default. */
export const TutorialStorage = createContext<Storage | null>(null);
export function usePracticeStorage(): Storage {
  return useContext(TutorialStorage) || window.localStorage;
}
export function createTutorialStorage(): Storage {
  const data = new Map<string, string>();
  return {
    get length() { return data.size; },
    clear: () => data.clear(),
    getItem: (key) => data.get(key) ?? null,
    key: (index) => [...data.keys()][index] ?? null,
    removeItem: (key) => { data.delete(key); },
    setItem: (key, value) => { data.set(String(key), String(value)); },
  };
}
