/**
 * Every model in the game, built from boxes, roofs, tubes and lumpy balls. Buildings stand with their
 * middle at the origin and their front to +z (south); units stand on the origin facing +z.
 */
import { BUILDINGS, STYLE, type BuildingKind, type UnitKind } from "../../game/content";
import { Mesh, glow, hash, hex, hint, keep, mixc, shade, team, teamLight, tint, type Col } from "./mesh";

// ── materials ──────────────────────────────────────────────────────────────────────
const WOOD = hex("#b07a44");
const WOOD_D = hex("#8a5a30");
const WOOD_DD = hex("#5e3a1e");
const PLANK = hex("#c89a62");
let STONE = hex("#bdbab0");
let STONE_L = hex("#d4d1c6");
const STONE_D = hex("#9a978e");
const SLATE = hex("#6c7480");
const THATCH = hex("#d8b468");
let FELT = hex("#f0e4c8");
const FELT_D = hex("#d8c8a4");
let PLASTER = hex("#f6eedc");
let SANDSTONE = hex("#e8cf98");
const SAND_D = hex("#c9a874");
const TILE_BLUE = hex("#3f7fa8");
const GOLD = hex("#ffd84a");
const GOLD_D = hex("#c8961e");
const IRON = hex("#6a6e72");
const DARK = hex("#2a2620");
const WINDOW = glow("#ffcf7a");
const DOOR = hex("#6e4524");
const LEAF = hex("#6fae45");
const HAY = hex("#e8c65a");

type Style = number;

/** the roofs of each people: shingles, slate, felt and tile, all washed with the owner's colour so they read at a glance */
let ROOF_FOREST = tint("#a8744a");
let ROOF_SLATE = tint("#66717f", true);
/** the owner's colour along ridges and eaves, and on the glazed domes of the sun people */
let RIDGE = tint("#8a6a4a");
let DOME = tint("#d8d4cc");
let ROOF_FELT = tint("#e2d2b2");
let ROOF_TILE = tint("#c87a48");
/**
 * The age a model is being made for, and the materials of each age. The first age is humble: thatch,
 * rough fieldstone, mud brick, undyed felt and whitewashed domes. The second is the town look. The
 * third is grand: dressed pale stone, brilliant plaster, deep-dyed felt and glazed domes, gold ridges.
 */
let AGE = 2;
const AGE_LOOKS = [
  null,
  { STONE: hex("#aaa396"), STONE_L: hex("#bdb5a5"), FELT: hex("#e4d9c2"), PLASTER: hex("#ddc093"), SANDSTONE: hex("#c9a672"),
    ROOF_FOREST: hint("#d8b25e"), ROOF_SLATE: hint("#d8b25e"), RIDGE: tint("#9a7a3e", true), DOME: tint("#efe7d8", true), ROOF_FELT: tint("#e2d6bc", true), ROOF_TILE: hint("#d8b25e") },
  { STONE, STONE_L, FELT, PLASTER, SANDSTONE, ROOF_FOREST, ROOF_SLATE, RIDGE, DOME, ROOF_FELT, ROOF_TILE },
  { STONE: hex("#d2cdc0"), STONE_L: hex("#e6e1d4"), FELT: hex("#f8eed6"), PLASTER: hex("#fcf8ef"), SANDSTONE: hex("#f0d8a4"),
    ROOF_FOREST: tint("#946440"), ROOF_SLATE: tint("#56627a", true), RIDGE: tint("#e0b040"), DOME: tint("#c4ccdc"), ROOF_FELT: tint("#e6c89c"), ROOF_TILE: tint("#b4643a") },
] as const;
function setAge(age: number) {
  AGE = Math.max(1, Math.min(3, age));
  const L = AGE_LOOKS[AGE]!;
  ({ STONE, STONE_L, FELT, PLASTER, SANDSTONE, ROOF_FOREST, ROOF_SLATE, RIDGE, DOME, ROOF_FELT, ROOF_TILE } = L);
}
function roofOf(style: Style) {
  return style === STYLE.stone ? ROOF_SLATE : style === STYLE.horse ? ROOF_FELT : style === STYLE.sun ? ROOF_TILE : ROOF_FOREST;
}
const FLOWERS = [hex("#ff8aa8"), hex("#ffd84a"), hex("#fff4e0"), hex("#c890ff"), hex("#ff6a4a")];

/** walls, roofs and trims of each people */
function look(style: Style) {
  // (read each time, since the materials follow the age)
  if (style === STYLE.stone) return { wall: STONE, wallD: STONE_D, trim: STONE_L, roof: SLATE, base: STONE_D };
  if (style === STYLE.horse) return { wall: FELT, wallD: FELT_D, trim: WOOD_D, roof: team(1), base: WOOD_D };
  if (style === STYLE.sun) return { wall: PLASTER, wallD: SANDSTONE, trim: SANDSTONE, roof: team(1), base: SAND_D };
  return { wall: WOOD, wallD: WOOD_D, trim: WOOD_DD, roof: team(1), base: STONE_D };
}

// ── small parts ────────────────────────────────────────────────────────────────────
/** a door on a wall facing +z at depth z */
function door(m: Mesh, x: number, z: number, w: number, h: number, arch = false) {
  m.box(x - w / 2 - 0.03, 0, z - 0.01, x + w / 2 + 0.03, h + 0.04, z + 0.015, WOOD_DD);
  m.box(x - w / 2, 0, z, x + w / 2, h, z + 0.03, DOOR);
  // planks on the door, and a worn stone step
  m.box(x - 0.004, 0.02, z + 0.03, x + 0.004, h - 0.02, z + 0.034, shade(DOOR, 0.8));
  m.box(x - w / 2 - 0.05, 0, z, x + w / 2 + 0.05, 0.035, z + 0.1, STONE_D, STONE);
  if (arch) m.cyl(x, z + 0.015, h - 0.01, h + 0.02, w / 2, w / 2, 6, DOOR, DOOR);
  m.box(x + w * 0.22, h * 0.45, z + 0.03, x + w * 0.32, h * 0.52, z + 0.045, GOLD_D);
}
/** a lit window on the front (+z) face */
function win(m: Mesh, x: number, y: number, z: number, w = 0.13, h = 0.16, frame: Col = WOOD_DD) {
  m.box(x - w / 2 - 0.025, y - 0.025, z - 0.005, x + w / 2 + 0.025, y + h + 0.025, z + 0.02, frame);
  m.box(x - w / 2, y, z, x + w / 2, y + h, z + 0.03, WINDOW);
  // the bars across it, and a sill
  m.box(x - 0.006, y, z + 0.03, x + 0.006, y + h, z + 0.036, frame);
  m.box(x - w / 2, y + h * 0.5 - 0.006, z + 0.03, x + w / 2, y + h * 0.5 + 0.006, z + 0.036, frame);
  m.box(x - w / 2 - 0.035, y - 0.04, z, x + w / 2 + 0.035, y - 0.015, z + 0.05, shade(frame, 1.25));
  if (frame === WOOD_DD) {
    // shutters, opened back, and on most windows a box of flowers
    for (const s of [-1, 1]) m.box(x + s * (w / 2 + 0.03) - 0.025, y - 0.01, z + 0.005, x + s * (w / 2 + 0.03) + 0.025, y + h + 0.01, z + 0.03, tint("#8a5a30", true));
    if (hash(Math.round(x * 100), Math.round(y * 100), Math.round(z * 100)) < 0.7) flowerBox(m, x, y - 0.04, z + 0.03, w + 0.06);
  }
}
/** a box of flowers under a window, its front face at z */
function flowerBox(m: Mesh, x: number, y: number, z: number, w: number) {
  m.box(x - w / 2, y - 0.06, z, x + w / 2, y, z + 0.06, WOOD_D, hex("#5a3a1e"));
  const n = Math.max(3, Math.round(w / 0.045));
  const c = FLOWERS[Math.floor(hash(Math.round(x * 50), Math.round(z * 50), 5) * FLOWERS.length)]!;
  for (let i = 0; i < n; i++) {
    const fx = x - w / 2 + 0.02 + (i / (n - 1)) * (w - 0.04);
    m.ball(fx, y + 0.02, z + 0.03, 0.022, i % 2 ? hex("#5a9a3a") : c, 0, i + 3, 2, 5);
  }
}
/** a lamp on a bracket beside a door, lit from dusk */
function wallLamp(m: Mesh, x: number, y: number, z: number) {
  m.box(x - 0.01, y, z, x + 0.01, y + 0.012, z + 0.07, DARK);
  m.block(x, z + 0.07, 0.05, 0.065, 0.05, glow("#ffc65a"), glow("#ffe9a8"), y - 0.07);
  m.block(x, z + 0.07, 0.065, 0.02, 0.065, DARK, DARK, y - 0.01);
}
/** a window on a side face (x = constant, facing out along +x or -x) */
function winSide(m: Mesh, x: number, y: number, z: number, out: number, w = 0.13, h = 0.16) {
  m.box(x - 0.005 * out, y - 0.025, z - w / 2 - 0.025, x + 0.02 * out, y + h + 0.025, z + w / 2 + 0.025, WOOD_DD);
  m.box(x, y, z - w / 2, x + 0.03 * out, y + h, z + w / 2, WINDOW);
}
function chimney(m: Mesh, x: number, z: number, y0: number, h: number, c: Col = STONE_D) {
  m.block(x, z, 0.16, h, 0.16, c, shade(c, 1.1), y0);
  m.block(x, z, 0.2, 0.05, 0.2, shade(c, 0.85), DARK, y0 + h);
}
function barrel(m: Mesh, x: number, z: number, s = 1) {
  m.cyl(x, z, 0, 0.2 * s, 0.075 * s, 0.085 * s, 7, WOOD, PLANK);
  m.cyl(x, z, 0.04 * s, 0.055 * s, 0.083 * s, 0.083 * s, 7, IRON, null);
  m.cyl(x, z, 0.15 * s, 0.165 * s, 0.083 * s, 0.083 * s, 7, IRON, null);
}
function crate(m: Mesh, x: number, z: number, s = 0.18, y0 = 0) {
  m.box(x - s / 2, y0, z - s / 2, x + s / 2, y0 + s, z + s / 2, PLANK, hex("#d8aa72"));
  m.box(x - s / 2 - 0.005, y0 + s * 0.42, z - s / 2 - 0.005, x + s / 2 + 0.005, y0 + s * 0.58, z + s / 2 + 0.005, WOOD_D);
}
function sack(m: Mesh, x: number, z: number, c: Col = hex("#d8c090")) {
  m.ball(x, 0.07, z, 0.09, c, 0.15, Math.round(x * 100 + z * 10), 2, 6, 0.8);
}
function logs(m: Mesh, x: number, z: number, n = 3) {
  for (let i = 0; i < n; i++) {
    const y = 0.05 + Math.floor(i / 2) * 0.08;
    const dz = (i % 2) * 0.1 - 0.05 + Math.floor(i / 2) * 0.05;
    m.push().move(x, y, z + dz).tipZ(Math.PI / 2);
    m.cyl(0, 0, -0.22, 0.22, 0.05, 0.05, 6, WOOD, PLANK);
    m.pop();
  }
}
function fence(m: Mesh, x0: number, z0: number, x1: number, z1: number) {
  const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.28));
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const z = z0 + ((z1 - z0) * i) / n;
    m.block(x, z, 0.04, 0.2, 0.04, WOOD_D);
  }
  const rail = (y: number) => {
    const dx = x1 - x0;
    const dz = z1 - z0;
    const l = Math.hypot(dx, dz);
    m.push().move((x0 + x1) / 2, y, (z0 + z1) / 2).turn(Math.atan2(dx, dz));
    m.box(-0.012, 0, -l / 2, 0.012, 0.03, l / 2, WOOD);
    m.pop();
  };
  rail(0.08);
  rail(0.16);
}
function banner(m: Mesh, x: number, z: number, y: number, w: number, h: number) {
  m.part = 4.5;
  m.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y - h, z], [x - w / 2, y - h, z], team(1));
  m.tri([x - w / 2, y - h, z], [x + w / 2, y - h, z], [x, y - h - w * 0.4, z], team(1));
  m.quad([x - w * 0.18, y - h * 0.3, z + 0.005], [x + w * 0.18, y - h * 0.3, z + 0.005], [x + w * 0.18, y - h * 0.62, z + 0.005], [x - w * 0.18, y - h * 0.62, z + 0.005], teamLight(1));
  m.part = 0;
  m.box(x - w / 2 - 0.03, y - 0.02, z - 0.02, x + w / 2 + 0.03, y + 0.02, z + 0.02, WOOD_DD);
}
function pennant(m: Mesh, x: number, z: number, y0: number, h = 0.45, s = 0.26) {
  m.part = 0;
  m.block(x, z, 0.035, h, 0.035, WOOD_DD, WOOD_DD, y0);
  m.part = 4.5;
  const t = y0 + h;
  m.tri([x, t, z], [x + s, t - s * 0.25, z], [x, t - s * 0.5, z], team(1.05));
  m.part = 0;
}
/** a crenellated top round a box */
function merlons(m: Mesh, x0: number, z0: number, x1: number, z1: number, y: number, c: Col, step = 0.22, size = 0.12) {
  const along = (ax: number, az: number, bx: number, bz: number) => {
    const l = Math.hypot(bx - ax, bz - az);
    const n = Math.max(1, Math.round(l / step));
    for (let i = 0; i <= n; i += 1) {
      if (i % 2) continue;
      const x = ax + ((bx - ax) * i) / n;
      const z = az + ((bz - az) * i) / n;
      m.block(x, z, size, size, size, c, shade(c, 1.08), y);
    }
  };
  along(x0, z0, x1, z0);
  along(x0, z1, x1, z1);
  along(x0, z0, x0, z1);
  along(x1, z0, x1, z1);
}
/** a round tower with a top of the owner's people */
function roundTower(m: Mesh, x: number, z: number, r: number, h: number, style: Style, flag = true) {
  if (style === STYLE.horse) {
    m.cyl(x, z, 0, h, r, r * 0.92, 6, WOOD, WOOD_D);
    for (let y = 0.15; y < h; y += 0.22) m.cyl(x, z, y, y + 0.03, r * 1.01, r * 1.01, 6, WOOD_DD, null);
    m.cyl(x, z, h, h + r * 2.2, r * 1.25, 0, 6, ROOF_FELT);
    if (flag) pennant(m, x, z, h + r * 2.2 - 0.05, 0.3, 0.2);
    return;
  }
  const body = style === STYLE.sun ? PLASTER : STONE;
  m.cyl(x, z, 0, h, r * 1.08, r, 8, body, body);
  m.cyl(x, z, 0, 0.12, r * 1.14, r * 1.12, 8, style === STYLE.sun ? SANDSTONE : STONE_D, null);
  win(m, x, h * 0.55, z + r - 0.005, 0.08, 0.14, style === STYLE.sun ? SANDSTONE : STONE_D);
  if (style === STYLE.stone) {
    m.cyl(x, z, h, h + 0.08, r * 1.15, r * 1.15, 8, STONE_L, STONE_D);
    for (let i = 0; i < 8; i += 2) {
      const a = (i / 8) * Math.PI * 2;
      m.block(x + Math.cos(a) * r, z + Math.sin(a) * r, 0.11, 0.12, 0.11, STONE_L, STONE_L, h + 0.08);
    }
    if (flag) m.flag(x, z, h + 0.08, 0.5, 0.26);
  } else if (style === STYLE.sun) {
    m.cyl(x, z, h, h + 0.06, r * 1.12, r * 1.12, 8, TILE_BLUE, SANDSTONE);
    m.ball(x, h + 0.06, z, r * 1.02, DOME, 0, 3, 3, 8, 1.1);
    m.block(x, z, 0.03, 0.22, 0.03, GOLD_D, GOLD, h + 0.06 + r * 1.05);
    m.ball(x, h + 0.3 + r * 1.05, z, 0.04, GOLD, 0, 1, 2, 5);
  } else {
    m.cyl(x, z, h, h + r * 2.4, r * 1.3, 0, 8, ROOF_FOREST);
    if (flag) m.flag(x, z, h + r * 2.4 - 0.05, 0.3, 0.22);
  }
}

