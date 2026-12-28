/**
 * What there is to do at the barrows (barrows.ts is the ground, dead.ts who walks there): the need-fires that keep the dead
 * off, what lies in the tombs and what lifting it stirs up, and the two who have kept their wits. Ketil the steersman and
 * Asa the weaver have no use for coins: they barter, and hacksilver is what the dead count in.
 */
import { Tris, hex } from "../farm/farm-scene";
import type { NetPart } from "../farm/scene";
import { label } from "../game/cook";
import type { Spot } from "../game/kitchen";
import type { Extra, ExtraCtx } from "../game/layout";
import { campfire, coldCampfire, put as lay } from "../game/models";
import { Places, onceADay, spot, type Marks, type Place, type PlaceAct, type PlaceCtx, type Row } from "../game/places";
import { setting } from "../game/setting";
import { OnShow, along, type Shown } from "../game/shown";
import type { Talk } from "../game/talk";
import { FIRES, LEVEL, SIGN, barrow, type Barrow } from "./barrows";
import { BACK, Dead, KING_BACK, isNight, type Walker } from "./dead";
import { KINGS, SHIPS, WEAVERS } from "./mounds";
import { within } from "./plan";

const ID = "barrows";
/** what the dead count in; what their blades were made of; and the king's own */
export const SILVER = "Hacksilver", IRON = "Barrow iron", RING = "Gold arm ring";
/** what the tombs give up, for the check: from here and nowhere else */
export const FOUND = [SILVER, IRON, RING, "Bone ash"] as const;

// ───────────────────────── the need-fires ─────────────────────────
/** what lights one, and the hours it burns: from dusk to dawn */
const FUEL = [["Wood", 2], ["Candles", 1]] as const, BURNS = 10, SEEN = 90;
export class NeedFires implements Extra {
  mesh: Float32Array = new Float32Array(0); v = 0;
  private until: number[]; private spots: Spot[]; private lit: Spot[] = []; private drawn = ""; private readonly key = `${setting.save}island-needfires-1`;
  constructor(heightAt: (x: number, z: number) => number) {
    this.spots = FIRES.map(([x, z]) => ({ at: "pot", x, y: heightAt(x, z), z, yaw: 0, camp: true })); this.until = FIRES.map(() => 0);
    try { this.hear(JSON.parse(localStorage.getItem(this.key) ?? "[]")); } catch { /* none is burning */ }
    this.lit = this.spots.filter((_, i) => this.until[i]! > 0); // (what was on one goes on cooking; those burnt down go out with the first look at the clock)
  }
  private hear(l: unknown) { if (Array.isArray(l) && l.length === this.until.length && l.every(Number.isFinite)) this.until = [...l]; }
  readonly net: NetPart = { id: "needfires", tell: () => ({ until: this.until }), hear: (m) => { this.hear(m.until); this.save(); } };
  save() { try { localStorage.setItem(this.key, JSON.stringify(this.until)); } catch { /* private mode */ } }
  get hearths(): readonly Spot[] { return this.lit; }
  private now(c: ExtraCtx) { const { day, hour } = c.clock(); return Math.floor(day) * 24 + hour; }
  update(_dt: number, _t: number, c: ExtraCtx) {
    const now = this.now(c), p = c.host.player;
    this.until.forEach((u, i) => { if (u > now + BURNS + 1) this.until[i] = now + BURNS; else if (u && u <= now) this.until[i] = c.cooking?.(this.spots[i]!) ? now + 0.05 : 0; });
    const lit = this.spots.filter((_, i) => this.until[i]! > now); if (lit.length !== this.lit.length || lit.some((s, i) => s !== this.lit[i])) this.lit = lit;
    const near = this.spots.filter((s) => Math.hypot(s.x - p.x, s.z - p.z) < SEEN), key = near.map((s) => `${this.spots.indexOf(s)}${lit.includes(s) ? "+" : ""}`).join(); if (key === this.drawn) return;
    this.drawn = key; const out: number[] = []; for (const s of near) lay(lit.includes(s) ? campfire() : coldCampfire(), s.x, s.y, s.z, s.yaw, out);
    this.mesh = new Float32Array(out); this.v++;
    for (const s of near) c.host.world.grass?.clear([s.x - 0.55, s.y, s.z - 0.55, s.x + 0.55, s.y + 1, s.z + 0.55]);
  }
  private light(i: number): PlaceAct {
    return { id: `needfire-${i}`, icon: "🔥", label: "Light the need-fire", go: (c) => {
      const f = FUEL.find(([k, n]) => (c.bag[k] ?? 0) >= n); if (!f || !c.take(f[0], f[1])) { c.say("It takes 2 wood, or a candle", 2); return; }
      this.until[i] = this.now(c) + BURNS; c.sound("knock"); c.buzz?.(25); c.say("🔥 It will burn till morning. The dead won't come near it", 2.6); this.save(); c.save();
    } };
  }
  private near(c: PlaceCtx, reach: number) { return this.spots.findIndex((s, i) => this.until[i]! <= 0 && Math.hypot(s.x - c.me.x, s.z - c.me.z) < reach && Math.abs(s.y - c.me.footY) < 1.5); }
  acts(c: PlaceCtx): PlaceAct[] { const i = this.near(c, 2.2); return i < 0 ? [] : [this.light(i)]; }
  tapAt(c: PlaceCtx, eye: readonly number[], dir: readonly number[]) { const i = this.near(c, 3.2), s = this.spots[i]; return s && along(eye, dir, s.x, s.y + 0.4, s.z, 0.6) !== null ? this.light(i) : null; }
}

