/**
 * Models for the storage containers and the olive harvest, made like the rest (farm/farm-scene.ts `Tris`: real
 * parts, palette colours, smooth game meshes placed with models.ts `put`):
 *
 * - a slatted wooden crate (open top: what is in it shows), an oak barrel with iron hoops, a terracotta oil jar
 *   with a cork. Each is built once, in its own space (feet on y = 0, its middle over the origin, the long side
 *   along x), and drawn by the game, because you pick them up and carry them.
 * - the olive press: a round stone basin with a post in its middle (a scene kind), and its upright millstone on a
 *   long beam that goes round the post while olives are pressed (drawn by the game).
 * - olives hanging in an olive tree's leaf clumps, green while they ripen and nearly black when ready.
 */
import { plainOf } from "./crops";
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { PARCELS } from "./parcels";
import { K } from "./models";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

export const PK = {
  pine: hex("#c09060"), pineB: hex("#a97a4b"), pineC: hex("#d2a673"), rope: hex("#cdb991"),
  oak: hex("#7a5232"), oakB: hex("#694528"), oakEnd: hex("#a77c52"), hoop: hex("#3a3634"),
  terra: hex("#c4744a"), terraB: hex("#b0643c"), terraC: hex("#d58a5e"), cork: hex("#b48d5c"), glaze: hex("#5d6b3a"),
  olive: hex("#3a2734"), oliveB: hex("#4b3141"), oliveGreen: hex("#7d8d3c"), oliveGreenB: hex("#93a24a"), oliveStem: hex("#5b5a3a"),
  paste: hex("#4b4a2a"), stone: hex("#b3a68f"), stoneB: hex("#9f927c"), stoneC: hex("#c4b8a2"),
};

/** what each container is: its size (half width along x, half depth along z, height) */
/** ("store": the shelves in your store shed, which hold your home's stock and stay where they are) */
export type BoxKind = "crate" | "barrel" | "jar" | "store" | "chest";
export const BOX_SIZE: Record<BoxKind, { hw: number; hd: number; h: number }> = {
  crate: { hw: 0.31, hd: 0.21, h: 0.38 },
  barrel: { hw: 0.27, hd: 0.27, h: 0.72 },
  jar: { hw: 0.2, hd: 0.2, h: 0.68 },
  chest: { hw: 0.31, hd: 0.21, h: 0.42 }, // (a crate's footprint, so it stacks and rides on a cart like one)
  store: { hw: 1.5, hd: 0.27, h: 1.75 },
};

/** where the crates stand on the store's shelves (their feet): four on each of two shelves */
export const SHELF_CRATES = [0.12, 0.72].flatMap((y) => [-1.08, -0.36, 0.36, 1.08].map((x) => [x, y, 0] as const));
/** the shelves in the store shed: uprights, three boards, crates on the lower two, jars and baskets on top */
export function shelves(): number[] {
  const t = new Tris(), { hw, hd, h } = BOX_SIZE.store, box = crate();
  for (const x of [-hw, -0.02, hw - 0.05]) for (const z of [-hd, hd - 0.05]) t.box(x, 0, z, x + 0.05, 1.42, z + 0.05, PK.oakB);
  for (const y of [0.08, 0.68, 1.28]) for (const s of [-1, 1]) t.box(-hw - 0.01, y, s < 0 ? -hd - 0.01 : 0.004, hw + 0.01, y + 0.04, s < 0 ? -0.004 : hd + 0.01, s < 0 ? PK.pineB : PK.pine);
  for (const [x, y, z] of SHELF_CRATES) for (let i = 0; i < box.length; i += 6) t.a.push(box[i]! + x, box[i + 1]! + y, box[i + 2]! + z, box[i + 3]!, box[i + 4]!, box[i + 5]!);
  for (let i = 0; i < 4; i++) { const x = -1.25 + i * 0.27; t.cylinder("y", x, 1.44, 0, 0.085, 0.24, 8, i % 2 ? PK.terraB : PK.terra); t.cylinder("y", x, 1.585, 0, 0.05, 0.05, 7, PK.cork); }
  for (const x of [0.3, 0.85]) { t.cylinder("y", x, 1.42, 0, 0.2, 0.2, 10, PK.rope, PK.pineB); t.cylinder("y", x, 1.52, 0, 0.215, 0.03, 10, PK.pineB); }
  t.box(1.18, 1.32, -0.12, 1.42, h - 0.2, 0.12, PK.pineC);
  return t.a;
}

