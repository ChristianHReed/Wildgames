/**
 * Is everything that is built held up? (`npm run structure`)
 *
 * Every built thing keeps the real pieces it is made of (`Part.vol`). This stands every town's things where the game
 * stands them, joins the pieces that touch, and follows the joins down to the ground. Whatever is left over is
 * floating. It is checked twice:
 *
 *  - in the town: a chair may be held up by the house's floor, which is another thing
 *  - on its own: what rests on another thing (a chair on the house's floor), and so falls when that goes
 *    (farm/world.ts `holds`). This one is only counted
 *
 * Exit code 1 when something is floating in the town.
 */
import type { Part } from "../farm/farm-scene";
import { makeLand, heightAt } from "./land";
import { loadRealm } from "./realm";
import { SITES } from "./towns";

type V = [number, number, number];
/** how near two pieces must come to count as joined, and a piece the ground (m) */
const TOUCH = 0.015, FOOT = 0.04, CELL = 1;

/** a piece in the world: middle, three unit axes, half sizes */
type Box = { c: V; u: [V, V, V]; h: V; lo: V; hi: V; rgb: number[]; kind: number; at: number; local: number[] };

const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V): V => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

function boxOf(c: V, u: [V, V, V], h: V, rgb: number[], kind: number, at: number, local: number[]): Box {
  const e: V = [0, 0, 0];
  for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) e[k] += Math.abs(u[i]![k]!) * h[i]!;
  return { c, u, h, lo: sub(c, e), hi: [c[0] + e[0], c[1] + e[1], c[2] + e[2]], rgb, kind, at, local };
}

/** do two pieces come within TOUCH of each other (separating axes) */
function touch(a: Box, b: Box) {
  for (let k = 0; k < 3; k++) if (a.lo[k]! > b.hi[k]! + TOUCH || b.lo[k]! > a.hi[k]! + TOUCH) return false;
  const d = sub(b.c, a.c);
  const apart = (l: V) => {
    const n = Math.hypot(...l); if (n < 1e-6) return false;
    let r = 0; for (let i = 0; i < 3; i++) r += Math.abs(dot(a.u[i]!, l)) * a.h[i]! + Math.abs(dot(b.u[i]!, l)) * b.h[i]!;
    return Math.abs(dot(d, l)) > r + TOUCH * n;
  };
  for (let i = 0; i < 3; i++) if (apart(a.u[i]!) || apart(b.u[i]!)) return false;
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (apart(cross(a.u[i]!, b.u[j]!))) return false;
  return true;
}
/** how far apart two pieces are (the widest gap along any axis: never more than the true distance) */
function gap(a: Box, b: Box) {
  const d = sub(b.c, a.c);
  let most = -Infinity;
  for (const l of [...a.u, ...b.u, ...a.u.flatMap((p) => b.u.map((q) => cross(p, q)))]) {
    const n = Math.hypot(...l); if (n < 1e-6) continue;
    let r = 0; for (let i = 0; i < 3; i++) r += Math.abs(dot(a.u[i]!, l)) * a.h[i]! + Math.abs(dot(b.u[i]!, l)) * b.h[i]!;
    most = Math.max(most, (Math.abs(dot(d, l)) - r) / n);
  }
  return most;
}
const inside = (p: V, b: Box, m: number) => { const d = sub(p, b.c); return Math.abs(dot(d, b.u[0])) <= b.h[0] + m && Math.abs(dot(d, b.u[1])) <= b.h[1] + m && Math.abs(dot(d, b.u[2])) <= b.h[2] + m; };

/** pieces filed by the squares of ground they are over */
class Grid {
  private m = new Map<string, number[]>();
  add(b: Box, i: number) { this.each(b, (k) => { const l = this.m.get(k); if (l) l.push(i); else this.m.set(k, [i]); }); }
  each(b: Box, f: (k: string) => void) {
    for (let x = Math.floor((b.lo[0] - TOUCH) / CELL); x <= Math.floor((b.hi[0] + TOUCH) / CELL); x++)
      for (let y = Math.floor((b.lo[1] - TOUCH) / CELL); y <= Math.floor((b.hi[1] + TOUCH) / CELL); y++)
        for (let z = Math.floor((b.lo[2] - TOUCH) / CELL); z <= Math.floor((b.hi[2] + TOUCH) / CELL); z++) f(`${x},${y},${z}`);
  }
  lists() { return this.m.values(); }
  at(k: string) { return this.m.get(k) ?? []; }
}

