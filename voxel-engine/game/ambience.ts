/**
 * The world's own sound, under the music: the sea on the shore (louder the nearer the water), water lapping on the
 * hull when you are afloat, the wind (stronger in a gale, higher up and out at sea), rain, birds by day, gulls over
 * the water, crickets and the odd owl at night, and more gulls about the harbour in town.
 *
 * The sea, wind and rain are noise shaped in code (filters and slow swells), so they never repeat and cost nothing
 * to download. Where a recording is in island/audio/ (CREDITS.md lists them) it is layered in: a shore of waves,
 * birdsong, gulls, rain, crickets. Without the files the code-made sounds stand in.
 */
import { audio } from "./audio";

/** what the game tells the ambience about where you are, every frame */
export type Scape = {
  hour: number; weather: string; rain: number; wind: number; storm: number; season: number; snow: number;
  /** how much of the land around is sea (0 inland .. 1 out at sea) */
  sea: number;
  afloat: boolean; swimming: boolean;
  /** eye height over the water line (m) */
  alt: number;
  /** near a market (0 .. 1 at the stall) */
  town: number;
};

const rnd = (a: number, b: number) => a + Math.random() * (b - a);
const night = (h: number) => h >= 20.8 || h < 5.6;
const day = (h: number) => h >= 6.2 && h < 19.6;

/** noise through filters into a level, with slow swells on top (a bed that never stops, only fades) */
class Bed {
  level: GainNode; private mod: GainNode;
  filters: BiquadFilterNode[] = [];
  constructor(ctx: AudioContext, pink: boolean, chain: [BiquadFilterType, number, number][], swells: [number, number][], base: number) {
    const nb = audio.noise(), s = ctx.createBufferSource(); s.buffer = pink ? nb.pink : nb.white; s.loop = true;
    let n: AudioNode = s;
    for (const [type, f, q] of chain) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; n.connect(b); n = b; this.filters.push(b); }
    this.mod = ctx.createGain(); this.mod.gain.value = base; n.connect(this.mod);
    for (const [hz, amt] of swells) { const o = ctx.createOscillator(); o.frequency.value = hz; const g = ctx.createGain(); g.gain.value = amt; o.connect(g).connect(this.mod.gain); o.start(ctx.currentTime + Math.random() * 3); }
    this.level = ctx.createGain(); this.level.gain.value = 0; this.mod.connect(this.level).connect(audio.bus("amb"));
    s.start(0, Math.random() * 3);
  }
  to(v: number, ctx: AudioContext, ease = 1.2) { this.level.gain.setTargetAtTime(Math.max(0, v), ctx.currentTime, ease); }
}

/** a recording looped with long cross-fades, so the seam is never heard */
class Loop {
  level: GainNode; private next = 0;
  constructor(private ctx: AudioContext, private file: string, private fade = 2.5) {
    this.level = ctx.createGain(); this.level.gain.value = 0; this.level.connect(audio.bus("amb"));
  }
  get buf() { return audio.ready(this.file); }
  update(want: number) {
    const ctx = this.ctx, b = this.buf;
    this.level.gain.setTargetAtTime(b ? want : 0, ctx.currentTime, 1.5);
    if (!b || want <= 0.001) { this.next = 0; return; }
    if (this.next < ctx.currentTime + 0.5) {
      const t = Math.max(this.next, ctx.currentTime + 0.05), f = Math.min(this.fade, b.duration / 3), off = this.next ? 0 : Math.random() * b.duration * 0.5;
      const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b;
      const len = b.duration - off;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + f); g.gain.setValueAtTime(1, t + len - f); g.gain.linearRampToValueAtTime(0, t + len);
      s.connect(g).connect(this.level); s.start(t, off); s.stop(t + len + 0.05);
      this.next = t + len - f;
    }
  }
}

class Ambience {
  private ctx: AudioContext | null = null;
  private surf!: Bed; private foam!: Bed; private lap!: Bed; private wind!: Bed; private whistle!: Bed; private rain!: Bed; private rumble!: Bed;
  private shore!: Loop; private chorus!: Loop; private rainLoop!: Loop; private nightLoop!: Loop;
  private birdT = 3; private gullT = 5; private owlT = 30; private dripT = 0;
  private crickets = [0, 0.3, 0.55].map((d) => ({ t: d, rate: rnd(0.55, 0.9), f: rnd(4200, 5000), pan: rnd(-0.7, 0.7) }));

