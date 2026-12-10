// Adventure of Dimensions — main game.
import * as THREE from 'three';
import { World, B, BLOCKS, ZONES, SEA, WORLD, WH, calcColumn, mapColor, tileCanvas, blockIconUV } from './world.js';
import { HEROES, HERO_ORDER, TIERS, TIER_COST, POTION_COST, ZONE_INFO, buildQuest, VILLAGERS, introSlides, partyIntroSlides, endingSlides } from './data.js';
import { heroModel, npcModel, mobModel, animateHumanoid, nameSprite } from './models.js';
import { makePortraits, Room } from './scenes.js';
import { Net } from './net.js';

const $ = (id) => document.getElementById(id);
const V3 = THREE.Vector3;
const rand = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const r2 = (v) => Math.round(v * 100) / 100;
const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
if (isTouch) document.body.classList.add('touch');
const show = (id, on = true) => $(id).classList.toggle('hidden', !on);

// ------------------------------------------------------------ storage
const mem = {};
const store = {
  get(k) { try { const v = localStorage.getItem(k); return v === null ? (mem[k] ?? null) : v; } catch (e) { return mem[k] ?? null; } },
  set(k, v) { mem[k] = v; try { localStorage.setItem(k, v); } catch (e) { /* storage unavailable */ } },
  del(k) { delete mem[k]; try { localStorage.removeItem(k); } catch (e) { /* ignore */ } },
};
const SAVE_KEY = 'aod_save_v1';

// ------------------------------------------------------------ renderer
const canvas = $('game');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
const PR = Math.min(window.devicePixelRatio || 1, isTouch ? 1.5 : 2);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0.53, 0.78, 0.96);
scene.fog = new THREE.Fog(scene.background.getHex(), 40, 90);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 400);
const amb = new THREE.AmbientLight(0xffffff, 1.5); scene.add(amb);
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(0.5, 1, 0.3); scene.add(sun);
const portraits = makePortraits(renderer, HERO_ORDER);
const world = new World(scene);
world.viewDist = isTouch ? 4 : 6;
scene.fog.far = world.viewDist * 16 - 6; scene.fog.near = scene.fog.far * 0.55;
const room = new Room();
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setPixelRatio(PR); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.updateProjectionMatrix();
  room.camera.aspect = w / h; room.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize); resize();

// ------------------------------------------------------------ audio
let AC = null, musicOn = store.get('aod_music') !== '0';
function audioInit() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } } if (AC && AC.state === 'suspended') AC.resume().catch(() => {}); }
function tone(f, dur = 0.1, type = 'square', vol = 0.06, slide = 0, delay = 0) {
  if (!AC) return;
  const t = AC.currentTime + delay, o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, f + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + 0.02);
}
const sfx = {
  swing: () => tone(300, 0.09, 'triangle', 0.05, -180), shoot: () => tone(720, 0.1, 'square', 0.03, -400),
  hit: () => tone(180, 0.08, 'sawtooth', 0.06, -90), hurt: () => tone(140, 0.2, 'sawtooth', 0.08, -80),
  jump: () => tone(330, 0.1, 'square', 0.03, 200), coin: () => { tone(880, 0.07, 'square', 0.04); tone(1320, 0.12, 'square', 0.04, 0, 0.07); },
  level: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.16, 'square', 0.05, 0, i * 0.1)),
  dig: () => tone(110, 0.06, 'square', 0.04, -30), place: () => tone(220, 0.05, 'square', 0.04),
  boom: () => tone(90, 0.35, 'sawtooth', 0.09, -60), ui: () => tone(600, 0.04, 'square', 0.03),
  boss: () => [196, 185, 174, 146].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.07, 0, i * 0.22)),
  skill: () => { tone(440, 0.25, 'triangle', 0.06, 500); tone(660, 0.25, 'sine', 0.05, 500, 0.05); },
};
const SCALES = [[0, 2, 4, 7, 9], [0, 3, 5, 7, 10], [0, 1, 4, 5, 8], [0, 2, 5, 7, 9], [0, 2, 4, 7, 11], [0, 4, 7, 11, 14], [0, 2, 6, 7, 9], [0, 1, 3, 6, 7], [0, 1, 3, 6, 8]];
let musT = 0;
function music(dt) {
  if (!AC || !musicOn) return;
  musT -= dt; if (musT > 0) return;
  musT = [0.3, 0.3, 0.6, 0.6, 0.9][Math.random() * 5 | 0];
  const sc = SCALES[curZone] || SCALES[0], n = sc[Math.random() * sc.length | 0] + (Math.random() < 0.3 ? 12 : 0);
  tone(196 * Math.pow(2, n / 12), 0.7, 'triangle', 0.025);
  if (Math.random() < 0.25) tone(98 * Math.pow(2, sc[0] / 12), 1.2, 'sine', 0.03);
}

// ------------------------------------------------------------ game state
let mode = 'boot'; // boot | title | cut | select | play
let modal = null;  // null | 'dialog' | 'menu' | 'map'
let time = 0, curZone = 0;
const quest = buildQuest();
const net = new Net();
const P = {
  pos: new V3(320.5, 30, 351.5), vel: new V3(), yaw: Math.PI, pitch: -0.2, onGround: false, hw: 0.3, h: 1.8,
  hero: 'austin', name: 'Hero', model: null, hp: 40, maxHp: 40, level: 1, xp: 0, coins: 0, potions: 1, wTier: 0, aTier: 0,
  blocks: {}, slot: 0, respawn: 0, ways: [0], chests: {}, step: 0, kc: 0, ended: false,
  atkT: 0, atkCd: 0, atkCount: 0, abilCd: 0, hurtT: 0, down: false, downT: 0, revive: 0, jumps: 0, guardT: 0, safeT: 0,
  inFluid: false, moving: false, walkT: 0, lavaT: 0, kills: 0, playTime: 0, fp: false,
};
const hero = () => HEROES[P.hero];
const xpNeed = (l) => 30 + 25 * l;
function recalc() {
  const h = hero();
  P.maxHp = Math.round((40 + 12 * (P.level - 1) + P.aTier * 15) * h.hp);
  P.atk = (6 + 2 * (P.level - 1) + P.wTier * 5) * h.atk;
  P.def = P.aTier * 1.5 + (h.def || 0);
  if (P.hp > P.maxHp) P.hp = P.maxHp;
}
function shardCount() { let n = 0; for (let i = 0; i < P.step && i < quest.length; i++) if (quest[i].type === 'boss' && quest[i].zone < 8) n++; return n; }

function saveGame() {
  if (mode !== 'play') return;
  const s = {
    hero: P.hero, name: P.name, x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z), yaw: r2(P.yaw), hp: Math.max(1, P.hp | 0), level: P.level, xp: P.xp,
    coins: P.coins, potions: P.potions, wTier: P.wTier, aTier: P.aTier, blocks: P.blocks, slot: P.slot, respawn: P.respawn, ways: P.ways,
    chests: P.chests, step: P.step, kc: P.kc, ended: P.ended, kills: P.kills, playTime: Math.round(P.playTime), edits: world.exportEdits(), t: Date.now(),
  };
  store.set(SAVE_KEY, JSON.stringify(s));
}
function loadSave() { try { const s = JSON.parse(store.get(SAVE_KEY)); return s && HEROES[s.hero] ? s : null; } catch (e) { return null; } }
function applySave(s) {
  Object.assign(P, { hero: s.hero, hp: s.hp, level: s.level, xp: s.xp, coins: s.coins, potions: s.potions, wTier: s.wTier, aTier: s.aTier,
    blocks: s.blocks || {}, slot: s.slot || 0, respawn: s.respawn || 0, ways: s.ways || [0], chests: s.chests || {}, step: s.step || 0, kc: s.kc || 0,
    ended: !!s.ended, kills: s.kills || 0, playTime: s.playTime || 0, yaw: s.yaw || 0 });
  P.pos.set(s.x, s.y, s.z);
  world.importEdits(s.edits);
}
setInterval(saveGame, 5000);
document.addEventListener('visibilitychange', () => { if (document.hidden) saveGame(); });
window.addEventListener('pagehide', () => { saveGame(); net.stop(); });

// ------------------------------------------------------------ small UI helpers
function toast(msg, color) {
  const d = document.createElement('div'); d.className = 'toast'; d.textContent = msg; if (color) d.style.color = color;
  $('toasts').appendChild(d); setTimeout(() => d.remove(), 3300);
  while ($('toasts').children.length > 4) $('toasts').firstChild.remove();
}
let bannerT = 0;
function banner(big, small) { $('banner').innerHTML = ''; $('banner').append(big); if (small) { const s = document.createElement('small'); s.textContent = small; $('banner').append(s); } $('banner').style.opacity = 1; bannerT = 3; }
const floats = [];
function floatText(pos, text, color = '#fff') {
  if (floats.length > 30) { floats[0].el.remove(); floats.shift(); }
  const el = document.createElement('div'); el.className = 'ftext'; el.textContent = text; el.style.color = color;
  $('floats').appendChild(el); floats.push({ el, pos: pos.clone(), life: 0.9 });
}
const _pv = new V3();
function updateFloats(dt) {
  for (let i = floats.length - 1; i >= 0; i--) {
    const f = floats[i]; f.life -= dt; f.pos.y += dt * 1.4;
    if (f.life <= 0) { f.el.remove(); floats.splice(i, 1); continue; }
    _pv.copy(f.pos).project(camera);
    if (_pv.z > 1) { f.el.style.display = 'none'; continue; }
    f.el.style.display = ''; f.el.style.left = ((_pv.x + 1) * 50) + '%'; f.el.style.top = ((1 - _pv.y) * 50) + '%'; f.el.style.opacity = Math.min(1, f.life * 3);
  }
}

// ------------------------------------------------------------ particles & effects
const pGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const pMats = new Map();
const pMat = (c) => { let m = pMats.get(c); if (!m) { m = new THREE.MeshBasicMaterial({ color: c }); pMats.set(c, m); } return m; };
const parts = [];
function burst(pos, color, n = 8, speed = 4) {
  for (let i = 0; i < n && parts.length < 160; i++) {
    const m = new THREE.Mesh(pGeo, pMat(color)); m.position.copy(pos); scene.add(m);
    parts.push({ m, v: new V3(rand(-1, 1) * speed, rand(0.3, 1.2) * speed, rand(-1, 1) * speed), life: rand(0.4, 0.8) });
  }
}
const rings = [];
function ring(x, y, z, r, color) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.82, 1, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.15, z); scene.add(m); rings.push({ m, r, t: 0 });
}
const beams = [];
function beam(a, b, color) {
  const len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, len), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
  m.position.copy(a).add(b).multiplyScalar(0.5); m.lookAt(b); scene.add(m); beams.push({ m, t: 0.35 });
}
function updateFx(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt; p.v.y -= 14 * dt; p.m.position.addScaledVector(p.v, dt);
    if (p.life <= 0) { scene.remove(p.m); parts.splice(i, 1); }
  }
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i]; r.t += dt * 2.6; const s = Math.max(0.01, r.r * Math.min(1, r.t)); r.m.scale.set(s, s, s); r.m.material.opacity = 1 - r.t * 0.8;
    if (r.t >= 1.2) { scene.remove(r.m); r.m.geometry.dispose(); rings.splice(i, 1); }
  }
  for (let i = beams.length - 1; i >= 0; i--) {
    const b = beams[i]; b.t -= dt; b.m.material.opacity = b.t * 2.5; b.m.scale.x = b.m.scale.y = 0.4 + b.t * 2;
    if (b.t <= 0) { scene.remove(b.m); b.m.geometry.dispose(); beams.splice(i, 1); }
  }
}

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
const input = { mx: 0, my: 0, act: false, actEdge: false, jump: false, jumpEdge: false, sprint: false };
let locked = false, mouseDown = false;
document.addEventListener('pointerlockchange', () => { locked = document.pointerLockElement === canvas; });
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return; }
  keys.add(e.code);
  if (mode === 'cut') { if (e.code === 'Space' || e.code === 'Enter') cutNext(); return; }
  if (mode !== 'play') return;
  if (modal === 'dialog') { if (['Space', 'Enter', 'KeyE'].includes(e.code)) dialogNext(); e.preventDefault(); return; }
  if (modal) { if (e.code === 'Escape' || e.code === 'KeyM' || e.code === 'KeyP') closeModal(); return; }
  switch (e.code) {
    case 'Space': input.jumpEdge = true; e.preventDefault(); break;
    case 'KeyE': doInteract(); break;
    case 'KeyQ': usePotion(); break;
    case 'KeyR': useAbility(); break;
    case 'KeyM': openMap(); break;
    case 'KeyV': P.fp = !P.fp; break;
    case 'Escape': case 'KeyP': openPause(); break;
    default: if (e.code.startsWith('Digit')) { const n = +e.code.slice(5) - 1; if (n >= 0 && n < slots().length) { P.slot = n; drawHotbar(); } }
  }
});
window.addEventListener('keyup', (e) => keys.delete(e.code));
window.addEventListener('blur', () => { keys.clear(); input.act = false; });
canvas.addEventListener('mousedown', (e) => {
  if (isTouch || mode !== 'play' || modal) return;
  audioInit();
  if (!locked) { try { const pr = canvas.requestPointerLock(); if (pr && pr.catch) pr.catch(() => {}); } catch (err) { /* not allowed here */ } }
  mouseDown = true;
  if (e.button === 0) { input.act = true; input.actEdge = true; }
  if (e.button === 2) placeBlockQuick();
});
window.addEventListener('mouseup', (e) => { mouseDown = false; if (e.button === 0) input.act = false; });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());
window.addEventListener('mousemove', (e) => {
  if (isTouch || mode !== 'play' || modal) return;
  if (locked || mouseDown) { P.yaw -= e.movementX * 0.0026; P.pitch = clamp(P.pitch - e.movementY * 0.0026, -1.45, 1.45); }
});
window.addEventListener('wheel', (e) => { if (mode !== 'play' || modal) return; const n = slots().length; P.slot = (P.slot + (e.deltaY > 0 ? 1 : n - 1)) % n; drawHotbar(); }, { passive: true });

