// Adventure of Dimensions — the Castle Fair (World v6 phase 5, docs/WORLD_V6.md 7 / 18).
//   Starwheel   a Ferris wheel on the fair plaza: 10 gondolas, one turn every 90 s on the wall clock (every hero sees
//               the same angle), board at the gate, sit like on a mount, no fighting; party members share a gondola.
//   Carousel    free ride on a pony, slime or drake that bobs up and down; a music-box waltz plays near it.
//   Booths      five little games (js/minigames/<id>.js) that win Fair Tickets (rules in js/fairdata.js).
//   Prize Booth the Fair Keeper swaps tickets for hats, balloons, plushies, emotes, photo frames, treats, fireworks.
//   Emotes      the emote wheel (key 7, or the smile button in the city): wave, cheer, dance, sit, high five, bow (+ prizes).
// The fairground's voxels come from js/world/fairground.js (world.fair = where everything is). This file builds the
// moving models: one shared vertex-colour material (glow and bobbing in the shader), 5 draw calls in all, updated only
// when the camera is near. main.js talks to it through one-line hooks (see the Fair constructor's host object).
// Network: my player state carries ride [kind, index, seat], em [emote, seq] and fh (held prize); fireworks and the bell
// are 'fair' events.
import * as THREE from 'three';
import * as D from './data.js';
import * as R from './rpg.js';
import * as MD from './models.js';
import * as FD from './fairdata.js';
import { Music } from './music.js';
import hoop from './minigames/hoop.js';
import gallery from './minigames/gallery.js';
import pond from './minigames/pond.js';
import derby from './minigames/derby.js';
import bell from './minigames/bell.js';

const GAME_JS = { hoop, gallery, pond, derby, bell };
const TAU = Math.PI * 2, clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const WHEEL_TURN = 90, WHEEL_R = 11.5, GONDOLAS = 10, CAROUSEL_TURN = 24, ANIMALS = 8, ANIMAL_R = 3.4;
const SIT_DROP = 0.17;  // a sitting hero's hips are this far above the model's feet point (mounted pose)
const NEAR = 170;       // animate the rides only when the camera is this close
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (p, ...k) => { for (const c of k) if (c != null && c !== false) p.append(c); return p; };
const btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
const num = (v, d = 0) => (Number.isFinite(+v) ? +v : d);

// the Fair Keeper (an NPC spot from js/world/fairground.js; main.js builds NPCs that have a name)
if (!D.NPC_NAMES.fairkeeper) D.NPC_NAMES.fairkeeper = 'Fair Keeper Wren';

// ------------------------------------------------------------------ the carousel's music-box waltz (js/music.js track)
{
  const T = Music._data && Music._data.T;
  const m = (i, s, o) => Object.assign({ i, m: s }, o), a = (i, s, o) => Object.assign({ i, a: s }, o), c = (i, o) => Object.assign({ i, c: 1 }, o);
  const W1 = "5 - 3 | 5 - 1' | 7 6 5 | 6 - - | 4 - 2 | 4 - 7 | 6 5 4 | 3 - - | 5 - 3 | 5 - 1' | 2' 1' 7 | 6 - 4 | 5 4 3 | 2 - 5, | 1 - 3 | 1 - -";
  const W2 = "3' - 2' | 1' - 5 | 6 - 1' | 5 - - | 4 - 6 | 5 - 3 | 2 3 4 | 5 - - | 3' - 2' | 1' - 5 | 6 1' 2' | 3' - 1' | 7 - 5 | 2' - 7 | 1' - - | 1' - -";
  const CH1 = '1 | 1 | 5 | 4 | 2 | 5 | 2 5 | 1 | 1 | 1 | 5 | 4 | 1 | 5 | 1 | 1', CH2 = '1 | 1 | 4 | 1 | 4 | 1 | 5 | 5 | 1 | 1 | 4 | 1 | 5 | 5 | 1 | 1';
  if (T && !T.fair) T.fair = { key: 67, sc: 'maj', bpm: 138, bar: 12, s: [
    { bars: 16, ch: CH1, p: [m('mbox', W1, { d: 4, o: 1 }), a('bass', '0 - - - - - - - - - - -', { r: 43, v: 0.5 }), a('pizz', '. . . . 2 . . . 2 . . .', { r: 55, v: 0.5 }), m('glock', W1, { d: 4, o: 1, v: 0.25, alt: 2 }), c('warm', { v: 0.3, r: 55 })] },
    { bars: 16, ch: CH2, p: [m('mbox', W2, { d: 4, o: 1 }), m('flute', W2, { d: 4, v: 0.35 }), a('bass', '0 - - - - - - - - - - -', { r: 43, v: 0.5 }), a('pizz', '. . . . 2 . . . 2 . . .', { r: 55, v: 0.5 }), c('warm', { v: 0.3, r: 55 })] },
  ] };
}

// ------------------------------------------------------------------ geometry: boxes merged into one vertex-colour mesh
// aFx = (glow, bob amount, bob phase): glowing bulbs light up at night; carousel animals bob in the vertex shader
class GeoBuilder {
  constructor() { this.p = []; this.n = []; this.c = []; this.f = []; this.i = []; this._c = new THREE.Color(); }
  geo(g, col, fx = [0, 0, 0], colorAt) {
    const base = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, n = P.count;
    for (let k = 0; k < n; k++) {
      this.p.push(P.getX(k), P.getY(k), P.getZ(k)); this.n.push(N.getX(k), N.getY(k), N.getZ(k));
      this._c.set(colorAt ? colorAt(k) : col); this.c.push(this._c.r, this._c.g, this._c.b); this.f.push(fx[0], fx[1], fx[2]);
    }
    if (g.index) for (const x of g.index.array) this.i.push(base + x); else for (let k = 0; k < n; k++) this.i.push(base + k);
    g.dispose(); return this;
  }
  // a box of size w h d, centred at (x y z), turned by (rx ry rz), then moved by the optional matrix m
  box(w, h, d, col, x, y, z, rx = 0, ry = 0, rz = 0, fx, m) {
    const g = new THREE.BoxGeometry(w, h, d); _m.makeRotationFromEuler(_e.set(rx, ry, rz)).setPosition(x, y, z); g.applyMatrix4(_m); if (m) g.applyMatrix4(m);
    return this.geo(g, col, fx);
  }
  // a beam from a to b (thickness t)
  beam(a, b, t, col, fx, m) {
    const d = _v.subVectors(b, a), L = d.length(), g = new THREE.BoxGeometry(t, L, t);
    _q.setFromUnitVectors(_up, d.normalize()); _m.compose(_v2.addVectors(a, b).multiplyScalar(0.5), _q, _s1); g.applyMatrix4(_m); if (m) g.applyMatrix4(m);
    return this.geo(g, col, fx);
  }
  get tris() { return this.i.length / 3; }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('aFx', new THREE.Float32BufferAttribute(this.f, 3));
    g.setIndex(this.p.length / 3 > 65535 ? new THREE.Uint32BufferAttribute(this.i, 1) : new THREE.Uint16BufferAttribute(this.i, 1));
    g.computeBoundingSphere(); return g;
  }
}
const _m = new THREE.Matrix4(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _s1 = new THREE.Vector3(1, 1, 1), _up = new THREE.Vector3(0, 1, 0);
const V = (x, y, z) => new THREE.Vector3(x, y, z);

function fairMaterial(U) {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true });
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uGlow = U.uGlow;
    sh.vertexShader = 'attribute vec3 aFx;\nuniform float uTime;\nvarying float vGlow;\n' + sh.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\n  transformed.y += sin(uTime * 2.2 + aFx.z) * aFx.y;\n  vGlow = aFx.x;');
    sh.fragmentShader = 'uniform float uGlow;\nvarying float vGlow;\n' + sh.fragmentShader.replace('#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * vGlow * uGlow;');
  };
  mat.customProgramCacheKey = () => 'aodfair1';
  return mat;
}

