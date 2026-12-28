/**
 * How the realm's plants look through the year: the few ways leaves, twigs, blossom and berries go through the seasons, for
 * the colours of trees.ts and undergrowth.ts. (farm/year.ts says how a colour turns.)
 */
import { hex } from "../farm/farm-scene";
import type { Look, RGB } from "../farm/year";

const used = new Set<string>();
/** colours that share a look. (A colour is known by its exact value, so one that is taken already is moved by a hair) */
export function palette() {
  const list: [RGB, Look][] = [];
  const pal = (look: Look, ...hexes: string[]): RGB[] => hexes.map((h) => { let c = hex(h) as RGB; while (used.has(c.map((v) => Math.round(v * 255)).join())) c = [c[0], c[1], c[2] + 1 / 255]; used.add(c.map((v) => Math.round(v * 255)).join()); list.push([c, look]); return c; });
  return { pal, list };
}
export const SNOWY = hex("#eef3f8") as RGB, h = (c: string) => hex(c) as RGB;
/** leaves that fall: fresh in spring (`bloom`: with blossom among them), two colours in autumn, gone in winter */
export const falls = (spring: string, autumn: string, autumn2: string, bloom?: string, share = 0.4): Look => ({ spring: { to: h(spring), ...(bloom ? { alt: h(bloom), share } : {}) }, autumn: { to: h(autumn), alt: h(autumn2), share: 0.45, keep: 0.93 }, winter: { to: h("#7a5a38"), keep: 0 } });
/** leaves and needles that stay: new tips in spring, snow on some in winter */
export const stays = (spring: string, snow: number, winter?: string): Look => ({ spring: { to: h(spring) }, winter: { ...(winter ? { to: h(winter) } : {}), alt: SNOWY, share: snow } });
/** bare twigs: only once the leaves are down, some of them with snow along them */
export const bare = (snow = 0.3): Look => ({ spring: { keep: 0 }, summer: { keep: 0 }, autumn: { keep: 0 }, winter: { alt: SNOWY, share: snow } });
/** berries: green by the end of summer, ripe in autumn, `left` of them on the bare twigs */
export const fruit = (left: number, unripe = "#8a9a3c"): Look => ({ spring: { keep: 0 }, summer: { to: h(unripe), keep: 0.5 }, winter: { keep: left } });

