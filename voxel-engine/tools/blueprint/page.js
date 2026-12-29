"use strict";
/* The blueprint's page. graph.json (the things and their links) is made out of the game's code by build.ts; nothing about the game is written here. */
const $ = (s, el = document) => el.querySelector(s), main = $("#main");
/** an element: tag.class, attributes and handlers, then what is in it (text is always set as text) */
function h(tag, a, ...kids) {
  const [t, ...cls] = tag.split("."), el = document.createElement(t); if (cls.length) el.className = cls.join(" ");
  for (const [k, v] of Object.entries(a ?? {})) { if (v === undefined || v === null || (v === false && !k.startsWith("aria-"))) continue; if (k.startsWith("on")) el.addEventListener(k.slice(2), v); else if (k === "class") el.className += ` ${v}`; else el.setAttribute(k, v === true && !k.startsWith("aria-") ? "" : v); }
  el.append(...kids.flat(3).filter((k) => k !== null && k !== undefined && k !== false && k !== "")); return el;
}
const slug = (id) => id.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const kept = { get(k, d) { try { return JSON.parse(localStorage.getItem(`realm-blueprint-${k}`)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(`realm-blueprint-${k}`, JSON.stringify(v)); } catch { /* private mode */ } } };
const STATE = { live: "In the game", building: "Being built", planned: "Planned", leftover: "Left over" };
const SYS_FACE = { land: "tree:oakA", wild: "animal:deer", fish: "fish:Carp", farm: "farm:sheep", food: "station:pot", craft: "box:chest", arms: "gear:longsword", town: "decor:gift-ship", rise: "upgrade:deed:cottage", move: "boat:cog", body: "mech:campfire", quest: "person:Jarl Aldermere", feast: "decor:wreath", norse: "yard:runestone", story: "decor:gift-bell", look: "music:Embers" };
let G, N, byId, bySlug, inn, out, photos = {}, sheet, shown = new Set(kept.get("shown", ["live", "building", "planned", "leftover"])), verdicts = kept.get("verdicts", {}), db = null;

// ── the data ──
const see = (n) => shown.has(n.st);
const links = (n, way) => (way === "in" ? inn : out).get(n).filter((e) => shown.has(e.st) && see(way === "in" ? e.a : e.b));
const FORCE = ["into", "made", "gives", "sells", "home", "needs", "time", "runs", "asks", "then", "pays", "hunt", "eats", "leads", "helps", "trains", "wanted", "buys", "meets"];
function groups(n, way) {
  const m = new Map(); for (const e of links(n, way)) { if (!m.has(e.rel)) m.set(e.rel, []); m.get(e.rel).push(e); }
  return [...m].sort((a, b) => FORCE.indexOf(a[0]) - FORCE.indexOf(b[0])).map(([rel, l]) => ({ rel, name: G.rels[rel][way === "in" ? 1 : 0], l }));
}

// ── a thing's picture ──
function pic(n, big) {
  const P = G.pictures, size = big ? 112 : 56, el = h("span.pic", { class: big ? "big" : "", "aria-hidden": "true" });
  if (n.im !== undefined) { el.style.backgroundImage = "url(pictures.webp)"; el.style.backgroundSize = `${P.cols * size}px auto`; el.style.backgroundPosition = `${-(n.im % P.cols) * size}px ${-Math.floor(n.im / P.cols) * size}px`; el.dataset.im = n.im; }
  else if (photos[n.id] && !big) el.append(h("img", { src: `photos/${photos[n.id][0]}`, alt: "", loading: "lazy" })); else if (n.ic) el.append(h("i.g", {}, n.ic)); return el;
}
const small = (n, px) => { const el = pic(n), im = el.querySelector("img"); if (im) im.style.width = im.style.height = `${px}px`; if (n.im !== undefined) { const P = G.pictures; el.style.width = el.style.height = `${px}px`; el.style.backgroundSize = `${P.cols * px}px auto`; el.style.backgroundPosition = `${-(n.im % P.cols) * px}px ${-Math.floor(n.im / P.cols) * px}px`; } return el; };
const WORD = { keep: "Keep", change: "Change", cut: "Cut" };
const tile = (n, note, go) => h("button.t", { class: n.st === "live" ? "" : n.st, "data-id": n.id, onclick: go ?? (() => open(n)) }, pic(n), h("b", { lang: "en" }, n.name), note && h("small", {}, note), n.st !== "live" && h("span.st", { class: n.st }, STATE[n.st]), verdicts[n.id]?.v && h("span.v", {}, WORD[verdicts[n.id].v]));
function tiles(l, limit = 9) { const box = h("div.tiles"), put = (k) => box.append(...l.slice(0, k).map(([n, note]) => tile(n, note))); put(limit); if (l.length <= limit) return box; const b = h("button.more", { onclick: () => { box.replaceChildren(); put(l.length); b.remove(); } }, `Show all ${l.length}`); return h("div", {}, box, b); }

// ── wires between cards ──
function wire(box, l) {
  const NS = "http://www.w3.org/2000/svg"; let svg = $(":scope > svg", box); if (!svg) { svg = document.createElementNS(NS, "svg"); svg.setAttribute("aria-hidden", "true"); box.prepend(svg); }
  const B = box.getBoundingClientRect(), at = (el) => { const r = el.getBoundingClientRect(); return { x: r.left - B.left + r.width / 2, y: r.top - B.top + r.height / 2, w: r.width / 2, h: r.height / 2 }; };
  svg.replaceChildren(...l.flatMap(({ from, to, w = 2, cls = "" }) => {
    const a = at(from), b = at(to), p = document.createElementNS(NS, "path"), side = Math.abs(a.y - b.y) < 20, s = Math.sign(b.x - a.x) || 1; let d;
    if (side) { const near = Math.abs(a.x - b.x) < a.w * 3; d = near ? `M${a.x + s * a.w} ${a.y + s * 7} L${b.x - s * b.w - s * 3} ${b.y + s * 7}` : `M${a.x} ${a.y + s * a.h} C${a.x} ${a.y + s * (a.h + 34)} ${b.x} ${b.y + s * (b.h + 34)} ${b.x} ${b.y + s * b.h}`; }
    else { const v = Math.sign(b.y - a.y), k = v * 8, x0 = a.x + Math.max(-a.w * .6, Math.min(a.w * .6, (b.x - a.x) * .18)) + k, x1 = b.x + Math.max(-b.w * .6, Math.min(b.w * .6, (a.x - b.x) * .18)) + k, y0 = a.y + v * a.h, y1 = b.y - v * (b.h + 2), m = Math.max(18, Math.abs(y1 - y0) * .45) * v; d = `M${x0} ${y0} C${x0} ${y0 + m} ${x1} ${y1 - m} ${x1} ${y1}`; }
    p.setAttribute("d", d); p.setAttribute("stroke-width", w); p.setAttribute("class", cls); const r = p.getTotalLength(), e = p.getPointAtLength(r), q = p.getPointAtLength(Math.max(0, r - 8)), t = Math.atan2(e.y - q.y, e.x - q.x), wing = (o) => `${e.x - Math.cos(t + o) * 9} ${e.y - Math.sin(t + o) * 9}`, hd = document.createElementNS(NS, "path"); hd.setAttribute("d", `M${wing(.55)} L${e.x} ${e.y} L${wing(-.55)}`); hd.setAttribute("class", `head ${cls.replace(/flow|building|planned/g, "")}`); return [p, hd];
  }));
}

// ── 1. the flow of the whole game ──
const GRID = ["land", "wild", "fish", "farm", "craft", "food", "arms", "town", "body", "move", "rise", "feast", "norse", "quest", "story", "look"];
let picked = null, rewire = null;
function flowView() {
  const flows = new Map(); for (const e of G.E) if (e.a.sys !== e.b.sys && shown.has(e.st) && see(e.a) && see(e.b)) { const k = `${e.a.sys}>${e.b.sys}`; if (!flows.has(k)) flows.set(k, []); flows.get(k).push(e); }
  const box = h("div.sys.wired"), cards = {}, panel = h("div.panel", { "aria-live": "polite" });
  for (const s of GRID) { const n = N.filter((x) => x.sys === s && see(x)), face = byId.get(SYS_FACE[s]); box.append(cards[s] = h("button.t", { "aria-pressed": "false", onclick: () => { picked = picked === s ? null : s; paint(); } }, pic(face), h("b", {}, G.systems[s][0]), h("small", {}, `${n.length} things`))); }
  function paint() {
    const l = [...flows].map(([k, e]) => { const [a, b] = k.split(">"); return { a, b, e }; }).sort((x, y) => x.e.length - y.e.length), top = new Set(); for (const s of GRID) { const mine = l.filter((f) => f.a === s).slice(-2); mine.forEach((f) => top.add(f)); }
    wire(box, l.filter((f) => picked ? f.a === picked || f.b === picked : top.has(f)).map((f) => ({ from: cards[f.a], to: cards[f.b], w: Math.min(7, 1.5 + Math.sqrt(f.e.length) * .5), cls: picked ? "hot flow" : "" })));
    for (const s of GRID) { const near = !picked || s === picked || l.some((f) => (f.a === picked && f.b === s) || (f.b === picked && f.a === s)); cards[s].classList.toggle("dim", !near); cards[s].classList.toggle("on", s === picked); cards[s].setAttribute("aria-pressed", s === picked); }
    panel.replaceChildren(...(picked ? about(picked, l) : loop()));
  }
  function about(s, l) {
    const row = (f, o) => h("button", { onclick: () => between(f) }, small(byId.get(SYS_FACE[o]), 36), h("span", {}, G.systems[o][0]), h("span.soft", {}, `${f.e.length} links`));
    const inl = l.filter((f) => f.b === s).reverse(), outl = l.filter((f) => f.a === s).reverse(), kinds = new Map(); for (const n of N) if (n.sys === s && see(n)) kinds.set(n.kind, (kinds.get(n.kind) ?? 0) + 1);
    return [h("h2", {}, G.systems[s][0]), h("p", {}, G.systems[s][1]), h("div.bar", {}, h("button.chip.on", { onclick: () => go(`things-${s}`) }, `See its ${[...kinds.values()].reduce((a, b) => a + b, 0)} things`)), inl.length > 0 && h("h3", {}, "What feeds into it"), h("div.flows", {}, inl.map((f) => row(f, f.a))), outl.length > 0 && h("h3", {}, "What it feeds"), h("div.flows", {}, outl.map((f) => row(f, f.b)))].filter(Boolean);
  }
  function between(f) {
    const m = new Map(); for (const e of f.e) { const k = G.rels[e.rel][0]; if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
    panel.replaceChildren(h("button.more", { onclick: paint }, `Back to ${G.systems[picked][0]}`), h("h2", {}, `${G.systems[f.a][0]} to ${G.systems[f.b][0].toLowerCase()}`), ...[...m].sort((a, b) => b[1].length - a[1].length).map(([k, l]) => { const from = new Map(); for (const e of l) { if (!from.has(e.a)) from.set(e.a, []); from.get(e.a).push(e.b.name); } return h("div", {}, h("h3", {}, k), tiles([...from].map(([n, to]) => [n, to.length > 3 ? `${to.slice(0, 2).join(", ")} and ${to.length - 2} more` : to.join(", ")]), 6)); })); panel.scrollIntoView({ block: "start", behavior: "auto" }); window.scrollBy(0, -80);
  }
  function loop() {
    const step = (t, l) => h("div", {}, h("h3", {}, t), h("div.tiles", {}, l.map((i) => byId.get(`mech:${i}`)).filter((n) => n && see(n)).map((n) => tile(n)))), arrow = () => h("div.tip.down");
    return [h("h2", {}, "The loop you play"), step("Go out and get things", ["gather", "felling", "mining", "hunting", "fishing", "growing", "livestock"]), arrow(), step("Make something of them", ["cooking", "keeping", "workshops", "making"]), arrow(), step("Use it, or sell it", ["market", "orders", "loads", "quests", "fight", "coins"]), arrow(), step("Reach further next time", ["home", "driving", "sailing", "pack", "riding", "feasts"])];
  }
  main.replaceChildren(h("h2", {}, "How the whole game flows"), h("p.soft", {}, "An arrow points from what gives to what uses it, and a thicker one carries more links. Tap a part to follow its arrows."), box, panel);
  rewire = paint; paint(); // (the wires need the cards in place)
}

// ── 2. things ──
let kindOf = null;
function thingsView(sys) {
  const l = N.filter((n) => see(n) && (!sys || n.sys === sys)), chips = h("div.bar.scroll", {}, h("button.chip", { "aria-pressed": !sys, onclick: () => go("things") }, "All"), GRID.map((s) => h("button.chip", { "aria-pressed": s === sys, onclick: () => go(`things-${s}`) }, G.systems[s][0]))), kinds = new Map();
  for (const n of l) { if (!kinds.has(n.kind)) kinds.set(n.kind, []); kinds.get(n.kind).push(n); }
  main.replaceChildren(h("h2", {}, sys ? G.systems[sys][0] : "Everything in the game"), h("p.soft", {}, sys ? G.systems[sys][1] : "Tap a thing to see where it comes from and what it is for."), chips, ...[...kinds].map(([k, a]) => h("section", {}, h("h3", {}, `${G.kinds[k]} (${a.length})`), tiles(a.map((n) => [n]), 12))));
  const on = $('[aria-pressed="true"]', chips); if (on) chips.scrollLeft = on.offsetLeft - 16; void kindOf;
}
function thingView(n) {
  const up = groups(n, "in"), down = groups(n, "out"), ph = photos[n.id], side = (g, cls) => g.length > 0 && h("div.spine", { class: cls }, g.some((q) => q.l.length === 1) && h("div.grp", {}, h("div.trio", {}, g.filter((q) => q.l.length === 1).map((q) => h("div", {}, h("h3", {}, q.name), tile(cls === "out" ? q.l[0].b : q.l[0].a, q.l[0].note))))), g.filter((q) => q.l.length > 1).map((q) => h("div.grp", {}, h("h3", {}, `${q.name}`, q.l.length > 3 ? h("span.soft", {}, ` (${q.l.length})`) : ""), tiles(q.l.map((e) => [cls === "out" ? e.b : e.a, e.note]), 9))));
  main.replaceChildren(
    h("button.ib.back", { onclick: () => (visited > 0 ? history.back() : go("things")) }, h("i.g", {}, G.ui.back), h("small", {}, "Back")),
    up.length ? h("p.soft", {}, "Where it comes from") : "", side(up, "in") || "", up.length ? h("div.tip") : "",
    h("article.focus", {}, h("div.fh", {}, pic(n, true), h("div", {}, h("h2", {}, n.name), h("p.soft", {}, G.kinds[n.kind]), h("p.st", { class: n.st }, STATE[n.st]), n.price ? h("p.soft", {}, `Worth about ${Math.round(n.price * 10) / 10} coins`) : "")),
      ph && h("figure.photo", { class: /model|three|five/.test(ph[3]) ? "model" : "" }, h("img", { src: `photos/${ph[0]}`, width: ph[1], height: ph[2], alt: `${n.name}. ${ph[3]}`, style: "height:auto" }), h("figcaption", {}, ph[3])),
      n.d && h("p", {}, n.d), n.f?.length && h("dl", {}, n.f.filter(([k]) => k !== "Market price").flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)])),
      h("div.bar", {}, h("button.chip", { onclick: () => go(`chart-of-${slug(n.id)}`) }, "Show its whole chain")), judge(n)),
    side(down, "out") || h("p.empty", {}, "Nothing uses this yet."));
}

