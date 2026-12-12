#!/usr/bin/env node
// Builds the RECORDED sound-effect clips (assets/sfx/*.mp3 + assets/sfx/manifest.json) that tools/sfxcompare.html plays
// next to the current procedural sounds of js/sfx.js, and that the game will use once the owner approves them
// (plan: docs/SFX_SAMPLES.md, sources and licences: docs/CREDITS.md).
//
// Every source is a CC0 pack on OpenGameArt.org (no attribution required; credited anyway). For every clip:
//   download (cached) -> unzip -> ffmpeg decode to mono 44.1 kHz float (optional pitch change = speed change, like
//   playbackRate, and optional high / low-pass) -> find the onset -> cut [at, at + len] -> short fade in, fade out over
//   the tail -> level: RMS of the first 300 ms of the clip to TARGET dBFS + the clip's own trim (db) -> peaks never above
//   -1 dBFS -> ffmpeg / libmp3lame mono mp3 (KBPS).
//
//   node tools/buildsfx.mjs              (needs curl, unzip, ffmpeg with libmp3lame; downloads cached in $AOD_SFX_CACHE
//                                         or $TMPDIR/aod-sfxsrc; only audio files are read from the downloads)
//   node tools/buildsfx.mjs hit_1 coin_1 (rebuild only these clips; the manifest keeps the others)
import { execFileSync } from 'node:child_process';
import { mkdirSync, existsSync, readFileSync, writeFileSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'assets', 'sfx');
const CACHE = process.env.AOD_SFX_CACHE || join(tmpdir(), 'aod-sfxsrc');
const OGA = 'https://opengameart.org/sites/default/files/';
const SR = 44100, KBPS = 80, TARGET = -17, CEIL = 0.89;

// pack id: [OpenGameArt page, download file(s), author, title]. All CC0 1.0 (checked on each page and in the packs'
// own licence files where they have one).
export const PACKS = {
  kenney_rpg: ['50-rpg-sound-effects', ['RPGsounds_Kenney.zip'], 'Kenney (kenney.nl)', '50 RPG sound effects (RPG Audio)'],
  kenney_interface: ['interface-sounds', ['kenney_interfaceSounds.zip'], 'Kenney (kenney.nl)', 'Interface Sounds'],
  untamedpixels_combat150: ['150-combat-sound-effects', ['150gameeffectsounds.zip'], 'untamedpixels (compilation; sounds by Kenney "Impact Sounds" and lentikula "Basic / Druid / Healing Spell Impacts", all CC0)', '150 Combat Sound Effects'],
  rubberduck_rpg80: ['80-cc0-rpg-sfx', ['80-CC0-RPG-SFX_0.zip'], 'rubberduck', '80 CC0 RPG SFX'],
  rubberduck_creature80: ['80-cc0-creature-sfx', ['80-CC0-creature-SFX_0.zip'], 'rubberduck', '80 CC0 creature SFX'],
  rubberduck_sfx100: ['100-cc0-sfx', ['100-CC0-SFX_0.zip'], 'rubberduck', '100 CC0 SFX'],
  rubberduck_sfx100v2: ['100-cc0-sfx-2', ['sfx_100_v2.zip'], 'rubberduck', '100 CC0 SFX #2'],
  rubberduck_bfh75: ['75-cc0-breaking-falling-hit-sfx', ['sfx_breaking_and_falling.zip'], 'rubberduck', '75 CC0 breaking / falling / hit SFX'],
  rubberduck_water40: ['40-cc0-water-splash-slime-sfx', ['water-splash-slime-sfx.zip'], 'rubberduck', '40 CC0 water / splash / slime SFX'],
  rubberduck_bang25: ['25-cc0-bang-firework-sfx', ['25-CC0-bang-sfx.zip'], 'rubberduck', '25 CC0 bang / firework SFX'],
  starninjas_sword: ['20-sword-sound-effects-attacks-and-clashes', ['sword_-_starninjas_1.zip', 'sword_clash_-_starninjas_0.zip'], 'StarNinjas', '20 Sword Sound Effects (Attacks and Clashes)'],
  starninjas_impact: ['10-impactshield-blocks', ['impact_-_starninjas.zip'], 'StarNinjas', '10 Impact / Shield Blocks'],
  starninjas_coins: ['12-coin-sound-effects', ['coins_-_starninjas.zip'], 'StarNinjas', '12 Coin Sound Effects'],
  artisticdude_swishes: ['swishes-sound-pack', ['swishes.zip'], 'artisticdude', 'Swishes Sound Pack'],
  ogrebane_battle: ['battle-sound-effects', ['battle_sound_effects_0.zip'], 'Ogrebane', 'Battle Sound Effects (multi-licensed; used under its CC0 option)'],
  vehicle_tinysized: ['fantasy-sound-effects-tinysized-sfx', ['tinysized.zip'], 'Vehicle', 'Fantasy Sound Effects (Tinysized SFX)'],
  bart_ice: ['ice-spells', ['icespells.zip'], 'Bart Kelsey', 'Ice spells'],
  antumdeluge_wings: ['large-wings-flap', ['wings_flap_large.zip'], 'AntumDeluge (from "fast simple chop 5" by dave.des, CC0)', 'Large Wings Flap'],
  themightyglider_fire: ['catching-fire', ['flame.ogg'], 'themightyglider', 'Catching fire'],
  themightyglider_rock: ['breaking-rock', ['rock_break.ogg'], 'themightyglider', 'Breaking rock'],
};

