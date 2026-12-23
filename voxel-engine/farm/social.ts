/**
 * Emotes and chat on the screen: the 😊 button with its tray of emotes (emotes.ts), and, only while friends are visiting
 * (online.ts `friends`), the 💬 button with the chat. What someone says stands in a bubble over their head for a few
 * seconds and in the corner of the screen; an emote shows as an emoji over the head. The chat lives as long as the
 * visit: nothing of it is saved, and it goes only to the devices in the room, the way everything else there does.
 *
 * On a phone the chat opens at the top of the screen, so the keyboard never covers what you type.
 */
import { EMOTES, Emoter, emoteOf, type EmoteId, type Emote } from "./emotes";
import type { AvatarState } from "./character";
import { SEATS } from "./coop";
import { sfx } from "../game/audio";

/** the longest message (characters) */
export const CHAT_MAX = 160;
/** a message as it may be shown: one line, no control or text-direction characters, not too long ("" = nothing to say) */
export const cleanChat = (v: unknown) => typeof v !== "string" ? "" : [...v.slice(0, CHAT_MAX * 4).replace(/[\p{Cc}\u2028\u2029]+/gu, " ").replace(/[\u202a-\u202e\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim()].slice(0, CHAT_MAX).join("");

/** taps instead of typing */
const QUICK = ["Hello! 👋", "Come over here!", "Wait for me", "Follow me", "Let's go fishing 🎣", "Need a hand?", "Thank you!", "Nice one! 🐟", "Good night 🌙"];
const LOG = 60, FEED = 4, FEED_SECS = 9;

type Line = { seat: number | null; name: string; text: string };
type Bubble = { text: string; textT: number; icon: string; iconT: number; el: HTMLElement; b: HTMLElement; i: HTMLElement; shown: string; w: number; h: number };
type Host = {
  /** the friends here to talk to (0: the chat is off) */
  friends(): number;
  /** say it to them; false when it can't go out just now */
  send(text: string): boolean;
  seat(): number;
  /** how far (m) that player is from player 1 */
  far(seat: number): number;
  /** player 1 turns to where they look (a gesture is meant for what is ahead) */
  face(): void;
  /** a touch screen */
  touchy: boolean;
};
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, id = "", cls = "", text = "") => { const n = document.createElement(tag); if (id) n.id = id; n.className = cls; n.textContent = text; return n; };

export class Social {
  /** player 1's emote */
  mine = new Emoter();
  private box = el("div", "s-btns"); private tray = el("div", "s-tray", "g-glass"); private chat = el("div", "s-chat", "g-glass");
  private log = el("div", "", "log"); private input = el("input"); private feed = el("div", "s-feed"); private over = el("div", "s-over");
  private chatBtn: HTMLButtonElement; private trayChat: HTMLButtonElement; private badge = el("span", "", "n");
  private lines: Line[] = []; private unread = 0; private on = false;
  private bubbles = new Map<number, Bubble>();

  constructor(private host: Host) {
    const st = document.createElement("style"); st.textContent = CSS; document.head.appendChild(st);
    const button = (icon: string, label: string, go: () => void) => {
      const b = el("button", "", "g-glass", icon); b.title = label; b.setAttribute("aria-label", label);
      b.addEventListener("click", (e) => { e.stopPropagation(); b.blur(); go(); }); // (blur: Space jumps, it doesn't press this again)
      return b;
    };
    this.chatBtn = button("💬", "Chat", () => this.showChat(!this.chatOpen)); this.chatBtn.appendChild(this.badge);
    const emoteBtn = button("😊", "Emotes", () => this.showTray(!this.trayOpen));
    this.box.append(emoteBtn, this.chatBtn);
    for (const e of EMOTES) {
      const b = el("button"); b.append(el("b", "", "", e.icon), el("small", "", "", e.name));
      b.addEventListener("click", (ev) => { ev.stopPropagation(); b.blur(); this.showTray(false); this.emote(e.id); });
      this.tray.appendChild(b);
    }
    this.trayChat = el("button", "", "wide", "💬 Chat"); this.trayChat.addEventListener("click", (e) => { e.stopPropagation(); this.showTray(false); this.showChat(true); });
    this.tray.appendChild(this.trayChat);

    const head = el("h3"), close = el("button", "", "", "✕"); close.setAttribute("aria-label", "Close");
    close.addEventListener("click", (e) => { e.stopPropagation(); this.showChat(false); });
    head.append(el("span", "", "", "💬 Chat"), close);
    const quick = el("div", "", "quick");
    for (const q of QUICK) { const b = el("button", "", "", q); b.addEventListener("click", (e) => { e.stopPropagation(); if (this.say(q) && host.touchy) this.showChat(false); }); quick.appendChild(b); }
    const form = el("form"), send = el("button", "", "go", "Send");
    Object.assign(this.input, { type: "text", maxLength: CHAT_MAX, placeholder: "Say something…", autocomplete: "off", enterKeyHint: "send" });
    this.input.setAttribute("aria-label", "Message");
    send.type = "submit"; send.addEventListener("pointerdown", (e) => e.preventDefault()); // (the keyboard stays up)
    form.append(this.input, send);
    form.addEventListener("submit", (e) => { e.preventDefault(); if (!cleanChat(this.input.value)) return this.showChat(false); if (this.say(this.input.value)) this.input.value = ""; });
    this.log.setAttribute("role", "log");
    this.chat.append(head, this.log, quick, form);
    for (const p of [this.box, this.tray, this.chat]) p.addEventListener("pointerdown", (e) => e.stopPropagation());
    this.chat.addEventListener("keydown", (e) => { e.stopPropagation(); if (e.key === "Escape") this.showChat(false); }); // (typing doesn't walk)
    document.body.append(this.over, this.feed, this.box, this.tray, this.chat);
    // a tap anywhere else shuts the tray
    addEventListener("pointerdown", (e) => { if (this.trayOpen && !(e.target as HTMLElement).closest?.("#s-tray,#s-btns")) this.showTray(false); }, true);
    addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement)?.closest?.("input,textarea,select") || !this.box.getClientRects().length || document.getElementById("cc")) return;
      if (e.code === "KeyH") this.showTray(!this.trayOpen);
      else if (e.code === "KeyY" && this.on) { e.preventDefault(); this.showChat(true); }
      else if (e.code === "Escape") this.showTray(false);
    });
    // (the room left over the phone's keyboard)
    const fit = () => this.chat.style.setProperty("--vh", `${visualViewport?.height ?? innerHeight}px`);
    visualViewport?.addEventListener("resize", fit); fit();
  }

  // ── emotes ──
  emote(id: EmoteId) { this.host.face(); this.mine.start(id); this.pop(this.host.seat(), emoteOf(id)!); }
  /** player 1's pose with the emote in it */
  step(dt: number, s: AvatarState) { return this.mine.step(dt, s); }
  /** an emote begins: its emoji over that player's head, and its sound (softer from further away) */
  pop(seat: number, e: Emote) {
    const b = this.bubble(seat); b.icon = e.icon; b.iconT = Math.min(e.secs, 2.6);
    b.i.classList.remove("pop"); void b.i.offsetWidth; b.i.classList.add("pop");
    const vol = seat === this.host.seat() ? 1 : Math.max(0, 1 - this.host.far(seat) / 30);
    if (vol > 0.03) sfx(e.sound, { vol });
  }
  get trayOpen() { return this.tray.classList.contains("on"); }
  showTray(on = true) { if (on) this.showChat(false); this.tray.classList.toggle("on", on); }

  // ── chat ──
  get chatOpen() { return this.chat.classList.contains("on"); }
  showChat(on = true) {
    if (on && !this.on) return;
    this.chat.classList.toggle("on", on);
    if (!on) return this.input.blur();
    this.showTray(false); this.unread = 0; this.count(); this.feed.replaceChildren(); this.log.scrollTop = this.log.scrollHeight;
    if (!this.host.touchy) this.input.focus(); // (on a phone the quick lines come first; the keyboard when you tap the box)
  }
  private say(v: string) {
    const text = cleanChat(v); if (!text) return false;
    if (!this.host.send(text)) { this.note("That didn't go out: the connection is still being made. Try again in a moment."); return false; }
    this.said(this.host.seat(), "You", text); return true;
  }
  /** someone said something (`text` already clean) */
  said(seat: number, name: string, text: string) {
    const b = this.bubble(seat); b.text = text; b.textT = 4 + text.length * 0.06;
    this.add({ seat, name, text });
    if (seat !== this.host.seat()) { sfx("say"); if (!this.chatOpen) { this.unread++; this.count(); } }
  }
  /** news of the visit (who came, who left) */
  note(text: string) { this.add({ seat: null, name: "", text }); }
  private add(l: Line) {
    this.lines.push(l);
    const end = this.log.scrollTop + this.log.clientHeight > this.log.scrollHeight - 30;
    this.log.appendChild(row(l));
    while (this.lines.length > LOG) { this.lines.shift(); this.log.firstChild!.remove(); }
    if (end || l.seat === this.host.seat()) this.log.scrollTop = this.log.scrollHeight;
    if (this.chatOpen) return;
    const f = row(l); this.feed.appendChild(f);
    while (this.feed.children.length > FEED) this.feed.firstChild!.remove();
    setTimeout(() => f.classList.add("old"), FEED_SECS * 1000 - 600); setTimeout(() => f.remove(), FEED_SECS * 1000);
  }
  private count() { this.badge.textContent = this.unread ? (this.unread > 9 ? "9+" : String(this.unread)) : ""; }

  // ── each frame ──
  private bubble(seat: number) {
    let b = this.bubbles.get(seat);
    if (!b) {
      const e = el("div", "", "b"), i = el("i"), t = el("span"); e.append(i, t); this.over.appendChild(e);
      e.style.setProperty("--c", SEATS[seat]?.main ?? "#fff");
      this.bubbles.set(seat, b = { text: "", textT: 0, icon: "", iconT: 0, el: e, b: t, i, shown: "-", w: 0, h: 0 });
    }
    return b;
  }
  /** the chat comes and goes with the friends; the bubbles stand at `at(seat)` (css px, a head's top; null: not in view) */
  frame(dt: number, at: (seat: number) => [number, number] | null) {
    const on = this.host.friends() > 0;
    if (on !== this.on) {
      this.on = on; document.body.classList.toggle("s-visit", on);
      if (!on) { this.showChat(false); this.lines = []; this.log.replaceChildren(); this.unread = 0; this.count(); this.input.value = ""; }
    }
    const put: { x: number; y: number; w: number; h: number }[] = []; // (the bubbles placed so far)
    for (const [seat, b] of this.bubbles) {
      b.textT -= dt; b.iconT -= dt;
      if (b.textT <= 0 && b.iconT <= 0) { b.el.remove(); this.bubbles.delete(seat); continue; }
      const p = at(seat);
      if (!p) { b.el.style.display = "none"; continue; }
      const text = b.textT > 0 ? b.text : "", icon = b.iconT > 0 ? b.icon : "", k = `${icon}|${text}`;
      b.el.style.display = "";
      if (b.shown !== k) { b.shown = k; b.b.textContent = text; b.i.textContent = icon; b.w = b.el.offsetWidth; b.h = b.el.offsetHeight; }
      const half = text ? b.w / 2 + 6 : 0, x = Math.max(half, Math.min(innerWidth - half, p[0])); // (a long line stays on the screen)
      let y = p[1];
      for (const o of put) if (Math.abs(o.x - x) < (o.w + b.w) / 2 && y > o.y - o.h && y - b.h < o.y) y = o.y - o.h - 2; // (two heads close together: one bubble over the other)
      put.push({ x, y, w: b.w, h: b.h });
      b.el.style.transform = `translate(${x.toFixed(0)}px,${y.toFixed(0)}px) translate(-50%,-100%)`;
    }
  }
}

