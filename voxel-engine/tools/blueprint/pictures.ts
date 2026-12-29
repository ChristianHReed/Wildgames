/**
 * The pictures for the blueprint: the game's own models drawn here in software, each in a square of its own, from the front and a
 * little above. A thing with no model of its own keeps its drawn icon.
 */
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import type { Node } from "./graph";
import { hex, type Part } from "../../farm/farm-scene";
import { gearMesh } from "../../farm/armory";
import { arrowModel, looseTool, type ToolKind } from "../../farm/tools";
import { packMesh } from "../../farm/backpack";
import { DEFAULT_LOOK, bodyOf } from "../../farm/looks";
import { decorModel } from "../../game/decor";
import { furnitureTris, YARD } from "../../game/yard";
import { SPECIES, catchModel } from "../../game/catches";
import { FLEET, specOf } from "../../game/fleet";
import { Boat } from "../../game/boat";
import { barrel, chest, crate, jar as bigJar } from "../../game/props";
import { barnModel, bench, compostBin, dryingRack, home, smokehouse } from "../../game/property";
import { breadOven, campfire, quern, stewPot } from "../../game/models";
import { drawBeast, moveBeast, standing } from "../../island/chain/beasts";
import { wildBeasts } from "../../medieval/beasts";
import { cartHorse, saddleHorse } from "../../medieval/horse";
import * as K from "../../medieval/kit";
import * as L from "../../medieval/loose";
import * as W from "../../medieval/wares";
import { PLANTS, type PlantName } from "../../medieval/undergrowth";
import { TREES } from "../../medieval/trees";
import { ROCKS } from "../../medieval/rocks";
import { SEASONS } from "../../game/seasons";
import { bears, fruits } from "../../medieval/forage";
import { treeNo, type TreeName } from "../../medieval/trees";
import { colourIn } from "./season";
import { treeIds } from "./live";
import type { Scene } from "../../farm/scene";

const M = K.M, c = hex, SIZE = 112, SS = 3, COLS = 20;
/** triangles as x y z r g b a vertex */
type T = ArrayLike<number>;
const seven = (m: ArrayLike<number>) => { const o: number[] = []; for (let i = 0; i < m.length; i++) if (i % 7 < 6) o.push(m[i]!); return o; };
const of = (p: readonly Part[]) => { const o: number[] = []; for (const q of p) if (!q.cellsOnly) for (let i = 0; i < q.tris.length; i++) o.push(q.tris[i]!); return o; };
const moved = (t: T, x: number, y: number, z: number, turn = 0) => { const o: number[] = [], a = Math.cos(turn), b = Math.sin(turn); for (let i = 0; i < t.length; i += 6) o.push(t[i]! * a + t[i + 2]! * b + x, t[i + 1]! + y, -t[i]! * b + t[i + 2]! * a + z, t[i + 3]!, t[i + 4]!, t[i + 5]!); return o; };
/** how a thing is turned to be seen: round y, and laid over in the picture (a sword points up and to the right) */
type View = { t: T; yaw?: number; up?: number; roll?: number };

function beast(kind: string, coat = 0): View { const m: number[] = [], a = { kind, state: "look" as const, ph: 0.3, coat }; moveBeast(a, 0, 0, 0, 0, 0, 0.01); drawBeast(m, 0, a, standing(0, 0, 0, 0), 0, { lo: false } as never); return { t: seven(m), yaw: 0.95, up: 0.28 }; }
function boat(id: string): View { const cls = FLEET.find((f) => f.id === id)!, sea = { waterY: 0, half: 100, heightAt: () => -50 } as unknown as Scene, b = new Boat(sea, specOf(cls, { x: 0, z: 0, yaw: 0 })); b.set = b.setGoal = 1; b.full = 1; b.boom = 0.3; const m: number[] = []; b.mesh(m, 0); return { t: seven(m), yaw: 0.6, up: 0.22 }; }
const on = (body: number[], wheels: [number, number, number][]) => { const o = [...body]; for (const [x, r, z] of wheels) for (const s of [-1, 1]) o.push(...moved(K.loneWheel(r), s * x, r, z)); return o; };

