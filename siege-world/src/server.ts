/**
 * Siege Party world server: keeps one game going on a home server (a NAS, say) for friends to
 * come back to. It runs the game's rules and nothing else; each player's own device draws it.
 *
 * It serves the game pages too (the 3D version at /, the painted one at /2d/), fetched from the
 * game's website when it starts, so the page and the server are always the same version. Each
 * device keeps a token and gets its own kingdom back when it returns. The game runs while
 * anyone is in it and pauses when everyone has gone. It is saved to the data folder every
 * minute and whenever it pauses.
 *
 * Settings (environment): PORT (8787), DATA (./data), PAGES (the game's website).
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdirSync, readFileSync, renameSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { SEATS } from "../../siege-party-3d/src/game/content";
import { act, type Cmd } from "../../siege-party-3d/src/game/commands";
import { IDS, allied, createSim, step, togglePause, type PlayerId, type Sim } from "../../siege-party-3d/src/game/sim";
import { VERSION, memory, snapshot, startMessage, type Memory } from "../../siege-party-3d/src/ui/sync";
import { describe, packGame, unpackGame, type Game } from "../../siege-party-3d/src/ui/save";
import { accept, type Socket } from "./ws";

const PORT = Number(process.env.PORT) || 8787;
const DATA = process.env.DATA || "./data";
const PAGES = (process.env.PAGES || "https://christianhreed.github.io/Wildgames/").replace(/\/?$/, "/");
const WORLD = join(DATA, "world.json");
mkdirSync(join(DATA, "pages"), { recursive: true });

const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(0, 19), ...a);

// ── the game pages, fetched from the website once at start (or the last copy kept, if offline)
const PAGE_FILES = ["index.html", "manifest.webmanifest", "icon-180.png", "icon.png"];
const SITES = { "": "siege-party-3d/", "2d/": "siege-party/" } as const;
const pages = new Map<string, Buffer>();
async function fetchPages() {
  for (const [at, site] of Object.entries(SITES)) {
    for (const f of PAGE_FILES) {
      const keep = join(DATA, "pages", `${site.replace("/", "")}-${f}`);
      try {
        const r = await fetch(PAGES + site + f, { signal: AbortSignal.timeout(20000) });
        if (!r.ok) throw new Error(`${r.status}`);
        const body = Buffer.from(await r.arrayBuffer());
        writeFileSync(keep, body);
        pages.set(at + f, body);
      } catch (e) {
        if (existsSync(keep)) pages.set(at + f, readFileSync(keep));
        log(`could not fetch ${site}${f} (${(e as Error).message})${pages.has(at + f) ? ", using the copy kept" : ""}`);
      }
    }
  }
  // the page learns it came from a world server
  for (const at of Object.keys(SITES)) {
    const page = pages.get(at + "index.html");
    if (page) pages.set(at + "index.html", Buffer.from(page.toString("utf8").replace("<head>", "<head><script>window.SIEGE_WORLD=1</script>")));
  }
}
const TYPES: Record<string, string> = { html: "text/html; charset=utf-8", webmanifest: "application/manifest+json", png: "image/png" };
function serve(req: IncomingMessage, res: ServerResponse) {
  const path = (req.url ?? "/").split("?")[0]!.replace(/^\//, "");
  if (path === "2d") {
    res.writeHead(301, { Location: "/2d/" });
    return res.end();
  }
  const name = path === "" || path === "2d/" ? path + "index.html" : path;
  const body = pages.get(name);
  if (!body) {
    res.writeHead(404, { "Content-Type": "text/plain" });
    return res.end(path === "" || path === "2d/" ? "The game page could not be fetched yet: check the server can reach the internet, then restart it." : "Not here");
  }
  res.writeHead(200, { "Content-Type": TYPES[name.split(".").pop()!] ?? "application/octet-stream", "Cache-Control": "no-cache" });
  res.end(body);
}

// ── the world
type Meta = {
  /** each device's token and the seat it plays */
  seats: Record<string, number>;
  /** the seats people play (the rest are computers) */
  people: number[];
  game: Game;
  made: number;
};
const sim: Sim = createSim();
let meta: Meta | null = null;
/** paused because everyone had gone (rather than by a player) */
let emptyPause = false;

