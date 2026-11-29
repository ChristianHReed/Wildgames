/** What falls from the sky, drawn over a player's view: rain, snow, and the flash of lightning. */
import { terrainAt } from "../game/map";
import { BUILDINGS } from "../game/content";
import { placeReason, wallLine, type PlayerId, type Sim } from "../game/sim";
import { SEASONS, WEATHER_NAMES, dayNumber, daylight, partOfDay, seasonMix, seasonOf } from "../game/wild";

type G = CanvasRenderingContext2D;

const h1 = (i: number, k: number) => {
  let h = Math.imul(i + 1, 374761393) ^ Math.imul(k + 7, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/**
 * Draws the weather over a view w by h css pixels (the context already set to css pixels).
 * Nothing is kept between frames: every drop's place comes from the time.
 */
export function drawWeather(g: G, sim: Sim, w: number, h: number, now: number) {
  const s = sim.sky;
  const t = now / 1000;
  const area = (w * h) / (390 * 380);
  if ((s.kind === "rain" || s.kind === "storm") && s.k > 0.02) {
    const storm = s.kind === "storm";
    const n = Math.round((storm ? 190 : 120) * s.k * area);
    const slant = storm ? 0.32 : 0.18;
    const speed = storm ? 900 : 700;
    g.strokeStyle = `rgba(205,220,240,${(0.28 + 0.18 * s.k).toFixed(2)})`;
    g.lineWidth = 1.1;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const len = 9 + h1(i, 3) * 9;
      const v = speed * (0.8 + h1(i, 4) * 0.4);
      const y = ((h1(i, 2) * (h + 40) + t * v) % (h + 40)) - 20;
      const x = ((h1(i, 1) * (w + 60) + y * slant) % (w + 60)) - 30;
      g.moveTo(x, y);
      g.lineTo(x - len * slant, y - len);
    }
    g.stroke();
    // little splashes where it lands
    g.fillStyle = "rgba(220,232,248,.35)";
    for (let i = 0; i < n / 4; i++) {
      const life = (t * 3 + h1(i, 9)) % 1;
      const x = h1(i, 7 + Math.floor(t * 3 + h1(i, 9))) * w;
      const y = h1(i, 8 + Math.floor(t * 3 + h1(i, 9))) * h;
      g.fillRect(x - life * 3, y, life * 6, 1);
    }
  }
  if (s.kind === "snow" && s.k > 0.02) {
    const n = Math.round(110 * s.k * area);
    g.fillStyle = "rgba(255,255,255,.85)";
    for (let i = 0; i < n; i++) {
      const r = 0.8 + h1(i, 5) * 1.8;
      const v = 28 + r * 14;
      const y = ((h1(i, 2) * (h + 20) + t * v) % (h + 20)) - 10;
      const x = ((h1(i, 1) * w + Math.sin(t * 0.9 + i) * 10 + t * 8) % (w + 20)) - 10;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
  }
  if (s.flash > 0.02) {
    g.fillStyle = `rgba(235,240,255,${(s.flash * 0.35).toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
}

/** a short line for the bar between the views: the season, the day and the weather */
export function worldLine(sim: Sim) {
  const sky = WEATHER_NAMES[sim.sky.kind];
  return `${SEASONS[seasonOf(sim.clock)]} · day ${dayNumber(sim.clock)} · ${partOfDay(sim.clock)} · ${sky}`;
}

/** how many fireflies are out: warm, dry nights (most in summer, none in winter) */
export function fireflyK(sim: Sim) {
  const night = Math.max(0, Math.min(1, (0.62 - daylight(sim.clock)) / 0.4));
  const [spring, summer, autumn] = seasonMix(sim.clock);
  const wet = sim.sky.kind === "rain" || sim.sky.kind === "storm" || sim.sky.kind === "snow" ? sim.sky.k : 0;
  return night * (spring! * 0.7 + summer! + autumn! * 0.35) * (1 - wet * 0.9);
}

export type Firefly = { x: number; y: number; h: number; glow: number };

/**
 * The fireflies over the land in these tiles: where each is (and how high), and how brightly
 * it glows just now. Nothing is kept: each drifts and blinks by the time.
 */
export function fireflies(x0: number, y0: number, x1: number, y1: number, now: number, k: number): Firefly[] {
  const out: Firefly[] = [];
  if (k <= 0.02) return out;
  const t = now / 1000;
  for (let cy = Math.floor(y0 / 2); cy <= Math.ceil(y1 / 2); cy++) {
    for (let cx = Math.floor(x0 / 2); cx <= Math.ceil(x1 / 2); cx++) {
      const id = (cx & 1023) * 1031 + (cy & 1023);
      if (h1(id, 11) > 0.42 * k) continue;
      let x = cx * 2 + h1(id, 12) * 2;
      let y = cy * 2 + h1(id, 13) * 2;
      if (terrainAt(Math.floor(x), Math.floor(y)) === "water") continue;
      const ph = h1(id, 14) * Math.PI * 2;
      x += Math.sin(t * 0.35 + ph) * 0.7 + Math.sin(t * 0.9 + ph * 2) * 0.15;
      y += Math.cos(t * 0.3 + ph * 1.3) * 0.7;
      const blink = Math.sin(t * (0.9 + h1(id, 15) * 0.8) + ph * 3);
      const glow = blink > 0 ? blink ** 3 : 0;
      if (glow < 0.03) continue;
      out.push({ x, y, h: 0.3 + 0.2 * Math.sin(t * 0.6 + ph), glow });
      if (out.length >= 90) return out;
    }
  }
  return out;
}

let sprite: HTMLCanvasElement | null = null;
/** a firefly's soft green-gold glow, drawn once and reused */
export function fireflySprite() {
  if (sprite) return sprite;
  sprite = document.createElement("canvas");
  sprite.width = sprite.height = 32;
  const g = sprite.getContext("2d")!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, "rgba(255,255,200,1)");
  grad.addColorStop(0.15, "rgba(230,250,120,.9)");
  grad.addColorStop(0.45, "rgba(190,240,80,.28)");
  grad.addColorStop(1, "rgba(160,230,60,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  return sprite;
}

/**
 * Where the building being placed would go, under the mouse: each footprint (a wall shows its
 * whole run from where it started) and whether it fits there. Empty without a mouse.
 */
export function ghostOf(sim: Sim, p: PlayerId): { tx: number; ty: number; w: number; h: number; ok: boolean }[] {
  const kind = sim.place[p];
  const at = sim.hover[p];
  if (!kind || !at || sim.phase !== "play") return [];
  const spec = BUILDINGS[kind];
  const tx = Math.round(at.x - spec.w / 2);
  const ty = Math.round(at.y - spec.h / 2);
  if (kind === "wall" || kind === "palisade") {
    const from = sim.anchor[p] ?? { x: tx, y: ty };
    return wallLine(from.x, from.y, tx, ty).slice(0, 60).map((t) => ({ tx: t.x, ty: t.y, w: 1, h: 1, ok: !placeReason(sim, p, kind, t.x, t.y) }));
  }
  if (spec.bridge) {
    // each piece of a bridge joins on to the one before it in the run
    const from = sim.anchor[p] ?? { x: tx, y: ty };
    let joined = false;
    return wallLine(from.x, from.y, tx, ty).slice(0, 60).map((t) => {
      const why = placeReason(sim, p, kind, t.x, t.y);
      const ok = !why || (joined && why === "A bridge must start from the shore");
      joined = ok;
      return { tx: t.x, ty: t.y, w: 1, h: 1, ok };
    });
  }
  return [{ tx, ty, w: spec.w, h: spec.h, ok: !placeReason(sim, p, kind, tx, ty) }];
}
