/**
 * What can be caught, and the rods that catch it.
 *
 * Every creature here is a smooth model on the 10 cm plan (ASSET_RULES rule 4: smooth look, voxel logic): drawn as
 * its own triangle model with real parts (body, fins, tail, arms, claws, legs) at real sizes, no cell-by-cell
 * colour, so it stays a few hundred triangles; its size is the catch's length in centimetres. The rods are smooth
 * too: tapered tubes and a reel, one model per tier, bent in segments when a fish pulls (fishing.ts).
 *
 * Where a creature lives is how deep the water is under the bobber (`seaDepth`: the island's own sea bed inside the
 * world, the shelf that falls to the deep past its edge), and what you can catch there is what your rod reaches:
 *
 *   hand rod   the shallows round the islands (sardines to sea bass, crabs, garfish)
 *   cane rod   down to 4 m: octopus, squid, scorpionfish, rays
 *   brass reel down to 12 m, out past the shelf edge: grouper, moray, lobster, dorado, amberjack
 *   deep-sea   the open deep: bluefin tuna and swordfish
 *
 * Better rods also cast farther (deep water comes in reach), give more slips before the line parts, a little more
 * time on each circle, and turn up the rare ones more often.
 */
import { setting } from "./setting";
import { Tris, hex } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";

type RGB = readonly [number, number, number];
type V3 = [number, number, number];

// ───────────────────────── the rods ─────────────────────────

export type Rod = {
  id: string; name: string; icon: string; price: number;
  /** the deepest a species' home may be for this rod to reach it (m of water) */
  line: number;
  /** how far it casts (m) */
  reach: number;
  /** misses before the fish is gone */
  slips: number;
  /** seconds added to each response circle */
  ease: number;
  /** how much more often the rare ones bite */
  luck: number;
  blurb: string;
  /** the model: blank and grip colours, wraps, reel, segment length and thickness */
  look: { blank: RGB; tip: RGB; grip: RGB; wrap: RGB; reel: RGB; reelR: number; segL: number; r: number; gimbal?: boolean };
};
export const RODS: Rod[] = [
  { id: "hand", name: "Hand rod", icon: "🎣", price: 0, line: 2, reach: 11, slips: 3, ease: 0, luck: 1, blurb: "The shallows round the islands",
    look: { blank: hex("#6b5233"), tip: hex("#e2382a"), grip: hex("#b8915f"), wrap: hex("#9a1c14"), reel: hex("#9fa3a6"), reelR: 0.03, segL: 0.16, r: 0.011 } },
  { id: "cane", name: "Cane rod", icon: "🎋", price: 60, line: 4, reach: 14, slips: 3, ease: 0.08, luck: 1.5, blurb: "Reaches 4 m down: octopus and squid",
    look: { blank: hex("#d9c07a"), tip: hex("#e2382a"), grip: hex("#b8915f"), wrap: hex("#2f5d8a"), reel: hex("#8c6440"), reelR: 0.035, segL: 0.18, r: 0.012 } },
  { id: "brass", name: "Brass-reel rod", icon: "🪝", price: 250, line: 12, reach: 18, slips: 4, ease: 0.12, luck: 2, blurb: "Reaches 12 m past the shelf: grouper, lobster",
    look: { blank: hex("#4a3324"), tip: hex("#f0c24a"), grip: hex("#c9a36b"), wrap: hex("#b0221a"), reel: hex("#d6a84a"), reelR: 0.045, segL: 0.2, r: 0.013 } },
  { id: "deep", name: "Deep-sea rod", icon: "🐟", price: 750, line: 60, reach: 24, slips: 5, ease: 0.15, luck: 3, blurb: "The open deep: tuna and swordfish",
    look: { blank: hex("#1f2a33"), tip: hex("#f3efe6"), grip: hex("#2a2420"), wrap: hex("#d6a84a"), reel: hex("#e0b24e"), reelR: 0.06, segL: 0.19, r: 0.017, gimbal: true } },
];
export const rodOf = (id: string | undefined) => RODS.find((r) => r.id === id) ?? RODS[0]!;
export const rodTier = (id: string | undefined) => Math.max(0, RODS.findIndex((r) => r.id === id));

