/**
 * The soundtrack: a slow barcarolle, the boatman's song of Venice, made in code as it plays (no music files).
 *
 * Everything is in 6/8, rocking like a boat: a nylon-string guitar plays the low note and the chord in a long-short,
 * long-short lilt (♩♪♩♪), a mandolin sings the tune (with its trembling tremolo on the long notes), an accordion in
 * Italian "musette" tuning (two reeds a little apart, so it shimmers) takes the tune on the next verse, and soft
 * strings hold the chords under it. The tunes are original.
 *
 *  - Day (6:00 to 20:30, fair weather): "Calle del Sole", D major, a dotted crotchet at about 56.
 *  - Night, rain, fog or storm: "Laguna di Notte", A minor, slower, quieter: guitar arpeggios, the mandolin's
 *    tremolo, strings; no accordion.
 *
 * It follows the clock and the weather at the start of each verse (so it never changes mid-phrase), and after a
 * few verses it rests: a little guitar alone, then quiet, so there is room for the sea and the birds. Instruments
 * are plucked strings by Karplus-Strong (rendered once per note into a buffer), the accordion and strings by
 * oscillators. Notes are scheduled a little ahead on the audio clock, so a slow frame never makes them stumble.
 */
import { audio } from "./audio";

type Mood = "day" | "night";
/** one bar: its chord(s) (one for the bar, or two for each half), and the tune as [note, length in quavers] */
type Bar = { ch: string[]; mel: [string | null, number][] };

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const midi = (n: string) => { const m = /^([A-G])([#b]?)(-?\d)$/.exec(n)!; return 12 * (Number(m[3]) + 1) + NOTE[m[1]!]! + (m[2] === "#" ? 1 : m[2] === "b" ? -1 : 0); };
const hz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** chords: root (pitch class) and the chord's notes above it (semitones) */
const CHORD: Record<string, [number, number[]]> = {
  C: [0, [0, 4, 7]], D: [2, [0, 4, 7]], E: [4, [0, 4, 7]], F: [5, [0, 4, 7]], G: [7, [0, 4, 7]], A: [9, [0, 4, 7]],
  Dm: [2, [0, 3, 7]], Em: [4, [0, 3, 7]], Am: [9, [0, 3, 7]], Bm: [11, [0, 3, 7]], "F#m": [6, [0, 3, 7]],
  A7: [9, [0, 4, 7, 10]], E7: [4, [0, 4, 7, 10]], G7: [7, [0, 4, 7, 10]], D7: [2, [0, 4, 7, 10]],
};
/** the guitar's bass note (E2..D#3) and the chord's notes in the middle (G3..F#4) */
const bassOf = (c: string) => { const r = CHORD[c]![0]; return 40 + ((r - 4 + 12) % 12); };
const voicing = (c: string) => { const [r, iv] = CHORD[c]!; return iv.map((i) => { let m = 48 + ((r + i) % 12); while (m < 55) m += 12; return m; }).sort((a, b) => a - b); };

const b = (ch: string | string[], mel: string): Bar => ({
  ch: Array.isArray(ch) ? ch : [ch],
  mel: mel.split(/\s+/).filter(Boolean).map((s) => { const [n, l] = s.split(":"); return [n === "r" ? null : n!, Number(l)]; }),
});

// ── "Calle del Sole" (day) ──
const DAY_A: Bar[] = [
  b("D", "F#5:2 E5:1 D5:2 E5:1"), b("D", "F#5:3 A5:3"), b("A7", "G5:2 F#5:1 E5:2 C#5:1"), b("D", "D5:5 A4:1"),
  b("G", "B4:2 D5:1 G5:2 F#5:1"), b("D", "F#5:2 E5:1 D5:2 F#5:1"), b("A7", "E5:2 G5:1 C#5:2 E5:1"), b("D", "D5:6"),
];
const DAY_A2: Bar[] = [
  b("D", "A5:2 G5:1 F#5:2 G5:1"), b("Bm", "F#5:3 D5:2 B4:1"), b("Em", "E5:2 G5:1 B5:2 G5:1"), b("A7", "A5:3 G5:2 E5:1"),
  b("D", "F#5:2 A5:1 D6:2 A5:1"), b("G", "B5:2 G5:1 D5:2 B4:1"), b(["Em", "A7"], "E5:3 C#5:2 E5:1"), b("D", "D5:6"),
];
const DAY_B: Bar[] = [
  b("Bm", "D5:2 C#5:1 B4:2 F#5:1"), b("F#m", "F#5:2 E5:1 C#5:3"), b("G", "D5:2 B4:1 G5:2 F#5:1"), b("D", "F#5:3 A4:3"),
  b("Em", "G5:2 F#5:1 E5:2 B4:1"), b("A7", "C#5:2 E5:1 A5:2 G5:1"), b("D", "F#5:2 D5:1 A5:2 F#5:1"), b("A7", "E5:3 r:2 A4:1"),
];
// ── "Laguna di Notte" (night) ──
const NIGHT_A: Bar[] = [
  b("Am", "E5:5 D5:1"), b("Dm", "F5:3 A4:3"), b("G7", "B4:3 D5:2 F5:1"), b("C", "E5:6"),
  b("F", "C5:2 A4:1 F5:3"), b(["Dm", "E7"], "D5:3 B4:2 G#4:1"), b("Am", "A4:3 C5:2 E5:1"), b("E7", "E5:4 r:2"),
];
const NIGHT_B: Bar[] = [
  b("Am", "A5:3 G5:2 E5:1"), b("F", "F5:3 C5:3"), b("C", "E5:2 D5:1 C5:3"), b("G", "D5:2 B4:1 G4:3"),
  b("F", "A4:2 C5:1 F5:2 E5:1"), b("Dm", "D5:2 F5:1 A5:3"), b("E7", "E5:3 D5:2 B4:1"), b("Am", "A4:6"),
];

type Lead = "mandolin" | "accordion" | "guitar" | null;
/** a verse: its bars, who sings the tune, whether the strings hold the chords, how loud */
type Verse = { bars: Bar[]; lead: Lead; pad: boolean; vol: number; bars0?: number };
const SET: Record<Mood, { bpm: number; verses: Verse[] }> = {
  day: {
    bpm: 56,
    verses: [
      { bars: DAY_A, lead: "mandolin", pad: false, vol: 1 },
      { bars: DAY_A2, lead: "accordion", pad: true, vol: 1 },
      { bars: DAY_B, lead: "mandolin", pad: true, vol: 1 },
      { bars: DAY_A, lead: "accordion", pad: false, vol: 0.95 },
      { bars: DAY_A.slice(0, 4), lead: null, pad: false, vol: 0.8 }, // (the guitar on its own)
      { bars: [], lead: null, pad: false, vol: 0, bars0: 6 }, // (a rest: the sea and the birds)
    ],
  },
  night: {
    bpm: 46,
    verses: [
      { bars: NIGHT_A, lead: "mandolin", pad: true, vol: 0.8 },
      { bars: NIGHT_B, lead: "guitar", pad: true, vol: 0.75 },
      { bars: NIGHT_A, lead: "mandolin", pad: false, vol: 0.7 },
      { bars: NIGHT_B.slice(4), lead: null, pad: true, vol: 0.6 },
      { bars: [], lead: null, pad: false, vol: 0, bars0: 8 },
    ],
  },
};

// ── the instruments ──
/** a plucked string (Karplus-Strong): noise in a delay line that loses a little at every pass. Rendered once a note. */
export function pluck(sr: number, f: number, secs: number, o: { t60: number; damp: number; soft: number; pick: number }) {
  const n = Math.floor(sr * secs), y = new Float32Array(n);
  const s = o.damp, P = sr / f - s, Pi = Math.floor(P), fr = P - Pi;
  const g = Math.pow(10, -3 / (o.t60 * f)); // (60 dB down after t60 seconds)
  const L = Pi + 2, exc = new Float32Array(L);
  let lp = 0;
  for (let i = 0; i < L; i++) { lp += (Math.random() * 2 - 1 - lp) * (1 - o.soft); exc[i] = lp; }
  const pk = Math.max(1, Math.round(o.pick * P)); // (plucked near the bridge or the middle: a comb on the burst)
  for (let i = L - 1; i >= pk; i--) exc[i] = exc[i]! - exc[i - pk]!;
  const at = (j: number) => (j >= 1 ? (1 - s) * y[j]! + s * y[j - 1]! : 0);
  for (let i = 0; i < n; i++) {
    const j = i - Pi;
    y[i] = (i < L ? exc[i]! : 0) + g * ((1 - fr) * at(j) + fr * at(j - 1));
  }
  let pkv = 0; for (let i = 0; i < Math.min(n, sr * 0.2); i++) pkv = Math.max(pkv, Math.abs(y[i]!));
  const k = pkv > 0 ? 1 / pkv : 1, fade = Math.floor(sr * 0.04);
  for (let i = 0; i < n; i++) y[i] = y[i]! * k * (i > n - fade ? (n - i) / fade : 1);
  return y;
}

/** what a game's music does: begins with the sound, and follows the hour, the weather and how hard it storms (0..1) */
export interface Soundtrack { start(ctx: BaseAudioContext): void; follow(hour: number, weather: string, storm: number): void }

export class Music implements Soundtrack {
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private moodGain!: GainNode;
  private plucks = new Map<string, AudioBuffer>();
  private reed: PeriodicWave | null = null;
  private bow: PeriodicWave | null = null;
  /** the plucked instruments' bodies (a mandolin rings higher than a guitar) */
  private mandBody!: AudioNode; private gtrBody!: AudioNode; private accBus!: GainNode; private padBus!: GainNode;
  private mood: Mood = "day";
  /** what the clock and the weather want; picked up at the next verse */
  want: Mood = "day";
  /** quieter in a storm (0..1) */
  private hush = 1;
  private verse = 0; private bar = 0;
  private nextBar = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  start(ctx: BaseAudioContext, into?: AudioNode, reverb?: AudioNode) {
    if (this.ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = 1.4;
    this.moodGain = ctx.createGain(); this.moodGain.gain.value = 1;
    this.out.connect(this.moodGain).connect(into ?? audio.bus("music"));
    const wet = ctx.createGain(); wet.gain.value = 0.32; this.out.connect(wet).connect(reverb ?? audio.reverb);
    // the mandolin's small bright body, the guitar's warm round one
    const mb = ctx.createBiquadFilter(); mb.type = "peaking"; mb.frequency.value = 1100; mb.Q.value = 1; mb.gain.value = 4;
    const mh = ctx.createBiquadFilter(); mh.type = "lowpass"; mh.frequency.value = 5200; mb.connect(mh).connect(this.out); this.mandBody = mb;
    const gb = ctx.createBiquadFilter(); gb.type = "peaking"; gb.frequency.value = 180; gb.Q.value = 0.9; gb.gain.value = 3;
    const gl = ctx.createBiquadFilter(); gl.type = "lowpass"; gl.frequency.value = 2600; gb.connect(gl).connect(this.out); this.gtrBody = gb;
    const al = ctx.createBiquadFilter(); al.type = "lowpass"; al.frequency.value = 2400; al.Q.value = 0.5;
    this.accBus = ctx.createGain(); this.accBus.connect(al).connect(this.out);
    const pl = ctx.createBiquadFilter(); pl.type = "lowpass"; pl.frequency.value = 1300;
    this.padBus = ctx.createGain(); this.padBus.connect(pl).connect(this.out);
    // the reed's tone: strong odd harmonics, a few even ones; the strings' bowed saw, softened
    const reH = [0, 1, 0.55, 0.62, 0.3, 0.38, 0.16, 0.2, 0.08, 0.1, 0.05, 0.05];
    const boH = Array.from({ length: 14 }, (_, i) => (i === 0 ? 0 : 1 / Math.pow(i, 1.25)));
    this.reed = ctx.createPeriodicWave(new Float32Array(reH.length), new Float32Array(reH));
    this.bow = ctx.createPeriodicWave(new Float32Array(boH.length), new Float32Array(boH));
    this.mood = this.want;
    this.nextBar = ctx.currentTime + 0.6;
    if (!into) this.timer = setInterval(() => this.tick(), 90);
  }

  /** follow the hour and the weather: night from 20:30 to 6:00, and in rain, fog or a storm; quieter in a storm */
  follow(hour: number, weather: string, storm: number) {
    this.want = hour >= 20.5 || hour < 6 || weather === "rain" || weather === "storm" || weather === "fog" ? "night" : "day";
    const h = 1 - 0.5 * storm;
    if (this.ctx && Math.abs(h - this.hush) > 0.02) { this.hush = h; this.moodGain.gain.setTargetAtTime(h, this.ctx.currentTime, 2); }
  }

  private q() { return 60 / SET[this.mood].bpm / 3; } // (a quaver, in seconds)
  private tick() {
    const ctx = this.ctx!;
    if (ctx.state !== "running") { this.nextBar = Math.max(this.nextBar, ctx.currentTime + 0.3); return; }
    if (this.nextBar < ctx.currentTime - 1) this.nextBar = ctx.currentTime + 0.2; // (came back from a pause)
    this.schedule(ctx.currentTime + 0.5);
  }
  /** schedule every bar that starts before `until` (audio clock); also used to render the music offline */
  schedule(until: number) {
    while (this.nextBar < until) {
      let v = SET[this.mood].verses[this.verse]!;
      const len = v.bars.length || v.bars0 || 4;
      if (this.bar >= len) { // the next verse (and maybe the other mood)
        this.bar = 0; this.verse = (this.verse + 1) % SET[this.mood].verses.length;
        if (this.verse === 0 || this.want !== this.mood) { if (this.want !== this.mood) { this.mood = this.want; this.verse = 0; } }
        v = SET[this.mood].verses[this.verse]!;
      }
      const bar = v.bars[this.bar];
      if (bar) this.playBar(bar, v, this.nextBar);
      this.nextBar += this.q() * 6; this.bar++;
    }
  }

  private playBar(bar: Bar, v: Verse, t0: number) {
    const q = this.q(), night = this.mood === "night", hum = () => (Math.random() - 0.5) * 0.014;
    // the guitar: the bass on 1 and 4 and the chord between, long-short (the boat's rock); at night a rolling arpeggio
    for (let h = 0; h < 2; h++) {
      const c = bar.ch[Math.min(h, bar.ch.length - 1)]!, bs = bassOf(c), vc = voicing(c), t = t0 + h * 3 * q;
      if (night) {
        const up = [bs, vc[0]! , vc[1]!];
        up.forEach((m, i) => this.guitar(h === 1 && i === 0 ? bs + 7 : m, t + i * q + hum(), (i === 0 ? 0.55 : 0.3) * v.vol, 2.2));
      } else {
        this.guitar(h === 1 ? bs + 7 - (bs + 7 > 52 ? 12 : 0) : bs, t + hum(), 0.6 * v.vol, 1.8);
        this.guitar(vc[0]!, t + 2 * q + hum(), 0.26 * v.vol, 0.9);
        this.guitar(vc[1]!, t + 2 * q + 0.012 + hum(), 0.24 * v.vol, 0.9);
        this.guitar(vc[2] ?? vc[0]! + 12, t + 2 * q + 0.024 + hum(), 0.22 * v.vol, 0.9);
      }
      if (v.pad) this.pad(vc.slice(0, 3), t, 3 * q * (bar.ch.length > 1 ? 1 : h === 0 ? 2 : 0), 0.05 * v.vol);
    }
    if (!v.lead) return;
    let t = t0;
    for (const [n, l] of bar.mel) {
      const d = l * q;
      if (n) {
        const m = midi(n) + (v.lead === "guitar" ? -12 : 0);
        if (v.lead === "mandolin") this.mandolin(m, t + hum(), d, 0.42 * v.vol);
        else if (v.lead === "accordion") this.accordion(m, t, d, 0.11 * v.vol);
        else this.guitar(m, t + hum(), 0.5 * v.vol, 2.4);
      }
      t += d;
    }
  }

  private buf(kind: "m" | "g", m: number) {
    const key = kind + m;
    let b = this.plucks.get(key);
    if (!b) {
      const ctx = this.ctx!, sr = ctx.sampleRate, f = hz(m);
      if (kind === "m") { // a mandolin course is two strings, a hair apart
        const a = pluck(sr, f * 1.0012, 1.8, { t60: 1.6, damp: 0.3, soft: 0.05, pick: 0.13 }), c = pluck(sr, f * 0.9988, 1.8, { t60: 1.5, damp: 0.3, soft: 0.05, pick: 0.15 });
        b = ctx.createBuffer(1, a.length, sr); const d = b.getChannelData(0); for (let i = 0; i < a.length; i++) d[i] = (a[i]! + c[i]!) * 0.5;
      } else {
        const y = pluck(sr, f, m < 52 ? 3 : 2.2, { t60: m < 52 ? 3.2 : 2.2, damp: 0.5, soft: 0.55, pick: 0.22 });
        b = ctx.createBuffer(1, y.length, sr); b.getChannelData(0).set(y);
      }
      this.plucks.set(key, b);
    }
    return b;
  }
  private play(buf: AudioBuffer, into: AudioNode, t: number, vol: number, len: number, pan = 0) {
    const ctx = this.ctx!, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; g.gain.setValueAtTime(vol, t); g.gain.setTargetAtTime(0, t + len, 0.08);
    s.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p).connect(into); } else g.connect(into);
    s.start(t); s.stop(t + Math.min(buf.duration, len + 0.5));
  }
  private guitar(m: number, t: number, vol: number, len: number) { this.play(this.buf("g", m), this.gtrBody, t, vol * (0.92 + Math.random() * 0.16), len, -0.18); }
  /** a mandolin note: one pluck, or on a long note the tremolo (quick down-up strokes, a little uneven) */
  private mandolin(m: number, t: number, d: number, vol: number) {
    const buf = this.buf("m", m);
    if (d < 0.9) { this.play(buf, this.mandBody, t, vol, d + 0.25, 0.2); return; }
    const rate = 1 / 11.5; let k = 0;
    for (let s = 0; s < d - 0.04; s += rate * (0.94 + Math.random() * 0.12), k++) {
      const swell = Math.sin(Math.min(1, s / d) * Math.PI) * 0.35 + 0.65; // (it swells and fades over the note)
      this.play(buf, this.mandBody, t + s, vol * (k % 2 ? 0.55 : 0.75) * swell, rate * 1.6, 0.2);
    }
  }
  /** an accordion note: two reeds in musette tuning, the bellows easing it in and out */
  private accordion(m: number, t: number, d: number, vol: number) {
    const ctx = this.ctx!, f = hz(m), g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.06); g.gain.setTargetAtTime(vol * 0.85, t + 0.1, 0.4);
    g.gain.setTargetAtTime(0.0001, t + d - 0.04, 0.05);
    g.connect(this.accBus);
    for (const det of [-6, 6, 0]) {
      const o = ctx.createOscillator(); o.setPeriodicWave(this.reed!); o.frequency.value = det === 0 ? f / 2 : f; o.detune.value = det;
      const og = ctx.createGain(); og.gain.value = det === 0 ? 0.35 : 0.5;
      o.connect(og).connect(g); o.start(t); o.stop(t + d + 0.4);
    }
  }
  /** soft strings under the chord */
  private pad(notes: number[], t: number, d: number, vol: number) {
    if (d <= 0) return;
    const ctx = this.ctx!, g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.9, d * 0.5)); g.gain.setTargetAtTime(0.0001, t + d - 0.1, 0.35);
    g.connect(this.padBus);
    for (const m of notes) for (const det of [-7, 7]) {
      const o = ctx.createOscillator(); o.setPeriodicWave(this.bow!); o.frequency.value = hz(m); o.detune.value = det + (Math.random() - 0.5) * 4;
      o.connect(g); o.start(t); o.stop(t + d + 1.6);
    }
  }
}

/** the page's music: Fair Shores' unless the page brings its own (medieval/music.ts), which it does before the first tap */
export let music: Soundtrack = new Music();
export const useMusic = (m: Soundtrack) => { music = m; };
audio.onStart((ctx) => music.start(ctx));
