/**
 * The building pieces (`npm run pieces`), in Node:
 *  - each piece is one joined thing that stands on its own foot
 *  - a house can be put up by pointing where each piece goes, and its pieces snap where they should
 *  - everything in it is joined to the ground, and what loses its hold falls
 *  - in The Realm's own world they block the way, can be taken down, are kept, and are there again on loading
 *
 * Exit code 1 when something is wrong.
 */
import { touch, type Box, type V } from "../game/obb";
import { PieceKit, Pieces, check, hangings, place, settle, type Aim, type Inst, type Land } from "../game/pieces";
import { PIECES } from "./pieces";
import { makeLand, heightAt, realmScene } from "./land";
import { loadRealm } from "./realm";
import { World, W0, useScene } from "../farm/world";

let bad = 0;
const no = (what: string) => { console.log(`  ✗ ${what}`); bad++; };
const ok = (cond: unknown, what: string) => { if (!cond) no(what); };
const kit = new PieceKit(PIECES);
const flat: Land = { ground: () => 0, grid: { u: 0.2, x: 0, z: 0 } };

/** the groups of boxes that touch each other */
function groups(boxes: Box[]) {
  const up = boxes.map((_, i) => i), root = (i: number): number => (up[i] === i ? i : (up[i] = root(up[i]!)));
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (touch(boxes[i]!, boxes[j]!)) up[root(i)] = root(j);
  return new Set(boxes.map((_, i) => root(i))).size;
}

function each() {
  console.log("each piece");
  for (const d of PIECES) {
    const f = kit.frame(d.id), n = groups(f.boxes);
    ok(n === 1, `${d.name}: ${n} parts that don't touch each other`);
    // (the roof's eave hangs below the wall's head it rests on; a footing reaches into the ground)
    ok(d.id === "roof" || d.id === "footing" ? f.lo[1] < 0.02 : Math.abs(f.lo[1]) < 0.11, `${d.name}: its foot is at ${f.lo[1].toFixed(2)}, not on y = 0`);
    ok(kit.snaps(d).length > 0, `${d.name}: no snap points`);
    ok(Object.keys(d.cost).length > 0, `${d.name}: costs nothing`);
    console.log(`  ${d.name}: ${f.boxes.length} parts, ${(kit.part(d.id).tris.length / 18) | 0} triangles`);
  }
}

/** put up a piece by pointing at a spot */
function put(all: Inst[], k: string, p: V, n: V = [0, 1, 0], onPiece = true, r = 0, land = flat) {
  const aim: Aim = { p, n, onPiece }, got = place(kit, k, r, aim, all, land);
  if (got.why) { no(`${k} at ${p.join(", ")}: ${got.why} (would stand at ${[got.at.x, got.at.y, got.at.z, got.at.r].join(", ")})`); return null; }
  got.at.strain = got.strain; all.push(got.at);
  return got.at;
}
const is = (i: Inst | null, x: number, y: number, z: number, r: number, what: string) => {
  if (!i) return;
  ok(Math.hypot(i.x - x, i.y - y, i.z - z) < 0.011 && i.r === r, `${what}: at ${[i.x, i.y, i.z, i.r].join(", ")}, not ${[x, y, z, r].join(", ")}`);
};

