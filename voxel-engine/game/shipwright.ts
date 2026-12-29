/**
 * The shipwright at the Carthage harbour (the town island, by the berth): bring a boat in and have her painted and
 * fitted out. Every boat you own can be done: the hull's paint and its trim, the sails' cloth and the emblem on
 * them, a carved figurehead, painted eyes on the bow (as on the junks), a flag at the masthead, bunting, lanterns at
 * the quarters, a name board. Prices go up with the boat's size. What you choose is kept per boat (its class: your
 * rowboat looks the same at every island), in the save's `looks`.
 */
import type { HullId, Look, SailCloth, EmblemId, FigureId } from "./hulls";
import { FORMS, PAINTS } from "./hulls";

export type WrightSection = "hull" | "trim" | "sail" | "emblem" | "figure" | "flag" | "extras";
type Opt = { label: string; icon: string; set: Partial<Look>; price: number };

const SIZE: Partial<Record<HullId, number>> = { rowboat: 0.5, jol: 0.8, smack: 1, lugger: 1.3, cog: 1.6, merchant: 2.2, ferry: 1.2 };
const COLOURS: [string, string][] = [["Red", "red"], ["Blue", "blue"], ["Green", "green"], ["Ochre", "yellow"], ["White", "white"], ["Black", "black"], ["Teal", "teal"], ["Plum", "plum"], ["Sky", "sky"], ["Bare oak", "oak"]];
const DOT: Record<string, string> = { red: "🟥", blue: "🟦", green: "🟩", yellow: "🟨", white: "⬜", black: "⬛", teal: "🟦", plum: "🟪", sky: "🟦", oak: "🟫" };

export const SECTIONS: { id: WrightSection; icon: string; name: string; sails?: boolean }[] = [
  { id: "hull", icon: "🎨", name: "Hull paint" },
  { id: "trim", icon: "🖌️", name: "Trim and top strake" },
  { id: "sail", icon: "⛵", name: "Sail cloth", sails: true },
  { id: "emblem", icon: "🦁", name: "Emblem on the sail", sails: true },
  { id: "figure", icon: "🐉", name: "Figurehead" },
  { id: "flag", icon: "🚩", name: "Masthead flag", sails: true },
  { id: "extras", icon: "🏮", name: "Fittings" },
];

/** what can be had for a section, priced for this boat */
export function options(id: HullId, s: WrightSection): Opt[] {
  const k = SIZE[id] ?? FORMS[id].own?.size ?? 1, p = (n: number) => Math.max(5, Math.round((n * k) / 5) * 5);
  switch (s) {
    case "hull": return COLOURS.map(([n, c]) => ({ label: n, icon: DOT[c]!, set: { hull: PAINTS[c] }, price: p(30) }));
    case "trim": return COLOURS.map(([n, c]) => ({ label: n, icon: DOT[c]!, set: { trim: PAINTS[c] }, price: p(15) }));
    case "sail": return ([["Slate grey", "slate", "🩶"], ["Linen", "linen", "🤍"], ["Bleached white", "white", "⚪"], ["Tanned", "tan", "🟫"], ["Red ochre", "ochre", "🟧"], ["Red and white stripes", "stripes", "🍬"], ["Blue and white", "blue", "🔷"]] as [string, SailCloth, string][]).map(([n, c, i]) => ({ label: n, icon: i, set: { sail: c }, price: p(40) }));
    case "emblem": return ([["None", "none", "▫️"], ["Three lions", "lions", "🦁"], ["The sun", "sun", "☀️"], ["A fish", "fish", "🐟"], ["A star", "star", "⭐"], ["Compass rose", "rose", "🧭"]] as [string, EmblemId, string][]).map(([n, e, i]) => ({ label: n, icon: i, set: { emblem: e }, price: e === "none" ? 0 : p(30) }));
    case "figure": return ([["None", "none", "▫️"], ["Dragon", "dragon", "🐉"], ["Golden lion", "lion", "🦁"], ["Swan", "swan", "🦢"], ["Sea maiden", "maiden", "🧜"]] as [string, FigureId, string][]).map(([n, f, i]) => ({ label: n, icon: i, set: { figure: f }, price: f === "none" ? 0 : p(60) }));
    case "flag": return COLOURS.filter(([, c]) => c !== "oak").map(([n, c]) => ({ label: n, icon: DOT[c]!, set: { flag: PAINTS[c] }, price: p(10) }));
    case "extras": return [
      { label: "Painted eyes on the bow", icon: "👁️", set: { eyes: true }, price: p(20) },
      { label: "Bunting from bow to stern", icon: "🎏", set: { bunting: true }, price: p(25) },
      { label: "Lanterns at the quarters", icon: "🏮", set: { lanterns: true }, price: p(30) },
      { label: "A name board on her stern", icon: "🪧", set: { name: "?" }, price: p(15) },
    ];
  }
}
/** does she already have this? (a fitting: on; a colour or a choice: the one she has) */
export function has(look: Look, o: Opt) {
  const [k, v] = Object.entries(o.set)[0]!;
  if (k === "name") return !!look.name;
  return (look as Record<string, unknown>)[k] === v;
}
/** what a section shows now */
export function current(id: HullId, look: Look, s: WrightSection) {
  const o = options(id, s).find((x) => has(look, x));
  if (s === "extras") return ["eyes", "bunting", "lanterns", "name"].filter((k) => (look as Record<string, unknown>)[k]).length + " fitted";
  return o ? `${o.icon} ${o.label}` : "As she came";
}
/** apply (a fitting already on comes off again, for free) */
export function apply(look: Look, o: Opt): Look {
  const [k, v] = Object.entries(o.set)[0]! as [keyof Look, unknown];
  const out: Look = { ...look };
  if (typeof v === "boolean" || k === "name") { if (out[k]) delete out[k]; else (out as Record<string, unknown>)[k] = k === "name" ? o.set.name : v; }
  else (out as Record<string, unknown>)[k] = v;
  return out;
}
export const NAMES = ["Gull", "Halcyon", "Bella Marta", "Old Bram", "Saint Elmo", "Seafarer", "Tern", "Morning Star", "Vinara Rose", "Pelican", "Dolphin", "Hedda's Pride"];
