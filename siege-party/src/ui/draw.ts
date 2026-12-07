import { BUILDINGS, COLS, CREW, ROWS, SEATS, UNITS, isNorth } from "../game/content";
import { GRID, terrainAt, type Terrain } from "../game/map";
import { drawBuilding, drawUnit, oreHeap, seamArt } from "./art";
import { drawGlints, drawGround, groundVersion, iceReach, setGroundLook, shoreDistance } from "./ground";
import { drawLife, fishLeap } from "./life";
import { ageOf, allied, canSee, maxHp as fullHp, wallTop, type Building, type Node, type PlayerId, type Sim, type Unit } from "../game/sim";
import { BEASTS, daylight, seasonMix, sunHeight, type Animal, type AnimalKind } from "../game/wild";
import { dayLook } from "./daylook";
import { airLife, drawAir, drawWeather, fireflies, fireflyK, fireflySprite, ghostOf, type LeafyTree } from "./weather";

type G = CanvasRenderingContext2D;
const TEAM = SEATS;

function box(g: G, x: number, y: number, w: number, h: number, c: string) {
  g.fillStyle = c;
  g.fillRect(x, y, w, h);
}
function disc(g: G, x: number, y: number, r: number, c: string) {
  g.fillStyle = c;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}
function poly(g: G, c: string, ...p: number[]) {
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
  g.closePath();
  g.fill();
}
function drawFish(g: G, n: Node, x: number, y: number, clock: number) {
  // under the winter ice they are only glimpsed
  const iced = shoreDistance(n.x, n.y) <= iceReach();
  if (iced) {
    g.save();
    g.globalAlpha = 0.4;
  } else fishLeap(g, x, y, n.id, clock);
  drawFishes(g, n, x, y, clock);
  if (iced) g.restore();
}
function drawFishes(g: G, n: Node, x: number, y: number, clock: number) {
  const bob = Math.sin(clock * 2.2 + n.id) * 1.5;
  g.strokeStyle = "rgba(210,240,255,.55)";
  g.lineWidth = 1.5;
  g.beginPath();
  g.ellipse(x + 16, y + 17, 13 + bob, 8 + bob / 2, 0, 0, Math.PI * 2);
  g.stroke();
  for (const [dx, dy, f] of [[9, 12, 1], [22, 18, -1], [13, 24, 1]] as const) {
    const fy = y + dy + bob * f;
    g.fillStyle = "#f4c9a8";
    g.beginPath();
    g.ellipse(x + dx, fy, 5.5, 2.8, 0, 0, Math.PI * 2);
    g.fill();
    poly(g, "#e89a78", x + dx - f * 4, fy, x + dx - f * 9, fy - 3.5, x + dx - f * 9, fy + 3.5);
    box(g, x + dx + f * 2, fy - 1, 1.5, 1.5, "#23323a");
  }
}

