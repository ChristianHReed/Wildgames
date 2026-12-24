/**
 * A handcart: take the handles and it comes along behind you, turning as a cart on one axle does. It carries six crates
 * or barrels where your arms carry one, so it is to the roads what the boats are to the sea. It stops at walls and deep
 * water, stays where you leave it, and keeps its load.
 */
import { setting } from "./setting";
import { put } from "./models";
import { BOX_SIZE } from "./props";
import type { Aged, Extra, Wares } from "./layout";
import type { Cargo } from "./boat";
import { accepts, HOLDS, count, takes, type Box } from "./storage";
import { carryAge } from "./pantry";
import type { PlaceAct, PlaceCtx } from "./places";
import type { ExtraCtx } from "./layout";
import type { NetPart } from "../farm/scene";

/** from the axle to your hands (m); how much it holds */
const REACH = 1.7;
export const CART_HOLDS = 6;
/** where each box stands on the bed (across, along; the last two on top of the first four) */
const SLOTS = [[-0.24, -0.45], [0.24, -0.45], [-0.24, 0.25], [0.24, 0.25], [0, -0.45], [0, 0.25]] as const, BED = 0.64, AXLE = 0.5;

/** what carries boxes, however it is moved: this cart, or one with a horse (wagon.ts) */
export type Loaded = { load: Box[]; readonly holds: number; save(): void };
/** its load, as the market it stands by sees it */
export const waresOf = (w: Loaded, name: string, icon: string, x: number, z: number): Wares => ({ name, icon, x, z, holds: w.holds, load: w.load, stow: (b) => { if (w.load.length >= w.holds) return false; w.load.push({ ...b, x: 0, y: 0, z: 0, yaw: 0 } as Box); w.save(); return true; }, sell: (gone) => { w.load = w.load.filter((b) => !gone.has(b)); w.save(); },
  pack: (k, n, from) => packIn(w, k, n, from), unpack: (k, n, to) => packOut(w, k, n, to), roomFor: (k) => roomIn(w, k) });
/** what a cart's crates take loose out of a pack: into the ones that take it, then into a new one while there is room for another */
export function packIn(w: Loaded, k: string, n: number, from: Aged) {
  const kind = crateFor(k); let left = Math.min(n, Math.floor(from.items[k] ?? 0)), moved = 0;
  const load = w.load.map((b) => ({ ...b, items: { ...b.items }, ages: { ...b.ages } }));
  while (left > 0) {
    let b = load.find((o) => !o.tag && accepts(o, k) && count(o) < HOLDS[o.kind].cap);
    if (!b) { if (!kind || load.length >= w.holds) break; b = { kind, x: 0, y: 0, z: 0, yaw: 0, items: {}, ages: {} } as unknown as (typeof load)[number]; load.push(b); }
    const m = Math.min(left, HOLDS[b.kind].cap - count(b)); carryAge(k, m, from, { items: b.items, ages: b.ages });
    b.items[k] = (b.items[k] ?? 0) + m; from.items[k]! -= m; if (from.items[k]! < 1e-6) delete from.items[k]; left -= m; moved += m;
  }
  if (moved) { w.load = load; w.save(); }
  return moved;
}
/** ... and hand back (the crates stay on it) */
export function packOut(w: Loaded, k: string, n: number, to: Aged) {
  let left = n;
  const load = w.load.map((b) => ({ ...b, items: { ...b.items }, ages: { ...b.ages } }));
  for (const b of load) if (!b.tag && left > 0 && (b.items[k] ?? 0) > 0) {
    const m = Math.min(left, b.items[k]!); carryAge(k, m, { items: b.items, ages: b.ages }, to);
    to.items[k] = (to.items[k] ?? 0) + m; b.items[k]! -= m; if (b.items[k]! < 1e-6) delete b.items[k]; left -= m;
  }
  if (left < n) { w.load = load; w.save(); }
  return n - left;
}
/** what a thing travels in: a crate, a barrel for the catch, a jar for oil (none: a chest is the only place for it) */
const crateFor = (k: string) => (["crate", "barrel", "jar"] as const).find((b) => takes(b, k));
const roomIn = (w: Loaded, k: string) => w.load.reduce((a, b) => a + (!b.tag && accepts(b, k) ? Math.max(0, HOLDS[b.kind].cap - count(b)) : 0), 0) + (w.holds - w.load.length) * (crateFor(k) ? HOLDS[crateFor(k)!].cap : 0);
/** the same for a boat (game/boat.ts), whose crates each have a place aboard: a new one goes only where she finds room for it */
export function waresOfBoat(b: { hold: Cargo[]; deckLoad: Cargo[]; readonly capacity: number; readonly room: number; setCargo(hold: readonly Cargo[], deck: readonly Cargo[]): void; stow(c: Cargo): boolean }, name: string, icon: string, x: number, z: number, sell: Wares["sell"], save: () => void): Wares {
  const aboard = (extra: number): Loaded => { const h = b.hold.length, l = [...b.hold, ...b.deckLoad] as Box[]; return { get load() { return l; }, set load(n) { b.setCargo(n.slice(0, h), n.slice(h)); save(); }, holds: l.length + extra, save() {} }; };
  return { name, icon, x, z, holds: b.capacity, load: aboard(0).load, stow: (k) => b.stow(k), sell, unpack: (k, n, to) => packOut(aboard(0), k, n, to), roomFor: (k) => roomIn(aboard(Math.max(0, b.room)), k),
    pack: (k, n, from) => {
      let moved = packIn(aboard(0), k, n, from);
      while (moved < n && b.room > 0) {
        const one: Loaded = { load: [], holds: 1, save() {} }, m = packIn(one, k, n - moved, from); if (!m) break;
        if (!b.stow(one.load[0]!)) { packOut(one, k, m, from); break; }
        moved += m; save();
      }
      return moved;
    } };
}
/** put the box in your arms on it, or take the last one off */
export function loadActs(c: PlaceCtx, w: Loaded, id: string, name: string): PlaceAct[] {
  const p = c.me, top = w.load[w.load.length - 1], list: PlaceAct[] = [];
  if (top) list.push({ id: `${id}-unload`, icon: "🙌", label: `Unload (${w.load.length})`, go: () => { w.load.pop(); const { id: _old, ...b } = top; c.stores.lift(c.stores.add({ ...b, x: p.x, y: p.footY, z: p.z, yaw: p.yaw })); c.sound("lift"); w.save(); } });
  if (w.load.length < w.holds) list.push({ id: `${id}-load`, icon: "🛒", label: `Load the ${name}`, when: ["carry"], go: () => {
    const b = c.stores.carried; if (!b) return;
    c.stores.remove(b); w.load.push(b); c.sound("knock"); c.say(`On the ${name}: ${w.load.length} of ${w.holds}`, 1.4); w.save();
  } });
  return list;
}

