/**
 * The uninhabited islets between the islands: small places (about 40 m across) with nobody on them, no market and no
 * landing stage. You pull your boat up on the sand, look for what the tide has left, light the fire ring somebody
 * built once, and sail on.
 *
 *  - Turtle Cay (home waters): a low bank of white sand with palms, and turtles.
 *  - Wreck Rock (home waters, on the way to Carthage): the ribs of a merchantman on a shingle bar, her cargo about her.
 *  - Ember Rock (open water, on the way to Highfield): the stump of a volcano, six-sided basalt columns, black sand;
 *    the sea round it glows every night.
 *  - Seal Skerries (open water, on the way to Vinara): bare flat rocks with a few bent pines, and seals.
 *
 * Under water each stands on steps: a pale shelf, a deeper one, then the drop, like the banks round real islands.
 */
import { Tris, type Part } from "../../farm/farm-scene";
import { cullCovered } from "../../farm/structures";
import type { Placement } from "../../voxelcore";
import type { Scene } from "../../farm/scene";
import type { Layout } from "../../game/layout";
import type { BoxSpot } from "../../game/storage";
import { bush, stonePine, palm } from "../plants";
import { outcrop } from "../harbour";
import { G, INNER, hex, rng, noise, qu, smooth, rect, inR, Placer, KindList, isleScene, disc, WATER_Y, type RGB, type Rect } from "./kit";
import type { Herd } from "./wildlife";

const HALF = 40, FLOOR = -2.8;
export type Islet = { id: IsletId; scene: Scene & { release(): void }; layout: Layout; herds: Herd[]; name: string; at: [number, number]; r: number; near: boolean; blurb: string };
export type IsletId = "cay" | "wreck" | "ember" | "seals";

type Def = {
  id: IsletId; name: string; at: [number, number]; near: boolean; blurb: string;
  /** the coast's distance from the middle by direction, and the land's height `e` metres in from it */
  coast(a: number): number; land(x: number, z: number, e: number): number;
  ground(x: number, z: number, e: number, h: number): RGB;
  inner: RGB[]; camp: [number, number];
  things(K: KindList, P: Placer, edge: (x: number, z: number) => number): void;
  boxes?: BoxSpot[]; herds: Herd[]; ymax: number; glow?: boolean;
};

