/**
 * The body and what it wears, as low-poly lofts: a torso of 16 sides, arms and legs of 10, fists, feet. Each part hangs
 * from its joint (character.ts) and ends in a rounded cap that sits inside its neighbour, so elbows and knees bend
 * without opening. Clothes are the body's own rings pushed out a little; patterns are laid on them (lowmesh.ts).
 */
import { Low, along, ball, box, clamp, hx, lerp, limb, loft, mix, oval, rad, ring, round, shade, sheet, sq, tube, type RGB, type V2, type V3 } from "./lowmesh";
import { bendNormals, laidOf, setLaid } from "./soft";
import { TOON } from "./style";
import { beltGear, bootCuff, bracer, chestGear, outfitOf, tabardGear } from "./gear";
import { SKINS, bodyOf, wearOf, type Body, type Look, type Weather } from "./looks";

const WHITE: RGB = hx("#f2eee4"), BRASS: RGB = hx("#c9a045"), LEATHER: RGB = hx("#54331e");
const KNIT: RGB = hx("#2b3b5e"), OIL: RGB = hx("#edb826"), OIL_D: RGB = hx("#c9941a");
const MADDER: RGB = hx("#a8322a"), GOLD: RGB = hx("#d9a640");
/** the thick jumpers, whose rib hangs over the waist */
const knit = (k: string) => k === "jumper" || k === "snowknit";
const NAVEL = 2.6;
/** how many sides the trunk is cut with: fewer and flatter for The Realm's faceted people */
const sides = () => (TOON ? 10 : 16);

// ───────────────────────── the torso's surface ─────────────────────────
/** the chest's back, how deep it is behind the spine at a height above the waist */
export const chestBack = (B: Body, y: number) => B.depth + B.bulge * Math.sin((Math.PI * clamp(y, 0, 0.42)) / 0.42) * (y > 0.4 ? clamp((0.52 - y) / 0.12, 0, 1) : 1) + B.back * Math.exp(-sq((y - 0.34) / 0.09));
export function chestRing(B: Body, y: number, g = 0): V3[] {
  const w = along(B.w, y) + g, base = B.depth + B.bulge * Math.sin((Math.PI * clamp(y, 0, 0.42)) / 0.42), [ba, by, bs] = B.belly, [ua, uy, us] = B.bust;
  const n = sides();
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2, f = base + ba * Math.exp(-sq((y - by) / bs)) + g;
    const [x, z] = oval(a, w, f, chestBack(B, y) + g, NAVEL);
    const bust = z < 0 ? ua * Math.exp(-sq((y - uy) / us)) * Math.exp(-sq((Math.abs(x) - w * 0.45) / (w * 0.42))) : 0;
    return [x, y, z - bust];
  });
}
const CHEST = [-0.03, 0.03, 0.09, 0.16, 0.225, 0.285, 0.34, 0.385, 0.418];
/** the torso, closed over the shoulders up to the neck */
export function torso(B: Body, k: RGB | ((row: number, side: number) => RGB), g = 0, from = -0.03, at = CHEST): Low {
  const rows = at.filter((y) => y > from + 0.01); rows.unshift(from);
  const nk = B.neck, w = along(B.w, 0.42);
  return loft([...rows.map((y) => chestRing(B, y, g)), ring(sides(), 0.447, lerp(w, nk, 0.6) + g, B.depth * 0.86 + g, B.depth * 0.98 + g, 2.2), ring(sides(), 0.466, nk + 0.012 + g, nk + 0.014 + g, nk + 0.02 + g)], k);
}
/** where the chest's front is at (x, y) */
export function frontAt(B: Body, x: number, y: number, g = 0): number {
  const r = chestRing(B, y, g).filter((p) => p[2] < 0.001).sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < r.length; i++) if (x <= r[i]![0]) { const a = r[i - 1]!, b = r[i]!; return lerp(a[2], b[2], clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1)); }
  return r[r.length - 1]![2];
}

/** where the chest's back is at (x, y) */
export function backAt(B: Body, x: number, y: number, g = 0): number {
  const r = chestRing(B, y, g).filter((p) => p[2] > -0.001).sort((p, q) => p[0] - q[0]);
  for (let i = 1; i < r.length; i++) if (x <= r[i]![0]) { const a = r[i - 1]!, b = r[i]!; return lerp(a[2], b[2], clamp((x - a[0]) / (b[0] - a[0] || 1), 0, 1)); }
  return r[r.length - 1]![2];
}