export class Cart implements Extra, Loaded {
  readonly holds = CART_HOLDS;
  mesh: Float32Array = new Float32Array(0); v = 0;
  x: number; z: number; yaw: number; y = 0;
  load: Box[] = [];
  private held = false; private tilt = 0; private was = [0, 0]; private drawn = ""; private key: string;
  /** `model`: the empty cart (6 floats a vertex), its axle over the origin, handles toward +z */
  constructor(id: string, private model: number[], at: { x: number; z: number; yaw: number }, private heightAt: (x: number, z: number) => number, private waterY = 0) {
    this.x = at.x; this.z = at.z; this.yaw = at.yaw; this.key = `${setting.save}island-cart-1:${id}`; this.net.id = `cart:${id}`;
    try { const s = JSON.parse(localStorage.getItem(this.key) ?? "null"); if (s) { this.x = +s.x; this.z = +s.z; this.yaw = +s.yaw; this.load = Array.isArray(s.load) ? s.load.slice(0, CART_HOLDS) : []; } } catch { /* where it was built */ }
    this.y = heightAt(this.x, this.z);
  }
  save() { try { localStorage.setItem(this.key, JSON.stringify({ x: this.x, z: this.z, yaw: this.yaw, load: this.load })); } catch { /* private mode */ } }
  /** (online) where another player has it: x, z, yaw, and whose hands it is in (−1: nobody's) */
  private goal: number[] | null = null;
  private get other() { return !this.held && !!this.goal && this.goal[3]! >= 0; }
  readonly net: NetPart = {
    id: "",
    tell: (me) => ({ at: this.goal ?? [this.x, this.z, this.yaw, this.held ? me : -1], load: this.load }),
    hear: (m, _from, me) => {
      if (Array.isArray(m.at) && m.at.length === 4 && m.at.every(Number.isFinite) && (!this.held || (m.at[3] >= 0 && m.at[3] < me))) { this.held = false; this.goal = m.at; }
      if (Array.isArray(m.load)) this.load = m.load.filter((b: Box) => b && b.kind in BOX_SIZE && b.items && typeof b.items === "object").slice(0, CART_HOLDS);
      this.save();
    },
    left: (seat) => { if (this.goal?.[3] === seat) this.goal[3] = -1; },
  };
  grips() { return this.held; }
  /** the floor under a wheel: a quay or a bridge if there is one near this height, else the ground */
  private floor(c: ExtraCtx, x: number, z: number) {
    for (let y = this.y + 0.6; y > this.y - 0.9; y -= 0.1) if (c.host.world.solid(x, y, z)) { let lo = y, hi = y + 0.1; for (let i = 0; i < 4; i++) { const m = (lo + hi) / 2; if (c.host.world.solid(x, m, z)) lo = m; else hi = m; } return lo; }
    return this.heightAt(x, z);
  }
  private blocked(c: ExtraCtx, x: number, y: number, z: number, yaw: number) {
    if (y < this.waterY - 0.35 || Math.abs(y - this.y) > 0.55) return true;
    const s = Math.sin(yaw), k = Math.cos(yaw);
    for (const [lx, lz] of [[-0.65, -0.7], [0.65, -0.7], [-0.65, 0.5], [0.65, 0.5], [0, -0.85]] as const) if (c.host.world.solid(x + lx * k + lz * s, y + 0.75, z - lx * s + lz * k)) return true;
    return false;
  }
  update(dt: number, _t: number, c: ExtraCtx) {
    const p = c.host.player;
    if (this.held) {
      const dx = p.x - this.x, dz = p.z - this.z, d = Math.hypot(dx, dz);
      if (c.seated || p.swimming || d > 4) this.held = false;
      else if (Math.abs(d - REACH) > 0.004 && d > 0.05) {
        const x = p.x - (dx / d) * REACH, z = p.z - (dz / d) * REACH, yaw = Math.atan2(dx, dz), y = this.floor(c, x, z);
        // (stuck fast already: anything that moves it is allowed)
        if (this.blocked(c, x, y, z, yaw) && !this.blocked(c, this.x, this.y, this.z, this.yaw)) { p.x = this.was[0]!; p.z = this.was[1]!; }
        else { this.x = x; this.z = z; this.yaw = yaw; this.y += (y - this.y) * Math.min(1, dt * 14); }
      }
      this.was = [p.x, p.z];
    }
    const g = this.goal;
    if (g && !this.held) {
      const k = Math.hypot(g[0]! - this.x, g[1]! - this.z) > 8 ? 1 : Math.min(1, dt * 10), dy = Math.atan2(Math.sin(g[2]! - this.yaw), Math.cos(g[2]! - this.yaw));
      this.x += (g[0]! - this.x) * k; this.z += (g[1]! - this.z) * k; this.yaw += dy * k; this.y = k === 1 ? this.heightAt(this.x, this.z) : this.y + (this.floor(c, this.x, this.z) - this.y) * Math.min(1, dt * 14);
    }
    this.tilt += ((this.other ? 0.33 : this.held ? 0.33 + Math.max(-0.3, Math.min(0.3, (p.footY - this.y) / REACH)) : 0) - this.tilt) * Math.min(1, dt * 10);
    this.draw();
  }
  private draw() {
    const key = [this.x, this.y, this.z, this.yaw, this.tilt].map((v) => v.toFixed(3)).join() + this.load.map((b) => `${b.id}:${JSON.stringify(b.items)}`).join();
    if (key === this.drawn) return;
    this.drawn = key;
    const local: number[] = [], out: number[] = [], s = Math.sin(this.tilt), k = Math.cos(this.tilt);
    put(this.model, 0, 0, 0, 0, local);
    this.load.forEach((b, i) => { const [x, z] = SLOTS[i]!, on = i < 4 ? BED : BED + BOX_SIZE[(this.load[i === 4 ? 0 : 2] ?? b).kind].h; put(this.boxModel?.(b) ?? [], x, on, z, Math.PI / 2, local); });
    for (let i = 0; i < local.length; i += 7) { const y = local[i + 1]! - AXLE, z = local[i + 2]!; local[i + 1] = AXLE + y * k + z * s; local[i + 2] = z * k - y * s; }
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw);
    for (let i = 0; i < local.length; i += 7) { const x = local[i]!, z = local[i + 2]!; out.push(this.x + x * cy + z * sy, this.y + local[i + 1]!, this.z - x * sy + z * cy, local[i + 3]!, local[i + 4]!, local[i + 5]!, local[i + 6]!); }
    this.mesh = new Float32Array(out); this.v++;
  }
  private boxModel: ((b: Box) => number[]) | null = null;
  acts(c: PlaceCtx): PlaceAct[] {
    if (!this.boxModel) { this.boxModel = (b) => c.stores.model(b); this.drawn = ""; }
    if (this.held) return [{ id: "cart-drop", icon: "🛒", label: "Let go", when: ["cart"], go: () => { this.held = false; this.save(); c.sound("knock"); } }];
    if (this.other) return [];
    const p = c.me, hx = this.x + Math.sin(this.yaw) * REACH, hz = this.z + Math.cos(this.yaw) * REACH;
    if (Math.abs(p.footY - this.y) > 1 || Math.min(Math.hypot(p.x - this.x, p.z - this.z), Math.hypot(p.x - hx, p.z - hz)) > 1.7) return [];
    const list: PlaceAct[] = [{ id: "cart-take", icon: "🛒", label: "Take the handles", go: () => {
      // (you step between the handles, if there is room)
      const x = p.x, z = p.z; p.x = hx; p.z = hz; if (p.stuck()) { p.x = x; p.z = z; const d = Math.hypot(x - this.x, z - this.z); if (d < 0.4) return; }
      p.yaw = Math.atan2(-Math.sin(this.yaw), -Math.cos(this.yaw)); this.was = [p.x, p.z]; this.held = true; this.goal = null; c.sound("lift"); c.say("Walk, and the cart comes along behind", 1.8);
    } }];
    list.push(...loadActs(c, this, "cart", "cart"));
    return list;
  }
  get wares(): Wares | undefined { return this.held || this.other ? undefined : waresOf(this, "Handcart", "🛒", this.x, this.z); }
  /** take a box off for good (a load handed over) */
  hand(b: Box) { this.load = this.load.filter((o) => o !== b); this.save(); }
}