// ------------------------------------------------------------------ the models
const BULB = [1, 0, 0], GOLD = 0xf2c230, WHITE = 0xfff6ea;
// the Starwheel's turning part, in the wheel's own frame (hub at 0, wheel in the x-y plane, axle along z)
function wheelRotor() {
  const b = new GeoBuilder(), R = WHEEL_R, RIM = 16, cols = [0xe2504a, WHITE];
  for (const z of [-1.5, 1.5]) {
    for (let k = 0; k < RIM; k++) {
      const a = (k + 0.5) / RIM * TAU, L = 2 * R * Math.sin(Math.PI / RIM) * 1.04;
      b.box(0.34, L, 0.34, cols[k % 2], Math.cos(a) * R, Math.sin(a) * R, z, 0, 0, a);
    }
    for (let k = 0; k < GONDOLAS; k++) {
      const a = k / GONDOLAS * TAU; b.beam(V(0, 0, z), V(Math.cos(a) * R, Math.sin(a) * R, z), 0.2, 0xd8dce8);
      b.box(0.3, 0.3, 0.3, [0xffd75e, 0xff8ad8, 0x9fe0ff, 0x7fe37f, 0xffb347][k % 5], Math.cos(a + Math.PI / GONDOLAS) * (R + 0.3), Math.sin(a + Math.PI / GONDOLAS) * (R + 0.3), z, 0, 0, 0, BULB);
    }
  }
  for (let k = 0; k < GONDOLAS; k++) { const a = k / GONDOLAS * TAU; b.box(0.18, 0.18, 3.3, 0xb8c0d0, Math.cos(a) * R, Math.sin(a) * R, 0); }
  b.box(1.4, 1.4, 3.6, GOLD, 0, 0, 0); b.box(2.4, 2.4, 0.3, 0xe2504a, 0, 0, -1.7, 0, 0, Math.PI / 4); b.box(2.4, 2.4, 0.3, 0xe2504a, 0, 0, 1.7, 0, 0, Math.PI / 4);
  return b;
}
// one gondola (instanced): pivot at the top, colours multiplied by the instance colour
function gondolaGeo() {
  const b = new GeoBuilder();
  b.box(1.9, 0.16, 2.7, 0xffffff, 0, -0.32, 0);                                  // roof
  b.box(0.1, 1.9, 0.1, 0xdcdcdc, 0, -1.25, -1.25); b.box(0.1, 1.9, 0.1, 0xdcdcdc, 0, -1.25, 1.25); // hangers
  b.box(1.9, 0.16, 2.7, 0xb0b0b0, 0, -2.25, 0);                                  // floor
  b.box(0.42, 0.36, 2.3, 0xffffff, -0.64, -1.93, 0); b.box(0.42, 0.36, 2.3, 0xffffff, 0.64, -1.93, 0); // benches
  return b;
}
const GONDOLA_COL = [0xe2504a, 0xffd75e, 0x4cc0ff, 0x7fe37f, 0xff8ad8, 0xb48cff, 0xffb347, 0x6cd9c8, 0xf4f4ff, 0xc8925a];
// gondola seats (pivot frame): x, z, facing yaw
const SEATS = [[-0.62, -0.6, -Math.PI / 2], [-0.62, 0.6, -Math.PI / 2], [0.62, -0.6, Math.PI / 2], [0.62, 0.6, Math.PI / 2]];
const SEAT_TOP = -1.75;
// carousel rides (in a slot frame: the animal stands at (ANIMAL_R, 0, 0) and faces -z)
function animal(b, kind, col, ph) {
  const m = new THREE.Matrix4(), B = (w, h, d, c, x, y, z, rx = 0, ry = 0, rz = 0, glow = 0) => b.box(w, h, d, c, x + ANIMAL_R, y, z, rx, ry, rz, [glow, 0.22, ph], m);
  const sad = 0xe2504a, trim = GOLD;
  if (kind === 'pony') {
    B(0.5, 0.5, 1.15, col, 0, 1.0, 0); B(0.3, 0.55, 0.3, col, 0, 1.38, -0.5, -0.5); B(0.3, 0.32, 0.55, col, 0, 1.62, -0.72, 0.25);
    B(0.12, 0.2, 0.12, col, -0.1, 1.85, -0.6); B(0.12, 0.2, 0.12, col, 0.1, 1.85, -0.6); B(0.08, 0.5, 0.3, trim, 0, 1.55, -0.38, -0.5);
    for (const [x, z, r] of [[-0.15, -0.42, -0.5], [0.15, -0.42, -0.5], [-0.15, 0.42, 0.5], [0.15, 0.42, 0.5]]) B(0.13, 0.6, 0.13, col, x, 0.6, z, r);
    B(0.1, 0.5, 0.12, trim, 0, 0.95, 0.65, 0.6); B(0.56, 0.08, 0.5, sad, 0, 1.28, 0.05);
  } else if (kind === 'slime') {
    B(0.95, 0.65, 1.0, col, 0, 0.95, 0); B(0.7, 0.2, 0.75, col, 0, 1.35, 0); B(0.16, 0.2, 0.05, 0xffffff, -0.18, 1.1, -0.51); B(0.16, 0.2, 0.05, 0xffffff, 0.18, 1.1, -0.51);
    B(0.08, 0.1, 0.05, 0x10131f, -0.18, 1.08, -0.53); B(0.08, 0.1, 0.05, 0x10131f, 0.18, 1.08, -0.53); B(0.6, 0.08, 0.55, sad, 0, 1.46, 0.05); B(0.3, 0.06, 0.05, 0x10131f, 0, 0.88, -0.51);
  } else { // drake
    B(0.5, 0.5, 1.1, col, 0, 1.0, 0); B(0.28, 0.5, 0.28, col, 0, 1.4, -0.5, -0.4); B(0.3, 0.28, 0.5, col, 0, 1.66, -0.72, 0.15);
    B(0.06, 0.25, 0.06, trim, -0.1, 1.86, -0.62, 0.5); B(0.06, 0.25, 0.06, trim, 0.1, 1.86, -0.62, 0.5);
    B(0.7, 0.06, 0.45, trim, -0.5, 1.25, 0.05, 0, 0, 0.45); B(0.7, 0.06, 0.45, trim, 0.5, 1.25, 0.05, 0, 0, -0.45);
    B(0.16, 0.16, 0.7, col, 0, 0.9, 0.75, 0.4); B(0.16, 0.5, 0.16, col, -0.15, 0.55, -0.3); B(0.16, 0.5, 0.16, col, 0.15, 0.55, -0.3); B(0.16, 0.5, 0.16, col, -0.15, 0.55, 0.32); B(0.16, 0.5, 0.16, col, 0.15, 0.55, 0.32);
    B(0.56, 0.08, 0.5, sad, 0, 1.28, 0.05);
  }
  return m;
}
const ANIMAL_KIND = ['pony', 'slime', 'drake', 'pony', 'slime', 'pony', 'drake', 'slime'];
const ANIMAL_COL = [0xfff6ea, 0x6cd96c, 0xe2504a, 0x8a5a3a, 0x9fe0ff, 0xc8a0ff, 0x4cc0ff, 0xffd75e];
const ANIMAL_SEAT = { pony: 1.32, slime: 1.5, drake: 1.32 };
function carouselRotor() {
  const b = new GeoBuilder(), cyl = (g, colorAt, fx) => b.geo(g, 0, fx, colorAt);
  // platform, poles, animals, the striped canopy with its bulbs (all turn together)
  b.geo(new THREE.CylinderGeometry(4.75, 4.75, 0.25, 24).translate(0, 0.125, 0), 0xd8c8a8);
  for (let k = 0; k < ANIMALS; k++) {
    const ang = k / ANIMALS * TAU, rot = new THREE.Matrix4().makeRotationY(ang);
    b.box(0.08, 3.5, 0.08, GOLD, ANIMAL_R, 2.0, -0.42, 0, 0, 0, [0.15, 0, 0], rot);
    const m0 = b.i.length; animal(b, ANIMAL_KIND[k], ANIMAL_COL[k], k * 0.8);
    // turn the animal's vertices into slot k (they were added at slot 0)
    const used = new Set(); for (let j = m0; j < b.i.length; j++) used.add(b.i[j]);
    for (const vi of used) { _v.set(b.p[vi * 3], b.p[vi * 3 + 1], b.p[vi * 3 + 2]).applyMatrix4(rot); b.p[vi * 3] = _v.x; b.p[vi * 3 + 1] = _v.y; b.p[vi * 3 + 2] = _v.z; _v.set(b.n[vi * 3], b.n[vi * 3 + 1], b.n[vi * 3 + 2]).transformDirection(rot); b.n[vi * 3] = _v.x; b.n[vi * 3 + 1] = _v.y; b.n[vi * 3 + 2] = _v.z; }
  }
  { const g = new THREE.ConeGeometry(5.4, 1.6, 16, 1, true).translate(0, 4.65, 0).toNonIndexed(); cyl(g, (k) => (Math.floor(k / 6) % 2 ? 0xe2504a : WHITE)); }
  { const g = new THREE.CylinderGeometry(5.4, 5.4, 0.55, 16, 1, true).translate(0, 3.6, 0).toNonIndexed(); cyl(g, (k) => (Math.floor(k / 6) % 2 ? GOLD : 0x4cc0ff)); }
  for (let k = 0; k < 16; k++) { const a = (k + 0.5) / 16 * TAU; b.box(0.16, 0.16, 0.16, k % 2 ? 0xffd75e : 0xff8ad8, Math.cos(a) * 5.5, 3.3, Math.sin(a) * 5.5, 0, 0, 0, BULB); }
  b.box(0.5, 0.5, 0.5, GOLD, 0, 5.55, 0, 0, Math.PI / 4, 0, [0.4, 0, 0]);
  return b;
}
// the parts that do not move: the wheel's legs and axle, the carousel's column, benches, sign posts
function staticParts(F) {
  const b = new GeoBuilder(), W = F.wheelC, hub = W.y;
  for (const z of [-2.3, 2.3]) for (const s of [-1, 1]) b.beam(V(W.x, hub, W.z + z), V(W.x + s * 6.2, F.y, W.z + z * 1.5), 0.5, 0xc8ccd8);
  for (const z of [-2.3, 2.3]) b.box(12.8, 0.4, 0.5, 0x9aa0b0, W.x, F.y + 0.2, W.z + z * 1.5);
  b.box(0.6, 0.6, 5.4, 0x8a90a0, W.x, hub, W.z);
  const C = F.carC; b.geo(new THREE.CylinderGeometry(0.45, 0.55, 4.0, 8).translate(C.x, F.y + 2.0, C.z), 0xf4ead0);
  for (const bn of F.benches) {
    const m = new THREE.Matrix4().makeRotationY(bn.yaw).setPosition(bn.x + 0.5, bn.y, bn.z + 0.5);
    b.box(1.8, 0.12, 0.5, 0x9a6a36, 0, 0.45, 0, 0, 0, 0, undefined, m); b.box(1.8, 0.4, 0.1, 0x8a5a2a, 0, 0.75, 0.25, -0.15, 0, 0, undefined, m);
    for (const x of [-0.75, 0.75]) b.box(0.12, 0.45, 0.45, 0x3a3a44, x, 0.22, 0, 0, 0, 0, undefined, m);
  }
  const g = F.wheel.gate; for (const x of [-2.5, 3.5]) b.box(0.25, 3.0, 0.25, 0x9a6a36, F.x + x, F.y + 1.5, g.z + 1);
  return b;
}
// signboards: one quad each, one shared canvas texture (one draw call)
function signMesh(signs) {
  const cv = document.createElement('canvas'), H = 64; cv.width = 512; cv.height = H * 8; const g = cv.getContext('2d');
  const pos = [], uv = [], idx = [];
  signs.forEach(([t, x, y, z, nx, nz, w], k) => {
    const y0 = k * H; g.fillStyle = '#5a2a1a'; g.fillRect(0, y0, 512, H); g.fillStyle = '#ffd75e'; g.fillRect(4, y0 + 4, 504, H - 8); g.fillStyle = '#e2504a'; g.fillRect(10, y0 + 10, 492, H - 20);
    g.font = 'bold 38px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 6; g.strokeStyle = '#5a1a10'; g.strokeText(t, 256, y0 + H / 2 + 1); g.fillStyle = '#fff6c0'; g.fillText(t, 256, y0 + H / 2 + 1);
    const h = 0.8, tx = nz, tz = -nx, ox = x + nx * 0.03, oz = z + nz * 0.03, b = pos.length / 3;
    for (const [s, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { pos.push(ox + tx * s * w / 2, y + v * h / 2, oz + tz * s * w / 2); uv.push((s + 1) / 2, 1 - (y0 + (1 - (v + 1) / 2) * H) / cv.height); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
  });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); geo.computeBoundingSphere();
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ map: tex, side: THREE.DoubleSide }));
}
// held prizes: a balloon on a string or a plushie in the arms
function heldModel(id) {
  const p = FD.PRIZE_BY_ID[id]; if (!p) return null;
  const g = new THREE.Group(), col = new THREE.Color(p.color || '#ffffff'), M = (c) => new THREE.MeshLambertMaterial({ color: c });
  if (p.kind === 'balloon') {
    const ball = id === 'balloon_star' ? new THREE.Mesh(new THREE.OctahedronGeometry(0.34, 0), M(col)) : new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), M(col));
    ball.scale.y = id === 'balloon_star' ? 1 : 1.15; ball.position.y = 1.15;
    const str = new THREE.Mesh(new THREE.BoxGeometry(0.02, 1.0, 0.02), M(0xffffff)); str.position.y = 0.5;
    g.add(ball, str); if (id === 'balloon_slime') { const e = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.08, 0.02), M(0x10131f)); e.position.set(0, 1.2, 0.29); g.add(e); }
    g.position.set(-0.42, 1.0, 0.05); g.userData.balloon = true;
  } else {
    const b = new GeoBuilder();
    if (id === 'plush_slime') { b.box(0.36, 0.28, 0.3, p.color, 0, 0, 0); b.box(0.06, 0.08, 0.02, 0x10131f, -0.08, 0.03, 0.16); b.box(0.06, 0.08, 0.02, 0x10131f, 0.08, 0.03, 0.16); }
    else if (id === 'plush_pup') { b.box(0.3, 0.26, 0.26, p.color, 0, 0, 0); b.box(0.26, 0.22, 0.22, p.color, 0, 0.22, 0.04); b.box(0.06, 0.16, 0.1, 0x6a4420, -0.15, 0.2, 0.04); b.box(0.06, 0.16, 0.1, 0x6a4420, 0.15, 0.2, 0.04); b.box(0.07, 0.05, 0.02, 0x10131f, 0, 0.18, 0.16); }
    else { b.box(0.28, 0.26, 0.3, p.color, 0, 0, 0); b.box(0.22, 0.2, 0.24, p.color, 0, 0.22, 0.06); b.box(0.3, 0.04, 0.14, GOLD, -0.22, 0.08, -0.02, 0, 0, 0.4); b.box(0.3, 0.04, 0.14, GOLD, 0.22, 0.08, -0.02, 0, 0, -0.4); }
    const mat = new THREE.MeshLambertMaterial({ vertexColors: true }); g.add(new THREE.Mesh(b.build(), mat)); g.position.set(0, 1.0, 0.32);
  }
  g.userData.held = id; return g;
}

