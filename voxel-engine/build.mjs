// Builds everything generated in this folder, so the app and the library never fall out of step:
// 1. the farm test (farm/*.ts + the engine) into one self-contained page: index.html (GitHub Pages serves it)
// 2. the engine library (index.ts = voxelcore.ts + shellcore.ts) into dist/:
//    voxel-engine.js (ES module), voxel-engine.min.js (script tag, global `VoxelEngine`), and *.d.ts types.
// Rebuild after every engine change.
import { build } from "esbuild";
import { readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { iconPage } from "./tools/icons/page.mjs";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const only = process.argv[2];   // "app" or "lib" builds just that one

if (only !== "lib") {
  // one page per scene (`name` is the game's name over the loading screen, `loader` the screen itself, `text` its first line, `icons`: its emojis become simple drawn icons, tools/icons/page.mjs), all from the same viewer and page: the farm (index.html), the medieval realm (medieval/index.html) and the island (island/index.html)
  const pages = [
    { entry: "farm/app.ts", out: "index.html", title: "Voxel engine: farm test" },
    { entry: "medieval/app.ts", out: "medieval/index.html", title: "The Realm", name: "The Realm", loader: "medieval/loader.ts", text: "Setting out", icons: true },
    { entry: "island/app.ts", out: "island/index.html", title: "Fair Shores", name: "Fair Shores" },
  ];
  // the loading screen (a rowing boat, or the realm's cart): its own small script ahead of the app, so it shows (and moves) while the app loads and builds
  const loaderOf = async (entry, charset) => (await build({ charset, entryPoints: [here(entry)], bundle: true, format: "iife", minify: true, target: "es2020", write: false }))
    .outputFiles[0].text.replaceAll("</script", "<\\/script");
  for (const p of pages) {
    const charset = p.icons ? "utf8" : "ascii";
    const out = await build({ charset, entryPoints: [here(p.entry)], bundle: true, format: "iife", minify: true, target: "es2020", write: false, loader: { ".bin": "binary" } });
    const loader = await loaderOf(p.loader ?? "farm/loader.ts", charset);
    const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");
    const html = readFileSync(here("farm/page.html"), "utf8").replace(/<title>.*?<\/title>/, () => `<title>${p.title}</title>`).replace("data-name=\"\"", () => `data-name="${p.name ?? ""}"`).replace('data-text="Rowing out"', () => `data-text="${p.text ?? "Rowing out"}"`).replace("/*LOADER*/", () => loader).replace("/*APP*/", () => js);
    writeFileSync(here(p.out), p.icons ? iconPage(html, p.out) : html);
    console.log(`wrote ${p.out}`);
  }
}

if (only !== "app") {
  const { version } = JSON.parse(readFileSync(here("package.json"), "utf8"));
  const banner = { js: `/* voxel-engine ${version} | MIT License | https://github.com/ChristianHReed/Wildgames/tree/main/voxel-engine */` };
  rmSync(here("dist"), { recursive: true, force: true }); mkdirSync(here("dist"));
  const lib = { entryPoints: [here("index.ts")], bundle: true, target: "es2020", banner, logLevel: "warning" };
  await build({ ...lib, format: "esm", outfile: here("dist/voxel-engine.js") });
  await build({ ...lib, format: "iife", globalName: "VoxelEngine", minify: true, outfile: here("dist/voxel-engine.min.js") });
  // Types: TypeScript writes index.d.ts, voxelcore.d.ts and shellcore.d.ts next to the bundles.
  let tsc;
  try { tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc"); } catch { tsc = null; }
  const args = ["--declaration", "--emitDeclarationOnly", "--strict", "--target", "es2020", "--module", "esnext",
    "--moduleResolution", "bundler", "--outDir", here("dist"), here("index.ts")];
  if (tsc) execFileSync(process.execPath, [tsc, ...args], { stdio: "inherit" });
  else execFileSync("npx", ["--no-install", "tsc", ...args], { stdio: "inherit" });
  console.log("wrote dist/");
}
