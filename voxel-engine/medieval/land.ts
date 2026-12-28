/**
 * The realm as a scene (farm/scene.ts) too big to build at once: 8 km by 6 km of land whose heights come from the
 * terrain model (realm.ts), and the towns set on it (towns.ts). The world loads 32 m tiles round you and lets them go
 * behind you; past them the same land is drawn as a coarse mesh, forests and snow included.
 *
 * (0, 0) is the middle of the town's square; x runs east, z south, up is metres over the lake (which lies level with
 * the sea).
 */
import { gives } from "./forage";
import { hex, noise, smoothKinds, SWAY, packed, type Kind } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import type { Placement } from "../voxelcore";
import { LEAVES } from "../island/plants";
import { WATER_Y, hash, rect, smooth, type RGB } from "../island/chain/kit";
import type { Water } from "../game/catches";
import { broadAt, detailAt, dropAt, farAt, farSlope, flowAt, keepCalm, seaAt, slopeAt, woodAt } from "./realm";
import { ROCKS, type RockKind } from "./rocks";
import { farThings } from "./afar";
import { biomeAt, conifers, oldAt, sandAt, snowLine, wetAt } from "./biomes";
import { DEN, ironAt } from "./ironwood";
import { denKinds } from "./den";
import { FAR, FOLIAGE, GROWS, TREES, TREE_YEAR, treeName, treeNo } from "./trees";
import { PLANTS, STALKS, UNDER, UNDER_YEAR, type PlantName } from "./undergrowth";
import { PATHS } from "./town";
import { SITES, inTown, levelled, levelSites, siteColor, siteKeeps, siteKinds, sited } from "./towns";

/** where the town's square is on the map */
const OX = 2100, OZ = 160;
/** half the world's width: whole tiles, and whole patches of the far land */
export const HALF = 6144;
const TILE = 32, GRID = 0.2;
const q = (h: number) => Math.round(h / GRID) * GRID;

const natural = (x: number, z: number) => { const b = broadAt(x + OX, z + OZ); return b + detailAt(x + OX, z + OZ, b); };
/** the ground the towns, the roads and the places still to be built stand on stays as it lies (realm.ts `keepCalm`): cliffs, dunes and bogs keep off it */
function keepPlaces() {
  for (const l of PATHS.lines) for (let i = 1; i < l.pts.length; i++) { const a = l.pts[i - 1]!, b = l.pts[i]!; keepCalm(a[0] + OX, a[1] + OZ, b[0] + OX, b[1] + OZ, 22, 60); }
  for (const { bounds: b, wild } of SITES) if (!wild) { const x = (b.x0 + b.x1) / 2, z = (b.z0 + b.z1) / 2, w = (b.x1 - b.x0) / 2; keepCalm(x - w + OX, z + OZ, x + w + OX, z + OZ, (b.z1 - b.z0) / 2 + 40, 110); }
  keepCalm(DEN.x + OX, DEN.z + OZ, DEN.x + OX, DEN.z + OZ, 26, 30);
  for (const [x, z] of [[-1530, -330], [-620, -740], [240, -1210]] as const) keepCalm(x + OX, z + OZ, x + OX, z + OZ, 130, 80); // (the barrows, the Ash and the elves' grove)
}
/** level the towns' ground (once the map is unpacked) */
export const makeLand = () => { keepPlaces(); levelSites((x, z) => Math.max(0.5, natural(x, z))); };

let lx = NaN, lz = NaN, lh = 0;
export function heightAt(x: number, z: number) {
  if (x === lx && z === lz) return lh;
  const h = sited(x, z, natural(x, z));
  lx = x; lz = z; lh = q(h);
  return lh;
}

/** whether water at a place is the sea's, or a lake's or a river's: other fish live in each */
export const waterAt = (x: number, z: number): Water => (seaAt(x + OX, z + OZ) ? "sea" : "fresh");

/** for the water's edge (farm/viewer.ts): how high the ground is, whether its water is the sea's, and which way a river runs there */
function shoreAt(x: number, z: number) { const h = sited(x, z, natural(x, z)), [fx, fz] = h < 0.6 ? flowAt(x + OX, z + OZ) : [0, 0]; return { h, sea: h < 1 && seaAt(x + OX, z + OZ) && !(h > -1.2 && wetAt(x, z, 0.4) > 0.3), fx, fz }; }

