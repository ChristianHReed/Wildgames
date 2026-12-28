/**
 * Asset check: measures one kind of thing and draws it from five sides, so a new model is judged by numbers and
 * by eye before it goes into a scene. The procedure (budget → parts → recipe → look → gates) is in
 * skills/voxel-lowpoly-modeling/SKILL.md.
 *
 *   npm run asset -- <scene> <kind> [--budget N] [--out dir]
 *   npm run asset -- <scene> list
 *   npm run asset -- <scene> all [--budget N]     (the gates for every kind, no pictures)
 *
 * Scenes: farm, island, home, skerry, highfield, vinara, props (the game's crate, barrel, jar, olive press), animals, carts, people
 * (every character option: people-check.ts), and file (a model exported from Blender by tools/blender/voxel_export.py: npm run asset -- file path/model.json).
 * Writes <out>/<kind>.png (front, right, back, top, three-quarter: flat-lit orthographic views with a 1 m or
 * 10 cm scale bar, drawn here in software, no browser) and <out>/<kind>.json, and prints the gate report:
 *  - triangles against the budget (when one is given)
 *  - size in metres, and where its base sits (things stand on y = 0)
 *  - degenerate (zero-area) triangles
 *  - z-fighting: two differently coloured faces facing the same way in the same plane and overlapping
 *  - wind: a rigid part painted in a colour the scene sways in the wind
 *  - palette: different colours that become one after the 15-shade snap (they merge into one box when voxelized)
 * Exit code 1 when a gate fails.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync } from "node:zlib";
import type { Kind, Part } from "./farm-scene";
import type { Scene } from "./scene";

type V3 = [number, number, number];
const args = process.argv.slice(2);
const flag = (k: string) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : undefined; };
const [sceneName = "", kindName = "list"] = args.filter((a, i) => !a.startsWith("--") && !args[i - 1]?.startsWith("--"));
const budget = flag("--budget") ? Number(flag("--budget")) : null;
const outDir = flag("--out") ?? "_work/asset";

async function sceneOf(name: string): Promise<{ kinds: Kind[]; sway: number[][] }> {
  const fromScene = (s: Scene) => ({ kinds: s.kinds(), sway: [...s.sway.stalk(), ...s.sway.leaf()].map((c) => [...c]) });
  switch (name) {
    case "farm": { const m = await import("./farm-scene"); return { kinds: m.farmKinds(), sway: [] }; }
    case "island": { // the largest island: the things of all its sections, each once
      const m = await import("../island/island-scene"), kinds = new Map<string, Kind>();
      for (const s of [m.islandScene, m.woodScene, m.ridgeScene, m.bayScene]) for (const k of s.kinds()) if (!kinds.has(k.name)) kinds.set(k.name, k);
      return { ...fromScene(m.islandScene), kinds: [...kinds.values()] };
    }
    case "home": return fromScene((await import("../island/chain/home")).homeScene);
    case "skerry": return fromScene((await import("../island/chain/skerry")).skerryScene);
    case "highfield": return fromScene((await import("../island/chain/highfield")).highfieldScene);
    case "vinara": return fromScene((await import("../island/chain/vinara")).vinaraScene);
    case "people": { // the characters: every outfit, hairstyle, beard and hat, standing on the ground
      const { peopleKinds } = await import("./people-check");
      return { kinds: peopleKinds(), sway: [] };
    }
    case "animals": { // sheep, lambs, goats and hens in every coat (-far: the plainer one for a distance; -shorn)
      const { beastKinds } = await import("../island/chain/beasts");
      return { kinds: beastKinds().map((k) => ({ name: k.name, parts: [{ tris: k.tris, solid: true }], at: [] })), sway: [] };
    }
    case "carts": { // the realm's carts and wagons (medieval/kit.ts) on their wheels, and the cart horse in every coat
      const k = await import("../medieval/kit"), { cartHorse } = await import("../medieval/horse"), { drawBeast, moveBeast, standing } = await import("../island/chain/beasts");
      cartHorse();
      const on = (body: number[], wheels: [number, number, number][], pole?: number[]) => { const o = [...body], add = (t: number[], x: number, y: number, z: number) => { for (let i = 0; i < t.length; i += 6) o.push(t[i]! + x, t[i + 1]! + y, t[i + 2]! + z, t[i + 3]!, t[i + 4]!, t[i + 5]!); }; for (const [x, r, z] of wheels) for (const s of [-1, 1]) add(k.loneWheel(r), s * x, r, z); if (pole) add(pole, 0, 0, 2.3); return o; };
      const horse = (coat: number, lo: boolean) => { const m: number[] = [], tris: number[] = [], a = { kind: "horse", state: "look" as const, ph: 0.3, coat }; moveBeast(a, 0, 0, 0, 0, 0, 0.01); drawBeast(m, 0, a, standing(0, 0, 0, 0), 0, { lo }); m.forEach((v, i) => { if (i % 7 < 6) tris.push(v); }); return tris; };
      const one = (name: string, tris: number[]): Kind => ({ name, parts: [{ tris, solid: true }], at: [] });
      return { kinds: [one("farm-cart", on(k.farmCart(), [[0.8, 0.6, 0]])), one("farm-wagon", on(k.farmWagon(), [[0.86, 0.58, 0], [0.86, 0.5, 2.3]], k.wagonPole())), { name: "hitching-rail", parts: k.hitchingRail(), at: [] }, ...[0, 1, 2, 3].map((c) => one(`horse-${c}`, horse(c, false))), one("horse-far", horse(0, true))], sway: [] };
    }
    case "file": { // a model exported from Blender (tools/blender/voxel_export.py): the "kind" is the JSON file's path
      const { readFileSync } = await import("node:fs"), { blenderPart } = await import("./blender");
      const m = JSON.parse(readFileSync(kindName, "utf8"));
      return { kinds: [{ name: kindName, parts: [blenderPart(m)], at: [] }], sway: [] };
    }
    case "boats": { // the boats' plans (game/hulls.ts) as the game draws them: sails set and drawing, and moored with them furled
      (await import("../medieval/ships")).norseBoats(); // (The Realm's own, with the rest)
      const { Boat } = await import("../game/boat"), { FLEET, specOf } = await import("../game/fleet"), { hex } = await import("./farm-scene");
      const sea = { waterY: 0, half: 100, heightAt: () => -50 } as unknown as Scene;
      const kinds = [...FLEET.map((c) => specOf(c, { x: 0, z: 0, yaw: 0 })), { x: 0, z: 0, yaw: 0, rig: "dinghy" as const, scale: 1.2, paint: hex("#d9a93a") }, { x: 0, z: 0, yaw: 0, rig: "sail" as const, id: "ferry", paint: hex("#2f7f86") }].flatMap((spec) => [false, true].map((set) => {
        const b = new Boat(sea, spec); if (set) { b.set = b.setGoal = 1; b.full = 1; b.boom = 0.3; }
        const m: number[] = [], tris: number[] = []; b.mesh(m, 0);
        for (let i = 0; i < m.length; i += 7) tris.push(m[i]!, m[i + 1]! + b.draught + 0.2, m[i + 2]!, m[i + 3]!, m[i + 4]!, m[i + 5]!);
        return { name: `${b.form.id}${set ? "-sailing" : ""}`, parts: [{ tris, solid: true }], at: [] } as Kind;
      }));
      return { kinds, sway: [] };
    }
    case "special": { // what is sold on one island only: things for the house (game/decor.ts) and the garden (game/yard.ts)
      const { DECOR, decorModel } = await import("../game/decor"), { YARD, furnitureTris } = await import("../game/yard");
      const one = (name: string, tris: number[]): Kind => ({ name, parts: [{ tris, solid: true }], at: [] });
      return { kinds: [...DECOR.filter((d) => d.only || d.collect === "great").map((d) => { let t = decorModel(d.id); if (d.slot === "wall") { let low = 0; for (let i = 1; i < t.length; i += 6) low = Math.min(low, t[i]!); t = t.map((v, i) => (i % 6 === 1 ? v - low : v)); } return one(d.id, t); }), ...YARD.filter((y) => y.only).map((y) => one(y.id, furnitureTris(y.id)))], sway: [] };
    }
    case "props": {
      const { warehouse } = await import("../island/chain/dockside"), p = await import("../game/props"), { barnModel, smokehouse } = await import("../game/property");
      const one = (name: string, tris: number[]): Kind => ({ name, parts: [{ tris, solid: true }], at: [] });
      return { kinds: [one("crate", p.crate()), one("barrel", p.barrel()), one("jar", p.jar()), { name: "olive-press", parts: p.olivePress(), at: [] }, one("press-wheel", p.pressWheel()), one("barn", barnModel()), { name: "warehouse", parts: warehouse(), at: [{ x: 0, y: 0, z: 0, yaw: 0 }] }, one("smokehouse", smokehouse())], sway: [] };
    }
  }
  throw new Error(`unknown scene "${name}": farm, island, home, skerry, highfield, vinara, props, special, boats, carts, people or animals`);
}

/** a kind's triangles as one list (x y z r g b per vertex), and which part each triangle came from */
function trianglesOf(k: Kind) {
  const all: number[] = [], partOf: number[] = [], hidden: boolean[] = [];
  k.parts.forEach((p: Part, i) => { if (p.cellsOnly) return; for (let j = 0; j < p.tris.length; j += 18) { for (let q = 0; q < 18; q++) all.push(p.tris[j + q]!); partOf.push(i); hidden.push(!!p.hid?.[j / 18]); } });
  return { t: all, partOf, hidden };
}

