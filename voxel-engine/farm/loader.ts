/**
 * The loading screen: the old fisherman rowing his little boat over a scrolling sea while the world is built.
 *
 * This runs as its own small script before the app's bundle, so it shows straight away. Building a world blocks
 * the page's main thread for a few seconds, so nothing here is drawn per frame: every part (boat, body, arms,
 * oars, waves) is a pixel-art canvas drawn once, and all the movement is CSS transform keyframes. Browsers run
 * those on the compositor, so the man keeps rowing while the world is built. The arm keyframes come from a small
 * two-bone reach worked out here once, so the hands stay on the oar handles through the whole stroke.
 *
 * The parts, the words and the colours of the sky are farm/loader-kit.ts, shared with the realm's cart (medieval/loader.ts).
 * The app shows it with `loading(text)` and takes it away with `loaded()` (farm/loading.ts).
 */

import { type Rect, aim, baseCss, part, px, unwrap, words } from "./loader-kit";

const PERIOD = 2.6; // seconds per stroke
const W = 84, H = 46, WATER = 31; // the stage, in art pixels; the sea's surface row

const C = {
  skin: "#e2a77f", skinD: "#c98a64", beard: "#6b4224", stache: "#43271a", hat: "#7a5a3c", hatBand: "#5e4430", hatTop: "#8d6a48",
  navy: "#2c4a8a", white: "#f2eee4", scarf: "#c2301f", trousers: "#ab5938", trousersD: "#8f4a2e", hair: "#9a958c", eye: "#1d1712",
  hull: "#2f6fa6", hullD: "#245887", stripe: "#f2eee4", rim: "#6b4226", rimL: "#8a5a35", inside: "#5a3a22", seat: "#9b6b40",
  oar: "#d8b578", oarD: "#b8945a", blade: "#c9a062", bladeD: "#a47d47",
};

// ── the parts, each drawn about its pivot (0,0); a part's own shape is a list of rectangles ──
const HIP: [number, number] = [46, 27.5];   // where the man sits, on the boat
const OARLOCK: [number, number] = [40.5, 26.5];
const SHOULDER: [number, number] = [-1, -8]; // on the torso, from the hip
const UPPER = 4.4, FORE = 4.6, GRIP = 7.5;   // arm lengths, and the oar handle's distance from the oarlock
const UP_REACH = 0.6, LIFT = 2;              // the oar out of the water: how much of its height shows, and how far it rises

