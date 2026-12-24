/**
 * The realm's loading screen: a carter driving a loaded cart along a country road while the world is built.
 *
 * Like the islands' rower (farm/loader.ts) it is its own small script ahead of the app, and every part is a pixel-art
 * canvas drawn once and moved only by CSS transform keyframes, which keep running while the build holds the page.
 * One walking speed drives it all: a hoof on the ground goes back as fast as the road does, and the wheels turn to match.
 */
import { type Rect, aim, baseCss, part, px, unwrap, words } from "../farm/loader-kit";

const W = 84, H = 46, GROUND = 40;           // the stage, in art pixels; the row the hooves and wheels stand on
const STEP = 1.1, STAND = 0.62, STRIDE = 8;  // seconds per stride, the share of it a hoof is down, how far it goes back meanwhile
const SPEED = STRIDE / (STAND * STEP);       // art pixels per second along the road
const WHEEL: [number, number] = [22, 32], R = 8;
const HIP: [number, number] = [35, 22];      // where the carter sits
const LEG = 6.3, LEG_TOP = 28;               // a horse's leg bone, and the height of its hips and shoulders

const C = {
  coat: "#8a5433", back: "#6b3f26", belly: "#9c6a45", leg: "#4a2e20", legFar: "#38231a", mane: "#2b211d", muzzle: "#4f3527", blaze: "#efe6d4",
  leather: "#3f2a1d", brass: "#d9a83f", rein: "#4a3022",
  oak: "#5a4030", oakL: "#6b4d38", plank: "#9a7550", plankB: "#8a6745", iron: "#2b2a29", spokeFar: "#46342a",
  hay: "#d9b85f", hayL: "#ecd283", hayD: "#b39355", sack: "#cdb68c", sackD: "#ab946b", barrel: "#7d5636", barrelL: "#95693f",
  skin: "#e2a77f", skinD: "#c98a64", beard: "#6b4224", eye: "#1d1712", tunic: "#54713a", tunicD: "#435c2e", hood: "#8f2f2b", hoodD: "#742421", hose: "#6a5a48", hoseD: "#54473a", boot: "#3b2a20",
};

// ── the cart and its load ──
const body: Rect[] = [
  [36, 27, 23, 1, C.oak],                                                              // the shaft
  [8, 26, 31, 2, C.oak], [8, 21, 30, 5, C.plank], [8, 23, 30, 1, C.plankB],            // the bed and its boards
  [7, 20, 32, 1, C.oakL], [8, 19, 1, 8, C.oak], [18, 20, 1, 7, C.oak], [28, 20, 1, 7, C.oak], [37, 20, 1, 7, C.oak],
  [21, 28, 2, 4, C.oak],                                                               // down to the axle
  [31, 19, 7, 1, C.oakL],                                                              // the driver's board
];
const load: Rect[] = [
  [9, 14, 12, 7, C.hay], [10, 12, 10, 2, C.hay], [12, 11, 6, 1, C.hayL], [10, 13, 4, 1, C.hayL], [15, 14, 5, 1, C.hayL], [9, 16, 3, 1, C.hayD], [14, 17, 5, 1, C.hayD], [8, 18, 4, 1, C.hayL], [11, 10, 1, 1, C.hay], [18, 11, 2, 1, C.hayD],
  [21, 12, 7, 9, C.barrel], [22, 12, 2, 9, C.barrelL], [21, 14, 7, 1, C.iron], [21, 18, 7, 1, C.iron],
  [28, 16, 4, 5, C.sack], [29, 15, 2, 1, C.sackD], [28, 19, 4, 1, C.sackD],
];
/** a spoked wheel about its hub, in half art pixels so that it stays round as it turns */
const wheel = (rim: string, spoke: string, tyre: string): Rect[] => {
  const out: Rect[] = [], S = 0.5;
  for (let y = -R; y < R; y += S) for (let x = -R; x < R; x += S) {
    const cx = x + S / 2, cy = y + S / 2, d = Math.hypot(cx, cy), a = Math.atan2(cy, cx), step = Math.PI / 4;
    if (d > R) continue;
    const off = d * Math.abs(Math.sin(a - Math.round(a / step) * step)); // how far from the middle of the nearest of eight spokes
    const on = d > R - 0.9 ? tyre : d > R - 2.2 ? rim : d < 0.8 ? tyre : d < 1.8 ? rim : off < 0.45 ? spoke : null;
    if (on) out.push([x, y, S, S, on]);
  }
  return out;
};

