/**
 * Checks the characters (looks.ts) the way asset-check.ts checks props. Two uses:
 *
 *   npm run asset -- people <kind|list> --budget 6700   five views and the gates (z-fighting, budget) for one look
 *   npm run asset -- people all --budget 6700           the gates for every look
 *   npm run people                                      every option at once, and the fits that only show in pairs
 *   npm run people -- --body <n>                        the same, with only that body type (its place in BUILDS)
 *
 * The pairs: no hair through any hat (every hat on every hairstyle, both bodies), and no clothes through long hair or
 * long beards (every one of them over every top, on every body and body type).
 */
import { Character } from "./character";
import type { Kind } from "./farm-scene";
import { headPieces } from "./head";
import type { Low } from "./lowmesh";
import { BEARDS, BUILDS, DEFAULT_LOOK, EARRINGS, FACES, GLASSES, HAIRS, HATS, LEGS, NECKS, OUTFITS, SHOES, TOPS, buildParts, type Look } from "./looks";

const BUDGET = 6700;
const plain: Look = { ...DEFAULT_LOOK, kit: 0, hat: false, beard: 0 };
const slug = (s: string) => s.toLowerCase().replace(/[^a-z]+/g, "-").replace(/-$/, "");
/** one look for every option there is, by name */
export function peopleLooks(): [string, Look][] {
  const sex = (i: number) => ({ sex: i & 1 ? ("f" as const) : ("m" as const), age: i & 2 ? ("young" as const) : ("old" as const) });
  return [
    ["default", DEFAULT_LOOK],
    ...OUTFITS.map((o, i): [string, Look] => [`outfit-${slug(o.name)}`, { ...plain, ...sex(i), kit: i, hat: true, hair: i }]),
    ...BUILDS.flatMap((b, i) => (["m", "f"] as const).flatMap((sex) => (["young", "old"] as const).map((age): [string, Look] => [`body-${slug(b.name)}-${age}-${sex}`, { ...plain, sex, age, build: i }]))),
    ...FACES.flatMap((n, i) => (["m", "f"] as const).map((sex): [string, Look] => [`face-${slug(n)}-${sex}`, { ...plain, sex, age: "young", face: i }])),
    ...[[-3, -3], [-3, 3], [5, -3], [5, 3]].flatMap(([headUp, headFwd]) => (["m", "f"] as const).map((sex): [string, Look] => [`head-${headUp! < 0 ? "low" : "high"}-${headFwd! < 0 ? "back" : "forward"}-${sex}`, { ...plain, sex, headUp, headFwd, beard: sex === "m" ? 6 : 0, hair: 5 }])),
    ...HAIRS.map((n, i): [string, Look] => [`hair-${slug(n)}`, { ...plain, ...sex(i), hair: i }]),
    ...BEARDS.map((n, i): [string, Look] => [`beard-${slug(n)}`, { ...plain, ...sex(i), beard: i }]),
    ...HATS.map((h, i): [string, Look] => [`hat-${h.kind}`, { ...plain, ...sex(i), hat: true, hatKind: h.kind, hair: 5 }]),
    ...TOPS.map((t, i): [string, Look] => [`top-${t.kind}`, { ...plain, ...sex(i), topKind: t.kind }]),
    ...LEGS.map((t, i): [string, Look] => [`legs-${t.kind}`, { ...plain, ...sex(i), legKind: t.kind }]),
    ...SHOES.map((t, i): [string, Look] => [`shoes-${t.kind}`, { ...plain, ...sex(i), shoe: t.kind, legKind: "long" }]),
    ...NECKS.map((t, i): [string, Look] => [`neck-${t.kind}`, { ...plain, ...sex(i), neck: t.kind }]),
    ...GLASSES.map((n, i): [string, Look] => [`glasses-${slug(n)}`, { ...plain, glasses: i }]),
    ...EARRINGS.map((n, i): [string, Look] => [`earrings-${slug(n)}`, { ...plain, earrings: i, hair: 6 }]),
  ];
}
function posed(L: Look): Float32Array {
  const c = new Character(L); for (let i = 0; i < 40; i++) c.update({ act: "stand", x: 0, y: 0.036, z: 0, yaw: Math.PI, speed: 0 }, 0.05);
  return c.mesh;
}
export const peopleKinds = (): Kind[] => peopleLooks().map(([name, L]) => {
  const m = posed(L), tris: number[] = []; for (let i = 0; i < m.length; i += 7) for (let k = 0; k < 6; k++) tris.push(m[i + k]!);
  return { name, parts: [{ tris, solid: true }], at: [] };
});