function islet(d: Def): Islet {
  const edge = (x: number, z: number) => d.coast(Math.atan2(z, x)) - Math.hypot(x, z), camp = rect(d.camp[0], d.camp[1], 2, 2);
  const campY = qu(d.land(d.camp[0], d.camp[1], edge(d.camp[0], d.camp[1])), 0.1);
  let lx = NaN, lz = NaN, lh = 0;
  const heightAt = (x: number, z: number) => {
    if (x === lx && z === lz) return lh;
    const e = edge(x, z);
    // (two shelves and the drop: 0.6 m out to 5 m, 1.5 m out to 11 m, then the floor)
    let h = e < 0 ? -0.15 - 0.45 * smooth(0, 2, -e) - 0.9 * smooth(4.5, 6.5, -e) - 1.3 * smooth(10, 13, -e) : d.land(x, z, e);
    if (inR(x, z, camp, 0.6)) h = campY;
    lx = x; lz = z; lh = Math.max(FLOOR, qu(h, 0.1));
    return lh;
  };
  // (under water: pale sand with a few rounded beds of weed on the shelves)
  const bed = (x: number, z: number, h: number) => (h < -1.7 ? G.deep : noise(x * 0.16 + 9, z * 0.16, 961) > 0.66 ? G.weed : h < -0.9 ? G.mid : noise(x * 0.4, z * 0.4, 962) < 0.5 ? G.shelf : G.shelfB);
  const groundColor = (x: number, z: number): RGB => { const h = heightAt(x, z); return h < WATER_Y ? (h <= FLOOR + 0.05 ? G.deepest : bed(x, z, h)) : inR(x, z, camp) ? G.dirtB : d.ground(x, z, edge(x, z), h); };
  // the boat's beach: the first gentle shore going round from the south
  const beach = (() => {
    for (let k = 0; k < 72; k++) {
      const a = Math.PI / 2 + ((k % 2 ? -1 : 1) * Math.ceil(k / 2) * Math.PI) / 36, c = Math.cos(a), s = Math.sin(a), R = d.coast(a) - 1.6, h = heightAt(c * R, s * R);
      if (h > 0 && h < 0.55 && heightAt(c * (R - 3), s * (R - 3)) < 1.4) return { x: c * R, z: s * R, yaw: Math.atan2(-s, c) };
    }
    return { x: 0, z: d.coast(Math.PI / 2) - 1.6, yaw: -Math.PI / 2 };
  })();
  const inl = Math.hypot(beach.x, beach.z), sx = beach.x * (1 - 4 / inl) + 1.8, sz = beach.z * (1 - 4 / inl);
  const scene = isleScene({
    name: d.id, label: d.name, half: HALF, ymin: -3.0, ymax: d.ymax, waterY: WATER_Y, floor: 0.1, aoCell: 0.2,
    heightAt, groundColor, innerOf: () => d.inner,
    kinds: () => { const K = new KindList(), P = new Placer(heightAt); P.hold(d.camp[0], d.camp[1], 3.4); P.hold(beach.x, beach.z, 4); P.hold(sx, sz, 2); d.things(K, P, edge); return K.list; },
    sea: { floorY: FLOOR, floor: G.deepest, wade: 1.15 },
    spawn: { x: sx, y: heightAt(sx, sz) + 0.2, z: sz, yaw: Math.atan2(sx, sz), pitch: -0.1 },
    orbit: { yaw: 0.6, pitch: 0.6, dist: 60, tx: 0, tz: 0 },
  });
  return { id: d.id, name: d.name, at: d.at, near: d.near, blurb: d.blurb, r: 20, scene, herds: d.herds, layout: { garden: camp, cook: camp, beach, wild: true, glow: d.glow, ...(d.boxes ? { boxes: () => d.boxes!.map((b) => ({ ...b, y: heightAt(b.x, b.z) })) } : {}) } };
}

const wob = (s: number, k = 1.5) => (a: number) => noise(Math.cos(a) * k + 5, Math.sin(a) * k + 5, s) - 0.5;
const box = (kind: BoxSpot["kind"], x: number, z: number, yaw: number, items: Record<string, number>): BoxSpot => ({ kind, x, y: 0, z, yaw, items });

/** a drift log, silvered by the sun, a broken branch on it */
function driftwood(): Part[] {
  const t = new Tris(), A = hex("#b5aa98"), B = hex("#a2968a");
  t.tube([-1.5, 0.12, 0], [0.2, 0.17, 0.1], 0.17, 0.14, 7, A); t.tube([0.2, 0.17, 0.1], [1.6, 0.24, -0.15], 0.14, 0.07, 7, B); t.tube([0.4, 0.2, 0.08], [0.9, 0.75, 0.5], 0.07, 0.03, 5, A);
  return [{ tris: t.a, solid: true }];
}
/** a clump of basalt columns: six-sided, tight together, broken off at different heights */
function basalt(seed: number, tall: number): Part[] {
  const t = new Tris(2, true), r = rng(seed), cols = [hex("#3d4044"), hex("#474b50"), hex("#34373b"), hex("#52565a")];
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
    const x = (i + (j % 2 ? 0.5 : 0)) * 0.78, z = j * 0.68, d = Math.hypot(x, z);
    if (d > 1.75) continue;
    const h = Math.max(0.4, tall * (1 - d * 0.38) + (r() - 0.5) * 0.7), c = cols[Math.floor(r() * 4)]!;
    t.cylinder("y", x, h / 2 - 0.3, z, 0.46, h + 0.6, 6, c, cols[3]);
  }
  cullCovered(t);
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}
/**
 * The wreck: a merchantman's after part heeled over on the shingle, about 13 m of her. The keel, her ribs standing
 * bare on the high side and planked on the low one, the stern post, a stump of mast and its yard on the ground.
 */