/** what stands for each thing of the bag that has a model */
const GOODS: Record<string, () => View> = {
  Bread: () => ({ t: L.loaf() }), "Hazelnut bread": () => ({ t: L.roll() }), Apple: () => ({ t: L.apple(false) }), Cabbage: () => ({ t: L.cabbage() }), Lettuce: () => ({ t: L.cabbage() }), Cloth: () => ({ t: L.bolt(M.blue), yaw: 0.9 }), "Dyed cloth": () => ({ t: L.bolt(M.red), yaw: 0.9 }), Fish: () => ({ t: L.fish(), up: 0.9 }), Wool: () => ({ t: L.wool() }), Planks: () => ({ t: [...L.board(), ...moved(L.board(), 0.1, 0.07, 0.05, 0.12)], yaw: 0.9 }),
  Pottery: () => ({ t: W.jug(c("#b8683c")) }), Candles: () => ({ t: W.candle() }), Ham: () => ({ t: W.ham() }), Sausages: () => ({ t: W.links() }), Hide: () => ({ t: W.hides(c("#8a6a48")) }), Leather: () => ({ t: W.hides(c("#7a4a2c")) }), Ale: () => ({ t: W.keg(), yaw: 0.8 }), Flour: () => ({ t: W.sackOf() }), Clay: () => ({ t: W.clayHeap() }), Arrow: () => ({ t: seven(arrowModel()), yaw: 1.1 }), Salt: () => ({ t: W.saltBasket() }), Cask: () => ({ t: W.cask() }), Sailcloth: () => ({ t: W.canvas(), yaw: 0.8 }), Rope: () => ({ t: W.coil(), up: 0.7 }),
  "Salt meat": () => ({ t: W.ham(), yaw: 1 }), "Salt fish": () => ({ t: W.stockfish(true), yaw: 1 }), "Dried fish": () => ({ t: W.stockfish() }), Wine: () => ({ t: W.flask(c("#7a2f45")) }), Spices: () => ({ t: W.pouch(c("#c0452f")) }), "Jar of sardines": () => ({ t: L.jar(c("#8f9aa3"), 0.07) }), Passata: () => ({ t: L.jar(c("#c0392b"), 0.07) }), "Pickled onions": () => ({ t: L.jar(c("#e6dcb4"), 0.07) }), "Strawberry jam": () => ({ t: L.jar(c("#b8243c"), 0.07) }), "Cloudberry jam": () => ({ t: L.jar(c("#e09a34"), 0.07) }), "Hedgerow jam": () => ({ t: L.jar(c("#5a2340"), 0.07) }), Sauerkraut: () => ({ t: L.jar(c("#cfd39a"), 0.07) }), Honey: () => ({ t: L.jar(c("#e0a02c"), 0.07) }), "Dried herbs": () => ({ t: L.bunch(c("#6f8f3a")) }), Wheat: () => ({ t: L.stook() }), "Water jug": () => ({ t: W.jug(c("#8d9aa0")) }),
};
const STATION: Record<string, () => View> = { quern: () => ({ t: of(quern()) }), oven: () => ({ t: of(breadOven()) }), pot: () => ({ t: of(stewPot()) }), jars: () => ({ t: [...bench()] }), rack: () => ({ t: dryingRack() }), smoke: () => ({ t: smokehouse() }), compost: () => ({ t: compostBin() }) };

