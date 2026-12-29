/**
 * The delivery jobs (game/jobs.ts) in the world: the notice board beside each market stall, the crates set out on the
 * quay for you, the passengers waiting by the board and riding in your boat, and the rows the panels show.
 *
 * It is one of the game's extras (it draws and moves the passengers, and you can talk to them while they wait).
 * Goods for a job may be in your bag, in containers standing near the stall, or in your ship at the quay: they all count.
 * A passenger steps aboard when you are in your own boat by the quay they wait at, and ashore at the quay they are
 * bound for. The jobs are your household's: a friend visiting online sees them but leaves them to the host.
 */
import { Tris, hex, type Part } from "../farm/farm-scene";
import { Character } from "../farm/character";
import { randomLook, type Look } from "../farm/looks";
import type { Scene } from "../farm/scene";
import { Folk } from "../island/chain/folk";
import type { Boat } from "./boat";
import { iconOf, label } from "./cook";
import { bestIsle, percent, pricesNow, shortOf, TRADING, wants, type Want } from "./demand";
import { CRATE_FILL, type Market } from "./economy";
import type { Trade } from "./trade";
import { FESTS, hourText } from "./festivals";
import { classOf } from "./fleet";
import { seaChart } from "./helm";
import { Jobs, later, MOST, offers, REP, repOf, seaFor, type Job, type When } from "./jobs";
import { ISLE_NAME } from "./kit";
import type { Extra, ExtraCtx, Wares } from "./layout";
import { BY, EVERY, KEPT, mostContracts, openNow, payOf, RUNS, type Contract, type Network, type Word } from "./network";
import { GREAT, GreatOrders, greatOf, MOST_GREAT, sizeFor, SIZES, WANTED, type Great, type GreatLine } from "./orders";
import { isParcel, PARCELS } from "./parcels";
import { BOX_SIZE } from "./props";
import { visit } from "./saves";
import { setting } from "./setting";
import { RANKS } from "./ranks";
import type { Box, Stores } from "./storage";
import type { Talk, Talker, TalkInteraction } from "./talk";

export type Row = { icon: string; name: string; sub: string; btn: string; ok: boolean; go: () => void };
/** the notice board's place, beside the stall (the stall's own space: +z is its front) */
const BOARD = { x: -4.1, z: -0.3 };
/** where passengers wait, and where a job's crates may be set out (the same space) */
const WAIT = [[-5.3, 0.9], [-6.2, 0.4], [-5.9, 1.7], [-6.9, 1.2], [4, 0.5], [4.9, 0.9], [4.2, 1.9], [5, 2.2]] as const;
const QUAY = [[-5.2, -0.9], [-6, -0.9], [-6.8, -0.9], [-5.2, -1.6], [-6, -1.6], [-6.8, -1.6], [3.6, -0.6], [4.4, -0.6], [3.6, -1.4], [4.4, -1.4], [5.2, -0.6], [5.2, -1.4]] as const;
/** how near the stall goods count, and how near a boat takes passengers on and puts them ashore (m) */
const GOODS_NEAR = 14, BOAT_NEAR = 30;
/** how many passengers each boat has room for, and where they sit or stand (her own frame): `y` the seat's height,
 * `yaw` turned from facing the bow; without `sit` they stand on her deck */
const PLACES: Record<string, { x: number; y?: number; z: number; yaw: number; sit?: boolean }[]> = {
  rowboat: [{ x: 1.3, y: 0.23, z: 0, yaw: Math.PI, sit: true }],
  smack: [{ x: 0.08, y: 0.27, z: -0.78, yaw: -Math.PI / 2, sit: true }, { x: 1.2, z: -0.45, yaw: 0.4 }],
  lugger: [{ x: 3.4, z: -0.55, yaw: 0.5 }, { x: -0.1, z: 0.9, yaw: 1 }],
  cog: [{ x: 0.3, z: -1.25, yaw: -0.7 }, { x: 2.9, z: 1.2, yaw: 0.3 }, { x: -2.3, z: 1.2, yaw: 1 }],
  merchant: [{ x: -1.3, z: 1.35, yaw: 1 }, { x: 2.2, z: -1.2, yaw: -0.8 }, { x: 3.2, z: 1, yaw: 0.6 }, { x: -0.2, z: -1.2, yaw: -0.4 }],
};

const inStall = (m: Market, lx: number, lz: number) => { const c = Math.cos(m.yaw ?? 0), s = Math.sin(m.yaw ?? 0); return { x: m.x + lx * c + lz * s, z: m.z - lx * s + lz * c }; };
const name = (isle: string) => ISLE_NAME[isle] ?? isle;
const seeded = (s: number) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const icon = (k: string) => PARCELS[k]?.icon ?? iconOf(k) ?? "📦";
/** what the panel that shows them is called */
export const JOBS = setting.lake ? "📜 Orders" : "📜 Jobs";
/** how much deck a passenger needs (m) */
const RIDER_R = 0.22;
/** the island your last boat ride set out from: her passengers come along */
let setOut: string | null = null;

