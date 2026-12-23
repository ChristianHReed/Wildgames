// Walks into every building on the island: opens its doors, then flood-fills (10 cm steps) where the player's body
// (farm/player.ts, the real collision) can get to from outside each door, and reports how much of each storey's
// floor it reached. A storey at 0% means a doorway, a stair or a stairwell is blocking the way.
// Run: npm run walk            (all buildings)
//      npm run walk -- far       (the outer islands' houses)
//      npm run walk -- home      (the store buildings and the kitchen's side door your home isle grows)
//      npm run walk -- house-d map   (one kind, with a map of each storey: o reached, # wall, + low obstacle)
import { World, useScene } from "../farm/world";
import { islandScene, woodScene, ridgeScene, bayScene, sectionAt, SECTIONS } from "./island-scene";
import { skerryScene } from "./chain/skerry";
import { highfieldScene } from "./chain/highfield";
import { vinaraScene } from "./chain/vinara";
import { homeScene, HOME_LAYOUT, GROUNDS } from "./chain/home";
import { Property } from "../game/property";
import { Estate, STORE_NAME } from "../game/estate";
import { Stores } from "../game/storage";
import { Decks } from "../game/deck";
import { Player } from "../farm/player";
const DIM: Record<string, [number, number, number]> = { "house-a": [3.755, 2.755, 2], "house-b": [2.755, 2.755, 2], "house-c": [3.755, 2.755, 1], "house-d": [2.255, 3.255, 3], "house-e": [3.255, 3.255, 2], "house-f": [3.255, 2.755, 2], "house-g": [2.255, 3.255, 3], "house-h": [3.255, 2.755, 1], "house-i": [3.755, 2.755, 2], church: [6.255, 4.255, 1], tower: [1.755, 1.755, 1], "wh-a": [6.5, 4, 1], "wh-b": [5.5, 4, 1],
  "sk-house-0": [3.255, 2.755, 1], "sk-house-1": [2.755, 2.755, 2], "sk-house-2": [3.255, 2.755, 1], farmhouse: [3.755, 2.755, 2], barn: [6.5, 4, 1], fold: [2.755, 2.255, 1], cottage: [3.255, 2.755, 1],
  villa: [3.755, 2.755, 2], winery: [6.5, 4, 1], "vi-house-0": [2.755, 2.755, 2], "vi-house-1": [3.255, 2.755, 1], "vi-house-2": [3.255, 3.255, 1], chapel: [2.255, 3.255, 1], windmill: [1.85, 1.85, 1] };
