// Adventure of Dimensions — potion / buff auras worn by heroes (pure visuals, no gameplay).
//
//   const auras = new Auras(scene);          // one per game
//   auras.set(model, list);                  // every frame (or on change) per hero model; list = [{ k, left, total, elem?, color? }]
//                                            //   k: AURA_KINDS key (unknown kinds get a soft sparkle in `color` or white)
//                                            //   left/total in seconds (left = Infinity / missing -> steady)
//                                            //   kinds missing from the list fade out; [] removes everything
//   auras.update(dt, time);                  // once per frame
//   auras.forget(model);                     // model left the scene: free its effects (also automatic when the
//                                            //   model has no parent or set() stopped being called for it)
//   AURA_KINDS = { k: { name, color } }      // HUD colours
//
// Look: every effect is a handful of procedural sprites (no per-particle state) written into ONE THREE.Points per hero
// (one draw call per hero, shared shader material + canvas atlas, no lights). A sprite can be additive (glow) or
// normal-blended (leaves, drops, clouds) via premultiplied alpha. Effects sit at their own spots so several read together:
// feet (Mending, Swiftness, cloud puffs), hands (Might, Rune Oil), body shell (Ironskin, Heat ward), waist/chest orbits
// (Lifeblood, Keen Eye), upper body (Scholar, Lucky), head (Focus crown, Water breathing dome), shoulder (Phoenix), back (wings).
// Ending: with total > 10 s, the last 10 s blink (slow -> fast, fainter toward 0) and the last 1.5 s dissolve outward.
import * as THREE from 'three';

export const AURA_KINDS = {
  heal_regen: { name: 'Mending', color: 0x5cf07a },
  atk: { name: 'Might', color: 0xff6a2c },
  guard: { name: 'Ironskin', color: 0x8ec2ff },
  speed: { name: 'Swiftness', color: 0x9ff4ff },
  cdr: { name: 'Focus', color: 0xb48cff },
  crit: { name: 'Keen Eye', color: 0xffd23c },
  lifesteal: { name: 'Lifeblood', color: 0xe8203e },
  xp: { name: 'Scholar', color: 0x8fd8ff },
  coin: { name: 'Lucky', color: 0xc8f040 },
  elem: { name: 'Rune Oil', color: 0xfff0b0 },
  phoenix: { name: 'Phoenix Blessing', color: 0xffa630 },
  breath: { name: 'Water breathing', color: 0x4fb0ff },
  fly: { name: 'Flying', color: 0xdff2ff },
  heat: { name: 'Heat ward', color: 0xff7a2c },
};
const ELEM_TINT = { earth: 0x8fd14f, fire: 0xff6a2c, water: 0x3cb8ff, wind: 0xb8f0ff, none: 0xffd76a };

const TAU = Math.PI * 2, PI = Math.PI, CAP = 80;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const fr = (v) => v - Math.floor(v);
const _c = new THREE.Color(), LIN = new Map();
const lin = (hex) => { let a = LIN.get(hex); if (!a) { _c.setHex(hex); LIN.set(hex, a = [_c.r, _c.g, _c.b]); } return a; };
const mix = (a, b, k, out) => { out[0] = a[0] + (b[0] - a[0]) * k; out[1] = a[1] + (b[1] - a[1]) * k; out[2] = a[2] + (b[2] - a[2]) * k; return out; };