/** the notice board: two posts, a plank panel under a little shingled roof, notes pinned to it */
export function noticeBoard(): Part[] {
  const t = new Tris(2, true), post = hex("#6b4a30"), plank = [hex("#a67c50"), hex("#98704a")], roof = [hex("#7a5238"), hex("#6a4630")];
  for (const x of [-0.8, 0.8]) t.box(x - 0.05, 0, -0.05, x + 0.05, 2.14, 0.05, post);
  t.box(-0.96, 2.12, -0.03, 0.96, 2.18, 0.03, post); // the ridge piece the roof is nailed to
  for (let i = 0; i < 5; i++) t.box(-0.75, 0.86 + i * 0.2, -0.025, 0.75, 1.056 + i * 0.2, 0.025, plank[i % 2]!);
  for (const sg of [-1, 1]) for (let i = 0; i < 6; i++) {
    const a = -0.96 + i * 0.32, b = a + 0.32, y0 = 2.0, y1 = 2.2, z = sg * 0.26, c = roof[(i + (sg > 0 ? 1 : 0)) % 2]!;
    if (sg > 0) { t.quad([a, y0, z], [b, y0, z], [b, y1, 0], [a, y1, 0], c); t.quad([a, y1 - 0.03, 0], [b, y1 - 0.03, 0], [b, y0 - 0.03, z], [a, y0 - 0.03, z], c); }
    else { t.quad([b, y0, z], [a, y0, z], [a, y1, 0], [b, y1, 0], c); t.quad([b, y1 - 0.03, 0], [a, y1 - 0.03, 0], [a, y0 - 0.03, z], [b, y0 - 0.03, z], c); }
  }
  // the notes: paper in a few colours, each with a pin and lines of writing
  const notes = [[-0.55, 1.62, 0.26, 0.3, "#f6efdc"], [-0.16, 1.58, 0.24, 0.34, "#f3e2b4"], [0.2, 1.66, 0.2, 0.24, "#f6efdc"], [0.54, 1.6, 0.26, 0.32, "#f4d6c8"], [-0.5, 1.14, 0.3, 0.26, "#e2ecd6"], [-0.06, 1.12, 0.26, 0.3, "#f6efdc"], [0.42, 1.14, 0.34, 0.28, "#f3e2b4"]] as const;
  for (const [x, y, w, h, c] of notes) {
    t.box(x - w / 2, y - h / 2, 0.026, x + w / 2, y + h / 2, 0.032, hex(c));
    for (let i = 0; i < 3; i++) t.box(x - w * 0.36, y + h * 0.12 - i * h * 0.17, 0.032, x + w * (i === 2 ? 0.1 : 0.36), y + h * 0.12 - i * h * 0.17 + 0.014, 0.036, hex("#5a4a3c"));
    t.box(x - 0.016, y + h * 0.36, 0.032, x + 0.016, y + h * 0.36 + 0.032, 0.05, hex("#c0452f"));
  }
  return [{ tris: t.a, solid: true, vol: t.vol, hid: t.hid }];
}
export const boardAt = (m: Market) => ({ ...inStall(m, BOARD.x, BOARD.z), yaw: m.yaw ?? 0 });

/** what the desk needs of the game */
export type DeskHost = {
  scene: Scene; isle: string; market: Market | null; stores: Stores;
  /** the ferry's stand on the dock, if there is one */
  stand: { x: number; z: number } | null;
  bag(): Record<string, number>; bagChanged(): void;
  /** your boats here, your ship among them, and her class wherever she lies */
  boats(): Boat[]; ship(): Boat | null; shipClass(): string | undefined; shipAtQuay(): Boat | null;
  /** the boat of yours you are in or stand on */
  aboard(): Boat | null;
  clock(): When;
  pay(n: number): void; say(text: string, secs: number): void; cheer(): void;
  /** nothing solid stands at this point */
  clear(x: number, y: number, z: number): boolean;
  /** for the tour */
  event(id: string): void;
  /** the panel showing rows is redrawn */
  refresh(): void; prices(): void;
  /** the notice board offers jobs (false: this land's board is its town's own, errands.ts) */
  jobs: boolean; trade(): Trade;
  /** a trader who hears of tomorrow's shortages; a job done, for the trader's rank */
  tomorrow(): boolean; delivered(pay: number, contract?: boolean): void;
  /** your warehouses and contracts (game/network.ts): whether you own the one here (or on another island), your rank as a trader, and
   * goods taken out of it */
  /** your three ranks together (great orders); one done: the rest of you is well fed, and the first time a gift for your home */
  ranks(): number; feasted(): void; gift(id: string): string;
  /** your carts and wagons by the market, in a land of roads; and the jobs done for a town off its own board (game/errands.ts) */
  carts(): Wares[]; townJobs(isle: string): number;
  /** what a market pays you for a thing over its price (1: nothing over; the Speech rune, game/runes.ts) */
  pays?(item: string): number;
  network(): Network; depot(isle?: string): boolean; trader(): number; fromDepot(k: string, n: number): void;
};

export class JobDesk implements Extra, TalkInteraction {
  mesh: Float32Array = new Float32Array(0); v = 0; readonly snowless = true;
  readonly jobs = new Jobs(); readonly great = new GreatOrders().load();
  private folk: Folk | null = null; private folkKey = "";
  private men = new Map<string, Character>();
  /** passengers just put ashore here (they stay by the board till you leave) */
  private landed: Job[] = [];
  private t = 0; private priced = "";
  constructor(private h: DeskHost) { this.jobs.load(); }

  private dist = (a: string, b: string) => {
    const l = seaChart()?.isles ?? [], p = l.find((i) => i.id === a), q = l.find((i) => i.id === b);
    return p && q ? Math.hypot(p.at[0] - q.at[0], p.at[1] - q.at[1]) : 600;
  };
  /** what makes your good name in a place: jobs done, contracts and orders kept, and the work off its town's own board */
  /** the jobs done for a town (or an island) */
  rep(isle: string) { return (this.jobs.rep[isle] ?? 0) + this.h.townJobs(isle); }
  private bonus(isle: string) { return 1 + repOf(this.rep(isle)).add; }
  /** the market's prices for this hour (also at once when the game starts, before anyone asks) */
  price() {
    const m = this.h.market, { day, hour } = this.h.clock(), key = `${this.h.isle}:${Math.floor(day)}:${Math.floor(hour)}:${this.rep(this.h.isle)}:${this.h.pays?.("*") ?? 1}`;
    if (!m || key === this.priced) return;
    this.priced = key; m.prices = pricesNow(this.h.isle, Math.floor(day), hour, this.bonus(this.h.isle));
    for (const k of Object.keys(m.prices)) m.prices[k]! *= this.h.pays?.(k) ?? 1;
  }