// ── houses of each people ───────────────────────────────────────────────────────────
/** a house of the owner's people, on a w by d plot, front to +z */
function house(m: Mesh, style: Style, w: number, d: number, h: number, big = false) {
  const L = look(style);
  if (style === STYLE.horse) {
    // a yurt: felt walls with a coloured band, a low cone roof, a smoke ring
    const r = Math.min(w, d) / 2;
    m.cyl(0, 0, 0, h * 0.62, r, r, 10, FELT, FELT);
    m.cyl(0, 0, h * 0.3, h * 0.42, r * 1.005, r * 1.005, 10, team(1), null);
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2;
      m.block(Math.cos(a) * r * 1.01, Math.sin(a) * r * 1.01, 0.025, h * 0.62, 0.025, WOOD_D);
    }
    m.cyl(0, 0, h * 0.62, h * 1.02, r * 1.08, r * 0.2, 10, ROOF_FELT, null);
    // the ropes that hold the felt down
    for (let i = 0; i < 10; i += 2) {
      const a = (i / 10) * Math.PI * 2 + 0.31;
      m.push().turn(-a);
      m.quad([r * 1.08 + 0.004, h * 0.62 + 0.005, -0.012], [r * 1.08 + 0.004, h * 0.62 + 0.005, 0.012], [r * 0.2 + 0.004, h * 1.02 + 0.005, 0.012], [r * 0.2 + 0.004, h * 1.02 + 0.005, -0.012], hex("#8a5a30"));
      m.pop();
    }
    m.cyl(0, 0, h * 1.02, h * 1.08, r * 0.22, r * 0.18, 10, WOOD_DD, DARK);
    if (AGE >= 3) {
      // a gilded crown ring and spire, and gold studs round the coloured band
      m.cyl(0, 0, h * 1.06, h * 1.1, r * 0.26, r * 0.26, 10, GOLD, GOLD);
      m.cyl(0, 0, h * 1.1, h * 1.32, 0.03, 0.0, 6, GOLD, null);
      m.ball(0, h * 1.2, 0, 0.04, GOLD, 0, 8, 2, 6);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.31;
        m.ball(Math.cos(a) * r * 1.02, h * 0.36, Math.sin(a) * r * 1.02, 0.022, GOLD, 0, i, 1, 4);
      }
    }
    m.box(-0.12, 0, r - 0.06, 0.12, h * 0.46, r + 0.04, WOOD_D);
    m.box(-0.09, 0, r + 0.04, 0.09, h * 0.42, r + 0.06, hex("#b03a2a"));
    if (big) {
      m.push().move(r * 0.95, 0, -r * 0.35).size(0.62);
      m.cyl(0, 0, 0, h * 0.62, r * 0.7, r * 0.7, 10, FELT_D, FELT_D);
      m.cyl(0, 0, h * 0.62, h * 0.95, r * 0.75, r * 0.12, 10, team(0.9), null);
      m.pop();
    }
    return;
  }
  if (style === STYLE.sun) {
    // plastered walls, a band of blue tiles, a dome
    m.block(0, 0, w, 0.1, d, SANDSTONE, SANDSTONE);
    m.block(0, 0, w * 0.92, h * 0.62, d * 0.92, PLASTER, PLASTER, 0.1);
    m.block(0, 0, w * 0.96, 0.06, d * 0.96, TILE_BLUE, SANDSTONE, 0.1 + h * 0.62);
    door(m, 0, d * 0.46, 0.2, h * 0.36, true);
    win(m, -w * 0.28, h * 0.36, d * 0.46, 0.1, 0.14, SANDSTONE);
    win(m, w * 0.28, h * 0.36, d * 0.46, 0.1, 0.14, SANDSTONE);
    m.push().turn(Math.PI);
    win(m, 0, h * 0.36, d * 0.46, 0.1, 0.14, SANDSTONE);
    m.pop();
    const top = 0.16 + h * 0.62;
    const dr = Math.min(w, d) * 0.32;
    m.cyl(0, 0, top, top + 0.08, dr * 1.05, dr * 1.05, 10, SANDSTONE, SANDSTONE);
    m.ball(0, top + 0.08, 0, dr, DOME, 0, 2, 4, 10, 1.05);
    m.block(0, 0, 0.025, 0.2, 0.025, GOLD_D, GOLD, top + 0.08 + dr);
    // a low wall round the flat roof, and pots of greenery up there
    const rw = w * 0.96 / 2;
    const rd = d * 0.96 / 2;
    m.box(-rw, top - 0.06, rd - 0.05, rw, top + 0.04, rd, PLASTER, SANDSTONE);
    m.box(-rw, top - 0.06, -rd, rw, top + 0.04, -rd + 0.05, PLASTER, SANDSTONE);
    m.box(-rw, top - 0.06, -rd, -rw + 0.05, top + 0.04, rd, PLASTER, SANDSTONE);
    m.box(rw - 0.05, top - 0.06, -rd, rw, top + 0.04, rd, PLASTER, SANDSTONE);
    if (AGE >= 2) for (const [px, pz] of [[rw - 0.14, rd - 0.14], [-rw + 0.14, rd - 0.14]] as const) {
      m.cyl(px, pz, top - 0.06, top + 0.06, 0.05, 0.06, 6, hex("#c9713a"), hex("#5a3a1e"));
      m.ball(px, top + 0.12, pz, 0.08, hex("#5a9a3a"), 0.2, Math.round(px * 40), 2, 6);
    }
    if (AGE >= 3 && !big) {
      // a little room on the roof with its own dome, and an arched opening
      m.block(-w * 0.28, -d * 0.26, w * 0.34, h * 0.3, d * 0.34, PLASTER, TILE_BLUE, top - 0.06);
      m.ball(-w * 0.28, top - 0.06 + h * 0.3, -d * 0.26, w * 0.13, DOME, 0, 9, 3, 8, 1.1);
      m.box(-w * 0.28 - 0.05, top, -d * 0.26 + d * 0.17, -w * 0.28 + 0.05, top + h * 0.2, -d * 0.26 + d * 0.175, DARK);
    }
    if (big) {
      m.ball(w * 0.3, top, -d * 0.25, dr * 0.6, DOME, 0, 5, 4, 10, 1.05);
      m.block(-w * 0.32, -d * 0.3, 0.16, 0.5, 0.16, PLASTER, TILE_BLUE, top);
    }
    m.block(-w * 0.4, d * 0.5, 0.14, 0.16, 0.14, hex("#c9713a"), hex("#5a8a3a"));
    return;
  }
  // forest and stone: walls and a pitched roof; a low cottage in the first age, an upper storey in the third
  const wallH = h * (AGE === 1 ? 0.42 : 0.5);
  m.block(0, 0, w, 0.1, d, L.base, shade(L.base, 1.1));
  if (style === STYLE.forest) {
    // log walls: stacked rounds
    m.block(0, 0, w * 0.9, wallH, d * 0.84, WOOD, WOOD, 0.1);
    for (let y = 0.16; y < wallH + 0.06; y += 0.11) {
      m.box(-w * 0.46, y, d * 0.42, w * 0.46, y + 0.03, d * 0.43, WOOD_D);
      m.box(-w * 0.46, y, -d * 0.43, w * 0.46, y + 0.03, -d * 0.42, WOOD_D);
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.block((sx * w * 0.9) / 2, (sz * d * 0.84) / 2, 0.08, wallH, 0.08, WOOD_D, PLANK, 0.1);
  } else {
    m.block(0, 0, w * 0.9, wallH, d * 0.84, STONE, STONE, 0.1);
    // corner stones, and a few stones standing out of the walls
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let y = 0.1; y < wallH + 0.05; y += 0.14) {
      const big = (Math.round(y * 7) % 2) === 0;
      m.box(sx * w * 0.45 - (sx > 0 ? (big ? 0.1 : 0.06) : -0.0) - (sx < 0 ? 0.03 : 0), y, sz * d * 0.42 - (sz > 0 ? 0.06 : -0.0) - (sz < 0 ? 0.03 : 0), sx * w * 0.45 + (sx < 0 ? (big ? 0.1 : 0.06) : 0) + (sx > 0 ? 0.03 : 0), y + 0.12, sz * d * 0.42 + (sz < 0 ? 0.06 : 0) + (sz > 0 ? 0.03 : 0), STONE_L, STONE_L);
    }
    for (let i = 0; i < 7; i++) {
      const sx = -w * 0.4 + hash(i, 3, 17) * w * 0.8;
      const sy = 0.16 + hash(i, 4, 17) * (wallH - 0.15);
      m.box(sx - 0.05, sy, d * 0.42, sx + 0.05, sy + 0.06, d * 0.43, i % 2 ? STONE_D : STONE_L);
    }
  }
  let eave = 0.1 + wallH;
  if (AGE >= 3) {
    // a timber-framed upper storey, jutting out a little over the walls below
    const uh = h * 0.3;
    const uw = w * 0.9 + 0.04;
    const ud = d * 0.84 + 0.1;
    m.block(0, 0, uw, uh, ud, hex("#f3e9d4"), hex("#f3e9d4"), eave);
    for (const sz of [1, -1]) {
      const z = (sz * ud) / 2 + sz * 0.005;
      const z2 = z + sz * 0.02;
      const beam = (x0: number, y0: number, x1: number, y1: number) => {
        m.box(Math.min(x0, x1) - 0.018, Math.min(y0, y1), Math.min(z, z2), Math.max(x0, x1) + 0.018, Math.max(y0, y1) + 0.03, Math.max(z, z2), WOOD_DD);
      };
      beam(-uw / 2, eave, uw / 2, eave);
      beam(-uw / 2, eave + uh - 0.03, uw / 2, eave + uh - 0.03);
      const n = Math.max(3, Math.round(uw / 0.32));
      for (let i = 0; i <= n; i++) beam(-uw / 2 + (uw * i) / n, eave, -uw / 2 + (uw * i) / n, eave + uh - 0.03);
      // braces across the end bays
      for (const [a, b] of [[0, 1], [n, n - 1]] as const) {
        const xa = -uw / 2 + (uw * a) / n;
        const xb = -uw / 2 + (uw * b) / n;
        m.push().move((xa + xb) / 2, eave + uh / 2, z + sz * 0.01).turn(0).tipZ(Math.atan2(uh, xb - xa) - Math.PI / 2);
        m.box(-0.015, -uh * 0.55, -0.01, 0.015, uh * 0.55, 0.01, WOOD_DD);
        m.pop();
      }
    }
    // the joists' ends under the overhang
    for (let i = 0; i < 6; i++) m.box(-uw / 2 + 0.1 + i * ((uw - 0.2) / 5) - 0.02, eave - 0.03, ud / 2 - 0.06, -uw / 2 + 0.1 + i * ((uw - 0.2) / 5) + 0.02, eave, ud / 2 + 0.01, WOOD_DD);
    win(m, -w * 0.22, eave + uh * 0.3, ud / 2, 0.12, 0.13);
    win(m, w * 0.22, eave + uh * 0.3, ud / 2, 0.12, 0.13);
    eave += uh;
  }
  const roofC = roofOf(style);
  const rd = AGE >= 3 ? d * 0.84 + 0.1 : d * 0.84;
  const rw = AGE >= 3 ? w * 0.9 + 0.04 : w * 0.9;
  m.roof(0, 0, rw, rd, eave, eave + h * (AGE === 1 ? 0.55 : 0.5), roofC, AGE >= 3 ? hex("#f3e9d4") : style === STYLE.stone ? STONE : WOOD, AGE === 1 ? 0.14 : 0.1, AGE >= 3 || style === STYLE.stone ? RIDGE : shade(roofC, 0.7));
  door(m, w * 0.12, d * 0.42, 0.2, wallH * 0.82);
  if (AGE >= 2) wallLamp(m, w * 0.12 + 0.17, wallH * 0.82 + 0.06, d * 0.42);
  else barrel(m, w * 0.12 + 0.24, d * 0.47, 0.7);
  // firewood stacked against the side, and a little bench by the door
  if (style === STYLE.forest) {
    m.push().move(w * 0.47, 0, -d * 0.1).turn(Math.PI / 2).size(0.7);
    logs(m, 0, 0, 5);
    m.pop();
  }
  if (AGE >= 2) {
    m.block(-w * 0.12, d * 0.48, 0.3, 0.07, 0.08, WOOD, PLANK);
    for (const s of [-1, 1]) m.block(-w * 0.12 + s * 0.12, d * 0.48, 0.03, 0.06, 0.06, WOOD_DD);
  }
  win(m, -w * 0.24, wallH * 0.42, d * 0.42);
  m.push().turn(Math.PI);
  win(m, -w * 0.2, wallH * 0.42, d * 0.42);
  win(m, w * 0.2, wallH * 0.42, d * 0.42);
  m.pop();
  if (big) {
    win(m, w * 0.34, wallH * 0.42, d * 0.42);
    winSide(m, w * 0.45, wallH * 0.42, 0, 1);
    winSide(m, -w * 0.45, wallH * 0.42, 0, -1);
  }
  chimney(m, -w * 0.28, -d * 0.12, eave + 0.05, h * (AGE === 1 ? 0.45 : 0.55));
  if (style === STYLE.stone) {
    m.box(w * 0.12 - 0.18, wallH * 0.82 + 0.1, d * 0.42, w * 0.12 + 0.18, wallH * 0.82 + 0.15, d * 0.48, SLATE);
  }
}

/** what a people adds to its buildings as it moves up the ages */
function ageTrim(m: Mesh, style: Style, w: number, d: number, top: number, age: number) {
  if (age < 2) return;
  if (style === STYLE.forest) {
    pennant(m, w * 0.38, -d * 0.05, top - 0.1, 0.4);
    if (age >= 3) {
      pennant(m, -w * 0.38, -d * 0.05, top - 0.1, 0.4);
      // carved, gilded finials at the ridge ends
      for (const sx of [-1, 1]) {
        m.cyl(sx * w * 0.46, 0, top - 0.02, top + 0.12, 0.03, 0.02, 5, WOOD_DD, null);
        m.ball(sx * w * 0.46, top + 0.16, 0, 0.055, GOLD, 0, 4, 2, 6);
      }
    }
  } else if (style === STYLE.stone) {
    for (const sx of [-1, 1]) {
      m.block(sx * w * 0.32, d * 0.47, 0.04, 0.12, 0.04, WOOD_DD, WOOD_DD, 0.32);
      m.block(sx * w * 0.32, d * 0.47, 0.06, 0.06, 0.06, glow("#ffb347"), glow("#fff0a0"), 0.44);
    }
    // the hold's colours hung on the front wall; in the third age a great banner over the door too
    banner(m, -w * 0.3, d * 0.43 + 0.03, top * 0.72, 0.15, 0.24);
    if (age >= 3) banner(m, 0, d * 0.43 + 0.03, top * 0.8, 0.2, 0.3);
  } else if (style === STYLE.horse) {
    pennant(m, 0, 0, top - 0.04, 0.4);
    if (age >= 3) for (const sx of [-1, 1]) {
      m.block(sx * w * 0.42, d * 0.42, 0.04, 0.55, 0.04, WOOD_DD);
      m.ball(sx * w * 0.42, 0.6, d * 0.42, 0.05, GOLD, 0, 2, 2, 5);
    }
  } else {
    for (const sx of [-1, 1]) {
      m.block(sx * w * 0.4, d * 0.48, 0.05, 0.08, 0.05, hex("#c88a3a"), glow("#ffe0a0"), top * 0.55);
    }
    if (age >= 3) m.ball(0, top + 0.05, 0, 0.06, GOLD, 0, 4, 2, 6);
  }
}

