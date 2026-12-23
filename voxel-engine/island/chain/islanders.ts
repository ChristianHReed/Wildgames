/**
 * Who lives where, and what they are doing: each island's islanders (folk.ts jobs) and animals (pens).
 *
 *  - Home isle: your own hens scratching round the house.
 *  - Gull Skerry: two men fishing off the jetty ends, an old woman mending nets on the quay, a lad carrying the
 *    catch up to the houses in baskets, a woman hanging fish on the racks; goats on the ridge.
 *  - Carthage town: porters carrying crates along the trade quays, men fishing off the quay edge, a farmer
 *    scything the west wheat. Pinewood Hill: mushroom pickers and a goatherd. Windmill Ridge: a harvester, the
 *    miller's men with sacks, sheep on the cliffs. White Bay: olive pickers, a net mender and fishers, hens.
 *  - Highfield: a man scything the standing wheat, two hoeing and weeding the vegetable ground, a shepherd with
 *    his flock (and a second flock in the north pasture), hens in the yard, a woman drawing water at the well and
 *    carrying it home in a jar, a man taking sacks of grain from the barn to the windmill, and a porter who carries
 *    crates all the way down the cliff stair to the quay and comes back up with a sack.
 *  - Vinara: grape pickers working along the terraces and carrying full baskets down to the vat, a man treading
 *    grapes in it, a cooper rolling (carrying) barrels from the winery out to the pier's end, goats in the olives.
 */
import { Folk, type Job, type Pen, type P, type Step } from "./folk";
import { SKERRY_SPOTS } from "./skerry";
import { HIGHFIELD_SPOTS } from "./highfield";
import { VINARA_SPOTS } from "./vinara";
import { ISLAND_LAYOUT, FIELDS, MILLS, CAMPS, BUILDINGS, BEACHES } from "../island-scene";
import type { IsleId } from "./chart";
import { peopleOf } from "./wardrobe";
import { customerJobs } from "../../game/customers";
import { SKERRY_LAYOUT } from "./skerry";
import { HIGHFIELD_LAYOUT } from "./highfield";
import { VINARA_LAYOUT } from "./vinara";

import type { Layout } from "../../game/layout";

type H = (x: number, z: number) => number;
const back = (pts: P[]) => [...pts].reverse();
const mid = (r: { x0: number; z0: number; x1: number; z1: number }): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];

/** the market's three regulars (game/customers.ts), where the island has room for them round the stall */
const regulars = (isle: string, L: Pick<Layout, "market" | "regulars">): Job[] => (L.market && L.regulars ? customerJobs(isle, L.regulars, L.market) : []);

/** the uninhabited islets (their animals: wildlife.ts) */
const nobody = (h: H) => new Folk(h, []);

function home(h: H) {
  return new Folk(h, [], [{ kind: "hen", n: 5, x0: 2, z0: -4, x1: 9, z1: 0 }]);
}

