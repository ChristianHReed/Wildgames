/**
 * Can the dwarves' hall be walked? (`npm run hall`)
 *
 * Builds The Realm round the hall, opens the great door and lets the player's own body (farm/player.ts) flood out from
 * the road side of the door, and from where the ladders and the rock-cut stair set you down, in 20 cm steps. Everything
 * in the rooms that is there to be used has to be within reach of somewhere walked to.
 * No rock may stand in the air of a room, or in the doorway.
 *
 * Exit code 1 when something can't be got to.
 */
import { makeLand, realmScene } from "./land";
import { loadRealm } from "./realm";
import { World, useScene } from "../farm/world";
import { Player } from "../farm/player";
import { CUT, D, FLOOR, hallAt } from "./dwarfhall";
import { dwarfHall, runeRows } from "./dwarfhall-life";
import { Arms } from "../game/arms";
import { CARVE, RUNES, WIN_HARM, carvedRune } from "../game/runes";
import { hidden } from "../game/shown";
import { ANVILS, BARRELS, BARREL_Z, BEDS, BED_Z, BELLOWS, BRAZIERS, CARTS, CART_Z, COAL_AT, GALLERY, HATCH_MINE, HATCH_STORE, HEARTH, IN0, LADDER_UP, RACK, ROOMS, DOOR, hallRock, RUNE_STAIR, RUNE_STAIR_UP, SCALE, SEAMS, SHELVES, STONES, TABLES, TABLE_Z, TROUGH, GOLD_BOXES, GOLD_Z } from "./dwarfhall-shapes";

const idle = { fwd: 0, right: 0, jump: false, run: false };
const MAP = process.argv.includes("map");

/** pieces of the living rock that stand where there should be air (the door's opening, and inside each room's walls) */
function rockInTheWay(): number {
  const rock = hallRock(() => 12)[0]!.vol!;
  const at = (x: number, y: number, z: number) => rock.filter((q) => [0, 1, 2].every((k) => { const u = [q.a, q.b, q.n][k]!; return Math.abs((x - q.c[0]!) * u[0]! + (y - q.c[1]!) * u[1]! + (z - q.c[2]!) * u[2]!) < q.h[k]! - 0.02; })).length;
  let bad = 0;
  const air = (what: string, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    let n = 0;
    for (let x = x0; x <= x1; x += 0.25) for (let y = y0; y <= y1; y += 0.25) for (let z = z0; z <= z1; z += 0.5) if (at(x, y, z)) n++;
    if (n) { bad++; console.log(`  ✗ rock stands in ${what} (${n} places)`); }
  };
  air("the doorway", -24.2, DOOR.x - 0.05, 0.1, DOOR.spring, DOOR.z0 + 0.1, DOOR.z1 - 0.1);
  for (const [name, o] of Object.entries(ROOMS) as [string, { x0: number; x1: number; y0: number; y1: number; z0?: number; z1?: number }][]) air(`the ${name}`, o.x0 + 0.1, o.x1 - 0.1, o.y0 + 0.1, o.y1 - 0.1, (o.z0 ?? -8) + 0.1, (o.z1 ?? 0) - 0.1);
  return bad;
}

/** each rune can be learnt and carved, a piece of gold ore a time, and Winning makes the blade hit harder */
function runes(): number {
  const deeds = new Set<string>(), bag: Record<string, number> = { [CARVE]: RUNES.length };
  const c = { bag, has: (d: string) => deeds.has(d), gain: (d: string) => { deeds.add(d); }, take: (k: string, n: number) => (bag[k]! >= n ? ((bag[k]! -= n), true) : false), sound() {}, say() {}, save() {}, buzz() {} } as any;
  let bad = 0;
  const not = (ok: boolean, what: string) => { if (!ok) { bad++; console.log(`  ✗ runes: ${what}`); } };
  for (const r of RUNES) {
    runeRows(c, r)[0]!.go(); // learn it
    const row = runeRows(c, r).find((o) => o.ok);
    not(!!row, `nothing to carve ${r.name} into`);
    row?.go();
    not([...deeds].some((d) => d.startsWith(carvedRune(r.id))), `${r.name} was not carved`);
  }
  not(bag[CARVE] === 0, `carving ${RUNES.length} runes left ${bag[CARVE]} gold ore of ${RUNES.length}`);
  const carved = new Arms(() => deeds), plain = new Arms(() => new Set());
  carved.tools(); plain.tools();
  const ratio = carved.blow("sword", 0, null, 99).harm / plain.blow("sword", 0, null, 99).harm;
  not(Math.abs(ratio - WIN_HARM) < 1e-6, `a carved sword hits ${ratio.toFixed(2)} times as hard`);
  return bad;
}

