/**
 * Smooth look, voxel logic: the second way this engine breaks things (ported from the Siege Party reference, v1.60).
 *
 * A whole thing draws as its own smooth triangles. Underneath, it is also a set of pieces: the surface cut by a
 * grid of big cubes, each cube keeping the real (clipped) surface inside it, so a slope stays one clean slope.
 * A blow splits the big pieces near it into halves (eight cubes), again and again down to the smallest size,
 * and knocks off the smallest pieces inside it. Pieces near a blow end up medium, far ones stay big. The cut is
 * closed with flat coloured caps where the thing's stuff meets a knocked-off cube, and whatever is no longer
 * joined to the ground falls. Knocked-off pieces fly as rigid triangle chunks, and a chunk that lands hard
 * splits in two along its long side.
 *
 * `voxelcore.ts` is the cube look (everything is boxes). This file is for things that should keep their smooth
 * shape until they are hurt. Both use the same vertex format: 7 floats (x, y, z, r, g, b, a), triangle lists.
 * Standalone, zero dependencies.
 */
/** floats per vertex, here and in voxelcore's output */
export declare const V = 7;
/** where a thing stands: yaw about y, then scale */
export type Place = {
    x: number;
    y: number;
    z: number;
    yaw: number;
    scale?: number;
};
/** keep the part of a polygon on one side of a plane (axis, value); keepLow keeps what is at or below it */
export declare function clipPoly(poly: number[][], axis: number, at: number, keepLow: boolean): number[][];
/** the part of every triangle inside a box */
export declare function clipToBox(tris: ArrayLike<number>, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): number[];
/** a piece of a thing: the surface inside one cube of the grid (corner x, y, z and size s) */
export type Piece = {
    x: number;
    y: number;
    z: number;
    s: number;
    t: number[];
    f?: Float32Array;
    fl?: Float32Array;
};
/** the eight half-size cubes of a piece (only the ones with surface in them) */
export declare function split(p: Piece): Piece[];
/** a smallest-cube cell as one number (cells -512..511 each way) */
export declare const cellKey: (i: number, j: number, k: number) => number;
/** which tiny cubes (a third of the smallest piece, or all of it for big things) are inside the thing, and what colour its stuff is there */
type Sol = {
    /** tiny cubes across one smallest piece (3, or 1 for big things, to keep the grid small) */
    sub: number;
    g: number;
    ox: number;
    oy: number;
    oz: number;
    nx: number;
    ny: number;
    nz: number;
    solid: Uint8Array;
    /** each tiny cube's colour, as an index into `pal` (r, g, b 0..255 a colour), so the grid is 2 bytes a cube */
    col: Uint8Array;
    pal: number[];
    /** the same at the size of the smallest pieces, and the lowest layer (the ground) */
    cs: Uint8Array;
    cnx: number;
    cny: number;
    cnz: number;
    cx0: number;
    cy0: number;
    cz0: number;
    minj: number;
    /** the stuff in tiny cube (i, j, k): 0 none, else 0x1000000 + its colour as 0xRRGGBB */
    at: (i: number, j: number, k: number) => number;
};
/**
 * One solid piece of a built thing (a stud, a sheet of drywall, an axle, a tyre), in the thing's own space: a
 * middle `c`, three unit axes, half sizes `h` along them, and a shape: 0 box, 1 cylinder (round across a and b,
 * long along n), 2 ellipsoid. `rgb` is its colour (0..1). Pieces later in a list win where they overlap.
 */
export type Stuff = {
    c: number[];
    a: number[];
    b: number[];
    n: number[];
    h: number[];
    k: 0 | 1 | 2;
    rgb: number[];
};
/**
 * Everything a kind of thing needs: its surface, the big pieces it starts as, and the smallest piece it breaks to.
 * `look` is what is drawn while it is whole: the surface without the parts nobody can see, like the
 * studs inside a wall (those triangles carry alpha 0 in `base`; once it breaks they are drawn only near a hole). `vol`, when given, is what the thing is made of: then hollows (rooms, wall cavities, a cab)
 * stay empty, instead of every closed space counting as solid. `pieces` are cut when something first asks for them:
 * most things are only ever looked at, and a house's pieces are 30 MB of numbers.
 */
