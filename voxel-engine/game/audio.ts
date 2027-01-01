/**
 * The island's sound: one AudioContext for the page (it lives on from island to island), three volumes the player
 * sets in the ☰ menu (music, sounds, mute; kept in localStorage), and the sound effects.
 *
 * iPhone Safari only lets a page make sound after a tap, so nothing starts until the first touch, click or key:
 * then the context is made (or resumed), a silent buffer is played to wake the speaker, and the music and the
 * ambience begin. While the page is hidden the context is suspended (no sound, no battery used).
 *
 * Effects come from recorded files when they are there (island/audio/, every file and its licence listed in
 * island/audio/CREDITS.md) and are made in code when they are not (opened from disk, or a file failed to load), so
 * the game never waits on a download and never breaks without one.
 *
 *   sfx("splash")            a one-shot, by name (see SFX below); safe to call before sound has started
 *   audio.bus("music")       the gain node the music plays into (game/music.ts)
 *   audio.duck(0.35)         lower the music (the fishing minigame), 1 = back up
 */
import { setting } from "./setting";

export type Bus = "music" | "sfx" | "amb";
type Settings = { music: number; sounds: number; muted: boolean };
const KEY = "cozy-island-audio-1";
const DEFAULTS: Settings = { music: 0.6, sounds: 0.8, muted: false };

/** one-shot effects: recorded files (any one of them, picked at random) and how loud / how much to vary the pitch */
type SfxSpec = { files?: string[]; vol: number; vary?: number; rate?: number; make?: (a: AudioCore, when: number, vol: number) => void };

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

class AudioCore {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private buses = {} as Record<Bus, GainNode>;
  private musicVol!: GainNode;
  private ducker!: GainNode;
  /** a small room for the music and a few effects (generated, so no file) */
  reverb!: ConvolverNode;
  settings: Settings = { ...DEFAULTS };
  private buffers = new Map<string, AudioBuffer | null>();
  private loading = new Map<string, Promise<AudioBuffer | null>>();
  private noiseBufs: { white: AudioBuffer; pink: AudioBuffer } | null = null;
  /** told once the context runs (the music and the ambience start then) */
  private starters: ((ctx: AudioContext) => void)[] = [];
  private started = false;
  private duckTo = 1;

