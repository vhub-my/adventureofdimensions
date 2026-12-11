// Adventure of Dimensions — procedural soundtrack (WebAudio; recorded instrument notes optional, see the sampler layer).
//
// Everything is written as pattern data (melody in scale degrees, chord progressions, bass / arpeggio
// patterns, drum grids) and performed by a look-ahead scheduler that runs on setInterval against
// AudioContext.currentTime, so tempo stays rock solid even when the game's frame rate is poor.
//
// Contract (docs/DESIGN.md):
//   Music.init(audioCtx)  setEnabled(bool)  setVolume(0..1)  play(id, {fade})  stop(fade)
//   playCutscene(id)  cue(section)  sectionSeconds(id)  stinger(name)  current
// Additions:
//   Music.setNight(bool)      NIGHT TREATMENT. play('night') is a real stand-alone nocturne track, and
//                             setNight(true) (or play(id, {night:true})) is a variation applied to the
//                             zone track that is playing: ~10 % slower, drums / busy layers muted, a
//                             soft low-pass over the whole mix and the odd cricket. Use whichever suits.
//   Music.setIntensity(0..1)  phases for tracks that have them (boss0, boss8, boss9, miniboss, rift, titan):
//                             <.34 phase 0, <.67 phase 1, else phase 2; the switch lands on the next bar.
//                             null (default) = the track walks through its phases by itself.
//   tracks 'castle' (castle interior) and 'grove' (Companion Grove) are ordinary looping tracks: play(id).
//   places: 'city' (Valley City streets by day), 'citynight' (the city by lantern light), 'home' (the hero's house),
//   'town' (a small village in the wilds), 'inn' (tavern) — ordinary looping tracks too.
//   areas: 'abyss' (Sunken Abyss), 'skyisles' (Sky Isles), 'magma' (Magma Heart); 'titan' = their guardians' boss
//   theme, with intensity phases like the boss tracks.
//   stingers 'coin' 'item' 'rare' (pickups: no ducking, may retrigger fast), 'hatch' (egg / adoption), 'petlvl', 'royal'.
//   Like every stinger they are silent while setEnabled(false) — they ride the music bus and volume.
//   Music.has(id)             true when id is a looping track or playlist this build knows (for callers that fall back)
//   CHRISTMAS: play('xmas') is a playlist — Jingle Bells, Deck the Halls, We Wish You a Merry Christmas, O Christmas Tree, Silent
//   Night ('xmas1'..'xmas5', also playable on their own as loops), each once through then the next, round and round. With
//   setNight(true) the rotation favours Silent Night / O Christmas Tree and the lively carols play a little slower without drums.
//   play('xmasnight') = the night rotation regardless of setNight. Music.track = the carol sounding, Music.skip() = next carol,
//   Music.playlist('xmas') = the rotation order.
//   Music.section             cutscene section that is sounding right now (-1 when no cutscene)
//   Music.loadSamples(base, onProgress) -> Promise   RECORDED INSTRUMENTS: downloads assets/music/ (manifest.json + one mp3
//                             per voice, ~1.9 MB) and switches each voice from synth to recording as its bank decodes; never
//                             rejects, a voice whose bank fails keeps its synth. Music.samples = progress / result,
//                             Music.setSampled(false) = synth only. Can run before init (no AudioContext needed to decode).
//   Music.onSection = fn(i)   optional callback fired when a cutscene section starts sounding
// Notation used by the data below:
//   melody  "1 - 2 3' b7, . |"  scale degree, ' / , = octave up / down, b / # = chromatic, - hold, . rest
//   chords  "1 | 4 5M | 6 -"    scale-degree triads, evenly spaced inside each bar; M m d s p(ower) 7
//   arps    "0 2 3 . -"         chord-tone index (0 root, 1 third, 2 fifth, 3 root+8ve ...)
//   drums   "x..X..o."          one char per step: X accent, x hit, o ghost
// Parts may carry: d steps per token, o octave, v volume, r register, alt 1|2 (only on odd / even passes of a
// section, so loops vary), n:1 (dropped at night), cr [from,to] crescendo, g gate, tr diatonic transpose.
// Levels: at setVolume(1) zone tracks sit near -21 dBFS RMS, bosses -19, calm tracks -23; the output can
// never exceed 0.89 x volume (compressor + soft clipper), so the default 0.5 leaves room for sound effects.

const SC = {
  maj: [0, 2, 4, 5, 7, 9, 11], min: [0, 2, 3, 5, 7, 8, 10], dor: [0, 2, 3, 5, 7, 9, 10],
  phr: [0, 1, 3, 5, 7, 8, 10], lyd: [0, 2, 4, 6, 7, 9, 11], mix: [0, 2, 4, 5, 7, 9, 10],
  phd: [0, 1, 4, 5, 7, 8, 10], // phrygian dominant (desert)
};
const LOOK = 0.45, TICK = 45, PRE = 0.4; // look-ahead (s) survives main-thread stalls of ~0.4 s without dropping a note
const LOW = typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
const MAXV = LOW ? 48 : 72; // polyphony cap (notes incl. the ones pre-scheduled in the look-ahead window)

let ctx = null, M = null, on = true, vol = 0.5, timer = null;
let decks = [], cur = null, want = null, night = false, inten = null;
let live = 0, made = 0, seed = 1, lastSting = {}, coinN = 0, coinT = -9;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ low level voices
function O(type, f, t0, t1, det) { const o = ctx.createOscillator(); if (M.w[type]) o.setPeriodicWave(M.w[type]); else o.type = type; o.frequency.value = f; if (det) o.detune.value = det; o.start(t0); o.stop(t1); return o; }
function G(v) { const g = ctx.createGain(); g.gain.value = v; return g; }
function F(type, f, q) { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = Math.min(f, ctx.sampleRate * 0.45); if (q != null) b.Q.value = q; return b; }
function NZ(t0, t1) { const s = ctx.createBufferSource(); s.buffer = M.noise; s.loop = true; s.start(t0, rnd() * 1.5); s.stop(t1); return s; }
// every voice is torn down when its source ends: no node leaks over hours of play
function fin(src, nodes, undo) {
  live++; made++;
  src.onended = () => {
    live--;
    if (undo) for (const u of undo) { try { u[0].disconnect(u[1]); } catch (e) { /* gone */ } }
    for (const n of nodes) { try { n.disconnect(); } catch (e) { /* gone */ } }
  };
}
function env(p, t, a, pk, dtc, sus, dur, rtc) {
  a = Math.min(a, dur * 0.5); const rel = t + Math.max(dur, a + 0.01);
  p.setValueAtTime(0, t); p.linearRampToValueAtTime(pk, t + a); p.setTargetAtTime(pk * sus, t + a, dtc); p.setTargetAtTime(0, rel, rtc);
  return rel + rtc * 5;
}
function perc(p, t, pk, tc, a) { a = a || 0.003; p.setValueAtTime(0, t); p.linearRampToValueAtTime(pk, t + a); p.setTargetAtTime(0, t + a, tc); return t + a + tc * 4.3; }
// struck / plucked notes ring for their written length, then damp (keeps fast arpeggios cheap)
const damp = (dec, dur) => Math.min(dec, 0.06 + dur * 1.1);

// plucked string: two oscillators through a closing low-pass
function pl(t, f, v, out, dec, br, w1, w2) {
  const g = G(0), lp = F('lowpass', 1000, 0.7), end = perc(g.gain, t, v, dec);
  lp.frequency.setValueAtTime(Math.min(f * br + 600, 10000), t); lp.frequency.setTargetAtTime(f * 1.5 + 150, t, dec * 0.6);
  const a = O(w1 || 'sawtooth', f, t, end), b = O(w2 || 'triangle', f, t, end, 5);
  a.connect(lp); b.connect(lp); lp.connect(g); g.connect(out); fin(a, [a, b, lp, g]);
}
// 2-operator FM: bells, music box, glass, marimba
function fm(t, f, v, out, ratio, idx, dec, a) {
  const g = G(0), end = perc(g.gain, t, v, dec, a), c = O('sine', f, t, end), m = O('sine', f * ratio, t, end), mg = G(0);
  idx *= Math.min(1, 900 / f); mg.gain.setValueAtTime(f * idx, t); mg.gain.setTargetAtTime(f * idx * 0.05, t, dec * 0.5);
  m.connect(mg); mg.connect(c.frequency); c.connect(g); g.connect(out); fin(c, [c, m, mg, g]);
}
// sustained voice: 1-2 oscillators, low-pass (optionally swept), ADSR, shared vibrato LFO
function sv(t, f, dur, v, out, waves, det, a, s, r, c0, c1, ctc, q, vib) {
  const g = G(0), lp = F('lowpass', c1, q == null ? 0.7 : q), end = env(g.gain, t, a, v, 0.1, s, dur, r), nodes = [lp, g], undo = [];
  if (c0 !== c1) { lp.frequency.setValueAtTime(Math.min(c0, 12000), t); lp.frequency.setTargetAtTime(Math.min(c1, 12000), t, ctc || 0.05); }
  let first = null;
  for (let i = 0; i < waves.length; i++) {
    const o = O(waves[i], f, t, end, i ? det : -det);
    if (vib) { const lf = vib > 1 ? M.vibM : M.vibS; lf.connect(o.detune); undo.push([lf, o.detune]); }
    o.connect(lp); nodes.push(o); first = first || o;
  }
  lp.connect(g); g.connect(out); fin(first, nodes, undo);
}
// chord pads: strings ('pad'), dark strings ('warm'), choir (formant band-passes), tremolo strings ('trem')
const PADV = { pad: 0.065, warm: 0.075, choir: 0.12, trem: 0.13 };
function pad(kind, t, fs, dur, v, out) {
  if (sampOn && SB[kind]) return spad(kind, t, fs, dur, v, out); // recorded strings / choir once their bank is loaded
  const tr = kind === 'trem', ch = kind === 'choir';
  const a = Math.min(tr ? 0.06 : kind === 'warm' ? 0.45 : ch ? 0.22 : 0.3, dur * 0.4), r = tr ? 0.1 : 0.32;
  const two = !LOW && fs.length <= 4, g = G(0), nodes = [g], undo = [];
  const end = env(g.gain, t, a, v * PADV[kind] * (fs.length > 2 ? 1 : 1.5), 1, 1, dur, r);
  let inp;
  if (ch) {
    inp = G(1); const b1 = F('bandpass', 640, 2.2), b2 = F('bandpass', 1180, 3), b3 = F('lowpass', 450, 0.7), g3 = G(0.4), b4 = F('bandpass', 2800, 4);
    inp.connect(b1); b1.connect(g); inp.connect(b2); b2.connect(g); inp.connect(b3); b3.connect(g3); g3.connect(g); inp.connect(b4); b4.connect(g3); nodes.push(inp, b1, b2, b3, g3, b4);
  } else {
    const c = kind === 'warm' ? 900 : tr ? 2800 : 2100; inp = F('lowpass', c, 0.5);
    inp.frequency.setValueAtTime(c * 0.55, t); inp.frequency.setTargetAtTime(c * 1.3, t, a + 0.25); inp.connect(g); nodes.push(inp);
  }
  let first = null;
  fs.forEach((f, i) => {
    for (let k = 0; k < (two ? 2 : 1); k++) {
      const o = O('sawtooth', f, t, end, (k ? 9 : -7) + i * 2);
      if (ch) { M.vibS.connect(o.detune); undo.push([M.vibS, o.detune]); }
      o.connect(inp); nodes.push(o); first = first || o;
    }
  });
  let last = g;
  if (tr) { const tg = G(0.55); M.tremG.connect(tg.gain); undo.push([M.tremG, tg.gain]); g.connect(tg); nodes.push(tg); last = tg; }
  last.connect(out); fin(first, nodes, undo);
}
const INS = {
  pluck: (t, f, d, v, o) => pl(t, f, v * 0.17, o, damp(0.26, d), 7),
  oud: (t, f, d, v, o) => pl(t, f, v * 0.18, o, damp(0.17, d), 9),
  pizz: (t, f, d, v, o) => pl(t, f, v * 0.21, o, 0.085, 6),
  harp: (t, f, d, v, o) => pl(t, f, v * 0.125, o, damp(0.45, d), 5, 'triangle', 'sawtooth'),
  marimba: (t, f, d, v, o) => fm(t, f, v * 0.27, o, 4, 0.9, 0.13),
  bell: (t, f, d, v, o) => fm(t, f, v * 0.2, o, 3.5, 1.5, damp(0.7, d)),
  mbox: (t, f, d, v, o) => fm(t, f, v * 0.22, o, 4, 0.6, damp(0.42, d)),
  glass: (t, f, d, v, o) => fm(t, f, v * 0.2, o, 2, 0.45, damp(1.0, d), 0.012),
  flute: (t, f, d, v, o) => sv(t, f, d, v * 0.2, o, ['wflute'], 0, 0.05, 0.9, 0.07, f * 7, f * 7, 0, 0.5, 1),
  clar: (t, f, d, v, o) => sv(t, f, d, v * 0.15, o, ['wclar'], 0, 0.035, 0.9, 0.07, f * 9, f * 9, 0, 0.5, 1),
  reed: (t, f, d, v, o) => sv(t, f, d, v * 0.14, o, ['sawtooth'], 0, 0.025, 0.9, 0.06, 1900, 1900, 0, 3.5, 2),
  fiddle: (t, f, d, v, o) => sv(t, f, d, v * 0.12, o, ['sawtooth', 'sawtooth'], 6, 0.04, 0.9, 0.08, Math.min(f * 6, 6500), Math.min(f * 6, 6500), 0, 1, 2),
  cello: (t, f, d, v, o) => sv(t, f, d, v * 0.16, o, ['sawtooth'], 0, 0.09, 0.9, 0.14, f * 3 + 300, f * 3 + 300, 0, 0.7, 1),
  brass: (t, f, d, v, o) => sv(t, f, d, v * 0.14, o, ['sawtooth', 'sawtooth'], 7, 0.035, 0.8, 0.09, f * 1.5, Math.min(f * 5.5, 6000), 0.05, 1, 0),
  horn: (t, f, d, v, o) => sv(t, f, d, v * 0.16, o, ['whorn', 'whorn'], 4, 0.07, 0.9, 0.12, f * 1.5, f * 6, 0.09, 0.7, 0),
  lead: (t, f, d, v, o) => sv(t, f, d, v * 0.09, o, ['square', 'sawtooth'], 8, 0.015, 0.85, 0.08, f * 6, f * 3.5, 0.2, 1.5, 1),
  bass: (t, f, d, v, o) => sv(t, f, d, v * 0.125, o, ['triangle', 'sawtooth'], 0, 0.012, 0.7, 0.08, f * 8, f * 3 + 250, 0.12, 0.7, 0),
  tuba: (t, f, d, v, o) => sv(t, f, d, v * 0.17, o, ['whorn', 'sawtooth'], 6, 0.02, 0.75, 0.07, f * 7, f * 4 + 200, 0.1, 0.8, 2), // oom-pah with a wobble
  sbass: (t, f, d, v, o) => sv(t, f, d, v * 0.085, o, ['sawtooth', 'square'], 5, 0.006, 0.55, 0.05, f * 12, f * 4 + 200, 0.07, 2.5, 0),
  // town & home voices
  mand: (t, f, d, v, o) => pl(t, f, v * 0.15, o, damp(0.21, d), 12, 'sawtooth', 'square'), // bright double-course mandolin / lute
  whistle: (t, f, d, v, o) => sv(t, f, d, v * 0.19, o, ['wwhis'], 0, 0.025, 0.92, 0.05, f * 9, f * 9, 0, 0.5, 1), // recorder / tin whistle
  accord: (t, f, d, v, o) => sv(t, f, d, v * 0.1, o, ['sawtooth', 'sawtooth'], 13, 0.03, 0.95, 0.06, 2300, 2300, 0, 1.2, 0), // musette-tuned reeds beat against each other
  piano: (t, f, d, v, o) => { fm(t, f, v * 0.2, o, 1, 0.55, damp(1.3, d), 0.004); fm(t, f * 2, v * 0.045, o, 1, 0.3, damp(0.35, d), 0.002); }, // soft felt piano
  // Christmas voices
  glock: (t, f, d, v, o) => fm(t, f, v * 0.15, o, 4, 1.3, damp(1.2, d), 0.002), // glockenspiel: bright steel bars
  cel: (t, f, d, v, o) => { fm(t, f, v * 0.19, o, 4, 0.5, damp(1.0, d), 0.004); fm(t, f * 2, v * 0.035, o, 4, 0.3, damp(0.3, d), 0.003); }, // celesta
};
const BUS = { mand: 'm', whistle: 'w', accord: 'm', piano: 'w', bass: 'd', sbass: 'd', tuba: 'd', pizz: 'm', pluck: 'm', oud: 'm', marimba: 'm', brass: 'm', horn: 'w', lead: 'm', reed: 'm', clar: 'w', fiddle: 'm', cello: 'm', flute: 'w', harp: 'w', bell: 'w', mbox: 'w', glass: 'w', pad: 'm', warm: 'm', choir: 'w', trem: 'm', glock: 'w', cel: 'w' };
const LOWREG = { bass: 1, sbass: 1, tuba: 1 };
function note(i, t, n, dur, v, out) { if (PADV[i]) pad(i, t, [mtof(n)], dur, v * 2, out); else (INS[i] || INS.pluck)(t, mtof(n), dur, v, out); }

// ------------------------------------------------------------------ recorded instruments (sampler layer)
// Every INS voice, the pads and the timpani can play recorded notes (FluidR3_GM soundfont, CC BY 3.0, see docs/CREDITS.md)
// from banks built by tools/buildsamples.mjs into assets/music/. Music.loadSamples() downloads them; each voice switches
// from its synth to its bank the moment that bank is decoded, and keeps the synth if loading fails. Same note signature,
// same buses (reverb, night low-pass, ducking, fades), 2 nodes per note (source + gain), a chord pad is n sources + 1 gain.
// SB[voice] = { n: [midi], f: [Hz], b: [AudioBuffer], ls / le: [loop start / end s] (sustained voices) or null }
const SB = {};
let sampOn = true;
// per voice: g = level (matched to the synth voice: K-weighted energy of the same notes, measured offline);
// struck / plucked: ring = how long a note may ring past its written length (s), rel = damping time constant (s);
// sustained (looped): a = attack ramp (s), rel = release time constant (s), o = skip this much of a slow recorded attack
// (all of it for short notes, half for long ones) so quick lines stay on the beat; maxd = longer notes keep the synth (drones)
const SV = {
  harp: { g: 0.74, ring: 0.45, rel: 0.22 }, pluck: { g: 0.84, ring: 0.25, rel: 0.12 }, oud: { g: 0.73, ring: 0.18, rel: 0.1 },
  pizz: { g: 0.76, ring: 0.12, rel: 0.08 }, marimba: { g: 0.83, ring: 0.3, rel: 0.12 }, bell: { g: 0.83, ring: 0.5, rel: 0.35 },
  mbox: { g: 1.05, ring: 0.45, rel: 0.25 }, glass: { g: 0.98, ring: 0.6, rel: 0.3 }, mand: { g: 0.88, ring: 0.2, rel: 0.1 },
  piano: { g: 1.1, ring: 0.4, rel: 0.2 }, glock: { g: 0.77, ring: 0.5, rel: 0.25 }, cel: { g: 1.39, ring: 0.45, rel: 0.25 },
  bass: { g: 1.21, ring: 0.1, rel: 0.08, maxd: 3 }, sbass: { g: 0.64, ring: 0.06, rel: 0.05 }, timp: { g: 1.09, ring: 0.6, rel: 0.3 },
  flute: { g: 1.02, a: 0.012, o: 0.03, rel: 0.07 }, clar: { g: 0.73, a: 0.01, o: 0.02, rel: 0.07 }, reed: { g: 0.69, a: 0.01, o: 0.03, rel: 0.06 },
  fiddle: { g: 0.7, a: 0.012, o: 0.06, rel: 0.08 }, cello: { g: 0.68, a: 0.02, o: 0.07, rel: 0.12 }, brass: { g: 0.71, a: 0.008, rel: 0.08 },
  horn: { g: 0.9, a: 0.015, rel: 0.1 }, lead: { g: 0.66, a: 0.006, rel: 0.07 }, tuba: { g: 1.19, a: 0.006, rel: 0.06 },
  whistle: { g: 1.05, a: 0.01, rel: 0.05 }, accord: { g: 0.42, a: 0.01, rel: 0.06 },
  pad: { g: 0.41 }, warm: { g: 0.45 }, choir: { g: 0.39 }, trem: { g: 0.51 },
};
const nearest = (bk, f) => { const m = 69 + 12 * Math.log2(f / 440), ns = bk.n; let k = 0; for (let i = 1; i < ns.length; i++) if (Math.abs(ns[i] - m) < Math.abs(ns[k] - m)) k = i; return k; };
function src(bk, k, f) {
  const s = ctx.createBufferSource(); s.buffer = bk.b[k]; s.playbackRate.value = f / bk.f[k];
  if (bk.ls) { s.loop = true; s.loopStart = bk.ls[k]; s.loopEnd = bk.le[k]; }
  return s;
}
// one recorded note: struck voices ring on (their own decay) and are damped after dur + ring; sustained voices loop until dur
function smp(bk, sv, t, f, dur, v, out) {
  const k = nearest(bk, f), s = src(bk, k, f), g = G(0), p = g.gain, lvl = v * sv.g; let end;
  if (bk.ls) { const a = Math.min(sv.a, dur * 0.5), off = t + Math.max(dur, a + 0.01); p.setValueAtTime(0, t); p.linearRampToValueAtTime(lvl, t + a); p.setTargetAtTime(0, off, sv.rel); end = off + sv.rel * 5; }
  else { const off = t + dur + sv.ring; p.setValueAtTime(lvl, t); p.setTargetAtTime(0, off, sv.rel); end = Math.min(off + sv.rel * 5, t + bk.b[k].duration / s.playbackRate.value); }
  s.connect(g); g.connect(out); s.start(t, sv.o ? (dur < 0.5 ? sv.o : sv.o * 0.5) : 0); s.stop(end); fin(s, [s, g]);
}
// recorded chord pad: one looped source per chord tone into one envelope (attack / release as the synth pads)
function spad(kind, t, fs, dur, v, out) {
  const bk = SB[kind], a = Math.min(kind === 'trem' ? 0.06 : kind === 'warm' ? 0.45 : kind === 'choir' ? 0.22 : 0.3, dur * 0.4), r = kind === 'trem' ? 0.1 : 0.32;
  const g = G(0), end = env(g.gain, t, a, v * SV[kind].g * (fs.length > 2 ? 1 : 1.5), 1, 1, dur, r), nodes = [g]; let first = null;
  for (const f of fs) { const s = src(bk, nearest(bk, f), f); s.connect(g); s.start(t); s.stop(end); nodes.push(s); first = first || s; }
  g.connect(out); fin(first, nodes);
}
// the synth voices stay in SYN; INS[voice] plays the bank when it is there
const SYN = Object.assign({}, INS);
for (const k in SYN) INS[k] = (t, f, d, v, o) => { const bk = sampOn && SB[k], sv = SV[k]; if (bk && !(sv.maxd && d > sv.maxd)) smp(bk, sv, t, f, d, v, o); else SYN[k](t, f, d, v, o); };

// ---- loader: manifest + one mp3 per voice, a few downloads at a time, decoded at the bank's own rate (less memory)
const SL = { ready: false, done: false, loaded: 0, failed: 0, total: 0, bytes: 0, totalBytes: 0, seconds: 0, error: null };
let sLoad = null;
const DEC = {};
function decodeAt(ab, sr) {
  const g = typeof window !== 'undefined' ? window : globalThis, OAC = g.OfflineAudioContext || g.webkitOfflineAudioContext;
  let dc = DEC[sr];
  if (!dc) { try { dc = DEC[sr] = new OAC(1, 1, sr); } catch (e) { dc = ctx; } }
  if (!dc) return Promise.reject(new Error('no audio context to decode with'));
  return new Promise((res, rej) => { try { const p = dc.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); } catch (e) { rej(e); } }).then((b) => [b, dc]);
}
async function loadBank(base, id, e, thr) {
  const r = await fetch(base + e.file + '?v=' + e.v); if (!r.ok) throw new Error(e.file + ' ' + r.status);
  const ab = await r.arrayBuffer(); SL.bytes += ab.byteLength;
  const [buf, dc] = await decodeAt(ab, e.sr), x = buf.getChannelData(0), sr = buf.sampleRate, slot = Math.round(e.slot * sr), lead = Math.round(e.lead * sr), head = Math.round((e.head || 0) * sr);
  // the codec delays everything by a constant: found from the sync click (its peak), else the median note onset shift
  let off = null;
  if (e.sync != null) { const s0 = Math.round(e.sync * sr); let pk = 0, at = -1; for (let i = 0; i < Math.min(head + 4096, x.length); i++) { const a = x[i] < 0 ? -x[i] : x[i]; if (a > pk) { pk = a; at = i; } } if (pk > 0.25) off = at - s0; }
  if (off == null) {
    const ds = [];
    e.n.forEach((n, k) => { const a = head + k * slot, exp = a + lead + Math.round(e.on[k] * sr), b = Math.min(x.length, a + slot); for (let i = a; i < b; i++) if (x[i] > thr || x[i] < -thr) { ds.push(i - exp); break; } });
    ds.sort((p, q) => p - q); off = ds.length ? ds[ds.length >> 1] : 0;
  }
  const bk = { n: e.n, f: e.n.map((n, k) => mtof(n + (e.tune ? e.tune[k] / 100 : 0))), // measured tuning of each recording (cents)
    b: [], ls: e.loop ? [] : null, le: e.loop ? [] : null };
  e.n.forEach((n, k) => {
    const s0 = clamp(head + k * slot + lead + off, 0, x.length - 1), len = Math.min(Math.round(e.len[k] * sr), x.length - s0), nb = dc.createBuffer(1, len, sr);
    nb.getChannelData(0).set(x.subarray(s0, s0 + len)); bk.b.push(nb); SL.seconds += len / sr;
    if (e.loop) { bk.ls.push(e.loop[k][0] / e.sr); bk.le.push(Math.min(e.loop[k][1] / e.sr, (len - 1) / sr)); } // loop points: samples at the bank rate
  });
  SB[id] = bk;
}
function loadSamples(base, onProgress) {
  if (sLoad) return sLoad;
  base = base == null ? 'assets/music/' : String(base); if (base && !/\/$/.test(base)) base += '/';
  const tell = () => { if (onProgress) { try { onProgress(SL); } catch (e) { /* caller */ } } };
  return (sLoad = (async () => {
    try {
      const r = await fetch(base + 'manifest.json', { cache: 'no-cache' }); if (!r.ok) throw new Error('manifest ' + r.status);
      const mf = await r.json(), ids = Object.keys(mf.banks).filter((k) => mf.banks[k] && (SV[k]));
      SL.total = ids.length; SL.totalBytes = ids.reduce((s, k) => s + (mf.banks[k].bytes || 0), 0); tell();
      let next = 0;
      const worker = async () => {
        while (next < ids.length) {
          const id = ids[next++];
          try { await loadBank(base, id, mf.banks[id], mf.thr || 0.02); SL.loaded++; } catch (e) { SL.failed++; SL.error = String((e && e.message) || e); }
          tell();
        }
      };
      await Promise.all([0, 1, 2, 3].map(worker));
    } catch (e) { SL.error = String((e && e.message) || e); }
    SL.done = true; SL.ready = SL.total > 0 && SL.loaded === SL.total; tell();
    return SL;
  })());
}

