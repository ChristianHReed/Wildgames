/** Lakeside's people and animals, going about their day (island/chain/folk.ts draws and moves them). */
import { Folk, LOOKS, islander, type Job } from "../island/chain/folk";
import { hex } from "../farm/farm-scene";
import { BOOTH, PEDLAR, SPOTS, houseOf, inHouse } from "./town";
import type { Room } from "./rooms";
import { customerJobs } from "../game/customers";
import { MILLFORD_PENS } from "./millford-life";
import type { Layout } from "../game/layout";

type H = (x: number, z: number) => number;
/** a watchman in the town's red */
const WATCH = islander({ sex: "m", age: "young", outfit: 1, hatKind: "cap", top: hex("#a93a2e"), legs: hex("#3b3a42"), beard: 4, hair: 1, hairColour: 1 });
const GOODWIFE = islander({ sex: "f", age: "young", outfit: 2, hatKind: "scarf", top: hex("#3a5f8a"), legs: hex("#5a4a3a"), hair: 6, hairColour: 1, blush: true });

export function townsfolk(h: H, market: Pick<Layout, "market" | "regulars">) {
  const S = SPOTS, W = S.wheat, jobs: Job[] = [];
  // water from the well, home to a house on the south road
  jobs.push({ look: LOOKS.girl, steps: [{ go: [[S.well[0] + 1.3, S.well[1] + 0.2]], act: "draw", secs: 9, face: S.well }, { go: [[-3.4, 9], [-3.8, 24], [-6, 29]], carry: "jar", act: "stand", secs: 6 }, { go: [[-3.8, 24], [-3.4, 9]], act: "stand", secs: 1 }] });
  // the porter: from the jetty up to the hall with a basket of fish, and back
  jobs.push({ look: LOOKS.porter, steps: [{ go: [[-7, 38], S.shore], act: "talk", secs: 6 }, { go: [[-7, 38], [-3, 24], [-2, 10], S.hall], carry: "fish", act: "stand", secs: 5 }, { go: [[-2, 10], [-3, 24]], act: "stand", secs: 1 }] });
  jobs.push({ look: LOOKS.fisher, steps: [{ go: [S.jettyEnd], act: "fish", secs: 90, face: 0 }, { go: [[S.jettyEnd[0], S.jettyEnd[1], S.jettyEnd[2] - 6]], act: "stand", secs: 6 }] });
  // the harvester goes along the standing wheat's edge
  jobs.push({ look: LOOKS.farmer, steps: [0, 1, 2, 3].map((k) => ({ go: [[W.x0 + 2 + k * 3.6, W.z0 - 0.9] as [number, number]], act: "scythe" as const, secs: 9, face: 0 })) });
  jobs.push({ look: LOOKS.farmerB, steps: [{ go: [[-104, -20]], act: "hoe", secs: 10, face: 1.57 }, { go: [[-98, -20]], act: "hoe", secs: 10, face: 1.57 }, { go: [[-92, -20]], act: "hoe", secs: 10, face: 1.57 }] });
  // two talking by the stalls, one outside the inn, the watchman on his round
  jobs.push({ look: GOODWIFE, steps: [{ go: [[-3.6, 4.6]], act: "talk", secs: 26, face: [-2.4, 4.6] }, { go: [[-5, 5.2]], act: "stand", secs: 7, face: 0 }] });
  jobs.push({ look: LOOKS.old, steps: [{ go: [[-2.4, 4.6]], act: "talk", secs: 33, face: [-3.6, 4.6] }] });
  jobs.push({ look: LOOKS.vintner, steps: [{ go: [[S.inn[0] - 1, S.inn[1] + 2.4]], act: "stand", secs: 24, face: -1.57 }, { go: [[S.inn[0] - 1.4, S.inn[1] - 1]], act: "talk", secs: 9, face: -1.57 }] });
  jobs.push({ look: WATCH, name: "The watchman", steps: [{ go: [S.tower], act: "stand", secs: 30, face: 0 }, { go: [[34, -14], [32, 0], [14, 0]], act: "stand", secs: 12, face: -1.57 }, { go: [[32, 0], [34, -14]], act: "stand", secs: 1 }] });
  // the trades' people at work in their houses, and the pedlar by his wagon
  const within = (room: Room, look: Job["look"], act: "stand" | "hoe" | "talk", lx: number, lz: number, face: number) => {
    const o = houseOf(room), [x, z] = inHouse(o, lx, lz), y = h(o.x, o.z) + 0.2;
    jobs.push({ look, name: o.who, steps: [{ go: [[x, y, z]], act, secs: 1e6, face: o.yaw + face }] });
  };
  const left = (room: Room) => -(houseOf(room).hx - 0.41);
  within("smithy", LOOKS.porter, "stand", left("smithy") + 1.2, 1.0, 0.5);
  within("bakery", GOODWIFE, "stand", left("bakery") + 2.2, 1.3, 0.3);
  within("inn", LOOKS.vintner, "stand", left("inn") + 0.98, 0.4, Math.PI / 2);
  within("weaver", LOOKS.wife, "stand", left("weaver") + 1.15, 0.5, 0.4);
  within("carpenter", LOOKS.farmerB, "stand", left("carpenter") + 1.15, 0.5, 0.4);
  within("herbs", LOOKS.old, "stand", left("herbs") + 0.8, 0.6, 0.6);
  jobs.push({ look: LOOKS.farmer, name: "Tybalt", steps: [{ go: [[PEDLAR[0], PEDLAR[1] + 1.7]], act: "stand", secs: 40, face: 0 }, { go: [[PEDLAR[0] + 1.2, PEDLAR[1] + 1.7]], act: "stand", secs: 15, face: 0 }] });
  jobs.push(...customerJobs("realm", market.regulars!, market.market!)); // (the regulars by the market)
  jobs.push({ look: islander({ sex: "f", age: "old", outfit: 1, hatKind: "cap", top: hex("#2f3f5a"), legs: hex("#3a3633"), hair: 6, hairColour: 6, skin: 1 }), name: "The harbourmaster", steps: [{ go: [inHouse(BOOTH, 0, -0.2)], act: "stand", secs: 1e6, face: BOOTH.yaw }] });
  const P = S.pasture;
  jobs.push({ look: LOOKS.shepherd, steps: [{ go: [[P.x0 + 5, P.z0 + 4]], hold: "crook", act: "lean", secs: 20, face: [P.x1, P.z1] }, { go: [[P.x1 - 5, P.z1 - 5]], hold: "crook", act: "lean", secs: 18, face: [P.x0, P.z0] }] });
  return new Folk(h, jobs, [
    { kind: "sheep", n: 11, x0: P.x0 + 1, z0: P.z0 + 1, x1: P.x1 - 1, z1: P.z1 - 1 },
    { kind: "hen", n: 5, x0: S.home[0] - 1, z0: S.home[1] - 3, x1: S.home[0] + 5, z1: S.home[1] + 1 },
    { kind: "hen", n: 4, x0: 11, z0: 19, x1: 17, z1: 24 },
    ...MILLFORD_PENS, // (the game knows one flock, so every town's animals are in it)
  ]);
}
