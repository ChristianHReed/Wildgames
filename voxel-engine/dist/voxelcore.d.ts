/**
 * Box-voxel engine (standalone, no dependencies).
 *
 * A voxel here is a BOX of whole cubes, not a fixed cube. Mesh -> small cubes -> runs of one colour merged
 * into long boxes (poles, planks, roof courses). Only faces open to the air are meshed (greedy rects).
 * Damage carves a block out: boxes split at its edges, the cut-out part is returned to throw as debris.
 *
 * Input mesh: triangle list, 6 floats per vertex: x,y,z,r,g,b (colours 0..1).
 * Output mesh: triangle list, 7 floats per vertex: x,y,z,r,g,b,a.
 */
export type Box = {
    x0: number;
    y0: number;
    z0: number;
    x1: number;
    y1: number;
    z1: number;
    c: number;
};
export type Model = {
    u: number;
    ox: number;
    oy: number;
    oz: number;
    nx: number;
    ny: number;
    nz: number;
    boxes: Box[];
    surface: Int32Array;
    cubes: number;
};
export type VoxelOpts = {
    origin?: [number, number, number];
    dims?: [number, number, number];
    solid?: boolean;
    steps?: number;
    surface?: boolean;
};
export type Placement = {
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale?: number;
};
/** colour packed in one int (0 = empty). 6 bits per channel max */
export declare const encode: (r: number, g: number, b: number, steps?: number) => number;
export declare const decode: (k: number, steps?: number) => [number, number, number];
export declare function voxelize(tris: ArrayLike<number>, u: number, o?: VoxelOpts): Model;
/** `voxelize` in slices: each call of what it returns goes on for about `ms` and gives the model once it is done (null: call again) */
export declare function voxelizing(tris: ArrayLike<number>, u: number, o?: VoxelOpts): (ms?: number) => Model | null;
/**
 * A model straight from a grid of colour keys (0 = empty, index (y*nz + z)*nx + x), greedy-merged into boxes.
 * This is how anything that is already cells (terrain, a world chunk, edited voxels) becomes the same kind of
 * model `voxelize` makes. `surface:false` skips the open-air surface list (only `blow` needs it).
 */
export declare function fromCells(col: Int32Array, u: number, origin: [number, number, number], dims: [number, number, number], o?: {
    surface?: boolean;
}): Model;
/**
 * Cut a block (in cube coords, end-exclusive) out of `boxes` IN PLACE. Boxes it touches split at its edges
 * (a long plank becomes two planks). Returns the removed boxes to throw as debris.
 */
export declare function carve(boxes: Box[], x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): Box[];
/**
 * Deterministic blow: same (seed, k) always cuts the same place, so every client agrees on the damage.
 * `hash(a,b,c)` must return 0..1. Lands high on the outside. Returns the removed boxes.
 */
export declare function blow(m: Model, boxes: Box[], seed: number, k: number, hash: (a: number, b: number, c: number) => number, size?: number): Box[];
/** growing vertex list: 7 floats per vertex (x,y,z,r,g,b,a) */
export declare class Out {
    data: Float32Array<ArrayBuffer>;
    n: number;
    ensure(f: number): void;
    vert(x: number, y: number, z: number, r: number, g: number, b: number, a: number): void;
    quad(c: number[], r: number, g: number, b: number, a: number): void;
    get verts(): number;
    get floats(): Float32Array<ArrayBuffer>;
}
/**
 * Mesh only the faces open to the air, merged into the fewest rectangles, placed in the world (yaw about Y).
 * Every quad is wound counter-clockwise seen from outside, so back faces can be culled.
 * `beyond(x, y, z)` says whether a cube just outside the grid (in this model's cube coordinates) is solid. A world
 * cut into chunks passes the neighbouring chunks here, so faces pressed against a neighbour's solid cubes (the
 * chunk seams) are not meshed. Without it, everything outside the grid is open air.
 */
export declare function faces(m: Model, boxes: Box[], out: Out, at?: Placement, alpha?: number, steps?: number, beyond?: (x: number, y: number, z: number) => boolean, shape?: Shapes): void;
/**
 * A cube can be drawn as a SHAPE instead: each of its four top corners stands at its own height, in sixteenths
 * of a cube from its bottom (0) to its top (16), or up to a cube above its top (32) where the ground is smoothed.
 *
 * Two rules decide the heights, both from the neighbours alone, so a shape costs no memory per cube, changes by
 * itself when a neighbour is broken or placed, and every cube meeting at a corner agrees on its height (no cracks).
 * Collision, picking and breaking still use the whole cube.
 *
 * Stepped (no `ground` in the rules): looking at the four columns around a corner of the top of cube (x, y, z):
 *  - something solid one layer up in any of them: full height (a slope never digs under a higher neighbour);
 *  - else one of them is open at y but solid at y - 1 (a step of one cube): down on the bottom, a slope;
 *  - else one of them is open at y and y - 1 (a drop of two or more, a cliff) and `bevel`: half height;
 *  - else full height.
 * That gives wedges, corners, ridges, saddles and bevels: one cube steps turned into 45° ramps.
 *
 * Smooth (`ground` given): a corner stands at a soft average (binomial weights) of the ground's height in the
 * columns round it, `reach` columns each way, rounded to sixteenths. A ramp of one-cube terraces becomes one even
 * slope, and a staircase outline seen from above becomes a curve. It is still held to the cube: never under a
 * higher neighbour, never below the cube's bottom, and above its top only where `fill` allows (up to one cube),
 * so a dug hole stays a hole.
 *
 * A code packs the four corners (6 bits each) in the order (x0,z0) (x1,z0) (x1,z1) (x0,z1); all four at 16
 * (CUBE_CODE) is a plain cube.
 */
