// Chat between the people in an online game played together. There is no chat anywhere else: not
// in the menus, not with strangers. Messages travel only over the game's own connection, through
// the host, to the players in that game; nothing is stored once the game is over.

import { SEATS } from "../game/content";
import { allied, type PlayerId, type Sim } from "../game/sim";

export type Line = { from: number; text: string; to: "all" | "allies" };

/** quick messages for one tap on a phone */
const QUICK = ["Hi!", "Good luck!", "Attack!", "Help!", "Wait", "On my way", "Need food", "Need wood", "Need gold", "Nice!", "Good game", "😂"];
/** the longest message */
export const LONGEST = 120;

type Hooks = { sim: () => Sim; me: () => PlayerId; send: (text: string, to: "all" | "allies") => void };
let hooks: Hooks | null = null;
const log: (Line & { at: number })[] = [];
let unread = 0;
let open = false;
let to: "all" | "allies" = "all";
let muted = false;

const css = `
#mid #chatbtn{position:relative;padding:0 10px;font-size:15px;line-height:1}
#chatbtn b{position:absolute;top:-5px;right:-6px;min-width:17px;height:17px;border-radius:9px;background:#d4503f;color:#fff;font:700 11px/17px system-ui,sans-serif;text-align:center;padding:0 4px}
#chatfeed{position:fixed;left:50%;transform:translateX(-50%);top:40px;z-index:4;display:flex;flex-direction:column;align-items:center;gap:4px;width:min(58vw,420px);pointer-events:none}
#chatfeed div{background:#17130fe0;border:1px solid #84694a;border-radius:10px;padding:4px 10px;font-size:13.5px;line-height:1.3;color:#f4ead2;animation:chatin .2s ease-out;overflow-wrap:anywhere}
#chatfeed div.gone{opacity:0;transition:opacity .6s}
@keyframes chatin{from{transform:translateY(-6px);opacity:0}}
#chatbox{position:fixed;z-index:5;left:50%;bottom:0;transform:translateX(-50%);width:min(520px,100vw);max-height:min(70vh,520px);display:flex;flex-direction:column;gap:7px;background:#1c1610f5;border:1px solid #84694a;border-bottom:none;border-radius:14px 14px 0 0;padding:10px 10px calc(10px + env(safe-area-inset-bottom));box-shadow:0 -6px 24px #000a;touch-action:pan-y}
#chatbox[hidden],#chatfeed[hidden],#chatbtn[hidden]{display:none}
#chatbox header{display:flex;align-items:center;gap:8px;font:700 16px Georgia,serif;color:#ffd98a}
#chatbox header span{flex:1}
#chatbox header button{height:30px;padding:0 10px;font:600 12px system-ui,sans-serif}
#chatbox .log{flex:1;min-height:60px;overflow:auto;display:flex;flex-direction:column;gap:3px;font-size:14px;line-height:1.35;padding:2px;-webkit-user-select:text;user-select:text}
#chatbox .log p{margin:0;overflow-wrap:anywhere}
#chatbox .log p.none{color:#a99c80;font-size:13px}
#chatbox .quick{display:flex;flex-wrap:wrap;gap:5px}
#chatbox .quick button{height:30px;padding:0 9px;font-size:13px}
#chatbox form{display:flex;gap:6px}
#chatbox input{flex:1;min-width:0;font:inherit;font-size:16px;color:#f4ead2;background:#251d15;border:1px solid #7b6444;border-radius:8px;padding:8px 10px;-webkit-user-select:text;user-select:text;touch-action:auto}
#chatbox form button{padding:0 16px;font-weight:700}
#chatbox .to button.on{background:linear-gradient(#6a8f3e,#476528);border-color:#8fbf5a}
#chatbox .note{font-size:11.5px;color:#a99c80;margin:0}
`;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, unknown> = {}): HTMLElementTagNameMap[K] => Object.assign(document.createElement(tag), props);

let btn: HTMLButtonElement;
let feed: HTMLDivElement;
let box: HTMLDivElement;
let list: HTMLDivElement;
let toRow: HTMLDivElement;
let input: HTMLInputElement;
let muteBtn: HTMLButtonElement;

/** who said it, in their colour */
function who(from: number) {
  const sim = hooks!.sim();
  if (from < 0) return `<b style="color:#c9bda0">Game</b>`;
  const mine = from === hooks!.me();
  const color = SEATS[sim.lead[from] ?? from]?.main ?? "#f4ead2";
  return `<b style="color:${color}">${mine ? "You" : SEATS[from]?.name ?? "?"}</b>`;
}

const safe = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function lineHtml(l: Line) {
  return `${who(l.from)}${l.to === "allies" ? ` <i style="color:#8fd16a;font-style:normal">(allies)</i>` : ""}: ${safe(l.text)}`;
}

/** whether there is anyone on this player's side to talk to apart from the rest */
function hasAllies() {
  const sim = hooks!.sim();
  const me = hooks!.me();
  const people = sim.count + sim.partners;
  for (let p = 0; p < people; p++) if (p !== me && !sim.ai[p] && allied(sim, me, p)) return true;
  return false;
}

