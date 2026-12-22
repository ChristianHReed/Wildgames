/**
 * How two devices that share a quick word find each other, and how they talk when no direct path exists.
 *
 * Meeting places are free public message services, all used at once so that one being down, blocked or busy doesn't
 * matter: three MQTT brokers over secure WebSockets, and ntfy.sh. Everything is live (the services push to us, nothing
 * is polled: ntfy.sh allows a visitor only one request every five seconds in the long run).
 *
 * These services are public, so everything sent through them is encrypted (AES-GCM) with a key made from the word, and
 * the topic is a hash of it. Someone who guesses the word can read and join: it is a game room, not a vault.
 *
 * `relayLink` carries the game itself through the MQTT brokers, for networks that allow no direct connection. The
 * brokers may lose messages, so packets are numbered, acknowledged and sent again (on another broker if need be).
 */
import type { Link } from "./net";

const BROKERS: [name: string, url: string][] = [
  ["emqx", "wss://broker.emqx.io:8084/mqtt"],
  ["hivemq", "wss://broker.hivemq.com:8884/mqtt"],
  ["eclipse", "wss://mqtt.eclipseprojects.io:443/mqtt"], // (the ordinary web port: gets through where others are blocked)
];
const NTFY = "ntfy.sh";
/** ntfy.sh turns longer messages into attachments */
const NTFY_MAX = 4000;

const enc = new TextEncoder(), dec = new TextDecoder();
export const randomId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, "0")).join("");
const toB64 = (b: Uint8Array) => { let s = ""; for (const x of b) s += String.fromCharCode(x); return btoa(s); };
const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** the word as both ends spell it, or null when it is too short to use */
export function cleanWord(word: string) {
  const w = word.toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 24);
  return w.length >= 4 ? w : null;
}

// ── the services ──
/** one message service: keeps itself connected until closed */
abstract class Carrier {
  live = false;
  private ws: WebSocket | null = null; private closed = false; private wait = 1000; private timer: ReturnType<typeof setTimeout> | undefined;
  constructor(readonly name: string, private url: string, private protocol: string | undefined, protected topic: string, protected heard: (data: Uint8Array) => void) {}
  /** can carry the game itself, not just the introduction */
  abstract readonly fast: boolean;
  abstract send(topic: string, data: Uint8Array): void;
  protected abstract opened(): void;
  protected abstract got(data: ArrayBuffer | string): void;
  protected ready() { this.live = true; this.wait = 1000; }
  protected raw(data: Uint8Array<ArrayBuffer>) { if (this.ws?.readyState === 1) this.ws.send(data); }
  connect() {
    clearTimeout(this.timer);
    if (this.closed) return;
    this.drop();
    let ws: WebSocket;
    try { ws = this.protocol ? new WebSocket(this.url, this.protocol) : new WebSocket(this.url); } catch { return; }
    this.ws = ws; ws.binaryType = "arraybuffer";
    ws.onopen = () => this.opened();
    ws.onmessage = (e) => { if (this.ws === ws) this.got(e.data); };
    ws.onclose = () => { if (this.ws === ws) this.retry(); };
    // (a service that never answers is tried again)
    this.timer = setTimeout(() => { if (this.ws === ws && !this.live) this.retry(); }, 10000);
  }
  private retry() {
    this.drop(); clearTimeout(this.timer);
    if (!this.closed) this.timer = setTimeout(() => this.connect(), this.wait);
    this.wait = Math.min(15000, this.wait * 2);
  }
  private drop() { const ws = this.ws; this.ws = null; this.live = false; try { ws?.close(); } catch { /* never opened */ } }
  close() { this.closed = true; clearTimeout(this.timer); this.drop(); }
}