const snap = (c: number) => Math.round(Math.max(0, Math.min(1, c)) * 14);
const key = (r: number, g: number, b: number) => `${snap(r)},${snap(g)},${snap(b)}`;
const hex = (r: number, g: number, b: number) => "#" + [r, g, b].map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");

function gates(k: Kind, sway: number[][]) {
  const { t, partOf, hidden } = trianglesOf(k), n = t.length / 18;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 6) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, t[i + a]!); hi[a] = Math.max(hi[a]!, t[i + a]!); }
  const errors: string[] = [], warnings: string[] = [];
  // degenerate triangles, normals and planes
  let degenerate = 0;
  const planes = new Map<string, number[]>(), N: V3[] = [];
  for (let i = 0; i < n; i++) {
    const o = i * 18, p = [0, 1, 2].map((v) => [t[o + v * 6]!, t[o + v * 6 + 1]!, t[o + v * 6 + 2]!] as V3);
    const e1 = p[1]!.map((x, a) => x - p[0]![a]!), e2 = p[2]!.map((x, a) => x - p[0]![a]!);
    const c: V3 = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!], l = Math.hypot(...c);
    if (l < 2e-8) { degenerate++; N.push([0, 0, 0]); continue; }
    const nn = c.map((x) => x / l) as V3; N.push(nn);
    const d = nn[0] * p[0]![0] + nn[1] * p[0]![1] + nn[2] * p[0]![2];
    const k2 = `${Math.round(nn[0] * 200)},${Math.round(nn[1] * 200)},${Math.round(nn[2] * 200)},${Math.round(d * 2000)}`; // (0.5 mm planes)
    let b = planes.get(k2); if (!b) planes.set(k2, (b = [])); b.push(i);
  }
  if (degenerate) warnings.push(`${degenerate} degenerate (zero-area) triangles`);
  // z-fighting: overlapping, differently coloured triangles in one plane facing the same way
  // (faces not drawn while whole, `hid`, and faces wholly under the ground are left out; two colours a shade apart
  // flicker too faintly to see, so they only warn)
  let fights = 0, faint = 0; const fightAt: string[] = [];
  /** the fights by colour pair, with one place and its facing: what to fix first */
  const byPair = new Map<string, { n: number; at: number[]; normal: number[] }>();
  const buried = (i: number) => t[i * 18 + 1]! < -0.03 && t[i * 18 + 7]! < -0.03 && t[i * 18 + 13]! < -0.03;
  const near = (i: number, j: number) => [3, 4, 5].every((q) => Math.abs(snap(t[i * 18 + q]!) - snap(t[j * 18 + q]!)) <= 1);
  const proj = (i: number, ax: number): number[][] => { const o = i * 18, u = (ax + 1) % 3, v = (ax + 2) % 3; return [0, 1, 2].map((q) => [t[o + q * 6 + u]!, t[o + q * 6 + v]!]); };
  const sep = (A: number[][], B: number[][]) => {
    for (const P of [A, B]) for (let e = 0; e < 3; e++) {
      const a = P[e]!, b = P[(e + 1) % 3]!, nx = -(b[1]! - a[1]!), ny = b[0]! - a[0]!;
      let amin = Infinity, amax = -Infinity, bmin = Infinity, bmax = -Infinity;
      for (const q of A) { const d = q[0]! * nx + q[1]! * ny; amin = Math.min(amin, d); amax = Math.max(amax, d); }
      for (const q of B) { const d = q[0]! * nx + q[1]! * ny; bmin = Math.min(bmin, d); bmax = Math.max(bmax, d); }
      const eps = 1e-4 * Math.hypot(nx, ny);
      if (amax <= bmin + eps || bmax <= amin + eps) return true;
    }
    return false;
  };
  // a face with solid stuff on both sides of it (a door's foot standing on the sill, a lintel's underside pressed on
  // the jamb) can't be seen: test a point 2 mm off each side of the face's middle against the kind's pieces
  const pieces = k.parts.flatMap((p: Part) => (p.cellsOnly ? [] : (p.vol ?? []).filter((v) => v.k !== 2)));
  const inside = (q: number[]) => pieces.some((v) => [v.a, v.b, v.n].every((ax, w) => Math.abs((q[0]! - v.c[0]!) * ax[0]! + (q[1]! - v.c[1]!) * ax[1]! + (q[2]! - v.c[2]!) * ax[2]!) < v.h[w]! - 1e-4));
  const sealed = new Map<number, boolean>();
  const enclosed = (i: number) => {
    let e = sealed.get(i);
    if (e === undefined) {
      const o = i * 18, c = [0, 1, 2].map((a) => (t[o + a]! + t[o + 6 + a]! + t[o + 12 + a]!) / 3), nn = N[i]!;
      e = inside(c.map((x, a) => x + nn[a]! * 0.002)) && inside(c.map((x, a) => x - nn[a]! * 0.002));
      sealed.set(i, e);
    }
    return e;
  };
  /** the same test at the middle of two faces (where they overlap, near enough, when one only partly covers the other) */
  const between = (i: number, j: number) => {
    const c = [0, 1, 2].map((a) => (t[i * 18 + a]! + t[i * 18 + 6 + a]! + t[i * 18 + 12 + a]! + t[j * 18 + a]! + t[j * 18 + 6 + a]! + t[j * 18 + 12 + a]!) / 6), nn = N[i]!;
    return inside(c.map((x, a) => x + nn[a]! * 0.002)) && inside(c.map((x, a) => x - nn[a]! * 0.002));
  };
  /** really apart: the smaller face lies wholly on one side of the other's plane, over 1.2 mm off it (the plane list
   * rounds the facing, which far from the origin can put two planes a few mm apart in one group) */
  const apart = (i: number, j: number) => {
    const off = (a: number, b: number) => [0, 6, 12].map((q) => [0, 1, 2].reduce((d, x) => d + N[a]![x]! * (t[b * 18 + q + x]! - t[a * 18 + x]!), 0));
    return [off(i, j), off(j, i)].some((d) => d.every((v) => v > 0.0012) || d.every((v) => v < -0.0012));
  };
  for (const list of planes.values()) {
    if (list.length < 2 || list.length > 3000) continue;
    const nn = N[list[0]!]!, ax = Math.abs(nn[0]) > Math.abs(nn[1]) ? (Math.abs(nn[0]) > Math.abs(nn[2]) ? 0 : 2) : Math.abs(nn[1]) > Math.abs(nn[2]) ? 1 : 2;
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const i = list[a]!, j = list[b]!;
      if (hidden[i] || hidden[j] || buried(i) || buried(j) || (Math.abs(nn[1]) > 0.99 && Math.abs(t[i * 18 + 1]! - lo[1]!) < 0.002)) continue; // (the underside it stands on)
      if (key(t[i * 18 + 3]!, t[i * 18 + 4]!, t[i * 18 + 5]!) === key(t[j * 18 + 3]!, t[j * 18 + 4]!, t[j * 18 + 5]!)) continue;
      if (sep(proj(i, ax), proj(j, ax)) || enclosed(i) || enclosed(j) || between(i, j)) continue;
      if (apart(i, j)) continue;
      if (near(i, j)) { faint++; continue; }
      { fights++;
        const pk = [hex(t[i * 18 + 3]!, t[i * 18 + 4]!, t[i * 18 + 5]!), hex(t[j * 18 + 3]!, t[j * 18 + 4]!, t[j * 18 + 5]!)].sort().join(" / ");
        const g = byPair.get(pk) ?? { n: 0, at: [0, 1, 2].map((q) => +t[i * 18 + q]!.toFixed(2)), normal: N[i]!.map((v) => +v.toFixed(2)) }; g.n++; byPair.set(pk, g);
        if (fightAt.length < 5) fightAt.push(`${hex(t[i * 18 + 3]!, t[i * 18 + 4]!, t[i * 18 + 5]!)} on ${hex(t[j * 18 + 3]!, t[j * 18 + 4]!, t[j * 18 + 5]!)} near (${[0, 1, 2].map((q) => t[i * 18 + q]!.toFixed(2)).join(", ")})`); }
    }
  }
  if (faint) warnings.push(`${faint} coplanar overlapping pairs in colours a shade apart (faint flicker at most)`);
  if (fights) errors.push(`${fights} z-fighting triangle pairs (coplanar, overlapping, different colours): sink one part ≥ 2 mm or stand it ≥ 2 mm proud. ${fightAt.join("; ")}`);
  // colours: the palette, wind colours on rigid parts, colours that merge after the snap
  const used = new Map<string, { rgb: number[]; tris: number }>(), snapped = new Map<string, Set<string>>();
  const swayKeys = new Set(sway.map((c) => c.map((v) => Math.fround(v)).join(",")));
  let windy = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 18, rgb = [t[o + 3]!, t[o + 4]!, t[o + 5]!], h = hex(rgb[0]!, rgb[1]!, rgb[2]!);
    const u = used.get(h) ?? { rgb, tris: 0 }; u.tris++; used.set(h, u);
    const s = key(rgb[0]!, rgb[1]!, rgb[2]!); let set = snapped.get(s); if (!set) snapped.set(s, (set = new Set())); set.add(h);
    const part = k.parts[partOf[i]!]!;
    if (!part.stalks && swayKeys.has(rgb.map((v) => Math.fround(v)).join(","))) windy++;
  }
  if (windy && !k.parts.some((p) => p.stalks || p.soft)) warnings.push(`${windy} triangles use a wind-sway colour: they will sway unless this is a plant`);
  const merged = [...snapped.values()].filter((s) => s.size > 1).map((s) => [...s].join(" = "));
  if (merged.length) warnings.push(`colours that become one when voxelized (15 shades a channel): ${merged.slice(0, 6).join(", ")}${merged.length > 6 ? " …" : ""}`);
  if (budget !== null && n > budget) errors.push(`${n} triangles, over the budget of ${budget}`);
  if (Math.abs(lo[1]!) > 0.02 && lo[1]! > 0) warnings.push(`floats: its lowest point is ${lo[1]!.toFixed(3)} m above y = 0`);
  return {
    kind: k.name, parts: k.parts.length, placed: k.at.length, triangles: n, budget,
    size_m: [0, 1, 2].map((a) => +(hi[a]! - lo[a]!).toFixed(3)), min: lo.map((v) => +v.toFixed(3)), max: hi.map((v) => +v.toFixed(3)),
    palette: [...used.entries()].sort((a, b) => b[1].tris - a[1].tris).map(([h, u]) => `${h} ×${u.tris}`),
    zfight: Object.fromEntries([...byPair.entries()].sort((a, b) => b[1].n - a[1].n)),
    errors, warnings, pass: errors.length === 0,
  };
}

