/**
 * A festival's fair on its island (game/festivals.ts says which, when): put up for the day round the island's
 * gathering place (Layout.fair: the fountain in Carthage town, the quay at Gull Skerry, the green on Vinara).
 *
 *  - a ring of poles with bunting strung between them, paper lanterns hanging off it (they glow at dusk)
 *  - a long table of food, a stall with the festival's own things for sale, a judge's table for a contest
 *  - by day the islanders stand about in twos and threes talking; in the evening a fiddler strikes up, eight of them
 *    dance in a ring round the middle and a few more stand by clapping
 *
 * The stall keeper and the judge can be talked to (talk.ts stallTalk, judgeTalk); so can everyone else.
 */
import { glow as litColour } from "../../farm/fittings";
import type { Extra, ExtraCtx } from "../../game/layout";
import type { TalkInteraction, Talker } from "../../game/talk";
import { judgeTalk, stallTalk } from "../../game/talk";
import { festHere, type Fest } from "../../game/festivals";
import { peopleOf } from "./wardrobe";
import { Folk, type Job, type P } from "./folk";
import { Tris, hex } from "../../farm/farm-scene";
import { put, K } from "../../game/models";
import { laden } from "../../game/orders";
import { decorModel, DECOR } from "../../game/decor";

type RGB = readonly [number, number, number];
const glow = (h: string): RGB => litColour(hex(h), true);
type Where = "stall" | "judge" | "food" | "fiddler";
export type FairSpot = { x: number; z: number; yaw?: number; r: number; gap?: number; at?: Partial<Record<Where, readonly [number, number]>> };

/** where things stand round the ring, in the spot's own frame (x right, z toward you from the middle) */
const AT: Record<Where, readonly [number, number]> = { stall: [0, -1], judge: [1, 0], food: [-0.97, 0.24], fiddler: [-0.72, -0.72] };

export class Fair implements Extra, TalkInteraction {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  private folk: Folk | null = null;
  private mode = "";
  private still: Float32Array = new Float32Array(0);
  private buf: Float32Array = new Float32Array(0);
  private fest: Fest | null = null;
  constructor(private isle: string, private spot: FairSpot, private heightAt: (x: number, z: number) => number) {}

  /** a point of the spot's own frame in the world */
  private w(lx: number, lz: number): [number, number] {
    const a = this.spot.yaw ?? 0, c = Math.cos(a), s = Math.sin(a);
    return [this.spot.x + lx * c + lz * s, this.spot.z - lx * s + lz * c];
  }
  private dist(k: number) { return this.spot.r + k; }
  /** how far out from the ring the tables stand */
  private get gap() { return this.spot.gap ?? 3.4; }
  /** which way from the middle a thing stands (the island may move them about to fit its ground) */
  private dir(k: Where) { return this.spot.at?.[k] ?? AT[k]; }
  /** a table out that way, its front to the middle: where (spot frame) and its heading */
  private table(k: Where, d: number) { const [dx, dz] = this.dir(k), l = Math.hypot(dx, dz); return { x: (dx / l) * d, z: (dz / l) * d, yaw: Math.atan2(-dx, -dz), ux: dx / l, uz: dz / l }; }

  update(dt: number, t: number, c: ExtraCtx) {
    const { day, hour } = c.clock(), h = festHere(this.isle, day, hour);
    const full = !!h && laden.fest === h.f.id && laden.day === Math.floor(day), mode = !h ? "" : `${h.f.id}:${h.dancing ? "dance" : "day"}${full ? ":full" : ""}`;
    if (mode !== this.mode) {
      this.mode = mode; this.fest = h?.f ?? null;
      this.still = h ? this.build(h.f, full) : new Float32Array(0);
      this.folk = h ? new Folk(this.heightAt, this.jobs(h.f, h.dancing)) : null;
      if (!h) { this.mesh = new Float32Array(0); this.v++; }
    }
    if (!this.folk) return;
    const e = c.host.player.eye;
    if (Math.hypot(e[0]! - this.spot.x, e[2]! - this.spot.z) > 160) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    this.folk.update(dt, t, c);
    const n = this.still.length + this.folk.mesh.length;
    if (this.buf.length < n) this.buf = new Float32Array(Math.ceil(n * 1.3));
    this.buf.set(this.still, 0); this.buf.set(this.folk.mesh, this.still.length);
    this.mesh = this.buf.subarray(0, n); this.v++;
  }