// ── the carter, facing the road ahead; drawn about his seat ──
const man: Rect[] = [
  [-3, -8, 6, 8, C.tunic], [-3, -8, 1, 8, C.tunicD], [-3, -2, 6, 1, C.boot], [1, -2, 1, 1, C.brass],
  [-2, -14, 6, 5, C.skin], [4, -12, 1, 2, C.skin], [2, -12, 1, 1, C.eye], [2, -13, 2, 1, C.beard],
  [0, -10, 5, 2, C.beard], [2, -8, 2, 1, C.beard], [0, -11, 1, 1, C.beard],
  // the hood, down over the shoulders, with its point hanging behind
  [-3, -16, 6, 2, C.hood], [-4, -15, 3, 7, C.hood], [-1, -14, 1, 2, C.hood], [-4, -9, 4, 2, C.hood], [-3, -7, 4, 1, C.hoodD], [-6, -14, 2, 2, C.hoodD], [-7, -13, 1, 3, C.hoodD],
];
const manLegs: Rect[] = [[-3, -3, 6, 3, C.hose], [2, -2, 3, 2, C.hose], [3, 0, 2, 3, C.hoseD], [3, 3, 4, 2, C.boot]];
const arm: Rect[] = [[-1, -1, 2, 5, C.tunicD], [0, 3, 5, 2, C.tunicD], [5, 3, 2, 2, C.skinD]];

// ── the horse ──
const trunk: Rect[] = [
  [48, 20, 17, 8, C.coat], [47, 21, 1, 6, C.coat], [65, 20, 2, 7, C.coat], [48, 19, 6, 1, C.coat], [49, 19, 13, 1, C.back], [50, 28, 13, 1, C.belly], [49, 27, 15, 1, C.belly],
  [54, 19, 4, 2, C.leather], [55, 18, 2, 1, C.brass], [55, 21, 1, 8, C.leather],       // the saddle pad and girth
  [47, 23, 16, 1, C.leather],                                                          // the trace
];
const HEAD: [number, number] = [65, 23];                                               // where the neck joins, drawn about it
const neck: Rect[] = [
  [-3, -4, 5, 7, C.coat], [-2, -7, 6, 4, C.coat], [0, -10, 5, 4, C.coat], [1, -12, 5, 3, C.coat],
  [3, -13, 4, 6, C.coat], [7, -12, 3, 5, C.coat], [9, -11, 2, 4, C.muzzle], [7, -12, 3, 1, C.blaze],
  [3, -15, 1, 2, C.back], [5, -14, 1, 1, C.back], [6, -12, 1, 1, C.eye],
  [1, -13, 2, 2, C.mane], [0, -12, 1, 3, C.mane], [-1, -10, 1, 3, C.mane], [-2, -8, 1, 3, C.mane], [-3, -6, 1, 3, C.mane],
  [8, -11, 1, 4, C.leather], [3, -9, 5, 1, C.leather], [8, -8, 1, 1, C.brass],        // the bridle
  [-2, -4, 2, 8, C.leather], [-1, -5, 2, 2, C.leather], [-1, -5, 1, 1, C.brass],       // the collar
];
const tail: Rect[] = [[-1, 0, 2, 3, C.mane], [-2, 2, 2, 7, C.mane], [-1, 8, 1, 2, C.mane]];
const upper = (far: boolean): Rect[] => [[-1.6, -1.5, 3.2, 4, far ? C.back : C.coat], [-1.2, 2, 2.4, LEG - 1.6, far ? C.legFar : C.leg]];
const lower = (far: boolean): Rect[] => [[-0.9, 0, 1.8, LEG - 1, far ? C.legFar : C.leg], [-1.3, LEG - 2.6, 2.6, 1.4, far ? C.legFar : C.mane], [-1.2, LEG - 1.2, 2.8, 1.2, C.iron]];

