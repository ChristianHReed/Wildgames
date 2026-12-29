/**
 * Playing online: friends on other devices and other networks (Wi-Fi, mobile data) play in one world. Built this
 * way: the host makes up a quick word and friends type it. A friend's device knocks at the public message services the
 * word points to (farm/meet.ts) until the host's answers, and the two swap connection codes there. From then on they
 * talk directly over WebRTC (farm/net.ts); if no direct path opens in ten seconds, the game goes through the message
 * services instead, encrypted. The host's device is the room: up to three friends join it, and everything they say
 * goes through it to the others.
 *
 * What is shared, and who keeps it:
 *  - The world is the host's. A friend who joins is sent the host's game (every `cozy-` key, as a save slot holds
 *    it) and plays a copy of it; their own game is put by untouched (game/saves.ts `beginVisit`) and comes back when
 *    they leave, or the next time the page opens.
 *  - One household, as at one screen (farm/coop.ts): the host's game keeps the purse and the bag. A friend's device
 *    sends what changed in its purse and bag (coins earned, fish caught, seeds used); the host adds it up and sends the
 *    totals back. Land, boats and upgrades are bought by the host.
 *  - The clock, the season and the weather are the host's, sent every two seconds.
 *  - What a tap does to the shared world (picking, digging, watering, planting, hauling a pot, beach finds) is sent
 *    to everyone and done again there by a stand-in where that player stood, so the gardens match on every device.
 *  - Each player sends how their character stands, walks, rows, sails, fishes or cooks (the character's pose state,
 *    farm/character.ts AvatarState) ten times a second while it changes, about 200 bytes each, and once a second while
 *    it doesn't. Everyone draws the others' characters from that, eased between updates. A boat a friend sits in
 *    follows them on everyone else's screen.
 *  - An emote (farm/emotes.ts) is part of that pose. What friends say to each other (farm/social.ts) goes to everyone in
 *    the room as it is written, is shown, and is kept nowhere.
 *  - Other things a game shares (The Realm's horses, wagons, wild animals, shelves) are parts (farm/scene.ts NetPart):
 *    what changed in each is sent as it changes. Someone who sits on one is drawn on this device's own copy of it.
 *  - Players on another island of the chain are not drawn; their taps there don't touch this island.
 */
import { groundAt } from "./mover";
import { Character, type AvatarState } from "./character";
import { Player } from "./player";
import { savedLook, randomLook, type Look } from "./looks";
import type { Scene, Game, NetBoat, NetPart, Friend } from "./scene";
import type { World } from "./world";
import { canConnect, invite, join, type Link } from "./net";
import { Meeting, cleanWord, randomId, relayLink, type Note } from "./meet";
import { SEATS } from "./coop";
import { emoteOf, type EmoteId } from "./emotes";
import { cleanChat } from "./social";
import * as saves from "../game/saves";
import { setting } from "../game/setting";

/** both ends must run the same game: the messages and the save's shape change between versions */
const VERSION = 15;
/** players in one room: the host and three friends (each draws the others' characters: kept small for phones) */
export const MAX_ONLINE = 4;
const SEND_HZ = 10;

type Spot = { x: number; y: number; z: number; yaw: number };
/** how to build an island of the chain by its id (the page gives it: island/app.ts, medieval/app.ts), to start at `at`. Asked first
 * without a place, for whether this page has it at all; the second time the host's save is in place and may be read */
let isleScene: ((id: string, at?: Spot) => Scene | boolean) | null = null;
export const setOnlineIsles = (f: (id: string, at?: Spot) => Scene | boolean) => { isleScene = f; };
/** (words said on screen, in this game's terms) */
const T = (s: string) => setting.words(s);

/** how high over its frame's origin the head's top is, for someone placed by a frame (in a boat, on a bench, in bed) */
export const seatedHead = (s: AvatarState) => (s.seatY === undefined ? 1.25 : s.seatY + 1.15);

/** another player, as this device draws them */
export class Remote {
  avatar: Character; v = 0;
  /** the last pose state heard, and the place it is eased toward */
  st: AvatarState | null = null; place = ""; boat: NetBoat | null = null;
  cur = { x: 0, y: 0, z: 0, yaw: 0, t: [0, 0, 0] as number[] }; fresh = true;
  /** a stand-in for their taps on the shared world */
  stand: Player | null = null; feel: Character["ground"] = null; standIn: World | null = null;
  /** what they sit on, and whether nothing can hurt them now */
  on: Friend["on"] = null; safe = false;
  /** the emote they are doing, its clock run on here between updates */
  emote: { id: EmoteId; t: number } | null = null;
  /** when they last said something (ms): a flood of messages is cut off */
  talk: number[] = [];
  constructor(public seat: number, public name: string, public look: Look) { this.avatar = new Character(look); }
}

/** a change to the world itself (the engine's cells), as one player made it: done again on every device on that island */
export type Edit = { k: "chop"; e: number[]; d: number[]; r: number } | { k: "slash"; e: number[]; d: number[]; n: number[] }
  | { k: "mow"; x: number; z: number; yaw: number; reach: number } | { k: "region"; kind: "break" | "place"; r: [number, number, number, number, number, number]; rgb: [number, number, number] }
  | { k: "shot"; e: number[]; d: number[]; v: number }; // (an arrow let go: seen in flight by everyone)
const EDITS = ["chop", "slash", "mow", "region", "shot"];

type Host = {
  game(): Game | null; player(): Player; world(): World;
  /** the scene played now (its name), to tell who is on the same island */
  place(): string;
  /** how player 1's character stands now (null before the first frame) */
  state(): AvatarState | null;
  travel(next: Scene, at: { x: number; y: number; z: number; yaw: number }): void;
  /** do a friend's change to the world's cells here */
  edit(op: Edit): void;
  /** a friend said something, a friend began an emote, or news of the visit (who came and went) */
  said(seat: number, name: string, text: string): void;
  emoted(seat: number, id: EmoteId): void;
  news(text: string): void;
};
/** a friend may say this many things in this many ms */
const TALK_MAX = 8, TALK_MS = 6000;
type Purse = { coins: number; bag: Record<string, number> };

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", text = "") => { const n = document.createElement(tag); n.className = cls; n.textContent = text; return n; };
/** every number to 3 decimals (a millimetre, a milliradian): about half the bytes of a pose */
const trim = (o: unknown): unknown => typeof o === "number" ? Math.round(o * 1000) / 1000 : Array.isArray(o) ? o.map(trim)
  : o && typeof o === "object" ? Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, trim(v)])) : o;
