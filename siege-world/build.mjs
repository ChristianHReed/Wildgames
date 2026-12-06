// Builds the world server into one file, world.mjs, that runs on Node 20 or newer with nothing installed.
import { build } from "esbuild";
await build({
  entryPoints: ["src/server.ts"], bundle: true, platform: "node", format: "esm", target: "node20",
  outfile: "world.mjs", ignoreAnnotations: true, legalComments: "none",
  banner: { js: "// Siege Party world server: built from siege-world/src. Run: node world.mjs" },
  define: { __BUILD__: JSON.stringify({ n: 0, at: Date.now(), news: [] }) },
});
console.log("wrote world.mjs");
