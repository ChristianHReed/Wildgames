/**
 * Land and buildings you buy with coins: your home grows from a fisher's hut (where you start) to a cottage with a
 * second room and a vine pergola, then a two-storey farmhouse with a wing and a terrace; a second plot of garden
 * beds; a preserving bench by the kitchen (it makes jars, which sell best).
 *
 * Bought things are drawn by the game (they appear at once, without rebuilding the world) and the walls block the
 * walker through the same hook as boat decks (game/deck.ts): every wall is a box, and the mesh is made from the
 * same boxes, so what you see is what you bump into.
 */
import { Tris, hex, type Part } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { put, K } from "./models";
import { MED, medHouse } from "../island/med-kit";
import type { Seat } from "../farm/fittings";

export type Deed = { id: string; name: string; icon: string; blurb: string; price: number; needs?: string };
export const DEEDS: Deed[] = [
  { id: "beds", name: "Second garden plot", icon: "🌱", blurb: "Three more raised beds: tomatoes, onions, basil", price: 80 },
  { id: "jars", name: "Preserving bench", icon: "🫙", blurb: "Jars of sardines, passata, pickled onions: they sell best", price: 120 },
  { id: "cottage", name: "Cottage", icon: "🏡", blurb: "Your hut grows a second room and a vine pergola", price: 400 },
  { id: "farmhouse", name: "Farmhouse", icon: "🏘️", blurb: "Two storeys, a wing and a terrace", price: 1200, needs: "cottage" },
];

const C = {
  beam: hex("#7a5636"),
};
/** an axis-aligned box in the house's own frame (x right, z to the front, y up from the floor) */
type B = [number, number, number, number, number, number];
/** a stairwell in a floor: x0, z0, x1, z1 */
type Hole = [number, number, number, number];

function homeShape(tier: number) {
  const hx = tier >= 2 ? 3.255 : 2.255, hz = tier >= 2 ? 2.755 : 2.255;
  const n = Math.max(2, Math.floor((2 * hx - 0.8) / 1.6)), door = Math.floor((n - 1) / 2);
  return { hx, hz, floors: tier >= 3 ? 2 : 1, door, doorX: -hx + ((door + 0.5) * 2 * hx) / n };
}

