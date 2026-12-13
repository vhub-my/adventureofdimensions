// Adventure of Dimensions — visual effects (pure visuals, no gameplay). See "FX contract" in docs/DESIGN.md.
//
//   const fx = new Fx(scene, camera, { low: isTouch });   // low = phone budget (220 particles / 90 shapes instead of 500 / 170);
//                                                         // telegraphs, pools and monster beams may use 40 (low: 24) shapes beyond the cap
//   fx.update(dt, time);                                  // once per frame
//   primitives : burst(pos,color,n=8,speed=4)  ring(x,y,z,r,color)  beam(a,b,color,w=.35)  lightning(a,b,color)
//                pillar(x,y,z,r,color,h=14)  marker(x,y,z,r,color,dur)  trail(pos,color)  elemHit(pos,elem,power=1)
//                levelUp(pos)  loot(pos,rarity 0..4)
//   weapon     : swing({pos,yaw,r,elem,k,wide,tilt})  sparkTrail(pos,color,k)  mote(pos,color,k)  perkBurst(pos,elem,k)
//   follow     : aura(obj,kind,color,dur) -> { stop() }   kinds guard|buff|heal|spin|burn|chill|awaken; ends by itself when
//                dur runs out or obj leaves the scene; dur defaults to 3 s (Infinity for 'awaken')
//   skills     : skill(kind, o)   kind nova|volley|beam|dash|meteor|buff|heal|spin|chain|cast
//                o = { pos, dir, to, pts, r, len, w, dur, elem, rank:1..5, ult, obj }   (plain JSON except the optional obj)
//                meteorDelay(i, n, dur = 1.2) -> seconds until strike i of n lands (see the method for the formula)
//   monsters   : telegraph(kind, o)   ground decal that fills over o.dur then flashes (danger red unless o.color)
//                  circle {x,y,z | pos, r, dur, color}   line {a, b, w, dur, color}   cone {pos, dir, len, angle, dur, color}
//                mobFx(kind, o)   every kind takes an optional color:
//                  charge {a,b}  leap {a,b,dur,r}  slam {pos,r}  breath {pos,dir,len,angle,dur,elem}  beam {a,b,dur,w}
//                  lob {a,b,dur,r}  pool {pos,r,dur}  web {pos}  freeze {pos}  poison {pos}  pull {a,b}  summon {pos}
//                  split {pos}  explodeFuse {obj|pos,dur} -> { stop() }  explode {pos,r}  burrowIn {pos}  burrowOut {pos}
//                  blink {a,b}  howl {pos,r}  heal {pos}  shieldBreak {pos}
//                  boss abilities: windup {pos,r,dur,h}  shockwave {pos,r,sp,elem}  ringWarn {pos,r,dur}  spikes {a,b,elem,h}
//                  strike {pos,r}  whirl {pos,dir,sp,dur,r,elem}  nova {pos,r,elem}  phase {pos,r,h,elem}  meteorHit {pos,r,elem}
//                aura kinds for statuses: slow | poison | root | shield | stealth | enrage (plus the ones above)
//   world      : ritual(kind, o)   light {pos}  break {pos,to}  bell {pos,r}  bossArrive {pos,r}  geyser {pos,dur,warn}
//                  warp {a,b}  vent {pos}  bounce {pos}   (all take an optional color)
//   party      : party(kind, o)   combo {pos,elemA,elemB}  riftOpen {pos,r} -> { stop() }  riftClose {pos}  wave {pos,r,n}
//                  vaultOpen {pos,dir}  revive {pos}      (ritual() and party() share one table: either name works)
//   ambience   : ambient(zone 0..9, nightF 0..1, camPos, dt, opts)   every frame; opts.underground hides sky weather
//   housekeeping: clear()   extras: flash(color,strength,dur)  warm(renderer)  stats()  dispose()
//   angles are the full cone angle in radians (values above 6.3 are read as degrees).
//   `pos`, `a`, `b` accept a THREE.Vector3, any {x,y,z} or an [x,y,z] array.
//
// How it stays cheap: every particle is one instance of two InstancedMeshes (solid + additive cubes, 2 draw calls, hard
// cap); every ring/dome/pillar/arc/bolt is a pooled mesh with its own reusable material (hard cap, shared geometry);
// weather is one recycled Points cloud. Nothing is allocated per frame and nothing is loaded from the network.
import * as THREE from 'three';

const TAU = Math.PI * 2, V3 = THREE.Vector3, ADD = THREE.AdditiveBlending;
const rnd = (a = 1, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
const rs = (a = 1) => (Math.random() * 2 - 1) * a;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const _c = new THREE.Color(), RGB = new Map();
const rgb = (hex) => { let a = RGB.get(hex); if (!a) { _c.setHex(hex); RGB.set(hex, a = [_c.r, _c.g, _c.b]); } return a; };
const tint = (h, k) => (Math.round((h >> 16 & 255) + (255 - (h >> 16 & 255)) * k) << 16) | (Math.round((h >> 8 & 255) + (255 - (h >> 8 & 255)) * k) << 8) | Math.round((h & 255) + (255 - (h & 255)) * k);
const dark = (h, k) => (Math.round((h >> 16 & 255) * k) << 16) | (Math.round((h >> 8 & 255) * k) << 8) | Math.round((h & 255) * k);
const _q = new THREE.Quaternion(), _a = new V3(), _b = new V3(), _d = new V3(), _o = new V3(), UP = new V3(0, 1, 0), DOWN = new V3(0, -1, 0), FWD = new V3(0, 0, 1);
const objPos = (o, out) => (o.parent && o.parent.parent ? o.getWorldPosition(out) : out.copy(o.position));

// element palettes: c main, hi highlight, lo dark/secondary, x extra, w white-hot core, d volume (domes), g glow
const PAL = {
  earth: { c: 0x8fd14f, hi: 0xd6f58a, lo: 0x6b4a2b, x: 0x8a7a62, w: 0xf4ffd8, d: 0x8fd14f, g: 0xc8f07a },
  fire: { c: 0xff6a2c, hi: 0xffd23c, lo: 0xc0260c, x: 0xff9a3c, w: 0xfff3c0, d: 0xff5a1c, g: 0xff7a2c },
  water: { c: 0x3cb8ff, hi: 0xbfeaff, lo: 0x1c6fd6, x: 0x7fd8ff, w: 0xffffff, d: 0x3cb8ff, g: 0x5cc8ff },
  wind: { c: 0xd8f4ff, hi: 0xffffff, lo: 0xb48cff, x: 0x8fe8dc, w: 0xffffff, d: 0xb9a0ff, g: 0xc4b0ff },
  none: { c: 0xdddddd, hi: 0xffffff, lo: 0x9a9aa6, x: 0xc8c8d0, w: 0xffffff, d: 0xdddddd, g: 0xffffff },
};
const HEAL = { c: 0x5cf07a, hi: 0xd8ffd0, lo: 0x2fae5a, x: 0x9dffb0, w: 0xffffff, d: 0x5cf07a, g: 0x8dffa0 };
const RARITY = [0xb8b8b8, 0x6fdc5a, 0x4aa8ff, 0xb86cff, 0xffc83c];
const GOLD = 0xffd75e;
const FAULT_GOLD = 0xffc94a, ROCK = 0x9a8468; // Leo's Ground Cracks: the glowing seam and the rock it splits
// monster danger language: hot red telegraphs, orange highlights, void purple magic
const DNG = { c: 0xff3a24, hi: 0xffb03c, lo: 0x8a1428, v: 0xa23cff, dust: 0xcbbd9c, dirt: 0x7a5a3a };
const BREATH = { fire: [0xfff3c0, 0xffd23c, 0xc0260c, true], water: [0xffffff, 0xbfeaff, 0x6fb8ff, true], earth: [0xd8ff8a, 0x7fdc3c, 0x3a7a1c, false], wind: [0xffffff, 0xd8f4ff, 0xb48cff, true], none: [0xe8b0ff, 0xa23cff, 0x4a1c8a, true] };

// ---------------------------------------------------------------- shared geometry (unit sized, built once)
let G = null;
function alpha(g, f, shade) { // RGBA vertex colours: white (or per-vertex shade) with alpha f(x, y, z)
  const p = g.attributes.position, c = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) { const s = shade ? shade(i) : 1; c[i * 4] = c[i * 4 + 1] = c[i * 4 + 2] = s; c[i * 4 + 3] = f(p.getX(i), p.getY(i), p.getZ(i)); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g;
}
function arcGeo(span, n, w) { // crescent blade in the XZ plane, radius 1; bright thick head at angle 0, thin faded tail
  const pos = [], col = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n, a = f * span, ri = 1 - w * Math.sin(Math.PI * Math.min(1, f * 0.9 + 0.1)) * (1 - f * 0.5), al = Math.pow(1 - f, 0.8);
    pos.push(Math.cos(a) * ri, 0, Math.sin(a) * ri, Math.cos(a), 0, Math.sin(a)); col.push(1, 1, 1, al * 0.15, 1, 1, 1, al);
    if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setIndex(idx); return g;
}
function plusGeo() { // chunky "+" (heal)
  const a = new THREE.BoxGeometry(1, 0.34, 0.3).toNonIndexed(), b = new THREE.BoxGeometry(0.34, 1, 0.3).toNonIndexed(), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([...a.attributes.position.array, ...b.attributes.position.array], 3)); a.dispose(); b.dispose(); return g;
}
const BOLT_N = 9;
function boltGeo() { // cross ribbon rewritten on every (re)strike
  const g = new THREE.BufferGeometry(), idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((BOLT_N + 1) * 12), 3).setUsage(THREE.DynamicDrawUsage));
  for (let i = 0; i < BOLT_N; i++) { const b = i * 4; idx.push(b, b + 1, b + 4, b + 1, b + 5, b + 4, b + 2, b + 3, b + 6, b + 3, b + 7, b + 6); }
  g.setIndex(idx); return g;
}
function geos() {
  if (G) return G;
  const R = (g) => g.rotateX(-Math.PI / 2), FACE = [0.82, 0.7, 1, 0.5, 0.9, 0.62];
  const tex = new Uint8Array(64 * 64 * 4);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { const d = clamp(1 - Math.hypot(x - 31.5, y - 31.5) / 31.5, 0, 1), i = (y * 64 + x) * 4; tex[i] = tex[i + 1] = tex[i + 2] = 255; tex[i + 3] = 255 * d * d * (0.6 + 0.4 * d); }
  const glowTex = new THREE.DataTexture(tex, 64, 64); glowTex.magFilter = glowTex.minFilter = THREE.LinearFilter; glowTex.needsUpdate = true;
  const halo = R(new THREE.RingGeometry(0.78, 1, 40, 1)), hc = new Float32Array(halo.attributes.position.count * 4), EC = [PAL.earth.c, PAL.fire.c, PAL.water.c, 0xc9a8ff];
  for (let i = 0; i < hc.length / 4; i++) { // four element colours blended around the ring
    const a = (Math.atan2(halo.attributes.position.getZ(i), halo.attributes.position.getX(i)) / TAU + 1) % 1 * 4, k = a % 1, c0 = rgb(EC[a | 0]), c1 = rgb(EC[((a | 0) + 1) % 4]);
    for (let j = 0; j < 3; j++) hc[i * 4 + j] = c0[j] + (c1[j] - c0[j]) * k * k * (3 - 2 * k); hc[i * 4 + 3] = 1;
  }
  halo.setAttribute('color', new THREE.BufferAttribute(hc, 4));
  G = {
    glowTex, halo,
    ring: alpha(R(new THREE.RingGeometry(0.6, 1, 40, 2)), (x, y, z) => Math.pow(clamp((Math.hypot(x, z) - 0.6) / 0.4, 0, 1), 2.2)),   // soft inside, crisp shock front
    band: alpha(R(new THREE.RingGeometry(0.92, 1, 40, 1)), () => 1),
    rim: alpha(R(new THREE.RingGeometry(0.965, 1, 48, 1)), () => 1),
    disc: alpha(R(new THREE.CircleGeometry(1, 32)), (x, y, z) => 0.2 + 0.8 * (x * x + z * z)),
    dome: alpha(new THREE.SphereGeometry(1, 18, 6, 0, TAU, 0, Math.PI / 2), (x, y) => 1 - 0.88 * clamp(y, 0, 1)),                      // bright rim, faint crown
    orb: alpha(new THREE.IcosahedronGeometry(1, 1), () => 1, (i) => 0.45 + 0.55 * ((i / 3 | 0) * 0.618 % 1)),              // faceted shell
    cyl: alpha(new THREE.CylinderGeometry(1, 1, 1, 10, 1, true).translate(0, 0.5, 0), (x, y) => Math.pow(clamp(1 - y, 0, 1), 1.4)),    // light column fading upward
    tube: alpha(new THREE.CylinderGeometry(1, 1, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), () => 1),      // beam along +Z, z 0..1
    box: alpha(new THREE.BoxGeometry(1, 1, 1), () => 1, (i) => FACE[i >> 2]),                                             // face-shaded cube
    cone: alpha(new THREE.ConeGeometry(1, 1, 4).rotateX(Math.PI), (x, y) => 0.35 + 0.65 * (0.5 - y)),                     // spear, tip down
    arc: arcGeo(2.5, 14, 0.36), swish: arcGeo(1.5, 12, 0.6), plus: plusGeo(),
    strip: alpha(R(new THREE.PlaneGeometry(1, 1, 10, 8)).translate(0, 0, 0.5), (x, y, z) => (Math.abs(x) > 0.42 || z < 0.01 || z > 0.99 ? 1 : 0.45)),                  // line telegraph along +Z, z 0..1
  };
  return G;
}
function secGeo(ang) { // flat sector (cone telegraph) centred on +Z, radius 1; one cached geometry per 10 degrees; returns its key
  let deg = (ang || 1) > 6.3 ? ang : (ang || 1) * 180 / Math.PI; deg = clamp(Math.round(deg / 10) * 10, 10, 360); const k = 'sec' + deg, h = deg * Math.PI / 360;
  if (!G[k]) G[k] = alpha(new THREE.RingGeometry(0.001, 1, Math.max(12, (deg / 5) | 0), 10, -Math.PI / 2 - h, 2 * h).rotateX(-Math.PI / 2), (x, y, z) => (Math.hypot(x, z) > 0.95 || (deg < 350 && Math.abs(Math.atan2(x, z)) > h - 0.045 / Math.max(0.2, Math.hypot(x, z))) ? 1 : 0.4)); // crisp border, soft inside
  return k;
}
const hr = (v) => { const h = Math.sin(v) * 43758.5453; return (h - Math.floor(h)) * 2 - 1; }; // cheap hash -> -1..1
function boltPath(s) { // jagged path from (x0,y0,z0) to (x1,y1,z1) written into the bolt's cross ribbon; same seed = same path
  const pos = s.m.geometry.attributes.position, A = pos.array, dx = s.x1 - s.x0, dy = s.y1 - s.y0, dz = s.z1 - s.z0, len = Math.hypot(dx, dy, dz) || 1;
  let ux = dz, uz = -dx, ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul;
  const vx = dy * uz / len, vy = (dz * ux - dx * uz) / len, vz = -dy * ux / len, amp = Math.min(1.1, len * 0.12), w = s.w, sd = s.seed + s.q * 7.31;
  for (let i = 0, j = 0; i <= BOLT_N; i++) {
    const f = i / BOLT_N, e = i && i < BOLT_N ? amp : 0, ju = hr(sd + i * 12.9898) * e, jv = s.flat ? 0 : hr(sd + i * 4.1414 + 3) * e, px = s.x0 + dx * f + ux * ju + vx * jv, py = s.y0 + dy * f + vy * jv, pz = s.z0 + dz * f + uz * ju + vz * jv;
    A[j++] = px + ux * w; A[j++] = py; A[j++] = pz + uz * w; A[j++] = px - ux * w; A[j++] = py; A[j++] = pz - uz * w;
    A[j++] = px + vx * w; A[j++] = py + vy * w; A[j++] = pz + vz * w; A[j++] = px - vx * w; A[j++] = py - vy * w; A[j++] = pz - vz * w;
  }
  pos.needsUpdate = true;
}
const boltTick = (s) => { const q = (s.t / 0.05) | 0; if (q !== s.q) { s.q = q; boltPath(s); } };
const tumble = (s, k, dt) => { s.m.rotateX(dt * 7); s.m.rotateZ(dt * 4); };
function emStop() { this.dead = true; }

// ---------------------------------------------------------------- weather kinds (ambient)
// c colours, s size range (world units), a alpha, v drift, j random drift, wob/wf sway, tw twinkle, lo = hug the ground,
// night = only visible at night, dn = fades out at night
const AMB = {
  pollen: { c: [0xfff6b0, 0xffffff, 0xe4f7a0], s: [0.08, 0.14], a: 0.85, v: [0.3, 0.1, 0.1], j: 0.25, wob: 0.4, wf: 0.8, tw: 0.3, dn: 0.7 },
  fly: { c: [0xff8ac8, 0xffe06a, 0xffffff, 0x8ad0ff], s: [0.14, 0.2], a: 1, v: [0, 0, 0], j: 0.6, wob: 1.5, wf: 2.6, dn: 1, lo: 1 },
  leaf: { c: [0x6fae3c, 0xc8a03c, 0xd9742c, 0x8fd14f], s: [0.14, 0.24], a: 1, v: [0.5, -1.1, 0.2], j: 0.3, wob: 0.9, wf: 1.4 },
  firefly: { c: [0xd8ff6a, 0xfff08a], s: [0.12, 0.18], a: 1, v: [0, 0, 0], j: 0.4, wob: 0.7, wf: 0.9, tw: 0.95, night: 1, lo: 1 },
  sand: { c: [0xe8cf96, 0xd8b878, 0xf4e4b8], s: [0.07, 0.13], a: 0.85, v: [7, -0.1, 1.6], j: 1.4, wob: 0.5, wf: 2, lo: 1 },
  spray: { c: [0xffffff, 0xcfeeff], s: [0.08, 0.16], a: 0.65, v: [1.2, 0.45, 0.3], j: 0.6, wob: 0.5, wf: 1.1 },
  gust: { c: [0xffffff, 0xe4f4ff], s: [0.07, 0.12], a: 0.6, v: [3.6, 0, 1], j: 0.7, wob: 0.3, wf: 1.2 },
  wisp: { c: [0xffffff, 0xeaf6ff], s: [1.8, 3.2], a: 0.3, v: [1.3, 0, 0.4], j: 0.2, wob: 0.15, wf: 0.4 },
  snow: { c: [0xffffff, 0xe8f4ff], s: [0.1, 0.17], a: 0.95, v: [0.6, -1.6, 0.2], j: 0.3, wob: 0.6, wf: 1.2 },
  glint: { c: [0x9ff0ff, 0xff9af0, 0xffffff, 0xb48cff], s: [0.1, 0.2], a: 1, v: [0, 0.05, 0], j: 0.08, wob: 0.08, wf: 0.6, tw: 1 },
  ember: { c: [0xff8a2c, 0xffd23c, 0xff4a1c], s: [0.09, 0.16], a: 1, v: [0.3, 1.3, 0.1], j: 0.4, wob: 0.6, wf: 1.7, tw: 0.6 },
  ash: { c: [0x6a6260, 0x8a8480, 0x4a4442], s: [0.09, 0.14], a: 0.8, v: [0.4, -0.5, 0.1], j: 0.2, wob: 0.4, wf: 0.9 },
  mote: { c: [0xb44cff, 0x7a3cff, 0xe07cff], s: [0.12, 0.22], a: 0.95, v: [0, 0.6, 0], j: 0.12, wob: 0.3, wf: 0.45, tw: 0.5 },          // low gravity: everything drifts up
  vwisp: { c: [0x7a3cff, 0x4a2a9a], s: [1.6, 2.8], a: 0.2, v: [0.1, 0.3, 0.05], j: 0.1, wob: 0.1, wf: 0.3 },
  glim: { c: [0x30d0c0, 0xe07cff, 0xffffff], s: [0.07, 0.12], a: 1, v: [0, 1, 0], j: 0.1, wob: 0.1, wf: 0.5, tw: 1 },
  dust: { c: [0xffe2a8, 0xd8c8a0, 0xfff4d8], s: [0.05, 0.1], a: 0.7, v: [0.08, 0.03, 0.05], j: 0.12, wob: 0.15, wf: 0.5, tw: 0.5 },      // motes in lantern light
  drip: { c: [0x9fd8ff, 0xd8f0ff], s: [0.06, 0.1], a: 0.9, v: [0, -8, 0], j: 0, wob: 0, wf: 0 },
  spore: { c: [0x7fffd0, 0xb0ff7a, 0xc89cff, 0x6ad8ff], s: [0.1, 0.17], a: 1, v: [0, 0.12, 0], j: 0.12, wob: 0.3, wf: 0.6, tw: 0.7, lo: 1 },
  star: { c: [0xffffff, 0xcfe0ff, 0xfff0c0], s: [0.07, 0.12], a: 0.9, v: [0, 0.04, 0], j: 0.05, wob: 0.06, wf: 0.5, tw: 1, night: 1 },
};
// per zone: [main kind, every-8th kind, every-4th kind (night-only when the kind says so)]; 9 = caves, 10 = under a roof in any zone
const ZONE_AMB = [['pollen', 'fly', 'firefly'], ['leaf', 'leaf', 'firefly'], ['sand', 'sand', 'star'], ['spray', 'spray', 'star'], ['gust', 'wisp', 'star'],
  ['snow', 'snow', 'star'], ['glint', 'glint', 'star'], ['ember', 'ash', 'star'], ['mote', 'vwisp', 'glim'], ['dust', 'drip', 'spore'], ['dust', 'dust', 'dust']];
const AMB_H = 14; // half size of the weather box around the camera