// ── each kind of building ───────────────────────────────────────────────────────────
function hall(m: Mesh, style: Style, age: number) {
  const W = 3;
  const D = 3;
  m.block(0, 0, W * 0.98, 0.08, D * 0.98, hex("#cdb48a"), hex("#d9c49a"));
  if (age >= 2) {
    // flanking towers in the Town age
    for (const sx of [-1, 1]) roundTower(m, sx * 1.12, -0.95, 0.26, 1.7 + (age >= 3 ? 0.35 : 0), style, age >= 3 || sx > 0);
  }
  if (style === STYLE.horse) {
    m.push().move(0, 0.08, 0.1);
    house(m, style, 2.2, 2.2, 1.9);
    m.pop();
    for (const [x, z] of [[-1.05, -0.9], [1.05, -0.9]] as const) {
      if (age >= 2) continue;
      m.push().move(x, 0.08, z).size(0.55);
      house(m, style, 1.5, 1.5, 1.6);
      m.pop();
    }
    m.cyl(-1.15, 1.05, 0, 0.06, 0.25, 0.28, 8, STONE_D, hex("#5a3a1e"));
    m.flag(1.2, 1.1, 0, 1.2, 0.36);
    ageTrim(m, style, 2.2, 2.2, 1.95, age);
    return;
  }
  if (style === STYLE.sun) {
    m.block(0, 0.1, 2.6, 0.12, 2.4, SANDSTONE, SANDSTONE, 0.08);
    m.block(0, 0.05, 2.4, 1.05, 2.1, PLASTER, PLASTER, 0.2);
    m.block(0, 0.05, 2.5, 0.08, 2.2, TILE_BLUE, SANDSTONE, 1.25);
    for (const x of [-0.75, -0.25, 0.25, 0.75]) {
      m.block(x, 1.12, 0.1, 0.7, 0.1, SANDSTONE, SANDSTONE, 0.2);
    }
    m.box(-1.0, 0.2, 1.1, 1.0, 0.95, 1.15, PLASTER);
    door(m, 0, 1.16, 0.34, 0.6, true);
    for (const x of [-0.6, 0.6]) win(m, x, 0.5, 1.16, 0.14, 0.22, SANDSTONE);
    m.cyl(0, 0.05, 1.33, 1.45, 0.62, 0.62, 12, SANDSTONE, SANDSTONE);
    m.ball(0, 1.45, 0.05, 0.6, DOME, 0, 2, 4, 12, 1.1);
    m.block(0, 0.05, 0.04, 0.35, 0.04, GOLD_D, GOLD, 2.1);
    m.ball(0, 2.47, 0.05, 0.06, GOLD, 0, 1, 2, 6);
    for (const [x, z] of [[-1.05, -0.85], [1.05, -0.85]] as const) {
      m.block(x, z, 0.3, 1.6, 0.3, PLASTER, TILE_BLUE, 0.08);
      m.ball(x, 1.68, z, 0.18, DOME, 0, 7, 3, 8, 1.2);
    }
    m.flag(1.25, 1.2, 0, 1.0, 0.32);
    ageTrim(m, style, 2.4, 2.1, 1.3, age);
    return;
  }
  const L = look(style);
  if (style === STYLE.stone) {
    m.block(0, -0.1, 2.5, 1.35, 2.1, STONE, STONE, 0.08);
    for (const [x, z] of [[-1.15, -1.0], [1.15, -1.0], [-1.15, 0.8], [1.15, 0.8]] as const) m.block(x, z, 0.42, 1.65, 0.42, STONE_L, STONE_L, 0.08);
    merlons(m, -1.22, -1.12, 1.22, 0.92, 1.43, STONE_L, 0.24, 0.13);
    for (const [x, z] of [[-1.15, -1.0], [1.15, -1.0], [-1.15, 0.8], [1.15, 0.8]] as const) merlons(m, x - 0.21, z - 0.21, x + 0.21, z + 0.21, 1.73, STONE_L, 0.21, 0.1);
    m.block(0, -0.3, 1.2, 0.55, 1.0, STONE_D, STONE_D, 1.43);
    m.hip(0, -0.3, 1.2, 1.0, 1.98, 2.45, ROOF_SLATE, 0.06);
    m.flag(0, -0.3, 2.4, 0.5, 0.36);
    door(m, 0, 0.96, 0.4, 0.62, true);
    banner(m, -0.62, 0.97, 1.25, 0.28, 0.48);
    banner(m, 0.62, 0.97, 1.25, 0.28, 0.48);
    for (const x of [-0.62, 0.62]) win(m, x, 0.32, 0.96, 0.12, 0.2, STONE_D);
    m.block(0, 1.05, 0.7, 0.06, 0.25, STONE_D, STONE_D, 0.08);
    ageTrim(m, style, 2.5, 2.1, 1.4, age);
    return;
  }
  // the Forest Folk: a long timber hall with a great roof and a porch
  void L;
  m.block(0, -0.15, 2.5, 0.14, 2.0, STONE_D, STONE, 0.08);
  m.block(0, -0.15, 2.3, 0.75, 1.8, WOOD, WOOD, 0.22);
  for (let y = 0.3; y < 0.95; y += 0.12) {
    m.box(-1.15, y, 0.74, 1.15, y + 0.035, 0.76, WOOD_D);
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.block(sx * 1.15, -0.15 + sz * 0.9, 0.12, 0.8, 0.12, WOOD_DD, PLANK, 0.22);
  m.roof(0, -0.15, 2.3, 1.8, 0.97, 1.95, ROOF_FOREST, WOOD, 0.14);
  // crossed gable horns
  for (const sx of [-1, 1]) {
    m.push().move(sx * 1.18, 1.95, -0.15);
    m.box(-0.03, 0, -0.18, 0.03, 0.3, -0.12, WOOD_DD);
    m.box(-0.03, 0, 0.12, 0.03, 0.3, 0.18, WOOD_DD);
    m.pop();
  }
  // the porch
  m.block(0, 0.92, 1.3, 0.06, 0.5, PLANK, PLANK, 0.1);
  for (const x of [-0.6, 0.6]) m.block(x, 1.12, 0.07, 0.62, 0.07, WOOD_DD, WOOD_DD, 0.16);
  m.roof(0, 0.92, 1.4, 0.55, 0.78, 1.02, ROOF_FOREST, WOOD, 0.06);
  door(m, 0, 0.76, 0.36, 0.55);
  for (const x of [-0.8, 0.8]) win(m, x, 0.45, 0.76, 0.15, 0.2);
  for (const x of [-0.6, 0.6]) wallLamp(m, x + (x < 0 ? 0.09 : -0.09), 0.62, 1.12);
  chimney(m, 0.7, -0.6, 1.3, 0.85);
  m.flag(-1.3, 1.25, 0, 1.15, 0.34);
  barrel(m, 1.25, 1.15);
  crate(m, 1.05, 1.25, 0.16);
  ageTrim(m, style, 2.3, 1.8, 1.95, age);
}

function barracks(m: Mesh, style: Style, age: number) {
  m.push().move(-0.35, 0, -0.1);
  house(m, style, 2.1, 1.5, style === STYLE.horse ? 1.25 : 1.35, true);
  m.pop();
  // the training yard: a rack of spears and a straw dummy
  for (let i = 0; i < 4; i++) m.push().move(1.05 + i * 0.09, 0, 0.6).tipZ(0.08).block(0, 0, 0.025, 0.65, 0.025, WOOD_D).block(0, 0, 0.05, 0.08, 0.05, IRON, IRON, 0.65).pop();
  m.block(1.15, 0.6, 0.42, 0.04, 0.04, WOOD_DD, WOOD_DD, 0.42);
  m.block(1.2, -0.2, 0.05, 0.55, 0.05, WOOD_DD);
  m.ball(1.2, 0.48, -0.2, 0.14, HAY, 0.2, 9, 2, 6, 1.3);
  m.ball(1.2, 0.7, -0.2, 0.08, HAY, 0.2, 10, 2, 5);
  m.block(1.2, -0.2, 0.36, 0.04, 0.04, WOOD_DD, WOOD_DD, 0.5);
  m.flag(-1.35, 0.75, 0, 1.1, 0.34);
  ageTrim(m, style, 2.1, 1.5, 1.35, age);
}

function range(m: Mesh, style: Style, age: number) {
  // an open shed and a row of targets
  const L = look(style);
  m.block(-0.55, -0.35, 1.7, 0.08, 1.1, PLANK, PLANK);
  for (const x of [-1.3, 0.2]) for (const z of [-0.8, 0.1]) m.block(x, z, 0.08, 0.8, 0.08, WOOD_D, WOOD_D, 0.08);
  m.box(-1.4, 0.08, -0.85, 0.3, 0.88, -0.78, L.wall);
  m.roof(-0.55, -0.35, 1.7, 1.1, 0.88, 1.25, roofOf(style), L.wall, 0.08);
  for (let i = 0; i < 3; i++) {
    const x = -0.9 + i * 0.6;
    m.cyl(x, 0.55, 0, 0.04, 0.15, 0.15, 8, WOOD_D, WOOD_D);
    m.push().move(x, 0.35, 0.65).tipX(-0.25);
    m.cyl(0, 0, -0.03, 0.03, 0.2, 0.2, 10, hex("#f2e6c8"), null);
    m.pop();
    m.push().move(x, 0.35, 0.65).tipX(Math.PI / 2 - 0.25);
    m.cyl(0, 0, -0.04, 0.04, 0.2, 0.2, 10, hex("#e8dcc0"), hex("#e8dcc0"));
    m.cyl(0, 0, 0.04, 0.045, 0.14, 0.14, 10, team(1), team(1));
    m.cyl(0, 0, 0.045, 0.05, 0.07, 0.07, 10, hex("#f2e6c8"), hex("#f2e6c8"));
    m.cyl(0, 0, 0.05, 0.055, 0.03, 0.03, 8, team(0.8), team(0.8));
    m.pop();
    m.block(x, 0.6, 0.04, 0.3, 0.04, WOOD_DD);
  }
  barrel(m, 1.2, -0.6);
  for (let i = 0; i < 3; i++) m.push().move(1.12 + i * 0.05, 0.2, -0.6).block(0, 0, 0.015, 0.22, 0.015, PLANK).pop();
  pennant(m, 1.35, 0.3, 0, 0.7);
  ageTrim(m, style, 1.7, 1.1, 1.25, age);
}

function stable(m: Mesh, style: Style, age: number) {
  const L = look(style);
  m.block(-0.45, -0.3, 1.9, 0.08, 1.2, L.base, L.base);
  m.block(-0.45, -0.3, 1.8, 0.62, 1.1, style === STYLE.horse ? WOOD : L.wall, style === STYLE.horse ? WOOD : L.wall, 0.08);
  // the forest people thatch their stables
  const rc = style === STYLE.forest ? tint("#d8b468", true) : roofOf(style);
  m.roof(-0.45, -0.3, 1.8, 1.1, 0.7, 1.15, rc, WOOD_D, 0.1);
  for (const x of [-1.05, -0.45, 0.15]) {
    m.box(x - 0.2, 0.08, 0.26, x + 0.2, 0.5, 0.27, WOOD_DD);
    m.box(x - 0.18, 0.1, 0.27, x + 0.18, 0.28, 0.29, WOOD_D);
  }
  // a horse looking out, and hay
  m.push().move(-0.45, 0.45, 0.32);
  m.block(0, 0, 0.1, 0.12, 0.18, hex("#8a5a30"));
  m.block(0, 0.12, 0.012, 0.05, 0.012, DARK, DARK, -0.0);
  m.pop();
  fence(m, 0.6, -0.8, 1.42, -0.8);
  fence(m, 1.42, -0.8, 1.42, 0.85);
  fence(m, 0.6, 0.85, 1.42, 0.85);
  m.ball(1.0, 0.1, -0.2, 0.17, HAY, 0.15, 21, 2, 7, 0.75);
  m.ball(0.9, 0.1, 0.4, 0.15, HAY, 0.15, 22, 2, 7, 0.75);
  m.block(1.1, 0.15, 0.3, 0.12, 0.14, WOOD, hex("#5aa0c8"));
  ageTrim(m, style, 1.8, 1.1, 1.15, age);
}

function workshop(m: Mesh, style: Style, age: number) {
  const L = look(style);
  m.block(-0.4, -0.25, 2.0, 0.08, 1.3, PLANK, PLANK);
  for (const x of [-1.3, -0.4, 0.5]) for (const z of [-0.8, 0.3]) m.block(x, z, 0.09, 0.9, 0.09, WOOD_D, WOOD_D, 0.08);
  m.box(-1.35, 0.08, -0.85, 0.55, 0.98, -0.78, L.wall);
  m.roof(-0.4, -0.25, 1.9, 1.2, 0.98, 1.35, roofOf(style), L.wall, 0.1);
  // a big wheel, a log on trestles and a crane
  m.push().move(-0.8, 0.28, 0.1).tipZ(Math.PI / 2);
  m.cyl(0, 0, -0.04, 0.04, 0.26, 0.26, 10, WOOD, WOOD_D);
  m.cyl(0, 0, -0.06, 0.06, 0.05, 0.05, 6, IRON, IRON);
  m.pop();
  for (const x of [-0.2, 0.25]) m.block(x, 0.05, 0.05, 0.25, 0.25, WOOD_DD);
  m.push().move(0.02, 0.3, 0.05).tipZ(Math.PI / 2);
  m.cyl(0, 0, -0.4, 0.4, 0.08, 0.08, 7, WOOD, PLANK);
  m.pop();
  m.block(1.2, -0.5, 0.08, 1.4, 0.08, WOOD_D);
  m.push().move(1.2, 1.35, -0.5).tipX(0.9);
  m.block(0, 0, 0.06, 0.06, 0.8, WOOD_D);
  m.pop();
  m.block(1.2, 0.05, 0.01, 0.6, 0.01, hex("#d8c090"), hex("#d8c090"), 0.75);
  crate(m, 1.2, 0.05, 0.2);
  logs(m, 1.1, 0.75, 3);
  ageTrim(m, style, 1.9, 1.2, 1.35, age);
}

function smithy(m: Mesh, style: Style, age: number) {
  m.push().move(-0.15, 0, -0.2);
  house(m, style, 1.5, 1.4, 1.3);
  m.pop();
  // the forge under a lean-to, glowing
  m.block(0.6, 0.35, 0.6, 0.08, 0.9, STONE_D, STONE_D);
  m.block(0.7, 0.2, 0.42, 0.42, 0.42, STONE, STONE, 0.08);
  m.block(0.7, 0.42, 0.26, 0.2, 0.06, DARK, DARK, 0.22);
  m.block(0.7, 0.44, 0.2, 0.12, 0.04, glow("#ff8a2a"), glow("#ffd060"), 0.24);
  m.block(0.7, 0.2, 0.32, 0.06, 0.32, glow("#ff7a2a"), glow("#ffb040"), 0.5);
  chimney(m, 0.7, 0.05, 0.5, 0.85, STONE);
  for (const z of [0.0, 0.75]) m.block(0.95, z, 0.06, 0.7, 0.06, WOOD_D, WOOD_D, 0.08);
  m.push().move(0.6, 0.78, 0.35).tipZ(-0.25);
  m.box(-0.38, 0, -0.45, 0.38, 0.04, 0.45, team(0.9));
  m.pop();
  // the anvil
  m.block(0.3, 0.6, 0.12, 0.16, 0.12, WOOD_DD);
  m.block(0.3, 0.6, 0.22, 0.08, 0.1, IRON, hex("#8a8e92"), 0.16);
  barrel(m, -0.75, 0.6, 0.9);
  ageTrim(m, style, 1.5, 1.4, 1.3, age);
}

/** A Storehouse; enlarged (`level` 1 to 3) it gains stock piled about it, a loft, then a hoist. */
function store(m: Mesh, style: Style, age: number, level = 0) {
  const L = look(style);
  // a loft under a higher roof, from the second enlarging
  const loft = level >= 2 ? 0.3 : 0;
  m.block(0, -0.15, 1.8, 0.1, 1.4, L.base, L.base);
  m.block(0, -0.25, 1.7, 0.7 + loft, 1.0, L.wall, L.wall, 0.1);
  // an open front under a deep roof
  for (const x of [-0.8, 0, 0.8]) m.block(x, 0.38, 0.08, 0.72 + loft, 0.08, WOOD_D, WOOD_D, 0.1);
  if (loft) {
    // the loft's floor along the front, and its door
    m.box(-0.85, 0.8, 0.32, 0.85, 0.86, 0.42, WOOD_D);
    m.box(-0.16, 0.88, 0.25, 0.16, 1.08, 0.27, DARK);
  }
  m.roof(0, -0.05, 1.8, 1.25, 0.82 + loft, 1.3 + loft, roofOf(style), L.wall, 0.08);
  if (level >= 1) {
    // more than fits inside: crates and sacks out in the yard
    crate(m, 0.8, 0.84, 0.2);
    crate(m, 0.8, 0.84, 0.15, 0.2);
    crate(m, 0.58, 0.9, 0.15);
    sack(m, -0.82, 0.86);
    sack(m, -0.66, 0.93, hex("#c8b078"));
  }
  if (level >= 2) {
    barrel(m, -0.9, 0.58, 0.9);
    barrel(m, 0.92, 0.55, 0.85);
    logs(m, 0.45, -0.9, 4);
    logs(m, -0.45, -0.9, 3);
  }
  if (level >= 3) {
    // a hoist over the loft door, a crate on its rope, and cut stone and gold waiting
    m.block(0, 0.5, 0.06, 0.06, 0.32, WOOD_D, WOOD_D, 1.12 + loft - 0.3);
    m.block(0, 0.64, 0.01, 0.34, 0.01, hex("#d8c8a0"), hex("#d8c8a0"), 0.78);
    crate(m, 0, 0.64, 0.14, 0.62);
    m.block(-0.35, 0.95, 0.22, 0.12, 0.14, hex("#b8b4a8"), hex("#cfcbc0"));
    m.block(-0.12, 0.97, 0.2, 0.12, 0.13, hex("#a9a59a"), hex("#c4c0b6"));
    m.block(-0.24, 0.96, 0.2, 0.1, 0.13, hex("#bdb9ae"), hex("#d4d0c6"), 0.12);
    m.ball(0.3, 0.06, 0.97, 0.08, GOLD, 0.25, 33, 2, 5, 0.8);
    m.ball(0.38, 0.05, 0.92, 0.06, GOLD, 0.25, 34, 2, 5, 0.8);
  }
  m.box(-0.75, 0.1, 0.25, 0.75, 0.75, 0.27, DARK);
  crate(m, -0.5, 0.4, 0.2, 0.1);
  crate(m, -0.25, 0.42, 0.18, 0.1);
  crate(m, -0.4, 0.4, 0.15, 0.3);
  sack(m, 0.25, 0.45);
  sack(m, 0.42, 0.4);
  barrel(m, 0.62, 0.48);
  barrel(m, 0.75, 0.7, 0.9);
  logs(m, -0.55, 0.75, 3);
  m.ball(0.35, 0.1, 0.72, 0.1, hex("#8a8a84"), 0.25, 31, 2, 5, 0.8);
  m.ball(0.5, 0.08, 0.8, 0.07, GOLD, 0.25, 32, 2, 5, 0.8);
  ageTrim(m, style, 1.7, 1.0, 1.3, age);
}

function tower(m: Mesh, style: Style) {
  m.block(0, 0, 1.4, 0.08, 1.4, STONE_D, STONE_D);
  if (style === STYLE.forest || style === STYLE.horse) {
    // a timber watchtower
    const top = 1.9;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      m.push().move(sx * 0.42, 0, sz * 0.42);
      m.block(0, 0, 0.1, top, 0.1, WOOD_D, WOOD);
      m.pop();
    }
    for (const y of [0.6, 1.25]) {
      m.box(-0.45, y, 0.4, 0.45, y + 0.05, 0.46, WOOD_DD);
      m.box(-0.45, y, -0.46, 0.45, y + 0.05, -0.4, WOOD_DD);
      m.box(0.4, y, -0.45, 0.46, y + 0.05, 0.45, WOOD_DD);
      m.box(-0.46, y, -0.45, -0.4, y + 0.05, 0.45, WOOD_DD);
    }
    m.block(0, 0, 1.1, 0.08, 1.1, PLANK, PLANK, top);
    for (let i = 0; i < 9; i++) {
      const t = i / 8;
      for (const [x, z] of [[-0.52 + t * 1.04, 0.52], [-0.52 + t * 1.04, -0.52], [0.52, -0.52 + t * 1.04], [-0.52, -0.52 + t * 1.04]] as const)
        m.block(x, z, 0.07, 0.32, 0.07, WOOD, PLANK, top + 0.08);
    }
    m.cyl(0, 0, top + 0.5, top + 1.05, 0.85, 0, 4, roofOf(style), null, Math.PI / 4);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.block(sx * 0.48, sz * 0.48, 0.06, 0.5, 0.06, WOOD_D, WOOD_D, top + 0.08);
    m.flag(0, 0, top + 1.0, 0.4, 0.26);
    return;
  }
  roundTower(m, 0, 0, 0.5, 2.0, style);
}

function farm(m: Mesh) {
  m.box(-0.96, 0, -0.96, 0.96, 0.05, 0.96, hex("#9a6a3c"), hex("#8a5c32"));
  for (let i = 0; i < 6; i++) {
    const z = -0.78 + i * 0.31;
    m.box(-0.84, 0.05, z - 0.07, 0.84, 0.09, z + 0.07, hex("#7a5228"), hex("#a87a44"));
    // tufts of ripening wheat, golden at the tips
    for (let k = 0; k < 10; k++) {
      const x = -0.8 + k * 0.175 + (i % 2) * 0.08;
      if (x > 0.84) continue;
      const hgt = 0.16 + hash(i, k, 9) * 0.08;
      const c = mixc(hex("#b8b048"), hex("#e8c65a"), hash(i, k, 4));
      m.cyl(x, z, 0.08, 0.08 + hgt * 0.6, 0.055, 0.045, 5, shade(c, 0.85), null, k);
      m.cyl(x, z, 0.08 + hgt * 0.6, 0.08 + hgt, 0.045, 0.0, 5, hex("#f2d56a"), null, k);
    }
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.block(sx * 0.93, sz * 0.93, 0.07, 0.2, 0.07, WOOD_D, team(1));
  // a scarecrow
  m.block(0.7, 0.85, 0.035, 0.5, 0.035, WOOD_DD, WOOD_DD, 0.05);
  m.block(0.7, 0.85, 0.32, 0.03, 0.03, WOOD_DD, WOOD_DD, 0.4);
  m.block(0.7, 0.85, 0.12, 0.16, 0.08, team(1), team(1), 0.3);
  m.ball(0.7, 0.53, 0.85, 0.05, HAY, 0.1, 5, 2, 5);
  m.cyl(0.7, 0.85, 0.56, 0.6, 0.1, 0.06, 6, hex("#c8a050"), hex("#c8a050"));
}

/**
 * A mine dug into a mountain's foot: a rocky hump with a timber-framed shaft mouth glowing with a
 * lamp, rails out to a cart, a headframe and winding wheel over it from the Town age (stone
 * shoring in the Castle age), and a heap of what it digs (ore: 1 gold, 2 stone).
 */
function mine(m: Mesh, age: number, ore: number) {
  const ROCK = hex("#7d7468");
  m.box(-0.96, 0, -0.96, 0.96, 0.04, 0.96, hex("#a08a66"), hex("#a8916c"));
  // the rock, heaped at the back
  m.ball(0, 0.15, -0.55, 0.62, ROCK, 0.3, 61, 3, 8, 0.75);
  m.ball(-0.55, 0.12, -0.45, 0.4, shade(ROCK, 0.9), 0.3, 62, 2, 7, 0.8);
  m.ball(0.55, 0.12, -0.5, 0.42, shade(ROCK, 1.08), 0.3, 63, 2, 7, 0.8);
  // the shaft mouth: dark, in a timber frame, a lamp inside
  m.box(-0.24, 0.04, -0.06, 0.24, 0.5, 0.02, hex("#1c1712"));
  m.block(-0.28, -0.02, 0.08, 0.56, 0.1, WOOD_D, WOOD_D, 0.04);
  m.block(0.28, -0.02, 0.08, 0.56, 0.1, WOOD_D, WOOD_D, 0.04);
  m.block(0, -0.02, 0.68, 0.09, 0.12, WOOD, WOOD, 0.56);
  m.ball(0, 0.3, 0.0, 0.05, hex("#ffcf6a"), 0, 64, 2, 5);
  if (age >= 3) {
    m.block(-0.4, -0.02, 0.12, 0.6, 0.14, hex("#a7a196"), hex("#c2bdb2"), 0.04);
    m.block(0.4, -0.02, 0.12, 0.6, 0.14, hex("#a7a196"), hex("#c2bdb2"), 0.04);
  }
  // rails out of the shaft, and a cart
  for (const x of [-0.11, 0.11]) m.box(x - 0.015, 0.04, 0.02, x + 0.015, 0.06, 0.9, hex("#4a3a2a"));
  for (let i = 0; i < 5; i++) m.block(0, 0.12 + i * 0.18, 0.34, 0.025, 0.06, WOOD_DD, WOOD_DD, 0.04);
  m.box(-0.15, 0.08, 0.5, 0.15, 0.22, 0.74, hex("#5a4a3a"), hex("#3a2e24"));
  for (const x of [-0.13, 0.13]) for (const z of [0.54, 0.7]) m.cyl(x, z, 0.04, 0.09, 0.05, 0.05, 6, hex("#2a2420"));
  // the headframe and its wheel
  if (age >= 2) {
    const H = 1.15;
    for (const x of [-0.32, 0.32]) {
      m.push().move(x, 0, 0.12);
      m.block(0, 0, 0.06, H, 0.06, WOOD, WOOD, 0.04);
      m.pop();
    }
    m.block(0, 0.12, 0.74, 0.07, 0.07, WOOD_D, WOOD_D, H);
    m.cyl(0, 0.12, H + 0.04, H + 0.1, 0.22, 0.22, 10, hex("#4a3422"), hex("#5a4230"));
    m.block(0, 0.12, 0.02, 0.5, 0.02, hex("#2a2420"), hex("#2a2420"), H - 0.45);
  }
  // its heap of ore
  const heap = ore === 1 ? hex("#6d5a3a") : hex("#b8b2a6");
  m.ball(0.62, 0.08, 0.55, 0.24, heap, 0.3, 65, 2, 6, 0.6);
  if (ore === 1) for (let i = 0; i < 6; i++) m.ball(0.62 + Math.cos(i * 1.7) * 0.14, 0.14 + hash(i, 2, 7) * 0.06, 0.55 + Math.sin(i * 1.7) * 0.12, 0.05, i % 2 ? GOLD : GOLD_D, 0.2, i + 66, 2, 4);
  else for (let i = 0; i < 4; i++) m.block(0.5 + (i % 2) * 0.22, 0.42 + Math.floor(i / 2) * 0.2, 0.14, 0.1, 0.12, hex("#c8c2b6"), hex("#dcd7cc"), 0.04 + (i > 1 ? 0.1 : 0));
  m.flag(-0.75, 0.75, 0.04, 0.7, 0.26);
}

/** a gold vein (glinting streaks in dark rock) or stone seam (a pale crack with broken stone), where a mine can go */
export function seamModel(gold: boolean): Mesh {
  const m = new Mesh();
  if (gold) {
    m.ball(0, 0.04, 0, 0.42, hex("#4b4238"), 0.3, 71, 2, 7, 0.3);
    for (let i = 0; i < 9; i++) {
      const t = i / 8 - 0.5;
      m.ball(t * 0.6, 0.11, Math.sin(i * 1.3) * 0.1, 0.045, i % 3 ? GOLD : GOLD_D, 0.1, i + 72, 2, 4, 0.6);
    }
  } else {
    m.ball(0, 0.02, 0, 0.44, hex("#7a7268"), 0.25, 81, 2, 7, 0.18);
    m.box(-0.38, 0.06, -0.03, 0.38, 0.075, 0.03, hex("#2e2a25"));
    m.box(-0.05, 0.06, -0.03, 0.03, 0.075, 0.26, hex("#2e2a25"));
    for (const [x, z, w] of [[-0.3, 0.2, 0.12], [0.25, -0.22, 0.14], [0.32, 0.18, 0.1]] as const) m.block(x, z, w, w * 0.6, w, hex("#bdb7aa"), hex("#dcd7cc"), 0.03);
  }
  return m;
}

function dock(m: Mesh, style: Style) {
  // planks over the water on posts, a shed, a crane and crates
  const y = 0.06;
  for (let i = 0; i < 9; i++) {
    const x = -0.92 + i * 0.23;
    m.box(x - 0.1, y - 0.05, -0.95, x + 0.1, y, 0.95, i % 2 ? PLANK : hex("#d4a872"));
  }
  for (const x of [-0.9, 0, 0.9]) for (const z of [-0.9, 0, 0.9]) m.cyl(x, z, -0.7, y + 0.05, 0.06, 0.06, 6, WOOD_D, WOOD);
  m.push().move(-0.45, y, -0.45);
  const L = look(style);
  m.block(0, 0, 0.8, 0.55, 0.7, style === STYLE.forest ? WOOD : L.wall, L.wall);
  m.roof(0, 0, 0.8, 0.7, 0.55, 0.85, roofOf(style), style === STYLE.forest ? WOOD : L.wall, 0.06);
  door(m, 0.15, 0.35, 0.16, 0.35);
  m.pop();
  m.block(0.65, -0.6, 0.08, 1.2, 0.08, WOOD_D, WOOD_D, y);
  m.push().move(0.65, y + 1.15, -0.6).tipX(-1.0);
  m.block(0, 0, 0.05, 0.05, 0.75, WOOD_D);
  m.pop();
  m.block(0.65, 0.0, 0.01, 0.55, 0.01, hex("#d8c090"), hex("#d8c090"), y + 0.62);
  crate(m, 0.65, 0.0, 0.16, y + 0.45);
  crate(m, 0.3, 0.55, 0.2, y);
  barrel(m, 0.6, 0.6);
  m.push().move(-0.3, y, 0.55);
  m.cyl(0, 0, 0, 0.06, 0.18, 0.18, 8, hex("#c8a060"), hex("#d8b070"));
  m.pop();
  m.flag(0.9, 0.9, y, 0.9, 0.3);
}

function market(m: Mesh, style: Style) {
  m.block(0, 0, 2.9, 0.06, 2.9, style === STYLE.stone || style === STYLE.sun ? hex("#d8d0bc") : hex("#c8aa7a"), style === STYLE.stone || style === STYLE.sun ? hex("#e2dac6") : hex("#d2b688"));
  m.push().move(0, 0.06, -0.85);
  house(m, style, 1.5, 1.1, 1.3, true);
  m.pop();
  const wares = [
    (x: number, z: number) => {
      for (let k = 0; k < 6; k++) m.ball(x - 0.2 + (k % 3) * 0.2, 0.47, z - 0.05 + Math.floor(k / 3) * 0.1, 0.05, k % 2 ? hex("#d23a2c") : hex("#7cba3c"), 0.1, k, 2, 5);
    },
    (x: number, z: number) => logs(m, x, z, 3),
    (x: number, z: number) => {
      m.ball(x - 0.12, 0.47, z, 0.09, STONE_D, 0.3, 4, 2, 5);
      for (let k = 0; k < 3; k++) m.ball(x + 0.08 + k * 0.08, 0.45, z, 0.04, GOLD, 0.1, k + 8, 2, 5);
    },
  ];
  for (let i = 0; i < 3; i++) {
    const x = -0.95 + i * 0.95;
    const z = 0.65;
    for (const [px, pz] of [[-0.35, -0.25], [0.35, -0.25], [-0.35, 0.25], [0.35, 0.25]] as const) m.block(x + px, z + pz, 0.05, 0.75, 0.05, WOOD_D, WOOD_D, 0.06);
    m.block(x, z + 0.1, 0.75, 0.32, 0.35, WOOD, PLANK, 0.06);
    if (i === 1) {
      m.push().move(x, 0.42, z + 0.1).size(1, 1, 1);
      logs(m, 0, 0, 3);
      m.pop();
    } else wares[i]!(x, z + 0.1);
    // a striped awning
    for (let k = 0; k < 5; k++) {
      const ax = x - 0.4 + k * 0.16;
      m.quad([ax, 0.86, z - 0.3], [ax + 0.16, 0.86, z - 0.3], [ax + 0.16, 0.74, z + 0.35], [ax, 0.74, z + 0.35], k % 2 ? hex("#f6ecd6") : team(1));
      m.quad([ax, 0.74, z + 0.35], [ax + 0.16, 0.74, z + 0.35], [ax + 0.16, 0.66, z + 0.38], [ax, 0.66, z + 0.38], k % 2 ? hex("#f6ecd6") : team(1));
    }
  }
  // a sign with scales, barrels and sacks
  m.block(1.25, -0.2, 0.06, 1.0, 0.06, WOOD_D);
  m.block(1.25, -0.05, 0.04, 0.04, 0.3, WOOD_D, WOOD_D, 0.95);
  m.block(1.25, 0.1, 0.03, 0.22, 0.22, hex("#e8d8b0"), hex("#e8d8b0"), 0.7);
  m.block(1.27, 0.1, 0.02, 0.1, 0.02, GOLD_D, GOLD_D, 0.75);
  barrel(m, -1.25, -0.2);
  sack(m, -1.25, 0.1);
  crate(m, 1.2, 0.5, 0.18);
}

function castle(m: Mesh, style: Style) {
  const sunny = style === STYLE.sun;
  const horse = style === STYLE.horse;
  const wall = sunny ? SANDSTONE : horse ? WOOD : STONE;
  const wallTop = sunny ? PLASTER : horse ? PLANK : STONE_L;
  m.block(0, 0, 3.95, 0.08, 3.95, hex("#b8a888"), hex("#c8b898"));
  // curtain walls
  const h = 1.05;
  const seg = (x0: number, z0: number, x1: number, z1: number) => {
    m.box(Math.min(x0, x1) - 0.16, 0.08, Math.min(z0, z1) - 0.16, Math.max(x0, x1) + 0.16, h, Math.max(z0, z1) + 0.16, wall, wallTop);
    if (horse) {
      const l = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.round(l / 0.16);
      for (let i = 0; i <= n; i++) {
        const x = x0 + ((x1 - x0) * i) / n;
        const z = z0 + ((z1 - z0) * i) / n;
        m.cyl(x, z, h, h + 0.16, 0.06, 0, 4, WOOD_D, null);
      }
    } else merlons(m, Math.min(x0, x1) - 0.12, Math.min(z0, z1) - 0.12, Math.max(x0, x1) + 0.12, Math.max(z0, z1) + 0.12, h, wallTop, 0.22, 0.11);
  };
  seg(-1.55, -1.55, 1.55, -1.55);
  seg(-1.55, -1.55, -1.55, 1.55);
  seg(1.55, -1.55, 1.55, 1.55);
  seg(-1.55, 1.55, -0.45, 1.55);
  seg(0.45, 1.55, 1.55, 1.55);
  // the gatehouse
  m.block(0, 1.55, 0.9, 1.35, 0.5, wall, wallTop, 0.08);
  m.box(-0.28, 0.08, 1.79, 0.28, 0.8, 1.82, DARK);
  m.cyl(0, 1.805, 0.8, 0.82, 0.28, 0.28, 8, DARK, DARK);
  for (let x = -0.22; x <= 0.23; x += 0.11) m.box(x - 0.015, 0.08, 1.81, x + 0.015, 0.95, 1.83, IRON);
  for (let y = 0.25; y < 0.9; y += 0.18) m.box(-0.27, y, 1.81, 0.27, y + 0.03, 1.83, IRON);
  if (!horse) merlons(m, -0.45, 1.3, 0.45, 1.8, 1.43, wallTop, 0.2, 0.11);
  else m.roof(0, 1.55, 0.9, 0.5, 1.43, 1.75, ROOF_FELT, WOOD, 0.06);
  banner(m, -0.3, 1.81, 1.3, 0.18, 0.34);
  banner(m, 0.3, 1.81, 1.3, 0.18, 0.34);
  // corner towers
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) roundTower(m, sx * 1.55, sz * 1.55, 0.36, 1.65, style, sz < 0 || sx > 0);
  // the keep
  if (sunny) {
    m.block(0, -0.3, 1.6, 1.8, 1.5, PLASTER, PLASTER, 0.08);
    m.block(0, -0.3, 1.7, 0.08, 1.6, TILE_BLUE, SANDSTONE, 1.88);
    m.cyl(0, -0.3, 1.96, 2.06, 0.6, 0.6, 12, SANDSTONE, SANDSTONE);
    m.ball(0, 2.06, -0.3, 0.58, DOME, 0, 11, 4, 12, 1.15);
    m.block(0, -0.3, 0.04, 0.4, 0.04, GOLD_D, GOLD, 2.7);
    m.ball(0, 3.12, -0.3, 0.07, GOLD, 0, 1, 2, 6);
    for (const x of [-0.45, 0, 0.45]) win(m, x, 1.2, 0.455, 0.12, 0.22, SANDSTONE);
  } else if (horse) {
    m.cyl(0, -0.3, 0.08, 1.4, 0.85, 0.85, 12, FELT, FELT);
    m.cyl(0, -0.3, 0.7, 0.85, 0.855, 0.855, 12, team(1), null);
    m.cyl(0, -0.3, 1.4, 2.6, 0.95, 0.12, 12, ROOF_FELT, null);
    m.flag(0, -0.3, 2.55, 0.7, 0.4);
  } else {
    m.block(0, -0.3, 1.5, 2.1, 1.4, STONE, STONE, 0.08);
    for (const x of [-0.4, 0.4]) win(m, x, 1.3, 0.405, 0.12, 0.22, STONE_D);
    win(m, 0, 0.7, 0.405, 0.12, 0.22, STONE_D);
    if (style === STYLE.stone) {
      merlons(m, -0.8, -1.05, 0.8, 0.45, 2.18, STONE_L, 0.24, 0.14);
      m.block(0, -0.3, 1.6, 0.1, 1.5, STONE_L, STONE_L, 2.08);
      m.flag(0, -0.3, 2.18, 0.8, 0.45);
    } else {
      m.roof(0, -0.3, 1.5, 1.4, 2.18, 3.0, ROOF_FOREST, STONE, 0.1);
      m.flag(0.7, -0.3, 2.9, 0.45, 0.3);
    }
    banner(m, 0, 0.42, 1.95, 0.4, 0.62);
  }
}

