// Turns designs from ProcThreeTree (https://github.com/SamG-Coder/ProcThreeTree, MIT) into the few numbers that
// medieval/trees.ts and medieval/undergrowth.ts build light models from. A tree there is 100,000 triangles and more; what is
// kept is its trunk, its biggest limbs, and where its leaves are, as clumps (or a spruce's boughs).
//
//   git clone https://github.com/SamG-Coder/ProcThreeTree /tmp/pt && npm i --prefix /tmp/pt --ignore-scripts
//   node tools/plants/bake.mjs /tmp/pt        (writes medieval/plant-shapes.ts; the same input gives the same file)
//
// Another plant: add a line to TREES or PLANTS (any `species` of the tool's catalogue, another `seed` for another shape).
import { writeFileSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { resolve } from "node:path";

const at = process.argv[2];
if (!at) { console.error("node tools/plants/bake.mjs <a checkout of ProcThreeTree>"); process.exit(1); }
const { grow, rules } = await import(pathToFileURL(resolve(at, "src/index.js")));

/** `tall` (m): how high it stands in the game; `clumps`, `limbs`: how many to keep; `boughs`: a spruce's, [skirts, boughs in each] */
const TREES = {
  spruceA: { species: "Norway Spruce", seed: 3, tall: 13, boughs: [11, 8] },
  spruceB: { species: "Norway Spruce", seed: 8, tall: 17, boughs: [13, 8] },
  pine: { species: "Scots Pine", seed: 3, tall: 14, clumps: 16, limbs: 7 },
  oakA: { species: "English Oak", seed: 3, tall: 10.6, clumps: 19, limbs: 8 },
  oakB: { species: "English Oak", seed: 11, tall: 11, clumps: 19, limbs: 8 },
  ash: { species: "Golden Ash", seed: 3, tall: 13.4, clumps: 18, limbs: 7 },
  elm: { species: "Wych Elm", seed: 3, tall: 13, clumps: 18, limbs: 7 },
  birchA: { species: "Silver Birch", seed: 3, tall: 11.4, clumps: 15, limbs: 6 },
  birchB: { species: "Silver Birch", seed: 14, tall: 10.4, clumps: 14, limbs: 6 },
  rowan: { species: "European Rowan", seed: 3, tall: 8.4, clumps: 14, limbs: 6 },
  hazel: { species: "Common Hazel", seed: 3, tall: 1.8, clumps: 9, limbs: 6 },
  juniper: { species: "Common Juniper", seed: 3, tall: 3, clumps: 9, limbs: 0 },
  alder: { species: "Black Alder", seed: 3, tall: 12, clumps: 15, limbs: 7 },
  willow: { species: "White Willow", seed: 3, tall: 11, clumps: 18, limbs: 8 },
  aspen: { species: "European Aspen", seed: 3, tall: 14.6, clumps: 15, limbs: 6 },
  birdcherry: { species: "Bird Cherry", seed: 3, tall: 8.6, clumps: 14, limbs: 6 },
  hawthorn: { species: "Common Hawthorn", seed: 3, tall: 5.2, clumps: 12, limbs: 6 },
  larch: { species: "European Larch", seed: 3, tall: 18, boughs: [13, 7] },
  fellbirch: { species: "Mountain Birch", seed: 3, tall: 4.4, clumps: 9, limbs: 6 },
  yew: { species: "English Yew", seed: 3, tall: 8.6, clumps: 14, limbs: 8 },
  // the brush
  elder: { species: "Black Elder", seed: 3, tall: 2.9, clumps: 9, limbs: 6 },
  holly: { species: "English Holly", seed: 3, tall: 2.9, clumps: 9, limbs: 0 },
  dogrose: { species: "Dog Rose", seed: 3, tall: 1.5, clumps: 8, limbs: 6 },
  seabuckthorn: { species: "Sea Buckthorn", seed: 3, tall: 2, clumps: 8, limbs: 6 },
  gorse: { species: "Western Gorse", seed: 3, tall: 1.2, clumps: 8, limbs: 0 },
  dwarfbirch: { species: "Dwarf Birch", seed: 3, tall: 0.8, clumps: 7, limbs: 6 },
  youngspruce: { species: "Norway Spruce", seed: 5, tall: 2.5, boughs: [6, 6] },
  youngash: { species: "Golden Ash", seed: 5, tall: 2.7, clumps: 6, limbs: 5 },
  // the old ones, deep in the big woods
  oldoak: { species: "English Oak", seed: 5, tall: 23, clumps: 34, limbs: 15 },
  oldash: { species: "Golden Ash", seed: 7, tall: 27, clumps: 30, limbs: 13 },
  oldspruce: { species: "Norway Spruce", seed: 21, tall: 32, boughs: [19, 10] },
  oldpine: { species: "Scots Pine", seed: 9, tall: 26, clumps: 24, limbs: 11 },
};
/** `stems` and `leaves`: how many to keep; `long`: its leaves are as tall as it is; `fan`: a woody dwarf, kept as that many sprigs from the ground to its outline */
const PLANTS = {
  cattail: { species: "Broadleaf Cattail", seed: 3, tall: 1.75, stems: 7, leaves: 15, long: true },
  cottongrass: { species: "Cotton Grass", seed: 3, tall: 0.5, stems: 9, leaves: 12 },
  thistle: { species: "Spear Thistle", seed: 3, tall: 1.05, stems: 5, leaves: 16 },
  heather: { species: "Common Heather", seed: 3, tall: 0.5, fan: 36 },
  bracken: { species: "Bracken", seed: 3, tall: 0.95, box: true },
  fern: { species: "Male Fern", seed: 3, tall: 0.75, box: true },
  bilberry: { species: "Bilberry", seed: 3, tall: 0.4, fan: 26 },
  lingonberry: { species: "Lingonberry", seed: 3, tall: 0.2, fan: 26 },
  crowberry: { species: "Black Crowberry", seed: 3, tall: 0.2, fan: 26 },
  cloudberry: { species: "Cloudberry", seed: 3, tall: 0.19, box: true },
  bulrush: { species: "Common Bulrush", seed: 3, tall: 1.5, stems: 14, leaves: 6, long: true },
  softrush: { species: "Soft Rush", seed: 3, tall: 0.75, box: true },
  horsetail: { species: "Water Horsetail", seed: 3, tall: 0.6, box: true },
  seaholly: { species: "Sea Holly", seed: 3, tall: 0.48, box: true },
  nettle: { species: "Stinging Nettle", seed: 3, tall: 0.95, box: true },
  marram: { species: "Marram Grass", seed: 3, tall: 0.85, box: true },
  marigold: { species: "Marsh Marigold", seed: 3, tall: 0.32, box: true },
  iris: { species: "Yellow Flag Iris", seed: 3, tall: 1, box: true },
  foxglove: { species: "Foxglove", seed: 3, tall: 1.35, box: true },
  cowparsley: { species: "Cow Parsley", seed: 3, tall: 1, box: true },
  waterlily: { species: "White Water Lily", seed: 3, tall: 0.14, box: true },
};

const R = (v) => Math.round(v), cm = (v) => R(v * 100), mm = (v) => R(v * 1000);
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const sorted = (l, f) => l.map((v, i) => [f(v, i), i, v]).sort((a, b) => b[0] - a[0] || a[1] - b[1]).map((o) => o[2]);
const pct = (l, p) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

/** the tool's branches: each a line of [x, y, z, radius], and which one it grows from */
function branches(wood, k) {
  const { lodGrids: g, rigLinks: l } = wood, P = wood.attributes.position.array, out = [];
  for (let i = 0, start = 0; i < g.length; i += 3) {
    const rows = g[i], sides = g[i + 1], extra = l[i + 2], pts = [];
    for (let r = extra; r <= rows; r++) {
      const ring = Array.from({ length: sides }, (_, s) => { const o = (start + r * (sides + 1) + s) * 3; return [P[o] * k, P[o + 1] * k, P[o + 2] * k]; });
      const c = [0, 1, 2].map((a) => ring.reduce((v, q) => v + q[a], 0) / sides);
      pts.push([...c, ring.reduce((v, q) => v + dist(q, c), 0) / sides]);
    }
    start += (rows + 1) * (sides + 1);
    out.push({ pts, parent: i ? l[i] : -1, kind: g[i + 2], len: dist(pts[0], pts[pts.length - 1]) });
  }
  return out;
}
const along = (pts, t) => { const f = t * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(f)), a = f - i; return pts[i].map((v, k) => v + (pts[i + 1][k] - v) * a); };