function skerry(h: H) {
  const LOOKS = peopleOf("skerry");
  const S = SKERRY_SPOTS, jobs: Job[] = [];
  S.jettyEnd.forEach(([x, y, z, yaw], i) => jobs.push({ look: i ? LOOKS.fisherB : LOOKS.fisher, steps: [{ go: [[x, y + 0.02, z]], act: "fish", secs: 80 + i * 20, face: yaw }, { go: [[x - Math.sin(yaw) * 1.5, y + 0.02, z - Math.cos(yaw) * 1.5]], act: "stand", secs: 6, face: yaw + Math.PI }] }));
  const [nx, nz] = S.nets[1]!;
  jobs.push({ look: LOOKS.old, steps: [{ go: [[nx + 0.2, nz + 1.4]], act: "mend", secs: 60, face: [nx, nz] }, { act: "stand", secs: 5 }] });
  const j0 = S.jettyEnd[0]!, door = S.houseDoor[1]!, q = S.quay(-62, 2);
  jobs.push({ look: LOOKS.porter, steps: [
    { go: [[q[0], q[2]], [j0[0], j0[1] + 0.02, j0[2]]], act: "stand", secs: 4 },
    { go: [[q[0], q[2]], S.quay(-63.5, 6).filter((_, i) => i !== 1) as P, [door[0], door[2]]], carry: "fish", act: "stand", secs: 3 },
  ] });
  const [rx, rz] = S.racks[1]!, d2 = S.houseDoor[3]!;
  jobs.push({ look: LOOKS.wife, steps: [{ go: [[rx + 0.6, rz + 0.9]], act: "pick", secs: 25, face: [rx, rz] }, { go: [[d2[0], d2[2]]], carry: "basket", act: "talk", secs: 8 }, { go: [[rx + 0.6, rz + 0.9]], act: "pick", secs: 20, face: [rx, rz] }] });
  jobs.push(...regulars("skerry", SKERRY_LAYOUT));
  return new Folk(h, jobs, [{ kind: "goat", n: 5, x0: 4, z0: -22, x1: 22, z1: -6 }]);
}

function porto(h: H) {
  const LOOKS = peopleOf("porto");
  const L = ISLAND_LAYOUT, x = L.trade.x0 - 3.5, jobs: Job[] = [];
  for (let k = 0; k < 3; k++) {
    const z0 = L.trade.z0 + 12 + k * 14, z1 = z0 + 22;
    jobs.push({ look: [LOOKS.porter, LOOKS.farmerB, LOOKS.fisherB][k]!, start: k % 2, steps: [{ go: [[x - k * 2, z0], [x - k * 2, z1]], carry: "crate", act: "stand", secs: 3 }, { go: [[x - k * 2, z0]], act: "talk", secs: 4 + k }] });
  }
  for (const [i, z] of [[0, L.trade.z0 + 20], [1, L.trade.z0 + 46]] as const) jobs.push({ look: i ? LOOKS.fisher : LOOKS.fisherB, steps: [{ go: [[L.trade.x0 - 0.4, z]], act: "fish", secs: 120, face: Math.PI / 2 }] });
  jobs.push(harvester(FIELDS[1]!), ...regulars("porto", ISLAND_LAYOUT));
  return new Folk(h, jobs);
}
/** a farmer working along the near edge of a wheat field */
function harvester(W: { x0: number; z0: number }): Job {
  return { look: peopleOf("porto").farmer, steps: [{ go: [[W.x0 + 1, W.z0 + 1.5]], act: "scythe", secs: 10, face: Math.PI / 2 }, { go: [[W.x0 + 4, W.z0 + 1.5]], act: "scythe", secs: 10, face: Math.PI / 2 }, { go: [[W.x0 + 7, W.z0 + 1.5]], act: "scythe", secs: 10, face: Math.PI / 2 }, { go: [[W.x0 + 1, W.z0 - 1]], act: "stand", secs: 6 }] };
}
/** the island's farmhouses and hamlet in a part of it */
const housesIn = (x0: number, z0: number, x1: number, z1: number) => BUILDINGS.filter((b) => b.x >= x0 && b.x <= x1 && b.z >= z0 && b.z <= z1);
/** a point `d` metres in front of a house's door side, `side` along it */
const before = (b: { x: number; z: number; yaw: number }, d: number, side = 0): [number, number] => [b.x + Math.sin(b.yaw) * d + Math.cos(b.yaw) * side, b.z + Math.cos(b.yaw) * d - Math.sin(b.yaw) * side];