/** the home at a tier, using the same real-part Mediterranean construction as the island houses */
export function home(tier: number) {
  const { hx, hz, floors, door, doorX } = homeShape(tier), roof = tier >= 3 ? "flat" : "gable";
  const part = medHouse({
    seed: 70 + tier, hx, hz, floors, roof,
    plaster: tier >= 2 ? MED.ochre : MED.white,
    shutter: tier >= 2 ? MED.shGreen : MED.shBlue,
    chimney: tier < 3, door, pots: true,
  })[0]!;
  const t = new Tris();
  for (const vertex of part.tris) t.a.push(vertex);
  // Leave the door visibly open, matching the opening and hinged-door convention of the kit.
  t.obox([doorX - 0.5, 1.3, hz - 0.05 - 0.45], [0, 0, 1], [0, 1, 0], [1, 0, 0], [0.45, 1.1, 0.04], MED.door);

  const walls: B[] = [], base = -0.3, top = floors * 2.9, thick = 0.42;
  walls.push(
    [-hx, base, -hz, hx, top, -hz + thick],
    [-hx, base, -hz, -hx + thick, top, hz],
    [hx - thick, base, -hz, hx, top, hz],
  );
  walls.push(
    [-hx, base, hz - thick, doorX - 0.5, top, hz],
    [doorX + 0.5, base, hz - thick, hx, top, hz],
    [doorX - 0.5, 2.4, hz - thick, doorX + 0.5, top, hz],
  );
  if (roof === "flat") {
    const parapet = top + 0.75;
    walls.push(
      [-hx, top, -hz, hx, parapet, -hz + thick],
      [-hx, top, -hz, -hx + thick, parapet, hz],
      [hx - thick, top, -hz, hx, parapet, hz],
      [-hx, top, hz - thick, hx, parapet, hz],
    );
    const ix = hx - 0.41, iz = hz - 0.41, flights = 2;
    let firstHole: Hole | undefined, roofHole: Hole | undefined;
    for (let k = 0; k < flights; k++) {
      const y0 = k === 0 ? 0.2 : 2.9, y1 = k === 0 ? 2.9 : top + 0.11;
      const count = Math.ceil((y1 - y0) / 0.19), rise = (y1 - y0) / count;
      if (k === 0) {
        const run = Math.min(0.27, (2 * ix - 1.15) / count), sx = -ix + 0.6;
        firstHole = [sx + run, -iz, sx + run * count + 0.05, -iz + 1.3];
        for (let i = 0; i < count; i++) walls.push([sx + i * run, y0, -iz, sx + (i + 1) * run, y0 + (i + 1) * rise, -iz + 1]);
      } else {
        const sz = iz - 0.6, run = Math.min(0.27, (sz + iz - 1.4) / count);
        roofHole = [-ix, sz - run * count - 0.05, -ix + 1.3, sz - run];
        for (let i = 0; i < count; i++) walls.push([-ix, y0, sz - (i + 1) * run, -ix + 1, y0 + (i + 1) * rise, sz - i * run]);
      }
    }
    const floorAround = (y0: number, y1: number, hole: Hole) => {
      const [x0, z0, x1, z1] = [-ix, -iz, ix, iz], [a0, b0, a1, b1] = hole;
      const add = (xa: number, za: number, xb: number, zb: number) => {
        if (xa < xb && za < zb) walls.push([xa, y0, za, xb, y1, zb]);
      };
      add(x0, z0, a0, z1);
      add(a1, z0, x1, z1);
      add(Math.max(x0, a0), z0, Math.min(x1, a1), Math.max(z0, b0));
      add(Math.max(x0, a0), Math.min(z1, b1), Math.min(x1, a1), z1);
    };
    if (firstHole && roofHole) {
      floorAround(2.8, 2.9, firstHole);
      floorAround(top - 0.05, top + 0.11, roofHole);
    }
  }
  if (tier >= 2) {
    const x0 = hx + 0.35, x1 = hx + 2.15, z0 = -0.7, z1 = 2.1, y = 2.6;
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1]] as const) t.box(x - 0.07, 0.2, z - 0.07, x + 0.07, y, z + 0.07, MED.beam);
    t.box(x0 - 0.07, y, z0 - 0.07, x1 + 0.07, y + 0.12, z0 + 0.07, MED.beam);
    t.box(x1 - 0.07, y, z0 - 0.07, x1 + 0.07, y + 0.12, z1 + 0.07, MED.beam);
    for (let x = x0; x < x1; x += 0.45) t.box(x, y + 0.12, z0, x + 0.3, y + 0.18, z1, (Math.round(x * 7) & 1) ? MED.potLeaf : MED.shGreen);
  }
  return { tris: t.a, walls, seats: part.fit?.seats ?? [], bounds: { x0: -hx - 0.3, x1: tier >= 2 ? hx + 2.3 : hx + 0.3, z0: -hz - 0.3, z1: hz + 0.3 } };
}

/** a garden bed's soil and boards for the second plot (drawn: the first plot's beds are scene kinds) */
export function bench(): number[] {
  const t = new Tris();
  t.box(-0.9, 0.85, -0.35, 0.9, 0.92, 0.35, K.plank, K.plankB);
  for (const x of [-0.8, 0.8]) for (const z of [-0.28, 0.28]) t.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.85, z + 0.04, K.plankB);
  t.box(-0.85, 0.25, -0.3, 0.85, 0.29, 0.3, K.plankB);
  const glass = hex("#a9c7c0"), lid = hex("#c9a24a");
  for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.26; t.cylinder("y", x, 1.02, -0.1, 0.07, 0.2, 6, glass); t.cylinder("y", x, 1.13, -0.1, 0.072, 0.03, 6, lid); }
  for (let i = 0; i < 5; i++) { const x = -0.6 + i * 0.3; t.cylinder("y", x, 0.4, 0, 0.08, 0.22, 6, i % 2 ? hex("#b9342a") : glass); }
  t.cylinder("y", 0.55, 1.05, 0.18, 0.1, 0.26, 8, K.iron); // a pot for the brine
  return t.a;
}