const torso: Rect[] = [
  // body: navy and white stripes, the red neckerchief
  ...[0, 1, 2, 3, 4, 5, 6, 7].map((i): Rect => [-3, -8 + i, 6, 1, i % 2 ? C.white : C.navy]),
  [-3, -9, 6, 1, C.scarf], [-3, -8, 2, 2, C.scarf],
  // the burly back
  [3, -8, 1, 6, C.navy],
  // neck and head (facing left)
  [-1, -10, 3, 1, C.skinD],
  [-3, -16, 6, 6, C.skin], [-4, -14, 1, 2, C.skin], [-5, -13, 1, 1, C.skinD], // brow, nose
  [2, -15, 1, 4, C.hair], [1, -13, 1, 2, C.skinD], // back of the head, ear
  [-3, -14, 1, 1, C.eye], [-3, -15, 2, 1, C.beard],      // eye and brow
  // the big brown beard, over the chin and down the chest
  [-4, -12, 5, 3, C.beard], [-3, -9, 4, 2, C.beard], [-2, -7, 2, 1, C.beard], [0, -13, 1, 1, C.beard],
  // the curly moustache
  [-5, -12, 3, 1, C.stache], [-6, -13, 1, 1, C.stache], [-6, -12, 1, 1, C.stache], [-1, -12, 1, 1, C.stache],
  // the hat
  [-5, -17, 9, 1, C.hat], [-3, -18, 6, 1, C.hatBand], [-3, -20, 6, 2, C.hat], [-2, -21, 4, 1, C.hatTop],
];
const legs: Rect[] = [
  [-3, -3, 4, 3, C.trousers], [-6, -4, 3, 3, C.trousers], [-8, -5, 3, 3, C.trousers], // the thigh, up to the knee
  [-9, -3, 2, 6, C.trousersD], [-11, 3, 3, 1, C.rim],                                // the shin and the sandal
];
const upperArm: Rect[] = [[-1, 0, 2, 2.6, C.navy], [-1, 1, 2, 0.8, C.white], [-0.9, 2.6, 1.8, UPPER - 2.6, C.skin]];
const foreArm: Rect[] = [[-0.9, 0, 1.8, FORE, C.skin], [-1.1, FORE - 1, 2.2, 2, C.skinD]];
const oarRects = (light: boolean): Rect[] => [
  [-0.5, -GRIP - 1, 1, GRIP + 6, light ? C.oar : C.oarD],
  [-1.2, 5, 2.4, 5, light ? C.blade : C.bladeD], [-0.9, 10, 1.8, 0.6, light ? C.blade : C.bladeD],
  [-0.7, -GRIP - 1.5, 1.4, 2, light ? C.oarD : C.bladeD], // the grip
];
const hull: Rect[] = [
  [16, 26, 51, 1, C.rimL], [17, 27, 49, 1, C.rim],
  [17, 28, 49, 2, C.hull], [18, 30, 47, 1, C.stripe], [19, 31, 45, 1, C.hull], [21, 32, 41, 1, C.hullD], [24, 33, 35, 1, C.hullD],
  [14, 25, 3, 2, C.rimL], [65, 24, 3, 3, C.rimL], // the raised stem and stern
];
const inside: Rect[] = [[18, 24.5, 47, 1.5, C.inside], [57, 23.5, 4, 1, C.seat], [24, 23.5, 4, 1, C.seat]];

// ── the stroke: torso lean, oar sweep and lift, through one period ──
const smooth = (x: number) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
const stroke = (p: number) => {
  const LEAN = [-22, 18], SWEEP = [-36, 26], UP = UP_REACH; // (degrees; how much of the oar's height shows when lifted from the water)
  if (p < 0.42) { const k = smooth(p / 0.42); return { lean: LEAN[0]! + (LEAN[1]! - LEAN[0]!) * k, sweep: SWEEP[0]! + (SWEEP[1]! - SWEEP[0]!) * k, reach: 1 }; }
  if (p < 0.52) return { lean: LEAN[1]!, sweep: SWEEP[1]!, reach: 1 - (1 - UP) * smooth((p - 0.42) / 0.1) };
  if (p < 0.92) {
    // arms go forward first, then the body swings over
    const k = smooth((p - 0.52) / 0.4), kb = smooth((p - 0.58) / 0.34);
    return { lean: LEAN[1]! + (LEAN[0]! - LEAN[1]!) * kb, sweep: SWEEP[1]! + (SWEEP[0]! - SWEEP[1]!) * k, reach: UP };
  }
  return { lean: LEAN[0]!, sweep: SWEEP[0]!, reach: UP + (1 - UP) * smooth((p - 0.92) / 0.08) };
};
const rad = Math.PI / 180;
const turn = (x: number, y: number, deg: number): [number, number] => { const c = Math.cos(deg * rad), s = Math.sin(deg * rad); return [x * c - y * s, x * s + y * c]; };
/** keyframes for the torso, both arm bones and the oar, sampled through the stroke */
const strokeFrames = () => {
  const N = 32, out = { torso: [] as string[], upper: [] as string[], fore: [] as string[], oar: [] as string[] };
  let u0: number | undefined, f0: number | undefined;
  for (let i = 0; i <= N; i++) {
    const { lean, sweep, reach } = stroke((i % N) / N);
    const sh = turn(SHOULDER[0], SHOULDER[1], lean), S = [HIP[0] + sh[0], HIP[1] + sh[1]];
    const lift = (LIFT * (1 - reach)) / (1 - UP_REACH);
    const g = turn(0, -GRIP * reach, sweep), G = [OARLOCK[0] + g[0], OARLOCK[1] + g[1] - lift];
    let vx = G[0]! - S[0]!, vy = G[1]! - S[1]!; const d0 = Math.hypot(vx, vy), d = Math.min(d0, UPPER + FORE - 0.05);
    vx *= d / d0; vy *= d / d0;
    const base = Math.atan2(vy, vx), off = Math.acos(Math.max(-1, Math.min(1, (UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d))));
    // the elbow bends down and back, the lower of the two ways
    const e1 = [Math.cos(base + off) * UPPER, Math.sin(base + off) * UPPER], e2 = [Math.cos(base - off) * UPPER, Math.sin(base - off) * UPPER];
    const e = e1[1]! > e2[1]! ? e1 : e2;
    const ua = unwrap(aim(e[0]!, e[1]!), u0), fa = unwrap(aim(vx - e[0]!, vy - e[1]!), f0); u0 = ua; f0 = fa;
    const at = `${((i / N) * 100).toFixed(2)}%`;
    out.torso.push(`${at}{transform:rotate(${lean.toFixed(2)}deg)}`);
    out.upper.push(`${at}{transform:rotate(${(ua - lean).toFixed(2)}deg)}`);
    out.fore.push(`${at}{transform:rotate(${(fa - ua).toFixed(2)}deg)}`);
    out.oar.push(`${at}{transform:translateY(${(-lift * px).toFixed(2)}px) rotate(${sweep.toFixed(2)}deg) scaleY(${reach.toFixed(3)})}`);
  }
  return out;
};