// ── colours ──
// (the ground keeps its colours in steps of 0x11, farm-scene.ts STEPS: anything between is rounded, and a warm grey may come out pink)
const hexes = (...l: string[]) => l.map((c) => hex(c));
const g = { a: hex("#74a04a"), b: hex("#679342"), c: hex("#84ad55"), dry: hex("#a3a85f"), wood: hex("#5a7a3c"), needles: hex("#6a5a3c"), heath: hex("#8a9258"),
  litter: hex("#776644"), moss: hex("#557733"), mossB: hex("#668844"), ling: hex("#887766"), lingB: hex("#777744"), fell: hex("#889966"), fellB: hex("#aa9977"), dune: hex("#99aa66"),
  iron: hexes("#443322", "#554433", "#334433", "#664433", "#445533") }; // (Ironwood: black mould, moss, and rust)
const snow = hex("#eef2f6"), snowB = hex("#dfe6ee"), ice = hex("#cfdcea");
const bed = [hex("#a89a70"), hex("#7c8a68"), hex("#4f6f66"), hex("#36565a")] as const;
/** each country's sand: dry, a darker drift of it, wet, shells and shingle; and its bed under the first of the water */
const SAND = {
  gold: { dry: hexes("#ddcc99", "#ccbb88"), wet: hex("#bbaa77"), shingle: hex("#bbaa99"), bed: hexes("#aa9977", "#778866") },
  black: { dry: hexes("#444444", "#333333"), wet: hex("#222222"), shingle: hex("#666666"), bed: hexes("#333333", "#334444") },
  white: { dry: hexes("#ffeedd", "#eeddcc"), wet: hex("#ccbb99"), shingle: hex("#ddccbb"), bed: hexes("#eeddbb", "#bbccaa") },
} as const;
/** each country's rock, in beds from the bottom up */
const ROCK = {
  gold: hexes("#888888", "#777777", "#999999", "#998877", "#888888", "#aaaaaa", "#777777"),
  black: hexes("#444444", "#555555", "#333333", "#444444"),
  white: hexes("#ddccbb", "#ccbbaa", "#eeddcc", "#ccbb99", "#ddccbb", "#eeddcc"),
} as const;
const BANK = hexes("#776644", "#665544"), PEBBLES = hexes("#888888", "#999999", "#777777", "#998877"), PEAT = hexes("#443322", "#554433"), BOG = hexes("#889944", "#778844", "#998844", "#885544"), POOL = hex("#332222");
/** ground on which no grass grows */
const BARE = new Set<RGB>([snow, snowB, ice, POOL, ...PEAT, ...BANK, ...PEBBLES, g.fellB, ...Object.values(SAND).flatMap((s) => [...s.dry, s.wet, s.shingle]), ...Object.values(ROCK).flat()]);
const pick = <T>(l: readonly T[], k: number) => l[Math.max(0, Math.min(l.length - 1, Math.floor(k * l.length)))]!;
/** the rock at a place: beds that dip a little across the country, or basalt's columns, which run up and down */
function rockColor(x: number, z: number, h: number, of: "black" | "gold" | "white"): RGB {
  const l = ROCK[of]; if (of === "black") return pick(l, noise(x * 0.75, z * 0.75, 335));
  const v = (h + x * 0.03 - z * 0.02 + noise(x * 0.06, z * 0.06, 336) * 4) / 1.3, k = Math.floor(v); return l[(((k * 5) % l.length) + l.length) % l.length]!;
}
/** the ground's colour with nothing built on it; `far`: seen from afar, in broad washes without the speckle */
function land(x: number, z: number, h: number, far: boolean): RGB {
  if (h < WATER_Y) {
    const d = -h; if (d >= 3) return d < 6 ? bed[2] : bed[3];
    const X = x + OX, Z = z + OZ; if (d < 1.6 && wetAt(x, z, 0.4) > 0.3) return POOL;
    if (!seaAt(X, Z)) return d < 1 ? pick(PEBBLES, noise(x * 1.7, z * 1.7, 337)) : d < 1.6 ? bed[0] : bed[1];
    const s = SAND[sandAt(x, z)]; return d < 0.5 ? s.wet : d < 1.6 ? s.bed[0]! : s.bed[1]!;
  }
  const X = x + OX, Z = z + OZ, s = far ? farSlope(X, Z) : slopeAt(X, Z), n = noise(x * 0.25, z * 0.25, 9), wide = noise(x * 0.02, z * 0.02, 31), fine = far ? 0.5 : noise(x * 1.1, z * 1.1, 338);
  // snow keeps to the ledges: what is steep stays bare
  if (h > 55 && h > snowLine(x, z) + Math.max(0, s - 0.8) * 45) return s > 0.9 && fine > 0.5 ? ice : far || n < 0.6 ? snow : snowB;
  const steep = s > 0.85 + n * 0.25;
  if (steep || (h > 62 && s > 0.45 + n * 0.3)) {
    if (h < 1.1 && s < 1.6 && flowAt(X, Z).some((v) => v)) return BANK[n < 0.5 ? 0 : 1]!; // (a cut bank is earth)
    return rockColor(x, z, h, h < 32 ? sandAt(x, z) : "gold");
  }
  if (h < 7) {
    const w = wetAt(x, z, h); if (w > 0.35 + fine * 0.2) return h < 0.16 || (h < 0.32 && fine < 0.4) ? PEAT[fine < 0.5 ? 0 : 1]! : pick(BOG, noise(x * 0.13, z * 0.13, 339) * 0.8 + fine * 0.25 - 0.05);
    if (h < 2.4 && s < 0.42) {
      if (seaAt(X, Z)) {
        const S = SAND[sandAt(x, z)], top = 0.95 + (noise(x * 0.09, z * 0.09, 340) - 0.5) * 0.9;
        if (h < 0.14) return S.wet;
        if (h < top) return fine > 0.8 && h < 0.5 ? S.shingle : S.dry[n < 0.62 ? 0 : 1]!;
        if (h < top + 0.8) return fine < 0.35 + (top + 0.8 - h) * 0.3 ? S.dry[0]! : g.dune; // (marram grass in the dunes)
      } else if (h < 0.55 + (n - 0.5) * 0.5) return s < 0.2 || h < 0.12 + (wide - 0.35) * 0.9 || fine > 0.72 ? pick(PEBBLES, noise(x * 1.7, z * 1.7, 337)) : BANK[n < 0.5 ? 0 : 1]!; // (gravel, with earth above it)
    }
  }
  if (h > 66 || (h > 50 && s > 0.3)) return n < 0.34 ? rockColor(x, z, h, "gold") : wide > 0.5 ? g.fell : n < 0.6 ? g.fellB : g.fell;
  if (h > 24 && s < 0.24) { const w = wetAt(x, z, h, s); if (w > 0.4 + fine * 0.2) return fine < 0.3 ? PEAT[0]! : pick(BOG, noise(x * 0.13, z * 0.13, 339)); }
  const iron = ironAt(x, z); if (iron > 0.25 + fine * 0.5) return far ? mix(g.iron[1]!, g.iron[2]!, wide) : n < 0.3 ? g.iron[2]! : n < 0.55 ? g.iron[0]! : n < 0.72 ? g.iron[1]! : wide > 0.5 ? g.iron[3]! : g.iron[4]!;
  const wood = woodAt(X, Z);
  if (h > 38 && wood < 0.5) return n < 0.36 ? g.ling : n < 0.6 ? g.lingB : wide > 0.55 ? g.dry : g.heath;
  if (!far && wood > 0.5 && n < 0.62) {
    if (oldAt(x, z) > 0.5) return n < 0.3 ? g.moss : n < 0.5 ? g.mossB : g.litter;
    return conifers(x, z, h) ? (n < 0.5 ? g.needles : g.moss) : n < 0.28 ? g.litter : g.wood;
  }
  if (far) return mix(g.a, wide > 0.6 ? g.dry : g.c, wide > 0.6 ? Math.min(1, (wide - 0.6) * 2.5) : Math.max(0, 0.5 - wide));
  return wide > 0.68 && n > 0.4 ? g.dry : n < 0.33 ? g.b : n > 0.66 ? g.c : g.a;
}
function groundColor(x: number, z: number): RGB {
  const c = siteColor(x, z); if (c && heightAt(x, z) > 0.2) return c;
  return land(x, z, heightAt(x, z), false);
}
const INNER = { soil: hexes("#6e5238", "#644a33"), peat: hexes("#443322"), gold: ROCK.gold, black: ROCK.black.slice(0, 1), white: ROCK.white,
  sand: { gold: hexes("#bbaa77"), black: hexes("#333333"), white: hexes("#ddccaa") } };
