import { COLS, ROWS, isLeft, isNorth } from "./content";

/**
 * Tile letters: "." grass, "D" dirt, "~" water, "T" trees, "B" berries, "G" gold, "S" stone, "F" fish;
 * and the lie of the land: "h" hill, "M" mountain, "g" gorge, "m" marsh, "w" swamp, "f" ford,
 * "r" rocky ground, "L" lava, "i" ice.
 */
export type Tile = "." | "D" | "~" | "T" | "B" | "G" | "S" | "F" | "h" | "M" | "g" | "m" | "w" | "f" | "r" | "L" | "i";
/** ground people can walk over (slowly or not) */
const walkable = (t: Tile) => t === "." || t === "D" || t === "h" || t === "m" || t === "w" || t === "f" || t === "r" || t === "i";
export type Spot = { x: number; y: number };
/** Top-left tile of each town hall, by seat: two entries for a duel, four or five for bigger games. */
export type Bases = Spot[];

/** Size of the picture sample: SUB x SUB pixels for every map tile. */
export const SUB = 4;

export function classifyPixel(r: number, g: number, b: number): Tile {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  const s = max ? (max - min) / max : 0;
  let h = 0;
  if (max !== min) {
    const d = max - min;
    h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    h *= 60;
  }
  if (v < 0.16) return "."; // ink lines, labels, deep shadow
  if (s < 0.14) return v > 0.68 || v < 0.3 ? "." : "S"; // paper, snow / grey rock
  if (h >= 170 && h < 255) return s > 0.18 ? "~" : ".";
  if (h >= 68 && h < 170) return v < 0.52 || (s > 0.55 && v < 0.72) ? "T" : ".";
  if (h >= 43 && h < 68) {
    if (s > 0.55 && v > 0.72) return "G";
    return v < 0.45 ? "T" : s > 0.25 ? "D" : ".";
  }
  if (h >= 14 && h < 43) return s > 0.22 ? "D" : ".";
  if (h < 14 || h >= 320) return s > 0.45 && v > 0.4 ? "B" : s > 0.22 ? "D" : ".";
  return ".";
}

/**
 * The part of a picture that is the map: plain margins and straight frame lines round the edge are
 * left off (as far as an eighth of the way in on each side), so the picture's edges become the
 * map's edges. A line along the edge is left off when it is all one colour and unlike the picture
 * just inside it; land or sea running right to the edge stays. RGBA pixels, w by h. Gives fractions.
 */
export function pictureBounds(px: Uint8ClampedArray | Uint8Array, w: number, h: number) {
  const at = (x: number, y: number) => (y * w + x) * 4;
  /** a line of the picture, along one side, some way in: its pixels' colours */
  const line = (side: number, d: number) => {
    const out: number[][] = [];
    const n = side < 2 ? w : h;
    for (let i = 0; i < n; i++) {
      const k = side === 0 ? at(i, d) : side === 1 ? at(i, h - 1 - d) : side === 2 ? at(d, i) : at(w - 1 - d, i);
      out.push([px[k]!, px[k + 1]!, px[k + 2]!]);
    }
    return out;
  };
  const mean = (c: number[][]) => [0, 1, 2].map((j) => c.reduce((a, p) => a + p[j]!, 0) / Math.max(1, c.length));
  const far = (a: number[], b: number[]) => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);
  const cut = [0, 0, 0, 0];
  for (let side = 0; side < 4; side++) {
    const depth = side < 2 ? h : w;
    const most = Math.floor(depth / 8);
    let d = 0;
    // up to three bands: a margin, a frame line, a gap inside the frame
    for (let band = 0; band < 3 && d < most; band++) {
      const first = mean(line(side, d));
      let e = d;
      for (; e < depth; e++) {
        const c = line(side, e);
        const m = mean(c);
        if (far(m, first) > 30 || c.filter((p) => far(p, m) < 40).length < c.length * 0.9) break;
      }
      const thick = e - d;
      if (!thick) break;
      const lo = Math.max(...first) < 45;
      const hi = Math.min(...first) > 205 && Math.max(...first) - Math.min(...first) < 30;
      // paper or black round the picture, or a thin ruled line; a wide band of sea or land is the map
      if (!((lo || hi) && e <= most) && !(thick <= Math.max(2, depth * 0.02))) break;
      if (e >= depth) break;
      d = e;
    }
    cut[side] = Math.min(d, most);
  }
  const [top, bottom, left, right] = cut as [number, number, number, number];
  return { x: left / w, y: top / h, w: Math.max(0.5, (w - left - right) / w), h: Math.max(0.5, (h - top - bottom) / h) };
}

/** How many picture pixels across (and down) are read for each map tile: more on smaller maps, for a truer reading. */
export function pictureSub(cols = COLS, rows = ROWS) {
  return Math.max(SUB, Math.min(10, Math.round(Math.sqrt(1.2e6 / (cols * rows)))));
}

/** a steady scatter for a tile, the same every time the same picture is read */
const scatter = (x: number, y: number) => {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};

/** what a pixel shows, for reading pictures: a tile kind, or 0 for ink (lines, lettering, symbols) that says nothing */
type Seen = Tile | 0;

/**
 * Reads RGBA pixels (COLS*n wide, ROWS*n tall, n from `pictureSub`) into tiles. Paper photographed
 * in dim light is brightened first so that it is not mistaken for rock. Ink (lettering, outlines,
 * town symbols) is left out of each tile's count, and a tile that is nearly all ink takes after its
 * neighbours. Forest is found by its own colour in the picture: on a map drawn in soft greens, a
 * clearly darker green than the picture's usual one is woodland, and little tree marks scattered
 * over the ground make lighter woods. A range of peaks drawn on brown ground becomes mountains with
 * foothills round them; wide fields of bright orange become lava, of pale icy blue ice, and green
 * dappled all over with water marsh. Lone specks are tidied away, and thin lines of water (rivers
 * drawn as lines) are too thin to become water by themselves.
 */