function portoWood(h: H) {
  const LOOKS = peopleOf("porto");
  const [cx, cz] = mid(CAMPS.wood), jobs: Job[] = [];
  for (const [k, look] of [[0, LOOKS.wife], [1, LOOKS.girl]] as const) {
    const st: Step[] = [];
    for (let i = 0; i < 4; i++) { const a = k * 2.4 + i * 0.7; st.push({ go: [[cx + Math.cos(a) * 8, cz + Math.sin(a) * 8]], act: "weed", secs: 9 }); }
    st.push({ go: [[cx + 2.8 - k, cz + 3.4]], carry: "basket", act: "talk", secs: 8, face: [cx, cz] });
    jobs.push({ look, steps: st, start: k * 2 });
  }
  const farm = housesIn(-112, -112, 0, -40)[0];
  const pens: Pen[] = [];
  if (farm) {
    const [fx, fz] = before(farm, 9);
    pens.push({ kind: "goat", n: 7, x0: fx - 8, z0: fz - 3, x1: fx + 8, z1: fz + 7 });
    jobs.push({ look: LOOKS.shepherd, steps: [{ go: [[fx - 5, fz + 2]], hold: "crook", act: "lean", secs: 16, face: [fx, fz + 3] }, { go: [[fx + 5, fz]], hold: "crook", act: "lean", secs: 12, face: [fx, fz + 3] }] });
  }
  return new Folk(h, jobs, pens);
}

function portoRidge(h: H) {
  const LOOKS = peopleOf("porto");
  const jobs: Job[] = [harvester(FIELDS[0]!)], W = FIELDS[0]!, m = MILLS[2]!, m2 = MILLS[0]!;
  // sacks from the field's edge down to the mills
  jobs.push({ look: LOOKS.porter, steps: [{ go: [[W.x0 + 4, W.z1 + 1.6]], act: "stand", secs: 4 }, { go: [[41, -42], [m.x + 3.2, m.z + 1]], carry: "sack", act: "stand", secs: 5 }, { go: [[41, -42], [W.x0 + 4, W.z1 + 1.6]], act: "talk", secs: 4 }] });
  jobs.push({ look: LOOKS.old, steps: [{ go: [[m2.x - 3.4, m2.z + 1.5]], act: "talk", secs: 20 }, { go: [[m2.x - 3.4, m2.z - 1.5]], act: "stand", secs: 12 }] });
  const [cx, cz] = mid(CAMPS.ridge);
  jobs.push({ look: LOOKS.shepherd, steps: [{ go: [[cx + 5, cz - 3]], hold: "crook", act: "lean", secs: 18, face: [cx + 12, cz - 8] }, { go: [[cx + 14, cz - 1]], hold: "crook", act: "lean", secs: 14, face: [cx + 12, cz - 8] }] });
  return new Folk(h, jobs, [{ kind: "sheep", n: 10, x0: cx + 5, z0: cz - 14, x1: cx + 20, z1: cz - 4 }]);
}

function portoBay(h: H) {
  const LOOKS = peopleOf("porto");
  const jobs: Job[] = [], homes = housesIn(50, -30, 112, 36), b = BEACHES.bay;
  const out = [Math.cos(b.yaw), -Math.sin(b.yaw)] as const; // (toward the sea)
  jobs.push({ look: LOOKS.fisher, steps: [{ go: [[b.x + out[0] * 0.8 - out[1] * 5, b.z + out[1] * 0.8 + out[0] * 5]], act: "fish", secs: 90, face: Math.atan2(out[0], out[1]) }] });
  homes.slice(0, 4).forEach((o, i) => {
    const [x, z] = before(o, 5.2, 1.6), [x2, z2] = before(o, 8.5, -2);
    if (i === 0) jobs.push({ look: LOOKS.old, steps: [{ go: [[x, z]], act: "mend", secs: 60, face: [x2, z2] }, { act: "stand", secs: 5 }] });
    else if (i === 1) jobs.push({ look: LOOKS.fisherB, steps: [{ go: [[x, z]], act: "talk", secs: 9 }, { go: [[x2, z2]], carry: "fish", act: "stand", secs: 5 }] });
    else if (i === 2) jobs.push({ look: LOOKS.wife, steps: [{ go: [[x2, z2]], act: "pick", secs: 20 }, { go: [[x, z]], carry: "basket", act: "talk", secs: 8 }] });
    else jobs.push({ look: LOOKS.girl, steps: [{ go: [[x, z]], carry: "jar", act: "stand", secs: 8 }, { go: [[x2, z2]], act: "stand", secs: 10 }] });
  });
  const hen = homes[2];
  const [hx0, hz0] = hen ? before(hen, 7) : mid(CAMPS.bay);
  return new Folk(h, jobs, [{ kind: "hen", n: 6, x0: hx0 - 3, z0: hz0 - 3, x1: hx0 + 3, z1: hz0 + 3 }]);
}

