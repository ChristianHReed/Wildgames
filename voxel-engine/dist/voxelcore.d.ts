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
export declare function faces(m: Model, boxes: Box[], out: Out, at?: Placement, alpha?: number, steps?: number, beyond?: (x: number, y: number, z: number) => boolean): void;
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