// touch: joystick, look-drag, buttons
const joy = { id: null, x: 0, y: 0 };
let lookId = null, lookX = 0, lookY = 0;
function joyMove(t) {
  const r = $('joy').getBoundingClientRect();
  let dx = (t.clientX - (r.left + r.width / 2)) / (r.width / 2), dy = (t.clientY - (r.top + r.height / 2)) / (r.height / 2);
  const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
  joy.x = dx; joy.y = dy;
  $('joyKnob').style.transform = `translate(${dx * 35}px, ${dy * 35}px)`;
}
$('joy').addEventListener('touchstart', (e) => { e.preventDefault(); audioInit(); const t = e.changedTouches[0]; joy.id = t.identifier; joyMove(t); }, { passive: false });
canvas.addEventListener('touchstart', (e) => {
  e.preventDefault(); audioInit();
  if (mode !== 'play' || modal) return;
  for (const t of e.changedTouches) if (lookId === null) { lookId = t.identifier; lookX = t.clientX; lookY = t.clientY; }
}, { passive: false });
window.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) joyMove(t);
    else if (t.identifier === lookId) {
      P.yaw -= (t.clientX - lookX) * 0.0058; P.pitch = clamp(P.pitch - (t.clientY - lookY) * 0.0046, -1.45, 1.45);
      lookX = t.clientX; lookY = t.clientY;
    }
  }
}, { passive: false });
const touchEnd = (e) => {
  for (const t of e.changedTouches) {
    if (t.identifier === joy.id) { joy.id = null; joy.x = joy.y = 0; $('joyKnob').style.transform = ''; }
    if (t.identifier === lookId) lookId = null;
  }
};
window.addEventListener('touchend', touchEnd); window.addEventListener('touchcancel', touchEnd);
function holdBtn(id, down, up) {
  const el = $(id);
  el.addEventListener('pointerdown', (e) => { e.preventDefault(); audioInit(); el.classList.add('on'); down(); });
  const off = () => { el.classList.remove('on'); if (up) up(); };
  el.addEventListener('pointerup', off); el.addEventListener('pointercancel', off); el.addEventListener('pointerleave', off);
}
holdBtn('tAct', () => { input.act = true; input.actEdge = true; }, () => { input.act = false; });
holdBtn('tJump', () => { input.jump = true; input.jumpEdge = true; }, () => { input.jump = false; });
holdBtn('tAbil', () => useAbility());
holdBtn('tPot', () => usePotion());
holdBtn('tUse', () => doInteract());
$('prompt').addEventListener('click', () => doInteract());
$('bMap').addEventListener('click', () => openMap());
$('mini').addEventListener('click', () => openMap());
$('bPause').addEventListener('click', () => openPause());
$('bMapClose').addEventListener('click', () => closeModal());
$('menuClose').addEventListener('click', () => closeModal());
$('dialog').addEventListener('click', () => dialogNext());

// ------------------------------------------------------------ hotbar / inventory
function slots() {
  const s = [{ kind: 'weapon' }, { kind: 'dig' }];
  for (const id in P.blocks) if (P.blocks[id] > 0 && s.length < 8) s.push({ kind: 'block', id: +id });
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
    else if (sl.kind === 'dig') { d.textContent = '⛏'; d.title = 'Dig blocks'; }
    else {
      const c = document.createElement('canvas'); c.width = c.height = 16;
      const [u, v] = blockIconUV(sl.id); c.getContext('2d').drawImage(tileCanvas(), u, v, 16, 16, 0, 0, 16, 16);
      const em = document.createElement('em'); em.textContent = P.blocks[sl.id]; d.append(c, em); d.title = BLOCKS[sl.id].name;
    }
    if (!isTouch) { const u = document.createElement('u'); u.textContent = i + 1; d.append(u); }
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); P.slot = i; drawHotbar(); sfx.ui(); });
    hb.appendChild(d);
  });
  const kind = s[P.slot].kind;
  $('tAct').textContent = kind === 'weapon' ? 'ATTACK' : kind === 'dig' ? 'DIG' : 'PLACE';
}

// ------------------------------------------------------------ camera & aiming
const camT = new V3(), fwd = new V3(), _a = new V3(), _b = new V3();
function updateCamera() {
  const cp = Math.cos(P.pitch);
  fwd.set(-Math.sin(P.yaw) * cp, Math.sin(P.pitch), -Math.cos(P.yaw) * cp);
  const rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  if (P.fp) { camT.set(P.pos.x, P.pos.y + 1.62, P.pos.z); camera.position.copy(camT); }
  else {
    camT.set(P.pos.x, P.pos.y + 1.75, P.pos.z);
    // shoulder offset, shrunk if blocked
    let off = 0.55;
    if (world.solid(Math.floor(camT.x + rx * 0.8), Math.floor(camT.y), Math.floor(camT.z + rz * 0.8))) off = 0;
    camT.x += rx * off; camT.z += rz * off;
    let dist = 4.6;
    for (let d = 0.3; d <= 4.6; d += 0.2) {
      if (world.solid(Math.floor(camT.x - fwd.x * d), Math.floor(camT.y - fwd.y * d), Math.floor(camT.z - fwd.z * d))) { dist = Math.max(0.2, d - 0.3); break; }
    }
    camera.position.set(camT.x - fwd.x * dist, camT.y - fwd.y * dist, camT.z - fwd.z * dist);
  }
  camera.lookAt(camT.x + fwd.x * 10, camT.y + fwd.y * 10, camT.z + fwd.z * 10);
}
// Direction from the hero's hand to whatever the crosshair points at (with a little aim assist).
function aimDir(out) {
  const muzzle = _a.set(P.pos.x, P.pos.y + 1.35, P.pos.z);
  let best = null, bd = isTouch ? 0.9 : 0.975;
  for (const m of mobs) {
    _b.set(m.pos.x - camT.x, m.pos.y + m.h * 0.5 - camT.y, m.pos.z - camT.z);
    const l = _b.length(); if (l > 34 || l < 0.5) continue;
    const dot = _b.dot(fwd) / l; if (dot > bd) { bd = dot; best = m; }
  }
  if (best) out.set(best.pos.x, best.pos.y + best.h * 0.5, best.pos.z);
  else {
    const hit = world.raycast(camT.x, camT.y, camT.z, fwd.x, fwd.y, fwd.z, 40);
    const d = hit ? Math.max(3, hit.dist) : 40;
    out.set(camT.x + fwd.x * d, camT.y + fwd.y * d, camT.z + fwd.z * d);
  }
  return out.sub(muzzle).normalize();
}

// ------------------------------------------------------------ player
function setHero(k) {
  P.hero = k;
  if (P.model) scene.remove(P.model);
  P.model = heroModel(k); scene.add(P.model);
  recalc();
}
function gainXp(n) {
  P.xp += Math.round(n);
  let up = false;
  while (P.xp >= xpNeed(P.level)) { P.xp -= xpNeed(P.level); P.level++; up = true; }
  if (up) { recalc(); P.hp = P.maxHp; sfx.level(); toast(`Level up! You are now level ${P.level}`, '#ffd75e'); burst(_a.set(P.pos.x, P.pos.y + 1, P.pos.z), 0xffd75e, 16, 5); }
}
function heal(n) { if (P.down) return; P.hp = Math.min(P.maxHp, P.hp + n); floatText(_a.set(P.pos.x, P.pos.y + 2, P.pos.z), '+' + Math.round(n), '#7dff8a'); }
function usePotion() {
  if (mode !== 'play' || modal || P.down) return;
  if (P.potions <= 0) { toast('No potions left — buy more at the inn'); return; }
  if (P.hp >= P.maxHp) return;
  P.potions--; heal(P.maxHp * 0.5); sfx.coin();
}
function hurtPlayer(d, src) {
  if (mode !== 'play' || P.down || P.safeT > 0 || modal === 'dialog' || modal === 'menu') return;
  if (P.guardT > 0) d *= 0.25;
  d = Math.max(1, Math.round(d - P.def));
  P.hp -= d; P.hurtT = 0.35; sfx.hurt();
  $('hurt').style.opacity = 1; setTimeout(() => { $('hurt').style.opacity = 0; }, 180);
  floatText(_a.set(P.pos.x, P.pos.y + 2.1, P.pos.z), '-' + d, '#ff7a6a');
  if (src) { const dx = P.pos.x - src.x, dz = P.pos.z - src.z, l = Math.hypot(dx, dz) || 1; P.vel.x += dx / l * 5; P.vel.z += dz / l * 5; P.vel.y = Math.max(P.vel.y, 3); }
  if (P.hp <= 0) {
    P.hp = 0; P.down = true; P.revive = 0; closeModal();
    const friends = [...others.values()].some((o) => !o.down);
    P.downT = friends ? 30 : 0;
    $('downText').textContent = friends ? 'You are down! A teammate can revive you by standing next to you.' : 'You were defeated!';
    show('downed');
  }
}
function respawn() {
  P.down = false; show('downed', false);
  P.hp = P.maxHp; P.coins = Math.floor(P.coins * 0.9);
  const w = world.waystones.find((x) => x.zone === P.respawn) || world.waystones[0];
  teleport(w.x + 1.5, w.y, w.z + 0.5);
  P.safeT = 3; toast('You wake beside the waystone');
}
$('bRespawn').addEventListener('click', respawn);
function teleport(x, y, z) {
  P.pos.set(x, y, z); P.vel.set(0, 0, 0);
  world.update(x, z, 30);
  let g = world.groundBelow(x, Math.min(WH - 2, y + 3), z);
  while (boxHits(x, g, z, P.hw, P.h) && g < WH - 3) g++;
  P.pos.y = g;
}

