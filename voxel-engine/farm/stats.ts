import { buildFarm, stats } from "./farm-scene";
const s = stats(buildFarm());
console.table(s.rows);
console.log("unique tris", s.uniqueTris, "drawn tris", s.drawnTris, "build ms", s.buildMs);