export type Shell = {
    base: Float32Array;
    look: Float32Array;
    /** cut from the surface when first asked for (the first hit): most things are never hurt, and theirs would take many
     * times the memory of the surface itself */
    readonly pieces: Piece[];
    smin: number;
    lo: number[];
    hi: number[];
    vol?: Stuff[];
    /** the same surface in far fewer triangles, for a renderer to draw it from a distance */
    coarse?: Float32Array;
    hidden?: boolean;
    sol?: Sol;
};
/**
 * A shell from a triangle list in voxelize's format (6 floats a vertex: x, y, z, r, g, b, in the thing's own
 * space). `smin` is the smallest piece; the first cut is a grid of cubes 8x that (three halvings above it).
 */
export declare function shellOf(tris6: ArrayLike<number>, smin: number, vol?: Stuff[], hid?: ArrayLike<number>): Shell;
/** work out a shell's inside now (else it is done on its first hit, which then takes a while) */
export declare function prepare(shell: Shell): void;
/**
 * A piece as a solid chunk of the thing: its own bit of the real surface (curves and slants stay as they are),
 * closed by flat sides where it was cut out of the thing's stuff. So a broken-off piece of a round bale is a
 * wedge with a curved back, not a cube.
 */
export declare function chunkOf(shell: Shell, p: Piece): number[];
/**
 * One thing that can be hurt: the pieces it has left and the cut so far. Positions are in its own space;
 * place it with `Place` when drawing.
 */
/**
 * A walk over the smallest cubes just outside one connected part of a thing: `see` gets each one's middle (own
 * space), whether it is under the part, and whether the thing's own stuff was cut out of it. true stops the walk.
 */
export type Faces = (see: (x: number, y: number, z: number, under: boolean, gone: boolean) => boolean) => void;
export declare class Breakable {
    readonly shell: Shell;
    private left;
    /** the pieces still there (all of the shell's until it is first cut) */
    get pieces(): Piece[];
    cut: Set<number>;
    /** the caps of each cut cube, kept between surfaces; cubes whose caps may have changed */
    private caps;
    private stale;
    /** big cubes (8x the smallest) at or next to a hole: hidden parts are drawn there */
    private open;
    private addCut;
    blows: number;
    /** after collapse(): the faces (own space) that close the falling part where it was cut off, to fall with it */
    fallCaps: number[];
    constructor(shell: Shell);
    get whole(): boolean;
    /** knock out a ball of radius R around (cx, cy, cz) (see blowIn) */
    blow(cx: number, cy: number, cz: number, R: number): Piece[];
    /**
     * Knock out any shape: `inside` says whether a point (own space) is in it, and lo..hi bound it. Big pieces
     * that reach into the bounds are halved down to the smallest size; the smallest ones whose middle is inside
     * are returned (to throw). Every smallest cube with its middle inside joins the cut, whether it had surface
     * or not, so the hole is closed with caps.
     */
    blowIn(lo: number[], hi: number[], inside: (x: number, y: number, z: number) => boolean): Piece[];
    /**
     * Whatever is no longer joined to the ground (the lowest layer of the thing) through uncut stuff falls: those
     * pieces are taken off and returned, and their cubes join the cut. With `holds`, each connected part is asked
     * about instead, so a part can stand on, or hang from, something else.
     */
    collapse(holds?: (faces: Faces) => boolean): Piece[];
    /**
     * What is in the box of half-size r around a point (own space): 0 none of the thing's stuff (as first built),
     * 1 some that is still there, 2 only stuff that has been cut away.
     */
    stuffNear(x: number, y: number, z: number, r: number): 0 | 1 | 2;
    /** was there ever any of the thing in the smallest cube around a point (own space), or in one beside it? Much quicker than `stuffNear` */
    nearBy(x: number, y: number, z: number): boolean;
    /** is the smallest cube around a point (own space) still there? */
    holds(x: number, y: number, z: number): boolean;
    /** the surface to draw, in its own space: the smooth triangles while whole, else the pieces plus the caps */
    surface(): Float32Array;
}
/** write a triangle list (own space) into `out`, placed in the world */
export declare function place(src: ArrayLike<number>, at: Place): Float32Array<ArrayBuffer>;
/** a world point into a thing's own space */
export declare function toLocal(at: Place, x: number, y: number, z: number): [number, number, number];
type Bit = {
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
    /** the surface, around its own middle, and how far it reaches from there */
    t: Float32Array;
    r: number;
    age: number;
    life: number;
    still: boolean;
    /** how many times it has split */
    gen: number;
    /** a lump that falls whole: the parts (in its own frame, like t) it breaks into when it hits the ground */
    parts?: Float32Array[];
    /** a stalk that topples: half its length (it lies along its own y), and the foot it turns on once down */
    stick?: number;
    px?: number;
    pz?: number;
    /** what it is and how much of it, for a game to read (pieces it splits into keep the name and share the amount) */
    src?: string;
    amt?: number;
};
/**
 * Flying chunks of smooth surface. They bounce, settle and fade; one that lands hard splits in two across
 * its long side (up to three times). `ground(x, z)` is the floor; below `waterY` they sink and go.
 */
