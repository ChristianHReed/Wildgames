/**
 * The cozy loop's models, made like every other asset (farm/farm-scene.ts `Tris`: real parts, palette colours).
 * Static ones (the raised garden beds, the bread oven, the stew pot's fire pit, the hand mill) are scene kinds, so
 * they are world things that cast shadows, block the walker and break like the rest. Things that change or move
 * (plants that are picked and grow back, the rowboat, rollers, the bobber, fish, flames) are drawn by the game as
 * its own meshes: 7 floats a vertex, alpha 41 (smooth: no per-cell shading), placed with `put`.
 */
import { plainOf } from "./crops";
import { glow as litColour } from "../farm/fittings";
import { Tris, hex, rng, type Part } from "../farm/farm-scene";
import { dishOf } from "./cook";

type RGB = readonly [number, number, number];
type V3 = readonly [number, number, number];

/** fire gives its own light: its colour is pushed past white so the sun's shading and the shadows don't dull it */
const glow = (h: string): RGB => litColour(hex(h));

export const K = {
  plank: hex("#9c7046"), plankB: hex("#87603b"), soil: hex("#5b4029"), soilB: hex("#4e3722"), stake: hex("#a88a5f"), twine: hex("#d8c79a"),
  stem: hex("#4f7a35"), leaf: hex("#3f6e2c"), leafB: hex("#56853a"), red: hex("#d63a26"), redB: hex("#b92c1c"), unripe: hex("#8fb04a"), calyx: hex("#2f5a22"),
  onionTop: hex("#6f9a4a"), onionTopB: hex("#5c8a3e"), onion: hex("#c98d4f"), onionB: hex("#e0b27a"), basil: hex("#3d8a34"), basilB: hex("#4fa040"),
  stone: hex("#a89c88"), stoneB: hex("#958a77"), stoneC: hex("#b9ae99"), clay: hex("#c9875a"), clayB: hex("#b97a50"), soot: hex("#2c2622"), ember: hex("#e0612a"),
  iron: hex("#3b3a3a"), ironB: hex("#2a2928"), log: hex("#6b4a30"), logEnd: hex("#c8a476"), ash: hex("#8a8580"),
  millstone: hex("#9d978c"), millstoneB: hex("#8b857a"), wood: hex("#8c6440"),
  bobRed: hex("#e2382a"), bobWhite: hex("#f3efe6"), line: hex("#efe9da"), flame: glow("#ffb23c"), flameB: glow("#ff7a1e"), flameC: glow("#ffe48a"),
  steam: [1.3, 1.32, 1.34] as RGB, foam: hex("#f6fbfb"), bread: hex("#c98a3e"), crust: hex("#a8692a"),
};

/** a triangle list (x, y, z, r, g, b) placed at (x, y, z) turned by yaw (the engine's rule), appended to `out` as 7-float vertices */
export function put(tris: number[], x: number, y: number, z: number, yaw: number, out: number[], alpha = 41) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < tris.length; i += 6) {
    const lx = tris[i]!, lz = tris[i + 2]!;
    out.push(x + lx * c + lz * s, y + tris[i + 1]!, z - lx * s + lz * c, tris[i + 3]!, tris[i + 4]!, tris[i + 5]!, alpha);
  }
}

// ───────────────────────── static: scene kinds ─────────────────────────