// ------------------------------------------------------------------ pixel sprites for the Bag / Prize Booth icons
const SPRITES = {
  balloon: ['......oooo......', '....oobbaaoo....', '...obbaaaaaco...', '...obaaaaaaco...', '..obaaaaaaaaco..', '..oaaaaaaaaaco..', '..oaaaaaaaacco..', '...oaaaaaacco...', '...occaaacco....', '....occccoo.....', '......ooo.......', '.......w........', '......w.........', '.......w........', '........w.......', '.......w........'],
  plush: ['................', '...oo......oo...', '..obao....obao..', '..oaaooooooaao..', '...oaaaaaaaao...', '..oaaaaaaaaaao..', '..oawoaaaaowao..', '..oaooaaaaooao..', '..oaaaaxxaaaao..', '..oaaaaaaaaaco..', '...oaaaaaaaco...', '..oaaaaaaaaaco..', '..oaaco..ocaao..', '..oaco....ocao..', '...oo......oo...', '................'],
  emote: ['................', '.....oooooo.....', '...ooggggggoo...', '..oggggggggggo..', '.ogggoggggogggo.', '.ogggoggggogggo.', 'oggggggggggggggo', 'oggggggggggggggo', 'oggoggggggggoggo', 'ogggoggggggogggo', '.ogggooooooogggo', '.oggggggggggggo.', '..oggggggggggo..', '...ooggggggoo...', '.....oooooo.....', '................'],
  frame: ['oooooooooooooooo', 'oaabaabaabaabaao', 'oaoooooooooooaao', 'oboyyyyyyyyyyobo', 'oaoyyyyyyywyyoao', 'oaoyyyyyywwwyoao', 'oboyyyyyyywyyobo', 'oaoyyeyyyyyyyoao', 'oaoyeeeyyyyyyoao', 'oboeeeeeyyeyyobo', 'oaoeeeeeeeeeeoao', 'oaoEEEEEEEEEEoao', 'oboooooooooooobo', 'oaabaabaabaabaao', 'oaabaabaabaabaao', 'oooooooooooooooo'],
  firework: ['.......x........', '...x...y...x....', '....y..y..y.....', '.....y.y.y......', '..xyy.....yyx...', '.....y.y.y......', '....y..y..y.....', '...x...y...x....', '.......x........', '.......oo.......', '......obao......', '......oaao......', '......obao......', '......oaco......', '......oaco......', '.......hh.......'],
  ticket: ['................', '................', '.oooooooooooooo.', '.oaaaaaoaaaaaao.', '.oabbbbobbbbbao.', 'oaabggbobggbbaao', 'oaabggbobggbbaao', '.oabbbbobbbbbao.', '.oaaaaaoaaaaaao.', 'oaacccco.ccccaao', '.oooooooooooooo.', '................', '................', '................', '................', '................'],
};

