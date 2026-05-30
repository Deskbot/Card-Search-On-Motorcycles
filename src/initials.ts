import { normalise } from "./text.ts"

export const knownInitials: Partial<Record<string, () => string>> = {
  "dad": () => normalise("Dark Armed Dragon"),
  "dm": () => normalise("Dark Magician"),
  "ds": () => normalise("Dimensional Shifter"),
  "jd": () => normalise("Judgment Dragon"),
  "tt": () => normalise("Torrential Tribute"),
}
