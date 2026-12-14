/**
 * The harbour's built things: a wooden pier on piles, small clinker-style fishing boats, barrels and benches.
 * Real parts as always (planks, strakes, ribs, staves and hoops), with a piece list so they break open properly.
 * Boats face +x (bow) with the waterline at y = 0; the pier runs out along +z from its root at the quay.
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { cullCovered } from "../farm/structures";
import { MED } from "./med-kit";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

const H = {
  pile: hex("#5e4a36"), deck: hex("#a07a52"), deckB: hex("#8f6b46"), joist: hex("#6f5436"), rope: hex("#c9b48a"),
  hullWhite: hex("#efebe1"), antifoul: hex("#8e3b2c"), blue: hex("#2f6fa8"), green: hex("#3b7d5c"), yellow: hex("#e0b43c"),
  inside: hex("#a77b4f"), net: hex("#c46a3a"), stave: hex("#9a6f45"), staveB: hex("#8a6240"), hoop: hex("#3a3633"),
};

/** a pier 2 m wide and `len` long: piles in pairs, bearers, joists, a deck of boards with gaps, two bollards */
export function pier(len = 8): Part[] {
  const t = new Tris(2, true);
  t.hide = true;
  for (let z = 0.5; z < len; z += 1.9) for (const x of [-0.85, 0.85]) t.cylinder("y", x, -1.25, z, 0.11, 2.3, 8, H.pile);
  t.hide = false;
  for (let z = 0.5; z < len; z += 1.9) { for (const x of [-0.85, 0.85]) t.cylinder("y", x, -0.55, z, 0.11, 0.9, 8, H.pile); t.box(-1.0, -0.36, z - 0.08, 1.0, -0.2, z + 0.08, H.joist); }
  for (const x of [-0.9, -0.3, 0.3, 0.9]) t.box(x - 0.04, -0.2, 0, x + 0.04, -0.04, len, H.joist);
  for (let z = 0, k = 0; z < len - 1e-6; z += 0.155, k++) t.box(-1.0, -0.04, z + 0.008, 1.0, 0, Math.min(len, z + 0.147), k % 4 ? H.deck : H.deckB);
  for (const x of [-0.8, 0.8]) { t.cylinder("y", x, 0.22, len - 0.3, 0.1, 0.44, 10, H.pile); t.cylinder("y", x, 0.46, len - 0.3, 0.13, 0.05, 10, H.pile); }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * A small open fishing boat, 4.6 m: a keel, stem and stern posts, four strakes a side (painted: antifouling under
 * the waterline, white, then a coloured top strake), ribs, a gunwale, floorboards, three thwarts, two oars and a
 * heap of net.
 */
export function boat(seed: number, top: RGB): Part[] {
  const r = rng(seed), t = new Tris(2, true), Lh = 2.3, N = 16;
  const beam = (x: number) => 0.8 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / Lh, 2.2)), 0.55);
  const ys = [-0.3, -0.1, 0.1, 0.28, 0.46], cols = [H.antifoul, H.hullWhite, H.hullWhite, top];
  const half = (x: number, y: number) => beam(x) * (0.55 + 0.45 * Math.min(1, (y + 0.3) / 0.76));
  const xs = Array.from({ length: N + 1 }, (_, i) => -Lh + (i * 2 * Lh) / N);
  const plank = (p: V3, q: V3, hy: number, th: number, c: RGB, outward: number) => {
    const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], L = Math.hypot(d[0]!, d[1]!, d[2]!) || 1e-3, a: V3 = [d[0]! / L, d[1]! / L, d[2]! / L];
    const n: V3 = [-a[2] * outward, 0, a[0] * outward], nl = Math.hypot(n[0], n[2]) || 1;
    t.obox([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], a, [0, 1, 0], [n[0] / nl, 0, n[2] / nl], [L / 2 + 0.012, hy, th], c);
  };
  for (const sg of [-1, 1]) for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) {
    const ym = (ys[k]! + ys[k + 1]!) / 2, x0 = xs[i]!, x1 = xs[i + 1]!;
    plank([x0, ym, sg * half(x0, ym)], [x1, ym, sg * half(x1, ym)], (ys[k + 1]! - ys[k]!) / 2 + 0.012, 0.016, cols[k]!, sg);
  }
  // bottom, keel, stem and stern posts, gunwale
  for (let i = 0; i < N; i++) { const xm = (xs[i]! + xs[i + 1]!) / 2, w = half(xm, -0.3); if (w > 0.03) t.box(xs[i]!, -0.33, -w, xs[i + 1]!, -0.3, w, H.antifoul); }
  t.box(-Lh + 0.05, -0.4, -0.04, Lh - 0.05, -0.32, 0.04, H.antifoul);
  t.box(Lh - 0.08, -0.38, -0.045, Lh + 0.04, 0.62, 0.045, top); t.box(-Lh - 0.03, -0.38, -0.045, -Lh + 0.08, 0.55, 0.045, top);
  for (const sg of [-1, 1]) for (let i = 0; i < N; i++) {
    const x0 = xs[i]!, x1 = xs[i + 1]!;
    plank([x0, 0.48, sg * (half(x0, 0.46) - 0.01)], [x1, 0.48, sg * (half(x1, 0.46) - 0.01)], 0.025, 0.035, H.inside, sg);
  }
  // ribs, floorboards, thwarts
  for (let x = -1.8; x < 1.9; x += 0.4) for (const sg of [-1, 1]) {
    const w0 = half(x, -0.28) - 0.03, w1 = half(x, 0.44) - 0.03;
    if (w0 < 0.05) continue;
    const up = norm([0, 0.72, sg * (w1 - w0)]);
    t.obox([x, 0.08, sg * (w0 + w1) / 2], [1, 0, 0], up, [0, -up[2], up[1]], [0.025, Math.hypot(0.72, w1 - w0) / 2, 0.02], H.inside);
  }
  t.box(-1.6, -0.29, -0.3, 1.6, -0.26, 0.3, H.inside);
  for (const x of [-1.1, 0.2, 1.3]) { const w = half(x, 0.22) - 0.03; t.box(x - 0.13, 0.19, -w, x + 0.13, 0.23, w, H.inside); }
  // two oars along the thwarts, a heap of net
  for (const z of [-0.18, 0.18]) { t.box(-1.4, 0.24, z - 0.025, 1.45, 0.27, z + 0.025, H.joist); t.box(1.1, 0.235, z - 0.07, 1.45, 0.255, z + 0.07, H.joist); }
  t.ellipsoid(-1.55 + r() * 0.2, -0.2, 0, 0.42, 0.18, 0.28, r(), 8, (lat) => (lat < 0.5 ? H.net : H.rope));
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}
function norm(v: number[]): V3 { const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return [v[0]! / l, v[1]! / l, v[2]! / l]; }

