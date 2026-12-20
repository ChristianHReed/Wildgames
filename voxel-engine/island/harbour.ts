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
export function boat(seed: number, top: RGB, o: { oars?: boolean; net?: boolean } = {}): Part[] {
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
  if (o.oars !== false) for (const z of [-0.18, 0.18]) { t.box(-1.4, 0.24, z - 0.025, 1.45, 0.27, z + 0.025, H.joist); t.box(1.1, 0.235, z - 0.07, 1.45, 0.255, z + 0.07, H.joist); }
  if (o.net !== false) t.ellipsoid(-1.55 + r() * 0.2, -0.2, 0, 0.42, 0.18, 0.28, r(), 8, (lat) => (lat < 0.5 ? H.net : H.rope));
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
  // no back: sat on from either long side (game/seats.ts)
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid, fit: { seats: [{ p: [0, 0.48, 0], hx: 0.8, hz: 0.24, h: 0.48, kind: "bench" }] } }];
}

/** a boat's inside at the water line (the hull's inner face), as world triangles: where the sea must not show */
export function boatDry(at: { x: number; y: number; z: number; yaw: number; scale?: number }): number[] {
  const k = at.scale ?? 1, Lh = 2.3, N = 16, out: number[] = [], c = Math.cos(at.yaw) * k, s = Math.sin(at.yaw) * k, y = at.y + 0.012;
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
 * One sector of a ring of ship sheds (after the naval harbour of Carthage: every slip a covered bay with a boat
 * drawn up in it, bow to the water). The same piece makes the big ring round the basin (water inside, `rw` < `rb`)
 * and the ring round the island in the middle (water outside, `rw` > `rb`).
 * In its own space: x points out from the harbour's middle through the sector's middle, the origin on the arc at
 * radius (rw + rb) / 2, y = 0 the quay. `span` radians of arc, `bays` slips. Columns of dressed stone along the water
 * (at rw), a plastered back wall (at rb), a lean-to roof of barrel tiles on rafters between them, falling to the
 * water; timber rails down each slip and low stone walls between slips, the slip floor at `floor` (the ground's).
 * With `gate` the middle of the sector is a gateway: no wall, column or slips, the way through to a causeway.
 * Turn copies round the harbour's middle.
 */
export function slipSheds(o: { rw: number; rb: number; span: number; bays: number; gate?: boolean; h0?: number; h1?: number; floor?: number }): Part[] {
  const t = new Tris(2, true), { rw, rb, span: A, bays: NB } = o, d = Math.sign(rb - rw), rm = (rw + rb) / 2;
  const H0 = o.h0 ?? 3.3, H1 = o.h1 ?? 4.6, FY = o.floor ?? -0.4, run = Math.abs(rb - rw);
  const P = (r: number, q: number, y: number): V3 => [r * Math.cos(q) - rm, y, r * Math.sin(q)];
  const tan = (q: number): V3 => [-Math.sin(q), 0, Math.cos(q)], rad = (q: number): V3 => [Math.cos(q), 0, Math.sin(q)];
  const qs = Array.from({ length: NB + 1 }, (_, i) => -A / 2 + (i * A) / NB);
  const gateBay = (i: number) => !!o.gate && (i === Math.floor((NB - 1) / 2) || i === Math.ceil((NB - 1) / 2) || NB <= 2);
  const gateEdge = (i: number) => !!o.gate && i > 0 && i < NB && gateBay(i - 1) && gateBay(i);
  const up: V3 = [0, 1, 0], wallC = MED.white;
  // the back wall, half a bay a panel (the gateway's panels keep only a lintel)
  for (let i = 0; i < NB * 2; i++) {
    const q0 = -A / 2 + (i * A) / (NB * 2), q1 = q0 + A / (NB * 2), qm = (q0 + q1) / 2, L = rb * (q1 - q0), r = rb - d * 0.25;
    const mid = (y0: number, y1: number, c: RGB) => { const p = P(r, qm, (y0 + y1) / 2); t.obox(p, tan(qm), up, rad(qm), [L / 2 + 0.03, (y1 - y0) / 2, 0.25], c); };
    if (o.gate && (i === NB - 1 || i === NB)) { mid(2.9, H1 + 0.25, wallC); continue; }
    mid(FY - 0.2, 0.35, MED.base); mid(0.35, H1 + 0.25, wallC);
    mid(H1 + 0.25, H1 + 0.4, MED.dressed); // coping
  }
  // the water side: a column at every slip's edge, on a plinth, with a capital; a beam along them
  for (let i = 0; i <= NB; i++) {
    if (gateEdge(i)) continue;
    const q = qs[i]!, p = P(rw + d * 0.35, q, 0);
    t.obox([p[0], FY + 0.15, p[2]], tan(q), up, rad(q), [0.3, 0.15, 0.3], MED.dressedB);
    t.obox([p[0], (FY + 0.3 + H0) / 2, p[2]], tan(q), up, rad(q), [0.19, (H0 - FY - 0.3) / 2, 0.19], i % 2 ? MED.dressed : MED.dressedB);
    t.obox([p[0], H0 - 0.08, p[2]], tan(q), up, rad(q), [0.27, 0.08, 0.27], MED.dressed);
    // a low wall between this slip and the next, from the column back to the wall
    if (i > 0 && i < NB) { const c = P(rw + d * (0.6 + (run - 0.6) / 2), q, FY + 0.3); t.obox(c, rad(q), up, tan(q), [(run - 0.6) / 2, 0.3, 0.16], MED.stoneB); }
  }
  for (let i = 0; i < NB; i++) {
    const qm = (qs[i]! + qs[i + 1]!) / 2, L = (rw + d * 0.35) * (qs[i + 1]! - qs[i]!);
    t.obox(P(rw + d * 0.35, qm, H0 + 0.12), tan(qm), up, rad(qm), [L / 2 + 0.2, 0.12, 0.2], MED.beam);
    // the slip: two timber rails down to the water
    if (!gateBay(i)) for (const off of [-0.42, 0.42]) {
      const q = qm + off / rm, c = P(rw + d * (0.2 + (run - 0.8) / 2), q, FY + 0.06);
      t.obox(c, rad(q), up, tan(q), [(run - 0.8) / 2, 0.06, 0.08], MED.beam);
    }
  }
  // rafters and the roof: it rises from the water side (overhanging the columns) to the back wall
  const r0 = rw - d * 0.35, len = run + 0.35, rise = H1 - H0, sl = Math.hypot(len, rise);
  const roofAt = (q: number, f: number, lift: number) => {
    const u: V3 = [rad(q)[0] * d * len / sl, rise / sl, rad(q)[2] * d * len / sl], n: V3 = [-rad(q)[0] * d * rise / sl, len / sl, -rad(q)[2] * d * rise / sl];
    const r = r0 + d * len * f, c = P(r, q, H0 + 0.24 + rise * f);
    return { u, n, c: [c[0] + n[0] * lift, c[1] + n[1] * lift, c[2] + n[2] * lift] as V3 };
  };
  for (let i = 0; i < NB * 2; i++) {
    const q = -A / 2 + (i * A) / (NB * 2) + (i ? 0 : 0.004), { u, n, c } = roofAt(q, 0.5, -0.14);
    t.obox(c, u, n, tan(q), [sl / 2, 0.09, 0.06], MED.beam);
  }
  const wmax = Math.max(rw, rb) * (A / NB);
  for (let i = 0; i < NB; i++) {
    const rows = Math.max(4, Math.round(wmax / 0.3));
    for (let k = 0; k < rows; k++) {
      const q = qs[i]! + ((k + 0.5) / rows) * (qs[i + 1]! - qs[i]!), cover = k % 2 === 1, { u, n, c } = roofAt(q, 0.5, cover ? 0.05 : 0);
      t.obox(c, u, n, tan(q), [sl / 2 + 0.05, cover ? 0.06 : 0.035, wmax / rows / 2 + (cover ? 0.03 : 0.01)], cover ? [MED.tileA, MED.tileC, MED.tileB][k % 3]! : MED.channel);
    }
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * The causeway from the round island to the ring: a stone bridge `len` long along +z from its root, `w` wide, its
 * deck at y = 0 on round arches springing from piers in the water, a low parapet each side.
 */
export function causeway(len: number, w = 2.4): Part[] {
  const t = new Tris(2, true), n = Math.max(2, Math.round(len / 3.6)), sp = len / n, pt = 0.8, rs = (sp - pt) / 2, sy = -0.55 - rs, hw = w / 2;
  const cs = [MED.stoneA, MED.stoneB, MED.stoneC, MED.stoneD];
  for (let k = 0; k <= n; k++) { // piers, with a pointed cutwater each side (not at the ends, which stand on the quays)
    const z = k * sp, z0 = Math.max(0, z - pt / 2), z1 = Math.min(len, z + pt / 2);
    t.box(-hw - 0.1, -2.6, z0, hw + 0.1, -0.4, z1, MED.stoneB);
    if (k > 0 && k < n) for (const sg of [-1, 1]) t.obox([sg * (hw + 0.35), -1.4, z], [0.7071, 0, 0.7071], [0, 1, 0], [-0.7071, 0, 0.7071], [0.32, 1.2, 0.32], MED.stoneD);
  }
  for (let k = 0; k < n; k++) { // the vault over each span, in strips: from the deck down to the arch
    const zc = k * sp + sp / 2;
    for (let z = zc - rs; z < zc + rs - 1e-6; z += 0.2) {
      const zm = z + 0.1, yi = sy + Math.sqrt(Math.max(0, rs * rs - (zm - zc) ** 2));
      t.box(-hw - 0.1, yi, z, hw + 0.1, -0.4, Math.min(zc + rs, z + 0.2), cs[(k * 7 + Math.round(z * 5)) % 4]!);
      // voussoirs: a ring of dressed stone round the arch's face
      for (const sg of [-1, 1]) t.box(sg > 0 ? hw + 0.1 : -hw - 0.13, yi - 0.02, z, sg > 0 ? hw + 0.13 : -hw - 0.1, yi + 0.3, Math.min(zc + rs, z + 0.2), MED.dressed);
    }
  }
  // deck of slabs, a parapet each side with a coping
  for (let z = 0, k = 0; z < len - 1e-6; z += 0.6, k++) t.box(-hw, -0.4, z, hw, 0, Math.min(len, z + 0.6), k % 2 ? MED.slab : MED.slabB);
  for (const sg of [-1, 1]) {
    const x0 = sg > 0 ? hw - 0.05 : -hw - 0.2, x1 = x0 + 0.25;
    t.box(x0, -0.4, 0, x1, 0.55, len, MED.stoneA);
    t.box(x0 - 0.03, 0.55, 0, x1 + 0.03, 0.66, len, MED.dressed);
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** the harbour chain across the mouth, `len` along x: oval iron links by turns flat and upright, sagging `sag` in the middle */
export function harbourChain(len: number, sag: number): Part[] {
  const t = new Tris(2, true), L = 0.32, n = Math.round(len / L), dl = len / n;
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i + 0.5) * dl, y = -sag * (1 - (2 * x / len) ** 2), flat = i % 2 === 0, w = 0.1, b = 0.025;
    if (flat) { t.box(x - dl / 2 - 0.03, y - b, -w, x + dl / 2 + 0.03, y + b, -w + 2 * b, MED.iron); t.box(x - dl / 2 - 0.03, y - b, w - 2 * b, x + dl / 2 + 0.03, y + b, w, MED.iron); }
    else { t.box(x - dl / 2 - 0.03, y - w, -b, x + dl / 2 + 0.03, y - w + 2 * b, b, MED.iron); t.box(x - dl / 2 - 0.03, y + w - 2 * b, -b, x + dl / 2 + 0.03, y + w, b, MED.iron); }
  }
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * A heap of cargo on a quay or a warehouse floor (~2 x 1.5 m): crates of boards with corner battens, sacks, and
 * amphorae in a rack.
 */
export function cargo(seed: number): Part[] {
  const r = rng(seed), t = new Tris(2, true), sack = hex("#cdb991"), sackB = hex("#bba77c"), clay = hex("#b8693f"), clayB = hex("#a65c36");
  const crate = (x: number, y: number, z: number, s: number) => {
    for (const a of [0, 1]) for (let k = 0; k < 4; k++) { // boards on the four sides
      const f0 = -s / 2 + (k * s) / 4 + 0.008, f1 = f0 + s / 4 - 0.016, c = (k + a) % 2 ? H.deck : H.deckB;
      for (const sg of [-1, 1]) if (a) t.box(x + f0, y + 0.01, z + sg * s / 2 - 0.02, x + f1, y + s - 0.01, z + sg * s / 2 + 0.02, c);
        else t.box(x + sg * s / 2 - 0.02, y + 0.01, z + f0, x + sg * s / 2 + 0.02, y + s - 0.01, z + f1, c);
    }
    t.box(x - s / 2 + 0.02, y + s - 0.03, z - s / 2 + 0.02, x + s / 2 - 0.02, y + s, z + s / 2 - 0.02, H.deckB); // lid
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) t.box(x + sx * s / 2 - 0.04, y, z + sz * s / 2 - 0.04, x + sx * s / 2 + 0.04, y + s, z + sz * s / 2 + 0.04, H.joist);
  };
  crate(-0.5, 0, -0.3, 0.7); crate(0.25, 0, -0.35, 0.6); crate(-0.45, 0.7, -0.3, 0.55);
  for (let k = 0; k < 4; k++) t.ellipsoid(-0.6 + k * 0.38 + r() * 0.05, 0.16, 0.45, 0.2, 0.17, 0.3, r(), 8, (lat) => (lat < 0.5 ? sack : sackB));
  t.ellipsoid(-0.4, 0.45, 0.45, 0.2, 0.15, 0.3, r(), 8, () => sackB);
  // amphorae leaning in a wooden rack
  t.box(0.65, 0.35, -0.7, 0.72, 0.42, 0.75, H.joist); for (const z of [-0.7, 0.7]) t.box(0.62, 0, z - 0.04, 0.72, 0.42, z + 0.04, H.joist);
  for (let k = 0; k < 4; k++) {
    const z = -0.5 + k * 0.33, c = k % 2 ? clay : clayB;
    t.ellipsoid(0.85, 0.42, z, 0.15, 0.3, 0.15, 0, 8, () => c);
    t.cylinder("y", 0.85, 0.8, z, 0.055, 0.22, 8, c); t.cylinder("y", 0.85, 0.12, z, 0.05, 0.18, 6, c);
    for (const sg of [-1, 1]) t.box(0.85 - 0.015, 0.68, z + sg * 0.05, 0.85 + 0.015, 0.86, z + sg * 0.11, c);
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
