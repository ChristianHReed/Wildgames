/**
 * The cart horse: a sturdy cob in harness, on the same skeleton as the farm's and the wild animals (beasts.ts), so it
 * walks, trots, grazes and dozes as they do. It is always drawn in its harness: a padded collar the traces pull from, a
 * girth and a bridle. Own frame: +z ahead, y up, metres, standing on y = 0.
 */
import { addBeast, done as soft, INK } from "../island/chain/beasts";
import { ball, hx, loft, mix, sheet, tube, type Low, type RGB, type V3 } from "../farm/lowmesh";
import { build, type Look } from "./beasts";

const LEATHER = hx("#5a3a26"), BRASS = hx("#d9a83f"), BLAZE = hx("#efe6d4");
type Coat = Look["coats"][number] & { mane: RGB; feather: RGB };
/** bay, chestnut, grey, black */
const COATS: Coat[] = [
  { back: hx("#6b3f26"), side: hx("#8a5433"), belly: hx("#9c6a45"), leg: hx("#4a2e20"), face: hx("#7e4c2f"), muzzle: hx("#4f3527"), ear: hx("#6b3f26"), mane: hx("#2b211d"), feather: hx("#2b211d") },
  { back: hx("#9a5a2c"), side: hx("#b9713a"), belly: hx("#cf9058"), leg: hx("#a8622f"), face: hx("#b06a36"), muzzle: hx("#8a5a3c"), ear: hx("#9a5a2c"), mane: hx("#ecd3a0"), feather: hx("#f0e2c4") },
  { back: hx("#a9a9a6"), side: hx("#c9c8c2"), belly: hx("#dedbd2"), leg: hx("#86868a"), face: hx("#d2d0c9"), muzzle: hx("#7c7a7a"), ear: hx("#a9a9a6"), mane: hx("#f0ede4"), feather: hx("#f0ede4") },
  { back: hx("#2f2a29"), side: hx("#453d3a"), belly: hx("#564b46"), leg: hx("#2a2524"), face: hx("#3f3735"), muzzle: hx("#5c504b"), ear: hx("#2f2a29"), mane: hx("#1f1b1b"), feather: hx("#efe8da") },
];

