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
 * A cube can be drawn as a SHAPE instead: its four top corners each stand at full height, half height or down
 * on its bottom. That covers the wedge (a slope: two corners down), the outer corner (three down), the inner
 * corner (one down), the ridge and the saddle (two opposite), a flat cap (all down: a one-cube bump smoothed away)
 * and the bevel (half height: the worn edge of a cliff top). The shape is worked out from the neighbours alone,
 * so it costs no memory per cube, changes by itself when a neighbour is broken or placed, and every cube meeting
 * at a corner agrees on its height (no cracks). Collision, picking and breaking still use the whole cube.
 *
 * The rule, for a corner of the top of cube (x, y, z), looking at the four columns around that corner:
 *  - something solid one layer up in any of them: full height (a slope never digs under a higher neighbour);
 *  - else one of them is open at y but solid at y - 1 (a step of one cube): down on the bottom, a slope;
 *  - else one of them is open at y and y - 1 (a drop of two or more, a cliff) and `bevel`: half height;
 *  - else full height.
 * A code packs the four corners (2 bits each: 0 down, 1 half, 2 full) in the order (x0,z0) (x1,z0) (x1,z1)
 * (x0,z1); all four full (170) is a plain cube.
 */
export declare const CUBE_CODE = 170;
/** what a shape sampler needs: solid(x, y, z) for any cube (outside a model too), and which solid cubes may be shaped */
export type ShapeRules = {
    solid: (x: number, y: number, z: number) => boolean;
    can: (x: number, y: number, z: number) => boolean;
    /** cliff tops get a half-height bevel (default true) */
    bevel?: boolean;
};
/** a model's shaped cubes: code + 1 per cube (0: a plain cube), and the code of a cube just outside it */
export type Shapes = {
    code: Uint8Array;
    beyond?: (x: number, y: number, z: number) => number;
    /** the colour of each shaped cube (set by shapeCodes) */
    col?: Int32Array;
};
/** the shape code of cube (x, y, z), or CUBE_CODE when it is drawn as a plain cube (or is not one that may be shaped) */
export declare function shapeAt(r: ShapeRules, x: number, y: number, z: number): number;
/** the shapes of a model's cubes: only the tops of its boxes are looked at (a shaped cube always has air above) */
export declare function shapeCodes(m: Model, boxes: Box[], r: ShapeRules): Shapes & {
    n: number;
};
/**
 * Mesh the shaped cubes (their top, and their sides open to the air), counter-clockwise from outside, in the
 * cube's colour. Faces of plain cubes come from `faces` given the same shapes; together they close up.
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
