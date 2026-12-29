/**
 * Making things out of what you gather: weapons, armor, arrows, tools, bigger packs and chests, from wood, stone, flint,
 * iron, hides, antler and cloth.
 *
 * Each `Make` is done somewhere: by hand wherever you are, or at a craftsman's `bench` with his tools in your bag. The
 * place shows its rows (`makeRows`); the backpack's Make tab shows them all, and says where to go for the rest.
 * A weapon or a piece of armor comes to you as a deed (game/arms.ts), so there is only ever one of each to make.
 */
import { gearOf, isWeapon, tell } from "./arms";
import { PACKS } from "./pack";
import { label } from "./cook";
import { toolOf, type ToolId } from "./kit";
import type { PlaceCtx, Row } from "./places";
import type { BoxKind } from "./props";
import { HOLDS } from "./storage";

export type Bench = "hand" | "forge" | "anvil" | "wood" | "bower" | "loom";
export type Make = {
  id: string; at: Bench; needs: Readonly<Record<string, number>>;
  /** what you get: a thing for the pack, a piece of arms or a pack (deeds), a tool, a box in your arms, or a campfire (its name) in front of you */
  out: { item: string; n: number } | { gear: string } | { pack: string } | { tool: ToolId } | { box: BoxKind } | { fire: string };
  said?: string };

export const BENCH: Record<Bench, { name: string; icon: string; where: string; tools: readonly string[]; /** who sells the tools */ sold: string }> = {
  hand: { name: "By hand", icon: "✋", where: "", tools: [], sold: "" },
  forge: { name: "The forge", icon: "🔥", where: "at the smith's forge", tools: ["Tongs"], sold: "" },
  anvil: { name: "The anvil", icon: "⚒️", where: "at the smith's anvil", tools: ["Hammer", "Tongs"], sold: "" },
  wood: { name: "The carpenter's bench", icon: "🪚", where: "at the carpenter's bench", tools: ["Plane"], sold: "" },
  bower: { name: "The bow maker's bench", icon: "🏹", where: "in the elves' grove", tools: [], sold: "" },
  loom: { name: "The elves' loom", icon: "🧶", where: "in the elves' grove", tools: [], sold: "" },
};
/** a land fills this (and who sells the tools of each bench) with what can be made in it (medieval/terms.ts) */
export const MAKES: Make[] = [];

type Shown = { icon: string; name: string; sub: string };
function outOf(c: PlaceCtx, m: Make): Shown {
  const o = m.out;
  if ("item" in o) return { icon: c.icon(o.item), name: `${label(o.item)}${o.n > 1 ? ` × ${o.n}` : ""}`, sub: "" };
  if ("gear" in o) { const g = gearOf(o.gear)!; return { icon: g.icon, name: g.name, sub: tell(g) }; }
  if ("pack" in o) { const p = PACKS.find((e) => e.id === o.pack)!; return { icon: "🎒", name: p.name, sub: `${p.slots} slots` }; }
  if ("tool" in o) { const t = toolOf(o.tool)!; return { icon: t.icon, name: t.name, sub: t.use }; }
  if ("fire" in o) return { icon: "🔥", name: o.fire, sub: "Laid in front of you: cook over it" };
  const H = HOLDS[o.box]; return { icon: H.icon, name: H.name, sub: `Holds ${H.cap}${o.box === "chest" ? ", anything you like. It rides on a cart too" : ""}` };
}
/** you have it already, and there is no use in two (a pack: or a bigger one) */
export function made(c: PlaceCtx, m: Make) {
  const o = m.out, has = (id: string) => !!c.has?.(id);
  if ("gear" in o) return has(o.gear);
  if ("pack" in o) return PACKS.slice(PACKS.findIndex((p) => p.id === o.pack)).some((p) => has(p.id));
  return "tool" in o && !!c.owns?.(o.tool);
}
const enough = (c: PlaceCtx, m: Make) => Object.entries(m.needs).every(([k, n]) => (c.bag[k] ?? 0) >= n);
const lacks = (c: PlaceCtx, at: Bench) => BENCH[at].tools.filter((k) => !((c.bag[k] ?? 0) >= 1));

/** make it, here and now: false if something is missing */
export function doMake(c: PlaceCtx, m: Make) {
  if (made(c, m) || lacks(c, m.at).length || !enough(c, m)) return false;
  const o = m.out, p = c.me;
  if ("fire" in o) { if (!c.fire?.()) return false; c.close(); c.feed(-1); return true; } // (it takes its own wood)
  for (const [k, n] of Object.entries(m.needs)) c.take(k, n);
  c.feed(-3); c.sound(m.at === "hand" ? "rustle" : "knock"); c.buzz?.(20);
  const s = outOf(c, m);
  if ("item" in o) { c.give(o.item, o.n); c.say(m.said ?? `${s.icon} ${s.name}`, 1.8); }
  else if ("gear" in o) { c.gain?.(o.gear); const g = gearOf(o.gear); if (g && isWeapon(g)) c.forged?.(); }
  else if ("pack" in o) { c.gain?.(o.pack); c.say(`🎒 ${s.name}: ${s.sub}. Everything is in it already`, 2.6); }
  else if ("tool" in o) { c.learnTool?.(o.tool); c.say(`${s.icon} ${s.name}. ${s.sub}`, 2.6); }
  else { c.close(); c.stores.lift(c.stores.add({ kind: o.box, items: {}, x: p.x, y: p.footY, z: p.z, yaw: p.yaw })); c.say(`${s.icon} ${s.name}: set it down where you want it`, 2.6); }
  c.done?.("make"); c.save();
  return true;
}

const chips = (c: PlaceCtx, m: Make) => Object.entries(m.needs).map(([k, n]) => `<span class="${(c.bag[k] ?? 0) >= n ? "" : "no"}">${c.icon(k)} ${label(k)} ${Math.min(999, Math.floor(c.bag[k] ?? 0))}/${n}</span>`).join("");
/** the rows of a bench you stand at (or your two hands): what you can make first, then what you are short for, then what you have */
export function makeRows(c: PlaceCtx, at: Bench): Row[] {
  const no = lacks(c, at), rows: Row[] = [], rank = (m: Make) => (made(c, m) ? 2 : enough(c, m) ? 0 : 1);
  if (no.length) rows.push({ icon: "🧰", name: `You need ${no.map((k) => label(k).toLowerCase()).join(" and ")}`, sub: BENCH[at].sold, btn: "", ok: false, go: () => {} });
  for (const m of MAKES.filter((e) => e.at === at).sort((a, b) => rank(a) - rank(b))) {
    const s = outOf(c, m), had = made(c, m);
    rows.push({ icon: s.icon, name: s.name, sub: had ? "✓ You have one" : `${s.sub ? `${s.sub}<br>` : ""}${chips(c, m)}`, btn: had ? "" : "Make", ok: !had && !no.length && enough(c, m), go: () => { doMake(c, m); } });
  }
  return rows;
}
/** what has to be made elsewhere, and where: to know what to gather for */
export function planRows(c: PlaceCtx): Row[] {
  return (["forge", "anvil", "wood"] as const).flatMap((at) => MAKES.filter((m) => m.at === at && !made(c, m)).map((m) => {
    const s = outOf(c, m); return { icon: s.icon, name: s.name, sub: `${BENCH[at].icon} Made ${BENCH[at].where}<br>${chips(c, m)}`, btn: "", ok: false, go: () => {} };
  }));
}