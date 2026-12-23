/**
 * Land and buildings you buy with coins: your home grows from a fisher's hut (where you start) to a cottage with a
 * second room and a vine pergola, then a two-storey farmhouse with a wing and a terrace; a second plot of garden
 * beds; a preserving bench by the kitchen (it makes jars, which sell best).
 *
 * Bought things are drawn by the game (they appear at once, without rebuilding the world) and the walls block the
 * walker through the same hook as boat decks (game/deck.ts): every wall is a box, and the mesh is made from the
 * same boxes, so what you see is what you bump into.
 */
import { Tris, hex, type Part } from "../farm/farm-scene";
import type { Scene } from "../farm/scene";
import { put, K } from "./models";
import { MED, medHouse } from "../island/med-kit";
import { setting, type BarnLook } from "./setting";
import type { DoorSpec, Seat } from "../farm/fittings";
import type { Hanging } from "../farm/world";
import type { Estate } from "./estate";
import { bedSpot, MATTRESS } from "./decor";

export type Deed = { id: string; name: string; icon: string; blurb: string; price: number; needs?: string;
  /** sold only at this island's market (built at home all the same) */
  isle?: string };
export const DEEDS: Deed[] = [
  { id: "beds", name: "Second garden plot", icon: "🌱", blurb: "Three more raised beds, to place where you like: tomatoes, onions, basil", price: 80 },
  { id: "jars", name: "Preserving bench", icon: "🫙", blurb: "Jars of sardines, passata, pickled onions: they sell best", price: 120 },
  { id: "cottage", name: "Cottage", icon: "🏡", blurb: "Your hut grows a second room and a vine pergola", price: 400 },
  { id: "farmhouse", name: "Farmhouse", icon: "🏘️", blurb: "Two storeys, a wing and a terrace", price: 1200, needs: "cottage" },
  { id: "estate", name: "Island estate", icon: "🏭", blurb: "A canning hall, a cannery, a stone quay and a fifth plot", price: 3000, needs: "farmhouse" },
  // the dock (game/fleet.ts DOCKS): how big a boat can lie at home
  { id: "dock2", name: "Pier head", icon: "⚓", blurb: "Your dock takes boats up to 12 m: the trading cog", price: 200 },
  { id: "dock3", name: "Harbour dock", icon: "🏗️", blurb: "Your dock takes boats up to 18 m: the merchant vessel", price: 500, needs: "dock2" },
  // a night away from home (no `isle`: every market has one)
  { id: "bedroll", name: "Bedroll", icon: "🏕️", blurb: "Sleep under the stars on any island: roll it out after dark", price: 40 },
  // keeping food (game/pantry.ts), each sold on its own island
  { id: "rack", name: "Drying rack", icon: "🎏", blurb: "Dry fish, tomatoes and herbs by the kitchen: dried food keeps for good", price: 60, isle: "skerry" },
  { id: "net", name: "Fishing net", icon: "🥅", blurb: "Tow it behind a fishing sailboat or a lugger: it fills as you sail through the fish", price: 140, isle: "skerry" },
  { id: "smoke", name: "Smokehouse", icon: "💨", blurb: "Smoke fish and cheese over a slow fire, a whole net's worth at a time: it keeps for good and sells best", price: 350, isle: "skerry" },
  { id: "barn", name: "Barn", icon: "🐐", blurb: "A stone barn and a trough: animals that eat well give twice as much, and sheep have lambs", price: 320, isle: "highfield" },
  { id: "compost", name: "Hot compost bin", icon: "🪱", blurb: "Your compost heap makes twice as much, twice as quick", price: 80, isle: "highfield" },
  { id: "cellar", name: "Cool cellar", icon: "🚪", blurb: "Your stores hold 80 more, and food in them and in boxes by your house keeps 4× longer", price: 250, isle: "vinara" },
  // a trader's warehouses (game/network.ts), each by its own island's market
  { id: "depot-skerry", name: "Gull Skerry warehouse", icon: "🏚️", blurb: "A stone store by the quay: 160 things, kept cool. Sell from it a crate at a time, and it sends your contracts' goods over by itself", price: 300, isle: "skerry" },
  { id: "depot-highfield", name: "Highfield warehouse", icon: "🏚️", blurb: "160 things on Highfield's quay, for its stall, its jobs and its contracts", price: 400, isle: "highfield" },
  { id: "depot-vinara", name: "Vinara warehouse", icon: "🏚️", blurb: "160 things by Vinara's pier, for its stall, its jobs and its contracts", price: 400, isle: "vinara" },
  { id: "depot-porto", name: "Carthage warehouse", icon: "🏚️", blurb: "160 things on the harbour, for the town's stall, its jobs and its contracts", price: 600, isle: "porto" },
  // people who work for you (game/helpers.ts)
  { id: "farmhand", name: "Farmhand", icon: "🧑‍🌾", blurb: "Waters, picks and sows at home and sees to the barn, wherever you are · 60 🪙 a day", price: 600, isle: "highfield" },
  { id: "deckhand", name: "Deckhand", icon: "🎣", blurb: "Fishes off your island before dawn, and hauls the net with you: nothing slips out · 60 🪙 a day", price: 800, isle: "skerry" },
  { id: "captain", name: "Second cog and captain", icon: "🧑‍✈️", blurb: "She sails a round a day between two markets you choose, for half of what it makes", price: 2200, isle: "porto" },
  { id: "bigcan", name: "Brass watering can", icon: "🫗", blurb: "Holds 20 waterings instead of 8", price: 90, isle: "vinara" },
];

const C = {
  beam: hex("#7a5636"),
};
/** an axis-aligned box in the house's own frame (x right, z to the front, y up from the floor) */
type B = [number, number, number, number, number, number];
/** a stairwell in a floor: x0, z0, x1, z1 */
type Hole = [number, number, number, number];

