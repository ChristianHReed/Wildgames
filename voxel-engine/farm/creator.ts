/**
 * The character creator: the first thing a new player sees. Name your islander, then go along the tabs: body type and height, whole
 * outfits, hair, facial hair, face, each piece of clothing, hats, extras. Every option is a small picture of your own
 * islander wearing it, and every option fits every body. It opens again from the ☰ menu (🧑 My character).
 *
 * The character turns on a little stage of its own (a small WebGL2 canvas with a soft sun), posed by the same
 * Character code as in the world, so what you see is what you get. Drag it to turn it; the camera moves in on the head
 * for the tabs about the head. The pictures are drawn by the same painter on one hidden canvas, a few each frame.
 */
import { TOON } from "./style";
import { setting } from "../game/setting";
import { Character } from "./character";
import { SOFT_GLSL } from "./soft";
import {
  OUTFITS, SKINS, HAIR_COLOURS, HAIRS, HAIR_ORDER, BEARDS, BEARD_ORDER, EYES, BROWS, FACES, FACE_ORDER, faceOf, NOSES, LIPS, HATS, TOPS, LEGS, SHOES, NECKS, GLASSES, EARRINGS, DYES, DEFAULT_LOOK,
  BUILDS, BUILD_ORDER, HEIGHTS, heightOf, HEAD_UP, HEAD_FWD, headUpOf, headFwdOf, randomLook, savedLook, saveLook, describe, withBody, wearOf, kitOf, hasGarment, type Garment, type IsleOf, type Look, type RGB, type Sex, type Age,
} from "./looks";

