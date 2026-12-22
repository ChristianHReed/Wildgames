/**
 * Who lives where, and what they are doing: each island's islanders (folk.ts jobs) and animals (pens).
 *
 *  - Home isle: your own hens scratching round the house.
 *  - Gull Skerry: two men fishing off the jetty ends, an old woman mending nets on the quay, a lad carrying the
 *    catch up to the houses in baskets, a woman hanging fish on the racks; goats on the ridge.
 *  - Carthage town: porters carrying crates along the trade quays, men fishing off the quay edge, a farmer
 *    scything the wheat.
 *  - Highfield: a man scything the standing wheat, two hoeing and weeding the vegetable ground, a shepherd with
 *    his flock (and a second flock in the north pasture), hens in the yard, a woman drawing water at the well and
 *    carrying it home in a jar, a man taking sacks of grain from the barn to the windmill, and a porter who carries
 *    crates all the way down the cliff stair to the quay and comes back up with a sack.
 *  - Vinara: grape pickers working along the terraces and carrying full baskets down to the vat, a man treading
 *    grapes in it, a cooper rolling (carrying) barrels from the winery out to the pier's end, goats in the olives.
 */
import { Folk, LOOKS, type Job, type Pen, type P, type Step } from "./folk";
import { SKERRY_SPOTS } from "./skerry";
import { HIGHFIELD_SPOTS } from "./highfield";
import { VINARA_SPOTS } from "./vinara";
import { ISLAND_LAYOUT } from "../island-scene";
import type { IsleId } from "./chart";

type H = (x: number, z: number) => number;
const back = (pts: P[]) => [...pts].reverse();
const mid = (r: { x0: number; z0: number; x1: number; z1: number }): [number, number] => [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2];

function home(h: H) {
  return new Folk(h, [], [{ kind: "hen", n: 5, x0: 2, z0: -4, x1: 9, z1: 0 }]);
}

function skerry(h: H) {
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
  return new Folk(h, jobs, [{ kind: "goat", n: 5, x0: 4, z0: -22, x1: 22, z1: -6 }]);
}

function porto(h: H) {
  const L = ISLAND_LAYOUT, x = L.trade.x0 - 3.5, jobs: Job[] = [];
  for (let k = 0; k < 3; k++) {
    const z0 = L.trade.z0 + 12 + k * 14, z1 = z0 + 22;
    jobs.push({ look: [LOOKS.porter, LOOKS.farmerB, LOOKS.fisherB][k]!, start: k % 2, steps: [{ go: [[x - k * 2, z0], [x - k * 2, z1]], carry: "crate", act: "stand", secs: 3 }, { go: [[x - k * 2, z0]], act: "talk", secs: 4 + k }] });
  }
  for (const [i, z] of [[0, L.trade.z0 + 20], [1, L.trade.z0 + 46]] as const) jobs.push({ look: i ? LOOKS.fisher : LOOKS.fisherB, steps: [{ go: [[L.trade.x0 - 0.4, z]], act: "fish", secs: 120, face: Math.PI / 2 }] });
  const W = L.wheat[0]!;
  jobs.push({ look: LOOKS.farmer, steps: [{ go: [[W.x0 + 1, W.z0 + 1.5]], act: "scythe", secs: 10, face: Math.PI / 2 }, { go: [[W.x0 + 4, W.z0 + 1.5]], act: "scythe", secs: 10, face: Math.PI / 2 }, { go: [[W.x0 + 7, W.z0 + 1.5]], act: "scythe", secs: 10, face: Math.PI / 2 }, { go: [[W.x0 + 1, W.z0 - 1]], act: "stand", secs: 6 }] });
  return new Folk(h, jobs);
}

function highfield(h: H) {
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
  const pens: Pen[] = [
    { kind: "sheep", n: 14, x0: P0.x0 + 1, z0: P0.z0 + 1, x1: P0.x1 - 1, z1: P0.z1 - 1 },
    { kind: "sheep", n: 10, x0: S.pastures[1]!.x0 + 1, z0: S.pastures[1]!.z0 + 1, x1: S.pastures[1]!.x1 - 1, z1: S.pastures[1]!.z1 - 1 },
    { kind: "hen", n: 7, x0: b.x - 6, z0: b.z + 7, x1: b.x + 2, z1: b.z + 12 },
  ];
  return new Folk(h, jobs, pens);
}

function vinara(h: H) {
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
  const g = S.grove;
  return new Folk(h, jobs, [{ kind: "goat", n: 8, x0: g.x - g.r * 0.7, z0: g.z - g.r * 0.7, x1: g.x + g.r * 0.7, z1: g.z + g.r * 0.7 }]);
}

export const ISLANDERS: Record<IsleId, (h: H) => Folk> = { home, skerry, porto, highfield, vinara };
