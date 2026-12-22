/**
 * Playing together at one screen: split screen for up to four people, each with a controller. Built the way Siege
 * Party seats several people round one screen (siege-party/src/ui/main.ts): the same four seat colours, the same
 * test for a screen big enough to share (every iPad counts, the mini included; no phone does), each seat in the next
 * place round the screen, and a panel per seat. Here each seat gets its own camera on the one world instead of a
 * map panel.
 *
 * Player 1 plays with the keyboard, mouse or touch as always, and may also take a controller (the first controller
 * used plays for player 1 until anyone else joins). Any other controller joins by pressing A (or Menu): a new player
 * walks out beside player 1 with a look of their own. Players 2 to 4 walk, run, jump and swim, ride on the boats'
 * decks, and use a tool of their own on what is in front of them (the game's `helperTap`: pick, dig, water, plant,
 * reap, haul crab pots). The purse, the bag, the boats and the home are the household's, shared by everyone.
 *
 * Only offered on tablets and computers (`bigScreen`): a phone never shows Play together, and a controller on a phone
 * plays for the one player. Each extra view draws the world once more, so the views share one shadow map, and the
 * occlusion queries (which remember one view) are off while the screen is split.
 *
 * Who was playing, their looks, their tools and where they stood are kept with the game ("cozy-coop-1", so they are
 * in every save slot): after a reload each seat waits for a controller, and the next controller pressed takes it.
 */
import { Player, type Input } from "./player";
import { Character, type AvatarState } from "./character";
import { randomLook, describe, type Look } from "./looks";
import type { World } from "./world";
import type { Scene, Game } from "./scene";
import type { ToolKind } from "./tools";
import { readPads, menuPad, menuOpen, BTN, type Pad } from "./pads";
import { Emoter, type EmoteId } from "./emotes";
import { saveState } from "../game/saves";

/** the seats' colours, Siege Party's first four (siege-party/src/game/content.ts SEATS) */
export const SEATS = [
  { name: "Blue", main: "#2f9fb0" },
  { name: "Red", main: "#d4503f" },
  { name: "Green", main: "#5aa83c" },
  { name: "Gold", main: "#d29a1e" },
] as const;
export const MAX_PLAYERS = 4;

/**
 * Siege Party's test for a screen with room for several people (siege-party/src/ui/main.ts `bigScreen`): every iPad
 * counts, the mini included, even when the browser's bars take a slice of the screen. Phones never do.
 */
export const bigScreen = () => {
  const room = (a: number, b: number, short: number, long: number) => Math.min(a, b) >= short && Math.max(a, b) >= long;
  return room(innerWidth, innerHeight, 600, 740) || (room(screen.width, screen.height, 740, 1000) && room(innerWidth, innerHeight, 540, 700));
};

/** the d-pad's emotes (the rest are in the tray) */
const DPAD: readonly (readonly [number, EmoteId])[] = [[BTN.UP, "wave"], [BTN.RIGHT, "cheer"], [BTN.LEFT, "laugh"], [BTN.DOWN, "dance"]];

const SAVE = "cozy-coop-1";
type Saved = { seat: number; look: Look; tool: string; isle?: string; x?: number; y?: number; z?: number; yaw?: number };

/** one of players 2 to 4: a walker of their own, its character, and the camera behind it */
export class Helper {
  player: Player; avatar: Character;
  camEye = [0, 0, 0]; camD = 3.6; faceYaw: number; gait = 0; last: [number, number];
  /** the controller playing them (null while waiting for one after a reload) */
  pad: number | null = null;
  /** a swing of the tool (0..1), and the character's mesh version */
  swing = 0; v = 0; run = false;
  emote = new Emoter();
  constructor(public seat: number, world: World, at: { x: number; y: number; z: number; yaw: number }, public look: Look, public tool: string) {
    this.player = new Player(world, at); this.player.yaw = at.yaw; this.faceYaw = at.yaw; this.last = [at.x, at.z];
    this.avatar = new Character(look);
  }
}