// ───────────────────────── where it is deep ─────────────────────────

/** water depth (m) at (x, z): the island's sea bed in the world, past its edge the shelf the viewer draws (scene.sea.deep / shelf) */
export function seaDepth(scene: Scene, x: number, z: number) {
  const wy = scene.waterY, H = scene.reach ?? scene.half, out = Math.max(Math.abs(x), Math.abs(z)) - H;
  if (out <= 0 || !scene.sea) return wy - scene.heightAt(x, z);
  const fy = scene.sea.floorY, deep = wy - (scene.sea.deep ?? 40), shelf = scene.sea.shelf ?? 160;
  const e = Math.min(1, out / shelf), bed = fy + (deep - fy) * e * e * (3 - 2 * e);
  return wy - Math.min(bed, scene.heightAt(Math.sign(x) * Math.min(Math.abs(x), H - 0.5), Math.sign(z) * Math.min(Math.abs(z), H - 0.5)));
}

// ───────────────────────── the creatures ─────────────────────────

export type Shape = "fish" | "tall" | "long" | "tuna" | "sword" | "crab" | "lobster" | "octopus" | "squid" | "ray" | "eel";
export type Water = "sea" | "fresh";
export type Species = {
  name: string; icon: string;
  /** what goes in the bag, and how many (a big fish fills more than one) */
  item: string; n?: number;
  min: number; max: number;
  /** the shallowest water it lives in (m); `shallow`: the deepest (crabs keep to the shallows) */
  deep: number; shallow?: number;
  /** the rod it needs (index in RODS) */
  rod: number;
  /** how hard it fights (1..5): more circles, less time on each */
  pull: number;
  /** how often it bites beside the others (1 common, below 1 rarer) */
  w?: number;
  shape: Shape;
  rgb: RGB; belly: RGB; mark?: RGB;
  /** a line for the catch book */
  note: string;
  /** which water it lives in, where a land has both (layout.ts `water`) */
  water?: Water;
  /** found only in this fishing ground (layout.ts `ground`) */
  ground?: string;
};
const c = hex;
export const SPECIES: Species[] = [
  // the hand rod: the shallows
  { name: "Sardine", icon: "🐟", item: "Fish", min: 14, max: 22, deep: 0, rod: 0, pull: 1, shape: "fish", rgb: [0.42, 0.52, 0.6], belly: [0.85, 0.87, 0.88], note: "Silver shoals by the shore" },
  { name: "Red mullet", icon: "🐟", item: "Fish", min: 18, max: 30, deep: 0.5, rod: 0, pull: 1, shape: "fish", rgb: [0.78, 0.36, 0.3], belly: [0.93, 0.8, 0.72], mark: c("#e8c35a"), note: "Whiskers and a gold stripe" },
  { name: "Mackerel", icon: "🐟", item: "Fish", min: 25, max: 38, deep: 0.8, rod: 0, pull: 2, shape: "fish", rgb: [0.22, 0.42, 0.4], belly: [0.88, 0.88, 0.84], mark: c("#1b2a2a"), note: "Tiger stripes on a green back" },
  { name: "Sea bream", icon: "🐟", item: "Fish", min: 25, max: 45, deep: 1.2, rod: 0, pull: 2, shape: "tall", rgb: [0.62, 0.62, 0.58], belly: [0.9, 0.86, 0.78], mark: c("#d9a640"), note: "A gold band between the eyes" },
  { name: "Sea bass", icon: "🐟", item: "Fish", n: 2, min: 35, max: 70, deep: 1.6, rod: 0, pull: 3, shape: "fish", rgb: [0.5, 0.54, 0.56], belly: [0.9, 0.9, 0.88], note: "The best the shallows give" },
  { name: "Garfish", icon: "🐟", item: "Fish", min: 40, max: 70, deep: 0.3, rod: 0, pull: 2, w: 0.6, shape: "long", rgb: c("#3f7d6a"), belly: c("#dfe8e2"), note: "A needle beak; it leaps when hooked" },
  { name: "Shore crab", icon: "🦀", item: "Crab", min: 8, max: 16, deep: 0, shallow: 1.4, rod: 0, pull: 1, w: 0.7, shape: "crab", rgb: c("#6f6a3a"), belly: c("#c9b27a"), mark: c("#3d3a22"), note: "Only in the shallows, on the sand" },
  // the cane rod: down to 4 m
  { name: "Octopus", icon: "🐙", item: "Octopus", min: 40, max: 90, deep: 1.4, rod: 1, pull: 3, w: 0.8, shape: "octopus", rgb: c("#b5654a"), belly: c("#e9b99a"), mark: c("#8a4630"), note: "Clings to the rocks; pulls hard" },
  { name: "Squid", icon: "🦑", item: "Squid", min: 25, max: 50, deep: 1.8, rod: 1, pull: 2, shape: "squid", rgb: c("#e2c3b3"), belly: c("#f4e6dc"), mark: c("#a2523a"), note: "Off the shelf edge, at dusk best" },
  { name: "Scorpionfish", icon: "🐟", item: "Fish", min: 20, max: 40, deep: 1.0, rod: 1, pull: 2, w: 0.7, shape: "tall", rgb: c("#b8432e"), belly: c("#e7b08f"), mark: c("#6e2418"), note: "Red and spiny; makes the best stew" },
  { name: "Thornback ray", icon: "🐟", item: "Fish", n: 2, min: 50, max: 90, deep: 1.0, rod: 1, pull: 3, w: 0.5, shape: "ray", rgb: c("#8a7a5c"), belly: c("#efe9dc"), mark: c("#5f513a"), note: "Flat on the sand; a thorny tail" },
  // the brass reel: down to 12 m, out past the edge of the shelf
  { name: "Dusky grouper", icon: "🐟", item: "Fish", n: 3, min: 50, max: 110, deep: 2.2, rod: 2, pull: 4, w: 0.7, shape: "tall", rgb: c("#5a4a3a"), belly: c("#c7a676"), mark: c("#d9c7a0"), note: "Lives in a cave and won't let go" },
  { name: "Moray eel", icon: "🐍", item: "Fish", n: 2, min: 60, max: 130, deep: 2.0, rod: 2, pull: 4, w: 0.5, shape: "eel", rgb: c("#5b4a2a"), belly: c("#c9b06a"), mark: c("#e3d08a"), note: "Mind the teeth" },
  { name: "Lobster", icon: "🦞", item: "Lobster", min: 25, max: 45, deep: 2.2, rod: 2, pull: 3, w: 0.45, shape: "lobster", rgb: c("#2f4a6e"), belly: c("#c9a46a"), mark: c("#d9a640"), note: "Blue in the sea; fetches a fortune" },
  { name: "Dorado", icon: "🐟", item: "Fish", n: 3, min: 60, max: 110, deep: 6, rod: 2, pull: 4, w: 0.8, shape: "tall", rgb: c("#3f9a6a"), belly: c("#f0d24a"), mark: c("#2f6fb0"), note: "Gold and green, out in blue water" },
  { name: "Amberjack", icon: "🐟", item: "Fish", n: 3, min: 70, max: 140, deep: 8, rod: 2, pull: 4, w: 0.7, shape: "fish", rgb: c("#6d7a74"), belly: c("#e6e2d4"), mark: c("#d9b65a"), note: "An amber stripe; it runs and runs" },
  // the deep-sea rod: the open deep
  { name: "Bluefin tuna", icon: "🐟", item: "Tuna", min: 120, max: 220, deep: 12, rod: 3, pull: 5, w: 1.6, shape: "tuna", rgb: c("#1d2f55"), belly: c("#dfe3e6"), mark: c("#e8c84a"), note: "Where the deep water boils with them" },
  { name: "Swordfish", icon: "🗡️", item: "Swordfish", min: 150, max: 260, deep: 20, rod: 3, pull: 5, w: 0.35, shape: "sword", rgb: c("#3b3f55"), belly: c("#cfd2d6"), note: "The prize of the open sea" },
];

