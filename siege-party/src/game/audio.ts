/**
 * All the game's sound is made here: a soft bed of wind, leaves, water and birdsong made in code,
 * the knocks and clinks of work and the sounds of battle from recorded takes (samples.ts, carried
 * in the page, so it all works offline), with made-up sounds for the rest.
 */
import { SAMPLES } from "./samples";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let sfx: GainNode | null = null;
let bed: GainNode | null = null;
let noise: AudioBuffer | null = null;
/** the steady layers of the background, each with its own gain */
let wind: GainNode | null = null;
let leaves: GainNode | null = null;
let water: GainNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let rain: GainNode | null = null;
let patter: GainNode | null = null;
/** how loud everything is together: the sounds are made quiet, with room to add up */
const LOUD = 1.8;

export function unlockAudio() {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return;
  if (!ctx) {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = LOUD;
    sfx = ctx.createGain();
    bed = ctx.createGain();
    sfx.gain.value = 0.75;
    bed.gain.value = 0;
    sfx.connect(master);
    bed.connect(master);
    master.connect(ctx.destination);
    // two seconds of soft noise to make wind, leaves, water and the scrape of tools from
    const len = ctx.sampleRate * 2;
    noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = noise.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      // a pinkish noise: softer, more natural than plain hiss
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046;
      b1 = 0.963 * b1 + w * 0.2965164;
      b2 = 0.57 * b2 + w * 1.0526913;
      data[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2;
    }
    startBed();
    loadSamples();
  }
  if (ctx.state === "suspended") void ctx.resume();
}

// ── recorded sounds: a few takes of each, decoded once the sound is unlocked. Until they are ready
// (or if this browser cannot read them) the made-up sounds below play instead.
const bank: Record<string, AudioBuffer[]> = {};
const lastTake: Record<string, number> = {};
/** how loud each recorded sound sits in the mix */
const LEVEL: Record<string, number> = { chop: 0.3, pick: 0.2, hammer: 0.28, clash: 0.2, thud: 0.3, arrow: 0.24, coin: 0.12, hoe: 0.2, pluck: 0.15, splash: 0.18 };

function loadSamples() {
  if (!ctx) return;
  for (const [kind, takes] of Object.entries(SAMPLES)) {
    for (const text of takes) {
      try {
        const bin = atob(text);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        // the callback form works in older Safari as well as everywhere else
        const done = ctx.decodeAudioData(bytes.buffer, (b) => (bank[kind] ??= []).push(b), () => {}) as Promise<AudioBuffer> | undefined;
        done?.catch?.(() => {});
      } catch {
        /* this one cannot be read here: its made-up sound plays instead */
      }
    }
  }
}

/** how many recorded takes of each sound are ready to play */
export function samplesReady() {
  return Object.fromEntries(Object.entries(bank).map(([k, v]) => [k, v.length]));
}

/** Plays a recorded take of a sound, if there is one: not the same take as last time, a touch higher or lower. */
function sample(kind: string, pan: number, vol: number, at = 0) {
  const takes = bank[kind];
  if (!ctx || !sfx || !takes?.length) return false;
  let i = Math.floor(Math.random() * takes.length);
  if (takes.length > 1 && i === lastTake[kind]) i = (i + 1) % takes.length;
  lastTake[kind] = i;
  const src = ctx.createBufferSource();
  src.buffer = takes[i]!;
  src.playbackRate.value = 0.92 + Math.random() * 0.16;
  const g = ctx.createGain();
  g.gain.value = (LEVEL[kind] ?? 0.25) * vol;
  src.connect(g);
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p);
    p.connect(sfx);
  } else g.connect(sfx);
  src.start(ctx.currentTime + at);
  return true;
}

export function setMuted(muted: boolean) {
  if (!ctx || !master) return;
  master.gain.setTargetAtTime(muted ? 0 : LOUD, ctx.currentTime, 0.03);
}

