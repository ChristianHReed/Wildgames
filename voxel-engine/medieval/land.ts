/**
 * The realm as a scene (farm/scene.ts) too big to build at once: 8 km by 6 km of land whose heights come from the
 * terrain model (realm.ts), and the towns set on it (towns.ts). The world loads 32 m tiles round you and lets them go
 * behind you; past them the same land is drawn as a coarse mesh, forests and snow included.
 *
 * (0, 0) is the middle of the town's square; x runs east, z south, up is metres over the lake (which lies level with
 * the sea).
 */
import { hex, noise, smoothKinds, SWAY, packed, type Kind } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import type { Placement } from "../voxelcore";
import { LEAVES } from "../island/plants";
import { outcrop } from "../island/harbour";
import { WATER_Y, hash, rect, smooth, type RGB } from "../island/chain/kit";
import type { Water } from "../game/catches";
import { broadAt, detailAt, seaAt, slopeAt, woodAt } from "./realm";
import { farThings } from "./afar";
import { biomeAt, conifers, oldAt, snowLine as snowAt } from "./biomes";
import { FAR, FOLIAGE, GROWS, TREES, TREE_YEAR, treeName, treeNo } from "./trees";
import { PLANTS, STALKS, UNDER, UNDER_YEAR, type PlantName } from "./undergrowth";
import { PATHS } from "./town";
import { inTown, levelSites, siteColor, siteKeeps, siteKinds, sited } from "./towns";

/** where the town's square is on the map */
const OX = 2100, OZ = 160;
/** half the world's width: whole tiles, and whole patches of the far land */
export const HALF = 6144;
const TILE = 32, GRID = 0.2;
const q = (h: number) => Math.round(h / GRID) * GRID;

const natural = (x: number, z: number) => { const b = broadAt(x + OX, z + OZ); return b + detailAt(x + OX, z + OZ, b); };
/** level the towns' ground (once the map is unpacked) */
export const makeLand = () => levelSites((x, z) => Math.max(0.5, natural(x, z)));

let lx = NaN, lz = NaN, lh = 0;
export function heightAt(x: number, z: number) {
  if (x === lx && z === lz) return lh;
  const h = sited(x, z, natural(x, z));
  lx = x; lz = z; lh = q(h);
  return lh;
}

/** whether water at a place is the sea's, or a lake's or a river's: other fish live in each */
export const waterAt = (x: number, z: number): Water => (seaAt(x + OX, z + OZ) ? "sea" : "fresh");

// ── colours ──
const g = { a: hex("#74a04a"), b: hex("#679342"), c: hex("#84ad55"), dry: hex("#a3a85f"), wood: hex("#5a7a3c"), needles: hex("#6a5a3c"), heath: hex("#8a9258") };
const rock = [hex("#8f8a82"), hex("#807b73"), hex("#9c978e")] as const, sand = hex("#d8c89c"), wet = hex("#bba97c"), shingle = hex("#a8a08c"), snow = hex("#eef2f6"), snowB = hex("#dfe6ee");
const bed = [hex("#a89a70"), hex("#7c8a68"), hex("#4f6f66"), hex("#36565a")] as const;
/** the ground's colour with nothing built on it; `far`: seen from afar, in broad washes without the speckle */
function land(x: number, z: number, h: number, far: boolean): RGB {
  if (h < WATER_Y) { const d = -h; return d < 0.6 ? wet : d < 1.6 ? bed[0] : d < 3 ? bed[1] : d < 6 ? bed[2] : bed[3]; }
  const s = slopeAt(x + OX, z + OZ), n = noise(x * 0.25, z * 0.25, 9), wide = noise(x * 0.02, z * 0.02, 31);
  if (h > 55 && h > snowAt(x, z) + Math.max(0, s - 0.8) * 45) return far || n < 0.6 ? snow : snowB;
  if (s > 0.85 + n * 0.25 || (h > 62 && s > 0.45 + n * 0.3)) return rock[Math.floor(noise(x * 0.5, h * 1.4, 335) * 2.99)]!;
  if (h < 0.7 && s < 0.4) return h < 0.15 ? wet : n < 0.7 ? sand : shingle;
  if (h > 50) return n < 0.5 ? g.heath : g.dry;
  if (!far && woodAt(x + OX, z + OZ) > 0.55 && n < 0.55) return h > 26 ? g.needles : g.wood;
  if (far) return mix(g.a, wide > 0.6 ? g.dry : g.c, wide > 0.6 ? Math.min(1, (wide - 0.6) * 2.5) : Math.max(0, 0.5 - wide));
  return wide > 0.68 && n > 0.4 ? g.dry : n < 0.33 ? g.b : n > 0.66 ? g.c : g.a;
}
function groundColor(x: number, z: number): RGB {
  const c = siteColor(x, z); if (c && heightAt(x, z) > 0.2) return c;
  return land(x, z, heightAt(x, z), false);
}
const INNER = { soil: [hex("#6e5238"), hex("#644a33")] as RGB[], rock: [hex("#857f76")] as RGB[], sand: [hex("#b8a878")] as RGB[] };
function innerOf(x: number, z: number): readonly RGB[] { const h = heightAt(x, z); return h < 0.7 ? INNER.sand : h > 50 || slopeAt(x + OX, z + OZ) > 0.8 ? INNER.rock : INNER.soil; }

