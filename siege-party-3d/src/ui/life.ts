/**
 * The painted sea life: duck families paddling in the shallows, herons standing at the water's edge,
 * frogs on lily pads, crabs scuttling on the beaches, gulls wheeling over the coast by day, dolphins
 * leaping in open water, and now and then a whale far out. Where each lives is worked out once from
 * the coast; each moves on its own clock about its spot. None of it is part of the game.
 */
import { COLS, ROWS } from "../game/content";
import { GRID, terrainAt } from "../game/map";
import { canSee, type PlayerId, type Sim } from "../game/sim";
import { daylight, seasonMix } from "../game/wild";
import { shoreDistance } from "./ground";

type G = CanvasRenderingContext2D;
/** a place some creature keeps to: its middle (in tiles), how far it roams, and a seed for its timing */
type Spot = { x: number; y: number; r: number; s: number };
type Life = { ducks: Spot[]; herons: Spot[]; frogs: Spot[]; crabs: Spot[]; gulls: Spot[]; dolphins: Spot[]; whales: Spot[] };

const hash = (x: number, y: number, k: number) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

let lifeFor: unknown = null;
let life: Life = { ducks: [], herons: [], frogs: [], crabs: [], gulls: [], dolphins: [], whales: [] };
/** where the sea life of the map lives (for testing) */
export const lifeSpots = () => lifeNow();
function lifeNow(): Life {
  if (lifeFor === GRID) return life;
  lifeFor = GRID;
  const L: Life = { ducks: [], herons: [], frogs: [], crabs: [], gulls: [], dolphins: [], whales: [] };
  for (let ty = 0; ty < ROWS; ty++)
    for (let tx = 0; tx < COLS; tx++) {
      // (each kind gets its own well-mixed pick, so the kinds are spread independently)
      const h = (k: number) => hash(tx * 131 + k * 7919, ty * 977 + k * 104729, k);
      const spot = (r: number): Spot => ({ x: tx + 0.5, y: ty + 0.5, r, s: h(70) });
      const d = shoreDistance(tx, ty);
      if (terrainAt(tx, ty) === "water") {
        if (d >= 2 && d <= 3 && h(60) < 0.03) L.ducks.push(spot(0.7));
        if (d === 1 && h(61) < 0.025) L.herons.push(spot(0));
        if (d === 1 && h(62) < 0.04) L.frogs.push(spot(0));
        if (d >= 5 && h(63) < 0.008) L.dolphins.push(spot(Math.min(2.6, d - 3)));
        if (d >= 7 && h(64) < 0.002) L.whales.push(spot(Math.min(3.5, d - 4)));
      } else {
        // (the water off the edge of the map is no shore)
        const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
        let sx = 0;
        let sy = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const)
          if (inside(tx + dx, ty + dy) && terrainAt(tx + dx, ty + dy) === "water") { sx += dx; sy += dy; }
        if ((sx || sy) && h(65) < 0.08)
          // on the sand near the waterline
          L.crabs.push({ x: tx + 0.5 + Math.sign(sx) * 0.3, y: ty + 0.5 + Math.sign(sy) * 0.3, r: 0.22, s: h(70) });
        if (d <= 2 && h(66) < 0.012) {
          let wet = false;
          for (let dy = -2; dy <= 2 && !wet; dy++) for (let dx = -2; dx <= 2; dx++) if (inside(tx + dx, ty + dy) && terrainAt(tx + dx, ty + dy) === "water") wet = true;
          if (wet) L.gulls.push(spot(1.4 + h(67) * 1.2));
        }
      }
    }
  return (life = L);
}