/** a raised bed of boards, `w` by `d` metres, filled with soil a little below its rim */
export function gardenBed(w: number, d: number): Part[] {
  const t = new Tris(2, true), h = 0.3, th = 0.04;
  for (const [x0, z0, x1, z1] of [[-w / 2, -d / 2, w / 2, -d / 2 + th], [-w / 2, d / 2 - th, w / 2, d / 2], [-w / 2, -d / 2 + th, -w / 2 + th, d / 2 - th], [w / 2 - th, -d / 2 + th, w / 2, d / 2 - th]] as const) {
    t.box(x0, 0, z0, x1, h * 0.5, z1, K.plankB); t.box(x0, h * 0.5, z0, x1, h, z1, K.plank);
  }
  for (const x of [-w / 2, w / 2]) for (const z of [-d / 2, d / 2]) t.box(x - 0.05, 0, z - 0.05, x + 0.05, h + 0.04, z + 0.05, K.plankB);
  const r = rng(Math.round(w * 13 + d * 7));
  for (let x = -w / 2 + th; x < w / 2 - th - 1e-6; x += 0.2) for (let z = -d / 2 + th; z < d / 2 - th - 1e-6; z += 0.2)
    t.box(x, 0, z, Math.min(w / 2 - th, x + 0.2), h - 0.06 + r() * 0.025, Math.min(d / 2 - th, z + 0.2), r() < 0.5 ? K.soil : K.soilB);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/**
 * A wood-fired bread oven: a stone plinth, a clay dome over a vaulted chamber (hollow: its floor, walls and dome
 * are pieces), an arched mouth with a stone lintel facing +z, a little chimney, a stack of split logs beside it.
 */
export function breadOven(): Part[] {
  const t = new Tris(2, true), r = rng(301);
  // plinth of stone courses
  for (let y = 0, k = 0; y < 0.8; y += 0.2, k++) for (let x = -0.9; x < 0.9 - 1e-6; x += 0.45) {
    const o = k % 2 ? 0.22 : 0;
    const a = Math.max(-0.9, x - o), b = Math.min(0.9, x - o + 0.45);
    if (b - a > 0.05) { t.box(a + 0.005, y, -0.9, b - 0.005, y + 0.195, 0.9, [K.stone, K.stoneB, K.stoneC][Math.floor(r() * 3)]!); }
  }
  t.box(-0.92, 0.78, -0.92, 0.92, 0.84, 0.92, K.stoneC); // hearth slab
  // the dome: clay shell in rings, a dark chamber inside
  t.ellipsoid(0, 0.84, -0.08, 0.8, 0.72, 0.8, 0, 14, (lat, lon) => (lat > 0.5 ? K.clayB : ((lat * 7 + lon * 11) % 1) < 0.5 ? K.clay : K.clayB));
  t.hide = true; t.ellipsoid(0, 0.84, -0.08, 0.66, 0.58, 0.66, 0, 10, () => K.soot); t.hide = false;
  // mouth: a soot-black arch with a stone frame and lintel, set in the front of the dome
  t.box(-0.32, 0.84, 0.55, 0.32, 1.2, 0.79, K.soot);
  t.box(-0.42, 0.84, 0.66, -0.32, 1.26, 0.82, K.stoneC); t.box(0.32, 0.84, 0.66, 0.42, 1.26, 0.82, K.stoneC);
  t.box(-0.46, 1.2, 0.64, 0.46, 1.34, 0.84, K.stone);
  t.box(-0.26, 0.845, 0.66, 0.26, 0.86, 0.86, K.ash);
  // chimney behind the mouth
  t.box(-0.13, 1.3, 0.3, 0.13, 1.75, 0.56, K.stoneB); t.box(-0.16, 1.75, 0.27, 0.16, 1.8, 0.59, K.stone);
  // split logs stacked at its side
  for (let i = 0; i < 9; i++) {
    const row = i < 4 ? 0 : i < 7 ? 1 : 2, k = i < 4 ? i : i < 7 ? i - 4 : i - 7;
    t.cylinder("z", 1.12 + (k - (row === 0 ? 1.5 : row === 1 ? 1 : 0.5)) * 0.15, 0.07 + row * 0.13, 0, 0.07, 0.7, 7, K.log, K.logEnd);
  }
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}

/** a ring of stones round a fire bed, three iron legs, a hanging chain and a black pot; a log seat */
export function stewPot(): Part[] {
  const t = new Tris(2, true), r = rng(302);
  for (let k = 0; k < 11; k++) {
    const a = (k / 11) * Math.PI * 2;
    t.ellipsoid(Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55, 0.15, 0.12, 0.12, -a, 7, () => [K.stone, K.stoneB, K.stoneC][Math.floor(r() * 3)]!);
  }
  t.cylinder("y", 0, 0.02, 0, 0.45, 0.04, 12, K.ash);
  for (let k = 0; k < 4; k++) { const a = k * 1.4 + 0.3; t.tube([Math.cos(a) * 0.32, 0.06, Math.sin(a) * 0.32], [-Math.cos(a) * 0.05, 0.12, -Math.sin(a) * 0.05], 0.045, 0.04, 6, K.log); }
  // tripod
  for (let k = 0; k < 3; k++) { const a = (k / 3) * Math.PI * 2 + 0.5; t.tube([Math.cos(a) * 0.75, 0, Math.sin(a) * 0.75], [0, 1.5, 0], 0.025, 0.02, 5, K.ironB); }
  t.box(-0.008, 0.82, -0.008, 0.008, 1.5, 0.008, K.iron);
  // the pot: a bellied iron cauldron with a rim and a bail handle
  t.ellipsoid(0, 0.62, 0, 0.3, 0.24, 0.3, 0, 12, () => K.iron);
  t.cylinder("y", 0, 0.8, 0, 0.27, 0.05, 14, K.ironB, K.soot);
  t.tube([-0.28, 0.8, 0], [0, 0.95, 0], 0.008, 0.008, 4, K.ironB); t.tube([0.28, 0.8, 0], [0, 0.95, 0], 0.008, 0.008, 4, K.ironB);
  // a log to sit on
  t.cylinder("x", 0, 0.18, 1.15, 0.18, 1.1, 9, K.log, K.logEnd);
  return [{ tris: t.a, solid: false, vol: t.vol, hid: t.hid }];
}

/** a campfire's stones, ash and burnt logs */
function fireRing(t: Tris, lit: boolean) {
  const r = rng(311);
  for (let k = 0; k < 10; k++) { const a = (k / 10) * Math.PI * 2; t.ellipsoid(Math.cos(a) * 0.46, 0.06, Math.sin(a) * 0.46, 0.13 + r() * 0.03, 0.1, 0.11, -a, 7, () => [K.stone, K.stoneB, K.stoneC][Math.floor(r() * 3)]!); }
  t.cylinder("y", 0, 0.02, 0, 0.38, 0.05, 12, lit ? K.soot : K.ash);
  if (!lit) for (let k = 0; k < 3; k++) { const a = k * 2.1 + 0.5; t.tube([Math.cos(a) * 0.3, 0.07, Math.sin(a) * 0.3], [Math.cos(a + 2.4) * 0.12, 0.07, Math.sin(a + 2.4) * 0.12], 0.04, 0.03, 6, K.soot); }
}
let fireModels: [number[], number[]] | null = null;
function fires(): [number[], number[]] {
  if (fireModels) return fireModels;
  const t = new Tris(), cold = new Tris();
  fireRing(t, true); fireRing(cold, false);
  // the logs lean together over the embers, their cut ends out
  for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2 + 0.3; t.tube([Math.cos(a) * 0.36, 0.05, Math.sin(a) * 0.36], [Math.cos(a) * 0.04, 0.34, Math.sin(a) * 0.04], 0.05, 0.035, 7, k % 2 ? K.log : K.wood); }
  for (let k = 0; k < 6; k++) { const a = k * 1.1; t.ellipsoid(Math.cos(a) * 0.17, 0.055, Math.sin(a) * 0.17, 0.05, 0.025, 0.045, a, 5, () => K.flameB); }
  // two forked stakes and the bar across them
  for (const m of [t, cold]) {
    for (const s of [-1, 1]) {
      m.tube([s * 0.68, -0.05, 0], [s * 0.66, 0.92, 0], 0.028, 0.022, 6, K.log);
      for (const f of [-1, 1]) m.tube([s * 0.66, 0.9, 0], [s * 0.66, 1.03, f * 0.07], 0.018, 0.012, 5, K.log);
    }
    m.tube([-0.8, 0.95, 0], [0.8, 0.95, 0], 0.018, 0.015, 6, K.stake);
  }
  return (fireModels = [t.a, cold.a]);
}
/** a campfire you lay yourself (game/campfire.ts), burning (its flames are the kitchen's) and burnt down */
export const campfire = () => fires()[0];
export const coldCampfire = () => fires()[1];
/** what is over a campfire: meat or fish on the spit, turning and browning (`done` 0..1), or a pot on a chain for the rest */
export function onSpit(t: Tris, what: string, done: number, time: number) {
  const meat = what === "Roast meat", grill = /^Grilled/.test(what), a = time * 1.1, y = 0.95, c = Math.cos(a), s = Math.sin(a);
  const brown = (raw: RGB, to: RGB): RGB => [0, 1, 2].map((k) => raw[k]! + (to[k]! - raw[k]!) * Math.min(1, done * 1.1)) as unknown as RGB;
  if (meat) {
    const m = brown(hex("#b8483c"), hex("#6e3a1e")), fat = brown(hex("#e6c2ac"), hex("#9a5a2c"));
    t.ellipsoid(0, y, 0, 0.22, 0.12, 0.12, 0, 10, () => m);
    for (const [x, q] of [[-0.12, 0], [0.02, 2.2], [0.13, 4.1]] as const) t.ellipsoid(x, y + Math.sin(a + q) * 0.075, Math.cos(a + q) * 0.075, 0.07, 0.055, 0.055, 0, 7, () => fat);
    t.tube([0.2, y, 0], [0.32, y, 0], 0.022, 0.018, 6, K.bobWhite); // the bone
  } else if (grill) {
    const f = brown(FOOD_TINT[what === "Grilled octopus" ? "Octopus" : "Fish"]!, hex("#8a5526"));
    for (const x of [-0.2, 0.2]) { t.ellipsoid(x, y, 0, 0.15, 0.03 + 0.045 * Math.abs(c), 0.03 + 0.045 * Math.abs(s), 0, 8, () => f); t.prism([x + 0.13, y, 0], [x + 0.21, y, 0], 0.015, 0.06, a, f, true); }
  } else {
    t.tube([0, y, 0], [0, 0.82, 0], 0.008, 0.008, 4, K.iron);
    for (const x of [-0.2, 0.2]) t.tube([x, 0.68, 0], [0, 0.82, 0], 0.008, 0.008, 4, K.ironB);
    t.ellipsoid(0, 0.55, 0, 0.23, 0.18, 0.23, 0, 12, () => K.iron); t.cylinder("y", 0, 0.68, 0, 0.21, 0.04, 14, K.ironB, K.soot);
  }
  return !meat && !grill;
}