  constructor() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); if (s) this.settings = { ...DEFAULTS, ...s }; } catch { /* (no storage) */ }
    if (typeof window === "undefined") return;
    const wake = () => this.unlock();
    for (const ev of ["pointerdown", "touchstart", "touchend", "keydown", "click"]) addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener("visibilitychange", () => {
      if (!this.ctx) return;
      if (document.hidden) void this.ctx.suspend().catch(() => {});
      else void this.ctx.resume().catch(() => {});
    });
  }

  /** run `f` once sound is going (at once if it already is) */
  onStart(f: (ctx: AudioContext) => void) { if (this.ctx && this.started) f(this.ctx); else this.starters.push(f); }

  /** called on every tap: makes the context the first time, and resumes it if iOS interrupted it (a call, the lock) */
  unlock() {
    const AC: typeof AudioContext | undefined = (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext
      ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      try { this.ctx = new AC({ latencyHint: "playback" }); } catch { try { this.ctx = new AC(); } catch { return; } }
      this.build();
    }
    const ctx = this.ctx;
    if (ctx.state !== "running") void ctx.resume().catch(() => {});
    if (!this.started) {
      // a silent buffer, played inside the tap, is what wakes the iPhone's speaker
      const b = ctx.createBufferSource(); b.buffer = ctx.createBuffer(1, 1, 22050); b.connect(ctx.destination); b.start(0);
      this.started = true;
      for (const f of this.starters.splice(0)) { try { f(ctx); } catch (e) { console.warn("sound start", e); } }
    }
  }

  private build() {
    const ctx = this.ctx!;
    this.master = ctx.createGain();
    const comp = ctx.createDynamicsCompressor(); // (keeps a thunderclap over the music from clipping a phone speaker)
    comp.threshold.value = -10; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.01; comp.release.value = 0.25;
    this.master.connect(comp).connect(ctx.destination);
    this.musicVol = ctx.createGain(); this.ducker = ctx.createGain();
    this.buses.music = ctx.createGain(); this.buses.music.connect(this.ducker).connect(this.musicVol).connect(this.master);
    this.buses.sfx = ctx.createGain(); this.buses.sfx.connect(this.master);
    this.buses.amb = ctx.createGain(); this.buses.amb.connect(this.master);
    this.reverb = ctx.createConvolver(); this.reverb.buffer = this.room(2.4); this.reverb.connect(this.master);
    this.apply();
  }
  /** a room's echo: noise that dies away, duller as it goes */
  private room(secs: number) {
    const ctx = this.ctx!, n = Math.floor(ctx.sampleRate * secs), b = ctx.createBuffer(2, n, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = b.getChannelData(c); let lp = 0;
      for (let i = 0; i < n; i++) {
        const t = i / n, k = 0.25 + 0.7 * t; // (more smoothing later on: the tail loses its highs)
        lp += (Math.random() * 2 - 1 - lp) * (1 - k);
        d[i] = lp * Math.pow(1 - t, 3.2) * (i < ctx.sampleRate * 0.012 ? i / (ctx.sampleRate * 0.012) : 1);
      }
    }
    return b;
  }

  bus(b: Bus) { return this.buses[b]; }
  /** the volumes as set in the menu */
  private apply() {
    if (!this.ctx) return;
    const s = this.settings, t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(s.muted ? 0 : 1, t, 0.05);
    this.musicVol.gain.setTargetAtTime(s.music * s.music, t, 0.08); // (squared: a slider feels even)
    this.buses.sfx.gain.setTargetAtTime(s.sounds * s.sounds, t, 0.08);
    this.buses.amb.gain.setTargetAtTime(s.sounds * s.sounds, t, 0.08);
  }
  set(s: Partial<Settings>) {
    this.settings = { ...this.settings, ...s };
    try { localStorage.setItem(KEY, JSON.stringify(this.settings)); } catch { /* (private mode) */ }
    this.apply();
  }
  /** lower the music (1 = full, 0.3 = well under the sounds), eased */
  duck(k: number) {
    if (!this.ctx || Math.abs(k - this.duckTo) < 0.01) return;
    this.duckTo = k; this.ducker.gain.setTargetAtTime(k, this.ctx.currentTime, k < 1 ? 0.25 : 1.2);
  }

  /** white and pink noise, 4 s each, made once (the sea, the wind, the rain and the footsteps are shaped from them) */
  noise() {
    if (this.noiseBufs) return this.noiseBufs;
    const ctx = this.ctx!, n = ctx.sampleRate * 4;
    const white = ctx.createBuffer(1, n, ctx.sampleRate), pink = ctx.createBuffer(1, n, ctx.sampleRate);
    const w = white.getChannelData(0), p = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * 2 - 1; w[i] = x;
      b0 = 0.99886 * b0 + x * 0.0555179; b1 = 0.99332 * b1 + x * 0.0750759; b2 = 0.969 * b2 + x * 0.153852;
      b3 = 0.8665 * b3 + x * 0.3104856; b4 = 0.55 * b4 + x * 0.5329522; b5 = -0.7616 * b5 - x * 0.016898;
      p[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + x * 0.5362) * 0.11; b6 = x * 0.115926;
    }
    // (blend the loop's ends so it has no click)
    const f = 2048;
    for (const d of [w, p]) for (let i = 0; i < f; i++) { const k = i / f; d[n - f + i] = d[n - f + i]! * (1 - k) + d[i]! * k; }
    return (this.noiseBufs = { white, pink });
  }

  /** a recorded file, fetched and decoded once (null: not there, or could not be decoded) */
  load(name: string): Promise<AudioBuffer | null> {
    if (this.buffers.has(name)) return Promise.resolve(this.buffers.get(name)!);
    const was = this.loading.get(name); if (was) return was;
    if (location.protocol === "file:") { this.buffers.set(name, null); return Promise.resolve(null); } // (opened from disk: the code-made sounds stand in)
    const ctx = this.ctx!;
    const p = fetch(new URL(`${setting.sounds}${name}`, location.href).href)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
      .then((a) => new Promise<AudioBuffer>((ok, no) => { const q = ctx.decodeAudioData(a, ok, no); if (q && typeof q.catch === "function") q.catch(no); }))
      .then((b) => { this.buffers.set(name, b); return b; }, () => { this.buffers.set(name, null); return null; });
    this.loading.set(name, p);
    return p;
  }
  /** the file if it has already loaded (else null, and it starts loading) */
  ready(name: string) {
    const b = this.buffers.get(name);
    if (b === undefined && this.ctx) void this.load(name);
    return b ?? null;
  }

  /** play a buffer once, into a bus, with a pan (-1..1) and a little room */
  playBuf(buf: AudioBuffer, o: { bus?: Bus; vol?: number; rate?: number; pan?: number; when?: number; wet?: number }) {
    const ctx = this.ctx!, s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buf; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.vol ?? 1;
    let out: AudioNode = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    s.connect(g); out.connect(this.buses[o.bus ?? "sfx"]);
    if (o.wet) { const w = ctx.createGain(); w.gain.value = o.wet; out.connect(w).connect(this.reverb); }
    s.start(o.when ?? ctx.currentTime);
    return s;
  }

  /** a burst of filtered noise: footsteps, a splash, the oar, rain on the hood (the code-made effects) */
  burst(o: { when?: number; dur: number; vol: number; type?: BiquadFilterType; f: number; f2?: number; q?: number; pink?: boolean; bus?: Bus; attack?: number; pan?: number }) {
    const ctx = this.ctx!, t = o.when ?? ctx.currentTime, nb = this.noise();
    const s = ctx.createBufferSource(); s.buffer = o.pink ? nb.pink : nb.white;
    const f = ctx.createBiquadFilter(); f.type = o.type ?? "bandpass"; f.frequency.setValueAtTime(o.f, t); f.Q.value = o.q ?? 1;
    if (o.f2) f.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    const g = ctx.createGain(), a = o.attack ?? 0.005;
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out: AudioNode = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    s.connect(f).connect(g); out.connect(this.buses[o.bus ?? "sfx"]);
    s.start(t, Math.random() * 3); s.stop(t + o.dur + 0.05);
  }
  /** a short tone that slides (bird chirps, the bell of a coin when no file) */
  tone(o: { when?: number; dur: number; vol: number; f: number; f2?: number; type?: OscillatorType; bus?: Bus; pan?: number; vib?: number }) {
    const ctx = this.ctx!, t = o.when ?? ctx.currentTime;
    const s = ctx.createOscillator(); s.type = o.type ?? "sine"; s.frequency.setValueAtTime(o.f, t);
    if (o.f2) s.frequency.exponentialRampToValueAtTime(o.f2, t + o.dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.vol, t + Math.min(0.02, o.dur / 4)); g.gain.exponentialRampToValueAtTime(0.0001, t + o.dur);
    let out: AudioNode = g;
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); out = p; }
    s.connect(g); out.connect(this.buses[o.bus ?? "sfx"]); s.start(t); s.stop(t + o.dur + 0.02);
  }

  get running() { return !!this.ctx && this.started && this.ctx.state === "running"; }
}