/** a catch for water this deep with this rod (r: a random source, for tests; `mood`: how readily each kind bites now, running.ts) */
export function bite(depth: number, rod = RODS[0]!, r = Math.random, mood: (s: Species) => number = () => 1, water?: Water, ground?: string) {
  const tier = RODS.indexOf(rod), here = Math.max(0.5, depth);
  const lives = SPECIES.filter((s) => (!water || s.water === water) && (!s.ground || s.ground === ground));
  const ok = lives.filter((s) => s.rod <= tier && s.deep <= depth + 0.2 && s.deep <= rod.line && (s.shallow === undefined || depth <= s.shallow));
  const list = ok.length ? ok : [lives[0]!];
  // the ones that live at about this depth bite most; rare ones turn up more with a better rod
  const wt = list.map((s) => {
    const w = s.w ?? 1, rare = w < 1 ? Math.min(1, w * (1 + (rod.luck - 1) * 0.35)) : w;
    return mood(s) * rare * (0.3 + 3 * Math.min(1, (s.deep + 0.5) / (here + 0.5)) ** 1.5);
  });
  let k = r() * wt.reduce((a, b) => a + b, 0), i = 0;
  while (i < list.length - 1 && (k -= wt[i]!) > 0) i++;
  const s = list[i]!;
  return { s, cm: Math.round(s.min + (s.max - s.min) * Math.pow(r(), 1.6)) };
}

