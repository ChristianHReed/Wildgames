/**
 * Armor as it is worn (character.ts) and as it lies in a shop (game/shown.ts): the pieces of game/arms.ts, by their ids.
 *
 * What goes on the body and the legs is made to the wearer's own measurements (looks.ts `bodyOf`), a little outside
 * their clothes, one mesh for each part of the skeleton: `armorParts`. A helmet is a hat (head.ts `hatOf`), so the hair
 * goes under it. A shield is one model, carried on the forearm or slung on the back. `gearMesh` gives any piece by itself.
 */
import { looseWeapon } from "./tools";
import { helmet } from "./head";
import { torso, chestRing } from "./clothes";
import { along, ball, box, clamp, hx, lerp, limb, loft, Low, mix, oval, rad, ring, shade, sheet, sq, tube, wedge, type RGB, type V2, type V3 } from "./lowmesh";
import { bodyOf, tidy, type Body, type Look, type PartName } from "./looks";
import { DEFAULT_LOOK } from "./looks";

const LINEN: RGB = hx("#cdb98d"), STEEL: RGB = hx("#a9b0b6"), PLATE: RGB = hx("#848c94"), DARK: RGB = hx("#6d757c"), RED: RGB = hx("#9c2f2a"), GOLD: RGB = hx("#d9a640"), HIDE: RGB = hx("#7a4f30"), WOOD: RGB = hx("#b08a57");
/** a great wolf's fur: at the root, along it, and its tips */
export const PELT_D: RGB = hx("#33363d"), PELT: RGB = hx("#5b5f68"), PELT_L: RGB = hx("#a3a6ab");
/** mail: the rings catch the light in rows */
const MAIL: RGB = hx("#878f96"), MAIL_D: RGB = hx("#7a828a");
export const mail = (row: number, side: number): RGB => ((row + side) & 1 ? MAIL : MAIL_D);

type Bits = Partial<Record<PartName, Float32Array>>;
const kept = new Map<string, Bits>();