function homeShape(tier: number) {
  const hx = tier >= 2 ? 3.255 : 2.255, hz = tier >= 2 ? 2.755 : 2.255;
  const n = Math.max(2, Math.floor((2 * hx - 0.8) / 1.6)), door = Math.floor((n - 1) / 2);
  return { hx, hz, floors: tier >= 3 ? 2 : 1, door, doorX: -hx + ((door + 0.5) * 2 * hx) / n };
}

/** the home at a tier, using the same real-part Mediterranean construction as the island houses */
export function home(tier: number) {
  const { hx, hz, floors, door, doorX } = homeShape(tier), roof = tier >= 3 && !setting.house ? "flat" : "gable";
  const part = medHouse({
    seed: 70 + tier, hx, hz, floors, roof, style: setting.house?.style,
    plaster: setting.house?.plaster ?? (tier >= 2 ? MED.ochre : MED.white),
    shutter: tier >= 2 ? MED.shGreen : MED.shBlue,
    chimney: tier < 3 || !!setting.house, door, pots: !setting.house,
  })[0]!;
  const t = new Tris();
  for (const vertex of part.tris) t.a.push(vertex);

  const walls: B[] = [], base = -0.3, top = floors * 2.9, thick = 0.42;
  walls.push(
    [-hx, base, -hz, hx, top, -hz + thick],
    [-hx, base, -hz, -hx + thick, top, hz],
    [hx - thick, base, -hz, hx, top, hz],
  );
  walls.push(
    [-hx, base, hz - thick, doorX - 0.5, top, hz],
    [doorX + 0.5, base, hz - thick, hx, top, hz],
    [doorX - 0.5, 2.4, hz - thick, doorX + 0.5, top, hz],
  );
  if (roof === "flat") {
    const parapet = top + 0.75;
    walls.push(
      [-hx, top, -hz, hx, parapet, -hz + thick],
      [-hx, top, -hz, -hx + thick, parapet, hz],
      [hx - thick, top, -hz, hx, parapet, hz],
      [-hx, top, hz - thick, hx, parapet, hz],
    );
  }
  if (floors > 1) {
    const ix = hx - 0.41, iz = hz - 0.41, flights = roof === "flat" ? 2 : 1;
    let firstHole: Hole | undefined, roofHole: Hole | undefined;
    for (let k = 0; k < flights; k++) {
      const y0 = k === 0 ? 0.2 : 2.9, y1 = k === 0 ? 2.9 : top + 0.11;
      const count = Math.ceil((y1 - y0) / 0.19), rise = (y1 - y0) / count;
      if (k === 0) {
        const run = Math.min(0.27, (2 * ix - 1.15) / count), sx = -ix + 0.6;
        firstHole = [sx + run, -iz, sx + run * count + 0.05, -iz + 1.3];
        // (down to the ground: the floor you stand on is a little under y0, and a step starting above your feet isn't climbed)
        for (let i = 0; i < count; i++) walls.push([sx + i * run, 0, -iz, sx + (i + 1) * run, y0 + (i + 1) * rise, -iz + 1]);
      } else {
        const sz = iz - 0.6, run = Math.min(0.27, (sz + iz - 1.4) / count);
        roofHole = [-ix, sz - run * count - 0.05, -ix + 1.3, sz - run];
        for (let i = 0; i < count; i++) walls.push([-ix, y0, sz - (i + 1) * run, -ix + 1, y0 + (i + 1) * rise, sz - i * run]);
      }
    }
    const floorAround = (y0: number, y1: number, hole: Hole) => {
      const [x0, z0, x1, z1] = [-ix, -iz, ix, iz], [a0, b0, a1, b1] = hole;
      const add = (xa: number, za: number, xb: number, zb: number) => {
        if (xa < xb && za < zb) walls.push([xa, y0, za, xb, y1, zb]);
      };
      add(x0, z0, a0, z1);
      add(a1, z0, x1, z1);
      add(Math.max(x0, a0), z0, Math.min(x1, a1), Math.max(z0, b0));
      add(Math.max(x0, a0), Math.min(z1, b1), Math.min(x1, a1), z1);
    };
    if (firstHole) floorAround(2.8, 2.9, firstHole);
    if (roofHole) {
      floorAround(top - 0.05, top + 0.11, roofHole);
    }
  }
  if (tier >= 2) {
    const x0 = hx + 0.35, x1 = hx + 2.15, z0 = -0.7, z1 = 2.1, y = 2.6;
    for (const [x, z] of [[x0, z0], [x1, z0], [x1, z1]] as const) t.box(x - 0.07, 0.2, z - 0.07, x + 0.07, y, z + 0.07, MED.beam);
    t.box(x0 - 0.07, y, z0 - 0.07, x1 + 0.07, y + 0.12, z0 + 0.07, MED.beam);
    t.box(x1 - 0.07, y, z0 - 0.07, x1 + 0.07, y + 0.12, z1 + 0.07, MED.beam);
    for (let x = x0; x < x1; x += 0.45) t.box(x, y + 0.12, z0, x + 0.3, y + 0.18, z1, (Math.round(x * 7) & 1) ? MED.potLeaf : MED.shGreen);
  }
  return { tris: t.a, walls, seats: part.fit?.seats ?? [], doors: part.fit?.doors ?? [], bounds: { x0: -hx - 0.3, x1: tier >= 2 ? hx + 2.3 : hx + 0.3, z0: -hz - 0.3, z1: hz + 0.3 } };
}