// ================================================================= Fx
export class Fx {
  constructor(scene, camera, opts = {}) {
    geos();
    this.scene = scene; this.camera = camera; this.low = !!opts.low; this.time = 0;
    this.cap = opts.cap || (this.low ? 220 : 500);       // hard cap on live particles
    this.shapeCap = opts.shapes || (this.low ? 90 : 170); // hard cap on live pooled meshes
    this.q = this.low ? 0.5 : 1;                         // particle-count multiplier
    this.soft = this.low ? 0.6 : 0.85;                   // above this share of shapeCap, additive extras are skipped
    this.reserve = this.low ? 24 : 40; this.pri = false; // extra shapes only danger telegraphs / pools / monster beams may use, so they never get dropped
    this.root = new THREE.Group(); this.root.name = 'fx'; scene.add(this.root);
    // particles: struct pool + two instanced cube meshes
    this.P = []; this.pn = 0;
    for (let i = 0; i < this.cap; i++) this.P.push({ t: 0, life: 1, delay: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, g: 0, drag: 0, size: 0.1, grow: 1, r0: 1, g0: 1, b0: 1, r1: 1, g1: 1, b1: 1, add: false, rot: 0, vrot: 0, stretch: 0, flick: 0, floor: -1e9, mode: 0, cx: 0, cy: 0, cz: 0, h: 0, ang: 0, w: 0, rad: 0, vrad: 0, obj: null });
    this._dp = { ...this.P[0] };                         // scratch particle handed out when the cap is hit
    const inst = (add) => {
      const m = new THREE.InstancedMesh(G.box, new THREE.MeshBasicMaterial(add ? { vertexColors: true, transparent: true, blending: ADD, depthWrite: false, fog: false } : { vertexColors: true }), this.cap);
      m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3);
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; m.count = 0; m.visible = false; this.root.add(m); return m;
    };
    this.solid = inst(false); this.glowM = inst(true);
    // pooled shapes, emitters (auras), timers
    this.S = []; this.sn = 0; this.pools = {}; this.made = 0; this._ds = { m: new THREE.Mesh(G.box, new THREE.MeshBasicMaterial()) }; // scratch shape handed out when the cap is hit
    this.E = []; this.T = []; this._de = { stop() {} };
    // full-screen tint for ultimates (clip-space quad, additive, vignette shaped so the centre stays readable)
    this.fl = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: { c: { value: new THREE.Color() }, o: { value: 0 } }, transparent: true, blending: ADD, depthTest: false, depthWrite: false,
      vertexShader: 'varying vec2 u; void main(){ u = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: 'uniform vec3 c; uniform float o; varying vec2 u; void main(){ gl_FragColor = vec4(c, o * (.3 + .7 * dot(u, u) * .5));\n#include <colorspace_fragment>\n}',
    }));
    this.fl.frustumCulled = false; this.fl.renderOrder = 999; this.fl.visible = false; this.flT = 0; this.flD = 1; this.flO = 0; this.root.add(this.fl);
    // weather: one Points cloud recycled around the camera
    const n = this.low ? 120 : 240, g = new THREE.BufferGeometry(), A = this.amb = { n, zone: -1, fade: 0, kind: new Array(n), vel: new Float32Array(n * 3), ph: new Float32Array(n) };
    g.setAttribute('position', new THREE.BufferAttribute(A.pos = new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(A.col = new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(A.size = new Float32Array(n), 1));
    const pm = new THREE.PointsMaterial({ size: 1.35, sizeAttenuation: true, vertexColors: true, transparent: true, depthWrite: false });
    pm.onBeforeCompile = (sh) => { // per-point size; never sub-pixel, never a giant square right in front of the lens; big points (wisps) are soft blobs
      sh.vertexShader = 'attribute float aSize;\nvarying float vSoft;\n' + sh.vertexShader.replace('gl_PointSize = size;', 'gl_PointSize = size * aSize;\nvSoft = step( 1.0, aSize );')
        .replace('#include <logdepthbuf_vertex>', 'gl_PointSize = clamp( gl_PointSize, 1.5, scale * ( aSize > 1.0 ? 0.5 : 0.045 ) );\n#include <logdepthbuf_vertex>');
      sh.fragmentShader = 'varying float vSoft;\n' + sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a *= mix( 1.0, smoothstep( 0.5, 0.0, length( gl_PointCoord - 0.5 ) ), vSoft );');
    };
    A.pts = new THREE.Points(g, pm); A.pts.frustumCulled = false; A.pts.visible = false; this.root.add(A.pts);
  }

  // ---------------------------------------------------------------- core: particles
  _v(p, out) { return !p ? out.set(0, 0, 0) : p.x !== undefined ? out.set(p.x, p.y, p.z) : out.set(+p[0] || 0, +p[1] || 0, +p[2] || 0); }
  _dir(d) { if (!d) return null; this._v(d, _d); const l = _d.length(); return l < 1e-4 ? null : _d.multiplyScalar(1 / l); }
  _n(n) { const v = n * this.q * (this.pn > this.cap * 0.7 ? 0.5 : 1); return (v | 0) + (Math.random() < v % 1 ? 1 : 0); } // budgeted count
  _p(x, y, z, vx, vy, vz, life, size, c0, c1, add) { // one cube particle; c0 -> c1 over its life; returns it for extra fields
    if (this.pn >= this.cap) return this._dp;
    const p = this.P[this.pn++], a = rgb(c0), b = rgb(c1);
    p.x = x; p.y = y; p.z = z; p.vx = vx; p.vy = vy; p.vz = vz; p.life = life; p.size = size; p.add = !!add;
    p.r0 = a[0]; p.g0 = a[1]; p.b0 = a[2]; p.r1 = b[0]; p.g1 = b[1]; p.b1 = b[2];
    p.t = 0; p.delay = 0; p.g = 0; p.drag = 0; p.grow = 1; p.rot = rnd(TAU); p.vrot = 0; p.stretch = 0; p.flick = 0; p.floor = -1e9; p.mode = 0; p.obj = null;
    return p;
  }
  _orb(cx, cy, cz, rad, ang, w, vrad, vy, life, size, c0, c1, add, obj) { // particle orbiting a vertical axis (follows obj when given: cx..cz become offsets)
    const p = this._p(cx, cy, cz, 0, vy, 0, life, size, c0, c1, add);
    p.mode = 1; p.cx = obj ? 0 : cx; p.cy = obj ? 0 : cy; p.cz = obj ? 0 : cz; p.h = obj ? cy : 0; p.obj = obj || null; p.rad = rad; p.ang = ang; p.w = w; p.vrad = vrad; p.stretch = 0.08;
    return p;
  }
  _puff(e, x, y, z, n, sp = 4, sz = 1, raw) { // the element's signature particles
    const pal = PAL[e] || PAL.none; if (!raw) n = this._n(n);
    for (let i = 0; i < n; i++) {
      const a = rnd(TAU), h = sp * rnd(0.35, 1), cx = Math.cos(a) * h, cz = Math.sin(a) * h, j = (Math.random() * 6) | 0; let p;
      if (e === 'earth') { // chunky tumbling rocks that bounce, plus puffs of dust
        if (j < 4) { p = this._p(x, y, z, cx, sp * rnd(0.7, 1.6), cz, rnd(0.6, 1.1), sz * rnd(0.16, 0.4), j ? (j & 1 ? pal.x : pal.lo) : pal.c, j & 1 ? pal.lo : 0x4a3a2a, false); p.g = 26; p.vrot = rs(10); p.floor = y - 0.15; }
        else { p = this._p(x, y + 0.1, z, cx * 0.8, rnd(0.3, 1.4), cz * 0.8, rnd(0.5, 0.9), sz * rnd(0.16, 0.26), 0xcbbd9c, 0x9a8a6c, false); p.drag = 2.6; p.grow = 2.2; p.vrot = rs(2); }
      } else if (e === 'fire') { // rising, flickering embers: yellow -> orange -> dark red
        p = this._p(x, y, z, cx * 0.6, sp * rnd(0.2, 1), cz * 0.6, rnd(0.45, 1), sz * rnd(0.1, 0.26), j ? pal.hi : pal.w, j & 1 ? pal.lo : pal.c, j < 3); p.g = -6; p.drag = 1.8; p.flick = 0.5; p.vrot = rs(6);
      } else if (e === 'water') { // arcing droplets, stretched along their flight
        p = this._p(x, y, z, cx, sp * rnd(0.7, 1.5), cz, rnd(0.5, 0.9), sz * rnd(0.09, 0.2), j < 2 ? pal.w : pal.hi, j & 1 ? pal.c : pal.lo, j === 5); p.g = 17; p.stretch = 0.13;
      } else if (e === 'wind') { // fast pale spiral streaks
        p = this._orb(x, y, z, sz * rnd(0.15, 0.5), a, rnd(7, 13), sp * rnd(0.3, 0.75), rnd(0.3, 2.6), rnd(0.35, 0.7), sz * rnd(0.07, 0.15), j < 2 ? pal.lo : j < 4 ? pal.hi : pal.x, j & 1 ? pal.lo : pal.c, j & 1); p.stretch = 0.2;
      } else { // white sparks
        p = this._p(x, y, z, cx * 1.3, sp * rnd(0.2, 1.2), cz * 1.3, rnd(0.25, 0.55), sz * rnd(0.07, 0.15), pal.hi, j & 1 ? pal.lo : pal.c, j & 1); p.g = 9; p.stretch = 0.12;
      }
    }
  }
  _crown(e, x, y, z, r, n, sz = 1) { // element accents around a circle (rock crown, flame ring, splash ring, wind spiral)
    n = Math.round(n * (this.low ? 0.6 : 1)); const pal = PAL[e] || PAL.none, a0 = rnd(TAU);
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * TAU;
      if (e === 'wind') { const p = this._orb(x, y + rnd(0.2, 0.6), z, r * rnd(0.5, 1), a, 6.5, r * 0.5, rnd(1, 4), rnd(0.5, 0.8), sz * rnd(0.1, 0.18), i & 1 ? pal.lo : pal.hi, i & 1 ? pal.c : pal.x, i & 1); p.stretch = 0.2; }
      else this._puff(e, x + Math.cos(a) * r, y + 0.1, z + Math.sin(a) * r, 2, 3.4, sz);
    }
  }
  _linger(e, x, y, z, r, dur, rate) { // afterglow: element particles drifting up over an area for a while
    this._em(dur, rate, (m) => { const a = rnd(TAU), d = Math.sqrt(Math.random()) * r; this._puff(e, x + Math.cos(a) * d, y + rnd(0.1, 0.6), z + Math.sin(a) * d, 1, 1.4, 0.75, true); });
  }

  // ---------------------------------------------------------------- core: pooled shapes
  _mk(key, add, pk) {
    let m; this.made++;
    if (key === 'glow') m = new THREE.Sprite(new THREE.SpriteMaterial({ map: G.glowTex, transparent: true, blending: ADD, depthWrite: false, depthTest: false, fog: false }));
    else {
      const geo = key === 'bolt' ? boltGeo() : G[key];
      m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, vertexColors: !!geo.attributes.color, blending: add ? ADD : THREE.NormalBlending, fog: !add }));
      if (key === 'bolt') m.frustumCulled = false;
    }
    return { m, pk };
  }
  // acquire a shape. Animated by update(): scale a0->a1 (radius) and b0->b1 (length) with `ease`, opacity o with fade-in `fin` s,
  // full until `hold` (0..1 of life) then fading with exponent `pow`; mode 0 = (a,b,a), 1 = (a,a,b), 2 = (a,a,a).
  _sh(key, add, color, x, y, z, dur) {
    if (this.pri ? this.sn >= this.shapeCap + this.reserve : this.sn >= this.shapeCap || (add && key !== 'glow' && this.sn > this.shapeCap * this.soft)) return this._ds; // over budget: additive garnish goes first
    const pk = add ? key + '+' : key, pool = this.pools[pk] || (this.pools[pk] = []), s = pool.pop() || this._mk(key, add, pk), m = s.m;
    this.S[this.sn++] = s; m.position.set(x, y, z); m.quaternion.identity(); m.scale.setScalar(1e-4); m.material.color.setHex(color); m.material.opacity = 0; this.root.add(m);
    s.t = 0; s.dur = dur; s.delay = 0; s.a0 = s.a1 = s.b0 = s.b1 = 1; s.mode = 0; s.o = 1; s.fin = 0.04; s.hold = 0; s.pow = 1; s.ease = 0; s.spin = 0;
    s.vx = s.vy = s.vz = 0; s.obj = null; s.ox = s.oy = s.oz = 0; s.flick = 0; s.pulse = 0; s.fn = null; s.own = null;
    return s;
  }
  _rel(i) { // back to its pool (pools are bounded; surplus meshes are freed)
    const s = this.S[i], pool = this.pools[s.pk]; this.root.remove(s.m); s.obj = s.fn = s.own = null; this.S[i] = this.S[--this.sn]; this.S[this.sn] = null;
    if (pool.length < 40) pool.push(s); else { s.m.material.dispose(); if (s.pk.startsWith('bolt')) s.m.geometry.dispose(); }
  }
  _ring(x, y, z, r, color, dur = 0.45, add = false, r0 = 0.12) { const s = this._sh('ring', add, color, x, y + 0.12, z, dur); s.a0 = r * r0; s.a1 = r; s.pow = 1.5; if (add) s.o = 0.5; return s; }
  _glow(x, y, z, size, color, dur = 0.3) { const s = this._sh('glow', true, color, x, y, z, dur); s.mode = 2; s.a0 = size * 0.55; s.a1 = size; s.o = 0.7; return s; }
  _dome(x, y, z, r, color, dur = 0.5, o = 0.45) { const s = this._sh('dome', false, color, x, y, z, dur); s.mode = 2; s.a0 = r * 0.2; s.a1 = r; s.o = o; s.pow = 1.3; return s; }
  _edge(x, y, z, r, color, dur = 0.45) { const s = this._sh(r > 3 ? 'rim' : 'band', true, color, x, y + 0.14, z, dur); s.a0 = r * 0.12; s.a1 = r; s.pow = 1.5; return s; } // bright leading rim of a shock ring
  _wall(x, y, z, r, h, color, dur = 0.45) { const s = this._sh('cyl', false, color, x, y, z, dur); s.a0 = r * 0.12; s.a1 = r; s.b0 = h; s.b1 = h * 0.4; s.o = 0.5; s.pow = 1.5; return s; } // low wall of light riding a ring
  _pil(x, y, z, r, h, color, dur = 0.7) { // column of light: tinted body + white additive core
    const s = this._sh('cyl', false, color, x, y, z, dur); s.a0 = r; s.a1 = r * 0.25; s.b0 = h * 0.5; s.b1 = h; s.o = 0.5; s.spin = 2;
    const k = this._sh('cyl', true, 0xffffff, x, y, z, dur * 0.8); k.a0 = r * 0.36; k.a1 = r * 0.06; k.b0 = h * 0.6; k.b1 = h; k.o = 0.6; return s;
  }
  _tube(x, y, z, d, len, rad, color, dur, add) { const s = this._sh('tube', add, color, x, y, z, dur); s.m.quaternion.setFromUnitVectors(FWD, d); s.mode = 1; s.a0 = rad; s.a1 = rad * 0.1; s.b0 = s.b1 = len; s.ease = 2; s.hold = 0.35; return s; }
  _arc(x, y, z, r, color, dur, spin, add, ang = 0) { const s = this._sh('arc', add, color, x, y, z, dur); s.m.rotation.y = ang; s.a0 = s.a1 = r; s.spin = spin; s.hold = 0.3; return s; }
  _bolt(a, b, color, w, dur, add, seed) { // bolts sharing a seed share a path (coloured glow + white core)
    const s = this._sh('bolt', add, color, 0, 0, 0, dur); if (s === this._ds) return s;
    s.x0 = a.x; s.y0 = a.y; s.z0 = a.z; s.x1 = b.x; s.y1 = b.y; s.z1 = b.z; s.w = w; s.seed = seed; s.q = 0; s.flat = false; s.fn = boltTick; s.flick = 0.35; s.hold = 0.4; boltPath(s); return s;
  }
  _later(t, fn) { this.T.push({ t, fn }); }
  _em(dur, rate, fn, obj, x = 0, y = 0, z = 0) { // emitter: calls fn(m, fx) `rate` times a second for dur; follows obj; also the handle returned by aura()
    if (this.E.length >= 64) return this._de;
    const m = { t: 0, dur, rate: rate * this.q, acc: 0, fn, obj: obj || null, x, y, z, i: 0, dead: false, shapes: null, stop: emStop };
    this.E.push(m); return m;
  }

  // ---------------------------------------------------------------- frame update
  update(dt, time) {
    dt = clamp(dt || 0, 0, 0.1); this.time = time === undefined ? this.time + dt : time;
    const T = this.T, E = this.E, S = this.S, P = this.P;
    for (let i = T.length - 1; i >= 0; i--) { const tm = T[i]; if ((tm.t -= dt) <= 0) { T[i] = T[T.length - 1]; T.pop(); tm.fn(); } }
    for (let i = E.length - 1; i >= 0; i--) {
      const m = E[i]; m.t += dt;
      if (m.obj) { if (!m.obj.parent) m.dead = true; else { objPos(m.obj, _o); m.x = _o.x; m.y = _o.y; m.z = _o.z; } }
      if (m.dead || m.t >= m.dur) { // finished: fade its shapes out
        if (m.shapes) for (const s of m.shapes) if (s.own === m) { s.own = null; s.dur = s.t + 0.3; s.hold = s.t / s.dur; s.obj = m.obj && m.obj.parent ? m.obj : null; }
        m.shapes = m.obj = null; E[i] = E[E.length - 1]; E.pop(); continue;
      }
      if (m.fn) { m.acc += m.rate * dt; while (m.acc >= 1) { m.acc -= 1; m.i++; m.fn(m, this); } }
    }
    // shapes
    for (let i = this.sn - 1; i >= 0; i--) {
      const s = S[i], m = s.m;
      if (s.delay > 0) { s.delay -= dt; continue; }
      s.t += dt; if (s.t >= s.dur) { this._rel(i); continue; }
      const k = s.t / s.dur, e = s.ease === 0 ? 1 - (1 - k) * (1 - k) * (1 - k) : s.ease === 1 ? k : k * k, a = s.a0 + (s.a1 - s.a0) * e, b = s.b0 + (s.b1 - s.b0) * e;
      if (s.mode === 0) m.scale.set(a, b, a); else if (s.mode === 1) m.scale.set(a, a, b); else m.scale.set(a, a, a);
      if (s.obj) { if (!s.obj.parent) s.obj = null; else { objPos(s.obj, _o); m.position.set(_o.x + s.ox, _o.y + s.oy, _o.z + s.oz); } }
      else if (s.vx || s.vy || s.vz) { m.position.x += s.vx * dt; m.position.y += s.vy * dt; m.position.z += s.vz * dt; }
      if (s.spin) m.rotateY(s.spin * dt);
      let op = s.o * Math.min(1, s.t / s.fin); if (k > s.hold) op *= 1 - Math.pow((k - s.hold) / (1 - s.hold), s.pow);
      if (s.flick) op *= 1 - s.flick * Math.random();
      if (s.pulse) op *= 1 + s.pulse * Math.sin(this.time * 6 + i);
      m.material.opacity = op;
      if (s.fn) s.fn(s, k, dt);
    }
    // particles -> instance buffers
    const sm = this.solid.instanceMatrix.array, sc = this.solid.instanceColor.array, gm = this.glowM.instanceMatrix.array, gc = this.glowM.instanceColor.array;
    let ns = 0, ng = 0;
    for (let i = this.pn - 1; i >= 0; i--) {
      const p = P[i];
      if (p.delay > 0) { p.delay -= dt; continue; }
      p.t += dt; if (p.t >= p.life) { p.obj = null; P[i] = P[--this.pn]; P[this.pn] = p; continue; }
      const k = p.t / p.life;
      if (p.mode === 1) { // orbit
        p.ang += p.w * dt; p.rad = Math.max(0, p.rad + p.vrad * dt); p.h += p.vy * dt;
        let cx = p.cx, cy = p.cy, cz = p.cz; if (p.obj) { objPos(p.obj, _o); cx = _o.x; cy = _o.y; cz = _o.z; }
        const cs = Math.cos(p.ang), sn = Math.sin(p.ang);
        p.x = cx + cs * p.rad; p.y = cy + p.h; p.z = cz + sn * p.rad; p.vx = -sn * p.rad * p.w + cs * p.vrad; p.vz = cs * p.rad * p.w + sn * p.vrad;
      } else {
        p.vy -= p.g * dt; if (p.drag) { const f = Math.max(0, 1 - p.drag * dt); p.vx *= f; p.vy *= f; p.vz *= f; }
        p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
        if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.38; p.vx *= 0.6; p.vz *= 0.6; p.vrot *= 0.5; }
      }
      let sz = p.size * (1 + (p.grow - 1) * k) * (k > 0.65 ? (1 - k) / 0.35 : 1) * (p.t < 0.05 ? 0.4 + p.t * 12 : 1); if (p.flick) sz *= 1 - p.flick * Math.random();
      const add = p.add, M = add ? gm : sm, C = add ? gc : sc, o = (add ? ng++ : ns++), m = o * 16, c = o * 3, fade = add && k > 0.5 ? (1 - k) * 2 : 1;
      C[c] = (p.r0 + (p.r1 - p.r0) * k) * fade; C[c + 1] = (p.g0 + (p.g1 - p.g0) * k) * fade; C[c + 2] = (p.b0 + (p.b1 - p.b0) * k) * fade;
      const sp2 = p.vx * p.vx + p.vy * p.vy + p.vz * p.vz;
      if (p.stretch && sp2 > 0.01) { // long axis along the velocity
        const sp = Math.sqrt(sp2), dx = p.vx / sp, dy = p.vy / sp, dz = p.vz / sp, l = sz * (1 + Math.min(7, sp * p.stretch * 4));
        let ux = dz, uz = -dx, ul = Math.hypot(ux, uz); if (ul < 1e-3) { ux = 1; uz = 0; ul = 1; } ux /= ul; uz /= ul;
        sz *= 0.7; M[m] = ux * sz; M[m + 1] = 0; M[m + 2] = uz * sz; M[m + 4] = dy * uz * sz; M[m + 5] = (dz * ux - dx * uz) * sz; M[m + 6] = -dy * ux * sz; M[m + 8] = dx * l; M[m + 9] = dy * l; M[m + 10] = dz * l;
      } else { // tumbling cube
        p.rot += p.vrot * dt; const ca = Math.cos(p.rot), sa = Math.sin(p.rot), cb = Math.cos(p.rot * 0.7), sb = Math.sin(p.rot * 0.7);
        M[m] = ca * sz; M[m + 1] = 0; M[m + 2] = -sa * sz; M[m + 4] = sa * sb * sz; M[m + 5] = cb * sz; M[m + 6] = ca * sb * sz; M[m + 8] = sa * cb * sz; M[m + 9] = -sb * sz; M[m + 10] = ca * cb * sz;
      }
      M[m + 3] = M[m + 7] = M[m + 11] = 0; M[m + 12] = p.x; M[m + 13] = p.y; M[m + 14] = p.z; M[m + 15] = 1;
    }
    this._flush(this.solid, ns); this._flush(this.glowM, ng);
    // screen tint
    if (this.fl.visible) { this.flT += dt; const k = this.flT / this.flD; if (k >= 1) this.fl.visible = false; else this.fl.material.uniforms.o.value = this.flO * (k < 0.15 ? k / 0.15 : 1 - (k - 0.15) / 0.85); }
  }
  _flush(m, n) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; } }

  // ---------------------------------------------------------------- primitives
  burst(pos, color, n = 8, speed = 4) { // little cubes thrown up and out
    const o = this._v(pos, _a), hi = tint(color, 0.4); n = Math.max(1, this._n(n));
    for (let i = 0; i < n; i++) { const p = this._p(o.x, o.y, o.z, rs(speed), rnd(0.3, 1.2) * speed, rs(speed), rnd(0.4, 0.8), rnd(0.11, 0.2), i % 3 ? color : hi, color, false); p.g = 14; p.vrot = rs(9); }
  }
  ring(x, y, z, r, color) { this._ring(x, y + 0.03, z, r, color, 0.46); if (!this.low) this._edge(x, y + 0.03, z, r, tint(color, 0.6), 0.46); } // expanding ground ring
  beam(a, b, color, w = 0.35) { // fading straight beam
    this._v(a, _a); this._v(b, _b); const len = _a.distanceTo(_b); if (len < 1e-3) return; _d.subVectors(_b, _a).multiplyScalar(1 / len);
    this._tube(_a.x, _a.y, _a.z, _d, len, w * 0.5, color, 0.35, false).o = 0.85; this._tube(_a.x, _a.y, _a.z, _d, len, w * 0.22, 0xffffff, 0.3, true);
    this._glow(_b.x, _b.y, _b.z, w * 4 + 0.6, color, 0.25);
  }
  lightning(a, b, color) { // jagged flickering bolt
    this._v(a, _a); this._v(b, _b); const sd = rnd(99); this._bolt(_a, _b, color, 0.16, 0.24, false, sd).o = 0.9; this._bolt(_a, _b, 0xffffff, 0.06, 0.2, false, sd);
    this._glow(_b.x, _b.y, _b.z, 1.6, color, 0.2);
  }
  pillar(x, y, z, r, color, h = 14) { // column of light
    this._pil(x, y, z, r, h, color, 0.8); this._ring(x, y, z, r * 1.8, color, 0.5); this._glow(x, y + 0.5, z, r * 3 + 1, color, 0.4);
    for (let i = this._n(6); i-- > 0;) this._orb(x, y + rnd(0.5), z, r * rnd(0.6, 1.1), rnd(TAU), 4, -r * 0.3, rnd(3, 7), rnd(0.5, 0.9), rnd(0.08, 0.14), 0xffffff, color, i & 1);
  }
  marker(x, y, z, r, color, dur) { this._mark(x, y, z, r, color, dur, false); } // ground telegraph that fills over dur
  _mark(x, y, z, r, color, dur, lite) {
    dur = Math.max(0.05, dur || 1);
    let s = this._sh('disc', false, color, x, y + 0.1, z, dur); s.a0 = r * 0.05; s.a1 = r; s.ease = 1; s.o = 0.5; s.hold = 0.97; s.fin = 0.1;
    if (lite) return;
    s = this._sh('band', false, color, x, y + 0.11, z, dur); s.a0 = s.a1 = r; s.o = 0.95; s.hold = 0.97; s.fin = 0.1; s.pulse = 0.25;
  }
  trail(pos, color) { // one puff; call per frame for each projectile
    if (this.pn > this.cap * 0.8 || (this.low && (this._tr = !this._tr))) return;
    const o = this._v(pos, _a), add = (this._ta = !this._ta);
    this._p(o.x + rs(0.06), o.y + rs(0.06), o.z + rs(0.06), rs(0.5), rnd(0.1, 0.7), rs(0.5), this.low ? 0.24 : 0.32, rnd(0.14, 0.24), add ? tint(color, 0.45) : color, color, add).vrot = rs(6);
  }
  elemHit(pos, elem, power = 1) { // impact flavoured by element
    const o = this._v(pos, _a), e = PAL[elem] ? elem : 'none', pal = PAL[e], k = clamp(power, 0.3, 3), { x, y, z } = o;
    this._puff(e, x, y, z, 4 + 5 * k, 2.4 + 1.4 * k, 0.7 + 0.22 * k);
    this._glow(x, y, z, 1.1 + k, pal.g, 0.22);
    if (e === 'water') { const s = this._ring(x, y - 0.1, z, 0.7 + 0.5 * k, pal.hi, 0.35); s.o = 0.85; }
    else if (e === 'wind') this._arc(x, y, z, 0.5 + 0.35 * k, pal.lo, 0.3, 22, false, rnd(TAU)).a1 = 1 + 0.5 * k;
    else if (e === 'fire') this._glow(x, y + 0.2, z, 0.7 + 0.6 * k, pal.w, 0.14).flick = 0.4;
    else if (e === 'none') this._ring(x, y - 0.1, z, 0.5 + 0.4 * k, pal.hi, 0.25, true);
  }
  // ---------------------------------------------------------------- weapon perks (basic attacks of an enhanced weapon)
  // melee contact (combat feel): o = { pos (contact point), dx, dz (attacker -> target), elem, k (1 hit, ~1.4 crit, 1.6..2 power),
  // crit, debris (stone / earth monster: a few chips), dc (chip colour), tilt, lite (another player's hit, ranged hits: smaller) }.
  // Everything here is additive (only adds light, never darkens the sky behind it), except the opaque stone chips.
  impact(o) {
    const { x, y, z } = this._v(o.pos, _o), e = PAL[o.elem] ? o.elem : 'none', pal = PAL[e], k = clamp(o.k || 1, 0.4, 2.5), crit = !!o.crit, lite = !!o.lite;
    let dx = o.dx || 0, dz = o.dz || 0; const l = Math.hypot(dx, dz); if (l < 1e-4) { dx = 0; dz = 1; } else { dx /= l; dz /= l; }
    this._glow(x, y, z, (crit ? 1.5 : 0.9) + 0.45 * k, 0xffffff, crit ? 0.13 : 0.09);                  // white-hot pop at the contact point
    if (!lite) { // the slash: a bright crescent across the target, in the plane facing the swing
      const s = this._sh('swish', true, crit ? 0xffffff : pal.w, x, y, z, 0.17); _d.set(dx, 0, dz);
      s.m.quaternion.setFromUnitVectors(UP, _d); _q.setFromAxisAngle(_d, o.tilt === undefined ? 0.6 : o.tilt); s.m.quaternion.premultiply(_q); s.m.rotateY(rnd(TAU));
      s.spin = 16; s.hold = 0.25; s.pow = 1.4; s.o = 0.95; s.fin = 0.01; s.a0 = 0.45 * k; s.a1 = (0.75 + 0.2 * k) * (crit ? 1.25 : 1); s.b0 = s.b1 = 1;
    }
    for (let i = this._n((lite ? 3 : 5) + 4 * k + (crit ? 5 : 0)); i-- > 0;) { // sparks thrown through the target, along the swing
      const sp = rnd(3, 7) * (0.7 + 0.3 * k), p = this._p(x, y, z, dx * sp + rs(2.6), rnd(0.5, 3.6), dz * sp + rs(2.6), rnd(0.16, 0.3), rnd(0.05, 0.09) * (crit ? 1.3 : 1), i % 3 ? pal.hi : 0xffffff, pal.c, true);
      p.g = 12; p.drag = 2.2; p.stretch = 0.12;
    }
    if (crit) { // crisp X of light and a gold-white flash
      const rx = -dz, rz = dx;
      for (const sg of [-1, 1]) {
        const c = 0.72, sn = sg * 0.7, vx = rx * c, vy = sn, vz = rz * c, L = 1.5 + 0.3 * k, vl = Math.hypot(vx, vy, vz);
        _b.set(vx / vl, vy / vl, vz / vl); const t = this._tube(x - _b.x * L / 2, y - _b.y * L / 2, z - _b.z * L / 2, _b, L, 0.07, 0xffffff, 0.15, true); t.o = 1; t.fin = 0.01;
      }
      this._glow(x, y, z, 2.6 + 0.4 * k, GOLD, 0.2);
    }
    if (o.debris && !this.low || o.debris && k > 1.2) { // stone chips knocked off (opaque, tumbling, bounce on the ground)
      const c = o.dc === undefined ? 0x8a7a62 : o.dc, fl = o.floor === undefined ? y - 1 : o.floor;
      for (let i = this._n(2 + 2 * k); i-- > 0;) { const p = this._p(x, y, z, dx * rnd(1, 3) + rs(1.8), rnd(2, 5), dz * rnd(1, 3) + rs(1.8), rnd(0.45, 0.75), rnd(0.07, 0.14), i & 1 ? c : dark(c, 0.75), dark(c, 0.6), false); p.g = 24; p.vrot = rs(12); p.floor = fl; }
    }
  }
  swing(o) { // melee swing trail: o = { pos (feet), yaw, r reach, elem, k 0..1 intensity (tier + enhancement), wide, tilt, lite }
    const { x, y, z } = this._v(o.pos, _a), e = PAL[o.elem] ? o.elem : 'none', pal = PAL[e], k = clamp(o.k === undefined ? 0.5 : o.k, 0, 1);
    const r = Math.max(1, o.r || 3), span = o.wide ? 1.3 : 0.95, dur = 0.26, yaw = o.yaw || 0, fx_ = -Math.sin(yaw), fz = -Math.cos(yaw), fwd = Math.atan2(fz, fx_);
    _q.setFromAxisAngle(_b.set(fx_, 0, fz), o.tilt || 0);                    // slash plane tilted about the forward axis
    if (o.lite) { // every melee swing (weapon below +3): one faint additive crescent, so a swing reads even when it misses
      const s = this._sh('swish', true, pal.hi, x, y + 1, z, 0.22);
      s.m.quaternion.setFromAxisAngle(UP, -(fwd + span)).premultiply(_q); s.spin = 2 * span / (0.22 * 0.8);
      s.hold = 0.3; s.pow = 1.6; s.o = 0.32 + 0.2 * k; s.a0 = r * 0.72; s.a1 = r * 0.92; s.b0 = s.b1 = 1; s.fin = 0.02;
      return;
    }
    const n = k > 0.6 && !this.low ? 2 : 1;
    for (let i = 0; i < n; i++) { // a short crescent sweeping right to left across the front; a white-hot inner edge at higher tiers
      const s = this._sh('swish', !!i, i ? pal.w : (e === 'wind' ? pal.lo : pal.c), x, y + 1 + i * 0.06, z, dur);
      s.m.quaternion.setFromAxisAngle(UP, -(fwd + span)).premultiply(_q); s.spin = 2 * span / (dur * 0.8);
      s.hold = 0.35; s.pow = 1.6; s.o = (0.55 + 0.45 * k) * (i ? 0.85 : 1); s.a0 = r * 0.7; s.a1 = r * (1 - i * 0.08); s.b0 = s.b1 = 1; s.fin = 0.02;
    }
    if (k > 0.45) { // sparks flung off the tip
      for (let i = this._n(2 + 5 * k); i-- > 0;) {
        const a = fwd + rs(span), c = Math.cos(a), sn = Math.sin(a), p = this._p(x + c * r * 0.9, y + 1 + rs(0.25), z + sn * r * 0.9, c * rnd(2, 5) - sn * 3, rnd(0.5, 2), sn * rnd(2, 5) + c * 3, rnd(0.2, 0.4), rnd(0.06, 0.11), pal.hi, e === 'wind' ? pal.lo : pal.c, true);
        p.stretch = 0.1; p.drag = 3;
      }
    }
    if (k > 0.75) this._glow(x + fx_ * r * 0.6, y + 1, z + fz * r * 0.6, 1 + 1.2 * k, pal.g, 0.2);
    if (o.wide) { const s = this._ring(x, y, z, r * 0.9, pal.c, 0.3, true); s.o = 0.2 + 0.25 * k; }
  }
  sparkTrail(pos, color, k = 0.5) { // brighter projectile trail for enhanced shots (call each frame, on top of trail())
    if (this.pn > this.cap * 0.75 || (this.low && (this._st = !this._st))) return;
    const o = this._v(pos, _a), p = this._p(o.x + rs(0.08), o.y + rs(0.08), o.z + rs(0.08), rs(0.3), rnd(0.2, 0.6), rs(0.3), 0.22 + 0.2 * k, 0.1 + 0.14 * k, tint(color, 0.6), color, true);
    p.grow = 0.4; p.vrot = rs(2.5);
  }
  mote(pos, color, k = 0.5) { // one glowing mote rising off an enhanced weapon
    if (this.pn > this.cap * 0.6) return;
    const o = this._v(pos, _a), p = this._p(o.x + rs(0.12), o.y + rs(0.12), o.z + rs(0.12), rs(0.25), rnd(0.4, 1), rs(0.25), rnd(0.4, 0.7), 0.05 + 0.06 * k, tint(color, 0.5), color, true);
    p.flick = 0.1; p.vrot = rs(1.5); // a soft shimmer, not a per-frame strobe (runs all the time on enhanced weapons)
  }
  perkBurst(pos, elem, k = 1) { // the +7 element strike landing (bigger than an ordinary hit)
    const { x, y, z } = this._v(pos, _a), e = PAL[elem] ? elem : 'none', pal = PAL[e];
    this.elemHit(_a, e, 1.6 + k * 0.6);
    const s = this._ring(x, y - 0.5, z, 1.6 + 0.6 * k, pal.c, 0.35); s.o = 0.8;
    if (!this.low) this._crown(e, x, y - 0.6, z, 1.1, 4, 0.7);
  }
  levelUp(pos) {
    const { x, y, z } = this._v(pos, _a);
    this._pil(x, y, z, 1, 14, GOLD, 1.1); this._ring(x, y, z, 2.4, GOLD, 0.6); this._ring(x, y, z, 3.6, 0xffffff, 0.8, true).delay = 0.15; this._glow(x, y + 1, z, 5, GOLD, 0.6);
    for (let i = this._n(18); i-- > 0;) { const p = this._orb(x, y + rnd(0.2), z, 0.9, i * 1.05, 6, -0.3, rnd(2.5, 5), rnd(0.7, 1.2), rnd(0.09, 0.15), 0xffffff, GOLD, i & 1); p.delay = i * 0.02; }
    for (let i = this._n(12); i-- > 0;) { const p = this._p(x, y + 1, z, rs(3.5), rnd(3, 7), rs(3.5), rnd(0.6, 1), rnd(0.1, 0.18), i & 1 ? 0xffffff : GOLD, GOLD, false); p.g = 11; p.vrot = rs(9); }
    this.flash(GOLD, 0.12, 0.4);
  }
  safeSpot(x, y, z, r, dur) { // a green pillar of light over a safe circle (the arena's safe-zone attacks), for dur seconds
    this.pri = true; // part of a danger telegraph: never dropped for budget
    // normal (not additive) green so it stays green over the pale stage and a bright sky, where additive light washes out to white
    const c = 0x7dff8a, s = this._sh('cyl', false, 0x3cff6a, x, y, z, dur); s.a0 = s.a1 = r * 0.92; s.b0 = s.b1 = 8; s.o = 0.42; s.hold = 0.9; s.pulse = 0.2;
    const k = this._sh('cyl', true, 0xc8ffd4, x, y, z, dur); k.a0 = k.a1 = 0.5; k.b0 = 3; k.b1 = 12; k.o = 0.7; k.hold = 0.9;
    const g = this._sh('ring', false, 0x3cff6a, x, y + 0.3, z, dur); g.a0 = g.a1 = r; g.o = 0.85; g.hold = 0.9; g.pulse = 0.25; // a solid green edge on the floor the whole time
    this._ring(x, y + 0.2, z, r, c, Math.min(dur, 1.2)); this._glow(x, y + 0.5, z, r * 1.4, c, dur); this.pri = false;
  }
  loot(pos, rarity = 0) { // rarity 0..4: grey, green, blue, purple, gold beam
    const { x, y, z } = this._v(pos, _a), q = clamp(rarity | 0, 0, 4), c = RARITY[q], hi = tint(c, 0.5), h = 3 + q * 2.2;
    const s = this._sh('cyl', false, c, x, y, z, 1.1 + q * 0.25); s.a0 = 0.16 + q * 0.04; s.a1 = s.a0 * 0.4; s.b0 = h * 0.3; s.b1 = h; s.o = 0.85; s.hold = 0.5;
    this._ring(x, y, z, 0.8 + q * 0.25, c, 0.5); this._glow(x, y + 0.4, z, 1.4 + q * 0.5, c, 0.45);
    for (let i = this._n(3 + q * 3); i-- > 0;) { const p = this._p(x, y + 0.2, z, rs(1.6), rnd(2.5, 5 + q), rs(1.6), rnd(0.5, 0.9), rnd(0.08, 0.15), hi, c, i & 1); p.g = 9; p.vrot = rs(8); }
    if (q >= 2) { const k = this._sh('cyl', true, 0xffffff, x, y, z, 1 + q * 0.2); k.a0 = 0.09; k.a1 = 0.03; k.b0 = h * 0.4; k.b1 = h; k.o = 0.8; }
    if (q >= 3) { this._ring(x, y, z, 1.9 + q * 0.3, hi, 0.7, true).delay = 0.12; for (let i = this._n(8); i-- > 0;) this._orb(x, y, z, 0.6, i * 0.8, 5, 0.1, rnd(2, 4), rnd(0.7, 1.1), 0.1, 0xffffff, c, true).delay = i * 0.04; }
    if (q >= 4) { this._pil(x, y, z, 0.6, h + 4, c, 1.2); this._dome(x, y, z, 2.2, c, 0.6); this._linger('none', x, y, z, 1.2, 1, 14); }
  }

  // ---------------------------------------------------------------- auras (follow an Object3D)
  aura(obj, kind, color, dur) {
    if (!obj || !obj.isObject3D) return this._de;
    const h = (obj.userData && obj.userData.h) || 1.8, rad = ((obj.userData && obj.userData.r) || 0.45) + 0.45, c = color === undefined || color === null ? ({ heal: HEAL.c, burn: PAL.fire.c, chill: 0x9fe0ff, guard: 0x9fd8ff, slow: 0xd8f0ff, poison: 0x7fdc3c, root: 0x6b4a2b, shield: 0x7fd0ff, stealth: 0x9a8cc8, enrage: 0xff2a1c }[kind] || 0xffffff) : color, hi = tint(c, 0.55);
    if (dur === undefined || dur === null) dur = kind === 'awaken' ? Infinity : 3;
    const { x, y, z } = objPos(obj, _a), shapes = [], F = this;
    const att = (key, add, col, oy, a, b, o, spin) => { const s = F._sh(key, add, col, x, y + oy, z, Infinity); if (s !== F._ds) { s.obj = obj; s.oy = oy; s.a0 = s.a1 = a; s.b0 = s.b1 = b; s.o = o; s.spin = spin; s.hold = 1; s.fin = 0.25; shapes.push(s); } return s; };
    let rate = 8, fn = null;
    if (kind === 'guard') { // faceted shell + foot ring + sparks crawling up the shell
      att('orb', true, c, h * 0.5, rad + 0.35, h * 0.62, 0.3, 0.9).pulse = 0.3; att('orb', false, hi, h * 0.5, rad + 0.32, h * 0.6, 0.13, -0.5); att('band', false, c, 0.08, rad + 0.5, 1, 0.8, 1.5);
      rate = 5; fn = (m) => F._orb(0, rnd(0.1, h), 0, rad + 0.3, rnd(TAU), 2.5, 0, 0.5, 0.6, 0.08, 0xffffff, c, true, obj);
    } else if (kind === 'buff') { // rising motes
      att('band', false, c, 0.08, rad + 0.25, 1, 0.75, 2.5); rate = 14;
      fn = (m) => { const p = F._orb(0, 0.05, 0, rad, m.i * 2.4, 3.2, -0.12, rnd(1.6, 2.6), rnd(0.7, 1), rnd(0.1, 0.17), hi, c, m.i % 3 === 0, obj); if (m.i % 3 === 0) { p.w = 0; p.stretch = 0.25; p.vy = 3.4; } };
    } else if (kind === 'heal') { // twin green spirals + the odd "+"
      att('band', false, c, 0.08, rad + 0.25, 1, 0.75, -2); rate = 16;
      fn = (m) => { F._orb(0, 0.05, 0, rad, m.t * 5 + (m.i & 1) * Math.PI, 3.5, -0.15, 1.9, 0.95, rnd(0.1, 0.16), m.i & 2 ? 0xffffff : hi, c, m.i % 3 === 0, obj);
        if (m.i % 7 === 0) { const s = F._sh('plus', false, c, m.x + rs(rad), m.y + rnd(0.6, h), m.z + rs(rad), 0.8); s.mode = 2; s.a0 = 0.12; s.a1 = 0.3; s.vy = 1.2; s.hold = 0.5; s.m.quaternion.copy(F.camera.quaternion); } };
    } else if (kind === 'spin') { // whirling blades
      att('arc', false, c, h * 0.45, rad + 1, 1, 0.9, 13); att('arc', true, 0xffffff, h * 0.6, rad + 0.8, 1, 0.8, 13).m.rotation.y = Math.PI; att('arc', false, hi, h * 0.3, rad + 0.55, 1, 0.7, -17);
      rate = 9; fn = (m) => { F._orb(0, rnd(0.3, h * 0.8), 0, rad + 0.9, rnd(TAU), 8, 1.2, rnd(-0.4, 0.8), 0.4, 0.09, hi, c, m.i & 1, obj).stretch = 0.18; };
    } else if (kind === 'burn') { // embers licking upward (status on monsters: particles only)
      rate = 14; fn = (m) => { const a = rnd(TAU), d = rad * rnd(0.55, 0.9), p = F._p(m.x + Math.cos(a) * d, m.y + rnd(0.1, h * 0.9), m.z + Math.sin(a) * d, rs(0.4), rnd(1, 2.4), rs(0.4), rnd(0.45, 0.75), rnd(0.12, 0.24), m.i & 1 ? PAL.fire.hi : PAL.fire.w, m.i & 2 ? PAL.fire.lo : c, m.i % 3 === 0); p.g = -4; p.flick = 0.4; p.vrot = rs(5); };
    } else if (kind === 'chill') { // frosty ring + slow sinking flakes
      att('band', false, c, 0.08, rad + 0.2, 1, 0.75, 0.6); att('ring', false, 0xffffff, 0.07, rad + 0.45, 1, 0.4, -0.4).pulse = 0.3; rate = 9;
      fn = (m) => { const p = F._orb(0, rnd(h * 0.4, h + 0.3), 0, rad * rnd(0.6, 1.1), rnd(TAU), 1.4, 0, -0.8, 1, rnd(0.1, 0.17), 0xffffff, c, false, obj); p.stretch = 0; p.vrot = 3; };
    } else if (kind === 'awaken') { // persistent four-colour halo: ground ring, head ring, rising motes in the element colours
      const EC = [PAL.earth.c, PAL.fire.c, PAL.water.c, 0xc9a8ff];
      att('halo', false, 0xffffff, 0.09, rad + 0.55, 1, 0.9, 1.4).pulse = 0.12; att('halo', false, 0xffffff, h + 0.4, 0.46, 1, 0.95, -2.6); if (!this.low) att('halo', false, 0xffffff, 0.1, rad + 0.95, 1, 0.4, -0.7);
      rate = 12; fn = (m) => { const k = m.i & 3; F._orb(0, 0.05, 0, rad + 0.1, m.t * 2.2 + k * TAU / 4, 2.6, -0.1, rnd(1.4, 2.2), 1.1, rnd(0.1, 0.16), tint(EC[k], 0.35), EC[k], m.i & 4, obj); };
    } else if (kind === 'slow') { // web / ice clinging to the feet
      att('disc', false, c, 0.07, rad + 0.35, 1, 0.35, 0.3); att('band', false, hi, 0.09, rad + 0.35, 1, 0.8, -0.5); rate = 5;
      fn = (m) => { const p = F._orb(0, rnd(0.05, 0.5), 0, rad * rnd(0.7, 1.2), rnd(TAU), 0.8, 0, 0.15, 1, rnd(0.09, 0.14), 0xffffff, c, false, obj); p.stretch = 0; p.vrot = 2; };
    } else if (kind === 'poison') { // green bubbles
      att('band', false, c, 0.08, rad + 0.15, 1, 0.6, 0.8).pulse = 0.4; rate = 13; fn = (m) => { const a = rnd(TAU), d = rad * rnd(0.4, 0.9), p = F._p(m.x + Math.cos(a) * d, m.y + rnd(0.2, h * 0.8), m.z + Math.sin(a) * d, rs(0.3), rnd(0.7, 1.5), rs(0.3), rnd(0.5, 0.9), rnd(0.13, 0.25), hi, dark(c, 0.6), m.i % 4 === 0); p.vrot = rs(3); };
    } else if (kind === 'root') { // roots gripping the legs
      att('band', false, c, 0.08, rad + 0.2, 1, 0.9, 0.4); att('arc', false, 0x4f8a2c, 0.25, rad + 0.1, 1, 0.9, 1.2); att('arc', false, c, 0.5, rad, 1, 0.9, -1.4).m.rotation.y = 2; rate = 4;
      fn = (m) => { const a = rnd(TAU), p = F._p(m.x + Math.cos(a) * rad, m.y + 0.1, m.z + Math.sin(a) * rad, 0, rnd(1.5, 2.6), 0, 0.6, rnd(0.1, 0.18), c, 0x4f8a2c, false); p.g = 9; p.vrot = rs(6); };
    } else if (kind === 'shield') { // translucent bubble sized from the model
      att('orb', false, c, h * 0.5, rad + 0.45, h * 0.68, 0.24, 0.5); att('orb', true, hi, h * 0.5, rad + 0.48, h * 0.7, 0.16, -0.8).pulse = 0.4; att('band', false, hi, 0.08, rad + 0.5, 1, 0.7, 1);
      rate = 2; fn = (m) => F._orb(0, rnd(0.2, h), 0, rad + 0.45, rnd(TAU), 1.5, 0, 0.3, 0.5, 0.09, 0xffffff, c, true, obj);
    } else if (kind === 'stealth') { // faint shimmer
      rate = 6; fn = (m) => { const p = F._orb(0, rnd(0.1, h), 0, rad * rnd(0.5, 1), rnd(TAU), 1.2, 0, 0.9, 0.6, rnd(0.05, 0.09), c, dark(c, 0.4), true, obj); p.stretch = 0.3; };
    } else if (kind === 'enrage') { // angry red sparks
      att('band', false, c, 0.08, rad + 0.3, 1, 0.9, 4).pulse = 0.5; rate = 14;
      fn = (m) => { const a = rnd(TAU), d = rad * rnd(0.6, 1), p = F._p(m.x + Math.cos(a) * d, m.y + rnd(0.2, h), m.z + Math.sin(a) * d, rs(1.2), rnd(2.5, 5), rs(1.2), rnd(0.25, 0.45), rnd(0.07, 0.13), m.i & 1 ? DNG.hi : 0xffffff, c, m.i % 3 !== 0); p.stretch = 0.14; };
    }
    const m = this._em(dur, rate, fn, obj, x, y, z);
    if (m === this._de) { for (const s of shapes) s.dur = 0; return m; }
    for (const s of shapes) s.own = m; m.shapes = shapes; return m;
  }

  // ---------------------------------------------------------------- skills
  // Strike i of n lands at  dur * (0.4 + 0.6 * i / (n - 1))  seconds after the call (a lone strike lands at dur):
  // the first hit comes after 40% of dur (time to read the telegraph), the last exactly at dur. dur defaults to 1.2 s.
  meteorDelay(i, n, dur = 1.2) { return (dur || 1.2) * (0.4 + 0.6 * (n > 1 ? clamp(i / (n - 1), 0, 1) : 1)); }
  skill(kind, o = {}) {
    const f = SK[kind]; if (!f) return;
    const e = PAL[o.elem] ? o.elem : 'none', c = { e, pal: PAL[e], R: clamp(Math.round(o.rank || 1), 1, 5), ult: !!o.ult, obj: o.obj && o.obj.isObject3D && o.obj.parent ? o.obj : null, p: new V3() };
    if (o.pos) this._v(o.pos, c.p); else if (c.obj) objPos(c.obj, c.p);
    f(this, o, c);
  }
  _ult(e, x, y, z, r) { // the ultimate flourish: sky pillar, shock dome, wide rings, lingering particles, screen glow
    const pal = PAL[e];
    this._pil(x, y, z, Math.min(2, r * 0.25), 34, pal.d, 1.1); this._dome(x, y, z, r * 1.25, pal.d, 0.8, 0.4); this._wall(x, y, z, r * 1.9, 2.4, pal.hi, 0.7);
    this._ring(x, y, z, r * 1.9, pal.hi, 0.7, true).o = 0.6; this._ring(x, y, z, r * 2.5, pal.c, 0.9).delay = 0.12; { const k = this._edge(x, y, z, r * 2.5, pal.w, 0.9); k.delay = 0.12; k.o = 0.7; } this._glow(x, y + 1.5, z, r * 1.6 + 3, pal.g, 0.7);
    this._crown(e, x, y, z, r * 1.2, 14, 1.3); this._linger(e, x, y, z, r * 1.3, 1.8, 36); this.flash(pal.g, 0.2, 0.65);
  }
  _impact(e, x, y, z, r, R, lite) { // a meteor lands
    const pal = PAL[e];
    this._ring(x, y, z, r, pal.c, 0.45); this._puff(e, x, y + 0.2, z, lite ? 4 + (R >> 1) : 6 + 2 * R, 4.5 + r * 0.5, 0.95 + 0.09 * R);
    if (!lite || !this.low) this._glow(x, y + 0.5, z, r * 1.3, pal.g, 0.3);
    if (lite) { if (R >= 3) this._edge(x, y, z, r, pal.w, 0.45); if (R >= 5 && Math.random() < 0.4) this._dome(x, y, z, r * 0.75, pal.d, 0.45); return; }
    this._edge(x, y, z, r, pal.w, 0.45); this._crown(e, x, y, z, r * 0.6, 2 + R, 1.05);
    if (e === 'water') { const s = this._sh('cyl', false, pal.hi, x, y, z, 0.6); s.a0 = r * 0.22; s.a1 = r * 0.1; s.b0 = 1; s.b1 = 3 + R; s.o = 0.8; } // geyser
    else if (e === 'wind') this._arc(x, y + 0.5, z, r * 0.7, pal.lo, 0.4, 20, false).a1 = r;
    else { const s = this._sh('disc', false, e === 'fire' ? 0x3a1408 : 0x3a3024, x, y + 0.08, z, 1.3); s.a0 = s.a1 = r * 0.55; s.o = 0.55; s.hold = 0.4; }       // scorch / crater mark
    if (R >= 3) { this._dome(x, y, z, r * 0.75, pal.d, 0.45); this._wall(x, y, z, r, 0.4 + 0.15 * R, pal.c, 0.45); }
    if (R >= 4) this._pil(x, y, z, r * 0.22, 5 + R, pal.hi, 0.55);
    if (R >= 5) { this._ring(x, y, z, r * 1.3, pal.hi, 0.7, true).delay = 0.1; this._linger(e, x, y, z, r * 0.7, 0.6, 12); }
  }
  _body(e, x, y, z, r, fall, R, lite) { // the falling thing: rock / fireball / water spear / wind blade / star
    const pal = PAL[e], k = fall / 0.42, ox = 4.2 * k, oy = 13 * k, oz = 2.2 * k, sz = clamp(r * 0.26, 0.35, 1.3) * (1 + 0.05 * R), key = e === 'water' ? 'cone' : e === 'wind' ? 'arc' : 'box';
    const s = this._sh(key, false, e === 'earth' ? pal.x : e === 'fire' ? pal.c : pal.hi, x + ox, y + oy, z + oz, fall), ivx = -ox / fall, ivy = -oy / fall, ivz = -oz / fall;
    s.vx = ivx; s.vy = ivy; s.vz = ivz; s.hold = 1;
    if (key === 'cone') { s.a0 = s.a1 = sz * 0.5; s.b0 = s.b1 = sz * 3.4; s.m.quaternion.setFromUnitVectors(DOWN, _d.set(ivx, ivy, ivz).normalize()); }
    else if (key === 'arc') { s.a0 = s.a1 = sz * 1.5; s.m.rotation.set(0, rnd(TAU), Math.PI / 2); s.spin = 26; }
    else { s.mode = 2; s.a0 = s.a1 = sz * (e === 'earth' ? 1.25 : 0.9); s.m.rotation.set(rnd(3), rnd(3), 0.6); s.fn = tumble; }
    if (e !== 'earth') { const g = this._glow(x + ox, y + oy, z + oz, sz * 4.5, pal.c, fall); g.vx = ivx; g.vy = ivy; g.vz = ivz; g.a0 = g.a1; g.hold = 1; }
    if (!lite) this._em(fall, 36, (m) => { const f = m.t; this._puff(e, x + ox + ivx * f, y + oy + ivy * f, z + oz + ivz * f, 1, 1.3, 0.8, true); });
  }
  _zap(a, b, e, R, ult) { // one chain hop
    const pal = PAL[e], col = e === 'wind' ? pal.lo : pal.c, sd = rnd(99); _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]);
    this._bolt(_a, _b, col, 0.14 + 0.03 * R, 0.26 + 0.02 * R, false, sd).o = 0.9; this._bolt(_a, _b, pal.w, 0.05 + 0.012 * R, 0.26 + 0.02 * R, false, sd);
    this._glow(b[0], b[1], b[2], 1.5 + 0.35 * R, col, 0.25); this._puff('none', b[0], b[1], b[2], 3 + 2 * R, 3.5, 0.8); this._puff(e, b[0], b[1], b[2], 1 + R, 2.5, 0.7);
    if (R >= 3) this._bolt(_a, _b, pal.hi, 0.06, 0.3, false, sd + 50).o = 0.85;                                           // forked twin
    if (R >= 4) this._ring(b[0], b[1] - 0.3, b[2], 0.9 + 0.15 * R, pal.c, 0.35);
    if (R >= 5) this._later(0.13, () => { _a.set(a[0], a[1], a[2]); _b.set(b[0], b[1], b[2]); this._bolt(_a, _b, pal.w, 0.09, 0.2, false, sd + 9); this._puff(e, b[0], b[1], b[2], 4, 3, 0.8); });
    if (ult) this._pil(b[0], b[1] - 0.8, b[2], 0.5, 12, pal.d, 0.6);
  }

  // ---------------------------------------------------------------- monsters, rituals, party (v3)
  _spray(x, y, z, n, c0, c1, sp = 4, up = 1, g = 14, sz = 0.16, add = false, st = 0) { // coloured cubes thrown up and out
    for (n = this._n(n); n-- > 0;) { const a = rnd(TAU), h = sp * rnd(0.3, 1), p = this._p(x, y, z, Math.cos(a) * h, sp * up * rnd(0.4, 1.2), Math.sin(a) * h, rnd(0.45, 0.9), sz * rnd(0.7, 1.4), c0, c1, add); p.g = g; p.vrot = rs(8); p.stretch = st; }
  }
  _dust(x, y, z, n, r = 0.5, c = DNG.dust) { // soft billowing ground dust
    for (n = this._n(n); n-- > 0;) { const a = rnd(TAU), d = r * rnd(), p = this._p(x + Math.cos(a) * d, y + 0.15, z + Math.sin(a) * d, Math.cos(a) * rnd(0.5, 2.5), rnd(0.3, 1.3), Math.sin(a) * rnd(0.5, 2.5), rnd(0.5, 1), rnd(0.18, 0.3), c, c, false); p.drag = 2.4; p.grow = 2.2; p.vrot = rs(2); }
  }
  // Ground warning that fills up over o.dur, then flashes as the attack lands. Ends by itself.
  telegraph(kind, o = {}) {
    const dur = Math.max(0.05, o.dur || 1), c = o.color == null ? DNG.c : o.color, F = this; let key = 'disc', x, y, z, w = 1, len = 1, line = false, q = null;
    if (kind === 'line') {
      this._v(o.a, _a); this._v(o.b, _b); len = _a.distanceTo(_b); if (len < 1e-3) return;
      q = _q.setFromUnitVectors(FWD, _d.subVectors(_b, _a).multiplyScalar(1 / len)).clone(); key = 'strip'; line = true; w = o.w || 1.5; ({ x, y, z } = _a);
    } else if (kind === 'cone') {
      ({ x, y, z } = this._v(o.pos, _a)); const d = this._dir(o.dir) || FWD; _b.set(d.x, 0, d.z); if (_b.lengthSq() < 1e-6) _b.copy(FWD); // decals lie flat
      q = _q.setFromUnitVectors(FWD, _b.normalize()).clone(); key = secGeo(o.angle); len = o.len || 6;
    } else { if (o.pos) ({ x, y, z } = this._v(o.pos, _a)); else { x = +o.x || 0; y = +o.y || 0; z = +o.z || 0; } len = o.r || 2; }
    const lay = (add, col, T, op, grow, oy) => {
      F.pri = true; const s = F._sh(key, add, col, x, y + oy, z, T); F.pri = false; if (q) s.m.quaternion.copy(q);
      if (line) { s.mode = 1; s.a0 = s.a1 = w; s.b0 = grow ? len * 0.03 : len; s.b1 = len; } else { s.a0 = grow ? len * 0.05 : len; s.a1 = len; }
      s.ease = 1; s.o = op; s.hold = 0.96; s.fin = 0.1; return s;
    };
    lay(false, c, dur, line ? 0.6 : 0.45, false, 0.09).pulse = 0.25; lay(false, c, dur, 0.66, true, 0.1);                               // outline of the full area + the fill
    if (key === 'disc') { this.pri = true; const s = this._sh('band', false, c, x, y + 0.11, z, dur); this.pri = false; s.a0 = s.a1 = len; s.o = 0.95; s.hold = 0.96; s.fin = 0.1; s.pulse = 0.25; }
    this._later(dur, () => { const s = lay(false, tint(c, 0.8), 0.22, 0.95, false, 0.12); s.hold = 0; s.fin = 0.02; });   // the hit flash
  }
  mobFx(kind, o = {}) { const f = MOB[kind]; return f ? f(this, o || {}) : undefined; }
  ritual(kind, o = {}) { const f = EV[kind]; return f ? f(this, o || {}) : undefined; }
  party(kind, o = {}) { return this.ritual(kind, o); }

  // ---------------------------------------------------------------- ambience
  ambient(zone, nightF, camPos, dt, opts) { // opts.underground: no sky weather (rain, snow, sand, stars), only still dust
    const A = this.amb, nf = clamp(nightF || 0, 0, 1), cam = this._v(camPos, _a), t = this.time, H = AMB_H; zone = clamp(zone | 0, 0, 9); dt = clamp(dt || 0, 0, 0.1); if (opts && opts.underground && zone !== 9) zone = 10;
    if (zone !== A.zone) { A.fade -= dt * 2.5; if (A.fade <= 0) { A.fade = 0; A.zone = zone; this._seed(zone, cam); } } // fade out, swap kinds, fade in
    else if (A.fade < 1) A.fade = Math.min(1, A.fade + dt * 1.3);
    const pos = A.pos, col = A.col, vel = A.vel;
    for (let i = 0; i < A.n; i++) {
      const K = A.kind[i], j = i * 3, ph = A.ph[i], w = t * K.wf + ph, lo = K.lo ? -3 : -5, hi = K.lo ? 2.5 : 9;
      let x = pos[j] + (vel[j] + Math.sin(w) * K.wob) * dt, y = pos[j + 1] + (vel[j + 1] + Math.cos(w * 1.3) * K.wob * 0.5) * dt, z = pos[j + 2] + (vel[j + 2] + Math.cos(w * 0.8) * K.wob) * dt;
      const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;                                                               // recycle around the camera
      if (dx > H) x = dx > H * 1.5 ? cam.x + rs(H) : x - 2 * H; else if (dx < -H) x = dx < -H * 1.5 ? cam.x + rs(H) : x + 2 * H;
      if (dz > H) z = dz > H * 1.5 ? cam.z + rs(H) : z - 2 * H; else if (dz < -H) z = dz < -H * 1.5 ? cam.z + rs(H) : z + 2 * H;
      if (dy > hi) y = dy > hi + 8 ? cam.y + rnd(lo, hi) : y - (hi - lo); else if (dy < lo) y = dy < lo - 8 ? cam.y + rnd(lo, hi) : y + (hi - lo);
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z;
      col[i * 4 + 3] = K.a * A.fade * (K.tw ? 1 - K.tw * (0.5 + 0.5 * Math.sin(t * 2.6 + ph * 9)) : 1) * (K.night ? nf : 1 - nf * (K.dn || 0));
    }
    A.pts.geometry.attributes.position.needsUpdate = true; A.pts.geometry.attributes.color.needsUpdate = true; A.pts.visible = true;
  }
  _seed(zone, cam) {
    const A = this.amb, Z = ZONE_AMB[zone];
    for (let i = 0; i < A.n; i++) {
      const K = AMB[i % 4 === 3 ? Z[2] : i % 8 === 2 ? Z[1] : Z[0]], c = rgb(K.c[(Math.random() * K.c.length) | 0]), j = i * 3;
      A.kind[i] = K; A.ph[i] = rnd(TAU); A.size[i] = rnd(K.s[0], K.s[1]);
      A.pos[j] = cam.x + rs(AMB_H); A.pos[j + 1] = cam.y + rnd(K.lo ? -3 : -5, K.lo ? 2.5 : 9); A.pos[j + 2] = cam.z + rs(AMB_H);
      A.vel[j] = K.v[0] + rs(K.j); A.vel[j + 1] = K.v[1] + rs(K.j * 0.5); A.vel[j + 2] = K.v[2] + rs(K.j);
      A.col[i * 4] = c[0]; A.col[i * 4 + 1] = c[1]; A.col[i * 4 + 2] = c[2]; A.col[i * 4 + 3] = 0;
    }
    A.pts.geometry.attributes.aSize.needsUpdate = true;
  }

  // ---------------------------------------------------------------- housekeeping / extras
  flash(color, strength = 0.25, dur = 0.5) { // brief full-screen additive tint (kept faint in the centre)
    if (this.fl.visible && this.flO * (1 - this.flT / this.flD) > strength) return;
    this.fl.material.uniforms.c.value.setHex(color); this.fl.material.uniforms.o.value = 0; this.flO = Math.min(0.5, strength) * (this.low ? 0.8 : 1); this.flD = dur; this.flT = 0; this.fl.visible = true;
  }
  clear() { // remove everything (zone teleport, quitting); pools are kept for reuse
    while (this.sn) this._rel(this.sn - 1);
    for (let i = 0; i < this.pn; i++) this.P[i].obj = null;
    for (const m of this.E) { m.dead = true; m.shapes = m.obj = null; }
    this.pn = 0; this.E.length = 0; this.T.length = 0; this.solid.count = this.glowM.count = 0; this.solid.visible = this.glowM.visible = this.fl.visible = false;
    this.amb.zone = -1; this.amb.fade = 0; this.amb.pts.visible = false;
  }
  stats() { let pooled = 0; for (const k in this.pools) pooled += this.pools[k].length; return { particles: this.pn, shapes: this.sn, emitters: this.E.length, timers: this.T.length, pooled, made: this.made, children: this.root.children.length }; }
  warm(renderer) { // optional: compile every FX shader up front so the first skill does not hitch
    const keys = ['ring', 'band', 'rim', 'disc', 'dome', 'orb', 'cyl', 'tube', 'box', 'cone', 'arc', 'swish', 'plus', 'halo', 'bolt', 'glow'], n = this.sn, vis = [this.solid, this.glowM, this.fl, this.amb.pts].map((m) => { const v = m.visible; m.visible = true; return [m, v]; });
    for (const k of keys) { this._sh(k, false, 0xffffff, 0, 0, 0, 1); if (k !== 'glow') this._sh(k, true, 0xffffff, 0, 0, 0, 1); }
    try { renderer.compile(this.root, this.camera, this.scene); } catch (err) { /* compile is only an optimisation */ }
    while (this.sn > n) this._rel(this.sn - 1); for (const [m, v] of vis) m.visible = v;
  }
  dispose() { // free GPU resources owned by this instance (shared unit geometry stays for other instances)
    this.clear(); this.scene.remove(this.root);
    for (const k in this.pools) for (const s of this.pools[k]) { s.m.material.dispose(); if (k.startsWith('bolt')) s.m.geometry.dispose(); }
    this.pools = {}; for (const m of [this.solid, this.glowM, this.fl, this.amb.pts]) { m.material.dispose(); if (m !== this.solid && m !== this.glowM) m.geometry.dispose(); else m.dispose(); }
  }
}