function save() {
  if (!meta) return;
  try {
    const text = JSON.stringify({ meta, save: packGame(sim, meta.game) });
    writeFileSync(WORLD + ".new", text);
    renameSync(WORLD + ".new", WORLD);
  } catch (e) {
    log("could not save the world:", e);
  }
}
function load() {
  if (!existsSync(WORLD)) return;
  try {
    const file = JSON.parse(readFileSync(WORLD, "utf8")) as { meta: Meta; save: string };
    const game = unpackGame(file.save, sim);
    if (!game) throw new Error("the save could not be read");
    meta = { ...file.meta, game };
    sim.phase = sim.phase === "end" ? "end" : "pause";
    emptyPause = true;
    log(`world loaded: ${describe(sim)}`);
  } catch (e) {
    log("could not load the world, starting without one:", e);
    meta = null;
  }
}

// ── who is here
type Conn = { ws: Socket; token: string; seat: PlayerId | null; memory: Memory; said: number[] };
const conns = new Set<Conn>();
const send = (c: Conn, m: unknown) => c.ws.send(JSON.stringify(m));
const playing = () => [...conns].filter((c) => c.seat !== null);
const name = (seat: number) => SEATS[seat]?.name ?? `Seat ${seat + 1}`;

/** what the menu shows about the world */
function info() {
  if (!meta) return { state: "none" as const };
  const online = new Set(playing().map((c) => c.seat));
  const taken = new Set(Object.values(meta.seats));
  return {
    state: "world" as const,
    line: describe(sim),
    over: sim.phase === "end",
    people: meta.people.map((p) => ({ seat: p, name: name(p), taken: taken.has(p), online: online.has(p as PlayerId) })),
  };
}
const tellAll = () => {
  for (const c of conns) send(c, { t: "world", ...info(), you: c.seat });
};

function chat(from: number, text: string, to: "all" | "allies") {
  const line = { from, text, to };
  for (const c of playing()) if (from < 0 || to === "all" || c.seat === from || allied(sim, from as PlayerId, c.seat!)) send(c, { t: "chat", ...line });
}
const clean = (text: unknown) => String(text ?? "").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, 200);

/** A device asks to play: it gets its own seat back, or a free one. */
function enter(c: Conn) {
  if (!meta) return send(c, { t: "world", ...info() });
  let seat = meta.seats[c.token];
  if (seat === undefined) {
    const taken = new Set(Object.values(meta.seats));
    seat = meta.people.find((p) => !taken.has(p));
    if (seat === undefined) return send(c, { t: "world", ...info(), full: true });
    meta.seats[c.token] = seat;
    save();
  }
  // the same device in another tab: the older one gives way
  for (const o of conns) if (o !== c && o.seat === seat) {
    send(o, { t: "world", ...info(), elsewhere: true });
    o.seat = null;
  }
  c.seat = seat as PlayerId;
  c.memory = memory(sim);
  log(`${name(seat)} came in`);
  send(c, startMessage(sim, c.seat, true));
  chat(-1, `${name(seat)} is here.`, "all");
  tellAll();
}

function create(c: Conn, text: unknown) {
  if (meta) return send(c, { t: "world", ...info() });
  if (typeof text !== "string") return;
  const game = unpackGame(text, sim);
  if (!game || game.mode !== "online") return send(c, { t: "world", ...info(), problem: "That world could not be read." });
  const people = IDS.slice(0, sim.count + sim.partners).filter((p) => !sim.ai[p]);
  meta = { seats: {}, people, game, made: Date.now() };
  sim.phase = "pause";
  emptyPause = true;
  log(`a new world: ${people.length} people, ${sim.count} kingdoms`);
  save();
  enter(c);
}

