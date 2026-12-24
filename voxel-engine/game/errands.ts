/**
 * Town work: what the notice board in a town's square offers each day. A letter to carry to somebody's door, something a
 * trade is short of, crates to bring up from the jetty (two trips on foot, one with a handcart: cart.ts), or a load to
 * fetch from out along the roads (`Far`), which wants a horse and cart (wagon.ts).
 *
 * The doors are `Stop`s, by an id that names the town too ("lakeside/bakery"), so work can lead from one town to another
 * once there is another. A day's offers are worked out from the day, so nothing of them is saved but what you took and
 * what is done. Work done makes your good name in the town (`name`): its trades pay up to a fifth more (places.ts).
 */
import { setting } from "./setting";
import { Tris, hex } from "../farm/farm-scene";
import { label } from "./cook";
import { nextFest } from "./festivals";
import type { Extra, ExtraCtx } from "./layout";
import type { Box } from "./storage";
import type { NetPart } from "../farm/scene";
import { visit } from "./saves";
import { NAME_MOST, type PlaceAct, type PlaceCtx, type Row } from "./places";

/** a door work goes to: who lives there, and what they are glad to be brought (`wants`) */
export type Stop = { id: string; who: string; what: string; x: number; y: number; z: number; wants?: readonly { item: string; n: number; pay: number }[]; hauls?: boolean; /** in another town: only the day's post goes there, and it pays this at least */ post?: number; /** a feast's table: only what is wanted for the feast goes there */ feast?: boolean };
/** something a festival wants brought (game/festivals.ts), on the board from the day before till the dancing */
export type FeastWork = { fest: string; to: string; item: string; n: number; pay: number };
export type Errand = { id: string; kind: "letter" | "supply" | "haul" | "cart"; to: string; pay: number; item: string; n: number; day: number; from?: string };
/** somewhere out of town where a load waits: where the crates stand (in rows running along `yaw`), what is in them, who may want it */
export type Far = { id: string; what: string; x: number; y: number; z: number; yaw: number; item: string; to: readonly string[]; /** what it pays at least (52 if not told) */ pay?: number; /** it comes by water: what to bring ("Bring a boat with room"), and how many crates (8 if not told). A boat in the harbour is near enough to every door */ by?: string; n?: number };
const HAUL = "Barley sacks", FILL = 8, MOST = 3;
/** crates in a load from out of town: more than a handcart takes; how near its door the wagon must stand */
const LOAD = 8, DOOR = 6, YARD = 16, QUAYSIDE = 95;
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };

/** brought by the crate, not in the bag */
const hauled = (e: Errand) => e.kind === "haul" || e.kind === "cart";

/** what the board offers on a day (`loads`: cartloads among it) */
export function errandsOn(town: string, day: number, stops: readonly Stop[], far: readonly Far[] = [], loads = 1): Errand[] {
  let h = day * 7919 + 13; for (const ch of town) h = (h * 31 + ch.charCodeAt(0)) % 2147483647;
  const r = seeded(h || 1); r(); r();
  const left = stops.filter((q) => !q.post && !q.feast), one = (ok: (s: Stop) => boolean) => { const l = left.filter(ok); if (!l.length) return null; const s = l[Math.floor(r() * l.length)]!; left.splice(left.indexOf(s), 1); return s; };
  const out: Errand[] = [], add = (kind: Errand["kind"], s: Stop | null, item: string, n: number, pay: number) => { if (s) out.push({ id: `${day}:${s.id}:${kind}`, kind, to: s.id, item, n, pay, day }); };
  add("haul", one((s) => !!s.hauls), HAUL, 2, 16 + Math.floor(r() * 5));
  const s = one((q) => !!q.wants?.length), w = s?.wants![Math.floor(r() * s.wants!.length)]; if (w) add("supply", s, w.item, w.n, w.pay);
  for (let k = 0; k < 2; k++) add("letter", one(() => true), "Letter", 1, 5 + Math.floor(r() * 4));
  // (its own numbers, so the rest of the day's work is what it was)
  if (far.length) {
    const q = seeded((h * 7 + 5) % 2147483647 || 1), from = [...far]; q(); q();
    for (let k = 0; k < loads && from.length; k++) { const f = from.splice(Math.floor(q() * from.length), 1)[0]!, to = f.to[Math.floor(q() * f.to.length)]!; out.splice(1 + k, 0, { id: `${day}:${f.id}:cart`, kind: "cart", to, from: f.id, item: f.item, n: f.n ?? LOAD, pay: (f.pay ?? 52) + Math.floor(q() * 13), day }); }
  }
  const post = stops.filter((q) => q.post);
  if (post.length) { const q = seeded((h * 11 + 3) % 2147483647 || 1); q(); q(); const s = post[Math.floor(q() * post.length)]!; out.push({ id: `${day}:${s.id}:letter`, kind: "letter", to: s.id, item: "Letter", n: 1, pay: s.post! + Math.floor(q() * 6), day }); }
  return out;
}

