// Adventure of Dimensions — the wing aura: soft glowing wings (gear slot "wings", tiers 1..4) drawn as layers of
// translucent feather shapes with a gentle root-to-tip gradient and a shimmer band that travels along every feather.
// Not solid and not blocky: each feather is a curved quad whose leaf outline, soft halo and quill are drawn by the
// fragment shader. The inner part of each wing is faint, so the hero is never hidden behind it.
//   tier 1  Glimmer    a compact pair: primaries and secondaries
//   tier 2  Zephyr     wider, a layer of short covert feathers on top
//   tier 3  Aurora     wider again, a faint membrane of light behind the feathers, drifting motes
//   tier 4  Celestial  the biggest pair, long trailing ribbons, a second membrane, more motes
// Draw calls: one mesh per wing (2) plus one point cloud from tier 3. Geometry and materials are cached and shared by
// every hero wearing the same pair; one time uniform drives all of them. Flapping is pivot rotation (wingAnim):
// a slow breathing flap at rest, folded back while walking, spread and beating in the air, a strong downstroke on a
// double jump (state.beat), big beats while flying.
import * as THREE from 'three';

const TAU = Math.PI * 2;
// palettes by look key: root colour, tip colour, quill / highlight
export const WING_PAL = {
  luna: [0xfff0c4, 0x86ccff, 0xffffff],
  glimmer: [0xb8f0ff, 0xc89cff, 0xffffff],
  zephyr: [0x9affdc, 0x5f9cff, 0xeafff8],
  aurora: [0xc48cff, 0x48f0d4, 0xf4e8ff],
  celestial: [0xffe08a, 0xff86cc, 0xfffbe8],
};
const SPEC = { // span (world units at scale 1), feather layout counts, layers, motes
  1: { span: 0.82, prim: 5, sec: 4, cov: 3, rib: 0, mem: 0, motes: 0, op: 1 },
  2: { span: 1.02, prim: 7, sec: 5, cov: 4, rib: 0, mem: 0, motes: 0, op: 1 },
  3: { span: 1.22, prim: 8, sec: 6, cov: 5, rib: 0, mem: 1, motes: 14, op: 1 },
  4: { span: 1.42, prim: 9, sec: 7, cov: 6, rib: 3, mem: 2, motes: 24, op: 1 },
};
const U = { uT: { value: 0 }, uH: { value: 400 } }; // shared: time, half the drawing-buffer height (point size)
export function wingTick(now, halfH) { U.uT.value = now; if (halfH) U.uH.value = halfH; }

