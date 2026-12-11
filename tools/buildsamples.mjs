#!/usr/bin/env node
// Builds the recorded-instrument sample banks used by js/music.js (assets/music/*.mp3 + assets/music/manifest.json).
//
// Source: the FluidR3_GM soundfont (Frank Wen, CC BY 3.0) rendered one mp3 per note by gleitz/midi-js-soundfonts
// (https://github.com/gleitz/midi-js-soundfonts). See docs/CREDITS.md.
//
// For every voice of the music engine (INS / pads / timpani) only the MIDI range the soundtrack really uses is sampled,
// one note every few semitones (the engine resamples in between with playbackRate). Each note is
//   decoded (ffmpeg -> mono float PCM), its onset found, normalised to a common level, trimmed + faded (struck and
//   plucked voices) or given a crossfaded loop (sustained voices: strings, winds, brass, choir, accordion),
// and all notes of one voice are laid end to end in fixed slots (a little silence first) and encoded as ONE mp3 per voice.
// The manifest records per note: MIDI number, onset offset, kept length and loop points. A single-sample click at the very
// start of each file lets the loader measure the codec delay exactly (falls back to the notes' onsets), see js/music.js.
//
//   node tools/buildsamples.mjs            (needs curl + ffmpeg with libmp3lame; downloads are cached in $TMPDIR/aod-fluidr3)
//   node tools/buildsamples.mjs harp flute (rebuild only these banks; the manifest keeps the others)
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'music');
const CACHE = process.env.AOD_SAMPLE_CACHE || join(tmpdir(), 'aod-fluidr3');
const SRC = 'https://gleitz.github.io/midi-js-soundfonts/FluidR3_GM/';
const SRC2 = 'https://raw.githubusercontent.com/gleitz/midi-js-soundfonts/gh-pages/FluidR3_GM/';
const KBPS = 56; // mono mp3 bit rate (iOS Safari decodes mp3 everywhere; 56 kbit/s mono keeps these timbres clean at ~1.9 MB in all)
const LEAD = 0.06; // silence before each note inside its slot (s)
const SYNC = 0.04, HEAD = 0.1; // sync click position and where the first slot starts (s)
const THR = 0.02; // onset threshold (normalised samples), the same value the runtime uses
const PEAK = 0.89, LEVEL = 0.12; // note level: RMS of the note body ~ -18 dBFS, peaks never above 0.89