function drawLog() {
  list.innerHTML = log.length ? log.map((l) => `<p>${lineHtml(l)}</p>`).join("") : `<p class="none">Messages go only to the players in this game.</p>`;
  list.scrollTop = list.scrollHeight;
}

function drawTo() {
  const allies = hasAllies();
  toRow.hidden = !allies;
  if (!allies) to = "all";
  for (const b of toRow.querySelectorAll("button")) b.classList.toggle("on", b.dataset.to === to);
}

function drawButton() {
  btn.innerHTML = `💬${unread ? `<b>${unread > 9 ? "9+" : unread}</b>` : ""}`;
}

function say(text: string) {
  const t = clean(text);
  if (!t || !hooks) return;
  hooks.send(t, to);
}

/** A message as it may be sent: one line, not too long, no hidden characters. */
export function clean(text: unknown) {
  return String(text ?? "").replace(/[\u0000-\u001f\u007f​-‏‪-‮⁦-⁩]/g, " ").replace(/\s+/g, " ").trim().slice(0, LONGEST);
}

export function setChatOpen(on: boolean) {
  open = on;
  box.hidden = !on;
  if (on) {
    unread = 0;
    drawButton();
    drawTo();
    drawLog();
  } else input.blur();
}

/** Sets up the chat once; it shows only when chatShown(true) says an online game is on. */
export function initChat(h: Hooks) {
  hooks = h;
  document.head.append(el("style", { textContent: css }));
  btn = el("button", { type: "button", id: "chatbtn", hidden: true });
  btn.setAttribute("aria-label", "Chat with the players in this game");
  btn.title = "Chat (Enter)";
  btn.addEventListener("click", () => setChatOpen(!open));
  document.getElementById("mid")?.append(btn);
  drawButton();
  feed = el("div", { id: "chatfeed", hidden: true });
  box = el("div", { id: "chatbox", hidden: true });
  const head = el("header");
  head.append(el("span", { textContent: "Chat" }));
  muteBtn = el("button", { type: "button", textContent: "Hide pop-ups" });
  muteBtn.addEventListener("click", () => {
    muted = !muted;
    muteBtn.textContent = muted ? "Show pop-ups" : "Hide pop-ups";
    if (muted) feed.replaceChildren();
  });
  const close = el("button", { type: "button", textContent: "Close" });
  close.addEventListener("click", () => setChatOpen(false));
  head.append(muteBtn, close);
  list = el("div", { className: "log" });
  toRow = el("div", { className: "quick to" });
  for (const [k, label] of [["all", "To everyone"], ["allies", "To allies only"]] as const) {
    const b = el("button", { type: "button", textContent: label });
    b.dataset.to = k;
    b.addEventListener("click", () => {
      to = k;
      drawTo();
    });
    toRow.append(b);
  }
  const quick = el("div", { className: "quick" });
  for (const q of QUICK) {
    const b = el("button", { type: "button", textContent: q });
    b.addEventListener("click", () => say(q));
    quick.append(b);
  }
  const form = el("form");
  input = el("input", { type: "text", maxLength: LONGEST, placeholder: "Say something…" });
  input.enterKeyHint = "send";
  input.autocomplete = "off";
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") setChatOpen(false);
    e.stopPropagation();
  });
  const go = el("button", { type: "submit", textContent: "Send" });
  form.append(input, go);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    say(input.value);
    input.value = "";
  });
  box.append(head, list, toRow, quick, form, el("p", { className: "note", textContent: "Only the players in this game see these, and only while it lasts." }));
  document.body.append(feed, box);
  // on a computer, Enter opens the chat
  addEventListener("keydown", (e) => {
    if (btn.hidden || e.key !== "Enter" || (e.target as Element).closest?.("input,textarea,select")) return;
    e.preventDefault();
    setChatOpen(true);
    input.focus();
  });
}

/** Shows the chat button (in an online game) or takes it all away (anywhere else), forgetting what was said. */
export function chatShown(on: boolean) {
  if (!btn || on === !btn.hidden) return;
  btn.hidden = !on;
  feed.hidden = !on;
  if (!on) {
    setChatOpen(false);
    log.length = 0;
    unread = 0;
    feed.replaceChildren();
    drawButton();
  }
}

/** A message has come (or one of ours has gone round): into the log, and up on screen for a moment. */
export function chatHeard(l: Line) {
  if (!btn || btn.hidden) return;
  log.push({ ...l, at: Date.now() });
  if (log.length > 60) log.shift();
  if (open) drawLog();
  else if (l.from !== hooks!.me()) {
    unread++;
    drawButton();
  }
  if (muted || (open && l.from === hooks!.me())) return;
  const d = el("div", { innerHTML: lineHtml(l) });
  feed.append(d);
  while (feed.children.length > 4) feed.firstElementChild!.remove();
  setTimeout(() => d.classList.add("gone"), 7000);
  setTimeout(() => d.remove(), 7700);
}
