/**
 * The year on plants: how each leaf, bloom, berry and twig looks in spring, summer, autumn and winter.
 *
 * A plant is one model for the whole year. A scene gives some of its plants' colours a `Look` (Scene.sway.year), and the
 * vertex shader turns every triangle of that colour with the season: into another colour, or away altogether. So a rowan's
 * white blossom and its red berries are both always in the model, and so are the bare twigs that show once the leaves are down;
 * nothing is built again when the season turns, and what is away costs no pixels.
 *
 * A triangle's look travels on its vertices' alpha as 1000 x its number (viewer.ts says what the rest of alpha means).
 */
export type RGB = readonly [number, number, number];
/** a colour in one season. Left out: as painted, and all of it there */
export type Turn = {
  /** the colour it turns to: the look's own light and dark shades keep their difference */
  to?: RGB;
  /** and for a share of the triangles, another (blossom among leaves, gold among red) */
  alt?: RGB; share?: number;
  /** how much of it is there (0 none, 1 all) */
  keep?: number;
  /** a stalk: how high it stands against its full height (fresh shoots, bracken gone down) */
  tall?: number };
export type Look = { spring?: Turn; summer?: Turn; autumn?: Turn; winter?: Turn };

/** the most looks a scene can have (three rows of the shader's numbers each, in a uniform block: that always has room for 1024) */
export const LOOKS = 200;
const exact = (r: number, g: number, b: number) => (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);

export class Year {
  /** a look's number by exact colour, from 1 */
  private of = new Map<number, number>();
  private looks: Look[] = [];
  private grey: number[] = [];
  readonly rows = new Float32Array(LOOKS * 12);
  private at = NaN;
  constructor(list: readonly (readonly [RGB, Look])[]) {
    const n: number[] = [];
    for (const [c, l] of list) {
      let k = this.looks.indexOf(l);
      if (k < 0) { k = this.looks.push(l) - 1; this.grey[k] = 0; n[k] = 0; if (k >= LOOKS) throw new Error("more looks than the shader holds (farm/year.ts LOOKS)"); }
      this.grey[k]! += lum(c); n[k]!++; this.of.set(exact(c[0], c[1], c[2]), k + 1);
    }
    n.forEach((v, k) => { this.grey[k]! /= v; });
  }
  /** the number of a colour's look, 0 if it has none */
  look(r: number, g: number, b: number) { return this.of.get(exact(r, g, b)) ?? 0; }
  /** give the leaves of loose pieces (cut stalks, fallen trees: 7 floats a vertex) their looks */
  mark(f: Float32Array) { for (let i = 0; i < f.length; i += 7) { const k = this.look(f[i + 3]!, f[i + 4]!, f[i + 5]!); if (k) f[i + 6]! += 1000 * k; } return f; }
  /** the shader's numbers for this moment of the year (sky.season); true when they are not what they were */
  turn(season: number) {
    if (season === this.at) return false;
    this.at = season;
    const i = Math.floor(season) % 4, k = season - Math.floor(season), S = ["spring", "summer", "autumn", "winter"] as const;
    this.looks.forEach((l, n) => {
      const a = l[S[i]!] ?? {}, b = l[S[(i + 1) % 4]!] ?? {}, mix = (p: number, q: number) => p + (q - p) * k, g = Math.max(0.05, this.grey[n]!);
      // (a season that leaves the colour alone has no colour of its own to blend: it lends the other's, at nothing)
      const ta = a.to ?? b.to, tb = b.to ?? a.to, xa = a.alt ?? b.alt ?? ta, xb = b.alt ?? a.alt ?? tb, o = n * 12, R = this.rows;
      for (let c = 0; c < 3; c++) { R[o + c] = ta ? mix(ta[c]!, tb![c]!) / g : 0; R[o + 4 + c] = xa ? mix(xa[c]!, xb![c]!) : 0; }
      R[o + 3] = mix(a.to ? 1 : 0, b.to ? 1 : 0); R[o + 7] = mix(a.alt ? a.share ?? 0.3 : 0, b.alt ? b.share ?? 0.3 : 0);
      R[o + 8] = mix(a.keep ?? 1, b.keep ?? 1); R[o + 9] = mix(a.tall ?? 1, b.tall ?? 1);
    });
    return true;
  }
}
const lum = (c: RGB) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15;

/**
 * For a vertex shader: `uYear` is Year.rows; `yearOf` takes the look off alpha; `yearly` turns a vertex's colour, or says
 * it is away. All three corners of a triangle get the same answer (they have one colour, and one number in the draw).
 */
export const YEAR_GLSL = `
layout(std140) uniform Year { vec4 uYear[${LOOKS * 3}]; }; // (block 0, filled by viewer.ts)
int yearOf(inout float a) { float k = floor(a / 1000.0); a -= k * 1000.0; return int(k) - 1; }
float yearLuck(float s) { return fract(sin(float(gl_VertexID / 3) * 12.9898 + s) * 43758.5453); }
bool yearly(int k, inout vec3 c) {
  vec4 to = uYear[k * 3], alt = uYear[k * 3 + 1];
  if (yearLuck(0.0) >= uYear[k * 3 + 2].x) return false;
  if (yearLuck(2.0) < alt.a) c = alt.rgb * (0.88 + 0.24 * yearLuck(4.0));
  else c = mix(c, min(to.rgb * dot(c, vec3(0.3, 0.55, 0.15)), vec3(1.0)), to.a);
  return true;
}
`;
