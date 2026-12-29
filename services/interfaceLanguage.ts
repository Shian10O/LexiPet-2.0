import { useSyncExternalStore } from "react";
import { interfaceMessages } from "./interfaceMessages";
export type InterfaceLanguage = "zh-CN" | "en";
const key = "lexipet_interface_language_v1";
function read(): InterfaceLanguage {
  try { return typeof window !== "undefined" && window.localStorage.getItem(key) === "zh-CN" ? "zh-CN" : "en"; }
  catch { return "en"; }
}
let language = read();
const subscribers = new Set<() => void>();
function sync() {
  if (typeof document !== "undefined") document.documentElement.lang = language;
  subscribers.forEach((fn) => fn());
}
export function setInterfaceLanguage(value: InterfaceLanguage) {
  if (value !== "en" && value !== "zh-CN") return;
  language = value;
  try {
    window.localStorage.setItem(key, value);
  } catch {}
  sync();
}
export function getInterfaceLanguage() {
  return language;
}
export function useInterfaceLanguage() {
  return useSyncExternalStore(
    (callback) => {
      subscribers.add(callback);
      return () => {
        subscribers.delete(callback);
      };
    },
    () => language,
    () => "zh-CN" as InterfaceLanguage,
  );
}
export function tUi(english: string, values?: Record<string, string | number>) {
  const message =
    language === "en" ? english : (interfaceMessages[english] ?? english);
  return values
    ? message.replace(/\{(\w+)\}/g, (token, key) =>
        values[key] === undefined ? token : String(values[key]),
      )
    : message;
}
if (typeof window !== "undefined") {
  window.addEventListener("storage", (event) => {
    if (event.key === key) {
      language = read();
      sync();
    }
  });
  sync();
}
