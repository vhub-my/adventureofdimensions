// Living blocks: the world that moves (docs/DESIGN.md "Living blocks: living things").
// Three purely visual layers around the hero, each ONE draw call, all motion done in the vertex shader from a time uniform:
//   1. grass tufts + flowers  - crossed quads, one InstancedBufferGeometry, planted on the surface blocks of a ring around the hero
//   2. drifting particles     - one Points object, per-dimension looks (pollen, leaves, dust, bubbles, snow, embers, sparkles, wisps, fireflies ...)
//   3. butterflies            - up to 8, one instanced mesh, wings flap in the shader
// Nothing here touches gameplay, saves or the network: no collision, no raycast hits (raycast is a no-op), no world writes.
// Grass is derived from the world data (chunk blocks + column cache) and a position hash, so it is the same for everyone.
import * as THREE from 'three';
import { B, WH } from './world.js';
import { hash2 } from './world.js';

const TAU = Math.PI * 2;
const NOHIT = () => {};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const key = (cx, cz) => cx * 4096 + cz;
const lin = (hex) => { const c = new THREE.Color(hex); return [c.r, c.g, c.b]; };
const vnoise = (x, z, s) => { // value noise, local copy (world/util keeps its own)
  const ix = Math.floor(x), iz = Math.floor(z); let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
};

// ------------------------------------------------------------------ quality tables (0 sparse, 1 medium, 2 full)
const GQ = [
  { R: 13, dens: 0.34, cap: 700, flowers: 0.6 },
  { R: 26, dens: 0.72, cap: 3600, flowers: 1 },
  { R: 38, dens: 1.0, cap: 8000, flowers: 1 },
];
const PQ = [48, 130, 240];          // particles
const BQ = [0, 4, 8];               // butterflies
const PMAX = 240, BMAX = 8, GCAP = GQ[2].cap, STRIDE = 12;

// ------------------------------------------------------------------ what grows on which block
const LEAFY = new Set([B.LEAVES, B.LEAVES_GOLD, B.LEAVES_DARK, B.PALMLEAF, B.SNOWLEAF]);
// per surface block: tuft colour (sRGB hex), tuft density 0..1 per column, flower chance, flower palette, height scale
const FLW = {
  meadow: ['#ffffff', '#ff6fa8', '#ffd640', '#8f7bff', '#ff5a4a', '#5ab0ff'],
  woods: ['#8f7bff', '#ffffff', '#ff6fa8', '#4fe0c8', '#ffd640'],
  frost: ['#bfe6ff', '#ffffff'],
  void: ['#c25bff', '#7a5cff'],
};
const KIND = {};
KIND[B.GRASS] = { tuft: '#78c43c', n: 1, fl: 0.17, pal: 'meadow', h: 1 };
KIND[B.MOSSGRASS] = { tuft: '#3f9d5c', n: 1, fl: 0.09, pal: 'woods', h: 0.95 };
KIND[B.DRYGRASS] = { tuft: '#cdb55a', n: 0.9, fl: 0, h: 0.95 };
KIND[B.SAND] = { tuft: '#d3b873', n: 0.1, fl: 0, h: 0.8, zones: [2] };
KIND[B.SNOWGRASS] = { tuft: '#a8d4c0', n: 0.34, fl: 0.012, pal: 'frost', h: 0.7 };
KIND[B.VOIDGRASS] = { tuft: '#6a4aa8', n: 0.5, fl: 0.03, pal: 'void', h: 0.9, zones: [8] };
for (const k in KIND) { const o = KIND[k]; o.rgb = lin(o.tuft); o.fp = o.pal ? FLW[o.pal].map(lin) : null; }
const ZONE_FL = [1, 0.8, 0, 0.35, 0.45, 1, 0, 0, 1, 0]; // flower share per dimension (0 = none)
const ZONE_TUFT = [1, 1, 1, 0.9, 0.8, 1, 0, 0, 1, 0];