const CSS = `
#cc{position:fixed;inset:0;z-index:10000;display:flex;font:15px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#3b2f25;
  background:linear-gradient(180deg,#bfe3ef 0%,#e7f2df 55%,#f6ead2 100%);touch-action:none;user-select:none;-webkit-user-select:none}
#cc .stage{position:relative;flex:1 1 55%;min-width:0}
#cc canvas{position:absolute;inset:0;width:100%;height:100%;touch-action:none;cursor:grab}
#cc .views{position:absolute;right:14px;bottom:18px;display:flex;flex-direction:column;gap:6px}
#cc .views button,#cc .turn{border:0;border-radius:99px;padding:7px 14px;background:#fffaf0cc;color:#3b2f25;font:inherit;font-weight:600;box-shadow:0 2px 6px #0002}
#cc .views button.on{background:#e8763e;color:#fff}
#cc .badge{position:absolute;left:18px;top:calc(16px + env(safe-area-inset-top,0px));background:#fffaf0d9;border-radius:14px;padding:8px 14px;box-shadow:0 2px 8px #0002}
#cc .badge b{display:block;font-size:20px}
#cc .badge small{opacity:.75}
#cc .panel{flex:0 0 min(470px,50%);min-width:0;display:flex;flex-direction:column;background:#fffaf2;box-shadow:-4px 0 18px #0002}
#cc .tabs{flex:none;display:flex;gap:6px;overflow-x:auto;padding:12px 14px 8px;touch-action:pan-x;scrollbar-width:none;-webkit-overflow-scrolling:touch}
#cc .tabs::-webkit-scrollbar{display:none}
#cc .tabs button{flex:none;border:0;border-radius:99px;padding:9px 13px;min-height:40px;background:#f0e4d2;color:#6b5440;font:inherit;font-weight:600;white-space:nowrap}
#cc .tabs button.on{background:#e8763e;color:#fff}
#cc .opts{flex:1 1 0;min-height:0;overflow-y:auto;padding:4px 16px 16px;touch-action:pan-y;-webkit-overflow-scrolling:touch}
#cc .grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(78px,1fr));gap:8px}
#cc .grid.five{grid-template-columns:repeat(5,minmax(0,1fr));gap:6px}
#cc .grid.five .tile span{min-height:1.4em}
#cc .tile{border:2px solid #eadcc8;background:#fff;border-radius:14px;padding:3px 2px 6px;font:inherit;font-size:12px;line-height:1.15;font-weight:600;color:#3b2f25;display:flex;flex-direction:column;align-items:center;min-width:0}
#cc .tile canvas{position:static;width:100%;height:auto;aspect-ratio:1;cursor:pointer;touch-action:pan-y;border-radius:11px;background:linear-gradient(#e4f1f2,#f3efdf)}
#cc .tile span{margin-top:4px;min-height:2.3em;display:flex;align-items:center;text-align:center}
#cc .tile.on{border-color:#e8763e;background:#fff3ea}
#cc h1{margin:4px 0 2px;font-size:20px}
#cc .sub{margin:0 0 14px;opacity:.75}
#cc .sec{margin:12px 0 4px;font-weight:700;font-size:13px;letter-spacing:.04em;text-transform:uppercase;color:#8a6a4e}
#cc input[type=text]{width:100%;box-sizing:border-box;font:inherit;font-size:17px;padding:10px 12px;border:2px solid #e3d3bd;border-radius:12px;background:#fff;color:#3b2f25;user-select:text;-webkit-user-select:text}
#cc input[type=text]:focus{outline:none;border-color:#e8763e}
#cc .row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#cc .seg{display:flex;background:#f0e4d2;border-radius:12px;padding:3px;flex:1}
#cc .seg button{flex:1;border:0;background:none;border-radius:9px;padding:8px 6px;font:inherit;font-weight:600;color:#6b5440}
#cc .seg button.on{background:#fff;color:#3b2f25;box-shadow:0 1px 4px #0002}
#cc .sw{display:flex;gap:9px;padding:3px;flex-wrap:wrap}
#cc .sw.long{flex-wrap:nowrap;overflow-x:auto;margin:0 -16px;padding:4px 19px 6px;touch-action:pan-x;scrollbar-width:none;-webkit-overflow-scrolling:touch}
#cc .sw.long::-webkit-scrollbar{display:none}
#cc .sw button{flex:none}
#cc .tile.locked canvas{opacity:.45}
#cc .note{margin:6px 0 0;font-size:13px;opacity:.75}
#cc .sw button{width:36px;height:36px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1px #d8c6ae;padding:0}
#cc .sw button.on{box-shadow:0 0 0 3px #e8763e}
#cc .tog{border:2px solid #eadcc8;background:#fff;border-radius:12px;padding:7px 12px;font:inherit;font-weight:600;color:#6b5440}
#cc .tog.on{border-color:#e8763e;background:#fff3ea;color:#3b2f25}
#cc .tall{display:flex;align-items:center;gap:10px;font-weight:600;color:#6b5440}
#cc .tall input{flex:1;min-width:0;height:40px;margin:0;color-scheme:light;accent-color:#e8763e;touch-action:none}
#cc .tall output{flex:none;min-width:104px;text-align:right;color:#3b2f25;font-variant-numeric:tabular-nums}
#cc .foot{flex:none;padding:10px 16px calc(12px + env(safe-area-inset-bottom,0px));background:#fffaf2;box-shadow:0 -4px 12px #0000000f;display:flex;gap:8px}
#cc .own{background:conic-gradient(#e9e0d0 25%,#fff 0 50%,#e9e0d0 0 75%,#fff 0) 0 0/12px 12px!important}
#cc .dice{border:0;border-radius:14px;padding:12px 14px;background:#f0e4d2;font:inherit;font-weight:700;color:#6b5440}
#cc .go{flex:1;border:0;border-radius:14px;padding:12px;background:#e8763e;color:#fff;font:inherit;font-size:17px;font-weight:700;box-shadow:0 3px 0 #b9572a}
#cc .x{position:absolute;right:16px;top:calc(14px + env(safe-area-inset-top,0px));border:0;border-radius:50%;width:38px;height:38px;background:#fffaf0d9;font-size:18px;box-shadow:0 2px 6px #0002}
@media (max-aspect-ratio:1/1){
  #cc{flex-direction:column}
  #cc .stage{flex:0 0 38%}
  #cc .panel{flex:1 1 auto;box-shadow:0 -4px 18px #0002;border-radius:20px 20px 0 0}
  #cc .badge{padding:6px 11px;left:12px}
  #cc .badge b{font-size:16px}
  #cc .badge small{font-size:12px}
  #cc .views{bottom:10px}
}`;

const rgbCss = (c: RGB) => `rgb(${c.map((v) => Math.round(v * 255)).join(",")})`;
const same = (a: RGB | undefined, b: RGB) => !!a && a.every((v, i) => Math.abs(v - b[i]!) < 0.004);

// ───────────────────────── the tabs ─────────────────────────
/** where a tile's picture is taken from: the height it looks at, how far away, and from how far round */
type Shot = { y: number; d: number; yaw: number };
const HEAD: Shot = { y: 1.65, d: 1.15, yaw: 0.45 }, FACE: Shot = { y: 1.64, d: 0.82, yaw: 0.2 }, SIDE: Shot = { y: 1.605, d: 1.2, yaw: 0.75 }, FULL: Shot = { y: 0.9, d: 4, yaw: 0.35 }, CHEST: Shot = { y: 1.24, d: 1.75, yaw: 0.35 }, LEGS_AT: Shot = { y: 0.6, d: 2.3, yaw: 0.35 }, FEET: Shot = { y: 0.13, d: 1.15, yaw: 0.8 };
type Tile = { name: string; on: (L: Look) => boolean; to: Partial<Look>; /** the island's own pieces it needs (looks.ts SPECIALS), and which island sells them */ needs?: Garment[]; isle?: IsleOf };
const SOLD: Record<IsleOf, string> = setting.lake ? { porto: "the market", skerry: "the market", highfield: "the market", vinara: "the market" } : { porto: "Carthage town", skerry: "Gull Skerry", highfield: "Highfield", vinara: "Vinara" };
/** one measurement on a slider, in whole steps between two named ends; `face`: look at the face while it moves */
type Slider = { ends: [string, string]; min: number; max: number; at: (L: Look) => number; to: (v: number) => Partial<Look>; say: (v: number) => string; face?: boolean };
type Group =
  | { title: string; tiles: Tile[]; shot: Shot; /** pictured with no beard, which would hide the jaw */ plain?: boolean }
  | { title: string; slider: Slider }
  | { title: string; colours: { name: string; rgb: RGB | null }[]; on: (L: Look, i: number) => boolean; pick: (i: number) => Partial<Look> };