export function classify(px: Uint8ClampedArray | Uint8Array): Tile[] {
  const sub = Math.max(1, Math.round(Math.sqrt(px.length / 4 / (COLS * ROWS))));
  const total = px.length / 4;
  // ── the picture as a whole: how bright its paper is, and its usual green
  const hist = new Uint32Array(256);
  let pale = 0;
  for (let i = 0; i < px.length; i += 4) {
    const max = Math.max(px[i]!, px[i + 1]!, px[i + 2]!);
    const min = Math.min(px[i]!, px[i + 1]!, px[i + 2]!);
    if (max - min < max * 0.16 && max > 90) pale++;
    hist[max]!++;
  }
  let white = 255;
  for (let v = 0, seen = 0; v < 256; v++) {
    seen += hist[v]!;
    if (seen >= total * 0.9) {
      white = v;
      break;
    }
  }
  const gain = pale > total * 0.45 && white > 110 && white < 225 ? 235 / white : 1;

  const seen = new Array<Seen>(total);
  /** brown ground (rather than yellow): with peak marks drawn on it, mountains */
  const brown = new Uint8Array(total);
  const mark = new Uint8Array(total);
  /** bright, deep orange: a field of lava */
  const hot = new Uint8Array(total);
  /** a pale, cool blue just off white: ice */
  const cold = new Uint8Array(total);
  let colds = 0;
  /** how bright each green pixel is (0 for any other), and how many greens there are at each brightness */
  const greenV = new Float32Array(total);
  const greens = new Uint32Array(101);
  let greenCount = 0;
  /** brightness, for finding rough, crinkled ground (the shaded relief of mountains) */
  const lum = new Float32Array(total);
  for (let i = 0, k = 0; i < px.length; i += 4, k++) {
    const r = Math.min(255, px[i]! * gain);
    const g = Math.min(255, px[i + 1]! * gain);
    const b = Math.min(255, px[i + 2]! * gain);
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const v = max / 255;
    const sat = max ? (max - min) / max : 0;
    lum[k] = r * 0.3 + g * 0.59 + b * 0.11;
    // dark strokes: the marks drawn on ground (peaks, tufts), as well as ink
    if (v < 0.5) mark[k] = 1;
    // ink: black and near-black lines and lettering, and dark grey symbols
    if (v < 0.2 || (v < 0.33 && sat < 0.3)) {
      seen[k] = 0;
      continue;
    }
    const t = classifyPixel(r, g, b);
    seen[k] = t;
    if (t === "D" && r > g && g > b && (g - b) / Math.max(1, r - b) < 0.8) brown[k] = 1;
    const hue = max === min ? 0 : max === r ? (((g - b) / (max - min) + 6) % 6) * 60 : max === g ? ((b - r) / (max - min) + 2) * 60 : ((r - g) / (max - min) + 4) * 60;
    if (hue >= 8 && hue < 42 && sat >= 0.72 && v >= 0.78) hot[k] = 1;
    if (hue >= 180 && hue < 235 && sat >= 0.06 && sat < 0.2 && v >= 0.85) {
      cold[k] = 1;
      colds++;
    }
    if (sat >= 0.1 && g >= r && g >= b * 0.9 && (t === "." || t === "T")) {
      greenV[k] = v;
      greens[Math.round(v * 100)]!++;
      greenCount++;
    }
  }
  // the picture's usual green: the commonest brightness of green, if much of the picture is green
  let usual = -1;
  if (greenCount > total * 0.12) {
    let most = 0;
    for (let v = 2; v <= 98; v++) {
      const n = greens[v - 2]! + greens[v - 1]! + greens[v]! + greens[v + 1]! + greens[v + 2]!;
      if (n > most) {
        most = n;
        usual = v / 100;
      }
    }
  }
  /** a green clearly darker than the usual one */
  const deep = usual > 0 ? usual - 0.1 : -1;
  /** a picture painted in deep, natural greens (like a satellite view): its greens are woods only where darker than usual */
  const natural = usual > 0 && usual < 0.56;
  // fine detail: how far each pixel's brightness stands out from the pixels round it
  const pw = COLS * sub;
  const ph = ROWS * sub;
  const crinkle = new Float32Array(total);
  for (let y = 1; y < ph - 1; y++)
    for (let x = 1; x < pw - 1; x++) {
      const k = y * pw + x;
      let m = 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) m += lum[k + dy * pw + dx]!;
      crinkle[k] = Math.abs(lum[k]! - m / 9);
    }
  /** a picture tinted blue all over (paper in cool light) has no ice in it */
  const iceOk = colds < total * 0.35;

  // ── each tile from its own pixels
  const w = COLS * sub;
  const out: (Tile | "?" | "woods" | "range" | "lava" | "ice")[] = [];
  /** how wooded each tile looks, 0 to 1 */
  const wood = new Float32Array(COLS * ROWS);
  /** how much of each tile is water, and whether its ground is brown */
  const wet = new Float32Array(COLS * ROWS);
  const tan = new Uint8Array(COLS * ROWS);
  /** how rough (crinkled) each tile's land is */
  const rough = new Float32Array(COLS * ROWS);
  for (let ty = 0; ty < ROWS; ty++) {
    for (let tx = 0; tx < COLS; tx++) {
      const n: Record<Tile, number> = { ".": 0, D: 0, "~": 0, T: 0, B: 0, G: 0, S: 0, F: 0, h: 0, M: 0, g: 0, m: 0, w: 0, f: 0, r: 0, L: 0, i: 0 };
      let said = 0;
      let dark = 0;
      let browns = 0;
      let marks = 0;
      let hots = 0;
      let cools = 0;
      let crinkles = 0;
      let lands = 0;
      for (let y = 0; y < sub; y++) {
        for (let x = 0; x < sub; x++) {
          const k = (ty * sub + y) * w + tx * sub + x;
          marks += mark[k]!;
          hots += hot[k]!;
          cools += cold[k]!;
          let t = seen[k];
          if (!t) continue;
          if (natural && t === "T" && greenV[k]! >= deep) t = ".";
          if (t !== "~") {
            lands++;
            crinkles += crinkle[k]!;
          }
          said++;
          browns += brown[k]!;
          n[t]++;
          if (t === "T" || (greenV[k]! > 0 && greenV[k]! < deep)) dark++;
        }
      }
      // nearly all ink: decided by the tiles around it
      if (said < sub * sub * 0.3) {
        out.push("?");
        continue;
      }
      const share = (t: Tile) => n[t] / said;
      const darkShare = dark / said;
      wood[ty * COLS + tx] = darkShare;
      wet[ty * COLS + tx] = share("~");
      rough[ty * COLS + tx] = lands ? crinkles / lands : 0;
      tan[ty * COLS + tx] = share("D") >= 0.35 && browns / said >= 0.4 ? 1 : 0;
      /** dark strokes on the tile: on brown ground, the little peaks of a mountain range */
      const inked = marks / (sub * sub);
      out.push(
        hots / said >= 0.45 ? "lava"
        : iceOk && cools / said >= 0.5 ? "ice"
        : share("~") >= 0.3 ? "~"
        : share("G") >= 0.25 ? "G"
        : share("B") >= 0.16 ? "B"
        : share("T") >= 0.4 || (deep > 0 && darkShare >= 0.42) ? "T"
        : share("S") >= 0.5 ? "S"
        : share("D") >= 0.35 ? (browns / said >= 0.4 && inked >= 0.03 && inked < 0.35 ? "range" : "D")
        : deep > 0 && darkShare >= 0.1 ? "woods"
        : ".",
      );
    }
  }

  // ── tidy up: fill in the ink, and take away lone specks
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= COLS || y >= ROWS ? null : out[y * COLS + x]!);
  const around = (x: number, y: number) => {
    const c: Record<string, number> = {};
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const t = at(x + dx, y + dy);
        if (t && t !== "?") c[t] = (c[t] ?? 0) + 1;
      }
    return c;
  };
  const commonest = (c: Record<string, number>, skip?: string) => {
    let best = "";
    let most = 0;
    for (const [t, k] of Object.entries(c)) if (t !== skip && k > most) [best, most] = [t, k];
    return { t: best, n: most };
  };
  for (let pass = 0; pass < 12 && out.includes("?"); pass++) {
    const next = out.slice();
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        if (out[y * COLS + x] !== "?") continue;
        const m = commonest(around(x, y));
        if (m.n) next[y * COLS + x] = m.t as Tile;
      }
    out.splice(0, out.length, ...next);
  }
  const land = (t: string | null) => !!t && t !== "~";
  const plain = (t: string) => t === "." || t === "D" || t === "T" || t === "woods" || t === "range";
  const tidy = out.slice();
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      const t = out[i]!;
      if (t === "?") {
        tidy[i] = ".";
        continue;
      }
      const c = around(x, y);
      const same = c[t] ?? 0;
      if (t === "~") {
        // a speck of water in the land: a dab of river line, or a printed mark
        if (same <= 1) tidy[i] = (commonest(c, "~").t || ".") as Tile;
      } else if (Object.entries(c).filter(([k]) => land(k)).reduce((a, [, k]) => a + k, 0) <= 1) {
        // a speck of land out at sea
        tidy[i] = "~";
      } else if (plain(t) && same <= 1) {
        const m = commonest(c, t);
        if (plain(m.t) && m.n >= 5) tidy[i] = m.t as Tile;
      }
    }
  // red drawn as a long thin line (often broken up when read) is a road, not berries: berries are dabs of red
  const looked = new Uint8Array(COLS * ROWS);
  /** roads drawn as red lines: kept as passes where they cross mountains */
  const drawnRoad = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < COLS * ROWS; i++) {
    if (tidy[i] !== "B" || looked[i]) continue;
    const part = [i];
    looked[i] = 1;
    let x0 = COLS, x1 = 0, y0 = ROWS, y1 = 0;
    for (let k = 0; k < part.length; k++) {
      const j = part[k]!;
      const x = j % COLS;
      const y = (j - x) / COLS;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const q = j + dy * COLS + dx;
          if (x + dx < 0 || x + dx >= COLS || y + dy < 0 || y + dy >= ROWS || looked[q] || tidy[q] !== "B") continue;
          looked[q] = 1;
          part.push(q);
        }
    }
    // a line: long, and drawn out along one way (a clump of dabs spreads every way)
    const long = Math.max(x1 - x0, y1 - y0) + 1;
    let mx = 0, my = 0;
    for (const j of part) {
      mx += j % COLS;
      my += Math.floor(j / COLS);
    }
    mx /= part.length;
    my /= part.length;
    let sxx = 0, syy = 0, sxy = 0;
    for (const j of part) {
      const dx = (j % COLS) - mx;
      const dy = Math.floor(j / COLS) - my;
      sxx += dx * dx;
      syy += dy * dy;
      sxy += dx * dy;
    }
    const mid = (sxx + syy) / 2;
    const half = Math.sqrt(((sxx - syy) / 2) ** 2 + sxy * sxy);
    const drawnOut = (mid + half) / Math.max(1e-6, mid - half);
    if (long >= 8 && drawnOut >= 12)
      for (const j of part) {
        tidy[j] = "D";
        drawnRoad[j] = 1;
      }
  }
  const box = (x: number, y: number, f: (j: number) => boolean, r = 1) => {
    let c = 0;
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && f(ny * COLS + nx)) c++;
      }
    return c;
  };
  const dappled = new Uint8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      // (open water has a solid middle; a river line is too narrow to fill the five tiles round about)
      if (wet[i]! >= 0.06 && wet[i]! < 0.9 && !box(x, y, (j) => wet[j]! >= 0.97, 2) && box(x, y, (j) => wet[j]! >= 0.05, 2) >= 13) dappled[i] = 1;
    }
  // a mountain range: a stretch of brown ground with peaks drawn over a good part of it.
  // Its heart is mountain, its rim foothills; brown ground with no peaks on it is just ground.
  const range = new Uint8Array(COLS * ROWS);
  const inRange = new Uint8Array(COLS * ROWS);
  const brownish = (j: number) => !drawnRoad[j] && (tan[j] === 1 || tidy[j] === "range");
  for (let i = 0; i < COLS * ROWS; i++) {
    if (inRange[i] || !brownish(i)) continue;
    const part = [i];
    inRange[i] = 1;
    let peaks = 0;
    for (let q = 0; q < part.length; q++) {
      const j = part[q]!;
      if (tidy[j] === "range") peaks++;
      const x = j % COLS;
      for (const n of [x > 0 ? j - 1 : -1, x < COLS - 1 ? j + 1 : -1, j - COLS, j + COLS])
        if (n >= 0 && n < COLS * ROWS && !inRange[n] && brownish(n)) {
          inRange[n] = 1;
          part.push(n);
        }
    }
    if (peaks < 6 || peaks < part.length * 0.2) continue;
    for (const j of part) range[j] = 1;
  }
  // On a picture painted like a view from above, mountains show as bands of rough, crinkled ground
  // (shaded relief). Flat-coloured drawings have no such texture, so this is skipped for them.
  {
    const inner: number[] = [];
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) if (!box(x, y, (j) => wet[j]! >= 0.05)) inner.push(y * COLS + x);
    const mid = (v: number[]) => v.sort((p, q) => p - q)[Math.floor(v.length / 2)] ?? 0;
    const usualRough = mid(inner.map((i) => rough[i]!));
    if (inner.length >= 50 && usualRough >= 1.8) {
      // rough ground, smoothed over each tile and its neighbours (the coast's own ripples left out)
      const isInner = new Uint8Array(COLS * ROWS);
      for (const i of inner) isInner[i] = 1;
      const solid = new Uint8Array(COLS * ROWS);
      const bar = Math.max(4, usualRough * 1.18);
      for (let y = 0; y < ROWS; y++)
        for (let x = 0; x < COLS; x++) {
          const i = y * COLS + x;
          if (!isInner[i] || drawnRoad[i]) continue;
          let sum = 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const nx = Math.max(0, Math.min(COLS - 1, x + dx));
              const ny = Math.max(0, Math.min(ROWS - 1, y + dy));
              const j = ny * COLS + nx;
              if (isInner[j]) sum += rough[j]!;
            }
          if (sum / 9 > bar) solid[i] = 1;
        }
      const done = new Uint8Array(COLS * ROWS);
      for (let i = 0; i < COLS * ROWS; i++) {
        if (done[i] || !solid[i]) continue;
        const part = [i];
        done[i] = 1;
        for (let q = 0; q < part.length; q++) {
          const j = part[q]!;
          const x = j % COLS;
          for (const n of [x > 0 ? j - 1 : -1, x < COLS - 1 ? j + 1 : -1, j - COLS, j + COLS])
            if (n >= 0 && n < COLS * ROWS && !done[n] && solid[n]) {
              done[n] = 1;
              part.push(n);
            }
        }
        if (part.length < 4) continue;
        // (the rough band is where the slopes are steepest: the range spreads a little wider)
        for (const j of part) {
          const x = j % COLS;
          const y = (j - x) / COLS;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx;
              const ny = y + dy;
              const k = ny * COLS + nx;
              if (nx >= 0 && ny >= 0 && nx < COLS && ny < ROWS && isInner[k] && !drawnRoad[k]) range[k] = 1;
            }
        }
      }
    }
  }
  // Mountains rise as ridges: the crest runs down the middle of each range, with spurs branching
  // off it into the wider parts; the slopes either side are foothills.
  {
    // how far each tile of a range is from its foot (straight-line, from the nearest tile off it)
    const far = new Float32Array(COLS * ROWS);
    const ox = new Float32Array(COLS * ROWS).fill(-1e6);
    const oy = new Float32Array(COLS * ROWS).fill(-1e6);
    for (let i = 0; i < COLS * ROWS; i++)
      if (!range[i]) {
        ox[i] = i % COLS;
        oy[i] = Math.floor(i / COLS);
      } else far[i] = 1e9;
    const sweep = (x: number, y: number, near: readonly (readonly [number, number])[]) => {
      const i = y * COLS + x;
      if (!range[i]) return;
      for (const [dx, dy] of near) {
        const nx = x + dx;
        const ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
        const j = ny * COLS + nx;
        if (ox[j]! < -1e5) continue;
        const d = Math.hypot(x - ox[j]!, y - oy[j]!);
        if (d < far[i]!) {
          far[i] = d;
          ox[i] = ox[j]!;
          oy[i] = oy[j]!;
        }
      }
    };
    for (let pass = 0; pass < 2; pass++) {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) sweep(x, y, [[-1, -1], [0, -1], [1, -1], [-1, 0]]);
      for (let y = ROWS - 1; y >= 0; y--) for (let x = COLS - 1; x >= 0; x--) sweep(x, y, [[1, 0], [-1, 1], [0, 1], [1, 1]]);
    }
    // (a range with no foot on the map at all is high everywhere)
    for (let i = 0; i < COLS * ROWS; i++) if (far[i]! > 1e8) far[i] = 9;
    for (let y = 0; y < ROWS; y++)
      for (let x = 0; x < COLS; x++) {
        const i = y * COLS + x;
        if (!range[i]) continue;
        const f = far[i]!;
        const at = (dx: number, dy: number) => {
          const nx = x + dx;
          const ny = y + dy;
          return nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS ? 0 : far[ny * COLS + nx]!;
        };
        // the crest: higher than the ground on both sides of it, across or along or slantwise;
        // a narrow range (one or two tiles across) is all crest
        const crest = ([[1, 0], [0, 1], [1, 1], [1, -1]] as const).some(([dx, dy]) => f >= at(dx, dy) && f >= at(-dx, -dy) && (f > at(dx, dy) || f > at(-dx, -dy)));
        if (f < 1.5 ? box(x, y, (j) => far[j]! > f + 0.01) === 0 : crest) range[i] = 2;
      }
  }
  // wide stretches of tan or brown that are not mountains are dry grassland, not roads: roads are thin
  const plainDirt = new Uint8Array(COLS * ROWS);
  {
    const seenD = new Uint8Array(COLS * ROWS);
    const dirt = (j: number) => tidy[j] === "D" && !drawnRoad[j] && !range[j];
    for (let i = 0; i < COLS * ROWS; i++) {
      if (seenD[i] || !dirt(i)) continue;
      const part = [i];
      seenD[i] = 1;
      let inside = 0;
      for (let q = 0; q < part.length; q++) {
        const j = part[q]!;
        const x = j % COLS;
        const nb = [x > 0 ? j - 1 : -1, x < COLS - 1 ? j + 1 : -1, j - COLS, j + COLS];
        if (nb.every((n) => n >= 0 && n < COLS * ROWS && dirt(n))) inside++;
        for (const n of nb)
          if (n >= 0 && n < COLS * ROWS && !seenD[n] && dirt(n)) {
            seenD[n] = 1;
            part.push(n);
          }
      }
      if (part.length >= 12 && inside >= part.length * 0.3) for (const j of part) plainDirt[j] = 1;
    }
  }
  // how big each patch of lava and of ice is
  const spread = new Int32Array(COLS * ROWS);
  const counted = new Uint8Array(COLS * ROWS);
  for (let i = 0; i < COLS * ROWS; i++) {
    const k = tidy[i];
    if (counted[i] || (k !== "lava" && k !== "ice")) continue;
    const part = [i];
    counted[i] = 1;
    for (let q = 0; q < part.length; q++) {
      const j = part[q]!;
      const x = j % COLS;
      for (const n of [x > 0 ? j - 1 : -1, x < COLS - 1 ? j + 1 : -1, j - COLS, j + COLS])
        if (n >= 0 && n < COLS * ROWS && !counted[n] && tidy[n] === k) {
          counted[n] = 1;
          part.push(n);
        }
    }
    for (const j of part) spread[j] = part.length;
  }
  // lighter woods: trees scattered as thickly as the picture shows them; mountains where a range
  // of them was drawn, with foothills round them (a lone marked tile is just ground)
  return tidy.map((t, i) => {
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    if (range[i] === 2) return "M";
    if (range[i] === 1) return scatter(x + 7, y + 3) < 0.1 ? "S" : "h";
    if (t === "range") return "D";
    if (plainDirt[i]) return ".";
    // lava, ice and marsh only where there is a spread of them: a dab of orange is a road or a mark
    if (t === "lava") return spread[i]! >= 5 ? "L" : "D";
    if (t === "ice") return spread[i]! >= 6 ? "i" : ".";
    // water dabbed all over the land (not a lake's shore, not a river line): marsh, or swamp in the woods
    if (dappled[i] && (t === "." || t === "~" || t === "T" || t === "woods" || t === "?")) return t === "T" || t === "woods" ? "w" : "m";
    if (t !== "woods") return t as Tile;
    const thick = Math.min(1, (wood[i]! - 0.1) / 0.32);
    return scatter(x, y) < 0.18 + thick * 0.5 ? "T" : ".";
  });
}

