/**
 * What lies about in Millwath and the castle to be bought, taken and used (game/shown.ts), as shown.ts does for Lakeby: the
 * pots on the potter's shelves, the hams on the butcher's hooks, the arms in the armoury's racks; and the work to do at
 * the kiln, the vats, the mill's stones and the kitchen's fire.
 */
import { Tris, hex } from "../farm/farm-scene";
import { PI } from "../island/med-kit";
import { choreOf, isOpen, onceADay, type Marks, type PlaceCtx, type Trade } from "../game/places";
import type { Shown } from "../game/shown";
import { gearOf } from "../game/arms";
import { gearMesh } from "../farm/armory";
import { M } from "./kit";
import { jar, lid, tankard, type Loose } from "./loose";
import { within, type Built } from "./plan";
import { sale } from "./shown";
import { CLAY, HIDE, SHELVES, STEEL, WAX, stonesAt } from "./workshops";

type RGB = readonly [number, number, number];
export type At = { x: number; y: number; z: number; yaw: number };
const F = 0.2, kept = new Map<string, readonly number[]>();
const once = (key: string, make: (t: Tris) => void) => { let a = kept.get(key); if (!a) { const t = new Tris(); make(t); kept.set(key, (a = t.a)); } return a; };

// ── models ── (each about its own origin: what stands stands on it, what hangs hangs from it)
export const jug = (c: RGB) => once(`jug${c.join()}`, (t) => { t.ellipsoid(0, 0.11, 0, 0.1, 0.11, 0.1, 0, 9, () => c); t.cylinder("y", 0, 0.23, 0, 0.055, 0.08, 8, c, M.dark); t.box(0.07, 0.12, -0.012, 0.13, 0.24, 0.012, c); });
export const bowl = (c: RGB) => once(`bowl${c.join()}`, (t) => { t.cylinder("y", 0, 0.03, 0, 0.07, 0.06, 9, c); t.cylinder("y", 0, 0.085, 0, 0.12, 0.05, 9, c, M.cream); });
export const candle = () => once("candles", (t) => { for (let k = 0; k < 4; k++) t.cylinder("y", -0.045 + (k % 2) * 0.09, 0.12, -0.045 + Math.floor(k / 2) * 0.09, 0.028, 0.24, 6, WAX); t.box(-0.09, 0.1, -0.09, 0.09, 0.13, 0.09, M.rope); });
export const dipped = () => once("dipped", (t) => { t.box(-0.26, 0, -0.012, 0.26, 0.025, 0.012, M.plank); for (const x of [-0.18, -0.06, 0.06, 0.18]) { t.box(x - 0.004, -0.08, -0.004, x + 0.004, 0, 0.004, M.cream); t.cylinder("y", x, -0.2, 0, 0.022, 0.24, 6, WAX); } });
export const ham = () => once("ham", (t) => { t.box(-0.008, -0.14, -0.008, 0.008, 0, 0.008, M.rope); t.ellipsoid(0, -0.32, 0, 0.1, 0.2, 0.12, 0, 8, () => hex("#a8563c")); t.cylinder("y", 0, -0.13, 0, 0.03, 0.08, 6, M.cream); });
export const links = () => once("links", (t) => { for (let k = 0; k < 5; k++) t.ellipsoid(0, -0.06 - k * 0.12, (k % 2 ? 1 : -1) * 0.02, 0.035, 0.065, 0.035, 0, 6, () => hex(k % 2 ? "#9a4432" : "#a84e38")); });
export const cleaver = () => once("cleaver", (t) => { t.obox([0, 0.14, 0], [0, 0.94, 0.34], [1, 0, 0], [0, -0.34, 0.94], [0.12, 0.008, 0.07], STEEL); t.obox([0, 0.3, 0.06], [0, 0.94, 0.34], [1, 0, 0], [0, -0.34, 0.94], [0.08, 0.016, 0.02], M.oakB); });
export const hides = (c: RGB) => once(`hides${c.join()}`, (t) => { for (let k = 0; k < 3; k++) t.box(-0.26 + k * 0.01, k * 0.035, -0.2, 0.26 - k * 0.012, k * 0.035 + 0.03, 0.2, k % 2 ? HIDE : c); });
export const keg = () => once("keg", (t) => { t.cylinder("z", 0, 0.19, 0, 0.19, 0.5, 10, M.oakC, M.plank); for (const z of [-0.17, 0.17]) t.cylinder("z", 0, 0.19, z, 0.2, 0.035, 10, M.iron); t.cylinder("z", 0, 0.12, 0.28, 0.022, 0.09, 5, M.gold); });
export const sackOf = () => once("sack", (t) => { t.ellipsoid(0, 0.2, 0, 0.2, 0.22, 0.17, 0, 8, () => M.sack); t.cylinder("y", 0, 0.43, 0, 0.07, 0.08, 7, M.sack, M.cream); });
export const clayHeap = () => once("clay", (t) => { t.ellipsoid(0, 0.08, 0, 0.5, 0.2, 0.42, 0, 8, () => CLAY); t.ellipsoid(0.24, 0.16, 0.1, 0.18, 0.14, 0.17, 0.6, 7, () => hex("#c08058")); t.obox([-0.24, 0.45, 0], [0.25, 0.97, 0], [0.97, -0.25, 0], [0, 0, 1], [0.5, 0.018, 0.018], M.plank); });
export const sheaf = () => once("sheaf-arrows", (t) => { for (let k = 0; k < 6; k++) { const a = k * 1.05, x = Math.cos(a) * 0.045, z = Math.sin(a) * 0.045; t.cylinder("y", x, 0.36, z, 0.008, 0.72, 4, M.plank); t.box(x - 0.02, 0.6, z - 0.003, x + 0.02, 0.7, z + 0.003, k % 2 ? M.cream : M.red); } t.cylinder("y", 0, 0.34, 0, 0.07, 0.06, 7, M.oakC); });
export const ledger = () => once("ledger", (t) => { t.box(-0.2, 0, -0.14, 0.2, 0.035, 0.14, M.red); t.quad([-0.19, 0.045, 0.13], [0, 0.055, 0.13], [0, 0.055, -0.13], [-0.19, 0.045, -0.13], M.cream); t.quad([0, 0.055, 0.13], [0.19, 0.045, 0.13], [0.19, 0.045, -0.13], [0, 0.055, -0.13], M.cream); t.box(0.22, 0, 0, 0.27, 0.07, 0.05, M.dark); });
export const scales = () => once("scales", (t) => { t.cylinder("y", 0, 0.02, 0, 0.09, 0.04, 8, M.gold); t.cylinder("y", 0, 0.22, 0, 0.012, 0.4, 5, M.gold); t.box(-0.2, 0.4, -0.008, 0.2, 0.42, 0.008, M.gold); for (const e of [-1, 1]) { t.box(e * 0.19 - 0.003, 0.2, -0.003, e * 0.19 + 0.003, 0.4, 0.003, M.iron); t.cylinder("y", e * 0.19, 0.19, 0, 0.07, 0.02, 8, M.gold); } });
export const saltBasket = () => once("salt-basket", (t) => { t.cylinder("y", 0, 0.07, 0, 0.13, 0.14, 10, M.rope, M.rope); t.cone(0, 0.13, 0, 0.12, 0.12, 10, M.cream); });
export const cask = () => once("cask", (t) => { t.cylinder("y", 0, 0.29, 0, 0.25, 0.58, 12, M.oakC, M.plank); t.cylinder("y", 0, 0.29, 0, 0.272, 0.26, 12, M.plankB); for (const y of [0.1, 0.48]) t.cylinder("y", 0, y, 0, 0.268, 0.035, 12, M.iron); });
export const canvas = () => once("canvas", (t) => { t.cylinder("z", 0, 0.085, 0, 0.085, 0.36, 10, M.cream, M.rope); for (const z of [-0.1, 0.1]) t.cylinder("z", 0, 0.085, z, 0.09, 0.03, 10, M.blue); });
export const coil = () => once("coil", (t) => { for (let k = 0; k < 3; k++) { const n = 10, R = 0.12 - k * 0.012; for (let i = 0; i < n; i++) { const a = (i / n) * 6.283, b = ((i + 1) / n) * 6.283; t.tube([Math.cos(a) * R, 0.03 + k * 0.05, Math.sin(a) * R], [Math.cos(b) * R, 0.03 + k * 0.05, Math.sin(b) * R], 0.028, 0.028, 5, k % 2 ? M.rope : M.thatchB); } } });
/** a split fish, dried stiff: hung by its tail, or flat */
export const stockfish = (flat = false) => once(`stockfish${flat}`, (t) => { const a = hex("#d8c9a0"), b = hex("#b9a271"); if (flat) { t.ellipsoid(0, 0.025, 0, 0.09, 0.025, 0.21, 0, 8, () => a); t.box(-0.06, 0.01, -0.3, 0.06, 0.03, -0.2, b); } else { t.box(-0.004, -0.06, -0.004, 0.004, 0, 0.004, M.rope); t.box(-0.012, -0.14, -0.06, 0.012, -0.05, 0.06, b); t.ellipsoid(0, -0.32, 0, 0.025, 0.2, 0.09, 0, 8, () => a); } });
export const flask = (c: RGB) => once(`flask${c.join()}`, (t) => { t.ellipsoid(0, 0.1, 0, 0.075, 0.1, 0.075, 0, 9, () => c); t.cylinder("y", 0, 0.23, 0, 0.026, 0.12, 7, c); t.cylinder("y", 0, 0.3, 0, 0.03, 0.03, 7, M.thatchB); });
export const pouch = (c: RGB) => once(`pouch${c.join()}`, (t) => { t.ellipsoid(0, 0.07, 0, 0.085, 0.075, 0.085, 0, 8, () => M.sack); t.cylinder("y", 0, 0.145, 0, 0.05, 0.05, 8, M.sack, c); });
/** salt raked up by a pan */
export const saltHeap = () => once("salt-heap", (t) => { t.cone(0, 0, 0, 0.55, 0.42, 10, M.cream); t.cone(0.45, 0, 0.3, 0.3, 0.22, 8, hex("#f4f1e6")); t.obox([-0.4, 0.4, 0.1], [0.3, 0.95, 0], [0.95, -0.3, 0], [0, 0, 1], [0.55, 0.018, 0.018], M.oakB); });
const cheese = () => once("cheese", (t) => t.cylinder("y", 0, 0.05, 0, 0.13, 0.1, 10, hex("#e2b84c"), hex("#efd07a")));
const pie = () => once("pie", (t) => { t.cylinder("y", 0, 0.03, 0, 0.13, 0.06, 10, hex("#a8703c")); t.ellipsoid(0, 0.06, 0, 0.125, 0.045, 0.125, 0, 10, () => hex("#d09a54")); });

