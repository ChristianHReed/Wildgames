// Bundles the farm test (farm/*.ts + voxelcore.ts) into one self-contained page: index.html.
// The page is built from the engine in this folder, so rebuild after every engine change.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const out = await build({ entryPoints: [here("farm/viewer.ts")], bundle: true, format: "iife", minify: true, target: "es2020", write: false });
const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");
writeFileSync(here("index.html"), readFileSync(here("farm/page.html"), "utf8").replace("/*APP*/", () => js));
console.log("wrote index.html");
