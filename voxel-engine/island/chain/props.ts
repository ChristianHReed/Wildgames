/**
 * Things the chain's islands need that the town did not: vine rows on a trellis, racks for drying fish and nets,
 * haystacks, a grape-treading vat, a well, rows of vegetables, piles of sacks (the crates by them are carryable game boxes), and a stone stair's
 * parapet. Made like the rest of the kit (real parts, a piece list so they break open; foliage colours of their
 * own, listed in VINE_LEAVES so they drift in the wind).
 *
 * Every thing stands on y = 0 at its origin; rows run along x.
 */
import { Tris, hex, rng, part, type Part } from "../../farm/farm-scene";
import { cullCovered } from "../../farm/structures";
import { MED } from "../med-kit";
import { LAMP, hangingLamp, type DoorSpec, type LightSpec, type SeatSpec } from "../../farm/fittings";

type RGB = readonly [number, number, number];

export const PR = {
  post: hex("#7a6248"), postB: hex("#6a543d"), wire: hex("#5a5650"), vineBark: hex("#6b5540"),
  vineA: hex("#5f8a35"), vineB: hex("#6f9a3c"), vineC: hex("#4f7a2e"), grape: hex("#4b2a4f"), grapeB: hex("#5d3460"), grapeG: hex("#a8b45a"),
  pole: hex("#8a6e4e"), net: hex("#b85f36"), netB: hex("#9a4e2c"), fishA: hex("#b8c2c4"), fishB: hex("#8f9a9e"),
  hay: hex("#d8bf6a"), hayB: hex("#c6aa55"), hayC: hex("#e2cb7c"), crate: hex("#b08a5c"), crateB: hex("#9a7448"), sack: hex("#d8c8a0"), sackB: hex("#c6b48a"),
  vat: hex("#7d5a3a"), vatB: hex("#6c4c30"), hoop: hex("#3a3633"), must: hex("#5a2440"),
  cab: hex("#7aa65e"), cabB: hex("#5f8d4a"), cabC: hex("#9cc27a"), lettuce: hex("#a6c86a"), stem: hex("#5d7a3a"), pumpkin: hex("#d98a2e"),
};
/** vine and vegetable leaf colours that sway */
export const VINE_LEAVES: RGB[] = [PR.vineA, PR.vineB, PR.vineC];

/**
 * A row of vines on a trellis, `len` metres along x: a chestnut post every 2.5 m with two wires, a gnarled vine
 * trunk every metre up to the lower wire, its arms trained along it and a hedge of leaves up past the top wire,
 * bunches of grapes hanging under the leaves (purple, or green for a white grape).
 */
export function vineRow(len: number, seed: number, white = false): Part[] {
  const r = rng(seed), wood = new Tris(0.6), leaf = new Tris(0.6), fruit = new Tris(0.6), hl = len / 2;
  for (let x = -hl; x <= hl + 1e-6; x += len / Math.max(1, Math.round(len / 2.5))) {
    wood.box(x - 0.045, -0.2, -0.045, x + 0.045, 1.55, 0.045, r() < 0.5 ? PR.post : PR.postB);
  }
  for (const y of [0.8, 1.25]) wood.box(-hl, y - 0.01, -0.01, hl, y + 0.01, 0.01, PR.wire);
  const lc = [PR.vineA, PR.vineB, PR.vineC], gc = white ? [PR.grapeG, PR.grapeG] : [PR.grape, PR.grapeB];
  for (let x = -hl + 0.5; x < hl; x += 1) {
    const lean = (r() - 0.5) * 0.12;
    wood.tube([x, -0.1, 0], [x + lean, 0.45, 0.02], 0.05, 0.04, 5, PR.vineBark);
    wood.tube([x + lean, 0.45, 0.02], [x, 0.78, 0], 0.04, 0.035, 5, PR.vineBark);
    for (const s of [-1, 1]) wood.tube([x, 0.78, 0], [x + s * 0.48, 0.82, 0], 0.028, 0.02, 4, PR.vineBark);
    // the canopy: overlapping clumps along the wires
    for (let k = 0; k < 4; k++) {
      const cx = x - 0.4 + k * 0.27 + (r() - 0.5) * 0.1, cy = 0.95 + r() * 0.5, sz = 0.22 + r() * 0.1, c = lc[Math.floor(r() * 3)]!;
      leaf.ellipsoid(cx, cy, (r() - 0.5) * 0.12, sz, sz * 0.9, 0.2 + r() * 0.06, r() * 3, 7, () => c);
    }
    // two or three bunches under the leaves
    for (let k = 0, n = 2 + Math.floor(r() * 2); k < n; k++) {
      const bx = x - 0.35 + r() * 0.7, bz = (r() < 0.5 ? -1 : 1) * (0.16 + r() * 0.05), c = gc[Math.floor(r() * 2)]!;
      fruit.cone(bx, 0.62, bz, 0.07, -0.0001, 5, c); // (the shoulder)
      fruit.ellipsoid(bx, 0.6, bz, 0.065, 0.11, 0.06, 0, 6, () => c);
    }
  }
  return [{ ...part(wood, true), detail: 0 }, part(leaf, true, false, 0.2), { ...part(fruit, true), detail: 0 }];
}