/** how big a catch is for its kind */
export type Grade = "" | "big" | "prize";
export function gradeOf(s: Species, cm: number): Grade { const k = (cm - s.min) / (s.max - s.min); return k >= 0.88 ? "prize" : k >= 0.58 ? "big" : ""; }
/** how many of the usual size it is worth, in the bag and at market: a big one half as much again (at least one more), a prize two and a half times */
export function landed(s: Species, cm: number) { const n = s.n ?? 1, g = gradeOf(s, cm); return Math.round(n * (g === "prize" ? 2.5 : g === "big" ? 1.5 : 1)); }

// ───────────────────────── the models ─────────────────────────

const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const EYE: RGB = [0.05, 0.05, 0.06], EYE_W: RGB = [0.92, 0.9, 0.84];
/** a fin: a triangle a-b-c seen from both sides */
const fin = (t: Tris, a: V3, b: V3, d: V3, col: RGB) => { t.tri(a, b, d, col); t.tri(a, d, b, col); };
const eyes = (t: Tris, x: number, y: number, z: number, r: number) => {
  for (const s of [-1, 1]) { t.ellipsoid(x, y, s * z, r, r, r * 0.45, 0, 6, () => EYE_W); t.ellipsoid(x + r * 0.15, y, s * (z + r * 0.25), r * 0.6, r * 0.6, r * 0.3, 0, 6, () => EYE); }
};