  // ── passengers ──
  /** you have just sailed in from another island in `b`: her passengers came too */
  sailedIn(b: Boat) { for (const j of this.jobs.active) if (j.boat && j.boat === b.spec.id && j.at === setOut) j.at = this.h.isle; this.jobs.save(); }
  /** the game has started here (after `sailedIn`): a ship called over from another island comes without her passengers */
  settle() {
    setOut = this.h.isle;
    const sh = this.h.ship(); if (!sh || visit.on) return;
    for (const j of this.jobs.active) if (j.boat && j.boat === sh.spec.id && j.at !== this.h.isle) { j.boat = null; j.at = j.from; this.h.say(`🧍 ${j.who} got off before your ship was called away, and waits at ${name(j.from)} again`, 4); }
    this.jobs.save();
  }
  private riders(b: Boat) { return this.jobs.active.filter((j) => j.boat && j.boat === b.spec.id && j.at === this.h.isle); }
  /** each passenger's place aboard (an index in PLACES), kept while they ride */
  private seats = new Map<string, number>();
  /** a place no other passenger has, clear of her cargo and animals (none: -1) */
  private freeSeat(b: Boat) {
    const taken = this.riders(b).map((j) => this.seats.get(j.id));
    return (PLACES[b.spec.id ?? ""] ?? []).findIndex((s, i) => !taken.includes(i) && !b.cluttered(s.x, s.y ?? b.deckY, s.z, RIDER_R));
  }
  /** give her passengers their places, and keep cargo from being set down on them */
  private seatAll(b: Boat) {
    const l = PLACES[b.spec.id ?? ""] ?? [], on = this.riders(b).slice(0, l.length);
    for (const j of on) if (!this.seats.has(j.id)) {
      const i = this.freeSeat(b), taken = on.map((o) => this.seats.get(o.id));
      this.seats.set(j.id, i >= 0 ? i : l.findIndex((_, k) => !taken.includes(k))); // (loaded full from an older save: they squeeze in)
    }
    if (on.length || b.riders.length) b.riders = on.map((j) => { const s = l[this.seats.get(j.id)!]!; return { x: s.x, y: s.y ?? b.deckY, z: s.z, r: RIDER_R, why: `${j.who} is here` }; });
    return on;
  }
  private seafit(b: Boat, j: Job) { return (b.spec.seaworthy ?? 0) >= seaFor(j.from, j.to); }
  /** by the quay in your own boat, nearly stopped: who waits here gets in, who is bound for here gets out */
  private embark() {
    const m = this.h.market, b = this.h.aboard();
    if (!m || !b || Math.abs(b.speed) > 1.2 || Math.hypot(b.x - m.x, b.z - m.z) > BOAT_NEAR) return;
    for (const j of this.riders(b)) if (j.to === this.h.isle) {
      const late = this.late(j), pay = late ? Math.round(j.pay / 2) : j.pay;
      this.landed.push(j); this.jobs.end(j, !late); this.h.delivered(pay); this.h.pay(pay); this.h.cheer(); this.priced = "";
      this.h.say(late ? `🧍 ${j.who} steps ashore, late: half the fare. +${pay} 🪙` : `🧍 ${j.who} steps ashore at ${name(j.to)}. +${pay} 🪙`, 3.4);
      this.h.refresh();
    }
    for (const j of this.jobs.active) if (j.kind === "passenger" && !j.boat && j.from === this.h.isle && j.to !== this.h.isle) {
      if (!this.seafit(b, j)) this.once(`fit:${j.id}`, `🧍 ${j.who} shakes their head: this boat won't make it to ${name(j.to)}`);
      else if (this.riders(b).length >= (PLACES[b.spec.id ?? ""]?.length ?? 0)) this.once(`room:${j.id}`, `🧍 There's no room aboard for ${j.who}`);
      else if (this.freeSeat(b) < 0) this.once(`cargo:${j.id}`, `🧍 ${j.who} finds no room among the cargo: move something on deck`);
      else { this.seats.delete(j.id); j.boat = b.spec.id!; j.at = this.h.isle; this.jobs.save(); this.h.cheer(); this.h.say(`🧍 ${j.who} steps aboard, bound for ${name(j.to)}`, 3); }
    }
  }
  private told = new Set<string>();
  private once(key: string, text: string) { if (!this.told.has(key)) { this.told.add(key); this.h.say(text, 3); } }
  private late(j: Job) { return later(this.h.clock(), j.by); }