// ------------------------------------------------------------------ styles
const CSS = `
#fairGame { position: fixed; left: 50%; bottom: calc(10px + var(--sb, 0px)); transform: translateX(-50%); z-index: 24; width: min(440px, calc(100% - 24px)); padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 6px; pointer-events: auto; touch-action: manipulation; animation: afIn .18s ease-out; }
#fairGame.world { top: calc(8px + var(--st, 0px)); bottom: auto; }
#fairGame .fg-top { display: flex; align-items: center; gap: 8px; font-weight: 900; font-size: 15px; color: var(--gold); text-shadow: 0 2px 0 rgba(0,0,0,.5); }
#fairGame .fg-t { flex: 1; min-width: 0; } #fairGame .fg-hud { font-size: 14px; color: #fff; white-space: nowrap; }
#fairGame .fg-sub { font-size: 12px; color: var(--mute); font-weight: 700; } #fairGame .fg-sub:empty { display: none; }
#fairGame .fg-area canvas { display: block; width: 100%; height: auto; border-radius: 8px; border: 3px solid var(--line); background: #0d1c33; touch-action: none; }
#fairGame .fg-area:empty { display: none; }
#fairGame .fg-bar { position: relative; height: 26px; border-radius: 8px; border: 3px solid var(--line); background: linear-gradient(#173052, #0d1c33); overflow: hidden; }
#fairGame .fg-zone { position: absolute; top: 0; bottom: 0; background: linear-gradient(#7fe37f, #3f9a3f); box-shadow: 0 0 10px #7fe37f; }
#fairGame .fg-needle { position: absolute; top: -3px; bottom: -3px; width: 6px; margin-left: -3px; background: #fff; border-radius: 3px; box-shadow: 0 0 6px #fff, 0 0 0 2px #10131f; }
#fairGame .fg-bar.hit { animation: afHit .25s; } #fairGame .fg-bar.miss { animation: afMiss .3s; }
#fairGame .fg-acts { display: flex; gap: 8px; } #fairGame .fg-main { flex: 1; min-height: 54px; font-size: 20px; font-weight: 900; user-select: none; -webkit-user-select: none; } #fairGame .fg-stop { flex: none; min-height: 54px; min-width: 80px; }
#fairGame .fg-card { display: grid; gap: 4px; text-align: center; font-weight: 800; } #fairGame .fg-card .big { font-size: 26px; color: var(--gold); }
#fairGame .fg-card .tk { display: flex; flex-wrap: wrap; gap: 5px; justify-content: center; } #fairGame .fg-card .tk span { font-size: 12px; padding: 1px 8px; border-radius: 9px; background: #2a3360; }
#fairGame .fg-card .tk span.gold { background: #c8922a; color: #2a1a00; } #fairGame .fg-card .note { font-size: 12px; color: var(--mute); }
body.fairgame #touch, body.fairgame #actionBar, body.fairgame #skillbar, body.fairgame #hotbar { opacity: .15; pointer-events: none !important; }
body.fairgame #touch * { pointer-events: none !important; }
body.fairgame #quest { opacity: .12; } /* the quest card covered the Star Gallery's balloons on a computer */
body.touch #fairGame { left: auto; right: calc(8px + var(--sr, 0px)); transform: none; width: min(400px, 52vw); padding: 6px 8px 8px; gap: 5px; }
body.touch #fairGame .fg-main, body.touch #fairGame .fg-stop { min-height: 50px; }
body.touch #fairGame.world { width: min(330px, 44vw); }
#emoteWheel[hidden], #emoteBtn[hidden] { display: none !important; }
#emoteWheel { position: fixed; inset: 0; z-index: 26; display: grid; place-items: center; background: rgba(6,8,20,.35); pointer-events: auto; }
#emoteWheel .ew-ring { position: relative; width: min(300px, 66vmin); height: min(300px, 66vmin); border-radius: 50%; background: radial-gradient(circle, rgba(20,24,48,.92) 30%, rgba(20,24,48,.75)); border: 3px solid var(--line); box-shadow: 0 6px 30px rgba(0,0,0,.5); }
#emoteWheel .ew-b { position: absolute; width: 22%; height: 22%; margin: -11% 0 0 -11%; border-radius: 50%; display: grid; place-items: center; padding: 0; font-size: min(26px, 7vmin); line-height: 1; border: 3px solid var(--line); background: linear-gradient(#3a4680, #232a55); }
#emoteWheel .ew-b small { position: absolute; bottom: -16px; font-size: 10px; font-weight: 900; color: #fff; text-shadow: 0 1px 0 #000; white-space: nowrap; }
#emoteWheel .ew-mid { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); font-weight: 900; color: var(--gold); font-size: 13px; text-align: center; }
#emoteBtn { position: fixed; z-index: 15; right: calc(10px + var(--sr, 0px)); top: calc(50% - 26px); width: 44px; height: 44px; border-radius: 50%; padding: 0; font-size: 22px; line-height: 1; pointer-events: auto; opacity: .9; }
body:not(.touch) #emoteBtn { display: none; }
body.fairgame #emoteBtn { display: none; }
.res.tix { color: #ffe0f0; }
.pn-fair { display: grid; grid-template-rows: auto minmax(0, 1fr); gap: 8px; }
.pn-fair .fp-sum { display: flex; flex-wrap: wrap; gap: 6px 12px; align-items: center; font-weight: 800; font-size: 13px; }
.pn-fair .fp-sum .tix { font-size: 18px; color: var(--gold); }
.pn-fair .fp-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; align-content: start; }
.pn-fair .fp-cat { grid-column: 1 / -1; font-weight: 900; color: var(--gold); font-size: 13px; margin-top: 4px; }
.pn-fair .fp-card { display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; padding: 8px 6px; border-radius: 10px; background: rgba(6,8,20,.55); border: 2px solid #2a3360; }
.pn-fair .fp-card canvas { width: 40px; height: 40px; image-rendering: pixelated; }
.pn-fair .fp-card .nm { font-weight: 900; font-size: 13px; } .pn-fair .fp-card .ds { font-size: 11px; color: var(--mute); }
.pn-fair .fp-card .pr { font-weight: 900; color: #ffe0f0; font-size: 13px; } .pn-fair .fp-card.own { border-color: #3f9a3f; }
.pn-fair .fp-card button { min-height: 34px; font-size: 13px; padding: 0 12px; }
.pn-fair .fp-games { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 6px; }
.pn-fair .fp-game { font-size: 12px; padding: 6px 8px; border-radius: 8px; background: rgba(6,8,20,.45); border: 2px solid #2a3360; }
.pn-fair .fp-game b { color: var(--gold); }
#fairPhoto { position: fixed; inset: 0; z-index: 40; display: grid; place-items: center; background: rgba(6,8,20,.7); }
#fairPhoto .fph { display: grid; gap: 8px; padding: 10px; max-width: 92vw; } #fairPhoto img { max-width: 86vw; max-height: 66vh; border-radius: 6px; }
#fairPhoto .fph-acts { display: flex; gap: 8px; justify-content: center; }
`;

// ------------------------------------------------------------------ the Fair
export class Fair {
  // host: { P, world, scene, camera, renderer, fx, UI, isTouch, toast, say, openUI, closeModal, sfx, stinger, changed, night(),
  //         mode(), modal(), setModal(v), peers() (Map of other heroes), isMate(o), send(d), inCity(x, z), place(x, y, z), cev }
  constructor(H) {
    this.H = H; this.P = H.P; this.F = null; this.built = false; this.time = 0;
    this.U = { uTime: { value: 0 }, uGlow: { value: 0.3 } }; this.mat = null;
    this.ride = null;     // { k: 'w' | 'c' | 'b', i, s }
    this.emote = null;    // { id, t, seq }
    this.emSeq = 0; this.cur = null; this.view = null; this.heldK = ''; this.heldM = null; this.heldOn = null; this.hi5T = 0;
    if (!document.getElementById('fairCss')) { const st = document.createElement('style'); st.id = 'fairCss'; st.textContent = CSS; document.head.append(st); }
    if (H.UI.addSprites) H.UI.addSprites(SPRITES);
    if (H.UI.addPanel) H.UI.addPanel('fair', (body, o) => this.renderPrizes(body, o), () => ['Prize Booth', 'Castle Fair']);
    this.buildGameUI(); this.buildEmoteUI();
    window.addEventListener('keydown', (e) => this.key(e, true), true); window.addEventListener('keyup', (e) => this.key(e, false), true);
    for (const ev of ['pointerdown', 'mousedown', 'click']) window.addEventListener(ev, (e) => this.worldPointer(e), true);
  }
  get anchor() { return this.F; }
  near(r) { const F = this.F, P = this.P; return !!F && Math.abs(P.pos.x - F.x) < r && Math.abs(P.pos.z - F.z) < r; }

  // ---------------------------------------------------------------- building the models (once the world exists)
  build() {
    const w = this.H.world; if (this.built || !w || !w.fair) return; this.built = true;
    const F = this.F = w.fair, H = this.H;
    F.wheelC = V(F.wheel.x + 0.5, F.wheel.hub, F.wheel.z + 0.5); F.carC = V(F.carousel.x + 0.5, F.y, F.carousel.z + 0.5);
    this.mat = fairMaterial(this.U);
    const root = this.root = new THREE.Group(); root.name = 'castleFair';
    const rb = wheelRotor(), gb = gondolaGeo(), cb = carouselRotor(), sb = staticParts(F);
    this.tris = { wheel: rb.tris + gb.tris * GONDOLAS + 0, carousel: cb.tris, static: sb.tris, gondola: gb.tris };
    this.wheel = new THREE.Mesh(rb.build(), this.mat); this.wheel.position.copy(F.wheelC);
    this.gond = new THREE.InstancedMesh(gb.build(), this.mat, GONDOLAS); this.gond.frustumCulled = false;
    const c = new THREE.Color(); for (let k = 0; k < GONDOLAS; k++) this.gond.setColorAt(k, c.set(GONDOLA_COL[k]));
    this.car = new THREE.Mesh(cb.build(), this.mat); this.car.position.copy(F.carC);
    this.stat = new THREE.Mesh(sb.build(), this.mat);
    this.signs = signMesh(F.signs || []);
    root.add(this.wheel, this.gond, this.car, this.stat, this.signs);
    for (const m of [this.wheel, this.car, this.stat, this.signs]) { m.matrixAutoUpdate = m !== this.wheel && m !== this.car ? false : true; m.updateMatrix(); }
    H.scene.add(root); this.pose0();
  }
  // where the rides are right now (the same for every hero: the wall clock turns them)
  wheelAngle(now = Date.now()) { return (now / 1000 % WHEEL_TURN) / WHEEL_TURN * TAU; }
  carAngle(now = Date.now()) { return (now / 1000 % CAROUSEL_TURN) / CAROUSEL_TURN * TAU; }
  gondolaPos(k, out = new THREE.Vector3(), now) { const a = this.wheelAngle(now) + k / GONDOLAS * TAU, C = this.F.wheelC; return out.set(C.x + Math.cos(a) * WHEEL_R, C.y + Math.sin(a) * WHEEL_R, C.z); }
  pose0() {
    const now = Date.now(); this.wheel.rotation.z = this.wheelAngle(now); this.car.rotation.y = this.carAngle(now);
    const p = new THREE.Vector3();
    for (let k = 0; k < GONDOLAS; k++) { this.gondolaPos(k, p, now); _m.makeTranslation(p.x, p.y, p.z); this.gond.setMatrixAt(k, _m); }
    this.gond.instanceMatrix.needsUpdate = true;
  }
  // seat transform for a ride: -> { x, y, z, yaw } (y = where the sitter's feet point goes)
  seat(r, out = {}) {
    const F = this.F; if (!F || !r) return null;
    if (r.k === 'w') { const p = this.gondolaPos(r.i, _v2), s = SEATS[r.s & 3]; out.x = p.x + s[0]; out.y = p.y + SEAT_TOP - SIT_DROP; out.z = p.z + s[1]; out.yaw = s[2]; return out; }
    if (r.k === 'c') {
      const ang = this.carAngle() + r.i / ANIMALS * TAU, C = F.carC, kind = ANIMAL_KIND[r.i % ANIMALS];
      const lx = ANIMAL_R, lz = 0.12, ca = Math.cos(ang), sa = Math.sin(ang);
      out.x = C.x + lx * ca + lz * sa; out.z = C.z - lx * sa + lz * ca; out.yaw = ang;
      out.y = F.y + ANIMAL_SEAT[kind] - SIT_DROP + Math.sin(this.U.uTime.value * 2.2 + (r.i % ANIMALS) * 0.8) * 0.22; return out;
    }
    if (r.k === 'b') { const b = F.benches[r.i]; if (!b) return null; const sx = Math.cos(b.yaw), sz = -Math.sin(b.yaw); out.x = b.x + 0.5 + sx * (r.s ? 0.45 : -0.45); out.z = b.z + 0.5 + sz * (r.s ? 0.45 : -0.45); out.y = b.y + 0.51 - SIT_DROP; out.yaw = b.yaw; return out; }
    return null;
  }