const WORDS = ["gull", "tide", "kelp", "cove", "reef", "dune", "mast", "oar", "skiff", "pier", "wave", "fig", "olive", "pine", "crab", "squid"];
const num = (v: unknown, d = 0) => (typeof v === "number" && isFinite(v) ? v : d);

export class Online {
  role: "off" | "host" | "guest" = "off";
  /** this device's seat (0 the host) and the others, by seat */
  seat = 0;
  remotes = new Map<number, Remote>();
  private links = new Map<number, Link>(); // (the host: one per friend)
  private hostLink: Link | null = null; // (a friend: the link to the host)
  private word: string | null = null;
  /** the meeting place of the word (kept open by the host while playing, and by a friend whose game goes through it) */
  private meet: Meeting | null = null;
  /** the host: friends who knocked, by their id */
  private callers = new Map<string, Caller>();
  /** a friend: ends the attempt to join in progress */
  private quitJoin: (() => void) | null = null;
  /** what was typed in the two boxes (the panel is drawn again as things happen), and which way the game is going */
  private typed = { host: "", join: "" }; private through = "";
  private panel: HTMLElement; private tagBox: HTMLElement; private status = "";
  private sendT = 0; private lastSent = ""; private quietT = 0; private clockT = 0; private purseT = 0; private purseSent = "";
  /** a friend: the purse as last agreed with the host (what changed since is sent) */
  private base: Purse | null = null;
  /** a friend, while the host's world is being built here: messages wait till it is */
  private arriving = false;
  /** what the boxes and the boats' cargo were last told as (only what changes is sent); the host's last purse totals */
  private boxSig = new Map<number, string>(); private holdSig = new Map<string, string>(); private shareT = 0;
  private lastHH: Purse | null = null;
  /** the parts (NetPart): what each field was last told or heard as; the host: fields a friend changed, to be told once more to everyone */
  private partSig = new Map<string, string>(); private partT = 0; private again = new Map<string, number>();
  /** a friend: how long the host has been on another island (a missed move asks for the world again) */
  private apartT = 0;
  /** a friend: who was here is known (the next new face has just joined) */
  private met = false;
  constructor(private host: Host) {
    this.panel = el("div", "g-glass"); this.panel.id = "online"; document.body.appendChild(this.panel);
    this.panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.panel.addEventListener("keydown", (e) => e.stopPropagation()); // (typing the word doesn't walk)
    this.tagBox = el("div"); this.tagBox.id = "online-tags"; document.body.appendChild(this.tagBox);
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
  }
  get active() { return this.role !== "off"; }
  /** how many friends are in the room now (chat is there only while there are any) */
  get friends() { return this.role === "off" || (this.role === "guest" && !this.hostLink) ? 0 : this.remotes.size; }
  /** say something to everyone in the room */
  tell(text: string) {
    if (!this.friends) return false;
    const msg = { t: "say", s: this.seat, x: text };
    if (this.role === "host") for (const l of this.links.values()) l.send(msg); else this.hostLink!.send(msg);
    return true;
  }
  private nameOf(r: Remote) { return r.name || `${SEATS[r.seat]!.name} player`; }
  get open() { return this.panel.classList.contains("on"); }
  show(on = true) { this.panel.classList.toggle("on", on); if (on) this.draw(); }
  private say(s: string) { if (s === this.status) return; this.status = s; if (this.open) this.draw(); }
  private myName() { return String(savedLook()?.name ?? "").slice(0, 24); }
  private myLook(): Look { return savedLook() ?? randomLook(Math.random); }

