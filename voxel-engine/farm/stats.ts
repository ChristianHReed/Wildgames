// Builds the farm world (or the island: npm run stats -- island) in Node at each floor size and prints chunks,
// boxes, triangles, memory and build time.
// Run: npm run stats
import { World, FLOORS, useScene } from "./world";
import { islandScene } from "../island/island-scene";

if (typeof process !== "undefined" && process.argv.includes("island")) useScene(islandScene);

for (const u of FLOORS) {
  const w = new World(u);
  console.log(JSON.stringify(w.stats()));
}
// cost of one edit (carve + re-mesh of the chunks it touches), at the default floor
const w = new World(FLOORS[0]);
const t0 = performance.now(), n = 20;
for (let i = 0; i < n; i++) w.breakRegion([340 + i * 3, 8, 380, 343 + i * 3, 11, 383]); // (on the island: open sea bed)
console.log(`edit: ${((performance.now() - t0) / n).toFixed(1)} ms each (carve + faces on the touched chunks)`);