const onGround = (b: Box) => {
  for (let n = 0; n < 9; n++) {
    const s = n === 8 ? [0, 0, 0] : [n & 1 ? 1 : -1, n & 2 ? 1 : -1, n & 4 ? 1 : -1];
    const p = [0, 1, 2].map((k) => b.c[k]! + b.u[0][k]! * b.h[0] * s[0]! + b.u[1][k]! * b.h[1] * s[1]! + b.u[2][k]! * b.h[2] * s[2]!) as V;
    if ((n === 8 ? b.lo[1] : p[1]) <= heightAt(p[0], p[2]) + FOOT) return true;
  }
  return false;
};

/** which of these pieces are not joined to the ground; `same` limits joins to pieces of one thing */
function floating(boxes: Box[], same: boolean) {
  const grid = new Grid(); boxes.forEach((b, i) => grid.add(b, i));
  const up = new Int32Array(boxes.length).map((_, i) => i);
  const root = (i: number) => { while (up[i] !== i) i = up[i] = up[up[i]!]!; return i; };
  for (const l of grid.lists()) for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
    const a = l[i]!, b = l[j]!;
    if (same && (boxes[a]!.kind !== boxes[b]!.kind || boxes[a]!.at !== boxes[b]!.at)) continue;
    const p = root(a), q = root(b);
    if (p !== q && touch(boxes[a]!, boxes[b]!)) up[p] = q;
  }
  const held = new Set<number>();
  boxes.forEach((b, i) => { if (!held.has(root(i)) && onGround(b)) held.add(root(i)); });
  const groups = new Map<number, Box[]>();
  boxes.forEach((b, i) => { const r = root(i); if (held.has(r)) return; const g = groups.get(r); if (g) g.push(b); else groups.set(r, [b]); });
  return [...groups.values()];
}

/** the pieces of one thing, in its own frame: its volumes, and any surface drawn outside them as a flat piece (`skin`: it has no volumes, only surfaces) */
function pieces(parts: Part[], skin = false) {
  const out: { c: V; u: [V, V, V]; h: V; rgb: number[] }[] = [];
  for (const p of parts) {
    const vol: Box[] = (p.vol ?? []).map((s) => boxOf(s.c as V, [s.a as V, s.b as V, s.n as V], s.h as V, s.rgb, 0, 0, []));
    const grid = new Grid(); vol.forEach((b, i) => grid.add(b, i));
    for (const b of vol) out.push(b);
    if (!p.vol && !skin) continue;
    const t = p.tris;
    for (let i = 0; i + 18 <= t.length; i += 18) {
      const v = [0, 1, 2].map((k) => [t[i + k * 6]!, t[i + k * 6 + 1]!, t[i + k * 6 + 2]!] as V) as [V, V, V];
      const mid = [0, 1, 2].map((k) => (v[0][k]! + v[1][k]! + v[2][k]!) / 3) as V;
      if (grid.at([0, 1, 2].map((k) => Math.floor(mid[k]! / CELL)).join(",")).some((j) => inside(mid, vol[j]!, 0.012))) continue;
      const a = unit(sub(v[1], v[0])), n = unit(cross(a, sub(v[2], v[0]))), b = cross(n, a);
      const span = (l: V) => { const q = v.map((x) => dot(x, l)); return [(Math.min(...q) + Math.max(...q)) / 2, (Math.max(...q) - Math.min(...q)) / 2] as const; };
      const [ma, ha] = span(a), [mb, hb] = span(b), [mn] = span(n);
      out.push({ c: [0, 1, 2].map((k) => a[k]! * ma + b[k]! * mb + n[k]! * mn) as V, u: [a, b, n], h: [ha, hb, 0], rgb: [t[i + 3]!, t[i + 4]!, t[i + 5]!] });
    }
  }
  return out;
}

const hex = (c: number[]) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("");
const f1 = (v: number) => v.toFixed(1), f2 = (v: number) => v.toFixed(2);