  update(dt: number, t: number, c: ExtraCtx) {
    if ((this.t -= dt) <= 0) {
      this.t = 0.5; this.price();
      if (!visit.on) {
        for (const j of [...this.jobs.active]) if (this.late(j) && !j.boat) { this.jobs.end(j, false); this.sweep(); this.h.say(`📜 Too late: ${this.title(j).toLowerCase()} is off`, 3.4); this.h.refresh(); }
        for (const { g, pay } of this.great.late(this.h.clock())) this.short(g.icon, g.name, "is out of time", pay);
        this.embark();
      }
    }
    // who stands by the board: those waiting for your boat, and those you brought
    const wait = this.h.market ? [...this.jobs.active.filter((j) => j.kind === "passenger" && !j.boat && j.from === this.h.isle), ...this.landed].slice(0, WAIT.length) : [], key = wait.map((j) => `${j.id}${this.landed.includes(j)}`).join();
    if (key !== this.folkKey) { this.folkKey = key; this.folk = wait.length ? this.crowd(wait) : null; }
    const parts: Float32Array[] = [];
    if (this.folk) { this.folk.update(dt, t, c); parts.push(this.folk.mesh); }
    const p = c.host.player;
    for (const b of this.h.boats()) if (!b.cut && Math.hypot(b.x - p.x, b.z - p.z) < 90) for (const j of this.seatAll(b)) { const m = this.sit(b, j, this.seats.get(j.id)!, dt); if (m) parts.push(m); }
    const n = parts.reduce((a, m) => a + m.length, 0);
    if (!n && !this.mesh.length) return;
    this.mesh = new Float32Array(n); let o = 0;
    for (const m of parts) { this.mesh.set(m, o); o += m.length; }
    this.v++;
  }
  private look(j: Job): Look { return randomLook(seeded(j.look ?? 7), j.sex); }
  /** the waiting places that are free here: level with the quay, nothing in the way, clear of the ferry's stand and its captain */
  private places() {
    const m = this.h.market!, at = this.h.scene.heightAt, y0 = at(m.x, m.z), f = this.h.stand;
    return WAIT.map(([lx, lz]) => inStall(m, lx, lz)).filter((p) => Math.abs(at(p.x, p.z) - y0) < 0.1 && this.h.clear(p.x, y0 + 0.4, p.z) && (!f || Math.hypot(f.x - p.x, f.z - p.z) > 2.3));
  }
  private crowd(list: Job[]) {
    const m = this.h.market!, spots = this.places();
    return new Folk(this.h.scene.heightAt, list.slice(0, spots.length).map((j, i) => {
      const at = spots[i]!, face = (m.yaw ?? 0) + 0.5 - i * 0.4;
      return { look: this.look(j), name: j.who!, talk: () => this.riderTalk(j), steps: [{ go: [[at.x, at.z]], act: "stand", secs: 8 + i, face }, { go: [[at.x, at.z]], act: "stand", secs: 5, face: face + 0.9 }] };
    }));
  }
  private riderTalk(j: Job): Talk {
    const there = this.landed.includes(j), bye = [{ label: there ? "👋 Take care!" : "👍 I'll fetch the boat", act: "close" as const }];
    return { name: j.who!, role: "Passenger", icon: "🧳", start: "hi", nodes: { hi: { text: there ? `Thank you for bringing me! I came ${j.why}, and here I am.`
      : `I'm going to ${name(j.to)} ${j.why}. I have to be there ${this.when(j.by)}. Bring your boat to this quay and I'll step aboard.`, choices: bye } } };
  }
  /** a passenger's place in the boat */
  private sit(b: Boat, j: Job, i: number, dt: number) {
    const s = PLACES[b.spec.id ?? ""]?.[i]; if (!s) return null;
    let c = this.men.get(j.id); if (!c) this.men.set(j.id, (c = new Character(this.look(j))));
    if (s.sit) {
      const oy = s.y! - 0.45, o = b.world(s.x, oy, s.z), cs = Math.cos(s.yaw), sn = Math.sin(s.yaw);
      const ax = (x: number, y: number, z: number) => { const p = b.world(s.x + x, oy + y, s.z + z); return [p[0]! - o[0]!, p[1]! - o[1]!, p[2]! - o[2]!]; };
      // (their right, up and back: facing the bow that is her +z, +y and −x)
      c.update({ act: "sit", x: 0, y: 0, z: 0, yaw: 0, speed: 0, frame: { m: [...ax(sn, 0, cs), ...ax(0, 1, 0), ...ax(-cs, 0, sn)], t: [o[0]!, o[1]!, o[2]!] }, seatY: 0.45 }, dt);
    } else {
      const [x, y, z] = b.world(s.x, s.y ?? b.deckY, s.z);
      c.update({ act: "stand", x: x!, y: y!, z: z!, yaw: b.faceBow + s.yaw, speed: 0 }, dt);
    }
    return c.mesh;
  }
  talkerNear(x: number, z: number, reach?: number): Talker | null { return this.folk?.talkerNear(x, z, reach) ?? null; }
  talkerUnder(eye: readonly number[], dir: readonly number[], reach?: number): Talker | null { return this.folk?.talkerUnder(eye, dir, reach) ?? null; }
  listen(id: number, at: { x: number; z: number } | null) { this.folk?.listen(id, at); }

  // ── goods ──
  private boxesNear() { const m = this.h.market; return m ? this.h.stores.boxes.filter((b) => b !== this.h.stores.carried && Math.hypot(b.x - m.x, b.z - m.z) < GOODS_NEAR) : []; }
  private get depot() { return this.h.depot() ? this.h.network().at(this.h.isle).items : null; }
  private holds(): { items: Record<string, number> }[] { const sh = this.h.shipAtQuay(); return [...this.boxesNear(), ...(sh ? [...sh.hold, ...sh.deckLoad, ...(sh.well ? [sh.well] : [])] : []), ...this.h.carts().flatMap((w) => w.load.filter((b) => !b.tag))]; }
  /** how many of a job's things are here to hand over */
  private here(j: { item?: string }) { return Math.floor(this.h.bag()[j.item!] ?? 0) + this.holds().reduce((a, b) => a + Math.floor(b.items[j.item!] ?? 0), 0) + Math.floor(this.depot?.[j.item!] ?? 0); }
  /** take n of a thing from the bag, then the containers by the stall, then the ship, then your warehouse here */
  private use(k: string, n: number) {
    for (const from of [this.h.bag(), ...this.holds().map((b) => b.items)]) {
      const m = Math.min(n, Math.floor(from[k] ?? 0)); if (m <= 0) continue;
      from[k]! -= m; if (from[k]! < 1e-6) delete from[k]; n -= m;
    }
    this.h.bagChanged(); this.h.stores.touch(); this.h.shipAtQuay()?.cargoChanged();
    for (const w of this.h.carts()) w.sell(new Set(w.load.filter((b) => !b.tag && !Object.keys(b.items).length))); // (a crate handed over whole goes with what was in it)
    if (n > 0) this.h.fromDepot(k, n);
  }
  /** other people's goods without a job go back to them, with the crates they came in */
  sweep() {
    if (visit.on) return;
    const live = new Set(this.jobs.active.map((j) => j.item)), stray = (items: Record<string, number>) => Object.keys(items).filter((k) => isParcel(k) && !live.has(k));
    const bag = this.h.bag(), mine = stray(bag); for (const k of mine) delete bag[k];
    if (mine.length) this.h.bagChanged();
    /** (true: nothing but such goods was in it, so the container goes too) */
    const empty = (c: { items: Record<string, number> }) => { const l = stray(c.items); for (const k of l) delete c.items[k]; return l.length > 0 && !Object.keys(c.items).length; };
    const st = this.h.stores; let touched = false;
    for (const b of [...st.boxes]) { const had = stray(b.items).length; if (empty(b)) st.remove(b); touched ||= had > 0; }
    if (touched) st.touch();
    const sh = this.h.ship();
    if (sh && [...sh.hold, ...sh.deckLoad].some((c) => stray(c.items).length)) {
      // (from the top of each stack down: a crate with something still on it stays, empty)
      for (const { c } of [...sh.loads].sort((p, q) => q.at[1] - p.at[1])) if (empty(c) && !sh.piled(c)) sh.take(c);
      sh.cargoChanged();
    }
  }
  /** crates for you (a job's, or bought at the stall), set out on the quay beside the board (stacked when the quay is full) */
  setOut(k: string, n: number, kind: Box["kind"] = "crate") {
    const m = this.h.market!, st = this.h.stores, y0 = this.h.scene.heightAt(m.x, m.z), H = BOX_SIZE[kind].h;
    for (let left = n; left > 0; left -= CRATE_FILL) {
      let put = false;
      for (let up = 0; up < 3 && !put; up++) for (const [lx, lz] of QUAY) {
        const p = inStall(m, lx, lz), y = this.h.scene.heightAt(p.x, p.z), on = st.boxes.filter((b) => Math.hypot(b.x - p.x, b.z - p.z) < 0.7);
        if (Math.abs(y - y0) > 0.1 || !this.h.clear(p.x, y + 0.3 + up * H, p.z) || on.length !== up || on.some((b) => b.kind !== kind || !b.items[k])) continue;
        st.add({ kind, x: p.x, y: y + up * H, z: p.z, yaw: m.yaw ?? 0, items: { [k]: Math.min(left, CRATE_FILL) } }); put = true; break;
      }
      if (!put) { const bag = this.h.bag(); bag[k] = (bag[k] ?? 0) + Math.min(left, CRATE_FILL); this.h.bagChanged(); } // (no room at all: into your bag)
    }
  }