/** keyframes for one leg's two bones: `bend` is the way its middle joint points (1 ahead, a knee; -1 behind, a hock) */
const walk = (name: string, bend: 1 | -1) => {
  const N = 32, a: string[] = [], b: string[] = [];
  let u0: number | undefined, f0: number | undefined;
  for (let i = 0; i <= N; i++) {
    const p = (i % N) / N, k = (p - STAND) / (1 - STAND);
    // down: straight back with the road; up: forward again in an arc
    const x = p < STAND ? STRIDE * (0.5 - p / STAND) : STRIDE * (k * k * (3 - 2 * k) - 0.5);
    const y = GROUND - LEG_TOP - (p < STAND ? 0 : 2.6 * Math.sin(Math.PI * k));
    const d = Math.min(Math.hypot(x, y), 2 * LEG - 0.02), way = Math.atan2(y, x) - bend * Math.acos(d / (2 * LEG));
    const ex = Math.cos(way) * LEG, ey = Math.sin(way) * LEG;
    const ua = unwrap(aim(ex, ey), u0), fa = unwrap(aim(x - ex, y - ey), f0); u0 = ua; f0 = fa;
    const at = `${((i / N) * 100).toFixed(2)}%`;
    a.push(`${at}{transform:rotate(${ua.toFixed(2)}deg)}`); b.push(`${at}{transform:rotate(${(fa - ua).toFixed(2)}deg)}`);
  }
  return `@keyframes ${name}-a{${a.join("")}}\n@keyframes ${name}-b{${b.join("")}}`;
};
/** a leg at `x`, `phase` of a stride ahead of the first */
const leg = (x: number, kind: "fore" | "hind", phase: number, far: boolean) => {
  const top = part([x, LEG_TOP], upper(far), `cr-${kind}-a`), low = part([0, LEG], lower(far), `cr-${kind}-b`);
  for (const el of [top, low]) el.style.animationDelay = `calc(var(--slow)*${(-phase * STEP).toFixed(3)}s)`;
  top.appendChild(low);
  return top;
};

// ── the country going by ──
/** a strip wider than the screen that repeats every `wave` art pixels, scrolled by one repeat per loop at `speed` times the road's */
const strip = (wave: number, tall: number, speed: number, rects: Rect[]) => {
  const w = wave * px, n = Math.ceil(innerWidth / w) + 1;
  const cv = document.createElement("canvas"); cv.width = w * n; cv.height = tall * px; cv.className = "cr-strip";
  const c = cv.getContext("2d")!;
  // (one repeat early as well, for whatever hangs over a repeat's edge)
  for (let i = -1; i < n; i++) for (const [x, y, rw, rh, col] of rects) { c.fillStyle = col; c.fillRect((i * wave + x) * px, y * px, rw * px, rh * px); }
  cv.style.setProperty("--wave", `${-w}px`);
  cv.style.animationDuration = `calc(var(--slow)*${(wave / (SPEED * speed)).toFixed(2)}s)`;
  return cv;
};
/** a hill of stacked rows, `w` wide at its foot */
const hill = (x: number, foot: number, w: number, h: number, col: string): Rect[] =>
  Array.from({ length: h }, (_, i): Rect => { const half = Math.round((w / 2) * Math.sqrt(1 - (i / h) ** 2)); return [x - half, foot - i - 1, half * 2, 1, col]; });