// ───────────────────────── tops ─────────────────────────
const VEE = (w: number, y: number): V2[] => [[0, y], [w, 0.475], [-w, 0.475]];
/** the colours of a sleeve's cloth, its length and cuff */
function sleeveOf(L: Look): { len: "none" | "short" | "rolled" | "long" | "puff"; k: RGB; cuff: RGB; stripes?: RGB; check?: RGB; fat?: number } {
  const { top } = wearOf(L), k = top.rgb, d = shade(k, 0.8);
  switch (top.kind) {
    case "breton": return { len: "short", k: WHITE, cuff: k, stripes: k };
    case "shirt": return { len: "rolled", k, cuff: shade(k, 0.9) };
    case "dungarees": return { len: "rolled", k, cuff: shade(k, 0.9) };
    case "captain": return { len: "long", k, cuff: BRASS };
    case "strap": case "vest": return { len: "none", k, cuff: k };
    case "bodice": return { len: "rolled", k: hx("#efe6d0"), cuff: hx("#dccfb2") };
    case "waistcoat": return { len: "long", k: WHITE, cuff: shade(WHITE, 0.88) };
    case "jumper": return { len: "long", k, cuff: d, fat: 0.007 };
    case "tee": return { len: "short", k, cuff: d };
    case "check": return { len: "long", k, cuff: d, check: d };
    case "peacoat": return { len: "long", k, cuff: d, fat: 0.009 };
    case "blouse": return { len: "puff", k: WHITE, cuff: k };
    case "snowknit": return { len: "long", k, cuff: WHITE, fat: 0.007 };
    case "smock": return { len: "puff", k, cuff: MADDER };
    case "wavetop": return { len: "short", k: WHITE, cuff: k };
    case "tunic": return { len: "short", k, cuff: GOLD };
  }
}
export function chestModel(L: Look, w: Weather): Float32Array {
  const B = bodyOf(L), W = wearOf(L), skin = SKINS[L.skin]!.rgb, k = W.top.rgb, d = shade(k, 0.78), out = new Low();
  const over = w.oilskin ? "oil" : w.jumper ? "knit" : null;
  const collar = (c: RGB, spread = 0.05, h = 0.022, g = 0) => { // a folded collar: a band round the neck and two points in front
    const n = B.neck, o: V3[][] = [], i2: V3[][] = [];
    const N = TOON ? 24 : 14;
    for (let i = 0; i <= N; i++) { const a = rad(18 + (i / N) * 324), y = 0.478 + 0.008 * Math.max(0, -Math.cos(a)), at = (r: number, yy: number): V3 => { const [x, z] = oval(a, n + r, n + r + 0.004, n + r + 0.008); return [x, yy, z]; };
      const flare = !TOON && (i === 0 || i === N) ? 1.25 : 1; o.push([at((TOON ? 0.02 + g : 0.03 + g) * flare, y - h * flare), at((TOON ? 0.008 : 0.013) + g, y + 0.012)]); i2.push([at(0.004, y - h), at(0.004, y + 0.008)]); }
    out.add(sheet(o, i2, c));
    if (TOON) { // two points that follow the chest, an edge of shade under each
      const lie = (x: number, y: number, o: number): V3 => [x, y, Math.min(frontAt(B, x, Math.min(y, 0.415), g), -n - 0.006 - g - 0.016 * clamp((y - 0.45) / 0.03, 0, 1)) - o];
      for (const s of [-1, 1]) {
        const P: V2[] = [[s * 0.004, 0.453], [s * 0.034, 0.485], [s * (spread + 0.012), 0.43], [s * 0.019, 0.437]];
        const front = P.map(([x, y]) => lie(x, y, 0.009)), back = P.map(([x, y]) => lie(x, y, 0.003));
        out.add(loft([back, front], c)); out.add(tube([front[2]!, front[3]!, front[0]!], [0.0022, 0.0022, 0.0022], shade(c, 0.8), 4));
      }
      return;
    }
    for (const s of [-1, 1]) { const P: V2[] = [[s * 0.008, 0.452], [s * 0.034, 0.472], [s * (spread + 0.004), 0.432], [s * 0.026, 0.405]], z = P.map(([x, y]) => [x, y, Math.min(frontAt(B, x, Math.min(y, 0.42), g), -n - 0.016) - 0.004] as V3); out.add(loft([z.map((p) => [p[0], p[1], p[2] + 0.02] as V3), z], c)); }
  };
  const button = (x: number, y: number, c: RGB, r = 0.0085, g = 0) => out.add(ball([x, y, frontAt(B, x, y, g) - 0.0015], r, r, 0.005, c, 6, 3));
  const crew = (t: Low, c: RGB) => { t.front([[-0.05, 0.446], [-0.025, 0.428], [0.025, 0.428], [0.05, 0.446], [0.07, 0.49], [-0.07, 0.49]], c); t.front([[-0.043, 0.45], [-0.021, 0.4365], [0.021, 0.4365], [0.043, 0.45], [0.06, 0.49], [-0.06, 0.49]], skin); };
  const straps = (t: Low, y: number, x: number, sw: number, c: RGB) => { for (const s of [-1, 1]) t.stamp([[s * x - sw, y - 0.05], [s * x + sw, y - 0.05], [s * x + sw, 0.6], [s * x - sw, 0.6]], c, (p) => [p[0], p[1]], (_n, q) => q[1] > y - 0.06); };
  if (over) {
    const g = over === "oil" ? 0.02 : 0.01, c = over === "oil" ? OIL : KNIT, cd = over === "oil" ? OIL_D : shade(KNIT, 0.76);
    const t = torso(B, c, g, -0.045); t.slice((p) => p[1] - 0.0); t.colour((q) => (q[1] < 0 ? cd : null));
    if (over === "oil") { t.front([[-0.014, -0.06], [0.014, -0.06], [0.014, 0.44], [-0.014, 0.44]], cd); for (const y of [0.06, 0.16, 0.26, 0.36]) button(0, y, hx("#7a5a20"), 0.011, g); out.add(t); collar(cd, 0.06, 0.03, 0.012); }
    else { for (const x of [-0.07, 0, 0.07]) t.front([[x - 0.012, 0.0], [x + 0.012, 0.0], [x + 0.012, 0.4], [x - 0.012, 0.4]], shade(KNIT, 1.18)); out.add(t); roll(shade(KNIT, 0.88)); }
  } else switch (W.top.kind) {
    case "breton": {
      const ys: number[] = []; for (let y = 0.012; y < 0.41; y += 0.058) ys.push(y, y + 0.023); // (the rows are the stripes' edges)
      const t = torso(B, (r) => (r & 1 && r < ys.length ? k : WHITE), 0, -0.03, ys);
      crew(t, k); out.add(t); break;
    }
    case "shirt": case "check": {
      const chk = W.top.kind === "check", bands = [0.03, 0.055, 0.12, 0.145, 0.21, 0.235, 0.3, 0.325, 0.385, 0.41], band = mix(k, d, 0.55);
      const t = chk ? torso(B, (r) => (r & 1 && r < 10 ? band : k), 0, -0.03, bands) : torso(B, k);
      if (chk) {
        for (const back of [false, true]) for (const x of [-0.12, 0, 0.12]) t.front([[x - 0.011, -0.04], [x + 0.011, -0.04], [x + 0.011, 0.5], [x - 0.011, 0.5]], band, back);
        for (const x of [-0.12, 0.12]) for (let i = 0; i < 10; i += 2) t.front([[x - 0.011, bands[i]!], [x + 0.011, bands[i]!], [x + 0.011, bands[i + 1]!], [x - 0.011, bands[i + 1]!]], shade(d, 0.72));
      }
      t.front(VEE(0.034, 0.385), skin);
      if (W.top.kind === "shirt") t.front([[-0.012, -0.04], [0.012, -0.04], [0.012, 0.386], [0, 0.386], [-0.012, 0.386]], shade(k, 0.92));
      out.add(t); collar(shade(k, 0.93)); for (const y of [0.06, 0.15, 0.24, 0.33]) button(0, y, W.top.kind === "shirt" ? hx("#8a6f4e") : WHITE, 0.0065); break;
    }
    case "dungarees": {
      const den = W.legs.rgb, dd = shade(den, 0.8), t = torso(B, k);
      t.slice((p) => p[1] - 0.05); t.colour((c) => (c[1] < 0.05 ? den : null)); t.front(VEE(0.034, 0.39), skin);
      t.front([[-0.13, 0.0], [0.13, 0.0], [0.1, 0.3], [-0.1, 0.3]], den); t.front([[-0.1, 0.288], [0.1, 0.288], [0.1, 0.3], [-0.1, 0.3]], dd);
      t.front([[-0.05, 0.19], [0.05, 0.19], [0.05, 0.262], [-0.05, 0.262]], dd); t.front([[-0.045, 0.196], [0.045, 0.196], [0.045, 0.252], [-0.045, 0.252]], shade(den, 0.93));
      for (const s of [-1, 1]) t.stamp([[s * 0.066, 0.29], [s * 0.096, 0.29], [s * 0.112, 0.6], [s * 0.082, 0.6]], den, (p) => [p[0], p[1]], (n) => n[2] < 0.05);
      t.front([[-0.14, 0.0], [0.14, 0.0], [0.09, 0.2], [-0.09, 0.2]], den, true);
      for (const s of [-1, 1]) t.stamp([[s * 0.0, 0.19], [s * 0.036, 0.19], [s * 0.112, 0.6], [s * 0.076, 0.6]], den, (p) => [p[0], p[1]], (n) => n[2] >= 0.05);
      out.add(t); collar(shade(k, 0.95)); for (const s of [-1, 1]) button(s * 0.081, 0.284, BRASS, 0.0105); break;
    }
    case "captain": {
      const t = torso(B, k, 0.004);
      t.front(VEE(0.075, 0.275), WHITE); t.front([[-0.009, 0.30], [0, 0.285], [0.009, 0.30], [0.014, 0.42], [-0.014, 0.42]], hx("#22232c"));
      for (const s of [-1, 1]) t.front([[s * 0.0, 0.275], [s * 0.075, 0.475], [s * 0.1, 0.45], [s * 0.088, 0.36]], shade(k, 1.35));
      out.add(t); collar(WHITE, 0.032, 0.012);
      for (const s of [-1, 1]) { for (const y of [0.07, 0.15, 0.23]) button(s * 0.062, y, BRASS, 0.0115, 0.004); const x = along(B.w, 0.42); out.add(box(Math.min(s * (x - 0.055), s * (x + 0.012)), 0.427, -0.035, Math.max(s * (x - 0.055), s * (x + 0.012)), 0.446, 0.035, BRASS)); }
      break;
    }
    case "strap": case "vest": {
      const vest = W.top.kind === "vest", t = torso(B, skin), y = vest ? 0.36 : 0.345;
      t.slice((p) => p[1] - y); t.colour((c) => (c[1] < y ? k : null)); straps(t, y, vest ? 0.078 : 0.074, vest ? 0.03 : 0.0145, k);
      if (!vest) t.front([[-0.052, y - 0.0], [0, y - 0.045], [0.052, y - 0.0]], skin); else { t.front([[-0.05, y + 0.001], [-0.03, y - 0.04], [0.03, y - 0.04], [0.05, y + 0.001]], skin); }
      out.add(t); break;
    }
    case "bodice": {
      const cream: RGB = hx("#efe6d0"), t = torso(B, cream);
      t.slice((p) => p[1] - 0.27); t.colour((c) => (c[1] < 0.27 ? k : null));
      t.front([[-0.075, 0.41], [-0.05, 0.372], [0.05, 0.372], [0.075, 0.41], [0.09, 0.5], [-0.09, 0.5]], shade(cream, 0.86)); t.front([[-0.066, 0.41], [-0.044, 0.381], [0.044, 0.381], [0.066, 0.41], [0.08, 0.5], [-0.08, 0.5]], skin);
      if (TOON) t.colour((q) => (q[1] > 0.425 && q[2] < 0 && Math.abs(q[0]) < 0.085 ? skin : null));
      straps(t, 0.29, 0.1, 0.021, k);
      t.front([[-0.026, -0.03], [0.026, -0.03], [0.038, 0.271], [-0.038, 0.271]], shade(cream, 0.93));
      for (let i = 0; i < 5; i++) { const y = 0.03 + i * 0.05; t.line([[-0.03, y], [0.03, y + 0.034]], 0.007, d); t.line([[0.03, y], [-0.03, y + 0.034]], 0.007, d); }
      out.add(t); break;
    }
    case "waistcoat": {
      const t = torso(B, k, 0.003);
      t.front(VEE(0.072, 0.25), WHITE); t.front(VEE(0.03, 0.4), skin); for (const s of [-1, 1]) t.front([[s * 0.03, 0.09], [s * 0.095, 0.1], [s * 0.095, 0.112], [s * 0.03, 0.102]], d);
      t.front([[-0.0035, -0.04], [0.0035, -0.04], [0.0035, 0.252], [-0.0035, 0.252]], d);
      out.add(t); collar(WHITE); for (const y of [0.05, 0.11, 0.17, 0.23]) button(0.017, y, BRASS, 0.0075, 0.003); break;
    }
    case "jumper": {
      const t = torso(B, k, 0.009, -0.05); t.slice((p) => p[1] - 0.0); t.colour((c) => (c[1] < 0 ? d : null));
      for (const x of [-0.07, 0, 0.07]) for (let y = 0.02; y < 0.38; y += 0.06) { t.line([[x - 0.016, y + 0.024], [x, y], [x + 0.016, y + 0.024]], 0.0075, shade(k, 0.86)); }
      out.add(t); roll(shade(k, 0.88)); break;
    }
    case "snowknit": { // a white yoke of stars and peaks round the shoulders, a row of diamonds under it
      const t = torso(B, (r) => (r === 6 || r === 8 ? WHITE : r === 7 ? k : k), 0.009, -0.05, [0.03, 0.09, 0.16, 0.225, 0.262, 0.276, 0.36, 0.376, 0.418]); t.slice((p) => p[1] - 0.0); t.colour((c) => (c[1] < 0 ? WHITE : null));
      for (const back of [false, true]) {
        for (let i = -2; i <= 2; i++) { const x = i * 0.052, y = 0.318; t.line([[x - 0.017, y], [x + 0.017, y]], 0.006, k, back); t.line([[x - 0.009, y - 0.016], [x + 0.009, y + 0.016]], 0.006, k, back); t.line([[x + 0.009, y - 0.016], [x - 0.009, y + 0.016]], 0.006, k, back); }
        for (let i = -3; i <= 3; i++) { const x = i * 0.042, y = 0.19; t.front([[x - 0.012, y], [x, y - 0.018], [x + 0.012, y], [x, y + 0.018]], i & 1 ? MADDER : WHITE, back); }
      }
      out.add(t); roll(WHITE); break;
    }
    case "smock": { // gathered linen: an embroidered yoke, a slit at the neck, flowers down the front
      const t = torso(B, k); t.front(VEE(0.028, 0.37), skin);
      for (const back of [false, true]) { t.front([[-0.13, 0.31], [0.13, 0.31], [0.13, 0.32], [-0.13, 0.32]], MADDER, back); for (let i = -3; i <= 3; i++) if (back || i) { const x = i * 0.037; t.front([[x - 0.011, 0.342], [x, 0.329], [x + 0.011, 0.342], [x, 0.355]], i & 1 ? GOLD : MADDER, back); } }
      for (const s of [-1, 1]) for (let i = 0; i < 4; i++) t.line([[s * (0.03 + i * 0.024), 0.0], [s * (0.03 + i * 0.024), 0.29]], 0.0035, shade(k, 0.88));
      for (const y of [0.06, 0.15, 0.24]) { const z = frontAt(B, 0, y); for (const [x, q] of [[0.011, 0], [-0.011, 0], [0, 0.011], [0, -0.011]] as const) out.add(ball([x, y + q, z - 0.001], 0.007, 0.007, 0.004, MADDER, 5, 3)); out.add(ball([0, y, z - 0.003], 0.0055, 0.0055, 0.004, GOLD, 5, 3)); }
      out.add(t); collar(shade(k, 0.94), 0.04, 0.016); break;
    }
    case "wavetop": { // white linen: a running wave between two lines, a blue edge at the neck
      const t = torso(B, (r) => (r === 4 || r === 6 ? k : WHITE), 0, -0.03, [0.03, 0.09, 0.15, 0.2, 0.21, 0.268, 0.278, 0.34, 0.385, 0.418]); crew(t, k);
      for (const back of [false, true]) for (let i = -3; i <= 3; i++) { const x = i * 0.044; t.line([[x - 0.02, 0.223], [x - 0.004, 0.25], [x + 0.012, 0.248], [x + 0.012, 0.233]], 0.007, k, back); }
      out.add(t); break;
    }
    case "tunic": { // two gold bands from shoulder to hem, a broad gold collar set with stones
      const t = torso(B, k, 0.002);
      t.front([[-0.092, 0.43], [-0.062, 0.352], [0, 0.332], [0.062, 0.352], [0.092, 0.43], [0.11, 0.5], [-0.11, 0.5]], GOLD); t.front([[-0.05, 0.446], [-0.025, 0.42], [0.025, 0.42], [0.05, 0.446], [0.07, 0.49], [-0.07, 0.49]], skin);
      for (const back of [false, true]) for (const s of [-1, 1]) { t.front([[s * 0.075, -0.05], [s * 0.095, -0.05], [s * 0.095, back ? 0.42 : 0.36], [s * 0.075, back ? 0.42 : 0.345]], GOLD, back); }
      out.add(t); for (const [x, y, c] of [[-0.05, 0.383, "#3f9aa0"], [0, 0.366, "#a8322a"], [0.05, 0.383, "#3f9aa0"]] as const) button(x, y, hx(c), 0.0095, 0.004);
      break;
    }
    case "tee": { const t = torso(B, k); crew(t, d); t.front([[0.045, 0.27], [0.105, 0.27], [0.105, 0.335], [0.045, 0.335]], shade(k, 0.88)); out.add(t); break; }
    case "peacoat": {
      const t = torso(B, k, 0.014, -0.045); t.front(VEE(0.07, 0.31), hx("#e6dcc6")); t.front(VEE(0.028, 0.41), skin);
      for (const s of [-1, 1]) t.front([[s * 0.0, 0.31], [s * 0.07, 0.475], [s * 0.125, 0.43], [s * 0.085, 0.35]], shade(k, 1.3));
      t.line([[0.0, 0.31], [0.012, -0.05]], 0.006, d); out.add(t); collar(shade(k, 1.18), 0.075, 0.03, 0.014);
      for (const s of [-1, 1]) for (const y of [0.05, 0.14, 0.23]) button(s * 0.055 + 0.006, y, hx("#2a2420"), 0.012, 0.014); break;
    }
    case "blouse": {
      const t = torso(B, (r) => (r === 5 ? k : WHITE), 0, -0.03, [0.03, 0.09, 0.16, 0.225, 0.262, 0.274, 0.34, 0.385, 0.418]); t.front([[-0.08, 0.42], [-0.055, 0.366], [0.055, 0.366], [0.08, 0.42], [0.1, 0.5], [-0.1, 0.5]], k); t.front([[-0.066, 0.42], [-0.045, 0.381], [0.045, 0.381], [0.066, 0.42], [0.08, 0.5], [-0.08, 0.5]], skin);
      for (let i = -3; i <= 3; i++) { const x = i * 0.044, y = 0.302 + 0.006 * (i & 1); t.front([[x, y - 0.02], [x + 0.016, y], [x, y + 0.02], [x - 0.016, y]], i & 1 ? k : hx("#d9902f")); }
      out.add(t); break;
    }
  }
  function roll(c: RGB) { const n = B.neck; out.add(loft([ring(14, 0.44, n + 0.01, n + 0.012, n + 0.018), ring(14, 0.445, n + 0.026, n + 0.028, n + 0.034), ring(14, 0.468, n + 0.029, n + 0.03, n + 0.036), ring(14, 0.492, n + 0.02, n + 0.021, n + 0.027), ring(14, 0.494, n + 0.006, n + 0.007, n + 0.011)], c)); }
  { // the neck: from the collar up into the head, leaning a little forward to it, shaded under the chin
    const n = B.neck, up = B.headY - 0.43, z = B.headZ + 0.011, r = (y: number, q: number, t: number) => ring(12, y, n * q, n * q * 0.98, n * q * 1.02, 2, 0, z * t);
    out.add(loft([r(0.43, 1.12, 0), r(0.43 + up * 0.47, 1, 0.35), r(0.43 + up * 0.86, 0.95, 0.77), r(B.headY + 0.045, 0.95, 1)], shade(skin, 0.97)).wash((p) => 1 - 0.13 * clamp((p[1] - 0.43) / up / 0.41 - 1.15, 0, 1)));
  }
  if (!w.oilskin) out.add(neckwear(L, B, W.neck, W.neckRgb, over ? 0.018 : W.top.kind === "peacoat" ? 0.02 : knit(W.top.kind) ? 0.02 : 0));
  if (TOON && !over) { // the layers over it (gear.ts): none of the loose ones under armor, nor a fur round a scarf
    const o = outfitOf(L), g = W.top.kind === "captain" ? 0.004 : knit(W.top.kind) || W.top.kind === "peacoat" ? 0.014 : 0;
    chestGear({ B, front: (x, y) => frontAt(B, x, y, g), back: (x, y) => backAt(B, x, y, g), hair: L.hair, beard: L.beard }, w.armored ? { ...o, mantle: null, cloak: false, strap: false } : W.neck === "scarf" ? { ...o, mantle: null } : o, out);
  }
  return out.mesh();
}
/** round the neck: a knotted neckerchief, a woolly scarf, a string of beads */
function neckwear(L: Look, B: Body, kind: string, k: RGB, g: number): Low | null {
  const n = B.neck, d = shade(k, 0.78), m = new Low(), z = (x: number, y: number) => frontAt(B, x, y, g);
  if (kind === "kerchief") {
    m.add(loft([ring(14, 0.449, n + 0.024 + g, n + 0.04 + g, n + 0.03 + g), ring(14, 0.466, n + 0.036 + g, n + 0.046 + g, n + 0.042 + g), ring(14, 0.49, n + 0.012 + g, n + 0.013 + g, n + 0.016 + g)], k));
    const o = z(0, 0.41); m.add(ball([0, 0.424, Math.min(o, -n - 0.045 - g) - 0.004], 0.018, 0.015, 0.014, d, 7, 4));
    for (const s of [-1, 1]) m.add(tube([[s * 0.004, 0.42, Math.min(o, -n - 0.04 - g) - 0.006], [s * 0.022, 0.39, z(s * 0.022, 0.39) - 0.012], [s * 0.036, 0.345, z(s * 0.036, 0.345) - 0.006]], [0.008, 0.019, 0.003], k, 6, 0.45));
  } else if (kind === "scarf") {
    m.add(loft([ring(14, 0.434, n + 0.03 + g, n + 0.044 + g, n + 0.034 + g), ring(14, 0.455, n + 0.05 + g, n + 0.058 + g, n + 0.052 + g), ring(14, 0.488, n + 0.044 + g, n + 0.048 + g, n + 0.048 + g), ring(14, 0.502, n + 0.012 + g, n + 0.012 + g, n + 0.016 + g)], (_r, c) => (c % 4 < 2 ? k : d)));
    for (const [x, end, dz] of [[0.052, 0.12, 0.014], [0.02, 0.2, 0.026]] as const) { const p = [0.44, 0.36, 0.28, 0.2, 0.12].filter((y) => y >= end - 0.001).map((y) => [x + 0.004, y, Math.min(z(x, Math.min(y, 0.42)), y > 0.42 ? -n - 0.05 - g : 0) - dz] as V3);
      const sec = p.map(([px, y, pz]) => [[px - 0.026, y, pz], [px + 0.026, y, pz], [px + 0.026, y, pz + 0.013], [px - 0.026, y, pz + 0.013]] as V3[]); m.add(loft(sec, (r) => (r & 1 ? d : k))); }
  } else if (kind === "beads") {
    for (let i = 0; i < 17; i++) { const a = rad(-112 + i * 14), y = 0.402 + 0.056 * (1 - Math.cos(a)) * 0.6, x = Math.sin(a) * (n + 0.034 + g); m.add(ball([x, Math.min(y, 0.455), Math.abs(a) > 1.25 ? -Math.cos(a) * (n + 0.03) : z(x, Math.min(0.42, y)) - 0.006], 0.0095, 0.0095, 0.0095, i % 3 ? k : hx("#f2eee4"), 6, 4)); }
  } else return null;
  return m;
}