/** the skirt of a coat over the hips, down to `to` */
function skirt(B: Body, g: number, to: number, k: (row: number, side: number) => RGB): Low {
  const R = (y: number, q: number, e = g) => ring(18, y, B.hipW * q + e, B.hipD * q * 1.04 + e, (B.hipD - 0.01) * q * 1.04 + e, 2.4), n = 4;
  const rows = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return R(lerp(to, 0.03, t), lerp(1.24, 1.06, Math.pow(t, 0.8))); });
  return loft([R(to + 0.05, 1.05, 0), R(to, 1.22, g - 0.006), ...rows, R(0.09, 0.99)], k);
}
function bodyArmor(id: string, B: Body): Partial<Record<"chest" | "hips" | "arm" | "fore", Low>> {
  const a = B.arm, at = [-0.045, 0.0, 0.045, 0.09, 0.135, 0.18, 0.225, 0.27, 0.315, 0.36, 0.4, 0.424];
  const arm = (g: number, end: number, k: (r: number, c: number) => RGB) => limb([[0.036, 0.026 * a + g], [0.024, 0.05 * a + g], [-0.004, 0.067 * a + g], [-0.05, 0.07 * a + g], [-0.1, 0.068 * a + g], [-0.15, 0.065 * a + g], [-0.2, 0.063 * a + g], [-0.25, 0.061 * a + g], [-0.3, 0.057 * a + g]].filter(([y]) => y! >= end).concat([[end - 0.004, 0.05 * a]]) as [number, number][], k, 10);
  const belt = (g: number, k: RGB) => { const r = (y: number, e: number) => chestRing(B, y, g + e); return loft([r(0.012, -0.004), r(0.014, 0.007), r(0.05, 0.007), r(0.052, -0.004)], k); };
  if (id === "gambeson") { // linen quilted in long narrow rolls, with a standing collar
    const k = LINEN, d = shade(k, 0.8), quilt = (_r: number, c: number) => (c & 1 ? k : d), g = 0.024;
    const t = torso(B, quilt, g, -0.045); t.line([[0, -0.05], [0, 0.44]], 0.006, shade(k, 0.55)); for (const y of [0.08, 0.17, 0.26, 0.35]) t.front([[-0.026, y - 0.006], [0.026, y - 0.006], [0.026, y + 0.006], [-0.026, y + 0.006]], HIDE);
    const n = B.neck; t.add(loft([ring(14, 0.44, n + 0.03, n + 0.034, n + 0.036), ring(14, 0.49, n + 0.02, n + 0.022, n + 0.026), ring(14, 0.492, n + 0.008, n + 0.009, n + 0.012)], quilt), belt(g, HIDE));
    return { chest: t, hips: skirt(B, 0.02, -0.2, quilt), arm: arm(0.013, -0.3, quilt), fore: limb([[0.05, 0.03 * a + 0.012], [0.026, 0.05 * a + 0.012], [-0.06, 0.058 * a + 0.01], [-0.17, 0.049 * a + 0.01], [-0.198, 0.05 * a + 0.01], [-0.2, 0.04 * a]], quilt, 10) };
  }
  if (id === "hauberk") { // mail to the thigh, with sleeves to the elbow
    const g = 0.022, t = torso(B, mail, g, -0.045, at); t.add(belt(g, HIDE));
    return { chest: t, hips: skirt(B, 0.018, -0.25, mail), arm: arm(0.011, -0.3, mail) };
  }
  if (id === "coat-of-plates") { // the laced plate coat: rows of small iron plates laced with leather, mail at the arms and below
    const g = 0.03, lame = (r: number, c: number): RGB => ((r + c) & 1 ? STEEL : PLATE), t = torso(B, lame, g, -0.045, at);
    for (const back of [false, true]) {
      for (const y of at.slice(1, -2)) t.front([[-0.24, y - 0.004], [0.24, y - 0.004], [0.24, y + 0.005], [-0.24, y + 0.005]], HIDE, back);
      for (const x of [-0.085, 0.085]) t.front([[x - 0.016, 0.3], [x + 0.016, 0.3], [x + 0.016, 0.44], [x - 0.016, 0.44]], HIDE, back);
    }
    t.add(belt(g, HIDE), ball([0, 0.03, -0.001 + Math.min(...chestRing(B, 0.03, g).map((p) => p[2]))], 0.024, 0.02, 0.012, GOLD, 8, 4));
    const up = arm(0.012, -0.3, mail), shoulder = loft([ring(12, -0.12, 0.085 * a, 0.09 * a, 0.09 * a), ring(12, -0.118, 0.092 * a + 0.004, 0.098 * a, 0.098 * a), ring(12, -0.08, 0.091 * a + 0.004, 0.097 * a, 0.097 * a), ring(12, -0.04, 0.088 * a + 0.004, 0.094 * a, 0.094 * a), ring(12, 0.0, 0.082 * a, 0.088 * a, 0.088 * a), ring(12, 0.036, 0.05 * a, 0.055 * a, 0.055 * a)], (r, c) => (r === 0 || r === 2 ? HIDE : lame(r, c)));
    return { chest: t, hips: skirt(B, 0.024, -0.24, (r, c) => (r < 3 ? mail(r, c) : r === 5 ? HIDE : lame(r, c))), arm: up.add(shoulder), fore: limb([[-0.03, 0.05 * a], [-0.032, 0.06 * a + 0.006], [-0.1, 0.056 * a + 0.006], [-0.185, 0.047 * a + 0.007], [-0.187, 0.038 * a]], (r, c) => (r === 3 ? DARK : c & 1 ? STEEL : HIDE), 10) };
  }
  if (id === "troll-coat") { // troll hide: slabs of it, mossy at the shoulders, laced down the front with sinew
    const g = 0.034, H1 = hx("#6f6e4e"), H2 = hx("#5c5b42"), H3 = hx("#827f5c"), MOSS = hx("#667a3a"), slab = (r: number, c: number): RGB => (r > 8 && (c * 7 + r) % 3 ? MOSS : [H1, H2, H3][(((c >> 1) * 5 + (r >> 1) * 3) % 3)]!);
    const t = torso(B, slab, g, -0.045, at), sinew = hx("#d8c39a");
    for (const y of [0.06, 0.14, 0.22, 0.3]) for (const e of [-1, 1]) t.line([[-0.035 * e, y - 0.02], [0.035 * e, y + 0.02]], 0.007, sinew);
    t.add(belt(g, HIDE)); const n = B.neck; t.add(loft([ring(10, 0.425, n + 0.055, n + 0.06, n + 0.07), ring(10, 0.475, n + 0.06, n + 0.045, n + 0.08), ring(10, 0.48, n + 0.02, n + 0.018, n + 0.03)], (_r, c) => (c & 1 ? H2 : MOSS)));
    const shoulder = loft([ring(8, -0.14, 0.09 * a, 0.095 * a, 0.095 * a), ring(8, -0.135, 0.105 * a, 0.11 * a, 0.11 * a), ring(8, -0.06, 0.103 * a, 0.107 * a, 0.107 * a), ring(8, 0.02, 0.08 * a, 0.085 * a, 0.085 * a)], (r, c) => ((r + c) & 1 ? MOSS : H1));
    return { chest: t, hips: skirt(B, 0.026, -0.27, slab), arm: arm(0.015, -0.3, slab).add(shoulder), fore: limb([[-0.03, 0.05 * a], [-0.032, 0.062 * a + 0.006], [-0.1, 0.058 * a + 0.006], [-0.185, 0.05 * a + 0.007], [-0.187, 0.038 * a]], (r, c) => (r === 3 ? HIDE : slab(r, c)), 9) };
  }
  if (id === "wolf-mantle") { // a boiled leather coat with iron plates on it, and a great wolf's pelt over the shoulders and down the back
    const g = 0.026, k = shade(HIDE, 0.6), d = shade(HIDE, 0.42), hide = (r: number, c: number): RGB => (r % 4 === 2 && c & 1 ? DARK : (r + c) & 1 ? k : shade(k, 0.92)), t = torso(B, hide, g, -0.045, at);
    t.add(belt(g, d), ball([0, 0.03, -0.001 + Math.min(...chestRing(B, 0.03, g).map((p) => p[2]))], 0.026, 0.022, 0.012, STEEL, 6, 4));
    // (the pelt: a cape of it, and rows of wedges over that, the upper over the lower, lying outward from the neck)
    const n = B.neck, N = chestRing(B, 0.3).length, wide = along(B.w, 0.42), fold = (y: number): V3[] => y < 0.42 ? chestRing(B, y, g + 0.022) : ring(N, y, lerp(wide, n, y < 0.46 ? 0.5 : 0.94) + g + 0.02, B.depth * (y < 0.46 ? 0.95 : 0.74) + g + 0.02, B.depth * (y < 0.46 ? 1.08 : 0.86) + g + 0.022, 2.2);
    t.add(loft([chestRing(B, 0.305, g), fold(0.3), fold(0.37), fold(0.445), fold(0.49), ring(N, 0.485, n + 0.01, n + 0.012, n + 0.016)], (r, c) => ((r + c) & 1 ? PELT_D : shade(PELT_D, 0.85))));
    const row = (y: number, out: number, many: number, len: number, w: number, turn: number, from: RGB, to: RGB, back = false) => {
      const R = fold(y);
      for (let i = 0; i < many; i++) {
        const u = (((i + turn) / many) * N) % N, a0 = Math.floor(u), p = R[a0]!, q = R[(a0 + 1) % N]!, f = u - a0, x = lerp(p[0], q[0], f), z = lerp(p[2], q[2], f), l = Math.hypot(x, z) || 1; if (back && z < 0.02) continue;
        const v = 0.85 + 0.35 * Math.abs(Math.sin(i * 12.9 + y * 71)); wedge(t, [x * 0.95, y + 0.012, z * 0.95], [x + (x / l) * out * v, y - len * v, z + (z / l) * out * v], w * v, 0.034, from, i % 3 ? to : mix(from, to, 0.6));
      }
    };
    row(0.2, 0.02, 14, 0.2, 0.07, 0, PELT_D, PELT, true); row(0.3, 0.035, 20, 0.15, 0.06, 0, PELT_D, PELT); row(0.365, 0.055, 20, 0.14, 0.058, 0.5, PELT_D, mix(PELT, PELT_L, 0.4)); row(0.43, 0.07, 18, 0.13, 0.052, 0, PELT_D, PELT_L); row(0.48, 0.075, 14, 0.085, 0.04, 0.5, PELT, PELT_L);
    const f = Math.min(...fold(0.35).map((p) => p[2])) - 0.03; t.add(tube([[-0.1, 0.385, f + 0.02], [0, 0.352, f], [0.1, 0.385, f + 0.02]], [0.009, 0.009, 0.009], d, 4), ball([0, 0.35, f - 0.004], 0.024, 0.024, 0.012, STEEL, 6, 4));
    const up = arm(0.012, -0.3, hide); for (const [y, n] of [[-0.07, 9], [-0.01, 9], [0.035, 8]] as const) for (let i = 0; i < n; i++) { const q = (i / n) * Math.PI * 2 + y * 9, r = (y > 0.02 ? 0.045 : 0.068) * a + 0.012, c = Math.cos(q), s = Math.sin(q); wedge(up, [c * r * 0.8, y, s * r * 0.8], [c * (r + 0.05), y - 0.12 - 0.03 * Math.abs(Math.sin(i * 5.1)), s * (r + 0.045)], 0.05, 0.03, PELT_D, y > -0.03 ? mix(PELT, PELT_L, 0.5) : PELT); }
    const fore = limb([[-0.02, 0.048 * a], [-0.022, 0.058 * a + 0.007], [-0.1, 0.055 * a + 0.006], [-0.185, 0.046 * a + 0.007], [-0.187, 0.038 * a]], (r, c) => (r === 3 ? DARK : c & 1 ? k : d), 10); for (let i = 0; i < 7; i++) { const q = (i / 7) * 6.283, c = Math.cos(q), s = Math.sin(q), r = 0.05 * a; wedge(fore, [c * r, -0.02, s * r], [c * (r + 0.026), -0.085, s * (r + 0.026)], 0.026, 0.014, PELT_D, PELT_L); }
    const hips = skirt(B, 0.022, -0.2, (r, c) => (r < 2 ? d : hide(r, c))); for (const [i, p] of ring(22, -0.12, B.hipW * 1.18 + 0.02, B.hipD * 1.2 + 0.02, B.hipD * 1.2 + 0.02, 2.4).entries()) { const l = Math.hypot(p[0], p[2]); wedge(hips, [p[0] * 0.97, p[1], p[2] * 0.97], [p[0] * (1 + 0.03 / l), p[1] - 0.14 - 0.03 * (i % 3), p[2] * (1 + 0.03 / l)], 0.056, 0.022, PELT_D, i % 3 ? PELT : mix(PELT, PELT_L, 0.35)); }
    return { chest: t, hips, arm: up, fore };
  }
  return {};
}
const WOVEN: RGB = hx("#6f8a76"), WOVEN_D: RGB = hx("#5d7766"), HEM: RGB = hx("#c4cfb4");
/** a short cloak: a mantle round the shoulders with the hood down behind the neck, and a back that falls to the hips in folds (`g`: how far off the body it lies) */
function cape(B: Body, g: number): Low {
  const w = B.w[3]![1], back = chestBackAt(B), fold = (r: number, c: number): RGB => (r === 0 ? HEM : c & 1 ? WOVEN : WOVEN_D), n = 9;
  // (rows of a sheet with some thickness, from the hem up to the shoulders: out in the folds, back along the inside)
  const row = (y: number, half: number, z: number, deep: number): V3[] => [...Array.from({ length: n }, (_, i): V3 => { const u = (i / (n - 1)) * 2 - 1; return [u * half, y, z + (i & 1 ? deep : 0) - u * u * 0.06]; }), ...Array.from({ length: n }, (_, i): V3 => { const u = 1 - (i / (n - 1)) * 2; return [u * (half - 0.01), y + 0.004, z - 0.014 - u * u * 0.06]; })];
  const m = loft([row(-0.24, w * 1.18, back + g + 0.075, 0.03), row(-0.2, w * 1.17, back + g + 0.07, 0.03), row(-0.04, w * 1.1, back + g + 0.05, 0.022), row(0.14, w * 1.05, back + g + 0.034, 0.016), row(0.3, w * 1.02, back + g + 0.024, 0.01), row(0.395, w * 0.94, back + g + 0.004, 0.004)], fold);
  m.add(loft([ring(16, 0.335, w * 1.05 + g, B.depth + 0.03 + g, back + g + 0.016, 2.4), ring(16, 0.38, w * 1.02 + g, B.depth + 0.034 + g, back + g + 0.014, 2.4), ring(16, 0.425, (w + B.neck) * 0.56 + g, B.depth * 0.86 + g, B.depth * 0.98 + g, 2.2), ring(16, 0.47, B.neck + 0.03 + g, B.neck + 0.034 + g, B.neck + 0.036 + g)], (r, c) => (r === 0 ? HEM : c & 1 ? WOVEN : WOVEN_D)));
  m.add(ball([0, 0.43, back + g + 0.01], 0.115, 0.06, 0.06, WOVEN_D, 10, 6), ball([0, 0.405, -(B.depth + 0.036 + g)], 0.02, 0.026, 0.01, GOLD, 8, 4)); // the hood lying down, and a leaf-shaped clasp
  return m;
}
/** what covers the shins, and the knees */
function greaves(id: string, B: Body): Low {
  const g = B.leg, steel = id === "steel-greaves", k = steel ? STEEL : HIDE, d = steel ? DARK : shade(HIDE, 0.7), w = Math.max(0.081, 0.081 * g);
  const m = limb([[-0.03, w - 0.014], [-0.032, w - 0.002, -0.002], [-0.05, w, -0.003], [-0.12, w + 0.001, 0.002], [-0.2, w - 0.001, 0.004], [-0.3, w - 0.012, 0.002], [-0.345, w - 0.014, 0], [-0.347, w - 0.024, 0]], (r) => (r <= 1 || r >= 5 ? d : k), 12);
  if (steel) { m.line([[0, -0.05], [0, -0.33]], 0.009, shade(STEEL, 1.22)); m.add(ball([0, 0.012, -0.036], 0.062 * g, 0.056, 0.052, STEEL, 9, 6), ball([0, 0.012, -0.08], 0.02, 0.02, 0.012, DARK, 7, 4)); }
  else for (const y of [-0.1, -0.18, -0.26]) m.add(tube([[-0.028, y, -w - 0.002], [0.028, y + 0.012, -w - 0.002]], [0.004, 0.004], hx("#d8c39a"), 5), tube([[0.028, y, -w - 0.002], [-0.028, y + 0.012, -w - 0.002]], [0.004, 0.004], hx("#d8c39a"), 5));
  return m;
}
/** the armor over each part of someone's body (nothing for what is bare) */
export function armorParts(look: Look, body: string | undefined, legs: string | undefined, coif = false, cloak?: string): Bits {
  if (!body && !legs && !coif && !cloak) return {};
  const L = tidy(look), key = `${body}|${legs}|${coif}|${cloak}|${L.sex}${L.age}${L.build}|${L.headFwd}|${L.headUp}`, had = kept.get(key); if (had) return had;
  const B = bodyOf(L), out: Bits = {}, b = body ? bodyArmor(body, B) : {};
  if (coif) { // the mail over neck and shoulders
    const n = B.neck, g = body ? 0.034 : 0.022, up = B.headY - 0.43, z = B.headZ * 0.6;
    const m = loft([ring(16, 0.386, B.w[3]![1] * 0.99 + g * 0.4, B.depth + 0.04 + g, chestBackAt(B) + g, 2.4), ring(16, 0.388, B.w[3]![1] * 1.02 + g * 0.4, B.depth + 0.048 + g, chestBackAt(B) + 0.008 + g, 2.4), ring(16, 0.44, (B.w[3]![1] + n) * 0.56 + g, B.depth * 0.86 + g + 0.01, B.depth * 0.98 + g + 0.01, 2.2), ring(16, 0.474, n + 0.034 + g * 0.5, n + 0.045, n + 0.045), ring(16, 0.44 + up * 0.6, n + 0.024, n + 0.034, n + 0.034, 2, 0, z), ring(16, 0.43 + up + 0.05, n + 0.018, n + 0.02, n + 0.024, 2, 0, z)], mail);
    b.chest = b.chest ? b.chest.add(m) : m;
  }
  if (cloak) { const m = cape(B, body ? 0.034 : 0.016); b.chest = b.chest ? b.chest.add(m) : m; }
  if (b.chest) out.chest = b.chest.mesh(); if (b.hips) out.hips = b.hips.mesh();
  if (b.arm) out.armR = out.armL = b.arm.mesh();
  if (b.fore) { out.foreR = b.fore.mesh(); out.foreL = b.fore.mirrored().mesh(); }
  if (legs) out.shinR = out.shinL = greaves(legs, B).mesh();
  if (kept.size > 60) kept.delete(kept.keys().next().value!); kept.set(key, out);
  return out;
}
const chestBackAt = (B: Body) => B.depth + B.bulge + B.back * 0.6;

