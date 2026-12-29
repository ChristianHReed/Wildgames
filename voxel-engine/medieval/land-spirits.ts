/**
 * What there is to do at the Ash (ash.ts): water from the well at its roots, gifts for the land spirits on the flat stone
 * beside it, and the deck to look out from.
 *
 *  - A gift gives one blessing for a day (game/blessing.ts): heavier blows, good crops and herds, fair wind and fish, or a
 *    truer bow. Each takes any one of a few goods, all of them worth about the same (`npm run realm` checks it). One at a
 *    time: another takes its place. Asked for under the northern lights, it lasts two days.
 *  - From the deck you see the towns, the ravens where they circle, the serpent's bones and the herds nearby, each with how
 *    far and which way; any of them can be your mark on the map, and the compass takes you there.
 */
import { BLESS, bless, blessing, LASTS, type Blessing } from "../game/blessing";
import { label } from "../game/cook";
import { bearing, pointOf, seaChart, setMark } from "../game/helm";
import type { Extra, ExtraCtx } from "../game/layout";
import { put } from "../game/models";
import { Places, spot, type Place, type PlaceCtx, type Row } from "../game/places";
import { farText } from "../game/wayfind";
import { sky } from "../farm/sky";
import { hex, Tris } from "../farm/farm-scene";
import { glow } from "../farm/fittings";
import { ASH, byFoot, DECK, FOOT, onDeck, SLAB, TOP, WELL } from "./ash";
import { wellPlace } from "./town-life";

/** what each blessing is asked for with: any one of these */
export const GIFTS_FOR: Record<Blessing, readonly (readonly [item: string, n: number])[]> = {
  blows: [["Meat pie", 2], ["Iron", 2], ["Ham", 2]],
  growth: [["Hay", 50], ["Bread", 3], ["Honey", 3]],
  water: [["Fish", 6], ["Rope", 2], ["Salt fish", 2], ["Serpent bone", 3]],
  bow: [["Hide", 3], ["Antler", 3], ["Hunter's stew", 1]],
};
const MANY: Record<string, string> = { "Meat pie": "meat pies", Ham: "hams", Hay: "hay", Rope: "coils of rope", "Serpent bone": "serpent bones", Hide: "hides", Antler: "antlers", Iron: "bars of iron" };
/** something to be seen from up there (`d`: only within so far of the Ash) */
export type Sight = { icon: string; name: string; sub: string; x: number; z: number };

function giftRows(c: PlaceCtx): Row[] {
  const now = blessing(), lit = sky.aurora > 0.5, hours = lit ? LASTS * 2 : LASTS;
  const rows: Row[] = (Object.keys(GIFTS_FOR) as Blessing[]).map((k) => {
    const l = GIFTS_FOR[k], has = l.find(([i, n]) => (c.bag[i] ?? 0) >= n), have = now?.kind === k && now.left > hours - 1, B = BLESS[k];
    return { icon: B.icon, name: B.name, sub: `${B.does}: leave ${l.map(([i, n]) => `${n} ${MANY[i] ?? label(i).toLowerCase()}`).join(" or ")}`, btn: have ? "Yours" : has ? `Leave ${has[1]} ${c.icon(has[0])}` : "Leave", ok: !!has && !have, go: () => {
      if (!has || !c.take(has[0], has[1])) return;
      bless(k, hours); c.sound("done"); c.buzz?.(40); c.close(); c.save();
      c.say(`${B.icon} ${B.name}, for ${lit ? "two days: the lights are out tonight" : "a day"}. The land spirits took your gift kindly`, 3.2);
    } };
  });
  if (now) rows.unshift({ icon: "✨", name: `Yours now: ${BLESS[now.kind].name.toLowerCase()}`, sub: `${Math.max(1, Math.round(now.left))} hours left. Another blessing takes its place`, btn: "", ok: false, go: () => {} });
  return rows;
}