/** the middles of the leaves' triangles, `most` of them, evenly picked */
function leafPoints(g, k, most) {
  const ix = g.index.array, P = g.attributes.position.array, n = ix.length / 3, step = Math.max(1, n / most), out = [];
  for (let f = 0; f < n; f += step) { const t = Math.floor(f) * 3; out.push([0, 1, 2].map((a) => ((P[ix[t] * 3 + a] + P[ix[t + 1] * 3 + a] + P[ix[t + 2] * 3 + a]) / 3) * k)); }
  return out;
}
/** `n` of the points, each as far as can be from those before it */
function spread(pts, n) {
  const got = [sorted(pts, (p) => p[1])[0]], d = pts.map((p) => dist(p, got[0]));
  while (got.length < n) { let b = 0; for (let i = 1; i < pts.length; i++) if (d[i] > d[b]) b = i; got.push(pts[b]); pts.forEach((p, i) => { d[i] = Math.min(d[i], dist(p, pts[b])); }); }
  return got;
}
/** the leaves gathered in `n` clumps: middle, top, bottom, then how far out six ways above the middle and six ways below */
function clumps(pts, n) {
  let mid = spread(pts, n), of = [];
  for (let step = 0; step < 24; step++) {
    of = pts.map((p) => { let b = 0, bd = Infinity; mid.forEach((m, i) => { const d = dist(m, p); if (d < bd) { bd = d; b = i; } }); return b; });
    mid = mid.map((m, i) => { const mine = pts.filter((_, j) => of[j] === i); return mine.length ? [0, 1, 2].map((a) => mine.reduce((v, p) => v + p[a], 0) / mine.length) : m; });
  }
  return mid.map((m, i) => {
    const mine = pts.filter((_, j) => of[j] === i), all = pct(mine.map((p) => Math.hypot(p[0] - m[0], p[2] - m[2])), 0.85) || 0.2;
    const ring = (up) => Array.from({ length: 6 }, (_, s) => {
      const a = ((s + (up ? 0 : 0.5)) / 6) * Math.PI * 2, near = mine.filter((p) => (p[1] > m[1]) === up && Math.cos(Math.atan2(p[2] - m[2], p[0] - m[0]) - a) > 0.8);
      return cm(Math.min(all * 1.35, Math.max(all * 0.6, near.length > 3 ? pct(near.map((p) => Math.hypot(p[0] - m[0], p[2] - m[2])), 0.85) : 0)));
    });
    return [...m.map(cm), cm(pct(mine.map((p) => p[1]), 0.97) - m[1]), cm(m[1] - pct(mine.map((p) => p[1]), 0.03)), ...ring(true), ...ring(false)];
  }).sort((a, b) => b[1] - a[1]);
}