// ── the creatures, each drawn about its own middle, facing right (face 1) or left (-1) ──
function ell(g: G, x: number, y: number, rx: number, ry: number, c: string, rot = 0) {
  g.fillStyle = c;
  g.beginPath();
  g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  g.fill();
}
function ripple(g: G, x: number, y: number, rx: number, a: number) {
  g.strokeStyle = `rgba(240,252,255,${a.toFixed(2)})`;
  g.lineWidth = 0.9;
  g.beginPath();
  g.ellipse(x, y, rx, rx * 0.4, 0, 0, Math.PI * 2);
  g.stroke();
}
function duck(g: G, x: number, y: number, face: number, small: boolean, bob: number) {
  y += bob;
  ripple(g, x, y + 1.2, small ? 4 : 6.5, 0.4);
  if (small) {
    ell(g, x, y, 2.6, 1.8, "#e8c84a");
    ell(g, x + face * 2.2, y - 2, 1.6, 1.5, "#f2d860");
    ell(g, x + face * 3.7, y - 1.8, 0.8, 0.45, "#e8903a");
    ell(g, x + face * 2.6, y - 2.4, 0.35, 0.35, "#1e1a14");
    return;
  }
  ell(g, x, y, 5, 2.6, "#8a6a48");
  ell(g, x - face * 0.8, y - 0.9, 3.4, 1.4, "#a8845a");
  ell(g, x - face * 4.6, y - 0.8, 1.6, 0.9, "#6e5236", face * 0.4);
  ell(g, x + face * 3.6, y - 3.4, 2.1, 1.9, "#7a5c3e");
  ell(g, x + face * 5.8, y - 3.1, 1.3, 0.6, "#e8a03a");
  ell(g, x + face * 4.2, y - 3.9, 0.45, 0.45, "#1e1a14");
  ell(g, x - face * 1, y - 0.4, 1.4, 0.7, "#4a78c8");
}
function frog(g: G, x: number, y: number, face: number, puff: number) {
  ell(g, x + 0.6, y + 0.8, 5.4, 3.6, "rgba(20,70,90,.25)");
  ell(g, x, y, 5.2, 3.6, "#4f9a3e");
  ell(g, x - 1.5, y - 1, 2.2, 1.3, "rgba(200,240,150,.35)");
  ell(g, x + face * 0.4, y - 1.2, 2.4, 1.7, "#6ab84a");
  ell(g, x + face * 1.4, y - 0.4, 1.2 + puff * 0.5, 0.8 + puff * 0.4, "#c8e07a");
  for (const s of [-1, 1]) {
    ell(g, x + face * 1 + s * 1.1, y - 2.6, 0.9, 0.9, "#6ab84a");
    ell(g, x + face * 1.2 + s * 1.1, y - 2.7, 0.4, 0.4, "#1e1a14");
  }
}
function crab(g: G, x: number, y: number, step: number) {
  ell(g, x + 0.8, y + 1, 4, 1.8, "rgba(40,30,60,.2)");
  g.strokeStyle = "#b8462a";
  g.lineWidth = 0.8;
  g.lineCap = "round";
  for (const s of [-1, 1])
    for (let k = 0; k < 3; k++) {
      const lx = x + s * (2 + k * 0.4);
      g.beginPath();
      g.moveTo(lx, y + 0.2);
      g.lineTo(lx + s * 1.8, y + 1.4 + ((k + (s > 0 ? 1 : 0)) % 2 ? step : -step) * 0.4);
      g.stroke();
    }
  ell(g, x, y - 0.4, 3.2, 2.1, "#d85a34");
  ell(g, x - 0.7, y - 1.1, 1.6, 0.8, "#f08a5a");
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(x + s * 2.2, y - 1);
    g.lineTo(x + s * 3.6, y - 2.8);
    g.stroke();
    ell(g, x + s * 4, y - 3.3, 1.3, 1, "#d85a34", s * 0.5);
    ell(g, x + s * 1, y - 2.6, 0.45, 0.45, "#1e1a14");
  }
}
function heron(g: G, x: number, y: number, face: number, strike: number) {
  ripple(g, x, y + 0.5, 5, 0.45);
  // long legs in the water, a grey body, an S-curved neck that now and then strikes
  g.strokeStyle = "#6a6458";
  g.lineWidth = 1;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x - 1, y);
  g.lineTo(x - 0.4, y - 9);
  g.moveTo(x + 1.2, y);
  g.lineTo(x + 0.4, y - 9);
  g.stroke();
  ell(g, x - face * 1, y - 12, 5.4, 3.2, "#8c98a8", -face * 0.25);
  ell(g, x - face * 2.6, y - 11.2, 3.4, 1.8, "#6e7a8c", -face * 0.25);
  const hx = x + face * (3 + strike * 3);
  const hy = y - 21 + strike * 9;
  g.strokeStyle = "#dde2e6";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x + face * 2.5, y - 13);
  g.quadraticCurveTo(x + face * (0.5 + strike), y - 18 + strike * 4, hx, hy);
  g.stroke();
  ell(g, hx, hy, 1.9, 1.5, "#e8ecee");
  g.strokeStyle = "#e8b84a";
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(hx + face * 1.4, hy);
  g.lineTo(hx + face * 6, hy + 0.8 + strike);
  g.stroke();
  g.strokeStyle = "#2a2a30";
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(hx - face * 0.6, hy - 1);
  g.lineTo(hx - face * 4, hy - 0.6);
  g.stroke();
  ell(g, hx + face * 0.5, hy - 0.3, 0.4, 0.4, "#1e1a14");
}
function gull(g: G, x: number, y: number, face: number, flap: number, high: number) {
  // its shadow on the ground or water below, then the bird
  ell(g, x + 6, y + high + 4, 4.5, 1.3, "rgba(30,34,72,.16)");
  const up = flap * 4;
  g.fillStyle = "#f6f8fa";
  g.beginPath();
  g.moveTo(x - 7, y - 1 - up);
  g.quadraticCurveTo(x - 3, y - 2.5 - up * 0.5, x, y);
  g.quadraticCurveTo(x + 3, y - 2.5 - up * 0.5, x + 7, y - 1 - up);
  g.quadraticCurveTo(x + 3, y - 0.6, x, y + 1.4);
  g.quadraticCurveTo(x - 3, y - 0.6, x - 7, y - 1 - up);
  g.fill();
  for (const s of [-1, 1]) ell(g, x + s * 6.2, y - 1 - up, 1.3, 0.6, "#5a5e66", s * 0.3);
  ell(g, x + face * 1.2, y - 0.2, 1.2, 0.9, "#ffffff");
  ell(g, x + face * 2.3, y, 0.6, 0.3, "#f0b03a");
}
function splash(g: G, x: number, y: number, k: number) {
  if (k <= 0.02) return;
  ripple(g, x, y, 3 + k * 5, 0.7 * k);
  g.fillStyle = `rgba(250,253,255,${(0.85 * k).toFixed(2)})`;
  for (let i = 0; i < 5; i++) {
    const a = -Math.PI * (0.15 + i * 0.175);
    g.beginPath();
    g.arc(x + Math.cos(a) * (2 + k * 4), y + Math.sin(a) * (2 + k * 5), 0.6 + k * 0.7, 0, Math.PI * 2);
    g.fill();
  }
}
function dolphin(g: G, x: number, y: number, face: number, tilt: number) {
  g.save();
  g.translate(x, y);
  g.scale(face, 1);
  g.rotate(tilt);
  g.fillStyle = "#6c86a0";
  g.beginPath();
  g.moveTo(-9, 0);
  g.quadraticCurveTo(-3, -4.5, 5, -3);
  g.quadraticCurveTo(8.5, -2.4, 10.5, -0.6);
  g.quadraticCurveTo(7, 1.6, 0, 2.2);
  g.quadraticCurveTo(-5, 2.2, -9, 0);
  g.fill();
  ell(g, 1, 1, 6, 1.1, "#d8e2ea");
  g.fillStyle = "#56708a";
  g.beginPath();
  g.moveTo(-1, -3.4);
  g.lineTo(-3.4, -7.4);
  g.lineTo(2.4, -3.4);
  g.fill();
  g.beginPath();
  g.moveTo(-8.5, 0);
  g.lineTo(-12, -2.6);
  g.lineTo(-11, 0);
  g.lineTo(-12, 2.6);
  g.fill();
  ell(g, 6.4, -1.6, 0.5, 0.5, "#1e2028");
  g.restore();
}
function fin(g: G, x: number, y: number, face: number) {
  ripple(g, x, y + 0.6, 5.5, 0.5);
  g.fillStyle = "#56708a";
  g.beginPath();
  g.moveTo(x - face * 2.6, y + 0.6);
  g.quadraticCurveTo(x - face * 2, y - 4, x - face * 3.6, y - 5.4);
  g.lineTo(x + face * 2.6, y + 0.6);
  g.fill();
}
function whale(g: G, x: number, y: number, face: number, rise: number) {
  const a = Math.min(1, rise * 1.6);
  g.save();
  g.globalAlpha = a;
  ell(g, x, y, 22, 6.5, "#41566e");
  ell(g, x - face * 2, y - 2, 16, 3, "#56708a");
  ell(g, x + face * 13, y - 2.6, 1.2, 0.9, "#2a3646");
  for (let k = -2; k <= 2; k++) ell(g, x + face * (10 + k * 1.6), y + 3.6, 0.7, 1.6, "rgba(200,220,230,.4)");
  g.restore();
}
function tail(g: G, x: number, y: number, up: number) {
  g.fillStyle = "#41566e";
  const h = 12 * up;
  g.beginPath();
  g.moveTo(x - 1.6, y);
  g.lineTo(x - 1, y - h * 0.65);
  g.quadraticCurveTo(x - 8, y - h * 0.9, x - 11, y - h * 1.15);
  g.quadraticCurveTo(x - 4, y - h * 1.05, x, y - h * 0.85);
  g.quadraticCurveTo(x + 4, y - h * 1.05, x + 11, y - h * 1.15);
  g.quadraticCurveTo(x + 8, y - h * 0.9, x + 1, y - h * 0.65);
  g.lineTo(x + 1.6, y);
  g.fill();
}
function spout(g: G, x: number, y: number, k: number) {
  if (k <= 0.02) return;
  g.fillStyle = `rgba(245,250,255,${(0.75 * k).toFixed(2)})`;
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    g.beginPath();
    g.arc(x + Math.sin(i * 2.3) * t * 4 * k, y - t * 16 * k, 1.2 + t * 2.6 * k, 0, Math.PI * 2);
    g.fill();
  }
}

