/**
 * Runes: learnt one at a time from the stones in the dwarves' hall (medieval/dwarfhall-life.ts), then carved into what
 * you own. Winning goes on a weapon; the others on a thing the hall has on its shelf, which you carry from then on.
 * What you know and what is carved are kept with your deeds (`PlaceCtx.has`, `gain`), like anything else that is yours.
 */
export type RuneId = "win" | "ale" | "speech" | "thought";
export type Rune = { id: RuneId; name: string; icon: string; does: string; /** what it is carved into, where that is not a weapon */ thing?: string };

/** what each rune does, as numbers */
export const WIN_HARM = 1.2, ALE_SLOWS = 0.75, SPEECH_PAYS = 1.08, THOUGHT_LEARNS = 1.25;
/** what fills the carving */
export const CARVE = "Gold ore";

export const RUNES: readonly Rune[] = [
  { id: "win", name: "Winning", icon: "⚔️", does: "20% more harm with that weapon" },
  { id: "ale", name: "Ale", icon: "🍺", thing: "drinking horn", does: "hunger and thirst come on a quarter slower" },
  { id: "speech", name: "Speech", icon: "🏅", thing: "brooch", does: "market stalls pay 8% more for what no shop sells" },
  { id: "thought", name: "Thought", icon: "💡", thing: "headband", does: "weapon skills grow a quarter faster" },
];

/** the deed that says you have learnt it, and the one that says it is carved (on a weapon: which) */
export const knownRune = (id: RuneId) => `rune:${id}`;
export const carvedRune = (id: RuneId, on?: string) => (on ? `carved:${id}:${on}` : `carved:${id}`);