const CLEAR = 7;
const open = (t: Tile) => walkable(t);
/** water: never built over by the map tidy-up */
const sea = (t: Tile) => t === "~" || t === "F";

/** Stretches a tile map from one size to another. */
export function resample(raw: Tile[], w: number, h: number, toW: number, toH: number): Tile[] {
  const out: Tile[] = [];
  for (let y = 0; y < toH; y++)
    for (let x = 0; x < toW; x++) out.push(raw[Math.floor(((y + 0.5) * h) / toH) * w + Math.floor(((x + 0.5) * w) / toW)]!);
  return out;
}

export function scaleBases(b: Bases, w: number, h: number, toW: number, toH: number, free = false): Bases {
  return b.map((s, seat) => {
    const at = { x: Math.round(((s.x + 1.5) * toW) / w - 1.5), y: Math.round(((s.y + 1.5) * toH) / h - 1.5) };
    return free ? onMap(at) : clampBase(at, seat, b.length);
  });
}

/** How many bases a map is laid out with for this many players: two, four, or one each from five up. */
export const layoutFor = (players: number) => (players <= 2 ? 2 : players <= 4 ? 4 : Math.min(10, players));

/** The smallest map this many halls fit on: from five up, each gets a column at least 18 wide. */
export function bigMin(players: number) {
  const across = Math.ceil(Math.max(5, players) / 2);
  return { w: Math.max(80, across * 18), h: 96 };
}