/** a rack of poles for drying fish (2.4 m along x): split fish hung by the tail in rows */
export function fishRack(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true);
  for (const x of [-1.15, 1.15]) for (const z of [-0.35, 0.35]) t.tube([x, -0.2, z], [x * 0.98, 1.9, z * 0.4], 0.05, 0.04, 6, PR.pole);
  for (const y of [1.3, 1.8]) t.cylinder("x", 0, y, 0, 0.035, 2.4, 6, PR.pole);
  for (const y of [1.3, 1.8]) for (let x = -1; x <= 1.01; x += 0.25) {
    if (r() < 0.15) continue;
    const c = r() < 0.5 ? PR.fishA : PR.fishB;
    t.box(x - 0.006, y - 0.12, -0.004, x + 0.006, y - 0.02, 0.004, PR.hoop); // (the cord)
    t.ellipsoid(x, y - 0.3, 0, 0.07, 0.19, 0.018, 0, 6, () => c);
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a net hung out to dry between two poles (3 m along x), in heavy folds */
export function netRack(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true);
  for (const x of [-1.5, 1.5]) t.tube([x, -0.2, 0], [x, 2.1, 0], 0.05, 0.045, 6, PR.pole);
  t.cylinder("x", 0, 2.0, 0, 0.03, 3.0, 6, PR.pole);
  for (let x = -1.4; x < 1.4; x += 0.2) {
    const d = 0.9 + 0.35 * Math.sin(x * 2.6 + r() * 0.4), z = 0.05 * Math.sin(x * 9);
    t.box(x, 2.0 - d, z - 0.012, x + 0.2, 2.0, z + 0.012, Math.floor(x * 5 + 20) % 2 ? PR.net : PR.netB);
  }
  // corks along the top
  for (let x = -1.35; x < 1.4; x += 0.3) t.ellipsoid(x, 1.95, 0.03, 0.04, 0.03, 0.03, 0, 5, () => hex("#e8d9a8"));
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a haystack: a round stack of hay on a pole, steep-sided, its top drawn in to a point */
export function haystack(seed: number): Part[] {
  const r = rng(seed), t = new Tris(0.6), cs = [PR.hay, PR.hayB, PR.hayC];
  t.cylinder("y", 0, 1.5, 0, 0.05, 3.2, 5, PR.pole);
  for (let y = 0; y < 2.4; y += 0.3) {
    const rad = 1.25 * Math.sqrt(Math.max(0.05, 1 - (y / 2.6) ** 2.2)), c = cs[Math.floor(r() * 3)]!;
    t.ellipsoid(0, y + 0.18, 0, rad + r() * 0.05, 0.24, rad + r() * 0.05, r() * 3, 10, () => c);
  }
  return [{ ...part(t, true), detail: 0 }];
}

/** a wooden vat for treading grapes: staves and hoops, full nearly to the brim with must */
export function treadVat(): Part[] {
  const t = new Tris(2, true), R = 1.1, H = 0.9, n = 18;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    t.obox([c * R, H / 2, s * R], [-s, 0, c], [0, 1, 0], [c, 0, s], [(Math.PI * R) / n + 0.005, H / 2, 0.04], k % 2 ? PR.vat : PR.vatB);
  }
  for (const y of [0.15, 0.75]) t.cylinder("y", 0, y, 0, R + 0.05, 0.06, n, PR.hoop);
  t.cylinder("y", 0, 0.05, 0, R, 0.1, n, PR.vatB);
  t.cylinder("y", 0, H - 0.22, 0, R - 0.03, 0.04, n, PR.must);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a well: a round stone curb, two posts, a little tiled roof and a bucket on its rope */
export function well(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), cs = [MED.stoneA, MED.stoneB, MED.stoneC, MED.stoneD];
  for (let y = 0, k = 0; y < 0.8; y += 0.2, k++) for (let a = 0; a < 12; a++) {
    const q = ((a + (k % 2) * 0.5) / 12) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    const e = (a % 2) * 0.0015; // (every other block 3 mm taller: neighbours overlap at their corners, so their tops must not share a plane)
    t.obox([c * 0.75, y + 0.1 + e, s * 0.75], [-s, 0, c], [0, 1, 0], [c, 0, s], [0.2, 0.1 + e, 0.13], cs[Math.floor(r() * 4)]!);
  }
  for (const x of [-0.8, 0.8]) t.box(x - 0.06, 0.8, -0.06, x + 0.06, 2.1, 0.06, PR.post);
  t.cylinder("x", 0, 1.75, 0, 0.06, 1.6, 8, PR.postB);
  for (const x of [-0.8, 0.8]) t.box(x - 0.05, 2.08, -0.05, x + 0.05, 2.5, 0.05, PR.post);
  t.box(-1.0, 2.45, -0.05, 1.0, 2.53, 0.05, PR.postB); // the ridge piece the tiles rest on
  for (const s of [-1, 1]) t.obox([0, 2.25, s * 0.35], [1, 0, 0], [0, Math.cos(0.6), s * Math.sin(0.6)], [0, -s * Math.sin(0.6), Math.cos(0.6)], [1.05, 0.03, 0.45], MED.tileA);
  t.box(-0.005, 1.2, -0.005, 0.005, 1.75, 0.005, PR.hoop);
  t.cylinder("y", 0, 1.08, 0, 0.13, 0.22, 8, PR.vat, PR.vatB);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** 2 m of a vegetable bed along x: cabbages, lettuces or pumpkins in two rows on ridged soil */
export function vegRow(seed: number, kind: "cabbage" | "lettuce" | "pumpkin"): Part[] {
  const r = rng(seed), t = new Tris(0.6);
  for (const z of [-0.3, 0.3]) for (let x = -0.8; x <= 0.8; x += kind === "pumpkin" ? 0.8 : 0.4) {
    const jx = x + (r() - 0.5) * 0.08, jz = z + (r() - 0.5) * 0.08;
    if (kind === "pumpkin") {
      t.ellipsoid(jx, 0.16, jz, 0.24, 0.17, 0.24, r(), 9, (_l, lon) => (Math.floor(lon * 10) % 2 ? PR.pumpkin : hex("#c97a24")));
      t.ellipsoid(jx + 0.25, 0.06, jz + 0.1, 0.22, 0.05, 0.16, r() * 3, 6, () => PR.cabB);
    } else {
      const s = kind === "cabbage" ? 0.17 : 0.13, c = kind === "cabbage" ? PR.cab : PR.lettuce;
      t.ellipsoid(jx, s * 0.8, jz, s, s * 0.85, s, r() * 3, 8, (lat) => (lat < 0.3 ? PR.cabC : c));
      for (let k = 0; k < 4; k++) { const a = (k / 4) * Math.PI * 2 + r(); t.ellipsoid(jx + Math.cos(a) * s * 0.9, 0.05, jz + Math.sin(a) * s * 0.9, s * 0.8, 0.04, s * 0.5, -a, 5, () => PR.cabB); }
    }
  }
  return [{ ...part(t, true, true), detail: 0 }];
}

/** the crates of a heap of cargo on a quay (in its own space): carryable game boxes (game/storage.ts `spotsAround`) */
export const CRATE_STACK = [
  { kind: "crate", x: 0, z: 0, a: 0.08 }, { kind: "crate", x: 0.66, z: 0.05, a: -0.06 }, { kind: "crate", x: 0.05, z: 0.02, up: 1, a: 0.15 },
  { kind: "crate", x: -0.1, z: 0.7, a: 0.2 },
] as const;
/** cargo waiting on a quay: a pile of sacks beside the crates (`CRATE_STACK`, which the game sets out) */
export function crates(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true);
  for (let k = 0; k < 4; k++) r(); // (the crates' turns, once drawn here: keeps the sacks as they were)
  for (let k = 0; k < 4; k++) t.ellipsoid(1.2 + (k % 2) * 0.5, 0.16 + Math.floor(k / 2) * 0.27, 0.6 + (k % 2) * 0.1, 0.28, 0.16, 0.2, r(), 8, () => (k % 2 ? PR.sack : PR.sackB));
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * A stair's parapet: `len` metres of low whitewashed wall along x, stepped `rise` metres over its length (a wall
 * beside steps), a dressed coping on top.
 */