/** one piece of wall: a post with arms out to the linked neighbours (north, east, south, west) */
function wallPiece(m: Mesh, kind: BuildingKind, links: number) {
  const stone = kind === "wall";
  const arms: [number, number][] = [];
  if (links & 1) arms.push([0, -1]);
  if (links & 2) arms.push([1, 0]);
  if (links & 4) arms.push([0, 1]);
  if (links & 8) arms.push([-1, 0]);
  if (stone) {
    const h = 0.95;
    m.block(0, 0, 0.42, h + 0.05, 0.42, STONE, STONE_L);
    m.block(0, 0, 0.46, 0.12, 0.46, STONE_D, STONE_D);
    merlons(m, -0.2, -0.2, 0.2, 0.2, h + 0.05, STONE_L, 0.2, 0.1);
    for (const [dx, dz] of arms) {
      const x0 = dx < 0 ? -0.5 : dx > 0 ? 0 : -0.17;
      const x1 = dx > 0 ? 0.5 : dx < 0 ? 0 : 0.17;
      const z0 = dz < 0 ? -0.5 : dz > 0 ? 0 : -0.17;
      const z1 = dz > 0 ? 0.5 : dz < 0 ? 0 : 0.17;
      m.box(x0, 0, z0, x1, h, z1, STONE, STONE_L);
      const cx = (x0 + x1) / 2;
      const cz = (z0 + z1) / 2;
      for (const s of [-1, 1]) {
        if (dx) m.block(cx, cz + s * 0.12, 0.12, 0.12, 0.08, STONE_L, STONE_L, h);
        else m.block(cx + s * 0.12, cz, 0.08, 0.12, 0.12, STONE_L, STONE_L, h);
      }
    }
    return;
  }
  // palisade: sharpened stakes
  const stake = (x: number, z: number, s: number) => {
    const hh = 0.68 + hash(Math.round(x * 50), Math.round(z * 50), 3) * 0.1;
    m.cyl(x, z, 0, hh, 0.06 * s, 0.06 * s, 5, WOOD, null);
    m.cyl(x, z, hh, hh + 0.12, 0.06 * s, 0, 5, PLANK, null);
  };
  stake(0, 0, 1.15);
  for (const [dx, dz] of arms) for (const t of [0.17, 0.33, 0.48]) stake(dx * t, dz * t, 1);
  if (arms.length) {
    for (const [dx, dz] of arms) {
      const x0 = Math.min(0, dx * 0.5), x1 = Math.max(0, dx * 0.5), z0 = Math.min(0, dz * 0.5), z1 = Math.max(0, dz * 0.5);
      m.box(x0 - (dx ? 0 : 0.07), 0.38, z0 - (dz ? 0 : 0.07), x1 + (dx ? 0 : 0.07), 0.44, z1 + (dz ? 0 : 0.07), WOOD_DD);
    }
  }
}

function gate(m: Mesh, links: number, style: Style) {
  // a gate across a wall: runs east-west unless the wall runs north-south
  const ns = (links & 5) !== 0 && (links & 10) === 0;
  m.push();
  if (ns) m.turn(Math.PI / 2);
  for (const sx of [-1, 1]) {
    m.block(sx * 0.42, 0, 0.2, 1.15, 0.36, style === STYLE.forest || style === STYLE.horse ? WOOD_D : STONE, style === STYLE.forest || style === STYLE.horse ? PLANK : STONE_L);
  }
  m.box(-0.5, 1.0, -0.18, 0.5, 1.15, 0.18, style === STYLE.forest || style === STYLE.horse ? WOOD_D : STONE);
  for (let i = 0; i < 6; i++) {
    const x = -0.3 + i * 0.12;
    m.box(x - 0.05, 0, -0.04, x + 0.05, 0.9, 0.04, i % 2 ? WOOD : WOOD_D);
  }
  for (const y of [0.25, 0.65]) m.box(-0.32, y, -0.06, 0.32, y + 0.05, 0.06, IRON);
  m.flag(-0.42, 0, 1.15, 0.4, 0.26);
  m.pop();
}

// ── construction ──────────────────────────────────────────────────────────────────────
/** poles and planks round a building going up */
export function scaffold(w: number, d: number, h: number) {
  const m = new Mesh();
  const x = w / 2 - 0.08;
  const z = d / 2 - 0.08;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.block(sx * x, sz * z, 0.05, h, 0.05, PLANK, PLANK);
  for (let y = 0.35; y < h; y += 0.45) {
    m.box(-x, y, z - 0.03, x, y + 0.04, z + 0.03, WOOD);
    m.box(-x, y, -z - 0.03, x, y + 0.04, -z + 0.03, WOOD);
    m.box(x - 0.03, y, -z, x + 0.03, y + 0.04, z, WOOD);
    m.box(-x - 0.03, y, -z, -x + 0.03, y + 0.04, z, WOOD);
  }
  m.box(-w / 2 + 0.05, 0, -d / 2 + 0.05, w / 2 - 0.05, 0.03, d / 2 - 0.05, hex("#b89a6a"));
  logs(m, w / 2 - 0.3, d / 2 - 0.15, 2);
  return m;
}

/**
 * The ground in front of a building, by age: a trodden earth yard with a sack or two in the first, a
 * gravel path with a banner pole in the second, a cobbled forecourt with lamp posts and planters in the third.
 */
// ── each people's yard ─────────────────────────────────────────────────────────────
const TERRACOTTA = hex("#c9713a");
const FROND = keep("#4f9a3a");
const FROND_L = keep("#7cba4a");
/** a palm: a leaning, ringed trunk and a crown of drooping fronds */
function palm(m: Mesh, x: number, z: number, h: number, lean: number, seed: number) {
  const n = 5;
  for (let i = 0; i < n; i++) {
    const t0 = i / n;
    const t1 = (i + 1) / n;
    const cx = x + lean * t0 * t0 * h;
    m.cyl(cx, z, h * t0, h * t1 + 0.01, 0.045 - t0 * 0.012, 0.04 - t1 * 0.012, 6, i % 2 ? hex("#9a7a52") : hex("#86683f"), null);
  }
  const tx = x + lean * h;
  const top: [number, number, number] = [tx, h + 0.02, z];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + seed;
    const c = Math.cos(a);
    const sn = Math.sin(a);
    const mid: [number, number, number] = [tx + c * 0.17, h + 0.06, z + sn * 0.17];
    const tip: [number, number, number] = [tx + c * 0.36, h - 0.1, z + sn * 0.36];
    const w = 0.07;
    const l: [number, number, number] = [mid[0] - sn * w, mid[1], mid[2] + c * w];
    const r: [number, number, number] = [mid[0] + sn * w, mid[1], mid[2] - c * w];
    m.tri(top, l, r, k % 2 ? FROND : FROND_L);
    m.tri(l, tip, r, k % 2 ? FROND_L : FROND);
  }
  m.ball(tx + 0.04, h - 0.03, z + 0.03, 0.035, hex("#6a4a24"), 0, seed * 9, 2, 5);
  m.ball(tx - 0.03, h - 0.04, z + 0.04, 0.032, hex("#7a5a2c"), 0, seed * 7, 2, 5);
}
/** a terracotta jar, with greenery or flowers growing out of it */
function jar(m: Mesh, x: number, z: number, r: number, bloom: number) {
  m.ball(x, r * 1.05, z, r, TERRACOTTA, 0, x * 13, 2, 7, 1.15);
  m.cyl(x, z, r * 1.9, r * 2.3, r * 0.45, r * 0.55, 7, shade(TERRACOTTA, 0.9), hex("#5a3a1e"));
  m.box(x - r * 1.0, r * 0.9, z + r * 0.86, x + r * 1.0, r * 1.05, z + r * 0.9, TILE_BLUE);
  m.ball(x, r * 2.5, z, r * 0.75, keep("#5a9a3a"), 0.2, x * 7, 2, 6);
  if (bloom >= 0) for (let k = 0; k < 3; k++) m.ball(x + Math.cos(k * 2.1) * r * 0.5, r * 2.75, z + Math.sin(k * 2.1) * r * 0.5, r * 0.22, FLOWERS[(bloom + k) % FLOWERS.length]!, 0, k, 1, 4);
}
/** a row of little triangular flags hung on a sagging cord between two poles, in the owner's colour and bright ones */
function flagString(m: Mesh, x0: number, z0: number, x1: number, z1: number, y: number) {
  for (const [x, z] of [[x0, z0], [x1, z1]] as const) {
    m.cyl(x, z, 0, y + 0.06, 0.02, 0.016, 5, WOOD_D, null);
    m.ball(x, y + 0.08, z, 0.025, GOLD_D, 0, 1, 1, 4);
  }
  const n = Math.max(4, Math.round(Math.hypot(x1 - x0, z1 - z0) / 0.12));
  const cols = [team(1), hex("#f4e9d0"), hex("#e8b040"), team(0.9), hex("#3f9aa8"), hex("#c8462c")];
  for (let i = 0; i < n; i++) {
    const t0 = (i + 0.15) / n;
    const t1 = (i + 0.85) / n;
    const sag = (t: number) => y - 0.12 * 4 * t * (1 - t);
    const a: [number, number, number] = [x0 + (x1 - x0) * t0, sag(t0), z0 + (z1 - z0) * t0];
    const b: [number, number, number] = [x0 + (x1 - x0) * t1, sag(t1), z0 + (z1 - z0) * t1];
    const c: [number, number, number] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.09, (a[2] + b[2]) / 2];
    m.tri(a, b, c, cols[i % cols.length]!);
    m.tri(b, a, c, cols[i % cols.length]!);
  }
}
/** a heraldic kite shield in the owner's colour, gold-rimmed with a pale chevron, on a post */
function shieldPost(m: Mesh, x: number, z: number, h: number) {
  m.cyl(x, z, 0, h, 0.025, 0.022, 5, WOOD_DD, null);
  const y = h - 0.05;
  const f = z + 0.03;
  m.quad([x - 0.11, y + 0.1, f], [x + 0.11, y + 0.1, f], [x + 0.11, y - 0.05, f], [x - 0.11, y - 0.05, f], GOLD_D);
  m.tri([x - 0.11, y - 0.05, f], [x + 0.11, y - 0.05, f], [x, y - 0.22, f], GOLD_D);
  m.quad([x - 0.09, y + 0.08, f + 0.005], [x + 0.09, y + 0.08, f + 0.005], [x + 0.09, y - 0.05, f + 0.005], [x - 0.09, y - 0.05, f + 0.005], team(1));
  m.tri([x - 0.09, y - 0.05, f + 0.005], [x + 0.09, y - 0.05, f + 0.005], [x, y - 0.19, f + 0.005], team(1));
  m.tri([x - 0.09, y - 0.03, f + 0.01], [x + 0.09, y - 0.03, f + 0.01], [x, y + 0.05, f + 0.01], STONE_L);
  m.tri([x - 0.09, y - 0.07, f + 0.01], [x + 0.09, y - 0.07, f + 0.01], [x, y + 0.01, f + 0.01], team(1));
}
/** an iron brazier with a fire burning in it */
function brazier(m: Mesh, x: number, z: number) {
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    m.box(x + Math.cos(a) * 0.06 - 0.01, 0, z + Math.sin(a) * 0.06 - 0.01, x + Math.cos(a) * 0.06 + 0.01, 0.26, z + Math.sin(a) * 0.06 + 0.01, IRON);
  }
  m.cyl(x, z, 0.24, 0.32, 0.06, 0.1, 7, IRON, DARK);
  m.ball(x, 0.33, z, 0.07, glow("#ff9a3a"), 0, 3, 2, 6, 1.3);
  m.ball(x, 0.38, z, 0.04, glow("#ffd86a"), 0, 4, 2, 5, 1.4);
}
/** a stack of split logs, lying along x */
function woodpile(m: Mesh, x: number, z: number, n: number) {
  for (let i = 0; i < n; i++) {
    const row = i < 3 ? 0 : 1;
    const k = row ? i - 3 : i;
    m.push().move(x, 0.045 + row * 0.075, z - 0.08 + k * 0.08 + row * 0.04).tipZ(Math.PI / 2);
    m.cyl(0, 0, -0.16, 0.16, 0.042, 0.042, 6, i % 2 ? WOOD : WOOD_D, PLANK);
    m.pop();
  }
}
/** a little bed of flowers edged with stones */
function flowerBed(m: Mesh, x: number, z: number, w: number, seed: number) {
  m.box(x - w / 2, 0, z - 0.08, x + w / 2, 0.05, z + 0.08, hex("#6e4a2c"), hex("#7a5232"));
  const n = Math.max(3, Math.round(w / 0.07));
  for (let i = 0; i < n; i++) {
    const fx = x - w / 2 + (i + 0.5) * (w / n);
    m.ball(fx, 0.08, z + (i % 2 ? 0.03 : -0.03), 0.04, LEAF, 0.2, i + seed, 1, 5);
    m.ball(fx, 0.12, z + (i % 2 ? 0.03 : -0.03), 0.025, FLOWERS[(i + seed) % FLOWERS.length]!, 0, i, 1, 4);
  }
}
/** a horse-tail standard: a tall pole with a gold finial, a dark tassel and a ribbon of the owner's colour */
function standard(m: Mesh, x: number, z: number, h: number) {
  m.cyl(x, z, 0, h, 0.022, 0.018, 5, WOOD_DD, null);
  m.cyl(x, z, h, h + 0.12, 0.035, 0.0, 6, GOLD, null);
  m.cyl(x, z, h - 0.26, h - 0.02, 0.07, 0.03, 7, hex("#2e2420"), null);
  m.box(x + 0.02, h - 0.3, z - 0.005, x + 0.06, h - 0.05, z + 0.005, team(1));
}