/** a barrel: bellied staves round a ring, two heads, four iron hoops */
export function barrel(): Part[] {
  const t = new Tris(2, true), Hh = 0.9, n = 14;
  const rad = (y: number) => 0.27 + 0.05 * Math.sin((y / Hh) * Math.PI);
  for (let k = 0; k < n; k++) {
    const q = (k / n) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
    for (let j = 0; j < 3; j++) {
      const y0 = (j * Hh) / 3, y1 = ((j + 1) * Hh) / 3, r0 = rad(y0), r1 = rad(y1), rm = (r0 + r1) / 2;
      const up = norm([c * (r1 - r0), Hh / 3, s * (r1 - r0)]), out = norm([c * (Hh / 3), -(r1 - r0), s * (Hh / 3)]);
      t.obox([c * rm, (y0 + y1) / 2, s * rm], [-s, 0, c], up, out, [(Math.PI * rm) / n + 0.004, Math.hypot(Hh / 3, r1 - r0) / 2, 0.015], k % 2 ? H.stave : H.staveB);
    }
  }
  t.cylinder("y", 0, 0.05, 0, 0.26, 0.03, 14, H.staveB); t.cylinder("y", 0, Hh - 0.05, 0, 0.26, 0.03, 14, H.stave);
  for (const y of [0.08, 0.3, 0.6, 0.82]) t.cylinder("y", 0, y, 0, rad(y) + 0.012, 0.035, 14, H.hoop);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a stone bench: two dressed legs and a slab */
export function bench(): Part[] {
  const t = new Tris(2, true);
  for (const x of [-0.65, 0.5]) t.box(x, 0, -0.18, x + 0.15, 0.4, 0.18, MED.dressedB);
  t.box(-0.8, 0.4, -0.24, 0.8, 0.48, 0.24, MED.dressed);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a boat's inside at the water line (the hull's inner face), as world triangles: where the sea must not show */
export function boatDry(at: { x: number; y: number; z: number; yaw: number }): number[] {
  const Lh = 2.3, N = 16, out: number[] = [], c = Math.cos(at.yaw), s = Math.sin(at.yaw), y = at.y + 0.012;
  const half = (x: number) => 0.8 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / Lh, 2.2)), 0.55) * (0.55 + 0.45 * (0.3 / 0.76)) - 0.02;
  const W = (x: number, z: number) => [at.x + x * c + z * s, y, at.z - x * s + z * c];
  for (let i = 0; i < N; i++) {
    const x0 = -Lh + (i * 2 * Lh) / N, x1 = x0 + (2 * Lh) / N, a = Math.max(0, half(x0)), b = Math.max(0, half(x1));
    if (a + b <= 0) continue;
    out.push(...W(x0, -a), ...W(x1, -b), ...W(x1, b), ...W(x0, -a), ...W(x1, b), ...W(x0, a));
  }
  return out;
}