// ── the woods ──
/** the woods' grid: a tree to a cell where they are thick, so crowns meet overhead */
const CELL = 32 / 7;
type Tree = { x: number; z: number; y: number; kind: number; yaw: number; s: number };
/** the old giants stand one to a block of this many cells, deep inside the big woods */
const BLOCK = 4;
/** the cell of a block that a giant stands in, or null. It keeps to the block's inner cells, so that the ones round it, which it shades out, are the block's too */
function giantIn(bi: number, bj: number): { i: number; j: number } | null {
  const i = bi * BLOCK + 1 + Math.floor(hash(bi, bj, 951) * 2), j = bj * BLOCK + 1 + Math.floor(hash(bi, bj, 952) * 2), x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
  return hash(bi, bj, 953) < 0.85 * smooth(0.35, 0.8, oldAt(x, z)) && slopeAt(x + OX, z + OZ) < 0.6 ? { i, j } : null;
}
/** the tree in a cell of the woods' grid, if one grows there: always the same one. Which kinds grow where: GROWS (trees.ts) */
function treeAt(i: number, j: number): Tree | null {
  const r = hash(i, j, 901), x = q((i + 0.2 + 0.6 * hash(i, j, 902)) * CELL), z = q((j + 0.2 + 0.6 * hash(i, j, 903)) * CELL);
  const w = woodAt(x + OX, z + OZ), p = 0.007 + 0.95 * smooth(0.25, 0.7, w + (noise(x * 0.03, z * 0.03, 904) - 0.5) * 0.3);
  // (alders and willows along the lakes and rivers, thorn and rowan alone in the meadows, birch above the last woods: each over a little more ground than the woods)
  if (r > Math.max(p, 0.16)) return null;
  const h = heightAt(x, z);
  if (h < 0.5 || h > 70 + hash(i, j, 905) * 12 || slopeAt(x + OX, z + OZ) > 0.95) return null;
  const high = conifers(x, z, h), giant = w > 0.5 ? giantIn(Math.floor(i / BLOCK), Math.floor(j / BLOCK)) : null, old = !!giant && giant.i === i && giant.j === j;
  const by = w > 0.42 ? null : biomeAt(x, z, h), wet = by === "bank" || by === "bog" || (h < 1.8 && !high && waterAt(x, z) === "fresh");
  const thick = by === "shore" ? (h > 1.4 ? 0.1 : 0) : by === "heath" || by === "fell" ? Math.max(p, 0.12) : by === "bog" ? 0.05 : wet ? Math.max(p, 0.16) : by === "meadow" ? Math.max(p, 0.018 + 0.09 * smooth(0.6, 0.75, noise(x * 0.02, z * 0.02, 954))) : p;
  if (!old && r > thick) return null;
  if (h < 0.9 && !wet) return null;
  const stand = by === "shore" ? GROWS.shore : by === "heath" || by === "fell" ? GROWS.fell : wet ? GROWS.water : by === "meadow" && w < 0.2 ? GROWS.field : high ? GROWS.high : GROWS.low, k = hash(i, j, 906);
  // (brush at the wood's edge, and more of it under the trees; round a giant nothing else that is tall)
  const shaded = !!giant && !old && Math.max(Math.abs(giant.i - i), Math.abs(giant.j - j)) < 2, brush = !old && (shaded || k > (by === "shore" ? 0.08 : by === "heath" || by === "fell" ? 0.3 : by === "meadow" ? 0.55 : w < 0.42 ? 0.66 : 0.76));
  if (shaded && k > 0.62) return null;
  const from = old ? (high ? GROWS.old.high : GROWS.old.low) : brush ? stand.brush : giant && k < 0.08 ? (["yew"] as const) : stand.trees, name = from[Math.floor(hash(i, j, 910) * from.length)]!;
  if (siteKeeps(x, z, old ? 5 : brush ? 2.2 : 3)) return null; // (the big ones stand back from the roads, their crowns reaching over)
  return { x, z, y: h - 0.1, kind: treeNo[name], yaw: Math.floor(hash(i, j, 908) * 4) * (Math.PI / 2), s: old ? 1 : [0.85, 1, 1.18][Math.floor(hash(i, j, 909) * 3)]! };
}
/** a tree whose trunk stands within `r` of a place */
export function trunkAt(x: number, z: number, r = 0.8) {
  const i = Math.floor(x / CELL), j = Math.floor(z / CELL);
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) { const t = treeAt(a, b); if (t && !TREES[t.kind]!.low && Math.hypot(t.x - x, t.z - z) < r + (TREES[t.kind]!.old ?? 0)) return { x: t.x, z: t.z }; }
  return null;
}
/** where things lie to be found in the woods (game/beachcomb.ts): under the trees, not far off the roads, a walk from the square */
export function woodland(from = 60, to = 300): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let x = -to; x <= to; x += 7) for (let z = -to; z <= to; z += 7) {
    const px = x + (hash(x, z, 921) - 0.5) * 5, pz = z + (hash(x, z, 922) - 0.5) * 5, d = Math.hypot(px, pz), off = PATHS.dist(px, pz);
    if (d < from || d > to || off < 3 || off > 38 || woodAt(px + OX, pz + OZ) < 0.42 || slopeAt(px + OX, pz + OZ) > 0.4 || siteKeeps(px, pz, 2)) continue;
    const h = heightAt(px, pz); if (h > 1 && !trunkAt(px, pz, 2)) out.push([px, h, pz]);
  }
  return out;
}
// ── the undergrowth ──
/** its grid: at most one plant (or one clump of it) to a cell, and something small beside it */
const PATCH = 32 / 14;
type Plant = { kind: PlantName; x: number; z: number; y: number; yaw: number; s: number };
/** how readily each plant's patches lie at a place: every kind has drifts of its own, some metres across, and they overlap at the edges */
const drift = (x: number, z: number, kind: PlantName, likes: number) => smooth(0.72 - likes * 0.55, 0.86 - likes * 0.5, noise(x * 0.055, z * 0.055, 2000 + seedOf[kind]) * 0.8 + noise(x * 0.21, z * 0.21, 2100 + seedOf[kind]) * 0.2);
const seedOf = Object.fromEntries(Object.keys(PLANTS).map((n, i) => [n, i])) as Record<PlantName, number>;
/** what grows in a cell of the undergrowth's grid: always the same (undergrowth.ts `UNDER` says what each kind of country has) */
function plantsAt(i: number, j: number, out: Plant[]) {
  const r = hash(i, j, 931), x = q((i + 0.15 + 0.7 * hash(i, j, 932)) * PATCH), z = q((j + 0.15 + 0.7 * hash(i, j, 933)) * PATCH);
  if (r > 0.92) return; // (never thicker than this: the land is asked nothing for the rest)
  const h = heightAt(x, z); if (h < -1.6 || h > 80) return;
  const s = slopeAt(x + OX, z + OZ); if (s > 0.75 || siteKeeps(x, z, 1.6)) return;
  const set = (kind: PlantName, px: number, pz: number, y: number, k: number) => out.push({ kind, x: px, z: pz, y, yaw: Math.floor(hash(i, j, 935 + k) * 4) * (Math.PI / 2), s: [0.85, 1, 1.15][Math.floor(hash(i, j, 936 + k) * 3)]! });
  const biome = biomeAt(x, z, h);
  if (biome === "water") { // (reeds in the shallows, lilies further out where it is still)
    if (h > 0.08 || s > 0.5 || waterAt(x, z) !== "fresh") return;
    const reeds = noise(x * 0.06, z * 0.06, 934);
    if (h > -0.7 && r < 0.6 * smooth(0.45, 0.6, reeds)) set("cattail", x, z, q(h) - 0.04, 0);
    else if (h < -0.35 && s < 0.35 && r < 0.4 * smooth(0.5, 0.64, noise(x * 0.05, z * 0.05, 937))) set("waterlily", x, z, WATER_Y, 0);
    return;
  }
  const U = UNDER[biome]; if (!U || (biome === "shore" && h < 0.75)) return;
  const small = hash(i, j, 938);
  if (r < U.full) {
    let sum = 0; const w = U.grow.map(([n, much, likes]) => { const v = much * drift(x, z, n, likes); sum += v; return v; });
    if (r < U.full * Math.min(1, sum * 2.2)) { let p = hash(i, j, 939) * sum, n = 0; while (n < w.length - 1 && (p -= w[n]!) > 0) n++; set(U.grow[n]![0], x, z, q(h) - 0.04, 0); }
  }
  if (U.also) { let p = small; for (const [n, often] of U.also) if ((p -= often) < 0) { const px = q(x + (hash(i, j, 940) - 0.5) * 1.6), pz = q(z + (hash(i, j, 941) - 0.5) * 1.6), y = heightAt(px, pz); if (y > 0.8 && !siteKeeps(px, pz, 1.2)) set(n, px, pz, q(y) - 0.02, 20); break; } }
}
// ── the rocks ──
/** a rock up in the hills (diggings.ts breaks stone, flint and ore out of them); `ore`: there is iron in it */
export type Rock = { x: number; z: number; y: number; yaw: number; ore: boolean };
/** the rock in a cell of the 2 m grid, if one stands there: always the same one */
function rockIn(x: number, z: number, r = hash(x, z, 352)): Rock | null {
  if (r >= 0.0016 || siteKeeps(x, z, 5)) return null;
  const h = heightAt(x, z); if (h <= 9) return null;
  return { x, z, y: q(h - 0.3), yaw: Math.floor(r * 2400) * (Math.PI / 2), ore: r < 0.00055 };
}
/** the rocks within `r` of a place */
export function rocksBy(x: number, z: number, r: number): Rock[] {
  const out: Rock[] = [], odd = (v: number) => Math.floor(v / 2) * 2 + 1;
  for (let a = odd(x - r); a <= x + r; a += 2) for (let b = odd(z - r); b <= z + r; b += 2) { const k = Math.hypot(a - x, b - z) <= r ? rockIn(a, b) : null; if (k) out.push(k); }
  return out;
}
/** the wild animals' view of the land (wildlife.ts) */
export const WILD = {
  heightAt, trunk: trunkAt, steep: (x: number, z: number) => slopeAt(x + OX, z + OZ), wood: (x: number, z: number) => woodAt(x + OX, z + OZ),
  town: (x: number, z: number) => inTown(x, z),
};
function* trees(x0: number, z0: number, size: number) {
  for (let j = Math.floor(z0 / CELL) - 1; j <= Math.ceil((z0 + size) / CELL); j++) for (let i = Math.floor(x0 / CELL) - 1; i <= Math.ceil((x0 + size) / CELL); i++) {
    const t = treeAt(i, j);
    if (t && t.x >= x0 && t.x < x0 + size && t.z >= z0 && t.z < z0 + size) yield t;
  }
}
const canopy = hex("#3f6d34"), canopyPine = hex("#28492f");
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function farColor(x: number, z: number, h: number, step: number): RGB {
  if (step < 10 && h > 0.2) { const c = siteColor(x, z, step * 0.35); if (c) return c; }
  const c = land(x, z, h, true);
  if (h < 0.9 || h > 78 || step < 6) return c;
  const w = smooth(0.25, 0.7, woodAt(x + OX, z + OZ)) * (step > 10 ? 0.95 : 0.6) * (1 - smooth(68, 80, h));
  return w < 0.02 ? c : mix(c, conifers(x, z, h) ? canopyPine : canopy, w * (0.8 + 0.2 * noise(x * 0.05, z * 0.05, 55)));
}