const M = 'untamedpixels_combat150', MEL = 'x/01_combat_melee/', SPL = 'x/04_magic_spells/';
// name: [pack, file inside the pack, { at: start (s after the onset), len (s), fade (s), rate (pitch / speed), hp, lp (Hz),
//        db: level trim vs TARGET, rev: reversed (risers) }, what it is]
export const CLIPS = {
  // ---- weapons
  sword_1: ['starninjas_sword', 'x/sword - StarNinjas/sword.6.ogg', { len: 0.42, db: -2 }, 'sword swing'],
  sword_2: ['starninjas_sword', 'x/sword - StarNinjas/sword.4.ogg', { len: 0.42, db: -2 }, 'sword swing'],
  swish_1: ['artisticdude_swishes', 'x/swishes/swish-3.wav', { len: 0.2, db: -3 }, 'quick swish'],
  swish_2: ['artisticdude_swishes', 'x/swishes/swish-7.wav', { len: 0.22, db: -3 }, 'quick swish'],
  swish_heavy: ['ogrebane_battle', 'x/battle_sound_effects/swish_3.wav', { len: 0.5, rate: 0.85, db: -2 }, 'heavy swing whoosh'],
  chop: ['kenney_rpg', 'x/OGG/chop.ogg', { len: 0.25 }, 'axe chop into wood'],
  dagger_1: ['kenney_rpg', 'x/OGG/knifeSlice2.ogg', { len: 0.32, db: -3 }, 'knife slice'],
  dagger_2: ['kenney_rpg', 'x/OGG/knifeSlice.ogg', { len: 0.32, db: -3 }, 'knife slice'],
  bow: ['ogrebane_battle', 'x/battle_sound_effects/Bow.wav', { len: 0.4 }, 'bow string release'],
  arrow: ['vehicle_tinysized', 'x/sfx-cc0/tin-whistle-whoosh-02.wav', { len: 0.3, db: -6 }, 'thin whoosh (arrow flight)'],
  staff: ['rubberduck_rpg80', 'x/spell_01.ogg', { len: 0.55, db: -3 }, 'magic cast shimmer'],
  crystal_1: ['rubberduck_sfx100v2', 'x/sfx100v2_glass_04.ogg', { len: 0.25, db: -4 }, 'glass clink'],
  crystal_2: ['rubberduck_sfx100', 'x/glass_01.ogg', { len: 0.3, db: -4 }, 'glass clink'],
  tink: ['rubberduck_sfx100v2', 'x/sfx100v2_glass_01.ogg', { len: 0.36, db: -5 }, 'clean glass ping, ~2760 Hz (pitched for chimes)'],
  fuse: ['vehicle_tinysized', 'x/sfx-cc0/match-light-01.wav', { len: 0.4, db: -6 }, 'match strike fizz'],
  splash_s: ['rubberduck_water40', 'x/splash_10.ogg', { len: 0.3, db: -4 }, 'small splash'],
  ice: ['bart_ice', 'x/ice.wav', { len: 0.45, db: -5 }, 'icy crackle'],
  // ---- hits
  hit_1: ['untamedpixels_combat150', MEL + 'impact_punch_medium_000_48kHz_16bit_0.36s_bd322da3_s02.wav', { len: 0.25 }, 'punch impact'],
  hit_2: ['untamedpixels_combat150', MEL + 'impact_punch_medium_002_48kHz_16bit_0.42s_212c5895_s02.wav', { len: 0.25 }, 'punch impact'],
  hit_3: ['untamedpixels_combat150', MEL + 'impact_punch_medium_004_48kHz_16bit_0.44s_0fa50bbe_s02.wav', { len: 0.25 }, 'punch impact'],
  hit_heavy_1: ['untamedpixels_combat150', MEL + 'impact_punch_heavy_001_48kHz_16bit_0.54s_fb104b0a_s02.wav', { len: 0.32, db: 1 }, 'heavy punch'],
  hit_heavy_2: ['untamedpixels_combat150', MEL + 'impact_punch_heavy_003_48kHz_16bit_0.47s_2546df80_s02.wav', { len: 0.32, db: 1 }, 'heavy punch'],
  hit_stone_1: ['rubberduck_rpg80', 'x/stones_04.ogg', { len: 0.25, db: -2 }, 'stones knock'],
  hit_stone_2: ['themightyglider_rock', 'rock_break.ogg', { len: 0.35, db: -3 }, 'rock breaking'],
  hit_armor_1: ['starninjas_sword', 'x/sword_clash.5.ogg', { len: 0.4, db: -4 }, 'sword clash (metal)'],
  hit_armor_2: ['starninjas_sword', 'x/sword_clash.8.ogg', { len: 0.4, db: -4 }, 'sword clash (metal)'],
  block_1: ['starninjas_impact', 'x/impact.2.ogg', { len: 0.3, db: -3 }, 'shield block'],
  block_2: ['starninjas_impact', 'x/impact.7.ogg', { len: 0.3, db: -3 }, 'shield block'],
  thud: ['rubberduck_bfh75', 'x/bfh1_hit_02.ogg', { len: 0.35, lp: 2500, db: -2 }, 'dull thud'],
  pop: ['rubberduck_sfx100', 'x/plop_01.ogg', { len: 0.2, db: -3 }, 'plop / pop'],
  bubble: ['rubberduck_water40', 'x/bubble_01.ogg', { len: 0.4, db: -6 }, 'bubbles'],
  // ---- elements (lentikula spell impacts, trimmed short) + recorded textures
  fire_1: ['untamedpixels_combat150', SPL + 'Fire Spell Impact 3_s06.wav', { len: 0.9, fade: 0.35, db: -2 }, 'fire spell impact'],
  fire_2: ['themightyglider_fire', 'flame.ogg', { len: 0.45, db: -3 }, 'flame burst'],
  water_1: ['untamedpixels_combat150', SPL + 'Water Spell Impact 1_s06.wav', { len: 0.9, fade: 0.35, db: -2 }, 'water spell impact'],
  water_2: ['rubberduck_water40', 'x/splash_04.ogg', { len: 0.6, db: -3 }, 'splash'],
  earth_1: ['untamedpixels_combat150', SPL + 'Earth Spell Impact 4_s07.wav', { len: 0.9, fade: 0.35, db: -2 }, 'earth spell impact'],
  earth_2: ['rubberduck_bfh75', 'x/bfh1_rock_falling_01.ogg', { len: 0.6, db: -2 }, 'rocks tumbling'],
  wind_1: ['untamedpixels_combat150', SPL + 'Wind Spell Impact 5_s07.wav', { len: 0.9, fade: 0.4, db: -3 }, 'wind spell impact'],
  wind_2: ['rubberduck_sfx100v2', 'x/sfx100v2_air_03.ogg', { len: 0.28, db: -5 }, 'air gust'],
  magic_1: ['untamedpixels_combat150', SPL + 'Healing Spell Impact 4_s08.wav', { len: 0.7, fade: 0.3, db: -3 }, 'sparkle'],
  heal: ['untamedpixels_combat150', SPL + 'Healing Spell Impact 10_s08.wav', { len: 1.1, fade: 0.45, db: -3 }, 'healing shimmer'],
  buff: ['untamedpixels_combat150', SPL + 'Healing Spell Impact 12_s08.wav', { len: 1.0, fade: 0.4, db: -3 }, 'power-up shimmer'],
  zap_1: ['vehicle_tinysized', 'x/sfx-cc0/paralyzer-discharge-01.wav', { len: 0.5, db: -5 }, 'electric discharge'],
  zap_2: ['untamedpixels_combat150', SPL + 'Lightning Spell Impact 4_s06.wav', { len: 1.0, fade: 0.4, db: -3 }, 'lightning spell impact'],
  thunder: ['rubberduck_sfx100v2', 'x/sfx100v2_thunder_01.ogg', { len: 1.3, fade: 0.6, db: -1 }, 'thunder crack'],
  // ---- big moments
  boom_1: ['rubberduck_bang25', 'x/bang_03.ogg', { len: 0.8, fade: 0.35 }, 'deep boom'],
  boom_2: ['rubberduck_bang25', 'x/bang_09.ogg', { len: 0.8, fade: 0.35, db: -1 }, 'bang'],
  boom_big: ['rubberduck_bang25', 'x/cannon_02.ogg', { len: 1.1, fade: 0.5 }, 'cannon blast'],
  rumble: ['untamedpixels_combat150', SPL + 'Earth Spell Impact 2_s07.wav', { len: 0.9, fade: 0.4, lp: 1800 }, 'low rumble (low-passed)'],
  riser: ['rubberduck_sfx100v2', 'x/sfx100v2_air_01.ogg', { len: 0.7, rev: true, fade: 0.02, db: -6 }, 'air rush, reversed (wind-up riser)'],
  whirl: ['rubberduck_sfx100v2', 'x/sfx100v2_air_01.ogg', { at: 0.1, len: 1.6, fade: 0.4, db: -7 }, 'long air rush (spins, whirlwinds)'],
  gong: ['rubberduck_sfx100', 'x/gong_02.ogg', { len: 1.2, fade: 0.6, db: -3 }, 'low gong'],
  shimmer: ['rubberduck_sfx100', 'x/bell_03.ogg', { len: 1.1, fade: 0.6, db: -9 }, 'bright bell shimmer'],
  roar_1: ['rubberduck_rpg80', 'x/creature_roar_03.ogg', { len: 1.1, fade: 0.4, db: -2 }, 'creature roar'],
  roar_2: ['rubberduck_creature80', 'x/monster_06.ogg', { len: 0.8, fade: 0.3, db: -2 }, 'monster growl'],
  pew: ['rubberduck_rpg80', 'x/spell_02.ogg', { len: 0.3, rate: 1.2, db: -6 }, 'small magic shot'],
  // ---- movement
  jump: ['vehicle_tinysized', 'x/sfx-cc0/boots-leather-jump-01.wav', { len: 0.25, db: -4 }, 'leather boots jump'],
  cloth_1: ['kenney_rpg', 'x/OGG/cloth1.ogg', { len: 0.4, db: -5 }, 'cloth whoosh'],
  cloth_2: ['kenney_rpg', 'x/OGG/cloth2.ogg', { len: 0.3, db: -5 }, 'cloth rustle'],
  step: ['kenney_rpg', 'x/OGG/footstep00.ogg', { len: 0.2, db: -5 }, 'footstep'],
  flap: ['antumdeluge_wings', 'x/wings_flap_large.ogg', { len: 0.55, fade: 0.25, db: -3 }, 'one large wing flap'],
  dig: ['rubberduck_sfx100v2', 'x/sfx100v2_stones_02.ogg', { len: 0.15, db: -6 }, 'gravel scrape'],
  place: ['kenney_rpg', 'x/OGG/bookPlace1.ogg', { len: 0.2, db: -4 }, 'wooden thunk'],
  // ---- pickups / menus
  coin_1: ['starninjas_coins', 'x/coin.2.ogg', { len: 0.3, db: -4 }, 'coin'],
  coin_2: ['starninjas_coins', 'x/coin.9.ogg', { len: 0.3, db: -4 }, 'coin'],
  gem: ['rubberduck_rpg80', 'x/item_gem_01.ogg', { len: 0.22, db: -5 }, 'gem / item pickup'],
  click: ['kenney_interface', 'x/Audio/select_001.ogg', { len: 0.05, fade: 0.01, db: -8 }, 'UI click'],
  error: ['kenney_interface', 'x/Audio/error_004.ogg', { len: 0.12, fade: 0.03, db: -8 }, 'UI error'],
  latch: ['kenney_rpg', 'x/OGG/metalLatch.ogg', { len: 0.2, db: -5 }, 'metal latch (equip)'],
  heart: ['untamedpixels_combat150', MEL + 'impact_punch_heavy_002_48kHz_16bit_0.46s_565485a1_s02.wav', { len: 0.2, lp: 400, db: -3 }, 'heartbeat (low-passed heavy punch)'],
};