const wish = new V3();
function updatePlayer(dt) {
  const h = hero();
  P.atkCd -= dt; P.abilCd -= dt; P.atkT = Math.max(0, P.atkT - dt * 3.4); P.hurtT -= dt; P.guardT -= dt; P.safeT -= dt;
  if (P.down) {
    P.vel.x = P.vel.z = 0; P.vel.y -= 26 * dt; moveBody(P, dt);
    if (P.downT > 0) {
      let near = false;
      for (const o of others.values()) if (!o.down && o.pos.distanceTo(P.pos) < 2.8) near = true;
      P.revive = near ? P.revive + dt : 0;
      P.downT -= dt;
      $('downText').textContent = near ? `Being revived… ${Math.max(0, 3 - P.revive).toFixed(1)}s` : `You are down! A teammate can revive you by standing next to you. (${Math.ceil(P.downT)}s)`;
      if (P.revive >= 3) { P.down = false; show('downed', false); P.hp = Math.round(P.maxHp * 0.4); P.safeT = 2; toast('Revived! Thank your teammate.', '#7dff8a'); sfx.level(); }
      else if (P.downT <= 0) respawn();
    }
    return;
  }
  let mx = 0, my = 0;
  if (!modal) {
    if (keys.has('KeyW') || keys.has('ArrowUp')) my += 1; if (keys.has('KeyS') || keys.has('ArrowDown')) my -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) mx += 1; if (keys.has('KeyA') || keys.has('ArrowLeft')) mx -= 1;
    mx += joy.x; my -= joy.y;
  }
  const ml = Math.hypot(mx, my); if (ml > 1) { mx /= ml; my /= ml; }
  const sprint = keys.has('ShiftLeft') || keys.has('ShiftRight') || Math.hypot(joy.x, joy.y) > 0.92;
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), rx = Math.cos(P.yaw), rz = -Math.sin(P.yaw);
  wish.set(fx * my + rx * mx, 0, fz * my + rz * mx);
  const fl = fluidAt(P.pos.x, P.pos.y + 0.5, P.pos.z);
  P.inFluid = !!fl;
  let speed = 6.2 * h.speed * (sprint ? 1.35 : 1);
  if (fl) speed *= h.swim ? 1.1 : 0.62;
  const acc = Math.min(1, dt * (P.onGround || fl ? 14 : 6));
  P.vel.x += (wish.x * speed - P.vel.x) * acc; P.vel.z += (wish.z * speed - P.vel.z) * acc;
  const jumpHeld = !modal && (keys.has('Space') || input.jump), jumpEdge = !modal && input.jumpEdge;
  if (fl) {
    P.vel.y = Math.max(-3, P.vel.y - 8 * dt);
    if (jumpHeld) P.vel.y = 4.4;
    P.jumps = 0;
  } else {
    P.vel.y = Math.max(-30, P.vel.y - 26 * dt);
    if (jumpEdge && P.onGround) { P.vel.y = 8.8; sfx.jump(); }
    else if (jumpEdge && h.wings && P.jumps < 1) { P.vel.y = 8.6; P.jumps++; sfx.jump(); burst(_a.set(P.pos.x, P.pos.y + 1, P.pos.z), 0xffffff, 6, 2); }
    if (h.wings && jumpHeld && P.vel.y < -2.4) P.vel.y = -2.4;
  }
  if (boxHits(P.pos.x, P.pos.y, P.pos.z, P.hw, P.h)) P.pos.y += 0.25; // un-stick
  const hit = moveBody(P, dt);
  if (P.onGround) P.jumps = 0;
  if (hit && P.onGround && ml > 0.2 && !boxHits(P.pos.x + wish.x * 0.6, P.pos.y + 1.05, P.pos.z + wish.z * 0.6, P.hw, P.h)) P.vel.y = 8.8;
  P.pos.x = clamp(P.pos.x, 2, WORLD - 2); P.pos.z = clamp(P.pos.z, 2, WORLD - 2);
  if (P.pos.y < -8) respawn();
  if (fl === B.LAVA) { P.lavaT -= dt; if (P.lavaT <= 0) { P.lavaT = 0.5; hurtPlayer(6 + P.maxHp * 0.06); } }
  P.moving = ml > 0.15; if (P.moving) P.walkT += dt * (sprint ? 1.3 : 1);
  P.playTime += dt;

  // actions
  if (!modal) {
    const s = slots()[P.slot] || { kind: 'weapon' };
    if (s.kind === 'weapon') { if (input.act && P.atkCd <= 0) doAttack(); mineReset(); }
    else if (s.kind === 'dig') { if (input.act) mine(dt); else mineReset(); }
    else { mineReset(); if (input.actEdge || (input.act && P.atkCd <= 0)) { placeBlock(s.id); P.atkCd = 0.22; } }
  } else mineReset();
}

// ------------------------------------------------------------ digging & building
const outline = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1.01, 1.01, 1.01)), new THREE.LineBasicMaterial({ color: 0x000000 }));
outline.visible = false; scene.add(outline);
let mineKey = '', mineProg = 0;
function targetBlock() { return world.raycast(camT.x, camT.y, camT.z, fwd.x, fwd.y, fwd.z, 5.4); }
function mineReset() { if (mineProg) { mineProg = 0; show('mineBar', false); } mineKey = ''; }
function mine(dt) {
  const t = targetBlock();
  if (!t || BLOCKS[t.id].unbreakable) { mineReset(); return; }
  const k = t.x + ',' + t.y + ',' + t.z;
  if (k !== mineKey) { mineKey = k; mineProg = 0; }
  mineProg += dt * (hero().mine || 1) / 0.55;
  P.atkT = Math.max(P.atkT, 0.5 + 0.5 * Math.sin(time * 16));
  show('mineBar'); $('mineBar').firstElementChild.style.width = Math.min(100, mineProg * 100) + '%';
  if (Math.random() < dt * 8) sfx.dig();
  if (mineProg >= 1) {
    world.set(t.x, t.y, t.z, B.AIR); net.send({ t: 'blk', x: t.x, y: t.y, z: t.z, id: 0 });
    const give = t.id === B.GRASS || t.id === B.SNOWGRASS || t.id === B.PATH ? B.DIRT : t.id;
    P.blocks[give] = (P.blocks[give] || 0) + 1;
    burst(_a.set(t.x + 0.5, t.y + 0.5, t.z + 0.5), 0x8a7a6a, 8, 3); sfx.place(); mineReset(); drawHotbar();
  }
}
function placeBlock(id) {
  if (!(P.blocks[id] > 0)) return;
  const t = targetBlock(); if (!t) return;
  const x = t.x + t.nx, y = t.y + t.ny, z = t.z + t.nz;
  if (y < 1 || y >= WH - 1 || world.solid(x, y, z)) return;
  if (x + 1 > P.pos.x - P.hw && x < P.pos.x + P.hw && z + 1 > P.pos.z - P.hw && z < P.pos.z + P.hw && y + 1 > P.pos.y && y < P.pos.y + P.h) return;
  world.set(x, y, z, id); net.send({ t: 'blk', x, y, z, id });
  P.blocks[id]--; if (P.blocks[id] <= 0) delete P.blocks[id];
  sfx.place(); P.atkT = 1; drawHotbar();
}
function placeBlockQuick() { const s = slots().find((x) => x.kind === 'block'); const cur = slots()[P.slot]; placeBlock(cur && cur.kind === 'block' ? cur.id : s ? s.id : -1); }

// ------------------------------------------------------------ projectiles
const projs = [];
const projGeo = new THREE.BoxGeometry(0.22, 0.22, 0.5), bombGeo = new THREE.BoxGeometry(0.34, 0.34, 0.34);
function spawnProj(o) {
  // o: x,y,z,vx,vy,vz,c,g,dmg,mine,enemy,pierce,rad
  const m = new THREE.Mesh(o.rad ? bombGeo : projGeo, pMat(o.c));
  m.position.set(o.x, o.y, o.z); scene.add(m);
  projs.push({ m, v: new V3(o.vx, o.vy, o.vz), g: o.g || 0, dmg: o.dmg || 0, mine: !!o.mine, enemy: !!o.enemy, pierce: !!o.pierce, rad: o.rad || 0, life: o.life || 2.2, c: o.c, hitSet: null });
}
function fire(dir, o) {
  const p = { x: P.pos.x + dir.x * 0.5, y: P.pos.y + 1.35, z: P.pos.z + dir.z * 0.5, vx: dir.x * o.speed, vy: dir.y * o.speed + (o.up || 0), vz: dir.z * o.speed, c: o.c, g: o.g || 0, rad: o.rad || 0, pierce: o.pierce };
  spawnProj({ ...p, dmg: o.dmg, mine: true });
  net.send({ t: 'proj', p: [r2(p.x), r2(p.y), r2(p.z), r2(p.vx), r2(p.vy), r2(p.vz)], c: p.c, g: p.g, r: p.rad });
}
function explode(pos, rad, dmg, mineOwned, color) {
  burst(pos, color, 16, 6); ring(pos.x, pos.y - 0.3, pos.z, rad, color); sfx.boom();
  if (mineOwned) for (const m of mobs.slice()) { const d = Math.hypot(m.pos.x - pos.x, m.pos.z - pos.z); if (d < rad + m.r && Math.abs(m.pos.y - pos.y) < 4) hitMob(m, dmg, (m.pos.x - pos.x) / (d || 1), (m.pos.z - pos.z) / (d || 1)); }
}
function updateProjs(dt) {
  for (let i = projs.length - 1; i >= 0; i--) {
    const p = projs[i]; p.life -= dt; let dead = p.life <= 0;
    const steps = 3;
    for (let s = 0; s < steps && !dead; s++) {
      p.v.y -= p.g * dt / steps; p.m.position.addScaledVector(p.v, dt / steps);
      const q = p.m.position;
      if (world.solid(Math.floor(q.x), Math.floor(q.y), Math.floor(q.z))) { dead = true; if (p.rad) explode(q, p.rad, p.dmg, p.mine, p.c); else burst(q, p.c, 4, 2); break; }
      if (p.mine || (!p.enemy && p.rad)) {
        for (const m of mobs) {
          if (p.hitSet && p.hitSet.has(m)) continue;
          if (Math.hypot(m.pos.x - q.x, m.pos.z - q.z) < m.r + 0.45 && q.y > m.pos.y - 0.4 && q.y < m.pos.y + m.h + 0.4) {
            if (p.rad) { explode(q, p.rad, p.dmg, p.mine, p.c); dead = true; }
            else if (p.mine) { hitMob(m, p.dmg, p.v.x / 30, p.v.z / 30); if (p.pierce) (p.hitSet || (p.hitSet = new Set())).add(m); else dead = true; }
            else dead = true;
            break;
          }
        }
      }
      if (p.enemy && !P.down && Math.hypot(P.pos.x - q.x, P.pos.z - q.z) < 0.6 && q.y > P.pos.y - 0.2 && q.y < P.pos.y + 2) { hurtPlayer(p.dmg, q); dead = true; }
    }
    if (!dead) p.m.lookAt(p.m.position.x + p.v.x, p.m.position.y + p.v.y, p.m.position.z + p.v.z);
    else { scene.remove(p.m); projs.splice(i, 1); }
  }
}

// ------------------------------------------------------------ hero attacks & abilities
const _d = new V3();
const roll = (d) => { const crit = Math.random() < 0.12; return { d: Math.round(d * rand(0.9, 1.1) * (crit ? 1.7 : 1)), crit }; };
function meleeHit(range, dmg, minDot) {
  const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let n = 0;
  for (const m of mobs.slice()) {
    const dx = m.pos.x - P.pos.x, dz = m.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d - m.r > range || Math.abs(m.pos.y + m.h / 2 - P.pos.y - 0.9) > 2.6 + m.h / 2) continue;
    if (d > 1.3 + m.r && (dx * fx + dz * fz) / d < minDot) continue;
    hitMob(m, dmg, dx / (d || 1), dz / (d || 1)); n++;
  }
  return n;
}
function doAttack() {
  const h = hero();
  P.atkCd = h.cd; P.atkT = 1; P.atkCount++;
  switch (h.style) {
    case 'melee': sfx.swing(); meleeHit(h.range, P.atk, 0.2); break;
    case 'bolt': sfx.shoot(); fire(aimDir(_d), { speed: 30, c: 0x9fe8ff, dmg: P.atk }); break;
    case 'arrow': sfx.shoot(); fire(aimDir(_d), { speed: 46, c: 0xf0e0a8, g: 3, dmg: P.atk }); break;
    case 'pierce': sfx.shoot(); fire(aimDir(_d), { speed: 26, c: 0xe07cff, dmg: P.atk, pierce: true }); break;
    case 'bomb': sfx.swing(); fire(aimDir(_d), { speed: 17, up: 4.5, c: 0xff8a2c, g: 18, dmg: P.atk * 1.2, rad: 3.2 }); break;
  }
}
function useAbility() {
  if (mode !== 'play' || modal || P.down) return;
  if (P.abilCd > 0) return;
  const h = hero(); P.abilCd = h.ability.cd; P.atkT = 1; P.atkCount++; sfx.skill();
  toast(h.ability.name + '!', '#9fe0ff');
  const here = _a.set(P.pos.x, P.pos.y + 0.2, P.pos.z).clone();
  switch (P.hero) {
    case 'austin': explode(here, 5.5, P.atk * 2.2, true, 0xc8a86a); net.send({ t: 'ring', x: r2(here.x), y: r2(here.y), z: r2(here.z), r: 5.5, c: 0xc8a86a }); break;
    case 'ignis': explode(here, 7, P.atk * 2.6, true, 0xff7a2c); net.send({ t: 'ring', x: r2(here.x), y: r2(here.y), z: r2(here.z), r: 7, c: 0xff7a2c }); break;
    case 'kael': P.guardT = 5; ring(here.x, here.y, here.z, 8, 0x6a9aff); net.send({ t: 'guard', x: r2(here.x), y: r2(here.y), z: r2(here.z) }); break;
    case 'nerissa': heal(P.maxHp * 0.4); ring(here.x, here.y, here.z, 10, 0x7dffc8); net.send({ t: 'heal', x: r2(here.x), y: r2(here.y), z: r2(here.z) }); break;
    case 'rokh': { const d = aimDir(_d).clone(); for (let i = -4; i <= 4; i++) { const a = i * 0.09, c = Math.cos(a), s = Math.sin(a); fire(new V3(d.x * c - d.z * s, d.y, d.x * s + d.z * c), { speed: 46, c: 0xf0e0a8, g: 3, dmg: P.atk * 1.1 }); } break; }
    case 'abigail': for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2; fire(new V3(Math.sin(a), 0.03, Math.cos(a)), { speed: 24, c: 0xfff2a0, dmg: P.atk * 1.4 }); } break;
    case 'zia': {
      const d = aimDir(_d).clone(), o = new V3(P.pos.x, P.pos.y + 1.35, P.pos.z), end = o.clone().addScaledVector(d, 32);
      beam(o, end, 0xe07cff); net.send({ t: 'beam', a: [r2(o.x), r2(o.y), r2(o.z)], b: [r2(end.x), r2(end.y), r2(end.z)], c: 0xe07cff });
      for (const m of mobs.slice()) {
        _b.set(m.pos.x - o.x, m.pos.y + m.h / 2 - o.y, m.pos.z - o.z); const t = _b.dot(d);
        if (t < 0 || t > 32) continue;
        if (_b.addScaledVector(d, -t).length() < m.r + 0.9 + m.h * 0.25) hitMob(m, P.atk * 3.2, d.x, d.z);
      }
      break;
    }
    default: { // yuki blink dash
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), sx = P.pos.x, sz = P.pos.z;
      for (let i = 0; i < 18; i++) { const nx = P.pos.x + fx * 0.5, nz = P.pos.z + fz * 0.5; if (boxHits(nx, P.pos.y + 0.1, nz, P.hw, P.h)) { if (boxHits(nx, P.pos.y + 1.1, nz, P.hw, P.h)) break; P.pos.y += 1; } P.pos.x = nx; P.pos.z = nz; }
      const len = Math.hypot(P.pos.x - sx, P.pos.z - sz) || 1;
      for (const m of mobs.slice()) {
        const t = clamp(((m.pos.x - sx) * fx + (m.pos.z - sz) * fz), 0, len);
        if (Math.hypot(m.pos.x - sx - fx * t, m.pos.z - sz - fz * t) < m.r + 1.8 && Math.abs(m.pos.y - P.pos.y) < 4) hitMob(m, P.atk * 3.4, fx, fz);
      }
      beam(new V3(sx, P.pos.y + 1, sz), new V3(P.pos.x, P.pos.y + 1, P.pos.z), 0x9fe8ff); P.safeT = Math.max(P.safeT, 0.6); P.vel.y = 2;
    }
  }
}

