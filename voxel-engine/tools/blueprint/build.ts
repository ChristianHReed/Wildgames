/**
 * The game's blueprint, as data and pictures for the page (npm run blueprint):
 *   graph.json    every thing in the game and the links between them
 *   pictures.png  the game's own models, drawn here in software, one after another
 * It stops when a link points at nothing.
 */
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { TITLE } from "../../medieval/setting"; // (first, as on the page)
import { edges, feed, nodes } from "./live";
import { norse } from "./norse";
import { SYSTEMS, KINDS, RELS } from "./graph";
import { pictures } from "./pictures";
import ICONS from "../../game/icons.json";

norse(); feed();
const out = process.argv[2] ?? "_work/blueprint"; mkdirSync(out, { recursive: true });
const bad = new Set<string>(); for (const [a, b] of edges) for (const k of [a, b]) if (!nodes.has(k)) bad.add(k);
if (bad.size) { console.error(`links to things that aren't there: ${[...bad].join(", ")}`); process.exit(1); }
// (the same two things joined twice the same way: one link, with both notes)
const one = new Map<string, (typeof edges)[number]>(); for (const e of edges) { const k = `${e[0]}|${e[1]}|${e[2]}`, o = one.get(k); if (!o) one.set(k, [...e]); else if (e[3] && !(o[3] ?? "").includes(e[3])) o[3] = o[3] ? `${o[3]}; ${e[3]}` : e[3]; }
const E = [...one.values()], N = [...nodes.values()], P = pictures(N, out);
// (each thing's drawn icon: a letter of game/icons.woff2)
const LIKE: Record<string, string> = { "👣": "crouch", "🌦️": "cloud-sun", "👥": "user", "🐇": "paw-print", "🐦‍⬛": "bird", "💀": "skull", "🪦": "skull", "🧌": "skull", "🦎": "hide", "💗": "heart", "🫖": "cooking-pot", "🧝": "person-simple", "🏔️": "mountains", "🌌": "star" };
const icons = ICONS as Record<string, string>, bare = (k: string) => k.replace(/\ufe0f/g, "").replace(/\u200d[\u2640\u2642]/g, ""), glyph = (k?: string) => { if (!k) return undefined; const m = /^\u27e6(.+)\u27e7$/.exec(k); return icons[m ? m[1]! : LIKE[k] ?? k] ?? icons[bare(k)] ?? icons[`${bare(k)}\ufe0f`]; }, none = new Set<string>();
for (const n of N) { const g = glyph(n.ic); if (g) n.ic = g; else { none.add(n.ic ?? n.kind); delete n.ic; } } if (none.size) console.log(`no drawn icon for: ${[...none].join(" ")}`);
const MADE = "Everything marked In the game was read out of the game's own code on December 28, 2026: recipes, shops, prices, quests, plants and pictures of its models. The ways to play are described by hand. What is being built was taken from the other threads' branches that day, and what is planned from the Norse design document.";
const count = (f: (n: (typeof N)[number]) => string) => { const m: Record<string, number> = {}; for (const n of N) m[f(n)] = (m[f(n)] ?? 0) + 1; return m; };
const at = new Map(N.map((n, i) => [n.id, i])); writeFileSync(`${out}/graph.json`, JSON.stringify({ systems: SYSTEMS, kinds: KINDS, rels: RELS, pictures: P, ui: { back: glyph("arrow-u-up-left"), fit: glyph("corners-out"), signpost: glyph("signpost"), map: glyph("map-trifold"), pack: glyph("backpack"), scroll: glyph("scroll"), clip: glyph("clipboard-text") }, made: MADE, nodes: N, links: E.map((e) => [at.get(e[0]), at.get(e[1]), ...e.slice(2)]) }).replace(/\{"id"/g, "\n{\"id\"").replace(/\],\[/g, "],\n["));
console.log(`${TITLE}: ${N.length} things, ${E.length} links, ${P.n} pictures`); console.log(count((n) => n.st), count((n) => n.kind));
const inn = new Set(E.map((e) => e[1])), outt = new Set(E.map((e) => e[0])); console.log("nothing leads to:", N.filter((n) => !inn.has(n.id)).map((n) => n.id).join(", ")); console.log("leads nowhere:", N.filter((n) => !outt.has(n.id)).map((n) => n.id).join(", "));
// (the page itself, its script put in it)
writeFileSync(`${out}/index.html`, readFileSync("tools/blueprint/page.html", "utf8").replace('<script src="page.js"></script>', () => `<script>\n${readFileSync("tools/blueprint/page.js", "utf8")}</script>`)); copyFileSync("game/icons.woff2", `${out}/icons.woff2`);