export const audio = new AudioCore();

/** a quick splash of water, made in code (when the file is missing, and for small splashes like an oar) */
const splashMade = (a: AudioCore, t: number, v: number) => {
  a.burst({ when: t, dur: 0.06, vol: v * 0.6, f: 900, f2: 300, q: 1.2 });
  a.burst({ when: t + 0.02, dur: 0.45, vol: v * 0.4, type: "highpass", f: 2400, attack: 0.03 });
  for (let i = 0; i < 5; i++) a.tone({ when: t + 0.1 + Math.random() * 0.35, dur: 0.05, vol: v * 0.08, f: rnd(1200, 2600), f2: rnd(2600, 3600) });
};

const SFX: Record<string, SfxSpec> = {
  cast: { files: ["cast.mp3"], vol: 0.55, vary: 0.08, make: (a, t, v) => a.burst({ when: t, dur: 0.35, vol: v * 0.3, f: 700, f2: 2400, q: 0.8, attack: 0.12 }) },
  splash: { files: ["splash.mp3"], vol: 0.55, vary: 0.1, make: splashMade },
  plop: { files: ["plop.mp3"], vol: 0.45, vary: 0.15, make: (a, t, v) => a.tone({ when: t, dur: 0.09, vol: v * 0.25, f: 500, f2: 1400 }) },
  bite: { files: ["splash.mp3"], vol: 0.8, rate: 0.8, vary: 0.05, make: (a, t, v) => splashMade(a, t, v * 1.3) },
  reel: { files: ["reel.mp3"], vol: 0.45, vary: 0.06, make: (a, t, v) => { for (let i = 0; i < 6; i++) a.burst({ when: t + i * 0.055, dur: 0.02, vol: v * 0.3, type: "highpass", f: 3000 }); } },
  snap: { files: ["reel-heavy.mp3"], vol: 0.5, make: (a, t, v) => a.burst({ when: t, dur: 0.15, vol: v * 0.4, f: 2000, q: 2 }) },
  landed: { files: ["splash.mp3"], vol: 0.45, rate: 1.25, make: splashMade },
  caught: { files: ["caught.mp3"], vol: 0.45, make: (a, t, v) => { a.tone({ when: t, dur: 0.5, vol: v * 0.2, f: 587, type: "triangle" }); a.tone({ when: t + 0.12, dur: 0.7, vol: v * 0.2, f: 784, type: "triangle" }); } },
  coins: { files: ["coins.mp3"], vol: 0.5, vary: 0.05, make: (a, t, v) => { for (let i = 0; i < 5; i++) a.tone({ when: t + i * 0.06, dur: 0.18, vol: v * 0.1, f: rnd(2500, 3800), type: "triangle" }); } },
  pay: { files: ["coin.mp3"], vol: 0.45, vary: 0.05, make: (a, t, v) => a.tone({ when: t, dur: 0.3, vol: v * 0.12, f: 3100, type: "triangle" }) },
  // a raven: two or three hoarse calls
  croak: { vol: 0.5, vary: 0.12, make: (a, t, v) => { for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) { a.tone({ when: t + i * 0.34, dur: 0.24, vol: v * 0.16, f: 300, f2: 215, type: "sawtooth" }); a.burst({ when: t + i * 0.34, dur: 0.22, vol: v * 0.34, f: 1050, f2: 720, q: 2.2, attack: 0.03 }); } } },
  bell: { files: ["bell.mp3"], vol: 0.35, make: (a, t, v) => { for (let i = 0; i < 4; i++) a.tone({ when: t + i * 0.09, dur: 0.4, vol: v * 0.08, f: 2600 + (i % 2) * 300, type: "sine" }); } },
  lift: { files: ["wood-slide.mp3"], vol: 0.4, vary: 0.1, make: (a, t, v) => a.burst({ when: t, dur: 0.3, vol: v * 0.2, f: 500, q: 0.7 }) },
  drop: { files: ["thud.mp3"], vol: 0.6, vary: 0.1, make: (a, t, v) => a.burst({ when: t, dur: 0.18, vol: v * 0.5, type: "lowpass", f: 300, pink: true }) },
  knock: { files: ["wood-knock.mp3"], vol: 0.5, vary: 0.12, make: (a, t, v) => a.burst({ when: t, dur: 0.08, vol: v * 0.4, f: 700, q: 3 }) },
  rustle: { files: ["rustle.mp3"], vol: 0.4, vary: 0.15, make: (a, t, v) => a.burst({ when: t, dur: 0.25, vol: v * 0.15, type: "highpass", f: 2500, attack: 0.04 }) },
  dig: { vol: 0.55, vary: 0.12, make: (a, t, v) => { a.burst({ when: t, dur: 0.16, vol: v * 0.45, type: "lowpass", f: 600, pink: true }); a.burst({ when: t + 0.03, dur: 0.22, vol: v * 0.12, f: 2200, q: 0.8 }); } },
  // a trunk giving way: fibres snapping, slow and then fast, over a groan; a tree coming down: a thud, boughs breaking, leaves settling
  timber: { vol: 0.6, vary: 0.1, make: (a, t, v) => { a.burst({ when: t, dur: 1.5, vol: v * 0.14, f: 240, f2: 150, q: 5, attack: 0.3, pink: true }); for (let i = 0; i < 9; i++) a.burst({ when: t + 1.5 * Math.sqrt(i / 9) + Math.random() * 0.06, dur: 0.05, vol: v * (0.1 + 0.25 * Math.random()), f: 900 + Math.random() * 900, q: 2.5 }); } },
  treefall: { vol: 0.8, vary: 0.1, make: (a, t, v) => {
    a.burst({ when: t, dur: 0.5, vol: v * 0.7, type: "lowpass", f: 180, f2: 60, pink: true }); a.burst({ when: t, dur: 1.4, vol: v * 0.22, type: "highpass", f: 1800, attack: 0.03 });
    for (let i = 0; i < 8; i++) a.burst({ when: t + Math.random() * 0.5, dur: 0.06, vol: v * 0.3 * Math.random(), f: 700 + Math.random() * 1200, q: 2 });
  } },
  pour: { vol: 0.35, make: (a, t, v) => { a.burst({ when: t, dur: 0.9, vol: v * 0.2, f: 1800, q: 0.6, attack: 0.1 }); for (let i = 0; i < 8; i++) a.tone({ when: t + 0.1 + Math.random() * 0.7, dur: 0.04, vol: v * 0.05, f: rnd(1500, 3000), f2: rnd(3000, 4000) }); } },
  done: { files: ["done.mp3"], vol: 0.4, make: (a, t, v) => { for (const [i, f] of [523, 659, 784].entries()) a.tone({ when: t + i * 0.07, dur: 0.6, vol: v * 0.1, f, type: "triangle" }); } },
  oar: { vol: 0.4, vary: 0.15, make: (a, t, v) => { a.burst({ when: t, dur: 0.5, vol: v * 0.22, f: 800, f2: 350, q: 0.9, attack: 0.06, pink: true }); a.burst({ when: t + 0.1, dur: 0.35, vol: v * 0.07, type: "highpass", f: 3000, attack: 0.05 }); } },
  stroke: { vol: 0.35, vary: 0.15, make: (a, t, v) => a.burst({ when: t, dur: 0.6, vol: v * 0.2, f: 600, f2: 1400, q: 0.7, attack: 0.15, pink: true }) },
  thunder: { files: ["thunder.mp3", "thunder-far.mp3"], vol: 0.85, vary: 0.12, make: (a, t, v) => {
    a.burst({ when: t, dur: 0.25, vol: v * 0.5, type: "highpass", f: 1200 });
    a.burst({ when: t + 0.05, dur: 3.8, vol: v * 0.8, type: "lowpass", f: 220, f2: 70, pink: true, attack: 0.2 });
  } },
  splashIn: { files: ["splash.mp3"], vol: 0.7, rate: 0.7, make: (a, t, v) => splashMade(a, t, v * 1.4) },
  pop: { vol: 0.35, vary: 0.12, make: (a, t, v) => a.tone({ when: t, dur: 0.11, vol: v * 0.22, f: 420, f2: 900 }) },
  say: { vol: 0.4, make: (a, t, v) => { a.tone({ when: t, dur: 0.12, vol: v * 0.16, f: 660, type: "triangle" }); a.tone({ when: t + 0.09, dur: 0.2, vol: v * 0.16, f: 880, type: "triangle" }); } },
  clap: { vol: 0.5, make: (a, t, v) => { for (let i = 0; i < 7; i++) a.burst({ when: t + 0.15 + i * 0.349, dur: 0.06, vol: v * rnd(0.3, 0.42), f: rnd(1300, 1700), q: 0.9 }); } },
  // the bow: the string's snap and the arrow's hiss; an arrow home in a hide
  loose: { vol: 0.6, vary: 0.08, make: (a, t, v) => { a.tone({ when: t, dur: 0.16, vol: v * 0.4, f: 190, f2: 95, type: "triangle" }); a.burst({ when: t, dur: 0.04, vol: v * 0.35, type: "highpass", f: 1800 }); a.burst({ when: t + 0.02, dur: 0.32, vol: v * 0.14, f: 2600, f2: 1100, q: 1.4 }); } },
  struck: { vol: 0.7, vary: 0.1, make: (a, t, v) => { a.burst({ when: t, dur: 0.12, vol: v * 0.6, type: "lowpass", f: 420, pink: true }); a.tone({ when: t, dur: 0.1, vol: v * 0.3, f: 130, f2: 70 }); } },
  growl: { vol: 0.6, vary: 0.1, make: (a, t, v) => { a.tone({ when: t, dur: 0.9, vol: v * 0.3, f: 95, f2: 62, type: "sawtooth", vib: 14 }); a.burst({ when: t, dur: 0.9, vol: v * 0.35, type: "lowpass", f: 520, f2: 240, pink: true, attack: 0.08 }); } },
  howl: { vol: 0.5, make: (a, t, v) => { a.tone({ when: t, dur: 0.6, vol: v * 0.16, f: 330, f2: 560, type: "sine", vib: 4 }); a.tone({ when: t + 0.5, dur: 1.7, vol: v * 0.2, f: 565, f2: 430, type: "sine", vib: 6 }); a.tone({ when: t + 0.95, dur: 1.6, vol: v * 0.1, f: 450, f2: 350, type: "sine", vib: 5 }); } },
  shout: { vol: 0.6, vary: 0.06, make: (a, t, v) => { for (const [d, f] of [[0, 260], [0.22, 300]] as const) { a.tone({ when: t + d, dur: 0.2, vol: v * 0.22, f, f2: f * 0.8, type: "sawtooth" }); a.burst({ when: t + d, dur: 0.2, vol: v * 0.2, f: 1000, q: 1.2 }); } } },
  hoof: { vol: 0.5, vary: 0.1, make: (a, t, v) => { const f = rnd(0.9, 1.12); a.burst({ when: t, dur: 0.07, vol: v * 0.32, type: "lowpass", f: 260 * f, pink: true }); a.burst({ when: t, dur: 0.035, vol: v * 0.09, f: 1150 * f, q: 2.5 }); } },
  creak: { vol: 0.3, make: (a, t, v) => { const f = rnd(0.85, 1.2); a.tone({ when: t, dur: 0.16, vol: v * 0.05, f: 310 * f, f2: 380 * f, type: "sawtooth", vib: 30 }); a.burst({ when: t + 0.05, dur: 0.14, vol: v * 0.16, type: "lowpass", f: 240, pink: true }); } },
  whistle: { vol: 0.5, vary: 0.03, make: (a, t, v) => { a.tone({ when: t, dur: 0.16, vol: v * 0.3, f: 1500, f2: 2300, type: "sine" }); a.tone({ when: t + 0.2, dur: 0.4, vol: v * 0.3, f: 2350, f2: 1450, type: "sine" }); } },
  whinny: { vol: 0.45, vary: 0.08, make: (a, t, v) => { a.tone({ when: t, dur: 0.25, vol: v * 0.12, f: 620, f2: 980, type: "sawtooth", vib: 16 }); a.tone({ when: t + 0.22, dur: 0.75, vol: v * 0.14, f: 960, f2: 420, type: "sawtooth", vib: 13 }); } },
  harp: { vol: 0.5, make: (a, t, v) => { [392, 493.9, 587.3, 784, 987.8].forEach((f, i) => { a.tone({ when: t + i * 0.13, dur: 1.5, vol: v * 0.16, f, type: "triangle" }); a.tone({ when: t + i * 0.13, dur: 0.6, vol: v * 0.05, f: f * 2, type: "sine" }); }); } },
  lightsout: { vol: 0.5, make: (a, t, v) => { [880, 659.3, 440].forEach((f, i) => a.tone({ when: t + i * 0.09, dur: 0.5, vol: v * 0.14, f, f2: f * 0.94, type: "sine" })); a.burst({ when: t + 0.1, dur: 0.6, vol: v * 0.12, f: 900, f2: 300, q: 0.7, pink: true, attack: 0.1 }); } },
  click: { files: ["click.mp3"], vol: 0.25, make: (a, t, v) => a.burst({ when: t, dur: 0.03, vol: v * 0.3, f: 3000, q: 2 }) },
};

