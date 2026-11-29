// Bundles the game into one self-contained page: index.html
import { build } from "esbuild";
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path) => fileURLToPath(new URL(path, import.meta.url));

/**
 * The version, from the game's history: one more for every update to this folder. Changes not yet
 * committed (apart from the built page) count as the next update. news: the latest changes, for
 * the game's What's new page.
 */
function buildInfo() {
  const git = (args) => execSync(`git ${args}`, { cwd: here("."), stdio: ["ignore", "pipe", "ignore"] }).toString().trim();
  try {
    // (one more than the count, so a page built before its commit and one built after never share a number)
    let n = Number(git("rev-list --count HEAD -- .")) + 1;
    // edited files not yet committed (not new files, the built page or installed tools) mean the next update
    const pending = git("status --porcelain --untracked-files=no -- .").split("\n").filter((l) => l.trim() && !l.trim().endsWith("index.html"));
    if (pending.length) n++;
    const news = git("log -n 10 --format=%ct%x09%s -- .")
      .split("\n")
      .filter(Boolean)
      .map((line) => {
        const [at, ...rest] = line.split("\t");
        // "Siege Party (both versions): no land bridges" -> "No land bridges"
        const text = rest.join("\t").replace(/^Siege Party[^:]*:\s*/, "");
        return [Number(at), text.charAt(0).toUpperCase() + text.slice(1)];
      });
    return { n, at: Date.now(), news };
  } catch {
    return { n: 0, at: Date.now(), news: [] };
  }
}
const info = buildInfo();

const out = await build({
  entryPoints: [here("src/ui/main.ts")],
  bundle: true,
  format: "iife",
  minify: true,
  target: "es2020",
  write: false,
  define: { __BUILD__: JSON.stringify(info) },
});
const js = out.outputFiles[0].text.replaceAll("</script", "<\\/script");
const page = readFileSync(here("src/ui/page.html"), "utf8");
// for the web address: Home Screen icon and name, and an offline copy
const head = `<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" type="image/png" href="icon-180.png">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="theme-color" content="#17130f">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Siege Party 3D">
<meta name="apple-mobile-web-app-status-bar-style" content="black">
<script>if ("serviceWorker" in navigator && location.protocol === "https:") addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch(() => {}));</script>`;
writeFileSync(here("index.html"), page.replace("<!--HEAD-->", () => head).replace("/*GAME*/", () => js));
console.log(`wrote index.html (version 1.${info.n})`);