// ───────────────────────── bartering with the dead ─────────────────────────
type Swap = { give: string; n: number; get: string; m: number; /** how many times a day */ day: number; say: string };
const KETIL: readonly Swap[] = [
  { give: "Ale", n: 1, get: SILVER, m: 1, day: 4, say: "He can't taste it. He says he can remember it" }, { give: "Salt fish", n: 1, get: SILVER, m: 1, day: 3, say: "It smells of the sea, he says" },
  { give: SILVER, n: 1, get: IRON, m: 1, day: 2, say: "Out of the ship's rivets: for a blade that puts them down for good" },
];
const ASA: readonly Swap[] = [
  { give: "Wool", n: 3, get: SILVER, m: 1, day: 2, say: "She weaves all night, and runs out" }, { give: "Candles", n: 1, get: SILVER, m: 1, day: 3, say: "A warm light, for once" },
  { give: SILVER, n: 1, get: "Dried herbs", m: 3, day: 2, say: "They mend you a little. She has no need of them" }, { give: SILVER, n: 2, get: "Cloth", m: 1, day: 2, say: "Close and even. She has had time to practise" },
];
export const SWAPS = { Ketil: KETIL, Asa: ASA } as const;
function barter(who: keyof typeof SWAPS, at: { x: number; z: number }): Place {
  const rows = (c: PlaceCtx, m: Marks) => (): Row[] => SWAPS[who].map((s) => {
    const k = `${s.give}>${s.get}`, d = Math.floor(c.clock().day) + 1, v = m.get(k), done = Math.floor(v / 100) === d ? v % 100 : 0, left = s.day - done, have = Math.floor(c.bag[s.give] ?? 0), many = (item: string, n: number) => `${n} ${label(item).toLowerCase()}`;
    return { icon: c.icon(s.get), name: `${many(s.get, s.m)} for ${many(s.give, s.n)}`, sub: left <= 0 ? "No more today" : `${s.say} · you have ${have}`, btn: left <= 0 ? "" : "Swap", ok: left > 0 && have >= s.n, go: () => { if (!c.take(s.give, s.n)) return; m.set(k, d * 100 + done + 1); c.give(s.get, s.m); c.sound("lift"); } };
  });
  return { id: `barter-${who}`, near: spot(at.x, LEVEL, at.z, 2.6), acts: (c, m) => [{ id: `barter-${who}`, icon: "🤝", label: `Barter with ${who}`, go: () => c.panel(`🤝 ${who} · no coins, only silver`, rows(c, m)) }] };
}