// "screen" glow blending (as js/levelaura.js): src + dst * (1 - src). Only adds light, never darkens what is behind
// (bright sky, snow); shaders write premultiplied colour clamped to 0..1
const BLEND = { blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcColorFactor,
  blendEquationAlpha: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const VS = `attribute vec4 aF; uniform float uT; varying vec2 vUv; varying vec3 vF; varying float vFog;
void main(){
  vUv = uv; vF = aF.xyz;
  vec3 p = position;
  float v = clamp(uv.y, 0., 1.);
  p.z += sin(uT * 2.3 + aF.y * 6.2832 + v * 2.6) * 0.022 * v * aF.w;            // feathers flutter, most at the tips
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vFog = -mv.z; gl_Position = projectionMatrix * mv;
}`;
const FS = `uniform vec3 c1, c2, c3, cE; uniform float uT, uOp, fogNear, fogFar; varying vec2 vUv; varying vec3 vF; varying float vFog;
void main(){
  float v = clamp(vUv.y, 0., 1.), a, quill = 0.;
  if (vF.x > 0.5) { // membrane: a soft oval of light behind the feathers
    float r = length(vUv - vec2(0., .5) ) * 1.9; a = 1. - smoothstep(.15, 1., r); a = a * a * .11;
  } else {
    float w = smoothstep(-.05, .3, v) * sqrt(max(0., 1. - pow(v, 5.))) * (1. - .2 * v) + .04;  // feather outline, round at the tip
    float d = abs(vUv.x) / w;
    float shape = 1. - smoothstep(.5, 1., d), halo = (1. - smoothstep(.85, 1.9, d)) * .32;
    float ends = smoothstep(-.1, .08, vUv.y) * (1. - smoothstep(.97, 1.1, vUv.y));
    float barbs = .78 + .22 * sin(v * 44. - abs(vUv.x) * 10. + vF.y * 20.);
    quill = (1. - smoothstep(.0, .14, abs(vUv.x))) * (1. - v) * .55 * ends;
    a = (shape * (.42 + .3 * barbs) + halo) * ends;
  }
  vec3 col = mix(c1, c2, smoothstep(.05, 1., v));
  float sh = pow(.5 + .5 * sin(uT * 1.6 - v * 4.2 - vF.y * 6.2832), 7.);         // shimmer travelling to the tips
  col = mix(col, cE, sh * .5) + sh * .22 + c3 * quill;
  a *= vF.z * uOp * (1. - smoothstep(fogNear, fogFar, vFog));                     // vF.z: faint near the hero's back
  gl_FragColor = vec4(clamp(col * a, 0., 1.), 1.);
}`;
const PVS = `attribute vec3 aS; uniform float uT, uH, uSz; varying float vA; varying float vC;
void main(){
  float ph = fract(uT * aS.y + aS.x);
  vec3 p = position + vec3(sin(uT * 1.3 + aS.x * 9.) * .05, -ph * .55, -ph * .18);
  vec4 mv = modelViewMatrix * vec4(p, 1.);
  vA = sin(ph * 3.1416); vC = aS.z;
  gl_Position = projectionMatrix * mv; gl_PointSize = uSz * uH * projectionMatrix[1][1] / max(.5, -mv.z) * (.6 + .4 * vA);
}`;
const PFS = `uniform vec3 c1, c2; varying float vA; varying float vC;
void main(){ vec2 q = gl_PointCoord - .5; float r = length(q) * 2.; float a = (1. - smoothstep(.0, 1., r)); a = a * a * vA;
  vec3 col = mix(mix(c1, c2, vC), vec3(1.), (1. - smoothstep(0., .35, r)) * .7); gl_FragColor = vec4(clamp(col * a, 0., 1.), 1.); }`;

// ---- geometry: curved feather quads (3 segments), mirrored for the left wing (s = -1)
const geoCache = new Map();
function featherGeo(tier, s) {
  const key = tier + ':' + s; let g = geoCache.get(key); if (g) return g;
  const sp = SPEC[tier], L = sp.span, pos = [], uv = [], aF = [], idx = [];
  let seed = 7 + tier * 13;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  // feather: root (x, y), angle (radians from +x, y up), length, half-width, z, curl (radians over its length), flutter
  const feather = (x, y, ang, len, wid, z, curl, flut = 1) => {
    const base = pos.length / 3, ph = rnd(), q = 1.4; // quad half-width = q x the feather's widest half-width (room for the halo)
    let px = x, py = y, a = ang;
    const v0 = -0.08, v1 = 1.08, N = 3;
    // step from v0 to v1 along a gently curving spine
    let cx = x + Math.cos(ang) * len * v0, cy = y + Math.sin(ang) * len * v0; px = cx; py = cy;
    for (let i = 0; i <= N; i++) {
      const t = v0 + (v1 - v0) * i / N;
      if (i > 0) { a = ang + curl * Math.min(1, Math.max(0, t)); const dl = len * (v1 - v0) / N; px += Math.cos(a) * dl; py += Math.sin(a) * dl; }
      const nx = -Math.sin(a), ny = Math.cos(a), r = Math.hypot(px, py) / L, fade = Math.min(1, 0.06 + Math.max(0, (r - 0.16) / 0.5) * 0.94);
      for (const side of [-1, 1]) {
        pos.push(s * (px + nx * wid * q * side), py + ny * wid * q * side, z);
        uv.push(side * q, t); aF.push(0, ph, fade, flut);
      }
    }
    for (let i = 0; i < N; i++) { const b = base + i * 2; idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
  };
  const membrane = (cx, cy, w, h, z, k) => {
    const base = pos.length / 3;
    for (const [u, v] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { pos.push(s * (cx + u * w), cy + (v - 0.5) * h, z); uv.push(u * 0.5, v); aF.push(1, 0, k, 0.3); }
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
  };
  // the arm: shoulder (0,0) -> elbow -> wrist, rising up and out
  const E = [0.3 * L, 0.2 * L], W = [0.58 * L, 0.44 * L];
  if (sp.mem) { membrane(0.5 * L, 0.02 * L, 0.62 * L, 1.15 * L, -0.03, 0.9); if (sp.mem > 1) membrane(0.75 * L, 0.18 * L, 0.5 * L, 0.8 * L, -0.035, 0.7); }
  // primaries fan from the wrist: out and a little up, round to out and down; the middle ones are longest
  for (let i = 0; i < sp.prim; i++) {
    const k = sp.prim > 1 ? i / (sp.prim - 1) : 0, ang = 0.5 - k * 1.45, len = L * (0.62 + 0.2 * Math.sin(Math.PI * (0.25 + k * 0.7))) ;
    feather(W[0] - k * 0.1 * L, W[1] - k * 0.12 * L, ang, len, 0.1 * L, -0.012 + k * 0.004, -0.25, 1);
  }
  // secondaries hang down from the arm
  for (let i = 0; i < sp.sec; i++) {
    const k = sp.sec > 1 ? i / (sp.sec - 1) : 0, rx = E[0] * 0.2 + (W[0] - 0.12 * L - E[0] * 0.2) * k, ry = E[1] * 0.5 + (W[1] - 0.2 * L - E[1] * 0.5) * k;
    feather(rx, ry, -1.75 + k * 0.55, L * (0.48 + 0.12 * k), 0.11 * L, 0, -0.18, 0.8);
  }
  // coverts: short feathers layered over the arm
  for (let i = 0; i < sp.cov; i++) {
    const k = sp.cov > 1 ? i / (sp.cov - 1) : 0;
    feather(0.06 * L + k * (W[0] - 0.08 * L), 0.1 * L + k * (W[1] - 0.1 * L), -1.25 + k * 0.6, L * (0.26 + 0.08 * k), 0.085 * L, 0.014, -0.15, 0.5);
  }
  // ribbons: long thin trailing feathers (tier 4)
  for (let i = 0; i < sp.rib; i++) feather(W[0] - 0.05 * L * i, W[1] - 0.06 * L * i, -0.55 - i * 0.32, L * (1.05 - i * 0.12), 0.035 * L, -0.02, -0.45, 1.6);
  g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aF', new THREE.Float32BufferAttribute(aF, 4)); g.setIndex(idx); g.computeBoundingSphere();
  geoCache.set(key, g); return g;
}
function moteGeo(tier) {
  const key = 'm' + tier; let g = geoCache.get(key); if (g) return g;
  const n = SPEC[tier].motes, L = SPEC[tier].span, pos = [], aS = [];
  let seed = 99 + tier;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, x = s * (0.15 + rnd() * 0.85) * L, y = (rnd() * 1.1 - 0.35) * L;
    pos.push(x, y, -0.1 - rnd() * 0.25); aS.push(rnd(), 0.18 + rnd() * 0.3, rnd());
  }
  g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(aS, 3));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), L * 1.6);
  geoCache.set(key, g); return g;
}
const matCache = new Map();
const col = (h) => new THREE.Color(h);
function wingMat(look, elemCol, tier) {
  const key = look + ':' + elemCol + ':' + tier; let m = matCache.get(key); if (m) return m;
  const p = WING_PAL[look] || WING_PAL.glimmer;
  m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, ...BLEND,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT: U.uT, c1: { value: col(p[0]) }, c2: { value: col(p[1]) }, c3: { value: col(p[2]) }, cE: { value: col(elemCol) }, uOp: { value: SPEC[tier].op } },
    vertexShader: VS, fragmentShader: FS });
  matCache.set(key, m); return m;
}
function moteMat(look, tier) {
  const key = 'm' + look + ':' + tier; let m = matCache.get(key); if (m) return m;
  const p = WING_PAL[look] || WING_PAL.glimmer;
  m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, ...BLEND, uniforms: { uT: U.uT, uH: U.uH, uSz: { value: tier >= 4 ? 0.05 : 0.042 }, c1: { value: col(p[0]) }, c2: { value: col(p[1]) } },
    vertexShader: PVS, fragmentShader: PFS });
  matCache.set(key, m); return m;
}

