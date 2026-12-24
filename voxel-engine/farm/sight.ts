/**
 * What is in view: things that are posed and meshed afresh every frame (people, animals, horses, wagons) ask here first
 * whether anyone can see them, and are left out of the frame when not. They cast no shadow in the sun's shadow map, so
 * nothing on screen changes; on a phone held upright most of a town is out of view at any moment.
 */
import type { GameHost } from "./scene";

export class Sight {
  /** the view's four sides (their normals, pointing in), or none: everything is in view (the overview, a split screen) */
  private sides: number[][] = [];
  private eye: readonly number[] = [0, 0, 0];
  /** once a frame, before asking */
  look(h: GameHost) {
    this.sides.length = 0;
    this.eye = h.aimFrom?.() ?? h.player.eye;
    if (h.mode() !== "walk" || h.others?.().length) return;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map((p) => h.rayDir(p as [number, number]));
    for (let k = 0; k < 4; k++) {
      const a = c[k]!, b = c[(k + 1) % 4]!, n = [b[1]! * a[2]! - b[2]! * a[1]!, b[2]! * a[0]! - b[0]! * a[2]!, b[0]! * a[1]! - b[1]! * a[0]!], l = Math.hypot(n[0]!, n[1]!, n[2]!) || 1;
      this.sides.push(n.map((v) => v / l));
    }
  }
  /** could any of a ball of radius `r` round a place show? */
  sees(x: number, y: number, z: number, r: number) {
    const e = this.eye, dx = x - e[0]!, dy = y - e[1]!, dz = z - e[2]!;
    for (const n of this.sides) if (n[0]! * dx + n[1]! * dy + n[2]! * dz < -r) return false;
    return true;
  }
}