// ── what the reader makes of it ──
function judge(n) {
  const v = verdicts[n.id] ?? {}, box = h("div", {}), note = h("textarea", { placeholder: "A note, if you like", "aria-label": `A note about ${n.name}` }); note.value = v.note ?? ""; let t = 0;
  const save = (o) => { const w = { ...(verdicts[n.id] ?? {}), ...o, id: n.id, name: n.name, kind: G.kinds[n.kind], at: Date.now() }; if (!w.v && !w.note) delete verdicts[n.id]; else verdicts[n.id] = w; keep(n.id); };
  const row = h("div.judge", { role: "group", "aria-label": "Your verdict" }, Object.entries(WORD).map(([k, w]) => h("button", { "aria-pressed": v.v === k, "data-v": k, onclick: () => { const now = verdicts[n.id]?.v === k ? null : k; save({ v: now }); for (const b of row.children) b.setAttribute("aria-pressed", b.dataset.v === now); } }, w)));
  note.addEventListener("input", () => { clearTimeout(t); t = setTimeout(() => save({ note: note.value.trim().slice(0, 2000) }), 600); }); note.addEventListener("blur", () => { clearTimeout(t); if ((verdicts[n.id]?.note ?? "") !== note.value.trim()) save({ note: note.value.trim().slice(0, 2000) }); });
  box.append(h("h3", { style: "margin-bottom:8px" }, "Your verdict"), row, h("div", { style: "height:8px" }), note); return box;
}
const queue = new Map(); // (one write at a time for each thing)
function keep(id) { kept.set("verdicts", verdicts); if (!db) return; const go = async () => { try { const d = db.doc(`verdicts/${slug(id)}`), v = verdicts[id]; if (v) await d.set({ id: v.id, name: v.name, kind: v.kind, v: v.v ?? "", note: v.note ?? "", at: v.at }); else await d.delete(); } catch { unsaved = true; } }; queue.set(id, (queue.get(id) ?? Promise.resolve()).then(go)); }
let unsaved = false;
async function join() {
  try { db = typeof claude === "undefined" ? null : await claude.use("db"); } catch { db = null; } if (!db) return;
  db.collection("verdicts").onSnapshot((s) => { const mine = { ...verdicts }; for (const d of s.docs) { const v = d.data(); if (typeof v?.id === "string" && byId.has(v.id) && (mine[v.id]?.at ?? 0) <= (v.at ?? 0)) mine[v.id] = { ...v, v: WORD[v.v] ? v.v : null }; } verdicts = mine; kept.set("verdicts", verdicts); if (location.hash === "#check") route(); }, () => { unsaved = true; });
}