// ───────────────────────── arms and hands ─────────────────────────
export function upperArmModel(L: Look, w: Weather): Float32Array {
  const B = bodyOf(L), a = B.arm, skin = SKINS[L.skin]!.rgb, out = new Low(), S = sleeveOf(L);
  const arm = (g: number, end: number, k: RGB, n = 8) => limb([[0.03, 0.022 * a + g], [0.02, 0.042 * a + g], [-0.008, 0.059 * a + g], [-0.06, 0.0655 * a + g], [-0.13, 0.0625 * a + g], ...(end < -0.2 ? [[-0.21, 0.057 * a + g], [-0.29, 0.0535 * a + g], [-0.318, 0.045 * a + g], [-0.338, 0.022 * a]] as [number, number][] : [[end, 0.063 * a + g]] as [number, number][])], k, n);
  if (w.oilskin || w.jumper) { out.add(arm(w.oilskin ? 0.013 : 0.007, -1, w.oilskin ? OIL : KNIT)); return out.mesh(); }
  if (S.len === "none" || S.len === "short" || S.len === "puff") out.add(arm(0, -1, skin));
  if (S.len === "short") {
    const s = limb([[0.034, 0.024 * a], [0.024, 0.046 * a], [-0.008, 0.064 * a], [-0.03, 0.0695 * a], [-0.052, 0.0735 * a], [-0.088, 0.0745 * a], [-0.11, 0.075 * a], [-0.134, 0.0755 * a], [-0.15, 0.0765 * a], [-0.152, 0.07 * a]], (r) => (r >= 7 ? S.cuff : S.stripes && (r === 3 || r === 5) ? S.stripes : S.k));
    out.add(s);
  } else if (S.len === "puff") {
    out.add(limb([[0.05, 0.034 * a], [0.038, 0.062 * a], [0.012, 0.09 * a], [-0.05, 0.095 * a], [-0.1, 0.084 * a], [-0.124, 0.068 * a], [-0.144, 0.07 * a], [-0.146, 0.062 * a]], (r) => (r >= 5 ? S.cuff : S.k)));
  } else if (S.len === "long") {
    const g = S.fat ?? 0.003, R: [number, number][] = [[-0.06, 0.068], [-0.13, 0.063], [-0.21, 0.057], [-0.29, 0.0535]], at = (y: number): [number, number] => [y, along(R.map(([q, v]) => [-q, v] as const), -y) * a + g];
    out.add(S.check ? limb([[0.03, 0.022 * a + g], [0.02, 0.042 * a + g], [-0.008, 0.059 * a + g], ...[-0.05, -0.072, -0.14, -0.162, -0.23, -0.252, -0.29].map(at), [-0.318, 0.045 * a + g], [-0.338, 0.022 * a]], (r) => (r >= 3 && r <= 7 && r & 1 ? mix(S.k, S.check!, 0.55) : S.k)) : arm(g, -1, S.k));
  } else if (S.len === "rolled") {
    out.add(arm(0, -1, skin), limb([[0.034, 0.024 * a], [0.024, 0.046 * a], [-0.008, 0.0635 * a], [-0.06, 0.071 * a], [-0.2, 0.068 * a], [-0.212, 0.0745 * a], [-0.252, 0.0735 * a], [-0.254, 0.064 * a]], (r) => (r >= 4 ? S.cuff : S.k)));
  }
  return out.mesh();
}
export function forearm(L: Look, w: Weather): Low {
  const B = bodyOf(L), a = B.arm, skin = SKINS[L.skin]!.rgb, out = new Low(), S = sleeveOf(L), h = (TOON ? 0.9 : 0.96) + 0.14 * a; // (hands a little big for the arm: they read better from afar)
  const over = w.oilskin || w.jumper, long = over || S.len === "long";
  if (long) out.add(limb([[-0.2, 0.0375 * a], [-0.24, 0.035 * a]], skin));
  else out.add(limb([[0.045, 0.024 * a], [0.024, 0.045 * a], [0, 0.0535 * a], [-0.06, 0.054 * a], [-0.13, 0.047 * a], [-0.2, 0.0375 * a], [-0.24, 0.035 * a]], skin));
  if (long) {
    const k = w.oilskin ? OIL : w.jumper ? KNIT : S.k, c = w.oilskin ? OIL_D : w.jumper ? shade(KNIT, 0.76) : S.cuff, g = w.oilskin ? 0.012 : w.jumper ? 0.007 : S.fat ?? 0.003;
    out.add(limb([[0.05, 0.024 * a + g], [0.026, 0.047 * a + g], [0, 0.0555 * a + g], [-0.06, 0.057 * a + g], [-0.17, 0.047 * a + g], [-0.175, 0.052 * a + g], [-0.212, 0.049 * a + g], [-0.214, 0.04 * a]], (r) => (r >= 4 ? c : k)));
  }
  if (TOON && !over && !w.armored && outfitOf(L).bracers) bracer(a, out);
  // the hand: a loose fist (it holds oars, rods and tools along its front to back), four finger ridges and a thumb
  if (TOON) { // a palm and four curled fingers, the little one smaller
    const row = (y: number, x: number, z: number, dz = 0): V3[] => ring(10, y, x * h, z * h, z * h, 2.6, 0, dz);
    out.add(loft([row(-0.224, 0.025, 0.028), row(-0.241, 0.031, 0.04), row(-0.264, 0.031, 0.0465, -0.001), row(-0.286, 0.027, 0.047, -0.001), row(-0.298, 0.014, 0.04)], skin));
    ([[-0.033, 0.0117, 1], [-0.01, 0.0124, 1.05], [0.0135, 0.012, 1], [0.035, 0.0103, 0.84]] as const).forEach(([z, r, l]) => {
      const at = (x: number, y: number): V3 => [x * h, -0.276 + (y + 0.276) * l, z * h];
      out.add(tube([at(0.017, -0.268), at(0.024, -0.297), at(0.014, -0.322), at(-0.006, -0.33), at(-0.022, -0.316)], [r * h, r * 1.02 * h, r * 0.95 * h, r * 0.85 * h, r * 0.6 * h], skin, 7).wash((p) => [1, p[1] < -0.318 ? 0.93 : 1, p[1] < -0.318 ? 0.92 : 1]));
    });
    out.add(tube([[-0.018 * h, -0.232, -0.028 * h], [-0.027 * h, -0.255, -0.047 * h], [-0.027 * h, -0.281, -0.056 * h], [-0.022 * h, -0.304, -0.053 * h]], [0.012, 0.0145, 0.012, 0.0075], skin, 8));
    return out;
  }
  const row = (y: number, x: number, z: number, dz = 0): V3[] => ring(8, y, x * h, z * h, z * h, 2.7, 0, dz);
  const fist = loft([row(-0.226, 0.027, 0.029), row(-0.243, 0.035, 0.042), row(-0.275, 0.0395, 0.0495, -0.002), row(-0.306, 0.037, 0.047, -0.002), row(-0.326, 0.026, 0.035), row(-0.333, 0.014, 0.022)], skin);
  for (const z of [-0.026, -0.002, 0.022]) fist.stamp([[z - 0.0017, -0.36], [z + 0.0017, -0.36], [z + 0.0017, -0.272], [z - 0.0017, -0.272]], shade(skin, 0.86), (p) => [p[2], p[1]], (n) => Math.abs(n[0]) > 0.3 || n[1] < -0.3);
  out.add(fist, tube([[-0.022 * h, -0.236, -0.03 * h], [-0.03 * h, -0.262, -0.0485 * h], [-0.028 * h, -0.288, -0.053 * h], [-0.02 * h, -0.306, -0.049 * h]], [0.011, 0.0145, 0.013, 0.006], shade(skin, 0.97), 7));
  return out;
}

