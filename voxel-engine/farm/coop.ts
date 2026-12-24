/**
 * Playing together at one screen: split screen for up to four people, each with a controller or on the touch screen. Built the way Siege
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
 * On a touch screen (an iPad) a player can also join on touch (Play together ▸ Add a player on touch): their own stick
 * (it comes up under the left thumb, low on their side), drag to look, a tap or the big button uses their tool, and
 * jump, next tool and home buttons, all inside their part of the screen. Player 1's own buttons are kept inside
 * player 1's part (the safe edges --sr / --sb are moved in; farm/touch.ts `touchSplit` sets aside custom places).
 *
 * Switch controllers (farm/pads.ts): A, B, X and Y act as printed (browsers report buttons by place, and Nintendo's A
 * sits where Xbox's B does), swappable per controller; a single Joy-Con held sideways turns with its one stick.
 *
 * Only offered on tablets and computers (`bigScreen`): a phone never shows Play together, and a controller on a phone
 * plays for the one player. Each extra view draws the world once more, so the views share one shadow map, and the
 * occlusion queries (which remember one view) are off while the screen is split.
 *
 * Who was playing, their looks, their tools and where they stood are kept with the game ("cozy-coop-1", so they are
 * in every save slot): after a reload each seat waits for a controller, and the next controller pressed takes it.
 */
import { setting } from "../game/setting";
import { Mover, groundAt } from "./mover";
import { Player, type Input } from "./player";
import { Character, type AvatarState } from "./character";
import { randomLook, describe, type Look } from "./looks";
import type { World } from "./world";
import type { Scene, Game, PadAct } from "./scene";
import type { ToolKind } from "./tools";
import { readPads, menuPad, menuOpen, BTN, swapped, setSwapped, familyOf, type Pad } from "./pads";
import { padMap, padUi, padUiOn, padPanelFrame, type PadDo } from "./padmap";
import { touchSplit } from "./touch";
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

/** the d-pad's emotes for players 2 to 4 (the rest are in the tray); player 1's buttons are in farm/padmap.ts */
const DPAD: readonly (readonly [number, EmoteId])[] = [[BTN.UP, "wave"], [BTN.RIGHT, "cheer"], [BTN.LEFT, "laugh"], [BTN.DOWN, "dance"]];

const SAVE = `${setting.save}coop-1`;
type Saved = { seat: number; look: Look; tool: string; isle?: string; x?: number; y?: number; z?: number; yaw?: number; touch?: boolean };
/** a touch screen (an iPad, a touch laptop): players can join on it as well as with controllers */
const touchy = () => matchMedia("(pointer: coarse)").matches || "ontouchstart" in window;
/** a player on touch: their own stick and buttons in their part of the screen */
type TouchPad = { el: HTMLElement; sid: number; sx: number; sy: number; dx: number; dy: number; lid: number; lx: number; ly: number; moved: number; t0: number; jump: boolean };

