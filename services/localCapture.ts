import { createContext } from "react";
import type { CapturedWord } from "../types";
export const LocalCaptureContext = createContext<
  ((word: CapturedWord) => void) | null
>(null);