type Tab = { id: string; label: string; view: "body" | "face"; /** the hat is off while choosing here (it would hide the hair) */ bare?: boolean; groups: Group[] };
const list = (k: "build" | "hair" | "beard" | "brows" | "nose" | "lips" | "glasses" | "earrings", names: string[], order = names.map((_, i) => i)): Tile[] => order.map((i) => ({ name: names[i]!, on: (L) => (L[k] ?? 0) === i, to: { [k]: i } }));
/** dyes for one piece: its own colour first */
const dyes = (k: "top" | "legs" | "shoeRgb" | "hatRgb" | "neckRgb"): Group => ({ title: "Colour", colours: [{ name: "Its own colour", rgb: null }, ...DYES], on: (L, i) => (i ? same(L[k], DYES[i - 1]!.rgb) : !L[k]), pick: (i) => ({ [k]: i ? DYES[i - 1]!.rgb : undefined }) });
const hairColour: Group = { title: "Hair colour", colours: HAIR_COLOURS, on: (L, i) => L.hairColour === i, pick: (i) => ({ hairColour: i }) };
const beardColour: Group = { title: "Facial hair colour", colours: [{ name: "Same as the hair", rgb: null }, ...HAIR_COLOURS], on: (L, i) => (i ? L.beardColour === i - 1 : L.beardColour === undefined), pick: (i) => ({ beardColour: i ? i - 1 : undefined }) };
/** light to dark */
const skinOrder = SKINS.map((_, i) => i).sort((a, b) => SKINS[b]!.rgb.reduce((x, y) => x + y) - SKINS[a]!.rgb.reduce((x, y) => x + y));
/** a whole outfit replaces every piece worn before */
const outfit = (i: number): Partial<Look> => ({ kit: i, hat: OUTFITS[i]!.hat !== "none", topKind: undefined, top: undefined, legKind: undefined, legs: undefined, shoe: undefined, shoeRgb: undefined, hatKind: undefined, hatRgb: undefined, neck: undefined, neckRgb: undefined });
/** a height as people say it: feet and inches, and centimetres */
const sayHeight = (h: number) => { const cm = Math.round(h * HEIGHTS.cm), inch = Math.round(cm / 2.54); return `${Math.floor(inch / 12)}′${inch % 12}″ · ${cm} cm`; };
/** how far from the usual place, in cm */
const sayShift = (v: number) => (v ? `${v > 0 ? "+" : "−"}${Math.abs(v)} cm` : "Usual");
const ownPieces = (L: Look) => !!(L.topKind || L.legKind || L.shoe || L.top || L.legs);
const TABS: Tab[] = [
  { id: "body", label: "🙂 You", view: "body", groups: [{ title: "Body type", shot: FULL, tiles: list("build", BUILDS.map((b) => b.name), BUILD_ORDER) }, { title: "Height", slider: { ends: ["Short", "Tall"], min: HEIGHTS.min * 100, max: HEIGHTS.max * 100, at: (L) => heightOf(L) * 100, to: (v) => ({ height: v / 100 }), say: (v) => sayHeight(v / 100) } },
    { title: "Neck length", slider: { ends: ["Short", "Long"], ...HEAD_UP, at: headUpOf, to: (v) => ({ headUp: v }), say: sayShift, face: true } },
    { title: "Head position", slider: { ends: ["Back", "Forward"], ...HEAD_FWD, at: headFwdOf, to: (v) => ({ headFwd: v }), say: sayShift, face: true } }, { title: "Skin", colours: skinOrder.map((i) => SKINS[i]!), on: (L, i) => L.skin === skinOrder[i], pick: (i) => ({ skin: skinOrder[i]! }) }] },
  { id: "outfit", label: "🧺 Outfits", view: "body", groups: [{ title: "Whole outfits", shot: FULL, tiles: OUTFITS.map((o, i) => ({ name: o.name, on: (L) => kitOf(L) === i && !ownPieces(L), to: outfit(i), isle: o.isle, needs: o.isle ? [o.hat, o.top, o.legs] : undefined })) }] },
  { id: "hair", label: "💇 Hair", view: "face", bare: true, groups: [hairColour, { title: "Style", shot: HEAD, tiles: list("hair", HAIRS, HAIR_ORDER) }] },
  { id: "beard", label: "🧔 Facial hair", view: "face", groups: [{ title: "Style", shot: { ...FACE, y: 1.61, d: 0.97 }, tiles: list("beard", BEARDS, BEARD_ORDER) }, beardColour] },
  { id: "face", label: "👁️ Face", view: "face", groups: [
    { title: "Face shape", shot: { ...FACE, d: 0.95, yaw: 0.3 }, plain: true, tiles: FACE_ORDER.map((i) => ({ name: FACES[i]!, on: (L) => faceOf(L) === i, to: { face: i } })) },
    { title: "Eyes", colours: EYES, on: (L, i) => L.eyes === i, pick: (i) => ({ eyes: i }) },
    { title: "Lashes and cheeks", shot: FACE, tiles: [
      { name: "Lashes", on: (L) => L.lashes ?? L.sex === "f", to: { lashes: true } }, { name: "No lashes", on: (L) => !(L.lashes ?? L.sex === "f"), to: { lashes: false } },
      { name: "Rosy", on: (L) => L.blush, to: { blush: true } }, { name: "Not rosy", on: (L) => !L.blush, to: { blush: false } }] },
    { title: "Brows", shot: FACE, tiles: list("brows", BROWS, [4, 0, 1, 2, 3]) }, { title: "Nose", shot: { ...FACE, yaw: 0.75 }, tiles: list("nose", NOSES) }, { title: "Lips", shot: FACE, tiles: list("lips", LIPS.map((l) => l.name)) }] },
  { id: "hat", label: "👒 Hats", view: "face", groups: [dyes("hatRgb"), { title: "Hat", shot: { y: 1.65, d: 1.5, yaw: 0.45 }, tiles: HATS.map((h) => ({ name: h.name, on: (L) => wearOf(L).hat === h.kind, to: h.kind === "none" ? { hat: false } : { hat: true, hatKind: h.kind, hatRgb: undefined }, isle: h.isle, needs: [h.kind] })) }] },
  { id: "top", label: "👕 Tops", view: "body", groups: [dyes("top"), { title: "Top", shot: CHEST, tiles: TOPS.map((t) => ({ name: t.name, on: (L) => wearOf(L).top.kind === t.kind, to: { topKind: t.kind, top: undefined }, isle: t.isle, needs: [t.kind] })) }] },
  { id: "legs", label: "👖 Bottoms", view: "body", groups: [dyes("legs"), { title: "Trousers and skirts", shot: LEGS_AT, tiles: LEGS.map((t) => ({ name: t.name, on: (L) => wearOf(L).legs.kind === t.kind, to: { legKind: t.kind, legs: undefined }, isle: t.isle, needs: [t.kind] })) }] },
  { id: "shoes", label: "🥾 Shoes", view: "body", groups: [dyes("shoeRgb"), { title: "Shoes", shot: FEET, tiles: SHOES.map((t) => ({ name: t.name, on: (L) => wearOf(L).shoes.kind === t.kind, to: { shoe: t.kind, shoeRgb: undefined } })) }] },
  { id: "extras", label: "👓 Extras", view: "face", groups: [
    { title: "Glasses", shot: FACE, tiles: list("glasses", GLASSES) }, { title: "Earrings", shot: SIDE, tiles: list("earrings", EARRINGS) },
    { title: "Round the neck", shot: { ...CHEST, y: 1.41, d: 1.3 }, tiles: NECKS.map((t) => ({ name: t.name, on: (L) => wearOf(L).neck === t.kind, to: { neck: t.kind, neckRgb: undefined } })) }, { ...dyes("neckRgb"), title: "Neckwear colour" }] },
];