/** MQTT 3.1.1, only what is needed: connect, subscribe to one topic, publish without receipts */
class Mqtt extends Carrier {
  readonly fast = true;
  private buf = new Uint8Array(0); private ping: ReturnType<typeof setInterval> | undefined;
  private packet(head: number, ...parts: Uint8Array[]) {
    let n = parts.reduce((s, p) => s + p.length, 0);
    const len: number[] = [];
    do { const b = n % 128; n = Math.floor(n / 128); len.push(n ? b | 128 : b); } while (n);
    const out = new Uint8Array(1 + len.length + parts.reduce((s, p) => s + p.length, 0));
    out[0] = head; out.set(len, 1);
    let at = 1 + len.length;
    for (const p of parts) { out.set(p, at); at += p.length; }
    this.raw(out);
  }
  private text(s: string) { const b = enc.encode(s), out = new Uint8Array(b.length + 2); out[0] = b.length >> 8; out[1] = b.length & 255; out.set(b, 2); return out; }
  protected opened() {
    this.buf = new Uint8Array(0);
    this.packet(0x10, this.text("MQTT"), new Uint8Array([4, 2, 0, 40]), this.text(`fs${randomId()}`)); // (a clean session, 40 s keep-alive)
  }
  protected got(data: ArrayBuffer | string) {
    if (typeof data === "string") return;
    const more = new Uint8Array(data), all = new Uint8Array(this.buf.length + more.length);
    all.set(this.buf); all.set(more, this.buf.length); this.buf = all;
    for (;;) {
      const b = this.buf; let len = 0, mul = 1, i = 1;
      for (;; i++) {
        if (i >= b.length) return;
        len += (b[i]! & 127) * mul; mul *= 128;
        if (!(b[i]! & 128)) break;
      }
      i++;
      if (b.length < i + len) return;
      const body = b.slice(i, i + len), kind = b[0]! >> 4, qos = (b[0]! >> 1) & 3;
      this.buf = b.slice(i + len);
      if (kind === 2 && body[1] === 0) this.packet(0x82, new Uint8Array([0, 1]), this.text(this.topic), new Uint8Array([0]));
      else if (kind === 9 && body[2] !== 0x80) {
        this.ready();
        clearInterval(this.ping); this.ping = setInterval(() => this.packet(0xc0), 20000);
      } else if (kind === 3) {
        const t = (body[0]! << 8) | body[1]!;
        this.heard(body.slice(2 + t + (qos ? 2 : 0)));
      }
    }
  }
  send(topic: string, data: Uint8Array) { if (this.live) this.packet(0x30, this.text(topic), data); }
  close() { clearInterval(this.ping); super.close(); }
}

/** ntfy.sh: listens over a WebSocket, sends by POST. A few messages a minute at most, so only for introductions */
class Ntfy extends Carrier {
  readonly fast = false;
  protected opened() { /* (it says "open" itself) */ }
  protected got(data: ArrayBuffer | string) {
    try {
      const m = JSON.parse(String(data));
      if (m.event === "open") this.ready();
      else if (m.event === "message") this.heard(fromB64(String(m.message)));
    } catch { /* not ours */ }
  }
  send(topic: string, data: Uint8Array) {
    const body = toB64(data);
    if (body.length <= NTFY_MAX) fetch(`https://${NTFY}/${topic}`, { method: "POST", body }).catch(() => { /* the others carry it */ });
  }
}

// ── the meeting place ──
/** a message between two devices: `f` who it is from, `k` what it is */
export type Note = { k: string; f: string; [x: string]: unknown };

export class Meeting {
  readonly carriers: Carrier[];
  onNote: (n: Note, via: Carrier) => void = () => {};
  private wake = () => { if (document.visibilityState === "visible") for (const c of this.carriers) c.connect(); };
  private constructor(private key: CryptoKey, private room: string, me: string) {
    const topic = this.topic(me), heard = (c: () => Carrier) => (d: Uint8Array) => void this.open(d, c());
    this.carriers = BROKERS.map(([name, url]) => { const c: Mqtt = new Mqtt(name, url, "mqtt", topic, heard(() => c)); return c; });
    const n: Ntfy = new Ntfy("ntfy", `wss://${NTFY}/${topic}/ws`, undefined, topic, heard(() => n));
    this.carriers.push(n);
    for (const c of this.carriers) c.connect();
    // a phone that slept, or was in another app, has lost its connections without being told: make them afresh
    document.addEventListener("visibilitychange", this.wake); addEventListener("online", this.wake);
  }
  /** `me`: "host", or a friend's own id. The key takes a moment to make, which is what makes guessing words slow */
  static async at(word: string, me: string) {
    if (!globalThis.crypto?.subtle) throw new Error("this page has to be opened from a https:// address to play online");
    const base = await crypto.subtle.importKey("raw", enc.encode(word), "PBKDF2", false, ["deriveBits"]);
    const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode("fair-shores-room-2"), iterations: 150_000 }, base, 384));
    const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-GCM", false, ["encrypt", "decrypt"]);
    return new Meeting(key, [...bits.slice(32)].map((b) => b.toString(16).padStart(2, "0")).join(""), me);
  }
  // (one name with no slashes: ntfy.sh topics can't have them)
  private topic(who: string) { return `fairshores-${this.room}-${who}`; }
  private async open(data: Uint8Array, via: Carrier) {
    let n: Note;
    try {
      const d = new Uint8Array(data);
      n = JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: d.slice(0, 12) }, this.key, d.slice(12))));
    } catch { return; /* not from someone with the word */ }
    if (n && typeof n.k === "string" && typeof n.f === "string") this.onNote(n, via);
  }
  /** send to `who` over the given services */
  async send(who: string, note: Note, over: Carrier[]) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.key, enc.encode(JSON.stringify(note))));
    const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12);
    for (const c of over) c.send(this.topic(who), out);
  }
  get live() { return this.carriers.filter((c) => c.live); }
  /** the services that can carry the game */
  get fast() { return this.live.filter((c) => c.fast); }
  /** which services answered, for the "Details" line */
  report() { return this.carriers.map((c) => `${c.name} ${c.live ? "ok" : "no"}`).join(", "); }
  close() {
    this.onNote = () => {};
    document.removeEventListener("visibilitychange", this.wake); removeEventListener("online", this.wake);
    for (const c of this.carriers) c.close();
  }
}

