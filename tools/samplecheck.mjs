#!/usr/bin/env node
// Headless check of the recorded-instrument layer of js/music.js (banks from tools/buildsamples.mjs):
//  1. loads assets/music/ in Chromium through tools/samplertest.html (download size, decode time, failures)
//  2. per voice: K-weighted loudness of the same notes, synth vs recorded -> suggested SV level factors (--calib)
//  3. renders tracks offline with and without samples: RMS / peak / NaN / clipping / voice count, WAVs to $AUDIO_OUT
// Needs a server for this folder:  php -S 127.0.0.1:8174 -t .   then   node tools/samplecheck.mjs [--calib] [--wav]
// (AOD_URL overrides the page URL.)
import { writeFileSync, mkdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8174/tools/samplertest.html';
const OUT = process.env.AUDIO_OUT || join(tmpdir(), 'aod-audio');
const CALIB = process.argv.includes('--calib'), WAV = process.argv.includes('--wav');
const { Music } = await import('../js/music.js');

// the notes each voice really plays (all tracks + cutscenes), for the calibration
const { T, CS, compile, SV } = Music._data, R = {};
for (const defs of [T, CS]) for (const id in defs) { const def = defs[id]; for (const s of def.s.concat(def.after ? [def.after] : [])) { const sec = compile(def, s); for (const evs of sec._ev) if (evs) for (const e of evs) { if (e.k === 2 || e.k === 3) continue; const r = R[e.i] || (R[e.i] = { ns: [], d: 0 }); for (const n of e.k ? e.ns : [e.n]) { r.ns.push(n); r.d += e.len * sec._sd; } } } }
const pick = (ns) => { ns = ns.slice().sort((a, b) => a - b); return [0.05, 0.2, 0.35, 0.5, 0.65, 0.8, 0.95].map((q) => ns[Math.floor(q * (ns.length - 1))]); };

let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const page = await browser.newPage(), errors = [];
page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(URL); await page.waitForFunction(() => window.SAMP_READY);

const ld = await page.evaluate(() => SAMP.load());
const s = ld.samples;
const MF = JSON.parse(readFileSync(new globalThis.URL('../assets/music/manifest.json', import.meta.url), 'utf8')), MEM = Object.values(MF.banks).reduce((m, b) => m + b.len.reduce((a, c) => a + c, 0) * b.sr * 4, 0);
ok(s.ready && !s.failed, `samples: ${s.loaded}/${s.total} banks, ${(s.bytes / 1024).toFixed(0)} KB downloaded, ${s.seconds.toFixed(1)} s of audio (${(MEM / 1048576).toFixed(1)} MB as decoded PCM), ${ld.ms} ms load+decode${s.error ? ' error ' + s.error : ''}`);

if (CALIB) {
  console.log('voice     synth dB  sample dB  ratio  -> g');
  const sug = {};
  for (const i of Object.keys(SV)) {
    if (i === 'timp') { const a = await page.evaluate(() => SAMP.drum(false)), b = await page.evaluate(() => SAMP.drum(true)); sug[i] = SV[i].g * a.rms / b.rms; console.log(i.padEnd(8), a.db.toFixed(1).padStart(8), b.db.toFixed(1).padStart(9), (a.rms / b.rms).toFixed(2).padStart(6), sug[i].toFixed(3)); continue; }
    if (['pad', 'warm', 'choir', 'trem'].includes(i)) {
      let ea = 0, eb = 0; for (const root of [50, 55, 60]) { const a = await page.evaluate(([k, r]) => SAMP.chord(k, r, 2, false), [i, root]), b = await page.evaluate(([k, r]) => SAMP.chord(k, r, 2, true), [i, root]); ea += a.rms * a.rms; eb += b.rms * b.rms; }
      sug[i] = SV[i].g * Math.sqrt(ea / eb); console.log(i.padEnd(8), (10 * Math.log10(ea / 3)).toFixed(1).padStart(8), (10 * Math.log10(eb / 3)).toFixed(1).padStart(9), Math.sqrt(ea / eb).toFixed(2).padStart(6), sug[i].toFixed(3)); continue;
    }
    const r = R[i]; if (!r) { console.log(i, 'unused'); continue; }
    const notes = pick(r.ns), dur = Math.min(1.5, Math.max(0.15, r.d / r.ns.length));
    const a = await page.evaluate(([v, ns, d]) => SAMP.voice(v, ns, d, false), [i, notes, dur]);
    const b = await page.evaluate(([v, ns, d]) => SAMP.voice(v, ns, d, true), [i, notes, dur]);
    sug[i] = SV[i].g * a.rms / b.rms;
    console.log(i.padEnd(8), a.db.toFixed(1).padStart(8), b.db.toFixed(1).padStart(9), (a.rms / b.rms).toFixed(2).padStart(6), sug[i].toFixed(3), b.nan ? 'NaN!' : '');
  }
  console.log('suggested:', Object.entries(sug).map(([k, v]) => `${k} ${v.toFixed(2)}`).join(', '));
}

const TRACKS = [['town', {}], ['city', {}], ['zone0', {}], ['zone0', { night: true }], ['boss8', { intensity: 1 }], ['titan', { intensity: 0.5 }], ['boss5', {}], ['xmas1', {}], ['xmas5', {}], ['title', {}], ['abyss', {}]];
if (WAV) mkdirSync(OUT, { recursive: true });
console.log('track               synth dB / peak    samples dB / peak   diff   live max (synth / samples)');
for (const [id, o] of TRACKS) {
  const secs = 14, name = id + (o.night ? '_night' : '');
  const a = await page.evaluate(([i, s, op]) => SAMP.track(i, s, false, op), [id, secs, { ...o, wav: WAV }]);
  const b = await page.evaluate(([i, s, op]) => SAMP.track(i, s, true, op), [id, secs, { ...o, wav: WAV }]);
  if (WAV) { writeFileSync(join(OUT, name + '_synth.wav'), Buffer.from(a.wav, 'base64')); writeFileSync(join(OUT, name + '_samples.wav'), Buffer.from(b.wav, 'base64')); }
  const d = b.db - a.db;
  console.log(name.padEnd(16), a.db.toFixed(1).padStart(8), a.peak.toFixed(2).padStart(6), b.db.toFixed(1).padStart(12), b.peak.toFixed(2).padStart(6), d.toFixed(1).padStart(8), String(a.maxLive).padStart(8), '/', b.maxLive);
  ok(!b.nan && !a.nan && b.errs === 0 && b.peak < 0.9 && Math.abs(d) < 2.5 && b.maxLive < 120, `${name}: no NaN, no clip, level within 2.5 dB, voices sane`);
}
// stopping / disabling silences the recorded notes too (pads hold up to 14 s, loops would ring on otherwise)
for (const [id, dis] of [['abyss', false], ['xmas5', true], ['boss8', false]]) {
  const r = await page.evaluate(([i, d]) => SAMP.track(i, 9, true, { stop: 4, disable: d }), [id, dis]);
  ok(r.tailDb < -80 && r.beforeDb > -40, `${id}: ${dis ? 'setEnabled(false)' : 'stop(0.5)'} silences samples (before ${r.beforeDb.toFixed(1)} dB, 2.6 s after ${r.tailDb.toFixed(1)} dB)`);
}
ok(!errors.length, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
await browser.close();
if (WAV) console.log('WAVs in', OUT);
console.log(fails ? fails + ' FAILED' : 'all ok');
process.exit(fails ? 1 : 0);