  // ── each frame ──
  /** before the game moves on: what I do goes out, and the game learns where the others are */
  frame(dt: number) {
    if (!this.active || this.arriving) return;
    const g = this.host.game(), place = this.host.place();
    // send how I stand, ten times a second while it changes
    if ((this.sendT -= dt) <= 0) {
      this.sendT = 1 / SEND_HZ;
      const st = this.host.state();
      if (st) {
        const a = trim({ ...st, drift: undefined }) as AvatarState, b = g?.net?.myBoat() ?? null, me = g?.net?.mine(), msg = { t: "p", s: this.seat, w: place, a, b: b && trim(b), v: me?.on ?? undefined, q: me?.safe ? 1 : undefined };
        const text = JSON.stringify(msg);
        this.quietT -= 1 / SEND_HZ;
        if (text !== this.lastSent || this.quietT <= 0) { this.lastSent = text; this.quietT = 1; this.toAll(msg); }
      }
    }
    const boats: NetBoat[] = [], folk: Friend[] = [];
    for (const r of this.here()) { folk.push({ seat: r.seat, name: this.nameOf(r), x: r.cur.x, y: r.cur.y, z: r.cur.z, yaw: r.cur.yaw, safe: r.safe, low: !!r.st?.low, ...(r.st?.outfit?.cloak ? { hush: 0.5 } : {}), on: r.on }); if (r.boat) boats.push(r.boat); }
    g?.net?.boats(boats);
    g?.net?.carriers(folk);
    if (g?.net && (this.partT -= dt) <= 0) { this.partT = 0.1; this.shareParts(); }
    // boxes moved, filled or emptied, and boats loaded or sold: what changed goes to the others on this island
    if (g?.net && (this.shareT -= dt) <= 0) { this.shareT = 0.3; this.shareStores(); }
    // a friend kept apart from the host (a move missed): the world is asked for again
    const h0 = this.remotes.get(0);
    if (this.role === "guest" && h0?.st && h0.place !== place) { if ((this.apartT += dt) > 6) { this.apartT = -10; this.hostLink?.send({ t: "sync" }); } }
    else this.apartT = 0;
    if (this.role === "host" && g?.net) {
      if ((this.clockT -= dt) <= 0) { this.clockT = 2; this.toAll({ t: "clk", ...g.net.clock() }); }
      const p = g.net.purse(), text = JSON.stringify(p);
      if ((this.purseT -= dt) <= 0 && (text !== this.purseSent || this.purseT < -5)) { this.purseT = 0.25; this.purseSent = text; this.toAll({ t: "hh", c: p.coins, b: p.bag }); }
    }
    if (this.role === "guest" && g?.net && this.base && (this.purseT -= dt) <= 0) { this.purseT = 0.25; this.flushPurse(); }
  }
  /** once the game has moved everything: the others' characters, eased toward what was heard (or on what they ride) */
  pose(dt: number) {
    if (!this.active || this.arriving) return;
    const parts = this.parts(), me = this.host.player();
    for (const r of this.here()) {
      let s = r.st!; const c = r.cur, k = Math.min(1, dt * 12), on = r.on, seat = on && parts.find((p) => p.id === on.id)?.seatOf?.(on.n, r.seat);
      const far = r.fresh || Math.hypot(s.x - c.x, s.z - c.z) > 6;
      let dy = s.yaw - c.yaw; dy -= Math.round(dy / (Math.PI * 2)) * Math.PI * 2;
      c.x = far ? s.x : c.x + (s.x - c.x) * k; c.y = far ? s.y : c.y + (s.y - c.y) * k; c.z = far ? s.z : c.z + (s.z - c.z) * k; c.yaw = far ? s.yaw : c.yaw + dy * k;
      if (seat) { s = { ...s, frame: seat.frame, seatY: seat.seatY, ...(seat.saddle ? { saddle: seat.saddle } : {}) }; c.t = [...seat.frame.t]; [c.x, , c.z] = seat.frame.t; }
      else if (s.frame) for (let i = 0; i < 3; i++) c.t[i] = far ? s.frame.t[i]! : c.t[i]! + (s.frame.t[i]! - c.t[i]!) * k;
      r.fresh = false;
      const m = r.emote; if (m && !emoteOf(m.id)!.loop) m.t += dt;
      r.feel ??= (x, y, z) => groundAt(this.host.world(), this.host.player().extra, x, y, z);
      r.avatar.ground = Math.hypot(c.x - me.x, c.z - me.z) < 90 ? r.feel : null; // (farther off the land may not be made here)
      try { r.avatar.update({ ...s, emote: m ?? undefined, x: c.x, y: c.y, z: c.z, yaw: c.yaw, frame: s.frame ? { m: s.frame.m, t: [c.t[0]!, c.t[1]!, c.t[2]!] } : undefined }, dt); r.v++; } catch { /* a pose this version can't draw */ }
    }
  }
  // ── the parts ──
  private parts(): NetPart[] { return this.host.game()?.net?.parts() ?? []; }
  /** tell the others what has changed in the parts */
  private shareParts() {
    if (!this.friends) return;
    const w = this.host.place(), now = performance.now();
    for (const [k, t] of this.again) if (now > t) { this.again.delete(k); this.partSig.delete(k); }
    for (const p of this.parts()) {
      const m = p.tell?.(this.seat); if (!m) continue;
      let put: Record<string, unknown> | null = null;
      for (const [k, v] of Object.entries(m)) {
        const x = trim(v), text = JSON.stringify(x), key = `${p.id}.${k}`;
        if (this.partSig.get(key) !== text) { this.partSig.set(key, text); (put ??= {})[k] = x; }
      }
      if (put) this.sure({ t: "st", s: this.seat, w, id: p.id, m: put });
    }
  }
  /** what is here now is what everyone knows (but for what is only mine to tell) */
  private knowParts() {
    this.partSig.clear(); this.again.clear();
    for (const p of this.parts()) if (!p.own) for (const [k, v] of Object.entries(p.tell?.(this.seat) ?? {})) this.partSig.set(`${p.id}.${k}`, JSON.stringify(trim(v)));
  }
  private heardPart(m: any, from: number) {
    const p = this.parts().find((o) => o.id === m.id); if (!p || !m.m || typeof m.m !== "object") return;
    try {
      if (m.t === "ev") return void p.told?.(m.m, from, this.seat);
      this.shareParts(); // (what I changed myself goes first)
      p.hear?.(m.m, from, this.seat); if (p.own) return;
      const now = p.tell?.(this.seat) ?? {};
      for (const k of Object.keys(m.m)) {
        if (!(k in now)) continue;
        const key = `${p.id}.${k}`; this.partSig.set(key, JSON.stringify(trim(now[k])));
        if (this.role === "host") this.again.set(key, performance.now() + 1000); // (two may have changed it at once: then everyone goes by the host's)
      }
    } catch { /* nothing this version of it can take in */ }
  }
  private gone(seat: number) { for (const p of this.parts()) p.left?.(seat, this.role === "host"); }
  /** send what changed in the boxes and the boats' cargo since last time */
  private shareStores() {
    const g = this.host.game(); if (!g?.net) return;
    const put = [], gone: number[] = [], seen = new Set<number>();
    for (const b of g.net.boxes()) {
      seen.add(b.id); const k = JSON.stringify(b);
      if (this.boxSig.get(b.id) !== k) { this.boxSig.set(b.id, k); put.push(b); }
    }
    for (const id of [...this.boxSig.keys()]) if (!seen.has(id)) { this.boxSig.delete(id); gone.push(id); }
    if (put.length || gone.length) this.toAll({ t: "bx", s: this.seat, w: this.host.place(), put, gone });
    for (const h of g.net.holds()) {
      const k = JSON.stringify(h);
      if (this.holdSig.get(h.id) !== k) { this.holdSig.set(h.id, k); this.toAll({ t: "hold", s: this.seat, w: this.host.place(), ...h }); }
    }
  }
  /** what is here now is what was last told (after a friend's change was done here, or a new island) */
  private knowStores() {
    const g = this.host.game(); this.boxSig.clear(); this.holdSig.clear();
    if (!g?.net) return;
    for (const b of g.net.boxes()) this.boxSig.set(b.id, JSON.stringify(b));
    for (const h of g.net.holds()) this.holdSig.set(h.id, JSON.stringify(h));
  }
  /** the others to draw on this island */
  here() { const place = this.host.place(); return [...this.remotes.values()].filter((r) => r.st && r.place === place); }
  /** the top of a friend's head (world), if they are drawn here */
  headOf(seat: number): number[] | null {
    const r = this.remotes.get(seat); if (!r?.st || r.place !== this.host.place()) return null;
    const c = r.cur; return r.st.frame ? [c.t[0]!, c.t[1]! + seatedHead(r.st), c.t[2]!] : [c.x, c.y + (r.emote?.id === "sit" ? 1.45 : 2.15) * r.avatar.tall, c.z];
  }
  /** name tags over the others' heads (`at`: a world point to css px in the view, or null behind) */
  tags(at: (p: number[]) => [number, number] | null) {
    const list = this.active ? this.here() : [];
    while (this.tagBox.children.length > list.length) this.tagBox.lastChild!.remove();
    while (this.tagBox.children.length < list.length) this.tagBox.appendChild(el("div", "tag"));
    list.forEach((r, i) => {
      const e = this.tagBox.children[i] as HTMLElement;
      const p = at(this.headOf(r.seat)!);
      if (!p) { e.style.display = "none"; return; }
      const far = Math.hypot(r.cur.x - this.host.player().x, r.cur.z - this.host.player().z), text = `${this.nameOf(r)}${far > 60 ? ` · ${far < 1000 ? `${Math.round(far / 10) * 10} m` : `${(far / 1000).toFixed(1)} km`}` : ""}`;
      if (e.textContent !== text) e.textContent = text;
      e.style.cssText = `display:block;transform:translate(${p[0].toFixed(0)}px,${p[1].toFixed(0)}px) translate(-50%,-100%);--c:${SEATS[r.seat]!.main}`;
    });
  }