/** how a thing in a model's own space stands in the world */
export const put = (at: At, x: number, y: number, z: number, yaw = 0): At => { const [a, b] = within(at, x, z); return { x: a, y: at.y + y, z: b, yaw: at.yaw + yaw }; };
type What = Partial<Shown>;
/** what a town's shops need to know: its trades by room, and what each remembers of the day */
export type Shops = { of: Partial<Record<Built["room"], Trade>>; marks(t: Trade): Marks };
const shut = (t: Trade) => (c: PlaceCtx) => (isOpen(t, c.clock().hour) ? null : `${t.who} opens again at ${t.hours[0]}:00`);
const forSale = (t: Trade, item: string, name: string, icon: string, r = 0.14, up = 0.1): What => ({ item, name, icon, r, up, price: sale(item), shut: shut(t) });
/** a trade's odd job, done where it is done */
const job = (S: Shops, t: Trade, label: string) => (c: PlaceCtx) => { const j = choreOf(c, t, S.marks(t)); return j && { icon: t.chore!.icon, label, go: () => { const no = shut(t)(c); if (no) c.say(no, 2); else if (!j.ready) c.say("Done for today. Come back tomorrow", 1.8); else if (!j.fit) c.say("Too hungry for hard work", 1.8); else j.go(); } }; };
/** take some things and make others of them */
export function make(c: PlaceCtx, needs: Record<string, number>, to: string, n: number, sound: string, said: string) {
  const short = Object.entries(needs).find(([k, q]) => (c.bag[k] ?? 0) < q);
  if (short) { c.say(`That takes ${Object.entries(needs).map(([k, q]) => `${q} ${k.toLowerCase()}`).join(" and ")}`, 2.2); return; }
  for (const [k, q] of Object.entries(needs)) c.take(k, q);
  c.give(to, n); c.feed(-2); c.sound(sound); c.say(said, 2);
}
const has = (c: PlaceCtx, needs: Record<string, number>) => Object.entries(needs).every(([k, q]) => (c.bag[k] ?? 0) >= q);
/** what a craft makes in the workshops, for the tips and the check (check.ts) */
export const CRAFTS = {
  salt: { needs: { Wood: 2 }, to: "Salt", n: 5 }, cask: { needs: { Planks: 5 }, to: "Cask", n: 1 }, sail: { needs: { Cloth: 2 }, to: "Sailcloth", n: 1 }, cure: { needs: { Fish: 3, Salt: 1 }, to: "Salt fish", n: 2 },
  clay: { needs: { Clay: 2 }, to: "Pottery", n: 1 }, wax: { needs: { Honey: 1 }, to: "Candles", n: 2 }, ale: { needs: { Wheat: 4, Honey: 1 }, to: "Ale", n: 2 }, heather: { needs: { Heather: 8, Honey: 1 }, to: "Ale", n: 2 }, nettle: { needs: { Nettles: 10 }, to: "Cloth", n: 1 }, down: { needs: { Down: 8 }, to: "Cloth", n: 1 }, tan: { needs: { Hide: 1, Salt: 1 }, to: "Leather", n: 1 }, mince: { needs: { "Wild meat": 2, Salt: 1 }, to: "Sausages", n: 2 }, grind: { needs: { Wheat: 9 }, to: "Flour", n: 4 },
} as const;