/** a garden bed's soil and boards for the second plot (drawn: the first plot's beds are scene kinds) */
export function bench(): number[] {
  const t = new Tris();
  t.box(-0.9, 0.85, -0.35, 0.9, 0.92, 0.35, K.plank, K.plankB);
  for (const x of [-0.8, 0.8]) for (const z of [-0.28, 0.28]) t.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.85, z + 0.04, K.plankB);
  t.box(-0.85, 0.25, -0.3, 0.85, 0.29, 0.3, K.plankB);
  const glass = hex("#a9c7c0"), lid = hex("#c9a24a");
  for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.26; t.cylinder("y", x, 1.02, -0.1, 0.07, 0.2, 6, glass); t.cylinder("y", x, 1.13, -0.1, 0.072, 0.03, 6, lid); }
  for (let i = 0; i < 5; i++) { const x = -0.6 + i * 0.3; t.cylinder("y", x, 0.4, 0, 0.08, 0.22, 6, i % 2 ? hex("#b9342a") : glass); }
  t.cylinder("y", 0.55, 1.05, 0.18, 0.1, 0.26, 8, K.iron); // a pot for the brine
  return t.a;
}

/** a drying rack: two A-frame trestles, rails with fish and tomatoes hung to dry, a slatted tray of herbs */
export function dryingRack(): number[] {
  const t = new Tris(), cane = hex("#c9b27a"), fish = hex("#a8b3b8"), tom = hex("#a8321f"), herb = hex("#5f7d3a"), net = hex("#d8c79a");
  for (const x of [-0.85, 0.85]) for (const s of [-1, 1]) { const a: [number, number, number] = [x, 0, s * 0.38], b: [number, number, number] = [x, 1.5, 0]; const m: [number, number, number] = [(a[0] + b[0]) / 2, 0.75, s * 0.19], d = [0, 1.5, -s * 0.38], l = Math.hypot(d[1]!, d[2]!); t.obox(m, [1, 0, 0], [0, d[1]! / l, d[2]! / l], [0, -d[2]! / l, d[1]! / l], [0.03, l / 2, 0.03], K.plankB); }
  t.box(-0.95, 1.46, -0.025, 0.95, 1.52, 0.025, cane);
  for (const s of [-1, 1]) t.box(-0.9, 1.0, s * 0.2 - 0.02, 0.9, 1.04, s * 0.2 + 0.02, cane);
  for (let i = 0; i < 6; i++) { const x = -0.7 + i * 0.28; t.box(x - 0.004, 1.12, -0.004, x + 0.004, 1.46, 0.004, net); t.obox([x, 0.98, 0], [0, 1, 0], [1, 0, 0], [0, 0, 1], [0.13, 0.04, 0.012], fish); }
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) t.box(-0.75 + i * 0.25 - 0.03, 0.92, s * 0.2 - 0.03, -0.75 + i * 0.25 + 0.03, 0.98, s * 0.2 + 0.03, tom);
  t.box(-0.8, 0.55, -0.32, 0.8, 0.58, 0.32, cane);
  for (let i = 0; i < 10; i++) t.box(-0.72 + i * 0.16, 0.58, -0.25, -0.62 + i * 0.16, 0.62, 0.25, herb);
  return t.a;
}
/** a smokehouse: a little hut of tarred boards on a stone footing, a vent along its ridge, the door open on rods of fish,
 * and split logs stacked against its side */
export function smokehouse(): number[] {
  const t = new Tris(), tar = hex("#4a372a"), tarB = hex("#57412f"), stone = hex("#b9ab93"), dark = hex("#1e1713"), gold = hex("#c98a3c"), goldB = hex("#b5722c"), log = hex("#8a6440"), cut = hex("#d3ab74"), roof = hex("#7a4f35"), roofB = hex("#6b442e");
  const W = 0.8, D = 0.7, H = 1.75, top = 2.35;
  t.box(-W - 0.06, -0.3, -D - 0.06, W + 0.06, 0.16, D + 0.06, stone);
  for (let i = 0; i < 8; i++) { // upright boards, light and dark; the front has the doorway in the middle
    const x0 = -W + (2 * W * i) / 8, x1 = x0 + (2 * W) / 8, c = i % 2 ? tar : tarB;
    t.box(x0 + 0.004, 0.16, -D, x1 - 0.004, H, -D + 0.05, c);
    if (i < 2 || i > 5) t.box(x0 + 0.004, 0.16, D - 0.05, x1 - 0.004, H, D, c);
  }
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const z0 = -D + 0.05 + ((2 * D - 0.1) * i) / 6, z1 = z0 + (2 * D - 0.1) / 6; t.box(s > 0 ? W - 0.05 : -W, 0.16, z0 + 0.004, s > 0 ? W : -W + 0.05, H, z1 - 0.004, i % 2 ? tar : tarB); }
  t.box(-W + 0.06, 0.17, -D + 0.06, W - 0.06, 0.2, D - 0.06, dark); t.box(-0.42, H - 0.12, D - 0.052, 0.42, H + 0.002, D + 0.002, log);
  for (const z of [-D + 0.025, D - 0.025]) t.tri([-W, H, z], z > 0 ? [W, H, z] : [0, top, z], z > 0 ? [0, top, z] : [W, H, z], tarB); // the gables
  for (const s of [-1, 1]) for (let k = 0; k < 4; k++) { // the roof, in lapped boards, open a hand's width along the ridge
    const a = 0.1 + k * 0.25, b = a + 0.29, y = (x: number) => top + 0.04 - (x * (top - H)) / W + (3 - k) * 0.012, l = Math.hypot(b - a, y(a) - y(b));
    t.obox([(s * (a + b)) / 2, (y(a) + y(b)) / 2, 0], [(s * (b - a)) / l, (y(b) - y(a)) / l, 0], [(s * (y(a) - y(b))) / l, (b - a) / l, 0], [0, 0, s], [l / 2, 0.018, D + 0.14], k % 2 ? roof : roofB);
  }
  t.box(-0.13, top + 0.13, -D + 0.1, 0.13, top + 0.17, D - 0.1, roofB); for (const z of [-0.5, 0, 0.5]) t.box(-0.03, top - 0.02, z - 0.03, 0.03, top + 0.13, z + 0.03, log); // the vent's cap
  for (const y of [1.45, 1.0]) for (const z of [0.42, 0.1, -0.25]) { // fish on rods, golden from the smoke
    t.box(-W + 0.06, y, z - 0.012, W - 0.06, y + 0.025, z + 0.012, log);
    for (let i = 0; i < 5; i++) { const x = -0.34 + i * 0.17; t.ellipsoid(x, y - 0.17, z, 0.03, 0.15, 0.055, 0, 7, (lat) => (lat < 0.5 ? gold : goldB)); }
  }
  t.obox([-0.42 - 0.2, 0.95, D + 0.36], [0.42, 0, -0.9], [0, 1, 0], [0.9, 0, 0.42], [0.4, 0.76, 0.02], tar); // the door, swung back
  for (let r = 0; r < 3; r++) for (let i = 0; i < 5 - r; i++) t.cylinder("x", W + 0.27, 0.09 + r * 0.155, -0.42 + r * 0.09 + i * 0.18, 0.085, 0.42, 7, log, cut); // the woodpile
  return t.a;
}
/** a barn: stone to the knee and lime plaster over it, a wide doorway on straw and stalls, a hay door up in the gable, a tiled
 * roof; outside, a trough under the eaves on one side and a water butt on the other. It faces +z; you can walk in */