  // ── messages ──
  private toAll(msg: unknown, except = -1) {
    if (this.role === "host") { for (const [s, l] of this.links) if (s !== except && l.backlog() < 200_000) l.send(msg); }
    else if (this.hostLink && this.hostLink.backlog() < 200_000) this.hostLink.send(msg);
  }
  /** a message that must get there, however slow the line is */
  private sure(msg: unknown, except = -1) { if (this.role === "host") { for (const [s, l] of this.links) if (s !== except) l.send(msg); } else this.hostLink?.send(msg); }
  /** a message from another player (the host relays what a friend says to the other friends) */
  private heard(m: any, from: number) {
    const g = this.host.game();
    if (m.t === "p") {
      const s = this.role === "host" ? from : num(m.s), r = this.remotes.get(s);
      if (!r || s === this.seat || !m.a || typeof m.a !== "object") return;
      if (r.place !== String(m.w)) r.fresh = true;
      r.st = m.a as AvatarState; r.place = String(m.w);
      const em = emoteOf(m.a.emote?.id), t = num(m.a.emote?.t), was = r.emote;
      if (!em) r.emote = null;
      else if (!was || was.id !== em.id || t < was.t - 0.5) { r.emote = { id: em.id, t }; if (r.place === this.host.place()) this.host.emoted(s, em.id); }
      else if (Math.abs(was.t - t) > 0.4) was.t = t;
      r.boat = m.b && typeof m.b.id === "string" ? m.b as NetBoat : null;
      r.on = m.v && typeof m.v.id === "string" ? { id: m.v.id, n: num(m.v.n) } : null; r.safe = !!m.q;
      if (this.role === "host") this.toAll({ ...m, s }, from);
    } else if (m.t === "say") {
      const s = this.role === "host" ? from : num(m.s, -1), r = this.remotes.get(s), text = cleanChat(m.x), now = performance.now();
      if (!r || !text) return;
      if ((r.talk = r.talk.filter((t) => now - t < TALK_MS)).length >= TALK_MAX) return;
      r.talk.push(now);
      if (this.role === "host") for (const [k, l] of this.links) if (k !== s) l.send({ t: "say", s, x: text });
      this.host.said(s, this.nameOf(r), text);
    } else if (m.t === "act") {
      const s = this.role === "host" ? from : num(m.s);
      if (this.role === "host") this.toAll({ ...m, s }, from);
      if (String(m.w) !== this.host.place() || !g?.net || !Array.isArray(m.d) || m.d.length !== 3) return;
      const r = this.remotes.get(s); if (!r) return;
      const at = { x: num(m.x), y: num(m.y), z: num(m.z), yaw: num(m.yaw) };
      if (!r.stand || r.standIn !== this.host.world()) { r.stand = new Player(this.host.world(), at); r.standIn = this.host.world(); }
      Object.assign(r.stand, { x: at.x, y: at.y, z: at.z, yaw: at.yaw, vy: 0 });
      g.net.tap(r.stand, m.d.map((v: unknown) => num(v)), String(m.k), typeof m.seed === "string" ? m.seed : null, typeof m.yard === "string" ? m.yard : null);
    } else if (m.t === "st" || m.t === "ev") {
      const s = this.role === "host" ? from : num(m.s);
      if (this.role === "host" && (m.t === "st" || m.m?.to !== 0)) { if (m.l) this.toAll({ ...m, s }, from); else this.sure({ ...m, s }, from); }
      if (String(m.w) === this.host.place() && this.remotes.has(s)) this.heardPart(m, s);
    } else if (m.t === "here" && this.role === "host") { // (a friend has arrived: everything is told afresh, by everyone)
      this.partSig.clear(); this.sure({ t: "again" }, from);
    } else if (m.t === "again" && this.role === "guest") {
      const own = new Set(this.parts().filter((p) => p.own).map((p) => p.id));
      for (const k of [...this.partSig.keys()]) { const i = k.lastIndexOf("."); if (own.has(k.slice(0, i)) || k.slice(i + 1) === `r${this.seat}`) this.partSig.delete(k); }
    } else if (m.t === "ed" || m.t === "bx" || m.t === "hold" || m.t === "ck") {
      const s = this.role === "host" ? from : num(m.s);
      if (this.role === "host") this.toAll({ ...m, s }, from);
      if (String(m.w) !== this.host.place() || !g?.net) return;
      if (m.t === "ed") { if (m.op && EDITS.includes(m.op.k)) try { this.host.edit(m.op as Edit); } catch { /* not an edit this world can do */ } }
      else if (m.t === "ck") g.net.cook(String(m.out), String(m.at), num(m.x), num(m.z), s);
      else if (m.t === "bx") {
        const put = (Array.isArray(m.put) ? m.put : []).filter((b: any) => b && typeof b.id === "number" && ["crate", "barrel", "jar", "chest"].includes(b.kind) && b.items && typeof b.items === "object");
        g.net.setBoxes(put, (Array.isArray(m.gone) ? m.gone : []).filter((x: unknown) => typeof x === "number"), s);
        this.knowStores();
      } else if (typeof m.id === "string" && Array.isArray(m.hold) && Array.isArray(m.deck)) { g.net.setHold(m.id, m.hold, m.deck, Array.isArray(m.stock) ? m.stock : undefined); this.knowStores(); }
    } else if (m.t === "sync" && this.role === "host") {
      this.moveFriends([from]);
    } else if (m.t === "move" && this.role === "guest") {
      this.welcome(m, "Your host went to another island: you came along.");
    } else if (m.t === "look" && this.role === "host") {
      const r = this.remotes.get(from); if (!r || !m.look) return;
      r.look = m.look; r.name = String(m.name ?? "").slice(0, 24); r.avatar = new Character(r.look); this.roster();
    } else if (m.t === "dh" && this.role === "host") {
      if (!g?.net) return;
      const bag: Record<string, number> = {};
      for (const [k, v] of Object.entries(m.b ?? {})) if (typeof v === "number" && isFinite(v)) bag[k] = v;
      g.net.addPurse(num(m.c), bag);
    } else if (m.t === "roster" && this.role === "guest") {
      const seen = new Set<number>();
      for (const p of m.list ?? []) {
        const s = num(p.seat); if (s === this.seat || !p.look) continue;
        seen.add(s);
        const r = this.remotes.get(s);
        if (!r) { const n = new Remote(s, String(p.name ?? "").slice(0, 24), p.look); this.remotes.set(s, n); if (this.met) this.host.news(`${this.nameOf(n)} joined`); }
        else if (JSON.stringify(r.look) !== JSON.stringify(p.look)) { r.look = p.look; r.name = String(p.name ?? ""); r.avatar = new Character(r.look); }
      }
      for (const [s, r] of [...this.remotes]) if (!seen.has(s)) { this.host.news(`${this.nameOf(r)} left`); this.remotes.delete(s); this.gone(s); }
      this.met = true;
      this.draw();
    } else if (m.t === "clk" && this.role === "guest") {
      if (m.w && typeof m.w === "object") g?.net?.setClock(m.w, num(m.time));
    } else if (m.t === "hh" && this.role === "guest") {
      if (!g?.net) return;
      this.flushPurse(); // (what changed here goes first: it is added to the next totals)
      const bag: Record<string, number> = {};
      for (const [k, v] of Object.entries(m.b ?? {})) if (typeof v === "number" && isFinite(v)) bag[k] = v;
      g.net.setPurse(num(m.c), bag);
      this.base = { coins: num(m.c), bag }; this.lastHH = { coins: num(m.c), bag: { ...bag } };
    }
  }
  /** a friend: what changed in the purse and the bag since the host's last totals goes to the host */
  private flushPurse() {
    const g = this.host.game(); if (!g?.net || !this.base) return;
    const now = g.net.purse(), d: Record<string, number> = {};
    for (const k of new Set([...Object.keys(now.bag), ...Object.keys(this.base.bag)])) {
      const x = (now.bag[k] ?? 0) - (this.base.bag[k] ?? 0);
      if (Math.abs(x) > 1e-6) d[k] = x;
    }
    const c = now.coins - this.base.coins;
    if (c || Object.keys(d).length) this.hostLink?.send({ t: "dh", c, b: d });
    this.base = now;
  }
  /** what a tap of mine did to the shared world, for everyone else */
  private hook() {
    const g = this.host.game();
    if (!g?.net) return;
    for (const p of g.net.parts()) p.post = (m, loose) => {
      if (!this.friends || this.arriving) return;
      const msg = { t: "ev", s: this.seat, w: this.host.place(), id: p.id, m: trim(m), l: loose ? 1 : undefined }; if (loose) this.toAll(msg); else this.sure(msg);
    };
    g.net.cooked = (out, at, x, z) => { if (this.active && !this.arriving) this.toAll({ t: "ck", s: this.seat, w: this.host.place(), out, at, x, z }); };
    g.net.told = (tool, eye, dir, seed, yard, at) => {
      if (!this.active || this.arriving) return;
      this.toAll(trim({ t: "act", s: this.seat, w: this.host.place(), k: tool, e: eye, d: dir, seed, yard, ...at }));
    };
  }
  /** a change of mine to the world's cells, for everyone else on this island */
  edited(op: Edit) { if (this.active && !this.arriving) this.toAll(trim({ t: "ed", s: this.seat, w: this.host.place(), op })); }
  /** the viewer made a new game (another island, or the host's world): tell it about us again */
  gameChanged() {
    this.hook();
    const g = this.host.game();
    g?.net?.seat(this.role === "guest" ? this.seat : 0);
    this.knowStores(); this.knowParts();
    if (this.role === "guest") {
      // (the household's purse as the host last told it: the new game read an older one from the save)
      if (this.lastHH && g?.net) g.net.setPurse(this.lastHH.coins, { ...this.lastHH.bag });
      this.base = g?.net?.purse() ?? null;
      if (this.arriving) { this.arriving = false; this.say(this.arriveSay); this.hostLink?.send({ t: "here" }); }
    }
    if (this.role === "host" && this.links.size) this.moveFriends([...this.links.keys()]);
  }
  private arriveSay = "";
  /** the host is on another island now (sailed, took the ferry, passed out and was carried home): friends come too,
   * with the world as it is now. They land beside the host, or at the landing while the host is still at sea */
  private moveFriends(seats: number[]) {
    const g = this.host.game(), me = this.host.player(); if (!g?.net) return;
    g.net.save();
    const keys = saves.visitKeys(), isle = g.net.isle(), afloat = !!g.net.myBoat();
    for (const s of seats) {
      const l = this.links.get(s); if (!l) continue;
      l.send({ t: "move", seat: s, keys, isle, landing: afloat, at: this.beside(me, s) });
    }
  }
  /** a free place beside me, for a friend to stand in */
  private beside(me: Player, seat: number): Spot {
    const at = (a: number, d: number) => ({ x: me.x - Math.sin(a) * d, y: me.y + 0.3, z: me.z - Math.cos(a) * d, yaw: me.yaw }), a0 = me.yaw + Math.PI / 2 + seat * 0.6;
    for (const d of [1.5, 2.2, 3]) for (let i = 0; i < 8; i++) { const p = at(a0 + i * 0.8, d), t = new Player(this.host.world(), p); t.extra = me.extra; if (!t.stuck()) return p; }
    return at(a0, 1.5);
  }