/** Left to right, the order seats take the columns at the top and at the bottom of the map. */
const TOP = [2, 4, 1, 6, 8];
const BOTTOM = [0, 3, 5, 7, 9];

/** From five players up the map is cut into columns: some players share the top, the rest the bottom. */
function column(seat: number, count: number): [number, number] {
  const row = (isNorth(seat) ? TOP : BOTTOM).filter((s) => s < count);
  const i = Math.max(0, row.indexOf(seat));
  const n = row.length;
  return [Math.floor((i * COLS) / n), Math.floor(((i + 1) * COLS) / n)];
}

export function clampBase(s: Spot, seat: number, count: number): Spot {
  const HALF = ROWS / 2;
  let x0 = 5;
  let x1 = COLS - 8;
  // with more than two players each seat keeps to its own part of the map
  if (count > 4) {
    const [a, b] = column(seat, count);
    x0 = a + 5;
    x1 = b - 8;
  } else if (count > 2) {
    if (isLeft(seat)) x1 = COLS / 2 - 9;
    else x0 = COLS / 2 + 6;
  }
  const y0 = isNorth(seat) ? 3 : HALF + 8;
  const y1 = isNorth(seat) ? HALF - 11 : ROWS - 6;
  return { x: Math.max(x0, Math.min(x1, Math.round(s.x))), y: Math.max(y0, Math.min(y1, Math.round(s.y))) };
}

/** Keeps a Hall on the map with room for its first cottages: on a map without fair sides a Hall may go anywhere. */
export function onMap(s: Spot): Spot {
  return { x: Math.max(5, Math.min(COLS - 8, Math.round(s.x))), y: Math.max(3, Math.min(ROWS - 6, Math.round(s.y))) };
}

/** whether a Hall at this spot stands in the top half of the map (and so faces down it) */
export const topSpot = (s: Spot) => s.y + 1.5 < ROWS / 2;

/** whether the Halls of a map may stand anywhere: two to four players, without fair sides (five or more keep to their columns) */
export const freeBases = (mirror: boolean, count: number) => !mirror && count <= 4;

/**
 * Each player's own part of the map, as the seat of each tile: where Halls keep to their own parts
 * (`fixed`) the map is cut into halves, quarters or columns; otherwise each tile belongs to the nearest Hall.
 */
export function zonesOf(bases: Bases, fixed: boolean): Int8Array {
  const count = bases.length;
  const zone = new Int8Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      let seat = 0;
      if (fixed) {
        const top = y < ROWS / 2;
        if (count > 4) seat = Array.from({ length: count }, (_, k) => k).find((k) => isNorth(k) === top && x >= column(k, count)[0] && x < column(k, count)[1]) ?? 0;
        else if (count > 2) seat = Array.from({ length: count }, (_, k) => k).find((k) => isNorth(k) === top && isLeft(k) === x < COLS / 2) ?? 0;
        else seat = top ? 1 : 0;
      } else {
        let best = Infinity;
        bases.forEach((b, k) => {
          const d = Math.hypot(x - (b.x + 1), y - (b.y + 1));
          if (d < best) [best, seat] = [d, k];
        });
      }
      zone[y * COLS + x] = seat;
    }
  return zone;
}

/** The matching spot in another seat's part of a mirrored map. `from` and `to` are seats. */
export function mirrorSpot(s: Spot, from: number, to: number, count: number): Spot {
  const flipX = count > 2 && isLeft(from) !== isLeft(to);
  const flipY = isNorth(from) !== isNorth(to);
  return { x: flipX ? COLS - 3 - s.x : s.x, y: flipY ? ROWS - 3 - s.y : s.y };
}

/** The part of a fair map that gets copied everywhere else: the top half, or its left quarter. */
export const lead = (count: number) => (count > 2 ? 2 : 1);

export function evenBases(one: Spot, count: number): Bases {
  return Array.from({ length: count }, (_, seat) => mirrorSpot(one, lead(count), seat, count));
}

/** Default hall positions for a map of the current size. */
export function startSpots(count: number): Bases {
  if (count > 4)
    return Array.from({ length: count }, (_, seat) => {
      const [a, b] = column(seat, count);
      return clampBase({ x: Math.round((a + b) / 2) - 1, y: isNorth(seat) ? 9 : ROWS - 12 }, seat, count);
    });
  const x = count > 2 ? Math.round(COLS * 0.22) - 1 : COLS / 2 - 1;
  const first = clampBase({ x, y: 9 }, lead(count), count);
  return evenBases(first, count);
}

/**
 * Picks dry ground for each Hall, near the back of each player's part of the map. For a map read
 * from a picture (`roomy`), it looks further in for room around the Hall, on a good-sized piece of
 * land rather than a small island or the thin tip of one; random maps are laid out with their
 * Halls in mind and keep to the back.
 */