const STONE = "#8fa3ab", STONE_D = "#7d929b";
const castle = (x: number, y: number): Rect[] => [
  [x, y - 7, 22, 7, STONE], ...[0, 4, 8, 12, 16, 20].map((i): Rect => [x + i, y - 8, 2, 1, STONE]),
  ...[-2, 19].flatMap((i): Rect[] => [[x + i, y - 11, 5, 11, STONE_D], [x + i, y - 12, 1, 1, STONE_D], [x + i + 2, y - 12, 1, 1, STONE_D], [x + i + 4, y - 12, 1, 1, STONE_D]]),
  [x + 7, y - 15, 8, 15, STONE], [x + 7, y - 16, 2, 1, STONE], [x + 10, y - 16, 2, 1, STONE], [x + 13, y - 16, 2, 1, STONE], [x + 10, y - 12, 1, 2, "#5f747d"],
  [x + 11, y - 21, 1, 5, STONE_D], [x + 12, y - 21, 4, 2, "#a8443c"], [x + 9, y - 3, 4, 3, "#5f747d"],
];
const FAR = 34, MID = 26; // how tall the two strips are
const far: Rect[] = [
  ...hill(30, FAR, 84, 11, "#9dbfae"), ...castle(43, FAR - 9), ...hill(100, FAR, 96, 14, "#9dbfae"), ...hill(150, FAR, 70, 8, "#8fb59d"), ...hill(72, FAR, 60, 6, "#8fb59d"),
];
const round = (x: number, h: number): Rect[] => [[x - 1, MID - h, 2, h, "#5b4531"], [x - 5, MID - h - 6, 10, 8, "#5d8a48"], [x - 4, MID - h - 8, 8, 2, "#6c9a53"], [x - 6, MID - h - 4, 12, 4, "#5d8a48"], [x - 4, MID - h - 7, 4, 2, "#7dab60"], [x, MID - h, 5, 2, "#4d763d"]];
const pine = (x: number, h: number): Rect[] => [[x - 1, MID - 3, 2, 3, "#5b4531"], ...Array.from({ length: h }, (_, i): Rect => { const w = 1 + ((i % 4) + Math.floor(i / 4) * 1.5 | 0); return [x - w, MID - 3 - h + i, w * 2, 1, i % 4 === 3 ? "#3c6440" : "#4a774b"]; })];
const mid: Rect[] = [
  ...hill(20, MID, 50, 3, "#7fae5c"), ...hill(75, MID, 70, 4, "#7fae5c"),
  ...round(12, 8), ...pine(30, 14), ...pine(37, 10), ...round(66, 6), ...pine(92, 16), ...round(103, 9),
  // a rail fence between the trees
  [42, MID - 4, 18, 1, "#8a6745"], [42, MID - 2, 18, 1, "#8a6745"], ...[43, 49, 55].map((x): Rect => [x, MID - 5, 1, 5, "#6b4d38"]),
];
const road: Rect[] = [
  [0, 0, 48, 1, "#6f9c4c"], [3, 0, 4, 1, "#88b55f"], [21, 0, 6, 1, "#88b55f"], [38, 0, 3, 1, "#5f8b41"],
  [0, 1, 48, 9, "#b89468"], [0, 1, 48, 1, "#c9a87b"], [0, 4, 48, 1, "#a27f56"], [0, 8, 48, 1, "#a27f56"],
  [6, 4, 7, 1, "#8f6e49"], [30, 4, 9, 1, "#8f6e49"], [16, 8, 8, 1, "#8f6e49"], [40, 8, 5, 1, "#8f6e49"],
  [10, 2, 2, 1, "#d9c4a0"], [27, 6, 3, 1, "#d9c4a0"], [44, 5, 2, 1, "#d9c4a0"], [18, 6, 1, 1, "#8d8577"], [35, 2, 1, 1, "#8d8577"],
];
const verge: Rect[] = [
  [0, 3, 40, 3, "#5d8a42"], ...[1, 6, 12, 14, 21, 27, 29, 35].map((x, i): Rect => [x, 1 + (i % 3 ? 1 : 0), 1, 3, "#6f9f4e"]), ...[3, 13, 22, 34].map((x): Rect => [x, 2, 2, 1, "#5d8a42"]),
  [9, 1, 1, 1, "#e8d36b"], [9, 2, 1, 2, "#6f9f4e"], [24, 1, 1, 1, "#f4efe2"], [24, 2, 1, 2, "#6f9f4e"], [31, 1, 1, 1, "#d4695a"], [31, 2, 1, 2, "#6f9f4e"],
];

