import { create } from "zustand";
import type { SceneStatus } from "@/types/experience";

export const DEFAULT_TEXT = "Joy";

interface ExperienceState {
  text: string;
  status: SceneStatus;
  /** True when the last input contained characters the font can't draw. */
  hasUnsupported: boolean;
  setText: (text: string) => void;
  setStatus: (status: SceneStatus) => void;
  setHasUnsupported: (value: boolean) => void;
}

export const useExperienceStore = create<ExperienceState>((set) => ({
  text: DEFAULT_TEXT,
  status: "loading",
  hasUnsupported: false,
  setText: (text) => set({ text }),
  setStatus: (status) => set({ status }),
  setHasUnsupported: (hasUnsupported) => set((s) => (s.hasUnsupported === hasUnsupported ? s : { hasUnsupported })),
}));