async function main() {
  await loadRealm(); makeLand();
  useScene(realmScene(false));
  const w = new World(0.2), X = D.x + 4, Z = D.z - 4;
  while (!w.stream(X, Z, 1e9, 2)) { /* loading */ }
  for (let n = 0; n < 40; n++) w.stream(X, Z, 1e9, 2);
  const doors = w.doors.filter((d) => d.p[0]! > CUT.x0 - 1 && d.p[0]! < CUT.x1 + 1 && d.p[2]! > CUT.z0 - 2 && d.p[2]! < CUT.z1 && d.p[1]! > FLOOR - 1);
  console.log(`${doors.length} door leaves`);
  for (const d of doors) if (!d.open) w.toggleDoor(d);
  for (let i = 0; i < 40; i++) w.stepDoors(1 / 30);

  const p = new Player(w, { x: X, y: FLOOR + 1, z: Z, yaw: 0 }) as any;
  const st = 0.2, key = (x: number, y: number, z: number) => `${Math.round(x / st)},${Math.round(z / st)},${Math.round(y / 0.2)}`;
  const vis = new Map<string, [number, number, number]>();
  const flood = (from: [number, number, number], name: string) => {
    const before = vis.size, q: [number, number, number][] = [];
    p.x = from[0]; p.z = from[2]; p.y = from[1] + 0.15; p.vy = 0; p.grounded = false;
    for (let i = 0; i < 40; i++) p.update(1 / 30, idle);
    if (Math.abs(p.y - from[1]) > 0.7) console.log(`  ✗ ${name}: set down at ${from[1].toFixed(1)} m, came to rest at ${p.y.toFixed(1)}`);
    const k = key(p.x, p.y, p.z); if (!vis.has(k)) { vis.set(k, [p.x, p.y, p.z]); q.push([p.x, p.y, p.z]); }
    while (q.length) {
      const [x, y, z] = q.shift()!;
      for (const [dx, dz] of [[st, 0], [-st, 0], [0, st], [0, -st]] as const) {
        p.x = x; p.y = y; p.z = z; p.vy = 0; p.grounded = true;
        p.slide(x + dx, z + dz);
        if (Math.abs(p.x - (x + dx)) > 1e-6 || Math.abs(p.z - (z + dz)) > 1e-6) continue;
        for (let i = 0; i < 8; i++) p.update(1 / 30, idle);
        if (Math.abs(p.x - (x + dx)) > 1e-3 || Math.abs(p.z - (z + dz)) > 1e-3) continue;
        if (p.x < CUT.x0 - 3 || p.x > CUT.x1 + 3 || p.z < CUT.z0 - 6 || p.z > CUT.z1) continue;
        const k2 = key(p.x, p.y, p.z); if (vis.has(k2)) continue;
        vis.set(k2, [p.x, p.y, p.z]); q.push([p.x, p.y, p.z]);
      }
    }
    console.log(`from ${name}: ${vis.size - before} places`);
  };
  const G = GALLERY.y, MY = ROOMS.mine.y0, SY = ROOMS.store.y0, RY = ROOMS.runes.y0;
  flood(hallAt(-27, 0, -4), "the road");
  flood(hallAt(HATCH_MINE.x, MY, HATCH_MINE.z), "the foot of the mine ladder");
  flood(hallAt(HATCH_STORE.x, SY, HATCH_STORE.z), "the foot of the store ladder");
  flood(hallAt(RUNE_STAIR_UP.x, RY, IN0 + 1.3), "the head of the rune stair");

  let bad = rockInTheWay();
  /** somewhere walked to within `r` m of it, on the floor at height y */
  const reach = (what: string, x: number, y: number, z: number, r: number) => {
    const at = hallAt(x, y, z);
    let best = Infinity;
    for (const v of vis.values()) if (Math.abs(v[1] - at[1]) < 0.45) best = Math.min(best, Math.hypot(v[0] - at[0], v[2] - at[2]));
    if (best > r) { bad++; console.log(`  ✗ ${what}: nearest walked-to place is ${best === Infinity ? "nowhere on its floor" : `${best.toFixed(1)} m off`} (want ${r} m)`); }
  };
  reach("the way in", -20, 0, -4, 0.3);
  BRAZIERS.forEach((b, i) => reach(`brazier ${i}`, b.x, 0, b.z, 1.4));
  TABLES.forEach((t, i) => reach(`table ${i}`, t.x, 0, TABLE_Z, 1.6));
  BARRELS.forEach((x, i) => reach(`barrel ${i}`, x, 0, BARREL_Z, 1.4));
  reach("the shelves", SHELVES.x + SHELVES.w / 2, 0, SHELVES.z, 1.4);
  reach("the scale", SCALE.x, 0, SCALE.z, 1.4);
  reach("the mine hatch", HATCH_MINE.x, 0, HATCH_MINE.z, 1.2);
  reach("the store hatch", HATCH_STORE.x, 0, HATCH_STORE.z, 1.2);
  reach("the head of the great stair", -3.4, G, -5.2, 0.5);
  BEDS.forEach((x, i) => reach(`box bed ${i}`, x, G, BED_Z + 0.7, 1.2));
  reach("the rune stair", RUNE_STAIR.x, G, RUNE_STAIR.z, 1.3);
  STONES.forEach((s, i) => reach(`rune stone ${i}`, s.x, RY, s.z, 1.5));
  reach("the rune stair down", RUNE_STAIR_UP.x, RY, RUNE_STAIR_UP.z, 1.3);
  reach("the hearth", (HEARTH.x0 + HEARTH.x1) / 2, 0, HEARTH.z1, 1.3);
  reach("the bellows", BELLOWS.x, 0, BELLOWS.z, 1.6);
  ANVILS.forEach((a, i) => reach(`anvil ${i}`, a.x, 0, a.z, 1.2));
  reach("the trough", TROUGH.x, 0, TROUGH.z, 1.4);
  reach("the tool rack", RACK.x, 0, RACK.z, 1.6);
  reach("the coal", COAL_AT.x, 0, COAL_AT.z, 1.4);
  GOLD_BOXES.forEach((x, i) => reach(`gold chest ${i}`, x, SY, GOLD_Z, 1.3));
  reach("the store ladder", 2.6, SY, -0.9, 1.3);
  reach("the casks in the store", 11, SY, -6.4, 1.6);
  reach("the mine ladder", LADDER_UP.x, MY, LADDER_UP.z, 1.3);
  CARTS.forEach((x, i) => reach(`cart ${i}`, x, MY, CART_Z, 1.5));
  SEAMS.forEach((s, i) => reach(`seam ${i}`, s.x, MY, IN0, 1.4));

  // and everything that can be used: from somewhere walked to you can turn to it, with nothing in between
  const { shown } = dwarfHall(), eye = (v: readonly number[]) => ({ host: { world: w, player: { eye: [v[0]!, v[1]! + 1.6, v[2]!] } } }) as any;
  for (const s of shown) {
    const y = s.y + (s.up ?? 0);
    const found = [...vis.values()].some((v) => { const d = Math.hypot(s.x - v[0], s.z - v[2]), up = y - v[1]; return d > 0.25 && d < (s.reach ?? 2) - 0.1 && up > -0.55 && up < 3.1 && !hidden(eye(v), s.x, y, s.z, s.r); });
    if (!found) { bad++; console.log(`  ✗ ${s.id}: can't be used from anywhere you can walk`); }
  }
  console.log(`${shown.length} things to use`);
  // every ladder and stair sets you down on your feet, where you meant to go
  for (const s of shown.filter((o) => /^(down|rune|store-up|mine-up)/.test(o.id))) {
    let to: [number, number, number] | null = null;
    s.use!({ put: (x: number, y: number, z: number) => { to = [x, y, z]; }, sound() {} } as any, null as any)!.go();
    const [x, y, z] = to!;
    p.x = x; p.z = z; p.y = y; p.vy = 0; p.grounded = false; for (let k = 0; k < 20 && p.stuck(); k++) p.y += 0.05;
    for (let i = 0; i < 60; i++) p.update(1 / 30, idle);
    if (Math.abs(p.y - (y - 0.15)) > 0.45 || Math.hypot(p.x - x, p.z - z) > 0.3) { bad++; console.log(`  ✗ ${s.id}: sets you down at ${p.y.toFixed(1)} m, ${Math.hypot(p.x - x, p.z - z).toFixed(1)} m off (meant ${(y - 0.15).toFixed(1)} m)`); }
    else if (![...vis.values()].some((v) => Math.abs(v[1] - p.y) < 0.45 && Math.hypot(v[0] - p.x, v[2] - p.z) < 0.45)) { bad++; console.log(`  ✗ ${s.id}: sets you down somewhere cut off`); }
  }

  bad += runes();
  if (MAP) for (const [name, y] of [["the hall's floor", 0], ["the gallery", G], ["the runes", RY], ["the store", SY], ["the mine", MY]] as const) {
    console.log(name);
    for (let z = 0.4; z >= -8.4; z -= 0.4) {
      let line = "  ";
      for (let x = -26; x <= 19; x += 0.4) {
        const [wx, , wz] = hallAt(x, y, z);
        let ch = w.solid(wx, FLOOR + y + 0.9, wz) ? "#" : w.solid(wx, FLOOR + y + 0.3, wz) ? "+" : ".";
        for (const v of vis.values()) if (Math.abs(v[0] - wx) < 0.21 && Math.abs(v[2] - wz) < 0.21 && Math.abs(v[1] - FLOOR - y) < 0.45) { ch = "o"; break; }
        line += ch;
      }
      console.log(line);
    }
  }
  console.log(bad ? `${bad} things out of reach` : "all within reach");
  process.exit(bad ? 1 : 0);
}
main();