// ------------------------------------------------------------ monsters
const mobs = [];
const mobById = new Map();
let mobSeq = 0, spawnT = 2;
const SAFE = () => [[320, 340, 44], ...ZONES.slice(1).map((z) => [z.camp[0], z.camp[1], 13])];
let safeList = null;
function inSafe(x, z, pad = 0) { safeList = safeList || SAFE(); for (const s of safeList) if (Math.hypot(x - s[0], z - s[1]) < s[2] + pad) return true; return false; }
function makeMob(zone, ti, x, y, z, mine, id, owner) {
  const zi = ZONE_INFO[zone], boss = ti === 2, def = boss ? zi.boss : zi.mobs[ti];
  const model = mobModel(def); scene.add(model);
  const k = zone;
  const m = {
    id, mine, owner, zone, ti, def, boss, name: def.name, model, pos: new V3(x, y, z), vel: new V3(), tgt: new V3(x, y, z), yaw: 0, tyaw: 0,
    r: model.userData.r, h: model.userData.h, hw: Math.min(0.6, model.userData.r), flyer: def.model === 'flyer', blob: def.model === 'blob',
    maxHp: boss ? (k === 8 ? 2600 : 150 + 125 * k) : Math.round((14 + 16 * k) * (ti ? 1.3 : 1)),
    dmg: boss ? 8 + 4.2 * k : (3 + 3 * k) * (ti ? 1.15 : 1), xp: boss ? 80 + 60 * k : Math.round((10 + 8 * k) * (ti ? 1.3 : 1)), coins: boss ? 40 + 30 * k : 3 + 2 * k,
    spd: boss ? 3.9 : def.model === 'quad' ? 4.1 : 3.2 + k * 0.1, t: rand(10), atkCd: 1, wind: 0, wanderT: 0, wdx: 0, wdz: 0, moveCd: 3.5, move: null, moveT: 0,
    flash: 0, anim: 0, onGround: false, aggro: boss, shootCd: rand(1, 3), bar: null, barHp: -1, air: false, hitDone: false,
  };
  m.hp = m.maxHp;
  mobs.push(m); mobById.set(id, m);
  return m;
}
function removeMob(m) { scene.remove(m.model); if (m.bar) { m.bar.material.map.dispose(); m.bar.material.dispose(); } const i = mobs.indexOf(m); if (i >= 0) mobs.splice(i, 1); mobById.delete(m.id); }
function clearMobs() { for (const m of mobs.slice()) removeMob(m); }
function drawBar(m) {
  if (m.boss) return;
  if (!m.bar) {
    const c = document.createElement('canvas'); c.width = 48; c.height = 6;
    m.bar = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), depthTest: false }));
    const s = m.model.userData.s; m.bar.scale.set(1.1 / s, 0.14 / s, 1); m.bar.position.y = (m.h + 0.35) / s; m.bar.renderOrder = 4; m.model.add(m.bar);
  }
  const c = m.bar.material.map.image, g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, 48, 6); g.fillStyle = '#e04040'; g.fillRect(1, 1, 46 * clamp(m.hp / m.maxHp, 0, 1), 4);
  m.bar.material.map.needsUpdate = true; m.barHp = m.hp;
}
function players() {
  const l = [];
  if (!P.down && mode === 'play') l.push({ me: true, pos: P.pos });
  for (const o of others.values()) if (!o.down) l.push({ me: false, id: o.pid, pos: o.pos });
  return l;
}
function hitMob(m, dmg, kx, kz) {
  const r = roll(dmg);
  floatText(_b.set(m.pos.x, m.pos.y + m.h + 0.4, m.pos.z), (r.crit ? '✦' : '') + r.d, r.crit ? '#ffd75e' : '#fff');
  burst(_b.set(m.pos.x, m.pos.y + m.h * 0.6, m.pos.z), m.def.color, 5, 3); sfx.hit(); m.flash = 0.15;
  if (m.mine) damageMob(m, r.d, kx, kz);
  else net.send({ t: 'dmg', m: m.id, d: r.d, kx: r2(kx), kz: r2(kz) });
}
function damageMob(m, d, kx, kz) {
  if (m.hp <= 0) return;
  m.hp -= d; m.aggro = true; m.flash = 0.15;
  const kb = m.boss ? 0.6 : 6; m.vel.x += kx * kb; m.vel.z += kz * kb; if (!m.boss && !m.flyer) m.vel.y = Math.max(m.vel.y, 3);
  if (m.hp <= 0) {
    burst(_b.set(m.pos.x, m.pos.y + m.h / 2, m.pos.z), m.def.color, m.boss ? 40 : 14, m.boss ? 8 : 5);
    const ev = { t: 'kill', z: m.zone, b: m.boss ? 1 : 0, x: r2(m.pos.x), zz: r2(m.pos.z), xp: m.xp, c: m.coins, n: m.name };
    net.send(ev); creditKill(ev); removeMob(m);
  }
}
function creditKill(ev) {
  if (Math.hypot(ev.x - P.pos.x, ev.zz - P.pos.z) > 55) return;
  let mates = 0; for (const o of others.values()) if (o.pos.distanceTo(P.pos) < 45) mates++;
  gainXp(ev.xp * (1 + 0.1 * mates) * (nightF > 0.6 ? 1.25 : 1)); P.coins += ev.c; P.kills++;
  const s = quest[P.step];
  if (ev.b) {
    sfx.level(); banner(ev.n.split(',')[0] + ' is defeated!', ZONE_INFO[ev.z].shard ? 'The party gains the ' + ZONE_INFO[ev.z].shard : 'The Void King has fallen');
    if (s && s.type === 'boss' && s.zone === ev.z) advance();
  } else if (s && s.type === 'kill' && s.zone === ev.z) { P.kc++; if (P.kc >= s.n) advance(); }
}
function mobAttackPlayer(m, t, dmg) { if (t.me) hurtPlayer(dmg, m.pos); else net.send({ t: 'hit', p: t.id, d: Math.round(dmg), x: r2(m.pos.x), z: r2(m.pos.z) }); }
function mobShoot(m, t, spread = 0, speed = 12) {
  const dx = t.pos.x - m.pos.x, dy = t.pos.y + 1 - (m.pos.y + m.h * 0.6), dz = t.pos.z - m.pos.z, l = Math.hypot(dx, dy, dz) || 1;
  const c = Math.cos(spread), s = Math.sin(spread);
  const vx = (dx * c - dz * s) / l * speed, vz = (dx * s + dz * c) / l * speed, vy = dy / l * speed;
  const p = [r2(m.pos.x), r2(m.pos.y + m.h * 0.6), r2(m.pos.z), r2(vx), r2(vy), r2(vz)];
  const col = m.def.accent || m.def.color;
  spawnProj({ x: p[0], y: p[1], z: p[2], vx, vy, vz, c: col, dmg: m.dmg, enemy: true, life: 3 });
  net.send({ t: 'proj', p, c: col, e: 1, d: Math.round(m.dmg) });
}
function slam(m) {
  const R = 6.5; ring(m.pos.x, m.pos.y, m.pos.z, R, m.def.accent || 0xffffff); sfx.boom(); burst(m.pos, 0x888888, 14, 5);
  if (!P.down && P.pos.distanceTo(m.pos) < R && P.pos.y - m.pos.y < 2.2 && P.onGround) hurtPlayer(m.dmg * 1.5, m.pos);
  net.send({ t: 'slam', x: r2(m.pos.x), y: r2(m.pos.y), z: r2(m.pos.z), r: R, d: Math.round(m.dmg * 1.5), c: m.def.accent || 0xffffff });
}
function spawnMobs(dt) {
  spawnT -= dt; if (spawnT > 0 || P.down) return; spawnT = nightF > 0.6 ? 0.7 : 1.1;
  let near = 0; for (const m of mobs) if (!m.boss && Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < 48) near++;
  if (near >= (nightF > 0.6 ? 12 : 8)) return;
  const a = rand(Math.PI * 2), d = rand(20, 36), x = P.pos.x + Math.sin(a) * d, z = P.pos.z + Math.cos(a) * d;
  if (x < 6 || z < 6 || x > WORLD - 6 || z > WORLD - 6 || inSafe(x, z)) return;
  for (const o of others.values()) if (Math.hypot(o.pos.x - x, o.pos.z - z) < 12) return;
  for (const al of world.altars) if (al && Math.hypot(al.x - x, al.z - z) < 18) return;
  const zone = world.zoneAt(x, z), zi = ZONE_INFO[zone];
  const ti = Math.random() < 0.6 ? 0 : 1, def = zi.mobs[ti];
  const sy = world.surfaceY(x, z); if (sy < 1) return;
  const above = world.get(Math.floor(x), sy + 1, Math.floor(z));
  let y = sy + 1;
  if (def.model === 'flyer') y = Math.max(sy, above === B.WATER || above === B.LAVA ? SEA + 2 : sy) + 2.5;
  else if (above !== B.AIR) return;
  makeMob(zone, ti, x, y, z, true, net.id + ':' + (++mobSeq), null);
}
function summonBoss(zone) {
  const al = world.altars[zone];
  for (const m of mobs) if (m.boss && m.zone === zone) return;
  const m = makeMob(zone, 2, al.x + 5, al.y + 1, al.z + 5, true, net.id + ':b' + (++mobSeq), null);
  let n = 1; for (const o of others.values()) if (Math.hypot(o.pos.x - al.x, o.pos.z - al.z) < 50) n++;
  m.maxHp = Math.round(m.maxHp * (1 + 0.6 * (n - 1))); m.hp = m.maxHp;
  sfx.boss(); banner(m.name, 'has awakened!'); net.send({ t: 'boss', n: m.name });
}
function updateMob(m, dt) {
  m.t += dt; m.flash = Math.max(0, m.flash - dt); m.atkCd -= dt;
  if (!m.mine) { // remote: interpolate
    m.pos.lerp(m.tgt, Math.min(1, dt * 9)); m.yaw += (m.tyaw - m.yaw) * Math.min(1, dt * 10);
  } else {
    const pl = players(); let t = null, td = 1e9;
    for (const p of pl) { const d = p.pos.distanceTo(m.pos); if (d < td) { td = d; t = p; } }
    if (!t || td > 85) { if (!t && m.boss) removeMob(m); else if (td > 85 || (m.boss && !t)) removeMob(m); if (!mobById.has(m.id)) return; }
    if (m.boss) { const al = world.altars[m.zone]; if (!t || Math.hypot(t.pos.x - al.x, t.pos.z - al.z) > 46) { removeMob(m); toast(m.name.split(',')[0] + ' returns to slumber'); return; } }
    else if (inSafe(m.pos.x, m.pos.z, -6)) { burst(m.pos, m.def.color, 6, 3); removeMob(m); return; }
    if (t && !m.aggro && td < 14) m.aggro = true;
    if (m.aggro && td > 30 && !m.boss) m.aggro = false;
    let dx = 0, dz = 0;
    if (t) { dx = t.pos.x - m.pos.x; dz = t.pos.z - m.pos.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; }
    const reach = m.r + 1.35;
    let sx = 0, sz = 0, moving = false;
    if (m.move) updateBossMove(m, t, dt, dx, dz);
    else if (m.aggro && t) {
      m.tyaw = Math.atan2(dx, dz);
      if (m.flyer) { const want = m.boss ? 4 : 6; if (td > want + 1) { sx = dx * m.spd; sz = dz * m.spd; } else if (td < want - 2) { sx = -dx * m.spd * 0.6; sz = -dz * m.spd * 0.6; } }
      else if (td > reach * 0.8) { sx = dx * m.spd; sz = dz * m.spd; }
      moving = sx !== 0 || sz !== 0;
      // attacks
      if (m.flyer) { m.shootCd -= dt; if (m.shootCd <= 0 && td < 17) { m.shootCd = m.boss ? 1.3 : 2.5; mobShoot(m, t); m.wind = 0.3; } }
      else if (m.wind <= 0 && m.atkCd <= 0 && td < reach) { m.wind = 0.42; m.hitDone = false; }
      if (m.boss) { m.moveCd -= dt; if (m.moveCd <= 0) startBossMove(m); }
    } else {
      m.wanderT -= dt;
      if (m.wanderT <= 0) { m.wanderT = rand(1.5, 4); if (Math.random() < 0.55) { const a = rand(Math.PI * 2); m.wdx = Math.sin(a); m.wdz = Math.cos(a); } else m.wdx = m.wdz = 0; }
      sx = m.wdx * 1.3; sz = m.wdz * 1.3; moving = sx !== 0 || sz !== 0; if (moving) m.tyaw = Math.atan2(sx, sz);
    }
    if (m.wind > 0 && !m.flyer) {
      m.wind -= dt; sx = sz = 0;
      if (m.wind <= 0 && !m.hitDone && t) { m.hitDone = true; m.atkCd = 1.1; if (t.pos.distanceTo(m.pos) < reach * 1.35) mobAttackPlayer(m, t, m.dmg); }
    } else if (m.wind > 0) m.wind -= dt;
    // movement
    if (!m.move) {
      if (m.flyer) {
        m.vel.x += (sx - m.vel.x) * Math.min(1, dt * 4); m.vel.z += (sz - m.vel.z) * Math.min(1, dt * 4);
        const g = Math.max(world.groundBelow(m.pos.x, Math.min(WH - 2, m.pos.y + 4), m.pos.z), SEA + 1) + (m.boss ? 2.5 : 2.2) + Math.sin(m.t * 2) * 0.4;
        m.vel.y = (g - m.pos.y) * 3;
        m.pos.addScaledVector(m.vel, dt);
      } else {
        if (m.blob) { if (m.onGround) { m.vel.x *= 0.6; m.vel.z *= 0.6; if (moving && m.atkCd < 0.6) { m.vel.x = sx * 1.5; m.vel.z = sz * 1.5; m.vel.y = 6.5; } } }
        else { const acc = Math.min(1, dt * 8); m.vel.x += (sx - m.vel.x) * acc; m.vel.z += (sz - m.vel.z) * acc; }
        groundMove(m, dt, moving);
      }
    }
    m.yaw += Math.atan2(Math.sin(m.tyaw - m.yaw), Math.cos(m.tyaw - m.yaw)) * Math.min(1, dt * 10);
    m.anim = (moving || m.move === 'charge' ? 1 : 0) + (m.wind > 0 ? 2 : 0);
  }
  m.model.position.copy(m.pos); m.model.rotation.y = m.yaw;
  const s = m.model.userData.s * (1 + m.flash * 1.2 + (m.move === 'tele' ? Math.sin(m.t * 30) * 0.06 : 0)); m.model.scale.setScalar(s);
  m.model.userData.anim(m.t, (m.anim & 1) === 1, (m.anim & 2) ? 1 - clamp(m.wind / 0.42, 0, 1) || 0.5 : 0);
  if (m.hp < m.maxHp && m.barHp !== m.hp) drawBar(m);
}
function groundMove(m, dt, moving) {
  if (fluidAt(m.pos.x, m.pos.y + 0.4, m.pos.z)) m.vel.y = 2.6; else m.vel.y = Math.max(-30, m.vel.y - 26 * dt);
  const hit = moveBody(m, dt);
  if (hit && m.onGround && moving) m.vel.y = 8.6;
  if (m.pos.y < -5) m.hp = 0, removeMob(m);
}
function startBossMove(m) {
  const mv = m.def.moves, phase = m.hp < m.maxHp * 0.35 ? 2 : m.hp < m.maxHp * 0.7 ? 1 : 0;
  let pick = mv[Math.random() * mv.length | 0];
  if (pick === 'slam' && m.flyer) pick = 'volley';
  m.moveCd = [4.6, 3.6, 2.6][phase] + rand(1);
  m.phase = phase;
  if (pick === 'volley') { m.move = 'volley'; m.moveT = 0.5; }
  else if (pick === 'charge') { m.move = 'tele'; m.moveT = 0.7; }
  else if (pick === 'slam') { m.move = 'slam'; m.moveT = 0; m.vel.y = 12; m.air = true; }
  else { // summon
    let minions = 0; for (const o of mobs) if (!o.boss && o.zone === m.zone && o.pos.distanceTo(m.pos) < 30) minions++;
    if (minions < 4) for (let i = 0; i < 2; i++) { const a = rand(Math.PI * 2); const x = m.pos.x + Math.sin(a) * 4, z = m.pos.z + Math.cos(a) * 4; const mm = makeMob(m.zone, i, x, world.groundBelow(x, m.pos.y + 6, z) + (ZONE_INFO[m.zone].mobs[i].model === 'flyer' ? 2 : 0), z, true, net.id + ':' + (++mobSeq), null); mm.aggro = true; burst(mm.pos, 0xb44cff, 10, 4); }
    else { m.move = 'volley'; m.moveT = 0.5; }
  }
}
function updateBossMove(m, t, dt, dx, dz) {
  m.moveT -= dt;
  if (m.move === 'volley') {
    m.vel.x *= 0.8; m.vel.z *= 0.8; if (!m.flyer) groundMove(m, dt, false);
    if (m.moveT <= 0) { if (t) { const n = m.zone === 8 || m.phase === 2 ? 2 : 1; for (let i = -n; i <= n; i++) mobShoot(m, t, i * 0.22, 13); } m.move = null; }
  } else if (m.move === 'tele') {
    m.vel.x = m.vel.z = 0; if (t) m.tyaw = Math.atan2(dx, dz); if (!m.flyer) groundMove(m, dt, false);
    if (m.moveT <= 0) { m.move = 'charge'; m.moveT = 0.85; m.cdx = dx; m.cdz = dz; m.hitDone = false; }
  } else if (m.move === 'charge') {
    m.vel.x = m.cdx * 15; m.vel.z = m.cdz * 15;
    if (m.flyer) m.pos.addScaledVector(m.vel, dt); else groundMove(m, dt, true);
    if (!m.hitDone) for (const p of players()) if (p.pos.distanceTo(m.pos) < m.r + 1.3) { m.hitDone = true; mobAttackPlayer(m, p, m.dmg * 1.4); }
    if (m.moveT <= 0) m.move = null;
  } else if (m.move === 'slam') {
    m.vel.x = dx * 5; m.vel.z = dz * 5; groundMove(m, dt, false);
    if (m.onGround && m.vel.y <= 0) { slam(m); m.move = null; }
  }
}