// ------------------------------------------------------------------ percussion & effects
function tone(t, f0, f1, ft, v, tc, out, type) {
  const g = G(0), end = perc(g.gain, t, v, tc, 0.002), o = O(type || 'sine', f0, t, end);
  if (f1 !== f0) { o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + ft); }
  o.connect(g); g.connect(out); fin(o, [o, g]);
}
function nz(t, v, tc, out, ft, fr, q, a) {
  const g = G(0), end = perc(g.gain, t, v, tc, a || 0.002), s = NZ(t, end), fl = F(ft, fr, q);
  s.connect(fl); fl.connect(g); g.connect(out); fin(s, [s, fl, g]);
}
const DR = {
  k: (t, v, o) => { tone(t, 160, 50, 0.07, v * 0.4, 0.09, o); nz(t, v * 0.1, 0.008, o, 'highpass', 2500); },
  s: (t, v, o) => { nz(t, v * 0.26, 0.07, o, 'highpass', 1500); tone(t, 220, 160, 0.03, v * 0.2, 0.05, o, 'triangle'); },
  h: (t, v, o) => nz(t, v * 0.14, 0.018, o, 'highpass', 8000),
  O: (t, v, o) => nz(t, v * 0.14, 0.09, o, 'highpass', 7000),
  sh: (t, v, o) => nz(t, v * 0.22, 0.035, o, 'bandpass', 5500, 1.2, 0.012),
  b: (t, v, o) => nz(t, v * 0.15, 0.06, o, 'highpass', 6500),
  f: (t, v, o) => { tone(t, 135, 70, 0.05, v * 0.34, 0.12, o); nz(t, v * 0.07, 0.012, o, 'bandpass', 1200, 1); },
  F: (t, v, o) => { tone(t, 420, 300, 0.02, v * 0.2, 0.035, o, 'triangle'); nz(t, v * 0.12, 0.02, o, 'bandpass', 3000, 1); },
  t: (t, v, o) => tone(t, 230, 140, 0.06, v * 0.32, 0.15, o, 'triangle'),
  T: (t, v, o) => tone(t, 150, 88, 0.06, v * 0.36, 0.18, o, 'triangle'),
  tk: (t, v, o) => { tone(t, 118, 52, 0.07, v * 0.36, 0.24, o); nz(t, v * 0.3, 0.05, o, 'lowpass', 900); },
  ti: (t, v, o, f) => { f = f || 73; if (sampOn && SB.timp) return smp(SB.timp, SV.timp, t, f, 0.3, v, o); tone(t, f * 1.25, f, 0.04, v * 0.3, 0.32, o, 'triangle'); nz(t, v * 0.12, 0.04, o, 'lowpass', 1200); },
  c: (t, v, o) => nz(t, v * 0.24, 0.5, o, 'highpass', 4500),
  r: (t, v, o) => tone(t, 1100, 900, 0.02, v * 0.2, 0.022, o, 'triangle'),
  cl: (t, v, o) => { nz(t, v * 0.4, 0.05, o, 'bandpass', 1500, 1.2); nz(t + 0.012, v * 0.32, 0.05, o, 'bandpass', 1700, 1.2); },
  dp: (t, v, o) => tone(t, 1300 + rnd() * 500, 2600, 0.05, v * 0.16, 0.03, o), // water drip
  a: (t, v, o) => { tone(t, 1130, 1130, 1, v * 0.07, 0.09, o, 'square'); tone(t, 1667, 1667, 1, v * 0.05, 0.07, o, 'square'); },
  tb: (t, v, o) => { nz(t, v * 0.17, 0.045, o, 'bandpass', 8200, 1.4, 0.003); nz(t + 0.016, v * 0.11, 0.07, o, 'highpass', 7000); tone(t, 520, 380, 0.02, v * 0.06, 0.03, o, 'triangle'); }, // tambourine: skin + jingles
  sb: (t, v, o) => { for (let i = 0; i < 3; i++) nz(t + i * 0.009 + rnd() * 0.006, v * (0.1 - i * 0.022), 0.04 + i * 0.012, o, 'bandpass', 6400 + rnd() * 2200, 4, 0.002); tone(t, 4700 + rnd() * 500, 4700, 1, v * 0.02, 0.05, o, 'triangle'); }, // sleigh bells: a shake of little jingles
  cr: (t, v, o) => { const n = 2 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) nz(t + rnd() * 0.3, v * (0.05 + rnd() * 0.09), 0.004 + rnd() * 0.009, o, 'bandpass', 1400 + rnd() * 3600, 1.4, 0.001); }, // hearth crackle
};
const DBUS = { s: 'm', c: 'w', ti: 'm', tk: 'm', cl: 'm', a: 'm', dp: 'w', tb: 'm', cr: 'm', sb: 'm' };
// shaped noise sweep used by riser / whoosh / reverse cymbal
function sweep(t, len, v, out, ft, f0, f1, q, up) {
  const g = G(0), s = NZ(t, t + (up ? len + 0.3 : len * 1.6 + 0.3)), fl = F(ft, f0, q);
  fl.frequency.setValueAtTime(f0, t); fl.frequency.exponentialRampToValueAtTime(f1, t + len);
  g.gain.setValueAtTime(0.0001, t);
  if (up) { g.gain.exponentialRampToValueAtTime(v, t + len); g.gain.setTargetAtTime(0, t + len, 0.03); }
  else { g.gain.exponentialRampToValueAtTime(v, t + Math.min(0.12, len * 0.2)); g.gain.setTargetAtTime(0, t + len * 0.3, len * 0.28); }
  s.connect(fl); fl.connect(g); g.connect(out); fin(s, [s, fl, g]);
}
const FX = {
  crash: (t, o, v) => DR.c(t, (v || 1) * 1.3, o),
  rev: (t, o, len, v) => sweep(t, len || 1, (v || 1) * 0.16, o, 'highpass', 2500, 6000, 0.5, true),
  riser: (t, o, len, v) => { sweep(t, len || 2, (v || 1) * 0.24, o, 'bandpass', 300, 7000, 1.5, true); },
  whoosh: (t, o, len, v) => sweep(t, len || 2, (v || 1) * 0.3, o, 'bandpass', 7000, 160, 1.2, false),
  // orchestral hit: stacked saws on root/fifth/octaves + big drum + cymbal
  hit: (t, o, n, v) => {
    v = v || 1; const f = mtof(n || 38), g = G(0), lp = F('lowpass', 4200, 0.7), end = perc(g.gain, t, v * 0.05, 0.5, 0.004), nodes = [g, lp]; let first = null;
    lp.frequency.setValueAtTime(4200, t); lp.frequency.setTargetAtTime(600, t, 0.45);
    [1, 2, 3, 4, 6, 8].forEach((m, i) => { const os = O('sawtooth', f * m, t, end, i % 2 ? 7 : -7); os.connect(lp); nodes.push(os); first = first || os; });
    lp.connect(g); g.connect(o); fin(first, nodes);
    DR.tk(t, v * 0.9, o); DR.c(t, v * 1.1, o); tone(t, 80, 42, 0.25, v * 0.2, 0.35, o);
  },
  rock: (t, o, v) => { v = v || 1; DR.tk(t, v, o); nz(t, v * 0.3, 0.16, o, 'lowpass', 1600); for (let i = 0; i < 4; i++) nz(t + 0.09 + i * 0.07 + rnd() * 0.03, v * 0.12, 0.03, o, 'bandpass', 900 + rnd() * 1500, 2); }, // rockfall
  toll: (t, o, n, v) => fm(t, mtof(n || 50), (v || 1) * 0.22, o, 3.5, 2.2, 1.6),
  // floorboard creak: slow pulse train ringing two narrow resonances
  creak: (t, o, len, v) => {
    len = len || 1.1; v = (v || 1) * 0.5; const g = G(0), b1 = F('bandpass', 900, 7), b2 = F('bandpass', 2100, 9), end = t + len + 0.15, os = O('sawtooth', 26, t, end);
    os.frequency.setValueAtTime(24, t); os.frequency.linearRampToValueAtTime(50, t + len * 0.45); os.frequency.linearRampToValueAtTime(33, t + len * 0.7); os.frequency.linearRampToValueAtTime(72, t + len);
    b1.frequency.setValueAtTime(800, t); b1.frequency.linearRampToValueAtTime(1350, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.07); g.gain.setValueAtTime(v, t + len * 0.8); g.gain.linearRampToValueAtTime(0, t + len + 0.05);
    os.connect(b1); os.connect(b2); b1.connect(g); b2.connect(g); g.connect(o); fin(os, [os, b1, b2, g]);
  },
  shatter: (t, o, v) => { v = v || 1; nz(t, v * 0.22, 0.12, o, 'highpass', 4000); for (let i = 0; i < 8; i++) fm(t + i * 0.045 + rnd() * 0.03, 1500 + rnd() * 3200, v * 0.07, o, 2.76, 1.2, 0.25); },
  sparkle: (t, o, n, v) => { [0, 4, 7, 12, 16].forEach((s, i) => fm(t + i * 0.055, mtof((n || 84) + s), (v || 1) * 0.07, o, 3.5, 1, 0.3)); },
  cricket: (t, o, v) => { for (let i = 0; i < 3; i++) tone(t + i * 0.085, 4300, 4300, 1, (v || 1) * 0.018, 0.02, o); },
  birds: (t, o, v) => { [0, 0.13, 0.31, 0.42].forEach((d, i) => tone(t + d, 2300 + i * 260, 3300 + i * 300, 0.07, (v || 1) * 0.07, 0.035, o)); },
  owl: (t, o, v) => { tone(t, 410, 380, 0.2, (v || 1) * 0.09, 0.1, o); tone(t + 0.36, 400, 360, 0.3, (v || 1) * 0.09, 0.16, o); },
  whisper: (t, o, v) => {
    v = (v || 1) * 0.11; const g = G(0), s = NZ(t, t + 1.5), fl = F('bandpass', 2300, 1.6);
    g.gain.setValueAtTime(0, t); [0.0, 0.26, 0.5, 0.78, 1.02].forEach((d, i) => { g.gain.linearRampToValueAtTime(v * (i % 2 ? 0.7 : 1), t + d + 0.07); g.gain.linearRampToValueAtTime(v * 0.12, t + d + 0.2); });
    g.gain.linearRampToValueAtTime(0, t + 1.4); s.connect(fl); fl.connect(g); g.connect(o); fin(s, [s, fl, g]);
  },
  // distant whale song: two soft partials gliding up and settling (n = midi note of the call)
  whale: (t, o, n, v) => {
    const f = mtof(n || 55), d = 2.6, end = t + d + 1.2, g = G(0), bg = G(0.25), lp = F('lowpass', 1100, 0.7);
    const a = O('sine', f, t, end), b = O('triangle', f * 2, t, end, 5);
    [[a, 1], [b, 2]].forEach(([x, k]) => { x.frequency.setValueAtTime(f * k, t); x.frequency.linearRampToValueAtTime(f * k * 1.33, t + 0.9); x.frequency.linearRampToValueAtTime(f * k * 1.12, t + d); });
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((v || 1) * 0.08, t + 0.5); g.gain.setTargetAtTime(0, t + d - 0.5, 0.25);
    a.connect(lp); b.connect(bg); bg.connect(lp); lp.connect(g); g.connect(o); fin(a, [a, b, bg, lp, g]);
  },
  bubble: (t, o, v) => { for (let i = 0; i < 4; i++) tone(t + i * 0.08 + rnd() * 0.05, 450 + rnd() * 450, 1300 + rnd() * 900, 0.05, (v || 1) * 0.05, 0.03, o); },
  chimes: (t, o, n, v) => { const pc = [0, 2, 4, 7, 9, 12, 14, 16]; for (let i = 0; i < 5; i++) fm(t + i * 0.12 + rnd() * 0.07, mtof((n || 84) + pc[Math.floor(rnd() * pc.length)]), (v || 1) * 0.055, o, 3.5, 0.5, 0.9); }, // wind chimes (major pentatonic above n)
};