function end(c: Conn) {
  if (!meta || c.seat === null) return;
  // the old world is kept, renamed, in case it is wanted again
  save();
  try {
    renameSync(WORLD, join(DATA, `world-ended-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-")}.json`));
  } catch {
    /* nothing kept */
  }
  log(`${name(c.seat)} ended the world`);
  const who = name(c.seat);
  meta = null;
  sim.phase = "menu";
  for (const o of conns) {
    o.seat = null;
    send(o, { t: "world", ...info(), ended: who });
  }
}

function onMessage(c: Conn, text: string) {
  let m: any;
  try {
    m = JSON.parse(text);
  } catch {
    return;
  }
  if (!m || typeof m !== "object") return;
  if (m.t === "hello") {
    if (m.v !== VERSION) return send(c, { t: "world", state: "old", v: VERSION });
    if (typeof m.token === "string" && /^[A-Za-z0-9_-]{8,64}$/.test(m.token)) c.token = m.token;
    if (m.enter) enter(c);
    else send(c, { t: "world", ...info(), you: meta?.seats[c.token] ?? null });
    return;
  }
  if (m.t === "create") return create(c, m.save);
  if (c.seat === null) return;
  if (m.t === "end") return end(c);
  if (m.t === "chat") {
    const now = Date.now();
    c.said = c.said.filter((t) => now - t < 4000);
    if (c.said.length >= 3) return;
    c.said.push(now);
    const said = clean(m.text);
    if (said) chat(c.seat, said, m.to === "allies" ? "allies" : "all");
    return;
  }
  if (m.t === "cmd" && m.c && typeof m.c === "object") {
    try {
      if (m.c.t === "pause") {
        togglePause(sim);
        emptyPause = false;
        flush();
      } else act(sim, c.seat, m.c as Cmd);
    } catch (e) {
      log("a command failed:", e);
    }
  }
}

// ── keeping everyone in step
let heard: string[] = [];
function flush() {
  for (const c of playing()) if (c.ws.backlog() < 250_000) send(c, snapshot(sim, c.seat!, c.memory, heard));
  heard = [];
}

let last = performance.now();
let savedAt = 0;
let sentAt = 0;
setInterval(() => {
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!meta) return;
  const here = playing().length;
  // nobody here: the world waits for them
  // (paused by a player and then left: the next to come in starts it again)
  if (!here && sim.phase === "pause") emptyPause = true;
  if (!here && sim.phase === "play") {
    sim.phase = "pause";
    emptyPause = true;
    save();
    log("everyone has gone: the world waits");
  } else if (here && sim.phase === "pause" && emptyPause) {
    sim.phase = "play";
    emptyPause = false;
  }
  for (let left = dt; left > 0; left -= 1 / 30) step(sim, Math.min(left, 1 / 30));
  for (const s of sim.fxQueue.splice(0)) if (heard.length < 6) heard.push(s);
  sim.particles.length = 0;
  sim.floaters.length = 0;
  if (here && now - sentAt > 100) {
    sentAt = now;
    flush();
  }
  if (sim.phase === "play" && sim.clock - savedAt > 60) {
    savedAt = sim.clock;
    save();
  }
}, 1000 / 30);

// ── the server
const server = createServer(serve);
server.on("upgrade", (req, sock) => {
  if ((req.url ?? "").split("?")[0] !== "/ws") return sock.destroy();
  const ws = accept(req, sock);
  if (!ws) return;
  const c: Conn = { ws, token: "", seat: null, memory: memory(sim), said: [] };
  conns.add(c);
  ws.onMessage = (text) => onMessage(c, text);
  ws.onClose = () => {
    conns.delete(c);
    if (c.seat !== null) {
      log(`${name(c.seat)} went`);
      chat(-1, `${name(c.seat)} has gone.`, "all");
      c.seat = null;
      tellAll();
    }
  };
});

const stop = () => {
  save();
  log("saved; stopping");
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);

load();
await fetchPages();
server.listen(PORT, () => log(`Siege Party world server on port ${PORT} (game version ${VERSION}), data in ${DATA}`));