// voice: [GM instrument, lowest MIDI, highest MIDI, step (semitones), kind 'p' (struck / plucked) or 's' (sustained),
//         p: kept length (s)  |  s: [loop start, loop end, crossfade] (s after the onset), sample rate]
// Ranges come from the soundtrack data (tools: all tracks + cutscenes + stingers compiled, 1st..99th percentile padded).
const BANKS = {
  harp: ['orchestral_harp', 46, 96, 5, 'p', 1.5, 32000],
  pluck: ['acoustic_guitar_nylon', 50, 85, 5, 'p', 1.2, 32000],
  bass: ['acoustic_bass', 34, 63, 5, 'p', 1.7, 22050],
  pad: ['string_ensemble_1', 45, 87, 5, 's', [0.45, 1.15, 0.2], 32000],
  flute: ['flute', 53, 93, 5, 's', [0.3, 0.9, 0.15], 32000],
  mand: ['acoustic_guitar_steel', 55, 86, 5, 'p', 1.1, 32000],
  pizz: ['pizzicato_strings', 38, 89, 6, 'p', 0.6, 32000],
  fiddle: ['violin', 55, 95, 5, 's', [0.35, 0.95, 0.15], 32000],
  brass: ['brass_section', 43, 84, 5, 's', [0.3, 0.85, 0.15], 32000],
  horn: ['french_horn', 43, 79, 5, 's', [0.35, 0.95, 0.15], 32000],
  choir: ['choir_aahs', 45, 83, 5, 's', [0.45, 1.15, 0.2], 32000],
  warm: ['string_ensemble_2', 45, 72, 5, 's', [0.55, 1.25, 0.2], 22050],
  sbass: ['electric_bass_pick', 36, 69, 6, 'p', 1.0, 22050],
  glass: ['vibraphone', 63, 100, 6, 'p', 1.5, 32000],
  bell: ['tubular_bells', 49, 102, 6, 'p', 1.8, 32000],
  mbox: ['music_box', 53, 102, 6, 'p', 1.3, 32000],
  marimba: ['marimba', 46, 84, 5, 'p', 0.8, 32000],
  clar: ['clarinet', 52, 84, 5, 's', [0.3, 0.9, 0.15], 32000],
  reed: ['oboe', 53, 81, 5, 's', [0.3, 0.9, 0.15], 32000],
  cello: ['cello', 43, 67, 5, 's', [0.35, 0.95, 0.15], 22050],
  lead: ['trumpet', 55, 88, 5, 's', [0.3, 0.85, 0.15], 32000],
  oud: ['sitar', 50, 81, 5, 'p', 1.1, 32000],
  tuba: ['tuba', 36, 57, 5, 's', [0.3, 0.8, 0.12], 22050],
  whistle: ['recorder', 62, 88, 5, 's', [0.3, 0.85, 0.15], 32000],
  accord: ['accordion', 53, 81, 5, 's', [0.3, 0.9, 0.15], 32000],
  piano: ['acoustic_grand_piano', 48, 79, 5, 'p', 1.8, 32000],
  glock: ['glockenspiel', 62, 98, 6, 'p', 1.2, 32000],
  cel: ['celesta', 69, 89, 5, 'p', 1.3, 32000],
  trem: ['tremolo_strings', 55, 84, 5, 's', [0.4, 1.1, 0.2], 32000],
  timp: ['timpani', 40, 53, 4, 'p', 1.4, 22050],
};

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const noteName = (n) => NAMES[n % 12] + (Math.floor(n / 12) - 1);
const mtof = (n) => 440 * Math.pow(2, (n - 69) / 12);
// sample points: every `step` semitones so that no note of [lo, hi] is more than step/2 away from one
function points(lo, hi, step) {
  const h = Math.floor(step / 2), out = [];
  for (let n = lo + h; ; n += step) { out.push(n); if (n + (step - h) > hi) break; }
  return out;
}

function fetchNote(gm, n) {
  const dir = join(CACHE, gm); mkdirSync(dir, { recursive: true });
  const file = join(dir, noteName(n) + '.mp3');
  if (existsSync(file) && statSync(file).size > 1000) return file;
  for (const base of [SRC, SRC2]) {
    try { execFileSync('curl', ['-sSfL', '--retry', '3', '-o', file, base + gm + '-mp3/' + noteName(n) + '.mp3'], { stdio: ['ignore', 'ignore', 'inherit'] }); return file; } catch (e) { /* try the mirror */ }
  }
  throw new Error('download failed: ' + gm + ' ' + noteName(n));
}
function decode(file, sr) {
  const b = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(sr), '-f', 'f32le', '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
}
const rms = (x, a, b) => { let e = 0; a = Math.max(0, a | 0); b = Math.min(x.length, b | 0); for (let i = a; i < b; i++) e += x[i] * x[i]; return Math.sqrt(e / Math.max(1, b - a)); };
const firstAbove = (x, thr, from) => { for (let i = from || 0; i < x.length; i++) if (Math.abs(x[i]) > thr) return i; return -1; };