// ── 3. the story ──
function storyView() {
  const ch = [1, 2, 3].map((i) => byId.get(`chapter:${i}`)).filter(see), folk = N.filter((n) => n.kind === "people" && see(n)), quests = N.filter((n) => n.kind === "quest" && see(n)), daily = N.filter((n) => n.kind === "daily" && see(n)), depth = new Map(), of = (q) => { if (!depth.has(q)) { depth.set(q, 0); depth.set(q, 1 + Math.max(-1, ...links(q, "in").filter((e) => e.rel === "then" && e.a.kind === "quest").map((e) => of(e.a)))); } return depth.get(q); }; quests.forEach(of);
  const alone = quests.filter((q) => !links(q, "in").some((e) => e.rel === "then" && e.a.kind === "quest") && !links(q, "out").some((e) => e.b.kind === "quest" || e.b.kind === "daily")), chained = quests.filter((q) => !alone.includes(q)).concat(daily.filter((q) => links(q, "in").some((e) => e.rel === "then"))); chained.forEach(of);
  const rows = h("div.rows.wired"), el = new Map(); for (let d = 0; d <= Math.max(0, ...chained.map((q) => depth.get(q))); d++) rows.append(h("div", {}, chained.filter((q) => depth.get(q) === d).map((q) => { const b = tile(q, links(q, "in").find((e) => e.rel === "asks")?.a.name); el.set(q, b); return b; })));
  const place = (p) => links(p, "out").find((e) => e.b.kind === "place")?.b, fact = (p, k) => p.f?.find((x) => x[0] === k)?.[1];
  main.replaceChildren(h("h2", {}, "The story, and who is in it"),
    ch.length ? h("section", {}, h("h3", {}, "The main story"), h("p.soft", {}, "Three chapters, one after another. None of it is in the game yet: it waits for the places it needs."), h("div", { style: "margin-top:12px" }, ch.map((c, i) => [h("div.chap", {}, h("button", { onclick: () => open(c), style: "width:100%" }, h("div.fh", {}, pic(c), h("div", {}, h("h2", {}, c.name.slice(3)), h("p", {}, c.d)))), links(c, "in").filter((e) => e.rel !== "then").length ? h("div", { style: "margin-top:12px" }, h("h3", {}, "What it needs first"), tiles(links(c, "in").filter((e) => e.rel !== "then").map((e) => [e.a, e.note]), 9)) : ""), i < ch.length - 1 ? h("div.tip.down") : ""]))) : "",
    h("section", {}, h("h3", {}, "Tales that follow on from one another"), h("p.soft", {}, "Each one opens the ones its arrows reach."), rows), h("section", {}, h("h3", {}, "Tales that stand alone"), tiles(alone.map((q) => [q, links(q, "in").find((e) => e.rel === "asks")?.a.name]), 12)), h("section", {}, h("h3", {}, "Jobs, new each day"), tiles(daily.map((q) => [q, links(q, "in").find((e) => e.rel === "asks")?.a.name]), 12)),
    folk.length ? h("section", {}, h("h3", {}, "The old peoples"), h("p.soft", {}, "Who is out in the wild, and how far each has come."), h("div.folk", {}, folk.map((p) => { const w = place(p), ph = photos[p.id] ?? photos[w && links(w, "out").find((e) => e.b.kind === "monster")?.b.id] ?? photos[w?.id]; return h("button", { onclick: () => open(p) }, ph && h("img.ph", { src: `photos/${ph[0]}`, alt: "", loading: "lazy" }), h("h3", {}, p.name), h("p", {}, p.d), h("dl", {}, h("dt", {}, "Their place"), h("dd", {}, w ? `${w.name}: ${STATE[w.st].toLowerCase()}` : "none yet"), fact(p, "Danger") ? [h("dt", {}, "Danger"), h("dd", {}, fact(p, "Danger"))] : "", fact(p, "To play as") ? [h("dt", {}, "To play as"), h("dd", {}, fact(p, "To play as"))] : "")); }))) : "");
  rewire = () => wire(rows, chained.flatMap((q) => links(q, "out").filter((e) => e.rel === "then" && el.has(e.b)).map((e) => ({ from: el.get(q), to: el.get(e.b), w: 3, cls: e.b.st === "live" ? "" : e.b.st })))); rewire();
}