// ───────────────────────── hips and skirts ─────────────────────────
export function hipsModel(L: Look, w: Weather): Float32Array {
  const B = bodyOf(L), W = wearOf(L), k = W.legs.rgb, d = shade(k, 0.78), out = new Low(), hw = B.hipW, hd = B.hipD, sk = SKIRTS[W.legs.kind];
  /** the hips' width and depth at a height: drawn in towards the waist */
  const waist = (y: number) => clamp((y + 0.03) / 0.1, 0, 1), wide = (y: number) => hw * (1 - B.cinch * waist(y)), deep = (y: number) => hd * (1 - B.tuck * waist(y));
  const R = (y: number, q: number, g = 0, z = q) => ring(sides(), y, wide(y) * q + g, deep(y) * z + g, (deep(y) - 0.012) * z + g, 2.5);
  /** above the waistband: no deeper behind than the top that hangs over it (nor wider, or further out in front, for a drawn-in waist) */
  const up = (y: number, q: number, g = 0) => { const c = B.cinch || B.tuck ? -0.004 : 1; return ring(sides(), y, Math.min(wide(y) * q, along(B.w, y - 0.05) + c) + g, Math.min(deep(y) * q, -frontAt(B, 0, y - 0.05) + c) + g, Math.min((deep(y) - 0.012) * q, B.depth * 1.02 - 0.012) + g, 2.5); };
  const pelvis = (c: RGB | ((row: number) => RGB), g = 0) => loft([R(-0.15, 0.3, g, 0.2), R(-0.135, 0.62, g, 0.4), R(-0.105, 0.98, g, 0.64), R(-0.06, 1.1, g, 0.84), R(-0.01, 1.08, g, 0.97), up(0.055, 1.0, g), up(0.085, 0.95, g)], c);
  out.add(pelvis(k)); const seat = out.count * 3;
  let cloth: Cloth | null = null;
  if (sk) {
    const n = 18, at = (t: number, o: number): V3[] => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2, f = sk.flare * Math.pow(t, 0.75), wave = sk.pleat ? 1 + (i & 1 ? 0.035 : -0.035) * Math.min(1, t * 3) : 1 + 0.03 * t * Math.cos(6 * a);
      const y = 0.05 - (sk.len + 0.05) * t, [x, z] = oval(a, (wide(y) * 1.05 + f) * wave + o, (deep(y) * 1.05 + f * 0.85) * wave + o, (deep(y) + f * 0.85) * wave + o, 2.2);
      return [x, y, z];
    });
    // (rows from the hem up: the hem's own row, and the bands of a festival skirt, are where the colour changes)
    const rows: [number, RGB][] = sk.check ? [[1, sk.hem!], [0.95, k], [0.72, sk.check], [0.665, k], [0.5, sk.check], [0.445, k], [0.28, sk.check], [0.225, k], [0, k]] : [[1, sk.hem ?? k], [sk.hem ? 0.94 : 0.86, k], [0.62, k], [0.34, k], [0.14, k], [0, k]];
    const s = loft([at(0.38, -0.02), at(1, -0.009), ...rows.map(([t]) => at(t, 0))], (r, i) => (r < 2 ? shade(k, 0.6) : sk.pleat && i & 1 ? shade(k, 0.88) : rows[r - 2]![1]));
    const plain = s.mesh().length;
    if (sk.dots) { // polka dots in staggered rows, one in the middle of every other panel
      const rows = [0.24, 0.45, 0.66, 0.86]; rows.forEach((t, r) => { const A = at(t, 0); for (let i = r & 1; i < n; i += 2) { const p = A[i]!, q = A[(i + 1) % n]!, c: V3 = [(p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2]; s.dot(c, [c[0] / (hw * hw), 0.6, c[2] / (hd * hd)], 0.0165, sk.dots!, 7); } });
    }
    if (sk.apron) { const y0 = -sk.len + 0.09; s.front([[-hw * 0.62, 0.05], [hw * 0.62, 0.05], [hw * 0.82, y0 + 0.03], [hw * 0.7, y0], [-hw * 0.7, y0], [-hw * 0.82, y0 + 0.03]], sk.apron); if (TOON) s.line([[0.028, -0.105], [0.036, -0.172], [0.094, -0.172], [0.102, -0.105], [0.028, -0.105]], 0.0045, shade(sk.apron, 0.82)); else s.front([[0.03, -0.1], [0.1, -0.1], [0.095, -0.18], [0.035, -0.18]], shade(sk.apron, 0.88)); }
    if (TOON) s.wash((p) => { // painted folds, deepening to the hem, and a little light at the waist
      const t = clamp((0.05 - p[1]) / (sk.len + 0.05), 0, 1), a = Math.atan2(p[0], -p[2]), fold = Math.max(0, Math.sin(a * 9 + 2 * Math.sin(a * 2.3))) ** 2;
      return (1.06 - 0.12 * t) * (1 - 0.2 * fold * clamp(t * 1.7 - 0.15, 0, 1));
    });
    const from = out.mesh().length; out.add(s); cloth = { from, trim: from + plain, to: out.mesh().length, len: sk.len, flare: sk.flare * 0.85, depth: hd * 1.05, lap: 0.115 * B.leg * B.thigh };
  } else { // a fly and pockets
    out.line([[hw * 0.9, 0.0], [hw * 0.62, -0.045]], 0.006, d); out.line([[-hw * 0.9, 0.0], [-hw * 0.62, -0.045]], 0.006, d);
    for (const s of [-1, 1]) out.front([[s * 0.045, -0.02], [s * 0.115, -0.02], [s * 0.11, -0.085], [s * 0.05, -0.085]], shade(k, 0.9), true);
  }
  const coat = w.oilskin ? OIL : !w.jumper && W.top.kind === "peacoat" ? W.top.rgb : null;
  const belt = (c: RGB, buckle: RGB | null) => { if (B.belly[0] > 0.05) return; /* (a big belly hangs over it) */ out.add(loft([R(0.018, 1.03, 0.002), R(0.02, 1.03, 0.008), R(0.066, 1.0, 0.008), R(0.068, 0.99, 0.002)], c)); if (buckle) { const z = -deep(0.043) * 1.02 - 0.009; out.add(box(-0.026, 0.02, z - 0.005, 0.026, 0.066, z + 0.01, buckle), box(-0.015, 0.03, z - 0.007, 0.015, 0.056, z + 0.013, c)); } };
  if (coat) { // the coat's skirt over the hips
    const cd = shade(coat, 0.78), c = loft([R(-0.12, 0.9, 0.02), R(-0.165, 1.1, 0.012), R(-0.165, 1.12, 0.022), R(-0.06, 1.09, 0.02), R(0.03, 1.02, 0.016), R(0.075, 0.96, 0.012)], (r) => (r < 2 ? cd : coat));
    c.front([[-0.004, -0.2], [0.004, -0.2], [0.004, 0.1], [-0.004, 0.1]], cd); for (const s of [-1, 1]) c.front([[s * 0.06, -0.04], [s * 0.13, -0.04], [s * 0.13, -0.058], [s * 0.06, -0.058]], cd); out.add(c);
  } else if (w.jumper || knit(W.top.kind)) { /* the jumper's rib hangs over the waist */ }
  else if (W.top.kind === "dungarees" && !sk) for (const s of [-1, 1]) out.add(ball([s * wide(0.035) * 1.04, 0.035, 0], 0.006, 0.011, 0.011, BRASS, 6, 3));
  else if (sk) out.add(loft([R(0.026, 1.03, 0.004), R(0.028, 1.03, 0.012), R(0.07, 1.0, 0.011), R(0.072, 0.98, 0.004)], sk.sash ?? sk.apron ?? shade(k, 0.72)));
  else if (!TOON) belt(W.top.kind === "captain" ? hx("#2a2622") : W.top.kind === "tunic" ? GOLD : LEATHER, W.top.kind === "tunic" ? hx("#3f9aa0") : BRASS);
  if (TOON && !coat && !w.jumper && !knit(W.top.kind)) { // a wide belt, and under it for some a split tunic (gear.ts)
    const o = outfitOf(L), H = { wide, deep, round: (y: number, q: number, g: number) => R(y, q, g) };
    if (o.tabard && !sk && !w.armored) {
      const from = out.mesh().length; tabardGear(H, o, shade(W.top.rgb, 0.88), out); const to = out.mesh().length;
      cloth = { from, trim: to, to, len: 0.34, flare: 0.04, depth: hd * 1.15, lap: 0.115 * B.leg * B.thigh };
    }
    if (B.belly[0] <= 0.05 && !w.armored) beltGear(H, o, out);
  }
  const m = out.mesh(); if (cloth) { CLOTH.set(m, cloth); return m; }
  // (the seat's lower half is lit as the two legs it runs into)
  const lx = B.legX, on = coat ? undefined : laidOf(m); // (its pockets too)
  return bendNormals(m, (p, n, v) => { const t = clamp((0.03 - p[1]) / 0.1, 0, 1), x = p[0] - Math.sign(p[0]) * lx, dx = x * p[0] < 0 ? x * 0.3 : x, l = Math.hypot(dx, p[2]) || 1; return !t || (v >= seat && !on?.has(Math.floor(v / 3))) ? null : [lerp(n[0], dx / l, t), lerp(n[1], 0, t), lerp(n[2], p[2] / l, t)]; });
}
/** the part of a hips mesh that is a skirt (its dots and apron from `trim` on), and its shape (for `seated`) */
type Cloth = { from: number; trim: number; to: number; len: number; flare: number; depth: number; lap: number };
const CLOTH = new WeakMap<Float32Array, Cloth>();
const LAPS = new WeakMap<Float32Array, Map<number, Float32Array>>();
/**
 * The hips of someone whose thighs are raised by `pitch` (radians): a skirt follows the thighs over the lap and hangs
 * from the knees, instead of standing straight down with the legs out through its front. Trousers come back as they
 * are. Kept in steps of a twentieth of a radian, so a rower does not remake it every frame.
 */