/** what is in a workshop or a room of the castle, on its ground floor (`at`: the house, its y the ground) */
export function shopThings(id: string, o: Built, at: At, S: Shops): Shown[] {
  const L = -(o.hx - PI), ix = -L, iz = o.hz - PI, t = S.of[o.room], out: Shown[] = [];
  let n = 0; const lay = (x: number, y: number, z: number, tris: Shown["tris"], what: What, yaw = 0) => out.push({ id: `${id}/${n++}`, icon: "📦", name: "it", ...put(at, x, F + y, z, yaw), tris, ...what });
  const fixed = (k: string, x: number, y: number, z: number, r: number, use: Shown["use"], more: What = {}) => out.push({ id: `${id}/${k}`, icon: "📦", name: k, ...put(at, x, F + y, z), r, use, ...more });
  const craft = (k: keyof typeof CRAFTS, label: string, sound: string, said: string, else_: NonNullable<Shown["use"]>): Shown["use"] => (c, m) => (has(c, CRAFTS[k].needs) ? { label, go: () => make(c, CRAFTS[k].needs, CRAFTS[k].to, CRAFTS[k].n, sound, said) } : else_(c, m));
  /** along the shelves of the right wall */
  const shelved = (each: (y: number, z: number, k: number) => void, step = 0.36) => { let k = 0; for (const y of SHELVES) for (let z = 0.55; z < iz - 0.3; z += step) each(y, z, k++); };
  const mug = (what: string, icon: string, who: string) => (c: PlaceCtx) => ({ icon, label: `Taste the ${what} · 2 🪙`, go: () => { if (!c.pay(2)) { c.say("A mug is 2 🪙", 1.8); return; } c.feed(4); c.drink?.(30); c.sound("pour"); c.say(`${icon} ${who}'s ${what}. There's more in it than there was yesterday`, 2); } });
  switch (o.room) {
    case "brewery":
      fixed("copper", L + 0.6, 1.0, 0.05, 0.5, craft("ale", "Brew ale: 4 wheat, 1 honey", "pour", "🍺 Two jugs of ale, and the honey does the rest", craft("heather", "Brew heather ale: 8 heather, 1 honey", "pour", "🍺 Two jugs of heather ale, the way the old ones made it", job(S, t!, "Stir the mash"))!), { icon: "🍺" });
      fixed("vat", L + 0.6, 0.9, 1.25, 0.45, mug("strong ale", "🍺", o.who));
      for (let k = 0; k < 3; k++) if (0.55 + k * 0.45 < iz - 0.2) lay(ix - 0.33, 0.24, 0.55 + k * 0.45, keg(), { ...forSale(t!, "Ale", "a keg of ale", "🍺", 0.22, 0.2) }, -Math.PI / 2);
      break;
    case "potter":
      fixed("wheel", L + 0.75, 0.8, 1.6, 0.35, craft("clay", "Throw a jug from 2 clay", "rustle", "🏺 It wobbles a little. So does Ysolt's", (c) => ({ label: "Throw a pot", go: () => c.say("🏺 It takes 2 clay. Ysolt digs hers from the bank below the tannery", 2.6) })), { icon: "🏺" });
      fixed("kiln", L + 0.8, 0.7, 0.25, 0.5, job(S, t!, "Feed the kiln"), { icon: "🔥" });
      shelved((y, z, k) => lay(ix - 0.17, y, z, k % 3 === 2 ? bowl([M.blue, M.green][k % 2]!) : jug([CLAY, M.thatchC, M.green, M.blue][k % 4]!), forSale(t!, "Pottery", k % 3 === 2 ? "a bowl" : "a jug", "🏺", 0.13, 0.12), k));
      break;
    case "chandler":
      fixed("wax", L + 0.5, 0.9, 0.15, 0.4, craft("wax", "Make candles from 1 honey", "pour", "🕯️ Two bundles of candles, out of the comb", job(S, t!, "Dip the wicks")), { icon: "🕯️" });
      for (let k = 0; k < 5; k++) lay(L + 0.35, 1.45, 1.1 + k * 0.18, dipped(), forSale(t!, "Candles", "a rod of candles", "🕯️", 0.15, -0.16));
      shelved((y, z) => lay(ix - 0.17, y, z, candle(), forSale(t!, "Candles", "a bundle of candles", "🕯️", 0.12, 0.12)));
      break;
    case "butcher":
      fixed("block", L + 0.5, 0.75, 0.4, 0.36, craft("mince", "Make sausages: 2 wild meat, 1 salt", "knock", "🌭 A fine string of sausages", job(S, t!, "Chop the bones")), { icon: "🔪" });
      lay(L + 0.5, 0.72, 0.42, cleaver(), { icon: "🔪", r: 0.16, up: 0.2, quiet: true, use: (c) => ({ label: "Try the edge", go: () => { c.sound("knock"); c.say("🔪 Sharp enough to shave with. Drew does", 1.8); } }) });
      for (let k = 0; k < 5; k++) lay(L + 0.19, 1.8, -0.25 + k * 0.42, k % 2 ? links() : ham(), k % 2 ? forSale(t!, "Sausages", "a string of sausages", "🌭", 0.16, -0.3) : forSale(t!, "Ham", "a ham", "🍖", 0.18, -0.3));
      fixed("trough", ix - 0.4, 0.6, 1.1, 0.4, (c, m) => { const d = onceADay(c, m, "salt"); return { label: "Take a pinch of salt", go: () => { if (d.ready) { d.done(); c.give("Salt", 1); c.sound("rustle"); c.say("🧂 One pinch. Drew counts them", 1.8); } else c.say("One pinch a day, says Drew", 1.6); } }; }, { icon: "🧂" });
      break;
    case "tanner":
      fixed("vat-a", L + 0.62, 0.6, -0.1, 0.5, craft("tan", "Tan a hide with 1 salt", "pour", "🟤 Leather, soft and strong. The smell will wear off", job(S, t!, "Stir the pit")), { icon: "🟤" });
      fixed("vat-b", L + 0.62, 0.6, 1.15, 0.5, (c) => ({ label: "Look in the pit", go: () => { c.sound("pour"); c.say("🟤 Oak bark, river water, and something you'd rather not know", 2.2); } }), { icon: "🟤" });
      fixed("beam", L + 2.0, 0.8, 1.6, 0.4, job(S, t!, "Scrape a hide"), { icon: "🟫", last: true });
      for (const [x, z, y] of [[0.3, 0.3, 0.76], [0.9, 0.45, 0.76]] as const) lay(x, y, z, hides(hex("#8a5a34")), forSale(t!, "Leather", "a piece of leather", "🟤", 0.2, 0.06), 0.3);
      fixed("frame", ix - 0.12, 1.1, 1.0, 0.45, (c) => ({ label: "Thump the hide", go: () => { c.sound("knock"); c.say("🥁 Tight as a drum", 1.4); } }), { icon: "🟫" });
      break;
    case "guild":
      lay(L + 1.45, 0.98, 0.1, scales(), { icon: "⚖️", r: 0.22, up: 0.25, use: (c) => ({ label: "Weigh your purse", go: () => { c.sound("coins"); c.say(`⚖️ ${Math.floor(c.coins())} 🪙, says the guild's own scale`, 2); } }) });
      lay(L + 1.45, 0.98, 1.1, ledger(), { icon: "📖", r: 0.22, up: 0.05, use: (c) => ({ label: "Read the ledger", go: () => c.panel(`📖 The guild's book · ${o.who}`, () => S.of.guild!.more!(c, S.marks(S.of.guild!), () => {})) }) }, Math.PI / 2);
      fixed("shelf", L + 0.3, 1.2, 0.6, 0.6, (c) => ({ label: "Look over the books", go: () => { c.sound("rustle"); c.say(["📕 “Of Tolls and Weights”", "📗 “A Hundred Ways to Say No”", "📘 “The Miller's Thumb: a Warning”"][Math.floor(c.clock().day) % 3]!, 2); } }), { icon: "📚", last: true });
      fixed("chest", ix - 0.4, 0.5, 1.7, 0.45, (c) => ({ label: "Try the strongbox", go: () => { c.sound("knock"); c.say(`🔒 Three locks. ${o.who} coughs politely`, 2); } }), { icon: "🔒" });
      break;
    case "mill": {
      const p = stonesAt(o.hx);
      fixed("hopper", p.x + 0.3, 1.2, p.z, 0.6, craft("grind", "Grind 9 wheat: 4 flour", "rustle", "🌾 Four sacks' dust in your hair, and 4 flour", job(S, t!, "Fill the hopper")), { icon: "🌾" });
      lay(p.x + 1.25, 0, p.z + 0.35, sackOf(), forSale(t!, "Flour", "a sack of flour", "🌾", 0.25, 0.25)); lay(ix - 0.95, 0, 1.0, sackOf(), forSale(t!, "Flour", "a sack of flour", "🌾", 0.25, 0.25)); lay(ix - 0.95, 0, 1.5, sackOf(), forSale(t!, "Flour", "a sack of flour", "🌾", 0.25, 0.25));
      fixed("sacks", ix - 0.38, 0.5, 1.0, 0.45, (c) => ({ label: "Prod the sacks", go: () => { c.sound("rustle"); c.say("Something squeaks, and runs", 1.6); } }), { icon: "🐁", last: true });
      break;
    }
    case "salter":
      fixed("pans", L + 0.6, 0.75, -0.05, 0.5, craft("salt", "Boil the brine: 2 wood, 5 salt", "pour", "🧂 Five good handfuls, white as snow", job(S, t!, "Skim the pans")), { icon: "🧂" });
      fixed("brine", L + 0.6, 0.75, 1.1, 0.5, (c) => ({ label: "Taste the brine", go: () => { c.sound("pour"); c.say("🧂 The whole sea, in one fingertip", 1.8); } }), { icon: "💧" });
      shelved((y, z) => lay(ix - 0.18, y, z, saltBasket(), forSale(t!, "Salt", "a basket of salt", "🧂", 0.14, 0.12)));
      break;
    case "cooper":
      fixed("cask", L + 0.75, 0.8, 0.5, 0.45, craft("cask", "Raise a cask from 5 planks", "knock", "🛢️ Tight as a drum. It'll hold ale, or herring", job(S, t!, "Drive the hoops")), { icon: "🛢️" });
      fixed("horse", L + 1.0, 0.55, 1.7, 0.4, (c) => ({ label: "Try the drawknife", go: () => { c.sound("rustle"); c.say("🪵 A long curl of oak. You could get used to this", 1.8); } }), { icon: "🪵" });
      for (const z of [0.6, 1.25]) if (z < iz - 0.2) lay(ix - 0.36, 0, z, cask(), forSale(t!, "Cask", "a cask", "🛢️", 0.28, 0.3));
      break;
    case "sailmaker":
      fixed("bench", L + 0.8, 0.8, 0.5, 0.55, craft("sail", "Sew sailcloth from 2 cloth", "rustle", "⛵ Two hundred stitches, and one bolt of sailcloth", job(S, t!, "Wax the thread")), { icon: "🧵" });
      shelved((y, z, k) => lay(ix - 0.18, y, z, k % 2 ? coil() : canvas(), k % 2 ? forSale(t!, "Rope", "a coil of rope", "🪢", 0.15, 0.08) : forSale(t!, "Sailcloth", "a bolt of sailcloth", "⛵", 0.16, 0.08)), 0.42);
      break;
    case "fishmonger":
      fixed("gut", L + 0.45, 0.7, 0.45, 0.45, craft("cure", "Cure 3 fish with 1 salt", "knock", "🐟 Split, salted and pressed: two sides of salt fish", job(S, t!, "Gut the catch")), { icon: "🐟" });
      for (let z = 0.6; z < iz - 0.25; z += 0.3) lay(ix - 0.48, 1.95, z, stockfish(), forSale(t!, "Salt fish", "a salt fish", "🐟", 0.15, -0.25));
      for (const z of [0.1, 0.6, 1.1]) lay(L + 1.5, 0.98, z, stockfish(true), forSale(t!, "Salt fish", "a salt fish", "🐟", 0.15, 0.05), z * 0.6);
      fixed("trough", ix - 0.4, 0.6, 1.1, 0.4, (c) => ({ label: "Press the fish flat", go: () => { c.sound("rustle"); c.say(`🐟 “Harder than that,” says ${o.who}`, 1.8); } }), { icon: "🐟", last: true });
      break;
    case "kitchen":
      shelved((y, z, k) => lay(ix - 0.18, y, z, k % 3 === 0 ? pie() : k % 3 === 1 ? cheese() : jar([M.red, M.cream][k % 2]!, 0.07), k % 3 === 0 ? forSale(t!, "Meat pie", "a meat pie", "🥧", 0.15, 0.06) : k % 3 === 1 ? forSale(t!, "Goat's cheese", "a cheese", "🧀", 0.15, 0.06) : forSale(t!, "Sauerkraut", "a jar of sauerkraut", "🥬", 0.1, 0.09)));
      fixed("spit", L + 0.5, 0.75, 0.65, 0.35, job(S, t!, "Turn the spit"), { icon: "🍖" });
      break;
    case "barracks":
      for (let k = 0; 0.55 + k * 0.4 < iz - 0.25; k++) out.push(armed(`${id}/spear${k}`, "boar-spear", put(at, ix - 0.16, F + 0.02, 0.55 + k * 0.4, k), "stood", undefined, { price: 0, back: 1e9, said: "🔱 A boar spear. “Bring it back in one piece,” says Oda, without much hope" }));
      out.push(armed(`${id}/hat`, "kettle-hat", put(at, L + 1.0, F, 1.9, Math.PI), "lies", t));
      fixed("cot", L + 0.55, 0.45, 0.7, 0.5, (c) => ({ label: "Lie on the cot", go: () => c.say("🛏️ “That's Wulf's,” says somebody. “Ask the serjeant for the beds upstairs.”", 2.6) }), { icon: "🛏️", last: true });
      break;
    case "armoury": {
      const wall = ["boar-spear", "longsword", "winged-spear", "war-axe", "horn-bow", "mace"] as const, gear = (g: string, x: number, y: number, z: number, yaw: number, how: How) => out.push(armed(`${id}/${g}`, g, put(at, x, F + y, z, yaw), how, t));
      wall.forEach((g, k) => { const z = -0.3 + k * 0.42; if (z < iz - 0.25) gear(g, L + (g === "horn-bow" ? 0.12 : 0.15), g.endsWith("spear") ? 0.1 : g === "horn-bow" ? 1.45 : 1.68, z, Math.PI / 2, g.endsWith("spear") ? "stood" : g === "horn-bow" ? "lies" : "hung"); });
      gear("hauberk", ix - 0.42, 0, 0.75, Math.PI / 2, "worn"); gear("coat-of-plates", ix - 0.42, 0, 1.6, Math.PI / 2, "worn"); gear("gambeson", 2.35, 0, iz - 0.5, 0, "worn");
      gear("round-shield", ix - 0.1, 2.05, 0.75, -Math.PI / 2, "faces"); gear("heater-shield", ix - 0.1, 2.05, 1.6, -Math.PI / 2, "faces"); gear("longbow", 1.55, 1.35, iz - 0.12, Math.PI, "lies");
      gear("kettle-hat", 0.15, 0.76, 0.3, 0, "lies"); gear("mail-coif", 0.55, 0.76, 0.5, 0.3, "lies"); gear("great-helm", 0.95, 0.76, 0.3, -0.2, "lies"); gear("steel-greaves", 1.35, 0.76, 0.5, 0, "lies"); gear("leather-greaves", -1.0, 0.02, iz - 0.3, 0, "lies");
      for (let k = 0; k < 3; k++) lay(ix - 0.2, 0, 2.1 + k * 0.02 - k * 0.45 + (k ? 0.05 : 0), sheaf(), { ...SHEAF, shut: shut(t!) });
      lay(-0.42, 0.5, iz - 0.1, (on) => lid(0.37, 0.54, on), { icon: "🧰", r: 0.35, secs: 4, use: (c, m) => { const d = onceADay(c, m, "had"); return { label: "Open the chest", go: () => { c.sound("knock"); if (d.ready) { d.done(); c.give("Arrow", 3); c.say("🧰 Bent arrows. Three of them still fly", 2); } else c.say("🧰 Bent arrows, past mending", 1.6); } }; } }, Math.PI);
      break;
    }
    default: break;
  }
  if (o.sign && t) fixed("sign", -o.hx + 0.35, 2.03, o.hz + 0.63, 0.4, (c) => ({ icon: t.icon, label: "Read the sign", go: () => c.say(`${t.icon} ${t.name} · ${t.who} · ${t.hours[1] - t.hours[0] >= 24 ? "always open" : `open ${t.hours[0]}:00 to ${t.hours[1]}:00`}`, 2.4) }), { icon: t.icon, reach: 2.6, quiet: true });
  return out;
}
/** a piece of gear on a rack, for sale for good (game/arms.ts says what it is and costs): its model stood or hung there */
const PEG = new Map<string, readonly number[]>();
const flat = (id: string, how: string, turn: (x: number, y: number, z: number) => [number, number, number]) => { const key = `${id}:${how}`; let t = PEG.get(key); if (!t) { const m = gearMesh(id), o: number[] = []; for (let i = 0; i < m.length; i += 7) o.push(...turn(m[i]!, m[i + 1]!, m[i + 2]!), m[i + 3]!, m[i + 4]!, m[i + 5]!); PEG.set(key, (t = o)); } return t; };
/** how it is set out: a spear on its butt, a sword hung point down from its cross, armor on a stand, a shield flat to the wall behind it */
type How = "stood" | "hung" | "lies" | "worn" | "faces";
const HOW: Record<How, (x: number, y: number, z: number) => [number, number, number]> = { stood: (x, y, z) => [x, y + 0.85, z], hung: (x, y, z) => [x, -y, -z], lies: (x, y, z) => [x, y, z], worn: (x, y, z) => [x, y + 0.8, z], faces: (x, y, z) => [-x, y, -z] };
const stand = () => once("stand", (t) => { t.box(-0.03, 0.05, -0.03, 0.03, 1.5, 0.03, M.oakB); t.box(-0.3, 1.3, -0.025, 0.3, 1.35, 0.025, M.oakB); t.box(-0.25, 0, -0.04, 0.25, 0.05, 0.04, M.oak); t.box(-0.04, 0, -0.25, 0.04, 0.05, 0.25, M.oak); });
/** (a piece is modelled when it is first seen) */
const onRack = (id: string, how: How) => () => { const l = flat(`${id}`, how, HOW[how]); return how === "worn" ? [...stand(), ...l] : l; };
/** a piece of gear set out: yours for good, for its price (`t`: whose it is, and so when it can be had) */
export function armed(key: string, id: string, at: At, how: How, t?: Trade, more: What = {}): Shown {
  const g = gearOf(id)!, name = g.name.toLowerCase(), cloth = /greaves$/.test(id);
  return { id: key, icon: g.icon, name: cloth ? name : `the ${name}`, ...at, tris: onRack(id, how), r: how === "worn" ? 0.4 : how === "faces" ? 0.3 : 0.24, up: { stood: 1.3, hung: -0.4, lies: /bow$/.test(id) ? 0 : 0.14, worn: 1.2, faces: 0 }[how], owned: id, price: g.price, back: 1, said: `${g.icon} The ${name} ${cloth ? "are" : "is"} yours`, ...(t ? { shut: shut(t) } : {}), ...more };
}
const SHEAF: What = { icon: "🪶", name: "a sheaf of six arrows", r: 0.12, up: 0.4, item: "Arrow", n: 6, price: 6 };
/** what lies on Millwath's market stalls: the ale, the pots and the leather (`at`: the stall) */
export function stallThings(id: string, at: At, what: "Ale" | "Pottery" | "Leather" | "Salt fish" | "Spices" | "Wine", t: Trade): Shown[] {
  const l: Loose[] = [], y = 0.84;
  if (what === "Ale") for (let k = 0; k < 3; k++) l.push({ what, x: -0.65 + k * 0.62, y, z: 0.2, tris: keg() });
  else if (what === "Pottery") for (let k = 0; k < 10; k++) l.push({ what, x: -0.8 + (k % 5) * 0.4, y, z: k < 5 ? 0.02 : 0.38, yaw: k, tris: k % 3 ? jug([CLAY, M.blue, M.green, M.thatchC][k % 4]!) : bowl(CLAY) });
  else if (what === "Salt fish") for (let k = 0; k < 8; k++) l.push({ what, x: -0.8 + (k % 4) * 0.52, y, z: k < 4 ? 0 : 0.45, yaw: 0.2 * (k % 3), tris: stockfish(true) });
  else if (what === "Spices") for (let k = 0; k < 10; k++) l.push({ what, x: -0.8 + (k % 5) * 0.4, y, z: k < 5 ? 0.02 : 0.38, tris: pouch([M.red, M.gold, M.green, M.bread, M.oakC][k % 5]!) });
  else if (what === "Wine") for (let k = 0; k < 10; k++) l.push({ what, x: -0.8 + (k % 5) * 0.4, y, z: k < 5 ? 0.02 : 0.38, tris: flask(k % 2 ? hex("#6a2438") : hex("#4e5c2c")) });
  else for (let k = 0; k < 3; k++) l.push({ what, x: -0.65 + k * 0.63, y, z: 0.2, tris: hides([hex("#8a5a34"), hex("#6e4426"), hex("#a06a3c")][k]!) });
  const w = { "Salt fish": () => forSale(t, "Salt fish", "a salt fish", "🐟", 0.18, 0.04), Spices: () => forSale(t, "Spices", "a pouch of spices", "🌶️", 0.13, 0.1), Wine: () => forSale(t, "Wine", "a flask of wine", "🍷", 0.12, 0.14), Ale: () => forSale(t, "Ale", "a keg of ale", "🍺", 0.22, 0.2), Pottery: () => forSale(t, "Pottery", "a pot", "🏺", 0.13, 0.12), Leather: () => forSale(t, "Leather", "a piece of leather", "🟤", 0.22, 0.06) }[what]();
  return l.map((o, i) => ({ id: `${id}/${i}`, icon: "📦", name: what, ...put(at, o.x, o.y, o.z, o.yaw), tris: o.tris, ...w }));
}
export const tankards = (id: string, at: At, l: readonly (readonly [number, number, number])[], who: string): Shown[] => l.map(([x, y, z], k) => ({ id: `${id}/${k}`, icon: "🍺", name: "a mug", ...put(at, x, y, z, k), tris: tankard(), r: 0.12, up: 0.07, use: (c) => ({ label: "Drink up · 2 🪙", go: () => { if (!c.pay(2)) { c.say("A mug is 2 🪙", 1.6); return; } c.feed(4); c.drink?.(30); c.sound("pour"); c.say(`🍺 ${who}`, 2); } }) }));