  // ── the host ──
  private roster() {
    const list = [{ seat: 0, name: this.myName(), look: this.myLook() }, ...[...this.remotes.values()].map((r) => ({ seat: r.seat, name: r.name, look: r.look }))];
    for (const l of this.links.values()) l.send({ t: "roster", list });
    this.draw();
  }
  private connected(link: Link) {
    if (this.links.size >= MAX_ONLINE - 1) { link.send({ t: "nope", why: "The game is full." }); return link.close(); }
    let seat = -1;
    link.onMessage = (m) => {
      if (m.t === "hello" && seat < 0) {
        if (m.v !== VERSION) { link.send({ t: "nope", why: "Your two devices have different versions of the game. Reload the page on both." }); return; }
        const used = new Set(this.links.keys());
        seat = [1, 2, 3].find((s) => !used.has(s)) ?? -1;
        if (seat < 0) { link.send({ t: "nope", why: "The game is full." }); return; }
        this.links.set(seat, link);
        let look: Look = m.look; if (!look || typeof look !== "object") look = randomLook(Math.random);
        this.remotes.set(seat, new Remote(seat, String(m.name ?? "").slice(0, 24), look));
        const g = this.host.game();
        g?.net?.save();
        // the friend comes ashore beside me (a little to my side), into a copy of my world
        link.send({ t: "welcome", v: VERSION, seat, keys: saves.visitKeys(), isle: g?.net?.isle() ?? "home", at: this.beside(this.host.player(), seat) });
        this.roster(); this.lastSent = ""; this.purseSent = ""; this.clockT = 0;
        this.say(`${this.remotes.get(seat)!.name || "A friend"} joined!`);
        this.host.news(`${this.nameOf(this.remotes.get(seat)!)} joined`);
      } else if (seat >= 0) this.heard(m, seat);
    };
    link.onClose = () => {
      if (seat < 0) return;
      const r = this.remotes.get(seat);
      this.links.delete(seat); this.remotes.delete(seat); this.gone(seat);
      this.say(`${r?.name || "A friend"} left.`); this.roster();
      if (r) this.host.news(`${this.nameOf(r)} left`);
      this.host.game()?.net?.boats([]);
    };
    this.say("A friend is connecting…");
  }
  private async share(text: string) {
    const w = cleanWord(text);
    if (!w) return this.say("Type a word of at least 4 letters or numbers.");
    if (this.quitJoin) this.quitJoin();
    this.word = w; this.role = "host"; this.seat = 0; this.hook();
    this.say(T("Opening your island…"));
    try {
      const meet = await Meeting.at(w, "host");
      if (this.word !== w || this.role !== "host" || this.meet) return meet.close();
      this.meet = meet;
      meet.onNote = (n, via) => this.knocked(meet, n, via);
      const t0 = Date.now(); let was = -1;
      const look = setInterval(() => {
        if (this.meet !== meet) return clearInterval(look);
        const up = meet.live.length ? 1 : 0;
        if (up === was || (!up && Date.now() - t0 < 8000)) return;
        was = up;
        if (this.links.size) return;
        this.say(up ? `Ready! Your friends open ${setting.title}, ☰ ▸ 🌐 Play online, and type "${w}". Keep the game open on this screen while they join.` : `${offline()} Still trying… (${meet.report()})`);
      }, 400);
    } catch (e) { this.role = "off"; this.word = null; this.say(`Couldn't start: ${why(e)}.`); }
  }
  /** the host: a friend's device says something at the meeting place */
  private knocked(meet: Meeting, n: Note, via: Meeting["carriers"][number]) {
    const id = n.f; let c = this.callers.get(id);
    if (n.k === "knock") {
      if (!c) {
        if (this.links.size >= MAX_ONLINE - 1) return void meet.send(id, { k: "full", f: "host" }, [via]);
        const mine: Caller = c = { code: null, made: null, link: null, relay: null, answered: false };
        this.callers.set(id, mine);
        mine.code = (async () => {
          if (!canConnect()) return "";
          try {
            const made = await invite(true, (l) => { if (mine.relay) return l.close(); mine.link = l; this.connected(l); });
            if (this.meet !== meet || mine.relay) made.cancel(); else mine.made = made;
            return made.code;
          } catch { return ""; } // (no direct path from here: the friend goes through the services)
        })();
        setTimeout(() => { if (!mine.link && !mine.relay) { mine.made?.cancel(); this.callers.delete(id); } }, 90_000);
      }
      void c?.code?.then((code) => { if (this.meet === meet) void meet.send(id, { k: "offer", f: "host", s: code }, [via]); });
    } else if (!c) {
      if (n.k === "d") void meet.send(id, { k: "bye", f: "host" }, [via]); // (someone from before this game was opened)
    } else if (n.k === "answer") {
      if (c.answered || !c.made) return;
      c.answered = true;
      const asked = c;
      c.made.accept(String(n.s)).catch(() => { asked.answered = false; });
    } else if (n.k === "d" || n.k === "bye") {
      if (!c.relay) {
        if (n.k === "bye") return;
        // no direct path opened for them: they talk through the services from now on
        c.made?.cancel(); c.link?.close(); c.link?.onClose();
        c.relay = relayLink(meet, "host", id, via);
        this.connected(c.relay);
      }
      c.relay.take(n, via);
    }
  }

