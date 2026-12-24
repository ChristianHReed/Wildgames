/**
 * The hired carter on the road (game/helpers.ts `captain`: in the islands she sails a second ship, here she drives a second
 * wagon). She leaves Lakeside in the morning, sells at Millford about midday and is home before dark, along the west road and
 * keeping to the left of it. Where she is comes from the clock alone, so it is the same on every device playing together.
 *
 * It is a wagon as yours is (game/wagon.ts), led the way another player's is; you can ride along on the seat beside her,
 * but the reins and the load are hers.
 */
import { Character } from "../farm/character";
import type { Look } from "../farm/looks";
import type { NetPart } from "../farm/scene";
import type { Driver, Extra, ExtraCtx } from "../game/layout";
import type { PlaceAct, PlaceCtx } from "../game/places";
import { Wagon, type Ground } from "../game/wagon";
import type { Box } from "../game/storage";
import { islander } from "../island/chain/folk";
import type { P2 } from "../island/chain/kit";
import { hex } from "../farm/farm-scene";
import { WAGONS } from "./lakeside";
import { O } from "./millford";
import { PATHS } from "./town";

/** when she sets out from each end, and how long the way takes her (hours) */
const OUT = 8, BACK = 14, TAKES = 3.5;
/** how far left of the road's middle she keeps; how tight she turns round at each end (m) */
const SIDE = 0.8, ROUND = 3.9;
/** where she turns round and waits, on the road outside each town's square */
const EAST: P2 = [-30, 1], WEST: P2 = [O.x, O.z - 27];
/** what is on her wagon going out, and coming home */
const loads = [["Bread", "Cloth", "Dried herbs"], ["Ale", "Pottery", "Leather"]].map((l, i) => [...l, ...l].map((k, j): Box => ({ id: -1 - j - i * 6, kind: "crate", items: { [k]: 8 }, x: 0, y: 0, z: 0, yaw: 0 })));
const LOOK: Look = islander({ sex: "f", age: "old", outfit: 1, hatKind: "straw", top: hex("#3f5f4a"), legs: hex("#4a3a2e"), hair: 7, hairColour: 6, skin: 2 });

/** her round as places a metre apart: out along the west road, round, home again, and round */
export function round(): P2[] {
  const road = PATHS.lines.find((l) => l.pts[0]![0] === -12 && l.pts[l.pts.length - 1]![1] > 400)!.pts, way: P2[] = [];
  for (let i = 1; i < road.length; i++) { const [ax, az] = road[i - 1]!, [bx, bz] = road[i]!, n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az))); for (let k = 0; k < n; k++) way.push([ax + ((bx - ax) * k) / n, az + ((bz - az) * k) / n]); }
  const near = (p: P2) => way.reduce((b, q, i) => (Math.hypot(q[0] - p[0], q[1] - p[1]) < Math.hypot(way[b]![0] - p[0], way[b]![1] - p[1]) ? i : b), 0);
  const mid = way.slice(near(EAST), near(WEST) + 1);
  // (one side of the road going, the other coming back)
  const side = (l: P2[], s: number) => l.map((p, i): P2 => { const a = l[Math.max(0, i - 2)]!, b = l[Math.min(l.length - 1, i + 2)]!, dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1; return [p[0] + (dz / L) * s, p[1] - (dx / L) * s]; });
  const go = side(mid, SIDE), home = side([...mid].reverse(), SIDE);
  /** round to the right at an end, from the lane that comes in to the one that goes out: wide of the road first, so the turn is not too tight */
  const turn = (from: P2, to: P2, dx: number, dz: number) => {
    const out: P2[] = [], cx = (from[0] + to[0]) / 2 + dx * 4.8, cz = (from[1] + to[1]) / 2 + dz * 4.8, lx = dz, lz = -dx; // (the way she comes in, and her left)
    for (let k = 0; k <= 26; k++) { const a = -2.5 + (k / 26) * 5; out.push([cx + dx * Math.cos(a) * ROUND - lx * Math.sin(a) * ROUND, cz + dz * Math.cos(a) * ROUND - lz * Math.sin(a) * ROUND]); }
    return out;
  };
  const dir = (a: P2, b: P2): P2 => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; };
  const w = dir(mid[mid.length - 8]!, mid[mid.length - 1]!), e = dir(mid[7]!, mid[0]!);
  const ring = [...go, ...turn(go[go.length - 1]!, home[0]!, ...w), ...home, ...turn(home[home.length - 1]!, go[0]!, ...e)];
  // eased, then set a metre apart
  const n = ring.length, soft = ring.map((_, i): P2 => { let x = 0, z = 0, m = 0; for (let k = -3; k <= 3; k++) { const q = ring[(i + k + n) % n]!, v = 4 - Math.abs(k); x += q[0] * v; z += q[1] * v; m += v; } return [x / m, z / m]; });
  const out: P2[] = []; let left = 0;
  for (let i = 0; i < n; i++) { const a = soft[i]!, b = soft[(i + 1) % n]!, L = Math.hypot(b[0] - a[0], b[1] - a[1]); while (left < L) { out.push([a[0] + ((b[0] - a[0]) * left) / L, a[1] + ((b[1] - a[1]) * left) / L]); left += 1; } left -= L; }
  return out;
}