function tree(o) {
  const g = grow(rules({ species: o.species, seed: o.seed })); g.foliage.computeBoundingBox(); g.wood.computeBoundingBox();
  const k = o.tall / Math.max(g.foliage.boundingBox.max.y, g.wood.boundingBox.max.y), all = branches(g.wood, k), trunk = all[0].pts, line = (pts, ts) => ts.flatMap((t) => { const p = along(pts, t); return [cm(p[0]), cm(p[1]), cm(p[2]), mm(p[3])]; });
  // (a shrub has several trunks: its limbs are then the biggest of all its stems)
  const out = { tall: cm(o.tall), trunk: line(trunk, [0, 0.035, 0.1, 0.3, 0.5, 0.72, 1]), limbs: [], clumps: [], boughs: [] };
  if (o.boughs) {
    const [tiers, round] = o.boughs, first = all.filter((b) => b.parent === 0 && b.len > 0.15), lo = Math.min(...first.map((b) => b.pts[0][1])), hi = o.tall * 0.97;
    for (let i = 0; i < tiers; i++) {
      const y0 = lo + ((hi - lo) * i) / tiers, y1 = lo + ((hi - lo) * (i + 1)) / tiers, n = i > tiers * 0.6 ? round - 2 : round, here = first.filter((b) => b.pts[0][1] >= y0 && b.pts[0][1] < y1), turn = (i * 0.37) % 1;
      const reach = Math.max(0.3, pct(here.map((b) => b.len), 0.5));
      for (let s = 0; s < n; s++) {
        const a = ((s + turn) / n) * Math.PI * 2, mine = here.filter((b) => { const e = b.pts[b.pts.length - 1]; return Math.cos(Math.atan2(e[2] - b.pts[0][2], e[0] - b.pts[0][0]) - a) > Math.cos(Math.PI / n); }), b = sorted(mine, (m) => m.len)[0];
        // where it leaves the trunk, which way, how far out its tip is and how high
        if (b) { const e = b.pts[b.pts.length - 1], q = b.pts[0]; out.boughs.push([cm(q[1]), R(((Math.atan2(e[2] - q[2], e[0] - q[0]) + Math.PI * 2) % (Math.PI * 2)) * 100), cm(Math.hypot(e[0] - q[0], e[2] - q[2])), cm(e[1])]); }
        else out.boughs.push([cm((y0 + y1) / 2), R(a * 100), cm(reach * 0.8), cm((y0 + y1) / 2 - reach * 0.1)]);
      }
    }
    return out;
  }
  out.limbs = sorted(all.slice(1), (b) => b.len * Math.sqrt(b.pts[0][3])).slice(0, o.limbs).map((b) => line(b.pts, [0, 0.45, 0.9]));
  out.clumps = clumps(leafPoints(g.foliage, k, 3500), o.clumps);
  return out;
}