function wreck(): Part[] {
  const t = new Tris(2, true), r = rng(907), W = [hex("#6f6153"), hex("#7d6e5e"), hex("#62564a"), hex("#8a7a68")], dark = hex("#4a4038"), pick = () => W[Math.floor(r() * 4)]!;
  const HEEL = 0.42, c = Math.cos(HEEL), s = Math.sin(HEEL);
  /** ship's own (along, up, across) heeled over toward +z */
  const P = (x: number, y: number, z: number): [number, number, number] => [x, y * c - z * s + 0.75, y * s + z * c];
  const bar = (a: [number, number, number], b: [number, number, number], w: number, h: number, col: RGB) => {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const, L = Math.hypot(...d), u = [d[0] / L, d[1] / L, d[2] / L] as const;
    const up = Math.abs(u[1]) > 0.8 ? [1, 0, 0] as const : [0, 1, 0] as const, n0 = [u[1] * up[2] - u[2] * up[1], u[2] * up[0] - u[0] * up[2], u[0] * up[1] - u[1] * up[0]], nl = Math.hypot(...n0), n = [n0[0]! / nl, n0[1]! / nl, n0[2]! / nl] as const;
    const v = [n[1] * u[2] - n[2] * u[1], n[2] * u[0] - n[0] * u[2], n[0] * u[1] - n[1] * u[0]] as const;
    t.obox([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], u, v, n, [L / 2 + 0.03, h / 2, w / 2], col);
  };
  /** the hull's half width at a place along her and a height (0 keel .. 1 rail) */
  const wide = (x: number, f: number) => 2.1 * Math.pow(Math.max(0, 1 - ((x - 1) / 7.6) ** 2), 0.55) * Math.pow(Math.min(1, f * 1.25 + 0.04), 0.5);
  const H = 2.5;
  bar(P(-6.4, 0, 0), P(6.6, 0, 0), 0.3, 0.34, dark); bar(P(-6.3, 0, 0), P(-7.0, 3.4, 0), 0.26, 0.3, dark);
  for (let i = 0; i < 13; i++) {
    const x = -5.9 + i * 0.98;
    for (const side of [-1, 1]) {
      const top = side > 0 ? 0.95 : 0.45 + r() * 0.55; if (side < 0 && r() < 0.12) continue;
      let q = P(x, 0.1, 0);
      for (let f = 0.2; f <= top + 0.001; f += 0.2) { const n = P(x, f * H, side * wide(x, f)); bar(q, n, 0.16, 0.18, pick()); q = n; }
    }
    if (i === 12) continue;
    for (let f = 0.1; f < 0.98; f += 0.115) for (const side of [-1, 1]) {
      if (side < 0 && (f > 0.42 || r() < 0.25)) continue;
      if (side > 0 && r() < 0.08 + (i > 9 ? 0.45 : 0)) continue;
      bar(P(x, f * H, side * (wide(x, f) + 0.09)), P(x + 0.98, f * H, side * (wide(x + 0.98, f) + 0.09)), 0.06, 0.27, pick());
    }
    if (i % 3 === 1) bar(P(x, 0.62 * H, -wide(x, 0.62)), P(x, 0.62 * H, wide(x, 0.62)), 0.18, 0.18, dark);
    if (i < 4) for (let z = -1.2; z < 1.6; z += 0.3) if (r() > 0.2) bar(P(x, 0.66 * H, z * 0.95), P(x + 0.95, 0.66 * H, z * 0.95), 0.27, 0.06, pick());
  }
  bar(P(1.2, 0.2, 0), P(0.9, 4.6, 0.1), 0.3, 0.3, dark); t.obox([4.6, 0.25, -3.4], [0.97, 0, 0.24], [0, 1, 0], [-0.24, 0, 0.97], [2.7, 0.12, 0.12], W[1]!);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

const CAY = wob(911), BAR = wob(921), EMB = wob(931), SEA = wob(941, 2.2);
const on = (edge: (x: number, z: number) => number, m: number) => (x: number, z: number) => edge(x, z) > m;
export const ISLETS: Islet[] = [
  islet({
    id: "cay", name: "Turtle Cay", at: [130, -95], near: true, blurb: "Nobody lives here · palms and turtles",
    coast: (a) => 17 + 5 * CAY(a) + 2 * Math.cos(a), land: (x, z, e) => 0.1 + 1.3 * smooth(0, 11, e) + (noise(x * 0.2, z * 0.2, 912) - 0.5) * 0.3 * smooth(3, 8, e),
    ground: (x, z, e, h) => (h < 0.15 ? G.sandWet : e > 7.5 + 3 * noise(x * 0.3, z * 0.3, 913) ? (noise(x * 0.4, z * 0.4, 914) < 0.5 ? G.grassC : G.dry) : G.sand),
    inner: INNER.sand, camp: [3, 1], ymax: 12, herds: [{ kind: "turtle", n: 5, x: -1, z: 9, r: 8 }],
    things: (K, P, edge) => {
      const pal: Placement[][] = [[], [], []], b: Placement[][] = [[]], dr: Placement[][] = [[]];
      P.scatter(pal, 12, 400, disc(0, 0, 14), 3.0, [0.9, 1.3], 915, on(edge, 4)); P.scatter(b, 6, 200, disc(0, 0, 10), 2.2, [0.5, 0.8], 916, on(edge, 7)); P.scatter(dr, 3, 200, disc(0, 0, 18), 3, [0.8, 1.1], 917, (x, z) => edge(x, z) > 1.5 && edge(x, z) < 5);
      pal.forEach((l, i) => K.add(`palm-${i}`, palm(921 + i, 1.15 + i * 0.12), l)); K.add("bush-0", bush(171), b[0]!); K.add("driftwood", driftwood(), dr[0]!);
    },
  }),
  islet({
    id: "wreck", name: "Wreck Rock", at: [-150, -225], near: true, blurb: "Nobody lives here · an old wreck on the shingle",
    coast: (a) => 16 + 6 * BAR(a) + 4 * Math.cos(a) ** 2, land: (x, z, e) => 0.1 + 0.8 * smooth(0, 5, e) + 3.6 * smooth(12, 3, Math.hypot(x + 9, z + 4)) * smooth(1, 5, e) + (noise(x * 0.35, z * 0.35, 922) - 0.5) * 0.5 * smooth(2, 6, e),
    ground: (x, z, e, h) => (h > 1.6 ? (noise(x * 0.4, z * 0.4, 923) < 0.6 ? G.rockA : G.grassB) : h < 0.15 ? G.sandWet : noise(x * 1.7, z * 1.7, 924) < 0.3 ? hex("#bdb49f") : noise(x * 0.3, z * 0.3, 925) < 0.5 ? G.sandWet : hex("#cfc3a0")),
    inner: INNER.rock, camp: [-3, 8], ymax: 14, herds: [{ kind: "turtle", n: 1, x: 12, z: 7, r: 4 }],
    boxes: [box("crate", 1.5, 3.4, 0.4, { Onion: 6, "Pickled onions": 1 }), box("barrel", 10.6, 3.2, 0.2, { Salt: 4 }), box("barrel", -0.6, 4.4, 1.2, { "Dried fish": 2 }), box("jar", 8.6, 4.2, 0.8, { "Olive oil": 1 })],
    things: (K, P, edge) => {
      const o: Placement[][] = [[], []], dr: Placement[][] = [[]], pin: Placement[][] = [[]];
      K.add("wreck", wreck(), [P.at(5, -1.5, 0.25, 1, -0.25)]); P.hold(5, -1.5, 7); P.hold(-1, -1, 3); P.hold(10, -3, 3); P.hold(1, 4, 2); P.hold(9.6, 3.8, 2);
      P.scatter(o, 5, 300, disc(-7, -3, 11), 4, [0.5, 0.9], 926, on(edge, 1.5)); P.scatter(dr, 4, 300, disc(0, 0, 20), 3, [0.7, 1.1], 927, (x, z) => edge(x, z) > 1 && edge(x, z) < 5); P.scatter(pin, 2, 100, disc(-9, -4, 5), 4, [0.55, 0.7], 928, on(edge, 4));
      o.forEach((l, i) => K.add(`outcrop-${i}`, outcrop(97 + i), l)); K.add("driftwood", driftwood(), dr[0]!); K.add("pine-0", stonePine(151), pin[0]!);
    },
  }),
  islet({
    id: "ember", name: "Ember Rock", at: [-400, -330], near: false, glow: true, blurb: "Nobody lives here · black sand, a glowing sea",
    coast: (a) => 18 + 5 * EMB(a), land: (x, z, e) => { const d = Math.hypot(x + 2, z + 3), cone = 7.5 * Math.max(0, 1 - d / 15), bowl = d < 4.4 ? 5.3 - 1.9 * smooth(4.4, 1.5, d) : 99; return Math.min(bowl, 0.1 + 0.6 * smooth(0, 4, e) + cone * smooth(1, 6, e)) + (noise(x * 0.4, z * 0.4, 932) - 0.5) * 0.3 * smooth(3, 7, e); },
    ground: (x, z, e, h) => { const d = Math.hypot(x + 2, z + 3); return d < 3 ? hex("#8a4a30") : d < 4.6 ? hex("#6a4436") : e < 5 ? (noise(x * 0.5, z * 0.5, 933) < 0.5 ? hex("#4b494b") : hex("#575456")) : noise(x * 0.35, z * 0.35, 934) > 0.7 ? hex("#6f7446") : h > 3.2 ? hex("#5b4c46") : hex("#504b4a"); },
    inner: [hex("#3f3d3f"), hex("#4d4644")], camp: [9, 7], ymax: 12, herds: [],
    things: (K, P, edge) => {
      const c: Placement[][] = [[], [], []], b: Placement[][] = [[], []];
      P.hold(-2, -3, 5.5);
      P.scatter(c, 13, 500, disc(0, 0, 19), 3.6, [0.8, 1.2], 935, (x, z) => edge(x, z) > 0.5 && edge(x, z) < 7 && z < 6); P.scatter(b, 7, 300, disc(0, 0, 15), 2.4, [0.5, 0.8], 936, on(edge, 5));
      c.forEach((l, i) => K.add(`basalt-${i}`, basalt(937 + i, 1.4 + i * 0.9), l)); b.forEach((l, i) => K.add(`bush-${i}`, bush(171 + i), l));
    },
  }),
  islet({
    id: "seals", name: "Seal Skerries", at: [330, -310], near: false, blurb: "Nobody lives here · seals on the rocks",
    coast: (a) => 15 + 11 * SEA(a) + 2 * Math.sin(a * 3), land: (x, z, e) => 0.15 + 0.5 * smooth(0, 2.5, e) + Math.floor(2.4 * smooth(3, 11, e) * (0.5 + noise(x * 0.12, z * 0.12, 942)) / 0.4) * 0.4,
    ground: (x, z, _e, h) => (h > 1.7 && noise(x * 0.3, z * 0.3, 943) < 0.55 ? (noise(x, z, 945) < 0.5 ? G.grassB : G.dry) : h < 0.3 ? G.rockB : noise(x * 0.5, h * 2, 944) < 0.5 ? G.rockA : G.rockC),
    inner: INNER.rock, camp: [0, -3], ymax: 13, herds: [{ kind: "seal", n: 6, x: 4, z: 8, r: 8 }, { kind: "seal", n: 4, x: -9, z: -6, r: 6 }],
    things: (K, P, edge) => {
      const p: Placement[][] = [[], []], o: Placement[][] = [[]], b: Placement[][] = [[]];
      P.scatter(p, 4, 300, disc(0, -1, 10), 5, [0.5, 0.7], 946, on(edge, 6)); P.scatter(o, 4, 300, disc(0, 0, 16), 5, [0.4, 0.8], 947, on(edge, 2.5)); P.scatter(b, 5, 200, disc(0, 0, 10), 2.4, [0.4, 0.6], 948, on(edge, 6));
      p.forEach((l, i) => K.add(`pine-${i}`, stonePine(152 + i), l)); K.add("outcrop-0", outcrop(99), o[0]!); K.add("bush-0", bush(172), b[0]!);
    },
  }),
];