const BW = 2.3, BD = 1.9, BH = 2.35, RIDGE = 3.75, DOOR = 0.95;
const BARN_WALLS: B[] = [
  [-BW, -1.2, -BD, BW, BH, -BD + 0.3], [-BW, -1.2, -BD, -BW + 0.3, BH, BD], [BW - 0.3, -1.2, -BD, BW, BH, BD],
  [-BW, -1.2, BD - 0.3, -DOOR, BH, BD], [DOOR, -1.2, BD - 0.3, BW, BH, BD], [-DOOR, 2.1, BD - 0.3, DOOR, BH, BD],
  [DOOR + 0.1, -1.2, BD + 0.12, BW + 0.05, 0.55, BD + 0.62], [-BW + 0.05, -1.2, BD + 0.08, -BW + 0.7, 0.85, BD + 0.72],
  [-BW, -1.2, -BD, BW, 0.03, BD], [-DOOR, -1.2, BD, DOOR, -0.25, BD + 0.4], [-DOOR, -1.2, BD + 0.4, DOOR, -0.53, BD + 0.8], [-0.06, 0, -BD + 0.3, 0.06, 1.07, -0.14],
];
const BARN: BarnLook = { wall: MED.white, foot: MED.stoneB, footB: MED.stoneC, beam: MED.beam, roof: [MED.tileA, MED.tileB, MED.tileC], ridge: MED.tileD, door: hex("#a5452f"), doorB: hex("#93392a"), trim: MED.white };
export function barnModel(L: BarnLook = setting.barn ?? BARN): number[] {
  const t = new Tris(), hay = hex("#d8b85a"), hayB = hex("#c7a448"), red = L.door, redB = L.doorB;
  t.box(-BW + 0.28, -1.2, -BD + 0.28, BW - 0.28, 0.03, BD - 0.02, MED.slabB, hayB);
  t.box(-DOOR + 0.004, -1.2, BD - 0.01, DOOR - 0.004, -0.25, BD + 0.4, MED.slabB, MED.stoneC); t.box(-DOOR + 0.004, -1.2, BD + 0.39, DOOR - 0.004, -0.53, BD + 0.8, MED.slabB, MED.stoneC); // steps down, under the grass on level ground
  const wall = (x0: number, z0: number, x1: number, z1: number, y1 = BH, y0 = -1.2) => { if (y0 < 0.6) t.box(x0 - 0.03, y0, z0 - 0.03, x1 + 0.03, 0.6, z1 + 0.03, L.foot, L.footB); t.box(x0, Math.max(0.6, y0), z0, x1, y1, z1, L.wall); };
  wall(-BW, -BD, BW, -BD + 0.3); wall(-BW, -BD + 0.3, -BW + 0.3, BD - 0.3); wall(BW - 0.3, -BD + 0.3, BW, BD - 0.3);
  wall(-BW, BD - 0.3, -DOOR, BD); wall(DOOR, BD - 0.3, BW, BD); t.box(-DOOR, 2.16, BD - 0.3, DOOR, BH, BD, L.wall);
  t.box(-DOOR - 0.12, 2.02, BD - 0.34, DOOR + 0.12, 2.18, BD + 0.04, L.beam);
  for (const [z, s] of [[-BD, -1], [BD - 0.3, -1], [-BD + 0.3, 1], [BD, 1]] as const) t.tri([-BW, BH, z], s > 0 ? [BW, BH, z] : [0, RIDGE - 0.06, z], s > 0 ? [0, RIDGE - 0.06, z] : [BW, BH, z], L.wall); // the gables, inside and out
  if (L.frame) { // posts and rails standing out of the daub, and braces up the gables
    const f = 0.03, rail = (y: number, z: number, s: number) => t.box(-BW - f, y, Math.min(z, z + s * f), BW + f, y + 0.14, Math.max(z, z + s * f), L.beam);
    rail(BH - 0.14, -BD, -1); rail(0.6, -BD, -1); rail(BH - 0.04, BD, 1);
    for (const s of [-1, 1]) {
      const x = s * BW, out = x + s * f; for (const y of [0.6, BH - 0.14]) t.box(Math.min(x, out), y, -BD - f, Math.max(x, out), y + 0.14, BD + f, L.beam);
      for (const z of [-BD, -0.62, 0.62, BD]) t.box(Math.min(x, out), 0.6, z - 0.08, Math.max(x, out), BH, z + 0.08, L.beam);
      for (const p of [0.33, 1]) t.box(s * BW * p - 0.08, 0.6, -BD - f, s * BW * p + 0.08, BH, -BD, L.beam);
      t.box(s * BW - 0.08, 0.6, BD, s * BW + 0.08, BH, BD + 0.008, L.beam); t.box(s * (BW - 0.62) - 0.07, BH + 0.1, BD, s * (BW - 0.62) + 0.07, BH + 0.32, BD + f, L.beam);
    }
  }
  // the hay door in the gable, open on the loft, and the beam and hook over it
  t.box(-0.36, 2.52, BD + 0.004, 0.36, 3.22, BD + 0.016, MED.door); t.ellipsoid(0, 2.7, BD + 0.02, 0.3, 0.17, 0.1, 0, 8, (lat) => (lat < 0.5 ? hayB : hay));
  for (const s of [-1, 1]) t.box(s > 0 ? 0.37 : -0.72, 2.5, BD + 0.004, s > 0 ? 0.72 : -0.37, 3.24, BD + 0.05, red);
  t.box(-0.05, 3.34, BD + 0.004, 0.05, 3.44, BD + 0.55, L.beam); t.box(-0.012, 3.1, BD + 0.47, 0.012, 3.34, BD + 0.494, K.iron);
  // the roof: courses of tile down each side, and a ridge
  for (const s of [-1, 1]) for (let k = 0; k < 7; k++) {
    const W = BW + 0.35, a = 0.02 + (k * W) / 7, b = a + W / 7 + 0.05, y = (x: number) => RIDGE - (x * (RIDGE - BH)) / BW + (6 - k) * 0.004, l = Math.hypot(b - a, y(a) - y(b));
    t.obox([(s * (a + b)) / 2, (y(a) + y(b)) / 2 + 0.03, 0], [(s * (b - a)) / l, (y(b) - y(a)) / l, 0], [(s * (y(a) - y(b))) / l, (b - a) / l, 0], [0, 0, s], [l / 2, 0.045, BD + 0.3 + (k % 3) * 0.004], L.roof[k % L.roof.length]!);
  }
  t.cylinder("z", 0, RIDGE + 0.05, 0, 0.1, 2 * BD + 0.62, 8, L.ridge);
  // the doors, swung back flat against the front, boarded and braced
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const x = s * (DOOR + 0.16 + i * 0.235); t.box(x - 0.112, 0.66, BD + 0.01, x + 0.112, 2.0, BD + 0.055, i % 2 ? red : redB); }
  for (const s of [-1, 1]) for (const y of [0.85, 1.75]) t.box(s > 0 ? DOOR + 0.05 : -DOOR - 0.98, y, BD + 0.056, s > 0 ? DOOR + 0.98 : -DOOR - 0.05, y + 0.09, BD + 0.085, L.trim);
  // inside: a rail between two stalls at the back, straw heaped, a manger
  t.box(-0.04, 0.03, -BD + 0.31, 0.04, 1.0, -0.2, MED.plank); t.box(-0.06, 1.0, -BD + 0.31, 0.06, 1.07, -0.14, L.beam);
  for (const [x, z, r] of [[-1.2, -0.9, 0.6], [1.15, -0.8, 0.55], [-1.5, 0.6, 0.36]] as const) t.ellipsoid(x, 0.06, z, r, 0.17, r * 0.8, x, 9, (lat, lon) => (Math.floor(lon * 12) % 2 ? hay : hayB));
  // the trough by the door, full of grain; the water butt
  const tx0 = DOOR + 0.1, tx1 = BW + 0.05, tz0 = BD + 0.14, tz1 = BD + 0.62;
  for (const x of [tx0 + 0.12, tx1 - 0.12]) t.box(x - 0.05, 0, tz0 + 0.05, x + 0.05, 0.2, tz1 - 0.05, L.beam);
  t.box(tx0 - 0.02, -1.2, BD + 0.035, tx1 + 0.02, 0, tz1 + 0.03, L.foot, L.footB); t.box(-BW + 0.03, -1.2, BD + 0.035, -BW + 0.74, 0, BD + 0.76, L.foot, L.footB); // their footing
  t.box(tx0, 0.2, tz0, tx1, 0.26, tz1, MED.board);
  for (const z of [tz0, tz1 - 0.05]) t.box(tx0, 0.26, z, tx1, 0.55, z + 0.05, MED.plank);
  for (const x of [tx0, tx1 - 0.05]) t.box(x, 0.26, tz0 + 0.05, x + 0.05, 0.55, tz1 - 0.05, MED.plank);
  t.box(tx0 + 0.05, 0.26, tz0 + 0.05, tx1 - 0.05, 0.45, tz1 - 0.05, hayB, hay);
  const bx = -BW + 0.38, bz = BD + 0.4;
  t.cylinder("y", bx, 0.4, bz, 0.3, 0.8, 10, MED.plank, L.beam); t.cylinder("y", bx, 0.81, bz, 0.25, 0.012, 10, hex("#4f8f9a"));
  for (const y of [0.2, 0.62]) t.cylinder("y", bx, y, bz, 0.312, 0.05, 10, K.iron);
  return t.a;
}
/** a compost heap: a three-sided bin of boards, dark crumbly compost heaped inside, a fork leaning on it.
 * `hot`: the bin bought at Highfield, with a slatted front and a lid propped open to keep the heat in */
