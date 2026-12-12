// Adventure of Dimensions — sound effects. Recorded CC0 clips (assets/sfx/*.mp3, credits in docs/CREDITS.md) laid out
// in time as cues (js/sfxcues.js: wind-up -> impact(s) -> a tail as long as the effect on screen), with the procedural
// WebAudio sounds (oscillators, filtered noise, envelopes, simple FM) as the fallback while a clip is not decoded yet or
// failed to load. Shares the game's AudioContext with js/music.js but has its own bus and volume.
//
//   Sfx.init(ctx)              once, after the AudioContext exists (main.js audioInit); starts loading the clips a moment
//                              later (manifest, then the common combat / menu clips, the rest one by one in idle time)
//   Sfx.setLevel(0..3)         Off / Low / Medium / High (localStorage aod_sfx, default 2), Sfx.level
//   Sfx.play(name, o)          one-shot. o: { hero, elem, kind, tier, mat, full, dur, k, peer, dist, vol, big, item, slot, step }
//                              peer: another player's action (quieter, lowest priority); dist: metres from my hero;
//                              dur: how long the effect lasts (spins, wind-ups, ultimates) - the recorded cue follows it
//   Sfx.hold(id, k, o)         sustained voices ('charge' hum, 'fly' wind): call every frame while it lasts, k = 0..1.
//                              Stops by itself ~0.4 s after the calls stop; Sfx.release(id) stops it at once.
//   Sfx.has(name, o)           true if that cue would play recorded right now (its clips are decoded)
//   Sfx.active()               voices sounding now (debug / tests); Sfx.loaded() clips decoded; Sfx.stats() counters
//   Sfx.setSampled(false)      generated sounds only (also ?sfx=synth in the page URL)
// Mix: every voice -> bus -> level gain -> compressor -> soft clipper (ceiling 0.5 = -6 dBFS) -> destination.
// Anti-clutter: a voice budget (12 on phones, 20 on desktop) with priorities, a minimum gap and a concurrency cap per
// sound, and ducking of the same sound when it repeats fast (multi-hits, AoE); a whole cue counts as one voice until its
// last layer ends. Every play varies pitch and level a little so repeats don't sound robotic. Nothing plays while the
// context is suspended (no burst of queued sounds on iOS unlock) and everything is a no-op without a context.
import { CUES, ALIAS } from './sfxcues.js';

// clips are fetched with the same ?v= as this module (the deploy stamps it), relative to this file
const SFX_VER = (() => { try { return new URL(import.meta.url).searchParams.get('v') || ''; } catch (e) { return ''; } })();
const SFX_BASE = (() => { try { return new URL('../assets/sfx/', import.meta.url).href; } catch (e) { return 'assets/sfx/'; } })();

export const SFX_LEVELS = [0, 0.4, 0.7, 1];
export const SFX_LEVEL_NAMES = ['Off', 'Low', 'Medium', 'High'];