async function main() {
  await loadRealm(); makeLand();
  const only = process.argv[2], verbose = process.argv.includes("-v");
  let bad = 0;
  for (const site of SITES) {
    if (only && !only.startsWith("-") && site.id !== only) continue;
    const names: string[] = [], boxes: Box[] = [], made = new Map<string, ReturnType<typeof pieces>>();
    const unbuilt = new Set<string>();
    for (const kind of site.kinds(heightAt)) {
      const parts = kind.parts;
      // (out in the wild a thing may be all skin, as the Ash and the serpent's bones are: its faces are followed instead)
      const skin = !!site.wild && !parts.some((p) => p.vol);
      if (!skin && !parts.some((p) => p.vol)) { unbuilt.add(kind.name); continue; }
      let id = names.indexOf(kind.name); if (id < 0) id = names.push(kind.name) - 1;
      // (kinds of one name placed in two calls share a name, not a model)
      const local = made.get(kind.name + kind.at.length + kind.at[0]?.x) ?? pieces(parts, skin);
      made.set(kind.name + kind.at.length + kind.at[0]?.x, local);
      kind.at.forEach((at) => {
        const c = Math.cos(at.yaw), s = Math.sin(at.yaw), k = at.scale ?? 1, inst = boxes.length;
        const turn = (p: V): V => [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
        for (const p of local) {
          const w = turn(p.c);
          boxes.push(boxOf([at.x + w[0] * k, at.y + w[1] * k, at.z + w[2] * k], [turn(p.u[0]), turn(p.u[1]), turn(p.u[2])], [p.h[0] * k, p.h[1] * k, p.h[2] * k], p.rgb, id, inst, p.c));
        }
      });
    }
    const loose = floating(boxes, false), alone = floating(boxes, true);
    const count = (l: Box[][]) => l.reduce((n, g) => n + g.length, 0);
    console.log(`\n${site.id}: ${boxes.length} pieces · ${loose.length} floating groups (${count(loose)} pieces) · ${alone.length} groups resting on another thing (${count(alone)} pieces)`);
    if (unbuilt.size) console.log(`  no piece list (not checked): ${[...unbuilt].join(", ")}`);
    bad += loose.length;
    const tell = (title: string, groups: Box[][]) => {
      // (the same fault in every copy of a model is told once, with how many)
      const seen = new Map<string, { n: number; g: Box[] }>();
      for (const g of groups) {
        const low = g.reduce((a, b) => (b.lo[1] < a.lo[1] ? b : a));
        const key = `${names[low.kind]} ${low.local.map((v) => f1(v)).join(",")} ${g.length}`, e = seen.get(key);
        if (e) e.n++; else seen.set(key, { n: 1, g });
      }
      if (!seen.size) return;
      console.log(`  ${title}: ${seen.size} faults`);
      for (const { n, g } of [...seen.values()].sort((a, b) => b.g.length - a.g.length).slice(0, verbose ? 1000 : 40)) {
        const low = g.reduce((a, b) => (b.lo[1] < a.lo[1] ? b : a));
        const lo = [0, 1, 2].map((k) => Math.min(...g.map((b) => b.lo[k]!))), hi = [0, 1, 2].map((k) => Math.max(...g.map((b) => b.hi[k]!)));
        const kinds = [...new Set(g.map((b) => names[b.kind]))].slice(0, 3).join("+");
        // (what it comes nearest to, and by how much it misses)
        const own = new Set(g); let near: Box | null = null, by = 0.6, from: Box = low;
        const around = boxes.filter((b) => !own.has(b) && [0, 1, 2].every((k) => b.lo[k]! < hi[k]! + 0.6 && b.hi[k]! > lo[k]! - 0.6));
        for (const b of around) for (const a of g) { const d = gap(a, b); if (d < by) { by = d; near = b; from = a; } }
        const nearest = near ? `misses ${names[near.kind]} ${hex(near.rgb)} at ${near.local.map(f2).join(" ")} by ${f2(by)} (from ${from.local.map(f2).join(" ")})` : "nothing near";
        console.log(`    ${kinds} ×${n}: ${g.length} pieces, ${[0, 1, 2].map((k) => f2(hi[k]! - lo[k]!)).join("×")} m, own place ${low.local.map(f2).join(" ")}, world ${low.c.map(f1).join(" ")}, ${f2(lo[1]! - heightAt(low.c[0], low.c[2]))} up, ${hex(low.rgb)}, ${nearest}`);
      }
    };
    tell("floating in the town", loose);
    if (verbose || process.argv.includes("-a")) tell("resting on another thing", alone);
  }
  console.log(bad ? `\n${bad} floating groups` : "\nall held up");
  process.exit(bad ? 1 : 0);
}
void main();