/** the land close to, for the map (game/helm.ts `SeaChart.close`): the light from the north-west, as on the map's broad picture */
export const MAPPED = {
  ground(x: number, z: number, step: number): RGB | null {
    const h = heightAt(x, z); if (h <= 0.05) return null;
    const c = step > 2 ? farColor(x, z, h, step) : groundColor(x, z), d = Math.max(4, step), k = Math.max(0.6, Math.min(1.35, 1 + ((natural(x + d, z + d) - natural(x - d, z - d)) / d) * 0.224));
    return [c[0] * k, c[1] * k, c[2] * k];
  },
  built: () => farThings(-HALF, -HALF, 2 * HALF, heightAt),
  trees: (x0: number, z0: number, size: number) => [...trees(x0, z0, size)].map((t) => ({ x: t.x, z: t.z, r: (TREES[t.kind]!.low ? 0.8 : TREES[t.kind]!.old ? 4.5 : 1.9) * t.s, dark: !!TREES[t.kind]!.fir })),
};

// ── the grass ──
/**
 * What grows on the open ground (farm/grass.ts): grass over all that is green, knee high in drifts over the meadows, with
 * the flowers thickest there; thin under the trees and on the heath; kept short in the towns and along the roads.
 */
function grassAt(x: number, z: number): { thick: number; tall: number; bloom: number; y: number } | null {
  const h = sited(x, z, natural(x, z)), y = h;
  if (h < 0.8 || h > 78) return null;
  const own = siteColor(x, z); // (a town's own ground: grass only where that is green, worn short)
  if (own) return own[1] > own[0] * 1.04 && own[1] > own[2] * 1.3 ? { thick: 0.75, tall: 0.11, bloom: 0.01, y } : null;
  const s = slopeAt(x + OX, z + OZ), c = land(x, z, q(h), false);
  if (c === snow || c === snowB || c === sand || c === shingle || c === wet || rock.includes(c as (typeof rock)[number])) return null;
  const shore = Math.min(1, (h - 0.7) * 1.4), steep = 1 - smooth(0.4, 0.95, s) * 0.5;
  if (siteKeeps(x, z, 0.3)) return { thick: 0.9 * shore, tall: 0.13, bloom: 0.02, y };
  const w = woodAt(x + OX, z + OZ), drift = smooth(0.48, 0.7, noise(x * 0.07, z * 0.07, 351)), verge = siteKeeps(x, z, 1.7) ? 0.55 : 1;
  if (c === g.needles) return { thick: 0.16, tall: 0.18, bloom: 0, y };
  const shade = 1 - 0.55 * smooth(0.45, 0.7, w), high = 1 - 0.55 * smooth(35, 60, h);
  return { thick: shore * steep * (0.35 + 0.65 * shade) * (c === g.heath ? 0.7 : 1), tall: verge * high * shade * (0.23 + 0.32 * drift + 0.08 * noise(x * 0.4, z * 0.4, 355)),
    bloom: shade * shade * high * (0.02 + 0.4 * drift * smooth(0.35, 0.6, noise(x * 0.16, z * 0.16, 356))), y };
}

