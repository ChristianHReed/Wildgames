/**
 * Built things: the farmhouse and the pickup are made the way real ones are, not filled in.
 *
 * The house stands on a block foundation with a sill plate, 2x6 floor joists and a plywood subfloor. Its walls
 * are 2x4 studs 16 in (40.6 cm) apart on a bottom plate under a doubled top plate, with king and jack studs,
 * headers and cripples around every window and the door. Outside the studs is OSB sheathing and lap siding;
 * inside is drywall, and the ceiling is drywall under 2x6 ceiling joists. The roof is 2x8 rafters on a ridge
 * board, under sheathing and shingles; the gable ends are framed, sheathed and sided. The porch is a deck on
 * joists, posts, a beam and a rafter roof.
 *
 * The truck is a ladder frame with leaf springs, two axles (a differential on the rear one), a driveshaft,
 * an engine and gearbox, wheels (tyre, rim, hub), and a body of panels on top: hood, fenders with wheel
 * arches, a cab with doors, glass, a dash, a steering wheel and a bench seat, and a bed with wheel wells.
 *
 * Every piece is real size. The world grid is 10 cm at its finest, so a stud is smaller than one grid cell: a
 * thing breaks in whole grid cubes, but what a cube cuts through is drawn at a third of a cell (3.3 cm), from
 * the list of pieces, and the cavities between them stay hollow. Pieces nobody can see while the thing is whole
 * (studs, joists, sheathing) are left out of what is drawn until it is opened up.
 */