/**
 * The ground in front of a building, by age and by people. First age: a trodden earth yard. Later a
 * path to the door and, in the third age, a forecourt. Each people dresses it its own way: Forest Folk
 * with woodpiles, flower beds and lanterns; Stone Holds with flagstones, heraldic shields and braziers;
 * Horse Clans with strings of flags and horse-tail standards; Sun Harbor with blue tiles, palms and jars.
 */
function grounds(m: Mesh, kind: BuildingKind, style: Style) {
  const spec = BUILDINGS[kind];
  const W = spec.w;
  const H = spec.h;
  const fz = H / 2;
  const y = 0.045;
  const big = W >= 3;
  if (AGE === 1) {
    const earth = hex("#b89c6c");
    for (let i = 0; i < 4; i++) {
      const x = -W * 0.3 + hash(i, W, 31) * W * 0.6;
      const ew = 0.35 + hash(i, H, 32) * 0.4;
      m.box(x - ew / 2, 0, fz - 0.42 + hash(i, 1, 33) * 0.08, x + ew / 2, y - i * 0.002, fz - 0.03, shade(earth, 0.94 + i * 0.03));
    }
    m.box(-0.2, 0, fz - 0.5, 0.2, y + 0.002, fz - 0.02, shade(earth, 0.9));
    // a sack by the door, and a strip of the owner's cloth tied to a stick
    m.ball(W / 2 - 0.25, 0.08, fz - 0.15, 0.08, hex("#d8c49a"), 0.1, kind.length, 2, 6, 1.2);
    m.cyl(W / 2 - 0.12, fz - 0.1, 0, 0.6, 0.018, 0.014, 5, WOOD_D, null);
    m.tri([W / 2 - 0.12, 0.58, fz - 0.1], [W / 2 + 0.08, 0.52, fz - 0.1], [W / 2 - 0.12, 0.44, fz - 0.1], team(1));
    // and something of each people's own on the other side
    const lx = -W / 2 + 0.24;
    if (style === STYLE.forest) woodpile(m, lx, fz - 0.2, 3);
    else if (style === STYLE.stone) for (let i = 0; i < 3; i++) m.block(lx + (i % 2) * 0.1 - 0.05, fz - 0.18 + (i > 1 ? 0 : 0.0), 0.12, 0.08, 0.1, i % 2 ? STONE_L : STONE, STONE_L, i > 1 ? 0.08 : 0);
    else if (style === STYLE.horse) {
      // a hitching rail
      for (const dx of [-0.12, 0.12]) m.cyl(lx + dx, fz - 0.16, 0, 0.24, 0.018, 0.016, 5, WOOD_D, null);
      m.box(lx - 0.15, 0.2, fz - 0.175, lx + 0.15, 0.23, fz - 0.145, WOOD);
    } else jar(m, lx, fz - 0.18, 0.07, -1);
    return;
  }
  // a path out from the door: bark and earth, flagstones, trodden ground with a rug, or blue and white tiles
  if (style === STYLE.sun) {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        const c = (i + j) % 2 ? TILE_BLUE : hex("#f4efe2");
        m.box(-0.2 + j * 0.135, 0, fz - 0.55 + i * 0.135, -0.2 + (j + 1) * 0.135 - 0.006, y + 0.004, fz - 0.55 + (i + 1) * 0.135 - 0.006, c, c);
      }
  } else if (style === STYLE.horse) {
    m.box(-0.2, 0, fz - 0.55, 0.2, y + 0.002, fz - 0.01, hex("#b89c6c"), hex("#b89c6c"));
    // a rug laid out before the door, in the owner's colour with a pale border
    m.box(-0.17, 0, fz - 0.46, 0.17, y + 0.008, fz - 0.12, hex("#f0e2c0"), hex("#f0e2c0"));
    m.box(-0.14, 0, fz - 0.43, 0.14, y + 0.012, fz - 0.15, team(1), team(1));
    m.box(-0.06, 0, fz - 0.34, 0.06, y + 0.016, fz - 0.24, GOLD_D, GOLD_D);
  } else if (style === STYLE.stone) {
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const c = hash(i, j, 41) < 0.5 ? STONE : STONE_L;
        m.box(-0.2 + j * 0.2 + 0.01, 0, fz - 0.55 + i * 0.135 + (j ? 0.06 : 0), -0.2 + (j + 1) * 0.2 - 0.01, y + 0.006, Math.min(fz - 0.01, fz - 0.55 + (i + 1) * 0.135 - 0.01 + (j ? 0.06 : 0)), c, c);
      }
  } else {
    const pathC = AGE >= 3 ? STONE_L : hex("#c8b48e");
    m.box(-0.2, 0, fz - 0.55, 0.2, y + 0.004, fz - 0.01, pathC, pathC);
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) {
      const z = fz - 0.5 + i * 0.13;
      m.box(sx * 0.22 - 0.03, 0, z, sx * 0.22 + 0.03, y + 0.02, z + 0.1, i % 2 ? STONE_D : STONE);
    }
  }
  const lx = -W / 2 + 0.24;
  if (AGE === 2) {
    // the people's mark at one front corner, and something of its life at the other
    const x = W / 2 - 0.16;
    if (style === STYLE.forest) {
      m.cyl(x, fz - 0.14, 0, 0.95, 0.025, 0.02, 5, WOOD_D, null);
      m.box(x - 0.005, 0.5, fz - 0.14, x + 0.25, 0.9, fz - 0.13, team(1));
      m.box(x - 0.005, 0.5, fz - 0.135, x + 0.25, 0.53, fz - 0.125, GOLD_D);
      woodpile(m, lx, fz - 0.2, big ? 5 : 3);
      flowerBed(m, -0.42, fz - 0.12, 0.3, W);
    } else if (style === STYLE.stone) {
      shieldPost(m, x, fz - 0.14, 0.62);
      brazier(m, lx, fz - 0.18);
    } else if (style === STYLE.horse) {
      standard(m, x, fz - 0.14, 1.0);
      flagString(m, lx - 0.05, fz - 0.12, -0.3, fz - 0.12, 0.5);
    } else {
      palm(m, x - 0.04, fz - 0.16, 0.95, 0.12, W);
      jar(m, lx, fz - 0.16, 0.07, W);
    }
    return;
  }
  // the third age: a forecourt across the front, and each people's finest
  const cw = W - 0.12;
  const n = Math.max(6, Math.round(cw / 0.16));
  for (let i = 0; i < n; i++)
    for (let j = 0; j < 3; j++) {
      const x0 = -cw / 2 + (cw * i) / n;
      const z0 = fz - 0.48 + j * 0.15 + (i % 2) * 0.04;
      const c = style === STYLE.sun ? ((i + j) % 2 ? TILE_BLUE : hex("#f4efe2")) : style === STYLE.horse ? (hash(i, j, 5) < 0.5 ? hex("#c8ac7c") : hex("#d4ba8a")) : hash(i, j, W * 7 + H) < 0.5 ? STONE : STONE_L;
      m.box(x0 + 0.008, 0, z0, x0 + cw / n - 0.008, y + 0.006, Math.min(fz - 0.02, z0 + 0.14), c, c);
    }
  m.box(-cw / 2, 0, fz - 0.05, cw / 2, y + 0.02, fz - 0.01, STONE_D, STONE_D);
  for (const sx of [-1, 1]) {
    const x = sx * (W / 2 - 0.14);
    if (style === STYLE.stone) brazier(m, x, fz - 0.12);
    else if (style === STYLE.horse) standard(m, x, fz - 0.12, 1.15);
    else if (style === STYLE.sun) palm(m, x, fz - 0.14, 1.05, sx * 0.1, W + sx);
    else {
      // a lantern on a carved wooden post
      m.cyl(x, fz - 0.12, 0, 0.62, 0.03, 0.025, 6, WOOD_DD, null);
      m.block(x, fz - 0.12, 0.09, 0.11, 0.09, glow("#ffc65a"), glow("#ffe9a8"), 0.6);
      m.cyl(x, fz - 0.12, 0.71, 0.8, 0.08, 0.0, 4, ROOF_FOREST, null, Math.PI / 4);
    }
    const px = sx * (W / 2 - 0.38);
    if (style === STYLE.sun) jar(m, px, fz - 0.14, 0.075, W + (sx > 0 ? 2 : 0));
    else if (style === STYLE.forest) flowerBed(m, px, fz - 0.14, 0.24, W + sx);
    else if (style === STYLE.stone) shieldPost(m, px, fz - 0.16, 0.5);
    else {
      m.cyl(px, fz - 0.14, 0, 0.1, 0.07, 0.08, 6, hex("#a8643a"), hex("#5a3a1e"));
      m.ball(px, 0.2, fz - 0.14, 0.1, hex("#4f8a3a"), 0.1, 3, 2, 7);
    }
  }
  if (style === STYLE.horse) flagString(m, -W / 2 + 0.14, fz - 0.1, W / 2 - 0.14, fz - 0.1, 0.92);
}

/** A building of any kind, for a people, in an age; walls also by which neighbours they join, a Storehouse by how often it was enlarged. */
export function buildingModel(kind: BuildingKind, style: Style, age: number, links = 0): Mesh {
  setAge(age);
  try {
    return makeBuilding(kind, style, age, links);
  } finally {
    setAge(2);
  }
}
function makeBuilding(kind: BuildingKind, style: Style, age: number, links: number): Mesh {
  const m = new Mesh();
  if (!BUILDINGS[kind].wall && !BUILDINGS[kind].bridge && kind !== "farm" && kind !== "dock" && kind !== "tower" && kind !== "mine") grounds(m, kind, style);
  switch (kind) {
    case "town": hall(m, style, age); break;
    case "house": house(m, style, 1.75, 1.6, 1.3); ageTrim(m, style, 1.75, 1.6, 1.3, age); break;
    case "manor": house(m, style, 1.9, 1.8, 1.75, true); ageTrim(m, style, 1.9, 1.8, 1.75, age); break;
    case "barracks": barracks(m, style, age); break;
    case "range": range(m, style, age); break;
    case "stable": stable(m, style, age); break;
    case "workshop": workshop(m, style, age); break;
    case "smithy": smithy(m, style, age); break;
    case "store": store(m, style, age, links); break;
    case "tower": tower(m, style); break;
    case "farm": farm(m); break;
    case "mine": mine(m, age, links); break;
    case "dock": dock(m, style); break;
    case "market": market(m, style); break;
    case "castle": castle(m, style); break;
    case "gate": gate(m, links, style); break;
    case "bridge": bridgePiece(m, style, links); break;
    default: wallPiece(m, kind, links);
  }
  return m;
}

/** how high a bridge's deck is, for the people walking on it */
export const BRIDGE_DECK = 0.09;

/**
 * One tile of bridge over the water, running between the sides it joins (links: 1 up, 2 right, 4 down,
 * 8 left; shore or more bridge). First age: planks on stakes with rope rails. Second: a timber trestle
 * with braced piles, railings and a lamp. Third: a stone arch with parapets, a lamp and the owner's banner.
 */
function bridgePiece(m: Mesh, style: Style, links: number) {
  const across = (links & 10) !== 0 && (links & 5) === 0;
  m.push().turn(across ? 0 : Math.PI / 2);
  const D = BRIDGE_DECK;
  const wet = hex("#4a3424");
  // where an end meets the shore, a landing runs up onto the bank (turned with the bridge: +x is right or down)
  const ends = across ? [[(links & 32) !== 0, 1], [(links & 128) !== 0, -1]] : [[(links & 64) !== 0, 1], [(links & 16) !== 0, -1]];
  for (const [onShore, sx] of ends as [boolean, number][]) {
    if (!onShore) continue;
    const x0 = sx * 0.5;
    const x1 = sx * 0.95;
    const c = AGE >= 3 ? (style === STYLE.sun ? SANDSTONE : STONE) : AGE >= 2 ? hex("#9a6a38") : hex("#b38a52");
    // a slab sloping from the deck down into the bank, with a footing under it
    m.quad(sx > 0 ? [x0, D, 0.36] : [x1, -0.02, 0.36], sx > 0 ? [x1, -0.02, 0.36] : [x0, D, 0.36], sx > 0 ? [x1, -0.02, -0.36] : [x0, D, -0.36], sx > 0 ? [x0, D, -0.36] : [x1, -0.02, -0.36], c);
    for (const sz of [-1, 1]) m.tri(sz > 0 ? [x0, D, 0.36] : [x0, D, -0.36], [x0, -0.2, sz * 0.36], sz > 0 ? [x1, -0.02, 0.36] : [x1, -0.02, -0.36], shade(c, 0.8));
    m.box(Math.min(x0, x1) - 0.02, -0.5, -0.38, Math.max(x0, x1) - (sx > 0 ? 0.2 : -0.2), -0.02, 0.38, AGE >= 3 ? shade(c, 0.85) : STONE_D);
  }
  if (AGE >= 3) {
    const st = style === STYLE.sun ? SANDSTONE : STONE;
    const stL = style === STYLE.sun ? PLASTER : STONE_L;
    // the deck, paved
    m.box(-0.5, D - 0.1, -0.38, 0.5, D, 0.38, st, st);
    for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
      const x0 = -0.5 + i * (1 / 6) + (j % 2) * 0.04;
      const c = hash(i, j, 77) < 0.5 ? st : stL;
      m.box(Math.max(-0.5, x0 + 0.006), D, -0.3 + j * 0.15 + 0.006, Math.min(0.5, x0 + 1 / 6 - 0.006), D + 0.008, -0.3 + (j + 1) * 0.15 - 0.006, c, c);
    }
    // the arch beneath: piers at the tile's ends, and stones curving between them
    for (const sx of [-1, 1]) m.box(sx * 0.5 - (sx > 0 ? 0.12 : 0), -0.7, -0.38, sx * 0.5 + (sx < 0 ? 0.12 : 0), D - 0.1, 0.38, shade(st, 0.85), st);
    const n = 7;
    for (let i = 0; i < n; i++) {
      const a0 = Math.PI * (i / n);
      const a1 = Math.PI * ((i + 1) / n);
      const r = 0.38;
      const x0 = -Math.cos(a0) * r;
      const x1 = -Math.cos(a1) * r;
      const y0 = -0.18 + Math.sin(a0) * 0.22;
      const y1 = -0.18 + Math.sin(a1) * 0.22;
      for (const z of [-0.38, 0.38]) {
        const zi = z > 0 ? 0.381 : -0.381;
        const face = z > 0 ? 1 : -1;
        // the wall above the arch, down to the curve
        m.quad(face > 0 ? [x0, y0, zi] : [x1, y1, zi], face > 0 ? [x1, y1, zi] : [x0, y0, zi], face > 0 ? [x1, D - 0.1, zi] : [x0, D - 0.1, zi], face > 0 ? [x0, D - 0.1, zi] : [x1, D - 0.1, zi], st);
        // the ring of shaped stones along the curve
        m.quad(face > 0 ? [x0, y0 - 0.05, zi + face * 0.004] : [x1, y1 - 0.05, zi + face * 0.004], face > 0 ? [x1, y1 - 0.05, zi + face * 0.004] : [x0, y0 - 0.05, zi + face * 0.004], face > 0 ? [x1, y1, zi + face * 0.004] : [x0, y0, zi + face * 0.004], face > 0 ? [x0, y0, zi + face * 0.004] : [x1, y1, zi + face * 0.004], i % 2 ? stL : shade(st, 0.92));
      }
      // the arch's underside
      m.quad([x1, y1, -0.38], [x0, y0, -0.38], [x0, y0, 0.38], [x1, y1, 0.38], shade(st, 0.7));
    }
    // parapets with a coping
    for (const sz of [-1, 1]) {
      m.box(-0.5, D, sz * 0.38 - 0.05, 0.5, D + 0.16, sz * 0.38 + 0.05, st, st);
      m.box(-0.5, D + 0.16, sz * 0.38 - 0.065, 0.5, D + 0.2, sz * 0.38 + 0.065, stL, stL);
    }
    // a lamp on one side, the owner's banner hanging on the other
    m.cyl(0, 0.38, D + 0.2, D + 0.52, 0.02, 0.018, 6, DARK, null);
    m.block(0, 0.38, 0.08, 0.1, 0.08, glow("#ffc65a"), glow("#ffe9a8"), D + 0.5);
    m.box(-0.1, D - 0.12, -0.45, 0.1, D + 0.16, -0.435, team(1), team(1));
    m.box(-0.1, D + 0.13, -0.452, 0.1, D + 0.16, -0.43, GOLD, GOLD);
  } else {
    const deck = AGE >= 2 ? hex("#9a6a38") : hex("#b38a52");
    // piles driven into the bed, and beams along under the deck
    const piles: [number, number][] = AGE >= 2 ? [[-0.42, -0.34], [-0.42, 0.34], [0.42, -0.34], [0.42, 0.34], [0, -0.34], [0, 0.34]] : [[-0.4, -0.32], [-0.4, 0.32], [0.4, -0.32], [0.4, 0.32]];
    for (const [x, z] of piles) m.cyl(x, z, -0.75, D - 0.03, AGE >= 2 ? 0.05 : 0.04, AGE >= 2 ? 0.05 : 0.035, 6, wet, WOOD_D);
    if (AGE >= 2) {
      // cross braces between the piles on each side
      for (const sz of [-1, 1])
        for (const sx of [-1, 1]) {
          m.push().move(sx * 0.21, -0.12, sz * 0.35).tipZ(sx * 0.95);
          m.box(-0.015, -0.24, -0.012, 0.015, 0.24, 0.012, WOOD_D);
          m.pop();
        }
    }
    for (const sz of [-1, 1]) m.box(-0.5, D - 0.07, sz * 0.3 - 0.035, 0.5, D - 0.02, sz * 0.3 + 0.035, WOOD_DD);
    // planks across, each a little different
    const n = 8;
    for (let i = 0; i < n; i++) {
      const x0 = -0.5 + i / n;
      const c = shade(deck, 0.9 + hash(i, AGE, 5) * 0.18);
      const lift = hash(i, 3, 8) * 0.008;
      m.box(x0 + 0.008, D - 0.025, -0.37 - (i % 2) * 0.02, x0 + 1 / n - 0.008, D + lift, 0.37 + ((i + 1) % 2) * 0.02, c, c);
    }
    if (AGE >= 2) {
      // timber railings on posts, a lamp, and a post capped in the owner's colour
      for (const sz of [-1, 1]) {
        for (const x of [-0.45, 0, 0.45]) m.box(x - 0.025, D, sz * 0.36 - 0.025, x + 0.025, D + 0.3, sz * 0.36 + 0.025, WOOD_D, WOOD);
        m.box(-0.5, D + 0.25, sz * 0.36 - 0.02, 0.5, D + 0.29, sz * 0.36 + 0.02, WOOD, PLANK);
        m.box(-0.5, D + 0.12, sz * 0.36 - 0.015, 0.5, D + 0.15, sz * 0.36 + 0.015, WOOD_D);
      }
      m.box(-0.03, D + 0.3, 0.33, 0.03, D + 0.34, 0.39, team(1), team(1));
      m.block(0, -0.36, 0.06, 0.08, 0.06, glow("#ffc65a"), glow("#ffe9a8"), D + 0.32);
      m.block(0, -0.36, 0.08, 0.02, 0.08, DARK, DARK, D + 0.4);
    } else {
      // rope rails between stakes, with a strip of the owner's cloth
      for (const sz of [-1, 1]) {
        for (const x of [-0.42, 0.42]) m.cyl(x, sz * 0.38, D, D + 0.3, 0.022, 0.018, 5, WOOD_D, null);
        m.box(-0.5, D + 0.23, sz * 0.38 - 0.008, 0.5, D + 0.245, sz * 0.38 + 0.008, hex("#d8c49a"));
        // the rope sags between the stakes
        m.box(-0.2, D + 0.2, sz * 0.38 - 0.008, 0.2, D + 0.215, sz * 0.38 + 0.008, hex("#d8c49a"));
      }
      m.tri([-0.42, D + 0.3, 0.38], [-0.26, D + 0.26, 0.38], [-0.42, D + 0.2, 0.38], team(1));
    }
  }
  m.pop();
}

