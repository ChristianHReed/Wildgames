/** Millford's and the castle's moving parts, and the ones that take a blow: the mill's wheel, the portcullis, the butts to shoot at and the posts to strike. */
import { Tris, type Part } from "../farm/farm-scene";
import { M, built } from "./kit";

/** the level of the ground the watermill stands on: a stone footing holds it up over the bank */
export const MILL_FOOT = 1.6;
/** the stone footing under the mill's river side, and the shaft's hole (the house's own space: +z is its front, -z the river) */
export function millFooting(): Part[] {
  const t = new Tris(2, true), hx = 3.4, hz = 2.9; t.box(-hx, -4.2, -hz, hx, 0.05, hz, M.stoneB);
  for (let y = -3.6, k = 0; y < 0; y += 0.45, k++) for (let x = -hx + (k % 2) * 0.4; x < hx - 0.3; x += 0.85) t.box(x, y, -hz - 0.04, Math.min(hx, x + 0.8), y + 0.4, -hz, (k + Math.round(x)) % 3 ? M.stoneA : M.stone);
  for (const x of [-1.6, 1.6]) t.box(x - 0.25, -4.2, -hz - 1.75, x + 0.25, 1.0, -hz - 1.35, M.stoneC); // the pier that takes the axle's far end
  return built(t);
}
