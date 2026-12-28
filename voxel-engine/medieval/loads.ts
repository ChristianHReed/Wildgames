/**
 * What goes along the roads between the towns: cartloads waiting to be fetched, for a door in one town from somewhere out
 * by another, and the letters between them. Each town's notice board offers its own (game/errands.ts).
 */
import type { Far, Stop } from "../game/errands";
import { E } from "./plan";
import { HOUSES, inHouse } from "./town";
import { HOUSES as MILL, O } from "./millford";
import { within } from "./plan";
import { BARGE, HOUSES as SALT, O as P } from "./saltmouth";
import { JETTY as LANDING } from "./millford";
import { JETTY } from "./town";
import type { Landing } from "./quays";
import { MILLFORD, REALM, SALTMOUTH } from "./terms";

type Load = Omit<Far, "y">;
/** what a load from one town to the other pays, and one up the hill to the castle */
const LONG = 96, HILL = 62, POST = 22, FREIGHT = 124, BOAT = { by: "Bring a boat with room for them", n: 6 };
/** by the board that offers them: Lakeby's (from Millwath), Millwath's and the castle's */
export const LANDS: Record<"lakeside" | "millford" | "castle" | "saltmouth", Load[]> = {
  lakeside: [
    { id: "pots", what: "the last field before Millwath, on the Lakeby road", x: O.x + 4, z: O.z - 50, yaw: 0, item: "Pots in straw", to: ["lakeside/inn", "lakeside/herbs"], pay: LONG },
    { id: "ale", what: "the last field before Millwath, on the Lakeby road", x: O.x + 4, z: O.z - 56, yaw: 0, item: "Millwath ale", to: ["lakeside/inn"], pay: LONG },
    { id: "port-wine", what: "the quay at Saltwick, by the crane", x: P.x + 33, z: P.z + 8, yaw: 0, item: "Foreign wine", to: ["lakeside/inn", "lakeside/herbs"], pay: FREIGHT, ...BOAT },
  ],
  millford: [
    { id: "cloth", what: "the last field west of Lakeby", x: -100, z: -2.6, yaw: E, item: "Cloth bales", to: ["millford/guild", "millford/inn"], pay: LONG },
    { id: "burners", what: "the charcoal burners' clearing, half way to Lakeby", x: -580, z: 143, yaw: -0.65, item: "Charcoal", to: ["millford/brewery", "millford/potter", "millford/chandler"], pay: 58 },
    { id: "barge", what: "the river landing, below the town", x: O.x + 50, z: O.z + 52, yaw: 0, item: "Sea salt", to: ["millford/butcher", "millford/tanner"] },
    { id: "herring", what: "the quay at Saltwick, by the crane", x: P.x + 33, z: P.z + 8, yaw: 0, item: "Salted herring", to: ["millford/inn", "millford/butcher"], pay: FREIGHT - 20, ...BOAT },
  ],
  saltmouth: [
    { id: "timber", what: "the shore by Lakeby's dock", x: 5, z: 46.6, yaw: 0, item: "Ship's timber", to: ["saltmouth/cooper"], pay: FREIGHT, ...BOAT },
    { id: "beer", what: "the river landing below Millwath", x: O.x + 50, z: O.z + 58, yaw: 0, item: "Millwath ale", to: ["saltmouth/inn", "saltmouth/guild"], pay: FREIGHT - 20, ...BOAT },
    { id: "hemp", what: "the last bend of the Millwath road, up on the hill", x: -1154, z: 1486, yaw: 0, item: "Hemp bales", to: ["saltmouth/sailmaker"], pay: 58 },
    { id: "faggots", what: "the wood on the Millwath road, over the river", x: -1026, z: 1098, yaw: 0, item: "Firewood", to: ["saltmouth/salter", "saltmouth/inn"], pay: 78 },
  ],
  castle: [
    { id: "flour", what: "the mill yard in Millwath", x: O.x + 64, z: O.z + 36, yaw: 0, item: "Flour sacks", to: ["aldermere/kitchen"], pay: HILL },
    { id: "wine", what: "the river landing below Millwath", x: O.x + 50, z: O.z + 46, yaw: 0, item: "Wine for the lord", to: ["aldermere/kitchen", "aldermere/keep"], pay: HILL + 6 },
    { id: "iron", what: "the charcoal burners' clearing, half way to Lakeby", x: -583.6, z: 147.6, yaw: -0.65, item: "Bar iron", to: ["aldermere/armoury"], pay: HILL + 14 },
  ],
};
type H = (x: number, z: number) => number;
/** the doors in the other town a letter goes to from this one's board */
export const millfordPost = (h: H): Stop[] => MILL.filter((o) => o.room !== "mill").map((o) => { const [x, z] = within(o, 0, o.hz + (o.roof === "turf" ? 2.3 : 1.2)); return { id: `millford/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: `${o.who} in Millwath`, what: o.what, x, y: h(x, z), z, post: POST }; });
export const lakesidePost = (h: H): Stop[] => HOUSES.map((o) => { const [x, z] = inHouse(o, 0, o.hz + (o.roof === "turf" ? 2.3 : 1.2)); return { id: `lakeside/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: `${o.who} in Lakeby`, what: o.what, x, y: h(x, z), z, post: POST }; });
export const saltmouthPost = (h: H): Stop[] => SALT.map((o) => { const [x, z] = within(o, 0, o.hz + (o.roof === "turf" ? 2.3 : 1.2)); return { id: `saltmouth/${o.room === "home" ? o.who.toLowerCase() : o.room}`, who: `${o.who} in Saltwick`, what: o.what, x, y: h(x, z), z, post: POST + 12 }; });
/** where the river barge calls (quays.ts), from the lake down to the sea */
export const landings = (h: H): Landing[] => { const [mx, mz] = within(LANDING, 0, 1.5); return [{ isle: REALM, x: JETTY.x, y: 0.62, z: JETTY.z + 3, yaw: Math.PI }, { isle: MILLFORD, x: mx, y: 0.62, z: mz, yaw: LANDING.yaw + Math.PI }, { isle: SALTMOUTH, ...BARGE, y: h(BARGE.x, BARGE.z) }]; };