// ── 4. looking it over ──
const GOODS = new Set(["item", "food", "seed"]);
const LISTS = [
  ["Good for nothing but selling", "You can sell these, or buy them, and that is all. Your rule is no useless items, so each needs a use or a reason.", (n) => n.st === "live" && GOODS.has(n.kind) && !out.get(n).some((e) => e.rel !== "buys" && e.st === "live" && !(e.rel === "wanted" && /^(season|feast):/.test(e.b.id)))],
  ["Left over from Fair Shores", "Still in the code, and nobody can get or use them in The Realm.", (n) => n.st === "leftover"],
  ["Only one use", "One thing is made with these, or one person wants them.", (n) => n.st === "live" && n.kind === "item" && out.get(n).filter((e) => e.rel !== "buys" && !/^season:/.test(e.b.id) && e.st === "live").length === 1],
  ["Only one thing gives them", "If that one thing is hard to find, everything made from them stops.", (n) => n.st === "live" && n.kind === "item" && new Set(inn.get(n).filter((e) => e.st === "live").map((e) => e.a.kind === "bench" ? "" : e.a.id)).size === 1 && out.get(n).filter((e) => e.rel === "into").length > 1],
  ["People with nothing to ask of you", "They are at a feast or in a tale, and never give a job or buy a thing.", (n) => n.st === "live" && n.kind === "person" && !out.get(n).some((e) => ["asks", "runs", "leads"].includes(e.rel)) && !inn.get(n).some((e) => e.rel === "wanted")],
  ["Country with little in it", "Fewer than four things grow or live here.", (n) => n.kind === "country" && out.get(n).filter((e) => e.st === "live" && e.rel === "home").length < 4],
  ["Only for looks", "Garden things that give nothing and help nothing else.", (n) => n.st === "live" && n.kind === "yard" && !out.get(n).some((e) => e.rel !== "needs")],
  ["Animals that give one thing", "Hides only, from the ones that are hardest to bring down.", (n) => n.st === "live" && n.kind === "animal" && out.get(n).filter((e) => e.rel === "gives").length === 1],
  ["Being built now", "On other branches, not merged on the day this was drawn.", (n) => n.st === "building"],
  ["Planned, not begun", "From the design document and what you decided there.", (n) => n.st === "planned"],
];
function checkView() {
  const num = (st) => N.filter((n) => n.st === st).length, mine = Object.values(verdicts).filter((v) => byId.has(v.id)), told = h("p.soft", { role: "status" });
  const text = () => ["cut", "change", "keep", ""].flatMap((k) => { const l = mine.filter((v) => (v.v ?? "") === k); return l.length ? [`${k ? WORD[k] : "Notes only"}:`, ...l.map((v) => `- ${v.name} (${v.kind})${v.note ? `: ${v.note}` : ""}`), ""] : []; }).join("\n");
  main.replaceChildren(h("h2", {}, "Look it over"), h("p.soft", {}, "What stands out when every link is counted, and what you have said so far. Open a thing to mark it Keep, Change or Cut."),
    h("div.nums", {}, Object.keys(STATE).map((s) => h("div", { class: s === "live" ? "" : s }, h("b", {}, num(s)), h("span", {}, STATE[s]))), h("div", {}, h("b", {}, G.E.length.toLocaleString("en-US")), h("span", {}, "Links between them"))),
    h("section", {}, h("h3", {}, "Your verdicts"), mine.length ? [["cut", "change", "keep", null].map((k) => { const l = mine.filter((v) => (v.v ?? null) === k); return l.length ? h("details", { open: k !== "keep" }, h("summary", {}, h("span.n", {}, l.length), h("b", {}, k ? WORD[k] : "Notes only")), h("div", {}, tiles(l.map((v) => [byId.get(v.id), v.note]), 12))) : ""; }), h("div.bar", {}, h("button.chip", { onclick: async () => { try { await navigator.clipboard.writeText(text()); told.textContent = "Copied. Paste it into the chat."; } catch { told.textContent = "Copying isn't allowed here."; } } }, "Copy my list")), told, unsaved ? h("p.soft", {}, "Some of these are only on this device. Copy the list to send them.") : ""] : h("p.soft", {}, "Nothing marked yet.")),
    h("section", {}, h("h3", {}, "What stands out"), LISTS.map(([name, why, f]) => { const l = N.filter(f); return l.length ? h("details", {}, h("summary", {}, h("span.n", {}, l.length), h("b", {}, name)), h("div", {}, h("p.soft", {}, why), tiles(l.map((n) => [n]), 12))) : ""; })),
    h("section", {}, h("h3", {}, "Where this comes from"), h("p", {}, G.made)));
}