  // ── the people ──
  private jobs(f: Fest, dancing: boolean): Job[] {
    const LOOKS = peopleOf(this.isle), R = this.spot.r, jobs: Job[] = [], looks = [LOOKS.wife, LOOKS.farmer, LOOKS.girl, LOOKS.fisher, LOOKS.vintner, LOOKS.farmerB, LOOKS.porter, LOOKS.fisherB, LOOKS.shepherd, LOOKS.old];
    const mid = this.w(0, 0), face = (lx: number, lz: number) => { const [x, z] = this.w(lx, lz); return Math.atan2(mid[0] - x, mid[1] - z); };
    const stand = (lx: number, lz: number, act: Job["steps"][number]["act"], yaw: number, look = LOOKS.farmer, extra: Partial<Job> = {}): Job => {
      const [x, z] = this.w(lx, lz);
      return { look, steps: [{ go: [[x, z]], act, secs: 600, face: yaw }], ...extra };
    };
    // the stall keeper and the judge, at their tables, facing out to you
    const st = this.table("stall", this.dist(this.gap) + 0.75);
    jobs.push(stand(st.x, st.z, "stand", face(st.x, st.z), LOOKS.wife, { name: "Thea", talk: (c) => stallTalk("Thea", c) }));
    if (f.contest) { const j = this.table("judge", this.dist(this.gap) + 0.75); jobs.push(stand(j.x, j.z, "stand", face(j.x, j.z), LOOKS.fisher, { name: "Captain Aurelio", talk: (c) => judgeTalk("Captain Aurelio", c) })); }
    if (dancing) {
      // the fiddler, a ring of eight dancers, a few clapping along
      const fd = this.table("fiddler", this.dist(2.0));
      jobs.push(stand(fd.x, fd.z, "play", face(fd.x, fd.z), LOOKS.shepherd, { name: "Emil" }));
      const ring = (a0: number): P[] => { const pts: P[] = []; for (let k = 0; k <= 24; k++) { const a = a0 + (k / 24) * Math.PI * 2; pts.push(this.w(Math.cos(a) * R, Math.sin(a) * R)); } return pts; };
      for (let i = 0; i < 8; i++) jobs.push({ look: looks[i]!, steps: [{ go: ring((i / 8) * Math.PI * 2), pace: 0.8, dance: true, secs: 0 }] });
      for (const [k, a] of [[8, 2.2], [9, 2.6], [2, 3.7]] as const) { const lx = Math.cos(a) * (R + 1.6), lz = Math.sin(a) * (R + 1.6); jobs.push(stand(lx, lz, "clap", face(lx, lz), looks[k]!)); }
    } else {
      // by day: little knots of people talking round the fair, one or two dancing on the spot to nobody's music
      for (const [k, a, d] of [[0, 0.4, 1.0], [1, 0.75, 1.0], [3, 2.3, 0.6], [4, 2.7, 0.6], [6, 4.0, 1.4], [8, 4.3, 1.4]] as const) {
        const lx = Math.cos(a) * (R + d), lz = Math.sin(a) * (R + d), [px, pz] = this.w(Math.cos(a + (k % 2 ? -0.35 : 0.35)) * (R + d), Math.sin(a + (k % 2 ? -0.35 : 0.35)) * (R + d));
        const [x, z] = this.w(lx, lz);
        jobs.push({ look: looks[k]!, steps: [{ go: [[x, z]], act: "talk", secs: 25 + k * 3, face: [px, pz] }, { act: "stand", secs: 6, face: [px, pz] }] });
      }
    }
    return jobs;
  }

