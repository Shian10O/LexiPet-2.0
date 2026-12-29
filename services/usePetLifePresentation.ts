import { useEffect, useSyncExternalStore } from "react";
import { petLifePresentation } from "./petLifePresentation";
import type { relationshipView } from "./relationshipGrowth";
export function usePetLifePresentation(
  growth: ReturnType<typeof relationshipView>,
  surface: "anchor" | "stage",
  physical?: import("./petPhysicalVisual").PhysicalPet,
) {
  useEffect(() => petLifePresentation.attach(), []);
  useEffect(
    () => petLifePresentation.configure(growth.credits, physical),
    [growth.credits, physical?.fullness, physical?.digestionHealth, physical?.mood],
  );
  const life = useSyncExternalStore(
    petLifePresentation.subscribe,
    petLifePresentation.getSnapshot,
    petLifePresentation.getSnapshot,
  );
  return life;
}