const glowing = glow(hex("#ffd27a")), basket = [hex("#a9824e"), hex("#8f6b3e")] as const;
/** the gift on the stone, with a rushlight by it, for as long as the blessing lasts */
const GIFT = (() => {
  const t = new Tris();
  t.box(-0.28, 0, -0.2, 0.28, 0.17, 0.2, basket[0], basket[1]); for (const z of [-0.2, 0.19]) t.box(-0.29, 0.15, z, 0.29, 0.2, z + 0.02, basket[1]);
  t.box(-0.24, 0.17, -0.16, 0.24, 0.215, 0.16, hex("#d8cba8")); t.box(-0.05, 0.215, -0.17, 0.05, 0.235, 0.17, hex("#a8402f"));
  t.box(0.48, 0, -0.03, 0.54, 0.16, 0.03, hex("#efe6c8")); t.box(0.495, 0.16, -0.015, 0.525, 0.22, 0.015, glowing);
  return t.a;
})();

/** the Ash's extra: its places (what they remember is everyone's online), and the gift that lies on the stone */
export function theAsh(h: (x: number, z: number) => number, sights: (c: ExtraCtx) => Sight[]): Extra[] {
  const y = h(ASH.x, ASH.z);
  const look = (c: PlaceCtx): Row[] => {
    const all: Sight[] = [...sights(c), ...(seaChart()?.places ?? []).filter((p) => Math.hypot(p.at[0] - ASH.x, p.at[1] - ASH.z) > 60).map((p) => ({ icon: p.castle ? "🏰" : p.wood ? "🌳" : p.crag ? "⛰️" : p.sea ? "🌊" : "🏠", name: p.name, sub: "", x: p.at[0], z: p.at[1] }))];
    return all.map((s) => ({ s, d: Math.hypot(s.x - ASH.x, s.z - ASH.z) })).map(({ s, d }) => ({ icon: s.icon, name: s.name, sub: `${farText(d)} ${pointOf(bearing(s.x - ASH.x, s.z - ASH.z))}${s.sub ? ` · ${s.sub}` : ""}`, btn: "Guide me", ok: true, go: () => { setMark(s.x, s.z); c.close(); c.me.yaw = Math.atan2(c.me.x - s.x, c.me.z - s.z); c.sound("rustle"); c.say(`📍 ${s.name}: your mark is on it, on the map and the compass`, 2.6); } }));
  };
  const list: Place[] = [
    wellPlace("ash-well", WELL[0], y, WELL[1]),
    { id: "ash-stone", near: spot(SLAB[0], y, SLAB[1], 2.3), acts: () => [{ id: "ash-gift", icon: "🎁", label: "Leave a gift", go: (c) => { c.sound("rustle"); c.panel("🎁 For the land spirits", () => giftRows(c)); } }] },
    { id: "ash-deck", near: (x, py, z) => onDeck(x, z, py - y), acts: (_c, m) => { if (!m.get("been")) m.set("been", 1); return [
      { id: "ash-look", icon: "👁️", label: "Look out", go: (c) => { c.sound("rustle"); c.panel("👁️ From the top of the Ash", () => look(c)); } },
      { id: "ash-down", icon: "🪜", label: "Climb down", last: true, go: (c) => { c.sound("knock"); c.put(FOOT[0], y, FOOT[1], Math.PI * 1.25); } },
    ]; } },
    // (the way up is walked once; after that you know it)
    { id: "ash-foot", near: (x, py, z) => Math.abs(py - y) < 1 && byFoot(x, z), acts: (c) => (places.of("ash-deck").get("been") ? [{ id: "ash-up", icon: "🪜", label: "Climb to the top", last: true, go: () => { c.sound("knock"); c.put(TOP.at[0], y + DECK, TOP.at[1], TOP.yaw); } }] : []) },
  ];
  const places = new Places("ash", list);
  const gift: number[] = []; put(GIFT, SLAB[0], y + 0.6, SLAB[1], 0.5, gift);
  const lies: Extra = { mesh: new Float32Array(0), v: 0, update() { const on = !!blessing(); if (on !== this.mesh.length > 0) { this.mesh = on ? new Float32Array(gift) : new Float32Array(0); this.v++; } } };
  return [places, lies];
}