// ------------------------------------------------------------------ textures (32 px tiles, nearest: voxel look)
function tileTex() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 32;
  const g = c.getContext('2d'); let seed = 5; const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const px = (x, y, col) => { g.fillStyle = col; g.fillRect(x, y, 1, 1); };
  const v = (f) => { const k = Math.round(f * 255); return `rgb(${k},${k},${k})`; };
  // tuft: a fan of tapering blades, dark at the root and light at the tip (the instance colour tints it)
  for (let i = 0; i < 15; i++) {
    const x0 = 2 + Math.floor(i * 1.9 + r() * 1.6), h = 13 + Math.floor(r() * 17), lean = (r() - 0.5) * 0.7 + (x0 - 16) * 0.02;
    for (let y = 0; y < h; y++) {
      const yy = 31 - y, xx = Math.round(x0 + lean * y), t = y / h, wide = t < 0.3 ? 3 : t < 0.7 ? 2 : 1;
      const f = 0.7 + 0.45 * t * t + (r() - 0.5) * 0.1;
      for (let w = 0; w < wide; w++) px(xx + w - (wide > 2 ? 1 : 0), yy, v(Math.min(1, f)));
    }
  }
  // flower: stem, two leaves, plus-shaped white petals (tinted per instance) and a yellow heart
  for (let y = 12; y < 32; y++) px(32 + 16, y, '#3f8a2c');
  for (let y = 12; y < 32; y++) px(32 + 15, y, '#2f6f22');
  px(32 + 18, 26, '#4fa63a'); px(32 + 19, 25, '#4fa63a'); px(32 + 20, 24, '#4fa63a'); px(32 + 13, 22, '#4fa63a'); px(32 + 12, 21, '#4fa63a'); px(32 + 11, 20, '#4fa63a');
  for (let dy = -5; dy <= 5; dy++) for (let dx = -5; dx <= 5; dx++) if (Math.abs(dx) + Math.abs(dy) <= 6 && Math.abs(dx) <= 4 && Math.abs(dy) <= 4 && !(Math.abs(dx) === 4 && Math.abs(dy) >= 2) && !(Math.abs(dy) === 4 && Math.abs(dx) >= 2)) px(32 + 16 + dx, 8 + dy, '#ffffff');
  for (const [dx, dy] of [[-1, -1], [0, -1], [-1, 0], [0, 0], [1, 0], [0, 1], [1, 1], [1, -1], [-1, 1]]) px(32 + 16 + dx, 8 + dy, '#ffcf24');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 2;
  return t;
}
function wingTex() { // one wing (left), grayscale pattern: dark rim, pale spots; the instance colour tints it
  const n = 16, c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'); g.clearRect(0, 0, n, n);
  const set = (x, y, f) => { g.fillStyle = `rgb(${Math.round(f * 255)},${Math.round(f * 255)},${Math.round(f * 255)})`; g.fillRect(x, y, 1, 1); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // body edge on the right (x = 15); a big fore wing (upper) and a smaller hind wing (lower)
    const fore = ((x - 12) / 11) ** 2 + ((y - 5) / 5.2) ** 2 < 1 && x > 0, hind = ((x - 12) / 7.5) ** 2 + ((y - 11.5) / 3.6) ** 2 < 1;
    if (!fore && !hind) continue;
    const e = (((x - 12) / 11) ** 2 + ((y - 5) / 5.2) ** 2 > 0.6 && fore) || (((x - 12) / 7.5) ** 2 + ((y - 11.5) / 3.6) ** 2 > 0.55 && hind && !fore);
    set(x, y, e ? 0.28 : 0.95);
  }
  set(8, 4, 1); set(7, 4, 1); set(8, 5, 1); set(10, 11, 1); set(9, 11, 1);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

// ------------------------------------------------------------------ shared GLSL
const GRASS_VS = `
attribute vec4 iA; attribute vec4 iB; attribute vec3 iC;
uniform float uTime, uR, uCalm; uniform vec3 uHero;
varying vec2 vUv; varying vec3 vTint; varying float vKind, vTip; varying float vDepth;
void main() {
  float kind = iB.z, tip = position.y;
  vec2 hd = iA.xz - uHero.xz; float d = length(hd);
  float edge = 1.0 - smoothstep(uR - 8.0, uR, d);                    // the ring melts away at its edge
  float feet = mix(0.4, 1.0, smoothstep(0.7, 2.4, d));                // low around the hero's feet: never hides the hero
  float fight = mix(1.0, 0.42, uCalm);                                // shorter still in a fight: monsters and red rings stay readable
  float hs = iB.y * edge * feet * mix(1.0, fight, 1.0 - step(0.5, kind) * 0.5);
  float ws = iB.x * mix(0.35, 1.0, edge);
  float c = cos(iA.w), s = sin(iA.w);
  vec3 lp = vec3(position.x * ws, tip * hs, position.z * ws);
  vec3 wp = vec3(iA.x + lp.x * c - lp.z * s, iA.y + lp.y, iA.z + lp.x * s + lp.z * c);
  float ph = uTime * 1.9 + iA.x * 0.47 + iA.z * 0.39 + iB.w * 6.2831;
  float sway = (sin(ph) + 0.45 * sin(ph * 2.3 + 1.7)) * 0.075 + sin(uTime * 0.55 + iA.x * 0.09 + iA.z * 0.07) * 0.05;
  float bend = tip * tip * mix(1.0, 0.7, step(0.5, kind));
  wp.x += sway * bend * 1.0; wp.z += sway * bend * 0.45;
  vec2 away = hd / max(d, 0.001); float push = (1.0 - smoothstep(0.25, 1.3, d)) * 0.28 * bend;   // the hero's legs brush the grass aside
  wp.xz += away * push;
  vUv = vec2((uv.x + kind) * 0.5, uv.y);
  vTint = iC; vKind = kind; vTip = tip;
  vec4 mv = viewMatrix * vec4(wp, 1.0); vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
const GRASS_FS = `
uniform sampler2D uMap; uniform vec3 uSkyCol, uGndCol, uMinAmb, uSunCol, uSunDirW, uFogColor; uniform float uFogNear, uFogFar, uNight;
varying vec2 vUv; varying vec3 vTint; varying float vKind, vTip, vDepth;
void main() {
  vec4 t = texture2D(uMap, vUv);
  if (t.a < 0.45) discard;
  vec3 alb = t.rgb;
  if (vKind > 0.5) { float m = smoothstep(0.8, 0.95, min(t.r, min(t.g, t.b))); alb = mix(alb, vTint, m); }
  else alb *= vTint;
  float grad = mix(0.7, 1.12, vTip);
  vec3 amb = mix(uGndCol, uSkyCol, 0.8) + uMinAmb;
  vec3 lit = (amb + uSunCol * (0.3 + 0.6 * max(uSunDirW.y, 0.0))) * 1.3;
  vec3 col = alb * lit * grad;
  col = max(col, alb * 0.07 * (1.0 + vKind * 0.8));
  float f = smoothstep(uFogNear, uFogFar, vDepth);
  col = mix(col, uFogColor, f);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const PART_VS = `
attribute vec4 aSeed; attribute float aKind;
uniform float uTime, uScale, uBox, uFade;
uniform vec3 uHero; uniform vec3 uVel[2]; uniform vec3 uColA[2]; uniform vec3 uColB[2];
uniform vec4 uPar[2]; uniform vec2 uYr[2]; uniform vec2 uAl[2]; uniform float uSun;
varying vec3 vCol; varying float vA, vShape, vRot, vAdd;
void main() {
  int k = aKind > 0.5 ? 1 : 0;
  vec3 v = uVel[k]; vec4 par = uPar[k]; vec2 yr = uYr[k];
  float wob = par.y, ph = aSeed.w * 40.0;
  vec2 xz = aSeed.xy * uBox + v.xz * uTime + vec2(sin(uTime * 0.7 + ph), cos(uTime * 0.53 + ph * 1.3)) * wob;
  xz = mod(xz - uHero.xz + uBox * 0.5, uBox) - uBox * 0.5;
  float span = yr.y - yr.x;
  float y01 = fract(aSeed.z + (v.y * uTime + sin(uTime * 0.9 + ph * 0.7) * wob * 0.4) / span);
  vec3 wp = vec3(uHero.x + xz.x, uHero.y + yr.x + y01 * span, uHero.z + xz.y);
  float edge = (1.0 - smoothstep(0.55, 1.0, max(abs(xz.x), abs(xz.y)) / (uBox * 0.5))) * smoothstep(0.0, 0.1, y01) * (1.0 - smoothstep(0.88, 1.0, y01));
  float tw = 1.0 - par.z * (0.5 + 0.5 * sin(uTime * (2.2 + aSeed.x * 2.0) + ph));
  vec4 mv = viewMatrix * vec4(wp, 1.0);
  float depth = max(-mv.z, 0.5);
  float sz = par.x * (0.7 + 0.6 * aSeed.z) * uScale / depth;
  gl_PointSize = clamp(sz, 1.5, 56.0);
  float tiny = clamp(sz / 1.5, 0.0, 1.0);
  vCol = mix(uColA[k], uColB[k], aSeed.x);
  vA = uAl[k].x * uFade * edge * tw * tiny * (1.0 - smoothstep(80.0, 150.0, depth));
  vShape = par.w; vRot = uTime * (0.8 + aSeed.y) + aSeed.z * 6.28; vAdd = uAl[k].y;
  gl_Position = projectionMatrix * mv;
}`;
const PART_FS = `
varying vec3 vCol; varying float vA, vShape, vRot, vAdd;
void main() {
  vec2 p = gl_PointCoord - 0.5; float r = length(p), a;
  if (vShape < 0.5) a = 1.0 - smoothstep(0.1, 0.5, r);                       // soft dot
  else if (vShape < 1.5) { float c = cos(vRot), s = sin(vRot); vec2 q = vec2(c * p.x - s * p.y, s * p.x + c * p.y); a = step(abs(q.x), 0.2) * step(abs(q.y), 0.4); } // leaf / flake: a little tumbling block
  else if (vShape < 2.5) { a = (smoothstep(0.5, 0.42, r) - smoothstep(0.36, 0.28, r)) * 0.9 + smoothstep(0.12, 0.0, length(p - vec2(-0.14, 0.14))) * 0.8; } // bubble
  else if (vShape < 3.5) { a = max(exp(-abs(p.x) * 22.0 - abs(p.y) * 3.0), exp(-abs(p.y) * 22.0 - abs(p.x) * 3.0)) + exp(-r * 9.0) * 0.6; } // sparkle cross
  else a = exp(-r * r * 14.0);                                               // big soft wisp
  a *= vA; if (a < 0.003) discard;
  gl_FragColor = vec4(vCol * a, a * (1.0 - vAdd));
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const BFLY_VS = `
attribute vec4 iA; attribute vec4 iB; attribute vec3 iC;
uniform float uTime, uFade;
varying vec2 vUv; varying vec3 vTint; varying float vDepth;
void main() {
  float side = sign(position.x);
  float flap = sin(uTime * 17.0 + iA.w * 6.2831) * 0.85 + 0.35;          // wing angle: up and down, hinged on the body line (z axis)
  float sc = iB.y * uFade;
  vec3 lp = vec3(position.x * cos(flap), abs(position.x) * sin(flap), position.z) * sc;
  float c = cos(iB.x), s = sin(iB.x);
  vec3 wp = vec3(iA.x + lp.x * c + lp.z * s, iA.y + lp.y + sin(uTime * 9.0 + iA.w * 6.0) * 0.03, iA.z - lp.x * s + lp.z * c);
  vUv = uv; vTint = iC;
  vec4 mv = viewMatrix * vec4(wp, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const BFLY_FS = `
uniform sampler2D uMap; uniform vec3 uSkyCol, uGndCol, uMinAmb, uSunCol, uFogColor; uniform float uFogNear, uFogFar;
varying vec2 vUv; varying vec3 vTint; varying float vDepth;
void main() {
  vec4 t = texture2D(uMap, vUv); if (t.a < 0.5) discard;
  vec3 col = t.rgb * vTint * (mix(uGndCol, uSkyCol, 0.8) + uMinAmb + uSunCol * 0.7) + t.rgb * vTint * 0.12;
  col = mix(col, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// ------------------------------------------------------------------ per-dimension particle looks
// cfg: [vel xyz, colour A, colour B, size, wobble, twinkle, shape, yMin, yMax (relative to the hero's feet), alpha, additive]
// shape 0 dot, 1 tumbling block (leaf / ash), 2 bubble, 3 sparkle, 4 wisp
const cfg = (vel, a, b, size, wob, tw, shape, y0, y1, alpha, add) => ({ vel, a: lin(a), b: lin(b), size, wob, tw, shape, y0, y1, alpha, add });
const NONE = cfg([0, 0, 0], '#000000', '#000000', 0.1, 0, 0, 0, 0, 1, 0, 1);
const LOOK = [
  // 0 Valley: golden pollen by day, fireflies at night
  { A: cfg([0.22, 0.07, 0.09], '#ffe27a', '#fff6c8', 0.12, 0.6, 0.45, 0, 0.3, 5.5, 0.85, 1), B: cfg([0, 0, 0], '#c8ff5a', '#fff08a', 0.2, 1.4, 0.95, 0, 0.4, 3, 1, 1), night: 1, dayA: 1 },
  // 1 Woods: falling leaves, teal-green fireflies at night
  { A: cfg([0.45, -0.85, 0.2], '#8fd14f', '#e0a43a', 0.2, 0.9, 0, 1, -0.5, 9, 0.95, 0), B: cfg([0, 0, 0], '#8affd0', '#d8ff7a', 0.2, 1.2, 0.95, 0, 0.4, 3.5, 1, 1), night: 1, dayA: 1 },
  // 2 Sand: wind dust and rising heat shimmer
  { A: cfg([2.6, -0.05, 0.7], '#e8cf96', '#f4e4b8', 0.1, 0.6, 0.2, 0, 0.2, 2.6, 0.7, 0), B: cfg([0.1, 0.32, 0], '#fff4d0', '#ffffff', 0.15, 0.4, 0.8, 0, 0.1, 2.8, 0.55, 1), night: 0, dayA: 1 },
  // 3 Water: bubbles drifting up from the shore air
  { A: cfg([0.1, 0.34, 0.05], '#cfeeff', '#ffffff', 0.22, 0.5, 0, 2, 0.2, 4.5, 0.8, 0), B: cfg([0, 0.1, 0], '#bff4ff', '#ffffff', 0.14, 0.4, 0.8, 3, 0.3, 3, 0.8, 1), night: 0, dayA: 1 },
  // 4 Mountains: a few seeds and glints on the wind
  { A: cfg([1.3, 0.05, 0.3], '#ffffff', '#e8f4ff', 0.1, 0.5, 0.1, 0, 0.3, 4, 0.45, 0), B: NONE, night: 0, dayA: 1 },
  // 5 Frost: light snow and ice glints
  { A: cfg([0.35, -0.95, 0.1], '#ffffff', '#e8f4ff', 0.13, 0.6, 0, 1, -0.5, 8, 0.95, 0), B: cfg([0, 0.02, 0], '#bfe8ff', '#ffffff', 0.18, 0.2, 0.9, 3, 0.2, 3, 0.8, 1), night: 0, dayA: 1 },
  // 6 Crystal: sparkles
  { A: cfg([0, 0.1, 0], '#9ff0ff', '#ff9af0', 0.22, 0.3, 0.85, 3, 0.2, 5, 0.9, 1), B: cfg([0, 0.2, 0], '#ffffff', '#b48cff', 0.12, 0.3, 0.7, 0, 0.2, 5, 0.8, 1), night: 0, dayA: 1 },
  // 7 Lava: embers and ash
  { A: cfg([0.3, 1.1, 0.1], '#ff8a2c', '#ffd23c', 0.12, 0.6, 0.6, 0, 0.2, 7, 1, 1), B: cfg([0.35, -0.45, 0.1], '#5a5452', '#8a8480', 0.14, 0.5, 0, 1, -0.5, 8, 0.8, 0), night: 0, dayA: 1 },
  // 8 Shadow: dark wisps and violet motes
  { A: cfg([0.1, 0.3, 0.05], '#1a0a30', '#2c1250', 0.75, 0.5, 0, 4, 0.2, 5, 0.5, 0), B: cfg([0, 0.45, 0], '#b44cff', '#e07cff', 0.12, 0.3, 0.7, 0, 0.2, 5, 0.9, 1), night: 0, dayA: 1 },
  // 9 Caves: dust in the lantern light, amber glints
  { A: cfg([0.06, 0.02, 0.04], '#ffe2a8', '#fff4d8', 0.07, 0.25, 0.5, 0, 0.3, 3.5, 0.6, 1), B: cfg([0, 0, 0], '#ffb84a', '#ffe08a', 0.13, 0.2, 0.9, 3, 0.3, 3, 0.8, 1), night: 0, dayA: 1 },
];

// ------------------------------------------------------------------ Life
export class Life {
  constructor(scene, world, camera, renderer) {
    this.scene = scene; this.world = world; this.camera = camera; this.renderer = renderer;
    this.off = false; // test / kill switch
    this.t = 0; this.q = -1; this.on = false; this.calm = 0;
    this.root = new THREE.Group(); this.root.name = 'life'; this.root.visible = false; scene.add(this.root);
    const LU = world.lightU || {};
    const lu = (k, d) => LU[k] || { value: d };
    this.U = {
      uTime: { value: 0 }, uHero: { value: new THREE.Vector3() }, uR: { value: 30 }, uCalm: { value: 0 }, uNight: { value: 0 },
      uMap: { value: null },
      uSkyCol: lu('uSkyCol', new THREE.Color(0.55, 0.6, 0.68)), uGndCol: lu('uGndCol', new THREE.Color(0.34, 0.32, 0.28)), uMinAmb: lu('uMinAmb', new THREE.Color(0.06, 0.065, 0.08)),
      uSunCol: lu('uSunCol', new THREE.Color(1, 0.95, 0.85)), uSunDirW: lu('uSunDirW', new THREE.Vector3(0.5, 0.8, 0.3)),
      uFogColor: { value: scene.fog ? scene.fog.color : new THREE.Color(0.6, 0.78, 0.95) }, uFogNear: { value: 60 }, uFogFar: { value: 620 },
    };
    this.tex = tileTex(); this.U.uMap.value = this.tex;

    // ---- grass: one instanced draw call (4 triangles per tuft)
    const quad = new THREE.BufferGeometry();
    quad.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0, 0, 0, -0.5, 0, 0, 0.5, 0, 1, 0.5, 0, 1, -0.5], 3));
    quad.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 0, 0, 1, 0, 1, 1, 0, 1], 2));
    quad.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const gg = this.gGeo = new THREE.InstancedBufferGeometry(); gg.index = quad.index; gg.attributes.position = quad.attributes.position; gg.attributes.uv = quad.attributes.uv;
    const inst = (n) => new THREE.InstancedBufferAttribute(new Float32Array(GCAP * n), n).setUsage(THREE.DynamicDrawUsage);
    this.aA = inst(4); this.aB = inst(4); this.aC = inst(3);
    gg.setAttribute('iA', this.aA); gg.setAttribute('iB', this.aB); gg.setAttribute('iC', this.aC); gg.instanceCount = 0;
    this.gMat = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: GRASS_VS, fragmentShader: GRASS_FS, side: THREE.DoubleSide, fog: false });
    this.grass = new THREE.Mesh(gg, this.gMat); this.grass.frustumCulled = false; this.grass.raycast = NOHIT; this.grass.name = 'life-grass'; this.grass.renderOrder = 0;
    this.root.add(this.grass);
    this.cache = new Map();   // chunk key -> { chunk, n, data }
    this.cell = [1e9, 1e9]; this.need = true; this.needT = 0; this.count = 0; this.vNear = 0; this.vAll = 0;

    // ---- particles: one Points object, positions computed in the shader around the hero
    const seed = new Float32Array(PMAX * 4), kind = new Float32Array(PMAX);
    let s = 91; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < PMAX; i++) { seed[i * 4] = rnd(); seed[i * 4 + 1] = rnd(); seed[i * 4 + 2] = rnd(); seed[i * 4 + 3] = rnd(); kind[i] = i % 10 < 7 ? 0 : 1; }
    const pg = this.pGeo = new THREE.BufferGeometry();
    pg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(PMAX * 3), 3)); pg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4)); pg.setAttribute('aKind', new THREE.BufferAttribute(kind, 1));
    this.PU = {
      uTime: this.U.uTime, uHero: this.U.uHero, uScale: { value: 600 }, uBox: { value: 30 }, uFade: { value: 0 }, uSun: { value: 1 },
      uVel: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uColA: { value: [new THREE.Color(), new THREE.Color()] }, uColB: { value: [new THREE.Color(), new THREE.Color()] },
      uPar: { value: [new THREE.Vector4(), new THREE.Vector4()] }, uYr: { value: [new THREE.Vector2(), new THREE.Vector2()] }, uAl: { value: [new THREE.Vector2(), new THREE.Vector2()] },
    };
    this.pMat = new THREE.ShaderMaterial({
      uniforms: this.PU, vertexShader: PART_VS, fragmentShader: PART_FS, transparent: true, depthWrite: false, fog: false,
      blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    });
    this.points = new THREE.Points(pg, this.pMat); this.points.frustumCulled = false; this.points.raycast = NOHIT; this.points.name = 'life-motes'; this.points.renderOrder = 3;
    this.root.add(this.points);
    this.look = -1; this.lookFade = 0; this.lookWant = -1; this.pFadeIn = 0;

    // ---- butterflies
    const wg = new THREE.BufferGeometry(), W = 0.2, L = 0.16;
    wg.setAttribute('position', new THREE.Float32BufferAttribute([-W, 0, -L, 0, 0, -L, 0, 0, L, -W, 0, L, 0, 0, -L, W, 0, -L, W, 0, L, 0, 0, L], 3));
    wg.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0, 0, 1, 1, 1], 2));
    wg.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
    const bg = this.bGeo = new THREE.InstancedBufferGeometry(); bg.index = wg.index; bg.attributes.position = wg.attributes.position; bg.attributes.uv = wg.attributes.uv;
    const bi = (n) => new THREE.InstancedBufferAttribute(new Float32Array(BMAX * n), n).setUsage(THREE.DynamicDrawUsage);
    this.bA = bi(4); this.bB = bi(4); this.bC = bi(3);
    bg.setAttribute('iA', this.bA); bg.setAttribute('iB', this.bB); bg.setAttribute('iC', this.bC); bg.instanceCount = 0;
    this.bTex = wingTex();
    this.BU = { uTime: this.U.uTime, uFade: { value: 0 }, uMap: { value: this.bTex }, uSkyCol: this.U.uSkyCol, uGndCol: this.U.uGndCol, uMinAmb: this.U.uMinAmb, uSunCol: this.U.uSunCol, uFogColor: this.U.uFogColor, uFogNear: this.U.uFogNear, uFogFar: this.U.uFogFar };
    this.bMat = new THREE.ShaderMaterial({ uniforms: this.BU, vertexShader: BFLY_VS, fragmentShader: BFLY_FS, side: THREE.DoubleSide, fog: false });
    this.bfly = new THREE.Mesh(bg, this.bMat); this.bfly.frustumCulled = false; this.bfly.raycast = NOHIT; this.bfly.name = 'life-butterflies'; this.bfly.visible = false;
    this.root.add(this.bfly);
    const BC = ['#ff9a2a', '#5ab0ff', '#ffe14a', '#ff6aa8', '#ffffff', '#b48cff', '#ff7a4a', '#7ae0a0'];
    this.bf = [];
    for (let i = 0; i < BMAX; i++) {
      const c = lin(BC[i % BC.length]);
      this.bf.push({ x: 0, y: 0, z: 0, hd: Math.random() * TAU, sp: 0.9 + Math.random() * 0.5, ph: Math.random(), sc: 0.9 + Math.random() * 0.4 });
      this.bC.setXYZ(i, c[0], c[1], c[2]);
    }
    this.bFade = 0; this.bSpawn = true; this.bCount = 0;
    this.stats = { draws: 0, grass: 0, tris: 0 };
  }

  // ---- grass generation for one chunk: deterministic from block data and position hashes
  _build(cx, cz, chunk) {
    const w = this.world, col = w.colCache(cx, cz), d = chunk.data, out = [];
    const X0 = cx * 16, Z0 = cz * 16;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const ci = x + z * 16;
      if (col.city[ci] || col.road[ci] || col.lvl[ci] > 0) continue;
      const zone = col.zone[ci], zt = ZONE_TUFT[zone] || 0; if (zt === 0) continue;
      // first non-air block from the sky; leaves over grass do not count as a roof, anything else does
      let y = WH - 1, id = 0;
      while (y > 0 && (id = d[ci + y * 256]) === 0) y--;
      if (LEAFY.has(id)) { while (y > 0 && (LEAFY.has(id = d[ci + y * 256]) || id === 0)) y--; }
      const K = KIND[id]; if (!K) continue;
      if (K.zones && !K.zones.includes(zone)) continue;
      if (id === B.SAND && col.h[ci] <= 22) continue;
      const wx = X0 + x, wz = Z0 + z, top = y + 1;
      if (d[ci + top * 256] !== 0 && !LEAFY.has(d[ci + top * 256])) continue;
      let shade = 1; for (let k = 1; k <= 8 && top + k < WH; k++) if (LEAFY.has(d[ci + (top + k) * 256])) { shade = 0.62; break; } // under a canopy
      const patch = vnoise(wx / 5.5, wz / 5.5, 402);
      const r0 = hash2(wx, wz, 401);
      const dens = K.n * zt * (0.45 + patch * 1.1);
      if (patch > 0.14 || K.n < 0.6) {
        let n = r0 < dens * 0.12 ? 0 : (r0 < dens * 0.5 ? 1 : 2); if (K.n < 0.6) n = r0 < K.n * zt ? 1 : 0;
        for (let i = 0; i < n; i++) {
          const r1 = hash2(wx, wz, 410 + i), r2 = hash2(wx, wz, 420 + i), r3 = hash2(wx, wz, 430 + i), r4 = hash2(wx, wz, 440 + i), r5 = hash2(wx, wz, 450 + i);
          const v = 0.85 + r3 * 0.4, hh = (0.34 + r4 * 0.3) * K.h;
          const base = K.rgb, o = out.length;
          out.push(wx + 0.12 + r1 * 0.76, top, wz + 0.12 + r2 * 0.76, r5 * 3.1416, (0.85 + r4 * 0.4), hh, 0, r1 * r2 + r3,
            base[0] * v * shade * (1.04 - r5 * 0.1), base[1] * v * shade, base[2] * v * shade * (0.92 + r1 * 0.2), hash2(wx, wz, 470 + i) * (i === 0 ? 0.85 : 1)); // i=0 tufts survive thin quality first
        }
      }
      const fz = ZONE_FL[zone] * K.fl;
      if (fz > 0 && K.fp) {
        const rf = hash2(wx, wz, 480), pf = 0.25 + vnoise(wx / 9, wz / 9, 403) * 1.5;
        if (rf < fz * pf) {
          const pc = Math.floor(vnoise(wx / 7, wz / 7, 404) * K.fp.length * 0.999), pick = hash2(wx, wz, 481) < 0.62 ? pc : Math.floor(hash2(wx, wz, 482) * K.fp.length);
          const c = K.fp[clamp(pick, 0, K.fp.length - 1)], r1 = hash2(wx, wz, 483), r2 = hash2(wx, wz, 484), r3 = hash2(wx, wz, 485);
          out.push(wx + 0.15 + r1 * 0.7, top, wz + 0.15 + r2 * 0.7, r3 * 3.1416, 0.62 + r1 * 0.14, 0.6 + r2 * 0.26, 1, r3,
            c[0] * shade, c[1] * shade, c[2] * shade, hash2(wx, wz, 486) * 0.9);
        }
      }
    }
    return { chunk, n: out.length / STRIDE, data: new Float32Array(out) };
  }

  _assemble(hx, hz, R, qd, flowers, cap) {
    const A = this.aA.array, Bb = this.aB.array, C = this.aC.array;
    const list = [];
    const r2 = (R + 3) * (R + 3), cr = Math.ceil((R + 3) / 16);
    const hcx = Math.floor(hx / 16), hcz = Math.floor(hz / 16);
    for (let dz = -cr; dz <= cr; dz++) for (let dx = -cr; dx <= cr; dx++) {
      const e = this.cache.get(key(hcx + dx, hcz + dz)); if (!e || !e.n) continue;
      const mx = (hcx + dx) * 16 + 8 - hx, mz = (hcz + dz) * 16 + 8 - hz;
      list.push([mx * mx + mz * mz, e]);
    }
    list.sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (const [, e] of list) {
      const dt = e.data;
      for (let i = 0; i < e.n; i++) {
        const o = i * STRIDE;
        const isFl = dt[o + 6] > 0.5;
        if (dt[o + 11] >= (isFl ? flowers : qd)) continue;
        const ex = dt[o] - hx, ez = dt[o + 2] - hz; if (ex * ex + ez * ez > r2) continue;
        if (n >= cap) break;
        A[n * 4] = dt[o]; A[n * 4 + 1] = dt[o + 1]; A[n * 4 + 2] = dt[o + 2]; A[n * 4 + 3] = dt[o + 3];
        Bb[n * 4] = dt[o + 4]; Bb[n * 4 + 1] = dt[o + 5]; Bb[n * 4 + 2] = dt[o + 6]; Bb[n * 4 + 3] = dt[o + 7];
        C[n * 3] = dt[o + 8]; C[n * 3 + 1] = dt[o + 9]; C[n * 3 + 2] = dt[o + 10];
        n++;
      }
    }
    this.count = n; this.gGeo.instanceCount = n;
    this.aA.needsUpdate = this.aB.needsUpdate = this.aC.needsUpdate = true;
    this.aA.clearUpdateRanges && this.aA.clearUpdateRanges();
    if (this.aA.addUpdateRange) { this.aA.addUpdateRange(0, n * 4); this.aB.addUpdateRange(0, n * 4); this.aC.addUpdateRange(0, n * 3); }
  }

  // a tuft that no longer stands on grass (the block was dug or built over): rebuild that chunk next frame
  _validate(nNear, nAll) {
    const n = this.count; if (!n) return;
    const A = this.aA.array, w = this.world;
    const step = (i) => {
      const x = Math.floor(A[i * 4]), y = Math.floor(A[i * 4 + 1]) - 1, z = Math.floor(A[i * 4 + 2]);
      const cx = x >> 4, cz = z >> 4, c = w.chunks.get(key(cx, cz)), e = this.cache.get(key(cx, cz));
      if (!c || !e) return;
      const dd = c.data, ci = (x & 15) + (z & 15) * 16;
      if (e.chunk !== c || !KIND[dd[ci + y * 256]] || !((dd[ci + (y + 1) * 256]) === 0 || LEAFY.has(dd[ci + (y + 1) * 256]))) { this.cache.delete(key(cx, cz)); this.need = true; this.needT = 0; }
    };
    const near = Math.min(n, 700);
    for (let k = 0; k < nNear; k++) { this.vNear = (this.vNear + 1) % near; step(this.vNear); }
    for (let k = 0; k < nAll; k++) { this.vAll = (this.vAll + 1) % n; step(this.vAll); }
  }

  _look(zone, under) {
    if (zone === 9) return under ? 9 : 4; // the cave massif: lantern dust inside, mountain wind outside
    return zone;
  }
  _setLook(i) {
    const L = LOOK[i], P = this.PU;
    [L.A, L.B].forEach((c, k) => {
      P.uVel.value[k].set(...c.vel); P.uColA.value[k].setRGB(...c.a); P.uColB.value[k].setRGB(...c.b);
      P.uPar.value[k].set(c.size, c.wob, c.tw, c.shape); P.uYr.value[k].set(c.y0, c.y1); P.uAl.value[k].set(c.alpha, c.add);
    });
    this.look = i;
  }

  // st: { on, x, y, z (hero feet), zone, nightF, underground, underwater, inCity, fight, q (0..2), fog: scene.fog }
  update(dt, st) {
    dt = Math.min(dt || 0.016, 0.1);
    if (!this.opt) this.opt = { grass: true, air: true, env: true }; // player switches (Settings > Graphics)
    const show = !!st.on && !st.underwater && !this.off;
    if (!show) { if (this.root.visible) this.hide(); return; }
    this.t += dt; this.U.uTime.value = this.t;
    const q = st.q | 0, G = GQ[q];
    if (q !== this.q) { this.q = q; this.need = true; this.needT = 0; this.cell[0] = 1e9; this.nBf = BQ[q]; }
    if (!this.root.visible) { this.root.visible = true; this.need = true; this.needT = 0; this.cell[0] = 1e9; this.bSpawn = true; }
    const U = this.U, fog = this.scene.fog;
    U.uHero.value.set(st.x, st.y, st.z); U.uR.value = G.R; U.uNight.value = st.nightF;
    if (fog) { U.uFogNear.value = fog.near; U.uFogFar.value = fog.far; }
    this.calm += ((st.fight ? 1 : 0) - this.calm) * Math.min(1, dt * 3); U.uCalm.value = this.calm;

    // ---- grass ring: no grass in caves, in the city or under roofs (those columns are skipped when planting)
    const grassOn = !st.underground && !st.inCity && this.opt.grass;
    this.grass.visible = grassOn;
    if (grassOn) {
      const cx = Math.floor(st.x / 4), cz = Math.floor(st.z / 4);
      if (cx !== this.cell[0] || cz !== this.cell[1]) { this.cell[0] = cx; this.cell[1] = cz; this.need = true; this.needT = 0; }
      if (this.need && (this.needT -= dt) <= 0) {
        const R = G.R, cr = Math.ceil((R + 3) / 16), hcx = Math.floor(st.x / 16), hcz = Math.floor(st.z / 16), t0 = performance.now();
        let missing = 0, built = 0;
        const todo = [];
        for (let dz = -cr; dz <= cr; dz++) for (let dx = -cr; dx <= cr; dx++) {
          const k = key(hcx + dx, hcz + dz), e = this.cache.get(k);
          const ch = this.world.chunks.get(k);
          if (e && ch === e.chunk) continue;
          if (!ch || !ch.data) { missing++; continue; }
          todo.push([dx * dx + dz * dz, hcx + dx, hcz + dz, ch, k]);
        }
        todo.sort((a, b) => a[0] - b[0]);
        for (const [, ax, az, ch, k] of todo) {
          if (built > 0 && performance.now() - t0 > 2.5) { missing++; continue; }
          this.cache.set(k, this._build(ax, az, ch)); built++;
        }
        this._assemble(st.x, st.z, R, G.dens, G.flowers, G.cap);
        this.need = missing > 0; this.needT = missing > 0 ? 0.25 : 0;
        if (built > 0 && missing > 0) this.needT = 0;
        if (this.cache.size > 90) for (const k of this.cache.keys()) { const cx2 = Math.floor(k / 4096), cz2 = k % 4096; if (Math.abs(cx2 - hcx) > cr + 3 || Math.abs(cz2 - hcz) > cr + 3) this.cache.delete(k); }
      }
      this._validate(30, 14);
    }

    // ---- particles
    const lk = this._look(st.zone, st.underground), pn = st.inCity || !this.opt.air ? 0 : PQ[q];
    if (lk !== this.look) { this.lookFade -= dt * 2.5; if (this.lookFade <= 0) { this.lookFade = 0; this._setLook(lk); } }
    else if (this.lookFade < 1) this.lookFade = Math.min(1, this.lookFade + dt * 1.2);
    const L = LOOK[this.look < 0 ? 0 : this.look], P = this.PU, nf = clamp(st.nightF, 0, 1);
    // main: day looks fade a little at night; secondary: fireflies exist only at night (night:1), the rest all day
    P.uAl.value[0].x = L.A.alpha * (this.look === 0 ? 1 - nf * 0.8 : 1);
    P.uAl.value[1].x = L.B.alpha * (L.night ? sm(0.35, 0.75, nf) : 1);
    P.uFade.value = this.lookFade * (pn ? 1 : 0);
    P.uBox.value = st.underground ? 20 : 30;
    const dh = this.renderer.getDrawingBufferSize ? this.renderer.getDrawingBufferSize(_sz).y : 390;
    P.uScale.value = dh * 0.5 / Math.tan(this.camera.fov * Math.PI / 360);
    this.pGeo.setDrawRange(0, pn);
    this.points.visible = pn > 0 && this.look >= 0 && this.lookFade > 0.01;

    // ---- butterflies: Valley and Woods by day, a few around the hero
    const bwant = (st.zone === 0 || st.zone === 1) && !st.underground && !st.inCity && nf < 0.35 && BQ[q] > 0 && this.opt.env ? 1 : 0;
    this.bFade += (bwant - this.bFade) * Math.min(1, dt * 1.5);
    this.bfly.visible = this.bFade > 0.02;
    if (this.bfly.visible) this._flutter(dt, st, BQ[q]);
    this.BU.uFade.value = this.bFade;
    this.stats.draws = (this.grass.visible && this.count ? 1 : 0) + (this.points.visible ? 1 : 0) + (this.bfly.visible ? 1 : 0);
    this.stats.grass = this.count; this.stats.tris = (this.grass.visible ? this.count * 4 : 0) + (this.bfly.visible ? BQ[q] * 4 : 0);
  }

  _flutter(dt, st, n) {
    const w = this.world, t = this.t;
    this.bGeo.instanceCount = n;
    for (let i = 0; i < n; i++) {
      const b = this.bf[i];
      let dx = b.x - st.x, dz = b.z - st.z, d = Math.hypot(dx, dz);
      if (this.bSpawn || d > 26) { // (re)appear 7..20 blocks from the hero, in front of the hero rather than behind
        const a = Math.random() * TAU, r = 7 + Math.random() * 13; b.x = st.x + Math.cos(a) * r; b.z = st.z + Math.sin(a) * r; b.y = st.y + 1; b.hd = Math.random() * TAU; dx = b.x - st.x; dz = b.z - st.z; d = r;
      }
      b.hd += (Math.sin(t * 1.7 + b.ph * 9) + 0.6 * Math.sin(t * 3.3 + b.ph * 21)) * 1.5 * dt;
      if (d > 19) { const to = Math.atan2(-dz, -dx), da = Math.atan2(Math.sin(to - b.hd), Math.cos(to - b.hd)); b.hd += da * Math.min(1, dt * 1.6); }
      const sp = b.sp * (0.8 + 0.3 * Math.sin(t * 2.1 + b.ph * 7));
      b.x += Math.cos(b.hd) * sp * dt; b.z += Math.sin(b.hd) * sp * dt;
      const gx = Math.floor(b.x), gz = Math.floor(b.z), h = w.colH(gx, gz), g = Math.max(h + 1, 21);
      const wantY = g + 0.8 + (0.55 + 0.3 * Math.sin(t * 0.7 + b.ph * 5)) * (0.5 + 0.5 * Math.sin(t * 0.37 + b.ph * 3)) + 0.4;
      b.y += (wantY - b.y) * Math.min(1, dt * 2);
      this.bA.setXYZW(i, b.x, b.y + Math.sin(t * 6 + b.ph * 10) * 0.05, b.z, b.ph);
      this.bB.setXYZW(i, -b.hd + Math.PI / 2, b.sc, 0, 0);
    }
    this.bSpawn = false;
    this.bA.needsUpdate = this.bB.needsUpdate = this.bC.needsUpdate = true;
  }

  hide() { // menu, map, city, underwater, title: nothing is drawn, the cache is kept (it is only a few hundred KB)
    this.root.visible = false; this.bSpawn = true;
  }
  // leaving the world: forget everything planted so a new world / account starts clean
  clear() { this.cache.clear(); this.count = 0; this.gGeo.instanceCount = 0; this.need = true; this.cell[0] = 1e9; this.hide(); }

  dispose() {
    this.scene.remove(this.root);
    this.cache.clear();
    for (const g of [this.gGeo, this.pGeo, this.bGeo]) g.dispose();
    for (const m of [this.gMat, this.pMat, this.bMat]) m.dispose();
    this.tex.dispose(); this.bTex.dispose();
  }
}
const _sz = new THREE.Vector2();