export function resumeAudio() {
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

/** a looping layer of filtered noise */
function layer(type: BiquadFilterType, freq: number, q: number, rate: number) {
  const c = ctx!;
  const src = c.createBufferSource();
  src.buffer = noise;
  src.loop = true;
  src.playbackRate.value = rate;
  // start each layer at a different point of the loop so they never line up
  src.loopStart = 0;
  const f = c.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  const g = c.createGain();
  g.gain.value = 0;
  src.connect(f);
  f.connect(g);
  g.connect(bed!);
  src.start(0, Math.random() * 1.9);
  return { g, f };
}

function startBed() {
  if (!ctx || !bed) return;
  const w = layer("lowpass", 520, 0.6, 0.55);
  wind = w.g;
  windFilter = w.f;
  leaves = layer("bandpass", 3200, 0.7, 1).g;
  water = layer("lowpass", 380, 0.9, 0.42).g;
  rain = layer("highpass", 2400, 0.4, 1.1).g;
  patter = layer("bandpass", 900, 0.5, 0.8).g;
}

/** a place for one sound: its own gain, panned left or right */
function voice(pan: number, peak: number, attack: number, dur: number, at = 0) {
  if (!ctx || !sfx) return null;
  const t = ctx.currentTime + at;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  if (ctx.createStereoPanner) {
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    g.connect(p);
    p.connect(sfx);
  } else g.connect(sfx);
  return { g, t };
}

function tone(freq: number, dur: number, type: OscillatorType, peak: number, pan = 0, at = 0, slide = 1, attack = 0.005) {
  const v = voice(pan, peak, attack, dur, at);
  if (!v || !ctx) return;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, v.t);
  if (slide !== 1) osc.frequency.exponentialRampToValueAtTime(freq * slide, v.t + dur);
  osc.connect(v.g);
  osc.start(v.t);
  osc.stop(v.t + dur + 0.03);
}

function hiss(dur: number, peak: number, type: BiquadFilterType, freq: number, q = 1, pan = 0, at = 0, sweep = 1, rate = 1) {
  if (!ctx || !noise) return;
  const v = voice(pan, peak, 0.004, dur, at);
  if (!v) return;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  src.playbackRate.value = rate;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, v.t);
  if (sweep !== 1) f.frequency.exponentialRampToValueAtTime(freq * sweep, v.t + dur);
  f.Q.value = q;
  src.connect(f);
  f.connect(v.g);
  src.start(v.t, Math.random() * 1.5);
  src.stop(v.t + dur + 0.03);
}

/** How much of each layer of the background to hear: 0 to 1 each. Gusts come and go on their own. */
export function setAmbience(on: boolean, trees: number, wet: number, gust: number, wetSky = 0) {
  if (!ctx || !bed || !wind || !leaves || !water || !windFilter) return;
  rain?.gain.setTargetAtTime(wetSky * 0.05, ctx.currentTime, 1.2);
  patter?.gain.setTargetAtTime(wetSky * 0.035, ctx.currentTime, 1.2);
  const t = ctx.currentTime;
  bed.gain.setTargetAtTime(on ? 0.6 : 0, t, 0.8);
  wind.gain.setTargetAtTime(0.05 + gust * 0.09, t, 0.9);
  windFilter.frequency.setTargetAtTime(380 + gust * 420, t, 1.2);
  leaves.gain.setTargetAtTime((0.008 + gust * 0.03) * trees, t, 0.7);
  water.gain.setTargetAtTime(wet * (0.05 + 0.03 * Math.sin(t * 0.9)), t, 1.5);
}