function modelOf(n: Node): View | null {
  const [kind, ...r] = n.id.split(":"), id = r.join(":");
  switch (kind) {
    case "gear": { if (n.st !== "live") return null; const m = gearMesh(id); if (/shield$/.test(id)) return { t: seven(m), yaw: Math.PI - 0.35, up: 0.1 }; if (/bow$/.test(id)) return { t: seven(m), yaw: Math.PI / 2 - 0.2, up: 0.05, roll: -0.5 }; if (/sword$|spear$|axe$|^mace$|club$/.test(id)) return { t: seven(m), yaw: /axe$/.test(id) ? Math.PI / 2 : 0.4, up: 0.1, roll: -0.75 }; return { t: seven(m), yaw: Math.PI + 0.5, up: 0.15 }; }
    case "tool": { if (id === "Hammer") return { t: L.hammer(), yaw: 0.9 }; if (id === "Tongs") return { t: L.tongs(), yaw: 1.2 }; if (id === "Plane") return { t: L.plane(), yaw: 0.9 }; return { t: seven(looseTool(id as ToolKind)), yaw: id === "can" || id === "pots" ? 0.8 : Math.PI / 2 - 0.4, up: 0.15, roll: id === "can" || id === "pots" ? 0 : -0.6 }; }
    case "decor": return { t: decorModel(id), yaw: 0.45, up: /rug/.test(id) ? 0.8 : 0.22 };
    case "fish": { const s = SPECIES.find((x) => x.name === id); return s ? { t: seven6(catchModel(s, Math.round((s.min + s.max) / 2))), yaw: s.shape === "crab" || s.shape === "lobster" || s.shape === "ray" ? 0.6 : 0.25, up: s.shape === "crab" || s.shape === "lobster" || s.shape === "ray" || s.shape === "octopus" ? 0.75 : 0.2 } : null; }
    case "animal": { const k = ({ deer: "stag", boar: "boar", goat: "goat", wolf: "wolf", bear: "bear", lion: "lion", hare: "hare", elk: "elk", reindeer: "reindeer", beaver: "beaver", otter: "otter", seal: "seal", fox: "fox", grouse: "grouse", goose: "goose" } as Record<string, string>)[id]; return k ? beast(k) : null; }
    case "farm": return beast(id);
    case "plant": { const p = PLANTS[id as PlantName]; return p ? { t: colourIn(of(p.parts()), Math.max(0, SEASONS.findIndex((q) => bears(id as PlantName, q.id)))), up: 0.3 } : null; }
    case "tree": { const i = treeIds.find((t) => t[0] === n.id)![1]; return { t: colourIn(of(TREES[i]!.parts()), id in treeNo && fruits(id as TreeName, "autumn") ? 1.75 : 1), up: 0.12 }; }
    case "yard": { const y = YARD.find((q) => q.id === id)!; try { const t = furnitureTris(id); return t.length ? { t } : null; } catch { void y; return null; } }
    case "boat": return FLEET.some((f) => f.id === id) ? boat(id) : null;
    case "item": return GOODS[id]?.() ?? null;
    case "box": return { t: id === "chest" ? chest() : crate() };
    case "station": return STATION[id]?.() ?? null;
    case "pack": return { t: seven(packMesh(["pack-first", "pack-large", "pack-frame"].indexOf(id), bodyOf(DEFAULT_LOOK), 0.1)), yaw: Math.PI + 0.5 };
    case "upgrade": { const d: Record<string, () => View> = { "deed:rack": STATION.rack!, "deed:jars": STATION.jars!, "deed:smoke": STATION.smoke!, "deed:compost": () => ({ t: compostBin(true) }), "deed:barn": () => ({ t: barnModel() }), "deed:cottage": () => ({ t: home(2).tris }), "deed:farmhouse": () => ({ t: home(3).tris }), "deed:wagon": () => ({ t: on(K.farmWagon(), [[0.86, 0.58, 0], [0.86, 0.5, 2.3]]), yaw: 0.9 }) }; return d[id]?.() ?? null; }
    case "mech": { const d: Record<string, () => View> = { campfire: () => ({ t: campfire() }), riding: () => beast("mount"), driving: () => ({ t: on(K.farmCart(), [[0.8, 0.6, 0]]), yaw: 0.9 }), water: () => ({ t: barrel() }), keeping: () => ({ t: bigJar() }) }; return d[id]?.() ?? null; }
    case "rock": return { t: of(Object.values(ROCKS)[0]!.parts()) };
  }
  return null;
}
const seven6 = (m: ArrayLike<number>) => (m.length % 6 === 0 && m.length % 18 === 0 ? m : seven(m));