function highfield(h: H) {
  const LOOKS = peopleOf("highfield");
  const S = HIGHFIELD_SPOTS, jobs: Job[] = [], T = S.top;
  // the harvester works across the standing wheat, row by row
  const W = S.wheat[0]!, sc: Step[] = [];
  for (let z = W.z0 + 1.5; z < W.z1 - 1; z += 3) for (let x = W.x0 + 1; x < W.x1 - 1; x += 3) sc.push({ go: [[x, z]], act: "scythe", secs: 6, face: Math.PI / 2 });
  sc.push({ go: [[W.x0 - 1.5, W.z1 + 1]], act: "lean", secs: 8, hold: "scythe" });
  jobs.push({ look: LOOKS.farmer, steps: sc });
  // two in the vegetable ground: hoeing along the rows, weeding on their knees
  const V = S.veg;
  for (const k of [0, 1]) {
    const z = V.z0 + 2 + k * 6, st: Step[] = [];
    for (let x = V.x0 + 2; x < V.x1 - 2; x += 4) st.push({ go: [[x, z]], act: k ? "weed" : "hoe", secs: 9, face: Math.PI / 2 });
    st.push({ go: [[V.x1 + 1, z + 1]], act: "stand", secs: 5 });
    jobs.push({ look: k ? LOOKS.wife : LOOKS.farmerB, steps: st, start: k * 2 });
  }
  // the shepherd walks round the flock and leans on his crook
  const P0 = S.pastures[0]!, [px, pz] = mid(P0);
  jobs.push({ look: LOOKS.shepherd, steps: [{ go: [[px - 6, pz + 4], [px - 9, pz - 4]], hold: "crook", act: "lean", secs: 14, face: [px, pz] }, { go: [[px + 6, pz - 7], [px + 10, pz + 3]], hold: "crook", act: "lean", secs: 12, face: [px, pz] }] });
  // water from the well, carried home on the head
  const wl = S.well, hs = S.house;
  jobs.push({ look: LOOKS.girl, steps: [{ go: [[wl.x + 1.2, wl.z + 0.2]], act: "draw", secs: 8, face: [wl.x, wl.z] }, { go: [[hs.x + 1, hs.z + 3.6]], carry: "jar", act: "stand", secs: 6 }] });
  // grain from the barn to the windmill
  const b = S.barn, m = S.mill;
  jobs.push({ look: LOOKS.porter, steps: [{ go: [[b.x - 5, b.z + 3]], act: "stand", secs: 4 }, { go: [[4, 24], [-12, 30], [m.x + 3, m.z - 1]], carry: "sack", act: "stand", secs: 5 }, { go: [[-12, 30], [4, 24], [b.x - 5, b.z + 3]], act: "talk", secs: 4 }] });
  // the long way down: crates from the barn to the quay, a sack back up the stair
  const down = S.stair.walk(1.2).map((p) => [p.x, p.y, p.z] as P), top: P[] = [[b.x - 5, b.z + 4], [8, 12], [2, 16], [4, 24], [6, 30], [7.5, 35.4]];
  const quay: P[] = [[S.market[0] - 1.5, S.quayY, S.market[1] - 0.5]];
  jobs.push({ look: LOOKS.farmerB, steps: [
    { go: [...top, ...back(down), [-9, S.quayY, 56.2], ...quay], carry: "crate", act: "talk", secs: 8, pace: 1.0 },
    { go: [[-9, S.quayY, 56.2], ...down, ...back(top)], carry: "sack", act: "stand", secs: 6, pace: 0.85 },
  ] });
  void T;
  jobs.push(...regulars("highfield", HIGHFIELD_LAYOUT));
  const pens: Pen[] = [
    { kind: "sheep", n: 14, x0: P0.x0 + 1, z0: P0.z0 + 1, x1: P0.x1 - 1, z1: P0.z1 - 1 },
    { kind: "sheep", n: 10, x0: S.pastures[1]!.x0 + 1, z0: S.pastures[1]!.z0 + 1, x1: S.pastures[1]!.x1 - 1, z1: S.pastures[1]!.z1 - 1 },
    { kind: "hen", n: 7, x0: b.x - 6, z0: b.z + 7, x1: b.x + 2, z1: b.z + 12 },
  ];
  return new Folk(h, jobs, pens);
}