/** a hand mill: two round millstones on a stump (its peg handle turns, so the game draws it), a sack of flour and a wooden bowl */
export function quern(): Part[] {
  const t = new Tris(2, true);
  t.cylinder("y", 0, 0.3, 0, 0.32, 0.6, 12, K.log, K.logEnd);
  t.cylinder("y", 0, 0.66, 0, 0.3, 0.12, 16, K.millstoneB, K.millstone);
  t.cylinder("y", 0, 0.78, 0, 0.29, 0.12, 16, K.millstone, K.millstone);
  t.cylinder("y", 0, 0.85, 0, 0.05, 0.03, 8, K.soot);
  t.ellipsoid(0.55, 0.22, 0.2, 0.2, 0.24, 0.17, 0.3, 9, (lat) => (lat < 0.2 ? K.twine : hex("#e6dcc3")));
  t.cylinder("y", -0.5, 0.05, 0.25, 0.17, 0.1, 10, K.wood, hex("#efe7d6"));
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}

// ───────────────────────── changing: drawn by the game ─────────────────────────

/** a staked tomato plant (without its fruit), and where its four trusses hang */
export function tomatoPlant(seed: number) {
  const t = new Tris(), r = rng(seed), fruit: V3[] = [];
  t.box(-0.015, 0, -0.015, 0.015, 1.25, 0.015, K.stake);
  let p: V3 = [0, 0, 0];
  for (let i = 0; i < 6; i++) {
    const q: V3 = [Math.sin(i * 1.7 + seed) * 0.05, 0.2 + i * 0.19, Math.cos(i * 1.3 + seed) * 0.05];
    t.tube(p, q, 0.016, 0.013, 5, K.stem); p = q;
    t.box(-0.02, q[1] - 0.01, -0.02, 0.02, q[1] + 0.01, 0.02, K.twine);
    for (const s of [1, -1]) { // compound leaves off each node
      const a = i * 2.3 + (s > 0 ? 0 : Math.PI) + r(), L = 0.22 + r() * 0.08, e: V3 = [q[0] + Math.cos(a) * L, q[1] - 0.04, q[2] + Math.sin(a) * L];
      t.tube(q, e, 0.006, 0.004, 3, K.stem);
      for (let k = 1; k <= 3; k++) {
        const f = k / 3.2, c: V3 = [q[0] + (e[0] - q[0]) * f, q[1] - 0.02 * f, q[2] + (e[2] - q[2]) * f];
        t.ellipsoid(c[0], c[1], c[2], 0.07, 0.012, 0.035, -a, 5, () => (k % 2 ? K.leaf : K.leafB));
      }
    }
    if (i >= 1 && i <= 4) { const a = i * 2.1 + seed; fruit.push([q[0] + Math.cos(a) * 0.12, q[1] - 0.08, q[2] + Math.sin(a) * 0.12]); }
  }
  return { tris: t.a, fruit };
}
/** a truss of three tomatoes (ripe red or still green), hanging from `at` */
export function tomatoes(at: V3, ripe: number, out: Tris) {
  const c = ripe >= 1 ? K.red : ripe > 0.5 ? hex("#d9862e") : K.unripe, s = 0.6 + 0.4 * Math.min(1, ripe);
  for (let k = 0; k < 3; k++) {
    const a = k * 2.1, x = at[0] + Math.cos(a) * 0.045, z = at[2] + Math.sin(a) * 0.045, y = at[1] - k * 0.03;
    out.ellipsoid(x, y, z, 0.042 * s, 0.036 * s, 0.042 * s, 0, 7, (lat) => (lat < 0.15 ? K.calyx : k === 1 ? K.redB : c));
  }
}
/** an onion: hollow leaves fanning up, the bulb half out of the soil; `grow` 0..1 for one coming back */
export function onion(seed: number, grow: number, out: Tris) {
  const r = rng(seed), g = 0.25 + 0.75 * grow;
  for (let k = 0; k < 5; k++) {
    const a = k * 1.25 + r(), lean = 0.08 + r() * 0.1;
    out.tube([0, 0.05, 0], [Math.cos(a) * lean * g, (0.36 + r() * 0.12) * g, Math.sin(a) * lean * g], 0.012, 0.004, 4, k % 2 ? K.onionTop : K.onionTopB);
  }
  if (grow >= 1) out.ellipsoid(0, 0.035, 0, 0.055, 0.05, 0.055, 0, 7, (lat) => (lat < 0.3 ? K.onionB : K.onion));
}
/** a basil bush, fuller as it grows back */
export function basil(seed: number, grow: number, out: Tris) {
  const r = rng(seed), n = 4 + Math.round(10 * grow), g = 0.4 + 0.6 * grow;
  out.tube([0, 0, 0], [0, 0.18 * g, 0], 0.01, 0.008, 4, K.stem);
  for (let k = 0; k < n; k++) {
    const a = k * 2.4 + r(), d = (0.03 + r() * 0.09) * g, y = (0.08 + r() * 0.2) * g;
    out.ellipsoid(Math.cos(a) * d, y, Math.sin(a) * d, 0.045, 0.014, 0.03, -a, 5, () => (k % 3 ? K.basil : K.basilB));
  }
}

