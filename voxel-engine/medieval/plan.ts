/** What the plans of Millwath and the castle share: a house on its plot, points in it, the ground it needs. */
import { inR, rect, type P2, type Rect } from "../island/chain/kit";
import { cobbles } from "./town";
import type { TownHouse } from "./kit";
import type { AnyRoom } from "./workshops";

export const N = 0, E = Math.PI / 2, S = Math.PI, W = -Math.PI / 2;
export type Post = { x: number; z: number; yaw: number };
/** a house: where it stands, what goes on inside, who lives there and what it is called */
export type Built = TownHouse & Post & { room: AnyRoom; who: string; what: string; shed?: 1 | -1 };
/** a point in a thing's own space, in the world; and the way round */
export const within = (o: Post, lx: number, lz: number): P2 => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw); return [o.x + lx * c + lz * s, o.z - lx * s + lz * c]; };
export const inOwn = (o: Post, x: number, z: number): P2 => { const c = Math.cos(o.yaw), s = Math.sin(o.yaw), dx = x - o.x, dz = z - o.z; return [dx * c - dz * s, dx * s + dz * c]; };
/** the ground under it, with a margin (it stands along the axes) */
export const pad = (h: Post & { hx: number; hz: number }, m: number): Rect => (Math.abs(Math.sin(h.yaw)) > 0.5 ? rect(h.x, h.z, h.hz + m, h.hx + m) : rect(h.x, h.z, h.hx + m, h.hz + m));
/** cobbles round the foot of every one of these */
export const paved = (x: number, z: number, l: readonly Rect[]) => (l.some((r) => inR(x, z, r)) ? cobbles(x, z) : null);
/** the ground floor of a house whose floor is at y: are you in it? */
export const inside = (o: Post & { hx: number; hz: number }, y: number, wall = 0.41) => (px: number, py: number, pz: number) => { const [a, b] = inOwn(o, px, pz); return Math.abs(a) < o.hx - wall && Math.abs(b) < o.hz - wall && Math.abs(py - y) < 1.2; };
