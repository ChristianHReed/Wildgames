/**
 * What goes along the roads between the towns: cartloads waiting to be fetched, for a door in one town from somewhere out
 * by another, and the letters between them. Each town's notice board offers its own (game/errands.ts).
 */
import type { Far, Stop } from "../game/errands";
import { E } from "./plan";
import { HOUSES, inHouse } from "./town";
import { HOUSES as MILL, O } from "./millford";
import { within } from "./plan";

type Load = Omit<Far, "y">;
/** what a load from one town to the other pays, and one up the hill to the castle */
const LONG = 96, HILL = 62, POST = 22;
/** by the board that offers them: Lakeside's (from Millford), Millford's and the castle's */
export const LANDS: Record<"lakeside" | "millford" | "castle", Load[]> = {
  lakeside: [
    { id: "pots", what: "the last field before Millford, on the Lakeside road", x: O.x + 4, z: O.z - 50, yaw: 0, item: "Pots in straw", to: ["lakeside/inn", "lakeside/herbs"], pay: LONG },
    { id: "ale", what: "the last field before Millford, on the Lakeside road", x: O.x + 4, z: O.z - 56, yaw: 0, item: "Millford ale", to: ["lakeside/inn"], pay: LONG },
  ],
  millford: [
    { id: "cloth", what: "the last field west of Lakeside", x: -100, z: -2.6, yaw: E, item: "Cloth bales", to: ["millford/guild", "millford/inn"], pay: LONG },
    { id: "burners", what: "the charcoal burners' clearing, half way to Lakeside", x: -580, z: 143, yaw: -0.65, item: "Charcoal", to: ["millford/brewery", "millford/potter", "millford/chandler"], pay: 58 },
    { id: "barge", what: "the river landing, below the town", x: O.x + 50, z: O.z + 52, yaw: 0, item: "Sea salt", to: ["millford/butcher", "millford/tanner"] },
  ],
  castle: [
    { id: "flour", what: "the mill yard in Millford", x: O.x + 64, z: O.z + 36, yaw: 0, item: "Flour sacks", to: ["aldermere/kitchen"], pay: HILL },
    { id: "wine", what: "the river landing below Millford", x: O.x + 50, z: O.z + 46, yaw: 0, item: "Wine for the lord", to: ["aldermere/kitchen", "aldermere/keep"], pay: HILL + 6 },
    { id: "iron", what: "the charcoal burners' clearing, half way to Lakeside", x: -583.6, z: 147.6, yaw: -0.65, item: "Bar iron", to: ["aldermere/armoury"], pay: HILL + 14 },
  ],
};
type H = (x: number, z: number) => number;
/** the doors in the other town a letter goes to from this one's board */
export const millfordPost = (h: H): Stop[] => MILL.filter((o) => o.room !== "mill").map((o) => { const [x, z] = within(o, 0, o.hz + 1.2); return { id: `millford/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: `${o.who} in Millford`, what: o.what, x, y: h(x, z), z, post: POST }; });
export const lakesidePost = (h: H): Stop[] => HOUSES.map((o) => { const [x, z] = inHouse(o, 0, o.hz + 1.2); return { id: `lakeside/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: `${o.who} in Lakeside`, what: o.what, x, y: h(x, z), z, post: POST }; });