import { Tris, C, type Part } from "./farm-scene";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];
const hex = (h: string): RGB => {
  const n = parseInt(h.replace("#", ""), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const M = {
  lumber: hex("#d9b98c"), lumberB: hex("#cfae7f"), osb: hex("#bf9a5e"), drywall: hex("#dcdad2"), ply: hex("#c4a272"),
  floor: hex("#9a6a40"), concrete: hex("#8f8c86"), flue: hex("#2a2422"), sash: hex("#fbfaf4"),
  engine: hex("#4a4e54"), seat: hex("#5b4433"), dash: hex("#2f3134"), drum: hex("#3b3b3e"), radiator: hex("#3a3d40"), exhaust: hex("#6d6a66"),
};

/**
 * Mark the faces nobody can see while the thing is whole: a face whose outside (a few millimetres out, at its
 * corners and its middle) is inside some other piece, like the back of a siding board against the sheathing or
 * the top of one board under the next. They are still there to be seen when the thing is broken open.
 */
export function cullCovered(t: Tris) {
  const vol = t.vol, B = 0.5, cells = new Map<number, number[]>(), at = (i: number, j: number, k: number) => ((i + 4096) * 8192 + j + 4096) * 8192 + k + 4096;
  vol.forEach((p, n) => {
    const l = [0, 0, 0], u = [0, 0, 0];
    for (let ax = 0; ax < 3; ax++) {
      const r = Math.abs(p.a[ax]!) * p.h[0]! + Math.abs(p.b[ax]!) * p.h[1]! + Math.abs(p.n[ax]!) * p.h[2]!;
      l[ax] = Math.floor((p.c[ax]! - r) / B); u[ax] = Math.floor((p.c[ax]! + r) / B);
    }
    for (let i = l[0]!; i <= u[0]!; i++) for (let j = l[1]!; j <= u[1]!; j++) for (let k = l[2]!; k <= u[2]!; k++) {
      const key = at(i, j, k); let c = cells.get(key); if (!c) cells.set(key, (c = [])); c.push(n);
    }
  });
  const inPiece = (n: number, x: number, y: number, z: number) => {
    const p = vol[n]!, dx = x - p.c[0]!, dy = y - p.c[1]!, dz = z - p.c[2]!, e = 1e-4;
    const s = (dx * p.a[0]! + dy * p.a[1]! + dz * p.a[2]!) / (p.h[0]! + e), q = (dx * p.b[0]! + dy * p.b[1]! + dz * p.b[2]!) / (p.h[1]! + e), w = (dx * p.n[0]! + dy * p.n[1]! + dz * p.n[2]!) / (p.h[2]! + e);
    return p.k === 0 ? Math.abs(s) <= 1 && Math.abs(q) <= 1 && Math.abs(w) <= 1 : p.k === 1 ? s * s + q * q <= 1 && Math.abs(w) <= 1 : s * s + q * q + w * w <= 1;
  };
  let last = -1; // (the piece that covered the last point asked about most often covers the next one too)
  const covered = (own: number, x: number, y: number, z: number) => {
    if (last >= 0 && last !== own && inPiece(last, x, y, z)) return true;
    const l = cells.get(at(Math.floor(x / B), Math.floor(y / B), Math.floor(z / B)));
    if (l) for (const n of l) if (n !== own && inPiece(n, x, y, z)) { last = n; return true; }
    return false;
  };
  const a = t.a;
  for (let i = 0, f = 0; i < a.length; i += 18, f++) {
    if (t.hid[f]) continue;
    const v = [0, 6, 12].map((o) => [a[i + o]!, a[i + o + 1]!, a[i + o + 2]!]);
    const cx = (v[0]![0]! + v[1]![0]! + v[2]![0]!) / 3, cy = (v[0]![1]! + v[1]![1]! + v[2]![1]!) / 3, cz = (v[0]![2]! + v[1]![2]! + v[2]![2]!) / 3;
    const u = [v[1]![0]! - v[0]![0]!, v[1]![1]! - v[0]![1]!, v[1]![2]! - v[0]![2]!], w = [v[2]![0]! - v[0]![0]!, v[2]![1]! - v[0]![1]!, v[2]![2]! - v[0]![2]!];
    let nx = u[1]! * w[2]! - u[2]! * w[1]!, ny = u[2]! * w[0]! - u[0]! * w[2]!, nz = u[0]! * w[1]! - u[1]! * w[0]!;
    const L = Math.hypot(nx, ny, nz), own = t.own[f]!;
    if (L < 1e-12 || own < 0) continue;
    nx /= L; ny /= L; nz /= L;
    const d = 0.003;
    if (inPiece(own, cx + nx * d, cy + ny * d, cz + nz * d)) { nx = -nx; ny = -ny; nz = -nz; } // face the outside of its own piece
    if (!covered(own, cx + nx * d, cy + ny * d, cz + nz * d)) continue; // (most faces are open in the middle: done)
    // the corners (pulled 2 mm toward the middle) and the middle, just outside the face
    const pts = [...v.map((p) => { const dx = cx - p[0]!, dy = cy - p[1]!, dz = cz - p[2]!, l = Math.hypot(dx, dy, dz) || 1; return [p[0]! + (dx / l) * 0.002, p[1]! + (dy / l) * 0.002, p[2]! + (dz / l) * 0.002]; }), [cx, cy, cz]];
    if (pts.every((p) => covered(own, p[0]! + nx * d, p[1]! + ny * d, p[2]! + nz * d))) t.hid[f] = 1;
  }
}

// ───────────────────────── the farmhouse ─────────────────────────

/** lumber: thickness of a 2-by, and the depth of a 2x4, 2x6, 2x8 (actual sizes, metres) */
const T = 0.038, D4 = 0.089, D6 = 0.14, D8 = 0.184, OC = 0.406;
/** siding, sheathing and drywall thickness */
const SID = 0.015, SHE = 0.011, DRY = 0.013;
/**
 * Outer face of the framing, and the outside of the siding (±W in x, ±D in z). A 10 cm grid line (x ±3.4,
 * z ±2.4) runs through the studs, with the sheathing and the drywall each more than a third of a cell from it,
 * so one break from either side takes off the skin and half the studs, and leaves the stud ends and the open
 * bays between them to see.
 */
const FX = 3.44, FZ = 2.44, W = FX + SHE + SID, D = FZ + SHE + SID;
/** floor top, wall top (top of the top plates), roof pitch (rise per run), eave and gable overhangs */
const Y0 = 0.3, H = 3.3, PITCH = 0.8, OV = 0.45, OVG = 0.3;
const COS = 1 / Math.hypot(1, PITCH), SIN = PITCH * COS;

type Side = "+z" | "-z" | "+x" | "-x";
/** a rough opening in a wall: along the wall a0..a1, height y0..y1 */
type Hole = { a0: number; a1: number; y0: number; y1: number };

export function builtHouse(): Part[] {
  const t = new Tris(2.0, true);
  /**
   * A box on a wall. a runs along the wall (x on the ±z walls, z on the ±x walls); n runs out of the house,
   * 0 at the inside face of the studs and D4 at the outside face of the framing.
   */
  const wb = (s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, c: RGB, top?: RGB) => {
    if (a1 - a0 < 1e-4 || y1 - y0 < 1e-4 || n1 - n0 < 1e-5) return;
    if (s === "+z") t.box(a0, y0, FZ - D4 + n0, a1, y1, FZ - D4 + n1, c, top);
    else if (s === "-z") t.box(a0, y0, -(FZ - D4 + n1), a1, y1, -(FZ - D4 + n0), c, top);
    else if (s === "+x") t.box(FX - D4 + n0, y0, a0, FX - D4 + n1, y1, a1, c, top);
    else t.box(-(FX - D4 + n1), y0, a0, -(FX - D4 + n0), y1, a1, c, top);
  };
  /** a flat layer (drywall, sheathing, a row of siding) over a0..a1 x y0..y1 with the openings cut out */
  const panel = (s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, c: RGB, holes: Hole[]) => {
    const cuts = [a0, a1, ...holes.flatMap((h) => [h.a0, h.a1])].filter((v) => v >= a0 && v <= a1).sort((p, q) => p - q);
    for (let i = 0; i + 1 < cuts.length; i++) {
      const p = cuts[i]!, q = cuts[i + 1]!, m = (p + q) / 2;
      if (q - p < 1e-4) continue;
      const over = holes.filter((h) => h.a0 <= m && h.a1 >= m && h.y1 > y0 && h.y0 < y1).sort((u, v) => u.y0 - v.y0);
      let y = y0;
      for (const h of over) { wb(s, p, q, y, Math.max(y, h.y0), n0, n1, c); y = Math.max(y, h.y1); }
      wb(s, p, q, y, y1, n0, n1, c);
    }
  };
  /** studs, plates, and king/jack studs, a header, a sill and cripples around each opening */
  const frame = (s: Side, a0: number, a1: number, holes: Hole[]) => {
    t.hide = true;
    const L = M.lumber, L2 = M.lumberB, top = H - 2 * T;
    // bottom plate (none across a door), doubled top plate
    panel(s, a0, a1, Y0, Y0 + T, 0, D4, L2, holes.filter((h) => h.y0 <= Y0 + 1e-6).map((h) => ({ ...h, a0: h.a0 - T, a1: h.a1 + T })));
    wb(s, a0, a1, top, top + T, 0, D4, L2); wb(s, a0, a1, top + T, H, 0, D4, L);
    const busy = (p: number) => holes.some((h) => p + T > h.a0 - 2 * T - 0.01 && p < h.a1 + 2 * T + 0.01);
    const studs = [a0, a1 - T];
    for (let p = a0 + OC - T / 2; p < a1 - T - 0.1; p += OC) studs.push(p);
    for (const p of studs) if (!busy(p)) wb(s, p, p + T, Y0 + T, top, 0, D4, L);
    for (const h of holes) {
      for (const [k, j] of [[h.a0 - 2 * T, h.a0 - T], [h.a1 + T, h.a1]] as const) {
        wb(s, Math.min(k, k + T), Math.max(k, k + T), Y0 + T, top, 0, D4, L); // king
        wb(s, Math.min(j, j + T), Math.max(j, j + T), Y0 + T, h.y1, 0, D4, L2); // jack
      }
      wb(s, h.a0 - T, h.a1 + T, h.y1, Math.min(top, h.y1 + D8), 0, D4, L2); // header (a doubled 2x8)
      if (h.y0 > Y0 + 0.05) wb(s, h.a0, h.a1, h.y0 - T, h.y0, 0, D4, L2); // rough sill
      for (let p = a0 + OC - T / 2; p < a1 - T; p += OC) if (p + T > h.a0 && p < h.a1) {
        wb(s, p, p + T, h.y1 + D8, top, 0, D4, L); // cripples above
        if (h.y0 > Y0 + 0.05) wb(s, p, p + T, Y0 + T, h.y0 - T, 0, D4, L); // and below
      }
    }
    t.hide = false;
  };
  /** the outside of a wall: sheathing, then lap siding in 20 cm rows, each with a lip at its foot */
  const OUT = D4 + SHE + SID;
  const skin = (s: Side, sa: number, ya: number, yb: number, holes: Hole[], width: (y: number) => number = () => sa) => {
    t.hide = true;
    for (let y = ya; y < yb - 1e-6; y += 0.4) { const w = width(Math.min(yb, y + 0.4)) - SID; if (w > 0) panel(s, -w, w, y, Math.min(yb, y + 0.4), D4, D4 + SHE, M.osb, holes); }
    t.hide = false;
    for (let y = ya, i = 0; y < yb - 1e-6; y += 0.2, i++) {
      const y1 = Math.min(yb, y + 0.2), w = width(y1), c = i % 2 ? C.sidingB : C.siding;
      if (w <= 0) continue;
      panel(s, -w, w, y + 0.025, y1, D4 + SHE, OUT - 0.006, c, holes);
      panel(s, -w, w, y, Math.min(y1, y + 0.025), D4 + SHE, OUT, c, holes); // the board's thick lower edge
    }
  };
  const inner = (s: Side) => (s === "+z" || s === "-z" ? FX - D4 : FZ - D4 - DRY);

  // openings: windows (sill 1.3, head 2.5) and the front door
  const win = (a: number, y0 = 1.3, y1 = 2.5, w = 1.0): Hole => ({ a0: a - w / 2, a1: a + w / 2, y0, y1 });
  const DOOR: Hole = { a0: -0.5, a1: 0.5, y0: Y0, y1: 2.5 };
  const holes: Record<Side, Hole[]> = {
    "+z": [win(-2.2), win(2.2), DOOR],
    "-z": [win(-1.8), win(1.8), win(0, 1.6, 2.4, 0.6)],
    "+x": [win(-0.9), win(0.9)],
    "-x": [win(0)],
  };

  // ── foundation, sill, floor ──
  for (const [x0, z0, x1, z1] of [[-W - 0.01, -D - 0.01, W + 0.01, -D + 0.19], [-W - 0.01, D - 0.19, W + 0.01, D + 0.01], [-W - 0.01, -D + 0.19, -W + 0.19, D - 0.19], [W - 0.19, -D + 0.19, W + 0.01, D - 0.19]] as const)
    t.box(x0, -0.2, z0, x1, 0.1, z1, C.stone);
  t.hide = true;
  for (const [x0, z0, x1, z1] of [[-FX, -FZ, FX, -FZ + D6], [-FX, FZ - D6, FX, FZ], [-FX, -FZ + D6, -FX + D6, FZ - D6], [FX - D6, -FZ + D6, FX, FZ - D6]] as const)
    t.box(x0, 0.1, z0, x1, 0.1 + T, z1, M.lumberB); // sill plate
  const FJ = 0.1 + T, FT = 0.278; // joists from the sill to under the subfloor
  t.box(-FX, FJ, -FZ, FX, FT, -FZ + T, M.lumber); t.box(-FX, FJ, FZ - T, FX, FT, FZ, M.lumber); // rim joists
  for (let x = -FX; x < FX - 1e-6; x += OC) t.box(Math.min(x, FX - T), FJ, -FZ + T, Math.min(x, FX - T) + T, FT, FZ - T, M.lumber);
  t.box(FX - T, FJ, -FZ + T, FX, FT, FZ - T, M.lumber);
  t.hide = false;
  t.box(-FX, FT, -FZ, FX, Y0, FZ, M.ply, M.floor); // subfloor, with the finished floor on top

  // ── walls: framing, drywall inside, sheathing and siding outside ──
  // the front and back walls run the full length; the side walls fit between them
  const sideA = FZ - D4;
  frame("+z", -FX, FX, holes["+z"]); frame("-z", -FX, FX, holes["-z"]);
  frame("+x", -sideA, sideA, holes["+x"]); frame("-x", -sideA, sideA, holes["-x"]);
  for (const s of ["+z", "-z", "+x", "-x"] as const) {
    const a = inner(s);
    panel(s, -a, a, Y0, H - DRY, -DRY, 0, M.drywall, holes[s]);
    const sa = s === "+z" || s === "-z" ? FX + SHE : D;
    skin(s, sa, 0.1, H, holes[s]);
  }
  // corner boards
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const xa = sx * (W - 0.12), xb = sx * (W + 0.02), za = sz * (D - 0.12), zb = sz * (D + 0.02);
    t.box(Math.min(xa, xb), 0.1, Math.min(sz * D, zb), Math.max(xa, xb), H, Math.max(sz * D, zb), C.trim);
    t.box(Math.min(sx * D * 0 + sx * W, xb), 0.1, Math.min(za, zb), Math.max(sx * W, xb), H, Math.max(za, zb), C.trim);
  }

  // ── windows and the door ──
  const wall = (s: Side, a0: number, a1: number, y0: number, y1: number, n0: number, n1: number, c: RGB) => wb(s, a0, a1, y0, y1, n0, n1, c);
  const lining = (s: Side, h: Hole) => { // jambs that line the opening through the wall
    wall(s, h.a0, h.a0 + 0.02, h.y0, h.y1, -DRY, OUT, C.trim); wall(s, h.a1 - 0.02, h.a1, h.y0, h.y1, -DRY, OUT, C.trim);
    wall(s, h.a0, h.a1, h.y1 - 0.02, h.y1, -DRY, OUT, C.trim);
  };
  const windowIn = (s: Side, h: Hole, shutters = true) => {
    lining(s, h);
    wall(s, h.a0, h.a1, h.y0, h.y0 + 0.02, -DRY, OUT, C.trim);
    wall(s, h.a0 - 0.05, h.a1 + 0.05, h.y0 - 0.02, h.y0, -DRY - 0.05, 0, C.trim); // stool inside
    const m = (h.a0 + h.a1) / 2, ga = h.a0 + 0.02, gb = h.a1 - 0.02, gy0 = h.y0 + 0.02, gy1 = h.y1 - 0.02, n0 = D4 * 0.45, n1 = D4 * 0.75;
    wall(s, ga, gb, gy0, gy1, D4 * 0.58, D4 * 0.62, C.glass);
    wall(s, ga, gb, gy0, gy0 + 0.05, n0, n1, M.sash); wall(s, ga, gb, gy1 - 0.05, gy1, n0, n1, M.sash);
    wall(s, ga, ga + 0.05, gy0, gy1, n0, n1, M.sash); wall(s, gb - 0.05, gb, gy0, gy1, n0, n1, M.sash);
    wall(s, m - 0.025, m + 0.025, gy0, gy1, n0, n1, M.sash); // mullion
    wall(s, ga, gb, (gy0 + gy1) / 2 - 0.025, (gy0 + gy1) / 2 + 0.025, n0, n1, M.sash); // meeting rail
    // outside trim, sill and shutters, on the face of the siding
    wall(s, h.a0 - 0.1, h.a1 + 0.1, h.y1, h.y1 + 0.1, OUT, OUT + 0.03, C.trim);
    wall(s, h.a0 - 0.15, h.a1 + 0.15, h.y0 - 0.08, h.y0, OUT - 0.02, OUT + 0.06, C.trim);
    wall(s, h.a0 - 0.1, h.a0, h.y0, h.y1, OUT, OUT + 0.03, C.trim); wall(s, h.a1, h.a1 + 0.1, h.y0, h.y1, OUT, OUT + 0.03, C.trim);
    if (shutters) { wall(s, h.a0 - 0.5, h.a0 - 0.1, h.y0, h.y1, OUT, OUT + 0.03, C.shutter); wall(s, h.a1 + 0.1, h.a1 + 0.5, h.y0, h.y1, OUT, OUT + 0.03, C.shutter); }
  };
  for (const s of ["+z", "-z", "+x", "-x"] as const) for (const h of holes[s]) if (h !== DOOR) windowIn(s, h, h.a1 - h.a0 > 0.8);
  lining("+z", DOOR);
  wall("+z", -0.6, 0.6, 2.5, 2.6, OUT, OUT + 0.03, C.trim); wall("+z", -0.6, -0.5, Y0, 2.5, OUT, OUT + 0.03, C.trim); wall("+z", 0.5, 0.6, Y0, 2.5, OUT, OUT + 0.03, C.trim);
  // the door stands open, swung into the house on its hinges at the left jamb
  const zi = FZ - D4 - DRY;
  t.box(-0.48, Y0 + 0.01, zi - 0.92, -0.44, 2.47, zi, C.door);
  for (const [y0, y1] of [[0.45, 1.3], [1.45, 2.35]] as const) t.box(-0.49, y0, zi - 0.8, -0.48, y1, zi - 0.12, C.woodDark); // panels
  t.box(-0.5, 1.2, zi - 0.84, -0.42, 1.26, zi - 0.78, C.chrome); // knob, both sides

  // ── ceiling and roof ──
  t.box(-(FX - D4), H - DRY, -(FZ - D4), FX - D4, H, FZ - D4, M.drywall); // ceiling drywall
  t.hide = true;
  for (let x = -FX; x < FX; x += OC) { const xa = Math.min(x, FX - T); t.box(xa, H, -FZ, xa + T, H + D6, FZ, M.lumber); } // ceiling joists
  t.hide = false;
  /** rafters: the bottom edge rests on the outside corner of the top plate */
  const yb = (z: number) => H + (FZ - Math.abs(z)) * PITCH;
  const z1 = FZ + OV, rafterV = D8 / COS;
  const sloped = (s: number, x0: number, x1: number, za: number, zb: number, n0: number, n1: number, c: RGB) => { // a piece lying on the roof slope
    const d: V3 = [0, -SIN, s * COS], nrm: V3 = [0, COS, s * SIN], L = (zb - za) / COS, zm = s * (za + zb) / 2;
    const c0: V3 = [(x0 + x1) / 2, yb(zm) + nrm[1] * (n0 + n1) / 2, zm + nrm[2] * (n0 + n1) / 2];
    t.obox(c0, [1, 0, 0], nrm, d, [(x1 - x0) / 2, (n1 - n0) / 2, L / 2], c);
  };
  t.hide = true;
  const rafterXs: number[] = [];
  for (let x = -FX; x < FX - T; x += OC) rafterXs.push(x);
  rafterXs.push(FX - T);
  for (const s of [-1, 1]) for (const x of rafterXs) sloped(s, x, x + T, T / 2, z1, 0, D8, M.lumber);
  t.box(-FX - OVG, yb(0) - 0.04, -T / 2, FX + OVG, yb(0) + rafterV, T / 2, M.lumberB); // ridge board
  t.hide = false;
  for (const s of [-1, 1]) for (const x of [-FX - OVG, FX + OVG - T]) sloped(s, x, x + T, T / 2, z1, 0, D8, M.lumber); // fly rafters at the gable overhang
  // sheathing, then shingles in strips (each with a lip), then the ridge cap, fascia and rake boards
  for (const s of [-1, 1]) {
    sloped(s, -FX - OVG, FX + OVG, 0, z1, D8, D8 + SHE, M.osb);
    const N = 12;
    for (let i = 0; i < N; i++) {
      const za = (i * z1) / N, zb = ((i + 1) * z1) / N, c = i % 2 ? C.roofB : C.roofA;
      sloped(s, -FX - OVG - 0.02, FX + OVG + 0.02, za, zb, D8 + SHE, D8 + SHE + 0.012, c);
      sloped(s, -FX - OVG - 0.02, FX + OVG + 0.02, zb - 0.03, zb, D8 + SHE + 0.012, D8 + SHE + 0.02, c);
    }
    const ya = yb(z1);
    t.box(-FX - OVG - 0.02, ya - 0.02, s > 0 ? z1 : -z1 - 0.025, FX + OVG + 0.02, ya + rafterV + 0.02, s > 0 ? z1 + 0.025 : -z1, C.trim); // fascia
    for (const x of [-FX - OVG - 0.025, FX + OVG]) sloped(s, x, x + 0.025, 0, z1, -0.03, D8 + SHE, C.trim); // rake
  }
  const peak = yb(0) + (D8 + SHE + 0.02) / COS;
  t.box(-FX - OVG - 0.03, peak - 0.06, -0.15, FX + OVG + 0.03, peak + 0.08, 0.15, C.roofB); // ridge cap
  // gable ends: studs up to the rafters, sheathing and siding cut to the slope, a small attic window each
  const attic: Hole = { a0: -0.3, a1: 0.3, y0: 3.75, y1: 4.35 };
  for (const s of ["+x", "-x"] as const) {
    t.hide = true;
    for (let z = -FZ + OC; z < FZ - T; z += OC) {
      if (z + T > attic.a0 - 2 * T && z < attic.a1 + 2 * T) continue;
      const y1 = yb(Math.max(Math.abs(z), Math.abs(z + T))) - 0.01;
      if (y1 > H + 0.1) wb(s, z, z + T, H, y1, 0, D4, M.lumber);
    }
    for (const a of [attic.a0 - 2 * T, attic.a1 + T]) wb(s, a, a + T, H, yb(Math.abs(a) + T) - 0.01, 0, D4, M.lumber);
    wb(s, attic.a0 - T, attic.a1 + T, attic.y1, attic.y1 + D6, 0, D4, M.lumberB); wb(s, attic.a0 - T, attic.a1 + T, attic.y0 - T, attic.y0, 0, D4, M.lumberB);
    t.hide = false;
    skin(s, D, H, yb(0), [attic], (y) => FZ - (y - H) / PITCH + 0.02);
    wall(s, attic.a0, attic.a1, attic.y0, attic.y1, D4 * 0.58, D4 * 0.62, C.glass);
    lining(s, attic); wall(s, attic.a0, attic.a1, attic.y0, attic.y0 + 0.02, -DRY, OUT, C.trim);
    wall(s, attic.a0 - 0.08, attic.a1 + 0.08, attic.y1, attic.y1 + 0.08, OUT, OUT + 0.03, C.trim);
    wall(s, attic.a0 - 0.08, attic.a1 + 0.08, attic.y0 - 0.06, attic.y0, OUT, OUT + 0.04, C.trim);
  }
  // chimney: four brick walls round a dark flue, up from the ceiling joists through the roof
  const [cx0, cx1, cz0, cz1] = [1.7, 2.3, -1.5, -0.9];
  t.box(cx0, H + D6, cz0, cx1, 6.0, cz0 + 0.12, C.brick); t.box(cx0, H + D6, cz1 - 0.12, cx1, 6.0, cz1, C.brick);
  t.box(cx0, H + D6, cz0 + 0.12, cx0 + 0.12, 6.0, cz1 - 0.12, C.brick); t.box(cx1 - 0.12, H + D6, cz0 + 0.12, cx1, 6.0, cz1 - 0.12, C.brick);
  t.box(cx0 + 0.12, 5.4, cz0 + 0.12, cx1 - 0.12, 5.42, cz1 - 0.12, M.flue);
  t.box(cx0 - 0.1, 6.0, cz0 - 0.1, cx1 + 0.1, 6.2, cz1 + 0.1, C.brickDark);
  t.box(cx0 + 0.12, 6.0, cz0 + 0.12, cx1 - 0.12, 6.2, cz1 - 0.12, M.flue);

  // ── porch: piers, joists, decking, step, posts and beam, railings with balusters, a rafter roof ──
  const P0 = D, P1 = D + 1.8, PX = 2.1;
  for (const x of [-2.0, -0.8, 0.8, 2.0]) t.box(x - 0.1, -0.1, P1 - 0.2, x + 0.1, 0.12, P1, C.stone);
  t.hide = true;
  for (let x = -PX; x < PX - 1e-6; x += OC) { const xa = Math.min(x, PX - T); t.box(xa, 0.12, P0, xa + T, 0.262, P1 - T, M.lumber); }
  t.box(PX - T, 0.12, P0, PX, 0.262, P1 - T, M.lumber);
  t.hide = false;
  t.box(-PX, 0.12, P1 - T, PX, 0.262, P1, C.wood); // rim joist, seen from the yard
  for (let z = P0; z < P1 - 1e-6; z += 0.146) t.box(-PX, 0.262, z + 0.003, PX, Y0, Math.min(P1, z + 0.143), C.wood); // decking with gaps
  t.box(-0.7, 0.0, P1, -0.6, 0.11, P1 + 0.35, C.woodDark); t.box(0.6, 0.0, P1, 0.7, 0.11, P1 + 0.35, C.woodDark); // step stringers
  t.box(-0.72, 0.11, P1 + 0.02, 0.72, 0.15, P1 + 0.4, C.wood); // tread
  const ledgerY = 2.83, PS = 0.18, pyb = (z: number) => ledgerY - (z - P0) * PS, pz1 = P0 + 2.2;
  const beamTop = pyb(P1 - 0.1), beamBot = beamTop - D8;
  for (const x of [-2.0, -0.8, 0.8, 2.0]) t.box(x - 0.045, Y0, P1 - 0.145, x + 0.045, beamBot, P1 - 0.055, C.trim);
  t.box(-2.3, beamBot, P1 - 0.14, 2.3, beamTop, P1 - 0.06, C.trim); // beam
  t.box(-2.3, ledgerY - D8, P0, 2.3, ledgerY, P0 + T, M.lumberB); // ledger on the wall
  for (const [a0, a1] of [[-2.0, -0.8], [0.8, 2.0]] as const) {
    t.box(a0 + 0.045, 1.1, P1 - 0.14, a1 - 0.045, 1.16, P1 - 0.06, C.trim); t.box(a0 + 0.045, 0.4, P1 - 0.12, a1 - 0.045, 0.46, P1 - 0.08, C.trim);
    for (let x = a0 + 0.12; x < a1 - 0.08; x += 0.12) t.box(x - 0.017, 0.46, P1 - 0.117, x + 0.017, 1.1, P1 - 0.083, C.trim); // balusters
  }
  const pSlope = (x0: number, x1: number, za: number, zb: number, n0: number, n1: number, c: RGB) => {
    const cs = 1 / Math.hypot(1, PS), sn = PS * cs, d: V3 = [0, -sn, cs], nrm: V3 = [0, cs, sn], L = (zb - za) / cs, zm = (za + zb) / 2;
    t.obox([(x0 + x1) / 2, pyb(zm) + nrm[1] * (n0 + n1) / 2, zm + nrm[2] * (n0 + n1) / 2], [1, 0, 0], nrm, d, [(x1 - x0) / 2, (n1 - n0) / 2, L / 2], c);
  };
  for (let x = -2.3; x < 2.3 - 1e-6; x += 0.6) { const xa = Math.min(x, 2.3 - T); pSlope(xa, xa + T, P0 + T, pz1, 0, D6, M.lumber); } // open rafters, seen from the porch
  pSlope(2.3 - T, 2.3, P0 + T, pz1, 0, D6, M.lumber);
  pSlope(-2.3, 2.3, P0, pz1, D6, D6 + SHE, M.ply);
  for (let i = 0; i < 8; i++) {
    const za = P0 + (i * 2.2) / 8, zb = P0 + ((i + 1) * 2.2) / 8, c = i % 2 ? C.roofB : C.roofA;
    pSlope(-2.32, 2.32, za, zb, D6 + SHE, D6 + SHE + 0.012, c);
    pSlope(-2.32, 2.32, zb - 0.03, zb, D6 + SHE + 0.012, D6 + SHE + 0.02, c);
  }
  t.box(-2.32, pyb(pz1) - 0.02, pz1, 2.32, pyb(pz1) + D6 / 0.98 + 0.02, pz1 + 0.025, C.trim); // fascia

  cullCovered(t);
  // walls hold the cells you bump into (not filled: you can walk in through the door)
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

// ───────────────────────── the pickup ─────────────────────────

/** pickup, nose toward +x, centred on the origin, wheels on y = 0 */
export function builtTruck(): Part[] {
  const t = new Tris(1.0, true), Z = 0.95, PT = 0.02, WR = 0.42, FRONT = 1.75, REAR = -1.55;
  // ladder frame: two rails, cross members
  for (const s of [-1, 1]) t.box(-2.5, 0.5, s * 0.42 - 0.025, 2.4, 0.64, s * 0.42 + 0.025, C.chassis);
  for (const x of [-2.42, -1.0, 0.2, 1.3, 2.32]) t.box(x - 0.04, 0.52, -0.4, x + 0.04, 0.62, 0.4, C.chassis);
  // axles on leaf springs, a differential, the driveshaft
  for (const x of [FRONT, REAR]) {
    t.cylinder("z", x, WR, 0, x === REAR ? 0.05 : 0.045, 1.5, 10, C.chassis);
    for (const s of [-1, 1]) {
      t.box(x - 0.55, 0.465, s * 0.42 - 0.03, x + 0.55, 0.48, s * 0.42 + 0.03, M.drum);
      t.box(x - 0.4, 0.48, s * 0.42 - 0.03, x + 0.4, 0.5, s * 0.42 + 0.03, M.drum);
    }
  }
  t.ellipsoid(REAR, WR, 0, 0.16, 0.15, 0.17, 0, 10, () => M.drum);
  t.tube([0.85, 0.56, 0], [REAR + 0.12, WR + 0.02, 0], 0.035, 0.035, 8, C.chassis);
  t.tube([1.3, 0.55, 0.32], [-2.45, 0.46, 0.58], 0.03, 0.03, 6, M.exhaust);
  t.box(-1.0, 0.44, 0.47, -0.3, 0.62, 0.74, C.chassis); // fuel tank
  // engine, gearbox, radiator
  t.box(1.4, 0.62, -0.3, 2.1, 1.0, 0.3, M.engine);
  t.box(1.45, 1.0, -0.25, 2.05, 1.07, 0.25, C.truckDark); // valve cover
  t.cylinder("y", 1.75, 1.1, 0, 0.15, 0.06, 12, C.chrome); // air cleaner
  t.box(0.85, 0.58, -0.18, 1.4, 0.88, 0.18, M.engine);
  t.box(2.28, 0.66, -0.6, 2.36, 1.12, 0.6, M.radiator);
  // wheels: tyre, rim, brake drum, hub cap
  for (const x of [REAR, FRONT]) for (const s of [-1, 1]) {
    t.cylinder("z", x, WR, s * 0.8, WR, 0.3, 18, C.tire);
    t.cylinder("z", x, WR, s * 0.8, 0.26, 0.31, 14, C.hub);
    t.cylinder("z", x, WR, s * 0.6, 0.2, 0.1, 12, M.drum);
    t.cylinder("z", x, WR, s * 0.955, 0.1, 0.02, 10, C.chrome);
  }

  /** a body side panel from x0 to x1, cut round a wheel arch */
  const side = (x0: number, x1: number, y0: number, y1: number, s: number, xc: number, z0 = Z - PT, z1 = Z) => {
    const step = 0.05;
    for (let x = x0; x < x1 - 1e-6; x += step) {
      const xa = x, xb = Math.min(x1, x + step), dx = Math.abs((xa + xb) / 2 - xc), r = WR + 0.08;
      const bottom = dx < r ? Math.max(y0, WR + Math.sqrt(r * r - dx * dx)) : y0;
      if (bottom < y1) t.box(xa, bottom, s > 0 ? z0 : -z1, xb, y1, s > 0 ? z1 : -z0, C.truck);
    }
  };
  // ── front: hood, fenders, nose, grille, lights, bumper ──
  t.box(1.25, 1.18, -Z, 2.45, 1.2, Z, C.truck); // hood
  for (const s of [-1, 1]) side(1.25, 2.45, 0.62, 1.18, s, FRONT);
  for (const s of [-1, 1]) t.box(2.43, 0.62, s > 0 ? 0.75 : -Z, 2.45, 1.18, s > 0 ? Z : -0.75, C.truck); // nose beside the grille
  t.box(2.43, 0.62, -0.75, 2.47, 1.08, 0.75, C.chassis); // grille
  for (let y = 0.68; y < 1.06; y += 0.08) t.box(2.47, y, -0.72, 2.49, y + 0.02, 0.72, C.chrome);
  t.box(2.43, 1.08, -0.75, 2.45, 1.18, 0.75, C.truck);
  for (const s of [-1, 1]) t.box(2.42, 0.9, s * 0.8 - 0.14, 2.56, 1.06, s * 0.8 + 0.14, C.lightW);
  t.box(2.47, 0.42, -Z, 2.7, 0.6, Z, C.chrome); // bumper
  // ── cab: floor, firewall, back wall round the rear window, doors, pillars, roof, glass ──
  const CB = -0.25, CF = 1.25, BELT = 1.3, ROOF = 1.9;
  t.box(CB, 0.64, -Z, CF, 0.66, Z, C.truckDark); // floor pan
  t.box(CF - 0.04, 0.66, -Z + PT, CF, 1.18, Z - PT, C.truckDark); // firewall
  t.box(CB, 0.66, -Z, CB + 0.04, 1.35, Z, C.truck); t.box(CB, 1.8, -Z, CB + 0.04, ROOF, Z, C.truck);
  for (const s of [-1, 1]) t.box(CB, 1.35, s > 0 ? 0.6 : -Z, CB + 0.04, 1.8, s > 0 ? Z : -0.6, C.truck);
  t.box(CB + 0.01, 1.35, -0.6, CB + 0.03, 1.8, 0.6, C.cabGlass); // rear window
  for (const s of [-1, 1]) {
    const z0 = s > 0 ? Z - PT : -Z, z1 = s > 0 ? Z : -Z + PT;
    t.box(CB + 0.04, 0.62, z0, CF, BELT, z1, C.truck); // door (lower)
    t.box(0.44, 0.7, s > 0 ? Z : -Z - 0.004, 0.46, BELT - 0.02, s > 0 ? Z + 0.004 : -Z, C.truckDark); // door seam
    t.box(CB + 0.04, BELT, z0, CB + 0.14, ROOF, z1, C.truck); // C pillar
    t.box(0.45, BELT, z0, 0.55, ROOF, z1, C.truck); // B pillar
    t.box(1.1, BELT, s > 0 ? Z - 0.1 : -Z, 1.28, ROOF, s > 0 ? Z : -Z + 0.1, C.truck); // A pillar
    t.box(CB + 0.14, BELT, s > 0 ? Z - 0.014 : -Z + 0.008, 0.45, ROOF, s > 0 ? Z - 0.008 : -Z + 0.014, C.cabGlass);
    t.box(0.55, BELT, s > 0 ? Z - 0.014 : -Z + 0.008, 1.1, ROOF, s > 0 ? Z - 0.008 : -Z + 0.014, C.cabGlass);
    t.box(0.0, 1.0, s > 0 ? Z : -Z - 0.03, 0.2, 1.05, s > 0 ? Z + 0.03 : -Z, C.chrome); // door handle
    t.box(1.1, 1.32, s > 0 ? Z : -Z - 0.16, 1.16, 1.44, s > 0 ? Z + 0.16 : -Z, C.chrome); // mirror
  }
  t.box(CB, ROOF, -Z, 1.28, ROOF + 0.04, Z, C.truck); // roof
  t.box(1.22, BELT, -Z + 0.1, 1.25, ROOF, Z - 0.1, C.cabGlass); // windshield
  t.box(CF - 0.04, 1.18, -Z + PT, CF + 0.03, BELT, Z - PT, C.truck); // cowl
  // inside: dash, steering column and wheel (driver on the left, -z), bench seat
  t.box(0.95, 0.95, -Z + PT, 1.21, 1.16, Z - PT, M.dash);
  const wc: V3 = [0.8, 1.2, -0.45], e1: V3 = [0, 0, 1], e2: V3 = [0.6, 0.8, 0];
  t.tube([1.02, 1.05, -0.45], wc, 0.025, 0.025, 6, M.dash);
  const ring = (a: number): V3 => [wc[0] + 0.19 * (Math.cos(a) * e1[0] + Math.sin(a) * e2[0]), wc[1] + 0.19 * (Math.cos(a) * e1[1] + Math.sin(a) * e2[1]), wc[2] + 0.19 * (Math.cos(a) * e1[2] + Math.sin(a) * e2[2])];
  for (let i = 0; i < 10; i++) t.tube(ring((i / 10) * Math.PI * 2), ring(((i + 1) / 10) * Math.PI * 2), 0.018, 0.018, 5, M.dash);
  t.box(-0.1, 0.66, -Z + 0.06, 0.5, 0.84, Z - 0.06, C.truckDark); // seat riser
  t.box(-0.15, 0.84, -Z + 0.05, 0.55, 0.98, Z - 0.05, M.seat);
  t.obox([-0.1, 1.27, 0], [0.97, 0.26, 0], [-0.26, 0.97, 0], [0, 0, 1], [0.07, 0.3, Z - 0.05], M.seat); // back rest, leaning back
  // ── bed: floor, front, tailgate, sides round the wheel arches, wheel wells, rail caps, lights, bumper ──
  const BB = -2.45, BF = -0.3, BT = 1.25;
  t.box(BB, 0.64, -Z, BF, 0.68, Z, C.truckDark);
  t.box(BF - 0.04, 0.68, -Z + PT, BF, BT, Z - PT, C.truck);
  t.box(BB, 0.68, -Z + PT, BB + 0.04, BT, Z - PT, C.truck); // tailgate
  t.box(BB - 0.005, 1.0, -0.2, BB, 1.08, 0.2, C.chrome); // tailgate handle
  for (const s of [-1, 1]) {
    side(BB, BF, 0.64, BT, s, REAR);
    t.box(BB, BT, s > 0 ? Z - 0.07 : -Z, BF, BT + 0.025, s > 0 ? Z : -Z + 0.07, C.truckDark); // rail cap
    t.box(REAR - 0.5, 0.68, s > 0 ? 0.6 : -0.62, REAR + 0.5, 0.92, s > 0 ? 0.62 : -0.6, C.truckDark); // wheel well, inner side
    t.box(REAR - 0.5, 0.9, s > 0 ? 0.62 : -Z + PT, REAR + 0.5, 0.92, s > 0 ? Z - PT : -0.62, C.truckDark); // and top
    t.box(-2.5, 1.0, s * 0.8 - 0.12, -2.44, 1.2, s * 0.8 + 0.12, C.lightR);
  }
  t.box(-2.65, 0.42, -Z, -2.45, 0.6, Z, C.chrome);
  // cargo: a slatted crate of melons
  const [kx0, kx1, kz0, kz1] = [-1.15, -0.5, -0.2, 0.8];
  t.box(kx0, 0.68, kz0, kx1, 0.7, kz1, C.wood);
  for (const y of [0.72, 0.86]) {
    t.box(kx0, y, kz0, kx1, y + 0.1, kz0 + 0.02, C.wood); t.box(kx0, y, kz1 - 0.02, kx1, y + 0.1, kz1, C.wood);
    t.box(kx0, y, kz0 + 0.02, kx0 + 0.02, y + 0.1, kz1 - 0.02, C.wood); t.box(kx1 - 0.02, y, kz0 + 0.02, kx1, y + 0.1, kz1 - 0.02, C.wood);
  }
  for (const [x, z] of [[-0.98, 0.1], [-0.66, 0.1], [-0.82, 0.48]] as const)
    t.ellipsoid(x, 0.86, z, 0.17, 0.13, 0.14, 0, 12, (_l, lon) => (Math.floor(lon * 8) % 2 ? C.melonDark : C.melonLight), true);
  cullCovered(t);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}