/** open the creator; resolves with the saved look (first: there is no way out but saving) */
export function openCreator(o: { first: boolean } = { first: false }): Promise<Look> {
  document.getElementById("cc")?.remove();
  if (!document.getElementById("cc-css")) { const st = document.createElement("style"); st.id = "cc-css"; st.textContent = CSS; document.head.appendChild(st); }
  let L: Look = { ...(savedLook() ?? DEFAULT_LOOK) }, tab = TABS[0]!, view: "body" | "face" = "body";
  const root = document.createElement("div"); root.id = "cc";
  root.innerHTML = `<div class="stage"><canvas></canvas><div class="badge"><b></b><small></small></div>
    <div class="views"><button data-v="body" class="on">Body</button><button data-v="face">Face</button></div>${o.first ? "" : `<button class="x" aria-label="Close">✕</button>`}</div>
    <div class="panel"><div class="tabs" role="tablist">${TABS.map((t) => `<button role="tab" data-t="${t.id}">${t.label}</button>`).join("")}</div><div class="opts"></div>
    <div class="foot"><button class="dice" title="Surprise me" aria-label="Surprise me">🎲</button><button class="go">${o.first ? setting.words("Save & set sail ⛵") : "Save"}</button></div></div>`;
  // keep the world (when it runs behind) from seeing these keys, taps and drags
  for (const e of ["keydown", "keyup", "pointerdown", "pointermove", "pointerup", "wheel", "touchstart", "contextmenu"]) root.addEventListener(e, (ev) => ev.stopPropagation());
  document.body.appendChild(root);
  const $ = <T extends HTMLElement>(q: string) => root.querySelector(q) as T;
  const opts = $(".opts"), stage = makeStage($<HTMLCanvasElement>(".stage canvas")), pics = makePictures();
  const setView = (v: "body" | "face") => { view = v; root.querySelectorAll<HTMLElement>(".views button").forEach((x) => x.classList.toggle("on", x.dataset.v === v)); };
  root.querySelectorAll<HTMLElement>(".views button").forEach((b) => b.addEventListener("click", () => setView(b.dataset.v as "body" | "face")));
  stage.view = () => view;
  const badge = () => { $(".badge b").textContent = L.name.trim() || setting.words("Your islander"); $(".badge small").textContent = describe(L); };

  return new Promise<Look>((done) => {
    const finish = (save: boolean) => {
      if (save) saveLook({ ...L, name: L.name.trim() });
      stage.stop(); pics.stop(); root.remove();
      done(save ? { ...L } : savedLook() ?? DEFAULT_LOOK);
    };
    root.querySelector(".x")?.addEventListener("click", () => finish(false));

    const shown = (l: Look): Look => (tab.bare ? { ...l, hat: false } : l);
    /** what is on now: rings round the chosen tiles and colours, fresh pictures, the stage and the name plate */
    let marks: (() => void)[] = [];
    const sync = () => { for (const f of marks) f(); stage.wear(shown(L)); badge(); };
    const choose = (c: Partial<Look>) => { L = { ...L, ...c }; sync(); };
    const render = () => {
      marks = []; pics.clear(); opts.innerHTML = ""; opts.scrollTop = 0;
      root.querySelectorAll<HTMLElement>(".tabs button").forEach((b) => { const on = b.dataset.t === tab.id; b.classList.toggle("on", on); b.setAttribute("aria-selected", String(on)); if (on) { const row = $(".tabs"); row.scrollLeft = b.offsetLeft - row.offsetLeft - (row.clientWidth - b.offsetWidth) / 2; } });
      if (tab.id === "body") {
        const d = document.createElement("div");
        d.innerHTML = `<h1>${setting.words(o.first ? "Make your islander" : "Your islander")}</h1><p class="sub">${o.first ? "Who's moving to " + setting.title.replace(/^The /, "the ") + "? You can change this later from the ☰ menu." : "Change anything, then save."}</p>
          <div class="sec">Name</div><input type="text" maxlength="18" placeholder="Your name" autocomplete="off" enterkeyhint="done">
          <div class="sec">Body</div><div class="row"><div class="seg" data-k="sex"><button data-v="m">Man</button><button data-v="f">Woman</button></div><div class="seg" data-k="age"><button data-v="young">Young</button><button data-v="old">Old</button></div></div>`;
        const name = d.querySelector("input") as HTMLInputElement; name.value = L.name;
        name.addEventListener("input", () => { L.name = name.value; badge(); });
        name.addEventListener("keydown", (e) => { if (e.key === "Enter") name.blur(); });
        d.querySelectorAll<HTMLElement>(".seg").forEach((s) => s.querySelectorAll<HTMLButtonElement>("button").forEach((b) => {
          const k = s.dataset.k as "sex" | "age", v = b.dataset.v!;
          b.addEventListener("click", () => { L = withBody(k === "sex" ? (v as Sex) : L.sex, k === "age" ? (v as Age) : L.age, L); sync(); });
          marks.push(() => b.classList.toggle("on", L[k] === v));
        }));
        opts.appendChild(d);
      }
      for (const g of tab.groups) {
        const h = document.createElement("div"); h.className = "sec"; h.textContent = g.title; opts.appendChild(h);
        if ("slider" in g) {
          const S = g.slider, b = document.createElement("div"); b.className = "tall";
          b.innerHTML = `<span>${S.ends[0]}</span><input type="range" min="${S.min}" max="${S.max}" step="1" aria-label="${g.title}"><span>${S.ends[1]}</span><output></output>`;
          const at = b.querySelector("input")!, says = b.querySelector("output")!;
          at.addEventListener("input", () => { if (S.face && view !== "face") setView("face"); choose(S.to(Number(at.value))); });
          marks.push(() => { const v = Math.round(S.at(L)); at.value = String(v); says.textContent = S.say(v); at.setAttribute("aria-valuetext", says.textContent); });
          opts.appendChild(b); continue;
        }
        const box = document.createElement("div"); box.className = "tiles" in g ? (g.title === "Body type" ? "grid five" : "grid") : g.colours.length > 10 ? "sw long" : "sw"; opts.appendChild(box);
        if ("tiles" in g) for (const t of g.tiles) {
          const b = document.createElement("button"), c = document.createElement("canvas"), n = document.createElement("span"); b.className = "tile"; c.width = c.height = PIC; n.textContent = t.name; b.append(c, n); box.appendChild(b);
          const locked = !!t.isle && !(t.needs ?? []).every(hasGarment);
          if (locked) { b.classList.add("locked"); n.textContent = setting.lake || SOLD[t.isle!]!.startsWith(t.name) ? `🔒 ${t.name}` : `${t.name} · 🔒 ${SOLD[t.isle!]}`; }
          b.addEventListener("click", () => {
            if (!locked) { choose(t.to); return; }
            const p = opts.querySelector<HTMLElement>(".sold") ?? opts.insertBefore(Object.assign(document.createElement("p"), { className: "note sold" }), opts.firstChild);
            p.textContent = t.needs!.length > 1 ? `🔒 ${t.name}'s hat, top and bottoms are sold only at ${setting.lake ? "" : "the market in "}${SOLD[t.isle!]}.` : `🔒 The ${t.name.toLowerCase()} is sold only at ${setting.lake ? "" : "the market in "}${SOLD[t.isle!]}.`; opts.scrollTop = 0;
          });
          marks.push(() => { const on = t.on(L); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); pics.want(c, shown({ ...L, ...t.to, height: 1, headUp: 0, ...(g.plain ? { beard: 0 } : {}) }), g.shot); });
        } else g.colours.forEach((c, i) => {
          const b = document.createElement("button"); b.title = c.name; b.setAttribute("aria-label", c.name); if (c.rgb) b.style.background = rgbCss(c.rgb); else b.className = "own"; box.appendChild(b);
          b.addEventListener("click", () => choose(g.pick(i)));
          marks.push(() => { const on = g.on(L, i); b.classList.toggle("on", on); b.setAttribute("aria-pressed", String(on)); });
        });
      }
      if (tab.bare && L.hat) { const n = document.createElement("p"); n.className = "note"; n.textContent = "Your hat is off while you pick your hair."; opts.prepend(n); }
      sync();
    };
    const go = (id: string) => { tab = TABS.find((t) => t.id === id) ?? TABS[0]!; setView(tab.view); render(); };
    root.querySelectorAll<HTMLElement>(".tabs button").forEach((b) => b.addEventListener("click", () => go(b.dataset.t!)));
    $(".dice").addEventListener("click", () => { L = { ...randomLook(Math.random), name: L.name }; sync(); });
    $(".go").addEventListener("click", () => { if (L.name.trim()) finish(true); else { go("body"); const n = opts.querySelector("input")!; n.placeholder = setting.words("Name your islander first"); n.focus(); } });
    Object.assign(window, { __creator: { stage, set: (l: Partial<Look>) => choose(l), view: setView, tab: go, idle: () => pics.idle(), look: () => L } });
    render();
  });
}

