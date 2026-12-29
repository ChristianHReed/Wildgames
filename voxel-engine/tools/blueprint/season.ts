/** a plant's model in the colours of one season, as the vertex shader would show it (farm/year.ts `yearly`) */
import { Year } from "../../farm/year";
import { TREE_YEAR } from "../../medieval/trees";
import { UNDER_YEAR } from "../../medieval/undergrowth";

const year = new Year([...TREE_YEAR, ...UNDER_YEAR]), luck = (tri: number, s: number) => { const v = Math.sin(tri * 12.9898 + s) * 43758.5453; return v - Math.floor(v); };
export function colourIn(t: ArrayLike<number>, season = 1): number[] {
  const o: number[] = []; year.turn(NaN); year.turn(season);
  for (let i = 0; i < t.length; i += 18) {
    const c = [t[i + 3]!, t[i + 4]!, t[i + 5]!], k = year.look(c[0]!, c[1]!, c[2]!) - 1; let rgb = c;
    if (k >= 0) { const R = year.rows, q = k * 12, n = i / 18; if (luck(n, 0) >= R[q + 8]!) continue; if (luck(n, 2) < R[q + 7]!) rgb = [0, 1, 2].map((a) => R[q + 4 + a]! * (0.88 + 0.24 * luck(n, 4))); else { const g = c[0]! * 0.3 + c[1]! * 0.55 + c[2]! * 0.15, m = R[q + 3]!; rgb = c.map((v, a) => v + (Math.min(R[q + a]! * g, 1) - v) * m); } }
    for (let j = 0; j < 18; j += 6) o.push(t[i + j]!, t[i + j + 1]!, t[i + j + 2]!, ...rgb);
  }
  return o;
}