export function seated(hips: Float32Array, pitch: number): Float32Array {
  const c = CLOTH.get(hips), step = Math.round(Math.min(1.6, pitch) * 20);
  if (!c || step < 10) return hips;
  let laps = LAPS.get(hips); if (!laps) LAPS.set(hips, laps = new Map());
  const had = laps.get(step); if (had) return had;
  const m = hips.slice(), J = -0.05, KNEE = 0.41;
  for (let i = c.from; i < c.to; i += 7) {
    const s = J - m[i + 1]!, q = -m[i + 2]!, t = Math.max(0, Math.min(1, (s + 0.06) / 0.16)), a = (step / 20) * t * t * (3 - 2 * t), sn = Math.sin(a), cs = Math.cos(a);
    // (it lies down on the thighs: the flare that stood out before and behind is pressed flat, more of it further down)
    const wide = c.depth + c.flare * Math.pow(Math.max(0, s) / c.len, 0.75), flat = q * (1 + (Math.min(1, c.lap / wide) - 1) * t), along = Math.min(s, KNEE), over = s - along;
    m[i + 1] = J - cs * along + sn * flat - over; m[i + 2] = -(sn * along + cs * flat);
  }
  // (dots and apron behind the legs are sat on: left out, or they would show through the cloth where it folds)
  for (let i = c.trim; i < c.to; i += 21) if (hips[i + 2]! + hips[i + 9]! + hips[i + 16]! > 0) m.copyWithin(i + 7, i, i + 7), m.copyWithin(i + 14, i, i + 7);
  setLaid(m, laidOf(hips)); laps.set(step, m);
  return m;
}
const SKIRTS: Partial<Record<string, { len: number; flare: number; pleat?: boolean; hem?: RGB; apron?: RGB; dots?: RGB; sash?: RGB; check?: RGB }>> = {
  skirt: { len: 0.4, flare: 0.1 }, dots: { len: 0.44, flare: 0.11, hem: WHITE, dots: WHITE, sash: WHITE }, apron: { len: 0.5, flare: 0.09, apron: hx("#f1ead8") },
  pleats: { len: 0.36, flare: 0.1, pleat: true }, ruffle: { len: 0.52, flare: 0.14, hem: hx("#d9902f"), check: hx("#f2eee4") },
  plaid: { len: 0.46, flare: 0.1, pleat: true, hem: hx("#7a2f2a"), check: hx("#d9a640") }, wave: { len: 0.54, flare: 0.13, hem: hx("#2f6ea5"), check: hx("#2f6ea5"), sash: hx("#2f6ea5") },
};