// ───────────────────────── drawing ─────────────────────────
const VS = `#version 300 es
layout(location=0) in vec3 aP; layout(location=1) in vec4 aC;
uniform mat4 uVP; uniform vec3 uEye; uniform vec3 uInk; out vec3 vW; out vec3 vC; out vec4 vN;
${SOFT_GLSL}
void main(){ vW = aP; vC = aC.rgb; vec3 n; vN.w = softNormal(aC.a - 40.0, n) ? 1.0 : 0.0; vN.xyz = n; gl_Position = uVP * vec4(aP, 1.0);
  if (uInk.z <= 0.0) return; // (the drawn line round a painted-film person: as farm/viewer.ts draws it)
  if (vN.w < 0.5) { gl_Position = vec4(0.0, 0.0, -2.0, 1.0); return; }
  vec3 back = aP + normalize(aP - uEye) * 0.025; vec4 at = uVP * vec4(back, 1.0), to = uVP * vec4(back + n * 0.02, 1.0);
  vec2 d = (to.xy / to.w - at.xy / at.w) * uInk.xy; d = length(d) > 1e-4 ? normalize(d) : vec2(0.0);
  at.xy += d * clamp(0.0042 * uInk.z / at.w, 0.55, 3.0) * 2.0 / uInk.xy * at.w; gl_Position = at; }`;