// ── 5. the charts, on one big sheet you can move and pinch ──
const CHARTS = [
  ["all", "Everything", null], ["play", "Ways to play", (e) => e.a.kind === "mech" && e.b.kind === "mech"],
  ["making", "Making and cooking", (e) => ["into"].includes(e.rel)], ["wild", "Wild and food web", (e) => ["eats"].includes(e.rel) || (e.rel === "gives" && ["animal", "monster"].includes(e.a.kind))],
  ["plants", "Plants and their uses", (e) => (e.rel === "gives" && ["plant", "tree"].includes(e.a.kind) && e.b.name !== "Wood") || (e.rel === "into" && inn.get(e.a).some((x) => x.rel === "gives" && ["plant", "tree"].includes(x.a.kind)) && e.a.name !== "Wood")],
  ["fight", "Gear and fighting", (e) => (["into", "pays", "trains"].includes(e.rel) && (e.a.kind === "gear" || e.b.kind === "gear"))], ["up", "Ranks and upgrades", (e) => (e.rel === "then" || (["needs", "helps", "trains"].includes(e.rel) && e.a.id !== "mech:coins")) && ["rank", "upgrade", "boat", "helper"].some((k) => e.a.kind === k || e.b.kind === k)],
  ["trade", "Shops and what they take", (e) => ["buys", "sells"].includes(e.rel) && (e.a.kind === "trade" || e.b.kind === "trade") && !/^market:/.test(e.a.id)], ["norse", "The Norse world", (e) => e.a.sys === "norse" || e.b.sys === "norse" || e.a.sys === "story" || e.b.sys === "story"],
];
const BW = 108, BH = 100;
function layered(E, focus) { // (everything after what it comes from; a long row is folded)
  const nodes = [...new Set(E.flatMap((e) => [e.a, e.b]))], L = new Map(), busy = new Set(), into = new Map(nodes.map((n) => [n, []])); for (const e of E) into.get(e.b).push(e.a);
  const deep = (n) => { if (L.has(n)) return L.get(n); if (busy.has(n)) return 0; busy.add(n); let d = 0; for (const a of into.get(n)) if (!busy.has(a)) d = Math.max(d, deep(a) + 1); busy.delete(n); L.set(n, d); return d; }; nodes.forEach(deep);
  // (what is only a source sits just before its first use)
  for (const n of nodes) if (!into.get(n).length) { const o = E.filter((e) => e.a === n).map((e) => L.get(e.b)); if (o.length) L.set(n, Math.max(0, Math.min(...o) - 1)); }
  const rows = []; for (const n of nodes) (rows[L.get(n)] ??= []).push(n); const R = rows.filter((r) => r?.length), pos = new Map(), wide = Math.max(5, Math.min(14, Math.ceil(Math.sqrt(nodes.length) * 1.25)));
  for (let pass = 0; pass < 4; pass++) R.forEach((r, i) => { const other = R[i - 1 + (pass % 2) * 2]; if (!other && pass) return; const at = new Map(); R.forEach((q) => q.forEach((n, j) => at.set(n, j / Math.max(1, q.length - 1)))); const w = new Map(r.map((n) => { const l = E.filter((e) => e.a === n || e.b === n).map((e) => at.get(e.a === n ? e.b : e.a)); return [n, l.length ? l.reduce((a, b) => a + b, 0) / l.length : 1]; })); r.sort((a, b) => w.get(a) - w.get(b) || a.name.localeCompare(b.name)); });
  let y = 0; for (const r of R) { const k = Math.ceil(r.length / wide), per = Math.ceil(r.length / k); for (let i = 0; i < k; i++) { const q = r.slice(i * per, (i + 1) * per); q.forEach((n, j) => pos.set(n, [(j - (q.length - 1) / 2) * (BW + 22), y])); y += BH + 18; } y += 62; } void focus;
  return { pos, heads: [] };
}
function atlas(E) {
  const pos = new Map(), heads = [], cols = [0, 0, 0], W = 9 * (BW + 14) + 90; void E;
  for (const s of GRID) { const l = N.filter((n) => n.sys === s && see(n)); if (!l.length) continue; const c = cols.indexOf(Math.min(...cols)), x0 = c * W; let y = cols[c]; heads.push([x0 - BW / 2, y, G.systems[s][0], 46]); y += 74; const kinds = new Map(); for (const n of l) { if (!kinds.has(n.kind)) kinds.set(n.kind, []); kinds.get(n.kind).push(n); }
    for (const [k, a] of kinds) { heads.push([x0 - BW / 2, y, G.kinds[k], 20]); y += 32 + BH / 2; a.forEach((n, i) => pos.set(n, [x0 + (i % 9) * (BW + 14), y + Math.floor(i / 9) * (BH + 14)])); y += Math.ceil(a.length / 9) * (BH + 14) - BH / 2 + 12; } cols[c] = y + 110; }
  return { pos, heads };
}
function chain(n) { // (all that goes into it, back to the ground, and all that is made of it)
  const S = new Set(), up = new Set(), down = new Set(), BACK = new Set(["into", "made", "gives", "home", "time", "needs", "hunt", "then", "asks"]), stop = (x) => x.kind === "mech" || x.kind === "country" || x.kind === "place" || x.kind === "rank";
  const back = (x, d) => { if (up.has(x) || d > 7) return; up.add(x); if (x !== n && stop(x)) return; for (const e of links(x, "in")) if (BACK.has(e.rel) && !(e.a.kind === "mech" && x !== n) && !(e.rel === "home" && x !== n && x.kind !== "plant" && x.kind !== "animal" && x.kind !== "monster" && x.kind !== "rock" && x.kind !== "fish")) { S.add(e); back(e.a, d + 1); } };
  const fore = (x, d) => { if (down.has(x) || d > 6) return; down.add(x); for (const e of links(x, "out")) if (e.rel === "into" || (x === n && ["gives", "then", "pays", "hunt", "wanted", "needs", "trains", "made", "leads"].includes(e.rel))) { S.add(e); if (!stop(e.b)) fore(e.b, d + 1); } }; back(n, 0); fore(n, 0); return [...S];
}
let stage = null;
function chartView(name) {
  const of = name.startsWith("of-") ? bySlug.get(name.slice(3)) : null, def = CHARTS.find((c) => c[0] === name) ?? CHARTS[0], usable = G.E.filter((e) => shown.has(e.st) && see(e.a) && see(e.b)), E = of ? chain(of) : def[2] ? usable.filter(def[2]) : usable, all = !of && !def[2], lay = all ? atlas(E) : layered(E, of);
  if (of && !lay.pos.size) lay.pos.set(of, [0, 0]);
  document.body.classList.add("chart"); const cv = h("canvas", { role: "img", "aria-label": of ? `The whole chain of ${of.name}` : `${def[1]}, as a chart. Things lists the same in words.` }), st = h("div", { id: "stage" }, cv), under = h("div"), chips = h("div.bar.scroll.cbar", {}, of && h("button.chip.on", { onclick: () => open(of) }, `Chain of ${of.name}`), CHARTS.map(([k, t]) => h("button.chip", { "aria-pressed": !of && k === def[0], onclick: () => go(k === "all" ? "charts" : `chart-${k}`) }, t)));
  const zoom = h("div.zoom", {}, h("button", { "aria-label": "Closer", onclick: () => by(1.5) }, "+"), h("button", { "aria-label": "Further", onclick: () => by(1 / 1.5) }, "−"), h("button", { "aria-label": "Fit it all", onclick: () => fit(true) }, h("i.g", {}, G.ui.fit)));
  main.replaceChildren(st, chips, zoom, under); const on = $('.on, [aria-pressed="true"]', chips); if (on) chips.scrollLeft = on.offsetLeft - 16;
  const c = cv.getContext("2d"), css = getComputedStyle(document.documentElement), P = G.pictures; let W = 0, H = 0, top = 0, foot = 0, z = 1, X = 0, Y = 0, sel = of ?? null, frame = 0, near = new Set();
  const box = [...lay.pos.values()].reduce((b, [x, y]) => [Math.min(b[0], x - BW / 2), Math.min(b[1], y - BH / 2), Math.max(b[2], x + BW / 2), Math.max(b[3], y + BH / 2)], lay.heads.length ? [lay.heads[0][0], 0, 0, 0] : [Infinity, Infinity, -Infinity, -Infinity]), E2 = E.filter((e) => lay.pos.has(e.a) && lay.pos.has(e.b));
  const size = () => { const d = Math.min(3, devicePixelRatio || 1); W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cv.style.width = `${W}px`; cv.style.height = `${H}px`; c.setTransform(d, 0, 0, d, 0, 0); top = $("header").offsetHeight + ($("#shown").hidden ? 0 : $("#shown").offsetHeight); foot = $("#nav").offsetHeight; chips.style.top = `${top}px`; zoom.style.bottom = `${foot + 12}px`; };
  const free = () => ({ x: W / 2, y: top + 60 + (H - top - 60 - foot) / 2, w: W - 24, h: H - top - foot - 76 });
  function fit(whole) { const f = free(), k = Math.min(f.w / (box[2] - box[0]), f.h / (box[3] - box[1])); z = whole ? k : Math.max(k, all ? Math.min(.36, f.w / (9 * (BW + 14) + 30)) : .92); z = Math.min(z, 1.15); if (whole || !all) { X = f.x - z * (box[0] + box[2]) / 2; Y = z > k * 1.01 ? top + 68 - z * box[1] : f.y - z * (box[1] + box[3]) / 2; } else { X = 14 - z * box[0]; Y = top + 68 - z * box[1]; } if (sel && !whole) { const p = lay.pos.get(sel); X = f.x - z * p[0]; Y = f.y - z * p[1]; } ask(); }
  function by(k, x = W / 2, y = H / 2) { const q = Math.max(.05, Math.min(2.4, z * k)); X = x - (x - X) * (q / z); Y = y - (y - Y) * (q / z); z = q; ask(); }
  const ask = () => { if (!frame) frame = requestAnimationFrame(paint); };
  const LOOK = { live: [[], "--line"], building: [[6, 5], "--building"], planned: [[2, 5], "--planned"], leftover: [[], "--leftover"] };
  function paint() {
    frame = 0; if (!cv.isConnected) return; const v = (k) => css.getPropertyValue(k).trim(); c.save(); c.fillStyle = v("--bg"); c.fillRect(0, 0, W, H); c.translate(X, Y); c.scale(z, z); const x0 = -X / z - BW, x1 = (W - X) / z + BW, y0 = -Y / z - BH, y1 = (H - Y) / z + BH;
    const line = (e, hot) => { const a = lay.pos.get(e.a), b = lay.pos.get(e.b); if (Math.max(a[0], b[0]) < x0 || Math.min(a[0], b[0]) > x1 || Math.max(a[1], b[1]) < y0 || Math.min(a[1], b[1]) > y1) return; const flat = Math.abs(a[1] - b[1]) < 10, d = Math.sign(b[1] - a[1]) || 1, sx = a[0], sy = a[1] + d * BH / 2, ex = b[0], ey = b[1] - d * BH / 2, m = flat ? 40 : Math.max(26, Math.abs(ey - sy) * .45); c.beginPath(); c.moveTo(sx, flat ? a[1] + BH / 2 : sy); if (flat) c.bezierCurveTo(sx, sy + m, ex, b[1] + BH / 2 + m, ex, b[1] + BH / 2); else c.bezierCurveTo(sx, sy + d * m, ex, ey - d * m, ex, ey); c.setLineDash(e.st === "building" ? [7, 6] : e.st === "planned" ? [2, 6] : []); c.stroke(); if (hot || !all) { const ty = flat ? b[1] + BH / 2 : ey, dy = flat ? -1 : d; c.setLineDash([]); c.beginPath(); c.moveTo(ex - 6, ty - dy * 9); c.lineTo(ex, ty); c.lineTo(ex + 6, ty - dy * 9); c.stroke(); } };
    if (!all || !sel) { c.strokeStyle = v("--wire"); c.lineWidth = all ? 1.2 : 1.8; c.globalAlpha = all ? .13 : sel ? .22 : .62; for (const e of E2) line(e); }
    if (sel) { c.globalAlpha = 1; c.strokeStyle = v("--accent"); c.lineWidth = Math.max(2.4, 1.6 / z); for (const e of E2) if (e.a === sel || e.b === sel) line(e, true); }
    c.setLineDash([]); const names = z > .36; c.textAlign = "center"; c.textBaseline = "top";
    for (const [n, [x, y]] of lay.pos) { if (x < x0 || x > x1 || y < y0 || y > y1) continue; const [dash, col] = LOOK[n.st], me = n === sel || n === of; c.globalAlpha = sel && !me && !near.has(n) ? .28 : 1; c.fillStyle = v("--card"); c.beginPath(); c.roundRect(x - BW / 2, y - BH / 2, BW, BH, 14); c.fill(); c.setLineDash(dash); c.strokeStyle = me ? v("--accent") : v(col); c.lineWidth = me ? 4 : n.st === "live" ? 1.4 : 2.2; c.stroke(); c.setLineDash([]);
      const s = names ? 52 : 80, py = names ? y - BH / 2 + 7 : y - 40; if (n.im !== undefined && sheet.complete && sheet.naturalWidth) c.drawImage(sheet, (n.im % P.cols) * P.size, Math.floor(n.im / P.cols) * P.size, P.size, P.size, x - s / 2, py, s, s); else if (n.ic) { c.fillStyle = v("--accent"); c.font = `${s * .68}px "Realm icons"`; c.fillText(n.ic, x, py + s * .16); }
      if (names) { c.fillStyle = v("--ink"); c.font = '600 13.5px ui-rounded, "SF Pro Rounded", system-ui, sans-serif'; const w = fold(c, n); w.forEach((t, i) => c.fillText(t, x, y + (w.length > 1 ? 12 : 18) + i * 15)); } }
    c.globalAlpha = 1; c.textAlign = "left"; for (const [x, y, t, s] of lay.heads) { const px = s === 46 ? Math.max(46, 15 / z) : s; if (s * z < 9 && s !== 46) continue; c.fillStyle = v(s === 46 ? "--ink" : "--soft"); c.font = `700 ${px}px ui-rounded, "SF Pro Rounded", system-ui, sans-serif`; c.fillText(t, x, y + (s === 46 ? 46 - px : 0)); } c.restore();
  }
  function pick(n) { sel = n; near = new Set(); if (n) for (const e of E2) { if (e.a === n) near.add(e.b); if (e.b === n) near.add(e.a); } under.replaceChildren(n ? h("div.card", { style: `bottom:${foot + 10}px` }, h("div.fh", {}, pic(n), h("div", { style: "flex:1" }, h("h3", {}, n.name), h("p.soft", {}, `${G.kinds[n.kind]}, ${STATE[n.st].toLowerCase()}`)), h("button.ib", { "aria-label": "Close", onclick: () => pick(null) }, h("small", {}, "Close"))), n.d && h("p", { style: "margin-top:8px" }, n.d), h("div.bar", {}, h("button.chip.on", { onclick: () => open(n) }, "Open"), n !== of && h("button.chip", { onclick: () => go(`chart-of-${slug(n.id)}`) }, "Its whole chain"))) : ""); zoom.style.display = n ? "none" : ""; ask(); }
  // (one finger moves the sheet, two pinch it, a tap picks a thing)
  const at = new Map(); let moved = 0, gap = 0;
  cv.addEventListener("pointerdown", (e) => { cv.setPointerCapture(e.pointerId); at.set(e.pointerId, [e.clientX, e.clientY]); if (at.size === 1) moved = 0; gap = 0; });
  cv.addEventListener("pointermove", (e) => { const o = at.get(e.pointerId); if (!o) return; if (at.size === 1) { X += e.clientX - o[0]; Y += e.clientY - o[1]; } moved += Math.hypot(e.clientX - o[0], e.clientY - o[1]); at.set(e.pointerId, [e.clientX, e.clientY]); if (at.size === 2) { const [a, b] = [...at.values()], g = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) by(g / gap, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); gap = g; moved = 99; } ask(); });
  const up = (e) => { if (at.delete(e.pointerId) && e.type === "pointerup" && moved < 8 && !at.size) { const x = (e.clientX - X) / z, y = (e.clientY - Y) / z; let hit = null; for (const [n, p] of lay.pos) if (Math.abs(p[0] - x) < BW / 2 && Math.abs(p[1] - y) < BH / 2) hit = n; pick(hit); } gap = 0; }; cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
  cv.addEventListener("wheel", (e) => { e.preventDefault(); if (e.ctrlKey || !e.shiftKey) by(Math.exp(-e.deltaY * .0016), e.clientX, e.clientY); }, { passive: false });
  stage = () => { size(); ask(); }; size(); fit(false); if (of) { near = new Set(E2.filter((e) => e.a === of || e.b === of).flatMap((e) => [e.a, e.b])); sel = null; } if (!sheet.complete) sheet.addEventListener("load", ask, { once: true }); document.fonts?.load('30px "Realm icons"').then(ask, () => {});
}
const folds = new Map();
function fold(c, n) { if (folds.has(n)) return folds.get(n); const o = [""]; for (const w of n.name.split(" ")) { const t = o[o.length - 1] ? `${o[o.length - 1]} ${w}` : w; if (c.measureText(t).width < BW - 8 || !o[o.length - 1]) o[o.length - 1] = t; else o.push(w); } if (o.length > 2) { o.length = 2; o[1] += "…"; } folds.set(n, o); return o; }