/** an open crate of pine slats: a floor, three slats a side with gaps, corner posts, rope handles at the ends */
export function crate(): number[] {
  const t = new Tris(), { hw, hd, h } = BOX_SIZE.crate, th = 0.018, p = 0.035, r = rng(611);
  t.box(-hw + p, 0, -hd + p, hw - p, 0.02, hd - p, PK.pineB);
  for (const [x0, x1] of [[-hw, -hw + p], [hw - p, hw]] as const) for (const [z0, z1] of [[-hd, -hd + p], [hd - p, hd]] as const) t.box(x0, 0, z0, x1, h, z1, PK.pineB);
  const sl = (h - 0.02) / 3;
  for (let k = 0; k < 3; k++) {
    const y0 = 0.01 + k * sl, y1 = y0 + sl - 0.018, c = () => [PK.pine, PK.pineC, PK.pine][Math.floor(r() * 3)]!;
    t.box(-hw + p, y0, -hd, hw - p, y1, -hd + th, c()); t.box(-hw + p, y0, hd - th, hw - p, y1, hd, c());
    t.box(-hw, y0, -hd + p, -hw + th, y1, hd - p, c()); t.box(hw - th, y0, -hd + p, hw, y1, hd - p, c());
  }
  for (const s of [-1, 1]) t.tube([s * (hw + 0.012), h - 0.07, -0.07], [s * (hw + 0.012), h - 0.07, 0.07], 0.012, 0.012, 4, PK.rope);
  return t.a;
}

/** an oak chest bound in iron: a boarded box on a plinth, a low vaulted lid, a hasp at the front (+z) and a ring at each end */
export function chest(): number[] {
  const t = new Tris(), { hw, hd, h } = BOX_SIZE.chest, w = hw - 0.012, d = hd - 0.012, top = 0.27;
  t.box(-hw, 0, -hd, hw, 0.035, hd, PK.oakB);
  for (let k = 0; k < 3; k++) t.box(-w, 0.035 + k * 0.078, -d, w, 0.035 + (k + 1) * 0.078, d, k % 2 ? PK.oakB : PK.oak);
  for (const [y, q] of [[top, 1], [top + 0.05, 0.86], [top + 0.095, 0.58]] as const) t.box(-hw, y, -hd * q, hw, y + 0.05, hd * q, q === 0.86 ? PK.oakB : PK.oak);
  for (const x of [-0.2, 0.2]) { // the bands, up the front and over the lid
    t.box(x - 0.022, 0.03, -hd - 0.002, x + 0.022, top + 0.04, hd + 0.002, PK.hoop);
    for (const [y, q] of [[top + 0.05, 0.86], [top + 0.095, 0.58]] as const) t.box(x - 0.022, y, -hd * q - 0.004, x + 0.022, y + 0.054, hd * q + 0.004, PK.hoop);
  }
  t.box(-0.035, 0.2, hd - 0.004, 0.035, 0.31, hd + 0.01, PK.hoop); t.box(-0.012, 0.22, hd + 0.008, 0.012, 0.25, hd + 0.018, PK.oakEnd);
  for (const s of [-1, 1]) t.tube([s * (hw + 0.008), 0.17, -0.05], [s * (hw + 0.008), 0.17, 0.05], 0.011, 0.011, 4, PK.hoop);
  t.box(-0.02, h - 0.004, -0.02, 0.02, h, 0.02, PK.oak);
  return t.a;
}

