/**
 * Quests: what people ask of you, to your face. A bounty on the wolves by the north road, venison for a feast, a letter
 * that must be there before the hour is out, somebody's lost pack; and longer tales, a step at a time, with a piece of
 * armor or a weapon at the end. (What a trade is short of is on the notice boards: errands.ts.)
 *
 * A quest is data (medieval/quests.ts): who gives it, what they say, and its steps. A `Step` is a person to talk to,
 * goods to bring, beasts to hunt, things to find, or a ride against the clock, and the last one always ends with a person,
 * who pays. The `daily` ones are drawn afresh each day; the others are told once, and may ask that others are done first.
 *
 * It is all done by talking: whoever has a quest, or waits for you in one, says so when you talk to them (`speak`), and
 * has a gold mark over their head. The quest you follow is always at the top of the screen, with an arrow (`guide`).
 * The beasts of a bounty come to its place once you are near it (`Wild.bring`), so it is never a hunt for nothing.
 *
 * Quests done count as jobs for the town they help (`Errands.credit`), and add up to a title, which the daily ones pay for.
 */
import { setting } from "./setting";
import { Tris, hex } from "../farm/farm-scene";
import { gearOf, type WeaponClass } from "./arms";
import { label } from "./cook";
import { goldMark, wayTo } from "./errands";
import type { Extra, ExtraCtx, Guide } from "./layout";
import type { NetPart } from "../farm/scene";
import type { Choice, Node, Talk } from "./talk";
import type { PlaceAct, PlaceCtx, Row } from "./places";
import { stopsOf, type Road, type RoadItem } from "./roads";

type XZ = { x: number; z: number };
export type Prey = "deer" | "boar" | "goat" | "wolf" | "bear" | "lion" | "greatwolf" | "dead" | "king" | "troll";
/** how a beast was brought down: with what, and from the saddle? */
export type How = { cls: WeaponClass; saddle: boolean };
/** what the quests need of the wild animals (medieval/wildlife.ts) */
export type Wild = {
  /** a lot of them comes to this place, out of everyone's sight (false: no room just now) */
  bring(kind: Prey, x: number, z: number): boolean;
  /** the nearest living one of a kind within `r` of a place */
  nearest(kind: Prey, x: number, z: number, r: number): XZ | null;
};
export type Step =
  /** somebody to talk to: what they say */
  | { do: "talk"; who: string; say: string }
  /** goods to bring them */
  | { do: "bring"; who: string; item: string; n: number; say: string; /** where it is to be had */ hint?: string }
  /** beasts to bring down: only so (`how`), and only by a place (`at`, which they come to) */
  | { do: "hunt"; kind: Prey; n: number; at?: XZ; where?: string; how?: Partial<How> }
  /** things lying about, one after another */
  | { do: "find"; look: "pack" | "tracks" | "kettle"; what: string; spots: readonly XZ[]; where: string; /** what you see at each */ found: readonly string[] }
  /** to somebody within so many seconds; late, it pays half, or (`strict`) must be asked for again */
  | { do: "ride"; who: string; secs: number; strict?: boolean; say: string };
export type Quest = {
  id: string; icon: string; name: string;
  /** who gives it, and where they are to be found */
  from: string; where: string;
  /** what they say, and once you have said yes */
  ask: string; yes: string;
  steps: readonly Step[];
  pay: number; /** a piece of gear (arms.ts), or half its price if you have one */ gain?: string;
  /** the town it is a job for */
  credit: string;
  /** quests to be done before it */
  needs?: readonly string[];
  daily?: boolean;
  /** nobody offers it: it is sworn (`Quests.swear`), and can be sworn again once it is done */
  sworn?: boolean;
};
/** one told once, or what one of every day is on a day */
export type Told = Quest | { id: string; on(day: number): Quest };