// ───────────────────────── what they say ─────────────────────────
const bye = { label: "👋 Rest well", act: "close" as const };
const ketil = (): Talk => ({ name: "Ketil", role: "Steersman, dead these many years", icon: "⛵", start: "hi", nodes: {
  hi: { text: isNight() ? "Sit, if you came in quietly. The two by the door are out walking. They'll want their beds at sunrise." : "Softly! Those two behind you wake at a heavy step. I don't mind company. They do.", choices: [{ label: "💀 How are you still talking?", next: "how" }, { label: "🔥 How do I stop them?", next: "stop" }, { label: "👑 Who is in the big mound?", next: "king" }, bye] },
  how: { text: "I was asleep when the great fight came, and it shook the world, and I woke. Most of us woke angry. I woke thirsty. Bring ale and I'll pay in silver. I've no use for coins, I don't know the faces on them.", choices: [{ label: "🔥 How do I stop them?", next: "stop" }, bye] },
  stop: { text: "Iron puts them down, and they get up again. Burn them where they lie: a stick of wood is enough. Or draw them close to a fire, for they won't walk up to one, but one that falls beside it takes light.", choices: [{ label: "⚔️ Is there no better way?", next: "blade" }, bye] },
  blade: { text: "Their own iron. Four bars of it out of these mounds, a strip of leather, and the ash of one who has been burnt, on a smith's anvil. A blade like that and they stay down. I'll swap you a bar for a bit of silver.", choices: [{ label: "👑 Who is in the big mound?", next: "king" }, bye] },
  king: { text: "Don't say his name, he likes it. He was buried with his silver and he counts it. By day he stands before his seat. Winter nights, when there are lights in the sky, he goes out to look for whoever is short a piece.", choices: [{ label: "🔥 How do I stop them?", next: "stop" }, bye] },
} });
const asa = (): Talk => ({ name: "Asa", role: "Weaver, dead longer than she'll say", icon: "🧶", start: "hi", nodes: {
  hi: { text: "Mind the thread. You're warm! I could tell from the door. Don't look at my sisters too long, and don't run, whatever they do.", choices: [{ label: "🧶 What are you weaving?", next: "weave" }, { label: "💀 Your sisters?", next: "sisters" }, { label: "🔥 The stones outside, with the ash in them?", next: "fires" }, bye] },
  weave: { text: "The same cloth. It was to be finished for a wedding. Now I do it to keep my hands from doing what theirs do. Use the loom yourself, if you've wool. It's glad of a warm hand.", choices: [{ label: "💀 Your sisters?", next: "sisters" }, bye] },
  sisters: { text: "They are quick, and they don't know me. If you put them to rest it is a kindness, but it doesn't last. They're back on their slabs in a few days. Everything is, here.", choices: [{ label: "🔥 How do I put them to rest?", next: "fires" }, bye] },
  fires: { text: "Need-fires. The living used to keep one at every door, and we slept. Two sticks of wood will light one till morning, and nothing of ours will come within five steps of it.", choices: [{ label: "🧶 What are you weaving?", next: "weave" }, bye] },
} });

