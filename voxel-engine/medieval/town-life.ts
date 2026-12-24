/**
 * What every town of the realm has: a well, a notice board, a stable to call your cart to, gardens to pick one thing a day
 * from, hay to search, beds to pay for. Each function makes the `Place` for one, so a town's own file (lakeside.ts,
 * millford-life.ts, castle-life.ts) is lists of where they are.
 */
import { onceADay, spot, type Place, type PlaceCtx, type Row } from "../game/places";
import { wayTo, type Errands } from "../game/errands";
import type { Berth, Wagon } from "../game/wagon";
import type { Mount } from "../game/mount";

export type H = (x: number, z: number) => number;
type XZ = { x: number; z: number };

/** something to do once a day at a spot */
export const daily = (id: string, x: number, y: number, z: number, r: number, icon: string, label: string, go: (c: PlaceCtx) => void): Place => ({ id, near: spot(x, y, z, r), acts: (c, m) => { const o = onceADay(c, m, "had"); return o.ready ? [{ id, icon, label, go: () => { o.done(); c.sound("rustle"); go(c); } }] : []; } });

export function wellPlace(id: string, x: number, y: number, z: number): Place {
  let drank = -99;
  return { id, near: spot(x, y, z, 2.2), acts: (c) => [
    ...(c.can() === "low" ? [{ id: `${id}-can`, icon: "🪣", label: "Fill the can", go: () => c.fillCan() }] : []),
    { id: `${id}-drink`, icon: "💧", label: "Draw water", go: () => {
      const n = c.clock().day * 24 + c.clock().hour;
      c.sound("pour"); if (n - drank > 3) { drank = n; c.feed(4); c.say("💧 Cold and sweet. That takes the edge off", 1.8); } else c.say("💧 You splash your face. Lovely", 1.6);
    } },
  ] };
}

/** told at the foot of a town's notice board */
export const ORDERS = { icon: "🎪", name: "Contracts and great orders", sub: "Asked for at the market, under 📜 Orders" };
export const boardPlace = (id: string, title: string, x: number, y: number, z: number, work: Errands): Place => ({ id, near: spot(x, y, z, 1.9), acts: () => [{ id, icon: "📜", label: "Notice board", go: (c) => { c.sound("rustle"); c.panel(`📜 ${title}`, () => work.rows(c, true)); } }] });

/** what you ride and drive, wherever you go: the carts and wagons, and the saddle horse */
export type Teams = { wagons: readonly Wagon[]; mount: Mount };
/** your saddle horse, at a stable */
const mountRow = (c: PlaceCtx, x: number, z: number, stand: readonly Berth[], mount: Mount): Row => {
  const here = Math.hypot(mount.x - x, mount.z - z) < 8;
  return { icon: "🐎", name: "Saddle horse", sub: here ? "✓ Here, saddled: walk up to it and ride" : `${wayTo(c.me.x, c.me.z, mount)} · it comes if you whistle, too (☰, Arms)`, btn: here ? "" : "Bring here", ok: !here, go: () => {
    const b = [...stand.flatMap((q) => [{ ...q, x: q.x + 5 }, { ...q, x: q.x - 5 }]), ...stand].find((q) => mount.fits(c, q)); if (!b) { c.say("Move what's standing in the yard first", 2); return; }
    mount.bring(b); c.sound("whinny"); c.say("🐎 The stable lad leads your horse out", 2);
  } };
};
/** a stable: send for a cart left behind, wherever that was, or buy a bigger one (`stand`: where they are brought to) */
export const stablePlace = (id: string, x: number, y: number, z: number, stand: readonly Berth[], { wagons, mount }: Teams): Place => ({ id, near: spot(x, y, z, 2.6), acts: () => [{ id, icon: "🐴", label: "Stable", go: (c) => c.panel("🐴 Stable", () => [mountRow(c, x, z, stand, mount), ...wagons.map((w): Row => {
  const k = w.cls, berth = () => stand.find((b) => w.fits(c, b)), here = stand.some((b) => Math.hypot(b.x - w.x, b.z - w.z) < 3), load = w.load.length ? ` · ${w.load.length} aboard` : "";
  if (!w.owned) return { icon: k.icon, name: `${k.name} · ${k.price} 🪙`, sub: `${k.blurb}. Carries ${w.holds} crates`, btn: `Buy ${k.price}`, ok: c.coins() >= k.price, go: () => {
    const b = berth(); if (!b) { c.say("Move what's standing in the yard first", 2); return; }
    if (!c.pay(k.price)) return; w.owned = true; w.bring(b); c.sound("bell"); c.say(`${k.icon} The ${k.name.toLowerCase()} is yours, horses and all!`, 3); c.save();
  } };
  return { icon: k.icon, name: k.name, sub: here ? `✓ Here, ready to go · carries ${w.holds} crates${load}` : `${wayTo(c.me.x, c.me.z, w)}${load}`, btn: here ? "" : "Bring here", ok: !here, go: () => {
    const b = berth(); if (!b) { c.say("Move what's standing in the yard first", 2); return; }
    w.bring(b); c.sound("bell"); c.say(`${k.icon} The stable lad brings your ${k.name.toLowerCase()} round`, 2.2);
  } };
})]) }] });

/** a bed along a house's z, its head to -z (`at`: a point of the house in the world): who feeds you, what a night costs */
export function bedPlace(id: string, b: { x: number; z: number }, y: number, yaw: number, at: (lx: number, lz: number) => readonly [number, number], o: { cost: number; hungry: string; label?: string; ok?(): string | null }): Place {
  const [x, z] = at(b.x, b.z), [sx, sz] = at(b.x - 0.85, b.z);
  return { id, near: spot(x, y, z, 1.7), acts: (c) => [{ id, icon: "🛏️", label: o.label ?? (o.cost ? `Sleep here (${o.cost} 🪙)` : "Sleep here"), go: () => {
    const no = o.ok?.(); if (no) { c.say(no, 2.4); return; }
    if (c.hunger < 12) { c.say(o.hungry, 2.2); return; }
    if (o.cost && !c.pay(o.cost)) { c.say(`A bed is ${o.cost} 🪙`, 1.8); return; }
    c.sleep({ x, z, y: y + 0.47, floor: y, head: [-Math.sin(yaw), -Math.cos(yaw)], side: { x: sx, z: sz } });
  } }] };
}

/** one vegetable a day out of somebody's garden */
export const gardenPick = (id: string, kind: string, at: XZ, y: number): Place => { const item = kind[0]!.toUpperCase() + kind.slice(1); return daily(id, at.x, y, at.z + 1, 2, kind === "pumpkin" ? "🎃" : "🥬", `Pick a ${kind}`, (c) => { c.give(item, 1); c.say(`+1 ${item} · “Take one, but leave me the rest!”`, 2); }); };
/** whatever is lost in the hay today */
export const haySearch = (id: string, i: number, x: number, y: number, z: number): Place => daily(id, x, y, z, 2.9, "🌾", "Search the hay", (c) => {
  const k = (Math.floor(c.clock().day) * 3 + i * 5) % 7;
  if (k < 3) { c.give("Egg", k ? 1 : 2); c.say(`+${k ? 1 : 2} 🥚 A hen has been laying in here`, 2); } else if (k === 3) { c.paid(3); c.say("+3 🪙 Somebody's lost purse", 2); } else if (k === 4) { c.give("Wheat", 3); c.say("+3 🌾 Good ears, still full", 1.8); } else c.say("Nothing but hay, and a cross mouse", 1.8);
});