const FS = `#version 300 es
precision highp float; in vec3 vW; in vec3 vC; in vec4 vN; out vec4 o;
uniform vec3 uEye; uniform vec3 uInk;
void main(){
  if (uInk.z > 0.0) { o = vec4(vC * vec3(0.46, 0.36, 0.34), 1.0); return; }
  vec3 n = normalize(cross(dFdx(vW), dFdy(vW)));
  vec3 L = normalize(vec3(-0.5, 0.75, 0.65)), V = normalize(uEye - vW);
  if (dot(n, V) < 0.0) n = -n;
  if (vN.w > 0.5) n = normalize(vN.xyz);
  float d = dot(n, L), wrap = clamp((d + 0.35) / 1.35, 0.0, 1.0);
#ifdef TOON
  // (painted as the game paints people, farm/viewer.ts: a soft step from a cool shade into warm light, a gentle
  // rounding toward the lamp, a warm seam between the two and a bright edge)
  float cel = smoothstep(-0.06, 0.15, d);
  vec3 shade = mix(vec3(0.74, 0.68, 0.8), vec3(1.01, 0.98, 0.93), cel) + vec3(0.08, 0.065, 0.04) * smoothstep(0.25, 0.95, d);
  shade += vec3(0.1, 0.015, -0.02) * smoothstep(-0.16, 0.03, d) * (1.0 - smoothstep(0.03, 0.32, d));
  float edge = smoothstep(0.5, 0.85, 1.0 - max(dot(n, V), 0.0)) * (1.0 - 0.6 * abs(n.y));
  vec3 c = vC * shade + edge * mix(vec3(0.05, 0.08, 0.14), vec3(0.2, 0.16, 0.09), smoothstep(-0.3, 0.35, d)) * (0.4 + 0.6 * vC);
#else
  vec3 shade = mix(vec3(0.68, 0.61, 0.74), vec3(1.07, 1.01, 0.93), smoothstep(0.0, 1.0, wrap));
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0) * 0.25;
  vec3 c = vC * shade + rim * vec3(1.0, 0.93, 0.8);
#endif
  o = vec4(pow(c, vec3(0.95)), 1.0);
}`;