export class CarterWagon implements Extra {
  readonly snowless = true;
  mesh: Float32Array = new Float32Array(0); v = 0;
  private cart: Wagon; private way = round(); private half: number; private man = new Character(LOOK);
  private hired = false; private wasV = -1; private lastS = 0; private going = 0;
  /** not solid on the road, nor till whoever it stopped by has stepped away */
  private soft = true;
  constructor(ground: Ground) {
    const k = { ...WAGONS[1]!, id: "carter", price: 0 };
    this.cart = new Wagon("carter", k, { x: this.way[0]![0], z: this.way[0]![1], yaw: 0 }, ground); this.cart.save = () => {}; // (it is where the clock says)
    // (where she waits at Millford: turned round, at the start of the way home)
    this.half = this.way.reduce((b, q, i) => (Math.hypot(q[0] - WEST[0], q[1] - WEST[1]) < Math.hypot(this.way[b]![0] - WEST[0], this.way[b]![1] - WEST[1]) + 0.5 ? i : b), 0);
  }
  carter(hired: boolean) { this.hired = hired; const w = this.cart; return hired ? { x: w.x + Math.sin(w.yaw) * 1.6, z: w.z + Math.cos(w.yaw) * 1.6 } : null; }
  /** how far round she is at an hour (m) */
  private at(hour: number) {
    const n = this.way.length, ease = (u: number) => { const e = 0.04; return u < e ? (u * u) / (2 * e) / (1 - e) : u > 1 - e ? 1 - ((1 - u) * (1 - u)) / (2 * e) / (1 - e) : (u - e / 2) / (1 - e); };
    if (hour < OUT || hour >= BACK + TAKES) return 0;
    if (hour < OUT + TAKES) return ease((hour - OUT) / TAKES) * this.half;
    return hour < BACK ? this.half : this.half + ease((hour - BACK) / TAKES) * (n - this.half);
  }
  private point(s: number): P2 { const n = this.way.length, q = ((s % n) + n) % n, i = Math.floor(q), a = this.way[i]!, b = this.way[(i + 1) % n]!, f = q - i; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
  private yawAt(s: number) { const a = this.point(s - 0.8), b = this.point(s + 0.8); return Math.atan2(b[0] - a[0], b[1] - a[1]); }
  private get aboard() { return (this.cart.place() ?? -1) >= 0; }

  update(dt: number, t: number, c: ExtraCtx) {
    const w = this.cart, { hour } = c.clock();
    if (!this.hired && !this.aboard) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    const s = this.at(hour), [x, z] = this.point(s), yaw = this.yawAt(s), bend = this.yawAt(s + 2.3) - yaw, step = s - this.lastS, v = dt > 0 && step > 0 && step < 6 ? step / dt : 0; this.lastS = s;
    this.going += (v - this.going) * Math.min(1, dt * 4);
    w.net.hear!({ at: [x, z, yaw, Math.atan2(Math.sin(bend), Math.cos(bend)), v ? this.going : 0, 9] }, 9, 0);
    w.load = loads[hour >= (OUT + TAKES + BACK) / 2 && hour < 21 ? 1 : 0]!; w.update(dt, t, c);
    const p = c.host.player; if (v) this.soft = true; else if (this.soft && Math.hypot(w.x + Math.sin(yaw) * 2 - p.x, w.z + Math.cos(yaw) * 2 - p.z) > 4.5) this.soft = false;
    if (w.v === this.wasV) return; this.wasV = w.v;
    if (!w.mesh.length) { this.mesh = w.mesh; this.v++; return; }
    const seat = w.sitting(); this.man.update({ act: "sit", x: 0, y: 0, z: 0, yaw: 0, speed: 0, frame: seat.frame, seatY: seat.seatY, reins: true }, dt);
    const m = new Float32Array(w.mesh.length + this.man.mesh.length); m.set(w.mesh); m.set(this.man.mesh, w.mesh.length); this.mesh = m; this.v++;
  }
  /** (only the seat beside her is for you, and she pulls up whenever you want to get down) */
  acts(c: PlaceCtx): PlaceAct[] {
    if (!this.hired && !this.aboard) return [];
    return this.cart.acts(c).flatMap((a) => (a.id === "wagon-along" ? [{ ...a, id: "carter-along" }] : a.id === "wagon-down" ? [{ ...a, id: "carter-down", go: () => { this.cart.letGo(c); c.sound("knock"); } }] : []));
  }
  /** you walk round it while it waits */
  topAt(x: number, y: number, z: number): number | null {
    const w = this.cart; if (!this.hired || this.aboard || this.soft) return null;
    const dx = x - w.x, dz = z - w.z; if (dx * dx + dz * dz > 40) return null;
    const s = Math.sin(w.yaw), k = Math.cos(w.yaw), lx = dx * k - dz * s, lz = dx * s + dz * k, top = w.y + 1.3;
    return y > w.y - 0.4 && y < top && Math.abs(lx) < 0.85 && lz > -0.8 && lz < 5 ? top : null;
  }

  get reins() { return this.cart.reins; }
  drive(dt: number, inp: Parameters<Wagon["drive"]>[1], c: ExtraCtx) { return this.cart.drive(dt, inp, c); }
  driverSeat(): Driver { return this.cart.driverSeat(); }
  letGo(c: ExtraCtx) { this.cart.letGo(c); }
  downAt(c: ExtraCtx) { return this.cart.downAt(c); }
  place() { return this.cart.place(); }
  /** (online: only who sits beside her) */
  readonly net: NetPart = {
    id: "carter", tell: (me) => ({ [`r${me}`]: this.cart.place() ?? -1 }),
    hear: (m, from, me) => { const r = m[`r${from}`]; if (typeof r === "number") this.cart.net.hear!({ [`r${from}`]: r }, from, me); },
    left: (seat, host) => this.cart.net.left?.(seat, host), seatOf: (n, from) => this.cart.net.seatOf!(n, from),
  };
}
