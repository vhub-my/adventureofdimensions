// Adventure of Dimensions — main game: loop, hero, combat, monsters, co-op sync, quests, HUD, cutscenes.
import * as THREE from 'three';
import * as WM from './world.js';
import * as MD from './models.js';
import * as D from './data.js';
import * as R from './rpg.js';
import { makePortraits, Room } from './scenes.js';
import { Net } from './net.js';
import { Account } from './account.js';
import { Voice } from './voice.js';
import { Music } from './music.js';
import { Fx } from './fx.js';
import { initUI } from './ui.js';
import { Sky } from './sky.js';
import { Life } from './life.js'; // living blocks: grass tufts, flowers, drifting motes, butterflies (purely visual)
import { Auras } from './auras.js';
import { Holiday, isHolidaySeason } from './holiday.js';
import { Townsfolk } from './townsfolk.js';
import { Animals } from './animals.js';
import { Activities, STICKERS } from './activities.js';
import { Fair } from './fair.js'; // the Castle Fair: rides, booth games, prizes, emotes
import { VERSION, renderNews, maybeShowNews, newsOpen, markNewsSeen } from './news.js';
import { Horizon } from './horizon.js';
import { Landmarks } from './landmarks.js';
import { applyHints, TravelTips, compass } from './hints.js';
import { initGM } from './gm.js';
import { initGMTools } from './gmtools.js';
import { loadControls, saveControls, openChooser, chooserOpen, targetMarker } from './controls.js';
import { initGameMenu } from './gamemenu.js';
import { LevelAura } from './levelaura.js';
import { ArGuide } from './arguide.js';
import { CoachEngine, newCoach, LESSON_BY_ID } from './lessons.js';
import { CoachUI } from './coachui.js';
import * as AR from './arena.js';
import * as MA from './mobai.js';
import './arenabeasts.js'; import './arenatech.js'; import './arenamyth.js'; // the arena bosses' own models (register with models.js)
import { createCityMap, mapKey } from './citymap.js';
import { Sfx, SFX_LEVEL_NAMES } from './sfx.js';
import * as PS from './petsyn.js';
import { PetAura } from './petaura.js';
import { wingFade, wingPair, wingAnim } from './wings.js';
import { formModel, FORM_INFO } from './petforms.js';
import { renderCatalog } from './catalogui.js';
import * as IC from './icons.js';
import { Eruptions } from './hazards/eruption.js';
import { LavaGuard, wakeSpot, drySpawn } from './hazards/lava.js';
import { createSurvival } from './survival.js';

const { World, B, BLOCKS, ZONES, SEA, WORLD, WH, calcColumn, mapColor, tileCanvas, blockIconUV } = WM;
const GATHER = WM.GATHER || {}, VILLAGE = WM.VILLAGE || [WORLD / 2, WORLD / 2], WORLD_VERSION = WM.WORLD_VERSION || 5;
const { heroModel, npcModel, mobModel, animateHumanoid, nameSprite } = MD;
const { HEROES, HERO_ORDER, ZONE_INFO, ELEMENTS, ELEM_ORDER, ITEMS, AVATARS, NPC_NAMES, VILLAGERS, TEMPLE_NAME, xpNeed } = D;
const TOTEMS = D.TOTEMS || {}, RIFT_HORROR = D.RIFT_HORROR || null, SHARD_ZONES = D.SHARD_ZONES || [1, 2, 3, 4, 9, 5, 6, 7];

const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r2 = (v) => Math.round(v * 100) / 100;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
const show = (id, on = true) => { const e = $(id); if (e) e.classList.toggle('hidden', !on); };
const elemColor = (e) => D.elemInfo(e).color;
const elemCss = (e) => D.elemInfo(e).css;

// ------------------------------------------------------------ storage
const mem = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v === null ? (mem[k] ?? null) : v; } catch (e) { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const SAVE_KEY = 'aod_save_v2';
// a fresh start for everyone (the game master wiped all accounts and saves): adventures cached on this device go too
const SAVE_EPOCH = '2026-12-reset';
if (store.get('aod_epoch') !== SAVE_EPOCH) {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('aod_save')) localStorage.removeItem(k); } catch (e) { /* storage unavailable */ }
  store.set('aod_epoch', SAVE_EPOCH);
}
let skyFx = null; // sunlight, shadows and sky (js/sky.js)

// ------------------------------------------------------------ renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
// Phones drop the WebGL context under memory pressure (often while the game sits in the background). Without this the
// canvas stays black for good: save, then reload once the context is back (or after a few seconds on screen).
let glLost = false;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault(); if (glLost) return; glLost = true;
  try { saveGame(true); } catch (err) { /* keep going */ }
  const l = $('loading'); if (l) { l.textContent = 'Getting the graphics back…'; l.classList.remove('hidden'); }
  const check = () => { if (!glLost) return; if (document.hidden) setTimeout(check, 1000); else location.reload(); };
  setTimeout(check, 4000);
}, false);
canvas.addEventListener('webglcontextrestored', () => { glLost = false; location.reload(); }, false);
const PR = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2);
let resScale = 1; // Sharpness (2.19): 1 = full sharpness; Auto lowers it a little when the phone cannot keep up
const scene = new THREE.Scene();
scene.background = new THREE.Color(0.53, 0.78, 0.96);
scene.fog = new THREE.Fog(scene.background.getHex(), 40, 90);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 800);
const portraits = makePortraits(renderer, HERO_ORDER);
const world = new World(scene);
// Christmas: the city is decorated through December (and carols play there), ?xmas=1 previews it
const XMAS = isHolidaySeason();
let titleGreetT = 0;
const titleTune = () => (XMAS && Music.has && Music.has('xmas') ? 'xmas' : 'title');
if (XMAS) {
  document.body.classList.add('xmas');
  const tt = document.getElementById('title'); if (tt) tt.classList.add('xgreet');
  const t = document.getElementById('title'), sn = t && t.querySelector('.xsnow'), li = t && t.querySelector('.xlights');
  if (sn) for (let i = 0; i < 46; i++) { const f = document.createElement('i'); f.style.cssText = `left:${(Math.random() * 100).toFixed(1)}%;--d:${(6 + Math.random() * 8).toFixed(1)}s;--w:${(-Math.random() * 14).toFixed(1)}s;--s:${(3 + Math.random() * 6).toFixed(0)}px;--x:${(Math.random() * 60 - 30).toFixed(0)}px`; sn.append(f); }
  if (li) for (let i = 0; i < 22; i++) { const b = document.createElement('i'); b.style.cssText = `--c:${['#ff4b4b', '#ffd75e', '#4cff7a', '#4cc0ff', '#ff7ae0'][i % 5]};--w:${(i % 3) * 0.5}s`; li.append(b); }
}
let holiday = null; try { if (XMAS) { holiday = new Holiday(scene, world); holiday.build(); } } catch (e) { console.warn('holiday decor', e); holiday = null; }
// the people and animals of Valley City (js/townsfolk.js, js/animals.js): one draw call each, only near the hero
const folk = new Townsfolk({ scene, world, phone: isTouch }), pets = new Animals({ scene, world, phone: isTouch, sfx: (c) => Sfx.play(c) });
const VIEW_DEF = isTouch ? 4 : 6, VIEW_OPTS = [3, 4, 5, 6, 8, 10]; // View distance setting: how many 16-block chunks around the hero are built as real blocks
world.viewDist = world.viewBase = VIEW_OPTS.includes(+store.get('aod_view')) ? +store.get('aod_view') : VIEW_DEF;
// fog: out in the open it is only a gentle haze far away, because the far landscape (js/horizon.js) fills in past the
// loaded blocks; underground it closes in again so caves stay dark and mysterious
const FOG_OPEN = { near: 60, far: 620 }, FOG_CAVE = { near: 0, far: 0 };
function setViewDist(v) { world.viewDist = world.viewBase = v; world.lastC = null; FOG_CAVE.near = (v * 16 - 6) * 0.55; FOG_CAVE.far = v * 16 - 6; store.set('aod_view', v); }
setViewDist(world.viewBase);
scene.fog.near = FOG_OPEN.near; scene.fog.far = FOG_OPEN.far;
const horizon = new Horizon(scene, { calcColumn, mapColor, WORLD, step: isTouch ? 6 : 4, sink: 0.9 }); // a sample every 6 blocks on phones (334 x 334 vertices), every 4 on desktop (501 x 501); sunk a little under the real ground so the blocks meet it cleanly
let horizonT = 0, camBelow = false; const _hz = {};
const landmarks = new Landmarks(scene, world); // v6: far landmark impostors (one draw call) and road sign text
function horizonView(dt) {
  horizon.build(isTouch ? 6 : 10);
  if ((horizonT -= dt) <= 0) { horizonT = 0.3; for (const k in _hz) delete _hz[k]; calcColumn(Math.floor(camera.position.x), Math.floor(camera.position.z), _hz); camBelow = camera.position.y < (_hz.h || 0) - 2; }
  const lc = world.lastC, vd = world.viewDist;
  horizon.update(lc ? lc[0] * 16 + 8 : P.pos.x, lc ? lc[1] * 16 + 8 : P.pos.z, (vd - 0.6) * 16, !camBelow);
  landmarks.mesh.visible = !camBelow; landmarks.update(lc ? lc[0] * 16 + 8 : P.pos.x, lc ? lc[1] * 16 + 8 : P.pos.z, (vd - 0.6) * 16, dt, camera, innerHeight);
  if (fogBase) return; // underwater / in lava: underView owns the fog
  const want = camBelow ? FOG_CAVE : FOG_OPEN, f = scene.fog, k = Math.min(1, dt * 3);
  f.near += (want.near - f.near) * k; f.far += (want.far - f.far) * k;
}
{ const q = new URLSearchParams(location.search).get('q') ?? store.get('aod_gfx') ?? 'auto'; skyFx = new Sky(scene, renderer, camera, world, { quality: q === 'auto' ? 'auto' : clamp(+q || 0, 0, 2) }); }
const room = new Room();
const fx = new Fx(scene, camera, { low: isTouch });
const life = new Life(scene, world, camera, renderer);
function updateLife(dt, on) {
  if (!on) { if (life.root.visible) life.hide(); return; }
  life.update(dt, { on: true, x: P.pos.x, y: P.pos.y, z: P.pos.z, zone: curZone, nightF, underground: underground(), underwater: fluidAt(camera.position.x, camera.position.y, camera.position.z) !== 0, inCity: inCity(P.pos.x, P.pos.z), fight: fightNear, q: skyFx.quality });
}
const arGuide = new ArGuide(scene, camera, { hud: document.getElementById('hud') }); arGuide.setStyle(store.get('aod_ar') || 'arrow');
const FXK = { grass: 'aod_fx_grass', air: 'aod_fx_air', env: 'aod_fx_env' }; // scenery switches (Settings > Graphics): grass and flowers, drifting air particles, clouds + light shafts + butterflies
life.opt = { grass: store.get(FXK.grass) !== '0', air: store.get(FXK.air) !== '0', env: store.get(FXK.env) !== '0' }; skyFx.envOn = life.opt.env;
function setFx(k, on) { life.opt[k] = !!on; store.set(FXK[k], on ? '1' : '0'); if (k === 'env') skyFx.envOn = !!on; }
const levelAura = new LevelAura(scene, { low: isTouch }); // the hero's soft light aura that grows with level (js/levelaura.js)
function resize() {
  const vv = window.visualViewport, de = document.documentElement; // iPad home-screen app: innerHeight can come up short and leave a black strip
  const w = Math.max(window.innerWidth, de.clientWidth, vv ? Math.round(vv.width) : 0), h = Math.max(window.innerHeight, de.clientHeight, vv ? Math.round(vv.height + vv.offsetTop) : 0);
  renderer.setPixelRatio(PR * resScale); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  room.camera.aspect = w / h; room.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();
// iPhone: the on-screen keyboard (logging in) can leave the page shifted, showing a black bar until the game restarts.
// Put the page back in place once the keyboard closes, after a turn of the phone, and on coming back to the game.
function fixViewport() {
  const a = document.activeElement; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName)) return; // keyboard still open
  if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0; document.body.scrollTop = 0;
  resize();
}
function settleViewport() { fixViewport(); for (const t of [150, 500, 1200]) setTimeout(fixViewport, t); }
addEventListener('focusout', settleViewport); addEventListener('orientationchange', settleViewport); addEventListener('pageshow', settleViewport);
document.addEventListener('visibilitychange', () => { if (!document.hidden) settleViewport(); });
if (window.visualViewport) { visualViewport.addEventListener('resize', fixViewport); visualViewport.addEventListener('scroll', fixViewport); }

// ------------------------------------------------------------ audio
let AC = null, musicOn = store.get('aod_music') !== '0', sfxLvl = clamp(+(store.get('aod_sfx') ?? 2) || 0, 0, 3);
function audioInit() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); Music.init(AC); Music.setEnabled(musicOn); Sfx.init(AC); Sfx.setLevel(sfxLvl); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume().catch(() => {});
}
function setSfxLevel(n) { sfxLvl = clamp(n | 0, 0, 3); store.set('aod_sfx', String(sfxLvl)); Sfx.setLevel(sfxLvl); sfx.coin(); }
// sound effects: js/sfx.js (recorded cues from assets/sfx, generated sounds until they load). The names stay stable for
// every call site; o.dist / peer make far or other players' sounds quieter. Materials for hit sounds come from the monster's look.
const STONE_MOB = /golem|colossus|titan|shard|prism|glass|mirror|gem|icicle|totem|crystal|tortoise|crab|beetle/;
const hitMat = (m) => (!m || !m.def ? 'flesh' : STONE_MOB.test(m.def.model || '') || m.elem === 'earth' ? 'stone' : m.def.armor ? 'armor' : 'flesh');
const wpTier = () => (WP && WP.tier >= 7 ? 3 : WP && WP.tier >= 4 ? 2 : WP && WP.tier >= 1 ? 1 : 0);
const sfxAt = (x, z, o = {}) => (x === undefined ? o : { ...o, dist: Math.hypot(P.pos.x - x, P.pos.z - z) });
const sfx = {
  swing: (h) => Sfx.play('swing', { hero: h || P.hero, tier: wpTier() }), shoot: (h) => Sfx.play('shoot', { hero: h || P.hero, tier: wpTier() }),
  whiff: (h) => Sfx.play('whiff', { hero: h || P.hero }),
  hit: (m, crit) => Sfx.play(crit ? 'crit' : 'hit', { mat: hitMat(m) }), crit: (m) => Sfx.play('crit', { mat: hitMat(m) }),
  weak: (m, crit) => { Sfx.play('weak', { mat: hitMat(m) }); if (crit) Sfx.play('crit', { mat: hitMat(m) }); },
  resist: () => Sfx.play('resist'), block: () => Sfx.play('block'), kill: (big, x, z) => Sfx.play('kill', sfxAt(x, z, { big })),
  hurt: () => { Sfx.play('hurt'); if (P.hp > 0 && P.hp < P.maxHp * 0.3) Sfx.play('lowhp'); },
  jump: () => Sfx.play('jump'), djump: () => Sfx.play('djump'), flap: () => Sfx.play('flap'), roll: () => Sfx.play('roll'),
  coin: () => Sfx.play('coin'), pickup: () => Sfx.play('pickup'), level: () => Sfx.play('level'), equip: () => Sfx.play('equip'), error: () => Sfx.play('error'),
  dig: () => Sfx.play('dig'), place: () => Sfx.play('place'), ui: () => Sfx.play('ui'), boss: () => Sfx.play('boss'),
  boom: (o) => Sfx.play('boom', o || {}), slam: (x, z) => Sfx.play('slam', sfxAt(x, z)), impact: (e, x, z) => Sfx.play('impact', sfxAt(x, z, { elem: e })),
  skill: (e, kind, dur) => Sfx.play('skill', { elem: e || P.elem, kind, dur, hero: P.hero }), ult: (e, hero, dur) => Sfx.play('ult', { elem: e || P.elem, hero, dur }),
  elem: (e) => Sfx.play('elem', { elem: e || P.elem }), proc: (e) => Sfx.play('proc', { elem: e || P.elem }), finisher: (e) => Sfx.play('finisher', { elem: e || P.elem, tier: wpTier() }),
  power: (full) => Sfx.play('power', { hero: P.hero, elem: P.elem, full, tier: wpTier() }), chargeHalf: () => Sfx.play('chargeHalf'), chargeFull: () => Sfx.play('chargeFull'),
  warn: (dur, x, z) => Sfx.play('warn', sfxAt(x, z, { dur })), roar: (x, z) => Sfx.play('roar', sfxAt(x, z)), strike: (x, z) => Sfx.play('strike', sfxAt(x, z)),
  whirl: (dur, x, z) => Sfx.play('whirl', sfxAt(x, z, { dur })), pew: (x, z) => Sfx.play('pew', sfxAt(x, z)),
};
const stinger = (n) => { try { if (AC) Music.stinger(n); } catch (e) { /* no music */ } };
let musicWant = '', musicHold = 0;
function setMusic(id, opts) { if (!AC || musicWant === id) return; musicWant = id; try { Music.play(id, opts); } catch (e) { /* no music */ } }

// ------------------------------------------------------------ game state
let mode = 'boot'; // boot | title | cut | select | play
let modal = null;  // null | 'dialog' | 'menu' | 'map' | 'ui' | 'fish' (activities.js)
let time = 0, curZone = 0, zoneHold = 0; const zoneLast = [0, 0];
const quest = applyHints(D.buildQuest(), world); // every step gets .hint, .where and two .stuck hints (js/hints.js)
let stuckLvl = 0; // 0, or 1..2 once the hero has spent a long time on the current step (see updateGuide)
const net = new Net(), account = new Account(), voice = new Voice(net);
net.wv = WORLD_VERSION; // realms never mix world versions (api.php JOIN)
const WORLD_PATCH = 2; // world v6 phase 2 rebuilt the Woods and the cave tunnels: dug / built blocks saved before it are dropped once
let resetting = false, cloudT = 0, authInfo = null;
// a newer version of the game went live while this page was open: offer a one-tap update (saves first), so
// nobody has to be logged out; on the title screen it just reloads
const BUILD = new URL(import.meta.url).searchParams.get('v') || 'dev';
let updAsked = false;
async function checkUpdate() {
  if (BUILD === 'dev' || updAsked || document.hidden || resetting) return;
  try {
    const r = await fetch('index.html?u=' + Date.now(), { cache: 'no-store' }); if (!r.ok) return;
    const m = (await r.text()).match(/js\/main\.js\?v=([\w.-]+)/);
    if (!m || m[1] === BUILD) return;
    updAsked = true;
    if (mode === 'title' || mode === 'boot') { location.reload(); return; }
    const b = document.createElement('button'); b.id = 'updBtn'; b.innerHTML = '<b>Update ready!</b> Tap to save and update';
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); b.disabled = true; b.textContent = 'Saving…';
      try { if (mode === 'play') saveGame(true); net.stop(); voice.stop(); } catch (_) {}
      account.flush().catch(() => {}).finally(() => location.reload()); });
    document.body.appendChild(b);
  } catch (_) {}
}
setInterval(checkUpdate, 180000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(checkUpdate, 1500); });
// pids are compared as strings everywhere
const mateIds = () => new Set(net.party && Array.isArray(net.party.members) ? net.party.members.map(String) : []);
const isMatePid = (pid) => pid != null && String(pid) !== String(net.id) && mateIds().has(String(pid));
const P = {
  pos: new V3(VILLAGE[0] + 0.5, 30, VILLAGE[1] + 0.5), vel: new V3(), yaw: Math.PI, pitch: -0.2, onGround: false, hw: 0.3, h: 1.8,
  name: 'Hero', model: null, hp: 70, maxHp: 70,
  blocks: {}, slot: 0, home: 'village', ways: ['village'], chests: {}, step: 0, kc: 0, stepT: 0, ended: false, playTime: 0,
  atkT: 0, atkCd: 0, atkCount: 0, cds: [0, 0, 0, 0], hurtT: 0, down: false, downT: 0, revive: 0, jumps: 0, safeT: 0, castT: 0,
  inFluid: false, moving: false, walkT: 0, lavaT: 0, fp: false, rollT: 0, rollCd: 0, rollX: 0, rollZ: 0, riding: false, spin: null, regenAcc: 0,
  deb: { slow: 0, root: 0, burn: 0, poison: 0, burnD: 0, poisonD: 0, acc: 0 },
  ...R.newState('leo'),
};
let ST = R.calcStats(P), lookKey = '', mountMesh = null;
let WP = R.weaponPerks(P.hero, 0, 0), wpKey = '', wpShots = 0, wpChain = 0, wpLast = -9; // weapon perks of the basic attack (see doAttack)
const hero = () => HEROES[P.hero];
function recalc() {
  ST = R.calcStats(P); P.maxHp = ST.maxHp; if (P.hp > P.maxHp) P.hp = P.maxHp;
  const lk = P.hero + JSON.stringify(ST.look);
  if (lk !== lookKey) { lookKey = lk; buildHeroModel(); }
  weaponPerkCheck();
}
function buildHeroModel() {
  if (P.model) scene.remove(P.model);
  P.model = heroModel(P.hero, ST.look); skyFx.prepare(P.model); skyFx.addBlob(P.model, 0.45); scene.add(P.model);
}
const shardWon = (z) => { const i = quest.findIndex((q) => q.type === 'boss' && q.zone === z); return i >= 0 && P.step > i; };
function shardCount() { return SHARD_ZONES.filter(shardWon).length; }
// daily things (bounty offers, the full Storm Rift reward) change with the real calendar day, not the 12-minute game day
const dayKey = () => { const d = new Date(); return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); };

// dug and placed blocks last for the day they were made: the next day the land is back as it was (blocks you
// collected stay in your pocket); editDay is the day the current edits belong to
let editDay = dayKey(), landHealed = false;
// AR way-finding (js/arguide.js): the guide to the quest goal and markers for party members
let arFightT = -99;
const AR_STYLES = ['arrow', 'ring', 'off'], AR_NAMES = { arrow: 'Arrow', ring: 'Ring', off: 'Off' };
function setArStyle(s) { arGuide.setStyle(s); store.set('aod_ar', arGuide.style); }
function updateArGuide(dt) {
  if (mode !== 'play') { arGuide.update(dt, P.pos, null, () => 0); arGuide.updateMates([], P.pos, innerWidth, innerHeight); return; }
  // the guide steps aside while you fight (updateFightHud: a monster hunting you or one you hit lately) and comes
  // back 2.5 s after; it also hides during a fair booth game (it stood in the Star Gallery's balloons) and on a fair ride
  const fighting = HUD.on;
  const h = helpMate(), g = arGuide.style !== 'off' && !fighting && !P.down && modal !== 'fair' && !FAIR.ride ? (lessonGoal() || questWay(h ? h.q : P.step)) : null;
  arGuide.update(dt, P.pos, g, (x, y, z) => groundAt(x, y, z), P.vel);
  const list = [];
  if (store.get('aod_armates') !== '0') for (const o of others.values()) if (isMate(o) && o.pos) list.push({ id: o.pid, name: o.name, pos: o.pos, img: portraits[o.hero] || '', down: o.down });
  arGuide.updateMates(list, P.pos, innerWidth, innerHeight);
}
function healLandIfNewDay() {
  const d = dayKey(); if (d === editDay) return;
  editDay = d;
  if (Object.keys(world.exportEdits()).length) { world.importEdits(null); toast('A new day: the dug and built blocks are back to how they were.', '#9fe0ff'); saveGame(); }
}
setInterval(() => { if (mode === 'play') healLandIfNewDay(); }, 60000);
function saveGame(now, unload) {
  if (mode !== 'play' || resetting || account.stale) return;
  const s = { v: 2, name: P.name, x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z), yaw: r2(P.yaw), hp: Math.max(1, P.hp | 0), blocks: P.blocks, slot: P.slot, home: P.home, ways: P.ways,
    qv: 7, fx: { ...effects }, wv: WORLD_VERSION, wp: WORLD_PATCH, arena: P.arena || { w: 0, l: 0, best: 0, medals: 0 }, fog: fogString(), chests: P.chests, step: P.step, kc: P.kc, stepT: Math.round(P.stepT || 0), ended: P.ended, playTime: Math.round(P.playTime), sw: SW.save(), edits: world.exportEdits(), ed: editDay, t: Date.now(), base: account.rev };
  for (const k of R.PERSIST) s[k] = P[k];
  const str = JSON.stringify(s);
  store.set(cacheKey(), str);
  // the server keeps the real save; it is sent every 20 s, and right away when asked (quit, tab hidden, page closing)
  if (account.signedIn && (now || unload || performance.now() - cloudT > 20000)) { cloudT = performance.now(); account.save(str, { now: !!now, unload: !!unload }).then(saveTrouble, () => {}); }
}
// the server refused the save for good (too big, or not a save): it only lives on this device now, so say so once
let saveWarned = false;
function saveTrouble(r) {
  if (!r || r.ok || saveWarned || (r.err !== 'big' && r.err !== 'badsave' && r.err !== 'dupchar')) return;
  saveWarned = true; toast('Your adventure could not be saved online. It is still saved on this device: tell the game master.', '#ffb0a0');
}
const cacheKey = () => SAVE_KEY + ':' + (account.user || '').toLowerCase();
function parseSave(v) { try { const s = typeof v === 'string' ? JSON.parse(v) : v; return s && s.v === 2 && HEROES[s.hero] ? s : null; } catch (e) { return null; } }
function loadSave() { return parseSave(store.get(cacheKey())); }
// the save to play: the server's, unless this device holds a newer copy (it is uploaded on the next save).
// base = the server's save counter when this device wrote its copy: if the server has moved on since, another device
// (or a game master restore) saved after it, and the copy here is older progress even if its clock says otherwise.
function pickSave(cloud, rev) {
  let c = parseSave(cloud), l = loadSave();
  if (l && Number.isFinite(l.base) && Number.isFinite(rev) && l.base !== rev) l = null;
  if (l && c && l.hero !== c.hero) l = null; // this device's copy is another of the account's characters
  if (l && !c && (account.chars || []).some((ch) => ch.hero === l.hero)) l = null; // a parked character: not the one being started
  if (c && l) return (l.t || 0) > (c.t || 0) ? l : c;
  if (c || l) return c || l;
  // an adventure from before accounts existed, saved on this device: the first account to log in here takes it
  const old = parseSave(store.get(SAVE_KEY));
  if (old) { store.del(SAVE_KEY); toast('Your adventure saved on this device now belongs to your account.', '#9fe0ff'); }
  return old;
}
// saves from before v4: two story steps were added after King Gloop (the King, the Companion), and skills unlock earlier
function migrateSave(s) {
  // step numbers below are in the layout each old save was written with
  if (!s.qv) { const gi = 8; if (P.step > gi + 1) P.step += 2; } // King Gloop was step 8 in that layout
  // v5: Trainer Hale's practice fight was added right after his lesson (step 4)
  if ((s.qv || 0) < 5 && P.step > 4) P.step += 1;
  // v6: the beginner training moved inside the city walls, before the first hunt
  if ((s.qv || 0) < 6) { const o = P.step; P.step = o <= 0 ? 0 : o <= 4 ? 1 : o === 5 ? 2 : o === 6 ? 3 : o + 3; }
  // v7: Quill's Beginner's Road added two errands after Rowan's "ready" talk (step 9): Tilly's market and Brenna's smithy
  if ((s.qv || 0) < 7 && P.step >= 10) P.step += 2;
  // heroes from before Quill the coach: lessons they already know are done, nobody is sent back (docs/BEGINNER_COACH.md 8.3)
  if (!s.coach) P.coach = CoachEngine.migrate(P, stepIdx);
  for (let i = 0; i < Math.min(P.step, quest.length); i++) { const q = quest[i]; if (q.unlock !== undefined) R.unlockSkill(P, q.unlock); }
  // old digging inside what is now the walled city would cut holes in the walls: drop it (chunk key = cx * 4096 + cz)
  if (s.edits && world.inCity) for (const k in s.edits) { const cx = Math.floor(+k / 4096), cz = +k - cx * 4096, a = s.edits[k], keep = []; for (let i = 0; i < a.length; i += 2) { if (!inCity(cx * 16 + (a[i] & 15), cz * 16 + ((a[i] >> 4) & 15))) keep.push(a[i], a[i + 1]); } s.edits[k] = keep; }
}
// World v6 (docs/WORLD_V6.md 10.1): positions, dug blocks and the fog of war of a save from another world layout mean
// nothing on this map. The hero wakes at the town of the dimension they were standing in (the city if the story has not
// reached that dimension yet); waystone ids, farm plots, chests, quest and everything else are kept.
function migrateWorld(s) {
  if ((+s.wv || 5) === WORLD_VERSION) return null;
  if (P.home === 'home') P.home = 'village'; // player homes were retired (world 7): heroes wake at the fountain
  if ((+s.wv || 5) === 6) return migrateCity(s);
  let z = WM.zoneV5 ? WM.zoneV5(+s.x || 0, +s.z || 0) : 0;
  if (WM.SP_AR && (+s.y || 0) > 45 && z === 8) z = 0; // the Battle Arena stage (entered from the city)
  const first = quest.findIndex((q) => q.zone === z), known = z !== 0 && first >= 0 && (P.step >= first || (P.ways || []).some((w) => w === 'camp' + z || w === 'post' + z));
  const w = known && (world.waystones.find((q) => q.id === 'camp' + z) || world.waystones.find((q) => q.id === 'post' + z)); // Lantern Rest (caves) is post9
  if (w) { P.pos.set(w.x + 1.5, w.y, w.z + 0.5); P.yaw = 0; } else { const sp = world.spawn; P.pos.set(sp[0], sp[1], sp[2]); P.yaw = Math.PI; }
  s.edits = null; s.fog = null;
  if (WM.chestIdsV5) { const old = P.chests || {}; P.chests = {}; for (const c of world.chests) if (WM.chestIdsV5(Math.floor(c.x), Math.floor(c.z)).some((id) => old[id])) P.chests[c.id] = 1; }
  return w ? w.name : 'Valley City';
}
// World 6 -> 7: Valley City grew four times larger and Heroes' Row is gone. Out in the dimensions nothing moved;
// a hero who was in the Valley wakes at the fountain, one in another dimension at its town (owner decision 8).
// Blocks the hero built inside the city's new ground (homes included) go back into the block bag: nothing is lost.
function migrateCity(s) {
  const x = +s.x || 0, zz = +s.z || 0, R = (WM.CITY_RESERVE || 200);
  let z = world.zoneAt(x, zz);
  if (world.caveFloor && world.caveFloor(x, zz) > 0 && (+s.y || 99) < world.colH(Math.floor(x), Math.floor(zz)) - 2) z = 9;
  const first = quest.findIndex((q) => q.zone === z), known = z !== 0 && first >= 0 && (P.step >= first || (P.ways || []).some((w) => w === 'camp' + z || w === 'post' + z));
  const w = known && (world.waystones.find((q) => q.id === 'camp' + z) || world.waystones.find((q) => q.id === 'post' + z));
  if (w) { P.pos.set(w.x + 1.5, w.y, w.z + 0.5); P.yaw = 0; } else { const sp = world.spawn; P.pos.set(sp[0], sp[1], sp[2]); P.yaw = Math.PI; }
  let back = 0;
  if (s.edits) for (const k in s.edits) {
    const cx = Math.floor(+k / 4096), cz = +k - cx * 4096, a = s.edits[k], keep = [];
    for (let i = 0; i < a.length; i += 2) {
      const bx = cx * 16 + (a[i] & 15), bz = cz * 16 + ((a[i] >> 4) & 15);
      if (Math.hypot(bx - VILLAGE[0], bz - VILLAGE[1]) > R) { keep.push(a[i], a[i + 1]); continue; }
      const id = a[i + 1]; if (id > 0 && BLOCKS[id] && !BLOCKS[id].fluid) { P.blocks[id] = (P.blocks[id] || 0) + 1; back++; }
    }
    s.edits[k] = keep;
  }
  if (back) later(4, () => toast(`${back} block${back > 1 ? 's' : ''} you built in the city ${back > 1 ? 'were' : 'was'} put back in your block bag.`, '#9fe0ff'));
  return w ? w.name : 'the fountain in Valley City';
}
function applySave(s) {
  for (const k of R.PERSIST) if (s[k] !== undefined) P[k] = s[k];
  R.fixState(P);
  Object.assign(P, { hp: s.hp, blocks: s.blocks || {}, slot: s.slot || 0, home: s.home || 'village', ways: s.ways || ['village'], chests: s.chests || {}, step: s.step || 0, kc: s.kc || 0, stepT: +s.stepT || 0,
    ended: !!s.ended, playTime: s.playTime || 0, yaw: s.yaw || 0 });
  P.pos.set(s.x, s.y, s.z);
  P.arena = s.arena && typeof s.arena === 'object' ? { w: s.arena.w | 0, l: s.arena.l | 0, best: clamp(s.arena.best | 0, 0, AR.MAX_STAGE), medals: Math.max(0, s.arena.medals | 0) } : { w: 0, l: 0, best: 0, medals: 0 };
  for (const k in effects) delete effects[k];
  if (s.fx && typeof s.fx === 'object') for (const k in EFFECT_NAME) { const v = +s.fx[k]; if (v > 0 && v < 3600) { effects[k] = v; effTotal[k] = v; } }
  migrateSave(s); const woke = migrateWorld(s); fogReset(s.fog);
  { const ws = !woke && wakeSpot(world, P.pos.x, P.pos.y, P.pos.z); if (ws) { P.pos.set(ws[0], ws[1], ws[2]); later(2.5, () => toast('The lava has risen! Your hero wakes safely at ' + ws[3] + '.', '#ffd75e')); } } // a spot that is lava sea now (world v6)
  SW.load(s.sw); // (a save from before the Sunken Sea has no s.sw: if it stands in what is now deep water, it wakes in Port Coral)
  if (!woke && !s.sw && SW.wake()) later(2.5, () => toast('The Water dimension now lies under the Sunken Sea! You woke safe in Port Coral. Drink a Bubble Brew before you dive.', '#9fe0ff'));
  if (woke) { // reveal the towns of every dimension whose guardian is beaten; tell the player once
    for (const w of world.waystones) if (w.id.startsWith('camp') && bossBeaten(+w.id.slice(4))) fogRevealAt(w.x, w.z, 4);
    later(2.5, () => toast('The world has grown! Your hero wakes at ' + woke + '.', '#ffd75e'));
  }
  editDay = dayKey(); landHealed = false;
  if (s.edits && (s.ed !== editDay || (+s.wp || 1) < WORLD_PATCH)) { landHealed = Object.keys(s.edits).length > 0; s.edits = null; } // made on another day (or before the Woods and caves were rebuilt): the land has healed
  world.importEdits(s.edits);
}
setInterval(() => saveGame(), 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(true); });
window.addEventListener('pagehide', () => { saveGame(true, true); net.stop(); voice.stop(); });

// ------------------------------------------------------------ small UI helpers
// kind: 'now' = a note about the fight or an answer to a button just pressed (shows at once, even in a fight);
// 'keep' = a calm note that must never be lost (loot, quest done); anything else is a calm note. In a fight (combat
// HUD, see updateFightHud) calm notes wait in a queue and come one by one after the fight.
function toast(msg, color, kind) {
  if (kind !== 'now' && holdNote('t', msg, color, kind)) return;
  // a slim feed at the top edge, out of the way of the fight; the same message again just bumps a counter
  const box = $('toasts'), last = box.lastElementChild;
  if (last && last.dataset.m === msg) { const n = (+last.dataset.n || 1) + 1; last.dataset.n = n; last.textContent = msg + '  ×' + n; last.style.animation = 'none'; void last.offsetWidth; last.style.animation = ''; clearTimeout(last._t); last._t = setTimeout(() => last.remove(), 3100); return; }
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; d.dataset.m = msg; if (color) d.style.color = color;
  box.appendChild(d); d._t = setTimeout(() => d.remove(), 3100);
  while (box.children.length > (isTouch ? 3 : 4)) box.firstChild.remove();
}
// With a page, the Menu board or the map open, notes must never sit on its tabs, buttons or text (the Buy / Sell tabs,
// Coach notes, the Menu tiles...): keep the spot that covers the least (buttons, cells and the coach's bubble count most).
let toastPlaceQ = 0;
const openSheet = () => {
  const vis = (id) => { const e = $(id); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; };
  if (document.body.classList.contains('ui-open')) { const b = document.querySelector('#panel .pn-body'); if (b) return [b, '#panel .pn-win *']; }
  if (vis('menu') && vis('gameMenu')) return [$('gameMenu'), '#gameMenu *'];
  if (vis('mapview')) return [$('mapview'), '#mapview *'];
  return null;
};
function placeToasts() {
  toastPlaceQ = 0;
  const box = $('toasts'), sh = box.children.length ? openSheet() : null;
  box.classList.toggle('inpage', !!sh); if (!sh) return;
  const [body, sel] = sh, bw = box.offsetWidth, bh = box.offsetHeight; if (!bw || !bh) return;
  const busy = [], scr = new Map(), vr = (r) => r.width > 0 && r.height > 0;
  for (const e of document.querySelectorAll(sel + ', #coachLayer .c-bub')) {
    const hot = e.matches('button, input, select, textarea, .cell, .seg, .gslot, #coachLayer .c-bub'), w = e.matches('#coachLayer .c-bub') ? 30 : hot ? 10 : 1;
    if (!hot && ![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    let r = e.getBoundingClientRect(); const sc = e.closest('.scroll'); // a list shows only part of itself
    if (sc) { const v = scr.get(sc) || scr.set(sc, sc.getBoundingClientRect()).get(sc); r = { left: Math.max(r.left, v.left), right: Math.min(r.right, v.right), top: Math.max(r.top, v.top), bottom: Math.min(r.bottom, v.bottom) }; r.width = r.right - r.left; r.height = r.bottom - r.top; }
    if (vr(r)) busy.push([r, w]);
  }
  const cost = (x, y) => { let s = 0; for (const [r, w] of busy) s += Math.max(0, Math.min(x + bw, r.right) - Math.max(x, r.left)) * Math.max(0, Math.min(y + bh, r.bottom) - Math.max(y, r.top)) * w; return s; };
  // every spot on a 16 px grid over the page (a few hundred, only when a note comes or the page changes)
  const B = body.getBoundingClientRect(), x0 = Math.max(4, B.left + 4), y0 = Math.max(4, B.top + 4), x1 = Math.min(innerWidth, B.right) - bw - 4, y1 = Math.min(innerHeight, B.bottom) - bh - 4;
  let best = null;
  for (let y = y0; y <= Math.max(y0, y1); y += 16) for (let x = x0; x <= Math.max(x0, x1); x += 16) { const k = cost(x, y); if (!best || k < best[2]) best = [Math.round(x), Math.round(y), k]; }
  const ox = parseFloat(box.style.getPropertyValue('--tx')), oy = parseFloat(box.style.getPropertyValue('--ty'));
  if (best && !(Number.isFinite(ox) && cost(ox, oy) <= best[2] + 1)) { box.style.setProperty('--tx', best[0] + 'px'); box.style.setProperty('--ty', best[1] + 'px'); }
}
const queueToastPlace = () => { if (!toastPlaceQ) toastPlaceQ = requestAnimationFrame(placeToasts); };
new MutationObserver(queueToastPlace).observe($('toasts'), { childList: true });
new MutationObserver(queueToastPlace).observe($('panel'), { childList: true });
for (const id of ['menu', 'mapview']) if ($(id)) new MutationObserver(queueToastPlace).observe($(id), { attributes: true, attributeFilter: ['class'] });
let bannerT = 0, bannerLast = 0;
// kind 'calm': a banner that is not about the fight (a new zone, wings, a Companion grew...): it waits for the fight to end
function banner(big, small, kind) { if (kind === 'calm' && holdNote('b', big, small, kind)) return; $('banner').innerHTML = ''; $('banner').append(big); if (small) { const s = document.createElement('small'); s.textContent = small; $('banner').append(s); } $('banner').style.opacity = 1; bannerT = 2.6; }
// ---- combat HUD (2.16): while a fight is on, body has the class "fighting" (index.html dims the quest tracker,
// minimap, top buttons and other calm parts and makes the health and boss bars stronger). Calm notes and banners
// wait here and come back one by one about 2.5 s after the fight; nothing waits while a page or menu is open.
const HUD = { on: false, held: [], relAt: 0, seen: -1e9 };
function holdNote(type, a, b, kind) {
  if (!HUD.on || modal || document.body.classList.contains('ui-open')) return false;
  const same = HUD.held.find((n) => n.type === type && n.a === a);
  if (same) same.n++; else HUD.held.push({ type, a, b, kind, n: 1 });
  // a long fight: keep the queue short, dropping the oldest small talk first (never loot, quests or level-ups)
  while (HUD.held.length > 10) { const i = HUD.held.findIndex((n) => n.kind !== 'keep'); if (i < 0) break; HUD.held.splice(i, 1); }
  return true;
}
function updateFightHud() {
  const nw = performance.now();
  if (mode === 'play' && (mobs.some((m) => !m.dead && m.hp > 0 && ((m.aggro && m.pos.distanceTo(P.pos) < 16) || (time - (m.hitT || -99) < 4 && m.pos.distanceTo(P.pos) < 22))) || document.body.classList.contains('boss-on'))) { arFightT = time; HUD.seen = nw; }
  // the look lingers 2.5 real seconds after the fight (not game time: a slow phone runs game time slower)
  const on = mode === 'play' && nw - HUD.seen < 2500;
  if (on !== HUD.on) { HUD.on = on; document.body.classList.toggle('fighting', on); HUD.relAt = nw + 400; }
  if (mode !== 'play') { if (mode === 'title' || mode === 'select') HUD.held.length = 0; return; } // a story scene: the notes wait for it
  if ((on && !modal && !document.body.classList.contains('ui-open')) || !HUD.held.length || nw < HUD.relAt) return;
  const n = HUD.held[0];
  if (n.type === 'b' && bannerT > 0.3) return; // one banner at a time
  HUD.held.shift(); HUD.relAt = nw + (n.type === 'b' ? 2800 : 900);
  if (n.type === 'b') banner(n.a, n.b); else { toast(n.a, n.b, 'now'); for (let i = 1; i < Math.min(n.n, 9); i++) toast(n.a, n.b, 'now'); }
}
const floats = [];
function floatText(pos, text, color = '#fff', big = false, cls = '') {
  if (floats.length > 34) { floats[0].el.remove(); floats.shift(); }
  const crit = / crit|^crit/.test(cls || ''), el = document.createElement('div'); el.className = 'ftext' + (big ? ' big' : '') + (cls ? ' ' + cls : ''); el.textContent = text; el.style.color = color;
  $('floats').appendChild(el); floats.push({ el, pos: pos.clone().add(_j.set(rand(-0.45, 0.45), rand(0, 0.3), rand(-0.45, 0.45))), life: crit ? 1.35 : big ? 1.2 : 1 });
}
const _pv = new V3(), _j = new V3();
// Boss fights: fast hits merge into one counting total beside the boss; crits pop on their own beside it too. At most 3 per boss.
function bossNum(m, d, crit, color, note) {
  if (crit) { sideText(m, '✦' + d, '#ffd75e', 'crit'); return; }
  const f = m.numF;
  if (f && f.life > 0.35 && time - m.numT < 0.7 && floats.includes(f)) {
    m.numV += d; m.numN++; m.numT = time; f.life = 1.1; f.el.style.color = color;
    f.el.innerHTML = m.numV + '<small>' + m.numN + ' hits' + (note ? ' · ' + note : '') + '</small>';
    f.el.classList.remove('bump'); void f.el.offsetWidth; f.el.classList.add('bump'); f.h = f.el.offsetHeight || f.h;
  } else { m.numF = sideText(m, String(d), color, 'sum', note ? '<small>' + note + '</small>' : ''); m.numV = d; m.numN = 1; m.numT = time; }
}
function sideText(m, text, color, cls, extra = '') {
  const el = document.createElement('div'); el.className = 'ftext side ' + cls; el.textContent = text; if (extra) el.insertAdjacentHTML('beforeend', extra); el.style.color = color;
  $('floats').appendChild(el); const f = { el, m, pos: new V3(), rise: 0, life: cls === 'crit' ? 1 : 1.1, h: el.offsetHeight || 30 }; floats.push(f);
  const own = floats.filter((x) => x.m === m); while (own.length > 3) { const o = own.shift(); o.el.remove(); floats.splice(floats.indexOf(o), 1); }
  return f;
}
const _cr = new V3();
// the lowest edge of the top-centre boss HUD (boss bar, stage banner, boss move callout): numbers beside a boss stay below it
function bossHudBottom() {
  let y = 0; const b = $('bossbar'), bn = $('banner'), bc = $('bossCall');
  if (b && !b.classList.contains('hidden')) y = b.getBoundingClientRect().bottom;
  if (bn && +bn.style.opacity > 0.05) y = Math.max(y, bn.getBoundingClientRect().bottom);
  if (bc && bc.classList.contains('on')) y = Math.max(y, bc.getBoundingClientRect().bottom);
  return y;
}
function updateFloats(dt) {
  _cr.setFromMatrixColumn(camera.matrixWorld, 0);
  const side = floats.some((f) => f.m), top = side ? bossHudBottom() + 4 : 0, W = innerWidth, H = innerHeight;
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.life -= dt; let st = 0;
    if (f.m) { // stacked above the newest one by their real heights (a crit is taller); st: from the newest one's middle to the top of the stack
      f.rise += dt * 0.5; const m = f.m, own = floats.filter((x) => x.m === m), k = own.indexOf(f); f.pos.set(m.pos.x + _cr.x * (m.r + 1.1), m.pos.y + m.h * 0.7 + f.rise, m.pos.z + _cr.z * (m.r + 1.1));
      let off = 0; for (let j = own.length - 1; j > 0; j--) { off += (own[j].h + own[j - 1].h) / 2 + 2; if (j - 1 === k) f.el.style.marginTop = -off + 'px'; }
      if (k === own.length - 1) f.el.style.marginTop = '0px'; st = off + own[0].h / 2;
    }
    else f.pos.y += dt * 1.4;
    if (f.life <= 0) { f.el.remove(); floats.splice(i, 1); continue; }
    _pv.copy(f.pos).project(camera);
    if (_pv.z > 1) { f.el.style.display = 'none'; continue; }
    let x = (_pv.x + 1) * 50, y = (1 - _pv.y) * 50;
    if (f.m) { // keep boss numbers on screen, under the boss HUD and clear of the right-hand buttons
      y = Math.min(Math.max(y, (top + st) / H * 100), (H - 60) / H * 100);
      x = clamp(x, 60 / W * 100, isTouch ? 76 : 88);
    }
    f.el.style.display = ''; f.el.style.left = x + '%'; f.el.style.top = y + '%'; f.el.style.opacity = Math.min(1, f.life * 3);
  }
}
// delayed actions (meteor impacts, music returns)
const timers = [];
const later = (t, fn) => timers.push({ t, fn });
function updateTimers(dt) { for (let i = timers.length - 1; i >= 0; i--) { timers[i].t -= dt; if (timers[i].t <= 0) { const f = timers[i].fn; timers.splice(i, 1); try { f(); } catch (e) { console.error(e); } } } }
const pMats = new Map();
const pMat = (c) => { let m = pMats.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); pMats.set(c, m); } return m; };

// ------------------------------------------------------------ physics
function boxHits(x, y, z, hw, h) {
  const x0 = Math.floor(x - hw), x1 = Math.floor(x + hw), y0 = Math.floor(y), y1 = Math.floor(y + h - 0.01), z0 = Math.floor(z - hw), z1 = Math.floor(z + hw);
  for (let yy = y0; yy <= y1; yy++) for (let zz = z0; zz <= z1; zz++) for (let xx = x0; xx <= x1; xx++) if (world.solid(xx, yy, zz)) return true;
  return false;
}
function moveBody(e, dt) {
  const p = e.pos, v = e.vel; let hit = false;
  const nx = p.x + v.x * dt; if (boxHits(nx, p.y, p.z, e.hw, e.h)) { hit = true; v.x = 0; } else p.x = nx;
  const nz = p.z + v.z * dt; if (boxHits(p.x, p.y, nz, e.hw, e.h)) { hit = true; v.z = 0; } else p.z = nz;
  const ny = p.y + v.y * dt; e.onGround = false;
  if (boxHits(p.x, ny, p.z, e.hw, e.h)) {
    if (v.y < 0) { const sy = Math.floor(ny) + 1; if (!boxHits(p.x, sy, p.z, e.hw, e.h)) p.y = sy; e.onGround = true; }
    v.y = 0;
  } else p.y = ny;
  return hit;
}
const fluidAt = (x, y, z) => { const b = world.get(Math.floor(x), Math.floor(y), Math.floor(z)); return b === B.WATER || b === B.LAVA ? b : 0; };

// ------------------------------------------------------------ input
const keys = new Set();
const input = { act: false, actEdge: false, pow: false, jump: false, jumpEdge: false };
let locked = false, mouseDown = false;
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Tab') e.preventDefault();
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys.add(e.code);
  if (mode === 'cut') { if (e.code === 'Space' || e.code === 'Enter') cutNext(true); return; }
  if (mode !== 'play') return;
  if (modal === 'dialog') { if (['Space', 'Enter', 'KeyE'].includes(e.code)) dialogNext(); e.preventDefault(); return; }
  if (modal === 'ui') { if (e.code === 'Escape' || (e.code === 'KeyB' && UI.current === 'bag') || (e.code === 'KeyK' && UI.current === 'skills') || (e.code === 'KeyJ' && UI.current === 'quests') || (e.code === 'KeyG' && UI.current === 'guide') || (e.code === 'KeyN' && UI.current === 'book') || (e.code === 'KeyO' && UI.current === 'pet') || (e.code === 'KeyI' && UI.current === 'catalog')) UI.close(); return; }
  if (modal === 'ctl') { if (e.code === 'Enter' || e.code === 'Escape') { const b = $('ctlGo'); if (b) b.click(); } return; }
  if (modal === 'menu' && GMENU.key(e)) return; // the game menu: arrows, Enter, tile keys, B K J M
  if (modal === 'menu' && menuBack && e.code === 'Backspace') { e.preventDefault(); showGameMenu(); return; }
  if (modal) { if (e.code === 'Escape' || e.code === 'KeyM' || e.code === 'KeyP') closeModal(); return; }
  switch (e.code) {
    case 'Space': input.jumpEdge = true; e.preventDefault(); break;
    case 'KeyE': doInteract(); break;
    case 'KeyQ': usePotion(); break;
    case 'Digit1': skillKey(0); break; case 'Digit2': skillKey(1); break; case 'Digit3': skillKey(2); break;
    case 'Digit4': case 'KeyR': skillKey(3); break;
    case 'Digit5': useQuick(0); break; case 'Digit6': useQuick(1); break;
    case 'Tab': case 'KeyZ': switchElem(); break;
    case 'KeyC': case 'ControlLeft': case 'ControlRight': doRoll(); break;
    case 'KeyH': toggleMount(); break;
    case 'KeyT': synTap(); break; case 'KeyY': synSkill(1); break; case 'KeyU': synSkill(2); break;
    case 'KeyB': openUI('bag'); break; case 'KeyK': openUI('skills'); break; case 'KeyJ': openUI('quests'); break; case 'KeyG': openUI('guide'); break; case 'KeyN': openUI('book'); break; case 'KeyO': openUI('pet'); break; case 'KeyI': openUI('catalog'); break;
    case 'KeyM': openMap(); break;
    case 'Enter': case 'NumpadEnter': e.preventDefault(); exitLock(); UI.chatOpen(); break;
    case 'KeyV': P.fp = !P.fp; break;
    case 'KeyF': case 'BracketRight': cycleSlot(1); break; case 'BracketLeft': cycleSlot(-1); break;
    case 'Escape': case 'KeyP': openPause(); break;
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); input.act = false; input.pow = false; });
canvas.addEventListener('mousedown', (e) => {
  if (isTouch || mode !== 'play' || modal) return;
  audioInit();
  if (!locked) { try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (err) { /* not allowed here */ } }
  mouseDown = true;
  if (e.button === 0) { input.act = true; input.actEdge = true; }
  if (e.button === 2) { const cur = slots()[P.slot]; if (cur && cur.kind === 'block') placeBlockQuick(); else input.pow = true; } // right button: power attack (places a block on a block slot)
});
window.addEventListener('mouseup', (e) => { mouseDown = false; if (e.button === 0) input.act = false; if (e.button === 2) input.pow = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => {
  if (isTouch || mode !== 'play' || modal) return;
  if (locked || mouseDown) lookBy(e.movementX * 0.0026, e.movementY * 0.0026);
});
window.addEventListener('wheel', (e) => { if (mode !== 'play' || modal) return; cycleSlot(e.deltaY > 0 ? 1 : -1); }, { passive: true });
// no page zoom during play: block pinch (iOS ignores user-scalable=no), double-tap and ctrl+wheel zoom.
// The world map keeps its own pinch zoom: it zooms its canvas, never the page.
{
  const onMap = (t) => !!(t && t.closest && t.closest('#bigmap'));
  const stop = (e) => { if (!onMap(e.target)) e.preventDefault(); };
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches.length > 1 || (e.scale !== undefined && e.scale !== 1)) stop(e); }, { passive: false });
  document.addEventListener('dblclick', (e) => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }, { passive: false });
  window.addEventListener('wheel', (e) => { if (e.ctrlKey && !onMap(e.target)) e.preventDefault(); }, { passive: false });
  window.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && /^(Equal|Minus|NumpadAdd|NumpadSubtract|Digit0)$/.test(e.code)) e.preventDefault(); });
}
function cycleSlot(d) { const n = slots().length; P.slot = (P.slot + d + n) % n; drawHotbar(); }

// touch: joystick, look-drag, buttons
const joy = { id: null, x: 0, y: 0 };
let lookId = null, lookX = 0, lookY = 0, tapStart = null;
function joyMove(t) {
  const r = $('joy').getBoundingClientRect();
  let dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  joy.x = dx; joy.y = dy;
  $('joyKnob').style.transform = `translate(${dx * r.width * 0.3}px, ${dy * r.height * 0.3}px)`;
}
$('joy').addEventListener('touchstart', (e) => { e.preventDefault(); audioInit(); const t = e.changedTouches[0]; joy.id = t.identifier; joyMove(t); }, { passive: false });
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault(); audioInit();
  if (mode !== 'play' || modal) return;
  for (const t of e.changedTouches) if (lookId === null) { lookId = t.identifier; lookX = t.clientX; lookY = t.clientY; tapStart = { id: t.identifier, x: t.clientX, y: t.clientY, t: performance.now() }; }
}, { passive: false });
window.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) joyMove(t);
    else if (t.identifier === lookId) {
      lookBy((t.clientX - lookX) * 0.0058, (t.clientY - lookY) * 0.0046);
      lookX = t.clientX; lookY = t.clientY;
    }
  }
}, { passive: false });
const touchEnd = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; $('joyKnob').style.transform = ''; }
    if (t.identifier === lookId) lookId = null;
    if (tapStart && t.identifier === tapStart.id) {
      const ts = tapStart; tapStart = null;
      if (e.type === 'touchend' && performance.now() - ts.t < 350 && Math.hypot(t.clientX - ts.x, t.clientY - ts.y) < 16) screenTap(t.clientX, t.clientY);
    }
  }
};
window.addEventListener('touchend', touchEnd); window.addEventListener('touchcancel', touchEnd);
function holdBtn(id, down, up) {
  const el = $(id); if (!el) return;
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); audioInit(); el.classList.add('on'); down(); });
  const off = () => { el.classList.remove('on'); if (up) up(); };
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
const onTap = (id, fn) => { const el = $(id); if (el) el.addEventListener('click', (e) => { audioInit(); fn(e); }); };
holdBtn('tAct', () => { input.act = true; input.actEdge = true; }, () => { input.act = false; });
holdBtn('tPow', () => { input.pow = true; }, () => { input.pow = false; });
holdBtn('tJump', () => { input.jump = true; input.jumpEdge = true; }, () => { input.jump = false; });
holdBtn('tDodge', () => doRoll());
holdBtn('tPot', () => usePotion());
holdBtn('tUse', () => doInteract());
holdBtn('tMount', () => toggleMount());
holdBtn('elemBtn', () => switchElem());
for (let i = 0; i < 4; i++) holdBtn('sk' + i, () => skillKey(i));
{ const bt = $('bTravel'); if (bt) { const s = document.createElement('span'); s.className = 'svi'; s.innerHTML = IC.UI_ICONS.travel; bt.append(s); bt.addEventListener('click', () => { sfx.ui && sfx.ui(); openTravel(); }); } }
holdBtn('tSyn', () => synTap()); holdBtn('tFs1', () => synSkill(1)); holdBtn('tFs2', () => synSkill(2));
onTap('prompt', () => doInteract());
onTap('bMap', () => openMap()); onTap('mini', () => openMap());
onTap('bBag', () => openUI('bag')); onTap('bSkills', () => openUI('skills'));
onTap('bPause', () => openPause());
// phones: the quest box is a one-line compass chip; a tap opens the whole card for a while, a tap on the open card opens the quest book
let questOpenT = 0;
const questPeek = (sec) => { questOpenT = Math.max(questOpenT, time + sec); };
onTap('quest', () => { if (isTouch && $('quest').classList.contains('qmin')) { questPeek(12); sfx.ui(); } else openUI('quests'); });
onTap('bMapClose', () => closeModal()); onTap('menuClose', () => closeModal()); onTap('menuBack', () => showGameMenu());
onTap('menu', (e) => { if (e.target === $('menu') || e.target === $('gameMenu')) closeModal(); }); // tap the dimmed backdrop to close
onTap('dialog', () => dialogNext());

// ------------------------------------------------------------ hotbar (weapon / dig tool / carried blocks)
function slots() {
  const s = [{ kind: 'weapon' }, { kind: 'dig' }], max = isTouch ? 5 : 8;
  for (const id in P.blocks) if (P.blocks[id] > 0 && s.length < max) s.push({ kind: 'block', id: +id });
  return s;
}
let hotbarKey = '';
function drawHotbar() {
  const s = slots();
  if (P.slot >= s.length) P.slot = s.length - 1;
  const k = P.slot + '|' + s.map((x) => x.kind + (x.id || '') + ':' + (P.blocks[x.id] || '')).join(',');
  if (k === hotbarKey) return; hotbarKey = k;
  const hb = $('hotbar'); hb.innerHTML = '';
  s.forEach((sl, i) => {
    const d = document.createElement('div'); d.className = 'slot' + (i === P.slot ? ' sel' : '');
    if (sl.kind === 'weapon') { d.textContent = '⚔'; d.title = hero().weapon; }
    else if (sl.kind === 'dig') { d.textContent = '⛏'; d.title = 'Dig blocks and gather ore, herbs and crystals'; }
    else {
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const [u, v] = blockIconUV(sl.id); c.getContext('2d').drawImage(tileCanvas(), u, v, 16, 16, 0, 0, 16, 16);
      const em = document.createElement('em'); em.textContent = P.blocks[sl.id]; d.append(c, em); d.title = BLOCKS[sl.id].name;
    }
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); P.slot = i; drawHotbar(); sfx.ui(); });
    hb.appendChild(d);
  });
  const kind = s[P.slot].kind;
  $('tAct').textContent = kind === 'weapon' ? 'ATTACK' : kind === 'dig' ? 'DIG' : 'PLACE';
}

// ------------------------------------------------------------ control schemes, auto camera, auto-aim and tap to go
// Settings and the chooser screen live in js/controls.js. In the Easy and Tap schemes the camera has its own yaw
// (camYaw) that follows the hero by itself; P.yaw is always the way the hero faces (melee, skills, the model, the net).
const CTL = loadControls(isTouch);
const autoCam = () => CTL.scheme !== 'classic' && !P.fp;
let camYaw = P.yaw, yawSeen = NaN, lookT = -9;
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const viewYaw = () => (autoCam() ? camYaw : P.yaw);
// camera look from the mouse or a right-thumb drag
function lookBy(dx, dy) {
  dx *= CTL.sens; dy *= CTL.sens; lookT = time; coachLook += Math.abs(dx) * 57.3;
  if (autoCam()) camYaw -= dx; else P.yaw -= dx;
  P.pitch = clamp(P.pitch - dy, -1.45, 1.45);
}
// lock-on: m = the locked monster, hold = seconds the lock stays after ATTACK is let go (so skills aim at it too)
const aim = { m: null, hold: 0, pickT: 0, losT: 0, on: false };
let tapGoal = null, tapFightM = null;
const marker = targetMarker(THREE, scene);
const aimRange = () => { const h = hero(); return h.style === 'melee' ? Math.max(9, h.range + 6) : h.style === 'bomb' ? 22 : 28; };
const aimAlive = (m) => !!m && m.hp > 0 && foes().includes(m);
const flatDist = (m) => Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z);
function canSee(m) {
  const ox = P.pos.x, oy = P.pos.y + 1.5, oz = P.pos.z;
  const dx = m.pos.x - ox, dy = m.pos.y + m.h * 0.5 - oy, dz = m.pos.z - oz, d = Math.hypot(dx, dy, dz);
  if (d < 1.6) return true;
  const hit = world.raycast(ox, oy, oz, dx / d, dy / d, dz / d, d);
  return !hit || hit.dist > d - Math.max(0.9, m.r);
}
// the best monster to fight: close, in front of the hero or the camera, already fighting us, and visible
function pickTarget(prev, range = aimRange()) {
  const fx_ = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), vx = -Math.sin(viewYaw()), vz = -Math.cos(viewYaw());
  let best = null, bs = Infinity;
  for (const m of foes()) {
    if (!(m.hp > 0) || (m.stealth > 0.5 && !gear('seer')) || m.burrow > 0.5) continue;
    const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, hd = Math.hypot(dx, dz), d = Math.max(0, hd - m.r);
    if (d > range || Math.abs(m.pos.y - P.pos.y) > 9) continue;
    const c = hd > 0.01 ? Math.max((dx * fx_ + dz * fz) / hd, (dx * vx + dz * vz) / hd) : 1;
    let sc = (d + 1.5) * (1 + (1 - c) * 0.9);
    if (m.aggro) sc *= 0.8;
    if (m === prev) sc *= 0.55;
    if (sc >= bs || !canSee(m)) continue;
    bs = sc; best = m;
  }
  return best;
}
// turn the hero (and in Classic the camera) toward a monster; k = how quickly (1 = at once)
function faceTo(m, k) {
  const want = Math.atan2(-(m.pos.x - P.pos.x), -(m.pos.z - P.pos.z));
  P.yaw += wrapA(want - P.yaw) * Math.min(1, k);
}
function aimPitch(m, dt, k) {
  const hd = Math.max(0.5, flatDist(m)), dy = m.pos.y + m.h * 0.5 - (P.pos.y + 1.6);
  const want = clamp(Math.atan2(dy, hd) * 0.7 - 0.16, -0.65, m.big ? -0.05 : 0.4); // looking up at a big monster would swing the camera down to the floor
  P.pitch += (want - P.pitch) * Math.min(1, dt * k);
}
// is the ground ahead safe to walk onto by itself (no lava, no deep drop)?
function safeAhead(dx, dz) {
  const x = P.pos.x + dx * 1.1, z = P.pos.z + dz * 1.1, y = Math.floor(P.pos.y);
  for (let i = 0; i <= 4; i++) {
    const b = world.get(Math.floor(x), y - i, Math.floor(z));
    if (b === B.LAVA) return false;
    if (b === B.WATER) return i > 0;
    if (world.solid(Math.floor(x), y - i, Math.floor(z))) return true;
  }
  return false;
}
function tapReach(m) {
  const h = hero(), d = flatDist(m) - m.r;
  return h.style === 'melee' ? d <= h.range + 0.2 : d <= aimRange() * 0.85;
}
// movement the game makes for the player: tap to go, tap a monster, or a melee hero stepping up to the locked monster
function autoMoveDir(dt) {
  let dx = 0, dz = 0, s = 1;
  if (tapFightM && !aimAlive(tapFightM)) tapFightM = null;
  if (tapFightM) {
    const m = tapFightM, h = hero(), hd = flatDist(m), want = h.style === 'melee' ? h.range * 0.7 : aimRange() * 0.65;
    if (hd - m.r <= want || hd < 0.01) return null;
    dx = (m.pos.x - P.pos.x) / hd; dz = (m.pos.z - P.pos.z) / hd;
  } else if (tapGoal) {
    const g = tapGoal; g.t += dt; const gx = g.x - P.pos.x, gz = g.z - P.pos.z, d = Math.hypot(gx, gz);
    if (d < 0.6 || g.t > 14) { tapGoal = null; return null; }
    if (g.t - g.lastT > 1.4) { if (g.best - d < 0.6) { tapGoal = null; return null; } g.best = d; g.lastT = g.t; }
    dx = gx / d; dz = gz / d; s = Math.min(1, 0.5 + d * 0.25);
  } else {
    const m = aim.m, h = hero();
    if (!m || !aim.on || !input.act || h.style !== 'melee') return null;
    const hd = flatDist(m); if (hd - m.r <= h.range * 0.8 || hd - m.r > aimRange() + 2) return null;
    dx = (m.pos.x - P.pos.x) / hd; dz = (m.pos.z - P.pos.z) / hd;
  }
  if (!P.inFluid && !safeAhead(dx, dz)) { tapGoal = null; tapFightM = null; return null; }
  return { x: dx, z: dz, s };
}
// called from updatePlayer each frame (before the hero acts): keeps or finds the lock and turns toward it
function updateAim(dt) {
  const s = slots()[P.slot], weapon = !s || s.kind === 'weapon';
  const holding = weapon && !modal && ((CTL.aim && (input.act || input.actEdge || input.pow)) || !!tapFightM);
  aim.on = holding;
  if (aim.m && (!aimAlive(aim.m) || flatDist(aim.m) - aim.m.r > aimRange() * 1.4)) { aim.m = null; aim.pickT = 0; }
  if (holding) {
    aim.hold = 1.6; aim.pickT -= dt;
    if (tapFightM) aim.m = tapFightM;
    else if (!aim.m || aim.pickT <= 0) {
      aim.pickT = 0.35;
      if (aim.m) { aim.losT = canSee(aim.m) ? 0 : aim.losT + 0.35; if (aim.losT > 1.2) aim.m = null; }
      // dragging to look while holding ATTACK picks what the crosshair is on
      const c = time - lookT < 0.5 ? crossMob(aimRange()) : null;
      const was = aim.m; aim.m = c || pickTarget(aim.m) || aim.m;
      if (aim.m && aim.m !== was) cev('aimLock');
    }
    if (aim.m && (autoCam() || time - lookT > 0.45)) { faceTo(aim.m, dt * 14); if (!autoCam()) aimPitch(aim.m, dt, 3); }
  } else if (aim.hold > 0) { aim.hold -= dt; if (aim.hold <= 0) aim.m = null; }
  if (!CTL.aim && !tapFightM) aim.m = null;
}
// hero facing and the camera that follows behind (Easy and Tap schemes)
function steerHero(dt, ml) {
  if (!autoCam()) return;
  const locked = !!aim.m && aim.on;
  if (!locked && ml > 0.15 && P.rollT <= 0) P.yaw += wrapA(Math.atan2(-wish.x, -wish.z) - P.yaw) * Math.min(1, dt * 10);
  if (time - lookT < 1.2) return; // the player just looked around: leave the camera alone for a moment
  const diff = wrapA(P.yaw - camYaw);
  if (locked) { camYaw += diff * Math.min(1, dt * 3); aimPitch(aim.m, dt, 2); }
  else if (ml > 0.15) {
    if (Math.abs(diff) < 2.5) camYaw += Math.sin(diff) * 1.15 * Math.min(1, ml) * dt;
    P.pitch += (-0.22 - P.pitch) * Math.min(1, dt * 1.2);
  }
}
// Tap scheme: a quick tap on the screen walks to that spot, or fights the monster under the finger
const _ray = new V3();
function screenTap(cx, cy) {
  if (CTL.scheme !== 'tap' || mode !== 'play' || modal || P.down) return;
  const r = canvas.getBoundingClientRect(); let best = null, bd = 64;
  for (const m of foes()) {
    if (!(m.hp > 0) || (m.stealth > 0.5 && !gear('seer'))) continue;
    _a.set(m.pos.x, m.pos.y + m.h * 0.5, m.pos.z);
    if (_a.distanceTo(camera.position) > 60 + Math.max(0, cam.d - 4.6)) continue; // the same reach from the hero, whatever the camera distance
    _a.project(camera); if (_a.z > 1 || _a.z < -1) continue;
    const d = Math.hypot(r.left + (_a.x + 1) / 2 * r.width - cx, r.top + (1 - _a.y) / 2 * r.height - cy);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) {
    const s = slots()[P.slot]; if (s && s.kind !== 'weapon') { P.slot = 0; drawHotbar(); }
    tapFightM = best; aim.m = best; aim.hold = 1.6; tapGoal = null; sfx.ui(); return;
  }
  _ray.set((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
  const hit = world.raycast(camera.position.x, camera.position.y, camera.position.z, _ray.x, _ray.y, _ray.z, 60 + Math.max(0, cam.d - 4.6));
  if (!hit) return;
  const x = hit.x + hit.nx + 0.5, z = hit.z + hit.nz + 0.5, y = hit.ny === 1 ? hit.y + 1 : hit.y;
  if (Math.hypot(x - P.pos.x, z - P.pos.z) < 1) return;
  tapFightM = null; tapGoal = { x, y, z, t: 0, lastT: 0, best: Infinity }; sfx.ui();
}
// skill buttons and keys: with auto-aim, face the locked (or best) monster first so the skill flies at it
function skillKey(i) {
  if (CTL.aim && mode === 'play' && !modal && !P.down && P.skills[i] && !(P.cds[i] > 0)) {
    let m = aimAlive(aim.m) ? aim.m : null;
    if (!m) m = crossMob(30) || pickTarget(null, aimRange() + 6);
    if (m) { aim.m = m; aim.hold = Math.max(aim.hold, 1.6); faceTo(m, 1); if (autoCam()) yawSeen = P.yaw; }
  }
  useSkill(i);
}
// the Controls screen: after a new hero's first dialog, and from the Menu (openControls is also on G for ui.js)
function openControls(first = false, done) {
  if (mode !== 'play' || modal === 'ctl' || chooserOpen()) return;
  if (modal === 'ui') UI.close();
  if (modal === 'menu') show('menu', false);
  modal = 'ctl'; exitLock(); input.act = false; tapGoal = null; tapFightM = null;
  openChooser({ isTouch, ctl: CTL, first, sfx: (n) => { if (sfx[n]) sfx[n](); }, onDone: () => {
    modal = null; P.safeT = Math.max(P.safeT, 0.5); camYaw = P.yaw; aim.m = null;
    if (!first) toast(`Controls: ${ctlName()}${CTL.aim ? ' · auto-aim on' : ''}`, '#9fe0ff');
    if (done) done();
  } });
}
const ctlName = () => ({ classic: isTouch ? 'Classic' : 'Mouse camera', easy: isTouch ? 'Easy' : 'Auto camera', tap: 'Tap to go' }[CTL.scheme]);
function askControls(next) {
  if (!CTL.chosen) openControls(true, next); else if (next) next();
}

// ------------------------------------------------------------ camera & aiming
const camT = new V3(), fwd = new V3(), _a = new V3(), _b = new V3(), _c = new V3();
let camClose = false; // the camera is squeezed against the hero: hide the model so it does not fill the screen
// Camera distance (Menu > Settings > Camera, kept per device in aod_camdist). Near is the old close camera (4.6 m
// behind the hero's head); Normal (7 m, the default) and Far (9.5 m) pull back and a little up, so the hero is smaller
// and more of the world ahead shows. Riding and wing flight pull back a bit more (in proportion). The wall pull-in
// snaps in at once (never look through a wall) and eases back out, so pillars, tree trunks, cave tunnels and the
// city's narrow streets do not pump the camera in and out. With a wall, bush or house right behind, the camera first
// tries a higher line over it (up to 3 m more, eased) before it squeezes in close. The usual lift above the aim line
// is small (at most ~0.6 m), so the Classic crosshair still points true. First person (P.fp) and the boss camera
// (bossFrame) are unchanged; my own wing aura fades and folds smaller when the camera is close (end of updateCamera).
const CAM_DISTS = { near: 4.6, normal: 7, far: 9.5 }, CAM_NAMES = { near: 'Near', normal: 'Normal', far: 'Far' }, CAM_ORDER = ['near', 'normal', 'far'];
let camSet = CAM_DISTS[store.get('aod_camdist')] ? store.get('aod_camdist') : 'normal';
function setCamDist(k) { camSet = CAM_DISTS[k] ? k : 'normal'; store.set('aod_camdist', camSet); }
const cam = { d: 0, t: 0, ex: 0 }; // the eased camera distance now (0 = not placed yet) and the extra rise over a wall
const camLift = (d) => Math.max(0, d - 4.6) * 0.12;
function updateCamera() {
  const cp = Math.cos(P.pitch), vy = viewYaw(); yawSeen = P.yaw;
  fwd.set(-Math.sin(vy) * cp, Math.sin(P.pitch), -Math.cos(vy) * cp);
  const rx = Math.cos(vy), rz = -Math.sin(vy), up = P.riding && mountMesh ? (mountMesh.userData.seatY || 1) : 0;
  const dt = clamp(time - cam.t, 0, 0.1); cam.t = time;
  if (P.fp) { cam.d = 0; camT.set(P.pos.x, P.pos.y + 1.62 + up, P.pos.z); camera.position.copy(camT); _cl.set(camT.x + fwd.x * 10, camT.y + fwd.y * 10, camT.z + fwd.z * 10); }
  else {
    camT.set(P.pos.x, P.pos.y + 1.75 + up, P.pos.z);
    let off = 0.55;
    if (world.solid(Math.floor(camT.x + rx * 0.8), Math.floor(camT.y), Math.floor(camT.z + rz * 0.8))) off = 0;
    camT.x += rx * off; camT.z += rz * off;
    const base = CAM_DISTS[camSet], extra = P.riding ? 1 : camSet !== 'near' && WING.fly && !P.onGround ? 1.2 : 0;
    const want = base + extra * base / 4.6;
    // how far back the camera can go on the line that rises ex metres more at full distance
    const probe = (ex) => {
      for (let d = 0.3; d <= want; d += 0.2) if (world.solid(Math.floor(camT.x - fwd.x * d), Math.floor(camT.y - fwd.y * d + camLift(d) + ex * d / want), Math.floor(camT.z - fwd.z * d))) return Math.max(0.2, d - 0.3);
      return want;
    };
    // is the line from the hero's middle to the camera clear (a bush or a fence between the camera and the hero)?
    const midClear = (ex) => {
      for (let d = 0.6; d <= want; d += 0.3) if (world.solid(Math.floor(camT.x - fwd.x * d), Math.floor(camT.y - 1.3 * (1 - d / want) - fwd.y * d + camLift(d) + ex * d / want), Math.floor(camT.z - fwd.z * d))) return false;
      return true;
    };
    // a wall, fence, bush or house right behind: look over it from a little higher (eased) rather than squeeze in close
    const score = (d, ex) => d - (midClear(ex) ? 0 : 2) - ex * 0.1;
    let best = probe(0), ex = 0;
    if (best < want - 0.5 || !midClear(0)) {
      let bs = score(best, 0);
      for (const e of [1.5, 3]) { const d = probe(e), sc = score(d, e); if (sc > bs + 0.5) { bs = sc; best = d; ex = e; } }
    }
    cam.ex = (cam.ex || 0) + (ex - (cam.ex || 0)) * Math.min(1, dt * 3);
    const dist = cam.ex > 0.02 ? probe(cam.ex) : best; // what is clear on the line the camera is on now
    cam.d = !(cam.d > 0) || dist < cam.d ? dist : cam.d + (dist - cam.d) * Math.min(1, dt * 2.5);
    camera.position.set(camT.x - fwd.x * cam.d, camT.y - fwd.y * cam.d + camLift(cam.d) + cam.ex * cam.d / want, camT.z - fwd.z * cam.d);
    camClose = cam.d < 1.25;
    _cl.set(camT.x + fwd.x * 10, camT.y + fwd.y * 10, camT.z + fwd.z * 10);
    if (bossCam.k > 0.01 && bossCam.f) { bossFrame(bossCam.f, rx, rz, up); camera.position.lerp(_cb, bossCam.k); _cl.lerp(_clb, bossCam.k); camClose = camera.position.distanceTo(camT) < 1.25; }
  }
  if (shake > 0) { camera.position.x += rand(-1, 1) * shake * 0.25; camera.position.y += rand(-1, 1) * shake * 0.25; }
  if (punch.t > 0) { const k = punch.a * (punch.t / punch.d) ** 2; camera.position.x += punch.x * k; camera.position.y -= k * 0.35; camera.position.z += punch.z * k; } // hit punch along the blow
  FAIR.cam(camera, _cl, camT, fwd); // the Starwheel's view / a booth game's view
  camera.lookAt(_cl);
  // my own wing aura: fade it when the camera is close behind it (Near, or pulled in by a wall), so even the biggest
  // pair never fills the view (fainter and folded smaller); full size and strength from about 6.7 m back
  const gw = P.model && P.model.userData.parts && P.model.userData.parts.gw;
  if (gw) { const k = P.fp ? 1 : clamp((camera.position.distanceTo(camT) - 2.2) / 4.5, 0, 1); wingFade(gw, Math.max(0.2, k), 0.6 + 0.4 * k); }
}
let shake = 0;
// Boss camera: in a boss fight the camera pulls back by the boss's size and stays above the hero's head, looking a little
// down past the hero at the boss, so a tall boss and its wind-up stay in view (before, aiming at a tall boss tilted the
// camera up, which swung it down to the floor). It eases out once when the fight starts and stays steady until a few
// seconds after it ends. In Classic the camera only pulls back along the aim line, so the crosshair still points true.
const bossCam = { m: null, f: null, k: 0, t: 0 }, _bx = new THREE.Box3(), _cl = new V3(), _cb = new V3(), _clb = new V3();
const bossCamOk = (m) => m.big && m.kind !== 'totem' && m.hp > 0 && mobs.includes(m);
function bossCamTick(dt) {
  let best = null, bd = 26;
  if (!P.fp && !P.down) for (const m of mobs) {
    if (!m.big || m.kind === 'totem' || !(m.hp > 0) || Math.abs(m.pos.y - P.pos.y) > 16) continue;
    const d = flatDist(m) - m.r; if (d < bd && (m.aggro || m.kind === 'arena' || d < 12)) { bd = d; best = m; }
  }
  if (best) { bossCam.m = best; bossCam.t = 3; }
  else if ((bossCam.t -= dt) <= 0 || (bossCam.m && !bossCamOk(bossCam.m))) bossCam.m = null;
  if (P.fp) bossCam.m = null;
  bossCam.k += ((bossCam.m ? 1 : 0) - bossCam.k) * Math.min(1, dt * 1.8);
  if (bossCam.m) bossCam.f = bossCam.m; else if (bossCam.k < 0.01) bossCam.f = null; // keep framing the last boss while easing home (it may have just died)
  // Easy and Tap: turn the camera gently to face the boss (unless the player just looked around), so the boss is never
  // between the pulled-back camera and the hero
  if (bossCam.m && autoCam() && time - lookT >= 1.2) { const m = bossCam.m; camYaw += wrapA(Math.atan2(-(m.pos.x - P.pos.x), -(m.pos.z - P.pos.z)) - camYaw) * Math.min(1, dt * 1.5) * bossCam.k; }
}
// where the boss camera sits (_cb) and looks (_clb)
function bossFrame(m, rx, rz, up) {
  if (m.camM !== m.model) { m.camM = m.model; _bx.setFromObject(m.model); m.camH = Math.max(m.h, _bx.max.y - _bx.min.y); } // long necks reach above userData.h
  const H = m.camH, D = clamp(4 + H * 0.75 + m.r * 0.6, 7, 16), fly = Math.max(0, m.pos.y - P.pos.y), mid = m.pos.y + H * 0.5;
  if (autoCam()) {
    const vy = viewYaw(), dx = -Math.sin(vy), dz = -Math.cos(vy);
    _cb.set(camT.x - dx * D + rx * 0.55, P.pos.y + up + 2 + D * 0.3 + fly * 0.4, camT.z - dz * D + rz * 0.55);
    const along = clamp((m.pos.x - P.pos.x) * dx + (m.pos.z - P.pos.z) * dz, 3, 14) * 0.55;
    _clb.set(P.pos.x + dx * along, P.pos.y + 1.2 + Math.max(0, mid - P.pos.y - 1.2) * 0.6, P.pos.z + dz * along);
  } else {
    _cb.set(camT.x - fwd.x * D, Math.max(camT.y - fwd.y * D, camT.y + 0.4 + D * 0.15), camT.z - fwd.z * D);
    _clb.set(camT.x + fwd.x * 10, camT.y + fwd.y * 10, camT.z + fwd.z * 10);
  }
  // pull in before a wall or cave roof: at once, but step back out slowly, so walking past pillars does not pump the camera in and out
  const vx = _cb.x - camT.x, vyy = _cb.y - camT.y, vz = _cb.z - camT.z, L = Math.hypot(vx, vyy, vz) || 1;
  let k = 1; for (let d = 0.6; d <= L; d += 0.3) if (world.solid(Math.floor(camT.x + vx / L * d), Math.floor(camT.y + vyy / L * d), Math.floor(camT.z + vz / L * d))) { k = Math.max(0.05, (d - 0.4) / L); break; }
  const dt = clamp(time - (bossCam.wt || 0), 0, 0.1); bossCam.wt = time;
  bossCam.wk = k < (bossCam.wk ?? 1) ? k : bossCam.wk + (k - bossCam.wk) * Math.min(1, dt * 2.5);
  if (bossCam.wk < 0.999) _cb.set(camT.x + vx * bossCam.wk, camT.y + vyy * bossCam.wk, camT.z + vz * bossCam.wk);
}
// the monster to aim at: the auto-aim lock, else the one under the crosshair (with a little aim assist), or null
function aimMob(maxDist = 34) {
  if (aim.m && aim.hold > 0 && aimAlive(aim.m) && flatDist(aim.m) - aim.m.r <= maxDist) return aim.m;
  return crossMob(maxDist);
}
function crossMob(maxDist) {
  let best = null, bd = isTouch ? 0.9 : 0.97;
  for (const m of foes()) {
    _b.set(m.pos.x - camT.x, m.pos.y + m.h * 0.5 - camT.y, m.pos.z - camT.z);
    const l = _b.length(); if (l > maxDist || l < 0.5) continue;
    const dot = _b.dot(fwd) / l; if (dot > bd) { bd = dot; best = m; }
  }
  return best;
}
// where the crosshair points in the world
function aimPoint(out, maxDist = 40) {
  const best = aimMob(maxDist);
  if (best) return out.set(best.pos.x, best.pos.y + best.h * 0.5, best.pos.z);
  if (autoCam()) { // the camera may look elsewhere: shoot the way the hero faces
    const p = clamp(P.pitch + 0.2, -0.8, 0.8), cp = Math.cos(p), dx = -Math.sin(P.yaw) * cp, dy = Math.sin(p), dz = -Math.cos(P.yaw) * cp, oy = muzzleY();
    const h = world.raycast(P.pos.x, oy, P.pos.z, dx, dy, dz, maxDist), d = h ? Math.max(3, h.dist) : maxDist;
    return out.set(P.pos.x + dx * d, oy + dy * d, P.pos.z + dz * d);
  }
  const hit = world.raycast(camT.x, camT.y, camT.z, fwd.x, fwd.y, fwd.z, maxDist);
  const d = hit ? Math.max(3, hit.dist) : maxDist;
  return out.set(camT.x + fwd.x * d, camT.y + fwd.y * d, camT.z + fwd.z * d);
}
const muzzleY = () => P.pos.y + 1.2 + (P.riding && mountMesh ? (mountMesh.userData.seatY || 1) : 0);
// direction from the hero's hand to whatever the crosshair points at
function aimDir(out) { return aimPoint(out).sub(_a.set(P.pos.x, muzzleY(), P.pos.z)).normalize(); }

// ------------------------------------------------------------ player
function onLevelUp() {
  recalc(); P.hp = P.maxHp; sfx.level(); stinger('levelup');
  toast(`Level up! You are now level ${P.level} — +2 SP`, '#ffd75e', 'now');
  { const g = R.fitBag(P); if (g > 0) toast(`Your bag grew: ${P.bag.length} slots (+${g})`, '#9fe8a0', 'keep'); }
  fx.levelUp(_a.set(P.pos.x, P.pos.y, P.pos.z)); cev('levelUp', { level: P.level }); UI.badges();
  checkWings();
}
// level 30: every hero's wing aura awakens (also on load, for heroes who were already 30 before wings existed)
function checkWings(late) {
  const id = R.grantWings(P); if (!id) return;
  recalc(); UI.badges();
  const worn = P.equip.wings && P.equip.wings.id === id, how = isTouch ? 'tap JUMP again in the air to double jump, hold it to float' : 'press SPACE again in the air to double jump, hold it to float';
  later(late ? 3 : 1.2, () => {
    banner('Wings!', `${ITEMS[id].name} ${worn ? 'shimmer on your back' : 'wait in your bag'}`, 'calm'); sfx.level();
    if (P.model) fx.aura(P.model, 'buff', 0xe8f6ff, 2);
    toast(`Your wing aura awakens: ${how}. Aeris the Wingwright, next to the smithy, can make them stronger.`, '#cfe8ff'); UI.tip('wings');
  });
}
function gainXp(n) { if (R.gainXp(P, n * (1 + ST.xp / 100))) onLevelUp(); }
// hands out { xp, coins, sp, items } and announces it
function giveReward(r, title, color = '#ffd75e') {
  const g = R.grant(P, r, ST);
  if (title) toast(title, color, 'keep');
  if (g.lines.length) toast(g.lines.join('  ·  '), '#ffe9a0', 'keep');
  if (g.levels) onLevelUp(); else recalc();
  UI.badges(); return g;
}
function heal(n) { if (P.down || n <= 0) return; P.hp = Math.min(P.maxHp, P.hp + n); floatText(_a.set(P.pos.x, P.pos.y + 2, P.pos.z), '+' + Math.round(n), '#7dff8a'); }
let potCd = 0;
function usePotion() {
  if (mode !== 'play' || modal || P.down || potCd > 0) return;
  if (P.hp >= P.maxHp) return;
  const i = R.bestPotion(P, 1 - P.hp / P.maxHp);
  if (i < 0) { toast('No potions left — merchants in every camp sell them', undefined, 'now'); sfx.error(); return; }
  potCd = 0.8; useItem(i);
}
// the recorded cue for drinking / eating / reading an item (js/sfxcues.js "items and actions")
function itemCue(it) {
  const u = it.use || {};
  if (u.home) return 'use_scroll';
  if (u.cure) return 'use_antidote';
  if (it.potion) return 'use_potion';
  if (/elixir|tonic|draught/i.test(it.name)) return 'use_elixir';
  return 'use_food';
}
function useItem(i) {
  const e = P.bag[i], it = e && ITEMS[e.id];
  if (!it) return { ok: false, msg: 'Nothing there.' };
  if (P.down) return { ok: false, msg: 'Not while you are down.' };
  if (it.type === 'mount') { R.learnMount(P, it.mount); P.bag[i] = null; Sfx.play('use_mount'); return { ok: true, msg: `${it.name} learned! Press ${isTouch ? 'MOUNT' : 'H'} to ride.` }; }
  if (it.type === 'seed') return { ok: false, msg: 'Plant seeds in a farm plot in Valley Village.' };
  if (it.type !== 'consumable') return { ok: false, msg: 'That cannot be used.' };
  if (it.use && it.use.fair) return FAIR.useItem(i, e, it);
  if (it.lvl && P.level < it.lvl) return { ok: false, msg: `${it.name} needs level ${it.lvl}.` };
  const u = it.use, f = R.potency(P, it), weak = f < 0.98 ? ` (only ${Math.round(f * 100)}% strength at your level)` : '';
  if (u.pet) { if (!P.pet) return { ok: false, msg: 'You have no Companion to feed yet.' }; if (P.pet.lvl >= D.PET_MAX) return { ok: false, msg: `${P.pet.name} is already at the highest level.` }; e.n--; if (e.n <= 0) P.bag[i] = null; if (pet) { pet.act = 1; fx.aura(pet.model, 'heal', 0x9fe0ff, 1); } petXp(D.petNeed(P.pet.lvl) * u.pet); Sfx.play('use_treat', { item: e.id }); return { ok: true, msg: `${P.pet.name} loved the ${it.name}!` }; }
  if (u.heal && !u.buff && P.hp >= P.maxHp) return { ok: false, msg: 'You are already at full health.' };
  if (u.heal) cev('potionUse', { id: e.id });
  if (u.home) { const w = homeSpot(); if (UI.isOpen()) UI.close(); flash(); teleport(w.x, w.y, w.z); fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.2, 0x9fe0ff); }
  if (u.cure) { if (!(P.deb.poison > 0 || P.deb.burn > 0 || P.deb.slow > 0 || P.deb.root > 0) && !u.heal) return { ok: false, msg: 'Nothing to cure.' }; P.deb.poison = P.deb.burn = P.deb.slow = P.deb.root = 0; }
  if (u.blast) { // Thunder Flask: a thunderclap around the hero
    let n = 0; for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 7 + m.r && Math.abs(m.pos.y - P.pos.y) < 5) { hitMob(m, ST.atk * u.blast * f, dx / (d || 1) * 0.8, dz / (d || 1) * 0.8, { elem: P.elem, skill: true }); n++; } }
    fx.ring(P.pos.x, P.pos.y, P.pos.z, 7, 0x9fe0ff); fx.burst(_a.set(P.pos.x, P.pos.y + 1.2, P.pos.z), 0xffe066, 24, 6); shake = Math.max(shake, 0.4); Sfx.play('use_flask');
    e.n--; if (e.n <= 0) P.bag[i] = null;
    return { ok: true, msg: n ? `Thunderclap! ${n} monster${n > 1 ? 's' : ''} hit${weak}.` : 'Thunderclap! (no monsters were close enough)' };
  }
  if (u.heal) heal(P.maxHp * u.heal * f);
  if (u.effect) {
    addEffect(u.effect, u.dur); e.n--; if (e.n <= 0) P.bag[i] = null; Sfx.play('use_brew', { item: u.effect });
    const how = u.effect === 'phoenix' ? 'If you are defeated, you rise again once.' : u.effect === 'fly' ? (isTouch ? 'Hold JUMP to rise, DOWN to sink.' : 'Hold SPACE to rise, SHIFT to sink.') : u.effect === 'breath' ? 'Breathe underwater: no air needed.' : 'Heat and lava cannot burn you.';
    return { ok: true, msg: `${it.name}: ${EFFECT_NAME[u.effect]} for ${Math.round(effects[u.effect])} s. ${how}` };
  }
  if (u.buff) { for (const k in u.buff) if (k !== 'dur' && u.buff[k]) R.addBuff(P, k, u.buff[k] * f, u.buff.dur); recalc(); }
  e.n--; if (e.n <= 0) P.bag[i] = null; Sfx.play(itemCue(it), { item: /stew|soup|chowder/i.test(it.name) ? 'stew' : e.id });
  return { ok: true, msg: `Used ${it.name}${weak}.` };
}
const wayById = (id) => world.waystones.find((w) => w.id === id) || world.waystones[0];
// where you wake: by the fountain in Valley City, or at the last inn you paid to sleep in
function homeSpot() {
  const m = /^inn(\d+)$/.exec(P.home || ''), t = m && world.towns && world.towns[m[1]];
  if (t && t.bed) return { x: t.bed[0], y: t.bed[1], z: t.bed[2], name: `the inn at ${t.name || ZONE_INFO[m[1]].place}` };
  const sp = world.spawn; if (sp) return { x: sp[0], y: sp[1], z: sp[2], name: 'the fountain in Valley City' };
  const w = world.waystones[0]; return { x: w.x + 1.5, y: w.y, z: w.z + 0.5, name: 'Valley City' };
}
const bossBeaten = (z) => (P.bosses[z] || 0) > 0 || shardWon(z);
// waystones wake only once the dimension's guardian has fallen (the city's is always awake)
let gmWays = false, gmGod = false, gmHide = false, gmFly = false; // game master switches (test mode, this session only)
// game master: tap a spot on the world map to do something there (teleport me or a player): { text, fn(x, z) }
let mapPick = null;
let mapMark = null; // { x, z, label, big } while the map shows a spot picked in the Item Catalogue (openMapAt)
// the main waystone of the next dimension of the story also wakes when the one before it is won, so a hero can travel
// straight on to the next chapter instead of walking there
const prevStoryZone = (z) => { const k = D.STORY.indexOf(z); return k > 0 ? D.STORY[k - 1] : -1; };
const wayEarly = (w) => !w.id.startsWith('post') && prevStoryZone(w.zone) >= 0 && bossBeaten(prevStoryZone(w.zone)) && !!(P.tips && P.tips['wk_' + w.zone]);
const wayOpen = (w) => gmWays || w.id === 'village' || bossBeaten(w.zone) || wayEarly(w);
// what wakes a sleeping waystone, in words (for the waystone itself and the hints)
function wayWakeText(w) {
  const z = w.zone, pz = !w.id.startsWith('post') ? prevStoryZone(z) : -1, g = (zz) => ZONE_INFO[zz].boss.name.split(',')[0];
  if (pz >= 0 && !bossBeaten(z)) return bossBeaten(pz) ? `Talk to ${ZONE_INFO[z].keeper || 'the camp keeper'} here at the camp and the waystone will wake.` : `It wakes once ${g(pz)}, the guardian of the ${ZONE_INFO[pz].name}, has fallen and you have spoken to ${ZONE_INFO[z].keeper || 'the camp keeper'} here.`;
  return `It will only wake once ${g(z)}, the guardian of the ${ZONE_INFO[z].name}, has fallen.`;
}
// the camp keeper of the next dimension wakes its waystone for a hero who has won the dimension before it
// (the first talk after that); returns the keeper's lines, or null when there is nothing to say about it
function keeperWake(key) {
  const m = /^keeper(\d+)$/.exec(key || ''); if (!m) return null;
  const z = +m[1], pz = prevStoryZone(z), w = world.waystones.find((q) => q.zone === z && !q.id.startsWith('post'));
  const t = P.tips || (P.tips = {});
  if (!w || pz < 0 || t['wk_' + z] || !bossBeaten(pz)) return null;
  t['wk_' + z] = 1;
  if (!P.ways.includes(w.id)) P.ways.push(w.id);
  if (bossBeaten(z)) return null; // it was awake already
  Sfx.play('waystone_wake'); fx.pillar(w.x + 0.5, w.y, w.z + 0.5, 1.4, 0x9fe0ff, 24); saveGame();
  toast(`Waystone awakened: ${w.name}. Travel here from any waystone.`, '#9fe0ff');
  return [`You beat ${ZONE_INFO[pz].boss.name.split(',')[0]}! Then you are a friend of this camp.`, `There — I have woken the ${w.name} waystone for you. From any waystone you can now travel straight here.`];
}
const isMate = (o) => isMatePid(o.pid);

// ---- looking out from under the water (blue haze) or from inside lava (orange glow)
const UW_COL = new THREE.Color(0x0d4a7a), LV_COL = new THREE.Color(0xc8400c);
let fogBase = null;
function underView() {
  const f = scene.fog; if (!f) return;
  const c = camera.position, b = fluidAt(c.x, c.y, c.z);
  if (b) {
    if (!fogBase) fogBase = { near: f.near, far: f.far };
    const deep = b === B.WATER ? clamp((SEA - c.y) / 18, 0, 1) : 1;
    f.color.copy(b === B.WATER ? UW_COL : LV_COL).multiplyScalar(b === B.WATER ? 1 - deep * 0.6 : 1);
    f.near = b === B.WATER ? 1 : 0; f.far = b === B.WATER ? 34 - deep * 12 : 5;
    if (scene.background && scene.background.isColor) scene.background.copy(f.color);
  } else if (fogBase) { f.near = fogBase.near; f.far = fogBase.far; fogBase = null; }
}
// ------------------------------------------------------------ survival potions: flying, water breathing, heat ward
// The Sunken Abyss, the Sky Isles and the Magma Heart (world.special) can only be reached and survived with these.
// Effects run on a timer; air runs out underwater (surface or find a bubble vent), heat builds up in the Magma Heart.
const AIR_MAX = 15, HEAT_FILL = 12, FEATHER_T = 6;
const EFFECT_ITEM = { breath: 'potion_breath', fly: 'potion_fly', heat: 'potion_heat', phoenix: 'phoenix' };
const EFFECT_NAME = { breath: 'Water breathing', fly: 'Flying', heat: 'Heat ward', phoenix: 'Phoenix blessing' };
const EFFECT_COL = { breath: 0x4cc0ff, fly: 0xe8f6ff, heat: 0xff7a3c, phoenix: 0xff9a3c };
const QUICK_ITEMS = ['potion_breath', 'potion_fly', 'potion_heat'];
const effects = {}, effTotal = {};
const SURV = { air: AIR_MAX, heat: 0, hurtT: 0, feather: 0, down: false, under: false, hot: false, vent: false, said: {} };
const accIs = (id) => !!(P.equip.accessory && P.equip.accessory.id === id);
const airMax = () => AIR_MAX * (accIs('acc_pearl') ? 2 : 1);
const hasFx = (k) => (effects[k] || 0) > 0;
// ---- visible gear (wings, helmet, mask, boots): their powers are ST.fn (rpg.calcStats; names in data.js GEAR_FN)
const gear = (k) => !!(ST.fn && ST.fn[k]);
const canBreathe = () => hasFx('breath') || gear('breath'), heatProof = () => hasFx('heat') || gear('heat');
// wings: double jump (tier 1+), hold JUMP to float (1) or glide (2+); tier 3+ take off with a third JUMP and fly on a
// meter that refills on the ground (tier 4: no meter, faster). No wing flight in arena fights, on a mount or in water.
const WING = { fly: false, left: 0, beat: 0, glide: false, flyT: 0, max: -1 };
const WST = { air: 0, fly: 0, glide: 0, beat: 0, wet: 0 }; let wetT = 0; // what the wing aura on my hero shows (models.js wingAnim)
const wingMax = () => (ST.wing && ST.wing.t >= 3 ? ST.wing.flight : -1); // seconds of flight; 0 = endless
const flyingNow = () => hasFx('fly') || WING.fly;
function wingTakeOff() {
  if (WING.fly || wingMax() < 0 || P.riding || P.inFluid || P.down) return false;
  if (arenaOn()) { sayOnce('arenafly', 'No flying in the Battle Arena!', '#ffd75e', 6); return false; }
  if (wingMax() > 0 && WING.left < 1) { sayOnce('wingtired', 'Your wings are tired: land to let them rest.', '#cfe8ff', 4); return false; }
  WING.fly = true; cev('fly'); WING.flyT = 0; WING.beat = 1; P.vel.y = Math.max(P.vel.y, 6); sfx.flap(); sfx.djump();
  fx.burst(_a.set(P.pos.x, P.pos.y + 1.2, P.pos.z), 0xe8f6ff, 12, 3); UI.tip('wingfly');
  return true;
}
function wingLand(msg) { if (!WING.fly) return; WING.fly = false; if (msg) { SURV.feather = FEATHER_T; toast(msg, '#cfe8ff', 'now'); } }
function updateWings(dt) {
  const mx = wingMax();
  if (mx !== WING.max) { WING.max = mx; WING.left = Math.max(0, mx); } // new wings: a full meter
  WING.beat = Math.max(0, WING.beat - dt * 2.2);
  if (mx < 0) WING.fly = false;
  if (WING.fly) {
    WING.flyT += dt;
    if (P.riding || P.inFluid || arenaOn()) wingLand();
    else if (P.onGround && WING.flyT > 0.4 && !(input.jump || keys.has('Space'))) wingLand();
    else if (mx > 0) { WING.left -= dt; if (WING.left <= 0) { WING.left = 0; wingLand('Your wings are tired. You float gently down…'); } else if (WING.left + dt > 5 && WING.left <= 5) sayOnce('wing5', 'Wings tiring: find a place to land!', '#ffd75e', 6); }
  } else if (mx > 0 && (P.onGround || P.inFluid)) WING.left = Math.min(mx, WING.left + dt * mx / 6); // rest on the ground: full again in 6 s
  if (mx > 0 && WING.left > mx) WING.left = mx;
  if (WING.fly && !P.onGround) Sfx.hold('fly', Math.min(1, Math.hypot(P.vel.x, P.vel.y, P.vel.z) / 14)); else Sfx.release('fly');
}
// gear that lets you walk on water / lava: stand on the top of the surface unless you hold DOWN
function fluidWalk() {
  if (P.vel.y > 0 || downHeld()) return;
  const ww = gear('waterwalk'), lw = gear('lavawalk'); if (!ww && !lw) return;
  const X = Math.floor(P.pos.x), Z = Math.floor(P.pos.z), y = Math.floor(P.pos.y - 0.02), b = world.get(X, y, Z);
  if (!((ww && b === B.WATER) || (lw && b === B.LAVA)) || world.get(X, y + 1, Z) === b) return;
  if (P.pos.y - (y + 1) > -0.45) { P.pos.y = y + 1; P.vel.y = 0; P.onGround = true; P.jumps = 0; }
}
// treasure sense (Seer's Visor, Starseer Mask): unopened chests nearby sparkle
let treasureT = 0;
function treasureSense(dt) {
  if (!gear('treasure') || !world.chests || (treasureT -= dt) > 0) return;
  treasureT = 1.6;
  for (const c of world.chests) {
    if (P.chests[c.id]) continue;
    const d = Math.hypot(c.x + 0.5 - P.pos.x, c.z + 0.5 - P.pos.z);
    if (d < 36 && Math.abs(c.y - P.pos.y) < 24) { fx.pillar(c.x + 0.5, c.y + 1, c.z + 0.5, 0.6, 0xffe680, isTouch ? 8 : 14); if (d > 6) sayOnce('treasure', 'Your visor tingles: a treasure chest is near! Look for the golden sparkle.', '#ffe680', 60); }
  }
}
const lampPower = () => (gear('lamp2') ? 1 : gear('lamp') ? 0.6 : 0);
const downHeld = () => !modal && (SURV.down || keys.has('ShiftLeft') || keys.has('ShiftRight') || keys.has('KeyX'));
function sayOnce(k, msg, col, every = 20) { if ((SURV.said[k] || -1e9) + every > time) return; SURV.said[k] = time; toast(msg, col, 'now'); }
function addEffect(k, dur) {
  if (k === 'fly' && accIs('acc_feather')) dur *= 1.5;
  effects[k] = Math.min((effects[k] || 0) + dur, dur * 2); effTotal[k] = effects[k];
  if (k === 'fly') { SURV.feather = 0; if (P.riding) dismount(); P.vel.y = Math.max(P.vel.y, 4); }
  if (k === 'breath') SURV.air = airMax();
  if (k === 'heat') SURV.heat = 0;
  fx.aura(P.model, 'buff', EFFECT_COL[k], 1.5);
}
function effectEnded(k) {
  if (k === 'fly') { SURV.feather = FEATHER_T; toast('Your flight is over. You float gently down…', '#cfe8ff', 'now'); }
  else if (k === 'breath') toast(SURV.under ? 'Water breathing is over: swim up for air!' : 'Water breathing has worn off.', '#ff9080', 'now');
  else if (k === 'heat') toast(SURV.hot ? 'Heat ward is over: get out of the heat!' : 'Heat ward has worn off.', '#ff9080', 'now');
  else if (k === 'phoenix') toast('The Phoenix blessing has faded.', '#ffd75e');
  sfx.error();
}
// harm from the surroundings (drowning, heat): armour does not help
function envHurt(d, why) {
  if (gmGod || mode !== 'play' || P.down || P.safeT > 0 || modal === 'menu') return;
  d = Math.max(1, Math.round(d)); P.hp -= d; P.hurtT = 0.35; P.calmT = 0; sfx.hurt(); shake = Math.max(shake, 0.2);
  $('hurt').style.opacity = 1; setTimeout(() => { $('hurt').style.opacity = 0; }, 180);
  floatText(_a.set(P.pos.x, P.pos.y + 2.1, P.pos.z), '-' + d, why === 'air' ? '#9fe0ff' : '#ff9a4c');
  if (P.hp <= 0) downPlayer();
}
function updateSurvival(dt) {
  for (const k in effects) {
    const was = effects[k]; effects[k] -= dt;
    if (was > 10 && effects[k] <= 10) { toast(`${EFFECT_NAME[k]} ends in 10 seconds!`, '#ffd75e', 'now'); sfx.error(); }
    if (effects[k] <= 0) { delete effects[k]; effectEnded(k); }
  }
  if (SURV.feather > 0) SURV.feather -= dt;
  // air and the Sunken Sea: js/survival.js (drain, vents, the swell, the rescue bubble, Bubble Brew warnings)
  SW.water(dt);
  // (the lava work's bounce check goes here, beside the heat below; the heat part is unchanged)
  // heat: builds up inside the Magma Heart unless you drank an Ember Ward Tonic
  const hot = !!(world.isHot && world.isHot(P.pos.x, P.pos.y + 1, P.pos.z));
  if (hot && !SURV.hot && !heatProof()) sayOnce('hot', 'It is scorching in here! Drink an Ember Ward Tonic, wear a Magmaward Helm, or get out.', '#ff9a4c', 15);
  SURV.hot = hot;
  if (hot && !heatProof() && !P.down) {
    SURV.heat = Math.min(1, SURV.heat + dt / (HEAT_FILL * (accIs('acc_ember') ? 2 : 1)));
    if (SURV.heat >= 1) { SURV.hurtT -= dt; if (SURV.hurtT <= 0) { SURV.hurtT = 1; envHurt(P.maxHp * 0.1, 'heat'); sayOnce('burn', 'Too hot! You are burning!', '#ff9a4c', 4); } }
  } else SURV.heat = Math.max(0, SURV.heat - dt / 4);
  treasureSense(dt);
}
function resetSurvival() { SURV.air = airMax(); SURV.heat = 0; SURV.hurtT = 0; SURV.feather = 0; }
const SW = createSurvival({
  P, world, SURV, airMax, canBreathe, effects, effTotal, toast: (m, c) => toast(m, c, 'now'), sayOnce, sfx, fluidAt, envHurt, teleport, isTouch, dayKey, viewYaw,
  burst: (x, y, z, col, n, sp) => fx.burst(_a.set(x, y, z), col, n, sp), zone: () => curZone, alive: () => !P.down,
  addItem: (id, n) => { const full = R.addItem(P, id, n); if (!full) UI.badges(); return full; }, cev: (k) => cev(k),
});
function survivalMeters() {
  const am = airMax();
  return SW.meters({
    air: SURV.under || SURV.air < am - 0.05 ? SURV.air / am : null,
    heat: SURV.hot || SURV.heat > 0.01 ? SURV.heat : null,
    flying: flyingNow(), swimming: !!P.inFluid,
    effects: Object.keys(effects).filter((k) => effects[k] > 0).map((k) => ({ id: EFFECT_ITEM[k], name: EFFECT_NAME[k], left: effects[k], total: effTotal[k] || effects[k] })),
    wing: wingMax() > 0 && (WING.fly || WING.left < wingMax() - 0.05) ? { left: WING.left, total: wingMax(), fly: WING.fly, id: P.equip.wings ? P.equip.wings.id : '' } : null,
    gear: { breath: gear('breath'), heat: gear('heat'), fly: wingMax() >= 0 }, // the survival panel stops asking for potions the gear replaces
  });
}
function quickItems() { const n = {}; for (const e of P.bag) if (e && QUICK_ITEMS.includes(e.id)) n[e.id] = (n[e.id] || 0) + e.n; return QUICK_ITEMS.filter((id) => n[id] && !gearCovers(id)).map((id) => ({ id, n: n[id] })); }
// no potion buttons for what your gear already does (goggles: breathing, Magmaward: heat, flying wings: flight)
const gearCovers = (id) => (id === 'potion_breath' && gear('breath')) || (id === 'potion_heat' && gear('heat')) || (id === 'potion_fly' && wingMax() >= 0);
// the two quick-use slots (pinned from the bag; next to the skills; keys 5 and 6)
const itemCount = (id) => P.bag.reduce((n, e) => n + (e && e.id === id ? e.n || 1 : 0), 0);
function quickSlots() { return (P.quick || ['', '']).map((id) => ({ id: id || '', n: id ? itemCount(id) : 0 })); }
function pinQuick(k, id) { if (!Array.isArray(P.quick)) P.quick = ['', '']; const o = P.quick.indexOf(id); if (id && o >= 0) P.quick[o] = ''; P.quick[k] = id || ''; UI.badges(); if (id) cev('quickPin', { k }); }
function useQuick(k) {
  if (mode !== 'play' || P.down) return;
  const id = (P.quick || [])[k];
  if (!id) { toast(`Quick slot ${k + 1} is empty: open the Bag, tap an item and choose "Quick slot ${k + 1}"`, undefined, 'now'); openUI('bag'); return; }
  if (!itemCount(id)) { toast(`No ${ITEMS[id] ? ITEMS[id].name : 'items'} left`, undefined, 'now'); sfx.error(); return; }
  useItemId(id);
}
function useItemId(id) {
  const i = P.bag.findIndex((e) => e && e.id === id);
  if (i < 0) { toast('You have none left.', undefined, 'now'); return { ok: false }; }
  const r = useItem(i); recalc(); UI.badges(); if (r && r.msg) toast(r.msg, r.ok ? '#7dff8a' : undefined, 'now'); return r;
}
function hurtPlayer(d, src, me, st) {
  if (gmGod) return;
  if (mode !== 'play' || P.down || P.safeT > 0 || modal === 'dialog' || modal === 'menu' || modal === 'ui') return;
  if (P.rollT > 0 && st !== 'burn') { floatText(_a.set(P.pos.x, P.pos.y + 2.1, P.pos.z), 'Dodged!', '#cfe8ff'); return; }
  d *= R.elemDefMult(ST, P.elem, me) * (1 - ST.guard);
  d = Math.max(1, Math.round(d - ST.def));
  if (arenaOn()) d = Math.min(d, Math.round(P.maxHp * AR.ABILITY_CAP)); // Battle Arena: no single blow takes more than this (direct hits are capped lower by the boss)
  if (P.barrier > 0) { const ab = Math.min(P.barrier, d); P.barrier -= ab; d -= ab; if (d <= 0) { floatText(_a.set(P.pos.x, P.pos.y + 2.1, P.pos.z), 'Blocked', '#cfe8ff'); return; } }
  P.hp -= d; P.hurtT = 0.35; P.calmT = 0; sfx.hurt(); shake = Math.max(shake, 0.25); traitHurt();
  if (P.riding) dismount();
  $('hurt').style.opacity = 1; setTimeout(() => { $('hurt').style.opacity = 0; }, 180);
  floatText(_a.set(P.pos.x, P.pos.y + 2.1, P.pos.z), '-' + d, '#ff7a6a');
  if (src && gear('steady')) { /* Stormguard Helm: you keep your footing */ }
  else if (src && st === 'pull') { const dx = src.x - P.pos.x, dz = src.z - P.pos.z, l = Math.hypot(dx, dz) || 1, f = Math.min(16, l * 2.2); P.vel.x += dx / l * f; P.vel.z += dz / l * f; P.vel.y = Math.max(P.vel.y, 4); UI.tip('pull'); }
  else if (src) { const dx = P.pos.x - src.x, dz = P.pos.z - src.z, l = Math.hypot(dx, dz) || 1; P.vel.x += dx / l * 5; P.vel.z += dz / l * 5; P.vel.y = Math.max(P.vel.y, 3); }
  if (st && st !== 'pull') applyStatus(st, d);
  synAdd(PS.SYN.hurt * d / P.maxHp);
  if (synTrain && P.hp < 1) P.hp = 1; // Synergy training never knocks you down
  if (P.hp <= 0) downPlayer();
}
function downPlayer() {
  if (hasFx('phoenix')) { // Phoenix Feather: rise again at once
    delete effects.phoenix; P.hp = Math.round(P.maxHp * 0.5); P.safeT = 3; resetSurvival();
    fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.6, 0xff9a3c, 26); fx.ring(P.pos.x, P.pos.y, P.pos.z, 5, 0xffd75e); sfx.level();
    banner('Phoenix Feather!', 'You rise again'); return;
  }
  P.hp = 0; P.down = true; P.revive = 0; P.spin = null; closeModal(); P.counts.deaths++; stinger('death'); cev('down');
  P.deb.slow = P.deb.root = P.deb.burn = P.deb.poison = 0;
  $('bRespawn').textContent = arenaOn() ? 'Leave the arena' : 'Respawn at waystone';
  if (arenaOn()) { P.downT = 1e9; $('downText').textContent = ARENA_DOWN; show('downed'); return; } // the arena: wait for a teammate or the end of the stage
  const friends = [...others.values()].some((o) => !o.down && isMate(o));
  P.downT = friends ? 30 : 0;
  $('downText').textContent = friends ? 'You are down! A teammate can revive you by standing next to you.' : `You were defeated! You will wake at ${respawnSpot().name}${R.deathCost(P) ? ` and lose ${R.deathCost(P)} coins` : ''}.`;
  show('downed');
}
// where a fallen hero wakes: out in a dimension, at that dimension's camp inn (no long walk back from the city);
// in the Valley, by the fountain or at the inn you last paid for
function respawnSpot() {
  const z = curZone, t = z > 0 && world.towns && world.towns[z];
  if (t && t.bed) return { x: t.bed[0], y: t.bed[1], z: t.bed[2], name: `${t.innName || 'the inn'} at ${t.name}` };
  const w = z > 0 && world.waystones.find((q) => q.id === 'camp' + z);
  if (w) return { x: w.x + 1.5, y: w.y, z: w.z + 0.5, name: ZONE_INFO[z].name };
  return homeSpot();
}
const ARENA_DOWN = 'You are down! A teammate can help you up by standing next to you, and you get up anyway when the boss falls.';
function respawn() {
  if (arenaOn()) { arenaExit('leave'); return; }
  P.down = false; show('downed', false); cev('respawn');
  P.coins -= R.deathCost(P); recalc(); P.hp = P.maxHp; resetSurvival();
  const w = respawnSpot();
  teleport(w.x, w.y, w.z);
  P.safeT = 3; toast(`You wake up in ${w.name}`);
}
onTap('bRespawn', respawn);
function teleport(x, y, z) {
  dismount(); P.pos.set(x, y, z); P.vel.set(0, 0, 0); sceneT = performance.now();
  zoneHold = 9; // a jump, not a walk over a border: the zone (banner, music, tips) changes at once
  world.update(x, z, 40);
  let g = world.groundBelow(x, Math.min(WH - 2, y + 3), z);
  if (boxHits(x, g, z, P.hw, P.h)) { // a trunk or a rock where the hero stood (the world changed since the save): step aside first
    for (let r = 1, done = false; r <= 3 && !done; r++) for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r], [r, r], [-r, r], [r, -r], [-r, -r]]) {
      const gg = world.groundBelow(x + dx, Math.min(WH - 2, y + 3), z + dz);
      if (Math.abs(gg - g) <= 2 && !boxHits(x + dx, gg, z + dz, P.hw, P.h)) { x += dx; z += dz; g = gg; P.pos.x = x; P.pos.z = z; done = true; break; }
    }
  }
  while (boxHits(x, g, z, P.hw, P.h) && g < WH - 3) g++;
  P.pos.y = g; fx.clear();
}
// Dug too deep: a hole you cannot walk or jump out of. While standing still on the ground, search the spots you
// can reach on foot (step up one block when there is head room, drop down up to 4); if none of them is 4 blocks
// higher or 10 steps away and the hole was dug (player edits around you), you are trapped: after 3 s a "Go home"
// button shows. It goes away by itself once you are out.
let stuck = false, stuckT = 0, stuckChk = 0;
function dugNear(x, y, z) { // removed blocks within 3 across and from your feet up to 8 above
  let n = 0;
  for (let cx = (x - 3) >> 4; cx <= (x + 3) >> 4; cx++) for (let cz = (z - 3) >> 4; cz <= (z + 3) >> 4; cz++) {
    const m = world.edits.get(cx * 4096 + cz); if (!m) continue;
    for (const [i, id] of m) {
      if (id !== B.AIR) continue;
      const bx = cx * 16 + (i & 15), bz = cz * 16 + ((i >> 4) & 15), by = i >> 8;
      if (Math.abs(bx - x) <= 3 && Math.abs(bz - z) <= 3 && by >= y - 1 && by <= y + 8 && ++n >= 2) return true;
    }
  }
  return false;
}
function trapped() {
  const sx = Math.floor(P.pos.x), sy = Math.floor(P.pos.y + 0.05), sz = Math.floor(P.pos.z);
  const air = (x, y, z) => !world.solid(x, y, z);
  const stand = (x, y, z) => air(x, y, z) && air(x, y + 1, z) && world.solid(x, y - 1, z);
  if (wingMax() >= 0 || !stand(sx, sy, sz) || !dugNear(sx, sy, sz)) return false; // wings that fly lift you out
  const up = ST.wing && ST.wing.t >= 1 ? 2 : 1; // a double jump (wings) climbs two blocks
  const seen = new Set([sx + ',' + sy + ',' + sz]), q = [[sx, sy, sz]];
  for (let i = 0; i < q.length; i++) {
    if (q.length > 600) return false; // a big space: not a pit
    const [x, y, z] = q[i];
    if (y >= sy + 4 || Math.abs(x - sx) + Math.abs(z - sz) >= 10) return false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz; let ny = null;
      if (stand(nx, y, nz)) ny = y; // walk
      for (let k = 1; k <= up && ny === null; k++) { if (!air(x, y + k + 1, z)) break; if (stand(nx, y + k, nz)) ny = y + k; } // jump up
      if (ny === null && air(nx, y, nz) && air(nx, y + 1, nz)) for (let k = 1; k <= 4; k++) if (stand(nx, y - k, nz)) { ny = y - k; break; } // drop
      if (ny === null) continue;
      const kk = nx + ',' + ny + ',' + nz; if (!seen.has(kk)) { seen.add(kk); q.push([nx, ny, nz]); }
    }
  }
  return true;
}
function setStuck(on) {
  if (stuck === on) return; stuck = on; show('bUnstuck', on);
  if (on) toast('Dug too deep? Tap "Go home" to get out of the hole.');
}
function stuckCheck(dt) {
  if (mode !== 'play' || P.down || P.riding || P.inFluid || flyingNow()) { stuckT = 0; if (mode !== 'play' || P.down) setStuck(false); return; }
  if ((stuckChk -= dt) > 0) return;
  stuckChk = 0.5;
  if (!P.onGround) return;
  if (trapped()) { stuckT += 0.5; if (stuckT >= 3) setStuck(true); } else { stuckT = 0; setStuck(false); }
}
function goHomeUnstuck() {
  if (mode !== 'play' || P.down) return;
  const w = homeSpot(); if (UI.isOpen()) UI.close(); flash(); teleport(w.x, w.y, w.z);
  fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.2, 0x9fe0ff); P.safeT = 2; stuckT = 0; setStuck(false);
  toast(`Back at ${w.name}. Tip: dig stairs, not a straight hole, so you can walk back up.`); saveGame();
}
onTap('bUnstuck', goHomeUnstuck);
function switchElem() {
  if (mode !== 'play' || modal || P.down) return;
  if (P.elems.length < 2) { toast('You know only one element. Pass a temple trial to learn another.', undefined, 'now'); return; }
  const e = R.nextElem(P); recalc(); sfx.elem(e); cev('elemSwitch', { elem: e });
  floatText(_a.set(P.pos.x, P.pos.y + 2.3, P.pos.z), ELEMENTS[e].icon + ' ' + ELEMENTS[e].name, elemCss(e), true);
  fx.ring(P.pos.x, P.pos.y, P.pos.z, 2.2, elemColor(e));
}
function doRoll() {
  if (mode !== 'play' || modal || P.down || P.rollCd > 0 || P.inFluid) return;
  cev('roll'); if (hazards.some((h) => !h.fired && inHazard(h, P.pos))) cev('rollDodge'); // rolled out of a red mark
  { const s = quest[P.step]; if (s && s.type === 'do' && s.what === 'roll') { P.kc++; if (P.kc >= (s.n || 1)) later(0.5, () => { if (quest[P.step] === s) advance(); }); } }
  if (P.riding) dismount();
  let dx = wish.x, dz = wish.z; const l = Math.hypot(dx, dz);
  if (l < 0.2) { dx = -Math.sin(P.yaw); dz = -Math.cos(P.yaw); } else { dx /= l; dz /= l; }
  P.rollX = dx; P.rollZ = dz; P.rollT = 0.32; P.rollCd = 1.1; P.safeT = Math.max(P.safeT, 0.42); sfx.roll();
  fx.burst(_a.set(P.pos.x, P.pos.y + 0.3, P.pos.z), 0xdddddd, 6, 2);
}
function buildMount() {
  if (mountMesh) { scene.remove(mountMesh); mountMesh = null; }
  if (P.riding && MD.mountModel) { mountMesh = MD.mountModel(P.mount); skyFx.prepare(mountMesh); scene.add(mountMesh); }
}
function dismount() { if (!P.riding) return; P.riding = false; buildMount(); }
function toggleMount() {
  if (mode !== 'play' || modal || P.down) return;
  if (P.riding) { dismount(); return; }
  if (!P.mount) { toast('You have no mount yet. Earn one in the Dimension of Sand, or ask Stablemaster Jory.', undefined, 'now'); return; }
  if (P.inFluid) { toast('You cannot ride here.', undefined, 'now'); return; }
  P.riding = true; cev('ride'); buildMount(); Sfx.play('mount_call'); fx.burst(_a.set(P.pos.x, P.pos.y + 0.5, P.pos.z), 0xffffff, 10, 3); UI.tip('mount');
}
const mountSpeed = () => { const it = ITEMS['mount_' + P.mount]; return it ? it.mspeed : 1.6; };

const wish = new V3();
function updatePlayer(dt) {
  const h = hero();
  P.atkCd -= dt; P.hurtT -= dt;
  if (P.stopT > 0 && !P.stopNew) P.stopT -= dt; else { P.stopNew = false; P.atkT = Math.max(0, P.atkT - dt * (P.atkRate || 3.4)); if (P.atkT <= 0) P.atkRate = 0; } // hit-stop holds the swing pose (cooldowns keep running)
  if (punch.t > 0) punch.t = Math.max(0, punch.t - dt); if (P.lunge && !P.down) lungeTick(dt); P.safeT -= dt; P.rollCd -= dt; P.castT -= dt; potCd -= dt;
  for (let i = 0; i < 4; i++) if (P.cds[i] > 0) P.cds[i] -= dt;
  if (P.buffs.length && R.tickBuffs(P, dt)) recalc();
  if (P.down) {
    P.vel.x = P.vel.z = 0; P.vel.y -= gravity() * dt; moveBody(P, dt);
    if (P.downT > 0) {
      let near = false;
      const helpers = []; for (const o of others.values()) if (!o.down && o.pos.distanceTo(P.pos) < 2.8) { near = true; helpers.push(o.pid); }
      P.revive = near ? P.revive + dt : 0;
      P.downT -= dt;
      $('downText').textContent = near ? `Being revived… ${Math.max(0, 3 - P.revive).toFixed(1)}s` : arenaOn() ? ARENA_DOWN : `You are down! A teammate can revive you by standing next to you. (${Math.ceil(P.downT)}s)`;
      if (P.revive >= 3) { net.send({ t: 'revived', by: helpers }); fx.party('revive', { pos: P.pos }); P.down = false; show('downed', false); P.hp = Math.round(P.maxHp * 0.4); P.safeT = 2; toast('Revived! Thank your teammate.', '#7dff8a', 'now'); sfx.level(); }
      else if (P.downT <= 0) respawn();
    }
    return;
  }
  if (ST.regen > 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + ST.regen * dt);
  // out of a fight for 6 s: health slowly comes back (about 3% a second); not near a boss / mini boss, not in the arena
  P.calmT = (P.calmT || 0) + dt;
  if (P.calmT > 6 && P.hp < P.maxHp && !P.down && !arenaOn() && !mobs.some((m) => m.big && Math.abs(m.pos.x - P.pos.x) < 40 && Math.abs(m.pos.z - P.pos.z) < 40)) P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.03 * dt);
  if (!autoCam() || P.yaw !== yawSeen) camYaw = P.yaw; // classic, or something else turned the hero (teleport, load)
  let mx = 0, my = 0;
  if (!modal) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) my += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) my -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    mx += joy.x; my -= joy.y;
  }
  let ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  if (FAIR.hold(dt, ml)) return; // seated on a Castle Fair ride or bench (js/fair.js)
  updateWings(dt);
  const fl = fluidAt(P.pos.x, P.pos.y + 0.5, P.pos.z), flying = flyingNow();
  // Shift sinks while flying or swimming; otherwise it is sprint
  const sprint = (!fl && !flying && (keys.has('ShiftLeft') || keys.has('ShiftRight'))) || Math.hypot(joy.x, joy.y) > 0.92;
  coachMove(dt, sprint);
  const vy = viewYaw(), fx_ = -Math.sin(vy), fz = -Math.cos(vy), rx = Math.cos(vy), rz = -Math.sin(vy);
  wish.set(fx_ * my + rx * mx, 0, fz * my + rz * mx);
  if (ml > 0.15 || modal) { tapGoal = null; if (ml > 0.15) tapFightM = null; }
  else { const am = autoMoveDir(dt); if (am) { wish.set(am.x * am.s, 0, am.z * am.s); ml = am.s; } }
  steerHero(dt, ml);
  P.inFluid = !!fl; if ((fl || flying) && P.riding) dismount();
  updateDebuffs(dt); updateSurvival(dt); if (P.down) return;
  const T = updateMechanics(dt), rooted = P.deb.root > 0;
  let speed = 6.2 * h.speed * ST.speed * (P.riding ? mountSpeed() : sprint ? 1.35 : 1) * T.spd * (P.deb.slow > 0 ? 0.55 : 1) * (rooted ? 0 : 1);
  if (fl) speed *= (h.swim || gear('swim') ? 1.1 : 0.62) * (fl === B.WATER && canBreathe() ? 1.45 : fl === B.LAVA && heatProof() ? 1.3 : 1);
  else if (flying) speed *= WING.fly && ST.wing.endless ? 1.6 : 1.3;
  else if (WING.glide) speed *= 1.25;
  const acc = Math.min(1, dt * (P.onGround || fl ? 14 : flying ? 9 : 6) * T.acc);
  P.vel.x += (wish.x * speed - P.vel.x) * acc; P.vel.z += (wish.z * speed - P.vel.z) * acc;
  if (P.rollT > 0) { P.rollT -= dt; P.vel.x = P.rollX * 13; P.vel.z = P.rollZ * 13; }
  const jumpHeld = !modal && (keys.has('Space') || input.jump), jumpEdge = !modal && input.jumpEdge;
  if (flying && !(fl && downHeld())) {
    // Cloudwalk Draught: hold jump to rise, down to sink, otherwise drift very slowly down
    const vy = jumpHeld ? 6 : downHeld() ? -7 : -0.6;
    P.vel.y += (vy - P.vel.y) * Math.min(1, dt * 6);
    if (P.pos.y > WH - 4 && P.vel.y > 0) P.vel.y = 0;
    P.jumps = 0;
  } else if (fl) {
    P.vel.y = Math.max(-3, P.vel.y - 8 * dt);
    if (jumpHeld) P.vel.y = 4.4;
    else if (downHeld()) P.vel.y = -4.2;
    SW.swim(fl); // the open Sunken Sea's swell keeps a hero without breath under the surface
    P.jumps = 0;
  } else {
    P.vel.y = Math.max(-30, P.vel.y - gravity() * dt);
    const jv = (curZone === 8 ? 10.6 : 8.8) * T.jump * (gear('jump') ? 1.18 : 1);
    if (jumpEdge && P.onGround && !rooted) { P.vel.y = jv; sfx.jump(); cev('jump'); }
    else if (jumpEdge && gear('djump') && P.jumps < 1 && !P.riding && !rooted) { P.vel.y = 8.6; P.jumps++; cev('djump'); WING.beat = 1; if (ST.wing && ST.wing.t > 0) sfx.flap(); sfx.djump(); fx.burst(_a.set(P.pos.x, P.pos.y + 1.1, P.pos.z), 0xe8f6ff, 6, 2); }
    else if (jumpEdge && P.jumps >= 1 && wingMax() >= 0 && !P.riding && !rooted) wingTakeOff();
    WING.glide = false;
    if (gear('glide') && jumpHeld && P.vel.y < -1.3 && !P.riding) { P.vel.y = -1.3; if (!WING.glide) cev('glide'); WING.glide = true; } // spread wings: a long, fast glide
    else if (gear('slowfall') && jumpHeld && P.vel.y < -2.4 && !P.riding) P.vel.y = -2.4;
    if (SURV.feather > 0 && P.vel.y < -2.6) P.vel.y = -2.6; // the draught wears off gently
  }
  if (boxHits(P.pos.x, P.pos.y, P.pos.z, P.hw, P.h)) P.pos.y += 0.25; // un-stick
  const hit = moveBody(P, dt);
  fluidWalk();
  if (P.onGround) P.jumps = 0;
  if (hit && P.onGround && (ml > 0.2 || P.rollT > 0) && !boxHits(P.pos.x + wish.x * 0.6, P.pos.y + 1.05, P.pos.z + wish.z * 0.6, P.hw, P.h)) P.vel.y = 8.8;
  P.pos.x = clamp(P.pos.x, 2, WORLD - 2); P.pos.z = clamp(P.pos.z, 2, WORLD - 2);
  if (P.pos.y < -8) respawn();
  lavaGuard.update(dt, fl); // lava without heat protection: thrown back to the last safe spot (js/hazards/lava.js)
  P.moving = ml > 0.15; if (P.moving) P.walkT += dt * (sprint || P.riding ? 1.3 : 1);
  P.playTime += dt;
  traitTick(dt);
  // whirl skills keep hitting while they last
  if (P.spin) {
    const s = P.spin; s.t -= dt; s.acc += dt;
    if (s.acc >= 0.33) { s.acc -= 0.33; for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < s.r + m.r && Math.abs(m.pos.y - P.pos.y) < 4) hitMob(m, s.dmg, dx / (d || 1) * 0.4, dz / (d || 1) * 0.4, { elem: s.elem, skill: true }); } }
    P.atkT = 1; if (s.t <= 0) P.spin = null;
  }
  // actions
  updateAim(dt);
  if (!modal) {
    const s = slots()[P.slot] || { kind: 'weapon' }, act = input.act || input.actEdge || (!!tapFightM && tapReach(tapFightM));
    // the power attack has its own button (POWER / right mouse): holding ATTACK only repeats quick attacks
    chargeTick(dt, !!input.pow);
    if (s.kind === 'weapon') { if (act && P.atkCd <= 0 && !charge.on) doAttack(); mineReset(); }
    else if (s.kind === 'dig') { if (act && !charge.on) mine(dt); else mineReset(); }
    else { mineReset(); if (!charge.on && (input.actEdge || (input.act && P.atkCd <= 0))) { placeBlock(s.id); P.atkCd = 0.22; } }
  } else { mineReset(); chargeCancel(); }
}

// ------------------------------------------------------------ digging, gathering & building
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: 0x000000 }));
outline.visible = false; scene.add(outline);
const NO_DIG = new Set(['STASH', 'BOARD', 'SOIL', 'ALTAR', 'WAYSTONE', 'CHEST', 'PORTAL', 'BED'].map((k) => B[k]).filter((v) => v !== undefined));
let mineKey = '', mineProg = 0;
function targetBlock() { return world.raycast(camT.x, camT.y, camT.z, fwd.x, fwd.y, fwd.z, 5.4); }
let noDigT = 0;
function cityNoDig() { if (time - noDigT > 3) { noDigT = time; toast('No digging or building inside the city walls — King\'s orders.', '#ffd75e'); } }
function mineReset() { if (mineProg) { mineProg = 0; show('mineBar', false); } mineKey = ''; }
function mine(dt) {
  const t = targetBlock();
  if (!t || BLOCKS[t.id].unbreakable || NO_DIG.has(t.id)) { mineReset(); return; }
  if (inCity(t.x, t.z)) { mineReset(); cityNoDig(); return; }
  if (world.specialAt && world.specialAt(t.x + 0.5, t.y + 0.5, t.z + 0.5)) { mineReset(); sayOnce('nodig', 'Ancient magic protects this place: it cannot be dug.', '#ffd75e', 4); return; }
  if (P.riding) dismount();
  const k = t.x + ',' + t.y + ',' + t.z;
  if (k !== mineKey) { mineKey = k; mineProg = 0; }
  mineProg += dt * (hero().mine || 1) * (gear('dig') ? 1.5 : 1) / 0.55;
  P.atkT = Math.max(P.atkT, 0.5 + 0.5 * Math.sin(time * 16));
  show('mineBar'); $('mineBar').firstElementChild.style.width = Math.min(100, mineProg * 100) + '%';
  if (Math.random() < dt * 8) sfx.dig();
  if (mineProg >= 1) {
    const gid = GATHER[t.id], c = _a.set(t.x + 0.5, t.y + 0.5, t.z + 0.5);
    if (gid && ITEMS[gid]) {
      if (R.addItem(P, gid, 1)) { toast('Your bag is full'); UI.tip('bagfull'); sfx.error(); mineReset(); return; }
      floatText(c, '+1 ' + ITEMS[gid].name, '#9fe0ff'); gainXp(2 + curZone); sfx.coin(); cev('gather', { id: gid }); UI.badges();
    } else {
      const give = t.id === B.GRASS || t.id === B.SNOWGRASS || t.id === B.PATH ? B.DIRT : t.id;
      P.blocks[give] = (P.blocks[give] || 0) + 1; sfx.place();
    }
    world.set(t.x, t.y, t.z, B.AIR); net.send({ t: 'blk', x: t.x, y: t.y, z: t.z, id: 0 });
    fx.burst(c, 0x8a7a6a, 8, 3); mineReset(); drawHotbar();
  }
}
function placeBlock(id) {
  if (!(P.blocks[id] > 0)) return;
  const t = targetBlock(); if (!t) return;
  const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz;
  if (y < 1 || y >= WH - 1 || world.solid(x, y, z)) return;
  if (inCity(x, z)) { cityNoDig(); return; }
  if (specialNoBuild(x, y, z)) return;
  if (x + 1 > P.pos.x - P.hw && x < P.pos.x + P.hw && z + 1 > P.pos.z - P.hw && z < P.pos.z + P.hw && y + 1 > P.pos.y && y < P.pos.y + P.h) return;
  world.set(x, y, z, id); net.send({ t: 'blk', x, y, z, id });
  P.blocks[id]--; if (P.blocks[id] <= 0) delete P.blocks[id];
  sfx.place(); P.atkT = 1; drawHotbar();
}
function placeBlockQuick() { const s = slots().find((x) => x.kind === 'block'); const cur = slots()[P.slot]; placeBlock(cur && cur.kind === 'block' ? cur.id : s ? s.id : -1); }

// ------------------------------------------------------------ projectiles
const projs = [];
const PGEO = { bolt: new THREE.BoxGeometry(0.22, 0.22, 0.5), arrow: new THREE.BoxGeometry(0.1, 0.1, 0.9), bomb: new THREE.BoxGeometry(0.36, 0.36, 0.36), shard: new THREE.BoxGeometry(0.14, 0.3, 0.6), big: new THREE.BoxGeometry(0.5, 0.5, 0.5) };
function spawnProj(o) {
  // o: x,y,z,vx,vy,vz,c,g,dmg,mine,enemy,pierce,rad,st(yle),e(lem),sk(ill),me(mob elem for enemy shots)
  const m = new THREE.Mesh(PGEO[o.st] || (o.rad ? PGEO.bomb : PGEO.bolt), pMat(o.c));
  m.position.set(o.x, o.y, o.z); scene.add(m);
  projs.push({ m, hs: o.hs || '', v: new V3(o.vx, o.vy, o.vz), g: o.g || 0, dmg: o.dmg || 0, mine: !!o.mine, enemy: !!o.enemy, pierce: !!o.pierce, rad: o.rad || 0, life: o.life || 2.2, c: o.c, e: o.e, sk: !!o.sk, me: o.me, hitSet: null, tr: 0,
    pc: o.pc || 0, wide: o.wide || 0, wq: o.wq || 0, proc: !!o.proc, bl: o.bl || 0, ch: o.ch || 0, src: o.src || null, flt: o.flt || 0, tag: o.tag || '', burn: o.burn || 0 }); // weapon perks: pierce count, wider hit, trail glow, element strike, bomblets, chain jumps
}
const STYLE_ID = ['bolt', 'arrow', 'bomb', 'shard', 'big'];
function fire(dir, o) {
  const p = { x: P.pos.x + dir.x * 0.5, y: o.y !== undefined ? P.pos.y + o.y : muzzleY(), z: P.pos.z + dir.z * 0.5, vx: dir.x * o.speed, vy: dir.y * o.speed + (o.up || 0), vz: dir.z * o.speed, c: o.c, g: o.g || 0, rad: o.rad || 0, pierce: o.pierce, st: o.st, life: o.life, wq: o.wq || 0 };
  spawnProj({ ...p, dmg: o.dmg, mine: true, e: o.elem, sk: o.skill, pc: o.pc, wide: o.wide, proc: o.proc, bl: o.bl, ch: o.ch, flt: o.flt, tag: o.tag, burn: o.burn });
  if (!o.quiet) net.send({ t: 'proj', p: [r2(p.x), r2(p.y), r2(p.z), r2(p.vx), r2(p.vy), r2(p.vz)], c: p.c, g: p.g, r: p.rad, s: STYLE_ID.indexOf(p.st), ...(p.wq ? { q: r2(p.wq) } : {}), ...(o.life ? { l: r2(o.life) } : {}) });
}
function explode(pos, rad, dmg, mineOwned, color, elem, skill, p) {
  fx.burst(pos, color, rad < 2.5 ? 8 : 16, rad < 2.5 ? 4 : 6); fx.ring(pos.x, pos.y - 0.3, pos.z, rad, color); sfx.boom(sfxAt(pos.x, pos.z, { elem, big: rad >= 4, peer: !mineOwned && !(p && p.enemy) }));
  if (pos.distanceTo(P.pos) < 14) shake = Math.max(shake, rad < 2.5 ? 0.08 : 0.2);
  if (mineOwned && p && p.flt) faultsNear(pos.x, pos.z, rad + 1, p.flt); // Leo's boulders set off his cracks
  if (mineOwned && p && p.burn) burnGround(pos.x, pos.y, pos.z, rad, p.burn, p.e); // Ignis's Cluster Bombs
  let first = null;
  if (mineOwned) for (const m of foes()) { const d = Math.hypot(m.pos.x - pos.x, m.pos.z - pos.z); if (d < rad + m.r && Math.abs(m.pos.y - pos.y) < 4) { hitMob(m, dmg, (m.pos.x - pos.x) / (d || 1), (m.pos.z - pos.z) / (d || 1), { elem, skill }); if (!first) first = m; } }
  if (p && p.mine) { if (p.proc) perkProc(first, pos, elem); if (p.bl) bomblets(pos, p.bl, color, elem); }
}
// another player's shot reaching a monster: a small spark and the monster's flinch drawn here (their client applies the damage)
function peerShotLook(m, q, p) {
  if (m.rival || m.hp <= 0) return;
  const l = Math.hypot(p.v.x, p.v.z) || 1; m.hitDx = p.v.x / l; m.hitDz = p.v.z / l; m.flinch = 1; m.flinchK = 0.5; m.flash = Math.max(m.flash, 0.1); m.flashC = 0xffffff;
  fx.impact({ pos: q, dx: m.hitDx, dz: m.hitDz, elem: 'none', k: 0.5, lite: true });
}
function updateProjs(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i]; p.life -= dt; let dead = p.life <= 0;
    const steps = 3;
    for (let s = 0; s < steps && !dead; s++) {
      p.v.y -= p.g * dt / steps; p.m.position.addScaledVector(p.v, dt / steps);
      const q = p.m.position;
      if (world.solid(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) { dead = true; if (p.rad) explode(q, p.rad, p.dmg, p.mine, p.c, p.e, p.sk, p); else fx.burst(q, p.c, 4, 2); break; }
      if (!p.enemy) {
        for (const m of foes()) {
          if (p.hitSet && p.hitSet.has(m)) continue;
          if (Math.hypot(m.pos.x - q.x, m.pos.z - q.z) < m.r + 0.45 + p.wide && q.y > m.pos.y - 0.4 - p.wide && q.y < m.pos.y + m.h + 0.4 + p.wide) {
            if (p.rad) { explode(q, p.rad, p.dmg, p.mine, p.c, p.e, p.sk, p); dead = true; }
            else if (p.mine) {
              hitMob(m, p.dmg, p.v.x / 30, p.v.z / 30, { elem: p.e, skill: p.sk, imp: 'shot', at: q, tag: p.tag });
              if (p.proc) { p.proc = false; perkProc(m, q, p.e); }
              if (p.ch) { chainFrom(m, p.ch, p.e); p.ch = 0; }
              if (p.pierce || p.pc > 0) { if (!p.pierce) p.pc--; (p.hitSet || (p.hitSet = new Set())).add(m); } else dead = true;
            }
            else { peerShotLook(m, q, p); if (!p.pierce && !(p.pc > 0)) dead = true; else (p.hitSet || (p.hitSet = new Set())).add(m); }
            break;
          }
        }
      }
      if (p.enemy && !P.down && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < (p.m.geometry === PGEO.big ? 0.85 : 0.6) && q.y > P.pos.y - 0.2 && q.y < P.pos.y + 2) { hurtPlayer(p.dmg, q, p.me, p.hs); if (p.src) MA.engaged(p.src, time); dead = true; }
    }
    if (!dead) { p.m.lookAt(p.m.position.x + p.v.x, p.m.position.y + p.v.y, p.m.position.z + p.v.z); if ((p.tr ^= 1)) fx.trail(p.m.position, p.c); if (p.wq) fx.sparkTrail(p.m.position, p.c, p.wq); }
    else { scene.remove(p.m); projs.splice(i, 1); }
  }
}

// ------------------------------------------------------------ hero attacks
// The basic attack grows with the weapon's enhancement (rpg.weaponPerks, data.WPERK): +3 reach / range and a trail,
// +5 area (wide sweep + splash, pierce one, big blast, wide shards), +7 an element strike every 4th attack,
// +10 the hero's finisher on every 3rd attack in a row. Weapon tier makes the trails brighter.
const _d = new V3();
function weaponPerkCheck() { // after recalc: new perks, and a toast when the smith unlocks one
  const e = P.equip.weapon, k = P.hero + '|' + (e ? e.id : '');
  WP = R.weaponPerks(P.hero, ST.look.wEnh, ST.look.wTier);
  const enh = e ? e.enh || 0 : 0, [k0, e0] = wpKey.split('#');
  if (k0 === k && enh > +e0) {
    const pk = R.weaponPerkList(P.hero).filter((x) => x.at > +e0 && x.at <= enh).pop();
    if (pk && mode === 'play' && modal) { toast(`New weapon perk at +${pk.at}: ${pk.name}! ${pk.desc}.`, '#ffd75e'); fx.levelUp(P.pos); sfx.level(); }
  }
  wpKey = k + '#' + enh;
}
const wpRank = () => (WP.tier >= 7 ? 4 : WP.tier >= 4 ? 3 : 2);
// ------------------------------------------------------------ combat feel: melee contact, hit-stop, hit flash / flinch, camera punch, haptics
// A melee swing lands at its contact frame, a short wind-up after the press (the hero's attack cooldown x FEEL.wind, 50..100 ms);
// the cooldown still starts at the press, so damage per attack and attacks per second are unchanged. Hit-stop freezes the swinging
// hero's pose and the struck monster's pose for a few frames: looks only (cooldowns, the clock and big monsters' AI keep running),
// so it is safe in multiplayer. Small monsters also stagger and get knocked back by weight (owner side, damageMob; docs/BALANCE.md).
const FEEL = {
  wind: 0.22, windMin: 0.05, windMax: 0.1, contact: 0.3, // wind-up = cd x wind (clamped); contact = swing phase of the blow (models.js opts.strike)
  powWind: 0.07,                                          // the power attack: the charge was the wind-up
  stop: 0.055, stopCrit: 0.085, stopPow: [0.11, 0.11, 0.14], stopSkill: 0.04, // hit-stop seconds
  stag: 0.2, stagPow: 0.3, stagCd: 1.2,                  // small monsters: AI pause on a melee hit, at most once per stagCd s (a power attack always)
  lunge: 0.45,                                            // forward step toward the target at most (blocks and ledges stop it)
};
const meleeWind = (h) => clamp(h.cd * FEEL.wind, FEEL.windMin, FEEL.windMax);
const motionK = () => (reduceMotion ? 0.3 : isTouch ? 0.7 : 1); // camera punch / shake scale: smaller on phones and with "reduce motion"
// Sound hooks (the sfx object belongs to the sound code): called the moment a melee blow lands, or when a swing hits nothing.
// The swing whoosh (sfx.swing) plays at the press, sfx.hit / weak / resist from hitMob at the contact frame.
function onMeleeImpact(m, info) { /* info = { crit, kind: 'melee' | 'power' | 'skill' | 'peer', lvl, elem, tag: '' | 'weak' | 'resist' | 'shield' } */
  if (info.kind !== 'melee' && info.kind !== 'power') return;
  if (P.hero === 'leo') faultBlow(m, info.kind === 'power');
  else if (traitOf() === 'kael' && stoneSwing !== P.atkCount) { stoneSwing = P.atkCount; TR.stone = Math.min(100, TR.stone + TRAIT.stone.landed); }
}
function onWhiff(info) { /* info = { kind: 'melee' | 'power', elem } */ }
// camera punch: the view nudges along the blow and eases back (FEEL: tiny; crit / power a bit more)
const punch = { x: 0, z: 0, a: 0, t: 0, d: 0.14 };
function camPunch(dx, dz, a) {
  a *= motionK(); if (punch.t > 0 && a < punch.a * (punch.t / punch.d) ** 2) return;
  punch.x = dx; punch.z = dz; punch.a = a; punch.t = punch.d;
}
// haptics: a very short pulse where the browser supports it (Android; iOS Safari ignores it). localStorage aod_haptics = '0' turns it off.
let buzzT = -1;
function buzz(ms) {
  if (!ms || !navigator.vibrate || time - buzzT < 0.07) return; buzzT = time;
  try { if (localStorage.getItem('aod_haptics') !== '0') navigator.vibrate(ms); } catch (e) { /* not allowed yet */ }
}
// hit flash: the struck monster's solid parts swap to one bright unlit material for a few frames (pale element tint, white on a crit)
const flashMats = new Map();
function setFlash(model, c) {
  const u = model.userData;
  if (u.flashL) { if (u.flashC === c) return; for (const [o, mt] of u.flashL) o.material = mt; u.flashL = null; }
  if (!c) return;
  let fm = flashMats.get(c); if (!fm) flashMats.set(c, fm = new THREE.MeshBasicMaterial({ color: c, fog: false }));
  const L = u.flashL = []; u.flashC = c;
  model.traverse((o) => { if (!o.isMesh || Array.isArray(o.material) || o.material.transparent || o.material.isMeshBasicMaterial) return; L.push([o, o.material]); o.material = fm; });
}
// adds a glow of colour c at strength k (0..1) to a model; its plain materials are copied once so others are untouched
function glowModel(model, k, c) {
  const u = model.userData;
  if (!u.glowL) {
    if (!(k > 0)) return; u.glowL = [];
    model.traverse((o) => { if (!o.isMesh || Array.isArray(o.material) || !o.material.emissive || o.material.transparent || o.material.emissive.getHex() !== 0) return; o.material = o.material.clone(); u.glowL.push(o.material); });
  }
  const q = Math.round(k * 50) / 50; if (u.glowK === q && u.glowCc === c) return; u.glowK = q; u.glowCc = c;
  for (const mt of u.glowL) mt.emissive.setRGB((c >> 16 & 255) / 255 * q, (c >> 8 & 255) / 255 * q, (c & 255) / 255 * q);
}
const paleOf = (c, k = 0.55) => { const f = (v) => Math.round(v + (255 - v) * k); return (f(c >> 16 & 255) << 16) | (f(c >> 8 & 255) << 8) | f(c & 255); };
const stony = (m) => m.stony ?? (m.stony = !m.rival && (!!m.still || /golem|rock|stone|crystal|totem|statue|titan|colossus|crab|tortoise|beetle|prism|shard|mirror|icicle|knight|mole|sandworm/i.test((m.def && m.def.model) || ''))); // chips fly off
// the struck monster's looks: flinch (squash + recoil tilt), a shiver during hit-stop, the flash (called from updateMob after it places the model)
function hitLook(m, s, dt) {
  const M = m.model, f = m.flinch > 0 ? m.flinch : 0;
  if (!f) { M.scale.setScalar(s); if (m.tilted) { M.rotation.x = M.rotation.z = 0; m.tilted = false; } }
  else {
    if (!(m.stopT > 0)) m.flinch = Math.max(0, f - dt * 4.5);
    const amp = (m.big ? (bossy(m) ? 0.22 : 0.4) : 1) * (m.flinchK || 1), w = Math.cos((1 - f) * 9) * f * amp;
    M.scale.set(s * (1 + 0.1 * w), s * (1 - 0.16 * w), s * (1 + 0.1 * w));
    if (!m.swim && !m.rival) {
      if (M.rotation.order !== 'YXZ') M.rotation.order = 'YXZ';
      const c = Math.cos(m.yaw), sn = Math.sin(m.yaw), t = 0.3 * amp * f * Math.sqrt(f);
      M.rotation.x = t * (m.hitDx * sn + m.hitDz * c); M.rotation.z = -t * (m.hitDx * c - m.hitDz * sn); m.tilted = true;
    }
    if (m.stopT > 0) { const j = (Math.sin(time * 95) > 0 ? 0.05 : -0.05) * (m.big ? 0.5 : 1); M.position.x += m.hitDx * j; M.position.z += m.hitDz * j; }
  }
  if (m.big && m.kind !== 'totem') { // bosses: a short soft glow, at most about 3 a second, instead of a solid flash (0.18 peak: emissive is linear, so 0.32 already read as a near-white fill)
    if (m.flash > (m.pfl || 0) + 0.01 && time - (m.lastF || -9) >= 0.34) { m.lastF = time; m.softF = 0.09; }
    m.pfl = m.flash; m.softF = Math.max(0, (m.softF || 0) - dt);
    if (M.userData.flashL) setFlash(M, 0);
    if (!(m.def && m.def.stealth)) glowModel(M, m.softF / 0.09 * 0.18, m.flashC || 0xffffff);
    return;
  }
  const fc = m.flash > 0.075 && !(m.def && m.def.stealth) ? m.flashC || 0xffffff : 0;
  if (fc || M.userData.flashL) setFlash(M, fc);
}
// the reaction to one of my hits, at the contact frame. kind: o.imp ('melee' | 'power' | 'shot'), else 'skill' / 'hit'
function hitFeel(m, o, crit, tag, kx, kz) {
  const kind = o.imp || (o.skill ? 'skill' : 'hit'), e = o.elem || P.elem, melee = kind === 'melee' || kind === 'power';
  let dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z; const d = Math.hypot(dx, dz);
  if (!melee && (kx || kz)) { dx = kx; dz = kz; } const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  m.hitDx = dx; m.hitDz = dz; m.flinch = 1; m.flinchK = kind === 'power' ? 1.3 : crit ? 1.15 : melee ? 1 : kind === 'shot' ? 0.6 : 0.8;
  m.flashC = crit || !D.ELEMENTS[e] ? 0xffffff : paleOf(elemColor(e));
  if (kind === 'shot') { if (o.at) fx.impact({ pos: o.at, dx, dz, elem: e, k: 0.6, crit, lite: true }); return; }
  if (!melee && (kind !== 'skill' || d > m.r + 7)) return; // far skill hits, splash, blasts: flash + flinch only
  const lvl = o.lvl || 0, pow = kind === 'power', r = m.r * 0.55;
  fx.impact({ pos: _c.set(m.pos.x - dx * r, clamp(P.pos.y + 1.1, m.pos.y + 0.3, m.pos.y + Math.max(0.4, m.h * 0.8)), m.pos.z - dz * r), dx, dz, elem: e,
    k: pow ? 1.5 + 0.3 * lvl : melee ? (crit ? 1.4 : 1) : 0.8, crit, lite: !melee, debris: stony(m), dc: m.def && m.def.color, floor: m.pos.y, tilt: P.atkCount & 1 ? 0.6 : -0.6 });
  const st = pow ? FEEL.stopPow[lvl] : !melee ? FEEL.stopSkill : crit ? FEEL.stopCrit : FEEL.stop;
  m.stopT = Math.max(m.stopT || 0, m.big ? st * 0.6 : st); if (!(P.stopT > 0)) P.stopNew = true; P.stopT = Math.max(P.stopT || 0, st); // the swing still reaches its contact pose this frame
  camPunch(dx, dz, pow ? 0.16 + 0.04 * lvl : !melee ? 0.04 : crit ? 0.11 : 0.07);
  if (crit || pow) shake = Math.max(shake, (pow ? 0.12 : 0.06) * motionK());
  buzz(pow ? 30 : !melee ? 0 : crit ? 18 : 10);
  onMeleeImpact(m, { crit, kind, lvl, elem: e, tag });
}
// is monster m inside a melee swing from pos facing yaw?
function inSwing(m, pos, yaw, range, minDot) {
  const dx = m.pos.x - pos.x, dz = m.pos.z - pos.z, d = Math.hypot(dx, dz);
  if (d - m.r > range || Math.abs(m.pos.y + m.h / 2 - pos.y - 0.9) > 2.6 + m.h / 2) return false;
  return d <= 1.3 + m.r || (dx * -Math.sin(yaw) + dz * -Math.cos(yaw)) / d >= minDot;
}
// the monster a melee swing is aimed at: the auto-aim lock when close, else the nearest one in front
function meleeAim(reach) {
  if (aim.m && aimAlive(aim.m) && flatDist(aim.m) - aim.m.r <= reach + 2) return aim.m;
  let best = null, bd = reach + 1.5;
  for (const m of foes()) { const d = flatDist(m) - m.r; if (d < bd && inSwing(m, P.pos, P.yaw, reach + 1.5, 0.25)) { bd = d; best = m; } }
  return best;
}
// a melee swing starts: the animation is timed to reach its contact pose at the blow; Easy / Tap controls turn the hero a little
// toward the monster (Mouse camera keeps the player's own aim), and the hero steps in (never into blocks or off a ledge)
function startSwing(wind, m) {
  P.atkRate = FEEL.contact / wind;
  let dx = -Math.sin(P.yaw), dz = -Math.cos(P.yaw), dist = 0.15;
  if (m) {
    if (autoCam()) { P.yaw += clamp(wrapA(Math.atan2(-(m.pos.x - P.pos.x), -(m.pos.z - P.pos.z)) - P.yaw), -0.7, 0.7); yawSeen = P.yaw; }
    const hd = flatDist(m) || 1; dx = (m.pos.x - P.pos.x) / hd; dz = (m.pos.z - P.pos.z) / hd; dist = clamp(hd - m.r - 1.2, 0, FEEL.lunge);
  }
  P.lunge = dist > 0.02 && !P.riding ? { x: dx, z: dz, left: dist, v: dist / (wind + 0.03), t: wind + 0.08 } : null;
}
function lungeTick(dt) {
  const L = P.lunge, step = Math.min(L.left, L.v * dt); L.left -= step; L.t -= dt;
  if (step > 0 && P.onGround && !P.inFluid && !P.riding) {
    const nx = P.pos.x + L.x * step, nz = P.pos.z + L.z * step;
    if (!boxHits(nx, P.pos.y + 0.05, nz, P.hw, P.h) && world.solid(Math.floor(nx), Math.floor(P.pos.y - 0.5), Math.floor(nz))) { P.pos.x = nx; P.pos.z = nz; } else L.left = 0;
  }
  if (L.left <= 0 || L.t <= 0) P.lunge = null;
}
function meleeHit(range, dmg, minDot, o = {}) {
  const hit = [];
  for (const m of foes()) {
    if (!inSwing(m, P.pos, P.yaw, range, minDot)) continue;
    const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    hitMob(m, dmg, dx / (d || 1), dz / (d || 1), o); hit.push(m);
  }
  return hit;
}
// +5 melee: a little damage spills onto monsters standing next to the ones the swing hit (at most 4)
function meleeSplash(hit, e) {
  if (!WP.splash || !hit.length) return;
  let n = 0;
  for (const m of foes()) {
    if (n >= 4 || hit.includes(m)) continue;
    const near = hit.find((h) => Math.hypot(m.pos.x - h.pos.x, m.pos.z - h.pos.z) < D.WPERK.splashR + m.r + h.r && Math.abs(m.pos.y - h.pos.y) < 2.5);
    if (!near) continue;
    const dx = m.pos.x - near.pos.x, dz = m.pos.z - near.pos.z, d = Math.hypot(dx, dz) || 1;
    hitMob(m, ST.atk * WP.splash, dx / d, dz / d, { elem: e }); n++;
  }
}
// +7: the element strike, on the monster that was hit (pos when it is gone)
function perkProc(m, pos, e) {
  e = e || P.elem; const W = D.WPERK, dmg = ST.atk * W.proc, c = m ? new V3(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z) : new V3().copy(pos); // own vector: hitMob reuses the temps
  fx.perkBurst(c, e, WP.glow); sfx.proc(e); floatText(_b.set(c.x, c.y + 1.4, c.z), (D.ELEMENTS[e] ? D.ELEMENTS[e].icon + ' ' : '') + 'Strike!', elemCss(e));
  if (e === 'fire' || e === 'water') { // burst around the target: burns or chills everything close
    for (const o of foes()) { const dx = o.pos.x - c.x, dz = o.pos.z - c.z, d = Math.hypot(dx, dz); if (d < W.procR + o.r && Math.abs(o.pos.y - (c.y - 1)) < 3) hitMob(o, dmg, dx / (d || 1), dz / (d || 1), { elem: e }); }
  } else if (e === 'wind') { // static: the target and up to 2 more nearby are zapped
    if (m) { hitMob(m, dmg, 0, 0, { elem: e }); chainFrom(m, W.zaps, e, dmg); }
  } else if (m) { // earth (and anything else): a heavy knock back
    const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1;
    hitMob(m, dmg, dx / d * 3, dz / d * 3, { elem: e });
  }
}
// lightning leaping from monster m to up to n others within range (each new monster once)
function chainFrom(m, n, e, dmg) {
  const fin = WP.fin, range = fin && fin.range ? fin.range : 7, d0 = dmg || ST.atk * D.WPERK.chain, done = new Set([m]), pts = [[r2(m.pos.x), r2(m.pos.y + m.h * 0.6), r2(m.pos.z)]];
  let cur = m;
  for (let j = 0; j < n; j++) {
    let best = null, bd = range;
    for (const o of foes()) { if (done.has(o) || o.hp <= 0) continue; const d = Math.hypot(o.pos.x - cur.pos.x, o.pos.z - cur.pos.z); if (d < bd) { bd = d; best = o; } }
    if (!best) break;
    done.add(best); pts.push([r2(best.pos.x), r2(best.pos.y + best.h * 0.6), r2(best.pos.z)]);
    hitMob(best, d0, 0, 0, { elem: e }); cur = best;
  }
  if (pts.length > 1) castFx('chain', { elem: e, rank: wpRank(), pts });
}
// +10 Cluster Bomb: little bombs thrown out of the blast
function bomblets(pos, n, c, e) {
  for (let j = 0; j < n; j++) {
    const a = j / n * Math.PI * 2 + rand(-0.4, 0.4), sp = rand(3.5, 5);
    const o = { x: pos.x, y: pos.y + 0.6, z: pos.z, vx: Math.sin(a) * sp, vy: 7, vz: Math.cos(a) * sp, c, g: 18, rad: 1.8, st: 'bomb' };
    spawnProj({ ...o, dmg: ST.atk * D.WPERK.bomblet, mine: true, e, life: 2 });
    net.send({ t: 'proj', p: [r2(o.x), r2(o.y), r2(o.z), r2(o.vx), r2(o.vy), r2(o.vz)], c, g: o.g, r: o.rad, s: STYLE_ID.indexOf('bomb') });
  }
}
// +10 finisher around / ahead of the hero (nova, wave); fan, bomblets and chain ride on the shot itself
function finisherBlast(f, e) {
  const dmg = ST.atk * D.WPERK.fin, here = [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)];
  floatText(_a.set(P.pos.x, P.pos.y + 2.4, P.pos.z), f.name + '!', elemCss(e), true);
  if (f.k === 'nova') {
    castFx('nova', { elem: e, rank: wpRank(), pos: here, r: f.r }); sfx.finisher(e); shake = Math.max(shake, 0.25);
    for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < f.r + m.r && Math.abs(m.pos.y - P.pos.y) < 3.5) { const k = 1 + (f.knock || 0); hitMob(m, dmg, dx / (d || 1) * k, dz / (d || 1) * k, { elem: e }); } }
  } else if (f.k === 'wave') {
    const d = aimDir(_d).clone(); d.y = Math.max(-0.2, Math.min(0.2, d.y)); d.normalize();
    const o = new V3(P.pos.x, P.pos.y + 0.9, P.pos.z);
    castFx('beam', { elem: e, rank: wpRank(), pos: arr3(o), dir: arr3(d), len: f.len, w: f.w }); sfx.finisher(e);
    for (const m of foes()) {
      _b.set(m.pos.x - o.x, m.pos.y + m.h / 2 - o.y, m.pos.z - o.z); const t = _b.dot(d);
      if (t < 0 || t > f.len) continue;
      if (_b.addScaledVector(d, -t).length() < m.r + f.w * 0.5 + m.h * 0.25) hitMob(m, dmg, d.x, d.z, { elem: e });
    }
  }
}
function doAttack() {
  const h = hero(), c = elemColor(P.elem), e = P.elem, W = D.WPERK;
  if (P.riding) dismount();
  P.atkCd = h.cd; P.atkT = 1; P.atkRate = 0; P.atkCount++; let delay = 0;
  // perk counters: every 4th attack is an element strike (+7), every 3rd attack in a row a finisher (+10)
  wpShots++; if (time - wpLast > 1.6) wpChain = 0; wpChain++; wpLast = time;
  const proc = WP.proc && wpShots % W.procEvery === 0, fin = WP.fin && wpChain % W.finEvery === 0 ? WP.fin : null;
  const wq = WP.trail ? WP.glow : 0, shot = (dir, o) => fire(dir, { c, elem: e, wq, life: WP.life * (o.life || 2.2), proc, ...o, speed: o.speed * WP.speed });
  const fan = (dir, o) => { // +10 fan finisher: two side shots at half damage
    shot(dir, o);
    if (fin && fin.k === 'fan') for (const s of [-1, 1]) { const a = s * 0.16, ca = Math.cos(a), sa = Math.sin(a); fire(new V3(dir.x * ca - dir.z * sa, dir.y, dir.x * sa + dir.z * ca), { c, elem: e, wq, life: WP.life * 2.2, ...o, speed: o.speed * WP.speed, dmg: o.dmg * W.side, proc: false }); }
  };
  switch (h.style) {
    case 'melee': { // the blow lands at the swing's contact frame (FEEL); the trail sweeps just before it
      const reach = h.range * WP.reach, atk = ST.atk, arc = WP.arc, wind = meleeWind(h), tilt = wpShots & 1 ? 0.45 : -0.45;
      startSwing(wind, meleeAim(reach)); delay = wind;
      later(Math.max(0, wind - 0.07), () => { if (mode === 'play' && !P.down) fx.swing({ pos: P.pos, yaw: P.yaw, r: reach * 0.85, elem: e, k: WP.trail ? WP.glow : 0.3, wide: arc < 0.2, tilt, lite: !WP.trail }); });
      later(wind, () => {
        if (mode !== 'play' || P.down) return;
        const hit = meleeHit(reach, atk, arc, { imp: 'melee', ml: 1, elem: e });
        meleeSplash(hit, e);
        if (proc && hit.length) perkProc(hit[0], null, e);
        if (hit.length) sfx.swing(); else { sfx.whiff(); onWhiff({ kind: 'melee', elem: e }); }
      });
      break;
    }
    case 'bolt': sfx.shoot(); shot(aimDir(_d), { speed: 30, dmg: ST.atk, st: 'bolt', pc: WP.pierce1 ? 1 : 0, ch: fin && fin.k === 'chain' ? fin.n : 0 }); break;
    case 'arrow': sfx.shoot(); fan(aimDir(_d), { speed: 46, g: 3, dmg: ST.atk, st: 'arrow', pc: WP.pierce1 ? 1 : 0 }); break;
    case 'pierce': sfx.shoot(); fan(aimDir(_d), { speed: 26, dmg: ST.atk, pierce: true, st: 'shard', wide: WP.wide }); break;
    case 'bomb': sfx.shoot(); shot(aimDir(_d), { speed: 17, up: 4.5, g: 18, dmg: ST.atk * 1.2, rad: WP.blast || 3.2, st: 'bomb', bl: fin && fin.k === 'bomblets' ? fin.n : 0 }); break;
  }
  if (fin && (fin.k === 'nova' || fin.k === 'wave')) { if (delay) later(delay, () => { if (mode === 'play' && !P.down) finisherBlast(fin, e); }); else finisherBlast(fin, e); }
  else if (fin) { floatText(_a.set(P.pos.x, P.pos.y + 2.4, P.pos.z), fin.name + '!', elemCss(e), true); sfx.finisher(e); }
}
// ------------------------------------------------------------ charged attack (hold POWER, or the right mouse button)
// The charge fills while the power input (input.pow) is held, whatever slot is selected; quick attacks pause meanwhile.
// ATTACK keeps repeating quick attacks on its own (and auto-aims, when that is on; so does POWER). Let go at half (D.CHARGE.half s) or full (D.CHARGE.full s) for the power attack.
// Hooks for the controls code: chargeStart() when the attack input goes down, chargeRelease() when it goes up,
// chargeCancel() to drop it (slot change, menus, mining); chargeTick(dt, held) does all three from input.act.
const charge = { on: false, t: 0, lvl: 0, ring: null, bg: null };
function chargeRingMesh() {
  if (charge.ring) return;
  const mk = (o, segs) => { const g = new THREE.RingGeometry(0.95, 1.12, segs, 1).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.renderOrder = 3; m.visible = false; m.frustumCulled = false; scene.add(m); return m; };
  charge.bg = mk(0.18, 48); charge.ring = mk(0.85, 48);
}
function chargeStart() { if (charge.on) return; charge.on = true; charge.t = 0; charge.lvl = 0; }
function chargeCancel() {
  if (!charge.on) return; charge.on = false; charge.t = 0; charge.lvl = 0;
  if (charge.ring) charge.ring.visible = charge.bg.visible = false;
  Sfx.release('charge');
  const b = $('tPow'); if (b) b.style.boxShadow = '';
}
function chargeRelease() { const lvl = charge.lvl; chargeCancel(); if (lvl && mode === 'play' && !modal && !P.down) chargedStrike(lvl); return lvl; }
function chargeTick(dt, held) {
  if (held && !charge.on) chargeStart();
  if (!held) { if (charge.on) chargeRelease(); return; }
  if (P.down) { chargeCancel(); return; }
  const C = D.CHARGE, c = elemColor(P.elem);
  charge.t += dt;
  const lvl = charge.t >= C.full ? 2 : charge.t >= C.half ? 1 : 0;
  if (lvl > charge.lvl) { // a level reached: ping + flash
    charge.lvl = lvl;
    if (lvl === 2) sfx.chargeFull(); else sfx.chargeHalf();
    fx.ring(P.pos.x, P.pos.y + 0.05, P.pos.z, lvl === 2 ? 1.9 : 1.4, lvl === 2 ? 0xffffff : c);
    if (lvl === 2 && !fx.low) fx.aura(P.model, 'buff', c, 0.5);
  }
  if (charge.t < C.show) return; // a quick tap never shows the ring (nor hums)
  Sfx.hold('charge', Math.min(1, charge.t / C.full), { elem: P.elem });
  chargeRingMesh();
  const k = Math.min(1, charge.t / C.full), r = 1.15 + 0.25 * k, n = charge.ring.geometry.index.count;
  charge.ring.geometry.setDrawRange(0, Math.max(6, Math.round(n * k / 6) * 6));
  for (const m of [charge.ring, charge.bg]) { m.visible = true; m.position.set(P.pos.x, P.pos.y + 0.08, P.pos.z); m.scale.setScalar(r); m.rotation.y = -P.yaw; }
  charge.ring.material.color.setHex(lvl === 2 ? 0xffffff : c);
  charge.ring.material.opacity = lvl === 2 ? 0.7 + 0.3 * Math.sin(time * 18) : 0.45 + 0.4 * k;
  charge.bg.material.color.setHex(c);
  if (lvl && Math.random() < dt * (lvl === 2 ? 14 : 6) * (fx.low ? 0.5 : 1)) fx.mote(_a.set(P.pos.x + rand(-0.6, 0.6), P.pos.y + rand(0.2, 1.6), P.pos.z + rand(-0.6, 0.6)), c, lvl / 2);
  const b = $('tPow'); if (b) b.style.boxShadow = `0 0 0 ${Math.round(2 + 5 * k)}px ${lvl === 2 ? '#ffffff' : elemCss(P.elem)}${lvl ? '' : '88'}`;
}
// the power attack itself: lvl 1 (half) or 2 (full); weapon perks ride along (element strike, finisher)
function chargedStrike(lvl) {
  cev('powerRelease', { charge: lvl / 3 });
  const h = hero(), e = P.elem, c = elemColor(e), M = D.CHARGE.mult[lvl], full = lvl === 2, fin = WP.fin, move = D.CHARGE_MOVE[P.hero];
  if (P.riding) dismount();
  P.atkCd = h.cd * D.CHARGE.recover + 0.08; P.atkT = 1; P.atkRate = 0; P.atkCount++; wpChain = 0;
  shake = Math.max(shake, full ? 0.3 : 0.16);
  sfx.power(full);
  floatText(_a.set(P.pos.x, P.pos.y + 2.6, P.pos.z), (move ? move[0] : 'Power attack') + (full ? '!!' : '!'), full ? '#ffffff' : elemCss(e), true);
  const rank = Math.min(5, wpRank() + lvl - 1), wq = Math.max(0.7, WP.glow), here = [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)];
  const muzzle = (d) => castFx('volley', { elem: e, rank, pos: [here[0], r2(muzzleY()), here[2]], dir: arr3(d) });
  const sides = (d, o) => { if (fin && fin.k === 'fan') for (const sg of [-1, 1]) { const a = sg * 0.16, ca = Math.cos(a), sa = Math.sin(a); fire(new V3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca), { ...o, dmg: o.dmg * D.WPERK.side, proc: false }); } };
  switch (h.style) {
    case 'melee': {
      if (P.hero === 'yuki') { runEffect({ kind: 'dash', dist: full ? 7 : 4.5, dmg: M }, { rank, ult: false, elem: e, mul: 1 }); break; }
      const reach = h.range * WP.reach * (full ? 1.4 : 1.2), atk = ST.atk * M, wind = FEEL.powWind;
      startSwing(wind, meleeAim(reach));
      later(Math.max(0, wind - 0.05), () => { if (mode === 'play' && !P.down) fx.swing({ pos: P.pos, yaw: P.yaw, r: reach * 0.9, elem: e, k: 1, wide: true, tilt: 0.3 }); });
      later(wind, () => { // the blow at the contact frame
        if (mode !== 'play' || P.down) return;
        const hit = meleeHit(reach, atk, full ? -1.01 : -0.35, { imp: 'power', lvl, ml: 2, elem: e });
        meleeSplash(hit, e); if (WP.proc && hit.length) perkProc(hit[0], null, e);
        if (full) castFx('nova', { elem: e, rank, pos: [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)], r: reach });
        if (!hit.length) onWhiff({ kind: 'power', elem: e });
      });
      break;
    }
    case 'arrow': { const d = aimDir(_d).clone(), o = { speed: 52, g: 1, c, elem: e, dmg: ST.atk * M, st: 'arrow', pierce: true, wide: 0.25, wq: 1, life: 2.6, proc: WP.proc }; fire(d, o); sides(d, o); muzzle(d); break; }
    case 'bolt': { const d = aimDir(_d).clone(); fire(d, { speed: 28, c, elem: e, dmg: ST.atk * M, st: 'big', rad: full ? 3 : 2.2, wq: 1, life: 2.4, proc: WP.proc, ch: fin && fin.k === 'chain' ? fin.n : 0 }); muzzle(d); break; }
    case 'pierce': { const d = aimDir(_d).clone(), o = { speed: 24, c, elem: e, dmg: ST.atk * M, st: 'big', pierce: true, wide: full ? 0.7 : 0.45, wq: 1, life: 2.6, proc: WP.proc }; fire(d, o); sides(d, o); muzzle(d); break; }
    case 'bomb': { const d = aimDir(_d).clone(); fire(d, { speed: 18, up: 5, g: 18, c, elem: e, dmg: ST.atk * 1.2 * M, st: 'big', rad: (WP.blast || 3.2) + (full ? 1.6 : 0.8), wq, proc: WP.proc, bl: fin && fin.k === 'bomblets' ? fin.n : 0 }); muzzle(d); break; }
  }
  if (full && fin && (fin.k === 'nova' || fin.k === 'wave')) finisherBlast(fin, e); // +10: a full charge also lets the finisher go
}
// the glow of an enhanced weapon (+7 and up) sheds motes; runs for my hero and for other players' heroes alike
function weaponMotes(model, dt, elem) {
  const u = model && model.userData, lk = u && u.look, p = u && u.parts;
  if (!lk || lk.wEnh < 7 || !p || !p.wTip || !model.visible) return;
  u.wmAcc = (u.wmAcc || 0) + dt * (lk.wEnh >= 10 ? 7 : lk.wEnh >= 9 ? 4.5 : 2.5) * (fx.low ? 0.5 : 1);
  if (u.wmAcc < 1) return;
  u.wmAcc -= 1; if (u.wmAcc > 2) u.wmAcc = 0;
  p.wTip.getWorldPosition(_a);
  const e = elem && D.ELEMENTS[elem] ? elem : lk.elem;
  fx.mote(_a, D.ELEMENTS[e] ? elemColor(e) : 0xffe9a0, Math.min(1, (lk.wEnh - 6) / 4 + lk.wTier * 0.03));
}
// another player's basic swing: drawn here from their hero and weapon look (nothing extra sent over the network)
function peerSwing(o, s) {
  const h = HEROES[o.hero]; if (!h) return;
  Sfx.play(h.style === 'melee' ? 'swing' : 'shoot', sfxAt(o.pos.x, o.pos.z, { peer: true, hero: o.hero }));
  if (h.style !== 'melee' || !o.model || o.pos.distanceTo(P.pos) > 45) return;
  const lk = o.model.userData.look || {}, wp = R.weaponPerks(o.hero, lk.wEnh || 0, lk.wTier || 0), wind = meleeWind(h), reach = h.range * wp.reach, el = ELEM_ORDER[s.el] || lk.elem, tilt = s.ac & 1 ? 0.45 : -0.45;
  o.atkRate = FEEL.contact / wind; // their swing animation, timed like mine
  later(Math.max(0, wind - 0.07), () => { if (o.model) fx.swing({ pos: o.pos, yaw: o.yaw, r: reach * 0.85, elem: el, k: wp.trail ? wp.glow : 0.3, wide: wp.arc < 0.2, tilt, lite: !wp.trail }); });
  later(wind, () => { // their blow lands: the impact and the monster's flinch drawn here (their client applies the damage)
    if (!o.model || !others.has(o.pid)) return; let n = 0;
    for (const m of foes()) {
      if (n >= 3 || m.rival || m.hp <= 0 || !inSwing(m, o.pos, o.yaw, reach, wp.arc)) continue; n++;
      let dx = m.pos.x - o.pos.x, dz = m.pos.z - o.pos.z; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d;
      m.hitDx = dx; m.hitDz = dz; m.flinch = 1; m.flinchK = 0.8; m.flash = Math.max(m.flash, 0.12); m.flashC = D.ELEMENTS[el] ? paleOf(elemColor(el)) : 0xffffff; m.stopT = Math.max(m.stopT || 0, 0.04); o.stopT = 0.04;
      fx.impact({ pos: _c.set(m.pos.x - dx * m.r * 0.55, clamp(o.pos.y + 1.1, m.pos.y + 0.3, m.pos.y + Math.max(0.4, m.h * 0.8)), m.pos.z - dz * m.r * 0.55), dx, dz, elem: el, k: 0.8, lite: true, debris: stony(m), dc: m.def && m.def.color, floor: m.pos.y });
      onMeleeImpact(m, { crit: false, kind: 'peer', lvl: 0, elem: el, tag: '' });
    }
  });
}
// One of my attacks lands on a monster: element, crit and status are worked out here, then the owner applies the damage.
function hitMob(m, dmg, kx, kz, o = {}) {
  if (m.burrow || (m.anim & 32) || m.hp <= 0) return;
  m.hitT = time; if (!o.pet) { lastHitMob = m; cev('hit', { skill: o.skill ? 1 : 0 }); }
  const e = o.elem || P.elem, em = R.elemMult(P, ST, e, m), top = _b.set(m.pos.x, m.pos.y + (m.big ? m.h * 0.72 : m.h + 0.4), m.pos.z);
  if (em.tag === 'immune') { if (time - (m.immT || 0) > 0.5) { m.immT = time; floatText(top, 'Immune!', '#b8b8c8'); sfx.block(); UI.tip('immune'); } return; }
  const crit = Math.random() * 100 < ST.crit;
  let d = Math.max(1, Math.round(dmg * traitMul(m, o) * em.m * rand(0.9, 1.1) * (crit ? 1.7 : 1) * (m.exposeT > 0 ? 1.15 : 1) * (dizzyOf(m) ? 1.5 : 1) * (m.blazeT > time ? m.blazeK || 1.25 : 1) * (m.zone === AR.ARENA_Z && arena.run ? 1 + AR.fervor(arena.run.cleared) : 1))), brk = 0;
  if (m.shieldT > 0 || (m.anim & 128)) {
    if (em.tag === 'weak') { brk = 1; floatText(_b.set(m.pos.x, m.pos.y + m.h + 1, m.pos.z), 'Shield broken!', '#ffd75e', true); }
    else { d = Math.max(1, Math.round(d * 0.2)); if (time - (m.shT || 0) > 0.6) { m.shT = time; floatText(top, d + ' Shielded', '#b8d8ff'); UI.tip('shield'); } sfx.block(); fx.elemHit(_c.set(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z), e, 0.5); m.flash = 0.1; hitFeel(m, o, false, 'shield', kx, kz); send(); return; }
  }
  if (m.def.armor && !o.skill && em.tag !== 'weak') { d = Math.max(1, Math.round(d * 0.55)); if (time - (m.arT || 0) > 1.5) { m.arT = time; UI.tip('armor'); } }
  helped.add(m.id); if (helped.size > 400) helped.delete(helped.values().next().value);
  function send() { if (m.mine) damageMob(m, d, kx, kz, e, o.skill ? 1 : 0, net.id, brk, o.ml); else net.send({ t: 'dmg', m: m.id, d, kx: r2(kx), kz: r2(kz), e: ELEM_ORDER.indexOf(e), s: o.skill ? 1 : 0, b: brk, ...(o.ml ? { ml: o.ml } : {}) }); }
  const pop = crit ? 'hit crit' : 'hit'; // damage numbers pop on impact (index.html .ftext.hit / .crit)
  const calm = m.big && m.kind !== 'totem'; // bosses: merged numbers beside the boss (bossNum)
  if (em.tag === 'weak') { if (calm) bossNum(m, d, crit, elemCss(e), 'Weak!'); else floatText(top, (crit ? '✦' : '') + d + ' Weak!', elemCss(e), true, pop); sfx.weak(m, crit); UI.tip('weak'); if (!o.pet) cev('weakHit'); }
  else if (em.tag === 'resist') { if (calm) bossNum(m, d, false, '#9aa2b0', 'Resist'); else floatText(top, d + ' Resist', '#9aa2b0', false, 'hit'); sfx.resist(); UI.tip('resist'); if (!o.pet) cev('resistHit'); }
  else { if (calm) bossNum(m, d, crit, '#fff'); else floatText(top, (crit ? '✦' : '') + d, crit ? '#ffd75e' : '#fff', crit, pop); sfx.hit(m, crit); }
  fx.elemHit(_c.set(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z), e, o.skill ? 1.5 : 1); m.flash = 0.15; hitFeel(m, o, crit, em.tag || '', kx, kz);
  if (ST.lifesteal > 0 && P.hp < P.maxHp) P.hp = Math.min(P.maxHp, P.hp + Math.max(1, d * ST.lifesteal));
  if (!o.pet) synHit(o.skill);
  traitHit(m, o);
  send();
}

// ------------------------------------------------------------ skills
const arr3 = (v) => [r2(v.x), r2(v.y), r2(v.z)];
// Leo's trait, Ground Cracks (data.js HEROES.leo.trait): every third melee swing that lands cracks the ground under the monster
// it hit (a charged power blow always does). Skills marked fault (rupture, mountain, fault: true) make the cracks erupt.
// The cracks are mine alone: other players see them drawn (fx 'fault' / 'faultPop') but only my eruptions deal damage.
const FAULT = { every: 3, life: 6, max: 4, r: 2.6, dmg: 1.3, stun: 0.6 };
const faults = []; // { x, y, z, end }
let faultSwings = 0, faultSwing = -1, stoneSwing = -1;
function faultBlow(m, power) {
  if (faultSwing === P.atkCount) return; faultSwing = P.atkCount; // one count per swing, however many monsters it hit
  if (!power && ++faultSwings % FAULT.every) return;
  faultSwings = 0;
  const y = world.groundBelow(m.pos.x, m.pos.y + 1, m.pos.z), f = { x: m.pos.x, y, z: m.pos.z, end: time + FAULT.life };
  faults.push(f); if (faults.length > FAULT.max) faults.shift();
  castFx('fault', { pos: [r2(f.x), r2(y), r2(f.z)], elem: P.elem, rank: 2, dur: FAULT.life });
  sfx.impact('earth', f.x, f.z); teachTrait('crack');
}
// a hero power showed itself: Quill's hero lesson (lessons.js HERO_LESSONS) can name it, once
const taught = new Set();
function teachTrait(n) { if (taught.has(n)) return; taught.add(n); cev('trait', { n }); }
// erupt every live fault for which near(f) is true; mul scales the damage (skill rank, awakened ultimate)
function popFaults(near, mul = 1) {
  let n = 0;
  for (let i = faults.length - 1; i >= 0; i--) {
    const f = faults[i]; if (f.end < time) { faults.splice(i, 1); continue; }
    if (!near(f)) continue; faults.splice(i, 1); n++;
    later(n * 0.06, () => {
      castFx('faultPop', { pos: [r2(f.x), r2(f.y), r2(f.z)], elem: P.elem, rank: 3, r: FAULT.r });
      sfx.impact('earth', f.x, f.z); if (Math.hypot(f.x - P.pos.x, f.z - P.pos.z) < 18) shake = Math.max(shake, 0.3);
      for (const m of foes()) {
        const dx = m.pos.x - f.x, dz = m.pos.z - f.z, d = Math.hypot(dx, dz);
        if (d < FAULT.r + m.r && Math.abs(m.pos.y - f.y) < 4) { hitMob(m, ST.atk * FAULT.dmg * mul, dx / (d || 1) * 2, dz / (d || 1) * 2, { elem: 'earth', skill: true }); launch(m); }
      }
    });
  }
  return n;
}
const faultsNear = (x, z, r, mul) => popFaults((f) => Math.hypot(f.x - x, f.z - z) < r, mul);
// ------------------------------------------------------------ hero traits (data.js HEROES[k].trait; docs/DESIGN.md "Hero traits")
// One always-on mechanic per hero. Leo's Ground Cracks are above; the other seven live here. State is mine alone: other
// players see the effects drawn (fx kinds in FX_KINDS) but only my client deals the damage, as with every skill.
const TRAIT = {
  stone: { taken: 14, landed: 5 },              // Kael: Stone Charge gained per blow taken / per melee swing that lands (0..100)
  mark: { hits: 3, gap: 4, dur: 8, mul: 1.25 }, // Rokh: hits on one monster within gap s mark it for dur s; marked take x mul from him
  heat: { hit: 7, hot: 6, mul: 1.3, cool: 6, wait: 3 }, // Ignis: Heat per hit, Overheat seconds and damage, cooling per s after wait s
  star: { every: 4, pct: 0.03, r: 8 },          // Luna: every 4th bolt that hits heals pct of max health to her and allies within r
  tide: { mul: 1.4 },                           // Nerissa: the boosted half of the rhythm
  crystal: { every: 3, max: 5, life: 10, bounce: 14, mul: 0.6 }, // Zia: crystals; a refracted beam reaches bounce blocks for mul x
  frost: { max: 3, life: 6, mul: 2, stun: 0.8 },  // Yuki: Frost Marks; a skill on 3 marks Shatters for mul x and a short freeze
};
const TR = { hero: '', guardEnd: 0, retT: 0, retDmg: 0, veilEnd: 0, stone: 0, heat: 0, heatT: 0, hotEnd: 0, odEnd: 0, odAcc: 0, odDmg: 0, stars: 0, tide: '', shots: 0, crystals: [] };
function traitReset() { Object.assign(TR, { hero: P.hero, guardEnd: 0, veilEnd: 0, stone: 0, heat: 0, heatT: 0, hotEnd: 0, odEnd: 0, odAcc: 0, stars: 0, tide: '', shots: 0 }); TR.crystals.length = 0; faults.length = 0; }
const traitOf = () => (TR.hero === P.hero ? P.hero : '');
const hotNow = () => traitOf() === 'ignis' && TR.hotEnd > time;
// my damage on monster m changes with the trait (called by hitMob before the number is shown)
function traitMul(m, o) {
  const k = traitOf(); if (!k || o.pet) return 1;
  const bub = m.bubT > time ? 1.2 : 1; // Nerissa's Bubble Prison (everyone hitting it here gets the bonus)
  if (k === 'rokh' && m.rkMark > time) {
    if (o.tag !== 'hunt') return TRAIT.mark.mul * bub;
    m.rkMark = 0; floatText(_b.set(m.pos.x, m.pos.y + m.h + 1.2, m.pos.z), 'Hunted!', '#ffb03c', true); return 2 * bub;
  }
  if (k === 'yuki' && TR.veilEnd > time && !o.pet && o.imp !== 'yuki') { TR.veilEnd = 0; m.frost = TRAIT.frost.max; m.frostT = time + 1; o = { ...o, skill: true }; }
  return bub * traitMul2(k, m, o);
}
function traitMul2(k, m, o) {
  if (k === 'ignis' && hotNow()) return TRAIT.heat.mul;
  if (k === 'yuki' && o.skill && o.tag !== 'frost' && (m.frost || 0) >= TRAIT.frost.max && m.frostT > time) {
    m.frost = 0; launch(m, TRAIT.frost.stun);
    floatText(_b.set(m.pos.x, m.pos.y + m.h + 1.2, m.pos.z), 'Shatter!', '#bfeaff', true);
    fx.mobFx('freeze', { pos: [r2(m.pos.x), r2(m.pos.y + m.h * 0.5), r2(m.pos.z)] }); sfx.impact('water', m.pos.x, m.pos.z);
    return TRAIT.frost.mul;
  }
  return 1;
}
// one of my hits landed (after the damage): marks, heat, stars, crystals, frost
function traitHit(m, o) {
  const k = traitOf(); if (!k || o.pet) return;
  if (k === 'rokh') {
    if (m.rkMark > time) return;
    m.rkN = time - (m.rkT || -99) < TRAIT.mark.gap ? (m.rkN || 0) + 1 : 1; m.rkT = time;
    if (m.rkN >= TRAIT.mark.hits) markMob(m);
  } else if (k === 'ignis') {
    TR.heatT = time; if (hotNow()) return;
    TR.heat = Math.min(100, TR.heat + TRAIT.heat.hit); if (TR.heat >= 50) teachTrait('heat');
    if (TR.heat >= 100) overheat(TRAIT.heat.hot);
  } else if (k === 'luna' && o.imp === 'shot' && !o.skill) {
    if (++TR.stars % TRAIT.star.every) return;
    const here = [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)];
    heal(P.maxHp * TRAIT.star.pct); castFx('heal', { elem: P.elem, rank: 1, pos: here, r: TRAIT.star.r, dur: 0.8 });
    net.send({ t: 'heal', x: here[0], y: here[1], z: here[2], r: TRAIT.star.r, p: TRAIT.star.pct }); teachTrait('star');
  } else if (k === 'zia' && o.imp === 'shot' && !o.skill) {
    if (++TR.shots % TRAIT.crystal.every) return;
    const c = { x: m.pos.x, y: m.pos.y + m.h + 1.2, z: m.pos.z, end: time + TRAIT.crystal.life };
    TR.crystals.push(c); if (TR.crystals.length > TRAIT.crystal.max) TR.crystals.shift();
    castFx('crystal', { elem: P.elem, rank: 2, pos: [r2(c.x), r2(c.y), r2(c.z)], dur: TRAIT.crystal.life }); teachTrait('crystal');
  } else if (k === 'yuki' && ((!o.skill && (o.imp === 'melee' || o.imp === 'power')) || o.tag === 'frost')) {
    if (!(m.frostT > time)) m.frost = 0;
    m.frost = Math.min(TRAIT.frost.max, (m.frost || 0) + 1); m.frostT = time + TRAIT.frost.life;
    if (m.frost === TRAIT.frost.max) { fx.mobFx('freeze', { pos: [r2(m.pos.x), r2(m.pos.y + m.h * 0.6), r2(m.pos.z)] }); floatText(_b.set(m.pos.x, m.pos.y + m.h + 1, m.pos.z), '❄❄❄', '#bfeaff'); teachTrait('frost'); }
  }
}
function markMob(m) {
  m.rkMark = time + TRAIT.mark.dur; m.rkN = 0;
  floatText(_b.set(m.pos.x, m.pos.y + m.h + 1.2, m.pos.z), 'Marked!', '#ffb03c', true); teachTrait('mark');
  if (m.model) fx.skill('mark', { obj: m.model, elem: 'fire', rank: 2, dur: TRAIT.mark.dur, h: m.h + 0.6 });
}
function overheat(sec) {
  TR.heat = 0; TR.hotEnd = Math.max(TR.hotEnd, time + sec);
  banner('Overheated!', '+30% damage'); sfx.ult('fire', 'ignis', 0.6);
  castFx('buff', { elem: 'fire', rank: 3, pos: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)], dur: sec, r: 0 }, true);
}
// a blow landed on me (Kael stores it)
function traitHurt() {
  if (traitOf() !== 'kael') return;
  const guard = TR.guardEnd > time; TR.stone = Math.min(100, TR.stone + TRAIT.stone.taken * (guard ? 2 : 1));
  if (guard && time - TR.retT > 0.5) { // Mountain Guard answers a blow with a quake
    TR.retT = time; const r = 3.8; castFx('nova', { elem: 'earth', rank: 2, pos: [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)], r }); shake = Math.max(shake, 0.25);
    for (const m of foesNear(P.pos, r)) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1; hitMob(m, TR.retDmg, dx / d * 2, dz / d * 2, { elem: 'earth', skill: true }); }
  }
}
// before a skill runs: Kael spends his Stone Charge, Nerissa's tide boosts one half. Returns the multiplier for the cast.
function traitCast(sk, info) {
  const k = traitOf(); let mul = 1;
  if (k === 'kael' && sk.stone && TR.stone > 0) {
    mul = 1 + TR.stone / 100; floatText(_a.set(P.pos.x, P.pos.y + 3, P.pos.z), `Stone x${mul.toFixed(1)}`, '#d6c49a', true); TR.stone = 0;
  }
  if (k === 'nerissa') {
    const heals = info.e.some((e) => e.kind === 'heal'), hits = info.e.some((e) => e.dmg);
    if (!info.ult && heals && TR.tide === 'ebb') { mul = TRAIT.tide.mul; floatText(_a.set(P.pos.x, P.pos.y + 3, P.pos.z), 'High tide!', '#7fd8ff', true); }
    if (!info.ult && hits && TR.tide === 'flow') { mul = TRAIT.tide.mul; floatText(_a.set(P.pos.x, P.pos.y + 3, P.pos.z), 'Tidal surge!', '#7fd8ff', true); }
    TR.tide = info.ult ? '' : heals ? 'flow' : hits ? 'ebb' : TR.tide; if (TR.tide) teachTrait('tide');
  }
  return mul;
}
// every frame while playing: Heat cools, Overdrive pulses, crystals expire
function traitTick(dt) {
  if (TR.stone >= 40 && traitOf() === 'kael') teachTrait('stone'); // Quill names Stone Charge once it is worth using
  if (TR.hero !== P.hero) traitReset();
  const k = P.hero;
  if (k === 'ignis') {
    if (TR.heat > 0 && time - TR.heatT > TRAIT.heat.wait) TR.heat = Math.max(0, TR.heat - TRAIT.heat.cool * dt);
    if (TR.odEnd > time && !P.down) {
      TR.odAcc += dt;
      if (TR.odAcc >= 0.6) {
        TR.odAcc -= 0.6; const r = 4.5;
        castFx('nova', { elem: 'fire', rank: 1, pos: [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)], r });
        for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < r + m.r && Math.abs(m.pos.y - P.pos.y) < 4) hitMob(m, TR.odDmg, dx / (d || 1), dz / (d || 1), { elem: 'fire', skill: true }); }
      }
    }
  }
  if (TR.crystals.length && TR.crystals[0].end < time) TR.crystals.shift();
}
// the trait's little HUD chip next to the buffs ('' when the hero has nothing to show)
function traitChip() {
  const k = traitOf(); if (!k) return '';
  if (k === 'kael') return `<i class="buff b-trait">STONE ${Math.round(TR.stone)}%${TR.guardEnd > time ? ' x2' : ''}</i>`;
  if (k === 'yuki') return TR.veilEnd > time ? '<i class="buff b-trait tide">NEXT HIT SHATTERS</i>' : '';
  if (k === 'rokh') { const n = foes().filter((m) => m.rkMark > time).length; return n ? `<i class="buff b-trait">MARKED ${n}</i>` : ''; }
  if (k === 'ignis') return hotNow() ? `<i class="buff b-trait hot">${TR.odEnd > time ? 'OVERDRIVE' : 'OVERHEAT'} ${Math.ceil(TR.hotEnd - time)}s</i>` : `<i class="buff b-trait">HEAT ${Math.round(TR.heat)}%</i>`;
  if (k === 'nerissa') return TR.tide === 'flow' ? '<i class="buff b-trait tide">FLOW: next attack +40%</i>' : TR.tide === 'ebb' ? '<i class="buff b-trait tide">EBB: next heal +40%</i>' : '';
  if (k === 'zia') { const n = TR.crystals.length; return n ? `<i class="buff b-trait">CRYSTALS ${n}</i>` : ''; }
  if (k === 'leo') { const n = faults.filter((f) => f.end > time).length; return n ? `<i class="buff b-trait">CRACKS ${n}</i>` : ''; }
  return '';
}
// Zia: each crystal throws a beam at the nearest monster it can see (consumed); mul scales the beam's damage
function refractCrystals(dmg, base, skip) {
  const live = TR.crystals.filter((c) => c.end > time); TR.crystals.length = 0; let n = 0;
  for (const c of live) {
    let best = null, bd = TRAIT.crystal.bounce;
    for (const m of foes()) { if (skip && skip.has(m)) continue; const d = Math.hypot(m.pos.x - c.x, m.pos.z - c.z); if (d < bd) { bd = d; best = m; } }
    castFx('crystalPop', { ...base, pos: [r2(c.x), r2(c.y), r2(c.z)] });
    if (!best) continue; n++;
    const to = _b.set(best.pos.x - c.x, best.pos.y + best.h * 0.5 - c.y, best.pos.z - c.z), len = to.length() || 1;
    castFx('beam', { ...base, pos: [r2(c.x), r2(c.y), r2(c.z)], dir: [r2(to.x / len), r2(to.y / len), r2(to.z / len)], len: r2(len + 1), w: 0.8 });
    hitMob(best, dmg * TRAIT.crystal.mul, to.x / len, to.z / len, { elem: base.elem, skill: true });
  }
  return n;
}

// a monster thrown off its feet by the ground: a short stun (bosses barely notice). Only the monster's owner moves it.
function launch(m, s = FAULT.stun) { if (m.mine && !m.still && m.hp > 0) m.stunT = Math.max(m.stunT || 0, m.big ? s * 0.35 : s); }
// draws a skill effect here and on every other player's screen
function castFx(kind, o, follow) {
  fx.skill(kind, follow ? { ...o, obj: P.model } : o);
  net.send({ t: 'fx', k: kind, o, f: follow ? 1 : 0 });
}
// how long an ultimate plays out: the last meteor strike (fx.meteorDelay ends at dur) or a blade storm's spin
function ultDur(info) {
  for (const ef of info.e) if (ef.kind === 'meteor') return Math.min(2.4, 0.9 + ef.n * 0.07);
  for (const ef of info.e) if (ef.kind === 'mountain') return MOUNTAIN.slam;
  for (const ef of info.e) if (ULT_DUR[ef.kind]) return ULT_DUR[ef.kind];
  for (const ef of info.e) if (['citadel', 'sandstorm', 'sanctuary'].includes(ef.kind)) return Math.min(3, ef.dur);
  for (const ef of info.e) if (ef.kind === 'spin' && ef.dur) return ef.dur;
  return undefined;
}
// moves the hero up to dist blocks along (ux, uz), stepping up single blocks and stopping at walls; returns where it started
function travel(ux, uz, dist) {
  const s = P.pos.clone();
  for (let j = 0; j < dist * 2; j++) { const nx = P.pos.x + ux * 0.5, nz = P.pos.z + uz * 0.5; if (boxHits(nx, P.pos.y + 0.1, nz, P.hw, P.h)) { if (boxHits(nx, P.pos.y + 1.1, nz, P.hw, P.h)) break; P.pos.y += 1; } P.pos.x = nx; P.pos.z = nz; }
  return s;
}
// the aim as a flat unit vector (the facing when the aim points straight up or down)
function aimFlat() { const d = aimDir(_d), l = Math.hypot(d.x, d.z); return l > 0.2 ? [d.x / l, d.z / l] : [-Math.sin(P.yaw), -Math.cos(P.yaw)]; }
// Ignis's burning ground: ticks every 0.5 s for 3 s on monsters within r
function burnGround(x, y, z, r, dmg, elem) {
  castFx('firePool', { elem: elem || 'fire', rank: 2, pos: [r2(x), r2(y - 0.4), r2(z)], r, dur: 3 });
  for (let j = 1; j <= 6; j++) later(j * 0.5, () => { for (const m of foesNear({ x, y, z }, r)) { if (m.burnT > time) continue; m.burnT = time + 0.45; hitMob(m, dmg, 0, 0, { elem: elem || 'fire', skill: true }); } }); // overlapping pools burn a monster once a tick
}
const SFX_KIND = { rupture: 'nova', mountain: 'meteor', roll: 'nova', shield: 'volley', trap: 'nova', vault: 'dash', vent: 'beam', rocket: 'nova', comet: 'dash', halo: 'buff', tornado: 'spin', riptide: 'beam', bubble: 'heal', seed: 'volley', warp: 'dash', behind: 'dash', veil: 'buff' };
const ULT_DUR = { overdrive: 1.2, leviathan: 1.2, refract: 1.6, frozen: 2 }; // how long each new ultimate's sound plays // new effect kinds borrow the sound of the closest old one
// Heart of the Mountain timing (seconds after the cast): the mountain rises at rise, crashes down at slam (fx.js SK.mountain)
const MOUNTAIN = { rise: 1.1, slam: 2.0 };
function useSkill(i) {
  if (mode !== 'play' || modal || P.down) return;
  const rank = P.skills[i];
  if (!rank) { toast(`${D.SKILL_SLOTS[i]} not learned yet. ${D.SKILL_SOURCE[i]}.`, undefined, 'now'); sfx.error(); return; }
  if (P.cds[i] > 0) return;
  if (P.riding) dismount();
  const info = R.skillInfo(P.hero, i, rank), e = P.elem;
  P.cds[i] = R.skillCd(P, i, ST); P.atkT = 1; P.atkRate = 0; P.castT = 0.5; P.atkCount++;
  const ctx = { rank, ult: info.ult, elem: e, mul: (info.ult && ST.awakened ? 1.25 : 1) * traitCast(hero().skills[i], info) };
  if (info.ult) { sfx.ult(e, P.hero, ultDur(info)); banner(info.name, ST.awakened ? 'Awakened Ultimate' : 'Ultimate'); shake = Math.max(shake, 0.5); } else { sfx.skill(e, info.e[0] && (SFX_KIND[info.e[0].kind] || info.e[0].kind), info.e[0] && info.e[0].dur); floatText(_a.set(P.pos.x, P.pos.y + 2.4, P.pos.z), info.name, elemCss(e), true); }
  castFx('cast', { pos: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)], elem: e, rank: D.skillTier ? D.skillTier(rank) : rank, ult: info.ult });
  for (const ef of info.e) runEffect(ef, ctx);
  cev('skillUse', { i });
}
function runEffect(ef, { rank, ult, elem, mul }) {
  const base = { elem, rank: D.skillTier ? D.skillTier(rank) : rank, ult }, here = [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)], dmg = ST.atk * (ef.dmg || 0) * mul, col = elemColor(elem);
  switch (ef.kind) {
    case 'nova': {
      castFx('nova', { ...base, pos: here, r: ef.r }); shake = Math.max(shake, 0.35);
      for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < ef.r + m.r && Math.abs(m.pos.y - P.pos.y) < 4.5) { const k = 1 + (ef.knock || 0); hitMob(m, dmg, dx / (d || 1) * k, dz / (d || 1) * k, { elem, skill: true }); if (ef.fault) launch(m); } }
      if (ef.fault) faultsNear(P.pos.x, P.pos.z, ef.r + 1.5, mul);
      break;
    }
    case 'volley': {
      const d = aimDir(_d).clone(), n = ef.n, ring = ef.spread === 'ring', st = ef.style === 'bomb' ? 'bomb' : ef.style === 'arrow' ? 'arrow' : ef.style === 'shard' ? 'shard' : 'bolt';
      castFx('volley', { ...base, pos: [here[0], r2(muzzleY()), here[2]], dir: arr3(d) });
      for (let j = 0; j < n; j++) {
        let dir;
        if (ring) { const a = j / n * Math.PI * 2 + P.yaw; dir = new V3(Math.sin(a), -0.02, Math.cos(a)); }
        else { const a = (j - (n - 1) / 2) * ef.spread, c = Math.cos(a), s = Math.sin(a); dir = new V3(d.x * c - d.z * s, d.y, d.x * s + d.z * c); }
        fire(dir, { speed: ef.speed, c: col, g: ef.g || 0, dmg, rad: ef.rad || 0, pierce: ef.pierce, elem, skill: true, up: st === 'bomb' ? 4 : 0, y: ring ? 0.8 : undefined, st, quiet: n > 10, flt: ef.fault ? mul : 0, tag: ef.tag || '', burn: ef.burn ? ST.atk * ef.burn * mul : 0 });
      }
      if (n > 10) net.send({ t: 'ringv', p: [here[0], r2(P.pos.y + 0.8), here[2]], n, sp: ef.speed, c: col, s: STYLE_ID.indexOf(st), a: r2(P.yaw) });
      break;
    }
    case 'beam': {
      const d = aimDir(_d).clone(), o = new V3(P.pos.x, muzzleY(), P.pos.z), hitSet = new Set();
      castFx('beam', { ...base, pos: arr3(o), dir: arr3(d), len: ef.len, w: ef.w }); shake = Math.max(shake, 0.2);
      for (const m of foes()) {
        _b.set(m.pos.x - o.x, m.pos.y + m.h / 2 - o.y, m.pos.z - o.z); const t = _b.dot(d);
        if (t < 0 || t > ef.len) continue;
        if (_b.addScaledVector(d, -t).length() < m.r + ef.w * 0.5 + m.h * 0.25) { hitMob(m, dmg, d.x, d.z, { elem, skill: true }); hitSet.add(m); }
      }
      if (ef.refract && TR.crystals.length) later(0.15, () => refractCrystals(dmg, base, hitSet));
      break;
    }
    case 'dash': {
      const fx_ = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), sx = P.pos.x, sy = P.pos.y, sz = P.pos.z;
      for (let j = 0; j < ef.dist * 2; j++) { const nx = P.pos.x + fx_ * 0.5, nz = P.pos.z + fz * 0.5; if (boxHits(nx, P.pos.y + 0.1, nz, P.hw, P.h)) { if (boxHits(nx, P.pos.y + 1.1, nz, P.hw, P.h)) break; P.pos.y += 1; } P.pos.x = nx; P.pos.z = nz; }
      const len = Math.hypot(P.pos.x - sx, P.pos.z - sz) || 1;
      if (ef.tunnel) castFx('tunnel', { ...base, pos: [r2(sx), r2(sy), r2(sz)], to: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] });
      else castFx('dash', { ...base, pos: [r2(sx), r2(sy + 1), r2(sz)], to: [r2(P.pos.x), r2(P.pos.y + 1), r2(P.pos.z)] });
      for (const m of foes()) {
        const t = clamp(((m.pos.x - sx) * fx_ + (m.pos.z - sz) * fz), 0, len);
        if (Math.hypot(m.pos.x - sx - fx_ * t, m.pos.z - sz - fz * t) < m.r + 1.8 && Math.abs(m.pos.y - P.pos.y) < 4) { hitMob(m, dmg, fx_ * (ef.bash ? 3 : 1), fz * (ef.bash ? 3 : 1), { elem, skill: true }); if (ef.bash) launch(m, 1); }
      }
      P.safeT = Math.max(P.safeT, ef.tunnel ? 1 : 0.6); P.vel.y = ef.tunnel ? 6 : 2; // bursting up out of the tunnel
      if (ef.tunnel) shake = Math.max(shake, 0.3);
      break;
    }
    case 'roll': { // Leo: a boulder rolling along the ground for len blocks; hits each monster once, pops the cracks it crosses
      const [ux, uz] = aimFlat(), sx = P.pos.x + ux * 1.5, sz = P.pos.z + uz * 1.5, y = P.pos.y, T = ef.len / 14, hit = new Set();
      castFx('roll', { ...base, a: [r2(sx), r2(y), r2(sz)], b: [r2(sx + ux * ef.len), r2(y), r2(sz + uz * ef.len)], r: ef.r, dur: T });
      for (let j = 1; j <= 10; j++) later(T * j / 10, () => {
        const f = ef.len * j / 10, cx = sx + ux * f, cz = sz + uz * f;
        for (const m of foesNear({ x: cx, y, z: cz }, ef.r)) { if (hit.has(m)) continue; hit.add(m); const sd = ((m.pos.x - cx) * uz - (m.pos.z - cz) * ux) >= 0 ? 1 : -1; hitMob(m, dmg, ux * 2 + uz * sd * 2, uz * 2 - ux * sd * 2, { elem, skill: true }); launch(m, 0.7); }
        faultsNear(cx, cz, ef.r + 1, mul); if (j % 3 === 0) sfx.impact('earth', cx, cz);
      });
      break;
    }
    case 'shield': { // Kael: the shield bounces between monsters (0.16 s a hop; it can come back to one) and flies back to him
      let cur = aimMob(18); if (!cur) { let bd = 12; for (const m of foes()) { const d = m.pos.distanceTo(P.pos); if (d < bd) { bd = d; cur = m; } } }
      const pts = [[here[0], r2(P.pos.y + 1.2), here[2]]], order = [];
      if (!cur) { const [ux, uz] = aimFlat(); pts.push([r2(P.pos.x + ux * 10), r2(P.pos.y + 1.2), r2(P.pos.z + uz * 10)]); }
      for (let j = 0; cur && j < ef.jumps; j++) {
        order.push(cur); pts.push([r2(cur.pos.x), r2(cur.pos.y + cur.h * 0.5), r2(cur.pos.z)]);
        let next = null, bd = ef.range; for (const m of foes()) { if (m === cur || (m === order[order.length - 2] && foes().length > 2)) continue; /* never straight back */ const d = m.pos.distanceTo(cur.pos); if (d < bd) { bd = d; next = m; } }
        cur = next;
      }
      castFx('shield', { ...base, pts, hop: 0.16 });
      order.forEach((m, j) => later(0.16 * (j + 1), () => { if (m.hp <= 0) return; hitMob(m, dmg, 0, 0, { elem, skill: true }); launch(m, 0.4); if (traitOf() === 'kael') TR.stone = Math.min(100, TR.stone + 8); sfx.impact('earth', m.pos.x, m.pos.z); }));
      break;
    }
    case 'trap': { // Rokh: a trap at his feet; bursts when a monster comes within r (checked 4 times a second), marking all it hits
      const c = P.pos.clone();
      castFx('trap', { ...base, pos: [r2(c.x), r2(c.y), r2(c.z)], r: ef.r, dur: ef.life });
      let gone = false;
      for (let t = 0.4; t < ef.life; t += 0.25) later(t, () => {
        if (gone || !foesNear(c, ef.r).length) return; gone = true;
        castFx('trapPop', { ...base, pos: [r2(c.x), r2(c.y), r2(c.z)], r: ef.r * 1.4 }); sfx.impact('fire', c.x, c.z); shake = Math.max(shake, 0.3);
        for (const m of foesNear(c, ef.r * 1.4)) { hitMob(m, dmg, 0, 0, { elem, skill: true }); launch(m, 1.2); if (traitOf() === 'rokh' && !(m.rkMark > time)) markMob(m); }
      });
      break;
    }
    case 'vault': { // Rokh: flips backwards, then fires one arrow at each of n monsters (marked ones first)
      const [ux, uz] = aimFlat(), a = travel(-ux, -uz, ef.dist); P.vel.y = 8; P.safeT = Math.max(P.safeT, 0.5);
      castFx('vault', { ...base, pos: [r2(a.x), r2(a.y), r2(a.z)], to: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] });
      later(0.18, () => {
        const near = foes().filter((m) => m.pos.distanceTo(P.pos) < 26).sort((p, q) => ((q.rkMark > time) - (p.rkMark > time)) || p.pos.distanceTo(P.pos) - q.pos.distanceTo(P.pos));
        for (let j = 0; j < Math.min(ef.n, near.length); j++) {
          const m = near[j], d = new V3(m.pos.x - P.pos.x, m.pos.y + m.h * 0.5 - muzzleY(), m.pos.z - P.pos.z).normalize();
          fire(d, { speed: 55, c: col, g: 0, dmg, elem, skill: true, st: 'arrow' });
        }
      });
      break;
    }
    case 'vent': { // Ignis: a cone of fire; stored Heat makes it hotter (x1 .. x2) and is used up
      const [ux, uz] = aimFlat(), heat = traitOf() === 'ignis' ? (hotNow() ? 100 : TR.heat) : 0, k = 1 + heat / 100;
      if (traitOf() === 'ignis' && !hotNow()) TR.heat = 0;
      castFx('vent', { ...base, pos: [here[0], r2(P.pos.y + 1), here[2]], dir: [r2(ux), 0, r2(uz)], len: ef.len, k: r2(k) }); shake = Math.max(shake, 0.25 + 0.2 * (k - 1));
      if (heat >= 30) floatText(_a.set(P.pos.x, P.pos.y + 3, P.pos.z), `Heat x${k.toFixed(1)}`, '#ffb03c', true);
      for (const m of foes()) {
        const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > ef.len + m.r || Math.abs(m.pos.y - P.pos.y) > 4) continue;
        if (d > 1.5 && (dx * ux + dz * uz) / d < 0.6) continue; // about a 106 degree cone
        hitMob(m, dmg * k, ux * 1.5, uz * 1.5, { elem, skill: true });
      }
      break;
    }
    case 'rocket': { // Ignis: blast at his feet, rockets forward, blast where he lands
      const blast = (x, y, z, f) => { castFx('nova', { ...base, pos: [r2(x), r2(y + 0.2), r2(z)], r: ef.r }); sfx.impact('fire', x, z); shake = Math.max(shake, 0.35); for (const m of foesNear({ x, y, z }, ef.r)) { const dx = m.pos.x - x, dz = m.pos.z - z, d = Math.hypot(dx, dz) || 1; hitMob(m, dmg * f, dx / d * 2, dz / d * 2, { elem, skill: true }); launch(m, 0.6); } };
      const [ux, uz] = aimFlat(); blast(P.pos.x, P.pos.y, P.pos.z, 0.6);
      const a = travel(ux, uz, ef.dist); P.vel.y = 10; P.safeT = Math.max(P.safeT, 0.9);
      castFx('rocket', { ...base, pos: [r2(a.x), r2(a.y), r2(a.z)], to: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] });
      later(0.55, () => blast(P.pos.x, P.pos.y, P.pos.z, 1));
      break;
    }
    case 'comet': { // Luna: flies up and dives onto the aim point (at most dist away)
      const t = aimPoint(_c, ef.dist + 4), dx = t.x - P.pos.x, dz = t.z - P.pos.z, l = Math.hypot(dx, dz) || 1, go = clamp(l - 1, 0, ef.dist);
      const a = travel(dx / l, dz / l, go); P.safeT = Math.max(P.safeT, 0.7); P.vel.y = -6;
      castFx('comet', { ...base, pos: [r2(a.x), r2(a.y), r2(a.z)], to: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] });
      later(0.22, () => {
        castFx('nova', { ...base, pos: [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)], r: ef.r }); shake = Math.max(shake, 0.4); sfx.impact(elem, P.pos.x, P.pos.z);
        for (const m of foesNear(P.pos, ef.r)) { const ddx = m.pos.x - P.pos.x, ddz = m.pos.z - P.pos.z, d = Math.hypot(ddx, ddz) || 1; hitMob(m, dmg, ddx / d * 2.5, ddz / d * 2.5, { elem, skill: true }); launch(m, 0.6); }
      });
      break;
    }
    case 'halo': { // Luna: a light shield that soaks damage, a little heal, and protection for friends near her
      P.barrier = Math.max(P.barrier || 0, Math.round(P.maxHp * ef.barrier * mul));
      runEffect({ kind: 'heal', pct: ef.pct, r: ef.r }, { rank, ult: false, elem, mul: 1 });
      runEffect({ kind: 'buff', dur: ef.dur, guard: ef.guard, party: ef.r }, { rank, ult: false, elem, mul: 1 });
      castFx('halo', { ...base, pos: here, dur: ef.dur }, true);
      floatText(_a.set(P.pos.x, P.pos.y + 3, P.pos.z), `Shield ${P.barrier}`, '#fff0a0', true);
      break;
    }
    case 'tornado': { // Luna: a whirlwind travelling len blocks over dur, pulling monsters to its centre and hurting them
      const [ux, uz] = aimFlat(), sx = P.pos.x + ux * 2, sz = P.pos.z + uz * 2, y = P.pos.y;
      castFx('tornado', { ...base, pos: [r2(sx), r2(y), r2(sz)], dir: [r2(ux), 0, r2(uz)], sp: r2(ef.len / ef.dur), dur: ef.dur, r: ef.r });
      for (let j = 1, n = Math.round(ef.dur / 0.25); j <= n; j++) later(j * 0.25, () => {
        const f = ef.len * j / n, cx = sx + ux * f, cz = sz + uz * f;
        for (const m of foesNear({ x: cx, y, z: cz }, ef.r + 2)) { const dx = cx - m.pos.x, dz = cz - m.pos.z, d = Math.hypot(dx, dz) || 1; hitMob(m, dmg, dx / d * 2.2 + ux, dz / d * 2.2 + uz, { elem, skill: true }); }
      });
      break;
    }
    case 'riptide': { // Nerissa: a wave rushes out along the aim, then the current drags what it hit back toward her
      const [ux, uz] = aimFlat(), sx = P.pos.x, sz = P.pos.z, hit = [];
      castFx('riptide', { ...base, a: [r2(sx), r2(P.pos.y), r2(sz)], b: [r2(sx + ux * ef.len), r2(P.pos.y), r2(sz + uz * ef.len)], w: ef.w, dur: 0.7 });
      for (const m of foes()) {
        const t = (m.pos.x - sx) * ux + (m.pos.z - sz) * uz; if (t < -1 || t > ef.len + 1) continue;
        if (Math.abs((m.pos.x - sx) * uz - (m.pos.z - sz) * ux) > ef.w + m.r || Math.abs(m.pos.y - P.pos.y) > 4.5) continue;
        hit.push(m); later(0.25 * clamp(t / ef.len, 0, 1), () => { if (m.hp > 0) hitMob(m, dmg, ux, uz, { elem, skill: true }); });
      }
      later(0.7, () => { for (const m of hit) if (m.hp > 0) { hitMob(m, dmg * 0.8, -ux * 4, -uz * 4, { elem, skill: true }); launch(m, 0.5); } });
      break;
    }
    case 'bubble': { // Nerissa: traps the aimed monster; it takes +20% damage, then the bubble bursts
      let m = aimMob(22); if (!m) { let bd = 14; for (const q of foes()) { const d = q.pos.distanceTo(P.pos); if (d < bd) { bd = d; m = q; } } }
      if (!m) { toast('No monster to trap!', '#bfeaff', 'now'); break; }
      const dur = m.big ? ef.dur * 0.5 : ef.dur, p = [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z)];
      m.bubT = time + dur; launch(m, dur);
      castFx('bubble', { ...base, pos: p, r: Math.max(1.2, m.r + 0.6), h: m.h, dur });
      later(dur, () => {
        m.bubT = 0; const c = { x: m.pos.x, y: m.pos.y, z: m.pos.z };
        castFx('nova', { ...base, pos: [r2(c.x), r2(c.y + 0.2), r2(c.z)], r: ef.r }); sfx.impact('water', c.x, c.z);
        for (const q of foesNear(c, ef.r)) hitMob(q, dmg, 0, 0, { elem, skill: true });
      });
      break;
    }
    case 'seed': { // Zia: n crystals in a ring at the aim point, each zapping the nearest monster
      const c = aimPoint(_c, 24).clone(), y = world.groundBelow(c.x, Math.min(WH - 2, c.y + 6), c.z) + 2.2;
      castFx('volley', { ...base, pos: [here[0], r2(muzzleY()), here[2]], dir: arr3(aimDir(_d)) });
      for (let j = 0; j < ef.n; j++) {
        const a = P.yaw + j * Math.PI * 2 / ef.n, k = { x: c.x + Math.sin(a) * 2.4, y, z: c.z + Math.cos(a) * 2.4, end: time + TRAIT.crystal.life };
        later(0.2 + j * 0.08, () => {
          if (traitOf() === 'zia') { TR.crystals.push(k); if (TR.crystals.length > TRAIT.crystal.max) TR.crystals.shift(); }
          castFx('crystal', { ...base, pos: [r2(k.x), r2(k.y), r2(k.z)], dur: TRAIT.crystal.life });
          let best = null, bd = ef.r; for (const m of foes()) { const d = Math.hypot(m.pos.x - k.x, m.pos.z - k.z); if (d < bd) { bd = d; best = m; } }
          if (best) { castFx('chain', { ...base, pts: [[r2(k.x), r2(k.y), r2(k.z)], [r2(best.pos.x), r2(best.pos.y + best.h * 0.5), r2(best.pos.z)]] }); hitMob(best, dmg, 0, 0, { elem, skill: true }); }
        });
      }
      break;
    }
    case 'warp': { // Zia: to her furthest crystal (else a blink ahead), a crystal left where she stood, a burst of light on arrival
      const a = P.pos.clone(); let to = null, bd = 3;
      for (const k of TR.crystals) { if (k.end < time) continue; const d = Math.hypot(k.x - P.pos.x, k.z - P.pos.z), gy = world.groundBelow(k.x, k.y + 1, k.z); if (d > bd && d < 40 && !boxHits(k.x, gy + 0.05, k.z, P.hw, P.h)) { bd = d; to = [k.x, gy + 0.05, k.z]; } }
      if (to) P.pos.set(to[0], to[1], to[2]); else { const [ux, uz] = aimFlat(); travel(ux, uz, ef.dist); }
      P.safeT = Math.max(P.safeT, 0.5); P.vel.set(0, 0, 0);
      castFx('warp', { ...base, a: [r2(a.x), r2(a.y), r2(a.z)], b: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] });
      if (traitOf() === 'zia') { const k = { x: a.x, y: a.y + 2, z: a.z, end: time + TRAIT.crystal.life }; TR.crystals.push(k); if (TR.crystals.length > TRAIT.crystal.max) TR.crystals.shift(); castFx('crystal', { ...base, pos: [r2(k.x), r2(k.y), r2(k.z)], dur: TRAIT.crystal.life }); }
      castFx('nova', { ...base, pos: [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)], r: ef.r });
      for (const m of foesNear(P.pos, ef.r)) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1; hitMob(m, dmg, dx / d * 2, dz / d * 2, { elem, skill: true }); }
      break;
    }
    case 'behind': { // Yuki: appears behind the most Frost-marked monster in reach (else the aimed one), strikes, leaves two Frost Marks
      let m = null, bf = 0;
      if (traitOf() === 'yuki') for (const q of foes()) { const f = q.frostT > time ? q.frost || 0 : 0; if (f > bf && q.pos.distanceTo(P.pos) < ef.range) { bf = f; m = q; } }
      if (!m) m = aimMob(ef.range); if (!m) { let bd = ef.range; for (const q of foes()) { const d = q.pos.distanceTo(P.pos); if (d < bd) { bd = d; m = q; } } }
      const a = P.pos.clone();
      if (!m) { const [ux, uz] = aimFlat(); travel(ux, uz, 6); castFx('shadowStep', { ...base, a: [r2(a.x), r2(a.y), r2(a.z)], b: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] }); break; }
      let dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      for (const k of [1, -1]) { // behind it if there is room, else in front
        const x = m.pos.x + dx * (m.r + 1.2) * k, z = m.pos.z + dz * (m.r + 1.2) * k, y = world.groundBelow(x, m.pos.y + 3, z) + 0.05;
        if (!boxHits(x, y, z, P.hw, P.h) && Math.abs(y - m.pos.y) < 3) { P.pos.set(x, y, z); break; }
      }
      P.yaw = Math.atan2(-(m.pos.x - P.pos.x), -(m.pos.z - P.pos.z)); P.vel.set(0, 0, 0); P.safeT = Math.max(P.safeT, 0.4);
      castFx('shadowStep', { ...base, a: [r2(a.x), r2(a.y), r2(a.z)], b: [r2(P.pos.x), r2(P.pos.y), r2(P.pos.z)] });
      later(0.08, () => {
        if (m.hp <= 0) return; hitMob(m, dmg, -dx * 1.5, -dz * 1.5, { elem, skill: true });
        if (traitOf() === 'yuki') { if (!(m.frostT > time)) m.frost = 0; m.frost = Math.min(TRAIT.frost.max, (m.frost || 0) + 2); m.frostT = time + TRAIT.frost.life; }
      });
      break;
    }
    case 'veil': { // Yuki: vanishes in snow, freezes monsters near her for a moment; her next hit Shatters
      castFx('veil', { ...base, pos: here, r: ef.r }); P.safeT = Math.max(P.safeT, 0.8);
      for (const m of foesNear(P.pos, ef.r)) { launch(m, 1.4); fx.mobFx('freeze', { pos: [r2(m.pos.x), r2(m.pos.y + m.h * 0.5), r2(m.pos.z)] }); }
      if (ef.speed) runEffect({ kind: 'buff', dur: ef.dur, speed: ef.speed }, { rank, ult: false, elem, mul: 1 });
      if (traitOf() === 'yuki') TR.veilEnd = time + ef.dur;
      break;
    }
    case 'citadel': { // Kael: walls rise around him; the party inside is shielded, monsters inside are hurled out every 0.75 s
      const c = P.pos.clone(), r = ef.r;
      runEffect({ kind: 'buff', dur: ef.dur, guard: ef.guard, atk: ef.atk, party: r + 2 }, { rank, ult: false, elem, mul: 1 });
      castFx('citadel', { ...base, pos: [r2(c.x), r2(c.y), r2(c.z)], r, dur: ef.dur }); shake = Math.max(shake, 0.5);
      const pulses = Math.floor(ef.dur / 0.75);
      for (let j = 0; j <= pulses; j++) later(j * 0.75, () => {
        for (const m of foes()) { const dx = m.pos.x - c.x, dz = m.pos.z - c.z, dd = Math.hypot(dx, dz); if (dd < r + m.r && Math.abs(m.pos.y - c.y) < 5) { hitMob(m, dmg, dx / (dd || 1) * 3, dz / (dd || 1) * 3, { elem, skill: true }); launch(m, 0.5); } }
      });
      break;
    }
    case 'sandstorm': { // Rokh: a storm at the aim point marks everything in it; n arrows strike every 0.4 s, marked monsters first
      const c = aimPoint(_c, 30).clone(), y = world.groundBelow(c.x, Math.min(WH - 2, c.y + 6), c.z), r = ef.r;
      castFx('sandstorm', { ...base, pos: [r2(c.x), r2(y), r2(c.z)], r, dur: ef.dur });
      for (let j = 0, ticks = Math.floor(ef.dur / 0.4); j < ticks; j++) later(0.3 + j * 0.4, () => {
        const inside = foes().filter((m) => Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < r + m.r && Math.abs(m.pos.y - y) < 6);
        for (const m of inside) if (!(m.rkMark > time)) markMob(m);
        inside.sort((a, b) => Math.hypot(a.pos.x - c.x, a.pos.z - c.z) - Math.hypot(b.pos.x - c.x, b.pos.z - c.z));
        for (let q = 0; q < Math.min(ef.n, inside.length); q++) {
          const m = inside[(j * ef.n + q) % inside.length];
          fx.skill('arrowRain', { elem, rank: 3, pos: [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z)] });
          hitMob(m, dmg, 0, 0, { elem, skill: true });
        }
        if (inside.length) sfx.impact(elem, c.x, c.z);
      });
      break;
    }
    case 'overdrive': { // Ignis: a blast, then Overheated for dur with flame pulses
      const here2 = [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)];
      castFx('overdrive', { ...base, pos: here2, r: ef.r, dur: ef.dur }, true); shake = Math.max(shake, 0.6);
      for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < ef.r + m.r && Math.abs(m.pos.y - P.pos.y) < 5) { hitMob(m, dmg, dx / (d || 1) * 3, dz / (d || 1) * 3, { elem, skill: true }); launch(m, 0.6); } }
      if (traitOf() === 'ignis') { TR.heat = 0; TR.hotEnd = Math.max(TR.hotEnd, time + ef.dur); TR.odEnd = time + ef.dur; TR.odAcc = 0; TR.odDmg = ST.atk * ef.pulse * mul; }
      break;
    }
    case 'sanctuary': { // Luna: a circle of starlight following her: heals friends and strikes monsters every second
      runEffect({ kind: 'buff', dur: ef.dur, guard: ef.guard, party: ef.r }, { rank, ult: false, elem, mul: 1 });
      castFx('sanctuary', { ...base, pos: here, r: ef.r, dur: ef.dur }, true);
      for (let j = 0; j < Math.floor(ef.dur); j++) later(0.5 + j, () => {
        if (P.down) return; const h = [r2(P.pos.x), r2(P.pos.y + 0.2), r2(P.pos.z)];
        heal(P.maxHp * ef.pct); net.send({ t: 'heal', x: h[0], y: h[1], z: h[2], r: ef.r, p: ef.pct });
        for (const m of foes()) { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d < ef.r + m.r && Math.abs(m.pos.y - P.pos.y) < 5) { fx.skill('arrowRain', { elem, rank: 2, pos: [r2(m.pos.x), r2(m.pos.y), r2(m.pos.z)], star: true }); hitMob(m, dmg, 0, 0, { elem, skill: true }); } }
      });
      break;
    }
    case 'leviathan': { // Nerissa: a sea spirit surges along the aim, w wide; monsters are thrown back as it passes
      const d = aimDir(_d), l = Math.hypot(d.x, d.z) || 1, ux = l > 0.2 ? d.x / l : -Math.sin(P.yaw), uz = l > 0.2 ? d.z / l : -Math.cos(P.yaw), sx = P.pos.x, sz = P.pos.z, T = 0.8;
      castFx('leviathan', { ...base, a: [r2(sx), r2(P.pos.y), r2(sz)], b: [r2(sx + ux * ef.len), r2(P.pos.y), r2(sz + uz * ef.len)], w: ef.w, dur: T }); shake = Math.max(shake, 0.5);
      for (const m of foes()) {
        const t = (m.pos.x - sx) * ux + (m.pos.z - sz) * uz; if (t < -1 || t > ef.len + 1) continue;
        if (Math.abs((m.pos.x - sx) * uz - (m.pos.z - sz) * ux) > ef.w + m.r || Math.abs(m.pos.y - P.pos.y) > 6) continue;
        later(T * clamp(t / ef.len, 0, 1), () => { if (m.hp > 0) { hitMob(m, dmg, ux * 4, uz * 4, { elem, skill: true }); launch(m, 0.9); } });
      }
      break;
    }
    case 'refract': { // Zia: 5 prisms on a circle at the aim point + her crystals; beams leap between them in 3 pulses
      const c = aimPoint(_c, 30).clone(), y = world.groundBelow(c.x, Math.min(WH - 2, c.y + 6), c.z) + 1.6, r = ef.r, pts = [];
      for (let j = 0; j < 5; j++) { const a = P.yaw + j * Math.PI * 2 / 5; pts.push([r2(c.x + Math.sin(a) * r), r2(y), r2(c.z + Math.cos(a) * r)]); }
      for (const k of TR.crystals) if (k.end > time && Math.hypot(k.x - c.x, k.z - c.z) < r * 2.5) pts.push([r2(k.x), r2(k.y), r2(k.z)]);
      TR.crystals.length = 0;
      const segs = []; for (let j = 0; j < pts.length; j++) { segs.push([j, (j + 2) % pts.length]); if (j >= 5) segs.push([j, j % 5]); }
      castFx('refract', { ...base, pts, segs, pulses: 3, gap: 0.5 });
      for (let p = 0; p < 3; p++) later(0.45 + p * 0.5, () => {
        for (const m of foes()) {
          const my = m.pos.y + m.h * 0.5; let hit = false;
          for (const [i0, i1] of segs) { const a = pts[i0], b = pts[i1], vx = b[0] - a[0], vz = b[2] - a[2], L2 = vx * vx + vz * vz || 1, t = clamp(((m.pos.x - a[0]) * vx + (m.pos.z - a[2]) * vz) / L2, 0, 1); if (Math.hypot(a[0] + vx * t - m.pos.x, a[2] + vz * t - m.pos.z) < m.r + 1.3 && Math.abs(my - y) < 4) { hit = true; break; } }
          if (!hit && Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < r * 0.5 + m.r && Math.abs(my - y) < 4) hit = true; // the bright heart of the star
          if (hit) hitMob(m, dmg, 0, 0, { elem, skill: true });
        }
        sfx.impact(elem, c.x, c.z);
      });
      break;
    }
    case 'frozen': { // Yuki: freezes everything near with 3 Frost Marks, n strikes between them, then the ice shatters
      const c = P.pos.clone(), r = ef.r, all = foes().filter((m) => Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < r + m.r && Math.abs(m.pos.y - c.y) < 5);
      castFx('frozen', { ...base, pos: [r2(c.x), r2(c.y), r2(c.z)], r, dur: 1.9 }); P.safeT = Math.max(P.safeT, 2);
      for (const m of all) { launch(m, 2.2); m.frost = TRAIT.frost.max; m.frostT = time + TRAIT.frost.life; }
      all.sort((a, b) => Math.hypot(a.pos.x - c.x, a.pos.z - c.z) - Math.hypot(b.pos.x - c.x, b.pos.z - c.z));
      let prev = [r2(c.x), r2(c.y + 1), r2(c.z)];
      for (let j = 0; j < ef.n && all.length; j++) {
        const m = all[j % all.length], to = [r2(m.pos.x), r2(m.pos.y + 1), r2(m.pos.z)], from = prev; prev = to;
        later(0.25 + j * 0.12, () => { fx.skill('dash', { elem, rank: 3, pos: from, to }); if (m.hp > 0) hitMob(m, dmg, 0, 0, { elem, skill: j < all.length, imp: 'yuki' }); });
      }
      later(1.9, () => {
        for (const m of foes()) { const dx = m.pos.x - c.x, dz = m.pos.z - c.z, dd = Math.hypot(dx, dz); if (dd < r + m.r && Math.abs(m.pos.y - c.y) < 5) { m.frost = TRAIT.frost.max; m.frostT = time + 1; hitMob(m, dmg * 1.5, dx / (dd || 1) * 2, dz / (dd || 1) * 2, { elem, skill: true }); } }
        shake = Math.max(shake, 0.5); sfx.impact(elem, c.x, c.z);
      });
      break;
    }
    case 'rupture': { // a line of rock tearing forward along the ground; strikes land as the spikes reach them
      const d = aimDir(_d), l = Math.hypot(d.x, d.z) || 1, ux = l > 0.2 ? d.x / l : -Math.sin(P.yaw), uz = l > 0.2 ? d.z / l : -Math.cos(P.yaw), sx = P.pos.x + ux, sz = P.pos.z + uz;
      const ex = sx + ux * ef.len, ez = sz + uz * ef.len, T = 0.32;
      castFx('rupture', { ...base, a: [r2(sx), r2(P.pos.y), r2(sz)], b: [r2(ex), r2(P.pos.y), r2(ez)], w: ef.w, dur: T }); shake = Math.max(shake, 0.3);
      for (const m of foes()) {
        const t = (m.pos.x - sx) * ux + (m.pos.z - sz) * uz; if (t < -1 || t > ef.len + 1) continue;
        if (Math.abs((m.pos.x - sx) * uz - (m.pos.z - sz) * ux) > ef.w + m.r || Math.abs(m.pos.y - P.pos.y) > 4.5) continue;
        later(T * clamp(t / ef.len, 0, 1), () => { if (m.hp > 0) { hitMob(m, dmg, ux * 1.5, uz * 1.5, { elem, skill: true }); launch(m); } });
      }
      popFaults((f) => { const t = (f.x - sx) * ux + (f.z - sz) * uz; return t > -2 && t < ef.len + 2 && Math.abs((f.x - sx) * uz - (f.z - sz) * ux) < ef.w + 2; }, mul);
      break;
    }
    case 'mountain': { // Leo's ultimate: stones rise, golden cracks race out, a mountain bursts up (rise), then crashes down (slam)
      const c = aimPoint(_c, 14).clone(), y = world.groundBelow(c.x, Math.min(WH - 2, c.y + 6), c.z), r = ef.r, fd = dmg;
      castFx('mountain', { ...base, pos: [r2(c.x), r2(y), r2(c.z)], r, rise: MOUNTAIN.rise, slam: MOUNTAIN.slam });
      const hitAll = (k, kb, stun) => { for (const m of foes()) { const dx = m.pos.x - c.x, dz = m.pos.z - c.z, dd = Math.hypot(dx, dz); if (dd < r + m.r && Math.abs(m.pos.y - y) < 6) { hitMob(m, fd * k, dx / (dd || 1) * kb, dz / (dd || 1) * kb, { elem, skill: true }); launch(m, stun); } } };
      later(MOUNTAIN.rise, () => { hitAll(0.35, 0.5, 1.1); shake = Math.max(shake, 0.4); popFaults((f) => Math.hypot(f.x - c.x, f.z - c.z) < r * 1.6, mul * 1.5); });
      later(MOUNTAIN.slam, () => { hitAll(1, 3, 0.8); shake = Math.max(shake, 0.7); sfx.impact(elem, c.x, c.z); });
      break;
    }
    case 'meteor': {
      const c = ef.self ? P.pos.clone() : aimPoint(_c, 30).clone(), n = ef.n, dur = Math.min(2.4, 0.9 + n * 0.07), pts = [];
      const near = foes().filter((m) => Math.hypot(m.pos.x - c.x, m.pos.z - c.z) < ef.area + 4);
      for (let j = 0; j < n; j++) {
        let x, z;
        if (near.length && (j === 0 || Math.random() < 0.55)) { const m = near[j % near.length]; x = m.pos.x + rand(-0.8, 0.8); z = m.pos.z + rand(-0.8, 0.8); }
        else if (j === 0 && !ef.self) { x = c.x; z = c.z; }
        else { const a = rand(Math.PI * 2), rr = Math.sqrt(Math.random()) * ef.area; x = c.x + Math.sin(a) * rr; z = c.z + Math.cos(a) * rr; }
        pts.push([r2(x), world.groundBelow(x, Math.min(WH - 2, c.y + 8), z), r2(z)]);
      }
      castFx('meteor', { ...base, pts, r: ef.r, dur });
      pts.forEach((p, j) => later(fx.meteorDelay(j, n, dur), () => {
        sfx.impact(elem, p[0], p[2]); if (Math.hypot(p[0] - P.pos.x, p[2] - P.pos.z) < 20) shake = Math.max(shake, ult ? 0.45 : 0.25);
        for (const m of foes()) { const dx = m.pos.x - p[0], dz = m.pos.z - p[2], d = Math.hypot(dx, dz); if (d < ef.r + m.r && Math.abs(m.pos.y - p[1]) < 5) hitMob(m, dmg, dx / (d || 1), dz / (d || 1), { elem, skill: true }); }
      }));
      break;
    }
    case 'buff': {
      for (const k of ['guard', 'atk', 'speed', 'regen']) if (ef[k]) R.addBuff(P, k, ef[k], ef.dur);
      if (ef.retaliate && traitOf() === 'kael') { TR.guardEnd = time + ef.dur; TR.retDmg = ST.atk * ef.retaliate * mul; }
      recalc(); castFx('buff', { ...base, pos: here, dur: ef.dur, r: ef.party || 0 }, true);
      if (ef.party) net.send({ t: 'buff', x: here[0], y: here[1], z: here[2], r: ef.party, d: ef.dur, b: { guard: ef.guard || 0, atk: ef.atk || 0, speed: ef.speed || 0, regen: ef.regen || 0 } });
      break;
    }
    case 'heal': {
      const pct = Math.min(1, ef.pct * mul);
      heal(P.maxHp * pct); castFx('heal', { ...base, pos: here, r: ef.r, dur: 1.4 }, true);
      net.send({ t: 'heal', x: here[0], y: here[1], z: here[2], r: ef.r, p: r2(pct) });
      break;
    }
    case 'spin': {
      P.spin = { t: ef.dur, r: ef.r, dmg, acc: 0.33, elem };
      castFx('spin', { ...base, pos: here, r: ef.r, dur: ef.dur }, true);
      break;
    }
    case 'chain': {
      let cur = aimMob(22);
      if (!cur) { let bd = 14; for (const m of foes()) { const d = m.pos.distanceTo(P.pos); if (d < bd) { bd = d; cur = m; } } }
      const pts = [[here[0], r2(muzzleY()), here[2]]], done = new Set();
      if (!cur) { const d = aimDir(_d); pts.push([r2(P.pos.x + d.x * 8), r2(muzzleY() + d.y * 8), r2(P.pos.z + d.z * 8)]); }
      for (let j = 0; cur && j < ef.jumps; j++) {
        done.add(cur); pts.push([r2(cur.pos.x), r2(cur.pos.y + cur.h * 0.5), r2(cur.pos.z)]);
        const from = cur; hitMob(cur, dmg, 0, 0, { elem, skill: true });
        let next = null, bd = ef.range; for (const m of foes()) { if (done.has(m)) continue; const d = m.pos.distanceTo(from.pos); if (d < bd) { bd = d; next = m; } }
        cur = next;
      }
      castFx('chain', { ...base, pts });
      break;
    }
  }
}

// ------------------------------------------------------------ monsters
const mobs = [];
const mobById = new Map();
let mobSeq = 0, spawnT = 2, chaseN = 0, lastChaseT = -99; // chaseN: wild monsters chasing me now (spawnMobs); prowling stops at 3
const SPN = { try: 0, full: 0, safe: 0, grace: 0, ahead: 0, friend: 0, ground: 0, ok: 0, giveUp: 0, fade: 0, recycled: 0 }; // why wild spawns fail (tools/spawncheck.mjs)
// mob codes: 0..3 zone monsters, 10 guardian, 11 / 16 mini bosses, 12..15 temple avatars, 17 ritual totem, 18 Rift Horror,
// 20 / 21 potion-area monsters, 22 potion-area titan (data.js SPECIAL)
const BOSS = 10, MINI0 = 11, MINI1 = 16, AVATAR = 12, TOTEM = 17, HORROR = 18, SPEC0 = 20, TITAN = 22;
const SPECIAL = D.SPECIAL || {};
const miniIdx = (code) => (code === MINI0 ? 0 : code === MINI1 ? 1 : -1);
const defCache = new Map();
function mobDef(zone, code) {
  if (zone === AR.ARENA_Z) { const d = AR.arenaDef(code); if (d && d.k && d.model !== d.k && MD.MOB_KEYS.includes(d.k)) d.model = d.k; return d; } // a boss with its own model (js/arenabeasts.js …) draws it
  const key = zone * 100 + code; if (defCache.has(key)) return defCache.get(key);
  const zi = ZONE_INFO[zone]; let d = null;
  if (zi) {
    if (code === BOSS) d = zi.boss ? { ...zi.boss, boss: true } : null;
    else if (miniIdx(code) >= 0) d = zi.minis && zi.minis[miniIdx(code)] ? { ...zi.minis[miniIdx(code)], mini: true } : null;
    else if (code >= AVATAR && code < AVATAR + 4) d = AVATARS[ELEM_ORDER[code - AVATAR]];
    else if (code === TOTEM) d = TOTEMS[(zi.boss && zi.boss.arena && zi.boss.arena.variant) || 'root'] || null;
    else if (code === HORROR) d = RIFT_HORROR || null;
    else if (code === TITAN) d = SPECIAL[zone] && SPECIAL[zone].boss ? { ...SPECIAL[zone].boss, titan: true } : null;
    else if (code >= SPEC0 && code < TITAN) d = (SPECIAL[zone] && SPECIAL[zone].mobs[code - SPEC0]) || null;
    else d = zi.mobs[code] || null;
  }
  defCache.set(key, d); return d;
}
const kindOf = (code) => (code >= AR.DECOY_CODE ? 'mob' : code >= AR.BOSS_CODE ? 'arena' : code === TITAN ? 'titan' : code === BOSS ? 'boss' : miniIdx(code) >= 0 ? 'mini' : code === TOTEM ? 'totem' : code === HORROR ? 'rift' : code >= AVATAR && code < AVATAR + 4 ? 'avatar' : 'mob');
const lairList = (z) => { const l = world.lairs && world.lairs[z]; return !l ? [] : Array.isArray(l) ? l.filter(Boolean) : [l]; };
// boss arena for a zone: the v3 world's arena, or the old altar as a plain "touch" arena
function arenaOf(z) {
  const a = world.arenas && world.arenas[z]; if (a) return a;
  const al = world.altars && world.altars[z]; if (!al) return null;
  return { x: al.x, y: al.y, z: al.z, r: 16, kind: 'touch', nodes: [{ x: al.x, y: al.y, z: al.z }], spawn: [al.x + 5, al.y + 1, al.z + 5], name: ZONE_INFO[z].boss.arena ? ZONE_INFO[z].boss.arena.name : 'Altar' };
}
let safeList = null;
function inSafe(x, z, pad = 0) {
  if (inCity(x, z) || inCity(x - pad, z) || inCity(x + pad, z) || inCity(x, z - pad) || inCity(x, z + pad)) return true;
  if (townAt(x, z, pad) >= 0) return true;
  if (world.seaSafe && world.seaSafe(x, z, pad)) return true; // the Sunken Sea's air domes and bells
  if (!safeList) {
    safeList = [[VILLAGE[0], VILLAGE[1], world.villageR || 58]];
    for (const w of world.waystones) if (w.id !== 'village') safeList.push([w.x, w.z, String(w.id || '').startsWith('post') ? 13 : 17]);
    for (let z = 0; z < ZONE_INFO.length; z++) { const a = arenaOf(z); if (a) safeList.push([a.x, a.z, (a.r || 16) + 2]); for (const l of lairList(z)) safeList.push([l.x, l.z, 9]); }
    for (const e in world.temples || {}) safeList.push([world.temples[e].x, world.temples[e].z, 13]);
    for (const r of world.rifts || []) if (r) safeList.push([r.x, r.z, 14]);
  }
  for (const s of safeList) if (Math.hypot(x - s[0], z - s[1]) < s[2] + pad) return true;
  return false;
}
const RANGED = new Set(['shot', 'spread', 'lob', 'beam']);
const bossy = (m) => m.kind === 'boss' || m.kind === 'rift' || m.kind === 'titan' || m.kind === 'arena';
function makeMob(zone, code, x, y, z, mine, id, owner, o = {}) {
  const def = mobDef(zone, code), kind = kindOf(code);
  const lvl = o.lvl || (kind === 'avatar' ? def.lvl : R.mobLevel(zone, kind, nightF > 0.6));
  const st = R.mobStats(lvl, def, kind === 'arena' ? 'boss' : kind);
  let elem = o.elem || def.elem; if (elem === 'random' || (def.cycle && !o.elem)) elem = ELEM_ORDER[Math.random() * 4 | 0];
  const model = mobModel({ ...def, elem, mini: kind === 'mini', boss: kind === 'boss' || kind === 'rift' || kind === 'titan' || kind === 'arena', champ: kind !== 'mob' && kind !== 'totem' }); scene.add(model);
  skyFx.prepare(model);
  const swim = !!(model.userData.swim || def.swim);
  const fly = swim ? '' : model.userData.fly || def.fly || (def.model === 'flyer' || def.model === 'wisp' ? 'fly' : '');
  if (swim) model.rotation.order = 'YXZ';
  const big = kind !== 'mob';
  const floorWalk = !swim && !fly && (!!def.floorWalk || zone === 3); // the Sunken Sea's walkers stroll its floor
  const m = {
    id, mine, owner, zone, code, kind, def, boss: kind === 'boss', big, name: def.name, lvl, elem, immune: def.immune || null, model,
    pos: new V3(x, y, z), vel: new V3(), tgt: new V3(x, y, z), home: new V3(x, y, z), yaw: rand(-3, 3), tyaw: 0,
    r: model.userData.r, h: model.userData.h, hw: Math.min(0.6, model.userData.r), fly, flyer: !!fly, swim, floorWalk, tgtY: null, blob: !!def.hop, still: !!def.still || kind === 'totem',
    atk: def.atk || (kind === 'totem' ? 'slam' : big ? (fly || RANGED.has(def.moves && def.moves[0]) ? 'shot' : 'bite') : 'bite'),
    sc: kind === 'boss' || kind === 'rift' || kind === 'titan' || kind === 'arena' ? 1.8 : kind === 'mini' || kind === 'avatar' ? 1.4 : kind === 'totem' ? 1.2 : 1,
    maxHp: Math.round(st.hp * (o.hpMul || 1)), dmg: st.dmg, xp: st.xp, coins: st.coins, spd: st.spd,
    t: rand(10), atkCd: rand(0.8, 2), altCd: rand(2, def.altCd || 6), moveCd: big ? 3 : 0, mvI: Math.random() * 4 | 0, lastMove: '',
    act: null, wind: 0, wanderT: 0, wdx: 0, wdz: 0, phase: 0, cycleT: 10, splitI: 0, born: time,
    flash: 0, anim: 0, onGround: false, aggro: big, bar: null, barKey: '',
    burnT: 0, burnD: 0, burnAcc: 0, chillT: 0, stunT: 0, exposeT: 0, auraB: null, auraC: null, auraS: null,
    shieldT: 0, burrow: 0, stealth: def.stealth ? 1 : 0, buffT: 0, child: !!o.child, ritual: o.ritual ?? -1, rift: !!o.rift, bound: (o.ritual ?? -1) >= 0 || !!o.rift || !!o.bound, lastHit: null, comboT: 0,
    state: { burrow: 0, stealth: 0, shield: false, charge: false, cast: 0 },
  };
  if (o.child) model.scale.multiplyScalar(0.7);
  m.hp = m.maxHp;
  { const sk = world.specialAt && world.specialAt(x, y + 0.5, z); m.roofed = sk === 'magma' || sk === 'abyss'; }
  mobs.push(m); mobById.set(id, m);
  skyFx.addBlob(model, Math.max(0.5, m.r * 0.8));
  return m;
}
function removeMob(m) {
  if (m.plate) dropPlate(m); if (pet && pet.target === m) pet.target = null;
  if (m.auraB) m.auraB.stop(); if (m.auraC) m.auraC.stop(); if (m.auraS) m.auraS.stop(); if (m.fuse) m.fuse.stop();
  if (skyFx && skyFx.removeBlob) skyFx.removeBlob(m.model);
  scene.remove(m.model); if (m.bar) { m.bar.material.map.dispose(); m.bar.material.dispose(); }
  const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1); mobById.delete(m.id);
}
function clearMobs() { for (const m of mobs.slice()) removeMob(m); hazards.length = 0; }
function drawBar(m) {
  if (m.boss || m.kind === 'rift') return;
  if (!m.bar) {
    const c = document.createElement('canvas'); c.width = 96; c.height = 14;
    m.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, fog: false }));
    m.bar.material.map.magFilter = THREE.NearestFilter;
    const s = m.model.scale.x || 1; m.bar.scale.set(1.9 / s, 0.28 / s, 1); m.bar.position.y = (m.h + 0.4) / s; m.bar.renderOrder = 4; m.model.add(m.bar);
  }
  const c = m.bar.material.map.image, g = c.getContext('2d');
  g.clearRect(0, 0, 96, 14);
  g.font = 'bold 11px sans-serif'; g.textBaseline = 'middle'; g.lineWidth = 3; g.strokeStyle = '#000'; g.strokeText(m.lvl, 1, 8); g.fillStyle = m.big ? '#ffd75e' : '#fff'; g.fillText(m.lvl, 1, 8);
  g.fillStyle = '#000'; g.fillRect(18, 2, 11, 11); g.fillStyle = elemCss(m.elem); g.fillRect(19, 3, 9, 9);
  g.fillStyle = m.big ? '#ffd75e' : '#000'; g.fillRect(31, 3, 64, 9); g.fillStyle = '#300'; g.fillRect(32, 4, 62, 7);
  g.fillStyle = m.shieldT > 0 || (m.anim & 128) ? '#b8d8ff' : m.chillT > 0 ? '#58b8e8' : '#e04040'; g.fillRect(32, 4, 62 * clamp(m.hp / m.maxHp, 0, 1), 7);
  m.bar.material.map.needsUpdate = true;
}
function players() {
  const l = [];
  if (!P.down && mode === 'play') l.push({ me: true, id: net.id, pos: P.pos, hide: gmHide }); // hide: game master invisible to monsters
  for (const o of others.values()) if (!o.down) l.push({ me: false, id: o.pid, pos: o.pos });
  return l;
}
// heroes standing near a point (me included when I am there)
// heroes near a spot (the game master watching does not count, so a boss does not grow because of them)
function partyNear(x, z, r) { let n = Math.hypot(P.pos.x - x, P.pos.z - z) < r ? 1 : 0; for (const o of others.values()) if (!o.gm && Math.hypot(o.pos.x - x, o.pos.z - z) < r) n++; return Math.max(1, n); }
const inParty = () => { for (const o of others.values()) if (isMate(o) && o.pos.distanceTo(P.pos) < 45) return true; return false; };
// party quests count only while at least two heroes are together
function partyTick(type, v) {
  if (!inParty() && type !== 'revives') return;
  for (const q of R.partyCount(P, type, v)) { toast(`Party quest ready: ${q.name} — claim it in the quest book`, '#9fe0ff'); stinger('quest'); }
  UI.badges();
}
// the lowest id among the heroes near a spot runs shared events there, so two clients never both spawn them
function leaderAt(x, z, r) {
  const me = net.id || ''; for (const o of others.values()) if (Math.hypot(o.pos.x - x, o.pos.z - z) < r && String(o.pid) < me) return false; return true;
}
const isWeak = (e, m) => !!(ELEMENTS[e] && ELEMENTS[e].beats === m.elem);
// applied by the client that owns the monster
// ml: a melee blow (1 basic, 2 power attack): small monsters stagger (FEEL.stag; once per FEEL.stagCd s, a power attack always)
function damageMob(m, d, kx, kz, e, skill, pid, brk, ml) {
  if (m.hp <= 0) return;
  if (brk && m.shieldT > 0) { m.shieldT = 0; fx.mobFx('shieldBreak', { pos: [m.pos.x, m.pos.y + m.h * 0.6, m.pos.z] }); }
  m.hp -= d; m.aggro = true; m.flash = 0.15; if (m.stealth) m.stealth = 0; if (skill) m.skillHit = true; MA.engaged(m, time);
  { const kl = Math.hypot(kx, kz); if (kl > 0.01) { m.hitDx = kx / kl; m.hitDz = kz / kl; m.flinch = 1; } } // the owner sees the flinch of every player's hit
  if (ml && !m.big && !m.still && (ml > 1 || time - (m.stagAt ?? -99) > FEEL.stagCd)) { m.stagAt = time; m.stagT = Math.max(m.stagT || 0, ml > 1 ? FEEL.stagPow : FEEL.stag); }
  // knockback by weight: light monsters pop back further, heavy ones barely; big and rooted ones only flinch
  const mass = m.big || m.still ? 0 : m.r >= 0.95 ? 0.65 : m.r <= 0.55 ? 1.2 : 1;
  let kb = 6 * mass;
  if (e && e !== m.elem) {
    if (e === 'fire') { m.burnT = 3.2; m.burnD = Math.max(m.burnD, d * 0.1); }
    else if (e === 'water') m.chillT = 3;
    else if (e === 'earth') { if (!m.still && Math.random() < (m.big ? 0.04 : skill ? 0.3 : 0.12)) m.stunT = m.big ? 0.4 : 0.9; }
    else if (e === 'wind') { m.exposeT = 3; kb *= 1.8; }
  }
  // element combo: two different heroes, two different elements, within 4 seconds
  const who = pid || net.id || 'me';
  if (skill) heroCombo(m, d, e, who);
  if (e && ELEMENTS[e]) {
    const l = m.lastHit;
    if (l && l.pid !== who && l.e !== e && time - l.t < 4 && time > m.comboT) {
      m.comboT = time + 2.5;
      const bonus = Math.round(Math.min(d * 1.5 + 4, m.maxHp * (m.big ? 0.04 : 0.25)) + d * 0.6);
      m.hp -= bonus;
      const ev = { t: 'combo', x: r2(m.pos.x), y: r2(m.pos.y + m.h * 0.6), z: r2(m.pos.z), a: ELEM_ORDER.indexOf(l.e), b: ELEM_ORDER.indexOf(e), p: [l.pid, who], d: bonus };
      net.send(ev); comboEvent(ev);
    }
    m.lastHit = { pid: who, e, t: time };
  }
  m.vel.x += kx * kb; m.vel.z += kz * kb; if (kb && !m.flyer && !m.swim) m.vel.y = Math.max(m.vel.y, mass > 1 ? 4 : mass < 1 ? 1.5 : 3);
  if (m.hp <= 0) killMob(m); else checkSplit(m);
}
// ---- hero combos (co-op): one hero's skill primes a monster, a FRIEND's skill sets it off (never your own priming).
// Worked out by the monster's owner in damageMob, which sees every player's skill hits, so every client agrees;
// 'hcp' (primed) and 'hc' (combo) messages show them to everyone near. docs/DESIGN.md "Hero combos".
const PRIME = { // which hero's skills prime a monster, with what, for how long (s)
  nerissa: ['soaked', 6], yuki: ['frosted', 5], rokh: ['marked', 8], ignis: ['burning', 5], leo: ['launched', 1.6], kael: ['launched', 1.6],
};
const PRIME_LOOK = { soaked: ['Soaked', '#7fd4ff'], frosted: ['Frosted', '#bfeaff'], marked: ['Marked', '#ffb03c'], burning: ['Burning', '#ff7a3c'], launched: ['Launched', '#c8e88a'] };
const HERO_COMBOS = [ // [key, name, primed status, does it go off for this hero / element, damage x, colour]
  ['steam', 'Steam Burst', 'soaked', (h, e) => e === 'fire', 1.5, '#e8f4ff'],
  ['freeze', 'Deep Freeze', 'soaked', (h) => h === 'yuki', 1.6, '#9fe0ff'],
  ['quake', 'Shatter Quake', 'frosted', (h) => h === 'leo' || h === 'kael', 2, '#c8e8ff'],
  ['wildfire', 'Wildfire', 'burning', (h) => h === 'luna', 1.4, '#ffb050'],
  ['spot', 'Spotlight', 'marked', (h) => h === 'zia', 1.5, '#e0c8ff'],
  ['sky', 'Sky Slam', 'launched', (h) => h === 'rokh' || h === 'luna', 1.6, '#fff0a0'],
];
const heroOf = (who) => (who === (net.id || 'me') ? P.hero : (others.get(who) || others.get(String(who)) || {}).hero || '');
function heroCombo(m, d, e, who) {
  const h = heroOf(who); if (!h) return;
  const co = m.co || (m.co = {});
  for (const [k, name, st, fits, mult, col] of HERO_COMBOS) {
    const p = co[st]; if (!p || p.t < time || p.by === who || !fits(h, e)) continue;
    delete co[st];
    const bonus = Math.round(Math.min(d * (mult - 1) + 4, m.maxHp * (m.big ? 0.05 : 0.35)));
    m.hp -= bonus;
    if (k === 'freeze' && !m.big && !m.still) m.stunT = Math.max(m.stunT || 0, 2.5);
    if (k === 'steam' || k === 'wildfire' || k === 'spot') { // the combo spreads to the owner's monsters near it
      const r = k === 'spot' ? 12 : k === 'wildfire' ? 5 : 3.5;
      for (const q of mobs) {
        if (q === m || !q.mine || q.hp <= 0 || q.kind === 'npc' || (k === 'spot' && !(q.co && q.co.marked && q.co.marked.t > time))) continue;
        if (Math.hypot(q.pos.x - m.pos.x, q.pos.z - m.pos.z) > r) continue;
        if (k === 'wildfire') (q.co || (q.co = {})).burning = { t: time + PRIME.ignis[1], by: p.by };
        later(0.15, () => { if (q.hp > 0) damageMob(q, Math.max(1, Math.round(d * 0.5)), 0, 0, e, 0, who); });
      }
    }
    const ev = { t: 'hc', k, x: r2(m.pos.x), y: r2(m.pos.y + m.h * 0.6), z: r2(m.pos.z), p: [p.by, who], d: bonus };
    net.send(ev); heroComboEvent(ev);
    return;
  }
  const pr = PRIME[h];
  if (pr && (!co[pr[0]] || co[pr[0]].by !== who || co[pr[0]].t - time < pr[1] * 0.5)) {
    const fresh = !co[pr[0]] || co[pr[0]].t < time;
    co[pr[0]] = { t: time + pr[1], by: who };
    if (fresh) { const ev = { t: 'hcp', s: pr[0], x: r2(m.pos.x), y: r2(m.pos.y + m.h + 0.6), z: r2(m.pos.z) }; net.send(ev); heroPrimeEvent(ev); }
  }
}
function heroPrimeEvent(d) {
  const L = PRIME_LOOK[d.s], pos = [num(d.x), num(d.y), num(d.z)]; if (!L || others.size === 0) return; // only worth saying with friends around
  if (Math.hypot(P.pos.x - pos[0], P.pos.z - pos[2]) < 40) floatText(_b.set(pos[0], pos[1], pos[2]), L[0], L[1], false);
}
function heroComboEvent(d) {
  const c = HERO_COMBOS.find((q) => q[0] === d.k); if (!c) return;
  if (window.AOD && AOD.hcLog) AOD.hcLog.push(d.k); // test hook (tools/combocheck.mjs)
  const pos = [num(d.x), num(d.y), num(d.z)], col = c[5], near = Math.hypot(P.pos.x - pos[0], P.pos.z - pos[2]) < 40;
  fx.skill('nova', { pos: [pos[0], pos[1] - 0.4, pos[2]], r: c[0] === 'spot' ? 3 : 4, elem: c[0] === 'steam' || c[0] === 'freeze' ? 'water' : c[0] === 'wildfire' ? 'fire' : c[0] === 'quake' ? 'earth' : 'wind', rank: 3 });
  if (c[0] === 'freeze' || c[0] === 'quake') fx.mobFx('freeze', { pos });
  if (!near) return;
  stinger('combo'); shake = Math.max(shake, 0.35);
  floatText(_b.set(pos[0], pos[1] + 1.6, pos[2]), `${c[1]}! +${num(d.d)}`, col, true, 'hit');
  const p = Array.isArray(d.p) ? d.p.map(String) : [], me = String(net.id || 'me');
  if (p.includes(me)) {
    partyTick('combos');
    const mate = others.get(p[0] === me ? p[1] : p[0]) || others.get(+(p[0] === me ? p[1] : p[0]));
    if (mate && mate.name) toast(`Hero combo with ${mate.name}: ${c[1]}!`, col, 'now');
    cev('fact', { key: 'hcombo' });
  }
}
function comboEvent(d) {
  const ea = ELEM_ORDER[d.a] || 'fire', eb = ELEM_ORDER[d.b] || 'water', pos = [num(d.x), num(d.y), num(d.z)];
  fx.party('combo', { pos, elemA: ea, elemB: eb }); stinger('combo');
  if (Math.hypot(P.pos.x - pos[0], P.pos.z - pos[2]) < 40) floatText(_b.set(pos[0], pos[1] + 1.2, pos[2]), `COMBO ${ELEMENTS[ea].icon}${ELEMENTS[eb].icon} ${num(d.d)}`, '#ffd75e', true);
  UI.tip('combo');
  if (Array.isArray(d.p) && d.p.includes(net.id)) partyTick('combos');
}
// splitting bosses: at each HP mark they shed a pair of smaller monsters
function checkSplit(m) {
  const at = m.def.splitAt; if (!at || m.splitI >= at.length || m.hp > m.maxHp * at[m.splitI]) return;
  m.splitI++; if (m.boss) cev('bossSplit', { zone: m.zone });
  fx.mobFx('split', { pos: [m.pos.x, m.pos.y + m.h * 0.5, m.pos.z], color: m.def.color });
  if (m.def.mini && !m.def.summon) { // a mirror copy of itself
    const c = makeMob(m.zone, m.code, m.pos.x + 2, m.pos.y, m.pos.z + 2, true, net.id + ':s' + (++mobSeq), null, { lvl: m.lvl, elem: m.elem, child: true, hpMul: 0.4 });
    c.aggro = true; c.ritual = m.ritual; c.bound = true;
  } else summonMinions(m, 3);
  bannerAll(m.name.split(',')[0] + ' splits apart!', ' ');
}
function killMob(m) {
  fx.burst(_b.set(m.pos.x, m.pos.y + m.h / 2, m.pos.z), m.def.color, m.big ? 40 : 14, m.big ? 8 : 5);
  if (m.practice) { removeMob(m); practiceKill(m); return; }
  const ev = { t: 'kill', id: m.id, z: m.zone, k: m.code, x: r2(m.pos.x), y: r2(m.pos.y), zz: r2(m.pos.z), xp: m.xp, c: m.coins, ch: m.child ? 1 : 0 };
  if (m.stage) ev.s = m.stage;
  if (m.def.death === 'explode') hazard({ s: 'c', x: m.pos.x, y: m.pos.y, z: m.pos.z, r: 2.8 * m.sc, w: 0.9, d: m.dmg * 1.4, e: m.elem, fs: 'fuse', ff: 'explode', c: m.def.accent || m.def.color });
  if (m.def.death === 'split' && !m.child) for (let i = 0; i < 2; i++) {
    const c = makeMob(m.zone, m.code, m.pos.x + (i ? 1 : -1), m.pos.y + 0.5, m.pos.z, true, net.id + ':s' + (++mobSeq), null, { lvl: Math.max(1, m.lvl - 2), elem: m.elem, child: true, hpMul: 0.4 });
    c.aggro = true;
  }
  net.send(ev); creditKill(ev, true); removeMob(m);
  if (m.kind === 'totem' && m.ritual >= 0) totemBroken(m);
  if (m.ritual >= 0 && m.kind === 'mob') waveCheck(m.ritual);
  if (m.rift) riftCheck();
}
const miniCd = {};
// a story guardian / mini boss beaten by ANY player near you also counts for your quest (siblings who are not in a party
// must not get stuck because someone else got there first, while the den waits minutes to refill)
function peerNeedsMini(z, i, l) {
  for (const o of others.values()) { const q = quest[o.q]; if (q && q.type === 'mini' && q.zone === z && (q.i ?? 0) === i && Math.hypot(o.pos.x - l.x, o.pos.z - l.z) < 60) return true; }
  return false;
}
function storyKillNearby(ev) {
  const s = quest[P.step], kind = kindOf(ev.k); if (!s) return false;
  const near = Math.hypot((+ev.x || 0) - P.pos.x, (+ev.zz || 0) - P.pos.z) < 60;
  if (!near) return false;
  if (kind === 'mini') return s.type === 'mini' && s.zone === ev.z && (s.i ?? 0) === miniIdx(ev.k);
  if (kind === 'boss') return s.type === 'boss' && s.zone === ev.z;
  return false;
}
// hit: this hero struck the monster. Party balance: ordinary monsters' XP is shared out among the friends nearby (each
// still gets a bit more than a fair share), so a party does not level 2-5x faster than a hero alone; minis and guardians
// give everyone full XP. The catch-up bonus for heroes behind the dimension only pays in full for monsters they hit.
function creditKill(ev, hit = false) {
  if (Math.hypot(ev.x - P.pos.x, ev.zz - P.pos.z) > 55) return;
  if (ev.z === AR.ARENA_Z) { arenaCredit(ev); return; }
  const def = mobDef(ev.z, ev.k); if (!def) return;
  sfx.kill(kindOf(ev.k) !== 'mob', ev.x, ev.zz);
  const kind = kindOf(ev.k), pos = new V3(ev.x, (ev.y || P.pos.y) + 1, ev.zz), short = def.name.split(',')[0];
  cev(kind === 'boss' ? 'bossDown' : kind === 'mini' ? 'miniDown' : 'kill', { kind, z: ev.z });
  if (kind !== 'mob' && kind !== 'totem' && Math.hypot(ev.x - P.pos.x, ev.zz - P.pos.z) < 40) FAIR.victory(); // a guardian falls: every hero near it strikes their victory pose
  let mates = 0; for (const o of others.values()) if (isMate(o) && o.pos.distanceTo(P.pos) < 45) mates++;
  const share = kind === 'mob' ? (1 + 0.15 * mates) / (1 + mates) : 1 + 0.1 * mates, cu = R.catchUpXp(P, ev.z);
  gainXp((+ev.xp || 0) * (ev.ch ? 0.4 : 1) * share * (nightF > 0.6 ? 1.25 : 1) * (hit ? cu : Math.min(cu, 1.2)));
  const coins = Math.round((+ev.c || 0) * (ev.ch ? 0.4 : 1) * (1 + ST.coin / 100));
  spillCoins(pos, coins); bookKill(ev.z, ev.k);
  if (P.pet && P.pet.out) petXp((+ev.xp || 0) * (ev.ch ? 0.4 : 1) * 0.6);
  P.counts.kills++;
  const drops = ev.ch ? [] : R.rollDrops(P, def, ev.z, kind);
  if (kind === 'mob' && huntOn() && !drops.length) drops.push({ id: P.coach.did.lootPick || !ITEMS[def.drop] ? 'potion_s' : def.drop, n: 1 }); // the first hunt: every monster drops something (the first one a thing to sell)
  if (kind === 'boss' && mates > 0 && P.step > questIdx((q) => q.type === 'boss' && q.zone === ev.z)) drops.push(...R.rollDrops(P, def, ev.z, 'mini')); // party rematch bonus
  for (const dr of drops) { const it = ITEMS[dr.id]; if (it) dropLoot(pos, it.stack === 1 ? 'gear' : 'item', { id: dr.id, n: dr.n, rarity: it.rarity || 0 }); }
  if (kind === 'mob' && P.pet && Math.random() < 0.04) dropLoot(pos, 'item', { id: 'pet_treat', n: 1 });
  if (P.pet && (kind === 'boss' || kind === 'mini' || kind === 'titan') && Math.random() < (kind === 'boss' ? 0.25 : kind === 'titan' ? 0.3 : 0.1)) { // Companion gear: Rare, Epic from the later lands and titans
    const pool = D.PET_GEAR_DROPS[kind === 'titan' || ev.z >= 5 && Math.random() < 0.4 ? 'epic' : 'rare'], id = pool[Math.random() * pool.length | 0];
    if (ITEMS[id]) dropLoot(pos, 'gear', { id, n: 1, rarity: ITEMS[id].rarity || 2 });
  }
  const ml = R.addMastery(P, P.elem);
  if (ml) { toast(`${ELEMENTS[P.elem].name} mastery ${ml}: +${Math.round(D.MASTERY_PER * 100)}% ${ELEMENTS[P.elem].name} damage`, elemCss(P.elem)); recalc(); }
  if (kind === 'mob' && R.bountyKill(P, ev.z, ev.k)) { toast('Bounty complete! Claim your reward at any bounty board.', '#ffd75e'); stinger('quest'); }
  if (kind === 'mob' && mates > 0) partyTick('kills');
  const s = quest[P.step];
  if (kind === 'boss') {
    P.bosses[ev.z] = (P.bosses[ev.z] || 0) + 1; bossCd[ev.z] = time + BOSS_REMATCH_CD; if (mates > 0) partyTick('bosses');
    sfx.level(); banner(short + ' is defeated!', ZONE_INFO[ev.z].shard ? 'The ' + ZONE_INFO[ev.z].shard + ' shines' : ev.z === 8 ? 'The Void King has fallen' : 'The dimension is safe again');
    fx.pillar(ev.x, ev.y || P.pos.y, ev.zz, 3, 0xffd75e, 30); victoryMusic(); resetRitual(ev.z);
    if (s && s.type === 'boss' && s.zone === ev.z) advance();
  } else if (kind === 'mini') {
    const i = miniIdx(ev.k), key = ev.z + '-' + i;
    P.minis[key] = (P.minis[key] || 0) + 1; P.counts.elites = (P.counts.elites || 0) + 1; miniCd[key] = time + 240;
    if (mates > 0) partyTick('minis');
    sfx.level(); banner(short + ' is slain!', 'A mini boss of ' + ZONE_INFO[ev.z].name); fx.pillar(ev.x, ev.y || P.pos.y, ev.zz, 2, 0xffd75e); victoryMusic();
    if (s && s.type === 'mini' && s.zone === ev.z && (s.i ?? 0) === i) advance();
  } else if (kind === 'titan') {
    const key = ev.z + '-t', sp = SPECIAL[ev.z] || {};
    P.minis[key] = (P.minis[key] || 0) + 1; titanCd[ev.z] = time + 180; if (mates > 0) partyTick('minis');
    if (sp.accessory && ITEMS[sp.accessory] && (P.minis[key] === 1 || Math.random() < 0.1)) dropLoot(pos, 'gear', { id: sp.accessory, n: 1, rarity: ITEMS[sp.accessory].rarity || 3 });
    sfx.level(); banner(short + ' is defeated!', 'A titan of ' + ZONE_INFO[ev.z].name); fx.pillar(ev.x, ev.y || P.pos.y, ev.zz, 3, 0xffd75e, 30); victoryMusic();
  } else if (kind === 'avatar') { victoryMusic(); trialPassed(ELEM_ORDER[ev.k - AVATAR]); }
  else if (kind === 'rift') riftReward(ev.z);
  else if (kind === 'mob' && s && s.type === 'kill' && s.zone === ev.z) { P.kc++; if (s.id === 'firstHunt' && huntOn() && !huntLessons()) P.kc = Math.min(P.kc, s.n - 1); if (P.kc >= s.n) advance(); }
  UI.badges();
}
function trialPassed(e) {
  const r = R.passTrial(P, e); if (r.repeat) return;
  recalc(); stinger('element'); sfx.level();
  if (r.elem) {
    banner(`${ELEMENTS[r.elem].icon} ${ELEMENTS[r.elem].name} learned!`, `Switch elements with ${isTouch ? 'the round element button' : 'Tab'}`, 'calm');
    fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.6, elemColor(r.elem), 24); UI.tip('elem');
  }
  if (r.awakened) {
    P.sp += 3;
    later(3.4, () => { banner('AWAKENED', 'All four elements answer your call', 'calm'); stinger('harmony'); for (const el of ELEM_ORDER) fx.ring(P.pos.x, P.pos.y, P.pos.z, 3 + ELEM_ORDER.indexOf(el) * 1.5, elemColor(el)); toast('Awakened: +10% health and power, stronger Ultimate, +3 SP', '#ffd75e'); });
  }
  const s = quest[P.step]; if (s && s.type === 'trial' && s.elem === e) advance();
  UI.badges(); saveGame();
}
function bannerAll(a, b) { banner(a, b); net.send({ t: 'boss', n: a, s: b }); }

// ---- attacks that land on heroes
// a direct hit (bite, charge, swoop, spin) is checked by the monster's owner and sent to the hero it hit
function mobAttackPlayer(m, t, dmg) {
  if (m.zone === AR.ARENA_Z) { const o = t.me ? null : findOther(t.id), mh = t.me ? P.maxHp : (o && o.mh) || 1e9; dmg = Math.min(dmg, mh * AR.HIT_CAP / (m.buffT > 0 ? 1.3 : 1)); }
  const st = m.def.hit && m.def.hit !== 'leech' ? m.def.hit : ''; MA.engaged(m, time);
  if (m.def.hit === 'leech' && m.hp > 0) { const h = Math.round(dmg * 0.5); m.hp = Math.min(m.maxHp, m.hp + h); floatText(_b.set(m.pos.x, m.pos.y + m.h + 0.3, m.pos.z), '+' + h, '#7dff8a'); }
  if (t.me) hurtPlayer(dmg * (m.buffT > 0 ? 1.3 : 1), m.pos, m.elem, st);
  else net.send({ t: 'hit', p: t.id, d: Math.round(dmg * (m.buffT > 0 ? 1.3 : 1)), x: r2(m.pos.x), z: r2(m.pos.z), e: ELEM_ORDER.indexOf(m.elem), st });
}
const HIT_STATUS = new Set(['web', 'freeze', 'poison', 'burn']);
function mobShoot(m, t, spread = 0, speed = 12, mul = 1, tx, tz) {
  const ax = tx ?? t.pos.x, az = tz ?? t.pos.z;
  const dx = ax - m.pos.x, dy = t.pos.y + 1 - (m.pos.y + m.h * 0.6), dz = az - m.pos.z, l = Math.hypot(dx, dy, dz) || 1;
  const c = Math.cos(spread), s = Math.sin(spread);
  const vx = (dx * c - dz * s) / l * speed, vz = (dx * s + dz * c) / l * speed, vy = dy / l * speed;
  const p = [r2(m.pos.x), r2(m.pos.y + m.h * 0.6), r2(m.pos.z), r2(vx), r2(vy), r2(vz)];
  const col = ELEMENTS[m.elem] ? elemColor(m.elem) : (m.def.accent || m.def.color);
  const hs = HIT_STATUS.has(m.def.hit) ? m.def.hit : '', dmg = m.dmg * mul * (m.buffT > 0 ? 1.3 : 1);
  spawnProj({ x: p[0], y: p[1], z: p[2], vx, vy, vz, c: col, dmg, enemy: true, life: 3, me: m.elem, st: m.big ? 'big' : 'bolt', hs, src: m });
  net.send({ t: 'proj', p, c: col, e: 1, d: Math.round(dmg), me: ELEM_ORDER.indexOf(m.elem), s: m.big ? 4 : 0, hs });
}

// ---- ground hazards: every client draws the warning and checks its own hero when it lands
// h: { s: 'c' circle | 'l' line | 'k' cone, x,y,z, r (radius / length), bx,bz (line end), dx,dz (cone dir), a (cone half angle),
//      lw (line width), w (seconds until it lands), d (damage), e (element), st (status), pl (pool seconds), pk (pool kind), c (colour),
//      fs / ff (effect at start / when it lands), q (quiet: no warning decal) }
const hazards = [];
const POOL_ST = { gel: 'web', poison: 'poison', spore: 'poison', burn: 'burn', lava: 'burn' };
const POOL_COL = { gel: 0x7fe08a, poison: 0x9be04a, spore: 0xb8a0ff, burn: 0xff7a2c, lava: 0xff5a1c };
function hazard(h, send = true) {
  h.w = clamp(num(h.w, 0.8), 0, 4); h.r = clamp(num(h.r, 2), 0.3, h.s === 'z' ? 40 : 30); h.d = clamp(num(h.d), 0, 1e5); if (typeof h.e === 'string') h.e = ELEM_ORDER.indexOf(h.e);
  hazardFx(h, true); hazards.push(h);
  if (h.w > 0.3 && Math.abs(h.y - P.pos.y) < 4 && Math.hypot(h.x - P.pos.x, h.z - P.pos.z) < 6 + (h.r || 0)) cev('telegraph');
  if (send) net.send({ t: 'hz', h: { sp: h.sp !== undefined ? r2(h.sp) : undefined, lf: h.lf !== undefined ? r2(h.lf) : undefined, s: h.s, x: r2(h.x), y: r2(h.y), z: r2(h.z), r: r2(h.r), bx: h.bx !== undefined ? r2(h.bx) : undefined, bz: h.bz !== undefined ? r2(h.bz) : undefined, dx: h.dx !== undefined ? r2(h.dx) : undefined, dz: h.dz !== undefined ? r2(h.dz) : undefined, a: h.a, lw: h.lw, w: r2(h.w), d: Math.round(h.d), e: h.e, st: h.st, pl: h.pl, pk: h.pk, c: h.c, fs: h.fs, ff: h.ff, q: h.q, sv: h.sv ? h.sv.map((v) => [r2(v[0]), r2(v[1]), r2(v[2])]) : undefined, ox: h.ox !== undefined ? r2(h.ox) : undefined, oy: h.oy !== undefined ? r2(h.oy) : undefined, oz: h.oz !== undefined ? r2(h.oz) : undefined } });
}
const HZ_FX = new Set(['slam', 'explode', 'fuse', 'lob', 'beam', 'breath', 'leap', 'pull', 'burrowOut', 'meteor', 'charge', 'swoop', 'wave', 'whirl', 'spikes', 'strike', 'meteorHit', 'nova']);
function hazardFromNet(o) {
  if (!o || typeof o !== 'object' || !['c', 'l', 'k', 'r', 'w', 'z'].includes(o.s)) return;
  const h = { s: o.s, x: num(o.x), y: num(o.y), z: num(o.z), r: num(o.r, 2), bx: num(o.bx, o.x), bz: num(o.bz, o.z), dx: num(o.dx), dz: num(o.dz, 1), a: clamp(num(o.a, 0.5), 0.1, 1.6), lw: clamp(num(o.lw, 1.5), 0.3, 6), w: num(o.w, 0.8), d: num(o.d), e: num(o.e, -1), st: typeof o.st === 'string' ? o.st : '', pl: clamp(num(o.pl), 0, 12), pk: typeof o.pk === 'string' ? o.pk : '', c: o.c === undefined ? undefined : num(o.c), fs: HZ_FX.has(o.fs) ? o.fs : '', ff: HZ_FX.has(o.ff) ? o.ff : '', q: !!o.q, ox: o.ox === undefined ? undefined : num(o.ox), oy: o.oy === undefined ? undefined : num(o.oy), oz: o.oz === undefined ? undefined : num(o.oz), sp: clamp(num(o.sp, 8), 0.5, 30), lf: clamp(num(o.lf, 3), 0.2, 10) };
  if (h.s === 'z') h.sv = Array.isArray(o.sv) ? o.sv.slice(0, 6).map((v) => [num(v && v[0]), num(v && v[1]), clamp(num(v && v[2], 3), 1, 6)]) : [];
  if (h.s === 'w') { const l = Math.hypot(h.dx, h.dz) || 1; h.dx /= l; h.dz /= l; }
  if (Math.hypot(h.x - P.pos.x, h.z - P.pos.z) > 90) return;
  hazard(h, false);
}
function hazardFx(h, start) {
  const pos = [h.x, h.y, h.z], c = h.c, org = h.ox !== undefined ? [h.ox, h.oy, h.oz] : pos;
  if (start) {
    if (!h.q) {
      if (h.s === 'l') fx.telegraph('line', { a: pos, b: [h.bx, h.y, h.bz], w: h.lw || 1.5, dur: h.w, color: c });
      else if (h.s === 'k') fx.telegraph('cone', { pos, dir: [h.dx, 0, h.dz], len: h.r, angle: h.a * 2, dur: h.w, color: c });
      else if (h.s === 'r') fx.mobFx('ringWarn', { pos, r: h.r, dur: h.w, color: c });
      else if (h.s === 'z') { fx.telegraph('circle', { x: h.x, y: h.y, z: h.z, r: h.r, dur: h.w, color: c }); for (const v of h.sv || []) { fx.telegraph('circle', { x: v[0], y: h.y + 0.25, z: v[1], r: v[2], dur: h.w, color: 0x7dff8a }); fx.safeSpot(v[0], h.y, v[1], v[2], h.w); } }
      else if (h.s === 'w') fx.telegraph('line', { a: pos, b: [h.x + h.dx * h.sp * h.lf, h.y, h.z + h.dz * h.sp * h.lf], w: h.r * 2, dur: h.w, color: c });
      else if (h.w > 0.05) fx.telegraph('circle', { x: h.x, y: h.y, z: h.z, r: h.r, dur: h.w, color: c });
    }
    if (h.fs === 'lob' || h.fs === 'meteor') fx.mobFx('lob', { a: org, b: pos, dur: h.w, r: h.r, color: c });
    else if (h.fs === 'fuse') h.fuse = fx.mobFx('explodeFuse', { pos, dur: h.w, color: c });
    else if (h.fs === 'breath') fx.mobFx('breath', { pos, dir: [h.dx, 0, h.dz], len: h.r, angle: h.a * 2, dur: h.w + 0.8, elem: ELEM_ORDER[h.e] || 'none', color: c });
    else if (h.fs === 'leap') fx.mobFx('leap', { a: org, b: pos, dur: h.w, r: h.r, color: c });
    return;
  }
  if (h.ff === 'slam' || h.ff === 'leap' || h.ff === 'burrowOut' || h.ff === 'meteor' || h.ff === 'lob') { if (h.ff === 'slam' || h.ff === 'burrowOut') fx.mobFx(h.ff, { pos, r: h.r, color: c }); if (h.ff === 'meteor') sfx.impact(ELEM_ORDER[h.e], h.x, h.z); else if (h.ff !== 'lob') sfx.slam(h.x, h.z); if (Math.hypot(P.pos.x - h.x, P.pos.z - h.z) < 26) shake = Math.max(shake, h.r > 4 ? 0.5 : 0.25); }
  else if (h.ff === 'explode') { fx.mobFx('explode', { pos, r: h.r, color: c }); sfx.boom(sfxAt(h.x, h.z)); }
  else if (h.ff === 'beam') fx.mobFx('beam', { a: pos, b: [h.bx, h.y + 0.8, h.bz], dur: 0.35, w: h.lw || 1.5, color: c });
  else if (h.ff === 'pull') fx.mobFx('pull', { a: pos, b: [h.bx, h.y + 1, h.bz], color: c });
  else if (SIG_FF.has(h.ff)) sigHazardFx(h, pos, c);
  if (h.pl > 0) fx.mobFx('pool', { pos, r: h.r, dur: h.pl, color: POOL_COL[h.pk] || c });
}
// signature-ability payoffs (drawn on every client when the hazard lands)
const SIG_FF = new Set(['wave', 'whirl', 'spikes', 'strike', 'meteorHit', 'nova']);
let sigBoomT = 0;
function sigHazardFx(h, pos, c) {
  const elem = ELEM_ORDER[h.e] || 'none', near = Math.hypot(P.pos.x - h.x, P.pos.z - h.z), loud = near < 40 && time - sigBoomT > 0.12;
  if (h.ff === 'wave') { fx.mobFx('shockwave', { pos, r: h.r, sp: h.sp, color: c, elem }); if (loud) { sigBoomT = time; sigSound('boom', 1, h.x, h.z); } bossShake(0.3, h.x, h.z); }
  else if (h.ff === 'whirl') { fx.mobFx('whirl', { pos, dir: [h.dx, 0, h.dz], sp: h.sp, dur: h.lf, r: h.r, color: c, elem }); if (loud) { sigBoomT = time; sfx.whirl(h.lf * 0.6, h.x, h.z); } }
  else if (h.ff === 'spikes') { fx.mobFx('spikes', { a: pos, b: [h.bx, h.y, h.bz], color: c, elem }); if (loud) { sigBoomT = time; sfx.slam(h.x, h.z); } bossShake(0.2, h.x, h.z); }
  else if (h.ff === 'strike') { fx.mobFx('strike', { pos, r: h.r, color: c }); if (loud) { sigBoomT = time; sfx.strike(h.x, h.z); } bossShake(0.25, h.x, h.z); }
  else if (h.ff === 'meteorHit') { fx.mobFx('meteorHit', { pos, r: h.r, color: c, elem }); if (loud) { sigBoomT = time; sfx.impact(elem, h.x, h.z); } bossShake(0.3, h.x, h.z); }
  else if (h.ff === 'nova') { fx.mobFx('nova', { pos, r: h.r, color: c, elem }); sigSound('boom', 1, h.x, h.z); bossShake(0.8, h.x, h.z); bossFlash(c, 0.16, h.x, h.z); }
}
// travelling hazards: a shockwave ring ('r', hits a hero standing on the ground where the front passes: jump it) and a
// whirlwind ('w', moves along dx,dz at sp for lf seconds and hurts every half second while you stand in it)
function moveHazard(h, dt) {
  h.life -= dt;
  if (h.s === 'r') {
    h.cur += h.sp * dt;
    if (!h.hitMe && h.d > 0 && !P.down && P.onGround && Math.abs(P.pos.y - h.y) < 1.8) { const d = Math.hypot(P.pos.x - h.x, P.pos.z - h.z); if (Math.abs(d - h.cur) < (h.lw || 1.3) / 2 + 0.35) { h.hitMe = true; hurtPlayer(h.d, { x: h.x, z: h.z }, ELEM_ORDER[h.e] || 'none', h.st); } }
  } else {
    h.x += h.dx * h.sp * dt; h.z += h.dz * h.sp * dt; h.tick -= dt;
    if (h.tick <= 0 && h.d > 0 && !P.down && Math.abs(P.pos.y - h.y) < 3 && Math.hypot(P.pos.x - h.x, P.pos.z - h.z) < h.r) { h.tick = 0.5; hurtPlayer(h.d, { x: h.x, z: h.z }, ELEM_ORDER[h.e] || 'none', h.st); }
  }
  return h.life <= 0;
}
function inHazard(h, p) {
  if (Math.abs(p.y - h.y) > (h.s === 'l' ? 3 : 2.6)) return false;
  const dx = p.x - h.x, dz = p.z - h.z;
  if (h.s === 'c') return dx * dx + dz * dz < h.r * h.r;
  if (h.s === 'z') { if (dx * dx + dz * dz > h.r * h.r) return false; for (const v of h.sv || []) if (Math.hypot(p.x - v[0], p.z - v[1]) < v[2]) return false; return true; } // everywhere but the safe circles
  if (h.s === 'l') {
    const lx = h.bx - h.x, lz = h.bz - h.z, L2 = lx * lx + lz * lz || 1, u = clamp((dx * lx + dz * lz) / L2, 0, 1);
    return Math.hypot(dx - lx * u, dz - lz * u) < (h.lw || 1.5) / 2 + 0.35;
  }
  const d = Math.hypot(dx, dz); if (d > h.r || d < 0.01) return d <= 0.01;
  return (dx * h.dx + dz * h.dz) / d > Math.cos(h.a);
}
function updateHazards(dt) {
  for (let i = hazards.length - 1; i >= 0; i--) {
    const h = hazards[i];
    if (!h.fired) {
      h.w -= dt; if (h.w > 0) continue;
      h.fired = true; if (h.fuse) h.fuse.stop(); hazardFx(h, false);
      if (h.s === 'r' || h.s === 'w') { h.life = h.s === 'r' ? h.r / Math.max(0.5, h.sp) : h.lf; h.cur = 0; h.tick = 0; continue; }
      if (h.d > 0 && !P.down && inHazard(h, P.pos)) hurtPlayer(h.d, h.st === 'pull' ? { x: h.ox ?? h.x, z: h.oz ?? h.z } : { x: h.x, z: h.z }, ELEM_ORDER[h.e] || 'none', h.st);
      if (!(h.pl > 0)) { hazards.splice(i, 1); continue; }
      h.life = h.pl; h.tick = 0.3;
    }
    if (h.s === 'r' || h.s === 'w') { if (moveHazard(h, dt)) hazards.splice(i, 1); continue; }
    h.life -= dt; h.tick -= dt;
    if (h.tick <= 0) { h.tick = 0.6; if (!P.down && inHazard(h, P.pos) && !((h.pk === 'poison' || h.pk === 'spore') && gear('poison'))) { applyStatus(POOL_ST[h.pk] || 'web', h.d * 0.4); if (h.pk !== 'gel') dotPlayer(Math.max(1, h.d * 0.08), POOL_COL[h.pk] ? '#' + POOL_COL[h.pk].toString(16).padStart(6, '0') : '#9be04a'); } }
    if (h.life <= 0) hazards.splice(i, 1);
  }
}
// ---- hero statuses from monsters: slow, rooted, burn, poison
function applyStatus(st, d = 0) {
  const b = P.deb; if (!st || !b) return;
  const res = 1 - Math.min(0.6, (ST.statusRes || 0));
  if ((st === 'poison' && gear('poison')) || (st === 'freeze' && gear('warm'))) return; // Leafweave / Starseer mask filter poison, the Frostfang Helm keeps you warm
  if (st === 'web' || st === 'slow') { b.slow = Math.max(b.slow, 2.6 * res); fx.aura(P.model, 'slow', 0xe8e8e8, 2.6 * res); UI.tip('slow'); }
  else if (st === 'freeze') { b.slow = Math.max(b.slow, 2.2 * res); b.root = Math.max(b.root, 0.8 * res); fx.mobFx('freeze', { pos: P.pos }); UI.tip('slow'); }
  else if (st === 'root') { b.root = Math.max(b.root, 1.1 * res); fx.aura(P.model, 'root', 0x8fd14f, 1.1 * res); }
  else if (st === 'poison') { b.poison = Math.max(b.poison, 5 * res); b.poisonD = Math.max(b.poisonD || 0, Math.max(1, d * 0.07)); fx.mobFx('poison', { pos: P.pos }); UI.tip('poison'); }
  else if (st === 'burn') { b.burn = Math.max(b.burn, 3 * res); b.burnD = Math.max(b.burnD || 0, Math.max(1, d * 0.1)); }
}
function dotPlayer(d, col) {
  if (mode !== 'play' || P.down || P.safeT > 0 || modal === 'dialog' || modal === 'menu' || modal === 'ui') return;
  d = Math.max(1, Math.round(d)); P.hp -= d; floatText(_a.set(P.pos.x + rand(-0.3, 0.3), P.pos.y + 2, P.pos.z), '-' + d, col);
  if (P.hp <= 0) downPlayer();
}
function updateDebuffs(dt) {
  const b = P.deb; if (!b) return;
  b.slow = Math.max(0, b.slow - dt); b.root = Math.max(0, b.root - dt); b.burn = Math.max(0, b.burn - dt); b.poison = Math.max(0, b.poison - dt);
  b.acc = (b.acc || 0) + dt;
  if (b.acc >= 0.5) { b.acc = 0; if (b.burn > 0) dotPlayer(b.burnD, '#ff9a4c'); if (b.poison > 0) dotPlayer(b.poisonD, '#9be04a'); }
  if (b.burn <= 0) b.burnD = 0; if (b.poison <= 0) b.poisonD = 0;
}

// ---- monster abilities
function moveRange(k, m) {
  const r = m.r;
  switch (k) {
    case 'bite': return [0, r + 1.35];
    case 'charge': return [3.5, 15];
    case 'leap': return [3, 13];
    case 'slam': return [0, r + 2.6 * m.sc];
    case 'spin': return [0, r + 2.2];
    case 'swoop': return [2, 13];
    case 'shot': return [0, 18];
    case 'spread': return [0, 16];
    case 'lob': return [3, 20];
    case 'beam': return [2, 17];
    case 'breath': return [0, 4 + 4 * m.sc];
    case 'pull': return [4, 15];
    case 'blink': return [5, 26];
    case 'tailwhip': return [0, m.r + 5 * Math.min(m.sc, 1.8)];
    case 'dive': return [3, 22];
    case 'decoy': return [0, 20];
    case 'grid': case 'safezone': return [0, 24];
    default: return [0, 26];
  }
}
const ATK_CD = { bite: 1.1, charge: 4, leap: 4, slam: 4.5, spin: 5, swoop: 3.2, shot: 2.4, spread: 3.2, lob: 3.4, beam: 4.2, breath: 4.5 };
// distance a monster tries to keep from its target
function prefDist(m) {
  if (m.still) return 0;
  const a = m.atk;
  if (a === 'shot' || a === 'spread') return m.big ? 7 : 9;
  if (a === 'lob') return 11; if (a === 'beam') return 10; if (a === 'swoop') return 7;
  return 0;
}
function lead(t, s = 0.35) { const o = t.me ? P.vel : null; return o ? [t.pos.x + o.x * s, t.pos.z + o.z * s] : [t.pos.x, t.pos.z]; }
function groundAt(x, y, z) { return world.groundBelow(x, Math.min(WH - 2, y + 3), z); }
function summonMinions(m, n) {
  let minions = 0; for (const o of mobs) if (!o.big && o.mine && o.pos.distanceTo(m.pos) < 30) minions++;
  const cap = 4 + 2 * (partyNear(m.pos.x, m.pos.z, 50) - 1); if (minions >= cap) return false;
  const codes = m.def.summon || [0, 1];
  for (let i = 0; i < Math.min(n, cap - minions); i++) {
    const code = codes[i % codes.length], d = mobDef(m.zone, code); if (!d) continue;
    let a = rand(Math.PI * 2), x = m.pos.x + Math.sin(a) * 4, z = m.pos.z + Math.cos(a) * 4;
    if (!d.swim && !d.sky && !d.fly && !m.roofed) for (let k = 0; k < 8; k++) { // walkers appear on dry ground, never in the sea
      const C = colInfo(x, z, m.pos.y + 3); if (C.y > 0 && !C.wall && !(C.fl === B.WATER && C.dep >= 2) && !(C.fl === B.LAVA && !d.lavaproof)) break;
      if (k === 7) { x = m.pos.x; z = m.pos.z; break; } a += Math.PI / 4; x = m.pos.x + Math.sin(a) * 4; z = m.pos.z + Math.cos(a) * 4;
    }
    const y = d.swim || d.sky ? m.pos.y + 1 : m.roofed ? world.groundBelow(x, m.pos.y + 1, z) + (d.fly ? 2 : 0) : groundAt(x, m.pos.y + 3, z) + (d.fly ? 2 : 0);
    const mm = makeMob(m.zone, code, x, y, z, true, net.id + ':' + (++mobSeq), null, m.pw ? { bound: true, lvl: m.lvl, hpMul: 1 + m.pw / 5 } : { bound: true, rift: m.rift });
    if (m.pw) mm.dmg *= m.pw / 2;
    mm.aggro = true; mm.rift = m.rift; fx.mobFx('summon', { pos: mm.pos, color: m.def.accent });
  }
  return true;
}
function startAct(m, k, t) {
  const c = m.def.accent, sc = m.sc, e = m.elem, dmg = m.dmg * (m.buffT > 0 ? 1.3 : 1);
  let dx = t.pos.x - m.pos.x, dz = t.pos.z - m.pos.z; const dist = Math.hypot(dx, dz) || 1; dx /= dist; dz /= dist;
  const gy = groundAt(m.pos.x, m.pos.y, m.pos.z);
  if (k !== 'tailwhip') m.tyaw = Math.atan2(dx, dz); m.lastMove = k;
  const A = m.act = { k, t: 0, dur: 0.5, tg: t, dx, dz, hit: false };
  switch (k) {
    case 'bite': A.dur = 0.42; m.wind = 0.42; break;
    case 'charge': {
      const len = Math.min(16, dist + 4) * (m.big ? 1.1 : 1); A.wu = m.big ? 0.75 : 0.6; A.dur = A.wu + len / 15; A.len = len;
      hazard({ s: 'l', x: m.pos.x, y: gy, z: m.pos.z, bx: m.pos.x + dx * len, bz: m.pos.z + dz * len, lw: 1.4 * Math.sqrt(sc) + m.r, w: A.wu, d: 0, c });
      break;
    }
    case 'leap': {
      let [lx, lz] = lead(t, 0.25), ly = groundAt(lx, t.pos.y + 1, lz);
      const dl = dryLanding(m, m.pos.x, m.pos.z, lx, lz, t.pos.y); if (dl) [lx, ly, lz] = dl; else { lx = m.pos.x; lz = m.pos.z; ly = groundAt(lx, m.pos.y, lz); } // never into deep water / lava
      A.dur = m.big ? 1.1 : 0.9; A.tx = lx; A.tz = lz; A.sx = m.pos.x; A.sz = m.pos.z; A.sy = m.pos.y; A.ty = ly;
      hazard({ s: 'c', x: lx, y: ly, z: lz, r: 2.2 * sc, w: A.dur, d: dmg * 1.3, e, st: m.def.pool ? '' : (HIT_STATUS.has(m.def.hit) ? m.def.hit : ''), q: true, fs: 'leap', ff: 'leap', ox: m.pos.x, oy: m.pos.y + 1, oz: m.pos.z, pl: m.def.pool ? 5 : 0, pk: m.def.pool || '', c });
      break;
    }
    case 'slam': A.dur = m.big ? 1.0 : 0.8; hazard({ s: 'c', x: m.pos.x, y: gy, z: m.pos.z, r: m.r + 2.6 * sc, w: A.dur, d: dmg * 1.5, e, ff: 'slam', c, st: m.def.hit === 'freeze' ? 'freeze' : '' }); break;
    case 'spin': A.dur = 1.5; A.tick = 0.3; fx.aura(m.model, 'spin', c || 0xffffff, 1.5); break;
    case 'swoop': {
      const [lx, lz] = lead(t, 0.2); A.wu = 0.45; A.dur = A.wu + 1.0; A.tx = lx; A.tz = lz; A.ty = Math.max(t.pos.y + 0.8, fluidTop(lx, t.pos.y + 0.8, lz) + 0.8); // skims the surface, never dives in
      hazard({ s: 'c', x: lx, y: groundAt(lx, t.pos.y + 1, lz), z: lz, r: 1.6 * sc, w: A.wu + 0.3, d: 0, c });
      break;
    }
    case 'shot': A.dur = 0.35; m.wind = 0.35; break;
    case 'spread': A.dur = 0.5; m.wind = 0.5; break;
    case 'lob': {
      const n = m.kind === 'boss' ? 3 : m.big ? 2 : 1; A.dur = 0.5;
      for (let i = 0; i < n; i++) {
        const [lx, lz] = lead(t, 0.6), ox = i ? rand(-3.5, 3.5) : 0, oz = i ? rand(-3.5, 3.5) : 0;
        hazard({ s: 'c', x: lx + ox, y: groundAt(lx + ox, t.pos.y + 1, lz + oz), z: lz + oz, r: 2.1 * Math.sqrt(sc), w: 1.1 + i * 0.25, d: dmg * 1.2, e, st: HIT_STATUS.has(m.def.hit) ? m.def.hit : '', fs: 'lob', ff: 'lob', ox: m.pos.x, oy: m.pos.y + m.h, oz: m.pos.z, pl: m.def.pool ? 5 : 0, pk: m.def.pool || '', c });
      }
      break;
    }
    case 'rockfall': case 'meteor': {
      const fire = k === 'meteor'; A.dur = 1.0; m.state.cast = 1;
      for (let i = 0; i < 6; i++) {
        const x = t.pos.x + rand(-7, 7), z = t.pos.z + rand(-7, 7);
        hazard({ s: 'c', x, y: groundAt(x, t.pos.y + 2, z), z, r: 2.4, w: 1.1 + i * 0.22, d: dmg * 1.1, e: fire ? 'fire' : e, st: fire ? 'burn' : '', fs: 'meteor', ff: 'meteor', ox: x + rand(-3, 3), oy: t.pos.y + 16, oz: z + rand(-3, 3), c: fire ? 0xff6a2c : 0xa08060 });
      }
      bannerAll(m.name.split(',')[0] + (fire ? ' calls down fire!' : ' shakes the ceiling!'), 'Watch the ground!');
      break;
    }
    case 'beam': {
      const len = m.big ? 20 : 15; A.wu = m.big ? 1.0 : 0.9; A.dur = A.wu + 0.4;
      hazard({ s: 'l', x: m.pos.x, y: m.pos.y + 0.2, z: m.pos.z, bx: m.pos.x + dx * len, bz: m.pos.z + dz * len, lw: m.big ? 2.4 : 1.5, w: A.wu, d: dmg * 1.4, e, st: HIT_STATUS.has(m.def.hit) ? m.def.hit : '', ff: 'beam', c });
      m.state.cast = 1; break;
    }
    case 'breath': {
      const len = 4 + 4 * sc; A.dur = 1.6;
      for (let i = 0; i < 3; i++) hazard({ s: 'k', x: m.pos.x, y: m.pos.y, z: m.pos.z, r: len, dx, dz, a: 0.48, w: 0.6 + i * 0.35, d: dmg * 0.6, e, st: i === 0 ? (m.def.hit === 'poison' || m.elem === 'earth' ? 'poison' : m.elem === 'water' ? 'freeze' : m.elem === 'fire' ? 'burn' : '') : '', fs: i === 0 ? 'breath' : '', q: i > 0, c });
      break;
    }
    case 'pull': {
      A.dur = 0.9; const len = Math.min(16, dist + 1);
      hazard({ s: 'l', x: m.pos.x, y: m.pos.y + 0.2, z: m.pos.z, bx: m.pos.x + dx * len, bz: m.pos.z + dz * len, lw: 1.3, w: 0.7, d: dmg * 0.5, e, st: 'pull', ff: 'pull', ox: m.pos.x, oy: m.pos.y, oz: m.pos.z, c: c || 0x9a6aff });
      break;
    }
    case 'burrow': {
      A.dur = 2.4; A.wu = 1.5; m.burrow = 1; fx.mobFx('burrowIn', { pos: m.pos, color: m.def.color });
      break;
    }
    case 'blink': {
      const a = Math.atan2(-dx, -dz) + rand(-1, 1), d = rand(3, 5), x = t.pos.x + Math.sin(a) * d, z = t.pos.z + Math.cos(a) * d, y = groundAt(x, t.pos.y + 2, z);
      if (y > 0 && !world.solid(Math.floor(x), Math.floor(y + 0.5), Math.floor(z)) && (m.swim || !colBad(m, colInfo(x, z, y), y, 40))) {
        fx.mobFx('blink', { a: [m.pos.x, m.pos.y + 1, m.pos.z], b: [x, y + 1 + (m.flyer ? 2 : 0), z], color: c });
        net.send({ t: 'mfx', k: 'blink', a: arr3(m.pos), b: [r2(x), r2(y + 1), r2(z)], c });
        m.pos.set(x, y + (m.flyer ? 2 : 0), z); m.vel.set(0, 0, 0); m.atkCd = Math.min(m.atkCd, 0.4);
      }
      A.dur = 0.3; break;
    }
    case 'howl': {
      A.dur = 0.8; m.state.cast = 1; fx.mobFx('howl', { pos: m.pos, r: 12, color: c }); net.send({ t: 'mfx', k: 'howl', a: arr3(m.pos), r: 12, c });
      for (const o of mobs) if (o.mine && o.pos.distanceTo(m.pos) < 12) { o.buffT = 7; o.aggro = true; }
      break;
    }
    case 'heal': {
      A.dur = 0.8; m.state.cast = 1; fx.mobFx('heal', { pos: m.pos, color: 0x7dff8a }); net.send({ t: 'mfx', k: 'heal', a: arr3(m.pos) });
      for (const o of mobs) if (o.mine && o.pos.distanceTo(m.pos) < 12 && o.hp > 0) { const hh = Math.round(o.maxHp * (o === m ? 0.08 : 0.25)); o.hp = Math.min(o.maxHp, o.hp + hh); floatText(_b.set(o.pos.x, o.pos.y + o.h + 0.3, o.pos.z), '+' + hh, '#7dff8a'); }
      break;
    }
    case 'shield': A.dur = 0.6; m.shieldT = 7; m.state.cast = 1; UI.tip('shield'); break;
    case 'tailwhip': { // a cone behind it: no hiding at its back
      const by = -Math.sin(m.yaw), bz = -Math.cos(m.yaw); A.dur = 0.9; m.wind = 0.7;
      hazard({ s: 'k', x: m.pos.x, y: gy, z: m.pos.z, r: m.r + 5 * Math.min(sc, 1.8), dx: by, dz: bz, a: 1.22, w: 0.7, d: dmg * 1.2, e, ff: 'slam', c });
      break;
    }
    case 'dive': { // climbs out of reach, then crashes down on the spot it marked
      A.wu = 1.6; A.lock = 0.9; A.dur = A.wu + A.lock + 0.5; A.sx = m.pos.x; A.sy = m.pos.y; A.sz = m.pos.z; A.top = Math.max(m.pos.y, gy) + 12;
      bossCall(m, 'Sky Dive!', c || 0xffe066); m.state.charge = true; break;
    }
    case 'decoy': A.dur = 0.5; spawnDecoys(m, t); break;
    case 'grid': A.dur = 1.6; m.state.cast = 1; bossCall(m, 'Laser Grid', c || 0xff5a5a); gridHz(m, t, (o) => hazard({ e: ELEM_ORDER.indexOf(e), c, ...o }), 1.2, dmg); break;
    case 'safezone': A.dur = 2.4; m.state.cast = 1; bossCall(m, 'Find a safe spot!', c || 0x7dff8a, true); safeHz(m, t, (o) => hazard({ e: ELEM_ORDER.indexOf(e), c, ...o }), 2.5, dmg, 0); break;
    case 'summon': A.dur = 0.9; m.state.cast = 1; if (!summonMinions(m, m.kind === 'boss' || m.kind === 'titan' ? 3 : 2)) { m.act = null; startAct(m, m.atk, t); return; } break;
    default: A.dur = 0.3;
  }
}
function updateAct(m, dt) {
  const A = m.act, t = A.tg; A.t += dt;
  const alive = t && (t.me ? !P.down : others.has(t.id) && !others.get(t.id).down);
  let moving = false;
  switch (A.k) {
    case 'bite':
      m.vel.x *= 0.7; m.vel.z *= 0.7;
      if (!A.hit && A.t >= A.dur) { A.hit = true; if (alive && t.pos.distanceTo(m.pos) < (m.r + 1.35) * 1.35) mobAttackPlayer(m, t, m.dmg); }
      break;
    case 'charge':
      if (A.t < A.wu) { m.vel.x = m.vel.z = 0; m.state.charge = true; }
      else { moving = true; m.vel.x = A.dx * 15; m.vel.z = A.dz * 15; if (!A.hit) for (const p of players()) if (p.pos.distanceTo(m.pos) < m.r + 1.3) { A.hit = true; mobAttackPlayer(m, p, m.dmg * 1.3); } }
      break;
    case 'leap': {
      const f = clamp(A.t / A.dur, 0, 1);
      m.pos.x = A.sx + (A.tx - A.sx) * f; m.pos.z = A.sz + (A.tz - A.sz) * f; m.pos.y = A.sy + (A.ty - A.sy) * f + Math.sin(f * Math.PI) * (3 + m.sc * 1.5);
      m.vel.set(0, 0, 0); m.air = true;
      if (f >= 1) { m.air = false; m.pos.y = A.ty; }
      break;
    }
    case 'spin':
      moving = true; A.tick -= dt; m.yaw += dt * 18; m.tyaw = m.yaw;
      if (alive) { const dx = t.pos.x - m.pos.x, dz = t.pos.z - m.pos.z, l = Math.hypot(dx, dz) || 1; m.vel.x = dx / l * m.spd * 0.7; m.vel.z = dz / l * m.spd * 0.7; }
      if (A.tick <= 0) { A.tick = 0.35; for (const p of players()) if (p.pos.distanceTo(m.pos) < m.r + 2.2) mobAttackPlayer(m, p, m.dmg * 0.45); }
      break;
    case 'swoop':
      if (A.t < A.wu) { m.vel.set(0, 2, 0); m.state.charge = true; }
      else {
        moving = true; const dx = A.tx - m.pos.x, dy = A.ty - m.pos.y, dz = A.tz - m.pos.z, l = Math.hypot(dx, dy, dz) || 1;
        if (l > 0.8) m.vel.set(dx / l * 16, dy / l * 16, dz / l * 16); else m.vel.multiplyScalar(0.8);
        if (!A.hit) for (const p of players()) if (p.pos.distanceTo(_b.set(m.pos.x, m.pos.y - 0.8, m.pos.z)) < m.r + 1.4) { A.hit = true; mobAttackPlayer(m, p, m.dmg * 1.1); }
        if (A.hit || l < 0.8) A.t = Math.max(A.t, A.dur - 0.25);
      }
      break;
    case 'shot': case 'spread':
      m.vel.x *= 0.8; m.vel.z *= 0.8;
      if (!A.hit && A.t >= A.dur * 0.8 && alive) {
        A.hit = true;
        if (A.k === 'shot') mobShoot(m, t, 0, m.big ? 14 : 12, m.big ? 0.9 : 1);
        else if (m.def.ring) { for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; mobShoot(m, t, 0, 10, 0.6, m.pos.x + Math.sin(a) * 5, m.pos.z + Math.cos(a) * 5); } }
        else { const n = bossy(m) ? 3 : m.big ? 2 : 1; for (let i = -n; i <= n; i++) mobShoot(m, t, i * 0.2, 13, 0.6); }
      }
      break;
    case 'burrow':
      m.burrow = A.t < A.wu ? 1 : 0.5;
      if (A.t < A.wu) { moving = true; if (alive) { const dx = t.pos.x - m.pos.x, dz = t.pos.z - m.pos.z, l = Math.hypot(dx, dz) || 1; const sp = l > 1.5 ? 8 : 0; m.vel.x = dx / l * sp; m.vel.z = dz / l * sp; } }
      else if (!A.hit) {
        A.hit = true; m.vel.set(0, 0, 0);
        hazard({ s: 'c', x: m.pos.x, y: groundAt(m.pos.x, m.pos.y + 1, m.pos.z), z: m.pos.z, r: 2.2 * Math.sqrt(m.sc), w: 0.7, d: m.dmg * 1.3, e: m.elem, ff: 'burrowOut', c: m.def.accent, st: HIT_STATUS.has(m.def.hit) ? m.def.hit : '' });
      }
      if (A.t >= A.dur - 0.05) m.burrow = 0;
      break;
    case 'sig': moving = updateSig(m, A, dt); break;
    case 'dive': {
      m.vel.set(0, 0, 0); m.air = true;
      if (A.t < A.wu) { // up and over the hero
        const f = A.t / A.wu, tx = alive ? t.pos.x : m.pos.x, tz = alive ? t.pos.z : m.pos.z;
        m.pos.y = A.sy + (A.top - A.sy) * Math.min(1, f * 1.6); m.pos.x += (tx - m.pos.x) * Math.min(1, dt * 2.2); m.pos.z += (tz - m.pos.z) * Math.min(1, dt * 2.2);
      } else if (!A.hit) { // mark the spot
        A.hit = true; const gx = alive ? t.pos.x : m.pos.x, gz = alive ? t.pos.z : m.pos.z, gy2 = groundAt(gx, (alive ? t.pos.y : m.pos.y) + 1, gz);
        A.tx = gx; A.tz = gz; A.ty = gy2 + (m.flyer ? 0.5 : 0); A.hx = m.pos.x; A.hz = m.pos.z; A.hy = m.pos.y;
        const r = 3.5 * Math.sqrt(m.sc), e = ELEM_ORDER.indexOf(m.elem), c = m.def.accent;
        hazard({ s: 'c', x: gx, y: gy2, z: gz, r, w: A.lock, d: m.dmg * 1.6, e, ff: 'slam', c });
        hazard({ s: 'r', x: gx, y: gy2, z: gz, r: 11 + m.sc, sp: 9, lw: 1.3, w: A.lock + 0.1, d: m.dmg * 0.6, e, ff: 'wave', q: true, c });
      } else { // the crash
        const f = clamp((A.t - A.wu) / A.lock, 0, 1), k = f * f;
        m.pos.set(A.hx + (A.tx - A.hx) * f, A.hy + (A.ty - A.hy) * k, A.hz + (A.tz - A.hz) * f);
        if (f >= 1 && m.air) { m.air = false; m.state.charge = false; bossShake(0.7, m.pos.x, m.pos.z); }
      }
      break;
    }
    default: m.vel.x *= 0.8; m.vel.z *= 0.8;
  }
  if (A.t >= A.dur) { if (A.k === 'dive') m.air = false; afterMove(m, A); m.act = null; m.state.charge = false; m.state.cast = 0; m.burrow = 0; m.wind = 0; m.atkCd = Math.max(m.atkCd, m.big ? 0.8 : 0.6); }
  return moving;
}
function pickMove(m, td) {
  const mv = m.def.moves; if (!mv || !mv.length) return null;
  for (let tries = 0; tries < mv.length; tries++) {
    const k = bossy(m) ? mv[Math.random() * mv.length | 0] : mv[m.mvI++ % mv.length];
    if (k === m.lastMove && mv.length > 2 && m.kind === 'boss') continue;
    if ((k === 'slam' || k === 'leap' || k === 'burrow') && (m.flyer || m.swim)) continue;
    if (k === 'shield' && m.shieldT > 0) continue;
    if (k === 'tailwhip' && !behind(m)) continue;
    if (k === 'decoy' && mobs.some((o) => o.def.decoy && o.mine)) continue;
    if (k === 'dive' && m.swim) continue;
    const [a, b] = moveRange(k, m); if (td >= a && td <= b + (m.big ? 4 : 0)) return k;
  }
  return null;
}
// ---- boss signature abilities (docs/BOSSES.md)
// Every guardian, mini boss, temple avatar, titan and the Rift Horror carries a kit of named abilities on top of its
// data.js `moves`. Each one: a wind-up (cast pose, rune circle, rising sound, name callout) while its ground telegraphs
// fill, then the payoff (shockwaves, spikes, meteors, whirlwinds, beams, novas) through networked hazards, so every
// client draws the warning and checks its own hero. Phases at 66% / 33% HP transform the model and unlock more.
// primitives: quake (slam + rings to jump over), leapquake, star (radial spike lines), rain (meteors / rocks / ice /
// bolts / lobbed goo), whirl (travelling whirlwinds), sweep (rotating beam), nova, vortex (pull in + blast), walk (a line
// of cannon shots walking toward the hero), barrage (rings of shots), field (lingering pools), summon, rush (chained charges / burrows)
const KITS = {
  kingslime: { ph: ['Wobbling Wrath', 'Royal Tantrum'], ab: [
    { n: 'Royal Belly Flop', k: 'leapquake', rings: 2 }, { n: 'Gloop Rain', k: 'rain', n2: 9, look: 'lob', pk: 'gel', st: 'web' },
    { n: 'Jelly Quake', k: 'quake', rings: 3 }, { n: 'Sticky Floor', k: 'field', pk: 'gel', ph: 1 }] },
  treant: { ph: ['Thornbark Awakens', 'Wildwood Fury'], ab: [
    { n: 'Root Eruption', k: 'star', lines: 6, volleys: 2, col: 0x8a6a3a, el: 'earth' }, { n: 'Thornquake', k: 'quake', rings: 2 },
    { n: 'Call of the Grove', k: 'summon' }, { n: 'Spore Bloom', k: 'field', pk: 'spore', ph: 1 }, { n: 'Falling Timber', k: 'rain', look: 'rock', ph: 2 }] },
  scorpionking: { ph: ['Molten Carapace', 'Sunscorch Frenzy'], ab: [
    { n: 'Sand Twisters', k: 'whirl', n2: 3, col: 0xe8c890 }, { n: 'Venom Volley', k: 'rain', n2: 8, look: 'lob', pk: 'poison', st: 'poison', col: 0x9be04a },
    { n: 'Tail Sweep', k: 'sweep', arc: 2.4 }, { n: 'Dune Ambush', k: 'rush', q: ['burrow', 'burrow'], ph: 1 }] },
  captain: { ph: ['Storm on the Deck', 'Drowned Fury'], ab: [
    { n: 'Broadside', k: 'walk' }, { n: 'Maelstrom', k: 'vortex' }, { n: 'Waterspouts', k: 'whirl', n2: 2, el: 'water' },
    { n: 'Anchor Drop', k: 'leapquake', rings: 2, ph: 1 }] },
  colossus: { ph: ['Cracked Core', 'Molten Heart'], ab: [
    { n: 'Earthshatter', k: 'quake', rings: 3 }, { n: 'Avalanche', k: 'rain', n2: 12, look: 'rock' },
    { n: 'Titan Leap', k: 'leapquake', rings: 2 }, { n: 'Fault Lines', k: 'star', lines: 4, volleys: 3, ph: 1 }] },
  wyrm: { ph: ['Deep Hunger', 'The Cavern Wakes'], ab: [
    { n: 'Stalactite Fall', k: 'rain', n2: 10, look: 'rock' }, { n: 'Tunnel Ambush', k: 'rush', q: ['burrow', 'burrow', 'burrow'] },
    { n: 'Choking Spores', k: 'field', pk: 'poison' }, { n: 'Tremor', k: 'quake', rings: 2, ph: 1 }] },
  yetiking: { ph: ['Frostbitten Rage', 'Eternal Winter'], ab: [
    { n: 'Glacier Spikes', k: 'star', lines: 8, volleys: 1, col: 0xbfeaff, el: 'water' }, { n: 'Blizzard', k: 'whirl', n2: 3, st: 'web', col: 0xe8f8ff, el: 'water' },
    { n: 'Avalanche Slam', k: 'leapquake', rings: 2 }, { n: 'Hailstorm', k: 'rain', n2: 10, look: 'ice', st: 'freeze', ph: 1 }] },
  seraph: { ph: ['Refraction', 'Shattered Halo'], ab: [
    { n: 'Prism Sweep', k: 'sweep', arc: 3 }, { n: 'Shard Nova', k: 'barrage', waves: 3 }, { n: 'Lightfall', k: 'rain', n2: 9, look: 'bolt', col: 0x9ff4ff },
    { n: 'Crystal Burst', k: 'nova', ph: 1 }] },
  drake: { ph: ['Molten Wings', 'Heart of the Volcano'], ab: [
    { n: 'Meteor Storm', k: 'rain', n2: 12, look: 'meteor', st: 'burn' }, { n: 'Inferno Dive', k: 'leapquake', rings: 2 },
    { n: 'Flame Lines', k: 'star', lines: 5, volleys: 2, col: 0xff7a2c, el: 'fire' }, { n: 'Firestorm', k: 'whirl', n2: 3, col: 0xff7a2c, el: 'fire', st: 'burn', ph: 1 }] },
  voidking: { ph: ['The Crown Cracks', 'Void Ascendant'], ab: [
    { n: 'Void Collapse', k: 'vortex' }, { n: 'Elemental Cataclysm', k: 'rain', n2: 12, look: 'elem' }, { n: 'Dark Star', k: 'barrage', waves: 3 },
    { n: 'Shatter Realm', k: 'star', lines: 7, volleys: 2, ph: 1 }, { n: 'Oblivion Nova', k: 'nova', r: 9, ph: 2 }] },
  rifthorror: { ph: ['The Tear Widens', 'Storm Unbound'], ab: [
    { n: 'Rift Tear', k: 'vortex' }, { n: 'Storm Lances', k: 'rain', n2: 9, look: 'bolt' }, { n: 'Rift Barrage', k: 'barrage', waves: 2 }] },
  // titans of the survival-potion areas
  leviathan: { ph: ['Crushing Depths', 'Trench Fury'], ab: [
    { n: 'Abyssal Maw', k: 'vortex' }, { n: 'Bubble Barrage', k: 'barrage', waves: 3 }, { n: 'Trench Beam', k: 'sweep', arc: 2.6 }, { n: 'Pressure Burst', k: 'nova', ph: 1 }] },
  thunderroc: { ph: ['Gathering Storm', 'Crown of Thunder'], ab: [
    { n: 'Thunderstorm', k: 'rain', n2: 12, look: 'bolt', col: 0xffe066 }, { n: 'Cyclone Wings', k: 'whirl', n2: 3 }, { n: 'Static Nova', k: 'nova', col: 0xffe066 },
    { n: 'Gale Feathers', k: 'barrage', waves: 2, ph: 1 }] },
  moltencolossus: { ph: ['Magma Rising', 'Core Meltdown'], ab: [
    { n: 'Eruption', k: 'rain', n2: 12, look: 'meteor', st: 'burn' }, { n: 'Magma Rings', k: 'quake', rings: 3, el: 'fire' }, { n: 'Molten Beam', k: 'sweep', arc: 2.4 },
    { n: 'Lava Lake', k: 'field', pk: 'lava', ph: 1 }] },
};
// mini bosses (their species are shared with ordinary monsters, so the kits only apply to the giant version)
const MINI_KITS = {
  boar: [{ n: 'Stampede', k: 'rush', q: ['charge', 'charge', 'charge'] }, { n: 'Hog Wallop', k: 'quake', rings: 2 }, { n: 'Mud Wallow', k: 'field', pk: 'gel' }],
  wasp: [{ n: 'Stinger Storm', k: 'barrage', waves: 2 }, { n: 'Swarm Call', k: 'summon' }, { n: 'Honey Bombs', k: 'rain', n2: 6, look: 'lob', pk: 'gel' }],
  wolf: [{ n: 'Feral Pounce', k: 'leapquake', rings: 1 }, { n: 'Pack Hunt', k: 'summon' }, { n: 'Thorn Howl', k: 'quake', rings: 2 }],
  spider: [{ n: 'Silk Lines', k: 'star', lines: 6, volleys: 1, col: 0xf0f0f0, st: 'web' }, { n: 'Brood Call', k: 'summon' }, { n: 'Web Rain', k: 'rain', n2: 7, look: 'lob', pk: 'gel', st: 'web' }],
  scorpion: [{ n: 'Sting Rush', k: 'rush', q: ['charge', 'charge'] }, { n: 'Venom Rain', k: 'rain', n2: 7, look: 'lob', pk: 'poison', st: 'poison' }, { n: 'Tail Sweep', k: 'sweep', arc: 2.2 }],
  mummy: [{ n: 'Sand Curse', k: 'whirl', n2: 2, col: 0xe8c890 }, { n: 'Tomb Guard', k: 'summon' }, { n: 'Sun Ray', k: 'sweep', arc: 2.2, col: 0xffd75e }],
  tentacle: [{ n: 'Tentacle Lash', k: 'star', lines: 5, volleys: 2 }, { n: 'Whirlpool', k: 'vortex' }, { n: 'Ink Rain', k: 'rain', n2: 7, look: 'lob', pk: 'poison', col: 0x3a2a5a }],
  sailor: [{ n: 'Cannon Walk', k: 'walk' }, { n: 'Keelhaul', k: 'vortex' }, { n: 'Deck Swab', k: 'whirl', n2: 2, el: 'water' }],
  harpy: [{ n: 'Gale Feathers', k: 'barrage', waves: 2 }, { n: 'Tempest', k: 'whirl', n2: 2 }, { n: 'Thunder Call', k: 'rain', n2: 7, look: 'bolt', col: 0xfff6a0 }],
  golem: [{ n: 'Boulder Roll', k: 'rush', q: ['charge', 'charge'] }, { n: 'Rockslide', k: 'rain', n2: 8, look: 'rock' }, { n: 'Quake Stomp', k: 'quake', rings: 2 }],
  shroom: [{ n: 'Spore Field', k: 'field', pk: 'spore' }, { n: 'Puffball Rain', k: 'rain', n2: 7, look: 'lob', pk: 'spore', st: 'poison' }, { n: 'Mycelium Lines', k: 'star', lines: 6, volleys: 1, col: 0xb8a0ff }],
  mole: [{ n: 'Tunnel Rush', k: 'rush', q: ['burrow', 'burrow'] }, { n: 'Rock Toss', k: 'rain', n2: 6, look: 'rock' }, { n: 'Cave-in', k: 'quake', rings: 2 }],
  sabrecat: [{ n: 'Frost Pounce', k: 'leapquake', rings: 1 }, { n: 'Whiteout Squall', k: 'whirl', n2: 2, st: 'web', el: 'water' }, { n: 'Ice Claws', k: 'star', lines: 4, volleys: 2, col: 0xbfeaff, el: 'water' }],
  snowmage: [{ n: 'Icicle Rain', k: 'rain', n2: 9, look: 'ice', st: 'freeze' }, { n: 'Frost Lines', k: 'star', lines: 6, volleys: 1, col: 0xbfeaff, el: 'water' }, { n: 'Blizzard', k: 'whirl', n2: 3, st: 'web', el: 'water' }],
  glassspider: [{ n: 'Glass Web', k: 'star', lines: 6, volleys: 1, col: 0xffb0f0, st: 'web' }, { n: 'Shard Rain', k: 'rain', n2: 8, look: 'bolt', col: 0xff70e0 }, { n: 'Prism Ray', k: 'sweep', arc: 2.2 }],
  mirrorknight: [{ n: 'Mirror Dash', k: 'rush', q: ['blink', 'charge', 'blink', 'charge'] }, { n: 'Blade Nova', k: 'nova', r: 5.5 }, { n: 'Refracted Lines', k: 'star', lines: 4, volleys: 2 }],
  hound: [{ n: 'Inferno Rush', k: 'rush', q: ['charge', 'charge', 'charge'] }, { n: 'Firestorm', k: 'whirl', n2: 2, el: 'fire', st: 'burn' }, { n: 'Lava Trail', k: 'field', pk: 'lava' }],
  forgetitan: [{ n: 'Forge Slam', k: 'quake', rings: 3 }, { n: 'Slag Rain', k: 'rain', n2: 8, look: 'meteor', pk: 'lava', st: 'burn' }, { n: 'Molten Floor', k: 'field', pk: 'lava' }],
  shadowhero: [{ n: 'Shadow Dash', k: 'rush', q: ['blink', 'charge', 'charge'] }, { n: 'Dark Volley', k: 'barrage', waves: 2 }, { n: 'Void Lines', k: 'star', lines: 6, volleys: 2 }],
  gazer: [{ n: 'Dread Sweep', k: 'sweep', arc: 2.8 }, { n: 'Gaze of the Void', k: 'vortex' }, { n: 'Eye Rain', k: 'rain', n2: 8, look: 'bolt', col: 0xff4060 }],
};
const AVATAR_KITS = {
  earth: [{ n: 'Tremor Rings', k: 'quake', rings: 3 }, { n: 'Stone Spikes', k: 'star', lines: 6, volleys: 2 }, { n: 'Boulder Rain', k: 'rain', n2: 9, look: 'rock' }],
  fire: [{ n: 'Flame Ring', k: 'nova' }, { n: 'Fire Lines', k: 'star', lines: 5, volleys: 2 }, { n: 'Meteor Rain', k: 'rain', n2: 9, look: 'meteor', st: 'burn' }],
  water: [{ n: 'Tidal Rings', k: 'quake', rings: 3 }, { n: 'Waterspouts', k: 'whirl', n2: 3 }, { n: 'Frost Rain', k: 'rain', n2: 9, look: 'ice', st: 'freeze' }],
  wind: [{ n: 'Cyclones', k: 'whirl', n2: 3 }, { n: 'Gale Blades', k: 'barrage', waves: 2 }, { n: 'Thunderclap', k: 'rain', n2: 8, look: 'bolt', col: 0xfff6a0 }],
};
const GENERIC_KIT = { ph: ['Second Wind', 'Last Stand'], ab: [{ n: 'Shockwave', k: 'quake', rings: 2 }, { n: 'Barrage', k: 'barrage', waves: 2 }, { n: 'Rain of Ruin', k: 'rain', n2: 8 }] };
const champ = (m) => m.big && m.kind !== 'totem';
function kitOf(m) {
  if (m.kit !== undefined) return m.kit;
  if (m.def.kit && m.def.kit.ab) return (m.kit = m.def.kit); // arena bosses bring their own
  const key = m.def.model; let k = null;
  if (m.kind === 'mini') k = MINI_KITS[key] ? { ph: ['Riled Up', 'Cornered Fury'], ab: MINI_KITS[key] } : null;
  else if (m.kind === 'avatar') k = { ph: ['Elemental Surge', 'Elemental Fury'], ab: AVATAR_KITS[m.def.elem] || AVATAR_KITS.earth };
  else if (champ(m)) k = KITS[key] || null;
  return (m.kit = k || (champ(m) ? GENERIC_KIT : null));
}
const bossPhase = (m) => (!champ(m) || m.maxHp <= 0 ? 0 : m.hp < m.maxHp * 0.33 ? 2 : m.hp < m.maxHp * 0.66 ? 1 : 0);
const reduceMotion = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
// screen shake scaled by distance; gentler on Low graphics and with the system "reduce motion" setting
function bossShake(v, x, z) {
  const d = x === undefined ? 0 : Math.hypot(P.pos.x - x, P.pos.z - z); if (d > 48) return;
  let k = v * (1 - d / 64); if (reduceMotion) k *= 0.3; else if (skyFx && skyFx.quality === 0) k *= 0.65;
  shake = Math.max(shake, Math.min(0.85, k));
}
function bossFlash(c, s, x, z) { if (Math.hypot(P.pos.x - x, P.pos.z - z) < 40) fx.flash(c, (reduceMotion ? 0.4 : 1) * s, 0.45); }
// sounds: a rising whine while it charges, a rumble when it lands, a roar for a phase change
function sigSound(kind, dur = 1, x, z) {
  if (x !== undefined && Math.hypot(P.pos.x - x, P.pos.z - z) > 45) return;
  if (kind === 'wind') sfx.warn(dur, x, z);
  else if (kind === 'boom') sfx.slam(x, z);
  else if (kind === 'roar') sfx.roar(x, z);
}
// boss name + ability name banner under the boss bar (built here so index.html stays untouched)
let callEl = null, callTm = 0;
function callout(name, ab, col, big) {
  if (!callEl) {
    const st = document.createElement('style');
    st.textContent = '#bossCall{position:absolute;left:50%;top:calc(68px + var(--st,0px));transform:translateX(-50%) scale(.9);z-index:6;pointer-events:none;text-align:center;white-space:nowrap;opacity:0;transition:opacity .25s,transform .25s;font-weight:900;text-shadow:0 2px 0 #000,0 0 10px rgba(0,0,0,.9)}'
      + '#bossCall.on{opacity:1;transform:translateX(-50%) scale(1)}#bossCall b{display:block;font-size:clamp(14px,4vh,24px);line-height:1.1;letter-spacing:.04em}#bossCall i{display:block;font-style:normal;font-size:clamp(9px,2.4vh,13px);line-height:1.1;color:#fff;opacity:.9}'
      + '#bossCall.big b{font-size:clamp(17px,5vh,30px)}body.touch #bossCall{top:calc(80px + var(--st,0px))}';
    document.head.append(st); callEl = document.createElement('div'); callEl.id = 'bossCall'; ($('hud') || document.body).append(callEl);
  }
  callEl.innerHTML = ''; const b = document.createElement('b'), i = document.createElement('i');
  b.textContent = ab; i.textContent = name; b.style.color = '#' + (col >>> 0).toString(16).padStart(6, '0').slice(-6);
  callEl.append(b, i); callEl.classList.toggle('big', !!big); callEl.classList.add('on');
  // sit just under the boss bar (its hint line grows it), and under the stage banner while that shows; a tip card steps aside meanwhile
  let top = 0; const bb = $('bossbar'), bn = $('banner');
  if (bb && !bb.classList.contains('hidden')) top = bb.getBoundingClientRect().bottom + 4;
  if (bn && +getComputedStyle(bn).opacity > 0.1) { const r = bn.getBoundingClientRect(); if (r.height) top = Math.max(top, r.bottom + 2); }
  callEl.style.top = top ? Math.round(top) + 'px' : ''; document.body.classList.add('bcall');
  clearTimeout(callTm); callTm = setTimeout(() => { callEl.classList.remove('on'); document.body.classList.remove('bcall'); }, big ? 3200 : 2200);
}
function bossCall(m, ab, col, big) {
  if (Math.hypot(P.pos.x - m.pos.x, P.pos.z - m.pos.z) < 70) callout(m.name.split(',')[0], ab, col, big);
  net.send({ t: 'bca', n: m.name.split(',')[0], a: ab, c: col, b: big ? 1 : 0, x: r2(m.pos.x), z: r2(m.pos.z) });
}
// visual-only boss effects shared with the party: windup {pos,r,dur,h,color}, phase {pos,r,h,color,elem}
function bossFx(k, o, send = true) {
  if (k === 'windup' || k === 'phase' || k === 'vortex') fx.mobFx(k, o);
  if (send) net.send({ t: 'bfx', k, p: arr3(_b.set(o.pos[0], o.pos[1], o.pos[2])), r: r2(o.r || 3), d: r2(o.dur || 1), h: r2(o.h || 2), c: o.color, e: ELEM_ORDER.indexOf(o.elem) });
}
function bossFxNet(d) {
  if (!['windup', 'phase', 'vortex'].includes(d.k) || !Array.isArray(d.p)) return;
  const pos = [num(d.p[0]), num(d.p[1]), num(d.p[2])]; if (Math.hypot(pos[0] - P.pos.x, pos[2] - P.pos.z) > 90) return;
  bossFx(d.k, { pos, r: clamp(num(d.r, 3), 0.5, 20), dur: clamp(num(d.d, 1), 0.1, 4), h: clamp(num(d.h, 2), 0.5, 16), color: d.c === undefined ? undefined : num(d.c), elem: ELEM_ORDER[d.e] || 'none' }, false);
  if (d.k === 'phase') { sigSound('roar', 1, pos[0], pos[2]); bossShake(0.7, pos[0], pos[2]); }
}
function sigColor(m, ab) { return ab.col ?? (ab.look === 'elem' || ab.el ? elemColor(ab.el || m.elem) : ELEMENTS[m.elem] && m.elem !== 'none' ? elemColor(m.elem) : m.def.accent || 0xff5030); }
const sigElem = (m, ab) => ab.el || (ELEMENTS[m.elem] ? m.elem : 'none');
function pickSig(m, td) {
  const K = kitOf(m); if (!K) return null;
  const L = K.ab, ph = m.phase || 0;
  for (let i = 0; i < L.length; i++) {
    const ab = L[(m.sigI = ((m.sigI ?? (Math.random() * L.length | 0)) + 1) % L.length)];
    if ((ab.ph || 0) > ph) continue;
    if ((ab.k === 'leapquake' || ab.k === 'rush') && (m.still || m.flyer || m.swim)) continue;
    if (ab.k === 'leapquake' && (td < 3 || td > 18)) continue;
    if (ab.k === 'rush' && td > 18) continue;
    if (ab.k === 'summon' && !summonRoom(m)) continue;
    if (td > 26) continue;
    return ab;
  }
  return null;
}
function summonRoom(m) { let n = 0; for (const o of mobs) if (!o.big && o.mine && o.pos.distanceTo(m.pos) < 30) n++; return n < 4 + 2 * (partyNear(m.pos.x, m.pos.z, 50) - 1); }
function startSig(m, ab, t) {
  const c = sigColor(m, ab), e = sigElem(m, ab), ei = ELEM_ORDER.indexOf(e), sc = m.sc, dmg = m.dmg * (m.buffT > 0 ? 1.3 : 1), ph = m.phase || 0;
  let dx = t.pos.x - m.pos.x, dz = t.pos.z - m.pos.z; const dist = Math.hypot(dx, dz) || 1; dx /= dist; dz /= dist;
  const gy = m.flyer || m.swim ? groundAt(m.pos.x, m.pos.y, m.pos.z) : groundAt(m.pos.x, m.pos.y + 1, m.pos.z), ty = groundAt(t.pos.x, t.pos.y + 1, t.pos.z);
  const wu = ab.k === 'rush' ? 0.7 : ab.k === 'nova' ? 1.6 : ab.k === 'vortex' ? 1.1 : 1.15;
  m.tyaw = Math.atan2(dx, dz); m.lastMove = 'sig'; m.vel.x = m.vel.z = 0;
  const A = m.act = { k: 'sig', ab, t: 0, wu, dur: wu + 0.6, tg: t, dx, dz, hit: false, shots: 0 };
  m.state.cast = 1;
  bossCall(m, ab.n, c);
  bossFx('windup', { pos: [m.pos.x, gy, m.pos.z], r: m.r + 1.6 + sc * 0.4, dur: wu, h: m.h * 0.6, color: c });
  sigSound('wind', wu, m.pos.x, m.pos.z);
  const H = (o) => hazard({ e: ei, c, ...o });
  switch (ab.k) {
    case 'quake': case 'leapquake': {
      let cx = m.pos.x, cz = m.pos.z, cy = gy, land = wu;
      if (ab.k === 'leapquake') {
        let [lx, lz] = lead(t, 0.3), ly = groundAt(lx, t.pos.y + 1, lz);
        const dl = m.flyer || m.swim ? null : dryLanding(m, m.pos.x, m.pos.z, lx, lz, t.pos.y); if (dl) [lx, ly, lz] = dl; else if (!m.flyer && !m.swim) { lx = m.pos.x; lz = m.pos.z; ly = gy; } // lands on solid ground
        A.air = true; A.lt = m.big ? 1.0 : 0.85; A.sx = m.pos.x; A.sz = m.pos.z; A.sy = m.pos.y; A.tx = lx; A.tz = lz; A.ty = ly;
        cx = lx; cz = lz; cy = A.ty; land = wu + A.lt; A.dur = land + 0.5;
        H({ s: 'c', x: cx, y: cy, z: cz, r: 2.6 * Math.sqrt(sc) + 0.6, w: land, d: dmg * 1.4, ff: 'slam', fs: 'leap', q: true, ox: m.pos.x, oy: m.pos.y + 1, oz: m.pos.z });
      } else H({ s: 'c', x: cx, y: cy, z: cz, r: m.r + 2.4 * sc * 0.8, w: wu, d: dmg * 1.3, ff: 'slam' });
      const n = (ab.rings || 2) + (ph >= 2 ? 1 : 0), R = 11 + sc * 1.2 + ph;
      for (let i = 0; i < n; i++) H({ s: 'r', x: cx, y: cy, z: cz, r: R, sp: 8.5 + ph, lw: 1.3, w: land + 0.1 + i * 0.5, d: dmg * 0.7, ff: 'wave', q: i > 0 });
      A.dur = Math.max(A.dur, land + 0.4); break;
    }
    case 'star': {
      const lines = Math.min(8, (ab.lines || 6) + (ph >= 2 ? 2 : 0)), vol = Math.min(lines > 5 ? 2 : 3, ab.volleys || 1), len = 15 + sc, a0 = Math.atan2(dx, dz);
      for (let v = 0; v < vol; v++) for (let i = 0; i < lines; i++) {
        const a = a0 + (i + (v % 2) * 0.5) / lines * Math.PI * 2;
        H({ s: 'l', x: m.pos.x, y: gy, z: m.pos.z, bx: m.pos.x + Math.sin(a) * len, bz: m.pos.z + Math.cos(a) * len, lw: 1.8, w: wu + v * 0.75, d: dmg * 1.1, st: ab.st || '', ff: 'spikes' });
      }
      A.dur = wu + vol * 0.75; break;
    }
    case 'rain': {
      const n = Math.min(12, (ab.n2 || 8) + ph * 2), look = ab.look || (e === 'fire' ? 'meteor' : e === 'water' ? 'ice' : e === 'wind' ? 'bolt' : 'rock');
      const ps = players().filter((p) => p.pos.distanceTo(m.pos) < 30);
      for (let i = 0; i < n; i++) {
        const tgt = ps[i % ps.length] || t, near = i % 3 === 0, [lx, lz] = near ? lead(tgt, 0.5) : [tgt.pos.x, tgt.pos.z];
        const x = lx + (near ? rand(-1, 1) : rand(-7, 7)), z = lz + (near ? rand(-1, 1) : rand(-7, 7)), y = groundAt(x, tgt.pos.y + 2, z), w = wu + 0.25 + i * (1.5 / n);
        if (look === 'lob') H({ s: 'c', x, y, z, r: 2.1, w, d: dmg * 0.9, st: ab.st || '', fs: 'lob', ff: 'lob', ox: m.pos.x, oy: m.pos.y + m.h, oz: m.pos.z, pl: ab.pk ? 4 : 0, pk: ab.pk || '' });
        else if (look === 'bolt') H({ s: 'c', x, y, z, r: 2.2, w, d: dmg * 0.9, st: ab.st || '', ff: 'strike' });
        else H({ s: 'c', x, y, z, r: 2.4, w, d: dmg * 0.9, st: ab.st || '', fs: 'meteor', ff: 'meteorHit', ox: x + rand(-3, 3), oy: y + 16, oz: z + rand(-3, 3), pl: ab.pk ? 4 : 0, pk: ab.pk || '', e: look === 'ice' ? 2 : look === 'rock' ? 0 : look === 'meteor' ? 1 : ei, c: look === 'ice' ? 0xbfeaff : look === 'rock' ? 0xa08060 : look === 'meteor' ? 0xff6a2c : c });
      }
      A.dur = wu + 0.8; break;
    }
    case 'whirl': {
      const n = (ab.n2 || 2) + (ph >= 2 ? 1 : 0), life = 4.5, sp = 4.2 + ph * 0.6;
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(dx, dz) + (i - (n - 1) / 2) * 0.5, ddx = Math.sin(a), ddz = Math.cos(a);
        H({ s: 'w', x: m.pos.x + ddx * (m.r + 1), y: gy, z: m.pos.z + ddz * (m.r + 1), dx: ddx, dz: ddz, sp, lf: life, r: 1.7, w: wu + i * 0.2, d: dmg * 0.35, st: ab.st || '', ff: 'whirl' });
      }
      A.dur = wu + 0.5; break;
    }
    case 'sweep': {
      const arc = ab.arc || 2.4, steps = 7 + ph * 2, len = 17 + sc, a0 = Math.atan2(dx, dz) - arc / 2, dir = Math.random() < 0.5 ? 1 : -1, ox = m.pos.x, oz = m.pos.z, oy = m.flyer || m.swim ? m.pos.y + 0.3 : gy;
      H({ s: 'k', x: ox, y: oy, z: oz, r: len, dx, dz, a: arc / 2 + 0.1, w: wu, d: 0 });
      for (let i = 0; i <= steps; i++) { const a = a0 + (dir > 0 ? i : steps - i) / steps * arc; H({ s: 'l', x: ox, y: oy, z: oz, bx: ox + Math.sin(a) * len, bz: oz + Math.cos(a) * len, lw: 1.6, w: wu + i * 0.09, d: dmg * 0.6, st: ab.st || '', ff: 'beam', q: true }); }
      A.dur = wu + steps * 0.09 + 0.3; break;
    }
    case 'nova': {
      const r = (ab.r || 7) + sc * 0.4 + ph * 0.5; A.wu = 1.6;
      H({ s: 'c', x: m.pos.x, y: gy, z: m.pos.z, r, w: 1.6, d: dmg * 1.7, st: ab.st || '', ff: 'nova' });
      A.dur = 2.0; break;
    }
    case 'vortex': {
      const R = 13 + ph;
      bossFx('vortex', { pos: [m.pos.x, gy, m.pos.z], r: R, dur: wu, color: c });
      H({ s: 'c', x: m.pos.x, y: gy, z: m.pos.z, r: R, w: wu, d: dmg * 0.3, st: 'pull', ox: m.pos.x, oy: gy, oz: m.pos.z, q: true });
      H({ s: 'c', x: m.pos.x, y: gy, z: m.pos.z, r: m.r + 3.6, w: wu + 0.85, d: dmg * 1.4, ff: 'nova' });
      A.dur = wu + 1.1; break;
    }
    case 'walk': {
      const n = 7 + ph * 2, step = 2.4, ox = m.pos.x + dx * 2, oz = m.pos.z + dz * 2;
      for (let i = 0; i < n; i++) { const s = rand(-0.6, 0.6), x = ox + dx * i * step - dz * s, z = oz + dz * i * step + dx * s, y = groundAt(x, t.pos.y + 2, z); H({ s: 'c', x, y, z, r: 2.0, w: wu + 0.3 + i * 0.16, d: dmg, fs: 'lob', ff: 'meteorHit', ox: m.pos.x, oy: m.pos.y + m.h * 0.7, oz: m.pos.z }); }
      A.dur = wu + 0.6; break;
    }
    case 'barrage': A.waves = (ab.waves || 2) + (ph >= 2 ? 1 : 0); A.dur = wu + A.waves * 0.45 + 0.2; break;
    case 'field': {
      const n = 4 + ph, a = arenaOf(m.zone), cx = m.kind === 'boss' && a ? a.x : t.pos.x, cz = m.kind === 'boss' && a ? a.z : t.pos.z, pk = ab.pk || 'poison';
      for (let i = 0; i < n; i++) {
        const near = i === 0, an = rand(Math.PI * 2), d = near ? 0 : rand(3, 10), x = (near ? t.pos.x : cx) + Math.sin(an) * d, z = (near ? t.pos.z : cz) + Math.cos(an) * d, y = groundAt(x, t.pos.y + 2, z);
        H({ s: 'c', x, y, z, r: 2.6 + rand(0.8), w: wu + 0.3 + i * 0.12, d: dmg * 0.4, st: POOL_ST[pk] || '', pl: 8, pk, ff: 'lob', fs: 'lob', ox: m.pos.x, oy: m.pos.y + m.h, oz: m.pos.z, c: POOL_COL[pk] || c });
      }
      A.dur = wu + 0.6; break;
    }
    case 'summon': A.dur = wu + 0.4; break;
    case 'rush': A.dur = wu; break;
    case 'grid': A.dur = wu + gridHz(m, t, H, wu, dmg, ab.st, ab.col); break;
    case 'safezone': A.dur = wu + 1.4 + 0.4; safeHz(m, t, H, wu + 1.4, dmg, ab.per ? 1 : 0); break;
    case 'tailwhip': { const by = -Math.sin(m.yaw), bz = -Math.cos(m.yaw); H({ s: 'k', x: m.pos.x, y: gy, z: m.pos.z, r: m.r + 5 * Math.min(sc, 1.8), dx: by, dz: bz, a: 1.4, w: wu, d: dmg * 1.3, ff: 'slam' }); A.dur = wu + 0.4; break; }
  }
}
// ---- arena moves (docs/ARENA_BESTIARY.md 1.5): grid, safe zones, decoys, and the dizzy window after a big move
// is a hero behind the monster's back (for the tail whip)?
function behind(m) { for (const p of players()) { const dx = p.pos.x - m.pos.x, dz = p.pos.z - m.pos.z, d = Math.hypot(dx, dz) || 1; if (d < m.r + 5 * Math.min(m.sc, 1.8) && (dx * Math.sin(m.yaw) + dz * Math.cos(m.yaw)) / d < -0.2) return true; } return false; }
// where a field-wide pattern is centred: the arena stage when fighting there, else the hero
function fieldCentre(m, t) { const a = m.zone === AR.ARENA_Z ? world.special && world.special.arena : null; return a ? [a.x, a.z, a.r - 2] : [t.pos.x, t.pos.z, 16]; }
// two crossing sets of five lines, the hero standing on the middle one; the gaps between the lines are safe
function gridHz(m, t, H, w0, dmg, st = '', col = 0xff3a3a) { // red unless the ability names a colour: the stage floor is pale
  const sp = 5.2, half = 13, a = rand(Math.PI), ux = Math.sin(a), uz = Math.cos(a), cx = t.pos.x, cz = t.pos.z, y = groundAt(cx, t.pos.y + 1, cz);
  for (let set = 0; set < 2; set++) {
    const lx = set ? -uz : ux, lz = set ? ux : uz, px = -lz, pz = lx; // line direction and the step between lines
    for (let i = -2; i <= 2; i++) { const ox = cx + px * i * sp, oz = cz + pz * i * sp; H({ s: 'l', x: ox - lx * half, y, z: oz - lz * half, bx: ox + lx * half, bz: oz + lz * half, lw: 2.0, w: w0 + set * 0.8, d: dmg * 1.1, st, ff: 'beam', c: col }); }
  }
  return 0.8 + 0.5;
}
// the whole field lights up except a few green circles; per: one circle for each hero (Kaleidrax's last stand)
function safeHz(m, t, H, w, dmg, per) {
  const [cx, cz, R] = fieldCentre(m, t), y = groundAt(cx, t.pos.y + 1, cz), ps = players().filter((p) => Math.hypot(p.pos.x - cx, p.pos.z - cz) < R + 4);
  const n = per ? Math.max(1, ps.length) : clamp(ps.length + 1, 2, 3), sv = [];
  for (let i = 0; i < n * 8 && sv.length < n; i++) { // spread out, a few steps from every hero so everyone has to move
    const an = rand(Math.PI * 2), d = rand(R * 0.25, R * 0.7), x = cx + Math.sin(an) * d, z = cz + Math.cos(an) * d;
    if (sv.some((v) => Math.hypot(v[0] - x, v[1] - z) < 8)) continue;
    if (i < n * 6 && ps.some((p) => Math.hypot(p.pos.x - x, p.pos.z - z) < 4)) continue;
    if (Math.hypot(m.pos.x - x, m.pos.z - z) < m.r + 3) continue;
    sv.push([x, z, 3.2]);
  }
  H({ s: 'z', x: cx, y, z: cz, r: R + 2, sv, w, d: dmg * 1.2, ff: 'nova', c: 0xff3a3a });
}
// up to three look-alikes appear around the hero and the boss blinks among them; they pop in a few hits and fade after 12 s
function spawnDecoys(m, t) {
  const idx = m.code % 100, n = 2 + (m.phase >= 1 ? 1 : 0), c = m.def.accent;
  fx.mobFx('summon', { pos: m.pos, color: c });
  const spots = [];
  for (let i = 0; i <= n; i++) { const a = i / (n + 1) * Math.PI * 2 + rand(0.5), d = rand(4, 6); spots.push([t.pos.x + Math.sin(a) * d, t.pos.z + Math.cos(a) * d]); }
  const me = spots.splice(Math.random() * spots.length | 0, 1)[0], y0 = groundAt(me[0], t.pos.y + 2, me[1]);
  fx.mobFx('blink', { a: [m.pos.x, m.pos.y + 1, m.pos.z], b: [me[0], y0 + 1, me[1]], color: c }); net.send({ t: 'mfx', k: 'blink', a: arr3(m.pos), b: [r2(me[0]), r2(y0 + 1), r2(me[1])], c });
  m.pos.set(me[0], y0 + (m.flyer ? 2 : 0), me[1]); m.vel.set(0, 0, 0);
  for (const [x, z] of spots) {
    const y = groundAt(x, t.pos.y + 2, z) + (m.flyer ? 2 : 0), d = makeMob(m.zone, AR.DECOY_CODE + idx, x, y, z, true, net.id + ':' + (++mobSeq), null, { bound: true, lvl: m.lvl, elem: m.elem });
    d.dmg *= Math.max(1, (m.pw || 2) * 0.3); d.aggro = true; d.lifeT = 12; d.yaw = m.yaw; fx.mobFx('summon', { pos: d.pos, color: c });
  }
  bossCall(m, 'Which one is real?', c || 0xffe066);
}
const dizzyOf = (m) => (m.mine ? m.dizzyT > 0 : !!(m.anim & 1024));
function startDizzy(m, sec) {
  m.dizzyT = sec; m.stunT = Math.max(m.stunT, sec); m.act = null; m.state.charge = false; m.state.cast = 0;
  fx.aura(m.model, 'buff', 0xffe066, sec); bossCall(m, 'Dizzy! Hit it now!', 0xffe066, true); sfx.ui && sfx.ui();
}
// after a move ends: some arena bosses tire after a big one (def.dizzy)
function afterMove(m, A) {
  if (!m.mine || A.dizzyDone) return;
  if (A.k === 'sig' && A.ab.dizzy) { A.dizzyDone = true; startDizzy(m, A.ab.dizzy); return; }
  const dz = m.def.dizzy, k = A.k === 'sig' ? A.ab.k : A.k; if (!dz || !dz.after.includes(k)) return;
  m.dizzyN = (m.dizzyN || 0) + 1; if (m.dizzyN % (dz.every || 1)) return;
  A.dizzyDone = true; later(0.05, () => { if (mobById.has(m.id) && m.hp > 0) startDizzy(m, dz.t || 3); });
}
function updateSig(m, A, dt) {
  const ab = A.ab, t = A.tg, alive = t && (t.me ? !P.down : others.has(t.id) && !others.get(t.id).down);
  m.state.cast = A.t < A.wu ? 1 : 0;
  if (A.air) {
    const f = clamp((A.t - A.wu) / A.lt, 0, 1);
    if (A.t >= A.wu) { m.pos.x = A.sx + (A.tx - A.sx) * f; m.pos.z = A.sz + (A.tz - A.sz) * f; m.pos.y = A.sy + (A.ty - A.sy) * f + Math.sin(f * Math.PI) * (4 + m.sc * 1.5); m.vel.set(0, 0, 0); m.air = true; }
    if (f >= 1 && m.air) { m.air = false; m.pos.y = A.ty; A.air = false; bossShake(0.7, m.pos.x, m.pos.z); }
    return A.t >= A.wu;
  }
  m.vel.x *= 0.7; m.vel.z *= 0.7;
  if (A.t < A.wu) return false;
  if (!A.hit) {
    A.hit = true;
    if (ab.k === 'summon') summonMinions(m, m.kind === 'mini' ? 2 : 3);
    else if (ab.k === 'rush') m.sigQ = ab.q.slice();
    else if (ab.k !== 'barrage') { sigSound('boom', 1, m.pos.x, m.pos.z); bossShake(0.35, m.pos.x, m.pos.z); }
  }
  if (ab.k === 'barrage' && alive && A.shots < A.waves && A.t >= A.wu + A.shots * 0.45) {
    const n = 10 + (m.phase || 0) * 2, off = A.shots * 0.5 / n * Math.PI * 2;
    for (let i = 0; i < n; i++) { const a = off + i / n * Math.PI * 2; mobShoot(m, t, 0, 9.5, 0.45, m.pos.x + Math.sin(a) * 6, m.pos.z + Math.cos(a) * 6); }
    A.shots++; sfx.pew(m.pos.x, m.pos.z);
  }
  return false;
}
// phase change: name banner, roar, transformation burst, a knock-back wave; the model reads the phase from hp
function phaseShift(m, ph) {
  const K = kitOf(m), title = (K && K.ph && K.ph[ph - 1]) || (ph === 2 ? 'Enraged' : 'Phase two'), c = m.def.accent || 0xff5030, gy = groundAt(m.pos.x, m.pos.y + 1, m.pos.z);
  bannerAll(m.name.split(',')[0] + (ph === 2 ? ' is enraged!' : ' transforms!'), 'Phase ' + (ph + 1) + ': ' + title);
  bossFx('phase', { pos: [m.pos.x, gy, m.pos.z], r: m.r + 2.5, h: m.h, color: c, elem: sigElem(m, {}) });
  sigSound('roar', 1, m.pos.x, m.pos.z); bossShake(0.75, m.pos.x, m.pos.z); bossFlash(c, 0.18, m.pos.x, m.pos.z);
  hazard({ s: 'r', x: m.pos.x, y: gy, z: m.pos.z, r: 10, sp: 11, lw: 1.3, w: 0.55, d: m.dmg * 0.4, e: ELEM_ORDER.indexOf(m.elem), c, ff: 'wave', q: true });
  if (ph === 2 && !m.auraS) m.auraS = fx.aura(m.model, 'enrage', c, 600);
  m.sigCd = Math.min(m.sigCd ?? 3, 2.2); m.moveCd = Math.max(m.moveCd, 1.2);
}
window.AODB = { kitOf, startSig, startAct, startDizzy, phaseShift, KITS, MINI_KITS, AVATAR_KITS, removeMob: (m) => removeMob(m) };
function updateMob(m, dt) {
  const frozen = m.stopT > 0; if (frozen) m.stopT -= dt; // hit-stop: the pose holds for a few frames
  m.t += frozen ? 0 : dt; m.flash = Math.max(0, m.flash - dt); m.atkCd -= dt;
  if (!m.mine) { // remote: interpolate
    if (m.pos.distanceTo(m.tgt) > 8) m.pos.copy(m.tgt); else m.pos.lerp(m.tgt, Math.min(1, dt * 9));
    m.yaw += Math.atan2(Math.sin(m.tyaw - m.yaw), Math.cos(m.tyaw - m.yaw)) * Math.min(1, dt * 10);
    m.shieldT = (m.anim & 128) ? 1 : 0; m.burrow = (m.anim & 32) ? 1 : 0; m.stealth = (m.anim & 64) ? 1 : 0;
  } else {
    // status effects
    if (m.burnT > 0) { m.burnT -= dt; m.burnAcc += dt; if (m.burnAcc >= 0.5) { m.burnAcc = 0; const d = Math.max(1, Math.round(m.burnD * 5)); m.hp -= d; floatText(_b.set(m.pos.x, m.pos.y + m.h + 0.2, m.pos.z), d, '#ff9a4c'); if (m.hp <= 0) { killMob(m); return; } } if (m.burnT <= 0) m.burnD = 0; }
    if (m.chillT > 0) m.chillT -= dt; if (m.exposeT > 0) m.exposeT -= dt; if (m.buffT > 0) m.buffT -= dt; if (m.shieldT > 0) m.shieldT -= dt;
    if (m.def.decoy && (m.lifeT -= dt) <= 0) { fx.burst(m.pos, m.def.color, 8, 3); removeMob(m); return; }
    if (m.def.finale && !m.finaleDone && m.hp < m.maxHp * 0.1 && !m.act && m.stunT <= 0) { const tt = players().sort((a, b) => a.pos.distanceTo(m.pos) - b.pos.distanceTo(m.pos))[0]; if (tt) { m.finaleDone = true; startSig(m, { n: m.def.finale.n, k: 'safezone', per: true, dizzy: m.def.finale.t || 6 }, tt); bossCall(m, m.def.finale.n, 0xffffff, true); } }
    if (m.def.cycle) { m.cycleT -= dt; if (m.cycleT <= 0) { m.cycleT = 10; m.elem = ELEM_ORDER[(ELEM_ORDER.indexOf(m.elem) + 1) % 4]; fx.ring(m.pos.x, m.pos.y, m.pos.z, 5, elemColor(m.elem)); fx.aura(m.model, 'buff', elemColor(m.elem), 2); bannerAll(m.name.split(',')[0] + ' turns to ' + ELEMENTS[m.elem].name + '!', 'Strike with ' + ELEMENTS[ELEM_ORDER.find((x) => ELEMENTS[x].beats === m.elem)].name); } }
    const pl = players(); let t = null, td = 1e9, near = 1e9;
    for (const p of pl) { const d = p.pos.distanceTo(m.pos); if (d < near) near = d; if (!p.hide && d < td) { td = d; t = p; } }
    // leashes: big monsters stay near their den / arena; small ones despawn when nobody is around
    if (m.big) {
      let nearHome = false; for (const p of pl) if (Math.hypot(p.pos.x - m.home.x, p.pos.z - m.home.z) < (m.kind === 'boss' ? 60 : 46)) nearHome = true;
      if (!nearHome) { removeMob(m); if (m.kind === 'boss' || m.kind === 'rift') { toast(m.name.split(',')[0] + ' returns to slumber'); if (m.kind === 'boss') { resetRitual(m.zone); net.send({ t: 'rit', z: m.zone, k: 'reset' }); } } return; }
    } else {
      if (near > 85) { removeMob(m); return; }
      // a wild monster left idle far from every hero for a while makes room for a fresh one closer by (spawnMobs)
      if (!m.aggro && !m.ret && near > MA.SPAWN.idleR && time - m.born > MA.SPAWN.idleT && MA.leashKind(m, AR.ARENA_Z) === MA.LEASH.mob) { removeMob(m); SPN.recycled++; return; }
      if (!m.bound && inSafe(m.pos.x, m.pos.z, -6)) { fx.burst(m.pos, m.def.color, 6, 3); removeMob(m); return; }
    }
    // bosses keep to their area: they fight from its edge and walk back when shoved or lured out; if the way back is
    // blocked (terrain, water) they blink home instead of getting stuck out in the wild
    let homeD = 0, areaR = 0;
    if (m.big && !m.practice && m.home) {
      areaR = m.kind === 'mini' ? 18 : m.kind === 'arena' ? 30 : 22; homeD = Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z);
      if (!m.homing && !m.act && homeD > areaR + 7) { m.homing = 1e-3; m.aggro = false; m.tgtY = null; }
      if (m.homing) {
        m.homing += dt;
        if (homeD < areaR * 0.45) { m.homing = 0; m.calmT = 1.2; if (m.stk) m.stk.n = 0; }
        else if (m.homing > 11 || (m.nav && m.nav.wetT > 2.5)) blinkHome(m);
      }
    }
    if (m.calmT > 0) m.calmT -= dt;
    // the leash (js/mobai.js): wild monsters give up a chase, walk home and heal; a hero on a mount is noticed only close by
    const lk = MA.leashKind(m, AR.ARENA_Z), seeR = m.stealth ? 6 : t && t.me && P.riding && lk === MA.LEASH.mob ? MA.SPAWN.mountedAggro : lk === MA.LEASH.mob && !MA.fleeing(time) ? MA.SPAWN.seeR : 14;
    if (t && !m.aggro && td < seeR && !(m.calmT > 0) && !m.homing && !MA.calm(m, time)) m.aggro = true;
    if (lk) {
      const was = m.aggro, lt = MA.leashTick(m, lk, td, nightF > 0.6, time, dt); if (was && !m.aggro) SPN.giveUp++; if (lt === 'fade') SPN.fade++;
      if (lt === 'fade') { fx.burst(_b.set(m.pos.x, m.pos.y + 0.5, m.pos.z), m.def.color, 10, 3); removeMob(m); return; }
      if (MA.quietHeal(m, lk, near, dt)) { fx.aura(m.model, 'buff', 0x7dff8a, 1.2); floatText(_b.set(m.pos.x, m.pos.y + m.h + 0.3, m.pos.z), 'Healed', '#7dff8a'); }
      const hv = MA.healShown(m, dt); if (hv) floatText(_b.set(m.pos.x, m.pos.y + m.h + 0.3, m.pos.z), '+' + hv, '#7dff8a');
    } else if (m.aggro && td > 30 && !m.big && !m.bound) m.aggro = false;
    if (m.def.stealth) m.stealth = m.aggro && td < 6 || m.act || m.flash > 0 ? 0 : 1;
    let dx = 0, dz = 0;
    if (t) { dx = t.pos.x - m.pos.x; dz = t.pos.z - m.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const spd = m.spd * (m.chillT > 0 ? 0.6 : 1) * (m.buffT > 0 ? 1.25 : 1) * (m.phase === 2 ? 1.2 : 1);
    let sx = 0, sz = 0, moving = false;
    m.tgtY = t && m.aggro ? t.pos.y : null;
    if (m.dizzyT > 0) m.dizzyT -= dt;
    if (m.stunT > 0) { m.stunT -= dt; m.vel.x *= 0.8; m.vel.z *= 0.8; if (m.swim) swimMove(m, dt, m.vel.x, m.vel.z); else if (!m.flyer) groundMove(m, dt, false); else if (m.dizzyT > 0) { const gy = groundAt(m.pos.x, m.pos.y, m.pos.z) + 0.4; m.pos.y += (gy - m.pos.y) * Math.min(1, dt * 4); } } // a dizzy flyer drops to the ground
    else if (m.stagT > 0) { // staggered by a melee blow: no thinking for a moment (an attack being wound up waits); the knockback plays after the hit-stop
      m.stagT -= dt;
      if (!frozen) { const f = Math.max(0, 1 - dt * 9); m.vel.x *= f; m.vel.z *= f; if (m.swim) swimMove(m, dt, m.vel.x, m.vel.z); else if (m.flyer) hover(m, dt, m.vel.x, m.vel.z); else groundMove(m, dt, false); if (!mobById.has(m.id)) return; }
    }
    else if (m.act) {
      moving = updateAct(m, dt);
      if (m.act && (m.act.k === 'leap' || m.act.k === 'dive' || (m.act.k === 'sig' && m.act.air && m.act.t >= m.act.wu))) { /* leap moves the body itself */ }
      else if (m.swim) swimMove(m, dt, m.vel.x, m.vel.z);
      else if (m.flyer) { if (!m.act || m.act.k !== 'swoop') hover(m, dt, m.vel.x, m.vel.z); else { m.pos.addScaledVector(m.vel, dt); if (fluidAt(m.pos.x, m.pos.y - 0.2, m.pos.z)) { m.pos.y = fluidTop(m.pos.x, m.pos.y - 0.2, m.pos.z) + 0.2; m.vel.y = Math.max(0, m.vel.y); } } }
      else if (!m.still) { groundMove(m, dt, moving); if (!mobById.has(m.id)) return; }
    } else {
      if (m.aggro && t && !m.homing) {
        m.tyaw = Math.atan2(dx, dz);
        const want = prefDist(m), reach = m.r + 1.35;
        if (!m.still) {
          if (want) { if (td > want + 1.5) { sx = dx * spd; sz = dz * spd; } else if (td < want - 2.5) { sx = -dx * spd * 0.6; sz = -dz * spd * 0.6; } else { sx = -dz * spd * 0.35 * (Math.sin(m.t * 0.7) > 0 ? 1 : -1); sz = dx * spd * 0.35 * (Math.sin(m.t * 0.7) > 0 ? 1 : -1); } }
          else if (td > reach * 0.8) { sx = dx * spd; sz = dz * spd; }
        }
        if (areaR && homeD > areaR - 1) { // at the edge of its area: no further out (ranged moves still reach)
          const ox = (m.pos.x - m.home.x) / (homeD || 1), oz = (m.pos.z - m.home.z) / (homeD || 1), out = sx * ox + sz * oz;
          if (out > 0) { sx -= ox * out; sz -= oz * out; if (Math.hypot(sx, sz) < 0.4) sx = sz = 0; }
        }
        moving = sx !== 0 || sz !== 0;
        // big monsters: a signature move every few seconds; everyone: alt ability, then the basic attack
        let k = null;
        // phases at 66% / 33% HP; signature abilities from the kit; queued follow-ups (chained charges / burrows)
        if (champ(m)) {
          const ph = bossPhase(m); if (ph > (m.phase || 0)) phaseShift(m, ph); m.phase = Math.max(m.phase || 0, ph);
          if (m.sigQ && m.sigQ.length) { k = m.sigQ.shift(); if ((k === 'burrow' && (m.flyer || m.swim)) || (k === 'charge' && td > 18)) k = null; else m.moveCd = Math.max(m.moveCd, 1); }
          else if (t) {
            m.sigCd = (m.sigCd ?? rand(3, 4.5)) - dt;
            if (m.sigCd <= 0 && !(m.nav && m.nav.wet)) { const ab = pickSig(m, td); m.sigCd = ab ? ((bossy(m) ? [8.5, 7, 5.6] : [10, 8.5, 7])[m.phase || 0] + rand(1.5)) * (m.pw ? clamp(1.1 - m.pw / 40, 0.65, 1) : 1) : 1; if (ab) { startSig(m, ab, t); m.moveCd = Math.max(m.moveCd, 1.6); m.atkCd = Math.max(m.atkCd, 1); } }
          }
        }
        if (m.act) { /* a signature ability just started */ }
        else if (!k && m.def.moves && m.big) {
          m.moveCd -= dt;
          const phase = bossy(m) ? m.phase || 0 : 0;
          if (m.moveCd <= 0) { k = pickMove(m, td); if (k) m.moveCd = (m.kind === 'mini' ? 4.2 : [4.4, 3.5, 2.6][phase]) + rand(1); else m.moveCd = 0.5; }
        }
        if (!k && !m.act && m.def.alt) { m.altCd -= dt; if (m.altCd <= 0) { const [a, b] = moveRange(m.def.alt, m); if (td >= a && td <= b) { k = m.def.alt; m.altCd = (m.def.altCd || 7) + rand(1.5); } } }
        if (!k && !m.act && m.atkCd <= 0) { const [a, b] = moveRange(m.atk, m); if (td >= a && td <= b) { k = m.atk; m.atkCd = (ATK_CD[m.atk] || 2) * (m.big ? 0.7 : 1) * rand(0.85, 1.2); } }
        if (k && t && !(m.nav && m.nav.wet)) { startAct(m, k, t); if (td < m.r + 4) MA.engaged(m, time); } // a walker in deep water swims for the shore first; a swing at close range is a fight
      } else if (!m.still) {
        m.wanderT -= dt;
        if (m.wanderT <= 0) { m.wanderT = rand(1.5, 4); if (Math.random() < 0.55) { const a = rand(Math.PI * 2); m.wdx = Math.sin(a); m.wdz = Math.cos(a); } else m.wdx = m.wdz = 0;
          // prowling: an idle wild monster drifts towards a hero it can almost see, so the fields come to you
          if (t && td < MA.SPAWN.prowlR && chaseN < 3 && !(t.me && P.riding) && !MA.fleeing(time) && lk === MA.LEASH.mob && !m.ret && !MA.calm(m, time) && Math.random() < 0.7) { const a = Math.atan2(dx, dz) + rand(-0.5, 0.5); m.wdx = Math.sin(a); m.wdz = Math.cos(a); m.prowl = 1; } else m.prowl = 0; }
        if (areaR && (m.homing || homeD > areaR * 0.6)) { // drift (or march) back towards the den
          const hl = homeD || 1; m.wdx = (m.home.x - m.pos.x) / hl; m.wdz = (m.home.z - m.pos.z) / hl; if (m.homing) m.wanderT = 1;
        }
        const hs = MA.homeStep(m); if (hs) { m.wdx = hs[0]; m.wdz = hs[1]; m.wanderT = 1; } // gave up a chase: straight home, a little quicker
        const ws = hs ? spd * hs[2] : m.homing ? Math.max(2.2, spd * 0.85) : m.prowl ? 2 : 1.3;
        sx = m.wdx * ws; sz = m.wdz * ws; moving = sx !== 0 || sz !== 0; if (moving) m.tyaw = Math.atan2(sx, sz);
      }
      if (m.still) { m.vel.set(0, 0, 0); }
      else if (m.swim) swimMove(m, dt, sx, sz);
      else if (m.flyer) hover(m, dt, sx, sz);
      else {
        // terrain: keep to dry land, walk along shores / around walls, climb out of deep water
        if (landNav(m, dt, sx, sz, spd)) { sx = m.navX; sz = m.navZ; if (m.nav.wet) moving = true; } else { sx = sz = 0; moving = false; }
        if (!mobById.has(m.id)) return;
        if (m.navStop && m.aggro && !m.big && !m.bound && m.nav.blockT > 5 && td > m.r + 2) { // the hero is out of reach (in a lake, up a cliff): give up and wander home
          m.aggro = false; m.calmT = 7; m.nav.blockT = 0; m.tgtY = null;
          const hx = m.home.x - m.pos.x, hz = m.home.z - m.pos.z, hl = Math.hypot(hx, hz) || 1; m.wdx = hx / hl; m.wdz = hz / hl; m.wanderT = 4;
        }
        if (m.blob && !m.nav.wet) { if (m.onGround) { m.vel.x *= 0.6; m.vel.z *= 0.6; if (moving && m.atkCd < 0.6) { m.vel.x = sx * 1.5; m.vel.z = sz * 1.5; m.vel.y = 6.5; } } }
        else {
          if (m.sideT > 0) { m.sideT -= dt; const t0 = sx; sx = -sz * m.sideA; sz = t0 * m.sideA; } // stepping around something that blocks the way
          const acc = Math.min(1, dt * 8); m.vel.x += (sx - m.vel.x) * acc; m.vel.z += (sz - m.vel.z) * acc;
        }
        groundMove(m, dt, moving);
        if (!mobById.has(m.id)) return;
      }
    }
    m.yaw += Math.atan2(Math.sin(m.tyaw - m.yaw), Math.cos(m.tyaw - m.yaw)) * Math.min(1, dt * 10);
    m.anim = (moving ? 1 : 0) + (m.wind > 0 || (m.act && m.act.t < (m.act.wu || m.act.dur)) ? 2 : 0) + (m.burnT > 0 ? 4 : 0) + (m.chillT > 0 ? 8 : 0) + (m.stunT > 0 ? 16 : 0)
      + (m.burrow ? 32 : 0) + (m.stealth ? 64 : 0) + (m.shieldT > 0 ? 128 : 0) + (m.state.charge ? 256 : 0) + (m.state.cast ? 512 : 0) + (m.dizzyT > 0 ? 1024 : 0);
    if (m.wind > 0) m.wind -= dt;
  }
  // looks
  if (m.def.model === 'voidking') {
    const ph = bossPhase(m);
    if ((m.vph ?? 0) !== ph) {
      m.vph = ph; const old = m.model; if (m.auraB) { m.auraB.stop(); m.auraB = null; } if (m.auraC) { m.auraC.stop(); m.auraC = null; } if (m.auraS) { m.auraS.stop(); m.auraS = null; }
      m.model = mobModel({ ...m.def, elem: m.elem, boss: true, champ: true, phase: ph }); skyFx.removeBlob(old); skyFx.prepare(m.model); skyFx.addBlob(m.model, Math.max(0.5, m.r * 0.8));
      if (m.bar) { old.remove(m.bar); m.model.add(m.bar); } scene.remove(old); scene.add(m.model); m.h = m.model.userData.h; m.r = m.model.userData.r;
      fx.ritual('bossArrive', { pos: m.pos, r: 7, color: m.def.accent });
    }
  }
  if ((m.anim & 4) && !m.auraB) m.auraB = fx.aura(m.model, 'burn', 0xff7a2c, 30); else if (!(m.anim & 4) && m.auraB) { m.auraB.stop(); m.auraB = null; }
  if ((m.anim & 8) && !m.auraC) m.auraC = fx.aura(m.model, 'chill', 0x7ad8ff, 30); else if (!(m.anim & 8) && m.auraC) { m.auraC.stop(); m.auraC = null; }
  const S = m.state;
  S.burrow += ((m.anim & 32 ? 1 : 0) - S.burrow) * Math.min(1, dt * 8); S.stealth += ((m.anim & 64 ? (gear('seer') ? 0.42 : 0.85) : 0) - S.stealth) * Math.min(1, dt * 5);
  S.shield = !!(m.anim & 128); S.charge = !!(m.anim & 256); S.cast = m.anim & 512 ? 1 : 0; S.elem = m.elem;
  if (m.big) { S.phase = bossPhase(m); S.sig = S.cast ? Math.min(1, (S.sig || 0) + dt * 0.9) : 0; } // the model reads both: phase regalia, wind-up crouch
  m.model.position.copy(m.pos); m.model.rotation.y = m.yaw;
  if (m.swim && m.model.userData.pitch) m.model.rotation.x += (clamp(-Math.atan2(m.vel.y, Math.hypot(m.vel.x, m.vel.z) + 0.5), -0.7, 0.7) - m.model.rotation.x) * Math.min(1, dt * 4);
  const base = (m.model.userData.s || 1) * (m.child ? 0.7 : 1), s = base * (1 + (S.charge ? Math.sin(m.t * 30) * 0.05 : 0)); hitLook(m, s, dt); // flinch, hit-stop shiver, flash
  m.model.userData.anim(m.t, (m.anim & 1) === 1 && !(m.anim & 16), (m.anim & 2) ? 0.5 + 0.5 * Math.sin(m.t * 12) : 0, S);
  if (m.bar) m.bar.visible = S.stealth < 0.5 && S.burrow < 0.5 && m !== hudBoss; // the top boss bar already shows this one
  const key = Math.round(m.hp) + m.elem + (m.chillT > 0 ? 'c' : '') + (m.anim & 128 ? 's' : '');
  if (key !== m.barKey && (m.hp < m.maxHp || m.pos.distanceTo(P.pos) < 26)) { m.barKey = key; drawBar(m); }
}
// ---- terrain-aware movement by type: walkers keep to dry land (puddles are fine, water deeper than a block and lava are
// not, unless lava-proof), fliers stay above water / lava, swimmers stay in water (swimMove). Cheap column probes a few
// times a second steer walkers along shores and around walls; no pathfinding.
const lavaOk = (m) => !!(m.def.lavaproof || (m.def.immune && m.def.immune.includes('fire')));
const _col = { y: 0, fl: 0, dep: 0, wall: false };
// what a walker finds at column (x, z) stepping from feet height fy: the height it would stand at, the fluid on top
// (with its depth, up to 3) or a wall it cannot hop (2+ blocks above its feet)
function colInfo(x, z, fy) {
  const X = Math.floor(x), Z = Math.floor(z), f = Math.floor(fy + 0.05), C = _col;
  C.fl = 0; C.dep = 0; C.wall = false; C.y = -99;
  if (world.solid(X, f + 1, Z) && (gravity() > 20 || world.solid(X, f + 2, Z))) { C.wall = true; C.y = f + 2; return C; }
  for (let y = f + 1, lo = Math.max(0, f - 14); y >= lo; y--) {
    const b = world.get(X, y, Z);
    if (b === B.WATER || b === B.LAVA) { C.fl = b; C.y = y + 1; let d = 1; while (d < 3 && world.get(X, y - d, Z) === b) d++; C.dep = d; return C; }
    if (world.solid(X, y, Z)) { C.y = y + 1; return C; }
  }
  return C;
}
// would a walker refuse to go there? (deep water, lava, a wall, a long drop)
function colBad(m, C, fy, drop) {
  if (C.wall || C.y < fy - drop) return true;
  if (C.fl === B.LAVA) return !lavaOk(m);
  return C.fl === B.WATER && C.dep >= 2 && !m.floorWalk;
}
// feet in water deeper than a block, or in lava it cannot stand
function inBadFluid(m) {
  const f = fluidAt(m.pos.x, m.pos.y - 0.3, m.pos.z) || fluidAt(m.pos.x, m.pos.y + 0.3, m.pos.z); if (!f) return false; // (bobbing at the surface counts)
  if (f === B.LAVA) return !lavaOk(m);
  if (m.floorWalk) return false; // sea-floor walkers are at home under water
  return !!(fluidAt(m.pos.x, m.pos.y - 1.3, m.pos.z) || fluidAt(m.pos.x, m.pos.y + 1.2, m.pos.z));
}
function stepOk(m, a, drop) {
  const sa = Math.sin(a), ca = Math.cos(a);
  let C = colInfo(m.pos.x + sa * (m.hw + 0.8), m.pos.z + ca * (m.hw + 0.8), m.pos.y);
  if (colBad(m, C, m.pos.y, drop)) return false;
  const fy = C.y; C = colInfo(m.pos.x + sa * (m.hw + 2), m.pos.z + ca * (m.hw + 2), fy);
  return !colBad(m, C, fy, drop);
}
// nearest dry, reachable column around a walker that ended up in deep water / lava, or null
function findShore(m) {
  const fy = m.pos.y + 0.5;
  for (const r of [1.5, 3, 4.5, 6.5, 9, 12, 16]) {
    const n = r < 4 ? 8 : 12, a0 = rand(Math.PI * 2);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * Math.PI * 2, x = m.pos.x + Math.sin(a) * r, z = m.pos.z + Math.cos(a) * r, C = colInfo(x, z, fy);
      if (!C.wall && !C.fl && C.y > 0 && C.y <= fy + 2.5 && C.y > fy - 8) return { x, z };
      if (!C.wall && C.fl && !colBad(m, C, fy, 8)) return { x, z };
    }
  }
  return null;
}
// a dry spot to land on near (x, z): the spot itself, else the closest one back along the line from (fx, fz); null if none
function dryLanding(m, fx, fz, x, z, yHint) {
  for (let i = 0; i <= 8; i++) {
    const f = 1 - i / 8, px = fx + (x - fx) * f, pz = fz + (z - fz) * f, C = colInfo(px, pz, yHint + 4);
    if (C.y > 0 && !C.wall && !colBad(m, C, yHint + 4, 40)) return [px, C.y, pz];
  }
  return null;
}
// highest ground or water / lava surface at or below y (fliers hover over it)
function surfBelow(x, y, z) {
  const X = Math.floor(x), Z = Math.floor(z);
  for (let yy = Math.min(WH - 2, Math.floor(y)); yy > 0; yy--) { const b = world.get(X, yy, Z); if (b === B.WATER || b === B.LAVA || world.solid(X, yy, Z)) return yy + 1; }
  return 1;
}
// top of the water / lava at (x, y, z) when that spot is inside a fluid, else y
function fluidTop(x, y, z) { let yy = Math.floor(y); if (!fluidAt(x, yy, z)) return y; while (yy < WH - 1 && fluidAt(x, yy + 1, z)) yy++; return yy + 1; }
// steer a walker's wanted velocity (sx, sz): probes run ~4 times a second, in between the last turn is reused.
// Out of a lake / lava it heads for the nearest shore. Returns the speed to use; m.navStop when it has to wait.
function landNav(m, dt, sx, sz, spd) {
  const N = m.nav || (m.nav = { t: 0, rot: 0, side: Math.random() < 0.5 ? 1 : -1, stop: false, wet: false, shore: null, blockT: 0, wetT: 0 });
  N.t -= dt;
  if (N.t <= 0) {
    N.t = 0.22 + Math.random() * 0.08;
    N.wet = inBadFluid(m);
    if (N.wet) N.shore = findShore(m);
    else {
      N.shore = null; N.wetT = 0;
      if (Math.hypot(sx, sz) < 0.01) { N.stop = false; N.rot = 0; }
      else {
        const a0 = Math.atan2(sx, sz), drop = m.aggro ? 9 : 4, s = N.side; N.stop = true;
        for (const da of [0, s * 0.6, s * 1.2, s * 1.8, -s * 0.6, -s * 1.2, -s * 1.8]) if (stepOk(m, a0 + da, drop)) { N.stop = false; N.rot = da; if (da) N.side = Math.sign(da); break; }
      }
    }
  }
  if (N.wet) {
    N.wetT += dt;
    if (N.shore) { const dx = N.shore.x - m.pos.x, dz = N.shore.z - m.pos.z, l = Math.hypot(dx, dz) || 1, v = Math.max(2.6, (spd || 3) * 0.8); m.navX = dx / l * v; m.navZ = dz / l * v; m.tyaw = Math.atan2(dx, dz); }
    else { m.navX = sx * 0.3; m.navZ = sz * 0.3; }
    if (N.wetT > (N.shore ? 9 : 4)) { // cannot get out: big ones go home, small ones fade away
      N.wetT = 0; fx.burst(_b.set(m.pos.x, m.pos.y + 0.5, m.pos.z), m.def.color, 10, 3);
      if (m.big || m.bound) { const h = dryLanding(m, m.home.x, m.home.z, m.home.x, m.home.z, m.home.y) || [m.home.x, groundAt(m.home.x, m.home.y + 6, m.home.z), m.home.z]; m.pos.set(h[0], h[1] + 0.05, h[2]); m.vel.set(0, 0, 0); }
      else { removeMob(m); return 0; }
    }
    m.navStop = false; return 1;
  }
  m.navStop = N.stop;
  if (N.stop) { m.navX = m.navZ = 0; N.blockT += dt; return 0; }
  N.blockT = Math.max(0, N.blockT - dt * 0.5);
  const c = Math.cos(N.rot), sn = Math.sin(N.rot);
  m.navX = sx * c + sz * sn; m.navZ = -sx * sn + sz * c;
  return 1;
}
// per-frame guard against being shoved over the shore (knock-back, charges, spins): looks a little ahead when the
// probed block changes and cancels horizontal speed into deep water / lava
function edgeGuard(m) {
  const v = Math.hypot(m.vel.x, m.vel.z); if (v < 0.5) return;
  const d = m.hw + 0.45 + v * 0.05, x = m.pos.x + m.vel.x / v * d, z = m.pos.z + m.vel.z / v * d, k = Math.floor(x) * 4096 + Math.floor(z) + Math.floor(m.pos.y) * 1e8;
  if (k !== m.gk) { m.gk = k; const C = colInfo(x, z, m.pos.y); m.gbad = !C.wall && ((C.fl === B.WATER && C.dep >= 2 && !m.floorWalk) || (C.fl === B.LAVA && !lavaOk(m))); }
  if (m.gbad && !inBadFluid(m)) { m.vel.x = 0; m.vel.z = 0; if (m.act && m.act.k === 'charge' && m.act.t > (m.act.wu || 0)) m.act.t = Math.max(m.act.t, m.act.dur - 0.05); }
}
function hover(m, dt, sx, sz) {
  m.vel.x += (sx - m.vel.x) * Math.min(1, dt * 4); m.vel.z += (sz - m.vel.z) * Math.min(1, dt * 4);
  const lift = m.fly === 'float' ? 0.15 : m.big ? 2.8 : 2.2; // floaters are modelled at hover height
  const floor = Math.max(surfBelow(m.pos.x, Math.min(WH - 2, m.pos.y + (m.roofed ? 1 : 3)), m.pos.z), m.roofed ? 0 : SEA + 1) + lift;
  const g = (m.def.sky ? Math.max(floor, clamp(m.tgtY != null ? m.tgtY + 1.2 : m.home.y, 4, WH - 4)) : floor) + Math.sin(m.t * 2) * (m.fly === 'float' ? 0.25 : 0.4);
  m.vel.y = (g - m.pos.y) * 3;
  m.pos.addScaledVector(m.vel, dt);
}
// swimmers move in 3D under the surface: towards the hero's height, never out of the water
function swimMove(m, dt, sx, sz) {
  m.vel.x += (sx - m.vel.x) * Math.min(1, dt * 4); m.vel.z += (sz - m.vel.z) * Math.min(1, dt * 4);
  let ty = (m.tgtY != null ? m.tgtY + 0.4 : m.home.y) + Math.sin(m.t * 1.3) * 0.5;
  const floor = world.groundBelow(m.pos.x, m.pos.y + 1, m.pos.z) + 0.4;
  ty = Math.max(ty, floor);
  if (!fluidAt(m.pos.x, m.pos.y + m.h + 0.4, m.pos.z)) ty = Math.min(ty, m.pos.y - 0.6); // head out of the water: dive
  m.vel.y = clamp((ty - m.pos.y) * 2, -4.5, 4.5);
  moveBody(m, dt);
  if (!fluidAt(m.pos.x, m.pos.y + m.h * 0.5, m.pos.z) && m.pos.y > SEA - 1) m.pos.y -= dt * 3;
  if (m.pos.y < -5) { m.pos.copy(m.home); m.vel.set(0, 0, 0); }
}
function groundMove(m, dt, moving) {
  const wet = fluidAt(m.pos.x, m.pos.y + 0.4, m.pos.z), sink = wet === B.WATER && m.floorWalk; // floor walkers sink and walk the sea floor
  if (sink) m.vel.y = Math.max(-5, m.vel.y - 12 * dt);
  else if (wet) m.vel.y = 2.6; else m.vel.y = Math.max(-30, m.vel.y - gravity() * dt);
  edgeGuard(m);
  const hit = moveBody(m, dt);
  if (hit && m.onGround && moving && !m.burrow) m.vel.y = sink ? 6 : 8.6;
  else if (hit && wet && !sink && !m.burrow) m.vel.y = 7.5; // scramble up the bank
  if (moving && !m.burrow) unstickCheck(m, dt); else if (m.stk) m.stk.n = 0;
  if (m.pos.y < -5) { if (m.big) { m.pos.copy(m.home); m.pos.y += 2; m.vel.set(0, 0, 0); } else { m.hp = 0; removeMob(m); } }
}

// monsters that make no progress (under a bridge, against a slope too steep to hop) first jump and step
// sideways, then climb out to the surface above them, and finally give up (small ones fade, big ones go home)
// a big monster that cannot walk back to its den: a puff of smoke, and it stands on dry ground at home
function blinkHome(m) {
  fx.burst(_b.set(m.pos.x, m.pos.y + 1, m.pos.z), m.def.color, 14, 4);
  const h = dryLanding(m, m.home.x, m.home.z, m.home.x, m.home.z, m.home.y) || [m.home.x, groundAt(m.home.x, m.home.y + 6, m.home.z), m.home.z];
  m.pos.set(h[0], h[1] + 0.05, h[2]); m.vel.set(0, 0, 0); m.homing = 0; m.calmT = 1.5; m.tgtY = null;
  if (m.stk) m.stk.n = 0; if (m.nav) { m.nav.wetT = 0; m.nav.blockT = 0; }
  fx.burst(_b.set(m.pos.x, m.pos.y + 1, m.pos.z), m.def.color, 14, 4);
}
function unstickCheck(m, dt) {
  const k = m.stk || (m.stk = { t: 0, x: m.pos.x, z: m.pos.z, n: 0 });
  k.t += dt; if (k.t < 1.2) return;
  const moved = Math.hypot(m.pos.x - k.x, m.pos.z - k.z);
  k.t = 0; k.x = m.pos.x; k.z = m.pos.z;
  if (moved > 0.6) { k.n = 0; return; }
  k.n++;
  if (k.n <= 2) { if (m.onGround) m.vel.y = 8.6; m.sideT = 1.1; m.sideA = Math.random() < 0.5 ? -1 : 1; return; }
  const top = world.groundBelow(m.pos.x, WH - 3, m.pos.z);
  if (k.n === 3 && top > m.pos.y + 1.5) { // something solid overhead: come out on top of it
    fx.burst(_b.set(m.pos.x, m.pos.y + 0.5, m.pos.z), m.def.color, 8, 3); m.pos.y = top + 0.05; m.vel.set(0, 0, 0); k.n = 0; return;
  }
  if (k.n >= 5) {
    fx.burst(_b.set(m.pos.x, m.pos.y + 0.5, m.pos.z), m.def.color, 10, 3);
    if (m.big) blinkHome(m);
    else if (!m.bound) removeMob(m);
    else { m.pos.y = Math.max(m.pos.y, top + 0.05); k.n = 0; }
  }
}

// ---- spawning
function spawnMobs(dt) {
  MA.trackHero(P.pos, dt);
  spawnSpecial(dt);
  spawnT -= dt; if (spawnT > 0 || P.down) return;
  const night = nightF > 0.6; spawnT = night ? 0.7 : 1.1;
  // mini bosses wait at their dens
  for (let z = 0; z < ZONE_INFO.length; z++) {
    lairList(z).forEach((l, i) => {
      const key = z + '-' + i, code = i ? MINI1 : MINI0;
      if (!mobDef(z, code) || Math.hypot(l.x - P.pos.x, l.z - P.pos.z) > 42) return;
      if ((miniCd[key] || 0) > time && !((miniCd[key] - time) < 220 && peerNeedsMini(z, i, l))) return; // someone nearby still needs it for their story: refill after ~20 s
      if (mobs.some((m) => m.zone === z && m.code === code) || !leaderAt(l.x, l.z, 42)) return;
      const x = l.x + 0.5, zz = l.z + 0.5, d = mobDef(z, code);
      const m = makeMob(z, code, x, groundAt(x, Math.min(WH - 3, l.y + 5), zz) + (d.fly ? 2 : 0), zz, true, net.id + ':e' + (++mobSeq), null);
      m.aggro = false; m.home.set(x, l.y, zz); miniCd[key] = time + 20;
      m.maxHp = Math.round(m.maxHp * (1 + 0.7 * (partyNear(x, zz, 50) - 1))); m.hp = m.maxHp;
    });
  }
  if (specialKey()) return; // the special areas have their own monsters
  SPN.try++;
  let near = 0; for (const m of mobs) if (!m.big && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 48) near++;
  if (near >= (night ? 12 : 8)) { SPN.full++; return; }
  // a spot 16-30 blocks away; up to 4 tries to find one outside the city and towns (by the city walls most fall inside)
  // exploring (moving, nothing chasing): most spawns go ahead, so you walk into the monsters instead of leaving them behind
  chaseN = 0; for (const m of mobs) if (m.mine && m.aggro && !m.big && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 30) chaseN++;
  if (chaseN) lastChaseT = time;
  const chased = time - lastChaseT < MA.SPAWN.fleeT || MA.fleeing(time); // chased now, or was a moment ago: running away keeps working
  const ahead = !chased && MA.heroSpeed() > 2 && Math.random() < 0.65;
  let x = 0, z = 0, found = false;
  for (let k = 0; k < 4 && !found; k++) {
    const a = ahead ? MA.heroHeading() + rand(-0.9, 0.9) : rand(Math.PI * 2), d = ahead ? rand(22, MA.SPAWN.maxD + 4) : chased ? rand(20, 36) : rand(MA.SPAWN.minD, MA.SPAWN.maxD); // running away: further off, as before
    [x, z] = curZone === 7 ? drySpawn(P.pos.x + Math.sin(a) * d, P.pos.z + Math.cos(a) * d, P.pos.x, P.pos.z) : [P.pos.x + Math.sin(a) * d, P.pos.z + Math.cos(a) * d]; // Lava: onto dry ground
    found = !(x < 6 || z < 6 || x > WORLD - 6 || z > WORLD - 6 || inSafe(x, z));
  }
  if (!found) { SPN.safe++; return; }
  if (!MA.spawnAllowed(x, z, P.pos.x, P.pos.z, time, chased)) { SPN[MA.spawnWhy]++; return; } // not where a monster just gave up, not ahead of a running hero
  for (const o of others.values()) if (Math.hypot(o.pos.x - x, o.pos.z - z) < 12) { SPN.friend++; return; }
  const zone = world.zoneAt(x, z), zi = ZONE_INFO[zone], r = Math.random();
  const under = zi.underground || underground();
  let ti = (night || under) && zi.mobs[3] && r < 0.3 ? 3 : r < 0.4 ? 0 : r < 0.72 ? 1 : 2;
  if (!zi.mobs[ti] || (zi.mobs[ti].night && !night && !under)) ti = 0;
  let def = zi.mobs[ti];
  const sea = zone === 3 && world.sea; // the Sunken Sea: swimmers in the water, walkers on the floor
  if (sea && def.swim) { let n = 0; for (const m of mobs) if (m.swim && !m.big && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 48) n++; if (n >= 6) { ti = 0; def = zi.mobs[0]; } }
  const fly = !!def.fly;
  let y;
  const cf = world.caveFloor && underground() ? world.caveFloor(x, z) : -1;
  if (cf > 0) { y = cf + 1; if (world.get(Math.floor(x), y, Math.floor(z)) !== B.AIR || world.get(Math.floor(x), y + 1, Math.floor(z)) !== B.AIR) return; if (Math.abs(y - P.pos.y) > 10) return; if (fly) y += 2; }
  else {
    const sy = world.surfaceY(x, z); if (sy < 1) { SPN.ground++; return; }
    const above = world.get(Math.floor(x), sy + 1, Math.floor(z));
    y = sy + 1;
    if (sea && above === B.WATER && def.swim) y = Math.min(SEA - 2, sy + 1.5 + Math.random() * Math.max(0, SEA - 3.5 - sy));
    else if (fly) y = Math.max(sy, above === B.WATER || above === B.LAVA ? SEA + 2 : sy) + 2.5;
    else if (above !== B.AIR && !(sea && above === B.WATER)) { SPN.ground++; return; }
  }
  // level flow: the wilds get a little tougher (up to +2) the further they lie from the dimension's town
  const tw = zone > 0 && world.towns && world.towns[zone], kd = kindOf(ti);
  const flow = tw && kd === 'mob' ? Math.min(2, Math.floor(Math.hypot(x - tw.x, z - tw.z) / 140)) : 0;
  const nm = makeMob(zone, ti, x, y, z, true, net.id + ':' + (++mobSeq), null, flow ? { lvl: R.mobLevel(zone, kd, nightF > 0.6) + flow } : {});
  // friends close by: tougher monsters, so the quicker heroes do not finish every one before the others get there
  let fr = 0; for (const o of others.values()) if (isMate(o) && !o.gm && o.pos.distanceTo(P.pos) < 40) fr++;
  if (fr && nm) { nm.maxHp = Math.round(nm.maxHp * (1 + 0.25 * fr)); nm.hp = nm.maxHp; }
  if (nm && zone === 0 && huntOn()) { nm.maxHp = Math.max(1, Math.round(nm.maxHp * 0.5)); nm.hp = nm.maxHp; nm.dmg = Math.max(1, Math.round(nm.dmg * 0.35)); nm.easy = true; } // the first hunt: gentle monsters
  if (nm) SPN.ok++;
  UI.tip('mob');
}
// ---- the potion-only areas: their own monsters, and a titan waiting in each one's arena
const titanCd = {};
// a beaten guardian rests a little before a rematch (like mini bosses and titans), so rematches stay a treat, not the fastest XP and coin farm
const bossCd = {}, BOSS_REMATCH_CD = 150;
let specT = 0;
// which special area the hero is in (for the sky, anywhere above its islands' lowest level counts)
function specialKey(x = P.pos.x, y = P.pos.y, z = P.pos.z) {
  const S = world.special; if (!S) return null;
  if (world.specialAt) { const k = world.specialAt(x, y, z); if (k) return k; }
  const sk = S.sky;
  if (sk && Math.hypot(x - sk.x, z - sk.z) < sk.r && y > skyFloor() - 4) return 'sky';
  return null;
}
function skyFloor() { const sk = world.special && world.special.sky; if (!sk) return WH; if (sk.minY == null) sk.minY = Math.min(...(sk.islands || [sk.arena]).map((i) => i.y)); return sk.minY; }
// no building up to the Sky Isles, and no blocks inside any special area
function specialNoBuild(x, y, z) {
  const S = world.special; if (!S) return false;
  let no = !!(world.specialAt && world.specialAt(x + 0.5, y + 0.5, z + 0.5));
  const sk = S.sky; if (sk && Math.hypot(x - sk.x, z - sk.z) < sk.r + 30 && y > skyFloor() - 20) no = true;
  if (no) sayOnce('nobuild', 'The wind blows your blocks away here. Only a Cloudwalk Draught or flying wings get you up!', '#cfe8ff', 4);
  return no;
}
function spawnSpecial(dt) {
  specT -= dt; if (specT > 0 || P.down || !world.special) return; specT = 1.2;
  const k = specialKey(); if (!k) return;
  const a = world.special[k], zone = a.zone, sp = SPECIAL[zone]; if (!sp) return;
  // the titan wakes when a hero steps into its arena
  const ar = a.arena;
  if (ar && Math.hypot(P.pos.x - ar.x, P.pos.z - ar.z) < ar.r + 8 && Math.abs(P.pos.y - ar.y) < 16 && (titanCd[zone] || 0) < time
    && !mobs.some((m) => m.zone === zone && m.code === TITAN) && leaderAt(ar.x, ar.z, 45)) {
    const d = sp.boss, y = d.swim || d.fly ? ar.y + 3 : ar.y + 0.05;
    const m = makeMob(zone, TITAN, ar.x, y, ar.z, true, net.id + ':t' + (++mobSeq), null);
    m.home.set(ar.x, y, ar.z); m.aggro = true; titanCd[zone] = time + 30;
    m.maxHp = Math.round(m.maxHp * (1 + 0.7 * (partyNear(ar.x, ar.z, 50) - 1))); m.hp = m.maxHp;
    fx.ritual('bossArrive', { pos: m.pos, r: 7, color: d.accent }); sfx.boss(); shake = Math.max(shake, 0.6);
    bannerAll(d.name.split(',')[0] + ' awakens!', 'Titan of the ' + (a.name || 'deep'));
    return;
  }
  let near = 0; for (const m of mobs) if (m.zone === zone && m.code >= SPEC0 && m.code < TITAN && m.pos.distanceTo(P.pos) < 60) near++;
  if (near >= 6 || !a.spawns || !a.spawns.length) return;
  const opts = a.spawns.filter((p) => { const d = Math.hypot(p[0] - P.pos.x, p[2] - P.pos.z); return d > 12 && d < 45; });
  if (!opts.length) return;
  const p = opts[Math.random() * opts.length | 0];
  for (const o of others.values()) if (Math.hypot(o.pos.x - p[0], o.pos.z - p[2]) < 10) return;
  const code = SPEC0 + (Math.random() < 0.55 ? 0 : 1), m = makeMob(zone, code, p[0] + 0.5, p[1], p[2] + 0.5, true, net.id + ':' + (++mobSeq), null);
  m.home.set(p[0] + 0.5, p[1], p[2] + 0.5);
}
// is the hero under a roof of rock (inside the caves)?
function underground() { const sy = world.surfaceY(P.pos.x, P.pos.z); return curZone === 9 && P.pos.y < sy - 3; }

// ---- boss arenas and rituals
const rit = {}; // zone -> { lit: Set, wave, owner, totems, hinted }
const ritOf = (z) => rit[z] || (rit[z] = { lit: new Set(), wave: 0, owner: false, hinted: false, brkCd: 0 });
const bossIdx = (z) => questIdx((q) => q.type === 'boss' && q.zone === z);
function peerStepMax() { let s = P.step; for (const pid in net.peers) { const p = net.peers[pid]; if (p && num(p.q) > s) s = num(p.q); } return s; }
// null when this hero may call the guardian, otherwise lines explaining why not
function ritualBlock(z) {
  const s = quest[P.step], idx = bossIdx(z), zi = ZONE_INFO[z];
  if (mobs.some((m) => m.boss && m.zone === z)) return [];
  if (!(s && s.type === 'boss' && s.zone === z) && P.step <= idx && peerStepMax() <= idx) return ['A seal of light holds the guardian asleep.', 'Finish the story quests of this dimension first — check your quest book.'];
  if (P.step > idx && (bossCd[z] || 0) > time) return [`${zi.boss.name.split(',')[0]} is resting after your last fight.`, `Come back in about ${Math.max(1, Math.round((bossCd[z] - time) / 60))} minute${bossCd[z] - time > 90 ? 's' : ''} for a rematch.`];
  const im = zi.boss.immune;
  if (im && P.elems.every((e) => im.includes(e)) && others.size === 0) return [`${zi.boss.name.split(',')[0]} is immune to ${im.map((e) => ELEMENTS[e].name).join(' and ')} — the only element you know.`, 'Pass a temple trial to learn another element first. Temples are marked on your map.'];
  return null;
}
const NODE_ON = () => B.BRAZIER_ON ?? B.LAMP ?? B.GLOW;
const NODE_OFF = () => B.BRAZIER_OFF ?? B.STONE;
function setNode(n, on) { const id = on ? (n.on ?? NODE_ON()) : (n.off ?? NODE_OFF()); if (id !== undefined && n.y !== undefined) world.set(Math.floor(n.x), Math.floor(n.y), Math.floor(n.z), id); }
function resetRitual(z) {
  const r = ritOf(z), a = arenaOf(z);
  if (a && a.kind === 'light') for (const i of r.lit) if (a.nodes[i]) setNode(a.nodes[i], false);
  r.lit.clear(); r.wave = 0; r.owner = false; r.brkCd = time + 8;
}
function useNode(z, i) {
  const a = arenaOf(z), zi = ZONE_INFO[z], nm = (zi.boss.arena && zi.boss.arena.node) || 'altar', block = ritualBlock(z);
  if (block) { if (block.length) say(nm, block); return; }
  const r = ritOf(z), n = a.nodes[i], pos = [n.x + 0.5, n.y + 1, n.z + 0.5]; cev('bossCall', { zone: z });
  if (a.kind === 'light') {
    if (r.lit.has(i)) return;
    r.lit.add(i); setNode(n, true); fx.ritual('light', { pos }); sfx.level();
    net.send({ t: 'rit', z, k: 'light', i });
    toast(`${nm} lit (${r.lit.size}/${a.nodes.length})`, '#ffd75e', 'now');
    if (r.lit.size >= a.nodes.length) later(0.8, () => summonBoss(z));
  } else if (a.kind === 'waves') {
    if (r.wave) return;
    fx.ritual('bell', { pos, r: a.r }); sfx.boss(); r.owner = true; r.wave = 1; spawnWave(z); net.send({ t: 'rit', z, k: 'bell', x: pos[0], y: pos[1], zz: pos[2] });
  } else { // touch
    fx.ritual('bell', { pos, r: 8 }); summonBoss(z);
  }
}
function spawnWave(z) {
  const a = arenaOf(z), zi = ZONE_INFO[z], n = 3 + 2 * (partyNear(a.x, a.z, 50) - 1) + (ritOf(z).wave - 1);
  bannerAll(`Wave ${ritOf(z).wave} of 2`, 'Defend the arena!');
  for (let i = 0; i < n; i++) {
    const ang = i / n * Math.PI * 2 + rand(0.4), d = a.r * 0.8, x = a.x + Math.sin(ang) * d, zz = a.z + Math.cos(ang) * d, code = i % 3, def = zi.mobs[code];
    const m = makeMob(z, code, x, groundAt(x, a.y + 6, zz) + (def.fly ? 2 : 0), zz, true, net.id + ':w' + (++mobSeq), null, { ritual: z });
    m.aggro = true; fx.mobFx('summon', { pos: m.pos });
  }
}
function waveCheck(z) {
  const r = ritOf(z); if (!r.owner || !r.wave || r.wave >= 3) return;
  if (mobs.some((m) => m.mine && m.ritual === z && m.kind === 'mob')) return;
  if (r.wave < 2) { r.wave++; later(1.5, () => spawnWave(z)); } else { r.wave = 3; later(1.2, () => summonBoss(z)); }
}
// "break" arenas: corrupted roots, ice seals or void anchors rise when a hero arrives; break them all to wake the guardian
function updateArenas() {
  for (let z = 0; z < ZONE_INFO.length; z++) {
    const a = arenaOf(z); if (!a) continue;
    const d = Math.hypot(P.pos.x - a.x, P.pos.z - a.z);
    // a waves ritual whose monsters are gone without being beaten (the hero fell or ran, a monster was lost) would hide the
    // gong / bell for good: start the next wave if the hero is still there, otherwise put the ritual back after a moment
    const rw = rit[z];
    if (a.kind === 'waves' && rw && rw.wave && !mobs.some((m) => m.boss && m.zone === z)) {
      const alive = mobs.some((m) => (m.ritual === z && m.kind === 'mob') || (!m.mine && Math.hypot(m.pos.x - a.x, m.pos.z - a.z) < a.r + 20));
      if (alive) rw.stallT = 0;
      else if (!rw.stallT) rw.stallT = time; // (the next wave or the guardian may already be on its way)
      else if (rw.owner && rw.wave < 3 && d < a.r + 16 && !P.down) { if (time - rw.stallT > 3) { rw.stallT = time; waveCheck(z); } }
      else if (time - rw.stallT > 10) { rw.stallT = 0; resetRitual(z); }
    }
    // lit braziers with no guardian (the hero who lit them left, or gave up): go dark again after 2 minutes
    if (a.kind === 'light' && rw && rw.lit.size && !mobs.some((m) => m.boss && m.zone === z)) { if (!rw.litT) rw.litT = time; else if (time - rw.litT > 120) { rw.litT = 0; resetRitual(z); } }
    else if (rw) rw.litT = 0;
    if (d > a.r + 16) continue;
    const r = ritOf(z);
    if (!r.hinted && d < a.r + 6 && !ritualBlock(z)) { r.hinted = true; const ar = ZONE_INFO[z].boss.arena; if (ar) toast(`${ar.name}: ${ar.text}`, '#ffd75e', 'now'); }
    if (a.kind !== 'break' || r.brkCd > time || ritualBlock(z)) continue;
    if (mobs.some((m) => m.zone === z && (m.code === TOTEM || m.code === BOSS)) || !leaderAt(a.x, a.z, a.r + 16)) continue;
    r.brkCd = time + 6;
    for (const n of a.nodes) {
      const m = makeMob(z, TOTEM, n.x + 0.5, groundAt(n.x + 0.5, n.y + 4, n.z + 0.5), n.z + 0.5, true, net.id + ':t' + (++mobSeq), null, { ritual: z });
      m.home.set(a.x, a.y, a.z); m.aggro = true;
    }
  }
}
function totemBroken(m) {
  const a = arenaOf(m.zone); fx.ritual('break', { pos: [m.pos.x, m.pos.y + 1, m.pos.z], to: a ? [a.x, a.y + 1, a.z] : undefined });
  const left = mobs.filter((o) => o.zone === m.zone && o.code === TOTEM).length;
  if (left === 0) later(1, () => summonBoss(m.zone)); else bannerAll(`${m.name} broken`, `${left} left`);
}
function summonBoss(zone) {
  const a = arenaOf(zone); if (!a) return;
  for (const m of mobs) if (m.boss && m.zone === zone) return;
  cev('bossSpawn', { zone });
  const sp = a.spawn || [a.x + 5, a.y + 1, a.z + 5], def = mobDef(zone, BOSS);
  const gy = groundAt(sp[0], sp[1] + 4, sp[2]), by = gy > 1 && Math.abs(gy - sp[1]) < 8 ? gy : sp[1]; // the ground may not be loaded yet
  const m = makeMob(zone, BOSS, sp[0], by + (def.fly ? 2.5 : 0), sp[2], true, net.id + ':b' + (++mobSeq), null);
  const rematch = P.step > bossIdx(zone), n = partyNear(a.x, a.z, 50);
  m.maxHp = Math.round(m.maxHp * (1 + 0.8 * (n - 1)) * (rematch && n > 1 ? 1.25 : 1)); m.hp = m.maxHp; m.home.set(a.x, a.y, a.z);
  sfx.boss(); stinger('boss_appear'); banner(m.name, rematch ? 'returns for a rematch!' : 'has awakened!'); shake = 0.8;
  fx.ritual('bossArrive', { pos: m.pos, r: 6, color: m.def.accent || 0xb44cff });
  net.send({ t: 'boss', n: m.name, s: rematch ? 'returns for a rematch!' : 'has awakened!', x: r2(m.pos.x), y: r2(m.pos.y), z: r2(m.pos.z), c: m.def.accent || 0xb44cff });
}
function summonAvatar(e) {
  const t = world.temples[e], code = AVATAR + ELEM_ORDER.indexOf(e);
  if (mobs.some((m) => m.code === code)) return;
  const m = makeMob(t.zone, code, t.x + 4.5, t.y + 1, t.z + 4.5, true, net.id + ':a' + (++mobSeq), null, { lvl: Math.max(AVATARS[e].lvl, Math.min(P.level, AVATARS[e].lvl + 6)) });
  m.maxHp = Math.round(m.maxHp * (1 + 0.8 * (partyNear(t.x, t.z, 50) - 1))); m.hp = m.maxHp; m.home.set(t.x, t.y, t.z);
  sfx.boss(); stinger('boss_appear'); banner(m.name, 'The trial begins!'); shake = 0.6; fx.pillar(m.pos.x, m.pos.y, m.pos.z, 2.5, elemColor(e), 26);
  net.send({ t: 'boss', n: m.name, s: 'The trial begins!', x: r2(m.pos.x), y: r2(m.pos.y), z: r2(m.pos.z), c: elemColor(e) });
}
function ritEvent(d) {
  const z = num(d.z, -1) | 0, a = arenaOf(z); if (!a) return;
  const r = ritOf(z);
  if (d.k === 'light') { const i = num(d.i, -1) | 0; if (a.nodes[i] && !r.lit.has(i)) { r.lit.add(i); setNode(a.nodes[i], true); fx.ritual('light', { pos: [a.nodes[i].x + 0.5, a.nodes[i].y + 1, a.nodes[i].z + 0.5] }); } }
  else if (d.k === 'bell') { fx.ritual('bell', { pos: [num(d.x), num(d.y), num(d.zz)], r: a.r }); r.wave = 1; }
  else if (d.k === 'reset') resetRitual(z);
}

// ---- Storm Rifts (party only): three waves of the dimension's monsters, then a Rift Horror
let rift = null; // { z, x, y, zz, wave, owner, t, fx }
const riftOf = (z) => world.rifts && world.rifts[z];
function openRift(z) {
  const s = riftOf(z);
  if (rift) return;
  if (partyNear(s.x, s.z, 24) < 2) { say('Rift Stone', ['The stone crackles with storm light, but it will not open for one hero alone.', 'Two or more heroes must stand here together. Invite a friend from Menu > Players & party, then come back.']); UI.tip('rift'); return; }
  if (P.level < D.zoneLevel(z) - 6) { say('Rift Stone', [`The storm beyond is fierce — level ${D.zoneLevel(z)} or more is wise.`]); }
  riftEvent({ t: 'rift', z, s: 'open' }); net.send({ t: 'rift', z, s: 'open' });
  rift.owner = true; rift.t = 0; later(3, () => nextRiftWave());
}
function nextRiftWave() {
  if (!rift || !rift.owner) return;
  const s = riftOf(rift.z), zi = ZONE_INFO[rift.z];
  rift.wave++;
  if (rift.wave <= 3) {
    const n = 3 + 2 * (partyNear(s.x, s.z, 40) - 1) + rift.wave;
    bannerAll(`Storm Rift — wave ${rift.wave} of 3`, 'Hold the stone together!');
    fx.party('wave', { pos: [s.x + 0.5, s.y + 1, s.z + 0.5], r: 10, n: rift.wave });
    for (let i = 0; i < n; i++) {
      const ang = rand(Math.PI * 2), d = rand(6, 11), x = s.x + Math.sin(ang) * d, zz = s.z + Math.cos(ang) * d, code = (i + rift.wave) % 4, def = zi.mobs[code] || zi.mobs[0];
      const m = makeMob(rift.z, zi.mobs[code] ? code : 0, x, groundAt(x, s.y + 6, zz) + (def.fly ? 2 : 0), zz, true, net.id + ':r' + (++mobSeq), null, { rift: true, lvl: R.mobLevel(rift.z, 'mob', true) + 2 });
      m.aggro = true; fx.mobFx('summon', { pos: m.pos });
    }
  } else {
    bannerAll('A Rift Horror tears through!', 'Defeat it together');
    const m = makeMob(rift.z, HORROR, s.x + 0.5, s.y + 3, s.z + 0.5, true, net.id + ':h' + (++mobSeq), null);
    m.maxHp = Math.round(m.maxHp * (1 + 0.7 * (partyNear(s.x, s.z, 40) - 1))); m.hp = m.maxHp; m.home.set(s.x, s.y, s.z); m.rift = true; m.bound = true;
    fx.ritual('bossArrive', { pos: m.pos, r: 6, color: 0x9a6aff });
  }
}
function riftCheck() {
  if (!rift || !rift.owner || rift.wave > 3) return;
  if (mobs.some((m) => m.mine && m.rift && m.kind === 'mob')) return;
  later(1.5, () => nextRiftWave());
}
function riftEvent(d, from) {
  const z = num(d.z, -1) | 0, s = riftOf(z); if (!s) return;
  if (d.s === 'open') {
    if (rift && rift.fx) rift.fx.stop();
    rift = { z, wave: 0, owner: false, t: 0, by: from != null ? String(from) : null, gone: 0, fx: fx.party('riftOpen', { pos: [s.x + 0.5, s.y + 1, s.z + 0.5], r: 8 }) };
    if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 60) { banner('The Storm Rift opens!', 'Stay together — the storm is coming'); sfx.boss(); }
  } else if (d.s === 'close') closeRift(d.ok);
}
function closeRift(ok) {
  if (!rift) return;
  const s = riftOf(rift.z); if (rift.fx) rift.fx.stop();
  if (s) fx.party('riftClose', { pos: [s.x + 0.5, s.y + 1, s.z + 0.5] });
  if (!ok && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 60) toast('The Storm Rift collapses.', '#ffb0a0', 'now');
  if (rift.owner) for (const m of mobs.slice()) if (m.mine && m.rift) removeMob(m);
  rift = null;
}
function riftReward(z) {
  const s = riftOf(z);
  if (s && Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 60) {
    const day = dayKey(), full = P.riftDay[z] !== day; P.riftDay[z] = day;
    stinger('shard'); banner('Storm Rift sealed!', full ? 'Rift treasure for every hero' : 'The rift gave up a little more');
    announce(R.grant(P, R.riftLoot(P, z, full), ST), 'Rift treasure');
    partyTick('rifts'); partyTick('riftZones', z); saveGame();
  }
  if (rift && rift.owner) net.send({ t: 'rift', z, s: 'close', ok: 1 });
  closeRift(true);
}
function updateRift(dt) {
  if (!rift) return;
  rift.t += dt;
  if (!rift.owner) { // the hero who opened it left the game: the storm dies down instead of hanging in the air for ever
    rift.gone = rift.by && !net.peers[rift.by] ? rift.gone + dt : 0;
    if (rift.gone > 6) closeRift(false);
    return;
  }
  const s = riftOf(rift.z);
  if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) > 70 || rift.t > 420) { net.send({ t: 'rift', z: rift.z, s: 'close' }); closeRift(false); }
}

// ---- Twin Seal vaults (party only): two heroes on the two rune plates open the door
const vaultState = {}; // zone -> { open: until time, saved: [[x,y,z,id]], hint }
let vaultT = 0;
function onPlate(p, pl) { return Math.hypot(p.x - (pl[0] + 0.5), p.z - (pl[2] + 0.5)) < 1.1 && Math.abs(p.y - (pl[1] + 1)) < 1.6; }
function updateVaults(dt) {
  vaultT -= dt; if (vaultT > 0 || !world.vaults) return; vaultT = 0.25;
  for (const z in world.vaults) {
    const v = world.vaults[z]; if (!v || !v.plates) continue;
    if (Math.hypot(P.pos.x - v.x, P.pos.z - v.z) > 40) continue;
    const st = vaultState[z] || (vaultState[z] = { open: 0, saved: null, hint: 0 });
    const ps = [P.pos, ...[...others.values()].filter((o) => !o.down).map((o) => o.pos)];
    const on = v.plates.map((pl) => ps.findIndex((p) => onPlate(p, pl)));
    if (st.open > time) { if (ps.some((p) => Math.hypot(p.x - v.x, p.z - v.z) < 6)) st.open = Math.max(st.open, time + 10); }
    else if (st.saved) { for (const [x, y, zz, id] of st.saved) world.set(x, y, zz, id); st.saved = null; }
    if (on[0] >= 0 && on[1] >= 0 && on[0] !== on[1] && !st.saved) {
      st.saved = v.door.map(([x, y, zz]) => [x, y, zz, world.get(x, y, zz)]); for (const [x, y, zz] of v.door) world.set(x, y, zz, B.AIR);
      st.open = time + 60; const c = v.door[0];
      fx.party('vaultOpen', { pos: [c[0] + 0.5, c[1] + 1, c[2] + 0.5] }); sfx.level(); banner('The Twin Seal opens!', 'Teamwork unlocks the vault');
    } else if ((on[0] === 0 || on[1] === 0) && !st.saved && time > st.hint) {
      st.hint = time + 20; toast(others.size ? 'A Twin Seal! A friend must stand on the other rune plate at the same time.' : 'A Twin Seal: it needs two heroes, one on each rune plate. Bring a friend!', '#9fe0ff'); UI.tip('vault');
    }
  }
}
function openVaultChest(z) {
  if (P.vaults[z]) { say('Vault chest', ['Empty — you already took this vault\'s treasure.']); return; }
  const v = world.vaults[z]; P.vaults[z] = 1; Sfx.play('chest_open'); stinger('chest'); fx.loot(new V3(v.chest.x + 0.5, v.chest.y + 1, v.chest.z + 0.5), 3);
  announce(R.grant(P, R.vaultLoot(P, +z), ST), 'Twin Seal treasure!'); partyTick('vaults'); saveGame();
}

// ---- map mechanics: ice, quicksand, bounce caps, wind vents, webs, geysers, warp prisms, low gravity
const gravity = () => (curZone === 8 ? 15 : 26);
let warpCd = 0, geyT = 0;
const blockAt = (x, y, z) => world.get(Math.floor(x), Math.floor(y), Math.floor(z));
function terrainUnder() {
  const under = blockAt(P.pos.x, P.pos.y - 0.08, P.pos.z), body = blockAt(P.pos.x, P.pos.y + 0.4, P.pos.z);
  return { under, body };
}
function updateMechanics(dt) {
  const { under, body } = terrainUnder(); const T = { acc: 1, spd: 1, jump: 1 };
  if (B.ICE !== undefined && under === B.ICE && P.onGround) { T.acc = gear('grip') ? 1 : 0.12; T.spd = 1.15; }
  if (B.QUICKSAND !== undefined && (under === B.QUICKSAND || body === B.QUICKSAND) && !gear('sand')) { T.spd = 0.45; T.jump = 0.7; UI.tip('quicksand'); }
  if (B.WEB !== undefined && body === B.WEB) { T.spd = 0.35; T.jump = 0.5; }
  if (B.BOUNCE !== undefined && under === B.BOUNCE && P.onGround && P.vel.y <= 0.1) { P.vel.y = 15.5; sfx.jump(); fx.ritual('bounce', { pos: P.pos }); UI.tip('bounce'); }
  if (B.VENT !== undefined && (under === B.VENT || blockAt(P.pos.x, P.pos.y - 1.1, P.pos.z) === B.VENT)) { P.vel.y = Math.max(P.vel.y, 17); P.jumps = 0; if (Math.random() < 0.2) fx.ritual('vent', { pos: P.pos }); }
  // warp prisms
  warpCd -= dt;
  if (world.warps && warpCd <= 0) for (const w of world.warps) {
    for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) {
      if (Math.hypot(P.pos.x - (a[0] + 0.5), P.pos.z - (a[2] + 0.5)) < 0.9 && Math.abs(P.pos.y - (a[1] + 1)) < 1.6) {
        warpCd = 2; fx.ritual('warp', { a: [a[0] + 0.5, a[1] + 1, a[2] + 0.5], b: [b[0] + 0.5, b[1] + 1, b[2] + 0.5] }); flash();
        teleport(b[0] + 1.7, b[1] + 1, b[2] + 0.5); sfx.level(); UI.tip('warp'); return T;
      }
    }
  }
  // lava geysers: everyone sees the same rhythm (wall clock), each 11 s, warning 1.6 s before
  geyT -= dt;
  if (world.geysers && curZone === 7) {
    const now = Date.now() / 1000;
    world.geysers.forEach((g, i) => {
      if (Math.hypot(P.pos.x - g.x, P.pos.z - g.z) > 45) return;
      const ph = (now + i * 3.7) % 11, prev = (now - dt + i * 3.7) % 11;
      if (prev < 9.4 && ph >= 9.4) fx.ritual('geyser', { pos: [g.x + 0.5, g.y + 1, g.z + 0.5], dur: 1.4, warn: 1.6 });
      if (prev > ph) { // erupts
        if (Math.hypot(P.pos.x - (g.x + 0.5), P.pos.z - (g.z + 0.5)) < 1.8 && Math.abs(P.pos.y - (g.y + 1)) < 2.5) { P.vel.y = 19; hurtPlayer(P.maxHp * 0.06, null, 'fire', 'burn'); }
      }
    });
  }
  return T;
}
// ---- the Lava dimension (docs/WORLD_V6.md 4 and 20): eruption debris (js/hazards/eruption.js) and the lava bounce
const eruptions = new Eruptions({ scene, world, fx, P, B, sfx: (n, o) => Sfx.play(n, o), hurt: (d) => envHurt(d, 'heat'), heat: () => heatProof(),
  active: () => mode === 'play' && curZone === 7 && !P.down && !specialKey() && !arenaOn(), calm: () => !hudBoss && !(rit[7] && rit[7].wave > 0),
  downed: () => [...others.values()].filter((o) => o.down).map((o) => [o.pos.x, o.pos.z]), toast: (m, c) => toast(m, c, 'now'), shake: (v) => { shake = Math.max(shake, v); }, tip: (k) => UI.tip(k),
  float: (t, c) => floatText(_a.set(P.pos.x, P.pos.y + 2.1, P.pos.z), t, c) });
const lavaGuard = new LavaGuard({ P, world, B, fx, heat: () => heatProof(), hurt: (d) => envHurt(d, 'heat'), sfx: (n, o) => Sfx.play(n, o), say: (k, m, c) => sayOnce(k, m, c, 30),
  burn: (t, d) => { P.deb.burn = Math.max(P.deb.burn, t); P.deb.burnD = Math.max(P.deb.burnD || 0, d); }, teleport: (x, y, z) => { if (P.riding) dismount(); P.pos.set(x, y, z); P.vel.set(0, 0, 0); },
  fallback: () => { const w = respawnSpot(); teleport(w.x, w.y, w.z); return [w.x, w.y, w.z]; } });

// ------------------------------------------------------------ other players (co-op)
const others = new Map(), helped = new Set(); // mob ids I hit: their kills give me credit
// ---- potion auras: every active potion shows on the hero (auras.js), and other players see yours
const AURA_LIST = ['heal_regen', 'atk', 'guard', 'speed', 'cdr', 'crit', 'lifesteal', 'xp', 'coin', 'elem', 'phoenix', 'breath', 'fly', 'heat'];
const auras = new Auras(scene);
function myAuras() {
  const l = [];
  for (const b of P.buffs) if (b.t > 0) l.push({ k: b.k === 'regen' ? 'heal_regen' : b.k, left: b.t, total: b.d || b.t, elem: P.elem });
  for (const k in effects) if (effects[k] > 0) l.push({ k, left: effects[k], total: effTotal[k] || effects[k] });
  return l;
}
const auraCode = (l) => l.map((a) => [AURA_LIST.indexOf(a.k), Math.ceil(a.left), Math.ceil(a.total)]).filter((a) => a[0] >= 0);
const auraFrom = (v) => (Array.isArray(v) ? v.slice(0, 16) : []).filter((a) => Array.isArray(a) && AURA_LIST[a[0]]).map((a) => ({ k: AURA_LIST[a[0]], left: clamp(num(a[1]), 0, 7200), total: clamp(num(a[2]), 1, 7200) }));
function updateAuras(dt) {
  if (mode === 'play' && P.model) auras.set(P.model, P.down ? [] : myAuras());
  for (const o of others.values()) if (o.model) auras.set(o.model, o.down ? [] : o.fx || []);
  auras.update(dt, time);
}
const num = (v, d = 0) => (typeof v === 'number' && isFinite(v) ? v : d);
function peerLook(lk) {
  lk = Array.isArray(lk) ? lk : [];
  const gr = Array.isArray(lk[8]) ? R.gearLook(lk[8].slice(0, 4).map((i) => D.GEAR_NET[(num(i) | 0) - 1] || '')) : undefined; // visible gear (older clients: none sent)
  return { wTier: clamp(num(lk[0]) | 0, 0, 9), wEnh: clamp(num(lk[1]) | 0, 0, 10), aTier: clamp(num(lk[2], -1) | 0, -1, 9), elem: ELEM_ORDER[lk[3]] || 'none', harmony: !!lk[4], wGuardian: !!lk[5], aStyle: lk[6] ? 'g' : 'm', aEnh: 0, style: MD.styleFrom(lk[7]), gear: gr };
}
const gearNet = () => D.GEAR_SLOTS.map((sl) => (P.equip[sl] ? D.GEAR_NET.indexOf(P.equip[sl].id) + 1 : 0));
const wingBits = () => (WST.air ? 1 : 0) | (WST.fly ? 2 : 0) | (WST.glide ? 4 : 0) | (WING.beat > 0.5 ? 8 : 0) | (WST.wet ? 16 : 0);
function syncPeers() {
  const seenMobs = new Set();
  for (const pid in net.peers) {
    const s = net.peers[pid]; if (!s || !HEROES[s.h]) continue;
    let o = others.get(pid);
    if (!o) { o = { pid, hero: null, model: null, tag: null, pos: new V3(num(s.x), num(s.y), num(s.z)), tgt: new V3(), yaw: 0, tyaw: 0, atkT: 0, ac: s.ac, t: 0, lk: '', mount: null, mk: '' }; others.set(pid, o); }
    const lk = JSON.stringify(s.lk || []), nm = String(s.n || 'Hero').slice(0, 12);
    if (o.hero !== s.h || o.name !== nm || o.lk !== lk) {
      if (o.model) { scene.remove(o.model); skyFx.removeBlob(o.model); }
      o.hero = s.h; o.name = nm; o.lk = lk; o.harm = peerLook(s.lk).harmony; o.model = heroModel(s.h, peerLook(s.lk)); o.tag = nameSprite(nm, '#9fe0ff'); o.tag.position.y = 2.4; o.model.add(o.tag); skyFx.prepare(o.model); skyFx.addBlob(o.model, 0.45); scene.add(o.model);
    }
    const mk = typeof s.mt === 'string' && ITEMS['mount_' + s.mt] ? s.mt : '';
    if (mk !== o.mk) { o.mk = mk; if (o.mount) scene.remove(o.mount); o.mount = mk && MD.mountModel ? MD.mountModel(mk) : null; if (o.mount) { skyFx.prepare(o.mount); scene.add(o.mount); } }
    { const b = num(s.wb) | 0, ws = o.wst || (o.wst = { air: 0, fly: 0, glide: 0, beat: 0 }); ws.air = b & 1; ws.fly = (b >> 1) & 1; ws.glide = (b >> 2) & 1; if (b & 8 && !(o.wb & 8)) ws.beat = 1; ws.wet = (b >> 4) & 1; o.wb = b; if (o.model) o.model.userData.wst = ws; }
    o.fx = auraFrom(s.fx); o.tgt.set(num(s.x), num(s.y), num(s.z)); o.tyaw = num(s.w); o.hp = num(s.hp); o.mh = num(s.mh, 1); o.lv = num(s.lv, 1); o.q = num(s.q, -1); o.gm = !!s.gm; o.pf = typeof s.pf === 'string' || typeof s.pf === 'number' ? String(s.pf).slice(0, 40) : ''; o.moving = !!s.mv; o.down = !!s.dn; o.el = ELEM_ORDER[s.el] || ''; o.petK = Array.isArray(s.pt) && COMP[s.pt[0]] ? s.pt[0] : ''; o.petS = Array.isArray(s.pt) ? clamp(num(s.pt[1]) | 0, 0, 2) : 0; o.petF = Array.isArray(s.pt) && s.pt[2] === 1 && !!FORM_INFO[o.petK]; o.petA = Array.isArray(s.pt) ? clamp(num(s.pt[3]) | 0, 0, 6) : 0;
    FAIR.peerSync(o, s);
    if (o.pos.distanceTo(o.tgt) > 20) o.pos.copy(o.tgt);
    if (s.ac !== o.ac) { o.ac = s.ac; o.atkT = 1; peerSwing(o, s); }
    // shared quest progress
    if (mode === 'play') {
      // live progress (one step) is shared by everyone; a bigger catch-up only flows from the party's host
      if (!isMatePid(pid) || o.gm || account.test) { /* only party members share quest progress; the game master's story stays apart */ }
      else if (s.q === P.step + 1) { if (o.tgt.distanceTo(P.pos) < 80) adoptStep(s.q); } // only when the friend is close: you were there for it
      else if (s.q > P.step && s.ho && !net.host) askCatchUp(s.q); // a bigger jump: ask first, so a younger player's story isn't skipped silently
      else if (s.q === P.step && s.kc > P.kc && quest[P.step] && quest[P.step].type === 'kill') { P.kc = s.kc; if (P.kc >= quest[P.step].n) advance(); }
    }
    for (const a of Array.isArray(s.m) ? s.m : []) {
      if (!Array.isArray(a) || !mobDef(a[1], a[2])) continue;
      seenMobs.add(a[0]);
      let m = mobById.get(a[0]);
      if (!m) m = makeMob(a[1], a[2], num(a[3]), num(a[4]), num(a[5]), false, a[0], pid, { lvl: clamp(num(a[10], 1) | 0, 1, 120), elem: ELEM_ORDER[a[11]] || 'none' });
      m.tgt.set(num(a[3]), num(a[4]), num(a[5])); m.tyaw = num(a[6]); m.hp = num(a[7]); m.maxHp = num(a[8], 1); m.anim = num(a[9]) | 0; m.wind = (m.anim & 2) ? 0.2 : 0;
      m.chillT = (m.anim & 8) ? 1 : 0; if (ELEM_ORDER[a[11]] && m.elem !== ELEM_ORDER[a[11]]) m.elem = ELEM_ORDER[a[11]];
    }
  }
  for (const m of mobs.slice()) if (!m.mine && !seenMobs.has(m.id)) removeMob(m);
  for (const [pid, o] of others) if (!net.peers[pid]) { removePeerPet(o); if (o.model) { scene.remove(o.model); skyFx.removeBlob(o.model); } if (o.mount) scene.remove(o.mount); others.delete(pid); }
}
// level auras: mine follows P.level / known elements / Awakened; other heroes use their synced level, element and harmony flag
function updateLevelAuras(dt) {
  if (mode === 'play' && P.model) levelAura.set('me', P.model, P.level, P.elems, ST.awakened); else levelAura.forget('me');
  for (const [pid, o] of others) if (o.model) levelAura.set('p' + pid, o.model, o.lv || 1, o.el ? [o.el] : [], !!o.harm);
  levelAura.update(dt, renderer);
}
function updateOthers(dt) {
  for (const o of others.values()) {
    if (!o.model) continue;
    o.t += dt * (o.moving ? 1 : 0.3); if (o.stopT > 0) o.stopT -= dt; else { o.atkT = Math.max(0, o.atkT - dt * (o.atkRate || 3.4)); if (o.atkT <= 0) o.atkRate = 0; }
    o.pos.lerp(o.tgt, Math.min(1, dt * 10)); o.yaw += Math.atan2(Math.sin(o.tyaw - o.yaw), Math.cos(o.tyaw - o.yaw)) * Math.min(1, dt * 10);
    const up = o.mount ? (o.mount.userData.seatY || 1) : 0;
    o.model.position.copy(o.pos); o.model.position.y += up; o.model.rotation.y = o.yaw + Math.PI; o.model.rotation.x = o.down ? -1.4 : 0;
    if (o.tag) o.tag.visible = camera.position.distanceToSquared(o.pos) > 20; // a name tag right next to the camera fills the screen
    if (o.down) o.model.position.y += 0.3;
    if (o.mount) { o.mount.position.copy(o.pos); o.mount.rotation.y = o.yaw + Math.PI; if (o.mount.userData.anim) o.mount.userData.anim(o.t, o.moving); }
    if (o.wst) o.wst.beat = Math.max(0, o.wst.beat - dt * 2.2);
    animateHumanoid(o.model, o.t, o.moving && !o.down, o.atkT, !!(o.wst && o.wst.fly), { mounted: !!o.mount, strike: o.atkRate ? FEEL.contact : 0, busy: o.down || !!o.fEm || !!o.fRide || !!(o.wst && o.wst.wet) }); weaponMotes(o.model, dt, o.el);
    FAIR.peerPose(o, dt);
  }
}
function netState() {
  const m = [];
  for (const x of mobs) if (x.mine) m.push([x.id, x.zone, x.code, r2(x.pos.x), r2(x.pos.y), r2(x.pos.z), r2(x.yaw), Math.max(0, Math.round(x.hp)), x.maxHp, x.anim, x.lvl, ELEM_ORDER.indexOf(x.elem)]);
  const L = ST.look;
  return { n: P.name, h: P.hero, x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z), w: r2(P.yaw), hp: Math.round(P.hp), mh: P.maxHp, lv: P.level, mv: P.moving ? 1 : 0, ac: P.atkCount, dn: P.down ? 1 : 0,
    q: P.step, kc: P.kc, ho: net.host ? 1 : 0, gm: account.test ? 1 : 0, pf: net.party && String(net.party.leader) === String(net.id) && focusSet != null ? focusSet : '', zn: curZone, pt: P.pet && P.pet.out ? [P.pet.kind, R.petStageOf(P), syn.on ? 1 : 0, PS.petAuraTier(P.pet.lvl), ...['collar', 'charm'].map((k) => (P.pet.gear && P.pet.gear[k] && ITEMS[P.pet.gear[k].id] ? (ITEMS[P.pet.gear[k].id].rarity | 0) + 1 : 0))] : 0, el: ELEM_ORDER.indexOf(P.elem), mt: P.riding ? P.mount : 0,
    lk: [L.wTier, L.wEnh, L.aTier, ELEM_ORDER.indexOf(L.elem), L.harmony ? 1 : 0, L.wGuardian ? 1 : 0, L.aStyle === 'g' ? 1 : 0, MD.styleCode(L.style), gearNet()], wb: wingBits(), fx: auraCode(myAuras()), m, ...FAIR.netState() };
}
function onNetEvents(list) {
  for (const { d, f, g } of list) {
    if (!d) continue;
    try { if (g === 1) gmEvent(d); else netEvent(d, f); } catch (e) { /* ignore malformed party events */ }
  }
}
// Game master commands. They come only from the server (server/gm.php puts them in the realm, marked g:1, for a game
// master session); api.php drops any player-sent event whose type starts with 'gm', so they cannot be forged.
function gmEvent(d) {
  if (mode !== 'play' || resetting) return;
  const by = 'The game master';
  switch (d.t) {
    case 'gmtp': {
      const x = clamp(num(d.x, P.pos.x), 1, WORLD - 1), z = clamp(num(d.z, P.pos.z), 1, WORLD - 1), y = clamp(num(d.y, WH - 3), 1, WH - 3);
      if (modal && modal !== 'ui') closeModal(); else if (UI.isOpen()) UI.close();
      if (P.down) { P.down = false; show('downed', false); P.hp = Math.max(1, Math.round(P.maxHp * 0.5)); }
      flash(); teleport(x, y, z); P.safeT = Math.max(P.safeT, 3); sfx.level();
      toast(`${by} moved you!`, '#c8a8ff', 'now'); saveGame(true); break;
    }
    case 'gmheal':
      if (P.down) { P.down = false; show('downed', false); }
      recalc(); P.hp = P.maxHp; resetSurvival(); fx.aura(P.model, 'heal', 0x7dffc8, 1.5); sfx.level();
      toast(`${by} healed you!`, '#7dff8a', 'now'); saveGame(); break;
    case 'gmgift': {
      const c = clamp(num(d.coins) | 0, 0, 1000000), sp = clamp(num(d.sp) | 0, 0, 100);
      P.coins += c; P.sp += sp; sfx.coin(); UI.badges();
      toast(`${by} gave you ${[c ? c + ' coins' : '', sp ? sp + ' skill points' : ''].filter(Boolean).join(' and ')}!`, '#ffd75e'); saveGame(true); break;
    }
    case 'gmreset': gmResetNotice(); break;
  }
}
// the game master put this hero back to level 1 (server/gm.php reset1): the hero on the server is already new, so stop
// saving this one and load the new one
function gmResetNotice() {
  if (resetting) return;
  resetting = true; account.hold(); store.del(cacheKey()); net.stop(); voice.stop(); closeModal(); if (UI.isOpen()) UI.close();
  say('Game master', ['The game master reset your hero to level 1.', 'A brand-new adventure begins! Tap to start.'], () => location.reload());
}
const MFX_KINDS = new Set(['blink', 'howl', 'heal', 'summon']);
const FX_KINDS = new Set(['nova', 'volley', 'beam', 'dash', 'meteor', 'buff', 'heal', 'spin', 'chain', 'cast', 'tunnel', 'rupture', 'mountain', 'fault', 'faultPop', 'citadel', 'sandstorm', 'overdrive', 'sanctuary', 'leviathan', 'refract', 'frozen', 'crystal', 'crystalPop', 'roll', 'shield', 'trap', 'trapPop', 'vault', 'vent', 'rocket', 'comet', 'halo', 'tornado', 'riptide', 'bubble', 'warp', 'shadowStep', 'veil', 'firePool']);
function netEvent(d, from) {
  switch (d.t) {
    case 'dmg': { const m = mobById.get(d.m); if (m && m.mine) damageMob(m, clamp(num(d.d), 0, 1e5), num(d.kx), num(d.kz), ELEM_ORDER[d.e], d.s, String(from), !!d.b, clamp(num(d.ml) | 0, 0, 2)); break; }
    case 'hit': if (d.p === net.id) hurtPlayer(num(d.d), { x: num(d.x), z: num(d.z) }, ELEM_ORDER[d.e], typeof d.st === 'string' ? d.st : ''); break;
    case 'hz': hazardFromNet(d.h); break;
    case 'combo': comboEvent(d); break;
    case 'hc': heroComboEvent(d); break;
    case 'hcp': heroPrimeEvent(d); break;
    case 'bca': if (Math.hypot(P.pos.x - num(d.x), P.pos.z - num(d.z)) < 70) callout(String(d.n || '').slice(0, 40), String(d.a || '').slice(0, 40), num(d.c, 0xffd75e), !!d.b); break;
    case 'bfx': bossFxNet(d); break;
    case 'rit': ritEvent(d); break;
    case 'rift': riftEvent(d, from); break;
    case 'revived': if (Array.isArray(d.by) && d.by.includes(net.id)) { partyTick('revives'); toast('You revived a teammate!', '#7dff8a', 'now'); } break;
    case 'mfx': if (MFX_KINDS.has(d.k)) fx.mobFx(d.k, { a: d.a, b: d.b, pos: d.a, r: clamp(num(d.r, 6), 1, 20), color: d.c === undefined ? undefined : num(d.c) }); break;
    case 'proj': spawnProj({ x: d.p[0], y: d.p[1], z: d.p[2], vx: d.p[3], vy: d.p[4], vz: d.p[5], c: num(d.c, 0xffffff), g: num(d.g), rad: num(d.r), enemy: !!d.e, dmg: num(d.d), life: d.e ? 3 : d.l ? clamp(num(d.l, 2.2), 0.3, 4) : 2.2, wq: clamp(num(d.q), 0, 1), st: STYLE_ID[d.s], me: ELEM_ORDER[d.me], hs: typeof d.hs === 'string' ? d.hs : '' }); break;
    case 'ringv': { const n = clamp(num(d.n) | 0, 1, 40); for (let j = 0; j < n; j++) { const a = j / n * Math.PI * 2 + num(d.a), sp = clamp(num(d.sp, 20), 5, 60); spawnProj({ x: d.p[0], y: d.p[1], z: d.p[2], vx: Math.sin(a) * sp, vy: -0.02 * sp, vz: Math.cos(a) * sp, c: num(d.c, 0xffffff), st: STYLE_ID[d.s], pierce: true }); } break; }
    case 'slam': fx.ring(d.x, d.y, d.z, d.r, d.c); sfx.slam(num(d.x), num(d.z)); if (Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < 30) shake = Math.max(shake, 0.5); if (!P.down && Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < d.r && Math.abs(P.pos.y - d.y) < 2.2 && P.onGround) hurtPlayer(num(d.d), d, ELEM_ORDER[d.e]); break;
    case 'mark': fx.marker(num(d.x), num(d.y), num(d.z), clamp(num(d.r, 3), 0.5, 12), num(d.c, 0xffffff), clamp(num(d.d, 1), 0.2, 3)); break;
    case 'fx': { if (!FX_KINDS.has(d.k) || !d.o || typeof d.o !== 'object') break; const o = { ...d.o }, p = others.get(from); if (d.f && p && p.model) o.obj = p.model; fx.skill(d.k, o); if (d.k === 'cast' && Array.isArray(o.pos)) Sfx.play(o.ult ? 'ult' : 'skill', sfxAt(num(o.pos[0]), num(o.pos[2]), { peer: true, elem: ELEMENTS[o.elem] ? o.elem : 'none', kind: 'nova', hero: p && p.hero })); break; }
    case 'kill': if (isMatePid(from) || helped.has(d.id) || storyKillNearby(d)) creditKill(d, helped.has(d.id)); helped.delete(d.id); break;
    case 'rtc': voice.onSignal(from, d); break;
    case 'arena': arenaNet(d, from); break;
    case 'fair': FAIR.netEvent(d, from); break;
    case 'pa': { const o = others.get(from); if (o && o.pet) o.pet.act = o.pet.form ? 0.01 : 1; break; }
    case 'syn': case 'sfs': case 'psh': synNet(d, from); break;
    case 'blk': if (!inCity(d.x, d.z)) world.set(d.x, d.y, d.z, d.id); break;
    case 'heal': if (Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < clamp(num(d.r, 10), 1, 20) && !P.down) { heal(P.maxHp * clamp(num(d.p, 0.3), 0, 1)); fx.aura(P.model, 'heal', 0x7dffc8, 1.2); } break;
    case 'buff': if (Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < clamp(num(d.r, 8), 1, 20) && d.b) {
      const dur = clamp(num(d.d, 5), 1, 20); for (const k of ['guard', 'atk', 'speed', 'regen']) { const v = clamp(num(d.b[k]), 0, 0.9); if (v) R.addBuff(P, k, v, dur); }
      recalc(); fx.aura(P.model, d.b.guard ? 'guard' : 'buff', 0x9fc0ff, dur); toast('A teammate\'s skill empowers you', '#9fc0ff', 'now');
    } break;
    case 'boss': sfx.boss(); stinger('boss_appear'); banner(String(d.n).slice(0, 60), d.s ? String(d.s).slice(0, 40) : 'has awakened!'); if (d.x !== undefined) fx.pillar(num(d.x), num(d.y), num(d.z), 3, num(d.c, 0xb44cff), 30); break;
  }
}

// ------------------------------------------------------------ NPCs & interaction
const npcs = [];
function addNpc(key, name, spot, model) {
  const m = model || npcModel(key); m.position.set(spot[0], spot[1], spot[2]);
  const tag = nameSprite(name, '#ffe9a0'); tag.position.y = 2.35; m.add(tag); skyFx.prepare(m); skyFx.addBlob(m, 0.45); scene.add(m);
  const n = { key, name, model: m, pos: m.position, tag, mark: null, markKey: '', champ: false }; npcs.push(n); return n;
}
const CHAMP_HOME = { kael: 4, rokh: 2, ignis: 7, nerissa: 3, zia: 6, yuki: 5 };
const CHAMP_LINES = {
  leo: ['I\'ll keep watch over the village while you\'re gone.', 'Find the Jewel of Dimension — it\'s the only way home!'],
  luna: ['Did you see? The scroll gave me a halo! One day I will have wings too.', 'Be careful out there. And bring back the Jewel!'],
  kael: ['Highpass has never fallen, and it will not fall today.', 'A good shield wins more fights than a good sword. Wear the best armour you can find.'],
  rokh: ['The dunes teach patience. Keep your distance and let your arrows do the walking.', 'Fire beats Wind, but Water douses Fire. Know what you are aiming at.'],
  ignis: ['Careful — these are live bombs. Mostly.', 'Bring ore to Brenna in the village. An enhanced weapon is worth ten ordinary ones.'],
  nerissa: ['The tide heals those who respect it.', 'In a party, stay close to your healer, and your healer will keep you standing.'],
  zia: ['Every monster hums with an element. Listen for it, then answer with the one that beats it.', 'Pass all four temple trials and you will Awaken. I have read about it; I long to see it.'],
  yuki: ['Too slow.', 'Roll through an attack at the last moment and it cannot touch you.'],
};
const twins = {};
function buildNpcs() {
  const S = world.npcSpots;
  for (const key in S) {
    if (key === 'twinA' || key === 'twinB') continue;
    const name = NPC_NAMES[key] || (key.startsWith('keeper') && ZONE_INFO[+key.slice(6)] ? ZONE_INFO[+key.slice(6)].keeper : null);
    if (name) addNpc(key, name, S[key]);
  }
  const champ = (k, spot) => { const m = heroModel(k); const p = m.userData.parts; if (p && (k === 'leo' || k === 'luna')) { if (p.weapon) p.weapon.visible = false; if (p.offhand) p.offhand.visible = false; } const n = addNpc(k, HEROES[k].name, spot, m); n.champ = true; twins[k] = n; };
  if (S.twinA) champ('leo', S.twinA); if (S.twinB) champ('luna', S.twinB);
  for (const k in CHAMP_HOME) { const sp = S['keeper' + CHAMP_HOME[k]]; if (sp) { champ(k, [sp[0] + 2.2, sp[1], sp[2] + 1.6]); twins[k].fixY = true; } }
}
const questIdx = (f) => quest.findIndex(f);
const trainerIdx = questIdx((q) => q.id === 'trainer');
const sideAvailable = (q) => (q.id === 'elements' ? P.step > trainerIdx : true) && R.sideAvailable(P, q);
function npcMark(n) {
  const s = quest[P.step];
  if (s && s.type === 'talk' && s.npc === n.key) return '!';
  for (const q of R.activeSides(P)) if ((q.type === 'talk' && q.npc === n.key && !P.side[q.id].f) || (q.type === 'rescue' && n.key === 'princessCell' && !P.side[q.id].f)) return '!';
  let m = '';
  for (const q of R.sidesOf(n.key)) { const st = R.sideState(P, q); if (st === 2) return '?'; if (st === 0 && sideAvailable(q)) m = '!'; }
  return m;
}
function updateNpcs() {
  const used = new Set([P.hero]); for (const o of others.values()) if (isMate(o)) used.add(o.hero);
  for (const n of npcs) {
    if (n.champ) n.model.visible = !used.has(n.key);
    else if (n.key === 'princess' || n.key === 'princessCell') n.model.visible = !npcHidden(n.key);
    const nd = Math.hypot(n.pos.x - P.pos.x, n.pos.z - P.pos.z);
    // name tags show through walls, so only nearby ones are drawn; and not one right at the camera (it filled the screen
    // when the camera backed into a townsfolk, e.g. arriving by carriage)
    const cq = (camera.position.x - n.pos.x) ** 2 + (camera.position.y - n.pos.y - 2.35) ** 2 + (camera.position.z - n.pos.z) ** 2;
    n.tag.visible = nd < 26 && cq > 9; if (n.mark) n.mark.visible = cq > 9;
    if (nd > 60) continue;
    if (n.fixY) { const g = world.groundBelow(n.pos.x, Math.min(WH - 2, n.pos.y + 6), n.pos.z); if (g > 0) { n.pos.y = g; n.fixY = false; } }
    const k = npcMark(n);
    if (k !== n.markKey) {
      n.markKey = k; if (n.mark) { n.model.remove(n.mark); n.mark = null; }
      if (k) { n.mark = nameSprite(k, k === '?' ? '#7dff8a' : '#ffd75e'); n.mark.position.y = 3.0; n.mark.scale.multiplyScalar(1.7); n.model.add(n.mark); }
    }
  }
}
let jewel = null;
function interactables() {
  const out = [];
  const near = (x, y, z, r) => { const d = Math.hypot(P.pos.x - x, P.pos.z - z); return d < r && Math.abs(P.pos.y - y) < 4 ? d : -1; };
  const add = (x, y, z, r, label, short, fn) => { const d = near(x, y, z, r); if (d >= 0) out.push({ d, label, short, fn }); };
  for (const n of npcs) if (n.model.visible) add(n.pos.x, n.pos.y, n.pos.z, 3.2, 'Talk to ' + n.name, 'TALK', () => talk(n));
  for (const w of world.waystones) add(w.x, w.y, w.z, 3.2, 'Use waystone', 'WAY\nSTONE', () => useWaystone(w));
  for (const c of world.chests) if (!P.chests[c.id]) add(c.x, c.y, c.z, 2.8, 'Open chest', 'OPEN', () => openChest(c));
  for (let z = 0; z < ZONE_INFO.length; z++) {
    const a = arenaOf(z); if (!a || a.kind === 'break' || Math.hypot(P.pos.x - a.x, P.pos.z - a.z) > a.r + 12) continue;
    const ar = ZONE_INFO[z].boss.arena || {}, nm = ar.node || 'altar', r = ritOf(z);
    a.nodes.forEach((n, i) => {
      if (a.kind === 'light' && r.lit.has(i)) return;
      if (a.kind === 'waves' && r.wave) return;
      const verb = a.kind === 'light' ? 'Light the ' : a.kind === 'waves' ? 'Strike the ' : /bell/i.test(nm) ? 'Ring the ' : 'Touch the ';
      add(n.x + 0.5, n.y, n.z + 0.5, 3.4, verb + nm + (a.kind === 'light' ? ` (${r.lit.size}/${a.nodes.length})` : ''), a.kind === 'light' ? 'LIGHT' : 'RITUAL', () => useNode(z, i));
    });
  }
  (world.rifts || []).forEach((r, z) => { if (r && !rift) add(r.x + 0.5, r.y, r.z + 0.5, 4, 'Open the Storm Rift (party)', 'RIFT', () => openRift(z)); });
  for (const z in world.vaults || {}) { const v = world.vaults[z]; if (v && v.chest) add(v.chest.x + 0.5, v.chest.y, v.chest.z + 0.5, 2.8, P.vaults[z] ? 'Vault chest (empty)' : 'Open the vault chest', 'OPEN', () => openVaultChest(z)); }
  for (const e in world.temples || {}) { const t = world.temples[e]; add(t.x, t.y, t.z, 4, 'Touch the altar of the ' + TEMPLE_NAME[e], 'TRIAL', () => touchTemple(t, e)); }
  royalInteract(add);
  ACT.interact(add); FAIR.interact(add);
  SW.interact(add); // the Bubble Tap and brew kiosks of the Sunken Sea
  cityInteract(add, out);
  for (const s of world.restSpots || []) {
    const tz = s.inn !== undefined ? s.inn : townAt(s.x, s.z);
    if (s.post !== undefined) add(s.x, s.y, s.z, 2.4, 'Rest on the bedroll (free, a short nap)', 'REST', () => { heal(P.maxHp * 0.5); toast('A short nap on the bedroll. Half your health is back.', '#ffe9a0'); });
    else if (tz >= 1) add(s.x, s.y, s.z, 2.6, `Rent a bed (${innCost(tz)} coins)`, 'REST', () => openTownInn(tz, NPC_NAMES['inn' + tz] || 'Innkeeper'));
  }
  for (const s of world.stashes || []) add(s.x, s.y, s.z, 2.6, 'Open storage', 'STORE', () => openUI('stash'));
  for (const s of world.boards || []) add(s.x, s.y, s.z, 2.8, 'Read the bounty board', 'BOUNTY', () => openUI('board', { zone: s.zone }));
  (world.farmPlots || []).forEach((p, i) => { const pl = P.farm[i], st = R.cropState(pl); add(p.x + 0.5, p.y, p.z + 0.5, 1.7, !pl ? 'Plant seeds' : st.ready ? 'Harvest ' + st.crop : 'Check the ' + st.crop, !pl ? 'PLANT' : st.ready ? 'HAR\nVEST' : 'CROP', () => usePlot(i)); });
  const p = world.portal; if (p) add(p.x, p.y, p.z, 3.6, 'Enter the Rift Gate', 'RIFT', usePortal);
  if (jewel && jewel.visible) { const d = near(jewel.position.x, jewel.position.y - 2, jewel.position.z, 4.5); if (d >= 0) out.push({ d: -1, label: 'Claim the Jewel of Dimension', short: 'JEWEL', fn: claimJewel }); }
  out.sort((a, b) => a.d - b.d);
  // a townsfolk or an animal walking past (HELLO / PET) never takes the button away from what it already shows
  // (TALK, PLAY, RIDE, SLEEP, ...) while that is still in reach: the kid's next tap does what the button said
  const prev = curInteract;
  if (out[0] && out[0].mov && prev && !prev.mov) { const keep = out.find((o) => !o.mov && o.label === prev.label); if (keep) return keep; }
  return out[0] || null;
}
let curInteract = null;
function doInteract() { if (mode !== 'play' || modal || P.down) return; if (curInteract) { sfx.ui(); if (P.riding) dismount(); curInteract.fn(); } }

// dialog
let dlg = null;
function say(name, lines, done) { if (modal !== 'dialog' && UI.guardTap) UI.guardTap(); dlg = { name, lines, i: 0, done }; modal = 'dialog'; show('dialog'); $('dName').textContent = name; $('dText').textContent = lines[0]; exitLock(); }
function dialogNext() {
  if (!dlg) return; sfx.ui(); dlg.i++;
  if (dlg.i < dlg.lines.length) { $('dText').textContent = dlg.lines[dlg.i]; return; }
  const d = dlg.done; dlg = null; modal = null; show('dialog', false); P.safeT = 1; if (d) d();
}
function exitLock() { if (locked) document.exitPointerLock(); keys.clear(); input.act = false; input.pow = false; }
let mapStepPend = null;
function closeModal() {
  if (modal === 'ui') { UI.close(); return; }
  if (modal === 'map' && mapStepPend) { const s = mapStepPend; mapStepPend = null; later(0.3, () => { if (quest[P.step] === s) advance(); }); }
  if (modal === 'dialog') { dlg = null; show('dialog', false); }
  show('menu', false); show('mapview', false); modal = null; P.safeT = Math.max(P.safeT, 0.5); mapPick = null; mapMark = null;
  menuBack = false; $('menu').classList.remove('gm'); show('gameMenu', false);
}
// list menu (GM tools, NPC shops, approvals...). Opened from the game menu it gets a Back button.
let menuBack = false;
function openMenu(title, items, note = '') {
  const head = (t) => t.split(/[:—]/)[0], again = modal === 'menu' && !$('menu').classList.contains('gm') && head($('menuT').textContent) === head(title); // a list redrawn after a tap on it (Level +1, Buy bait) keeps its scroll
  if (modal !== 'menu') UI.guardTap(); // opened by the TALK / USE button's touch: that touch's click must not close it again
  menuBack = modal === 'menu' && (menuBack || $('menu').classList.contains('gm'));
  $('menu').classList.remove('gm'); show('gameMenu', false); show('menuBack', menuBack);
  modal = 'menu'; exitLock(); show('menu'); $('menuT').textContent = title; $('menuNote').textContent = note;
  const body = $('menuBody'), keep = again ? body.scrollTop : 0; body.innerHTML = ''; body.scrollTop = 0;
  for (const it of items) {
    const row = document.createElement('div'); row.className = it.head ? 'mi head' : 'mi';
    const tx = document.createElement('div'); tx.textContent = it.label; if (it.desc) { const sm = document.createElement('small'); sm.textContent = it.desc; tx.append(sm); }
    row.append(tx);
    if (it.fn) { const b = document.createElement('button'); b.textContent = it.btn || 'OK'; b.className = it.cls || ''; b.disabled = it.enabled === false; b.addEventListener('click', () => { sfx.ui(); it.fn(); }); row.append(b); }
    body.append(row);
  }
  if (keep) body.scrollTop = keep;
}
function openUI(name, opts) { if (mode !== 'play' || P.down || (modal && modal !== 'menu')) return; if (modal === 'menu') closeModal(); UI.open(name, opts); if (name === 'bag' || name === 'stash') Sfx.play(name === 'bag' ? 'bag_open' : 'stash_open'); }
// announces the result of rpg.grant / claimSide / claimBounty
function announce(g, title) {
  if (title) toast(title, '#ffd75e', 'keep');
  if (g.lines && g.lines.length) toast(g.lines.join('  ·  '), '#ffe9a0', 'keep');
  if (g.levels) onLevelUp(); else recalc();
  UI.badges(); saveGame();
}

function talk(n) {
  const s = quest[P.step]; cev('talk', { npc: n.key });
  n.model.rotation.y = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z);
  { const wl = keeperWake(n.key); if (wl) { say(n.name, wl, () => later(0.2, () => { if (!modal) talk(n); })); return; } }
  if (s && s.type === 'talk' && s.npc === n.key) { if (n.key === 'king') stinger('royal'); say(n.name, s.lines, () => advance()); return; }
  for (const q of R.sidesOf(n.key)) if (R.sideState(P, q) === 2) { say(n.name, q.done, () => { stinger('quest'); Sfx.play('quest_done'); announce(R.claimSide(P, q, ST), 'Quest complete: ' + q.name); }); return; }
  for (const q of R.sidesOf(n.key)) if (R.sideState(P, q) === 0 && sideAvailable(q)) { say(n.name, q.lines, () => { R.acceptSide(P, q); toast('New quest: ' + q.name, '#ffd75e'); toast(q.text); sfx.coin(); UI.badges(); saveGame(); }); return; }
  if (royalTalk(n)) return;
  if (ACT.talk(n)) return;
  if (FAIR.talk(n)) return;
  const k = n.key;
  if (k === 'elder') {
    say(n.name, !s ? ['The world is whole again. We will sing of you for a thousand years.']
      : s.type === 'portal' || (s.type === 'boss' && s.zone === 8) ? ['The Rift Gate is open. Malgrath waits beyond it.']
      : [`You carry ${shardCount()} of the eight shards.`, 'Follow the roads from the plaza. Each camp keeper will guide you to a guardian\'s arena.']);
  } else if (k === 'smith') openUI('smith', { npc: n.name });
  else if (k === 'wingwright') {
    if (P.level < D.WING_LVL && !R.ownsWings(P)) say(n.name, [`Wings? Not yet, little one. Every hero's wing aura wakes at level ${D.WING_LVL}.`, 'Come back then, and I will teach them to glide, and one day to fly.']);
    else openUI('wings', { npc: n.name });
  }
  else if (k === 'inn') openInn();
  else if (/^inn\d+$/.test(k)) openTownInn(+k.slice(3), n.name);
  else if (k.startsWith('merchant')) openUI('shop', { zone: +k.slice(8), npc: n.name });
  else if (k === 'stable') say(n.name, P.mount ? [`Your mount comes when you ${isTouch ? 'tap MOUNT' : 'press H'}.`, 'Faster beasts are sold far away: a frostwolf in the Frost camp, a drake in the Lava outpost.'] : ['A hero on foot is a tired hero. You will find a strider in the Dimension of Sand — or bring me hides and I will lend you one.']);
  else if (k === 'arenamaster') openArenaMaster(n);
  else if (k === 'trainer') {
    if (s && s.type === 'practice') { say(n.name, ['Go on — my practice monsters are waiting in the yard!', isTouch ? 'Tap your skill button at the bottom of the screen to use your skill.' : 'Press 1 to use your skill.'], startPractice); return; }
    openMenu(n.name, [
      { label: 'Practice fight', desc: 'Three practice monsters appear in the yard. They hit softly and give no loot: perfect for trying your skills.', btn: 'Fight!', fn: () => { closeModal(); startPractice(); } },
      { label: 'Skills', desc: 'Look at your skills and spend skill points.', btn: 'Open', fn: () => openUI('skills') },
      { label: 'Element advice', btn: 'Listen', fn: () => { closeModal(); say(n.name, ['Water beats Fire. Fire beats Wind. Wind beats Earth. Earth beats Water.', P.trials.length >= 4 ? 'You have Awakened. Now sharpen your skills.' : `You have passed ${P.trials.length} of the four temple trials.`, 'Spend your skill points wisely.']); } },
    ], 'Trainer Hale runs the training yard.');
  }
  else if (VILLAGERS[k]) say(n.name, VILLAGERS[k]);
  else if (CHAMP_LINES[k]) say(n.name, CHAMP_LINES[k]);
  else if (k.startsWith('scout')) {
    const z = +k.slice(5), zi = ZONE_INFO[z];
    const ms = zi.minis || [], open = ms.map((m, i) => (P.minis[z + '-' + i] ? null : m)).filter(Boolean);
    say(n.name, !open.length ? [`${ms.map((m) => m.name.split(',')[0]).join(' and ')} are beaten — for now. Beasts like that always come back, and they guard good loot.`, 'Rest by the fire before you go.']
      : open.map((m) => `${m.name.split(',')[0]} lurks in ${m.lair || 'its den'}. Look for the red ✖ on your map.`).concat(['Mini bosses hit hard. Bring friends if you can.']));
  } else if (k === 'keeper8') {
    say(n.name, !s ? ['The shadow is lifting. You did it.'] : ['This is the last safe town in all the dimensions. Rest at the inn before you go.', 'Malgrath changes his element as he fights — watch the element shown beside his name and switch yours to beat it.', 'Rest, mend your gear, and go together if you can.']);
  } else if (k.startsWith('keeper')) {
    const z = +k.slice(6), zi = ZONE_INFO[z];
    const beaten = P.step > questIdx((q) => q.type === 'boss' && q.zone === z);
    const early = P.step < questIdx((q) => q.type === 'talk' && q.npc === k);
    say(n.name, beaten ? [`${zi.boss.name.split(',')[0]} is gone and the ${zi.shard} is yours. Thank you, hero.`, 'Rest here whenever you like.']
      : early ? ['You look a little green for these parts.', 'Finish what Elder Rowan and the other keepers asked of you first.']
      : [zi.boss.arena ? `${zi.boss.arena.text} to call out ${zi.boss.name.split(',')[0]}.` : `Go to the arena to call out ${zi.boss.name.split(',')[0]}.`, 'The arena is marked on your map.']);
  } else say(n.name, ['Safe travels, hero.']);
}
const innCost = (z) => Math.round(6 + 2.2 * D.zoneLevel(z));
function payRest(z, where) {
  const c = innCost(z);
  if (P.coins < c) { toast(`A room costs ${c} coins — you have ${P.coins}.`, '#ffb0a0'); sfx.error(); return false; }
  P.coins -= c; P.home = 'inn' + z; closeModal(); rest(); toast(`You paid ${c} coins. You will wake here at ${where} if you fall.`, '#ffe9a0'); musicHold = 7; setMusic('inn'); return true;
}
function openTownInn(z, keeper) {
  const t = (world.towns || {})[z] || {}, where = t.name || ZONE_INFO[z].place;
  openMenu(`${keeper} — ${where} Inn`, [
    { label: 'Rent a bed', desc: `Sleep until morning: restores all health, and you will wake here if you fall. ${innCost(z)} coins.`, btn: 'Rest', fn: () => payRest(z, where) },
    { label: 'Storage chest', desc: 'Every inn and camp chest opens the same storage.', btn: 'Open', fn: () => openUI('stash') },
  ], `You have ${P.coins} coins. The bunks in the Heroes' Hall in Valley City are always free.`);
}
function restHome() { P.home = 'village'; rest(); setMusic('home'); toast('A good sleep in the Heroes\' Hall. If you fall, you wake by the fountain.', '#ffe9a0'); }
// ---- Valley City (world 7): the Heroes' Hall, the fountain, the city carriage, townsfolk and animals
let splashT = 0;
function cityInteract(add, out) {
  const c = world.city; if (!c) return;
  const h = c.hall;
  if (h) {
    for (const b of [h.bed, h.bed2]) if (b) add(b[0], b[1], b[2], 2.4, 'Sleep in a Heroes\' Hall bunk (free)', 'SLEEP', restHome);
    if (h.mirror) add(h.mirror[0], h.mirror[1], h.mirror[2], 2.2, 'Wardrobe mirror: change your style', 'STYLE', () => openUI('style'));
    for (const a of h.alcoves || []) add(a.x, a.y, a.z, 1.6, a.hero === P.hero ? 'Your trophy alcove' : `${HEROES[a.hero].name}'s trophy alcove`, 'LOOK', () => say("Heroes' Hall", [a.hero === P.hero
      ? `This alcove belongs to every ${HEROES[a.hero].name} hero, and that means you! ${(CHAMP_LINES[a.hero] || [''])[0]}`
      : `The trophy alcove of the ${HEROES[a.hero].name} heroes. ${(CHAMP_LINES[a.hero] || [''])[1] || ''}`]));
  }
  const f = c.fountain; if (f && !fightingNow()) add(f[0], f[1], f[2] + 0.5, 4.4, P.hp < P.maxHp ? 'Splash in the fountain (free heal)' : 'Splash in the fountain', 'SPLASH', splashFountain);
  for (const st of c.stops || []) add(st.x, st.y, st.z, 2.4, 'Ride the city carriage (free)', 'RIDE', () => openCarriage(st));
  if (!fightingNow()) {
    const a = pets.nearest(P.pos.x, P.pos.z, 2.1); if (a && Math.abs(a.y - P.pos.y) < 2.5) out.push({ mov: 1, d: Math.hypot(a.x - P.pos.x, a.z - P.pos.z) + 0.8, label: `Pet ${a.name} the ${a.kind}`, short: 'PET', fn: () => petAnimal(a) });
    const w = folk.nearest(P.pos.x, P.pos.z, 2.2); if (w) out.push({ mov: 1, d: Math.hypot(w.x - P.pos.x, w.z - P.pos.z) + 1.2, label: `Say hello to ${w.name}`, short: 'HELLO', fn: () => { const g = folk.greet(w, P.pos.x, P.pos.z); toast(`${g.name}, ${g.role}: "${g.line}"`, '#ffe9a0'); sfx.ui && sfx.ui(); } });
  }
}
const fightingNow = () => time - arFightT < 2.5 || foes().some((m) => m.aggro && m.pos.distanceTo(P.pos) < 14);
function splashFountain() {
  const f = world.city.fountain; fx.burst(_a.set(f[0], f[1] + 1.5, f[2]), 0x7fd0ff, 18, 4); Sfx.play('use_potion');
  if (time < splashT) { toast('Splash! The fountain\'s magic needs a moment to come back.', '#9fe0ff'); return; }
  if (P.hp >= P.maxHp) { toast('Splash! Cool and fresh. (It heals you when you are hurt.)', '#9fe0ff'); return; }
  splashT = time + 30; heal(P.maxHp); fx.aura(P.model, 'heal', 0x7fd0ff, 1.2); toast('Splash! The fountain heals you fully. (Again in 30 s)', '#7dff8a'); cev('fountain');
}
// the free city carriage: pick a stop, a short clip-clop ride, out at the stop
function openCarriage(from) {
  const stops = (world.city && world.city.stops) || [];
  openMenu('City carriage (free)', stops.filter((s) => s !== from).map((s) => ({ label: s.name, desc: `${Math.round(Math.hypot(s.x - P.pos.x, s.z - P.pos.z))} m ${compass(s.x - P.pos.x, s.z - P.pos.z)}`, btn: 'Ride', cls: 'gold', fn: () => rideCarriage(s) })),
    'The carriage rides between the Fountain Plaza and the four city gates. Free for heroes!');
}
function rideCarriage(s) {
  closeModal(); if (P.down || mode !== 'play') return;
  flash(); Sfx.play('mount_call'); P.vel.set(0, 0, 0); teleport(s.x + 0.5, s.y + 0.2, s.z + 0.5); P.safeT = Math.max(P.safeT, 1.5);
  toast(`Clip-clop... here you are: ${s.name}.`, '#ffe9a0'); cev('carriage', { to: s.id }); saveGame();
}
function petAnimal(a) {
  const msg = pets.pet(a, P.pos); if (!P.journal || typeof P.journal !== 'object') return;
  if (!P.journal.pals || typeof P.journal.pals !== 'object') P.journal.pals = {};
  const fresh = !P.journal.pals[a.id]; P.journal.pals[a.id] = 1; const n = Object.keys(P.journal.pals).length;
  toast(msg + (fresh && n <= 10 ? ` (Animal friends: ${n}/10)` : ''), '#ffb0d8'); cev('pet', { kind: a.kind });
}
// ---- the Wardrobe works at the mirror wall of the Heroes' Hall (the game master may use it anywhere)
function atHome() {
  const h = world.city && world.city.hall;
  if (!h || !h.mirror) return true;
  return P.pos.x > h.x0 - 0.5 && P.pos.x < h.x1 + 1.5 && P.pos.z > h.z0 - 0.5 && P.pos.z < h.z1 + 1.5 && Math.abs(P.pos.y - h.mirror[1]) < 3;
}
// null when the Wardrobe can be used here, else { short, lines } telling the way to the Heroes' Hall
function wardrobeAway() {
  if (account.test || atHome()) return null;
  const h = world.city && world.city.hall;
  const lines = ["The Wardrobe mirror is in the Heroes' Hall, next to the Fountain Plaza in Valley City."];
  let short = 'in Valley City';
  const d = h ? Math.hypot(h.x - P.pos.x, h.z - P.pos.z) : 0;
  if (h && (curZone === 0 || inCity(P.pos.x, P.pos.z)) && d < 400) {
    short = `${Math.round(d)} m ${compass(h.x - P.pos.x, h.z - P.pos.z)}`;
    lines.push(`It is ${short} of you. Walk inside and look in the big mirror wall.`);
  } else {
    const city = world.waystones.find((w) => w.id === 'village');
    const near = world.waystones.filter((w) => w.id !== 'village' && P.ways.includes(w.id) && wayOpen(w)).map((w) => ({ w, d: Math.hypot(w.x - P.pos.x, w.z - P.pos.z) })).sort((a, b) => a.d - b.d)[0];
    if (near && city) {
      short = `waystone to ${city.name}`;
      lines.push(`The quickest way: the waystone ${near.w.name} is ${Math.round(near.d)} m ${compass(near.w.x - P.pos.x, near.w.z - P.pos.z)} of you. Touch it and travel to ${city.name}, then walk to the Heroes' Hall.`);
    } else if (h) {
      short = `${Math.round(d)} m ${compass(h.x - P.pos.x, h.z - P.pos.z)}`;
      lines.push(`Valley City is ${short} of you. Walk back, then find the Heroes' Hall by the fountain.`);
    }
  }
  return { short, lines };
}
function openInn() {
  openMenu('Mira the Innkeeper', [
    { label: 'Rest by the hearth', desc: `Restores all health — ${innCost(0)} coins. (The bunks in the Heroes' Hall are free!)`, btn: 'Rest', fn: () => payRest(0, 'Mira\'s inn') },
    { label: 'Storage chest', desc: 'Keep spare gear and materials safe. Every camp chest opens the same storage.', btn: 'Open', fn: () => openUI('stash') },
    { label: 'Supplies', desc: 'Potions, food and seeds from Tilly the Trader next door', btn: 'Shop', fn: () => openUI('shop', { zone: 0, npc: 'Village supplies' }) },
  ], `You have ${P.coins} coins.`);
}
function rest() {
  flash(); P.hp = P.maxHp; sfx.level(); toast('You rest a while. Health fully restored.', '#7dff8a');
  fx.aura(P.model, 'heal', 0x7dffc8, 1.6); musicHold = 7; setMusic('rest'); saveGame();
}
// the Travel button beside the chat button (2.17): from anywhere, go home or to a waystone you have woken
function openTravel() {
  if (mode !== 'play' || modal || P.down) return;
  if (HUD.on) { toast('Finish the fight first, then travel.', '#ffd75e'); return; }
  if (arenaOn() || inCastle || document.body.classList.contains('fairgame')) { toast('You cannot travel from here.', '#ffd75e'); return; }
  const known = world.waystones.filter((x) => P.ways.includes(x.id) && wayOpen(x)).sort((a, b) => a.zone - b.zone || a.id.localeCompare(b.id));
  const go = (x, y, z) => { closeModal(); flash(); cev('travel'); Sfx.play('travel'); teleport(x, y, z); P.safeT = Math.max(P.safeT, 2); fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.2, 0x9fe0ff); saveGame(); };
  const h = homeSpot();
  openMenu('Travel', [{ label: h.name, desc: 'Home', btn: 'Go', fn: () => go(h.x, h.y, h.z) },
    ...known.map((t) => ({ label: t.name, desc: ZONE_INFO[t.zone].name, btn: 'Travel', fn: () => go(t.x + 1.5, t.y, t.z + 0.5) }))],
  known.length ? 'Waystones you have touched are listed here.' : 'Touch a waystone out in the world to add it here.');
}
function useWaystone(w) {
  if (!wayOpen(w)) { say(w.name, ['The waystone is cold and silent.', wayWakeText(w), 'Until then you must travel on foot.']); sfx.error(); return; }
  if (!P.ways.includes(w.id)) { P.ways.push(w.id); toast(`Waystone awakened: ${w.name}`, '#9fe0ff'); Sfx.play('waystone_wake'); fx.pillar(w.x + 0.5, w.y, w.z + 0.5, 1.4, 0x9fe0ff, 24); }
  saveGame(); cev('waystoneTouch', { id: w.id });
  const known = world.waystones.filter((x) => P.ways.includes(x.id) && wayOpen(x)).sort((a, b) => a.zone - b.zone || a.id.localeCompare(b.id));
  openMenu('Waystone — ' + w.name, known.map((t) => ({
    label: t.name, desc: ZONE_INFO[t.zone].name, btn: t.id === w.id ? 'Here' : 'Travel', enabled: t.id !== w.id,
    fn: () => { closeModal(); flash(); cev('travel'); Sfx.play('travel'); teleport(t.x + 1.5, t.y, t.z + 0.5); fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.2, 0x9fe0ff); saveGame(); },
  })), 'Waystones wake when a dimension\'s guardian falls. Beat a guardian and the keeper of the next camp wakes that camp\'s waystone for you. Awake waystones you have touched are linked.');
}
function openChest(c) {
  P.chests[c.id] = 1; P.counts.chests++; Sfx.play('chest_open'); stinger('chest');
  fx.loot(new V3(c.x + 0.5, c.y + 1, c.z + 0.5), 2);
  announce(R.grant(P, R.chestLoot(P, c.zone), ST), 'Treasure!');
}
function touchTemple(t, e) {
  const nm = TEMPLE_NAME[e], en = ELEMENTS[e].name, av = AVATARS[e];
  if (P.trials.includes(e)) { say(nm, ['The temple hums quietly. You have passed this trial.']); return; }
  if (mobs.some((m) => m.code === AVATAR + ELEM_ORDER.indexOf(e))) return;
  const lines = [`The altar of ${en} stirs. Its Avatar will test you.`, P.elems.includes(e) ? `You already wield ${en}: the Avatar will reveal the element that ${en} fears instead.` : `Defeat it, and the power of ${en} is yours.`];
  if (P.level < av.lvl - 2) lines.push(`It feels very strong (level ${av.lvl}). You may want to grow stronger first.`);
  say(nm, lines, () => summonAvatar(e));
}
const cropMesh = [];
function refreshCrops() {
  (world.farmPlots || []).forEach((p, i) => {
    const pl = P.farm[i], st = R.cropState(pl), key = pl ? st.crop + st.stage : '';
    const c = cropMesh[i] || (cropMesh[i] = { key: '', m: null });
    if (c.key === key) return; c.key = key;
    if (c.m) { scene.remove(c.m); c.m = null; }
    if (pl && MD.cropModel) { c.m = MD.cropModel(st.crop, st.stage); c.m.position.set(Math.floor(p.x) + 0.5, p.y + 1, Math.floor(p.z) + 0.5); scene.add(c.m); }
  });
}
function usePlot(i) {
  const pl = P.farm[i];
  if (!pl) { if (!R.seedsInBag(P).length) say('Farm plot', ['Empty soil, ready for seeds.', 'Tilly the Trader in the village sells seeds.']); else openUI('farm', { plot: i }); return; }
  const r = R.harvest(P, i);
  if (!r.ok) { toast(r.msg); return; }
  const p = world.farmPlots[i]; toast(r.msg, '#7dff8a'); Sfx.play('harvest'); fx.burst(_a.set(p.x + 0.5, p.y + 1.3, p.z + 0.5), 0x9fdc5a, 12, 3);
  if (r.sp) toast('+1 SP for steady farming!', '#ffd75e');
  gainXp(r.xp); refreshCrops(); UI.badges(); saveGame();
}
const portalIdx = questIdx((q) => q.type === 'portal');
function usePortal() {
  if (P.step < portalIdx) { say('Rift Gate', ['The gate hums faintly, but it is sealed.', `It needs all eight shards. You have ${shardCount()}.`]); return; }
  if (P.step === portalIdx) advance();
  const w = wayById('camp8'); flash(); teleport(w.x + 1.5, w.y, w.z + 0.5);
  if (!P.ways.includes(w.id)) P.ways.push(w.id);
}
function claimJewel() { const s = quest[P.step]; if (s && s.type === 'jewel') advance(); }

// ------------------------------------------------------------ quest
// where the current story step wants the hero to go: { x, y, z, label } (y may be undefined), or null.
// Steps that can be done anywhere (the tutorial "do" steps) have none.
function questGoal(step = P.step) {
  const s = quest[step]; if (!s) return null;
  const at = (p, label) => (p ? (Array.isArray(p) ? { x: p[0], y: p.length > 2 ? p[1] : undefined, z: p.length > 2 ? p[2] : p[1], label } : { x: p.x, y: p.y, z: p.z, label }) : null);
  if (s.type === 'talk') { const n = npcs.find((x) => x.key === s.npc); return n ? { x: n.pos.x, y: n.pos.y, z: n.pos.z, label: n.name } : null; }
  if (s.type === 'kill') {
    if (s.zone === 0) { // the meadows: lead out of the nearest city gate while inside the walls
      if (!inCity(P.pos.x, P.pos.z)) return null;
      const c = world.city; let best = null, bd = 1e9;
      for (const g of (c && c.gates) || []) { const d = Math.hypot(g.x - P.pos.x, g.z - P.pos.z); if (d < bd) { bd = d; best = g; } }
      if (!best) return null; const ox = Math.sign(Math.round((best.x - c.cx) / 20)), oz = Math.sign(Math.round((best.z - c.cz) / 20));
      return { x: best.x + ox * 32, y: best.y, z: best.z + oz * 32, label: `the ${{ N: 'north', S: 'south', E: 'east', W: 'west' }[best.dir] || ''} gate`.replace('  ', ' ') };
    }
    if (world.zoneAt(P.pos.x, P.pos.z) === s.zone && townAt(P.pos.x, P.pos.z) < 0) return null; // already in the hunting grounds
    const t = world.towns && world.towns[s.zone], k = world.npcSpots['keeper' + s.zone];
    return at(k ? [t ? t.x : ZONES[s.zone].camp[0], k[1], t ? t.z : ZONES[s.zone].camp[1]] : ZONES[s.zone].camp, `the lands around ${ZONE_INFO[s.zone].place}`);
  }
  if (s.type === 'practice') { const c = yardCenter(); return at(c, 'the training yard'); }
  if (s.type === 'trial') { const t = world.temples && world.temples[s.elem]; return at(t, TEMPLE_NAME[s.elem]); }
  if (s.type === 'boss' || s.type === 'jewel') { const z = s.zone ?? 8, a = arenaOf(z); return at(a, s.type === 'jewel' ? 'the Jewel of Dimension' : (ZONE_INFO[z].boss.arena || {}).name || 'the arena'); }
  if (s.type === 'mini') { const l = lairList(s.zone)[s.i || 0]; return at(l, ZONE_INFO[s.zone].minis[s.i || 0].name.split(',')[0]); }
  if (s.type === 'portal') return at(world.portal, 'the Rift Gate');
  return null;
}
// in the caves, below the rock roof?
const caveSpot = (x, y, z) => y !== undefined && world.caveFloor && world.caveFloor(x, z) > 0 && y < world.colH(Math.floor(x), Math.floor(z)) - 3;
// the goal as the hero should walk to it now: a goal down in the caves (or up out of them) leads to the best cave mouth first
function questWay(step = P.step) {
  const g = questGoal(step); if (!g) return null;
  const gIn = caveSpot(g.x, g.y, g.z), pIn = caveSpot(P.pos.x, P.pos.y, P.pos.z), M = world.caveMouths;
  if (gIn === pIn || !M || !M.length) return g;
  let best = null, bd = 1e9;
  for (const m of M) { const d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z) + Math.hypot(g.x - m.x, g.z - m.z); if (d < bd) { bd = d; best = m; } }
  if (!pIn && Math.hypot(best.x - P.pos.x, best.z - P.pos.z) < 5) return g; // at the mouth: now follow the tunnel down
  return { x: best.x, y: best.y, z: best.z, label: pIn ? 'cave mouth (the way out)' : 'cave mouth (the way down)' };
}
function questTarget() { const h = helpMate(), g = questWay(h ? h.q : P.step); return g ? [g.x, g.z] : null; }
// party story focus: a party follows the story of whoever is furthest behind (the leader can pick someone else).
// Heroes further along see that friend's quest in their quest box, compass and map, and earn helper rewards when
// it is done; anyone can switch back to their own quest ("My own quest")
let focusSet = null, helpOff = false, focusHint = '';
const mateQ = new Map(), helpNearT = new Map(), helpPaid = new Set();
function mateObj(pid) { for (const o of others.values()) if (String(o.pid) === String(pid)) return o; return null; }
function partyFocus() {
  const pt = net.party; if (!pt || !Array.isArray(pt.members) || pt.members.length < 2) return null;
  const meId = String(net.id), leader = String(pt.leader);
  // the game master's own story never leads a party: they help, whatever their level or progress
  const isGmPid = (pid) => (String(pid) === meId ? !!account.test : !!(mateObj(pid) || {}).gm);
  const stepOf = (pid) => { if (isGmPid(pid)) return null; if (String(pid) === meId) return P.step; const o = mateObj(pid); return o && o.q >= 0 ? o.q : null; };
  const pick = account.test && focusSet != null ? focusSet : leader === meId ? focusSet : (mateObj(leader) || {}).pf;
  if (pick != null && pick !== '' && pt.members.map(String).includes(String(pick)) && stepOf(pick) != null) return String(pick);
  let best = account.test ? null : meId, bs = account.test ? 1e9 : P.step;
  for (const pid of pt.members) { const st = stepOf(pid); if (st != null && st < bs) { bs = st; best = String(pid); } }
  return best;
}
function helpMate() {
  if (helpOff) return null;
  const pid = partyFocus(); if (pid == null || pid === String(net.id)) return null;
  const o = mateObj(pid); if (!o || !isMate(o)) return null;
  return o.q >= 0 && o.q < quest.length && (o.q < P.step || account.test) ? o : null; // the game master follows anyone
}
function behindMates() { const l = []; for (const o of others.values()) if (isMate(o) && !o.gm && o.q >= 0 && (o.q < P.step || account.test) && o.q < quest.length) l.push(o); return l; }
function toggleHelp() {
  helpOff = !helpOff;
  if (helpOff) toast('Following your own quest', '#ffd75e');
  else { const o = helpMate(); toast(o ? `Following the party: ${o.name || 'your friend'}'s quest` : 'Following the party', '#9fe8a0'); questPeek(8); }
  guideT = 0; guideKey = '';
}
function setPartyFocus(pid) { // leader: whose story the party follows ('' = furthest behind); the game master: whom they help
  if (!net.party || (String(net.party.leader) !== String(net.id) && !account.test)) return;
  focusSet = pid == null || pid === '' || String(focusSet) === String(pid) ? null : String(pid);
  const o = focusSet && focusSet !== String(net.id) ? mateObj(focusSet) : null;
  toast(focusSet == null ? 'The party follows whoever is furthest behind' : `The party follows ${focusSet === String(net.id) ? 'your' : (o && o.name ? o.name + '\'s' : 'their')} story`, '#9fe8a0');
  guideT = 0; guideKey = '';
}
// helper rewards: a friend's story step finished while you were with them helping (once per step per friend)
const HELP_STEP = { kill: 0.12, mini: 0.3, boss: 0.45, trial: 0.3, jewel: 0.45, practice: 0.04, talk: 0.03 };
function helperTick() {
  if (account.test) return; // the game master helps for free
  const hm = helpMate();
  if (hm && hm.pos && Math.hypot(hm.pos.x - P.pos.x, hm.pos.z - P.pos.z) < 80) helpNearT.set(String(hm.pid), time);
  for (const o of others.values()) {
    if (!isMate(o) || !(o.q >= 0)) continue;
    const pid = String(o.pid), prev = mateQ.get(pid); mateQ.set(pid, o.q);
    if (prev == null || o.q !== prev + 1 || prev >= P.step) continue; // only a single step done, one that is behind you
    if (time - (helpNearT.get(pid) || -99) > 25 || helpPaid.has(pid + ':' + prev)) continue;
    helpPaid.add(pid + ':' + prev);
    const st = quest[prev] || {}, f = HELP_STEP[st.type] ?? 0.08, big = f >= 0.12;
    let behind = 0; for (const b of others.values()) if (isMate(b) && b.q >= 0 && b.q < P.step) behind++;
    const r = R.grant(P, { xp: Math.round(D.xpNeed(P.level) * Math.min(0.3, f / Math.max(1, behind))), coins: Math.round((big ? 12 : 4) + P.level * (big ? 2 : 0.5)) }, ST);
    if (big) P.counts.helps = (P.counts.helps || 0) + 1;
    if (big) stinger('quest'); sfx.coin();
    announce(r, `Helper reward: ${o.name || 'your friend'} finished a quest!`);
  }
}
function advance(silent) {
  const s = quest[P.step]; if (!s) return;
  P.step++; P.kc = 0; P.stepT = 0; stuckLvl = 0;
  if (s.id === 'adopt' && P.coach && !P.coach.grad) P.coach.grad = 1; // the Beginner's Road is done: Coach Medal sticker
  cev('step', { i: P.step, id: (quest[P.step] || {}).id || '', prev: s.id || '' });
  if (s.type === 'trial' && !P.trials.includes(s.elem)) { const r = R.passTrial(P, s.elem); if (r.elem) toast(`${ELEMENTS[r.elem].name} learned!`, elemCss(r.elem)); }
  const newSkill = s.unlock !== undefined && R.unlockSkill(P, s.unlock) ? s.unlock : -1;
  if (s.pet && !P.pet) later(silent ? 0.1 : 0.6, adoptPet);
  const g = R.grant(P, s.lv ? { ...s, xp: R.storyXp(P, s) } : s, ST); // behind the chapter's pace: story catch-up XP
  if (!silent) {
    Sfx.play('quest_done'); stinger(s.type === 'boss' ? 'shard' : 'quest'); toast('Quest complete!', '#ffd75e', 'keep');
    if (g.lines.length) toast(g.lines.join('  ·  '), '#ffe9a0', 'keep');
    if (s.type === 'boss' && ZONE_INFO[s.zone].shard) toast(`${ZONE_INFO[s.zone].shard} obtained (${shardCount()}/8)`, ZONE_INFO[s.zone].shardColor, 'keep');
  }
  if (newSkill >= 0) {
    const sk = hero().skills[newSkill]; cev('skillUnlock', { i: newSkill });
    later(silent ? 0.2 : 2, () => { banner((sk.ult ? 'Ultimate unlocked: ' : 'New skill: ') + sk.name, undefined, 'calm'); sfx.level(); fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.5, elemColor(P.elem), 20); });
  }
  if (g.levels) onLevelUp(); else recalc();
  drawShards(); UI.badges(); saveGame(); checkStep();
  if (P.step >= quest.length && !P.ended) { P.ended = true; saveGame(); setTimeout(startEnding, 900); }
}
// some steps complete by themselves (the tutorial "do" steps, a trial already passed, a mini boss already beaten)
function checkStep() {
  const s = quest[P.step]; if (!s) return;
  const w = P.equip.weapon, weaponOk = !!w && ((w.enh || 0) >= 1 || ((ITEMS[w.id] || {}).tier || 0) >= 1 || !coachHas('weaponPlusInBag')); // the sharpened weapon (or one at least as good)
  const errand = s.type === 'do' && P.coach && P.coach.gm && (s.what === 'shop' || s.what === 'smith'); // the game master skipped the lessons: no errands
  const done = errand || (s.type === 'do' && s.what === 'equip' && !!P.equip.armor && weaponOk)
    || (s.type === 'do' && s.what === 'shop' && coachDid('shopBuy') && (coachDid('shopSell') || !coachHas('materialInBag')))
    || (s.type === 'do' && s.what === 'smith' && coachDid('smithEnhance')) || (s.type === 'do' && s.what === 'skill' && (P.skills.some((r) => r > 1) || Object.values(P.passives).some((v) => v > 0))) || (s.type === 'trial' && P.trials.includes(s.elem))
    || (s.type === 'mini' && (P.minis[s.zone + '-' + (s.i || 0)] || 0) > 0); // beaten on the way there: no need to wait for it to come back
  if (done) later(0.4, () => { if (quest[P.step] === s) advance(); });
}
// joining a party that is further along in the story: offer to skip ahead (once per party), or keep your own story
let catchUp = { party: null, ans: null };
function askCatchUp(n) {
  const key = (net.party && net.party.id != null ? 'p' + net.party.id : '') + '@' + (net.room || '');
  if (catchUp.party !== key) catchUp = { party: key, ans: null };
  if (catchUp.ans === 'yes') { adoptStep(n); return; }
  if (catchUp.ans || $('catchPop') || mode !== 'play') return;
  catchUp.ans = 'asking';
  const gap = Math.min(n, quest.length) - P.step, d = document.createElement('div'); d.id = 'catchPop';
  d.innerHTML = `<div class="news-card"><h2>Your party is further in the story</h2><p>Your friends are ${gap} quest${gap === 1 ? '' : 's'} ahead of you. You can skip ahead and play their part of the story together, or keep your own story and play the missed quests yourself.</p><div class="row"><button class="gold" data-a="yes">Skip ahead</button><button data-a="no">Keep my story</button></div></div>`;
  d.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; sfx.ui(); catchUp.ans = b.dataset.a; d.remove(); if (catchUp.ans === 'yes') adoptStep(n); else toast('You keep your own story. You can still fight together!', '#9fe0ff'); });
  exitLock(); document.body.append(d);
}
function adoptStep(n) {
  n = Math.min(n, quest.length); if (n <= P.step) return;
  const from = P.step, lv = P.level, sp = P.sp, co = P.coins;
  while (P.step < n) advance(true);
  if (n - from < 2) { toast('Your party\'s quest moved forward', '#ffd75e'); return; }
  // a big jump: show what the hero got, so the skipped story is not a silent mystery
  const g = [P.level > lv ? `Level ${lv} → ${P.level}` : '', P.sp > sp ? `+${P.sp - sp} skill points` : '', P.coins > co ? `+${P.coins - co} coins` : ''].filter(Boolean);
  const d = document.createElement('div'); d.id = 'catchPop';
  d.innerHTML = `<div class="news-card"><h2>You caught up with your party!</h2><p>You skipped ${n - from} quests.</p>${g.length ? `<ul>${g.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}<p>Now on: ${quest[P.step] ? quest[P.step].text : 'the end of the story'}</p><p>Open Skills to spend your new points!</p><div class="row"><button class="gold" data-a="ok">Let's go!</button></div></div>`;
  d.addEventListener('click', (e) => { if (e.target.closest('button')) { sfx.ui(); d.remove(); } });
  if (!$('catchPop')) { exitLock(); document.body.append(d); }
}
function drawShards() {
  const el = $('shards'); el.innerHTML = ''; const n = shardCount();
  for (const z of SHARD_ZONES) { const i = document.createElement('i'); if (shardWon(z)) { i.className = 'on'; i.style.setProperty('--c', ZONE_INFO[z].shardColor); } i.title = ZONE_INFO[z].shard + (shardWon(z) ? '' : ' (not yet)'); el.append(i); }
  el.title = `Guardian shards: ${n} of 8`;
}

// ------------------------------------------------------------ map
const MAPN = WORLD / 4; // one map pixel per 4 blocks
const mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = MAPN;
const mapCtx = mapImg.getContext('2d'); let mapRow = 0, mapRough = 0; const mapData = mapCtx.createImageData(MAPN, 1);
// The map image is built a little every frame. A rough pass first (one sample per 16 x 16 blocks, a quarter of the cost
// of 31 full rows) so the whole map can be read within seconds, then the full rows replace it from the top. `ms`:
// the time this frame may spend (small while playing, much more while the map itself is open).
const MAP_ROUGH = 4, MAPR = MAPN / MAP_ROUGH; let mapRedrawT = 0;
function mapStep(ms) {
  const o = {}, t0 = performance.now();
  while (mapRough < MAPR) {
    const z = mapRough * MAP_ROUGH * 4 + MAP_ROUGH * 2;
    for (let i = 0; i < MAPR; i++) { calcColumn(i * MAP_ROUGH * 4 + MAP_ROUGH * 2, z, o); const c = mapColor(o); mapCtx.fillStyle = `rgb(${c[0] | 0},${c[1] | 0},${c[2] | 0})`; mapCtx.fillRect(i * MAP_ROUGH, mapRough * MAP_ROUGH, MAP_ROUGH, MAP_ROUGH); }
    mapRough++; if (performance.now() - t0 > ms) return;
  }
  while (mapRow < MAPN) {
    const d = mapData.data;
    for (let x = 0; x < MAPN; x++) { calcColumn(x * 4 + 2, mapRow * 4 + 2, o); const c = mapColor(o), j = x * 4; d[j] = c[0]; d[j + 1] = c[1]; d[j + 2] = c[2]; d[j + 3] = 255; }
    mapCtx.putImageData(mapData, 0, mapRow); mapRow++;
    if (performance.now() - t0 > ms) return;
  }
}
function drawMini() {
  const g = $('miniC').getContext('2d'), S = $('miniC').width, span = 150; // blocks across
  g.imageSmoothingEnabled = false; g.fillStyle = '#16365a'; g.fillRect(0, 0, S, S);
  g.drawImage(mapImg, (P.pos.x - span / 2) / 4, (P.pos.z - span / 2) / 4, span / 4, span / 4, 0, 0, S, S);
  g.imageSmoothingEnabled = true; g.drawImage(fogCanvas(), (P.pos.x - span / 2) / 16, (P.pos.z - span / 2) / 16, span / 16, span / 16, 0, 0, S, S); g.imageSmoothingEnabled = false;
  const dot = (x, z, c, r = 3) => { let dx = (x - P.pos.x) / span * S, dz = (z - P.pos.z) / span * S; const l = Math.hypot(dx, dz), m = S / 2 - 6; if (l > m) { dx *= m / l; dz *= m / l; } g.fillStyle = c; g.beginPath(); g.arc(S / 2 + dx, S / 2 + dz, r, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); };
  for (const w of world.waystones) if (Math.hypot(w.x - P.pos.x, w.z - P.pos.z) < span / 2) dot(w.x, w.z, P.ways.includes(w.id) && wayOpen(w) ? '#40e0ff' : '#777', 3);
  for (const m of mobs) if (Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < span / 2) dot(m.pos.x, m.pos.z, m.big ? '#c040ff' : '#ff4040', m.big ? 4 : 2);
  for (const o of others.values()) dot(o.pos.x, o.pos.z, '#40c8ff', 4);
  const t = questTarget(); if (t) dot(t[0], t[1], '#ffd75e', 4.5);
  g.save(); g.translate(S / 2, S / 2); g.rotate(-P.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
}
// ---- fog of war: the map stays dark until you have been near a place (16-block cells); the city is always known
const FOGN = WORLD / 16, fogBits = new Uint8Array(FOGN * FOGN), fogImg = document.createElement('canvas'); fogImg.width = fogImg.height = FOGN;
const fogCtx = fogImg.getContext('2d'), fogData = fogCtx.createImageData(FOGN, FOGN);
let fogDirty = true, fogT = 0;
function fogReset(str) {
  fogBits.fill(0);
  if (str) { try { const b = atob(str); for (let i = 0; i < b.length && i * 8 < fogBits.length; i++) { const v = b.charCodeAt(i); for (let k = 0; k < 8; k++) if (v & (1 << k)) fogBits[i * 8 + k] = 1; } } catch (e) { /* bad save field */ } }
  const c = world.city; if (c) for (let z = Math.floor(c.z0 / 16) - 1; z <= Math.ceil(c.z1 / 16); z++) for (let x = Math.floor(c.x0 / 16) - 1; x <= Math.ceil(c.x1 / 16); x++) if (x >= 0 && z >= 0 && x < FOGN && z < FOGN) fogBits[z * FOGN + x] = 1;
  fogDirty = true;
}
function fogRevealAt(x, z, R0) {
  const px = Math.floor(x / 16), pz = Math.floor(z / 16);
  for (let k = pz - R0; k <= pz + R0; k++) for (let i = px - R0; i <= px + R0; i++) if (i >= 0 && k >= 0 && i < FOGN && k < FOGN && (i - px) ** 2 + (k - pz) ** 2 <= R0 * R0 + 1) fogBits[k * FOGN + i] = 1;
  fogDirty = true;
}
function fogString() { let out = ''; for (let i = 0; i < fogBits.length; i += 8) { let v = 0; for (let k = 0; k < 8; k++) if (fogBits[i + k]) v |= 1 << k; out += String.fromCharCode(v); } return btoa(out); }
const fogKnown = (x, z) => { const cx = Math.floor(x / 16), cz = Math.floor(z / 16); return cx >= 0 && cz >= 0 && cx < FOGN && cz < FOGN && fogBits[cz * FOGN + cx] === 1; };
function fogReveal(dt) {
  fogT -= dt; if (fogT > 0) return; fogT = 0.5;
  const R0 = 4, px = Math.floor(P.pos.x / 16), pz = Math.floor(P.pos.z / 16);
  for (let z = pz - R0; z <= pz + R0; z++) for (let x = px - R0; x <= px + R0; x++) {
    if (x < 0 || z < 0 || x >= FOGN || z >= FOGN || (x - px) ** 2 + (z - pz) ** 2 > R0 * R0 + 1) continue;
    const i = z * FOGN + x; if (!fogBits[i]) { fogBits[i] = 1; fogDirty = true; }
  }
}
function fogCanvas() {
  if (fogDirty) { fogDirty = false; const d = fogData.data; for (let i = 0; i < fogBits.length; i++) { d[i * 4] = 6; d[i * 4 + 1] = 8; d[i * 4 + 2] = 16; d[i * 4 + 3] = fogBits[i] ? 0 : 255; } fogCtx.putImageData(fogData, 0, 0); }
  return fogImg;
}
// ---- world map with pan and zoom (drag, pinch, mouse wheel, + / − buttons)
const mapView = { x: WORLD / 2, z: WORLD / 2, zoom: 1, ptrs: new Map(), pinch: 0 };
function openMap(pick) {
  if (mode !== 'play' || modal || P.down) return;
  mapPick = pick || null;
  modal = 'map'; exitLock(); show('mapview'); if (!pick) cev('mapOpen');
  { const s = quest[P.step]; if (s && s.type === 'do' && s.what === 'map') { // with Quill on, the step ends when the map is closed (after his tour of the tabs)
    if (P.coach && P.coach.on !== 'off' && !P.coach.grad) mapStepPend = s; else later(0.3, () => { if (quest[P.step] === s) advance(); }); } }
  CITYMAP.refresh(); mapShowCity(!pick && world.inCity(P.pos.x, P.pos.z));
}
// ---- the Item Catalogue's Map buttons (js/catalogui.js): open the map centred on the place, with a gold ring on it.
// t = { zone, npc?, place? } (catalog.js src.map): an NPC, a named place (guardian arena, temple, potion place) or a whole dimension.
function catalogSpot(t) {
  if (!t) return null;
  const zi = ZONE_INFO[t.zone] || {}, nm = (s) => String(s || '').replace('Dimension of ', '');
  if (t.npc) {
    const n = npcs.find((q) => q.key === t.npc); if (n) return { x: n.pos.x, z: n.pos.z, label: n.name };
    const s = world.npcSpots && world.npcSpots[t.npc]; if (s) return { x: s[0], z: s[2], label: NPC_NAMES[t.npc] || '' };
  }
  if (t.place) {
    if (zi.boss && zi.boss.arena && zi.boss.arena.name === t.place) { const a = arenaOf(t.zone); if (a) return { x: a.x, z: a.z, label: t.place }; }
    for (const e in world.temples || {}) if (TEMPLE_NAME[e] === t.place) { const m = world.temples[e]; return { x: m.x, z: m.z, label: t.place }; }
    for (const A of (world.sea && world.sea.airs) || []) if (A.name === t.place) return { x: A.x, z: A.z, label: t.place }; // Sunken Sea domes and Port Coral
    for (const k in world.special || {}) { const a = world.special[k]; if (!a || a.name !== t.place) continue; const e = k === 'sky' ? a.launch : a.entrance; return e ? { x: e[0], z: e[2], label: t.place } : { x: a.x, z: a.z, label: t.place }; }
  }
  const zn = ZONES[t.zone]; if (!zn || !zn.c) return null;
  return { x: zn.c[0], z: zn.c[1], label: nm(zi.name) || 'here', big: true };
}
function openMapAt(t) {
  openMap(); if (modal !== 'map') return;
  const m = catalogSpot(t); if (!m) return;
  mapMark = m;
  const city = !m.big && !!world.city && world.inCity(m.x, m.z);
  mapShowCity(city); // sets the zoom for that tab, then centre on the spot
  if (!city) mapView.zoom = m.big ? 1.6 : 3;
  mapView.x = m.x; mapView.z = m.z; renderMap();
}
function drawMapMark(g, X, Z, dpr) {
  const m = mapMark; if (!m) return;
  const x = X(m.x), y = Z(m.z), r = (m.big ? 34 : 17) * dpr;
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.lineJoin = 'round';
  g.lineWidth = 7 * dpr; g.strokeStyle = 'rgba(0,0,0,.65)'; g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke();
  g.lineWidth = 4 * dpr; g.strokeStyle = '#ffd75e'; g.setLineDash(m.big ? [10 * dpr, 7 * dpr] : []); g.beginPath(); g.arc(x, y, r, 0, 7); g.stroke(); g.setLineDash([]);
  if (m.label) {
    g.font = `900 ${Math.round(13 * dpr)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const tw = g.measureText(m.label).width + 16 * dpr, th = 22 * dpr, ly = m.big ? y + r + th / 2 + 4 * dpr : Math.max(th / 2 + 4 * dpr, y - r - th / 2 - 4 * dpr); // a dimension: below (its name is drawn above)
    g.fillStyle = '#ffd75e'; g.strokeStyle = '#10131f'; g.lineWidth = 2 * dpr; g.beginPath(); g.roundRect ? g.roundRect(x - tw / 2, ly - th / 2, tw, th, 8 * dpr) : g.rect(x - tw / 2, ly - th / 2, tw, th); g.fill(); g.stroke();
    g.fillStyle = '#2a1a00'; g.fillText(m.label, x, ly + dpr * 0.5);
  }
  g.restore();
}
// ---- the detailed city map (js/citymap.js): a City / World tab pair; City is the default while you are inside the walls
const CITYMAP = createCityMap({ world, B, BLOCKS, WH, WORLD, tileCanvas, names: NPC_NAMES });
let mapCity = false;
const mapTabs = CITYMAP.mountTabs($('mapSide'), (city) => mapShowCity(city));
function mapShowCity(city) {
  const was = mapCity; mapCity = !!city && !!world.city;
  if (mapCity) { const c = CITYMAP.center(), inC = world.inCity(P.pos.x, P.pos.z); mapView.x = inC ? c[0] + (P.pos.x - c[0]) * 0.3 : c[0]; mapView.z = inC ? c[1] + (P.pos.z - c[1]) * 0.3 : c[1]; mapView.zoom = CITYMAP.fitZoom() * 1.12; }
  else { mapView.x = P.pos.x; mapView.z = P.pos.z; if (mapView.zoom < 1.5 || was) mapView.zoom = 2; }
  if (mapTabs) mapTabs.set(mapCity, !!mapPick);
  renderMap();
}
function mapSize() { const cv = $('bigmap'), r = cv.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), w = Math.max(64, Math.round(r.width * dpr)), h = Math.max(64, Math.round(r.height * dpr)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } return { cv, w, h, dpr }; }
function mapClamp() { if (mapCity) return CITYMAP.clamp(mapView); mapView.zoom = clamp(mapView.zoom, 1, 15); const half = WORLD / 2 / mapView.zoom; mapView.x = clamp(mapView.x, half, WORLD - half); mapView.z = clamp(mapView.z, half, WORLD - half); }
function renderMap() {
  if (modal !== 'map') return;
  mapClamp();
  const { cv, w, h, dpr } = mapSize(), g = cv.getContext('2d'), { base, cy } = mapGeom(g, w, h, dpr), k = base * mapView.zoom; // canvas pixels per block
  const ox = w / 2 - mapView.x * k, oz = cy - mapView.z * k, X = (x) => ox + x * k, Z = (z) => oz + z * k;
  if (mapCity) {
    const home = null, others2 = [...others.values()].filter((o) => o.pos).map((o) => ({ x: o.pos.x, z: o.pos.z, mate: isMate(o), name: o.name }));
    const r = CITYMAP.draw({ g, w, h, dpr, k, X, Z, me: { x: P.pos.x, z: P.pos.z, yaw: P.yaw }, home, others: others2, quest: questTarget(), worldImg: mapImg });
    drawMapMark(g, X, Z, dpr); return r;
  }
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#060810'; g.fillRect(0, 0, w, h);
  g.imageSmoothingEnabled = false; g.drawImage(mapImg, X(0), Z(0), WORLD * k, WORLD * k);
  g.imageSmoothingEnabled = true; g.drawImage(fogCanvas(), X(0), Z(0), WORLD * k, WORLD * k);
  const fs = (n) => `bold ${Math.round(n * dpr)}px sans-serif`;
  // The legend sits in a bar at the bottom (wrapped to two lines on a phone); markers are drawn at once and keep
  // their box; the text labels are placed after them, most important first, each in the first free spot around its
  // marker (above, below, right, left), kept inside the map, never on top of another label or marker, one per name.
  const legend = mapKey(g, w, dpr, MAP_KEY, MAP_HINT), top0 = mapPick ? 26 * dpr : 0, bot0 = h - legend.h;
  const marks = [], boxes = [], labels = []; // boxes of the markers, of the placed labels
  const over = (list, r) => { for (const b of list) if (r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]) return true; return false; };
  const reserve = (px, py, rw, rh) => marks.push([px - rw / 2, py - rh / 2, px + rw / 2, py + rh / 2]);
  const seen = (x, z) => fogKnown(x, z);
  const glyph = (x, z, t, c, n = 13) => { const px = X(x), py = Z(z); g.font = fs(n); g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 3 * dpr; g.strokeStyle = '#000'; g.strokeText(t, px, py); g.fillStyle = c; g.fillText(t, px, py); reserve(px, py, n * dpr, n * dpr); };
  const shape = (x, z, c, pts) => { g.fillStyle = c; g.strokeStyle = '#000'; g.lineWidth = 1.5 * dpr; g.beginPath(); pts.forEach((p, i) => (i ? g.lineTo(X(x) + p[0] * dpr, Z(z) + p[1] * dpr) : g.moveTo(X(x) + p[0] * dpr, Z(z) + p[1] * dpr))); g.closePath(); g.fill(); g.stroke(); reserve(X(x), Z(z), 14 * dpr, 14 * dpr); };
  // a text label: pr = priority (lower first), n = font size, gap = css px from the marker, force = always drawn (zone names, the city)
  const want = (x, z, text, c, pr, n = 12, o = {}) => labels.push({ x, z, text, c, pr, n, gap: o.gap ?? 8, free: !!o.free, force: !!o.force, alpha: o.alpha || 1 });
  g.lineJoin = 'round';
  for (let z = 0; z < ZONE_INFO.length; z++) { const a = arenaOf(z); if (a && seen(a.x, a.z)) shape(a.x, a.z, P.bosses[z] ? '#8a60a0' : '#c040ff', [[0, -8], [7, 6], [-7, 6]]); }
  (world.rifts || []).forEach((r) => { if (r && seen(r.x, r.z)) glyph(r.x, r.z, '⚡', '#b48cff'); });
  for (const z in world.vaults || {}) { const v = world.vaults[z]; if (v && seen(v.x, v.z)) glyph(v.x, v.z, '◈', P.vaults[z] ? '#888' : '#ffd75e'); }
  for (const e in world.temples || {}) { const t = world.temples[e]; if (!seen(t.x, t.z)) continue; shape(t.x, t.z, elemCss(e), [[0, -7], [7, 0], [0, 7], [-7, 0]]); if (P.trials.includes(e)) glyph(t.x, t.z, '✓', '#000', 10); }
  for (let z = 0; z < ZONE_INFO.length; z++) lairList(z).forEach((l, i) => { if (seen(l.x, l.z) || questTargetIs(l.x, l.z)) glyph(l.x, l.z, '✖', P.minis[z + '-' + i] ? '#a08080' : '#ff5040'); });
  const cell = world.npcSpots && world.npcSpots.princessCell; if (cell && P.side.royal4 && !P.side.royal4.f) glyph(cell[0], cell[2], '♛', '#ffb0ff', 15);
  for (const [key, ic, col] of [['abyss', '🫧', '#7ad0ff'], ['sky', '☁', '#e8f6ff'], ['magma', '🔥', '#ff8a3c']]) { // potion-only places: the way in (well, launch ledge, lava passage), once explored
    const a = world.special && world.special[key]; if (!a) continue; const e = key === 'sky' ? a.launch : a.entrance; if (!e || !seen(e[0], e[2])) continue;
    glyph(e[0], e[2], ic, col, 14); if (mapView.zoom > 1.2) want(e[0], e[2], a.name, col, 5, 11);
  }
  const inCityRing = (x, z) => world.city && Math.hypot(x - world.city.cx, z - world.city.cz) < 60;
  for (const l of world.landmarks || []) if (seen(l.x, l.z) && !inCityRing(l.x, l.z)) { glyph(l.x, l.z, '✦', '#d8f0c0'); if (mapView.zoom > 5) want(l.x, l.z, l.name, '#d8f0c0', 4, 11); } // the far landmarks of world v6
  for (const zz in world.towns || {}) { const t = world.towns[zz]; if (t && seen(t.x, t.z)) want(t.x, t.z, '⌂ ' + (t.name || 'Town'), '#ffe9a0', 2, 12, { gap: 9 }); }
  for (const ws of world.waystones) {
    if (!seen(ws.x, ws.z)) continue;
    const on = wayOpen(ws), s = ws.id.startsWith('post') ? 3 : 4;
    shape(ws.x, ws.z, on ? '#40e0ff' : '#666', [[-s, -s], [s, -s], [s, s], [-s, s]]);
    if (on && mapView.zoom > 1.6 && !inCityRing(ws.x, ws.z)) want(ws.x, ws.z, ws.name, '#e8f8ff', 6, 11);
  }
  if (world.city) want(world.city.cx, world.city.cz, '♜ Valley City', '#ffd75e', 0, 14, { gap: 0, free: true, force: true });
  ZONES.forEach((zn, i) => { if (seen(zn.c[0], zn.c[1]) || i === 0) want(zn.c[0], zn.c[1] - 44, ZONE_INFO[i].name.replace('Dimension of ', '').toUpperCase(), '#fff', 1, 14, { gap: 0, free: true, force: true, alpha: 0.92 }); });
  // reserve the spots drawn on top afterwards: the quest marker, other heroes, the catalogue's ring, the hero's arrow
  const t = questTarget(); if (t) reserve(X(t[0]), Z(t[1]), 20 * dpr, 20 * dpr);
  for (const o of others.values()) reserve(X(o.pos.x), Z(o.pos.z), 12 * dpr, 12 * dpr);
  if (mapMark) { const r = (mapMark.big ? 34 : 17) * dpr; reserve(X(mapMark.x), Z(mapMark.z), r * 2 + 8 * dpr, r * 2 + 8 * dpr); }
  reserve(X(P.pos.x), Z(P.pos.z), 22 * dpr, 22 * dpr); const meBox = marks[marks.length - 1];
  labels.sort((a, b) => a.pr - b.pr);
  const used = new Set(), pad = 3 * dpr;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const L of labels) {
    const key = L.text.replace(/^[^A-Za-z]+/, '').toLowerCase(); if (used.has(key)) continue; // "⌂ Dune Rest" and the waystone "Dune Rest": once
    const ax = X(L.x), ay = Z(L.z); if (ax < 0 || ax > w || ay < top0 || ay > bot0) continue; // its place is off the view
    g.font = fs(L.n); const tw = g.measureText(L.text).width + 4 * dpr, th = L.n * dpr * 1.2, gp = L.gap * dpr;
    const cands = L.free ? [0, -1.1, 1.1, -2.2, 2.2].map((f) => [0, f * th]) : [[0, -(gp + th / 2)], [0, gp + th / 2], [gp + tw / 2, 0], [-(gp + tw / 2), 0]];
    let pick = null, first = null;
    // a free spot first; a town or a zone may then cover other markers (never a label or the hero's arrow)
    for (const strict of L.pr <= 2 ? [true, false] : [true]) {
      for (const [dx, dy] of cands) {
        const cx = clamp(ax + dx, tw / 2 + pad, w - tw / 2 - pad), cy = clamp(ay + dy, top0 + th / 2 + pad, bot0 - th / 2 - pad), r = [cx - tw / 2, cy - th / 2, cx + tw / 2, cy + th / 2];
        if (!first) first = [cx, cy, r];
        if (!over(boxes, r) && !over(strict ? marks : [meBox], r)) { pick = [cx, cy, r]; break; }
      }
      if (pick) break;
    }
    if (!pick && L.force) pick = first; if (!pick) continue;
    used.add(key); boxes.push(pick[2]);
    g.globalAlpha = L.alpha; g.lineWidth = 3 * dpr; g.strokeStyle = '#000'; g.strokeText(L.text, pick[0], pick[1]); g.fillStyle = L.c; g.fillText(L.text, pick[0], pick[1]); g.globalAlpha = 1;
  }
  g.textBaseline = 'alphabetic';
  if (t) { g.fillStyle = '#ffd75e'; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(X(t[0]), Z(t[1]), 8 * dpr, 0, 7); g.fill(); g.stroke(); g.font = fs(13); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#000'; g.fillText('!', X(t[0]), Z(t[1]) + 0.5 * dpr); g.textBaseline = 'alphabetic'; }
  for (const o of others.values()) { g.fillStyle = isMate(o) ? '#40ff90' : '#40c8ff'; g.strokeStyle = '#000'; g.lineWidth = 2 * dpr; g.beginPath(); g.arc(X(o.pos.x), Z(o.pos.z), 5 * dpr, 0, 7); g.fill(); g.stroke(); }
  drawMapMark(g, X, Z, dpr);
  g.save(); g.translate(X(P.pos.x), Z(P.pos.z)); g.rotate(-P.yaw); g.scale(dpr, dpr); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -10); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.stroke(); g.restore();
  legend.draw(h);
  if (mapRow < MAPN) { g.font = fs(12); g.textAlign = 'right'; g.textBaseline = 'top'; g.lineWidth = 3 * dpr; g.strokeStyle = '#000'; const s = `Drawing the map… ${Math.round(mapRow / MAPN * 100)}%`; g.strokeText(s, w - 8 * dpr, top0 + 6 * dpr); g.fillStyle = '#ffe9a0'; g.fillText(s, w - 8 * dpr, top0 + 6 * dpr); g.textBaseline = 'alphabetic'; }
  if (mapPick) { // game master pick mode: a gold bar on top says what a tap does
    g.fillStyle = 'rgba(90,50,10,.85)'; g.fillRect(0, 0, w, 26 * dpr); g.fillStyle = '#ffe07a'; g.font = fs(13); g.textAlign = 'center';
    g.fillText('GAME MASTER: ' + mapPick.text, w / 2, 18 * dpr);
  }
}
// the world map's key (drawn by mapKey of js/citymap.js) and the drag / zoom hint
const MAP_KEY = [['■', '#40e0ff', 'waystone'], ['▲', '#c040ff', 'guardian'], ['◆', '#9fe0ff', 'temple'], ['✖', '#ff5040', 'mini boss'], ['⌂', '#ffe9a0', 'town'], ['✦', '#d8f0c0', 'landmark'], ['⚡', '#b48cff', 'rift'], ['◈', '#ffd75e', 'vault'], ['🫧☁🔥', '#fff', 'potion places'], ['●', '#ffd75e', 'quest']];
const MAP_HINT = isTouch ? 'drag to move · pinch to zoom' : 'drag to move · scroll to zoom';
// the map's geometry: the world (or the city) fits the part of the canvas above the key
function mapGeom(g, w, h, dpr) { const kh = mapCity ? CITYMAP.keyH(g, w, dpr) : mapKey(g, w, dpr, MAP_KEY, MAP_HINT).h, hu = h - kh; return { base: Math.min(w, hu) / WORLD, cy: hu / 2 }; }
const questTargetIs = (x, z) => { const t = questTarget(); return !!t && Math.hypot(t[0] - x, t[1] - z) < 8; };
function mapZoomBy(f, cx, cy) {
  const { cv, w, h, dpr } = mapSize(), r = cv.getBoundingClientRect(), { base, cy: my } = mapGeom(cv.getContext('2d'), w, h, dpr);
  if (cx !== undefined) { const px = (cx - r.left) * (w / r.width), pz = (cy - r.top) * (h / r.height), k0 = base * mapView.zoom, wx = mapView.x + (px - w / 2) / k0, wz = mapView.z + (pz - my) / k0; mapView.zoom *= f; mapClamp(); const k1 = base * mapView.zoom; mapView.x = wx - (px - w / 2) / k1; mapView.z = wz - (pz - my) / k1; }
  else mapView.zoom *= f;
  renderMap();
}
(() => {
  const cv = $('bigmap'); if (!cv) return;
  cv.style.touchAction = 'none';
  let tap = null; // a tap (not a drag) in game master pick mode picks that spot
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); mapView.ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); mapView.pinch = 0; tap = mapView.ptrs.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null; });
  const end = (e) => {
    mapView.ptrs.delete(e.pointerId); mapView.pinch = 0;
    if (e.type === 'pointerup' && tap && tap.id === e.pointerId && mapPick && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 10) {
      const { w, h, dpr } = mapSize(), r = cv.getBoundingClientRect(), { base, cy } = mapGeom(cv.getContext('2d'), w, h, dpr), k = base * mapView.zoom;
      const wx = mapView.x + ((e.clientX - r.left) * (w / r.width) - w / 2) / k, wz = mapView.z + ((e.clientY - r.top) * (h / r.height) - cy) / k;
      const pk = mapPick; if (wx >= 1 && wz >= 1 && wx < WORLD - 1 && wz < WORLD - 1) { sfx.ui(); pk.fn(wx, wz); }
    }
    tap = null;
  };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('pointermove', (e) => {
    const p = mapView.ptrs.get(e.pointerId); if (!p) return;
    const { w, h, dpr } = mapSize(), r = cv.getBoundingClientRect(), k = mapGeom(cv.getContext('2d'), w, h, dpr).base * mapView.zoom * (r.width / w);
    if (mapView.ptrs.size === 1) { mapView.x -= (e.clientX - p.x) / k; mapView.z -= (e.clientY - p.y) / k; p.x = e.clientX; p.y = e.clientY; renderMap(); return; }
    p.x = e.clientX; p.y = e.clientY;
    const [a, b] = [...mapView.ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
    if (mapView.pinch > 0 && d > 0) mapZoomBy(d / mapView.pinch, (a.x + b.x) / 2, (a.y + b.y) / 2);
    mapView.pinch = d;
  });
  cv.addEventListener('wheel', (e) => { e.preventDefault(); mapZoomBy(e.deltaY < 0 ? 1.2 : 1 / 1.2, e.clientX, e.clientY); }, { passive: false });
  const btn = (id, fn) => { const b = $(id); if (b) b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); };
  btn('mapZoomIn', () => mapZoomBy(1.4)); btn('mapZoomOut', () => mapZoomBy(1 / 1.4)); btn('mapCenter', () => { mapView.x = P.pos.x; mapView.z = P.pos.z; renderMap(); });
  addEventListener('resize', () => renderMap());
})();
// ---- the game menu (js/gamemenu.js): one board of sections; Bag, Skills, Quests and Map stay on the HUD
const GMENU = initGameMenu({
  P: () => P, isTouch, isGM: () => !!account.test, user: () => account.user || '?', trainingDone: () => trainingDone(),
  portrait: () => portraits[P.hero] || '', heroLine: () => { const h = hero(); return `${h.name}, ${h.title} · level ${P.level} · ${Math.round(P.playTime / 60)} min played`; },
  netInfo: () => (net.on ? `${net.room} · ${Object.keys(net.roster).length || 1} online${net.party ? ` · party of ${net.party.members.length}` : ''}` : 'Offline right now'),
  actItems: () => ACT.menuItems(),
  openUI: (n, o) => openUI(n, o), openMap: () => { closeModal(); openMap(); }, openGM: () => openGM(), openControls: () => openControls(),
  musicOn: () => musicOn, setMusic: (on) => setMusicOn(on), sfxLevel: () => sfxLvl, setSfxLevel: (n) => setSfxLevel(n), sfxLevelName: (n) => SFX_LEVEL_NAMES[n],
  arStyle: () => arGuide.style, arStyleName: (s) => AR_NAMES[s] || 'Off', setArStyle: (s) => setArStyle(s), nextArStyle: () => AR_STYLES[(AR_STYLES.indexOf(arGuide.style) + 1) % AR_STYLES.length],
  fpsCap: () => fpsCap, fpsCapName: (c) => FPS_NAMES[c], setFpsCap, nextFpsCap: () => FPS_CAPS[(FPS_CAPS.indexOf(fpsCap) + 1) % FPS_CAPS.length], fpsShow: () => fpsShow, setFpsShow, resMode: () => resMode, setResMode, fxOn: (k) => life.opt[k], setFx, screenInfo: () => { const v = window.visualViewport, c = renderer.domElement, cs = getComputedStyle(document.documentElement), sa = (k) => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;visibility:hidden;padding-' + k + ':env(safe-area-inset-' + k + ')'; document.body.appendChild(d); const r = getComputedStyle(d)['padding' + k[0].toUpperCase() + k.slice(1)]; d.remove(); return r; }; toast(`inner ${innerWidth}x${innerHeight} · client ${document.documentElement.clientWidth}x${document.documentElement.clientHeight} · visual ${v ? Math.round(v.width) + 'x' + Math.round(v.height) : '-'} · screen ${screen.width}x${screen.height} · canvas ${c.clientWidth}x${c.clientHeight} · safe t${sa('top')} b${sa('bottom')} · standalone ${navigator.standalone === true || matchMedia('(display-mode: standalone)').matches ? 'yes' : 'no'} · dpr ${devicePixelRatio}`, '#9fd8ff', 'now'); }, viewDist: () => world.viewBase, viewName: (v) => v * 16 + ' blocks' + (v === VIEW_DEF ? ' (default)' : ''), nextView: () => VIEW_OPTS[(VIEW_OPTS.indexOf(world.viewBase) + 1) % VIEW_OPTS.length], setViewDist, speedTest,
  camDist: () => camSet, camDistName: (k) => CAM_NAMES[k], setCamDist: (k) => setCamDist(k), nextCamDist: () => CAM_ORDER[(CAM_ORDER.indexOf(camSet) + 1) % CAM_ORDER.length],
  arMates: () => store.get('aod_armates') !== '0', setArMates: (on) => store.set('aod_armates', on ? '1' : '0'), quality: () => G.quality(), setQuality: (q) => G.setQuality(q),
  fullscreen: () => goFullscreen(true), isFull: () => !!document.fullscreenElement,
  save: () => { saveGame(); toast('Game saved'); }, quit: () => { saveGame(true); net.stop(); voice.stop(); account.flush().finally(() => location.reload()); },
  whatsNew: { desc: () => `Version ${VERSION}: what changed in every update`, open: () => openUI('news') },
  wardrobeDesc: () => { const w = wardrobeAway(); return w ? `Visit the Heroes' Hall mirror to change your style (${w.short})` : 'Skin, hair, outfit and eye colours'; },
  controlsDesc: () => `${ctlName()} · auto-aim ${CTL.aim ? 'on' : 'off'}`,
  coachOn: () => (P.coach ? P.coach.on : 'full'), setCoachOn: (v) => { setCoachOn(v); GMENU.refresh && GMENU.refresh(); }, coachSay: () => !!(P.coach && P.coach.say), setCoachSay: (b) => { P.coach.say = b ? 1 : 0; saveGame(); },
  coachCalm: () => !!(P.coach && P.coach.calm), setCoachCalm: (b) => { P.coach.calm = b ? 1 : 0; coachTick(); saveGame(); }, coachGrad: () => !!(P.coach && P.coach.grad), gmSkipBeginner: (k) => gmSkipBeginner(k),
  close: () => closeModal(), isOpen: () => modal === 'menu' && $('menu').classList.contains('gm'), sfx: () => sfx.ui(),
});
function showGameMenu() {
  if (modal !== 'menu') UI.guardTap();
  modal = 'menu'; menuBack = false; exitLock(); show('menu'); $('menu').classList.add('gm'); show('gameMenu'); show('menuBack', false); GMENU.open(); cev('menuOpen');
}
function openPause() {
  if (mode !== 'play' || modal || P.down) return;
  showGameMenu();
}
function setMusicOn(on) { musicOn = on; store.set('aod_music', on ? '1' : '0'); try { Music.setEnabled(on); } catch (e) { /* no music */ } const b = $('bMusic'); if (b) b.textContent = '♪ Music: ' + (on ? 'On' : 'Off'); }
function goFullscreen(toggle) {
  try {
    if (document.fullscreenElement) { if (toggle) document.exitFullscreen(); return; }
    const el = document.documentElement, rq = el.requestFullscreen || el.webkitRequestFullscreen;
    if (rq) { const p = rq.call(el); if (p && p.then) p.then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) { /* unsupported */ } }).catch(() => {}); }
  } catch (e) { /* not allowed */ }
}
function flash() { const f = $('flash'); f.style.transition = 'none'; f.style.opacity = 1; requestAnimationFrame(() => requestAnimationFrame(() => { f.style.transition = 'opacity .8s'; f.style.opacity = 0; })); }

// ------------------------------------------------------------ HUD
const hudCache = {};
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const e = $(id); if (e) e.textContent = v; } }
function setHtml(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; const e = $(id); if (e) e.innerHTML = v; } }
function setCls(el, c, on) { if (el.classList.contains(c) !== on) el.classList.toggle(c, on); }
const BUFF_NAME = { atk: 'ATK', guard: 'GUARD', speed: 'SPEED', regen: 'MEND', xp: 'XP', cdr: 'FOCUS', crit: 'CRIT', lifesteal: 'LIFE', elem: 'RUNE', coin: 'LUCK' };
const skEls = [0, 1, 2, 3].map((i) => { const el = $('sk' + i); return el ? { el, nm: el.querySelector('.nm'), cd: el.querySelector('.cd'), key: el.querySelector('.key') } : null; });
// HP bar: the red fill drops at once and a pale "lag" bar drains after it; the frame flashes on a hit, glows on a heal
function hudHp() {
  const f = clamp(P.hp / P.maxHp, 0, 1), w = (f * 100).toFixed(1), prev = hudCache.hpW; if (prev === w) return; hudCache.hpW = w;
  const bar = $('hpBar'), fr = $('heroFrame'), drop = prev !== undefined && +w < +prev, big = prev !== undefined && +prev - +w >= 2;
  setCls(bar, 'heal', !drop); $('hpFill').style.width = w + '%'; $('hpLag').style.width = w + '%';
  setCls($('stats'), 'low', f > 0 && f < 0.3);
  if (big && fr) { fr.classList.remove('hit'); void fr.offsetWidth; fr.classList.add('hit'); }
}
function updateHud() {
  synHud();
  hudHp(); setText('hpText', `${Math.ceil(P.hp)} / ${P.maxHp}`);
  { const w = clamp(P.xp / xpNeed(P.level) * 100, 0, 100).toFixed(1) + '%'; if (hudCache.xpW !== w) { hudCache.xpW = w; $('xpFill').style.width = w; $('xpBar').title = `XP ${P.xp | 0} / ${xpNeed(P.level)}`; } }
  setText('pName', P.name); setText('pTitle', hero().title); setText('lvl', String(P.level));
  if (hudCache.por !== P.hero) { hudCache.por = P.hero; const im = $('portraitImg'); if (im) im.src = portraits[P.hero] || ''; $('portrait').title = `${hero().name}, ${hero().title}`; }
  if (hudCache.pel !== P.elem) { hudCache.pel = P.elem; $('portrait').dataset.elem = P.elem || 'none'; }
  { // sun and moon dial: the sun climbs from the left horizon to the right by day, the moon by night
    const a = sunAngle(dayPhase()), hr = (a / (Math.PI * 2) * 24 + 6) % 24, night = a > Math.PI, deg = Math.round((night ? a - Math.PI : a) * 180 / Math.PI - 90);
    const t = String(hr | 0).padStart(2, '0') + ':' + String((hr % 1) * 60 | 0).padStart(2, '0'); setText('clockT', t);
    const k = deg + (night ? 'n' : 'd'); if (hudCache.dial !== k) { hudCache.dial = k; const c = $('clock'); c.style.setProperty('--a', deg + 'deg'); setCls(c, 'night', night); c.title = (night ? 'Night' : 'Day') + ' · ' + t; }
  }
  setText('coins', String(P.coins)); const pc = R.potionCount(P); setText('pots', String(pc));
  setText('spText', String(P.sp)); { const e = $('spText'); if (e) setCls(e, 'has', P.sp > 0); }
  { const b = P.deb, l = []; if (b.slow > 0) l.push(['slow', 'SLOWED', b.slow]); if (b.root > 0) l.push(['root', 'ROOTED', b.root]); if (b.burn > 0) l.push(['burn', 'BURN', b.burn]); if (b.poison > 0) l.push(['poison', 'POISON', b.poison]);
    setHtml('debuffs', l.map(([k, n, t]) => `<i class="buff d-${k}">${n} ${Math.ceil(t)}s</i>`).join('')); }
  setHtml('buffs', P.buffs.map((b) => `<i class="buff b-${b.k}">${BUFF_NAME[b.k] || b.k} ${Math.ceil(b.t)}s</i>`).join('') + (ST.awakened ? '<i class="buff b-awake">AWAKENED</i>' : '') + traitChip());
  const s = quest[P.step];
  if (s && hudCache.qStep !== P.step) { hudCache.qStep = P.step; questPeek(7); } // a new step: show the full card for a moment
  const hm = helpMate(), bm = hm ? null : helpOff ? behindMates()[0] : null;
  if (hm) setText('questText', `🤝 ${hm.name || 'Friend'}: ${quest[hm.q].text}`); else
  setText('questText', s ? s.text + (s.type === 'kill' || s.type === 'practice' || (s.type === 'do' && s.n) ? ` (${P.kc}/${s.n})` : '') : 'The world is whole again! More to do: side quests (Quests), the Journal, the titans, rematches, fishing.');
  let sub = '';
  if (P.bounty) sub = `Bounty: ${P.bounty.name.replace(/ \(.*/, '')} (${P.bounty.n}/${P.bounty.need})` + (P.bounty.n >= P.bounty.need ? ' — claim at a board' : '');
  else {
    const tp = P.track && D.PARTY_QUESTS && R.partyById(P.track), ts = P.track && !tp && R.activeSides(P).find((q) => q.id === P.track);
    if (tp) { const [x, y] = R.partyProgress(P, tp); sub = `★ ${tp.name}: ${x}/${y}` + (x >= y ? ' — claim in the quest book' : others.size ? '' : ' (party)'); }
    else { const a = ts || R.activeSides(P)[0]; if (a) { const [x, y] = R.sideProgress(P, a); sub = (ts ? '★ ' : '') + `${a.name}: ${x}/${y}` + (x >= y ? ' — return for your reward' : ''); } }
  }
  if (hm && s) sub = `Your quest: ${s.text}`;
  setText('questSub', sub);
  { const lbl = hm ? 'My own quest' : bm ? 'Follow the party' : ''; if (hudCache.helpLbl !== lbl) { hudCache.helpLbl = lbl; setText('bHelp', lbl); show('bHelp', !!lbl); } }
  for (let i = 0; i < 4; i++) {
    const k = skEls[i]; if (!k) continue;
    const rank = P.skills[i], cd = Math.max(0, P.cds[i]), sk = hero().skills[i], tot = R.skillCd(P, i, ST);
    setCls(k.el, 'locked', !rank); setCls(k.el, 'cool', !!rank && cd > 0); setCls(k.el, 'ready', !!rank && cd <= 0);
    const f = rank && cd > 0 ? (cd / tot).toFixed(2) : '0'; if (hudCache['cdv' + i] !== f) { hudCache['cdv' + i] = f; k.el.style.setProperty('--cd', f); }
    const nm = rank ? sk.name : '🔒'; if (k.nm && hudCache['skn' + i] !== nm) { hudCache['skn' + i] = nm; k.nm.textContent = nm; k.el.title = rank ? `${sk.name} (rank ${rank}): ${sk.desc}` : D.SKILL_SOURCE[i]; }
    const ct = cd > 0 ? String(Math.ceil(cd)) : ''; if (k.cd && hudCache['skc' + i] !== ct) { hudCache['skc' + i] = ct; k.cd.textContent = ct; }
    if (k.key && !hudCache['skk' + i]) { hudCache['skk' + i] = 1; k.key.textContent = String(i + 1); }
    if (hudCache['ske' + i] !== P.elem) { hudCache['ske' + i] = P.elem; k.el.dataset.elem = P.elem; }
  }
  const eb = $('elemBtn'); if (eb) { setCls(eb, 'hidden', P.elems.length < 2); if (hudCache.eb !== P.elem) { hudCache.eb = P.elem; eb.dataset.elem = P.elem; eb.textContent = ELEMENTS[P.elem].icon; eb.title = `${ELEMENTS[P.elem].name} — switch element (Tab)`; } }
  const tm = $('tMount'); if (tm) setCls(tm, 'hidden', !P.mount || !isTouch || syn.on); // the Synergy skills take its place while the form lasts
  setText('tPot', 'HEAL\n' + pc);
  if (!isTouch) setText('deskInfo', `${flyingNow() ? 'FLYING: Space rise · Shift sink · ' : P.inFluid ? 'Space swim up · Shift dive · ' : ''}E interact · Q potion (${pc}) · Right-click power attack · 5 6 quick slots · C roll · ${P.elems.length > 1 ? 'Tab element · ' : ''}${P.mount ? 'H mount · ' : ''}B bag · K skills · J quests · N monsters · O companion · M map · G guide · L journal`);
  let boss = null, bd = 60; for (const m of mobs) if (m.big) { const d = m.pos.distanceTo(P.pos); if (d < bd) { bd = d; boss = m; } }
  hudBoss = boss; show('bossbar', !!boss); if (hudCache.bossOn !== !!boss) { hudCache.bossOn = !!boss; document.body.classList.toggle('boss-on', !!boss); }
  if (boss) { setText('bossName', boss.kind === 'arena' && arena.run ? `Stage ${arena.run.s} · ${boss.name.split(',')[0]} · Power ×${AR.powerTxt(arena.run.s)}` : `${boss.name} · Lv ${boss.lvl}`); $('bossFill').style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%'; const be = $('bossElem'); if (be && hudCache.be !== boss.elem) { hudCache.be = boss.elem; be.dataset.elem = boss.elem; be.textContent = D.elemInfo(boss.elem).icon + ' ' + D.elemInfo(boss.elem).name; } }
  elemHint(boss); { const nw = performance.now(); if (nw - hudSlowT >= 1000) { hudSlowT = nw; gearHint(); castleExitCheck(); coachTick(); } }
  let ph = '';
  for (const o of others.values()) if (isMate(o)) ph += `<div class="pm${o.down ? ' down' : ''}">${o.down ? '✖ ' : ''}${escapeHtml(o.name || '')} · Lv ${o.lv || 1}${o.el ? ` <b style="color:${elemCss(o.el)}">${ELEMENTS[o.el].icon}</b>` : ''}<div class="bar"><i style="width:${clamp((o.hp || 0) / (o.mh || 1) * 100, 0, 100)}%"></i></div></div>`;
  setHtml('party', ph);
  curInteract = modal || P.down ? null : interactables();
  show('prompt', !!curInteract && !isTouch); show('tUse', !!curInteract && isTouch && !syn.on);
  if (curInteract) { setText('prompt', (isTouch ? '' : '[E] ') + curInteract.label); setText('tUse', curInteract.short); }
  // real seconds, not frames: a slow phone (or a 20 fps frame rate) kept the banner, and the coach waiting on it, up to 8 s
  { const nw = performance.now(); if (bannerT > 0) { bannerT -= Math.min(0.1, Math.max(0, nw - (bannerLast || nw)) / 1000); if (bannerT <= 0) $('banner').style.opacity = 0; } bannerLast = nw; }
}
// ---- boss fights: which element to use. The boss bar says it in words and the element button pulses with
// "Use X!" under it while you hold an element the boss shrugs off and know a better one.
let hudSlowT = 0, hudBoss = null;
function elemHint(m) {
  let txt = '', cls = '', btn = '';
  if (m && ELEMENTS[m.elem]) {
    const imm = m.immune || [], good = Object.keys(ELEMENTS).find((e) => ELEMENTS[e].beats === m.elem && !imm.includes(e));
    const cur = R.elemMult(P, ST, P.elem, m).tag, E = (e) => `${ELEMENTS[e].icon} ${ELEMENTS[e].name}`;
    if (cur === 'weak') { txt = `✔ Your ${E(P.elem)} hits hard!`; cls = 'good'; }
    else if (good && P.elems.includes(good)) { txt = `Switch to ${E(good)}: its weakness!`; cls = 'switch'; btn = `Use ${ELEMENTS[good].icon} ${ELEMENTS[good].name}!`; }
    else if (cur === 'resist' || cur === 'immune') { txt = `✖ ${E(P.elem)} ${cur === 'immune' ? 'does nothing' : 'is resisted'}${good ? ` · weak to ${E(good)}` : ''}`; cls = 'bad'; }
    else if (good) txt = `Weak to ${E(good)}`;
  }
  const key = txt + '|' + btn;
  if (hudCache.eh === key) return; hudCache.eh = key;
  const h = $('bossHint'); if (h) { h.textContent = txt; h.className = cls; }
  const eb = $('elemBtn'); if (eb) { eb.classList.toggle('switch', !!btn); if (btn) eb.dataset.hint = btn; else delete eb.dataset.hint; }
}
// ---- stronger gear in the bag: a green ▲ on the Bag button, and a toast the first time each new piece shows up
let gearSeen = new Set();
function gearHint() {
  const up = R.betterGear(P), b = $('bBag');
  if (b) { let u = b.querySelector('.upg'); if (!u) { u = document.createElement('i'); u.className = 'upg'; u.textContent = '▲'; b.append(u); } u.classList.toggle('on', up.length > 0); b.title = up.length ? 'Stronger gear in your bag: ' + up.map((g) => g.name).join(', ') : ''; }
  if (!inSafePlace()) return; // the ▲ stays on the Bag button; the message waits for the city or a camp
  const fresh = up.filter((g) => !gearSeen.has(g.id));
  for (const g of up) gearSeen.add(g.id);
  if (fresh.length && !modal && P.coach && P.coach.on === 'off') toast(`▲ Stronger gear in your bag: ${fresh.map((g) => g.name).join(', ')}. Open the Bag and tap ★ Equip best.`, '#7dff8a');
}
// ---- the castle keep: a "Leave castle" button while you are inside, straight out to the great door
let inCastle = false;
function castleSpot() { const c = world.city && world.city.castle; return c ? { x: c.x, z: c.z, y: world.city.gates[0].y } : null; }
function castleExitCheck() {
  const c = castleSpot();
  const on = !!c && mode === 'play' && !P.down && Math.abs(P.pos.x - c.x) <= 16.5 && Math.abs(P.pos.z - c.z) <= 16.5 && P.pos.y >= c.y - 1 && P.pos.y < c.y + 40;
  if (on !== inCastle) { inCastle = on; show('bLeaveCastle', on); }
}
function leaveCastle() {
  const c = castleSpot(); if (!c || mode !== 'play' || modal || P.down) return;
  flash(); teleport(c.x, c.y + 1, c.z + 21); P.yaw = Math.PI; inCastle = false; show('bLeaveCastle', false); sfx.ui && sfx.ui(); cev('leaveCastle');
}
onTap('bLeaveCastle', leaveCastle);
// ---- Quill the coach (docs/BEGINNER_COACH.md): js/lessons.js decides what to teach, js/coachui.js draws it next to
// the button or the thing it talks about. Game events go in with cev(name, data); a ctx is built 4 times a second.
const coachEng = new CoachEngine(P.coach || newCoach());
const coachSync = () => { if (!P.coach) P.coach = newCoach(); if (coachEng.S !== P.coach) coachEng.setState(P.coach); };
const CEV_STEP = new Set(['shopBuy', 'shopSell', 'smithEnhance', 'equip']);
function cev(name, data) {
  if (mode !== 'play') return; coachSync();
  coachEng.ev(name, data || {}, Date.now());
  if (CEV_STEP.has(name)) checkStep();
}
const coachDid = (k) => !!(P.coach && P.coach.did && P.coach.did[k]);
// quest step keys (data.js step ids; 'adoptDone' = the step after the Companion, chapter 2's first)
function stepIdx(k) { if (k === 'adoptDone') { const a = quest.findIndex((q) => q.id === 'adopt'); return a < 0 ? -1 : a + 1; } return quest.findIndex((q) => q.id === k); }
let sceneT = 0; // performance.now() of the last teleport / scene change: the coach waits a moment after one
function lessonPlace(k) { // [x, y, z, name] of the place a lesson sends you to
  const sp = world.npcSpots || {};
  if (k === 'merchant') { const m = (curZone > 0 && sp['merchant' + curZone]) || sp.merchant0; return m && [...m, 'the merchant']; }
  if (k === 'petRing') { const r = world.city && world.city.petRing; return r && [r[0], r[1], r[2], 'the training ring']; }
  if (k === 'waystone') {
    const w = world.waystones.filter((q) => wayOpen(q) && P.ways.includes(q.id)).sort((a, b) => Math.hypot(a.x - P.pos.x, a.z - P.pos.z) - Math.hypot(b.x - P.pos.x, b.z - P.pos.z))[0];
    return w && [w.x + 0.5, w.y, w.z + 0.5, w.name + ' waystone'];
  }
  const names = { smith: 'Brenna the Smith', petkeeper: 'the Companion Grove', wingwright: 'Aeris the Wingwright' };
  return sp[k] && names[k] ? [...sp[k], names[k]] : null;
}
// "Show me" on a lesson that lives somewhere: the quest arrow points there for a minute
let lessonGo = null;
function lessonGoal() {
  if (lessonGo && (time > lessonGo.until || Math.hypot(lessonGo.x - P.pos.x, lessonGo.z - P.pos.z) < 5)) lessonGo = null;
  if (lessonGo) return lessonGo;
  const L = coachEng.cur; if (!L || !L.place || coachEng.S.on === 'off') return null;
  const p = lessonPlace(L.place); return p ? { x: p[0], y: p[1], z: p[2], label: p[3] } : null;
}
// tips only in safe places (Valley City or a dimension's camp), never out in the wild where they get in the way
const inSafePlace = () => world.inCity(P.pos.x, P.pos.z) || townAt(P.pos.x, P.pos.z, 4) >= 0;
// the first hunt outside the walls: gentle monsters that always drop something, while Quill teaches the fight
const huntOn = () => { const s = quest[P.step]; return !!s && s.id === 'firstHunt' && !!P.coach && P.coach.on !== 'off' && !P.coach.grad; };
const huntLessons = () => !huntOn() || (coachDid('hit') && coachDid('lootPick')) || (P.stepT || 0) > 150;
// ---- what the coach needs to know about the world around the hero
const coachNear = { mob: null, loot: null, way: null, mini: null, boss: null, ore: null };
function nearestMob(f, r) { let best = null, bd = r; for (const m of mobs) { if (m.dead || m.hp <= 0 || !f(m)) continue; const d = Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z); if (d < bd) { bd = d; best = m; } } return best; }
function coachNearby() {
  const N = coachNear, near = {};
  { let best = null, bd = 4.5; for (const n of npcs) { const d = Math.hypot(n.pos.x - P.pos.x, n.pos.z - P.pos.z); if (d < bd) { bd = d; best = n; } } near.npc = best ? best.key : ''; }
  N.mob = nearestMob((m) => !m.boss && m.kind !== 'totem', 16);
  if (N.mob) {
    const m = N.mob, diff = (m.lvl || 1) - P.level, em = R.elemMult(P, ST, P.elem, m), el = ELEMENTS[m.elem];
    near.mob = { name: m.name, lvl: m.lvl, rel: diff >= 5 ? 'red' : diff >= 2 ? 'orange' : 'ok', match: em.tag === 'weak' ? 'win' : em.tag === 'resist' || em.tag === 'immune' ? 'lose' : '', elemName: el ? el.name : '', practice: !!m.practice };
  } else near.mob = null;
  N.mini = nearestMob((m) => m.kind === 'mini', 30); near.mini = !!N.mini;
  N.boss = nearestMob((m) => m.boss, 60);
  N.loot = null; { let bd = 10; for (const l of loot) if (l.mesh) { const d = Math.hypot(l.mesh.position.x - P.pos.x, l.mesh.position.z - P.pos.z); if (d < bd) { bd = d; N.loot = l; } } } near.loot = !!N.loot;
  near.telegraph = hazards.some((h) => !h.fired && h.w > 0.15 && inHazard(h, P.pos));
  N.way = null; { let bd = 12; for (const w of world.waystones) { const d = Math.hypot(w.x - P.pos.x, w.z - P.pos.z); if (d < bd) { bd = d; N.way = w; } } }
  near.waystone = N.way ? { awake: wayOpen(N.way), touched: P.ways.includes(N.way.id) } : null;
  { const a = arenaOf(0), n = a && a.nodes && a.nodes[0]; near.bell = !!n && Math.hypot(n.x - P.pos.x, n.z - P.pos.z) < 16; }
  N.ore = null; if (!inCity(P.pos.x, P.pos.z)) { const t = targetBlock(); if (t && /^ore_/.test(GATHER[t.id] || '')) N.ore = t; } near.ore = !!N.ore;
  return near;
}
function coachHas(k) {
  const bag = P.bag.filter(Boolean), it = (e) => ITEMS[e.id] || {};
  if (k === 'weaponPlusInBag') { const w = P.equip.weapon, wt = w ? (ITEMS[w.id] || {}).tier || 0 : 0; return bag.some((e) => it(e).type === 'weapon' && ((e.enh || 0) > (w ? w.enh || 0 : 0) || (it(e).tier || 0) > wt)); }
  if (k === 'materialInBag') return bag.some((e) => it(e).type === 'material' && !/^ore_/.test(e.id));
  if (k === 'charmInBag') return bag.some((e) => it(e).type === 'accessory');
  if (k === 'twoUsables') return new Set(bag.filter((e) => it(e).type === 'consumable').map((e) => e.id)).size >= 2;
  if (k === 'guardianWeaponInBag') return bag.some((e) => it(e).type === 'weapon' && /g$/.test(e.id));
  if (k === 'guardianWeaponWorn') return !!P.equip.weapon && /g$/.test(P.equip.weapon.id);
  return false;
}
// Beginner's Road gifts, so a hero short of coins never gets stuck: Tilly's first potion, Brenna's first enhance
const cheapPotion = () => { let p = 1e9; for (const id of R.shopStock(P, 0, shardCount())) { const it = ITEMS[id]; if (it && it.potion) p = Math.min(p, it.price); } return p; };
const freeBuyOk = (id) => { const s = quest[P.step], it = ITEMS[id]; return !!s && s.id === 'shop' && !coachDid('shopBuy') && !!it && !!it.potion && P.coins < it.price; };
const freeEnhOk = (slot) => { const s = quest[P.step], e = P.equip[slot], c = e && R.enhCost(e); return !!s && s.id === 'smith' && slot === 'weapon' && !coachDid('smithEnhance') && !!c && (P.coins < c.coins || R.countItem(P, c.ore) < c.n); };
const canEnhanceNow = () => ['weapon', 'armor'].some((sl) => { const e = P.equip[sl], c = e && R.enhCost(e); return !!c && P.coins >= c.coins && R.countItem(P, c.ore) >= c.n; });
function coachCtx() {
  const at = (k) => P.step === stepIdx(k), reached = (k) => { const i = stepIdx(k); return i >= 0 && P.step >= i; }, past = (k) => { const i = stepIdx(k); return i >= 0 && P.step > i; };
  const gm = modal === 'menu' && $('menu').classList.contains('gm'), yc = yardCenter(), cut = $('cut');
  const ui = UI.isOpen() ? UI.current : '';
  return {
    P, touch: isTouch, scheme: CTL.scheme, aim: CTL.aim, stepIdx: P.step, idx: stepIdx, at, reached, past,
    ui, map: modal === 'map', menu: modal === 'menu', board: gm,
    busy: (!!modal && modal !== 'map' && modal !== 'ui' && modal !== 'menu') || newsOpen() || !!$('catchPop') || !!$('gmCoach') || mode !== 'play' || chooserOpen() || (cut && !cut.classList.contains('hidden')),
    down: !!P.down, fighting: time - arFightT < 2.5, boss: document.body.classList.contains('boss-on'), banner: bannerT > 0.4,
    sinceScene: (performance.now() - sceneT) / 1000,
    inCity: inCity(P.pos.x, P.pos.z), safe: inSafePlace(), inCastle, leaveBtn: inCastle,
    yard: !!yc && Math.hypot(P.pos.x - yc[0], P.pos.z - yc[2]) < 16, practice: !!practice, trained: P.skills.some((r) => r >= 2),
    hp: P.hp / (P.maxHp || 1), pots: R.potionCount(P), coins: P.coins, sp: P.sp, level: P.level, night: nightF > 0.6,
    stickers: P.journal && P.journal.got ? Object.keys(P.journal.got).length : 0,
    pos: { x: P.pos.x, z: P.pos.z }, cityDist: Math.hypot(P.pos.x - VILLAGE[0], P.pos.z - VILLAGE[1]),
    near: coachNearby(), has: coachHas, view: () => UI.view || {}, weaponTier: () => { const w = P.equip.weapon; return w ? (ITEMS[w.id] || {}).tier || 0 : 0; },
    digSlot: !!document.querySelector('#hotbar .slot.sel[data-ic="dig"]'), canCharm: P.coins >= 60,
    freeBuy: (() => { const s = quest[P.step]; return !!s && s.id === 'shop' && !coachDid('shopBuy') && P.coins < cheapPotion(); })(),
    freeEnh: freeEnhOk('weapon'),
    side: (id) => { const q = R.sideById(id); return q ? R.sideState(P, q) : 0; }, petTab: () => (UI.view || {}).petTab || '',
    syn: { on: syn.on, used: syn.used, train: !!synTrain, done: !!(P.pet && P.pet.synT), full: !!(P.pet && P.pet.syn >= PS.SYN.max), near: (() => { const r = world.city && world.city.petRing; return !!r && Math.hypot(P.pos.x - r[0], P.pos.z - r[2]) < 6; })() },
    betterGear: R.betterGear(P).length, canEnhance: canEnhanceNow(),
    expert: P.level >= 15 || Object.keys(P.coach.done).filter((k) => k.startsWith('L-')).length >= 5,
    wingTier: ST.wing ? ST.wing.t || 0 : 0,
    linkedWays: world.waystones.filter((w) => P.ways.includes(w.id) && wayOpen(w)).length,
    petTrainable: !!P.pet && Date.now() >= (P.pet.trainAt || 0) + D.PET_TRAIN_CD * 1000,
    coachVis: coachUI.visible,
  };
}
// where a world label goes on screen
const _cw = new V3(), _cd = new V3();
function coachAnchor(a) {
  const N = coachNear, top = (m) => [m.pos.x, m.pos.y + (m.big ? m.h * 0.95 : m.h + 1.0), m.pos.z];
  if (a === 'mob') return N.mob && !N.mob.dead ? top(N.mob) : null;
  if (a === 'mini') return N.mini && !N.mini.dead ? top(N.mini) : null;
  if (a === 'boss') return N.boss && !N.boss.dead ? top(N.boss) : null;
  if (a === 'loot') return N.loot && N.loot.mesh ? [N.loot.mesh.position.x, N.loot.mesh.position.y + 0.9, N.loot.mesh.position.z] : null;
  if (a === 'waystone') return N.way ? [N.way.x + 0.5, N.way.y + 3.2, N.way.z + 0.5] : null;
  if (a === 'ore') return N.ore ? [N.ore.x + 0.5, N.ore.y + 1.6, N.ore.z + 0.5] : null;
  if (a === 'hero') return [P.pos.x, P.pos.y + 2.5, P.pos.z];
  if (a === 'bell') { const ar = arenaOf(0), n = ar && ar.nodes && ar.nodes[0]; return n ? [n.x + 0.5, n.y + 3, n.z + 0.5] : null; }
  if (a === 'ring') { const r = world.city && world.city.petRing; return r ? [r[0], r[1] + 2.2, r[2]] : null; }
  if (a === 'gate') { const g = questGoal(); return g && inCity(P.pos.x, P.pos.z) ? [g.x, (g.y ?? P.pos.y) + 3, g.z] : null; }
  if (a.startsWith('npc:')) { const k = a.slice(4) === 'merchant' ? 'merchant0' : a.slice(4), n = npcs.find((q) => q.key === k); return n ? [n.pos.x, n.pos.y + 2.9, n.pos.z] : null; }
  return null;
}
function coachWorldPos(a) {
  const p = coachAnchor(a); if (!p) return null;
  _cw.set(p[0], p[1], p[2]); camera.getWorldDirection(_cd);
  if (_cw.clone().sub(camera.position).dot(_cd) < 0.5) return null; // behind the camera
  _cw.project(camera); return { x: (_cw.x + 1) / 2 * innerWidth, y: (1 - _cw.y) / 2 * innerHeight };
}
const coachUI = new CoachUI({
  touch: isTouch, worldPos: coachWorldPos, sfx: (n) => (sfx[n] || sfx.ui)(),
  onOk: () => { coachEng.ok(Date.now()); coachTick(); }, onX: () => { coachEng.notNow(Date.now()); coachTick(); },
  onExpand: () => { coachEng.expand(Date.now()); coachTick(); },
  onFace: () => { const s = quest[P.step]; if (s && s.stuck && s.stuck.length) cev('stuck', { text: s.stuck[stuckLvl > 1 ? 1 : 0] }); else if (s) cev('stuck', { text: s.hint || s.text }); coachTick(); },
  onTap: (id, beat) => { cev('coachTap', { id, beat }); later(0.05, coachTick); }, onIgnored: (n) => coachEng.tapped(n),
  onNotes: () => { if (mode === 'play' && !P.down) { closeModal(); openUI('guide', { tab: 'notes' }); } },
});
let coachDotT = 0;
function coachTick() {
  if (mode !== 'play' || resetting) { coachUI.render(null); return; }
  coachSync();
  const S = P.coach, now = Date.now(), r = coachEng.tick(coachCtx(), now);
  coachUI.setOpts({ calm: S.calm, say: S.say, off: S.on === 'off' });
  coachUI.render(r.view);
  coachUI.setDot(!!r.dot && (!r.view || r.view.collapsed));
  if (r.fresh.length) { coachUI.celebrate(); sfx.coin(); }
  if (S.grad && !S.medalTold && P.journal && !P.journal.got.coach) { S.medalTold = 1; later(4, () => { if (P.journal && !P.journal.got.coach) cev('fact', { key: 'journal' }); }); }
}
setInterval(coachTick, 250);
// Coach notes (Guide → Coach notes) and the settings
let coachOffAsked = false;
function setCoachOn(v) {
  coachSync(); const S = P.coach;
  if (v === 'off' && !S.grad && !coachOffAsked && S.on !== 'off') { coachOffAsked = true; toast('Quill will stay quiet. Everything is in Guide → Coach notes. Choose Off again to be sure.', '#ffd75e'); return false; }
  S.on = v; coachTick(); saveGame(); return true;
}
function coachNotesPanel(body, rerender) {
  coachSync(); const c = coachCtx(); c.done = (id) => !!P.coach.done[id]; c.did = coachDid; c.cnt = () => 0; c.dyn = {};
  coachUI.renderNotes(body, coachEng.notes(c), {
    state: P.coach, el: (t, cl, tx) => { const e = document.createElement(t); if (cl) e.className = cl; if (tx != null) e.textContent = tx; return e; },
    btn: (label, cl, fn) => { const b = document.createElement('button'); b.textContent = label; if (cl) b.className = cl; b.addEventListener('click', (e) => { e.stopPropagation(); sfx.ui(); fn(); }); return b; },
    showMe: (id) => { const L = LESSON_BY_ID[id]; if (!L) return; UI.close(); closeModal(); if (P.coach.on === 'off') toast('Quill is off: Menu → Settings → Coach Quill turns it back on.', '#ffd75e'); coachEng.replay(id);
      const p = L.place && lessonPlace(L.place); if (p) lessonGo = { x: p[0], y: p[1], z: p[2], label: p[3], until: time + 60 }; later(0.3, coachTick); },
    replay: () => { coachEng.replayBeginner(); toast('Quill will show the Beginner\'s Road lessons again as they come up.', '#ffd75e'); saveGame(); rerender(); },
    setOn: (v) => { if (setCoachOn(v)) rerender(); }, setSay: (b) => { P.coach.say = b ? 1 : 0; saveGame(); rerender(); }, setCalm: (b) => { P.coach.calm = b ? 1 : 0; coachTick(); saveGame(); rerender(); },
  });
}
// moving, running and looking around, for the first lessons (batched: one event every half second)
let coachLook = 0, coachMoveAcc = 0, coachMoveT = 0, sprintT = 0, sprintSaid = false;
function coachMove(dt, sprint) {
  const v = Math.hypot(P.vel.x, P.vel.z);
  if (v > 0.8 && P.onGround !== undefined) coachMoveAcc += v * dt;
  if (sprint && v > 3) { sprintT += dt; if (sprintT > 1 && !sprintSaid) { sprintSaid = true; cev('sprint'); } } else { sprintT = 0; sprintSaid = false; }
  coachMoveT += dt; if (coachMoveT < 0.5) return; coachMoveT = 0;
  if (coachMoveAcc > 0.3) { cev('move', { m: coachMoveAcc }); coachMoveAcc = 0; }
  if (coachLook > 2) { cev('look', { deg: coachLook }); coachLook = 0; }
}
// a brand-new hero is in the world (after the controls chooser): the game master first gets a choice
function coachStart() {
  sceneT = performance.now(); coachSync();
  if (account.test && P.step === 0 && !P.coach.grad) coachUI.gmCard((k) => { if (k === 'coach') coachTick(); else gmSkipBeginner(k); });
}
// ---- game master: skip the coaching, or the whole first map (docs 8.1)
function gmSkipBeginner(kind) {
  if (!account.test || mode !== 'play') return;
  closeModal(); if (UI.isOpen()) UI.close(); coachSync();
  const lv = P.level, sp = P.sp, co = P.coins, from = P.step;
  coachEng.skipAll('beginner', 'gm'); P.coach.gm = 1; P.coach.on = 'off'; P.coach.medalTold = 1; // quiet from now on (Settings → Coach Quill turns it back on)
  if (kind === 'map1') {
    const end = stepIdx('adopt');
    for (const m of mobs.slice()) if (m.practice) removeMob(m); practice = null;
    while (P.step <= end) advance(true);
    if (!P.pet) adoptPet(); // Keeper Fen's Companion comes with the skip
    P.minis['0-0'] = Math.max(1, P.minis['0-0'] || 0); P.bosses[0] = Math.max(1, P.bosses[0] || 0); // the Valley's waystones wake
    if (!P.ways.includes('village')) P.ways.push('village');
    R.equipBest(P); recalc();
  } else checkStep();
  saveGame(); UI.badges(); coachTick();
  const g = [P.level > lv ? `Level ${lv} → ${P.level}` : '', P.sp > sp ? `+${P.sp - sp} skill points` : '', P.coins > co ? `+${P.coins - co} coins` : '', P.pet && kind === 'map1' ? `Companion: ${P.pet.name}` : ''].filter(Boolean);
  const d = document.createElement('div'); d.id = 'catchPop';
  d.innerHTML = `<div class="news-card"><h2>${kind === 'map1' ? 'Skipped to chapter 2' : 'Beginner coaching skipped'}</h2><p>${kind === 'map1' ? `You skipped ${P.step - from} quests of the Valley story.` : 'Quill stays quiet on this hero. The story is unchanged: errands at Tilly and Brenna finish by themselves.'}</p>${g.length ? `<ul>${g.map((t) => `<li>${t}</li>`).join('')}</ul>` : ''}<p>Now on: ${quest[P.step] ? escapeHtml(quest[P.step].text) : 'the end of the story'}</p><div class="row"><button class="gold">OK</button></div></div>`;
  // the skip's own level-up / quest / Companion notes are all in the card: none are left behind on the screen
  const clearNotes = () => { $('toasts').textContent = ''; HUD.held.length = 0; bannerT = 0; $('banner').style.opacity = 0; };
  clearNotes();
  d.addEventListener('click', (e) => { if (e.target.closest('button')) { sfx.ui(); d.remove(); clearNotes(); } });
  if (!$('catchPop')) { exitLock(); document.body.append(d); }
}
// ---- quest guide: arrow and distance in the quest box, the step's hint, "stuck?" hints, travel tips
// travel tips go to Quill (a short line by the quest box); "the quest is that way" is dropped: the quest box shows it
const travelTips = new TravelTips(world, (m, c, key) => { if (key !== 'dir' && key !== 'way') cev('travelTip', { key, text: m }); }), _gv = new V3();
let guideT = 0, stuckToastT = 0, guideKey = '';
// seconds on one step before the first and the second "stuck?" hint
const stuckTimes = (s) => (s.type === 'do' || s.type === 'practice' ? [70, 170] : s.type === 'talk' || s.type === 'portal' || s.type === 'jewel' ? [150, 330] : [240, 540]);
function updateGuide(dt) {
  const s = quest[P.step];
  if (s && !modal && !P.down) P.stepT = (P.stepT || 0) + dt;
  if (s && s.stuck && s.stuck.length) {
    const th = stuckTimes(s), lvl = P.stepT >= th[1] ? 2 : P.stepT >= th[0] ? 1 : 0;
    // Quill hops in the quest box and says the hint next to it (no toast)
    if (lvl > stuckLvl) { stuckLvl = lvl; stuckToastT = time; cev('stuck', { text: s.stuck[lvl - 1] }); coachUI.hop(); }
    else if (lvl === 2 && time - stuckToastT > 240 && !modal && !P.down) { stuckToastT = time; cev('stuck', { text: s.stuck[1] }); coachUI.hop(); }
  }
  guideT -= dt; if (guideT > 0) return; guideT = 0.25;
  helperTick();
  const hm = helpMate(), fk = hm ? String(hm.pid) + ':' + hm.q : '';
  if (fk && fk !== focusHint && !focusHint.startsWith(String(hm.pid) + ':')) toast(`Party mode: following ${hm.name || 'your friend'}'s quest. Help them to earn helper rewards!`, '#9fe8a0');
  if (!hm && focusHint && !helpOff && !account.test) { const o = mateObj(focusHint.split(':')[0]); if (o && isMate(o) && o.q >= P.step) toast(`${o.name || 'Your friend'} caught up with you! Now you share the story.`, '#9fe8a0'); }
  focusHint = fk;
  const g = hm ? questWay(hm.q) : s ? questWay() : null;
  let dir = '';
  if (g && arenaOn()) dir = '🏟️ Battle Arena: quests wait until you leave'; // the compass would point at another dimension
  else if (g) {
    const dx = g.x - P.pos.x, dz = g.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > 7) {
      camera.getWorldDirection(_gv);
      let rel = Math.atan2(_gv.x, _gv.z) - Math.atan2(dx, dz); rel = Math.atan2(Math.sin(rel), Math.cos(rel)); // arrow relative to where the camera looks
      const deg = Math.round(rel * 18 / Math.PI) * 10;
      dir = `<i class="qarrow" style="transform:rotate(${deg}deg)">▲</i>${d > 999 ? (d / 1000).toFixed(1) + ' km' : Math.round(d) + ' m'} ${compass(dx, dz)} · ${hm ? escapeHtml((hm.name || 'Friend') + '’s quest: ') : ''}${escapeHtml(g.label || '')}`;
    }
  }
  // the hint shows for the first moments of a step and again when stuck; tap the quest box for the whole story
  const hint = !s || hm ? '' : stuckLvl ? '💡 ' + s.stuck[stuckLvl - 1] : P.stepT < 30 && s.hint ? s.hint : '';
  const k = dir + '|' + hint; if (k !== guideKey) { if (hint && hint !== hudCache.questHint) questPeek(8); guideKey = k; setHtml('questDir', dir); setText('questHint', hint); }
  { const q = $('quest'); if (q) setCls(q, 'qmin', isTouch && time > questOpenT); }
  // short travel tips while walking: the way, a dimension above your level, a potion-only place, a waystone
  let fight = false; for (const m of mobs) if (m.aggro && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 24) { fight = true; break; }
  travelTips.update(time, 0.25, {
    x: P.pos.x, y: P.pos.y, z: P.pos.z, level: P.level, zone: curZone, moving: P.moving, busy: !!modal || P.down || fight || mode !== 'play' || inCity(P.pos.x, P.pos.z) && P.step < gateIdx,
    target: g ? { x: g.x, z: g.z, label: g.label } : null, stepAge: P.stepT || 0,
    hasFx: (k) => hasFx(k) || gearCovers(EFFECT_ITEM[k]), count: (id) => R.countItem(P, id), ways: P.ways, wayOpen, wayWakeText, // gear that does the potion's job: no potion tip
  });
}
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------ atmosphere, day & night, music
// The clock comes from real time, so everyone in a party sees the same sun and moon.
const DAY_LEN = 720; // seconds for a full day
function dayPhase() { return ((Date.now() / 1000 + dayOffset) % DAY_LEN) / DAY_LEN; } // 0 = sunrise
let dayOffset = 0, nightF = 0, wasNight = false;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const sunAngle = (ph) => (ph < 0.65 ? ph / 0.65 * Math.PI : Math.PI + (ph - 0.65) / 0.35 * Math.PI);
const ARENA_FOG = new THREE.Color(0x1a1030);
function arenaSky() {
  if (!arenaOn() || !inArenaVol(camera.position)) return;
  if (horizon.mesh) horizon.mesh.visible = false; landmarks.mesh.visible = false; const f = scene.fog; f.color.copy(ARENA_FOG); f.near = 38; f.far = 120;
}
function updateSky(dt, x = P.pos.x, z = P.pos.z) {
  // the zone changes only after the hero has stood in the new one for a moment, so a walk along a border or a
  // wiggly coast does not flicker the banner and the music back and forth
  const zr = world.zoneAt(x, z);
  if (Math.abs(x - zoneLast[0]) + Math.abs(z - zoneLast[1]) > 8) zoneHold = 9; // teleported, respawned, travelled: no wait
  zoneLast[0] = x; zoneLast[1] = z;
  if (zr === curZone || curZone < 0) zoneHold = 0; else zoneHold += dt;
  const zn = curZone < 0 || zoneHold > 0.8 || mode !== 'play' ? zr : curZone;
  if (zn !== curZone) { curZone = zn; zoneHold = 0; if (mode === 'play' && !arenaOn()) banner(ZONE_INFO[zn].name, ZONE_INFO[zn].tag + (zn > 0 ? ` · monsters level ${D.zoneLevel(zn)}+` : ''), 'calm'); }
  const ph = dayPhase(); // 0 sunrise .. 0.5 sunset .. 1
  nightF = sm(0.62, 0.69, ph) * (1 - sm(0.94, 1, ph));
  const dusk = Math.max(0, 1 - Math.abs(ph - 0.65) / 0.06, 1 - Math.min(ph, 1 - ph) / 0.05);
  skyFx.update(dt, { phase: ph, nightF, zone: curZone, zoneInfo: eruptions.skyInfo(ZONE_INFO[curZone], curZone), focus: mode === 'play' ? P.pos : camera.position, time: performance.now() / 1000, lamp: mode === 'play' ? lampPower() : 0, wet: !!fogBase });
  horizonView(dt); underView(); arenaSky(dt);
  fx.ambient(curZone, nightF, camera.position, dt, { underground: underground() });
  const night = nightF > 0.6;
  if (night !== wasNight) {
    wasNight = night; try { if (Music.setNight) Music.setNight(night); } catch (e) { /* optional */ }
    if (mode === 'play') { toast(night ? 'Night falls — more monsters prowl, but they give bonus XP' : 'The sun rises — the land grows calmer', night ? '#b8c8ff' : '#ffe08a'); stinger(night ? 'night' : 'dawn'); if (night) cev('night', { on: 1 }); }
  }
}
let musicT = 0;
function victoryMusic() { musicHold = 9; setMusic('victory'); }
function updateMusic(dt) {
  if (musicHold > 0) { musicHold -= dt; return; }
  musicT -= dt; if (musicT > 0) return; musicT = 0.5;
  let want = 'zone' + curZone;
  if (inCity(P.pos.x, P.pos.z)) {
    const c = world.city, gr = c.grove, hm = c.hall, ck = c.castle;
    want = nightF > 0.6 ? 'citynight' : 'city';
    if (ck && Math.abs(P.pos.x - ck.x) < 18 && Math.abs(P.pos.z - ck.z) < 18) want = 'castle';
    if (gr && Math.hypot(P.pos.x - gr[0], P.pos.z - gr[2]) < 16) want = 'grove';
    if (hm && hm.bed && P.pos.x > hm.x0 && P.pos.x < hm.x1 + 1 && P.pos.z > hm.z0 && P.pos.z < hm.z1 + 1) want = 'home';
    if (XMAS && Music.has && Music.has('xmas')) want = 'xmas'; // carols all around the city in December
  } else if (townAt(P.pos.x, P.pos.z) >= 0) want = 'town';
  { const fm = FAIR.music(); if (fm) want = fm; } // the carousel's waltz
  if (!Music.has || !Music.has(want)) { if (want === 'citynight' || want === 'city' || want === 'home') want = 'castle'; else if (want === 'town') want = 'zone' + curZone; }
  let big = null;
  if (rift && riftOf(rift.z) && Math.hypot(P.pos.x - riftOf(rift.z).x, P.pos.z - riftOf(rift.z).z) < 60) want = 'rift';
  const sk = specialKey(); if (sk) want = sk === 'sky' ? 'skyisles' : sk === 'arena' ? 'trial' : sk;
  for (const m of mobs) if (m.big && m.kind !== 'totem' && m.pos.distanceTo(P.pos) < 60 && (!big || m.boss)) { big = m; want = m.kind === 'boss' ? 'boss' + m.zone : m.kind === 'titan' || m.kind === 'arena' ? 'titan' : m.kind === 'mini' ? 'miniboss' : m.kind === 'rift' ? 'rift' : 'trial'; }
  if (Music.has && !Music.has(want)) want = want === 'titan' ? 'miniboss' : sk ? 'zone' + curZone : want;
  setMusic(want);
  // boss themes build as the fight goes on
  try { if (AC && Music.setIntensity) Music.setIntensity(big ? clamp(1 - big.hp / big.maxHp, 0, 1) : null); } catch (e) { /* optional */ }
}

// ------------------------------------------------------------ title, hero select, cutscenes
// The title screen holds the login card (ui.js draws it and calls G.auth). Everyone plays in a shared realm.
function showTitle() {
  mode = 'title'; show('title'); show('loading', false);
  if (XMAS) { $('title').classList.add('xgreet'); clearTimeout(titleGreetT); titleGreetT = setTimeout(() => $('title').classList.remove('xgreet'), 5000); }
  setMusicOn(musicOn); if (AC) setMusic(titleTune());
  // browsers only allow sound after a touch or click: until then a "Tap to begin" button stands in for the menu
  $('title').classList.toggle('locked', !AC || AC.state !== 'running');
}
function titleSound() {
  if (XMAS && $('title').classList.contains('locked')) { $('title').classList.add('xgreet'); clearTimeout(titleGreetT); titleGreetT = setTimeout(() => $('title').classList.remove('xgreet'), 5000); }
  audioInit(); setTimeout(() => $('title').classList.remove('locked'), 220); // after the tap ends, so it can't press a menu button
  if (mode === 'title') setMusic(titleTune());
}
$('title').addEventListener('pointerdown', titleSound);
onTap('tapStart', titleSound);
addEventListener('keydown', () => { if (mode === 'title' && $('title').classList.contains('locked')) titleSound(); });
// Real instrument samples (assets/music, about 2 MB) download while the game loads. Until a bank arrives its voice plays the
// synth, and keeps it if the download fails. A thin bar under the title's music button shows progress.
{
  const b = $('bMusic');
  const end = () => { if (b) { b.classList.remove('mload'); b.removeAttribute('title'); } };
  if (b) { b.classList.add('mload'); b.style.setProperty('--mp', '0'); b.title = 'Loading the music instruments…'; }
  Music.loadSamples('assets/music/', (s) => { if (b && s.totalBytes) b.style.setProperty('--mp', Math.min(1, s.bytes / s.totalBytes).toFixed(3)); })
    .then(end, end);
}
onTap('bMusic', () => { setMusicOn(!musicOn); if (musicOn && mode === 'title') { musicWant = ''; setMusic(titleTune()); } });
// after logging in: join a realm, then load the hero or begin the story
let entering = false;
// o.hero: play that character of the account; o.fresh: start a new character (a hero the account does not have yet)
async function enterWorld(o = {}) {
  if (entering || mode !== 'title') return { ok: false, msg: 'Please wait…' };
  if (!account.signedIn) return { ok: false, msg: 'Please log in first.' };
  entering = true; audioInit(); if (isTouch) goFullscreen(false);
  try {
    const act = (account.chars || []).find((c) => c.active);
    if (o.fresh || (o.hero && (!act || act.hero !== o.hero))) { // park the character being played on the server, bring the chosen one
      const r = await account.switchChar(o.fresh ? '' : o.hero);
      if (!r.ok) return { ok: false, msg: r.msg || 'Could not change character. Please try again.' };
      if (authInfo) authInfo.save = r.save; store.del(cacheKey());
    }
    const err = await net.start(account.token, 0, null);
    if (err === 'auth') { await account.logout().catch(() => {}); return { ok: false, msg: 'Please log in again.' }; }
    if (err === 'full') return { ok: false, msg: 'Every realm is full right now. Please try again in a minute.' };
    if (err) toast('The game server is not answering — you can play, and other heroes will appear when it is back.', '#ffb0a0');
    R.setBagSize(account.test ? D.GM_BAG_SIZE : D.BAG_SIZE); // the game master gets a much bigger bag
    const s = pickSave(authInfo && authInfo.save, account.rev);
    show('title', false); settleViewport();
    try {
      if (s && s.gmReset) gmFreshHero(s);
      else if (s) { applySave(s); P.name = account.user || HEROES[s.hero].name; lookKey = ''; recalc(); P.hp = clamp(s.hp, 1, P.maxHp); beginPlay(false); }
      else if ((account.chars || []).length) showSelect(); // another character: the story intro was seen with the first one
      else startCut(D.partyIntroSlides(), () => showSelect(), 'intro_party');
    } catch (e) {
      // a save this version cannot read: back to the title with a message, not a frozen screen (and nothing is saved over it)
      console.error('loading the hero failed', e); mode = 'title'; net.stop(); show('loading', false); show('title');
      return { ok: false, msg: 'Your hero could not be loaded. Ask the game master to restore a backup.' };
    }
    return { ok: true };
  } finally { entering = false; }
}
const authDone = (r) => { if (r && r.ok) authInfo = r; return r; };
// another game window (a second tab, or the same account on another device) logged in after this one: the server
// refuses our saves from now on, so stop here instead of playing on with progress that cannot be kept
account.onStale = () => {
  if (account.staleBy === 'gmreset') { gmResetNotice(); return; }
  if (resetting) return;
  resetting = true; net.stop(); voice.stop();
  if (account.staleBy === 'gm') { store.del(cacheKey()); say('Game master', ['The game master changed your hero.', 'Tap to load it again.'], () => location.reload()); return; }
  say('Adventure of Dimensions', ['Your hero was opened on another device or in another tab, so this one stopped.', 'Tap to load your hero again here.'], () => location.reload());
};
const AUTH = {
  register: (u, p) => account.register(u, p).then(authDone),
  login: (u, p) => account.login(u, p).then(authDone),
  resume: () => account.resume().then(authDone),
  enter: enterWorld,
  // the account's characters for the title screen: hero, level, journal stickers and net worth (as the game master's list counts it)
  chars: () => (account.chars || []).map((c) => {
    const s = c.s || {}; let worth = +s.co || 0;
    for (const [id, n, enh] of Array.isArray(s.it) ? s.it : []) {
      const it = ITEMS[id]; if (!it || !(it.price > 0)) continue;
      worth += it.price * (+n || 1);
      if (enh > 0 && (it.type === 'weapon' || it.type === 'armor')) for (let l = 0; l < enh; l++) worth += Math.round(25 * (l + 1) * (1 + (it.tier || 0) * 0.6));
    }
    return { hero: c.hero, active: !!c.active, t: c.t || 0, lv: +s.lv || 1, journal: [Math.min(+s.jo || 0, STICKERS.length), STICKERS.length], worth, ended: !!s.end };
  }),
  user: () => account.user || '',
  // back to the title screen's character list (the hero is saved first)
  async characters() { if (mode === 'play') saveGame(true); await account.flush(); resetting = true; net.stop(); voice.stop(); location.reload(); },
  async logout() { if (mode === 'play') saveGame(true); await account.logout().catch(() => {}); net.stop(); voice.stop(); authInfo = null; if (mode !== 'title') location.reload(); return { ok: true }; },
  // "Start over": needs the password; the hero is erased on the server and on this device, then the story begins again
  async reset(pass) {
    const r = await account.reset(pass); if (!r.ok) return r;
    resetting = true; store.del(cacheKey()); store.del(SAVE_KEY); net.stop(); voice.stop();
    setTimeout(() => location.reload(), 1600);
    return { ok: true, msg: 'Your hero is erased. A brand-new adventure begins…' };
  },
};

function showSelect() {
  mode = 'select'; show('select'); musicWant = ''; setMusic(titleTune());
  UI.showSelect((k) => { show('select', false); newGame(k); }, { taken: (account.chars || []).map((c) => c.hero) }); // one character per hero
}
// the game master reset this hero to level 1 (server/gm.php reset1 stores {gmReset, hero, name, styles}): a brand-new
// hero of the same kind, name and Wardrobe style, from the very start of the story
function gmFreshHero(s) {
  newGame(s.hero, s.styles && typeof s.styles === 'object' && !Array.isArray(s.styles) ? s.styles : null);
  later(1, () => toast('The game master reset your hero to level 1. A fresh start!', '#c8a8ff'));
}
function newGame(k, styles) {
  Object.assign(P, R.newState(k), { blocks: {}, slot: 0, home: 'village', ways: ['village'], chests: {}, step: 0, kc: 0, stepT: 0, ended: false, playTime: 0, cds: [0, 0, 0, 0], arena: { w: 0, l: 0 } });
  if (styles) P.styles = styles;
  P.name = account.user || HEROES[k].name;
  lookKey = ''; recalc(); P.hp = P.maxHp; P.yaw = 0; P.pitch = -0.15;
  const hs = homeSpot(); P.pos.set(hs.x, hs.y, hs.z); fogReset();
  beginPlay(true);
}
async function beginPlay(fresh) {
  show('loading'); $('loading').textContent = 'Entering the dimensions…';
  if (net.on) { show('roomTag'); $('roomTag').textContent = net.room; }
  teleport(P.pos.x, P.pos.y, P.pos.z);
  if (landHealed) { landHealed = false; setTimeout(() => toast('A new day: the dug and built blocks are back to how they were.', '#9fe0ff'), 2500); }
  mode = 'play'; modal = null; show('hud'); show('touch', isTouch); show('loading', false); show('downed', false);
  drawShards(); hotbarKey = ''; drawHotbar(); curZone = -1; P.safeT = 3; P.down = false; P.riding = false; buildMount();
  refreshCrops(); UI.badges(); musicWant = ''; musicHold = 0; musicT = 0;
  clearLoot(); training = null; buildPet();
  if (fresh) { flash(); sceneT = performance.now(); askControls(() => coachStart()); } // no wake-up text: Quill (lesson A1) says hello by itself
  else if (!CTL.chosen && !store.get('aod_ctl_hint') && P.coach && P.coach.grad) { store.set('aod_ctl_hint', '1'); later(4, () => toast('New: easier controls and auto-aim! Open the Menu and pick Controls.', '#9fe0ff')); }
  checkWings(true); saveGame(); checkStep();
}

let cut = null;
function startCut(slides, done, musicId) {
  mode = 'cut'; let durs = [];
  try { if (AC && musicId) { musicWant = 'cut:' + musicId; Music.playCutscene(musicId); durs = Music.sectionSeconds(musicId) || []; } } catch (e) { durs = []; }
  cut = { slides, i: -1, done, t: 0, dur: 9, durs }; show('cut'); show('hud', false); show('touch', false); $('endStats').textContent = ''; cutNext(false);
}
function cutNext(manual) {
  if (!cut) return; audioInit(); if (manual) sfx.ui();
  cut.i++;
  if (cut.i >= cut.slides.length) { cutEnd(); return; }
  if (manual) { try { if (AC) Music.cue(cut.i); } catch (e) { /* no music */ } }
  const s = cut.slides[cut.i]; $('cutText').textContent = s.text; cut.t = 0; cut.dur = Math.max(4, cut.durs[cut.i] || 9);
  if (s.cam === 'flash') flash();
  if (s.end) { const m = Math.round(P.playTime / 60); $('endStats').textContent = `${P.name} · level ${P.level} · ${P.counts.kills} monsters defeated · ${m} minutes played`; $('bCutNext').textContent = 'Keep exploring'; show('bCutSkip', false); }
  else { $('bCutNext').textContent = 'Next ▶'; show('bCutSkip'); }
}
function cutEnd() { const d = cut.done; cut = null; show('cut', false); musicWant = ''; d(); }
onTap('bCutNext', () => cutNext(true));
onTap('bCutSkip', cutEnd);
function startEnding() {
  closeModal(); exitLock(); const party = partyOthers().length > 0;
  startCut(D.endingSlides(party), () => { mode = 'play'; show('hud'); show('touch', isTouch); const w = world.waystones[0]; teleport(w.x + 1.5, w.y, w.z + 0.5); toast('The world is at peace. Keep exploring with your friends!', '#ffd75e'); saveGame(); }, party ? 'ending_party' : 'ending_solo');
}

// ------------------------------------------------------------ UI panels (bag, skills, shops…)
const chapters = [];
quest.forEach((q, i) => { const c = q.ch ?? 0; let ch = chapters.find((x) => x.ch === c); if (!ch) chapters.push(ch = { ch: c, zone: D.STORY ? D.STORY[c] : c, name: (D.CHAPTER_NAMES && D.CHAPTER_NAMES[c]) || 'Chapter ' + (c + 1), from: i, to: i }); ch.to = i; });
const G = {
  P, stats: () => ST, isTouch, toast, isGM: () => !!account.test,
  // Quill the coach: game events from the pages, the Coach notes page, the Beginner's Road gifts
  cev: (name, data) => cev(name, data), coachNotes: (body, rerender) => coachNotesPanel(body, rerender), freeBuy: (id) => freeBuyOk(id), freeEnh: (slot) => freeEnhOk(slot),
  changed(what) { if (what === 'pet') buildPet(); recalc(); if (what === 'mount' && P.riding) buildMount(); if (what === 'farm') refreshCrops(); UI.badges(); checkStep(); saveGame(); },
  useItem(i) { const r = useItem(i); recalc(); UI.badges(); return r; },
  meters: survivalMeters, quickItems, useItemId, quickSlots, pinQuick, useQuick,
  input(k, v) { if (k === 'down') SURV.down = !!v; },
  claimBounty() { const g = R.claimBounty(P, ST); if (g.ok) { stinger('quest'); Sfx.play('quest_done'); announce(g, 'Bounty complete!'); } return g; },
  sfx(n, o) { if (sfx[n]) sfx[n](); else if (Sfx.names().includes(n)) Sfx.play(n, o || {}); else sfx.ui(); }, // a short name, or a cue with options
  portrait: (k) => portraits[k],
  quest: () => ({ steps: quest, step: P.step, kc: P.kc, shards: shardCount(), chapters, stuck: stuckLvl }),
  auth: AUTH,
  chat(ch, text) { if (!net.on) { toast('Chat is offline right now.'); return false; } return net.chat(ch, text); },
  players: playersPublic,
  partyInvite(pid) { net.partyInvite(pid); }, partyAccept(id) { net.partyAccept(id); }, partyDecline(id) { net.partyDecline(id); },
  partyLeave() { net.partyLeave(); }, partyKick(pid) { net.partyKick(pid); },
  mute(pid, b) { pid = String(pid); if (b) muted.add(pid); else muted.delete(pid); store.set('aod_muted', JSON.stringify([...muted].slice(-200))); applyVoiceMutes(); },
  muted: (pid) => muted.has(String(pid)),
  voice: () => voice.state(),
  async voiceToggle() { if (voice.on) { voice.stop(); return { ok: true }; } const r = await voice.start(); if (r && r.ok) { voice.update(partyOthers()); applyVoiceMutes(); toast('Voice chat on: your party can hear you.', '#9fe0ff'); } else if (r && r.msg) toast(r.msg, '#ffb0a0'); return r; },
  voiceMute(b) { voice.setMuted(b === undefined ? !voice.muted : !!b); },
  helpMate: () => toggleHelp(),
  partyFocus: (pid) => setPartyFocus(pid),
  party: () => ({ ...partyPublic(), on: !!(net.party && net.party.members && net.party.members.length > 1), size: net.party && net.party.members ? net.party.members.length : 1, quests: (D.PARTY_QUESTS || []).map((q) => { const [have, need] = R.partyProgress(P, q); return { id: q.id, name: q.name, text: q.text, have, need, state: R.partyState(P, q), reward: R.partyReward(P, q) }; }) }),
  claimParty(id) { const r = R.claimParty(P, id, ST); if (r.ok) { stinger('quest'); Sfx.play('quest_done'); announce(r, 'Party quest complete!'); recalc(); saveGame(); } return r; },
  track(id) { P.track = id || null; saveGame(); }, tracked: () => P.track || null,
  setQuality(q) { store.set('aod_gfx', String(q)); if (skyFx && skyFx.setQuality) skyFx.setQuality(q); },
  quality: () => { const v = store.get('aod_gfx') || 'auto'; return v === 'auto' ? 'auto' : +v; },
  zone: () => curZone, progress: shardCount, dayKey,
  book: () => { const seen = {}, kills = {}; for (const k in P.book) { seen[k] = 1; kills[k] = P.book[k]; } return { seen, kills }; },
  mobInfo, pet: petPublic, petTrain() { startTraining(); }, petFeed() { const i = P.bag.findIndex((e) => e && (e.id === 'pet_treat' || e.id === 'pet_feast')); if (i < 0) return { ok: false, msg: 'No treats. Keeper Fen sells them in the Companion Grove.' }; const r = useItem(i); UI.badges(); saveGame(); return r; },
  petRename(name) { if (!P.pet) return; const n = String(name || '').replace(/[<>]/g, '').trim().slice(0, 14); if (n) { P.pet.name = n; buildPet(); saveGame(); } },
  petEquip(i) { const r = R.petEquip(P, i); if (r.ok) cev('petEquip'); return r; },
  petUnequip(slot) { return R.petUnequip(P, slot); },
  petEnhance(slot) { const r = R.petEnhance(P, slot); if (r.ok) { setTimeout(() => sfx.level(), 550); if (pet) fx.levelUp(pet.pos); } return r; },
  petRank(id) { const r = R.petRankUp(P, id); if (r.ok) cev('petSp'); return r; },
  petRespec() { const r = R.petRespec(P); if (modal === 'ui') return r; toast(r.msg, r.ok ? '#9fe0ff' : '#ff9a9a'); if (!r.ok) { sfx.error(); return r; } sfx.level(); recalc(); UI.badges(); saveGame(); if (modal === 'menu') closeModal(); return r; },
  synInfo: () => (P.pet ? { on: syn.on, left: syn.t, dur: PS.synDuration(P.pet), training: !!synTrain, why: synBlock() } : null),
  synTrain() { startSynTraining(); },
  petToggle() { if (!P.pet) return; P.pet.out = !P.pet.out; buildPet(); recalc(); saveGame(); toast(P.pet.out ? `${P.pet.name} is by your side` : `${P.pet.name} is resting at the Grove`, '#9fe0ff'); },
  wardrobeAway,
  onOpen(name) { modal = 'ui'; exitLock(); cev('uiOpen', { name }); }, onClose() { if (modal === 'ui') modal = null; P.safeT = Math.max(P.safeT, 0.5); cev('uiClose'); },
};
const UI = initUI(G);
// game master: the account control panel (js/gm.js; the server checks the game master session itself)
const GMP = initGM({ UI, account, ITEMS, HEROES, openUI, quest: () => ({ steps: quest, chapters }), sfx: G.sfx, toast,
  // teleporting players (the server checks the game master session and sends the command, see server/gm.php 'tp')
  me: () => ({ x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z) }), where: () => gmWhere(), goTo: (p) => gmGoTo(p),
  waystones: () => world.waystones.slice().sort((a, b) => a.zone - b.zone || a.id.localeCompare(b.id)).map((w) => ({ name: w.name, zone: ZONE_INFO[w.zone] ? ZONE_INFO[w.zone].name : '', x: w.x + 1.5, y: w.y, z: w.z + 0.5 })),
  pickMap(text, fn) { if (UI.isOpen()) UI.close(); closeModal(); openMap({ text, fn: (x, z) => { closeModal(); fn(r2(x), r2(z)); } }); },
  resetMine: () => gmResetMine(0),
});
// game master: the item catalogue (js/gmtools.js)
const GM_BLOCKS = ['DIRT', 'GRASS', 'STONE', 'COBBLE', 'MOSSY', 'BRICK', 'MARBLE', 'SAND', 'SANDSTONE', 'GRAVEL', 'CLAY_RED', 'CLAY_ORANGE', 'SNOW', 'ICE', 'PACKED_ICE', 'BASALT', 'OBSIDIAN', 'DEEPSTONE', 'SLATE',
  'PLANKS', 'DARKPLANK', 'LOG', 'WHITELOG', 'SPRUCE', 'LEAVES', 'LEAVES_GOLD', 'LEAVES_DARK', 'GLASS', 'ROOF', 'BOOKSHELF', 'CRATE', 'BARREL', 'HAY', 'FENCE', 'LANTERN', 'GLOW', 'GOLD',
  'WOOL_RED', 'WOOL_WHITE', 'WOOL_BLUE', 'WOOL_GREEN', 'WOOL_YELLOW', 'WOOL_PURPLE', 'CORAL_PINK', 'CORAL_ORANGE', 'CRYS_PINK', 'CRYS_CYAN', 'CRYS_PURPLE', 'MUSHROOM', 'FLOWERS', 'CLOUD', 'SEAGLASS']
  .filter((k) => B[k] != null && BLOCKS[B[k]] && !BLOCKS[B[k]].unbreakable).map((k) => [B[k], BLOCKS[B[k]].name]);
const GMT = initGMTools({ UI, D, rpg: R, P: () => P, blocks: GM_BLOCKS, openUI, changed: (w) => G.changed(w), sfx: G.sfx, toast,
  blockIcon(id) { const c = document.createElement('canvas'); c.width = c.height = 16; const [u, v] = blockIconUV(id); c.getContext('2d').drawImage(tileCanvas(), u, v, 16, 16, 0, 0, 16, 16); return c; } });
// fishing, cooking, the Journal and the Star Hunt (js/activities.js)
UI.addPanel('news', (body) => renderNews(body), () => ['What\'s new', `Version ${VERSION}`]);
UI.addPanel('catalog', (body) => renderCatalog(body, { P, icon: (id) => UI.icon(id), sfx: (n) => (sfx[n] ? sfx[n]() : sfx.ui && sfx.ui()),
  onShowMap: (t) => { UI.close(); later(0.05, () => openMapAt(t)); } }), () => ['Item Catalogue', 'where to find everything']);
{ const vt = document.getElementById('verTag'); if (vt) vt.textContent = `Version ${VERSION}`; }
const ACT = new Activities({
  P, world, scene, fx, UI, isTouch, toast, say, openMenu, closeModal, openUI, nameSprite, addNpc, npcs, floatText, gainXp, dismount,
  sfx: G.sfx, stinger, grant: giveReward, changed: G.changed, zone: () => curZone, night: () => nightF > 0.6, mode: () => mode, modal: () => modal,
  setModal(v) { modal = v; if (v) exitLock(); }, partyNear, progress: shardCount, trainingDone: () => trainingDone(), cev: (n, d) => cev(n, d),
});
const FAIR = new Fair({ P, world, scene, camera, renderer, fx, UI, isTouch, toast: (m, c) => toast(m, c, 'now'), say, openUI, closeModal, dismount, sfx: G.sfx, stinger, changed: G.changed, night: () => nightF > 0.6, mode: () => mode, modal: () => modal,
  setModal(v) { modal = v; if (v) exitLock(); }, peers: () => others, isMate, send: (d) => net.send(d), inCity: (x, z) => inCity(x, z), place(x, y, z) { P.pos.set(x, y, z); P.vel.set(0, 0, 0); }, cev: (n, d) => cev(n, d) });
// ------------------------------------------------------------ realm: players, party, chat, voice
const muted = new Set((() => { try { return JSON.parse(store.get('aod_muted') || '[]').map(String); } catch (e) { return []; } })());
const partyOthers = () => (net.party && net.party.members ? net.party.members.map(String).filter((p) => p !== String(net.id)) : []);
function applyVoiceMutes() { for (const pid in voice.links || {}) { const l = voice.links[pid]; if (l && l.audio) l.audio.muted = muted.has(String(pid)); } }
function partyPublic() {
  const pt = net.party; if (!pt || !Array.isArray(pt.members)) return { members: [], leader: false, invites: net.invites.slice() };
  const members = pt.members.map((pid) => {
    const me = String(pid) === String(net.id), r = net.roster[pid] || {}, o = others.get(pid) || others.get(String(pid));
    return { pid, me, leader: String(pt.leader) === String(pid), name: me ? P.name : (pt.names && pt.names[pid]) || r.name || net.names[pid] || 'Hero', hero: me ? P.hero : r.hero || (o && o.hero) || 'leo', lvl: me ? P.level : r.lvl || (o && o.lv) || 1, zone: me ? curZone : r.zone, online: me || (!!r.name && !(pt.away || []).map(String).includes(String(pid))), quest: me ? (quest[P.step] ? quest[P.step].text : '') : o && o.q >= 0 && quest[o.q] ? quest[o.q].text : '', behind: !me && !!o && o.q >= 0 && o.q < P.step, step: me ? P.step : o && o.q >= 0 ? o.q : -1, focus: partyFocus() === String(pid) };
  });
  return { members, leader: String(pt.leader) === String(net.id), invites: net.invites.slice() };
}
function playersPublic() {
  const l = [];
  for (const pid in net.roster) {
    if (String(pid) === String(net.id)) continue;
    const r = net.roster[pid], o = others.get(pid);
    l.push({ pid, name: r.name, hero: HEROES[r.hero] ? r.hero : 'leo', lvl: r.lvl || 1, zone: r.zone, dist: o ? o.pos.distanceTo(P.pos) : null, party: isMatePid(pid) });
  }
  return l;
}
let lastParty = [];
net.onChat((c) => {
  const me = String(c.from) === String(net.id);
  if (!me && muted.has(String(c.from))) return;
  UI.chatAdd({ ch: c.ch, name: me ? P.name : c.name, m: c.m, me, pid: c.from });
  if (c.ch === 'say' && !me) { const o = others.get(c.from) || others.get(String(c.from)); if (o) chatBubble(o, c.m); }
  if (c.ch === 'say' && me && P.model) chatBubble(P, c.m);
});
net.onInvite((v) => { UI.invite({ id: v.id, name: v.name }); sfx.ui(); });
net.onPartyError((code, msg) => toast(msg, '#ffb0a0'));
net.onParty((pt) => {
  const now = pt && Array.isArray(pt.members) ? pt.members.map(String) : [];
  const name = (pid) => (pt && pt.names && pt.names[pid]) || net.names[pid] || 'A hero';
  if (mode === 'play') {
    for (const pid of now) if (!lastParty.includes(pid) && pid !== String(net.id) && lastParty.length) toast(`${name(pid)} joined your party`, '#9fe0ff');
    for (const pid of lastParty) if (!now.includes(pid) && pid !== String(net.id) && now.length) toast(`${net.names[pid] || 'A hero'} left your party`, '#9fe0ff');
    if (now.length > 1 && lastParty.length <= 1) { toast('You are in a party! You share quests and rewards. Chat with the Party channel.', '#9fe0ff'); stinger('quest'); }
    if (now.length <= 1 && lastParty.length > 1) toast('You are no longer in a party.', '#9fe0ff');
  }
  lastParty = now;
  if (now.length > 1) voice.update(partyOthers()); else if (voice.on) voice.stop();
  applyVoiceMutes(); UI.partyChanged();
});
// a speech bubble over a hero's head for "Nearby" chat
function chatBubble(o, text) {
  const host = o === P ? P.model : o.model; if (!host) return;
  if (o.bubble) { host.remove(o.bubble); o.bubble.material.map.dispose(); o.bubble.material.dispose(); }
  const t = String(text).slice(0, 60), c = document.createElement('canvas'), g = c.getContext('2d');
  g.font = 'bold 26px sans-serif'; const w = Math.min(560, g.measureText(t).width + 28); c.width = w; c.height = 44;
  g.fillStyle = 'rgba(255,255,255,0.92)'; if (g.roundRect) { g.beginPath(); g.roundRect(0, 0, w, 44, 12); g.fill(); } else g.fillRect(0, 0, w, 44);
  g.font = 'bold 26px sans-serif'; g.fillStyle = '#222'; g.textBaseline = 'middle'; g.fillText(t, 14, 23);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false, fog: false }));
  sp.scale.set(w / 44 * 0.3, 0.3, 1); sp.position.y = 2.75; sp.renderOrder = 5; host.add(sp); o.bubble = sp;
  const mine = sp; later(6, () => { if (o.bubble === mine) { host.remove(mine); mine.material.map.dispose(); mine.material.dispose(); o.bubble = null; } });
}

// ------------------------------------------------------------ main loop
let last = performance.now(), netRev = 0, miniT = 0, slowT = 0, fightNear = false;
// Frame rate (Menu > Settings > Frame rate, aod_fpscap: 30 | 60 | 0 = no cap) and the FPS readout (aod_fps).
// A frame that comes sooner than the cap allows is skipped whole (no update, no draw), so the phone rests between frames.
const FPS_CAPS = [30, 45, 60], FPS_NAMES = { 30: '30 · Saves battery', 45: '45 · Balanced', 60: '60 · Smoothest' };
let fpsCap = (() => { const v = store.get('aod_fpscap'); return v != null && FPS_CAPS.includes(+v) ? +v : 60; })(); // nothing saved: 60
let fpsShow = store.get('aod_fps') === '1', fpsEl = null, fpsN = 0, fpsT = 0, fpsLast = 0;
function setFpsCap(c) { fpsCap = FPS_CAPS.includes(c) ? c : 60; store.set('aod_fpscap', String(fpsCap)); }
// ---- sharpness (2.19) and the speed test
const RES_MIN = 0.67;
let resMode = store.get('aod_res') === 'full' ? 'full' : 'auto', resBad = 0, resGood = 0, resNeed = 600, resHold = 0, resUpAt = 0, resLpm = 0, speedBusy = false, frameN = 0;
function applyRes(s) { s = Math.max(RES_MIN, Math.min(1, s)); if (Math.abs(s - resScale) < 0.01) return; resScale = s; resize(); }
function setResMode(m) { resMode = m === 'full' ? 'full' : 'auto'; store.set('aod_res', resMode); if (resMode === 'full') applyRes(1); resBad = resGood = 0; }
// called with the time between two drawn frames: a few seconds of slow frames step the picture down a little (never
// below 67%); a long calm stretch steps it back up, waiting longer each time it had to step down again soon after.
function tuneRes(ft) {
  if (resMode !== 'auto' || speedBusy || mode !== 'play' || document.hidden || modal) { resBad = resGood = 0; return; }
  const nw = performance.now(), budget = 1000 / (fpsCap === 45 ? 35 : fpsCap || 60); // 45 on a 60 Hz screen alternates 17 and 33 ms frames
  // frames landing exactly 33 ms apart, one after another, are iOS Low Power Mode (30 fps by the system), not a slow phone
  resLpm = Math.abs(ft - 33.3) < 2.5 ? resLpm + 1 : 0; if (resLpm > 40 && budget < 25) { resBad = 0; return; }
  if (ft > budget * 1.25 && ft < 250) { resBad++; resGood = 0; } else if (ft < budget * 1.12) { resGood++; resBad = Math.max(0, resBad - 1); } else resGood = 0;
  if (resBad >= 45 && resScale > RES_MIN) { if (nw - resUpAt < 15000) resNeed = Math.min(3600, resNeed * 2); applyRes(resScale - 0.12); resBad = 0; resHold = nw + 8000; }
  else if (resGood >= resNeed && resScale < 1 && nw > resHold) { applyRes(resScale + 0.08); resGood = 0; resUpAt = nw; }
}
// Menu > Settings > Speed test: stand still where it feels slow. Each step switches one costly thing off for a few
// seconds and counts frames (the cap is lifted meanwhile), so the results show what the phone is paying for.
async function speedTest() {
  if (speedBusy) return;
  if (mode !== 'play') { toast('Start playing first, then run the speed test.', '#ffd75e'); return; }
  speedBusy = true; const capWas = fpsCap, resWas = resScale; fpsCap = 0; applyRes(1);
  if (modal) closeModal(); if (UI.isOpen()) UI.close();
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), out = [];
  const sky = skyFx, rd = skyFx.renderer;
  const steps = [
    ['Everything as you play now', null, null],
    ['Without grass and sparkles', () => { life.off = true; }, () => { life.off = false; }],
    ['Without glow and light shafts', () => sky.post.setFeatures({}), () => sky._applyPost()],
    ['Without shadows', () => { rd.shadowMap.enabled = false; sky.sun.castShadow = false; }, () => { const on = sky.quality > 0; rd.shadowMap.enabled = on; sky.sun.castShadow = on; }],
    ['A smaller picture (70%)', () => applyRes(0.7), () => applyRes(1)],
  ];
  try {
    for (const [name, set, undo] of steps) {
      toast(`Speed test: ${name}. Stand still…`, '#9fe0ff', 'now');
      if (set) set();
      await sleep(900); const c0 = frameN, t0 = performance.now(); await sleep(2600);
      out.push({ name, f: (frameN - c0) / ((performance.now() - t0) / 1000) });
      if (undo) undo();
      await sleep(250);
    }
  } finally { fpsCap = capWas; applyRes(resMode === 'auto' ? resWas : 1); speedBusy = false; }
  const base = out[0].f;
  openMenu('Speed test', out.map((o, i) => ({ label: o.name, desc: `${o.f.toFixed(0)} frames a second` + (i ? ` (${o.f >= base ? '+' : ''}${(o.f - base).toFixed(0)} compared with now)` : ''), btn: 'OK', fn: () => closeModal() })),
    `Graphics: ${skyFx.quality === 2 ? 'High' : skyFx.quality === 1 ? 'Medium' : 'Low'}. Stand where the game feels slow and run it again there. The biggest gain shows what costs the most.`);
  return out;
}
function setFpsShow(on) {
  fpsShow = !!on; store.set('aod_fps', fpsShow ? '1' : '0');
  if (!fpsEl) { fpsEl = document.createElement('div'); fpsEl.id = 'fpsTag'; document.body.appendChild(fpsEl); }
  fpsEl.style.display = fpsShow ? 'block' : 'none'; fpsN = 0; fpsT = 0;
}
if (fpsShow) setFpsShow(true);
const _o = {};
// ------------------------------------------------------------ Battle Arena (js/arena.js, docs/ARENA_BESTIARY.md)
// The Arena Master in Valley City sends a hero alone, or a whole party (only its leader may start), to a sealed stage in a
// dimension of its own (world.special.arena). Bosses come one after another, each stronger than the last, up to stage 150.
// The hero who started the run (its host) spawns the bosses; the others see them through the normal monster sync and hit
// them the usual way. Each hero gets their own rewards for every boss beaten. Fallen heroes stay down until a teammate
// revives them or the boss falls; when every hero in the run is down, all of them go back to the city. Nobody loses coins.
const ARENA_LVL = AR.ARENA_LVL;
const AA = () => world.special && world.special.arena;
const arena = { run: null, leaveT: 0 };
const findOther = (pid) => others.get(pid) || others.get(String(pid)) || others.get(+pid);
const inArenaVol = (pos = P.pos) => specialKey(pos.x, pos.y, pos.z) === 'arena';
const arenaBest = () => (P.arena && P.arena.best) | 0;
const foes = () => mobs.slice();
// the other heroes of my run who are on the stage
function arenaOn() { return !!arena.run && mode === 'play'; }
function arenaMates() { const r = arena.run, l = []; if (!r) return l; for (const o of others.values()) if (r.ids.has(String(o.pid)) && inArenaVol(o.pos)) l.push(o); return l; }
function openArenaMaster(n) {
  if (P.level < ARENA_LVL) { say(n.name, ['Welcome to the Battle Arena! Through my gate lies a stage in a dimension of its own, where great bosses come one after another.', `Only heroes of level ${ARENA_LVL} or more may enter. You are level ${P.level}. Keep training!`]); return; }
  const best = arenaBest(), pt = net.party, inPt = !!(pt && Array.isArray(pt.members) && pt.members.length > 1), lead = !inPt || String(pt.leader) === String(net.id);
  const items = [{ label: `Your best: stage ${best} of ${AR.MAX_STAGE}`, desc: `Arena Medals: ${(P.arena.medals | 0)} · stages won: ${P.arena.w | 0}`, head: true }];
  const extra = [];
  extra.push({ label: '🏅 Medal shop', desc: 'Spend Arena Medals on ores, elixirs and arena gear you missed', btn: 'Open', fn: openArenaShop });
  extra.push({ label: '❓ How the arena works', btn: 'Read', fn: () => { closeModal(); say(n.name, [
    'Each stage brings a boss far stronger than any out in the world: five times as strong at stage 1, twenty times at stage 150.',
    'Win and you get coins, XP, smith ores and Arena Medals. Every 10th stage is a champion, and the big showcase bosses wait at 25, 50, 75, 100, 125 and 150. They give special gear the first time.',
    'The more stages you win in a row, the hotter the crowd: +3% damage for every win this run, up to +30%.',
    'If you fall, a teammate can help you up. Win the stage and you get up anyway. When everyone is down, you all come back here. You never lose coins in my arena!',
    'Once you have cleared stage 10, 20, 30 and so on, you can start right after it next time.']); } });
  const many = lead && AR.starts(best).length > 3; // a long list of start rows: keep the shop and the help where they can be seen
  if (many) items.push(...extra);
  if (!lead) items.push({ label: 'Only your party leader can start a fight', desc: 'When your leader starts, the whole party is pulled in together.' });
  else {
    let low = 0; if (inPt) for (const m of pt.members) { const o = String(m) === String(net.id) ? null : findOther(m); if (o && (o.lv || 1) < ARENA_LVL) low++; }
    if (low) items.push({ label: `${low} of your party ${low === 1 ? 'is' : 'are'} below level ${ARENA_LVL}`, desc: 'They stay behind in the city.' });
    for (const s of AR.starts(best).reverse()) {
      const st = AR.stage(s);
      items.push({ label: `Start at stage ${s}: ${st.name.split(',')[0]}`, desc: `${st.bandName} · Power ×${AR.powerTxt(s)} · for level ${st.rec}+${inPt ? ' · whole party' : ''}`, btn: 'Fight!', fn: () => arenaStart(s) });
    }
  }
  if (!many) items.push(...extra);
  openMenu(n.name + ' — Battle Arena', items, `Level ${ARENA_LVL}+ · alone, or a party of up to 5 (the leader starts)`);
}
function openArenaShop() {
  const md = P.arena.medals | 0, best = arenaBest(), items = [];
  const buy = (id, n, cost) => { if ((P.arena.medals | 0) < cost) { sfx.error(); toast('Not enough Arena Medals', '#ff9a9a', 'now'); return; } P.arena.medals -= cost; announce(R.grant(P, { items: [id + '*' + n] }, ST), 'Bought with Arena Medals'); openArenaShop(); };
  for (const [id, n, cost] of AR.MEDAL_SHOP) { const it = ITEMS[id]; if (it) items.push({ label: `${n > 1 ? n + ' × ' : ''}${it.name}`, desc: `${cost} medals`, btn: 'Buy', enabled: md >= cost, fn: () => buy(id, n, cost) }); }
  const owned = (id) => R.countItem ? R.countItem(P, id) > 0 : false;
  const missed = AR.MILESTONES.filter((m) => m.s <= best && ITEMS[m.id] && !owned(m.id) && !Object.values(P.equip || {}).some((e) => e && e.id === m.id));
  if (missed.length) items.push({ label: 'Arena gear you passed', head: true });
  for (const m of missed) { const it = ITEMS[m.id], cost = AR.MILESTONE_PRICE(m.s); items.push({ label: it.name, desc: `Stage ${m.s} prize · level ${it.lvl} · ${cost} medals`, btn: 'Buy', enabled: md >= cost, fn: () => buy(m.id, 1, cost) }); }
  openMenu(`Medal shop — ${md} Arena Medals`, items, 'Arena Medals: 1 per stage won, 3 per champion, 10 per showcase boss, +3 for every 10 wins in a row.');
}
function arenaStart(s) {
  if (arena.run || P.down || mode !== 'play') return;
  const pt = net.party, ids = [String(net.id)];
  if (pt && Array.isArray(pt.members)) for (const m of pt.members) { const o = String(m) === String(net.id) ? null : findOther(m); if (o && (o.lv || 1) >= ARENA_LVL && !o.gm) ids.push(String(o.pid)); }
  const r = { id: String(net.id) + ':' + Date.now().toString(36), host: String(net.id), ids, s: clamp(s | 0, 1, AR.MAX_STAGE) };
  if (ids.length > 1) net.sendTo('party', { t: 'arena', k: 'go', r: r.id, s: r.s, h: r.host, ids });
  arenaEnter(r);
}
function arenaEnter(r) {
  const A = AA(); if (!A) return;
  closeModal(); if (UI.isOpen()) UI.close(); if (P.riding) dismount();
  arena.run = { id: r.id, host: String(r.host), ids: new Set(r.ids.map(String)), s: r.s, first: r.s, cleared: 0, won: new Set(), phase: 'intro', t: 6, boss: null, lost: 0, gone: 0 };
  const i = Math.max(0, r.ids.map(String).indexOf(String(net.id))), sp = A.spots[i % A.spots.length];
  flash(); teleport(sp[0], sp[1] + 0.3, sp[2]); P.yaw = Math.atan2(sp[0] - A.x, sp[2] - A.z); // face the middle of the stage
  P.hp = P.maxHp; P.safeT = 4; P.deb.slow = P.deb.root = P.deb.burn = P.deb.poison = 0; resetSurvival();
  show('bLeaveArena', true); sfx.boss(); stinger('quest');
  banner('Battle Arena', `${AR.stage(r.s).bandName} · stage ${r.s} is coming…`);
}
// the host announces each stage; everyone shows it
function arenaIntro() {
  const r = arena.run; r.phase = 'intro'; r.t = 5; r.boss = null;
  net.sendTo('party', { t: 'arena', k: 'stage', r: r.id, s: r.s }); arenaStageMsg(r.s);
}
function arenaStageMsg(s) {
  const st = AR.stage(s);
  if (st.kind === 'showcase') banner(`STAGE ${s}`, `${st.name.split(',')[0]} is coming! Power ×${AR.powerTxt(s)}`);
  else if (st.kind === 'champion') banner(`CHAMPION · STAGE ${s}`, `${st.name} · Power ×${AR.powerTxt(s)}`);
  else banner(`Stage ${s}`, `${st.name.split(',')[0]} · Power ×${AR.powerTxt(s)}`);
  sfx.boss();
}
function arenaSpawn() {
  const r = arena.run, A = AA(), st = AR.stage(r.s), def = mobDef(AR.ARENA_Z, st.code); if (!A || !def) return;
  const n = 1 + arenaMates().length, y = A.y + (def.fly || def.swim ? 3 : 0.05);
  const m = makeMob(AR.ARENA_Z, st.code, A.x, y, A.z, true, net.id + ':ab' + (++mobSeq), null, { lvl: st.lvl, hpMul: st.hpMul * AR.partyHp(n) });
  m.dmg *= st.M; m.pw = st.M; m.stage = r.s; m.home.set(A.x, y, A.z); m.aggro = true; m.xp = 0; m.coins = 0;
  r.boss = m.id; r.phase = 'fight'; r.lost = 0;
  fx.ritual('bossArrive', { pos: m.pos, r: 8, color: def.accent }); sfx.boss(); shake = Math.max(shake, 0.6);
  bannerAll(st.name.split(',')[0] + (st.kind === 'champion' ? ' the Champion' : '') + ' enters!', `Stage ${r.s} · Power ×${AR.powerTxt(r.s)}`);
}
// a kill in the arena (from any client): helper monsters give a little, a boss clears the stage
function arenaCredit(ev) {
  const r = arena.run; if (!r || !inArenaVol()) return;
  if ((+ev.k || 0) >= AR.DECOY_CODE) return; // a decoy popped
  if ((+ev.k || 0) >= AR.BOSS_CODE) FAIR.victory(); // the stage's boss falls: victory pose
  if ((+ev.k || 0) < AR.BOSS_CODE) {
    const lv = AR.bossLevel(r.s), st = R.mobStats(lv, {}, 'mob');
    spillCoins(new V3(+ev.x || P.pos.x, (+ev.y || P.pos.y) + 1, +ev.zz || P.pos.z), Math.round(st.coins * 1.5)); gainXp(st.xp * 0.5);
    return;
  }
  arenaCleared(clamp(num(ev.s, r.s) | 0, 1, AR.MAX_STAGE), ev);
}
function arenaCleared(s, ev) {
  const r = arena.run; if (!r || r.won.has(s)) return; r.won.add(s);
  const first = s > arenaBest(); r.cleared++;
  const g = AR.reward(s, first, r.cleared), st = AR.stage(s);
  P.arena.w = (P.arena.w | 0) + 1; if (first) P.arena.best = s; P.arena.medals = (P.arena.medals | 0) + g.medals;
  const items = g.items.map(([id, n]) => id + '*' + n); if (g.potions) items.push('HEAL*' + g.potions); items.push(...g.gear);
  const res = R.grant(P, { coins: g.coins, xp: g.xp, items }, ST);
  res.lines.push(`+${g.medals} Arena Medal${g.medals > 1 ? 's' : ''}`);
  if (P.down) { P.down = false; show('downed', false); P.hp = Math.round(P.maxHp * 0.5); P.safeT = 3; toast('The crowd cheers you back on your feet!', '#7dff8a', 'now'); }
  else P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.3);
  sfx.level(); victoryMusic(); fx.pillar(+ev.x || P.pos.x, +ev.y || P.pos.y, +ev.zz || P.pos.z, 3, 0xffd75e, 30); stinger('quest');
  banner(s >= AR.MAX_STAGE ? 'ARENA LEGEND!' : `Stage ${s} cleared!`, s >= AR.MAX_STAGE ? 'You beat all 150 stages of the Battle Arena!' : first ? 'A new best!' : `${r.cleared} in a row`);
  announce(res, st.kind === 'regular' ? 'Arena prize!' : 'Big arena prize!');
  if (g.gear.length) later(1.2, () => toast(`Arena gear won: ${g.gear.map((id) => ITEMS[id] ? ITEMS[id].name : id).join(', ')}! Look in your bag.`, '#ffd75e'));
  if (r.cleared >= 2) later(2.4, () => toast(`Arena Fervor: +${Math.round(AR.fervor(r.cleared) * 100)}% damage while your streak lasts`, '#ffb070', 'now'));
  if (r.host === String(net.id)) {
    for (const m of mobs.slice()) if (m.mine && m.zone === AR.ARENA_Z) { fx.burst(_b.set(m.pos.x, m.pos.y + m.h / 2, m.pos.z), m.def.color, 12, 4); removeMob(m); }
    r.phase = s >= AR.MAX_STAGE ? 'done' : 'break'; r.t = s >= AR.MAX_STAGE ? 12 : AR.BREAK_S;
  }
  if (s >= AR.MAX_STAGE) later(12, () => { if (arena.run === r) arenaExit('won'); });
  saveGame();
}
function arenaWipe() {
  const r = arena.run; if (!r) return;
  net.sendTo('party', { t: 'arena', k: 'wipe', r: r.id }); arenaExit('wipe');
}
// leave the arena: everyone in the run ends here sooner or later (all down, left, the host left, all 150 beaten)
function arenaExit(why) {
  const r = arena.run; if (!r) return; arena.run = null;
  if (r.host === String(net.id)) {
    for (const m of mobs.slice()) if (m.mine && m.zone === AR.ARENA_Z) removeMob(m);
    if (why !== 'wipe') net.sendTo('party', { t: 'arena', k: 'end', r: r.id });
  }
  P.down = false; show('downed', false); P.hp = P.maxHp; P.deb.slow = P.deb.root = P.deb.burn = P.deb.poison = 0; resetSurvival();
  show('bLeaveArena', false); arena.leaveT = 0; leaveLabel(false);
  arenaToCity();
  const best = arenaBest(), reached = r.won.size ? Math.max(...r.won) : 0;
  // (a moment later, or the city's "Dimension of Valley" banner would cover it)
  if (why === 'wipe') { later(0.6, () => banner('Defeated!', reached ? `You won ${r.won.size} stage${r.won.size > 1 ? 's' : ''} this time. Your best: stage ${best}` : `Try again! Your best: stage ${best}`)); stinger('death'); }
  else if (why === 'host') toast('Your party leader left the arena, so the fight is over. You keep everything you won!', '#ffb070', 'now');
  else if (why === 'won') { later(0.6, () => banner('Arena Legend', 'All 150 stages beaten!')); stinger('quest'); }
  else toast(reached ? `You left the arena after ${r.won.size} win${r.won.size > 1 ? 's' : ''}. Your best: stage ${best}` : 'You left the arena.', '#9fe0ff');
  saveGame();
}
function arenaToCity() {
  const g = world.city && world.city.arena && world.city.arena.gate;
  if (g) teleport(g[0], g[1] + 0.2, g[2]); else { const h = homeSpot(); teleport(h.x, h.y, h.z); }
  P.safeT = 3; flash();
}
function arenaNet(d, from) {
  const k = d.k;
  if (k === 'go') {
    const pt = net.party; if (!pt || String(pt.leader) !== String(from) || String(d.h) !== String(from)) return;
    if (!Array.isArray(d.ids) || !d.ids.map(String).includes(String(net.id)) || typeof d.r !== 'string') return;
    if (arena.run || mode !== 'play' || P.level < ARENA_LVL || P.down) return;
    const o = findOther(from); toast(`${o && o.name ? o.name : 'Your party leader'} takes the party into the Battle Arena!`, '#ffd75e');
    arenaEnter({ id: d.r.slice(0, 40), host: String(from), ids: d.ids.slice(0, 5).map(String), s: clamp(num(d.s, 1) | 0, 1, AR.MAX_STAGE) });
    return;
  }
  const r = arena.run; if (!r || d.r !== r.id) return;
  if (k === 'stage' && String(from) === r.host) { r.s = clamp(num(d.s, r.s) | 0, 1, AR.MAX_STAGE); arenaStageMsg(r.s); }
  else if (k === 'wipe' && r.ids.has(String(from))) arenaExit('wipe');
  else if (k === 'end' && String(from) === r.host) arenaExit('host');
}
let arenaKickT = 0;
function arenaTick(dt) {
  if (mode !== 'play') return;
  const r = arena.run, A = AA();
  if (!r) { // nobody stays on the stage without a fight (a stray flight, an old save)
    if (A && inArenaVol() && !account.test && time > arenaKickT) { arenaKickT = time + 2; arenaToCity(); toast('Only the Arena Master in Valley City can send you to the Battle Arena.', '#ffb070'); }
    return;
  }
  if (A && !P.down && (P.pos.y < A.y - 8 || !inArenaVol())) { // fell off, or was carried out: back onto the stage
    const sp = A.spots[0]; teleport(sp[0], sp[1] + 0.3, sp[2]); P.safeT = 2; toast('The arena pulls you back onto the stage!', '#9fe0ff', 'now');
  }
  if (arena.leaveT > 0 && (arena.leaveT -= dt) <= 0) leaveLabel(false);
  if (r.host !== String(net.id)) { // the host runs the stages: without them the fight is over
    const h = findOther(r.host);
    r.gone = h && inArenaVol(h.pos) ? 0 : r.gone + dt; if (r.gone > 8) { arenaExit('host'); return; }
  }
  if (P.down && !arenaMates().some((o) => !o.down)) { arenaWipe(); return; }
  if (r.host !== String(net.id)) return;
  r.t -= dt;
  if (r.phase === 'intro' && r.t <= 0) arenaSpawn();
  else if (r.phase === 'fight' && !mobById.get(r.boss)) { r.lost += dt; if (r.lost > 3) arenaIntro(); } // the boss went missing: call the stage again
  else if (r.phase === 'break' && r.t <= 0) { r.s = Math.min(AR.MAX_STAGE, r.s + 1); arenaIntro(); }
}
function leaveLabel(armed) { const b = $('bLeaveArena'); if (b) b.textContent = armed ? '🚪 Tap again to leave' : '🚪 Leave arena'; }
function arenaLeaveTap() {
  if (!arena.run) return;
  if (arena.leaveT <= 0) { arena.leaveT = 3; leaveLabel(true); toast(arena.run.host === String(net.id) && arena.run.ids.size > 1 ? 'Tap again to leave. You lead, so the fight ends for your whole party.' : 'Tap again to leave the arena.', '#ffd75e'); return; }
  arenaExit('leave');
}
onTap('bLeaveArena', arenaLeaveTap);

// ------------------------------------------------------------ beginner training: the city gates stay shut until it is done
const gateIdx = quest.findIndex((q) => q.id === 'firstHunt');
const trainingDone = () => gateIdx < 0 || P.step >= gateIdx;
let gateLast = null, gateMsgT = 0;
function updateGate() {
  if (trainingDone() || P.down || account.test) { gateLast = null; return; } // the game master may always leave the city
  if (inCity(P.pos.x, P.pos.z)) { (gateLast || (gateLast = new V3())).copy(P.pos); return; }
  if (gateLast && P.pos.distanceTo(gateLast) < 8) {
    P.pos.copy(gateLast); P.vel.x = P.vel.z = 0;
    if (time > gateMsgT) { gateMsgT = time + 4; toast('A guard steps in front of you: "Not yet, young hero! Finish your training first."', '#ffd75e'); toast(quest[P.step].text, '#ffe9a0'); }
  }
}
// ------------------------------------------------------------ game master tools (test mode only)
function gmLevel(to) {
  to = clamp(to, 1, D.MAX_LEVEL); if (to <= P.level) return;
  let need = -P.xp; for (let l = P.level; l < to; l++) need += xpNeed(l);
  if (R.gainXp(P, need + 1)) onLevelUp();
}
function gmGear() {
  const t = clamp(Math.floor(P.level / 10), 0, 9), w = `w_${P.hero}_${t}`, a = `a_${t}_${HEROES[P.hero].gear}`;
  if (ITEMS[w]) P.equip.weapon = { id: w, enh: (P.equip.weapon && P.equip.weapon.enh) || 0 };
  if (ITEMS[a]) P.equip.armor = { id: a, enh: (P.equip.armor && P.equip.armor.enh) || 0 };
  return t;
}
// ---- game master: play as any hero (keeps level, skills, bag and story; gear swaps to the same tier for the new hero)
function gmSwitchHero(k) {
  if (!account.test || !HEROES[k] || k === P.hero) return;
  const old = P.hero; P.hero = k;
  const w = P.equip.weapon, m = w && new RegExp('^w_' + old + '_(.+)$').exec(w.id);
  if (m && ITEMS['w_' + k + '_' + m[1]]) w.id = 'w_' + k + '_' + m[1];
  const a = P.equip.armor, am = a && /^a_(\d+)_/.exec(a.id), aid = am && `a_${am[1]}_${HEROES[k].gear}`;
  if (aid && ITEMS[aid]) a.id = aid;
  const e = HEROES[k].elem; if (!P.elems.includes(e)) P.elems.push(e); P.elem = e;
  lookKey = ''; recalc(); hotbarKey = ''; UI.badges(); saveGame(true);
  fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.4, elemColor(e), 20); sfx.level();
  toast(`You are now ${HEROES[k].name}`, '#c8a8ff');
}
function openHeroSwitch() {
  openMenu('Play as another hero', HERO_ORDER.map((k) => ({ label: HEROES[k].name + (k === P.hero ? ' (now)' : ''), desc: `${HEROES[k].title || ''} · ${ELEMENTS[HEROES[k].elem].name}`, btn: k === P.hero ? '✓' : 'Play', enabled: k !== P.hero, fn: () => { gmSwitchHero(k); closeModal(); } })),
    'Your level, skills, bag and story stay the same. Your weapon and armour change to the new hero\'s version.');
}
// ---- game master: new accounts wait here until approved (server: auth.php 'pending' / 'approve' / 'reject')
let gmPendingN = 0, gmPendT = -1e9;
async function openApprovals() {
  const r = await account.pendingList();
  if (!r.ok) { toast(r.msg || 'Could not load the list', '#ff9080'); return; }
  gmPendingN = r.list.length;
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() / 1000 - t) / 60)); return m < 60 ? m + ' min ago' : m < 2880 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' days ago'; };
  const decide = async (u, yes) => { const d = await account.decide(u, yes); toast(d.msg || '', d.ok ? (yes ? '#7dff8a' : '#ffd75e') : '#ff9080'); openApprovals(); };
  const items = [];
  for (const x of r.list) {
    items.push({ label: x.user, desc: 'Asked ' + ago(x.t), btn: 'Approve', fn: () => decide(x.user, true) });
    items.push({ label: '↳ reject ' + x.user, desc: 'Removes the request (the name becomes free)', btn: 'Reject', fn: () => decide(x.user, false) });
  }
  if (!items.length) items.push({ label: 'Nobody is waiting', desc: 'New players appear here after they register', btn: 'Refresh', fn: () => openApprovals() });
  openMenu(`New players waiting (${r.list.length})`, items, 'Only approve names you know. Players can only log in once approved.');
}
// tell the game master when someone new asks to join
// "What's new" popup: once per update, when the hero is first standing in the world with nothing else open
let newsDone = false, newsT = 0;
function newsCheck() {
  if (newsDone || mode !== 'play' || modal || P.down) { newsT = 0; return; }
  if ((newsT += 1 / 60) < 1.5) return; // let the world settle first
  newsDone = true;
  // a hero on the Beginner's Road (graduation lesson H2 included) gets no What's new at all: it is all new to them, and the
  // popup would hold up Quill's next line. This version counts as seen; later versions pop up as usual.
  const C = P.coach, learning = !C || !(C.grad || C.legacy) || (C.grad && !C.legacy && !C.gm && C.on !== 'off' && !C.done.H2 && !C.skip.H2);
  if (learning) { try { markNewsSeen(); } catch (e) { /* storage blocked */ } return; }
  try { maybeShowNews(P.step === 0 && (P.playTime || 0) < 120); } catch (e) { /* no news */ }
}
async function gmPendingCheck() {
  if (gmFly && mode === 'play' && (effects.fly || 0) < 300) { effects.fly = 600; effTotal.fly = 600; } // fly mode: never runs out
  if (!account.test || mode !== 'play' || time - gmPendT < 60) return; gmPendT = time;
  const r = await account.pendingList(); if (!r.ok) return;
  if (r.list.length > gmPendingN) toast(`${r.list.length} new player${r.list.length > 1 ? 's' : ''} waiting for approval: Menu → Game master tools`, '#c8a8ff');
  gmPendingN = r.list.length;
}
function openGM() {
  if (!account.test) return;
  const done = (msg) => { recalc(); P.hp = P.maxHp; hotbarKey = ''; UI.badges(); saveGame(); toast(msg, '#c8a8ff'); openGM(); };
  const sec = (label) => ({ label, head: true });
  openMenu('Game master tools', [
    sec('Players'),
    { label: 'Players', desc: 'Every account: who is playing, progress, play time; teleport, heal, gifts, reset to level 1, approve, suspend, passwords', btn: 'Open', fn: () => GMP.open() },
    { label: `New players waiting${gmPendingN ? ' (' + gmPendingN + ')' : ''}`, desc: 'Approve or reject new accounts', btn: 'Open', fn: () => openApprovals() },
    sec('Travel'),
    { label: 'Teleport', desc: 'Tap a spot on the map, jump to a player, a waystone or a dimension, and back', btn: 'Go', fn: () => openGMTeleport() },
    { label: 'Tap the map to teleport', desc: 'Opens the world map: tap anywhere to go there', btn: 'Map', fn: () => gmMapTeleport() },
    ...(gmBack.length ? [{ label: 'Back to where I was', desc: `${gmBack.length} jump${gmBack.length > 1 ? 's' : ''} to go back`, btn: 'Back', fn: () => gmGoBack() }] : []),
    sec('Items'),
    { label: 'Item catalogue', desc: `Every item and block in the game: tap to put it in your bag (your bag has ${P.bag.length} slots)`, btn: 'Open', fn: () => GMT.open() },
    { label: 'Coins +5000', btn: '+5000', fn: () => { P.coins += 5000; done('+5000 coins'); } },
    { label: 'Large potions ×10', btn: 'Give', fn: () => { R.addItem(P, 'potion_l', 10); done('10 large potions'); } },
    { label: 'Every brew for my level ×3', desc: 'Healing, Mending, Might, Ironskin, Swiftness, Focus, Keen Eye, Lifeblood, Rune Oil, Scholar, Lucky, Thunder Flask, Phoenix', btn: 'Give', fn: () => { R.addItem(P, D.healId(P.level), 3); for (const k in D.BREWS) R.addItem(P, D.brewId(k, P.level), 3); R.addItem(P, 'phoenix', 1); done('Brews added'); } },
    { label: 'Every helmet, mask and boots', desc: 'One of each piece of visible gear (they go in the bag)', btn: 'Give', fn: () => { let n = 0; for (const id of D.GEAR_NET) if (ITEMS[id].type !== 'wings' && !R.addItem(P, id, 1)) n++; done(n + ' pieces of gear added'); } },
    { label: 'Survival potions ×5 each', desc: 'Bubble Brew, Cloudwalk Draught and Ember Ward Tonic', btn: 'Give', fn: () => { for (const id of QUICK_ITEMS) R.addItem(P, id, 5); done('Survival potions added'); } },
    sec('My hero'),
    { label: `Play as another hero`, desc: `Now: ${HEROES[P.hero].name}`, btn: 'Switch', fn: () => openHeroSwitch() },
    { label: `Level: ${P.level}`, desc: 'Set any level from 1 to 100 (going up brings skill points)', btn: 'Set', fn: () => openGMLevel() },
    { label: 'Learn every skill at max rank', desc: `All four skills to rank ${D.MAX_RANK}`, btn: 'Max', fn: () => { P.skills = [0, 1, 2, 3].map(() => D.MAX_RANK); done('All skills maxed'); } },
    { label: 'Skill points +20', btn: '+20', fn: () => { P.sp += 20; done('+20 SP'); } },
    { label: 'Gear for my level', desc: 'Equip the hero weapon and armour that match your level', btn: 'Equip', fn: () => { const t = gmGear(); done('Tier ' + (t + 1) + ' gear equipped'); } },
    { label: 'Enhance my gear +1', desc: `Weapon +${(P.equip.weapon && P.equip.weapon.enh) || 0}, armour +${(P.equip.armor && P.equip.armor.enh) || 0} (max +10)`, btn: '+1', fn: () => { for (const k of ['weapon', 'armor']) if (P.equip[k]) P.equip[k].enh = Math.min(10, (P.equip[k].enh || 0) + 1); done('Gear enhanced'); } },
    { label: 'Pass all four temple trials', desc: 'Learn every element and Awaken', btn: 'Pass', fn: () => { for (const e of ELEM_ORDER) R.passTrial(P, e); done('All elements learned'); } },
    { label: `Wings tier: ${ST.wing && ST.wing.t ? ST.wing.t : 'none'}`, desc: 'Wear the next wings (1 double jump, 2 glide, 3 fly, 4 fly forever)', btn: 'Next', fn: () => { const t = ((ST.wing && ST.wing.t) || 0) % 4 + 1; P.equip.wings = { id: D.WING_TIERS[t].id, enh: 0 }; done('Wings tier ' + t); } },
    { label: 'Companion +5 levels', desc: P.pet ? `${P.pet.name}, level ${P.pet.lvl}` : 'Adopt one first', btn: '+5', enabled: !!P.pet, fn: () => { for (let i = 0; i < 5; i++) R.petGainXp(P, D.petNeed(P.pet.lvl)); buildPet(); done('Companion level ' + P.pet.lvl); } },
    { label: 'Fill the Synergy bar', desc: P.pet ? `${P.pet.name}: ${Math.floor(P.pet.syn || 0)}%` : 'Adopt a Companion first', btn: 'Fill', enabled: !!P.pet, fn: () => { if (!P.pet.out) { P.pet.out = true; buildPet(); } P.pet.syn = 0; synAdd(PS.SYN.max * 2); P.pet.syn = PS.SYN.max; done('Synergy is full'); } },
    { label: 'Reset my hero to level 1', desc: 'A brand-new start for this hero (same hero, name and look). A backup is kept.', btn: 'Reset', cls: 'warn', fn: () => gmResetMine(0) },
    sec('Story'),
    ...(P.coach && P.coach.grad ? [] : [{ label: 'Skip beginner coaching', desc: 'Quill stays quiet on this hero; the story stays as it is', btn: 'Skip', fn: () => gmSkipBeginner('lessons') },
      { label: 'Skip to chapter 2', desc: 'Skip the coaching and the whole Valley story', btn: 'Skip', fn: () => gmSkipBeginner('map1') }]),
    { label: 'Complete this quest step', desc: quest[P.step] ? quest[P.step].text : 'Story finished', btn: 'Done', enabled: P.step < quest.length, fn: () => { advance(); done('Quest step completed'); } },
    { label: 'Skip ahead to a chapter', desc: 'Completes every story step before it', btn: 'Pick', enabled: P.step < quest.length, fn: () => openGMChapters() },
    sec('Powers (this session only)'),
    { label: 'No damage', desc: gmGod ? 'On: monsters cannot hurt you' : 'Off', btn: gmGod ? 'Off' : 'On', fn: () => { gmGod = !gmGod; done(gmGod ? 'No damage: on' : 'No damage: off'); } },
    { label: 'Invisible to monsters', desc: gmHide ? 'On: monsters do not notice you' : 'Off', btn: gmHide ? 'Off' : 'On', fn: () => { gmHide = !gmHide; if (gmHide) for (const m of mobs) if (m.mine && !m.big) m.aggro = false; done(gmHide ? 'Invisible to monsters' : 'Monsters can see you again'); } },
    { label: 'Fly mode', desc: gmFly ? (isTouch ? 'On: hold JUMP to rise, DOWN to sink' : 'On: hold SPACE to rise, SHIFT to sink') : 'Off', btn: gmFly ? 'Off' : 'On', fn: () => { gmFly = !gmFly; if (gmFly) addEffect('fly', 600); else if (effects.fly > 0) effects.fly = 0.05; done(gmFly ? 'Fly mode on' : 'Fly mode off'); } },
    { label: 'Open every waystone', desc: gmWays ? 'On for this session' : 'Travel anywhere (this session only)', btn: gmWays ? 'Off' : 'On', fn: () => { gmWays = !gmWays; if (gmWays) for (const w of world.waystones) if (!P.ways.includes(w.id)) P.ways.push(w.id); done(gmWays ? 'All waystones open' : 'Waystones back to normal'); } },
    { label: 'Time of day', desc: 'Morning, noon, sunset or night (on this device only)', btn: 'Set', fn: () => openGMTime() },
    { label: 'Reveal the whole map', btn: 'Reveal', fn: () => { fogBits.fill(1); fogDirty = true; done('Map revealed'); } },
  ], 'Only the game master account sees these tools.');
}
// ---- game master: set the level (down too), skip the story ahead, time of day
function gmSetLevel(to) {
  to = clamp(to | 0, 1, D.MAX_LEVEL);
  if (to > P.level) gmLevel(to);
  else if (to < P.level) { P.level = to; P.xp = 0; recalc(); }
  P.hp = P.maxHp; UI.badges(); saveGame(); toast('Level ' + P.level, '#c8a8ff');
}
function openGMLevel() {
  const row = (to, label) => ({ label: label || 'Level ' + to, btn: to === P.level ? '✓' : 'Set', enabled: to !== P.level, fn: () => { gmSetLevel(to); openGMLevel(); } });
  openMenu(`Level: ${P.level}`, [
    { label: 'Level −1', btn: '−1', enabled: P.level > 1, fn: () => { gmSetLevel(P.level - 1); openGMLevel(); } },
    { label: 'Level +1', btn: '+1', enabled: P.level < D.MAX_LEVEL, fn: () => { gmSetLevel(P.level + 1); openGMLevel(); } },
    { label: 'Level −10', btn: '−10', enabled: P.level > 1, fn: () => { gmSetLevel(P.level - 10); openGMLevel(); } },
    { label: 'Level +10', btn: '+10', enabled: P.level < D.MAX_LEVEL, fn: () => { gmSetLevel(P.level + 10); openGMLevel(); } },
    ...[1, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100].map((l) => row(l, l === 30 ? 'Level 30 (arena unlocks)' : l === 100 ? 'Level 100 (max)' : '')),
  ], 'Going down keeps skills, skill points and gear; going up gives the skill points of every new level.');
}
function openGMChapters() {
  const items = chapters.filter((c) => c.from > P.step).map((c) => ({ label: c.name, desc: `Story step ${c.from + 1}: ${(quest[c.from] || {}).text || ''}`, btn: 'Skip', fn: () => {
    closeModal(); let n = 0; while (P.step < c.from && P.step < quest.length - 1 && n++ < 400) advance(true);
    toast('Story skipped to ' + c.name, '#c8a8ff'); saveGame(true);
  } }));
  if (!items.length) items.push({ label: 'You are in the last chapter' });
  openMenu('Skip ahead to a chapter', items, 'Each skipped step gives its rewards (XP, coins, skills, elements), as if it was played.');
}
function openGMTime() {
  const set = (ph, n) => { dayOffset += (ph - dayPhase()) * DAY_LEN; toast(n, '#c8a8ff'); };
  openMenu('Time of day', [
    { label: 'Morning', btn: 'Set', fn: () => set(0.06, 'Morning') }, { label: 'Noon', btn: 'Set', fn: () => set(0.33, 'Noon') },
    { label: 'Sunset', btn: 'Set', fn: () => set(0.6, 'Sunset') }, { label: 'Night', btn: 'Set', fn: () => set(0.8, 'Night') },
    { label: 'Back to the real time', btn: 'Reset', fn: () => { dayOffset = 0; toast('Real time', '#c8a8ff'); } },
  ], 'Only on this device: everyone else keeps the shared clock (night monsters and night XP follow your sky).');
}
// ---- game master: reset my own hero to level 1 (asks twice; the server keeps a backup, see server/gm.php reset1)
async function gmResetMine(stage) {
  if (stage === 0) {
    openMenu('Reset my hero to level 1?', [
      { label: 'Yes, start this hero again', desc: `${HEROES[P.hero].name}, level ${P.level}, goes back to level 1 at the very start of the story`, btn: 'Yes', cls: 'warn', fn: () => gmResetMine(1) },
      { label: 'No, keep my hero', btn: 'Keep', fn: () => openGM() },
    ], 'Level, skills, items, coins, companion and story all start again. Your hero, name and Wardrobe look stay.');
    return;
  }
  if (stage === 1) {
    openMenu('Are you really sure?', [
      { label: 'Reset now', desc: 'A backup of your hero is kept: Players → your name → Restore a backup brings it back', btn: 'Reset', cls: 'warn', fn: () => gmResetMine(2) },
      { label: 'No, keep my hero', btn: 'Keep', fn: () => openGM() },
    ]);
    return;
  }
  closeModal();
  saveGame(true); await account.flush(); // the backup the server keeps is the hero as it is right now
  await account.hold();
  const r = await account.gm('gm_act', { id: 'me', op: 'reset1' });
  if (!r.ok) { account.stale = false; toast(r.msg || 'The reset did not work.', '#ff9080'); return; }
  gmResetNotice();
}
// ---- game master: teleport myself
const gmBack = []; // where I was before each jump (newest last)
function gmGo(x, y, z, name) {
  if (mode !== 'play') return;
  gmBack.push([P.pos.x, P.pos.y, P.pos.z]); if (gmBack.length > 12) gmBack.shift();
  closeModal(); if (UI.isOpen()) UI.close();
  if (P.down) { P.down = false; show('downed', false); P.hp = P.maxHp; }
  flash(); teleport(x, y, z); P.safeT = Math.max(P.safeT, 2); sfx.level();
  if (name) toast(name, '#c8a8ff');
  saveGame();
}
function gmGoBack() { const p = gmBack.pop(); if (!p) return; closeModal(); flash(); teleport(p[0], p[1], p[2]); P.safeT = 2; toast('Back where you were', '#c8a8ff'); saveGame(); }
function gmMapTeleport() { closeModal(); if (UI.isOpen()) UI.close(); openMap({ text: 'tap a spot to teleport there', fn: (x, z) => gmGo(x, WH - 3, z, `Teleported to ${Math.round(x)}, ${Math.round(z)}`) }); }
// the players in the game right now, with where they are (server/gm.php gm_where)
async function gmWhere() { const r = await account.gm('gm_where'); return r.ok ? r.list.filter((p) => String(p.pid) !== String(net.id)) : null; }
// go to a player; they may be in another realm (a realm only shows its own players): move into theirs first
async function gmGoTo(p) {
  if (p.realm && net.on && p.realm !== net.realm) {
    toast(`Moving to realm ${p.realm}…`, '#c8a8ff'); net.stop();
    const err = await net.start(account.token, p.realm, null);
    if (err) { toast(`Could not join realm ${p.realm}: ${err}`, '#ff9080'); reconnect(); }
    else { show('roomTag'); $('roomTag').textContent = net.room; }
  }
  gmGo(p.x + 1.5, p.y, p.z + 1, `You are next to ${p.user}`);
}
async function openGMTeleport() {
  const zoneName = (z) => (ZONE_INFO[z] ? ZONE_INFO[z].name : '');
  const items = [
    { label: 'Tap a spot on the map', desc: 'Opens the world map: tap anywhere to go there', btn: 'Map', fn: () => gmMapTeleport() },
    ...(gmBack.length ? [{ label: 'Back to where I was', btn: 'Back', fn: () => gmGoBack() }] : []),
    { label: 'Valley City', desc: 'The city waystone', btn: 'Go', fn: () => { const w = world.waystones[0]; gmGo(w.x + 1.5, w.y, w.z + 0.5, 'Valley City'); } },
    { label: 'Players in the game', head: true },
  ];
  const list = await gmWhere();
  if (!list) items.push({ label: 'Could not load the players', btn: 'Retry', fn: () => openGMTeleport() });
  else if (!list.length) items.push({ label: 'Nobody else is playing right now' });
  else for (const p of list) items.push({ label: p.user, desc: `Level ${p.lv} · ${zoneName(p.zn)} · realm ${p.realm}${p.realm !== net.realm ? ' (another realm)' : ''}`, btn: 'Go', fn: () => gmGoTo(p) });
  items.push({ label: 'Waystones', head: true });
  for (const w of world.waystones.slice().sort((a, b) => a.zone - b.zone || a.id.localeCompare(b.id))) items.push({ label: w.name, desc: zoneName(w.zone), btn: 'Go', fn: () => gmGo(w.x + 1.5, w.y, w.z + 0.5, w.name) });
  items.push({ label: 'Dimensions and special places', head: true });
  ZONES.forEach((zn, i) => { if (i > 0 && zn.c) items.push({ label: zoneName(i), desc: 'Its middle', btn: 'Go', fn: () => gmGo(zn.c[0], WH - 3, zn.c[1], zoneName(i)) }); });
  for (const k of ['abyss', 'sky', 'magma']) {
    const a = world.special && world.special[k]; if (!a) continue;
    const p = k === 'sky' ? a.launch : a.entrance || [a.x, a.y || SEA, a.z];
    items.push({ label: `The ${a.name}`, desc: k === 'sky' ? 'The launch ledge on the peak' : 'Its entrance', btn: 'Go', fn: () => gmGo(p[0] + 0.5, k === 'abyss' ? Math.max(p[1], SEA + 1) : p[1] + 0.5, p[2] + 0.5, `The ${a.name}`) });
  }
  if (!account.test || mode !== 'play' || P.down || (modal && modal !== 'menu')) return; // closed while loading
  openMenu('Teleport', items, 'Back to where I was undoes a jump. Teleporting other players: Players → a player.');
}
onTap('bHelp', (e) => { e.stopPropagation(); toggleHelp(); });
async function reconnect() {
  if (net.on || resetting || !account.signedIn) return;
  const err = await net.start(account.token, net.realm || 0, null);
  if (!err) { toast('Back online!', '#7dff8a'); show('roomTag'); $('roomTag').textContent = net.room; }
  else if (err === 'auth') { resetting = true; say('Adventure of Dimensions', ['Your login has run out.', 'Log in again to keep playing.'], () => location.reload()); }
  else setTimeout(reconnect, 10000);
}
let fpsNext = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (fpsCap) { // frame cap: a running schedule (not 'time since the last frame'), so 45 on a 60 Hz screen really gives ~45 (frames alternate 17/33 ms)
    const iv = 1000 / fpsCap; if (now < fpsNext - 2) return;
    fpsNext += iv; if (now - fpsNext > iv) fpsNext = now + iv;
  }
  const ft = now - fpsLast; fpsLast = now; frameN++; tuneRes(ft);
  if (fpsShow && fpsEl) { fpsN++; if (now - fpsT >= 500) { const f = Math.round(fpsN * 1000 / Math.max(1, now - fpsT)); fpsEl.textContent = f + ' FPS' + (resScale < 0.99 ? ' · ' + Math.round(resScale * 100) + '%' : ''); { const tb = $('topBtns'); if (tb && tb.offsetWidth) { const r = tb.getBoundingClientRect(); fpsEl.style.right = Math.round(innerWidth - r.left + 6) + 'px'; fpsEl.style.top = Math.round(r.top + (r.height - fpsEl.offsetHeight) / 2) + 'px'; } } fpsEl.dataset.q = f >= (fpsCap || 60) * 0.9 ? 'ok' : f >= 24 ? 'mid' : 'low'; fpsN = 0; fpsT = now; } }
  const dt = Math.min(fpsCap && fpsCap <= 45 ? 0.042 : 0.033, (now - last) / 1000); last = now; time += dt;
  if (mapRow < MAPN) { // while the map is open it gets most of the frame and redraws as the image fills in
    const open = modal === 'map'; mapStep(open ? 16 : mode === 'play' ? 1.5 : 8);
    if (open && (mapRedrawT -= dt) <= 0) { mapRedrawT = 0.25; renderMap(); }
  }
  updateTimers(dt); if (shake > 0) shake = Math.max(0, shake - dt * 1.6);

  if (mode === 'boot' || mode === 'title' || mode === 'select' || mode === 'cut') {
    let fx0 = VILLAGE[0], fz0 = VILLAGE[1];
    const cc = mode === 'cut' && cut ? cut.slides[cut.i].cam : '';
    if (cc.startsWith('zone')) { const k = +cc.slice(4), zn = ZONES[k], at = k !== 0 && zn.altar ? zn.altar : zn.camp; fx0 = at[0]; fz0 = at[1]; }
    calcColumn(Math.floor(fx0), Math.floor(fz0), _o); const fy = _o.h + 2;
    const left = world.update(fx0, fz0, mode === 'boot' ? 3 : 2);
    if (mode === 'boot') { $('loading').textContent = `Building the world… ${Math.max(0, 100 - left)}%`; if (left === 0) showTitle(); }
    let useRoom = false;
    if (mode === 'cut' && cut) {
      cut.t += dt; const s = cut.slides[cut.i]; useRoom = room.apply(s.cam, cut.t);
      const cb = $('cutBar'); if (cb) cb.style.width = (s.end ? 100 : clamp(cut.t / cut.dur * 100, 0, 100)) + '%';
      if (!s.end && cut.t >= cut.dur) cutNext(false);
    }
    if (useRoom) { renderer.render(room.scene, room.camera); return; }
    const a = time * 0.07; camera.position.set(fx0 + Math.sin(a) * 46, fy + 24, fz0 + Math.cos(a) * 46); camera.lookAt(fx0, fy, fz0);
    updateSky(dt, fx0, fz0); updateLife(dt, false);
    if (P.model) P.model.visible = false;
    marker.update(null); marker.goal(null);
    fx.update(dt, time); skyFx.render(scene, camera); return;
  }

  // ---- play
  updatePlayer(dt); updateGate(); arenaTick(dt); gmPendingCheck(); newsCheck();
  spawnMobs(dt); updateArenas(); updateRift(dt); updateVaults(dt);
  for (const m of mobs.slice()) updateMob(m, dt);
  updateHazards(dt); eruptions.update(dt);
  updateProjs(dt); updateOthers(dt); updatePeerPets(dt);
  fogReveal(dt); ACT.update(dt); FAIR.update(dt); updateGuide(dt); coachUI.place(); updatePet(dt); synShrinkTick(dt); petAuraTick(dt); updateSynTrain(dt); updateTraining(dt); updatePractice(dt); updateLoot(dt); updatePlates(dt);
  if (P.barrierT > 0) { P.barrierT -= dt; if (P.barrierT <= 0) P.barrier = 0; }
  if (net.on && net.rev !== netRev) { netRev = net.rev; syncPeers(); }
  if (net.on && net.fail > 25) {
    net.on = false; show('roomTag', false); voice.stop();
    for (const o of others.values()) { removePeerPet(o); if (o.model) { scene.remove(o.model); skyFx.removeBlob(o.model); } if (o.mount) scene.remove(o.mount); } others.clear(); for (const m of mobs.slice()) if (!m.mine) removeMob(m);
    if (net.err === 'kicked' || net.err === 'auth') { saveGame(); resetting = true; say('Adventure of Dimensions', [net.err === 'kicked' ? 'Your account was opened on another device, so this one stopped.' : 'Your login has run out.', 'Log in again to keep playing.'], () => location.reload()); }
    else { toast('Lost connection to the game server — trying again…', '#ffb0a0', 'now'); reconnect(); }
  }
  world.update(P.pos.x, P.pos.z, 1);
  updateMusic(dt);
  slowT -= dt; if (slowT <= 0) { slowT = 0.5; updateNpcs(); refreshCrops(); fightNear = mobs.some((m) => m.aggro && Math.abs(m.pos.x - P.pos.x) < 18 && Math.abs(m.pos.z - P.pos.z) < 18); }

  // hero model (and mount)
  const M = P.model, up = P.riding && mountMesh ? (mountMesh.userData.seatY || 1) : 0; M.visible = !P.fp && !camClose;
  M.position.copy(P.pos); M.position.y += up; M.rotation.y = P.yaw + Math.PI; M.rotation.x = P.down ? -1.4 : 0; if (P.down) M.position.y += 0.3;
  WST.air = !P.onGround && !P.inFluid && !P.riding ? 1 : 0; WST.fly = flyingNow() && !P.onGround ? 1 : 0; WST.glide = WING.glide ? 1 : 0; WST.beat = WING.beat; M.userData.wst = WST;
  // wings hide under water; back only after 0.4 s dry so bobbing at the surface does not flicker them
  if (fluidAt(P.pos.x, P.pos.y + 0.9, P.pos.z) === B.WATER) { WST.wet = 1; wetT = time; } else if (time - wetT > 0.4) WST.wet = 0;
  animateHumanoid(M, P.walkT, P.moving && !P.down, P.atkT, !P.onGround && !P.inFluid && !P.riding, { mounted: P.riding, dodge: P.rollT > 0 ? 1 - P.rollT / 0.32 : 0, cast: P.castT > 0 ? P.castT / 0.5 : 0, strike: P.atkRate ? FEEL.contact : 0,
    busy: P.down || P.inFluid || !!FAIR.emote || FAIR.seated || fightNear || P.calmT < 3, low: !P.down && P.hp < P.maxHp * 0.25 }); weaponMotes(M, dt, P.elem); // busy / low: the hero's long idle and low-health stance (models.js persona)
  FAIR.pose(M, dt); // fair seats, emotes and held prizes
  if (mountMesh) { mountMesh.visible = !P.fp && !camClose; mountMesh.position.copy(P.pos); mountMesh.rotation.y = P.yaw + Math.PI; if (mountMesh.userData.anim) mountMesh.userData.anim(P.walkT, P.moving); }
  if (P.hurtT > 0) M.visible = M.visible && Math.sin(time * 50) > 0;
  // jewel
  const js = quest[P.step]; const showJ = !!js && js.type === 'jewel', ja = world.altars[8];
  if (showJ && !jewel && ja) { jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xff70e0 })); jewel.position.set(ja.x, ja.y + 4, ja.z); scene.add(jewel); }
  if (jewel) { jewel.visible = showJ; jewel.rotation.y = time * 2; jewel.position.y = ja.y + 4 + Math.sin(time * 2) * 0.3; }
  bossCamTick(dt); updateCamera(); marker.update(aim.m && aim.hold > 0 && !P.down ? aim.m : null, time, !aim.on); marker.goal(tapGoal ? tapGoal.x : null, tapGoal && tapGoal.y, tapGoal && tapGoal.z, time);
  updateSky(dt); updateLife(dt, modal !== 'map' && modal !== 'menu' && modal !== 'ui'); fx.update(dt, time); updateAuras(dt); updateLevelAuras(dt); updateFightHud(); updateArGuide(dt); stuckCheck(dt); if (holiday) holiday.update(dt, time, camera.position);
  if (mode === 'play') { folk.update(dt, P.pos, nightF); pets.update(dt, { x: P.pos.x, y: P.pos.y, z: P.pos.z, speed: Math.hypot(P.vel.x, P.vel.z), inCity: inCity(P.pos.x, P.pos.z) }); }
  // block outline
  const sl = slots()[P.slot]; let tb = null;
  if (sl && sl.kind !== 'weapon' && !modal) tb = targetBlock();
  outline.visible = !!tb; if (tb) outline.position.set(tb.x + 0.5, tb.y + 0.5, tb.z + 0.5);
  updateHud(); updateFloats(dt); drawHotbar();
  miniT -= dt; if (miniT <= 0) { miniT = 0.12; drawMini(); }
  input.actEdge = false; input.jumpEdge = false;
  skyFx.render(scene, camera); // post-processing (js/post.js) when the quality allows, else a plain renderer.render
}


// ------------------------------------------------------------ v4: the walled city, companions, ground loot, monster name plates, monster book
const COMP = D.COMPANIONS || {};
const inCity = (x, z) => !!(world.inCity && world.inCity(x, z));
function townAt(x, z, pad = 0) { const T = world.towns; if (T) for (const k in T) { const t = T[k]; if (t && Math.hypot(x - t.x, z - t.z) < t.r + pad) return +k; } return -1; }
// picking up loot: the recorded loot cue by kind; the music stinger (or a coin) while those clips are not decoded
const pickSound = (k) => { if ((k === 'coin' || k === 'item' || k === 'rare') && Sfx.has('loot', { kind: k })) Sfx.play('loot', { kind: k }); else if (AC && musicOn) stinger(k); else sfx.coin(); };
// ---- monster book: what each monster does, for the bestiary page
const MOVE_INFO = {
  bite: ['Bite', 'near', 'A quick close-range attack.'], charge: ['Charge', 'near', 'Rushes at you in a straight line. Roll aside!'],
  leap: ['Leap', 'near', 'Jumps onto you from a distance. Watch for the red circle.'], slam: ['Ground Slam', 'near', 'Smashes the ground around itself.'],
  spin: ['Whirl', 'near', 'Spins, hitting everything close by.'], swoop: ['Swoop', 'near', 'Dives at you from the air.'],
  shot: ['Shot', 'far', 'Fires a projectile at you.'], spread: ['Spread Shot', 'far', 'Fires a fan of projectiles.'], lob: ['Lob', 'far', 'Throws something that lands on a red mark.'],
  rockfall: ['Rockfall', 'far', 'Rocks fall from above onto red marks.'], beam: ['Beam', 'far', 'A long straight beam. Step out of the line.'],
  breath: ['Breath', 'near', 'Breathes a cone in front of itself.'], pull: ['Pull', 'far', 'Drags you towards itself.'], burrow: ['Burrow', 'near', 'Hides underground, then bursts up under you.'],
  blink: ['Blink', 'far', 'Teleports next to you.'], howl: ['Howl', 'near', 'Howls to make nearby monsters stronger.'], heal: ['Heal', 'near', 'Heals itself or its friends.'],
  shield: ['Shield', 'near', 'Raises a shield. Hit it with the element it fears to break it.'], summon: ['Summon', 'far', 'Calls more monsters to help.'],
};
function mobInfo(zone, code) {
  const def = mobDef(zone, code); if (!def) return null;
  const kind = kindOf(code), L = D.zoneLevel(zone), lvl = kind === 'titan' ? [L + 14, L + 14] : kind === 'boss' ? [L + 10, L + 10] : kind === 'mini' ? [L + 5, L + 5] : [L, L + 5];
  const st = R.mobStats(lvl[0], def, kind), ids = [...new Set([def.atk, ...(def.moves || [])].filter(Boolean))];
  if (!ids.length) ids.push(kind === 'mob' ? 'bite' : 'slam');
  const elem = def.elem && def.elem !== 'random' ? def.elem : D.ZONE_ELEM ? D.ZONE_ELEM[zone] : 'none';
  const weak = ELEM_ORDER.find((e) => ELEMENTS[e].beats === elem) || null;
  return { name: def.name, kind, elem, lvl, hp: st.hp, atk: Math.round(st.dmg), xp: st.xp, coins: st.coins,
    moves: ids.map((id) => { const mi = MOVE_INFO[id] || [id[0].toUpperCase() + id.slice(1), RANGED.has(id) ? 'far' : 'near', '']; return { id, name: mi[0], range: mi[1], desc: mi[2] }; }),
    drop: def.drop && ITEMS[def.drop] ? ITEMS[def.drop].name : null, weak, color: '#' + ((def.color ?? 0xcccccc) >>> 0).toString(16).padStart(6, '0'),
    night: !!def.night, desc: def.desc || '' };
}
const bookKey = (m) => m.zone + ':' + m.code;
function bookSee(m) { if (m.zone === AR.ARENA_Z || m.kind === 'totem' || m.kind === 'avatar' || m.kind === 'rift') return; const k = bookKey(m); if (!(k in P.book)) { P.book[k] = 0; if (UI.badges) UI.badges(); } }
function bookKill(zone, code) { if (zone === AR.ARENA_Z) return; const k = zone + ':' + code; P.book[k] = (P.book[k] || 0) + 1; }

// ---- monster name plates: name, level and a health bar over monsters you are fighting
const PLATE_MAX = 6;
const plateBgMat = new THREE.SpriteMaterial({ color: 0x10131f, depthTest: false, transparent: true, opacity: 0.85 });
function makePlate(m) {
  const g = new THREE.Group(), short = m.def.name.split(',')[0], hot = m.lvl >= P.level + 5 ? '#ff8a7a' : m.lvl <= P.level - 6 ? '#b8c0d0' : '#ffffff';
  const tag = nameSprite(m.zone === AR.ARENA_Z && arena.run ? `${m.kind === 'arena' ? 'Stage ' + arena.run.s : 'Lv ' + m.lvl}  ${short}` : `Lv ${m.lvl}  ${short}`, m.kind === 'mini' ? '#ffd75e' : hot); tag.position.y = 0.32; tag.renderOrder = 999;
  if (tag.material) tag.material.depthTest = false;
  const bg = new THREE.Sprite(plateBgMat); bg.scale.set(1.3, 0.16, 1); bg.renderOrder = 998;
  const fill = new THREE.Sprite(new THREE.SpriteMaterial({ color: m.kind === 'mini' ? 0xffb030 : 0xe8473a, depthTest: false })); fill.center.set(0, 0.5); fill.position.x = -0.62; fill.scale.set(1.24, 0.1, 1); fill.renderOrder = 999;
  const el = new THREE.Sprite(new THREE.SpriteMaterial({ color: elemColor(m.elem), depthTest: false })); el.scale.set(0.16, 0.16, 1); el.position.x = -0.78; el.renderOrder = 999;
  g.add(bg, fill, el, tag); g.userData = { fill, el, elem: m.elem }; scene.add(g); return g;
}
function dropPlate(m) { if (!m.plate) return; scene.remove(m.plate); const u = m.plate.userData; u.fill.material.dispose(); u.el.material.dispose(); const t = m.plate.children[3]; if (t && t.material) { if (t.material.map) t.material.map.dispose(); t.material.dispose(); } m.plate = null; }
let plateT = 0;
function updatePlates(dt) {
  plateT -= dt;
  if (plateT <= 0) {
    plateT = 0.25;
    const want = [];
    for (const m of mobs) {
      if (m.hp <= 0 || m.kind === 'boss' || m.kind === 'totem') { if (m.plate) dropPlate(m); continue; }
      const d = m.pos.distanceTo(P.pos);
      if (d < 18) bookSee(m);
      const fighting = (m.aggro && d < 20) || time - (m.hitT || -99) < 6 || (pet && pet.target === m);
      if (fighting && !m.stealth && !m.burrow) want.push([d, m]); else if (m.plate) dropPlate(m);
    }
    want.sort((a, b) => a[0] - b[0]);
    want.forEach(([, m], i) => { if (i < PLATE_MAX) { if (!m.plate) m.plate = makePlate(m); } else if (m.plate) dropPlate(m); });
  }
  for (const m of mobs) {
    const g = m.plate; if (!g) continue;
    g.position.set(m.pos.x, m.pos.y + m.h + 0.55, m.pos.z); g.visible = m !== hudBoss; // the top boss bar already shows this one
    const f = clamp(m.hp / (m.maxHp || 1), 0, 1); g.userData.fill.scale.x = Math.max(0.001, 1.24 * f);
    if (g.userData.elem !== m.elem) { g.userData.elem = m.elem; g.userData.el.material.color.setHex(elemColor(m.elem)); }
  }
}

// ---- loot on the ground: every player sees and picks up only their own
const loot = [];
const LOOT_LIFE = 180;
function lootMesh(kind, rarity) {
  if (MD.lootModel) { const g = MD.lootModel(kind, rarity); skyFx.prepare(g); return g; }
  const c = kind === 'coin' || kind === 'coins' ? 0xffd34a : [0xdddddd, 0x5cdc6c, 0x5ca8ff, 0xc070ff, 0xffa030][rarity] || 0xdddddd;
  return new THREE.Mesh(new THREE.BoxGeometry(0.3, kind === 'coin' ? 0.08 : 0.3, 0.3), new THREE.MeshLambertMaterial({ color: c }));
}
function dropLoot(pos, kind, o) {
  const a = rand(Math.PI * 2), sp = rand(1.2, 2.6), mesh = lootMesh(kind, o.rarity || 0);
  mesh.position.copy(pos); scene.add(mesh);
  loot.push({ mesh, kind, n: o.n || 1, id: o.id, rarity: o.rarity || 0, t: 0, vel: new V3(Math.sin(a) * sp, rand(4, 6), Math.cos(a) * sp), rest: false, warn: 0, spin: rand(Math.PI * 2) });
  while (loot.length > 90) removeLoot(loot[0]);
}
function removeLoot(l) { scene.remove(l.mesh); const i = loot.indexOf(l); if (i >= 0) loot.splice(i, 1); }
function clearLoot() { while (loot.length) removeLoot(loot[0]); }
function spillCoins(pos, total) {
  if (total <= 0) return;
  const piles = clamp(Math.ceil(total / 25), 1, 6), each = Math.floor(total / piles);
  for (let i = 0; i < piles; i++) dropLoot(pos, total >= 40 ? 'coins' : 'coin', { n: i === piles - 1 ? total - each * (piles - 1) : each });
}
// drops home in on the hero: everything within LOOT_MAGNET (3D) flies over at once, and since all loot here is this
// hero's own (rolled locally by creditKill), the rest of it within LOOT_FAR follows after a short beat, so kills made
// at range, below a cliff, on a ledge or out over water are never lost. Drops that land in water or lava bob up to
// the surface instead of sinking. Only a full bag keeps an item lying on the ground (it shows the "bag full" hint).
const LOOT_MAGNET = 16, LOOT_FAR = 64, LOOT_FAR_T = 1.4;
let lootChirp = 0;
const lootColor = (l) => (l.kind === 'coin' || l.kind === 'coins' ? 0xffd34a : [0xeeeeee, 0x5cdc6c, 0x5ca8ff, 0xc070ff, 0xffa030][l.rarity] || 0xeeeeee);
function startLootFly(l, d) {
  const p = l.mesh.position;
  l.fly = { t: 0, dur: clamp(0.35 + d * 0.022, 0.4, 1.35), sx: p.x, sy: p.y, sz: p.z, arc: Math.min(3.2, 0.9 + d * 0.09), sw: rand(-1, 1) * Math.min(1.5, d * 0.08) };
  l.rest = false;
  if (time - lootChirp > 0.09) { lootChirp = time; sfx.pickup(); }
}
function updateLoot(dt) {
  if (!loot.length) return;
  const room = R.freeSlots(P) > 0, px = P.pos.x, py = P.pos.y + 0.9, pz = P.pos.z;
  for (const l of loot.slice()) {
    l.t += dt; const p = l.mesh.position;
    if (l.t > LOOT_LIFE) { removeLoot(l); continue; }
    l.mesh.rotation.y = l.spin + time * (l.fly ? 9 : 2.2);
    if (l.fly) { // arc toward the hero, speeding up, with a sparkle trail
      const F = l.fly; F.t += dt;
      if (P.down) { l.fly = null; l.vel.set(0, 0, 0); continue; }
      const f = clamp(F.t / F.dur, 0, 1), e = f * f * (3 - 2 * f) * 0.35 + f * f * 0.65, up = Math.sin(f * Math.PI);
      const dx = px - F.sx, dz = pz - F.sz, dl = Math.hypot(dx, dz) || 1;
      p.set(F.sx + dx * e - dz / dl * F.sw * up, F.sy + (py - F.sy) * e + F.arc * up, F.sz + dz * e + dx / dl * F.sw * up);
      l.mesh.scale.setScalar(1 + 0.35 * up);
      if ((l.tr = !l.tr) || l.rarity > 1) fx.trail(p, lootColor(l));
      if (f >= 1) {
        l.mesh.scale.setScalar(1);
        if (l.kind === 'coin' || l.kind === 'coins') fx.burst(_a.set(px, py, pz), 0xffd34a, 3, 2);
        if (!pickLoot(l)) { l.fly = null; p.set(px, P.pos.y + 0.6, pz); l.vel.set(rand(-1, 1), 3, rand(-1, 1)); }
      }
      continue;
    }
    const dx = px - p.x, dz = pz - p.z, dy = py - p.y, d = Math.hypot(dx, dz), d3 = Math.hypot(d, dy);
    const take = !P.down && (room || !(l.kind === 'item' || l.kind === 'gear') || R.countItem(P, l.id) > 0);
    if (take && l.t > 0.4 && (d3 < LOOT_MAGNET || (l.t > LOOT_FAR_T && d3 < LOOT_FAR))) { startLootFly(l, d3); continue; }
    if (!P.down && !take && d < 0.9 && Math.abs(dy) < 2) pickLoot(l); // bag full: the hint
    const fl = fluidAt(p.x, p.y + 0.1, p.z);
    if (fl) { // float up and bob on the surface of water or lava
      l.rest = false; l.vel.x *= 0.9; l.vel.z *= 0.9; l.vel.y = fluidAt(p.x, p.y + 0.35, p.z) ? 2.4 : 0.4;
      p.addScaledVector(l.vel, dt); p.y += Math.sin(time * 3 + l.spin) * 0.004;
    } else if (!l.rest) {
      l.vel.y -= 22 * dt; p.addScaledVector(l.vel, dt);
      const gy = world.groundBelow(p.x, p.y + 0.6, p.z);
      if (gy > 0 && p.y <= gy && !fluidAt(p.x, gy, p.z)) { p.y = gy; l.vel.multiplyScalar(0.35); l.vel.y = Math.abs(l.vel.y) > 1.5 ? -l.vel.y * 0.4 : 0; if (l.vel.lengthSq() < 0.5) { l.rest = true; l.base = gy; } }
      if (p.y < 1) { p.set(P.pos.x, P.pos.y + 1, P.pos.z); l.vel.set(0, 3, 0); } // fell out of the world: back to the hero
    } else p.y = l.base + 0.12 + Math.sin(time * 3 + l.spin) * 0.08;
    l.mesh.visible = l.t < LOOT_LIFE - 10 || Math.sin(time * 18) > -0.2;
  }
}
function pickLoot(l) {
  const p = l.mesh.position;
  if (l.kind === 'coin' || l.kind === 'coins') {
    cev('lootPick');
    P.coins += l.n; floatText(_a.set(p.x, p.y + 1, p.z), '+' + l.n + ' ●', '#ffd75e'); pickSound('coin');
  } else {
    const it = ITEMS[l.id]; if (!it) { removeLoot(l); return true; }
    const left = R.addItem(P, l.id, l.n);
    if (left) { l.n = left; if (time - l.warn > 4) { l.warn = time; toast('Bag full — make room to pick up ' + it.name, '#ffb0a0', 'now'); UI.tip('bagfull'); sfx.error(); } return false; }
    const txt = `+${l.n > 1 ? l.n + ' × ' : ''}${it.name}`;
    cev('lootPick');
    if (it.rarity > 0 || it.stack === 1) { toast(txt, D.RARITY[it.rarity].css, 'keep'); fx.loot(_a.copy(p), it.rarity); pickSound('rare'); } else { floatText(_a.set(p.x, p.y + 1, p.z), txt, '#cfe8ff'); pickSound('item'); }
    UI.tip('loot'); UI.badges();
  }
  removeLoot(l); return true;
}

// ---- companions
let pet = null; // the local companion: { kind, stage, model, pos, yaw, t, act, cds, target, moving, thinkT }
const petDef = () => (P.pet ? COMP[P.pet.kind] : null);
function petMesh(kind, stage) {
  if (MD.petModel) return MD.petModel(kind, stage);
  const c = COMP[kind] ? parseInt(COMP[kind].color.slice(1), 16) : 0xffffff, s = 0.4 + stage * 0.25;
  const m = new THREE.Mesh(new THREE.BoxGeometry(s, s, s * 1.3), new THREE.MeshLambertMaterial({ color: c })); m.position.y = s / 2;
  const g = new THREE.Group(); g.add(m); return g;
}
function buildPet() {
  const was = pet && { kind: pet.kind, x: pet.pos.x, y: pet.pos.y, z: pet.pos.z, yaw: pet.yaw };
  if (pet) { scene.remove(pet.model); skyFx.removeBlob(pet.model); }
  pet = null;
  if (syn.on && (!P.pet || !P.pet.out || mode !== 'play' || !was || was.kind !== P.pet.kind)) endSynergy(true);
  if (!P.pet || !P.pet.out || mode !== 'play') return;
  const stage = R.petStageOf(P), model = petMesh(P.pet.kind, stage);
  petGearLook(model);
  skyFx.prepare(model); skyFx.addBlob(model, 0.3 + stage * 0.1); scene.add(model);
  pet = { kind: P.pet.kind, stage, model, pos: model.position, yaw: P.yaw, t: 0, act: 0, cds: {}, target: null, moving: false, thinkT: 0, fly: !!model.userData.fly };
  pet.pos.set(P.pos.x - 1.2, P.pos.y, P.pos.z - 1.2);
  if (was && was.kind === pet.kind) { pet.pos.set(was.x, was.y, was.z); pet.yaw = was.yaw; }
  if (syn.on) { pet.model.visible = false; if (syn.form) syn.form.position.copy(pet.pos); }
}
const petLevelName = () => (P.pet ? `${P.pet.name} (Lv ${P.pet.lvl})` : '');
function petXp(n) {
  if (!P.pet) return;
  const before = R.petAbilities(P).filter((a) => a.unlocked).length, st0 = R.petStageOf(P), lv = R.petGainXp(P, n);
  if (!lv) return;
  pickSound('petlvl'); const c = petDef();
  toast(`${P.pet.name} reached level ${P.pet.lvl}!`, '#9fe0ff');
  if (pet) fx.levelUp(pet.pos);
  const ab = R.petAbilities(P), now = ab.filter((a) => a.unlocked);
  if (now.length > before) later(1.2, () => banner(`${P.pet.name} learned ${now[now.length - 1].name}!`, now[now.length - 1].desc, 'calm'));
  if (R.petStageOf(P) !== st0) later(0.3, () => { banner(`${P.pet.name} grew up!`, `${D.PET_STAGES[R.petStageOf(P)]} ${c.name}`, 'calm'); stinger('hatch'); buildPet(); if (pet) fx.pillar(pet.pos.x, pet.pos.y, pet.pos.z, 1.2, 0x9fe0ff, 18); });
  recalc(); UI.badges();
}
function adoptPet() {
  const r = R.adoptPet(P); if (!r.ok) return;
  stinger('hatch'); buildPet(); recalc();
  later(0.4, () => { banner('A Companion has chosen you!', `${P.pet.name} the ${petDef().name}`, 'calm'); if (pet) { fx.pillar(pet.pos.x, pet.pos.y, pet.pos.z, 1.4, 0x9fe0ff, 24); fx.levelUp(pet.pos); } });
  if (!P.coach || P.coach.on === 'off') toast(`Open the Companion page to see what ${P.pet.name} can do`, '#9fe0ff'); // else Quill and Keeper Fen show it
  UI.badges(); saveGame();
}
function petFindTarget() {
  if (training) { let best = null, bd = 1e9; for (const o of training.orbs) if (!o.hit) { const d = o.mesh.position.distanceTo(pet.pos); if (d < bd) { bd = d; best = o; } } return best; }
  if (inCity(P.pos.x, P.pos.z)) return null;
  let best = null, bd = 1e9;
  for (const m of mobs) {
    if (m.hp <= 0 || m.burrow || m.stealth || (m.anim & 32)) continue;
    const dh = m.pos.distanceTo(P.pos); if (dh > 13 || Math.abs(m.pos.y - P.pos.y) > 6) continue;
    const engaged = m.aggro || time - (m.hitT || -99) < 5; if (!engaged) continue;
    const s = dh - (m === lastHitMob ? 6 : 0) - (m === pet.target ? 2 : 0);
    if (s < bd) { bd = s; best = m; }
  }
  return best;
}
let lastHitMob = null;
function petDamage(mul) { return (D.petAtk(P.pet.lvl) + PS.petGearStats(P.pet).atk) * mul * (ST.awakened ? 1.1 : 1); }
function petHit(m, mul, o = {}) {
  if (!m || m.hp <= 0) return;
  const c = petDef(), dx = m.pos.x - pet.pos.x, dz = m.pos.z - pet.pos.z, l = Math.hypot(dx, dz) || 1, k = o.st === 'knock' ? 2.2 : 0.4;
  hitMob(m, petDamage(mul) * (o.pounce && m.hp / m.maxHp < 0.35 ? 3 : 1), dx / l * k, dz / l * k, { elem: c.elem, pet: true });
  if (o.st && m.mine) {
    if (o.st === 'stun' && !m.still) m.stunT = Math.max(m.stunT || 0, m.big ? 0.5 : 1.3);
    else if (o.st === 'slow') m.chillT = Math.max(m.chillT || 0, 3.5);
    else if (o.st === 'burn') { m.burnT = 3.2; m.burnD = Math.max(m.burnD || 0, petDamage(mul) * 0.12); }
  }
  if (o.st === 'mark') { m.exposeT = 6; floatText(_b.set(m.pos.x, m.pos.y + m.h + 1, m.pos.z), 'Marked!', '#ffb050'); }
}
function petBolt(m, mul, st, spread = 0) {
  const c = petDef(), from = _a.set(pet.pos.x, pet.pos.y + (pet.fly ? 0.6 : 0.5), pet.pos.z), to = _b.set(m.pos.x + rand(-spread, spread), m.pos.y + m.h * 0.5, m.pos.z + rand(-spread, spread));
  const dir = to.sub(from).normalize(), sp = 24, col = elemColor(c.elem);
  spawnProj({ x: from.x, y: from.y, z: from.z, vx: dir.x * sp, vy: dir.y * sp, vz: dir.z * sp, c: col, dmg: petDamage(mul), mine: true, e: c.elem, st: 'bolt', life: 1.2 });
  net.send({ t: 'proj', p: [r2(from.x), r2(from.y), r2(from.z), r2(dir.x * sp), r2(dir.y * sp), r2(dir.z * sp)], c: col, g: 0, r: 0, s: 0 });
  if (st && m.mine) later(0.25, () => { if (m.hp > 0) { if (st === 'burn') { m.burnT = 3.2; m.burnD = Math.max(m.burnD || 0, petDamage(mul) * 0.12); } else if (st === 'slow') m.chillT = 3.5; } });
}
function petUse(a, tgt) {
  const c = petDef(), col = elemColor(c.elem), here = pet.pos;
  pet.act = 1; pet.cds[a.lvl] = a.cd;
  switch (a.kind) {
    case 'bite': case 'pounce': petHit(tgt, a.mul, { st: a.st, pounce: a.kind === 'pounce' }); fx.burst(_a.set(tgt.pos.x, tgt.pos.y + tgt.h * 0.5, tgt.pos.z), col, 6, 3); break;
    case 'charge': pet.pos.lerp(tgt.pos, 0.7); petHit(tgt, a.mul, { st: a.st }); fx.burst(_a.set(tgt.pos.x, tgt.pos.y + 0.5, tgt.pos.z), col, 14, 5); sfx.boom(); break;
    case 'mark': petHit(tgt, a.mul, { st: 'mark' }); fx.ring(tgt.pos.x, tgt.pos.y + 0.1, tgt.pos.z, 1.4, 0xffb050); break;
    case 'bolt': for (let i = 0; i < (a.n || 1); i++) later(i * 0.12, () => { if (pet && tgt.hp > 0) petBolt(tgt, a.mul, a.st, a.n > 1 ? 0.6 : 0); }); sfx.shoot(); break;
    case 'chain': {
      const pts = [[r2(here.x), r2(here.y + 0.5), r2(here.z)]], hit = new Set(); let cur = tgt;
      for (let i = 0; i < (a.n || 3) && cur; i++) { hit.add(cur); petHit(cur, a.mul, { st: a.st }); pts.push([r2(cur.pos.x), r2(cur.pos.y + cur.h * 0.5), r2(cur.pos.z)]); let nx = null, nd = 7; for (const m of mobs) if (!hit.has(m) && m.hp > 0) { const d = m.pos.distanceTo(cur.pos); if (d < nd) { nd = d; nx = m; } } cur = nx; }
      castFx('chain', { elem: c.elem, rank: 1, pts }); sfx.shoot(); break;
    }
    case 'aoe': {
      const at = a.atTarget && tgt ? tgt.pos : here;
      castFx('nova', { elem: c.elem, rank: 1, pos: [r2(at.x), r2(at.y + 0.2), r2(at.z)], r: a.r }); sfx.boom();
      for (const m of mobs.slice()) if (m.hp > 0 && m.pos.distanceTo(at) < a.r + m.r && !inCity(m.pos.x, m.pos.z)) petHit(m, a.mul, { st: a.st });
      break;
    }
    case 'shield': P.barrier = Math.max(P.barrier || 0, P.maxHp * a.amt); P.barrierT = 8; fx.aura(P.model, 'buff', col, 1.4); floatText(_a.set(P.pos.x, P.pos.y + 2.4, P.pos.z), a.name + '!', '#cfe8ff'); break;
    case 'guard': R.addBuff(P, 'guard', a.amt, a.dur); recalc(); fx.aura(P.model, 'buff', col, a.dur); floatText(_a.set(P.pos.x, P.pos.y + 2.4, P.pos.z), a.name + '!', '#cfe8ff'); break;
    case 'heal': heal(P.maxHp * a.amt); fx.aura(P.model, 'heal', 0x7dffc8, 1.2); net.send({ t: 'heal', x: r2(P.pos.x), z: r2(P.pos.z), r: 10, p: a.amt }); break;
    case 'cdr': for (let i = 0; i < 4; i++) P.cds[i] = Math.max(0, P.cds[i] - a.amt); fx.aura(P.model, 'buff', col, 1); floatText(_a.set(P.pos.x, P.pos.y + 2.4, P.pos.z), a.name + '!', '#e0c8ff'); break;
  }
  if (a.lvl > 1) floatText(_a.set(here.x, here.y + 1.4, here.z), a.name, elemCss(c.elem));
  net.send({ t: 'pa', k: 1 });
}
function petAbilityReady(a, tgt, inCombat) {
  if ((pet.cds[a.lvl] || 0) > 0) return false;
  const d = tgt ? tgt.pos.distanceTo(pet.pos) : 1e9, reach = (tgt ? tgt.r : 0) + 1.5;
  switch (a.kind) {
    case 'bite': case 'pounce': return !!tgt && d < reach && (a.kind !== 'pounce' || tgt.hp / tgt.maxHp < 0.35);
    case 'charge': return !!tgt && d < 7;
    case 'bolt': case 'chain': case 'mark': return !!tgt && d < 10;
    case 'aoe': { const at = a.atTarget && tgt ? tgt.pos : pet.pos; let n = 0; for (const m of mobs) if (m.hp > 0 && m.pos.distanceTo(at) < a.r + m.r && (m.aggro || m === tgt)) n++; return n >= (a.atTarget ? 1 : 2) || (n >= 1 && !!tgt && tgt.big); }
    case 'shield': return inCombat && P.hp < P.maxHp * 0.75 && !(P.barrier > 0);
    case 'guard': return inCombat && P.hp < P.maxHp * 0.7;
    case 'heal': return P.hp < P.maxHp * 0.6;
    case 'cdr': return inCombat && P.cds.some((c) => c > 3);
  }
  return false;
}
// a companion in the sky or under water with its hero: small aura wings while it is up in the air (not for companions
// that have wings of their own, and never on the ground, while riding or in water); the breathing bubble under water
function petSkyWater(p, ground, dt, moving) {
  const m = p.model, pos = m.position, h = m.userData.h || 0.7, sc = m.scale.x || 1;
  const wet = fluidAt(pos.x, pos.y + h * 0.6, pos.z) === B.WATER, up = !wet && pos.y - ground > 0.7;
  p.wk = clamp((p.wk || 0) + (up && !m.userData.fly ? dt * 4 : -dt * 5), 0, 1);
  if (p.wk > 0 && !p.wings) {
    const w = wingPair('glimmer', 1, elemColor(COMP[m.userData.kind] ? COMP[m.userData.kind].elem : 'none'));
    for (const q of [w.L, w.R]) { q.position.set(0, h * 0.62 / sc, -0.12 / sc); m.add(q); }
    p.wings = w;
  }
  if (p.wings) {
    const w = p.wings, k = p.wk, s = (0.62 + 0.2 * (h > 0.8 ? 1 : 0)) / sc * (0.3 + 0.7 * k);
    w.L.visible = w.R.visible = k > 0.01; w.L.scale.setScalar(s); w.R.scale.setScalar(s);
    if (k > 0.01) wingAnim(w, time, moving, PET_FLY_ST, false);
  }
  if (wet || p.wasWet) auras.set(m, wet ? PET_WET : []); p.wasWet = wet; // same bubble as a hero breathing under water
}
const PET_FLY_ST = { air: 1, fly: 1, glide: 0, beat: 0 }, PET_WET = [{ k: 'petbreath' }];
function updatePet(dt) {
  const want = !!(P.pet && P.pet.out);
  if (!want) { if (pet) buildPet(); return; }
  if (!pet || pet.kind !== P.pet.kind) buildPet();
  if (!pet) return;
  if (syn.on) { synTick(dt); return; }
  pet.t += dt; pet.act = Math.max(0, pet.act - dt * 3);
  for (const k in pet.cds) pet.cds[k] -= dt;
  pet.thinkT -= dt;
  if (pet.thinkT <= 0) { pet.thinkT = 0.3; pet.target = petFindTarget(); }
  const tgt = pet.target && (pet.target.orb ? training && !pet.target.hit : pet.target.hp > 0) ? pet.target : null;
  const inCombat = !!tgt || mobs.some((m) => m.aggro && m.pos.distanceTo(P.pos) < 14);
  // where to go: beside the hero, or into the fight
  const ab = R.petAbilities(P).filter((a) => a.unlocked), ranged = ab[0] && ab[0].kind === 'bolt';
  let gx, gz, gy = P.pos.y;
  if (tgt) {
    const tp = tgt.orb ? tgt.mesh.position : tgt.pos, dx = pet.pos.x - tp.x, dz = pet.pos.z - tp.z, l = Math.hypot(dx, dz) || 1, keep = tgt.orb ? 0.3 : ranged ? 6 : (tgt.r || 0.5) + 0.9;
    gx = tp.x + dx / l * keep; gz = tp.z + dz / l * keep; gy = tp.y;
  } else { const s = Math.sin(P.yaw), c = Math.cos(P.yaw); gx = P.pos.x - s * 0.2 + c * 1.25; gz = P.pos.z - c * 0.2 - s * 1.25; } // at the hero's right side, where the camera sees it and its aura (behind, it hid under the buttons)
  const free = !tgt && !P.riding && ((flyingNow() && !P.onGround) || fluidAt(P.pos.x, P.pos.y + 0.5, P.pos.z) === B.WATER); // flies / swims beside the hero
  const dx = gx - pet.pos.x, dz = gz - pet.pos.z, dist = Math.hypot(dx, dz);
  if (Math.hypot(P.pos.x - pet.pos.x, P.pos.z - pet.pos.z) > 22 || Math.abs(P.pos.y - pet.pos.y) > 10) { pet.pos.set(P.pos.x - Math.sin(P.yaw) * 1.5, P.pos.y + 0.5, P.pos.z - Math.cos(P.yaw) * 1.5); pet.target = null; }
  else if (dist > 0.35) {
    const sp = Math.min(dist * 3.5, (tgt ? 8.5 : 6.8) * (ST.speed || 1) * (P.riding || free ? 1.8 : 1));
    pet.pos.x += dx / dist * sp * dt; pet.pos.z += dz / dist * sp * dt; pet.moving = sp > 0.6;
    pet.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - pet.yaw), Math.cos(Math.atan2(dx, dz) - pet.yaw)) * Math.min(1, dt * 10);
  } else { pet.moving = false; if (tgt) { const tp = tgt.orb ? tgt.mesh.position : tgt.pos; pet.yaw = Math.atan2(tp.x - pet.pos.x, tp.z - pet.pos.z); } else pet.yaw += Math.atan2(Math.sin(P.yaw - pet.yaw), Math.cos(P.yaw - pet.yaw)) * Math.min(1, dt * 3); }
  const ground = world.groundBelow(pet.pos.x, Math.max(pet.pos.y, gy) + 2.5, pet.pos.z);
  const ty = free ? Math.max(ground, P.pos.y + 0.45) : pet.fly ? Math.max(ground, gy) + 0.4 : ground > 0 ? ground : gy;
  pet.pos.y += (ty - pet.pos.y) * Math.min(1, dt * (pet.fly || free ? 5 : 12));
  pet.model.rotation.y = pet.yaw;
  petSkyWater(pet, ground, dt, pet.moving || free);
  if (MD.animatePet) MD.animatePet(pet.model, pet.t, pet.moving, pet.act, { time });
  // fight
  if (training && tgt && tgt.orb) { if (tgt.mesh.position.distanceTo(pet.pos) < 1.3 + (pet.fly ? 1 : 0)) { pet.act = 1; trainingHit(tgt); } return; }
  if (P.down || modal) return;
  for (let i = ab.length - 1; i >= 0; i--) { const a = ab[i]; if (petAbilityReady(a, tgt, inCombat)) { petUse(a, tgt); break; } }
}
// ------------------------------------------------------------ Trainer Hale's practice monsters (training yard)
let practice = null;
function yardCenter() { const t = world.npcSpots && world.npcSpots.trainer; return t ? [t[0] - 3, t[1], t[2] - 5] : null; }
function startPractice() {
  const c = yardCenter(); if (!c || mode !== 'play' || P.down) return;
  if (practice) { toast('The practice monsters are already in the yard!', '#9fe0ff', 'now'); return; }
  if (UI.isOpen()) UI.close();
  practice = { n: 0, spawned: 0 };
  const total = practiceTotal();
  for (let i = 0; i < Math.min(3, total); i++) later(0.5 + i * 0.7, practiceSpawn);
  banner('Practice fight!'); stinger('quest'); // Quill and Trainer Hale point at the buttons (lessons B4, B7)
}
// in the story step the trainer keeps sending monsters until enough were beaten with a skill
function practiceTotal() { const s = quest[P.step]; return s && s.type === 'practice' ? 99 : 3; }
function practiceSpawn() {
  if (!practice) return;
  const c = yardCenter(), a = rand(Math.PI * 2), r = rand(2.5, 5.5), x = c[0] + Math.sin(a) * r, z = c[2] + Math.cos(a) * r;
  const m = makeMob(0, practice.spawned % 3, x, groundAt(x, c[1] + 4, z), z, true, net.id + ':p' + (++mobSeq), null, { lvl: Math.max(1, P.level), bound: true });
  m.practice = true; m.aggro = true; m.home.set(x, c[1], z); m.atkCd = 2.5;
  m.dmg = Math.max(1, Math.round(P.maxHp * 0.03)); m.xp = 0; m.coins = 0;
  practice.spawned++; fx.pillar(x, c[1], z, 1, 0x9fe0ff, 12); sfx.ui();
}
function practiceKill(m) {
  if (!practice) return;
  practice.n++;
  const s = quest[P.step], q = s && s.type === 'practice';
  if (q && m.skillHit) { P.kc++; floatText(_a.set(m.pos.x, m.pos.y + 1.5, m.pos.z), `${P.kc}/${s.n}`, '#9fe0ff', true); sfx.coin(); }
  else if (q) cev('hale', { text: isTouch ? 'Good hit! Now finish one with your skill.' : 'Good hit! Finish one with your skill: press [1].' });
  else floatText(_a.set(m.pos.x, m.pos.y + 1.5, m.pos.z), `${practice.n}/3`, '#9fe0ff', true);
  if (q && P.kc >= s.n) { endPractice(); const n = npcs.find((x) => x.key === 'trainer'); say(n ? n.name : 'Trainer Hale', s.lines || ['Well done!'], () => advance()); return; }
  if (practice.spawned < practiceTotal()) later(1.2, practiceSpawn);
  else if (!mobs.some((o) => o.practice)) { endPractice(); banner('Well fought!', 'Come back for another practice fight any time'); sfx.level(); }
}
function endPractice(msg) {
  for (const m of mobs.slice()) if (m.practice) { fx.burst(m.pos, m.def.color, 8, 3); removeMob(m); }
  practice = null; if (msg) toast(msg, '#9fe0ff');
}
function updatePractice(dt = 0) {
  const c = yardCenter(); if (!c || mode !== 'play') return;
  const s = quest[P.step], far = Math.hypot(P.pos.x - c[0], P.pos.z - c[2]);
  if (!practice) { if (s && s.type === 'practice' && far < 9 && !modal && !P.down) startPractice(); return; }
  if (P.down || far > 22) { endPractice('You left the training yard. Talk to Trainer Hale to practise again.'); return; }
  // the practice ram: every few seconds a red mark under the hero, a soft slam (Quill teaches ROLL out of it)
  if (!P.down && !modal) { practice.ramT = (practice.ramT ?? 5) - dt; if (practice.ramT <= 0) { practice.ramT = 6;
    const m = mobs.find((o) => o.practice && !o.dead && o.hp > 0);
    if (m) hazard({ s: 'c', x: P.pos.x, y: P.pos.y, z: P.pos.z, r: 2.2, w: 1.5, d: Math.max(1, Math.round(P.maxHp * 0.04)), e: 'none', ff: 'slam', c: 0xff4a3a }, false); } }
  // Trainer Hale keeps a beginner on their feet: practice never knocks a hero out (they may be reading Quill)
  if (!P.down && P.hp < P.maxHp * 0.4) { P.hp = Math.min(P.maxHp, P.hp + P.maxHp * 0.1 * dt); if (!practice.healSaid) { practice.healSaid = true; floatText(P.pos, 'Hale patches you up', '#7dff8a'); } }
  for (const m of mobs) if (m.practice) { // stay inside the yard fence
    const dx = m.pos.x - c[0], dz = m.pos.z - c[2];
    if (Math.abs(dx) > 7.5) m.pos.x = c[0] + Math.sign(dx) * 7.5;
    if (Math.abs(dz) > 6.5) m.pos.z = c[2] + Math.sign(dz) * 6.5;
  }
}

// training: glowing targets in the ring that the hero and companion chase down together
let training = null;
function startTraining() {
  if (!P.pet) return toast('You have no Companion yet.');
  const ring = world.city && world.city.petRing; if (!ring) return toast('The training ring is in the Companion Grove.');
  if (Math.hypot(P.pos.x - ring[0], P.pos.z - ring[2]) > 12) { toast('Go to the training ring in the Companion Grove to train.', '#9fe0ff'); return; }
  const left = Math.ceil(((P.pet.trainAt || 0) + D.PET_TRAIN_CD * 1000 - Date.now()) / 1000);
  if (left > 0) { toast(`${P.pet.name} is resting. Train again in ${Math.ceil(left / 60)} min — or feed a treat.`, '#9fe0ff'); return; }
  if (!P.pet.out) { P.pet.out = true; buildPet(); }
  if (UI.isOpen()) UI.close();
  training = { t: 40, orbs: [], left: 8, spawnT: 0 };
  banner('Training!', `Help ${P.pet.name} pop the glowing targets`); stinger('quest');
}
function trainingSpawn() {
  const ring = world.city.petRing, a = rand(Math.PI * 2), r = rand(1.5, 5.5), x = ring[0] + Math.sin(a) * r, z = ring[2] + Math.cos(a) * r;
  const y = world.groundBelow(x, ring[1] + 3, z) || ring[1];
  const mesh = new THREE.Mesh(new THREE.OctahedronGeometry(0.35), new THREE.MeshBasicMaterial({ color: elemColor(petDef().elem) }));
  mesh.position.set(x, y + 0.9, z); scene.add(mesh); training.orbs.push({ orb: true, mesh, hit: false, base: y + 0.9 });
}
function trainingHit(o) {
  if (o.hit) return; o.hit = true; fx.burst(o.mesh.position, elemColor(petDef().elem), 10, 4); scene.remove(o.mesh); pickSound('item');
  training.left--; floatText(_a.copy(o.mesh.position), `${8 - training.left}/8`, '#9fe0ff');
  if (training.left <= 0) endTraining(true);
}
function updateTraining(dt) {
  if (!training) return;
  training.t -= dt; training.spawnT -= dt;
  const live = training.orbs.filter((o) => !o.hit);
  if (training.spawnT <= 0 && live.length < 3 && live.length < training.left) { training.spawnT = 1.2; trainingSpawn(); }
  for (const o of live) { o.mesh.rotation.y += dt * 3; o.mesh.position.y = o.base + Math.sin(time * 3 + o.base) * 0.2; if (o.mesh.position.distanceTo(_a.set(P.pos.x, P.pos.y + 0.9, P.pos.z)) < 1.1 || (P.atkT > 0.9 && o.mesh.position.distanceTo(P.pos) < 2.6)) trainingHit(o); }
  const ring = world.city.petRing;
  if (training && (training.t <= 0 || Math.hypot(P.pos.x - ring[0], P.pos.z - ring[2]) > 16)) endTraining(false);
}
function endTraining(won) {
  if (!training) return;
  for (const o of training.orbs) if (!o.hit) scene.remove(o.mesh);
  const popped = 8 - training.left; training = null; if (pet) pet.target = null;
  if (!P.pet || popped <= 0) { toast('Training stopped.'); return; }
  P.pet.trainAt = Date.now(); P.pet.trains = (P.pet.trains || 0) + 1;
  const xp = Math.round(D.petNeed(P.pet.lvl) * (won ? 0.9 : 0.9 * popped / 8));
  banner(won ? 'Great training!' : 'Training over', `${P.pet.name} +${xp} companion XP`);
  petXp(xp); gainXp(Math.round(xpNeed(P.level) * 0.03)); UI.badges(); saveGame();
}
function petPublic() {
  const p = P.pet; if (!p) return null;
  const c = COMP[p.kind], stage = R.petStageOf(P), left = Math.max(0, Math.ceil(((p.trainAt || 0) + D.PET_TRAIN_CD * 1000 - Date.now()) / 1000));
  return { kind: p.kind, kindName: c.name, name: p.name, lvl: p.lvl, maxLvl: D.PET_MAX, xp: p.xp, need: D.petNeed(p.lvl), stage, stageName: D.PET_STAGES[stage], elem: c.elem, desc: c.desc,
    stats: { atk: Math.round(D.petAtk(p.lvl) + PS.petGearStats(p).atk), ...R.petAura({ pet: { ...p, out: true } }) }, abilities: R.petAbilities(P).map((a) => ({ name: a.name, desc: a.desc, lvl: a.lvl, unlocked: a.unlocked, kind: a.kind })),
    out: !!p.out, treats: R.countItem(P, 'pet_treat') + R.countItem(P, 'pet_feast'), trainReady: left === 0, trainLeft: left, training: !!training };
}
// companions of other heroes in the party (they just follow their hero)
function updatePeerPets(dt) {
  for (const o of others.values()) {
    const want = o.petK && COMP[o.petK] ? o.petK + o.petS + (o.petF ? 'F' : '') : '';
    if ((o.petKey || '') !== want) {
      const at = o.pet ? o.pet.model.position.clone() : null, aura = o.pet && o.pet.aura, was = o.pet && o.pet.form;
      if (o.pet) { scene.remove(o.pet.model); skyFx.removeBlob(o.pet.model); o.pet = null; }
      o.petKey = want;
      if (want) {
        const form = !!o.petF, mdl = form ? formModel(o.petK) : petMesh(o.petK, o.petS); skyFx.prepare(mdl); skyFx.addBlob(mdl, form ? 0.6 : 0.3); scene.add(mdl); mdl.position.copy(at || o.pos);
        o.pet = { model: mdl, t: 0, act: 0, fly: !!mdl.userData.fly, yaw: 0, form, base: mdl.scale.x, grow: form ? 0 : 1, pose: 0, poseT: 0, aura: aura || new PetAura(scene, fx.low) };
        if (form) { const c = elemColor(COMP[o.petK].elem); fx.pillar(mdl.position.x, mdl.position.y, mdl.position.z, 1.4, c, 18); o.pet.aura.flare(1.4); }
        else if (was) fx.burst(_a.copy(mdl.position).setY(mdl.position.y + 0.6), elemColor(COMP[o.petK].elem), 12, 4);
      } else if (aura) aura.dispose();
    }
    const p = o.pet; if (!p) continue;
    p.t += dt; p.act = p.form ? (p.act > 0 ? (p.act + dt / 0.6 >= 1 ? 0 : p.act + dt / 0.6) : 0) : Math.max(0, p.act - dt * 3);
    const near = p.form ? 2.6 : 1.4, s = Math.sin(o.yaw), c = Math.cos(o.yaw), gx = o.pos.x + s * near + c * (near - 0.3), gz = o.pos.z + c * near - s * (near - 0.3), pp = p.model.position;
    const dx = gx - pp.x, dz = gz - pp.z, d = Math.hypot(dx, dz);
    if (d > 20) pp.set(gx, o.pos.y, gz); else if (d > 0.3) { const sp = Math.min(d * 3.5, 9); pp.x += dx / d * sp * dt; pp.z += dz / d * sp * dt; p.yaw = Math.atan2(dx, dz); }
    const free = !p.form && !o.mk && ((o.wst && o.wst.fly) || fluidAt(o.pos.x, o.pos.y + 0.5, o.pos.z) === B.WATER); // flies / swims beside its hero
    const g = world.groundBelow(pp.x, o.pos.y + 2.5, pp.z), ty = free ? Math.max(g, o.pos.y + 0.45) : p.fly ? Math.max(g, o.pos.y) + (p.form ? 0.25 : 0.4) : g > 0 ? g : o.pos.y;
    pp.y += (ty - pp.y) * Math.min(1, dt * 8); p.model.rotation.y = p.yaw;
    if (!p.form) petSkyWater(p, g, dt, d > 0.5 || free);
    if (p.form) {
      p.grow = Math.min(1, p.grow + dt / 0.6); p.model.scale.setScalar(p.base * (0.25 + 0.75 * (1 - Math.pow(1 - p.grow, 3))));
      p.poseT = Math.max(0, (p.poseT || 0) - dt / 1.1); const pk = p.poseT > 0 ? Math.min(1, p.poseT * 5, (1 - p.poseT) * 8 + 0.2) : 0;
      if (p.model.userData.anim) p.model.userData.anim(p.t, d > 0.5, p.act, pk > 0 ? { skill: p.pose, k: pk } : null);
    } else if (MD.animatePet) MD.animatePet(p.model, p.t, d > 0.5, p.act, { time });
    if (p.aura) { const e = COMP[o.petK].elem; p.aura.set(p.form ? Math.max(3, o.petA) : o.petA, elemColor(e), e, p.model.userData.h || 0.8); p.aura.scale(p.form ? 2.2 : 1); p.aura.update(dt, p.model, p.model.userData.h || 0.8, !o.mk || p.form); }
  }
}
function removePeerPet(o) { if (o && o.pet) { scene.remove(o.pet.model); skyFx.removeBlob(o.pet.model); if (o.pet.aura) o.pet.aura.dispose(); o.pet = null; o.petKey = ''; } }

// ------------------------------------------------------------ Pet Synergy (docs/PET_SYNERGY.md)
// The Synergy bar (P.pet.syn) fills from hits taken and given and is only emptied by a transformation. One tap on the
// Companion portrait (tSyn, key T) turns the Companion into its hero form (js/petforms.js) for PS.synDuration seconds:
// it fights by itself about once a second for 80% of the hero's hit, can't be hurt, and gives two skills (tFs1 / tFs2,
// keys Y / U). Numbers: js/petsyn.js. Other players see the form (netState pt[2]) and its skills ('sfs' events).
const syn = { on: false, t: 0, dur: 0, cd: [0, 0], form: null, base: 1, grow: 0, act: 0, hitDone: false, atkT: 0, thinkT: 0, target: null, pose: 0, poseT: 0, used: 0, shrink: null, hitT: -9, lastPct: 0 };
let synTrain = null; // Synergy training in the Grove ring: { mob, done }
const SYN_RANGED = new Set(['cinder', 'nimbus', 'glint']); // these forms fight from a few steps away
const petAuraL = new PetAura(scene, fx.low);
const synSkills = () => (P.pet ? PS.formSkills(P.pet.kind) : []);
function synAdd(n) {
  if (!P.pet || !P.pet.out || syn.on || !(n > 0)) return;
  const a = P.pet.syn || 0; if (a >= PS.SYN.max) return;
  const b = Math.min(PS.SYN.max, a + n * PS.synFillMul(P.pet) * (synTrain ? PS.SYN.train : 1)); P.pet.syn = b;
  if (a < 50 && b >= 50) UI.tip('syn50');
  if (b >= PS.SYN.max) { UI.tip('syn100'); cev('synFull'); sfx.level(); floatText(_a.set(P.pos.x, P.pos.y + 2.6, P.pos.z), 'Synergy ready!', '#ffd75e', true); const e = $('tSyn'); if (e) { e.classList.remove('on'); void e.offsetWidth; } }
}
// one of my hits landed (several targets of one skill count once)
function synHit(skill) { if (time - syn.hitT < PS.SYN.hitGap) return; syn.hitT = time; synAdd(skill ? PS.SYN.skill : PS.SYN.hit); }
const synPlaceBlocked = () => !synTrain && (inCity(P.pos.x, P.pos.z) || townAt(P.pos.x, P.pos.z, 2) >= 0);
// why the portrait can't be tapped now ('' = it can)
function synBlock() {
  if (!P.pet) return 'no pet';
  if (syn.on) return 'on';
  if (!P.pet.out) return `Call ${P.pet.name} to your side first (Companion page).`;
  if ((P.pet.syn || 0) < PS.SYN.max) return `Synergy ${Math.floor(P.pet.syn || 0)}%. It fills when monsters hit you and when you hit them.`;
  if (P.riding) return 'Hop off your mount first.';
  if (synPlaceBlocked()) return 'Nothing to fight here! Synergy works out in the world, in the arena and in the training ring.';
  if (!pet || P.down || mode !== 'play' || modal) return 'Not now.';
  return '';
}
function synTap() {
  if (syn.on) return;
  const why = synBlock(); if (why) { if (why !== 'no pet') { toast(why, '#ffe9a0', 'now'); sfx.error(); } return; }
  startSynergy();
}
function startSynergy() {
  // the Companion steps out beside the hero first, so the pillar and the growing form are in full view
  const st = synSpot(null, 0), gy = world.groundBelow(st[0], P.pos.y + 2.5, st[1]);
  if (gy > 0 && Math.abs(gy - P.pos.y) < 2.5 && !world.solid(Math.floor(st[0]), Math.floor(gy + 0.5), Math.floor(st[1])) && !world.solid(Math.floor(st[0]), Math.floor(gy + 1.5), Math.floor(st[1]))) pet.pos.set(st[0], gy, st[1]);
  const c = petDef(), col = elemColor(c.elem), x = pet.pos.x, y = pet.pos.y, z = pet.pos.z;
  P.pet.syn = 0; cev('synOn');
  Object.assign(syn, { on: true, side: 0, dur: PS.synDuration(P.pet), cd: [0, 0], grow: 0, act: 0, hitDone: true, atkT: 0.7, thinkT: 0, target: null, pose: 0, poseT: 0, used: 0 });
  syn.t = syn.dur;
  if (syn.shrink) dropForm(syn.shrink);
  const f = formModel(P.pet.kind); syn.form = f; syn.base = f.scale.x; f.scale.setScalar(syn.base * 0.25); f.position.set(x, y, z); f.rotation.y = pet.yaw;
  skyFx.prepare(f); skyFx.addBlob(f, 0.6); scene.add(f);
  pet.model.visible = false;
  fx.pillar(x, y, z, 1.5, col, 22); fx.ring(x, y + 0.1, z, 4, col); fx.ring(x, y + 0.1, z, 2.4, 0xffffff); fx.flash(col, reduceMotion ? 0.07 : 0.18, 0.5); fx.levelUp(_a.set(x, y, z));
  petAuraL.flare(1.6); sfx.ult(c.elem); shake = Math.max(shake, 0.35);
  const short = FORM_INFO[P.pet.kind] ? FORM_INFO[P.pet.kind].name.split(',')[0] : P.pet.name;
  banner(`${short} awakens!`, `${P.pet.name} fights for ${Math.round(syn.dur)} s`);
  net.send({ t: 'syn', x: r2(x), y: r2(y), z: r2(z), c: col });
  synButtons(true);
}
function dropForm(o) { scene.remove(o.f); skyFx.removeBlob(o.f); syn.shrink = null; }
function endSynergy(quiet) {
  if (!syn.on) return;
  syn.on = false; syn.target = null;
  const f = syn.form; syn.form = null;
  if (f) syn.shrink = { f, t: 0.45, base: f.scale.x };
  if (pet) { pet.model.visible = true; pet.act = 1; if (!quiet) { fx.burst(_a.set(pet.pos.x, pet.pos.y + 0.6, pet.pos.z), elemColor(petDef().elem), 14, 4); toast(`${P.pet.name} is back to normal size. The Synergy bar fills again.`, '#9fe0ff', 'now'); } }
  synButtons(false);
}
function synFindTarget() {
  if (synTrain && synTrain.mob && synTrain.mob.hp > 0) return synTrain.mob;
  const p = pet.pos; let best = null, bd = 1e9;
  const lh = lastHitMob && lastHitMob.hp > 0 && !lastHitMob.rival && lastHitMob.pos.distanceTo(P.pos) < 18 ? lastHitMob : null;
  if (lh) return lh;
  for (const m of mobs) {
    if (m.hp <= 0 || m.burrow || m.stealth || m.rival || (m.anim & 32) || m.kind === 'totem' && !m.aggro) continue;
    const d = m.pos.distanceTo(P.pos); if (d > 16 || Math.abs(m.pos.y - P.pos.y) > 7) continue;
    if (!(m.aggro || time - (m.hitT || -99) < 6 || d < 9)) continue;
    const s = d + m.pos.distanceTo(p) * 0.3; if (s < bd) { bd = s; best = m; }
  }
  return best;
}
// ---- what the form does (local: damage + visuals; formSkillFx draws the same visuals for everyone)
const synDmg = (mul) => ST.atk * PS.formAtkMul(P.pet) * mul;
function synHitMob(m, mul, kx = 0, kz = 0, o = {}) { if (m && m.hp > 0) hitMob(m, synDmg(mul), kx, kz, { elem: petDef().elem, pet: true, form: true, skill: !!o.skill }); }
function synAttack(tgt) {
  const c = petDef(), col = elemColor(c.elem), from = _a.set(pet.pos.x, pet.pos.y + 1.4, pet.pos.z), to = _b.set(tgt.pos.x, tgt.pos.y + tgt.h * 0.5, tgt.pos.z);
  if (SYN_RANGED.has(P.pet.kind)) { fx.beam(from, to, col, 0.22); fx.elemHit(to, c.elem, 0.8); }
  else fx.elemHit(to, c.elem, 1.2);
  const hx = tgt.pos.x - P.pos.x, hz = tgt.pos.z - P.pos.z, hl = Math.hypot(hx, hz) || 1; // pushed away from the hero, like the skills
  synHitMob(tgt, 1, hx / hl * 0.6, hz / hl * 0.6);
  sfx.swing();
}
const v3a = (v) => [r2(v.x), r2(v.y), r2(v.z)];
function formSkillFx(k, a, b, elem, R = 3) {
  const col = elemColor(elem), A = { x: a[0], y: a[1], z: a[2] }, B = { x: b[0], y: b[1], z: b[2] };
  switch (k) {
    case 'quake': fx.mobFx('spikes', { a, b, elem: 'earth', h: 1.4 }); later(0.3, () => { fx.skill('nova', { pos: b, r: 4.5, elem, rank: R }); fx.mobFx('slam', { pos: b, r: 4.5, color: col }); }); break;
    case 'wall': fx.skill('buff', { pos: a, r: 8, dur: 5, elem, rank: R }); fx.ring(A.x, A.y, A.z, 8, col); fx.pillar(A.x, A.y, A.z, 1.2, col, 6); break;
    case 'lance': fx.skill('dash', { pos: [a[0], a[1] + 1, a[2]], to: [b[0], b[1] + 1, b[2]], elem, rank: R }); fx.burst(B, col, 16, 6); fx.ring(B.x, B.y, B.z, 3, 0xffffff); break;
    case 'dawn': fx.skill('heal', { pos: a, r: 10, dur: 1.6, elem, rank: R }); fx.pillar(A.x, A.y, A.z, 1.6, 0xfff0a0, 16); fx.ring(A.x, A.y, A.z, 10, 0xfff0a0); break;
    case 'volley': fx.skill('volley', { pos: [a[0], a[1] + 1.4, a[2]], dir: [b[0] - a[0], 0.15, b[2] - a[2]], elem, rank: R }); break;
    case 'blaze': fx.skill('cast', { pos: a, elem, rank: 5 }); fx.mobFx('strike', { pos: b, r: 2, color: col }); fx.ring(B.x, B.y, B.z, 2.4, col); break;
    case 'fists': fx.skill('spin', { pos: a, r: 2.2, dur: 0.9, elem, rank: R }); fx.burst(B, col, 18, 5); break;
    case 'erupt': fx.skill('nova', { pos: a, r: 6, elem, rank: 5 }); fx.mobFx('nova', { pos: a, r: 6, elem }); break;
    case 'thunder': fx.skill('chain', { pts: [[a[0], a[1] + 2.6, a[2]], ...(Array.isArray(b[3]) ? b[3] : [b.slice(0, 3)])], elem, rank: 5 }); fx.mobFx('strike', { pos: b, r: 2, color: 0xfff6a0 }); break;
    case 'gale': fx.skill('nova', { pos: a, r: 6, elem, rank: R }); fx.mobFx('whirl', { pos: a, dir: [0, 0, 1], sp: 0, dur: 1.2, r: 3, elem }); fx.skill('heal', { pos: a, r: 10, dur: 5, elem, rank: 2 }); break;
    case 'tidal': fx.skill('nova', { pos: a, r: 6, elem, rank: 5 }); fx.mobFx('shockwave', { pos: a, r: 6, sp: 10, elem }); break;
    case 'fortress': fx.skill('buff', { pos: a, r: 10, dur: 2, elem, rank: R }); fx.ring(A.x, A.y, A.z, 10, col); fx.mobFx('heal', { pos: a, color: col }); break;
    case 'prism': fx.skill('beam', { pos: [a[0], a[1] + 1.5, a[2]], dir: [b[0] - a[0], b[1] + 0.8 - a[1] - 1.5, b[2] - a[2]], len: Math.min(16, Math.hypot(b[0] - a[0], b[2] - a[2]) + 1.5), w: 1, elem, rank: 5 }); break;
    case 'dazzle': fx.skill('nova', { pos: a, r: 6, elem, rank: 5 }); fx.flash(0xffffff, 0.22, 0.4); fx.pillar(A.x, A.y, A.z, 1, 0xe8d8ff, 12); break;
    case 'fangs': fx.skill('dash', { pos: [a[0], a[1] + 1, a[2]], to: [b[0], b[1] + 1, b[2]], elem, rank: R }); fx.mobFx('freeze', { pos: b }); break;
    case 'howl': fx.mobFx('howl', { pos: [a[0], a[1] + 2, a[2]], r: 6.5 }); fx.mobFx('spikes', { a, b: [a[0] + (b[0] - a[0]) * 1.4, a[1], a[2] + (b[2] - a[2]) * 1.4], elem: 'water', h: 1.2 }); fx.skill('nova', { pos: a, r: 6.5, elem, rank: R }); break;
  }
}
function foesNear(p, r) { const out = []; for (const m of mobs) if (m.hp > 0 && !m.rival && !(m.anim & 32) && Math.hypot(m.pos.x - p.x, m.pos.z - p.z) < r + m.r && Math.abs(m.pos.y - p.y) < 5) out.push(m); return out; }
function synSkill(n) {
  if (!syn.on || !pet || P.down) return;
  const sk = synSkills()[n - 1]; if (!sk || syn.cd[n - 1] > 0) return;
  const c = petDef(), e = c.elem, mul = PS.formSkillMul(P.pet, n), here = pet.pos;
  let tgt = syn.target && syn.target.hp > 0 ? syn.target : synFindTarget();
  if (!tgt && (sk.mul && !['erupt', 'gale', 'tidal', 'howl', 'dazzle'].includes(sk.k))) { toast('No monster to hit!', '#ffe9a0', 'now'); return; }
  syn.cd[n - 1] = sk.cd; syn.pose = sk.pose; syn.poseT = 1; syn.used |= n; syn.act = 0;
  cev('synSkill', { n });
  if (tgt) pet.yaw = Math.atan2(tgt.pos.x - here.x, tgt.pos.z - here.z);
  const a = v3a(here), b = tgt ? v3a(tgt.pos) : [a[0] + Math.sin(pet.yaw) * 4, a[1], a[2] + Math.cos(pet.yaw) * 4];
  floatText(_a.set(here.x, here.y + 3.2, here.z), sk.name + '!', elemCss(e), true); sfx.skill(e, 'nova');
  // knock-backs push foes away from the hero (and so away from the camera), not toward it from a form standing beside them
  const away = (m, k) => { const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, l = Math.hypot(dx, dz) || 1; return [dx / l * k, dz / l * k]; };
  const stun = (m, s) => { if (m.mine && !m.still) m.stunT = Math.max(m.stunT || 0, m.big ? s * 0.35 : s); };
  const party = (r) => [...others.values()].some((o) => isMate(o) && o.pos.distanceTo(P.pos) < r);
  switch (sk.k) {
    case 'quake': later(0.3, () => { for (const m of foesNear(tgt.pos, sk.r)) { synHitMob(m, sk.mul * mul, ...away(m, 1.2), { skill: true }); stun(m, sk.stun); } shake = Math.max(shake, 0.4); sfx.slam(tgt.pos.x, tgt.pos.z); }); break;
    case 'wall': { const g = Math.min(0.75, sk.guard * mul); R.addBuff(P, 'guard', g, sk.dur); recalc(); fx.aura(P.model, 'guard', elemColor(e), sk.dur); net.send({ t: 'buff', x: a[0], y: a[1], z: a[2], r: 10, d: sk.dur, b: { guard: g } }); floatText(_b.set(P.pos.x, P.pos.y + 2.4, P.pos.z), 'Stone Wall!', '#cfe8ff'); break; }
    case 'lance': { const d0 = tgt.pos.clone(); pet.pos.lerp(d0, 0.75); for (const m of foesNear(d0, 3)) synHitMob(m, sk.mul * mul, ...away(m, sk.knock), { skill: true }); sfx.boom(); break; }
    case 'dawn': { const h = sk.heal * mul; heal(P.maxHp * h); fx.aura(P.model, 'heal', 0xfff0a0, 1.4); net.send({ t: 'heal', x: a[0], z: a[2], r: 10, p: r2(Math.min(0.6, h)) }); break; }
    case 'volley': for (let i = 0; i < sk.n; i++) later(i * 0.07, () => {
      if (!tgt || tgt.hp <= 0) return; const fr = _a.set(pet.pos.x + rand(-0.6, 0.6), pet.pos.y + 1.6 + rand(0, 0.8), pet.pos.z + rand(-0.6, 0.6)), to = _b.set(tgt.pos.x + rand(-0.5, 0.5), tgt.pos.y + tgt.h * 0.5, tgt.pos.z + rand(-0.5, 0.5)), dir = to.clone().sub(fr), dist = dir.length(); dir.normalize();
      spawnProj({ x: fr.x, y: fr.y, z: fr.z, vx: dir.x * 30, vy: dir.y * 30, vz: dir.z * 30, c: elemColor(e), st: 'arrow', life: dist / 30 }); net.send({ t: 'proj', p: [r2(fr.x), r2(fr.y), r2(fr.z), r2(dir.x * 30), r2(dir.y * 30), r2(dir.z * 30)], c: elemColor(e), g: 0, r: 0, s: 1, l: r2(dist / 30) });
      const m = tgt; later(dist / 30, () => { synHitMob(m, sk.mul * mul, 0, 0, { skill: true }); if (m.mine && m.hp > 0) { m.burnT = 3.2; m.burnD = Math.max(m.burnD || 0, synDmg(0.08)); } });
    }); break;
    case 'blaze': synHitMob(tgt, sk.mul * mul, 0, 0, { skill: true }); tgt.blazeT = time + sk.dur; tgt.blazeK = 1 + sk.amp * mul; floatText(_b.set(tgt.pos.x, tgt.pos.y + tgt.h + 1, tgt.pos.z), 'Blazing!', '#ff9a3c', true); if (tgt.mine) { tgt.burnT = sk.dur; tgt.burnD = Math.max(tgt.burnD || 0, synDmg(0.1)); } fx.aura(tgt.model, 'burn', 0xff7a2c, sk.dur); break;
    case 'fists': { pet.pos.lerp(tgt.pos, 0.4); for (let i = 0; i < sk.n; i++) later(i * 0.11, () => { if (tgt.hp > 0) { synHitMob(tgt, sk.mul * mul, 0, 0, { skill: true }); fx.elemHit(_a.set(tgt.pos.x, tgt.pos.y + tgt.h * 0.5, tgt.pos.z), e, 0.8); } }); if (tgt.mine) { tgt.burnT = 3.2; tgt.burnD = Math.max(tgt.burnD || 0, synDmg(0.1)); } break; }
    case 'erupt': for (const m of foesNear(here, sk.r)) { synHitMob(m, sk.mul * mul, ...away(m, 1), { skill: true }); if (m.mine) { m.burnT = 4; m.burnD = Math.max(m.burnD || 0, synDmg(0.12)); } } shake = Math.max(shake, 0.4); sfx.boom(); break;
    case 'thunder': { const pts = [], hit = new Set(); let cur = tgt; for (let i = 0; i < sk.n && cur; i++) { hit.add(cur); synHitMob(cur, sk.mul * mul, 0, 0, { skill: true }); pts.push(v3a(_c.set(cur.pos.x, cur.pos.y + cur.h * 0.5, cur.pos.z))); let nx = null, nd = 8; for (const m of mobs) if (!hit.has(m) && m.hp > 0 && !m.rival) { const d = m.pos.distanceTo(cur.pos); if (d < nd) { nd = d; nx = m; } } cur = nx; } b[3] = pts; sfx.strike(tgt.pos.x, tgt.pos.z); break; }
    case 'gale': { for (const m of foesNear(here, sk.r)) synHitMob(m, 0.6 * mul, ...away(m, 3.5), { skill: true }); const rg = sk.heal * mul / sk.dur; R.addBuff(P, 'regen', rg, sk.dur); recalc(); fx.aura(P.model, 'heal', 0x9fffd8, sk.dur); net.send({ t: 'buff', x: a[0], y: a[1], z: a[2], r: 10, d: sk.dur, b: { regen: r2(rg) } }); break; }
    case 'tidal': for (const m of foesNear(here, sk.r)) { synHitMob(m, sk.mul * mul, ...away(m, 1.5), { skill: true }); if (m.mine) m.chillT = Math.max(m.chillT || 0, 4); } sfx.boom(); break;
    case 'fortress': { const s = P.maxHp * sk.shield * mul; P.barrier = Math.max(P.barrier || 0, s); P.barrierT = 8; fx.aura(P.model, 'shield', elemColor(e), 8); floatText(_b.set(P.pos.x, P.pos.y + 2.4, P.pos.z), 'Shell Fortress!', '#cfe8ff'); net.send({ t: 'psh', x: a[0], z: a[2], r: 10, p: r2(Math.min(0.6, sk.shield * mul)) }); break; }
    case 'prism': for (let i = 0; i < sk.n; i++) later(0.15 + i * 0.16, () => { if (!pet) return; const o = _c.set(pet.pos.x, pet.pos.y + 1.5, pet.pos.z), d = _d.set(tgt.pos.x - o.x, tgt.pos.y + tgt.h * 0.5 - o.y, tgt.pos.z - o.z).normalize(); for (const m of mobs) { if (m.hp <= 0 || m.rival) continue; _b.set(m.pos.x - o.x, m.pos.y + m.h / 2 - o.y, m.pos.z - o.z); const t = _b.dot(d); if (t < 0 || t > sk.len) continue; if (_b.addScaledVector(d, -t).length() < m.r + 0.7) synHitMob(m, sk.mul * mul, d.x * 0.4, d.z * 0.4, { skill: true }); } }); break;
    case 'dazzle': for (const m of foesNear(here, sk.r)) { synHitMob(m, sk.mul * mul, 0, 0, { skill: true }); stun(m, sk.stun); } for (let i = 0; i < 4; i++) P.cds[i] = 0; floatText(_b.set(P.pos.x, P.pos.y + 2.4, P.pos.z), 'Cooldowns ready!', '#e0c8ff', true); break;
    case 'fangs': pet.pos.lerp(tgt.pos, 0.5); for (let i = 0; i < sk.n; i++) later(i * 0.14, () => { if (tgt.hp > 0) synHitMob(tgt, sk.mul * mul, 0, 0, { skill: true }); }); later(sk.n * 0.14, () => { if (tgt.hp > 0 && tgt.mine) { stun(tgt, sk.freeze); tgt.chillT = Math.max(tgt.chillT || 0, 4); } floatText(_b.set(tgt.pos.x, tgt.pos.y + tgt.h + 1, tgt.pos.z), 'Frozen!', '#bfe8ff', true); }); break;
    case 'howl': later(0.25, () => { for (const m of foesNear(here, sk.r)) { synHitMob(m, sk.mul * mul, 0, 0, { skill: true }); if (m.mine) m.chillT = Math.max(m.chillT || 0, 5); } }); break;
  }
  formSkillFx(sk.k, a, b, e); net.send({ t: 'sfs', k: sk.k, n, a, b, e });
  if (party(12) && (sk.k === 'wall' || sk.k === 'dawn' || sk.k === 'gale' || sk.k === 'fortress')) toast('Your friends nearby get it too!', '#9fe8a0', 'now');
  if (syn.used === 3 && P.pet && !P.pet.synT) { P.pet.synT = 1; toast('Both Synergy skills used!', '#7dff8a', 'now'); sfx.coin(); if (synTrain) synTrain.done = true; UI.badges(); saveGame(); }
  synHud(true);
}
// where the form stands, seen from the camera: beside the target (or beside the hero with no target), never between the
// camera and the fight, where it would fill the screen, nor behind the target, where the monster hides it
function synSpot(tgt, keep) {
  const vy = viewYaw(), fx0 = -Math.sin(vy), fz0 = -Math.cos(vy), rx = Math.cos(vy), rz = -Math.sin(vy);
  if (!tgt) return [P.pos.x + rx * 1.9 + fx0 * 0.9, P.pos.z + rz * 1.9 + fz0 * 0.9];
  // flank on the side of the screen away from the hero; switch sides only when the target moves well across
  const side = (tgt.pos.x - P.pos.x) * rx + (tgt.pos.z - P.pos.z) * rz;
  if (!syn.side || syn.side * side < -1.2) syn.side = side < 0 ? -1 : 1;
  const k = syn.side;
  if (keep > 3) { // ranged forms shoot from beside the hero, on the target's side, stepping closer only when it is far
    let x = P.pos.x + rx * k * 1.8 + fx0 * 1.0, z = P.pos.z + rz * k * 1.8 + fz0 * 1.0;
    const dx = x - tgt.pos.x, dz = z - tgt.pos.z, d = Math.hypot(dx, dz);
    if (d > 8.5) { x = tgt.pos.x + dx / d * 8.5; z = tgt.pos.z + dz / d * 8.5; }
    return [x, z];
  }
  // a little toward the camera so its face shows, or past the target when the target is behind the hero (nearer the camera)
  const depth = (tgt.pos.x - P.pos.x) * fx0 + (tgt.pos.z - P.pos.z) * fz0, f = depth < -0.8 ? 0.7 : -0.25;
  let dx = rx * k + fx0 * f, dz = rz * k + fz0 * f; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
  const x = tgt.pos.x + dx * keep, z = tgt.pos.z + dz * keep, ahead = 0.4 - ((x - P.pos.x) * fx0 + (z - P.pos.z) * fz0);
  return ahead > 0 ? [x + fx0 * ahead, z + fz0 * ahead] : [x, z]; // never nearer the camera than the hero
}
// the form, every frame while it lasts (called from updatePet instead of the Companion's own fighting)
function synTick(dt) {
  const f = syn.form; if (!f) { endSynergy(true); return; }
  syn.t -= dt; syn.cd[0] = Math.max(0, syn.cd[0] - dt); syn.cd[1] = Math.max(0, syn.cd[1] - dt);
  if (syn.t <= 0 || P.down || !P.pet || !P.pet.out || P.riding || synPlaceBlocked()) { endSynergy(); return; }
  pet.t += dt; syn.grow = Math.min(1, syn.grow + dt / 0.6);
  syn.thinkT -= dt; if (syn.thinkT <= 0) { syn.thinkT = 0.25; syn.target = synFindTarget(); }
  const tgt = syn.target && syn.target.hp > 0 ? syn.target : null, fr = f.userData.r || 0.7, ranged = SYN_RANGED.has(P.pet.kind);
  let gx, gz;
  const sp = synSpot(tgt, ranged ? 5.5 : tgt ? (tgt.r || 0.5) + fr + 0.5 : 0); gx = sp[0]; gz = sp[1];
  const dx = gx - pet.pos.x, dz = gz - pet.pos.z, dist = Math.hypot(dx, dz);
  let moving = false;
  // it grows in its pillar of light first, then steps in
  if (Math.hypot(P.pos.x - pet.pos.x, P.pos.z - pet.pos.z) > 24) pet.pos.set(P.pos.x - Math.sin(P.yaw) * 2, P.pos.y, P.pos.z - Math.cos(P.yaw) * 2);
  else if (dist > 0.4 && syn.grow >= 1) { const sp = Math.min(dist * 3.5, 9.5 * (ST.speed || 1)); pet.pos.x += dx / dist * sp * dt; pet.pos.z += dz / dist * sp * dt; moving = sp > 0.8; if (!syn.poseT) pet.yaw += Math.atan2(Math.sin(Math.atan2(dx, dz) - pet.yaw), Math.cos(Math.atan2(dx, dz) - pet.yaw)) * Math.min(1, dt * 9); }
  if (tgt && (!moving || syn.act > 0)) pet.yaw += Math.atan2(Math.sin(Math.atan2(tgt.pos.x - pet.pos.x, tgt.pos.z - pet.pos.z) - pet.yaw), Math.cos(Math.atan2(tgt.pos.x - pet.pos.x, tgt.pos.z - pet.pos.z) - pet.yaw)) * Math.min(1, dt * 12);
  const ground = world.groundBelow(pet.pos.x, Math.max(pet.pos.y, P.pos.y) + 2.5, pet.pos.z), ty = (ground > 0 ? ground : P.pos.y) + (f.userData.fly ? 0.25 : 0);
  pet.pos.y += (ty - pet.pos.y) * Math.min(1, dt * 10);
  // basic attack about once a second; it lands at the strike frame of the pose
  syn.atkT -= dt;
  if (syn.act > 0) { syn.act += dt / 0.6; if (!syn.hitDone && syn.act >= 0.55) { syn.hitDone = true; if (tgt) synAttack(tgt); } if (syn.act >= 1) syn.act = 0; }
  if (tgt && syn.atkT <= 0 && syn.poseT <= 0 && !modal) { const reach = ranged ? 10 : (tgt.r || 0.5) + fr + 1.4; if (Math.hypot(tgt.pos.x - pet.pos.x, tgt.pos.z - pet.pos.z) < reach) { syn.atkT = PS.SYN.atkEvery; syn.act = 0.01; syn.hitDone = false; net.send({ t: 'pa', k: 2 }); } }
  syn.poseT = Math.max(0, syn.poseT - dt / 1.1);
  const pk = syn.poseT > 0 ? Math.min(1, syn.poseT * 5, (1 - syn.poseT) * 8 + 0.2) : 0;
  f.position.copy(pet.pos); f.rotation.y = pet.yaw;
  const g = syn.grow < 1 ? 0.25 + 0.75 * (1 - Math.pow(1 - syn.grow, 3)) + Math.sin(syn.grow * Math.PI) * 0.12 : 1; f.scale.setScalar(syn.base * g);
  if (f.userData.anim) f.userData.anim(pet.t, moving, syn.act, pk > 0 ? { skill: syn.pose, k: pk } : null);
}
function synShrinkTick(dt) {
  const s = syn.shrink; if (!s) return;
  s.t -= dt; const k = Math.max(0, s.t / 0.45); s.f.scale.setScalar(s.base * (0.2 + 0.8 * k));
  if (pet) s.f.position.copy(pet.pos);
  if (s.t <= 0) dropForm(s);
}
// HUD: the bar, the portrait button and the two skill buttons
let synKey = '';
function synButtons(on) {
  for (const n of [1, 2]) {
    const el = $('tFs' + n), sk = synSkills()[n - 1]; if (!el) continue;
    show('tFs' + n, on && !!sk);
    if (on && sk) { el.querySelector('b').textContent = sk.name; el.querySelector('.ic').innerHTML = `<span class="svi">${IC.elemIcon(petDef().elem)}</span>`; el.style.setProperty('--sc', elemCss(petDef().elem)); el.title = sk.desc; }
  }
}
function synHud(force) {
  const p = P.pet, has = !!p && mode === 'play';
  const bar = $('synBar'), btn = $('tSyn'); if (!bar || !btn) return;
  const pct = !has ? 0 : syn.on ? syn.t / (syn.dur || 1) * 100 : p.syn || 0, full = has && !syn.on && (p.syn || 0) >= PS.SYN.max;
  const blocked = has && !syn.on && full && !!synBlock();
  const synShow = has && !!p.out && !P.riding && (syn.on || HUD.on || !!synTrain || !p.synT); // out of a fight it hides, once you have learned it
  const key = [synShow, has, p && p.out, p && p.kind, Math.round(pct * 2), full, syn.on, blocked, syn.on ? Math.ceil(syn.t) : 0, syn.cd.map((c) => Math.ceil(c * 4)).join()].join('|');
  if (!force && key === synKey) return; synKey = key;
  show('synBar', has); show('tSyn', synShow);
  if (!has) { show('tFs1', false); show('tFs2', false); return; }
  const col = elemCss(COMP[p.kind].elem);
  if (bar.dataset.k !== p.kind) { bar.dataset.k = btn.dataset.k = p.kind; bar.style.setProperty('--sc', col); btn.style.setProperty('--sc', col); btn.querySelector('.face').innerHTML = `<span class="svi">${IC.petIcon(p.kind)}</span>`; }
  $('synFill').style.width = (syn.on ? pct : p.syn || 0).toFixed(1) + '%';
  setText('synTxt', syn.on ? `SYNERGY ${Math.ceil(syn.t)}s` : `SYNERGY ${Math.floor(p.syn || 0)}%`);
  setCls(bar, 'full', full); setCls(bar, 'on', syn.on);
  btn.style.setProperty('--p', pct.toFixed(1));
  setCls(btn, 'full', full && !blocked); setCls(btn, 'timer', syn.on); setCls(btn, 'no', blocked);
  btn.querySelector('b').textContent = syn.on ? Math.ceil(syn.t) + 's' : full ? (blocked ? 'FULL' : 'TAP!') : Math.floor(p.syn || 0) + '%';
  btn.title = syn.on ? `${p.name}'s Synergy form: ${Math.ceil(syn.t)} s left` : full ? 'Synergy is full! Tap to transform' : `Synergy ${Math.floor(p.syn || 0)}%`;
  if (syn.on) synSkills().forEach((sk, i) => { const el = $('tFs' + (i + 1)); if (!el) return; el.style.setProperty('--cd', (syn.cd[i] / sk.cd).toFixed(3)); setCls(el, 'ready', syn.cd[i] <= 0); });
}
// ---- Synergy training: a practice dummy in the Grove ring that hits back softly; the bar fills five times faster
function synTrainOn() { const q = R.sideById('petsyn'); return !!q && R.sideState(P, q) === 1; }
function startSynTraining() {
  if (!P.pet) { toast('You have no Companion yet.'); return; }
  const ring = world.city && world.city.petRing; if (!ring) { toast('The training ring is in the Companion Grove.'); return; }
  if (Math.hypot(P.pos.x - ring[0], P.pos.z - ring[2]) > 12) { toast('Go to the training ring in the Companion Grove first.', '#9fe0ff'); return; }
  if (training || synTrain) { toast('Finish this training first!', '#9fe0ff'); return; }
  if (!P.pet.out) { P.pet.out = true; buildPet(); }
  if (UI.isOpen()) UI.close(); if (modal === 'menu') closeModal();
  synTrain = { mob: null, done: false }; synDummy();
  banner('Synergy training!', 'Fight the dummy: the Synergy bar fills fast'); stinger('quest');
}
function synDummy() {
  const ring = world.city.petRing, x = ring[0] + rand(-1.5, 1.5), z = ring[2] + rand(-1.5, 1.5);
  const m = makeMob(0, 1, x, groundAt(x, ring[1] + 4, z), z, true, net.id + ':sd' + (++mobSeq), null, { lvl: Math.max(1, P.level), bound: true });
  m.synDummy = true; m.aggro = true; m.home.set(x, ring[1], z); m.atkCd = 2; m.xp = 0; m.coins = 0;
  m.dmg = Math.max(1, Math.round(P.maxHp * 0.03)); m.maxHp = m.hp = Math.max(m.maxHp, Math.round(ST.atk * 300));
  fx.pillar(x, ring[1], z, 1, 0x9fe0ff, 12); synTrain.mob = m;
}
function updateSynTrain(dt) {
  if (!synTrain) return;
  const ring = world.city && world.city.petRing, m = synTrain.mob;
  if (!ring || mode !== 'play' || P.down || Math.hypot(P.pos.x - ring[0], P.pos.z - ring[2]) > 18) { endSynTrain(false); return; }
  if (synTrain.done && !syn.on) { endSynTrain(true); return; }
  if (!m || m.hp <= 0 || !mobs.includes(m)) { synDummy(); return; }
  if (m.hp < m.maxHp * 0.4) m.hp = m.maxHp;
  const dx = m.pos.x - ring[0], dz = m.pos.z - ring[2], l = Math.hypot(dx, dz); if (l > 5.5) { m.pos.x = ring[0] + dx / l * 5.5; m.pos.z = ring[2] + dz / l * 5.5; }
}
function endSynTrain(won) {
  const t = synTrain; if (!t) return; synTrain = null;
  if (t.mob && mobs.includes(t.mob)) { fx.burst(t.mob.pos, 0x9fe0ff, 10, 3); removeMob(t.mob); }
  if (won) { banner('Synergy training complete!', `Tell Keeper Fen what ${P.pet ? P.pet.name : 'your Companion'} can do`); stinger('quest'); sfx.level(); UI.badges(); saveGame(); }
  else toast('Synergy training stopped.', '#9fe0ff');
}
// the Companion's collar and charm show on the pet model (cheap: a ring and a gem on its head pivot)
function petGearLook(model) {
  const parts = model && model.userData.parts, g = P.pet && P.pet.gear; if (!parts || !parts.head || !g) return;
  const col = (e) => { const it = e && ITEMS[e.id]; return it ? parseInt(((D.RARITY[it.rarity] || {}).css || '#d8d8d8').slice(1), 16) : 0; };
  if (g.collar) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.03, 5, 14).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: col(g.collar) })); c.position.set(0, -0.06, 0); parts.head.add(c); }
  if (g.charm) { const c = new THREE.Mesh(new THREE.OctahedronGeometry(0.045), new THREE.MeshBasicMaterial({ color: col(g.charm) })); c.position.set(0, -0.12, 0.13); parts.head.add(c); }
}
function petAuraTick(dt) {
  const h = (o) => (o && o.userData.h) || 0.8;
  if (!pet || !P.pet) { petAuraL.update(dt, null); return; }
  const c = petDef(), tier = PS.petAuraTier(P.pet.lvl), f = syn.on ? syn.form : syn.shrink ? syn.shrink.f : null;
  petAuraL.set(syn.on ? Math.max(3, tier) : tier, elemColor(c.elem), c.elem, h(pet.model));
  petAuraL.scale(f ? 2.2 : 1);
  petAuraL.update(dt, f || pet.model, f ? (f.userData.h || 2.6) : h(pet.model), !P.riding || !!f);
}
// other players' Synergy: the transformation flash ('syn'), form skill visuals ('sfs'), Shell Fortress shield for friends ('psh')
function synNet(d, from) {
  const o = others.get(from), ok = (v) => Array.isArray(v) && v.length >= 3 && v.slice(0, 3).every((n) => Number.isFinite(+n));
  if (d.t === 'syn') { const x = num(d.x), y = num(d.y), z = num(d.z), c = num(d.c, 0x9fe0ff); fx.pillar(x, y, z, 1.5, c, 22); fx.ring(x, y + 0.1, z, 4, c); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 30) sfx.level(); return; }
  if (d.t === 'sfs') { if (!ok(d.a) || !ok(d.b) || typeof d.k !== 'string') return; const b = d.b.slice(0, 3).map(num); if (Array.isArray(d.b[3])) b[3] = d.b[3].filter(ok).slice(0, 8).map((p) => p.slice(0, 3).map(num)); formSkillFx(d.k, d.a.slice(0, 3).map(num), b, ELEMENTS[d.e] ? d.e : 'none', 3); if (o && o.pet) { o.pet.pose = clamp(num(d.n, 1) | 0, 1, 2); o.pet.poseT = 1; } return; }
  if (d.t === 'psh') { if (P.down || Math.hypot(P.pos.x - num(d.x), P.pos.z - num(d.z)) > clamp(num(d.r, 10), 1, 20)) return; P.barrier = Math.max(P.barrier || 0, P.maxHp * clamp(num(d.p, 0.25), 0, 0.6)); P.barrierT = 8; fx.aura(P.model, 'shield', 0x7fd0ff, 8); toast('A friend\'s Companion shields you', '#9fc0ff', 'now'); }
}

// ---- the castle: royal quests
const ROYAL_LINES = {
  king: () => (R.sideState(P, R.sideById('royal4') || {}) === 3 || (P.side.royal4 && P.side.royal4.f) ? ['My daughter is home, and the kingdom is brighter for it.', 'Now finish this, hero. Malgrath must answer for what he did.'] : ['Every night I watch the window and hope.', 'Talk to the Queen, and to my Captain. If anyone can find Elara, it is you and your Companion.']),
  queen: () => ['The castle is so quiet without her laughing in the halls.', 'Be careful out there. Your Companion will warn you when danger is near.'],
  captain: () => ['The walls keep the monsters out. Nothing gets past my guards — except, it seems, a shadow on the wind.', 'Inside the walls no one fights and no one digs. Out there, hero, you do both.'],
  mage: () => ['Books, potions, and far too many stairs. Welcome to my tower.', 'Companions are born of the old magic of the Grove. They grow with every battle you share.'],
  cook: () => ['Taste this! No? More for me.', 'Companions love treats. Keeper Fen bakes the best ones in the city — don\'t tell her I said so.'],
  petkeeper: () => (P.pet ? [`${P.pet.name} looks happy! Companions grow from battles, treats and training together.`, 'At level 10 they grow up a little, and at 25 they are fully grown, with all their powers.'] : ['The eggs are restless. They are waiting for a hero to prove themselves.', 'Defeat King Gloop, the Valley guardian, and come back. I think one of them will choose you.']),
};
function royalTalk(n) {
  // side quests that end by talking to someone
  for (const q of R.activeSides(P)) {
    const st = P.side[q.id];
    if (q.type === 'talk' && q.npc === n.key && !st.f) { say(n.name, q.talk, () => { st.f = 1; stinger(q.npc === 'princess' ? 'royal' : 'quest'); toast(`${q.name}: return to ${NPC_NAMES[q.giver]}`, '#ffd75e'); UI.badges(); saveGame(); }); return true; }
  }
  if (n.key === 'princessCell') {
    const q = R.sideById('royal4'), st = P.side.royal4;
    if (!st || st.f) return false;
    if ((P.minis['9-1'] || 0) <= (st.base || 0)) { say(n.name, ['Hero! Is that you? Is that... my hatchling\'s friend?', 'Old Diggory has the key to this cell. He is somewhere in these tunnels. Beat him and the door will open!']); return true; }
    say(n.name, ['The lock just — clicked! You beat him!', 'I knew the eggs would choose true heroes. Thank you, thank you!', 'Malgrath\'s crows will not catch me twice. I will go home by the secret way — Elowen\'s rune. Come and see me in the castle!'], () => {
      st.f = 1; flash(); stinger('royal'); fx.pillar(n.pos.x, n.pos.y, n.pos.z, 1.2, 0xffd7ff, 26); banner('Princess Elara is free!', `Tell ${NPC_NAMES[q.giver]} the good news`, 'calm'); UI.badges(); saveGame(); updateNpcs();
    });
    return true;
  }
  if (n.key === 'petkeeper') {
    if (!P.pet && P.bosses[0] > 0) { const s = quest[P.step]; if (!(s && s.type === 'talk' && s.npc === 'petkeeper')) { say(n.name, ['Oh! The bell! One of the eggs is cracking — and it is rolling straight towards you!'], adoptPet); return true; } }
    if (P.pet) {
      openMenu(n.name + ' — Companion Grove', [
        { label: `${P.pet.name} the ${petDef().name}`, desc: `Level ${P.pet.lvl} ${D.PET_STAGES[R.petStageOf(P)]}`, btn: 'Companion', fn: () => openUI('pet') },
        { label: 'Training ring', desc: 'Chase the glowing targets together for a big burst of companion XP (every 10 minutes)', btn: 'Train', fn: () => { closeModal(); startTraining(); } },
        { label: 'Synergy training', desc: synTrain ? 'Training now: fight the dummy in the ring' : 'Fight a practice dummy in the ring: the Synergy bar fills 5 times faster', btn: 'Train', enabled: !synTrain, fn: () => { closeModal(); startSynTraining(); } },
        { label: 'Grove shop', desc: 'Treats, feasts and Companion gear', btn: 'Shop', fn: () => openUI('shop', { zone: 10, npc: n.name }) },
        { label: 'Reset Pet Skill Points', desc: `Get back every Pet SP so you can choose again · ${PS.respecCost(P.pet)} coins`, btn: 'Reset', enabled: PS.petSpSpent(P.pet) > 0, fn: () => G.petRespec() },
      ], `You have ${P.coins} coins.`);
      return true;
    }
  }
  if (ROYAL_LINES[n.key]) { say(n.name, ROYAL_LINES[n.key]()); return true; }
  return false;
}
function npcHidden(key) {
  if (key === 'princess') return !(P.side.royal4 && P.side.royal4.f);
  if (key === 'princessCell') return !(P.side.royal4 && !P.side.royal4.f);
  return false;
}
function royalInteract(add) {
  const q = R.sideById('royal1'), st = P.side.royal1, rm = world.city && world.city.rooms && world.city.rooms.princessRoom;
  if (q && st && !st.f && rm) add(rm[0], rm[1], rm[2], 3, 'Search the princess\'s room', 'SEARCH', () => say('Princess Elara\'s room', q.found, () => { st.f = 1; stinger('quest'); toast(`${q.name}: return to ${NPC_NAMES[q.giver]}`, '#ffd75e'); UI.badges(); saveGame(); }));
  const ring = world.city && world.city.petRing;
  if (ring && P.pet && !training && !synTrain) { if (synTrainOn() && !P.pet.synT) add(ring[0], ring[1], ring[2], 5, 'Synergy training', 'TRAIN', startSynTraining); else add(ring[0], ring[1], ring[2], 5, `Train with ${P.pet.name}`, 'TRAIN', startTraining); }
}

// network runs on a timer so the party stays alive even while the tab is in the background
setInterval(() => { if (mode === 'play') net.tick(0.2, netState, onNetEvents); }, 200);
buildNpcs(); ACT.build();
requestAnimationFrame(frame);
window.AOD = { life, SPN, FAIR, arena, AR, arenaStart, arenaExit, arenaSpawn, hurtPlayer, closeModal, questGoal, questWay, saveGame, rit, travelTips, sky: skyFx, renderer, foes, setPhase(ph) { dayOffset += (ph - dayPhase()) * DAY_LEN; }, P, world, mobs, net, quest, others, advance, teleport, summonBoss, summonAvatar, makeMob, hazards, hitMob, useNode, openRift, riftEvent, arenaOf, lairList, partyTick, get rift() { return rift; }, G, announce, R, D, UI, fx, Music, useSkill, trialPassed,
  stats: () => ST, recalc, meters: survivalMeters, useItemId, specialKey, adoptPet, petXp, startTraining, loot, get pet() { return pet; }, syn, synTap, synSkill, synAdd, startSynTraining, get synTrain() { return synTrain; }, mobInfo, dropLoot, get mode() { return mode; }, get modal() { return modal; }, ACT };
// controls (js/controls.js): the Menu's Controls entry and tests use these
G.openControls = openControls;
Object.assign(window.AOD, { MA, gameTime: () => time, faults: () => faults, trait: () => TR }); // the leash test (tools/leashcheck.mjs); Leo's Ground Cracks (tools/leocheck.mjs)
Object.assign(window.AOD, { coachEng, coachUI, coachCtx: () => coachCtx(), coachTick: () => coachTick(), cev: (n, d) => cev(n, d), gmSkipBeginner: (k) => gmSkipBeginner(k), stepIdx, huntOn: () => huntOn(), lootList: loot, arGuide, talkTo: (k) => { const n = npcs.find((q) => q.key === k); if (n) talk(n); return !!n; }, respawnSpot: () => respawnSpot(), stuck: () => stuck, trappedHere: () => trapped(), helpMate: () => helpMate(), creditKill: (e, h) => creditKill(e, h), adoptStep: (n) => adoptStep(n), askCatchUp: (n) => askCatchUp(n), partyFocus: () => partyFocus(), toast, banner, openControls, camera, ctl: CTL, saveControls: () => saveControls(CTL), aim, screenTap, folk, pets, interactables: () => interactables(), openCarriage: (s) => openCarriage(s), rideCarriage: (s) => rideCarriage(s), petAnimal: (a) => petAnimal(a), splashFountain: () => splashFountain() });
Object.assign(window.AOD, { SW, input, keys, interactables: () => interactables(), effects }); // test hooks: the Sunken Sea (tools/divecheck.mjs)
Object.defineProperty(window.AOD, 'camYaw', { get: () => camYaw });
Object.defineProperty(window.AOD, 'cam', { get: () => ({ set: camSet, d: cam.d, want: CAM_DISTS[camSet], wingFly: WING.fly }) }); AOD.setCamDist = setCamDist; AOD.speedTest = speedTest; AOD.setResMode = setResMode; AOD.res = () => resScale; AOD.setFpsCap = setFpsCap; AOD.setFpsShow = setFpsShow; AOD.wingTakeOff = () => wingTakeOff(); // test hooks: camera distance, wing flight
Object.assign(window.AOD, { levelAura, recalc, doAttack, weaponPerks: () => WP, chargeStart, chargeRelease, chargeCancel, chargeTick, chargedStrike, charge }); // test hooks: weapon perks and the charged attack
// game master tools (tests drive these; the server checks the game master session on every call)
Object.assign(window.AOD, { gm: { open: openGM, players: (t) => GMP.open(t), catalogue: () => GMT.open(), teleport: openGMTeleport, mapTeleport: gmMapTeleport, goTo: gmGoTo, resetMine: gmResetMine, account, get mapPick() { return mapPick; }, mapView, get mapBuilding() { return mapRow < MAPN; }, renderMap, openMapAt, get mapMark() { return mapMark; } } });
Object.assign(window.AOD, { eruptions, lavaGuard, effects }); // test hooks: the Lava dimension (eruption rings, lava bounce, potion effects)
Object.assign(window.AOD, { Sfx, sfx }); // test hooks: sound effects (Sfx.loaded(), Sfx.stats(), Sfx.active())
Object.assign(window.AOD, { PERSONA: MD.PERSONA, heroVictory: MD.heroVictory }); // test hooks (tools/posecheck.mjs): hero idles and victory poses
Object.assign(window.AOD, { feel: FEEL, punch }); Object.defineProperty(window.AOD, 'time', { get: () => time }); // test hooks: combat feel (melee contact timing, hit-stop)
Object.assign(window.AOD, { hud: { toast, banner, held: () => HUD.held.length, get on() { return HUD.on; } } }); // test hooks: the combat HUD (tools/hudcheck.mjs)