// ── trees and resources ───────────────────────────────────────────────────────────────
export function treeModel(kind: number): Mesh {
  const m = new Mesh();
  const trunk = hex("#7a5232");
  if (kind === 0) {
    // a pine
    m.cyl(0, 0, 0, 0.45, 0.07, 0.05, 5, trunk, null);
    const g = hex("#3f7a3a");
    m.cyl(0, 0, 0.28, 0.95, 0.46, 0, 7, shade(g, 0.9), null, 0.2);
    m.cyl(0, 0, 0.62, 1.3, 0.38, 0, 7, g, null, 0.6);
    m.cyl(0, 0, 0.95, 1.65, 0.28, 0, 7, shade(g, 1.12), null, 1.0);
    // the lower skirts close underneath
    m.cyl(0, 0, 0.28, 0.28, 0.46, 0.46, 7, shade(g, 0.7), shade(g, 0.7), 0.2);
  } else if (kind === 1) {
    // a round broadleaf
    m.cyl(0, 0, 0, 0.55, 0.07, 0.05, 5, trunk, null);
    m.push().move(0.02, 0.5, 0).tipZ(0.6).cyl(0, 0, 0, 0.22, 0.03, 0.02, 4, trunk, null).pop();
    const g = hex("#6fae45");
    m.ball(0, 0.85, 0, 0.42, g, 0.14, 3, 3, 7);
    m.ball(0.2, 1.08, 0.08, 0.26, shade(g, 1.1), 0.14, 4, 3, 6);
    m.ball(-0.18, 0.72, 0.12, 0.25, shade(g, 0.92), 0.14, 5, 2, 6);
  } else if (kind === 2) {
    // a tall cypress
    m.cyl(0, 0, 0, 0.3, 0.06, 0.05, 5, trunk, null);
    const g = hex("#4f8a3c");
    m.ball(0, 0.95, 0, 0.26, g, 0.1, 6, 4, 7, 2.6);
  } else {
    // a birch: pale trunk, light crown
    m.cyl(0, 0, 0, 0.7, 0.05, 0.04, 5, hex("#e8e4d8"), null);
    m.box(-0.051, 0.25, -0.02, 0.051, 0.29, 0.02, DARK);
    const g = hex("#9cc457");
    m.ball(0, 0.95, 0, 0.32, g, 0.16, 8, 3, 7, 1.25);
    m.ball(0.12, 1.2, -0.05, 0.2, shade(g, 1.1), 0.16, 9, 2, 6);
  }
  return m;
}

export function stumpModel(): Mesh {
  const m = new Mesh();
  m.cyl(0, 0, 0, 0.1, 0.09, 0.08, 6, hex("#7a5232"), hex("#d8b07a"));
  m.cyl(0, 0, 0.1, 0.101, 0.05, 0.05, 6, hex("#c8a070"), hex("#b08050"));
  return m;
}

export function nodeModel(kind: "food" | "gold" | "stone", v: number): Mesh {
  const m = new Mesh();
  if (kind === "food") {
    // a berry bush
    const g = hex("#4e8c3a");
    m.ball(0, 0.22, 0, 0.3, g, 0.18, 11 + v, 3, 7, 0.75);
    m.ball(0.18, 0.18, 0.12, 0.2, shade(g, 1.1), 0.18, 12 + v, 2, 6, 0.8);
    // berries on the outside of the leaves, mostly on top and at the front
    for (let i = 0; i < 14; i++) {
      const a = i * 2.4 + v;
      const up = 0.25 + hash(i, v, 2) * 0.9;
      const r = 0.3 * Math.cos(up) + 0.02;
      m.ball(Math.cos(a) * r, 0.22 + Math.sin(up) * 0.24, Math.sin(a) * r, 0.06, hex(i % 3 ? "#e0304e" : "#ff6a8a"), 0, i, 2, 5);
    }
  } else if (kind === "gold") {
    m.ball(0, 0.12, 0, 0.3, hex("#8a7a64"), 0.3, 21 + v, 2, 6, 0.7);
    m.ball(0.2, 0.08, 0.15, 0.18, hex("#9a8a72"), 0.3, 22 + v, 2, 5, 0.8);
    for (let i = 0; i < 6; i++) {
      const a = i * 1.9 + v;
      m.ball(Math.cos(a) * 0.22, 0.18 + hash(i, v, 3) * 0.12, Math.sin(a) * 0.22, 0.08, i % 2 ? GOLD : GOLD_D, 0.2, i + 3, 2, 4);
    }
    m.ball(0, 0.32, 0, 0.1, GOLD, 0.2, 40 + v, 2, 5);
  } else {
    m.ball(0, 0.16, 0, 0.32, hex("#a8a49c"), 0.32, 31 + v, 2, 6, 0.85);
    m.ball(0.24, 0.1, 0.1, 0.2, hex("#bab6ae"), 0.3, 32 + v, 2, 5, 0.8);
    m.ball(-0.18, 0.08, 0.2, 0.15, hex("#94908a"), 0.3, 33 + v, 2, 5, 0.8);
  }
  return m;
}

/** a fish just under the surface, seen from above: a dark back and a forked tail */
export function fishModel(): Mesh {
  const m = new Mesh();
  const back = hex("#2a5a7a");
  m.tri([0, 0, 0.1], [0.032, 0, 0.02], [-0.032, 0, 0.02], back);
  m.tri([0.032, 0, 0.02], [0.02, 0, -0.05], [-0.032, 0, 0.02], back);
  m.tri([-0.032, 0, 0.02], [0.02, 0, -0.05], [-0.02, 0, -0.05], back);
  m.tri([0, 0, -0.04], [0.045, 0, -0.11], [0.01, 0, -0.08], shade(back, 0.85));
  m.tri([0, 0, -0.04], [-0.01, 0, -0.08], [-0.045, 0, -0.11], shade(back, 0.85));
  return m;
}

// ── sea life ────────────────────────────────────────────────────────────────────
/** a fish leaping clear of the water: rising (frame 0), at the top (1), or diving back (2) */
export function leapFishModel(frame: number): Mesh {
  const m = new Mesh();
  m.push().tipX([-0.7, 0, 0.7][frame]!);
  lump(m, 0, 0, 0.01, 0.022, 0.035, 0.07, hex("#9ab8c8"), 1);
  lump(m, 0, 0.012, 0.01, 0.016, 0.02, 0.06, hex("#3a6a8a"), 2);
  m.tri([0, 0, -0.05], [0, 0.04, -0.11], [0, -0.04, -0.11], hex("#3a6a8a"));
  m.pop();
  return m;
}

/** a duck paddling: a brown mother, or a yellow duckling */
export function duckModel(young: boolean): Mesh {
  const m = new Mesh();
  if (young) {
    lump(m, 0, 0.015, 0, 0.03, 0.025, 0.04, hex("#f2d860"), 3);
    m.ball(0, 0.05, 0.03, 0.022, hex("#f6e070"), 0.05, 4, 2, 6);
    m.box(-0.008, 0.045, 0.05, 0.008, 0.052, 0.065, hex("#f09030"));
    return m;
  }
  const brown = hex("#9a7450");
  lump(m, 0, 0.025, -0.01, 0.055, 0.045, 0.09, brown, 5);
  // the tail tipped up, a blue patch on the wing, a long neck and a darker head
  m.tri([-0.025, 0.04, -0.09], [0.025, 0.04, -0.09], [0, 0.08, -0.13], shade(brown, 0.8));
  for (const sx of [-1, 1]) m.box(sx * 0.054 - 0.004, 0.035, -0.03, sx * 0.054 + 0.004, 0.05, 0.0, hex("#3a6ac8"));
  m.cyl(0, 0.06, 0.04, 0.1, 0.022, 0.02, 6, brown, brown);
  m.ball(0, 0.11, 0.07, 0.03, shade(brown, 0.85), 0.05, 6, 2, 6);
  m.box(-0.012, 0.1, 0.09, 0.012, 0.11, 0.125, hex("#e8a030"));
  for (const sx of [-1, 1]) m.box(sx * 0.024 - 0.004, 0.113, 0.07, sx * 0.024 + 0.004, 0.121, 0.08, DARK);
  return m;
}

/** the pivot a heron's neck dips about as it fishes */
export const HERON_PIVOT = [0, 0.3, 0, 0] as const;
/** a grey heron standing in the shallows */
export function heronModel(): Mesh {
  const m = new Mesh();
  const grey = hex("#a8b0b8");
  for (const sx of [-1, 1]) m.cyl(sx * 0.02, 0, -0.1, 0.24, 0.008, 0.008, 4, hex("#b0a070"), null);
  lump(m, 0, 0.3, -0.02, 0.05, 0.055, 0.1, grey, 7);
  m.tri([-0.03, 0.32, -0.1], [0.03, 0.32, -0.1], [0, 0.29, -0.2], shade(grey, 0.7));
  for (const sx of [-1, 1]) m.box(sx * 0.05 - 0.004, 0.29, -0.08, sx * 0.05 + 0.004, 0.34, 0.04, hex("#5a6068"));
  m.part = 3;
  m.push().move(0, 0.32, 0.06).tipX(0.25);
  m.cyl(0, 0, 0, 0.2, 0.018, 0.014, 6, hex("#e8ecef"), null);
  m.pop();
  m.ball(0, 0.52, 0.11, 0.026, hex("#eef0f2"), 0, 8, 2, 6);
  m.box(-0.025, 0.53, 0.1, 0.025, 0.545, 0.13, DARK);
  m.push().move(0, 0.515, 0.13).tipX(1.45);
  m.cyl(0, 0, 0, 0.11, 0.009, 0.0, 4, hex("#e8b030"), null);
  m.pop();
  m.part = 0;
  return m;
}

/** a lily pad with a frog sitting on it */
export function frogModel(): Mesh {
  const m = new Mesh();
  const pad = hex("#4f9a48");
  m.cyl(0, 0, -0.005, 0.004, 0.1, 0.1, 9, shade(pad, 0.8), pad, 0.3);
  m.tri([0, 0.0045, 0], [0.1, 0.0045, 0.02], [0.1, 0.0045, -0.02], hex("#2f6a7a"));
  m.ball(-0.05, 0.02, -0.04, 0.022, hex("#ffd0e0"), 0.1, 9, 2, 6);
  const green = hex("#6aa83a");
  lump(m, 0, 0.03, 0.01, 0.035, 0.026, 0.04, green, 10);
  for (const sx of [-1, 1]) {
    m.ball(sx * 0.018, 0.056, 0.03, 0.012, green, 0, 11, 2, 5);
    m.box(sx * 0.018 - 0.005, 0.06, 0.038, sx * 0.018 + 0.005, 0.068, 0.043, DARK);
    lump(m, sx * 0.035, 0.012, -0.015, 0.014, 0.012, 0.03, shade(green, 0.9), 12);
  }
  return m;
}

/** a little red crab, which walks sideways */
export function crabModel(): Mesh {
  const m = new Mesh();
  const red = hex("#d8563a");
  lump(m, 0, 0.02, 0, 0.04, 0.018, 0.03, red, 13, 0.08, 7);
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 3; i++) m.box(sx * 0.03, 0.0, -0.02 + i * 0.016, sx * 0.065, 0.012, -0.014 + i * 0.016, shade(red, 0.85));
    m.ball(sx * 0.04, 0.025, 0.04, 0.016, shade(red, 1.1), 0.05, 14, 2, 5);
    m.box(sx * 0.012 - 0.003, 0.035, 0.022, sx * 0.012 + 0.003, 0.05, 0.026, DARK);
  }
  return m;
}

/** a gull gliding (up false: wings level) or flapping (up true: wings raised) */
export function gullModel(up: boolean): Mesh {
  const m = new Mesh();
  const white = hex("#f4f4f2");
  const grey = hex("#9aa4ae");
  lump(m, 0, 0, 0, 0.025, 0.025, 0.07, white, 15);
  m.ball(0, 0.012, 0.06, 0.02, white, 0, 16, 2, 6);
  m.box(-0.005, 0.008, 0.075, 0.005, 0.016, 0.1, hex("#f0c030"));
  m.tri([-0.015, 0.005, -0.06], [0.015, 0.005, -0.06], [0, 0.005, -0.1], grey);
  const lift = up ? 0.07 : 0.0;
  for (const sx of [-1, 1]) {
    m.tri([sx * 0.02, 0.008, 0.03], [sx * 0.12, 0.01 + lift * 0.6, 0.01], [sx * 0.02, 0.008, -0.03], grey);
    m.tri([sx * 0.12, 0.01 + lift * 0.6, 0.01], [sx * 0.2, 0.01 + lift, -0.03], [sx * 0.11, 0.01 + lift * 0.6, -0.02], DARK);
    m.tri([sx * 0.02, 0.008, -0.03], [sx * 0.12, 0.01 + lift * 0.6, 0.01], [sx * 0.11, 0.01 + lift * 0.6, -0.02], grey);
  }
  return m;
}

/** a dolphin: just its fin and back as it swims (frame -1), or leaping, rising (0), at the top (1), diving (2) */
export function dolphinModel(frame: number): Mesh {
  const m = new Mesh();
  const back = hex("#7a98b0");
  const belly = hex("#e4ecf0");
  if (frame < 0) {
    lump(m, 0, -0.02, 0, 0.05, 0.035, 0.14, back, 17);
    m.tri([0, 0.0, 0.03], [0, 0.08, -0.03], [0, 0.0, -0.05], shade(back, 0.85));
    return m;
  }
  m.push().tipX([-0.6, 0, 0.6][frame]!);
  lump(m, 0, 0, 0, 0.055, 0.055, 0.17, back, 18);
  lump(m, 0, -0.02, 0.02, 0.04, 0.035, 0.13, belly, 19);
  m.push().move(0, -0.005, 0.18).tipX(Math.PI / 2);
  m.cyl(0, 0, 0, 0.06, 0.02, 0.012, 6, back, belly);
  m.pop();
  m.tri([0, 0.04, 0.0], [0, 0.11, -0.06], [0, 0.045, -0.07], shade(back, 0.85));
  for (const sx of [-1, 1]) {
    m.tri([0, 0, -0.16], [sx * 0.08, 0.0, -0.24], [sx * 0.02, 0.0, -0.2], shade(back, 0.9));
    m.tri([sx * 0.03, -0.03, 0.06], [sx * 0.09, -0.06, 0.02], [sx * 0.04, -0.03, 0.0], shade(back, 0.9));
    m.box(sx * 0.04 - 0.006, 0.01, 0.12, sx * 0.04 + 0.006, 0.022, 0.13, DARK);
  }
  m.pop();
  return m;
}

/** a whale: its long back breaking the surface (tail false), or its tail flukes lifting as it dives */
export function whaleModel(tail: boolean): Mesh {
  const m = new Mesh();
  const skin = hex("#5e7288");
  if (tail) {
    m.cyl(0, 0, -0.3, 0.12, 0.08, 0.05, 7, skin, skin);
    for (const sx of [-1, 1]) {
      m.tri([0, 0.1, 0], [sx * 0.35, 0.28, -0.06], [sx * 0.08, 0.2, 0.02], skin);
      m.tri([0, 0.1, 0], [sx * 0.08, 0.2, 0.02], [sx * 0.35, 0.28, -0.06], shade(skin, 1.2));
      m.tri([sx * 0.35, 0.28, -0.06], [sx * 0.3, 0.2, -0.02], [sx * 0.08, 0.2, 0.02], hex("#e0e4e8"));
    }
    return m;
  }
  lump(m, 0, -0.06, 0, 0.26, 0.14, 0.75, skin, 20, 0.08, 10);
  m.tri([0, 0.06, -0.3], [0, 0.14, -0.42], [0, 0.06, -0.48], shade(skin, 0.85));
  // a few barnacles
  for (let i = 0; i < 5; i++) m.ball(-0.08 + hash(i, 1, 21) * 0.16, 0.07, 0.1 + i * 0.07, 0.018, hex("#c8c4b8"), 0.2, i, 2, 4);
  return m;
}

/** white water thrown up where something breaks the surface: a ring of foam and a few drops */
export function splashModel(): Mesh {
  const m = new Mesh();
  const foam = hex("#f4f8f8");
  const n = 10;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2;
    const a1 = ((i + 1) / n) * Math.PI * 2;
    const r0 = 0.1;
    const r1 = 0.16;
    m.quad([Math.cos(a0) * r0, 0.005, Math.sin(a0) * r0], [Math.cos(a1) * r0, 0.005, Math.sin(a1) * r0], [Math.cos(a1) * r1, 0.005, Math.sin(a1) * r1], [Math.cos(a0) * r1, 0.005, Math.sin(a0) * r1], foam);
    if (i % 2 === 0) m.ball(Math.cos(a0) * 0.12, 0.05 + hash(i, 3, 5) * 0.06, Math.sin(a0) * 0.12, 0.018, foam, 0, i, 1, 4);
  }
  return m;
}

/** the misty spout a whale blows */
export function spoutModel(): Mesh {
  const m = new Mesh();
  const mist = hex("#f2f6f8");
  m.cyl(0, 0, 0, 0.35, 0.03, 0.08, 6, mist, null);
  for (let i = 0; i < 5; i++) {
    const a = i * 1.26;
    m.ball(Math.cos(a) * 0.08, 0.36 + hash(i, 2, 3) * 0.06, Math.sin(a) * 0.08, 0.07, mist, 0.2, i, 2, 5);
  }
  m.ball(0, 0.42, 0, 0.08, mist, 0.2, 9, 2, 6);
  return m;
}

export function decorModel(kind: number): Mesh {
  const m = new Mesh();
  const tint = team(1);
  if (kind === 0) {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.7;
      const x = Math.cos(a) * 0.04;
      const z = Math.sin(a) * 0.04;
      m.tri([x - 0.025, 0, z], [x + 0.025, 0, z], [x * 2.2, 0.13 + (i % 2) * 0.04, z * 2.2], tint);
    }
  } else if (kind === 1) {
    m.block(0, 0, 0.012, 0.09, 0.012, hex("#5a8a3a"));
    m.ball(0, 0.1, 0, 0.028, tint, 0, 1, 1, 5);
  } else if (kind === 2) {
    m.ball(0, 0.015, 0, 0.05, tint, 0.3, 3, 2, 5, 0.6);
  } else if (kind === 3) {
    for (let i = 0; i < 5; i++) {
      const x = (hash(i, 1, 2) - 0.5) * 0.16;
      const z = (hash(i, 3, 4) - 0.5) * 0.16;
      const h = 0.3 + hash(i, 5, 6) * 0.2;
      m.block(x, z, 0.018, h, 0.018, tint);
      if (i % 2) m.block(x, z, 0.03, 0.07, 0.03, hex("#7a5232"), hex("#7a5232"), h * 0.8);
    }
  } else if (kind === 4) {
    m.ball(0, 0.08, 0, 0.12, tint, 0.2, 7, 2, 6, 0.75);
    m.ball(0.08, 0.06, 0.05, 0.08, mixc(tint, hex("#ffffff", 0.25), 0.08), 0.2, 8, 2, 5);
  } else if (kind === 5) {
    m.cyl(0, 0, 0, 0.008, 0.07, 0.07, 7, tint, tint, 0);
    if (hash(kind, 3, 1) > 0.3) m.ball(0.02, 0.02, 0.01, 0.022, hex("#ffe8f0"), 0, 2, 1, 5);
  } else {
    // a fallen leaf: a little pointed shape lying almost flat, one side lifted
    m.tri([-0.05, 0.004, 0], [0, 0.012, -0.022], [0.05, 0.008, 0], tint);
    m.tri([-0.05, 0.004, 0], [0.05, 0.008, 0], [0, 0.002, 0.022], tint);
  }
  return m;
}

// ── people, beasts, engines and ships ─────────────────────────────────────────────────
const SKIN = [hex("#f1c9a5"), hex("#d9a27a"), hex("#a8724c")];
/** hip and shoulder heights of a person, and the horse's hip, for the walking swing */
export const PERSON_PIVOT = [0.2, 0.42, 0, 0] as const;
export const HORSE_PIVOT = [0.3, 0.62, 0, 0] as const;

type Tool = "none" | "axe" | "pick" | "hoe" | "hammer" | "basket";

