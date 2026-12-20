/**
 * Sitting down: on a stone bench, a stool, a pew or a table's edge. The seats come with the parts that have them
 * (fittings.ts SeatSpec in Part.fit, gathered by the World; the home's own house by game/property.ts).
 *
 * `nearSeat` finds the one within reach, and `seatSpot` works out where the hips go and which way you face: a bench
 * with no back is sat on from the side you stand on, a table on the edge nearest you (legs over the side), a stool
 * facing the way you came from, a pew or a bench at a table only the one way.
 */
import type { Seat } from "../farm/fittings";

/** how near (m, from the seat's edge to you) a seat must be to sit on it */
export const REACH = 0.9;
/** a spot to sit: the hips (x, z) on the seat's top (y), the heading (the walker's yaw), the top above the floor */
export type SeatSpot = { x: number; y: number; z: number; yaw: number; h: number; seat: Seat };

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** you (px, pz) in the seat's own frame: along its sides x and z */
function local(s: Seat, px: number, pz: number) {
  const c = Math.cos(s.yaw), sn = Math.sin(s.yaw), dx = px - s.p[0]!, dz = pz - s.p[2]!;
  return { lx: dx * c - dz * sn, lz: dx * sn + dz * c };
}
/** the seat's own frame back to the world */
function world(s: Seat, lx: number, lz: number) {
  const c = Math.cos(s.yaw), sn = Math.sin(s.yaw);
  return { x: s.p[0]! + lx * c + lz * sn, z: s.p[2]! - lx * sn + lz * c };
}

/** how far you stand outside the seat's top (0 when over it) */
export function seatDist(s: Seat, px: number, pz: number) {
  const { lx, lz } = local(s, px, pz);
  return Math.hypot(Math.max(0, Math.abs(lx) - s.hx), Math.max(0, Math.abs(lz) - s.hz));
}

/** the seat for you, if one is within reach and on your floor (its top no more than a metre over your feet): of
 * those, the one whose sitting spot is nearest (so a stool beside a table is the stool, not the table's corner) */
export function nearSeat(seats: readonly Seat[], px: number, py: number, pz: number): Seat | null {
  let best: Seat | null = null, bd = Infinity;
  for (const s of seats) {
    const up = s.p[1]! - py;
    if (up < -0.25 || up > 1.0 || seatDist(s, px, pz) > REACH) continue;
    const sp = seatSpot(s, px, pz), d = Math.hypot(sp.x - px, sp.z - pz);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

/** where to sit on a seat, coming from (px, pz) */
export function seatSpot(s: Seat, px: number, pz: number): SeatSpot {
  const { lx, lz } = local(s, px, pz);
  // which way you face, in the seat's frame: forward is (fx, fz)
  let fx: number, fz: number;
  if (s.face !== undefined) { const f = s.face - s.yaw; fx = -Math.sin(f); fz = -Math.cos(f); }
  else if (s.kind === "stool") { const l = Math.hypot(lx, lz); if (l > 0.05) { fx = lx / l; fz = lz / l; } else { fx = 0; fz = 1; } }
  else if (s.hx >= 2 * s.hz) { fx = 0; fz = lz >= 0 ? 1 : -1; } // a long bench: one long side or the other
  else if (s.hz >= 2 * s.hx) { fx = lx >= 0 ? 1 : -1; fz = 0; }
  else if (Math.abs(lx) - s.hx > Math.abs(lz) - s.hz) { fx = lx >= 0 ? 1 : -1; fz = 0; } // a table: the edge nearest you
  else { fx = 0; fz = lz >= 0 ? 1 : -1; }
  // the hips: along the seat where you stand (kept off its ends), a hand's breadth in from the front edge
  let hx = 0, hz = 0;
  if (s.kind !== "stool") {
    if (Math.abs(fz) > Math.abs(fx)) { hx = clamp(lx, -Math.max(0, s.hx - 0.25), Math.max(0, s.hx - 0.25)); hz = Math.sign(fz) * Math.max(0, s.hz - 0.16); }
    else { hz = clamp(lz, -Math.max(0, s.hz - 0.25), Math.max(0, s.hz - 0.25)); hx = Math.sign(fx) * Math.max(0, s.hx - 0.16); }
  }
  const w = world(s, hx, hz), f = world(s, hx + fx, hz + fz);
  const yaw = Math.atan2(-(f.x - w.x), -(f.z - w.z));
  return { x: w.x, y: s.p[1]!, z: w.z, yaw, h: s.h, seat: s };
}