/** draws a mesh (7 floats a corner) on a canvas of its own, from `eye` toward `tgt` */
function painter(canvas: HTMLCanvasElement) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true })!;
  const sh = (t: number, src: string) => { const s = gl.createShader(t)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!; gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, TOON ? FS.replace("#version 300 es\n", "#version 300 es\n#define TOON 1\n") : FS)); gl.linkProgram(prog);
  const vao = gl.createVertexArray()!, vb = gl.createBuffer()!, uVP = gl.getUniformLocation(prog, "uVP"), uEye = gl.getUniformLocation(prog, "uEye"), uInk = gl.getUniformLocation(prog, "uInk");
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12);
  gl.useProgram(prog); gl.enable(gl.DEPTH_TEST); gl.clearColor(0, 0, 0, 0);
  const draw = (mesh: Float32Array, w: number, h: number, fov: number, eye: number[], tgt: number[]) => {
    gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(uVP, false, mul(persp(fov, w / h, 0.05, 30), look(eye, tgt))); gl.uniform3fv(uEye, eye);
    gl.bufferData(gl.ARRAY_BUFFER, mesh, gl.DYNAMIC_DRAW); gl.uniform3f(uInk, 0, 0, 0); gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 7);
    if (TOON) { gl.uniform3f(uInk, w, h, h / (2 * Math.tan(fov / 2))); gl.drawArrays(gl.TRIANGLES, 0, mesh.length / 7); }
  };
  return Object.assign(draw, { free: () => gl.getExtension("WEBGL_lose_context")?.loseContext() });
}

/** the tiles' pictures: a queue drawn a few at a time (6 ms a frame), so changing a colour never stalls the stage */
const PIC = 168;
function makePictures() {
  const cv = document.createElement("canvas"); cv.width = cv.height = PIC;
  const paint = painter(cv), queue = new Map<HTMLCanvasElement, { look: Look; shot: Shot }>(), ch = new Character(DEFAULT_LOOK), drawn = new WeakMap<HTMLCanvasElement, string>(); let raf = 0;
  const one = (c: HTMLCanvasElement, l: Look, s: Shot) => {
    ch.setLook(l); ch.update({ act: "stand", x: 0, y: 0, z: 0, yaw: Math.PI + s.yaw, speed: 0 }, 1);
    paint(ch.mesh, PIC, PIC, 0.5, [0, s.y + s.d * 0.09, s.d], [0, s.y, 0]);
    const g = c.getContext("2d")!; g.clearRect(0, 0, PIC, PIC); g.drawImage(cv, 0, 0);
  };
  const step = () => {
    raf = 0; const t0 = performance.now();
    for (const [c, q] of queue) { queue.delete(c); one(c, q.look, q.shot); if (performance.now() - t0 > 6) break; }
    if (queue.size) raf = requestAnimationFrame(step);
  };
  return {
    want: (c: HTMLCanvasElement, look: Look, shot: Shot) => { const k = JSON.stringify({ ...look, name: "" }); if (drawn.get(c) === k) return; drawn.set(c, k); queue.delete(c); queue.set(c, { look, shot }); raf ||= requestAnimationFrame(step); },
    clear: () => queue.clear(), idle: () => !queue.size,
    stop: () => { cancelAnimationFrame(raf); queue.clear(); paint.free(); ch.dispose(); },
  };
}