// build a pair: returns { L, R, motes, tier } (pivots, ready to add to the torso at the shoulder blades)
// elemCol: the hero's element colour (the shimmer takes it on), 0xffffff when there is none
export function wingPair(look, tier, elemCol = 0xffffff) {
  tier = Math.max(1, Math.min(4, tier | 0));
  const m = wingMat(look, elemCol, tier), mk = (s) => {
    const mesh = new THREE.Mesh(featherGeo(tier, s), m); mesh.renderOrder = 3; mesh.frustumCulled = false; mesh.userData.noShadow = true; mesh.castShadow = false;
    const pv = new THREE.Group(); pv.add(mesh); pv.userData.s = s; return pv;
  };
  const L = mk(-1), R = mk(1);
  let motes = null;
  if (SPEC[tier].motes) { motes = new THREE.Points(moteGeo(tier), moteMat(look, tier)); motes.renderOrder = 3; motes.frustumCulled = false; motes.userData.noShadow = true; }
  return { L, R, motes, tier, ry: 0.38, rz: 0, rx: 0, last: 0 };
}

// fade one pair (k 0..1) without touching other heroes who wear the same cached material: the first call gives this
// pair its own copy of the material (same shared time uniform); sc folds the pair smaller. main.js fades and shrinks
// my own hero's wings when the camera is close behind them, so even the biggest pair never fills the view.
export function wingFade(w, k, sc = 1) {
  if (!w.fade) {
    const m0 = w.R.children[0].material, m = m0.clone();
    w.fade = { value: m0.uniforms.uOp.value }; w.op0 = w.fade.value;
    m.uniforms = { ...m0.uniforms, uOp: w.fade };
    w.L.children[0].material = m; w.R.children[0].material = m;
  }
  w.fade.value = w.op0 * k;
  w.L.scale.setScalar(sc); w.R.scale.setScalar(sc); if (w.motes) w.motes.scale.setScalar(sc);
}