/** somewhere from you, in words */
export function wayTo(x: number, z: number, to: { x: number; z: number }) {
  const dx = to.x - x, dz = to.z - z, d = Math.hypot(dx, dz), names = ["east", "south-east", "south", "south-west", "west", "north-west", "north", "north-east"];
  return d < 6 ? "right here" : `${Math.round(d / 5) * 5} m ${names[Math.round(Math.atan2(dz, dx) / (Math.PI / 4) + 8) % 8]}`;
}

/** a gold marker, turning over somewhere to go */
export function goldMark(out: number[], x: number, y: number, z: number, t: number) {
  const T = new Tris(), g = hex("#f2c14a"), d = hex("#c9922b"); y += Math.sin(t * 2) * 0.12;
  for (let k = 0; k < 4; k++) { const a = t + (k * Math.PI) / 2, b = a + Math.PI / 2, A: [number, number, number] = [Math.cos(a) * 0.2, 0, Math.sin(a) * 0.2], B: [number, number, number] = [Math.cos(b) * 0.2, 0, Math.sin(b) * 0.2]; T.tri(B, A, [0, -0.42, 0], k % 2 ? g : d); T.tri(A, B, [0, 0.22, 0], k % 2 ? d : g); }
  for (let i = 0; i < T.a.length; i += 6) out.push(x + T.a[i]!, y + T.a[i + 1]!, z + T.a[i + 2]!, T.a[i + 3]!, T.a[i + 4]!, T.a[i + 5]!, 41);
}