/** an oak barrel: bellied staves (stacked rings), four iron hoops, a lid of end grain */
export function barrel(): number[] {
  const t = new Tris(), { hw, h } = BOX_SIZE.barrel, n = 8, rr = (y: number) => hw * (0.82 + 0.18 * Math.sin(Math.PI * y));
  for (let k = 0; k < n; k++) {
    const y0 = (k / n) * h, y1 = ((k + 1) / n) * h, r = rr((k + 0.5) / n);
    t.cylinder("y", 0, (y0 + y1) / 2, 0, r, y1 - y0, 14, k % 2 ? PK.oak : PK.oakB, PK.oakEnd);
  }
  for (const f of [0.08, 0.28, 0.72, 0.92]) t.cylinder("y", 0, f * h, 0, rr(f) + 0.008, 0.035, 14, PK.hoop, PK.hoop);
  t.cylinder("y", 0, h - 0.01, 0, rr(1) - 0.01, 0.02, 14, PK.oakEnd, PK.oakEnd);
  t.box(-0.02, h, -0.06, 0.02, h + 0.015, 0.06, PK.oakB); // the bung
  return t.a;
}

/** a terracotta oil jar: a foot, a round belly with a dark glazed band, a neck and rim, two handles, a cork */
export function jar(): number[] {
  const t = new Tris();
  t.cylinder("y", 0, 0.025, 0, 0.11, 0.05, 12, PK.terraB);
  t.ellipsoid(0, 0.31, 0, 0.2, 0.27, 0.2, 0, 12, (lat) => (lat > 0.55 && lat < 0.62 ? PK.glaze : lat > 0.5 ? PK.terraC : PK.terra));
  t.cylinder("y", 0, 0.6, 0, 0.075, 0.1, 10, PK.terra);
  t.cylinder("y", 0, 0.655, 0, 0.095, 0.03, 12, PK.terraC);
  t.cylinder("y", 0, 0.68, 0, 0.06, 0.04, 8, PK.cork);
  for (const s of [-1, 1]) { t.tube([s * 0.075, 0.62, 0], [s * 0.19, 0.6, 0], 0.016, 0.016, 5, PK.terraB); t.tube([s * 0.19, 0.6, 0], [s * 0.16, 0.45, 0], 0.016, 0.016, 5, PK.terraB); }
  return t.a;
}