export const PREY: Record<Prey, { one: string; many: string; icon: string; kinds: readonly string[] }> = {
  deer: { one: "deer", many: "deer", icon: "🦌", kinds: ["stag", "hind"] }, boar: { one: "boar", many: "boar", icon: "🐗", kinds: ["boar"] }, goat: { one: "mountain goat", many: "mountain goats", icon: "🐐", kinds: ["goat"] },
  wolf: { one: "wolf", many: "wolves", icon: "🐺", kinds: ["wolf"] }, bear: { one: "bear", many: "bears", icon: "🐻", kinds: ["bear"] }, lion: { one: "lynx", many: "lynxes", icon: "🐆", kinds: ["lion"] },
  greatwolf: { one: "great wolf", many: "great wolves", icon: "🐺", kinds: ["greatwolf"] },
  troll: { one: "troll", many: "trolls", icon: "🧌", kinds: ["troll"] },
  dead: { one: "of the barrow-dead", many: "of the barrow-dead", icon: "💀", kinds: ["dead"] }, king: { one: "barrow king", many: "barrow kings", icon: "👑", kinds: ["king"] },
};
/** what you are called, by quests done; and what each title adds to the pay of the daily ones */
export const TITLES: readonly (readonly [number, string])[] = [[0, "Stranger"], [3, "Useful hand"], [8, "Huntsman"], [16, "Squire"], [30, "Champion of the realm"]];
export const RAISE = 0.05;
/** how many at once; how near a bounty's place its beasts come, and a named beast must fall (m) */
export const MOST = 5;
const COMES = 150, BY = 350, MEET = 3.2;

type State = { d: number; s: number; n: number; late?: boolean };
/** the dead are not hunted */
const hunt = (kind: Prey) => (kind === "dead" || kind === "king" ? "Lay to rest" : "Hunt");
const seen = (kind: Prey, n: number) => (n === 1 ? PREY[kind].one : PREY[kind].many);
/** a piece of gear, in a sentence: "a mail coif", "steel greaves" */
const some = (name: string) => (name.endsWith("s") ? "" : /^[aeiou]/i.test(name) ? "an " : "a ") + name.toLowerCase();
const howText = (h?: Partial<How>) => (!h ? "" : `${h.cls === "bow" ? " with the bow" : ""}${h.saddle ? " from the saddle" : ""}`);
/** a step, in the words of a list of things to do */
export function stepText(s: Step): string {
  if (s.do === "talk") return `Talk to ${s.who}`;
  if (s.do === "ride") return `Reach ${s.who} in time`;
  if (s.do === "bring") return `Bring ${s.n} ${label(s.item).toLowerCase()} to ${s.who}`;
  if (s.do === "hunt") return `${hunt(s.kind)} ${s.kind === "king" ? "the" : s.n} ${seen(s.kind, s.n)}${howText(s.how)}${s.where ? ` ${s.where}` : ""}`;
  return `Find ${s.what} ${s.where}`;
}