export type View = { seat: number; helper: Helper | null; x: number; y: number; w: number; h: number };
type Host = {
  world(): World; player(): Player; game(): Game | null; scene(): Scene;
  /** the island (or scene) played now, for where the players were saved */
  place(): string;
  /** player 1's controller: what a button asks for (use: the same as a tap in the middle of the view; way: the
   * door or the ship's ladder here, else the same as use) */
  p1(b: "use" | "way" | "menu" | "cam" | "act" | "act2" | "toolNext" | "toolPrev" | "bag" | "emote", down: boolean, emote?: EmoteId): void;
};

export class Coop {
  helpers: Helper[] = [];
  /** a controller playing for player 1, if any */
  p1Pad: number | null = null;
  /** seats saved from before a reload, waiting for a controller to take them */
  private waiting: Saved[] = [];
  private p1Run = false;
  private tags: HTMLElement; private panel: HTMLElement;
  private saveT = 0; private panelT = 0; private known = "";
  private rnd = Math.random;
  constructor(private host: Host) {
    this.tags = document.createElement("div"); this.tags.id = "coop-tags"; document.body.appendChild(this.tags);
    this.panel = document.createElement("div"); this.panel.id = "coop"; this.panel.className = "g-glass"; document.body.appendChild(this.panel);
    this.panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null");
      if (s && Array.isArray(s.seats) && bigScreen()) this.waiting = s.seats.filter((x: Saved) => x && x.look && x.seat >= 1 && x.seat < MAX_PLAYERS);
      if (s?.p1Pad) this.p1Pad = -1; // (the next controller pressed plays for player 1 again)
    } catch { /* none */ }
    addEventListener("gamepadconnected", () => this.refresh());
    addEventListener("gamepaddisconnected", (e) => {
      if (this.p1Pad === e.gamepad.index) this.p1Pad = null;
      for (const h of this.helpers) if (h.pad === e.gamepad.index) { h.pad = null; this.say(`${SEATS[h.seat]!.name}'s controller is off: press a button on it to carry on`); }
      this.refresh();
    });
  }
  /** split screen is on (someone besides player 1 is playing, on a screen big enough) */
  get split() { return this.helpers.length > 0 && bigScreen(); }
  /** the Play together panel is offered here */
  get allowed() { return bigScreen(); }
  others() { return this.split ? this.helpers.map((h) => h.player) : []; }

  // ── each frame ──
  /** read the controllers: menus, joining, player 1's buttons; returns player 1's stick and look (added to the keyboard's) */
  frame(dt: number) {
    const add: Input & { yaw: number; pitch: number } = { fwd: 0, right: 0, jump: false, run: false, yaw: 0, pitch: 0 };
    const pads = readPads(), menu = menuOpen();
    for (const p of pads) {
      const h = this.helpers.find((x) => x.pad === p.index) ?? null, mine = this.p1Pad === p.index;
      if (!h && !mine) { // a controller nobody plays with yet
        if (menu && !(menu === this.panel && p.down(BTN.A))) { menuPad(p, menu); continue; } // (in Play together, Ⓐ joins)
        if (!p.b.some(Boolean)) continue;
        if (this.p1Pad === -1) { this.p1Pad = p.index; this.save(); this.refresh(); continue; } // (player 1 played with one before the reload)
        if (this.waiting.length && bigScreen()) { this.join(p.index, this.waiting.shift()!); continue; }
        if (this.p1Pad === null && !this.helpers.length && !this.panelOpen) { this.p1Pad = p.index; this.save(); this.refresh(); continue; } // (on your own, the first controller plays for you)
        if ((p.down(BTN.A) || p.down(BTN.MENU)) && bigScreen() && this.helpers.length < MAX_PLAYERS - 1) this.join(p.index);
        continue;
      }
      if (menu) { menuPad(p, menu); if (h) this.step(h, dt, { fwd: 0, right: 0, jump: false, run: false }); continue; }
      if (mine) this.p1Input(p, dt, add);
      else if (h) this.helperInput(h, p, dt);
    }
    for (const h of this.helpers) if (h.pad === null || !pads.some((p) => p.index === h.pad)) this.step(h, dt, { fwd: 0, right: 0, jump: false, run: false });
    if (this.panelOpen && (this.panelT -= dt) <= 0) { this.panelT = 0.5; const k = this.key(pads); if (k !== this.known) this.refresh(); }
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }
    return add;
  }
  private p1Input(p: Pad, dt: number, add: Input & { yaw: number; pitch: number }) {
    if (p.down(BTN.L3)) this.p1Run = !this.p1Run;
    add.fwd = -p.ly; add.right = p.lx; add.jump = p.b[BTN.A]!; add.run = this.p1Run || p.b[BTN.LT]!;
    add.yaw = -p.rx * 2.6 * dt; add.pitch = -p.ry * 2.0 * dt;
    const H = this.host;
    if (p.down(BTN.Y)) H.p1("way", true); if (p.down(BTN.RT)) H.p1("use", true);
    if (p.down(BTN.X)) H.p1("act", true); if (p.up(BTN.X)) H.p1("act", false);
    if (p.down(BTN.B)) H.p1("act2", true); if (p.up(BTN.B)) H.p1("act2", false);
    if (p.down(BTN.LB)) H.p1("toolPrev", true); if (p.down(BTN.RB)) H.p1("toolNext", true);
    if (p.down(BTN.MENU)) H.p1("menu", true);
    if (p.down(BTN.VIEW)) H.p1("bag", true);
    for (const [b, id] of DPAD) if (p.down(b)) H.p1("emote", true, id);
    if (p.down(BTN.R3) && !this.split) H.p1("cam", true);
  }
  private helperInput(h: Helper, p: Pad, dt: number) {
    if (p.down(BTN.L3)) h.run = !h.run;
    const pl = h.player;
    pl.yaw -= p.rx * 2.6 * dt; pl.pitch = Math.max(-1.3, Math.min(1.3, pl.pitch - p.ry * 2.0 * dt));
    if (p.down(BTN.X) || p.down(BTN.RT) || p.down(BTN.Y)) this.use(h);
    if (p.down(BTN.LB) || p.down(BTN.RB)) this.nextTool(h, p.down(BTN.RB) ? 1 : -1);
    for (const [b, id] of DPAD) if (p.down(b)) { if (h.gait < 0.3) h.faceYaw = pl.yaw; h.emote.start(id); }
    if (p.down(BTN.VIEW)) this.toP1(h, true);
    if (p.down(BTN.MENU)) this.host.p1("menu", true);
    this.step(h, dt, { fwd: -p.ly, right: p.lx, jump: p.b[BTN.A]!, run: h.run || p.b[BTN.LT]! || Math.hypot(p.lx, p.ly) > 0.97 });
  }
  /** a helper uses their tool on what is in front of them */
  private use(h: Helper) {
    const g = this.host.game();
    h.swing = 0.001;
    if (g?.helperTap?.(h.player, h.player.dir, h.tool)) navigator.vibrate?.(10);
  }
  private nextTool(h: Helper, step: number) {
    const list = this.host.game()?.helperTools?.() ?? [];
    if (!list.length) return;
    const i = list.findIndex((t) => t.id === h.tool), t = list[(i + step + list.length) % list.length]!;
    h.tool = t.id; this.drawTags(); this.save();
  }
  /** move a helper, pose their character, place their camera */
  private step(h: Helper, dt: number, inp: Input) {
    const pl = h.player, S = this.host.scene(), w = this.host.world(), me = this.host.player();
    pl.update(dt, inp);
    // fallen out of the world, or swum off far away: back beside player 1
    if (pl.y < S.ymin - 4 || Math.hypot(pl.x - me.x, pl.z - me.z) > 260) this.toP1(h, false);
    w.warmCells(pl.x, pl.z, 8, 1); // (the smooth things round them are made solid, as round player 1)
    const vx = (pl.x - h.last[0]) / Math.max(dt, 1e-3), vz = (pl.z - h.last[1]) / Math.max(dt, 1e-3), v = Math.hypot(vx, vz);
    h.last = [pl.x, pl.z];
    h.gait += ((v < 12 ? v : h.gait) - h.gait) * Math.min(1, dt * 10);
    if (h.swing > 0) { h.swing += dt / 0.45; if (h.swing >= 1) h.swing = 0; h.faceYaw = pl.yaw; }
    else if (v > 0.3 && v < 12) { let d = Math.atan2(-vx, -vz) - h.faceYaw; d -= Math.round(d / (Math.PI * 2)) * Math.PI * 2; h.faceYaw += d * Math.min(1, dt * 10); }
    const tool = this.host.game()?.helperTools?.().find((t) => t.id === h.tool);
    const kind = ((tool as { kind?: string } | undefined)?.kind ?? "hands") as ToolKind;
    const st: AvatarState = {
      act: pl.swimming ? "swim" : !pl.grounded && Math.abs(pl.vy) > 0.5 ? "air" : h.gait > 0.25 ? "walk" : "stand",
      x: pl.x, y: pl.footY, z: pl.z, yaw: h.faceYaw, speed: h.gait, run: inp.run, vy: pl.vy, look: pl.pitch,
      tool: { kind, t: h.swing, draw: 0, nocked: true, rgb: [1, 1, 1], carry: kind !== "hands" },
    };
    h.avatar.update(h.emote.step(dt, st), dt); h.v++;
    // the camera: back along the look from over the head, pulled in before a wall (as player 1's, with one ray)
    const t = pl.eye, d = pl.dir, far = 3.6, up = 0.45;
    const back = [-d[0]! * far, -d[1]! * far + up, -d[2]! * far], bl = Math.hypot(back[0]!, back[1]!, back[2]!), bd = back.map((x) => x / bl);
    const hit = w.raycast(t, bd, bl), own = this.host.game()?.rayHit?.(t, bd, bl) ?? null;
    let want = bl;
    if (hit) want = Math.min(want, hit.t! - 0.15);
    if (own !== null) want = Math.min(want, own - 0.15);
    want = Math.max(0.1, want);
    h.camD = want < h.camD ? want : h.camD + (want - h.camD) * Math.min(1, dt * 4);
    h.camEye = [t[0]! + bd[0]! * h.camD, t[1]! + bd[1]! * h.camD, t[2]! + bd[2]! * h.camD];
    const floor = S.heightAt(h.camEye[0]!, h.camEye[2]!) + 0.25;
    if (h.camEye[1]! < floor) h.camEye[1] = floor;
    if (S.sea && t[1]! > S.waterY && h.camEye[1]! < S.waterY + 0.2) h.camEye[1] = S.waterY + 0.2;
  }
  /** beside player 1 (a little behind and to the side, a different side for each seat) */
  private spot(seat: number) {
    const me = this.host.player(), a = me.yaw + Math.PI + (seat - 2) * 0.7, r = 1.4;
    return { x: me.x + -Math.sin(a) * r, y: me.y + 0.3, z: me.z + -Math.cos(a) * r, yaw: me.yaw };
  }
  private toP1(h: Helper, say: boolean) {
    const at = this.spot(h.seat), pl = h.player;
    pl.x = at.x; pl.y = at.y; pl.z = at.z; pl.vy = 0; pl.yaw = at.yaw;
    for (let k = 0; k < 40 && pl.stuck(); k++) pl.y += 0.1;
    if (pl.stuck()) { const me = this.host.player(); pl.x = me.x; pl.y = me.y; pl.z = me.z; }
    h.last = [pl.x, pl.z];
    if (say) this.say(`${SEATS[h.seat]!.name} is back with ${SEATS[0].name}`);
  }

  // ── joining and leaving ──
  private join(pad: number, saved?: Saved) {
    const used = new Set(this.helpers.map((h) => h.seat));
    const seat = saved && !used.has(saved.seat) ? saved.seat : [1, 2, 3].find((s) => !used.has(s))!;
    const look = saved?.look ?? randomLook(this.rnd);
    const tools = this.host.game()?.helperTools?.() ?? [];
    const tool = saved?.tool && tools.some((t) => t.id === saved.tool) ? saved.tool : tools.find((t) => t.id === "sickle")?.id ?? tools[0]?.id ?? "hands";
    const here = saved && saved.isle === this.host.place() && typeof saved.x === "number" ? { x: saved.x, y: saved.y!, z: saved.z!, yaw: saved.yaw ?? 0 } : this.spot(seat);
    const h = new Helper(seat, this.host.world(), here, look, tool);
    h.pad = pad;
    if (h.player.stuck()) this.toP1(h, false);
    this.helpers.push(h); this.helpers.sort((a, b) => a.seat - b.seat);
    navigator.getGamepads?.()[pad]?.vibrationActuator?.playEffect?.("dual-rumble", { duration: 120, strongMagnitude: 0.4, weakMagnitude: 0.4 }).catch(() => {});
    this.say(`${SEATS[seat]!.name} joins! ${saved ? "" : "Left stick walks, A jumps, X uses your tool"}`);
    this.save(); this.refresh();
    return h;
  }
  leave(h: Helper) {
    this.helpers = this.helpers.filter((x) => x !== h);
    this.say(`${SEATS[h.seat]!.name} has left`); this.save(); this.refresh();
  }
  /** a new world (sailed to another island): everyone comes along, beside player 1 */
  rebuild(world: World) {
    for (const h of this.helpers) {
      const at = this.spot(h.seat);
      h.player = new Player(world, at); h.player.yaw = at.yaw; h.last = [at.x, at.z];
    }
  }
  private save() {
    if (saveState.frozen) return;
    const place = this.host.place();
    const seats: Saved[] = [
      ...this.helpers.map((h) => ({ seat: h.seat, look: h.look, tool: h.tool, isle: place, x: +h.player.x.toFixed(2), y: +h.player.y.toFixed(2), z: +h.player.z.toFixed(2), yaw: +h.player.yaw.toFixed(3) })),
      ...this.waiting,
    ];
    try {
      if (!seats.length && this.p1Pad === null) localStorage.removeItem(SAVE);
      else localStorage.setItem(SAVE, JSON.stringify({ seats, p1Pad: this.p1Pad !== null }));
    } catch { /* private mode */ }
  }

  // ── the screen ──
  /** where each player's view goes (css px from the top left of the canvas), in seat order */
  views(W: number, H: number): View[] {
    if (!this.split) return [{ seat: 0, helper: null, x: 0, y: 0, w: W, h: H }];
    const n = 1 + this.helpers.length, g = 2, wide = W >= H, hw = W / 2, hh = H / 2;
    let r: [number, number, number, number][];
    if (n === 2) r = wide ? [[0, 0, hw, H], [hw, 0, hw, H]] : [[0, 0, W, hh], [0, hh, W, hh]];
    else if (n === 3) r = wide ? [[0, 0, hw, H], [hw, 0, hw, hh], [hw, hh, hw, hh]] : [[0, 0, W, hh], [0, hh, hw, hh], [hw, hh, hw, hh]];
    else r = [[0, 0, hw, hh], [hw, 0, hw, hh], [0, hh, hw, hh], [hw, hh, hw, hh]];
    const who: (Helper | null)[] = [null, ...this.helpers];
    return r.map(([x, y, w, h], i) => ({ seat: who[i]?.seat ?? 0, helper: who[i]!, x: x + (x > 0 ? g : 0), y: y + (y > 0 ? g : 0), w: w - (x > 0 ? g : 0) - (x + w < W ? g : 0), h: h - (y > 0 ? g : 0) - (y + h < H ? g : 0) }));
  }
  private lastViews = "";
  /** the name tag in the corner of each view */
  placeTags(vs: View[]) {
    const k = vs.map((v) => `${v.seat}:${v.x | 0},${v.y | 0},${v.w | 0}`).join("|") + this.helpers.map((h) => h.tool).join();
    if (k === this.lastViews) return;
    this.lastViews = k; this.drawTags(vs);
  }
  private drawTags(vs?: View[]) {
    if (!vs) { this.lastViews = ""; return; }
    document.body.classList.toggle("coop-split", vs.length > 1);
    const tools = this.host.game()?.helperTools?.() ?? [];
    this.tags.querySelectorAll(".tag").forEach((e) => e.remove());
    if (vs.length < 2) return;
    for (const v of vs) {
      const e = document.createElement("div"); e.className = "tag";
      const t = v.helper ? tools.find((x) => x.id === v.helper!.tool) : null;
      e.style.cssText = `left:${v.x + 6}px;top:${v.seat === 0 ? v.y + v.h - 30 : v.y + 6}px;--c:${SEATS[v.seat]!.main}`;
      e.textContent = `${SEATS[v.seat]!.name}${v.helper ? ` · ${t ? `${t.icon} ${t.name}` : "✋ Hands"}` : " · you"}`;
      this.tags.appendChild(e);
    }
  }
  private sayT = 0;
  private say(text: string) {
    let e = this.tags.querySelector<HTMLElement>(".say");
    if (!e) { e = document.createElement("div"); e.className = "say g-glass"; this.tags.appendChild(e); }
    e.textContent = text; e.classList.add("on"); clearTimeout(this.sayT);
    this.sayT = window.setTimeout(() => e!.classList.remove("on"), 2600);
  }

  // ── the Play together panel ──
  get panelOpen() { return this.panel.classList.contains("on"); }
  open(on = true) { this.panel.classList.toggle("on", on); if (on) this.refresh(); }
  private key(pads = readPads()) { return pads.map((p) => p.index).join() + "|" + this.helpers.map((h) => `${h.seat}${h.pad}`).join() + "|" + this.p1Pad + "|" + this.waiting.length; }
  private refresh() {
    this.drawTags();
    if (!this.panelOpen) return;
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter((g): g is Gamepad => !!g && g.connected) : [];
    this.known = this.key();
    const padName = (i: number | null) => { const g = pads.find((x) => x.index === i); return g ? `🎮 ${g.id.split("(")[0]!.trim() || "Controller"}` : "🎮 a controller"; };
    const P = this.panel;
    P.innerHTML = `<h3><span>🎮 Play together</span><button aria-label="Close">✕</button></h3>`;
    P.querySelector("button")!.addEventListener("click", () => this.open(false));
    const note = document.createElement("p");
    note.textContent = !this.allowed ? "Split screen needs a tablet or a computer: this screen is too small to share."
      : pads.length ? "Split screen for up to four, one controller each. Press Ⓐ on another controller to join." : "Connect controllers (Bluetooth or USB) and press Ⓐ on one to join. Split screen for up to four.";
    P.appendChild(note);
    const row = (seat: number, name: string, sub: string, btns: [string, () => void][]) => {
      const d = document.createElement("div"); d.className = "row"; d.style.setProperty("--c", SEATS[seat]!.main);
      d.innerHTML = `<i></i><div><b></b><small></small></div>`;
      (d.querySelector("b") as HTMLElement).textContent = name; (d.querySelector("small") as HTMLElement).textContent = sub;
      for (const [label, go] of btns) { const b = document.createElement("button"); b.textContent = label; b.addEventListener("click", (e) => { e.stopPropagation(); go(); }); d.appendChild(b); }
      P.appendChild(d);
    };
    const p1pad = this.p1Pad !== null && this.p1Pad >= 0;
    row(0, `${SEATS[0].name} · player 1 (you)`, `Keyboard, mouse or touch${p1pad ? ` + ${padName(this.p1Pad)}` : ""}`,
      p1pad && this.allowed && this.helpers.length < MAX_PLAYERS - 1 ? [["Give controller to a new player", () => { const i = this.p1Pad!; this.p1Pad = null; this.join(i); }]] : []);
    for (const h of this.helpers) row(h.seat, `${SEATS[h.seat]!.name} · player ${h.seat + 1}`, `${h.pad === null ? "Press a button on their controller" : padName(h.pad)} · ${describe(h.look)}`, [
      ["🎲 New look", () => { h.look = randomLook(this.rnd); h.avatar = new Character(h.look); this.save(); this.refresh(); }],
      ["Leave", () => this.leave(h)],
    ]);
    for (const w of this.waiting) row(w.seat, `${SEATS[w.seat]!.name} · player ${w.seat + 1}`, "Waiting: press any button on a controller", [["Leave", () => { this.waiting = this.waiting.filter((x) => x !== w); this.save(); this.refresh(); }]]);
    const help = document.createElement("p"); help.className = "help";
    help.innerHTML = "<b>Controls</b> Left stick walk · right stick look · Ⓐ jump · Ⓧ or RT use your tool · LB / RB change tool · L3 or LT run · D-pad: wave, cheer, laugh, dance · View: back beside player 1 · Menu: the menu<br>"
      + "<b>Player 1 on a controller</b> Ⓧ and Ⓑ are the two action buttons · Ⓨ or RT use the tool · LB / RB change tool · View: the bag · Menu: the menu";
    P.appendChild(help);
  }
}