function hat(m: Mesh, style: Style, armed: boolean, y: number, age = 2) {
  if (armed && age === 1) {
    // first age: a padded leather cap
    m.cyl(0, 0, y - 0.035, y + 0.035, 0.103, 0.085, 7, hex("#8a5a32"), hex("#a06a3a"));
    m.cyl(0, 0, y - 0.035, y - 0.015, 0.106, 0.106, 7, hex("#6a4426"), null);
    return;
  }
  if (armed && age >= 3) {
    // third age: a bright steel helm with a gold band and a plume in the owner's colour
    const steel = hex("#c8ccd0");
    m.cyl(0, 0, y - 0.04, y + 0.07, 0.106, 0.092, 8, steel, hex("#e0e4e6"));
    m.cyl(0, 0, y - 0.04, y - 0.015, 0.11, 0.11, 8, GOLD, null);
    m.box(-0.012, y - 0.04, 0.085, 0.012, y + 0.03, 0.11, steel);
    m.push().move(0, y + 0.07, -0.01).tipX(-0.5);
    m.block(0, 0, 0.035, 0.12, 0.05, team(1), teamLight(1));
    m.block(0, -0.06, 0.03, 0.1, 0.045, team(1), teamLight(1), 0.0);
    m.pop();
    return;
  }
  if (armed && style !== STYLE.horse) {
    m.cyl(0, 0, y - 0.03, y + 0.06, 0.1, 0.09, 7, IRON, hex("#8a8e92"));
    if (style === STYLE.sun) m.cyl(0, 0, y + 0.06, y + 0.14, 0.05, 0, 6, hex("#8a8e92"), null);
    else m.block(0, 0, 0.02, 0.06, 0.02, team(1), team(1), y + 0.06);
    return;
  }
  if (style === STYLE.forest) {
    m.cyl(0, -0.01, y - 0.02, y + 0.16, 0.1, 0.0, 6, hex("#5a7a3a"), null);
    m.block(0.05, 0, 0.012, 0.1, 0.012, hex("#e8463a"), hex("#e8463a"), y + 0.04);
  } else if (style === STYLE.stone) {
    m.cyl(0, 0, y - 0.01, y + 0.04, 0.1, 0.1, 7, hex("#6a5a4a"), hex("#7a6a5a"));
  } else if (style === STYLE.horse) {
    m.cyl(0, 0, y - 0.03, y + 0.08, 0.11, 0.08, 7, hex("#7a5232"), hex("#e8dcc0"));
    m.cyl(0, 0, y + 0.08, y + 0.12, 0.08, 0.02, 7, team(1), null);
  } else {
    m.cyl(0, 0, y - 0.03, y + 0.07, 0.1, 0.09, 7, hex("#f6f0e2"), hex("#f6f0e2"));
    m.cyl(0, 0, y + 0.02, y + 0.04, 0.102, 0.102, 7, team(1), null);
  }
}

/** a person: boots, legs that swing, a tunic in the owner's colour, an arm that works, a head and a hat */
export function personModel(kind: UnitKind, style: Style, skin: number, tool: Tool, carry: string, age = 2): Mesh {
  const m = new Mesh();
  const armed = kind !== "villager";
  // homespun washed with the owner's colour in the first age; dyed cloth after
  const cloth = age === 1 ? tint("#a89070") : team(1);
  const legs = hex(style === STYLE.sun ? "#e8dcc0" : "#5a4232");
  for (const [side, part] of [[-1, 1], [1, 2]] as const) {
    m.part = part;
    m.block(side * 0.045, 0, 0.065, 0.2, 0.075, legs, legs);
    m.block(side * 0.045, 0.012, 0.07, 0.05, 0.1, hex("#3a2418"), hex("#3a2418"));
  }
  m.part = 0;
  // body: a tunic flaring a little at the hem, belted
  m.push().size(1, 1, 0.78);
  m.cyl(0, 0, 0.17, 0.25, 0.122, 0.108, 8, cloth, null, Math.PI / 8);
  m.cyl(0, 0, 0.25, 0.4, 0.108, 0.098, 8, cloth, shade(cloth, 1.08), Math.PI / 8);
  m.cyl(0, 0, 0.245, 0.275, 0.113, 0.113, 8, hex("#5a3a1e"), null, Math.PI / 8);
  m.pop();
  m.block(0, 0.084, 0.03, 0.03, 0.01, GOLD_D, GOLD_D, 0.245);
  if (armed && age === 1) {
    // a leather jerkin over the tunic
    m.push().size(1, 1, 0.78);
    m.cyl(0, 0, 0.28, 0.4, 0.112, 0.102, 8, hex("#8a5a32"), hex("#9a6a3a"), Math.PI / 8);
    m.pop();
  }
  if (age >= 3) {
    // a gold-edged hem and collar
    m.push().size(1, 1, 0.78);
    m.cyl(0, 0, 0.17, 0.19, 0.124, 0.124, 8, GOLD, null, Math.PI / 8);
    m.cyl(0, 0, 0.385, 0.405, 0.1, 0.1, 8, GOLD, null, Math.PI / 8);
    m.pop();
  }
  if (armed && age >= 3) {
    // a steel breastplate and round shoulder plates, and a short cape in the owner's colour
    m.push().size(1, 1, 0.78);
    m.cyl(0, 0, 0.29, 0.4, 0.112, 0.1, 8, hex("#c8ccd0"), hex("#e0e4e6"), Math.PI / 8);
    m.pop();
    for (const sx of [-1, 1]) m.ball(sx * 0.11, 0.39, 0, 0.045, hex("#c8ccd0"), 0, 3 + sx, 2, 6);
    m.quad([-0.1, 0.4, -0.08], [0.1, 0.4, -0.08], [0.12, 0.19, -0.11], [-0.12, 0.19, -0.11], team(1));
  } else if (armed && style === STYLE.stone) {
    m.push().size(1, 1, 0.78);
    m.cyl(0, 0, 0.3, 0.4, 0.106, 0.1, 8, IRON, hex("#8a8e92"), Math.PI / 8);
    m.pop();
  }
  // the far arm
  m.block(-0.12, 0, 0.05, 0.17, 0.06, shade(cloth, 0.9), shade(cloth, 0.9), 0.23);
  m.block(-0.12, 0, 0.05, 0.04, 0.05, SKIN[skin]!, SKIN[skin]!, 0.2);
  // a round head, a little big for the body, with hair, eyes and rosy cheeks
  const hair = hex(skin === 2 ? "#2a1a10" : skin === 1 ? "#4a2e1a" : "#8a5a2e");
  m.block(0, 0, 0.06, 0.03, 0.06, SKIN[skin]!, SKIN[skin]!, 0.39);
  m.ball(0, 0.49, 0, 0.098, SKIN[skin]!, 0.04, 40 + skin, 3, 8);
  // hair over the top and back, leaving the face clear
  m.ball(0, 0.525, -0.03, 0.09, hair, 0.08, 50 + skin, 3, 8, 0.88);
  m.box(-0.07, 0.535, 0.045, 0.07, 0.565, 0.075, hair);
  m.box(-0.04, 0.48, 0.084, -0.018, 0.505, 0.096, DARK);
  m.box(0.018, 0.48, 0.084, 0.04, 0.505, 0.096, DARK);
  for (const sx of [-1, 1]) m.box(sx * 0.055 - 0.015, 0.455, 0.075, sx * 0.055 + 0.015, 0.47, 0.088, hex("#e89a8a"));
  hat(m, style, armed, 0.57, age);
  // things on the back
  if (kind === "archer") {
    m.push().move(0.03, 0.3, -0.1).tipX(0.3);
    m.block(0, 0, 0.06, 0.22, 0.05, hex("#7a4a26"));
    for (let i = -1; i <= 1; i++) m.block(i * 0.015, 0, 0.008, 0.05, 0.008, hex("#f6ecd6"), hex("#f6ecd6"), 0.22);
    m.pop();
  }
  if (carry === "wood") for (let i = 0; i < 2; i++) m.push().move(0, 0.3 + i * 0.06, -0.12).tipZ(Math.PI / 2).cyl(0, 0, -0.14, 0.14, 0.03, 0.03, 5, WOOD, PLANK).pop();
  else if (carry === "food") {
    m.block(0, -0.12, 0.14, 0.12, 0.08, hex("#c8a050"), hex("#c8a050"), 0.24);
    for (let i = 0; i < 3; i++) m.ball(-0.04 + i * 0.04, 0.37, -0.12, 0.025, hex("#d23a5c"), 0, i, 1, 4);
  } else if (carry === "gold" || carry === "stone") m.ball(0, 0.32, -0.13, 0.08, carry === "gold" ? GOLD : hex("#a8a49c"), 0.3, 5, 2, 5);
  // the working arm, with its tool or weapon
  m.part = 3;
  m.block(0.12, 0, 0.05, 0.17, 0.06, cloth, cloth, 0.23);
  m.block(0.12, 0, 0.05, 0.04, 0.05, SKIN[skin]!, SKIN[skin]!, 0.2);
  const hand = (f: () => void) => {
    m.push().move(0.13, 0.22, 0.03);
    f();
    m.pop();
  };
  if (kind === "militia") {
    hand(() => {
      m.block(0, 0.02, 0.02, 0.04, 0.08, WOOD_DD);
      m.box(-0.012, -0.01, 0.06, 0.012, 0.01, 0.32, hex("#d8dcde"));
    });
    m.part = 0;
    // the shield: plain planks first, painted in the owner's colour later, gold-rimmed with a stripe at the last
    const face = age === 1 ? WOOD : team(1);
    const r = age >= 3 ? 0.13 : 0.11;
    m.push().move(-0.14, 0.3, 0.03);
    m.cyl(0, 0, -0.02, 0.02, r, r, 8, face, face);
    m.pop();
    m.push().move(-0.165, 0.3, 0.03).tipZ(Math.PI / 2);
    if (age >= 3) m.cyl(0, 0, -0.006, 0.006, r + 0.012, r + 0.012, 8, GOLD, GOLD);
    m.cyl(0, 0, -0.008, 0.008, r, r, 8, face, face);
    if (age === 1) for (const z of [-0.05, 0, 0.05]) m.box(-0.012, z - 0.004, -r, -0.008, z + 0.004, r, WOOD_DD);
    if (age >= 3) m.box(-0.014, -0.03, -r, -0.009, 0.03, r, teamLight(1));
    m.cyl(0, 0, -0.016, 0.016, 0.03, 0.03, 6, age === 1 ? IRON : GOLD_D, age === 1 ? IRON : GOLD_D);
    m.pop();
  } else if (kind === "archer") {
    hand(() => {
      m.box(-0.01, -0.12, 0.04, 0.01, 0.2, 0.06, WOOD_D);
      m.box(-0.003, -0.12, 0.0, 0.003, 0.2, 0.004, hex("#f6ecd6"));
    });
  } else if (tool === "axe") {
    hand(() => {
      m.box(-0.012, -0.012, -0.02, 0.012, 0.012, 0.24, WOOD);
      m.box(-0.01, -0.06, 0.18, 0.01, 0.04, 0.26, IRON);
    });
  } else if (tool === "pick") {
    hand(() => {
      m.box(-0.012, -0.012, -0.02, 0.012, 0.012, 0.24, WOOD);
      m.box(-0.012, -0.1, 0.2, 0.012, 0.1, 0.235, IRON);
    });
  } else if (tool === "hoe") {
    hand(() => {
      m.box(-0.012, -0.012, -0.05, 0.012, 0.012, 0.3, WOOD);
      m.box(-0.04, -0.07, 0.27, 0.04, 0.0, 0.29, IRON);
    });
  } else if (tool === "hammer") {
    hand(() => {
      m.box(-0.012, -0.012, -0.02, 0.012, 0.012, 0.2, WOOD);
      m.box(-0.03, -0.04, 0.16, 0.03, 0.04, 0.24, IRON);
    });
  } else if (tool === "basket") {
    hand(() => m.cyl(0, 0.04, -0.06, 0.02, 0.06, 0.08, 6, hex("#c8a050"), hex("#7a5a2a")));
  }
  m.part = 0;
  return m;
}

export function riderModel(style: Style, skin: number, age = 2): Mesh {
  const m = new Mesh();
  const coat = style === STYLE.horse ? hex("#6a4426") : style === STYLE.sun ? hex("#e8dcc0") : style === STYLE.stone ? hex("#5a5e62") : hex("#8a5a30");
  // the horse: body, neck, head, tail, and legs that trot
  for (const [x, z, part] of [[-0.07, 0.2, 1], [0.07, 0.2, 2], [-0.07, -0.2, 2], [0.07, -0.2, 1]] as const) {
    m.part = part;
    m.block(x, z, 0.06, 0.32, 0.07, coat, coat);
    m.block(x, z, 0.07, 0.05, 0.08, DARK, DARK);
  }
  m.part = 0;
  m.push().move(0, 0.39, 0).size(0.12, 0.12, 0.29);
  m.ball(0, 0, 0, 1, coat, 0.06, 71, 3, 8);
  m.pop();
  m.push().move(0, 0.42, 0.24).tipX(-0.6);
  m.block(0, 0, 0.11, 0.26, 0.12, coat, coat);
  // the mane down the neck
  m.block(0, -0.06, 0.035, 0.28, 0.05, DARK, DARK, 0.02);
  m.pop();
  m.push().move(0, 0.6, 0.36).tipX(0.5);
  m.block(0, 0, 0.1, 0.09, 0.2, coat, coat, -0.04);
  m.block(0, 0.08, 0.08, 0.06, 0.06, shade(coat, 0.7), shade(coat, 0.7), -0.03);
  for (const s of [-1, 1]) m.tri([s * 0.035, 0.04, -0.08], [s * 0.05, 0.12, -0.09], [s * 0.02, 0.05, -0.04], shade(coat, 0.85));
  m.pop();
  // a swishing tail
  m.part = 4.5;
  m.push().move(0, 0.42, -0.27).tipX(0.5);
  m.block(0, 0, 0.05, 0.05, 0.05, DARK, DARK, -0.22);
  m.block(0, 0, 0.035, 0.22, 0.045, DARK, DARK, -0.2);
  m.pop();
  m.part = 0;
  if (age === 1) {
    // a rough blanket and a rope bridle
    m.box(-0.125, 0.42, -0.1, 0.125, 0.5, 0.08, hex("#9a7a52"), hex("#9a7a52"));
  } else if (age === 2) {
    // the saddle cloth in the owner's colour, with a pale edge
    m.box(-0.13, 0.36, -0.12, 0.13, 0.5, 0.1, tint("#e8dcc0"), tint("#e8dcc0"));
    m.box(-0.135, 0.36, -0.125, 0.135, 0.385, 0.105, teamLight(1), teamLight(1));
  } else {
    // a long caparison in the owner's colour down both flanks, gold-edged, and a steel chanfron
    m.box(-0.14, 0.26, -0.27, 0.14, 0.52, 0.24, team(1), team(1));
    m.box(-0.145, 0.26, -0.275, 0.145, 0.29, 0.245, GOLD, GOLD);
    for (const sx of [-1, 1]) m.box(sx * 0.14 - 0.004, 0.33, -0.05, sx * 0.14 + 0.004, 0.45, 0.05, teamLight(1));
    m.push().move(0, 0.6, 0.36).tipX(0.5);
    m.block(0, 0.02, 0.07, 0.05, 0.16, hex("#c8ccd0"), hex("#e0e4e6"), 0.02);
    m.pop();
  }
  // the rider
  m.push().move(0, 0.42, -0.02).size(0.95);
  m.block(0, 0, 0.2, 0.2, 0.15, (age === 1 ? tint("#a89070") : team(1)), (age === 1 ? tint("#a89070") : team(1)), 0.05);
  for (const s of [-1, 1]) m.block(s * 0.1, 0.04, 0.06, 0.06, 0.16, hex("#5a4232"), hex("#5a4232"), 0.02);
  m.block(0, 0, 0.15, 0.15, 0.14, SKIN[skin]!, SKIN[skin]!, 0.25);
  m.box(-0.04, 0.32, 0.07, -0.015, 0.34, 0.072, DARK);
  m.box(0.015, 0.32, 0.07, 0.04, 0.34, 0.072, DARK);
  hat(m, style, true, 0.4, age);
  m.pop();
  // a lance
  m.box(0.14, 0.55, -0.25, 0.16, 0.57, 0.5, WOOD);
  m.box(0.135, 0.545, 0.5, 0.165, 0.575, 0.6, hex("#d8dcde"));
  m.part = 4.5;
  m.tri([0.15, 0.58, 0.42], [0.15, 0.68, 0.42], [0.15, 0.62, 0.3], team(1));
  m.part = 0;
  return m;
}

export function ramModel(): Mesh {
  const m = new Mesh();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    m.push().move(sx * 0.24, 0.1, sz * 0.24).tipZ(Math.PI / 2);
    m.cyl(0, 0, -0.03, 0.03, 0.1, 0.1, 8, WOOD_D, WOOD);
    m.pop();
  }
  m.box(-0.22, 0.1, -0.4, 0.22, 0.16, 0.4, WOOD_D);
  for (const sx of [-1, 1]) m.block(sx * 0.2, 0, 0.05, 0.45, 0.6, WOOD, WOOD, 0.16);
  m.roof(0, 0, 0.5, 0.75, 0.55, 0.78, hex("#8a6a44"), WOOD, 0.04);
  m.push().move(0, 0.34, 0.15).tipX(Math.PI / 2);
  m.cyl(0, 0, -0.45, 0.42, 0.07, 0.07, 7, WOOD, PLANK);
  m.cyl(0, 0, 0.42, 0.5, 0.08, 0.06, 7, IRON, IRON);
  m.pop();
  m.part = 4.5;
  m.quad([-0.26, 0.6, 0.38], [-0.26, 0.6, -0.38], [-0.27, 0.3, -0.38], [-0.27, 0.3, 0.38], team(0.9));
  m.part = 0;
  return m;
}

