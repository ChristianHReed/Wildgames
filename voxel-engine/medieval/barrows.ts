/**
 * The barrows, out on the western plain: three grave mounds round a ship of standing stones, at the end of the road that
 * goes on past the castle. The dead in them walk at night (dead.ts); by day they sleep, and there is what was buried with
 * them (barrow-life.ts). What the mounds are built of is mounds.ts; here is only the plan.
 */
import { Flats, KindList, inR, noise, rect, type P2 } from "../island/chain/kit";
import { hex } from "../farm/farm-scene";
import { KING, SHIP, WEAVER, kingsMound, shipMound, standingStone, weaversMound, sill, turfAt, type Mound } from "./mounds";
import { inOwn, within, type Post } from "./plan";
import { PATHS, roadColor } from "./town";
import type { Site } from "./towns";

/** the middle of the stone ship, and the height the ground is kept at */
export const B = { x: -1530, z: -330 }, LEVEL = 8.4;
/** a mound faces the middle of the barrows, near enough */
const by = (dx: number, dz: number, yaw: number): Post => ({ x: B.x + dx, z: B.z + dz, yaw });
export type Barrow = Post & { id: "king" | "ship" | "weaver"; name: string; m: Mound };
export const BARROWS: readonly Barrow[] = [
  { ...by(-24, -20, 0.95), id: "king", name: "the king's mound", m: KING }, { ...by(17, -25, -0.6), id: "ship", name: "the ship mound", m: SHIP }, { ...by(-20, 21, 2.3), id: "weaver", name: "the weaver's mound", m: WEAVER },
];
export const barrow = (id: Barrow["id"]) => BARROWS.find((o) => o.id === id)!;
/** where the need-fires are laid: a ring of stones at each mouth, and one amidships in the stone ship */
export const FIRES: readonly P2[] = [...BARROWS.map((o) => within(o, o.m.pw + 1.9, o.m.R + 1.6)), [B.x, B.z]];
/** how far out from the middle the dead go, and no further */
export const GROUND = 62;
export const barrowGround = (x: number, z: number, m = 0) => Math.hypot(x - B.x, z - B.z) < GROUND + m;

/** the stone ship: its stones along both sides from stem to stern (the tall ones), lying south-east to north-west; the way in is amidships on the side to the road */
const KEEL = 2.2, LONG = 9.5, WIDE = 3.7;
export const STONES: readonly (Post & { high: number })[] = [
  ...[-1, 1].map((e) => { const [x, z] = within({ ...B, yaw: KEEL }, 0, e * LONG); return { x, z, yaw: KEEL + (e > 0 ? 0 : Math.PI), high: 2.7 + e * 0.2 }; }),
  ...[-1, 1].flatMap((e) => [-0.8, -0.6, -0.38, 0, 0.38, 0.6, 0.8].filter((u) => u !== 0 || e < 0).map((u) => { const [x, z] = within({ ...B, yaw: KEEL }, e * WIDE * (1 - Math.abs(u) ** 2.2) ** 0.8, u * LONG); return { x, z, yaw: KEEL + e * Math.PI / 2, high: 0.9 + Math.abs(u) * 0.9 }; })),
];
/** the stone with the writing on it, where the road comes in */
export const SIGN: Post = { x: B.x + 17.5, z: B.z + 9, yaw: 1.1 };

/** which mound a place is inside (its passage or its chamber), standing on the floor of it */
export function insideOf(x: number, y: number, z: number): Barrow | null {
  if (y > LEVEL + 1.4) return null;
  for (const o of BARROWS) { const [a, b] = inOwn(o, x, z), m = o.m; if ((Math.abs(a) < m.hx + 0.1 && Math.abs(b - m.cz) < m.hz + 0.1) || (Math.abs(a) < m.pw + 0.2 && b > sill(m) - 0.2 && b < m.mouth + 0.3)) return o; }
  return null;
}
/** the top of what you walk on out of doors: the ground, or a mound's turf (not in the cutting before its mouth) */
export function topAt(x: number, z: number, ground: number): number {
  for (const o of BARROWS) { const [a, b] = inOwn(o, x, z), r = Math.hypot(a, b); if (r < o.m.R && !(b > o.m.mouth && Math.abs(a) < b * ((o.m.pw + 0.62) / o.m.mouth))) return ground + turfAt(o.m, r); }
  return ground;
}

// the road: off the way up to the castle, round the north of its hill and over the plain
export const ROAD: readonly P2[] = [[-920, 462], [-938, 400], [-966, 330], [-1020, 262], [-1090, 190], [-1170, 110], [-1250, 20], [-1320, -70], [-1390, -170], [-1450, -250], [-1494, -304], [-1513, -319], [-1524, -326.5]];
PATHS.add([...ROAD], 1.2);
for (const o of BARROWS) PATHS.add([[B.x + (o.x - B.x) * 0.16, B.z + (o.z - B.z) * 0.16], within(o, 0, o.m.R + 3), within(o, 0, o.m.R)], 0.8);

const FLATS = new Flats(20), worn = [hex("#7d8a4c"), hex("#87854f"), hex("#767f49")], bare = [hex("#7a6a50"), hex("#857459")];
export const SITE: Site = {
  id: "barrows", wild: true, bounds: { x0: B.x - 68, z0: B.z - 68, x1: B.x + 68, z1: B.z + 68 }, streets: rect(1e6, 1e6, 0, 0), flats: FLATS,
  level() { FLATS.add(rect(B.x - 3, B.z - 2, 41, 41), LEVEL, 14); },
  color(x, z, wide) {
    const c = roadColor(x, z, wide); if (c) return c;
    for (const o of BARROWS) { const [a, b] = inOwn(o, x, z), r = Math.hypot(a, b); if (r < o.m.R - 0.4) return bare[0]!; if (r < o.m.R + 1.5 || (b > 0 && r < o.m.R + 3.4 && Math.abs(a) < 3.4)) return noise(x * 0.5, z * 0.5, 91) < 0.55 ? bare[1]! : worn[1]!; }
    const [a, b] = inOwn({ ...B, yaw: KEEL }, x, z); if (Math.abs(a) < WIDE && Math.abs(b) < LONG - 1) return worn[Math.floor(noise(x * 0.4, z * 0.4, 93) * 2.99)]!;
    return null;
  },
  keeps: (x, z, m) => inR(x, z, rect(B.x - 3, B.z - 2, 42, 42), m) && (BARROWS.some((o) => Math.hypot(x - o.x, z - o.z) < o.m.R + 5 + m) || Math.hypot(x - B.x, z - B.z) < 15 + m),
  kinds(h) {
    const K = new KindList(), on = (o: Post) => ({ x: o.x, y: h(o.x, o.z), z: o.z, yaw: o.yaw, scale: 1 });
    K.add("barrow-king", kingsMound, [on(barrow("king"))]); K.add("barrow-ship", shipMound, [on(barrow("ship"))]); K.add("barrow-weaver", weaversMound, [on(barrow("weaver"))]);
    STONES.forEach((s, i) => K.add(`ship-stone-${i}`, () => standingStone(s.high, 931 + i), [on(s)]));
    K.add("rune-stone", () => standingStone(2.3, 961), [on(SIGN)]);
    return K.list;
  },
};