export function compostBin(hot = false): number[] {
  const t = new Tris(), dark = hex("#3a2a1c"), mid = hex("#5a4128"), green = hex("#6f8f3a");
  for (let k = 0; k < 4; k++) { const y = 0.04 + k * 0.2; t.box(-0.62, y, -0.62, 0.62, y + 0.16, -0.54, K.plankB); t.box(-0.62, y, -0.62, -0.54, y + 0.16, 0.6, K.plank); t.box(0.54, y, -0.62, 0.62, y + 0.16, 0.6, K.plank); }
  for (const [x, z] of [[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.58], [0.6, 0.58]] as const) t.box(x - 0.04, 0, z - 0.04, x + 0.04, 0.9, z + 0.04, K.plankB);
  t.box(-0.54, 0, -0.54, 0.54, 0.42, 0.5, mid, dark);
  t.box(-0.4, 0.42, -0.45, 0.35, 0.56, 0.3, dark);
  for (let i = 0; i < 5; i++) t.box(-0.3 + i * 0.14, 0.56, -0.2 + (i % 2) * 0.2, -0.22 + i * 0.14, 0.6, -0.14 + (i % 2) * 0.2, green);
  t.obox([0.75, 0.6, 0.4], [0, 0.96, -0.28], [1, 0, 0], [0, 0.28, 0.96], [0.015, 0.62, 0.015], K.wood);
  if (hot) {
    for (let k = 0; k < 2; k++) t.box(-0.54, 0.05 + k * 0.2, 0.52, 0.54, 0.21 + k * 0.2, 0.585, K.plankB);
    for (let k = 0; k < 5; k++) t.obox([-0.5 + k * 0.25, 1.24, -0.72], [1, 0, 0], [0, 0.94, -0.34], [0, 0.34, 0.94], [0.115, 0.38, 0.02], k % 2 ? K.plank : K.plankB);
    for (const x of [-0.4, 0.4]) t.box(x - 0.03, 0.8, -0.66, x + 0.03, 0.95, -0.615, K.iron);
  }
  return t.a;
}
/** a cellar's way in: a stone surround and the dark way down (its two doors are drawn by `hatchDoors`) */
export function cellarHatch(): number[] {
  const t = new Tris();
  t.box(-0.75, -0.05, -0.6, 0.75, 0.05, 0.6, K.soot);
  t.box(-0.75, -0.05, -0.6, -0.62, 0.12, 0.6, MED.base); t.box(0.62, -0.05, -0.6, 0.75, 0.12, 0.6, MED.base);
  t.box(-0.62, -0.05, -0.6, 0.62, 0.12, -0.48, MED.base); t.box(-0.62, -0.05, 0.48, 0.62, 0.12, 0.6, MED.base);
  for (let i = 0; i < 4; i++) t.box(-0.4, 0.05, -0.36 + i * 0.22, 0.4, 0.058 + i * 0.012, -0.24 + i * 0.22, i % 2 ? MED.board : MED.beam); // the first steps
  return t.a;
}
/** its two oak doors, lying in the ground (`open` 0) or thrown back on their hinges (1), iron straps and rings on them */
export function hatchDoors(open: number): number[] {
  const t = new Tris(), q = open * open * (3 - 2 * open) * 1.9;
  for (const s of [-1, 1]) {
    // (each hinged at its outer edge, and swung up and over away from the middle)
    const a: [number, number, number] = [-s * Math.cos(q), Math.sin(q), 0], n: [number, number, number] = [s * Math.sin(q), Math.cos(q), 0], Z: [number, number, number] = [0, 0, 1];
    const at = (d: number, up: number, z: number): [number, number, number] => [s * 0.62 + a[0] * d + n[0] * up, 0.12 + a[1] * d + n[1] * up, z];
    t.obox(at(0.305, 0.025, 0), a, n, Z, [0.303, 0.025, 0.48], hex(s < 0 ? "#6b4a30" : "#7a5636"));
    for (const z of [-0.28, 0.28]) t.obox(at(0.31, 0.058, z), a, n, Z, [0.2, 0.008, 0.02], K.iron);
    t.obox(at(0.55, 0.07, 0), a, n, Z, [0.03, 0.02, 0.03], K.iron);
  }
  return t.a;
}