/** a hull of length l, width w */
function hull(m: Mesh, l: number, w: number, h: number, c0: Col = WOOD) {
  const c = AGE === 1 ? hex("#c4925a") : AGE >= 3 ? shade(c0, 0.78) : c0;
  const y0 = -0.05;
  const pts: [number, number][] = [[0, l / 2 + 0.1], [w * 0.4, l * 0.32], [w / 2, 0], [w * 0.44, -l * 0.38], [0.0, -l / 2]];
  const ring = (y: number, k: number) => pts.map(([x, z]) => [x * k, y, z * (0.92 + k * 0.08)] as [number, number, number]);
  const top = ring(y0 + h, 1);
  const bot = ring(y0, 0.65);
  const side = (s: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = top[i]!, b = top[i + 1]!, c2 = bot[i + 1]!, d = bot[i]!;
      m.quad([a[0] * s, a[1], a[2]], [b[0] * s, b[1], b[2]], [c2[0] * s, c2[1], c2[2]], [d[0] * s, d[1], d[2]], i % 2 ? c : shade(c, 0.92));
    }
  };
  side(1);
  side(-1);
  // the deck
  const deck = top.map(([x, , z]) => [x * 0.92, y0 + h - 0.02, z * 0.95] as [number, number, number]);
  const deckFull: [number, number, number][] = [...deck, ...deck.slice(1, -1).reverse().map(([x, y, z]) => [-x, y, z] as [number, number, number])];
  m.poly(deckFull, PLANK);
  // a coloured stripe along the top, a rail above it, and a dark band at the waterline
  for (let i = 0; i < pts.length - 1; i++)
    for (const s of [1, -1]) {
      const a = top[i]!, b = top[i + 1]!;
      m.quad([a[0] * s * 1.01, a[1], a[2]], [b[0] * s * 1.01, b[1], b[2]], [b[0] * s * 1.01, b[1] - 0.04, b[2]], [a[0] * s * 1.01, a[1] - 0.04, a[2]], team(1));
      m.quad([a[0] * s * 1.0, a[1] + 0.045, a[2]], [b[0] * s * 1.0, b[1] + 0.045, b[2]], [b[0] * s * 1.0, b[1], b[2]], [a[0] * s * 1.0, a[1], a[2]], shade(c, 1.15));
      const lo = (p: [number, number, number], k: number) => [p[0] * s * (0.66 + 0.34 * k) * 1.01, y0 + h * k, p[2]] as [number, number, number];
      const a2 = bot[i]!, b2 = bot[i + 1]!;
      void a2; void b2;
      m.quad(lo(a, 0.32), lo(b, 0.32), lo(b, 0.22), lo(a, 0.22), hex("#4a3424"));
    }
  // a bowsprit
  m.push().move(0, y0 + h - 0.02, l / 2 + 0.05).tipX(-1.25);
  m.cyl(0, 0, 0, 0.2, 0.018, 0.01, 5, WOOD_D, null);
  m.pop();
  if (AGE >= 3) {
    // a gold line along both sides, and a gilded figurehead at the bow
    for (let i = 0; i < pts.length - 1; i++)
      for (const s of [1, -1]) {
        const a = top[i]!, b = top[i + 1]!;
        m.quad([a[0] * s * 1.012, a[1] - 0.06, a[2]], [b[0] * s * 1.012, b[1] - 0.06, b[2]], [b[0] * s * 1.012, b[1] - 0.075, b[2]], [a[0] * s * 1.012, a[1] - 0.075, a[2]], GOLD);
      }
    m.ball(0, y0 + h - 0.02, l / 2 + 0.08, 0.05, GOLD, 0, 21, 2, 6, 1.3);
  }
}
function sail(m: Mesh, z: number, y0: number, h: number, w: number) {
  m.cyl(0, z, y0, y0 + h + 0.15, 0.025, 0.02, 5, WOOD_D, null);
  m.box(-w / 2 - 0.05, y0 + h - 0.02, z - 0.02, w / 2 + 0.05, y0 + h + 0.02, z + 0.02, WOOD_D);
  m.box(-w / 2 * 0.95 - 0.03, y0 + 0.1, z + 0.04, w / 2 * 0.95 + 0.03, y0 + 0.13, z + 0.08, WOOD_D);
  // a sail bellied out a little in the middle: patched canvas in the first age, stripes of cream and the
  // owner's colour in the second, and in the third stripes with a gold border
  m.part = 5;
  const n = 5;
  const cream = hex(AGE === 1 ? "#e8dcc0" : "#f6ecd6");
  for (let i = 0; i < n; i++) {
    const a = -w / 2 + (w * i) / n;
    const b = -w / 2 + (w * (i + 1)) / n;
    const c = AGE === 1 ? (i === 3 ? hex("#d8c8a4") : cream) : i % 2 ? tint("#efe2c6") : cream;
    const bulge = (x: number) => 0.06 + (1 - (2 * x / w) ** 2) * 0.07;
    const mid = y0 + h * 0.5;
    m.quad([a, y0 + h, z + 0.01], [b, y0 + h, z + 0.01], [b, mid, z + 0.01 + bulge(b)], [a, mid, z + 0.01 + bulge(a)], c);
    m.quad([a, mid, z + 0.01 + bulge(a)], [b, mid, z + 0.01 + bulge(b)], [b * 0.95, y0 + 0.12, z + 0.06], [a * 0.95, y0 + 0.12, z + 0.06], shade(c, 0.94));
  }
  if (AGE === 1) {
    // a patch sewn on
    m.quad([w * 0.12, y0 + h * 0.62, z + 0.135], [w * 0.3, y0 + h * 0.62, z + 0.12], [w * 0.3, y0 + h * 0.4, z + 0.12], [w * 0.12, y0 + h * 0.4, z + 0.135], hex("#c8b48c"));
  } else if (AGE >= 3) {
    m.quad([-w / 2, y0 + h + 0.001, z + 0.012], [w / 2, y0 + h + 0.001, z + 0.012], [w / 2, y0 + h - 0.018, z + 0.04], [-w / 2, y0 + h - 0.018, z + 0.04], GOLD_D);
    m.quad([-w / 2 * 0.95, y0 + 0.14, z + 0.07], [w / 2 * 0.95, y0 + 0.14, z + 0.07], [w / 2 * 0.95, y0 + 0.12, z + 0.065], [-w / 2 * 0.95, y0 + 0.12, z + 0.065], GOLD_D);
  }
  m.part = 0;
  // the lookout's basket at the masthead (from the second age)
  if (AGE >= 2) m.cyl(0, z, y0 + h + 0.03, y0 + h + 0.1, 0.06, 0.07, 6, WOOD, WOOD_D);
  m.flag(0, z, y0 + h + 0.1, AGE >= 3 ? 0.22 : 0.16, AGE >= 3 ? 0.24 : 0.18);
}

/** a lantern on a post at the stern, lit day and night */
function lantern(m: Mesh, z: number, deck: number) {
  m.cyl(0, z, deck, deck + 0.24, 0.012, 0.012, 4, WOOD_DD, null);
  m.block(0, z, 0.06, 0.07, 0.06, glow("#ffc65a"), glow("#ffe9a8"), deck + 0.22);
  m.block(0, z, 0.075, 0.02, 0.075, DARK, DARK, deck + 0.29);
}

export function shipModel(kind: UnitKind, age = 2): Mesh {
  setAge(age);
  try {
    return makeShip(kind);
  } finally {
    setAge(2);
  }
}
function makeShip(kind: UnitKind): Mesh {
  const m = new Mesh();
  if (kind === "fisher") {
    lantern(m, -0.36, 0.08);
    hull(m, 0.75, 0.32, 0.14);
    m.cyl(0, -0.05, 0.08, 0.6, 0.02, 0.015, 5, WOOD_D, null);
    m.part = 5;
    m.tri([0, 0.58, -0.04], [0, 0.14, -0.04], [0.0, 0.14, 0.25], hex("#f6ecd6"));
    m.part = 0;
    m.cyl(0.05, -0.25, 0.08, 0.13, 0.07, 0.07, 6, hex("#c8a060"), hex("#8a7050"));
    return m;
  }
  if (kind === "transport") {
    hull(m, 1.3, 0.55, 0.2);
    lantern(m, -0.58, 0.14);
    m.block(0, -0.35, 0.36, 0.2, 0.3, WOOD, WOOD_D, 0.13);
    m.box(-0.06, 0.2, -0.505, 0.06, 0.27, -0.49, WINDOW);
    crate(m, 0.12, 0.25, 0.14, 0.14);
    barrel(m, -0.12, 0.3, 0.7);
    sail(m, 0.05, 0.14, 0.6, 0.6);
    return m;
  }
  if (kind === "galley") {
    hull(m, 1.4, 0.46, 0.2, WOOD_D);
    lantern(m, -0.62, 0.14);
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const z = -0.38 + i * 0.18;
      m.push().move(s * 0.24, 0.1, z).tipZ(s * 1.2);
      m.box(-0.01, 0, -0.01, 0.01, 0.32, 0.01, PLANK);
      m.pop();
    }
    m.box(-0.03, 0.0, 0.75, 0.03, 0.08, 0.92, IRON);
    // round shields along the rails
    for (let i = 0; i < 5; i++) for (const s of [-1, 1]) {
      const z = -0.36 + i * 0.18;
      m.push().move(s * 0.235, 0.17, z).tipZ(s * Math.PI / 2);
      const sc = AGE === 1 ? (i % 2 ? WOOD : WOOD_D) : i % 2 ? team(1) : hex("#f6ecd6");
      m.cyl(0, 0, -0.01, 0.01, 0.055, 0.055, 7, sc, sc);
      m.cyl(0, 0, 0.01, 0.018, 0.018, 0.018, 6, GOLD_D, GOLD_D);
      m.pop();
    }
    sail(m, 0.0, 0.14, 0.62, 0.62);
    for (const s of [-1, 1]) m.cyl(s * 0.2, -0.45, 0.14, 0.16, 0.07, 0.07, 8, team(1), team(1));
    return m;
  }
  hull(m, 1.5, 0.6, 0.24, WOOD_D);
  m.block(0, -0.45, 0.42, 0.22, 0.35, WOOD, WOOD_D, 0.16);
  // lit windows in the stern cabin
  for (const x of [-0.1, 0.1]) m.box(x - 0.035, 0.24, -0.63, x + 0.035, 0.31, -0.61, WINDOW);
  for (const s of [-1, 1]) {
    m.push().move(s * 0.12, 0, 0);
    lantern(m, -0.7, 0.2);
    m.pop();
  }
  for (const s of [-1, 1]) {
    m.push().move(s * 0.2, 0.22, 0.25).tipZ(s * Math.PI / 2);
    m.cyl(0, 0, -0.05, 0.22, 0.05, 0.04, 7, DARK, DARK);
    m.pop();
  }
  sail(m, 0.05, 0.16, 0.65, 0.66);
  return m;
}

export function arrowModel(ball: boolean): Mesh {
  const m = new Mesh();
  if (ball) {
    m.ball(0, 0, 0, 0.07, DARK, 0.1, 1, 2, 6);
    return m;
  }
  m.box(-0.008, -0.008, -0.16, 0.008, 0.008, 0.14, WOOD_D);
  m.tri([0, 0, 0.2], [0.025, 0, 0.13], [-0.025, 0, 0.13], hex("#d8dcde"));
  m.tri([0, 0, -0.12], [0.03, 0, -0.18], [-0.03, 0, -0.18], hex("#f6ecd6"));
  return m;
}

export function rallyModel(): Mesh {
  const m = new Mesh();
  m.flag(0, 0, 0, 0.55, 0.3);
  m.cyl(0, 0, 0, 0.03, 0.06, 0.06, 6, STONE_D, STONE_D);
  return m;
}

/** a tall banner on a pole, marking where a player starts */
export function bigFlagModel(): Mesh {
  const m = new Mesh();
  m.block(0, 0, 0.05, 1.2, 0.05, WOOD_DD, GOLD);
  m.ball(0, 1.22, 0, 0.05, GOLD, 0, 1, 2, 5);
  m.part = 4.5;
  m.quad([0.03, 1.15, 0], [0.62, 1.1, 0], [0.62, 0.72, 0], [0.03, 0.75, 0], team(1.05));
  m.tri([0.62, 1.1, 0], [0.78, 0.93, 0], [0.62, 0.72, 0], team(1.05));
  m.quad([0.03, 1.15, 0.004], [0.3, 1.13, 0.004], [0.3, 0.98, 0.004], [0.03, 1.0, 0.004], teamLight(1));
  m.part = 0;
  return m;
}

/** a cart of dirt and planks: what stands where a building has been begun */
export function siteModel(w: number, d: number) {
  const m = new Mesh();
  m.box(-w / 2 + 0.06, 0, -d / 2 + 0.06, w / 2 - 0.06, 0.04, d / 2 - 0.06, hex("#b89a6a"), hex("#c8aa7a"));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) m.block(sx * (w / 2 - 0.1), sz * (d / 2 - 0.1), 0.05, 0.22, 0.05, WOOD_D);
  return m;
}

export { mixc, LEAF };

// ── wild animals ─────────────────────────────────────────────────────────────────
/** for each animal: the tops of its legs (which swing as it walks), and the base of its neck (which dips to graze) */
export const BEAST_PIVOTS: Record<string, readonly number[]> = {
  deer: [0.24, 0.33, 0, 0],
  rabbit: [0.06, 0.1, 0, 0],
  boar: [0.12, 0.23, 0, 0],
  wolf: [0.2, 0.31, 0, 0],
};
export const BEAST_PIVOT = BEAST_PIVOTS.deer!;

/** a rounded lump: a ball stretched to rx, ry, rz */
function lump(m: Mesh, x: number, y: number, z: number, rx: number, ry: number, rz: number, c: Col, seed = 1, rough = 0.06, sides = 8) {
  m.push().move(x, y, z).size(rx, ry, rz);
  m.ball(0, 0, 0, 1, c, rough, seed, 3, sides);
  m.pop();
}

/** a wild animal's body; stag: a deer with antlers (the others are does) */
function beastBody(m: Mesh, kind: string, stag = true) {
  /** four tapering legs that swing in pairs, with hooves or paws */
  const legs = (h: number, x: number, z: number, r: number, c: Col, foot: Col) => {
    for (const [sx, sz, part] of [[-1, 1, 1], [1, 1, 2], [-1, -1, 2], [1, -1, 1]] as const) {
      m.part = part;
      m.cyl(sx * x, sz * z, 0.025, h, r * 0.75, r, 6, c, c);
      m.cyl(sx * x, sz * z, 0, 0.03, r * 0.85, r * 0.8, 6, foot, foot);
    }
    m.part = 0;
  };
  const eyes = (y: number, z: number, x: number, c: Col = DARK) => {
    for (const sx of [-1, 1]) m.box(sx * x - 0.01, y - 0.008, z - 0.012, sx * x + 0.01, y + 0.01, z + 0.012, c);
  };
  if (kind === "deer") {
    const fur = hex("#b5793f");
    const pale = hex("#f3e8d2");
    legs(0.25, 0.045, 0.12, 0.026, shade(fur, 0.82), hex("#3a2a1e"));
    lump(m, 0, 0.3, 0, 0.074, 0.08, 0.17, fur, 3);
    lump(m, 0, 0.27, 0.01, 0.058, 0.05, 0.13, pale, 4);
    // a pale rump and a little tail flicked up
    lump(m, 0, 0.31, -0.155, 0.05, 0.055, 0.03, pale, 5);
    m.tri([-0.018, 0.35, -0.17], [0.018, 0.35, -0.17], [0, 0.4, -0.2], shade(fur, 0.8));
    // the neck and head dip together when it grazes
    m.part = 3;
    m.push().move(0, 0.32, 0.12).tipX(0.5);
    m.cyl(0, 0, 0, 0.18, 0.044, 0.033, 7, fur, fur);
    m.pop();
    lump(m, 0, 0.47, 0.2, 0.044, 0.046, 0.065, fur, 6);
    lump(m, 0, 0.455, 0.255, 0.028, 0.03, 0.035, shade(fur, 1.12), 7);
    m.ball(0, 0.458, 0.285, 0.013, DARK, 0, 8, 2, 5);
    eyes(0.485, 0.215, 0.038);
    for (const sx of [-1, 1]) {
      // big soft ears
      m.push().move(sx * 0.045, 0.505, 0.18).tipZ(sx * -1.0);
      lump(m, 0, 0.035, 0, 0.018, 0.045, 0.01, shade(fur, 0.9), 9);
      m.pop();
      if (stag) {
        // branching antlers
        const bone = hex("#e2d2a8");
        m.push().move(sx * 0.022, 0.505, 0.195).tipZ(sx * -0.45).tipX(-0.25);
        m.cyl(0, 0, 0, 0.17, 0.012, 0.008, 5, bone, bone);
        for (const [y, a] of [[0.06, -0.9], [0.11, -0.7], [0.15, 0.6]] as const) {
          m.push().move(0, y, 0).tipX(a);
          m.cyl(0, 0, 0, 0.07, 0.008, 0.005, 4, bone, bone);
          m.pop();
        }
        m.pop();
      }
    }
    m.part = 0;
  } else if (kind === "rabbit") {
    const fur = hex("#b7a184");
    const pale = hex("#efe6d6");
    // big hind feet and little front paws
    for (const sx of [-1, 1]) {
      lump(m, sx * 0.04, 0.018, -0.03, 0.022, 0.018, 0.05, shade(fur, 0.9), 10);
      lump(m, sx * 0.025, 0.02, 0.06, 0.014, 0.02, 0.016, shade(fur, 0.9), 11);
    }
    lump(m, 0, 0.075, -0.015, 0.06, 0.06, 0.08, fur, 12);
    for (const sx of [-1, 1]) lump(m, sx * 0.035, 0.065, -0.04, 0.035, 0.045, 0.05, fur, 13);
    lump(m, 0, 0.06, 0.03, 0.04, 0.04, 0.04, pale, 14);
    m.ball(0, 0.085, -0.1, 0.028, hex("#ffffff"), 0.05, 15, 2, 6);
    m.part = 3;
    lump(m, 0, 0.125, 0.065, 0.042, 0.04, 0.045, fur, 16);
    m.ball(0, 0.12, 0.108, 0.009, hex("#e8a0a0"), 0, 17, 2, 4);
    eyes(0.135, 0.085, 0.032);
    for (const sx of [-1, 1]) {
      m.push().move(sx * 0.018, 0.15, 0.05).tipX(0.35).tipZ(sx * -0.2);
      lump(m, 0, 0.06, 0, 0.014, 0.065, 0.007, shade(fur, 1.05), 18);
      m.box(-0.006, 0.02, 0.006, 0.006, 0.1, 0.008, hex("#e8b0a8"));
      m.pop();
    }
    m.part = 0;
  } else if (kind === "boar") {
    const hide = hex("#5c4334");
    const snout = hex("#b88f84");
    legs(0.13, 0.065, 0.12, 0.032, shade(hide, 0.8), DARK);
    lump(m, 0, 0.2, -0.03, 0.1, 0.1, 0.19, hide, 19, 0.1);
    // a heavy hump over the shoulders, and a bristly mane along the back
    lump(m, 0, 0.24, 0.08, 0.098, 0.1, 0.1, shade(hide, 0.92), 20, 0.1);
    for (let i = 0; i < 7; i++) {
      const z = 0.14 - i * 0.05;
      const top = 0.31 + Math.cos(i * 0.4) * 0.02 - i * 0.008;
      m.tri([-0.025, top - 0.02, z + 0.02], [0.025, top - 0.02, z + 0.02], [0, top + 0.035, z - 0.01], hex("#2e2219"));
    }
    // a little curled tail
    m.push().move(0, 0.24, -0.21).tipX(-2.2);
    m.cyl(0, 0, 0, 0.06, 0.01, 0.006, 4, hide, hide);
    m.pop();
    m.part = 3;
    m.push().move(0, 0.21, 0.2).tipX(0.3);
    lump(m, 0, -0.01, 0.03, 0.07, 0.07, 0.09, hide, 21, 0.1);
    // the snout's flat end, with nostrils
    m.push().move(0, -0.03, 0.12).tipX(Math.PI / 2);
    m.cyl(0, 0, -0.01, 0.025, 0.036, 0.04, 7, shade(snout, 0.9), snout);
    m.pop();
    for (const sx of [-1, 1]) {
      m.box(sx * 0.014 - 0.006, -0.035, 0.144, sx * 0.014 + 0.006, -0.022, 0.148, DARK);
      // tusks curling up from the jaw
      m.tri([sx * 0.04, -0.05, 0.09], [sx * 0.058, 0.02, 0.12], [sx * 0.03, -0.04, 0.07], hex("#f4ecdc"));
      // ears
      m.tri([sx * 0.03, 0.05, 0.0], [sx * 0.085, 0.09, -0.03], [sx * 0.05, 0.03, -0.04], shade(hide, 0.85));
    }
    eyes(0.025, 0.07, 0.05);
    m.pop();
    m.part = 0;
  } else {
    // a wolf
    const coat = hex("#8c8e92");
    const pale = hex("#dcdad4");
    const dark = hex("#4c4c50");
    legs(0.2, 0.042, 0.13, 0.024, shade(coat, 0.85), dark);
    lump(m, 0, 0.255, -0.02, 0.066, 0.072, 0.17, coat, 22);
    lump(m, 0, 0.24, 0.0, 0.05, 0.045, 0.12, pale, 23);
    // a thick ruff round the chest and shoulders
    lump(m, 0, 0.28, 0.11, 0.082, 0.09, 0.075, shade(coat, 1.08), 24, 0.12);
    lump(m, 0, 0.3, 0.0, 0.07, 0.05, 0.1, shade(coat, 0.8), 25);
    // a bushy tail that swings
    m.part = 4.5;
    m.push().move(0, 0.27, -0.17).tipX(-2.4);
    lump(m, 0, 0.11, 0, 0.035, 0.12, 0.035, coat, 26, 0.1);
    lump(m, 0, 0.22, 0, 0.022, 0.03, 0.022, pale, 27);
    m.pop();
    m.part = 3;
    lump(m, 0, 0.335, 0.2, 0.054, 0.05, 0.06, coat, 28);
    lump(m, 0, 0.315, 0.265, 0.028, 0.026, 0.05, pale, 29);
    m.ball(0, 0.322, 0.312, 0.012, DARK, 0, 30, 2, 5);
    for (const sx of [-1, 1]) {
      m.tri([sx * 0.018, 0.37, 0.2], [sx * 0.058, 0.37, 0.19], [sx * 0.042, 0.44, 0.18], shade(coat, 0.8));
      m.tri([sx * 0.026, 0.375, 0.205], [sx * 0.05, 0.375, 0.2], [sx * 0.041, 0.425, 0.195], hex("#d8b0a0"));
      m.box(sx * 0.03 - 0.011, 0.345, 0.246, sx * 0.03 + 0.011, 0.358, 0.25, glow("#ffd860"));
    }
    m.part = 0;
  }
}

/** a wild animal standing, or (down) lying where it fell */
export function beastModel(kind: string, down = false, stag = true): Mesh {
  const m = new Mesh();
  if (!down) {
    beastBody(m, kind, stag);
    return m;
  }
  const lift = kind === "rabbit" ? 0.06 : kind === "boar" ? 0.1 : kind === "deer" ? 0.075 : 0.07;
  const mid = kind === "rabbit" ? 0.075 : kind === "boar" ? 0.2 : kind === "deer" ? 0.3 : 0.255;
  m.push().move(0, lift, 0).tipZ(Math.PI / 2).move(0, -mid, 0);
  beastBody(m, kind, stag);
  m.pop();
  m.part = 0;
  // stripped bones show where it is being cut up
  return m;
}
