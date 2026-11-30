/**
 * A little painted picture of each people, for the picker: their Hall in its own country, in the
 * colour of the seat choosing. Forest Folk among pines; Stone Holds under grey mountains; Horse Clans
 * on golden steppe; Sun Harbor on a sandy shore with the sea behind and a palm.
 */
import { SEATS, STYLE } from "../game/content";
import type { Building } from "../game/sim";
import { drawBuilding } from "./art";

type G = CanvasRenderingContext2D;
/** the picture's size in css pixels */
const W = 168;
const H = 96;
const cache = new Map<string, HTMLCanvasElement>();

const hash = (x: number, k: number) => {
  let h = Math.imul(x + 11, 374761393) ^ Math.imul(k + 3, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

function sky(g: G, top: string, low: string, at: number) {
  const s = g.createLinearGradient(0, 0, 0, at);
  s.addColorStop(0, top);
  s.addColorStop(1, low);
  g.fillStyle = s;
  g.fillRect(0, 0, W, at);
}
function ground(g: G, near: string, far: string, at: number) {
  const s = g.createLinearGradient(0, at, 0, H);
  s.addColorStop(0, far);
  s.addColorStop(1, near);
  g.fillStyle = s;
  g.fillRect(0, at, W, H - at);
}
/** a soft range of hills or mountains along y, from a seed */
function range(g: G, y: number, h: number, c: string, seed: number, sharp: boolean, caps?: string) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(0, H);
  const n = sharp ? 6 : 4;
  const pts: [number, number][] = [];
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * W;
    const top = y - h * (0.35 + hash(i, seed) * 0.65);
    pts.push([x, top]);
    if (sharp) {
      g.lineTo(x - W / n / 2, y - h * 0.15 * hash(i, seed + 1));
      g.lineTo(x, top);
    } else g.lineTo(x, top);
  }
  g.lineTo(W, H);
  g.closePath();
  if (!sharp) {
    // round the hills off
    g.beginPath();
    g.moveTo(0, H);
    g.lineTo(0, pts[0]![1]);
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i]!;
      const [x1, y1] = pts[i + 1]!;
      g.quadraticCurveTo(x0 + (x1 - x0) / 2, Math.min(y0, y1) - h * 0.25, x1, y1);
    }
    g.lineTo(W, H);
    g.closePath();
  }
  g.fill();
  if (caps && sharp)
    for (const [x, top] of pts) {
      g.fillStyle = caps;
      g.beginPath();
      g.moveTo(x, top);
      g.lineTo(x - 6, top + 7);
      g.lineTo(x - 2, top + 5);
      g.lineTo(x + 1, top + 8);
      g.lineTo(x + 6, top + 7);
      g.closePath();
      g.fill();
    }
}
function pine(g: G, x: number, y: number, s: number, c: string, d: string) {
  g.fillStyle = "#5a3a1e";
  g.fillRect(x - 1 * s, y - 3 * s, 2 * s, 3 * s);
  for (let k = 0; k < 3; k++) {
    g.fillStyle = k % 2 ? c : d;
    g.beginPath();
    g.moveTo(x, y - (16 - k * 3) * s - 4 * s);
    g.lineTo(x + (7 - k) * s, y - (5 + k * 4) * s);
    g.lineTo(x - (7 - k) * s, y - (5 + k * 4) * s);
    g.closePath();
    g.fill();
  }
}
function palm(g: G, x: number, y: number, s: number) {
  g.strokeStyle = "#8a6a40";
  g.lineWidth = 2.6 * s;
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + 2 * s, y - 14 * s, x + 7 * s, y - 26 * s);
  g.stroke();
  const tx = x + 7 * s;
  const ty = y - 26 * s;
  for (let k = 0; k < 7; k++) {
    const a = -Math.PI / 2 + (k - 3) * 0.55;
    g.strokeStyle = k % 2 ? "#4f9a3a" : "#7cba4a";
    g.lineWidth = 3 * s;
    g.beginPath();
    g.moveTo(tx, ty);
    g.quadraticCurveTo(tx + Math.cos(a) * 9 * s, ty + Math.sin(a) * 9 * s - 2 * s, tx + Math.cos(a) * 15 * s, ty + Math.sin(a) * 6 * s + 6 * s);
    g.stroke();
  }
  g.fillStyle = "#6a4a24";
  g.beginPath();
  g.arc(tx + 1.5 * s, ty + 2 * s, 1.6 * s, 0, Math.PI * 2);
  g.arc(tx - 1.5 * s, ty + 2.5 * s, 1.5 * s, 0, Math.PI * 2);
  g.fill();
}
/** a string of little flags hung between two poles */
function flags(g: G, x0: number, x1: number, y: number, team: string) {
  g.strokeStyle = "#4a2c17";
  g.lineWidth = 1.4;
  for (const x of [x0, x1]) {
    g.beginPath();
    g.moveTo(x, y + 26);
    g.lineTo(x, y - 2);
    g.stroke();
  }
  const cols = [team, "#f4e9d0", "#e8b040", "#3f9aa8", "#c8462c"];
  const n = 8;
  g.strokeStyle = "rgba(60,40,20,.6)";
  g.lineWidth = 0.6;
  g.beginPath();
  g.moveTo(x0, y);
  g.quadraticCurveTo((x0 + x1) / 2, y + 8, x1, y);
  g.stroke();
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const x = x0 + (x1 - x0) * t;
    const yy = y + 8 * 4 * t * (1 - t) * 0.5;
    g.fillStyle = cols[i % cols.length]!;
    g.beginPath();
    g.moveTo(x - 2.4, yy);
    g.lineTo(x + 2.4, yy);
    g.lineTo(x, yy + 5);
    g.closePath();
    g.fill();
  }
}