  // ── a friend ──
  private async joinWord(text: string) {
    const w = cleanWord(text);
    if (!w) return this.say("Type the word your friend gave you.");
    this.quitJoin?.();
    const me = randomId(), t0 = Date.now();
    let meet: Meeting | null = null, over = false, busy = false, direct: Awaited<ReturnType<typeof join>> | null = null;
    let since = 0, relay: ReturnType<typeof relayLink> | null = null, paths = "none", timer: ReturnType<typeof setInterval> | undefined;
    const quit = this.quitJoin = () => { over = true; clearInterval(timer); direct?.cancel(); relay?.close(); meet?.close(); if (this.quitJoin === quit) this.quitJoin = null; };
    const fail = (s: string) => { const d = `${meet?.report() ?? ""}; paths ${paths}`; quit(); this.say(`${s} (Details: ${d})`); };
    /** connected: directly (the meeting place is done with) or through the services */
    const done = (link: Link, how: string) => {
      over = true; clearInterval(timer); this.quitJoin = null; this.through = how;
      if (relay) this.meet = meet; else meet?.close();
      this.joined(link);
    };
    this.say("Looking for your friend…");
    try {
      const m = meet = await Meeting.at(w, me);
      if (over) return m.close();
      /** no direct path: the game goes through the services */
      const around = () => {
        if (over || relay) return;
        direct?.cancel(); since = Date.now();
        this.say("No direct path between your networks. Going through the relay instead…");
        const link = relay = relayLink(m, me, "host");
        const take = link.take;
        link.take = (n, via) => { if (!over && n.k === "d") done(link, "through the relay"); take(n, via); };
        link.send({ t: "hi" }); // (the host's first acknowledgement shows that it works)
      };
      m.onNote = async (n, via) => {
        if (relay) { if (n.k === "d" || n.k === "bye") relay.take(n, via); return; }
        if (over) return;
        if (n.k === "full") return fail("The game is full.");
        if (n.k !== "offer" || busy) return;
        busy = true; since = Date.now();
        this.say("Found your friend. Connecting…");
        if (!n.s || !canConnect()) return around();
        try {
          const made = await join(String(n.s), true, (l) => { if (over || relay) l.close(); else done(l, "directly"); }, around);
          paths = made.paths;
          if (over || relay) { if (!this.hostLink) made.cancel(); return; }
          direct = made; since = Date.now();
          const answer = () => { if (!over && !relay) { void m.send("host", { k: "answer", f: me, s: made.reply }, [via]); setTimeout(answer, 2000); } };
          answer();
        } catch { around(); }
      };
      timer = setInterval(() => {
        const now = Date.now();
        if (relay) { if (now - since > 15000) fail(m.live.length ? `Your friend's device stopped answering. Ask them to keep ${setting.title} open on their screen, then press Join again.` : "Your networks block direct connections, and the relay can't be reached from here. Try mobile data instead of Wi-Fi, or the other way round."); return; }
        if (busy) { if (now - since > 10000) around(); return; }
        void m.send("host", { k: "knock", f: me }, m.live); // (until the host answers)
        if (now - t0 > 180_000) return fail("Nobody answered. Check the word with your friend, then press Join again.");
        if (now - t0 > 8000) this.say(m.live.length
          ? `Nobody is answering to "${w}" yet. Check the word, and that your friend pressed Share and has ${setting.title} open on their screen. Still trying…`
          : `${offline()} Still trying… (${m.report()})`);
      }, 1000);
    } catch (e) { quit(); this.say(`Couldn't join: ${why(e)}.`); }
  }
  private joined(link: Link) {
    this.hostLink = link;
    link.onMessage = (m) => {
      if (m.t === "welcome") this.welcome(m);
      else if (m.t === "nope") { this.say(String(m.why)); link.onClose = () => {}; link.close(); this.hostLink = null; this.meet?.close(); this.meet = null; }
      else if (!this.arriving || m.t === "roster" || m.t === "say") this.heard(m, 0);
    };
    link.onClose = () => {
      const was = this.role === "guest";
      this.hostLink = null; this.meet?.close(); this.meet = null;
      if (!was) return this.say("The connection closed. Try again.");
      this.say(T("Your friend's game has ended. Back to your own island…"));
      this.show(true);
      setTimeout(() => this.leave(), 2500);
    };
    link.send({ t: "hello", v: VERSION, name: this.myName(), look: this.myLook() });
    this.say("Connected. Your friend's world is on its way…");
  }
  private welcome(m: any, said = "You're on your friend's island. Have fun!") {
    const g = this.host.game();
    let next = isleScene?.(String(m.isle)) || null;
    let at = m.at && typeof m.at.x === "number" ? m.at : null;
    if (next && next !== true && m.landing) { const sp = next.spawn; at = { x: sp.x, y: sp.y, z: sp.z, yaw: sp.yaw }; said = "Your host is sailing in: you came ahead on the ferry. Meet them ashore!"; }
    if (!next || !at || !m.keys || typeof m.keys !== "object") { this.say(T("This page can't visit that island.")); return; }
    if (this.role === "guest") this.flushPurse(); // (what changed here goes to the host before the world is swapped)
    else g?.net?.save(); // (my own game, as it is now, is put by: nothing more of it is written)
    g?.net?.stopSaving();
    this.arriveSay = T(said);
    if (!saves.beginVisit(m.keys)) { this.say("This browser has no room for your friend's world."); return; }
    freshWorld?.();
    next = isleScene!(String(m.isle), at) || null; if (!next || next === true) { location.reload(); return; }
    this.role = "guest"; this.seat = num(m.seat, 1); this.arriving = true; this.base = null;
    this.show(false);
    this.host.travel(next, at);
  }
  /** a friend leaves: their own game comes back (the page starts afresh, as after loading a save) */
  leave() {
    if (this.role === "guest") {
      if (this.hostLink) { this.hostLink.onClose = () => {}; this.hostLink.close(); }
      this.host.game()?.net?.stopSaving();
      setTimeout(() => { saves.endVisit(); location.reload(); }, this.meet ? 300 : 0); // (the goodbye goes out through the relay first)
      return;
    }
    this.stop();
  }
  /** the host stops: friends are told, and go back to their own islands */
  private stop() {
    const meet = this.meet; this.meet = null; this.word = null;
    for (const c of this.callers.values()) if (!c.link && !c.relay) c.made?.cancel();
    this.callers.clear();
    for (const l of this.links.values()) { l.onClose = () => {}; l.send({ t: "bye" }); setTimeout(() => l.close(), 300); }
    setTimeout(() => meet?.close(), 800); // (goodbyes go through it)
    const were = [...this.remotes.keys()]; this.links.clear(); this.remotes.clear(); for (const s of were) this.gone(s); this.role = "off";
    this.host.game()?.net?.boats([]);
    this.say("Stopped. Your friends went home.");
  }