type Load = { b: Box; x: number; z: number; hand(): void };
/** what a board has for the feast that is coming */
export function feastErrands(work: readonly FeastWork[], day: number, hour: number): Errand[] {
  const n = nextFest(day, hour); if (!n || n.in > 1 || (!n.in && hour >= n.f.dance[0])) return [];
  return work.filter((w) => w.fest === n.f.id).map((w, i) => ({ id: `${n.day - 1}:${w.to}:feast${i}`, kind: "supply", to: w.to, item: w.item, n: w.n, pay: w.pay, day: n.day - 1 })); // (taken as if the day before: off the board when the feast is over)
}
export class Errands implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private on: Errand[] = []; private did: string[] = []; private jobs = 0; private key: string; private late = 0;
  /** loads with crates still lying where they were set out */
  private waiting = new Set<string>();
  /** `quay`: where the crates to bring up are set out; `carts`: what the town's carts carry */
  constructor(private town: string, private stops: readonly Stop[], private o: { quay: { x: number; y: number; z: number; /** in words: "by the jetty" */ what?: string }; /** the town's name, for its board */ name?: string; /** what else can be had in the town, told at the foot of its board */ also?: { icon: string; name: string; sub: string }; far?: readonly Far[]; /** what is wanted for the feasts, here and elsewhere */ feasts?: readonly FeastWork[]; carts(): { load: Box[]; x: number; z: number; hand(b: Box): void }[]; /** cartloads on the board a day, and what they pay against the usual (your rank) */ loads?(c: PlaceCtx): number; haulage?(c: PlaceCtx): number }) {
    this.key = `${setting.save}island-errands-1:${town}`; this.net.id = `errands:${town}`;
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (s) { this.on = s.on ?? []; this.did = s.did ?? []; this.jobs = +s.jobs || 0; } } catch { /* none taken */ }
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ on: this.on, did: this.did, jobs: this.jobs })); } catch { /* private mode */ } }
  /** (online: the work in hand is everyone's, and anyone may deliver it) */
  readonly net: NetPart = {
    id: "", tell: () => ({ work: { on: this.on, did: this.did, jobs: this.jobs } }),
    hear: ({ work: w }) => {
      if (!w || !Array.isArray(w.on) || !Array.isArray(w.did)) return;
      this.on = w.on.filter((e: Errand) => e && typeof e.id === "string" && this.goesTo(e.to) && [e.n, e.pay, e.day].every(Number.isFinite)); this.did = w.did.map(String); this.jobs = Math.max(this.jobs, +w.jobs || 0); this.save();
    },
  };
  private get at() { return this.o.quay.what ?? "by the jetty"; }
  /** is any work from this board in hand? */
  busy() { return this.on.length > 0; }
  /** how many jobs you have done for the town */
  get done() { return this.jobs; }
  /** something done for the town that was not on its board (quests.ts) */
  credit() { this.jobs++; this.save(); }
  /** who in the town has something to ask of you, told at the foot of its board */
  asks?: (c: PlaceCtx) => Row[];
  /** what your good name adds to what the trades pay (0..NAME_MOST) */
  name() { return Math.min(NAME_MOST, this.jobs * 0.02); }
  private far(e: Errand) { return e.kind === "cart" ? this.o.far?.find((f) => f.id === e.from) ?? null : null; }
  /** what this board offers on a day, and whether a job of its goes somewhere there is (for the checks) */
  offersOn(day: number, loads: number) { return errandsOn(this.town, day, this.stops, this.o.far, loads); }
  goesTo(id: string) { return this.stops.some((s) => s.id === id); }
  private stop(id: string) { return this.stops.find((s) => s.id === id)!; }
  private loads(c: PlaceCtx): Load[] {
    const p = c.me;
    return [...c.stores.boxes.map((b) => ({ b, ...(b === c.stores.carried ? { x: p.x, z: p.z } : { x: b.x, z: b.z }), hand: () => c.stores.remove(b) })), ...[...this.o.carts(), ...(c.holds?.() ?? [])].flatMap((k) => k.load.map((b) => ({ b, x: k.x, z: k.z, hand: () => k.hand(b) })))];
  }
  /** the crates of a haul that are at its door */
  private brought(c: PlaceCtx, e: Errand) { const s = this.stop(e.to); return this.loads(c).filter((l) => l.b.tag === e.id && (l.b.items[e.item] ?? 0) >= FILL && Math.hypot(l.x - s.x, l.z - s.z) < (e.kind === "cart" ? (this.far(e)?.by ? QUAYSIDE : YARD) : DOOR)); }
  private ready(c: PlaceCtx, e: Errand) { return hauled(e) ? this.brought(c, e).length >= e.n : (c.bag[e.item] ?? 0) >= e.n; }
  private text(e: Errand) {
    const s = this.stop(e.to);
    return e.kind === "letter" ? `A letter for ${s.who}` : e.kind === "haul" ? `Barley for ${s.who}` : e.kind === "cart" ? `A cartload of ${e.item.toLowerCase()} for ${s.who}` : `${s.who} needs ${e.n} ${label(e.item).toLowerCase()}`;
  }
  private take(c: PlaceCtx, e: Errand) {
    if (e.kind === "letter") c.give("Letter", 1);
    if (e.kind === "haul") { const q = this.o.quay; for (let i = 0; i < e.n; i++) c.stores.add({ kind: "crate", items: { [HAUL]: FILL }, x: q.x + i * 0.8, y: q.y, z: q.z, yaw: 0, tag: e.id }); }
    const f = this.far(e);
    if (f) for (let i = 0; i < e.n; i++) { const a = (Math.floor(i / 2) - 1.5) * 0.95, b = (i % 2) * 0.95, S = Math.sin(f.yaw), C = Math.cos(f.yaw); c.stores.add({ kind: "crate", items: { [e.item]: FILL }, x: f.x + a * S + b * C, y: f.y, z: f.z + a * C - b * S, yaw: f.yaw, tag: e.id }); }
    this.on.push(e); this.save(); c.sound("rustle");
    c.say(f ? `${e.n} crates at ${f.what}. ${f.by ?? "Take your horse and cart"}: the gold marker shows the place` : e.kind === "haul" ? `The crates are ${this.at}. A handcart takes them all at once` : "Look for the gold marker over the door", 3);
  }
  private finish(c: PlaceCtx, e: Errand) {
    if (!this.ready(c, e)) return;
    if (hauled(e)) for (const l of this.brought(c, e)) l.hand(); else c.take(e.item, e.n);
    this.on = this.on.filter((o) => o !== e); this.did = [...this.did.filter((d) => +d.split(":")[0]! >= e.day - 2), e.id]; this.jobs++; this.save();
    c.paid(e.pay); c.sound("bell"); c.say(`“Thank you kindly!” +${e.pay} 🪙`, 2.4);
  }
  /** give it up (or it is past its day): what you were given goes back */
  private drop(c: PlaceCtx, e: Errand) {
    if (e.kind === "letter") c.take("Letter", 1);
    if (hauled(e)) for (const l of this.loads(c)) if (l.b.tag === e.id) l.hand();
    this.on = this.on.filter((o) => o !== e); this.save();
  }
  /** what the board shows (`board`: standing at it, so work can be taken) */
  rows(c: PlaceCtx, board: boolean): Row[] {
    const p = c.me, day = Math.floor(c.clock().day), rows: Row[] = [], none = () => {};
    for (const e of this.on) {
      const s = this.stop(e.to), have = e.kind === "supply" ? ` · you have ${Math.floor(c.bag[e.item] ?? 0)}` : "";
      rows.push({ icon: "📌", name: this.text(e), sub: `${s.what}, ${wayTo(p.x, p.z, s)}${have}${e.kind === "haul" ? ` · crates: ${wayTo(p.x, p.z, this.o.quay)} ${this.at}` : e.kind === "cart" ? ` · ${this.brought(c, e).length} of ${e.n} here · the rest: ${this.far(e)!.what}, ${wayTo(p.x, p.z, this.far(e)!)}` : ""} · pays ${e.pay} · by ${day > e.day ? "tonight" : "tomorrow night"}`, btn: "Give up", ok: true, go: () => this.drop(c, e) });
    }
    const offers = [...feastErrands(this.o.feasts ?? [], day, c.clock().hour), ...errandsOn(this.town, day, this.stops, this.o.far, this.o.loads?.(c) ?? 1).map((e) => (e.kind === "cart" ? { ...e, pay: Math.round(e.pay * (this.o.haulage?.(c) ?? 1)) } : e))].filter((e) => !this.did.includes(e.id) && !this.on.some((o) => o.id === e.id));
    if (board) for (const e of offers) rows.push({ icon: e.kind === "cart" ? (this.far(e)?.by ? "⛵" : "🐎") : e.kind === "haul" ? "📦" : c.icon(e.item), name: this.text(e), sub: `${this.stop(e.to).what} · pays ${e.pay} 🪙${e.kind === "haul" ? ` · two crates waiting ${this.at}` : e.kind === "cart" ? ` · ${e.n} crates from ${this.far(e)!.what}, ${wayTo(p.x, p.z, this.far(e)!)}: ${this.far(e)!.by ? "by water" : "bring a cart"}` : ""}`, btn: "Take", ok: this.on.length < MOST, go: () => { if (this.on.length < MOST) this.take(c, e); } });
    if (!board && !this.on.length) rows.push({ icon: "📜", name: "No work taken", sub: this.o.name ? `See the notice board in ${this.o.name}` : "See the notice board in the square, by the market", btn: "", ok: false, go: none });
    if (board && !offers.length) rows.push({ icon: "🌙", name: "Nothing more today", sub: "New notices go up in the morning", btn: "", ok: false, go: none });
    rows.push({ icon: "🤝", name: `Your good name${this.o.name ? ` in ${this.o.name}` : ""}: ${this.jobs} job${this.jobs === 1 ? "" : "s"} done`, sub: `The town's trades pay you ${Math.round(this.name() * 100)}% more (at most ${NAME_MOST * 100}%)`, btn: "", ok: false, go: none });
    if (board) rows.push(...(this.asks?.(c) ?? []));
    if (board && this.o.also) rows.push({ ...this.o.also, btn: "", ok: false, go: none });
    return rows;
  }
  acts(c: PlaceCtx): PlaceAct[] {
    const p = c.me, day = Math.floor(c.clock().day);
    if (!visit.on) for (const e of [...this.on]) if (day > e.day + 1) { this.drop(c, e); c.say(`Too late: “${this.text(e)}” is off the board`, 2.6); }
    this.waiting = new Set(this.on.filter((e) => { const f = this.far(e); return f && c.stores.boxes.some((b) => b.tag === e.id && b !== c.stores.carried && Math.hypot(b.x - f.x, b.z - f.z) < 9); }).map((e) => e.id));
    return this.on.flatMap((e): PlaceAct[] => {
      const s = this.stop(e.to);
      if (Math.hypot(p.x - s.x, p.z - s.z) > 3.4 || Math.abs(p.footY - s.y) > 1.8 || !this.ready(c, e)) return [];
      return [{ id: `errand:${e.id}`, icon: "🤝", label: `Deliver to ${s.who}`, when: ["free", "carry", "cart"], go: () => this.finish(c, e) }];
    });
  }
  /** a gold marker turning over every door you have work at */
  update(_dt: number, t: number, _c: ExtraCtx) {
    if (!this.on.length) { if (this.mesh.length) { this.mesh = new Float32Array(0); this.v++; } return; }
    if (t - this.late < 0.03 && t >= this.late) return;
    this.late = t;
    const out: number[] = [];
    for (const s of new Set(this.on.flatMap((e): { x: number; y: number; z: number }[] => { const f = this.far(e); return f && this.waiting.has(e.id) ? [f, this.stop(e.to)] : [this.stop(e.to)]; }))) {
      goldMark(out, s.x, s.y + 3.1, s.z, t);
    }
    this.mesh = new Float32Array(out); this.v++;
  }
}