// ------------------------------------------------------------ other players (co-op)
const others = new Map();
function syncPeers() {
  const seenMobs = new Set();
  for (const pid in net.peers) {
    const s = net.peers[pid]; if (!s || !HEROES[s.h]) continue;
    let o = others.get(pid);
    if (!o) { o = { pid, hero: null, model: null, tag: null, pos: new V3(s.x, s.y, s.z), tgt: new V3(), yaw: 0, tyaw: 0, atkT: 0, ac: s.ac, t: 0 }; others.set(pid, o); toast(`${s.n} joined the party`, '#9fe0ff'); }
    if (o.hero !== s.h || o.name !== s.n) {
      if (o.model) scene.remove(o.model);
      o.hero = s.h; o.name = s.n; o.model = heroModel(s.h); o.tag = nameSprite(s.n, '#9fe0ff'); o.tag.position.y = 2.4; o.model.add(o.tag); scene.add(o.model);
    }
    o.tgt.set(s.x, s.y, s.z); o.tyaw = s.w; o.hp = s.hp; o.mh = s.mh; o.lv = s.lv; o.moving = !!s.mv; o.down = !!s.dn;
    if (o.pos.distanceTo(o.tgt) > 20) o.pos.copy(o.tgt);
    if (s.ac !== o.ac) { o.ac = s.ac; o.atkT = 1; }
    // shared quest progress
    if (mode === 'play') {
      // live progress (one step) is shared by everyone; a bigger catch-up only flows from the party's host
      if (s.q === P.step + 1 || (s.q > P.step && s.ho && !net.host)) adoptStep(s.q);
      else if (s.q === P.step && s.kc > P.kc && quest[P.step] && quest[P.step].type === 'kill') { P.kc = s.kc; if (P.kc >= quest[P.step].n) advance(); }
    }
    for (const a of s.m || []) {
      if (!ZONE_INFO[a[1]] || !(a[2] === 2 ? ZONE_INFO[a[1]].boss : ZONE_INFO[a[1]].mobs[a[2]])) continue;
      seenMobs.add(a[0]);
      let m = mobById.get(a[0]);
      if (!m) m = makeMob(a[1], a[2], a[3], a[4], a[5], false, a[0], pid);
      m.tgt.set(a[3], a[4], a[5]); m.tyaw = a[6]; m.hp = a[7]; m.maxHp = a[8]; m.anim = a[9]; if (a[9] & 2) m.wind = 0.2; else m.wind = 0;
    }
  }
  for (const m of mobs.slice()) if (!m.mine && !seenMobs.has(m.id)) removeMob(m);
  for (const [pid, o] of others) if (!net.peers[pid]) { if (o.model) scene.remove(o.model); others.delete(pid); toast(`${o.name} left the party`); }
}
function updateOthers(dt) {
  for (const o of others.values()) {
    if (!o.model) continue;
    o.t += dt; o.atkT = Math.max(0, o.atkT - dt * 3.4);
    o.pos.lerp(o.tgt, Math.min(1, dt * 10)); o.yaw += Math.atan2(Math.sin(o.tyaw - o.yaw), Math.cos(o.tyaw - o.yaw)) * Math.min(1, dt * 10);
    o.model.position.copy(o.pos); o.model.rotation.y = o.yaw + Math.PI; o.model.rotation.x = o.down ? -1.4 : 0;
    if (o.down) o.model.position.y += 0.3;
    animateHumanoid(o.model, o.t, o.moving && !o.down, o.atkT, false);
  }
}
function netState() {
  const m = [];
  for (const x of mobs) if (x.mine) m.push([x.id, x.zone, x.ti, r2(x.pos.x), r2(x.pos.y), r2(x.pos.z), r2(x.yaw), Math.max(0, Math.round(x.hp)), x.maxHp, x.anim]);
  return { n: P.name, h: P.hero, x: r2(P.pos.x), y: r2(P.pos.y), z: r2(P.pos.z), w: r2(P.yaw), hp: Math.round(P.hp), mh: P.maxHp, lv: P.level, mv: P.moving ? 1 : 0, ac: P.atkCount, dn: P.down ? 1 : 0, q: P.step, kc: P.kc, ho: net.host ? 1 : 0, m };
}
function onNetEvents(list) {
  for (const { d } of list) {
    if (!d) continue;
    try { netEvent(d); } catch (e) { /* ignore malformed party events */ }
  }
}
function netEvent(d) {
  {
    switch (d.t) {
      case 'dmg': { const m = mobById.get(d.m); if (m && m.mine) damageMob(m, d.d, d.kx || 0, d.kz || 0); break; }
      case 'hit': if (d.p === net.id) hurtPlayer(d.d, d); break;
      case 'proj': spawnProj({ x: d.p[0], y: d.p[1], z: d.p[2], vx: d.p[3], vy: d.p[4], vz: d.p[5], c: d.c, g: d.g || 0, rad: d.r || 0, enemy: !!d.e, dmg: d.d || 0, life: d.e ? 3 : 2.2 }); break;
      case 'slam': ring(d.x, d.y, d.z, d.r, d.c); if (!P.down && Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < d.r && Math.abs(P.pos.y - d.y) < 2.2 && P.onGround) hurtPlayer(d.d, d); break;
      case 'ring': ring(d.x, d.y, d.z, d.r, d.c); break;
      case 'beam': beam(new V3(...d.a), new V3(...d.b), d.c); break;
      case 'kill': creditKill(d); break;
      case 'blk': world.set(d.x, d.y, d.z, d.id); break;
      case 'heal': ring(d.x, d.y, d.z, 10, 0x7dffc8); if (Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < 10) heal(P.maxHp * 0.4); break;
      case 'guard': ring(d.x, d.y, d.z, 8, 0x6a9aff); if (Math.hypot(P.pos.x - d.x, P.pos.z - d.z) < 8) { P.guardT = 5; toast('Iron Guard protects you', '#9fc0ff'); } break;
      case 'boss': sfx.boss(); banner(d.n, 'has awakened!'); break;
    }
  }
}