// ================================================================= skill effects
// Each gets (fx, o, c) with c = { e: element, pal, R: rank 1..5, ult, obj, p: Vector3 position (o.pos, else obj) }.
const SK = {
  cast(fx, o, c) { // flourish at the caster's feet when a skill starts
    const { x, y, z } = c.p, { pal, R, e } = c, r = 0.9 + 0.2 * R + (c.ult ? 0.9 : 0);
    let s = fx._ring(x, y, z, r, pal.c, 0.42); s.a0 = r * 1.4; s.a1 = r * 0.3; s.ease = 2; s.pow = 3;                    // charge ring closing in
    fx._glow(x, y + 1, z, 1.5 + 0.4 * R, pal.c, 0.35); fx._puff(e, x, y + 0.15, z, 2 + 2 * R, 2.2, 0.6);
    for (let i = fx._n(4 + 3 * R); i-- > 0;) fx._orb(x, y + rnd(0.1, 0.5), z, r * rnd(0.8, 1.2), rnd(TAU), 7, -r * 1.3, rnd(2, 4.5), rnd(0.4, 0.7), rnd(0.07, 0.13), pal.hi, e === 'wind' ? pal.lo : pal.c, i & 1);
    if (R >= 2) { s = fx._sh('band', false, pal.hi, x, y + 0.14, z, 0.45); s.a0 = r * 0.4; s.a1 = r * 1.1; s.o = 0.8; }
    if (R >= 3) for (let i = 0; i < 2; i++) fx._arc(x, y + 0.2 + i * 0.5, z, r * (1 - i * 0.2), i ? pal.hi : pal.c, 0.5, i ? -11 : 11, !!i, i * Math.PI);
    if (R >= 4) { s = fx._sh('disc', true, pal.c, x, y + 0.1, z, 0.5); s.a0 = s.a1 = r * 1.2; s.o = 0.4; }
    if (R >= 5) fx._pil(x, y, z, 0.5, 5.5, pal.hi, 0.55);
    if (c.ult) { fx._pil(x, y, z, 0.6, 20, pal.d, 0.9); fx._ring(x, y, z, r * 3, pal.hi, 0.6, true); fx._edge(x, y, z, r * 3, pal.w, 0.6); fx._dome(x, y, z, r * 1.6, pal.d, 0.55); fx._crown(e, x, y, z, r, 8, 1); fx.flash(pal.g, 0.16, 0.45); }
  },
  nova(fx, o, c) { // expanding ground ring(s) + shock dome + debris, radius o.r
    const { x, y, z } = c.p, { pal, R, e } = c, r = o.r || 4;
    fx._ring(x, y, z, r, pal.c, 0.5); fx._edge(x, y, z, r, pal.w, 0.5);
    fx._glow(x, y + 0.6, z, r * (0.5 + 0.08 * R), pal.g, 0.32);
    fx._puff(e, x, y + 0.2, z, 6 + 4 * R, 4 + r * 0.5, 0.9 + 0.08 * R); fx._crown(e, x, y, z, r * 0.85, 4 + 2 * R, 0.8 + 0.1 * R);
    if (R >= 2) { fx._ring(x, y + 0.04, z, r * 0.68, pal.hi, 0.58).delay = 0.07; fx._wall(x, y, z, r, 0.5 + 0.2 * R, pal.c, 0.5); }
    if (R >= 3) { fx._dome(x, y, z, r * 0.8, pal.d, 0.5); const s = fx._sh('disc', true, pal.d, x, y + 0.1, z, 0.4); s.a0 = r * 0.3; s.a1 = r * 0.95; s.o = 0.3; }
    if (R >= 4) { fx._ring(x, y + 0.06, z, r * 1.15, pal.lo, 0.7).delay = 0.13; fx._later(0.13, () => fx._crown(e, x, y, z, r * 0.5, 7, 1.15)); fx._dome(x, y, z, r * 0.5, pal.hi, 0.35, 0.35); }
    if (R >= 5) { fx._ring(x, y + 0.08, z, r * 1.32, pal.hi, 0.85, true).delay = 0.2; fx._pil(x, y, z, r * 0.14, 8, pal.d, 0.55); fx._linger(e, x, y, z, r * 0.8, 0.8, 26); }
    if (c.ult) fx._ult(e, x, y, z, r);
  },
  volley(fx, o, c) { // muzzle flash / cast burst toward dir (flat all-round burst when no dir: 'ring' volleys)
    const { x, y, z } = c.p, { pal, R, e } = c, dd = fx._dir(o.dir), d = dd ? dd.clone() : UP, n = 1 + (R >= 3) + (R >= 5) + (c.ult ? 2 : 0), dx = d.x, dy = d.y, dz = d.z;
    fx._glow(x + dx * 0.4, y + dy * 0.4, z + dz * 0.4, 1.3 + 0.35 * R + (c.ult ? 1.5 : 0), pal.hi, 0.24);
    for (let i = 0; i < n; i++) { // shock rings stepping out along the shot
      const f = dd ? 0.4 + i * 0.75 : 0, s = fx._ring(x + dx * f, y + dy * f - 0.12, z + dz * f, (dd ? 0.55 + 0.16 * R + i * 0.3 : 1.2 + 0.3 * R + i * 0.9), i & 1 ? pal.hi : pal.c, 0.3 + i * 0.07, !!(i & 1));
      s.m.quaternion.setFromUnitVectors(UP, d); s.delay = i * 0.045; if (dd) { s.vx = dx * 3; s.vy = dy * 3; s.vz = dz * 3; }
    }
    for (let i = fx._n(4 + 3 * R); i-- > 0;) { // sparks thrown forward (or outward)
      const sp = rnd(4, 9 + R), a = rnd(TAU), fx_ = dd ? dx * sp + rs(1.8) : Math.cos(a) * sp, fz = dd ? dz * sp + rs(1.8) : Math.sin(a) * sp;
      const p = fx._p(x, y, z, fx_, dd ? dy * sp + rs(1.8) : rnd(0.5, 2.5), fz, rnd(0.25, 0.5), rnd(0.07, 0.14), pal.hi, e === 'wind' ? pal.lo : pal.c, i & 1); p.stretch = 0.12; p.drag = 3;
    }
    fx._puff(e, x, y, z, 2 + R, 2.2, 0.6);
    if (dd) { fx._tube(x, y, z, d, 1.4 + 0.5 * R, 0.14 + 0.04 * R, e === 'wind' ? pal.d : pal.c, 0.2, false); fx._tube(x, y, z, d, 1.8 + 0.6 * R, 0.06 + 0.015 * R, pal.w, 0.24, true); } // muzzle streak
    if (R >= 4) fx._arc(x, y, z, 0.8 + 0.1 * R, pal.hi, 0.3, 18, true, rnd(TAU)).m.quaternion.setFromUnitVectors(UP, d);
    if (c.ult) { fx._dome(x, y - 1, z, 3, pal.d, 0.5); fx._ring(x, y - 1, z, 4.5, pal.hi, 0.6, true); fx._linger(e, x, y - 0.8, z, 2, 0.9, 20); fx.flash(pal.g, 0.16, 0.4); }
  },
  beam(fx, o, c) { // thick layered beam from pos along dir
    const { x, y, z } = c.p, { pal, R, e } = c, d0 = fx._dir(o.dir) || FWD, dx = d0.x, dy = d0.y, dz = d0.z, d = new V3(dx, dy, dz), len = o.len || 16, w = (o.w || 1) * (c.ult ? 1.3 : 1);
    const T = 0.34 + 0.04 * R + (c.ult ? 0.2 : 0), ex = x + dx * len, ey = y + dy * len, ez = z + dz * len;
    fx._tube(x, y, z, d, len, w * 0.5, e === 'wind' ? pal.d : pal.c, T, false).o = 0.8;                                   // saturated body (reads in daylight)
    { const g = fx._tube(x, y, z, d, len, w * 0.3, pal.hi, T * 0.9, true); g.flick = 0.3; g.o = 0.6; } fx._tube(x, y, z, d, len, w * 0.1, pal.w, T * 1.1, false); // flickering glow + white-hot core
    if (R >= 4) { const s = fx._tube(x, y, z, d, len, w * 0.8, e === 'wind' ? pal.lo : pal.c, T * 0.75, true); s.o = 0.3; s.flick = 0.6; } // crackling halo
    fx._glow(x, y, z, w * 2 + 1.2, pal.g, T); fx._glow(ex, ey, ez, w * 2.6 + 1.2, pal.g, T * 1.2);
    for (let i = fx._n(5 + 3 * R); i-- > 0;) { // streaks racing along the outside of the beam
      const f = rnd(0.7), sp = len * rnd(1.2, 2.4), p = fx._p(x + dx * len * f + rs(w * 0.55), y + dy * len * f + rs(w * 0.55), z + dz * len * f + rs(w * 0.55), dx * sp, dy * sp, dz * sp, rnd(0.2, 0.34), rnd(0.08, 0.14), pal.w, pal.hi, i & 1); p.stretch = 0.1; p.delay = rnd(0.12);
    }
    for (let i = R >= 3 ? R - 1 : 0; i-- > 0;) { // crescents drilling around the beam
      const f = (i + 0.3) / R, s = fx._arc(x + dx * len * f, y + dy * len * f, z + dz * len * f, w * (0.75 + 0.1 * i), i & 1 ? pal.w : pal.hi, T, i & 1 ? -24 : 24, !(i & 1), i * 2);
      s.m.quaternion.setFromUnitVectors(UP, d); s.vx = dx * 5; s.vy = dy * 5; s.vz = dz * 5; s.hold = 0.5;
    }
    const nr = (R >= 2 ? R : 0) + (c.ult ? 2 : 0);                                                                         // shock rings threaded on the beam
    for (let i = 0; i < nr; i++) { const f = (i + 0.6) / nr, s = fx._ring(x + dx * len * f, y + dy * len * f - 0.12, z + dz * len * f, w * (0.9 + 0.2 * R), i & 1 ? pal.hi : pal.c, 0.4, !!(i & 1)); s.m.quaternion.setFromUnitVectors(UP, d); s.delay = f * 0.14; }
    for (let i = fx._n(6 + 5 * R); i-- > 0;) { const f = rnd(); fx._puff(e, x + dx * len * f + rs(w * 0.4), y + dy * len * f + rs(w * 0.4), z + dz * len * f + rs(w * 0.4), 1, 2.6, 0.75, true); }
    fx.elemHit([ex, ey, ez], e, 1 + R * 0.3); fx._ring(ex, ey - 0.12, ez, w * 1.1 + 0.25 * R, pal.hi, 0.4, true).m.quaternion.setFromUnitVectors(UP, d);
    if (R >= 5) { const s = fx._tube(x, y, z, d, len, w * 0.07, pal.hi, T + 0.55, true); s.o = 0.7; s.hold = 0.2; s.a1 = s.a0 * 0.6; fx._dome(ex, ey - 0.5, ez, w * 1.6, pal.d, 0.45); } // afterglow line
    if (c.ult) { fx._dome(ex, ey - 1, ez, w * 3, pal.d, 0.7); fx._pil(ex, ey - 1, ez, w * 0.7, 18, pal.d, 0.8); fx._linger(e, ex, ey - 0.8, ez, w * 1.6, 1.2, 24); fx._ring(x, y - 1, z, 4, pal.hi, 0.6, true); fx.flash(pal.g, 0.24, 0.55); }
  },
  dash(fx, o, c) { // streak + afterimages from pos to `to`, slash arcs along the path
    const a = c.p, { pal, R, e } = c, b = fx._v(o.to || o.pos, new V3()), len = Math.max(0.01, a.distanceTo(b)), d = new V3().subVectors(b, a).multiplyScalar(1 / len), hy = 0.9, yaw = Math.atan2(d.x, d.z);
    fx._tube(a.x, a.y + hy, a.z, d, len, 0.55 + 0.06 * R, pal.d, 0.32, false).o = 0.45;                                       // soft wake
    for (let i = 0; i < 3; i++) fx._tube(a.x + rs(0.12), a.y + 0.35 + i * 0.55, a.z + rs(0.12), d, len * rnd(0.85, 1), 0.035 + 0.009 * R, i === 1 ? pal.w : pal.hi, 0.3 + i * 0.07, false); // speed lines
    const ng = Math.min(R, fx.low ? 2 : 4), ns = 1 + R + (c.ult ? 2 : 0);
    for (let i = 0; i < ng; i++) { // afterimages: translucent hero-sized blocks, the latest most solid
      const f = (i + 0.5) / ng, s = fx._sh('box', false, i & 1 ? pal.hi : pal.c, a.x + d.x * len * f, a.y + d.y * len * f + hy, a.z + d.z * len * f, 0.32 + f * 0.25);
      s.m.rotation.y = yaw; s.a0 = 0.55; s.a1 = 0.4; s.b0 = 1.7; s.b1 = 1.5; s.o = 0.3 + 0.45 * f; s.delay = f * 0.06;
    }
    for (let i = 0; i < ns; i++) { // slashes crossing the path
      const f = (i + 0.7) / (ns + 0.4), s = fx._arc(a.x + d.x * len * f, a.y + d.y * len * f + hy, a.z + d.z * len * f, 1.2 + 0.2 * R, i & 1 ? pal.w : (e === 'wind' ? pal.lo : pal.c), 0.28, i & 1 ? -15 : 15, false);
      s.m.rotation.set(rs(1.1), yaw + rs(0.6), (i & 1 ? 1 : -1) * rnd(0.5, 1.3)); s.a0 = s.a1 * 0.6; s.delay = f * 0.12;
    }
    for (let i = fx._n(4 + 4 * R); i-- > 0;) { const f = rnd(); fx._puff(e, a.x + d.x * len * f, a.y + d.y * len * f + rnd(0.2, 1.4), a.z + d.z * len * f, 1, 2.2, 0.7, true); }
    fx._ring(b.x, b.y, b.z, 1.1 + 0.25 * R, pal.c, 0.4); fx._glow(b.x, b.y + hy, b.z, 2 + 0.4 * R, pal.c, 0.3); fx._ring(a.x, a.y, a.z, 0.9, pal.hi, 0.35, true);
    if (R >= 3) fx._crown(e, b.x, b.y, b.z, 1, 3 + R, 0.8);
    if (R >= 4) fx._ring(b.x, b.y + 0.03, b.z, 1.8 + 0.2 * R, pal.hi, 0.55, true).delay = 0.08;
    if (R >= 5) { fx._dome(b.x, b.y, b.z, 1.9, pal.d, 0.45); fx._linger(e, (a.x + b.x) / 2, a.y, (a.z + b.z) / 2, len * 0.4, 0.5, 18); }
    if (c.ult) fx._ult(e, b.x, b.y, b.z, 3);
  },
  meteor(fx, o, c) { // telegraph, falling body and impact at each point, staggered (see Fx.meteorDelay)
    const pts = o.pts || [], n = pts.length, dur = o.dur || 1.2, r = o.r || 2.5, { pal, R, e } = c, lite = n > (fx.low ? 4 : 8); let sx = 0, sy = 0, sz = 0;
    for (let i = 0; i < n; i++) {
      const { x, y, z } = fx._v(pts[i], _a), t = fx.meteorDelay(i, n, dur), fall = Math.min(0.42, t); sx += x / n; sy += y / n; sz += z / n;
      fx._mark(x, y, z, r, e === 'wind' ? pal.lo : pal.c, t, lite && i % 2 === 1);
      fx._later(t - fall, () => fx._body(e, x, y, z, r, fall, R, lite)); fx._later(t, () => fx._impact(e, x, y, z, r, R, lite));
    }
    if (!n) return;
    if (R >= 4 || c.ult) { const s = fx._ring(sx, sy + 13, sz, r * 1.6 + 2, pal.hi, dur, true); s.a0 = s.a1 * 0.6; s.hold = 0.7; s.spin = 2; s.o = 0.6; }   // rift in the sky
    if (c.ult) { fx.flash(pal.g, 0.14, dur * 0.8); fx._later(dur, () => fx._ult(e, sx, sy, sz, r * 1.2)); }
  },
  buff(fx, o, c, heal) { // rising spirals around obj/pos for o.dur, plus a party ring of radius o.r
    const { R, e } = c, pal = heal ? HEAL : c.pal, dur = o.dur || (heal ? 1.5 : 3), obj = c.obj, { x, y, z } = c.p, strands = 2 + (R >= 3) + (R >= 5);
    const body = (key, add, col, oy, a, b, op, spin) => { const s = fx._sh(key, add, col, x, y + oy, z, dur); s.obj = obj; s.oy = oy; s.a0 = s.a1 = a; s.b0 = s.b1 = b; s.o = op; s.spin = spin; s.hold = 0.88; s.fin = 0.25; return s; };
    fx._glow(x, y + 1, z, 2.2 + 0.45 * R, pal.g, 0.45); fx._ring(x, y, z, 1.4 + 0.25 * R, pal.c, 0.5); fx._edge(x, y, z, 1.4 + 0.25 * R, pal.w, 0.5);
    body('band', false, pal.c, 0.1, 0.95, 1, 0.85, 2); body('ring', false, pal.c, 0.08, 1.2 + 0.1 * R, 1, 0.55, -1).pulse = 0.35;   // lasting foot ring
    fx._em(dur, 7 + 4 * R, (m) => { // helix strands; every 4th mote is a fast vertical streak
      const p = fx._orb(m.x, m.y + 0.05, m.z, 0.8, m.t * 5 + (m.i % strands) * TAU / strands, 3.6, -0.22, rnd(1.7, 2.3), rnd(0.8, 1.1), rnd(0.1, 0.16), m.i & 1 ? pal.w : pal.hi, heal && m.i % 3 === 0 ? c.pal.c : pal.c, m.i & 1, m.obj);
      if (m.i % 4 === 0) { p.w = 0; p.ang = rnd(TAU); p.stretch = 0.3; p.vy = 4; p.life = 0.5; }
    }, obj, x, y, z);
    if (heal) fx._em(Math.min(dur, 1.6), 3 + 1.5 * R, (m) => { const k = fx._sh('plus', false, m.i & 1 ? pal.hi : pal.c, m.x + rs(0.8), m.y + rnd(0.5, 1.6), m.z + rs(0.8), 0.9); k.mode = 2; k.a0 = 0.14; k.a1 = 0.3 + 0.03 * R; k.vy = 1.5; k.hold = 0.5; k.m.quaternion.copy(fx.camera.quaternion); }, obj, x, y, z);
    if (R >= 2) { fx._pil(x, y, z, 0.7, 3 + R, pal.d, 0.6); fx._em(dur, (1 + 0.25 * R) / fx.q, (m) => { const k = fx._sh('band', false, heal && m.i & 1 ? c.pal.c : pal.hi, m.x, m.y + 0.1, m.z, 0.75); k.a0 = 1; k.a1 = 0.55; k.vy = 2.7; k.o = 0.85; }, obj, x, y, z); } // rings climbing the body
    if (R >= 3) { for (let i = 0; i < 2; i++) body('arc', false, i ? pal.hi : pal.c, 0.6 + i * 0.6, 0.85, 1, 0.85, 7).m.rotation.y = i * Math.PI;         // ribbons circling the body
      const s = fx._sh('orb', true, pal.d, x, y + 0.9, z, 0.7); s.obj = obj; s.oy = 0.9; s.a0 = 0.5; s.a1 = 1.15; s.b0 = 0.6; s.b1 = 1.3; s.o = 0.5; s.spin = 3; }                     // shell flash
    if (R >= 4 && !fx.low) for (let i = 0; i < 2; i++) body('arc', true, pal.w, 1.5 - i * 1.1, 0.7, 1, 0.75, -10).m.rotation.y = i * Math.PI + 1.5;
    if (R >= 5) { body('band', false, pal.hi, 2.3, 0.5, 1, 0.95, -4); if (!fx.low) body('orb', true, pal.d, 0.9, 1.05, 1.25, 0.14, 1.5).pulse = 0.5; fx._linger(heal ? 'none' : e, x, y, z, 1.2, 0.8, 14); } // crown + faint shell
    if (o.r) { // party ring
      const r = o.r; fx._ring(x, y, z, r, pal.c, 0.75); fx._edge(x, y, z, r, pal.w, 0.75); fx._wall(x, y, z, r, 0.5 + 0.15 * R, pal.c, 0.75);
      const ds = fx._sh('disc', false, pal.d, x, y + 0.1, z, 0.6); ds.a0 = r * 0.2; ds.a1 = r; ds.o = 0.2;
      for (let i = Math.round((8 + 3 * R) * fx.q); i-- > 0;) { const p = fx._orb(x, y + 0.1, z, 0.3, i * 2.4, 2.5, r * rnd(1.6, 2.2), rnd(0.8, 2.2), rnd(0.5, 0.9), rnd(0.09, 0.15), pal.w, pal.c, i & 1); p.delay = rnd(0.1); }
      if (R >= 3) fx._ring(x, y + 0.04, z, r * 0.7, heal ? c.pal.c : pal.hi, 0.8).delay = 0.12;                                  // heals carry the caster's element here
      if (R >= 5) { fx._dome(x, y, z, r * 0.6, pal.d, 0.7, 0.35); fx._ring(x, y + 0.06, z, r * 1.1, pal.hi, 0.95, true).delay = 0.22; }
    }
    if (c.ult) { fx._pil(x, y, z, 1.1, 26, pal.d, 1); fx._dome(x, y, z, Math.max(3, (o.r || 4) * 0.5), pal.d, 0.8, 0.5); fx._linger(heal ? 'none' : e, x, y, z, 2.5, 1.6, 26); fx.flash(pal.g, 0.24, 0.6); }
  },
  heal(fx, o, c) { SK.buff(fx, o, c, true); },
  spin(fx, o, c) { // whirling blades of radius o.r around obj/pos for o.dur
    const { pal, R, e } = c, r = o.r || 3, dur = o.dur || 2.5, obj = c.obj, { x, y, z } = c.p, nb = 2 + (R >= 2) + (R >= 4);
    const blade = (i, n, rr, oy, col, spin, add) => { const s = fx._arc(x, y + oy, z, rr, col, dur, spin, add, i * TAU / n); s.obj = obj; s.oy = oy; s.hold = 0.85; s.fin = 0.12; return s; };
    for (let i = 0; i < nb; i++) blade(i, nb, r, 0.7 + (i & 1) * 0.45, i & 1 ? pal.hi : (e === 'wind' ? pal.lo : pal.c), 13, false);
    blade(0.5, nb, r * 0.97, 0.9, pal.w, 13, true);
    if (R >= 3) for (let i = 0; i < 2; i++) blade(i, 2, r * 0.55, 1.3, pal.w, -18, true);                                    // inner counter-rotating pair
    if (R >= 5) { for (let i = 0; i < 2; i++) blade(i, 2, r * 1.18, 0.3, pal.lo, 9, false); const s = fx._sh('cyl', true, pal.c, x, y, z, dur); s.obj = obj; s.a0 = s.a1 = r * 0.85; s.b0 = 2; s.b1 = 4.5; s.o = 0.22; s.spin = 8; s.hold = 0.8; s.fin = 0.3; } // vortex wall
    let s = fx._sh('band', false, pal.c, x, y + 0.1, z, dur); s.obj = obj; s.oy = 0.1; s.a0 = s.a1 = r; s.o = 0.55; s.hold = 0.85; s.spin = -3; s.pulse = 0.3;
    fx._em(dur, 12 + 6 * R, (m) => { // sparks torn off the rim + element debris
      const a = rnd(TAU); fx._orb(m.x, m.y + rnd(0.3, 1.5), m.z, r * rnd(0.8, 1), a, 5.5, 1, rnd(-0.3, 1.2), 0.45, rnd(0.08, 0.14), pal.hi, e === 'wind' ? pal.lo : pal.c, m.i & 1, m.obj).stretch = 0.16;
      if (m.i % 3 === 0) fx._puff(e, m.x + Math.cos(a) * r * 0.9, m.y + 0.3, m.z + Math.sin(a) * r * 0.9, 1, 3, 0.75, true);
    }, obj, x, y, z);
    if (R >= 3) fx._em(dur, 2.4 / fx.q, (m) => fx._ring(m.x, m.y, m.z, r * 1.05, m.i & 1 ? pal.hi : pal.c, 0.4, !!(m.i & 1)), obj, x, y, z); // pulse rings
    if (c.ult) fx._ult(e, x, y, z, r);
  },
  chain(fx, o, c) { // lightning between consecutive points (from pos when given), sparks at each
    let prev = o.pos || c.obj ? [c.p.x, c.p.y, c.p.z] : null, t = 0;
    for (const q of o.pts || []) {
      const b = fx._v(q, _a).toArray(), a = prev; prev = b;
      if (!a || Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) < 0.3) continue;
      if (t) fx._later(t, () => fx._zap(a, b, c.e, c.R, c.ult)); else fx._zap(a, b, c.e, c.R, c.ult); t += 0.06;
    }
    if (c.ult && t) fx.flash(c.e === 'wind' ? c.pal.lo : c.pal.c, 0.2, 0.5);
  },
  // ---- Leo: Ground Cracks and his earth-shaping skills (main.js faultBlow / popFaults / runEffect)
  fault(fx, o, c) { // a glowing crack in the ground that lasts o.dur seconds: dark split edges around a golden seam
    const { x, y, z } = c.p, dur = Math.min(10, o.dur || 6), n = fx.low ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n + rnd(0.5), l = rnd(1.3, 2.3); _a.set(x, y + 0.11, z); _b.set(x + Math.cos(a) * l, y + 0.11, z + Math.sin(a) * l);
      const sd = rnd(99), k = fx._bolt(_a, _b, 0x1a0e08, 0.2, dur, false, sd); if (k !== fx._ds) { k.flat = true; k.fn = null; k.flick = 0; k.hold = 0.85; k.fin = 0.15; boltPath(k); }
      _a.y += 0.01; _b.y += 0.01; const s = fx._bolt(_a, _b, FAULT_GOLD, 0.07, dur, true, sd); if (s !== fx._ds) { s.flat = true; s.fn = null; s.flick = 0; s.hold = 0.85; s.fin = 0.15; s.pulse = 0.35; boltPath(s); }
    }
    const g = fx._glow(x, y + 0.25, z, 1.5, FAULT_GOLD, dur); g.hold = 0.85; g.pulse = 0.5; g.o = 0.35;
    fx._dust(x, y, z, 4, 0.6, DNG.dust); fx._ring(x, y, z, 1.6, FAULT_GOLD, 0.35);
  },
  faultPop(fx, o, c) { // a crack erupts: a fountain of rock and a short star of spikes
    const { x, y, z } = c.p, r = o.r || 2.5;
    MOB.burrowOut(fx, { pos: [x, y, z], color: ROCK });
    for (let i = 0; i < (fx.low ? 2 : 3); i++) { const a = i * TAU / 3 + rnd(0.6); MOB.spikes(fx, { a: [x, y, z], b: [x + Math.cos(a) * r, y, z + Math.sin(a) * r], color: ROCK, elem: 'earth', h: 0.9 }); }
    fx._ring(x, y, z, r, FAULT_GOLD, 0.4); fx._edge(x, y, z, r, 0xffffff, 0.4); fx._glow(x, y + 0.6, z, r * 1.2, FAULT_GOLD, 0.3);
  },
  rupture(fx, o, c) { // Quake Smash: a line of rock spikes tearing forward from a to b over o.dur
    const { pal, R, e } = c, a = fx._v(o.a, new V3()), b = fx._v(o.b, new V3()), w = o.w || 2, T = o.dur || 0.3, rk = e === 'earth' ? ROCK : pal.c;
    if (a.distanceTo(b) < 0.5) return;
    MOB.spikes(fx, { a: o.a, b: o.b, color: rk, elem: e, h: 1.1 + 0.12 * R });
    if (R >= 3) { // two lower side rows
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, px = -dz / l * w * 0.6, pz = dx / l * w * 0.6;
      for (const sg of [1, -1]) MOB.spikes(fx, { a: [a.x + px * sg, a.y, a.z + pz * sg], b: [b.x + px * sg * 0.7, b.y, b.z + pz * sg * 0.7], color: rk, elem: e, h: 0.6 + 0.06 * R });
    }
    fx._ring(a.x, a.y, a.z, 1.2 + 0.2 * R, pal.c, 0.4); fx._glow(a.x, a.y + 0.5, a.z, 2 + 0.3 * R, pal.g, 0.3); fx._dust(a.x, a.y, a.z, 4, 0.8, DNG.dust);
    fx._later(T, () => { fx._ring(b.x, b.y, b.z, w * 1.3, pal.hi, 0.45); fx._puff(e, b.x, b.y + 0.2, b.z, 4 + 2 * R, 3, 0.8); if (R >= 5) fx._crown(e, b.x, b.y, b.z, w, 6, 1); });
  },
  tunnel(fx, o, c) { // Tunnel Breaker: dives in at pos, a crack runs along the ground to `to`, bursts out there
    const { pal, R } = c, a = c.p.clone(), b = fx._v(o.to || o.pos, new V3()), len = a.distanceTo(b), n = Math.max(2, Math.min(8, Math.ceil(len / 1.5)));
    MOB.burrowOut(fx, { pos: [a.x, a.y, a.z], color: DNG.dirt }, true);
    for (let i = 0; i < n; i++) {
      const f0 = i / n, f1 = (i + 1) / n, p0 = [a.x + (b.x - a.x) * f0, a.y + (b.y - a.y) * f0 + 0.12, a.z + (b.z - a.z) * f0], p1 = [a.x + (b.x - a.x) * f1, a.y + (b.y - a.y) * f1 + 0.12, a.z + (b.z - a.z) * f1];
      fx._later(f0 * 0.25, () => {
        _a.set(p0[0], p0[1], p0[2]); _b.set(p1[0], p1[1], p1[2]); const s = fx._bolt(_a, _b, 0x1a0e08, 0.22, 1.6, false, rnd(99)); if (s !== fx._ds) { s.flat = true; s.fn = null; s.flick = 0; s.hold = 0.6; boltPath(s); }
        fx._dust(p1[0], p1[1] - 0.12, p1[2], 2, 0.5, DNG.dust);
      });
    }
    fx._later(0.25, () => { MOB.burrowOut(fx, { pos: [b.x, b.y, b.z], color: ROCK }); fx._ring(b.x, b.y, b.z, 1.5 + 0.3 * R, pal.c, 0.45); fx._glow(b.x, b.y + 1, b.z, 2.5, pal.g, 0.35); });
  },
  mountain(fx, o, c) { // Heart of the Mountain: stones rise and golden cracks spread (to rise), a mountain bursts up, crashes down at slam
    const { x, y, z } = c.p, { pal, e } = c, r = o.r || 8, rise = o.rise || 1.1, slam = Math.max(rise + 0.3, o.slam || 2), lo = fx.low;
    // where it will land: a golden band (gold, not the red of a monster's attack)
    { const s = fx._sh('band', false, FAULT_GOLD, x, y + 0.12, z, slam); s.a0 = r * 0.3; s.a1 = r; s.ease = 1; s.o = 0.85; s.hold = 0.95; s.pulse = 0.3; }
    for (let i = 0; i < (lo ? 6 : 10); i++) { // golden cracks racing outward from the pick
      const a = i * TAU / (lo ? 6 : 10) + rnd(0.4), l = r * rnd(0.8, 1.25); _a.set(x, y + 0.12, z); _b.set(x + Math.cos(a) * l, y + 0.12, z + Math.sin(a) * l);
      const s = fx._bolt(_a, _b, i & 1 ? 0x1a0e08 : FAULT_GOLD, i & 1 ? 0.18 : 0.09, slam + 2.5, !(i & 1), rnd(99)); if (s !== fx._ds) { s.flat = true; s.fn = null; s.flick = 0; s.hold = 0.55; s.fin = 0.3 + i * 0.04; boltPath(s); }
    }
    fx._em(rise, lo ? 10 : 22, () => { // stones lifting off the ground
      const a = rnd(TAU), d = r * Math.sqrt(Math.random()), p = fx._p(x + Math.cos(a) * d, y + 0.2, z + Math.sin(a) * d, rs(0.3), rnd(1.4, 3), rs(0.3), rnd(0.8, 1.3), rnd(0.18, 0.4), ROCK, 0x5a4a3a, false); p.vrot = rs(4); p.drag = 1.5;
    });
    { const g = fx._glow(x, y + 1, z, r * 0.8, FAULT_GOLD, rise); g.a0 = r * 0.2; g.hold = 0.9; g.pulse = 0.4; }
    fx._later(rise, () => { // the mountain bursts up
      const H = r * 1.1, live = slam - rise + 0.15, peak = fx._sh('cone', false, ROCK, x, y + H * 0.5, z, live);
      peak.m.quaternion.setFromUnitVectors(DOWN, UP); peak.a0 = r * 0.15; peak.a1 = r * 0.42; peak.b0 = 0.5; peak.b1 = H; peak.o = 1; peak.hold = 0.85; peak.ease = 0;
      for (let i = 0; i < (lo ? 5 : 8); i++) { const a = i * TAU / (lo ? 5 : 8) + rnd(0.3); MOB.spikes(fx, { a: [x, y, z], b: [x + Math.cos(a) * r * 0.9, y, z + Math.sin(a) * r * 0.9], color: ROCK, elem: 'earth', h: 1.6 }); }
      MOB.burrowOut(fx, { pos: [x, y, z], color: ROCK }); fx._pil(x, y, z, r * 0.2, 24, FAULT_GOLD, 0.9); fx._ring(x, y, z, r, FAULT_GOLD, 0.5); fx.flash(FAULT_GOLD, 0.12, 0.4);
    });
    fx._later(slam, () => { // ...and crashes down
      fx._impact(e, x, y, z, r * 0.7, 5, lo); fx._ult(e, x, y, z, r * 0.8); MOB.shockwave(fx, { pos: [x, y, z], r: r * 1.6, sp: 16, color: FAULT_GOLD, elem: 'earth' });
      fx._dust(x, y, z, lo ? 8 : 16, r * 0.6, DNG.dust); fx._linger('earth', x, y, z, r * 0.7, 1.2, 24); fx.flash(pal.g, 0.18, 0.5);
    });
  },
  // ---- the other heroes' trait marks and new ultimates (main.js "hero traits" and runEffect)
  mark(fx, o, c) { // Rokh's Hunter's Mark: a spinning target sigil over the monster (local only: follows o.obj)
    const obj = c.obj, dur = o.dur || 8, h = o.h || 2; if (!obj) return;
    const S = (key, col, a, op, spin) => { const s = fx._sh(key, false, col, 0, 0, 0, dur); s.obj = obj; s.oy = h; s.a0 = s.a1 = a; s.o = op; s.spin = spin; s.hold = 0.9; s.pulse = 0.25; s.m.rotation.x = 0; return s; };
    S('ring', 0xffb03c, 0.55, 0.95, 3); S('band', 0xff5a1c, 0.32, 0.9, -4);
  },
  arrowRain(fx, o, c) { // one arrow (or star when o.star) dropping onto pos
    const { x, y, z } = c.p, { pal, e } = c, col = o.star ? 0xfff6c0 : pal.hi;
    fx._tube(x + 0.6, y + 9, z + 0.3, _d.set(-0.06, -1, -0.03).normalize(), 8.5, o.star ? 0.22 : 0.09, col, 0.22, true).o = 0.9;
    fx._later(0.16, () => { fx._ring(x, y, z, 1.1, o.star ? 0xfff6c0 : pal.c, 0.35); fx._puff(o.star ? 'wind' : e, x, y + 0.4, z, 3, 2.5, 0.6); if (o.star) fx._glow(x, y + 0.8, z, 1.8, 0xfff6c0, 0.3); });
  },
  crystal(fx, o, c) { // Zia's floating crystal, hovering for o.dur
    const { x, y, z } = c.p, dur = o.dur || 10, col = 0xd8c8ff;
    const s = fx._sh('box', false, col, x, y, z, dur); s.mode = 1; s.a0 = s.a1 = 0.32; s.b0 = s.b1 = 0.75; s.o = 0.85; s.spin = 1.6; s.hold = 0.92; s.pulse = 0.2; s.m.rotation.set(0.6, 0, 0.6);
    const g = fx._glow(x, y, z, 1.6, 0xb48cff, dur); g.hold = 0.92; g.pulse = 0.45; g.o = 0.5;
    fx._ring(x, y - 1, z, 1.2, col, 0.4); fx._spray(x, y, z, 6, 0xffffff, col, 2.5, 0.6, 2, 0.1, true);
  },
  crystalPop(fx, o, c) { const { x, y, z } = c.p; fx._spray(x, y, z, 10, 0xffffff, 0xb48cff, 4, 0.6, 4, 0.12, true); fx._glow(x, y, z, 2.4, 0xd8c8ff, 0.3); },
  citadel(fx, o, c) { // Kael: a ring of stone walls rising around pos for o.dur, a shimmer dome, and a push ring every 0.75 s
    const { x, y, z } = c.p, { pal } = c, r = o.r || 8, dur = o.dur || 6, n = fx.low ? 10 : 16;
    for (let i = 0; i < n; i++) {
      const a = i * TAU / n, h = i % 2 ? 2.2 : 3.1, s = fx._sh('box', false, i % 4 === 0 ? 0xb8ac94 : ROCK, x + Math.cos(a) * r, y + h * 0.5, z + Math.sin(a) * r, dur);
      s.mode = 1; s.a0 = s.a1 = 0.75; s.b0 = 0.2; s.b1 = h; s.o = 1; s.hold = 0.94; s.ease = 0; s.m.rotation.y = -a; s.delay = i * 0.02;
    }
    { const d = fx._dome(x, y, z, r, pal.c, dur, 0.18); d.a0 = r; d.hold = 0.94; d.pulse = 0.15; }
    { const b = fx._sh('band', false, GOLD, x, y + 0.12, z, dur); b.a0 = b.a1 = r; b.o = 0.8; b.hold = 0.94; }
    MOB.burrowOut(fx, { pos: [x, y, z], color: ROCK }); fx._ult(c.e, x, y, z, r * 0.5);
    for (let t = 0.75; t < dur; t += 0.75) fx._later(t, () => { const k = fx._ring(x, y, z, r, GOLD, 0.45); k.a0 = r * 0.3; fx._dust(x, y, z, 3, r * 0.6, DNG.dust); });
  },
  sandstorm(fx, o, c) { // Rokh: a wall of sand whirling round the aim point for o.dur
    const { x, y, z } = c.p, r = o.r || 8, dur = o.dur || 3, sand = 0xe3c27a;
    MOB.whirl(fx, { pos: [x, y, z], dir: [0, 0, 1], sp: 0, dur, r: r * 0.35, color: sand, elem: 'fire' });
    { const s = fx._sh('cyl', false, sand, x, y, z, dur); s.a0 = s.a1 = r; s.b0 = s.b1 = 3.5; s.o = 0.28; s.spin = 3; s.hold = 0.9; s.fin = 0.4; }
    { const b = fx._sh('band', false, 0xffb03c, x, y + 0.12, z, dur); b.a0 = b.a1 = r; b.o = 0.8; b.hold = 0.92; }
    fx._em(dur, fx.low ? 18 : 36, () => { const a = rnd(TAU), d = r * rnd(0.3, 1.05); const q = fx._orb(x, y + rnd(0.2, 3), z, d, a, rnd(4, 7), 0, rnd(0, 1), rnd(0.6, 1), rnd(0.1, 0.2), sand, 0xb08a4a, false); q.stretch = 0.15; });
    fx._glow(x, y + 6, z, r, 0xffd08a, dur).o = 0.25;
  },
  overdrive(fx, o, c) { // Ignis: blast + his gear roaring for o.dur (follows obj)
    const { x, y, z } = c.p, r = o.r || 7, dur = o.dur || 10, obj = c.obj;
    SK.nova(fx, { r }, c); fx._ult('fire', x, y, z, r * 0.7); MOB.shockwave(fx, { pos: [x, y, z], r: r * 1.4, sp: 18, color: 0xff6a2c, elem: 'fire' });
    const e = fx._em(dur, fx.low ? 10 : 20, (m) => {
      const a = rnd(TAU); fx._p(m.x + Math.cos(a) * 0.5, m.y + rnd(0.6, 1.8), m.z + Math.sin(a) * 0.5, Math.cos(a) * 1.2, rnd(2, 4), Math.sin(a) * 1.2, rnd(0.4, 0.7), rnd(0.12, 0.22), m.i & 1 ? 0xffd23c : 0xff6a2c, 0x5a1a0a, true);
    }, obj, x, y, z);
    if (obj) { const g = fx._glow(0, 1.2, 0, 2.4, 0xff7a2c, dur); g.obj = obj; g.oy = 1.2; g.pulse = 0.5; g.hold = 0.92; g.o = 0.45; }
    return e;
  },
  sanctuary(fx, o, c) { // Luna: a slowly turning circle of stars around her for o.dur (follows obj)
    const { x, y, z } = c.p, r = o.r || 8, dur = o.dur || 6, obj = c.obj, gold = 0xfff0a0;
    const S = (key, col, oy, a, op, spin) => { const s = fx._sh(key, false, col, x, y + oy, z, dur); if (obj) { s.obj = obj; s.oy = oy; } s.a0 = s.a1 = a; s.o = op; s.spin = spin; s.hold = 0.92; s.fin = 0.3; return s; };
    S('band', gold, 0.12, r, 0.85, 0.4).pulse = 0.2; S('ring', 0xb9a0ff, 0.1, r * 0.92, 0.5, -0.6); S('disc', 0x2a1a5a, 0.08, r, 0.25, 0);
    S('halo', gold, 4.5, 1.4, 0.8, 1.5);
    fx._em(dur, fx.low ? 10 : 22, (m) => { const a = rnd(TAU), d = r * rnd(0.2, 1); const q = fx._p(m.x + Math.cos(a) * d, m.y + rnd(0.2, 0.6), m.z + Math.sin(a) * d, 0, rnd(0.8, 2), 0, rnd(0.8, 1.4), rnd(0.08, 0.16), m.i & 1 ? 0xffffff : gold, 0xb9a0ff, true); q.flick = 0.5; }, obj, x, y, z);
    fx.flash(0x6a4ad0, 0.14, 0.6);
  },
  leviathan(fx, o, c) { // Nerissa: a sea spirit surging from a to b over o.dur: arching water coils, a glowing head, spray
    const { pal } = c, a = fx._v(o.a, new V3()), b = fx._v(o.b, new V3()), w = o.w || 3.5, T = o.dur || 0.8, len = a.distanceTo(b); if (len < 1) return;
    const d = new V3().subVectors(b, a).multiplyScalar(1 / len), yaw = Math.atan2(d.x, d.z), n = fx.low ? 6 : 10;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, px = a.x + d.x * len * f, pz = a.z + d.z * len * f, t = T * f;
      fx._later(t, () => {
        const s = fx._arc(px, a.y + 0.3, pz, w * (0.8 + 0.25 * Math.sin(i * 1.3)), i & 1 ? pal.hi : pal.c, 0.7, 0, false, yaw + Math.PI / 2); s.m.rotation.x = Math.PI / 2; s.hold = 0.5;
        fx._ring(px, a.y, pz, w, pal.c, 0.5); fx._puff('water', px, a.y + 0.5, pz, 4, 4, 1); if (i % 3 === 0) fx._spray(px, a.y + 1, pz, 8, 0xffffff, pal.c, 5, 0.8, 8, 0.14, true);
      });
    }
    fx._tube(a.x, a.y + 1, a.z, d, len, w * 0.45, pal.c, T + 0.5, false).o = 0.45;
    { const hd = fx._sh('orb', false, pal.hi, a.x, a.y + 1.6, a.z, T); hd.mode = 2; hd.a0 = hd.a1 = w * 0.45; hd.vx = d.x * len / T; hd.vz = d.z * len / T; hd.o = 0.9; hd.hold = 0.85; }
    fx._later(T, () => { fx._ult('water', b.x, b.y, b.z, w); fx._spray(b.x, b.y + 1, b.z, 16, 0xffffff, pal.c, 7, 1, 10, 0.16, true); });
    fx.flash(pal.g, 0.14, 0.5);
  },
  refract(fx, o, c) { // Zia: prisms at pts, beams along segs pulsing o.pulses times every o.gap seconds
    const pts = (o.pts || []).map((p) => fx._v(p, new V3())), segs = o.segs || [], pulses = o.pulses || 3, gap = o.gap || 0.5, col = 0xd8c8ff, live = 0.45 + gap * pulses;
    for (const p of pts) {
      const s = fx._sh('box', false, col, p.x, p.y, p.z, live); s.mode = 1; s.a0 = s.a1 = 0.45; s.b0 = 0.2; s.b1 = 1.2; s.o = 0.9; s.spin = 2.5; s.hold = 0.9; s.m.rotation.set(0.6, 0, 0.6);
      fx._glow(p.x, p.y, p.z, 2, 0xb48cff, live).hold = 0.9; fx._ring(p.x, p.y - 1.5, p.z, 1.4, col, 0.45);
    }
    for (let k = 0; k < pulses; k++) fx._later(0.45 + k * gap, () => {
      for (const [i0, i1] of segs) { const A = pts[i0], B = pts[i1]; if (!A || !B) continue; const L = A.distanceTo(B); if (L < 0.3) continue; const dd = new V3().subVectors(B, A).multiplyScalar(1 / L); fx._tube(A.x, A.y, A.z, dd, L, 0.35, k & 1 ? 0xffffff : 0xb48cff, 0.3, true).o = 0.9; fx._tube(A.x, A.y, A.z, dd, L, 0.12, 0xffffff, 0.34, false); }
      if (k === pulses - 1) fx.flash(0xb48cff, 0.16, 0.4);
    });
  },
  frozen(fx, o, c) { // Yuki: the world freezes (pale dome, falling snow) for o.dur, then shatters
    const { x, y, z } = c.p, r = o.r || 8, dur = o.dur || 1.9, ice = 0xbfeaff;
    { const d = fx._dome(x, y, z, r, ice, dur, 0.3); d.a0 = r * 0.3; d.hold = 0.9; d.ease = 1; }
    { const b = fx._sh('band', false, 0xffffff, x, y + 0.12, z, dur); b.a0 = b.a1 = r; b.o = 0.85; b.hold = 0.92; }
    fx.flash(ice, 0.22, dur * 0.8);
    fx._em(dur, fx.low ? 14 : 30, () => { const a = rnd(TAU), d = r * Math.sqrt(Math.random()); fx._p(x + Math.cos(a) * d, y + rnd(2, 5), z + Math.sin(a) * d, rs(0.2), -0.6, rs(0.2), dur, rnd(0.06, 0.12), 0xffffff, ice, true); });
    fx._later(dur, () => {
      for (let i = 0; i < (fx.low ? 6 : 12); i++) { const a = rnd(TAU), d = r * Math.sqrt(Math.random()); MOB.freeze(fx, { pos: [x + Math.cos(a) * d, y, z + Math.sin(a) * d] }); }
      fx._ult('water', x, y, z, r * 0.8); fx._spray(x, y + 1, z, 20, 0xffffff, ice, 8, 1, 10, 0.16, true);
    });
  },
  // ---- the heroes' own skills (main.js runEffect: roll, shield, trap ... veil)
  roll(fx, o, c) { // Leo's Boulder Roll: a tumbling boulder from a to b over o.dur, dust and cracks along the way
    const a = fx._v(o.a, new V3()), b = fx._v(o.b, new V3()), r = o.r || 2, T = o.dur || 1, len = a.distanceTo(b); if (len < 0.5) return;
    const vx = (b.x - a.x) / T, vz = (b.z - a.z) / T, yaw = Math.atan2(vx, vz);
    const k = fx._sh('box', false, ROCK, a.x, a.y + r * 0.6, a.z, T); k.mode = 2; k.a0 = k.a1 = r * 0.9; k.vx = vx; k.vz = vz; k.o = 1; k.hold = 0.9; k.m.rotation.y = yaw; k.fn = (sh, kk, dt) => { sh.m.rotateX(dt * 9); };
    const m = fx._sh('box', false, 0x6cbf3c, a.x, a.y + r * 1.05, a.z, T); m.mode = 2; m.a0 = m.a1 = r * 0.55; m.vx = vx; m.vz = vz; m.o = 1; m.hold = 0.9; m.fn = k.fn; // moss on top
    fx._em(T, fx.low ? 14 : 28, (q) => { const t = q.t; fx._dust(a.x + vx * t, a.y, a.z + vz * t, 1, r * 0.5, DNG.dust); if (q.i % 3 === 0) fx._puff('earth', a.x + vx * t, a.y + 0.3, a.z + vz * t, 2, 3, 0.7); });
    MOB.burrowOut(fx, { pos: [a.x, a.y, a.z], color: ROCK });
    fx._later(T, () => { fx._dust(b.x, b.y, b.z, 6, r, DNG.dust); fx._spray(b.x, b.y + 0.5, b.z, 10, ROCK, 0x5a4a3a, 5, 1, 14, 0.2, false); });
  },
  shield(fx, o, c) { // Kael's Shield Throw: a spinning shield along pts (o.hop s per hop), then straight back to pts[0]
    const pts = (o.pts || []).map((p) => fx._v(p, new V3())), hop = o.hop || 0.16, { pal } = c; if (pts.length < 2) return;
    const route = [...pts, pts[0]];
    for (let i = 0; i + 1 < route.length; i++) {
      const A = route[i], B = route[i + 1], back = i === route.length - 2, T = back ? Math.max(0.2, A.distanceTo(B) / 30) : hop;
      fx._later(i * hop, () => {
        const s = fx._sh('disc', false, 0xc8ccd8, A.x, A.y, A.z, T); s.a0 = s.a1 = 0.75; s.vx = (B.x - A.x) / T; s.vy = (B.y - A.y) / T; s.vz = (B.z - A.z) / T; s.spin = 30; s.o = 1; s.hold = 0.95;
        const g = fx._sh('ring', false, GOLD, A.x, A.y + 0.02, A.z, T); g.a0 = g.a1 = 0.8; g.vx = s.vx; g.vy = s.vy; g.vz = s.vz; g.spin = 30; g.o = 1; g.hold = 0.95;
        if (i > 0) { fx._spray(A.x, A.y, A.z, 6, 0xffffff, pal.c, 3, 0.6, 6, 0.12, true); fx._ring(A.x, A.y - 0.8, A.z, 1.4, GOLD, 0.3); }
      });
    }
  },
  trap(fx, o, c) { // Rokh's Fire Trap: a smouldering rune circle in the sand for o.dur
    const { x, y, z } = c.p, r = o.r || 3, dur = o.dur || 12, col = 0xff8a3c;
    const L = (key, cl, a, op, spin) => { const s = fx._sh(key, false, cl, x, y + 0.1, z, dur); s.a0 = s.a1 = a; s.o = op; s.spin = spin; s.hold = 0.95; s.fin = 0.3; return s; };
    L('band', col, r, 0.8, 0.6).pulse = 0.35; L('ring', 0xffd23c, r * 0.55, 0.7, -1.2); L('disc', 0x5a2a10, r * 0.9, 0.35, 0);
    MOB.burrowOut(fx, { pos: [x, y, z], color: 0xe3c27a }, true);
  },
  trapPop(fx, o, c) { const { x, y, z } = c.p, r = o.r || 4; MOB.explode(fx, { pos: [x, y, z], r, color: 0xff6a2c }); fx._puff('fire', x, y + 0.4, z, 10, 6, 1.2); MOB.burrowOut(fx, { pos: [x, y, z], color: 0xe3c27a }); },
  vault(fx, o, c) { // Rokh's Vaulting Shot: a sand puff where he jumped, a dusty streak to where he lands
    const a = c.p, b = fx._v(o.to || o.pos, new V3()); MOB.burrowOut(fx, { pos: [a.x, a.y, a.z], color: 0xe3c27a }, true); fx._dust(a.x, a.y, a.z, 6, 1, 0xe3c27a);
    const L = a.distanceTo(b); if (L > 0.5) fx._tube(a.x, a.y + 1, a.z, new V3().subVectors(b, a).multiplyScalar(1 / L), L, 0.3, 0xe3c27a, 0.35, false).o = 0.5;
  },
  vent(fx, o, c) { // Ignis's Flame Vent: a roaring cone of fire, bigger and whiter with more Heat (o.k 1..2)
    const k = o.k || 1, { x, y, z } = c.p;
    MOB.breath(fx, { pos: [x, y, z], dir: o.dir, len: (o.len || 8) * (0.9 + 0.1 * k), dur: 0.5 + 0.25 * k, angle: 100, elem: 'fire' });
    fx._glow(x, y, z, 2 + k, k > 1.5 ? 0xfff3c0 : 0xff7a2c, 0.4); if (k > 1.5) fx.flash(0xff7a2c, 0.12, 0.3);
  },
  rocket(fx, o, c) { // Ignis's Rocket Jump: smoke trail rising from pos to `to`
    const a = c.p, b = fx._v(o.to || o.pos, new V3());
    fx._dust(a.x, a.y, a.z, 8, 1.2, 0x6a5a50);
    for (let i = 0; i < 8; i++) { const f = i / 7, px = a.x + (b.x - a.x) * f, pz = a.z + (b.z - a.z) * f, py = a.y + (b.y - a.y) * f + Math.sin(f * Math.PI) * 3; fx._later(f * 0.3, () => { fx._puff('fire', px, py + 1, pz, 2, 1.5, 0.8); fx._dust(px, py + 0.8, pz, 1, 0.4, 0x8a7a70); }); }
  },
  comet(fx, o, c) { // Luna's Comet Dive: a streak of starlight falling from high above onto `to`
    const a = c.p, b = fx._v(o.to || o.pos, new V3()), gold = 0xfff0a0, top = new V3(a.x, a.y + 7, a.z), d = new V3().subVectors(b, top), L = d.length() || 1; d.multiplyScalar(1 / L);
    fx._tube(top.x, top.y, top.z, d, L, 0.7, 0xb9a0ff, 0.35, true).o = 0.8; fx._tube(top.x, top.y, top.z, d, L, 0.25, gold, 0.3, false);
    fx._tube(a.x, a.y + 0.5, a.z, UP, 7, 0.4, 0xffffff, 0.25, true).o = 0.6;
    fx._later(0.2, () => { fx._glow(b.x, b.y + 1, b.z, 4, gold, 0.4); fx._spray(b.x, b.y + 0.5, b.z, 14, 0xffffff, gold, 6, 1, 8, 0.14, true); });
  },
  halo(fx, o, c) { // Luna's Halo Shield: a golden shell around her for o.dur (follows obj)
    const { x, y, z } = c.p, dur = o.dur || 6, obj = c.obj, gold = 0xfff0a0;
    const S = (key, add, col, oy, a, b, op, spin) => { const s = fx._sh(key, add, col, x, y + oy, z, dur); if (obj) { s.obj = obj; s.oy = oy; } s.a0 = s.a1 = a; s.b0 = s.b1 = b; s.o = op; s.spin = spin; s.hold = 0.9; s.fin = 0.2; return s; };
    S('orb', true, gold, 1, 1.4, 1.6, 0.35, 0.5).pulse = 0.3; S('halo', false, gold, 2.6, 0.7, 1, 0.95, 2); S('band', false, gold, 0.1, 1.6, 1, 0.8, -1);
    fx._glow(x, y + 1, z, 3, gold, 0.4); fx._spray(x, y + 1.4, z, 10, 0xffffff, gold, 3, 0.8, 2, 0.1, true);
  },
  tornado(fx, o, c) { // Luna's Whirlwind: a travelling whirlwind with feathers in it
    MOB.whirl(fx, { pos: o.pos, dir: o.dir, sp: o.sp || 7, dur: o.dur || 2, r: o.r || 3, color: 0xd8f4ff, elem: 'wind' });
  },
  riptide(fx, o, c) { // Nerissa's Riptide: water racing out a -> b, then sliding back toward a
    const { pal } = c, a = fx._v(o.a, new V3()), b = fx._v(o.b, new V3()), w = o.w || 2, T = o.dur || 0.7, L = a.distanceTo(b); if (L < 1) return;
    const d = new V3().subVectors(b, a).multiplyScalar(1 / L);
    fx._tube(a.x, a.y + 0.5, a.z, d, L, w * 0.5, pal.c, 0.45, false).o = 0.6; fx._tube(a.x, a.y + 0.5, a.z, d, L, w * 0.2, 0xffffff, 0.4, true);
    for (let i = 0; i < 5; i++) { const f = (i + 0.5) / 5; fx._later(0.25 * f, () => fx._puff('water', a.x + d.x * L * f, a.y + 0.4, a.z + d.z * L * f, 3, 3, 0.9)); }
    fx._later(T, () => { const back = d.clone().negate(); fx._tube(b.x, b.y + 0.4, b.z, back, L, w * 0.35, pal.hi, 0.4, true).o = 0.7; for (let i = 0; i < 6; i++) { const s = fx._arc(b.x - d.x * L * i / 6, b.y + 0.3, b.z - d.z * L * i / 6, w, pal.c, 0.4, 8, false, Math.atan2(d.x, d.z)); s.delay = i * 0.04; } });
  },
  bubble(fx, o, c) { // Nerissa's Bubble Prison: a shimmering bubble around the trapped monster for o.dur, then a pop
    const { x, y, z } = c.p, r = o.r || 1.6, h = o.h || 2, dur = o.dur || 3, { pal } = c;
    const b = fx._sh('orb', false, 0xbfeaff, x, y + h * 0.5, z, dur); b.mode = 2; b.a0 = r * 0.4; b.a1 = r + 0.4; b.o = 0.45; b.hold = 0.95; b.pulse = 0.15; b.ease = 1;
    const g = fx._sh('orb', true, 0xffffff, x, y + h * 0.5, z, dur); g.mode = 2; g.a0 = g.a1 = r + 0.45; g.o = 0.25; g.hold = 0.95; g.spin = 1;
    fx._em(dur, fx.low ? 4 : 8, () => { const a = rnd(TAU); fx._p(x + Math.cos(a) * r * 0.6, y + rnd(0.2, h), z + Math.sin(a) * r * 0.6, 0, rnd(0.5, 1.2), 0, 0.8, rnd(0.06, 0.12), 0xffffff, pal.hi, true); });
    fx._later(dur, () => fx._spray(x, y + h * 0.5, z, 18, 0xffffff, pal.c, 6, 1, 8, 0.14, true));
  },
  warp(fx, o, c) { MOB.blink(fx, { a: o.a, b: o.b, color: 0xb48cff }); const b = fx._v(o.b, new V3()); fx._spray(b.x, b.y + 1, b.z, 10, 0xffffff, 0xd8c8ff, 4, 0.8, 4, 0.12, true); },
  shadowStep(fx, o, c) { MOB.blink(fx, { a: o.a, b: o.b, color: 0x9fe0ff }); const b = fx._v(o.b, new V3()); fx._spray(b.x, b.y + 1, b.z, 8, 0xffffff, 0xbfeaff, 3, 0.6, 2, 0.1, true); },
  veil(fx, o, c) { // Yuki's Snow Veil: a burst of snow that hangs in the air a moment
    const { x, y, z } = c.p, r = o.r || 5, ice = 0xbfeaff;
    fx._dome(x, y, z, r, ice, 0.9, 0.35); fx._ring(x, y, z, r, 0xffffff, 0.5); fx.flash(ice, 0.12, 0.3);
    fx._em(1, fx.low ? 30 : 60, () => { const a = rnd(TAU), d = r * Math.sqrt(Math.random()); fx._p(x + Math.cos(a) * d, y + rnd(0.2, 2.5), z + Math.sin(a) * d, rs(0.6), rnd(-0.3, 0.6), rs(0.6), rnd(0.8, 1.4), rnd(0.1, 0.22), 0xffffff, ice, false); });
  },
  firePool(fx, o, c) { MOB.pool(fx, { pos: o.pos, r: o.r || 3, dur: o.dur || 3, color: 0xff6a2c }); fx._puff('fire', c.p.x, c.p.y + 0.4, c.p.z, 6, 3, 1); },
};

