/**
 * From how a walker moves (player.ts) to how its character should look doing it: the ground speed, which way it faces,
 * where it looks. Used for player 1 (viewer.ts) and the others at the same screen (coop.ts).
 */
import type { AvatarState } from "./character";
import type { Extra, Player } from "./player";
import { W0, type World } from "./world";

const TAU = Math.PI * 2;
export const wrap = (a: number) => a - Math.round(a / TAU) * TAU;

/** the fastest the body turns to face another way (rad/s): right round takes a quarter of a second, so the feet can follow */
const TURN = 13;

export class Mover {
  /** the ground speed (m/s), eased, and without what a deck carries you along */
  speed = 0;
  private last: [number, number];
  constructor(p: Player, public face = p.yaw) { this.last = [p.x, p.z]; }
  /** put down somewhere else: no steps between there and here */
  reset(p: Player, face = p.yaw) { this.last = [p.x, p.z]; this.speed = 0; this.face = face; p.carried.fill(0); }
  /** the pose state for this frame. `aim`: turn to where the player looks (a tool in use), or to a yaw; `riding`: the bike's heading */
  step(p: Player, dt: number, run: boolean, aim: boolean | number, riding?: number): AvatarState & { act: "ride" | "climb" | "swim" | "air" | "walk" | "stand" } {
    const [cx, cz, turn] = p.carried; p.carried.fill(0);
    const vx = (p.x - this.last[0] - cx) / Math.max(dt, 1e-3), vz = (p.z - this.last[1] - cz) / Math.max(dt, 1e-3), v = Math.hypot(vx, vz), jumped = v > 12;
    this.last = [p.x, p.z];
    this.speed += ((jumped ? this.speed : v) - this.speed) * (1 - Math.exp(-dt * 16));
    this.face += turn;
    const to = (yaw: number, k: number, most = Infinity) => { this.face += Math.max(-most * dt, Math.min(most * dt, wrap(yaw - this.face) * (1 - Math.exp(-dt * k)))); };
    if (riding !== undefined) this.face = riding;
    else if (p.climbing) to(p.climb!.yaw, 14);
    else if (aim !== false) to(typeof aim === "number" ? aim : p.yaw, 22);
    else if (v > 0.3 && !jumped) to(Math.atan2(-vx, -vz), 18, TURN); // (face the way you go)
    return {
      act: riding !== undefined ? "ride" : p.climbing ? "climb" : p.swimming ? "swim" : !p.grounded && Math.abs(p.vy) > 0.5 ? "air" : this.speed > 0.25 ? "walk" : "stand",
      x: p.x, y: p.footY, z: p.z, yaw: this.face, speed: this.speed, run, vy: p.vy, look: p.pitch, lookYaw: wrap(p.yaw - this.face),
      climb: p.climbing ? p.climb!.ph : undefined,
      drift: cx || cz || turn ? [cx, cz, turn] : undefined,
    };
  }
}

/** how far above and below the body's feet a foot looks for something to stand on (m) */
const UP = 0.46, DOWN = 0.62;
/**
 * The height, as it is drawn, of what a foot would stand on at (x, z) when the body stands at about `y`: the ground, a
 * stair, a deck. null where there is nothing within a step up or down (a wall, a drop).
 */
export function groundAt(w: World, extra: Extra | null, x: number, y: number, z: number): number | null {
  const solid = (h: number) => w.solid(x, h, z) || (!!extra && extra.solid(x, h, z));
  let h = y + 0.04;
  if (solid(h)) { do h += 0.1; while (h < y + UP && solid(h)); if (solid(h)) return null; h -= 0.1; }
  else { do h -= 0.1; while (h > y - DOWN && !solid(h)); if (!solid(h)) return null; }
  // the highest thing solid here: a deck or a floor of the game's, else the top of the grid's cell, sloped as it is drawn
  const e = extra ? (extra.floor ? extra.floor(x, h, z) : extra.top(x, h, z)) : null; if (e !== null) return e;
  const top = W0[1] + (Math.floor((h - W0[1]) / w.u + 1e-6) + 1) * w.u;
  return w.surfaceY(x, top, z);
}