// tuning of a recorded note in cents (some soundfont samples are noticeably off, e.g. the choir ~ -20 c): Hann-windowed
// DFT magnitude scanned around harmonics 1-3 of the source; trusted only when all agree within 6 c (vibrato, inharmonic
// bells / drums and short notes give 0 = no correction)
function tuneCents(x, sr, f, a, n) {
  n = Math.min(n, x.length - a); if (n < sr * 0.15) return 0;
  const step = Math.max(1, Math.floor(n / 32000)); // decimate the sum for speed (frequencies stay far below sr / step / 2 for these notes)
  const scan = (h) => {
    let best = 0, bc = 0; const mag = (fr) => { let re = 0, im = 0; for (let i = 0; i < n; i += step) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n), v = x[a + i] * w, ph = 2 * Math.PI * fr * i / sr; re += v * Math.cos(ph); im += v * Math.sin(ph); } return Math.hypot(re, im); };
    for (let c = -60; c <= 60; c += 2) { const m = mag(f * h * Math.pow(2, c / 1200)); if (m > best) { best = m; bc = c; } }
    for (let c = bc - 2; c <= bc + 2; c += 0.5) { const m = mag(f * h * Math.pow(2, c / 1200)); if (m > best) { best = m; bc = c; } }
    return bc;
  };
  if (f * 3 * step > sr * 0.4) return 0;
  const c = [scan(1), scan(2), scan(3)];
  return Math.max(...c) - Math.min(...c) <= 6 && Math.abs(c[0]) < 56 ? Math.round((c[0] + c[1] + c[2]) / 3) : 0;
}

// one note -> { data (starts PRE s before the onset), on (onset offset s), len (s), loop [start, end] (samples) }
const PRE = 0.004;
function prepNote(raw, sr, kind, spec, f) {
  let pk = 0; for (const v of raw) pk = Math.max(pk, Math.abs(v));
  if (pk < 1e-4) throw new Error('silent sample');
  const on0 = firstAbove(raw, pk * 0.02), start = Math.max(0, on0 - Math.round(PRE * sr));
  let x = raw.subarray(start);
  // level: RMS of the body (struck: first 0.25 s; sustained: the loop region)
  const body = kind === 'p' ? rms(x, 0, 0.25 * sr) : rms(x, spec[0] * sr, spec[1] * sr);
  let g = LEVEL / body; if (pk * g > PEAK) g = PEAK / pk;
  let loop = null, len, match = null;
  if (kind === 'p') {
    len = Math.min(Math.round(spec * sr), x.length);
    // shorten when the tail has died away (< -54 dB of the peak for good)
    const floor = pk * 0.002; let last = len - 1; while (last > sr * 0.15 && Math.abs(x[last]) < floor) last--;
    len = Math.min(len, last + Math.round(0.02 * sr));
    const y = new Float32Array(len), fade = Math.min(Math.round(len * 0.35), Math.round(0.25 * sr));
    for (let i = 0; i < len; i++) { const w = i < len - fade ? 1 : 0.5 + 0.5 * Math.cos(Math.PI * (i - (len - fade)) / fade); y[i] = x[i] * g * w; }
    x = y;
  } else {
    const [s0, e0, xf] = spec, P = sr / f, X = Math.round(xf * sr);
    let S = Math.round(s0 * sr), E = Math.round(e0 * sr);
    if (E + Math.round(0.06 * sr) > x.length) throw new Error('sample too short for its loop');
    // choose the loop length (around the wanted one, whole pitch periods) whose ends match best
    const W = Math.max(64, Math.round(P * 2)), L0 = E - S; let best = -2, bestL = L0;
    const span = Math.max(Math.round(P * 3), Math.round(0.02 * sr));
    for (let L = L0 - span; L <= L0 + span; L++) {
      let ab = 0, aa = 0, bb = 0;
      for (let i = -W; i < W; i++) { const a = x[E + i], b = x[E - L + i]; ab += a * b; aa += a * a; bb += b * b; }
      const c = ab / Math.sqrt(aa * bb + 1e-12); if (c > best) { best = c; bestL = L; }
    }
    S = E - bestL;
    // crossfade the end of the loop into what precedes its start (equal power), then a post-roll copied from the start
    const post = Math.round(0.05 * sr), y = new Float32Array(E + post);
    for (let i = 0; i < E; i++) y[i] = x[i];
    for (let i = 0; i < X; i++) { const k = E - X + i, w = Math.sin(0.5 * Math.PI * i / X), u = Math.cos(0.5 * Math.PI * i / X); y[k] = x[k] * u + x[S - X + i] * w; }
    for (let i = 0; i < post; i++) y[E + i] = x[S + i] * (i < post - 64 ? 1 : (post - i) / 64);
    for (let i = 0; i < y.length; i++) y[i] *= g;
    x = y; len = y.length; loop = [S, E]; match = best;
  }
  const on = firstAbove(x, THR);
  if (on < 0) throw new Error('note below the onset threshold');
  const tune = kind === 's' ? tuneCents(raw, sr, f, on0 + Math.round(0.2 * sr), Math.round(2 * sr)) : tuneCents(raw, sr, f, on0 + Math.round(0.03 * sr), Math.round(1 * sr));
  return { data: x, on: on / sr, len: len / sr, loop, c: match, tune };
}