  // ---------------------------------------------------------------- per frame
  update(dt) {
    const H = this.H; if (!this.built) this.build();
    if (this.emote) { this.emote.t += dt; const E = FD.EMOTE_BY_ID[this.emote.id]; if (!E.loop && this.emote.t > (this.emote.id === 'twirl' ? 1.3 : this.emote.id === 'victory' ? MD.VICTORY_DUR : 2.4)) this.emote = null; }
    if (!this.F) return;
    this.time += dt; this.U.uTime.value = this.time; this.U.uGlow.value = H.night() ? 1.1 : 0.3;
    const cam = H.camera.position, d = Math.hypot(cam.x - this.F.x, cam.z - this.F.z);
    this.root.visible = d < (H.world ? H.world.viewDist * 16 + 12 : 300); // only while the ground around it is really loaded
    if (d < NEAR) this.pose0();
    if (this.cur) {
      if (H.modal() !== 'fair' || H.mode() !== 'play') this.endGame(false);
      else if (this.cur.g && !this.cur.over && this.cur.g.update) this.cur.g.update(dt);
    }
    if (this.hi5T > 0) this.hi5T -= dt;
    if (this.emote && this.emote.id === 'hi5' && !this.emote.done) this.checkHi5();
    // first visit: one gentle optional fact from Quill
    if (!this.said && this.near(16) && H.mode() === 'play') { this.said = true; if (H.UI.tip) H.UI.tip('fair'); }
    const eb = this.ui && this.ui.emoteBtn; if (eb) { const on = H.mode() === 'play' && H.inCity(this.P.pos.x, this.P.pos.z); if (eb.hidden === on) eb.hidden = !on; }
  }
  get seated() { return !!this.ride; }
  // main's updatePlayer: keep a seated hero in the seat (returns true to skip walking). ml = how hard the stick is pushed
  hold(dt, ml) {
    const P = this.P;
    if (this.emote && ml > 0.15 && !this.ride) this.emote = null;
    if (!this.ride) return false;
    if (P.down || this.H.mode() !== 'play') { this.ride = null; return false; }
    if (ml > 0.3 && this.ride.k !== 'w' && !this.H.modal()) { this.stepOff(); return false; }
    const s = this.seat(this.ride, this._s || (this._s = {})); if (!s) { this.ride = null; return false; }
    P.pos.set(s.x, s.y, s.z); P.vel.set(0, 0, 0); P.onGround = true; P.moving = false; if (P.riding && this.H.dismount) this.H.dismount();
    return true;
  }
  // main's frame: after the hero is animated, sit / emote / carry
  pose(M, dt) {
    if (!M) return;
    if (this.ride) { const s = this.seat(this.ride, this._s || (this._s = {})); if (s) { M.position.set(s.x, s.y, s.z); M.rotation.y = s.yaw + Math.PI; } }
    applyPose(M, this.ride, this.emote, this.time);
    this.carry(M, this.P.fair && this.P.fair.held, this.time, 'me');
  }
  // the camera: pulled back on the Starwheel so you see the view; the Star Gallery looks into its booth
  cam(camera, look, camT, fwd) {
    if (this.view) { camera.position.copy(this.view.pos); look.copy(this.view.look); return; }
    if (this.ride && this.ride.k === 'w' && camT && fwd && !this.H.P.fp) { camera.position.set(camT.x - fwd.x * 8.5, camT.y - fwd.y * 8.5 + 0.6, camT.z - fwd.z * 8.5); }
  }
  music() {
    if (!this.F) return '';
    if (this.ride && this.ride.k === 'c') return 'fair';
    const C = this.F.carC, P = this.P; return Math.hypot(P.pos.x - C.x, P.pos.z - C.z) < 13 && Math.abs(P.pos.y - C.y) < 8 && Music.has && Music.has('fair') ? 'fair' : '';
  }

  // ---------------------------------------------------------------- interactions (main's interactables)
  interact(add) {
    const F = this.F, P = this.P; if (!F || !this.near(40)) return;
    if (this.ride) { add(P.pos.x, P.pos.y, P.pos.z, 5, this.ride.k === 'w' ? 'Step off the Starwheel' : this.ride.k === 'c' ? 'Hop off the carousel' : 'Stand up', this.ride.k === 'b' ? 'STAND' : 'HOP OFF', () => this.stepOff()); return; }
    const g = F.wheel.gate; add(g.x + 0.5, F.y, g.z + 1.2, 3.2, 'Ride the Starwheel (free)', 'RIDE', () => this.board('w'));
    const C = F.carC; add(C.x, F.y, C.z, F.carousel.r + 2.2, 'Ride the carousel (free)', 'RIDE', () => this.board('c'));
    for (const id in F.booths) { if (id === 'prize') continue; const b = F.booths[id], G = FD.GAME_BY_ID[id]; if (G) add(b.x, b.y, b.z, 2.4, `Play ${G.name}`, 'PLAY', () => this.startGame(id)); }
    F.benches.forEach((b, i) => add(b.x + 0.5, b.y, b.z + 0.5, 1.9, 'Sit on the bench', 'SIT', () => this.board('b', i)));
  }
  talk(n) {
    if (n.key !== 'fairkeeper') return false;
    const H = this.H, P = this.P; FD.rollDay(P);
    if (!P.fair.met) { P.fair.met = 1; H.say(n.name, ['Welcome to the Castle Fair! The Starwheel and the carousel are free.', `Play the booth games to win Fair Tickets: up to ${FD.DAILY_CAP} a day. Your first game each day gives 2 extra, and playing with your party gives 1 extra.`, 'Then come back here and swap your tickets for prizes. Every prize has a fixed price, so you always know what you get!'], () => H.openUI('fair')); return true; }
    H.openUI('fair'); return true;
  }

  // ---------------------------------------------------------------- rides
  takenSeats(k) {
    const t = new Set(); for (const o of this.H.peers().values()) if (o.fRide && o.fRide.k === k) t.add(o.fRide.i + ':' + o.fRide.s); return t;
  }
  board(k, idx) {
    const H = this.H, P = this.P, F = this.F; if (!F || H.modal() || P.down) return;
    if (P.riding && H.dismount) H.dismount();
    this.emote = null; const taken = this.takenSeats(k);
    let mate = null; for (const o of H.peers().values()) if (o.fRide && o.fRide.k === k && H.isMate(o)) { mate = o; break; }
    let r = null;
    if (k === 'w') {
      const pick = (i) => { for (let s = 0; s < 4; s++) if (!taken.has(i + ':' + s)) return { k, i, s }; return null; };
      if (mate) r = pick(mate.fRide.i);
      if (!r) { // the gondola nearest the bottom of the wheel
        const th = this.wheelAngle(), order = []; for (let i = 0; i < GONDOLAS; i++) { let a = ((th + i / GONDOLAS * TAU + Math.PI / 2) % TAU + TAU) % TAU; if (a > Math.PI) a = TAU - a; order.push([a, i]); }
        order.sort((a, b) => a[0] - b[0]); for (const [, i] of order) if ((r = pick(i))) break;
      }
      if (r) { H.toast(mate ? `You join ${mate.name || 'your friend'} in the gondola!` : 'All aboard the Starwheel! One turn takes a minute and a half. Step off any time.', '#9fe0ff'); H.sfx('mount_call'); }
    } else if (k === 'c') {
      const free = (i) => !taken.has(i + ':0');
      const C = F.carC, ang = Math.atan2(-(P.pos.z - C.z), P.pos.x - C.x) - this.carAngle(); // the animal nearest to the hero
      let best = mate ? (mate.fRide.i + 1) % ANIMALS : ((Math.round(ang / TAU * ANIMALS) % ANIMALS) + ANIMALS) % ANIMALS;
      for (let j = 0; j < ANIMALS && !free(best); j++) best = (best + 1) % ANIMALS;
      if (free(best)) { r = { k, i: best, s: 0 }; H.toast(`Round and round on the ${ANIMAL_KIND[best]}! Move or tap OFF to hop off.`, '#ffd0f0'); H.sfx('mount_call'); }
    } else if (k === 'b') { for (let s = 0; s < 2; s++) if (!taken.has(idx + ':' + s)) { r = { k, i: idx, s }; break; } }
    if (!r) { H.toast(k === 'b' ? 'This bench is full.' : 'It is full right now. Try again in a moment!'); return; }
    this.ride = r; const s = this.seat(r, {}); if (s) { P.yaw = s.yaw; if (H.fx && k !== 'b') H.fx.burst(_v.set(s.x, s.y + 1, s.z), 0xffd75e, 10, 2); }
    if (H.cev) H.cev('fairRide', { k });
  }
  stepOff() {
    const H = this.H, F = this.F, r = this.ride; if (!r) return; this.ride = null;
    let x, z, y = F.y;
    if (r.k === 'w') { x = F.wheel.gate.x + 0.5; z = F.wheel.gate.z + 2.2; }
    else if (r.k === 'c') { const C = F.carC, s = this.seat(r, {}), a = Math.atan2(s.z - C.z, s.x - C.x), rr = F.carousel.r + 1.3; x = C.x + Math.cos(a) * rr; z = C.z + Math.sin(a) * rr; }
    else { const b = F.benches[r.i]; x = b.x + 0.5 - Math.sin(b.yaw) * 1.1; z = b.z + 0.5 - Math.cos(b.yaw) * 1.1; }
    H.place(x, y + 0.05, z); if (r.k !== 'b') H.sfx('jump');
  }