function innerOf(x: number, z: number): readonly RGB[] {
  const h = heightAt(x, z); if (h < 0.7) return seaAt(x + OX, z + OZ) ? INNER.sand[sandAt(x, z)] : wetAt(x, z, Math.max(h, 0)) > 0.4 ? INNER.peat : INNER.soil;
  const s = slopeAt(x + OX, z + OZ);
  return h > 50 ? INNER.gold : s > 0.8 || (s > 0.3 && dropAt(x + OX, z + OZ, h) > 1.5) ? (h < 32 ? INNER[sandAt(x, z)] : INNER.gold) : INNER.soil;
}

// ── the woods ──
/** the woods' grid: a tree to a cell where they are thick, so crowns meet overhead */
const CELL = 32 / 7;
type Tree = { x: number; z: number; y: number; kind: number; yaw: number; s: number };
/** the old giants stand one to a block of this many cells, deep inside the big woods */
const BLOCK = 4;
/** the cell of a block that a giant stands in, or null. It keeps to the block's inner cells, so that the ones round it, which it shades out, are the block's too */
function giantIn(bi: number, bj: number): { i: number; j: number } | null {
  const i = bi * BLOCK + 1 + Math.floor(hash(bi, bj, 951) * 2), j = bj * BLOCK + 1 + Math.floor(hash(bi, bj, 952) * 2), x = (i + 0.5) * CELL, z = (j + 0.5) * CELL;
  return hash(bi, bj, 953) < 0.85 * smooth(0.35, 0.8, oldAt(x, z)) && farSlope(x + OX, z + OZ) < 0.6 ? { i, j } : null;
}
/** the tree in a cell of the woods' grid, if one grows there: always the same one. Which kinds grow where: GROWS (trees.ts) */
function treeAt(i: number, j: number): Tree | null {
  const r = hash(i, j, 901), x = q((i + 0.2 + 0.6 * hash(i, j, 902)) * CELL), z = q((j + 0.2 + 0.6 * hash(i, j, 903)) * CELL);
  const w = woodAt(x + OX, z + OZ), p = 0.007 + 0.95 * smooth(0.25, 0.7, w + (noise(x * 0.03, z * 0.03, 904) - 0.5) * 0.3);
  // (alders and willows along the lakes and rivers, thorn and rowan alone in the meadows, birch above the last woods: each over a little more ground than the woods)
  if (r > Math.max(p, 0.16)) return null;
  const h = heightAt(x, z);
  if (h < 0.5 || h > 70 + hash(i, j, 905) * 12 || farSlope(x + OX, z + OZ) > 0.95) return null;
  const iron = ironAt(x, z) > 0.32 + hash(i, j, 912) * 0.36 && h > 1.4, high = iron || conifers(x, z, h), giant = w > 0.5 ? giantIn(Math.floor(i / BLOCK), Math.floor(j / BLOCK)) : null, old = !!giant && giant.i === i && giant.j === j;
  const by = w > 0.42 || iron ? null : biomeAt(x, z, h), wet = by === "bank" || by === "bog" || (h < 1.8 && !high && waterAt(x, z) === "fresh");
  const thick = by === "shore" ? (h > 1.4 ? 0.1 : 0) : by === "heath" || by === "fell" ? Math.max(p, 0.12) : by === "bog" ? 0.05 : wet ? Math.max(p, 0.16) : by === "meadow" ? Math.max(p, 0.018 + 0.09 * smooth(0.6, 0.75, noise(x * 0.02, z * 0.02, 954))) : p;
  if (!old && r > thick) return null;
  if (h < 0.9 && !wet) return null;
  if (!by && h < 2 && seaAt(x + OX, z + OZ)) return null; // (a wood that comes down to the sea stops at the sand)
  const stand = iron ? GROWS.iron : by === "shore" ? GROWS.shore : by === "heath" || by === "fell" ? GROWS.fell : wet ? GROWS.water : by === "meadow" && w < 0.2 ? GROWS.field : high ? GROWS.high : GROWS.low, k = hash(i, j, 906);
  // (brush at the wood's edge, and more of it under the trees; round a giant nothing else that is tall)
  const shaded = !!giant && !old && Math.max(Math.abs(giant.i - i), Math.abs(giant.j - j)) < 2, brush = !old && (shaded || k > (by === "shore" ? 0 : by === "heath" || by === "fell" ? 0.3 : by === "meadow" ? 0.55 : w < 0.42 ? 0.66 : 0.76));
  if (shaded && k > 0.62) return null;
  const from = old ? (iron ? GROWS.old.iron : high ? GROWS.old.high : GROWS.old.low) : brush ? stand.brush : giant && !iron && k < 0.08 ? (["yew"] as const) : stand.trees, name = from[Math.floor(hash(i, j, 910) * from.length)]!;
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
export type Plant = { kind: PlantName; x: number; z: number; y: number; yaw: number; s: number };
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
/** the low plants within `r` of a place, as the land grows them (what has been cut or eaten since is not known here) */
export function plantsBy(x: number, z: number, r: number): Plant[] {
  const all: Plant[] = [], c = (v: number) => Math.floor(v / PATCH);
  for (let j = c(z - r) - 1; j <= c(z + r) + 1; j++) for (let i = c(x - r) - 1; i <= c(x + r) + 1; i++) plantsAt(i, j, all);
  return all.filter((p) => Math.hypot(p.x - x, p.z - z) <= r);
}
// ── the rocks ──
/** a rock (rocks.ts); diggings.ts breaks stone, flint and ore out of it. `ore`: there is iron in it */
export type Rock = { x: number; z: number; y: number; yaw: number; ore: boolean; kind: RockKind };
/** the rock in a cell of the 2 m grid up in the hills, if one stands there: always the same one */
function rockIn(x: number, z: number, r = hash(x, z, 352)): Rock | null {
  if (r >= 0.0016 || siteKeeps(x, z, 5)) return null;
  const h = heightAt(x, z); if (h <= 9) return null;
  return { x, z, y: q(h - 0.3), yaw: Math.floor(r * 2400) * (Math.PI / 2), ore: r < 0.00055, kind: "tor" };
}
/** the grid of the other rocks: along the shores, in the rivers, at the foot of cliffs and up on the fells */
const STONES = 32 / 6;
/** the rock in a cell of it, if one lies there */
function stoneIn(i: number, j: number): Rock | null {
  const r = hash(i, j, 361); if (r > 0.42) return null; // (never thicker than this)
  const x = q((i + 0.15 + 0.7 * hash(i, j, 362)) * STONES), z = q((j + 0.15 + 0.7 * hash(i, j, 363)) * STONES), h = heightAt(x, z);
  if (h < -2.4 || siteKeeps(x, z, 4)) return null;
  const X = x + OX, Z = z + OZ, k = hash(i, j, 364), n = noise(x * 0.03, z * 0.03, 365), s = farSlope(X, Z); let kind: RockKind | null = null;
  if (h < 1.6) {
    const near = (d: number) => Math.max(farSlope(X + d, Z), farSlope(X - d, Z), farSlope(X, Z + d), farSlope(X, Z - d));
    if (seaAt(X, Z)) {
      const cliff = near(9) > 0.9, of = sandAt(x, z);
      if (cliff && h < -0.7 && r < 0.05) kind = of === "black" ? "basaltStack" : of === "white" ? "limeStack" : "stack";
      else if (r < (cliff ? 0.34 : 0.05 * smooth(0.5, 0.7, n)) && h > -1.3) kind = of === "black" ? (k < 0.45 ? "causeway" : k < 0.8 ? "basalt" : "cobbles") : of === "white" ? (k < 0.75 ? "lime" : "cobbles") : k < 0.4 ? "boulder" : k < 0.7 ? "flat" : "cobbles";
    } else {
      if (h > -0.9 && wetAt(x, z, Math.max(0, h)) > 0.2) return null;
      const run = flowAt(X, Z), river = Math.hypot(run[0], run[1]) > 0 || near(7) > 0.1; // (rivers are kept open for the boats: only their edges have stones)
      if (river && h > -0.55 && h < 0.7 && r < 0.12 + 0.3 * smooth(0.45, 0.65, n)) kind = k < 0.6 ? "cobbles" : k < 0.85 ? "boulder" : "flat";
    }
  } else if (s < 1.1) {
    const foot = h < 60 && r < 0.3 && Math.max(farSlope(X + 7, Z), farSlope(X - 7, Z), farSlope(X, Z + 7), farSlope(X, Z - 7)) > 1.15;
    if (foot) kind = h < 30 && sandAt(x, z) === "white" ? "lime" : h < 30 && sandAt(x, z) === "black" ? "basalt" : k < 0.6 ? "scree" : "boulder";
    else if (h > 44 && h < 100) { if (r < 0.03 + 0.2 * smooth(0.5, 0.7, n)) kind = k < 0.5 ? "scree" : k < 0.72 ? "boulder" : k < 0.9 ? "flat" : "crag"; }
    else if (r < 0.012 && woodAt(X, Z) > 0.4) kind = k < 0.6 ? "boulder" : "flat"; // (a mossy one here and there in the woods)
  }
  return kind && !trunkAt(x, z, 2.2) ? { x, z, y: q(h) - 0.08, yaw: Math.floor(k * 97) * (Math.PI / 2), ore: false, kind } : null;
}
/** every rock in a square of the land */
function* rocks(x0: number, z0: number, size: number): Generator<Rock> {
  const odd = (v: number) => Math.floor(v / 2) * 2 + 1, c = (v: number) => Math.floor(v / STONES), inside = (k: Rock) => k.x >= x0 && k.x < x0 + size && k.z >= z0 && k.z < z0 + size;
  for (let a = odd(x0); a < x0 + size; a += 2) for (let b = odd(z0); b < z0 + size; b += 2) { const k = rockIn(a, b); if (k && inside(k)) yield k; }
  for (let j = c(z0); j <= c(z0 + size); j++) for (let i = c(x0); i <= c(x0 + size); i++) { const k = stoneIn(i, j); if (k && inside(k)) yield k; }
}
/** the rocks within `r` of a place */
export const rocksBy = (x: number, z: number, r: number): Rock[] => [...rocks(x - r, z - r, 2 * r)].filter((k) => Math.hypot(k.x - x, k.z - z) <= r);
/** the wild animals' view of the land (wildlife.ts) */
export const WILD = {
  heightAt, trunk: trunkAt, steep: (x: number, z: number) => (levelled(x, z) ? 0 : slopeAt(x + OX, z + OZ)), wood: (x: number, z: number) => woodAt(x + OX, z + OZ),
  town: (x: number, z: number) => inTown(x, z), iron: ironAt,
  salt: (x: number, z: number) => seaAt(x + OX, z + OZ), biome: (x: number, z: number) => biomeAt(x, z, heightAt(x, z)), plants: plantsBy, turf: (x: number, z: number) => grassAt(x, z)?.thick ?? 0,
};
function* trees(x0: number, z0: number, size: number) {
  for (let j = Math.floor(z0 / CELL) - 1; j <= Math.ceil((z0 + size) / CELL); j++) for (let i = Math.floor(x0 / CELL) - 1; i <= Math.ceil((x0 + size) / CELL); i++) {
    const t = treeAt(i, j);
    if (t && t.x >= x0 && t.x < x0 + size && t.z >= z0 && t.z < z0 + size) yield t;
  }
}
const canopy = hex("#3f6d34"), canopyPine = hex("#28492f"), canopyIron = hex("#1b2f33");
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
function farColor(x: number, z: number, h: number, step: number): RGB {
  if (step < 10 && h > 0.2) { const c = siteColor(x, z, step * 0.35); if (c) return c; }
  const c = land(x, z, h, true);
  if (h < 0.9 || h > 78 || step < 6) return c;
  const w = smooth(0.25, 0.7, woodAt(x + OX, z + OZ)) * (step > 10 ? 0.95 : 0.6) * (1 - smooth(68, 80, h));
  return w < 0.02 ? c : mix(c, ironAt(x, z) > 0.5 ? canopyIron : conifers(x, z, h) ? canopyPine : canopy, w * (0.8 + 0.2 * noise(x * 0.05, z * 0.05, 55)));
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
  if (BARE.has(c)) return null;
  const shore = Math.min(1, (h - 0.7) * 1.4), steep = 1 - smooth(0.4, 0.95, s) * 0.5;
  if (siteKeeps(x, z, 0.3)) return { thick: 0.9 * shore, tall: 0.13, bloom: 0.02, y };
  const w = woodAt(x + OX, z + OZ), drift = smooth(0.48, 0.7, noise(x * 0.07, z * 0.07, 351)), verge = siteKeeps(x, z, 1.7) ? 0.55 : 1;
  if (g.iron.includes(c)) return { thick: c === g.iron[4] ? 0.45 : 0.08, tall: 0.17, bloom: 0, y };
  if (c === g.needles) return { thick: 0.16, tall: 0.18, bloom: 0, y };
  const shade = 1 - 0.55 * smooth(0.45, 0.7, w), high = 1 - 0.55 * smooth(35, 60, h);
  return { thick: shore * steep * (0.35 + 0.65 * shade) * (c === g.heath ? 0.7 : 1), tall: verge * high * shade * (0.23 + 0.32 * drift + 0.08 * noise(x * 0.4, z * 0.4, 355)),
    bloom: shade * shade * high * (0.02 + 0.4 * drift * smooth(0.35, 0.6, noise(x * 0.16, z * 0.16, 356))), y };
}

// ── what stands in a tile ──
let wild: { trees: Kind[]; plants: Map<string, Kind>; rocks: Map<RockKind, Kind> } | null = null;
/** the models every tile shares */
const models = () => (wild ??= {
  trees: packed(smoothKinds(TREES.map((t, i) => ({ name: treeName(i), parts: t.parts(), at: [] })))),
  plants: new Map(Object.entries(PLANTS).map(([n, p]) => [n, packed(smoothKinds([{ name: p.name, parts: p.parts(), at: [] }]))[0]!])),
  rocks: new Map((Object.keys(ROCKS) as RockKind[]).map((n) => [n, packed(smoothKinds([{ name: `rock-${n}`, parts: ROCKS[n].parts(), at: [] }]))[0]!])),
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
  // the rocks
  const stones = new Map<RockKind, Placement[]>();
  for (const k of rocks(x0, z0, TILE)) { let l = stones.get(k.kind); if (!l) stones.set(k.kind, (l = [])); l.push({ x: k.x, y: k.y, z: k.z, yaw: k.yaw }); }
  for (const [k, at] of stones) out.push({ ...m.rocks.get(k)!, at });
  return out;
}

/** the realm; `phone`: a smaller ring of loaded tiles */
export function realmScene(phone: boolean): Scene {
  /** what stands in each tile: a kind, and where */
  let town: Map<string, { k: Kind; at: Placement[] }[]> | null = null, all: Kind[] = [];
  const scene: Scene = {
    name: "realm", label: "The Realm", gives,
    half: HALF, ymin: -14, ymax: 160, waterY: WATER_Y, floor: GRID, aoCell: 0.4, haze: 0.085, view: phone ? 1900 : 2600, thirdPerson: true, topples: true,
    heightAt, groundColor, innerOf, grass: grassAt, shore: shoreAt,
    kinds: () => smoothKinds([...siteKinds(heightAt), ...denKinds(heightAt)]),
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
      farColor, farHeight: (x, z) => { const h = farAt(x + OX, z + OZ); return sited(x, z, h + detailAt(x + OX, z + OZ, h)); },
      farTrees(x0, z0, size, thin) {
        const out: number[] = [];
        // (further off, fewer still: they are tall and stand close, so half as many close the same wood)
        const every = thin > 1 ? thin * 2 : 1; let n = 0;
        for (const t of trees(x0, z0, size)) { const k = TREES[t.kind]!; if (!k.low && (k.old || n++ % every === 0)) out.push(t.x, t.y, t.z, k.tall * t.s * (k.fir ? -1 : 1)); }
        return out;
      },
      farThings: (x0, z0, size) => farThings(x0, z0, size, heightAt),
      twigColor: FAR.twig,
      treeColor: (x, z, conifer, far) => (conifer ? (ironAt(x, z) > 0.5 ? FAR.iron : FAR.fir) : far ? FAR.wood : FAR.broad)[Math.floor(hash(x, z, 911) * 3)]!,
    },
  };
  return scene;
}
void rect;