function buildBank(id) {
  const [gm, lo, hi, step, kind, spec, sr] = BANKS[id];
  const ns = points(lo, hi, step), notes = [];
  for (const n of ns) {
    let p; try { p = prepNote(decode(fetchNote(gm, n), sr), sr, kind, spec, mtof(n)); } catch (e) { throw new Error(id + ' ' + gm + ' ' + noteName(n) + ': ' + e.message); }
    notes.push({ n, ...p });
  }
  const slot = Math.ceil((LEAD + Math.max(...notes.map((q) => q.len)) + 0.03) * 100) / 100, slotN = Math.round(slot * sr), leadN = Math.round(LEAD * sr);
  // a sync click first: its peak tells the loader exactly how far the codec moved everything (loop points need sample accuracy)
  const headN = Math.round(HEAD * sr), pcm = new Float32Array(headN + slotN * notes.length + Math.round(0.1 * sr));
  pcm[Math.round(SYNC * sr)] = 0.8;
  notes.forEach((q, k) => pcm.set(q.data, headN + k * slotN + leadN));
  const file = id + '.mp3', path = join(OUT, file);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(sr), '-ac', '1', '-i', '-', '-c:a', 'libmp3lame', '-b:a', KBPS + 'k', '-ar', String(sr), '-ac', '1', '-map_metadata', '-1', '-write_xing', '0', '-id3v2_version', '0', path],
    { input: Buffer.from(pcm.buffer) });
  const buf = readFileSync(path), r4 = (v) => Math.round(v * 10000) / 10000;
  const entry = {
    file, v: createHash('sha1').update(buf).digest('hex').slice(0, 8), bytes: buf.length, gm, sr, sync: SYNC, head: HEAD, slot, lead: LEAD, kind,
    n: notes.map((q) => q.n), tune: notes.map((q) => q.tune), on: notes.map((q) => r4(q.on)), len: notes.map((q) => r4(q.len)),
  };
  if (kind === 's') entry.loop = notes.map((q) => q.loop); // in samples at sr (exact)
  const worst = kind === 's' ? Math.min(...notes.map((q) => q.c)) : null;
  console.log(id.padEnd(8), gm.padEnd(22), String(notes.length).padStart(2), 'notes', ns.map(noteName).join(' ').padEnd(48), (buf.length / 1024).toFixed(1).padStart(6), 'KB', 'tune', notes.map((q) => q.tune).join(' '), worst != null ? 'loop match ' + worst.toFixed(3) : '');
  return entry;
}

mkdirSync(OUT, { recursive: true });
const only = process.argv.slice(2);
const mf = join(OUT, 'manifest.json');
const old = only.length && existsSync(mf) ? JSON.parse(readFileSync(mf, 'utf8')) : null;
const banks = {};
for (const id of Object.keys(BANKS)) banks[id] = !only.length || only.includes(id) ? buildBank(id) : old && old.banks[id];
const total = Object.values(banks).reduce((s, b) => s + (b ? b.bytes : 0), 0);
writeFileSync(mf, JSON.stringify({
  format: 1, thr: THR,
  credit: 'Instrument samples: FluidR3_GM soundfont by Frank Wen, rendered by gleitz/midi-js-soundfonts (https://github.com/gleitz/midi-js-soundfonts), licensed CC BY 3.0 (https://creativecommons.org/licenses/by/3.0/). Trimmed, looped, levelled and re-encoded for this game.',
  bytes: total, banks,
}, null, 1) + '\n');
console.log('total', (total / 1024).toFixed(0), 'KB in', Object.keys(banks).length, 'banks');