// ---------------------------------------------------------------- sprite atlas (4 x 4 cells, drawn once on a canvas)
const CELL = { glow: 0, spark: 1, star: 2, leaf: 3, hex: 4, runeA: 5, runeB: 6, dash: 7, drop: 8, page: 9, clover: 10, coin: 11, feather: 12, bubble: 13, flame: 14, puff: 15 };
let ATLAS = null, MAT = null;
function atlas() {
  if (ATLAS) return ATLAS;
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S * 4;
  const g = cv.getContext('2d');
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * S + S / 2, ((i / 4) | 0) * S + S / 2); g.beginPath(); g.rect(-S / 2 + 2, -S / 2 + 2, S - 4, S - 4); g.clip(); fn(); g.restore(); };
  const rad = (r, stops) => { const gr = g.createRadialGradient(0, 0, 0, 0, 0, r); for (const [o, c] of stops) gr.addColorStop(o, c); return gr; };
  const W = (a) => `rgba(255,255,255,${a})`, Gy = (v, a = 1) => `rgba(${v},${v},${v},${a})`;
  const star = (n, r0, r1) => { g.beginPath(); for (let i = 0; i < n * 2; i++) { const a = -PI / 2 + i * PI / n, r = i & 1 ? r1 : r0; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
  cell(CELL.glow, () => { g.fillStyle = rad(56, [[0, W(1)], [0.25, W(0.7)], [0.6, W(0.22)], [1, W(0)]]); g.fillRect(-64, -64, 128, 128); });
  cell(CELL.spark, () => {
    g.fillStyle = rad(26, [[0, W(1)], [1, W(0)]]); g.fillRect(-64, -64, 128, 128);
    g.fillStyle = W(1); star(4, 50, 8); g.fill(); g.fillStyle = W(0.55); g.rotate(PI / 4); star(4, 24, 6); g.fill();
  });
  cell(CELL.star, () => {
    g.fillStyle = rad(54, [[0, W(0.35)], [1, W(0)]]); g.fillRect(-64, -64, 128, 128);
    g.fillStyle = Gy(225); star(5, 46, 20); g.fill(); g.fillStyle = W(1); star(5, 36, 15); g.fill(); g.fillStyle = Gy(255); g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill();
  });
  cell(CELL.leaf, () => {
    g.rotate(-0.5); g.fillStyle = Gy(235); g.beginPath(); g.moveTo(0, -46); g.quadraticCurveTo(36, -8, 0, 44); g.quadraticCurveTo(-36, -8, 0, -46); g.fill();
    g.strokeStyle = Gy(255); g.lineWidth = 5; g.beginPath(); g.moveTo(0, -38); g.lineTo(0, 52); g.stroke();
    g.fillStyle = W(0.55); g.beginPath(); g.ellipse(-9, -10, 6, 14, 0.3, 0, TAU); g.fill();
  });
  cell(CELL.hex, () => {
    const hx = (r) => { g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * PI / 3 + PI / 6; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); };
    hx(46); g.fillStyle = W(0.22); g.fill(); g.lineWidth = 7; g.strokeStyle = W(1); g.stroke(); hx(30); g.lineWidth = 2.5; g.strokeStyle = W(0.5); g.stroke();
  });
  const rune = (i, path) => cell(i, () => {
    g.fillStyle = rad(56, [[0, W(0.35)], [1, W(0)]]); g.fillRect(-64, -64, 128, 128);
    g.strokeStyle = W(1); g.lineWidth = 7; g.lineCap = g.lineJoin = 'round'; g.beginPath(); path(); g.stroke();
  });
  rune(CELL.runeA, () => { g.moveTo(0, -38); g.lineTo(0, 38); g.moveTo(0, -38); g.lineTo(24, -14); g.moveTo(0, -6); g.lineTo(-24, 18); g.moveTo(-14, 38); g.lineTo(14, 38); });
  rune(CELL.runeB, () => { g.moveTo(-26, -34); g.lineTo(26, 0); g.lineTo(-26, 34); g.moveTo(26, -34); g.lineTo(26, 34); g.moveTo(-26, -34); g.lineTo(-26, 34); });
  cell(CELL.dash, () => { g.fillStyle = rad(1, [[0, W(1)], [0.5, W(0.6)], [1, W(0)]]); g.save(); g.scale(56, 9); g.beginPath(); g.arc(0, 0, 1, 0, TAU); g.fill(); g.restore(); });
  cell(CELL.drop, () => {
    g.fillStyle = Gy(215); g.beginPath(); g.moveTo(0, -46); g.bezierCurveTo(10, -24, 32, 2, 30, 18); g.arc(0, 18, 30, 0, PI); g.bezierCurveTo(-32, 2, -10, -24, 0, -46); g.fill();
    g.fillStyle = W(0.95); g.beginPath(); g.ellipse(-11, 14, 6, 11, 0.35, 0, TAU); g.fill();
  });
  cell(CELL.page, () => { // little open book
    g.fillStyle = Gy(240); g.beginPath(); g.moveTo(0, -18); g.quadraticCurveTo(-24, -30, -46, -22); g.lineTo(-46, 28); g.quadraticCurveTo(-24, 20, 0, 32); g.quadraticCurveTo(24, 20, 46, 28); g.lineTo(46, -22); g.quadraticCurveTo(24, -30, 0, -18); g.fill();
    g.strokeStyle = Gy(150); g.lineWidth = 3.5; g.beginPath(); g.moveTo(0, -16); g.lineTo(0, 30);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { g.moveTo(s * 8, -8 + i * 11); g.lineTo(s * 36, -11 + i * 11); } g.stroke();
  });
  cell(CELL.clover, () => {
    g.fillStyle = Gy(235); for (let i = 0; i < 4; i++) { g.save(); g.rotate(i * PI / 2 + PI / 4); g.beginPath(); g.arc(-9, -20, 15, 0, TAU); g.arc(9, -20, 15, 0, TAU); g.moveTo(0, 0); g.lineTo(-20, -18); g.lineTo(20, -18); g.fill(); g.restore(); }
    g.strokeStyle = Gy(235); g.lineWidth = 6; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(8, 30, 22, 46); g.stroke();
    g.fillStyle = W(1); g.beginPath(); g.arc(0, 0, 7, 0, TAU); g.fill();
  });
  cell(CELL.coin, () => {
    g.fillStyle = Gy(200); g.beginPath(); g.arc(0, 0, 40, 0, TAU); g.fill(); g.fillStyle = Gy(255); g.beginPath(); g.arc(0, 0, 31, 0, TAU); g.fill();
    g.fillStyle = Gy(190); star(4, 20, 7); g.fill(); g.fillStyle = W(1); g.beginPath(); g.ellipse(-16, -18, 6, 10, 0.7, 0, TAU); g.fill();
  });
  cell(CELL.feather, () => { // quill at the bottom, tip up
    g.fillStyle = Gy(245); g.beginPath(); g.moveTo(0, -54); g.bezierCurveTo(24, -30, 22, 20, 3, 42); g.lineTo(-3, 42); g.bezierCurveTo(-22, 20, -24, -30, 0, -54); g.fill();
    g.strokeStyle = Gy(175); g.lineWidth = 2.5; g.beginPath();
    for (let i = 0; i < 6; i++) { const y = -36 + i * 12; g.moveTo(0, y + 6); g.lineTo(-15, y - 4); g.moveTo(0, y + 6); g.lineTo(15, y - 4); } g.stroke();
    g.strokeStyle = Gy(255); g.lineWidth = 4; g.beginPath(); g.moveTo(0, -48); g.lineTo(0, 58); g.stroke();
  });
  cell(CELL.bubble, () => {
    g.fillStyle = rad(56, [[0, W(0.05)], [0.72, W(0.14)], [0.92, W(0.75)], [1, W(0)]]); g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.fill();
    g.fillStyle = W(0.9); g.beginPath(); g.ellipse(-22, -24, 8, 14, 0.75, 0, TAU); g.fill(); g.beginPath(); g.arc(-34, -6, 4, 0, TAU); g.fill();
  });
  cell(CELL.flame, () => {
    const gr = g.createLinearGradient(0, 46, 0, -50); gr.addColorStop(0, W(1)); gr.addColorStop(0.6, W(0.85)); gr.addColorStop(1, W(0.1));
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -52); g.bezierCurveTo(10, -24, 32, -6, 30, 16); g.arc(0, 16, 30, 0, PI); g.bezierCurveTo(-32, -6, -6, -16, -10, -34); g.bezierCurveTo(-2, -28, 2, -38, 0, -52); g.fill();
    g.fillStyle = rad(18, [[0, W(1)], [1, W(0)]]); g.translate(0, 20); g.fillRect(-30, -30, 60, 60);
  });
  cell(CELL.puff, () => {
    for (const [x, y, r] of [[-22, 8, 24], [20, 10, 22], [0, -6, 30], [0, 16, 26]]) { g.fillStyle = rad(r, [[0, W(1)], [0.7, W(0.9)], [1, W(0)]]); g.save(); g.translate(x, y); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fill(); g.restore(); }
  });
  ATLAS = new THREE.CanvasTexture(cv); ATLAS.generateMipmaps = true; ATLAS.minFilter = THREE.LinearMipmapLinearFilter; ATLAS.magFilter = THREE.LinearFilter;
  return ATLAS;
}
function material() {
  if (MAT) return MAT;
  MAT = new THREE.ShaderMaterial({
    uniforms: { map: { value: atlas() }, uH: { value: 800 } },
    vertexShader: `attribute vec4 col; attribute vec4 dat; attribute float lift; uniform float uH;
varying vec4 vC; varying vec3 vD;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xyz += normalize(-mv.xyz) * lift;
  gl_Position = projectionMatrix * mv;
  vC = col; vD = vec3(dat.x, dat.z, dat.w);
  gl_PointSize = dat.x > 0.0 ? clamp(dat.y * uH * 0.5 * projectionMatrix[1][1] / max(0.05, -mv.z), 0.0, 400.0) : 0.0;
}`,
    fragmentShader: `uniform sampler2D map; varying vec4 vC; varying vec3 vD;
void main(){
  vec2 p = gl_PointCoord - 0.5; float c = cos(vD.y), s = sin(vD.y); p = vec2(c * p.x - s * p.y, s * p.x + c * p.y) + 0.5;
  if (p.x < 0.0 || p.y < 0.0 || p.x > 1.0 || p.y > 1.0) discard;
  vec4 t = texture2D(map, vec2((mod(vD.z, 4.0) + p.x) * 0.25, 1.0 - (floor(vD.z * 0.25) + p.y) * 0.25));
  float a = t.a * vD.x; if (a < 0.004) discard;
  gl_FragColor = vec4(vC.rgb * t.rgb * a, a * (1.0 - vC.a));
  #include <colorspace_fragment>
}`,
    transparent: true, depthWrite: false, depthTest: true, fog: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  });
  return MAT;
}