export function parapet(len: number, rise: number, seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), n = Math.max(1, Math.round(len / 0.4));
  for (let i = 0; i < n; i++) {
    const x0 = -len / 2 + (i * len) / n, x1 = x0 + len / n, y = (rise * i) / n;
    t.box(x0, y - 0.6, -0.16, x1, y + 0.55, 0.16, r() < 0.85 ? MED.white : hex("#e7e1d3"));
    t.box(x0, y + 0.55, -0.19, x1, y + 0.65, 0.19, MED.dressed);
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * The fishermen's wooden chapel on Gull Skerry: upright boards painted red with white corners, a steep slate roof,
 * and a little belfry with a spire over the door (+z). Inside: whitewashed boards, pews either side of an aisle, an
 * altar with candles, a lamp.
 */
export function woodChapel(): Part[] {
  const t = new Tris(2, true), cols = [hex("#9c3b2c"), hex("#a84433"), hex("#8f3527")], W = hex("#efe9dc"), slate = [hex("#5d666d"), hex("#6b747a"), hex("#525a62")], dark = hex("#2b2f33");
  const hx = 2.255, hz = 3.255, H = 2.9, P = 1.15;
  t.box(-hx - 0.05, -0.3, -hz - 0.05, hx + 0.05, 0.3, hz + 0.05, MED.stoneB);
  const F = 0.3, ix = hx - 0.18, iz = hz - 0.18, D = 0.56, DH = 2.3, IN = hex("#e8e2d2");
  for (const sg of [-1, 1]) t.box(Math.min(sg * ix, sg * (hx - 0.04)), F, -hz + 0.04, Math.max(sg * ix, sg * (hx - 0.04)), H, hz - 0.04, IN);
  t.box(-ix, F, -hz + 0.04, ix, H, -iz, IN);
  for (const sg of [-1, 1]) t.box(Math.min(sg * D, sg * ix), F, iz, Math.max(sg * D, sg * ix), H, hz - 0.04, IN);
  t.box(-D, DH, iz, D, H, hz - 0.04, IN);
  t.box(-hx + 0.04, H - 0.12, -hz + 0.04, hx - 0.04, H, hz - 0.04, hex("#8a6a48")); // the ceiling
  const fit = nave(t, ix, iz, F, H - 0.12, hex("#8a6a48"), hex("#6f5236"));
  fit.doors.push({ p: [-D + 0.005, F + 0.01, iz - 0.002], a: [1, 0, 0], n: [0, 0, -1], w: 2 * D - 0.01, h: DH - F - 0.02, rgb: hex("#2f5d57") });
  for (const sg of [-1, 1]) for (let z = -hz, k = 0; z < hz - 0.02; z += 0.25, k++) t.box(sg > 0 ? hx - 0.04 : -hx - 0.01 * (k % 2), 0.3, z, sg > 0 ? hx + 0.01 * (k % 2) : -hx + 0.04, H, Math.min(hz, z + 0.245), cols[k % 3]!);
  for (const sg of [-1, 1]) for (let x = -hx, k = 0; x < hx - 0.02; x += 0.25, k++) {
    const x1 = Math.min(hx, x + 0.245), top = H + (hx - Math.max(Math.abs(x), Math.abs(x1))) * P;
    t.box(x, sg > 0 && Math.min(Math.abs(x), Math.abs(x1)) < D - 0.12 ? DH : 0.3, sg > 0 ? hz - 0.04 : -hz - 0.01 * (k % 2), x1, Math.max(H, top), sg > 0 ? hz + 0.01 * (k % 2) : -hz + 0.04, cols[(k + 1) % 3]!);
  }
  for (const x of [-hx - 0.03, hx - 0.12]) for (const z of [-hz - 0.03, hz - 0.12]) t.box(x, 0.3, z, x + 0.15, H, z + 0.15, W);
  // the roof: slates in courses down both sides
  const cs = 1 / Math.hypot(1, P), S = hx + 0.35;
  for (const sg of [-1, 1]) for (let s = 0, j = 0; s < S; s += 0.4, j++) for (let z = -hz - 0.3, k = 0; z < hz + 0.29; z += 0.6, k++) {
    const m = s + 0.2, y = H + (hx - m) * P + 0.1 + ((j + k) % 2) * 0.008;
    t.obox([sg * m, y, z + 0.3], [sg * cs, -P * cs, 0], [sg * P * cs, cs, 0], [0, 0, 1], [0.215 / cs, 0.035, 0.298], slate[(j * 2 + k) % 3]!);
  }
  t.box(-0.1, H + hx * P + 0.05, -hz - 0.3, 0.1, H + hx * P + 0.2, hz + 0.3, slate[2]!);
  // tall white-cased windows, the door
  for (const sg of [-1, 1]) for (const z of [-1.8, 0, 1.8]) { const [a, b] = sg > 0 ? [ix - 0.02, hx + 0.05] : [-hx - 0.05, -ix + 0.02]; t.box(a, 1.05, z - 0.36, b, 2.45, z + 0.36, W); t.box(a - 0.02, 1.15, z - 0.26, b + 0.02, 2.35, z + 0.26, dark); }
  for (const s of [-1, 1]) t.box(Math.min(s * D, s * 0.75), F, iz - 0.01, Math.max(s * D, s * 0.75), DH, hz + 0.05, W);
  t.box(-0.75, DH, iz - 0.01, 0.75, DH + 0.15, hz + 0.05, W); t.box(-0.9, -0.1, hz, 0.9, 0.12, hz + 0.6, MED.stoneA);
  // the belfry and its spire
  const by = H + hx * P - 0.5;
  t.box(-0.65, by, hz - 1.5, 0.65, by + 1.5, hz - 0.2, W); t.box(-0.35, by + 0.6, hz - 1.55, 0.35, by + 1.25, hz - 0.15, dark);
  t.cylinder("y", 0, by + 0.95, hz - 0.2, 0.16, 0.3, 8, hex("#b08a3c"));
  t.cone(0, by + 1.5, hz - 0.85, 1.0, 2.6, 4, slate[2]!); t.box(-0.025, by + 4.0, hz - 0.875, 0.025, by + 4.5, hz - 0.825, dark); t.box(-0.15, by + 4.2, hz - 0.875, 0.15, by + 4.25, hz - 0.825, dark);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit }];
}