function draw(v: View, out: Uint8Array, stride: number, X: number, Y: number) {
  const S = SIZE * SS, yaw = v.yaw ?? 0.6, up = v.up ?? 0.35, cy = Math.cos(yaw), sy = Math.sin(yaw), cu = Math.cos(up), su = Math.sin(up), cr = Math.cos(v.roll ?? 0), sr = Math.sin(v.roll ?? 0), n = Math.floor(v.t.length / 6), P = new Float32Array(n * 3);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < n; i++) { const a = v.t[i * 6]!, b = v.t[i * 6 + 1]!, d = v.t[i * 6 + 2]!, x = a * cy - d * sy, z = a * sy + d * cy, y = b * cu - z * su, q = b * su + z * cu, u = x * cr - y * sr, w = x * sr + y * cr; P.set([u, w, q], i * 3); x0 = Math.min(x0, u); x1 = Math.max(x1, u); y0 = Math.min(y0, w); y1 = Math.max(y1, w); }
  const k = (S * 0.92) / Math.max(x1 - x0, y1 - y0, 1e-6), ox = S / 2 - ((x0 + x1) / 2) * k, oy = S / 2 + ((y0 + y1) / 2) * k, zb = new Float32Array(S * S).fill(-Infinity), col = new Float32Array(S * S * 3);
  for (let t = 0; t + 2 < n; t += 3) {
    const p = [0, 1, 2].map((j) => [P[(t + j) * 3]! * k + ox, oy - P[(t + j) * 3 + 1]! * k, P[(t + j) * 3 + 2]!] as const), [A, B, D] = p as [typeof p[0], typeof p[0], typeof p[0]], area = (B[0] - A[0]) * (D[1] - A[1]) - (B[1] - A[1]) * (D[0] - A[0]); if (Math.abs(area) < 1e-6) continue;
    const e = [P[(t + 1) * 3]! - P[t * 3]!, P[(t + 1) * 3 + 1]! - P[t * 3 + 1]!, P[(t + 1) * 3 + 2]! - P[t * 3 + 2]!] as const, f = [P[(t + 2) * 3]! - P[t * 3]!, P[(t + 2) * 3 + 1]! - P[t * 3 + 1]!, P[(t + 2) * 3 + 2]! - P[t * 3 + 2]!] as const;
    let nx = e[1] * f[2] - e[2] * f[1], ny = e[2] * f[0] - e[0] * f[2], nz = e[0] * f[1] - e[1] * f[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l; if (nz < 0) { nx = -nx; ny = -ny; nz = -nz; }
    const lit = 0.62 + 0.5 * Math.max(0, nx * -0.42 + ny * 0.74 + nz * 0.52), i6 = t * 6, r = v.t[i6 + 3]! * lit, g = v.t[i6 + 4]! * lit, b = v.t[i6 + 5]! * lit; if (v.t[i6 + 3]! < 0) continue;
    const ax = Math.max(0, Math.floor(Math.min(A[0], B[0], D[0]))), bx = Math.min(S - 1, Math.ceil(Math.max(A[0], B[0], D[0]))), ay = Math.max(0, Math.floor(Math.min(A[1], B[1], D[1]))), by = Math.min(S - 1, Math.ceil(Math.max(A[1], B[1], D[1])));
    for (let y = ay; y <= by; y++) for (let x = ax; x <= bx; x++) { const u = ((B[0] - x - 0.5) * (D[1] - y - 0.5) - (B[1] - y - 0.5) * (D[0] - x - 0.5)) / area, w = ((D[0] - x - 0.5) * (A[1] - y - 0.5) - (D[1] - y - 0.5) * (A[0] - x - 0.5)) / area, q = 1 - u - w; if (u < 0 || w < 0 || q < 0) continue; const z = u * A[2] + w * B[2] + q * D[2], o = y * S + x; if (z > zb[o]!) { zb[o] = z; col[o * 3] = r; col[o * 3 + 1] = g; col[o * 3 + 2] = b; } }
  }
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { let r = 0, g = 0, b = 0, a = 0; for (let j = 0; j < SS; j++) for (let i = 0; i < SS; i++) { const o = (y * SS + j) * S + x * SS + i; if (zb[o]! > -Infinity) { a++; r += col[o * 3]!; g += col[o * 3 + 1]!; b += col[o * 3 + 2]!; } } const o = ((Y + y) * stride + X + x) * 4; if (a) { out[o] = Math.min(255, (r / a) * 255); out[o + 1] = Math.min(255, (g / a) * 255); out[o + 2] = Math.min(255, (b / a) * 255); out[o + 3] = Math.round((a / (SS * SS)) * 255); } }
}

function png(w: number, h: number, px: Uint8Array) {
  const crcT = Array.from({ length: 256 }, (_, n) => { let k = n; for (let i = 0; i < 8; i++) k = k & 1 ? 0xedb88320 ^ (k >>> 1) : k >>> 1; return k >>> 0; }), crc = (b: Uint8Array) => { let k = 0xffffffff; for (const v of b) k = crcT[(k ^ v) & 255]! ^ (k >>> 8); return (k ^ 0xffffffff) >>> 0; };
  const chunk = (t: string, d: Uint8Array) => { const o = Buffer.alloc(d.length + 12); o.writeUInt32BE(d.length, 0); o.write(t, 4, "latin1"); o.set(d, 8); o.writeUInt32BE(crc(o.subarray(4, 8 + d.length)), 8 + d.length); return o; };
  const raw = Buffer.alloc((w * 4 + 1) * h); for (let y = 0; y < h; y++) raw.set(px.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1); const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))]);
}

export function pictures(nodes: Node[], out: string) {
  wildBeasts(); cartHorse(); saddleHorse(); const l: View[] = [], fail: string[] = [];
  for (const n of nodes) { try { const v = modelOf(n); if (v && v.t.length >= 18) { n.im = l.length; l.push(v); } } catch (e) { fail.push(`${n.id}: ${(e as Error).message}`); } }
  if (fail.length) console.log(`no picture of:\n  ${fail.join("\n  ")}`);
  const w = COLS * SIZE, h = Math.ceil(l.length / COLS) * SIZE, px = new Uint8Array(w * h * 4); l.forEach((v, i) => draw(v, px, w, (i % COLS) * SIZE, Math.floor(i / COLS) * SIZE)); writeFileSync(`${out}/pictures.png`, png(w, h, px));
  return { n: l.length, size: SIZE, cols: COLS, rows: Math.ceil(l.length / COLS) };
}