// ---------------------------------------------------------------- effect designs
// fn(c, E, t): c.e(x, y, z, size, cell, rgb, alpha, rot, add, lift) emits one sprite in hero-local metres (origin at feet,
// +Z forward, +X = right-arm side); c.hand / c.handL / c.head are local [x, y, z] of the weapon hand, the other hand and the
// head centre. add 0 = normal blend, 1 = additive.
const K = {};
const def = (k, fn, need = 0) => { K[k] = { fn, need }; };
const _m = [0, 0, 0];
const L = lin;
def('heal_regen', (c, E, t) => {
  const g = L(0x8cff6a), hi = L(0xe8ffd0), lo = L(0x4ef08a);
  c.e(0, 0.15, 0, 0.8, CELL.glow, g, 0.2 + 0.07 * Math.sin(t * 2.2), 0, 0.7, 0.9);
  for (let i = 0; i < 6; i++) {
    const u = fr(t * 0.42 + i / 6), a = i * 2.4 + u * 2.2 + t * 0.35, r = 0.62 - 0.2 * u, al = Math.pow(Math.sin(PI * u), 0.6);
    if (i & 1) c.e(Math.cos(a) * r, 0.1 + u * 1.8, Math.sin(a) * r, 0.2, CELL.spark, hi, al, t * 2 + i, 0.6, 0.05);
    else c.e(Math.cos(a) * r, 0.1 + u * 1.65, Math.sin(a) * r, 0.32, CELL.leaf, i % 4 ? lo : g, al, Math.sin(t * 2.5 + i) * 0.8 + i, 0.45, 0.05);
  }
});
def('atk', (c, E, t) => {
  const r = L(0xff2a10), o = L(0xff7a24), y = L(0xffc35a), pu = 0.5 + 0.5 * Math.sin(t * 6);
  for (const h of [c.hand, c.handL]) {
    c.e(h[0], h[1], h[2], 0.5 + 0.12 * pu, CELL.glow, r, 0.6 + 0.3 * pu, 0, 0.35, 0.15);
    c.e(h[0], h[1], h[2], 0.26, CELL.glow, y, 0.6 + 0.4 * pu, 0, 0.8, 0.18);
  }
  for (let i = 0; i < 4; i++) {
    const h = i & 1 ? c.handL : c.hand, u = fr(t * 0.85 + i / 4), a = i * 1.9 + t * 3;
    c.e(h[0] + Math.cos(a) * 0.12, h[1] + u * 0.9, h[2] + Math.sin(a) * 0.12, 0.17 * (1 - 0.4 * u), CELL.flame, mix(y, r, u, _m), 1 - u * u, 0, 0.4, 0.12);
  }
}, 1);
def('guard', (c, E, t) => {
  const s = L(0x6aa8ff), w = L(0xe8f4ff);
  const R = [[0.38, 4, 0], [0.92, 4, 0.5], [1.46, 3, 0.25]];
  for (let j = 0; j < 3; j++) for (let i = 0; i < R[j][1]; i++) {
    const a = (i + R[j][2]) / R[j][1] * TAU + t * 0.25 * (j & 1 ? -1 : 1), y = R[j][0], rr = j === 2 ? 0.46 : 0.58;
    const wave = 0.5 + 0.5 * Math.sin(t * 2.6 - y * 3.5 + a * 0.5), al = 0.3 + 0.7 * wave * wave * wave;
    c.e(Math.cos(a) * rr, y, Math.sin(a) * rr, 0.42, CELL.hex, wave > 0.8 ? w : s, al, 0, 0.3, 0);
  }
});
def('speed', (c, E, t) => {
  const cy = L(0x3fd8ff), w = L(0xffffff);
  for (let j = 0; j < 3; j++) {
    const a0 = t * 5.5 + j * TAU / 3, y = 0.2 + 0.26 * j + 0.06 * Math.sin(t * 3 + j), rr = 0.55 - 0.05 * j;
    for (let k = 0; k < 3; k++) {
      const a = a0 - k * 0.38;
      c.e(Math.cos(a) * rr, y + k * 0.03, Math.sin(a) * rr, (0.42 - k * 0.08), CELL.dash, k ? cy : w, 1 - k * 0.28, c.rot(-Math.sin(a), 0.08, Math.cos(a)) + PI / 2, k ? 0.3 : 0.15, 0);
    }
  }
});
def('cdr', (c, E, t) => {
  const v = L(0x9a5cff), hi = L(0xf0e0ff), h = c.head;
  for (let i = 0; i < 6; i++) {
    const a = t * 1.3 + i * TAU / 6, tw = 0.5 + 0.5 * Math.sin(t * 3 + i * 1.7);
    c.e(h[0] + Math.cos(a) * 0.4, h[1] + 0.5, h[2] + Math.sin(a) * 0.4, 0.24, i & 1 ? CELL.runeB : CELL.runeA, tw > 0.85 ? hi : v, 0.85 + 0.15 * tw, 0, 0.2, 0);
  }
  c.e(h[0], h[1] + 0.5, h[2], 0.75, CELL.glow, v, 0.3, 0, 0.6, 0.2);
}, 1);
def('crit', (c, E, t) => {
  const g = L(0xffc81e), w = L(0xfff6c0);
  for (let i = 0; i < 4; i++) {
    const a = t * 1.8 + i * TAU / 4, y = 1.08 + 0.12 * Math.sin(t * 2 + i * 1.6), tw = 0.5 + 0.5 * Math.sin(t * 7 + i * 2.3);
    c.e(Math.cos(a) * 0.66, y, Math.sin(a) * 0.66, 0.27 + 0.07 * tw, CELL.star, tw > 0.75 ? w : g, 1, Math.sin(t * 1.5 + i) * 0.4, 0.3, 0.05);
    const b = a - 0.3; c.e(Math.cos(b) * 0.66, y - 0.02, Math.sin(b) * 0.66, 0.11, CELL.spark, w, 0.7, 0, 0.7, 0);
  }
});
def('lifesteal', (c, E, t) => {
  const r = L(0xd0102e), d = L(0xff3050);
  for (let i = 0; i < 4; i++) {
    const a = -t * 0.9 + i * TAU / 4, y = 0.8 + 0.1 * Math.sin(t * 1.6 + i * 1.5), x = Math.cos(a) * 0.62, z = Math.sin(a) * 0.62;
    c.e(x, y, z, 0.4, CELL.glow, d, 0.4, 0, 0.8, 0);
    c.e(x, y, z, 0.25, CELL.drop, i & 1 ? d : r, 1, Math.sin(t * 2 + i) * 0.25, 0, 0.02);
  }
});
def('xp', (c, E, t) => {
  const b = L(0x6cc8ff), w = L(0xf0f8ff);
  for (let i = 0; i < 5; i++) {
    const u = fr(t * 0.28 + i / 5), a = i * 1.26 + t * 0.45, rr = 0.6 + 0.06 * Math.sin(t + i), al = Math.pow(Math.sin(PI * u), 0.6);
    if (i === 4) c.e(Math.cos(a) * rr, 0.9 + u * 1.05, Math.sin(a) * rr, 0.18, CELL.spark, w, al, t, 0.7, 0);
    else c.e(Math.cos(a) * rr, 0.9 + u * 1.05, Math.sin(a) * rr, i & 1 ? 0.3 : 0.24, i & 1 ? CELL.page : CELL.runeA, i & 1 ? w : b, al, Math.sin(t * 2 + i) * 0.35, i & 1 ? 0 : 0.3, 0.03);
  }
});
def('coin', (c, E, t) => {
  const gr = L(0x7ed83a), go = L(0xffc824);
  for (let i = 0; i < 6; i++) {
    const u = fr(t * 0.32 + i / 6), a = i * 2.1 + u * 1.6 + t * 0.2, rr = 0.55 + 0.08 * Math.sin(t * 1.3 + i), al = Math.pow(Math.sin(PI * u), 0.6);
    c.e(Math.cos(a) * rr, 2.0 - u * 1.6, Math.sin(a) * rr, i & 1 ? 0.21 : 0.26, i & 1 ? CELL.coin : CELL.clover, i & 1 ? go : gr, al, i & 1 ? 0 : u * 5 + i, 0, 0.03);
  }
  c.e(0, 1.2, 0, 0.16, CELL.spark, L(0xfff8c0), 0.5 + 0.5 * Math.sin(t * 5), t, 0.8, 0.4);
});
def('elem', (c, E, t) => {
  const w = L(0xfff0b0), h = c.hand, tn = L(E.tint ?? ELEM_TINT[c.elem] ?? ELEM_TINT.none), pu = 0.5 + 0.5 * Math.sin(t * 4);
  c.e(h[0], h[1], h[2], 0.6, CELL.glow, tn, 0.7 + 0.3 * pu, 0, 0.6, 0.4);
  for (let i = 0; i < 6; i++) {
    const a = t * 3.2 + i * TAU / 6;
    c.e(h[0] + Math.cos(a) * 0.24, h[1] + 0.05 + Math.sin(a) * 0.08, h[2] + Math.sin(a) * 0.24, i & 1 ? 0.18 : 0.24, i & 1 ? CELL.glow : CELL.spark, i & 1 ? tn : w, 1, a, 0.6, 0.35);
  }
}, 1);
def('phoenix', (c, E, t) => {
  const o = L(0xff9a20), y = L(0xffe066), r = L(0xff4a14), bob = 0.06 * Math.sin(t * 2);
  const x = -0.5, py = 1.85 + bob, z = -0.05;
  c.e(x, py, z, 0.7, CELL.glow, o, 0.55 + 0.15 * Math.sin(t * 3), 0, 0.6, 0.05);
  c.e(x + 0.05, py - 0.02, z, 0.46, CELL.feather, r, 0.95, 0.75 + 0.12 * Math.sin(t * 2), 0.1, 0.08);
  c.e(x - 0.04, py, z, 0.44, CELL.feather, y, 1, 0.3 + 0.12 * Math.sin(t * 2 + 0.5), 0.1, 0.1);
  for (let i = 0; i < 2; i++) { const u = fr(t * 0.9 + i / 2); c.e(x + 0.1 * Math.sin(t * 3 + i * 3), py - 0.15 + u * 0.55, z, 0.13 * (1 - u * 0.5), CELL.flame, mix(y, r, u, _m), 1 - u, 0, 0.5, 0.1); }
});
def('breath', (c, E, t) => {
  const b = L(0x3a9cff), w = L(0xd8f4ff), h = c.head;
  c.e(h[0], h[1], h[2], 1.0 + 0.03 * Math.sin(t * 2.5), CELL.bubble, b, 0.85, 0, 0.25, 0.45);
  for (let i = 0; i < 4; i++) {
    const u = fr(t * 0.55 + i / 4), a = i * 1.7 + 0.6;
    c.e(h[0] + Math.cos(a) * 0.4 + 0.05 * Math.sin(t * 4 + i), h[1] - 0.25 + u * 0.85, h[2] + Math.sin(a) * 0.4, 0.12 + 0.06 * u, CELL.bubble, i & 1 ? w : b, Math.sin(PI * u), 0, 0.2, 0.05);
  }
}, 1);
// a companion's breathing bubble (main.js petSkyWater): the same bubble, sized to wrap its whole body (model units)
def('petbreath', (c, E, t) => {
  const b = L(0x3a9cff), w = L(0xd8f4ff), m = c._H.model, h = (m.userData.h || 0.7) / Math.sqrt(c._s2);
  c.e(0, h * 0.5, 0.04 * h, h * (0.68 + 0.02 * Math.sin(t * 2.5)), CELL.bubble, b, 0.85, 0, 0.25, 0.45);
  for (let i = 0; i < 3; i++) {
    const u = fr(t * 0.6 + i / 3), a = i * 2.1 + 0.6;
    c.e(Math.cos(a) * 0.3 * h, h * (0.4 + u * 0.9), Math.sin(a) * 0.3 * h, (0.08 + 0.05 * u) * h, CELL.bubble, i & 1 ? w : b, Math.sin(PI * u), 0, 0.2, 0.05);
  }
});
def('fly', (c, E, t) => {
  const w = L(0xffffff), sky = L(0xb8e0ff), fl = Math.sin(t * 3.6);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    const ph = 0.3 + k * 0.42 + fl * (0.2 + 0.08 * k), len = 0.32 + 0.1 * k;
    const dx = s * Math.cos(ph), dy = Math.sin(ph);
    c.e(s * 0.16 + dx * len, 1.2 + dy * len, -0.3 - 0.04 * k, 0.66 - 0.05 * k, CELL.feather, k === 1 ? sky : w, 0.85, c.rot(dx, dy, -0.25), 0.15, 0);
  }
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3 + t * 0.5;
    c.e(Math.cos(a) * 0.32, 0.06 + 0.04 * Math.sin(t * 2 + i), Math.sin(a) * 0.32, 0.6, CELL.puff, w, 0.75, i, 0, 0.3);
  }
});
def('heat', (c, E, t) => {
  const o = L(0xff9a2c), r = L(0xff3a14);
  c.e(0, 0.95, 0, 1.25, CELL.glow, r, 0.17 + 0.05 * Math.sin(t * 5), 0, 0.6, 0.45);
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7 + t * 0.6, u = fr(t * 1.25 + i * 0.37), rr = 0.52 + 0.04 * Math.sin(t * 7 + i);
    c.e(Math.cos(a) * rr, 0.12 + (i % 3) * 0.5 + u * 0.4, Math.sin(a) * rr, 0.4 * (1 - u * 0.45), CELL.flame, mix(o, r, u, _m), Math.pow(Math.sin(PI * u), 0.6), Math.sin(t * 9 + i) * 0.15, 0.2, 0);
  }
});
def('_', (c, E, t) => {
  const col = L(E.tint ?? 0xffffff);
  for (let i = 0; i < 5; i++) {
    const u = fr(t * 0.4 + i / 5), a = i * 2.5 + t * 0.6;
    c.e(Math.cos(a) * 0.55, 0.3 + u * 1.5, Math.sin(a) * 0.55, 0.22, CELL.spark, col, Math.sin(PI * u), t * 2, 0.5, 0);
  }
});

