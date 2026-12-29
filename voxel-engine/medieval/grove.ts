/**
 * The elves' grove: a glade in the old wood on the hills north-east of Lakeby, shut in by a living hedge of thorn. There is
 * one way in, a tunnel through the roots on the south side, too low to walk through upright. Inside are three bowers grown
 * out of bent young trees (the bow maker's, the weaver's and one to sleep in), a spring, two herb beds and a harp; outside,
 * by the tunnel's mouth, the stone where gifts are left.
 *
 * Only the plan is here: what it is made of is grove-shapes.ts, and what goes on in it, and how quiet you must be, grove-life.ts.
 */
import type { Placement } from "../voxelcore";
import { Flats, KindList, inR, noise, rect, type P2, type Rect } from "../island/chain/kit";
import { hex } from "../farm/farm-scene";
import { BOWER, GAP, bower, bowyerRoom, giftStone, harpStump, hedge, herbBed, mossBeds, spring, thornTunnel, weaverRoom } from "./grove-shapes";
import type { Post } from "./plan";
import { TREES, treeName, treeNo, type TreeName } from "./trees";
import type { Site } from "./towns";

/** the middle of the glade, the height of its ground, and how far out the hedge's middle stands */
export const G = { x: 232, z: -1256 }, LEVEL = 28.8, RING = 14.5;
export const at = (x: number, z: number, yaw = 0): Post => ({ x: G.x + x, z: G.z + z, yaw });
/** facing the middle, from a place in the glade */
const facing = (x: number, z: number): Post => at(x, z, Math.atan2(-x, -z));

export const BOWYER = facing(-9.2, -0.6), WEAVER = facing(9.2, -0.6), SLEEPER = facing(0, -9.4);
export const SPRING = at(0, 0), HARP = at(4.4, -4.6, -2.4), GIFTS = at(3, RING + 4.6, 0.25);
export const BEDS: readonly Post[] = [at(-4.6, 6.4, 0.5), at(4.6, 6.4, -0.5)];
/** where the tunnel's outer mouth is: the thorns shut across it */
export const MOUTH = at(0, RING + 1.35);
/** the grove's own old trees: leave them standing */
const OLD: readonly (readonly [TreeName, number, number, number])[] = [["oldoak", -7.8, -8.2, 0.7], ["oldash", 7.8, -8.2, 2.1], ["birchA", -9.4, 6.2, 1], ["birchB", 9.4, 6.2, 4], ["rowan", -3.2, 11, 2.6]];
export const GROVE_TREES: readonly Post[] = OLD.map(([, x, z, yaw]) => at(x, z, yaw));

export const FLATS = new Flats(40);
const DOOR: Rect = { x0: G.x - 4, x1: G.x + 5.5, z0: G.z + RING, z1: G.z + RING + 7 };
/** the open ground that leads up to it through the trees */
const LANE: Rect = { x0: G.x - 1.5, x1: G.x + 1.5, z0: G.z + RING, z1: G.z + RING + 18 };
const off = (x: number, z: number) => Math.hypot(x - G.x, z - G.z);
export const inGlade = (x: number, z: number) => off(x, z) < RING - 0.9;
const green = [hex("#6f9446"), hex("#7da04e"), hex("#668a41")], worn = [hex("#8f8a56"), hex("#86824f")];
const PATH: readonly P2[] = [[0, 21], [0, 3.4]];
export const GROVE: Site = {
  id: "grove", bounds: { x0: G.x - 18, x1: G.x + 18, z0: G.z - 18, z1: G.z + 33 }, streets: rect(G.x, G.z, 0, 0), flats: FLATS,
  level() { FLATS.add({ x0: G.x - 17, x1: G.x + 17, z0: G.z - 17, z1: G.z + 17 }, LEVEL, 0); FLATS.add({ x0: G.x - 5, x1: G.x + 6, z0: G.z + 17, z1: G.z + 21 }, LEVEL, 0); },
  color(x, z) {
    const d = off(x, z), lx = x - G.x, lz = z - G.z; if (d > RING + 1.2 && !inR(x, z, DOOR)) return null;
    if ([BOWYER, WEAVER, SLEEPER, SPRING, HARP, GIFTS].some((o, i) => Math.hypot(x - o.x, z - o.z) < (i < 3 ? 2.6 : i === 3 ? 2 : 0.6))) return worn[1]!; // (no grass comes up through a floor)
    // (trodden: from the stone through the tunnel to the spring, and round it to each bower)
    if ((Math.abs(lx) < 0.7 && lz > PATH[1]![1] && lz < PATH[0]![1]) || Math.abs(d - 3.6) < 0.6 || (Math.abs(lz) < 0.6 && d > 3 && d < 7.4) || (Math.abs(lx) < 0.6 && lz < -3 && lz > -7.4)) return worn[noise(x, z, 91) < 0.5 ? 0 : 1]!;
    return green[Math.floor(noise(x * 0.5, z * 0.5, 92) * 2.99)]!;
  },
  keeps: (x, z, m) => off(x, z) < RING + 1.6 + m || inR(x, z, DOOR, m * 0.4) || inR(x, z, LANE, m * 0.5),
  kinds(h) {
    const K = new KindList(), on = (o: Post): Placement => ({ x: o.x, y: h(o.x, o.z), z: o.z, yaw: o.yaw, scale: 1 }), n = 24;
    const round = Array.from({ length: n - 1 }, (_, i) => { const a = ((i + 1) / n) * Math.PI * 2; return at(Math.sin(a) * RING, Math.cos(a) * RING, a); });
    for (const k of [0, 1, 2]) K.add(`grove-hedge-${k}`, () => hedge(901 + k), round.filter((_, i) => i % 3 === k).map(on));
    K.add("grove-tunnel", () => thornTunnel(), [on(at(0, RING))]);
    K.add("grove-bower", () => bower(911), [BOWYER, WEAVER, SLEEPER].map(on));
    K.add("grove-bowyer", () => bowyerRoom(), [on(BOWYER)]); K.add("grove-weaver", () => weaverRoom(), [on(WEAVER)]); K.add("grove-beds", () => mossBeds(), [on(SLEEPER)]);
    K.add("grove-spring", () => spring(), [on(SPRING)]); K.add("grove-harp", () => harpStump(), [on(HARP)]); K.add("grove-stone", () => giftStone(), [on(GIFTS)]); K.add("grove-herbs", () => herbBed(), BEDS.map(on));
    for (const [name, x, z, yaw] of OLD) { const i = treeNo[name]; K.add(treeName(i), () => TREES[i]!.parts(), [on(at(x, z, yaw))]); }
    return K.list;
  },
};
export { BOWER, GAP };