/** a house 4 m each way: four floors, walls round them with a door and windows, half gables and a roof */
function house() {
  console.log("a house, pointed at piece by piece");
  const all: Inst[] = [], F = -0.05, top = F + 0.2, head = top + 2.4;
  is(put(all, "floor", [-1, 0, 1], [0, 1, 0], false), -1, F, 1, 0, "first floor on the ground");
  is(put(all, "floor", [1.2, 0, 1.1], [0, 1, 0], false), 1, F, 1, 0, "a floor beside it snaps edge to edge");
  is(put(all, "floor", [-0.9, 0, -0.8], [0, 1, 0], false), -1, F, -1, 0, "a floor behind it");
  is(put(all, "floor", [0.8, 0, -1.2], [0, 1, 0], false), 1, F, -1, 0, "the fourth floor");
  is(put(all, "door", [-1, top, 1.85]), -1, top, 1.9, 0, "a door wall on the front edge faces out");
  is(put(all, "window", [1.1, top, 1.8]), 1, top, 1.9, 0, "a window wall beside it");
  is(put(all, "wall", [-1, top, -1.85]), -1, top, -1.9, 2, "a back wall faces out the back");
  is(put(all, "wall", [1, top, -1.75]), 1, top, -1.9, 2, "another back wall");
  is(put(all, "window", [1.85, top, 1]), 1.9, top, 1, 1, "a right wall faces out");
  is(put(all, "wall", [1.8, top, -1.05]), 1.9, top, -1, 1, "another right wall");
  is(put(all, "wall", [-1.85, top, 1]), -1.9, top, 1, 3, "a left wall faces out");
  is(put(all, "wall", [-1.8, top, -0.9]), -1.9, top, -1, 3, "another left wall");
  // gables on the side walls, rising toward the middle; roof on the front and back walls, climbing inward
  is(put(all, "gable", [2, head - 0.1, 1], [1, 0, 0]), 1.9, head, 1, 1, "a half gable rises toward the middle");
  is(put(all, "gable", [2, head - 0.1, -1], [1, 0, 0]), 1.9, head, -1, 3, "its other half");
  is(put(all, "gable", [-2, head - 0.1, 1], [-1, 0, 0]), -1.9, head, 1, 1, "the left gable");
  is(put(all, "gable", [-2, head - 0.1, -1], [-1, 0, 0]), -1.9, head, -1, 3, "its other half");
  is(put(all, "roof", [-1, head - 0.1, 2], [0, 0, 1]), -1, head, 0.95, 0, "a roof on the front wall climbs inward");
  is(put(all, "roof", [1, head - 0.1, 2], [0, 0, 1]), 1, head, 0.95, 0, "beside it");
  is(put(all, "roof", [-1, head - 0.1, -2], [0, 0, -1]), -1, head, -0.95, 2, "a roof on the back wall");
  is(put(all, "roof", [1, head - 0.1, -2], [0, 0, -1]), 1, head, -0.95, 2, "beside it");
  console.log(`  ${all.length} pieces, the most strained ${Math.max(...all.map((i) => i.strain)).toFixed(2)} of 3`);
  ok(settle([...all], flat.ground).length === 0, "something in the finished house is not held");
  ok(groups(all.flatMap((i) => i.boxes)) === 1, "the house's parts are not all joined");
  // the same piece where one stands already
  ok(check(kit.inst({ k: "wall", x: 1, y: top, z: -1.9, r: 2 }), all, flat).why, "a second wall in the same place was allowed");
  ok(check(kit.inst({ k: "wall", x: 30, y: 2, z: 30, r: 0 }), all, flat).why, "a wall in mid air was allowed");
  ok(check(kit.inst({ k: "floor", x: 30, y: -0.8, z: 30, r: 0 }), all, flat).why, "a floor buried in the ground was allowed");
  return all;
}

function falling(house: Inst[]) {
  console.log("what falls");
  // take away the front walls: their roofs hang on by their neighbours at the ridge or fall, nothing else moves
  const without = (f: (i: Inst) => boolean) => { const l = house.filter((i) => !f(i)).map((i) => ({ ...i })); const fell = settle(l, flat.ground); return fell.map((i) => i.k); };
  ok(without((i) => i.def.id === "floor").length === house.length - 4, "the walls stand on the floor: with it gone the house should come down");
  const all = without((i) => i.def.id !== "roof" && i.def.id !== "floor" && i.def.id !== "gable");
  ok(all.filter((k) => k === "roof").length === 4 && all.filter((k) => k === "gable").length === 4, `with the walls gone the roof and gables should all fall (fell: ${all.join(", ")})`);
  // a floor can reach only so far out over nothing
  const bridge: Inst[] = [], step = (x: number) => kit.inst({ k: "floor", x, y: 2, z: 0, r: 0 });
  for (const k of ["post", "post"]) { const p = kit.inst({ k, x: bridge.length ? -0.9 : 0.9, y: -0.05, z: 0, r: 0 }); p.strain = 0; bridge.push(p); }
  const first = kit.inst({ k: "floor", x: 0, y: 2.35, z: 0, r: 0 });
  const res = check(first, bridge, flat); ok(!res.why, `a floor on two posts: ${res.why}`); first.strain = res.strain; bridge.push(first);
  let out = 0;
  for (let n = 1; n <= 6; n++) { const i = { ...step(n * 2), y: 2.35 }; const at = kit.inst(i), r = check(at, bridge, flat); if (r.why) break; at.strain = r.strain; bridge.push(at); out = n; }
  console.log(`  a floor reaches ${out} pieces out past its posts`);
  ok(out >= 2 && out <= 3, `a floor reaches ${out} pieces out past its posts (should be 2 or 3)`);
}