// ── getting about ──
let visited = 0;
const go = (k) => { if (location.hash === `#${k}`) route(); else { visited++; location.hash = k; } }, open = (n) => go(slug(n.id));
const TABS = [["flow", "Flow", "signpost"], ["charts", "Charts", "map"], ["things", "Things", "pack"], ["story", "Story", "scroll"], ["check", "Check", "clip"]], scrolls = new Map(); let here = "";
function route() {
  scrolls.set(here, scrollY); const k = decodeURIComponent(location.hash.slice(1)) || "flow", back = here !== k && scrolls.has(k) ? scrolls.get(k) : 0; here = k; rewire = stage = null; document.body.classList.remove("chart"); let tab = "things";
  if (k === "flow") { tab = "flow"; flowView(); } else if (k === "charts" || k.startsWith("chart-")) { tab = "charts"; } else if (k === "story") { tab = k; storyView(); } else if (k === "check") { tab = k; checkView(); } else if (k === "things" || (k.startsWith("things-") && G.systems[k.slice(7)])) thingsView(k.slice(7) || null); else { const n = bySlug.get(k); if (n) thingView(n); else { tab = "flow"; flowView(); } }
  $("#nav").replaceChildren(...TABS.map(([id, name, ic]) => h("a", { href: `#${id}`, "aria-current": tab === id ? "page" : undefined, onclick: () => { visited++; } }, h("i.g", { "aria-hidden": "true" }, G.ui[ic]), name))); if (tab === "charts") chartView(k === "charts" ? "all" : k.slice(6)); scrollTo(0, k === "flow" || k === "story" || k === "check" || k.startsWith("things") ? back : 0);
}
function search() {
  const box = $("#find"), q = $("#q"), hits = $("#hits"), shut = () => { box.hidden = true; $("#sbtn").focus(); };
  const run = () => { const w = q.value.trim().toLowerCase(); hits.replaceChildren(); if (!w) { hits.append(h("p.soft", {}, `Search all ${N.length} things by name, or by what they do.`)); return; } const l = N.map((n) => { const m = n.name.toLowerCase(), i = m.indexOf(w); return [n, i === 0 ? 0 : i > 0 ? (m[i - 1] === " " ? 1 : 2) : G.kinds[n.kind].toLowerCase().includes(w) ? 3 : (n.d ?? "").toLowerCase().includes(w) ? 4 : 9]; }).filter((x) => x[1] < 9).sort((a, b) => a[1] - b[1] || a[0].name.length - b[0].name.length).slice(0, 60); hits.append(...(l.length ? l.map(([n]) => h("button.hit", { onclick: () => { box.hidden = true; if (!see(n)) { shown.add(n.st); kept.set("shown", [...shown]); chips(); } open(n); } }, small(n, 44), h("span", {}, n.name, h("small", {}, `${G.kinds[n.kind]} · ${STATE[n.st]}`)))) : [h("p", {}, "Nothing by that name. Try a shorter word.")])); };
  $("#sbtn").addEventListener("click", () => { box.hidden = false; q.value = ""; run(); q.focus(); }); $("#fx").addEventListener("click", shut); q.addEventListener("input", run); $("#find form").addEventListener("submit", (e) => { e.preventDefault(); $(".hit", hits)?.click(); }); box.addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
}
function chips() { $("#states").replaceChildren(...Object.entries(STATE).map(([k, t]) => h("button.chip", { "aria-pressed": shown.has(k), onclick: () => { if (shown.has(k) && shown.size > 1) shown.delete(k); else shown.add(k); kept.set("shown", [...shown]); chips(); route(); } }, `${t} (${N.filter((n) => n.st === k).length})`))); }