  // ---------------------------------------------------------------- network
  netState() {
    const o = {}, r = this.ride; if (r) o.ride = [r.k, r.i, r.s];
    if (this.emote) o.em = [this.emote.id, this.emote.seq];
    const h = this.P.fair && this.P.fair.held; if (h) o.fh = h;
    return o;
  }
  peerSync(o, s) {
    const r = Array.isArray(s.ride) && ['w', 'c', 'b'].includes(s.ride[0]) ? { k: s.ride[0], i: clamp(num(s.ride[1]) | 0, 0, 15), s: clamp(num(s.ride[2]) | 0, 0, 3) } : null;
    o.fRide = r && (r.k !== 'b' || (this.F && this.F.benches[r.i])) ? r : null;
    const em = Array.isArray(s.em) && FD.EMOTE_BY_ID[s.em[0]] ? s.em : null;
    if (!em) o.fEm = null; else if (!o.fEm || o.fEm.seq !== em[1] || o.fEm.id !== em[0]) o.fEm = { id: em[0], seq: em[1], t: 0 };
    o.fHeld = typeof s.fh === 'string' && FD.PRIZE_BY_ID[s.fh] ? s.fh : '';
  }
  peerPose(o, dt) {
    if (!o.model) return;
    if (o.fEm) o.fEm.t += dt;
    if (o.fRide && this.F) { const s = this.seat(o.fRide, o._fs || (o._fs = {})); if (s) { o.model.position.set(s.x, s.y, s.z); o.model.rotation.y = s.yaw + Math.PI; o.model.rotation.x = 0; } }
    if (o.fRide || o.fEm) applyPose(o.model, o.fRide, o.fEm, this.time, o.t);
    this.carry(o.model, o.fHeld, this.time, o);
  }
  netEvent(d, from) {
    const H = this.H, P = this.P;
    if (d.k === 'fw') { const x = num(d.x), y = num(d.y), z = num(d.z); if (Math.hypot(P.pos.x - x, P.pos.z - z) < 140) { this.fwSeen = (this.fwSeen || 0) + 1; this.firework(x, y, z, num(d.c, 0xff8ad8)); } }
    else if (d.k === 'bell' && this.F && this.near(60)) this.ringBell(false);
  }

  // ---------------------------------------------------------------- held prizes (a balloon or a plushie)
  carry(M, id, t, who) {
    const store = who === 'me' ? this : who; id = id || '';
    if (store.heldK !== id || store.heldOn !== M) {
      if (store.heldM && store.heldM.parent) store.heldM.parent.remove(store.heldM);
      store.heldM = id ? heldModel(id) : null; store.heldK = id; store.heldOn = M;
      if (store.heldM) M.add(store.heldM);
    }
    const h = store.heldM; if (h && h.userData.balloon) { h.rotation.z = Math.sin(t * 1.3) * 0.12; h.rotation.x = Math.sin(t * 1.7 + 1) * 0.08; }
  }