/** one of players 2 to 4: a walker of their own, its character, and the camera behind it */
export class Helper {
  player: Player; avatar: Character;
  camEye = [0, 0, 0]; camD = 3.6; mover: Mover;
  /** the controller playing them (null while waiting for one after a reload) */
  pad: number | null = null;
  /** a swing of the tool (0..1), and the character's mesh version */
  swing = 0; v = 0; run = false;
  /** playing on the touch screen (their controls over their view), or null with a controller */
  touch: TouchPad | null = null;
  emote = new Emoter();
  constructor(public seat: number, world: World, at: { x: number; y: number; z: number; yaw: number }, public look: Look, public tool: string) {
    this.player = new Player(world, at); this.player.yaw = at.yaw; this.mover = new Mover(this.player);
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
  p1(b: "use" | "way" | "menu" | "cam" | "emote" | PadAct, down: boolean, emote?: EmoteId): void;
};

export class Coop {
  helpers: Helper[] = [];
  /** a controller playing for player 1, if any */
  p1Pad: number | null = null;
  /** seats saved from before a reload, waiting for a controller to take them */
  private waiting: Saved[] = [];
  private p1Run = false; private touchBack = false;
  private tags: HTMLElement; private panel: HTMLElement; private touchLayer: HTMLElement;
  private saveT = 0; private panelT = 0; private known = "";
  private rnd = Math.random;
  constructor(private host: Host) {
    this.touchLayer = document.createElement("div"); this.touchLayer.id = "coop-touch"; document.body.appendChild(this.touchLayer);
    this.tags = document.createElement("div"); this.tags.id = "coop-tags"; document.body.appendChild(this.tags);
    this.panel = document.createElement("div"); this.panel.id = "coop"; this.panel.className = "g-glass"; document.body.appendChild(this.panel);
    this.panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    try {
      const s = JSON.parse(localStorage.getItem(SAVE) ?? "null");
      if (s && Array.isArray(s.seats) && bigScreen()) this.waiting = s.seats.filter((x: Saved) => x && x.look && x.seat >= 1 && x.seat < MAX_PLAYERS);
      if (s?.p1Pad) this.p1Pad = -1; // (the next controller pressed plays for player 1 again)
    } catch { /* none */ }
    addEventListener("gamepadconnected", (e) => { padUi(e.gamepad.id); this.refresh(); });
    addEventListener("gamepaddisconnected", (e) => {
      if (this.p1Pad === e.gamepad.index) { this.p1Pad = null; this.letGo(); }
      if (!navigator.getGamepads().some((g) => g?.connected)) padUi(null);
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
    if (menu) this.letGo();
    if (padPanelFrame(pads, dt)) return add; // (☰ ▸ Controller buttons is waiting for one)
    for (const p of pads) {
      const h = this.helpers.find((x) => x.pad === p.index) ?? null, mine = this.p1Pad === p.index;
      if (!h && (mine || this.p1Pad === null || this.p1Pad < 0) && (p.b.some(Boolean) || (!padUiOn() && Math.hypot(p.lx, p.ly) + Math.hypot(p.rx, p.ry) > 0.5))) padUi(p.id); // (a stick that drifts doesn't count)
      if (!h && !mine) { // a controller nobody plays with yet
        if (menu && !(menu === this.panel && p.down(BTN.A))) { menuPad(p, menu); continue; } // (in Play together, Ⓐ joins)
        if (!p.b.some(Boolean)) continue;
        if (this.p1Pad === -1) { this.p1Pad = p.index; this.save(); this.refresh(); continue; } // (player 1 played with one before the reload)
        if (this.waiting.length && bigScreen()) { this.join(p.index, this.waiting.shift()!); continue; }
        if (this.p1Pad === null && !this.helpers.length && !this.panelOpen) { this.p1Pad = p.index; this.save(); this.refresh(); continue; } // (on your own, the first controller plays for you)
        // (any face button or Menu/+ joins: a Switch, a PlayStation and an Xbox controller name them all differently)
        if ([BTN.A, BTN.B, BTN.X, BTN.Y, BTN.MENU].some((k) => p.down(k)) && bigScreen() && this.helpers.length < MAX_PLAYERS - 1) this.join(p.index);
        continue;
      }
      if (menu) { menuPad(p, menu, mine ? padMap(p.id).menu! : undefined); if (h) this.step(h, dt, { fwd: 0, right: 0, jump: false, run: false }); continue; }
      if (mine) this.p1Input(p, dt, add);
      else if (h) this.helperInput(h, p, dt);
    }
    if (!this.touchBack) { // (players on touch before a reload sit straight back down: nothing to press first)
      this.touchBack = true;
      if (touchy() && bigScreen()) for (const w of this.waiting.filter((x) => x.touch)) { this.waiting = this.waiting.filter((x) => x !== w); this.joinTouch(w); }
    }
    for (const h of this.helpers) {
      const t = h.touch;
      if (t) this.step(h, dt, { fwd: -t.dy, right: t.dx, jump: t.jump, run: Math.hypot(t.dx, t.dy) > 0.95 });
      else if (h.pad === null || !pads.some((p) => p.index === h.pad)) this.step(h, dt, { fwd: 0, right: 0, jump: false, run: false });
    }
    if (this.panelOpen && (this.panelT -= dt) <= 0) { this.panelT = 0.5; const k = this.key(pads); if (k !== this.known) this.refresh(); }
    if ((this.saveT -= dt) <= 0) { this.saveT = 4; this.save(); }
    return add;
  }
  /** what player 1 holds down on a controller, let go when a menu opens or the controller goes */
  private held = new Set<"act" | "act2" | "guard">();
  private letGo() { for (const b of this.held) this.host.p1(b, false); this.held.clear(); }
  private p1Input(p: Pad, dt: number, add: Input & { yaw: number; pitch: number }) {
    const m = padMap(p.id), helm = document.body.classList.contains("h-helm");
    // (at the helm her own buttons come first; the same button does something else on foot)
    const hers = helm ? new Set([m.sailUp, m.sailDown, m.anchor, m.chart]) : null;
    const down = (a: PadDo) => { const k = m[a]; return k !== null && p.down(k) && !hers?.has(k); }, is = (a: PadDo) => { const k = m[a]; return k !== null && !!p.b[k] && !hers?.has(k); };
    if (down("run")) this.p1Run = !this.p1Run;
    add.fwd = -p.ly; add.right = p.look ? p.lx : 0; add.jump = is("jump"); add.run = this.p1Run || is("runHold");
    add.yaw = -(p.look ? p.rx : p.lx) * 2.6 * dt; add.pitch = p.look ? -p.ry * 2.0 * dt : 0; // (one stick: it walks and turns)
    const H = this.host;
    if (document.querySelector("#h-map.on") && p.down(BTN.B)) { H.p1("map", true); return; } // (the map is open: B puts it away)
    if (hers) for (const [a, b] of [["sailUp", "sailUp"], ["sailDown", "sailDown"], ["anchor", "anchor"], ["chart", "map"]] as const) if (m[a] !== null && p.down(m[a]!)) H.p1(b, true);
    for (const b of ["act", "act2", "guard"] as const) {
      if (down(b)) { this.held.add(b); H.p1(b, true); }
      else if (this.held.has(b) && !is(b)) { this.held.delete(b); H.p1(b, false); }
    }
    for (const b of ["way", "use", "toolPrev", "toolNext", "menu", "bag", "crouch", "map", "save"] as const) if (down(b)) H.p1(b, true);
    for (const id of ["wave", "cheer", "laugh", "dance"] as const) if (down(id)) H.p1("emote", true, id);
    if (down("cam") && !this.split) H.p1("cam", true);
  }
  private helperInput(h: Helper, p: Pad, dt: number) {
    if (p.down(BTN.L3)) h.run = !h.run;
    const pl = h.player;
    if (p.look) { pl.yaw -= p.rx * 2.6 * dt; pl.pitch = Math.max(-1.3, Math.min(1.3, pl.pitch - p.ry * 2.0 * dt)); }
    else { pl.yaw -= p.lx * 2.6 * dt; pl.pitch += (-0.15 - pl.pitch) * Math.min(1, dt * 2); } // (a lone Joy-Con: the stick walks and turns, the view settles)
    if (p.down(BTN.X) || p.down(BTN.RT) || p.down(BTN.Y)) this.use(h);
    if (p.down(BTN.LB) || p.down(BTN.RB)) this.nextTool(h, p.down(BTN.RB) ? 1 : -1);
    for (const [b, id] of DPAD) if (p.down(b)) { if (h.mover.speed < 0.3) h.mover.face = pl.yaw; h.emote.start(id); }
    if (p.down(BTN.VIEW)) this.toP1(h, true);
    if (p.down(BTN.MENU)) this.host.p1("menu", true);
    this.step(h, dt, { fwd: -p.ly, right: p.look ? p.lx : 0, jump: p.b[BTN.A]!, run: h.run || p.b[BTN.LT]! || Math.hypot(p.lx, p.ly) > 0.97 });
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
    if (h.swing > 0) { h.swing += dt / 0.45; if (h.swing >= 1) h.swing = 0; }
    const tool = this.host.game()?.helperTools?.().find((t) => t.id === h.tool);
    const kind = ((tool as { kind?: string } | undefined)?.kind ?? "hands") as ToolKind;
    const st: AvatarState = {
      ...h.mover.step(pl, dt, inp.run, h.swing > 0),
      tool: { kind, t: h.swing, draw: 0, nocked: true, rgb: [1, 1, 1], carry: kind !== "hands" },
    };
    h.avatar.ground ??= (x, y, z) => groundAt(this.host.world(), h.player.extra, x, y, z);
    h.avatar.update(h.emote.step(dt, st), dt); h.v++;
    // the camera: back along the look from over the head, pulled in before a wall (as player 1's, with one ray)
    const t = pl.eye, d = pl.dir, far = 3.6, up = 0.45;
    const back = [-d[0]! * far, -d[1]! * far + up, -d[2]! * far], bl = Math.hypot(back[0]!, back[1]!, back[2]!), bd = back.map((x) => x / bl);
    const hit = w.raycast(t, bd, bl, pl.brush), own = this.host.game()?.rayHit?.(t, bd, bl) ?? null;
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
    h.mover.reset(pl);
    if (say) this.say(`${SEATS[h.seat]!.name} is back with ${SEATS[0].name}`);
  }

  // ── joining and leaving ──
  private join(pad: number | null, saved?: Saved) {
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
    if (pad !== null) navigator.getGamepads?.()[pad]?.vibrationActuator?.playEffect?.("dual-rumble", { duration: 120, strongMagnitude: 0.4, weakMagnitude: 0.4 }).catch(() => {});
    this.say(`${SEATS[seat]!.name} joins! ${saved ? "" : pad === null ? "Left thumb walks, drag to look, tap to use your tool" : "Left stick walks, A jumps, X uses your tool"}`);
    this.save(); this.refresh();
    return h;
  }
  /** a player joins on the touch screen: their stick, look and buttons go over their part of it */
  joinTouch(saved?: Saved) {
    const h = this.join(null, saved);
    const el = document.createElement("div"); el.className = "tp"; el.style.setProperty("--c", SEATS[h.seat]!.main);
    el.innerHTML = `<div class="base"><i></i></div><button class="b jump" aria-label="Jump">⤴️</button><button class="b use" aria-label="Use your tool"></button><button class="b tool" aria-label="Next tool">🔄</button><button class="b home" aria-label="Back beside player 1">🏠</button>`;
    this.touchLayer.appendChild(el);
    const t: TouchPad = { el, sid: -1, sx: 0, sy: 0, dx: 0, dy: 0, lid: -1, lx: 0, ly: 0, moved: 0, t0: 0, jump: false };
    h.touch = t;
    const base = el.querySelector<HTMLElement>(".base")!, knob = base.querySelector("i")!, REACH = 50;
    const btn = (q: string, down: () => void, up?: () => void) => {
      const b = el.querySelector<HTMLElement>(q)!;
      b.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); down(); });
      if (up) for (const ev of ["pointerup", "pointercancel", "pointerleave"]) b.addEventListener(ev, up);
    };
    btn(".jump", () => (t.jump = true), () => (t.jump = false));
    btn(".use", () => this.use(h));
    btn(".tool", () => this.nextTool(h, 1));
    btn(".home", () => this.toP1(h, true));
    el.addEventListener("pointerdown", (e) => {
      e.stopPropagation(); e.preventDefault();
      const r = el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      // the left thumb low on their side walks (the stick comes up under it); anywhere else looks, and a still tap uses the tool
      if (t.sid < 0 && x < r.width * 0.45 && y > r.height * 0.35) { t.sid = e.pointerId; t.sx = x; t.sy = y; base.classList.add("held"); Object.assign(base.style, { left: `${x}px`, top: `${y}px`, bottom: "auto" }); }
      else if (t.lid < 0) { t.lid = e.pointerId; t.lx = e.clientX; t.ly = e.clientY; t.moved = 0; t.t0 = e.timeStamp; }
      else return;
      el.setPointerCapture(e.pointerId);
    });
    el.addEventListener("pointermove", (e) => {
      if (e.pointerId === t.sid) {
        const r = el.getBoundingClientRect();
        let dx = e.clientX - r.left - t.sx, dy = e.clientY - r.top - t.sy; const l = Math.hypot(dx, dy);
        if (l > REACH) { dx *= REACH / l; dy *= REACH / l; }
        t.dx = dx / REACH; t.dy = dy / REACH; knob.style.transform = `translate(${dx}px,${dy}px)`;
      } else if (e.pointerId === t.lid) {
        const dx = e.clientX - t.lx, dy = e.clientY - t.ly; t.lx = e.clientX; t.ly = e.clientY; t.moved += Math.abs(dx) + Math.abs(dy);
        h.player.yaw -= dx * 0.006; h.player.pitch = Math.max(-1.3, Math.min(1.3, h.player.pitch - dy * 0.006));
      }
    });
    const lift = (e: PointerEvent) => {
      if (e.pointerId === t.sid) { t.sid = -1; t.dx = t.dy = 0; knob.style.transform = ""; base.classList.remove("held"); base.removeAttribute("style"); }
      if (e.pointerId === t.lid) { t.lid = -1; if (e.type === "pointerup" && t.moved < 12 && e.timeStamp - t.t0 < 400) this.use(h); }
    };
    el.addEventListener("pointerup", lift); el.addEventListener("pointercancel", lift);
    this.lastViews = ""; this.save(); this.refresh();
    return h;
  }
  leave(h: Helper) {
    this.helpers = this.helpers.filter((x) => x !== h);
    h.touch?.el.remove(); this.lastViews = "";
    this.say(`${SEATS[h.seat]!.name} has left`); this.save(); this.refresh();
  }
  /** a new world (sailed to another island): everyone comes along, beside player 1 */
  rebuild(world: World) {
    for (const h of this.helpers) {
      const at = this.spot(h.seat);
      h.player = new Player(world, at); h.player.yaw = at.yaw; h.mover.reset(h.player);
    }
  }
  private save() {
    if (saveState.frozen) return;
    const place = this.host.place();
    const seats: Saved[] = [
      ...this.helpers.map((h) => ({ seat: h.seat, look: h.look, tool: h.tool, isle: place, ...(h.touch ? { touch: true } : {}), x: +h.player.x.toFixed(2), y: +h.player.y.toFixed(2), z: +h.player.z.toFixed(2), yaw: +h.player.yaw.toFixed(3) })),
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
    const split = vs.length > 1, bs = document.body.style;
    document.body.classList.toggle("coop-split", split);
    // player 1's buttons stay in player 1's view: the screen's safe edges are moved in to its edges (game/hud.ts
    // places everything from --sr and --sb), and your own touch layout waits till the screen is whole again
    touchSplit(split);
    const p1 = vs[0]!, right = innerWidth - (p1.x + p1.w), bottom = innerHeight - (p1.y + p1.h);
    if (split && right > 1) bs.setProperty("--sr", `${right}px`); else bs.removeProperty("--sr");
    if (split && bottom > 1) bs.setProperty("--sb", `${bottom}px`); else bs.removeProperty("--sb");
    const tools = this.host.game()?.helperTools?.() ?? [];
    this.tags.querySelectorAll(".tag").forEach((e) => e.remove());
    for (const h of this.helpers) if (h.touch) h.touch.el.style.display = "none";
    if (!split) return;
    for (const v of vs) {
      const e = document.createElement("div"); e.className = "tag";
      const h = v.helper, t = h ? tools.find((x) => x.id === h.tool) : null;
      e.style.cssText = h ? `left:${v.x + 6}px;top:${v.y + 6}px;--c:${SEATS[v.seat]!.main}` : `left:${v.x + v.w / 2}px;top:${v.y + v.h - 30}px;translate:-50% 0;--c:${SEATS[v.seat]!.main}`;
      e.textContent = `${SEATS[v.seat]!.name}${h ? ` · ${t ? `${t.icon} ${t.name}` : "✋ Hands"}` : " · you"}`;
      this.tags.appendChild(e);
      if (h?.touch) { // their thumbs' part of the screen
        const el = h.touch.el;
        Object.assign(el.style, { display: "block", left: `${v.x}px`, top: `${v.y}px`, width: `${v.w}px`, height: `${v.h}px` });
        el.querySelector(".use")!.textContent = t?.icon ?? "✋";
      }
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
    const touch = touchy() && this.allowed && this.helpers.length < MAX_PLAYERS - 1;
    note.textContent = !this.allowed ? "Split screen needs a tablet or a computer: this screen is too small to share."
      : `Split screen for up to four. ${pads.length ? "Press any face button on another controller to join" : "Connect controllers (Xbox, PlayStation, Switch Pro or Joy-Cons, by Bluetooth or USB) and press any face button on one to join"}${touchy() ? ", or add a player who plays on the screen with their thumbs." : "."}`;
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
    for (const h of this.helpers) {
      const g = pads.find((x) => x.index === h.pad), fam = g ? familyOf(g.id) : null;
      row(h.seat, `${SEATS[h.seat]!.name} · player ${h.seat + 1}`, `${h.touch ? "👆 Touch: left thumb walks, drag to look, tap to use" : h.pad === null ? "Press a button on their controller" : padName(h.pad)} · ${describe(h.look)}`, [
        ...(g && (fam === "switch" || fam === "other") ? [[swapped(g.id) ? "A/B as printed ✓" : "A/B by place", () => { setSwapped(g.id, !swapped(g.id)); this.refresh(); }] as [string, () => void]] : []),
        ["🎲 New look", () => { h.look = randomLook(this.rnd); h.avatar = new Character(h.look); this.save(); this.refresh(); }],
        ["Leave", () => this.leave(h)],
      ]);
    }
    if (touch) row(this.helpers.length + 1, "Add a player on touch", "They play in their part of the screen: left thumb walks, drag to look, tap or ✋ to use their tool", [["👆 Add", () => { this.joinTouch(); }]]);
    for (const w of this.waiting) row(w.seat, `${SEATS[w.seat]!.name} · player ${w.seat + 1}`, "Waiting: press any button on a controller", [["Leave", () => { this.waiting = this.waiting.filter((x) => x !== w); this.save(); this.refresh(); }]]);
    const help = document.createElement("p"); help.className = "help";
    help.innerHTML = "<b>Switch</b> A, B, X and Y work as printed (Pro Controller, a pair of Joy-Cons, or one Joy-Con held sideways: its stick walks and turns, SL / SR change tool). <b>PlayStation</b> ✕ = Ⓐ, ○ = Ⓑ, □ = Ⓧ, △ = Ⓨ.<br>"
      + "<b>Controls</b> Left stick walk · right stick look · Ⓐ jump · Ⓧ or RT use your tool · LB / RB change tool · L3 or LT run · D-pad: wave, cheer, laugh, dance · View: back beside player 1 · Menu: the menu<br>"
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
body.coop-split #base{bottom:calc(66px + var(--sb, 0px))!important}
body.coop-split.coop-split #jump{bottom:calc(24px + var(--sb, 0px))!important}
#coop-touch{position:fixed;inset:0;pointer-events:none;z-index:4}
#coop-touch .tp{position:absolute;display:none;pointer-events:auto;touch-action:none;-webkit-user-select:none;user-select:none}
#coop-touch .base{position:absolute;left:22px;bottom:30px;width:110px;height:110px;box-sizing:border-box;border-radius:50%;background:#fff2;border:2px solid var(--c);opacity:.7;pointer-events:none}
#coop-touch .base.held{translate:-50% -50%;opacity:1}
#coop-touch .base i{position:absolute;left:28px;top:28px;width:50px;height:50px;border-radius:50%;background:#fffc;box-shadow:0 2px 8px #0005}
#coop-touch .b{position:absolute;border:2px solid #fffd;border-radius:50%;background:rgba(20,66,79,.82);color:#fff;font-size:26px;box-shadow:0 4px 14px rgba(0,0,0,.3);touch-action:none;padding:0}
#coop-touch .b:active{transform:scale(.93)}
#coop-touch .use{right:16px;bottom:24px;width:78px;height:78px;font-size:34px;border-color:var(--c)}
#coop-touch .jump{right:104px;bottom:18px;width:58px;height:58px}
#coop-touch .tool{right:24px;bottom:112px;width:52px;height:52px;font-size:22px}
#coop-touch .home{right:10px;top:10px;width:42px;height:42px;font-size:19px}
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