/** the colour of a thing in a crate (and how it is shaped there: round fruit, sheaves, sacks) */
const STUFF: Record<string, { c: RGB; c2: RGB; shape: "ball" | "long" | "sack" }> = {
  Tomato: { c: K.red, c2: K.redB, shape: "ball" }, Onion: { c: K.onion, c2: K.onionB, shape: "ball" }, Basil: { c: K.basil, c2: K.basilB, shape: "ball" },
  Carrot: { c: hex("#e07a2a"), c2: hex("#c9661e"), shape: "long" }, Strawberries: { c: hex("#cf2b36"), c2: hex("#b01f2c"), shape: "ball" }, Watermelon: { c: hex("#3f7d3a"), c2: hex("#a5c66d"), shape: "ball" },
  Pumpkin: { c: hex("#e2822b"), c2: hex("#c9681c"), shape: "ball" }, Cabbage: { c: hex("#8fb964"), c2: hex("#6f9f58"), shape: "ball" },
  Olives: { c: PK.olive, c2: PK.oliveB, shape: "ball" }, Wheat: { c: hex("#d4b45c"), c2: hex("#c7a64f"), shape: "long" },
  Apple: { c: hex("#c23b2c"), c2: hex("#a9b04a"), shape: "ball" }, Cherries: { c: hex("#a01f2c"), c2: hex("#7d1622"), shape: "ball" }, Peach: { c: hex("#f0a868"), c2: hex("#e08a5a"), shape: "ball" },
  Orange: { c: hex("#ee8f2b"), c2: hex("#dc7a1c"), shape: "ball" }, Lemon: { c: hex("#f2d64a"), c2: hex("#e2c236"), shape: "ball" }, Coconut: { c: hex("#6b4a30"), c2: hex("#573a25"), shape: "ball" }, Blueberries: { c: hex("#3f4f8a"), c2: hex("#33406f"), shape: "ball" },
  Egg: { c: hex("#f0e2c8"), c2: hex("#dcc09a"), shape: "ball" }, Milk: { c: hex("#f4f1e8"), c2: hex("#d9d4c6"), shape: "sack" }, Wool: { c: hex("#ece6d6"), c2: hex("#ddd5c2"), shape: "ball" },
  "Goat's cheese": { c: hex("#f3e7bf"), c2: hex("#e2d09a"), shape: "sack" }, Honey: { c: hex("#d99a2b"), c2: hex("#c4831d"), shape: "ball" }, "Honey cake": { c: hex("#c98a45"), c2: hex("#e0ad62"), shape: "ball" }, Grapes: { c: hex("#4b2a4f"), c2: hex("#5d3460"), shape: "ball" }, Wine: { c: hex("#5a2236"), c2: hex("#3f5a3a"), shape: "long" },
  "Spoiled food": { c: hex("#5a4f2c"), c2: hex("#463d22"), shape: "ball" }, Compost: { c: hex("#3a2a1c"), c2: hex("#4a3624"), shape: "ball" }, Flowers: { c: hex("#e8d98a"), c2: hex("#c9889a"), shape: "ball" },
  Flour: { c: hex("#e6dcc3"), c2: hex("#d8cdb2"), shape: "sack" }, Bread: { c: K.bread, c2: K.crust, shape: "sack" },
};
const stuff = (k: string) => { const p = PARCELS[k]; return STUFF[plainOf(k)] ?? (p ? { c: hex(p.c), c2: hex(p.c2), shape: "sack" as const } : STUFF.Onion!); };
/** what a crate aboard a boat holds, as a few heaps of its colours: dozens are drawn every frame */
export function crateTop(items: Record<string, number>, cap = 24): number[] {
  const t = new Tris(), { hw, hd, h } = BOX_SIZE.crate, list = Object.entries(items).filter(([, n]) => n > 0), total = list.reduce((a, [, n]) => a + n, 0);
  if (!total) return t.a;
  const y = 0.05 + (h - 0.09) * Math.min(1, total / cap);
  for (let i = 0; i < 6; i++) { // (each heap goes to what the crate has at that part of the way through it)
    let k = ((i + 0.5) / 6) * total, j = 0;
    while (j < list.length - 1 && k > list[j]![1]) k -= list[j++]![1];
    const s = stuff(list[j]![0]), w = (hw - 0.04) / 3, x = -hw + 0.04 + w * (2 * (i % 3) + 1), z = i < 3 ? -hd / 2 + 0.015 : hd / 2 - 0.015;
    t.box(x - w, 0.02, z - hd / 2 + 0.02, x + w, y - 0.02, z + hd / 2 - 0.02, s.c2); t.box(x - w * 0.7, y - 0.02, z - hd * 0.32, x + w * 0.7, y, z + hd * 0.32, s.c);
  }
  return t.a;
}
/** what a crate holds, piled up inside it (`items`: name → how many, `cap`: when it is full) */
export function crateFill(items: Record<string, number>, cap: number): number[] {
  const t = new Tris(), { hw, hd, h } = BOX_SIZE.crate, r = rng(613);
  const total = Object.values(items).reduce((a, b) => a + b, 0);
  if (total < 1) return t.a;
  const list: string[] = [];
  for (const [k, n] of Object.entries(items)) for (let i = 0; i < Math.round((n / total) * 36); i++) list.push(k);
  const level = 0.04 + (h - 0.1) * Math.min(1, total / cap), cell = 0.075, nx = Math.floor((2 * hw - 0.08) / cell), nz = Math.floor((2 * hd - 0.08) / cell);
  let i = 0;
  for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
    const k = list[i++ % list.length]!, s = stuff(k), x = -hw + 0.04 + (ix + 0.5) * cell, z = -hd + 0.04 + (iz + 0.5) * cell;
    const y = level - 0.03 + r() * 0.03, c = r() < 0.5 ? s.c : s.c2;
    if (s.shape === "ball") t.ellipsoid(x, y, z, 0.036, 0.032, 0.036, r() * 3, 5, () => c);
    else if (s.shape === "long") t.box(x - 0.035, y - 0.02, z - 0.012, x + 0.035, y + 0.01, z + 0.012, c);
    else t.box(x - 0.034, y - 0.03, z - 0.034, x + 0.034, y + 0.02, z + 0.034, c);
  }
  // the pile underneath: one block of the main colour up to the level
  const main = stuff(list[0]!) ;
  t.box(-hw + 0.035, 0.02, -hd + 0.035, hw - 0.035, Math.max(0.03, level - 0.04), hd - 0.035, main.c2);
  return t.a;
}