// ── what stands in a tile ──
let wild: { trees: Kind[]; plants: Map<string, Kind>; rock: Kind } | null = null;
/** the models every tile shares */
const models = () => (wild ??= {
  trees: packed(smoothKinds(TREES.map((t, i) => ({ name: treeName(i), parts: t.parts(), at: [] })))),
  plants: new Map(Object.entries(PLANTS).map(([n, p]) => [n, packed(smoothKinds([{ name: p.name, parts: p.parts(), at: [] }]))[0]!])),
  rock: packed(smoothKinds([{ name: "outcrop", parts: outcrop(97), at: [] }]))[0]!,
});
function wildKinds(x0: number, z0: number): Kind[] {
  const m = models(), out: Kind[] = [], by: Placement[][] = m.trees.map(() => []);
  for (const t of trees(x0, z0, TILE)) by[t.kind]!.push({ x: t.x, y: q(t.y), z: t.z, yaw: t.yaw, scale: t.s });
  by.forEach((at, i) => { if (at.length) out.push({ ...m.trees[i]!, at }); });
  // what grows under and between them
  const low = new Map<string, Placement[]>(), grown: Plant[] = [], n = Math.round(TILE / PATCH), i0 = Math.round(x0 / PATCH), j0 = Math.round(z0 / PATCH);
  for (let j = j0; j < j0 + n; j++) for (let i = i0; i < i0 + n; i++) { plantsAt(i, j, grown); }
  for (const p of grown) { let l = low.get(p.kind); if (!l) low.set(p.kind, (l = [])); l.push({ x: p.x, y: p.y, z: p.z, yaw: p.yaw, scale: p.s }); }
  for (const [k, at] of low) out.push({ ...m.plants.get(k)!, at });
  // a rock here and there up the hills
  const rocks: Placement[] = [];
  for (let x = x0 + 1; x < x0 + TILE; x += 2) for (let z = z0 + 1; z < z0 + TILE; z += 2) {
    const k = rockIn(x, z); if (k) rocks.push({ x, y: k.y, z, yaw: k.yaw });
  }
  if (rocks.length) out.push({ ...m.rock, at: rocks });
  return out;
}