// ───────────────────────── what was buried with them ─────────────────────────
const bright = hex("#cfd4d8"), dull = hex("#9aa1a8"), gold = hex("#e0ac3c"), goldB = hex("#b5822a"), rust = hex("#6a4a3c"), rustB = hex("#8a5a40"), wool = hex("#e6dcc6"), woolB = hex("#cfc2a6"), hemp = hex("#a98a58");
const model = (draw: (t: Tris) => void) => { const t = new Tris(); draw(t); return t.a; };
const bar = (t: Tris, x: number, y: number, z: number, a: number, len: number, w: number, h: number, c: readonly [number, number, number]) => t.obox([x, y, z], [Math.cos(a), 0, -Math.sin(a)], [0, 1, 0], [Math.sin(a), 0, Math.cos(a)], [len / 2, h / 2, w / 2], c as [number, number, number]);
/** cut-up bowls, bent rings and coins nobody knows, in a heap */
const hoard = () => model((t) => { t.cylinder("y", 0, 0.03, 0, 0.3, 0.06, 9, dull, bright); t.cylinder("y", 0.02, 0.08, 0, 0.21, 0.05, 8, dull, bright); t.cylinder("y", -0.02, 0.125, 0.02, 0.12, 0.05, 7, dull, bright); for (let i = 0; i < 11; i++) { const a = i * 2.4, r = 0.1 + (i % 4) * 0.055; bar(t, Math.cos(a) * r, 0.17 - r * 0.42, Math.sin(a) * r, a, 0.1 + (i % 3) * 0.03, 0.035, 0.03, i % 4 ? bright : gold); } });
/** a heavy open ring, its ends cut square, lying flat */
const ring = () => model((t) => { const n = 12, R = 0.085; for (let i = 0; i < n - 1; i++) { const a = 0.35 + (i / (n - 1)) * (Math.PI * 2 - 0.7), b = 0.35 + ((i + 1) / (n - 1)) * (Math.PI * 2 - 0.7), m = (a + b) / 2; bar(t, Math.sin(m) * R, 0.018, Math.cos(m) * R, m, 2 * R * Math.sin((b - a) / 2) + 0.012, 0.028, 0.036, i % 2 ? gold : goldB); } });
/** old bars, rusted together: `n` across, and as many less one on top */
const bars = (n: number) => model((t) => { for (let i = 0; i < n; i++) bar(t, 0, 0.03, (i - (n - 1) / 2) * 0.1, 0.06 * (i % 2 ? 1 : -1), 0.52, 0.075, 0.06, i % 2 ? rust : rustB); for (let i = 0; i < n - 1; i++) bar(t, 0.02, 0.09, (i - (n - 2) / 2) * 0.1, 0.12, 0.48, 0.07, 0.06, i % 2 ? rustB : rust); });
const fleece = () => model((t) => { for (const [x, y, z, r] of [[-0.09, 0.07, 0.03, 0.12], [0.09, 0.07, -0.04, 0.12], [0, 0.13, 0.05, 0.11]] as const) { t.cylinder("y", x, y, z, r, r * 1.1, 7, woolB, wool); t.cylinder("y", x, y + r * 0.6, z, r * 0.66, r * 0.4, 7, wool, wool); } });
const coil = () => model((t) => { for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = 0.15 - k * 0.012; bar(t, Math.sin(a) * r, 0.025 + k * 0.045, Math.cos(a) * r, a, 0.12, 0.04, 0.045, hemp); } });