export function suggestBases(raw: Tile[], mirror: boolean, count = 2, roomy = false): Bases {
  const home = startSpots(count);
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  // how big each piece of land is
  const piece = new Int32Array(COLS * ROWS).fill(-1);
  const sizes: number[] = [];
  for (let i = 0; i < COLS * ROWS; i++) {
    if (piece[i]! >= 0 || sea(raw[i]!)) continue;
    const id = sizes.length;
    let n = 0;
    const todo = [i];
    piece[i] = id;
    while (todo.length) {
      const j = todo.pop()!;
      n++;
      const x = j % COLS;
      const y = (j - x) / COLS;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const k = j + dy * COLS + dx;
        if (inside(x + dx, y + dy) && piece[k]! < 0 && !sea(raw[k]!)) {
          piece[k] = id;
          todo.push(k);
        }
      }
    }
    sizes.push(n);
  }
  const enough = Math.min(500, COLS * ROWS * 0.06);
  const deepest = roomy ? Math.max(24, Math.floor(ROWS / 2) - 10) : 24;
  const best = (seat: number) => {
    let pick = home[seat]!;
    let score = 1e9;
    for (let y = 4; y <= deepest; y += 2) {
      for (let x = 5; x <= COLS - 8; x += 2) {
        const at = clampBase({ x, y: isNorth(seat) ? y : ROWS - 3 - y }, seat, count);
        let s = Math.abs(at.x - home[seat]!.x) * 0.5 + Math.abs(y - 9) * 0.8;
        for (let dy = -CLEAR; dy <= CLEAR; dy++) {
          for (let dx = -CLEAR; dx <= CLEAR; dx++) {
            const tx = at.x + 1 + dx;
            const ty = at.y + 1 + dy;
            const t = !inside(tx, ty) ? "~" : raw[ty * COLS + tx]!;
            if (sea(t)) s += 2;
            else if (!open(t)) s += 0.5;
          }
        }
        if (!roomy) {
          if (s < score) {
            score = s;
            pick = at;
          }
          continue;
        }
        // room to grow: water a little further out (the map's edge is no loss here)
        for (let dy = -13; dy <= 13; dy += 2)
          for (let dx = -13; dx <= 13; dx += 2) {
            const tx = at.x + 1 + dx;
            const ty = at.y + 1 + dy;
            if (inside(tx, ty) && sea(raw[ty * COLS + tx]!)) s += 0.6;
          }
        // a small island, or a speck of the picture
        const id = piece[(at.y + 1) * COLS + at.x + 1]!;
        s += Math.max(0, 1 - (id >= 0 ? sizes[id]! : 0) / enough) * 150;
        if (s < score) {
          score = s;
          pick = at;
        }
      }
    }
    return pick;
  };
  return mirror ? evenBases(best(lead(count)), count) : home.map((_, seat) => best(seat));
}

/** how many resources the game adds to a drawn map: 2 fills every side up to a fair amount,
 * 1 only puts small piles by a Hall that has none, 0 adds nothing */
export type Extra = 0 | 1 | 2;

/** moat: put open sea between every player's part of the map, so each starts on its own island. */
export type Water = { moat?: boolean };

/**
 * Turns a tile map into a playable one: dry starting areas and enough of every resource for each
 * player (as much as `extra` asks), on the player's own land. Water is never filled in to join
 * one player to another: whatever the map has between them stays.
 */
export function finishMap(raw: Tile[], wanted: Bases, mirror: boolean, extra: Extra = 2, water: Water = {}): { grid: string[]; bases: Bases } {
  const HALF = ROWS / 2;
  const MIDX = COLS / 2;
  const count = wanted.length;
  const four = count > 2;
  const five = count > 4;
  const t = raw.slice();
  // on a fair map each Hall keeps to its own part; on any other it may stand anywhere
  const free = freeBases(mirror, count);
  const clamped = wanted.map((s, seat) => (free ? onMap(s) : clampBase(s, seat, count)));
  const bases = mirror ? evenBases(clamped[lead(count)]!, count) : clamped;
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
  const zone = zonesOf(bases, !free);
  const areas = bases.map((base, seat) => {
    let x0 = COLS, x1 = 0, y0 = ROWS, y1 = 0;
    for (let i = 0; i < zone.length; i++) {
      if (zone[i] !== seat) continue;
      const x = i % COLS;
      const y = (i - x) / COLS;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1);
    }
    // f: which way the Hall faces, down the map from the top half or up it from the bottom
    return { base, seat, f: (free ? topSpot(base) : isNorth(seat)) ? 1 : -1, x0, x1: Math.max(x0, x1), y0, y1: Math.max(y0, y1) };
  });
  const own = (a: { seat: number }, x: number, y: number) => inside(x, y) && zone[y * COLS + x] === a.seat;
  type Area = (typeof areas)[number];
  let seed = 7919;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);

  const dist = (x: number, y: number, b: Spot) => Math.hypot(x - (b.x + 1), y - (b.y + 1));
  for (const b of bases) {
    for (let y = b.y - CLEAR; y <= b.y + 2 + CLEAR; y++)
      for (let x = b.x - CLEAR; x <= b.x + 2 + CLEAR; x++)
        // (the ground round a Hall is cleared for building: a hill may stay, nothing rougher)
        if (inside(x, y) && dist(x, y, b) <= CLEAR + 0.3 && !(t[y * COLS + x] === "." || t[y * COLS + x] === "D" || t[y * COLS + x] === "h")) t[y * COLS + x] = ".";
  }
  // islands: a channel of sea along every border between two players' parts
  const wy = 3;
  const wx = five ? 2 : 3;
  const channel = (x: number, y: number) => {
    if (!water.moat) return false;
    // within a few tiles of the edge of its player's part: the tile that far off belongs to someone else
    const z = zone[y * COLS + x];
    const other = (nx: number, ny: number) => inside(nx, ny) && zone[ny * COLS + nx] !== z;
    return other(x, y - wy) || other(x, y + wy) || other(x - wx, y) || other(x + wx, y);
  };
  const flood = () => {
    if (water.moat) for (let i = 0; i < t.length; i++) if (channel(i % COLS, Math.floor(i / COLS))) t[i] = "~";
  };
  flood();
  const clearOfBases = (x: number, y: number, by: number) => bases.every((b) => dist(x, y, b) > by);
  const blob = (cx: number, cy: number, r: number, c: Tile, a: Area) => {
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (!own(a, x, y) || Math.hypot(x - cx, y - cy) > r + 0.3) continue;
        // (mountains, lava and gorges are left as they are)
        const was = t[y * COLS + x]!;
        if (clearOfBases(x, y, CLEAR + 0.5) && !channel(x, y) && !sea(was) && was !== "M" && was !== "L" && was !== "g") t[y * COLS + x] = c;
      }
  };
  const tally = (c: Tile, a: Area, near?: number) => {
    let n = 0;
    for (let y = a.y0; y < a.y1; y++)
      for (let x = a.x0; x < a.x1; x++) if (t[y * COLS + x] === c && own(a, x, y) && (!near || dist(x, y, a.base) <= near)) n++;
    return n;
  };

  const starters: { c: Tile; need: number; at: [number, number, number][] }[] = [
    { c: "B", need: 5, at: [[-9, 3, 1.3]] },
    { c: "T", need: 24, at: [[-10, -3, 2.6], [10, 4, 2.4]] },
    { c: "G", need: 4, at: [[10, -3, 1.2]] },
    { c: "S", need: 3, at: [[-7, 9, 1.1]] },
  ];
  const totals: [Tile, number][] = four ? [["T", 60], ["B", 8], ["G", 10], ["S", 8]] : [["T", 100], ["B", 12], ["G", 18], ["S", 14]];
  const worked = mirror ? [areas[lead(count)]!] : areas;
  for (const a of extra ? worked : []) {
    for (const s of starters) {
      if (tally(s.c, a, 15) >= s.need) continue;
      for (const [dx, dy, r] of s.at) {
        const cx = a.base.x + 1 + dx;
        const flip = !own(a, cx - 2, a.base.y + 1 + dy * a.f) || !own(a, cx + 2, a.base.y + 1 + dy * a.f) ? -1 : 1;
        blob(a.base.x + 1 + dx * flip, a.base.y + 1 + dy * a.f, r, s.c, a);
      }
    }
    for (const [c, need] of extra > 1 ? totals : []) {
      for (let tries = 0; tries < 80 && tally(c, a) < need; tries++) {
        const x = a.x0 + 2 + Math.floor(rand() * (a.x1 - a.x0 - 4));
        const y = a.y0 + 3 + Math.floor(rand() * (a.y1 - a.y0 - 6));
        if (own(a, x, y) && open(t[y * COLS + x]!) && dist(x, y, a.base) > 12) blob(x, y, c === "T" ? 2.8 : 1.3, c, a);
      }
    }
  }
  // Cramped or crowded maps: if a starting resource still did not fit, place it on the nearest free tiles.
  const resource = (c: Tile) => c === "B" || c === "G" || c === "S";
  for (const a of extra > 1 ? worked : []) {
    for (const [c, min] of [["B", 4], ["G", 4], ["S", 3], ["T", 12]] as const) {
      let short = min - tally(c, a);
      if (short <= 0) continue;
      const spots: { i: number; d: number }[] = [];
      for (let y = a.y0 + 1; y < a.y1 - 2; y++)
        for (let x = a.x0 + 1; x < a.x1 - 1; x++) {
          const i = y * COLS + x;
          if (own(a, x, y) && t[i] !== c && !resource(t[i]!) && !sea(t[i]!) && clearOfBases(x, y, CLEAR + 0.5) && !channel(x, y)) spots.push({ i, d: dist(x, y, a.base) });
        }
      spots.sort((m, n) => m.d - n.d);
      for (const spot of spots) {
        if (short-- <= 0) break;
        t[spot.i] = c;
      }
    }
  }
  const copyOut = () => {
    if (!mirror) return;
    if (four) for (let y = 0; y < HALF; y++) for (let x = 0; x < MIDX; x++) t[y * COLS + COLS - 1 - x] = t[y * COLS + x]!;
    for (let y = 0; y < HALF; y++) for (let x = 0; x < COLS; x++) t[(ROWS - 1 - y) * COLS + x] = t[y * COLS + x]!;
  };
  copyOut();

  // Cheapest route to a goal, turning as few blocked tiles as possible into road.
  const carve = (from: Spot, goal: (i: number) => boolean, within?: (i: number) => boolean) => {
    const N = COLS * ROWS;
    const cost = new Int32Array(N).fill(1e9);
    const prev = new Int32Array(N).fill(-1);
    const start = from.y * COLS + from.x;
    cost[start] = 0;
    let now = [start];
    let later: number[] = [];
    for (let level = 0; now.length || later.length; level++) {
      while (now.length) {
        const c = now.pop()!;
        if (cost[c] !== level) continue;
        if (goal(c)) {
          for (let i = prev[c]!; i >= 0; i = prev[i]!) {
            if (open(t[i]!)) continue;
            t[i] = "D";
            const beside = i % COLS < COLS - 1 ? i + 1 : i - 1;
            if (!open(t[beside]!) && !resource(t[beside]!) && !sea(t[beside]!) && !goal(beside) && (!within || within(beside))) t[beside] = "D";
          }
          return;
        }
        const x = c % COLS;
        for (const n of [x > 0 ? c - 1 : -1, x < COLS - 1 ? c + 1 : -1, c - COLS, c + COLS]) {
          // roads go through woods and rocks, never across water
          if (n < 0 || n >= N || (within && !within(n)) || t[n] === "~" || t[n] === "F") continue;
          const step = open(t[n]!) || goal(n) ? 0 : 1;
          if (level + step < cost[n]!) {
            cost[n] = level + step;
            prev[n] = c;
            (step ? later : now).push(n);
          }
        }
      }
      now = later;
      later = [];
    }
  };
  const front = (a: Area) => ({ x: a.base.x + 1, y: a.f > 0 ? a.base.y + 3 : a.base.y - 1 });
  const has = (a: Area, i: number) => {
    const x = i % COLS;
    const y = Math.floor(i / COLS);
    return own(a, x, y);
  };
  for (const a of worked) {
    for (const c of ["T", "B", "G", "S"] as const) carve(front(a), (i) => t[i] === c && has(a, i), mirror ? (i) => has(a, i) : undefined);
  }
  // anything a player could only reach over water is put again on their own shore
  for (const a of extra ? worked : []) {
    const reach = new Uint8Array(COLS * ROWS);
    const f = front(a);
    const q = [f.y * COLS + f.x];
    reach[q[0]!] = 1;
    while (q.length) {
      const c = q.pop()!;
      const x = c % COLS;
      for (const n of [x > 0 ? c - 1 : -1, x < COLS - 1 ? c + 1 : -1, c - COLS, c + COLS]) {
        if (n < 0 || n >= COLS * ROWS || reach[n] || !has(a, n) || channel(n % COLS, Math.floor(n / COLS))) continue;
        const k = t[n]!;
        if (k === "~" || k === "F") continue;
        reach[n] = 1;
        // trees can be cut through; other resources are gathered from beside them
        if (open(k) || k === "T") q.push(n);
      }
    }
    for (const [c, need] of [["T", 12], ["B", 4], ["G", 4], ["S", 3]] as const) {
      let got = 0;
      for (let i = 0; i < reach.length; i++) if (reach[i] && t[i] === c) got++;
      if (got >= Math.min(need, 2)) continue;
      const spots: { i: number; d: number }[] = [];
      for (let i = 0; i < reach.length; i++) {
        const x = i % COLS;
        const y = Math.floor(i / COLS);
        const d = dist(x, y, a.base);
        if (reach[i] && open(t[i]!) && d > 3.6) spots.push({ i, d: Math.abs(d - 6) });
      }
      spots.sort((m, n) => m.d - n.d);
      for (const sp of spots.slice(0, need - got)) t[sp.i] = c;
    }
  }
  // a way through the woods between the Halls (never across water: the sea between them stays)
  for (const a of areas.slice(1)) {
    const to = front(a);
    carve(front(areas[0]!), (i) => i === to.y * COLS + to.x);
  }
  copyOut();
  flood();
  if (mirror) {
    // keep every part identical after the roads between the halls were cut
    for (let y = 0; y < ROWS; y++) {
      for (let x = 0; x < COLS; x++) {
        if (t[y * COLS + x] !== "D") continue;
        for (const mx of four ? [x, COLS - 1 - x] : [x]) t[y * COLS + mx] = t[(ROWS - 1 - y) * COLS + mx] = "D";
      }
    }
  }

  const grid: string[] = [];
  for (let y = 0; y < ROWS; y++) grid.push(t.slice(y * COLS, (y + 1) * COLS).join(""));
  return { grid, bases };
}