// ================================================================= monster attacks (v3)
// Each gets (fx, o). Positions are fresh vectors (the effects outlive the call); colours default to the danger palette.
const at = (fx, p) => fx._v(p, new V3());
const MOB = {
  charge(fx, o) { // dust streak along the dash a -> b
    const a = at(fx, o.a), b = at(fx, o.b), len = a.distanceTo(b); if (len < 1e-3) return; const d = b.clone().sub(a).multiplyScalar(1 / len), c = o.color ?? DNG.c;
    fx._tube(a.x, a.y + 0.5, a.z, d, len, 0.7, DNG.dust, 0.5, false).o = 0.4;
    for (let i = 0; i < 3; i++) fx._tube(a.x + rs(0.3), a.y + 0.3 + i * 0.4, a.z + rs(0.3), d, len, 0.05, i === 1 ? 0xffffff : c, 0.3 + i * 0.06, false);
    for (let i = 0; i < 8; i++) { const f = rnd(); fx._dust(a.x + d.x * len * f, a.y + d.y * len * f, a.z + d.z * len * f, 1, 0.5); }
    fx._ring(b.x, b.y, b.z, 1.4, c, 0.4); fx._dust(b.x, b.y, b.z, 5, 0.8); fx._dust(a.x, a.y, a.z, 3, 0.5);
  },
  leap(fx, o) { // shadow sliding a -> b under the jump, target filling at b, landing slam after dur
    const a = at(fx, o.a), b = at(fx, o.b), dur = Math.max(0.1, o.dur || 0.7), c = o.color ?? DNG.c, r = o.r || 2;
    fx._dust(a.x, a.y, a.z, 5, 0.6); fx._ring(a.x, a.y, a.z, 1.1, DNG.dust, 0.35);
    const s = fx._sh('disc', false, 0x100808, a.x, a.y + 0.08, a.z, dur); s.o = 0.5; s.hold = 0.9;
    s.fn = (s, k) => { s.m.position.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + 0.08, a.z + (b.z - a.z) * k); const q = r * (0.55 - 0.25 * Math.sin(k * Math.PI)); s.m.scale.set(q, 1, q); };
    fx._mark(b.x, b.y, b.z, r, c, dur, true); fx._later(dur, () => MOB.slam(fx, { pos: b, r, color: c }));
  },
  slam(fx, o) { // shockwave + debris around pos
    const { x, y, z } = at(fx, o.pos), r = o.r || 3, c = o.color ?? DNG.c;
    fx._ring(x, y, z, r, c, 0.5); fx._edge(x, y, z, r, tint(c, 0.6), 0.5); fx._wall(x, y, z, r, 0.9, c, 0.5); fx._glow(x, y + 0.5, z, r * 0.9, c, 0.25);
    fx._puff('earth', x, y + 0.2, z, 8 + r, 4 + r * 0.5, 1); fx._dust(x, y, z, 6, r * 0.6);
    const s = fx._sh('disc', false, 0x2a1c14, x, y + 0.08, z, 1.2); s.a0 = s.a1 = r * 0.5; s.o = 0.5; s.hold = 0.4;                // crater mark
    if (!fx.low) fx._ring(x, y + 0.04, z, r * 0.6, DNG.hi, 0.6).delay = 0.08;
  },
  breath(fx, o) { // cone of particles flowing from pos along dir for dur (colour by elem unless color is given)
    const p = at(fx, o.pos), d = (fx._dir(o.dir) || FWD).clone(), len = o.len || 7, dur = o.dur || 1.2, e = o.elem, T = 0.55;
    const ha = Math.tan(clamp((o.angle > 6.3 ? o.angle * Math.PI / 180 : o.angle || 0.9) / 2, 0.05, 1.3)), B = o.color != null ? [tint(o.color, 0.6), o.color, dark(o.color, 0.6), true] : BREATH[e] || BREATH.none;
    let ux = d.z, uz = -d.x; const ul = Math.hypot(ux, uz) || 1; ux /= ul; uz /= ul;                                               // sideways; the cone also spreads along +Y
    for (let i = 0; i < 2; i++) { const s = fx._sh('cone', !!i, B[i ? 0 : 1], p.x + d.x * len * 0.5, p.y + d.y * len * 0.5, p.z + d.z * len * 0.5, dur); s.m.quaternion.setFromUnitVectors(UP, d); s.a0 = s.a1 = len * ha * (i ? 0.6 : 1); s.b0 = len * 0.3; s.b1 = len; s.o = i ? 0.3 : 0.32; s.hold = 0.8; s.fin = 0.15; s.flick = 0.3; s.spin = i ? -5 : 4; s.fn = (s, k) => s.m.position.set(p.x + d.x * s.m.scale.y * 0.5, p.y + d.y * s.m.scale.y * 0.5, p.z + d.z * s.m.scale.y * 0.5); } // flickering cone volume, tip at the mouth
    fx._em(dur, 90, (m) => {
      const s = rs(ha), v = rs(ha * 0.6), sp = len / T * rnd(1, 1.4), q = fx._p(p.x, p.y, p.z, (d.x + ux * s) * sp, (d.y + v) * sp, (d.z + uz * s) * sp, T * rnd(0.8, 1.1), rnd(0.2, 0.4), B[0], m.i % 3 ? B[1] : B[2], B[3] && m.i % 2 === 0);
      q.grow = 2.6; q.vrot = rs(5); if (B[3]) q.flick = 0.3;
    });
    const g = fx._glow(p.x + d.x * 0.5, p.y + d.y * 0.5, p.z + d.z * 0.5, 2.4, B[1], dur); g.a0 = g.a1; g.hold = 0.8; g.flick = 0.3;
  },
  beam(fx, o) { // held, menacing beam a -> b for dur, with sparks where it lands
    const a = at(fx, o.a), b = at(fx, o.b), len = a.distanceTo(b); if (len < 1e-3) return; const d = b.clone().sub(a).multiplyScalar(1 / len), dur = o.dur || 1, w = o.w || 0.8, c = o.color ?? DNG.c;
    const T = (rad, col, add, op, fl) => { fx.pri = !add; const s = fx._tube(a.x, a.y, a.z, d, len, rad, col, dur, add); fx.pri = false; s.a1 = rad; s.hold = 0.85; s.o = op; s.flick = fl; s.fin = 0.08; };
    T(w * 0.55, dark(c, 0.4), false, 0.6, 0.2); T(w * 0.34, c, false, 0.95, 0.25); T(w * 0.12, 0xffffff, false, 1, 0.1); T(w * 0.8, c, true, 0.22, 0.6); // dark hull, body, core, crackle
    for (const q of [a, b]) { const g = fx._glow(q.x, q.y, q.z, w * (q === b ? 4.5 : 3) + 1, c, dur); g.a0 = g.a1; g.hold = 0.85; g.flick = 0.35; }
    fx._em(dur, 26, (m) => {
      const p = fx._p(b.x, b.y, b.z, rs(4) - d.x * 2, rnd(1, 5), rs(4) - d.z * 2, rnd(0.3, 0.55), rnd(0.08, 0.15), 0xffffff, c, m.i & 1); p.g = 12; p.stretch = 0.12;
      if (m.i % 5 === 0) fx._ring(b.x, b.y - 0.2, b.z, w * 1.6 + 0.4, c, 0.35);
    });
  },
  lob(fx, o) { // blob arcing a -> b over dur (peak = max(2, 0.35 x distance) above the straight line), trail, burst on landing
    const a = at(fx, o.a), b = at(fx, o.b), dur = Math.max(0.1, o.dur || 1), c = o.color ?? DNG.hi, hi = tint(c, 0.5), H = Math.max(2, a.distanceTo(b) * 0.35);
    const path = (k, out) => out.set(a.x + (b.x - a.x) * k, a.y + (b.y - a.y) * k + H * 4 * k * (1 - k), a.z + (b.z - a.z) * k), fn = (s, k) => path(k, s.m.position);
    let s = fx._sh('orb', false, c, a.x, a.y, a.z, dur); s.mode = 2; s.a0 = s.a1 = o.size || 0.48; s.hold = 1; s.spin = 6; s.fn = fn;
    s = fx._glow(a.x, a.y, a.z, 1.8, c, dur); s.a0 = s.a1; s.hold = 1; s.fn = fn;
    fx._em(dur, 30, (m) => { const q = path(m.t / dur, _b); fx._p(q.x, q.y, q.z, rs(0.4), rnd(0.2, 0.8), rs(0.4), 0.4, rnd(0.12, 0.22), m.i & 1 ? hi : c, c, m.i & 1).vrot = rs(6); });
    fx._later(dur, () => { fx._ring(b.x, b.y, b.z, o.r || 1.6, c, 0.4); fx._glow(b.x, b.y + 0.3, b.z, 2.4, c, 0.25); fx._spray(b.x, b.y + 0.2, b.z, 9, hi, c, 3.5, 1.1, 14, 0.16); });
  },
  pool(fx, o) { // lingering ground pool that bubbles for dur (poison green by default)
    const { x, y, z } = at(fx, o.pos), r = o.r || 2.5, dur = Math.max(0.6, o.dur || 4), c = o.color ?? 0x6fdc3c, hi = tint(c, 0.55), hold = 1 - 0.4 / dur;
    const L = (key, col, sc, op, oy, spin) => { fx.pri = true; const s = fx._sh(key, false, col, x, y + oy, z, dur); fx.pri = false; s.a0 = s.a1 = r * sc; s.o = op; s.hold = hold; s.fin = 0.3; s.spin = spin; return s; };
    L('disc', dark(c, 0.5), 1, 0.65, 0.07, 0); L('disc', c, 0.8, 0.5, 0.09, 0.6).pulse = 0.25; L('band', hi, 1, 0.85, 0.1, -0.4).pulse = 0.3;
    fx._em(dur - 0.3, 4 + r * 2.5, (m) => {
      const a = rnd(TAU), q = Math.sqrt(Math.random()) * r * 0.9, px = x + Math.cos(a) * q, pz = z + Math.sin(a) * q;
      fx._p(px, y + 0.12, pz, 0, rnd(0.5, 1.4), 0, rnd(0.4, 0.8), rnd(0.12, 0.24), hi, c, m.i % 4 === 0).vrot = rs(3);
      if (m.i % 4 === 0) { const s = fx._sh('band', false, hi, px, y + 0.11, pz, 0.4); s.a0 = 0.1; s.a1 = 0.45; s.o = 0.8; }       // a bubble pops
    });
    fx._spray(x, y + 0.1, z, 6, hi, c, 2.5, 1, 12, 0.15);
  },
  web(fx, o) { // sticky strands snapping onto the target
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0xf0f0f0;
    for (let i = 0; i < (fx.low ? 5 : 8); i++) { const a = i * 0.785 + rnd(0.5), s = fx._tube(x, y + 0.9, z, _d.set(Math.cos(a), rnd(-0.6, 0.3), Math.sin(a)).normalize(), rnd(1, 1.8), 0.03, c, 0.7, false); s.a1 = 0.03; s.b0 = 0.1; s.ease = 0; s.hold = 0.6; s.o = 0.9; }
    const s = fx._sh('band', false, c, x, y + 0.1, z, 0.7); s.a0 = 0.3; s.a1 = 1.4; s.o = 0.8; fx._spray(x, y + 0.9, z, 6, 0xffffff, c, 2, 0.6, 5, 0.1);
  },
  freeze(fx, o) { // frost burst: ice spikes + flakes
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0x9fe0ff;
    for (let i = 0; i < (fx.low ? 4 : 7); i++) {
      const a = i * 0.9 + rnd(0.5), s = fx._sh('cone', false, i & 1 ? 0xffffff : c, x + Math.cos(a) * 0.35, y + 0.55, z + Math.sin(a) * 0.35, 0.9);
      s.m.quaternion.setFromUnitVectors(DOWN, _d.set(Math.cos(a) * 0.7, 1, Math.sin(a) * 0.7).normalize()); s.a0 = s.a1 = 0.16; s.b0 = 0.2; s.b1 = rnd(0.9, 1.6); s.o = 0.85; s.hold = 0.6;
    }
    fx._ring(x, y, z, 1.6, c, 0.45); fx._glow(x, y + 0.8, z, 2.4, c, 0.3); fx._spray(x, y + 0.8, z, 8, 0xffffff, c, 2.5, 0.7, 4, 0.12, true);
  },
  poison(fx, o) { // sickly green bubbles
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0x7fdc3c;
    fx._glow(x, y + 0.8, z, 2, c, 0.3); fx._ring(x, y, z, 1.2, c, 0.4);
    for (let i = fx._n(9); i-- > 0;) { const p = fx._p(x + rs(0.5), y + rnd(0.3, 1.4), z + rs(0.5), rs(0.6), rnd(0.8, 2), rs(0.6), rnd(0.5, 0.9), rnd(0.12, 0.24), tint(c, 0.5), dark(c, 0.6), i % 3 === 0); p.drag = 1.2; p.vrot = rs(3); }
  },
  pull(fx, o) { // tendril / chain from a to b for 0.4 s, motes dragged toward a
    const a = at(fx, o.a), b = at(fx, o.b), len = a.distanceTo(b); if (len < 1e-3) return; const c = o.color ?? DNG.v, sd = rnd(99), d = b.clone().sub(a).multiplyScalar(1 / len);
    fx._bolt(a, b, dark(c, 0.5), 0.2, 0.4, false, sd).flick = 0.1; fx._bolt(a, b, tint(c, 0.4), 0.07, 0.4, false, sd).flick = 0.1;
    fx._glow(b.x, b.y, b.z, 1.6, c, 0.4); fx._glow(a.x, a.y, a.z, 1.2, c, 0.4);
    for (let i = fx._n(8); i-- > 0;) { const f = rnd(0.3, 1), sp = len * 2.2, p = fx._p(a.x + d.x * len * f, a.y + d.y * len * f, a.z + d.z * len * f, -d.x * sp, -d.y * sp, -d.z * sp, f * 0.42, rnd(0.09, 0.15), tint(c, 0.5), c, i & 1); p.stretch = 0.12; }
  },
  summon(fx, o) { // rune circle + pillar
    const { x, y, z } = at(fx, o.pos), c = o.color ?? DNG.v, r = o.r || 1.6, hi = tint(c, 0.5);
    let s = fx._sh('band', false, c, x, y + 0.1, z, 0.9); s.a0 = s.a1 = r; s.o = 0.95; s.spin = 3; s.hold = 0.6;
    s = fx._sh('disc', false, dark(c, 0.5), x, y + 0.08, z, 0.9); s.a0 = s.a1 = r; s.o = 0.5; s.hold = 0.6;
    s = fx._ring(x, y, z, r, hi, 0.5); s.a0 = r * 1.6; s.a1 = r * 0.2; s.ease = 2;
    fx._pil(x, y, z, r * 0.45, 9, c, 0.8); fx._glow(x, y + 1, z, r * 2.2, c, 0.5);
    for (let i = fx._n(10); i-- > 0;) fx._orb(x, y + rnd(0.3), z, r, i * 0.7, 6, -r * 0.8, rnd(2, 5), rnd(0.5, 0.8), rnd(0.09, 0.15), hi, c, i & 1);
  },
  split(fx, o) { // goo bursting into two halves
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0x7fdc6a, hi = tint(c, 0.5), a = rnd(TAU);
    for (let i = 0; i < 2; i++) {
      const sx = Math.cos(a + i * Math.PI) * 1.7, sz = Math.sin(a + i * Math.PI) * 1.7, s = fx._sh('orb', false, i ? hi : c, x, y + 0.6, z, 0.55); s.mode = 2; s.a0 = 0.7; s.a1 = 0.4; s.o = 0.9; s.hold = 0.6; s.spin = 5;
      s.fn = (s, k) => s.m.position.set(x + sx * k, y + 0.6 + 3.2 * k * (1 - k) - 0.4 * k, z + sz * k);
    }
    fx._ring(x, y, z, 1.8, c, 0.45); fx._glow(x, y + 0.6, z, 2.4, c, 0.25); fx._spray(x, y + 0.6, z, 12, hi, c, 3.5, 1, 14, 0.18);
  },
  explodeFuse(fx, o) { // quickening warning pulses on a monster about to blow; follows obj (else stays at pos); returns { stop() }
    const obj = o.obj && o.obj.isObject3D && o.obj.parent ? o.obj : null, p = obj ? objPos(obj, new V3()) : at(fx, o.pos), dur = o.dur || 1.5, c = o.color ?? DNG.c;
    const h = (obj && obj.userData.h) || 1.6, rad = ((obj && obj.userData.r) || 0.5) + 0.5; let ph = 1;
    const sh = fx._sh('orb', false, c, p.x, p.y + h * 0.5, p.z, dur); sh.obj = obj; sh.oy = h * 0.5; sh.a0 = rad * 0.9; sh.a1 = rad * 1.25; sh.b0 = h * 0.6; sh.b1 = h * 0.8; sh.ease = 2; sh.o = 0.4; sh.pulse = 0.6; sh.hold = 0.95; sh.fin = 0.2; // swelling red shell
    return fx._em(dur, 30, (m) => {
      ph += (2 + 9 * m.t / dur) / (30 * fx.q); if (ph < 1) return; ph -= 1;
      const g = fx._glow(m.x, m.y + h * 0.5, m.z, rad * 3.4, m.i & 1 ? c : DNG.hi, 0.16); g.obj = m.obj; g.oy = h * 0.5;
      const s = fx._sh('band', false, c, m.x, m.y + 0.1, m.z, 0.22); s.a0 = rad * 0.5; s.a1 = rad * 1.8; s.o = 0.9;
      fx._p(m.x + rs(rad), m.y + h, m.z + rs(rad), rs(1), rnd(1.5, 3), rs(1), 0.35, 0.12, 0xffffff, c, true);
    }, obj, p.x, p.y, p.z);
  },
  explode(fx, o) { // blast of radius r
    const { x, y, z } = at(fx, o.pos), r = o.r || 3, c = o.color ?? DNG.c, hi = tint(c, 0.5);
    fx._glow(x, y + 0.8, z, r * 2.2, hi, 0.3).flick = 0.3; fx._dome(x, y, z, r * 0.85, c, 0.45, 0.55); fx._ring(x, y, z, r, c, 0.5); fx._edge(x, y, z, r, 0xffffff, 0.5); fx._wall(x, y, z, r, 1, hi, 0.5);
    fx._spray(x, y + 0.5, z, 14, 0xffffff, c, 5 + r * 0.6, 1, 10, 0.2, true); if (o.color == null) fx._puff('fire', x, y + 0.4, z, 8, 4 + r * 0.5, 1.1); fx._dust(x, y, z, 6, r * 0.5, 0x5a5048);
    const s = fx._sh('disc', false, 0x1c1210, x, y + 0.08, z, 1.4); s.a0 = s.a1 = r * 0.6; s.o = 0.55; s.hold = 0.4;                // scorch
  },
  burrowIn(fx, o) { MOB.burrowOut(fx, o, true); },
  burrowOut(fx, o, inward) { // dirt / sand / snow / rock fountain: pass the terrain colour
    const { x, y, z } = at(fx, o.pos), c = o.color ?? DNG.dirt, dk = dark(c, 0.65), hi = tint(c, 0.3);
    for (let i = fx._n(inward ? 10 : 18); i-- > 0;) { const a = rnd(TAU), h = rnd(0.5, inward ? 2 : 3.2), p = fx._p(x + Math.cos(a) * 0.4, y + 0.1, z + Math.sin(a) * 0.4, Math.cos(a) * h, rnd(3, inward ? 6 : 10), Math.sin(a) * h, rnd(0.6, 1.1), rnd(0.14, 0.34), i % 3 ? c : hi, dk, false); p.g = 24; p.vrot = rs(10); p.floor = y; }
    fx._dust(x, y, z, inward ? 5 : 8, 0.8, hi);
    const s = fx._ring(x, y, z, inward ? 1.4 : 2.2, c, 0.5); if (inward) { s.a0 = 1.8; s.a1 = 0.3; s.ease = 2; }
    const d = fx._sh('disc', false, dk, x, y + 0.08, z, 1.3); d.a0 = d.a1 = 1; d.o = 0.55; d.hold = 0.5;                             // the hole / mound
  },
  blink(fx, o) { // vanish puff at a, appear flash at b
    const a = at(fx, o.a), b = at(fx, o.b), c = o.color ?? DNG.v, hi = tint(c, 0.5), len = a.distanceTo(b);
    let s = fx._ring(a.x, a.y, a.z, 1.3, c, 0.3); s.a0 = 1.3; s.a1 = 0.1; s.ease = 2; fx._glow(a.x, a.y + 1, a.z, 2.4, c, 0.25);
    s = fx._sh('cyl', false, c, a.x, a.y, a.z, 0.3); s.a0 = 0.5; s.a1 = 0.03; s.b0 = 2; s.b1 = 3.2; s.o = 0.7;
    for (let i = fx._n(7); i-- > 0;) fx._orb(a.x, a.y + rnd(0.2, 1.6), a.z, 0.7, rnd(TAU), 9, -1.8, 1, 0.35, 0.1, hi, c, i & 1);
    if (len > 0.5) fx._tube(a.x, a.y + 1, a.z, b.clone().sub(a).multiplyScalar(1 / len), len, 0.06, hi, 0.3, false).o = 0.5;
    fx._later(0.12, () => {
      fx._glow(b.x, b.y + 1, b.z, 3, c, 0.3); fx._ring(b.x, b.y, b.z, 1.5, c, 0.4); fx._spray(b.x, b.y + 1, b.z, 7, 0xffffff, c, 3, 0.6, 3, 0.11, true, 0.12);
      const k = fx._sh('cyl', false, hi, b.x, b.y, b.z, 0.35); k.a0 = 0.1; k.a1 = 0.45; k.b0 = 3; k.b1 = 1.5; k.o = 0.75;
    });
  },
  howl(fx, o) { // rings of sound rolling out from the head
    const { x, y, z } = at(fx, o.pos), r = o.r || 8, c = o.color ?? DNG.hi;
    for (let i = 0; i < 3; i++) { const s = fx._sh(i ? 'band' : 'ring', false, i === 1 ? 0xffffff : c, x, y + 1.2, z, 0.75); s.a0 = 0.4; s.a1 = r * (1 - i * 0.12); s.o = 0.75; s.delay = i * 0.13; s.pow = 1.4; s.ease = 1; }
    fx._glow(x, y + 1.4, z, 2.2, c, 0.35);
  },
  heal(fx, o) { // green plus-shaped motes
    const { x, y, z } = at(fx, o.pos), c = o.color ?? HEAL.c;
    fx._ring(x, y, z, 1.3, c, 0.45); fx._glow(x, y + 1, z, 2.2, HEAL.g, 0.4);
    for (let i = 0; i < (fx.low ? 3 : 5); i++) { const s = fx._sh('plus', false, i & 1 ? HEAL.hi : c, x + rs(0.8), y + rnd(0.4, 1.4), z + rs(0.8), 0.9); s.mode = 2; s.a0 = 0.2; s.a1 = 0.46; s.vy = 1.5; s.hold = 0.5; s.delay = i * 0.07; s.m.quaternion.copy(fx.camera.quaternion); }
    for (let i = fx._n(6); i-- > 0;) fx._orb(x, y + 0.1, z, 0.8, i, 3.5, -0.2, rnd(1.6, 2.4), 0.8, 0.12, HEAL.hi, c, i & 1);
  },
  shieldBreak(fx, o) { // bubble bursting into glass shards
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0x9fd8ff, hi = tint(c, 0.6), r = o.r || 1.3;
    const s = fx._sh('orb', false, hi, x, y + 0.9, z, 0.3); s.mode = 2; s.a0 = r; s.a1 = r * 1.6; s.o = 0.6; fx._ring(x, y, z, r * 1.8, c, 0.4); fx._glow(x, y + 0.9, z, r * 3, hi, 0.2);
    for (let i = fx._n(14); i-- > 0;) { const a = rnd(TAU), u = rnd(-0.3, 1), q = Math.sqrt(1 - Math.min(1, u * u)), sp = rnd(3, 6), p = fx._p(x + Math.cos(a) * q * r, y + 0.9 + u * r, z + Math.sin(a) * q * r, Math.cos(a) * q * sp, u * sp + 1.5, Math.sin(a) * q * sp, rnd(0.5, 0.9), rnd(0.1, 0.2), 0xffffff, c, i % 3 === 0); p.g = 16; p.stretch = 0.1; p.floor = y; }
  },
  // ---- boss signature abilities (see docs/BOSSES.md). All take an optional color and elem ('earth'|'fire'|'water'|'wind'|'none').
  windup(fx, o) { // charging rune circle under a boss: spinning bands, motes sucked inward, a swelling glow; lasts o.dur
    const { x, y, z } = at(fx, o.pos), r = o.r || 3, dur = Math.max(0.2, o.dur || 1), c = o.color ?? DNG.v, hi = tint(c, 0.55);
    fx.pri = true; let s = fx._sh('band', false, c, x, y + 0.13, z, dur); fx.pri = false; s.a0 = r * 0.4; s.a1 = r; s.ease = 1; s.o = 0.95; s.hold = 0.92; s.spin = 2.5; s.pulse = 0.3;
    s = fx._sh('ring', false, hi, x, y + 0.14, z, dur); s.a0 = r * 0.3; s.a1 = r * 0.82; s.ease = 1; s.o = 0.55; s.hold = 0.92; s.spin = -4;
    s = fx._sh('disc', false, dark(c, 0.5), x, y + 0.1, z, dur); s.a0 = r * 0.2; s.a1 = r; s.ease = 1; s.o = 0.35; s.hold = 0.92;
    const g = fx._glow(x, y + (o.h || 1.5), z, r * 1.6, c, dur); g.a0 = r * 0.3; g.ease = 2; g.hold = 0.9; g.pulse = 0.35;
    fx._em(dur, 26, (m) => { const a = rnd(TAU), p = fx._orb(x, y + rnd(0.1, 1.6), z, r * rnd(0.9, 1.3), a, 3 + m.t * 5, -r * 1.1, rnd(0.2, 1.4), 0.8, rnd(0.08, 0.15), m.i & 1 ? 0xffffff : hi, c, true); p.stretch = 0.15; });
  },
  shockwave(fx, o) { // a wall of force rolling out from pos to radius r at speed sp (jump over it!)
    const { x, y, z } = at(fx, o.pos), r = o.r || 12, sp = o.sp || 9, T = Math.max(0.3, r / sp), c = o.color ?? DNG.hi, hi = tint(c, 0.55), e = o.elem || 'earth';
    const W = (key, add, col, h, op) => { const s = fx._sh(key, add, col, x, y + (key === 'cyl' ? 0.02 : 0.1), z, T); s.a0 = 0.5; s.a1 = r; s.b0 = s.b1 = h; s.ease = 1; s.o = op; s.hold = 0.75; s.fin = 0.05; return s; };
    W('cyl', false, c, 1.1, 0.6); W('rim', true, 0xffffff, 1, 0.9); W('band', false, hi, 1, 0.85); if (!fx.low) W('cyl', true, hi, 0.5, 0.4);
    fx._em(T, fx.low ? 22 : 40, (m) => { const k = m.t / T, rr = 0.5 + (r - 0.5) * k, a = rnd(TAU); if (m.i & 1) fx._dust(x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, 1, 0.2); else fx._puff(e, x + Math.cos(a) * rr, y + 0.2, z + Math.sin(a) * rr, 1, 2.2, 0.8, true); });
  },
  ringWarn(fx, o) { // telegraph for a shockwave: pulsing outer band at r and bright rings sweeping outward over dur
    const { x, y, z } = at(fx, o.pos), r = o.r || 12, dur = Math.max(0.2, o.dur || 1), c = o.color ?? DNG.c;
    fx.pri = true; let s = fx._sh('band', false, c, x, y + 0.12, z, dur); fx.pri = false; s.a0 = s.a1 = r; s.o = 0.9; s.hold = 0.95; s.pulse = 0.4;
    for (let i = 0; i < 3; i++) { s = fx._sh('rim', false, tint(c, 0.4), x, y + 0.13, z, Math.min(0.7, dur)); s.a0 = 0.6; s.a1 = r; s.ease = 1; s.o = 0.8; s.delay = i * dur / 3; }
  },
  spikes(fx, o) { // a line of spikes (roots, rock, ice, crystal, flame) erupting from a to b, nearest first
    const a = at(fx, o.a), b = at(fx, o.b), len = a.distanceTo(b); if (len < 0.5) return; const c = o.color ?? DNG.hi, hi = tint(c, 0.5), e = o.elem || 'earth', n = Math.min(fx.low ? 7 : 11, Math.ceil(len / 1.7));
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, px = a.x + (b.x - a.x) * f + rs(0.3), pz = a.z + (b.z - a.z) * f + rs(0.3), h = rnd(1.3, 2.3) * (o.h || 1), s = fx._sh('cone', false, i & 1 ? hi : c, px, a.y + h * 0.5, pz, 0.85);
      s.m.quaternion.setFromUnitVectors(DOWN, _d.set(rs(0.25), 1, rs(0.25)).normalize()); s.a0 = 0.15; s.a1 = 0.42; s.b0 = 0.2; s.b1 = h; s.o = 0.95; s.hold = 0.6; s.delay = f * 0.22; s.ease = 0;
      if (i % 2 === 0) fx._later(f * 0.22, () => fx._puff(e, px, a.y + 0.3, pz, 2, 2.6, 0.8));
    }
    fx._tube(a.x, a.y + 0.15, a.z, _d.set(b.x - a.x, 0, b.z - a.z).normalize(), len, 0.5, c, 0.5, false).o = 0.5;
  },
  strike(fx, o) { // a bolt from the sky onto pos
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0xffe066, sd = rnd(99);
    _a.set(x + rs(2), y + 18, z + rs(2)); _b.set(x, y + 0.1, z); fx._bolt(_a, _b, c, 0.3, 0.3, false, sd).o = 1; fx._bolt(_a, _b, 0xffffff, 0.1, 0.26, false, sd);
    fx._glow(x, y + 0.6, z, 4, c, 0.3); fx._ring(x, y, z, o.r || 2.4, c, 0.4); fx._edge(x, y, z, o.r || 2.4, 0xffffff, 0.4); fx._spray(x, y + 0.3, z, 10, 0xffffff, c, 4, 1, 10, 0.12, true, 0.12);
    const s = fx._sh('disc', false, 0x1a1420, x, y + 0.08, z, 1.1); s.a0 = s.a1 = (o.r || 2.4) * 0.5; s.o = 0.5; s.hold = 0.4;
  },
  whirl(fx, o) { // a whirlwind / waterspout / firestorm travelling from pos along dir at sp for dur seconds
    const p = at(fx, o.pos), d = (fx._dir(o.dir) || FWD).clone(), sp = o.sp || 5, dur = Math.max(0.3, o.dur || 3), r = o.r || 1.8, c = o.color ?? 0xd8f4ff, hi = tint(c, 0.5), e = o.elem || 'wind', vx = d.x * sp, vz = d.z * sp;
    const L = (key, add, col, oy, a, b, op, spin) => { const s = fx._sh(key, add, col, p.x, p.y + oy, p.z, dur); s.vx = vx; s.vz = vz; s.a0 = a * 0.4; s.a1 = a; s.b0 = s.b1 = b; s.o = op; s.spin = spin; s.hold = 0.85; s.fin = 0.3; s.ease = 0; return s; };
    L('cyl', false, c, 0, r * 0.75, 4.2, 0.4, 7).pulse = 0.3; L('cyl', true, hi, 0, r * 0.35, 5, 0.45, -9);
    for (let i = 0; i < 3; i++) L('arc', false, i === 1 ? 0xffffff : c, 0.6 + i * 1.3, r * (0.7 + i * 0.25), 1, 0.85, 14 + i * 3);
    fx._em(dur, fx.low ? 14 : 26, (m) => { const cx = p.x + vx * m.t, cz = p.z + vz * m.t, q = fx._orb(cx, p.y + rnd(0, 0.6), cz, r * rnd(0.4, 1), rnd(TAU), 9, 0.3, rnd(2, 5), 0.6, rnd(0.08, 0.16), m.i & 1 ? 0xffffff : hi, c, m.i & 1); q.stretch = 0.2; if (m.i % 3 === 0) fx._dust(cx, p.y, cz, 1, r * 0.6, e === 'fire' ? 0x5a3020 : e === 'water' ? 0xbfeaff : DNG.dust); });
  },
  nova(fx, o) { // a charged blast of radius r around pos: dome, double shock ring, sky pillar, element debris
    const { x, y, z } = at(fx, o.pos), r = o.r || 7, c = o.color ?? DNG.c, hi = tint(c, 0.55), e = o.elem || 'none';
    fx._dome(x, y, z, r, c, 0.55, 0.5); fx._ring(x, y, z, r * 1.15, c, 0.55); fx._edge(x, y, z, r * 1.15, 0xffffff, 0.55); fx._wall(x, y, z, r, 1.8, hi, 0.5);
    fx._ring(x, y + 0.04, z, r * 1.5, hi, 0.75, true).delay = 0.1; fx._pil(x, y, z, Math.min(2.5, r * 0.25), 22, c, 0.7); fx._glow(x, y + 1.5, z, r * 1.8, hi, 0.4);
    fx._crown(e, x, y, z, r * 0.7, 12, 1.2); fx._spray(x, y + 0.6, z, 18, 0xffffff, c, 6 + r * 0.5, 1.1, 10, 0.2, true, 0.1); fx._linger(e, x, y, z, r * 0.8, 0.8, 18);
    const s = fx._sh('disc', false, 0x1c1210, x, y + 0.08, z, 1.6); s.a0 = s.a1 = r * 0.7; s.o = 0.45; s.hold = 0.4;
  },
  phase(fx, o) { // a boss transforms: implosion, then a sky pillar, shock dome and spinning element crown
    const { x, y, z } = at(fx, o.pos), r = o.r || 5, c = o.color ?? DNG.v, hi = tint(c, 0.55), e = o.elem || 'none', h = o.h || 3;
    let s = fx._ring(x, y, z, r * 1.6, c, 0.6); s.a0 = r * 1.6; s.a1 = 0.4; s.ease = 2; const g = fx._glow(x, y + h * 0.5, z, r * 1.2, hi, 0.6); g.a0 = r * 2; g.a1 = r * 0.4;
    for (let i = fx._n(20); i-- > 0;) fx._orb(x, y + rnd(0.2, h), z, r * rnd(1.2, 1.8), rnd(TAU), 6, -r * 2.6, rnd(-0.5, 0.5), 0.55, rnd(0.1, 0.18), 0xffffff, c, true);
    fx._later(0.55, () => {
      fx._pil(x, y, z, r * 0.35, 40, c, 1.2); fx._dome(x, y, z, r * 1.1, c, 0.8, 0.5); fx._ring(x, y, z, r * 2.2, c, 0.8); fx._edge(x, y, z, r * 2.2, 0xffffff, 0.8); fx._wall(x, y, z, r * 2.2, 2.6, hi, 0.8);
      for (let i = 0; i < 3; i++) { const k = fx._arc(x, y + 0.8 + i * h * 0.35, z, r * (0.6 + i * 0.2), i === 1 ? 0xffffff : c, 0.9, i & 1 ? -15 : 15, false, i * 2); k.a1 = r * (1 + i * 0.3); k.vy = 1.2; }
      fx._crown(e, x, y, z, r * 0.9, 14, 1.4); fx._spray(x, y + h * 0.5, z, 22, 0xffffff, c, 8, 1.2, 9, 0.22, true, 0.1); fx._linger(e, x, y, z, r, 1.2, 24); fx.flash(c, 0.22, 0.6);
    });
  },
  meteorHit(fx, o) { // heavy impact for meteor / rock / ice rain (element debris, scorch)
    const { x, y, z } = at(fx, o.pos), r = o.r || 2.4, e = o.elem || 'fire', c = o.color ?? (PAL[e] || PAL.fire).c;
    fx._impact(PAL[e] ? e : 'fire', x, y, z, r, 3, fx.low); fx._ring(x, y, z, r * 1.2, c, 0.4);
  },
};