/** a fish body: head at +x (len/2), tail at -len/2; `hr`, `wr` its height and width over its length */
function fishBody(t: Tris, len: number, s: Species, hr: number, wr: number, o: { stripes?: boolean; bill?: number; lunate?: boolean; finlets?: boolean; longFin?: boolean } = {}) {
  const L = len / 2, bx = L * 0.78, ry = len * hr, rz = len * wr, m = s.mark ?? s.rgb;
  t.ellipsoid(0, 0, 0, bx, ry, rz, 0, 12, (lat, lon) => {
    const b = Math.abs(lon - 0.5);
    if (b < 0.16) return s.belly;
    if (b < 0.26) return o.stripes ? mix(s.rgb, s.belly, 0.45) : s.mark && s.shape !== "tall" && b > 0.22 ? m : mix(s.rgb, s.belly, 0.35);
    if (o.stripes && Math.floor(lat * 14) % 2 === 0 && lat > 0.2 && lat < 0.85) return m; // dark bars across the back
    return s.shape === "tall" && s.mark && lat < 0.2 ? m : s.rgb; // (a band over the head)
  }, true);
  // the tail: a fork (or a tuna's tall crescent)
  const tx = -bx * 0.92, th = o.lunate ? ry * 2.2 : ry * 1.25, tl = o.lunate ? L * 0.32 : L * 0.3;
  t.tube([-bx * 0.7, 0, 0], [tx, 0, 0], Math.min(ry, rz) * 0.55, Math.min(ry, rz) * 0.28, 6, s.rgb);
  fin(t, [tx, 0, 0], [tx - tl, th, 0], [tx - tl * 0.55, 0, 0], s.rgb);
  fin(t, [tx, 0, 0], [tx - tl * 0.55, 0, 0], [tx - tl, -th, 0], s.rgb);
  // the dorsal fin (a long one runs down the back), the fin under it and two pectorals
  if (o.longFin) fin(t, [bx * 0.7, ry * 0.85, 0], [-bx * 0.8, ry * 0.5, 0], [bx * 0.4, ry * 1.6, 0], m);
  else fin(t, [bx * 0.25, ry * 0.9, 0], [-bx * 0.35, ry * 0.8, 0], [-bx * 0.15, ry * (o.lunate ? 1.9 : 1.55), 0], s.rgb);
  fin(t, [-bx * 0.2, -ry * 0.85, 0], [-bx * 0.55, -ry * 0.6, 0], [-bx * 0.5, -ry * 1.35, 0], s.rgb);
  for (const w of [-1, 1]) fin(t, [bx * 0.45, -ry * 0.2, w * rz * 0.9], [bx * 0.1, -ry * 0.35, w * rz * 1.0], [bx * 0.05, -ry * 0.75, w * rz * 1.8], mix(s.rgb, s.belly, 0.4));
  if (o.finlets) for (let k = 0; k < 6; k++) { const x = -bx * (0.45 + k * 0.08); for (const y of [1, -1]) fin(t, [x, y * ry * 0.45, 0], [x - L * 0.04, y * ry * 0.4, 0], [x - L * 0.03, y * ry * 0.7, 0], s.mark ?? s.rgb); }
  // the bill (swordfish, garfish), else a mouth line; the eyes
  if (o.bill) t.tube([bx * 0.92, ry * 0.05, 0], [bx + o.bill, ry * 0.1, 0], Math.min(ry, rz) * 0.3, 0.003, 6, mix(s.rgb, EYE, 0.3));
  eyes(t, bx * 0.72, ry * 0.25, rz * 0.62, Math.max(0.004, ry * 0.2));
}

function crab(t: Tris, len: number, s: Species) {
  const R = len / 2, h = R * 0.45, m = s.mark ?? s.rgb;
  t.ellipsoid(0, 0, 0, R * 0.75, h, R, 0, 12, (lat) => (lat < 0.5 ? s.rgb : s.belly)); // the shell, wider than long
  t.ellipsoid(0, h * 0.3, 0, R * 0.55, h * 0.75, R * 0.75, 0, 10, (lat, lon) => (lat < 0.35 && Math.floor(lon * 8) % 2 ? m : s.rgb));
  for (const w of [-1, 1]) {
    for (let k = 0; k < 4; k++) { // four walking legs a side, each in two jointed pieces
      const a = -0.5 + k * 0.38, x0 = Math.cos(a) * R * 0.4 - R * 0.1, z0 = w * R * 0.75;
      const knee: V3 = [x0 - R * 0.15 - k * R * 0.05, h * 0.9, w * R * 1.35], foot: V3 = [x0 - R * 0.35 - k * R * 0.08, -h * 1.2, w * R * 1.75];
      t.tube([x0, 0, z0], knee, R * 0.08, R * 0.065, 5, s.rgb); t.tube(knee, foot, R * 0.065, R * 0.02, 5, s.rgb);
    }
    // a claw: an arm forward, then the pincer (a fat palm and a finger)
    const el: V3 = [R * 0.85, h * 0.4, w * R * 0.95], palm: V3 = [R * 1.25, h * 0.3, w * R * 0.6];
    t.tube([R * 0.55, 0, w * R * 0.6], el, R * 0.11, R * 0.1, 6, s.rgb);
    t.ellipsoid(palm[0], palm[1], palm[2], R * 0.3, R * 0.17, R * 0.15, w * 0.5, 8, (lat) => (lat < 0.5 ? s.rgb : s.belly));
    t.tube([palm[0] + R * 0.2, palm[1] + R * 0.05, palm[2]], [palm[0] + R * 0.5, palm[1] + R * 0.02, palm[2] - w * R * 0.12], R * 0.07, R * 0.015, 5, m);
    t.tube([palm[0] + R * 0.2, palm[1] - R * 0.08, palm[2]], [palm[0] + R * 0.45, palm[1] - R * 0.08, palm[2] - w * R * 0.08], R * 0.06, R * 0.015, 5, s.belly);
    t.tube([R * 0.6, h * 0.6, w * R * 0.18], [R * 0.72, h * 1.3, w * R * 0.22], R * 0.03, R * 0.03, 4, s.rgb); // an eye on its stalk
    t.ellipsoid(R * 0.72, h * 1.35, w * R * 0.22, R * 0.06, R * 0.06, R * 0.06, 0, 5, () => EYE);
  }
}