/**
 * A new random map to start from: woods, water and a few resources laid out by chance in one
 * player's part, ready for `finishMap` to copy fairly to the others, clear the bases, top up the
 * resources and cut the roads. The same seed always gives the same map.
 */
export function randomRaw(count: number, seed: number): { raw: Tile[]; bases: Bases; mirror: boolean } {
  let s = seed >>> 0 || 1;
  const rand = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const t: Tile[] = new Array<Tile>(COLS * ROWS).fill(".");
  const HALF = ROWS / 2;
  // a smooth random field: a grid of random values, blended, at a few sizes
  const field = (cell: number) => {
    const gw = Math.ceil(COLS / cell) + 2;
    const gh = Math.ceil(ROWS / cell) + 2;
    const g = Array.from({ length: gw * gh }, rand);
    return (x: number, y: number) => {
      const fx = x / cell;
      const fy = y / cell;
      const ix = Math.floor(fx);
      const iy = Math.floor(fy);
      const u = fx - ix;
      const v = fy - iy;
      const a = u * u * (3 - 2 * u);
      const b = v * v * (3 - 2 * v);
      const at = (i: number, j: number) => g[(j + 1) * gw + i + 1] ?? 0.5;
      return (at(ix, iy) * (1 - a) + at(ix + 1, iy) * a) * (1 - b) + (at(ix, iy + 1) * (1 - a) + at(ix + 1, iy + 1) * a) * b;
    };
  };
  const scale = Math.sqrt((COLS * ROWS) / (64 * 96));
  const big = field(14 * Math.max(0.7, scale * 0.8));
  const mid = field(6);
  const small = field(2.5);
  const woods = field(9);
  const wetF = (x: number, y: number) => big(x, y) * 0.6 + mid(x, y) * 0.3 + small(x, y) * 0.1;
  const trees = (x: number, y: number) => woods(x, y) * 0.65 + mid(x + 31, y + 17) * 0.25 + small(x + 7, y + 3) * 0.1;
  const fine = field(1.6);
  /** patches of a few tiles: scree, glaciers, ice fields */
  const patch = field(3.2);
  // With two to four players one part is made and copied fairly to the others; with five the
  // whole map is its own. Land features are laid out in the part that is kept.
  const mirror = count <= 4;
  const four = count > 2 && count <= 4;
  const partW = four ? Math.floor(COLS / 2) : COLS;
  const parts = mirror ? [{ y0: 0, y1: HALF }] : [{ y0: 0, y1: HALF }, { y0: HALF, y1: ROWS }];
  const inside = (x: number, y: number) => x >= 0 && y >= 0 && x < COLS && y < ROWS;

  // The kind of country this is. It sets how many ranges and volcanoes there are, how wet and how
  // cold the land is; then everything follows from the lie of the land, as it would in the world:
  // ridges with foothills and scree at their feet, volcanoes with lava running down from the crater
  // through ash into forest, marsh and swamp low down by the water, ice where it is cold.
  const climate = (["mild", "mild", "highland", "volcanic", "wetland", "frozen"] as const)[Math.floor(rand() * 6)]!;
  const sea = rand() < 0.55;
  const seaLeft = sea && rand() < 0.8;
  const seaRight = sea && (!seaLeft || rand() < 0.5);
  const river = rand() < 0.5;
  const lakes = (climate === "wetland" ? 0.64 : 0.66) + rand() * 0.08;
  const forest = 0.6 + rand() * 0.08;
  const cold = climate === "frozen";
  const pick = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const ranges = climate === "highland" ? pick(2, 3) : climate === "frozen" ? pick(1, 2) : climate === "volcanic" ? pick(0, 1) : climate === "wetland" ? pick(0, 1) : pick(0, 2);
  const volcanoes = climate === "volcanic" ? pick(1, 2) : climate === "mild" && rand() < 0.15 ? 1 : 0;

  // ---- mountain ranges: a main ridge, wandering, with spurs off either side and a pass or two ----
  type Seg = { ax: number; ay: number; bx: number; by: number; spur: boolean; pass: boolean };
  const segs: Seg[] = [];
  for (const part of parts)
    for (let k = 0; k < Math.round(ranges * Math.max(1, scale * 0.8)); k++) {
      let x = 4 + rand() * (partW - 8);
      let y = part.y0 + 4 + rand() * (part.y1 - part.y0 - 8);
      let a = rand() * Math.PI * 2;
      const len = Math.round((9 + rand() * 9) * Math.max(1, scale));
      let side = rand() < 0.5 ? 1 : -1;
      let nextSpur = 2 + Math.floor(rand() * 3);
      let nextPass = 5 + Math.floor(rand() * 5);
      for (let st = 0; st < len; st++) {
        a += (rand() - 0.5) * 0.5;
        const nx = x + Math.cos(a);
        const ny = y + Math.sin(a);
        if (nx < 2 || ny < part.y0 + 2 || nx > partW - 3 || ny > part.y1 - 3) {
          a += Math.PI * 0.6;
          continue;
        }
        const pass = --nextPass === 0;
        if (pass) nextPass = 6 + Math.floor(rand() * 5);
        segs.push({ ax: x, ay: y, bx: nx, by: ny, spur: false, pass });
        if (--nextSpur === 0) {
          // a spur running down from the crest, to alternate sides
          nextSpur = 2 + Math.floor(rand() * 3);
          side = -side;
          let sa = a + side * (0.9 + rand() * 0.6);
          let sx = nx;
          let sy = ny;
          const sl = 2 + Math.floor(rand() * 3);
          for (let q = 0; q < sl; q++) {
            sa += (rand() - 0.5) * 0.4;
            const tx = sx + Math.cos(sa);
            const ty = sy + Math.sin(sa);
            segs.push({ ax: sx, ay: sy, bx: tx, by: ty, spur: true, pass: false });
            sx = tx;
            sy = ty;
          }
        }
        x = nx;
        y = ny;
      }
    }
  const segDist = (px: number, py: number, g: Seg) => {
    const vx = g.bx - g.ax;
    const vy = g.by - g.ay;
    const k = Math.max(0, Math.min(1, ((px - g.ax) * vx + (py - g.ay) * vy) / (vx * vx + vy * vy || 1)));
    return Math.hypot(px - g.ax - vx * k, py - g.ay - vy * k);
  };

  // ---- volcanoes: a cone round a crater of lava, lava running down its sides ----
  type Volcano = { x: number; y: number; r: number };
  const cones: Volcano[] = [];
  for (const part of parts)
    for (let k = 0; k < volcanoes; k++) {
      const r = (5 + rand() * 2) * Math.max(1, Math.sqrt(scale));
      cones.push({ x: r + 2 + rand() * Math.max(1, partW - 2 * r - 4), y: part.y0 + r + 2 + rand() * Math.max(1, part.y1 - part.y0 - 2 * r - 4), r });
    }
  const lavaRun = new Set<number>();
  for (const v of cones) {
    const flows = 2 + Math.floor(rand() * 2);
    for (let f = 0; f < flows; f++) {
      let a = (f / flows) * Math.PI * 2 + rand() * 1.2;
      let x = v.x;
      let y = v.y;
      const len = v.r * (1 + rand() * 0.4);
      for (let d = 0; d < len; d += 0.5) {
        a += (rand() - 0.5) * 0.35;
        x += Math.cos(a) * 0.5;
        y += Math.sin(a) * 0.5;
        const ix = Math.round(x);
        const iy = Math.round(y);
        if (inside(ix, iy)) lavaRun.add(iy * COLS + ix);
      }
    }
  }

  // ---- canyons: gorges cut by old torrents running down off the ranges, crossed by a pass now and then ----
  const canyon = new Set<number>();
  const mains = segs.filter((g) => !g.spur);
  const gorges = mains.length && !cold ? (climate === "highland" ? pick(1, 2) : climate === "volcanic" ? pick(0, 1) : rand() < 0.35 ? 1 : 0) : 0;
  for (let k = 0; k < gorges * parts.length; k++) {
    const g = mains[Math.floor(rand() * mains.length)]!;
    const side = rand() < 0.5 ? 1 : -1;
    let a = Math.atan2(g.by - g.ay, g.bx - g.ax) + side * Math.PI * 0.5;
    let x = g.bx + Math.cos(a) * 2.5;
    let y = g.by + Math.sin(a) * 2.5;
    const len = 7 + rand() * 7 * Math.max(1, scale);
    for (let st = 0; st < len; st++) {
      a += (rand() - 0.5) * 0.6;
      x += Math.cos(a);
      y += Math.sin(a);
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (st % 7 === 5 || !inside(ix, iy)) continue;
      canyon.add(iy * COLS + ix);
      if (st > 2) canyon.add(iy * COLS + Math.min(COLS - 1, ix + 1));
    }
  }

  // ---- the land, tile by tile ----
  const wetness = new Float32Array(COLS * ROWS);
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      const coast = 2 + Math.round(small(x, y + 50) * 3 + mid(x + 90, y) * 4 * scale);
      let dr = 99;
      let crest = false;
      for (const g of segs) {
        const d = segDist(x, y, g) * (g.spur ? 1.35 : 1);
        if (d < dr) {
          dr = d;
          crest = !g.pass;
        }
      }
      let dv = 99;
      let cone: Volcano | null = null;
      for (const v of cones) {
        const d = Math.hypot(x - v.x, y - v.y) / v.r;
        if (d < dv) {
          dv = d;
          cone = v;
        }
      }
      const jag = (fine(x + 3, y + 9) - 0.5) * 0.7;
      const w = wetF(x, y);
      wetness[i] = w;
      let c: Tile = ".";
      if ((seaLeft && x < coast) || (seaRight && x >= COLS - coast)) c = "~";
      else if (cone && dv + jag * 0.1 < 0.27) c = "L"; // the crater
      else if (lavaRun.has(i) && dv < 1.3 && dv > 0.45) c = "L"; // lava flowing down
      else if (cone && dv + jag * 0.2 < 0.55) c = lavaRun.has(i) && dv > 0.3 ? "L" : "M"; // the cone (lava breaks out through it)
      else if (cone && dv + jag * 0.25 < 0.78) c = "r"; // ash and cinders
      else if (cone && dv + jag * 0.25 < 0.98) c = "h"; // its lower slopes
      else if (dr + jag < 0.8 && crest) c = "M"; // the crest of a range
      else if (dr + jag < 2.3) c = cold && dr + jag < 1.7 && patch(x, y + 40) > 0.5 ? "i" : "h"; // foothills (glaciers where it is cold)
      else if (dr + jag < 3.2 && patch(x + 20, y) > 0.52) c = "r"; // scree at the foot
      else if (canyon.has(i)) c = "g";
      else if (w > lakes) c = "~";
      else if (cone && dv < 2.3 && trees(x, y) * 0.5 + (2.3 - dv) * 0.5 + (fine(x, y) - 0.5) * 0.25 > 0.62) c = "T"; // forest on the rich volcanic soil, thinning out
      else if (cold && w > lakes - 0.06) c = "i"; // frozen shallows and fen
      else if (cold && patch(x + 50, y + 30) > 0.72 && w > 0.45) c = "i"; // ice fields on the flat
      else if (trees(x, y) + (w - 0.5) * 0.25 > forest + (cold ? 0.06 : 0) + (climate === "highland" ? 0.03 : 0)) c = "T";
      t[i] = c;
    }
  if (river) {
    // a river between the halves, with fords to cross; where it runs through hills it cuts a gorge
    const width = 2 + Math.round(rand() * Math.max(1, scale));
    const fords = new Set<number>();
    const n = 2 + Math.floor(rand() * 2) + Math.floor(scale);
    for (let k = 0; k < n; k++) {
      const x = Math.floor(((k + 0.5) / n) * COLS + (rand() - 0.5) * 6);
      for (let d = -2; d <= 2; d++) fords.add(x + d);
    }
    for (let x = 0; x < COLS; x++) {
      const bend = Math.round((mid(x, 300) - 0.5) * 6 * Math.max(1, scale * 0.7));
      for (let k = 0; k < width; k++) {
        const y = HALF - 1 - k + Math.min(0, bend);
        if (y < 0) continue;
        t[y * COLS + x] = fords.has(x) ? "f" : "~";
      }
    }
  }
  // (a gorge ends before it meets water: it opens out into scree)
  for (let i = 0; i < COLS * ROWS; i++)
    if (t[i] === "g") {
      const x = i % COLS;
      for (const j of [x > 0 ? i - 1 : -1, x < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS, x > 0 ? i - COLS - 1 : -1, x < COLS - 1 ? i - COLS + 1 : -1, x > 0 ? i + COLS - 1 : -1, x < COLS - 1 ? i + COLS + 1 : -1])
        if (j >= 0 && j < COLS * ROWS && (t[j] === "~" || t[j] === "f")) t[i] = "r";
    }
  // Wet ground lies low by still and running water: marsh along the shores, swamp where the
  // woods come down to it (frozen fen where it is cold), and more of it in wet country.
  const reachWet = climate === "wetland" ? 3.2 : 1.6;
  const shore = new Float32Array(COLS * ROWS).fill(99);
  const q: number[] = [];
  for (let i = 0; i < COLS * ROWS; i++)
    if (t[i] === "~") {
      shore[i] = 0;
      q.push(i);
    }
  for (let h = 0; h < q.length; h++) {
    const i = q[h]!;
    const x = i % COLS;
    for (const j of [x > 0 ? i - 1 : -1, x < COLS - 1 ? i + 1 : -1, i - COLS, i + COLS]) {
      if (j < 0 || j >= COLS * ROWS || shore[j]! <= shore[i]! + 1) continue;
      shore[j] = shore[i]! + 1;
      if (shore[j]! < 5) q.push(j);
    }
  }
  for (let y = 0; y < ROWS; y++)
    for (let x = 0; x < COLS; x++) {
      const i = y * COLS + x;
      const c = t[i]!;
      if (c !== "." && c !== "T") continue;
      // (the open sea's shore is beach and meadow; it is lakes and rivers that make wet ground)
      const lakeSide = !((seaLeft && x < 9) || (seaRight && x >= COLS - 9));
      const d = shore[i]! + (fine(x + 11, y + 23) - 0.5) * 2;
      if (lakeSide && d <= reachWet && wetness[i]! > 0.42) t[i] = cold ? "i" : c === "T" || trees(x, y) > forest - 0.06 ? "w" : "m";
    }
  // No land is left cut off: a piece walled in by lakes, rock or lava is joined to the rest by
  // the shortest way, as a ford through the shallows or a pass through the rock.
  {
    // (only the part that is kept counts: the rest is a copy of it)
    const keptW = mirror ? partW : COLS;
    const keptH = mirror ? HALF : ROWS;
    const kept = (i: number) => i % COLS < keptW && Math.floor(i / COLS) < keptH;
    const ground = (c: Tile) => c !== "~" && c !== "M" && c !== "L" && c !== "g";
    const part = new Int32Array(COLS * ROWS).fill(-1);
    const sizes: number[] = [];
    for (let i = 0; i < COLS * ROWS; i++) {
      if (part[i]! >= 0 || !ground(t[i]!) || !kept(i)) continue;
      const id = sizes.length;
      const todo = [i];
      part[i] = id;
      for (let h = 0; h < todo.length; h++) {
        const j = todo[h]!;
        const x = j % COLS;
        for (const n of [x > 0 ? j - 1 : -1, x < COLS - 1 ? j + 1 : -1, j - COLS, j + COLS])
          if (n >= 0 && n < COLS * ROWS && part[n]! < 0 && ground(t[n]!) && kept(n)) {
            part[n] = id;
            todo.push(n);
          }
      }
      sizes.push(todo.length);
    }
    const main = sizes.indexOf(Math.max(...sizes, 0));
    // the main land must also reach the edges of the kept part where its copies meet it
    const seams: number[] = [];
    if (mirror) seams.push(-10);
    if (mirror && four) seams.push(-11);
    for (let id = 0; id < sizes.length + seams.length; id++) {
      const seam = id >= sizes.length ? seams[id - sizes.length]! : 0;
      if (!seam && (id === main || sizes[id]! < 12)) continue;
      if (seam) {
        let touches = false;
        for (let i = 0; i < COLS * ROWS && !touches; i++)
          if (part[i] === main && (seam === -10 ? Math.floor(i / COLS) === keptH - 1 : i % COLS === keptW - 1)) touches = true;
        if (touches) continue;
      }
      // the shortest way from this piece to the main land
      const from = new Int32Array(COLS * ROWS).fill(-2);
      const todo: number[] = [];
      const src = seam ? main : id;
      const goal = (n: number) => (seam === -10 ? Math.floor(n / COLS) === keptH - 1 : seam === -11 ? n % COLS === keptW - 1 : part[n] === main);
      for (let i = 0; i < COLS * ROWS; i++)
        if (part[i] === src) {
          from[i] = -1;
          todo.push(i);
        }
      let end = -1;
      for (let h = 0; h < todo.length && end < 0; h++) {
        const j = todo[h]!;
        const x = j % COLS;
        for (const n of [x > 0 ? j - 1 : -1, x < COLS - 1 ? j + 1 : -1, j - COLS, j + COLS]) {
          if (n < 0 || n >= COLS * ROWS || from[n] !== -2 || !kept(n)) continue;
          from[n] = j;
          if (goal(n)) {
            end = n;
            break;
          }
          todo.push(n);
        }
      }
      for (let j = end; j >= 0 && part[j] !== src; j = from[j]!) {
        const c = t[j]!;
        if (c === "~") t[j] = "f";
        else if (c === "M") t[j] = "h";
        else if (c === "L" || c === "g") t[j] = "r";
        // (and the whole piece now counts as part of the main land)
      }
      if (!seam) for (let i = 0; i < COLS * ROWS; i++) if (part[i] === id) part[i] = main;
    }
  }
  // Resources where they belong: gold and stone in the hills and at the foot of the ranges and
  // cones, berries at the edge of the woods. The rest are topped up fairly.
  const near = (i: number, f: (c: Tile) => boolean, r: number) => {
    const x = i % COLS;
    const y = (i - x) / COLS;
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (inside(x + dx, y + dy) && f(t[(y + dy) * COLS + x + dx]!)) return true;
    return false;
  };
  const scatter = (c: Tile, piles: number, r: number, fits: (i: number) => boolean) => {
    for (let k = 0; k < piles; k++) {
      let best = -1;
      for (let tries = 0; tries < 40 && best < 0; tries++) {
        const cx = Math.floor(3 + rand() * (partW - 6));
        const cy = Math.floor(3 + rand() * (HALF - 6));
        const i = cy * COLS + cx;
        if (t[i] === "." && fits(i)) best = i;
      }
      if (best < 0) continue;
      const cx = best % COLS;
      const cy = (best - cx) / COLS;
      for (let y = Math.floor(cy - r); y <= cy + r; y++)
        for (let x = Math.floor(cx - r); x <= cx + r; x++)
          if (inside(x, y) && Math.hypot(x - cx, y - cy) <= r + 0.2 && t[y * COLS + x] === ".") t[y * COLS + x] = c;
    }
  };
  const area = scale * scale;
  const rocky = (c: Tile) => c === "M" || c === "h" || c === "r";
  scatter("G", Math.round(1 + rand() * 2 * area), 1.1, (i) => near(i, rocky, 2) || !segs.length);
  scatter("S", Math.round(1 + rand() * 2 * area), 1.1, (i) => near(i, (c) => c === "M" || c === "r", 3) || (!segs.length && !cones.length));
  scatter("B", Math.round(1 + rand() * 2 * area), 1.2, (i) => near(i, (c) => c === "T", 2));
  return { raw: t, bases: suggestBases(t, mirror, layoutFor(count)), mirror };
}

/** A whole random map, finished and fair, for this many players; with islands, each starts on its own. */
export function randomMap(count: number, seed: number, islands = false) {
  const r = randomRaw(count, seed);
  return finishMap(r.raw, r.bases, r.mirror, 2, { moat: islands });
}