/** a chapel's inside, for a room ±ix by ±iz with its floor at F and its ceiling at `top` (the door at +z): boards, pews to
 * sit on either side of the aisle, an altar with two candles at the far end, a lamp. Returns its fittings */
function nave(t: Tris, ix: number, iz: number, F: number, top: number, wood: RGB, dark: RGB) {
  const fit = { doors: [] as DoorSpec[], lights: [] as LightSpec[], seats: [] as SeatSpec[] };
  for (let z = -iz, k = 0; z < iz - 0.01; z += 0.3, k++) t.box(-ix, F - 0.03, z, ix, F + 0.002 * (k % 2), Math.min(iz, z + 0.295), k % 2 ? wood : dark);
  for (let z = -0.9; z < iz - 1.3; z += 0.95) for (const s of [-1, 1]) {
    const x0 = s < 0 ? -ix + 0.15 : 0.5, x1 = s < 0 ? -0.5 : ix - 0.15;
    t.box(x0, F + 0.4, z, x1, F + 0.45, z + 0.36, wood); t.box(x0, F + 0.45, z + 0.32, x1, F + 0.9, z + 0.37, wood);
    for (const x of [x0 + 0.04, x1 - 0.09]) t.box(x, F, z + 0.03, x + 0.05, F + 0.4, z + 0.35, dark);
    fit.seats.push({ p: [(x0 + x1) / 2, F + 0.45, z + 0.16], hx: (x1 - x0) / 2, hz: 0.16, h: 0.45, kind: "pew", face: 0 }); // (facing the altar)
  }
  t.box(-0.7, F, -iz + 0.2, 0.7, F + 0.92, -iz + 0.7, MED.white); t.box(-0.78, F + 0.92, -iz + 0.16, 0.78, F + 0.98, -iz + 0.76, wood);
  for (const x of [-0.5, 0.5]) { t.box(x - 0.025, F + 0.98, -iz + 0.42, x + 0.025, F + 1.18, -iz + 0.47, MED.white); t.box(x - 0.014, F + 1.18, -iz + 0.43, x + 0.014, F + 1.24, -iz + 0.46, LAMP); }
  t.box(-0.035, F + 1.25, -iz, 0.035, F + 2.05, -iz + 0.05, wood); t.box(-0.24, F + 1.7, -iz, 0.24, F + 1.77, -iz + 0.05, wood);
  hangingLamp(t, 0, top - 0.45, 0, top);
  fit.lights.push({ p: [0, top - 0.45, 0], box: [-ix, F - 0.05, -iz, ix, top, iz], k: 2.4 });
  return fit;
}