/** play a one-shot by name (see SFX); quiet does nothing before the first tap, or when the name is unknown */
export function sfx(name: string, o: { vol?: number; rate?: number; pan?: number; delay?: number } = {}) {
  if (!audio.running) return;
  const s = SFX[name]; if (!s) return;
  const ctx = audio.ctx!, when = ctx.currentTime + (o.delay ?? 0), vol = s.vol * (o.vol ?? 1);
  const file = s.files?.[Math.floor(Math.random() * s.files.length)];
  const buf = file ? audio.ready(file) : null;
  if (buf) {
    const v = s.vary ?? 0;
    audio.playBuf(buf, { vol, rate: (s.rate ?? 1) * (o.rate ?? 1) * (1 + rnd(-v, v)), pan: o.pan, when, wet: 0.08 });
  } else if (s.make) s.make(audio, when, vol);
}

/** start fetching every effect's file (after the first tap, so a phone downloads nothing it will not play) */
audio.onStart(() => {
  for (const s of Object.values(SFX)) for (const f of s.files ?? []) void audio.load(f);
  for (const k of ["sand", "stone"]) for (let i = 1; i <= 3; i++) void audio.load(`step-${k}-${i}.mp3`);
});

/** footsteps, made in code: what is underfoot changes them (grass, sand, the deck's boards, stone, snow, water) */
export type Ground = "grass" | "sand" | "wood" | "stone" | "snow" | "water";
export function step(g: Ground, run: boolean, soft = 1) {
  if (!audio.running) return;
  const a = audio, t = a.ctx!.currentTime, v = (run ? 1.15 : 0.85) * soft, pan = rnd(-0.08, 0.08);
  const rec = (name: string, n: number, vol: number, rate: number) => {
    const buf = a.ready(`${name}-${1 + Math.floor(Math.random() * n)}.mp3`);
    if (buf) a.playBuf(buf, { vol: vol * v, rate: rate * rnd(0.92, 1.08), pan });
    return !!buf;
  };
  if (g === "sand" && rec("step-sand", 3, 0.32, 1)) return;
  if (g === "grass" && rec("step-sand", 3, 0.2, 0.85)) { a.burst({ when: t, dur: 0.12, vol: 0.04 * v, type: "highpass", f: 3000, attack: 0.02, pan }); return; }
  if (g === "stone" && rec("step-stone", 3, 0.3, 1)) return;
  if (g === "wood") {
    const b = a.ready("wood-knock.mp3");
    if (b) a.playBuf(b, { vol: 0.22 * v, rate: rnd(0.55, 0.7), pan });
    a.burst({ when: t, dur: 0.12, vol: 0.18 * v, type: "lowpass", f: rnd(220, 300), pink: true, pan });
  } else if (g === "sand") a.burst({ when: t, dur: rnd(0.14, 0.2), vol: 0.09 * v, type: "bandpass", f: rnd(1600, 2200), q: 0.5, attack: 0.03, pan });
  else if (g === "snow") { a.burst({ when: t, dur: 0.2, vol: 0.12 * v, f: rnd(900, 1300), q: 0.7, attack: 0.04, pan }); a.burst({ when: t + 0.03, dur: 0.12, vol: 0.05 * v, type: "highpass", f: 4000, pan }); }
  else if (g === "stone") { a.burst({ when: t, dur: 0.05, vol: 0.12 * v, f: rnd(2600, 3400), q: 1.5, pan }); a.burst({ when: t, dur: 0.08, vol: 0.12 * v, type: "lowpass", f: 250, pink: true, pan }); }
  else if (g === "water") a.burst({ when: t, dur: 0.3, vol: 0.13 * v, f: rnd(700, 1000), f2: 400, q: 0.8, attack: 0.04, pink: true, pan });
  else { // grass: a soft brush and a dull thump
    a.burst({ when: t, dur: rnd(0.1, 0.15), vol: 0.07 * v, type: "highpass", f: rnd(2500, 3500), attack: 0.02, pan });
    a.burst({ when: t, dur: 0.09, vol: 0.1 * v, type: "lowpass", f: 180, pink: true, pan });
  }
}