const hash = (x: number, y: number, k: number) => {
  let h = (x * 374761393 + y * 668265263 + k * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
/** a soft shadow, cast down and to the right */
function softShadow(g: G, x: number, y: number, rx: number, ry: number) {
  g.fillStyle = "rgba(30,34,72,.14)";
  g.beginPath();
  g.ellipse(x + 3, y + 1, rx + 3, ry + 2, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(30,34,72,.2)";
  g.beginPath();
  g.ellipse(x + 1, y, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
}
type Shades = readonly (readonly [string, string, string])[];
/** the trees' colours in each season: spring, summer, autumn, winter */
const PINES_BY: Shades[] = [
  [["#174a2c", "#22653a", "#3a8a47"], ["#1b5230", "#2a7040", "#4a9a4c"], ["#1d4f2a", "#2d6e34", "#4f9540"]],
  [["#1f4a26", "#2e6a34", "#4a8a3e"], ["#22502a", "#327038", "#549044"], ["#244e26", "#356c30", "#5a8f3a"]],
  [["#26482a", "#365e34", "#557a3e"], ["#2a4c2c", "#3a6438", "#5c8244"], ["#2c4a28", "#3e6232", "#60803c"]],
  [["#294238", "#3a5a4c", "#5a7a6a"], ["#2b4638", "#3c5e4e", "#5e7e6c"], ["#2d4436", "#3e5c4a", "#607a66"]],
];
const LEAVES_BY: Shades[] = [
  [["#2c6a2a", "#47973a", "#7cc64e"], ["#326f28", "#55a03c", "#8fd05a"], ["#3f7024", "#6aa23a", "#a6d25a"]],
  [["#3a6a24", "#5a9434", "#8cc24a"], ["#40702a", "#629a38", "#98c850"], ["#4a7224", "#70a036", "#a8cc4e"]],
  [["#8a4a1a", "#c87a28", "#f0b04a"], ["#8e2e1a", "#c4482a", "#ec7a46"], ["#7a5a14", "#c09a26", "#ecd05a"]],
  [["#5a4a3a", "#7a6852", "#9a8a72"], ["#56483c", "#766656", "#988874"], ["#5e4c38", "#7e6a50", "#a08a6c"]],
];
/** cherry blossom, for about half the broadleaf trees in spring */
const BLOSSOM: Shades = [["#c8587c", "#ec8fae", "#ffd0de"], ["#d0688a", "#f4a2bc", "#ffe0ea"], ["#b85078", "#e48aa8", "#ffc8da"]];
const CYPRESS_BY: (readonly [string, string, string])[] = [
  ["#1a4a2c", "#2a6a3a", "#4a8f48"], ["#22502a", "#327038", "#549044"], ["#3a4e24", "#5a6e30", "#80903e"], ["#2c463a", "#3e5e4e", "#607e6a"],
];
/** what this frame looks like: the season most in view, and how much snow lies */
const look = { season: 0, snow: 0 };
let PINES = PINES_BY[0]!;
let LEAVES = LEAVES_BY[0]!;
let CYPRESS = CYPRESS_BY[0]!;
function setLook(sim: Sim) {
  const mix = seasonMix(sim.clock);
  look.season = mix.indexOf(Math.max(...mix));
  look.snow = sim.sky.snow;
  setGroundLook(look.season, look.snow);
  PINES = PINES_BY[look.season]!;
  LEAVES = LEAVES_BY[look.season]!;
  CYPRESS = CYPRESS_BY[look.season]!;
}
/** snow resting on a crown */
function snowCap(g: G, x: number, y: number, rx: number, ry: number) {
  if (look.snow < 0.25) return;
  g.fillStyle = `rgba(244,248,255,${Math.min(0.95, look.snow * 1.1).toFixed(2)})`;
  g.beginPath();
  g.ellipse(x, y, rx, ry, 0, Math.PI, Math.PI * 2);
  g.fill();
}
const OUTLINE = "rgba(22,58,32,.55)";

/** what kind of tree stands at a node: a cypress, a pine, or a round broadleaf (which may blossom) */
export function treeKindOf(n: { x: number; y: number }) {
  const pineland = hash(Math.floor(n.x / 5), Math.floor(n.y / 5), 1) < 0.5;
  const r = hash(n.x, n.y, 2);
  return r < 0.18 ? "cypress" : r < (pineland ? 0.85 : 0.35) ? "pine" : "round";
}
/** the round broadleaf trees about half of which blossom in spring */
export const blossoms = (n: { x: number; y: number }) => hash(n.x, n.y, 7) < 0.5;
function drawTree(g: G, n: Node, x: number, y: number) {
  const kind = treeKindOf(n);
  const s = 0.88 + hash(n.x, n.y, 3) * 0.3;
  const cx = x + 16 + (hash(n.x, n.y, 4) - 0.5) * 6;
  const by = y + 28 + (hash(n.x, n.y, 5) - 0.5) * 4;
  const tint = Math.floor(hash(n.x, n.y, 6) * 3);
  if (kind === "cypress") {
    // tall and narrow, like a flame
    const [dark, mid, light] = CYPRESS;
    const h = 40 * s;
    const w = 7.5 * s;
    softShadow(g, cx + 5, by, 8 * s, 4 * s);
    box(g, cx - 1.5 * s, by - 5 * s, 3 * s, 5 * s, "#5b3a1e");
    const flame = (c: string, grow: number, dx = 0) => {
      g.fillStyle = c;
      g.beginPath();
      g.moveTo(cx + dx, by - h - grow);
      g.bezierCurveTo(cx + dx + (w + grow) * 1.3, by - h * 0.55, cx + dx + (w + grow) * 1.1, by - 2, cx + dx, by - 3 + grow);
      g.bezierCurveTo(cx + dx - (w + grow) * 1.1, by - 2, cx + dx - (w + grow) * 1.3, by - h * 0.55, cx + dx, by - h - grow);
      g.fill();
    };
    flame(OUTLINE, 1.4);
    flame(dark, 0);
    flame(mid, -2.2, -1.2);
    g.fillStyle = light;
    g.beginPath();
    g.ellipse(cx - 2.2 * s, by - h * 0.62, 1.8 * s, h * 0.22, 0, 0, Math.PI * 2);
    g.fill();
    snowCap(g, cx, by - h * 0.62, w * 0.9, h * 0.32);
    return;
  }
  if (kind === "pine") {
    const [dark, mid, light] = PINES[tint]!;
    softShadow(g, cx + 4, by, 12 * s, 5 * s);
    box(g, cx - 2.5 * s, by - 9 * s, 5 * s, 9 * s, "#5b3a1e");
    for (let i = 0; i < 3; i++) {
      const wi = (15 - i * 3.6) * s;
      const yb = by - 6 * s - i * 8 * s;
      const yt = yb - 15 * s;
      poly(g, OUTLINE, cx, yt - 1.5, cx + wi + 1.5, yb + 1, cx, yb + 3.5 * s, cx - wi - 1.5, yb + 1);
      poly(g, i === 2 ? mid : dark, cx, yt, cx + wi, yb, cx, yb + 2.5 * s);
      poly(g, i === 2 ? light : mid, cx - wi, yb, cx, yt, cx, yb + 2.5 * s);
      if (look.snow >= 0.25) poly(g, `rgba(244,248,255,${Math.min(0.95, look.snow * 1.1).toFixed(2)})`, cx, yt, cx + wi * 0.45, yt + 7 * s, cx - wi * 0.45, yt + 7 * s);
    }
    return;
  }
  if (look.season === 3) {
    // bare in winter: a trunk forking into branches and twigs, snow along the tops
    softShadow(g, cx + 4, by, 10 * s, 4 * s);
    const bark = "#6a4a30";
    const twig = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const ex = x + Math.cos(a) * len;
      const ey = y + Math.sin(a) * len;
      g.strokeStyle = depth > 1 ? bark : "#8a6a4c";
      g.lineWidth = w;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(ex, ey);
      g.stroke();
      if (look.snow >= 0.25 && depth > 0) {
        g.strokeStyle = `rgba(244,248,255,${Math.min(0.9, look.snow).toFixed(2)})`;
        g.lineWidth = w * 0.55;
        g.beginPath();
        g.moveTo(x, y - w * 0.4);
        g.lineTo(ex, ey - w * 0.4);
        g.stroke();
      }
      if (depth > 0) {
        const spread = 0.42 + hash(n.x + depth, n.y, 9) * 0.25;
        twig(ex, ey, a - spread, len * 0.68, w * 0.62, depth - 1);
        twig(ex, ey, a + spread, len * 0.64, w * 0.62, depth - 1);
      }
    };
    box(g, cx - 2.5 * s, by - 13 * s, 5 * s, 13 * s, bark);
    box(g, cx - 2.5 * s, by - 13 * s, 1.6 * s, 13 * s, "#8a6a4c");
    twig(cx, by - 12 * s, -Math.PI / 2 - 0.5, 9 * s, 3 * s, 2);
    twig(cx, by - 12 * s, -Math.PI / 2 + 0.55, 9 * s, 3 * s, 2);
    twig(cx, by - 13 * s, -Math.PI / 2 + 0.05, 11 * s, 2.6 * s, 2);
    return;
  }
  // a broad, round crown: in spring about half the broadleaf trees are in blossom
  const blossom = look.season === 0 && blossoms(n);
  const [dark, mid, light] = blossom ? BLOSSOM[tint]! : LEAVES[tint]!;
  softShadow(g, cx + 4, by, 13 * s, 5 * s);
  box(g, cx - 3 * s, by - 12 * s, 6 * s, 12 * s, "#6a4424");
  box(g, cx - 3 * s, by - 12 * s, 2 * s, 12 * s, "#8a5c32");
  const crown: [number, number, number][] = [[1, -17, 13], [-6, -19, 8.5], [5, -15, 8], [1, -25, 8]];
  for (const [dx, dy, r0] of crown) disc(g, cx + dx * s, by + dy * s, r0 * s + 1.6, blossom ? "rgba(110,40,70,.45)" : OUTLINE);
  disc(g, cx + 1 * s, by - 17 * s, 13 * s, dark);
  disc(g, cx - 6 * s, by - 19 * s, 8.5 * s, mid);
  disc(g, cx + 5 * s, by - 15 * s, 8 * s, mid);
  disc(g, cx + 1 * s, by - 25 * s, 8 * s, mid);
  disc(g, cx - 6 * s, by - 23 * s, 4.5 * s, light);
  disc(g, cx + 1 * s, by - 28 * s, 3.5 * s, light);
  if (blossom) {
    // petals: white flecks over the pink, and a few fallen round the foot
    for (let i = 0; i < 9; i++) disc(g, cx + (hash(n.x, n.y, 30 + i) - 0.5) * 22 * s, by - (12 + hash(n.x, n.y, 40 + i) * 18) * s, 1.1 * s, "#fff4f8");
    for (let i = 0; i < 5; i++) disc(g, cx + (hash(n.x, n.y, 50 + i) - 0.3) * 26 * s, by + (hash(n.x, n.y, 60 + i) - 0.4) * 7 * s, 1 * s, "#ffc6d8");
  }
  snowCap(g, cx + 1 * s, by - 24 * s, 11 * s, 9 * s);
}

function boulder(g: G, x: number, y: number, r: number, dark: string, mid: string, light: string) {
  poly(g, dark, x - r, y, x - r * 0.75, y - r * 0.7, x - r * 0.1, y - r * 1.05, x + r * 0.7, y - r * 0.8, x + r, y - r * 0.1, x + r * 0.8, y + r * 0.35, x - r * 0.7, y + r * 0.4);
  poly(g, mid, x - r * 0.82, y - r * 0.1, x - r * 0.65, y - r * 0.68, x - r * 0.1, y - r * 0.98, x + r * 0.62, y - r * 0.74, x + r * 0.5, y - r * 0.05, x - r * 0.1, y + r * 0.12);
  poly(g, light, x - r * 0.6, y - r * 0.62, x - r * 0.1, y - r * 0.9, x + r * 0.2, y - r * 0.55, x - r * 0.3, y - r * 0.35);
}

function drawNode(g: G, n: Node, x: number, y: number, clock: number) {
  const cx = x + 16;
  if (n.meat) return drawAnimal(g, n.meat, cx, y + 20, 1, 0, false, true, Math.min(1, n.amount / BEASTS[n.meat].food), n.id);
  // something grown back starts small
  const grow = n.grew !== undefined ? Math.min(1, 0.2 + (clock - n.grew) / 5) : 1;
  if (grow < 1) {
    g.save();
    g.translate(cx, y + 28);
    g.scale(grow, grow);
    g.translate(-cx, -(y + 28));
    drawNode(g, { ...n, grew: undefined }, x, y, clock);
    g.restore();
    return;
  }
  if (n.kind === "wood") return drawTree(g, n, x, y);
  if (n.kind === "food") {
    softShadow(g, cx + 2, y + 26, 13, 5);
    for (const [dx, dy, r] of [[-6, 4, 8], [6, 4, 8], [0, -3, 8.5]] as const) disc(g, cx + dx, y + 16 + dy, r, "#2d6528");
    for (const [dx, dy, r] of [[-7, 2, 5.5], [5, 2, 5.5], [-1, -5, 5.5]] as const) disc(g, cx + dx, y + 16 + dy, r, "#3f8236");
    for (const [dx, dy] of [[-8, -1], [3, -7], [-2, 1]] as const) disc(g, cx + dx, y + 16 + dy, 2.2, "#62a448");
    const left = Math.max(1, Math.min(8, Math.ceil((n.amount / 220) * 8)));
    const spots = [[-8, 3], [-2, 9], [4, -5], [9, 6], [1, 2], [-4, -4], [7, 0], [-9, 8]] as const;
    for (let i = 0; i < left; i++) {
      const [dx, dy] = spots[i]!;
      disc(g, cx + dx, y + 16 + dy, 2.6, "#8a1631");
      disc(g, cx + dx - 0.4, y + 15.6 + dy, 2.1, "#d23a5c");
      disc(g, cx + dx - 0.9, y + 15 + dy, 0.8, "#ffd6de");
    }
    snowCap(g, cx - 1, y + 12, 12, 7);
    return;
  }
  const gold = n.kind === "gold";
  softShadow(g, cx + 2, y + 26, 14, 5);
  if (gold) {
    boulder(g, cx - 1, y + 22, 13, "#5e5040", "#7f6e57", "#a08c70");
    const nuggets = [[-5, 14], [3, 11], [7, 18], [-2, 20], [-8, 19]] as const;
    for (const [dx, dy] of nuggets) {
      poly(g, "#b8860b", cx + dx, y + dy - 3.5, cx + dx + 3.5, y + dy, cx + dx, y + dy + 3, cx + dx - 3, y + dy);
      poly(g, "#ffd23f", cx + dx, y + dy - 3.5, cx + dx + 2, y + dy - 0.5, cx + dx - 1.5, y + dy);
    }
    // a twinkle now and then
    const tw = Math.sin(clock * 2.3 + n.x * 1.7 + n.y * 2.9);
    if (tw > 0.75) {
      const k = (tw - 0.75) * 4;
      const [dx, dy] = nuggets[(n.x + n.y) % nuggets.length]!;
      g.strokeStyle = `rgba(255,250,220,${k.toFixed(2)})`;
      g.lineWidth = 1.2;
      g.beginPath();
      g.moveTo(cx + dx - 5 * k, y + dy - 2);
      g.lineTo(cx + dx + 5 * k, y + dy - 2);
      g.moveTo(cx + dx, y + dy - 2 - 5 * k);
      g.lineTo(cx + dx, y + dy - 2 + 5 * k);
      g.stroke();
    }
    return;
  }
  boulder(g, cx - 4, y + 23, 10, "#6a6862", "#96938a", "#c4c0b4");
  boulder(g, cx + 6, y + 25, 7, "#64625c", "#8d8a82", "#bab6aa");
  boulder(g, cx - 9, y + 26, 4.5, "#64625c", "#8d8a82", "#bab6aa");
}

/**
 * A wild animal, its feet at (x, y), facing right (face 1) or left (-1). down: lying where it fell,
 * smaller as it is cut up (left). `id` tells a stag from a doe; `clock` lets a resting deer graze.
 */
function drawAnimal(g: G, kind: AnimalKind, x: number, y: number, face: number, anim: number, moving: boolean, down = false, left = 1, id = 0, clock = 0) {
  g.save();
  g.translate(x, y);
  if (down) {
    softShadow(g, 2, 1, 11 * left + 3, 4);
    g.scale(0.7 + 0.3 * left, 0.7 + 0.3 * left);
    g.rotate(Math.PI / 2 * 0.92);
    g.translate(-6, 0);
  } else g.scale(face, 1);
  if (!down) softShadow(g, 1, 0, kind === "rabbit" ? 6 : 11, kind === "rabbit" ? 2.5 : 4);
  const swing = moving ? Math.sin(anim) * 3 : 0;
  const leg = (lx: number, top: number, len: number, w: number, c: string, s: number, hoof?: string) => {
    g.strokeStyle = c;
    g.lineWidth = w;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(lx, top);
    g.lineTo(lx + s, top + len);
    g.stroke();
    if (hoof) disc(g, lx + s, top + len - 0.4, w * 0.5, hoof);
  };
  const ell = (cx: number, cy: number, rx: number, ry: number, c: string, rot = 0) => {
    g.fillStyle = c;
    g.beginPath();
    g.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    g.fill();
  };
  /** a resting beast now and then lowers its head to graze */
  const graze = !moving && !down ? Math.max(0, Math.min(1, (Math.sin(clock * 0.45 + id * 1.7) - 0.2) * 2.5)) : 0;
  if (kind === "deer") {
    // stags carry antlers; does are lighter, slimmer and bare-headed
    const stag = id % 2 === 0;
    const fur = stag ? "#a86e3c" : "#c0884e";
    const dark = stag ? "#7e5028" : "#946232";
    const pale = "#f4e8d2";
    leg(-6, -10, 10, 2, dark, -swing, "#2e2014");
    leg(6, -10, 10, 2, dark, swing, "#2e2014");
    // the tail and white rump
    ell(-10.5, -14.5, 2, 3, pale, -0.4);
    ell(-11.4, -15.5, 1.1, 1.9, dark, -0.4);
    ell(1, -12.5, 10.5, 5.2, fur);
    ell(1, -15.6, 8.5, 1.8, dark);
    ell(1.5, -9.3, 7.5, 2, pale);
    leg(-4, -10, 10, 2.1, fur, swing, "#2e2014");
    leg(8, -10, 10, 2.1, fur, -swing, "#2e2014");
    // neck and head, turned down to graze now and then
    g.save();
    g.translate(7, -14);
    g.rotate(graze * 1.15);
    g.translate(-7, 14);
    poly(g, fur, 5.5, -16, 10.5, -24.5, 14, -23, 11, -11.5);
    poly(g, pale, 11.6, -13, 13.4, -21, 14.2, -22, 12.8, -13.5);
    ell(14, -25, 4.3, 2.7, fur, 0.35);
    ell(17.4, -23.6, 1.9, 1.6, dark, 0.35);
    disc(g, 18.6, -23.4, 0.8, "#1e140c");
    disc(g, 14.6, -25.8, 0.85, "#1e140c");
    poly(g, dark, 11, -26.5, 8.2, -30, 12.6, -27.6);
    poly(g, fur, 12.8, -27.4, 12.6, -31, 14.6, -27.6);
    if (stag) {
      g.strokeStyle = "#e2d2a8";
      g.lineWidth = 1.3;
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(12.6, -27.2); g.lineTo(11, -33); g.lineTo(8.4, -37);
      g.moveTo(11.6, -31); g.lineTo(14.4, -34.5);
      g.moveTo(10, -35); g.lineTo(11.6, -38.5);
      g.moveTo(14.4, -27.6); g.lineTo(16, -32.5); g.lineTo(18.6, -35);
      g.moveTo(15.6, -31); g.lineTo(13.8, -34.4);
      g.stroke();
    }
    g.restore();
  } else if (kind === "rabbit") {
    const fur = "#b8a48a";
    const hop = moving ? -Math.abs(Math.sin(anim * 1.6)) * 4 : 0;
    g.translate(0, hop);
    // a hind leg, the body and a round head
    ell(-1.5, -2.4, 3.6, 2.2, "#a8947a");
    ell(0, -4.6, 5.3, 4, fur);
    ell(0.4, -2.6, 3.6, 1.6, "#e8dcc8");
    disc(g, 4.8, -7.6, 3.1, fur);
    // long ears, pink inside
    for (const [ex, rot] of [[3.6, -0.28], [5.6, 0.12]] as const) {
      ell(ex, -13.6, 1.35, 4.8, fur, rot);
      ell(ex + 0.1, -13.3, 0.6, 3.6, "#e8b4b0", rot);
    }
    // the white cotton tail
    disc(g, -5.4, -5.4, 2.3, "#ffffff");
    disc(g, -5.9, -5.9, 1.1, "#eef0f2");
    disc(g, 6.2, -8.2, 0.85, "#2a2016");
    disc(g, 7.8, -6.9, 0.7, "#e89a9a");
  } else if (kind === "boar") {
    const hide = "#5a4232";
    const dark = "#3e2c20";
    leg(-6, -7, 7, 3, dark, -swing, "#1e140c");
    leg(7, -7, 7, 3, dark, swing, "#1e140c");
    // a curly tail
    g.strokeStyle = dark;
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(-12, -11, 1.8, 0.2, Math.PI * 1.7);
    g.stroke();
    ell(1, -9.5, 11, 6, hide);
    // the hump over the shoulders, and a bristling mane along the spine
    ell(3, -13, 7, 4, "#4a3428");
    for (let k = -7; k <= 7; k += 2.4) poly(g, dark, k - 1.4, -13.5 - Math.max(0, 3 - Math.abs(k - 3) * 0.3), k, -18 - Math.max(0, 2.5 - Math.abs(k - 3) * 0.35), k + 1.4, -13.5);
    ell(1, -6, 8, 2, "#6e5444");
    leg(-3, -7, 7, 3, hide, swing, "#1e140c");
    leg(9, -7, 7, 3, hide, -swing, "#1e140c");
    // the long head, the snout and tusks
    g.save();
    g.translate(9, -10);
    g.rotate(graze * 0.4);
    g.translate(-9, 10);
    poly(g, hide, 8, -14.5, 15, -11, 17, -6.5, 9, -4.5);
    disc(g, 17, -8, 2.4, "#8a6a5a");
    disc(g, 17.6, -8.6, 0.5, "#2a1a10");
    disc(g, 17.6, -7.2, 0.5, "#2a1a10");
    g.strokeStyle = "#f4ecdc";
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(14.5, -6.2);
    g.quadraticCurveTo(16, -7, 15.6, -10);
    g.stroke();
    disc(g, 12.5, -11.6, 0.9, "#1e140c");
    poly(g, dark, 9, -14, 9.6, -18.5, 12, -14);
    g.restore();
  } else {
    // a wolf: grey coat, a thick ruff, a pale muzzle and a tail that swings as it goes
    const coat = "#8a8c90";
    const dark = "#5e6064";
    const pale = "#d8d6d0";
    leg(-6, -10, 10, 2.4, dark, -swing, "#3a3a3e");
    leg(6, -10, 10, 2.4, dark, swing, "#3a3a3e");
    const wag = (moving ? Math.sin(anim * 0.8) : Math.sin(clock * 1.3 + id)) * 0.25;
    g.save();
    g.translate(-8.5, -13);
    g.rotate(0.55 + wag);
    g.strokeStyle = coat;
    g.lineWidth = 4.2;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(-4, -1, -8.5, 1);
    g.stroke();
    disc(g, -9, 1.2, 1.9, pale);
    g.restore();
    ell(0.5, -12.5, 10, 4.7, coat);
    ell(0.5, -15.6, 8, 1.7, dark);
    ell(1.5, -9.6, 7, 1.8, pale);
    leg(-4, -10, 10, 2.4, coat, swing, "#3a3a3e");
    leg(8, -10, 10, 2.4, coat, -swing, "#3a3a3e");
    g.save();
    g.translate(8, -14);
    g.rotate(graze * 0.6);
    g.translate(-8, 14);
    // the ruff round the neck
    ell(8.5, -14, 4.8, 5.6, "#9c9ea2");
    ell(9.5, -12, 3, 3.6, pale);
    poly(g, coat, 9, -17.5, 15, -19, 17.5, -15, 12, -11.5);
    poly(g, pale, 14, -16, 20.5, -14.2, 19.6, -12.2, 13.8, -12.6);
    poly(g, dark, 11, -18, 11.6, -23, 13.6, -18.4);
    poly(g, dark, 13.4, -18.6, 14.8, -23, 15.8, -18.2);
    disc(g, 15.6, -16.4, 0.9, "#ffe07a");
    box(g, 19.6, -14.4, 1.4, 1.3, "#2a2a2e");
    g.restore();
  }
  g.restore();
}

/** a small round mark with the number of those sheltering in a building */
function insideBadge(g: G, x: number, y: number, n: number | string, warn = false) {
  g.save();
  g.font = "bold 10px system-ui, sans-serif";
  const text = String(n);
  // round for a count, a pill for "0/2"
  const half = Math.max(0, g.measureText(text).width / 2 - 4);
  g.fillStyle = warn ? "rgba(70,18,12,.9)" : "rgba(28,22,14,.88)";
  g.strokeStyle = warn ? "#ff8a6a" : "#ffd98a";
  g.lineWidth = 1.5;
  g.beginPath();
  g.arc(x - half, y, 8.5, Math.PI / 2, Math.PI * 1.5);
  g.arc(x + half, y, 8.5, -Math.PI / 2, Math.PI / 2);
  g.closePath();
  g.fill();
  g.stroke();
  g.fillStyle = "#ffe9b0";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(text, x, y + 0.5);
  g.restore();
}

function hpBar(g: G, x: number, y: number, w: number, f: number) {
  box(g, x - 1, y - 1, w + 2, 5, "#17130f");
  box(g, x, y, w * Math.max(0, f), 3, f > 0.5 ? "#78d64b" : f > 0.25 ? "#f2c230" : "#ee4b3a");
}

/** css pixels per pixel of art: the world is painted at this size, then softly enlarged to the screen */
export const PIXEL = 1;
/** the nearest zoom at which a tile is a whole number of art pixels */
export const snapZoom = (zoom: number) => (Math.max(6, Math.round((32 * zoom) / PIXEL)) * PIXEL) / 32;

/** Draws one player's view. North's view is turned around so their own base is nearest to them. */
export function render(lg: G, g: G, sim: Sim, p: PlayerId, cssW: number, cssH: number, zoom: number, maxHp: (u: Unit) => number) {
  const dir = sim.flip[p] ? -1 : 1;
  const cam = sim.cam[p];
  /** art pixels per tile, and per unit of the drawing code's own space (32 per tile) */
  const tile = Math.max(6, Math.round((32 * zoom) / PIXEL));
  const k = tile / 32;
  const lw = lg.canvas.width;
  const lh = lg.canvas.height;
  const layer = layerFor(p, lw, lh);
  const shake = (sim.shake[p] * 3) / PIXEL;
  const jx = Math.round((Math.random() - 0.5) * shake);
  const jy = Math.round((Math.random() - 0.5) * shake);
  // where the world's corner sits, in whole art pixels, so every tile lines up with the pixels
  const ox = Math.round(lw / 2 - cam.x * tile * dir);
  const oy = Math.round(lh / 2 - cam.y * tile * dir);
  const ax = ox + cam.x * tile * dir;
  const ay = oy + cam.y * tile * dir;
  const art = (c: G, dx = 0, dy = 0) => c.setTransform(k, 0, 0, k, ax + dx, ay + dy);
  const sx = (wx: number) => (wx - cam.x) * 32 * dir;
  const sy = (wy: number) => (wy - cam.y) * 32 * dir;
  /** top-left on screen of a world rectangle */
  const corner = (tx: number, ty: number, w: number, h: number) =>
    [dir > 0 ? sx(tx) : sx(tx + w), dir > 0 ? sy(ty) : sy(ty + h)] as const;

  const halfW = cssW / zoom / 64 + 2;
  const halfH = cssH / zoom / 64 + 2;
  const x0 = Math.max(0, Math.floor(cam.x - halfW));
  const x1 = Math.min(COLS - 1, Math.ceil(cam.x + halfW));
  const y0 = Math.max(0, Math.floor(cam.y - halfH));
  const y1 = Math.min(ROWS - 1, Math.ceil(cam.y + halfH));
  const onScreen = (x: number, y: number, w = 1, h = 1) => x + w >= x0 && x <= x1 + 1 && y + h >= y0 && y <= y1 + 1;
  const at = (wx: number, wy: number) => [sx(wx), sy(wy)] as const;

  setLook(sim);
  // The ground only changes when the view moves (or the season turns). While it moves it is
  // drawn straight on; once it is still, a copy is kept and reused.
  const view = `${ox},${oy},${tile},${lw},${lh},${dir}`;
  const groundKey = `${view},${groundVersion()},${look.season},${Math.round(look.snow * 6)}`;
  if (layer.groundKey !== groundKey && layer.lastView === view) {
    const gg = layer.ground.getContext("2d")!;
    gg.setTransform(1, 0, 0, 1, 0, 0);
    gg.fillStyle = "#10140d";
    gg.fillRect(0, 0, lw, lh);
    art(gg);
    layer.groundKey = drawGround(gg, x0, y0, x1, y1, at, dir, tile) ? groundKey : "";
  }
  layer.lastView = view;
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.fillStyle = "#10140d";
  lg.fillRect(0, 0, lw, lh);
  if (layer.groundKey === groundKey) {
    lg.imageSmoothingEnabled = false;
    lg.drawImage(layer.ground, jx, jy);
  } else {
    art(lg, jx, jy);
    drawGround(lg, x0, y0, x1, y1, at, dir, tile);
  }
  lg.setTransform(1, 0, 0, 1, jx, jy);
  drawGlints(lg, x0, y0, x1, y1, (wx, wy) => [ox + wx * tile * dir, oy + wy * tile * dir], tile, sim.clock);
  art(lg, jx, jy);
  drawLife(lg, sim, p, x0, y0, x1, y1, at, dir, false);
  longShadows(lg, sim, p, x0, y0, x1, y1, at, dir);

  const walls = new Set<number>();
  const plain = new Set<number>();
  for (const b of sim.buildings) {
    if (!(b.seen & (1 << sim.lead[p]))) continue;
    if (BUILDINGS[b.kind].wall) {
      walls.add((b.ty * COLS + b.tx) * 16 + b.owner);
      plain.add((b.ty * COLS + b.tx) * 16 + b.owner);
    }
    // walls run on into a Tower built along them
    else if (b.kind === "tower") for (let y = b.ty; y < b.ty + BUILDINGS.tower.h; y++) for (let x = b.tx; x < b.tx + BUILDINGS.tower.w; x++) walls.add((y * COLS + x) * 16 + b.owner);
  }
  /** a Tower that is part of a wall: the wall runs on through it, under it, in each line it joins */
  const through = (b: Building) => {
    const key = (x: number, y: number) => (y * COLS + x) * 16 + b.owner;
    const { w, h } = BUILDINGS.tower;
    const out: { x: number; y: number; links: boolean[] }[] = [];
    if (!wallTop(sim, b.owner, b.tx, b.ty)) return out;
    for (let y = b.ty; y < b.ty + h; y++)
      for (let x = b.tx; x < b.tx + w; x++) {
        const across = plain.has(key(b.tx - 1, y)) || plain.has(key(b.tx + w, y));
        const along = plain.has(key(x, b.ty - 1)) || plain.has(key(x, b.ty + h));
        if (across || along) out.push({ x, y, links: [along, across, along, across] });
      }
    return out;
  };
  const links = (b: Building) =>
    [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => walls.has(((b.ty + dy! * dir) * COLS + b.tx + dx! * dir) * 16 + b.owner));
  // a bridge joins the shore and more bridge on either side
  const spans = new Set<number>();
  for (const b of sim.buildings) if (BUILDINGS[b.kind].bridge && b.hp > 0) spans.add(b.ty * COLS + b.tx);
  const bridgeLinks = (b: Building) =>
    [[0, -1], [1, 0], [0, 1], [-1, 0]].map(([dx, dy]) => {
      const x = b.tx + dx! * dir;
      const y = b.ty + dy! * dir;
      return x >= 0 && y >= 0 && x < COLS && y < ROWS && (spans.has(y * COLS + x) || terrainAt(x, y) !== "water");
    });

  /** drawn sharp on top, at full size: health bars */
  const over: (() => void)[] = [];
  const items: { z: number; f: () => void }[] = [];
  for (const n of sim.nodes) {
    if (n.farm || n.amount <= 0 || !onScreen(n.x, n.y) || !sim.explored[p][n.y * COLS + n.x]) continue;
    const [x, y] = corner(n.x, n.y, 1, 1);
    if (n.sea) items.push({ z: y, f: () => drawFish(lg, n, x, y, sim.clock) });
    else items.push({ z: y + 28, f: () => drawNode(lg, n, x, y, sim.clock) });
  }
  // gold veins and stone seams at mountains' feet (under any mine dug into them), lit up while a mine is being placed
  const siting = sim.place[p] === "mine";
  for (const n of sim.nodes) {
    if (!n.seam || !onScreen(n.x, n.y, 1, 1) || !sim.explored[p][n.y * COLS + n.x]) continue;
    const [x, y] = corner(n.x, n.y, 1, 1);
    items.push({ z: y - 30, f: () => {
      seamArt(lg, x, y, n.kind === "gold" ? "gold" : "stone");
      if (siting) {
        lg.strokeStyle = `rgba(255,236,140,${0.55 + 0.4 * Math.sin(sim.clock * 5)})`;
        lg.lineWidth = 2.2 / k;
        lg.strokeRect(x - 2, y - 2, 36, 36);
      }
    } });
  }
  // (the mountain ranges are painted into the ground itself, as ridges and spurs)
  const chosen = new Set(sim.sel[p].units);
  for (const b of sim.buildings) {
    if (!(b.seen & (1 << sim.lead[p]))) continue;
    const s = BUILDINGS[b.kind];
    if (!onScreen(b.tx, b.ty, s.w, s.h)) continue;
    const [x, y] = corner(b.tx, b.ty, s.w, s.h);
    items.push({
      z: b.kind === "farm" || s.bridge ? y : y + s.h * 32 - 6,
      f: () => {
        if (b.kind === "tower" && b.progress >= 1) {
          for (const c of through(b)) {
            const [wx, wy] = corner(c.x, c.y, 1, 1);
            drawBuilding(lg, { ...b, kind: "wall", tx: c.x, ty: c.y, hp: fullHp(sim, b.owner, "wall"), inside: undefined }, wx, wy, c.links, sim.style[b.owner], k, sim.clock, fullHp(sim, b.owner, "wall"), ageOf(sim, b.owner));
          }
        }
        drawBuilding(lg, b, x, y, s.bridge ? bridgeLinks(b) : s.wall ? links(b) : [], sim.style[b.owner], k, sim.clock, fullHp(sim, b.owner, b.kind), ageOf(sim, b.owner));
        // a working mine's heap of what it digs
        if (b.kind === "mine" && b.progress >= 1 && b.ore) oreHeap(lg, x + s.w * 32 - 14, y + s.h * 32 - 10, b.ore);
        const picked = sim.sel[p].building === b.id;
        if (picked) {
          lg.strokeStyle = "#fff6a8";
          lg.lineWidth = 2 / k;
          lg.strokeRect(x, y, s.w * 32, s.h * 32);
        }
        const full = fullHp(sim, b.owner, b.kind);
        if (picked || b.hp < full - 0.5) over.push(() => hpBar(g, x + 8, y + s.h * 32 - 4, s.w * 32 - 16, b.hp / full));
        // how many shelter inside
        if (b.inside?.length && allied(sim, p, b.owner)) over.push(() => insideBadge(g, x + s.w * 32 - 6, y + 6, b.inside!.length));
        // an empty tower of yours does not shoot: say so
        else if (b.kind === "tower" && b.owner === sim.lead[p] && b.progress >= 1) over.push(() => insideBadge(g, x + s.w * 32 - 6, y + 6, 0, true));
      },
    });
  }
  for (const u of sim.units) {
    if (!onScreen(u.x, u.y, 0, 0)) continue;
    if (u.owner !== sim.lead[p] && !canSee(sim, p, u.x, u.y)) continue;
    const x = sx(u.x);
    // an archer on a wall stands up on its top, in front of it
    const y = sy(u.y) - (u.onWall ? 12 : 0);
    items.push({
      z: y + 9 + (u.onWall ? 34 : 0),
      f: () => {
        const afloat = !!UNITS[u.kind].naval;
        if (chosen.has(u.id)) {
          lg.strokeStyle = "#fff6a8";
          lg.lineWidth = 1.2 / k;
          lg.beginPath();
          lg.ellipse(x, y + 9, afloat ? 27 : 12, afloat ? 9 : 6, 0, 0, Math.PI * 2);
          lg.stroke();
        }
        drawUnit(lg, u, x, y, u.fx * dir < 0 ? -1 : 1, sim.clock, sim.style[u.owner], ageOf(sim, u.owner));
        if (chosen.has(u.id) || u.hp < maxHp(u) - 0.5) over.push(() => hpBar(g, x - 9, y - (afloat ? 40 : 25), 18, u.hp / maxHp(u)));
        // a ship of yours short of crew: how many it has of how many it needs
        const want = CREW[u.kind];
        if (want && u.owner === sim.lead[p] && (u.crew?.length ?? 0) < want.need) over.push(() => insideBadge(g, x + 14, y - 30, `${u.crew?.length ?? 0}/${want.need}`, true));
      },
    });
  }
  for (const a of sim.animals) {
    if (a.hp <= 0 || !onScreen(a.x, a.y, 0, 0) || !canSee(sim, p, a.x, a.y)) continue;
    const x = sx(a.x);
    const y = sy(a.y);
    const moving = a.mode === "walk" || a.mode === "flee" || a.mode === "chase" || a.mode === "home";
    items.push({
      z: y + 6,
      f: () => {
        drawAnimal(lg, a.kind, x, y + 6, a.fx * dir < 0 ? -1 : 1, a.anim * 1.4, moving, false, 1, a.id, sim.clock);
        if (a.flash > 0) {
          lg.fillStyle = "rgba(255,240,220,.35)";
          lg.beginPath();
          lg.ellipse(x, y - 4, 12, 9, 0, 0, Math.PI * 2);
          lg.fill();
        }
        const full = BEASTS[a.kind].hp;
        if (a.hp < full - 0.5) over.push(() => hpBar(g, x - 8, y - 22, 16, a.hp / full));
      },
    });
  }
  // the gathering point of the selected building: a dotted line and a flag
  const rallyOf = sim.sel[p].building !== null ? sim.buildings.find((b) => b.id === sim.sel[p].building && b.owner === sim.lead[p]) : undefined;
  if (rallyOf?.rally) {
    const s = BUILDINGS[rallyOf.kind];
    const fx = sx(rallyOf.rally.x);
    const fy = sy(rallyOf.rally.y);
    lg.save();
    lg.strokeStyle = "rgba(255,248,210,.8)";
    lg.lineWidth = 2;
    lg.setLineDash([4, 5]);
    lg.beginPath();
    lg.moveTo(sx(rallyOf.tx + s.w / 2), sy(rallyOf.ty + s.h / 2));
    lg.lineTo(fx, fy);
    lg.stroke();
    lg.restore();
    const c = TEAM[p];
    items.push({
      z: fy + 2,
      f: () => {
        softShadow(lg, fx + 2, fy + 1, 5, 2);
        box(lg, fx - 1, fy - 24, 2.5, 25, "#4a2c17");
        poly(lg, c.main, fx + 1.5, fy - 24, fx + 16, fy - 19, fx + 1.5, fy - 13);
        poly(lg, c.light, fx + 1.5, fy - 24, fx + 9, fy - 21.5, fx + 1.5, fy - 19);
      },
    });
  }
  items.sort((a, b) => a.z - b.z);
  for (const it of items) it.f();
  // sentry routes, over everything so a route along a wall shows: the chosen sentries' routes
  // (blue), and one being marked out (gold)
  const trail = (pts: { x: number; y: number }[], c: string, top: PlayerId | -1 = -1) => {
    // up on a wall's top for those who walk along walls
    const lift = (q: { x: number; y: number }) => (top >= 0 && wallTop(sim, top as PlayerId, Math.floor(q.x), Math.floor(q.y)) ? 12 : 0);
    lg.save();
    lg.strokeStyle = c;
    lg.fillStyle = c;
    lg.lineWidth = 2;
    lg.setLineDash([4, 5]);
    lg.beginPath();
    pts.forEach((q, i) => (i ? lg.lineTo(sx(q.x), sy(q.y) - lift(q)) : lg.moveTo(sx(q.x), sy(q.y) - lift(q))));
    lg.stroke();
    for (const q of pts) {
      lg.beginPath();
      lg.arc(sx(q.x), sy(q.y) - lift(q), 3.5, 0, Math.PI * 2);
      lg.fill();
    }
    lg.restore();
  };
  const routes = new Set<string>();
  for (const id of sim.sel[p].units) {
    const u = sim.units.find((v) => v.id === id);
    if (!u?.route || u.owner !== sim.lead[p]) continue;
    const key = u.route.map((q) => `${q.x.toFixed(1)},${q.y.toFixed(1)}`).join(";");
    if (routes.has(key)) continue;
    routes.add(key);
    trail(u.route, "rgba(160,230,255,.85)", u.onWall ? u.owner : -1);
  }
  const marking = sim.route?.[p];
  if (marking) {
    const first = sim.sel[p].units.map((id) => sim.units.find((v) => v.id === id)).find((v) => v);
    trail(first ? [{ x: first.x, y: first.y }, ...marking] : marking, "rgba(255,236,120,.95)", first?.onWall ? first.owner : -1);
  }

  for (const a of sim.arrows) {
    if (!canSee(sim, p, a.x, a.y)) continue;
    const ang = Math.atan2((a.ty - a.y) * dir, (a.tx - a.x) * dir);
    lg.save();
    lg.translate(sx(a.x), sy(a.y) - 6);
    lg.rotate(ang);
    if (a.ball) {
      disc(lg, 0, 0, 5, "#17130f");
      disc(lg, -6, 0, 3, "rgba(255,150,50,.75)");
    } else {
      box(lg, -8, -1.5, 13, 3, "#4a2c17");
      poly(lg, "#e8eef0", 4, -3.5, 11, 0, 4, 3.5);
    }
    lg.restore();
  }
  for (const q of sim.particles) if (canSee(sim, p, q.x, q.y)) box(lg, sx(q.x), sy(q.y), Math.max(q.size, 2 / k), Math.max(q.size, 2 / k), q.color);
  // gulls wheel over everything
  drawLife(lg, sim, p, x0, y0, x1, y1, at, dir, true);

  skyTint(lg, sim, p, x0, y0, x1, y1, corner, sx, sy, lw, lh);
  // fireflies over the meadows on warm nights
  const fk = fireflyK(sim);
  if (fk > 0.02) {
    const img = fireflySprite();
    lg.save();
    lg.globalCompositeOperation = "lighter";
    for (const f of fireflies(x0, y0, x1, y1, performance.now(), fk)) {
      if (!canSee(sim, p, f.x, f.y)) continue;
      lg.globalAlpha = f.glow * Math.min(1, fk * 1.4);
      lg.drawImage(img, sx(f.x) - 7, sy(f.y) - f.h * 32 - 7, 14, 14);
    }
    lg.restore();
  }
  // motes of light, falling petals and leaves, butterflies
  const leafy: LeafyTree[] = [];
  for (const n of sim.nodes)
    if (n.kind === "wood" && !n.farm && !n.sea && !n.meat && n.amount > 0 && n.x >= x0 - 1 && n.x <= x1 + 1 && n.y >= y0 - 1 && n.y <= y1 + 1 && treeKindOf(n) === "round" && canSee(sim, p, n.x + 0.5, n.y + 0.5))
      leafy.push({ x: n.x + 0.5, y: n.y + 0.3, bloom: blossoms(n) });
  const air = airLife(sim, x0, y0, x1, y1, leafy).filter((m) => canSee(sim, p, m.x, m.y));
  drawAir(lg, air, (x, y, h) => [sx(x), sy(y) - h * 32], 1);
  drawFog(lg, sim, p, x0, y0, x1, y1, sx(x0 - 1), sy(y0 - 1), dir, layer, sim.clock);
  vignette(lg, lw, lh);

  // health bars, numbers and building marks are drawn sharp, on the layer above
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (layer.marked) g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  layer.marked = false;
  const f = (g.canvas.width / lw) * k;
  g.setTransform(f, 0, 0, f, (ax + jx) * (g.canvas.width / lw), (ay + jy) * (g.canvas.height / lh));
  for (const draw of over) draw();
  if (over.length || sim.floaters.length || sim.place[p] || sim.bad[p] || overlayDirty.delete(p)) layer.marked = true;
  g.font = "bold 11px system-ui,sans-serif";
  g.textAlign = "center";
  for (const fl of sim.floaters) {
    if (!canSee(sim, p, fl.x, fl.y)) continue;
    g.strokeStyle = "rgba(20,16,10,.85)";
    g.lineWidth = 3;
    g.lineJoin = "round";
    g.strokeText(fl.text, sx(fl.x), sy(fl.y) - 16);
    g.fillStyle = fl.color;
    g.fillText(fl.text, sx(fl.x), sy(fl.y) - 16);
  }

  const mark = (tx: number, ty: number, w: number, h: number, fill: string, edge: string) => {
    const [x, y] = corner(tx, ty, w, h);
    box(g, x, y, w * 32, h * 32, fill);
    g.strokeStyle = edge;
    g.lineWidth = 2;
    g.strokeRect(x, y, w * 32, h * 32);
  };
  const anchor = sim.place[p] && sim.anchor[p];
  if (anchor) mark(anchor.x, anchor.y, 1, 1, "rgba(255,240,130,.28)", "#fff27a");
  const bad = sim.bad[p];
  if (bad) mark(bad.tx, bad.ty, bad.w, bad.h, "rgba(240,60,40,.4)", "#ff6a55");
  // the building about to be placed, where the mouse points
  for (const gh of ghostOf(sim, p)) mark(gh.tx, gh.ty, gh.w, gh.h, gh.ok ? "rgba(140,240,120,.3)" : "rgba(240,60,40,.32)", gh.ok ? "#a8ff8a" : "#ff6a55");
  // rain and snow fall over everything
  const s = sim.sky;
  if (((s.kind === "rain" || s.kind === "storm" || s.kind === "snow") && s.k > 0.02) || s.flash > 0.02) {
    const css = g.canvas.width / cssW;
    g.setTransform(css, 0, 0, css, 0, 0);
    drawWeather(g, sim, cssW, cssH, performance.now());
    layer.marked = true;
  }
}

/** Night, dawn and dusk, cloud and mist over the view; at night lit windows glow. */
function skyTint(g: G, sim: Sim, p: PlayerId, x0: number, y0: number, x1: number, y1: number, corner: (tx: number, ty: number, w: number, h: number) => readonly [number, number], sx: (x: number) => number, sy: (y: number) => number, lw: number, lh: number) {
  const L = dayLook(sim.clock);
  const day = L.day;
  const over = ({ clear: 0, cloudy: 0.45, rain: 0.68, storm: 0.85, snow: 0.55, fog: 0.4 } as Record<string, number>)[sim.sky.kind]! * sim.sky.k;
  const fog = sim.sky.kind === "fog" ? sim.sky.k : 0;
  const clear = 1 - over * 0.7;
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  const wash = (op: GlobalCompositeOperation, rgb: string, a: number) => {
    if (a <= 0.01) return;
    g.globalCompositeOperation = op;
    g.fillStyle = `rgba(${rgb},${Math.min(1, a).toFixed(3)})`;
    g.fillRect(0, 0, lw, lh);
  };
  // each moment of the day has its own light: the colour cast over everything, then a glow
  wash("multiply", "255,222,226", L.dawn * 0.45);
  wash("multiply", "255,226,176", L.golden * 0.5 * clear);
  wash("multiply", "255,170,140", L.sunset * 0.7 * clear);
  wash("overlay", "255,120,90", L.sunset * 0.12 * clear);
  wash("multiply", "160,146,214", L.blue * 0.72);
  // moonlight: colour fades toward a silvery blue
  wash("saturation", "128,128,128", L.night * 0.45);
  wash("multiply", "92,112,176", L.night * 0.85);
  // the low sun's warm light from the side it stands on (west in the afternoon, east in the morning)
  const glow = (L.golden * 0.55 + L.sunset * 0.7 + L.dawn * 0.4) * clear;
  if (glow > 0.02) {
    const west = L.t > 0.5 ? 0 : 1;
    const gx = west === 0 ? -lw * 0.1 : lw * 1.1;
    const grad = g.createRadialGradient(gx, -lh * 0.1, 0, gx, -lh * 0.1, Math.hypot(lw, lh) * 0.9);
    const col = L.dawn > L.golden + L.sunset ? "255,200,190" : L.sunset > L.golden ? "255,150,90" : "255,200,110";
    grad.addColorStop(0, `rgba(${col},${(glow * 0.42).toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${col},${(glow * 0.12).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    g.globalCompositeOperation = "screen";
    g.fillStyle = grad;
    g.fillRect(0, 0, lw, lh);
  }
  // the blue hour's violet hush lifts the shadows a little
  wash("screen", "60,50,110", L.blue * 0.18);
  g.globalCompositeOperation = "source-over";
  if (over > 0.02) {
    g.fillStyle = `rgba(70,78,96,${(over * 0.22).toFixed(3)})`;
    g.fillRect(0, 0, lw, lh);
  }
  if (fog > 0.02) {
    g.fillStyle = `rgba(220,226,232,${(fog * 0.3).toFixed(3)})`;
    g.fillRect(0, 0, lw, lh);
  }
  g.restore();
  // morning mist lying on the water in soft banks
  const mist = L.mist * (1 - over * 0.6);
  if (mist > 0.03) {
    const blob = mistSprite();
    g.save();
    for (let ty = y0 - 1; ty <= y1 + 1; ty++)
      for (let tx = x0 - 1; tx <= x1 + 1; tx++) {
        if (terrainAt(tx, ty) !== "water" || hash(tx, ty, 120) > 0.5) continue;
        const drift = sim.clock * 0.05;
        const a = mist * (0.5 + 0.5 * Math.sin(drift + hash(tx, ty, 121) * 6.3));
        g.globalAlpha = Math.min(1, a);
        const r = (1.3 + hash(tx, ty, 122)) * 32;
        g.drawImage(blob, sx(tx + 0.5 + Math.sin(drift * 0.7 + ty) * 0.4) - r, sy(ty + 0.5) - r * 0.5, r * 2, r);
      }
    g.restore();
  }
  const dark = Math.max((1 - day) * 0.55, L.blue * 0.3);
  // the shadows of fair-weather clouds drifting over the land
  const shade = day * (1 - over * 0.8) * (1 - fog);
  if (shade > 0.05) {
    const blob = cloudSprite();
    const wind = sim.clock * 0.16;
    const C = 13;
    g.save();
    g.globalAlpha = shade * 0.85;
    for (let cy = Math.floor((y0 - 8) / C); cy <= Math.floor((y1 + 8) / C); cy++)
      for (let cx = Math.floor((x0 - 8 - wind) / C); cx <= Math.floor((x1 + 8 - wind) / C); cx++) {
        if (hash(cx, cy, 90) > 0.5) continue;
        const bx = cx * C + hash(cx, cy, 91) * C + wind;
        const by = cy * C + hash(cx, cy, 92) * C + wind * 0.35;
        const n = 2 + Math.floor(hash(cx, cy, 93) * 3);
        for (let k = 0; k < n; k++) {
          const r = (2.2 + hash(cx, cy, 94 + k) * 2.4) * 32;
          const px = sx(bx + (hash(cx, cy, 100 + k) - 0.5) * 6);
          const py = sy(by + (hash(cx, cy, 110 + k) - 0.5) * 3);
          g.drawImage(blob, px - r, py - r * 0.7, r * 2, r * 1.4);
        }
      }
    g.restore();
  }
  // after dark, windows and doorways throw warm light round each building, and ships carry lanterns
  if (dark > 0.08) {
    g.save();
    g.globalCompositeOperation = "lighter";
    const pool = (cx: number, cy: number, r: number, a: number) => {
      const grad = g.createRadialGradient(cx, cy, 0, cx, cy, r);
      grad.addColorStop(0, `rgba(255,186,90,${a.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(255,160,70,${(a * 0.45).toFixed(3)})`);
      grad.addColorStop(1, "rgba(255,150,60,0)");
      g.fillStyle = grad;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    };
    for (const b of sim.buildings) {
      const s = BUILDINGS[b.kind];
      if (s.wall || b.kind === "farm" || b.progress < 1 || !(b.seen & (1 << sim.lead[p]))) continue;
      if (b.tx + s.w < x0 - 2 || b.tx > x1 + 2 || b.ty + s.h < y0 - 2 || b.ty > y1 + 2) continue;
      const [x, y] = corner(b.tx, b.ty, s.w, s.h);
      pool(x + s.w * 16, y + s.h * 18, Math.max(s.w, s.h) * 26 + 40, dark * 0.75);
    }
    for (const u of sim.units) {
      if (!UNITS[u.kind].naval || u.hp <= 0 || u.x < x0 - 2 || u.x > x1 + 2 || u.y < y0 - 2 || u.y > y1 + 2 || !canSee(sim, p, u.x, u.y)) continue;
      pool(sx(u.x), sy(u.y) - 8, 62, dark * 0.8);
      pool(sx(u.x), sy(u.y) - 14, 10, dark);
    }
    g.restore();
  }
}

/**
 * When the sun is low, buildings and trees throw long soft shadows across the land, away from it:
 * east in the evening, west in the morning.
 */
function longShadows(g: G, sim: Sim, p: PlayerId, x0: number, y0: number, x1: number, y1: number, at: (wx: number, wy: number) => readonly [number, number], dir: number) {
  const L = dayLook(sim.clock);
  const over = ({ clear: 0, cloudy: 0.45, rain: 0.68, storm: 0.85, snow: 0.55, fog: 0.4 } as Record<string, number>)[sim.sky.kind]! * sim.sky.k;
  const k = (L.golden + L.sunset * 0.85 + L.dawn * 0.6) * (1 - over * 0.9);
  if (k < 0.03) return;
  // which way they fall on screen (a turned view sees it the other way round)
  const side = (L.t > 0.5 ? 1 : -1) * dir;
  const len = 22 + 26 * L.low;
  g.save();
  g.fillStyle = `rgba(44,40,92,${(0.2 * k).toFixed(3)})`;
  const blob = (x: number, y: number, rx: number, ry: number) => {
    g.beginPath();
    g.ellipse(x + side * rx * 0.55, y, rx, ry, side * 0.06, 0, Math.PI * 2);
    g.fill();
  };
  for (const b of sim.buildings) {
    const s = BUILDINGS[b.kind];
    if (s.bridge || b.kind === "farm" || !(b.seen & (1 << sim.lead[p]))) continue;
    if (b.tx + s.w < x0 - 2 || b.tx > x1 + 2 || b.ty + s.h < y0 - 2 || b.ty > y1 + 2) continue;
    const [x, y] = at(b.tx + s.w / 2, b.ty + s.h * 0.78);
    const tall = s.wall ? 0.5 : 1;
    blob(x, y, (s.w * 14 + len * 1.3) * tall, s.h * 8);
  }
  for (const n of sim.nodes) {
    if (n.kind !== "wood" || n.amount <= 0 || n.farm || n.sea || n.meat) continue;
    if (n.x < x0 - 2 || n.x > x1 + 2 || n.y < y0 - 1 || n.y > y1 + 1) continue;
    if (!sim.explored[p][n.y * COLS + n.x]) continue;
    const [x, y] = at(n.x + 0.5, n.y + 0.85);
    blob(x, y, 8 + len * 0.8, 4.5);
  }
  g.restore();
}

let mistPic: HTMLCanvasElement | null = null;
/** a soft bank of white mist */
function mistSprite() {
  if (mistPic) return mistPic;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(250,246,250,.5)");
  grad.addColorStop(0.5, "rgba(246,242,248,.25)");
  grad.addColorStop(1, "rgba(240,238,246,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return (mistPic = c);
}

let cloudPic: HTMLCanvasElement | null = null;
/** a soft lavender-blue shadow, for a cloud passing over */
function cloudSprite() {
  if (cloudPic) return cloudPic;
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(46,52,104,.13)");
  grad.addColorStop(0.55, "rgba(46,52,104,.09)");
  grad.addColorStop(1, "rgba(46,52,104,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return (cloudPic = c);
}

let vignetteFor = "";
let vignetteFill: CanvasGradient | null = null;
/** the edges of the view gently darkened, to draw the eye in */
function vignette(g: G, w: number, h: number) {
  const key = `${w},${h}`;
  if (key !== vignetteFor || !vignetteFill) {
    vignetteFor = key;
    const r = Math.hypot(w, h) / 2;
    vignetteFill = g.createRadialGradient(w / 2, h / 2, r * 0.55, w / 2, h / 2, r);
    vignetteFill.addColorStop(0, "rgba(34,28,64,0)");
    vignetteFill.addColorStop(1, "rgba(34,28,64,.2)");
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = vignetteFill;
  g.fillRect(0, 0, w, h);
  g.restore();
}

/** What is kept between frames for one player's view: a copy of its ground, and the fog. */
type Layer = { ground: HTMLCanvasElement; groundKey: string; lastView: string; tiny: HTMLCanvasElement; img: ImageData | null; cloud: HTMLCanvasElement; cloudImg: ImageData | null; marked: boolean };
const layers = new Map<number, Layer>();
/** seats whose overlay had something drawn on it from outside (a dragged box): clear it next time */
const overlayDirty = new Set<number>();
export const markOverlay = (p: number) => overlayDirty.add(p);
function layerFor(p: number, w: number, h: number): Layer {
  let l = layers.get(p);
  if (!l) {
    const c = () => document.createElement("canvas");
    l = { ground: c(), groundKey: "", lastView: "", tiny: c(), img: null, cloud: c(), cloudImg: null, marked: true };
    layers.set(p, l);
  }
  if (l.ground.width !== w || l.ground.height !== h) {
    l.ground.width = w;
    l.ground.height = h;
    l.groundKey = "";
    l.marked = true;
  }
  return l;
}

/**
 * Fog of war with soft edges, one pixel per tile smoothly stretched over the view: what was seen once
 * sits under a soft blue dusk, its colour faded; the unknown lies under drifting lavender cloud.
 */
function drawFog(g: G, sim: Sim, p: PlayerId, x0: number, y0: number, x1: number, y1: number, left: number, top: number, dir: number, l: Layer, clock: number) {
  const w = x1 - x0 + 3;
  const h = y1 - y0 + 3;
  if (l.tiny.width !== w || l.tiny.height !== h) {
    l.tiny.width = l.cloud.width = w;
    l.tiny.height = l.cloud.height = h;
    l.img = l.cloudImg = null;
  }
  const fg = l.tiny.getContext("2d")!;
  const cg = l.cloud.getContext("2d")!;
  const img = (l.img ??= fg.createImageData(w, h));
  const cimg = (l.cloudImg ??= cg.createImageData(w, h));
  const px = img.data;
  const cp = cimg.data;
  const seen = sim.visible[p];
  const known = sim.explored[p];
  /** 0 seen now, 1 seen once, 2 never seen */
  const fogAt = (tx: number, ty: number) => {
    if (tx < 0 || ty < 0 || tx >= COLS || ty >= ROWS) return 2;
    const k = ty * COLS + tx;
    return seen[k] ? 0 : known[k] ? 1 : 2;
  };
  let bx0 = w;
  let by0 = h;
  let bx1 = -1;
  let by1 = -1;
  let clouds = false;
  const drift = clock * 0.05;
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const tx = x0 - 1 + i;
      const ty = y0 - 1 + j;
      // half its own, half its neighbours': rounder, softer edges
      let dusk = 0;
      let cloud = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const f = fogAt(tx + dx, ty + dy);
          if (f) dusk++;
          if (f === 2) cloud++;
        }
      const f0 = fogAt(tx, ty);
      const a = ((f0 ? 1 : 0) * 0.5 + (dusk / 9) * 0.5) * 255;
      const ca = ((f0 === 2 ? 1 : 0) * 0.5 + (cloud / 9) * 0.5) * 0.95 * 255;
      if (a) {
        if (i < bx0) bx0 = i;
        if (i > bx1) bx1 = i;
        if (j < by0) by0 = j;
        if (j > by1) by1 = j;
      }
      const o = (j * w + i) * 4;
      px[o] = 152;
      px[o + 1] = 160;
      px[o + 2] = 190;
      px[o + 3] = a;
      if (ca) clouds = true;
      // the cloud is lighter and darker in slow drifting billows
      const v = Math.sin(tx * 0.55 + drift + Math.sin(ty * 0.4 - drift * 0.7) * 1.6) * 0.5 + Math.sin(ty * 0.7 - drift * 1.3 + tx * 0.2) * 0.5;
      const k = 0.5 + v * 0.5;
      cp[o] = 64 + 24 * k;
      cp[o + 1] = 68 + 22 * k;
      cp[o + 2] = 90 + 24 * k;
      cp[o + 3] = ca;
    }
  if (bx1 < 0) return;
  // one clear pixel round the fogged part, so the soft edge fades out properly
  bx0 = Math.max(0, bx0 - 1);
  by0 = Math.max(0, by0 - 1);
  bx1 = Math.min(w - 1, bx1 + 1);
  by1 = Math.min(h - 1, by1 + 1);
  fg.putImageData(img, 0, 0);
  g.save();
  g.translate(left, top);
  g.scale(32 * dir, 32 * dir);
  g.imageSmoothingEnabled = true;
  const put = (c: HTMLCanvasElement) => g.drawImage(c, bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1, bx0, by0, bx1 - bx0 + 1, by1 - by0 + 1);
  // faded half way to grey, then dimmed under a blue dusk
  g.globalCompositeOperation = "saturation";
  g.globalAlpha = 0.5;
  put(l.tiny);
  g.globalCompositeOperation = "multiply";
  g.globalAlpha = 1;
  put(l.tiny);
  g.globalCompositeOperation = "source-over";
  if (clouds) {
    cg.putImageData(cimg, 0, 0);
    put(l.cloud);
  }
  g.restore();
}

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const MINI: Record<Terrain, number[]> = { water: rgb("#2c6f9e"), dirt: rgb("#a8864f"), grass: rgb("#5c8338"), hill: rgb("#86a04c"), mountain: rgb("#8f8a84"), gorge: rgb("#3a2e26"), marsh: rgb("#5f8a62"), swamp: rgb("#3f5a40"), ford: rgb("#62aab8"), rock: rgb("#a0957e"), lava: rgb("#e0521e"), ice: rgb("#d6ecf4") };
const MINI_NODE = { wood: rgb("#1d4a22"), food: rgb("#d0365a"), gold: rgb("#ffd23f"), stone: rgb("#d5d9d4") } as const;
const MINI_FISH = rgb("#f4c9a8");
const DARK = rgb("#161b13");

let ground = new Uint8ClampedArray(0);
let groundFor: unknown = null;

/** One pixel per tile, turned the same way as the player's own view. */
export function renderMini(g: G, sim: Sim, p: PlayerId, flipped = sim.flip[p], area?: [number, number][]) {
  const img = g.createImageData(COLS, ROWS);
  const px = img.data;
  if (groundFor !== GRID || ground.length !== px.length) {
    groundFor = GRID;
    ground = new Uint8ClampedArray(px.length);
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) ground.set([...MINI[terrainAt(x, y)], 255], (y * COLS + x) * 4);
  }
  const put = (x: number, y: number, c: readonly number[]) => {
    if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
    const i = ((flipped ? (ROWS - 1 - y) * COLS + COLS - 1 - x : y * COLS + x)) * 4;
    px[i] = c[0]!;
    px[i + 1] = c[1]!;
    px[i + 2] = c[2]!;
    px[i + 3] = 255;
  };
  const seen = sim.explored[p];
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      if (seen[i]) put(x, y, [ground[i * 4]!, ground[i * 4 + 1]!, ground[i * 4 + 2]!]);
      else put(x, y, DARK);
    }
  for (const n of sim.nodes) if ((n.seam || (!n.farm && n.amount > 0)) && seen[n.y * COLS + n.x]) put(n.x, n.y, n.sea ? MINI_FISH : MINI_NODE[n.kind]);
  const team = TEAM.map((t) => ({ main: rgb(t.main), light: rgb(t.light) }));
  // on very big maps, dots are drawn larger so they can still be seen
  const dot = Math.max(2, Math.round(COLS / 48));
  for (const b of sim.buildings) {
    if (!(b.seen & (1 << sim.lead[p]))) continue;
    const s = BUILDINGS[b.kind];
    for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) put(b.tx + x, b.ty + y, s.wall ? team[b.owner]!.light : team[b.owner]!.main);
  }
  for (const u of sim.units) {
    if (u.owner !== sim.lead[p] && !canSee(sim, p, u.x, u.y)) continue;
    const c = u.owner === sim.lead[p] ? [255, 255, 255] : team[u.owner]!.main;
    for (let y = 0; y < dot; y++) for (let x = 0; x < dot; x++) put(Math.round(u.x - dot / 2) + x, Math.round(u.y - dot / 2) + y, c);
  }
  g.putImageData(img, 0, 0);
  const v = sim.view[p];
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (flipped) g.setTransform(-1, 0, 0, -1, COLS, ROWS);
  g.strokeStyle = "#fff27a";
  g.lineWidth = Math.max(1, COLS / 100);
  if (area) {
    // what a tilted 3D view sees: wider at the far edge
    g.beginPath();
    area.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
  } else g.strokeRect(sim.cam[p].x - v.w / 64, sim.cam[p].y - v.h / 64, v.w / 32, v.h / 32);
  g.setTransform(1, 0, 0, 1, 0, 0);
}