// ------------------------------------------------------------ NPCs & interaction
const npcs = [];
function addNpc(key, name, spot, model) {
  const m = model || npcModel(key); m.position.set(spot[0], spot[1], spot[2]);
  const tag = nameSprite(name, '#ffe9a0'); tag.position.y = 2.35; m.add(tag); scene.add(m);
  const n = { key, name, model: m, pos: m.position }; npcs.push(n); return n;
}
let twinA = null, twinG = null;
function buildNpcs() {
  const S = world.npcSpots;
  addNpc('elder', 'Elder Rowan', S.elder); addNpc('smith', 'Brenna the Smith', S.smith); addNpc('inn', 'Mira the Innkeeper', S.inn);
  for (const k of ['v1', 'v2', 'v3']) addNpc(k, VILLAGERS[k].name, S[k]);
  for (let k = 1; k <= 7; k++) addNpc('keeper' + k, ZONE_INFO[k].keeper, S['keeper' + k]);
  const y = S.elder[1];
  const mk = (k, x, z) => { const m = heroModel(k); const p = m.userData.parts; if (p.weapon) p.weapon.visible = false; return addNpc(k, HEROES[k].name, [x, y, z], m); };
  twinA = mk('austin', 316.5, 345.5); twinG = mk('abigail', 323.5, 346.5);
}
let jewel = null;
function interactables() {
  const out = [];
  const near = (x, y, z, r) => Math.hypot(P.pos.x - x, P.pos.z - z) < r && Math.abs(P.pos.y - y) < 4 ? Math.hypot(P.pos.x - x, P.pos.z - z) : -1;
  for (const n of npcs) { if (!n.model.visible) continue; const d = near(n.pos.x, n.pos.y, n.pos.z, 3.2); if (d >= 0) out.push({ d, label: 'Talk to ' + n.name, short: 'TALK', fn: () => talk(n) }); }
  for (const w of world.waystones) { const d = near(w.x, w.y, w.z, 3.2); if (d >= 0) out.push({ d, label: 'Use waystone', short: 'WAY\nSTONE', fn: () => useWaystone(w) }); }
  for (const c of world.chests) { if (P.chests[c.id]) continue; const d = near(c.x, c.y, c.z, 2.8); if (d >= 0) out.push({ d, label: 'Open chest', short: 'OPEN', fn: () => openChest(c) }); }
  for (const a of world.altars) { if (!a) continue; const d = near(a.x, a.y, a.z, 4); if (d >= 0) out.push({ d, label: 'Touch the ' + ZONE_INFO[a.zone].altarName, short: 'ALTAR', fn: () => touchAltar(a) }); }
  const p = world.portal; { const d = near(p.x, p.y, p.z, 3.6); if (d >= 0) out.push({ d, label: 'Enter the Rift Gate', short: 'RIFT', fn: usePortal }); }
  if (jewel && jewel.visible) { const d = near(jewel.position.x, jewel.position.y - 2, jewel.position.z, 4.5); if (d >= 0) out.push({ d: -1, label: 'Claim the Jewel of Dimension', short: 'JEWEL', fn: claimJewel }); }
  out.sort((a, b) => a.d - b.d);
  return out[0] || null;
}
let curInteract = null;
function doInteract() { if (mode !== 'play' || modal || P.down) return; if (curInteract) { sfx.ui(); curInteract.fn(); } }

// dialog
let dlg = null;
function say(name, lines, done) { dlg = { name, lines, i: 0, done }; modal = 'dialog'; show('dialog'); $('dName').textContent = name; $('dText').textContent = lines[0]; exitLock(); }
function dialogNext() {
  if (!dlg) return; sfx.ui(); dlg.i++;
  if (dlg.i < dlg.lines.length) { $('dText').textContent = dlg.lines[dlg.i]; return; }
  const d = dlg.done; dlg = null; modal = null; show('dialog', false); P.safeT = 1; if (d) d();
}
function exitLock() { if (locked) document.exitPointerLock(); keys.clear(); input.act = false; }
function closeModal() {
  if (modal === 'dialog') { dlg = null; show('dialog', false); }
  show('menu', false); show('mapview', false); modal = null; P.safeT = Math.max(P.safeT, 0.5);
}
function openMenu(title, items, note = '') {
  modal = 'menu'; exitLock(); show('menu'); $('menuT').textContent = title; $('menuNote').textContent = note;
  const body = $('menuBody'); body.innerHTML = '';
  for (const it of items) {
    const row = document.createElement('div'); row.className = 'mi';
    const tx = document.createElement('div'); tx.textContent = it.label; if (it.desc) { const sm = document.createElement('small'); sm.textContent = it.desc; tx.append(sm); }
    row.append(tx);
    if (it.fn) { const b = document.createElement('button'); b.textContent = it.btn || 'OK'; b.className = it.cls || ''; b.disabled = it.enabled === false; b.addEventListener('click', () => { sfx.ui(); it.fn(); }); row.append(b); }
    body.append(row);
  }
}

function talk(n) {
  const s = quest[P.step];
  n.model.rotation.y = Math.atan2(P.pos.x - n.pos.x, P.pos.z - n.pos.z);
  if (s && s.type === 'talk' && s.npc === n.key) { say(n.name, s.lines, () => advance()); return; }
  if (n.key === 'elder') {
    const lines = !s ? ['The world is whole again. We will sing of you for a thousand years.']
      : s.type === 'portal' || (s.type === 'boss' && s.zone === 8) ? ['The Rift Gate is open. Malgrath waits beyond it.']
      : [`You carry ${shardCount()} of the seven shards.`, 'Follow the roads from the plaza. Each camp keeper will guide you to a guardian\'s altar.'];
    say(n.name, lines);
  } else if (n.key === 'smith') openSmith();
  else if (n.key === 'inn') openInn();
  else if (VILLAGERS[n.key]) say(n.name, VILLAGERS[n.key].lines);
  else if (n.key === 'austin' || n.key === 'abigail') say(n.name, ['I\'ll keep watch over the village while you\'re gone.', 'Find the Jewel of Dimension — it\'s the only way home!']);
  else {
    const k = +n.key.slice(6), z = ZONE_INFO[k];
    const beaten = P.step > quest.findIndex((q) => q.type === 'boss' && q.zone === k);
    const early = P.step < quest.findIndex((q) => q.type === 'talk' && q.npc === n.key);
    say(n.name, beaten ? [`${z.boss.name.split(',')[0]} is gone and the ${z.shard} is yours. Thank you, hero.`, 'Rest here whenever you like.']
      : early ? ['You look a little green for these parts.', 'Finish what Elder Rowan and the other keepers asked of you first.']
      : [`The ${z.altarName} is waiting. Touch it to call out ${z.boss.name.split(',')[0]}.`], () => { if (P.hp < P.maxHp) { heal(P.maxHp); toast('You rest by the fire') ; } });
  }
}
function openSmith() {
  const h = hero();
  const mk = (kind, tier, key) => {
    const max = tier >= TIERS.length - 1, cost = max ? 0 : TIER_COST[tier];
    return { label: `${TIERS[tier]} ${kind}` + (max ? ' (finest)' : ` → ${TIERS[tier + 1]} ${kind}`), desc: max ? 'Nothing better exists.' : (key === 'wTier' ? '+5 attack' : '+15 health, +1.5 armour') + ` — ${cost} coins`,
      btn: max ? 'Max' : 'Forge', enabled: !max && P.coins >= cost, fn: () => { P.coins -= cost; P[key]++; recalc(); if (key === 'aTier') P.hp = Math.min(P.maxHp, P.hp + 15); sfx.level(); saveGame(); openSmith(); } };
  };
  openMenu('Brenna the Smith', [mk(h.weapon, P.wTier, 'wTier'), mk('Armour', P.aTier, 'aTier')], `You have ${P.coins} coins.`);
}
function openInn() {
  openMenu('Mira the Innkeeper', [
    { label: 'Healing potion', desc: `Restores half your health — ${POTION_COST} coins (you carry ${P.potions})`, btn: 'Buy', enabled: P.coins >= POTION_COST, fn: () => { P.coins -= POTION_COST; P.potions++; sfx.coin(); openInn(); } },
    { label: 'Rest by the hearth', desc: 'Restores all health — free for heroes', btn: 'Rest', fn: () => { P.hp = P.maxHp; toast('You feel rested'); closeModal(); } },
  ], `You have ${P.coins} coins.`);
}
function useWaystone(w) {
  if (!P.ways.includes(w.zone)) { P.ways.push(w.zone); toast(`Waystone awakened: ${ZONE_INFO[w.zone].place}`, '#9fe0ff'); sfx.level(); }
  P.respawn = w.zone; P.hp = P.maxHp; saveGame();
  openMenu('Waystone — ' + ZONE_INFO[w.zone].place, P.ways.slice().sort((a, b) => a - b).map((z) => ({
    label: ZONE_INFO[z].place, desc: ZONE_INFO[z].name, btn: z === w.zone ? 'Here' : 'Travel', enabled: z !== w.zone,
    fn: () => { const t = world.waystones.find((x) => x.zone === z); closeModal(); flash(); teleport(t.x + 1.5, t.y, t.z + 0.5); P.respawn = z; saveGame(); },
  })), 'You are healed, and will wake here if you fall. Waystones you have touched are linked.');
}
function openChest(c) {
  P.chests[c.id] = 1; const coins = 20 + 18 * c.zone + (Math.random() * 10 | 0);
  P.coins += coins; P.potions++; gainXp(10 + c.zone * 8); sfx.coin();
  toast(`Treasure! +${coins} coins, +1 potion`, '#ffd75e'); burst(new V3(c.x, c.y + 1, c.z), 0xffd75e, 14, 4); saveGame();
}
function touchAltar(a) {
  const s = quest[P.step], zi = ZONE_INFO[a.zone];
  const idx = quest.findIndex((q) => q.type === 'boss' && q.zone === a.zone);
  if (P.step > idx) { say(zi.altarName, ['The altar is silent. Its guardian is at peace.']); return; }
  if (!s || s.type !== 'boss' || s.zone !== a.zone) { say(zi.altarName, ['A seal of light bars the altar.', 'Complete your current quest before challenging this guardian.']); return; }
  if (mobs.some((m) => m.boss && m.zone === a.zone)) return;
  summonBoss(a.zone);
}
const portalIdx = quest.findIndex((q) => q.type === 'portal');
function usePortal() {
  if (P.step < portalIdx) { say('Rift Gate', ['The gate hums faintly, but it is sealed.', `It needs all seven shards. You have ${shardCount()}.`]); return; }
  if (P.step === portalIdx) advance();
  const c = ZONES[8].camp; flash(); teleport(c[0] + 0.5, 40, c[1] - 3.5);
  if (!P.ways.includes(8)) P.ways.push(8);
}
function claimJewel() { const s = quest[P.step]; if (s && s.type === 'jewel') advance(); }