export function barrows(heightAt: (x: number, z: number) => number, campfires: () => readonly { x: number; z: number }[], laid: (kind: Walker, c: ExtraCtx) => void) {
  const fires = new NeedFires(heightAt), king = barrow("king"), ship = barrow("ship"), weaver = barrow("weaver");
  const dead = new Dead(heightAt, () => [...fires.hearths, ...campfires()], laid, (who) => (who === "Ketil" ? ketil() : asa()));
  const put = (o: Barrow, x: number, y: number, z: number, yaw = 0) => { const [X, Z] = within(o, x, z); return { x: X, y: LEVEL + y, z: Z, yaw: o.yaw + yaw }; };
  /** lifting it is heard by whoever lies there */
  const take = (id: string, icon: string, name: string, o: Barrow, at: ReturnType<typeof put>, tris: number[], item: string, n: number, back: number, said: string, more: Partial<Shown> = {}): Shown => ({ id, icon, name, ...at, tris, item, n, back, said, r: 0.35, up: 0.08, shut: (c) => { dead.stir(o.id, !!c.me.low); return null; }, ...more });
  const use = (id: string, icon: string, at: ReturnType<typeof put>, r: number, label: string, go: (c: PlaceCtx, m: Marks) => void, more: Partial<Shown> = {}): Shown => ({ id, icon, name: id, ...at, r, use: (c, m) => ({ label, go: () => go(c, m) }), ...more });
  const lamp = (o: Barrow, l: { x: number; z: number }, i: number) => use(`lamp-${o.id}${i}`, "🕯️", put(o, l.x, 1.15, l.z), 0.3, "Look into the light", (c) => { c.say(`🕯️ ${dead.told(o)}`, 3); }, { last: true });
  const shown: Shown[] = [
    take("hoard", "🥈", "the silver", king, put(king, KINGS.hoard.x, 0.44, KINGS.hoard.z), hoard(), SILVER, 3, 4, "🥈 +3 hacksilver. Something shifts its feet"),
    take("ring", "💍", "the arm ring", king, put(king, KINGS.ring.x, KINGS.ringTop, KINGS.ring.z), ring(), RING, 1, KING_BACK, "💍 A gold arm ring! The castle's steward would give a good price", { r: 0.2 }),
    take("king-iron", "⛓️", "the iron", king, put(king, KINGS.iron.x, 0.4, KINGS.iron.z, 0.2), bars(3), IRON, 2, 4, "⛓️ +2 barrow iron. Four make a blade the dead don't get up from"),
    use("seat", "👑", put(king, KINGS.seat.x, 0.75, KINGS.seat.z), 0.5, "Sit in the high seat", (c, m) => {
      if (dead.about("king")) { dead.stir("king", false); c.say("👑 That seat is taken", 2); return; }
      const o = onceADay(c, m, "sat"); if (o.ready) { o.done(); c.rest(6); } c.say("👑 Cold as a well. All the same, you feel nobody will trouble you today", 2.8);
    }),
    take("ship-iron", "⛓️", "the iron", ship, put(ship, SHIPS.iron.x, 0.36, SHIPS.iron.z, 1.4), bars(2), IRON, 1, 3, "⛓️ +1 barrow iron. “Take it,” says Ketil. “It only holds the ship together”"),
    take("rope", "🪢", "the rope", ship, put(ship, SHIPS.chest.x, SHIPS.chestTop, SHIPS.chest.z), coil(), "Rope", 1, 3, "🪢 +1 rope. Dry as the day it was twisted", { r: 0.25 }),
    ...SHIPS.casks.map((k, i) => use(`cask${i}`, "🍺", put(ship, k.x, 0.8, k.z), 0.45, "Draw a horn of old mead", (c, m) => { const o = onceADay(c, m, "drunk"); if (!o.ready) { c.say("🍺 Only the lees now. Try tomorrow", 1.8); return; } o.done(); c.sound("pour"); c.feed(6); c.drink?.(35); c.say("🍺 A hundred years old. It has opinions", 2.2); })),
    take("wool", "🧶", "the wool", weaver, put(weaver, WEAVERS.basket.x, 0.3, WEAVERS.basket.z), fleece(), "Wool", 2, 2, "🧶 +2 wool. “There's always more,” says Asa. “I don't ask from where”", { r: 0.28 }),
    use("loom", "🧵", put(weaver, WEAVERS.loom.x, 1.1, WEAVERS.loom.z), 0.6, "Weave at Asa's loom", (c, m) => {
      const o = onceADay(c, m, "wove"); if (!o.ready) { c.say("🧵 “That's enough for one day,” says Asa. “You'll go cold”", 2.2); return; }
      if (!c.take("Wool", 2)) { c.say("🧵 It takes 2 wool", 1.8); return; } o.done(); c.sound("click"); c.give("Cloth", 1); c.say("🧵 +1 cloth. Your hands knew how before you did", 2.4);
    }),
    ...KINGS.lamps.map((l, i) => lamp(king, l, i)), ...SHIPS.lamps.map((l, i) => lamp(ship, l, i)), ...WEAVERS.lamps.map((l, i) => lamp(weaver, l, i)),
    use("rune-stone", "🪨", { x: SIGN.x, y: LEVEL + 1.3, z: SIGN.z, yaw: SIGN.yaw }, 0.7, "Read the stone", (c) => c.panel("🪨 The stone by the road", () => ([
      ["💀", "“By day we sleep”", "Creep in, and they lie still. Walk, run or lift something, and they hear. They won't follow you into daylight"],
      ["🌙", "“By night we walk”", "They come out after dark, and never go far from the mounds. On winter nights the king walks too"],
      ["🔥", "“Fire keeps us”", "They won't come near one. Light the need-fires with 2 wood, or lay a fire of your own"],
      ["⚔️", "“Iron does not”", `What you cut down gets up again, unless it is burnt where it lies (1 wood). Then it rests for ${BACK} days, the king for ${KING_BACK}`],
    ] as const).map(([icon, name, sub]): Row => ({ icon, name, sub, btn: "", ok: false, go: () => {} }))), { reach: 2.6 }),
  ];
  const at = (o: Barrow, p: { x: number; z: number }) => { const [x, z] = within(o, p.x, p.z); return { x, z }; };
  const show = new OnShow(ID, shown), places = new Places(ID, [barter("Ketil", at(ship, SHIPS.ketil)), barter("Asa", at(weaver, WEAVERS.asa))]);
  return { dead, fires, shown, extras: (): Extra[] => [fires, dead, show, show.mark, places] };
}