function lobster(t: Tris, len: number, s: Species) {
  const L = len / 2, r = len * 0.1, m = s.mark ?? s.belly;
  t.ellipsoid(L * 0.35, 0, 0, L * 0.38, r * 1.05, r, 0, 10, (lat, lon) => (Math.abs(lon - 0.5) < 0.18 ? s.belly : s.rgb), true); // the carapace
  t.tube([L * 0.7, r * 0.2, 0], [L * 0.85, r * 0.4, 0], r * 0.3, r * 0.05, 5, s.rgb); // the rostrum
  for (let k = 0; k < 6; k++) { // the tail in six shells, smaller to the fan
    const x = -L * (0.02 + k * 0.13), rr = r * (0.95 - k * 0.08);
    t.ellipsoid(x, -k * r * 0.05, 0, L * 0.085, rr * 0.85, rr, 0, 8, (lat, lon) => (Math.abs(lon - 0.5) < 0.2 ? s.belly : k % 2 ? s.rgb : mix(s.rgb, EYE, 0.2)), true);
  }
  const fx = -L * 0.82, fy = -r * 0.35;
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) fin(t, [fx + L * 0.05, fy, 0], [fx - L * 0.18, fy, Math.sin(a) * r * 1.6], [fx - L * 0.2, fy, Math.sin(a) * r * 1.6 + r * 0.5 * Math.sign(a || 1)], s.rgb);
  for (const w of [-1, 1]) {
    // the two big claws forward: arm, wrist and a crusher with a gold edge
    const sh: V3 = [L * 0.55, -r * 0.3, w * r * 0.7], el: V3 = [L * 0.85, -r * 0.2, w * r * 1.6], wr: V3 = [L * 1.0, -r * 0.1, w * r * 1.2];
    t.tube(sh, el, r * 0.25, r * 0.22, 6, s.rgb); t.tube(el, wr, r * 0.22, r * 0.25, 6, s.rgb);
    t.ellipsoid(wr[0] + L * 0.2, wr[1], wr[2], L * 0.22, r * 0.5, r * 0.4, -w * 0.15, 8, (lat) => (lat > 0.65 ? m : s.rgb));
    t.tube([wr[0] + L * 0.35, wr[1], wr[2]], [wr[0] + L * 0.55, wr[1], wr[2] - w * r * 0.2], r * 0.2, r * 0.04, 5, s.rgb);
    for (let k = 0; k < 4; k++) { const x = L * (0.45 - k * 0.1); t.tube([x, -r * 0.6, w * r * 0.6], [x - L * 0.05, -r * 1.5, w * r * 1.8], r * 0.08, r * 0.04, 4, s.rgb); }
    t.tube([L * 0.7, r * 0.3, w * r * 0.3], [L * 1.9, r * 1.0, w * r * 1.8], r * 0.07, r * 0.015, 4, m); // the long antennae
    t.ellipsoid(L * 0.68, r * 0.55, w * r * 0.35, r * 0.15, r * 0.15, r * 0.15, 0, 5, () => EYE);
  }
}

