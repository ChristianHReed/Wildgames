/**
 * The dwarves' hall, under the mountain south of Millwath's road: a great door cut into the slope, a trade hall under a
 * sleeping gallery, the forge, the rune room above it, a store below and the mine under that.
 *
 * A heightmap can have no rooms in it, so the mountain is cut down to below the mine where the hall stands and built
 * back over it out of rock (dwarfhall-shapes.ts). Only the plan is here; what goes on inside is dwarfhall-life.ts.
 *
 * The hall's own measures: x runs in from the door (−24) to the forge's end wall (18), y is over the hall's floor, and z
 * goes across it from −8 to 0. `hallAt` turns them into places in the world: the door faces north.
 */
import { Flats, KindList, inR, rect, type P2, type Rect } from "../island/chain/kit";
import { cobbles } from "./town";
import type { Site } from "./towns";
import { DOOR, Z0, Z1, door, facade, hallRock, lengthOf, rooms, furnishings, type Ground, type Raw } from "./dwarfhall-shapes";

/** where the hall's own (0, 0, 0) is in the world, and its floor's height */
export const D = { x: -203, z: 779 }, FLOOR = 73;
export const YAW = -Math.PI / 2;
/** a place in the hall's own measures, in the world: [x, y, z] */
export const hallAt = (x: number, y: number, z: number): [number, number, number] => [D.x - z, FLOOR + y, D.z + x];
/** the mountain is cut down to here, under the mine */
export const DEEPEST = -11.8;
/** what is cut: the hall's length and width, and its walls */
export const CUT: Rect = { x0: D.x - 0.6, x1: D.x + 8.6, z0: D.z - 24, z1: D.z + 18.6 };
/** the level ground before the door */
export const APRON: Rect = { x0: D.x - 2, x1: D.x + 10, z0: D.z - 30, z1: D.z - 24 };
/** the middle of the door, for the map and the road */
export const DOOR_AT: P2 = [D.x + 4, D.z - 24.5];
export const inHall = (x: number, z: number, m = 0) => inR(x, z, CUT, m);
/** inside the mountain: in a room, not merely on top of it */
export const underRock = (x: number, y: number, z: number) => inR(x, z, CUT) && y < FLOOR + 15 && z > D.z - 23.8;

/** the ground here is not a flat with slopes round it: straight down inside the cut, level before the door, else as it lies */
class HallGround extends Flats {
  private made = { r: CUT, y: FLOOR + DEEPEST, m: 0 };
  private level = { r: APRON, y: FLOOR, m: 0 };
  override on(x: number, z: number) { return inR(x, z, CUT) ? this.made : inR(x, z, APRON) ? this.level : null; }
  override clamp(x: number, z: number, h: number) {
    const f = this.on(x, z);
    if (f) return f.y;
    if (z >= APRON.z1) return h;
    const d = Math.hypot(Math.max(APRON.x0 - x, 0, x - APRON.x1), Math.max(APRON.z0 - z, 0, z - APRON.z1));
    return d < 6 ? Math.max(FLOOR - 0.5 * d, Math.min(FLOOR + 0.5 * d, h)) : h;
  }
}
const FLATS = new HallGround(8);
export const HALL_SITE: Site = {
  id: "dwarves", wild: true, craggy: true, bounds: { x0: D.x - 14, x1: D.x + 22, z0: D.z - 40, z1: D.z + 22 }, streets: rect(D.x, D.z, 0, 0), flats: FLATS,
  level() { /* (its ground is HallGround's own) */ },
  color(x, z) { return inR(x, z, APRON, 0.3) || inR(x, z, CUT, 0.3) ? cobbles(x, z) : null; },
  keeps: (x, z, m) => inR(x, z, CUT, m + 1.5) || inR(x, z, APRON, m + 1),
  kinds(h) {
    const K = new KindList(), at = [{ x: D.x, y: FLOOR, z: D.z, yaw: YAW, scale: 1 }];
    // (the land over the hall's floor, outside the cut: what the mountain built back over the hall has to meet)
    const ground: Ground = (x, z) => { const wx = D.x - z; return h(wx > CUT.x0 - 0.5 && wx < CUT.x1 + 0.5 ? (wx < D.x + 4 ? CUT.x0 - 1.4 : CUT.x1 + 1.4) : wx, D.z + x) - FLOOR; };
    K.add("dwarf-rock", () => hallRock(ground), at);
    // (in lengths, each standing in its own middle, and the great door's at the door: lengthOf in the shapes)
    const up = (name: string, make: () => Raw, ox: number, oz: number, from?: number, to?: number) => {
      const [x, y, z] = hallAt(ox, 0, oz);
      K.add(name, () => lengthOf(make(), ox, oz, from, to), [{ x, y, z, yaw: YAW, scale: 1 }]);
    };
    const once = (make: () => Raw) => { let made: Raw | undefined; return () => (made ??= make()); };
    const halls = once(rooms), things = once(furnishings), mid = -4, across = (Z0 + Z1) / 2;
    up("dwarf-rooms", halls, -14, across, -Infinity, mid); up("dwarf-rooms-in", halls, 7, across, mid);
    up("dwarf-furnishings", things, -14, across, -Infinity, mid); up("dwarf-furnishings-in", things, 7, across, mid);
    up("dwarf-facade", facade, DOOR.x, across); up("dwarf-door", door, DOOR.x, across);
    return K.list;
  },
};