  start(ctx: AudioContext) {
    this.ctx = ctx;
    this.surf = new Bed(ctx, true, [["lowpass", 620, 0.6]], [[0.085, 0.28], [0.137, 0.18]], 0.55);
    this.foam = new Bed(ctx, false, [["bandpass", 2600, 0.5]], [[0.085, 0.3], [0.21, 0.15]], 0.45);
    this.lap = new Bed(ctx, true, [["bandpass", 420, 1.4], ["lowpass", 1400, 0.5]], [[0.47, 0.45], [0.31, 0.2]], 0.5);
    this.wind = new Bed(ctx, true, [["bandpass", 500, 0.7]], [[0.055, 0.35], [0.19, 0.2]], 0.55);
    this.whistle = new Bed(ctx, false, [["bandpass", 1500, 9]], [[0.08, 0.5], [0.33, 0.25]], 0.4);
    this.rain = new Bed(ctx, false, [["highpass", 900, 0.5], ["lowpass", 7000, 0.5]], [[0.12, 0.08]], 1);
    this.rumble = new Bed(ctx, true, [["lowpass", 380, 0.5]], [[0.07, 0.25]], 0.7);
    this.shore = new Loop(ctx, "waves.mp3", 3);
    this.chorus = new Loop(ctx, "birds.mp3", 3);
    this.rainLoop = new Loop(ctx, "rain.mp3", 3);
    this.nightLoop = new Loop(ctx, "night.mp3", 3);
    for (const f of ["waves.mp3", "birds.mp3", "rain.mp3", "night.mp3", "gull-1.mp3", "gull-2.mp3", "gull-3.mp3"]) void audio.load(f);
  }

  update(dt: number, s: Scape) {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== "running") return;
    const winter = s.season > 2.6, out = s.afloat || s.swimming;
    // the sea: on the shore it breaks (slow swells), out on the water it laps; a storm makes it bigger
    const shoreRec = !!this.shore.buf, rough = 1 + 1.2 * s.storm;
    const shoreK = Math.min(1, s.sea * 1.6) * (out ? 0.5 : 1) * Math.min(1, 1.4 - s.alt / 60);
    this.shore.update(0.5 * shoreK * rough);
    this.surf.to((shoreRec ? 0.12 : 0.32) * shoreK * rough, ctx);
    this.foam.to((shoreRec ? 0.02 : 0.06) * shoreK * rough, ctx);
    this.lap.to(out ? 0.22 * rough : 0, ctx, 0.6);
    // the wind: a breeze is barely there; a gale roars, more so high up and at sea
    const w = Math.max(0, (s.wind - 0.6) / 2) * (1 + Math.min(1, s.alt / 40) * 0.6 + (out ? 0.3 : 0));
    this.wind.to(0.04 + 0.28 * w, ctx, 2);
    this.wind.filters[0]!.frequency.setTargetAtTime(380 + 500 * Math.min(1.5, w), ctx.currentTime, 2);
    this.whistle.to(0.025 * Math.max(0, s.storm - 0.3), ctx, 2);
    this.rainLoop.update(0.5 * s.rain);
    this.rain.to((this.rainLoop.buf ? 0.07 : 0.22) * s.rain, ctx, 1.5);
    this.rumble.to(0.12 * s.rain * s.rain, ctx, 2);
    // the island's life: birds by day, the market, crickets at night
    const land = 1 - Math.min(1, s.sea * 1.2) * (out ? 1 : 0.5), fair = s.rain < 0.2 && s.storm < 0.3;
    const birdK = day(s.hour) && fair ? land * (winter ? 0.3 : 1) * (s.weather === "fog" ? 0.4 : 1) : 0;
    this.chorus.update(0.22 * birdK * (s.hour < 9 ? 1.3 : 1));
    const nightK = night(s.hour) && s.rain < 0.1 && !winter ? land : 0;
    this.nightLoop.update(0.25 * nightK);