/** an arm that curls: a chain of tapering tubes from `a` along heading `dir`, turning `curl` a piece */
function arm(t: Tris, a: V3, dir: V3, len: number, r0: number, curl: number, side: V3, col: RGB, under: RGB, n = 6) {
  let p = a, d = dir;
  for (let k = 0; k < n; k++) {
    const sl = len / n, rr0 = r0 * (1 - k / n), rr1 = r0 * (1 - (k + 1) / n) + 0.002;
    const q: V3 = [p[0] + d[0] * sl, p[1] + d[1] * sl, p[2] + d[2] * sl];
    t.tube(p, q, rr0, rr1, 5, k % 2 ? under : col);
    // turn toward `side`
    const nd: V3 = [d[0] + side[0] * curl, d[1] + side[1] * curl, d[2] + side[2] * curl], l = Math.hypot(...nd) || 1;
    d = [nd[0] / l, nd[1] / l, nd[2] / l]; p = q;
  }
}
function octopus(t: Tris, len: number, s: Species) {
  const L = len / 2, R = len * 0.13, m = s.mark ?? s.rgb;
  t.ellipsoid(L - R * 1.3, 0, 0, R * 1.3, R, R, 0, 10, (lat, lon) => (Math.floor(lat * 6 + lon * 9) % 3 === 0 ? m : s.rgb), true); // the mantle
  t.ellipsoid(L - R * 2.6, 0, 0, R * 0.7, R * 0.8, R * 0.85, 0, 8, () => s.rgb, true); // the head
  eyes(t, L - R * 2.5, R * 0.45, R * 0.6, R * 0.22);
  for (let k = 0; k < 8; k++) { // eight arms, splayed and curling up at the tips
    const a = (k / 8) * Math.PI * 2 + 0.2, cy = Math.cos(a), cz = Math.sin(a);
    arm(t, [L - R * 3, cy * R * 0.4, cz * R * 0.4], [-0.85, cy * 0.5, cz * 0.5], len * 0.62, R * 0.32, 0.35, [0.3, cy, cz], s.rgb, s.belly);
  }
}
function squid(t: Tris, len: number, s: Species) {
  const L = len / 2, R = len * 0.09, m = s.mark ?? s.rgb, ml = len * 0.55;
  t.ellipsoid(L - ml / 2, 0, 0, ml / 2, R, R, 0, 10, (lat, lon) => (Math.floor(lat * 10 + lon * 7) % 4 === 0 ? m : s.rgb), true); // the long mantle
  for (const w of [-1, 1]) fin(t, [L - ml * 0.05, 0, 0], [L - ml * 0.4, 0, 0], [L - ml * 0.25, 0, w * R * 2.2], mix(s.rgb, m, 0.3)); // the arrow fins at its tip
  const hx = L - ml - R * 0.5;
  t.ellipsoid(hx, 0, 0, R * 0.7, R * 0.75, R * 0.75, 0, 8, () => s.rgb, true);
  eyes(t, hx, R * 0.3, R * 0.55, R * 0.3);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2, cy = Math.cos(a), cz = Math.sin(a); arm(t, [hx - R * 0.5, cy * R * 0.3, cz * R * 0.3], [-1, cy * 0.15, cz * 0.15], len * 0.22, R * 0.22, 0.12, [0, cy, cz], s.rgb, s.belly, 4); }
  for (const w of [-1, 1]) { // the two long tentacles with clubs
    arm(t, [hx - R * 0.5, 0, w * R * 0.15], [-1, 0, w * 0.05], len * 0.4, R * 0.12, 0.03, [0, 0, w], s.rgb, s.rgb, 4);
    t.ellipsoid(hx - R * 0.5 - len * 0.42, 0, w * R * 0.35, len * 0.04, R * 0.18, R * 0.14, 0, 6, () => s.belly);
  }
}
function ray(t: Tris, len: number, s: Species) {
  const L = len / 2, W = len * 0.42, h = len * 0.04, m = s.mark ?? s.rgb;
  // the wings: a fan of triangles over a low dome, the back spotted, the belly pale
  const rim = (a: number): V3 => { const u = Math.cos(a), v = Math.sin(a); return [L * 0.1 + u * (u > 0 ? L * 0.9 : L * 0.45), 0, v * W * (1 - 0.15 * Math.abs(u))]; };
  const N = 16;
  for (let k = 0; k < N; k++) {
    const p = rim((k / N) * Math.PI * 2), q = rim(((k + 1) / N) * Math.PI * 2), top: V3 = [L * 0.15, h, 0], bot: V3 = [L * 0.15, -h * 0.5, 0];
    t.tri(top, q, p, k % 3 === 0 ? m : s.rgb); t.tri(bot, p, q, s.belly);
  }
  t.tube([-L * 0.3, 0, 0], [-L * 1.0, 0, 0], h * 0.9, h * 0.2, 5, s.rgb); // the tail
  for (let k = 0; k < 6; k++) t.tube([-L * (0.3 + k * 0.1), h * 0.5, 0], [-L * (0.32 + k * 0.1), h * 1.4, 0], h * 0.25, 0.001, 3, s.belly); // the thorns
  eyes(t, L * 0.55, h * 1.0, W * 0.12, h * 0.6);
}
function eel(t: Tris, len: number, s: Species) {
  const L = len / 2, r = len * 0.045, m = s.mark ?? s.belly, n = 10;
  let p: V3 = [L, 0, 0];
  for (let k = 1; k <= n; k++) { // a sinuous body, mottled, ending in a point
    const x = L - (len * k) / n, z = Math.sin(k * 0.9) * len * 0.05, q: V3 = [x, 0, z];
    t.tube(p, q, r * (k < 3 ? 1 : 1.1 - (k / n) * 0.9), r * (1.1 - ((k + 1) / n) * 0.9), 7, k % 2 ? s.rgb : m);
    fin(t, [p[0], r * 0.8, p[2]], [q[0], r * 0.8, q[2]], [(p[0] + q[0]) / 2, r * 1.6, (p[2] + q[2]) / 2], s.rgb); // the fin all down its back
    p = q;
  }
  t.ellipsoid(L + r * 0.4, -r * 0.3, 0, r * 1.2, r * 0.45, r * 0.8, 0, 6, () => mix(s.rgb, EYE, 0.4)); // the open jaw
  eyes(t, L - r * 0.4, r * 0.55, r * 0.65, r * 0.25);
}