const css = `${baseCss}
#loader{--slow:1}
#loader .cr-ground{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#5d8a42,#3f6a33 55%,#2f5229)}
#loader .cr-stage{position:absolute;left:50%;width:${W * px}px;height:${H * px}px;margin-left:${(-W * px) / 2}px}
#loader .cr-strip{position:absolute;left:0;will-change:transform;animation:cr-scroll 1s linear infinite}
#loader .cr-wheel{animation:cr-turn calc(var(--slow)*${((2 * Math.PI * R) / SPEED).toFixed(2)}s) linear infinite}
#loader .cr-cart{animation:cr-jolt calc(var(--slow)*${STEP}s) ease-in-out infinite}
#loader .cr-man{animation:cr-sway calc(var(--slow)*${STEP}s) ease-in-out infinite}
#loader .cr-trunk{animation:cr-step calc(var(--slow)*${STEP / 2}s) ease-in-out infinite}
#loader .cr-neck{animation:cr-nod calc(var(--slow)*${STEP / 2}s) ease-in-out infinite}
#loader .cr-tail{animation:cr-swish calc(var(--slow)*${STEP * 2}s) ease-in-out infinite}
${(["fore", "hind"] as const).flatMap((k) => ["a", "b"].map((b) => `#loader .cr-${k}-${b}{animation:cr-${k}-${b} calc(var(--slow)*${STEP}s) linear infinite}`)).join("\n")}
@keyframes cr-scroll{from{transform:translateX(0)}to{transform:translateX(var(--wave))}}
@keyframes cr-turn{to{transform:rotate(360deg)}}
@keyframes cr-jolt{0%,100%{transform:rotate(-.5deg)}30%{transform:rotate(.5deg)}45%{transform:rotate(-.1deg)}60%{transform:rotate(.4deg)}}
@keyframes cr-sway{0%,100%{transform:rotate(-1.5deg)}50%{transform:rotate(2deg)}}
@keyframes cr-step{0%,100%{transform:translateY(0)}50%{transform:translateY(${-0.5 * px}px)}}
@keyframes cr-nod{0%,100%{transform:rotate(-1deg)}50%{transform:rotate(2.5deg)}}
@keyframes cr-swish{0%,100%{transform:rotate(3deg)}40%{transform:rotate(14deg)}70%{transform:rotate(6deg)}}
${walk("cr-fore", 1)}
${walk("cr-hind", -1)}
@media (prefers-reduced-motion:reduce){#loader{--slow:3}}
`;

function make() {
  const root = document.getElementById("loader");
  if (!root) return;
  const style = document.createElement("style"); style.textContent = css; document.head.appendChild(style);
  // a little above the middle; on a phone held sideways, as high as keeps the carter's hood in sight
  const top = Math.max(-4 * px, Math.round(innerHeight * 0.5 - (GROUND + 5) * px)), at = (y: number) => `${top + y * px}px`;
  const ground = document.createElement("div"); ground.className = "cr-ground"; ground.style.top = at(GROUND - 4);
  const hills = strip(170, FAR, 0.06, far), trees = strip(112, MID, 0.35, mid), way = strip(48, 10, 1, road), grass = strip(40, 6, 1.4, verge);
  hills.style.top = at(GROUND - 4 - FAR); trees.style.top = at(GROUND - 4 - MID); way.style.top = at(GROUND - 4); grass.style.top = at(GROUND + 3);
  const stage = document.createElement("div"); stage.className = "cr-stage"; stage.style.top = `${top}px`;
  const cart = part(WHEEL, [], "cr-cart"), on = (el: HTMLElement) => { const f = part([-WHEEL[0], -WHEEL[1]], []); f.appendChild(el); return f; }; // (it jolts about its axle)
  const carter = part(HIP, man, "cr-man"), reach = part(HIP, [], "cr-man"); reach.appendChild(part([-1, -6], arm));
  cart.append(on(part([0, 0], load)), on(carter), on(part([0, 0], body)), on(part(HIP, manLegs)), on(reach));
  // the reins, slack from the carter's hand to the bit
  const reins: Rect[] = Array.from({ length: 33 }, (_, i): Rect => { const k = i / 32; return [41 + i, 19.5 + (15 - 19.5) * k + 5 * Math.sin(Math.PI * k) * (1 - k * 0.5), 1, 0.7, C.rein]; });
  const trunkEl = part([0, 0], trunk, "cr-trunk");
  trunkEl.append(part([48, 21], tail, "cr-tail"), part(HEAD, neck, "cr-neck"));
  // a walk's four beats: each hind foot, then the fore foot on its side
  stage.append(part([WHEEL[0] + 2, WHEEL[1] - 1], wheel(C.spokeFar, C.spokeFar, C.iron), "cr-wheel"), leg(52, "hind", 0.5, true), leg(64, "fore", 0.25, true), leg(50, "hind", 0, false), leg(62, "fore", 0.75, false),
    trunkEl, cart, part([0, 0], reins), part(WHEEL, wheel(C.oakL, C.plank, C.iron), "cr-wheel"));
  root.append(hills, trees, ground, way, stage, grass);
  // the name goes over the carter's hood, or under the text where there is no sky to spare
  words(root, "Setting out", top, top + (H + 4) * px, top + 4 * px);
  root.style.display = "block";
}
make();
export {};