// ------------------------------------------------------------------ pattern compiler
const CH = {}, MEL = {}, ARP = {};
function chord(tok, key, scn) {
  const id = tok + '/' + key + '/' + scn; if (CH[id]) return CH[id];
  const mm = /^([b#]?)([1-7])([Mmdsp]?)(7?)$/.exec(tok); if (!mm) return chord('1', key, scn);
  const sc = SC[scn], dg = +mm[2] - 1, root = sc[dg] + (mm[1] === 'b' ? -1 : mm[1] === '#' ? 1 : 0);
  const up = (k) => sc[(dg + k) % 7] + (dg + k >= 7 ? 12 : 0) - sc[dg];
  const q = mm[3]; let iv = q === 'M' ? [0, 4, 7] : q === 'm' ? [0, 3, 7] : q === 'd' ? [0, 3, 6] : q === 's' ? [0, 5, 7] : q === 'p' ? [0, 7, 12] : [0, up(2), up(4)];
  if (mm[4]) iv = iv.concat(q === 'M' ? 10 : up(6));
  return (CH[id] = { pc: ((key + root) % 12 + 12) % 12, iv });
}
function ctone(ch, n, r) { const k = ch.iv.length, o = Math.floor(n / k); return r + ((ch.pc - r) % 12 + 12) % 12 + ch.iv[n - o * k] + 12 * o; }
function mel(str) {
  if (MEL[str]) return MEL[str]; const out = [];
  for (const tk of str.replace(/\|/g, ' ').trim().split(/\s+/)) {
    if (tk === '-') out.push({ h: 1 }); else if (tk === '.') out.push({ r: 1 });
    else {
      const mm = /^([b#]?)([1-7])([',]*)$/.exec(tk); if (!mm) { out.push({ r: 1 }); continue; }
      let oct = 0; for (const c of mm[3]) oct += c === "'" ? 1 : -1;
      out.push({ deg: +mm[2] - 1, acc: mm[1] === 'b' ? -1 : mm[1] === '#' ? 1 : 0, oct });
    }
  }
  return (MEL[str] = out);
}
function arp(str) {
  if (ARP[str]) return ARP[str];
  return (ARP[str] = str.replace(/\|/g, ' ').trim().split(/\s+/).map((tk) => (tk === '-' ? { h: 1 } : tk === '.' || isNaN(+tk) ? { r: 1 } : { n: +tk })));
}
function compile(def, sec) {
  if (sec._ev) return sec;
  const bar = sec.bar || def.bar || 16, spb = sec.spb || def.spb || 4, total = sec.bars * bar;
  const key = sec.key != null ? sec.key : def.key, scn = sec.sc || def.sc || 'maj', sc = SC[scn];
  const ev = new Array(total), add = (s, e) => { if (s < total) (ev[s] || (ev[s] = [])).push(e); };
  const inSc = (n) => sc.indexOf(((n - key) % 12 + 12) % 12) >= 0;
  // chord track
  const chAt = new Array(total), chStart = [], cb = (sec.ch || '1').split('|').map((x) => x.trim()).filter(Boolean); let last = null;
  for (let b = 0; b < sec.bars; b++) {
    const tk = cb[b % cb.length].split(/\s+/), n = tk.length;
    for (let j = 0; j < n; j++) {
      const s0 = b * bar + Math.round(j * bar / n), s1 = b * bar + Math.round((j + 1) * bar / n);
      if (tk[j] !== '-' && tk[j] !== '.') { const c = chord(tk[j], key, scn); if (c !== last) chStart.push(s0); last = c; }
      for (let s = s0; s < s1; s++) chAt[s] = last;
    }
  }
  for (const p of sec.p) {
    const pv = p.v == null ? 1 : p.v, cr = p.cr, vol = (s) => pv * (cr ? cr[0] + (cr[1] - cr[0]) * s / total : 1);
    const bus = p.bus || BUS[p.i] || 'm';
    if (p.m || p.a) {
      const isM = !!p.m, tk = isM ? mel(p.m) : arp(p.a), d = p.d || 2, n = Math.ceil(total / d), r = p.r || (LOWREG[p.i] ? 36 : 55); let c = null;
      for (let j = 0; j < n; j++) {
        const k = tk[j % tk.length], s = j * d;
        if (k.h) { if (c) c.len += d; continue; }
        c = null; if (k.r) continue;
        let nn;
        if (isM) { let di = k.deg + (p.tr || 0); const oc = k.oct + (p.o || 0) + Math.floor(di / 7); di = ((di % 7) + 7) % 7; nn = key + sc[di] + k.acc + 12 * oc; }
        else nn = ctone(chAt[s], k.n, r) + 12 * (p.o || 0);
        c = { k: 0, p, i: p.i, n: nn, len: d, v: vol(s) * (s % spb ? 0.86 : 1), b: bus, pr: isM ? 1 : 0, x: inSc(nn) ? 0 : 1 };
        add(s, c);
      }
    } else if (p.c || p.st) {
      const r = p.r || 53, voice = (ch) => { const o = []; for (const iv of ch.iv) { const m = r + ((ch.pc + iv - r) % 12 + 12) % 12; if (o.indexOf(m) < 0) o.push(m); } return o; };
      if (p.c) for (let i = 0; i < chStart.length; i++) { const s0 = chStart[i], s1 = i + 1 < chStart.length ? chStart[i + 1] : total; add(s0, { k: 1, p, i: p.i, ns: voice(chAt[s0]), len: s1 - s0, v: vol(s0), b: bus }); }
      else {
        const pat = p.st.replace(/[\s|]/g, ''), d = p.d || 2;
        for (let s = 0; s < total; s += d) { const c = pat[(s / d) % pat.length]; if (c !== 'x' && c !== 'X' && c !== 'o') continue; add(s, { k: 1, p, i: p.i, ns: voice(chAt[s]), len: (p.len || 1) * d, v: vol(s) * (c === 'X' ? 1.2 : c === 'o' ? 0.55 : 1), b: bus }); }
      }
    } else if (p.dr) {
      const d = p.d || 1;
      for (const name in p.dr) {
        const pat = p.dr[name].replace(/[\s|]/g, '');
        for (let s = 0; s < total; s += d) {
          const c = pat[(s / d) % pat.length]; if (c !== 'x' && c !== 'X' && c !== 'o') continue;
          const e = { k: 2, p, n: name, v: vol(s) * (c === 'X' ? 1.15 : c === 'o' ? 0.45 : 0.85), b: DBUS[name] || 'd' };
          if (name === 'ti') e.f = mtof(41 + ((chAt[s].pc - 41) % 12 + 12) % 12);
          add(s, e);
        }
      }
    } else if (p.fx) for (const f of p.fx) add(f[0], { k: 3, p, n: f[1], a: f[2], a2: f[3], b: p.bus || 'w' });
  }
  sec._ch = chAt; sec._ev = ev; sec._total = total; sec._bar = bar; sec._spb = spb; sec._sd = 60 / (sec.bpm || def.bpm) / spb; sec._key = key; sec._sc = sc;
  return sec;
}

// ------------------------------------------------------------------ composition data
const m = (i, s, o) => Object.assign({ i, m: s }, o), a = (i, s, o) => Object.assign({ i, a: s }, o);
const c = (i, o) => Object.assign({ i, c: 1 }, o), st = (i, s, o) => Object.assign({ i, st: s }, o);
const dr = (pats, o) => Object.assign({ dr: pats }, o), fx = (list, o) => Object.assign({ fx: list }, o);
const head = (n, s) => s + '.'.repeat(n - s.length), tail = (n, s) => '.'.repeat(n - s.length) + s; // one-off hits in long drum grids

// MAIN THEME — the adventure leitmotif (8 bars of 4/4, eighth-note tokens)
const TH_A = "1 - - 2 3 - 5 - | 6 - 5 3 5 - - - | 1' - - 7 6 - 5 - | 3 - 2 1 2 - - -";
const TH_B = "1 - - 2 3 - 5 - | 6 - 5 3 5 - - 1' | 2' - - 1' 7 - 5 - | 1' - - - - - - -";
// alto harmony for the theme (chord tones under the melody)
const TH_HA = '5, - - 7, 1 - 3 - | 4 - 3 1 3 - - - | 6 - - 5 4 - 3 - | 1 - 7, 6, 7, - - -';
const TH_HB = '5, - - 7, 1 - 3 - | 4 - 3 1 3 - - 5 | 7 - - 6 5 - 2 - | 3 - - - - - - -';
const TH_H = TH_HA + ' | ' + TH_HB;
const TH = TH_A + ' | ' + TH_B, TH_CA = '1 | 4 1 | 6 4 | 1 5', TH_CB = '1 | 4 1 | 5 | 1', TH_C = TH_CA + ' | ' + TH_CB;
// VILLAIN MOTIF — Malgrath: minor third, tritone, then the half-step sigh
const VIL = '1 . 3 . #4 - - 3 | 1 - b2 - 1 - - -';
// LULLABY — the main theme's head as a music-box waltz (quarter-note tokens, 3/4)
const LUL = '1 - 2 | 3 - 5 | 6 - 5 | 3 - -';
const LUL2 = "1' - 7 | 6 - 5 | 3 2 1 | 2 - -", LUL3 = "1' - 7 | 6 - 5 | 3 - 2 | 1 - -";
// TITLE THEME — village jig in 6/8 (eighth-note tokens)
const TI_A = "1 - 1 3 2 1 | 5 - 5 5 - 3 | 6 - 6 5 4 3 | 2 - 3 2 - 5, | 1 - 1 3 2 1 | 5 - 5 1' - 7 | 6 5 4 3 4 2 | 1 - - 1 - .";
const TI_B = "3' - 1' 5 1' 3' | 2' - 7 5 7 2' | 1' - 6 4 6 1' | 7 6 5 2' - - | 3' - 1' 5 1' 3' | 2' - 7 5 7 2' | 1' 7 6 5 4 2 | 1 - - 1 - .";
const TI_BH = "1' - 5 3 5 1' | 7 - 5 2 5 7 | 6 - 4 1 4 6 | 5 4 3 7 - - | 1' - 5 3 5 1' | 7 - 5 2 5 7 | 6 5 4 3 2 7, | 3 - - 3 - .";
const TI_CA = '1 | 1 | 4 | 5 | 1 | 1 6 | 4 5 | 1', TI_CB = '1 | 5 | 4 | 5 | 1 | 5 | 4 5 | 1';
const FAN = "1 . 1 1 3 - 5 - | 1' - - 5 3 - 5 - | 6 - 6 6 7 - 7 7 | 1' - - - - - - -";
const FAN_H = '5, . 5, 5, 1 - 3 - | 5 - - 3 1 - 3 - | 4 - 4 4 5 - 5 5 | 3 - - - - - - -';

const T = {};
// ---- title: warm village folk dance, D major 6/8
T.title = { key: 62, sc: 'maj', bpm: 116, bar: 6, spb: 3, s: [
  { bars: 8, ch: TI_CA, p: [m('pluck', TI_A, { d: 1 }), a('bass', '0 . . 2 . .', { d: 1, r: 38, v: 0.8 }), st('harp', '. . x . . x', { d: 1, v: 0.4, r: 57 }), c('warm', { v: 0.35 }), dr({ f: 'x..x..', F: '..o.oo', sh: 'o.oo.o' }, { v: 0.8 })] },
  { bars: 8, ch: TI_CA, p: [m('pluck', TI_A, { d: 1, v: 0.8 }), m('flute', TI_A, { d: 1, o: 1, v: 0.75 }), a('bass', '0 . 0 2 . 2', { d: 1, r: 38, v: 0.8 }), st('harp', '. . x . . x', { d: 1, v: 0.4, r: 57 }), c('warm', { v: 0.35 }), dr({ f: 'x..x..', F: '..o.oo', b: '..x..x', sh: 'o.oo.o' }, { v: 0.8 })] },
  { bars: 8, ch: TI_CB, p: [m('flute', TI_B, { d: 1 }), a('pluck', '0 1 2 3 2 1', { d: 1, r: 50, v: 0.5 }), a('bass', '0 . . 2 . 0', { d: 1, r: 38, v: 0.8 }), c('pad', { v: 0.35 }), dr({ f: 'x..x..', F: '..o.oo', b: '..x..x', sh: 'oooooo' }, { v: 0.8 })] },
  { bars: 8, ch: TI_CB, p: [m('flute', TI_B, { d: 1 }), m('fiddle', TI_BH, { d: 1, v: 0.5 }), m('pluck', TI_B, { d: 1, o: -1, v: 0.55 }), a('bass', '0 . 0 2 . 2', { d: 1, r: 38, v: 0.8 }), st('harp', '. . x . . x', { d: 1, v: 0.4, r: 57 }), c('pad', { v: 0.35 }), dr({ f: 'x..x..', F: '..o.oo', b: '..x..x', sh: 'oooooo', cl: '...x..' }, { v: 0.8 })] },
] };
// ---- zone0 valley: pastoral G major, flute + harp; main theme as the B strain
const Z0A = "5 - 3 - 1 - 2 3 | 4 - 6 - 5 - - - | 5 - 3 - 1 - 2 3 | 2 - - - - - 5, - | 6, - 1 - 4 - 3 2 | 3 - 5 - 1' - - 7 | 6 - 5 3 4 - 2 - | 1 - - - - - . .";
const Z0C = '3 - - - 1 - - - | 6, - - - 5, - - - | 1 - - - 3 - - - | 2 - - - 7, - - - | 1 - - - 6, - - - | 5, - - - 1 - - - | 6, - - - 7, - - - | 1 - - - - - - -';
T.zone0 = { key: 67, sc: 'maj', bpm: 92, s: [
  { bars: 8, ch: '1 | 4 1 | 1 | 5 | 4 | 1 6 | 2 5 | 1', p: [m('flute', Z0A), m('cello', Z0C, { o: -1, v: 0.5, alt: 2 }), a('harp', '0 2 3 2 4 2 3 2', { v: 0.5, n: 1 }), a('bass', '0 - - - 2 - - -', { r: 36, v: 0.7 }), c('warm', { v: 0.4 }), dr({ sh: '..o...o...o...o.' }, { v: 0.6, n: 1, alt: 2 })] },
  { bars: 8, ch: TH_C, p: [m('harp', TH, { v: 1 }), m('flute', TH, { o: 1, v: 0.5, alt: 2 }), m('clar', TH_H, { v: 0.4, alt: 2 }), a('pluck', '0 2 3 2 4 2 3 2', { v: 0.35, n: 1 }), a('bass', '0 - - 0 2 - - -', { r: 36, v: 0.7 }), c('pad', { v: 0.4 }), dr({ f: 'x.......x.......', F: '....o.o.....o.o.', sh: '..o...o...o...o.' }, { v: 0.6, n: 1 })] },
] };
// ---- zone1 woods: mysterious D dorian 6/8, clarinet + marimba + pizzicato
const Z1A = "1 - 3 4 - 5 | 6 - 5 4 - 3 | 4 - 2 1 - 7, | 1 - - - - . | 5 - 6 7 - 1' | 2' - 1' 7 - 5 | 6 - 4 3 - 2 | 1 - - - - .";
const Z1B = "1 - 2 3 - 5 | 6 - 5 3 - - | 1' - 7 6 - 5 | 3 - 2 1 - - | 4 - 3 4 - 6 | 5 - 3 1 - - | 2 - 3 4 3 2 | 1 - - - - .";
T.zone1 = { key: 62, sc: 'dor', bpm: 72, bar: 6, spb: 3, s: [
  { bars: 8, ch: '1 | 4 | 7 | 1 | 5 | 7 | 4 | 1', p: [m('clar', Z1A, { d: 1 }), m('glass', ". . . . . . | . . . . 3' 5' | . . . . . . | 1'' . . 5' . . | . . . . . . | . . . . 2'' 7' | . . . . . . | 5' . . 1'' . .", { d: 1, v: 0.35, alt: 2 }), a('marimba', '0 . 2 3 . 2', { d: 1, r: 50, v: 0.5, n: 1 }), a('pizz', '0 . . . . 2', { d: 1, r: 38, v: 0.8 }), c('warm', { v: 0.45, r: 50 })] },
  { bars: 8, ch: '1 | 4 | 5 | 1 | 4 | 1 | 7 | 1', p: [m('flute', Z1B, { d: 1 }), m('clar', Z1B, { d: 1, tr: -2, v: 0.35, alt: 2 }), a('marimba', '0 2 3 0 2 3', { d: 1, r: 50, v: 0.45, n: 1 }), a('pizz', '0 . . 2 . .', { d: 1, r: 38, v: 0.8 }), c('warm', { v: 0.45, r: 50 }), dr({ f: 'x..o..', r: '....x.' }, { v: 0.6, n: 1 })] },
] };
// ---- zone2 sand: exotic E phrygian-dominant, shawm + oud + darbuka
const Z2A = '1 - 2 3 2 1 7, 1 | 2 - - 1 7, - 1 - | 4 - 5 4 3 2 3 4 | 3 - - 2 1 - - - | 5 - 6 5 4 3 4 5 | 6 - 5 4 5 - - - | 4 3 2 3 4 3 2 1 | 7, - 2 - 1 - - -';
const Z2B = "1 - - 2 3 - 5 - | 6 - 5 3 5 - - - | 1' - - 7 6 - 5 - | 4 3 2 3 1 - - - | 5 - 5 6 7 - 1' - | 2' - 1' 7 1' - - - | 6 5 4 3 4 3 2 1 | 2 - 7, - 1 - - -";
const Z2D = { f: 'x.......x.......', F: '..x.o.x...o.x.o.' };
T.zone2 = { key: 64, sc: 'phd', bpm: 104, s: [
  { bars: 8, ch: '1 | 2 | 4 | 1 | 4 | 1 | 7 | 1', p: [m('reed', Z2A), m('oud', Z2A, { o: -1, v: 0.5, alt: 2 }), a('oud', '0 . 0 2 . 0 3 2', { r: 52, v: 0.5 }), a('bass', '0 . . 0 0 . 2 .', { r: 40, v: 0.7 }), c('warm', { v: 0.3, r: 52 }), dr(Object.assign({ b: 'o.o.o.o.o.o.o.o.' }, Z2D), { v: 0.75, n: 1 })] },
  { bars: 8, ch: '1 | 4 1 | 4 | 2 1 | 1 | 2 1 | 4 | 2 1', p: [m('oud', Z2B, { v: 1 }), m('reed', Z2B, { v: 0.6, alt: 2 }), m('flute', Z2B, { o: 1, v: 0.35, alt: 2 }), a('bass', '0 . . 0 0 . 2 .', { r: 40, v: 0.7 }), c('warm', { v: 0.35, r: 52 }), dr(Object.assign({ b: 'x.o.x.o.x.o.x.oo', cl: '............x...' }, Z2D), { v: 0.75, n: 1 })] },
] };
// ---- zone3 water: flowing F lydian, harp waves + glass bells
const Z3A = "3 - - 5 4 - 3 - | 2 - - - 1 - 2 - | 3 - - 5 7 - 6 - | 5 - - - - - . . | 6 - - 1' 7 - 5 - | 4 - - 6 4 - 2 - | 2 - 3 4 3 - 2 - | 1 - - - - - . .";
const Z3B = "5 - 6 7 1' - 7 6 | 5 - 3 - 4 - - - | 5 - 6 7 1' - 2' 3' | 2' - - - 7 - - - | 1' - 7 6 5 - 6 7 | 6 - 5 4 2 - - - | 4 - 3 2 3 - 5 - | 1 - - - - - . .";
T.zone3 = { key: 65, sc: 'lyd', bpm: 80, s: [
  { bars: 8, ch: '1 | 2 | 1 | 3 | 6 | 2 | 5 | 1', p: [m('glass', Z3A, { o: 1, v: 0.9 }), m('flute', Z3A, { v: 0.4, alt: 2 }), a('harp', '0 1 2 3 4 3 2 1', { d: 1, r: 53, v: 0.45 }), a('bass', '0 - - - - - 2 -', { r: 41, v: 0.6 }), c('pad', { v: 0.4 })] },
  { bars: 8, ch: '1 | 3 2 | 1 | 5 | 6 | 2 | 5 | 1', p: [m('flute', Z3B), m('glass', Z3B, { o: 1, v: 0.35, alt: 2 }), a('harp', '0 2 3 4 5 4 3 2', { d: 1, r: 53, v: 0.45 }), a('bass', '0 - - 0 - - 2 -', { r: 41, v: 0.6 }), c('pad', { v: 0.4 }), dr({ sh: 'o...o.o.o...o.o.' }, { v: 0.5, n: 1 })] },
] };
// ---- zone4 mountains: majestic Bb mixolydian, horn + strings + timpani; main theme as B
const Z4A = "1 - - - 5 - - - | 4 - 3 - 2 - 1 - | 7, - - - 2 - - 4 | 5 - - - - - . 5 | 1' - - - 7 - 5 - | 4 - - - 5 - 6 - | 7 - - 6 5 - 4 - | 5 - - - - - . .";
T.zone4 = { key: 58, sc: 'mix', bpm: 84, s: [
  { bars: 8, ch: '1 | 4 | 7 | 1 | 1 | 4 | 7 | 1', p: [m('horn', Z4A), m('fiddle', Z4A, { o: 1, v: 0.3, alt: 2 }), a('harp', '0 2 3 2 4 2 3 2', { r: 58, v: 0.4, n: 1 }), a('bass', '0 - - - - - 2 -', { r: 34, o: 1, v: 0.6 }), c('pad', { v: 0.5, r: 58 }), dr({ ti: 'x.........o.x...' }, { v: 0.7, n: 1 })] },
  { bars: 8, ch: '1 | 4 1 | 6 4 | 1 7 | 1 | 4 1 | 7 | 1', p: [m('brass', TH, { v: 0.85 }), m('horn', TH, { v: 0.6 }), m('fiddle', TH, { o: 1, v: 0.35 }), a('bass', '0 - 0 - 2 - 0 -', { r: 34, o: 1, v: 0.6 }), c('pad', { v: 0.5, r: 58 }), dr({ ti: 'x.....x.x.......', s: '....o.......o.oo', c: head(64, 'o') }, { v: 0.7, n: 1 })] },
] };
// ---- zone5 frost: glassy, sparse F# minor
const Z5A = "5 - - - . . 3 - | 1 - - - - - . . | 4 - - - . . 2 - | 7, - - - - - . . | 5 - - - . . 1' - | 7 - - 5 - - . . | 6 - - 4 - - 3 - | 2 - - 1 - - - .";
const Z5B = "1 - - 2 3 - 5 - | 6 - 5 3 5 - - - | . . . . . . . . | . . . . 5 - 3 - | 1 - - 2 3 - 5 - | 6 - 5 - 1' - - - | 7 - - - 5 - - - | 1 - - - - - . .";
T.zone5 = { key: 66, sc: 'min', bpm: 66, s: [
  { bars: 8, ch: '1 | 1 | 4 | 7 | 1 | 3 | 6 4 | 5 1', p: [m('glass', Z5A, { o: 1 }), a('glass', '. . 4 . . . 5 . . . 3 . . . . .', { d: 1, r: 66, v: 0.25 }), a('bass', '0 - - - - - - -', { r: 42, v: 0.4 }), c('pad', { v: 0.3, r: 66 })] },
  { bars: 8, ch: '1 | 6 | 7 | 3 | 1 | 6 | 5 | 1', p: [m('mbox', Z5B, { o: 1 }), m('glass', Z5B, { v: 0.3, alt: 2 }), a('glass', '. . . . 5 . . . . . 4 . . . 6 .', { d: 1, r: 66, v: 0.22 }), a('bass', '0 - - - - - - -', { r: 42, v: 0.4 }), c('pad', { v: 0.3, r: 66 }), c('choir', { v: 0.2, r: 54, alt: 2 })] },
] };
// ---- zone6 crystal: shimmering A lydian, bell lead over glass arpeggios
const Z6A = "5 - 3 - 1' - 7 5 | 4 - - - 3 - - - | 6 - 4 - 2' - 1' 6 | 5 - - - - - . . | 3' - 2' - 1' - 7 5 | 6 - - 1' 7 - 5 - | 4 - 6 - 7 - 2' - | 1' - - - - - . .";
const Z6B = "1' - 5 - 3' - 2' - | 1' - - - 6 - - - | 2' - 6 - 4' - 3' - | 2' - - - 7 - - - | 3' - 1' - 5' - 4' 3' | 2' - - 3' 1' - 6 - | 7 - 1' - 2' - 4' - | 3' - - - - - . .";
T.zone6 = { key: 69, sc: 'lyd', bpm: 108, s: [
  { bars: 8, ch: '1 | 2 1 | 2 | 1 | 1 | 6 | 2 | 1', p: [m('bell', Z6A), a('glass', '0 2 4 2 3 2 4 2 0 2 4 2 5 2 4 2', { d: 1, r: 69, v: 0.28 }), a('bass', '0 . . 0 . . 0 .', { r: 45, v: 0.6 }), c('pad', { v: 0.4, r: 57 }), dr({ k: 'o.......o.......', r: '....o.......o...', h: 'o.o.o.o.o.o.o.o.' }, { v: 0.6, n: 1, alt: 2 })] },
  { bars: 8, ch: '1 | 6 | 2 | 5 | 1 | 6 | 2 | 1', p: [m('glass', Z6B, { v: 0.9 }), m('flute', Z6B, { o: -1, v: 0.5 }), a('glass', '0 2 4 2 3 2 4 2 0 2 4 2 5 2 4 2', { d: 1, r: 69, v: 0.25 }), a('bass', '0 . . 0 . . 2 .', { r: 45, v: 0.6 }), c('pad', { v: 0.4, r: 57 }), dr({ k: 'o.......o.......', r: '....o.......o...', h: 'o.o.o.o.o.o.o.o.', sh: '..o...o...o...o.' }, { v: 0.6, n: 1 })] },
] };
// ---- zone7 lava: heavy, driving C phrygian; brass over a pounding ostinato; theme turned dark as B
const Z7A = '1 - - - 3 - 2 1 | 2 - - 1 7, - 1 - | 1 - - - 3 - 4 5 | 4 - 3 - 2 - - - | 5 - - - 6 - 5 4 | 5 - - 3 4 - 2 - | 3 - 2 1 2 - 1 7, | 1 - - - - - . .';
const Z7D = { k: 'x...x...x...x.x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
T.zone7 = { key: 60, sc: 'phr', bpm: 132, s: [
  { bars: 8, ch: '1 | 2 1 | 1 | 4 2 | 3 | 1 7 | 1 2 | 1', p: [m('brass', Z7A), m('brass', Z7A, { o: -1, v: 0.6 }), a('sbass', '0 0 3 0 0 0 3 0', { r: 36, v: 0.65 }), st('pizz', 'x.xxx.xxx.xxx.xx', { d: 1, r: 48, v: 0.3, n: 1 }), c('warm', { v: 0.35, r: 48 }), dr(Object.assign({ a: '..........x.....' }, Z7D), { v: 0.85, n: 1 })] },
  { bars: 8, ch: '1 | 6 1 | 6 4 | 1 2 | 1 | 6 1 | 7 | 1', p: [m('horn', TH, { v: 0.9 }), m('fiddle', TH, { o: 1, v: 0.4 }), a('sbass', '0 0 3 0 0 0 3 0', { r: 36, v: 0.65 }), c('choir', { v: 0.3, r: 48 }), dr(Object.assign({ a: '..x.......x.....', T: '..............xx' }, Z7D), { v: 0.85, n: 1 })] },
  { bars: 4, ch: '1p | 1p | 2 | 1p', p: [a('sbass', '0 0 3 0 0 0 3 0', { r: 36, v: 0.65 }), st('brass', 'x..x..x.........', { d: 1, r: 48, v: 0.5, len: 2 }), dr({ k: 'x..x..x.x..x..x.', a: '....x.......x...', t: '..........xx....', T: '............xxxx', h: 'x.x.x.x.x.x.x.x.' }, { v: 0.85, n: 1 })] },
] };
// ---- zone8 shadow: ominous C# minor; villain motif over choir and a heartbeat drum
T.zone8 = { key: 61, sc: 'min', bpm: 60, s: [
  { bars: 8, ch: '1 | 1 | 6 | 4 | 1 | 1 | 1 | 5M', p: [m('brass', VIL + ' | . . . . . . . . | . . . . . . . . | 1 . 3 . #4 - - 3 | 5 - - - #4 - - - | 1 - b2 - 1 - - - | . . . . . . . .', { o: -1 }), m('bell', ". . . . . . . . | . . . . . . . . | 3 - - - - - - - | 1 - - - - - - - | . . . . . . . . | . . . . . . . . | . . . . . . . . | 5 - - - - - - -", { o: -1, v: 0.5 }), a('bass', '0 - - - - - - -', { r: 37, v: 0.45 }), c('choir', { v: 0.45, r: 49 }), dr({ tk: 'x..o............' }, { v: 0.7, n: 1 })] },
  { bars: 8, ch: '1 | 6 1 | 1 | 1 | 1 | 6 1 | 1 | 5M', p: [m('mbox', "1 - - 2 3 - 5 - | 6 - 5 3 5 - - - | . . . . . . . . | . . . . . . . . | 1 - - 2 3 - 5 - | 6 - 5 - #4 - - - | . . . . . . . . | . . . . . . . .", { o: 1, v: 0.7 }), m('brass', '. . . . . . . . | . . . . . . . . | 1 . 3 . #4 - - 3 | 1 - - - - - - - | . . . . . . . . | . . . . . . . . | 1 - b2 - 1 - - - | . . . . . . . .', { o: -1 }), a('bass', '0 - - - - - - -', { r: 37, v: 0.45 }), c('choir', { v: 0.45, r: 49 }), c('trem', { v: 0.2, r: 73, alt: 2 }), dr({ tk: 'x..o............' }, { v: 0.7, n: 1 })] },
] };
// ---- night: stand-alone nocturne, E minor 3/4 — the lullaby on music box with crickets
T.night = { key: 64, sc: 'min', bpm: 66, bar: 12, s: [
  { bars: 8, ch: '1 | 1 | 6 | 3 | 4 | 6 | 1 | 5', p: [m('mbox', LUL + ' | ' + LUL2, { d: 4, o: 1 }), a('harp', '0 2 3 4 3 2', { r: 52, v: 0.4 }), a('bass', '0 - - - - -', { r: 40, v: 0.45 }), c('warm', { v: 0.4, r: 52 }), fx([[14, 'cricket'], [50, 'cricket'], [62, 'owl'], [86, 'cricket']])] },
  { bars: 8, ch: '3 | 7 | 6 | 3 | 4 | 5 | 4 | 1', p: [m('mbox', "5 - 3' | 2' - 1' | 7 - 1' | 5 - - | 6 - 1' | 7 - 5 | 4 3 2 | 1 - -", { d: 4, o: 1 }), m('flute', "5 - 3' | 2' - 1' | 7 - 1' | 5 - - | 6 - 1' | 7 - 5 | 4 3 2 | 1 - -", { d: 4, v: 0.4, alt: 2 }), a('harp', '0 2 3 4 3 2', { r: 52, v: 0.4 }), a('bass', '0 - - - - -', { r: 40, v: 0.45 }), c('warm', { v: 0.4, r: 52 }), fx([[26, 'cricket'], [74, 'cricket']])] },
] };
// ---- rest: inn / campfire, the lullaby in F major on harp
T.rest = { key: 65, sc: 'maj', bpm: 72, bar: 12, s: [
  { bars: 8, ch: '1 | 1 | 4 | 1 | 6 | 4 | 1 | 5', p: [m('harp', LUL + ' | ' + LUL2, { d: 4, o: 1 }), a('harp', '0 2 3 4 3 2', { r: 53, v: 0.35 }), a('bass', '0 - - - - -', { r: 41, v: 0.45 }), c('warm', { v: 0.45, r: 53 })] },
  { bars: 8, ch: '1 | 1 | 4 | 1 | 2 | 6 | 5 | 1', p: [m('harp', "1 - 2 | 3 - 5 | 6 - 5 | 3 - 1' | 2' - 1' | 6 - 5 | 3 - 2 | 1 - -", { d: 4, o: 1, v: 0.8 }), m('flute', "1 - 2 | 3 - 5 | 6 - 5 | 3 - 1' | 2' - 1' | 6 - 5 | 3 - 2 | 1 - -", { d: 4, v: 0.6 }), a('harp', '0 2 3 4 3 2', { r: 53, v: 0.35 }), a('bass', '0 - - - - -', { r: 41, v: 0.45 }), c('warm', { v: 0.45, r: 53 })] },
] };
// ---- castle: inside the walled royal city — regal, warm Eb major processional; horn call, harp, strings, light march snare
const CA_A = "1 - 5, - 1 3 5 - | 6 - 5 - 4 3 4 - | 3 - 1 - 2 3 4 5 | 5 - - - - - . 5, | 6 - 4 - 1' - 6 - | 2' - 1' 7 6 - 5 - | 6 5 4 3 2 - 3 2 | 1 - - - - - . .";
const CA_AH = '5, - 3, - 5, 1 3 - | 4 - 3 - 1 1 1 - | 1 - 6, - 7, 1 2 2 | 2 - - - - - . 5, | 4 - 1 - 3 - 3 - | 6 - 6 5 4 - 2 - | 4 3 1 1 7, - 1 7, | 5, - - - - - . .';
const CA_B = "3' - - 2' 1' - 6 - | 1' - - 7 6 - 4 - | 5 - 1' - 3' - 5' - | 5' - 4' 3' 2' - - - | 3' - - 2' 1' - 6 - | 4' - 3' 2' 1' - 6 - | 2' - 3' 4' 7 - 2' - | 1' - - - - - - -";
const CA_CA = '1 | 4 | 6 5 | 1 | 4 1 | 2 5 | 4 5 | 1', CA_CB = '6 | 4 | 1 | 5 | 6 | 4 | 2 5 | 1';
const CA_D = { k: 'x.......x.......', s: '....x.....o.x.oo' };
T.castle = { key: 63, sc: 'maj', bpm: 96, s: [
  { bars: 8, ch: CA_CA, p: [m('horn', CA_A), m('flute', CA_A, { o: 1, v: 0.35, alt: 2 }), a('harp', '0 1 2 3 4 3 2 1', { d: 1, r: 51, v: 0.4, n: 1 }), a('bass', '0 - - - 2 - - -', { r: 39, v: 0.65 }), c('pad', { v: 0.45, r: 55 }), dr({ s: '....o.......o.oo' }, { v: 0.45, n: 1 })] },
  { bars: 8, ch: CA_CA, p: [m('brass', CA_A, { v: 0.85 }), m('horn', CA_AH, { v: 0.5 }), m('fiddle', CA_A, { o: 1, v: 0.3, alt: 2 }), a('harp', '0 2 3 2 4 2 3 2', { d: 1, r: 51, v: 0.38, n: 1 }), a('bass', '0 . 0 . 2 . 0 .', { r: 39, v: 0.7 }), c('pad', { v: 0.45, r: 55 }), dr(CA_D, { v: 0.55, n: 1 })] },
  { bars: 8, ch: CA_CB, p: [m('fiddle', CA_B, { o: -1, v: 0.9 }), m('horn', CA_B, { o: -1, v: 0.5, alt: 2 }), m('cello', CA_AH, { o: -1, v: 0.35 }), a('harp', '0 1 2 3 4 5 4 3', { d: 1, r: 51, v: 0.4, n: 1 }), a('bass', '0 - - - 0 - 2 -', { r: 39, v: 0.65 }), c('pad', { v: 0.5, r: 55 }), dr({ ti: 'x.......x.......', s: '............o.oo', c: head(128, 'o') }, { v: 0.5, n: 1 })] },
] };
// ---- grove: the Companion Grove — soft, magical, playful D major / lydian; music box, pizzicato, chimes
const GV_A = "5 . 3 . 5 6 5 . | 3 . 1 . 3 4 3 . | 4 . 6 . 1' . 6 4 | 5 - - . 2 . 7, . | 5 . 3 . 5 6 5 . | 1' . 6 . 3' 2' 1' . | 2' . 1' 6 7 . 5 . | 1' - - . . . . .";
const GV_B = "1' - 7 . 5 . 3 . | 2 - 4 . 6 . 2' . | 1' - 7 . 5 . 3 5 | 6 - - . . . . . | 3' - 2' . 1' . 6 . | 2' - 1' . 6 . 4 . | 3 . 4 . 5 . 7 . | 1' - - . . . . .";
const GV_CH = ". . . . . . . . | . . . . . . 5' . | . . . . . . . . | . . . 2'' . . . . | . . . . . . . . | . . . . . . 3'' . | . . . . . . . . | 5' . 1'' . . . . .";
const GV_D = { sh: '..o...o...o...o.', r: '....x.......x..o' };
T.grove = { key: 62, sc: 'maj', bpm: 108, s: [
  { bars: 8, ch: '1 | 6 | 4 | 5 | 1 | 6 | 2 5 | 1', p: [m('mbox', GV_A, { o: 1 }), m('glass', GV_CH, { v: 0.4, alt: 2 }), a('pizz', '0 . 2 . 1 . 2 .', { r: 38, v: 0.8 }), st('pizz', '..x...x.', { r: 57, v: 0.35 }), c('warm', { v: 0.35, r: 57 }), dr(GV_D, { v: 0.5, n: 1, alt: 2 })] },
  { bars: 8, ch: '1 | 2 | 1 | 2 | 6 | 2 | 6 5 | 1', sc: 'lyd', p: [m('glass', GV_B, { o: 1, v: 0.85 }), m('mbox', GV_B, { v: 0.45, alt: 2 }), m('flute', GV_B, { v: 0.3, alt: 1 }), a('harp', '0 1 2 3 2 1 2 3', { d: 1, r: 57, v: 0.3, n: 1 }), a('pizz', '0 . 2 . 0 . 2 1', { r: 38, v: 0.8 }), c('pad', { v: 0.3, r: 57 }), dr(GV_D, { v: 0.5, n: 1 }), fx([[0, 'sparkle', 86, 0.6], [64, 'sparkle', 90, 0.5]])] },
] };
// ---- city: the walled Valley City by day — bustling but gentle A major market tune in 4/4; mandolin, recorder, frame drum, tambourine
const CI_A = "1 . 3 5 1' - 5 . | 6 5 4 3 2 - . 5, | 1 . 3 5 1' - 7 6 | 5 - - . 3 4 5 . | 4 . 6 1' 2' - 1' 6 | 5 . 3 5 1' - 5 3 | 2 3 4 2 5 . 7, 2 | 1 - - . . . 5, .";
const CI_AH = "3 . 1 3 5 - 3 . | 4 3 2 1 7, - . 7, | 3 . 1 3 5 - 5 4 | 2 - - . 1 2 3 . | 6, . 1 4 6 - 4 1 | 3 . 1 3 5 - 3 1 | 7, 1 2 7, 2 . 5, 7, | 3 - - . . . . .";
const CI_B = "3' - 2' 1' 7 - 5 . | 6 - 5 4 3 - . . | 4 - 3 4 5 - 1' . | 2' - 1' 7 5 - . . | 3' - 2' 1' b7 - 5 . | 6 - 5 4 3 - 1 2 | 3 2 1 2 3 5 2' 7 | 1' - - . . . . .";
const CI_CA = '1 | 2 5 | 1 | 5 | 4 | 1 | 2 5 | 1', CI_CB = '1 | 4 | 4 1 | 5 | 1 b7M | 4 | 6 5 | 1';
const CI_D1 = { f: 'x.....x...x.....', F: '....x.......x...', tb: '....x.......x...' };
const CI_D2 = { f: 'x.....x...x.....', F: '....x.......x..o', tb: '....x.......x.o.', sh: 'o.o.o.o.o.o.o.o.' };
T.city = { key: 69, sc: 'maj', bpm: 124, s: [
  { bars: 8, ch: CI_CA, p: [m('mand', CI_A), st('pluck', '..x...x...x...x.', { d: 1, r: 57, v: 0.35 }), a('bass', '0 . 2 . 0 . 2 .', { r: 40, v: 0.7 }), c('warm', { v: 0.28, r: 57 }), dr(CI_D1, { v: 0.6 })] },
  { bars: 8, ch: CI_CA, p: [m('whistle', CI_A), m('mand', CI_AH, { v: 0.55 }), st('pluck', '..x...x...x...x.', { d: 1, r: 57, v: 0.35 }), a('bass', '0 . 2 . 0 0 2 .', { r: 40, v: 0.7 }), c('warm', { v: 0.28, r: 57 }), dr(CI_D2, { v: 0.65 })] },
  { bars: 8, ch: CI_CB, p: [m('whistle', CI_B), a('mand', '0 1 2 1 3 1 2 1', { d: 1, r: 57, v: 0.4 }), a('bass', '0 . . 2 0 . 2 .', { r: 40, v: 0.7 }), c('pad', { v: 0.3, r: 57 }), dr(CI_D2, { v: 0.6 })] },
  { bars: 8, ch: CI_CB, p: [m('whistle', CI_B, { v: 0.85 }), m('mand', CI_B, { o: -1, v: 0.6 }), m('clar', CI_B, { o: -1, v: 0.35, alt: 2 }), st('pluck', '..x...x...x...x.', { d: 1, r: 57, v: 0.35 }), a('bass', '0 . 2 . 0 0 2 .', { r: 40, v: 0.7 }), c('pad', { v: 0.3, r: 57 }), dr(Object.assign({ cl: '............x...' }, CI_D2), { v: 0.65 })] },
] };
// ---- citynight: the same streets by lantern light — the market tune slowed to a calm F major serenade; flute, harp, soft pad
T.citynight = { key: 65, sc: 'maj', bpm: 76, s: [
  { bars: 8, ch: CI_CA, p: [m('flute', CI_A, { v: 0.85 }), m('harp', CI_A, { o: 1, v: 0.3, alt: 2 }), a('harp', '0 1 2 3 2 1 2 1', { r: 53, v: 0.4 }), a('bass', '0 - - - 2 - - -', { r: 41, v: 0.5 }), c('pad', { v: 0.4, r: 55 }), fx([[20, 'cricket', 0.7], [76, 'cricket', 0.6]])] },
  { bars: 8, ch: CI_CB, p: [m('flute', CI_B, { o: -1, v: 0.9 }), m('glass', CI_AH, { o: 1, v: 0.22, alt: 1 }), a('harp', '0 1 2 3 4 3 2 1', { r: 53, v: 0.4 }), a('bass', '0 - - - 2 - - -', { r: 41, v: 0.5 }), c('warm', { v: 0.45, r: 55 }), fx([[44, 'cricket', 0.6], [100, 'owl', 0.5]])] },
] };
// ---- home: the hero's own house — cosy C major, soft piano and music box by a crackling hearth
const HO_A = "3 - 4 3 2 - 1 - | 6, - 1 - 4 - - - | 4 - 5 4 3 - 2 - | 3 - - - - - . . | 3 - 4 3 2 - 1 - | 6, - 1 - 4 - 3 - | 2 - 3 2 7, - 5, - | 1 - - - - - . .";
const HO_B = "5 - 6 5 1' - 7 6 | 5 - 3 - 1 - - - | 6 - 7 6 2' - 1' 7 | 6 - - - 5 - - - | 4 - 5 6 5 - 3 1 | 2 - 3 4 3 - 1 6, | 7, - 1 2 5 - 4 2 | 1 - - - - - . .";
const HO_FIRE = { cr: 'x.....o...x...o.' };
T.home = { key: 60, sc: 'maj', bpm: 88, s: [
  { bars: 8, ch: '1 | 4 | 2 | 6 | 1 | 4 | 2 5 | 1', p: [m('piano', HO_A, { o: 1 }), m('mbox', HO_A, { o: 2, v: 0.35, alt: 2 }), a('piano', '0 2 3 2 1 2 3 2', { r: 48, v: 0.3 }), a('bass', '0 - - - - - - -', { r: 36, v: 0.4 }), c('warm', { v: 0.3, r: 55 }), dr(HO_FIRE, { v: 0.7 })] },
  { bars: 8, ch: '1 | 1 | 2 | 4 5 | 4 | 1 6 | 2 5 | 1', p: [m('mbox', HO_B, { o: 1, v: 0.9 }), m('piano', HO_B, { v: 0.45 }), st('piano', 'x...x...', { d: 2, r: 52, v: 0.25, len: 3 }), a('bass', '0 - - - 2 - - -', { r: 36, v: 0.4 }), c('warm', { v: 0.32, r: 55 }), dr(HO_FIRE, { v: 0.7 })] },
] };
// ---- town: a small village in the wilds — G mixolydian folk waltz; fiddle lead, musette accordion oom-pah-pah, frame drum
const TO_A = "5 - - 3 1' 7 | 6 - 5 - 4 - | 5 - 3 - 1 - | 2 - 1 - 7, - | 1 - 2 3 4 - | 5 - 4 - 3 - | 2 - 4 - 7, - | 1 - - - - - | 5 - - 3 1' 7 | 6 - 5 - 4 - | 5 - 6 - 7 - | 1' - 7 - 6 - | 5 - 4 - 3 - | 4 - 2 - 7, - | 2 - 1 - 7, - | 1 - - - . .";
const TO_B = "1' - - - 6 - | 7 - 6 - 5 - | 2' - 1' - 7 - | 5 - - - . . | 1 - 4 - 6 - | 5 - 3 - 1 - | 2 - 4 - 7 - | 6 - 4 - 2 - | 1' - - - 6 - | 7 - 6 - 5 - | 2' - 1' - 7 - | 5 - - - 3 - | 4 - 6 - 1' - | 7 - 6 - 4 - | 2 - 4 - 7, - | 1 - - - . .";
const TO_CA = '1 | 4 | 1 | 7 | 1 | 4 | 7 | 1 | 1 | 4 | 1 | 4 | 1 | 7 | 7 | 1', TO_CB = '4 | 1 | 7 | 1 | 4 | 1 | 7 | 7 | 4 | 1 | 7 | 1 | 4 | 7 | 7 | 1';
const TO_ACC = st('accord', '. . x . x .', { d: 2, r: 55, v: 0.4, len: 1.5 }), TO_BASS = a('bass', '0 . . . . . 2 . . . . .', { r: 36, v: 0.7 });
const TO_D = { f: 'x...........', F: '....o...o...', tb: '........x...' };
T.town = { key: 67, sc: 'mix', bpm: 126, bar: 12, s: [
  { bars: 16, ch: TO_CA, p: [m('fiddle', TO_A), TO_ACC, TO_BASS, a('pluck', '0 . 1 . 2 .', { r: 55, v: 0.3, alt: 2 }), dr(TO_D, { v: 0.6 })] },
  { bars: 16, ch: TO_CB, p: [m('accord', TO_B, { v: 0.9 }), m('fiddle', TO_B, { o: -1, v: 0.4, alt: 2 }), a('pluck', '0 . 1 . 2 .', { r: 55, v: 0.35 }), TO_BASS, c('warm', { v: 0.25, r: 55 }), dr(TO_D, { v: 0.6 })] },
  { bars: 16, ch: TO_CA, p: [m('fiddle', TO_A), m('accord', TO_A, { o: -1, v: 0.45 }), TO_ACC, TO_BASS, dr(Object.assign({ sh: '..o...o...o.' }, TO_D), { v: 0.6 })] },
] };
// ---- inn: a cosy tavern tune — B-flat major, clarinet and lute with a light-footed band behind them
const IN_A = "1 . 5, . 1 2 3 . | 4 . 3 . 2 . 5, . | 1 . 5, . 1 2 3 4 | 5 - - . 3 . . . | 6 . 5 . 4 . 3 . | 4 . 3 . 2 . 7, . | 1 . 3 . 2 . 5, 7, | 1 - - . . . . .";
const IN_B = "3 . 5 . 1' . 5 . | 6 . 4 . 6 . 1' . | 7 . 2' . 7 . 5 . | 1' - - . . . . . | 6 . 1' . 6 . 4 . | 5 . 3 . 1 . 3 . | 2 . 4 . 7, . 2 . | 1 - - . . . . .";
const IN_CA = '1 | 2 5 | 1 | 1 | 4 | 2 5 | 1 5 | 1', IN_CB = '1 | 4 | 5 | 1 | 4 | 1 | 5 | 1';
const IN_D = { f: 'x.......x.......', tb: '..o...o...o...o.' };
T.inn = { key: 70, sc: 'maj', bpm: 108, s: [
  { bars: 8, ch: IN_CA, p: [m('clar', IN_A), st('pluck', '..x...x...x...x.', { d: 1, r: 55, v: 0.4 }), a('pizz', '0 . 2 . 0 . 2 .', { r: 38, v: 0.8 }), dr(IN_D, { v: 0.55 })] },
  { bars: 8, ch: IN_CB, p: [m('clar', IN_B), m('mand', IN_B, { o: -1, v: 0.35, alt: 2 }), st('pluck', '..x...x...x...x.', { d: 1, r: 55, v: 0.4 }), a('pizz', '0 . 2 . 0 2 1 .', { r: 38, v: 0.8 }), c('warm', { v: 0.25, r: 55 }), dr(Object.assign({ cl: '....x.......x...' }, IN_D), { v: 0.55 })] },
  { bars: 8, ch: IN_CA, p: [m('mand', IN_A), m('clar', IN_A, { o: -1, v: 0.45 }), a('pluck', '0 1 2 1', { d: 2, r: 55, v: 0.3 }), a('pizz', '0 . 2 . 0 . 2 .', { r: 38, v: 0.8 }), dr(Object.assign({ cl: '............x...' }, IN_D), { v: 0.55 })] },
] };
// ---- victory: brass fanfare, then the main theme as a jolly dance (loops from section 1)
const VD = { k: 'x.......x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
T.victory = { key: 65, sc: 'maj', bpm: 132, loop: 1, s: [
  { bars: 4, ch: '1 | 1 | 4 5 | 1', p: [m('brass', FAN), m('brass', FAN_H, { v: 0.6 }), st('brass', 'x.......x.......', { d: 1, r: 48, v: 0.4, len: 6 }), a('bass', '0 . 0 . 0 . 0 .', { r: 36, v: 0.8 }), dr({ ti: 'x.x...x.x.x...x.x.x.x.x.x.xxxxxxx...............................', s: 'x.oox.oox.ooxxxx', c: 'x...............................................x...............' }, { v: 0.85 })] },
  { bars: 8, ch: TH_C, p: [m('pluck', TH), m('flute', TH, { o: 1, v: 0.7 }), a('bass', '0 . 2 . 0 . 2 .', { r: 36, v: 0.8 }), st('harp', '..x...x...x...x.', { d: 1, r: 55, v: 0.4 }), c('pad', { v: 0.35 }), dr(Object.assign({ cl: '....x.......x...' }, VD), { v: 0.8 })] },
  { bars: 8, ch: TH_C, p: [m('brass', TH, { v: 0.85 }), m('flute', TH, { o: 1, v: 0.6 }), m('fiddle', TH_H, { o: 1, v: 0.35 }), a('bass', '0 . 2 . 0 0 2 .', { r: 36, v: 0.8 }), st('pluck', '..x...x...x...x.', { d: 1, r: 55, v: 0.4 }), c('pad', { v: 0.35 }), dr(Object.assign({ b: '..x...x...x...x.', cl: '....x.......x.x.' }, VD), { v: 0.8 })] },
] };
// ---- ending: credits — grand main theme, lyrical bridge, the village jig, theme again
const EB = "3 - - 4 5 - 1' - | 7 - 6 5 6 - - - | 4 - - 5 6 - 2' - | 1' - 7 6 5 - - - | 3 - - 4 5 - 1' - | 3' - 2' 1' 6 - - 1' | 7 - 1' 2' 3' - 2' - | 1' - - - - - . .";
const END_D = { ti: 'x.....x.x.......', s: '....o.......o.oo', k: 'x.......x.......' };
T.ending = { key: 62, sc: 'maj', bpm: 100, s: [
  { bars: 8, ch: TH_C, p: [m('brass', TH, { v: 0.85 }), m('fiddle', TH, { o: 1, v: 0.45 }), m('horn', TH_H, { v: 0.45 }), a('harp', '0 2 3 2 4 2 3 2', { v: 0.4 }), a('bass', '0 - 0 - 2 - 0 -', { r: 38, v: 0.7 }), c('pad', { v: 0.5 }), dr(Object.assign({ c: head(64, 'x') }, END_D), { v: 0.7 })] },
  { bars: 8, ch: '1 | 4 | 2 | 5 | 1 | 4 | 5 | 1', p: [m('flute', EB), m('cello', EB, { o: -1, v: 0.45 }), a('harp', '0 1 2 3 4 3 2 1', { d: 1, r: 50, v: 0.4 }), a('bass', '0 - - - 2 - - -', { r: 38, v: 0.6 }), c('pad', { v: 0.45 })] },
  { bars: 8, bar: 6, spb: 3, ch: TI_CA, p: [m('pluck', TI_A, { d: 1 }), m('flute', TI_A, { d: 1, o: 1, v: 0.7 }), a('bass', '0 . 0 2 . 2', { d: 1, r: 38, v: 0.8 }), st('harp', '. . x . . x', { d: 1, v: 0.4, r: 57 }), c('warm', { v: 0.35 }), dr({ f: 'x..x..', F: '..o.oo', b: '..x..x', sh: 'oooooo', cl: '...x..' }, { v: 0.8 })] },
  { bars: 8, ch: TH_C, p: [m('brass', TH, { v: 0.85 }), m('fiddle', TH, { o: 1, v: 0.45 }), m('flute', TH_H, { o: 1, v: 0.35 }), a('harp', '0 2 3 2 4 2 3 2', { d: 1, v: 0.35 }), a('bass', '0 - 0 - 2 - 0 2', { r: 38, v: 0.7 }), c('pad', { v: 0.45 }), c('choir', { v: 0.3, r: 62 }), dr(Object.assign({ c: 'x...............................x...............................' }, END_D), { v: 0.75 })] },
] };
// ---- trial: element temple fight, A dorian in 5/4 (3+2)
const TRA = "1 - 3 - 5 - 4 - 3 - | 6 - 5 - 3 - 4 - 2 - | 1 - 3 - 5 - 7 - 6 - | 5 - - - - - 4 - 2 - | 1 - 3 - 5 - 4 - 3 - | 6 - 5 - 3 - 1' - 2' - | 6 - 5 - 4 - 2 - 7, - | 1 - - - - - . . . .";
const TRB = "1' - - - 7 - 1' - 2' - | 3' - - - 2' - 1' - 7 - | 6 - - - 5 - 6 - 2' - | 1' - 7 - 6 - 5 - 4 -";
const TRD = { f: 'x.....x.....x...x...', F: '..x.x...x.x...x...x.', sh: 'o.o.o.o.o.o.o.o.o.o.' };
T.trial = { key: 69, sc: 'dor', bpm: 132, bar: 20, s: [
  { bars: 8, ch: '1 | 4 | 1 | 5 | 1 | 4 | 7 | 1', p: [m('marimba', TRA), m('flute', TRA, { v: 0.6, alt: 2 }), a('sbass', '0 . . 0 . . 2 . 0 .', { r: 45, v: 0.7 }), a('glass', '0 2 1 2', { d: 1, r: 69, v: 0.2, alt: 2 }), st('pizz', 'x.....x.....x...x...', { d: 1, r: 57, v: 0.45 }), c('warm', { v: 0.35, r: 57 }), dr(TRD, { v: 0.85 })] },
  { bars: 4, ch: '1 | 3 | 4 | 5', p: [m('flute', TRB), m('reed', TRB, { o: -1, v: 0.6 }), a('sbass', '0 . . 0 . . 2 . 0 0', { r: 45, v: 0.7 }), st('brass', 'x.....x.....x...x...', { d: 1, r: 57, v: 0.4, len: 2 }), c('trem', { v: 0.3, r: 69 }), dr(Object.assign({ k: 'x.....x.....x.......', T: '................x.xx' }, TRD), { v: 0.85 })] },
] };
// ---- boss1 Mossback the Elder Treant: lumbering 12/8 in E minor, low brass + wood
const B1A = '1 - - 1 - 5, 1 - - 3 - 2 | 1 - - 1 - 5, 7, - - 2 - 1 | 1 - - 1 - 5, 1 - - 3 - 4 | 5 - - 4 - 3 2 - - #7, - -';
const B1B = "5 - 6 5 - 3 1 - - 3 - 5 | 6 - 5 4 - 2 7, - - 2 - 4 | 5 - 6 5 - 3 1 - 3 5 - 1' | 5 - 6 5 - 4 3 - 2 1 - -";
const B1D = { tk: 'X.....x..x..', r: '..x..x..x..x', k: 'x....oo.....' };
T.boss1 = { key: 64, sc: 'min', bpm: 104, bar: 12, spb: 3, s: [
  { bars: 4, ch: '1 | 1 7 | 1 | 1 5M', p: [m('brass', B1A, { d: 1, o: -1 }), m('reed', B1A, { d: 1, v: 0.5, alt: 2 }), a('sbass', '0 - - 0 - 0 0 - - 0 - -', { d: 1, r: 40, v: 0.65 }), st('pizz', '..x..x..x..x', { d: 1, r: 52, v: 0.4 }), dr(B1D, { v: 0.9 })] },
  { bars: 4, ch: '1 | 1 7 | 1 | 1 5M', p: [m('brass', B1A, { d: 1, o: -1 }), m('reed', B1A, { d: 1, v: 0.6 }), a('sbass', '0 - - 0 - 0 0 - - 0 - -', { d: 1, r: 40, v: 0.65 }), st('pizz', '..x..x..x..x', { d: 1, r: 52, v: 0.4 }), c('trem', { v: 0.3, r: 64 }), dr(Object.assign({ s: '...x.....x..' }, B1D), { v: 0.9 })] },
  { bars: 4, ch: '1 | 4 7 | 1 | 5M 1', p: [m('reed', B1B, { d: 1 }), m('fiddle', B1B, { d: 1, v: 0.5 }), m('brass', '1 - - - - - 5, - - - - - | 4, - - - - - 7, - - - - - | 1 - - - - - 5, - - - - - | 5, - - - - - 1 - - - - -', { d: 1, o: -1, v: 0.7 }), a('sbass', '0 - - 0 - 0 0 - - 0 - -', { d: 1, r: 40, v: 0.65 }), c('warm', { v: 0.4, r: 52 }), dr(Object.assign({ s: '...x.....x..' }, B1D), { v: 0.9 })] },
  { bars: 4, ch: '1 | 4 7 | 1 | 5M 1', p: [m('reed', B1B, { d: 1 }), m('fiddle', B1B, { d: 1, o: 1, v: 0.45 }), m('brass', B1B, { d: 1, o: -1, v: 0.6 }), a('sbass', '0 - - 0 - 0 0 - - 0 - -', { d: 1, r: 40, v: 0.65 }), c('trem', { v: 0.3, r: 64 }), dr(Object.assign({ s: '...x.....x..', T: tail(48, 'xxxxxxx') }, B1D), { v: 0.9 })] },
] };
// ---- boss2 Sandscourge the Scorpion King: scuttling 7/8 (2+2+3) in A phrygian-dominant
const B2A = '1 2 1 7, 1 - 3 | 2 1 2 3 4 - 3 | 1 2 1 7, 1 - 5 | 4 3 2 3 1 - -';
const B2B = "5 - 6 5 4 3 4 | 5 - 1' 7 6 - 5 | 4 - 5 4 3 2 3 | 2 - 1 7, 1 - -";
const B2D = { f: 'x...x...x.....', F: '..x...x...x.x.', k: 'x...x...x.....', b: 'x.x.x.x.x.x.x.' };
T.boss2 = { key: 69, sc: 'phd', bpm: 150, bar: 14, s: [
  { bars: 4, ch: '1p | 1p | 1p | 2 1p', p: [m('reed', B2A), m('oud', B2A, { o: -1, v: 0.6 }), a('sbass', '0 . 0 0 0 . 0 0 0 . 0 . 0 0', { d: 1, r: 45, v: 0.8 }), a('oud', '0 1 2 1 0 1 2 1 0 1 2 1 2 1', { d: 1, r: 57, v: 0.35, alt: 2 }), dr(B2D, { v: 0.9 })] },
  { bars: 4, ch: '4 | 1p | 2 | 2 1p', p: [m('reed', B2B), m('fiddle', B2B, { v: 0.5 }), m('brass', '4 - - - - - - | 1 - - - - - - | 2 - - - - - - | 2 - - - 1 - -', { o: -1, v: 0.6 }), a('sbass', '0 . 0 0 0 . 0 0 0 . 0 . 0 0', { d: 1, r: 45, v: 0.8 }), a('oud', '0 1 2 1 0 1 2 1 0 1 2 1 2 1', { d: 1, r: 57, v: 0.35 }), dr(Object.assign({ cl: '............x.', s: '........x.....' }, B2D), { v: 0.9 })] },
  { bars: 4, ch: '1p', p: [a('sbass', '0 . 0 0 0 . 0 0 0 . 0 . 0 0', { d: 1, r: 45, v: 0.8 }), st('brass', 'x...x...x.....', { d: 1, r: 57, v: 0.45, len: 2 }), m('oud', "1' 7 6 5 4 3 2 | 1 2 3 4 5 6 7 | 1' 7 6 5 4 3 2 | 1 - 1 - 1 . .", { v: 0.8 }), dr(Object.assign({ T: '............xx', a: '....x.....x...' }, B2D), { v: 0.9 })] },
] };
// ---- boss3 Captain Brine the Drowned Tyrant: sea-shanty menace, G minor 6/8
const B3A = "5 - 5 6 5 3 | 1 - 1 3 - 5 | 4 - 4 5 4 2 | 7, - 7, 2 - 4 | 5 - 5 6 5 3 | 1 - 3 5 - 1' | 5 6 5 4 3 2 | 1 - - 1 - .";
const B3B = "1' - - 7 - 6 | 5 - - 3 - - | 4 - - 3 - 2 | 3 - - - - . | 1' - - 7 - 6 | 5 - 6 7 - 1' | 2' - - #7 - - | 1' - - - - .";
const B3D = { k: 'x..x..', s: '..o..x', b: 'x.xx.x' };
T.boss3 = { key: 67, sc: 'min', bpm: 126, bar: 6, spb: 3, s: [
  { bars: 8, ch: '1 | 1 | 7 | 7 | 1 | 1 | 5M | 1', p: [m('fiddle', B3A, { d: 1 }), m('reed', B3A, { d: 1, o: -1, v: 0.5, alt: 2 }), a('bass', '0 . . 2 . .', { d: 1, r: 43, v: 0.9 }), st('reed', '..x..x', { d: 1, r: 55, v: 0.3 }), dr(B3D, { v: 0.9 }), fx([[0, 'toll', 67, 0.6]])] },
  { bars: 8, ch: '6 | 3 | 4 | 1 | 6 | 3 | 5M | 1', p: [m('brass', B3B, { d: 1, o: -1 }), c('choir', { v: 0.45, r: 55 }), m('fiddle', B3B, { d: 1, v: 0.5, alt: 2 }), a('bass', '0 . 0 2 . 2', { d: 1, r: 43, v: 0.9 }), st('reed', '..x..x', { d: 1, r: 55, v: 0.3 }), dr(Object.assign({ tk: 'x.....', c: head(48, 'x') }, B3D), { v: 0.9 })] },
] };
// ---- boss4 Granitus the Stone Colossus: huge half-time stomp in F minor (3+3+2)
const B4A = '1 - - 1 - - 5, - | 1 - - 3 - - 2 - | 1 - - 1 - - 5, - | 6, - - 7, - - 1 -';
const B4B = '5 - - - 6 - 5 - | 3 - - - - - 1 - | 4 - - - 5 - 4 - | 2 - - - #7, - - -';
const B4D = { tk: 'X.....x.....x...', s: '........X.......', a: '......o.......o.' };
T.boss4 = { key: 65, sc: 'min', bpm: 96, s: [
  { bars: 4, ch: '1p | 1p | 1p | 6 - - 7 - - 1p -', p: [m('brass', B4A, { o: -1 }), m('sbass', B4A, { o: -2, v: 0.65 }), st('brass', 'x..x..x.', { r: 53, v: 0.45, len: 1 }), dr(Object.assign({ c: head(64, 'x') }, B4D), { v: 1 })] },
  { bars: 4, ch: '1p | 1p | 1p | 6 - - 7 - - 1p -', p: [m('brass', B4A, { o: -1 }), m('sbass', B4A, { o: -2, v: 0.65 }), m('lead', B4A, { v: 0.5 }), st('brass', 'x..x..x.', { r: 53, v: 0.45, len: 1 }), c('trem', { v: 0.3, r: 65 }), dr(Object.assign({ ti: tail(64, 'xxxxxxxxxxxxxxxx') }, B4D), { v: 1 })] },
  { bars: 4, ch: '1 | 6 | 4 | 5M', p: [m('horn', B4B), c('choir', { v: 0.5, r: 53 }), m('sbass', '1 - - 1 - - 1 - | 6, - - 6, - - 6, - | 4, - - 4, - - 4, - | 5, - - 5, - - 5, -', { o: -1, v: 0.8 }), dr(B4D, { v: 1 })] },
  { bars: 4, ch: '1 | 6 | 4 | 5M', p: [m('horn', B4B), m('fiddle', B4B, { o: 1, v: 0.5 }), c('choir', { v: 0.5, r: 53 }), m('sbass', '1 - - 1 - - 1 - | 6, - - 6, - - 6, - | 4, - - 4, - - 4, - | 5, - - 5, - - 5, -', { o: -1, v: 0.8 }), dr(Object.assign({ ti: tail(64, 'x.x.x.x.xxxxxxxx'), k: '..x.....x.x.....' }, B4D), { v: 1 })] },
] };
// ---- boss5 Frostmaw the Yeti King: icy gallop in Bb minor
const B5A = '5 - - - 4 - 3 - | 1 - - - - - 7, 1 | 3 - - - 2 - 1 - | #7, - - - - - . . | 5 - - - 4 - 3 - | 6 - - - - - 5 4 | 3 - 2 1 2 - #7, - | 1 - - - - - . .';
const B5B = "1' - - - - - 7 - | 5 - - - - - - - | 6 - - - - - 5 - | 4 - - - 5 - - - | 1' - - - - - 2' - | 3' - - - - - 2' 1' | 7 - - - 6 - - - | 5 - - - - - . .";
const B5D = { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', b: 'x.x.x.x.x.x.x.x.' };
T.boss5 = { key: 70, sc: 'min', bpm: 152, s: [
  { bars: 8, ch: '1 | 1 | 4 | 5M | 1 | 6 | 4 5M | 1', p: [m('lead', B5A), m('glass', B5A, { o: 1, v: 0.5 }), a('sbass', '0 . 0 0 0 . 0 0 0 . 0 0 0 . 0 0', { d: 1, r: 46, v: 0.8 }), a('glass', '3 2 1 2', { d: 1, r: 70, v: 0.22, alt: 2 }), c('warm', { v: 0.4, r: 58 }), dr(B5D, { v: 0.85 })] },
  { bars: 8, ch: '1 | 3 | 6 | 4 5M | 1 | 3 | 7 6 | 5M', p: [m('flute', B5B), m('lead', B5B, { o: -1, v: 0.5 }), a('bell', '0 2 4 2 3 2 4 2', { r: 70, v: 0.35 }), a('sbass', '0 . 0 0 0 . 0 0 0 . 0 0 0 . 0 0', { d: 1, r: 46, v: 0.8 }), c('choir', { v: 0.35, r: 58 }), dr(Object.assign({ c: head(64, 'x'), T: tail(128, 'xx') }, B5D), { v: 0.85 })] },
] };
// ---- boss6 Prisma the Shard Seraph: baroque arpeggio storm in B minor (circle of fifths)
const B6A = '5 - - - 3 - 5 - | 6 - - - 4 - 6 - | 4 - - - 2 - 4 - | 5 - - - 3 - 5 - | 3 - - - 1 - 3 - | 4 - - - 2 - 4 - | 2 - 1 2 #7, - 2 - | 1 - - - - - . .';
const B6B = "1' 7 1' 2' 3' - 1' - | 6 5 6 7 1' - 6 - | 7 6 7 1' 2' - 7 - | 5 4 5 6 7 - 5 - | 3' 2' 3' 2' 1' - 6 - | 4 3 4 5 6 - 4 - | 5 - #7 - 2' - 1' #7 | 1' - - - - - . .";
const B6C = '1 | 4 | 7 | 3 | 6 | 2 | 5M | 1';
const B6D = { k: 'x...x...x...x...', s: '....x.......x...', h: 'xoxoxoxoxoxoxoxo' };
T.boss6 = { key: 59, sc: 'min', bpm: 168, s: [
  { bars: 8, ch: B6C, p: [m('fiddle', B6A, { o: 1 }), a('pluck', '0 2 1 2 3 2 1 2 4 2 3 2 1 2 0 2', { d: 1, r: 59, v: 0.5 }), a('bell', '3 . 4 . 5 . 4 .', { r: 71, v: 0.3, alt: 2 }), a('sbass', '0 0 3 0 0 0 3 0', { r: 35, o: 1, v: 0.75 }), c('pad', { v: 0.35, r: 59 }), dr(B6D, { v: 0.8 })] },
  { bars: 8, ch: B6C, p: [m('flute', B6B, { o: 1 }), m('fiddle', B6B, { v: 0.55 }), a('glass', '0 2 1 2 3 2 1 2 4 2 3 2 1 2 0 2', { d: 1, r: 71, v: 0.22 }), a('sbass', '0 0 3 0 0 0 3 2', { r: 35, o: 1, v: 0.75 }), c('pad', { v: 0.35, r: 59 }), dr(Object.assign({ c: head(64, 'x') }, B6D), { v: 0.8 })] },
] };
// ---- boss7 Ignarok the Magma Drake: relentless C# phrygian at 176
const B7R = "1 1 1' 1 1 1' 1 1 3 3 1 1 2 2 1 1 | 1 1 1' 1 1 1' 1 1 5 5 4 4 2 2 3 2";
const B7A = '1 - . 1 - . 2 - | 1 - . 7, - . 1 - | 1 - . 1 - . 3 - | 2 - - - - - . . | 5 - . 5 - . 6 - | 5 - . 4 - . 3 - | 4 - . 3 - . 2 - | 1 - - - - - . .';
const B7B = "5 - - - - - 6 5 | 4 - - - 3 - - - | 2 - - - - - 3 4 | 5 - - - - - - - | 1' - - - - - 2' 1' | 7 - - - 6 - - - | 5 - 4 - 3 - 2 - | 1 - - - . . . .";
const B7D = { k: 'x.oox.oox.oox.oo', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' };
T.boss7 = { key: 61, sc: 'phr', bpm: 176, s: [
  { bars: 8, ch: '1p | 1p | 1p | 2 | 1p | 3 | 2 | 1p', p: [m('brass', B7A), m('brass', B7A, { o: -1, v: 0.6 }), m('sbass', B7R, { d: 1, o: -1, v: 0.65, g: 0.8 }), c('trem', { v: 0.25, r: 61, alt: 2 }), dr(Object.assign({ a: '......x.......x.' }, B7D), { v: 0.85 })] },
  { bars: 8, ch: '1 | 4 3 | 2 | 1p | 6 | 7 6 | 3 2 | 1p', p: [m('lead', B7B, { o: 1, v: 0.9 }), m('fiddle', B7B, { v: 0.6 }), m('sbass', B7R, { d: 1, o: -1, v: 0.65, g: 0.8 }), c('choir', { v: 0.4, r: 61 }), dr(Object.assign({ c: head(64, 'x'), T: tail(128, 'xxxx') }, B7D), { v: 0.85 })] },
] };
// ---- boss8 Malgrath the Void King: D minor. ph0 ominous opening (villain motif over choir),
//      ph1 battle (motif in fast brass over string ostinato), ph2 finale (the heroes' theme fights back)
const B8M0 = '1 . 3 . | #4 - - 3 | 1 - b2 - | 1 - - - | 1 . 3 . | #4 - - 3 | 5 - - - | 5 - - -';
const B81A = '1 . 3 . #4 - - 3 | 1 - b2 - 1 - - - | 1 . 3 . #4 - - 3 | 5 - - - #4 - 5 - | 6 - - 5 4 - 3 - | 2 - - 1 #7, - 2 - | 4 - - 3 2 - 1 - | #7, - - - 2 - - -';
const B81B = "5 - - 5 6 - 5 - | 4 - - 4 5 - 4 - | 3 - - 3 4 - 3 - | 2 - - - #7, - - - | 5 - - 5 6 - 5 - | 1' - - 7 6 - 5 - | 4 - 3 - 2 - #7, - | 1 - - - - - . .";
const B82A = TH_A + ' | 1 . 3 . #4 - - 3 | 1 - b2 - 1 - - - | 1 . 3 . #4 - - 3 | 5 - - - #4 - 5 -';
const B82B = "1 - - 2 3 - 5 - | 6 - 5 3 5 - - 1' | 2' - - 1' #7 - 5 - | 1' - - - - - - - | 1' - - - 7 - - - | 6 - - - 5 - - - | 4 - - - 3 - - - | 2 - - - #7, - - -";
const B8D = { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' };
const B8O = '0 0 2 0 1 0 2 0 0 0 2 0 1 0 2 0';
T.boss8 = { key: 62, sc: 'min', bpm: 150, loop: 1, s: [
  { ph: 0, bars: 8, ch: '1 | 1 | 1 | 1 | 1 | 1 | 5M | 5M', p: [m('brass', B8M0, { d: 4, o: -1 }), m('cello', B8M0, { d: 4, o: -1, v: 0.5 }), c('choir', { v: 0.5, r: 50 }), a('sbass', '0 . 0 . 0 . 0 .', { r: 38, v: 0.6, cr: [0.5, 1] }), dr({ ti: 'x.o.o.o.x.o.o.o.', tk: 'X...............................' }, { v: 0.8, cr: [0.6, 1.1] }), fx([[0, 'toll', 50], [64, 'toll', 50], [96, 'riser', 3.1], [112, 'rev', 1.5]])] },
  { ph: 1, bars: 8, ch: '1 | 1 | 1 | 5M | 6 | 5M | 4 | 5M', p: [m('brass', B81A), m('brass', B81A, { o: -1, v: 0.6 }), a('fiddle', B8O, { d: 1, r: 62, v: 0.35, g: 0.6 }), a('sbass', '0 0 3 0 0 0 3 0', { r: 38, v: 0.8 }), c('choir', { v: 0.4, r: 50 }), dr(Object.assign({ c: head(64, 'x') }, B8D), { v: 0.9 })] },
  { ph: 1, bars: 8, ch: '1 | 4 | 3 | 5M | 1 | 6 | 4 5M | 1', p: [m('fiddle', B81B, { o: 1 }), m('brass', B81B, { v: 0.75 }), a('fiddle', B8O, { d: 1, r: 62, v: 0.3, g: 0.6 }), a('sbass', '0 0 3 0 0 0 3 2', { r: 38, v: 0.8 }), c('choir', { v: 0.45, r: 50 }), dr(Object.assign({ tk: 'x.....x.........', T: tail(128, 'xx') }, B8D), { v: 0.9 })] },
  { ph: 2, bars: 8, ch: '1 | 6 1 | 6 4 | 1 5M | 1 | 1 | 1 | 5M', p: [m('brass', B82A), m('horn', B82A, { v: 0.6 }), m('lead', B82A, { o: 1, v: 0.45 }), a('fiddle', B8O, { d: 1, r: 62, v: 0.3, g: 0.6 }), a('sbass', '0 0 3 0 0 0 3 0', { r: 38, v: 0.8 }), c('choir', { v: 0.55, r: 62 }), dr(Object.assign({ c: head(64, 'x'), k: 'x.x.x...x.x.x...', tk: 'x...............' }, B8D), { v: 0.95 })] },
  { ph: 2, bars: 8, ch: '1 | 6 1 | 5M | 1 | 1 7 | 6 5M | 4 3 | 5M', p: [m('brass', B82B), m('fiddle', B82B, { o: 1, v: 0.6 }), m('lead', B82B, { o: 1, v: 0.4 }), a('bell', '0 2 4 2 3 2 4 2', { r: 74, v: 0.3 }), a('sbass', '0 0 3 0 0 0 3 0', { r: 38, v: 0.8 }), c('choir', { v: 0.6, r: 62 }), dr(Object.assign({ c: head(64, 'x'), k: 'x.x.x...x.x.x...', ti: tail(128, 'x.x.x.x.xxxxxxxx') }, B8D), { v: 0.95 })] },
] };

// ---- zone9 caves: sparse, echoing Eb major — low marimba, water drips, deep drone, a little wonder
const Z9A = "1 - . 5 - . 3 - | . . 2 - 1 - . . | 6, - . 3 - . 2 - | . . 1 - 5, - . . | 1 - . 5 - . 6 - | . . 1' - 5 - . . | 4 - . 3 - . 2 - | 1 - - - . . . .";
const Z9B = "1 - - 2 3 - 5 - | 6 - 5 - 3 - - - | . . . . . . . . | 5 - 3 - 2 - - - | 1 - - 2 3 - 5 - | 6 - - - 1' - - - | 5 - 3 - 2 - 3 - | 1 - - - . . . .";
T.zone9 = { key: 63, sc: 'maj', bpm: 58, s: [
  { bars: 8, ch: '1 | 1 | 6 | 1 | 4 | 1 | 4 5 | 1', p: [m('marimba', Z9A, { o: -1, bus: 'w' }), m('glass', ". . . . . . . . | . . . . . . 5' . | . . . . . . . . | . . 3' . . . . . | . . . . . . . . | . . . . . . . 1'' | . . . . . . . . | . . . . 5' . . .", { v: 0.3, alt: 2 }), a('bass', '0 - - - - - - -', { r: 39, v: 0.5 }), c('warm', { v: 0.4, r: 51 }), dr({ dp: '......x.........|...........o....|..x.............|.............x..' }, { v: 0.8 })] },
  { bars: 8, ch: '1 | 4 1 | 6 | 5 | 1 | 4 | 5 | 1', p: [m('glass', Z9B, { v: 0.8 }), m('marimba', Z9B, { o: -1, v: 0.6, bus: 'w', alt: 2 }), a('marimba', '0 . . 2 . . 3 .', { r: 51, v: 0.4, bus: 'w' }), a('bass', '0 - - - - - - -', { r: 39, v: 0.5 }), c('warm', { v: 0.4, r: 51 }), c('choir', { v: 0.18, r: 63, alt: 2 }), dr({ dp: '..........x.....|....o...........|.......x........|..o.........x...' }, { v: 0.8 })] },
] };
// ---- boss0 King Gloop the Great Slime: bouncy comic menace, C dorian oom-pah with a wobbling tuba
const G0A = "1 . 3 . 5 . 3 . | 4 . #4 . 5 - . . | 1 . 3 . 5 . 6 . | 5 . 4 . 2 - . . | 1 . 3 . 5 . 3 . | 4 . #4 . 5 - 7 - | 1' . 7 . 6 . 5 . | 4 2 7, 2 1 - . .";
const G0B = "5 - 5 6 7 - 5 - | 1' - 7 6 5 - 3 - | 4 - 4 5 6 - 4 - | 5 - - - #4 - 5 - | 5 - 5 6 7 - 5 - | 1' - 7 6 5 - 3 - | 4 - 6 - 5 - 2 - | 1 - - - . . . .";
const G0C = '1 | 4 5 | 1 | 5 | 1 | 4 5 | 1 4 | 5 1', G0T = a('tuba', '0 . 2 . 0 . 2 .', { r: 36, v: 0.9 }), G0S = st('pizz', '..x...x...x...x.', { d: 1, r: 55, v: 0.45 });
T.boss0 = { key: 60, sc: 'dor', bpm: 126, s: [
  { ph: 0, bars: 8, ch: G0C, p: [m('clar', G0A), m('marimba', G0A, { v: 0.6 }), G0T, G0S, dr({ f: 'x.......x.......', r: '....x.......x...', sh: 'o.o.o.o.o.o.o.o.' }, { v: 0.85 })] },
  { ph: 1, bars: 8, ch: G0C, p: [m('clar', G0A), m('brass', G0A, { v: 0.7 }), m('marimba', G0A, { o: 1, v: 0.4 }), G0T, G0S, c('warm', { v: 0.3 }), dr({ k: 'x.......x.....x.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, { v: 0.85 })] },
  { ph: 2, bars: 8, ch: '1 | 1 | 4 | 5 | 1 | 1 | 4 5 | 1', p: [m('brass', G0B), m('fiddle', G0B, { o: 1, v: 0.5 }), m('clar', G0B, { v: 0.5 }), a('tuba', '0 . 2 . 0 0 2 .', { r: 36, v: 0.9 }), G0S, c('trem', { v: 0.25, r: 60 }), dr({ k: 'x.......x.x.....', s: '....x.......x.oo', h: 'x.x.x.x.x.x.x.x.', cl: '....x.......x...', c: head(128, 'x') }, { v: 0.9 })] },
] };
// ---- boss9 Gloomfang the Cavern Wyrm: Eb phrygian, grinding ostinato, rumbling low brass, rockfall
const G9O = '1 . 1 1 2 . 1 . 1 . 1 1 3 . 2 .';
const G9A = '1 - - - - - 2 - | 1 - - - - - 7, - | 1 - - - - - 2 - | 3 - - - 2 - - -';
const G9B = '1 - . 1 2 - 1 - | 3 - - - 2 - 1 - | 1 - . 1 2 - 3 - | 4 - - - 3 - 2 - | 5 - . 5 6 - 5 - | 4 - - - 3 - 2 - | 3 - 2 - 1 - 7, - | 1 - - - - - . .';
const G9C = '1p | 3 1p | 1p | 4 2 | 1p | 4 2 | 3 7 | 1p', G9G = m('sbass', G9O, { d: 1, o: -1, v: 0.7, g: 0.8 });
T.boss9 = { key: 63, sc: 'phr', bpm: 112, s: [
  { ph: 0, bars: 4, ch: '1p | 1p | 1p | 3 2', p: [m('brass', G9A, { o: -1 }), m('cello', G9A, { o: -1, v: 0.5 }), G9G, c('choir', { v: 0.35, r: 51 }), dr({ tk: 'X.....x.........', ti: '..........o.o.oo', T: '............o...' }, { v: 0.9 }), fx([[32, 'rock', 0.8]])] },
  { ph: 1, bars: 8, ch: G9C, p: [m('brass', G9B, { o: -1 }), m('brass', G9B, { v: 0.5 }), G9G, c('choir', { v: 0.35, r: 51 }), dr({ tk: 'X.....x.....x...', k: 'x.....x...x.....', s: '........x.......', h: 'x.x.x.x.x.x.x.x.' }, { v: 0.9 }), fx([[0, 'rock', 0.9], [64, 'rock', 0.8]])] },
  { ph: 2, bars: 8, ch: G9C, p: [m('brass', G9B, { o: -1 }), m('brass', G9B, { v: 0.6 }), m('lead', G9B, { o: 1, v: 0.5 }), G9G, a('fiddle', '0 0 2 0 1 0 2 0', { d: 1, r: 63, v: 0.3, g: 0.6 }), c('choir', { v: 0.5, r: 63 }), dr({ tk: 'X.....x.....x...', k: 'x.oox.oox.oox.oo', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', a: '......x.......x.', c: head(128, 'x'), ti: tail(128, 'x.x.xxxxxxxx') }, { v: 0.95 }), fx([[0, 'rock', 1], [48, 'rock', 0.8], [96, 'rock', 0.9]])] },
] };
// ---- miniboss: short, tense, driving A minor — smaller in scale than the guardian themes
const MB0 = '1 - 1 3 - 1 5 - | 1 - 1 3 - 1 #4 5 | 1 - 1 3 - 1 5 - | 6 - 5 - 2 - #7, -';
const MB1 = "1' - - 7 6 - 5 - | 6 - - 5 3 - 1 - | 4 - - 5 6 - 1' - | 7 - - - #7 - - -";
const MBB = a('sbass', '0 0 . 0 0 . 0 2', { r: 45, v: 0.75 });
T.miniboss = { key: 69, sc: 'min', bpm: 144, s: [
  { ph: 0, bars: 4, ch: '1 | 1 | 1 | 6 5M', p: [m('marimba', MB0), m('pizz', MB0, { o: -1, v: 0.7 }), MBB, dr({ k: 'x.....x.x.......', r: '....x.......x...', sh: 'o.o.o.o.o.o.o.o.' }, { v: 0.85 })] },
  { ph: 1, bars: 4, ch: '1 | 6 | 4 | 5 5M', p: [m('reed', MB1), a('marimba', '0 2 3 2 0 2 3 2', { r: 57, v: 0.5 }), MBB, c('warm', { v: 0.35, r: 57 }), dr({ k: 'x.....x.x.......', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.' }, { v: 0.85 })] },
  { ph: 2, bars: 4, ch: '1 | 6 | 4 | 5 5M', p: [m('reed', MB1), m('brass', MB1, { o: -1, v: 0.7 }), a('marimba', '0 2 3 2 4 2 3 2', { d: 1, r: 57, v: 0.4 }), MBB, c('trem', { v: 0.25, r: 69 }), dr({ k: 'x.....x.x.....x.', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', T: tail(64, 'xx') }, { v: 0.9 })] },
] };
// ---- rift: Storm Rift party event — galloping, heroic E dorian; phase 2 brings in the main theme (team-up)
const RFA = "1 - - 1 3 - 4 - | 5 - - - 4 - 3 - | 1 - - 1 3 - 4 - | 5 - - - 7 - - - | 1' - - 7 5 - 4 - | 5 - - - 3 - - - | 4 - - 3 1 - 7, - | 1 - - - - - . .";
const RFC = '1 | 5 3 | 1 | 5 7 | 1 | 5 3 | 4 7 | 1', RFG = a('sbass', '0 . 0 0 0 . 0 0 0 . 0 0 0 . 0 0', { d: 1, r: 40, v: 0.75 });
const RFD = { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.xxx.xxx.xxx.xx' };
T.rift = { key: 64, sc: 'dor', bpm: 160, s: [
  { ph: 0, bars: 8, ch: RFC, p: [m('brass', RFA), RFG, a('pizz', '0 . 2 1 0 . 2 1 0 . 2 1 3 . 2 1', { d: 1, r: 52, v: 0.4 }), c('warm', { v: 0.35, r: 52 }), dr({ k: 'x.......x.......', s: '....o.......o...', h: 'x.xxx.xxx.xxx.xx' }, { v: 0.8 })] },
  { ph: 1, bars: 8, ch: RFC, p: [m('brass', RFA), m('fiddle', RFA, { o: 1, v: 0.5 }), m('horn', RFA, { o: -1, v: 0.5 }), RFG, a('pizz', '0 . 2 1 0 . 2 1 0 . 2 1 3 . 2 1', { d: 1, r: 52, v: 0.4 }), c('pad', { v: 0.35, r: 52 }), dr(Object.assign({ c: head(128, 'x') }, RFD), { v: 0.85 })] },
  { ph: 2, bars: 8, ch: '1 | 4 1 | 3 4 | 1 7 | 1 | 4 1 | 7 | 1', p: [m('brass', TH), m('fiddle', TH, { o: 1, v: 0.55 }), m('horn', TH, { o: -1, v: 0.4 }), RFG, a('bell', '0 2 4 2 3 2 4 2', { r: 76, v: 0.28 }), c('choir', { v: 0.45, r: 64 }), dr(Object.assign({ c: head(128, 'x'), tk: 'x.......', ti: tail(128, 'x.x.xxxx') }, RFD), { v: 0.9 })] },
] };

// ---- abyss: the Sunken Abyss — slow, muffled D dorian; low drone, distant celesta, harp bubbles, whale song
const AB_A = "5 - - - - - - - | 4 - 3 - - - - - | 1 - - - 2 - 3 - | 2 - - - - - . . | 5 - - - 7 - - - | 6 - 5 - - - - - | 4 - 3 - 2 - 1 - | 1 - - - - - . .";
const AB_B = "1' - - - 7 - 6 - | 5 - - - - - . . | 6 - - - 5 - 4 - | 2 - - - - - . . | 1' - - - 2' - 1' - | 7 - 6 - 5 - - - | 4 - 5 - 6 - 5 - | 5 - - - - - . .";
const AB_CA = '1 | 4 | 1 | 7 | 1 | 4 | 7 | 1', AB_CB = '1 | 3 | 4 | 7 | 1 | 3 | 4 7 | 1';
const AB_DRONE = a('bass', '0 - - - - - - - - - - - - - - -', { r: 38, v: 0.5 });
T.abyss = { key: 62, sc: 'dor', bpm: 66, s: [
  { bars: 8, ch: AB_CA, p: [m('glass', AB_A, { o: 1, v: 0.75 }), a('harp', '0 . . 2 . . 3 .', { r: 50, v: 0.3 }), AB_DRONE, c('warm', { v: 0.5, r: 45 }), c('pad', { v: 0.22, r: 57, alt: 2 }), fx([[12, 'bubble', 0.8], [40, 'whale', 57, 0.9], [92, 'bubble', 0.7]])] },
  { bars: 8, ch: AB_CB, p: [m('flute', AB_B, { v: 0.5 }), m('glass', AB_B, { o: 1, v: 0.35, alt: 2 }), a('harp', '0 . . 2 . . 3 .', { r: 50, v: 0.3 }), AB_DRONE, c('warm', { v: 0.5, r: 45 }), fx([[28, 'bubble', 0.7], [72, 'whale', 53, 0.8], [116, 'bubble', 0.6]])] },
] };
// ---- skyisles: floating islands above the peaks — airy E lydian; pan-pipe flute, rippling harp, light strings, wind chimes
const SK_A = "5 - - 6 1' - 2' - | 3' - - - 2' - 1' - | 7 - - 1' 2' - 5 - | 4 - - - - - . . | 3' - - 2' 1' - 6 - | 4 - - 5 6 - 4 - | 6 - 5 - 2 - 3 - | 1 - - - - - . .";
const SK_B = "1' - - - - - 7 - | 6 - - - 5 - - - | 4 - - - 5 - 6 - | 5 - - - - - . . | 3' - - - 2' - - - | 1' - - - 6 - - - | 2' - - - 1' - 7 - | 1' - - - - - . .";
const SK_CA = '1 | 3 | 5 | 2 | 6 | 2 | 6 5 | 1', SK_CB = '1 | 6 | 2 | 1 | 3 | 6 | 2 | 1';
const SK_HARP = a('harp', '0 1 2 3 4 3 2 1', { d: 1, r: 59, v: 0.32 }), SK_BASS = a('bass', '0 - - - 2 - - -', { r: 40, v: 0.55 });
T.skyisles = { key: 64, sc: 'lyd', bpm: 100, s: [
  { bars: 8, ch: SK_CA, p: [m('flute', SK_A), SK_HARP, SK_BASS, c('pad', { v: 0.35, r: 59 }), fx([[0, 'whoosh', 3, 0.35], [56, 'chimes', 88, 0.8]])] },
  { bars: 8, ch: SK_CA, p: [m('flute', SK_A), m('glass', SK_A, { o: 1, v: 0.3 }), m('fiddle', SK_A, { o: -1, v: 0.3, alt: 2 }), SK_HARP, SK_BASS, c('pad', { v: 0.4, r: 59 }), dr({ sh: '..o...o...o...o.' }, { v: 0.4 }), fx([[24, 'chimes', 88, 0.7], [96, 'chimes', 88, 0.6]])] },
  { bars: 8, ch: SK_CB, p: [m('whistle', SK_B), m('fiddle', SK_B, { o: -1, v: 0.4 }), a('harp', '0 2 4 2 3 2 4 2', { d: 1, r: 59, v: 0.3 }), SK_BASS, c('pad', { v: 0.45, r: 59 }), dr({ sh: '..o...o...o...o.' }, { v: 0.4 }), fx([[0, 'whoosh', 3, 0.3], [64, 'chimes', 88, 0.8]])] },
] };
// ---- magma: the Magma Heart — driving D minor; low brass, taiko, anvil, a hot sixteenth ostinato
const MG_A = "1 - - - 5 - - - | 4 - 3 - 4 - 5 - | 6 - - - 1' - - - | 4 - 3 - 2 - - - | 1 - - - 5 - - - | 6 - 7 - 1' - - - | 7 - 6 - 5 - 4 - | 5 - - - - - - -";
const MG_B = "5 - - 6 7 - 1' - | 2' - - - 1' - 7 - | 1' - - 7 6 - 5 - | 4 - - - 5 - - - | 5 - - 6 7 - 1' - | 2' - - - 3' - 2' - | 1' - 7 - 6 - 7 - | 5 - - - - - - -";
const MG_CA = '1 | 4 | 6 | 7 | 1 | 6 | 7 | 5M', MG_CB = '1 | 7 | 6 | 4 5M | 1 | 7 | 6 7 | 5M';
const MG_OST = a('sbass', '0 . 0 2 0 . 3 2 0 . 0 2 1 . 3 2', { d: 1, r: 38, v: 0.6, g: 0.8 });
const MG_D1 = { tk: 'X.....x...x.....', T: '........o...o.o.' }, MG_D2 = { tk: 'X.....x...x...x.', T: '....x.......x.xx', a: '......x.......x.', h: 'x.x.x.x.x.x.x.x.' };
T.magma = { key: 62, sc: 'min', bpm: 120, s: [
  { bars: 8, ch: MG_CA, p: [m('horn', MG_A, { o: -1 }), m('cello', MG_A, { o: -1, v: 0.45 }), MG_OST, c('warm', { v: 0.4, r: 50 }), dr(MG_D1, { v: 0.85 }), fx([[0, 'rock', 0.6]])] },
  { bars: 8, ch: MG_CA, p: [m('brass', MG_A), m('horn', MG_A, { o: -1, v: 0.55 }), MG_OST, a('marimba', '0 2 3 2', { d: 1, r: 62, v: 0.25 }), c('warm', { v: 0.4, r: 50 }), dr(MG_D2, { v: 0.85 })] },
  { bars: 8, ch: MG_CB, p: [m('brass', MG_B), m('fiddle', MG_B, { o: -1, v: 0.4 }), MG_OST, c('trem', { v: 0.2, r: 57 }), dr(MG_D2, { v: 0.85 }), fx([[64, 'rock', 0.7]])] },
  { bars: 8, ch: MG_CB, p: [m('brass', MG_B), m('lead', MG_B, { v: 0.4, alt: 2 }), m('horn', MG_B, { o: -1, v: 0.5 }), MG_OST, c('choir', { v: 0.3, r: 57 }), dr(Object.assign({ ti: tail(128, 'x.x.xxxx') }, MG_D2), { v: 0.9 })] },
] };
// ---- titan: the three great guardians of the Abyss, the Sky Isles and the Magma Heart — epic C minor, three phases
const TT_0 = "1 - - - 5, - - - | 1 - - - 6, - - - | 1 - - - 5, - - - | 2 - - - #7, - - -";
const TT_A = "1 - - 5, 1 - 2 - | 3 - - 2 1 - 7, - | 1 - - 5, 1 - 2 - | 3 - 4 - 5 - - - | 6 - - 5 4 - 3 - | 4 - - 3 2 - 1 - | 7, - 1 - 2 - 3 - | 5 - - - #7, - - -";
const TT_B = "5 - - 6 5 - 3 - | 4 - - 5 6 - - - | 5 - - 6 5 - 3 - | 2 - - 3 #7, - - - | 1' - - 7 6 - 5 - | 4 - 5 - 6 - - - | 7 - 6 - 5 - 4 - | 5 - - - #7, - - -";
const TT_CA = '1 | 6 7 | 1 | 4 1 | 6 | 4 | 7 | 5M', TT_CB = '1 | 4 | 1 | 5M | 6 | 4 | 7 | 5M';
const TT_OST = a('sbass', '0 0 2 0 0 0 3 0 0 0 2 0 1 0 2 0', { d: 1, r: 36, v: 0.6, g: 0.75 });
T.titan = { key: 60, sc: 'min', bpm: 138, s: [
  { ph: 0, bars: 4, ch: '1 | 6 | 1 | 5M', p: [m('horn', TT_0, { o: -1 }), m('brass', TT_0, { o: -1, v: 0.5 }), TT_OST, c('trem', { v: 0.25, r: 55 }), dr({ tk: 'X.......x.......', ti: '..........o.o.oo' }, { v: 0.85 })] },
  { ph: 1, bars: 8, ch: TT_CA, p: [m('brass', TT_A), m('fiddle', TT_A, { o: 1, v: 0.4 }), m('horn', TT_A, { o: -1, v: 0.45 }), TT_OST, c('choir', { v: 0.35, r: 55 }), dr({ tk: 'X.......x.....x.', k: 'x.....x...x.....', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: head(128, 'x') }, { v: 0.85 })] },
  { ph: 2, bars: 8, ch: TT_CB, p: [m('brass', TT_B), m('lead', TT_B, { o: 1, v: 0.35 }), m('horn', TT_B, { o: -1, v: 0.5 }), TT_OST, c('choir', { v: 0.5, r: 55 }), dr({ tk: 'X.....x...x...x.', k: 'x...x...x...x.o.', s: '....x.......x...', h: 'x.x.x.x.x.x.x.x.', c: head(128, 'x'), ti: tail(128, 'x.x.xxxxxxxx') }, { v: 0.9 })] },
] };
// ================================================================== CHRISTMAS: five traditional (public-domain) carols for the city in
// December. Each plays through once (about 1.5-2.5 min) when started by the 'xmas' playlist (see PL below), or loops on its own.
// Melodies are the traditional tunes, written note for note; drums and sleigh bells are dropped at night (n:1) where noted.
const keepBars = (s, f) => s.split('|').map((b, i) => (f(i) ? b : b.replace(/\S+/g, '.'))).join('|'); // rest out the bars f() rejects
// ---- xmas1: Jingle Bells (J. L. Pierpont, 1857) — bright G major; mandolin, whistle, glockenspiel, sleigh bells; last chorus up to A
const JB_V = "5, - 3 - 2 - 1 - | 5, - - - - - 5, 5, | 5, - 3 - 2 - 1 - | 6, - - - - - - - | 6, - 4 - 3 - 2 - | 7, - - - - - - - | 5 - 5 - 4 - 2 - | 3 - - - - - - - | " +
  "5, - 3 - 2 - 1 - | 5, - - - - - . . | 5, - 3 - 2 - 1 - | 6, - - - - - 6, - | 6, - 4 - 3 - 2 - | 5 - 5 - 5 - 5 - | 6 - 5 - 4 - 2 - | 1 - - - - - . .";
const JB_C = "3 - 3 - 3 - - - | 3 - 3 - 3 - - - | 3 - 5 - 1 - 2 - | 3 - - - - - - - | 4 - 4 - 4 - - 4 | 4 - 3 - 3 - 3 3 | 3 - 2 - 2 - 3 - | 2 - - - 5 - - - | " +
  "3 - 3 - 3 - - - | 3 - 3 - 3 - - - | 3 - 5 - 1 - 2 - | 3 - - - - - - - | 4 - 4 - 4 - - 4 | 4 - 3 - 3 - 3 3 | 5 - 5 - 4 - 2 - | 1 - - - - - . .";
const JB_IN = "5 - 3 - 1 - 3 - | 6 - 4 - 1 - 4 - | 3 - 5 - 1 - 2 - | 2 - - - . . . .";
const JB_FILL = ". . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . 4' 1' 6 4 | . . . . . . . . | . . . . 2' 7 5 2 | . . . . . . . . | . . . . 5' 3' 1' 5 | " +
  ". . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . 4' 1' . . | . . . . . . . . | . . . . . . . . | . . . . . . . . | . . . . 5' 3' 2' 1'";
const JB_VC = '1 | 1 | 1 | 4 | 4 - 2 - | 5 | 57 | 1 | 1 | 1 | 1 | 4 | 4 - 2 - | 5 | 2 57 | 1';
const JB_CC = '1 | 1 | 1 | 1 | 4 | 4 1 - - | 2M7 | 57 | 1 | 1 | 1 | 1 | 4 | 4 1 - - | 57 | 1';
const JB_BASS = a('bass', '0 . 2 . 0 . 2 .', { r: 40, v: 0.7 }), JB_D = { f: 'x.......x.......', F: '....x.......x...' };
T.xmas1 = { key: 67, sc: 'maj', bpm: 126, s: [
  { bars: 4, ch: '1 | 4 | 1 | 57', p: [m('glock', JB_IN), JB_BASS, c('warm', { v: 0.3, r: 55 }), dr({ sb: 'x.x.x.x.x.x.x.x.' }, { v: 0.6, cr: [0.5, 1] }), fx([[0, 'sparkle', 91, 0.6]])] },
  { bars: 16, ch: JB_VC, p: [m('mand', JB_V), m('glock', JB_V, { o: 1, v: 0.28, alt: 2 }), m('glock', JB_FILL, { v: 0.5 }), JB_BASS, st('pizz', '....x.......x...', { d: 1, r: 55, v: 0.45 }), c('warm', { v: 0.28, r: 55 }), dr(JB_D, { v: 0.55, n: 1 }), dr({ sb: 'x.x.X.x.x.x.X.x.' }, { v: 0.5 })] },
  { bars: 16, ch: JB_CC, p: [m('whistle', JB_C), m('glock', JB_C, { o: 1, v: 0.4 }), st('mand', '..x...x...x...x.', { d: 1, r: 57, v: 0.32 }), a('bass', '0 . 2 . 0 . 2 1', { r: 40, v: 0.7 }), c('pad', { v: 0.3, r: 55 }), dr(Object.assign({ tb: '....x.......x...' }, JB_D), { v: 0.6, n: 1 }), dr({ sb: 'x.xxX.x.x.xxX.x.' }, { v: 0.55 })] },
  { bars: 16, ch: JB_VC, p: [m('clar', JB_V), m('cel', JB_V, { o: 1, v: 0.3 }), m('glock', JB_FILL, { v: 0.55 }), a('pizz', '0 . 2 . 0 . 2 .', { r: 40, v: 0.8 }), st('mand', '....x.......x...', { d: 1, r: 57, v: 0.35 }), c('warm', { v: 0.3, r: 55 }), dr(JB_D, { v: 0.5, n: 1 }), dr({ sb: 'x.x.X.x.x.x.X.x.' }, { v: 0.45 })] },
  { bars: 16, key: 69, ch: JB_CC, p: [m('brass', JB_C, { v: 0.8 }), m('whistle', JB_C, { o: 1, v: 0.45 }), m('glock', JB_C, { o: 1, v: 0.35 }), st('mand', '..x...x...x...x.', { d: 1, r: 57, v: 0.32 }), a('bass', '0 . 2 . 0 . 2 1', { r: 40, v: 0.7 }), c('choir', { v: 0.3, r: 57 }), dr(Object.assign({ tb: '....x.......x...', c: head(256, 'o') }, JB_D), { v: 0.6, n: 1 }), dr({ sb: 'x.xxX.x.x.xxX.x.' }, { v: 0.55 })] },
  { bars: 2, key: 69, ch: '1 - 4 57 | 1', p: [m('whistle', '3 - 5 - 1 - 2 - | 1 - - - - - . .'), m('glock', '3 - 5 - 1 - 2 - | 1 - - - - - . .', { o: 1, v: 0.5 }), a('bass', '0 . 2 . 0 . 2 . 0 - - - - - . .', { r: 40, v: 0.7 }), c('pad', { v: 0.35, r: 57 }), dr({ sb: 'x.x.x.x.x.x.x.x.X...............' }, { v: 0.55 }), fx([[16, 'sparkle', 93, 0.7]])] },
] };
// ---- xmas2: Deck the Halls (Welsh "Nos Galan", 16th c.) — jolly F major; the "fa la la" bars answered by glockenspiel; last verse up to G
const DH_L1 = "5 - - 4 3 - 2 - | 1 - 2 - 3 - 1 - | 2 3 4 2 3 - - 2 | 1 - 7, - 1 - - -";
const DH_L3 = "2 - - 3 4 - 2 - | 3 - - 4 5 - 2 - | 3 #4 5 - 6 7 1' - | 7 - 6 - 5 - - -";
const DH_L4 = "5 - - 4 3 - 2 - | 1 - 2 - 3 - 1 - | 6 6 6 6 5 - - 4 | 3 - 2 - 1 - - -";
const DH = [DH_L1, DH_L1, DH_L3, DH_L4].join(' | '), DH_W = keepBars(DH, (i) => i % 4 < 2), DH_F = keepBars(DH, (i) => i % 4 >= 2); // words / fa-la-las
const DH_C1 = '1 - 1 5 | 1 5 1 - | 57 - 1 - | 4 5 1 -', DH_C3 = '57 | 1 - 5 - | 6 5 2M7 - | 5 2M7 5 -', DH_C4 = '1 - 1 5 | 1 5 1 - | 4 - 1 - | 1 57 1 -';
const DH_CH = [DH_C1, DH_C1, DH_C3, DH_C4].join(' | ');
const DH_BASS = a('bass', '0 . 2 . 0 . 2 .', { r: 41, v: 0.7 }), DH_D = { f: 'x.......x.......', F: '....x.......x...' }, DH_SB = { sb: 'x.o.x.o.x.o.x.o.' };
T.xmas2 = { key: 65, sc: 'maj', bpm: 116, s: [
  { bars: 4, ch: '57 - 1 - | 4 5 1 -', p: [m('glock', "2 3 4 2 3 - - 2 | 1 - 7, - 1 - - - | 2' 3' 4' 2' 3' - - 2' | 1' - 7 - 1' - . ."), a('pizz', '0 . 2 . 0 . 2 .', { r: 41, v: 0.8 }), c('warm', { v: 0.3, r: 57 }), dr(DH_SB, { v: 0.5 })] },
  { bars: 16, ch: DH_CH, p: [m('mand', DH), m('cel', DH_F, { o: 1, v: 0.4 }), DH_BASS, st('pluck', '..x...x...x...x.', { d: 1, r: 57, v: 0.3 }), c('warm', { v: 0.28, r: 57 }), dr(DH_D, { v: 0.55, n: 1 }), dr(DH_SB, { v: 0.45 })] },
  { bars: 16, ch: DH_CH, p: [m('whistle', DH_W), m('glock', DH_F, { o: 1, v: 0.55 }), m('mand', DH_F, { v: 0.7 }), m('clar', DH, { o: -1, v: 0.3, alt: 2 }), a('bass', '0 . 1 . 2 . 1 .', { r: 41, v: 0.7 }), st('pluck', '..x...x...x...x.', { d: 1, r: 57, v: 0.3 }), c('pad', { v: 0.3, r: 57 }), dr(Object.assign({ tb: '....x.......x...' }, DH_D), { v: 0.6, n: 1 }), dr(DH_SB, { v: 0.5 })] },
  { bars: 8, ch: DH_C3 + ' | ' + DH_C4, p: [m('cel', DH_L3 + ' | ' + DH_L4, { o: 1 }), a('harp', '0 1 2 3 2 1 2 1', { r: 57, v: 0.35 }), a('pizz', '0 . . . 2 . . .', { r: 41, v: 0.75 }), c('pad', { v: 0.35, r: 57 }), dr(DH_SB, { v: 0.3 })] },
  { bars: 16, key: 67, ch: DH_CH, p: [m('brass', DH_W, { v: 0.85 }), m('whistle', DH_W, { o: 1, v: 0.35 }), m('whistle', DH_F, { v: 0.85 }), m('glock', DH_F, { o: 1, v: 0.5 }), m('horn', DH, { o: -1, v: 0.3 }), DH_BASS, st('mand', '..x...x...x...x.', { d: 1, r: 57, v: 0.3 }), c('choir', { v: 0.3, r: 57 }), dr(Object.assign({ tb: '....x.......x...', c: head(256, 'o') }, DH_D), { v: 0.6, n: 1 }), dr(DH_SB, { v: 0.5 })] },
  { bars: 2, key: 67, bpm: 104, ch: '4 - 1 - | 1 57 1 -', p: [m('whistle', '6 6 6 6 5 - - 4 | 3 - 2 - 1 - - -'), m('glock', '6 6 6 6 5 - - 4 | 3 - 2 - 1 - - -', { o: 1, v: 0.5 }), m('brass', '6 6 6 6 5 - - 4 | 3 - 2 - 1 - - -', { o: -1, v: 0.45 }), a('bass', '0 . 2 . 0 . 2 . 0 . 2 . 0 - - -', { r: 41, v: 0.7 }), c('pad', { v: 0.35, r: 57 }), dr({ sb: 'x.o.x.o.x.o.x.o.x.o.x.o.X.......' }, { v: 0.5 }), fx([[24, 'sparkle', 91, 0.7]])] },
] };
// ---- xmas3: We Wish You a Merry Christmas (English West Country) — bouncy G major waltz, oom-pah-pah; last verse up to A
const WW = "1 - 1 2 1 7, | 6, - 6, - 6, - | 2 - 2 3 2 1 | 7, - 5, - 5, - | 3 - 3 4 3 2 | 1 - 6, - 5, 5, | 6, - 2 - 7, - | 1 - - - 5, - | " +
  "1 - 1 - 1 - | 7, - - - 7, - | 1 - 7, - 6, - | 5, - - - 2 - | 3 - 2 - 1 - | 5 - 5, - 5, 5, | 6, - 2 - 7, - | 1 - - - 5, -";
const WW_K = WW.replace(/5, -$/, '6, -'); // same, but the last pick-up leads into the new key
const WW_CH = '1 | 4 | 2M7 | 5 | 3M7 | 6 | 4 57 - | 1 | 1 | 5 | 2M7 | 5 | 1 | 5 | 4 57 - | 1';
const WW_BASS = a('bass', '0 . . . . . 2 . . . . .', { r: 40, v: 0.75 }), WW_OOM = st('pizz', '....x...x...', { d: 1, r: 55, v: 0.42 });
const WW_D = { f: 'x...........', F: '....x...x...' }, WW_SB = { sb: 'X.x.x.x.x.x.' };
T.xmas3 = { key: 67, sc: 'maj', bpm: 138, bar: 12, s: [
  { bars: 4, ch: '1 | 4 | 4 57 - | 1', p: [m('glock', "1 - 3 - 5 - | 4 - 6 - 1' - | 6, - 2 - 7, - | 1 - - - 5, -"), WW_BASS, WW_OOM, c('warm', { v: 0.3, r: 55 }), dr(WW_SB, { v: 0.45 }), fx([[0, 'sparkle', 91, 0.5]])] },
  { bars: 16, ch: WW_CH, p: [m('cel', WW, { o: 1 }), m('pizz', WW, { v: 0.35, alt: 2 }), WW_BASS, WW_OOM, c('warm', { v: 0.3, r: 55 }), dr(WW_SB, { v: 0.4 })] },
  { bars: 16, ch: WW_CH, p: [m('whistle', WW), m('glock', WW, { o: 1, v: 0.35 }), WW_BASS, st('mand', '....x...x...', { d: 1, r: 55, v: 0.4 }), c('pad', { v: 0.28, r: 55 }), dr(WW_D, { v: 0.6, n: 1 }), dr(WW_SB, { v: 0.5 })] },
  { bars: 16, ch: WW_CH, p: [m('accord', WW_K, { v: 0.9 }), m('mand', WW_K, { o: 1, v: 0.35 }), a('tuba', '0 . . . . . 2 . . . . .', { r: 40, v: 0.7 }), st('accord', '....x...x...', { d: 1, r: 55, v: 0.3 }), dr(Object.assign({ tb: '........x...' }, WW_D), { v: 0.6, n: 1 }), dr(WW_SB, { v: 0.5 })] },
  { bars: 16, key: 69, ch: WW_CH, p: [m('brass', WW, { v: 0.85 }), m('whistle', WW, { o: 1, v: 0.45 }), m('glock', WW, { o: 1, v: 0.3 }), WW_BASS, st('mand', '....x...x...', { d: 1, r: 55, v: 0.38 }), c('choir', { v: 0.28, r: 57 }), dr(Object.assign({ tb: '........x...', c: head(192, 'o') }, WW_D), { v: 0.6, n: 1 }), dr(WW_SB, { v: 0.5 })] },
  { bars: 2, key: 69, ch: '1 | 1', p: [m('whistle', "1 - - - 5 - | 1' - - - . ."), m('glock', "1 - - - 5 - | 1' - - - . .", { o: 1, v: 0.5 }), a('bass', '0 . . . . . 0 - - - . .', { r: 40, v: 0.75 }), c('pad', { v: 0.35, r: 57 }), dr({ sb: 'X.x.x.x.x.x.X...........' }, { v: 0.5 }), fx([[12, 'sparkle', 93, 0.7]])] },
] };
// ---- xmas4: O Christmas Tree (O Tannenbaum; folk tune, words E. Anschuetz 1824) — warm Eb major 3/4; celesta, then horn, then up to F
const OT_L1 = "1 - - 1 1 - - - 2 - - - | 3 - - 3 3 - - - - - 3 - | 2 - 3 - 4 - - - 7, - - - | 2 - - - 1 - - - 5, - - -";
const OT_L2 = OT_L1.replace(/5, - - -$/, '5 - - -'); // pick-up an octave up into the middle strain
const OT_MID = "5 - 3 - 6 - - - - - 5 - | 5 - 4 - 4 - - - - - 4 - | 4 - 2 - 5 - - - - - 4 - | 4 - 3 - 3 - - - 5, - - -";
const OT = [OT_L1, OT_L2, OT_MID, OT_L1].join(' | '), OT_FIN = [OT_L1, OT_L2, OT_MID, OT_L1.replace(/5, - - -$/, '- - - -')].join(' | ');
const OT_CA = '1 - 2 | 1 - 6 | 2 57 - | 57 1 -', OT_CH = [OT_CA, OT_CA, '1 4 - | 57 | 2 57 - | 57 1 -', OT_CA].join(' | ');
const OT_HARP = a('harp', '0 1 2 3 2 1', { r: 55, v: 0.35 }), OT_BASS = a('bass', '0 - - - 2 -', { r: 39, v: 0.5 });
T.xmas4 = { key: 63, sc: 'maj', bpm: 88, bar: 12, s: [
  { bars: 4, ch: '1 | 4 | 2 57 - | 57 1 -', p: [m('cel', "1' - - - 5 - - - 3 - - - | 1' - - - 6 - - - 4 - - - | 2 - 3 - 4 - - - 7, - - - | 2 - - - 1 - - - 5, - - -", { d: 1, o: 1 }), OT_HARP, OT_BASS, c('warm', { v: 0.4, r: 55 }), fx([[0, 'chimes', 87, 0.5]])] },
  { bars: 16, ch: OT_CH, p: [m('cel', OT, { d: 1, o: 1 }), m('flute', OT, { d: 1, v: 0.3, alt: 2 }), OT_HARP, OT_BASS, c('warm', { v: 0.4, r: 55 })] },
  { bars: 16, ch: OT_CH, p: [m('horn', OT, { d: 1 }), m('fiddle', OT, { d: 1, o: 1, v: 0.3, alt: 2 }), m('glock', OT, { d: 1, o: 1, v: 0.22 }), a('bass', '0 . . . . .', { r: 39, v: 0.6 }), st('pizz', '....x...x...', { d: 1, r: 55, v: 0.4 }), c('pad', { v: 0.4, r: 55 }), dr({ f: 'x...........' }, { v: 0.45, n: 1 }), dr({ sb: '....x...x...' }, { v: 0.35 })] },
  { bars: 16, key: 65, ch: OT_CH, p: [m('flute', OT_FIN, { d: 1, o: 1 }), m('glock', OT_FIN, { d: 1, o: 2, v: 0.22 }), m('cello', OT_FIN, { d: 1, o: -1, v: 0.35 }), OT_HARP, OT_BASS, c('choir', { v: 0.3, r: 57 }), c('warm', { v: 0.3, r: 53 }), dr({ sb: 'x...x...x...' }, { v: 0.3, n: 1 })] },
  { bars: 2, key: 65, ch: '1 | 1', p: [m('cel', "5' - - - 3' - - - 1' - - - | 1' - - - - - - - . . . .", { d: 1 }), a('bass', '0 - - - - - 0 - - - . .', { r: 41, v: 0.5 }), c('pad', { v: 0.4, r: 57 }), fx([[0, 'sparkle', 89, 0.5], [12, 'chimes', 89, 0.5]])] },
] };
// ---- xmas5: Silent Night (F. X. Gruber, 1818) — soft Bb major 3/4 lullaby; celesta / music box over harp, then flute with a quiet choir
const SN = "5 - - 6 5 - | 3 - - - - - | 5 - - 6 5 - | 3 - - - - - | 2' - - - 2' - | 7 - - - - - | 1' - - - 1' - | 5 - - - - - | " +
  "6 - - - 6 - | 1' - - 7 6 - | 5 - - 6 5 - | 3 - - - - - | 6 - - - 6 - | 1' - - 7 6 - | 5 - - 6 5 - | 3 - - - - - | " +
  "2' - - - 2' - | 4' - - 2' 7 - | 1' - - - - - | 3' - - - - - | 1' - - 5 3 - | 5 - - 4 2 - | 1 - - - - - | 1 - - - . .";
const SN_CH = '1 | 1 | 1 | 1 | 5 | 5 | 1 | 1 | 4 | 4 | 1 | 1 | 4 | 4 | 1 | 1 | 5 | 57 | 1 | 1 | 1 | 57 | 1 | 1';
const SN_HARP = a('harp', '0 2 3 4 3 2', { r: 46, v: 0.35 }), SN_BASS = a('bass', '0 - - - - -', { r: 34, v: 0.45 });
T.xmas5 = { key: 58, sc: 'maj', bpm: 66, bar: 12, s: [
  { bars: 4, ch: '1 | 4 | 1 | 57', p: [m('cel', "5' - 3' - 1' - | 6' - 4' - 1' - | 5' - 3' - 1' - | 4' - 2' - 7 -", { v: 0.8 }), SN_HARP, SN_BASS, c('warm', { v: 0.42, r: 53 }), fx([[0, 'chimes', 86, 0.45]])] },
  { bars: 24, ch: SN_CH, p: [m('cel', SN, { o: 1 }), SN_HARP, SN_BASS, c('warm', { v: 0.42, r: 53 }), fx([[180, 'sparkle', 86, 0.4]])] },
  { bars: 24, ch: SN_CH, p: [m('flute', SN, { o: 1, v: 0.75 }), m('mbox', SN, { o: 2, v: 0.25 }), SN_HARP, SN_BASS, c('choir', { v: 0.26, r: 53 }), c('pad', { v: 0.22, r: 53 })] },
  { bars: 2, ch: '1 | 1', p: [m('cel', '5 - - - 3 - | 1 - - - - -', { o: 1 }), a('bass', '0 - - - - - 0 - - - . .', { r: 34, v: 0.45 }), c('warm', { v: 0.42, r: 53 }), fx([[0, 'chimes', 86, 0.5]])] },
] };
// ------------------------------------------------------------------ cutscenes (one section per slide)
const HD = { k: 'x.......x.......', s: 'x.oox.oox.ooxxoo', ti: 'x.....x.x.......' };
// soft looping vamp on the main theme, played after the last slide until the game moves on
const vamp = (key) => ({ bpm: 96, bars: 8, key, sc: 'maj', ch: '1 | 4 1 | 6 | 5 | 1 | 4 5 | 2 5 | 1', p: [c('pad', { v: 0.4, r: key - 12 }), a('harp', '0 2 3 2 4 2 3 2', { r: key - 12, v: 0.4 }), a('bass', '0 - - - - - 2 -', { r: 36, v: 0.5 }), m('flute', '1 - - 2 3 - 5 - | 6 - 5 3 5 - - - | . . . . . . . . | . . . . . . . . | 1 - - 2 3 - 5 - | 6 - 5 3 2 - - - | . . . . . . . . | 1 - - - - - . .', { v: 0.6, alt: 2 }), dr({ sh: '..o...o...o...o.' }, { v: 0.5 })] });
const secFan = () => ({ bpm: 120, bars: 4, key: 62, sc: 'maj', ch: '1 | 1 | 4 5 | 1', f: 'big', p: [m('brass', FAN), m('brass', FAN_H, { v: 0.6 }), m('fiddle', FAN, { o: 1, v: 0.4 }), st('brass', 'x.......x.......', { d: 1, r: 50, v: 0.4, len: 6 }), a('bass', '0 . 0 . 0 . 0 .', { r: 38, v: 0.8 }), c('choir', { v: 0.4, r: 62 }), dr({ ti: 'x.x...x.x.x...x.x.x.x.x.x.xxxxxxx...............................', s: 'x.oox.oox.ooxxxx', c: 'x...............................................x...............' }, { v: 0.85 }), fx([[0, 'hit', 38, 0.9], [30, 'shatter', 0.8]])] });
const secSweep = () => ({ bpm: 96, bars: 4, key: 62, sc: 'maj', ch: TH_CA, f: 'big', p: [m('horn', TH_A), m('fiddle', TH_A, { o: 1, v: 0.5 }), m('cello', '1 - - - 3 - - - | 4 - - - 3 - - - | 6, - - - 4, - - - | 5, - - - 5, - - -', { o: 0, v: 0.4 }), a('harp', '0 1 2 3 4 5 6 5 4 3 2 1 2 3 4 5', { d: 1, r: 50, v: 0.4 }), a('bass', '0 - - - - - 2 -', { r: 38, v: 0.7 }), c('pad', { v: 0.5, cr: [0.8, 1.1] }), dr({ ti: 'x.........o.x...' }, { v: 0.7 }), fx([[0, 'crash', 0.6], [48, 'rev', 2.4, 0.7]])] });
const CS = {
  intro_solo: { cs: 1, key: 65, sc: 'maj', bpm: 84, after: vamp(62), s: [
    // 0 moonlit bedroom — lullaby on music box
    { bpm: 84, bar: 12, bars: 4, key: 65, ch: '1 | 1 | 4 | 1', p: [m('mbox', LUL, { d: 4, o: 1 }), a('mbox', '0 2 3 2 4 2', { r: 53, v: 0.35 }), c('warm', { v: 0.4, r: 53 }), fx([[18, 'cricket'], [42, 'cricket']])] },
    // 1 the same dream — drifting, lydian wonder
    { bpm: 84, bar: 12, bars: 4, key: 65, sc: 'lyd', ch: '1 | 2 | 1 | 2', p: [m('glass', "5 - - | 4 - 3 | 2' - - | 7 - -", { d: 4, o: 1 }), m('flute', '. . . | . . . | . 5 - | 6 - 7', { d: 4, o: 1, v: 0.5 }), a('harp', '0 1 2 3 4 5 6 5 4 3 2 1', { d: 1, r: 53, v: 0.4 }), c('pad', { v: 0.45, cr: [0.5, 1.1] }), a('bass', '0 - - - - -', { r: 41, v: 0.4 })] },
    // 2 a world of dimensions — the main theme blooms
    { bpm: 100, bars: 4, key: 62, ch: TH_CA, f: 'big', p: [m('horn', TH_A), m('fiddle', TH_A, { o: 1, v: 0.5 }), a('harp', '0 1 2 3 4 5 6 5 4 3 2 1 2 3 4 5', { d: 1, r: 50, v: 0.4 }), a('bass', '0 - - - - - 2 -', { r: 38, v: 0.7 }), c('pad', { v: 0.5, cr: [0.7, 1.1] }), dr({ ti: 'x.........o.x...' }, { v: 0.6 }), fx([[0, 'crash', 0.5], [0, 'sparkle', 86]])] },
    // 3 the voice in the dark — villain motif
    { bpm: 60, bars: 2, key: 62, sc: 'min', ch: '1', p: [m('brass', VIL, { o: -1 }), m('sbass', VIL, { o: -2, v: 0.6 }), m('clar', VIL, { v: 0.3 }), c('choir', { v: 0.5, r: 45 }), dr({ tk: 'X...............', ti: '................o.o.o.o.o.ooooxx' }, { v: 0.8 }), fx([[0, 'toll', 50], [6, 'whisper'], [22, 'whisper', 0.8]])] },
    // 4 they wake — soft, curious, ends on a question
    { bpm: 88, bars: 3, key: 65, ch: '1 | 6 | 5', p: [m('clar', ". . 1 2 3 - 5 - | . . 6 5 3 - 2 - | . . 2 3 5 - 2' -"), a('pizz', '0 . 2 . 1 . 2 .', { r: 53, v: 0.5 }), a('bass', '0 - - - - - - -', { r: 41, v: 0.45 }), c('warm', { v: 0.35, r: 53 }), m('mbox', ". . . . . . . . | . . . . . . . . | . . . . . . 5' -", { o: 1, v: 0.4 })] },
    // 5 creeeak — suspense, tip-toe pizzicato
    { bpm: 80, bars: 3, key: 65, sc: 'min', ch: '1p', p: [fx([[0, 'creak', 1.3, 1], [27, 'creak', 0.7, 0.6]]), m('pizz', '. . . . 1 . b2 . | 1 . 7, . 1 . . . | 1 . b2 . 3 . #4 .', { o: -1 }), c('trem', { v: 0.22, r: 72, cr: [0.5, 1.1] }), m('glass', ". . . . . . . . | . . . . . . 5 . | . . . . . . . 1'", { o: 1, v: 0.4 }), dr({ r: '................|........x.......|................' }, { v: 0.5 })] },
    // 6 the dusty scroll — mystery, rising
    { bpm: 80, bars: 3, key: 69, sc: 'min', ch: '1 | 6 | 4 5M', p: [m('glass', "1 - 2 3 5 - - - | 6 - 1' 7 6 - 5 - | 4 - 5 6 #7 - - -", { v: 0.85 }), m('clar', "1 - 2 3 5 - - - | 6 - 1' 7 6 - 5 - | 4 - 5 6 #7 - - -", { o: -1, v: 0.35 }), a('harp', '0 1 2 3 4 3 2 3', { r: 57, v: 0.5, cr: [0.6, 1] }), a('bass', '0 - - - - - - -', { r: 45, v: 0.5 }), c('pad', { v: 0.4, r: 57, cr: [0.5, 1.2] }), fx([[0, 'toll', 45, 0.7]])] },
    // 7 the ink glows — tremolo strings and the theme's head climbing over a dominant pedal
    { bpm: 108, bars: 4, key: 62, sc: 'min', ch: '1 | 2 | 3 | 5M', f: 'big', p: [c('trem', { v: 0.5, r: 57, cr: [0.35, 1.2] }), m('horn', "1 - - 2 3 - 5 - | 2 - - 3 4 - 6 - | 3 - - 4 5 - 7 - | 5 - 6 - #7 - 2' -", { cr: [0.5, 1.2] }), m('fiddle', "1 - - 2 3 - 5 - | 2 - - 3 4 - 6 - | 3 - - 4 5 - 7 - | 5 - 6 - #7 - 2' -", { o: 1, v: 0.5, cr: [0.3, 1.1] }), a('glass', '0 2 1 2', { d: 1, r: 69, v: 0.3, cr: [0.3, 1] }), m('bass', '5 5 5 5 5 5 5 5', { o: -2, v: 0.7, cr: [0.4, 1] }), dr({ ti: 'x.x.x.x.x.x.x.x.|x.x.x.x.x.x.x.x.|xxxxxxxxxxxxxxxx|xxxxxxxxxxxxxxxx' }, { v: 0.8, cr: [0.2, 1.1] }), fx([[32, 'riser', 4.4], [48, 'rev', 2.2]])] },
    // 8 white flash — huge hit, cymbal, falling whoosh
    { bpm: 68, bars: 2, key: 62, ch: '1p', f: 'big', p: [fx([[0, 'hit', 38, 1.25], [0, 'crash', 1], [3, 'whoosh', 3.4]]), c('choir', { v: 0.35, r: 62, cr: [1, 0.4] }), m('glass', ". . . . 5'' - 3'' - | 1'' - 5' - 3' - 1' -", { v: 0.5, cr: [1, 0.5] })] },
    // 9 six champions — heroic main theme, cadence into hero select
    { bpm: 116, bars: 4, key: 62, ch: TH_CB, f: 'big', p: [m('brass', TH_B), m('fiddle', TH_B, { o: 1, v: 0.45 }), m('horn', TH_HB, { v: 0.45 }), a('harp', '0 2 3 2 4 2 3 2', { d: 1, r: 50, v: 0.35 }), a('bass', '0 . 0 . 2 . 0 .', { r: 38, v: 0.8 }), c('pad', { v: 0.5 }), dr(Object.assign({}, HD, { ti: 'x.....x.x.......|x.....x.x.......|x.....x.x.......|x.x.x.x.xxxxxxxx' }), { v: 0.8 }), fx([[0, 'crash', 0.8], [48, 'crash', 0.7]])] },
  ] },
  intro_party: { cs: 1, key: 67, sc: 'maj', bpm: 96, after: vamp(69), s: [
    // 0 the world was whole — warm hymn on the main theme
    { bpm: 96, bars: 4, key: 67, ch: TH_CA, p: [m('choir', TH_A, { v: 0.65 }), m('horn', TH_A, { v: 0.45 }), c('warm', { v: 0.45, r: 55 }), c('pad', { v: 0.3, r: 67 }), st('harp', 'x.......x.......', { d: 1, r: 55, v: 0.5 }), a('bass', '0 - - - - - - -', { r: 43, v: 0.6 })] },
    // 1 Malgrath steals the Jewel — villain motif, three shattering hits
    { bpm: 76, bars: 3, key: 67, sc: 'min', ch: '1 | 1 | 1p', f: 'big', p: [m('brass', VIL + ' | . . . . . . . .', { o: -1 }), m('sbass', VIL + ' | . . . . . . . .', { o: -2, v: 0.6 }), c('choir', { v: 0.5, r: 55 }), dr({ tk: 'X...............|................|................', ti: '................|........o.o.oooo|................' }, { v: 0.9 }), fx([[0, 'toll', 55], [32, 'hit', 43, 0.8], [36, 'hit', 43, 0.9], [40, 'hit', 31, 1.2], [40, 'shatter', 1], [41, 'whoosh', 1.6, 0.6]])] },
    // 2 monsters pour out — dark march
    { bpm: 104, bars: 4, key: 67, sc: 'min', ch: '1 | 5 | 1 | 5M', p: [m('brass', '1 - 1 - 3 - 2 1 | 5, - 5, - 7, - 1 - | 1 - 1 - 3 - 4 5 | #4 - - - 5 - - -', { o: -1 }), m('reed', '1 - 1 - 3 - 2 1 | 5, - 5, - 7, - 1 - | 1 - 1 - 3 - 4 5 | #4 - - - 5 - - -', { v: 0.4 }), a('sbass', '0 . 2 . 0 . 2 .', { r: 43, v: 1 }), c('choir', { v: 0.55, r: 55 }), dr({ s: 'x.ooxoo.x.ooxxoo', tk: 'X.......x.......' }, { v: 1.05 })] },
    // 3 someone refuses to give up — hope returns: horn, then flute, then strings and drums
    { bpm: 100, bars: 4, key: 67, ch: TH_CA, p: [m('horn', TH_A), m('flute', ". . . . . . . . | 6 - 5 3 5 - - - | 1' - - 7 6 - 5 - | 3 - 2 1 2 - - -", { o: 1, v: 0.6 }), a('pluck', '. . . . . . . . | . . . . . . . . | 0 2 3 2 4 2 3 2 | 0 2 3 2 4 2 3 2', { v: 0.45 }), a('bass', '0 - - - - - 2 -', { r: 43, v: 0.6, cr: [0.5, 1] }), c('pad', { v: 0.45, cr: [0.4, 1.1] }), dr({ k: '................|................|x.......x.......|x.......x...x...', t: '................|................|................|..........x.xx..', T: '................|................|................|..............xx' }, { v: 0.7 })] },
    // 4 ...and two children from the Waking World — more voices join, lifting to a new key
    { bpm: 104, bars: 4, key: 67, ch: '1 | 5 | 4 | 6M', p: [m('fiddle', "3 - - 4 5 - 1' - | 2' - - 1' 7 - 5 - | 4 - - 5 6 - 2' - | 3 - 6 - 3' - - -", { v: 0.8 }), m('horn', "1 - - - 3 - - - | 2 - - - 5, - - - | 1 - - - 4 - - - | 3 - - - #1 - - -", { v: 0.6 }), a('harp', '0 1 2 3 4 3 2 1', { d: 1, r: 55, v: 0.4 }), m('bell', ". . . . . . . . | 5' . 2' . 7 . 5' . | 6' . 4' . 1' . 6' . | 3' . 6' . 3'' . . .", { v: 0.35 }), m('mbox', ". . . . . . . . | . . . . . . . . | . . . . . . . . | 3 - 6 - 3' - - -", { o: 1, v: 0.5 }), a('bass', '0 - 0 - 0 - 2 -', { r: 43, v: 0.7 }), c('pad', { v: 0.5, cr: [0.7, 1.2] }), dr({ k: 'x.......x.......', s: '....o.......o...|....o.......o...|....o.......o.oo|x.ooxoooxoxoxxxx', ti: '................|................|................|x.x.x.x.xxxxxxxx' }, { v: 0.75, cr: [0.6, 1.1] }), fx([[48, 'riser', 2.3, 0.8]])] },
    // 5 the Beacon of Calling — heroic main theme, full, a whole step higher
    { bpm: 112, bars: 4, key: 69, ch: TH_CA, f: 'big', p: [m('brass', TH_A), m('fiddle', TH_A, { o: 1, v: 0.45 }), m('horn', TH_HA, { v: 0.45 }), a('harp', '0 2 3 2 4 2 3 2', { d: 1, r: 57, v: 0.35 }), a('bass', '0 . 0 . 2 . 0 .', { r: 45, v: 0.8 }), c('pad', { v: 0.5, r: 57 }), dr(HD, { v: 0.8 }), fx([[0, 'crash', 0.8], [48, 'rev', 2.1, 0.9]])] },
    // 6 the party gathers — white flash hit, triumphant cadence
    { bpm: 112, bars: 4, key: 69, ch: TH_CB, f: 'big', p: [fx([[0, 'hit', 45, 1.2], [0, 'crash', 1], [48, 'crash', 0.8]]), m('brass', TH_B), m('fiddle', TH_B, { o: 1, v: 0.45 }), m('choir', TH_B, { v: 0.6 }), a('bass', '0 . 0 . 2 . 0 .', { r: 45, v: 0.8 }), c('pad', { v: 0.5, r: 57 }), dr(Object.assign({}, HD, { ti: 'x.....x.x.......|x.....x.x.......|x.....x.x.......|x.x.x.x.xxxxxxxx' }), { v: 0.8 })] },
  ] },
  ending_solo: { cs: 1, key: 62, sc: 'maj', bpm: 96, s: [
    secFan(), // 0 the Jewel blazes, the throne cracks
    secSweep(), // 1 the dimensions drift together
    // 2 farewell — bittersweet
    { bpm: 80, bars: 3, key: 62, ch: '6 | 4 | 5', p: [m('flute', '3 - - 2 1 - 6, - | 5 - - 4 3 - 1 - | 2 - - 3 2 - - -'), m('cello', '6, - - - - - 1 - | 4, - - - 6, - - - | 5, - - - - - 7, -', { v: 0.45 }), a('harp', '0 2 3 2 4 2 3 2', { r: 50, v: 0.45 }), a('bass', '0 - - - - - - -', { r: 38, v: 0.5 }), c('warm', { v: 0.45 })] },
    // 3 the light carries the twins up — rising
    { bpm: 90, bars: 3, key: 62, ch: '4 | 6 | b7M', p: [m('glass', "4 - 6 - 1' - 4' - | 6 - 1' - 3' - 6' - | b7' - 2'' - 4'' - - -"), a('harp', '0 1 2 3 4 5 6 7 8 7 6 5 6 7 8 9', { d: 1, r: 50, v: 0.4, cr: [0.6, 1] }), a('bass', '0 - - - - - - -', { r: 38, v: 0.5 }), c('pad', { v: 0.45, cr: [0.5, 1.2] }), c('choir', { v: 0.3, r: 62, cr: [0.3, 1.2] }), fx([[24, 'riser', 4, 0.5], [44, 'sparkle', 84]])] },
    // 4 morning in the bedroom — the lullaby, major and warm
    { bpm: 84, bar: 12, bars: 4, key: 65, ch: '1 | 6 | 4 | 1', p: [m('mbox', LUL, { d: 4, o: 1 }), m('flute', LUL, { d: 4, v: 0.5 }), a('harp', '0 2 3 4 3 2', { r: 53, v: 0.4 }), a('bass', '0 - - - - -', { r: 41, v: 0.45 }), c('warm', { v: 0.5, r: 53 }), fx([[6, 'birds'], [30, 'birds', 0.7]])] },
    // 5 a small jewel on the windowsill — tender, and a wink
    { bpm: 90, bar: 12, bars: 4, key: 65, ch: '6 | 4 | 5 | 1', p: [m('mbox', LUL3.replace('1 - -', '1 - .'), { d: 4, o: 1 }), a('harp', '0 2 3 4 3 2', { r: 53, v: 0.35 }), c('warm', { v: 0.45, r: 53 }), m('pizz', ". . . . . . | . . . . . . | . . . . . . | . . . 5' 1'' .", { v: 0.7 }), fx([[40, 'sparkle', 89, 1.2]])] },
    // 6 THE END — final cadence
    { bpm: 80, bars: 3, key: 65, ch: '1 | 4 5 | 1', p: [m('horn', '1 - - 2 3 - 5 - | 6 - 5 3 2 - - - | 1 - - - - - - -'), m('fiddle', '1 - - 2 3 - 5 - | 6 - 5 3 2 - - - | 1 - - - - - - -', { o: 1, v: 0.45 }), a('harp', '0 2 3 2 4 2 3 2', { r: 53, v: 0.4 }), a('bass', '0 - - - - - - -', { r: 41, v: 0.6 }), c('pad', { v: 0.5, r: 53 }), dr({ ti: '................|................|x...............' }, { v: 0.6 }), fx([[32, 'sparkle', 89, 0.8]])] },
  ], after: { bpm: 76, bar: 12, bars: 8, key: 65, sc: 'maj', ch: '1 | 1 | 4 | 1 | 6 | 4 | 5 | 1', p: [m('mbox', LUL + ' | ' + LUL3, { d: 4, o: 1, v: 0.7 }), a('harp', '0 2 3 4 3 2', { r: 53, v: 0.3 }), c('warm', { v: 0.4, r: 53 })] } },
  ending_party: { cs: 1, key: 62, sc: 'maj', bpm: 96, after: vamp(62), s: [
    secFan(), // 0 the Jewel blazes
    secSweep(), // 1 the dimensions rejoin
    // 2 feast in Valley Village — the title jig, joyful
    { bpm: 116, bar: 6, spb: 3, bars: 8, key: 62, ch: TI_CA, f: 'big', p: [m('pluck', TI_A, { d: 1 }), m('flute', TI_A, { d: 1, o: 1, v: 0.75 }), a('bass', '0 . 0 2 . 2', { d: 1, r: 38, v: 0.8 }), st('harp', '. . x . . x', { d: 1, v: 0.4, r: 57 }), c('warm', { v: 0.35 }), dr({ f: 'x..x..', F: '..o.oo', b: '..x..x', sh: 'oooooo', cl: '...x..' }, { v: 0.85 })] },
    // 3 one world, whole again — grand finale
    { bpm: 100, bars: 4, key: 62, ch: TH_CB, f: 'big', p: [m('brass', TH_B), m('fiddle', TH_B, { o: 1, v: 0.5 }), m('horn', TH_HB, { v: 0.45 }), m('choir', TH_B, { v: 0.6 }), a('harp', '0 2 3 2 4 2 3 2', { d: 1, r: 50, v: 0.35 }), a('bass', '0 . 0 . 2 . 0 .', { r: 38, v: 0.8 }), c('pad', { v: 0.5 }), dr(Object.assign({}, HD, { ti: 'x.....x.x.......|x.....x.x.......|x.....x.x.......|x.x.x.x.xxxxxxxx' }), { v: 0.8 }), fx([[0, 'crash', 0.8], [48, 'crash', 0.7]])] },
    // 4 THE END — broad IV–V–I
    { bpm: 84, bars: 3, key: 62, ch: '4 | 5 | 1', f: 'big', p: [m('brass', "6 - - - 1' - - - | 7 - - - 2' - - - | 1' - - - - - - -"), m('fiddle', "6 - - - 1' - - - | 7 - - - 2' - - - | 3' - - - - - - -", { o: 1, v: 0.45 }), m('choir', "4 - - - 6 - - - | 5 - - - 7 - - - | 5 - - - - - - -", { v: 0.6 }), a('bass', '0 - - - 0 - - -', { r: 38, v: 0.8 }), c('pad', { v: 0.55 }), dr({ ti: 'x.......x.......|x.......xxxxxxxx|x...............', c: '................|................|x...............' }, { v: 0.85 }), fx([[32, 'hit', 38, 0.9], [36, 'sparkle', 86]])] },
  ] },
};
// per-track loudness trim (measured offline so every track sits at a similar level)
const TRIM = { title: 0.86, zone0: 1.03, zone1: 1.03, zone2: 1.28, zone3: 1.01, zone4: 0.99, zone5: 1.27, zone6: 1.02, zone7: 0.94, zone8: 1.24, night: 1.2, boss1: 1.13, boss2: 1.12, boss3: 1.08, boss4: 1.11, boss5: 1.06, boss6: 1.03, boss7: 1.14, boss8: 1.07, trial: 1.17, victory: 1.11, rest: 1.19, ending: 0.95, intro_solo: 1.15, intro_party: 0.98, ending_solo: 1.08, ending_party: 0.9, zone9: 1.35, boss0: 1.04, boss9: 1.03, miniboss: 1.1, rift: 1.11, castle: 1.08, grove: 1.04, city: 0.95, citynight: 0.91, home: 0.86, town: 1.4, inn: 1.26, abyss: 1.59, skyisles: 0.91, magma: 0.83, titan: 0.99, xmas1: 0.99, xmas2: 1.06, xmas3: 1.05, xmas4: 1.0, xmas5: 1.15 };

// ------------------------------------------------------------------ engine
function mkBus(g) {
  const b = { n: [] };
  for (const [k, send] of [['d', 0.05], ['m', 0.2], ['w', 0.42]]) { const x = G(g), s = G(send); x.connect(M.mus); x.connect(s); s.connect(M.rev); b[k] = x; b.n.push(x, s); }
  return b;
}
function dropBus(b, after) { setTimeout(() => { for (const n of b.n) { try { n.disconnect(); } catch (e) { /* gone */ } } }, Math.max(0, after) * 1000 + 300); }
function fadeBus(b, t, fade) { for (const k of ['d', 'm', 'w']) b[k].gain.setTargetAtTime(0, t, Math.max(0.01, fade / 4)); dropBus(b, t - ctx.currentTime + fade * 1.6 + 0.4); }
function muteBus(b) { const t = ctx.currentTime; for (const k of ['d', 'm', 'w']) { b[k].gain.cancelScheduledValues(t); b[k].gain.setValueAtTime(0, t); } dropBus(b, 1.5); }

function build() {
  M = {};
  const sr = ctx.sampleRate, nb = ctx.createBuffer(1, sr * 2, sr), nd = nb.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = rnd() * 2 - 1;
  M.noise = nb;
  // band-limited custom timbres (one oscillator each): harmonic amplitudes from the fundamental up
  M.w = {};
  const wave = (name, h) => { const re = new Float32Array(h.length + 1), im = new Float32Array(h.length + 1); h.forEach((x, i) => { im[i + 1] = x; }); M.w[name] = ctx.createPeriodicWave(re, im); };
  wave('wflute', [1, 0.5, 0.24, 0.11, 0.06, 0.03]); wave('wwhis', [1, 0.22, 0.1, 0.05, 0.025, 0.012]); wave('wclar', [1, 0.04, 0.55, 0.03, 0.3, 0.02, 0.16, 0, 0.08]); wave('whorn', [1, 0.7, 0.5, 0.36, 0.24, 0.15, 0.09, 0.05, 0.03]);
  M.vol = G(on ? vol : 0); M.duck = G(1); M.mus = G(1); M.pre = G(PRE); M.rev = G(1); M.sting = G(1); M.fill = G(1);
  M.night = F('lowpass', 20000, 0.5);
  M.comp = ctx.createDynamicsCompressor();
  M.comp.threshold.value = -15; M.comp.knee.value = 10; M.comp.ratio.value = 5; M.comp.attack.value = 0.004; M.comp.release.value = 0.2;
  // final soft clipper: linear below 0.6, saturates smoothly, can never exceed ~0.89
  M.clip = ctx.createWaveShaper(); const cv = new Float32Array(2049);
  for (let i = 0; i < 2049; i++) { const x = i / 1024 - 1, ax = Math.abs(x); cv[i] = ax < 0.6 ? x : Math.sign(x) * (0.6 + 0.35 * Math.tanh((ax - 0.6) / 0.35)); }
  M.clip.curve = cv;
  // reverb: synthetic impulse response (no asset), feedback-delay fallback if the convolver is refused
  const rout = G(0.85), rlp = F('lowpass', 7000, 0.5);
  try {
    const len = Math.floor(sr * (LOW ? 1.2 : 1.7)), ir = ctx.createBuffer(2, len, sr);
    for (let chn = 0; chn < 2; chn++) { const d = ir.getChannelData(chn); let lpv = 0; for (let i = 0; i < len; i++) { const x = i / len, w = (rnd() * 2 - 1) * Math.pow(1 - x, 2.4) * Math.min(1, i / (0.01 * sr)); lpv += (w - lpv) * (0.75 - 0.5 * x); d[i] = lpv; } }
    const cvn = ctx.createConvolver(); cvn.buffer = ir; M.rev.connect(cvn); cvn.connect(rlp);
  } catch (e) {
    const d1 = ctx.createDelay(0.5), d2 = ctx.createDelay(0.5), f1 = G(0.45), f2 = G(0.4); d1.delayTime.value = 0.113; d2.delayTime.value = 0.171;
    M.rev.connect(d1); M.rev.connect(d2); d1.connect(f1); f1.connect(d2); d2.connect(f2); f2.connect(d1); d1.connect(rlp); d2.connect(rlp);
  }
  rlp.connect(rout); rout.connect(M.mus);
  M.fill.connect(M.mus); { const s = G(0.3); M.fill.connect(s); s.connect(M.rev); }
  // decks + reverb -> night low-pass -> stinger duck -> pre-gain -> EQ tilt -> compressor -> soft clipper -> user volume
  M.mus.connect(M.night); M.night.connect(M.duck); M.duck.connect(M.pre);
  M.sting.connect(M.pre); { const s = G(0.3); M.sting.connect(s); s.connect(M.rev); }
  const hp = F('highpass', 40, 0.7), ls = F('lowshelf', 150), hs = F('highshelf', 3000); ls.gain.value = -3; hs.gain.value = 4; // phone-friendly tilt
  M.pre.connect(hp); hp.connect(ls); ls.connect(hs); hs.connect(M.comp); M.comp.connect(M.clip); M.clip.connect(M.vol); M.vol.connect(ctx.destination);
  // shared LFOs (vibrato, tremolo) — run for the life of the context
  const v = ctx.createOscillator(); v.frequency.value = 5.3; M.vibS = G(7); M.vibM = G(15); v.connect(M.vibS); v.connect(M.vibM); v.start();
  const tr = ctx.createOscillator(); tr.frequency.value = 12.5; M.tremG = G(0.42); tr.connect(M.tremG); tr.start();
}

function schedStep(d, t) {
  const sec = d.sec, evs = sec._ev[d.step]; if (!evs) return;
  const sd = sec._sd * d.ts, odd = d.cnt[d.pos] & 1, lvl = inten == null ? 1 : inten, tap = Music._tap;
  for (const e of evs) {
    const p = e.p;
    if (p.alt && (p.alt === 1) !== !!odd) continue;
    if (p.lv != null && lvl < p.lv) continue;
    if (d.night && p.n) continue;
    const out = d.bus[e.b];
    if (live > MAXV * 1.6) break; // hard ceiling
    if (e.k === 0) { if (live > MAXV && !e.pr) continue; note(e.i, t, e.n, e.len * sd * (p.g || 0.97), e.v, out); if (tap) tap({ id: d.id, sec: d.pos, t, n: e.n, i: e.i, x: e.x, key: sec._key, sc: sec._sc, part: p }); }
    else if (e.k === 2) { if (live > MAXV * 1.4) continue; DR[e.n](t, e.v, out, e.f); if (tap) tap({ id: d.id, sec: d.pos, t, drum: e.n }); }
    else if (e.k === 1) {
      if (live > MAXV * 1.2) continue;
      if (PADV[e.i]) pad(e.i, t, e.ns.map(mtof), e.len * sd * (p.g || 1), e.v, out); else for (const n of e.ns) note(e.i, t, n, e.len * sd, e.v, out);
      if (tap) for (const n of e.ns) tap({ id: d.id, sec: d.pos, t, n, i: e.i, x: 0, ch: 1, key: sec._key, sc: sec._sc, part: p });
    } else if (FX[e.n]) FX[e.n](t, out, e.a, e.a2);
  }
  if (d.night && d.step % (sec._bar * 2) === sec._spb && (d.cnt[d.pos] + d.step) % 3 !== 0) FX.cricket(t + 0.2, d.bus.w, 0.8);
}
function setSection(d, pos, t) {
  d.prev = d.cs ? Math.min(d.pos, d.n - 1) : 0;
  d.pos = pos; d.sec = compile(d.def, d.seq[pos]); d.step = 0; d.next = t; d.t0 = t; d.cnt[pos] = (d.cnt[pos] || 0) + 1;
  if (d.cs && pos < d.n && Music.onSection) { const i = pos, dl = (t - ctx.currentTime) * 1000; setTimeout(() => { try { if (cur === d && d.pos === i && Music.onSection) Music.onSection(i); } catch (e) { /* user callback */ } }, Math.max(0, dl)); }
}
// ---- playlists: virtual tracks that rotate through real ones. Each track plays through def.passes times (default once), its last
// chord rings out and the next one starts PL_GAP s later. At night (setNight) the night list is used (more Silent Night / O Tannenbaum).
const PL = { xmas: { day: ['xmas1', 'xmas2', 'xmas3', 'xmas4', 'xmas5'], night: ['xmas5', 'xmas4', 'xmas1', 'xmas5', 'xmas3', 'xmas4', 'xmas2'] } };
PL.xmasnight = { day: PL.xmas.night, night: PL.xmas.night };
const PLN = {}, PL_GAP = 1.1;
function plPick(name, last) {
  const P = PL[name], list = night ? P.night : P.day; let k = PLN[name] || 0, id = list[k % list.length];
  if (id === last) { k++; id = list[k % list.length]; }
  PLN[name] = k + 1; return id;
}
function phaseOf(v) { return v < 0.34 ? 0 : v < 0.67 ? 1 : 2; }
function nextSection(d) {
  let pos = d.pos + 1;
  if (pos >= d.seq.length) { pos = d.loop; if (d.pl && ++d.pass >= (d.def.passes || 1)) { d.hold = 1; return; } } // playlist: hand over
  if (!d.cs && inten != null && d.seq.some((s) => s.ph != null)) { const ph = phaseOf(inten); for (let k = 0; k < d.seq.length; k++) { const q = (d.pos + 1 + k) % d.seq.length; if (d.seq[q].ph === ph) { pos = q; break; } } }
  setSection(d, pos, d.next);
}
function tick() {
  if (!ctx || !on) return;
  try {
    const now = ctx.currentTime, look = typeof document !== 'undefined' && document.hidden ? 1.6 : LOOK;
    for (let i = decks.length - 1; i >= 0; i--) {
      const d = decks[i];
      if (d.die != null && now >= d.die) { decks.splice(i, 1); if (!decks.length) stopTimer(); continue; }
      let guard = 0;
      while (!d.hold && d.next < now + look && guard++ < 600) {
        if (d.next >= now - 0.03) schedStep(d, Math.max(d.next, now)); // late steps are dropped: the grid stays locked to the audio clock
        d.next += d.sec._sd * d.ts; d.step++;
        if (d.step >= d.sec._total) nextSection(d);
      }
      if (d.hold === 1) { d.hold = 2; if (cur === d && d.die == null) plAdvance(d, Math.max(d.next, now + 0.05) + PL_GAP); }
    }
  } catch (e) { /* never let the scheduler die */ }
}
function startTimer() { if (!timer && !Music._manual && typeof setInterval !== 'undefined') timer = setInterval(tick, TICK); }
function stopTimer() { if (timer) { clearInterval(timer); timer = null; } }
function applyNight() {
  if (!ctx) return; const d = cur, z = !!(night && d && /^zone[0-8]$/.test(d.id)); // zone9 (caves) has no day or night
  const x = !!(night && d && /^xmas[1-4]$/.test(d.id)); // carols at night: a touch slower and softer, no drums (Silent Night is already a lullaby)
  if (d) { d.night = z || x; d.ts = z ? 1 / 0.9 : x ? 1 / 0.94 : 1; }
  M.night.frequency.setTargetAtTime(z ? 1500 : x ? 4500 : 20000, ctx.currentTime, 0.5);
}
function mkDeck(def, id, pos, t, pl) {
  const d = { def, id, cs: !!def.cs, bus: mkBus(TRIM[id] || 1), cnt: {}, ts: 1, pos: 0, n: def.s.length, pl: pl || null, pass: 0 };
  d.seq = def.cs ? def.s.concat(def.after ? [def.after] : []) : def.s; d.loop = def.cs ? (def.after ? d.n : d.n - 1) : def.loop || 0;
  cur = d; decks.push(d);
  setSection(d, clamp(pos || 0, 0, d.seq.length - 1), t);
  return d;
}
function begin(def, id, fade, pos, pl) {
  const now = ctx.currentTime, old = cur;
  if (old) { old.die = now + fade + 0.05; fadeBus(old.bus, now, fade); }
  for (const x of decks) if (x !== old && x.die == null) { x.die = now; muteBus(x.bus); }
  mkDeck(def, id, pos, now + (old ? Math.min(0.45, fade * 0.3) : 0.06), pl);
  applyNight(); startTimer(); tick();
}
// playlist hand-over: deck d has stopped scheduling (its last notes ring out); the next track starts at time t
function plAdvance(d, t) {
  const now = ctx.currentTime; d.hold = 2; d.die = Math.max(t, now) + 5; dropBus(d.bus, d.die - now);
  const id = plPick(d.pl, d.id); mkDeck(T[id], id, 0, t, d.pl); applyNight();
}
// transition figure played while waiting for the beat on which a cue lands
function fill(sec, t0, t1) {
  const gap = t1 - t0; if (gap < 0.1) return; const out = M.fill;
  if (sec.f === 'big') { FX.rev(t0, out, gap, 1.2); const n = Math.min(8, Math.floor(gap / 0.09)); for (let i = 0; i < n; i++) (i % 2 ? DR.t : DR.T)(t1 - (n - i) * 0.09, 0.4 + 0.6 * i / n, out); }
  else { FX.rev(t0, out, gap, 0.5); const n = Math.min(9, Math.floor(gap / 0.065)); for (let i = 0; i < n; i++) { const di = 7 - n + i, o = Math.floor(di / 7); INS.harp(t1 - (n - i) * 0.065, mtof(sec._key + sec._sc[((di % 7) + 7) % 7] + 12 * o), 0.3, 0.3 + 0.4 * i / n, out); } }
}
function jump(d, pos, quant) {
  const now = ctx.currentTime, sec = d.sec; let tj, first = true;
  if (d.t0 > now + 0.03) { tj = d.t0; if (d.jt === d.t0) { muteBus(d.bus); first = false; } else fadeBus(d.bus, tj, 0.14); } // target not sounding yet: just retarget
  else { const sd = sec._sd * d.ts, q = quant === 'bar' ? sec._bar : sec._spb; const s = Math.min(sec._total, Math.ceil((now + 0.13 - d.t0) / sd / q) * q); tj = d.t0 + s * sd; fadeBus(d.bus, tj, 0.14); }
  d.bus = mkBus(TRIM[d.id] || 1); d.jt = tj; setSection(d, pos, tj);
  if (first) fill(d.sec, now, tj);
  tick();
}
function duck(depth, len) { const t = ctx.currentTime; M.duck.gain.cancelScheduledValues(t); M.duck.gain.setTargetAtTime(depth, t, 0.03); M.duck.gain.setTargetAtTime(1, t + len, 0.25); }

// ------------------------------------------------------------------ stingers (k = tonic of the current music)
const N1 = (i, t, n, d, v) => note(i, t, n, d, v, M.sting);
// coins picked up in a quick streak step up a pentatonic ladder (resets after 0.6 s of quiet)
const COIN_UP = [0, 2, 4, 7, 9];
function coinStep(t) { coinN = t - coinT < 0.6 && t >= coinT ? Math.min(coinN + 1, COIN_UP.length - 1) : 0; coinT = t; return COIN_UP[coinN]; }
const ST = {
  levelup: { duck: [0.45, 1.3], f(t, k) { [0, 4, 7].forEach((s, i) => N1('brass', t + i * 0.09, k + s, 0.09, 1)); N1('brass', t + 0.27, k + 12, 0.7, 1.1); pad('pad', t + 0.27, [k, k + 4, k + 7].map(mtof), 0.8, 1, M.sting); [24, 28, 31, 36].forEach((s, i) => N1('bell', t + 0.3 + i * 0.07, k + s, 0.3, 0.5)); DR.c(t + 0.27, 0.7, M.sting); } },
  quest: { duck: [0.55, 1.0], f(t, k) { [5, 9, 12].forEach((s) => N1('harp', t, k + s, 0.4, 0.7)); N1('flute', t, k + 7, 0.12, 1); N1('flute', t + 0.14, k + 12, 0.1, 1); N1('flute', t + 0.27, k + 12, 0.1, 1); N1('flute', t + 0.4, k + 16, 0.6, 1.1); [0, 4, 7, 12].forEach((s, i) => N1('harp', t + 0.4 + i * 0.02, k + s, 0.6, 0.7)); N1('mbox', t + 0.62, k + 28, 0.3, 0.5); } },
  shard: { duck: [0.45, 1.8], f(t, k) { [0, 2, 4, 7].forEach((s, i) => N1('glass', t + i * 0.12, k + 12 + s, 0.4, 0.9)); N1('glass', t + 0.48, k + 24, 1.2, 1); N1('bell', t + 0.48, k + 12, 1, 0.6); pad('pad', t + 0.3, [k, k + 7, k + 12, k + 16].map(mtof), 1.3, 1, M.sting); FX.sparkle(t + 0.7, M.sting, k + 24, 0.8); } },
  element: { duck: [0.4, 1.9], f(t, k) { FX.riser(t, M.sting, 0.5, 1); pad('pad', t + 0.5, [k - 12, k - 5, k].map(mtof), 1.1, 1.3, M.sting); N1('horn', t + 0.5, k, 1.1, 1); [12, 18, 19, 23, 26].forEach((s, i) => N1('bell', t + 0.5 + i * 0.08, k + s, 0.5, 0.6)); DR.tk(t + 0.5, 0.8, M.sting); DR.c(t + 0.5, 0.6, M.sting); } },
  chest: { duck: [0.75, 0.5], f(t, k) { [7, 9, 11, 12].forEach((s, i) => N1('mbox', t + i * 0.075, k + 12 + s, 0.2, 0.9)); [0, 4, 7].forEach((s) => N1('harp', t + 0.3, k + s, 0.4, 0.5)); FX.sparkle(t + 0.32, M.sting, k + 24, 0.6); } },
  death: { duck: [0.3, 2.3], f(t, k) { [7, 5, 3].forEach((s, i) => N1('reed', t + i * 0.3, k + s, 0.28, 0.9)); N1('reed', t + 0.9, k, 1.2, 0.9); [7, 5, 3].forEach((s, i) => N1('cello', t + i * 0.3, k + s - 12, 0.28, 0.8)); N1('cello', t + 0.9, k - 12, 1.3, 0.9); pad('warm', t + 0.9, [k - 12, k - 9, k - 5].map(mtof), 1.4, 1, M.sting); DR.ti(t + 0.9, 0.9, M.sting, mtof(k - 24)); FX.whoosh(t + 0.9, M.sting, 1.4, 0.4); } },
  boss_appear: { duck: [0.25, 2.2], f(t, k) { FX.hit(t, M.sting, k - 24, 1); N1('brass', t + 0.1, k - 12, 0.55, 1); N1('brass', t + 0.7, k - 6, 0.7, 1.1); N1('sbass', t + 0.1, k - 24, 0.55, 0.8); N1('sbass', t + 0.7, k - 18, 0.7, 0.9); for (let i = 0; i < 8; i++) DR.ti(t + 0.7 + i * 0.085, 0.3 + i * 0.09, M.sting, mtof(k - 18)); FX.rev(t + 0.6, M.sting, 0.8, 1); FX.hit(t + 1.4, M.sting, k - 23, 1.1); pad('choir', t + 1.4, [k - 11, k - 8, k - 4].map(mtof), 0.9, 1, M.sting); } },
  night: { duck: [0.7, 1.2], f(t, k) { [12, 7, 3, 0].forEach((s, i) => N1('glass', t + i * 0.22, k + 12 + s, 0.6, 0.7)); pad('warm', t + 0.3, [k - 12, k - 5, k + 3].map(mtof), 1.2, 0.8, M.sting); FX.owl(t + 0.95, M.sting, 1); FX.cricket(t + 0.5, M.sting, 1.5); } },
  dawn: { duck: [0.7, 1.2], f(t, k) { [0, 4, 7, 12, 16].forEach((s, i) => N1('harp', t + i * 0.11, k + s, 0.5, 0.8)); N1('flute', t + 0.33, k + 12, 0.2, 0.8); N1('flute', t + 0.55, k + 16, 0.2, 0.8); N1('flute', t + 0.77, k + 19, 0.6, 0.9); FX.birds(t + 0.9, M.sting, 1); FX.birds(t + 1.5, M.sting, 0.6); } },
  combo: { f(t, k) { fm(t, mtof(k + 19), 0.16, M.sting, 4, 0.6, 0.06); fm(t + 0.09, mtof(k + 24), 0.2, M.sting, 4, 0.6, 0.09); } }, // tiny two-note ta-da, no ducking
  harmony: { duck: [0.3, 2.6], f(t, k) { N1('sbass', t, k - 12, 0.9, 1); N1('brass', t + 0.18, k - 5, 0.7, 1); N1('glass', t + 0.36, k + 16, 0.8, 1); N1('flute', t + 0.54, k + 23, 0.5, 1); FX.rev(t + 0.2, M.sting, 0.55, 1); FX.hit(t + 0.76, M.sting, k - 24, 0.9); pad('choir', t + 0.76, [k, k + 4, k + 7, k + 11].map(mtof), 1.7, 1.2, M.sting); pad('pad', t + 0.76, [k - 12, k - 5, k + 2].map(mtof), 1.7, 1, M.sting); FX.sparkle(t + 0.8, M.sting, k + 24, 1); FX.sparkle(t + 1.15, M.sting, k + 28, 0.8); [12, 16, 19, 23, 26].forEach((s, i) => N1('bell', t + 0.9 + i * 0.1, k + 12 + s, 0.6, 0.45)); } },
  // ---- pickups & companions. coin / item / rare never duck the music and may retrigger quickly (gap = min seconds between plays)
  coin: { gap: 0.045, f(t, k) { const s = coinStep(t); fm(t, mtof(k + 24 + s), 0.06, M.sting, 2, 0.3, 0.035); fm(t + 0.045, mtof(k + 31 + s), 0.08, M.sting, 2, 0.3, 0.09); } }, // tiny two-ping ding; a quick streak climbs the scale
  item: { gap: 0.06, f(t, k) { tone(t, 320, 880, 0.07, 0.11, 0.05, M.sting); nz(t, 0.05, 0.05, M.sting, 'bandpass', 2400, 1.2, 0.02); fm(t + 0.05, mtof(k + 19), 0.07, M.sting, 4, 0.5, 0.12); } },
  rare: { duck: [0.8, 0.6], gap: 0.15, f(t, k) { [0, 4, 7, 11, 14].forEach((s, i) => N1('glass', t + i * 0.05, k + 12 + s, 0.35, 0.6)); FX.sparkle(t + 0.2, M.sting, k + 24, 0.9); N1('bell', t + 0.25, k + 24, 0.6, 0.45); nz(t, 0.06, 0.25, M.sting, 'highpass', 7000, 0.7, 0.08); } },
  hatch: { duck: [0.45, 2.6], f(t, k) {
    [0, 0.32, 0.52, 0.62].forEach((d, i) => { nz(t + d, 0.22 + i * 0.05, 0.025, M.sting, 'bandpass', 1800 + i * 300, 2.5); tone(t + d, 900 + i * 120, 600, 0.02, 0.06, 0.02, M.sting, 'triangle'); }); // shell cracks
    FX.riser(t + 0.3, M.sting, 0.5, 0.7); nz(t + 0.82, 0.25, 0.06, M.sting, 'lowpass', 2200); tone(t + 0.82, 260, 1100, 0.09, 0.2, 0.08, M.sting); // pop!
    [0, 4, 7, 9, 12, 16, 18, 19].forEach((s, i) => N1('mbox', t + 0.86 + i * 0.07, k + 12 + s, 0.3, 0.75)); // lydian-tinted music box run
    [0, 4, 7, 12].forEach((s, i) => N1('harp', t + 0.86 + i * 0.03, k + s, 1, 0.6)); pad('pad', t + 0.9, [k, k + 4, k + 7, k + 11].map(mtof), 1.3, 0.9, M.sting);
    FX.sparkle(t + 1.4, M.sting, k + 24, 0.8); N1('glass', t + 1.5, k + 16, 0.9, 0.8); N1('glass', t + 1.5, k + 24, 0.9, 0.6); N1('bell', t + 1.75, k + 31, 0.8, 0.35);
  } },
  petlvl: { duck: [0.7, 0.9], f(t, k) { tone(t, 1900, 2900, 0.05, 0.07, 0.03, M.sting); tone(t + 0.09, 2100, 3300, 0.05, 0.07, 0.03, M.sting); [7, 12, 16, 19].forEach((s, i) => N1('mbox', t + 0.2 + i * 0.075, k + 12 + s, 0.2, 0.8)); N1('bell', t + 0.5, k + 24, 0.5, 0.45); [0, 4, 7].forEach((s) => N1('pizz', t + 0.5, k + s, 0.2, 0.6)); } }, // chirp-chirp + bright arpeggio
  royal: { duck: [0.35, 2.1], f(t, k) {
    [0, 0.12, 0.24].forEach((d) => { N1('brass', t + d, k - 5, 0.09, 0.9); DR.s(t + d, 0.35, M.sting); }); // triplet pick-up
    N1('brass', t + 0.36, k, 0.34, 1); N1('horn', t + 0.36, k - 5, 0.34, 0.7); N1('brass', t + 0.74, k + 4, 0.18, 1); N1('horn', t + 0.74, k, 0.18, 0.7);
    N1('brass', t + 0.96, k + 7, 0.95, 1.1); N1('horn', t + 0.96, k + 4, 0.95, 0.8); N1('fiddle', t + 0.96, k + 12, 0.95, 0.6);
    pad('pad', t + 0.96, [k - 12, k - 5, k, k + 4].map(mtof), 1.0, 1, M.sting); [0, 4, 7, 12, 16, 19].forEach((s, i) => N1('harp', t + 0.96 + i * 0.04, k + s, 0.7, 0.6));
    DR.ti(t + 0.36, 0.7, M.sting, mtof(k - 24)); DR.ti(t + 0.96, 0.9, M.sting, mtof(k - 24)); DR.c(t + 0.96, 0.6, M.sting);
  } },
};

// ------------------------------------------------------------------ public API
export const Music = {
  onSection: null,
  init(audioCtx) {
    try {
      if (!audioCtx || ctx === audioCtx) return;
      stopTimer(); decks = []; cur = null; ctx = audioCtx; live = 0; build();
      if (on && want) { const w = want; want = null; if (w.cs) this.playCutscene(w.id, w.sec); else this.play(w.id, w.opts); }
    } catch (e) { ctx = null; M = null; }
  },
  setEnabled(b) {
    try {
      b = !!b; if (b === on) return; on = b; if (!ctx) return;
      const t = ctx.currentTime;
      if (!on) { stopTimer(); M.vol.gain.cancelScheduledValues(t); M.vol.gain.setTargetAtTime(0, t, 0.03); for (const d of decks) fadeBus(d.bus, t, 0.12); decks = []; cur = null; }
      else { M.vol.gain.cancelScheduledValues(t); M.vol.gain.setTargetAtTime(vol, t, 0.05); const w = want; want = null; if (w) { if (w.cs) this.playCutscene(w.id, w.sec); else this.play(w.id, w.opts); } }
    } catch (e) { /* ignore */ }
  },
  setVolume(v) { try { vol = clamp(+v || 0, 0, 1); if (ctx && on) M.vol.gain.setTargetAtTime(vol, ctx.currentTime, 0.05); } catch (e) { /* ignore */ } },
  play(id, opts) {
    try {
      opts = opts || {};
      const pl = Object.prototype.hasOwnProperty.call(PL, id) ? id : null;
      if (!T[id] && !pl) { if (/^zone\d+$/.test(id)) id = 'zone0'; else if (/^boss\d+$/.test(id)) id = 'boss1'; else return; }
      if (opts.night != null) night = !!opts.night;
      if (want && !want.cs && want.id === id && !opts.restart) { if (opts.intensity !== undefined) this.setIntensity(opts.intensity); if (ctx && on) applyNight(); return; }
      inten = opts.intensity == null ? null : clamp(+opts.intensity || 0, 0, 1); // intensity never leaks from one track to the next
      want = { id, cs: false, opts }; if (!ctx || !on) return;
      const fade = opts.fade == null ? 1.2 : Math.max(0.02, +opts.fade);
      if (pl) { const tid = plPick(pl, cur && cur.pl === pl ? cur.id : null); begin(T[tid], tid, fade, 0, pl); } else begin(T[id], id, fade, 0);
    } catch (e) { /* ignore */ }
  },
  stop(fade) {
    try {
      want = null; if (!ctx) return; const t = ctx.currentTime; fade = fade == null ? 0.8 : Math.max(0.02, +fade);
      for (const d of decks) if (d.die == null) { d.die = t + fade + 0.05; fadeBus(d.bus, t, fade); }
      cur = null;
    } catch (e) { /* ignore */ }
  },
  playCutscene(id, section) { // section (optional) = slide to start on
    try {
      if (!CS[id]) return; const sec = clamp(section | 0, 0, CS[id].s.length - 1); want = { id, cs: true, sec }; inten = null; if (!ctx || !on) return;
      begin(CS[id], id, 0.6, sec);
    } catch (e) { /* ignore */ }
  },
  cue(section) {
    try {
      if (!want || !want.cs) return; const n = CS[want.id].s.length, i = clamp(section | 0, 0, n - 1); want.sec = i;
      const d = cur; if (!ctx || !on || !d || !d.cs) return; const now = ctx.currentTime;
      if (d.pos === i || (d.pos >= n && i === n - 1)) return; // already there (the closing vamp counts as the last section)
      if (i === d.pos + 1 && d.t0 <= now) { const rem = d.t0 + d.sec._total * d.sec._sd - now; if (rem < Math.max(0.7, d.sec._sd * d.sec._spb * 1.25)) return; } // arriving by itself within a beat
      jump(d, i, 'beat');
    } catch (e) { /* ignore */ }
  },
  sectionSeconds(id) {
    try { const def = CS[id]; if (!def) return []; return def.s.map((s) => s.bars * (s.bar || def.bar || 16) * 60 / (s.bpm || def.bpm) / (s.spb || def.spb || 4)); } catch (e) { return []; }
  },
  stinger(name) {
    try {
      const s = ST[name]; if (!s || !ctx || !on) return; const t = ctx.currentTime;
      if (lastSting[name] != null && t - lastSting[name] < (s.gap != null ? s.gap : name === 'combo' ? 0.1 : 0.25) && t >= lastSting[name]) return; lastSting[name] = t;
      if (live > MAXV * 1.5) return;
      const key = cur ? cur.sec._key : 60;
      if (s.duck) duck(s.duck[0], s.duck[1]);
      s.f(t + 0.02, 60 + ((key % 12) + 12) % 12);
    } catch (e) { /* ignore */ }
  },
  setNight(b) { try { night = !!b; if (ctx && on) applyNight(); } catch (e) { /* ignore */ } },
  setIntensity(v) {
    try {
      inten = v == null ? null : clamp(+v || 0, 0, 1);
      const d = cur; if (!ctx || !on || !d || d.cs || inten == null || d.sec.ph == null) return;
      const ph = phaseOf(inten); if (d.sec.ph === ph) return;
      const pos = d.seq.findIndex((s) => s.ph === ph); if (pos >= 0) jump(d, pos, 'bar');
    } catch (e) { /* ignore */ }
  },
  has(id) { return typeof id === 'string' && (Object.prototype.hasOwnProperty.call(T, id) || Object.prototype.hasOwnProperty.call(PL, id)); }, // looping track or playlist exists (play(id) would not fall back)
  get current() { return want ? want.id : null; },
  get track() { return cur ? cur.id : null; }, // the real track sounding (differs from current while a playlist such as 'xmas' plays)
  playlist(name) { return Object.prototype.hasOwnProperty.call(PL, name) ? (night ? PL[name].night : PL[name].day).slice() : null; }, // rotation order (day / night)
  skip(fade) { // playlist only: fade the current track and move on to the next one
    try {
      const d = cur; if (!ctx || !on || !d || !d.pl || d.hold) return; const now = ctx.currentTime; fade = fade == null ? 1.2 : Math.max(0.05, +fade);
      d.hold = 2; fadeBus(d.bus, now, fade); plAdvance(d, now + Math.min(0.6, fade * 0.5)); tick();
    } catch (e) { /* ignore */ }
  },
  get section() { try { const d = cur; if (!d || !d.cs) return want && want.cs ? want.sec : -1; return ctx.currentTime < d.t0 ? d.prev : Math.min(d.pos, d.n - 1); } catch (e) { return -1; } },
  // --- recorded instruments. loadSamples(baseUrl = 'assets/music/', onProgress(samples)) -> Promise<samples>, never rejects; may be
  // called before init (decoding needs no AudioContext); a second call returns the same promise. Voices switch from synth to
  // recording one bank at a time as they arrive; a bank that fails keeps its synth voice. setSampled(false) = synth only.
  loadSamples(baseUrl, onProgress) { return loadSamples(baseUrl, onProgress); },
  get samples() { return SL; }, // { ready, done, loaded, failed, total (banks), bytes / totalBytes (downloaded / expected), seconds, error }
  setSampled(b) { sampOn = !!b; },
  get sampled() { return sampOn; },
  // --- test hooks (not part of the game contract)
  _manual: false, _tap: null,
  _tick: tick,
  _stats: () => ({ live, made, decks: decks.length, timer: !!timer }),
  _data: { T, CS, SC, ST, TRIM, compile, note, pad, DR, FX, INS, SYN, SB, SV, smp, spad, nodes: () => M },
};