  // ── the things put up ──
  private build(f: Fest, full = false): Float32Array {
    const out: number[] = [], R = this.spot.r, cols = f.colours.map(hex), lamp = f.colours.map((_, i) => glow(i % 2 ? "#ffd24a" : "#ff8a3c"));
    const a = this.spot.yaw ?? 0, putL = (tris: number[], lx: number, lz: number, yaw: number) => { const [x, z] = this.w(lx, lz); put(tris, x, this.heightAt(x, z), z, a + yaw, out); };
    // poles and bunting: a ring of eight poles, flags and lanterns strung between the tops
    const PR = R + 2.4, N = 8, tops: [number, number, number][] = [];
    for (let k = 0; k < N; k++) {
      const an = ((k + 0.5) / N) * Math.PI * 2, lx = Math.cos(an) * PR, lz = Math.sin(an) * PR, p = new Tris();
      p.tube([0, 0, 0], [0, 3.1, 0], 0.05, 0.04, 6, K.plankB); p.cylinder("y", 0, 3.15, 0, 0.06, 0.08, 6, cols[0]!);
      putL(p.a, lx, lz, 0);
      const [x, z] = this.w(lx, lz); tops.push([x, this.heightAt(x, z) + 3.0, z]);
    }
    const t = new Tris();
    for (let k = 0; k < N; k++) {
      const A = tops[k]!, B = tops[(k + 1) % N]!, n = 9;
      const at = (u: number): [number, number, number] => [A[0] + (B[0] - A[0]) * u, A[1] + (B[1] - A[1]) * u - Math.sin(u * Math.PI) * 0.55, A[2] + (B[2] - A[2]) * u];
      for (let i = 0; i < n; i++) {
        const p = at(i / n), q = at((i + 1) / n), m = at((i + 0.5) / n);
        t.tube(p, q, 0.008, 0.008, 3, K.twine);
        const c = cols[(i + k) % cols.length]!;
        t.tri([p[0], p[1] - 0.01, p[2]], [q[0], q[1] - 0.01, q[2]], [m[0], m[1] - 0.3, m[2]], c);
        t.tri([q[0], q[1] - 0.01, q[2]], [p[0], p[1] - 0.01, p[2]], [m[0], m[1] - 0.3, m[2]], c);
        if (i % 3 === 1) t.ellipsoid(m[0], m[1] - 0.25, m[2], 0.11, 0.14, 0.11, 0, 8, () => lamp[(i + k) % lamp.length]!);
      }
    }
    for (let i = 0; i < t.a.length; i += 6) out.push(t.a[i]!, t.a[i + 1]!, t.a[i + 2]!, t.a[i + 3]!, t.a[i + 4]!, t.a[i + 5]!, 41);
    // the stall: a trestle table under a striped canopy, the festival's things set out on it
    const S = this.table("stall", this.dist(this.gap)), st = new Tris();
    table(st, 1.3, 0.45, cols[0]!);
    for (const x of [-1.25, 1.25]) for (const z of [-0.4, 0.4]) st.box(x - 0.03, 0, z - 0.03, x + 0.03, 2.2, z + 0.03, K.plankB);
    for (let i = 0; i < 6; i++) { const x0 = -1.35 + i * 0.45; st.box(x0, 2.2, -0.55, x0 + 0.45, 2.25, 0.55, i % 2 ? cols[1]! : cols[2]!); }
    const wares = DECOR.filter((d) => d.fair === f.id).map((d) => d.id).concat(["vase", "bottle-ship"]);
    putL(st.a, S.x, S.z, S.yaw);
    wares.forEach((id, i) => { const d = DECOR.find((e) => e.id === id)!, m = decorModel(id, 0.6), u = -0.9 + i * 0.6, [x, z] = this.w(S.x - S.uz * u, S.z + S.ux * u), y = this.heightAt(x, z) + 0.79; if (d.slot === "wall") { const tt: number[] = []; for (let j = 0; j < m.length; j += 6) tt.push(m[j]! * 0.6, m[j + 2]! * 0.6, -m[j + 1]! * 0.6 + 0.0, m[j + 3]!, m[j + 4]!, m[j + 5]!); put(tt, x, y + 0.01, z, a, out); } else put(m, x, y, z, a + 0.3 * i, out); });
    // the food table: loaves, a pot, jugs of wine and water, a bowl of fruit
    const F = this.table("food", this.dist(this.gap - 0.2)), ft = new Tris();
    table(ft, 1.5, 0.45, hex("#f3efe6"));
    for (let i = 0; i < 4; i++) ft.ellipsoid(-1.1 + i * 0.25, 0.86, -0.1, 0.11, 0.06, 0.07, 0.3 * i, 8, () => K.bread);
    ft.cylinder("y", 0.1, 0.88, 0.1, 0.16, 0.18, 10, K.iron);
    for (let i = 0; i < 3; i++) { ft.tube([0.6 + i * 0.22, 0.79, 0], [0.6 + i * 0.22, 1.0, 0], 0.06, 0.04, 8, i % 2 ? K.clay : hex("#7a3b5c")); }
    for (let i = 0; i < 6; i++) ft.ellipsoid(-0.35 + (i % 3) * 0.08, 0.85 + Math.floor(i / 3) * 0.05, 0.2, 0.045, 0.04, 0.045, 0, 6, () => (i % 2 ? K.red : hex("#e0b43c")));
    if (full) feast(ft, cols);
    putL(ft.a, F.x, F.z, F.yaw);
    // a judge's table for a contest: a slate of scores, a set of scales, a cup on show
    if (f.contest) {
      const J = this.table("judge", this.dist(this.gap)), jt = new Tris();
      table(jt, 0.9, 0.45, hex("#2f5f9a"));
      jt.box(-0.55, 0.79, -0.3, -0.1, 1.35, -0.27, hex("#2f3436")); jt.box(-0.57, 0.79, -0.32, -0.08, 1.37, -0.3, K.plankB);
      jt.cylinder("y", 0.35, 0.83, 0.05, 0.14, 0.04, 10, hex("#c9a24a")); jt.box(0.34, 0.83, 0.04, 0.36, 1.05, 0.06, hex("#c9a24a"));
      const cup = decorModel(`${f.contest.id}-gold`); for (let i = 0; i < cup.length; i += 6) jt.a.push(cup[i]! - 0.1, cup[i + 1]! + 0.79, cup[i + 2]! + 0.1, cup[i + 3]!, cup[i + 4]!, cup[i + 5]!);
      putL(jt.a, J.x, J.z, J.yaw);
    }
    return new Float32Array(out);
  }

