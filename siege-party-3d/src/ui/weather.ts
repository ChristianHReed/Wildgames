/** What falls from the sky, drawn over a player's view: rain, snow, and the flash of lightning. */
import { terrainAt } from "../game/map";
import { BUILDINGS } from "../game/content";
import { placeReason, wallLine, type PlayerId, type Sim } from "../game/sim";
import { SEASONS, WEATHER_NAMES, cropYield, dayNumber, daylight, partOfDay, seasonMix, seasonOf } from "../game/wild";
import { dayLook } from "./daylook";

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

/** a short line for the bar between the views: the season, the day, the weather and how crops do (short: without the day) */
export function worldLine(sim: Sim, short = false) {
  const sky = WEATHER_NAMES[sim.sky.kind];
  return `${SEASONS[seasonOf(sim.clock)]}${short ? "" : ` · day ${dayNumber(sim.clock)}`} · ${partOfDay(sim.clock)} · ${sky} · crops ${Math.round(cropYield(sim.clock) * 100)}%`;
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

/** something drifting in the air: a mote of light, a petal, a leaf or a butterfly; h is its height in tiles */
export type Mote = { x: number; y: number; h: number; kind: 0 | 1 | 2 | 3; size: number; turn: number; flap: number; col: string; a: number };
/** a tree that drops petals or leaves: bloom for one in blossom */
export type LeafyTree = { x: number; y: number; bloom: boolean };

const PETALS = ["#ffc8da", "#ffe0ea", "#ffb0c8", "#fff4f8"];
const LEAVES = ["#e8b040", "#e08a30", "#c8522c", "#d8a030", "#b8642a"];
const WINGS = ["#fff6e0", "#ffd84a", "#ff9a4a", "#8ab8ff", "#f0f0f6"];

/**
 * What drifts in the air over tiles x0..x1, y0..y1 at this moment: motes of light floating in the
 * golden hours, petals falling from trees in blossom in spring, leaves falling in autumn, and
 * butterflies over the meadows on fine days. Nothing is kept: every place comes from the clock.
 */
export function airLife(sim: Sim, x0: number, y0: number, x1: number, y1: number, trees: readonly LeafyTree[]): Mote[] {
  const out: Mote[] = [];
  const t = sim.clock;
  const L = dayLook(t);
  const [spring, summer, autumn] = seasonMix(t);
  const wet = sim.sky.kind === "rain" || sim.sky.kind === "storm" || sim.sky.kind === "snow" ? sim.sky.k : 0;
  const fine = 1 - wet;
  // motes of light, in the low warm sun of morning and evening
  const mk = (L.golden + L.sunset * 0.8 + L.dawn * 0.6) * fine * (1 - autumn * 0.3);
  if (mk > 0.03)
    for (let cy = Math.floor(y0 / 2); cy <= Math.ceil(y1 / 2); cy++)
      for (let cx = Math.floor(x0 / 2); cx <= Math.ceil(x1 / 2); cx++) {
        const id = (cx & 1023) * 1031 + (cy & 1023);
        if (h1(id, 31) > 0.5 * mk) continue;
        const ph = h1(id, 32) * Math.PI * 2;
        const rise = (t * 0.03 + h1(id, 33)) % 1;
        const tw = Math.sin(t * 1.7 + ph * 3);
        out.push({
          x: cx * 2 + h1(id, 34) * 2 + Math.sin(t * 0.21 + ph) * 0.6,
          y: cy * 2 + h1(id, 35) * 2 + Math.cos(t * 0.17 + ph) * 0.4,
          h: 0.3 + rise * 1.4,
          kind: 0,
          size: 0.6 + h1(id, 36) * 0.6,
          turn: 0,
          flap: 0,
          col: L.dawn > L.golden + L.sunset ? "#ffe0e8" : "#fff0b0",
          a: Math.min(1, mk * 1.3) * (0.45 + 0.55 * Math.max(0, tw)) * Math.sin(rise * Math.PI),
        });
      }
  // falling petals and leaves
  const pk = spring * L.day * fine;
  const lk = autumn * L.day * (1 - wet * 0.5);
  if (pk > 0.05 || lk > 0.05)
    for (let i = 0; i < trees.length && out.length < 220; i++) {
      const tr = trees[i]!;
      if (tr.x < x0 - 1 || tr.x > x1 + 1 || tr.y < y0 - 1 || tr.y > y1 + 1) continue;
      const petal = pk > 0.05 && tr.bloom;
      if (!petal && lk <= 0.05) continue;
      const id = (Math.floor(tr.x) & 1023) * 1031 + (Math.floor(tr.y) & 1023);
      const n = petal ? 3 : 2;
      for (let k = 0; k < n; k++) {
        if (h1(id, 40 + k) > (petal ? pk : lk) * 0.9) continue;
        const fall = (t * (petal ? 0.07 : 0.05) + h1(id, 50 + k)) % 1;
        const ph = h1(id, 60 + k) * Math.PI * 2;
        out.push({
          x: tr.x + (h1(id, 70 + k) - 0.5) * 0.7 + fall * 1.4 + Math.sin(t * 1.1 + ph) * 0.18,
          y: tr.y + (h1(id, 80 + k) - 0.5) * 0.5 + fall * 0.3,
          h: Math.max(0, 1.25 * (1 - fall)),
          kind: petal ? 1 : 2,
          size: petal ? 1.1 : 1.2,
          turn: t * (1.6 + k * 0.4) + ph,
          flap: Math.sin(t * 2.4 + ph),
          col: petal ? PETALS[k % PETALS.length]! : LEAVES[Math.floor(h1(id, 90 + k) * LEAVES.length)]!,
          a: (petal ? pk : lk) * Math.min(1, (1 - fall) * 6),
        });
      }
    }
  // butterflies over the meadows on fine days
  const bk = (spring * 0.8 + summer) * fine * L.day * Math.max(0, 1 - L.golden * 0.4 - L.sunset - L.blue);
  if (bk > 0.05)
    for (let cy = Math.floor(y0 / 4); cy <= Math.ceil(y1 / 4); cy++)
      for (let cx = Math.floor(x0 / 4); cx <= Math.ceil(x1 / 4); cx++) {
        const id = (cx & 1023) * 1031 + (cy & 1023);
        if (h1(id, 101) > 0.3 * bk) continue;
        const ox = cx * 4 + 0.5 + h1(id, 102) * 3;
        const oy = cy * 4 + 0.5 + h1(id, 103) * 3;
        if (terrainAt(Math.floor(ox), Math.floor(oy)) === "water") continue;
        const ph = h1(id, 104) * Math.PI * 2;
        const a = t * 0.45 + ph;
        const x = ox + Math.cos(a) * 0.9 + Math.sin(a * 2.3) * 0.3;
        const y = oy + Math.sin(a * 0.8) * 0.6;
        out.push({ x, y, h: 0.35 + 0.18 * Math.sin(t * 1.9 + ph), kind: 3, size: 1, turn: -Math.sin(a) >= 0 ? 1 : -1, flap: Math.sin(t * 16 + ph * 5), col: WINGS[Math.floor(h1(id, 105) * WINGS.length)]!, a: Math.min(1, bk * 1.5) });
      }
  return out;
}

let moteImg: HTMLCanvasElement | null = null;
/**
 * Draws what airLife found. at(x, y, h) gives a point's place on the canvas (or null off it); px is
 * how many canvas pixels one tile's 1/32 is (1 at the painted view's own size).
 */
export function drawAir(g: G, motes: readonly Mote[], at: (x: number, y: number, h: number) => readonly [number, number] | null, px: number) {
  if (!motes.length) return;
  if (!moteImg) {
    moteImg = document.createElement("canvas");
    moteImg.width = moteImg.height = 32;
    const m = moteImg.getContext("2d")!;
    const grad = m.createRadialGradient(16, 16, 0, 16, 16, 16);
    grad.addColorStop(0, "rgba(255,250,225,1)");
    grad.addColorStop(0.2, "rgba(255,236,170,.7)");
    grad.addColorStop(1, "rgba(255,220,140,0)");
    m.fillStyle = grad;
    m.fillRect(0, 0, 32, 32);
  }
  g.save();
  for (const m of motes) {
    if (m.a <= 0.02) continue;
    const p = at(m.x, m.y, m.h);
    if (!p) continue;
    const [x, y] = p;
    g.globalAlpha = Math.min(1, m.a);
    if (m.kind === 0) {
      const r = 4.2 * m.size * px;
      g.globalCompositeOperation = "lighter";
      g.drawImage(moteImg, x - r, y - r, r * 2, r * 2);
      g.globalCompositeOperation = "source-over";
    } else if (m.kind === 3) {
      // a butterfly: two pairs of wings that beat, seen from above
      const s = 2.6 * px;
      const w = 0.35 + 0.65 * Math.abs(m.flap);
      g.fillStyle = "rgba(30,34,72,.18)";
      g.beginPath();
      g.ellipse(x + 2 * px, y + m.h * 10 * px, s * 1.6, s * 0.6, 0, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = m.col;
      for (const side of [-1, 1]) {
        g.beginPath();
        g.ellipse(x + side * s * 0.9 * w, y - s * 0.3, s * 1.1 * w, s * 0.95, side * 0.4, 0, Math.PI * 2);
        g.fill();
        g.beginPath();
        g.ellipse(x + side * s * 0.6 * w, y + s * 0.7, s * 0.7 * w, s * 0.6, -side * 0.3, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = "#3a2a20";
      g.fillRect(x - 0.4 * px, y - s * 0.8, 0.8 * px, s * 1.8);
    } else {
      // a petal or a leaf, tumbling as it falls
      const s = (m.kind === 1 ? 2 : 2.6) * m.size * px;
      g.fillStyle = m.col;
      g.beginPath();
      g.ellipse(x, y, s, s * (0.35 + 0.35 * Math.abs(m.flap)), m.turn, 0, Math.PI * 2);
      g.fill();
    }
  }
  g.restore();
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