/** a bird somewhere about: a few kinds of song */
export function bird(pan: number, vol: number) {
  if (!ctx) return;
  const kind = Math.floor(Math.random() * 4);
  const p = vol * 0.05;
  if (kind === 0) {
    // a quick trill
    const f = 3400 + Math.random() * 1400;
    const n = 3 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) tone(f * (1 + i * 0.015), 0.05, "sine", p, pan, i * 0.075, 1.18);
  } else if (kind === 1) {
    // two clear whistled notes, high then lower
    const f = 2600 + Math.random() * 900;
    tone(f, 0.22, "sine", p * 0.9, pan, 0, 1.02, 0.03);
    tone(f * 0.84, 0.26, "sine", p * 0.8, pan, 0.28, 0.98, 0.03);
  } else if (kind === 2) {
    // a rising warble
    const f = 1900 + Math.random() * 800;
    for (let i = 0; i < 3; i++) tone(f * (1 + i * 0.12), 0.09, "sine", p, pan, i * 0.11, 1.35);
  } else {
    // a single bright chirp, far away
    tone(4200 + Math.random() * 900, 0.06, "sine", p * 0.7, pan, 0, 0.72);
  }
}

/** a cricket somewhere in the grass on a warm night */
export function cricket(pan: number, vol: number) {
  if (!ctx) return;
  const f = 4300 + Math.random() * 700;
  for (let i = 0; i < 3; i++) tone(f, 0.035, "sine", vol * 0.018, pan, i * 0.06, 1);
}

/** a wolf howling, far off or near */
export function howl(pan: number, vol: number) {
  if (!ctx) return;
  const f = 380 + Math.random() * 60;
  tone(f, 0.6, "sine", vol * 0.05, pan, 0, 1.45, 0.25);
  tone(f * 1.45, 1.3, "sine", vol * 0.045, pan, 0.55, 0.82, 0.15);
  tone(f * 2.9, 1.3, "sine", vol * 0.008, pan, 0.55, 0.82, 0.15);
}

/** The sound of someone at work or in a fight, at a place in the view (pan) and a nearness (vol). */
export function work(kind: string, pan: number, vol: number) {
  if (!ctx) return;
  const v = Math.max(0.05, Math.min(1, vol));
  const w = 0.93 + Math.random() * 0.14;
  // a recorded take where there is one
  if (sample(kind, pan, v)) {
    // a bowstring's snap, then the arrow's whoosh as it flies
    if (kind === "arrow") hiss(0.16, 0.2 * v, "bandpass", 900 * w, 2.5, pan, 0.03, 2.8);
    // a mallet sometimes strikes twice
    if (kind === "hammer" && Math.random() < 0.4) sample(kind, pan, v * 0.8, 0.17);
    return;
  }
  if (kind === "chop") {
    // an axe into wood: a dull thunk with a woody knock
    hiss(0.07, 0.22 * v, "lowpass", 900 * w, 0.8, pan);
    tone(190 * w, 0.09, "triangle", 0.16 * v, pan, 0, 0.7);
    tone(420 * w, 0.04, "sine", 0.05 * v, pan, 0.005, 0.8);
  } else if (kind === "pick") {
    // a pick on rock: a bright clink
    tone(1750 * w, 0.16, "sine", 0.07 * v, pan, 0, 0.98);
    tone(2630 * w, 0.11, "sine", 0.045 * v, pan, 0, 0.98);
    hiss(0.03, 0.12 * v, "highpass", 2500, 0.7, pan);
  } else if (kind === "hammer") {
    // a mallet on timber, sometimes twice
    tone(260 * w, 0.07, "triangle", 0.14 * v, pan, 0, 0.85);
    hiss(0.04, 0.12 * v, "bandpass", 1300 * w, 1.2, pan);
    if (Math.random() < 0.4) {
      tone(250 * w, 0.06, "triangle", 0.1 * v, pan, 0.16, 0.85);
      hiss(0.03, 0.08 * v, "bandpass", 1300 * w, 1.2, pan, 0.16);
    }
  } else if (kind === "hoe") {
    // a hoe or sickle in the soil: a soft scrape
    hiss(0.16, 0.32 * v, "bandpass", 1700 * w, 0.9, pan, 0, 0.7);
  } else if (kind === "pluck") {
    // picking berries: leaves rustling
    hiss(0.18, 0.28 * v, "bandpass", 4200 * w, 0.8, pan, 0, 1.2);
  } else if (kind === "clash") {
    // swords meeting
    tone(1240 * w, 0.22, "square", 0.018 * v, pan, 0, 0.97);
    tone(2110 * w, 0.18, "sine", 0.05 * v, pan, 0, 0.99);
    tone(3330 * w, 0.12, "sine", 0.03 * v, pan, 0, 0.99);
    hiss(0.05, 0.14 * v, "highpass", 1800, 0.8, pan);
  } else if (kind === "thud") {
    // a blow that lands on a body or a wall
    hiss(0.1, 0.18 * v, "lowpass", 500 * w, 0.7, pan);
    tone(110 * w, 0.12, "sine", 0.14 * v, pan, 0, 0.6);
  } else if (kind === "arrow") {
    // a whoosh as it flies
    hiss(0.16, 0.36 * v, "bandpass", 900 * w, 2.5, pan, 0, 2.8);
  } else if (kind === "boom") {
    // a bombard firing
    hiss(0.5, 0.3 * v, "lowpass", 320, 0.7, pan, 0, 0.4);
    tone(70, 0.4, "sine", 0.22 * v, pan, 0, 0.55);
  } else if (kind === "hoof") {
    tone(150 * w, 0.04, "triangle", 0.06 * v, pan, 0, 0.8);
    tone(140 * w, 0.04, "triangle", 0.05 * v, pan, 0.09, 0.8);
  } else if (kind === "splash") {
    // oars or a net in the water
    hiss(0.22, 0.26 * v, "bandpass", 1100 * w, 0.8, pan, 0, 0.6);
  }
}