/** a little whitewashed chapel: a box with a barrel vault painted blue, a bell gable and a cross; double doors, and the
 * same pews and altar inside as the wooden one's */
export function chapel(): Part[] {
  const t = new Tris(2, true), W = MED.white, B = hex("#3d6fb0");
  const hx = 2.255, hz = 3.255, ix = hx - 0.3, iz = hz - 0.3, F = 0.16, D = 0.66, DH = 2.36;
  t.box(-hx, -0.3, -hz, hx, F - 0.03, hz, W);
  for (const s of [-1, 1]) t.box(s < 0 ? -hx : ix, F - 0.03, -hz, s < 0 ? -ix : hx, 3.0, hz, W);
  t.box(-ix, F - 0.03, -hz, ix, 3.0, -iz, W);
  for (const s of [-1, 1]) t.box(s < 0 ? -ix : D, F - 0.03, iz, s < 0 ? -D : ix, 3.0, hz, W);
  t.box(-D, DH, iz, D, 3.0, hz, W); t.box(-ix, 2.88, -iz, ix, 3.0, iz, W);
  t.box(-D - 0.1, -0.2, hz - 0.28, D + 0.1, F - 0.026, hz + 0.35, MED.stoneA); // the step
  const fit = nave(t, ix, iz, F, 2.88, hex("#9c7046"), hex("#7d5836")), door = hex("#6e4428"), w = D - 0.008, h = DH - F - 0.02;
  fit.doors.push({ p: [-D + 0.004, F + 0.01, iz + 0.1], a: [1, 0, 0], n: [0, 0, -1], w, h, rgb: door, pair: true }, { p: [D - 0.004, F + 0.01, iz + 0.1], a: [-1, 0, 0], n: [0, 0, -1], w, h, rgb: door });
  for (let k = 0; k <= 10; k++) { const a = (k / 10) * Math.PI, c = Math.cos(a), s = Math.sin(a); t.obox([c * 2.0, 3.0 + s * 1.2, 0], [0, 0, 1], [-s, c, 0], [c, s, 0], [3.3, 0.33, 0.08], B); }
  for (const s of [-1, 1]) t.box(s < 0 ? -D - 0.16 : D, F, hz, s < 0 ? -D : D + 0.16, DH, hz + 0.05, B);
  t.box(-D - 0.16, DH, hz, D + 0.16, DH + 0.16, hz + 0.05, B);
  t.box(-0.9, 3.0, 3.1, 0.9, 5.0, 3.4, W); t.box(-0.35, 3.8, 3.05, 0.35, 4.6, 3.45, hex("#2a2a2a"));
  t.cylinder("y", 0, 4.25, 3.25, 0.2, 0.35, 8, hex("#b08a3c"));
  t.box(-0.04, 5.0, 3.2, 0.04, 5.6, 3.3, B); t.box(-0.2, 5.3, 3.2, 0.2, 5.38, 3.3, B);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit }];
}