/** a placed thing's walls in the world: axis-aligned boxes (quarter turns only) */
export type WorldBox = [number, number, number, number, number, number];
export function placeBoxes(walls: B[], x: number, y: number, z: number, yaw: number): WorldBox[] {
  const c = Math.round(Math.cos(yaw)), s = Math.round(Math.sin(yaw));
  return walls.map(([x0, y0, z0, x1, y1, z1]) => {
    const p = [[x0, z0], [x1, z1]].map(([lx, lz]) => [x + lx! * c + lz! * s, z - lx! * s + lz! * c]);
    return [Math.min(p[0]![0]!, p[1]![0]!), y + y0, Math.min(p[0]![1]!, p[1]![1]!), Math.max(p[0]![0]!, p[1]![0]!), y + y1, Math.max(p[0]![1]!, p[1]![1]!)] as WorldBox;
  });
}

/** your place: which tier the house is at, what else is bought, and their meshes and walls */
export class Property {
  owned = new Set<string>();
  mesh = new Float32Array(0); v = 0;
  boxes: WorldBox[] = [];
  /** the table, benches and stool inside the house, to sit on (game/seats.ts) */
  seats: Seat[] = [];
  floorY = 0;
  /** the island that grows with the house: kitchen wing, plots' fences, stores, dock (game/estate.ts), where it has a plan */
  estate: Estate | null = null;
  /** the bed and the things put up round the house (game/decor.ts), in the house's own frame: set by the game */
  decorate: ((tier: number) => number[]) | null = null;
  /** the ground the house stands on (its floor is 20 cm above) */
  /** its front door (the house's own frame), hung in the world by the game so it opens and shuts like any other */
  doors: readonly DoorSpec[] = [];
  /** every door of what the game draws here: the front door (it stands open at first), the kitchen's and the stores' */
  hangings(): Hanging[] { return [{ key: "house", doors: this.doors, at: { x: this.at.x, y: this.baseY, z: this.at.z, yaw: this.at.yaw }, open: true }, ...(this.estate?.hangings ?? [])]; }
  /** how much your home stores hold: the shed's shelves, more with the granary and the cannery, and the cellar (0: none yet) */
  get storeCap() { return (this.estate?.cap ?? 0) + (this.owned.has("cellar") ? 80 : 0); }
  /** the house's floor height (its frame's y) */
  baseY = 0;
  /** where the drying rack and the compost heap stand (null: put away, or not placed yet) */
  rackAt: { x: number; z: number; yaw: number } | null; compostAt: { x: number; z: number; yaw: number } | null; smokeAt: { x: number; z: number; yaw: number } | null;
  barnAt: { x: number; z: number; yaw: number } | null = null;
  /** the height of the barn's floor: over the highest ground inside, so no grass comes up through it, and no more than three steps up from the yard */
  private level(b: { x: number; z: number; yaw: number }) {
    const c = Math.cos(b.yaw), s = Math.sin(b.yaw), h = (u: number, v: number) => this.scene.heightAt(b.x + u * c + v * s, b.z - u * s + v * c);
    let top = -Infinity; for (let u = -BW; u <= BW + 0.01; u += BW / 4) for (let v = -BD; v <= BD + 0.01; v += BD / 4) top = Math.max(top, h(u, v));
    return Math.min(top, h(0, BD + 1) + 0.8);
  }
  constructor(private scene: Scene, readonly at: { x: number; z: number; yaw: number }, readonly jarsAt: { x: number; z: number; yaw: number }, spots: { rack: { x: number; z: number; yaw: number } | null; compost: { x: number; z: number; yaw: number } | null; smoke?: { x: number; z: number; yaw: number } | null; barn?: { x: number; z: number; yaw: number } | null }) {
    this.barnAt = spots.barn ?? null; this.rackAt = spots.rack; this.compostAt = spots.compost; this.smokeAt = spots.smoke ?? null;
  }
  /** the cellar hatch: beside the house, off the door's side */
  get cellarAt() {
    const { hx, hz } = homeShape(this.tier), c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw), lx = hx + 1.0, lz = hz - 0.9;
    return { x: this.at.x + lx * c + lz * s, z: this.at.z - lx * s + lz * c, yaw: this.at.yaw };
  }
  get tier() { return this.owned.has("farmhouse") ? 3 : this.owned.has("cottage") ? 2 : 1; }
  /** remake the mesh and walls (after buying) */
  build() {
    const out: number[] = [], h = home(this.tier), { x, z, yaw } = this.at;
    // the floor: level with the highest ground under the house, on a stone plinth down to the lowest
    let hi = -Infinity, lo = Infinity;
    for (let i = h.bounds.x0; i <= h.bounds.x1; i += 1) for (let j = h.bounds.z0; j <= h.bounds.z1; j += 1) {
      const c = Math.cos(yaw), s = Math.sin(yaw), g = this.scene.heightAt(x + i * c + j * s, z - i * s + j * c);
      hi = Math.max(hi, g); lo = Math.min(lo, g);
    }
    const y = hi, t = new Tris();
    this.floorY = y + 0.2;
    t.box(h.bounds.x0, lo - 0.3 - y, h.bounds.z0, h.bounds.x1, 0.15, h.bounds.z1, MED.base, MED.base);
    put(t.a, x, y, z, yaw, out); put(h.tris, x, y, z, yaw, out);
    this.boxes = placeBoxes(h.walls, x, y, z, yaw);
    const c = Math.cos(yaw), sn = Math.sin(yaw);
    this.seats = h.seats.map((st) => ({ p: [x + st.p[0] * c + st.p[2] * sn, y + st.p[1], z - st.p[0] * sn + st.p[2] * c], hx: st.hx, hz: st.hz, h: st.h, kind: st.kind, yaw, face: st.face === undefined ? undefined : st.face + yaw }));
    this.boxes.push(...placeBoxes([[h.bounds.x0, lo - 0.3 - y, h.bounds.z0, h.bounds.x1, 0.15, h.bounds.z1]], x, y, z, yaw));
    this.baseY = y; this.doors = h.doors;
    if (this.decorate) { put(this.decorate(this.tier), x, y, z, yaw, out); this.boxes.push(...placeBoxes([bedSpot(this.tier).box], x, y, z, yaw)); }
    if (this.owned.has("jars")) { const b = this.jarsAt, g = this.scene.heightAt(b.x, b.z); put(bench(), b.x, g, b.z, b.yaw, out); this.boxes.push([b.x - 0.9, g, b.z - 0.9, b.x + 0.9, g + 0.95, b.z + 0.9]); }
    if (this.owned.has("rack") && this.rackAt) { const b = this.rackAt, g = this.scene.heightAt(b.x, b.z); put(dryingRack(), b.x, g, b.z, b.yaw, out); this.boxes.push(...placeBoxes([[-0.95, 0, -0.45, 0.95, 1.5, 0.45]], b.x, g, b.z, b.yaw)); }
    if (this.owned.has("smoke") && this.smokeAt) { const b = this.smokeAt, g = this.scene.heightAt(b.x, b.z); put(smokehouse(), b.x, g, b.z, b.yaw, out); this.boxes.push(...placeBoxes([[-0.86, -0.3, -0.76, 0.86, 2.4, 0.76], [0.86, 0, -0.55, 1.3, 0.5, 0.45]], b.x, g, b.z, b.yaw)); }
    if (this.owned.has("barn") && this.barnAt) { const b = this.barnAt, g = this.level(b); put(barnModel(), b.x, g, b.z, b.yaw, out); this.boxes.push(...placeBoxes(BARN_WALLS, b.x, g, b.z, b.yaw)); }
    if (this.compostAt) { const b = this.compostAt, g = this.scene.heightAt(b.x, b.z); put(compostBin(this.owned.has("compost")), b.x, g, b.z, b.yaw, out); this.boxes.push([b.x - 0.65, g, b.z - 0.65, b.x + 0.65, g + 0.8, b.z + 0.65]); }
    if (this.owned.has("cellar")) { const b = this.cellarAt, g = this.scene.heightAt(b.x, b.z); put(cellarHatch(), b.x, g, b.z, b.yaw, out); }
    this.estate?.build(this.owned, out, this.boxes, this.seats);
    this.mesh = new Float32Array(out); this.v++;
  }
  /** how far along a ray (o, unit d, up to len) it first enters one of the walls, or null (the camera, game.ts rayHit) */
  rayHit(o: readonly number[], d: readonly number[], len: number) {
    let best: number | null = null;
    for (const b of this.boxes) {
      let t0 = 0, t1 = len;
      for (let k = 0; k < 3 && t0 <= t1; k++) {
        const lo = b[k]!, hi = b[k + 3]!, ok = o[k]!, dk = d[k]!;
        if (Math.abs(dk) < 1e-9) { if (ok < lo || ok > hi) t0 = Infinity; continue; }
        let a = (lo - ok) / dk, c = (hi - ok) / dk;
        if (a > c) [a, c] = [c, a];
        t0 = Math.max(t0, a); t1 = Math.min(t1, c);
      }
      if (t0 <= t1 && t0 > 0 && (best === null || t0 < best)) best = t0;
    }
    return best;
  }
  /** inside a wall: the wall's top, else null */
  topAt(x: number, y: number, z: number) {
    for (const b of this.boxes) if (x >= b[0] && x <= b[3] && z >= b[2] && z <= b[5] && y >= b[1] && y < b[4]) return b[4];
    return null;
  }
  /** under your own roof (out of the rain and the wind) */
  inside(x: number, z: number) {
    const { hx, hz } = homeShape(this.tier), c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw), dx = x - this.at.x, dz = z - this.at.z;
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return (Math.abs(lx) < hx && Math.abs(lz) < hz) || !!this.estate?.inside(x, z);
  }
  /** the bed in the world: its middle, the mattress's top, which way the head lies (unit x, z), and a spot beside it to stand */
  get bed() {
    const b = bedSpot(this.tier), c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw);
    const W = (lx: number, lz: number) => ({ x: this.at.x + lx * c + lz * s, z: this.at.z - lx * s + lz * c });
    const m = W(b.x, b.z), side = W(b.x + b.head[1] * 0.95, b.z - b.head[0] * 0.95), hx = b.head[0] * c + b.head[1] * s, hz = -b.head[0] * s + b.head[1] * c;
    return { x: m.x, z: m.z, y: this.baseY + b.y + MATTRESS, floor: this.baseY + b.y, head: [hx, hz] as [number, number], side };
  }
  /** the door: where to stand in front of the house */
  get door() {
    const { hz, doorX } = homeShape(this.tier), c = Math.cos(this.at.yaw), s = Math.sin(this.at.yaw), front = hz + 1.2;
    return { x: this.at.x + doorX * c + front * s, z: this.at.z - doorX * s + front * c };
  }
}