// ------------------------------------------------------------ quest
function questTarget() {
  const s = quest[P.step]; if (!s) return null;
  if (s.type === 'talk') { const n = npcs.find((x) => x.key === s.npc); return n ? [n.pos.x, n.pos.z] : null; }
  if (s.type === 'kill') return s.zone === 0 ? null : ZONES[s.zone].camp;
  if (s.type === 'boss' || s.type === 'jewel') return ZONES[s.zone || 8].altar;
  if (s.type === 'portal') return [world.portal.x, world.portal.z];
  return null;
}
function advance(silent) {
  const s = quest[P.step]; if (!s) return;
  if (s.xp) gainXp(s.xp); if (s.coins) P.coins += s.coins; if (s.potions) P.potions += s.potions;
  P.step++; P.kc = 0;
  if (!silent) {
    sfx.coin();
    const bits = []; if (s.coins) bits.push(`+${s.coins} coins`); if (s.potions) bits.push(`+${s.potions} potion${s.potions > 1 ? 's' : ''}`);
    toast('Quest complete!' + (bits.length ? ' ' + bits.join(', ') : ''), '#ffd75e');
    if (s.type === 'boss' && s.zone < 8) toast(`${ZONE_INFO[s.zone].shard} obtained (${shardCount()}/7)`, ZONE_INFO[s.zone].shardColor);
  }
  drawShards(); saveGame();
  if (P.step >= quest.length && !P.ended) { P.ended = true; saveGame(); setTimeout(startEnding, 900); }
}
function adoptStep(n) { n = Math.min(n, quest.length); if (n <= P.step) return; while (P.step < n) advance(true); toast('Your party\'s quest moved forward', '#ffd75e'); }
function drawShards() {
  const el = $('shards'); el.innerHTML = ''; const n = shardCount();
  for (let k = 1; k <= 7; k++) { const i = document.createElement('i'); if (k <= n) i.style.background = ZONE_INFO[k].shardColor; i.title = ZONE_INFO[k].shard; el.append(i); }
}

// ------------------------------------------------------------ map
const mapImg = document.createElement('canvas'); mapImg.width = mapImg.height = 160;
const mapCtx = mapImg.getContext('2d'); let mapRow = 0; const mapData = mapCtx.createImageData(160, 1);
function mapStep(rows) {
  const o = {};
  for (let r = 0; r < rows && mapRow < 160; r++, mapRow++) {
    for (let x = 0; x < 160; x++) { calcColumn(x * 4 + 2, mapRow * 4 + 2, o); const c = mapColor(o); mapData.data.set([c[0], c[1], c[2], 255], x * 4); }
    mapCtx.putImageData(mapData, 0, mapRow);
  }
}
function drawMini() {
  const g = $('miniC').getContext('2d'), S = 116, span = 150; // blocks across
  g.imageSmoothingEnabled = false; g.fillStyle = '#16365a'; g.fillRect(0, 0, S, S);
  const sx = (P.pos.x - span / 2) / 4, sz = (P.pos.z - span / 2) / 4;
  g.drawImage(mapImg, sx, sz, span / 4, span / 4, 0, 0, S, S);
  const dot = (x, z, c, r = 3) => { let dx = (x - P.pos.x) / span * S, dz = (z - P.pos.z) / span * S; const l = Math.hypot(dx, dz), m = S / 2 - 6; if (l > m) { dx *= m / l; dz *= m / l; } g.fillStyle = c; g.beginPath(); g.arc(S / 2 + dx, S / 2 + dz, r, 0, 7); g.fill(); g.strokeStyle = '#000'; g.lineWidth = 1; g.stroke(); };
  for (const m of mobs) if (Math.hypot(m.pos.x - P.pos.x, m.pos.z - P.pos.z) < span / 2) dot(m.pos.x, m.pos.z, m.boss ? '#c040ff' : '#ff4040', m.boss ? 4 : 2);
  for (const o of others.values()) dot(o.pos.x, o.pos.z, '#40c8ff', 4);
  const t = questTarget(); if (t) dot(t[0], t[1], '#ffd75e', 4.5);
  g.save(); g.translate(S / 2, S / 2); g.rotate(-P.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.beginPath(); g.moveTo(0, -7); g.lineTo(5, 6); g.lineTo(0, 3); g.lineTo(-5, 6); g.closePath(); g.fill(); g.stroke(); g.restore();
}
function openMap() {
  if (mode !== 'play' || modal || P.down) return;
  modal = 'map'; exitLock(); show('mapview');
  const g = $('bigmap').getContext('2d'); g.imageSmoothingEnabled = false; g.drawImage(mapImg, 0, 0, 640, 640);
  g.font = 'bold 15px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3;
  const label = (x, z, t, c) => { g.strokeStyle = '#000'; g.strokeText(t, x, z); g.fillStyle = c; g.fillText(t, x, z); };
  ZONES.forEach((zn, i) => {
    label(zn.c[0], zn.c[1] - 34, ZONE_INFO[i].name.replace('Dimension of ', '').toUpperCase(), '#fff');
    g.fillStyle = P.ways.includes(i) ? '#40e0ff' : '#888'; g.fillRect(zn.camp[0] - 4, zn.camp[1] - 4, 8, 8); g.strokeStyle = '#000'; g.lineWidth = 1.5; g.strokeRect(zn.camp[0] - 4, zn.camp[1] - 4, 8, 8); g.lineWidth = 3;
    if (zn.altar) { g.fillStyle = '#c040ff'; g.beginPath(); g.moveTo(zn.altar[0], zn.altar[1] - 7); g.lineTo(zn.altar[0] + 6, zn.altar[1] + 5); g.lineTo(zn.altar[0] - 6, zn.altar[1] + 5); g.fill(); }
  });
  const t = questTarget(); if (t) { g.fillStyle = '#ffd75e'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(t[0], t[1], 9, 0, 7); g.fill(); g.stroke(); label(t[0], t[1] + 5, '!', '#000'); }
  for (const o of others.values()) { g.fillStyle = '#40c8ff'; g.beginPath(); g.arc(o.pos.x, o.pos.z, 6, 0, 7); g.fill(); g.stroke(); }
  g.save(); g.translate(P.pos.x, P.pos.z); g.rotate(-P.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, -12); g.lineTo(8, 9); g.lineTo(0, 4); g.lineTo(-8, 9); g.closePath(); g.fill(); g.stroke(); g.restore();
  g.font = 'bold 12px sans-serif'; label(320, 630, '■ camp / waystone   ▲ guardian altar   ● quest', '#fff');
}
function openPause() {
  if (mode !== 'play' || modal || P.down) return;
  const h = hero();
  openMenu('Adventure of Dimensions', [
    { label: 'Resume', btn: 'Play', fn: closeModal },
    { label: 'Save game', desc: 'Your progress also saves automatically every few seconds.', btn: 'Save', fn: () => { saveGame(); toast('Game saved'); closeModal(); } },
    ...(net.on ? [{ label: 'Party code: ' + net.room, desc: `${others.size + 1} of 4 heroes. Friends join with this code from the title screen.` }] : []),
    { label: 'Music', desc: musicOn ? 'On' : 'Off', btn: 'Toggle', cls: 'alt', fn: () => { musicOn = !musicOn; store.set('aod_music', musicOn ? '1' : '0'); openPause(); } },
    { label: 'Full screen', btn: 'Toggle', cls: 'alt', fn: () => { goFullscreen(true); closeModal(); } },
    { label: 'Save and quit to title', btn: 'Quit', cls: 'warn', fn: () => { saveGame(); net.stop(); location.reload(); } },
  ], `${h.name}, ${h.title} — ${TIERS[P.wTier]} ${h.weapon}, ${TIERS[P.aTier]} Armour\n` + (isTouch
    ? 'Left stick: move (push far to sprint). Drag the right side to look. Tap the top slots to switch between weapon, digging and placing blocks.'
    : 'WASD move · Shift sprint · Space jump · Mouse look · Click attack / dig / place · 1-8 or wheel: slots · E interact · R skill · Q potion · M map · V first person'));
}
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
function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
function updateHud() {
  $('hpFill').style.width = (P.hp / P.maxHp * 100) + '%'; setText('hpText', `${Math.ceil(P.hp)} / ${P.maxHp}`);
  $('xpFill').style.width = (P.xp / xpNeed(P.level) * 100) + '%';
  setText('pName', `${P.name} — ${hero().title}`); setText('lvl', 'Lv ' + P.level); { const hr = (sunAngle(dayPhase()) / (Math.PI * 2) * 24 + 6) % 24; setText('clock', (nightF > 0.6 ? '☾ ' : '☀ ') + String(hr | 0).padStart(2, '0') + ':' + String((hr % 1) * 60 | 0).padStart(2, '0')); } setText('coins', '● ' + P.coins); setText('pots', '✚ ' + P.potions);
  const s = quest[P.step];
  setText('questText', s ? s.text + (s.type === 'kill' ? ` (${P.kc}/${s.n})` : '') : 'The dimensions are whole again. Explore freely!');
  const ab = hero().ability, cd = Math.max(0, P.abilCd);
  setText('tAbil', cd > 0 ? Math.ceil(cd) + 's' : 'SKILL'); $('tAbil').style.opacity = cd > 0 ? 0.5 : 1;
  setText('tPot', 'HEAL\n' + P.potions);
  if (!isTouch) setText('deskInfo', `R  ${ab.name}: ${cd > 0 ? Math.ceil(cd) + 's' : 'ready'}   ·   Q  potion (${P.potions})   ·   E  interact   ·   M  map   ·   Esc  menu`);
  let boss = null; for (const m of mobs) if (m.boss && m.pos.distanceTo(P.pos) < 60) boss = m;
  show('bossbar', !!boss); if (boss) { setText('bossName', boss.name); $('bossFill').style.width = clamp(boss.hp / boss.maxHp * 100, 0, 100) + '%'; }
  let ph = '';
  for (const o of others.values()) ph += `<div class="pm${o.down ? ' down' : ''}">${o.down ? '✖ ' : ''}${escapeHtml(o.name || '')} · Lv ${o.lv || 1}<div class="bar"><i style="width:${clamp((o.hp || 0) / (o.mh || 1) * 100, 0, 100)}%"></i></div></div>`;
  if (hudCache.party !== ph) { hudCache.party = ph; $('party').innerHTML = ph; }
  curInteract = modal || P.down ? null : interactables();
  show('prompt', !!curInteract && !isTouch); show('tUse', !!curInteract && isTouch);
  if (curInteract) { setText('prompt', (isTouch ? '' : '[E] ') + curInteract.label); setText('tUse', curInteract.short); }
  if (bannerT > 0) { bannerT -= 0.016; if (bannerT <= 0) $('banner').style.opacity = 0; }
}
const escapeHtml = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// ------------------------------------------------------------ atmosphere, day & night
// The clock comes from real time, so everyone in a party sees the same sun and moon.
const DAY_LEN = 720; // seconds for a full day
function dayPhase() { return ((Date.now() / 1000 + dayOffset) % DAY_LEN) / DAY_LEN; } // 0 = sunrise
let dayOffset = 0, nightF = 0, wasNight = false;
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const skyT = new THREE.Color(), lightCur = { v: 1 }, duskC = new THREE.Color(1.0, 0.55, 0.3), nightC = new THREE.Color(0.006, 0.01, 0.035);
const sky = new THREE.Group(); scene.add(sky);
const sunM = new THREE.Mesh(new THREE.BoxGeometry(26, 26, 1), new THREE.MeshBasicMaterial({ color: 0xfff2b0, fog: false }));
const moonM = new THREE.Mesh(new THREE.BoxGeometry(18, 18, 1), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, fog: false }));
const starGeo = new THREE.BufferGeometry();
{ const a = []; for (let i = 0; i < 260; i++) { const u = Math.random() * Math.PI * 2, v = Math.random() * 0.95 + 0.05, r = 300; a.push(Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r); } starGeo.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); }
const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
sky.add(sunM, moonM, stars);
const sunAngle = (ph) => (ph < 0.65 ? ph / 0.65 * Math.PI : Math.PI + (ph - 0.65) / 0.35 * Math.PI);
function updateSky(dt, x = P.pos.x, z = P.pos.z) {
  const zn = world.zoneAt(x, z);
  if (zn !== curZone) { curZone = zn; if (mode === 'play') banner(ZONE_INFO[zn].name, zn === 0 ? 'A peaceful land of meadows and rivers' : 'Monsters here are stronger'); }
  const ph = dayPhase(); // 0 sunrise .. 0.5 sunset .. 1
  nightF = sm(0.62, 0.69, ph) * (1 - sm(0.94, 1, ph));
  const dusk = Math.max(0, 1 - Math.abs(ph - 0.65) / 0.06, 1 - Math.min(ph, 1 - ph) / 0.05);
  const zi = ZONE_INFO[curZone]; skyT.setRGB(zi.sky[0], zi.sky[1], zi.sky[2]);
  skyT.lerp(duskC, dusk * 0.55).lerp(nightC, nightF * 0.96);
  scene.background.lerp(skyT, Math.min(1, dt * 1.5)); scene.fog.color.copy(scene.background);
  const L = zi.light * (1 - 0.78 * nightF);
  lightCur.v += (L - lightCur.v) * Math.min(1, dt * 1.5);
  world.matSolid.color.setRGB(lightCur.v * (1 + dusk * 0.06), lightCur.v, lightCur.v * (1 + nightF * 0.25));
  world.matWater.color.copy(world.matSolid.color);
  amb.intensity = 1.5 * (0.35 + 0.65 * lightCur.v); sun.intensity = 1.5 * lightCur.v;
  // sun, moon and stars ride with the camera
  sky.position.copy(camera.position);
  const ang = sunAngle(ph);
  sunM.position.set(Math.cos(ang) * 320, Math.sin(ang) * 320, 60); sunM.lookAt(sky.position);
  moonM.position.set(-Math.cos(ang) * 320, -Math.sin(ang) * 320, -60); moonM.lookAt(sky.position);
  sunM.visible = sunM.position.y > -30; moonM.visible = moonM.position.y > -30;
  stars.material.opacity = nightF * (curZone === 8 ? 0.4 : 0.95); stars.rotation.y = ang * 0.2;
  const night = nightF > 0.6;
  if (night !== wasNight) { wasNight = night; if (mode === 'play') toast(night ? 'Night falls — more monsters prowl, but they give bonus XP' : 'The sun rises — the land grows calmer', night ? '#b8c8ff' : '#ffe08a'); }
}