const HORSE: Look = {
  build: { legX: 0.17, foreZ: 0.46, hindZ: -0.52, hip: 0.86, upper: 0.4, lower: 0.49, neck: [0, 1.22, 0.5], neckL: 0.58, neckUp: 0.86, headL: 0.58, ear: [0.062, 0.12, -0.05], tail: [0, 1.24, -0.74], drop: 0.56, stride: 0.62, reach: 0.3, lift: 0.15, gallop: [6.2, 8.6] },
  coats: COATS,
  body: [[-0.8, 1.12, 0.05, 0.06], [-0.76, 1.11, 0.18, 0.17, 0.2], [-0.62, 1.09, 0.28, 0.23, 0.29], [-0.4, 1.07, 0.31, 0.22, 0.31], [-0.12, 1.04, 0.315, 0.2, 0.32], [0.16, 1.04, 0.31, 0.21, 0.33], [0.4, 1.07, 0.29, 0.25, 0.34], [0.58, 1.1, 0.22, 0.22, 0.28], [0.68, 1.12, 0.08, 0.1]],
  neck: [[-0.18, -0.02, 0.12, 0.15], [-0.06, 0, 0.19, 0.25], [0.18, 0, 0.145, 0.205], [0.4, 0, 0.11, 0.15], [0.56, 0, 0.098, 0.115], [0.63, 0, 0.05, 0.06]],
  head: [[-0.12, 0, 0.05, 0.06], [-0.08, 0.01, 0.105, 0.12], [0.02, 0.012, 0.128, 0.135], [0.14, -0.006, 0.112, 0.118], [0.27, -0.03, 0.086, 0.09], [0.38, -0.042, 0.082, 0.08], [0.45, -0.05, 0.074, 0.07], [0.48, -0.052, 0.035, 0.034]],
  eye: [0.112, 0.045, 0.07, 0.03], rim: hx("#c9a27c"), ear: [0.17, 0.042, 0.03, false],
  tail: { at: [[0, 0, 0.04], [0, 0, -0.07], [0, -0.16, -0.16], [0, -0.42, -0.18], [0, -0.66, -0.13]], r: [0.045, 0.06, 0.085, 0.08, 0.01], tip: INK }, leg: [0.115, 0.165, 0.062, 0.076],
  more: (head, body, coat, lo) => dressed(head, body, coat, lo, false),
};
/** the forelock, the blaze and the bridle; then a cart horse's harness, or a riding saddle on its cloth, with its stirrups */
function dressed(head: Low, body: Low, coat: Look["coats"][number], lo: boolean, saddled: boolean) {
    const c = coat as Coat, n = lo ? 5 : 8;
    // the forelock, a white blaze, the bridle's straps and a bit ring
    head.add(tube([[0, 0.13, -0.08], [0, 0.16, 0.03], [0.012, 0.09, 0.13]], [0.05, 0.05, 0.006], c.mane, lo ? 4 : 6));
    head.add(ball([0, 0.075, 0.24], 0.034, 0.02, 0.13, BLAZE, n, 3));
    if (!lo) {
      const strap = (z: number, y: number, w: number, h: number) => { const p: V3[] = []; for (let k = 0; k <= 12; k++) { const a = (k / 12) * Math.PI * 2; p.push([Math.sin(a) * w, y + Math.cos(a) * h, z]); } return tube(p, p.map(() => 0.011), LEATHER, 4); };
      head.add(strap(0.29, -0.032, 0.09, 0.094), strap(-0.03, 0.012, 0.126, 0.137));
      const cheek = tube([[0.126, 0.02, -0.03], [0.106, -0.05, 0.15], [0.092, -0.07, 0.3]], [0.011, 0.011, 0.011], LEATHER, 4), ring = ball([0.095, -0.075, 0.32], 0.012, 0.03, 0.03, BRASS, 6, 3);
      head.add(cheek, cheek.mirrored(), ring, ring.mirrored());
    }
    // the collar round the neck's root, with its brass-tipped hames; the girth and a saddle pad
    const hoop = (z0: number, z1: number, y: number, w: number, h: number, r: number, k: typeof LEATHER, m = 12) => { const p: V3[] = []; for (let i = 0; i <= m; i++) { const a = (i / m) * Math.PI * 2, u = (1 + Math.cos(a)) / 2; p.push([Math.sin(a) * w, y + Math.cos(a) * h, z0 + (z1 - z0) * u]); } return tube(p, p.map(() => r), k, lo ? 3 : 5); };
    if (saddled) {
      const cloth = hx("#8f2f2b"), hem = hx("#d9a640"), over = (z0: number, z1: number, g: number, low: number, k: RGB | ((r: number, s: number) => RGB)) => { // cloth lying over the back, from one side to the other
        const O: V3[][] = [], I: V3[][] = []; for (let i = 0; i <= 10; i++) { const a = ((i / 10) * 2 - 1) * low, col = (e: number) => [z0, z0 + 0.03, z1 - 0.03, z1].map((z): V3 => [Math.sin(a) * (0.325 + e), 1.04 + Math.cos(a) * (0.225 + e), z]); O.push(col(g)); I.push(col(g - 0.02)); }
        return sheet(O, I, k);
      };
      body.add(over(-0.42, 0.3, 0.03, 1.75, (r) => (r === 1 ? cloth : hem)), over(-0.26, 0.2, 0.06, 1.35, LEATHER));
      // the seat, dipped between a high pommel and a cantle that holds you at the back
      body.add(loft([[-0.3, 0.12, 0.15], [-0.25, 0.17, 0.2], [-0.17, 0.17, 0.13], [-0.02, 0.13, 0.105], [0.1, 0.12, 0.13], [0.17, 0.09, 0.2], [0.21, 0.05, 0.19]].map(([z, w, up]) => Array.from({ length: 8 }, (_, i): V3 => { const a = (i / 8) * Math.PI * 2; return [Math.sin(a) * w!, 1.24 + (Math.cos(a) > 0 ? Math.cos(a) * up! : Math.cos(a) * 0.05), z!]; })), LEATHER));
      body.add(hoop(0.06, 0.06, 0.985, 0.325, 0.345, 0.018, LEATHER, lo ? 8 : 14));
      if (!lo) for (const s of [-1, 1]) { body.add(tube([[s * 0.34, 1.2, 0.02], [s * 0.4, 0.95, 0.04], [s * 0.4, 0.74, 0.06]], [0.012, 0.012, 0.012], LEATHER, 4)); body.add(tube([[s * 0.4, 0.74, 0.06], [s * 0.46, 0.66, 0.06], [s * 0.4, 0.635, 0.06], [s * 0.34, 0.66, 0.06], [s * 0.4, 0.74, 0.06]], [0.011, 0.011, 0.014, 0.011, 0.011], BRASS, 5)); }
      // a breast strap
      if (!lo) body.add(tube([[-0.3, 1.1, 0.24], [-0.24, 1.08, 0.56], [0, 1.02, 0.7], [0.24, 1.08, 0.56], [0.3, 1.1, 0.24]], [0.014, 0.014, 0.014, 0.014, 0.014], LEATHER, 4));
      return;
    }
    body.add(hoop(0.72, 0.42, 1.14, 0.25, 0.36, lo ? 0.06 : 0.055, LEATHER, lo ? 8 : 14));
    if (!lo) for (const s of [-1, 1]) body.add(ball([s * 0.075, 1.52, 0.42], 0.024, 0.055, 0.024, BRASS, 6, 3));
    body.add(hoop(0.12, 0.12, 0.985, 0.325, 0.345, 0.018, LEATHER, lo ? 8 : 14));
    if (!lo) body.add(ball([0, 1.245, 0.1], 0.17, 0.035, 0.13, LEATHER, 8, 3));
}
/** the mane is hung on the neck, and the long hair over the hooves on the shins: parts the plain builder does not make */
export function cartHorse() { horse("horse", HORSE); }
/** the riding horse, saddled (game/mount.ts): the same cob, a little lighter on its feet */
export function saddleHorse() { horse("mount", { ...HORSE, build: { ...HORSE.build, stride: 0.75, reach: 0.34, lift: 0.18 }, more: (head, body, coat, lo) => dressed(head, body, coat, lo, true) }); }
function horse(kind: string, look: Look) {
  addBeast(kind, look.build, COATS.length, (i, lo) => {
    const c = COATS[i]!, P = build({ ...look, tail: { ...look.tail, tip: c.mane } }, c, lo);
    const join = (a: Float32Array, b: Float32Array) => { const o = new Float32Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };
    const mane = tube([[0, 0.2, -0.04], [0.02, 0.215, 0.14], [0.02, 0.18, 0.34], [0.01, 0.135, 0.54], [0, 0.1, 0.6]], [0.03, 0.062, 0.062, 0.05, 0.01], c.mane, lo ? 4 : 6);
    P.neck = join(P.neck, soft(mane));
    const D = HORSE.build.lower, hair = soft(tube([[0, -D + 0.2, -0.01], [0, -D + 0.11, -0.012], [0, -D + 0.045, 0.006]], [0.05, 0.088, 0.105], mix(c.feather, INK, 0.05), lo ? 4 : 8));
    P.fore = [P.fore[0], join(P.fore[1], hair)]; P.hind = [P.hind[0], join(P.hind[1], hair)];
    return P;
  });
}
/** where the bit's rings are on its head, walking or trotting (its own frame): the reins run to there */
export const BIT: V3 = [0.1, 1.5, 1.24];