/** a shield by itself: its middle at the origin, its face toward −z, up +y */
const SHIELDS = new Map<string, Float32Array>();
export function shieldMesh(id: string): Float32Array {
  const had = SHIELDS.get(id); if (had) return had;
  const m = new Low();
  const gilt = id === "gilded-shield", painted = id === "heater-shield" || gilt, n = painted ? 24 : 20, k = painted ? 1.1 : 1; // (the painted shield is the broader of the two)
  const r = (R: number, z: number): V3[] => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return [R * k * Math.sin(a), R * k * Math.cos(a), z]; });
  // the face: a plain one quartered blue and white, the painted one a whorl of red and gold
  const face = painted ? [r(0.24, -0.025), r(0.19, -0.031), r(0.14, -0.034), r(0.085, -0.036)] : [r(0.2, -0.03), r(0.085, -0.036)];
  m.add(loft([r(0.02, 0.0), r(0.29, 0.012), r(0.305, 0.004), r(0.305, -0.012), r(0.282, -0.018), ...face, r(0.02, -0.038)], (row, side) => (row === 0 ? WOOD : row <= 3 ? DARK
    : gilt ? ((side + row * 3) % 8 < 3 || row === 6 ? GOLD : hx("#22252b")) : painted ? ((side + row * 2) % 8 < 4 ? RED : GOLD) : Math.floor(side / 5) & 1 ? hx("#e4d8bb") : hx("#3d6485"))));
  m.add(loft([r(0.085, -0.03), r(0.08, -0.045), r(0.058, -0.075), r(0.03, -0.09), r(0.004, -0.094)], (row) => (row === 0 ? DARK : gilt ? GOLD : STEEL)));
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; m.add(ball([0.292 * k * Math.sin(a), 0.292 * k * Math.cos(a), -0.018], 0.008, 0.008, 0.006, GOLD, 5, 3)); }
  m.add(box(-0.05, -0.02, 0.02, 0.05, 0.02, 0.035, HIDE));
  const out = m.mesh(); SHIELDS.set(id, out); return out;
}