// ------------------------------------------------------------ title, hero select, cutscenes
let pendingMode = null; // {solo|host|join, code}
function showTitle() {
  mode = 'title'; show('title'); show('loading', false);
  const s = loadSave();
  $('pname').value = store.get('aod_name') || (s && s.name) || '';
  const info = $('saveInfo'); info.innerHTML = '';
  if (s) {
    info.append(`Saved adventure: ${HEROES[s.hero].name}, level ${s.level} — it continues when you play.`);
    const a = document.createElement('a'); a.textContent = 'Start over'; let armed = false;
    a.addEventListener('click', () => { if (!armed) { armed = true; a.textContent = 'Tap again to erase the save'; return; } store.del(SAVE_KEY); showTitle(); });
    info.append(a);
  } else info.textContent = 'A new adventure begins with the story of Abigail and Austin.';
}
async function startFromTitle(kind) {
  audioInit(); if (isTouch) goFullscreen(false);
  const name = ($('pname').value || '').trim().slice(0, 12);
  store.set('aod_name', name);
  const code = ($('pcode').value || '').trim().toUpperCase();
  if (kind === 'join' && code.length !== 4) { $('titleMsg').textContent = 'Enter the 4-letter party code your friend shared.'; return; }
  pendingMode = { kind, code }; $('titleMsg').textContent = '';
  const s = loadSave();
  show('title', false);
  if (s) { applySave(s); P.name = name || HEROES[s.hero].name; setHero(s.hero); P.hp = clamp(s.hp, 1, P.maxHp); beginPlay(false); }
  else startCut(kind === 'solo' ? introSlides() : partyIntroSlides(), () => showSelect());
}
$('bSolo').addEventListener('click', () => startFromTitle('solo'));
$('bHost').addEventListener('click', () => startFromTitle('host'));
$('bJoin').addEventListener('click', () => startFromTitle('join'));

let selHero = 'austin';
function showSelect() {
  mode = 'select'; show('select');
  const grid = $('heroGrid'); grid.innerHTML = '';
  for (const k of HERO_ORDER) {
    const c = document.createElement('div'); c.className = 'hcard' + (k === selHero ? ' sel' : ''); c.dataset.k = k;
    const im = document.createElement('img'); im.src = portraits[k]; im.alt = HEROES[k].name;
    const sp = document.createElement('span'); sp.textContent = HEROES[k].name;
    c.append(im, sp); c.addEventListener('click', () => { selHero = k; sfx.ui(); showSelect(); }); grid.append(c);
  }
  const h = HEROES[selHero], info = $('heroInfo'); info.innerHTML = '';
  const add = (tag, txt, cls) => { const e = document.createElement(tag); e.textContent = txt; if (cls) e.className = cls; info.append(e); return e; };
  add('h3', h.name); add('div', `${h.title} · ${h.role}`, 't'); add('div', h.blurb);
  const w = add('div', ''); w.innerHTML = `<b>Weapon:</b> ${h.weapon}`;
  const a = add('div', ''); a.innerHTML = `<b>Skill — ${h.ability.name}:</b> ${h.ability.desc}`;
  const b = add('button', `Play as ${h.name}`); b.addEventListener('click', () => { show('select', false); newGame(selHero); });
}
function newGame(k) {
  Object.assign(P, { level: 1, xp: 0, coins: 0, potions: 2, wTier: 0, aTier: 0, blocks: {}, slot: 0, respawn: 0, ways: [0], chests: {}, step: 0, kc: 0, ended: false, kills: 0, playTime: 0 });
  P.name = (store.get('aod_name') || '').trim() || HEROES[k].name;
  setHero(k); P.hp = P.maxHp; P.yaw = 0; P.pitch = -0.15;
  P.pos.set(world.spawn[0], world.spawn[1], world.spawn[2]);
  beginPlay(true);
}
async function beginPlay(fresh) {
  show('loading'); $('loading').textContent = 'Entering the dimensions…';
  if (pendingMode && pendingMode.kind !== 'solo') {
    let err = null;
    if (pendingMode.kind === 'host') { for (let i = 0; i < 4; i++) { err = await net.start(Net.code(), true, null); if (err !== 'exists') break; } }
    else err = await net.start(pendingMode.code, false, null);
    if (err) {
      toast({ offline: 'Party server not reachable — playing solo.', noroom: 'No party with that code — playing solo.', full: 'That party is full (4 heroes) — playing solo.' }[err] || 'Could not join — playing solo.', '#ffb0a0');
    } else { show('roomTag'); $('roomTag').textContent = 'Party ' + net.room; toast(pendingMode.kind === 'host' ? `Party created! Share code ${net.room} with up to 3 friends.` : `Joined party ${net.room}`, '#9fe0ff'); }
  }
  teleport(P.pos.x, P.pos.y, P.pos.z);
  mode = 'play'; modal = null; show('hud'); show('touch', isTouch); show('loading', false); show('downed', false);
  drawShards(); hotbarKey = ''; drawHotbar(); curZone = -1; P.safeT = 3; P.down = false;
  if (fresh) { flash(); say('Adventure of Dimensions', net.on
      ? [`${P.name} follows the Beacon's light to the fountain of Valley Village, where the party is gathering.`, 'Elder Rowan called you all here. Find him in the stone hall — and stay close to your friends: you share quests, rewards and danger.']
      : [`${P.name} tumbles out of the light and lands in soft grass, beside a village fountain.`, 'This is the Dimension of Valley. Someone here must know what is going on... look for the village elder.']); }
  saveGame();
}

let cut = null;
function startCut(slides, done) { mode = 'cut'; cut = { slides, i: -1, done, t: 0 }; show('cut'); show('hud', false); show('touch', false); $('endStats').textContent = ''; cutNext(); }
function cutNext() {
  if (!cut) return; audioInit(); sfx.ui();
  cut.i++;
  if (cut.i >= cut.slides.length) { cutEnd(); return; }
  const s = cut.slides[cut.i]; $('cutText').textContent = s.text;
  if (s.cam === 'flash') flash();
  if (s.end) { const m = Math.round(P.playTime / 60); $('endStats').textContent = `${P.name} · level ${P.level} · ${P.kills} monsters defeated · ${m} minutes played`; $('bCutNext').textContent = 'Keep exploring'; show('bCutSkip', false); }
  else { $('bCutNext').textContent = 'Next ▶'; show('bCutSkip'); }
}
function cutEnd() { const d = cut.done; cut = null; show('cut', false); d(); }
$('bCutNext').addEventListener('click', cutNext);
$('bCutSkip').addEventListener('click', cutEnd);
function startEnding() {
  closeModal(); exitLock();
  startCut(endingSlides(net.on || others.size > 0), () => { mode = 'play'; show('hud'); show('touch', isTouch); const w = world.waystones[0]; teleport(w.x + 1.5, w.y, w.z + 0.5); toast('The world is at peace. Keep exploring with your friends!', '#ffd75e'); saveGame(); });
}

// ------------------------------------------------------------ main loop
let last = performance.now(), netRev = 0, miniT = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.033, (now - last) / 1000); last = now; time += dt;
  if (mapRow < 160) mapStep(mode === 'play' ? 1 : 3);

  if (mode === 'boot' || mode === 'title' || mode === 'select' || mode === 'cut') {
    let fx = 320, fz = 340, fy = 28;
    const cc = mode === 'cut' && cut ? cut.slides[cut.i].cam : '';
    if (cc.startsWith('zone')) { const zn = ZONES[+cc.slice(4)], st = zn.altar && +cc.slice(4) !== 0 ? zn.altarSite : zn.campSite; fx = st.x; fz = st.z; fy = st.h + 2; }
    const left = world.update(fx, fz, mode === 'boot' ? 3 : 2);
    if (mode === 'boot') { $('loading').textContent = `Building the world… ${Math.max(0, 100 - left)}%`; if (left === 0) showTitle(); }
    let useRoom = false;
    if (mode === 'cut' && cut) { cut.t += dt; useRoom = room.apply(cut.slides[cut.i].cam, cut.t); }
    if (useRoom) { renderer.render(room.scene, room.camera); return; }
    const a = time * 0.07; camera.position.set(fx + Math.sin(a) * 46, fy + 24, fz + Math.cos(a) * 46); camera.lookAt(fx, fy, fz);
    updateSky(dt, fx, fz);
    if (P.model) P.model.visible = false;
    updateFx(dt); renderer.render(scene, camera); return;
  }

  // ---- play
  updatePlayer(dt);
  spawnMobs(dt);
  for (const m of mobs.slice()) updateMob(m, dt);
  updateProjs(dt); updateFx(dt); updateOthers(dt);
  if (net.on && net.rev !== netRev) { netRev = net.rev; syncPeers(); }
  if (net.on && net.fail > 25) { net.on = false; toast('Lost connection to the party — continuing solo', '#ffb0a0'); show('roomTag', false); for (const o of others.values()) if (o.model) scene.remove(o.model); others.clear(); for (const m of mobs.slice()) if (!m.mine) removeMob(m); }
  world.update(P.pos.x, P.pos.z, 1);
  music(dt);

  // hero model
  const M = P.model; M.visible = !P.fp;
  M.position.copy(P.pos); M.rotation.y = P.yaw + Math.PI; M.rotation.x = P.down ? -1.4 : 0; if (P.down) M.position.y += 0.3;
  animateHumanoid(M, P.walkT, P.moving && !P.down, P.atkT, !P.onGround && !P.inFluid);
  if (P.hurtT > 0) M.visible = M.visible && Math.sin(time * 50) > 0;
  // npcs: twins only stand in the village when nobody plays them
  const used = new Set([P.hero]); for (const o of others.values()) used.add(o.hero);
  twinA.model.visible = !used.has('austin'); twinG.model.visible = !used.has('abigail');
  // jewel
  const js = quest[P.step]; const showJ = !!js && js.type === 'jewel';
  if (showJ && !jewel) { jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.7), new THREE.MeshBasicMaterial({ color: 0xff70e0 })); const a = world.altars[8]; jewel.position.set(a.x, a.y + 4, a.z); scene.add(jewel); }
  if (jewel) { jewel.visible = showJ; jewel.rotation.y = time * 2; jewel.position.y = world.altars[8].y + 4 + Math.sin(time * 2) * 0.3; }
  updateCamera(); updateSky(dt);
  // block outline
  const sl = slots()[P.slot]; let tb = null;
  if (sl && sl.kind !== 'weapon' && !modal) tb = targetBlock();
  outline.visible = !!tb; if (tb) outline.position.set(tb.x + 0.5, tb.y + 0.5, tb.z + 0.5);
  updateHud(); updateFloats(dt); drawHotbar();
  miniT -= dt; if (miniT <= 0) { miniT = 0.12; drawMini(); }
  input.actEdge = false; input.jumpEdge = false;
  renderer.render(scene, camera);
}

// network runs on a timer so the party stays alive even while the tab is in the background
setInterval(() => { if (mode === 'play') net.tick(1, netState, onNetEvents); }, 200);
buildNpcs();
window.AOD = { setPhase(ph) { dayOffset += (ph - dayPhase()) * DAY_LEN; }, P, world, mobs, net, quest, others, advance, teleport, summonBoss, get mode() { return mode; }, get modal() { return modal; } };
requestAnimationFrame(frame);
