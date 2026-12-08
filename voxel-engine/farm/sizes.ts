// Builds the farm at each size and prints what it costs: build time, the time to mesh every chunk at its detail
// ring as seen from the porch, triangles at full detail and with the rings, and memory.
// Run: npm run sizes   (node --expose-gc gives steadier memory numbers)
import { setFarmSize } from "./farm-scene";
import { World, CHUNK } from "./world";
import { ringFor } from "./lod";

const sizes = (typeof process !== "undefined" && process.argv[2] ? process.argv[2].split(",") : ["1", "1.5", "2", "3"]).map(Number);
for (const n of sizes) {
  setFarmSize(n);
  const w = new World(0.1), eye = [0, 9];
  let rings = 0;
  const t0 = performance.now();
  for (const ch of w.chunks) {
    const dx = Math.max(ch.m.ox - eye[0]!, 0, eye[0]! - ch.m.ox - CHUNK), dz = Math.max(ch.m.oz - eye[1]!, 0, eye[1]! - ch.m.oz - CHUNK);
    rings += w.lodMesh(ch, ringFor(Math.hypot(dx, dz), -1)).f.length / 21;
  }
  const ringMs = performance.now() - t0, s = w.stats();
  (globalThis as { gc?: () => void }).gc?.();
  const mem = typeof process !== "undefined" ? process.memoryUsage() : null;
  console.log(JSON.stringify({ farm: n, metres: w.nc * CHUNK, chunks: s.chunks, things: w.things.length, buildS: +(s.buildMs / 1000).toFixed(1), ringMeshS: +(ringMs / 1000).toFixed(1),
    fullTris: Math.round(s.tris), ringTris: Math.round(rings), heapMB: mem && Math.round(mem.heapUsed / 1e6), buffersMB: mem && Math.round(mem.arrayBuffers / 1e6) }));
}