export declare const LEVELS = 16;
export declare const CUBE_CODE: number;
/** corner k's height (0..32, sixteenths of a cube above its bottom) in a shape code */
export declare const cornerOf: (code: number, k: number) => number;
/** what a shape sampler needs: solid(x, y, z) for any cube (outside a model too), and which solid cubes may be shaped */
export type ShapeRules = {
    solid: (x: number, y: number, z: number) => boolean;
    can: (x: number, y: number, z: number) => boolean;
    /** cliff tops get a half-height bevel (default true; stepped rule only) */
    bevel?: boolean;
    /**
     * Smooth ground: the height of the ground's top in column (x, z), in cubes (a column solid in layers 0..t-1 is
     * t), or NaN where there is no ground. Given, corners follow a soft average of it instead of the stepped rule.
     */
    ground?: (x: number, z: number) => number;
    /** how many columns each way the average reaches (default 3: six columns across, binomial weights) */
    reach?: number;
    /** may the top of cube (x, y, z) be drawn above the cube, up to a whole cube higher (filling a step in)? */
    fill?: (x: number, y: number, z: number) => boolean;
    /** the average at grid point (X, Z) worked out ahead (as smoothGround would), for speed */
    average?: (X: number, Z: number) => number;
    /** remembers each grid point's average while one model is shaped (a corner is shared by four cubes); keyed by smoothKey */
    memo?: Map<number, number>;
};
/** the key of grid point (X, Z) in ShapeRules.memo */
export declare const smoothKey: (X: number, Z: number) => number;
/** a model's shaped cubes: code + 1 per cube (0: a plain cube), and the code of a cube just outside it */
export type Shapes = {
    code: Uint32Array;
    beyond?: (x: number, y: number, z: number) => number;
    /** the colour of each shaped cube (set by shapeCodes) */
    col?: Int32Array;
};
/** the weights smoothGround averages `reach` columns each way with (2·reach of them, binomial) */
export declare function smoothWeights(reach?: number): number[];
/** the soft average of the ground's height round grid point (X, Z), in cubes (NaN with no ground near) */
export declare function smoothGround(r: ShapeRules, X: number, Z: number): number;
/** the shape code of cube (x, y, z), or CUBE_CODE when it is drawn as a plain cube (or is not one that may be shaped) */
export declare function shapeAt(r: ShapeRules, x: number, y: number, z: number): number;
/** the shapes of a model's cubes: only the tops of its boxes are looked at (a shaped cube always has air above) */
export declare function shapeCodes(m: Model, boxes: Box[], r: ShapeRules): Shapes & {
    n: number;
};
/**
 * Mesh the shaped cubes (their top, and their sides where they stand above what is next to them), counter-
 * clockwise from outside, in the cube's colour. Faces of plain cubes come from `faces` given the same shapes;
 * together they close up.
 */
export declare function shapeFaces(m: Model, sh: Shapes, solid: (x: number, y: number, z: number) => boolean, out: Out, at?: Placement, alpha?: number, steps?: number): void;
export type Bit = {
    x: number;
    y: number;
    z: number;
    vx: number;
    vy: number;
    vz: number;
    ay: number;
    ax: number;
    az: number;
    wy: number;
    wx: number;
    wz: number;
    hx: number;
    hy: number;
    hz: number;
    r: number;
    g: number;
    b: number;
    a: number;
    age: number;
    life: number;
    still: boolean;
};
/** flying, bouncing, fading box pieces. Give it a ground-height function. Call step(dt) then mesh(). */
export declare class Debris {
    ground: (x: number, z: number) => number;
    max: number;
    gravity: number;
    bits: Bit[];
    out: Out;
    constructor(ground?: (x: number, z: number) => number, max?: number, gravity?: number);
    throwBox(x: number, y: number, z: number, fromX: number, fromZ: number, hx: number, hy: number, hz: number, rgb: ArrayLike<number>, speed?: number, life?: number): void;
    /** throw removed boxes (from carve/blow) as debris; big boxes become a few chunks; `want` caps the piece count */
    throwBoxes(m: Model, removed: Box[], at: Placement, want?: number, speed?: number, steps?: number): void;
    step(dt: number, waterY?: number): void;
    /** all pieces as one triangle list (7 floats/vertex), shrinking away over their last 0.8 s */
    mesh(): Out;
}
export type SmoothOpts = {
    /** smoothing passes (each vertex moves halfway to its neighbours' middle, kept inside its own cell). Default 6 */
    relax?: number;
    /** how far (in cubes) the simplified surface may stray from the smoothed one. 0 = no simplifying. Default 0.3 */
    err?: number;
    /** colour steps (as in `encode`). Default 7 */
    steps?: number;
    /** output alpha. Default 1 */
    alpha?: number;
    /** how firmly colour borders hold their place while simplifying. Default 4 */
    border?: number;
    /** smooth the colour borders too: while relaxing, a vertex on a border between two colours slides along the
     * surface toward the middle of its two border neighbours, so a border that steps from cube to cube becomes a clean
     * line or curve (a stripe, a neckline, an eye). The number is how many of the relax passes do it (more = rounder;
     * a few cut the corners of the steps but keep small spots of colour from shrinking away), true = 4. After them a
     * border vertex only moves across the surface. Default 0 (borders keep their steps) */
    curves?: boolean | number;
};
export declare function smoothCells(col: Int32Array, u: number, origin: [number, number, number], dims: [number, number, number], o?: SmoothOpts): Float32Array;