// the compilation pack credits each file's original author by a suffix (see its LICENSES.txt)
const byOf = (pack, file) => (pack !== M ? PACKS[pack][2] : /_s0[234]\.wav$/.test(file) ? 'Kenney (kenney.nl), Impact Sounds / RPG Audio'
  : /_s0[678]\.wav$/.test(file) ? 'lentikula (lentikula.itch.io), Basic / Druid / Healing Spell Impacts' : PACKS[pack][2]);
const sh = (cmd, args, o = {}) => execFileSync(cmd, args, { maxBuffer: 1 << 28, ...o });
function fetchPack(id) {
  const [page, files] = PACKS[id], dir = join(CACHE, id);
  mkdirSync(dir, { recursive: true });
  for (const f of files) {
    const p = join(dir, f);
    if (!existsSync(p) || statSync(p).size < 1000) {
      process.stdout.write(`  download ${f} (${page})\n`);
      sh('curl', ['-sfL', '-m', '300', '-o', p, OGA + encodeURIComponent(f)]);
    }
    if (/\.zip$/i.test(f) && !existsSync(join(dir, 'x', '.' + f + '.done'))) { sh('unzip', ['-q', '-o', p, '-d', join(dir, 'x')]); writeFileSync(join(dir, 'x', '.' + f + '.done'), ''); }
  }
  return dir;
}
function decode(file, o) {
  const af = [];
  if (o.rate && o.rate !== 1) af.push(`asetrate=${Math.round(SR * o.rate)}`, `aresample=${SR}`);
  if (o.hp) af.push(`highpass=f=${o.hp}`);
  if (o.lp) af.push(`lowpass=f=${o.lp}`);
  if (o.rev) af.push('areverse');
  const b = sh('ffmpeg', ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), ...(af.length ? ['-af', af.join(',')] : []), '-f', 'f32le', '-']);
  return new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4).slice();
}
function shape(x, o) {
  let pk = 0; for (const v of x) pk = Math.max(pk, Math.abs(v));
  // onset: first 2 ms window whose mean |x| passes 4 % of the peak (minus 4 ms of pre-roll)
  const W = 88; let on = 0, acc = 0;
  for (let i = 0; i < x.length; i++) { acc += Math.abs(x[i]); if (i >= W) acc -= Math.abs(x[i - W]); if (acc / W > pk * 0.04) { on = Math.max(0, i - W - 176); break; } }
  if (o.rev) on = Math.max(0, x.length - Math.round(o.len * SR) - 200); // a reversed clip keeps its (former) tail end
  const a = on + Math.round((o.at || 0) * SR), n = Math.min(Math.round(o.len * SR), x.length - a);
  const y = x.slice(a, a + n);
  const fi = Math.round(0.003 * SR), fo = Math.round((o.fade != null ? o.fade : Math.min(0.12, o.len * 0.35)) * SR);
  for (let i = 0; i < fi && i < n; i++) y[i] *= i / fi;
  for (let i = 0; i < fo && i < n; i++) { const k = i / fo; y[n - 1 - i] *= k * k; }
  // level: RMS of the first 300 ms -> TARGET + db, then never above the ceiling
  const m = Math.min(n, Math.round(0.3 * SR)); let e = 0; for (let i = 0; i < m; i++) e += y[i] * y[i];
  const rms = Math.sqrt(e / Math.max(1, m)) + 1e-9;
  let g = Math.pow(10, (TARGET + (o.db || 0)) / 20) / rms, p2 = 0;
  for (const v of y) p2 = Math.max(p2, Math.abs(v) * g);
  if (p2 > CEIL) g *= CEIL / p2;
  for (let i = 0; i < n; i++) y[i] *= g;
  return { y, rmsDb: 20 * Math.log10(rms * g), peakDb: 20 * Math.log10(Math.min(p2, CEIL) + 1e-9) };
}
function encode(y, out) {
  sh('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', String(SR), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', KBPS + 'k', '-ar', String(SR), '-ac', '1', out],
    { input: Buffer.from(y.buffer, y.byteOffset, y.byteLength) });
}

