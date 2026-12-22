/**
 * Emotes: short gestures the player picks from the 😊 tray (or a controller's d-pad), done by their character and shown
 * as an emoji over the head. This file is the list, the timing and the poses' clock; the poses themselves are in
 * character.ts (`emotePose`), the tray and the emoji in social.ts. An emote travels to friends online inside the
 * character's pose state (`AvatarState.emote`), so it needs no message of its own.
 *
 * `arms`: only the arms, head and chest move, so it can be done walking, sitting or at the helm. `body`: the whole
 * body, so only standing still; walking off ends it. `loop`: goes on until you move. Where the hands are busy (carrying,
 * fishing, cooking, asleep) just the emoji shows.
 */
import type { AvatarState } from "./character";

export const EMOTES = [
  { id: "wave", icon: "👋", name: "Wave", secs: 2.4, kind: "arms", sound: "pop" },
  { id: "cheer", icon: "🎉", name: "Cheer", secs: 2.4, kind: "arms", sound: "done" },
  { id: "clap", icon: "👏", name: "Clap", secs: 2.4, kind: "arms", sound: "clap" },
  { id: "laugh", icon: "😂", name: "Laugh", secs: 2.6, kind: "arms", sound: "pop" },
  { id: "dance", icon: "💃", name: "Dance", secs: 3, kind: "body", loop: true, sound: "pop" },
  { id: "sit", icon: "🧘", name: "Sit", secs: 2, kind: "body", loop: true, sound: "rustle" },
  { id: "point", icon: "👉", name: "Look!", secs: 2.6, kind: "arms", sound: "pop" },
  { id: "love", icon: "❤️", name: "Love", secs: 2.4, kind: "arms", sound: "pop" },
  { id: "yes", icon: "👍", name: "Yes", secs: 2, kind: "arms", sound: "pop" },
  { id: "no", icon: "👎", name: "No", secs: 2, kind: "arms", sound: "pop" },
  { id: "shrug", icon: "🤷", name: "Shrug", secs: 2, kind: "arms", sound: "pop" },
  { id: "think", icon: "🤔", name: "Hmm", secs: 3, kind: "arms", sound: "pop" },
  { id: "bow", icon: "🙇", name: "Bow", secs: 2.2, kind: "body", sound: "rustle" },
  { id: "salute", icon: "⚓", name: "Aye aye", secs: 2, kind: "arms", sound: "pop" },
  { id: "sad", icon: "😢", name: "Sad", secs: 3, kind: "arms", sound: "pop" },
  { id: "sleepy", icon: "🥱", name: "Sleepy", secs: 3, kind: "arms", sound: "pop" },
] as const satisfies readonly { id: string; icon: string; name: string; secs: number; kind: "arms" | "body"; loop?: boolean; sound: string }[];
export type EmoteId = (typeof EMOTES)[number]["id"];
export type Emote = { id: EmoteId; icon: string; name: string; secs: number; kind: "arms" | "body"; loop?: boolean; sound: string };
const BY_ID = new Map<string, Emote>(EMOTES.map((e) => [e.id, e]));
export const emoteOf = (id: unknown): Emote | undefined => BY_ID.get(String(id));

/** what the character is doing leaves its arms free */
const FREE = new Set<AvatarState["act"]>(["stand", "walk", "sit", "helm", "row", "air"]);
/** the emote this pose state really shows on the body (null: none, or only the emoji over the head) */
export function shownEmote(s: AvatarState): Emote | null {
  const e = s.emote && emoteOf(s.emote.id);
  if (!e || s.carry || !(FREE.has(s.act) || (s.act === "swim" && (s.speed ?? 0) < 0.3))) return null;
  return e.kind === "arms" || (s.act === "stand" && !s.frame) ? e : null;
}

/** a looping emote's clock stops here (its pose moves on the character's own clock), so a friend sitting still sends nothing new */
const LOOP_T = 1;
/** one player's emote in progress */
export class Emoter {
  private now: { id: EmoteId; t: number } | null = null; private age = 0;
  start(id: EmoteId) { this.now = { id, t: 0 }; this.age = 0; }
  stop() { this.now = null; }
  get id() { return this.now?.id ?? null; }
  /** move the emote on and put it in this frame's pose state; using a tool ends it, and walking off ends a whole-body one */
  step(dt: number, s: AvatarState): AvatarState {
    const n = this.now; if (!n) return s;
    const e = emoteOf(n.id)!;
    n.t += dt; this.age += dt;
    const settled = this.age > 0.6; // (picked while still coming to a stop: it waits for that)
    if (e.loop) n.t = Math.min(n.t, LOOP_T);
    if (n.t >= e.secs || (s.tool && s.tool.t > 0) || (e.kind === "body" && settled && ((s.speed ?? 0) > 0.4 || (e.loop && s.act !== "stand")))) { this.now = null; return s; }
    return { ...s, emote: { id: n.id, t: n.t } };
  }
}
