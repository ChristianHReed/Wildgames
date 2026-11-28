/** What falls from the sky, drawn over a player's view: rain, snow, and the flash of lightning. */
import type { Sim } from "../game/sim";
import { SEASONS, WEATHER_NAMES, dayNumber, partOfDay, seasonOf } from "../game/wild";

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