  // ── talking: everyone at the fair ──
  talkerNear(x: number, z: number, reach = 2.2): Talker | null { return this.folk?.talkerNear(x, z, reach) ?? null; }
  talkerUnder(eye: readonly number[], dir: readonly number[], reach = 6): Talker | null { return this.folk?.talkerUnder(eye, dir, reach) ?? null; }
  listen(id: number, at: { x: number; z: number } | null) { this.folk?.listen(id, at); }
  /** the festival on here now (for the game: the dance, the shop) */
  get on() { return this.fest; }
}

/** a great order kept (game/orders.ts): the food table laden from end to end, a garland along its cloth and more beside it */
function feast(t: Tris, cols: RGB[]) {
  const top = 0.79, pie = hex("#c98a3c"), cream = hex("#f6e9d0"), fish = hex("#b8c2c4"), dish = hex("#e8e1d0"), pumpkin = hex("#dd7f2a");
  for (let k = 0; k < 3; k++) t.cylinder("y", -0.02 - 0.55, top + 0.08 + k * 0.13, -0.24, 0.2 - k * 0.05, 0.13, 14, k % 2 ? cols[0]! : cream); // (a cake in three tiers)
  t.ellipsoid(-0.57, top + 0.44, -0.24, 0.04, 0.05, 0.04, 0, 6, () => K.red);
  for (const [x, z] of [[-1.15, 0.24], [1.2, 0.24]] as const) { // whole fish on platters
    t.cylinder("y", x, top + 0.012, z, 0.21, 0.024, 14, dish);
    for (let i = 0; i < 3; i++) { t.ellipsoid(x - 0.02, top + 0.055, z - 0.1 + i * 0.1, 0.14, 0.035, 0.038, 0, 8, () => fish); t.tri([x + 0.1, top + 0.06, z - 0.1 + i * 0.1], [x + 0.18, top + 0.06, z - 0.14 + i * 0.1], [x + 0.18, top + 0.06, z - 0.06 + i * 0.1], fish); }
  }
  for (let i = 0; i < 3; i++) t.cylinder("y", 0.62 + i * 0.3, top + 0.035, -0.27, 0.13, 0.07, 12, pie, hex("#e0ab5a")); // pies
  for (let i = 0; i < 5; i++) t.ellipsoid(0.62 + (i % 3) * 0.13 + Math.floor(i / 3) * 0.06, top + 0.06 + Math.floor(i / 3) * 0.09, 0.27, 0.1, 0.055, 0.065, 0.4, 8, () => K.bread);
  for (let i = 0; i < 14; i++) { const x = -1.45 + (i * 2.9) / 13, y = 0.68 - Math.abs(Math.sin((i * Math.PI) / 3.25)) * 0.08; t.ellipsoid(x, y, 0.5, 0.055, 0.05, 0.03, 0, 6, () => cols[i % cols.length]!); }
  for (const [x, z, r] of [[-1.85, 0.1, 0.2], [-1.8, -0.32, 0.15], [-2.15, -0.12, 0.13]] as const) { t.ellipsoid(x, r * 0.8, z, r, r * 0.8, r, 0, 10, (lat) => (lat > 0.9 ? K.leaf : pumpkin)); t.tube([x, r * 1.5, z], [x + 0.02, r * 1.9, z], 0.02, 0.015, 5, K.leaf); }
  t.cylinder("y", 1.9, 0.32, 0, 0.27, 0.64, 12, hex("#8a6240"), hex("#7a3b5c")); for (const y of [0.12, 0.5]) t.cylinder("y", 1.9, y, 0, 0.28, 0.05, 12, K.iron); // (an open barrel)
}
/** a trestle table (its top 79 cm up), its cloth in a colour */
function table(t: Tris, hx: number, hz: number, cloth: RGB) {
  t.box(-hx, 0.74, -hz, hx, 0.79, hz, cloth, cloth);
  t.box(-hx - 0.02, 0.6, -hz - 0.02, hx + 0.02, 0.76, -hz, cloth); t.box(-hx - 0.02, 0.6, hz, hx + 0.02, 0.76, hz + 0.02, cloth);
  for (const x of [-hx + 0.15, hx - 0.15]) { t.box(x - 0.03, 0, -hz + 0.05, x + 0.03, 0.74, -hz + 0.1, K.plankB); t.box(x - 0.03, 0, hz - 0.1, x + 0.03, 0.74, hz - 0.05, K.plankB); t.box(x - 0.03, 0.3, -hz + 0.05, x + 0.03, 0.35, hz - 0.05, K.plankB); }
}