// ---------------------------------------------------------------- runtime
const _v = new THREE.Vector3(), _vp = new THREE.Vector4();
const HAND = new THREE.Vector3(0, -0.6, 0.06), HEAD = new THREE.Vector3(0, 0.22, 0);
export class Auras {
  constructor(scene) { this.scene = scene; this.H = new Map(); this.t = 0; this.n = 0; material(); }

  set(model, list) {
    if (!model) return;
    let H = this.H.get(model);
    if (!H) H = this._make(model);
    H.seen = this.t;
    for (const E of H.fx.values()) E.alive = false;
    if (list) for (const it of list) {
      if (!it || !it.k) continue;
      let E = H.fx.get(it.k);
      if (!E) H.fx.set(it.k, E = { k: it.k, d: K[it.k] || K._, w: 0, ph: 0, left: Infinity, total: 0, tint: null, alive: true });
      E.alive = true; E.left = it.left == null ? Infinity : +it.left; E.total = +it.total || 0;
      E.tint = it.color ?? (it.elem ? ELEM_TINT[it.elem] : null) ?? (K[it.k] ? null : AURA_KINDS[it.k]?.color ?? null);
    }
  }
  forget(model) { const H = this.H.get(model); if (H) this._drop(H); }

  _make(model) {
    const geo = new THREE.BufferGeometry();
    const pos = new Float32Array(CAP * 3), col = new Float32Array(CAP * 4), dat = new Float32Array(CAP * 4), lift = new Float32Array(CAP);
    const at = (n, a, s) => { const b = new THREE.BufferAttribute(a, s); b.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(n, b); return b; };
    const H = { model, geo, pos, col, dat, lift, A: [at('position', pos, 3), at('col', col, 4), at('dat', dat, 4), at('lift', lift, 1)], fx: new Map(), seen: this.t, n: 0 };
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 3); geo.setDrawRange(0, 0);
    const pts = new THREE.Points(geo, MAT); pts.renderOrder = 3; pts.matrixAutoUpdate = false; pts.name = 'auras';
    pts.onBeforeRender = (r, sc, cam) => { MAT.uniforms.uH.value = r.getCurrentViewport(_vp).w; this.cam = cam; };
    H.pts = pts; this.scene.add(pts);
    // a rebuilt hero model: adopt the effects of an orphaned (removed) model so nothing flashes back in
    for (const O of this.H.values()) if (O.had && !O.model.parent && O.fx.size) { for (const [k, E] of O.fx) H.fx.set(k, E); O.fx.clear(); this._drop(O); break; }
    this.H.set(model, H);
    return H;
  }
  _drop(H) { this.scene.remove(H.pts); H.geo.dispose(); this.H.delete(H.model); }

  update(dt, time) {
    dt = Math.min(dt || 0, 0.1); this.t += dt; const t = this.t;
    let total = 0;
    for (const H of this.H.values()) {
      const m = H.model;
      if (m.parent) H.had = true; else if (H.had) { this._drop(H); continue; } // removed from the scene
      const stale = t - H.seen > 1.5;
      let need = 0;
      for (const [k, E] of H.fx) {
        if (stale) E.alive = false;
        E.w = E.alive ? Math.min(1, E.w + dt * 4) : E.w - dt * 2.5;
        if (E.w <= 0 && !E.alive) { H.fx.delete(k); continue; }
        if (E.alive && Number.isFinite(E.left)) E.left = Math.max(0, E.left - dt);
        need |= E.d.need;
      }
      if (!H.fx.size) { if (stale) this._drop(H); else { H.geo.setDrawRange(0, 0); H.n = 0; } continue; }
      H.pts.visible = m.visible && !!m.parent;
      if (!H.pts.visible) continue;
      this._frame(H, need);
      H.n = 0; this._H = H;
      for (const E of H.fx.values()) {
        let o = Math.max(0, E.w), dis = 1;
        if (Number.isFinite(E.left)) {
          if (E.total > 10 && E.left <= 10) {
            const f = E.left / 10; E.ph += dt * (4 + 10 * (1 - f));
            o *= (0.4 + 0.6 * f) * (0.35 + 0.65 * (0.5 + 0.5 * Math.cos(E.ph)));
          }
          dis = clamp(E.left / 1.5, 0, 1); o *= dis;
        }
        if (o < 0.01) continue;
        this._o = o; this._k = 1 - dis; E.d.fn(this, E, t + (E.seed ??= Math.random() * 50));
      }
      H.geo.setDrawRange(0, H.n); total += H.n;
      if (H.n) for (const a of H.A) { a.addUpdateRange(0, H.n * a.itemSize); a.needsUpdate = true; }
    }
    this.n = total;
  }
  // world frame of the hero (origin, axes, scale) plus local hand / head positions when an effect needs them
  _frame(H, need) {
    const m = H.model; m.updateWorldMatrix(true, false);
    const e = m.matrixWorld.elements; this._e = e; this._s2 = Math.max(1e-6, e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
    H.geo.boundingSphere.center.set(e[12], e[13] + 1, e[14]); H.geo.boundingSphere.radius = 3 * Math.sqrt(this._s2);
    this.elem = m.userData.look?.elem || 'none';
    if (!need) return;
    const p = m.userData.parts;
    this.hand = this._loc(p && (p.hand || p.armR), HAND, 0.37, 0.72, 0.08, this.hand);
    this.handL = this._loc(p && p.armL, HAND, -0.37, 0.72, 0.08, this.handL);
    this.head = this._loc(p && p.head, HEAD, 0, 1.58, 0, this.head);
  }
  _loc(part, off, x, y, z, out) {
    out = out || [0, 0, 0];
    if (!part) { out[0] = x; out[1] = y; out[2] = z; return out; }
    part.updateWorldMatrix(true, false); part.localToWorld(_v.copy(off));
    const e = this._e, dx = _v.x - e[12], dy = _v.y - e[13], dz = _v.z - e[14], s2 = this._s2;
    out[0] = (e[0] * dx + e[1] * dy + e[2] * dz) / s2; out[1] = (e[4] * dx + e[5] * dy + e[6] * dz) / s2; out[2] = (e[8] * dx + e[9] * dy + e[10] * dz) / s2;
    return out;
  }
  // screen-space sprite angle (for the atlas' "points up" shapes) of a hero-local direction, seen from the last camera
  rot(x, y, z) {
    const e = this._e, wx = e[0] * x + e[4] * y + e[8] * z, wy = e[1] * x + e[5] * y + e[9] * z, wz = e[2] * x + e[6] * y + e[10] * z;
    const c = this.cam; if (!c) return Math.atan2(y, -x) - PI / 2;
    const m = c.matrixWorld.elements;
    return Math.atan2(m[4] * wx + m[5] * wy + m[6] * wz, m[0] * wx + m[1] * wy + m[2] * wz) - PI / 2;
  }
  // emit one sprite (hero-local coordinates)
  e(x, y, z, size, cell, rgb, alpha, rot, add, lift) {
    const H = this._H; if (H.n >= CAP) return;
    alpha *= this._o; if (alpha < 0.01) return;
    const k = this._k;
    if (k > 0) { x += x * k * 0.9; z += z * k * 0.9; y += k * 0.45; size *= 1 - 0.45 * k; }
    const e = this._e, i = H.n++, p = H.pos, c = H.col, d = H.dat;
    p[i * 3] = e[12] + e[0] * x + e[4] * y + e[8] * z; p[i * 3 + 1] = e[13] + e[1] * x + e[5] * y + e[9] * z; p[i * 3 + 2] = e[14] + e[2] * x + e[6] * y + e[10] * z;
    c[i * 4] = rgb[0]; c[i * 4 + 1] = rgb[1]; c[i * 4 + 2] = rgb[2]; c[i * 4 + 3] = add;
    d[i * 4] = alpha; d[i * 4 + 1] = size * 2 * Math.sqrt(this._s2); d[i * 4 + 2] = rot; d[i * 4 + 3] = cell; // design sizes are half widths (m)
    H.lift[i] = lift;
  }
}