async function inTheWorld() {
  console.log("in The Realm");
  const store = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
  await loadRealm(); makeLand();
  // (flat grass well outside Lakeby)
  useScene(realmScene(false));
  const world = new World(0.2), X = -36, Z = 120;
  while (!world.stream(X, Z, 1e9, 2)) { /* loading */ }
  const land = (): Land => ({ ground: heightAt, grid: { u: world.u, x: W0[0], z: W0[2] } });
  const pieces = new Pieces(kit, land, "realm-pieces-1:test");
  pieces.attach(world);
  const g = heightAt(X, Z);
  const aim = (k: string, p: V, n: V = [0, 1, 0], onPiece = true) => {
    const got = place(kit, k, 0, { p, n, onPiece }, pieces.all, land());
    const i = got.why ? null : pieces.add(got.at);
    if (!i) no(`${k}: ${got.why}`);
    return i;
  };
  const before = world.things.length;
  const floor = aim("floor", [X, g, Z], [0, 1, 0], false)!;
  const top = floor.y + 0.2;
  const wall = aim("wall", [floor.x, top, floor.z + 0.9])!;
  const door = aim("door", [floor.x, top, floor.z - 0.9])!;
  const roof = aim("roof", [floor.x, top + 2.3, floor.z + 1], [0, 0, 1])!;
  ok(world.things.length === before + 4, `four pieces up, ${world.things.length - before} things in the world`);
  ok(world.solid(wall.x, wall.y + 1.2, wall.z), "the wall doesn't block the way");
  ok(world.solid(floor.x + 0.3, floor.y + 0.1, floor.z + 0.3), "you can't stand on the floor");
  ok(roof && door, "roof and door went up");
  // the door is the world's: shut it is in the way, opened you walk through (its opening is 1 m, 2.1 high)
  world.hang(hangings(pieces.all));
  const leaf = world.doors.find((d) => Math.hypot(d.p[0]! - door.x, d.p[2]! - door.z) < 1)!;
  ok(leaf, "no door leaf was hung in the door wall");
  const through = () => [0.4, 1.0, 1.7].some((h) => [-0.1, 0, 0.1].some((z) => world.solid(door.x, door.y + h, door.z + z)));
  ok(through(), "the shut door doesn't block the way");
  world.toggleDoor(leaf);
  ok(!through(), "the open door still blocks the way");
  // kept, and there again when the game is loaded afresh
  const again = new Pieces(kit, land, "realm-pieces-1:test");
  ok(again.all.length === 4, `kept ${again.all.length} of 4 pieces`);
  // walk away and back: the pieces go and come with their ground
  while (!world.stream(X + 700, Z, 1e9, 2)) { /* loading */ }
  for (let n = 0; n < 40; n++) world.stream(X + 700, Z, 1e9, 2);
  ok(!world.things.some((t) => t.kind.startsWith("piece-")), "the pieces stayed loaded 700 m away");
  while (!world.stream(X, Z, 1e9, 2)) { /* loading */ }
  ok(world.things.filter((t) => t.kind.startsWith("piece-") && !t.gone).length === 4, `back again: ${world.things.filter((t) => t.kind.startsWith("piece-")).length} of 4 pieces`);
  ok(world.solid(wall.x, wall.y + 1.2, wall.z), "back again, the wall doesn't block the way");
  // take the wall down: the roof it held falls, the wall's place is free
  const fell = pieces.take(wall);
  ok(fell.length === 1 && fell[0] === roof, `taking down the wall the roof rests on: fell ${fell.map((i) => i.k).join(", ") || "nothing"}`);
  ok(!world.solid(wall.x, wall.y + 1.2, wall.z), "the wall taken down still blocks the way");
  ok(world.solid(floor.x + 0.3, floor.y + 0.1, floor.z + 0.3), "the floor went with the wall");
  // break the floor's neighbour to bits with a tool: it is struck off
  const beam = aim("post", [floor.x + 0.9, top, floor.z + 0.9])!;
  world.cut([beam.x - 0.5, beam.y - 0.01, beam.z - 0.5, beam.x + 0.5, beam.y + 3, beam.z + 0.5]);
  const n0 = pieces.all.length;
  for (let n = 0; n < 4; n++) pieces.check(1);
  ok(pieces.all.length === n0 - 1 && !pieces.all.includes(beam), `a post cut to nothing is still listed (${pieces.all.length} of ${n0 - 1})`);
  for (const i of [...pieces.all]) pieces.take(i);
  ok(!world.things.some((t) => t.kind.startsWith("piece-")), "pieces left in the world after taking all down");
  ok(store.get("realm-pieces-1:test") === "[]", `kept after taking all down: ${store.get("realm-pieces-1:test")}`);
}

async function main() {
  each();
  falling(house());
  await inTheWorld();
  console.log(bad ? `\n${bad} things wrong` : "\nall good");
  process.exit(bad ? 1 : 0);
}
void main();