// ───────────────────────── legs and feet ─────────────────────────
const WOOL: RGB = hx("#8f979c");
export function thighModel(L: Look): Float32Array {
  const B = bodyOf(L), g = B.leg, { legs } = wearOf(L), skin = SKINS[L.skin]!.rgb, bare = !!SKIRTS[legs.kind] || legs.kind === "shorts", out = new Low(), k = bare ? skin : legs.rgb, f = bare ? 0.95 : 1;
  /** a leg's rows, fuller at the top and tapering to the knee */
  const full = (rows: [number, number][], most = 1) => rows.map(([y, r]): [number, number] => [y, r * (1 + (B.thigh - 1) * most * clamp((y + 0.41) / 0.31, 0, 1))]);
  out.add(limb(full([[0.045, 0.034 * g], [0.03, 0.058 * g], [-0.01, 0.079 * g * f], [-0.08, 0.0925 * g * f], [-0.18, 0.087 * g * f], [-0.32, 0.071 * g * f], [-0.41, 0.066 * g * f], [-0.44, 0.056 * g], [-0.462, 0.028 * g]]), legs.kind === "striped" ? (r) => (r & 1 ? WOOL : k) : k));
  if (legs.kind === "sirwal") out.add(limb(full([[0.05, 0.05 * g], [0.03, 0.085 * g], [0, 0.104 * g], [-0.1, 0.116 * g], [-0.24, 0.112 * g], [-0.38, 0.1 * g], [-0.44, 0.09 * g], [-0.462, 0.05 * g]], 0.5), k));
  if (legs.kind === "shorts") out.add(limb(full([[0.05, 0.04 * g], [0.03, 0.062 * g], [-0.01, 0.082 * g], [-0.08, 0.0955 * g], [-0.27, 0.0935 * g], [-0.305, 0.0945 * g], [-0.307, 0.084 * g]]), (r) => (r >= 4 ? shade(legs.rgb, 0.85) : legs.rgb)));
  return bendNormals(out.mesh(), (p, n) => { const t = clamp((p[1] + 0.1) / 0.06, 0, 1); return t ? [n[0], n[1] * (1 - t), n[2]] : null; });
}
export function shinModel(L: Look): Float32Array {
  const B = bodyOf(L), g = B.leg, { legs, shoes } = wearOf(L), skin = SKINS[L.skin]!.rgb, leg = new Low(), out = new Low(), s = shoes.rgb, sole = shade(s, 0.62);
  const long = legs.kind === "long" || legs.kind === "striped", band = legs.kind === "striped", rolled = legs.kind === "rolled", k = legs.rgb;
  // the leg: a calf swelling behind, a narrow ankle (left out where a trouser leg hides it)
  if (!long || shoes.kind === "sandal" || shoes.kind === "bare" || shoes.kind === "shoe" || shoes.kind === "clog") leg.add(limb([[long || rolled ? 0.038 : 0.045, 0.03 * g], [0.02, 0.055 * g], [0, 0.0625 * g], [-0.08, 0.0605 * g, 0.006], [-0.15, 0.059 * g, 0.009], [-0.27, 0.046 * g, 0.004], [-0.37, 0.0375 * g], [-0.45, 0.0385 * g]], skin));
  const tuck = shoes.kind === "boot" ? -0.29 : shoes.kind === "welly" ? -0.18 : 0; // (trouser legs go into boots)
  if (band && !tuck) leg.add(limb([[0.045, 0.034 * g], [0.025, 0.06 * g], [0, 0.068 * g], [-0.07, 0.067 * g, 0.001], [-0.15, 0.066 * g, 0.003], [-0.23, 0.064 * g, 0.003], [-0.3, 0.062 * g, 0.002], [-0.415, 0.0655 * g, -0.002], [-0.417, 0.054 * g, -0.002]], (r) => (r & 1 ? WOOL : k)));
  else if (band) leg.add(limb([[0.045, 0.034 * g], [0.025, 0.06 * g], [0, 0.068 * g], [-0.07, 0.067 * g, 0.001], [-0.12, 0.0665 * g, 0.002], [-0.17, 0.0655 * g, 0.003], ...(tuck < -0.2 ? [[tuck, 0.0635 * g, 0.003]] : []) as [number, number, number][]], (r) => (r & 1 ? WOOL : k)));
  else if (long) leg.add(limb([[0.045, 0.034 * g], [0.025, 0.06 * g], [0, 0.068 * g], [-0.15, 0.066 * g, 0.003], ...(tuck ? [[tuck, 0.0635 * g, 0.003]] : [[-0.3, 0.058 * g, 0.002], [-0.4, 0.0605 * g, -0.002], [-0.418, 0.066 * g, -0.002], [-0.42, 0.054 * g, -0.002]]) as [number, number, number][]], k));
  if (rolled) leg.add(limb([[0.045, 0.034 * g], [0.025, 0.06 * g], [0, 0.069 * g], [-0.17, 0.0705 * g, 0.004], [-0.173, 0.078 * g, 0.004], [-0.226, 0.077 * g, 0.004], [-0.228, 0.066 * g, 0.004]], (r) => (r >= 3 ? shade(k, 1.18) : k)));
  if (legs.kind === "sirwal") leg.add(limb([[0.05, 0.06 * g], [0.03, 0.09 * g], [-0.03, 0.098 * g], [-0.12, 0.099 * g, 0.004], [-0.2, 0.09 * g, 0.004], [-0.236, 0.074 * g, 0.004], [-0.24, 0.078 * g, 0.004], [-0.266, 0.077 * g, 0.004], [-0.268, 0.062 * g, 0.004]], (r) => (r >= 5 ? GOLD : k)));
  /** a foot from heel to toe: [z, half width, top height] slices over a flat sole */
  const Y = -0.482, foot = (rows: [number, number, number][], c: RGB, y0 = Y): Low => loft(rows.map(([z, x, y]) => ([[-0.86, 0], [-1, 0.35], [-0.84, 0.74], [-0.42, 1], [0.42, 1], [0.84, 0.74], [1, 0.35], [0.86, 0]] as V2[]).map(([u, v]) => [u * x, lerp(y0, y, v), z] as V3)), c);
  const slab = (o: number, c: RGB, h = 0.018) => { const p: V2[] = [[0.052, 0.02], [0.05, 0.04], [0.0, 0.048], [-0.07, 0.046], [-0.13, 0.05], [-0.162, 0.036], [-0.172, 0.014]], r = (y: number): V3[] => [...p.map(([z, x]) => [x + o, y, z + (z > 0 ? o : -o)] as V3), ...[...p].reverse().map(([z, x]) => [-x - o, y, z + (z > 0 ? o : -o)] as V3)]; return loft([r(Y - 0.006), r(Y - 0.006 + h)], c); };
  const bareFoot = () => foot([[0.046, 0.024, -0.45], [0.036, 0.034, -0.425], [0.0, 0.0375, -0.4], [-0.04, 0.038, -0.424], [-0.09, 0.042, -0.45], [-0.135, 0.044, -0.461], [-0.158, 0.034, -0.465], [-0.166, 0.02, -0.47]], skin);
  switch (shoes.kind) {
    case "bare": { const f = bareFoot(); for (const x of [-0.021, -0.003, 0.014]) f.stamp([[x - 0.0016, -0.137], [x + 0.0016, -0.137], [x + 0.0016, -0.18], [x - 0.0016, -0.18]], shade(skin, 0.78), (p) => [p[0], p[2]], (n) => n[1] > 0 || n[2] < -0.4); out.add(f.shift(0, -0.004, 0)); break; }
    case "sandal": {
      out.add(bareFoot(), slab(0.001, s, 0.016));
      out.add(foot([[-0.092, 0.046, -0.4445], [-0.094, 0.0478, -0.4435], [-0.12, 0.0482, -0.4535], [-0.122, 0.046, -0.456]], s, Y + 0.002)); // the strap over the toes
      out.add(limb([[-0.402, 0.041 * Math.max(g, 0.95)], [-0.404, 0.0455], [-0.422, 0.0455], [-0.424, 0.041]], s)); break; // and round the ankle
    }
    case "shoe": out.add(slab(0.003, sole), foot([[0.054, 0.03, -0.435], [0.042, 0.043, -0.418], [0.0, 0.047, -0.413], [-0.04, 0.047, -0.428], [-0.09, 0.0485, -0.444], [-0.14, 0.0475, -0.451], [-0.168, 0.032, -0.46], [-0.176, 0.016, -0.468]], s)); break;
    case "clog": out.add(foot([[0.058, 0.03, -0.448], [0.042, 0.047, -0.434], [0.0, 0.051, -0.428], [-0.05, 0.052, -0.412], [-0.1, 0.053, -0.42], [-0.15, 0.045, -0.436], [-0.185, 0.026, -0.434], [-0.2, 0.01, -0.424]], s, Y - 0.004).stamp([[-0.06, 0.075], [0.06, 0.075], [0.06, -0.21], [-0.06, -0.21]], shade(s, 0.82), (p) => [p[0], p[2]], (n) => n[1] < -0.5)); break;
    case "boot": case "welly": {
      const top = shoes.kind === "welly" ? -0.16 : -0.27, r = Math.max(0.93, g);
      out.add(slab(0.005, sole, 0.022), foot([[0.058, 0.03, -0.425], [0.046, 0.045, -0.4], [0.0, 0.05, -0.385], [-0.045, 0.05, -0.405], [-0.09, 0.0505, -0.432], [-0.14, 0.05, -0.44], [-0.17, 0.037, -0.448], [-0.18, 0.018, -0.46]], s));
      out.add(limb([[-0.456, 0.044 * r, 0.004], [-0.41, 0.0515 * r, 0.004], [-0.36, 0.055 * r, 0.002], [top - 0.03, (long ? 0.0705 : 0.0665) * r, 0.004], [top - 0.028, (long ? 0.076 : 0.071) * r, 0.004], [top, (long ? 0.076 : 0.072) * r, 0.004], [top + 0.002, 0.056 * r, 0.004]], (q) => (q >= 3 ? shade(s, shoes.kind === "welly" ? 1.25 : 0.78) : s)));
      if (shoes.kind === "boot" && TOON) bootCuff(outfitOf(L), top, r, s, out);
      else if (shoes.kind === "boot") for (let i = 0; i < 3; i++) { const y = -0.4 + i * 0.03, z = -0.052 * r - 0.006 + i * 0.0002; out.add(tube([[-0.018, y, z + 0.002], [0.018, y + 0.004, z + 0.002]], [0.0035, 0.0035], hx("#d8c39a"), 5)); }
      break;
    }
  }
  // chunky, friendly feet: wider and longer round the ankle, the soles where they were
  const fx = TOON ? 0.24 : 0.13, fz = TOON ? 0.16 : 0.1; out.move((p) => { const e = clamp((-0.36 - p[1]) / 0.06, 0, 1); return [p[0] * (1 + fx * e), p[1], p[2] * (1 + fz * e)]; });
  return leg.add(out).mesh();
}
