// Turns every emoji in a built page into an icon of the game's own font (game/icons.woff2, made by make.py): the emoji becomes one private character,
// so whatever the code does with it (labels, bubbles, signs drawn on a canvas) goes on working, and the icon takes the size of the words round it (and, where it has no colours of its own, their colour).
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const lines = (path) => read(path).split("\n").filter((l) => l && !l.startsWith("# "));
const icons = JSON.parse(read("../../game/icons.json"));
const PICTURE = "[\\u{1F000}-\\u{1FAFF}\\u2600-\\u27BF\\u2300-\\u23FF\\u2B00-\\u2BFF\\u21A9-\\u21FF\\u25A0-\\u25FF\\u2900-\\u297F\\u2669-\\u266F]", JOIN = "\\u200D[\\u{1F000}-\\u{1FAFF}\\u2600-\\u27BF]\\uFE0F?";
const EMOJI = new RegExp(`${PICTURE}\\uFE0F?(?:${JOIN})*`, "gu");

const plain = (s) => s.replaceAll("\uFE0F", "");

/** @param {string} html @param {string} from the page's name, for errors */
export function iconPage(html, from) {
  html = plain(html);
  for (const l of lines("swap.txt")) {
    const [find, names] = l.split("\t"), by = names.split(" "); let i = 0;
    if (!html.includes(find)) throw new Error(`tools/icons/swap.txt: ${from} no longer has ${find}`);
    html = html.replaceAll(find, find.replace(EMOJI, () => icons[by[i++]] ?? (() => { throw new Error(`tools/icons/swap.txt: no icon for ${l}`); })()));
  }
  const missing = new Set();
  html = html.replace(/⟦([\w-]+)⟧/g, (all, name) => icons[name] ?? (missing.add(all), all)); // (one asked for by its name)
  html = html.replace(EMOJI, (e) => icons[e] ?? (missing.add(e), e));
  if (missing.size) throw new Error(`no icon for ${[...missing].join(" ")}: add them to tools/icons/map.txt and run tools/icons/make.py`);
  // (the icons come after the words' own font, so that font still sets the height of a line)
  html = html.replace(/((?:system-ui|Georgia),(?:[\w\s"'-]+,)*)\s*(sans-serif|serif)/g, "$1GameIcons,$2");
  const bare = html.match(/.{0,40}(?<!GameIcons,)\b(?<!-)(?:sans-serif|serif|monospace)\b/); if (bare) throw new Error(`${from}: this font has no icons: ${bare[0]}`);
  const font = readFileSync(new URL("../../game/icons.woff2", import.meta.url)).toString("base64");
  return html.replace("<style>", () => `<style>\n@font-face{font-family:GameIcons;font-display:block;src:url(data:font/woff2;base64,${font}) format("woff2")}\n:where(html,button,input,select,textarea){font-family:system-ui,GameIcons,sans-serif}\n`);
}
