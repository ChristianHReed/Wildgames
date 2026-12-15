/**
 * Land and buildings you buy with coins: your home grows from a fisher's hut (where you start) to a cottage with a
 * second room and a vine pergola, then a two-storey farmhouse with a wing and a terrace; a second plot of garden
 * beds; a preserving bench by the kitchen (it makes jars, which sell best).
 *
 * Bought things are drawn by the game (they appear at once, without rebuilding the world) and the walls block the
 * walker through the same hook as boat decks (game/deck.ts): every wall is a box, and the mesh is made from the
 * same boxes, so what you see is what you bump into.
 */
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { put, K } from "./models";

type RGB = readonly [number, number, number];
export type Deed = { id: string; name: string; icon: string; blurb: string; price: number; needs?: string };
export const DEEDS: Deed[] = [
  { id: "beds", name: "Second garden plot", icon: "🌱", blurb: "Three more raised beds: tomatoes, onions, basil", price: 80 },
  { id: "jars", name: "Preserving bench", icon: "🫙", blurb: "Jars of sardines, passata, pickled onions: they sell best", price: 120 },
  { id: "cottage", name: "Cottage", icon: "🏡", blurb: "Your hut grows a second room and a vine pergola", price: 400 },
  { id: "farmhouse", name: "Farmhouse", icon: "🏘️", blurb: "Two storeys, a wing and a terrace", price: 1200, needs: "cottage" },
];

const C = {
  wall: hex("#ece4d2"), wallB: hex("#e2d8c2"), plinth: hex("#b4a68c"), plinthB: hex("#a3967e"), roof: hex("#b85a34"), roofB: hex("#a44d2b"),
  door: hex("#4f7896"), shutter: hex("#3f7f6a"), sill: hex("#d8ccb3"), beam: hex("#7a5636"), vine: hex("#4e7d33"), vineB: hex("#628f3e"), grape: hex("#5b3a6a"),
  tile: hex("#c98b62"),
};
/** an axis-aligned box in the house's own frame (x right, z to the front, y up from the floor) */
type B = [number, number, number, number, number, number];

