/**
 * The realm's soundtrack: lo-fi medieval, made in code as it plays (no music files, so nothing more to download).
 *
 * The tunes are original, in the old church modes (Dorian, Mixolydian, Aeolian), sung by a wooden recorder, a harp or a
 * lute, with now and then a second voice under them as the old singers did. The chords under them are lo-fi's (sevenths
 * and ninths), on a lute, with a fiddle's long notes, a gut-string bass, and a lazy swung beat on a big soft drum, a
 * hand drum and a jingle. All of it goes through a worn tape: the highs rolled off, a little warmth, the pitch
 * wandering slowly, hiss and crackle.
 *
 *  - Day (6:00 to 20:30, fair weather): "Market Morning", "The Long Cart Road", "The Mill Wheel", in turn.
 *  - Night: "Embers", then "Rain on the Thatch". Rain, fog and storms: "Rain on the Thatch".
 *
 * Each piece ends with a rest, so there is room for the birds and the lake. When the hour or the weather turns, the
 * piece being played stops at the end of its part, never in mid-phrase.
 *
 * It is light on a phone: plucked strings and drums are worked out once into short samples (a string every three
 * semitones, played a little faster or slower for the notes between), at most one in each tick, before the piece that
 * needs them begins.
 */
import { audio } from "../game/audio";
import { pluck, type Soundtrack } from "../game/music";

type Mood = "day" | "night" | "rain";
type Str = "lute" | "harp" | "bass";
type Lead = "recorder" | "harp" | "lute";
type Drum = "kick" | "slap" | "jingle" | "tap";
/** one bar: its chord, and the tune as [note, length in quavers] */
export type Bar = { ch: string; mel: [number | null, number][] };
/** a part: its bars, who sings, and what plays under them (beat: 0 none, 1 the big drum alone, 2 all of it) */
type Part = { bars: Bar[]; lead?: Lead; second?: boolean; pad?: boolean; bass?: boolean; beat?: 0 | 1 | 2; vol?: number };
/** `six`: in 6/8, else in 4/4; `swing`: how late the off quavers come (of a quaver); `rest`: seconds of quiet after it */
export type Piece = { name: string; bpm: number; six?: boolean; swing: number; comp: "strum" | "roll"; parts: Part[]; rest: number };

const PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (s: string) => PC[s[0]!]! + (s[1] === "#" ? 1 : s[1] === "b" ? -1 : 0);
const midi = (n: string) => 12 * (Number(n.slice(-1)) + 1) + pitch(n);
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** the chords' notes above the root */
const KIND: Record<string, number[]> = { "": [0, 4, 7], add9: [0, 4, 7, 14], maj7: [0, 4, 7, 11], m: [0, 3, 7], m7: [0, 3, 7, 10], m9: [0, 3, 10, 14] };
export const chord = (c: string) => { const m = /^([A-G][#b]?)(.*)$/.exec(c)!; return { root: pitch(m[1]!), notes: KIND[m[2]!]! }; };
/** the chord in the lute's middle (G3 to F#4), low to high; the bass's root (E2 to D#3) */
const voiced = (c: string) => { const { root, notes } = chord(c); return notes.map((i) => 55 + ((root + i - 7 + 24) % 12)).sort((a, b) => a - b); };
const rootOf = (c: string) => 40 + ((chord(c).root + 8) % 12);

/** bars written "chord | note:quavers …", r a rest */
const bars = (...lines: string[]): Bar[] => lines.map((l) => {
  const [ch, mel] = l.split("|");
  return { ch: ch!.trim(), mel: mel!.trim().split(/\s+/).map((s) => { const [n, d] = s.split(":"); return [n === "r" ? null : midi(n!), Number(d)]; }) };
});

// ── "Market Morning": D Dorian ──
const MARKET_A = bars("Dm9 | A4:1 D5:2 E5:1 F5:2 E5:1 D5:1", "Gadd9 | B4:2 D5:1 E5:1 D5:4", "Dm9 | A4:1 D5:2 E5:1 F5:1 G5:1 A5:2", "Cmaj7 | G5:3 E5:1 C5:2 r:2",
  "Fmaj7 | A5:2 G5:1 F5:1 C5:2 F5:2", "Em7 | E5:2 G5:1 E5:1 B4:2 D5:2", "Am7 | C5:2 B4:1 A4:1 E5:2 C5:2", "Dm9 | D5:5 r:3");
const MARKET_B = bars("Fmaj7 | C5:1 F5:2 G5:1 A5:3 G5:1", "Cadd9 | E5:2 G5:2 C5:3 r:1", "Dm9 | F5:1 E5:1 D5:2 A4:3 C5:1", "Am7 | C5:2 B4:1 A4:1 G4:2 A4:2",
  "Gadd9 | B4:1 D5:2 G5:1 A5:1 G5:1 D5:2", "Dm9 | A4:2 D5:1 E5:1 F5:4", "Em7 | G5:2 E5:1 D5:1 B4:2 D5:2", "Am7 | E5:4 C5:1 B4:1 A4:2");
// ── "The Long Cart Road": G Mixolydian ──
const ROAD_A = bars("Gadd9 | D5:3 B4:1 G4:2 A4:1 B4:1", "Fmaj7 | C5:3 A4:1 F4:2 A4:2", "Cadd9 | G4:1 C5:2 D5:1 E5:3 D5:1", "Gadd9 | B4:2 D5:5 r:1",
  "Em7 | E5:2 D5:1 B4:1 G4:2 B4:2", "Dm7 | D5:2 C5:1 A4:1 F4:2 A4:2", "Fmaj7 | C5:1 A4:1 C5:2 F5:2 E5:1 C5:1", "Gadd9 | D5:6 r:2");
const ROAD_B = bars("Cadd9 | E5:2 G5:1 E5:1 C5:3 D5:1", "Gadd9 | D5:2 B4:1 D5:1 G5:4", "Fmaj7 | F5:2 E5:1 C5:1 A4:3 C5:1", "Cadd9 | E5:5 r:3",
  "Am7 | C5:1 E5:2 D5:1 C5:2 A4:2", "Em7 | B4:2 G4:1 B4:1 E5:4", "Fmaj7 | F5:1 E5:1 C5:2 A4:2 C5:2", "Dm7 | D5:5 r:3");
// ── "The Mill Wheel": A Dorian, in 6/8, going round ──
const MILL_A = bars("Am7 | A4:2 C5:1 E5:2 D5:1", "Gadd9 | B4:2 D5:1 G5:3", "Am7 | E5:2 C5:1 A4:2 C5:1", "Em7 | B4:2 G4:1 B4:3",
  "Cmaj7 | C5:2 E5:1 G5:2 E5:1", "Gadd9 | D5:2 B4:1 G4:2 B4:1", "Dadd9 | F#5:2 E5:1 D5:2 A4:1", "Am7 | A4:5 r:1");
const MILL_B = bars("Em7 | G5:3 E5:2 D5:1", "Dadd9 | F#5:2 D5:1 A4:3", "Cmaj7 | E5:2 D5:1 C5:2 G4:1", "Gadd9 | B4:3 D5:3",
  "Am7 | C5:2 B4:1 A4:2 E5:1", "Dadd9 | D5:2 F#5:1 A5:2 F#5:1", "Em7 | G5:2 E5:1 B4:2 D5:1", "Am7 | A4:4 r:2");
// ── "Embers": E Aeolian, by the fire ──
const EMBERS_A = bars("Em7 | B4:4 E5:3 D5:1", "Cmaj7 | G5:4 E5:4", "Gadd9 | D5:3 B4:1 G4:4", "Dadd9 | A4:6 r:2",
  "Em7 | B4:4 G5:3 F#5:1", "Am7 | E5:3 C5:1 A4:4", "Cmaj7 | G4:2 B4:2 E5:4", "Bm7 | D5:3 B4:4 r:1");
const EMBERS_B = bars("Am7 | C5:4 E5:3 D5:1", "Em7 | B4:6 r:2", "Cmaj7 | E5:3 D5:1 C5:4", "Gadd9 | B4:4 D5:4",
  "Am7 | E5:4 A5:3 G5:1", "Em7 | G5:3 F#5:1 E5:4", "Dadd9 | F#5:2 E5:2 D5:2 A4:2", "Em7 | E5:6 r:2");
// ── "Rain on the Thatch": D Aeolian ──
const RAIN_A = bars("Dm9 | F5:3 E5:1 D5:2 A4:2", "Bbmaj7 | D5:3 F5:1 D5:2 Bb4:2", "Fmaj7 | C5:2 A4:2 F5:4", "Cadd9 | E5:3 D5:1 C5:3 r:1",
  "Gm7 | D5:2 Bb4:1 D5:1 G5:3 F5:1", "Dm9 | F5:2 E5:1 D5:1 A4:4", "Bbmaj7 | Bb4:2 D5:2 F5:3 D5:1", "Am7 | C5:2 E5:2 A4:3 r:1");
const RAIN_B = bars("Bbmaj7 | D5:2 F5:2 A5:3 G5:1", "Cadd9 | G5:3 E5:1 C5:4", "Am7 | E5:2 C5:1 E5:1 A5:4", "Dm9 | F5:3 E5:1 D5:4",
  "Gm7 | Bb4:2 D5:1 G5:1 F5:2 D5:2", "Fmaj7 | C5:2 F5:1 A5:1 C5:2 F5:2", "Bbmaj7 | D5:3 F5:1 Bb4:4", "Cadd9 | E5:2 D5:1 C5:1 G4:3 r:1");
/** the last bar of a piece: its home chord and note, held */
const home = (ch: string, note: string, n = 8) => bars(`${ch} | ${note}:${n}`);

const MARKET: Piece = { name: "Market Morning", bpm: 75, swing: 0.2, comp: "strum", rest: 22, parts: [
  { bars: MARKET_A.slice(0, 4), vol: 0.85 },
  { bars: MARKET_A, lead: "recorder", bass: true, beat: 2 },
  { bars: MARKET_B, lead: "harp", bass: true, beat: 2, pad: true },
  { bars: MARKET_A, lead: "recorder", second: true, bass: true, beat: 2, pad: true },
  { bars: MARKET_B.slice(0, 4), lead: "lute", pad: true, vol: 0.85 },
  { bars: MARKET_B.slice(4), lead: "harp", bass: true, beat: 1, pad: true },
  { bars: MARKET_A, lead: "recorder", second: true, bass: true, beat: 2, pad: true },
  { bars: home("Dm9", "D5"), lead: "harp", bass: true, pad: true, vol: 0.8 },
] };
const ROAD: Piece = { name: "The Long Cart Road", bpm: 68, swing: 0.24, comp: "roll", rest: 26, parts: [
  { bars: ROAD_A.slice(0, 4), pad: true, vol: 0.85 },
  { bars: ROAD_A, lead: "harp", bass: true, beat: 1 },
  { bars: ROAD_A, lead: "recorder", bass: true, beat: 2, pad: true },
  { bars: ROAD_B, lead: "harp", second: true, bass: true, beat: 2, pad: true },
  { bars: ROAD_A, lead: "recorder", second: true, bass: true, beat: 2, pad: true },
  { bars: ROAD_B.slice(4), lead: "lute", pad: true, vol: 0.85 },
  { bars: home("Gadd9", "G4"), lead: "harp", bass: true, pad: true, vol: 0.8 },
] };
const MILL: Piece = { name: "The Mill Wheel", bpm: 58, six: true, swing: 0, comp: "roll", rest: 24, parts: [
  { bars: MILL_A.slice(0, 4), vol: 0.85 },
  { bars: MILL_A, lead: "lute", bass: true, beat: 1 },
  { bars: MILL_B, lead: "recorder", bass: true, beat: 2, pad: true },
  { bars: MILL_A, lead: "harp", second: true, bass: true, beat: 2 },
  { bars: MILL_B, lead: "recorder", second: true, bass: true, beat: 2, pad: true },
  { bars: MILL_A, lead: "harp", pad: true, vol: 0.85 },
  { bars: MILL_B, lead: "recorder", second: true, bass: true, beat: 2, pad: true },
  { bars: home("Am7", "A4", 6), lead: "harp", bass: true, pad: true, vol: 0.8 },
] };
const EMBERS: Piece = { name: "Embers", bpm: 58, swing: 0.14, comp: "roll", rest: 34, parts: [
  { bars: EMBERS_A.slice(0, 4), pad: true, vol: 0.75 },
  { bars: EMBERS_A, lead: "harp", bass: true, pad: true, vol: 0.85 },
  { bars: EMBERS_B, lead: "recorder", bass: true, beat: 1, pad: true, vol: 0.85 },
  { bars: EMBERS_A, lead: "lute", second: true, bass: true, beat: 1, pad: true, vol: 0.85 },
  { bars: EMBERS_B.slice(4), lead: "harp", pad: true, vol: 0.75 },
  { bars: home("Em7", "E5"), bass: true, pad: true, vol: 0.7 },
] };
const RAIN: Piece = { name: "Rain on the Thatch", bpm: 64, swing: 0.22, comp: "strum", rest: 28, parts: [
  { bars: RAIN_A.slice(0, 4), pad: true, vol: 0.8 },
  { bars: RAIN_A, lead: "lute", bass: true, beat: 1, pad: true, vol: 0.9 },
  { bars: RAIN_B, lead: "recorder", bass: true, beat: 2, pad: true, vol: 0.9 },
  { bars: RAIN_A, lead: "harp", second: true, bass: true, beat: 2, pad: true, vol: 0.9 },
  { bars: RAIN_B.slice(0, 4), lead: "recorder", pad: true, vol: 0.8 },
  { bars: RAIN_B.slice(4), lead: "recorder", second: true, bass: true, beat: 1, pad: true, vol: 0.85 },
  { bars: home("Dm9", "D5"), lead: "harp", bass: true, pad: true, vol: 0.75 },
] };
export const PIECES: Piece[] = [MARKET, ROAD, MILL, EMBERS, RAIN];
const SET: Record<Mood, Piece[]> = { day: [MARKET, ROAD, MILL], night: [EMBERS, RAIN], rain: [RAIN] };

/** the beat, on each quaver of a bar (halves are semiquavers): [when, what, how hard] */
const BEAT: Record<"four" | "six", [number, Drum, number][]> = {
  four: [[0, "kick", 1], [3, "kick", 0.5], [5, "kick", 0.8], [2, "slap", 0.8], [6, "slap", 0.9], [3.5, "tap", 0.3], [7.5, "tap", 0.35],
    [0, "jingle", 0.5], [1, "jingle", 0.3], [2, "jingle", 0.55], [3, "jingle", 0.3], [4, "jingle", 0.5], [5, "jingle", 0.3], [6, "jingle", 0.55], [7, "jingle", 0.4]],
  six: [[0, "kick", 1], [5, "kick", 0.45], [3, "slap", 0.8], [2, "tap", 0.35], [4.5, "tap", 0.22],
    [0, "jingle", 0.45], [2, "jingle", 0.35], [3, "jingle", 0.55], [5, "jingle", 0.35]],
};

/** the samples' rate: the tape rolls off everything above it anyway, and it halves the work and the memory */
const SR = 24000;
const STRING: Record<Str, { secs: number; t60: number; damp: number; soft: number; pick: number; vol: number }> = {
  lute: { secs: 1.9, t60: 1.9, damp: 0.42, soft: 0.6, pick: 0.2, vol: 1.05 },
  harp: { secs: 2.8, t60: 3.4, damp: 0.32, soft: 0.7, pick: 0.42, vol: 1.1 },
  bass: { secs: 1.8, t60: 2.4, damp: 0.5, soft: 0.8, pick: 0.35, vol: 0.62 },
};
/** the sampled string nearest to a note */
const near = (m: number) => Math.round(m / 3) * 3;
const DRUMS: Drum[] = ["kick", "slap", "jingle", "tap"];
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

function string(kind: Str, m: number) {
  const o = STRING[kind], f = hz(m), y = pluck(SR, kind === "lute" ? f * 1.0014 : f, o.secs, o);
  if (kind === "lute") { const z = pluck(SR, f * 0.9986, o.secs, { ...o, pick: 0.24 }); for (let i = 0; i < y.length; i++) y[i] = (y[i]! + z[i]!) * 0.5; } // (a lute's strings go in pairs)
  // (as loud as each other by how they ring, not by the pick's click, and the click itself held back)
  let e = 0; const n = SR * 0.4; for (let i = 0; i < n; i++) e += y[i]! * y[i]!;
  const k = 0.2 / Math.sqrt(e / n);
  for (let i = 0; i < y.length; i++) y[i] = Math.tanh(y[i]! * k * 1.2) / 1.2;
  return y;
}
function drum(kind: Drum) {
  const n = Math.floor(SR * { kick: 0.5, slap: 0.3, jingle: 0.16, tap: 0.12 }[kind]), y = new Float32Array(n);
  let lp = 0, lp2 = 0, ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, w = Math.random() * 2 - 1, on = Math.min(1, t / 0.002), off = Math.min(1, (n - i) / (SR * 0.02));
    const skin = (f: number, drop: number, fall: number) => { ph += (2 * Math.PI * (f + drop * Math.exp(-t * 38))) / SR; return Math.sin(ph) * Math.exp(-t * fall); };
    let v: number;
    if (kind === "kick") { lp += (w - lp) * 0.1; v = skin(52, 75, 9) + lp * 0.8 * Math.exp(-t * 70); }
    else if (kind === "slap") { lp += (w - lp) * 0.42; lp2 += (lp - lp2) * 0.07; v = skin(178, 60, 22) * 0.45 + (lp - lp2) * (0.85 * Math.exp(-t * 26) + 0.25 * Math.exp(-t * 11)); }
    else if (kind === "tap") { lp += (w - lp) * 0.3; v = skin(290, 40, 45) * 0.6 + lp * 0.35 * Math.exp(-t * 60); }
    else { lp += (w - lp) * 0.55; v = (w - lp) * 0.6 * Math.exp(-t * 34) + (Math.sin(t * 2 * Math.PI * 6870) + Math.sin(t * 2 * Math.PI * 8130)) * 0.1 * Math.exp(-t * 26); }
    y[i] = v * on * off;
  }
  return y;
}

/** a tune's second voice: the chord's note a third or more under it (null: none near) */
function under(m: number, ch: string) {
  const { root, notes } = chord(ch), set = new Set(notes.map((i) => (root + i) % 12));
  for (let d = 3; d <= 9; d++) if (set.has((m - d) % 12)) return m - d;
  return null;
}
/** the samples a piece needs, in the order it needs them */
function needs(p: Piece) {
  const out = new Set<string>(), add = (k: Str, m: number) => out.add(`${k} ${near(m)}`);
  for (const part of p.parts) {
    if (part.beat) for (const d of DRUMS) out.add(d);
    for (const b of part.bars) {
      for (const m of voiced(b.ch)) add("lute", m);
      if (part.bass) { add("bass", rootOf(b.ch)); add("bass", fifth(rootOf(b.ch))); }
      if (part.lead === "harp" || part.lead === "lute") for (const [m] of b.mel) if (m !== null) add(part.lead, m);
      if (part.second) for (const [m] of b.mel) { const u = m === null ? null : under(m, b.ch); if (u !== null) add("harp", u); }
    }
  }
  return out;
}
/** the fifth nearest to a bass note: over it, or under it when that is too high */
const fifth = (m: number) => (m + 7 > 50 ? m - 5 : m + 7);

export class RealmMusic implements Soundtrack {
  private ctx: BaseAudioContext | null = null;
  private mix!: GainNode; private under!: GainNode; private send!: GainNode; private pads!: GainNode; private level!: GainNode; private dust!: GainNode;
  private vib!: OscillatorNode;
  private pipe!: PeriodicWave; private bow!: PeriodicWave;
  private samples = new Map<string, AudioBuffer>();
  private todo: string[] = [];
  private want: Mood = "day"; private mood: Mood = "day";
  private turn: Record<Mood, number> = { day: 0, night: 0, rain: 0 };
  private piece!: Piece; private part = 0; private bar = 0; private next = 0;
  private hush = 1;

  /** `into`: play there and not into the game (to render a piece to a file: then `only` says which) */
  start(ctx: BaseAudioContext, into?: AudioNode, only?: Piece) {
    if (this.ctx) return;
    this.ctx = ctx;
    const gain = (v: number) => { const g = ctx.createGain(); g.gain.value = v; return g; };
    const filter = (type: BiquadFilterType, f: number, q = 0.7, db = 0) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.gain.value = db; return b; };
    // the tape: warmth, the highs and the deepest lows gone, and the pitch wandering (a delay that sways, slow and quick)
    this.mix = gain(0.9); this.level = gain(1);
    const warm = ctx.createWaveShaper(), curve = new Float32Array(1025);
    for (let i = 0; i < 1025; i++) { const x = i / 512 - 1; curve[i] = Math.tanh(1.5 * x) / 1.5; }
    warm.curve = curve;
    const sway = ctx.createDelay(0.1); sway.delayTime.value = 0.02;
    for (const [f, amt] of [[0.43, 0.0011], [5.3, 0.00004]] as const) { const o = ctx.createOscillator(); o.frequency.value = f; const g = gain(amt); o.connect(g).connect(sway.delayTime); o.start(); }
    this.mix.connect(warm).connect(filter("highpass", 45)).connect(filter("peaking", 260, 0.8, 1.5)).connect(filter("lowpass", 4800, 0.6)).connect(sway).connect(this.level);
    this.level.connect(into ?? audio.bus("music"));
    // a small stone room, its own (the game's room does not follow the music slider)
    const room = ctx.createConvolver(), n = Math.floor(ctx.sampleRate * 1.5), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += (Math.random() * 2 - 1 - lp) * (0.5 - 0.4 * t); d[i] = lp * Math.pow(1 - t, 3); } }
    room.buffer = ir; this.send = gain(0.3); this.send.connect(room).connect(this.mix);
    // the chords' bus dips a little under every beat of the big drum
    this.under = gain(1); this.under.connect(this.mix); this.under.connect(this.send);
    this.pads = gain(1); this.pads.connect(filter("lowpass", 1100)).connect(this.under);
    // hiss and crackle, under the music only
    const len = SR * 7, dust = ctx.createBuffer(1, len, SR), d = dust.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * 0.012;
    for (let k = 0; k < 60; k++) { const at = Math.floor(Math.random() * (len - 60)), v = 0.06 + 0.4 * Math.pow(Math.random(), 4), s = Math.random() < 0.5 ? -1 : 1; for (let i = 0; i < 40; i++) d[at + i] = d[at + i]! + s * v * Math.exp(-i / 5) * Math.cos(i * 0.9); }
    this.dust = gain(0); const loop = ctx.createBufferSource(); loop.buffer = dust; loop.loop = true; loop.connect(this.dust).connect(this.mix); loop.start();
    // the recorder's round tone and its shake; the fiddle's bowed one
    const wave = (h: number[]) => ctx.createPeriodicWave(new Float32Array(h.length), new Float32Array(h));
    this.pipe = wave([0, 1, 0.1, 0.2, 0.03, 0.05, 0.01]); this.bow = wave(Array.from({ length: 12 }, (_, i) => (i ? 1 / Math.pow(i, 1.3) : 0)));
    this.vib = ctx.createOscillator(); this.vib.frequency.value = 4.7; this.vib.start();
    this.mood = this.want; this.begin(only ?? this.pick(), ctx.currentTime + 0.4);
    if (into) { while (this.todo.length) this.make(this.todo.shift()!); return; }
    setInterval(() => this.tick(), 90);
  }

  /** follow the hour and the weather: quieter in a storm */
  follow(hour: number, weather: string, storm: number) {
    this.want = weather === "rain" || weather === "storm" || weather === "fog" ? "rain" : hour >= 20.5 || hour < 6 ? "night" : "day";
    const h = 1 - 0.5 * storm;
    if (this.ctx && Math.abs(h - this.hush) > 0.02) { this.hush = h; this.level.gain.setTargetAtTime(h, this.ctx.currentTime, 2); }
  }
  /** the next piece for the hour */
  private pick() { const s = SET[this.mood]; return s[this.turn[this.mood]++ % s.length]!; }
  private begin(p: Piece, at: number) {
    this.piece = p; this.part = this.bar = 0; this.next = at;
    this.todo = [...needs(p)].filter((k) => !this.samples.has(k));
  }
  /** seconds in a quaver (the beat is a crotchet, or a dotted one in 6/8) */
  private get q() { return 60 / this.piece.bpm / (this.piece.six ? 3 : 2); }

  private tick() {
    const ctx = this.ctx!, now = ctx.currentTime;
    if (ctx.state !== "running") { this.next = Math.max(this.next, now + 0.3); return; }
    if (this.todo.length) { this.make(this.todo.shift()!); this.next = Math.max(this.next, now + 0.3); return; }
    if (this.next < now) this.next = now + 0.2; // (came back from a pause)
    this.schedule(now + 0.5);
  }
  /** lay down every bar that starts before `until` (audio clock); false once a piece rendered to a file is over */
  schedule(until: number, once = false) {
    while (this.next < until) {
      const p = this.piece;
      if (this.bar >= p.parts[this.part]!.bars.length) {
        this.bar = 0; this.part++;
        const over = this.part >= p.parts.length;
        if (over && once) return false;
        if (over || this.want !== this.mood) {
          this.dust.gain.setTargetAtTime(0, this.next + 0.5, 1);
          const rest = this.want !== this.mood ? 5 : p.rest;
          this.mood = this.want; this.begin(this.pick(), this.next + rest);
          return true; // (its samples are made while it rests)
        }
      }
      if (!this.part && !this.bar) this.dust.gain.setTargetAtTime(0.6, this.next - 0.1 < this.ctx!.currentTime ? this.ctx!.currentTime : this.next - 0.1, 0.6);
      this.playBar(p.parts[this.part]!, this.next);
      this.next += this.q * (p.six ? 6 : 8); this.bar++;
    }
    return true;
  }

  private playBar(part: Part, t0: number) {
    const p = this.piece, q = this.q, b = part.bars[this.bar]!, v = part.vol ?? 1, n = p.six ? 6 : 8, last = this.bar === part.bars.length - 1, end = this.part === p.parts.length - 1;
    /** when a quaver of the bar falls: the off ones late, and nobody quite on time */
    const at = (i: number, loose = 0.008) => { const k = Math.floor(i / 2) * 2, x = i - k; return t0 + (k + (x <= 1 ? x * (1 + p.swing) : 1 + p.swing + (x - 1) * (1 - p.swing))) * q + Math.random() * loose; };
    // the lute's chord: strummed and answered, or rolled up and down
    const vc = voiced(b.ch);
    if (end) vc.forEach((m, i) => this.pluck("lute", m, t0 + i * 0.09, 0.42 * v, 3, -0.25));
    else if (p.comp === "strum") {
      vc.forEach((m, i) => this.pluck("lute", m, at(0) + i * 0.022, 0.4 * v, 3 * q, -0.25));
      vc.slice(1).forEach((m, i) => this.pluck("lute", m, at(3) + i * 0.014, 0.24 * v, 1.6 * q, -0.25));
      vc.slice(-2).forEach((m, i) => this.pluck("lute", m, at(6) + i * 0.014, 0.28 * v, 1.8 * q, -0.25));
    } else {
      const roll = p.six ? [0, 1, 2, vc.length - 1, 2, 1] : [0, 1, 2, vc.length - 1, 2, 1, 2, 1];
      roll.forEach((k, i) => this.pluck("lute", vc[Math.min(k, vc.length - 1)]!, at(i), (i % (n / 2) ? 0.25 : 0.38) * v, 3 * q, -0.25));
    }
    if (part.bass) {
      const r = rootOf(b.ch);
      this.pluck("bass", r, at(0), 0.8 * v, end ? 3 : (p.six ? 2.6 : 2.7) * q, 0);
      if (!end) { this.pluck("bass", p.six ? fifth(r) : r, at(3), 0.5 * v, 1.6 * q, 0); if (!p.six) this.pluck("bass", fifth(r), at(5), 0.62 * v, 2.4 * q, 0); }
    }
    if (part.pad) this.fiddles([rootOf(b.ch) + 12, ...vc.slice(-2)], t0, n * q, 0.03 * v);
    if (part.beat) for (const [i, d, k] of BEAT[p.six ? "six" : "four"]) {
      if (part.beat === 1 && d !== "kick" && d !== "jingle") continue;
      if (last && d !== "kick" && i >= n / 2 + 1) continue; // (the beat takes a breath at the end of a part)
      const t = at(i) + (d === "slap" ? 0.014 : 0);
      this.hit(d, t, k * v * (part.beat === 1 ? 0.75 : 1));
      if (d === "kick") { this.under.gain.setTargetAtTime(1 - 0.28 * k, t, 0.012); this.under.gain.setTargetAtTime(1, t + 0.09, 0.13); }
    }
    if (!part.lead) return;
    let i = 0;
    for (const [m, l] of b.mel) {
      if (m !== null) {
        const t = at(i, 0.012), d = l * q;
        if (part.lead === "recorder") this.recorder(m, t, d, 0.105 * v);
        else this.pluck(part.lead, m, t, 0.72 * v, d + 0.5, 0.2);
        const u = part.second && l >= 2 ? under(m, b.ch) : null;
        if (u !== null) this.pluck("harp", u, t + 0.02, 0.36 * v, d + 0.3, -0.05);
      }
      i += l;
    }
  }

  private make(key: string) {
    const [k, m] = key.split(" "), y = m ? string(k as Str, Number(m)) : drum(k as Drum), b = this.ctx!.createBuffer(1, y.length, SR);
    b.getChannelData(0).set(y); this.samples.set(key, b);
    return b;
  }
  private play(key: string, t: number, vol: number, rate: number, len: number, pan: number, into: AudioNode, wet: boolean) {
    const ctx = this.ctx!, buf = this.samples.get(key) ?? this.make(key), s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = rate; g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + len, 0.1);
    s.connect(g);
    let out: AudioNode = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); out = p; }
    out.connect(into); if (wet) out.connect(this.send);
    s.start(t); s.stop(t + len + 0.6);
  }
  private pluck(k: Str, m: number, t: number, vol: number, len: number, pan: number) {
    const chords = k === "lute" && pan < 0;
    this.play(`${k} ${near(m)}`, t, vol * STRING[k].vol * rnd(0.9, 1.08), Math.pow(2, (m - near(m)) / 12), len, pan, chords ? this.under : this.mix, !chords && k !== "bass");
  }
  private hit(d: Drum, t: number, vol: number) {
    this.play(d, t, vol * { kick: 0.4, slap: 0.62, jingle: 0.9, tap: 0.85 }[d] * rnd(0.88, 1.1), d === "kick" ? 1 : rnd(0.97, 1.03), 1, d === "jingle" ? 0.3 : d === "tap" ? -0.3 : 0, this.mix, d === "slap" || d === "tap");
  }
  /** a recorder's note: a soft start with a little breath in it, and a slow shake that comes in on long notes */
  private recorder(m: number, t: number, d: number, vol: number) {
    const ctx = this.ctx!, o = ctx.createOscillator(), g = ctx.createGain(), stop = t + d + 0.3;
    o.setPeriodicWave(this.pipe); o.frequency.value = hz(m); o.detune.setValueAtTime(-35, t); o.detune.setTargetAtTime(0, t, 0.03);
    if (d > 0.7) { const s = ctx.createGain(); s.gain.setValueAtTime(0, t); s.gain.setTargetAtTime(11, t + 0.35, 0.25); this.vib.connect(s).connect(o.detune); o.onended = () => this.vib.disconnect(s); }
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(vol, t, 0.028); g.gain.setTargetAtTime(vol * 0.8, t + 0.16, 0.3); g.gain.setTargetAtTime(0, t + d - 0.05, 0.045);
    o.connect(g).connect(this.mix); g.connect(this.send); o.start(t); o.stop(stop);
    const nb = this.samples.get("breath") ?? this.breath(), s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), bg = ctx.createGain();
    s.buffer = nb; f.type = "bandpass"; f.frequency.value = hz(m) * 2; f.Q.value = 1.5;
    bg.gain.setValueAtTime(0, t); bg.gain.setTargetAtTime(vol * 0.35, t, 0.01); bg.gain.setTargetAtTime(vol * 0.07, t + 0.05, 0.05); bg.gain.setTargetAtTime(0, t + d - 0.05, 0.04);
    s.loop = true; s.connect(f).connect(bg).connect(this.mix); s.start(t, Math.random()); s.stop(stop);
  }
  private breath() {
    const b = this.ctx!.createBuffer(1, SR * 2, SR), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.samples.set("breath", b); return b;
  }
  /** fiddles holding the chord, far back */
  private fiddles(notes: number[], t: number, d: number, vol: number) {
    const ctx = this.ctx!, g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(vol, t, 0.4); g.gain.setTargetAtTime(0, t + d - 0.15, 0.3); g.connect(this.pads);
    for (const m of notes) for (const det of [-6, 6]) {
      const o = ctx.createOscillator(); o.setPeriodicWave(this.bow); o.frequency.value = hz(m); o.detune.value = det + rnd(-2, 2);
      o.connect(g); o.start(t); o.stop(t + d + 1.5);
    }
  }
}