async function start() {
  try {
    const [g, p] = await Promise.all(["graph.json", "photos.json"].map((f) => fetch(f).then((r) => { if (!r.ok) throw new Error(f); return r.json(); }))); G = g; photos = p;
  } catch { main.replaceChildren(h("p", {}, "The blueprint didn't load."), h("div.bar", {}, h("button.chip.on", { onclick: start }, "Try again"))); return; }
  N = G.nodes; byId = new Map(N.map((n) => [n.id, n])); bySlug = new Map(N.map((n) => [slug(n.id), n])); inn = new Map(N.map((n) => [n, []])); out = new Map(N.map((n) => [n, []]));
  G.E = G.links.map(([a, b, rel, note, st]) => { const A = N[a], B = N[b], e = { a: A, b: B, rel, note, st: st || "live" }; out.get(A).push(e); inn.get(B).push(e); return e; });
  sheet = new Image(); sheet.src = "pictures.webp"; chips(); search(); $("#fbtn").addEventListener("click", () => { const s = $("#shown"); s.hidden = !s.hidden; $("#fbtn").setAttribute("aria-expanded", !s.hidden); stage?.(); });
  addEventListener("hashchange", route); let t = 0; addEventListener("resize", () => { clearTimeout(t); t = setTimeout(() => { rewire?.(); stage?.(); }, 120); }); route(); document.fonts?.ready.then(() => rewire?.()); void join();
}
void start();
