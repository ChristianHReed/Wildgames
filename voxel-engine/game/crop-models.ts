/**
 * The newer crops' plants, `g` 0..1 grown (1: ripe), foot at y = 0: a carrot's feathery top with an orange shoulder out
 * of the soil, strawberries low under their leaves, melons and pumpkins on a trailing vine, a cabbage's rosette closing
 * into a head. Low-poly like the rest of the bed (models.ts): leaves are flat ellipsoids, fruit has 7 to 10 sides.
 */
import { hex, rng, type Tris } from "../farm/farm-scene";

const C = {
  stem: hex("#5f8f3c"), leaf: hex("#4f8a38"), leafB: hex("#659d47"), frond: hex("#6aa544"), carrot: hex("#e07a2a"),
  berry: hex("#cf2b36"), berryG: hex("#c9cf8e"), flower: hex("#f6f1e4"), melon: hex("#3f7d3a"), melonB: hex("#a5c66d"),
  pumpkin: hex("#e2822b"), pumpkinB: hex("#c9681c"), green: hex("#7e9c46"), cork: hex("#6f6236"), cabbage: hex("#8fb964"), cabbageB: hex("#6f9f58"), heart: hex("#c3d890"),
};
const TAU = Math.PI * 2;
export function carrot(seed: number, g: number, out: Tris) {
  const r = rng(seed), k = 0.25 + 0.75 * g, n = 4 + Math.round(5 * g);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU + r(), lean = (0.05 + r() * 0.1) * k, h = (0.2 + r() * 0.12) * k, x = Math.cos(a) * lean, z = Math.sin(a) * lean;
    out.tube([0, 0.02, 0], [x, h, z], 0.006, 0.003, 3, C.stem);
    for (const f of [0.6, 0.85, 1]) out.ellipsoid(x * f, h * f, z * f, 0.04 * k, 0.012, 0.022 * k, -a, 5, () => (i % 2 ? C.frond : C.leafB));
  }
  if (g > 0.6) out.cylinder("y", 0, 0.012, 0, 0.012 + 0.016 * g, 0.035, 7, C.carrot);
}
export function strawberries(seed: number, g: number, out: Tris) {
  const r = rng(seed), k = 0.35 + 0.65 * g, n = 5 + Math.round(5 * g);
  for (let i = 0; i < n; i++) {
    const a = i * 2.4 + r(), d = (0.05 + r() * 0.1) * k, x = Math.cos(a) * d, z = Math.sin(a) * d, y = (0.07 + r() * 0.06) * k;
    out.tube([0, 0, 0], [x, y, z], 0.005, 0.004, 3, C.stem); out.ellipsoid(x, y, z, 0.052 * k, 0.013, 0.042 * k, -a, 6, () => (i % 3 ? C.leaf : C.leafB));
  }
  if (g > 0.5) for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + r() * 0.4, d = 0.15 + r() * 0.04, x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (g < 0.72) out.ellipsoid(x, 0.055, z, 0.018, 0.008, 0.018, 0, 5, () => C.flower);
    else out.ellipsoid(x, 0.032, z, 0.021, 0.028, 0.021, 0, 6, (lat) => (lat < 0.2 ? C.leaf : g >= 1 ? C.berry : C.berryG));
  }
}
/** a trailing vine with big leaves; returns where the fruit lies */
function vine(seed: number, g: number, out: Tris) {
  const r = rng(seed), k = 0.3 + 0.7 * g, turn = r() * TAU;
  for (let i = 0; i < 6; i++) {
    const a = turn + i * 1.05 + (r() - 0.5) * 0.4, d = (0.1 + r() * 0.12) * k, x = Math.cos(a) * d, z = Math.sin(a) * d, y = (0.05 + r() * 0.07) * k;
    out.tube([0, 0.015, 0], [x, y, z], 0.007, 0.005, 3, C.stem); out.ellipsoid(x, y, z, 0.075 * k, 0.012, 0.062 * k, -a, 6, () => (i % 2 ? C.leaf : C.leafB));
  }
  return [Math.cos(turn + 0.5) * 0.08, Math.sin(turn + 0.5) * 0.08] as const;
}
export function watermelon(seed: number, g: number, out: Tris) {
  const [x, z] = vine(seed, g, out), s = (g - 0.45) / 0.55; if (s <= 0) return;
  const R = 0.03 + 0.09 * Math.min(1, s);
  out.ellipsoid(x, R * 0.9, z, R * 1.25, R, R, seed, 14, (_lat, lon) => (Math.floor(lon * 14) % 2 ? C.melon : C.melonB), true);
}
export function pumpkin(seed: number, g: number, out: Tris) {
  const [x, z] = vine(seed, g, out), s = (g - 0.45) / 0.55; if (s <= 0) return;
  const R = 0.03 + 0.09 * Math.min(1, s), ripe = g >= 1;
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; out.ellipsoid(x + Math.cos(a) * R * 0.5, R * 0.75, z + Math.sin(a) * R * 0.5, R * 0.62, R * 0.78, R * 0.62, 0, 6, () => (ripe ? (i % 2 ? C.pumpkin : C.pumpkinB) : C.green)); }
  out.tube([x, R * 1.35, z], [x + 0.015, R * 1.35 + 0.045, z + 0.01], 0.012, 0.008, 5, C.cork);
}
export function cabbage(seed: number, g: number, out: Tris) {
  const r = rng(seed), k = 0.3 + 0.7 * g, n = 5 + Math.round(4 * g);
  for (let i = 0; i < n; i++) { const a = (i / n) * TAU + r() * 0.3, d = 0.1 * k; out.ellipsoid(Math.cos(a) * d, 0.045 * k + (i % 2) * 0.02, Math.sin(a) * d, 0.085 * k, 0.022, 0.07 * k, -a, 7, () => (i % 2 ? C.cabbage : C.cabbageB)); }
  if (g > 0.5) { const R = 0.04 + 0.06 * ((g - 0.5) / 0.5); out.ellipsoid(0, R * 0.95, 0, R, R * 0.9, R, 0, 9, (lat) => (lat < 0.35 ? C.heart : C.cabbage)); }
}