/** a bobber: a red and white float on a little stick, waterline at y = 0 */
export function bobber(out: Tris) {
  out.ellipsoid(0, 0.02, 0, 0.04, 0.045, 0.04, 0, 8, (lat) => (lat < 0.5 ? K.bobRed : K.bobWhite));
  out.box(-0.004, 0.06, -0.004, 0.004, 0.13, 0.004, K.bobRed);
}
/** a fish `len` long along +x (head), body and a forked tail, a fin on its back */
export function fish(len: number, rgb: RGB, belly: RGB, out: Tris) {
  const L = len / 2;
  out.ellipsoid(0, 0, 0, L * 0.78, L * 0.26, L * 0.12, 0, 10, (lat) => (lat > 0.62 ? belly : rgb));
  out.tri([-L * 0.7, 0, 0], [-L * 1.05, L * 0.28, 0], [-L * 0.95, 0, 0], rgb); out.tri([-L * 0.7, 0, 0], [-L * 0.95, 0, 0], [-L * 1.05, -L * 0.28, 0], rgb);
  out.tri([-L * 0.7, 0, 0], [-L * 0.95, 0, 0], [-L * 1.05, L * 0.28, 0], rgb); out.tri([-L * 0.7, 0, 0], [-L * 1.05, -L * 0.28, 0], [-L * 0.95, 0, 0], rgb);
  out.tri([-L * 0.2, L * 0.22, 0], [L * 0.25, L * 0.24, 0], [-L * 0.25, L * 0.42, 0], rgb);
  out.ellipsoid(L * 0.55, L * 0.06, L * 0.1, L * 0.05, L * 0.05, L * 0.02, 0, 5, () => [0.05, 0.05, 0.06]);
  out.ellipsoid(L * 0.55, L * 0.06, -L * 0.1, L * 0.05, L * 0.05, L * 0.02, 0, 5, () => [0.05, 0.05, 0.06]);
}
/** a roller log for launching the boat, along z */
export function roller(out: Tris, x: number, y: number, z: number, spin: number) {
  const n = 8;
  for (let k = 0; k < n; k++) { // facets in two shades so its turning shows
    const a0 = spin + (k / n) * Math.PI * 2, a1 = spin + ((k + 1) / n) * Math.PI * 2, R = 0.12;
    const P = (a: number, zz: number): V3 => [x + Math.cos(a) * R, y + Math.sin(a) * R, z + zz];
    out.quad(P(a0, -0.85), P(a1, -0.85), P(a1, 0.85), P(a0, 0.85), k % 2 ? K.log : hex("#5a3e28"));
    out.tri(P(a0, -0.85), [x, y, z - 0.85], P(a1, -0.85), K.logEnd); out.tri(P(a0, 0.85), P(a1, 0.85), [x, y, z + 0.85], K.logEnd);
  }
}
/** licks of flame over a fire bed, `t` seconds, `size` 0..1 */
export function flames(out: Tris, t: number, size: number, r = 0.25) {
  for (let k = 0; k < 7; k++) {
    const a = k * 2.4, d = (k % 3) * r * 0.3, ph = t * (6 + k) + k * 1.7;
    const h = size * (0.18 + 0.14 * Math.sin(ph) ** 2 + (k === 0 ? 0.12 : 0)), x = Math.cos(a) * d, z = Math.sin(a) * d;
    out.prism([x, 0, z], [x + Math.sin(ph * 0.7) * 0.03, h, z + Math.cos(ph * 0.6) * 0.03], 0.06 * size + 0.01, 0.005, ph, k % 3 === 0 ? K.flameC : k % 2 ? K.flame : K.flameB, false);
  }
}
/** a puff of steam or smoke: a few soft lumps rising from (0,0,0) */
export function puffs(out: Tris, t: number, n: number, rgb: RGB) {
  for (let k = 0; k < n; k++) {
    const p = (t * 0.35 + k / n) % 1, s = 0.025 + p * 0.07;
    out.ellipsoid(Math.sin(k * 3.1 + t) * 0.08 * p, p * 0.9, Math.cos(k * 2.3) * 0.08 * p, s, s * 0.8, s, k, 6, () => rgb);
  }
}
/** a ring of foam on the water, radius `r` */
export function ring(out: Tris, x: number, y: number, z: number, r: number, w: number) {
  const n = 16;
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2, a1 = ((k + 1) / n) * Math.PI * 2;
    out.quad([x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x + Math.cos(a1) * (r + w), y, z + Math.sin(a1) * (r + w)], [x + Math.cos(a0) * (r + w), y, z + Math.sin(a0) * (r + w)], K.foam);
  }
}
const FOOD_TINT: Record<string, RGB> = {
  Fish: hex("#9fb4c0"), Tuna: hex("#a8505a"), "Jar of tuna": hex("#c98f86"), Swordfish: hex("#c9b8b4"), "Jar of sardines": hex("#9fb4c0"), Crab: hex("#d9532f"), Lobster: hex("#c93a26"), Octopus: hex("#a85a78"), Squid: hex("#e6cfd2"),
  Tomato: K.red, Passata: K.red, "Sun-dried tomatoes": K.redB, Onion: K.onionB, "Pickled onions": hex("#d9a8b4"), Basil: K.basil, "Dried herbs": K.stem, Olives: hex("#4a4a2c"),
  Carrot: hex("#e07a2a"), Strawberries: hex("#cf2b36"), Watermelon: hex("#d8485a"), Pumpkin: hex("#e2822b"), Cabbage: hex("#9cc070"),
  Apple: hex("#c9402f"), Cherries: hex("#9c1c30"), Peach: hex("#f0a566"), Orange: hex("#f08c28"), Lemon: hex("#f2d64a"), Coconut: hex("#f3efe6"), Blueberries: hex("#3f4f96"), Flour: hex("#efe3c6"),
};
/** a round loaf / a pizza on a peel / a bowl of stew shown on the station while it cooks */
export function cooking(out: Tris, what: string, done: number) {
  if (what === "Pizza") {
    out.cylinder("y", 0, 0.01, 0, 0.17, 0.02, 12, done > 0.6 ? K.crust : hex("#e9d7b0"));
    out.cylinder("y", 0, 0.025, 0, 0.14, 0.01, 12, K.red);
    for (let k = 0; k < 4; k++) out.ellipsoid(Math.cos(k * 1.6) * 0.07, 0.035, Math.sin(k * 1.6) * 0.07, 0.025, 0.006, 0.02, k, 4, () => K.basil);
  } else if (what === "Bread") {
    const c = done > 0.6 ? K.crust : done > 0.3 ? K.bread : hex("#e9d7b0");
    out.ellipsoid(-0.1, 0.06, 0, 0.11, 0.07, 0.08, 0, 8, () => c); out.ellipsoid(0.12, 0.06, 0.02, 0.1, 0.07, 0.08, 0.4, 8, () => c);
  } else { // a dish of your own (game/cook.ts): a clay dish with what went in it, browning
    const d = dishOf(what); if (!d) return;
    out.cylinder("y", 0, 0.025, 0, 0.17, 0.05, 12, K.clay);
    out.cylinder("y", 0, 0.052, 0, 0.145, 0.01, 12, K.clayB);
    const ks = Object.keys(d.parts), n = Math.min(7, Math.max(3, ks.length));
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2, raw = FOOD_TINT[plainOf(ks[k % ks.length]!)] ?? K.bread, c: RGB = done > 0.6 ? [raw[0] * 0.8, raw[1] * 0.72, raw[2] * 0.62] : raw;
      out.ellipsoid(Math.cos(a) * 0.085, 0.065, Math.sin(a) * 0.085, 0.045, 0.03, 0.036, a, 6, () => c);
    }
  }
}