// ── five orthographic views, drawn in software ──
const W = 320;
function views(k: Kind) {
  const { t } = trianglesOf(k), n = t.length / 18;
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < t.length; i += 6) for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a]!, t[i + a]!); hi[a] = Math.max(hi[a]!, t[i + a]!); }
  const c = [0, 1, 2].map((a) => (lo[a]! + hi[a]!) / 2), R = Math.max(0.05, Math.hypot(hi[0]! - lo[0]!, hi[1]! - lo[1]!, hi[2]! - lo[2]!) / 2) * 1.08;
  const sun = (() => { const v = [0.45, 0.8, 0.4], l = Math.hypot(...v); return v.map((x) => x / l); })();
  // camera: yaw (around y, 0 = looking from +z toward -z), pitch (down)
  const cams: [string, number, number][] = [["front", 0, 0], ["right", Math.PI / 2, 0], ["back", Math.PI, 0], ["top", 0, Math.PI / 2 - 1e-4], ["3/4", -0.6, 0.45]];
  const img = new Uint8Array(W * cams.length * W * 3);
  cams.forEach(([, yaw, pitch], ci) => {
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    // view axes: right r, up u, forward f (toward the scene)
    const f = [-sy * cp, -sp, -cy * cp], r = [cy, 0, -sy], u = [r[1]! * f[2]! - r[2]! * f[1]!, r[2]! * f[0]! - r[0]! * f[2]!, r[0]! * f[1]! - r[1]! * f[0]!];
    const S = (W / 2) / R, X0 = ci * W;
    const toS = (p: number[]) => { const d = [p[0]! - c[0]!, p[1]! - c[1]!, p[2]! - c[2]!]; return [W / 2 + (d[0]! * r[0]! + d[1]! * r[1]! + d[2]! * r[2]!) * S, W / 2 - (d[0]! * u[0]! + d[1]! * u[1]! + d[2]! * u[2]!) * S, d[0]! * f[0]! + d[1]! * f[1]! + d[2]! * f[2]!]; };
    const zb = new Float32Array(W * W).fill(Infinity);
    for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) { const o = (y * W * cams.length + X0 + x) * 3, g = 238 - y * 0.08; img[o] = g - 6; img[o + 1] = g - 2; img[o + 2] = g + 4; }
    const px = (x: number, y: number, z: number, col: number[]) => { if (x < 0 || y < 0 || x >= W || y >= W) return; const i = y * W + x; if (z >= zb[i]!) return; zb[i] = z; const o = (y * W * cams.length + X0 + x) * 3; img[o] = col[0]!; img[o + 1] = col[1]!; img[o + 2] = col[2]!; };
    for (let i = 0; i < n; i++) {
      const o = i * 18, P = [0, 1, 2].map((q) => toS([t[o + q * 6]!, t[o + q * 6 + 1]!, t[o + q * 6 + 2]!]));
      const a = [0, 1, 2].map((q) => [t[o + q * 6]!, t[o + q * 6 + 1]!, t[o + q * 6 + 2]!]);
      const e1 = a[1]!.map((x, j) => x - a[0]![j]!), e2 = a[2]!.map((x, j) => x - a[0]![j]!);
      let nn = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!]; const l = Math.hypot(...nn) || 1; nn = nn.map((x) => x / l);
      if (nn[0]! * f[0]! + nn[1]! * f[1]! + nn[2]! * f[2]! > 0) nn = nn.map((x) => -x); // (two-sided: face the camera)
      const lit = 0.42 + 0.58 * Math.max(0, nn[0]! * sun[0]! + nn[1]! * sun[1]! + nn[2]! * sun[2]!);
      const col = [3, 4, 5].map((q) => Math.round(Math.min(1, Math.pow(Math.pow(t[o + q]!, 2.2) * lit * 1.1, 1 / 2.2)) * 255));
      const x0 = Math.max(0, Math.floor(Math.min(P[0]![0]!, P[1]![0]!, P[2]![0]!))), x1 = Math.min(W - 1, Math.ceil(Math.max(P[0]![0]!, P[1]![0]!, P[2]![0]!)));
      const y0 = Math.max(0, Math.floor(Math.min(P[0]![1]!, P[1]![1]!, P[2]![1]!))), y1 = Math.min(W - 1, Math.ceil(Math.max(P[0]![1]!, P[1]![1]!, P[2]![1]!)));
      const ar = (P[1]![0]! - P[0]![0]!) * (P[2]![1]! - P[0]![1]!) - (P[2]![0]! - P[0]![0]!) * (P[1]![1]! - P[0]![1]!);
      if (Math.abs(ar) < 1e-9) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const qx = x + 0.5, qy = y + 0.5;
        const w0 = ((P[1]![0]! - qx) * (P[2]![1]! - qy) - (P[2]![0]! - qx) * (P[1]![1]! - qy)) / ar;
        const w1 = ((P[2]![0]! - qx) * (P[0]![1]! - qy) - (P[0]![0]! - qx) * (P[2]![1]! - qy)) / ar;
        const w2 = 1 - w0 - w1;
        if (w0 < 0 || w1 < 0 || w2 < 0) continue;
        px(x, y, w0 * P[0]![2]! + w1 * P[1]![2]! + w2 * P[2]![2]!, col);
      }
    }
    // a scale bar: 1 m (or 10 cm for small things) along the bottom
    const m = R > 1.2 ? 1 : 0.1, len = Math.round(m * S);
    for (let x = 8; x < 8 + len && x < W - 4; x++) for (let y = W - 10; y < W - 7; y++) { const o = (y * W * cams.length + X0 + x) * 3; img[o] = 40; img[o + 1] = 40; img[o + 2] = 40; }
    for (let y = 0; y < W; y++) { const o = (y * W * cams.length + X0) * 3; img[o] = img[o + 1] = img[o + 2] = 255; } // (a white line between views)
  });
  return png(W * cams.length, W, img);
}