/** a strip of waves twice the screen wide, scrolled left by one wavelength per loop */
const waves = (cls: string, rows: { y: number; col: string; len: number; gap: number; off: number }[], fill: string | null, depth: number) => {
  const wave = 24 * px, wide = Math.ceil((innerWidth + 2 * wave) / wave) * wave + wave;
  const cv = document.createElement("canvas"); cv.width = wide; cv.height = depth * px; cv.className = `lr-waves ${cls}`;
  const c = cv.getContext("2d")!;
  if (fill) { c.fillStyle = fill; c.fillRect(0, 0, wide, depth * px); }
  for (const r of rows) { c.fillStyle = r.col; for (let x = r.off * px; x < wide; x += (r.len + r.gap) * px) c.fillRect(x, r.y * px, r.len * px, px); }
  cv.style.setProperty("--wave", `${-wave}px`);
  return cv;
};

const css = (f: ReturnType<typeof strokeFrames>) => `${baseCss}
#loader .lr-sea{position:absolute;left:0;right:0;bottom:0;background:linear-gradient(#3a97b0,#1f6b8a 60%,#17506e)}
#loader .lr-stage{position:absolute;left:50%;width:${W * px}px;height:${H * px}px;margin-left:${(-W * px) / 2}px}
#loader .lr-waves{position:absolute;left:0;will-change:transform;animation:lr-scroll ${PERIOD * 2}s linear infinite}
#loader .lr-waves.slow{animation-duration:${PERIOD * 5}s}
#loader .lr-boat{animation:lr-bob ${PERIOD}s ease-in-out infinite}
#loader .lr-torso{animation:lr-torso ${PERIOD}s linear infinite}
#loader .lr-upper{animation:lr-upper ${PERIOD}s linear infinite}
#loader .lr-fore{animation:lr-fore ${PERIOD}s linear infinite}
#loader .lr-oar{animation:lr-oar ${PERIOD}s linear infinite}
#loader .lr-isle{animation:lr-drift ${PERIOD * 12}s linear infinite}
@keyframes lr-scroll{from{transform:translateX(0)}to{transform:translateX(var(--wave))}}
@keyframes lr-drift{0%{transform:translateX(0);opacity:0}10%{opacity:1}85%{opacity:1}100%{transform:translateX(${-30 * px}px);opacity:0}}
@keyframes lr-bob{0%{transform:translate(0,0) rotate(0deg)}20%{transform:translate(${px * 0.6}px,${px * 0.3}px) rotate(-1.2deg)}45%{transform:translate(${px}px,${-px * 0.4}px) rotate(0.8deg)}75%{transform:translate(${px * 0.4}px,${-px * 0.2}px) rotate(0.3deg)}100%{transform:translate(0,0) rotate(0deg)}}
@keyframes lr-torso{${f.torso.join("")}}
@keyframes lr-upper{${f.upper.join("")}}
@keyframes lr-fore{${f.fore.join("")}}
@keyframes lr-oar{${f.oar.join("")}}
@media (prefers-reduced-motion:reduce){#loader *{animation-duration:${PERIOD * 3}s!important}}
`;