const CSS = `
#coop-tags{position:fixed;inset:0;pointer-events:none;z-index:5}
#coop-tags .tag{position:absolute;padding:3px 10px 3px 8px;border-radius:99px;background:rgba(0,0,0,.55);color:#fff;font:700 12px system-ui,sans-serif;border-left:6px solid var(--c);white-space:nowrap}
#coop-tags .say{position:absolute;left:50%;top:40%;transform:translate(-50%,-50%);padding:8px 16px;border-radius:14px;color:#fff;font:700 15px system-ui,sans-serif;opacity:0;transition:opacity .3s;white-space:nowrap}
#coop-tags .say.on{opacity:1}
body.coop-split #under{display:none !important}
#coop{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,94vw);max-height:86vh;overflow:auto;z-index:30;display:none;color:#fff;font:14px/1.35 system-ui,sans-serif;padding:0 14px 12px;border-radius:18px;box-sizing:border-box}
#coop.on{display:block}
#coop h3{display:flex;justify-content:space-between;align-items:center;margin:0 -14px 6px;padding:12px 14px;font-size:17px;position:sticky;top:0;background:inherit}
#coop h3 button{border:0;background:rgba(255,255,255,.18);color:#fff;border-radius:50%;width:34px;height:34px;font-size:16px}
#coop p{margin:6px 0 10px;opacity:.92}
#coop .row{display:flex;align-items:center;gap:10px;padding:9px 10px;margin:6px 0;border-radius:12px;background:rgba(255,255,255,.1);border-left:6px solid var(--c)}
#coop .row i{width:14px;height:14px;border-radius:50%;background:var(--c);flex:none}
#coop .row div{flex:1;min-width:0}
#coop .row small{display:block;opacity:.8;font-size:12px}
#coop .row button{border:0;border-radius:99px;padding:7px 12px;background:#f0b44a;color:#2a1a08;font:700 12px system-ui,sans-serif;white-space:nowrap}
#coop .help{font-size:12px;opacity:.85;margin-top:12px}
`;