  // ── words ──
  private when(w: When) {
    const n = Math.floor(w.day) - Math.floor(this.h.clock().day);
    return `by ${hourText(w.hour)} ${n <= 0 ? "today" : n === 1 ? "tomorrow" : `in ${n} days`}`;
  }
  private title(j: Job) {
    if (j.kind === "passenger") return `Take ${j.who} to ${name(j.to)}`;
    if (j.kind === "crates") return `${j.n! / CRATE_FILL} crate${j.n! > CRATE_FILL ? "s" : ""} of ${j.item!.toLowerCase()} to ${name(j.to)}`;
    return j.kind === "errand" ? `${j.item} to ${name(j.to)}` : `${j.n} × ${label(j.item!)} for ${name(j.to)}`;
  }
  private iconFor(j: Job) { return j.kind === "passenger" ? "🧳" : icon(j.item!); }
  private fest(j: Job) { const f = FESTS.find((x) => x.id === j.fest); return f ? `${f.icon} ${f.name} · ` : ""; }

  // ── taking and finishing ──
  /** why you can't take a job now ("" when you can) */
  private bar(j: Job) {
    if (visit.on) return "Your host takes the jobs";
    if (this.jobs.active.length >= MOST) return `You have ${MOST} jobs already: finish one first`;
    if (this.jobs.clash(j)) return `Finish your other job with ${label(j.item!).toLowerCase()} first`;
    const cls = classOf(this.h.shipClass()), far = seaFor(j.from, j.to) > (cls?.seaworthy ?? 0);
    if (j.kind === "crates" && !(cls && cls.crates + cls.deckCrates)) return `Needs a boat that carries ${j.n! / CRATE_FILL} crate${j.n! > CRATE_FILL ? "s" : ""}`;
    if ((j.kind === "crates" || j.kind === "passenger") && far) return "Needs a trading cog or bigger: the sea is rough on the way";
    return "";
  }
  private take(j: Job) {
    if (this.bar(j) || !this.jobs.open([j]).length) return;
    this.jobs.add(j); this.h.event("job");
    if (j.kind === "errand") { const bag = this.h.bag(); bag[j.item!] = (bag[j.item!] ?? 0) + j.n!; this.h.bagChanged(); }
    if (j.kind === "crates") this.setOut(j.item!, j.n!);
    this.h.cheer();
    this.h.say(j.kind === "passenger" ? `🧳 ${j.who} waits by the board: bring your boat to the quay` : j.kind === "crates" ? `${icon(j.item!)} The crates are on the quay: load them aboard` : j.kind === "errand" ? `${icon(j.item!)} The ${j.item!.toLowerCase()} is in your bag` : `${icon(j.item!)} Bring them to ${name(j.to)}'s market`, 3.4);
    this.h.refresh();
  }
  private handOver(j: Job) {
    if (visit.on || !this.jobs.active.includes(j) || j.to !== this.h.isle || this.here(j) < j.n!) return;
    const was = repOf(this.jobs.rep[j.to] ?? 0);
    if (!isParcel(j.item!)) this.use(j.item!, j.n!);
    this.jobs.end(j, true); this.sweep(); // (their own goods go with the crates they came in)
    this.priced = ""; this.price();
    const now = repOf(this.jobs.rep[j.to] ?? 0);
    this.h.delivered(j.pay); this.h.pay(j.pay); this.h.cheer();
    this.h.say(now !== was ? `+${j.pay} 🪙 · ${now.name} on ${name(j.to)}: the market pays you ${Math.round(now.add * 100)}% more` : `📜 Delivered! +${j.pay} 🪙`, 3.2);
    this.h.refresh();
  }
  private drop(j: Job) { this.jobs.end(j, false); this.sweep(); this.h.say("📜 You gave the job back", 1.8); this.h.refresh(); }