/**
 * One eighth of the round naval harbour's ring of ship sheds (after Carthage's: a covered colonnade all round the
 * basin, each bay a slip for a boat), in its own space: x points out from the harbour's middle through the arc's
 * middle, the origin on the arc at radius (r0 + r1) / 2. Columns of dressed stone along the water side (r0), a
 * plastered back wall (r1, with a gateway in its middle when `gate`), a lean-to roof of barrel tiles between them on
 * beams, a stone floor. Turn copies by eighths round the harbour's middle.
 */
export function shipSheds(r0: number, r1: number, gate = false): Part[] {
  const t = new Tris(2, true), A = Math.PI / 4, rm = (r0 + r1) / 2, NB = 6, H0 = 3.5, H1 = 4.5;
  const P = (r: number, q: number, y: number): V3 => [r * Math.cos(q) - rm, y, r * Math.sin(q)];
  const qs = Array.from({ length: NB + 1 }, (_, i) => -A / 2 + (i * A) / NB);
  const wall = MED.white, cols = [MED.dressed, MED.dressedB];
  // the back wall, panel by panel (a gateway through the middle panel)
  for (let i = 0; i < NB * 2; i++) {
    const q0 = -A / 2 + (i * A) / (NB * 2), q1 = q0 + A / (NB * 2), qm = (q0 + q1) / 2, L = r1 * (q1 - q0);
    const out: V3 = [Math.cos(qm), 0, Math.sin(qm)], al: V3 = [-Math.sin(qm), 0, Math.cos(qm)];
    const mid = (y0: number, y1: number, c: RGB) => { const p = P(r1 - 0.25, qm, (y0 + y1) / 2); t.obox(p, al, [0, 1, 0], out, [L / 2 + 0.03, (y1 - y0) / 2, 0.25], c); };
    if (gate && (i === NB - 1 || i === NB)) { mid(2.6, H1 + 0.2, wall); continue; }
    mid(-0.3, 0.35, MED.base); mid(0.35, H1 + 0.2, wall);
  }
  // the water side: a column at every bay, a beam along them
  for (let i = 0; i <= NB; i++) {
    const q = qs[i]!, p = P(r0 + 0.3, q, 0), al: V3 = [-Math.sin(q), 0, Math.cos(q)], out: V3 = [Math.cos(q), 0, Math.sin(q)];
    t.obox([p[0], 0.1, p[2]], al, [0, 1, 0], out, [0.3, 0.1, 0.3], MED.dressedB);
    t.obox([p[0], H0 / 2, p[2]], al, [0, 1, 0], out, [0.19, H0 / 2, 0.19], cols[i % 2]!);
    t.obox([p[0], H0 - 0.08, p[2]], al, [0, 1, 0], out, [0.27, 0.08, 0.27], MED.dressed);
  }
  for (let i = 0; i < NB; i++) {
    const qm = (qs[i]! + qs[i + 1]!) / 2, L = (r0 + 0.3) * (qs[i + 1]! - qs[i]!), al: V3 = [-Math.sin(qm), 0, Math.cos(qm)], out: V3 = [Math.cos(qm), 0, Math.sin(qm)];
    const p = P(r0 + 0.3, qm, H0 + 0.12);
    t.obox(p, al, [0, 1, 0], out, [L / 2 + 0.2, 0.12, 0.2], MED.beam);
    // rafters from the beam up to the wall, the roof of tiles on them: channel rows and cover rows by turns
    const run = r1 - r0 + 0.3, rise = H1 - H0, sl = Math.hypot(run, rise), up: V3 = [out[0] * run / sl, rise / sl, out[2] * run / sl];
    const nrm: V3 = [-out[0] * rise / sl, run / sl, -out[2] * rise / sl];
    for (const f of [0.02, 0.5]) {
      const q = qs[i]! + (qs[i + 1]! - qs[i]!) * f, c = P((r0 + r1) / 2, q, (H0 + H1) / 2 + 0.15), al2: V3 = [-Math.sin(q), 0, Math.cos(q)];
      t.obox([c[0] - nrm[0] * 0.12, c[1] - nrm[1] * 0.12, c[2] - nrm[2] * 0.12], up, nrm, al2, [sl / 2 + 0.1, 0.08, 0.06], MED.beam);
    }
    const rows = Math.max(4, Math.round((r0 * (qs[i + 1]! - qs[i]!)) / 0.3));
    for (let k = 0; k < rows; k++) {
      const q = qs[i]! + ((k + 0.5) / rows) * (qs[i + 1]! - qs[i]!), c = P((r0 + r1) / 2 - 0.1, q, (H0 + H1) / 2 + 0.3), al2: V3 = [-Math.sin(q), 0, Math.cos(q)];
      const w = (r0 + r1) / 2 * (qs[i + 1]! - qs[i]!) / rows;
      t.obox(k % 2 ? [c[0] + nrm[0] * 0.05, c[1] + nrm[1] * 0.05, c[2] + nrm[2] * 0.05] : c, up, nrm, al2, [sl / 2 + 0.25, k % 2 ? 0.06 : 0.035, w / 2 + (k % 2 ? 0.02 : 0)],
        k % 2 ? [MED.tileA, MED.tileC, MED.tileB][k % 3]! : MED.channel);
    }
  }
  // the floor of stone slabs under the roof
  t.hide = true;
  for (let i = 0; i < NB; i++) {
    const qm = (qs[i]! + qs[i + 1]!) / 2, al: V3 = [-Math.sin(qm), 0, Math.cos(qm)], out: V3 = [Math.cos(qm), 0, Math.sin(qm)], L = r1 * (qs[i + 1]! - qs[i]!);
    t.obox(P(rm - 0.2, qm, -0.25), al, [0, 1, 0], out, [L / 2, 0.25, (r1 - r0) / 2], MED.screed);
  }
  t.hide = false;
  for (let i = 0; i < NB; i++) {
    const qm = (qs[i]! + qs[i + 1]!) / 2, al: V3 = [-Math.sin(qm), 0, Math.cos(qm)], out: V3 = [Math.cos(qm), 0, Math.sin(qm)], L = rm * (qs[i + 1]! - qs[i]!);
    for (let k = 0; k < 3; k++) { const r = r0 + 0.2 + (k + 0.5) * ((r1 - 0.5 - r0 - 0.2) / 3); t.obox(P(r, qm, 0.0), al, [0, 1, 0], out, [L / 2 - 0.01, 0.015, (r1 - 0.5 - r0 - 0.2) / 6 - 0.01], k % 2 ? MED.slab : MED.slabB); }
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a low dry-stone wall along a path (the cliff path's), `len` long along x: two faces of rough blocks and a row of copes */
export function lowWall(len: number, seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), cs = [MED.stoneA, MED.stoneB, MED.stoneC, MED.stoneD];
  for (let y = 0, k = 0; y < 0.45; y += 0.15, k++) for (let x = -len / 2 + (k % 2) * 0.2; x < len / 2 - 0.05; ) {
    const L = Math.min(len / 2 - x, 0.3 + r() * 0.35);
    t.box(x + 0.01, y, -0.24, x + L - 0.01, y + 0.15, 0.24, cs[Math.floor(r() * 4)]!);
    x += L;
  }
  for (let x = -len / 2; x < len / 2 - 0.05; x += 0.4) t.box(x + 0.01, 0.45, -0.27, Math.min(len / 2, x + 0.4) - 0.01, 0.6, 0.27, r() < 0.5 ? MED.dressed : MED.dressedB);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a rock outcrop: a few lumpy boulders leaning together, a cushion of grass on top */
export function outcrop(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), cs = [hex("#a1774f"), hex("#8f6a47"), hex("#b48a60"), hex("#9b9389")];
  for (let k = 0; k < 5; k++) {
    const a = r() * Math.PI * 2, d = k ? 0.6 + r() * 0.8 : 0, s = k ? 0.6 + r() * 0.5 : 1.2;
    const c = cs[Math.floor(r() * 4)]!, c2 = cs[Math.floor(r() * 4)]!;
    t.ellipsoid(Math.cos(a) * d, s * 0.7, Math.sin(a) * d, s, s * 0.9, s * 0.8, r() * 3, 8, (lat, lon) => ((lat * 5 + lon * 3) % 1 < 0.5 ? c : c2));
  }
  t.ellipsoid(0, 1.95, 0, 0.9, 0.18, 0.8, 0, 8, () => hex("#6f9a45"));
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}