/** the realm; `phone`: a smaller ring of loaded tiles */
export function realmScene(phone: boolean): Scene {
  /** what stands in each tile: a kind, and where */
  let town: Map<string, { k: Kind; at: Placement[] }[]> | null = null, all: Kind[] = [];
  const scene: Scene = {
    name: "realm", label: "The Realm",
    half: HALF, ymin: -14, ymax: 160, waterY: WATER_Y, floor: GRID, aoCell: 0.4, haze: 0.085, view: phone ? 1900 : 2600, thirdPerson: true, topples: true,
    heightAt, groundColor, innerOf, grass: grassAt,
    kinds: () => smoothKinds(siteKinds(heightAt)),
    sea: { floorY: -11, floor: bed[3], wade: 1.15, clear: 6 },
    sway: { stalk: () => [...SWAY.stalk(), ...STALKS], leaf: () => [...SWAY.leaf(), ...LEAVES, ...FOLIAGE], year: () => [...TREE_YEAR, ...UNDER_YEAR] },
    spawn: { x: -11.4, y: 5.2, z: 0.6, yaw: -Math.PI / 2, pitch: -0.04 },
    orbit: { yaw: 0.6, pitch: 0.6, dist: 150, tx: 0, tz: 10 },
    stream: {
      tile: TILE, ring: phone ? 2 : 3,
      /** what the scene sets out (the town, and the game's garden and kitchen: `this.kinds`), sorted by tile once, and the wild things */
      kindsAt(tx, tz) {
        if (!town) {
          town = new Map();
          for (const k of (all = packed(scene.kinds()))) for (const p of k.at) {
            const key = `${Math.floor((p.x + HALF) / TILE)}:${Math.floor((p.z + HALF) / TILE)}`;
            let l = town.get(key); if (!l) town.set(key, (l = []));
            let e = l.find((o) => o.k === k); if (!e) l.push((e = { k, at: [] }));
            e.at.push(p);
          }
        }
        return [...(town.get(`${tx}:${tz}`) ?? []).map(({ k, at }) => ({ name: k.name, parts: k.parts, at })), ...wildKinds(tx * TILE - HALF, tz * TILE - HALF)];
      },
      /** the nearest building not made yet, made now, so that a town is ready before you ride into it */
      ahead(x, z) {
        const far = (k: Kind) => Math.min(...k.at.map((p) => Math.hypot(p.x - x, p.z - z)));
        let best: Kind | null = null, bd = Infinity;
        for (const k of all) if (k.later?.()) { const d = far(k); if (d < bd) { bd = d; best = k; } }
        return !!best?.parts;
      },
      farColor,
      farTrees(x0, z0, size, thin) {
        const out: number[] = [];
        // (further off, fewer still: they are tall and stand close, so half as many close the same wood)
        const every = thin > 1 ? thin * 2 : 1; let n = 0;
        for (const t of trees(x0, z0, size)) { const k = TREES[t.kind]!; if (!k.low && (k.old || n++ % every === 0)) out.push(t.x, t.y, t.z, k.tall * t.s * (k.fir ? -1 : 1)); }
        return out;
      },
      farThings: (x0, z0, size) => farThings(x0, z0, size, heightAt),
      twigColor: FAR.twig,
      treeColor: (x, z, conifer, far) => (conifer ? FAR.fir : far ? FAR.wood : FAR.broad)[Math.floor(hash(x, z, 911) * 3)]!,
    },
  };
  return scene;
}
void rect;