/** any piece of game/arms.ts by itself, to stand on a table or hang on a wall: metres, 7 floats a vertex. A weapon has its grip at
 * the origin and its handle along +y; armor stands with its foot on y = 0, its front toward −z; a shield's middle is at the origin */
const LOOSE = new Map<string, Float32Array>();
export function gearMesh(id: string): Float32Array {
  const had = LOOSE.get(id); if (had) return had;
  let m: Float32Array;
  if (/shield$/.test(id)) m = shieldMesh(id);
  else if (/cloak$/.test(id)) m = cape(bodyOf(DEFAULT_LOOK), 0.016).mesh();
  else if (/hat$|coif$|helm$|hood$/.test(id)) m = helmet(id)!.mesh();
  else if (/^(gambeson|hauberk|coat-of-plates|wolf-mantle|troll-coat)$/.test(id)) {
    const p = armorParts(DEFAULT_LOOK, id, undefined), B = bodyOf(DEFAULT_LOOK), put = (f: Float32Array | undefined, x: number, y: number, lean = 0) => { if (!f) return []; const o = [...f], c = Math.cos(lean), s = Math.sin(lean); for (let i = 0; i < o.length; i += 7) { const a = o[i]!, b = o[i + 1]!; o[i] = a * c - b * s + x; o[i + 1] = a * s + b * c + y; } return o; };
    m = Float32Array.from([...put(p.chest, 0, 0.05), ...put(p.hips, 0, 0), ...put(p.armR, B.shoulder, 0.41, 0.25), ...put(p.armL, -B.shoulder, 0.41, -0.25)]);
  } else if (/greaves$/.test(id)) { const p = armorParts(DEFAULT_LOOK, undefined, id).shinR!, o: number[] = []; for (const s of [-1, 1]) for (let i = 0; i < p.length; i++) o.push(p[i]! + (i % 7 === 0 ? s * 0.1 : 0)); m = Float32Array.from(o); }
  else m = looseWeapon(id);
  if (!/shield$/.test(id) && !isWeaponId(id)) { let lo = Infinity; for (let i = 1; i < m.length; i += 7) lo = Math.min(lo, m[i]!); m = m.slice(); for (let i = 1; i < m.length; i += 7) m[i] = m[i]! - lo; }
  LOOSE.set(id, m); return m;
}
const isWeaponId = (id: string) => /sword$|spear$|axe$|^mace$|maul$|bow$/.test(id);