/**
 * The olive press (a scene kind): a round stone basin, its floor dark with paste, a stone spout at the front (+z)
 * dripping into a jar, and the oak post in the middle the millstone's beam turns round.
 */
export function olivePress(): Part[] {
  const t = new Tris(2, true), r = rng(621);
  for (let k = 0; k < 14; k++) { // the basin's wall of dressed stones
    const a = (k / 14) * Math.PI * 2;
    t.obox([Math.cos(a) * 0.86, 0.3, Math.sin(a) * 0.86], [Math.cos(a), 0, Math.sin(a)], [0, 1, 0], [-Math.sin(a), 0, Math.cos(a)], [0.11, 0.3, 0.2], [PK.stone, PK.stoneB, PK.stoneC][Math.floor(r() * 3)]!);
  }
  t.cylinder("y", 0, 0.22, 0, 0.8, 0.44, 16, PK.stoneB, PK.stone);
  t.cylinder("y", 0, 0.45, 0, 0.74, 0.02, 16, PK.paste, PK.paste);
  t.box(-0.06, 0.3, 0.9, 0.06, 0.38, 1.2, PK.stoneC); // the spout
  t.cylinder("y", 0, 0.9, 0, 0.09, 0.9, 8, K.log, K.logEnd);
  t.cylinder("y", 0, 1.38, 0, 0.11, 0.06, 8, K.iron);
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}

/** the press's moving part, at rest along +x from the post: the upright millstone rolling in the basin and the beam you push */
export function pressWheel(): number[] {
  const t = new Tris();
  t.cylinder("x", 0.42, 0.85, 0, 0.38, 0.22, 16, PK.stoneB, PK.stoneC);
  t.cylinder("x", 0.42, 0.85, 0, 0.06, 0.3, 8, K.iron);
  t.box(0, 1.29, -0.04, 1.75, 1.37, 0.04, K.wood); // the beam, from the post out past the basin
  t.tube([0.42, 1.29, 0], [0.42, 1.0, 0], 0.03, 0.03, 5, K.wood);
  t.cylinder("y", 1.7, 1.15, 0, 0.03, 0.3, 6, K.log); // a peg to push on
  return t.a;
}

/** olives hanging under an olive tree's leaf clumps (its own space): green or ripe (nearly black) */
export function oliveFruit(blobs: { c: V3; s: number }[], seed: number, ripe: boolean): number[] {
  const t = new Tris(), r = rng(seed * 7 + 3);
  for (const b of blobs) for (let k = 0; k < 6; k++) {
    // on the clump's lower and outer side, where a hand can reach in
    const a = r() * Math.PI * 2, e = -0.15 - r() * 0.6, ce = Math.sqrt(1 - e * e);
    const x = b.c[0] + Math.cos(a) * ce * b.s * 0.98, y = b.c[1] + e * b.s * 0.62, z = b.c[2] + Math.sin(a) * ce * b.s * 0.98;
    t.tube([x, y + 0.06, z], [x, y - 0.01, z], 0.004, 0.004, 3, PK.oliveStem);
    for (let j = 0; j < 3; j++) {
      const ox = Math.cos(a + j * 2.1) * 0.025, oz = Math.sin(a + j * 2.1) * 0.025, c = ripe ? (j % 2 ? PK.olive : PK.oliveB) : (j % 2 ? PK.oliveGreen : PK.oliveGreenB);
      t.ellipsoid(x + ox * 1.3, y - 0.035 - j * 0.016, z + oz * 1.3, 0.024, 0.032, 0.024, 0, 5, () => c);
    }
  }
  return t.a;
}