/**
 * Draws the sea life in tiles x0..x1, y0..y1, under everything else. `px(wx, wy)` gives a world point in
 * the current drawing space; `dir` is -1 for a turned view. `fliers` draws only the gulls (they go over everything).
 */
export function drawLife(g: G, sim: Sim, p: PlayerId, x0: number, y0: number, x1: number, y1: number, px: (wx: number, wy: number) => readonly [number, number], dir: number, fliers: boolean) {
  const L = lifeNow();
  const t = sim.clock;
  /** draws one creature at (x, y), enlarged by k so it reads among the ships */
  const big = (x: number, y: number, k: number, draw: () => void) => {
    g.save();
    g.translate(x, y);
    g.scale(k, k);
    draw();
    g.restore();
  };
  const winter = seasonMix(sim.clock)[3]!;
  // in the depths of winter the shallows freeze and the ducks, frogs and crabs keep out of sight
  const cold = winter > 0.6;
  const near = (x: number, y: number, m = 2) => x >= x0 - m && x <= x1 + m && y >= y0 - m && y <= y1 + m;
  const seen = (x: number, y: number) => near(x, y) && canSee(sim, p, x, y);
  /** along a circle about a spot: where, and which way it faces on screen */
  const round = (sp: Spot, a: number): [number, number, number] => [sp.x + Math.cos(a) * sp.r, sp.y + Math.sin(a) * sp.r * 0.8, -Math.sin(a) * dir >= 0 ? 1 : -1];
  if (fliers) {
    if (daylight(sim.clock) <= 0.25) return;
    for (const gl of L.gulls) {
      if (!near(gl.x, gl.y, 4)) continue;
      // a few gulls wheeling over the coast, mostly gliding, now and then flapping
      for (let k = 0; k < 3; k++) {
        const a = gl.s * 6.3 + t * 0.35 + k * 2.1;
        const r = gl.r * (0.8 + k * 0.15);
        const x = gl.x + Math.cos(a) * r;
        const y = gl.y + Math.sin(a) * r * 0.8;
        if (!canSee(sim, p, x, y)) continue;
        const flapping = Math.sin(t * 0.8 + k + gl.s * 5) > 0.3;
        const flap = flapping ? Math.sin(t * 9 + k * 3) : 0.15;
        const high = 30 + k * 6 + Math.sin(t * 0.5 + k) * 3;
        const [sx, sy] = px(x, y);
        big(sx, sy - high, 1.3, () => gull(g, 0, 0, -Math.sin(a) * dir >= 0 ? 1 : -1, flap, high / 1.3));
      }
    }
    return;
  }
  if (!cold) {
    for (const d of L.ducks) {
      if (!seen(d.x, d.y)) continue;
      // a mother and her ducklings in a line, paddling slowly round
      const a = d.s * 6.3 + (t * 0.1) / d.r;
      for (let k = 3; k >= 0; k--) {
        const [x, y, face] = round(d, a - (k * 0.22) / d.r);
        const [sx, sy] = px(x, y);
        big(sx, sy, 1.5, () => duck(g, 0, 0, face, k > 0, Math.sin(t * 2 + k) * 0.5));
      }
    }
    for (const f of L.frogs) {
      if (!seen(f.x, f.y)) continue;
      const [sx, sy] = px(f.x, f.y);
      big(sx, sy, 1.25, () => frog(g, 0, 0, f.s < 0.5 ? 1 : -1, Math.max(0, Math.sin(t * 3 + f.s * 30))));
    }
    for (const c of L.crabs) {
      if (!seen(c.x, c.y)) continue;
      // scuttling to and fro along the sand, sideways
      const k = Math.sin(t * 0.6 + c.s * 20);
      const [sx, sy] = px(c.x + Math.sign(k) * Math.min(1, Math.abs(k) * 1.4) * c.r, c.y);
      big(sx, sy, 1.3, () => crab(g, 0, 0, Math.abs(k) < 0.7 ? Math.sin(t * 14) : 0));
    }
  }
  if (winter < 0.85)
    for (const h of L.herons) {
      if (!seen(h.x, h.y)) continue;
      const [sx, sy] = px(h.x, h.y);
      // now and then a quick strike at a fish
      const ph = (t * 0.12 + h.s * 9) % 1;
      const strike = ph < 0.06 ? Math.sin((ph / 0.06) * Math.PI) : 0;
      big(sx, sy, 1.2, () => heron(g, 0, 0, h.s < 0.5 ? 1 : -1, strike));
    }
  for (const d of L.dolphins) {
    if (!seen(d.x, d.y)) continue;
    // a pod of two swimming round, each leaping every few seconds
    for (let k = 0; k < 2; k++) {
      const a = d.s * 6.3 + t * 0.12 - k * 0.25;
      const [x0_, y0_, face] = round(d, a);
      const x = x0_ + k * 0.3;
      const y = y0_ + k * 0.2;
      const [sx, sy] = px(x, y);
      const ph = (t / 6 + d.s + k * 0.37) % 1;
      if (ph < 0.22) {
        const u = ph / 0.22;
        // up out of the sea in an arc and back down, with white water where it leaves and lands
        big(sx, sy, 1.7, () => {
          splash(g, -face * 9, 0, u < 0.35 ? 1 - u * 2.4 : 0);
          splash(g, face * 9, 0, u > 0.65 ? (u - 0.6) * 2.5 : 0);
          dolphin(g, face * (u - 0.5) * 18, -Math.sin(u * Math.PI) * 16, face, (u - 0.5) * 1.6);
        });
      } else if (ph < 0.7) big(sx, sy, 1.7, () => fin(g, 0, 0, face));
    }
  }
  for (const w of L.whales) {
    if (!seen(w.x, w.y)) continue;
    // every so often a whale surfaces, blows, and dives with its tail in the air
    const ph = (t / 26 + w.s) % 1;
    const [x, y, face] = round(w, w.s * 6.3 + t * 0.03);
    const [sx, sy] = px(x, y);
    if (ph < 0.3) {
      const u = ph / 0.3;
      const rise = Math.sin(u * Math.PI);
      big(sx, sy, 1.6, () => {
        ripple(g, 0, 2, 26 * rise + 1, 0.55 * rise);
        whale(g, 0, 0, face, rise);
        if (u > 0.2 && u < 0.5) spout(g, face * 12, -4, Math.sin(((u - 0.2) / 0.3) * Math.PI));
      });
    } else if (ph < 0.38) {
      const u = (ph - 0.3) / 0.08;
      big(sx - face * 16, sy, 1.6, () => {
        splash(g, 0, 1, Math.sin(u * Math.PI));
        tail(g, 0, 0, Math.sin(u * Math.PI));
      });
    }
  }
}

/** Now and then a fish leaps clear of the water at a fishing spot. (x, y): the spot's top-left. */
export function fishLeap(g: G, x: number, y: number, id: number, clock: number) {
  const ph = (clock / 5 + id * 0.37) % 1;
  if (ph > 0.14) return;
  const u = ph / 0.14;
  const fx = x + 8 + u * 16;
  const fy = y + 16 - Math.sin(u * Math.PI) * 12;
  splash(g, x + 8, y + 17, u < 0.3 ? 1 - u * 3 : 0);
  splash(g, x + 24, y + 17, u > 0.7 ? (u - 0.7) * 3.3 : 0);
  g.save();
  g.translate(fx, fy);
  g.rotate((u - 0.5) * 1.8);
  ell(g, 0, 0, 5, 2.4, "#f4c9a8");
  g.fillStyle = "#e89a78";
  g.beginPath();
  g.moveTo(-4, 0);
  g.lineTo(-8, -3);
  g.lineTo(-8, 3);
  g.fill();
  ell(g, 2.6, -0.6, 0.6, 0.6, "#23323a");
  g.restore();
}