/** one line of the chat (everything a player wrote goes in as text, never as HTML) */
function row(l: Line) {
  const d = el("div", "", l.seat === null ? "l note" : "l");
  if (l.seat !== null) { const n = el("b", "", "", l.name); n.style.setProperty("--c", SEATS[l.seat]?.main ?? "#fff"); d.append(n, " "); }
  d.append(l.text); return d;
}

const CSS = `
#s-btns,#s-tray,#s-chat{display:none}
body.g-on.walk #s-btns{display:flex}
#s-btns{position:fixed;right:calc(8px + var(--sr,0px));top:calc(100px + var(--st,0px) + var(--tut,0px));flex-direction:column;gap:6px;z-index:4}
#s-btns button{position:relative;width:44px;height:44px;border-radius:50%;padding:0;font-size:21px;line-height:1;display:flex;align-items:center;justify-content:center;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#s-btns button:active{transform:scale(.94)}
body:not(.s-visit) #s-btns button:nth-child(2),body:not(.s-visit) #s-tray .wide,body:not(.padmode) #s-tray .wide{display:none}
#s-btns .n{position:absolute;right:-4px;top:-4px;min-width:19px;height:19px;padding:0 4px;box-sizing:border-box;border-radius:10px;background:#e5533b;color:#fff;font:800 11px/19px system-ui,sans-serif}
#s-btns .n:empty{display:none}
/* (at sea the compass has the corner: the buttons stand in a row beside it, and the chart's list starts under them) */
body.h-sea #s-btns{flex-direction:row;right:calc(114px + var(--sr,0px));top:calc(104px + var(--st,0px))}
body.h-sea #s-btns button{width:40px;height:40px}
html body.g-on.h-sea #ch-chart{top:calc(152px + var(--st,0px) + var(--tut,0px))}
body.g-building #s-btns,body.g-building #s-tray{display:none!important}
#s-tray{position:fixed;right:calc(8px + var(--sr,0px));top:calc(202px + var(--st,0px) + var(--tut,0px));z-index:9;border-radius:18px;padding:6px;grid-template-columns:repeat(4,68px);gap:5px;box-sizing:border-box}
body.walk #s-tray.on{display:grid}
#s-tray button{height:60px;padding:4px 0;border-radius:12px;background:rgba(255,255,255,.08);color:var(--g-text,#fff);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:3px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#s-tray button:active{background:rgba(255,255,255,.24)}
#s-tray b{font-size:25px;line-height:1.1}#s-tray small{font:650 11px system-ui,sans-serif;opacity:.9}
#s-tray .wide{grid-column:1/-1;height:44px;font:700 14px system-ui,sans-serif}
#s-chat{position:fixed;left:calc(8px + var(--sl,0px));top:calc(8px + var(--st,0px));width:min(420px,calc(100vw - 16px - var(--sl,0px) - var(--sr,0px)));max-height:min(380px,calc(var(--vh,100vh) - 16px - var(--st,0px)));box-sizing:border-box;border-radius:18px;padding:0 10px 10px;z-index:12;flex-direction:column;gap:7px;font:14px/1.35 system-ui,sans-serif}
#s-chat.on{display:flex}
#s-chat h3{display:flex;justify-content:space-between;align-items:center;margin:0;padding:8px 0 0 4px;font-size:16px;flex:none}
#s-chat h3 button{width:36px;height:36px;padding:0;border-radius:50%;background:rgba(255,255,255,.18);color:#fff}
#s-chat .log{flex:1 1 auto;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 4px;-webkit-user-select:text;user-select:text}
#s-chat .log:empty::before{content:"Say hello to your friends. Only the people on this island see it.";opacity:.7}
.l{padding:2px 0;overflow-wrap:anywhere}
.l b{background:var(--c);color:#fff;border-radius:99px;padding:1px 8px;font-size:12px}
.l.note{opacity:.75;font-style:italic}
#s-chat .quick{display:flex;gap:6px;overflow-x:auto;flex:none;scrollbar-width:none}
#s-chat .quick button{flex:none;min-height:40px;padding:8px 13px;border-radius:99px;background:rgba(255,255,255,.16);color:#fff;font:650 13px system-ui,sans-serif}
#s-chat form{display:flex;gap:6px;flex:none;margin:0}
#s-chat input{flex:1;min-width:0;font:16px system-ui,sans-serif;padding:10px 12px;border-radius:12px;border:0;background:rgba(255,255,255,.93);color:#222;-webkit-user-select:text;user-select:text}
#s-chat .go{padding:0 16px;min-height:44px;border-radius:12px;background:#f0b44a;color:#2a1a08;font:700 14px system-ui,sans-serif}
#s-feed{position:fixed;left:calc(10px + var(--sl,0px));bottom:calc(16px + var(--sb,0px));max-width:min(340px,58vw);z-index:4;pointer-events:none;display:flex;flex-direction:column;align-items:flex-start;gap:4px;font:14px/1.3 system-ui,sans-serif;color:#fff}
body.h-sea:not(.touchy) #s-feed{bottom:calc(96px + var(--sb,0px))}
/* (over the walking stick; held sideways, between the thumbs) */
body.touchy #s-feed{bottom:calc(196px + var(--sb,0px))}
@media (max-height:500px){body.touchy #s-feed{left:50%;translate:-50% 0;max-width:min(340px,40vw);bottom:calc(10px + var(--sb,0px))}}
#s-feed .l{background:rgba(14,28,37,.72);border-radius:12px;padding:5px 10px;transition:opacity .6s}
#s-feed .l.old{opacity:0}
#s-over{position:fixed;inset:0;pointer-events:none;z-index:4;overflow:hidden}
#s-over .b{position:absolute;left:0;top:0;width:max-content;max-width:min(230px,70vw);display:flex;flex-direction:column;align-items:center;gap:3px;padding-bottom:4px}
#s-over i{font-style:normal;font-size:38px;line-height:1.1;filter:drop-shadow(0 2px 4px #0006)}
#s-over i:empty,#s-over span:empty{display:none}
#s-over i.pop{animation:spop .35s ease-out}@keyframes spop{0%{transform:scale(.2)}70%{transform:scale(1.25)}}
#s-over span{background:#fffaf0;color:#2a2018;border-radius:14px;border-bottom:3px solid var(--c);padding:6px 11px;font:600 14px/1.3 system-ui,sans-serif;text-align:center;overflow-wrap:anywhere;box-shadow:0 3px 10px rgba(0,0,0,.25);display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:4;overflow:hidden}
/* a phone held sideways: the two buttons in a row, the emotes in two long rows */
@media (max-height:500px){
  #s-btns,body.h-sea #s-btns{flex-direction:row;right:calc(8px + var(--sr,0px));top:calc(100px + var(--st,0px))}
  #s-btns button{width:40px;height:40px}
  body.g-tut #s-btns{display:none!important}
  #s-tray{grid-template-columns:repeat(8,62px);top:calc(146px + var(--st,0px))}
  #s-tray button{height:54px}
}
@media (prefers-reduced-motion:reduce){#s-over i.pop{animation:none}}
`;