export class Quests implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private on: Record<string, State> = {};
  /** a tale: 1 once told; a daily one: the day it was last done, and one */
  private done: Record<string, number> = {}; private total = 0; private told = false;
  /** what is at the top of the screen: a quest in hand, or somebody who has one (`ask:<id>`) */
  private follow: string | null = null;
  /** the seconds left of the rides this device set out on */
  private left: Record<string, number> = {};
  private readonly key = `${setting.save}island-quests-1`;
  private late = 0; private lookT = 0; private saveT = 0; private hintT = 25; private came: Record<string, number> = {}; private asking: Quest[] = []; private day = 0;

  constructor(private list: readonly Told[], private heightAt: (x: number, z: number) => number, private wild: Wild, private credit: (town: string) => void) {
    try {
      const s = JSON.parse(localStorage.getItem(this.key) ?? "null");
      if (s) { for (const t of list) { const o = this.sound(t.id, s.on?.[t.id]); if (o) this.on[t.id] = o; if (+s.done?.[t.id] > 0) this.done[t.id] = +s.done[t.id]; if (o && +s.left?.[t.id] > 0) this.left[t.id] = +s.left[t.id]; } this.total = +s.total || 0; this.told = !!s.told; this.follow = typeof s.follow === "string" ? s.follow : null; }
    } catch { /* none yet */ }
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ on: this.on, done: this.done, total: this.total, told: this.told, follow: this.follow, left: this.left })); } catch { /* private mode */ } }
  /** a state as saved or heard, if there is such a quest and such a step */
  private sound(id: string, o: any): State | null {
    if (!o || ![o.d, o.s, o.n].every((k) => Number.isFinite(k) && k >= 0)) return null;
    const q = this.quest(id, o.d); return q && q.steps[o.s] ? { d: o.d, s: o.s, n: o.n, ...(o.late ? { late: true } : {}) } : null;
  }
  /** (online: quests are everyone's, each a field of its own; whoever sets out on a ride keeps its time) */
  readonly net: NetPart = {
    id: "quests",
    tell: () => Object.fromEntries([...this.list.map((t) => [t.id, { on: this.on[t.id] ?? null, done: this.done[t.id] ?? 0 }] as const), ["total", this.total] as const]),
    hear: (m) => {
      for (const t of this.list) {
        const h = m[t.id]; if (!h || typeof h !== "object") continue;
        const o = this.sound(t.id, h.on), mine = this.on[t.id];
        if (o) { if (mine && mine.d === o.d && mine.s === o.s) o.n = Math.max(o.n, mine.n); this.on[t.id] = o; if (!mine) this.follow ??= t.id; } else delete this.on[t.id];
        if (!o || o.s !== mine?.s) delete this.left[t.id];
        this.done[t.id] = Math.max(this.done[t.id] ?? 0, +h.done || 0);
      }
      if (Number.isFinite(m.total)) this.total = Math.max(this.total, m.total);
      this.lookT = 0; this.save();
    },
  };

  // ── which there are ──
  private quest(id: string, day: number): Quest | null { const t = this.list.find((o) => o.id === id); return !t ? null : "on" in t ? { ...t.on(day), id, daily: true } : t; }
  /** those in hand, with where each has got to */
  private get mine(): { q: Quest; st: State; step: Step }[] { return Object.entries(this.on).map(([id, st]) => { const q = this.quest(id, st.d)!; return { q, st, step: q.steps[st.s]! }; }); }
  /** those somebody would give you today, the tales first */
  private open(day: number): Quest[] {
    return this.list.flatMap((t) => { const q = this.quest(t.id, day)!, did = this.done[t.id] ?? 0; return q.sworn || this.on[t.id] || (q.daily ? did === day + 1 : did) || q.needs?.some((n) => !this.done[n]) ? [] : [q]; }).sort((a, b) => +!!a.daily - +!!b.daily);
  }
  get title() { let i = 0; while (i + 1 < TITLES.length && this.total >= TITLES[i + 1]![0]) i++; return i; }
  private pay(q: Quest, st?: State) { return Math.round(q.pay * (q.daily ? 1 + RAISE * this.title : 1) * (st?.late ? 0.5 : 1)); }
  private reward(q: Quest, st?: State, c?: PlaceCtx) { const g = q.gain ? gearOf(q.gain) : null; return `${this.pay(q, st)} 🪙${!g ? "" : c?.has?.(g.id) ? ` and ${Math.round(g.price / 2)} more, as you have ${some(g.name)}` : ` and ${some(g.name)} ${g.icon}`}`; }

  // ── going on with one ──
  private take(q: Quest, c: PlaceCtx) {
    if (this.on[q.id] || Object.keys(this.on).length >= MOST) return;
    this.on[q.id] = { d: this.day, s: 0, n: 0 }; this.follow = q.id; this.begin(q, 0); this.lookT = 0; this.save(); c.sound("rustle");
  }
  /** take on a vow (a `sworn` quest): false if it is in hand already, or your hands are full */
  swear(id: string, c: PlaceCtx): boolean {
    this.day = Math.floor(c.clock().day);
    const q = this.quest(id, this.day); if (!q?.sworn || this.on[id] || Object.keys(this.on).length >= MOST) return false;
    delete this.done[id]; this.take(q, c); return true;
  }
  private begin(q: Quest, s: number) { const t = q.steps[s]; delete this.left[q.id]; delete this.came[q.id]; if (t?.do === "ride") this.left[q.id] = t.secs; }
  private drop(id: string) { delete this.on[id]; delete this.left[id]; if (this.follow === id) this.follow = this.mine[0]?.q.id ?? null; this.lookT = 0; this.save(); }
  /** a step is done: on to the next, or paid */
  private next(q: Quest, c: ExtraCtx) {
    const st = this.on[q.id]; if (!st) return;
    if (st.s + 1 < q.steps.length) { this.on[q.id] = { ...st, s: st.s + 1, n: 0 }; this.begin(q, st.s + 1); this.lookT = 0; this.save(); return; }
    const p = c as PlaceCtx, was = this.title, pay = this.pay(q, st), g = q.gain ? gearOf(q.gain) : null, own = !!g && !!p.has?.(g.id);
    this.done[q.id] = q.daily ? this.day + 1 : 1; this.total++; this.drop(q.id); this.credit(q.credit);
    const sum = pay + (g && own ? Math.round(g.price / 2) : 0);
    if (g && !own) p.gain?.(g.id);
    p.paid(sum); p.sound("bell"); p.buzz?.(60);
    p.say(`${q.icon} ${q.name}: done! +${sum} 🪙${g && !own ? ` and ${some(g.name)} ${g.icon}, yours to use` : ""}${this.title > was ? ` · They call you ${TITLES[this.title]![1]} now` : ""}`, 4.5);
  }
  /** something fell to you */
  felled(kinds: readonly string[], how: How, c: ExtraCtx) {
    const p = c.host.player;
    for (const { q, st, step: s } of this.mine) {
      if (s.do !== "hunt" || (s.how?.cls && s.how.cls !== how.cls) || (s.how?.saddle && !how.saddle) || (s.at && Math.hypot(p.x - s.at.x, p.z - s.at.z) > BY)) continue;
      const n = kinds.filter((k) => PREY[s.kind].kinds.includes(k)).length; if (!n) continue;
      const now = Math.min(s.n, st.n + n); this.follow = q.id;
      if (now >= s.n) { this.next(q, c); const t = q.steps[st.s + 1]; c.say(`${q.icon} ${q.name}: ${t ? stepText(t).replace(/^Talk to/, "go and tell") : "done"}`, 3.4); }
      else { this.on[q.id] = { ...st, n: now }; this.save(); c.say(`${q.icon} ${q.name}: ${now} of ${s.n}`, 2.4); }
      return; // (one beast counts for one of them)
    }
  }

  // ── by talking ──
  /** whoever this quest waits for, and whether you have what they want */
  private waits(s: Step, bag: Record<string, number>) { return s.do === "talk" || s.do === "ride" ? s.who : s.do === "bring" && (bag[s.item] ?? 0) >= s.n ? s.who : null; }
  /** what somebody has to say besides, with a quest to give or one of yours to take further */
  speak(who: string, talk: Talk, c: PlaceCtx): Talk {
    this.day = Math.floor(c.clock().day);
    const nodes: Record<string, Node> = {}, first: Choice[] = [], more: Choice[] = [], bye: Choice = { label: "👋 I'm on my way", act: "close" };
    for (const { q, st, step: s } of this.mine) {
      if (this.waits(s, c.bag) === who && s.do !== "hunt" && s.do !== "find") {
        const last = st.s === q.steps.length - 1;
        nodes[`q:${q.id}`] = { text: st.late && last ? `${s.say} It's a pity about the hour, though. Half is fair, I think.` : s.say, choices: [bye, ...(last ? [{ label: "💬 Something else", next: talk.start }] : [])] };
        first.push({ label: `${q.icon} ${s.do === "bring" ? `Here: ${s.n} ${label(s.item).toLowerCase()}` : last ? `${q.name}: it's done` : q.name}`, next: `q:${q.id}`, go: () => { if (this.on[q.id]?.s === st.s && (s.do !== "bring" || c.take(s.item, s.n))) this.next(q, c); } });
      } else if (q.from === who) {
        nodes[`q:${q.id}`] = { text: `${q.yes}`, choices: [bye] }; more.push({ label: `${q.icon} About “${q.name}”`, next: `q:${q.id}` });
      }
    }
    const full = Object.keys(this.on).length >= MOST;
    for (const q of this.open(this.day)) if (q.from === who) {
      nodes[`q:${q.id}`] = { text: `${q.ask} It pays ${this.reward(q, undefined, c)}.`, choices: full ? [{ label: "You have enough on your hands already", next: talk.start }] : [{ label: "🛡️ I'll do it", next: `q:${q.id}:yes`, go: () => this.take(q, c) }, { label: "Not now", next: talk.start }] };
      nodes[`q:${q.id}:yes`] = { text: q.yes, choices: [bye] };
      more.push({ label: `❗ ${q.name}`, next: `q:${q.id}` });
    }
    if (!first.length && !more.length) return talk;
    const hi = talk.nodes[talk.start]!;
    return { ...talk, nodes: { ...talk.nodes, ...nodes, [talk.start]: { ...hi, choices: [...first, ...more, ...hi.choices] } } };
  }
  acts(c: PlaceCtx): PlaceAct[] {
    this.day = Math.floor(c.clock().day);
    const p = c.me, out: PlaceAct[] = [], names = new Set<string>();
    for (const { q, st, step: s } of this.mine) {
      const who = this.waits(s, c.bag); if (who) names.add(who);
      if (s.do !== "find") continue;
      const at = s.spots[st.n]!; if (Math.hypot(p.x - at.x, p.z - at.z) > 2.6) continue;
      out.push({ id: `quest:${q.id}`, icon: s.look === "tracks" ? "🐾" : "🎒", label: s.look === "tracks" ? "Read the tracks" : "Pick it up", go: () => {
        const now = this.on[q.id]; if (!now || now.s !== st.s || now.n !== st.n) return;
        c.sound("rustle"); c.say(`${q.icon} ${s.found[st.n]}`, 4); this.follow = q.id;
        if (st.n + 1 >= s.spots.length) this.next(q, c); else { this.on[q.id] = { ...now, n: st.n + 1 }; this.save(); }
      } });
    }
    // (somebody behind a counter, or by something else to do: a button of their own)
    for (const q of this.asking) names.add(q.from);
    for (const n of names) { const w = c.person?.(n); if (w && Math.hypot(w.x - p.x, w.z - p.z) < MEET && Math.abs(w.y - p.footY) < 1.8) out.push({ id: `quest:talk:${n}`, icon: "❗", label: `Talk to ${n}`, go: () => c.meet?.(n) }); }
    return out;
  }

  // ── where to go ──
  /** where a step is done, if that is known (near: a beast that is about) */
  private to(s: Step, st: State, c: ExtraCtx): XZ | null {
    const p = c.host.player;
    if (s.do === "find") return s.spots[st.n] ?? null;
    if (s.do === "hunt") { const far = !!s.at && Math.hypot(p.x - s.at.x, p.z - s.at.z) > BY - 100; return (far ? null : this.wild.nearest(s.kind, p.x, p.z, 240)) ?? s.at ?? null; }
    return c.person?.(s.who) ?? null;
  }
  private count(s: Step, st: State, bag: Record<string, number>) { return s.do === "hunt" && s.n > 1 ? `${st.n}/${s.n}` : s.do === "find" && s.spots.length > 1 ? `${st.n}/${s.spots.length}` : s.do === "bring" && (bag[s.item] ?? 0) < s.n ? `${Math.floor(bag[s.item] ?? 0)}/${s.n}` : ""; }
  /** the quest at the top of the screen */
  guide(c: PlaceCtx): Guide | null {
    const f = this.follow, ask = f?.startsWith("ask:") ? this.asking.find((o) => o.id === f.slice(4)) : null;
    if (ask) return { icon: "❗", text: `See ${ask.from}`, to: c.person?.(ask.from) ?? null };
    const o = this.mine.find((m) => m.q.id === f) ?? this.mine[0]; if (!o) return null;
    const { q, st, step: s } = o, n = this.count(s, st, c.bag), short = s.do === "hunt" ? `${hunt(s.kind)} ${s.kind === "king" ? "the king" : s.kind === "dead" ? "the dead" : seen(s.kind, s.n)}` : s.do === "find" ? `Find ${s.what}` : s.do === "bring" && n ? `Get ${label(s.item).toLowerCase()}` : `${s.do === "ride" ? "Ride to" : "See"} ${s.who}`;
    return { icon: q.icon, text: `${short}${n ? ` ${n}` : ""}`, to: s.do === "bring" && n ? null : this.to(s, st, c), left: this.left[q.id] };
  }
  /** what the map shows of them */
  chart(c: ExtraCtx) {
    const out = this.mine.flatMap(({ q, st, step }) => { const at = this.to(step, st, c); return at ? [{ x: at.x, z: at.z, name: `${q.icon} ${q.name}`, color: "#f2c14a" }] : []; });
    // (those who have something for you: one mark a place, as they stand close together)
    const near: { x: number; z: number; n: string[] }[] = [];
    for (const q of this.asking) { const w = c.person?.(q.from); if (!w) continue; const o = near.find((k) => Math.hypot(k.x - w.x, k.z - w.z) < 130); if (!o) near.push({ x: w.x, z: w.z, n: [q.from] }); else if (!o.n.includes(q.from)) o.n.push(q.from); }
    return [...out, ...near.map((k) => ({ x: k.x, z: k.z + 26, name: `❗${k.n.length > 1 ? k.n.length : ""}`, color: "#fff3c4" }))];
  }
  /** those who have work for you, for the foot of a notice board or the list */
  asks(c: PlaceCtx, credit?: string): Row[] {
    this.day = Math.floor(c.clock().day);
    return this.open(this.day).filter((q) => !credit || q.credit === credit).map((q) => { const w = c.person?.(q.from); return { icon: "❗", name: `${q.from}: ${q.name}`, sub: `${q.where}${w ? `, ${wayTo(c.me.x, c.me.z, w)}` : ""} · pays ${this.reward(q, undefined, c)}`, btn: this.follow === `ask:${q.id}` ? "Showing" : "Show me", ok: this.follow !== `ask:${q.id}`, go: () => { this.follow = `ask:${q.id}`; this.asking = this.open(this.day); this.save(); } }; });
  }
  /** what they call you, title by title, and every tale there is with what must come before it */
  road(c: PlaceCtx): Road {
    this.day = Math.floor(c.clock().day);
    const t = this.title, up = TITLES[t + 1], from = TITLES[t]![0], left = up ? up[0] - this.total : 0;
    const tales = this.list.flatMap((o): RoadItem[] => {
      const q = "on" in o ? null : o; if (!q || q.sworn) return [];
      const on = this.on[q.id], done = !!this.done[q.id], first = (q.needs ?? []).filter((n) => !this.done[n]).map((n) => this.quest(n, this.day)!.name), g = q.gain ? gearOf(q.gain) : null, shown = this.follow === q.id || this.follow === `ask:${q.id}`;
      return [{ icon: q.icon, name: q.name, state: done ? "own" : on ? "next" : first.length ? "locked" : "open", note: done ? "" : on ? "In hand" : first.length ? `First: ${first.join(", ")}` : "Ready for you",
        does: [`Pays ${q.pay} 🪙${g ? ` and ${some(g.name)}` : ""}`, ...(on ? [stepText(q.steps[on.s]!)] : [])], where: done ? undefined : `${q.from}, ${q.where}`,
        ...(done || first.length ? {} : { btn: shown ? "Showing" : "Show me", ok: !shown, go: () => { this.follow = on ? q.id : `ask:${q.id}`; this.asking = this.open(this.day); this.save(); } }) }];
    });
    const rank = ["next", "open", "locked", "own"], told = tales.filter((i) => i.state === "own").length;
    return { id: "quests", group: "Your name", icon: "🛡️", title: "Quests", rank: TITLES[t]![1], at: t, of: TITLES.length - 1, share: up ? (this.total - from) / (up[0] - from) : 1, left: up ? `${left} more quest${left === 1 ? "" : "s"} to ${up[1]}` : "The top title", open: tales.filter((i) => i.state === "open").length,
      how: [`Every quest you finish counts as one. You have done ${this.total}`, "People with a gold mark over their heads have one for you, and new ones come every day"],
      stops: stopsOf(t, TITLES.map(([n, name], i) => ({ name, need: i ? `${n} quests` : "Where everyone starts", gives: i ? [`Daily quests pay you ${Math.round(i * RAISE * 100)}% more`] : [] }))),
      more: { title: `The long tales, ${told} of ${tales.length} told`, items: tales.sort((a, b) => rank.indexOf(a.state) - rank.indexOf(b.state)) } };
  }
  /** the list of them, from the menu or a tap at the top of the screen */
  log(c: PlaceCtx) {
    const none = () => {}, all = () => c.panel("🛡️ Quests", () => {
      const t = this.title, up = TITLES[t + 1], asks = this.asks(c);
      return [
        ...this.mine.map(({ q, st, step }): Row => ({ icon: q.icon, name: `${q.name}${this.follow === q.id ? " · following" : ""}`, sub: `${stepText(step)}${this.count(step, st, c.bag) ? ` · ${this.count(step, st, c.bag)}` : ""}`, btn: "Open", ok: true, go: () => one(q.id) })),
        ...(this.mine.length ? [] : [{ icon: "🛡️", name: "No quest in hand", sub: asks.length ? "These people have something for you" : "New ones tomorrow", btn: "", ok: false, go: none }]),
        ...asks,
        { icon: "🎖️", name: `They call you: ${TITLES[t]![1]}`, sub: `${this.total} quest${this.total === 1 ? "" : "s"} done${t ? ` · daily quests pay ${Math.round(t * RAISE * 100)}% more` : ""}${up ? ` · ${up[1]} at ${up[0]}` : ""}`, btn: "", ok: false, go: none },
      ];
    }, false);
    const one = (id: string) => c.panel("🛡️ Quests", () => {
      const o = this.mine.find((m) => m.q.id === id), back: Row = { icon: "↩️", name: "All quests", sub: "", btn: "Back", ok: true, go: all }; if (!o) return [back];
      const { q, st, step: s } = o, at = this.to(s, st, c), n = this.count(s, st, c.bag);
      return [
        { icon: q.icon, name: q.name, sub: `For ${q.from}, ${q.where} · pays ${this.reward(q, st, c)}`, btn: this.follow === id ? "Following" : "Follow", ok: this.follow !== id, go: () => { this.follow = id; this.save(); } },
        ...q.steps.slice(0, st.s).map((d): Row => ({ icon: "✅", name: stepText(d), sub: "", btn: "", ok: false, go: none })),
        { icon: "👉", name: `${stepText(s)}${n ? ` · ${n}` : ""}`, sub: [at ? wayTo(c.me.x, c.me.z, at) : s.do === "hunt" ? (s.kind === "dead" || s.kind === "king" ? "Out at the barrows. What falls gets up again unless it is burnt" : s.kind === "troll" ? "They come out at dusk" : "They live out in the woods and hills, away from the towns") : "", s.do === "bring" ? s.hint ?? "" : "", this.left[id] !== undefined ? `${Math.ceil(this.left[id]!)} seconds left` : ""].filter(Boolean).join(" · "), btn: "", ok: false, go: none },
        { icon: "✋", name: "Give it up", sub: "They'll ask again if you come back", btn: "Give up", ok: true, go: () => { this.drop(id); all(); } }, back,
      ];
    }, false);
    all();
  }

  // ── every frame ──
  update(dt: number, t: number, c: ExtraCtx) {
    const p = c.host.player; dt = Math.min(dt, 0.25);
    for (const id of Object.keys(this.left)) {
      if ((this.left[id]! -= dt) > 0) continue;
      const o = this.mine.find((m) => m.q.id === id); delete this.left[id]; if (!o || o.step.do !== "ride") continue;
      if (o.step.strict) { this.drop(id); c.say(`⏳ Too late for “${o.q.name}”. See ${o.q.from} to try again`, 4); }
      else { this.on[id] = { ...o.st, late: true }; this.save(); c.say(`⏳ You're late. ${o.step.who} still wants it, but it pays half`, 3.4); }
    }
    if (Object.keys(this.left).length && (this.saveT -= dt) <= 0) { this.saveT = 5; this.save(); }
    if ((this.lookT -= dt) <= 0) {
      this.lookT = 1; this.day = Math.floor(c.clock().day); this.asking = Object.keys(this.on).length >= MOST ? [] : this.open(this.day);
      this.summon(t, c);
      if (!this.told && !c.away?.() && (this.hintT -= 1) <= 0) { this.told = true; this.save(); if (!this.total && !this.mine.length) c.say("❗ People with a gold mark over their heads have a quest for you. See ☰, Quests", 5); }
    }
    if (t - this.late < 0.03 && t >= this.late) return;
    this.late = t; const out: number[] = [], far = (o: XZ, r: number) => Math.hypot(o.x - p.x, o.z - p.z) > r;
    for (const { q, st, step: s } of this.mine) {
      if (s.do === "find") { const o = s.spots[st.n]!; if (!far(o, 90)) { this.lay(out, s.look, o, q.id); goldMark(out, o.x, this.heightAt(o.x, o.z) + 2.2, o.z, t); } }
      else if (s.do !== "hunt") { const w = c.person?.(s.who); if (w && !far(w, 60)) goldMark(out, w.x, w.y + 2.35, w.z, t); }
    }
    const over = new Set<string>(); for (const q of this.asking) { if (over.has(q.from)) continue; over.add(q.from); const w = c.person?.(q.from); if (w && !far(w, 45)) bang(out, w.x, w.y + 2.05, w.z, t); }
    if (out.length || this.mesh.length) { this.mesh = new Float32Array(out); this.v++; }
  }
  /** the beasts of a bounty come to its place when one of you is near, and none is there: whoever's seat is lowest brings them */
  private summon(t: number, c: ExtraCtx) {
    const p = c.host.player, seat = c.seat?.() ?? 0;
    for (const { q, step: s } of this.mine) {
      if (s.do !== "hunt" || !s.at || t < (this.came[q.id] ?? -1)) continue;
      const by = (o: XZ) => Math.hypot(o.x - s.at!.x, o.z - s.at!.z) < COMES;
      if (!by(p) || c.friends?.().some((f) => f.seat < seat && by(f)) || this.wild.nearest(s.kind, s.at.x, s.at.z, 260)) continue;
      if (this.wild.bring(s.kind, s.at.x, s.at.z)) this.came[q.id] = t + 30;
    }
  }
  /** what lies on the ground, made once for each place */
  private laid = new Map<string, number[]>();
  private lay(out: number[], look: "pack" | "tracks" | "kettle", o: XZ, id: string) {
    const key = `${id}:${o.x},${o.z}`; let m = this.laid.get(key);
    if (!m) { this.laid.set(key, (m = [])); const T = look === "pack" ? pack() : look === "kettle" ? kettle() : null; if (T) place(m, T, o.x, this.heightAt(o.x, o.z), o.z); else for (let k = 0; k < 6; k++) { const x = o.x + (k - 2.5) * 0.62, z = o.z + (k % 2 ? 0.2 : -0.2) + k * 0.12; place(m, print(), x, this.heightAt(x, z) + 0.05, z); } }
    for (const n of m) out.push(n);
  }
}

// ── what it looks like ──
function place(out: number[], T: Tris, x: number, y: number, z: number) { for (let i = 0; i < T.a.length; i += 6) out.push(x + T.a[i]!, y + T.a[i + 1]!, z + T.a[i + 2]!, T.a[i + 3]!, T.a[i + 4]!, T.a[i + 5]!, 41); }
/** a gold exclamation mark, turning */
function bang(out: number[], x: number, y: number, z: number, t: number) {
  const T = new Tris(), g = hex("#ffd45a"), c = Math.cos(t), s = Math.sin(t), b = Math.sin(t * 2) * 0.05;
  T.obox([0, 0.36 + b, 0], [c, 0, -s], [0, 1, 0], [s, 0, c], [0.055, 0.17, 0.055], g); T.obox([0, 0.08 + b, 0], [c, 0, -s], [0, 1, 0], [s, 0, c], [0.055, 0.055, 0.055], g); place(out, T, x, y, z);
}
/** a pedlar's pack, on its side: canvas, a rolled blanket, straps */
function pack() {
  const T = new Tris(), X: [number, number, number] = [0.96, 0.02, 0.28], Y: [number, number, number] = [0, 1, 0], Z: [number, number, number] = [-0.28, 0, 0.96];
  T.obox([0, 0.2, 0], X, Y, Z, [0.36, 0.2, 0.24], hex("#8a6a42")); T.obox([0, 0.46, 0], X, Y, Z, [0.4, 0.075, 0.1], hex("#a93a2e"));
  for (const k of [-0.2, 0.2]) T.obox([X[0] * k, 0.24, X[2] * k], X, Y, Z, [0.025, 0.31, 0.26], hex("#4a3422")); return T;
}
/** a copper kettle, dented, with its handle up */
function kettle() {
  const T = new Tris(), c = hex("#b8683a"), d = hex("#8a4a28");
  T.cylinder("y", 0, 0.2, 0, 0.24, 0.32, 10, c, d); T.cylinder("y", 0, 0.38, 0, 0.17, 0.06, 10, d, c); T.cylinder("y", 0, 0.43, 0, 0.035, 0.06, 6, d); T.obox([0.3, 0.28, 0], [0.8, 0.6, 0], [-0.6, 0.8, 0], [0, 0, 1], [0.12, 0.035, 0.035], d);
  for (const k of [-1, 1]) T.box(-0.02, 0.36, k * 0.18 - 0.015, 0.02, 0.6, k * 0.18 + 0.015, d); T.box(-0.02, 0.58, -0.19, 0.02, 0.62, 0.19, d); return T;
}
/** one paw's print, pressed into the ground: a pad and four toes */
function print() {
  const T = new Tris(), d = hex("#2c211a"), blot = (x: number, z: number, r: number) => { for (let k = 0; k < 6; k++) { const a = (k * Math.PI) / 3, b = a + Math.PI / 3; T.tri([x, 0.01, z], [x + Math.cos(b) * r, 0, z + Math.sin(b) * r], [x + Math.cos(a) * r, 0, z + Math.sin(a) * r], d); } };
  blot(0, 0, 0.13); for (const [x, z] of [[0.15, -0.13], [0.2, -0.045], [0.2, 0.045], [0.15, 0.13]] as const) blot(x, z, 0.05); return T;
}