/** the house at a tier: wall boxes (they also block), and the rest (roof, shutters, vines) */
export function home(tier: number) {
  const walls: B[] = [], t = new Tris(), th = 0.3;
  /** a room: walls round x0..x1, z0..z1, h high, with a door gap in the front (+z) wall and windows */
  const room = (x0: number, z0: number, x1: number, z1: number, h: number, door: number | null, back = true) => {
    const dw = 0.5;
    if (door === null) walls.push([x0, 0, z1 - th, x1, h, z1]);
    else { walls.push([x0, 0, z1 - th, door - dw, h, z1], [door + dw, 0, z1 - th, x1, h, z1], [door - dw, 2.1, z1 - th, door + dw, h, z1]); }
    if (back) walls.push([x0, 0, z0, x1, h, z0 + th]);
    walls.push([x0, 0, z0, x0 + th, h, z1], [x1 - th, 0, z0, x1, h, z1]);
    if (door !== null) { // a blue door standing open, shutters beside the windows
      t.box(door - dw, 0, z1, door - dw + 0.06, 2.05, z1 + 0.95, C.door);
      for (const wx of [x0 + 0.9, x1 - 0.9]) if (Math.abs(wx - door) > 1.2) {
        t.box(wx - 0.38, 1.0, z1, wx + 0.38, 1.04, z1 + 0.12, C.sill);
        for (const sg of [-1, 1]) t.box(wx + sg * 0.38 - (sg > 0 ? 0 : 0.34), 1.05, z1, wx + sg * 0.38 + (sg > 0 ? 0.34 : 0), 1.9, z1 + 0.05, C.shutter);
        t.box(wx - 0.36, 1.05, z1 - 0.01, wx + 0.36, 1.9, z1 + 0.005, hex("#2e3a40"));
      }
    }
  };
  /** a gable roof over x0..x1 (ridge along x), eaves at y */
  const gable = (x0: number, z0: number, x1: number, z1: number, y: number) => {
    const o = 0.35, zm = (z0 + z1) / 2, rise = (z1 - z0) * 0.32;
    const a: [number, number, number][] = [[x0 - o, y, z0 - o], [x1 + o, y, z0 - o], [x1 + o, y + rise, zm], [x0 - o, y + rise, zm]];
    const b: [number, number, number][] = [[x0 - o, y, z1 + o], [x0 - o, y + rise, zm], [x1 + o, y + rise, zm], [x1 + o, y, z1 + o]];
    for (const q of [a, b]) { t.quad(q[0]!, q[1]!, q[2]!, q[3]!, C.roof); t.quad(q[0]!, q[3]!, q[2]!, q[1]!, C.roofB); }
    for (const x of [x0, x1]) { t.tri([x, y, z0], [x, y + rise, zm], [x, y, z1], C.wallB); t.tri([x, y, z0], [x, y, z1], [x, y + rise, zm], C.wallB); }
    for (let z = z0 - o; z < zm; z += 0.45) t.box(x0 - o - 0.02, y + ((z - z0 + o) / (zm - z0 + o)) * rise - 0.02, z, x1 + o + 0.02, y + ((z - z0 + o) / (zm - z0 + o)) * rise + 0.03, z + 0.08, C.roofB);
  };
  // tier 1, the fisher's hut: one room, 3.6 by 3.2
  room(-1.8, -1.6, 1.8, 1.6, 2.5, 0);
  gable(-1.8, -1.6, 1.8, 1.6, 2.5);
  t.box(1.9, 0, 1.0, 2.5, 0.45, 1.4, K.wood); // a bench by the door, a net drying
  if (tier < 3) { t.box(-2.6, 0, -0.6, -2.5, 1.6, -0.5, C.beam); t.box(-2.6, 0, 0.6, -2.5, 1.6, 0.7, C.beam); t.box(-2.62, 0.5, -0.5, -2.58, 1.5, 0.6, hex("#7d8a78")); }
  if (tier >= 2) { // the cottage: a second room to the east, a pergola with a vine over the terrace
    room(1.5, -1.6, 5.3, 1.6, 2.3, 3.4, true);
    gable(1.8, -1.6, 5.3, 1.6, 2.3);
    for (const [x, z] of [[-1.8, 4], [1.8, 4], [5.3, 4]]) t.box(x! - 0.08, 0, z! - 0.08, x! + 0.08, 2.4, z! + 0.08, C.beam);
    t.box(-1.9, 2.4, 1.6, 5.4, 2.5, 4.1, C.beam);
    for (let x = -1.6; x < 5.2; x += 0.5) for (let z = 1.8; z < 4; z += 0.55) t.box(x, 2.5, z, x + 0.42, 2.58, z + 0.4, (Math.round(x * 3 + z * 5) & 1) ? C.vine : C.vineB);
    for (const x of [-0.8, 0.9, 3.1]) t.box(x, 2.25, 3.3, x + 0.1, 2.4, 3.4, C.grape);
    t.box(-1.8, -0.02, 1.6, 5.3, 0.04, 4.0, C.tile);
  }
  if (tier >= 3) { // the farmhouse: a two-storey block to the west with a stair up the front to a roof terrace
    const X0 = -9.0, X1 = -1.8;
    room(X0, -2.4, X1 + 0.3, 1.6, 4.85, -5.4);
    walls.push([X0, 2.4, -2.4, X1, 2.6, 1.6], [X0, 4.85, -2.4, X1 + 0.3, 5.0, 1.6]); // the upper floor, the roof terrace
    t.box(X0 - 0.1, 5.0, -2.5, X1 + 0.4, 5.06, 1.7, C.tile);
    for (const w of [[X0, 5.0, -2.4, X1 + 0.3, 5.8, -2.25], [X0, 5.0, 1.45, -4.4, 5.8, 1.6], [X0, 5.0, -2.4, X0 + 0.15, 5.8, 1.6], [X1 + 0.15, 5.0, -2.4, X1 + 0.3, 5.8, 1.6]] as B[]) walls.push(w);
    for (let i = 0; i < 15; i++) walls.push([X0 + 0.4 + i * 0.32, 0, 1.6, X0 + 0.72 + i * 0.32, 0.3 + i * 0.334, 2.6]); // the stair (each step a walkable rise)
    walls.push([X0 + 0.4 + 15 * 0.32, 4.85, 1.6, X1 + 0.3, 5.0, 2.6]); // its landing, into the gap in the parapet
    for (const x of [-7.6, -5.0]) { t.box(x - 0.36, 3.3, 1.6, x + 0.36, 4.2, 1.66, hex("#2e3a40")); t.box(x - 0.42, 3.26, 1.6, x + 0.42, 3.3, 1.75, C.sill); }
    for (let i = 0; i < 4; i++) t.cylinder("y", -8 + i * 0.9, 5.2, -1.7, 0.18, 0.3, 6, K.clay, K.clayB); // pots on the terrace
  }
  for (const w of walls) t.box(w[0], w[1], w[2], w[3], w[4], w[5], w[1] === 0 ? C.wall : C.wallB);
  return { tris: t.a, walls };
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
  floorY = 0;
  constructor(private scene: Scene, readonly at: { x: number; z: number; yaw: number }, readonly jarsAt: { x: number; z: number; yaw: number }) {}
  get tier() { return this.owned.has("farmhouse") ? 3 : this.owned.has("cottage") ? 2 : 1; }
  /** remake the mesh and walls (after buying) */
  build() {
    const out: number[] = [], h = home(this.tier), { x, z, yaw } = this.at;
    // the floor: level with the highest ground under the house, on a stone plinth down to the lowest
    let hi = -Infinity, lo = Infinity;
    for (let i = -10; i <= 6; i += 1) for (let j = -3; j <= 4; j += 1) {
      if (this.tier < 3 && i < -2) continue;
      const c = Math.cos(yaw), s = Math.sin(yaw), g = this.scene.heightAt(x + i * c + j * s, z - i * s + j * c);
      hi = Math.max(hi, g); lo = Math.min(lo, g);
    }
    const y = (this.floorY = hi + 0.12), t = new Tris(), x0 = this.tier >= 3 ? -9.2 : -2.0, x1 = this.tier >= 2 ? 5.5 : 2.0, z1 = this.tier >= 2 ? 4.2 : 1.8;
    t.box(x0, lo - 0.3 - y, -2.6, x1, 0, z1, C.plinth, C.plinthB);
    put(t.a, x, y, z, yaw, out); put(h.tris, x, y, z, yaw, out);
    this.boxes = placeBoxes(h.walls, x, y, z, yaw);
    this.boxes.push(...placeBoxes([[x0, lo - 0.3 - y, -2.6, x1, 0, z1]], x, y, z, yaw));
    if (this.owned.has("jars")) { const b = this.jarsAt, g = this.scene.heightAt(b.x, b.z); put(bench(), b.x, g, b.z, b.yaw, out); this.boxes.push([b.x - 0.9, g, b.z - 0.9, b.x + 0.9, g + 0.95, b.z + 0.9]); }
    this.mesh = new Float32Array(out); this.v++;
  }
  /** inside a wall: the wall's top, else null */
  topAt(x: number, y: number, z: number) {
    for (const b of this.boxes) if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && y >= b[1] && y < b[4]) return b[4];
    return null;
  }
  /** the door: where to stand in front of the house */
  get door() { const c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw); return { x: this.at.x + 2.5 * s, z: this.at.z + 2.5 * c }; }
}

/** the market stall on the quay (a scene kind: solid, casts shadows): a counter under a striped awning, crates,
 * barrels and a slate of prices; the counter faces local +z */
export function marketStall(): Part[] {
  const t = new Tris(2, true), r = rng(907), W = 1.6, D = 0.7;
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
  for (const [x, z] of [[-2.3, 0.3], [-2.3, -0.5], [2.35, 0.2]] as const) {
    if (x > 0) { t.cylinder("y", x, 0.4, z, 0.3, 0.8, 8, K.wood, K.plank); continue; }
    t.box(x - 0.3, 0, z - 0.3, x + 0.3, 0.5 + r() * 0.1, z + 0.3, K.plank, K.plankB);
  }
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}