/** the nearest hit of a ray on a triangle list (`step` numbers a corner, or 12 a triangle for a Low), or Infinity */
function hit(t: ArrayLike<number>, o: number[], d: number[], low: boolean, from = 0, to = t.length, only?: (i: number) => boolean): { at: number; tri: number } {
  const S = low ? 12 : 21, C = low ? 3 : 7; let best = Infinity, tri = -1;
  for (let i = from; i < to; i += S) {
    const ax = t[i]!, ay = t[i + 1]!, az = t[i + 2]!, e1x = t[i + C]! - ax, e1y = t[i + C + 1]! - ay, e1z = t[i + C + 2]! - az, e2x = t[i + 2 * C]! - ax, e2y = t[i + 2 * C + 1]! - ay, e2z = t[i + 2 * C + 2]! - az;
    const px = d[1]! * e2z - d[2]! * e2y, py = d[2]! * e2x - d[0]! * e2z, pz = d[0]! * e2y - d[1]! * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-14) continue;
    const sx = o[0]! - ax, sy = o[1]! - ay, sz = o[2]! - az, u = (sx * px + sy * py + sz * pz) / det; if (u < 0 || u > 1) continue;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x, v = (d[0]! * qx + d[1]! * qy + d[2]! * qz) / det; if (v < 0 || u + v > 1) continue;
    const w = (e2x * qx + e2y * qy + e2z * qz) / det; if (w > 1e-6 && w < best && (!only || only(i))) { best = w; tri = i; }
  }
  return { at: best, tri };
}

/** `--body 3`: the tops only on that body type (five runs side by side are done sooner than one) */
function check() {
  const at = process.argv.indexOf("--body"), one = at < 0 ? -1 : Number(process.argv[at + 1]);
  let bad = 0; const fail = (s: string) => { bad++; console.log(`  FAIL ${s}`); };
  // every option builds, in budget, with sound numbers
  let most = 0, whose = "", sum = 0; const all = peopleLooks();
  for (const [name, L] of all) {
    const parts = buildParts(L), n = parts.reduce((a, m) => a + m.length / 21, 0); sum += n; if (n > most) { most = n; whose = name; }
    if (n > BUDGET) fail(`${name}: ${n} triangles, over ${BUDGET}`);
    for (const m of parts) for (let i = 0; i < m.length; i++) if (!Number.isFinite(m[i]!)) { fail(`${name}: a corner is not a number`); break; }
  }
  console.log(`${all.length} looks, ${Math.round(sum / all.length)} triangles on average, ${most} at most (${whose})`);
  // hair through hats: look at the crown from all round above
  let pairs = 0;
  for (const sex of ["m", "f"] as const) for (const h of HATS) if (h.kind !== "none" && h.kind !== "flowers" && h.kind !== "vine") for (let hair = 0; hair < HAIRS.length; hair++) {
    const p = headPieces({ ...plain, sex, hat: true, hatKind: h.kind, hair }); pairs++; let through = 0;
    const at = (m: Low, o: number[], d: number[]) => hit(m.t, o, d, true).at;
    for (let e = 28; e <= 88; e += 6) for (let a = 0; a < 360; a += 15) {
      const c = Math.cos((e * Math.PI) / 180), d = [-c * Math.sin((a * Math.PI) / 180), -Math.sin((e * Math.PI) / 180), -c * Math.cos((a * Math.PI) / 180)], o = [-d[0]!, 0.2 - d[1]!, -d[2]!];
      if (at(p.hair, o, d) < at(p.hat, o, d) || at(p.face, o, d) < at(p.hat, o, d)) through++;
    }
    if (through) fail(`${HAIRS[hair]} comes through the ${h.name} (${sex}): ${through} of 264 sight lines`);
  }
  console.log(`${pairs} hats on hair`);
  // clothes through long hair and beards: seen from straight behind (or in front), hair that is there must be on top
  pairs = 0;
  for (const sex of ["m", "f"] as const) for (const age of ["young", "old"] as const) for (let build = 0; build < BUILDS.length; build++) if (one < 0 || build === one) for (const top of TOPS) for (const [what, list, dir] of [["hair", [4, 5, 7, 11, 12, 16, 17, 18], 1], ["beard", [6, 9, 11, 12, 13], -1]] as const) for (const v of list) {
    const L: Look = { ...plain, sex, age, build, topKind: top.kind, hairColour: 11, neck: "none", hair: what === "hair" ? v : 20, beard: what === "beard" ? v : 0 };
    const c = new Character(L); for (let i = 0; i < 40; i++) c.update({ act: "stand", x: 0, y: 0, z: 0, yaw: 0, speed: 0 }, 0.05);
    const m = c.mesh, parts = buildParts(L).map((q) => q.length), h0 = parts[0]! + parts[1]!, h1 = h0 + parts[2]!; pairs++;
    let seen = 0, under = 0; const teal = (i: number) => m[i + 4]! > 2.6 * m[i + 3]!; // (the hair is dyed teal, so it is told from the face and neck)
    for (let y = 1.2; y < 1.5; y += 0.02) for (let x = -0.1; x <= 0.1; x += 0.02) {
      const o = [x, y, dir * 2], d = [0, 0, -dir], hd = hit(m, o, d, false, h0, h1, teal).at; if (hd > 2.05) continue; // (no hair here)
      seen++; if (hit(m, o, d, false, parts[0]!, h0).at < hd) under++;
    }
    if (under > seen * 0.12) fail(`${top.name} comes through the ${what === "hair" ? HAIRS[v] : BEARDS[v]} (${BUILDS[build]!.name}, ${age} ${sex}): ${under} of ${seen}`);
  }
  console.log(`${pairs} tops under long hair and beards`);
  console.log(bad ? `FAIL: ${bad}` : "PASS"); if (bad) process.exitCode = 1;
}
if (typeof process !== "undefined" && process.argv.includes("--people")) check();