  // ── the Play online panel ──
  private draw() {
    if (!this.open) return;
    const P = this.panel;
    P.innerHTML = `<h3><span>🌐 Play online</span><button aria-label="Close">✕</button></h3>`;
    P.querySelector("button")!.addEventListener("click", () => this.show(false));
    const p = (text: string, cls = "") => P.appendChild(el("p", cls, text));
    const btn = (label: string, go: () => void, cls = "") => { const b = el("button", cls, label); b.addEventListener("click", (e) => { e.stopPropagation(); go(); }); return b; };
    const row = (seat: number, name: string, sub: string) => {
      const d = el("div", "row"); d.style.setProperty("--c", SEATS[seat]!.main);
      d.append(el("i"), Object.assign(el("div"), { innerHTML: "" }));
      const t = d.lastChild as HTMLElement; t.append(el("b", "", name), el("small", "", sub));
      P.appendChild(d);
    };
    if (this.role === "off" && !this.hostLink) {
      p(T("Play with friends on other phones, tablets and computers, on any Wi-Fi or mobile data. One of you hosts: friends join your island, and share your purse, bag, boats and home."));
      const word = el("input"); word.type = "text"; word.maxLength = 24; word.autocapitalize = "off"; word.autocomplete = "off"; word.spellcheck = false;
      const pick = () => (setting.quickWords ?? WORDS)[Math.floor(Math.random() * (setting.quickWords ?? WORDS).length)]!;
      word.value = this.typed.host ||= `${pick()}${pick()}${10 + Math.floor(Math.random() * 90)}`;
      word.addEventListener("input", () => { this.typed.host = word.value; });
      word.setAttribute("aria-label", "Quick word");
      const h = el("div", "box"); h.append(el("b", "", T("Host my island")), el("small", "", "Make up a quick word and tell it to your friends."), word, btn("Share this word", () => void this.share(word.value), "go"));
      const jw = el("input"); jw.type = "text"; jw.maxLength = 24; jw.autocapitalize = "off"; jw.autocomplete = "off"; jw.spellcheck = false; jw.placeholder = "Your friend's word"; jw.setAttribute("aria-label", "Your friend's word");
      jw.value = this.typed.join; jw.addEventListener("input", () => { this.typed.join = jw.value; });
      const j = el("div", "box"); j.append(el("b", "", "Join a friend"), el("small", "", "Your own game is kept safe and comes back when you leave."), jw, this.quitJoin ? btn("Stop trying", () => { this.quitJoin?.(); this.say(""); }) : btn("Join", () => void this.joinWord(jw.value), "go"));
      P.append(h, j);
    } else {
      const you = this.myName() || "You";
      row(this.seat, this.role === "host" ? `${you} (host)` : you, "this device");
      for (const r of this.remotes.values()) row(r.seat, `${r.name || `${SEATS[r.seat]!.name} player`}${r.seat === 0 ? " (host)" : ""}`, r.st && r.place !== this.host.place() ? T("on another island") : "here");
      if (this.role === "host") { if (this.word) p(`Quick word: ${this.word} · ${MAX_ONLINE - 1 - this.links.size} more can join`, "word"); P.appendChild(btn("Stop playing online", () => this.stop())); }
      else P.appendChild(btn("Leave and go home", () => this.leave()));
    }
    if (this.role === "guest" && this.through) p(`Connected ${this.through}.`, "word");
    if (this.status) p(this.status, "status");
  }
}