export function makeSfx() {
  const LOW = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
  const MAXV = LOW ? 12 : 20;
  let ctx = null, bus = null, vol = null, NB = null, level = 2;
  const voices = []; // { end, pri }
  const last = {}, holds = {};
  const R = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  let offline = false, synthOnly = false;
  function init(c, opt = {}) { // opt.raw: no compressor / clipper (level measurements only); opt.synth: generated sounds only
    if (ctx || !c) return;
    offline = typeof OfflineAudioContext !== 'undefined' && c instanceof OfflineAudioContext;
    synthOnly = !!(opt.synth || opt.raw) || offline;
    try {
      ctx = c;
      const sr = ctx.sampleRate, n = Math.floor(sr * 1.5);
      NB = ctx.createBuffer(1, n, sr); const d = NB.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      bus = ctx.createGain(); bus.gain.value = 1;
      vol = ctx.createGain(); vol.gain.value = SFX_LEVELS[level];
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.7;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 6; comp.ratio.value = 8; comp.attack.value = 0.002; comp.release.value = 0.12;
      // soft clipper: linear below 0.4, then saturates smoothly; never above 0.5 (-6 dBFS)
      const clip = ctx.createWaveShaper(), cv = new Float32Array(2049);
      for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, ax = Math.abs(x); cv[i] = ax < 0.4 ? x : Math.sign(x) * (0.4 + 0.1 * Math.tanh((ax - 0.4) / 0.1)); }
      clip.curve = cv;
      bus.connect(vol); vol.connect(hp);
      if (opt.raw) hp.connect(ctx.destination); else { hp.connect(comp); comp.connect(clip); clip.connect(ctx.destination); }
    } catch (e) { ctx = null; }
    if (ctx && !synthOnly) setTimeout(() => { if (level > 0) loadSamples(); }, 700); // after the tap that made the context
  }
  function setLevel(n) {
    level = clamp(n | 0, 0, 3);
    if (vol) vol.gain.setTargetAtTime(SFX_LEVELS[level], ctx.currentTime, 0.02);
    if (!level) for (const id in holds) release(id);
    else if (ctx && !synthOnly && !LD.started) setTimeout(loadSamples, 700);
  }
  const ready = () => ctx && bus && level > 0 && (ctx.state === 'running' || offline);

  // ---------------------------------------------------------------- primitives (each: a few nodes, no per-frame work)
  function env(g, t, a, peak, dur) {
    const G = g.gain; peak = Math.max(0.0002, peak);
    G.setValueAtTime(0.0001, t); G.exponentialRampToValueAtTime(peak, t + Math.max(0.002, a)); G.exponentialRampToValueAtTime(0.0001, t + dur);
  }
  function freq(p, t, f0, f1, dur, lin) {
    p.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) lin ? p.linearRampToValueAtTime(f1, t + dur) : p.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  }
  // oscillator f0 -> f1 with an optional low-pass sweep (fc -> fc1)
  function osc(t, type, f0, f1, dur, v, o = {}) {
    const s = ctx.createOscillator(), g = ctx.createGain();
    s.type = type; freq(s.frequency, t, f0, f1, o.sweep || dur, o.lin); if (o.det) s.detune.value = o.det;
    env(g, t, o.a || 0.004, v, dur);
    if (o.fc) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = o.q || 0.8; freq(f.frequency, t, o.fc, o.fc1 || o.fc, dur); s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(o.out || bus); s.start(t); s.stop(t + dur + 0.03);
    return s;
  }
  // filtered noise: type lowpass / highpass / bandpass, centre f0 -> f1
  function noise(t, dur, v, type, f0, f1, o = {}) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = NB; s.playbackRate.value = o.rate || R(0.9, 1.1);
    f.type = type; f.Q.value = o.q || 0.9; freq(f.frequency, t, f0, o.mid ? f0 : f1 || f0, o.sweep || dur);
    if (o.mid) { f.frequency.exponentialRampToValueAtTime(o.mid, t + dur * 0.45); f.frequency.exponentialRampToValueAtTime(f1, t + dur); }
    env(g, t, o.a || 0.004, v, dur);
    s.connect(f); f.connect(g); g.connect(o.out || bus);
    s.start(t, R(0, 1.4 - Math.min(1.3, dur)), dur + 0.05);
  }
  // crackle / debris / jingle: one noise source gated by n random spikes
  function crackle(t, dur, v, n, type, fc, q = 1.5) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = NB; f.type = type; f.frequency.value = fc; f.Q.value = q;
    const G = g.gain; G.setValueAtTime(0, t);
    for (let i = 0; i < n; i++) { const tt = t + (i + R(0, 0.8)) * dur / n, a = v * R(0.5, 1); G.setValueAtTime(0, tt); G.linearRampToValueAtTime(a, tt + 0.002); G.exponentialRampToValueAtTime(0.0005, tt + R(0.012, 0.03)); G.setValueAtTime(0, tt + 0.032); }
    s.connect(f); f.connect(g); g.connect(bus); s.start(t, R(0, 0.2), dur + 0.06);
  }
  // FM bell / clank: carrier f, modulator f*ratio, index decays with the note
  function fm(t, f, ratio, idx, dur, v) {
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.frequency.value = f; m.frequency.value = f * ratio;
    mg.gain.setValueAtTime(f * idx, t); mg.gain.exponentialRampToValueAtTime(f * idx * 0.05 + 1, t + dur);
    env(g, t, 0.003, v, dur);
    m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(bus);
    c.start(t); m.start(t); c.stop(t + dur + 0.03); m.stop(t + dur + 0.03);
  }
  // several short notes on ONE oscillator: notes [[dt, f0, f1, dur, vScale]]
  function arp(t, type, notes, v, o = {}) {
    const s = ctx.createOscillator(), g = ctx.createGain(), G = g.gain;
    s.type = type; G.setValueAtTime(0, t);
    let end = t;
    for (const [dt, f0, f1, d, k = 1] of notes) {
      const tt = t + dt; s.frequency.setValueAtTime(f0, tt); if (f1 && f1 !== f0) s.frequency.exponentialRampToValueAtTime(f1, tt + d * 0.8);
      G.setValueAtTime(0.0001, tt); G.exponentialRampToValueAtTime(v * k, tt + 0.004); G.exponentialRampToValueAtTime(0.0001, tt + d);
      end = Math.max(end, tt + d);
    }
    if (o.fc) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.fc; s.connect(f); f.connect(g); } else s.connect(g);
    g.connect(bus); s.start(t); s.stop(end + 0.03);
  }
  // pulsing noise (whirlwinds, spins): one source, gain pulsed every `per` seconds
  function whirl(t, dur, v, f0, f1, per) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), G = g.gain;
    s.buffer = NB; s.loop = true; f.type = 'bandpass'; f.Q.value = 2.2; freq(f.frequency, t, f0, f1, dur);
    G.setValueAtTime(0.0001, t);
    for (let x = 0; x < dur; x += per) { const k = Math.min(1, (x + per) / 0.2) * Math.min(1, (dur - x) / 0.3 + 0.05); G.linearRampToValueAtTime(v * k, t + x + per * 0.45); G.linearRampToValueAtTime(v * k * 0.25, t + x + per); }
    G.linearRampToValueAtTime(0.0001, t + dur + 0.05);
    s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + dur + 0.1);
  }
  const thump = (t, v, f0 = 180, f1 = 55, d = 0.12) => { osc(t, 'sine', f0, f1, d, v); osc(t, 'triangle', f0 * 2, f1 * 2, d * 0.6, v * 0.35); }; // the octave keeps it audible on phone speakers
  const whoosh = (t, v, f0, f1, d, q = 1.1, a) => noise(t, d, v, 'bandpass', f0, f1, { q, a: a || d * 0.35 });

  // ---------------------------------------------------------------- element layers (s = size 0.4 .. 2)
  function elemLayer(e, t, v, p, s = 1) {
    if (e === 'fire') {
      noise(t, 0.35 * s, v * 0.5, 'lowpass', 500 * p, 300, { mid: 2600 * p, a: 0.08 * s, q: 1.2 }); // whoosh
      crackle(t + 0.03, 0.35 * s, v * 0.45, Math.round(4 + 4 * s), 'highpass', 2500);
      osc(t, 'sine', 120 * p, 70, 0.3 * s, v * 0.3);
    } else if (e === 'water') {
      noise(t, 0.3 * s, v * 0.55, 'bandpass', 2200 * p, 450, { q: 0.8, a: 0.01 }); // splash
      const n = s > 1.2 ? 5 : s > 0.7 ? 4 : 3, b = [];
      for (let i = 0; i < n; i++) { const f = R(380, 800) * p; b.push([0.04 + i * R(0.04, 0.07) * s, f, f * 2.3, 0.05]); }
      arp(t, 'sine', b, v * 0.32);
    } else if (e === 'earth') {
      thump(t, v * 0.55, 150 * p, 45, 0.3 * s);
      noise(t, 0.45 * s, v * 0.45, 'lowpass', 700 * p, 140, { a: 0.01 });
      crackle(t + 0.02, 0.22 * s, v * 0.4, Math.round(3 + 3 * s), 'bandpass', 900 * p, 1.2); // crunch
    } else if (e === 'wind') {
      noise(t, 0.5 * s, v * 0.6, 'bandpass', 450 * p, 700, { mid: 2400 * p, q: 3.5, a: 0.15 * s }); // gust
      osc(t + 0.05, 'sine', 1100 * p, 1550 * p, 0.35 * s, v * 0.07, { a: 0.1 }); // soft whistle
    } else { // no element: a bright magic sparkle
      fm(t, 1568 * p, 2, 2, 0.3 * s, v * 0.12);
      noise(t, 0.25 * s, v * 0.2, 'highpass', 6000, 6000);
    }
  }
  const ELEM_ROOT = { fire: 523.25, water: 587.33, earth: 440, wind: 659.25, none: 523.25 };

  // ---------------------------------------------------------------- weapon swings / shots, per hero (style fallback)
  const STYLE_HERO = { melee: 'kael', arrow: 'rokh', bolt: 'luna', pierce: 'zia', bomb: 'ignis' };
  function attack(h, t, v, p, tier = 0) {
    switch (h) {
      case 'leo': // heavy pickaxe: chunky low whoosh + heft
        whoosh(t, v * 0.75, 520 * p, 230, 0.2, 0.9); osc(t, 'triangle', 170 * p, 90, 0.13, v * 0.3); break;
      case 'nerissa': // trident: swish + water blips
        whoosh(t, v * 0.7, 1500 * p, 600, 0.17, 1.1); arp(t, 'sine', [[0.03, 520 * p, 1100 * p, 0.05], [0.08, 700 * p, 1400 * p, 0.05, 0.8]], v * 0.18); break;
      case 'yuki': // twin daggers: two quick high swishes + icy tink
        whoosh(t, v * 0.55, 3300 * p, 1600, 0.075, 2); whoosh(t + 0.07, v * 0.5, 3800 * p, 1800, 0.075, 2); fm(t + 0.05, 2700 * p, 1.5, 1, 0.16, v * 0.07); break;
      case 'rokh': // bow: string twang + slap + arrow whoosh
        osc(t, 'sawtooth', 196 * p, 186 * p, 0.24, v * 0.32, { fc: 2600, fc1: 500, q: 2 });
        noise(t, 0.03, v * 0.3, 'highpass', 3000, 3000); whoosh(t + 0.02, v * 0.3, 2600 * p, 1300, 0.15, 1.4); break;
      case 'luna': // staff star bolt: shimmer + zip
        fm(t, 1568 * p, 2, 3, 0.35, v * 0.12); osc(t, 'sine', 600 * p, 1500 * p, 0.12, v * 0.2); noise(t, 0.22, v * 0.13, 'highpass', 6500, 6500, { a: 0.02 }); break;
      case 'zia': // crystal shards: glassy pings + launch
        arp(t, 'sine', [[0, 2637 * p, 0, 0.07], [0.035, 3136 * p, 0, 0.07, 0.8], [0.07, 3520 * p, 0, 0.09, 0.6]], v * 0.17);
        noise(t, 0.1, v * 0.16, 'bandpass', 5200, 4000, { q: 3 }); osc(t, 'triangle', 900 * p, 300, 0.1, v * 0.18); break;
      case 'ignis': // bomb throw: low whoosh + fuse fizz
        whoosh(t, v * 0.5, 700 * p, 300, 0.15, 1); noise(t + 0.02, 0.3, v * 0.12, 'highpass', 5000, 7000, { a: 0.02 }); crackle(t + 0.03, 0.28, v * 0.12, 6, 'highpass', 4000); break;
      default: // kael and any sword: whoosh + steel ring
        whoosh(t, v * 0.7, 2200 * p, 800, 0.15, 1.4); fm(t + 0.02, 1250 * p, 2.41, 1.5, 0.3, v * 0.1);
    }
    if (tier >= 2) fm(t + 0.03, 2093 * p, 3, 1, 0.25, v * 0.025 * tier); // brighter weapons shimmer
  }
  function hitLayer(t, v, p, mat) {
    if (mat === 'stone') { thump(t, v * 0.7, 230 * p, 90, 0.07); noise(t, 0.08, v * 0.6, 'bandpass', 1100 * p, 700, { q: 1.5 }); crackle(t, 0.06, v * 0.3, 3, 'bandpass', 2000); }
    else if (mat === 'armor') { thump(t, v * 0.6, 200 * p, 80, 0.07); fm(t, 620 * p, 2.76, 3, 0.22, v * 0.25); noise(t, 0.03, v * 0.3, 'highpass', 3000, 3000); }
    else { thump(t, v * 0.9, 190 * p, 70, 0.09); noise(t, 0.06, v * 0.5, 'lowpass', 1800 * p, 400); }
  }

  // ---------------------------------------------------------------- the catalogue
  // pri 0 ambient/peer .. 3 must play; gap = minimum seconds between two of the same; max = concurrent of the same
  const S = {
    swing: { pri: 2, gap: 0.05, max: 3, f: (t, v, p, o) => (attack(o.hero || 'kael', t, v * 0.32, p, o.tier), 0.35) },
    shoot: { pri: 2, gap: 0.05, max: 3, f: (t, v, p, o) => (attack(o.hero || 'luna', t, v * 0.32, p, o.tier), 0.35) },
    whiff: { pri: 1, gap: 0.05, max: 2, f: (t, v, p, o) => { // a miss: thin, airy, nothing lands
      const hi = o.hero === 'yuki' ? 1.5 : o.hero === 'leo' ? 0.6 : 1; whoosh(t, v * 0.14, 1800 * p * hi, 700 * hi, 0.16, 1.6); return 0.2; } },
    hit: { pri: 2, gap: 0.03, max: 4, duck: true, f: (t, v, p, o) => (hitLayer(t, v * 0.3, p, o.mat), 0.25) },
    crit: { pri: 2, gap: 0.04, max: 3, duck: true, f: (t, v, p, o) => {
      hitLayer(t, v * 0.36, p, o.mat); noise(t, 0.12, v * 0.1, 'highpass', 5000, 7000); fm(t + 0.01, 2349 * p, 1.5, 2, 0.3, v * 0.07); return 0.35; } },
    weak: { pri: 2, gap: 0.04, max: 3, duck: true, f: (t, v, p, o) => {
      hitLayer(t, v * 0.32, p, o.mat); arp(t + 0.03, 'triangle', [[0, 784 * p, 0, 0.09], [0.06, 1175 * p, 0, 0.14]], v * 0.1); return 0.25; } },
    resist: { pri: 1, gap: 0.06, max: 2, duck: true, f: (t, v, p) => { osc(t, 'triangle', 160 * p, 110, 0.13, v * 0.2, { fc: 600 }); noise(t, 0.06, v * 0.1, 'lowpass', 500, 300); return 0.15; } },
    block: { pri: 1, gap: 0.12, max: 2, f: (t, v, p) => { fm(t, 900 * p, 1.41, 2, 0.18, v * 0.08); noise(t, 0.04, v * 0.08, 'bandpass', 2500, 2500, { q: 2 }); return 0.2; } },
    kill: { pri: 2, gap: 0.06, max: 3, f: (t, v, p, o) => { // a bubbly pop + sparkle
      const big = o.big ? 1 : 0;
      osc(t, 'sine', 260 * p, 900 * p, 0.08, v * 0.2); noise(t, 0.05, v * 0.1, 'bandpass', 1500, 1500, { q: 1.5 });
      arp(t + 0.05, 'sine', [[0, 1319 * p, 0, 0.08], [0.05, 1760 * p, 0, 0.12]], v * 0.06);
      if (big) thump(t, v * 0.3, 160, 40, 0.3); return 0.3; } },
    proc: { pri: 2, gap: 0.08, max: 2, f: (t, v, p, o) => { elemLayer(o.elem, t, v * 0.32, p, 0.6); thump(t, v * 0.18, 200 * p, 70, 0.1); return 0.45; } },
    finisher: { pri: 2, gap: 0.1, max: 2, f: (t, v, p, o) => {
      elemLayer(o.elem, t, v * 0.36, p, 0.9 + 0.1 * (o.tier || 0)); thump(t, v * 0.26, 170 * p, 45, 0.25);
      fm(t + 0.04, ELEM_ROOT[o.elem || 'none'] * 2 * p, 2, 1.5, 0.4, v * 0.05 * (1 + (o.tier || 0) * 0.3)); return 0.6; } },
    chargeHalf: { pri: 3, gap: 0.1, max: 1, f: (t, v, p) => { arp(t, 'sine', [[0, 659, 0, 0.12], [0.06, 988, 0, 0.18]], v * 0.12); fm(t + 0.06, 1319, 2, 1, 0.25, v * 0.04); return 0.3; } },
    chargeFull: { pri: 3, gap: 0.1, max: 1, f: (t, v, p) => {
      arp(t, 'triangle', [[0, 880, 0, 0.1], [0.05, 1109, 0, 0.1], [0.1, 1319, 0, 0.1], [0.15, 1760, 0, 0.3]], v * 0.1);
      noise(t, 0.3, v * 0.05, 'highpass', 6000, 6000, { a: 0.05 }); fm(t + 0.15, 1760, 2, 1.5, 0.5, v * 0.06); return 0.6; } },
    power: { pri: 3, gap: 0.1, max: 2, f: (t, v, p, o) => { // the POWER attack release: weapon x1.4 + heavy body + element
      const full = !!o.full, h = o.hero || 'kael';
      attack(h, t, v * 0.42, p * (full ? 0.9 : 0.95), o.tier);
      thump(t, v * (full ? 0.4 : 0.3), 170 * p, 38, full ? 0.4 : 0.28);
      whoosh(t, v * 0.25, 900 * p, 200, full ? 0.38 : 0.28, 0.8, 0.05);
      if (h === 'rokh') noise(t, 0.02, v * 0.25, 'highpass', 2500, 2500); // crack of the full draw
      if (full) { noise(t + 0.02, 0.6, v * 0.18, 'lowpass', 3000, 180); elemLayer(o.elem, t + 0.03, v * 0.3, p, 1.1); }
      else elemLayer(o.elem, t + 0.02, v * 0.2, p, 0.6);
      return full ? 0.8 : 0.5; } },
    skill: { pri: 3, gap: 0.08, max: 3, f: (t, v, p, o) => {
      const e = o.elem || 'none', k = o.kind || 'nova', w = v * 0.36;
      switch (k) {
        case 'nova': elemLayer(e, t, w, p, 1.2); thump(t, w * 0.8, 150 * p, 40, 0.35); whoosh(t, w * 0.4, 300 * p, 1600, 0.35, 0.8); break;
        case 'volley': attack(o.hero, t, w * 0.8, p, 0); elemLayer(e, t + 0.02, w * 0.7, p, 0.7); whoosh(t, w * 0.4, 1600 * p, 600, 0.2, 1.2); break;
        case 'beam': elemLayer(e, t, w * 0.8, p, 1.3); osc(t, 'sawtooth', 220 * p, 330 * p, 0.55, w * 0.1, { fc: 500, fc1: 2200, q: 4, a: 0.04 }); fm(t, ELEM_ROOT[e] * p, 1.5, 1.2, 0.5, w * 0.12); break;
        case 'dash': whoosh(t, w * 0.8, 400 * p, 600, 0.3, 1.5); noise(t, 0.3, w * 0.3, 'bandpass', 400, 500, { mid: 2600, q: 1.5 }); elemLayer(e, t + 0.05, w * 0.5, p, 0.6); break;
        case 'meteor': elemLayer(e, t, w * 0.6, p, 0.8); osc(t + 0.05, 'sine', 2000 * p, 400, 0.7, w * 0.12, { a: 0.1 }); break;
        case 'buff': arp(t, 'triangle', [[0, 523 * p, 0, 0.18], [0.07, 659 * p, 0, 0.18], [0.14, 784 * p, 0, 0.18], [0.21, 1047 * p, 0, 0.4]], w * 0.24); fm(t + 0.21, 2093 * p, 2, 1, 0.5, w * 0.08); elemLayer(e, t, w * 0.35, p, 0.6); break;
        case 'heal': arp(t, 'sine', [[0, 659 * p, 0, 0.3], [0.09, 784 * p, 0, 0.3], [0.18, 988 * p, 0, 0.3], [0.27, 1319 * p, 0, 0.5]], w * 0.26); noise(t, 0.6, w * 0.06, 'highpass', 7000, 7000, { a: 0.2 }); break;
        case 'spin': whirl(t, clamp(o.dur || 1.2, 0.4, 3), w * 0.45, 700 * p, 1400 * p, 0.13); elemLayer(e, t, w * 0.5, p, 0.7); break;
        case 'chain': { // lightning leaping: buzzing zap with jumps + crackle
          const s = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.type = 'square'; f.type = 'bandpass'; f.frequency.value = 1800; f.Q.value = 1.2;
          for (let i = 0; i < 6; i++) s.frequency.setValueAtTime(R(90, 260), t + i * 0.05);
          env(g, t, 0.005, w * 0.12, 0.32); s.connect(f); f.connect(g); g.connect(bus); s.start(t); s.stop(t + 0.35);
          crackle(t, 0.3, w * 0.3, 8, 'highpass', 3000); elemLayer(e, t, w * 0.3, p, 0.5); break;
        }
        default: elemLayer(e, t, w, p, 1);
      }
      return k === 'spin' ? clamp(o.dur || 1.2, 0.4, 3) : 0.8; } },
    ult: { pri: 3, gap: 0.5, max: 1, f: (t, v, p, o) => { // the big moment: riser, drop, element storm, chord
      const e = o.elem || 'none', r = ELEM_ROOT[e] / 2, w = v * 0.4;
      noise(t, 0.5, w * 0.3, 'bandpass', 300, 3200, { q: 2, a: 0.45 });
      osc(t, 'sawtooth', r / 2, r, 0.5, w * 0.06, { fc: 300, fc1: 2000, a: 0.4 });
      thump(t + 0.45, w * 0.9, 200, 35, 0.7);
      elemLayer(e, t + 0.45, w * 0.9, p, 2);
      [1, 1.5, 2, 2.52].forEach((k, i) => fm(t + 0.5 + i * 0.06, r * 2 * k, 2, 1.2, 1.1, w * 0.07));
      return 1.8; } },
    impact: { pri: 1, gap: 0.07, max: 3, duck: true, f: (t, v, p, o) => { thump(t, v * 0.22, 160 * p, 40, 0.3); elemLayer(o.elem, t, v * 0.18, p, 0.6); return 0.5; } },
    boom: { pri: 1, gap: 0.06, max: 3, duck: true, f: (t, v, p, o) => { // bomb / blast
      const s = o.big ? 1.3 : 1;
      thump(t, v * 0.34, 200 * p, 40, 0.4 * s); noise(t, 0.55 * s, v * 0.3, 'lowpass', 2200 * p, 150);
      crackle(t + 0.02, 0.3 * s, v * 0.12, 5, 'lowpass', 1800); if (o.elem && o.elem !== 'none') elemLayer(o.elem, t, v * 0.15, p, 0.5); return 0.6 * s; } },
    // ---- movement
    jump: { pri: 1, gap: 0.08, max: 1, f: (t, v, p) => { osc(t, 'sine', 260 * p, 520 * p, 0.09, v * 0.11); noise(t, 0.06, v * 0.08, 'bandpass', 900, 900); return 0.1; } },
    djump: { pri: 1, gap: 0.08, max: 1, f: (t, v, p) => { noise(t, 0.16, v * 0.14, 'lowpass', 900 * p, 300, { a: 0.02 }); whoosh(t, v * 0.1, 600 * p, 1800, 0.2, 1); arp(t + 0.03, 'sine', [[0, 1047 * p, 0, 0.08], [0.04, 1568 * p, 0, 0.1]], v * 0.04); return 0.25; } },
    flap: { pri: 1, gap: 0.12, max: 1, f: (t, v, p) => { noise(t, 0.16, v * 0.16, 'lowpass', 1000 * p, 280, { a: 0.03 }); noise(t + 0.02, 0.4, v * 0.08, 'bandpass', 300, 1200, { q: 1, a: 0.15 }); return 0.4; } },
    roll: { pri: 1, gap: 0.1, max: 1, f: (t, v, p) => { whoosh(t, v * 0.18, 500 * p, 1800, 0.22, 1, 0.08); noise(t + 0.12, 0.1, v * 0.06, 'lowpass', 400, 300); return 0.25; } },
    // ---- the hero
    hurt: { pri: 3, gap: 0.12, max: 1, f: (t, v, p) => { osc(t, 'triangle', 330 * p, 160, 0.14, v * 0.15); thump(t, v * 0.2, 150, 60, 0.12); noise(t, 0.06, v * 0.1, 'lowpass', 1200, 500); return 0.15; } },
    lowhp: { pri: 2, gap: 1.2, max: 1, f: (t, v) => { thump(t, v * 0.22, 120, 55, 0.1); thump(t + 0.22, v * 0.16, 110, 50, 0.1); return 0.35; } },
    // ---- world
    dig: { pri: 0, gap: 0.08, max: 2, f: (t, v, p) => { noise(t, 0.05, v * 0.12, 'bandpass', R(700, 1100) * p, 600, { q: 1.5 }); crackle(t, 0.04, v * 0.05, 2, 'bandpass', 2400); return 0.06; } },
    place: { pri: 1, gap: 0.05, max: 2, f: (t, v, p) => { osc(t, 'sine', 380 * p, 240, 0.06, v * 0.14); noise(t, 0.03, v * 0.07, 'bandpass', 1600, 1600, { q: 2 }); return 0.07; } },
    // ---- pickups, menus
    coin: { pri: 2, gap: 0.04, max: 3, f: (t, v, p) => { arp(t, 'triangle', [[0, 988 * p, 0, 0.07], [0.07, 1319 * p, 0, 0.18]], v * 0.11); fm(t + 0.07, 2637 * p, 2, 0.6, 0.15, v * 0.02); return 0.25; } },
    pickup: { pri: 1, gap: 0.09, max: 2, f: (t, v, p) => { osc(t, 'sine', 700 * p, 1300 * p, 0.08, v * 0.09); return 0.09; } },
    level: { pri: 3, gap: 0.3, max: 1, f: (t, v) => {
      arp(t, 'triangle', [523, 659, 784, 1047, 1319].map((f, i) => [i * 0.08, f, 0, 0.22]), v * 0.1);
      fm(t + 0.4, 2093, 2, 1.2, 0.6, v * 0.06); noise(t + 0.1, 0.6, v * 0.03, 'highpass', 7000, 7000, { a: 0.2 }); return 1; } },
    equip: { pri: 2, gap: 0.08, max: 1, f: (t, v, p) => { fm(t, 700 * p, 2.76, 1.5, 0.15, v * 0.08); osc(t + 0.05, 'triangle', 450 * p, 600 * p, 0.08, v * 0.07); return 0.2; } },
    error: { pri: 2, gap: 0.15, max: 1, f: (t, v) => { arp(t, 'triangle', [[0, 233, 0, 0.1], [0.1, 175, 0, 0.16]], v * 0.13, { fc: 1500 }); return 0.28; } },
    ui: { pri: 3, gap: 0.03, max: 2, f: (t, v, p) => { osc(t, 'sine', 1000 * p, 1400 * p, 0.035, v * 0.11); return 0.04; } },
    elem: { pri: 2, gap: 0.2, max: 1, f: (t, v, p, o) => { const r = ELEM_ROOT[o.elem || 'none']; arp(t, 'sine', [[0, r, 0, 0.12], [0.07, r * 1.5, 0, 0.12], [0.14, r * 2, 0, 0.25]], v * 0.1); elemLayer(o.elem, t, v * 0.18, p, 0.5); return 0.4; } },
    // ---- bosses and monsters
    boss: { pri: 3, gap: 0.6, max: 1, f: (t, v) => { // a warm, low horn swell (big, not scary)
      osc(t, 'sawtooth', 73.4, 73.4, 1.4, v * 0.1, { fc: 300, fc1: 900, a: 0.3, det: -6 }); osc(t, 'sawtooth', 110, 110, 1.4, v * 0.08, { fc: 300, fc1: 900, a: 0.35, det: 6 });
      osc(t, 'triangle', 147, 147, 1.3, v * 0.07, { a: 0.4 }); thump(t, v * 0.25, 120, 40, 0.5); noise(t, 1.2, v * 0.08, 'lowpass', 300, 200, { a: 0.3 }); return 1.5; } },
    warn: { pri: 1, gap: 0.25, max: 2, f: (t, v, p, o) => { // boss wind-up: rising whine + swell
      const d = clamp(o.dur || 1, 0.3, 2.5);
      osc(t, 'sawtooth', 200 * p, 620 * p, d, v * 0.05, { fc: 700, fc1: 2200, a: d * 0.7 }); noise(t, d, v * 0.07, 'bandpass', 400, 1600, { q: 1.5, a: d * 0.8 }); return d; } },
    debris: { pri: 1, gap: 0.15, max: 3, f: (t, v, p, o) => { // Lava eruption: a falling rock whistles higher and louder as it comes down
      const d = clamp(o.dur || 2.5, 0.4, 2.6);
      osc(t, 'sine', 620 * p, 1750 * p, d, v * 0.045, { a: d * 0.75 }); noise(t, d, v * 0.05, 'bandpass', 700, 2300, { q: 4, a: d * 0.8 }); return d; } },
    rumble: { pri: 2, gap: 3, max: 1, f: (t, v, p, o) => { // Lava eruption: the volcano wakes (low rumble that swells, a deep thud)
      const d = clamp(o.dur || 5, 1, 6);
      noise(t, d, v * 0.32, 'lowpass', 110, 240, { a: d * 0.5 }); osc(t, 'sawtooth', 46, 40, d, v * 0.05, { fc: 160, a: d * 0.5 }); thump(t + d - 0.6, v * 0.32, 90, 36, 0.7); return d; } },
    slam: { pri: 1, gap: 0.1, max: 2, duck: true, f: (t, v, p) => { // heavy landing: thud + rumble + debris
      thump(t, v * 0.38, 140 * p, 35, 0.5); noise(t, 0.6, v * 0.3, 'lowpass', 1500 * p, 120); crackle(t + 0.03, 0.3, v * 0.14, 6, 'bandpass', 700); return 0.6; } },
    roar: { pri: 2, gap: 0.6, max: 1, f: (t, v, p) => {
      v *= 0.75;
      for (const [f, d] of [[92, -8], [97, 8]]) { const s = osc(t, 'sawtooth', f * p, f * p, 1.1, v * 0.1, { fc: 400, fc1: 300, a: 0.15, det: d }); s.frequency.linearRampToValueAtTime(f * p * 1.25, t + 0.35); s.frequency.linearRampToValueAtTime(f * p * 0.8, t + 1.1); }
      noise(t, 1, v * 0.12, 'lowpass', 600, 250, { a: 0.1 }); thump(t, v * 0.2, 110, 40, 0.6); return 1.2; } },
    strike: { pri: 1, gap: 0.12, max: 2, f: (t, v) => {
      v *= 0.7; crackle(t, 0.22, v * 0.35, 7, 'highpass', 2200); osc(t, 'sawtooth', 1400, 90, 0.2, v * 0.05); thump(t + 0.02, v * 0.3, 130, 38, 0.4); return 0.45; } },
    whirl: { pri: 1, gap: 0.3, max: 1, f: (t, v, p, o) => { const d = clamp(o.dur || 1.5, 0.4, 3); whirl(t, d, v * 0.1, 500 * p, 1100 * p, 0.16); return d; } },
    pew: { pri: 1, gap: 0.08, max: 2, f: (t, v, p) => { osc(t, 'square', 620 * p, 300, 0.12, v * 0.04, { fc: 2000 }); return 0.13; } },
  };

  // items and actions (recorded cues; until their clips are decoded they play the sound the game used before)
  const like = (n, pri = 3, gap = 0.1, max = 2) => ({ pri, gap, max, f: (t, v, p, o) => S[n].f(t, v, p, o) });
  const quiet = (pri = 2, gap = 0.15) => ({ pri, gap, max: 1, f: () => 0.1 }); // was silent before: stays silent without clips
  Object.assign(S, {
    use_potion: like('coin'), use_antidote: like('coin'), use_elixir: like('coin'), use_food: like('coin'), use_scroll: like('coin'),
    use_brew: like('level'), use_mount: like('level'), use_flask: like('boss', 3, 0.2, 1), use_treat: like('coin'),
    equip_item: like('equip', 2, 0.08, 2), enhance: like('equip'), craft: like('equip'), buy: like('coin', 2, 0.06), sell: like('coin', 2, 0.06),
    bag_open: quiet(), stash_open: like('ui', 2, 0.2, 1), chest_open: like('coin'), harvest: like('coin', 2), plant: like('equip', 2),
    loot: { pri: 2, gap: 0.06, max: 3, f: (t, v, p, o) => S[o.kind === 'coin' ? 'coin' : o.kind === 'rare' ? 'level' : 'pickup'].f(t, v, p, o) },
    fish: { pri: 2, gap: 0.08, max: 2, f: (t, v, p, o) => S[{ cast: 'roll', bite: 'weak', reel: 'coin', catch: 'level' }[o.step] || 'coin'].f(t, v, p, o) },
    cook: like('level'), sticker: like('equip', 2), journal: like('level'), quest_done: like('coin'),
    waystone_wake: like('level'), travel: quiet(2, 0.3), mount_call: like('jump', 2, 0.3, 1),
  });

  // ---------------------------------------------------------------- recorded clips: loading
  const SB = {}; // clip name -> decoded AudioBuffer
  const LD = { started: false, done: false, total: 0, loaded: 0, failed: 0, bytes: 0, error: null };
  const STAT = { rec: 0, syn: 0, last: '', len: 0 }; // plays recorded / generated, the last one and its length (s)
  let sampled = !(typeof location !== 'undefined' && /[?&]sfx=synth\b/.test(location.search || ''));
  const ELS = ['fire', 'water', 'earth', 'wind'];
  // the clips the first minute of play needs (attacks, hits, menus, potions); the rest load when the page is idle
  const FIRST = ['ui', 'swing', 'shoot', 'whiff', 'hit', 'crit', 'weak', 'resist', 'block', 'kill', 'hurt', 'lowhp', 'jump', 'djump', 'roll',
    'coin', 'pickup', 'error', 'equip', 'level', 'proc', 'finisher', 'power', 'chargeHalf', 'chargeFull', 'impact', 'boom', 'loot', 'use_potion', 'bag_open'];
  function clipsOf(names) {
    const out = new Set();
    const add = (c) => { for (const x of [].concat(c || [])) for (const e of [...ELS, 'magic']) { const n = x.replace('{e}', e); out.add(ALIAS[n] || n); } };
    for (const nm of names) { const q = CUES[nm]; if (q) for (const v of Object.values(q.v)) for (const l of v.l) add(l.c); }
    return out;
  }
  function decode(ab) {
    return new Promise((res, rej) => { try { const pr = ctx.decodeAudioData(ab, res, rej); if (pr && pr.then) pr.then(res, rej); } catch (e) { rej(e); } });
  }
  const qs = SFX_VER ? '?v=' + encodeURIComponent(SFX_VER) : '';
  async function loadClip(n) {
    const r = await fetch(SFX_BASE + n + '.mp3' + qs); if (!r.ok) throw new Error(n + ' ' + r.status);
    const ab = await r.arrayBuffer(); LD.bytes += ab.byteLength;
    SB[n] = await decode(ab); LD.loaded++;
  }
  const idle = () => new Promise((res) => (typeof requestIdleCallback === 'function' ? requestIdleCallback(() => res(), { timeout: 300 }) : setTimeout(res, 80)));
  let loading = null;
  function loadSamples() {
    if (loading || !ctx || synthOnly) return loading || Promise.resolve(LD);
    LD.started = true;
    return (loading = (async () => {
      try {
        const r = await fetch(SFX_BASE + 'manifest.json' + qs, SFX_VER && SFX_VER !== 'dev' ? {} : { cache: 'no-cache' });
        if (!r.ok) throw new Error('manifest ' + r.status);
        const man = await r.json(), have = Object.keys(man.clips || {});
        const first = [...clipsOf(FIRST)].filter((n) => have.includes(n)), rest = have.filter((n) => !first.includes(n));
        LD.total = have.length;
        const one = async (n) => { try { await loadClip(n); } catch (e) { LD.failed++; LD.error = String((e && e.message) || e); } };
        let i = 0;
        const worker = async () => { while (i < first.length) await one(first[i++]); };
        await Promise.all([worker(), worker(), worker()]);
        for (const n of rest) { await idle(); await one(n); } // one at a time, between frames
      } catch (e) { LD.error = String((e && e.message) || e); }
      LD.done = true;
      return LD;
    })());
  }

  // ---------------------------------------------------------------- recorded clips: the cue player
  const pick = (a) => (Array.isArray(a) ? a[(Math.random() * a.length) | 0] : a);
  const COND = { big: (o) => !!o.big, '!big': (o) => !o.big, elem: (o) => ELS.includes(o.elem), tier2: (o) => (o.tier || 0) >= 2, full: (o) => !!o.full };
  function variant(cue, o) {
    const vals = (cue.by || []).map((k) => (o[k] === undefined || o[k] === null ? '' : String(o[k])));
    for (let n = vals.length; n > 0; n--) { const k = vals.slice(0, n).join('.'); if (cue.v[k]) return cue.v[k]; }
    return cue.v['*'] || cue.v[Object.keys(cue.v)[0]];
  }
  // a decoded buffer for a layer's clip: a list picks one of the decoded ones; '{e}' is the element; ALIAS fills gaps
  function bufOf(c, e) {
    const names = [].concat(c).map((x) => { const n = x.replace('{e}', e); return SB[n] ? n : ALIAS[n] && SB[ALIAS[n]] ? ALIAS[n] : null; }).filter(Boolean);
    return names.length ? SB[pick(names)] : null;
  }
  // the layers of a cue for these options, each with its buffer; null if any clip is missing (the caller falls back)
  function layersOf(name, o, depth = 0) {
    const cue = CUES[name]; if (!cue || depth > 3) return null;
    const v = variant(cue, o); if (!v) return null;
    const dd = cue.dur || [1, 0.05, 10, 1], D = clamp(o.dur ?? dd[0], dd[1], dd[2]) * (dd[3] ?? 1);
    const T = (x) => (x == null ? null : typeof x === 'number' ? x : x.d * D + (x.b || 0));
    const e = ELS.includes(o.elem) ? o.elem : 'magic', out = [];
    for (const l of v.l) {
      if (l.if && COND[l.if] && !COND[l.if](o)) continue;
      if (l.inc) { const sub = layersOf(l.inc, o, depth + 1); if (!sub) return null; for (const x of sub.layers) out.push({ ...x, at: x.at + (T(l.at) || 0), g: x.g * (l.g ?? 1) * 10 ** ((sub.db - v.db) / 20) }); continue; }
      for (let i = 0; i < (l.rep || 1); i++) {
        const b = bufOf(l.c, e); if (!b) return null;
        out.push({ b, at: (T(l.at) || 0) + i * (l.every || 0), g: (l.g ?? 1) * (i ? R(0.8, 1) : 1), r: (l.r || 1) * (i ? R(0.96, 1.04) : 1), lp: l.lp, hp: l.hp,
          cut: T(l.cut), loop: T(l.loop), pulse: l.pulse, rise: l.rise, fin: T(l.fin) || 0, fout: l.fout || 0 });
      }
    }
    return out.length ? { layers: out, db: v.db || 0 } : null;
  }
  // start every layer: BufferSource (+ filter) -> gain -> bus; returns the length (s) until the last layer ends
  function playCue(L, t0, g, p) {
    g *= 10 ** (L.db / 20);
    let end = 0;
    for (const l of L.layers) {
      const b = l.b, s = ctx.createBufferSource(), v = ctx.createGain(), t = t0 + Math.max(0, l.at), r = l.r * p;
      s.buffer = b; s.playbackRate.setValueAtTime(r, t);
      let node = s;
      if (l.lp) { const q = ctx.createBiquadFilter(); q.type = 'lowpass'; q.frequency.value = l.lp; node.connect(q); node = q; }
      if (l.hp) { const q = ctx.createBiquadFilter(); q.type = 'highpass'; q.frequency.value = l.hp; node.connect(q); node = q; }
      node.connect(v); v.connect(bus);
      let stop = t + (l.loop || b.duration / r); if (l.cut != null) stop = Math.min(stop, t + Math.max(0.02, l.cut));
      if (l.rise) s.playbackRate.linearRampToValueAtTime(r * l.rise, stop);
      if (l.loop) { s.loop = true; s.loopStart = Math.min(0.05, b.duration * 0.1); s.loopEnd = b.duration - 0.05; }
      const lv = Math.max(0.0002, g * l.g), G = v.gain, fo = l.loop || (l.cut != null && l.cut < b.duration / r) || l.fout ? Math.max(l.fout, 0.06) : 0;
      if (l.fin) { G.setValueAtTime(0.0001, t); G.exponentialRampToValueAtTime(lv, t + l.fin); } else G.setValueAtTime(lv, t);
      if (l.pulse) for (let x = l.fin; x < stop - t - fo - l.pulse; x += l.pulse) { G.linearRampToValueAtTime(lv, t + x + l.pulse * 0.45); G.linearRampToValueAtTime(lv * 0.35, t + x + l.pulse); }
      if (fo) { const f0 = Math.max(t + l.fin, stop - fo); G.setValueAtTime(lv, f0); G.linearRampToValueAtTime(0.0001, stop); }
      s.start(t); s.stop(stop + 0.03); end = Math.max(end, stop - t0);
    }
    return end;
  }
  const has = (name, o = {}) => !!(sampled && ready() && CUES[name] && layersOf(name, o));

  // ---------------------------------------------------------------- voices
  function prune(now) { for (let i = voices.length - 1; i >= 0; i--) if (voices[i].end <= now) voices.splice(i, 1); }
  function play(name, o = {}) {
    if (!ready()) return false;
    const d = S[name]; if (!d) return false;
    const now = ctx.currentTime;
    let g = o.vol === undefined ? 1 : o.vol, pri = d.pri;
    if (o.peer) { g *= 0.45; pri = 0; }
    if (o.dist !== undefined) { const k = clamp(1 - o.dist / (o.peer ? 40 : 55), 0, 1); g *= Math.pow(k, 1.4); }
    if (g < 0.04) return false;
    const key = o.peer ? name + '~' : name, L = last[key] || (last[key] = { t: -9, n: 0, live: [] });
    const gap = d.gap * (o.peer ? 2 : 1);
    if (now - L.t < gap) return false;
    prune(now);
    if (pri < 3 && voices.length >= MAXV) return false;
    if (pri === 0 && voices.length >= MAXV * 0.6) return false;
    for (let i = L.live.length - 1; i >= 0; i--) if (L.live[i] <= now) L.live.splice(i, 1);
    if (L.live.length >= (d.max || 2) + (pri === 3 ? 1 : 0)) return false;
    // the same sound repeating fast (multi-hits, AoE): each extra one in the next 0.3 s is quieter
    L.n = now - L.t < 0.3 ? L.n + 1 : 0; if (d.duck) g /= 1 + 0.35 * L.n;
    L.t = now;
    const p = o.p || (o.vary === 0 ? 1 : R(0.95, 1.05));
    g *= R(0.9, 1.04);
    let dur = 0;
    const cue = sampled && CUES[name] ? layersOf(name, o) : null;
    if (cue) { try { dur = playCue(cue, now + 0.005, g, p); } catch (e) { dur = 0; } }
    if (dur > 0) { STAT.rec++; STAT.last = name + ':rec'; STAT.len = +dur.toFixed(2); }
    else {
      try { dur = d.f(now + 0.005, g, p, o) || 0.3; } catch (e) { return false; }
      STAT.syn++; STAT.last = name + ':syn'; STAT.len = +dur.toFixed(2);
    }
    const end = now + dur + 0.05; voices.push({ end, pri }); L.live.push(end);
    return true;
  }

  // ---------------------------------------------------------------- sustained voices
  const HOLD = {
    charge(o) { // power-attack hum: saw + octave through a resonant low-pass that opens as the charge fills
      const base = { earth: 82, fire: 110, water: 98, wind: 123 }[o.elem] || 98;
      const a = ctx.createOscillator(), b = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      a.type = 'sawtooth'; b.type = 'sine'; a.frequency.value = base; b.frequency.value = base * 2.01;
      f.type = 'lowpass'; f.frequency.value = 350; f.Q.value = 4; g.gain.value = 0.0001;
      a.connect(f); b.connect(f); f.connect(g); g.connect(bus); a.start(); b.start();
      return { src: [a, b], g, upd(k, t) { const fq = base * (1 + k); a.frequency.setTargetAtTime(fq, t, 0.05); b.frequency.setTargetAtTime(fq * 2.01, t, 0.05); f.frequency.setTargetAtTime(350 + 1900 * k, t, 0.05); return 0.05 + 0.05 * k; } };
    },
    fly(o) { // wind rushing past while flying: the recorded wind loop when it is decoded, its low-pass following the speed
      if (sampled && SB.wind_tail) {
        const b = SB.wind_tail, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
        s.buffer = b; s.loop = true; s.loopStart = 0.1; s.loopEnd = b.duration - 0.1; f.type = 'lowpass'; f.frequency.value = 900; g.gain.value = 0.0001;
        s.connect(f); f.connect(g); g.connect(bus); s.start();
        return { src: [s], g, upd(k, t) { f.frequency.setTargetAtTime(600 + 2400 * k, t, 0.2); return 0.12 + 0.3 * k; } };
      }
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = NB; s.loop = true; f.type = 'bandpass'; f.frequency.value = 700; f.Q.value = 0.7; g.gain.value = 0.0001;
      s.connect(f); f.connect(g); g.connect(bus); s.start();
      return { src: [s], g, upd(k, t) { f.frequency.setTargetAtTime(500 + 900 * k, t, 0.2); return 0.02 + 0.03 * k; } };
    },
  };
  function hold(id, k = 0, o = {}) {
    if (!ready() || !HOLD[id]) return;
    const now = ctx.currentTime;
    let h = holds[id];
    if (h && now - h.u < 0.06) return; // throttle the automation
    try {
      if (!h) h = holds[id] = HOLD[id](o);
      h.u = now;
      const target = h.upd(clamp(k, 0, 1), now);
      const G = h.g.gain; G.cancelScheduledValues(now); G.setTargetAtTime(target, now, 0.06); G.setTargetAtTime(0.0001, now + 0.35, 0.08); // fades out by itself if the calls stop
      clearTimeout(h.tm); h.tm = setTimeout(() => release(id), 1200);
    } catch (e) { release(id); }
  }
  function release(id) {
    const h = holds[id]; if (!h) return; delete holds[id]; clearTimeout(h.tm);
    try { const t = ctx.currentTime; h.g.gain.cancelScheduledValues(t); h.g.gain.setTargetAtTime(0.0001, t, 0.05); for (const s of h.src) s.stop(t + 0.3); } catch (e) { /* gone */ }
  }

  return {
    init, setLevel, play, hold, release, has, loadSamples,
    get level() { return level; },
    get ctx() { return ctx; },
    active() { if (ctx) prune(ctx.currentTime); return voices.length + Object.keys(holds).length; },
    loaded: () => LD.loaded,
    loadInfo: () => ({ ...LD }),
    stats: () => ({ ...STAT }),
    setSampled(on) { sampled = !!on; },
    get sampled() { return sampled; },
    names: () => Object.keys(S),
    STYLE_HERO,
  };
}

export const Sfx = makeSfx();