const MODELS = new Map<string, Float32Array>();
/** the creature's model at its catch size (cm), head at +x, middle at the origin; made once per species and size */
export function catchModel(s: Species, cm: number): Float32Array {
  const key = s.name + "@" + cm;
  let m = MODELS.get(key);
  if (m) return m;
  const t = new Tris(), len = cm / 100;
  switch (s.shape) {
    case "fish": fishBody(t, len, s, 0.12, 0.07, { stripes: s.name === "Mackerel" }); break;
    case "tall": fishBody(t, len, s, 0.2, 0.07, { longFin: s.name === "Dorado" || s.name === "Scorpionfish" }); break;
    case "long": fishBody(t, len * 0.8, s, 0.05, 0.04, { bill: len * 0.2 }); break;
    case "tuna": fishBody(t, len, s, 0.15, 0.12, { lunate: true, finlets: true }); break;
    case "sword": fishBody(t, len * 0.72, s, 0.11, 0.08, { lunate: true, bill: len * 0.3 }); break;
    case "crab": crab(t, len, s); break;
    case "lobster": lobster(t, len, s); break;
    case "octopus": octopus(t, len, s); break;
    case "squid": squid(t, len, s); break;
    case "ray": ray(t, len, s); break;
    case "eel": eel(t, len, s); break;
  }
  m = new Float32Array(t.a);
  if (MODELS.size > 64) MODELS.clear();
  MODELS.set(key, m);
  return m;
}

// ───────────────────────── the catch book ─────────────────────────

const BOOK = `${setting.save}island-catches-1`;
export type Book = Record<string, { n: number; best: number }>;
export const readBook = (): Book => { try { return JSON.parse(localStorage.getItem(BOOK) ?? "{}") ?? {}; } catch { return {}; } };
/** note a catch; true when it is the first of its kind */
export function logCatch(name: string, cm: number) {
  const b = readBook(), e = b[name], first = !e;
  b[name] = { n: (e?.n ?? 0) + 1, best: Math.max(e?.best ?? 0, cm) };
  try { localStorage.setItem(BOOK, JSON.stringify(b)); } catch { /* private mode */ }
  return first;
}