export function playSfx(name: string) {
  if (!ctx) return;
  const w = 0.96 + Math.random() * 0.08;
  if (name === "coin") {
    if (sample("coin", 0, 1)) return;
    // goods set down at a store: a soft wooden tok and a little clink
    tone(330 * w, 0.06, "triangle", 0.08, 0, 0, 0.9);
    tone(1320 * w, 0.12, "sine", 0.04, 0, 0.04);
  } else if (name === "hit") {
    work("thud", (Math.random() - 0.5) * 0.4, 0.7);
  } else if (name === "shoot") {
    work("arrow", 0, 0.6);
  } else if (name === "raise") {
    // something finished: a warm little chime
    tone(523 * w, 0.35, "sine", 0.07, 0, 0, 1, 0.01);
    tone(784 * w, 0.4, "sine", 0.05, 0, 0.09, 1, 0.01);
    tone(1046 * w, 0.45, "sine", 0.03, 0, 0.18, 1, 0.01);
  } else if (name === "ui" || name === "click") {
    // a soft wooden tick
    tone(620 * w, 0.035, "triangle", 0.05, 0, 0, 0.8);
  } else if (name === "win") {
    [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, "sine", 0.08, 0, i * 0.14, 1, 0.01));
    [262, 330, 392].forEach((f) => tone(f, 1.2, "triangle", 0.04, 0, 0.56, 1, 0.05));
  } else if (name === "thunder") {
    // a crack, then a long low roll
    hiss(0.25, 0.12, "highpass", 1800, 0.6, (Math.random() - 0.5) * 0.8, 0, 0.5);
    hiss(2.8, 0.22, "lowpass", 220, 0.7, (Math.random() - 0.5) * 0.6, 0.08, 0.35, 0.6);
    hiss(2.2, 0.12, "lowpass", 90, 0.9, 0, 0.3, 0.6, 0.5);
  } else if (name === "lose") {
    [392, 349, 294, 262].forEach((f, i) => tone(f, 0.55, "sine", 0.07, 0, i * 0.2, 1, 0.02));
  }
}