/** the crates and the barrel set out round the market stall (its own space): the game's, so they can be carried */
export const STALL_BOXES = [
  { kind: "crate", x: -2.4, z: 0.35, a: Math.PI / 2 }, { kind: "crate", x: -2.4, z: -0.4, a: Math.PI / 2 + 0.1 }, { kind: "crate", x: -2.4, z: 0.35, up: 1, a: Math.PI / 2 - 0.08 },
  { kind: "barrel", x: 2.35, z: 0.2 },
] as const;

/** the market stall on the quay (a scene kind: solid, casts shadows): a counter under a striped awning and a slate
 * of prices (the crates and the barrel beside it are the game's: `STALL_BOXES`); the counter faces local +z */
export function marketStall(): Part[] {
  const t = new Tris(2, true), W = 1.6, D = 0.7;
  const AW = hex("#e9e2d0"), AW2 = hex("#c0452f");
  t.box(-W, 0, -D, W, 0.95, D, K.plankB, K.plank); // the counter
  t.box(-W - 0.05, 0.95, -D - 0.05, W + 0.05, 1.0, D + 0.1, K.plank);
  for (const x of [-W, W]) for (const z of [-D - 0.6, D]) t.box(x - 0.06, 0, z - 0.06, x + 0.06, 2.45, z + 0.06, C.beam);
  for (let i = 0; i < 8; i++) { // the striped awning, sloping out over the front
    const x0 = -W - 0.2 + (i * (2 * W + 0.4)) / 8, x1 = x0 + (2 * W + 0.4) / 8;
    t.quad([x0, 2.55, -D - 0.75], [x1, 2.55, -D - 0.75], [x1, 2.2, D + 0.6], [x0, 2.2, D + 0.6], i % 2 ? AW2 : AW);
    t.quad([x0, 2.55, -D - 0.75], [x0, 2.2, D + 0.6], [x1, 2.2, D + 0.6], [x1, 2.55, -D - 0.75], i % 2 ? AW2 : AW);
  }
  // goods on the counter: fish on ice, tomatoes, jars; a slate
  t.box(-1.4, 1.0, -0.4, -0.5, 1.06, 0.4, hex("#e8f1f2"));
  for (let i = 0; i < 4; i++) t.box(-1.35 + i * 0.22, 1.06, -0.3, -1.2 + i * 0.22, 1.1, 0.3, hex("#8b9aa3"));
  for (let i = 0; i < 9; i++) t.box(-0.3 + (i % 3) * 0.13, 1.0, -0.2 + Math.floor(i / 3) * 0.13, -0.2 + (i % 3) * 0.13, 1.1, -0.1 + Math.floor(i / 3) * 0.13, K.red);
  for (let i = 0; i < 4; i++) t.cylinder("y", 0.5 + i * 0.22, 1.1, 0, 0.07, 0.2, 6, hex("#a9c7c0"), hex("#c9a24a"));
  t.box(1.2, 1.0, -0.1, 1.5, 1.55, -0.06, hex("#2f3436")); t.box(1.18, 1.0, -0.12, 1.52, 1.57, -0.1, K.plankB);
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}