const only = process.argv[2] && process.argv[2] !== "all" && process.argv[2] !== "map" && process.argv[2] !== "far" && process.argv[2] !== "home" ? process.argv[2] : null, MAP = process.argv.includes("map");
const idle = { fwd: 0, right: 0, jump: false, run: false };
let fails = 0;
const ISLES = process.argv.includes("home") ? [] : process.argv.includes("far") ? [skerryScene, highfieldScene, vinaraScene] : [islandScene, woodScene, ridgeScene, bayScene];
for (const scene of ISLES) { // (section by section, as the game builds it)
const t0 = Date.now();
useScene(scene);
const w = new World(scene.floor ?? 0.2);
console.error("built", scene.label, Date.now() - t0);
for (const d of w.doors) w.toggleDoor(d); for (let i = 0; i < 40; i++) w.stepDoors(1 / 30);
for (const th of w.things) {
  const dim = DIM[th.kind]; if (!dim || scene.window && SECTIONS[sectionAt(th.at.x, th.at.z)].label !== scene.label) continue; if (only && th.kind !== only) continue;
  const [hx, hz, floors] = dim, at = th.at, c = Math.cos(at.yaw), s = Math.sin(at.yaw);
  const W = (lx: number, lz: number) => [at.x + lx * c + lz * s, at.z - lx * s + lz * c] as const;
  const L = (x: number, z: number) => { const dx = x - at.x, dz = z - at.z; return [dx * c - dz * s, dx * s + dz * c] as const; };
  const ds = w.doors.filter((d) => { const [lx, lz] = L(d.p[0]!, d.p[2]!); return Math.abs(lx) < hx + 0.1 && Math.abs(lz) < hz + 0.1 && Math.abs(d.p[1]! - at.y) < 1; });
  const p = new Player(w, { x: at.x, y: at.y + 50, z: at.z, yaw: 0 }) as any;
  const st = 0.1, key = (x: number, z: number, y: number) => `${Math.round(x / st)},${Math.round(z / st)},${Math.round(y / 0.15)}`;
  const vis = new Map<string, [number, number, number]>(), q: [number, number, number][] = [];
  for (const d of ds) {
    const mx = d.p[0]! + d.a[0]! * d.w / 2 - d.n[0]! * 1.2, mz = d.p[2]! + d.a[2]! * d.w / 2 - d.n[2]! * 1.2;
    p.x = mx; p.z = mz; p.y = d.p[1]! + 0.6; p.vy = 0; for (let i = 0; i < 40; i++) p.update(1 / 30, idle);
    const k = key(p.x, p.z, p.y); if (!vis.has(k)) { vis.set(k, [p.x, p.y, p.z]); q.push([p.x, p.y, p.z]); }
  }
  while (q.length) {
    const [x, y, z] = q.shift()!;
    for (const [dx, dz] of [[st, 0], [-st, 0], [0, st], [0, -st]]) {
      p.x = x; p.y = y; p.z = z; p.vy = 0; p.grounded = true;
      p.slide(x + dx, z + dz);
      if (Math.abs(p.x - (x + dx)) > 1e-6 || Math.abs(p.z - (z + dz)) > 1e-6) continue;
      for (let i = 0; i < 10; i++) p.update(1 / 30, idle);
      if (Math.abs(p.x - (x + dx)) > 1e-3 || Math.abs(p.z - (z + dz)) > 1e-3) continue;
      const [lx, lz] = L(p.x, p.z);
      if (Math.abs(lx) > hx + 1.0 || Math.abs(lz) > hz + 1.0) continue;
      const k = key(p.x, p.z, p.y); if (vis.has(k)) continue;
      vis.set(k, [p.x, p.y, p.z]); q.push([p.x, p.y, p.z]);
    }
  }
  // per storey: reached area inside vs. floor area where the body fits standing
  const lv = new Map<number, number>();
  let insideN = 0, maxY = 0;
  for (const [x, y, z] of vis.values()) { const [lx, lz] = L(x, z); if (Math.abs(lx) < hx - 0.42 && Math.abs(lz) < hz - 0.42) { insideN++; const f = Math.floor((y - at.y + 0.3) / 2.9); lv.set(f, (lv.get(f) ?? 0) + 1); maxY = Math.max(maxY, y - at.y); } }
  const area = (2 * (hx - 0.42)) * (2 * (hz - 0.42)) / (st * st);
  const per = [...Array(floors).keys()].map((f) => `${Math.round(((lv.get(f) ?? 0) / area) * 100)}%`).join(" ");
  const ok = (lv.get(0) ?? 0) / area > (th.kind === "windmill" ? 0.25 : 0.4) && // (a round room, the millstones in its middle)
     (floors < 2 || (lv.get(floors - 1) ?? 0) / area > 0.3);
  if (!ok) fails++;
  console.log(`${ok ? "OK  " : "FAIL"} ${th.kind.padEnd(8)} @${at.x.toFixed(0)},${at.z.toFixed(0)} doors=${ds.length} storeys reached: ${per} top=${maxY.toFixed(1)}m`);
  if (MAP) for (let f = 0; f < floors; f++) {
    console.log(`  storey ${f}`);
    for (let lz = -hz - 0.6; lz <= hz + 0.6; lz += 0.1) { let r = "  "; for (let lx = -hx - 0.6; lx <= hx + 0.6; lx += 0.1) {
      const [x, z] = W(lx, lz), fy = at.y + 0.2 + f * 2.9; let ch = w.solid(x, fy + 1.0, z) ? "#" : w.solid(x, fy + 0.3, z) ? "+" : ".";
      for (const [vx, vy, vz] of vis.values()) if (Math.abs(vx - x) < 0.05 && Math.abs(vz - z) < 0.05 && Math.floor((vy - at.y + 0.3) / 2.9) === f) { ch = "o"; break; }
      r += ch; } console.log(r); }
  }
}
}
// the home isle's own buildings, drawn by the game (game/estate.ts): each door in turn, shut and then open, with the
// walker pushed straight at it from 1.4 m outside
if (process.argv.includes("home")) {
  useScene(homeScene);
  const w = new World(homeScene.floor ?? 0.2), L = HOME_LAYOUT, at0 = { x: 0, z: 0, yaw: 0 };
  GROUNDS.settle(); // (everything put out where the island first had it)
  for (const deeds of [["cottage"], ["cottage", "farmhouse"], ["cottage", "farmhouse", "estate"]]) {
    const pr = new Property(homeScene, L.home!, at0, { rack: at0, compost: at0 }); pr.estate = new Estate(homeScene, L.estate!);
    for (const d of deeds) pr.owned.add(d);
    pr.build(); w.hang(pr.hangings());
    const st = new Stores([], "walk-test"); st.keepHome(pr.storeCap, pr.estate.shelf);
    const decks = new Decks(() => [], pr, st);
    for (const h of pr.hangings()) {
      const c = Math.cos(h.at.yaw), s = Math.sin(h.at.yaw), first = w.doors.filter((d) => h.doors.some((o) => Math.hypot(h.at.x + o.p[0] * c + o.p[2] * s - d.p[0]!, h.at.z - o.p[0] * s + o.p[2] * c - d.p[2]!) < 0.01));
      for (const [i, d] of first.entries()) {
        const out = h.key === "house" ? -1 : 1, mx = d.p[0]! + d.a[0]! * d.w / 2, mz = d.p[2]! + d.a[2]! * d.w / 2, res: number[] = [];
        for (const open of [false, true]) {
          if (d.open !== open) w.toggleDoor(d); for (let k = 0; k < 30; k++) w.stepDoors(1 / 30);
          const p = new Player(w, { x: mx + d.n[0]! * out * 1.4, y: d.p[1]! + 0.5, z: mz + d.n[2]! * out * 1.4, yaw: Math.atan2(d.n[0]! * out, d.n[2]! * out) } as any); p.extra = decks;
          for (let k = 0; k < 90; k++) p.update(1 / 30, k < 20 ? idle : { ...idle, fwd: 1 });
          res.push(-((p.x - mx) * d.n[0]! + (p.z - mz) * d.n[2]!) * out);
          if (open && h.key in STORE_NAME && pr.estate.storeAt(p.x, p.z) !== h.key) res[1] = -9;
        }
        const ok = res[0]! < 0 && res[1]! > 0.45; if (!ok) fails++;
        console.log(`${ok ? "OK  " : "FAIL"} ${deeds.length + 1} ${h.key.padEnd(8)} leaf ${i}: shut ${res[0]!.toFixed(2)} m, open ${res[1]!.toFixed(2)} m in`);
      }
    }
  }
}
console.log(`${fails} failed`);
if (fails) process.exit(1);