export declare class Chunks {
    ground: (x: number, z: number) => number;
    waterY: number;
    maxBits: number;
    maxTris: number;
    gravity: number;
    bits: Bit[];
    tris: number;
    constructor(ground?: (x: number, z: number) => number, waterY?: number, maxBits?: number, maxTris?: number, gravity?: number);
    /**
     * Throw pieces (own space) from where a thing stands; `want` caps how many go (the ones that do grow to match).
     * `cubes` throws each as a solid cube of its own size in its main colour (it breaks like voxels). A shell
     * there throws each as a solid chunk shaped like the thing (its real surface, closed by flat cut sides; see
     * `chunkOf`). Otherwise each goes as just the bit of smooth surface it holds.
     */
    throwPieces(pieces: Piece[], at: Place, want?: number, speed?: number, life?: number, cubes?: boolean | Shell): void;
    /**
     * Let pieces (own space) fall as ONE lump that breaks apart where it hits the ground: into clusters about
     * `cluster` across, which can split again if they land hard. `extra` is more surface (own space) to carry, and `solidOf` makes each piece a solid chunk of that shell (`chunkOf`),
     * such as the faces that close the cut. `spin` tips it as it falls.
     */
    drop(pieces: Piece[], at: Place, cluster: number, spin?: number, extra?: ArrayLike<number>, solidOf?: Shell, life?: number): void;
    /**
     * A cut stalk (triangles in world space, 7 floats a vertex, standing from `bottom` to `top`) topples: it drops
     * until its foot meets the ground, then turns over on its foot, faster as it goes, and lies down.
     * It stays lying for `life` seconds.
     */
    topple(t: Float32Array, bottom: number[], top: number[], life?: number, push?: number): void;
    /** toss a ready-made piece (triangles round its own middle) from `p` at speed `v`, turning at up to `spin`: it bounces and lies, and never splits */
    toss(t: Float32Array, p: readonly number[], v: readonly number[], spin: number, life: number, src?: string, amt?: number): void;
    /** a toppling stalk, one step: see topple */
    private stepStick;
    /** the lowest point of a bit as it is turned now (sampled, for big lumps) */
    private lowest;
    /** a lump hits the ground: it becomes its parts, each going on from where it is, a little apart */
    private shatter;
    private makeRoom;
    private fling;
    /** split a chunk in two across its long side */
    private breakBit;
    step(dt: number): void;
    /** every chunk in flight, placed and turned, shrinking as it fades (7 floats a vertex) */
    mesh(): Float32Array;
}
export {};