/** set by game/game.ts: the next game reads its clock and weather afresh from the save (the host's, once joined) */
let freshWorld: (() => void) | null = null;
export const setFreshWorld = (f: () => void) => { freshWorld = f; };

/** the host: a friend who knocked. `code` the invite made for them, `link` a direct link, `relay` one through the services */
type Caller = { code: Promise<string> | null; made: Awaited<ReturnType<typeof invite>> | null; link: Link | null; relay: ReturnType<typeof relayLink> | null; answered: boolean };

const offline = () => navigator.onLine === false ? "This device is offline: turn on Wi-Fi or mobile data."
  : "Can't reach any meeting service from this network. It may block games: try mobile data instead of Wi-Fi, or the other way round.";
const why = (e: unknown) => (e instanceof Error ? e.message : String(e));

const CSS = `
#online{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,94vw);max-height:86vh;overflow:auto;z-index:30;display:none;color:#fff;font:14px/1.35 system-ui,sans-serif;padding:0 14px 12px;border-radius:18px;box-sizing:border-box}
#online.on{display:block}
#online h3{display:flex;justify-content:space-between;align-items:center;margin:0 -14px 6px;padding:12px 14px;font-size:17px;position:sticky;top:0;background:inherit}
#online h3 button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:50%;width:34px;height:34px;font-size:16px}
#online p{margin:6px 0 10px;opacity:.92}
#online .box{display:flex;flex-direction:column;gap:6px;padding:10px;margin:8px 0;border-radius:12px;background:rgba(255,255,255,.1)}
#online .box small{opacity:.8;font-size:12px}
#online input{font:16px system-ui,sans-serif;padding:9px 12px;border-radius:10px;border:0;background:rgba(255,255,255,.9);color:#222}
#online button{border:0;border-radius:99px;padding:9px 14px;background:rgba(255,255,255,.2);color:#fff;font:700 13px system-ui,sans-serif}
#online button.go{background:#f0b44a;color:#2a1a08}
#online .row{display:flex;align-items:center;gap:10px;padding:9px 10px;margin:6px 0;border-radius:12px;background:rgba(255,255,255,.1);border-left:6px solid var(--c)}
#online .row i{width:14px;height:14px;border-radius:50%;background:var(--c);flex:none}
#online .row small{display:block;opacity:.8;font-size:12px}
#online .status{font-weight:700}
#online .word{font-size:13px;opacity:.85}
#online-tags{position:fixed;inset:0;pointer-events:none;z-index:4;overflow:hidden}
#online-tags .tag{position:absolute;left:0;top:0;padding:2px 9px;border-radius:99px;background:rgba(0,0,0,.5);color:#fff;font:700 12px system-ui,sans-serif;border-bottom:3px solid var(--c);white-space:nowrap}
`;