    if ((this.birdT -= dt) <= 0) {
      this.birdT = this.chorus.buf ? rnd(6, 16) : s.hour < 9 ? rnd(1.5, 5) : rnd(3, 9);
      if (birdK > 0.2) this.bird(birdK);
    }
    if ((this.gullT -= dt) <= 0) {
      this.gullT = rnd(7, 20);
      if (day(s.hour) && s.storm < 0.5 && (s.sea > 0.15 || s.town > 0.2)) this.gull(Math.min(1, s.sea + s.town));
    }
    if (nightK > 0.3 && !this.nightLoop.buf && s.season > 0.6) this.cricket(nightK);
    if ((this.owlT -= dt) <= 0) { this.owlT = rnd(30, 70); if (nightK > 0.4) this.owl(); }
    if (s.rain > 0.15 && (this.dripT -= dt) <= 0) { // drops pattering near by
      this.dripT = rnd(0.02, 0.2) / s.rain;
      audio.tone({ dur: 0.03, vol: 0.02 * s.rain, f: rnd(1800, 4200), f2: rnd(900, 1500), bus: "amb", pan: rnd(-0.8, 0.8) });
    }
  }

  /** a songbird: a trill, a two-note whistle or a warble */
  private bird(k: number) {
    const t0 = this.ctx!.currentTime + 0.05, pan = rnd(-0.8, 0.8), v = rnd(0.02, 0.045) * k, kind = Math.floor(Math.random() * 3);
    if (kind === 0) { const f = rnd(3800, 5200), n = 5 + Math.floor(Math.random() * 7); for (let i = 0; i < n; i++) audio.tone({ when: t0 + i * 0.07, dur: 0.05, vol: v, f, f2: f * 0.8, bus: "amb", pan }); }
    else if (kind === 1) { const f = rnd(2600, 3400); audio.tone({ when: t0, dur: 0.32, vol: v, f: f * 1.2, f2: f, bus: "amb", pan }); audio.tone({ when: t0 + 0.42, dur: 0.4, vol: v * 0.9, f: f * 0.85, f2: f * 0.8, bus: "amb", pan }); }
    else { let t = t0; for (let i = 0; i < 6 + Math.floor(Math.random() * 6); i++) { const d = rnd(0.04, 0.11), f = rnd(2400, 5200); audio.tone({ when: t, dur: d, vol: v, f, f2: f * rnd(0.7, 1.4), bus: "amb", pan }); t += d + rnd(0.02, 0.09); } }
  }
  /** a gull's cry (the recording, or made: a reedy, falling "kee-ow" a few times) */
  private gull(k: number) {
    const files = ["gull-1.mp3", "gull-2.mp3", "gull-3.mp3"].map((f) => audio.ready(f)).filter((b): b is AudioBuffer => !!b);
    const pan = rnd(-0.9, 0.9), v = rnd(0.12, 0.28) * k;
    if (files.length) { audio.playBuf(files[Math.floor(Math.random() * files.length)]!, { bus: "amb", vol: v, rate: rnd(0.92, 1.08), pan, wet: 0.15 }); return; }
    const ctx = this.ctx!, n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + 0.05 + i * rnd(0.38, 0.5), d = rnd(0.28, 0.4), f = rnd(1250, 1450);
      const o = ctx.createOscillator(); o.type = "sawtooth";
      o.frequency.setValueAtTime(f * 0.85, t); o.frequency.linearRampToValueAtTime(f * 1.15, t + d * 0.25); o.frequency.exponentialRampToValueAtTime(f * 0.7, t + d);
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 28; lg.gain.value = 30; lfo.connect(lg).connect(o.frequency);
      const bp = ctx.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1900; bp.Q.value = 2.5;
      const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.06 * k, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      const p = ctx.createStereoPanner(); p.pan.value = pan;
      o.connect(bp).connect(g).connect(p).connect(audio.bus("amb"));
      o.start(t); lfo.start(t); o.stop(t + d + 0.05); lfo.stop(t + d + 0.05);
    }
  }
  /** crickets: each one chirps three quick pulses, over and over at its own pace */
  private cricket(k: number) {
    const now = this.ctx!.currentTime;
    for (const c of this.crickets) {
      if (c.t < now) c.t = now + rnd(0, 0.5);
      while (c.t < now + 0.3) {
        for (let i = 0; i < 3; i++) audio.tone({ when: c.t + i * 0.034, dur: 0.02, vol: 0.012 * k, f: c.f, bus: "amb", pan: c.pan });
        c.t += c.rate * rnd(0.9, 1.1) + (Math.random() < 0.08 ? rnd(1, 4) : 0);
      }
    }
  }
  /** an owl, far off: hoo, hoo-hoo */
  private owl() {
    const t = this.ctx!.currentTime + 0.1, pan = rnd(-0.6, 0.6);
    for (const [d, l] of [[0, 0.35], [0.7, 0.18], [0.95, 0.45]] as const) audio.tone({ when: t + d, dur: l, vol: 0.035, f: 390, f2: 365, bus: "amb", pan });
  }
}

export const ambience = new Ambience();
audio.onStart((ctx) => ambience.start(ctx));