  // ── the panels' rows ──
  /** by the notice board */
  near(x: number, z: number) { const m = this.h.market; if (!m || !this.h.jobs) return false; const b = inStall(m, BOARD.x, BOARD.z + 0.6); return Math.hypot(b.x - x, b.z - z) < 1.6; }
  /** the jobs you have; with `board`, what this island offers too */
  rows(board: boolean): Row[] {
    const isle = this.h.isle, { day, hour } = this.h.clock(), rows: Row[] = [], none = () => {};
    for (const j of this.jobs.active) {
      const at = j.to === isle && !!this.h.market && board, left = `${this.fest(j)}${this.when(j.by)}`;
      if (j.kind === "passenger") { rows.push({ icon: "🧳", name: this.title(j), sub: `${j.boat ? `Aboard your ${classOf(j.boat)?.name.toLowerCase() ?? "boat"}: sail to the quay there` : `Waiting at ${name(j.from)}: bring your boat to the quay`} · ${j.pay} 🪙 · ${left}`, btn: "Give up", ok: !visit.on, go: () => this.drop(j) }); continue; }
      const n = Math.min(j.n!, this.here(j)), ready = at && n >= j.n!;
      rows.push({ icon: this.iconFor(j), name: this.title(j), sub: `${at ? `${n} of ${j.n} here · ` : ""}${j.pay} 🪙 · ${left}`, btn: ready ? "Hand over" : "Give up", ok: !visit.on, go: () => (ready ? this.handOver(j) : this.drop(j)) });
    }
    if (rows.length) rows.unshift({ icon: "📜", name: "Your jobs", sub: "Goods count in your bag, in crates by the stall, in your ship at the quay and in your warehouse here", btn: "", ok: false, go: none });
    rows.unshift(...this.greatRows(board));
    rows.push(...this.contractRows(board));
    if (!this.h.jobs) return this.orders(board, rows);
    if (!board || !TRADING.includes(isle)) { if (!rows.length) rows.push({ icon: "📜", name: "No jobs yet", sub: "Look at the notice board beside any market stall", btn: "", ok: false, go: none }); return rows; }
    const list = this.jobs.open(offers(isle, day, hour, this.dist)), rep = this.jobs.rep[isle] ?? 0, r = repOf(rep);
    rows.push({ icon: "📌", name: `On the board · ${r.name}`, sub: r.add ? `This market pays you ${Math.round(r.add * 100)}% more for your good name here` : "Do a few jobs for this island and its market pays you more", btn: "", ok: false, go: none });
    for (const j of list) {
      const bar = this.bar(j), what = j.kind === "passenger" ? `Going ${j.why}` : j.kind === "supply" ? (j.to === isle ? "Bring them here" : `Bring them to the market there`) : j.kind === "errand" ? "Goes in your bag" : "Waiting on the quay";
      rows.push({ icon: this.iconFor(j), name: this.title(j), sub: `${this.fest(j)}${bar || what} · ${this.when(j.by)}`, btn: `Take ${j.pay} 🪙`, ok: !bar, go: () => this.take(j) });
    }
    if (!list.length) rows.push({ icon: "📌", name: "Nothing left today", sub: "New notes go up every morning", btn: "", ok: false, go: none });
    rows.push(...this.greatOffers(), ...this.contractOffers());
    return rows;
  }
  /** where the town's own board has the day's work (errands.ts), this is only for what is bigger: great orders and contracts */
  private orders(board: boolean, rows: Row[]): Row[] {
    const isle = this.h.isle, none = { btn: "", ok: false, go: () => {} };
    if (!board || !TRADING.includes(isle)) { if (!rows.length) rows.push({ icon: "🤝", name: "No orders or contracts yet", sub: `Ask at any market, under ${JOBS}`, ...none }); return rows; }
    const r = repOf(this.rep(isle));
    rows.push({ icon: "⭐", name: `${r.name} in ${name(isle)}`, sub: r.add ? `This market pays you ${Math.round(r.add * 100)}% more for your good name here` : "Do a few jobs off this town's notice board and its market pays you more", ...none });
    rows.push(...this.greatOffers(), ...this.contractOffers());
    return rows;
  }
  // ── great orders (game/orders.ts) ──
  /** those you have taken on, thing by thing: what is still wanted, and handing over what is here */
  private greatRows(board: boolean): Row[] {
    const rows: Row[] = [];
    for (const o of this.great.active) {
      const g = greatOf(o.id)!, at = g.isle === this.h.isle && board && !!this.h.market;
      rows.push({ icon: g.icon, name: g.name, sub: `${name(g.isle)} · ${this.share(o)}% there · ${o.pay} 🪙 when it's all in · ${this.when(o.by)}`, btn: at ? "Give up" : "", ok: !visit.on, go: () => this.giveUp(o) });
      for (const l of o.lines) {
        const left = l.n - l.got, n = at ? Math.min(left, this.here(l)) : 0;
        rows.push({ icon: left ? icon(l.item) : "✅", name: `${label(l.item)} · ${l.got} of ${l.n}`, sub: !left ? "All brought" : at ? (n ? `${n} here with you` : "None here: your bag, your ship at the quay, crates by the stall and your warehouse count") : `${left} still to bring`, btn: n ? `Give ${n}` : "", ok: n > 0 && !visit.on, go: () => this.bring(o, l) });
      }
    }
    return rows;
  }
  /** how much of it has been brought, in percent */
  private share(o: Great) { return Math.floor((o.lines.reduce((a, l) => a + l.got / l.n, 0) / o.lines.length) * 100); }
  /** those this island asks for */
  private greatOffers(): Row[] {
    if (!GREAT.some((g) => g.isle === this.h.isle)) return [];
    const isle = this.h.isle, ranks = this.h.ranks(), size = sizeFor(ranks), none = { btn: "", ok: false, go: () => {} }, full = this.great.active.length >= MOST_GREAT;
    const rows: Row[] = [{ icon: "🎪", name: `Great orders · ${this.great.kinds} of ${GREAT.length} done`, sub: size < 0 ? `For those who can fish, farm and trade: open when your three ranks add up to ${WANTED} (now ${ranks})` : "Feasts and big deliveries that need all three: fish, farm and trade. Bring them bit by bit", ...none }];
    if (size < 0) return rows;
    const list = this.great.offers(isle, this.h.clock(), size);
    for (const o of list) {
      const g = greatOf(o.id)!, gift = this.great.done[g.id] ? "" : " · a gift for your home";
      rows.push({ icon: g.icon, name: `${g.name}${SIZES[o.size]!.name ? ` · ${SIZES[o.size]!.name}` : ""}`, sub: `${visit.on ? "Your host takes them on" : full ? `You have ${MOST_GREAT} already: finish one first` : `${g.tell}. ${o.lines.map((l) => `${l.n} ${label(l.item).toLowerCase()}`).join(", ")}`} · ${this.when(o.by)}${gift}`, btn: `Take ${o.pay} 🪙`, ok: !visit.on && !full, go: () => {
        if (visit.on || this.great.active.length >= MOST_GREAT || !this.great.offers(isle, this.h.clock(), size).some((x) => x.id === o.id)) return;
        this.great.take(o, this.h.clock().day); this.h.event("great"); this.h.cheer(); this.h.say(`${g.icon} ${g.name}: it's yours to bring. See ☰ ▸ ${JOBS} for what is wanted`, 3.4); this.h.refresh();
      } });
    }
    if (!list.length) rows.push({ icon: "🎪", name: "None here just now", sub: `Festivals ask for their table a few days before. Other islands may have one`, ...none });
    return rows;
  }
  private bring(o: Great, l: GreatLine) {
    const g = greatOf(o.id)!, n = Math.min(l.n - l.got, this.here(l));
    if (visit.on || !this.great.active.includes(o) || g.isle !== this.h.isle || !this.h.market || n <= 0 || later(this.h.clock(), o.by)) return;
    this.use(l.item, n);
    if (!this.great.bring(o, l, n)) { this.h.event("bring"); this.h.cheer(); this.h.say(`${icon(l.item)} ${n} ${label(l.item).toLowerCase()} handed over · ${g.icon} ${this.share(o)}% there`, 2); this.h.refresh(); return; }
    const first = this.great.finish(o), gift = first ? this.h.gift(g.gift) : "";
    this.jobs.rep[g.isle] = (this.jobs.rep[g.isle] ?? 0) + 4; this.jobs.save(); this.priced = "";
    this.h.delivered(o.pay, true); this.h.pay(o.pay); this.h.feasted(); this.h.cheer();
    this.h.say(`${g.icon} ${g.done}! +${o.pay} 🪙${gift ? ` · ${gift}` : ""}${g.fest ? " · See it on the table at the festival" : ""}`, 5); this.h.refresh();
  }
  private giveUp(o: Great) { if (visit.on || !this.great.active.includes(o)) return; const { g, pay } = this.great.end(o); this.short(g.icon, g.name, "is given up", pay); }
  private short(i: string, what: string, how: string, pay: number) { if (pay) this.h.pay(pay); this.h.say(`${i} ${what} ${how}${pay ? `. They pay you for what you brought: +${pay} 🪙` : ""}`, 3.6); this.h.refresh(); }