/**
 * The ☰ menu's sound controls: a mute switch and two sliders (music; sounds = effects and the world around you),
 * kept between visits. Made once for the page and moved into each island's menu by its id ("g-sound").
 */
export function soundControls(): string {
  const id = "g-sound";
  if (document.getElementById(id)) return id;
  const css = document.createElement("style");
  css.textContent = `#g-sound{display:flex;flex-direction:column;gap:2px;padding:4px 6px 6px;border-radius:10px;background:rgba(255,255,255,.08)}
#g-sound .row{display:flex;align-items:center;gap:8px;min-height:36px;font:600 14px system-ui,sans-serif;color:var(--g-text,#fff)}
#g-sound .row span{width:22px;text-align:center;font-size:17px}
#g-sound input[type=range]{flex:1;min-width:0;height:30px;accent-color:#f0b44a;touch-action:pan-x}
#g-sound .mute{flex:1;display:flex;justify-content:space-between;align-items:center;cursor:pointer;user-select:none;-webkit-user-select:none}
#g-sound .mute i{width:42px;height:24px;border-radius:12px;background:#2b7186;position:relative;transition:background .2s}
#g-sound .mute i::after{content:"";position:absolute;top:3px;left:21px;width:18px;height:18px;border-radius:50%;background:#fff;transition:left .2s}
#g-sound.off .mute i{background:rgba(255,255,255,.25)}#g-sound.off .mute i::after{left:3px}
#g-sound.off input{opacity:.45}body>#g-sound{display:none}`;
  document.head.appendChild(css);
  const el = document.createElement("div"); el.id = id;
  el.innerHTML = `<div class="row"><span>🔊</span><div class="mute" role="switch" tabindex="0">Sound<i></i></div></div>
<label class="row"><span>🎵</span><input type="range" min="0" max="100" step="1" data-k="music" aria-label="Music volume"></label>
<label class="row"><span>🌊</span><input type="range" min="0" max="100" step="1" data-k="sounds" aria-label="Sounds volume"></label>`;
  const show = () => {
    const s = audio.settings; el.classList.toggle("off", s.muted);
    el.querySelector(".mute")!.setAttribute("aria-checked", String(!s.muted));
    for (const r of el.querySelectorAll<HTMLInputElement>("input")) r.value = String(Math.round(s[r.dataset.k as "music" | "sounds"] * 100));
  };
  const mute = el.querySelector(".mute") as HTMLElement;
  const flip = (e: Event) => { e.stopPropagation(); audio.unlock(); audio.set({ muted: !audio.settings.muted }); show(); };
  mute.addEventListener("click", flip);
  mute.addEventListener("keydown", (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); flip(e); } });
  for (const r of el.querySelectorAll<HTMLInputElement>("input")) {
    r.addEventListener("input", () => { audio.set({ [r.dataset.k!]: Number(r.value) / 100, muted: false }); show(); });
    r.addEventListener("change", () => { if (r.dataset.k === "sounds") sfx("plop"); });
  }
  for (const ev of ["pointerdown", "click", "touchstart"]) el.addEventListener(ev, (e) => e.stopPropagation());
  show();
  document.body.appendChild(el);
  return id;
}

// (for tests and the console: window.__audio.ctx.state, .settings)
if (typeof window !== "undefined") (window as unknown as { __audio: AudioCore }).__audio = audio;