// ── the game through the brokers ──
const PIECE = 9000, WINDOW = 8, BEAT = 80, QUIET = 4000, GONE = 25000;
const MAX_MESSAGE = 4_000_000;

/** A link to `who` through the brokers. Its packets come in by `take` (note kinds "d", numbered data, and "bye"). */
export function relayLink(meet: Meeting, me: string, who: string, via?: Carrier): Link & { take: (n: Note, via: Carrier) => void } {
  let out: string[] = [], outSize = 0; // pieces waiting for a packet
  let flying: { n: number; p: string[]; at: number; tries: number }[] = [];
  let next = 1, got = 0, owe = false, closed = false, lastSent = 0, lastHeard = performance.now(), best = via?.fast ? via : undefined;
  const early = new Map<number, string[]>();
  let parts: string[] = [], size = 0;
  const post = (n: number, p: string[]) => {
    const live = meet.fast;
    if (!best || !live.includes(best)) best = live[0];
    if (!best) return;
    owe = false; lastSent = performance.now();
    void meet.send(who, { k: "d", f: me, n, a: got, p }, [best]);
  };
  const tick = () => {
    const now = performance.now();
    if (now - lastHeard > GONE) return drop();
    const old = flying[0];
    if (old && now - old.at > Math.min(6000, 1500 * 2 ** old.tries)) {
      // nothing came back: another service, if there is one, and everything outstanding again
      const live = meet.fast;
      if (live.length > 1) best = live[(live.indexOf(best!) + 1) % live.length];
      for (const f of flying) { f.at = now; f.tries++; post(f.n, f.p); }
    }
    while (out.length && flying.length < WINDOW) {
      const p: string[] = []; let len = 0;
      while (out.length && (!p.length || len + out[0]!.length <= PIECE)) { const s = out.shift()!; len += s.length; p.push(s); }
      outSize -= len;
      const f = { n: next++, p, at: now, tries: 0 };
      flying.push(f); post(f.n, p);
    }
    if (owe || now - lastSent > QUIET) post(0, []);
  };
  const timer = setInterval(tick, BEAT);
  const read = (piece: string) => {
    parts.push(piece.slice(1)); size += piece.length;
    if (size > MAX_MESSAGE) return drop();
    if (piece[0] === "+") return;
    const text = parts.join(""); parts = []; size = 0;
    let msg: unknown;
    try { msg = JSON.parse(text); } catch { return; }
    if (msg && typeof msg === "object") link.onMessage(msg);
  };
  const end = () => { closed = true; clearInterval(timer); removeEventListener("pagehide", bye); };
  const bye = () => link.close();
  const drop = () => { if (closed) return; end(); link.onClose(); };
  const link = {
    onMessage: (_: any) => {}, onClose: () => {},
    send(msg: unknown) {
      if (closed) return;
      const text = JSON.stringify(msg);
      for (let i = 0; i < text.length; i += PIECE) { const s = (i + PIECE < text.length ? "+" : ".") + text.slice(i, i + PIECE); out.push(s); outSize += s.length; }
    },
    backlog: () => outSize + flying.reduce((s, f) => s + f.p.reduce((t, x) => t + x.length, 0), 0),
    close() {
      if (closed) return;
      tick(); // (what was said last still goes out)
      if (closed) return;
      end(); void meet.send(who, { k: "bye", f: me }, meet.fast);
    },
    take(n: Note, from: Carrier) {
      if (closed) return;
      lastHeard = performance.now();
      if (n.k === "bye") return drop();
      if (from.fast && !flying.some((f) => f.tries)) best = from;
      const ack = Number(n.a) || 0, id = Number(n.n) || 0;
      flying = flying.filter((f) => f.n > ack);
      if (!id) return;
      owe = true;
      if (id > got && id <= got + WINDOW * 2 && Array.isArray(n.p)) early.set(id, n.p.map(String));
      for (let p; !closed && (p = early.get(got + 1)); ) { early.delete(++got); for (const s of p) if (!closed) read(s); }
    },
  };
  addEventListener("pagehide", bye);
  return link;
}
