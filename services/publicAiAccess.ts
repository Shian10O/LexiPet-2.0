import { gatewayHeaders } from "./gatewaySession";
import { useEffect, useState } from "react";
type Access = {
  enabled: boolean;
  reason?: string;
  administrator?: boolean;
  revision?: string | null;
  features?: string[];
  writingTrial?: { sentenceRemaining: number; analysisUsed: boolean };
};
let current: Access = { enabled: false },
  inFlight: Promise<void> | undefined;
const listeners = new Set<(v: Access) => void>();
export function publicAiUnavailableMessage() {
  const reasons: Record<string, string> = {
    configuration_missing: "Add your own API key in Settings to use optional AI.",
    admin_required: "Connect your local LexiPet session first.",
    stopped: "AI has been paused.",
  };
  return (
    reasons[current.reason || ""] ||
    "AI is not configured or unavailable. You can practise and save without AI."
  );
}
export async function refreshPublicAiAccess() {
  if (inFlight || document.visibilityState === "hidden") return inFlight;
  inFlight = (async () => {
    try {
      const headers: Record<string, string> = await gatewayHeaders();
      const response = await fetch("/api/ai/access", { cache: "no-store", headers });
      current = response.ok ? await response.json() : { enabled: false };
    } catch {
      current = { enabled: false };
    } finally {
      for (const fn of listeners) fn({ ...current });
      if (current.enabled)
        document.dispatchEvent(new Event("lexipet-ai-access-ready"));
      inFlight = undefined;
    }
  })();
  return inFlight;
}
export function useAiAccessState(active = true) {
  const [v, setV] = useState(current);
  useEffect(() => {
    if (!active) return;
    listeners.add(setV);
    refreshPublicAiAccess();
    const timer = setInterval(refreshPublicAiAccess, 15000);
    window.addEventListener("focus", refreshPublicAiAccess);
    document.addEventListener("visibilitychange", refreshPublicAiAccess);
    return () => {
      listeners.delete(setV);
      clearInterval(timer);
      window.removeEventListener("focus", refreshPublicAiAccess);
      document.removeEventListener("visibilitychange", refreshPublicAiAccess);
    };
  }, [active]);
  return v;
}
export function usePublicAiAccess(active = true, featureId?: string, adminOnly = false) {
  const v = useAiAccessState(active);
  return active && v.enabled  &&
    (!featureId || !!v.features?.includes(featureId));
}