  // ---------------------------------------------------------------- emotes
  doEmote(id) {
    const H = this.H, P = this.P, E = FD.EMOTE_BY_ID[id]; if (!E || H.mode() !== 'play' || P.down) return;
    if (E.prize && !(P.fair.own && P.fair.own[E.prize])) { H.toast('Win this emote at the Prize Booth!'); return; }
    if (this.ride && id !== 'wave' && id !== 'cheer') { H.toast('Not while riding. Wave or cheer instead!'); return; }
    if (P.riding && H.dismount) H.dismount();
    if (id === 'sit') { // a bench nearby? sit on it. Otherwise sit on the ground.
      const F = this.F; let bi = -1, bd = 4; if (F) F.benches.forEach((b, i) => { const d = Math.hypot(P.pos.x - b.x - 0.5, P.pos.z - b.z - 0.5); if (d < bd && Math.abs(P.pos.y - b.y) < 2) { bd = d; bi = i; } });
      if (bi >= 0) { this.board('b', bi); if (this.ride) return; }
    }
    if (id === 'hi5') { // turn to the nearest hero within reach
      let best = null, bd = 2.6; for (const o of H.peers().values()) { const d = Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z); if (o.model && d < bd) { bd = d; best = o; } }
      if (best) P.yaw = Math.atan2(-(best.pos.x - P.pos.x), -(best.pos.z - P.pos.z));
      else H.toast('Stand next to a friend, face them, and both pick High five!', '#9fe0ff');
    }
    this.emote = { id, t: 0, seq: ++this.emSeq, done: false }; H.sfx(id === 'cheer' ? 'level' : 'ui');
    if (H.cev) H.cev('emote', { id });
  }
  // the victory pose after a guardian falls nearby (main.js creditKill): shown to the others like an emote
  victory() {
    const H = this.H, P = this.P; if (H.mode() !== 'play' || P.down || this.ride || P.riding || P.inFluid) return false;
    if (this.emote && this.emote.id !== 'victory') return false; // already waving or dancing
    this.emote = { id: 'victory', t: 0, seq: ++this.emSeq, done: true }; return true;
  }
  // a high five: both heroes pick it within 3 s of each other, stand within 2 blocks, and face each other
  checkHi5() {
    const H = this.H, P = this.P, me = this.emote;
    for (const o of H.peers().values()) {
      if (!o.fEm || o.fEm.id !== 'hi5' || o.fEm.t > 3 || !o.model) continue;
      const dx = o.pos.x - P.pos.x, dz = o.pos.z - P.pos.z, d = Math.hypot(dx, dz); if (d > 2.2 || d < 0.05) continue;
      const myF = [-Math.sin(P.yaw), -Math.cos(P.yaw)], thF = [-Math.sin(o.yaw), -Math.cos(o.yaw)];
      if ((myF[0] * dx + myF[1] * dz) / d < 0.5 || (thF[0] * -dx + thF[1] * -dz) / d < 0.5) continue;
      me.done = true; this.hi5T = 1;
      const mid = _v.set((P.pos.x + o.pos.x) / 2, P.pos.y + 2.1, (P.pos.z + o.pos.z) / 2);
      if (H.fx) { H.fx.burst(mid, 0xffd75e, 18, 4); if (H.fx.ring) H.fx.ring(mid.x, mid.y, mid.z, 0.8, 0xffffff); }
      H.sfx('crit'); H.toast(`High five with ${o.name || 'a friend'}!`, '#ffd75e'); this.hi5Count = (this.hi5Count || 0) + 1; if (H.cev) H.cev('hi5', {});
      return true;
    }
    if (me.t > 3) me.done = true; return false;
  }
  buildEmoteUI() {
    const wrap = el('div'); wrap.id = 'emoteWheel'; wrap.hidden = true;
    const ring = el('div', 'ew-ring'), mid = el('div', 'ew-mid', 'Emotes'); add(wrap, add(ring, mid));
    wrap.addEventListener('click', (e) => { if (e.target === wrap) this.closeWheel(); });
    for (const ev of ['pointerdown', 'touchstart', 'mousedown']) wrap.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    document.body.append(wrap);
    const eb = btn('😀', 'plain'); eb.id = 'emoteBtn'; eb.hidden = true; eb.setAttribute('aria-label', 'Emotes');
    eb.addEventListener('click', (e) => { e.stopPropagation(); this.openWheel(); }); for (const ev of ['pointerdown', 'touchstart']) eb.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    (document.getElementById('commBtns') || document.body).append(eb); // beside the chat and travel buttons
    this.ui = Object.assign(this.ui || {}, { wheel: wrap, ring, mid, emoteBtn: eb });
  }
  openWheel() {
    const H = this.H; if (H.mode() !== 'play' || H.modal() || this.P.down) return;
    const { wheel, ring, mid } = this.ui; ring.querySelectorAll('.ew-b').forEach((b) => b.remove());
    const list = FD.emotesOf(this.P), n = list.length;
    list.forEach((E, k) => {
      const a = -Math.PI / 2 + k / n * TAU, b = btn(E.icon, 'ew-b', (e) => { e.stopPropagation(); this.closeWheel(); this.doEmote(E.id); });
      b.style.left = (50 + Math.cos(a) * 37).toFixed(1) + '%'; b.style.top = (50 + Math.sin(a) * 37).toFixed(1) + '%'; b.dataset.em = E.id; b.append(el('small', null, E.name)); ring.append(b);
    });
    mid.textContent = this.H.isTouch ? 'Pick one!' : 'Pick one! (7)';
    H.setModal('emote'); wheel.hidden = false; H.sfx('ui');
  }
  closeWheel() { if (!this.ui.wheel.hidden) { this.ui.wheel.hidden = true; if (this.H.modal() === 'emote') this.H.setModal(null); } }

  // ---------------------------------------------------------------- fireworks and the bell
  firework(x, y, z, c) {
    const fx = this.H.fx; if (!fx) return; const top = new THREE.Vector3(x, y + 14, z), cols = [c, 0xffd75e, 0x9fe0ff];
    if (fx.beam) fx.beam(new THREE.Vector3(x, y + 1.5, z), top, c, 0.12);
    setTimeout(() => { cols.forEach((cc, i) => fx.burst(_v.set(top.x + (i - 1) * 1.2, top.y + (i % 2) * 1.2, top.z), cc, 26, 9)); if (fx.ring) fx.ring(top.x, top.y, top.z, 3, c); this.H.sfx('boom'); }, 450);
  }
  useItem(i, e, it) {
    const H = this.H, P = this.P; if (it.use.fair !== 'firework') return { ok: false, msg: 'That cannot be used.' };
    e.n--; if (e.n <= 0) P.bag[i] = null;
    const c = [0xff8ad8, 0x4cc0ff, 0x7fe37f, 0xffd75e, 0xe2504a][Math.floor(this.time * 7) % 5];
    this.firework(P.pos.x, P.pos.y, P.pos.z, c); H.send({ t: 'fair', k: 'fw', x: Math.round(P.pos.x * 10) / 10, y: Math.round(P.pos.y * 10) / 10, z: Math.round(P.pos.z * 10) / 10, c });
    return { ok: true, msg: 'Whoosh... POP! A firework for everyone to see!' };
  }
  ringBell(send) {
    const F = this.F, fx = this.H.fx; if (!F || !fx) return; const b = F.bellTop;
    fx.burst(_v.set(b.x, b.y, b.z), 0xffd75e, 20, 5); if (fx.ring) fx.ring(b.x, b.y, b.z, 1.4, 0xffffff);
    if (send) this.H.send({ t: 'fair', k: 'bell' });
  }

  // ---------------------------------------------------------------- booth games
  buildGameUI() {
    const root = el('div', 'frame hidden'); root.id = 'fairGame';
    const top = el('div', 'fg-top'), title = el('span', 'fg-t'), hud = el('span', 'fg-hud'), sub = el('div', 'fg-sub'), area = el('div', 'fg-area');
    const bar = el('div', 'fg-bar hidden'), zone = el('i', 'fg-zone'), needle = el('i', 'fg-needle'), card = el('div', 'fg-card hidden');
    const main = btn('GO!', 'fg-main'), stop = btn('Stop', 'plain fg-stop'), acts = el('div', 'fg-acts');
    add(bar, zone, needle); add(top, title, hud); add(acts, main, stop); add(root, top, sub, area, bar, card, acts);
    const dn = (e) => { e.preventDefault(); e.stopPropagation(); this.gameDown(); }, up = (e) => { e.stopPropagation(); this.gameUp(); };
    main.addEventListener('pointerdown', dn); main.addEventListener('pointerup', up); main.addEventListener('pointercancel', up); main.addEventListener('pointerleave', up);
    area.addEventListener('pointerdown', dn); area.addEventListener('pointerup', up); area.addEventListener('pointercancel', up);
    stop.addEventListener('click', (e) => { e.stopPropagation(); this.endGame(true); });
    for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'click']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    document.body.append(root);
    this.ui = Object.assign(this.ui || {}, { root, title, hud, sub, area, bar, zone, needle, card, main, stop, acts });
  }
  startGame(id) {
    const H = this.H, P = this.P, F = this.F, G = FD.GAME_BY_ID[id], js = GAME_JS[id]; if (!G || !js || !F || H.modal() || P.down) return;
    if (P.riding && H.dismount) H.dismount();
    if (this.cur) this.endGame(false);
    const st = F.booths[id]; this.emote = null; if (this.ride) this.ride = null;
    H.place(st.x, st.y + 0.02, st.z); P.yaw = Math.atan2(-st.face[0], -st.face[1]);
    H.setModal('fair'); document.body.classList.add('fairgame');
    const u = this.ui; u.root.classList.remove('hidden'); u.root.classList.toggle('world', !!js.world); u.card.classList.add('hidden'); u.card.innerHTML = '';
    u.area.innerHTML = ''; u.bar.classList.add('hidden'); u.hud.textContent = ''; u.sub.textContent = ''; u.main.hidden = false; u.stop.textContent = 'Stop';
    u.title.textContent = G.name; FD.rollDay(P);
    this.cur = { id, G, js, over: false, left: FD.ticketsLeft(P) };
    this.cur.g = js.start(this.host(id));
    if (!this.cur.left) u.sub.textContent = `You won all ${FD.DAILY_CAP} tickets for today. Play just for fun!`;
    H.sfx('ui'); if (H.cev) H.cev('fairGame', { id });
  }
  host(id) {
    const H = this.H, u = this.ui, F = this.F, me = this, P = this.P;
    const elem = D.elemInfo ? D.elemInfo(P.elem || 'none') : null, elemColor = (elem && elem.color) || 0xffd75e;
    return {
      touch: !!H.isTouch, elemColor, elemCss: '#' + new THREE.Color(elemColor).getHexString(),
      area: u.area, spot: F.gallery, stand: F.booths[id], three: { THREE, scene: H.scene, camera: H.camera, fx: H.fx },
      canvas(w, h) {
        const cv = document.createElement('canvas'), dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
        const g = cv.getContext('2d'); g.scale(dpr, dpr); u.area.append(cv); return { cv, g, W: w, H: h };
      },
      title(t) { u.title.textContent = t; }, sub(t) { if (!me.cur || me.cur.left || me.cur.over) u.sub.textContent = t; else u.sub.textContent = t; },
      hud(t) { u.hud.textContent = t; }, btn(t) { u.main.hidden = !t; if (t) u.main.textContent = t; },
      done(score, line) { me.gameDone(score, line); }, sfx(n) { H.sfx(n); },
      hero() { const p = P.pos; return new THREE.Vector3(p.x, p.y + 1.3, p.z); },
      view(pos, look) { me.view = { pos: pos.clone(), look: look.clone() }; },
      reel() { return { root: u.bar, zone: u.zone, needle: u.needle }; },
      ring() { me.ringBell(true); },
    };
  }
  gameDown() { const c = this.cur; if (c && c.over) { const id = c.id; this.endGame(false); this.startGame(id); return; } if (c && c.g && c.g.down) c.g.down(); }
  gameUp() { const c = this.cur; if (c && !c.over && c.g && c.g.up) c.g.up(); }
  // taps on the 3D view during a world game (the Star Gallery)
  worldPointer(e) {
    const c = this.cur; if (!c || c.over || !c.js.world || !c.g || !c.g.worldTap) return;
    if (e.target && e.target.closest && (e.target.closest('#fairGame') || e.target.closest('.frame') || e.target.tagName === 'BUTTON')) return;
    e.preventDefault(); e.stopPropagation(); if (e.type === 'pointerdown') c.g.worldTap(e.clientX, e.clientY, innerWidth, innerHeight);
  }
  key(e, down) {
    if (this.cur && !this.cur.over) {
      if (['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(e.code)) { e.preventDefault(); e.stopImmediatePropagation(); if (down && !e.repeat) this.gameDown(); else if (!down) this.gameUp(); return; }
      if (e.code === 'Escape' && down) { e.preventDefault(); e.stopImmediatePropagation(); this.endGame(true); return; }
    }
    if (this.cur && this.cur.over && down && (e.code === 'Escape' || e.code === 'Enter')) { e.preventDefault(); e.stopImmediatePropagation(); this.endGame(true); return; }
    if (!down || e.repeat || (e.target && e.target.tagName === 'INPUT')) return;
    if (this.ui.wheel && !this.ui.wheel.hidden) {
      if (e.code === 'Escape' || e.code === 'Digit7') { e.preventDefault(); e.stopImmediatePropagation(); this.closeWheel(); return; }
      const m = /^Digit([1-9])$/.exec(e.code), list = FD.emotesOf(this.P); if (m && list[+m[1] - 1]) { e.preventDefault(); e.stopImmediatePropagation(); this.closeWheel(); this.doEmote(list[+m[1] - 1].id); }
      return;
    }
    if (e.code === 'Digit7' && this.H.mode() === 'play' && !this.H.modal()) { e.preventDefault(); e.stopImmediatePropagation(); this.openWheel(); }
  }
  gameDone(score, line) {
    const c = this.cur, H = this.H, P = this.P; if (!c || c.over) return; c.over = true;
    let party = false; for (const o of H.peers().values()) if (H.isMate(o) && Math.hypot(o.pos.x - this.F.x, o.pos.z - this.F.z) < 30) party = true;
    const r = FD.award(P, c.id, score, { party }); c.res = r;
    const u = this.ui; if (c.g && c.g.stop && c.js.world) { c.g.stop(); c.stopped = true; } this.view = null;
    u.card.innerHTML = ''; u.card.classList.remove('hidden'); u.area.innerHTML = ''; u.bar.classList.add('hidden'); u.root.classList.remove('world');
    const big = el('div', 'big', r.got ? `+${r.got} 🎟` : 'Well played!'), tk = el('div', 'tk');
    tk.append(el('span', null, `${line || score}`), el('span', r.tier === 3 ? 'gold' : '', ['', 'Finished: 1', 'Great: 2', 'Superb: 3'][r.tier] + (r.tier > 1 ? ' tickets' : ' ticket')));
    if (r.first) tk.append(el('span', 'gold', `First game today: +${r.first}`)); if (r.party) tk.append(el('span', 'gold', `Party bonus: +${r.party}`));
    if (r.best) tk.append(el('span', 'gold', 'New best!'));
    const G = c.G, note = el('div', 'note', r.capped ? (r.got ? `That fills today's ${FD.DAILY_CAP} tickets. Come back tomorrow for more!` : `You won all ${FD.DAILY_CAP} tickets for today. Come back tomorrow!`)
      : `You have ${P.tickets} tickets · ${r.left} more to win today · ${G.unit === 'place' ? '2nd place' : G.tiers[0] + ' ' + G.unit} for 2, ${G.unit === 'place' ? '1st' : G.tiers[1]} for 3`);
    add(u.card, big, tk, note);
    u.main.hidden = false; u.main.textContent = 'Play again'; u.stop.textContent = 'Done'; u.hud.textContent = ''; u.sub.textContent = '';
    if (r.got) { H.sfx('coin'); if (r.tier === 3 && H.stinger) H.stinger('chest'); } else H.sfx('ui');
    if (H.cev) H.cev('fairWin', { id: c.id, got: r.got, tier: r.tier });
    H.changed('bag');
  }
  // the main button after a game: Play again
  endGame(byUser) {
    const c = this.cur, H = this.H; if (!c) return;
    if (c.g && c.g.stop && !c.stopped) { try { c.g.stop(); } catch (e) { /* ignore */ } }
    this.cur = null; this.view = null; const u = this.ui; u.root.classList.add('hidden'); u.area.innerHTML = ''; u.bar.classList.add('hidden');
    document.body.classList.remove('fairgame'); if (H.modal() === 'fair') H.setModal(null);
    if (byUser) H.sfx('ui');
  }

  // ---------------------------------------------------------------- the Prize Booth panel
  renderPrizes(body, o) {
    const P = this.P, H = this.H; FD.rollDay(P); body.classList.add('pn-fair');
    const head = el('div', 'fp-sum'), list = el('div', 'scroll fp-list'); list.dataset.sc = 'fair';
    add(head, el('span', 'tix', `🎟 ${P.tickets} Fair Tickets`), el('span', null, `Won today: ${P.fair.today} / ${FD.DAILY_CAP}`));
    if (o && o.msg) head.append(el('span', o.ok ? 'note good' : 'note bad', o.msg));
    const games = el('div', 'fp-games');
    for (const G of FD.GAMES) { const b = P.fair.best[G.id], d = el('div', 'fp-game'); d.append(el('b', null, G.name), el('div', null, b != null ? `Best: ${G.unit === 'place' ? ['', '4th', '3rd', '2nd', '1st'][b] || '-' : b + ' ' + G.unit}` : 'Not played yet'), el('div', null, `2 🎟 at ${G.unit === 'place' ? '2nd place' : G.tiers[0]}, 3 🎟 at ${G.unit === 'place' ? '1st' : G.tiers[1]}`)); games.append(d); }
    list.append(el('div', 'fp-cat', 'Booth games: first game of the day +2, with your party +1'), games);
    for (const [kind, name] of FD.PRIZE_KINDS) {
      list.append(el('div', 'fp-cat', name));
      for (const p of FD.PRIZES.filter((x) => x.kind === kind)) {
        const own = FD.prizeOwned(P, p), once = FD.ONCE(p), card = el('div', 'fp-card' + (once && own ? ' own' : '')); card.dataset.prize = p.id;
        card.append(H.UI.icon(p.id), el('div', 'nm', p.name + (p.n > 1 ? ` x${p.n}` : '')), el('div', 'ds', p.desc));
        if (once && own) {
          if (p.kind === 'balloon' || p.kind === 'plush') card.append(P.fair.held === p.id ? btn('Put away', 'plain', () => { P.fair.held = ''; H.sfx('ui'); H.changed('bag'); H.UI.refresh(); }) : btn('Carry it', '', () => { P.fair.held = p.id; H.sfx('equip'); H.changed('bag'); H.UI.refresh(); }));
          else if (p.kind === 'frame') card.append(btn('Take a photo', '', () => { P.fair.frame = p.id; H.UI.close(); setTimeout(() => this.photo(p.id), 120); }));
          else card.append(el('div', 'pr', p.kind === 'hat' ? '✓ In your Bag' : '✓ On your emote wheel'));
        } else {
          const b = btn(`${p.price} 🎟`, P.tickets >= p.price ? 'gold' : '', () => this.buy(p.id)); b.disabled = P.tickets < p.price; card.append(b);
          if (!once && own) card.append(el('div', 'ds', `You have ${own}`));
        }
        list.append(card);
      }
    }
    add(body, head, list);
  }
  buy(id) {
    const H = this.H, P = this.P, r = FD.buyPrize(P, id, R.addItem);
    if (r.ok) { H.sfx('buy'); H.toast(r.msg, '#ffd0f0'); if (H.cev) H.cev('fairPrize', { id }); H.changed('bag'); }
    else { H.sfx('error'); H.toast(r.msg); }
    H.UI.refresh();
    return r;
  }
  // the fair camera: a picture of the scene in your photo frame
  photo(frameId) {
    const H = this.H, p = FD.PRIZE_BY_ID[frameId]; if (!p || !H.renderer) return null;
    H.renderer.render(H.scene, H.camera); const src = H.renderer.domElement, w = 960, h = Math.round(w * src.height / src.width);
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const g = cv.getContext('2d'); g.drawImage(src, 0, 0, w, h);
    const b = 28, col = p.color; g.lineWidth = b; g.strokeStyle = col; g.strokeRect(b / 2, b / 2, w - b, h - b);
    g.fillStyle = '#ffffff';
    if (frameId === 'frame_fair') { for (let x = 0; x < w; x += 40) { g.fillRect(x, 0, 20, b); g.fillRect(x + 20, h - b, 20, b); } for (let x = 30; x < w; x += 60) { g.fillStyle = '#ffd75e'; g.beginPath(); g.arc(x, b / 2, 5, 0, TAU); g.fill(); } }
    else if (frameId === 'frame_star') { g.font = '20px system-ui'; for (let x = 20; x < w; x += 70) { g.fillText('★', x, 21); g.fillText('★', x + 35, h - 7); } }
    else { g.strokeStyle = '#fff6c0'; g.lineWidth = 3; g.strokeRect(b - 4, b - 4, w - 2 * b + 8, h - 2 * b + 8); }
    g.font = 'bold 22px system-ui'; g.textAlign = 'right'; g.lineWidth = 5; g.strokeStyle = '#10131f'; g.strokeText('Castle Fair', w - b - 10, h - b - 12); g.fillStyle = '#fff6c0'; g.fillText('Castle Fair', w - b - 10, h - b - 12);
    let url = ''; try { url = cv.toDataURL('image/jpeg', 0.88); } catch (e) { return null; }
    const wrap = el('div'); wrap.id = 'fairPhoto'; const box = el('div', 'frame fph'), img = el('img'); img.src = url; img.alt = 'Fair photo';
    const dl = el('a', 'btn gold', 'Save photo'); dl.href = url; dl.download = 'castle-fair.jpg'; dl.style.cssText = 'display:inline-grid;place-items:center;padding:0 14px;min-height:40px;border-radius:10px;text-decoration:none;font-weight:900;background:linear-gradient(#ffe07a,#dc9c22);color:#2a1a00';
    const close = btn('Close', 'plain', () => wrap.remove());
    add(wrap, add(box, img, add(el('div', 'fph-acts'), dl, close))); for (const ev of ['pointerdown', 'touchstart', 'mousedown']) wrap.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    document.body.append(wrap); H.sfx('ui'); return url;
  }
  stats() { return { tris: this.tris, drawCalls: this.root ? this.root.children.length : 0 }; }
}

// ------------------------------------------------------------------ poses (after models.animateHumanoid)
function applyPose(M, ride, em, now, walkT) {
  const p = M.userData && M.userData.parts; if (!p) return;
  const sitting = !!ride || (em && em.id === 'sit');
  if (sitting) MD.animateHumanoid(M, walkT || 0, false, 0, false, { mounted: true });
  if (ride && ride.k === 'b') { p.legL.rotation.x = p.legR.rotation.x = -1.4; p.legL.rotation.z = p.legR.rotation.z = 0; }
  if (!em) return;
  const t = em.t, S = Math.sin;
  switch (em.id) {
    case 'wave': p.armR.rotation.x = -2.7; p.armR.rotation.z = 0.35 + S(t * 12) * 0.35; break;
    case 'cheer': p.armL.rotation.x = p.armR.rotation.x = -2.9; p.armL.rotation.z = -0.35; p.armR.rotation.z = 0.35; if (!ride) p.rig.position.y = Math.abs(S(t * 8)) * 0.18; break;
    case 'dance': p.torso.rotation.y = S(t * 6) * 0.45; p.armL.rotation.x = -1.4 + S(t * 6) * 0.9; p.armR.rotation.x = -1.4 - S(t * 6) * 0.9; p.armL.rotation.z = -0.5; p.armR.rotation.z = 0.5;
      p.legL.rotation.x = Math.max(0, S(t * 6)) * -0.6; p.legR.rotation.x = Math.max(0, -S(t * 6)) * -0.6; p.rig.position.y = Math.abs(S(t * 6)) * 0.08; break;
    case 'sit': if (!ride) { p.legL.rotation.x = p.legR.rotation.x = -1.5; p.legL.rotation.z = -0.2; p.legR.rotation.z = 0.2; p.rig.position.y = -0.62; } break;
    case 'hi5': { const k = Math.min(1, t * 4); p.armR.rotation.x = -2.3 * k; p.armR.rotation.z = 0.1; p.torso.rotation.x = 0.08 * k; break; }
    case 'bow': { const k = t < 1.8 ? Math.min(1, t * 3) : Math.max(0, 1 - (t - 1.8) * 3); p.torso.rotation.x = 0.75 * k; p.head.rotation.x = 0.25 * k; p.armL.rotation.x = p.armR.rotation.x = 0.2 * k; break; }
    case 'twirl': M.rotation.y += Math.min(1, t / 1.2) * TAU; p.armL.rotation.z = -1.2; p.armR.rotation.z = 1.2; break;
    case 'hop': p.rig.position.y = Math.abs(S(t * 7)) * 0.35; p.armL.rotation.x = p.armR.rotation.x = -2.9; p.armL.rotation.z = -0.12; p.armR.rotation.z = 0.12; p.legL.rotation.x = p.legR.rotation.x = -0.3 * Math.abs(S(t * 7)); break;
    case 'victory': MD.heroVictory(M, t); break;
    case 'flex': { const k = Math.min(1, t * 4); p.armL.rotation.x = p.armR.rotation.x = -0.2 * k; p.armL.rotation.z = -1.45 * k; p.armR.rotation.z = 1.45 * k; p.torso.rotation.x = -0.1 * k; break; }
  }
}