function makeStage(canvas: HTMLCanvasElement) {
  const paint = painter(canvas);
  // a round grassy plinth to stand on
  const disc: number[] = [];
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2, b = ((i + 1) / 40) * Math.PI * 2, R = 0.62, g = [0.55, 0.74, 0.42], s = [0.42, 0.58, 0.32];
    disc.push(0, 0, 0, ...g, 1, Math.cos(a) * R, 0, Math.sin(a) * R, ...g, 1, Math.cos(b) * R, 0, Math.sin(b) * R, ...g, 1);
    for (const [p, q] of [[a, b]] as const) {
      const x0 = Math.cos(p) * R, z0 = Math.sin(p) * R, x1 = Math.cos(q) * R, z1 = Math.sin(q) * R;
      disc.push(x0, 0, z0, ...s, 1, x0, -0.08, z0, ...s, 1, x1, -0.08, z1, ...s, 1, x0, 0, z0, ...s, 1, x1, -0.08, z1, ...s, 1, x1, 0, z1, ...s, 1);
    }
  }
  const plinth = new Float32Array(disc);
  const ch = new Character(DEFAULT_LOOK);
  let yaw = 0.35, spin = 0, drag: { x: number; id: number } | null = null, raf = 0, last = performance.now(), camT = 0;
  canvas.addEventListener("pointerdown", (e) => { hold = false; drag = { x: e.clientX, id: e.pointerId }; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
  canvas.addEventListener("pointermove", (e) => { if (drag && e.pointerId === drag.id) { const d = (e.clientX - drag.x) * 0.012; yaw += d; spin = d; drag.x = e.clientX; } });
  const up = () => { drag = null; canvas.style.cursor = "grab"; };
  canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
  const api = {
    view: (): "body" | "face" => "body",
    wear: (l: Look) => ch.setLook(l),
    stop: () => { cancelAnimationFrame(raf); paint.free(); ch.dispose(); },
    /** test hook: turn to an angle and hold still */
    turn: (a: number) => { yaw = a; spin = 0; hold = true; },
  };
  let hold = false;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!drag && !hold) { spin *= Math.exp(-dt * 3); yaw += spin + dt * 0.25 * (Math.abs(spin) < 0.002 ? 1 : 0); }
    const dpr = Math.min(devicePixelRatio || 1, 2), w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (!w || !h) return;
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ch.update({ act: "stand", x: 0, y: 0, z: 0, yaw: yaw + Math.PI, speed: 0 }, dt);
    const m = ch.mesh, all = new Float32Array(plinth.length + m.length); all.set(plinth); all.set(m, plinth.length);
    // the camera eases between the whole body and the face
    camT += ((api.view() === "face" ? 1 : 0) - camT) * Math.min(1, dt * 6);
    const head = ch.headTop({ m: [1, 0, 0, 0, 1, 0, 0, 0, 1], t: [0, 0, 0] });
    const aspect = w / h, fit = aspect < 0.8 ? 0.8 / aspect : 1;
    const tall = aspect < 1.4 ? 0.14 : 0, tgt = [0, 0.95 + tall * (1 - camT) + (head[1] - 0.15 - 0.95) * camT, 0], dist = (3.9 * fit) * (1 - camT) + 1.25 * camT;
    const eye = [0, tgt[1]! + 0.25 - 0.12 * camT, dist];
    paint(all, w, h, 0.62, eye, tgt);
  };
  frame();
  return api;
}

// column-major 4x4 matrices
function persp(fov: number, a: number, n: number, f: number) {
  const t = 1 / Math.tan(fov / 2);
  return new Float32Array([t / a, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]);
}
function look(e: number[], c: number[]) {
  const z = norm([e[0]! - c[0]!, e[1]! - c[1]!, e[2]! - c[2]!]), x = norm(cross([0, 1, 0], z)), y = cross(z, x);
  return new Float32Array([x[0]!, y[0]!, z[0]!, 0, x[1]!, y[1]!, z[1]!, 0, x[2]!, y[2]!, z[2]!, 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]);
}
function mul(a: Float32Array, b: Float32Array) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) { let s = 0; for (let k = 0; k < 4; k++) s += a[k * 4 + r]! * b[c * 4 + k]!; o[c * 4 + r] = s; }
  return o;
}
const norm = (v: number[]) => { const l = Math.hypot(v[0]!, v[1]!, v[2]!) || 1; return [v[0]! / l, v[1]! / l, v[2]! / l]; };
const cross = (a: number[], b: number[]) => [a[1]! * b[2]! - a[2]! * b[1]!, a[2]! * b[0]! - a[0]! * b[2]!, a[0]! * b[1]! - a[1]! * b[0]!];
const dot = (a: number[], b: number[]) => a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]!;