  // ── standing contracts (game/network.ts) ──
  private whenDay(day: number) { return this.when({ day, hour: BY }); }
  /** the contracts you have */
  private contractRows(board: boolean): Row[] {
    const net = this.h.network(), now = this.h.clock(), isle = this.h.isle; if (!net.contracts.length) return [];
    const rows: Row[] = [{ icon: "🤝", name: `Your contracts · ${net.contracts.length} of ${mostContracts(this.h.trader())}`, sub: `Every delivery in a row pays ${KEPT * 100}% more, up to 25%. Miss two running and it's off`, btn: "", ok: false, go: () => {} }];
    for (const c of net.contracts) {
      const at = c.isle === isle && board && !!this.h.market, open = openNow(c, now), have = at ? Math.min(c.n, this.here(c)) : Math.floor(this.h.depot(c.isle) ? net.at(c.isle).items[c.item] ?? 0 : 0), ready = at && open && have >= c.n;
      const stock = at ? `${have} of ${c.n} here · ` : this.h.depot(c.isle) ? `${have} in your warehouse there · ` : "";
      rows.push({ icon: icon(c.item), name: `${c.n} × ${label(c.item)} to ${name(c.isle)}`, sub: `${stock}${payOf(c)} 🪙 · ${open ? this.whenDay(c.due) : `this round is done, next ${this.whenDay(c.due)}`} · ${c.done} of ${RUNS} made${c.kept > 1 ? ` · ${c.kept} in a row` : ""}${c.missed ? " · ⚠️ missed the last one" : ""}`,
        btn: ready ? "Hand over" : at ? "Give up" : "", ok: !visit.on, go: () => (ready ? this.deliverHere(c) : this.leaveContract(c)) });
    }
    return rows;
  }
  /** those this island offers */
  private contractOffers(): Row[] {
    const net = this.h.network(), isle = this.h.isle, day = this.h.clock().day, tier = this.goodName(), rank = this.h.trader(), most = mostContracts(rank), rows: Row[] = [];
    const why = most < 1 ? `For traders of ${RANKS.trader.names[2]} rank and up` : tier < 1 ? setting.lake ? "For traders they know: do two jobs off this town's notice board first" : "For traders they know: do two jobs for this island first" : "";
    rows.push({ icon: "🤝", name: "Standing contracts", sub: why || `The same goods every ${EVERY} days, ${RUNS} times, at a price that never eases`, btn: "", ok: false, go: () => {} });
    if (why) return rows;
    const list = net.offers(isle, day, tier), full = net.contracts.length >= most;
    for (const c of list) rows.push({ icon: icon(c.item), name: `${c.n} × ${label(c.item)} every ${EVERY} days`, sub: visit.on ? "Your host signs the contracts" : full ? `You have ${most} running: a higher trader rank can keep more` : `${RUNS} deliveries here, the first ${this.whenDay(Math.floor(day) + EVERY)}. ${c.pay} 🪙 each time, and more for every one in a row`,
      btn: `Sign ${c.pay} 🪙`, ok: !visit.on && !full, go: () => {
        if (visit.on || net.contracts.length >= mostContracts(this.h.trader()) || !net.offers(isle, day, tier).some((o) => o.id === c.id)) return;
        net.sign({ ...c, due: Math.floor(this.h.clock().day) + EVERY }); this.h.event("contract"); this.h.cheer(); this.h.say(`🤝 Signed: ${c.n} ${label(c.item).toLowerCase()} here every ${EVERY} days`, 3); this.h.refresh();
      } });
    if (!list.length) rows.push({ icon: "🤝", name: "None open just now", sub: "New ones go up every few days", btn: "", ok: false, go: () => {} });
    return rows;
  }
  private deliverHere(c: Contract) {
    const net = this.h.network();
    if (visit.on || !net.contracts.includes(c) || c.isle !== this.h.isle || !openNow(c, this.h.clock()) || this.here(c) < c.n) return;
    this.use(c.item, c.n); const d = net.deliver(c); this.kept([{ c, what: d.over ? "over" : "sent", pay: d.pay }]);
  }
  private leaveContract(c: Contract) { if (visit.on) return; this.h.network().leave(c); this.h.say("🤝 You ended the contract", 1.8); this.h.refresh(); }
  /** contracts delivered or missed: the pay, the good name, and a word about it */
  kept(words: Word[]) {
    if (!words.length) return;
    let pay = 0; const says: string[] = [];
    for (const w of words) {
      const what = `${label(w.c.item).toLowerCase()} to ${name(w.c.isle)}`; pay += w.pay;
      if (w.what === "over") { this.jobs.rep[w.c.isle] = (this.jobs.rep[w.c.isle] ?? 0) + 2; this.jobs.save(); this.priced = ""; }
      says.push(w.what === "sent" ? `🤝 ${w.c.n} ${what}: +${w.pay} 🪙` : w.what === "over" ? `🤝 The last ${what}: +${w.pay} 🪙, and your good name there grows` : w.what === "missed" ? `⚠️ No ${what} this time: one more miss and the contract is off` : `🤝 Your contract for ${what} is off`);
    }
    if (pay) { this.h.delivered(pay, true); this.h.pay(pay); this.h.cheer(); }
    this.h.say(says.length > 2 ? `${says[0]} · and ${says.length - 1} more` : says.join(" · "), 3.6); this.h.refresh();
  }
  /** the first line of the Sell tab: what this island wants today */
  wantRow(): Row | null {
    if (!this.h.market || !TRADING.includes(this.h.isle)) return null;
    return { icon: "📈", name: "Pays more here today", sub: this.wantText(this.h.isle, 6), btn: TRADING.length > 1 ? "All islands" : "Why?", ok: true, go: () => this.h.prices() };
  }
  private wantText(isle: string, most: number) {
    const { day, hour } = this.h.clock(), w = wants(isle, day, hour), one = (x: Want) => `${x.item === "preserved" ? "🫙 Jars and dried food" : `${icon(x.item)} ${x.item}`} ${percent(x.by)}`;
    return w.up.slice(0, most).map(one).join(" · ");
  }
  /** every island's wants, for planning a trip */
  priceRows(): Row[] {
    const { day, hour } = this.h.clock();
    return TRADING.map((isle) => {
      const w = wants(isle, day, hour), why = [`short of ${label(w.short).toLowerCase()} today`, ...(w.fest ? [`getting ready for the ${w.fest.name}`] : [])];
      return { icon: { porto: "🏛", skerry: "🐟", highfield: "🌾", vinara: "🍇" }[isle] ?? (setting.lake ? "🏘️" : "🏝"), name: `${name(isle)}${isle === this.h.isle ? " · you are here" : ""}`,
        sub: `${this.wantText(isle, 8)}. Pays less: ${w.down.map((x) => label(x.item).toLowerCase()).join(", ")}. It's ${w.season.name.toLowerCase()} and ${w.season.why}. ${why.join(", ").replace(/^./, (c) => c.toUpperCase())}.${this.h.tomorrow() ? ` 🔮 Tomorrow: short of ${label(shortOf(isle, Math.floor(day) + 1)).toLowerCase()}.` : ""}`, btn: "", ok: false, go: () => {} };
    });
  }
  /** a word beside a thing in the Sell tab: what is special about its price here, or where it sells better */
  priceNote(k: string) {
    const { day, hour } = this.h.clock(); if (!TRADING.includes(this.h.isle) || isParcel(k)) return "";
    const m = this.h.market?.prices, here = (m?.[k] ?? m?.["*"] ?? 1) / (m?.["*"] ?? 1), best = bestIsle(k, day, hour, this.eased(k)), had = this.h.trade().share(this.h.isle, k, day + hour / 24);
    return `${here > 1.05 ? ` · ▲ ${percent(here)} here` : here < 0.95 ? ` · ▼ ${percent(here)} here` : ""}${had < 0.97 ? ` · they've had plenty from you: ${percent(had)}` : ""}${best.isle !== this.h.isle && best.by > here * had * 1.1 ? ` · best in ${name(best.isle)} (${percent(best.by)})` : ""}`;
  }
  /** how much of its price each island still pays for a thing after what you sold it (game/trade.ts) */
  private eased(k: string) { const { day, hour } = this.h.clock(); return (isle: string) => this.h.trade().share(isle, k, day + hour / 24); }
  /** the steps of your good name here: 0 a new face */
  goodName(isle = this.h.isle) { return REP.indexOf(repOf(this.rep(isle))); }
  /** the other island your boat can reach that pays most for a crate of a thing now, and about how much */
  bestSale(k: string) {
    const { day, hour } = this.h.clock(), sea = classOf(this.h.shipClass())?.seaworthy ?? 0, others = TRADING.filter((i) => i !== this.h.isle), near = others.filter((i) => seaFor(this.h.isle, i) <= sea);
    const all = (near.length ? near : others).map((isle) => ({
      name: name(isle), pays: this.h.trade().cargo(isle, { x: 0, z: 0, name: isle, prices: pricesNow(isle, day, hour, this.bonus(isle)) }, [{ items: { [k]: CRATE_FILL } }], day + hour / 24) }));
    return all.sort((a, b) => b.pays - a.pays)[0]!;
  }
  /** a job due here, or running out of time, for the strip at the top of the screen */
  chips() {
    const now = this.h.clock();
    return this.jobs.active.filter((j) => j.to === this.h.isle || (j.by.day - now.day) * 24 + j.by.hour - now.hour < 6).slice(0, 2)
      .map((j) => ({ icon: this.iconFor(j), name: j.kind === "passenger" ? j.who! : label(j.item!), left: 0, text: `· ${name(j.to)} ${this.when(j.by)}` }))
      // (and a contract running out of time, with too little for it in the warehouse there)
      .concat(this.h.network().contracts.filter((c) => (c.due - now.day) * 24 + BY - now.hour < 12 && !(this.h.depot(c.isle) && (this.h.network().at(c.isle).items[c.item] ?? 0) >= c.n)).slice(0, 1)
        .map((c) => ({ icon: icon(c.item), name: `${c.n} ${label(c.item)}`, left: 0, text: `· ${name(c.isle)} ${this.whenDay(c.due)}` })));
  }
}
/** the parcels' pictures for the bag */
export const PARCEL_ICONS = Object.fromEntries(Object.entries(PARCELS).map(([k, p]) => [k, p.icon]));