function vinara(h: H) {
  const LOOKS = peopleOf("vinara");
  const S = VINARA_SPOTS, rows = S.rows(), jobs: Job[] = [], vat = S.vat;
  // pickers: along a few rows near each other on the south slope, then down to the vat with a full basket
  const south = rows.filter((r) => r.z > 4).sort((a, b) => a.x - b.x);
  for (let k = 0; k < 3 && south.length; k++) {
    const pick = south.slice(Math.floor((k * south.length) / 3), Math.floor((k * south.length) / 3) + 3), st: Step[] = [];
    for (const r of pick) {
      const ax = Math.cos(r.yaw), az = -Math.sin(r.yaw), nx = -az, nz = ax; // along the row, and across it
      for (const s of [-1.2, 0.4]) st.push({ go: [[r.x + ax * s + nx * 0.55, r.y, r.z + az * s + nz * 0.55]], act: "pick", secs: 9, face: [r.x + ax * s, r.z + az * s] });
    }
    st.push({ go: [[vat.x - 2, vat.z + 1.5]], carry: "grapes", act: "stand", secs: 4 });
    jobs.push({ look: [LOOKS.vintner, LOOKS.wife, LOOKS.girl][k]!, steps: st, start: k });
  }
  jobs.push({ look: LOOKS.farmerB, steps: [{ go: [[vat.x, 1.95, vat.z]], act: "tread", secs: 40 }, { go: [[vat.x - 1.6, vat.z - 1.6]], act: "stand", secs: 6 }] });
  const w = S.winery, p = S.pier;
  jobs.push({ look: LOOKS.porter, steps: [{ go: [[w.x - 7.6, w.z - 2], [50, 3], [p.x, 0.55, p.z], [p.x + p.len - 2, 0.55, p.z - 0.6]], carry: "barrel", act: "stand", secs: 4, pace: 0.9 }, { go: [[p.x, 0.55, p.z], [50, 3], [w.x - 7.6, w.z - 2]], act: "talk", secs: 5 }] });
  jobs.push({ look: LOOKS.old, steps: [{ go: [[S.villa.x - 1, S.villa.z + 4]], act: "talk", secs: 20 }, { go: [[S.villa.x + 3, S.villa.z + 5]], act: "stand", secs: 15 }] });
  jobs.push(...regulars("vinara", VINARA_LAYOUT));
  const g = S.grove;
  return new Folk(h, jobs, [{ kind: "goat", n: 8, x0: g.x - g.r * 0.7, z0: g.z - g.r * 0.7, x1: g.x + g.r * 0.7, z1: g.z + g.r * 0.7 }]);
}

export const ISLANDERS: Record<IsleId, (h: H) => Folk> = { home, skerry, porto, "porto-wood": portoWood, "porto-ridge": portoRidge, "porto-bay": portoBay, highfield, vinara, cay: nobody, wreck: nobody, ember: nobody, seals: nobody };