// ================================================================= rituals, world events, party (v3)
const steam = (fx, x, y, z) => { const p = fx._p(x, y, z, rs(0.3), rnd(1, 2.2), rs(0.3), rnd(0.6, 1), rnd(0.16, 0.26), 0xf4f4f4, 0xc8c8c8, false); p.drag = 1; p.grow = 2.4; p.vrot = rs(2); };
const EV = {
  light(fx, o) { // a brazier / lantern / pylon igniting, with a beam to the sky
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0xffb03c, hi = tint(c, 0.5);
    fx._pil(x, y, z, 0.7, 34, c, 1.6); fx._glow(x, y + 0.6, z, 5, c, 0.7); fx._ring(x, y, z, 2.6, c, 0.6); fx._edge(x, y, z, 2.6, 0xffffff, 0.6); fx._ring(x, y, z, 4, hi, 0.9, true).delay = 0.15;
    fx._spray(x, y + 0.5, z, 12, 0xffffff, c, 3, 1.4, 6, 0.13, true, 0.1);
    fx._em(1.6, 16, (m) => fx._orb(x, y + 0.3, z, rnd(0.3, 0.8), rnd(TAU), 4, 0.2, rnd(3, 7), rnd(0.6, 1), rnd(0.08, 0.14), hi, c, m.i & 1));
  },
  break(fx, o) { // a seal shattering; the released wisp flies to o.to (the arena centre) when given
    const p = at(fx, o.pos), c = o.color ?? DNG.v, hi = tint(c, 0.5);
    MOB.shieldBreak(fx, { pos: p, color: c, r: 1.1 }); fx._ring(p.x, p.y, p.z, 3, c, 0.6); fx._edge(p.x, p.y, p.z, 3, 0xffffff, 0.6); fx._dome(p.x, p.y, p.z, 1.8, c, 0.5);
    if (!o.to) return;
    const b = at(fx, o.to), D = p.distanceTo(b), T = clamp(D / 14, 0.7, 2), H = 2.5 + D * 0.12;
    const path = (k, out) => out.set(p.x + (b.x - p.x) * k, p.y + 1 + (b.y - p.y) * k + H * Math.sin(k * Math.PI), p.z + (b.z - p.z) * k);
    const g = fx._glow(p.x, p.y + 1, p.z, 2.4, hi, T); g.a0 = g.a1; g.hold = 1; g.fn = (s, k) => path(k, s.m.position);
    fx._em(T, 34, (m) => { const q = path(m.t / T, _b); fx._p(q.x + rs(0.1), q.y + rs(0.1), q.z + rs(0.1), rs(0.4), rs(0.4), rs(0.4), 0.5, rnd(0.1, 0.2), hi, c, m.i & 1).vrot = 4; });
    fx._later(T, () => { fx._glow(b.x, b.y + 1, b.z, 3.5, c, 0.4); fx._ring(b.x, b.y, b.z, 2, c, 0.5); fx._spray(b.x, b.y + 1, b.z, 8, 0xffffff, c, 3, 0.8, 4, 0.12, true); });
  },
  bell(fx, o) { // visible rings of sound
    const { x, y, z } = at(fx, o.pos), r = o.r || 12, c = o.color ?? GOLD;
    for (let i = 0; i < 4; i++) { const s = fx._sh(i & 1 ? 'rim' : 'band', false, i & 1 ? 0xffffff : c, x, y + 0.3 + i * 0.25, z, 1.1); s.a0 = 0.5; s.a1 = r * (1 - i * 0.1); s.o = 0.85; s.delay = i * 0.16; s.ease = 1; s.pow = 1.3; }
    fx._glow(x, y + 0.5, z, 3, c, 0.5); fx._spray(x, y + 0.5, z, 6, 0xffffff, c, 2.5, 1, 4, 0.1, true);
  },
  bossArrive(fx, o) { // about 2 s: the ground cracks and dust gathers (1.25 s), then pillar + shockwave
    const { x, y, z } = at(fx, o.pos), c = o.color ?? DNG.v, r = o.r || 6, hi = tint(c, 0.5), T = 1.25;
    fx.telegraph('circle', { x, y, z, r, dur: T, color: c });
    for (let i = 0; i < (fx.low ? 5 : 8); i++) { // cracks: flat static bolts creeping out
      const a = i * 0.83 + rnd(0.4), l = r * rnd(0.7, 1.2); _a.set(x, y + 0.13, z); _b.set(x + Math.cos(a) * l, y + 0.13, z + Math.sin(a) * l);
      const s = fx._bolt(_a, _b, i & 1 ? 0x140a0a : hi, i & 1 ? 0.16 : 0.07, 2.1, false, rnd(99)); s.flat = true; s.fn = null; s.flick = 0; s.hold = 0.8; s.fin = 0.4 + i * 0.1; if (s !== fx._ds) boltPath(s);
    }
    fx._em(T, 24, (m) => {
      const a = rnd(TAU); if (m.i & 1) fx._dust(x + Math.cos(a) * r * rnd(0.3, 1), y, z + Math.sin(a) * r * rnd(0.3, 1), 1, 0.3, 0x6a5a50);
      else fx._orb(x, y + rnd(0.2, 1), z, r * rnd(0.6, 1), a, 3 + 2 * m.t, -r * 0.7, rnd(1, 3), 0.7, rnd(0.1, 0.16), hi, c, true);
    });
    const g = fx._glow(x, y + 1, z, r * 0.9, c, T); g.a0 = r * 0.2; g.fin = T * 0.8; g.hold = 0.9; g.pulse = 0.3;
    fx._later(T, () => {
      fx._pil(x, y, z, r * 0.3, 36, c, 1); fx._dome(x, y, z, r * 0.9, c, 0.7, 0.5); fx._ring(x, y, z, r * 1.6, c, 0.7); fx._edge(x, y, z, r * 1.6, 0xffffff, 0.7); fx._wall(x, y, z, r * 1.6, 2.2, hi, 0.7);
      fx._ring(x, y, z, r * 2.3, dark(c, 0.4), 1).delay = 0.12; fx._glow(x, y + 2, z, r * 2 + 3, hi, 0.6); fx._crown('earth', x, y, z, r * 0.7, 10, 1.3);
      fx._spray(x, y + 0.5, z, 16, 0xffffff, c, 7, 1.2, 9, 0.2, true); fx._linger('none', x, y, z, r * 0.8, 0.7, 20); fx.flash(c, 0.16, 0.6);
    });
  },
  geyser(fx, o) { // warn seconds of bubbling and steam, then a tall column for dur
    const { x, y, z } = at(fx, o.pos), warn = o.warn == null ? 1 : Math.max(0, o.warn), dur = o.dur || 1.5, c = o.color ?? 0xff6a1c, hi = tint(c, 0.55), r = o.r || 1.3, h = o.h || 9;
    if (warn > 0.05) {
      fx.telegraph('circle', { x, y, z, r, dur: warn, color: c });
      fx._em(warn, 12, (m) => { const a = rnd(TAU), d = rnd(r * 0.8), px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (m.i & 1) fx._p(px, y + 0.1, pz, 0, rnd(1.5, 3) * (0.5 + m.t / warn), 0, 0.45, rnd(0.1, 0.18), hi, c, true).g = 6; else steam(fx, px, y + 0.2, pz); });
    }
    fx._later(warn, () => {
      let s = fx._sh('cyl', false, c, x, y, z, dur); s.a0 = r * 0.75; s.a1 = r * 0.6; s.b0 = h * 0.2; s.b1 = h; s.o = 0.85; s.hold = 0.8; s.flick = 0.15; s.spin = 3;
      s = fx._sh('cyl', true, 0xffffff, x, y, z, dur); s.a0 = r * 0.32; s.a1 = r * 0.25; s.b0 = h * 0.2; s.b1 = h * 0.9; s.o = 0.6; s.hold = 0.8; s.flick = 0.3;
      fx._ring(x, y, z, r * 2.2, c, 0.5); s = fx._glow(x, y + 1, z, r * 4, c, dur); s.hold = 0.7;
      fx._em(dur * 0.9, 34, (m) => {
        if (m.i % 3 === 0) return steam(fx, x + rs(r), y + rnd(1, h * 0.7), z + rs(r));
        const a = rnd(TAU), p = fx._p(x + rs(r * 0.4), y + 0.3, z + rs(r * 0.4), Math.cos(a) * rnd(0.5, 2.5), rnd(0.55, 1) * Math.sqrt(44 * h), Math.sin(a) * rnd(0.5, 2.5), rnd(0.7, 1.2), rnd(0.14, 0.3), hi, c, m.i & 1); p.g = 22; p.vrot = rs(8); p.floor = y;
      });
    });
  },
  warp(fx, o) { // teleport streak between two prism pads
    const a = at(fx, o.a), b = at(fx, o.b), c = o.color ?? 0x9ff0ff, hi = tint(c, 0.6), len = a.distanceTo(b);
    for (const q of [a, b]) { const k = fx._sh('cyl', false, c, q.x, q.y, q.z, 0.5); k.a0 = 0.7; k.a1 = 0.1; k.b0 = 2; k.b1 = 7; k.o = 0.7; fx._ring(q.x, q.y, q.z, 1.8, c, 0.45); fx._glow(q.x, q.y + 1, q.z, 3, c, 0.35); fx._spray(q.x, q.y + 1, q.z, 6, 0xffffff, c, 2.5, 1, 3, 0.11, true, 0.1); }
    if (len < 0.5) return; const d = b.clone().sub(a).multiplyScalar(1 / len);
    fx._tube(a.x, a.y + 1, a.z, d, len, 0.22, c, 0.4, false).o = 0.6; fx._tube(a.x, a.y + 1, a.z, d, len, 0.07, 0xffffff, 0.45, true);
    for (let i = fx._n(10); i-- > 0;) { const f = rnd(); fx._p(a.x + d.x * len * f, a.y + 1 + d.y * len * f + rs(0.3), a.z + d.z * len * f, d.x * 6, rs(1), d.z * 6, rnd(0.3, 0.5), 0.1, hi, c, true).stretch = 0.15; }
  },
  vent(fx, o) { // upward wind burst
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0xe8f8ff, h = o.h || 8;
    const s = fx._sh('cyl', false, c, x, y, z, 0.6); s.a0 = 1; s.a1 = 0.7; s.b0 = 1; s.b1 = h; s.o = 0.3; s.spin = 9; fx._ring(x, y, z, 2, c, 0.4);
    for (let i = fx._n(16); i-- > 0;) { const p = fx._orb(x, y + rnd(0.5), z, rnd(0.3, 1), rnd(TAU), rnd(6, 11), 0.3, h * rnd(1, 1.8), rnd(0.4, 0.7), rnd(0.07, 0.13), 0xffffff, i & 1 ? PAL.wind.lo : c, i & 1); p.stretch = 0.2; p.delay = rnd(0.15); }
    for (let i = 0; i < 2; i++) fx._arc(x, y + 0.4, z, 1.1, i ? 0xffffff : c, 0.55, 14, false, i * Math.PI).vy = h * 1.2;
  },
  bounce(fx, o) { // mushroom-cap spore puff
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0xff8ac8, hi = tint(c, 0.6);
    fx._ring(x, y, z, 1.5, c, 0.35); fx._dust(x, y, z, 7, 0.6, hi);
    for (let i = fx._n(8); i-- > 0;) { const p = fx._p(x + rs(0.5), y + 0.2, z + rs(0.5), rs(1.5), rnd(2, 5), rs(1.5), rnd(0.6, 1.1), rnd(0.07, 0.13), 0xffffff, c, i & 1); p.drag = 2.2; p.g = 1.5; }
  },
  // ---- party
  combo(fx, o) { // two-colour reward burst: twin spirals + shock ring
    const { x, y, z } = at(fx, o.pos), A = PAL[o.elemA] || PAL.none, B = PAL[o.elemB] || PAL.none, ca = o.elemA === 'wind' ? A.lo : A.c, cb = o.elemB === 'wind' ? B.lo : B.c;
    fx._glow(x, y + 0.8, z, 5, 0xffffff, 0.3); fx._ring(x, y, z, 4.5, ca, 0.5); fx._edge(x, y, z, 4.5, 0xffffff, 0.5); fx._ring(x, y + 0.04, z, 3.4, cb, 0.6).delay = 0.08; fx._dome(x, y, z, 2.2, ca, 0.4, 0.4);
    for (let i = 0; i < 4; i++) { const s = fx._arc(x, y + 0.5 + i * 0.5, z, 1.2 + i * 0.3, i & 1 ? cb : ca, 0.6, i & 1 ? -16 : 16, false, i * 1.57); s.a1 = 2.4 + i * 0.4; s.vy = 1.5; }
    for (let i = fx._n(28); i-- > 0;) { const k = i & 1, p = fx._orb(x, y + 0.2, z, 0.3, i * 0.45 + k * Math.PI, k ? -8 : 8, 5, rnd(2.5, 4.5), rnd(0.6, 0.9), rnd(0.11, 0.18), 0xffffff, k ? cb : ca, i % 3 === 0); p.delay = i * 0.008; }
    fx._pil(x, y, z, 0.5, 10, GOLD, 0.6); fx._puff(o.elemA, x, y + 0.5, z, 5, 4, 0.9); fx._puff(o.elemB, x, y + 0.5, z, 5, 4, 0.9); fx.flash(0xffffff, 0.1, 0.35);
  },
  riftOpen(fx, o) { // storm tear over the stone ring; keeps swirling until riftClose or stop() on the returned handle
    const { x, y, z } = at(fx, o.pos), r = o.r || 6, hy = 3.4, V = 0x8a4cff, Bc = 0x4a8cff, shapes = [];
    const att = (key, add, col, oy, a, b, op, spin) => { const s = fx._sh(key, add, col, x, y + oy, z, Infinity); if (s !== fx._ds) { s.a0 = s.a1 = a; s.b0 = s.b1 = b; s.o = op; s.spin = spin; s.hold = 1; s.fin = 0.6; shapes.push(s); } return s; };
    att('orb', false, 0x1a0a3a, hy, r * 0.2, r * 0.5, 0.9, 1.5); att('orb', true, V, hy, r * 0.27, r * 0.6, 0.35, -2).pulse = 0.4;                                  // the tear
    att('arc', false, V, hy, r * 0.6, 1, 0.9, 5); att('arc', false, Bc, hy + 0.5, r * 0.45, 1, 0.9, -7).m.rotation.y = 2; att('arc', true, 0xffffff, hy - 0.5, r * 0.5, 1, 0.6, 6).m.rotation.y = 4;
    att('band', false, V, 0.1, r, 1, 0.8, 0.5).pulse = 0.3; att('ring', false, Bc, 0.08, r, 1, 0.35, -0.3).pulse = 0.3; att('disc', false, 0x241048, 0.07, r, 1, 0.3, 0);
    const m = fx._em(Infinity, 16, (m) => {
      const a = rnd(TAU); fx._orb(x, y + rnd(0.2, 1), z, r * rnd(0.7, 1), a, 2.5, -r * 0.8, rnd(1.5, 3.2), 1, rnd(0.1, 0.17), m.i & 1 ? Bc : 0xffffff, V, m.i % 3 !== 0);
      if (m.i % 9 === 0) { const d = rnd(r * 0.9), sd = rnd(99); _a.set(x, y + hy, z); _b.set(x + Math.cos(a) * d, y + 0.1, z + Math.sin(a) * d); fx._bolt(_a, _b, V, 0.12, 0.22, false, sd); fx._bolt(_a, _b, 0xffffff, 0.045, 0.2, false, sd); fx._glow(_b.x, _b.y, _b.z, 1.6, Bc, 0.2); }
    }, null, x, y, z);
    if (m === fx._de) { for (const s of shapes) s.dur = 0; return m; }
    for (const s of shapes) s.own = m; m.shapes = shapes; m.rift = r;
    fx._pil(x, y, z, r * 0.25, 30, V, 0.9); fx._ring(x, y, z, r * 1.4, V, 0.7); fx._edge(x, y, z, r * 1.4, 0xffffff, 0.7); fx._dome(x, y, z, r * 0.8, Bc, 0.6); fx.flash(V, 0.14, 0.5);
    return m;
  },
  riftClose(fx, o) { // closes the open rift nearest to pos (every open rift when no pos is given)
    const p = o.pos ? at(fx, o.pos) : null; let best = null, bd = 1e9;
    const shut = (m) => { m.stop(); const s = fx._ring(m.x, m.y, m.z, m.rift, 0x8a4cff, 0.5); s.a0 = m.rift; s.a1 = 0.3; s.ease = 2; fx._glow(m.x, m.y + 3.4, m.z, m.rift * 1.5, 0xffffff, 0.35); fx._spray(m.x, m.y + 3.4, m.z, 12, 0xffffff, 0x8a4cff, 5, 0.6, 4, 0.14, true, 0.1); };
    for (const m of fx.E) if (m.rift && !m.dead) { if (!p) shut(m); else { const d = Math.hypot(m.x - p.x, m.z - p.z); if (d < bd) { bd = d; best = m; } } }
    if (best) shut(best);
  },
  wave(fx, o) { // ring flash announcing wave n: n pillars light up around the ring
    const { x, y, z } = at(fx, o.pos), r = o.r || 10, n = clamp(o.n | 0 || 1, 1, 8), c = o.color ?? DNG.hi;
    fx._ring(x, y, z, r, c, 0.8); fx._edge(x, y, z, r, 0xffffff, 0.8); fx._glow(x, y + 1, z, r * 0.8, c, 0.4);
    let s = fx._sh('band', false, c, x, y + 0.12, z, 1.3); s.a0 = s.a1 = r; s.o = 0.9; s.hold = 0.5; s.pulse = 0.4;
    s = fx._ring(x, y, z, r, DNG.c, 0.7); s.a0 = r * 1.3; s.a1 = r * 0.9; s.delay = 0.25;
    for (let i = 0; i < n; i++) { const a = i / n * TAU, k = fx._sh('cyl', false, c, x + Math.cos(a) * r, y, z + Math.sin(a) * r, 1.2); k.a0 = 0.35; k.a1 = 0.15; k.b0 = 1; k.b1 = 5; k.o = 0.8; k.delay = 0.1 + i * 0.07; }
  },
  vaultOpen(fx, o) { // golden light spilling out of the opened door (toward o.dir when given)
    const { x, y, z } = at(fx, o.pos), d = fx._dir(o.dir), dx = d ? d.x : 0, dz = d ? d.z : 0;
    let s = fx._sh('cyl', false, GOLD, x, y, z, 2.2); s.a0 = 0.8; s.a1 = 1.4; s.b0 = 1; s.b1 = 5; s.o = 0.55; s.hold = 0.5; s.spin = 1;
    s = fx._sh('disc', false, GOLD, x + dx * 1.5, y + 0.09, z + dz * 1.5, 2.2); s.a0 = 0.5; s.a1 = 3.5; s.o = 0.45; s.hold = 0.5;
    fx._ring(x, y, z, 3, GOLD, 0.7); fx._edge(x, y, z, 3, 0xffffff, 0.7); s = fx._glow(x, y + 1.2, z, 6, GOLD, 2); s.hold = 0.4; s.fin = 0.3;
    fx._em(1.8, 22, (m) => { const a = rnd(TAU); fx._p(x + rs(0.6), y + rnd(0.2, 1.8), z + rs(0.6), dx * rnd(2, 5) + Math.cos(a) * 1.2, rnd(0.2, 1.6), dz * rnd(2, 5) + Math.sin(a) * 1.2, rnd(0.6, 1), rnd(0.08, 0.15), 0xffffff, GOLD, m.i & 1).drag = 1.2; });
  },
  revive(fx, o) { // uplifting column of light
    const { x, y, z } = at(fx, o.pos), c = o.color ?? 0xfff2b0;
    fx._pil(x, y, z, 1, 20, c, 1.5); const s = fx._ring(x, y, z, 2.6, c, 0.6); s.a0 = 3; s.a1 = 0.4; s.ease = 2; fx._ring(x, y, z, 3, 0xffffff, 0.8, true).delay = 0.5; fx._glow(x, y + 1, z, 5, c, 1).fin = 0.3;
    fx._em(1.3, 22, (m) => fx._orb(x, y + 0.1, z, 0.9, m.t * 6 + (m.i & 1) * Math.PI, 4, -0.3, rnd(3, 5), rnd(0.7, 1), rnd(0.09, 0.15), 0xffffff, m.i % 3 ? c : HEAL.c, m.i & 1));
    for (let i = 0; i < 3; i++) { const k = fx._sh('band', false, i & 1 ? 0xffffff : c, x, y + 0.1, z, 0.9); k.a0 = 1.1; k.a1 = 0.5; k.vy = 3.2; k.o = 0.85; k.delay = 0.2 + i * 0.25; }
  },
};