const only = process.argv.slice(2);
mkdirSync(OUT, { recursive: true });
const mf = join(OUT, 'manifest.json');
const man = existsSync(mf) && only.length ? JSON.parse(readFileSync(mf, 'utf8')) : { clips: {} };
man.credit = 'Recorded sound effects: CC0 1.0 packs from OpenGameArt.org by Kenney, lentikula (via untamedpixels), rubberduck, StarNinjas, artisticdude, Ogrebane, Vehicle, Bart Kelsey, AntumDeluge, themightyglider. See docs/CREDITS.md.';
man.packs = Object.fromEntries(Object.entries(PACKS).map(([k, [page, , author, title]]) => [k, { title, author, licence: 'CC0 1.0', url: 'https://opengameart.org/content/' + page }]));
man.kbps = KBPS; man.sr = SR;
let total = 0;
for (const [name, [pack, file, o, what]] of Object.entries(CLIPS)) {
  if (only.length && !only.includes(name)) continue;
  const dir = fetchPack(pack), src = join(dir, file);
  const { y, rmsDb, peakDb } = shape(decode(src, o), o);
  const out = join(OUT, name + '.mp3'); encode(y, out);
  const bytes = statSync(out).size; total += bytes;
  man.clips[name] = { pack, by: byOf(pack, file), file: basename(file), what, dur: +(y.length / SR).toFixed(3), bytes };
  process.stdout.write(`${name.padEnd(12)} ${(y.length / SR).toFixed(2)} s  rms ${rmsDb.toFixed(1)}  peak ${peakDb.toFixed(1)} dBFS  ${(bytes / 1024).toFixed(1)} kB  <- ${pack}/${basename(file)}\n`);
}
writeFileSync(mf, JSON.stringify(man, null, 1) + '\n');
const all = Object.values(man.clips).reduce((s, c) => s + c.bytes, 0);
process.stdout.write(`${Object.keys(man.clips).length} clips, ${(all / 1024).toFixed(0)} kB in all (this run ${(total / 1024).toFixed(0)} kB)\n`);