/** a placed thing's walls in the world: axis-aligned boxes (quarter turns only) */
export type WorldBox = [number, number, number, number, number, number];
export function placeBoxes(walls: B[], x: number, y: number, z: number, yaw: number): WorldBox[] {
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  return walls.map(([x0, y0, z0, x1, y1, z1]) => {
    const p = [[x0, z0], [x1, z1]].map(([lx, lz]) => [x + lx! * c + lz! * s, z - lx! * s + lz! * c]);
    return [Math.min(p[0]![0]!, p[1]![0]!), y + y0, Math.min(p[0]![1]!, p[1]![1]!), Math.max(p[0]![0]!, p[1]![0]!), y + y1, Math.max(p[0]![1]!, p[1]![1]!)] as WorldBox;
  });
}

/** your place: which tier the house is at, what else is bought, and their meshes and walls */
export class Property {
  owned = new Set<string>();
  mesh = new Float32Array(0); v = 0;
  boxes: WorldBox[] = [];
  /** the table, benches and stool inside the house, to sit on (game/seats.ts) */
  seats: Seat[] = [];
  floorY = 0;
  constructor(private scene: Scene, readonly at: { x: number; z: number; yaw: number }, readonly jarsAt: { x: number; z: number; yaw: number }) {}
  get tier() { return this.owned.has("farmhouse") ? 3 : this.owned.has("cottage") ? 2 : 1; }
  /** remake the mesh and walls (after buying) */
  build() {
    const out: number[] = [], h = home(this.tier), { x, z, yaw } = this.at;
    // the floor: level with the highest ground under the house, on a stone plinth down to the lowest
    let hi = -Infinity, lo = Infinity;
    for (let i = h.bounds.x0; i <= h.bounds.x1; i += 1) for (let j = h.bounds.z0; j <= h.bounds.z1; j += 1) {
      const c = Math.cos(yaw), s = Math.sin(yaw), g = this.scene.heightAt(x + i * c + j * s, z - i * s + j * c);
      hi = Math.max(hi, g); lo = Math.min(lo, g);
    }
    const y = hi, t = new Tris();
    this.floorY = y + 0.2;
    t.box(h.bounds.x0, lo - 0.3 - y, h.bounds.z0, h.bounds.x1, 0.15, h.bounds.z1, MED.base, MED.base);
    put(t.a, x, y, z, yaw, out); put(h.tris, x, y, z, yaw, out);
    this.boxes = placeBoxes(h.walls, x, y, z, yaw);
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    this.seats = h.seats.map((st) => ({ p: [x + st.p[0] * c + st.p[2] * sn, y + st.p[1], z - st.p[0] * sn + st.p[2] * c], hx: st.hx, hz: st.hz, h: st.h, kind: st.kind, yaw, face: st.face === undefined ? undefined : st.face + yaw }));
    this.boxes.push(...placeBoxes([[h.bounds.x0, lo - 0.3 - y, h.bounds.z0, h.bounds.x1, 0.15, h.bounds.z1]], x, y, z, yaw));
    if (this.owned.has("jars")) { const b = this.jarsAt, g = this.scene.heightAt(b.x, b.z); put(bench(), b.x, g, b.z, b.yaw, out); this.boxes.push([b.x - 0.9, g, b.z - 0.9, b.x + 0.9, g + 0.95, b.z + 0.9]); }
    this.mesh = new Float32Array(out); this.v++;
  }
  /** how far along a ray (o, unit d, up to len) it first enters one of the walls, or null (the camera, game.ts rayHit) */
  rayHit(o: readonly number[], d: readonly number[], len: number) {
    let best: number | null = null;
    for (const b of this.boxes) {
      let t0 = 0, t1 = len;
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        const lo = b[k]!, hi = b[k + 3]!, ok = o[k]!, dk = d[k]!;
        if (Math.abs(dk) < 1e-9) { if (ok < lo || ok > hi) t0 = Infinity; continue; }
        let a = (lo - ok) / dk, c = (hi - ok) / dk;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      }
      if (t0 <= t1 && t0 > 0 && (best === null || t0 < best)) best = t0;
    }
    return best;
  }
  /** inside a wall: the wall's top, else null */
  topAt(x: number, y: number, z: number) {
    for (const b of this.boxes) if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && y >= b[1] && y < b[4]) return b[4];
    return null;
  }
  /** under your own roof (out of the rain and the wind) */
  inside(x: number, z: number) {
    const { hx, hz } = homeShape(this.tier), c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw), dx = x - this.at.x, dz = z - this.at.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < hx && Math.abs(lz) < hz;
  }
  /** the door: where to stand in front of the house */
  get door() {
    const { hz, doorX } = homeShape(this.tier), c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw), front = hz + 1.2;
    return { x: this.at.x + doorX * c + front * s, z: this.at.z - doorX * s + front * c };
  }
}