/** a small plant's pieces (triangles that share corners), each as a line of points and how wide it is */
function pieces(g, k) {
  const ix = g.index.array, P = g.attributes.position.array, up = Int32Array.from({ length: P.length / 3 }, (_, i) => i), root = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
  for (let i = 0; i < ix.length; i += 3) { up[root(ix[i])] = root(ix[i + 1]); up[root(ix[i])] = root(ix[i + 2]); }
  const by = new Map();
  for (const i of new Set(ix)) { const r = root(i); if (!by.has(r)) by.set(r, []); by.get(r).push([P[i * 3] * k, P[i * 3 + 1] * k, P[i * 3 + 2] * k]); }
  return [...by.values()].map((v) => {
    // its long axis: from the corner furthest from the middle to the one furthest from that
    const c = [0, 1, 2].map((a) => v.reduce((s, p) => s + p[a], 0) / v.length), p0 = sorted(v, (p) => dist(p, c))[0], p1 = sorted(v, (p) => dist(p, p0))[0], [a, b] = p0[1] < p1[1] ? [p0, p1] : [p1, p0];
    const L = dist(a, b) || 1e-6, d = [0, 1, 2].map((q) => (b[q] - a[q]) / L), t = (p) => ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1] + (p[2] - a[2]) * d[2]) / L;
    const slab = (lo, hi) => { const s = v.filter((p) => t(p) >= lo && t(p) <= hi); return s.length ? s : [c]; }, mean = (s) => [0, 1, 2].map((q) => s.reduce((n, p) => n + p[q], 0) / s.length);
    const mid = slab(0.35, 0.65), m = mean(mid);
    return { a, b, m, L, w: Math.max(...mid.map((p) => dist(p, m))), c };
  });
}
function plant(o) {
  const g = grow(rules({ species: o.species, seed: o.seed })), f = g.foliage; f.computeBoundingBox(); const bb = f.boundingBox, k = o.tall / bb.max.y;
  const out = { tall: mm(o.tall), wide: mm(Math.max(bb.max.x - bb.min.x, bb.max.z - bb.min.z) * k), stems: [], leaves: [] };
  if (o.box) return out; // (flat cards there: only its size is of use)
  const line = (...p) => p.flatMap((q) => q.map(mm));
  if (o.fan) { out.stems = spread(leafPoints(f, k, 3000).filter((p) => p[1] > o.tall * 0.42), o.fan).map((p) => [...line([p[0] * 0.3, 0, p[2] * 0.3], [p[0] * 0.72, p[1] * 0.55, p[2] * 0.72], p), 0, 0, 0]); return out; }
  const all = pieces(f, k), ground = all.filter((p) => p.a[1] < o.tall * 0.08 && p.L > o.tall * 0.3);
  // what sits on a stem's top is its head: how far it reaches down from the tip, and how wide it is
  const upper = all.filter((p) => !ground.includes(p) && p.c[1] > o.tall * 0.5), headed = ground.map((s) => { const mine = upper.filter((h) => dist(h.c, s.b) < o.tall * 0.16); return { s, mine }; });
  const stems = sorted(headed.filter((h) => h.mine.length), (h) => h.mine.length * 1e-3 + h.s.L).slice(0, o.stems);
  out.stems = stems.map(({ s, mine }) => { const ys = mine.flatMap((h) => [h.a[1], h.b[1]]); return [...line(s.a, s.m, s.b), mm(s.w), mm(Math.max(...ys) - Math.min(...ys)), mm(pct(mine.map((h) => Math.hypot(h.c[0] - s.b[0], h.c[2] - s.b[2]) + h.w * 0.5), 0.8))]; });
  const used = new Set(stems.map((s) => s.s)), blades = all.filter((p) => !used.has(p) && p.L > o.tall * 0.14 && (o.long || p.L < o.tall * 0.55) && p.c[1] < o.tall * 0.85 && !upper.some((h) => h === p && p.L < o.tall * 0.2)), pick = sorted(blades, (p) => p.L * p.w), step = Math.max(1, Math.min(pick.length, o.leaves * 3) / o.leaves);
  for (let i = 0; i < Math.min(o.leaves, pick.length); i++) { const p = pick[Math.floor(i * step)], away = Math.hypot(p.a[0], p.a[2]) <= Math.hypot(p.b[0], p.b[2]) || p.a[1] < o.tall * 0.08; out.leaves.push([...(away ? line(p.a, p.m, p.b) : line(p.b, p.m, p.a)), mm(p.w)]); }
  return out;
}