function png(w: number, h: number, rgb: Uint8Array) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 3 + 1)] = 0; Buffer.from(rgb.buffer, rgb.byteOffset + y * w * 3, w * 3).copy(raw, y * (w * 3 + 1) + 1); }
  const crcT = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
  const crc = (b: Buffer) => { let c = -1; for (const x of b) c = crcT[(c ^ x) & 255]! ^ (c >>> 8); return (c ^ -1) >>> 0; };
  const chunk = (type: string, data: Buffer) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ih), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

const main = async () => {
  if (!sceneName) { console.log("npm run asset -- <farm|island|home|skerry|highfield|vinara|props|special|boats|people|animals> <kind|list|all> [--budget N] [--out dir]"); return; }
  const { kinds, sway } = await sceneOf(sceneName);
  const names = [...new Set(kinds.map((k) => k.name))];
  if (kindName === "list") { for (const nm of names) { const ks = kinds.filter((k) => k.name === nm); console.log(`${nm.padEnd(24)} ${ks.length} variant(s), ${ks.reduce((a, k) => a + k.at.length, 0)} placed, ${ks.reduce((a, k) => a + trianglesOf(k).t.length / 18, 0)} tris`); } return; }
  if (kindName === "all") { // the gates only, for every kind (no pictures)
    let bad = 0;
    for (const k of kinds) { const r = gates(k, sway); if (!r.pass) { bad++; console.log(`FAIL ${k.name}: ${r.errors.join(" ")}`); } }
    console.log(`${kinds.length - bad} of ${kinds.length} pass`); if (bad) process.exitCode = 1; return;
  }
  const k = kinds.find((x) => x.name === kindName);
  if (!k) throw new Error(`no kind "${kindName}" in ${sceneName}; try: ${names.join(", ")}`);
  mkdirSync(outDir, { recursive: true });
  const r = gates(k, sway);
  const file = `${outDir}/${(sceneName === "file" ? kindName.split("/").pop()!.replace(/\.json$/, "") : kindName).replace(/[^\w-]+/g, "_")}`;
  writeFileSync(`${file}.png`, views(k)); writeFileSync(`${file}.json`, JSON.stringify(r, null, 2));
  console.log(`${r.kind}: ${r.triangles} tris${budget !== null ? ` / ${budget}` : ""} · ${r.parts} parts · ${r.size_m.join(" × ")} m (x × y × z) · base y ${r.min[1]} · ${r.palette.length} colours`);
  for (const e of r.errors) console.log(`  FAIL ${e}`);
  for (const w of r.warnings) console.log(`  warn ${w}`);
  console.log(`${r.pass ? "PASS" : "FAIL"} · views: ${file}.png (front, right, back, top, 3/4) · report: ${file}.json`);
  if (!r.pass) process.exitCode = 1;
};
main();