/** the crates and the barrel set out round the market stall (its own space): the game's, so they can be carried */
export const STALL_BOXES = [
  { kind: "crate", x: -2.4, z: 0.35, a: Math.PI / 2 }, { kind: "crate", x: -2.4, z: -0.4, a: Math.PI / 2 + 0.1 }, { kind: "crate", x: -2.4, z: 0.35, up: 1, a: Math.PI / 2 - 0.08 },
  { kind: "barrel", x: 2.35, z: 0.2 },
] as const;

/** the market stall on the quay (a scene kind: solid, casts shadows): a counter under a striped awning and a slate
 * of prices (the crates and the barrel beside it are the game's: `STALL_BOXES`); the counter faces local +z */
export function marketStall(): Part[] {
  const t = new Tris(2, true), W = 1.6, D = 0.7;
  const AW = hex("#e9e2d0"), AW2 = hex("#c0452f");
  t.box(-W, 0, -D, W, 0.95, D, K.plankB, K.plank); // the counter
  t.box(-W - 0.05, 0.95, -D - 0.05, W + 0.05, 1.0, D + 0.1, K.plank);
  for (const x of [-W, W]) for (const z of [-D - 0.6, D]) t.box(x - 0.06, 0, z - 0.06, x + 0.06, 2.45, z + 0.06, C.beam);
  for (let i = 0; i < 8; i++) { // the striped awning, sloping out over the front
    const x0 = -W - 0.2 + (i * (2 * W + 0.4)) / 8, x1 = x0 + (2 * W + 0.4) / 8;
    t.quad([x0, 2.55, -D - 0.75], [x1, 2.55, -D - 0.75], [x1, 2.2, D + 0.6], [x0, 2.2, D + 0.6], i % 2 ? AW2 : AW);
    t.quad([x0, 2.55, -D - 0.75], [x0, 2.2, D + 0.6], [x1, 2.2, D + 0.6], [x1, 2.55, -D - 0.75], i % 2 ? AW2 : AW);
  }
  // goods on the counter: fish on ice, tomatoes, jars; a slate
  t.box(-1.4, 1.0, -0.4, -0.5, 1.06, 0.4, hex("#e8f1f2"));
  for (let i = 0; i < 4; i++) t.box(-1.35 + i * 0.22, 1.06, -0.3, -1.2 + i * 0.22, 1.1, 0.3, hex("#8b9aa3"));
  for (let i = 0; i < 9; i++) t.box(-0.3 + (i % 3) * 0.13, 1.0, -0.2 + Math.floor(i / 3) * 0.13, -0.2 + (i % 3) * 0.13, 1.1, -0.1 + Math.floor(i / 3) * 0.13, K.red);
  for (let i = 0; i < 4; i++) t.cylinder("y", 0.5 + i * 0.22, 1.1, 0, 0.07, 0.2, 6, hex("#a9c7c0"), hex("#c9a24a"));
  t.box(1.2, 1.0, -0.1, 1.5, 1.55, -0.06, hex("#2f3436")); t.box(1.18, 1.0, -0.12, 1.52, 1.57, -0.1, K.plankB);
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}