function make() {
  const root = document.getElementById("loader");
  if (!root) return;
  const style = document.createElement("style"); style.textContent = css(strokeFrames()); document.head.appendChild(style);
  // the stage sits a little above the middle, so the sea fills the lower part of the screen
  const top = Math.round(innerHeight * 0.5 - WATER * px - 10 * px);
  const sea = document.createElement("div"); sea.className = "lr-sea"; sea.style.top = `${top + WATER * px}px`; root.appendChild(sea);
  const stage = document.createElement("div"); stage.className = "lr-stage"; stage.style.top = `${top}px`;
  // a far island on the horizon, drifting past slowly
  const isle = part([W - 4, WATER], [[0, -4, 14, 4, "#7ba6a8"], [3, -6, 7, 2, "#7ba6a8"], [5, -7, 3, 1, "#88b1b0"], [-3, -1, 3, 1, "#88b1b0"]], "lr-isle");
  stage.appendChild(isle);
  // far waves, behind the boat
  const back = waves("slow", [{ y: 1, col: "#5fb3c6", len: 5, gap: 9, off: 2 }, { y: 4, col: "#57a9bd", len: 7, gap: 12, off: 9 }, { y: 8, col: "#2f86a3", len: 6, gap: 10, off: 4 }], null, 12);
  back.style.top = `${top + WATER * px}px`;
  // the boat, which bobs; the man and the oars ride in it
  const boat = part([0, 0], [], "lr-boat"); boat.style.transformOrigin = `${42 * px}px ${30 * px}px`;
  const farOar = part([OARLOCK[0] + 1.5, OARLOCK[1] - 0.5], oarRects(false), "lr-oar");
  const body = part(HIP, [], "lr-torso");
  body.appendChild(part([0, 0], torso));
  // (the near arm leans with a second copy of the torso's pivot, put after the oar so the hand holds it on top)
  const nearArm = part(SHOULDER, upperArm, "lr-upper"); nearArm.appendChild(part([0, UPPER], foreArm, "lr-fore"));
  const torsoHolder = part(HIP, [], "lr-torso"); torsoHolder.appendChild(nearArm);
  boat.append(part([0, 0], inside), farOar, part(HIP, legs), body, part([0, 0], hull), part(OARLOCK, oarRects(true), "lr-oar"), torsoHolder);
  stage.appendChild(boat);
  // near waves over the hull's foot and the blades, see-through
  const front = waves("", [{ y: 0, col: "#8fd3df", len: 4, gap: 8, off: 0 }, { y: 2, col: "#6cc0d2", len: 6, gap: 11, off: 6 }, { y: 5, col: "#bfe8ee", len: 3, gap: 14, off: 3 }], "#2f8fadcc", 16);
  front.style.top = `${top + (WATER + 1) * px}px`;
  root.append(back, stage, front);
  // the name goes over the man's hat; a phone held sideways has no sky to spare, so there it goes in the sea under the text
  words(root, "Rowing out", top, top + (H + 4) * px, top + 7 * px);
  root.style.display = "block";
}
make();
export {};