function backdrop(g: G, style: number, team: string) {
  if (style === STYLE.stone) {
    sky(g, "#a9c4dc", "#e6edf0", 46);
    range(g, 44, 30, "#8c94a0", 7, true, "#f4f6f8");
    range(g, 50, 14, "#7a8a78", 3, false);
    ground(g, "#7fa05a", "#93ad6a", 48);
    for (let i = 0; i < 6; i++) {
      const x = hash(i, 21) * W;
      const y = 60 + hash(i, 22) * 30;
      g.fillStyle = "#9a9a92";
      g.beginPath();
      g.ellipse(x, y, 4 + hash(i, 23) * 3, 2.4, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (style === STYLE.horse) {
    sky(g, "#f6c48a", "#fbe8c4", 50);
    range(g, 50, 10, "#c9a860", 5, false);
    ground(g, "#c8b25c", "#d8c07a", 50);
    g.strokeStyle = "rgba(150,120,50,.5)";
    g.lineWidth = 1;
    for (let i = 0; i < 40; i++) {
      const x = hash(i, 31) * W;
      const y = 56 + hash(i, 32) * 40;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + 1.5, y - 4);
      g.stroke();
    }
    flags(g, 6, 44, 52, team);
  } else if (style === STYLE.sun) {
    sky(g, "#7fd0ee", "#e4f6f8", 40);
    g.fillStyle = "#3fb4c8";
    g.fillRect(0, 40, W, 10);
    g.fillStyle = "#8fe0dc";
    g.fillRect(0, 48, W, 3);
    ground(g, "#e8d09a", "#f2e0b0", 50);
    palm(g, 22, 92, 1.3);
    palm(g, 150, 90, 1.1);
  } else {
    sky(g, "#a8d4e8", "#eef4e4", 46);
    range(g, 48, 12, "#6f9a58", 9, false);
    ground(g, "#6fa648", "#86b85a", 46);
    for (let i = 0; i < 9; i++) pine(g, 4 + i * 20 + hash(i, 41) * 8, 50 + hash(i, 42) * 4, 0.9 + hash(i, 43) * 0.3, "#3f7a3a", "#2f6030");
    pine(g, 16, 94, 1.6, "#3f7a3a", "#2f6030");
    pine(g, 154, 92, 1.4, "#4a8a3e", "#2f6030");
  }
}

/** The picture of a people (style) in a seat's colour, w by h css pixels at the given pixel ratio. */
export function peoplePicture(style: number, seat = 0, ratio = 2): HTMLCanvasElement {
  const key = `${style}:${seat}:${ratio}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement("canvas");
  c.width = W * ratio;
  c.height = H * ratio;
  const g = c.getContext("2d")!;
  g.scale(ratio, ratio);
  const team = SEATS[seat]?.main ?? "#3f7fa8";
  backdrop(g, style, team);
  // the Hall, standing in the middle of its country
  const k = 0.62;
  g.save();
  g.translate(W / 2 - 48 * k, H - 4 - 96 * k - 8 * k);
  g.scale(k, k);
  const hall = { kind: "town", owner: seat, tx: 0, ty: 0, progress: 1, hp: 1 } as unknown as Building;
  drawBuilding(g, hall, 0, 0, [], style, ratio * k, 0, 1, 2);
  g.restore();
  // a soft frame of shade round the edge
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.62);
  v.addColorStop(0, "rgba(20,14,8,0)");
  v.addColorStop(1, "rgba(20,14,8,.35)");
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  cache.set(key, c);
  return c;
}