const make = (list, f) => Object.entries(list).map(([n, o]) => `  // ${o.species}, seed ${o.seed}\n  ${n}: ${JSON.stringify(f(o)).replace(/"(\w+)":/g, "$1: ")},`).join("\n");
writeFileSync(fileURLToPath(new URL("../../medieval/plant-shapes.ts", import.meta.url)), `// Made by tools/plants/bake.mjs from ProcThreeTree's plants (https://github.com/SamG-Coder/ProcThreeTree).
// MIT License, Copyright (c) 2026 SamG-Coder and contributors; the licence is in tools/plants/LICENSE-ProcThreeTree.
// Don't edit by hand: change the list in bake.mjs and run it again.

/** a tree, in centimetres: \`trunk\` and each limb are points x y z and a radius (mm); a clump is its middle, how far up and
 * down it goes, then how far out six ways above and six ways below; a bough is where it leaves the trunk, which way (1/100 rad),
 * how far out its tip is, and how high */
export type TreeShape = { tall: number; trunk: number[]; limbs: number[][]; clumps: number[][]; boughs: number[][] };
/** a small plant, in millimetres: a stem is three points, its half width, and its head's height and half width; a leaf is three points and its half width */
export type PlantShape = { tall: number; wide: number; stems: number[][]; leaves: number[][] };

export const TREE_SHAPES = {
${make(TREES, tree)}
} satisfies Record<string, TreeShape>;

export const PLANT_SHAPES = {
${make(PLANTS, plant)}
} satisfies Record<string, PlantShape>;
`);
console.log("wrote medieval/plant-shapes.ts");