// flap. st = { air: 0/1, fly: 0/1, glide: 0/1, beat: 0..1 (1 = a double jump just now), wet: 0/1 (under water) },
// or null (standing in a menu). With a state the wings only show in the air.
export function wingAnim(w, now, moving, st, mounted) {
  const dt = Math.min(0.1, Math.max(0, now - (w.last || now))); w.last = now;
  const air = st && st.air, fly = st && st.fly, glide = st && st.glide, beat = st ? st.beat || 0 : 0;
  let ry, rz, rx = 0;
  if (fly) { ry = 0.2; rz = Math.sin(now * 6.5) * 0.5 - 0.05; rx = -0.15; }
  else if (glide) { ry = 0.08; rz = -0.08 + Math.sin(now * 3) * 0.05; rx = -0.1; }
  else if (air) { ry = 0.3; rz = Math.sin(now * 5.2) * 0.26; }
  else if (moving || mounted) { ry = 0.95; rz = -0.12 + Math.sin(now * 2) * 0.03; }
  else { ry = 0.38 + Math.sin(now * 1.5) * 0.06; rz = Math.sin(now * 1.5) * 0.08; } // slow breathing flap
  const k = Math.min(1, dt * (fly || beat > 0 ? 12 : 6));
  w.ry += (ry - w.ry) * k; w.rz += (rz - w.rz) * k; w.rx += (rx - w.rx) * k;
  const b = beat > 0 ? Math.sin((1 - beat) * TAU) * 0.85 * beat : 0;
  const RZ = w.rz - b, RY = w.ry - beat * 0.3;
  w.R.rotation.set(w.rx, RY, RZ); w.L.rotation.set(w.rx, -RY, -RZ);
  // in the world the wings only open in the air: folded away on the ground, riding and under water.
  // No state (Bag, hero select, a wing-wearing townsperson) = always shown, so you can see what you wear.
  const open = !st || (!st.wet && !mounted && (air || fly || glide || beat > 0)) ? 1 : 0;
  w.out = w.out === undefined ? open : w.out + (open - w.out) * Math.min(1, dt * 9);
  const sh = w.out > 0.02, sc = Math.max(0.001, w.out);
  for (const pv of [w.L, w.R]) { pv.visible = sh; pv.children[0].scale.setScalar(sc); }
  if (w.motes) w.motes.visible = sh && !mounted;
}
