// Blocky character, creature, mount and crop models built from boxes (v2).
// Everything is assembled from cached box geometries, then each rigid group is baked into
// one merged vertex-coloured mesh, so a 60-box model costs only a handful of draw calls.
// Heroes use softened pieces (chamfered / tapered / rounded boxes and extruded profiles) that
// bake the same way, so they cost triangles rather than draw calls (8-11 per hero at tier 0).
import * as THREE from 'three';
import { wingPair, wingAnim, wingTick } from './wings.js';

const PI = Math.PI, S = Math.sin, C = Math.cos;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, k) => a + (b - a) * k;

export const ELEM_COLORS = { earth: 0x8fd14f, fire: 0xff6a2c, water: 0x3cb8ff, wind: 0xd8f4ff, none: 0xdddddd };
const EGEM = { earth: 0x8fd14f, fire: 0xff6a2c, water: 0x3cb8ff, wind: 0xb48cff };
const elemOf = (e) => (e && e !== 'none' && EGEM[e] ? e : null);

// ---------------------------------------------------------------------------------------
// shared material / geometry caches
// ---------------------------------------------------------------------------------------
const matCache = new Map();
function mat(color, emissive = 0, eColor) {
  const ec = emissive ? (eColor ?? color) : 0;
  const k = color + '_' + emissive + '_' + ec;
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshLambertMaterial({ color, emissive: ec, emissiveIntensity: emissive }); matCache.set(k, m); }
  return m;
}
const glowCache = new Map();
function glowMat(color, opacity) {
  const k = color + '_' + opacity;
  let m = glowCache.get(k);
  if (!m) { m = new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }); glowCache.set(k, m); }
  return m;
}
const geoCache = new Map();
function geo(w, h, d) {
  const k = Math.round(w * 1000) + '_' + Math.round(h * 1000) + '_' + Math.round(d * 1000);
  let g = geoCache.get(k);
  if (!g) { g = new THREE.BoxGeometry(w, h, d); geoCache.set(k, g); }
  return g;
}
// box(w, h, d, color, x, y, z, emissive, emissiveColor)
function box(w, h, d, color, x = 0, y = 0, z = 0, emissive = 0, eColor) {
  const m = new THREE.Mesh(geo(w, h, d), mat(color, emissive, eColor));
  m.position.set(x, y, z);
  m.userData.b = emissive ? 2 : 1; // bake class: 1 lit, 2 emissive (merged per material)
  return m;
}
// translucent glow shell (never baked)
function glow(w, h, d, color, x = 0, y = 0, z = 0, opacity = 0.22) {
  const m = new THREE.Mesh(geo(w, h, d), glowMat(color, opacity));
  m.position.set(x, y, z); m.renderOrder = 2; m.userData.noShadow = true;
  return m;
}
// ---- softened shapes (heroes): chamfered / tapered boxes and extruded convex profiles.
// Flat shaded and cached like the boxes, and baked by the same merger, so a bevel costs triangles, not draw calls.
function polyGeo(key, faces) {
  let cx = 0, cy = 0, cz = 0, n = 0;
  for (const f of faces) for (const q of f) { cx += q[0]; cy += q[1]; cz += q[2]; n++; }
  cx /= n; cy /= n; cz /= n;
  const pos = [], nor = [], idx = [];
  for (let f of faces) {
    f = f.filter((q, i) => { const r = f[(i + f.length - 1) % f.length]; return Math.abs(q[0] - r[0]) + Math.abs(q[1] - r[1]) + Math.abs(q[2] - r[2]) > 1e-6; });
    if (f.length < 3) continue;
    let nx = 0, ny = 0, nz = 0, fx = 0, fy = 0, fz = 0;
    for (let i = 0; i < f.length; i++) {
      const a = f[i], b = f[(i + 1) % f.length];
      nx += (a[1] - b[1]) * (a[2] + b[2]); ny += (a[2] - b[2]) * (a[0] + b[0]); nz += (a[0] - b[0]) * (a[1] + b[1]);
      fx += a[0]; fy += a[1]; fz += a[2];
    }
    const l = Math.hypot(nx, ny, nz); if (l < 1e-7) continue;
    nx /= l; ny /= l; nz /= l;
    if (nx * (fx / f.length - cx) + ny * (fy / f.length - cy) + nz * (fz / f.length - cz) < 0) { f = f.slice().reverse(); nx = -nx; ny = -ny; nz = -nz; }
    const base = pos.length / 3;
    for (const q of f) { pos.push(q[0], q[1], q[2]); nor.push(nx, ny, nz); }
    for (let i = 1; i < f.length - 1; i++) idx.push(base, base + i, base + i + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx); g.userData.k = key;
  geoCache.set(key, g);
  return g;
}
// chamfered box: w x d at the bottom, (w * tw) x (d * td) at the top, edges bevelled by e
function cgeo(w, h, d, e = 0, tw = 1, td = 1) {
  const key = 'c' + f3(w) + ',' + f3(h) + ',' + f3(d) + ',' + f3(e) + ',' + f3(tw) + ',' + f3(td);
  const hit = geoCache.get(key); if (hit) return hit;
  const a = w / 2, b = h / 2, c = d / 2;
  e = Math.max(0, Math.min(e, a * Math.min(1, tw) * 0.96, b * 0.96, c * Math.min(1, td) * 0.96));
  if (e < 0.014) e = 0; // too small to read on screen: keep it a plain (tapered) box
  const P = (sx, sy, sz, k) => {
    const x = sx * (k === 0 ? a : a - e), y = sy * (k === 1 ? b : b - e), z = sz * (k === 2 ? c : c - e), t = (y + b) / h;
    return [x * (1 + (tw - 1) * t), y, z * (1 + (td - 1) * t)];
  };
  const F = [], Q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  for (const s of [-1, 1]) {
    F.push(Q.map(([u, v]) => P(s, u, v, 0)), Q.map(([u, v]) => P(u, s, v, 1)), Q.map(([u, v]) => P(u, v, s, 2)));
    if (e > 0) for (const t of [-1, 1]) {
      F.push([P(s, t, -1, 0), P(s, t, 1, 0), P(s, t, 1, 1), P(s, t, -1, 1)]);
      F.push([P(s, -1, t, 0), P(s, 1, t, 0), P(s, 1, t, 2), P(s, -1, t, 2)]);
      F.push([P(-1, s, t, 1), P(1, s, t, 1), P(1, s, t, 2), P(-1, s, t, 2)]);
    }
  }
  if (e > 0) for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const sz of [-1, 1]) F.push([P(sx, sy, sz, 0), P(sx, sy, sz, 1), P(sx, sy, sz, 2)]);
  return polyGeo(key, F);
}
// rounded box: like cgeo but every edge is rounded with two facets and the corners are spherical patches (heads, domes)
function rgeo(w, h, d, r, tw = 1, td = 1) {
  const key = 'r' + f3(w) + ',' + f3(h) + ',' + f3(d) + ',' + f3(r) + ',' + f3(tw) + ',' + f3(td);
  const hit = geoCache.get(key); if (hit) return hit;
  const A = [w / 2, h / 2, d / 2], bg = new THREE.BoxGeometry(w, h, d, 3, 3, 3), P = bg.attributes.position, v = [0, 0, 0], q = [0, 0, 0];
  r = Math.min(r, A[0] * 0.96, A[1] * 0.96, A[2] * 0.96);
  for (let i = 0; i < P.count; i++) {
    v[0] = P.getX(i); v[1] = P.getY(i); v[2] = P.getZ(i);
    let l = 0;
    for (let k = 0; k < 3; k++) {
      const a = A[k], c = a - r;
      if (Math.abs(v[k]) < a - 1e-6) v[k] = Math.sign(v[k]) * c;
      q[k] = clamp(v[k], -c, c); l += (v[k] - q[k]) ** 2;
    }
    l = Math.sqrt(l);
    if (l > 1e-9) for (let k = 0; k < 3; k++) v[k] = q[k] + (v[k] - q[k]) / l * r;
    const t = (v[1] + A[1]) / h;
    P.setXYZ(i, v[0] * (1 + (tw - 1) * t), v[1], v[2] * (1 + (td - 1) * t));
  }
  const g = bg.toNonIndexed(); bg.dispose();
  g.deleteAttribute('uv'); g.computeVertexNormals();
  const n = g.attributes.position.count, idx = new Uint16Array(n);
  for (let i = 0; i < n; i++) idx[i] = i;
  g.setIndex(new THREE.BufferAttribute(idx, 1)); g.userData.k = key;
  geoCache.set(key, g);
  return g;
}
// convex XY profile extruded along Z (depth d, centred)
function pgeo(pts, d) {
  const key = 'p' + pts.map((q) => f3(q[0]) + ':' + f3(q[1])).join(';') + ',' + f3(d);
  const hit = geoCache.get(key); if (hit) return hit;
  const F = [pts.map(([x, y]) => [x, y, d / 2]), pts.map(([x, y]) => [x, y, -d / 2])];
  for (let i = 0; i < pts.length; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[(i + 1) % pts.length]; F.push([[x0, y0, d / 2], [x1, y1, d / 2], [x1, y1, -d / 2], [x0, y0, -d / 2]]); }
  return polyGeo(key, F);
}
function mesh(gm, color, x, y, z, emissive = 0, eColor) {
  const m = new THREE.Mesh(gm, mat(color, emissive, eColor));
  m.position.set(x, y, z); m.userData.b = emissive ? 2 : 1;
  return m;
}
// rounded box: rb(w, h, d, colour, x, y, z, bevel, topWidthScale, topDepthScale, emissive, emissiveColour)
const rb = (w, h, d, c, x = 0, y = 0, z = 0, e = 0.03, tw = 1, td = 1, em = 0, ec) => mesh(cgeo(w, h, d, e, tw, td), c, x, y, z, em, ec);
const rr = (w, h, d, c, x = 0, y = 0, z = 0, r = 0.1, tw = 1, td = 1, em = 0, ec) => mesh(rgeo(w, h, d, r, tw, td), c, x, y, z, em, ec);
// pointed plate hanging down from its root (feathers, strands, scarf tails); origin at the root
const leaf = (len, wid, th, c, x = 0, y = 0, z = 0, em = 0, k = 0.7) => { const w = wid / 2; return mesh(pgeo([[-w, 0], [w, 0], [w * 0.9, -len * k], [0, -len], [-w * 0.9, -len * k]], th), c, x, y, z, em); };
const poly = (pts, th, c, x = 0, y = 0, z = 0, em = 0) => mesh(pgeo(pts, th), c, x, y, z, em);
function pivot(x, y, z, ...kids) { const g = new THREE.Group(); g.position.set(x, y, z); for (const k of kids) g.add(k); return g; }
const rot = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const B = box;

const _c = new THREE.Color(), _white = new THREE.Color(0xffffff);
// f < 1 darkens, f > 1 lightens towards white by (f - 1)
function shade(hex, f) { _c.setHex(hex); if (f <= 1) _c.multiplyScalar(f); else { _c.multiplyScalar(1 + (f - 1) * 1.6); _c.r = Math.min(1, _c.r); _c.g = Math.min(1, _c.g); _c.b = Math.min(1, _c.b); _c.lerp(_white, (f - 1) * 0.35); } return _c.getHex(); }

// ---------------------------------------------------------------------------------------
// baking: merge the static boxes of every group into one mesh (shared via a signature cache)
// ---------------------------------------------------------------------------------------
// One shared vertex-coloured material draws lit and glowing boxes together: the per-vertex
// attribute `emc` (emissive colour * strength) is added to the emissive term in the shader.
function vcPatch(m) {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 emc;\nvarying vec3 vEmc;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmc = emc;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vEmc;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmc;');
  };
  m.customProgramCacheKey = () => 'aod-vc';
  m.userData.vc = 1;
  return m;
}
const VC = vcPatch(new THREE.MeshLambertMaterial({ vertexColors: true }));
const bakeCache = new Map();
const _m3 = new THREE.Matrix3(), _v = new THREE.Vector3();
const f3 = (n) => Math.round(n * 1000);
function mergeBoxes(list) {
  let key = '', nv = 0, ni = 0;
  for (const m of list) {
    const gm = m.geometry, q = gm.parameters, p = m.position, r = m.rotation, s = m.scale, mt = m.material;
    key += '|' + (gm.userData.k || f3(q.width) + ',' + f3(q.height) + ',' + f3(q.depth)) + '@' + f3(p.x) + ',' + f3(p.y) + ',' + f3(p.z);
    if (r.x || r.y || r.z) key += 'r' + f3(r.x) + ',' + f3(r.y) + ',' + f3(r.z);
    if (s.x !== 1 || s.y !== 1 || s.z !== 1) key += 's' + f3(s.x) + ',' + f3(s.y) + ',' + f3(s.z);
    key += 'c' + mt.color.getHex();
    if (mt.emissiveIntensity && mt.emissive.getHex()) key += 'e' + mt.emissive.getHex() + ',' + f3(mt.emissiveIntensity);
    nv += gm.attributes.position.count; ni += gm.index.count;
  }
  let g = bakeCache.get(key);
  if (!g) {
    const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), emc = new Float32Array(nv * 3);
    const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
    let vo = 0, io = 0;
    for (const m of list) {
      const gm = m.geometry, sp = gm.attributes.position, sn = gm.attributes.normal, si = gm.index.array, c = m.material.color, e = m.material.emissive, ei = m.material.emissiveIntensity;
      m.updateMatrix(); _m3.getNormalMatrix(m.matrix);
      for (let j = 0; j < sp.count; j++) {
        const o = (vo + j) * 3;
        _v.fromBufferAttribute(sp, j).applyMatrix4(m.matrix); pos[o] = _v.x; pos[o + 1] = _v.y; pos[o + 2] = _v.z;
        _v.fromBufferAttribute(sn, j).applyMatrix3(_m3).normalize(); nor[o] = _v.x; nor[o + 1] = _v.y; nor[o + 2] = _v.z;
        col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
        emc[o] = e.r * ei; emc[o + 1] = e.g * ei; emc[o + 2] = e.b * ei;
      }
      for (let j = 0; j < si.length; j++) idx[io + j] = si[j] + vo;
      vo += sp.count; io += si.length;
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setAttribute('emc', new THREE.BufferAttribute(emc, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    bakeCache.set(key, g);
  }
  return new THREE.Mesh(g, VC);
}
// static sub-group: a rotated / offset cluster of boxes that never animates; bake() folds it into its parent
function sg(x, y, z, rx, ry, rz, ...kids) { const g = pivot(x, y, z, ...kids); g.rotation.set(rx, ry, rz); g.userData.st = 1; return g; }
function flatten(o) {
  for (let i = o.children.length - 1; i >= 0; i--) {
    const c = o.children[i];
    if (!c.userData.st) continue;
    flatten(c); c.updateMatrix();
    for (const m of c.children.slice()) { m.updateMatrix(); m.matrix.premultiply(c.matrix); m.matrix.decompose(m.position, m.quaternion, m.scale); o.add(m); }
    o.remove(c);
  }
}
function bake(root) {
  const todo = [root];
  let boxes = 0;
  while (todo.length) {
    const o = todo.pop();
    flatten(o);
    let lit = null;
    for (const c of o.children) {
      if (c.isMesh) { boxes++; if (c.userData.b) (lit || (lit = [])).push(c); }
      else if (c.children.length) todo.push(c);
    }
    if (lit && lit.length > 1) { const m = mergeBoxes(lit); for (const c of lit) o.remove(c); o.add(m); }
  }
  root.userData.boxes = boxes;
  return root;
}

// ---------------------------------------------------------------------------------------
// humanoid rig.  Models face +Z, feet at y = 0.
//   g (root, owned by the game) > rig (pose offsets) > legL, legR, torso > armL, armR, head
// ---------------------------------------------------------------------------------------
export function humanoid(o = {}) {
  const g = new THREE.Group(), rig = new THREE.Group(); g.add(rig);
  const skin = o.skin ?? 0xf0c8a0, shirt = o.shirt ?? 0x4477cc, pants = o.pants ?? 0x444a66;
  const hair = o.hair === undefined ? 0x5a3a1c : o.hair;
  const W = o.wide ? 1.35 : 1, sleeve = o.sleeve ?? shirt, glove = o.glove ?? skin, sl = o.sleeveLen ?? 0.64;
  const leg = (s) => {
    const l = pivot(s * 0.13 * W, 0.7, 0, B(0.24 * W, 0.7, 0.26, pants, 0, -0.35, 0));
    if (o.boot != null) l.add(B(0.26 * W, 0.22, 0.32, o.boot, 0, -0.59, 0.02));
    return l;
  };
  const arm = (s) => {
    const a = pivot(s * 0.37 * W, 0.6, 0, B(0.2, sl, 0.22, sleeve, 0, 0.04 - sl / 2, 0), B(0.2, 0.14, 0.22, glove, 0, -0.62, 0));
    if (sl < 0.6) a.add(B(0.18, 0.6 - sl, 0.2, skin, 0, 0.04 - sl - (0.6 - sl) / 2, 0));
    return a;
  };
  const legL = leg(-1), legR = leg(1), armL = arm(-1), armR = arm(1);
  const head = pivot(0, 0.66, 0, B(0.44, 0.44, 0.44, skin, 0, 0.22, 0));
  const torso = pivot(0, 0.7, 0, B(0.52 * W, 0.66, 0.3, shirt, 0, 0.33, 0), armL, armR, head);
  if (hair != null) {
    const hs = o.hs || 'short';
    if (hs !== 'none' && hs !== 'balding') head.add(B(0.48, 0.14, 0.48, hair, 0, 0.42, 0));
    if (hs === 'short' || hs === 'bun' || hs === 'pony' || hs === 'spiky') head.add(B(0.48, 0.3, 0.12, hair, 0, 0.28, -0.2));
    if (hs === 'short' || hs === 'spiky') head.add(B(0.3, 0.06, 0.03, hair, -0.06, 0.335, 0.232));
    if (hs === 'long') head.add(B(0.48, 0.62, 0.1, hair, 0, 0.1, -0.22), B(0.05, 0.4, 0.16, hair, -0.235, 0.2, -0.08), B(0.05, 0.4, 0.16, hair, 0.235, 0.2, -0.08), B(0.34, 0.06, 0.03, hair, 0.04, 0.335, 0.232));
    if (hs === 'bob') head.add(B(0.48, 0.42, 0.12, hair, 0, 0.21, -0.2), B(0.05, 0.32, 0.3, hair, -0.235, 0.24, -0.04), B(0.05, 0.32, 0.3, hair, 0.235, 0.24, -0.04), B(0.44, 0.06, 0.03, hair, 0, 0.335, 0.232));
    if (hs === 'balding') head.add(B(0.48, 0.2, 0.12, hair, 0, 0.2, -0.2), B(0.05, 0.16, 0.3, hair, -0.235, 0.22, -0.06), B(0.05, 0.16, 0.3, hair, 0.235, 0.22, -0.06));
    if (hs === 'bun') head.add(B(0.2, 0.2, 0.2, hair, 0, 0.52, -0.16));
    if (hs === 'pony') head.add(B(0.14, 0.14, 0.3, hair, 0, 0.36, -0.34), B(0.12, 0.26, 0.12, hair, 0, 0.24, -0.46));
    if (hs === 'spiky') head.add(B(0.12, 0.12, 0.12, hair, -0.14, 0.52, 0.06), B(0.14, 0.16, 0.14, hair, 0.04, 0.54, -0.04), B(0.12, 0.12, 0.12, hair, 0.16, 0.52, 0.1));
  }
  if (o.face !== false) {
    const eye = o.eye ?? 0x2a2a3a;
    if (o.eyeGlow) head.add(B(0.09, 0.08, 0.02, eye, -0.1, 0.24, 0.225, o.eyeGlow), B(0.09, 0.08, 0.02, eye, 0.1, 0.24, 0.225, o.eyeGlow));
    else {
      head.add(B(0.11, 0.1, 0.02, 0xffffff, -0.105, 0.24, 0.222), B(0.11, 0.1, 0.02, 0xffffff, 0.105, 0.24, 0.222),
        B(0.06, 0.09, 0.02, eye, -0.095, 0.238, 0.23), B(0.06, 0.09, 0.02, eye, 0.095, 0.238, 0.23));
      const brow = o.brow ?? (hair != null ? shade(hair, 0.8) : shade(skin, 0.55));
      head.add(B(0.12, 0.03, 0.02, brow, -0.105, 0.31, 0.228), B(0.12, 0.03, 0.02, brow, 0.105, 0.31, 0.228));
    }
    if (o.mouth !== false) head.add(B(0.1, 0.03, 0.02, shade(skin, 0.6), 0, 0.1, 0.222));
    if (o.blush) head.add(B(0.06, 0.04, 0.02, 0xf2a0a0, -0.16, 0.15, 0.222), B(0.06, 0.04, 0.02, 0xf2a0a0, 0.16, 0.15, 0.222));
  }
  rig.add(legL, legR, torso);
  g.userData.parts = { rig, legL, legR, armL, armR, head, torso, weapon: null, offhand: null, wingL: null, wingR: null, halo: null, cape: null, aura: null, hand: armR, fx: [], style: 0, wUp: null, stride: 1, W };
  return g;
}

// held item pivot in the hand of an arm
function hold(arm, ...kids) { const w = pivot(0, -0.6, 0.06, ...kids); arm.add(w); return w; }

// ---------------------------------------------------------------------------------------
// humanoid animation.  atk runs 1 -> 0 during a swing.  opts = { mounted, dodge, cast, time }
//   mounted: seated pose; the model origin becomes the seat point (put the root at mount y + seatY)
//   dodge:   0..1 roll progress (or true for a looping roll)
//   cast:    0..1 strength (or true) of the raised-arms pose
//   strike:  melee swing with anticipation; the swing phase (0..1) at which the blade crosses the target (main.js FEEL.contact)
// Ambient motion (auras, floating shards, idle sway) runs on wall-clock time unless opts.time is given.
// ---------------------------------------------------------------------------------------
const FLY_ST = { air: 1, fly: 1, glide: 0, beat: 0 };
// melee swing timeline: s = -1 wound up .. 0 at the contact phase c .. 1 follow-through; w = weight of the swing pose (0 = rest)
const SW = { s: 0, w: 0 };
function swingAt(pr, c) {
  const a = c * 0.6, b = a + (c - a) / 0.7071; // the strike (a..b) eases in and passes the contact pose exactly at c
  if (pr < a) { const u = pr / a; SW.s = -1; SW.w = 1 - (1 - u) * (1 - u); }
  else if (pr < b) { const u = (pr - a) / (b - a); SW.s = -1 + 2 * u * u; SW.w = 1; }
  else { const u = clamp(((pr - b) / (1 - b) - 0.2) / 0.8, 0, 1); SW.s = 1; SW.w = 1 - u * u * (3 - 2 * u); }
  return SW;
}
const pose = (s, w, base, up, mid, down) => lerp(base, s < 0 ? lerp(mid, up, -s) : lerp(mid, down, s), w);
export function animateHumanoid(g, t, moving, atk, flying, opts) {
  const p = g.userData.parts; if (!p) return;
  const now = opts && opts.time != null ? opts.time : performance.now() * 0.001;
  const mounted = !!(opts && opts.mounted);
  let dodge = opts && opts.dodge ? opts.dodge : 0, cast = opts && opts.cast ? opts.cast : 0;
  if (dodge === true) dodge = (now * 2.2) % 1;
  if (cast === true) cast = 1;
  const sw = moving && !mounted ? S(t * 10) : 0, idle = S(now * 2);
  const rest = p.weapon ? -0.25 : 0, w = p.weapon, wr = w ? w.userData.rx || 0 : 0;
  let lLx = sw * 0.75 * p.stride, lRx = -lLx, lZ = 0;
  let aLx = -sw * 0.6, aRx = sw * 0.6 + rest, aLz = -0.03 - idle * 0.012, aRz = 0.03 + idle * 0.012;
  let tx = moving ? 0.06 : 0, ty = sw * 0.08, hx = moving ? 0 : idle * 0.02, hy = 0;
  let ry = moving ? Math.abs(sw) * 0.04 : idle * 0.006, rz = 0, rrx = 0, wx = wr, wing = 0;
  if (flying && !mounted) {
    lLx = 0.28 + S(now * 3) * 0.08; lRx = 0.1 - S(now * 3) * 0.08; aLx = 0.2; aRx = 0.2 + rest; aLz = -0.3; aRz = 0.3; tx = 0.14;
  }
  if (mounted) {
    const bob = moving ? Math.abs(S(t * 10)) * 0.05 : 0;
    lLx = lRx = -1.15; lZ = 0.42; aLx = -0.85 + bob; aRx = -0.6 + bob + rest; tx = 0.05 + bob * 0.6; ty = 0; ry = -0.58 + bob;
  }
  if (cast > 0) {
    const k = clamp(cast, 0, 1), q = S(now * 18) * 0.04 * k;
    aLx = lerp(aLx, -2.75 + q, k); aRx = lerp(aRx, -2.75 - q, k); aLz = lerp(aLz, -0.32, k); aRz = lerp(aRz, 0.32, k);
    hx = lerp(hx, -0.3, k); tx = lerp(tx, -0.08, k); if (!mounted) ry += 0.05 * k; wing = k;
    if (p.wUp != null) wx = lerp(wx, p.wUp - aRx, k);
  }
  const strike = opts && opts.strike;
  if (atk > 0 && strike && p.style !== 2 && p.style !== 4) { // melee: wind-up, a fast strike through the contact phase (opts.strike, 0..1 of the swing), follow-through, recover
    const pr = 1 - atk, sw = swingAt(pr, strike), s = sw.s, k = sw.w;
    if (p.style === 1) { // thrust: draw back, drive the point through the target
      aRx = pose(s, k, rest, -0.65, -1.4, -1.6); wx = lerp(wr, p.wUp + PI / 2 - aRx, k);
      tx += pose(s, k, 0, -0.14, 0.2, 0.3); ty += pose(s, k, 0, 0.4, 0, -0.22);
    } else { // chop (and the first of the twin blades): raise high, snap down through the target
      aRx = pose(s, k, rest, -2.8, -0.45, 0.45); tx += pose(s, k, 0, -0.12, 0.2, 0.32); ty += pose(s, k, 0, 0.3, 0, -0.3);
      if (p.style === 3) { const s2 = swingAt(clamp(pr - 0.09, 0, 1), strike); aLx = pose(s2.s, s2.w, aLx, -2.5, -0.4, 0.4); }
    }
    if (!mounted) ry -= 0.05 * Math.max(0, s) * k; // sink into the blow
  } else if (atk > 0) {
    const pr = 1 - atk, k = S(PI * Math.pow(pr, 0.7)), env = Math.min(1, k * 2.5);
    switch (p.style) {
      case 1: // thrust / point (staff, trident)
        aRx = lerp(rest, -1.25, k); wx = lerp(wr, p.wUp + PI / 2 - aRx, env); tx += 0.22 * k; ty -= 0.3 * k; break;
      case 2: // bow: hold forward, draw with the other hand
        aRx = lerp(rest, -1.5, env); aLx = lerp(aLx, -1.35 + 0.5 * k, env); aLz = 0.35 * env; wx = lerp(wr, p.wUp - aRx, env); ty -= 0.35 * env; break;
      case 3: // twin blades
        aRx = -2.1 * k - 0.2; aLx = -2.1 * S(PI * clamp(pr * 1.4 - 0.4, 0, 1)) - 0.2; tx += 0.2 * k; ty -= 0.25 * C(pr * PI * 2) * env; break;
      case 4: // orb push
        aRx = lerp(rest, -1.5, k); aLx = lerp(aLx, -1.2, k); aRz = -0.2 * k; aLz = 0.2 * k; tx += 0.1 * k; break;
      default: // overhead chop
        aRx = -2.3 * k - 0.2; tx += 0.2 * k; ty -= 0.4 * k;
    }
  }
  if (dodge > 0 && !mounted) {
    const k = clamp(dodge, 0, 1), a = k * PI * 2, tuck = S(k * PI), c0 = 0.72;
    rrx = a; ry = c0 - c0 * C(a) + tuck * 0.36; rz = -c0 * S(a);
    lLx = lerp(lLx, -1.7, tuck); lRx = lerp(lRx, -1.5, tuck); aLx = lerp(aLx, -1.3, tuck); aRx = lerp(aRx, -1.3, tuck); tx = lerp(tx, 0.55, tuck); hx = lerp(hx, 0.45, tuck); ty = 0;
  }
  p.legL.rotation.x = lLx; p.legR.rotation.x = lRx; p.legL.rotation.z = -lZ; p.legR.rotation.z = lZ;
  p.armL.rotation.x = aLx; p.armR.rotation.x = aRx; p.armL.rotation.z = aLz; p.armR.rotation.z = aRz;
  p.torso.rotation.x = tx; p.torso.rotation.y = ty; p.head.rotation.x = hx - tx * 0.6; p.head.rotation.y = hy - ty * 0.7;
  p.rig.position.y = ry; p.rig.position.z = rz; p.rig.rotation.x = rrx;
  if (w) w.rotation.x = wx;
  if (p.gw) { wingTick(now); wingAnim(p.gw, now, moving, g.userData.wst || (flying ? FLY_ST : null), mounted); }
  if (p.wingL) {
    const f = flying ? S(now * 16) * 0.6 : S(now * 2.5) * 0.12 - wing * 0.3;
    p.wingL.rotation.y = 0.35 + f; p.wingR.rotation.y = -0.35 - f;
    p.wingL.rotation.z = -wing * 0.35; p.wingR.rotation.z = wing * 0.35;
  }
  if (p.halo) p.halo.position.y = p.halo.userData.y0 + S(now * 2.2) * 0.02;
  if (p.cape) p.cape.rotation.x = 0.06 + (flying ? 0.7 : moving ? 0.38 + S(t * 10) * 0.08 : idle * 0.03) + (mounted ? 0.3 : 0);
  // heroes: breathing, and secondary motion for hair, scarves, plumes and hat tips (drag back when moving / flying)
  if (p.breath != null) { p.torso.position.y = p.breath + (moving || mounted || dodge ? 0 : S(now * 2.2) * 0.008); if (p.cape) p.cape.rotation.z = S(now * 1.3) * (moving ? 0.05 : 0.02); }
  const sv = p.sway;
  if (sv) {
    const run = (moving || flying) && dodge <= 0, drag = (flying && !mounted ? 1 : moving ? 0.6 + S(t * 10) * 0.12 : 0) + (mounted ? 0.25 : 0) + (atk > 0 ? 0.3 * S(PI * (1 - atk)) : 0);
    for (let i = 0; i < sv.length; i++) {
      const s = sv[i], wv = S(now * s.sp + s.ph);
      s.o.rotation.x = s.bx + s.gx * (drag + wv * 0.08 + (run ? S(now * s.sp * 4.3 + s.ph) * 0.1 : 0));
      s.o.rotation.z = s.bz + s.gz * wv * (run ? 1.8 : 1);
    }
  }
  const fx = p.fx;
  for (let i = 0; i < fx.length; i++) {
    const f = fx[i], o = f.o;
    if (f.k === 0) o.rotation[f.ax] = now * f.sp + f.ph;                               // orbit
    else if (f.k === 1) o.scale.setScalar(1 + S(now * 4 + f.ph) * 0.07);               // pulse
    else if (f.k === 2) o.position.y = f.y0 + S(now * f.sp + f.ph) * f.amp;            // bob
    else { o.rotation.y = now * f.sp; o.rotation.x = now * f.sp * 0.6; }               // tumble
  }
  const au = p.aura;
  if (au) {
    au.ring.rotation.y = now * 1.4; au.motes.rotation.y = -now * 2.1; au.crown.rotation.y = now * 3.2;
    const k = au.motes.children;
    for (let i = 0; i < k.length; i++) k[i].position.y = S(now * 2.6 + i * 1.57) * 0.45;
  }
  if (g.userData.hero) { // hero personality: the long idle, the low-health stance (below)
    const busy = moving || atk > 0 || flying || mounted || dodge > 0 || cast > 0 || !!(opts && opts.busy);
    const low = opts && opts.low && !mounted && !flying && dodge <= 0 ? 1 : 0;
    persona(g, p, now, !busy, low, moving);
  }
}

// ---------------------------------------------------------------------------------------
// hero personality (2.16): a long personal idle now and then, a low-health stance and a victory pose.
// Everything is worked out from the model's own state (wall clock, moving / attacking / casting...), so it plays on
// every hero on screen (mine, other players', the Bag, hero select) without network messages.
//   long idle: stood still and calm (not moving, attacking, casting, rolling, riding, flying, or opts.busy: swimming,
//     fighting, an emote) for PERSONA.first s, then a 3 s idle of the hero's own every PERSONA.every s. It stops at once.
//   opts.low: health under a quarter: a slight hunch and faster breathing.
//   heroVictory(g, t): the 2 s victory pose, t = seconds since it began (fair.js applyPose runs it for the 'victory'
//     emote, so the emote's network path shows it to the other players).
// Props (Leo's crystal, Ignis's spare bomb, Nerissa's water, Zia's crystals) are built once per model from the cached
// boxes and only shown / hidden; nothing is allocated per frame.
// ---------------------------------------------------------------------------------------
export const PERSONA = { first: [6, 8], every: [8, 15], wait: 1 }; // wait: test hook, multiplies the waits
const IDLE_DUR = { leo: 3.4, kael: 3.0, rokh: 3.4, ignis: 3.2, luna: 3.0, nerissa: 3.6, zia: 3.2, yuki: 2.8 };
export const VICTORY_DUR = 2;
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const envOf = (t, dur, a, b) => smooth(Math.min(t / a, (dur - t) / b));
const rndIn = (r) => r[0] + Math.random() * (r[1] - r[0]);
const TAU = PI * 2;
function pzOf(g, p, now) {
  let z = g.userData.pz; if (z) return z;
  const w = p.weapon, o = p.offhand;
  z = g.userData.pz = { k: g.userData.hero, last: now, still: 0, next: rndIn(PERSONA.first), t: -1, dirty: 0, props: null, n: 0,
    wp: w ? w.position.clone() : null, wry: w ? w.rotation.y : 0, wrz: w ? w.rotation.z : 0, op: o ? o.position.clone() : null, or: o ? o.rotation.clone() : null };
  return z;
}
// put back what the poses move that animateHumanoid does not write every frame
function unpose(p, z) {
  const w = p.weapon, o = p.offhand;
  if (w && z.wp) { w.position.copy(z.wp); w.rotation.y = z.wry; w.rotation.z = z.wrz; }
  if (o && z.op) { o.position.copy(z.op); o.rotation.copy(z.or); }
  p.rig.rotation.y = 0;
  const pr = z.props; if (pr) for (const k in pr) pr[k].visible = false;
  z.dirty = 0;
}
const SPARK = [0xe07cff, 0x7ae0ff, 0xffffff];
function propsOf(p, z) {
  if (z.props) return z.props;
  const pr = z.props = {};
  if (z.k === 'leo') { // a crystal to study
    const c = pivot(0, -0.68, 0.1, rot(B(0.15, 0.24, 0.15, 0x8fe8ff, 0, 0.08, 0, 0.7), 0, PI / 4, 0), rot(B(0.08, 0.14, 0.08, 0xd8f8ff, 0.1, 0.02, 0.02, 0.8), 0, 0.4, 0.5));
    p.armL.add(c); pr.crystal = c;
  } else if (z.k === 'ignis') { // a spare bomb to juggle with the one in hand
    const b = pivot(0, 0, 0, B(0.2, 0.2, 0.2, 0x2a2424, 0, -0.06, 0.1), B(0.22, 0.05, 0.22, 0xd8a030, 0, -0.06, 0.1), B(0.04, 0.08, 0.04, 0xc8a86a, 0, 0.08, 0.1), B(0.07, 0.07, 0.07, 0xffb040, 0, 0.14, 0.1, 1));
    p.armR.add(b); pr.bomb = b;
  } else if (z.k === 'nerissa') { // a ribbon of water drops
    const r = pivot(0, 0, 0);
    for (let i = 0; i < 11; i++) r.add(glow(0.17 - i * 0.005, 0.17 - i * 0.005, 0.17 - i * 0.005, i % 3 ? 0x9be8d8 : 0x3cb8ff, 0, 0, 0, 0.6));
    p.rig.add(r); pr.water = r;
  } else if (z.k === 'zia') { // crystals that orbit her hand, and the shards of her victory burst
    const h = pivot(0, -0.7, 0.2);
    for (let i = 0; i < 3; i++) { const a = i / 3 * TAU; h.add(rot(B(0.09, 0.17, 0.09, SPARK[i], C(a) * 0.28, S(a) * 0.28, 0, 0.9), 0.3, 0, a)); }
    p.armL.add(h); pr.orbit = h;
    const s = pivot(0, 0.42, 0.1);
    for (let i = 0; i < 8; i++) s.add(rot(B(0.08, 0.17, 0.08, SPARK[i % 3], 0, 0, 0, 0.9), 0.4, i, 0.7));
    p.torso.add(s); pr.burst = s;
  }
  for (const k in pr) { pr[k].visible = false; pr[k].traverse((o) => { if (o.isMesh) { o.castShadow = false; o.userData.noShadow = true; } }); }
  return pr;
}
const mixA = (o, x, zr, e) => { o.rotation.x = lerp(o.rotation.x, x, e); o.rotation.z = lerp(o.rotation.z, zr, e); };
const mixR = (r, x, y, zr, e) => { r.x = lerp(r.x, x, e); r.y = lerp(r.y, y, e); r.z = lerp(r.z, zr, e); };
function persona(g, p, now, calm, low, moving) {
  const z = pzOf(g, p, now), dt = clamp(now - z.last, 0, 0.1); z.last = now;
  if (z.dirty) unpose(p, z);
  if (low) { // low health: hunched, breathing hard
    const b = S(now * 7);
    p.torso.rotation.x += 0.2; p.head.rotation.x -= 0.16; p.armL.rotation.x += 0.12; p.armR.rotation.x += 0.12;
    if (!moving) { p.torso.position.y = p.breath + 0.008 + b * 0.016; p.armL.rotation.z -= b * 0.03; p.armR.rotation.z += b * 0.03; p.rig.position.y -= 0.03; }
  }
  if (!calm || low) { if (z.still > 0 || z.t >= 0) { z.still = 0; z.t = -1; z.next = rndIn(PERSONA.first); } return; }
  z.still += dt;
  if (z.t < 0) { if (z.still < z.next * PERSONA.wait) return; z.t = 0; z.n++; }
  z.t += dt;
  const dur = IDLE_DUR[z.k] || 3;
  if (z.t >= dur) { z.t = -1; z.next = z.still / PERSONA.wait + rndIn(PERSONA.every); return; }
  const f = IDLE[z.k]; if (!f) return;
  f(p, z, z.t, envOf(z.t, dur, 0.4, 0.45), now); z.dirty = 1;
}
// ---- the long idles.  t = seconds into it, e = 0..1 blend in / out
const IDLE = {
  leo(p, z, t, e, now) { // turns a crystal he found in his hand, head tilted, then two happy taps of the pickaxe
    const pr = propsOf(p, z), c = pr.crystal, tap = t > 2.3 ? Math.abs(S((t - 2.3) * 9.4)) * smooth((3.2 - t) * 4) : 0;
    mixA(p.armL, -1.75, 0.35, e); mixA(p.armR, -0.3 - tap * 0.35, 0.1, e); if (p.weapon) p.weapon.rotation.x = lerp(p.weapon.rotation.x, -1.95, e); // the pickaxe up on his shoulder
    mixR(p.torso.rotation, 0.16, -0.08, 0, e); mixR(p.head.rotation, 0.22 - tap * 0.12, -0.2, S(t * 2.2) * 0.16, e);
    c.visible = e > 0.25; c.scale.setScalar(smooth((e - 0.25) / 0.5)); c.rotation.y = now * 2.4; c.rotation.x = S(now * 1.3) * 0.3;
  },
  kael(p, z, t, e) { // plants the shield, then rolls his shoulders: planted, steady
    const o = p.offhand, k = smooth(t / 0.35), u = clamp((t - 0.7) / 1.9, 0, 1), r = S(u * TAU * 1.5) * S(u * PI);
    mixA(p.armL, -0.3, 0.22, e); mixA(p.armR, -0.15 + C(u * TAU * 1.5) * 0.2 * S(u * PI), 0.12 + r * 0.14, e);
    if (o && z.op) { o.rotation.y = lerp(z.or.y, PI / 2, e); o.position.y = z.op.y - 0.3 * k * e; o.position.z = z.op.z + 0.06 * e; }
    p.rig.position.y = lerp(p.rig.position.y, -0.06 - (1 - k) * 0.04, e);
    mixA(p.legL, -0.3, 0, e); mixA(p.legR, 0.15, 0, e);
    mixR(p.torso.rotation, 0.05, 0.1, r * 0.08, e); mixR(p.head.rotation, -0.05, 0, -r * 0.18, e);
  },
  rokh(p, z, t, e) { // a hand over his eyes, low, scanning the horizon from one side to the other
    const s = S((t - 0.4) * 1.5) * smooth((t - 0.3) / 0.6);
    mixA(p.armL, -2.72, 0.62, e); mixA(p.armR, -0.15, 0.05, e);
    p.rig.position.y = lerp(p.rig.position.y, -0.05, e); mixA(p.legL, -0.25, 0, e); mixA(p.legR, 0.2, 0, e);
    mixR(p.torso.rotation, 0.14, s * 0.4, 0, e); mixR(p.head.rotation, -0.05, s * 0.35, 0, e);
  },
  ignis(p, z, t, e, now) { // juggles two bombs, bouncing on his toes
    const pr = propsOf(p, z), w = p.weapon, b = pr.bomb, k = smooth((e - 0.3) / 0.5);
    mixA(p.armL, -1.15, 0.14, e); mixA(p.armR, -1.15 + S(t * TAU) * 0.12 * k, -0.14, e);
    p.rig.position.y = lerp(p.rig.position.y, Math.abs(S(now * 6.5)) * 0.05, e);
    mixR(p.torso.rotation, -0.04, 0, 0, e); mixR(p.head.rotation, -0.28 + S(t * TAU) * 0.08, 0, 0, e);
    const ball = (o, ph) => {
      const c = (t * 1.05 + ph) % 1; let x, up;
      if (c < 0.62) { const u = c / 0.62; x = -0.5 * u; up = 4.4 * u * (1 - u); } else { const u = (c - 0.62) / 0.38; x = -0.5 * (1 - u); up = 0.25 * u * (1 - u); }
      o.position.set(z.wp.x + x * k, z.wp.y, z.wp.z + up * k); o.rotation.y = c * TAU * k;
    };
    if (w && z.wp) { ball(w, 0); b.visible = k > 0.02; ball(b, 0.5); }
  },
  luna(p, z, t, e) { // floats up a little and twirls, arms open
    const sp = smooth((t - 0.5) / 1.9);
    p.rig.position.y = lerp(p.rig.position.y, 0.3 + S(t * 3) * 0.03, e); p.rig.rotation.y = sp * TAU;
    mixA(p.armL, -0.35, -1.15, e); mixA(p.armR, -0.3, 0.95, e); mixA(p.legL, 0.15, 0, e); mixA(p.legR, -0.3, 0, e);
    mixR(p.head.rotation, -0.2, 0, 0.16, e); mixR(p.torso.rotation, -0.05, 0, 0, e);
  },
  nerissa(p, z, t, e, now) { // sways like seaweed, arms flowing, a ribbon of water around her
    const pr = propsOf(p, z), s = S(t * 1.8), r = pr.water, n = r.children.length;
    mixA(p.armL, -0.95 + S(t * 1.8 + 0.6) * 0.45, -0.8 + S(t * 1.8 + 1.6) * 0.2, e); mixA(p.armR, -0.8 + S(t * 1.8 + PI) * 0.35, 0.6, e);
    mixR(p.torso.rotation, 0.02, S(t * 0.9) * 0.18, s * 0.09, e); mixR(p.head.rotation, -0.08, 0, -s * 0.12, e);
    r.visible = true;
    for (let i = 0; i < n; i++) {
      const a = now * 2.2 - i * 0.32, q = r.children[i];
      q.position.set(C(a) * 0.66, 0.55 + i * 0.09 + S(now * 2.6 + i * 0.6) * 0.08, S(a) * 0.72); q.scale.setScalar(e * (1 - i / (n + 3)));
    }
  },
  zia(p, z, t, e, now) { // crystals orbit her raised hand; she watches them, precise
    const pr = propsOf(p, z), h = pr.orbit, sp = 2.2 + smooth((t - 1) / 1.2) * 3;
    mixA(p.armL, -1.6, 0.3, e); mixA(p.armR, -0.45, 0.05, e);
    mixR(p.torso.rotation, 0.03, -0.14, 0, e); mixR(p.head.rotation, 0.22, -0.28, 0.1, e);
    h.visible = e > 0.1; h.rotation.z = now * sp; h.scale.setScalar(smooth((e - 0.1) / 0.6)); h.position.z = 0.26 + S(now * 2.4) * 0.03;
  },
  yuki(p, z, t, e) { // crouched, spins a dagger in her fingers, flips it up and catches it
    const w = p.weapon, sp = smooth((t - 0.35) / 1.1) * 3 + smooth((t - 1.5) / 0.75) * 2, toss = t > 1.5 && t < 2.25 ? S((t - 1.5) / 0.75 * PI) : 0;
    mixA(p.armR, -1.25 + toss * 0.2, -0.18, e); mixA(p.armL, 0.15, -0.2, e);
    p.rig.position.y = lerp(p.rig.position.y, -0.06, e); mixA(p.legL, -0.3, 0, e); mixA(p.legR, 0.25, 0, e);
    mixR(p.torso.rotation, 0.16, -0.1, 0, e); mixR(p.head.rotation, 0.12 - toss * 0.3, -0.12, 0, e);
    if (w && z.wp) { w.rotation.x += sp * TAU; w.position.z = z.wp.z + toss * 0.5; }
  },
};
// ---- the victory pose (2 s).  t = seconds since it began
export function heroVictory(g, t) {
  const p = g.userData.parts, k = g.userData.hero; if (!p || !k || !(t >= 0) || t >= VICTORY_DUR) return;
  const z = pzOf(g, p, performance.now() * 0.001), e = envOf(t, VICTORY_DUR, 0.16, 0.3), w = p.weapon, now = performance.now() * 0.001;
  if (z.dirty) unpose(p, z);
  z.dirty = 1;
  const wUp = (x) => { if (w && p.wUp != null) w.rotation.x = lerp(w.rotation.x, p.wUp - x, e); };
  switch (k) {
    case 'leo': { // hops and raises the pickaxe high
      p.rig.position.y += S(PI * clamp(t / 0.45, 0, 1)) * 0.3;
      mixA(p.armR, -2.95, 0.12, e); wUp(-2.95); mixA(p.armL, -0.7 + S(t * 11) * 0.25, -0.55, e);
      mixR(p.torso.rotation, -0.12, 0, 0, e); mixR(p.head.rotation, -0.25, 0, 0, e); break;
    }
    case 'kael': { // lifts the shield, slams it down, sword up
      const o = p.offhand, lift = t < 0.35 ? smooth(t / 0.35) : 1 - smooth((t - 0.35) / 0.12), slam = smooth((t - 0.35) / 0.12);
      mixA(p.armL, -0.3 - lift * 0.8, 0.2, e);
      if (o && z.op) { o.rotation.y = lerp(z.or.y, PI / 2, e); o.position.y = z.op.y - 0.3 * slam * e; }
      p.rig.position.y += (-0.1 * slam + 0.06 * smooth((t - 0.6) / 0.4)) * e;
      mixA(p.armR, -2.7 * smooth((t - 0.45) / 0.35), 0.1, e); wUp(-2.7 * smooth((t - 0.45) / 0.35));
      mixA(p.legL, -0.3, 0, e); mixA(p.legR, 0.2, 0, e);
      mixR(p.torso.rotation, -0.08, 0.1, 0, e); mixR(p.head.rotation, -0.2, 0, 0, e); break;
    }
    case 'rokh': // the bow raised high, a fist on the hip
      mixA(p.armR, -2.9, 0.18, e); wUp(-2.9); mixA(p.armL, 0.25, -0.6, e);
      mixR(p.torso.rotation, -0.1, -0.1, 0, e); mixR(p.head.rotation, -0.25, 0.1, 0, e); break;
    case 'ignis': { // jumps for joy, both fists up
      const air = t < 1.2 ? Math.abs(S(t / 0.6 * PI)) : 0;
      p.rig.position.y += air * 0.42 * e;
      mixA(p.armL, -2.85 + S(t * 13) * 0.15, -0.35, e); mixA(p.armR, -2.85 - S(t * 13) * 0.15, 0.35, e);
      mixA(p.legL, -0.55 * air, 0, e); mixA(p.legR, -0.3 * air, 0, e);
      mixR(p.torso.rotation, -0.1, 0, 0, e); mixR(p.head.rotation, -0.3, 0, 0, e); break;
    }
    case 'luna': { // a twirl in the air, then arms up
      const up = smooth((t - 1.2) / 0.3);
      p.rig.position.y = lerp(p.rig.position.y, 0.32, e); p.rig.rotation.y = smooth(t / 1.25) * TAU;
      mixA(p.armL, lerp(-0.3, -2.6, up), lerp(-1.25, -0.4, up), e); mixA(p.armR, lerp(-0.3, -2.6, up), lerp(1.25, 0.4, up), e);
      mixA(p.legL, 0.2, 0, e); mixA(p.legR, -0.35, 0, e); mixR(p.head.rotation, -0.25, 0, 0.12, e); break;
    }
    case 'nerissa': { // raises an arch of water between her hands
      const pr = propsOf(p, z), r = pr.water, n = r.children.length, gr = smooth(t / 0.7);
      mixA(p.armL, -2.55, -0.6, e); mixA(p.armR, -2.55, 0.6, e);
      mixR(p.torso.rotation, -0.08, 0, 0, e); mixR(p.head.rotation, -0.3, 0, 0, e);
      r.visible = true;
      for (let i = 0; i < n; i++) {
        const a = i / (n - 1) * PI, q = r.children[i], on = i / (n - 1) <= gr * 1.02 ? 1 : 0;
        q.position.set(C(a) * 0.82, 1.85 + S(a) * 0.62 + S(now * 5 + i * 0.7) * 0.04, 0.12); q.scale.setScalar(on * e * 1.25);
      }
      break;
    }
    case 'zia': { // arms flung wide, a burst of crystals
      const pr = propsOf(p, z), s = pr.burst, r = 0.15 + smooth(t / 0.45) * 0.95, sc = 1 - smooth((t - 1.4) / 0.5);
      mixA(p.armL, -2.2, -0.85, e); mixA(p.armR, -2.2, 0.85, e);
      mixR(p.torso.rotation, -0.12, 0, 0, e); mixR(p.head.rotation, -0.25, 0, 0, e);
      s.visible = sc > 0.02; s.rotation.y = t * 1.4;
      for (let i = 0; i < s.children.length; i++) { const a = i / s.children.length * TAU, q = s.children[i]; q.position.set(C(a) * r, S(a * 2 + t * 3) * 0.12 + (i % 2 ? 0.12 : -0.06), S(a) * r); q.scale.setScalar(sc * 1.3); q.rotation.y = t * 6 + i; }
      break;
    }
    case 'yuki': { // two quick slashes with spinning daggers, then the daggers crossed in front
      const sl = t < 0.9 ? 1 : 0, sp = smooth(t / 0.9) * 2 * TAU, o = p.offhand, cr = smooth((t - 0.8) / 0.25);
      mixA(p.armR, lerp(-1.2 - S(t * 14) * 0.9, -1.2, cr), lerp(0.2, -0.5, cr), e); mixA(p.armL, lerp(-1.2 + S(t * 14) * 0.9, -1.2, cr), lerp(-0.2, 0.5, cr), e);
      if (w) w.rotation.x += sp; if (o && z.or) o.rotation.x = z.or.x + sp;
      p.rig.position.y += (-0.07 * cr + 0.12 * S(PI * clamp(t / 0.5, 0, 1)) * sl) * e;
      mixA(p.legL, -0.35 * cr, 0, e); mixA(p.legR, 0.3 * cr, 0, e);
      mixR(p.torso.rotation, 0.12 * cr, S(t * 14) * 0.2 * sl, 0, e); mixR(p.head.rotation, 0.02, 0, 0, e); break;
    }
  }
}
const fxOrbit = (p, o, ax, sp, ph = 0) => p.fx.push({ k: 0, o, ax, sp, ph });
const fxPulse = (p, o, ph = 0) => p.fx.push({ k: 1, o, ph });
const fxBob = (p, o, amp, sp, ph = 0) => p.fx.push({ k: 2, o, y0: o.position.y, amp, sp, ph });
const fxTumble = (p, o, sp) => p.fx.push({ k: 3, o, sp });

// ---------------------------------------------------------------------------------------
// heroes
// ---------------------------------------------------------------------------------------
// weapon tiers: copper, iron, steel, silver, golden, crystal, ember, void, star
//   m main metal, d dark metal, h handle, t trim, gl own glow colour, gi own glow strength
// tier 9 is the rift tier: pale violet metal, cyan trim, magenta glow
const WT = [
  { m: 0xc87a4a, d: 0x94522e, h: 0x7a5a36, t: 0x94522e, gl: 0, gi: 0 },
  { m: 0x8d95a2, d: 0x5c6470, h: 0x6a4a2a, t: 0x5c6470, gl: 0, gi: 0 },
  { m: 0xc6ced9, d: 0x8792a2, h: 0x4a3626, t: 0x6a7686, gl: 0, gi: 0 },
  { m: 0xeef2fa, d: 0xaab8d0, h: 0x2c3e72, t: 0x8fa8dc, gl: 0xbfd8ff, gi: 0.15 },
  { m: 0xf6c83a, d: 0xc08a1c, h: 0x7a1c2a, t: 0xfff0a0, gl: 0xffe680, gi: 0.2 },
  { m: 0x8fe8ff, d: 0x4ab4dc, h: 0xe8eef8, t: 0xd8f8ff, gl: 0x8fe8ff, gi: 0.5 },
  { m: 0x3a2622, d: 0x1c1414, h: 0x1c1414, t: 0xffb040, gl: 0xff6a2c, gi: 0.85 },
  { m: 0x2e1e4a, d: 0x14101c, h: 0x14101c, t: 0x7a3cc8, gl: 0xb44cff, gi: 0.9 },
  { m: 0xf4f8ff, d: 0xb4c6ee, h: 0x34449a, t: 0xffd24a, gl: 0xffe680, gi: 0.95 },
  { m: 0xe4d6ff, d: 0x7a58f0, h: 0x1c1440, t: 0x5ff0ff, gl: 0xff7cf0, gi: 1 },
];
// armour tiers: cloth, leather, iron, steel, golden, crystal, ember, void, star
const AT = [
  null,
  { m: 0x8a5a36, t: 0x5a3a20, g: 0 },
  { m: 0x8a929e, t: 0x5a626e, g: 0 },
  { m: 0xc9d1dc, t: 0x7a8ca8, g: 0 },
  { m: 0xf2c230, t: 0xfff0a0, g: 0.15 },
  { m: 0x8fe8ff, t: 0xe0fbff, g: 0.45 },
  { m: 0x4a2a24, t: 0xff7a2c, g: 0.8 },
  { m: 0x2e1e4a, t: 0xb44cff, g: 0.85 },
  { m: 0xeef3ff, t: 0xffd24a, g: 0.9 },
  { m: 0x34246e, t: 0x5ff0ff, g: 1 },
];
const HGLOW = { leo: 0xffd060, kael: 0x6a9cff, rokh: 0x58e0c0, ignis: 0xff8a2c, luna: 0x7ae0ff, nerissa: 0x9be8d8, zia: 0xe07cff, yuki: 0x9fe0ff };
const GOLD = 0xf2c230, ICE = 0x66c8ff;

// ---- hero rig: same joints as humanoid(), built from bevelled, tapered pieces ----------------
// Joints (torso space): hips 0.7 above the feet, shoulders at (+-0.335 W, 0.58), neck at 0.66.
const LASH = 0x1c1420;
function sway(p, o, gx, gz = 0.05, sp = 1.7, ph = 0) { (p.sway || (p.sway = [])).push({ o, gx, gz, sp, ph, bx: o.rotation.x, bz: o.rotation.z }); return o; }
function heroBody(o) {
  const g = new THREE.Group(), rig = new THREE.Group(); g.add(rig);
  const W = o.wide ? 1.16 : 1, skin = o.skin, shirt = o.shirt, pants = o.pants, sleeve = o.sleeve ?? shirt, glove = o.glove ?? skin;
  const boot = o.boot ?? 0x3a2a1c, cuff = o.cuff ?? shade(boot, 1.3), sl = o.sleeveLen ?? 1;
  const leg = (s) => pivot(s * 0.12 * W, 0.7, 0,
    rb(0.2 * W, 0.5, 0.22, pants, 0, -0.26, 0, 0.045, 1.14, 1.08),
    rb(0.21 * W, 0.22, 0.23, boot, 0, -0.58, 0, 0.05),
    rb(0.2 * W, 0.1, 0.13, boot, 0, -0.645, 0.095, 0.04),
    rb(0.24 * W, 0.07, 0.26, cuff, 0, -0.465, 0, 0.03),
    rb(0.22 * W, 0.035, 0.31, shade(boot, 0.55), 0, -0.683, 0.02, 0.012));
  const arm = (s) => {
    const L = 0.52 * sl, a = pivot(s * 0.335 * W, 0.58, 0, rb(0.2, 0.17, 0.2, o.shoulder ?? sleeve, 0, -0.02, 0, 0.065), rb(0.15, L, 0.16, sleeve, 0, -0.04 - L / 2, 0, 0.035, 1.18, 1.12));
    if (sl < 1) a.add(rb(0.12, 0.54 - L, 0.13, skin, 0, -0.04 - L - (0.54 - L) / 2, 0, 0.03, 1.12, 1.1));
    a.add(rb(0.15, 0.15, 0.16, glove, 0, -0.6, 0, 0.05), rb(0.05, 0.08, 0.07, glove, -s * 0.075, -0.575, 0.045, 0.02));
    return a;
  };
  const legL = leg(-1), legR = leg(1), armL = arm(-1), armR = arm(1);
  const head = pivot(0, 0.66, 0, rr(0.48, 0.46, 0.44, skin, 0, 0.24, 0, 0.14, 1.06, 1));
  if (o.ears !== false) head.add(rb(0.05, 0.1, 0.08, skin, -0.245, 0.2, 0, 0.02), rb(0.05, 0.1, 0.08, skin, 0.245, 0.2, 0, 0.02));
  const torso = pivot(0, 0.7, 0,
    rr(0.4 * W, 0.56, 0.25, shirt, 0, 0.36, 0, 0.07, 1.22, 1.1),
    rb(0.44 * W, 0.16, 0.27, o.hips ?? pants, 0, 0.06, 0, 0.05),
    rb(0.13, 0.08, 0.13, skin, 0, 0.67, 0, 0.03), armL, armR, head);
  rig.add(legL, legR, torso);
  if (o.face !== false) heroFace(head, o);
  g.userData.parts = { rig, legL, legR, armL, armR, head, torso, weapon: null, offhand: null, wingL: null, wingR: null, halo: null, cape: null, aura: null, hand: armR, fx: [], style: 0, wUp: null, stride: 1, W, breath: 0.7, sway: [] };
  return g;
}
// eyes with a catch-light, optional lashes, brows set for the hero's mood, a small mouth and blush
function heroFace(h, o) {
  const eye = o.eye ?? 0x2a2a3a, dk = shade(eye, 0.3), z = 0.222, brows = o.brows || [o.brow || 0, o.brow || 0];
  const browC = o.browC ?? (o.hair != null ? shade(o.hair, 0.75) : shade(o.skin, 0.5));
  [-1, 1].forEach((s, i) => {
    const x = s * 0.09;
    h.add(rb(0.075, 0.105, 0.02, dk, x, 0.205, z, 0.008), rb(0.075, 0.045, 0.02, eye, x, 0.177, z + 0.004, 0.008, 1, 1, o.eyeGlow || 0),
      B(0.03, 0.034, 0.02, 0xffffff, x - 0.016, 0.232, z + 0.009, 0.5));
    if (o.lash) h.add(rot(B(0.1, 0.022, 0.02, LASH, x + s * 0.006, 0.262, z + 0.006), 0, 0, s * 0.12), rot(B(0.035, 0.022, 0.02, LASH, x + s * 0.056, 0.254, z + 0.004), 0, 0, s * 0.6));
    if (brows[i] !== null) h.add(rot(B(0.09, 0.026, 0.02, browC, x, 0.3 + (o.browY || 0) + (i ? o.browLift || 0 : 0), z + 0.004), 0, 0, s * brows[i]));
    if (o.blush) h.add(B(0.05, 0.03, 0.02, 0xf4a0a0, s * 0.118, 0.13, z - 0.003));
  });
  const mc = o.mouthC ?? 0x8a3a34, m = o.mouth ?? 'smile';
  if (m === 'smile') h.add(B(0.06, 0.022, 0.02, mc, 0, 0.1, z), B(0.022, 0.022, 0.02, mc, -0.04, 0.112, z), B(0.022, 0.022, 0.02, mc, 0.04, 0.112, z));
  else if (m === 'grin') h.add(B(0.1, 0.045, 0.02, 0x5a1c1c, 0.01, 0.105, z), B(0.08, 0.016, 0.02, 0xffffff, 0.01, 0.12, z + 0.003), B(0.022, 0.022, 0.02, mc, 0.066, 0.124, z));
  else if (m === 'flat') h.add(B(0.07, 0.022, 0.02, mc, 0, 0.105, z));
}
// hair crown + back of the head (sits over the skull); bangs are pointed strands across the forehead
function hairBase(h, c, back = 0.3, wide = 0.52) {
  h.add(rr(wide, 0.21, 0.51, c, 0, 0.42, -0.01, 0.1, 0.92, 0.92));
  if (back) h.add(rb(wide - 0.02, back, 0.12, c, 0, 0.44 - back / 2, -0.19, 0.05));
}
function bangs(h, c, list, z = 0.232) { for (const [x, len, wid, rz, y = 0.43] of list) h.add(rot(leaf(len, wid, 0.04, c, x, y, z), 0.12, 0, rz)); }

// armour tiers layered over a hero.  o = { paul, knee, chest } set false to skip
function armour(p, aT, o = {}) {
  const a = AT[aT]; if (!a) return;
  const W = p.W, ge = aT >= 5 ? 0.12 : 0;
  const M = (w, h, d, x, y, z, e = 0.03, tw = 1, td = 1) => rb(w, h, d, a.m, x, y, z, e, tw, td, ge, a.m), T = (w, h, d, x, y, z, e = 0.015) => rb(w, h, d, a.t, x, y, z, e, 1, 1, a.g, a.t);
  for (const l of [p.legL, p.legR]) {
    l.add(M(0.24 * W, 0.24, 0.26, 0, -0.565, 0.005, 0.05, 1.06, 1.04), T(0.255 * W, 0.045, 0.275, 0, -0.45, 0.005));
    if (aT >= 3 && o.knee !== false) l.add(M(0.16 * W, 0.12, 0.07, 0, -0.27, 0.11, 0.03));
    if (aT >= 6) l.add(T(0.07, 0.07, 0.03, 0, -0.27, 0.15));
  }
  for (const [ar, s] of [[p.armL, -1], [p.armR, 1]]) {
    ar.add(M(0.18, 0.2, 0.19, 0, -0.42, 0, 0.04, 1.1, 1.1), T(0.195, 0.04, 0.205, 0, -0.33, 0));
    if (aT >= 2 && o.paul !== false) ar.add(M(0.27, 0.14, 0.27, s * 0.02, 0.03, 0, 0.06, 0.82, 0.88));
    if (aT >= 3 && o.paul !== false) ar.add(T(0.28, 0.045, 0.28, s * 0.02, -0.04, 0), M(0.18, 0.07, 0.21, s * 0.04, 0.12, 0, 0.03));
    if (aT >= 5) ar.add(rot(rb(0.08, 0.22, 0.08, a.t, s * 0.1, 0.24, 0, 0.02, 0.2, 0.2, a.g, a.t), 0, 0, -s * 0.35));
    if (aT >= 7) ar.add(rot(rb(0.05, 0.18, 0.18, a.t, s * 0.15, 0.18, -0.1, 0.02, 0.4, 0.5, a.g, a.t), 0.5, 0, -s * 0.5));
  }
  const t = p.torso;
  if (aT >= 2 && o.chest !== false) t.add(M(0.38 * W, 0.28, 0.05, 0, 0.45, 0.143, 0.02, 1.16), T(0.39 * W, 0.04, 0.05, 0, 0.3, 0.148));
  if (aT >= 3) t.add(M(0.42 * W, 0.22, 0.04, 0, 0.46, -0.148, 0.015, 1.1));
  if (aT >= 4) t.add(T(0.09, 0.09, 0.03, 0, 0.47, 0.175), T(0.1, 0.08, 0.03, 0, 0.06, 0.15));
  if (aT >= 6) t.add(rot(T(0.045, 0.18, 0.03, -0.09 * W, 0.38, 0.172), 0, 0, 0.7), rot(T(0.045, 0.18, 0.03, 0.09 * W, 0.38, 0.172), 0, 0, -0.7));
  if (aT >= 8) t.add(T(0.26, 0.04, 0.03, 0, 0.47, 0.18), T(0.04, 0.22, 0.03, 0, 0.47, 0.18), B(0.06, 0.06, 0.03, 0x6ab8ff, 0, 0.47, 0.195, 1), T(0.09, 0.28, 0.04, 0, 0.48, -0.175));
}
// head trim for heroes without a signature hat
function circlet(p, aT, y = 0.385) {
  const a = AT[aT]; if (!a || aT < 2) return;
  const h = p.head;
  h.add(rb(0.555, 0.05, 0.535, a.m, 0, y, -0.005, 0.02), rb(0.08, 0.08, 0.03, a.t, 0, y + 0.01, 0.27, 0.015, 1, 1, Math.max(a.g, aT >= 4 ? 0.5 : 0), a.t));
  if (aT >= 5) h.add(rot(rb(0.03, 0.16, 0.08, a.t, -0.285, y + 0.06, -0.02, 0.01, 1, 0.4, a.g, a.t), 0.4), rot(rb(0.03, 0.16, 0.08, a.t, 0.285, y + 0.06, -0.02, 0.01, 1, 0.4, a.g, a.t), 0.4));
  if (aT >= 8) h.add(rb(0.05, 0.13, 0.03, a.t, 0, y + 0.1, 0.27, 0.01, 0.3, 1, a.g, a.t));
}

const HERO = {
  leo(a, aT) { // boy miner: lamp helmet, rolled sleeves, canvas overalls, bandana, big backpack
    const HAIR = 0x7a4a26, OV = 0x5f5040, BAND = 0x3a6ac8, LEA = 0x8a6a3e;
    const g = heroBody({ skin: 0xf0c8a0, shirt: 0xd9642c, pants: OV, boot: 0x4a3020, cuff: 0x7a5a36, glove: LEA, hair: HAIR, eye: 0x4a8a3a, sleeveLen: 0.42, brows: [0.12, -0.05], mouth: 'grin' });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // overalls bib + straps, pocket, belt with a little hammer
    t.add(rb(0.3, 0.27, 0.04, OV, 0, 0.27, 0.133, 0.015, 1.05), rb(0.12, 0.08, 0.02, shade(OV, 0.82), -0.05, 0.28, 0.156, 0.008),
      rb(0.065, 0.3, 0.035, OV, -0.13, 0.5, 0.135, 0.01), rb(0.065, 0.3, 0.035, OV, 0.13, 0.5, 0.135, 0.01),
      rb(0.05, 0.05, 0.02, GOLD, -0.13, 0.37, 0.158, 0.012), rb(0.05, 0.05, 0.02, GOLD, 0.13, 0.37, 0.158, 0.012),
      rb(0.47, 0.06, 0.29, 0x3a2a1c, 0, 0.13, 0, 0.02), rb(0.08, 0.07, 0.03, GOLD, 0, 0.13, 0.148, 0.012),
      sg(0.25, 0.05, 0.06, 0, 0, 0.25, rb(0.035, 0.2, 0.035, 0x7a5a36, 0, 0, 0, 0.01), rb(0.12, 0.055, 0.06, 0x8d95a2, 0, 0.09, 0, 0.015)));
    // bandana knotted at the neck
    t.add(rb(0.32, 0.07, 0.3, BAND, 0, 0.64, 0, 0.03), rot(leaf(0.14, 0.16, 0.03, BAND, 0, 0.63, 0.14), -0.25), rb(0.06, 0.06, 0.05, shade(BAND, 0.8), 0.12, 0.62, 0.13, 0.02));
    // backpack with a rolled blanket and a canteen
    t.add(rb(0.36, 0.4, 0.16, 0x7a5a36, 0, 0.36, -0.205, 0.05), rb(0.38, 0.13, 0.18, 0x5a4226, 0, 0.52, -0.21, 0.04), rb(0.16, 0.14, 0.04, 0x5a4226, 0, 0.26, -0.3, 0.015),
      rb(0.05, 0.05, 0.02, GOLD, 0, 0.45, -0.3, 0.01), rb(0.5, 0.14, 0.14, 0x6a8a4a, 0, 0.66, -0.23, 0.06), rb(0.04, 0.15, 0.15, 0x3a2a1c, -0.14, 0.66, -0.23, 0.01), rb(0.04, 0.15, 0.15, 0x3a2a1c, 0.14, 0.66, -0.23, 0.01),
      rb(0.1, 0.16, 0.1, 0x9aa4ae, -0.24, 0.26, -0.2, 0.035), rb(0.05, 0.04, 0.05, 0x3a2a1c, -0.24, 0.355, -0.2, 0.01));
    // rolled sleeves + leather gloves with cuffs
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.175, 0.075, 0.185, 0xe88a4c, 0, -0.27, 0, 0.025), rb(0.17, 0.06, 0.18, 0x6a4a2a, 0, -0.51, 0, 0.02));
    // hair tufts under the helmet, freckles
    h.add(rb(0.07, 0.18, 0.32, HAIR, -0.24, 0.31, -0.04, 0.03, 1.1), rb(0.07, 0.18, 0.32, HAIR, 0.24, 0.31, -0.04, 0.03, 1.1), rb(0.5, 0.22, 0.12, HAIR, 0, 0.3, -0.19, 0.04));
    bangs(h, HAIR, [[-0.15, 0.1, 0.1, -0.3, 0.39], [-0.05, 0.13, 0.11, -0.1, 0.39], [0.06, 0.1, 0.1, 0.15, 0.39], [0.16, 0.08, 0.08, 0.35, 0.39]], 0.236);
    for (const s of [-1, 1]) h.add(B(0.018, 0.018, 0.015, 0xc8885a, s * 0.11, 0.14, 0.226), B(0.018, 0.018, 0.015, 0xc8885a, s * 0.135, 0.155, 0.226), B(0.018, 0.018, 0.015, 0xc8885a, s * 0.15, 0.13, 0.222));
    // miner's helmet with a glowing lamp
    const band = a && aT >= 2 ? a.m : 0xc89a20;
    h.add(rr(0.57, 0.24, 0.55, GOLD, 0, 0.47, 0, 0.11, 0.8, 0.8), rb(0.58, 0.05, 0.56, band, 0, 0.385, 0, 0.02), rot(rb(0.52, 0.035, 0.16, GOLD, 0, 0.38, 0.29, 0.012), -0.12),
      rb(0.08, 0.07, 0.48, shade(GOLD, 0.82), 0, 0.575, -0.01, 0.025, 0.7),
      rb(0.16, 0.14, 0.08, 0x4a4038, 0, 0.47, 0.275, 0.035), rb(0.13, 0.11, 0.03, 0x8d95a2, 0, 0.47, 0.315, 0.02), rb(0.09, 0.08, 0.03, 0xfff6c0, 0, 0.47, 0.33, 0.02, 1, 1, 1));
    const lamp = glow(0.22, 0.2, 0.08, 0xffe680, 0, 0.47, 0.34, 0.28); h.add(lamp); fxPulse(p, lamp, 0);
    if (aT >= 4) h.add(rb(0.07, 0.2, 0.3, a.m, -0.25, 0.3, 0.0, 0.025), rb(0.07, 0.2, 0.3, a.m, 0.25, 0.3, 0.0, 0.025));
    if (aT >= 5) h.add(rb(0.08, 0.1, 0.08, a.t, 0, 0.63, -0.1, 0.02, 0.5, 0.5, a.g, a.t), rb(0.57, 0.035, 0.55, a.t, 0, 0.42, 0, 0.012, 0.95, 0.95, a.g, a.t));
    return g;
  },
  kael(a, aT) { // knight: plumed helm, tabard with a mountain, layered pauldrons, long cape
    const metal = aT >= 2 ? a.m : 0xa8b2c0, trim = aT >= 2 ? a.t : GOLD, tg = aT >= 2 ? a.g : 0, BL = 0x2f52a4, RED = 0xc83030;
    const g = heroBody({ skin: 0xe0b088, shirt: 0x8a94a4, pants: 0x5a6270, wide: true, boot: shade(metal, 0.7), cuff: metal, glove: 0x6a7484, hair: null, eye: 0x3a5a9a, brow: 0.25, browC: 0x4a3020, mouth: 'flat', ears: false });
    const p = g.userData.parts, t = p.torso, h = p.head, W = p.W, M = (w, hh, d, x, y, z, e = 0.03, tw = 1, td = 1) => rb(w, hh, d, metal, x, y, z, e, tw, td);
    // breastplate edges, tabard + mountain emblem, belt
    t.add(M(0.44 * W, 0.3, 0.05, 0, 0.46, 0.13, 0.02, 1.12), rb(0.3, 0.5, 0.035, BL, 0, 0.36, 0.16, 0.012, 1.1), rb(0.3, 0.26, 0.035, BL, 0, -0.1, 0.15, 0.012, 1, 1),
      rb(0.31, 0.035, 0.04, trim, 0, -0.23, 0.15, 0.01, 1, 1, tg, trim), rb(0.03, 0.48, 0.04, trim, -0.155, 0.35, 0.165, 0.008), rb(0.03, 0.48, 0.04, trim, 0.155, 0.35, 0.165, 0.008),
      poly([[-0.1, 0], [0.1, 0], [0.01, 0.15]], 0.02, GOLD, -0.02, 0.32, 0.182), poly([[-0.07, 0], [0.08, 0], [0.0, 0.1]], 0.02, shade(GOLD, 0.8), 0.07, 0.32, 0.186), poly([[-0.035, 0], [0.035, 0], [0, 0.05]], 0.02, 0xffffff, -0.012, 0.42, 0.19),
      rb(0.3, 0.26, 0.035, BL, 0, -0.1, -0.15, 0.012), rb(0.5 * W, 0.08, 0.31, 0x4a3626, 0, 0.12, 0, 0.025), rb(0.1, 0.09, 0.03, trim, 0, 0.12, 0.165, 0.01, 1, 1, tg, trim),
      M(0.36, 0.09, 0.32, 0, 0.66, 0, 0.035, 0.9, 0.9));
    // layered pauldrons and gauntlets
    for (const [ar, s] of [[p.armL, -1], [p.armR, 1]]) ar.add(M(0.28, 0.13, 0.29, s * 0.03, 0.05, 0, 0.06, 0.8, 0.86), rb(0.3, 0.045, 0.3, trim, s * 0.03, -0.025, 0, 0.015, 1, 1, tg, trim), M(0.28, 0.07, 0.28, s * 0.03, -0.07, 0, 0.025),
      M(0.19, 0.16, 0.2, 0, -0.45, 0, 0.035, 1.12, 1.1));
    for (const l of [p.legL, p.legR]) l.add(M(0.17 * W, 0.12, 0.07, 0, -0.27, 0.115, 0.03), M(0.235 * W, 0.12, 0.25, 0, -0.38, 0.005, 0.03));
    // helm: dome, neck guard, cheek guards, brow band, nose guard, crest ridge
    h.add(rr(0.55, 0.26, 0.53, metal, 0, 0.4, -0.01, 0.11, 0.82, 0.82), M(0.52, 0.3, 0.12, 0, 0.2, -0.2, 0.04), M(0.07, 0.27, 0.3, -0.25, 0.18, 0.06, 0.025), M(0.07, 0.27, 0.3, 0.25, 0.18, 0.06, 0.025),
      rb(0.55, 0.06, 0.07, trim, 0, 0.335, 0.22, 0.02, 1, 1, tg, trim), M(0.045, 0.15, 0.04, 0, 0.24, 0.245, 0.015), rb(0.06, 0.06, 0.44, trim, 0, 0.53, -0.02, 0.02, 1, 1, tg, trim),
      B(0.03, 0.03, 0.02, trim, -0.25, 0.1, 0.21), B(0.03, 0.03, 0.02, trim, 0.25, 0.1, 0.21), rb(0.09, 0.08, 0.09, trim, 0, 0.56, -0.06, 0.02));
    // plume (sways)
    const pl = pivot(0, 0.58, -0.07, rb(0.11, 0.16, 0.12, RED, 0, 0.07, 0.02, 0.04, 1.1), rot(rb(0.12, 0.18, 0.14, RED, 0, 0.16, -0.08, 0.045, 1.1), -0.5),
      rot(rb(0.12, 0.18, 0.14, shade(RED, 0.9), 0, 0.18, -0.21, 0.045, 1.05), -1.05), rot(rb(0.11, 0.17, 0.12, shade(RED, 0.82), 0, 0.11, -0.33, 0.04), -1.6), rot(rb(0.1, 0.14, 0.1, 0xe05a3a, 0, 0.0, -0.39, 0.03, 0.5, 0.5), -2.2),
      rot(leaf(0.12, 0.09, 0.03, 0xe05a3a, 0, 0.12, 0.06), -2.6, 0, 0));
    h.add(pl); sway(p, pl, 0.22, 0.08, 2.1);
    // shoulder mantle + long cape with folds and a gold hem
    t.add(rb(0.62 * W, 0.1, 0.36, shade(BL, 0.8), 0, 0.64, -0.03, 0.04), rb(0.08, 0.08, 0.04, trim, -0.2 * W, 0.62, 0.15, 0.02, 1, 1, tg, trim), rb(0.08, 0.08, 0.04, trim, 0.2 * W, 0.62, 0.15, 0.02, 1, 1, tg, trim));
    p.cape = pivot(0, 0.62, -0.17, poly([[-0.33, 0], [0.33, 0], [0.4, -0.98], [-0.4, -0.98]], 0.04, BL, 0, 0, -0.02), poly([[-0.31, 0], [0.31, 0], [0.37, -0.93], [-0.37, -0.93]], 0.02, 0xa82828, 0, 0, 0.012),
      rb(0.06, 0.88, 0.02, shade(BL, 0.78), -0.13, -0.5, -0.045, 0.008, 1.2), rb(0.06, 0.88, 0.02, shade(BL, 0.78), 0.14, -0.5, -0.045, 0.008, 1.2),
      rb(0.82, 0.05, 0.05, trim, 0, -0.98, -0.02, 0.015, 1, 1, tg * 0.5, trim), rot(leaf(0.1, 0.12, 0.035, trim, -0.2, -1.0, -0.02), 0, 0, 0), rot(leaf(0.1, 0.12, 0.035, trim, 0.2, -1.0, -0.02), 0, 0, 0), leaf(0.12, 0.13, 0.035, trim, 0, -1.0, -0.02));
    t.add(p.cape);
    return g;
  },
  rokh(a, aT) { // desert ranger: pointed hood, face scarf with fluttering tails, one-shoulder cloak, quiver
    const H = 0x3c8a8a, HD = shade(H, 0.75), SC = 0xb8482a, WRAP = 0xe6d8b4, LEA = 0x5a4226;
    const g = heroBody({ skin: 0xc8946a, shirt: 0xc8a86a, pants: 0x7a5a36, boot: LEA, cuff: 0xc8a86a, glove: 0x4a3626, hair: 0x1c1410, eye: 0xe0a030, brow: 0.2, mouth: 'none' });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // hood with a back point; dark fringe; face scarf
    h.add(rr(0.57, 0.32, 0.55, H, 0, 0.37, -0.02, 0.12, 0.84, 0.88), rb(0.54, 0.42, 0.14, H, 0, 0.22, -0.2, 0.05), rb(0.06, 0.36, 0.42, H, -0.255, 0.22, -0.01, 0.025), rb(0.06, 0.36, 0.42, H, 0.255, 0.22, -0.01, 0.025),
      rot(rb(0.5, 0.06, 0.06, HD, 0, 0.39, 0.235, 0.02), 0.15), rot(rb(0.18, 0.24, 0.16, H, 0, 0.36, -0.32, 0.05, 0.2, 0.25), -1.45));
    bangs(h, 0x1c1410, [[-0.12, 0.09, 0.09, -0.25, 0.37], [-0.03, 0.11, 0.1, -0.05, 0.37], [0.08, 0.09, 0.09, 0.2, 0.37]], 0.236);
    h.add(rr(0.5, 0.16, 0.46, HD, 0, 0.08, 0.005, 0.07, 1.02, 1.02), rb(0.505, 0.025, 0.465, WRAP, 0, 0.155, 0.005, 0.01), rb(0.05, 0.035, 0.02, shade(HD, 0.8), 0.08, 0.07, 0.233, 0.008), rb(0.04, 0.03, 0.02, shade(HD, 0.8), -0.05, 0.1, 0.233, 0.008));
    if (aT >= 3) h.add(rb(0.3, 0.06, 0.03, a.m, 0, 0.44, 0.27, 0.012), rb(0.07, 0.07, 0.03, a.t, 0, 0.44, 0.285, 0.015, 1, 1, Math.max(a.g, 0.3), a.t));
    // feather tucked in the hood
    h.add(rot(leaf(0.24, 0.08, 0.025, 0xf4f0e0, 0.22, 0.42, -0.12), PI, 0.3, 0.4), rot(leaf(0.08, 0.085, 0.03, 0xd8502a, 0.27, 0.58, -0.15), PI, 0.3, 0.4));
    // tunic: neck scarf, cross strap, belt, pouches
    t.add(rb(0.36, 0.1, 0.34, SC, 0, 0.66, 0, 0.04), rot(rb(0.07, 0.76, 0.035, 0x4a3626, 0, 0.33, 0.145, 0.01), 0, 0, -0.72),
      rb(0.47, 0.07, 0.29, LEA, 0, 0.12, 0, 0.025), rb(0.08, 0.08, 0.03, GOLD, 0, 0.12, 0.15, 0.015), rb(0.12, 0.12, 0.08, 0x6a4a2a, -0.17, 0.05, 0.16, 0.03), rb(0.1, 0.1, 0.07, 0x6a4a2a, 0.19, 0.06, 0.12, 0.03),
      rb(0.64, 0.12, 0.4, H, 0, 0.62, -0.02, 0.05), rb(0.07, 0.07, 0.03, GOLD, 0.16, 0.6, 0.18, 0.02));
    // quiver on the right of the back
    t.add(sg(0.13, 0.42, -0.24, 0, 0, -0.38, rb(0.15, 0.5, 0.15, 0x6a4a2a, 0, 0, 0, 0.04, 1.1, 1.1), rb(0.175, 0.05, 0.175, 0x3a2a1c, 0, 0.24, 0, 0.015), rb(0.17, 0.05, 0.17, 0x3a2a1c, 0, -0.18, 0, 0.015),
      rb(0.03, 0.2, 0.03, 0xc8a86a, -0.035, 0.32, 0.03, 0.008), rb(0.03, 0.22, 0.03, 0xc8a86a, 0.03, 0.33, -0.03, 0.008), rb(0.03, 0.18, 0.03, 0xc8a86a, 0.0, 0.31, 0.0, 0.008),
      rot(leaf(0.1, 0.06, 0.02, 0xf4f0e0, -0.035, 0.38, 0.03), 0, 0, PI), rot(leaf(0.1, 0.06, 0.02, 0xd8502a, 0.03, 0.4, -0.03), 0, 0, PI), rot(leaf(0.1, 0.06, 0.02, 0xf4f0e0, 0, 0.37, 0), 0, PI / 2, PI)));
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.18, 0.18, 0.19, 0x4a3626, 0, -0.42, 0, 0.035, 1.1, 1.1), rb(0.185, 0.03, 0.195, 0xc8a86a, 0, -0.38, 0, 0.01));
    for (const l of [p.legL, p.legR]) l.add(rb(0.215, 0.03, 0.235, 0xc8a86a, 0, -0.36, 0, 0.01), rb(0.215, 0.03, 0.235, 0xc8a86a, 0, -0.3, 0, 0.01));
    // fluttering scarf tails
    const sc = pivot(-0.06, 0.63, -0.17, rot(leaf(0.52, 0.12, 0.03, SC, 0.03, 0, 0), 0, 0, 0.18), rot(leaf(0.4, 0.11, 0.03, shade(SC, 0.82), -0.05, 0, -0.012), 0, 0, -0.12));
    sc.rotation.x = 0.1; t.add(sc); sway(p, sc, 1.1, 0.18, 2.6);
    // one-shoulder cloak with ragged tails
    p.cape = pivot(-0.1, 0.62, -0.16, poly([[-0.2, 0], [0.18, 0], [0.22, -0.55], [0.06, -0.66], [-0.12, -0.6], [-0.24, -0.48]], 0.035, H, 0, 0, -0.02),
      rot(leaf(0.18, 0.11, 0.03, HD, -0.16, -0.48, -0.02), 0, 0, -0.15), rot(leaf(0.16, 0.1, 0.03, HD, 0.15, -0.56, -0.02), 0, 0, 0.1), rb(0.36, 0.035, 0.02, HD, -0.01, -0.06, -0.04, 0.008));
    t.add(p.cape);
    return g;
  },
  ignis(a, aT, hs) { // bombardier: flame-tipped hair, goggles up, leather apron, bandolier of bombs, sparks
    const frame = aT >= 2 ? a.m : 0x6a6a70, RED = 0xc8381c, APR = 0x8a5a36;
    const g = heroBody({ skin: 0xb8845c, shirt: 0x5a2a22, pants: 0x2a2424, boot: 0x1c1818, cuff: 0x5a3a2a, glove: 0x3a3a40, hair: RED, eye: 0xff9a3c, sleeveLen: 0.4, brows: [0.18, -0.12], browLift: 0.015, mouth: 'grin' });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // spiky red hair swept back; the tips burn
    hairBase(h, RED, 0.26, 0.52);
    const sp = [[-0.15, 0.52, 0.12, 0.22, -0.25, 0.4], [0, 0.56, 0.1, 0.26, -0.35, 0], [0.15, 0.52, 0.12, 0.22, -0.25, -0.4], [-0.12, 0.53, -0.06, 0.24, -0.85, 0.3], [0.12, 0.53, -0.06, 0.24, -0.85, -0.3], [0, 0.47, -0.2, 0.24, -1.35, 0]];
    if (!hs) for (const [x, y, z, hh, rx, rz] of sp) h.add(rot(rb(0.16, hh, 0.16, RED, x, y, z, 0.02, 0.25, 0.25), rx, 0, rz));
    bangs(h, RED, [[-0.14, 0.1, 0.1, -0.35, 0.4], [0.0, 0.12, 0.11, 0.05, 0.4], [0.14, 0.09, 0.09, 0.35, 0.4]], 0.236);
    if (!hs) { const fl = pivot(0, 0.5, 0), tipAt = (x, y, z, rx, rz, L) => [x - L * S(rz), y - 0.5 + L * C(rz) * C(rx), z + L * C(rz) * S(rx)];
    for (const [x, y, z, hh, rx, rz] of sp) {
      fl.add(rot(rb(0.085, 0.13, 0.085, 0xff8a2c, ...tipAt(x, y, z, rx, rz, hh / 2 + 0.01), 0.015, 0.25, 0.25, 0.8, 0xff7a2c), rx, 0, rz),
        rot(rb(0.05, 0.09, 0.05, 0xffd040, ...tipAt(x, y, z, rx, rz, hh / 2 + 0.1), 0.01, 0.2, 0.2, 1, 0xffc040), rx, 0, rz));
    }
    h.add(fl); fxPulse(p, fl, 1.3); }
    // goggles pushed up on the forehead, soot smudge
    h.add(rb(0.53, 0.07, 0.5, 0x2a2424, 0, 0.36, 0, 0.03), rb(0.16, 0.13, 0.06, frame, -0.09, 0.38, 0.245, 0.04), rb(0.16, 0.13, 0.06, frame, 0.09, 0.38, 0.245, 0.04),
      rb(0.11, 0.085, 0.02, 0xffb040, -0.09, 0.38, 0.28, 0.02, 1, 1, 0.9, 0xff9a2c), rb(0.11, 0.085, 0.02, 0xffb040, 0.09, 0.38, 0.28, 0.02, 1, 1, 0.9, 0xff9a2c),
      B(0.03, 0.025, 0.02, 0xfff0c0, -0.11, 0.395, 0.292, 0.6), B(0.03, 0.025, 0.02, 0xfff0c0, 0.07, 0.395, 0.292, 0.6), B(0.06, 0.025, 0.02, 0x4a3a34, 0.14, 0.15, 0.22));
    if (aT >= 4) h.add(rb(0.54, 0.035, 0.51, a.t, 0, 0.325, 0, 0.012, 1, 1, a.g, a.t));
    // leather apron with a pocket and a wrench, belt, satchel
    t.add(rb(0.42, 0.44, 0.04, APR, 0, 0.3, 0.14, 0.015, 1.05), rb(0.36, 0.3, 0.04, APR, 0, -0.1, 0.15, 0.015, 1.08), rb(0.14, 0.1, 0.02, 0x6a4028, 0.08, -0.06, 0.175, 0.008),
      rb(0.03, 0.14, 0.02, 0x8d95a2, 0.12, -0.02, 0.19, 0.006), rb(0.06, 0.04, 0.02, 0x8d95a2, 0.12, 0.05, 0.19, 0.008),
      rb(0.5, 0.09, 0.31, 0x1c1818, 0, 0.1, 0, 0.025), rb(0.09, 0.08, 0.03, 0xd8a030, -0.12, 0.1, 0.16, 0.012), rb(0.48, 0.09, 0.34, 0xd8a030, 0, 0.64, 0, 0.035),
      rb(0.28, 0.26, 0.14, 0x6a4a2a, -0.2, 0.02, -0.22, 0.04), rb(0.3, 0.09, 0.15, 0x4a3626, -0.2, 0.13, -0.225, 0.025));
    // bandolier of little bombs across the chest
    t.add(rot(rb(0.07, 0.82, 0.035, 0x4a3626, 0, 0.33, 0.165, 0.01), 0, 0, 0.72));
    for (const u of [-0.2, -0.04, 0.12, 0.27]) {
      const x = -S(0.72) * u, y = 0.33 + C(0.72) * u;
      t.add(rb(0.09, 0.09, 0.09, 0x2a2424, x, y, 0.2, 0.03), rb(0.02, 0.04, 0.02, 0xc8a86a, x, y + 0.06, 0.2, 0.005), B(0.025, 0.025, 0.025, 0xffb040, x, y + 0.09, 0.2, 1));
    }
    // asymmetric shoulder pad, thick gloves
    p.armL.add(rb(0.24, 0.12, 0.25, APR, -0.02, 0.06, 0, 0.05, 0.85, 0.9), rb(0.04, 0.04, 0.02, 0xd8a030, -0.02, 0.06, 0.125, 0.01));
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.19, 0.2, 0.2, 0x3a3a40, 0, -0.55, 0, 0.05, 1.12, 1.1), rb(0.2, 0.05, 0.21, APR, 0, -0.44, 0, 0.015), rb(0.175, 0.07, 0.185, 0x7a3a2c, 0, -0.26, 0, 0.025));
    // sparks drifting around his head
    const spk = pivot(0, 0.5, 0); spk.userData.keep = 1;
    for (let i = 0; i < 3; i++) { const an = i / 3 * PI * 2; spk.add(rot(B(0.04, 0.04, 0.04, i ? 0xffc040 : 0xff7a2c, C(an) * 0.34, 0.05 + i * 0.07, S(an) * 0.34, 1), 0.7, 0.7, 0)); }
    h.add(spk); fxOrbit(p, spk, 'y', 2.4);
    return g;
  },
  luna(a, aT, hs) { // angel girl: glowing halo, white dress, long golden hair (wings come at level 30, like every hero)
    const HAIR = 0xf2d060, HL = 0xfae6a0, WH = 0xfaf8f2, SKY = 0x7ac0f0;
    const g = heroBody({ skin: 0xf6d2b4, shirt: WH, pants: 0xf6d2b4, hips: WH, hair: HAIR, eye: 0x3a7ac8, lash: true, blush: true, brow: -0.12, boot: WH, cuff: GOLD, sleeveLen: 0.3, shoulder: 0xffffff, browC: 0xc8a040 });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // dress: bodice trim, sash, flared two-layer skirt with a gold hem, ribbon bow at the back
    t.add(rb(0.64, 0.4, 0.42, WH, 0, -0.06, 0, 0.06, 0.72, 0.7), rb(0.68, 0.07, 0.46, 0xd8e8ff, 0, -0.27, 0, 0.025, 0.98, 0.98), rb(0.66, 0.035, 0.445, GOLD, 0, -0.245, 0, 0.012),
      rb(0.46, 0.065, 0.3, GOLD, 0, 0.13, 0, 0.02), rb(0.03, 0.3, 0.02, GOLD, 0, -0.08, 0.205, 0.008, 1, 1, 0.2, GOLD),
      rb(0.34, 0.06, 0.3, 0xffffff, 0, 0.64, 0, 0.03), rb(0.08, 0.08, 0.03, 0x7ae0ff, 0, 0.5, 0.15, 0.02, 1, 1, 1), rb(0.26, 0.03, 0.02, GOLD, 0, 0.4, 0.145, 0.008),
      rot(rb(0.14, 0.1, 0.06, SKY, -0.08, 0.13, -0.17, 0.03, 0.6, 1), 0, 0, -0.3), rot(rb(0.14, 0.1, 0.06, SKY, 0.08, 0.13, -0.17, 0.03, 0.6, 1), 0, 0, 0.3), rb(0.06, 0.07, 0.06, shade(SKY, 0.85), 0, 0.13, -0.175, 0.02),
      rot(leaf(0.24, 0.07, 0.025, SKY, -0.03, 0.1, -0.19), 0, 0, -0.18), rot(leaf(0.2, 0.07, 0.025, SKY, 0.03, 0.1, -0.19), 0, 0, 0.2));
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.23, 0.2, 0.24, 0xffffff, 0, -0.06, 0, 0.07), rb(0.2, 0.04, 0.21, GOLD, 0, -0.17, 0, 0.012), rb(0.14, 0.04, 0.15, GOLD, 0, -0.5, 0, 0.012));
    for (const l of [p.legL, p.legR]) l.add(rb(0.04, 0.12, 0.02, GOLD, 0, -0.56, 0.12, 0.008));
    // long golden hair: crown, side locks, bangs, star clip; the long back sways
    hairBase(h, HAIR, 0.34, 0.53);
    if (!hs) h.add(rb(0.075, 0.42, 0.15, HAIR, -0.25, 0.17, 0.08, 0.03, 1.25), rb(0.075, 0.42, 0.15, HAIR, 0.25, 0.17, 0.08, 0.03, 1.25), rb(0.05, 0.3, 0.06, HL, -0.25, 0.16, 0.14, 0.015), rb(0.05, 0.3, 0.06, HL, 0.25, 0.16, 0.14, 0.015));
    bangs(h, HAIR, [[-0.17, 0.13, 0.11, -0.25], [-0.08, 0.16, 0.12, -0.08], [0.02, 0.12, 0.12, 0.05], [0.11, 0.15, 0.11, 0.15], [0.19, 0.11, 0.09, 0.3]]);
    h.add(rot(rb(0.08, 0.08, 0.03, 0xffe680, 0.18, 0.42, 0.245, 0.01, 1, 1, 1), 0, 0, PI / 4), rb(0.04, 0.04, 0.03, 0xffffff, 0.18, 0.42, 0.26, 0.01, 1, 1, 1));
    if (!hs) {
      const hb = pivot(0, 0.32, -0.2, rb(0.5, 0.22, 0.1, HAIR, 0, -0.08, -0.02, 0.04));
      [[-0.19, 0.6, -0.08], [-0.1, 0.7, 0.04], [0, 0.76, -0.04], [0.1, 0.7, 0.05], [0.19, 0.6, 0.1]].forEach(([x, len, rz], i) => hb.add(rot(leaf(len, 0.15, 0.085, i % 2 ? HL : HAIR, x, 0, -0.035 - (i % 2) * 0.02, 0, 0.82), 0, 0, rz)));
      h.add(hb); sway(p, hb, 0.4, 0.06, 1.5);
    }
    // glowing halo: eight bright segments and four sparkles, tilted back
    const hc = 0xffe680, R = 0.18;
    p.halo = pivot(0, 0.67, -0.03);
    for (let i = 0; i < 8; i++) { const an = i / 8 * PI * 2; p.halo.add(rot(rb(0.16, 0.045, 0.05, hc, C(an) * R, 0, S(an) * R, 0.015, 1, 1, 1), 0, PI / 2 - an, 0)); }
    for (let i = 0; i < 4; i++) { const an = (i + 0.5) / 4 * PI * 2; p.halo.add(rot(B(0.035, 0.035, 0.035, 0xffffff, C(an) * (R + 0.05), 0.02, S(an) * (R + 0.05), 1), 0.6, 0.6, 0)); }
    p.halo.rotation.x = -0.22; p.halo.userData.y0 = 0.67; h.add(p.halo);
    // wings are gear (a glowing wing aura: js/wings.js), drawn by wearGear() from level 30
    circlet(p, aT, 0.39);
    p.stride = 0.6;
    return g;
  },
  nerissa(a, aT, hs) { // tidecaller: coral crown, fin ear frills, flowing sea-green robes, wavy blue hair
    const tc = aT >= 3 ? a.m : 0xf6e8c8, HAIR = 0x2a5ac8, HL = 0x4a8ae8, ROBE = 0x2ca89a, RD = 0x1c7a7a, FOAM = 0xe8fbf8, CORAL = 0xff7a6a;
    const g = heroBody({ skin: 0xe8c8a8, shirt: ROBE, pants: 0x1c6a8a, hips: ROBE, hair: HAIR, eye: 0x1c9a9a, lash: true, blush: true, brow: -0.08, boot: 0x165a78, cuff: 0x9be8d8, sleeveLen: 0.35, shoulder: 0x9be8d8, ears: false });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // long robe in two layers with a foam hem, sash with a shell, shawl over the shoulders
    t.add(rb(0.62, 0.62, 0.44, RD, 0, -0.16, 0, 0.07, 0.72, 0.68), rb(0.5, 0.5, 0.36, ROBE, 0, -0.1, 0.035, 0.06, 0.86, 0.85), rb(0.18, 0.5, 0.03, 0x9be8d8, 0, -0.12, 0.2, 0.01, 0.6),
      rb(0.64, 0.04, 0.46, FOAM, 0, -0.455, 0, 0.015));
    for (let i = 0; i < 5; i++) t.add(rb(0.1, 0.05, 0.03, FOAM, -0.24 + i * 0.12, -0.42 + (i % 2) * 0.03, 0.215 - Math.abs(i - 2) * 0.012, 0.015));
    t.add(rb(0.47, 0.07, 0.3, 0x9be8d8, 0, 0.12, 0, 0.025), rot(rb(0.12, 0.12, 0.04, 0xf6e8c8, 0, 0.12, 0.16, 0.03, 0.5), 0, 0, PI), rb(0.03, 0.1, 0.02, 0xe8d0a8, 0, 0.12, 0.183, 0.008),
      rb(0.56, 0.1, 0.34, 0x9be8d8, 0, 0.62, 0, 0.04), rot(leaf(0.24, 0.22, 0.03, 0x9be8d8, 0, 0.6, 0.15), -0.2), rb(0.09, 0.09, 0.03, 0x9be8d8, 0, 0.5, 0.17, 0.02, 1, 1, 0.8));
    // bell sleeves and a shell pauldron
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.25, 0.3, 0.26, ROBE, 0, -0.38, 0, 0.04, 0.66, 0.66), rb(0.26, 0.035, 0.27, FOAM, 0, -0.525, 0, 0.012));
    p.armR.add(rot(rb(0.22, 0.08, 0.26, 0xf6e8c8, 0.02, 0.08, 0, 0.04, 0.6, 0.9), 0, 0, -0.2), rot(rb(0.04, 0.07, 0.27, 0xe8d0a8, 0.02, 0.09, 0, 0.012), 0, 0, -0.2));
    // wavy hair with side locks and a flowing back
    hairBase(h, HAIR, 0.34, 0.53);
    if (!hs) for (const s of [-1, 1]) h.add(rb(0.075, 0.22, 0.15, HAIR, s * 0.255, 0.27, 0.06, 0.03), rb(0.075, 0.2, 0.14, HAIR, s * 0.27, 0.08, 0.08, 0.03), rb(0.07, 0.16, 0.12, HL, s * 0.255, -0.08, 0.07, 0.03, 0.8));
    bangs(h, HAIR, [[-0.18, 0.14, 0.12, -0.5], [-0.08, 0.17, 0.12, -0.4], [0.02, 0.14, 0.12, -0.3], [0.12, 0.1, 0.1, -0.15], [0.19, 0.08, 0.08, 0.1]]);
    const hb = pivot(0, 0.32, -0.2, rb(0.5, 0.24, 0.1, HAIR, 0, -0.09, -0.02, 0.04));
    if (!hs) [[-0.19, 0.72], [-0.1, 0.84], [0, 0.9], [0.1, 0.82], [0.19, 0.7]].forEach(([x, len], i) => {
      const c = i % 2 ? HL : HAIR, w = i % 2 ? -1 : 1, z = -0.035 - (i % 2) * 0.02;
      hb.add(rot(leaf(len * 0.62, 0.15, 0.08, c, x, 0, z, 0, 0.92), 0, 0, w * 0.07), rot(leaf(len * 0.45, 0.13, 0.075, c, x + w * 0.035, -len * 0.56, z - 0.005, 0, 0.75), 0, 0, -w * 0.14));
    });
    if (!hs) { h.add(hb); sway(p, hb, 0.35, 0.07, 1.3, 1); }
    // fin-like ear frills
    for (const s of [-1, 1]) h.add(rot(poly([[0, 0.05], [0, -0.07], [0.15, -0.03], [0.2, 0.09], [0.11, 0.15]], 0.025, 0x9be8d8, s * 0.255, 0.22, 0.02, 0.3), 0, PI / 2 - s * 0.5, 0),
      rot(rb(0.13, 0.02, 0.03, 0x58c6c8, s * 0.275, 0.24, -0.04, 0.005), 0, PI / 2 - s * 0.5, 0.5));
    // coral crown with a pearl
    h.add(rb(0.55, 0.05, 0.53, tc, 0, 0.44, -0.005, 0.02), rb(0.09, 0.09, 0.09, 0xf4fbff, 0, 0.49, 0.26, 0.035, 1, 1, 0.7, 0x9be8d8));
    for (const [x, z, hh, rz] of [[-0.18, 0.2, 0.14, 0.3], [-0.08, 0.25, 0.18, 0.1], [0.08, 0.25, 0.18, -0.1], [0.18, 0.2, 0.14, -0.3], [0, 0.18, 0.22, 0]]) {
      h.add(rot(rb(0.065, hh, 0.065, CORAL, x, 0.46 + hh / 2, z, 0.018, 0.6, 0.6), 0, 0, rz), rot(rb(0.05, 0.1, 0.05, 0xffa090, x - rz * 0.25 + (x >= 0 ? 0.045 : -0.045), 0.47 + hh * 0.6, z, 0.014, 0.55, 0.55), 0, 0, x >= 0 ? -0.75 : 0.75),
        rb(0.045, 0.045, 0.045, 0xffc8b8, x - S(rz) * hh, 0.46 + hh, z, 0.015));
    }
    if (aT >= 5) h.add(rb(0.06, 0.16, 0.05, a.t, 0, 0.62, 0.22, 0.015, 0.4, 1, a.g, a.t));
    p.stride = 0.55;
    return g;
  },
  zia(a, aT, hs) { // crystal mage: tall star hat with a drooping tip, starry robe, white bob, orbiting crystals
    const C2 = aT >= 4 ? a.t : 0x7ae0ff, HAT = 0x4a2c8a, ROBE = 0x3a2a7a, RL = 0x5a3aa8, STAR = 0xfff0a0, HAIR = 0xe8deff, HL = 0xb8a8f0;
    const g = heroBody({ skin: 0xd8a888, shirt: ROBE, pants: 0x2a1a5a, hips: ROBE, hair: HAIR, browC: 0xb8b8d8, eye: 0xc86ae8, lash: true, blush: true, brow: -0.06, boot: 0x3a1c5a, cuff: C2, sleeveLen: 1, shoulder: RL });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // starry robe to the ankles with a glowing hem, high collar, crescent brooch
    t.add(rb(0.64, 0.62, 0.46, ROBE, 0, -0.16, 0, 0.07, 0.7, 0.66), rb(0.66, 0.045, 0.48, C2, 0, -0.455, 0, 0.015, 1, 1, aT >= 4 ? a.g : 0.35, C2),
      rb(0.16, 0.58, 0.03, RL, 0, -0.14, 0.21, 0.01, 0.55), rb(0.47, 0.07, 0.3, C2, 0, 0.12, 0, 0.025),
      rb(0.4, 0.12, 0.32, RL, 0, 0.66, 0, 0.04, 1.15, 1.1), rot(rb(0.1, 0.1, 0.02, STAR, 0, 0.44, 0.15, 0.01, 1, 1, 1), 0, 0, PI / 4), rb(0.06, 0.06, 0.03, ROBE, 0.025, 0.455, 0.158, 0.01));
    const star = (x, y, z, s = 0.035) => t.add(rot(B(s, s, 0.015, STAR, x, y, z, 0.9), 0, 0, PI / 4));
    for (const [x, y] of [[-0.2, -0.3], [0.13, -0.38], [-0.1, -0.05], [0.18, -0.12], [-0.24, 0.0], [0.22, 0.3], [-0.16, 0.5]]) {
      const tt = clamp((y + 0.47) / 0.62, 0, 1), zf = y < 0.15 ? 0.23 * (1 + (0.66 - 1) * tt) + 0.008 : 0.145;
      star(x, y, zf); star(-x * 0.9, y + 0.05, -zf);
    }
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.26, 0.28, 0.27, ROBE, 0, -0.4, 0, 0.04, 0.62, 0.62), rb(0.27, 0.04, 0.28, C2, 0, -0.535, 0, 0.012, 1, 1, 0.3, C2));
    p.armL.add(rot(rb(0.09, 0.2, 0.09, 0xe07cff, -0.03, 0.15, 0, 0.02, 0.3, 0.3, 0.7), 0, 0, 0.35), rot(rb(0.07, 0.14, 0.07, 0x7ae0ff, 0.05, 0.1, 0.06, 0.02, 0.3, 0.3, 0.7), 0.2, 0, -0.1));
    // white bob with blunt bangs
    hairBase(h, HAIR, hs ? 0.3 : 0, 0.53);
    if (!hs) [[-0.19, 0.34, -0.06], [-0.1, 0.38, 0.03], [0, 0.4, 0], [0.1, 0.38, -0.03], [0.19, 0.34, 0.06]].forEach(([x, len, rz], i) => h.add(rot(leaf(len, 0.13, 0.09, i % 2 ? HL : HAIR, x, 0.46, -0.19 - (i % 2) * 0.015, 0, 0.8), 0, 0, rz)));
    if (!hs) for (const s of [-1, 1]) h.add(rb(0.065, 0.3, 0.34, HAIR, s * 0.255, 0.23, -0.03, 0.03, 1.1, 0.9), rot(leaf(0.16, 0.13, 0.07, HAIR, s * 0.25, 0.1, 0.06, 0, 0.6), 0, PI / 2, -0.3), rb(0.07, 0.2, 0.04, HL, s * 0.26, 0.24, -0.15, 0.015));
    h.add(rb(0.4, 0.075, 0.04, HAIR, 0, 0.375, 0.235, 0.015));
    bangs(h, HAIR, [[-0.15, 0.07, 0.09, 0], [-0.05, 0.08, 0.1, 0], [0.05, 0.07, 0.1, 0], [0.15, 0.08, 0.09, 0]], 0.238);
    h.add(rb(0.06, 0.06, 0.04, 0xe07cff, -0.24, 0.05, 0.14, 0.015, 0.3, 0.3, 0.8));
    // tall star hat: brim, cone, band with a crystal; the upper hat bends and sways
    h.add(rot(rb(0.8, 0.04, 0.76, HAT, 0, 0.47, 0, 0.03), -0.06), rb(0.46, 0.28, 0.44, HAT, 0, 0.62, -0.01, 0.06, 0.62, 0.62), rb(0.47, 0.07, 0.45, C2, 0, 0.52, -0.01, 0.02, 0.95, 0.95, aT >= 4 ? a.g : 0.2, C2),
      rb(0.08, 0.08, 0.03, 0x7ae0ff, 0, 0.53, 0.235, 0.015, 0.4, 0.4, 1), B(0.03, 0.03, 0.015, STAR, -0.12, 0.65, 0.17, 0.9), B(0.03, 0.03, 0.015, STAR, 0.1, 0.7, 0.14, 0.9));
    const tip = pivot(0, 0.75, -0.01, rot(rb(0.29, 0.26, 0.28, HAT, 0, 0.12, 0, 0.05, 0.64, 0.64), -0.1), rot(rb(0.19, 0.24, 0.19, HAT, 0, 0.32, -0.04, 0.045, 0.62, 0.62), -0.4),
      rot(rb(0.12, 0.2, 0.12, HAT, 0, 0.45, -0.15, 0.03, 0.4, 0.4), -0.95), B(0.025, 0.025, 0.015, STAR, 0.07, 0.16, 0.115, 0.9), B(0.025, 0.025, 0.015, STAR, -0.05, 0.3, 0.06, 0.9),
      rot(rb(0.13, 0.13, 0.035, 0xffe680, 0, 0.47, -0.3, 0.012, 1, 1, 1), 0, 0, PI / 4), rb(0.06, 0.06, 0.045, 0xffffff, 0, 0.47, -0.3, 0.012, 1, 1, 1));
    h.add(tip); sway(p, tip, 0.3, 0.1, 1.9, 0.5);
    // crystal shards orbiting her
    const orbit = pivot(0, 1.15, 0), bob = pivot(0, 0, 0);
    [[0.62, 0.1, 0xe07cff], [0.62, -0.15, 0x7ae0ff], [0.62, 0.3, 0xb48cff]].forEach(([r, y, c], i) => {
      const an = i / 3 * PI * 2, x = C(an) * r, z = S(an) * r;
      bob.add(rot(rb(0.09, 0.13, 0.09, c, x, y + 0.065, z, 0.015, 0.15, 0.15, 0.75, c), 0.3, an, 0.2), rot(rb(0.09, 0.09, 0.09, c, x, y - 0.045, z, 0.015, 0.15, 0.15, 0.75, c), PI + 0.3, an, 0.2));
    });
    orbit.add(bob); p.rig.add(orbit); fxOrbit(p, orbit, 'y', 0.9); fxBob(p, bob, 0.06, 1.8);
    p.stride = 0.55;
    return g;
  },
  yuki(a, aT, hs) { // frost blade: ninja mask, headband with long tails, high ponytail, long trailing scarf, crossed sheaths
    const plate = aT >= 2 ? a.m : 0xd8f0ff, HAIR = 0x14141c, NAVY = 0x33476e, MASK = 0x1c2438;
    const g = heroBody({ skin: 0xf0d8c0, shirt: NAVY, pants: MASK, boot: 0x14141d, cuff: ICE, glove: MASK, hair: HAIR, eye: 0x66c8fe, lash: true, brow: 0.16, mouth: 'none', browC: 0x14141c });
    const p = g.userData.parts, t = p.torso, h = p.head;
    // hair, mask, headband with a snowflake plate
    hairBase(h, HAIR, 0.3, 0.52);
    h.add(rb(0.07, 0.26, 0.14, HAIR, -0.25, 0.22, 0.08, 0.03, 1.2), rb(0.07, 0.26, 0.14, HAIR, 0.25, 0.22, 0.08, 0.03, 1.2));
    bangs(h, HAIR, [[-0.16, 0.12, 0.1, -0.3], [-0.06, 0.16, 0.11, -0.15], [0.05, 0.12, 0.1, 0.1], [0.15, 0.1, 0.09, 0.3]]);
    h.add(rb(0.5, 0.15, 0.47, MASK, 0, 0.08, 0.005, 0.06, 1.04, 1.04), rb(0.505, 0.025, 0.475, ICE, 0, 0.15, 0.005, 0.01), rb(0.04, 0.05, 0.02, 0x2a3a5a, 0, 0.1, 0.245, 0.008),
      rb(0.55, 0.07, 0.52, ICE, 0, 0.375, 0, 0.025), rb(0.18, 0.1, 0.03, plate, 0, 0.375, 0.27, 0.02),
      rot(B(0.02, 0.075, 0.02, 0x2a6aa8, 0, 0.375, 0.288), 0, 0, 0), rot(B(0.02, 0.075, 0.02, 0x2a6aa8, 0, 0.375, 0.288), 0, 0, PI / 3), rot(B(0.02, 0.075, 0.02, 0x2a6aa8, 0, 0.375, 0.288), 0, 0, -PI / 3));
    if (aT >= 4) h.add(rb(0.06, 0.06, 0.03, a.t, 0, 0.375, 0.29, 0.012, 1, 1, Math.max(a.g, 0.4), a.t));
    // high ponytail + headband tails (sway together)
    const pt = hs ? pivot(0, 0.38, -0.25, rb(0.1, 0.08, 0.06, ICE, 0, 0, 0, 0.02), rot(leaf(0.3, 0.07, 0.02, ICE, -0.05, -0.02, 0), 0.2, 0, -0.15), rot(leaf(0.24, 0.07, 0.02, ICE, 0.05, -0.02, 0), 0.3, 0, 0.18))
      : pivot(0, 0.44, -0.2, rb(0.12, 0.08, 0.12, ICE, 0, 0, -0.03, 0.03), rot(rb(0.14, 0.28, 0.15, HAIR, 0, -0.11, -0.12, 0.05, 1.2, 1.1), 0.6), rot(rb(0.12, 0.28, 0.12, HAIR, 0, -0.33, -0.2, 0.045, 1.1, 1.1), 0.25),
        rot(leaf(0.18, 0.11, 0.09, HAIR, 0, -0.45, -0.23), 0.1), rot(leaf(0.3, 0.07, 0.02, ICE, -0.05, -0.04, 0.03), 0.2, 0, -0.15), rot(leaf(0.24, 0.07, 0.02, ICE, 0.05, -0.04, 0.03), 0.3, 0, 0.18));
    h.add(pt); sway(p, pt, 0.55, 0.1, 2.2);
    // gi with an ice sash, tassets, crossed sheaths on the back
    t.add(rot(rb(0.05, 0.42, 0.03, 0x3a4a6e, 0.05, 0.42, 0.142, 0.01), 0, 0, -0.35), rot(rb(0.05, 0.42, 0.03, 0x3a4a6e, -0.05, 0.42, 0.142, 0.01), 0, 0, 0.35),
      rb(0.47, 0.08, 0.3, ICE, 0, 0.12, 0, 0.025), rb(0.08, 0.08, 0.04, 0xd8f0ff, -0.15, 0.12, 0.15, 0.02), rot(leaf(0.22, 0.06, 0.02, ICE, -0.17, 0.09, 0.165), 0, 0, -0.15),
      rot(rb(0.16, 0.2, 0.03, NAVY, -0.12, -0.04, 0.145, 0.012), 0.12, 0, 0.06), rot(rb(0.16, 0.2, 0.03, NAVY, 0.12, -0.04, 0.145, 0.012), 0.12, 0, -0.06));
    for (const s of [-1, 1]) t.add(sg(0, 0.38, -0.17, 0, 0, s * 0.62, rb(0.07, 0.42, 0.045, 0x1c1c28, 0, -0.04, 0, 0.015), rb(0.08, 0.05, 0.05, ICE, 0, -0.26, 0, 0.012), rb(0.08, 0.04, 0.055, 0x8d95a2, 0, 0.18, 0, 0.01),
      rb(0.045, 0.12, 0.04, 0x3a4a6e, 0, 0.26, 0, 0.012), rb(0.06, 0.05, 0.05, ICE, 0, 0.34, 0, 0.015)));
    // forearm and shin guards
    for (const ar of [p.armL, p.armR]) ar.add(rb(0.17, 0.2, 0.18, 0x4a5a7e, 0, -0.42, 0, 0.035, 1.1, 1.1), rb(0.12, 0.16, 0.03, plate, 0, -0.42, 0.095, 0.01));
    for (const l of [p.legL, p.legR]) l.add(rb(0.12, 0.2, 0.03, plate, 0, -0.35, 0.12, 0.01), rb(0.215, 0.03, 0.235, 0x3a4a6e, 0, -0.42, 0, 0.01));
    // long trailing scarf: a wrap at the neck and a two-jointed tail
    t.add(rb(0.4, 0.13, 0.36, ICE, 0, 0.665, 0, 0.05), rb(0.405, 0.03, 0.365, 0xd8f0ff, 0, 0.62, 0, 0.012));
    const tail2 = pivot(0, -0.5, 0, rb(0.15, 0.44, 0.035, ICE, 0, -0.22, 0, 0.012, 0.85), rb(0.16, 0.035, 0.04, 0xd8f0ff, 0, -0.36, 0, 0.01), rot(leaf(0.12, 0.08, 0.03, ICE, -0.035, -0.44, 0), 0, 0, -0.2), rot(leaf(0.15, 0.08, 0.03, ICE, 0.035, -0.44, 0), 0, 0, 0.2));
    const tail = pivot(0.14, 0.64, -0.17, rb(0.16, 0.52, 0.035, ICE, 0, -0.25, 0, 0.012, 1.05), rb(0.165, 0.035, 0.04, 0xd8f0ff, 0, -0.1, 0, 0.01), tail2);
    tail.position.set(0.17, 0.66, -0.14); tail.rotation.set(0.12, 0, 0.32); tail2.rotation.set(0.1, 0, 0.18); t.add(tail, rot(leaf(0.3, 0.13, 0.03, ICE, -0.15, 0.63, 0.15), -0.15, 0, -0.3), rot(rb(0.14, 0.03, 0.035, 0xd8f0ff, -0.21, 0.44, 0.13, 0.008), 0, 0, -0.3));
    sway(p, tail, 0.9, 0.12, 2.0); sway(p, tail2, 0.7, 0.2, 2.0, 1.2);
    return g;
  },
};

// ---- weapons.  K = build context; each returns { f: focus [x,y,z,w,h,d,axis], up, style } ----
function weaponCtx(key, T, E, elem) {
  const pal = WT[T], glowC = elem ? ELEM_COLORS[elem] : (pal.gl || HGLOW[key]), gem = elem ? EGEM[elem] : (pal.gl || HGLOW[key]);
  const eM = [0, 0.1, 0.2, 0.32][E], em = T >= 5 ? Math.max(eM, 0.3) : eM, ec = E && T < 5 ? glowC : (pal.gl || glowC), eI = [0, 0.4, 0.7, 1][E];
  return {
    T, E, pal, glow: glowC, gem, s: 1 + (E >= 2 ? 0.2 : 0) + (E >= 3 ? 0.1 : 0), gemOn: T >= 3 || E >= 2,
    M: (a, b, c, x, y, z) => B(a, b, c, pal.m, x, y, z, em, ec),
    D: (a, b, c, x, y, z) => B(a, b, c, pal.d, x, y, z),
    H: (a, b, c, x, y, z) => B(a, b, c, pal.h, x, y, z),
    R: (a, b, c, x, y, z) => B(a, b, c, pal.t, x, y, z, eM * 0.6, glowC),
    // rune: glowing inlay that appears at +3 and thickens at +6 / +9 (dims are the +3 size; g = which axes grow)
    N: (a, b, c, x, y, z, g = 'xyz') => { const k = E >= 3 ? 1.9 : E >= 2 ? 1.5 : 1; return B(g.includes('x') ? a * k : a, g.includes('y') ? b * k : b, g.includes('z') ? c * k : c, glowC, x, y, z, 1); },
    G: (a, b, c, x, y, z) => B(a, b, c, gem, x, y, z, 1),
    I: (a, b, c, x, y, z) => (T >= 5 ? B(a, b, c, pal.gl, x, y, z, Math.max(pal.gi, eI)) : B(a, b, c, pal.t, x, y, z, Math.max(eI, 0.15), glowC)),
  };
}
// straight blade along +Z (sword, daggers)
function blade(w, K, z0, bl, bw, th) {
  const { T, M, D, I } = K;
  w.add(M(bw, th, bl, 0, 0, z0 + bl / 2));
  if (K.E) w.add(K.N(bw * 0.24, th + 0.03, bl * 0.62, 0, 0, z0 + bl * 0.42, 'x'));
  if (T >= 1) w.add(M(bw * 0.6, th, 0.12, 0, 0, z0 + bl + 0.05));
  if (T >= 2 && T < 5) w.add(D(bw * 0.3, th + 0.012, bl * 0.7, 0, 0, z0 + bl * 0.4));
  if (T >= 5) w.add(I(bw * 0.36, th + 0.016, bl * 0.9, 0, 0, z0 + bl * 0.48));
  if (T >= 6) for (let i = 0; i < 3; i++) { const z = z0 + bl * (0.25 + i * 0.25); w.add(I(0.05, th, 0.09, -bw / 2 - 0.02, 0, z), I(0.05, th, 0.09, bw / 2 + 0.02, 0, z + 0.06)); }
  if (T >= 7) w.add(M(bw * 0.34, th, 0.22, -bw * 0.38, 0, z0 + bl + 0.12), M(bw * 0.34, th, 0.22, bw * 0.38, 0, z0 + bl + 0.12));
  if (T >= 8) w.add(I(bw + 0.22, th, 0.07, 0, 0, z0 + bl * 0.72), I(0.07, th + 0.02, 0.24, 0, 0, z0 + bl * 0.72));
}
const WEAPON = {
  leo(K, p) { // pickaxe
    const { T, M, D, H, R, G, I, s } = K, L = 0.9 + 0.03 * T, z1 = L - 0.2, hw = 0.56 + 0.05 * T, th = 0.09 + 0.006 * T;
    const w = hold(p.armR, H(0.06, 0.06, L, 0, 0, L / 2 - 0.08), M(hw, th, th, 0, 0, z1), M(0.1, th, th, -hw / 2 - 0.03, -0.05, z1), M(0.1, th, th, hw / 2 + 0.03, -0.05, z1));
    if (T >= 1) w.add(D(0.13, 0.13, 0.15, 0, 0, z1));
    if (K.E) w.add(K.N(hw * 0.74, th + 0.03, 0.03, 0, 0, z1, 'z'), K.N(0.075, 0.075, 0.1, 0, 0, z1 - 0.27, 'z'));
    if (T >= 2) w.add(M(0.08, th * 0.8, th * 0.8, -hw / 2 - 0.1, -0.11, z1), M(0.08, th * 0.8, th * 0.8, hw / 2 + 0.1, -0.11, z1), D(0.09, 0.09, 0.08, 0, 0, -0.1));
    if (T >= 3) w.add(R(0.075, 0.075, 0.24, 0, 0, 0.07));
    if (K.gemOn) w.add(G(0.1 * s, 0.1 * s, 0.1 * s, 0, 0.065 + 0.05 * s, z1));
    else w.add(rot(G(0.065, 0.065, 0.065, 0, 0.09, z1), 0, PI / 4, 0), B(0.11, 0.03, 0.11, K.pal.d, 0, 0.06, z1));
    if (T >= 4) w.add(M(0.08, 0.08, 0.22, 0, 0, z1 + 0.16), R(0.07, th + 0.03, th + 0.03, -hw * 0.3, 0, z1), R(0.07, th + 0.03, th + 0.03, hw * 0.3, 0, z1));
    if (T >= 5) w.add(rot(I(0.08, 0.16, 0.08, -hw / 2 - 0.15, -0.2, z1), 0, 0, -0.5), rot(I(0.08, 0.16, 0.08, hw / 2 + 0.15, -0.2, z1), 0, 0, 0.5));
    if (T >= 6) w.add(I(hw * 0.8, 0.035, th + 0.03, 0, 0, z1), I(0.05, 0.05, 0.12, 0, 0, z1 + 0.3));
    if (T >= 7) w.add(M(hw * 0.55, th * 0.8, th * 0.8, 0, 0, z1 - 0.18), I(0.08, 0.1, 0.08, -hw * 0.3, 0, z1 - 0.18), I(0.08, 0.1, 0.08, hw * 0.3, 0, z1 - 0.18));
    if (T >= 8) w.add(M(0.07, 0.24, 0.07, 0, 0.2, z1), I(0.22, 0.06, 0.06, 0, 0.26, z1), I(0.06, 0.06, 0.2, 0, 0.26, z1));
    w.rotation.x = -0.5;
    return { w, f: [0, -0.03, z1, hw + 0.3, 0.34, 0.3, 'x'], up: -PI / 2, style: 0 };
  },
  kael(K, p) { // sword + shield
    const { T, M, D, H, R, G, I, s } = K, gw = 0.3 + 0.03 * T, bl = 0.8 + 0.06 * T, bw = 0.1 + 0.01 * T;
    const w = hold(p.armR, H(0.08, 0.08, 0.2, 0, 0, 0.06), (T >= 2 ? R : D)(gw, 0.08, 0.06, 0, 0, 0.18));
    blade(w, K, 0.21, bl, bw, 0.05);
    if (T >= 1) w.add(D(0.1, 0.1, 0.08, 0, 0, -0.07));
    if (T >= 2) w.add(R(0.06, 0.08, 0.12, -gw / 2, 0, 0.23), R(0.06, 0.08, 0.12, gw / 2, 0, 0.23));
    if (K.gemOn) w.add(G(0.09 * s, 0.11 * s, 0.08, 0, 0, 0.18));
    if (T >= 4) w.add(R(0.1, 0.1, 0.07, -gw / 2 - 0.05, 0, 0.14), R(0.1, 0.1, 0.07, gw / 2 + 0.05, 0, 0.14), M(bw + 0.08, 0.05, 0.14, 0, 0, 0.29));
    w.rotation.x = -0.4;
    // shield on the other arm
    const sh = 0.6 + 0.03 * T, sd = 0.5 + 0.025 * T, x = -0.14;
    const o = pivot(0, -0.4, 0.06, B(0.07, sh, sd, 0x3a5aa8, x, 0, 0), M(0.09, 0.06, sd + 0.04, x, sh / 2, 0), M(0.09, 0.06, sd + 0.04, x, -sh / 2, 0), R(0.04, 0.26, 0.24, x - 0.045, 0, 0));
    if (T >= 2) o.add(M(0.09, sh, 0.06, x, 0, sd / 2), M(0.09, sh, 0.06, x, 0, -sd / 2));
    if (K.E) o.add(K.N(0.03, sh * 0.74, 0.04, x - 0.03, 0, 0, 'z'), K.N(0.03, 0.04, sd * 0.74, x - 0.03, 0, 0, 'y'));
    o.add(rot(poly([[-0.13, 0], [0.13, 0], [0.02, 0.17]], 0.02, T >= 4 ? K.pal.t : GOLD, x - 0.074, -0.14, -0.02), 0, PI / 2, 0), rot(poly([[-0.08, 0], [0.09, 0], [0, 0.11]], 0.02, T >= 4 ? K.pal.d : 0xc89a20, x - 0.077, -0.14, 0.09), 0, PI / 2, 0),
      rot(poly([[-0.04, 0], [0.04, 0], [0, 0.05]], 0.02, 0xffffff, x - 0.08, 0.0, -0.035), 0, PI / 2, 0));
    if (K.gemOn) o.add(G(0.04, 0.1 * s, 0.1 * s, x - 0.07, 0.13, 0.08));
    if (T >= 4) o.add(M(0.08, 0.16, sd * 0.5, x, -sh / 2 - 0.08, 0), R(0.03, 0.05, sd * 0.8, x - 0.04, sh * 0.3, 0));
    if (T >= 5) o.add(I(0.03, sh * 0.8, 0.05, x - 0.04, 0, sd * 0.3), I(0.03, sh * 0.8, 0.05, x - 0.04, 0, -sd * 0.3));
    if (T >= 7) o.add(M(0.08, 0.12, 0.12, x, sh / 2 + 0.07, sd / 2 - 0.04), M(0.08, 0.12, 0.12, x, sh / 2 + 0.07, -sd / 2 + 0.04));
    if (T >= 8) o.add(I(0.03, 0.44, 0.07, x - 0.075, 0, 0), I(0.03, 0.07, 0.44, x - 0.075, 0, 0));
    p.armL.add(o); p.offhand = o;
    return { w, f: [0, 0, 0.21 + bl / 2, bw + 0.16, 0.2, bl + 0.14, 'z'], up: -PI / 2, style: 0 };
  },
  rokh(K, p) { // longbow (YZ plane, belly forward, string towards the archer)
    const { T, M, H, R, G, I, s, E } = K, hl = (0.9 + 0.07 * T) / 2, y0 = 0.1, lw = 0.08 + 0.004 * T, la = hl * 0.42, lb = hl * 0.34, lc = hl * 0.3;
    const L = (a, b, c, x, y, z) => (T < 2 ? B(a, b, c, 0x7a5a36, x, y, z) : M(a, b, c, x, y, z));
    const w = hold(p.armR, H(lw + 0.02, 0.26, 0.085, 0, y0, 0.26)), ey = 0.11 + la + lb + lc, ez = 0.07;
    for (const d of [-1, 1]) {
      w.add(L(lw, la + 0.02, 0.06, 0, y0 + d * (0.11 + la / 2), 0.23), L(lw, lb + 0.05, 0.06, 0, y0 + d * (0.11 + la + lb / 2), 0.16), L(lw * 0.8, lc + 0.05, 0.055, 0, y0 + d * (0.11 + la + lb + lc / 2), ez));
      if (T >= 1) w.add(M(lw + 0.02, 0.06, 0.075, 0, y0 + d * ey, ez));
      if (T >= 3) w.add(M(lw * 0.8, 0.06, 0.13, 0, y0 + d * (ey + 0.03), ez + 0.07));
      if (E) w.add(K.N(lw + 0.02, 0.05, 0.075, 0, y0 + d * (0.11 + la * 0.55), 0.23, 'y'));
      if (T >= 4) w.add(R(0.05, 0.05, 0.2, 0, y0 + d * (0.11 + la), 0.32), R(0.22, 0.05, 0.05, 0, y0 + d * 0.16, 0.26));
      if (T >= 5) w.add(I(0.03, la * 0.9, 0.04, 0, y0 + d * (0.11 + la / 2), 0.265));
      if (T >= 6) w.add(I(0.1, 0.14, 0.09, 0, y0 + d * (ey + 0.1), ez + (T >= 3 ? 0.1 : 0)));
      if (T >= 7) w.add(M(0.04, la + lb, 0.05, -lw / 2 - 0.05, y0 + d * (0.11 + (la + lb) / 2), 0.2), M(0.04, la + lb, 0.05, lw / 2 + 0.05, y0 + d * (0.11 + (la + lb) / 2), 0.2));
      if (T >= 8) w.add(I(0.36, 0.06, 0.05, 0, y0 + d * (0.11 + la), 0.24), B(0.14, 0.2, 0.04, 0xffffff, -0.14, y0 + d * 0.3, 0.2), B(0.14, 0.2, 0.04, 0xffffff, 0.14, y0 + d * 0.3, 0.2));
    }
    w.add(E || T >= 5 ? I(0.024, ey * 2, 0.024, 0, y0, ez - 0.035) : B(0.02, ey * 2, 0.02, 0xf0f0e0, 0, y0, ez - 0.035));
    if (T >= 2) w.add(B(0.03, 0.03, 0.62, 0xc8a86a, 0, y0, 0.34), M(0.06, 0.06, 0.1, 0, y0, 0.68), R(0.02, 0.09, 0.1, 0, y0, 0.08));
    if (K.gemOn) w.add(G(0.09 * s, 0.09 * s, 0.05, 0, y0 + 0.07, 0.315));
    if (T >= 8) w.add(I(0.06, 0.06, 0.16, 0, y0, 0.78));
    return { w, f: [0, y0, 0.16, 0.3, ey * 2 + 0.2, 0.36, 'y'], up: 0, style: 2 };
  },
  ignis(K, p) { // fire bomb in hand + spare bombs on the belt
    const { T, M, D, R, G, I, s, E } = K, b = 0.24 + 0.014 * T, y = -0.06, z = 0.1, top = y + b / 2;
    const body = T >= 8 ? K.pal.m : T >= 5 ? K.pal.d : 0x2a2424, spark = E || K.T >= 5 ? K.glow : 0xffb040;
    const w = hold(p.armR, B(b, b, b, body, 0, y, z), M(b + 0.03, 0.06, b + 0.03, 0, y, z), B(0.05, 0.1, 0.05, 0xc8a86a, 0, top + 0.07, z), B(0.08 * s, 0.08 * s, 0.08 * s, spark, 0, top + 0.15, z, 1));
    if (T >= 1) w.add(M(0.06, b + 0.03, b + 0.03, 0, y, z));
    if (E) w.add(K.N(b + 0.045, 0.03, b + 0.045, 0, y + b * 0.3, z, 'y'), K.N(b + 0.045, 0.03, b + 0.045, 0, y - b * 0.3, z, 'y'));
    if (T >= 2) w.add(M(0.13, 0.05, 0.13, 0, top + 0.02, z), D(0.06, 0.06, 0.03, -b * 0.28, y + b * 0.28, z + b / 2), D(0.06, 0.06, 0.03, b * 0.28, y - b * 0.28, z + b / 2));
    if (K.gemOn) w.add(G(0.1 * s, 0.1 * s, 0.03, 0, y, z + b / 2 + 0.02));
    if (T >= 4) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) w.add(R(0.06, 0.1, 0.06, sx * b * 0.4, top + 0.03, z + sz * b * 0.4));
    if (T >= 5) w.add(I(b + 0.025, 0.1, 0.1, 0, y + b * 0.02, z), I(0.1, 0.1, b + 0.025, 0, y - b * 0.25, z));
    if (T >= 6) w.add(rot(I(b + 0.02, 0.035, b * 0.7, 0, y + b * 0.3, z), 0, 0.6, 0), rot(I(b * 0.7, 0.035, b + 0.02, 0, y - b * 0.34, z), 0, 0.5, 0));
    if (T >= 7) w.add(rot(M(b + 0.24, 0.035, 0.06, 0, y, z), 0, 0, 0.5), rot(M(0.06, 0.035, b + 0.24, 0, y, z), 0.5, 0, 0));
    if (T >= 8) w.add(I(0.09, 0.09, 0.09, -b / 2 - 0.05, y, z), I(0.09, 0.09, 0.09, b / 2 + 0.05, y, z), I(0.09, 0.09, 0.09, 0, y - b / 2 - 0.05, z), I(0.09, 0.09, 0.09, 0, y, z - b / 2 - 0.05), I(0.09, 0.09, 0.09, 0, y, z + b / 2 + 0.07));
    // bandolier: the tier shows on the hero even with the hand out of view
    const t = p.torso, bb = (x) => t.add(rb(0.13, 0.13, 0.13, body, x, 0.02, 0.2, 0.04), M(0.14, 0.04, 0.14, x, 0.02, 0.2), B(0.035, 0.05, 0.035, spark, x, 0.11, 0.2, 1));
    bb(-0.2); bb(0.2); if (T >= 3) bb(0); if (T >= 6) t.add(rb(0.13, 0.12, 0.1, body, 0.14, 0.22, -0.19, 0.035), B(0.04, 0.05, 0.04, spark, 0.14, 0.31, -0.19, 1));
    return { w, f: [0, y, z, b + 0.16, b + 0.16, b + 0.16, 'y'], up: null, style: 0 };
  },
  luna(K, p) { // star staff
    const { T, M, D, H, R, G, I, s } = K, L = 1.5 + 0.03 * T, top = 0.3 + L / 2, gs = (0.15 + 0.012 * T) * s, gy = top + 0.07 + gs / 2;
    const w = hold(p.armR, H(0.06, L, 0.06, 0, 0.3, 0), M(0.2, 0.06, 0.2, 0, top, 0), G(gs, gs, gs, 0, gy, 0));
    if (T >= 1) w.add(M(0.05, 0.2, 0.05, -gs / 2 - 0.05, gy - 0.02, 0), M(0.05, 0.2, 0.05, gs / 2 + 0.05, gy - 0.02, 0));
    if (K.E) w.add(K.N(0.075, 0.05, 0.075, 0, top - 0.32, 0, 'y'), K.N(0.075, 0.05, 0.075, 0, top - 0.5, 0, 'y'));
    if (T >= 2) w.add(M(0.09, 0.08, 0.09, 0, top - 0.18, 0), D(0.08, 0.08, 0.08, 0, 0.3 - L / 2, 0));
    if (T >= 3) { // star points
      const P = T >= 5 ? I : M, a = gs / 2 + 0.1;
      w.add(P(0.07, 0.18, 0.06, 0, gy + a, 0), P(0.18, 0.07, 0.06, -a - 0.03, gy, 0), P(0.18, 0.07, 0.06, a + 0.03, gy, 0), R(0.075, 0.075, 0.3, 0, 0.3, 0));
    }
    if (T >= 4) w.add(rot(R(gs + 0.14, gs + 0.14, 0.04, 0, gy, 0), 0, 0, PI / 4), R(0.12, 0.05, 0.12, 0, top - 0.06, 0));
    if (T >= 6) w.add(rot(I(0.05, gs + 0.5, 0.04, 0, gy, 0), 0, 0, PI / 4), rot(I(0.05, gs + 0.5, 0.04, 0, gy, 0), 0, 0, -PI / 4));
    if (T >= 7) { const r = gs / 2 + 0.2, ring = pivot(0, gy, 0, M(r * 2 + 0.04, 0.04, 0.04, 0, r, 0), M(r * 2 + 0.04, 0.04, 0.04, 0, -r, 0), M(0.04, r * 2, 0.04, -r, 0, 0), M(0.04, r * 2, 0.04, r, 0, 0)); ring.rotation.z = PI / 4; w.add(ring); }
    if (T >= 8) w.add(B(0.22, 0.14, 0.04, 0xffffff, -0.2, top - 0.02, 0), B(0.22, 0.14, 0.04, 0xffffff, 0.2, top - 0.02, 0), B(0.14, 0.1, 0.04, 0xe2eaff, -0.36, top + 0.03, 0), B(0.14, 0.1, 0.04, 0xe2eaff, 0.36, top + 0.03, 0), I(0.08, 0.08, 0.08, 0, gy + gs / 2 + 0.3, 0));
    return { w, f: [0, gy, 0, gs + 0.36, gs + 0.36, 0.26, 'y'], up: 0, style: 1 };
  },
  nerissa(K, p) { // trident
    const { T, M, D, H, R, G, I, s } = K, L = 1.8 + 0.03 * T, y0 = 0.3 + L / 2 - 0.1, pw = 0.18 + 0.012 * T, pm = 0.4 + 0.03 * T, ps = 0.3 + 0.03 * T;
    const w = hold(p.armR, H(0.06, L, 0.06, 0, 0.3, 0), M(pw * 2 + 0.06, 0.06, 0.06, 0, y0, 0), M(0.06, pm, 0.06, 0, y0 + pm / 2, 0), M(0.06, ps, 0.06, -pw, y0 + ps / 2, 0), M(0.06, ps, 0.06, pw, y0 + ps / 2, 0));
    if (T >= 1) w.add(M(0.04, 0.09, 0.04, 0, y0 + pm + 0.04, 0), M(0.04, 0.09, 0.04, -pw, y0 + ps + 0.04, 0), M(0.04, 0.09, 0.04, pw, y0 + ps + 0.04, 0));
    if (T >= 2) w.add(M(0.09, 0.05, 0.05, -pw - 0.06, y0 + ps - 0.06, 0), M(0.09, 0.05, 0.05, pw + 0.06, y0 + ps - 0.06, 0), D(0.08, 0.1, 0.08, 0, 0.3 - L / 2, 0));
    if (T >= 3) w.add(R(0.28, 0.05, 0.09, 0, y0 - 0.1, 0), R(0.075, 0.3, 0.075, 0, 0.3, 0));
    if (K.E) w.add(K.N(0.075, 0.05, 0.075, 0, y0 - 0.3, 0, 'y'), K.N(0.025, pm * 0.7, 0.085, 0, y0 + pm * 0.5, 0, 'x'));
    if (K.gemOn) w.add(G(0.11 * s, 0.11 * s, 0.1 * s, 0, y0, 0));
    w.add(rr(0.13, 0.13, 0.13, 0xf4fbff, 0, y0 - 0.16, 0, 0.05, 1, 1, 0.75, 0x9be8d8), M(0.045, 0.12, 0.045, -0.08, y0 - 0.13, 0), M(0.045, 0.12, 0.045, 0.08, y0 - 0.13, 0), M(0.12, 0.04, 0.06, 0, y0 - 0.235, 0));
    if (T >= 4) w.add(R(0.05, 0.22, 0.05, -pw - 0.12, y0 + 0.06, 0), R(0.05, 0.22, 0.05, pw + 0.12, y0 + 0.06, 0), R(0.14, 0.05, 0.05, -pw - 0.07, y0 - 0.04, 0), R(0.14, 0.05, 0.05, pw + 0.07, y0 - 0.04, 0));
    if (T >= 5) w.add(I(0.03, pm * 0.8, 0.075, 0, y0 + pm * 0.5, 0), I(0.03, ps * 0.8, 0.075, -pw, y0 + ps * 0.5, 0), I(0.03, ps * 0.8, 0.075, pw, y0 + ps * 0.5, 0));
    if (T >= 6) w.add(I(0.08, 0.12, 0.08, 0, y0 + pm + 0.1, 0), I(0.07, 0.1, 0.07, -pw, y0 + ps + 0.09, 0), I(0.07, 0.1, 0.07, pw, y0 + ps + 0.09, 0));
    if (T >= 7) w.add(M(0.5, 0.05, 0.05, 0, y0 - 0.24, 0), I(0.07, 0.12, 0.06, -0.26, y0 - 0.2, 0), I(0.07, 0.12, 0.06, 0.26, y0 - 0.2, 0), M(0.05, 0.16, 0.05, 0, 0.3 - L / 2 - 0.1, 0));
    if (T >= 8) w.add(B(0.03, 0.3, 0.22, 0x9fd8ff, 0, y0 - 0.5, -0.14, 0.4), I(0.12, 0.04, 0.12, 0, y0 - 0.34, 0), I(0.06, 0.06, 0.06, 0, y0 + pm + 0.24, 0));
    return { w, f: [0, y0 + 0.22, 0, pw * 2 + 0.34, pm + 0.3, 0.26, 'y'], up: 0, style: 1 };
  },
  zia(K, p) { // floating prism orb with rings and satellite shards
    const { T, M, R, I } = K, s = (0.2 + 0.016 * T) * K.s, r = s * 0.78 + 0.05;
    const core = pivot(0, 0, 0, rot(B(s, s, s, K.glow, 0, 0, 0, 0.9), 0.62, 0.78, 0), B(s * 0.55, s * 0.55, s * 0.55, 0xffffff, 0, 0, 0, 1));
    const orb = pivot(0, -0.12, 0.2, core);
    const w = hold(p.armR, orb);
    fxBob(p, orb, 0.035, 2.4); fxOrbit(p, core, 'y', 1.2);
    if (K.E) orb.add(K.N(0.2, 0.025, 0.2, 0, -r - 0.065, 0, 'xz'));
    orb.add(M(0.16, 0.04, 0.16, 0, -r - 0.03, 0), M(0.04, 0.12, 0.04, -0.09, -r + 0.02, 0), M(0.04, 0.12, 0.04, 0.09, -r + 0.02, 0));
    const ring = (a) => pivot(0, 0, 0, a(r * 2 + 0.04, 0.035, 0.035, 0, 0, r), a(r * 2 + 0.04, 0.035, 0.035, 0, 0, -r), a(0.035, 0.035, r * 2, r, 0, 0), a(0.035, 0.035, r * 2, -r, 0, 0));
    if (T >= 1) { const g1 = ring(M); if (T >= 3) g1.add(R(0.07, 0.07, 0.07, r, 0, r), R(0.07, 0.07, 0.07, -r, 0, -r), R(0.07, 0.07, 0.07, r, 0, -r), R(0.07, 0.07, 0.07, -r, 0, r)); orb.add(g1); fxOrbit(p, g1, 'y', -1.6); }
    if (T >= 2) { const g2 = ring(M); g2.rotation.x = PI / 2; const h = pivot(0, 0, 0, g2); orb.add(h); fxOrbit(p, h, 'y', 0.9, 0.8); }
    if (T >= 4) orb.add(M(0.06, 0.14, 0.06, 0, r + 0.09, 0), R(0.1, 0.04, 0.1, 0, r + 0.02, 0));
    if (T >= 5) {
      const n = T >= 6 ? 4 : 2, sat = pivot(0, 0, 0);
      for (let i = 0; i < n; i++) { const a = i / n * PI * 2; sat.add(rot(I(0.07, 0.14, 0.07, C(a) * (r + 0.16), (i % 2 ? 0.06 : -0.06), S(a) * (r + 0.16)), 0.4, a, 0.3)); }
      orb.add(sat); fxOrbit(p, sat, 'y', 2.2);
    }
    if (T >= 7) for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) orb.add(M(0.1, 0.1, 0.05, sx * (r + 0.05), sy * (r + 0.05), -0.02));
    if (T >= 8) orb.add(I(0.05, 0.2, 0.05, 0, r + 0.26, 0), I(0.16, 0.05, 0.05, 0, r + 0.26, 0), I(0.05, 0.14, 0.05, 0, -r - 0.16, 0));
    return { w, f: [0, -0.12, 0.2, s * 1.5, s * 1.5, s * 1.5, 'y'], up: null, style: 4 };
  },
  yuki(K, p) { // twin daggers
    const { T, D, H, R, G, I, s } = K, bl = 0.5 + 0.045 * T, bw = 0.08 + 0.006 * T;
    const one = (arm, sx) => {
      const w = hold(arm, H(0.07, 0.07, 0.15, 0, 0, 0.04));
      blade(w, K, 0.13, bl, bw, 0.04);
      if (T >= 1) w.add((T >= 3 ? R : D)(0.17 + 0.012 * T, 0.06, 0.04, 0, 0, 0.12));
      if (K.gemOn) w.add(G(0.075 * s, 0.075 * s, 0.07 * s, 0, 0, -0.06));
      if (T >= 4) w.add(R(0.05, 0.05, 0.1, sx * (0.1 + 0.006 * T), 0, 0.16), K.M(bw * 0.5, 0.04, 0.12, sx * bw * 0.3, 0, 0.13 + bl + 0.13));
      if (T >= 6) w.add(I(0.05, 0.04, 0.12, -sx * (bw / 2 + 0.03), 0, 0.26));
      w.rotation.x = -0.3; w.userData.rx = -0.3;
      return w;
    };
    const w = one(p.armR, 1); p.offhand = one(p.armL, -1);
    return { w, f: [0, 0, 0.13 + bl / 2, bw + 0.14, 0.18, bl + 0.14, 'z'], up: -PI / 2, style: 3 };
  },
};
// enhancement extras: glow shell at +6, orbiting shards at +9 / +10, a wide outer aura at +10 (main.js adds rising motes from +7)
function enchant(K, p, w, f, wEnh) {
  const [x, y, z, sw, sh, sd, ax] = f;
  if (K.E >= 2) { const g = glow(sw, sh, sd, K.glow, x, y, z, K.E >= 3 ? 0.2 : 0.13); w.add(g); fxPulse(p, g, x + z); }
  if (wEnh >= 10) { const g = glow(sw + 0.24, sh + 0.24, sd + 0.24, K.T >= 5 ? 0xffffff : K.glow, x, y, z, 0.1); w.add(g); fxPulse(p, g, x + z + 1.6); }
  if (K.E >= 3) {
    const n = wEnh >= 10 ? 6 : 4, o = pivot(x, y, z), len = ax === 'x' ? sw : ax === 'y' ? sh : sd;
    const rad = (ax === 'x' ? Math.max(sh, sd) : ax === 'y' ? Math.max(sw, sd) : Math.max(sw, sh)) / 2 + 0.1;
    for (let i = 0; i < n; i++) {
      const a = i / n * PI * 2, l = (n > 1 ? i / (n - 1) - 0.5 : 0) * len * 0.6, c = C(a) * rad, s = S(a) * rad;
      const m = rot(B(0.085, 0.085, 0.085, i % 2 ? 0xffffff : K.glow, ax === 'x' ? l : c, ax === 'y' ? l : ax === 'x' ? c : s, ax === 'z' ? l : s, 1), 0.6, 0.6, a);
      o.add(m);
    }
    w.add(o); fxOrbit(p, o, ax, 2.6);
  }
}
const HARMONY = [0x8fd14f, 0xff6a2c, 0x3cb8ff, 0xd8f4ff];

// ---------------------------------------------------------------------------------------
// visible gear (js/data.js GEAR_SLOTS): wings, helmet, mask, boots.  look.gear = { w, wt, h, m, b } (look keys)
// Helmets replace whatever the hero wears on top of the head (hats, hoods, hair crowns: head pieces above y 0.36),
// keep the halo (raised to sit over the helmet); masks sit over the face; boots are a bigger shell over the boots.
// Every piece is plain bevelled boxes, so it merges into the head / leg batch in bake(): no extra draw calls
// except the small glow shells (lamps) and the wing aura (js/wings.js: 2 meshes, plus 1 point cloud from tier 3).
// ---------------------------------------------------------------------------------------
const WING_Z = { leo: -0.34, kael: -0.25, rokh: -0.3, ignis: -0.3, luna: -0.18, nerissa: -0.2, zia: -0.2, yuki: -0.24 };
const GEAR_HELM = {
  lantern(h, p) { // leather cap with a little brass lamp
    const L = 0x8a5a32, D = 0x5a3a20;
    h.add(rr(0.56, 0.24, 0.54, L, 0, 0.45, -0.01, 0.11, 0.84, 0.84), rb(0.57, 0.05, 0.55, D, 0, 0.37, -0.01, 0.02), rot(rb(0.5, 0.03, 0.14, D, 0, 0.365, 0.28, 0.012), -0.18),
      rb(0.06, 0.06, 0.5, D, 0, 0.56, -0.01, 0.02, 0.7), rb(0.07, 0.24, 0.12, L, -0.26, 0.28, 0.02, 0.025), rb(0.07, 0.24, 0.12, L, 0.26, 0.28, 0.02, 0.025),
      rb(0.13, 0.12, 0.07, 0xb08a3a, 0, 0.45, 0.27, 0.03), rb(0.09, 0.08, 0.03, 0xfff2b0, 0, 0.45, 0.305, 0.015, 1, 1, 1));
    const g = glow(0.18, 0.17, 0.06, 0xffe680, 0, 0.45, 0.32, 0.26); h.add(g); fxPulse(p, g, 0.4);
    return 0.6;
  },
  storm(h) { // steel helm with swept wing fins and a blue crest
    const M = 0xb8c4d4, T = 0x3a7ad8, D = 0x6a7686;
    h.add(rr(0.57, 0.27, 0.55, M, 0, 0.42, -0.01, 0.11, 0.82, 0.82), rb(0.58, 0.06, 0.56, D, 0, 0.33, -0.01, 0.02), rb(0.5, 0.22, 0.1, M, 0, 0.22, -0.22, 0.035),
      rb(0.07, 0.24, 0.26, M, -0.27, 0.22, 0.04, 0.025), rb(0.07, 0.24, 0.26, M, 0.27, 0.22, 0.04, 0.025), rb(0.05, 0.13, 0.04, D, 0, 0.27, 0.25, 0.012),
      rb(0.05, 0.08, 0.46, T, 0, 0.58, -0.02, 0.02, 1, 1, 0.35, T), rb(0.56, 0.035, 0.05, T, 0, 0.36, 0.25, 0.01, 1, 1, 0.35, T));
    for (const s of [-1, 1]) h.add(rot(poly([[0, 0], [0.06, 0.04], [0.26, 0.2], [0.18, 0.05], [0.24, 0.07], [0.1, -0.04]], 0.03, 0xeef4ff, s * 0.29, 0.38, -0.04), 0, s > 0 ? -1.35 : 1.35 + PI, 0));
    return 0.66;
  },
  delver(h, p) { // dark iron dome, goggles band, a big bright lamp
    const M = 0x4a4f5a, D = 0x2a2c34, BR = 0xc8902a;
    h.add(rr(0.58, 0.27, 0.56, M, 0, 0.44, -0.01, 0.12, 0.82, 0.82), rb(0.59, 0.06, 0.57, BR, 0, 0.36, -0.01, 0.02), rb(0.06, 0.07, 0.5, D, 0, 0.58, -0.01, 0.02, 0.7),
      rb(0.07, 0.22, 0.14, M, -0.27, 0.26, 0.02, 0.025), rb(0.07, 0.22, 0.14, M, 0.27, 0.26, 0.02, 0.025),
      rb(0.2, 0.17, 0.1, D, 0, 0.47, 0.27, 0.04), rb(0.16, 0.13, 0.04, BR, 0, 0.47, 0.32, 0.02), rb(0.12, 0.1, 0.03, 0xfff8d8, 0, 0.47, 0.34, 0.02, 1, 1, 1));
    for (const s of [-1, 1]) h.add(rb(0.035, 0.035, 0.035, BR, s * 0.2, 0.5, 0.2, 0.008));
    const g = glow(0.28, 0.24, 0.1, 0xfff0b0, 0, 0.47, 0.36, 0.3); h.add(g); fxPulse(p, g, 1.1);
    return 0.67;
  },
  frost(h) { // fur-rimmed helm with icy horns
    const M = 0xd8ecff, F = 0xf6f8ff, I = 0x7ad4ff;
    h.add(rr(0.57, 0.26, 0.55, M, 0, 0.44, -0.01, 0.11, 0.84, 0.84), rr(0.62, 0.1, 0.6, F, 0, 0.35, -0.01, 0.05), rb(0.5, 0.24, 0.12, F, 0, 0.22, -0.22, 0.05),
      rb(0.08, 0.08, 0.04, I, 0, 0.42, 0.27, 0.015, 1, 1, 0.8, I));
    for (const s of [-1, 1]) h.add(rot(rb(0.08, 0.26, 0.08, I, s * 0.25, 0.58, -0.02, 0.02, 0.15, 0.15, 0.5, I), 0, 0, -s * 0.55), rot(rb(0.05, 0.14, 0.05, 0xeefaff, s * 0.17, 0.6, -0.12, 0.015, 0.2, 0.2, 0.4, I), 0, 0, -s * 0.3));
    return 0.74;
  },
  partyhat(h) { // Castle Fair prize: a striped party cone with a pom-pom (js/fairdata.js)
    const A = 0xff8ad8, W = 0xfff6fb, Y = 0xffd75e;
    h.add(rb(0.56, 0.06, 0.54, Y, 0, 0.37, -0.01, 0.02), rb(0.42, 0.22, 0.42, A, 0, 0.5, -0.01, 0.02, 0.66, 0.66), rb(0.28, 0.2, 0.28, W, 0, 0.71, -0.01, 0.015, 0.6, 0.6),
      rb(0.17, 0.2, 0.17, A, 0, 0.9, -0.01, 0.01, 0.35, 0.35), rr(0.13, 0.13, 0.13, Y, 0, 1.04, -0.01, 0.06));
    return 1.1;
  },
  jester(h) { // Castle Fair prize: a two-pointed floppy cap with bells
    const A = 0xb48cff, B2 = 0x4cc0ff, Y = 0xffd75e;
    h.add(rr(0.58, 0.22, 0.56, A, 0, 0.45, -0.01, 0.1, 0.86, 0.86), rb(0.6, 0.06, 0.58, Y, 0, 0.35, -0.01, 0.02));
    for (const s of [-1, 1]) h.add(rot(rb(0.16, 0.34, 0.16, s < 0 ? A : B2, s * 0.3, 0.66, -0.01, 0.02, 0.4, 0.4), 0, 0, -s * 0.85), rr(0.09, 0.09, 0.09, Y, s * 0.5, 0.72, -0.01, 0.045));
    return 0.66;
  },
  propeller(h) { // Castle Fair prize: a beanie with a little propeller on top
    const A = 0x4cc0ff, R = 0xe2504a, Y = 0xffd75e, G = 0x7fe37f;
    h.add(rr(0.57, 0.22, 0.55, A, 0, 0.45, -0.01, 0.11, 0.84, 0.84), rb(0.58, 0.06, 0.56, R, 0, 0.36, -0.01, 0.02), rb(0.12, 0.06, 0.12, G, 0, 0.57, -0.01, 0.01),
      rb(0.04, 0.12, 0.04, Y, 0, 0.64, -0.01, 0.01), rot(rb(0.5, 0.025, 0.09, R, 0, 0.71, -0.01, 0.01), 0, 0.5, 0), rot(rb(0.5, 0.025, 0.09, Y, 0, 0.715, -0.01, 0.01), 0, 2.07, 0));
    return 0.76;
  },
  magma(h) { // obsidian helm with glowing seams and a crest of horns
    const M = 0x2a2024, L = 0xff7a2c, D = 0x14101a;
    h.add(rr(0.58, 0.27, 0.56, M, 0, 0.43, -0.01, 0.11, 0.82, 0.82), rb(0.59, 0.05, 0.57, L, 0, 0.345, -0.01, 0.02, 1, 1, 0.9, L), rb(0.52, 0.24, 0.12, M, 0, 0.2, -0.22, 0.035),
      rb(0.08, 0.26, 0.28, M, -0.27, 0.2, 0.04, 0.025), rb(0.08, 0.26, 0.28, M, 0.27, 0.2, 0.04, 0.025), rb(0.04, 0.2, 0.03, L, 0, 0.45, 0.255, 0.01, 1, 1, 1, L),
      rb(0.035, 0.035, 0.48, L, 0, 0.58, -0.01, 0.01, 1, 1, 0.9, L), rb(0.03, 0.15, 0.03, L, -0.29, 0.22, 0.14, 0.008, 1, 1, 0.9, L), rb(0.03, 0.15, 0.03, L, 0.29, 0.22, 0.14, 0.008, 1, 1, 0.9, L));
    for (const s of [-1, 1]) h.add(rot(rb(0.08, 0.24, 0.08, D, s * 0.24, 0.56, 0.02, 0.02, 0.2, 0.2), -0.25, 0, -s * 0.5), rot(rb(0.04, 0.06, 0.04, L, s * 0.31, 0.69, 0.0, 0.01, 1, 1, 1, L), -0.25, 0, -s * 0.5));
    return 0.72;
  },
};
const GEAR_MASK = {
  leaf(h) { // woven leaf mask over nose and mouth
    const G = 0x4a9a3c, D = 0x2e6a28;
    h.add(rb(0.5, 0.15, 0.47, G, 0, 0.09, 0.006, 0.06, 1.04, 1.04), rb(0.505, 0.025, 0.475, D, 0, 0.16, 0.006, 0.01));
    for (const s of [-1, 1]) h.add(rot(leaf(0.16, 0.1, 0.02, 0x7acc4a, s * 0.1, 0.17, 0.25), 0, 0, s * 0.9), rot(leaf(0.12, 0.08, 0.02, 0x8ad85a, s * 0.04, 0.16, 0.252), 0, 0, s * 0.3));
  },
  dive(h) { // diving goggles with a snorkel
    const F = 0xf0b020, S = 0x2a3440, GL = 0x7ae8ff;
    h.add(rb(0.53, 0.06, 0.5, S, 0, 0.22, 0, 0.02));
    for (const s of [-1, 1]) h.add(rr(0.17, 0.15, 0.06, F, s * 0.1, 0.215, 0.245, 0.05), rr(0.13, 0.11, 0.03, GL, s * 0.1, 0.215, 0.27, 0.04, 1, 1, 0.55, GL), B(0.035, 0.03, 0.02, 0xffffff, s * 0.1 - 0.03, 0.24, 0.285, 0.8));
    h.add(rb(0.06, 0.04, 0.05, F, 0, 0.22, 0.25, 0.01), rb(0.045, 0.3, 0.045, 0xf06a2a, 0.27, 0.3, 0.12, 0.015), rb(0.08, 0.045, 0.045, 0xf06a2a, 0.24, 0.15, 0.16, 0.015));
  },
  seer(h) { // a thin golden visor with a glowing band across the eyes
    const F = 0xe8c04a, GL = 0xb4f0ff;
    h.add(rb(0.53, 0.05, 0.5, F, 0, 0.27, 0, 0.015), rb(0.44, 0.065, 0.03, GL, 0, 0.215, 0.245, 0.015, 1, 1, 0.75, GL), rb(0.47, 0.02, 0.035, F, 0, 0.25, 0.248, 0.006), rb(0.47, 0.02, 0.035, F, 0, 0.18, 0.248, 0.006),
      rot(rb(0.05, 0.05, 0.03, 0xff7cf0, 0, 0.3, 0.255, 0.01, 1, 1, 0.8, 0xff7cf0), 0, 0, PI / 4));
  },
  star(h) { // star mask: a night-blue half mask with glowing eye slits and a star on the brow
    const M = 0x2c2a6a, T = 0xffd24a, GL = 0xa8f0ff;
    h.add(rb(0.5, 0.17, 0.05, M, 0, 0.225, 0.225, 0.03, 1.05), rb(0.12, 0.05, 0.08, M, 0, 0.14, 0.235, 0.02, 0.6));
    for (const s of [-1, 1]) h.add(rot(rb(0.1, 0.035, 0.03, GL, s * 0.09, 0.22, 0.255, 0.01, 1, 1, 1, GL), 0, 0, s * -0.12), rot(poly([[0, 0], [0.12, 0.02], [0.2, 0.12], [0.08, 0.08]], 0.025, M, s * 0.23, 0.26, 0.21), 0, s < 0 ? PI : 0, 0),
      rb(0.03, 0.03, 0.02, T, s * 0.17, 0.27, 0.256, 0.008, 1, 1, 0.7, T));
    h.add(rot(rb(0.07, 0.07, 0.03, T, 0, 0.32, 0.25, 0.012, 1, 1, 0.9, T), 0, 0, PI / 4), rb(0.03, 0.12, 0.025, T, 0, 0.32, 0.252, 0.006, 1, 1, 0.9, T), rb(0.12, 0.03, 0.025, T, 0, 0.32, 0.252, 0.006, 1, 1, 0.9, T));
  },
};
// boots: shell, toe, cuff, sole in the boot's colours, then extras.  W = hero width
function bootShell(l, W, c, cuff, sole, em = 0, ec) {
  l.add(rb(0.265 * W, 0.25, 0.28, c, 0, -0.565, 0.005, 0.05, 1.04, 1.02, em, ec), rb(0.24 * W, 0.11, 0.15, c, 0, -0.643, 0.11, 0.045, 1, 1, em, ec),
    rb(0.29 * W, 0.075, 0.3, cuff, 0, -0.43, 0.005, 0.03), rb(0.27 * W, 0.04, 0.35, sole, 0, -0.685, 0.03, 0.012));
}
const GEAR_BOOTS = {
  spring(l, W) { bootShell(l, W, 0x4aa84a, 0xf2c230, 0x2a3a2a); for (const y of [-0.7, -0.72]) l.add(rb(0.12, 0.018, 0.1, 0xd8dde4, 0, y, -0.08, 0.006)); l.add(rb(0.07, 0.07, 0.03, 0xf2c230, 0, -0.56, 0.15, 0.012, 1, 1, 0.3, 0xf2c230)); },
  dune(l, W) { bootShell(l, W, 0xc8a46a, 0x8a5a32, 0x5a3a20); l.add(rb(0.275 * W, 0.03, 0.29, 0xe6d8b4, 0, -0.52, 0.005, 0.01), rb(0.275 * W, 0.03, 0.29, 0xe6d8b4, 0, -0.6, 0.005, 0.01), rot(leaf(0.12, 0.08, 0.02, 0xe6d8b4, 0, -0.42, -0.15), 0.4)); },
  tide(l, W) {
    bootShell(l, W, 0x2a8aa8, 0x9be8d8, 0x1a4a5a);
    for (const s of [-1, 1]) l.add(rot(poly([[0, 0], [0.04, 0.02], [0.18, -0.02], [0.05, -0.08]], 0.02, 0x7af0e0, s * 0.14 * W, -0.47, -0.04, 0.45), 0, s < 0 ? -PI / 2 : PI / 2, 0));
  },
  frost(l, W) { bootShell(l, W, 0x9cc8ee, 0xf6f8ff, 0x3a5a7a); l.add(rr(0.31 * W, 0.1, 0.32, 0xf6f8ff, 0, -0.42, 0.005, 0.045)); for (const z of [-0.08, 0.06, 0.16]) l.add(rb(0.03, 0.035, 0.03, 0xeefaff, 0.07, -0.715, z, 0.006), rb(0.03, 0.035, 0.03, 0xeefaff, -0.07, -0.715, z, 0.006)); },
  ember(l, W) {
    bootShell(l, W, 0x2e2226, 0x4a2a24, 0xff7a2c);
    l.add(rb(0.27 * W, 0.025, 0.352, 0xff8a3c, 0, -0.69, 0.03, 0.008, 1, 1, 1, 0xff6a2c), rb(0.29 * W, 0.03, 0.305, 0xff8a3c, 0, -0.39, 0.005, 0.01, 1, 1, 0.9, 0xff6a2c));
    for (const s of [-1, 1]) l.add(rot(leaf(0.12, 0.06, 0.02, 0xffb040, s * 0.1 * W, -0.38, -0.08, 1), PI, 0, s * 0.3));
  },
};
function wearGear(g, p, k, gl, elem) {
  if (!gl) return;
  const h = p.head;
  if (gl.h && GEAR_HELM[gl.h]) {
    for (const c of h.children.slice()) if (c !== p.halo && !c.userData.keep && c.position.y >= 0.36) h.remove(c);
    p.fx = p.fx.filter((f) => isOn(f.o, g)); if (p.sway) p.sway = p.sway.filter((s) => isOn(s.o, g));
    const top = GEAR_HELM[gl.h](h, p);
    if (p.halo) { p.halo.position.y = p.halo.userData.y0 = top + 0.12; }
  }
  if (gl.m && GEAR_MASK[gl.m]) GEAR_MASK[gl.m](h, p);
  if (gl.b && GEAR_BOOTS[gl.b]) for (const l of [p.legL, p.legR]) GEAR_BOOTS[gl.b](l, p.W);
  if (gl.w && gl.wt > 0) {
    const w = wingPair(gl.w, gl.wt, elem ? ELEM_COLORS[elem] : 0xffffff), z = WING_Z[k] ?? -0.22;
    w.L.position.set(-0.08, 0.5, z); w.R.position.set(0.08, 0.5, z);
    p.torso.add(w.L, w.R); if (w.motes) { w.motes.position.set(0, 0.5, z - 0.05); p.torso.add(w.motes); }
    p.gw = w;
  }
}
function isOn(o, root) { while (o) { if (o === root) return true; o = o.parent; } return false; }

// heroModel(key, look): look = { wTier 0..9, wEnh 0..10, aTier 0..9, elem, harmony, gear }  (gear: see wearGear)
export function heroModel(key, look) {
  const lk = look || {}, k = HERO[key] ? key : 'leo';
  const wT = clamp(Math.round(lk.wTier || 0), 0, 9), wEnh = clamp(Math.round(lk.wEnh || 0), 0, 10), aT = clamp(Math.round(lk.aTier || 0), 0, 9);
  const E = wEnh >= 9 ? 3 : wEnh >= 6 ? 2 : wEnh >= 3 ? 1 : 0, elem = elemOf(lk.elem);
  const st = cleanStyle(lk.style), g = HERO[k](AT[aT], aT, st ? st.hairStyle : 0), p = g.userData.parts;
  if (st) styleHero(g, p, k, st, aT);
  armour(p, aT, k === 'kael' ? { paul: false, knee: false, chest: false } : k === 'ignis' ? { chest: false } : undefined);
  const K = weaponCtx(k, wT, E, elem), r = WEAPON[k](K, p);
  p.weapon = r.w; p.style = r.style; p.wUp = r.up;
  if (r.w.userData.rx == null) r.w.userData.rx = r.w.rotation.x;
  enchant(K, p, r.w, r.f, wEnh);
  if (k === 'yuki') enchant(K, p, p.offhand, r.f, wEnh);
  { const [x, y, z] = r.f; p.wTip = new THREE.Object3D(); p.wTip.position.set(x, y, z); r.w.add(p.wTip); } // where weapon motes come from (main.js)
  if (wT >= 9) { // rift weapon: four-colour satellites circling the business end
    const [x, y, z, sw, sh, sd, ax] = r.f, o = pivot(x, y, z), rad = (ax === 'x' ? Math.max(sh, sd) : ax === 'y' ? Math.max(sw, sd) : Math.max(sw, sh)) / 2 + 0.2;
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2, c = C(a) * rad, s = S(a) * rad; o.add(rot(B(0.07, 0.07, 0.07, HARMONY[i], ax === 'x' ? 0 : c, ax === 'y' ? 0 : ax === 'x' ? c : s, ax === 'z' ? 0 : s, 1), 0.7, 0.7, a)); }
    r.w.add(o); fxOrbit(p, o, ax, -1.7);
  }
  if (aT >= 9) { // rift armour: a slowly turning ring of shards behind the shoulders and a bright heart gem
    const o = pivot(0, 0.5, -0.3);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; o.add(rot(B(0.07, 0.24, 0.04, i % 2 ? 0xff7cf0 : 0x5ff0ff, S(a) * 0.46, C(a) * 0.46, 0, 1), 0, 0, -a)); }
    p.torso.add(o, B(0.09, 0.09, 0.03, 0xff7cf0, 0, 0.46, 0.22, 1)); fxOrbit(p, o, 'z', 0.7);
  }
  const gl = lk.gear === undefined ? null : lk.gear;
  wearGear(g, p, k, gl, elem);
  g.userData.hero = k; g.userData.look = { wTier: wT, wEnh, aTier: aT, elem: elem || 'none', harmony: !!lk.harmony, style: st, gear: gl };
  return bake(g);
}

// ---------------------------------------------------------------------------------------
// hero style (the Wardrobe): players pick skin, hair colour, hair style, outfit, trim and eye colours,
// so two players with the same hero look different.  look.style = { skin, hair, hairStyle, outfit, trim, eyes }
// holds indexes into HERO_STYLE; 0 (or a missing field / missing style) is the hero's own look.
// Colours are swapped on the pieces before baking (same draw calls); hair styles add a few pieces.
// ---------------------------------------------------------------------------------------
export const HERO_STYLE = {
  skin: [null, 0xfbe2cc, 0xf0c8a0, 0xdcaa80, 0xbc875e, 0x94603e, 0x6a4430],
  hair: [null, 0x1e1814, 0x5a3a1c, 0x9a5a2a, 0xeac25a, 0xf2efe8, 0xd8402c, 0xf47cbc, 0x3a78e8, 0x46c47a, 0x9a5ae8],
  hairStyle: ['Classic', 'Short', 'Long', 'Ponytail', 'Braids', 'Bun'],
  outfit: [null, 0xd83a3a, 0xf08a2a, 0xf2c83a, 0x4aa84a, 0x2ab8b0, 0x3a6ad8, 0x7a4ad8, 0xf27ab8, 0xf2efe6, 0x3a3a4a],
  trim: [null, 0xf2c230, 0xc8d0dc, 0xe83a3a, 0x3ac8f0, 0x5ad85a, 0xff8ad8, 0xb47aff, 0xfafafa],
  eyes: [null, 0x6a3e1c, 0x3a7ac8, 0x3a9a4a, 0x8a5ad8, 0xe0a030, 0x7a8a9a],
};
export const STYLE_KEYS = ['skin', 'hair', 'hairStyle', 'outfit', 'trim', 'eyes'];
// a clean copy (whole numbers in range) or null when everything is the hero's own; safe on anything from the network
export function cleanStyle(s) {
  if (!s || typeof s !== 'object') return null;
  let any = false; const o = {};
  for (const k of STYLE_KEYS) { const n = Number(s[k]); o[k] = Number.isFinite(n) ? clamp(Math.floor(n), 0, HERO_STYLE[k].length - 1) : 0; if (o[k]) any = true; }
  return any ? o : null;
}
// compact form for the realm state: [skin, hair, hairStyle, outfit, trim, eyes], or 0 for the hero's own look
export function styleCode(s) { const c = cleanStyle(s); return c ? STYLE_KEYS.map((k) => c[k]) : 0; }
export function styleFrom(a) { return Array.isArray(a) ? cleanStyle(Object.fromEntries(STYLE_KEYS.map((k, i) => [k, a[i]]))) : null; }
export function randomStyle(rnd = Math.random) { const o = {}; for (const k of STYLE_KEYS) o[k] = Math.floor(rnd() * HERO_STYLE[k].length); return o; }

// the colours each hero is built with, by role (the first is the main one, the rest are its shades and highlights)
//   fit: where hair can show.  cap = the top of the head is covered (helmet, hood, hat): hair comes out low at the back.
const HERO_ROLES = {
  leo: { skin: [0xf0c8a0], hair: [0x7a4a26], eyes: [0x4a8a3a], outfit: [0xd9642c, 0xe88a4c], trim: [0x3a6ac8], fit: { cap: 1, y: 0.3, z: -0.25, side: 1 } },
  kael: { skin: [0xe0b088], hair: [0x4a3020], eyes: [0x3a5a9a], outfit: [0x2f52a4], trim: [0xc83030, 0xa82828, 0xe05a3a], fit: { cap: 1, y: 0.06, z: -0.25, side: 0 } },
  rokh: { skin: [0xc8946a], hair: [0x1c1410], eyes: [0xe0a030], outfit: [0x3c8a8a, shade(0x3c8a8a, 0.75)], trim: [0xb8482a], fit: { cap: 1, y: 0.06, z: -0.27, side: 0 } },
  ignis: { skin: [0xb8845c], hair: [0xc8381c], eyes: [0xff9a3c], outfit: [0x8a5a36, 0x6a4028, 0x5a2a22, 0x7a3a2c], trim: [0xd8a030], fit: { cap: 0, y: 0.44, z: -0.2, side: 1 } },
  luna: { skin: [0xf6d2b4], hair: [0xf2d060, 0xfae6a0, 0xc8a040], eyes: [0x3a7ac8], outfit: [0xfaf8f2, 0xd8e8ff], trim: [GOLD, 0x7ac0f0], fit: { cap: 0, y: 0.44, z: -0.2, side: 1 } },
  nerissa: { skin: [0xe8c8a8], hair: [0x2a5ac8, 0x4a8ae8], eyes: [0x1c9a9a], outfit: [0x2ca89a, 0x1c7a7a, 0x1c6a8a, 0x165a78], trim: [0x9be8d8, 0x58c6c8], fit: { cap: 0, y: 0.44, z: -0.2, side: 1 } },
  zia: { skin: [0xd8a888], hair: [0xe8deff, 0xb8a8f0, 0xb8b8d8], eyes: [0xc86ae8], outfit: [0x3a2a7a, 0x5a3aa8, 0x4a2c8a, 0x2a1a5a, 0x3a1c5a], trim: [0x7ae0ff], fit: { cap: 1, y: 0.36, z: -0.24, side: 1 } },
  yuki: { skin: [0xf0d8c0], hair: [0x14141c], eyes: [0x66c8fe], outfit: [0x33476e, 0x3a4a6e, 0x4a5a7e], trim: [ICE], fit: { cap: 0, y: 0.44, z: -0.2, side: 1 } },
};
// the hero's own colours for each role ('#rrggbb'), for the Wardrobe's first swatch
export function heroColors(key) {
  const R = HERO_ROLES[key] || HERO_ROLES.leo, o = {};
  for (const k of ['skin', 'hair', 'outfit', 'trim', 'eyes']) o[k] = '#' + R[k][0].toString(16).padStart(6, '0');
  return o;
}
const STYLE_SHADES = [1, 0.3, 0.5, 0.55, 0.6, 0.7, 0.75, 0.78, 0.8, 0.82, 0.85, 0.9];
// plain sRGB hex <-> hsl (no colour management: these are the authored colours)
function hexHsl(c) {
  const r = (c >> 16 & 255) / 255, g = (c >> 8 & 255) / 255, b = (c & 255) / 255, mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}
function hslHex(h, s, l) {
  const f = (n) => { const k = (n + h * 12) % 12, a = s * Math.min(l, 1 - l); return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))); };
  return f(0) << 16 | f(8) << 8 | f(4);
}
// c was authored relative to base; give it the same lightness / saturation offset relative to the new colour t
function restyleColour(c, base, t) {
  if (c === base) return t;
  const [, s1, l1] = hexHsl(c), [, s0, l0] = hexHsl(base), [h2, s2, l2] = hexHsl(t);
  return hslHex(h2, clamp(s2 + (s1 - s0) * 0.5, 0, 1), clamp(l2 + (l1 - l0), 0.04, 0.97));
}
// hair pieces for the chosen style, in the hero's own hair colour (recoloured with everything else); tie = trim colour
function hairDo(p, R, hs) {
  const h = p.head, f = R.fit, c = R.hair[0], c2 = shade(c, 0.85), tie = R.trim[0], cap = f.cap;
  const name = HERO_STYLE.hairStyle[hs];
  if (name === 'Short') return; // the hero's own crown and nape, without the long locks
  if (name === 'Long') {
    const y = cap ? f.y : 0.32, z = cap ? f.z + 0.03 : -0.2, hb = pivot(0, y, z, rb(0.5, 0.24, 0.1, c, 0, -0.08, -0.02, 0.04));
    [[-0.19, 0.62, -0.08], [-0.1, 0.72, 0.03], [0, 0.78, -0.02], [0.1, 0.72, 0.04], [0.19, 0.62, 0.09]].forEach(([x, len, rz], i) => hb.add(rot(leaf(len * (cap && f.y < 0.2 ? 0.8 : 1), 0.15, 0.085, i % 2 ? c2 : c, x, 0, -0.035 - (i % 2) * 0.02, 0, 0.82), 0, 0, rz)));
    h.add(hb); sway(p, hb, 0.4, 0.06, 1.5);
    if (f.side) for (const s of [-1, 1]) h.add(rb(0.075, 0.4, 0.15, c, s * 0.255, cap ? 0.12 : 0.17, 0.06, 0.03, 1.2));
    return;
  }
  if (name === 'Ponytail') {
    const y = cap ? f.y : 0.44, z = cap ? f.z : -0.2;
    const pt = pivot(0, y, z, rb(0.12, 0.08, 0.12, tie, 0, 0, -0.03, 0.03), rot(rb(0.14, 0.28, 0.15, c, 0, -0.11, -0.12, 0.05, 1.2, 1.1), 0.6), rot(rb(0.12, 0.28, 0.12, c2, 0, -0.33, -0.2, 0.045, 1.1, 1.1), 0.25),
      rot(leaf(0.2, 0.11, 0.09, c, 0, -0.45, -0.23), 0.1));
    h.add(pt); sway(p, pt, 0.55, 0.1, 2.2);
    return;
  }
  if (name === 'Braids') {
    for (const s of [-1, 1]) {
      const b = sg(s * 0.255, cap && !f.side ? 0.06 : 0.2, 0.02, -0.5, 0, s * 0.1, rb(0.1, 0.1, 0.11, c, 0, 0, 0, 0.03));
      for (let i = 1; i < 5; i++) b.add(rb(0.1 - i * 0.008, 0.1, 0.11 - i * 0.008, i % 2 ? c2 : c, s * (i % 2 ? 0.012 : -0.012), -i * 0.085, 0, 0.03));
      b.add(rb(0.075, 0.04, 0.08, tie, 0, -0.43, 0, 0.012), rot(leaf(0.1, 0.08, 0.06, c, 0, -0.45, 0), 0, 0, 0));
      h.add(b);
    }
    return;
  }
  if (name === 'Bun') {
    if (cap) h.add(rr(0.24, 0.2, 0.18, c, 0, f.y - 0.04, f.z - 0.06, 0.08), rb(0.2, 0.05, 0.1, tie, 0, f.y + 0.06, f.z - 0.04, 0.02));
    else h.add(rr(0.24, 0.22, 0.24, c, 0, 0.55, -0.17, 0.09), rr(0.16, 0.14, 0.16, c2, 0, 0.66, -0.2, 0.06), rb(0.26, 0.05, 0.25, tie, 0, 0.49, -0.16, 0.02));
  }
}
// apply a cleaned style to a freshly built hero (before armour and weapon go on)
function styleHero(g, p, k, st, aT) {
  const R = HERO_ROLES[k]; if (!R) return;
  if (st.hairStyle) hairDo(p, R, st.hairStyle);
  const keep = new Set(), a = AT[aT]; if (a) keep.add(a.m).add(a.t);
  const map = new Map();
  for (const role of ['eyes', 'hair', 'skin', 'trim', 'outfit']) {
    const t = HERO_STYLE[role][st[role]]; if (t == null) continue;
    const base = R[role][0];
    for (const src of R[role]) for (const f of STYLE_SHADES) { const c = f === 1 ? src : shade(src, f); if (!map.has(c) && !keep.has(c)) map.set(c, restyleColour(c, base, t)); }
  }
  if (!map.size) return;
  g.traverse((m) => {
    if (!m.isMesh || !m.userData.b || !m.material || !m.material.isMeshLambertMaterial || m.material.userData.vc) return;
    const mt = m.material, c = mt.color.getHex(), nc = map.get(c), ei = mt.emissiveIntensity, e = ei ? mt.emissive.getHex() : 0, ne = ei ? map.get(e) : undefined;
    if (nc === undefined && ne === undefined) return;
    m.material = mat(nc ?? c, ei, ei ? ne ?? e : undefined);
  });
}

// ---------------------------------------------------------------------------------------
// monsters.  mobModel(def) -> group with userData.{ anim(t, moving, atk), h, r, s }
//   atk rises 0 -> 1 while the monster winds up; the strike happens over the last 30%.
// ---------------------------------------------------------------------------------------
const BONE = 0xf4f0e0, INK = 0x15151c;
const wind = (a) => (a <= 0 ? 0 : a < 0.7 ? a / 0.7 : 1 - (a - 0.7) / 0.3);
const hit = (a) => (a > 0.7 ? (a - 0.7) / 0.3 : 0);
function eyes(parent, x, y, z, w, h, col) { parent.add(B(w, h, 0.03, col, -x, y, z, 1), B(w, h, 0.03, col, x, y, z, 1)); }
// two-segment wing; returns [inner pivot, outer pivot]
function mkWing(s, x, y, z, len, depth, c1, c2, tip) {
  const outer = pivot(s * len, 0, 0, B(len * 0.95, 0.05, depth * 0.85, c2, s * len * 0.46, 0, -depth * 0.05), B(len * 0.9, 0.07, 0.08, c1, s * len * 0.45, 0.01, depth * 0.36));
  if (tip != null) outer.add(B(len * 0.4, 0.06, depth * 0.5, tip, s * len * 0.95, 0, -depth * 0.2));
  const inner = pivot(x, y, z, B(len, 0.06, depth, c2, s * len * 0.5, 0, 0), B(len, 0.08, 0.1, c1, s * len * 0.5, 0.01, depth * 0.45), outer);
  return [inner, outer];
}
function drakeBody(X, o = {}) {
  const { c, dark, light, darker } = X, hornC = X.acc ?? BONE, g = new THREE.Group(), b = pivot(0, 0, 0), legs = [];
  for (const [x, z] of [[-0.3, 0.4], [0.3, 0.4], [-0.3, -0.42], [0.3, -0.42]]) {
    const l = pivot(x, 0.52, z, B(0.22, 0.34, 0.3, dark, 0, -0.12, 0), B(0.17, 0.3, 0.2, c, 0, -0.36, 0.03), B(0.24, 0.08, 0.32, darker, 0, -0.48, 0.07), B(0.26, 0.04, 0.06, BONE, 0, -0.5, 0.24));
    legs.push(l); g.add(l);
  }
  b.add(B(0.7, 0.5, 1.2, c, 0, 0.74, 0), B(0.52, 0.1, 1.0, light, 0, 0.47, 0), B(0.56, 0.12, 0.9, dark, 0, 1.02, -0.04));
  for (let i = 0; i < 4; i++) b.add(B(0.09, 0.17 - i * 0.02, 0.15, hornC, 0, 1.13, 0.36 - i * 0.26, X.hasAcc ? 0.35 : 0));
  const jaw = pivot(0, -0.1, 0.12, B(0.3, 0.08, 0.5, dark, 0, 0, 0.26), B(0.22, 0.05, 0.3, BONE, 0, 0.05, 0.34));
  const head = pivot(0, 0.3, 0.44, B(0.42, 0.3, 0.44, c, 0, 0.06, 0.14), B(0.32, 0.2, 0.32, c, 0, 0.02, 0.5), B(0.34, 0.05, 0.1, dark, 0, 0.14, 0.62), B(0.44, 0.07, 0.2, dark, 0, 0.2, 0.26),
    rot(B(0.09, 0.09, 0.34, hornC, -0.15, 0.24, -0.14), 0.45), rot(B(0.09, 0.09, 0.34, hornC, 0.15, 0.24, -0.14), 0.45), jaw);
  head.add(B(0.03, 0.09, 0.12, X.eye, -0.215, 0.1, 0.24, 1), B(0.03, 0.09, 0.12, X.eye, 0.215, 0.1, 0.24, 1), B(0.08, 0.08, 0.03, X.eye, -0.13, 0.1, 0.365, 1), B(0.08, 0.08, 0.03, X.eye, 0.13, 0.1, 0.365, 1));
  const neck = pivot(0, 0.86, 0.52, rot(B(0.32, 0.36, 0.56, c, 0, 0.14, 0.2), -0.6), rot(B(0.22, 0.08, 0.5, light, 0, -0.02, 0.28), -0.6), head);
  const t3 = pivot(0, 0, -0.42, B(0.14, 0.12, 0.42, c, 0, 0, -0.2), B(0.3, 0.06, 0.22, hornC, 0, 0, -0.46, X.hasAcc ? 0.35 : 0));
  const t2 = pivot(0, 0, -0.46, B(0.24, 0.2, 0.48, c, 0, 0, -0.22), B(0.08, 0.1, 0.12, hornC, 0, 0.14, -0.2), t3);
  const t1 = pivot(0, 0.72, -0.56, B(0.38, 0.32, 0.52, c, 0, 0, -0.22), B(0.08, 0.12, 0.14, hornC, 0, 0.2, -0.2), t2);
  b.add(neck, t1); g.add(b);
  let wl = null, wr = null, wlo = null, wro = null;
  if (o.wings !== false) {
    const k = o.wingScale || 1;
    [wl, wlo] = mkWing(-1, -0.28, 1.0, 0.12, 0.62 * k, 0.7 * k, dark, shade(c, 0.85), X.acc);
    [wr, wro] = mkWing(1, 0.28, 1.0, 0.12, 0.62 * k, 0.7 * k, dark, shade(c, 0.85), X.acc);
    b.add(wl, wr);
  }
  const anim = (t, moving, atk) => {
    const a = moving ? S(t * 9) * 0.55 : 0, u = wind(atk), v = hit(atk), br = S(t * 2);
    legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
    b.position.y = moving ? Math.abs(S(t * 9)) * 0.04 : br * 0.012;
    neck.rotation.x = -0.35 * u + 0.5 * v + (moving ? S(t * 9) * 0.04 : br * 0.03); neck.rotation.y = moving ? 0 : S(t * 0.9) * 0.2;
    head.rotation.x = 0.25 * u - 0.2 * v; jaw.rotation.x = 0.06 + 0.55 * Math.max(u * 0.6, v);
    const ty = S(t * 3) * 0.22, ty2 = S(t * 3 - 0.9) * 0.3;
    t1.rotation.y = ty; t2.rotation.y = ty2; t3.rotation.y = S(t * 3 - 1.8) * 0.35; t1.rotation.x = 0.1 - u * 0.2;
    if (wl) {
      const f = moving ? S(t * 7) * 0.35 : br * 0.05, fold = 0.75 - u * 0.5 - (moving ? 0.25 : 0);
      wl.rotation.z = -fold - f; wr.rotation.z = fold + f; wlo.rotation.z = fold * 1.5 + f * 0.6; wro.rotation.z = -fold * 1.5 - f * 0.6;
    }
  };
  return { g, b, anim, h: 1.5, r: 0.7, top: [head, 0.21, 0.42] };
}

const MOB = {
  blob(def, X) {
    const { c, dark, light } = X, g = new THREE.Group(), b = pivot(0, 0, 0);
    b.add(B(1.0, 0.18, 1.0, dark, 0, 0.09, 0), B(0.88, 0.56, 0.88, c, 0, 0.42, 0), B(0.6, 0.12, 0.6, light, 0, 0.74, 0), B(0.12, 0.1, 0.02, 0xffffff, -0.3, 0.62, 0.445), B(0.05, 0.05, 0.02, 0xffffff, -0.2, 0.64, 0.445),
      B(0.17, 0.2, 0.03, X.elem ? X.eye : 0xffffff, -0.18, 0.44, 0.445, X.elem ? 0.9 : 0), B(0.17, 0.2, 0.03, X.elem ? X.eye : 0xffffff, 0.18, 0.44, 0.445, X.elem ? 0.9 : 0),
      B(0.08, 0.12, 0.03, INK, -0.17, 0.42, 0.455), B(0.08, 0.12, 0.03, INK, 0.17, 0.42, 0.455), B(0.24, 0.05, 0.03, shade(c, 0.4), 0, 0.25, 0.445),
      B(0.22, 0.12, 0.22, dark, 0.44, 0.06, 0.44), B(0.2, 0.1, 0.2, dark, -0.46, 0.05, -0.4), B(0.3, 0.3, 0.05, shade(c, 0.85), 0.1, 0.4, -0.445));
    const bub = pivot(0, 0, 0, B(0.15, 0.15, 0.15, light, 0.3, 0.88, -0.2), B(0.1, 0.1, 0.1, light, -0.3, 0.84, 0.12));
    b.add(bub);
    if (X.hasAcc) b.add(B(0.24, 0.2, 0.24, X.acc, 0, 0.88, 0, 0.5), B(0.14, 0.16, 0.14, X.acc, -0.3, 0.74, -0.3, 0.5), B(0.14, 0.16, 0.14, X.acc, 0.3, 0.74, -0.3, 0.5), B(0.4, 0.3, 0.04, X.acc, 0, 0.42, -0.47, 0.4));
    if (X.big) b.add(B(0.07, 0.09, 0.03, BONE, -0.08, 0.2, 0.455), B(0.07, 0.09, 0.03, BONE, 0.08, 0.2, 0.455), B(0.2, 0.1, 0.2, dark, -0.44, 0.05, 0.42), B(0.24, 0.12, 0.2, dark, 0.42, 0.06, -0.44));
    g.add(b);
    const anim = (t, moving, atk) => {
      const q = S(t * (moving ? 9 : 3)), u = wind(atk), v = hit(atk);
      b.scale.y = 1 + q * 0.1 + u * 0.22 - v * 0.25; b.scale.x = 1 - q * 0.05 - u * 0.08 + v * 0.1; b.scale.z = 1 - q * 0.05 - u * 0.08 + v * 0.35;
      b.position.y = moving ? Math.max(0, S(t * 9)) * 0.2 : 0; b.position.z = v * 0.2; bub.position.y = S(t * 4) * 0.05;
    };
    return { g, anim, h: 0.9, r: 0.5, top: [b, 0.8, 0.5] };
  },
  quad(def, X) {
    const { c, dark, light, darker } = X, W = def.wide ? 1.35 : 1, g = new THREE.Group(), b = pivot(0, 0, 0), legs = [];
    for (const [x, z] of [[-0.24, 0.36], [0.24, 0.36], [-0.24, -0.36], [0.24, -0.36]]) {
      const l = pivot(x * W, 0.44, z, B(0.18, 0.44, 0.18, dark, 0, -0.2, 0), B(0.2, 0.08, 0.24, darker, 0, -0.4, 0.03)); legs.push(l); g.add(l);
    }
    b.add(B(0.62 * W, 0.46, 1.1, c, 0, 0.62, 0), B(0.5 * W, 0.08, 0.9, light, 0, 0.375, 0), B(0.66 * W, 0.2, 0.42, c, 0, 0.8, 0.24), B(0.2, 0.1, 0.9, dark, 0, 0.89, -0.06));
    const jaw = pivot(0, -0.17, 0.28, B(0.24, 0.07, 0.24, dark, 0, 0, 0.12), B(0.04, 0.07, 0.04, BONE, -0.09, 0.05, 0.2), B(0.04, 0.07, 0.04, BONE, 0.09, 0.05, 0.2));
    const head = pivot(0, 0.74, 0.58, B(0.46, 0.42, 0.42, c, 0, 0, 0.14), B(0.28, 0.2, 0.2, light, 0, -0.06, 0.42), B(0.12, 0.07, 0.04, INK, 0, 0.0, 0.53), B(0.48, 0.07, 0.12, dark, 0, 0.14, 0.3),
      rot(B(0.1, 0.18, 0.06, dark, -0.17, 0.27, 0.02), 0, 0, 0.3), rot(B(0.1, 0.18, 0.06, dark, 0.17, 0.27, 0.02), 0, 0, -0.3), jaw);
    eyes(head, 0.13, 0.06, 0.355, 0.09, 0.08, X.eye);
    const tail = pivot(0, 0.76, -0.55, B(0.14, 0.14, 0.5, dark, 0, 0, -0.22), B(0.1, 0.1, 0.2, darker, 0, 0, -0.52));
    if (X.hasAcc) {
      head.add(rot(B(0.1, 0.28, 0.1, X.acc, -0.17, 0.34, 0.14), -0.3, 0, 0.3), rot(B(0.1, 0.28, 0.1, X.acc, 0.17, 0.34, 0.14), -0.3, 0, -0.3), B(0.06, 0.06, 0.2, BONE, -0.17, -0.12, 0.46), B(0.06, 0.06, 0.2, BONE, 0.17, -0.12, 0.46));
      tail.add(B(0.22, 0.22, 0.22, X.acc, 0, 0, -0.68, 0.5));
      for (let i = 0; i < 3; i++) b.add(B(0.16, 0.16, 0.18, X.acc, 0, 0.98, 0.28 - i * 0.32, 0.25));
    }
    if (X.big) b.add(B(0.2, 0.16, 0.24, dark, -0.34 * W, 0.84, 0.24), B(0.2, 0.16, 0.24, dark, 0.34 * W, 0.84, 0.24), B(0.66 * W, 0.12, 0.1, dark, 0, 0.6, -0.56), B(0.4 * W, 0.3, 0.04, light, 0, 0.58, 0.555));
    b.add(head, tail); g.add(b);
    let wl = null, wr = null, wlo = null, wro = null;
    if (def.wings) {
      [wl, wlo] = mkWing(-1, -0.26 * W, 0.86, 0, 0.6, 0.72, dark, shade(c, 0.85), X.acc);
      [wr, wro] = mkWing(1, 0.26 * W, 0.86, 0, 0.6, 0.72, dark, shade(c, 0.85), X.acc);
      b.add(wl, wr);
    }
    const anim = (t, moving, atk) => {
      const a = moving ? S(t * 10) * 0.6 : 0, u = wind(atk), v = hit(atk);
      legs[0].rotation.x = a; legs[3].rotation.x = a; legs[1].rotation.x = -a; legs[2].rotation.x = -a;
      b.position.y = moving ? Math.abs(S(t * 10)) * 0.04 : S(t * 2) * 0.012; b.rotation.x = -u * 0.16 + v * 0.1; b.position.z = v * 0.14;
      head.rotation.x = -0.4 * u + 0.45 * v; head.rotation.y = moving || atk > 0 ? 0 : S(t * 1.3) * 0.22;
      jaw.rotation.x = 0.08 + 0.6 * Math.max(u * 0.7, v);
      tail.rotation.y = S(t * 4) * 0.35; tail.rotation.x = 0.3 + S(t * 2) * 0.08 + u * 0.4;
      if (wl) { const f = S(t * 5) * 0.4 + 0.3; wl.rotation.z = -f; wr.rotation.z = f; wlo.rotation.z = -f * 0.6 + 0.5; wro.rotation.z = f * 0.6 - 0.5; }
    };
    return { g, anim, h: X.hasAcc ? 1.2 : 1.05, r: 0.5 * W, top: [head, 0.21, 0.44] };
  },
  biped(def, X) {
    const { c, dark, light, darker } = X, W = def.wide ? 1.35 : 1;
    const g = humanoid({ skin: c, glove: darker, shirt: c, pants: dark, hair: null, face: false, wide: def.wide }), p = g.userData.parts, t = p.torso, h = p.head;
    h.add(B(0.48, 0.09, 0.12, dark, 0, 0.33, 0.19), B(0.36, 0.13, 0.12, dark, 0, 0.05, 0.2), B(0.05, 0.08, 0.03, BONE, -0.11, 0.13, 0.265), B(0.05, 0.08, 0.03, BONE, 0.11, 0.13, 0.265),
      rot(B(0.08, 0.22, 0.1, X.hasAcc ? X.acc : dark, -0.27, 0.36, 0), 0, 0, 0.45), rot(B(0.08, 0.22, 0.1, X.hasAcc ? X.acc : dark, 0.27, 0.36, 0), 0, 0, -0.45));
    eyes(h, 0.1, 0.24, 0.225, 0.1, 0.07, X.eye);
    t.add(B(0.36 * W, 0.4, 0.03, def.crown && X.hasAcc ? shade(X.acc, 0.45) : light, 0, 0.3, 0.155), B(0.56 * W, 0.12, 0.34, darker, 0, 0.03, 0), B(0.24, 0.26, 0.04, darker, 0, -0.14, 0.15), B(0.1, 0.1, 0.03, BONE, 0, 0.03, 0.18),
      B(0.1, 0.1, 0.07, dark, 0, 0.2, -0.17), B(0.1, 0.1, 0.07, dark, 0, 0.4, -0.17), B(0.1, 0.1, 0.07, dark, 0, 0.58, -0.17));
    for (const ar of [p.armL, p.armR]) ar.add(B(0.24, 0.28, 0.26, dark, 0, -0.42, 0), B(0.05, 0.1, 0.05, BONE, -0.06, -0.72, 0.07), B(0.05, 0.1, 0.05, BONE, 0.06, -0.72, 0.07));
    for (const l of [p.legL, p.legR]) l.add(B(0.28 * W, 0.12, 0.36, darker, 0, -0.64, 0.04));
    if (def.wide) {
      for (const ar of [p.armL, p.armR]) ar.add(B(0.3, 0.14, 0.34, light, 0, 0.08, 0), B(0.3, 0.26, 0.32, c, 0, -0.58, 0));
      t.add(B(0.56, 0.14, 0.04, light, 0, 0.54, 0.16), B(0.74, 0.16, 0.36, light, 0, 0.66, -0.02));
    }
    if (X.hasAcc) {
      t.add(B(0.26, 0.26, 0.04, X.acc, 0, 0.42, 0.175, 0.5));
      for (const ar of [p.armL, p.armR]) ar.add(B(0.26, 0.18, 0.28, X.acc, 0, 0.03, 0, 0.2), B(0.25, 0.06, 0.27, X.acc, 0, -0.3, 0, 0.5));
    }
    if (X.big) {
      for (const [ar, s] of [[p.armL, -1], [p.armR, 1]]) ar.add(rot(B(0.1, 0.24, 0.1, X.hasAcc ? X.acc : BONE, s * 0.08, 0.2, 0), 0, 0, -s * 0.4));
      for (const l of [p.legL, p.legR]) l.add(B(0.26 * W, 0.14, 0.06, darker, 0, -0.3, 0.14));
      t.add(B(0.14, 0.16, 0.1, dark, 0, 0.5, -0.2), B(0.5 * W, 0.06, 0.03, darker, 0, 0.54, 0.16));
    }
    if (def.crown) { // royal: cloak and mantle
      const cl = shade(X.acc ?? 0x8a4ac8, 0.45);
      p.cape = pivot(0, 0.62, -0.17, B(0.8 * W, 1.15, 0.05, cl, 0, -0.56, -0.03), B(0.8 * W, 0.06, 0.055, X.acc ?? GOLD, 0, -1.1, -0.03, 0.4));
      t.add(p.cape, B(0.86 * W, 0.14, 0.44, cl, 0, 0.64, -0.01), B(0.14, 0.14, 0.05, X.acc ?? GOLD, 0, 0.62, 0.2, 0.8));
    }
    const anim = (tm, moving, atk) => {
      const a = moving ? S(tm * 9) * 0.7 : 0, u = wind(atk), v = hit(atk), br = S(tm * 2);
      p.legL.rotation.x = a; p.legR.rotation.x = -a;
      const up = -2.6 * u - 0.9 * v;
      p.armL.rotation.x = -a * 0.8 + up; p.armR.rotation.x = a * 0.8 + up; p.armL.rotation.z = -0.1 - br * 0.03; p.armR.rotation.z = 0.1 + br * 0.03;
      t.rotation.x = 0.14 - 0.28 * u + 0.45 * v + br * 0.015; t.rotation.z = moving ? S(tm * 9) * 0.05 : 0;
      h.rotation.x = -0.06 + 0.2 * u - 0.3 * v; h.rotation.y = moving || atk > 0 ? 0 : S(tm * 1.1) * 0.25;
      p.rig.position.y = moving ? Math.abs(S(tm * 9)) * 0.04 : 0;
      if (p.cape) p.cape.rotation.x = 0.1 + (moving ? 0.3 : 0) + br * 0.03;
    };
    return { g, anim, h: 1.85, r: def.wide ? 0.45 : 0.32, top: [h, 0.44, 0.44] };
  },
  flyer(def, X) {
    const { c, dark, light, darker } = X, g = new THREE.Group(), b = pivot(0, 0, 0), tip = X.acc ?? light;
    b.add(B(0.5, 0.46, 0.56, c, 0, 0.54, 0, 0.25), B(0.38, 0.1, 0.42, light, 0, 0.31, 0, 0.25), B(0.52, 0.1, 0.2, dark, 0, 0.74, 0.2), B(0.14, 0.1, 0.14, X.acc ?? darker, 0, 0.46, 0.32), B(0.06, 0.08, 0.06, BONE, 0, 0.38, 0.33),
      rot(B(0.1, 0.22, 0.08, dark, -0.2, 0.86, -0.02), 0, 0, 0.3), rot(B(0.1, 0.22, 0.08, dark, 0.2, 0.86, -0.02), 0, 0, -0.3), B(0.08, 0.16, 0.08, darker, -0.12, 0.2, 0.04), B(0.08, 0.16, 0.08, darker, 0.12, 0.2, 0.04));
    eyes(b, 0.13, 0.6, 0.285, 0.12, 0.12, X.eye);
    const tail = pivot(0, 0.46, -0.28, B(0.22, 0.16, 0.3, dark, 0, 0, -0.14), B(0.12, 0.1, 0.26, darker, 0, 0, -0.4), B(0.2, 0.04, 0.16, tip, 0, 0, -0.56, X.hasAcc ? 0.5 : 0));
    const [wl, wlo] = mkWing(-1, -0.25, 0.62, 0, 0.5, 0.46, darker, dark, tip), [wr, wro] = mkWing(1, 0.25, 0.62, 0, 0.5, 0.46, darker, dark, tip);
    b.add(tail, wl, wr);
    let w2l = null, w2r = null, halo = null;
    if (X.hasAcc) b.add(B(0.1, 0.2, 0.1, X.acc, 0, 0.88, -0.04, 0.6), B(0.08, 0.14, 0.08, X.acc, 0, 0.84, -0.2, 0.6), B(0.2, 0.2, 0.04, X.acc, 0, 0.52, 0.285, 0.5));
    if (X.big) { // seraph-sized: second wing pair, tail shards
      w2l = mkWing(-1, -0.22, 0.4, -0.1, 0.36, 0.34, darker, dark, tip)[0]; w2r = mkWing(1, 0.22, 0.4, -0.1, 0.36, 0.34, darker, dark, tip)[0];
      b.add(w2l, w2r, rot(B(0.1, 0.3, 0.1, tip, -0.16, 0.24, -0.3, 0.5), 0.6), rot(B(0.1, 0.3, 0.1, tip, 0.16, 0.24, -0.3, 0.5), 0.6));
      halo = pivot(0, 1.14, 0);
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; halo.add(rot(B(0.08, 0.2, 0.08, tip, C(a) * 0.36, 0, S(a) * 0.36, 0.9), 0.3, -a, 0.5)); }
      b.add(halo);
    }
    g.add(b);
    const anim = (t, moving, atk) => {
      const f = S(t * 12), f2 = S(t * 12 - 0.9), u = wind(atk), v = hit(atk);
      wl.rotation.z = -f * 0.65 + u * 0.5; wr.rotation.z = f * 0.65 - u * 0.5; wlo.rotation.z = -f2 * 0.5; wro.rotation.z = f2 * 0.5;
      wl.rotation.y = v * 0.7; wr.rotation.y = -v * 0.7;
      if (w2l) { w2l.rotation.z = f2 * 0.5 + 0.3; w2r.rotation.z = -f2 * 0.5 - 0.3; halo.rotation.y = t * 1.5; halo.position.y = 1.14 + S(t * 2.5) * 0.04; }
      b.position.y = S(t * 3) * 0.06 + u * 0.12; b.rotation.x = (moving ? 0.15 : 0) - u * 0.3 + v * 0.7; b.rotation.z = S(t * 2) * 0.06;
      tail.rotation.x = S(t * 6) * 0.2 - 0.1;
    };
    return { g, anim, h: 0.98, r: 0.42, top: [b, 0.78, 0.4] };
  },
  spider(def, X) {
    const { c, dark, light, darker } = X, g = new THREE.Group(), b = pivot(0, 0, 0), crab = !!def.wide, mark = X.acc ?? light, legs = [];
    const abd = pivot(0, 0.5, -0.12, B(0.72, crab ? 0.36 : 0.5, 0.8, c, 0, 0.02, -0.36), B(0.36, 0.05, 0.5, mark, 0, (crab ? 0.2 : 0.27), -0.36, X.hasAcc ? 0.5 : 0), B(0.5, 0.3, 0.14, dark, 0, -0.02, -0.8), B(0.74, 0.1, 0.3, dark, 0, -0.12, -0.3));
    b.add(B(0.52, 0.3, 0.52, dark, 0, 0.42, 0.2), B(0.4, 0.12, 0.3, c, 0, 0.6, 0.16), abd);
    eyes(b, 0.11, 0.5, 0.465, 0.11, 0.1, X.eye); eyes(b, 0.2, 0.42, 0.465, 0.06, 0.06, X.eye); eyes(b, 0.07, 0.61, 0.315, 0.06, 0.05, X.eye);
    const fl = pivot(-0.1, 0.34, 0.44, B(0.08, 0.2, 0.08, darker, 0, -0.08, 0.02), B(0.05, 0.08, 0.05, X.acc ?? BONE, 0, -0.2, 0.03)), fr = pivot(0.1, 0.34, 0.44, B(0.08, 0.2, 0.08, darker, 0, -0.08, 0.02), B(0.05, 0.08, 0.05, X.acc ?? BONE, 0, -0.2, 0.03));
    b.add(fl, fr);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      const l = pivot(s * 0.22, 0.4, 0.36 - i * 0.16, rot(B(0.42, 0.08, 0.08, dark, s * 0.19, 0.09, 0), 0, 0, s * 0.45), rot(B(0.07, 0.62, 0.07, darker, s * 0.47, -0.11, 0), 0, 0, s * 0.32), B(0.1, 0.1, 0.1, c, s * 0.38, 0.19, 0));
      l.userData.fan = -s * (0.95 - i * 0.62); l.userData.s = s; l.userData.ph = ((i + (s > 0 ? 1 : 0)) % 2) * PI; l.rotation.y = l.userData.fan;
      legs.push(l); g.add(l);
    }
    let cl = null, cr = null, st1 = null, st2 = null;
    if (crab) { // pincers (crab / scorpion)
      const claw = (s) => pivot(s * 0.3, 0.4, 0.4, B(0.12, 0.12, 0.4, dark, s * 0.08, 0, 0.2), B(0.26, 0.2, 0.3, c, s * 0.1, 0, 0.5), B(0.09, 0.1, 0.24, X.acc ?? light, s * 0.18, 0.03, 0.74), B(0.07, 0.08, 0.2, X.acc ?? light, s * 0.02, -0.02, 0.72));
      cl = claw(-1); cr = claw(1); b.add(cl, cr);
    }
    if (def.tail || (crab && X.hasAcc)) { // scorpion stinger arching over the back
      st2 = pivot(0, 0.4, 0, B(0.2, 0.42, 0.2, c, 0, 0.2, 0), B(0.24, 0.2, 0.3, dark, 0, 0.44, 0.1), B(0.1, 0.1, 0.3, X.acc ?? BONE, 0, 0.42, 0.36, X.hasAcc ? 0.7 : 0));
      st1 = pivot(0, 0.14, -0.86, B(0.26, 0.46, 0.26, dark, 0, 0.2, 0), st2); st1.rotation.x = 0.35; st2.rotation.x = 0.7;
      abd.add(st1);
    }
    g.add(b);
    const anim = (t, moving, atk) => {
      const u = wind(atk), v = hit(atk);
      for (let i = 0; i < 8; i++) {
        const l = legs[i], d = l.userData, ph = t * 14 + d.ph, front = i < 2 ? 1 : 0;
        l.rotation.y = d.fan + (moving ? S(ph) * 0.3 : S(t * 1.7 + i) * 0.03);
        l.rotation.z = d.s * ((moving ? Math.max(0, C(ph)) * 0.28 : 0) + front * u * 0.8);
      }
      b.position.y = (moving ? Math.abs(S(t * 14)) * 0.03 : S(t * 2.4) * 0.015) + u * 0.08; b.position.z = -u * 0.1 + v * 0.3; b.rotation.x = -u * 0.12;
      abd.rotation.x = S(t * 3) * 0.05 + u * 0.15;
      fl.rotation.z = -0.1 - Math.max(u, v) * 0.5 - S(t * 5) * 0.06; fr.rotation.z = -fl.rotation.z; fl.rotation.x = fr.rotation.x = -v * 0.6;
      if (cl) { const o = 0.25 + S(t * 2.2) * 0.1 + u * 0.5 - v * 0.7; cl.rotation.y = -o; cr.rotation.y = o; cl.rotation.x = cr.rotation.x = -u * 0.4; }
      if (st1) { st1.rotation.x = 0.35 + S(t * 2) * 0.06 - u * 0.3 + v * 0.5; st2.rotation.x = 0.7 + S(t * 2 + 1) * 0.08 - u * 0.2 + v * 0.7; }
    };
    return { g, anim, h: st1 ? 1.25 : crab ? 0.75 : 0.85, r: 0.62, top: [b, 0.66, 0.36] };
  },
  serpent(def, X) {
    const { c, dark, light, darker } = X, g = new THREE.Group(), segs = [], N = 6, stripe = X.acc ?? dark;
    for (let i = 0; i < N; i++) {
      const w = 0.36 - i * 0.04, s = pivot(0, w * 0.4, 0.1 - i * 0.3, B(w, w * 0.8, 0.36, i % 2 ? c : shade(c, 0.88), 0, 0, 0), B(w * 0.7, 0.04, 0.34, light, 0, -w * 0.4 + 0.01, 0), B(w * 0.5, 0.05, 0.14, stripe, 0, w * 0.4, 0, X.hasAcc ? 0.3 : 0));
      if (i === N - 1) s.add(B(0.1, 0.1, 0.24, X.acc ?? darker, 0, 0, -0.26, X.hasAcc ? 0.5 : 0));
      segs.push(s); g.add(s);
    }
    const jaw = pivot(0, 0.0, 0.0, B(0.3, 0.06, 0.4, light, 0, 0, 0.18));
    const tongue = pivot(0, 0.03, 0.4, B(0.04, 0.02, 0.2, 0xe03050, 0, 0, 0.08), B(0.1, 0.02, 0.05, 0xe03050, 0, 0, 0.2));
    const head = pivot(0, 0.52, 0.08, B(0.38, 0.2, 0.46, c, 0, 0.13, 0.16), B(0.26, 0.12, 0.14, c, 0, 0.1, 0.44), B(0.4, 0.06, 0.2, dark, 0, 0.25, 0.14),
      B(0.04, 0.12, 0.04, BONE, -0.11, -0.0, 0.34), B(0.04, 0.12, 0.04, BONE, 0.11, -0.0, 0.34), jaw, tongue);
    head.add(B(0.03, 0.09, 0.12, X.eye, -0.195, 0.16, 0.24, 1), B(0.03, 0.09, 0.12, X.eye, 0.195, 0.16, 0.24, 1), B(0.08, 0.07, 0.03, X.eye, -0.12, 0.17, 0.395, 1), B(0.08, 0.07, 0.03, X.eye, 0.12, 0.17, 0.395, 1));
    const neck = pivot(0, 0.14, 0.2, B(0.32, 0.56, 0.3, c, 0, 0.26, 0.02), B(0.22, 0.5, 0.04, light, 0, 0.26, 0.17),
      B(0.66, 0.4, 0.06, dark, 0, 0.34, -0.1), B(0.4, 0.26, 0.03, stripe, 0, 0.36, -0.14, X.hasAcc ? 0.4 : 0), head);
    if (X.big) neck.add(B(0.12, 0.14, 0.12, stripe, -0.3, 0.6, -0.1), B(0.12, 0.14, 0.12, stripe, 0.3, 0.6, -0.1), B(0.1, 0.2, 0.1, stripe, 0, 0.62, -0.12));
    g.add(neck);
    const anim = (t, moving, atk) => {
      const u = wind(atk), v = hit(atk), sp = moving ? 9 : 2.5, amp = moving ? 0.16 : 0.07;
      for (let i = 0; i < N; i++) { const ph = t * sp - i * 0.9, s = segs[i]; s.position.x = S(ph) * amp * (0.4 + i * 0.25); s.rotation.y = C(ph) * amp * 2.2; }
      neck.position.x = S(t * sp + 0.6) * amp * 0.3;
      neck.rotation.x = -0.5 * u + 0.95 * v + S(t * 1.8) * 0.04; neck.rotation.z = S(t * 1.6) * 0.1 * (1 - u);
      head.rotation.x = 0.35 * u - 0.75 * v; head.rotation.y = atk > 0 ? 0 : S(t * 1.2) * 0.3;
      jaw.rotation.x = 0.05 + 0.6 * Math.max(u * 0.5, v);
      tongue.scale.z = 0.3 + Math.max(0, S(t * 7)) * (atk > 0 ? 0 : 1); tongue.visible = atk <= 0;
    };
    return { g, anim, h: 1.05, r: 0.45, top: [head, 0.28, 0.36] };
  },
  golem(def, X) {
    const { c, dark, light, darker } = X, g = new THREE.Group(), core = X.acc ?? (X.elem ? X.eye : 0xffa040);
    const leg = (s) => pivot(s * 0.3, 0.62, 0, B(0.34, 0.62, 0.4, dark, 0, -0.3, 0), B(0.42, 0.18, 0.52, c, 0, -0.53, 0.05), B(0.36, 0.1, 0.06, darker, 0, -0.26, 0.2));
    const legL = leg(-1), legR = leg(1);
    const arm = (s) => pivot(s * 0.8, 1.06, 0, B(0.32, 0.5, 0.36, dark, 0, -0.2, 0), B(0.46, 0.62, 0.52, c, 0, -0.74, 0), B(0.48, 0.14, 0.2, light, 0, -1.0, 0.14), B(0.4, 0.26, 0.4, c, s * 0.04, 0.12, 0),
      B(0.5, 0.06, 0.56, core, 0, -0.5, 0, 0.7), B(0.16, 0.14, 0.16, darker, s * 0.12, 0.3, -0.06));
    const armL = arm(-1), armR = arm(1);
    const head = pivot(0, 1.16, 0.12, B(0.42, 0.36, 0.42, c, 0, 0.18, 0), B(0.46, 0.1, 0.16, dark, 0, 0.28, 0.16), B(0.32, 0.1, 0.12, dark, 0, 0.04, 0.18), B(0.2, 0.08, 0.3, darker, 0.06, 0.4, -0.02));
    eyes(head, 0.1, 0.18, 0.215, 0.1, 0.06, X.eye);
    const b = pivot(0, 0.62, 0, B(0.72, 0.26, 0.48, dark, 0, 0.12, 0), B(1.12, 0.72, 0.62, c, 0, 0.6, 0), B(1.32, 0.3, 0.68, light, 0, 1.02, 0), B(0.28, 0.28, 0.05, core, 0, 0.62, 0.31, 1),
      B(0.05, 0.3, 0.04, core, -0.28, 0.5, 0.31, 0.8), B(0.2, 0.05, 0.04, core, 0.3, 0.74, 0.31, 0.8), B(0.5, 0.3, 0.1, darker, 0, 0.56, -0.33), B(0.3, 0.2, 0.3, darker, -0.5, 1.24, -0.06), B(0.2, 0.14, 0.22, dark, 0.52, 1.22, 0.1),
      armL, armR, head);
    if (X.hasAcc) b.add(rot(B(0.14, 0.34, 0.14, X.acc, -0.44, 1.42, 0.02, 0.6), 0, 0, 0.3), rot(B(0.12, 0.26, 0.12, X.acc, 0.5, 1.36, -0.08, 0.6), 0, 0, -0.35), rot(B(0.1, 0.2, 0.1, X.acc, 0.3, 1.3, -0.2, 0.6), -0.3, 0, -0.1));
    if (X.big) b.add(B(0.3, 0.12, 0.05, darker, -0.3, 0.86, 0.32), B(0.24, 0.1, 0.05, darker, 0.34, 0.38, 0.32), B(0.5, 0.16, 0.4, dark, 0, 1.24, -0.16), B(0.12, 0.36, 0.05, darker, 0.1, 0.3, 0.32));
    if (X.mini) { // Boulderback: a mossy boulder and crystals fused to its back, spiked fists
      b.add(B(1.1, 0.8, 0.6, darker, 0, 0.9, -0.52), B(0.8, 0.44, 0.5, dark, 0.04, 1.46, -0.5), B(0.5, 0.3, 0.4, c, -0.1, 1.8, -0.46), B(0.7, 0.08, 0.5, 0x5a8a4a, 0.04, 1.7, -0.5), B(0.3, 0.1, 0.3, 0x5a8a4a, -0.3, 1.34, -0.3), B(0.4, 0.06, 0.3, 0x5a8a4a, -0.1, 1.97, -0.46),
        rot(B(0.14, 0.44, 0.14, core, 0.34, 1.86, -0.5, 0.8), 0, 0.5, -0.3), rot(B(0.1, 0.3, 0.1, core, 0.14, 2.06, -0.6, 0.8), -0.2, 0.5, 0.1), rot(B(0.12, 0.36, 0.12, core, -0.5, 1.5, -0.6, 0.8), -0.3, 0.5, 0.5), rot(B(0.14, 0.3, 0.14, BONE, -0.3, 0.9, -0.86), -1.2, 0, 0), rot(B(0.14, 0.3, 0.14, BONE, 0.3, 1.2, -0.84), -1.2, 0, 0));
      for (const [ar, s] of [[armL, -1], [armR, 1]]) ar.add(rot(B(0.1, 0.22, 0.1, BONE, s * 0.16, -1.14, 0.1), 0, 0, 0), B(0.1, 0.2, 0.1, BONE, -s * 0.1, -1.14, 0.14), B(0.1, 0.1, 0.24, BONE, 0, -0.9, 0.34));
    }
    g.add(legL, legR, b);
    const anim = (t, moving, atk) => {
      const q = S(t * 6), a = moving ? q * 0.45 : 0, u = wind(atk), v = hit(atk), br = S(t * 1.6);
      legL.rotation.x = a; legR.rotation.x = -a;
      b.rotation.z = moving ? q * 0.06 : 0; b.position.y = 0.62 + (moving ? Math.abs(q) * 0.05 : br * 0.012); b.rotation.x = 0.06 - u * 0.3 + v * 0.5;
      const up = -2.5 * u - 0.7 * v;
      armL.rotation.x = -a * 0.5 + up; armR.rotation.x = a * 0.5 + up; armL.rotation.z = -0.08 - br * 0.02 - u * 0.2; armR.rotation.z = 0.08 + br * 0.02 + u * 0.2;
      head.rotation.y = moving || atk > 0 ? 0 : S(t * 0.8) * 0.3; head.rotation.x = 0.2 * u - 0.2 * v;
    };
    return { g, anim, h: 2.25, r: 0.7, top: [head, 0.36, 0.42] };
  },
  wisp(def, X) {
    const { c, light } = X, g = new THREE.Group(), b = pivot(0, 0.8, 0), acc = X.acc ?? light, tails = [];
    const shell = glow(0.62, 0.62, 0.62, c, 0, 0, 0, 0.28);
    const flame = pivot(0, 0.2, 0, B(0.28, 0.16, 0.28, light, 0, 0.06, 0, 0.9), B(0.17, 0.15, 0.17, light, 0.03, 0.2, -0.02, 0.9), B(0.09, 0.12, 0.09, 0xffffff, 0.05, 0.32, -0.04, 1));
    b.add(B(0.42, 0.42, 0.42, c, 0, 0, 0, 0.9), B(0.2, 0.2, 0.03, 0xffffff, 0, -0.04, -0.2, 1), B(0.09, 0.14, 0.03, INK, -0.1, 0.02, 0.215), B(0.09, 0.14, 0.03, INK, 0.1, 0.02, 0.215),
      B(0.1, 0.04, 0.03, INK, 0, -0.12, 0.215), shell, flame);
    if (X.elem) b.add(B(0.05, 0.06, 0.03, X.eye, -0.1, 0.02, 0.225, 1), B(0.05, 0.06, 0.03, X.eye, 0.1, 0.02, 0.225, 1));
    for (let i = 0; i < 3; i++) { const s = 0.26 - i * 0.07, tl = pivot(0, -0.34 - i * 0.2, 0, B(s, s, s, i ? light : c, 0, 0, 0, 0.9)); tails.push(tl); b.add(tl); }
    const orb = pivot(0, 0, 0);
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; orb.add(rot(B(0.1, 0.16, 0.1, acc, C(a) * 0.52, (i - 1) * 0.12, S(a) * 0.52, 1), 0.5, a, 0.4)); }
    if (X.big) for (let i = 0; i < 3; i++) { const a = (i + 0.5) / 3 * PI * 2; orb.add(rot(B(0.08, 0.26, 0.08, acc, C(a) * 0.66, 0.1, S(a) * 0.66, 1), 0.3, a, 0.2)); }
    b.add(orb); g.add(b);
    const anim = (t, moving, atk) => {
      const u = wind(atk), v = hit(atk);
      b.position.y = 0.8 + S(t * 2.4) * 0.1; b.rotation.z = S(t * 1.7) * 0.08; b.rotation.x = moving ? 0.18 : 0;
      shell.rotation.y = t * 0.9; shell.rotation.x = t * 0.6; shell.scale.setScalar(1 + S(t * 5) * 0.06 + u * 0.45 - v * 0.2);
      flame.rotation.z = S(t * 5) * 0.2; flame.scale.y = 1 + S(t * 9) * 0.15 + u * 0.6;
      orb.rotation.y = t * (2 + u * 6); orb.scale.setScalar(1 - u * 0.35 + v * 0.9);
      for (let i = 0; i < 3; i++) { const tl = tails[i]; tl.position.x = S(t * 4 - i * 0.9) * 0.05 * (i + 1); tl.position.z = (moving ? -0.1 : -0.02) * (i + 1) + C(t * 3 - i) * 0.02; }
    };
    return { g, anim, h: 1.35, r: 0.38, top: [b, 0.21, 0.42] };
  },
  treant(def, X) {
    const { c, dark, light, darker } = X, g = new THREE.Group(), leaf = X.acc ?? 0x4f9a3a, leafD = shade(leaf, 0.75), leafL = shade(leaf, 1.25), fruit = X.elem ? X.eye : 0xffd060;
    const leg = (s) => pivot(s * 0.22, 0.5, 0, B(0.3, 0.5, 0.34, dark, 0, -0.22, 0), B(0.38, 0.14, 0.54, darker, 0, -0.43, 0.06), B(0.14, 0.1, 0.3, darker, s * 0.24, -0.45, -0.1), B(0.12, 0.08, 0.2, dark, s * 0.1, -0.46, 0.4));
    const legL = leg(-1), legR = leg(1);
    const arm = (s) => pivot(s * 0.44, 1.0, 0, B(0.2, 0.62, 0.2, c, 0, -0.28, 0), B(0.18, 0.5, 0.18, dark, s * 0.03, -0.8, 0.02), B(0.26, 0.18, 0.26, leaf, s * 0.04, -0.5, 0), B(0.3, 0.2, 0.3, c, 0, 0.04, 0),
      B(0.06, 0.22, 0.06, darker, s * 0.1, -1.14, 0.06), B(0.06, 0.26, 0.06, darker, s * -0.04, -1.16, 0.08), B(0.06, 0.18, 0.06, darker, s * 0.02, -1.12, -0.06));
    const armL = arm(-1), armR = arm(1);
    const canopy = pivot(0, 1.3, 0, B(0.95, 0.5, 0.95, leaf, 0, 0.32, 0), B(0.62, 0.34, 0.62, leafL, 0.04, 0.72, -0.02), B(0.42, 0.36, 0.42, leafD, -0.52, 0.22, 0.12), B(0.38, 0.3, 0.38, leafD, 0.52, 0.38, -0.2), B(0.4, 0.3, 0.4, leafD, 0.1, 0.3, -0.5),
      rot(B(0.08, 0.36, 0.08, darker, -0.34, 0.86, 0.1), 0, 0, 0.5), rot(B(0.08, 0.3, 0.08, darker, 0.36, 0.9, 0), 0, 0, -0.6),
      B(0.1, 0.1, 0.1, fruit, 0.3, 0.2, 0.48, 0.8), B(0.1, 0.1, 0.1, fruit, -0.36, 0.5, 0.36, 0.8), B(0.1, 0.1, 0.1, fruit, 0.44, 0.6, 0.1, 0.8));
    const b = pivot(0, 0.5, 0, B(0.7, 0.62, 0.6, c, 0, 0.3, 0), B(0.6, 0.72, 0.52, c, 0, 0.95, 0), B(0.1, 0.9, 0.05, dark, -0.22, 0.56, 0.3), B(0.08, 0.6, 0.05, dark, 0.26, 0.4, 0.3), B(0.12, 1.0, 0.05, dark, 0.06, 0.6, -0.3),
      B(0.5, 0.09, 0.07, darker, 0, 1.12, 0.265), B(0.26, 0.14, 0.03, INK, 0, 0.76, 0.265), B(0.09, 0.1, 0.16, dark, 0, 0.92, 0.3), B(0.34, 0.1, 0.24, leaf, 0.2, 0.64, 0.24), B(0.2, 0.08, 0.2, leafD, -0.3, 0.3, 0.26),
      B(0.06, 0.06, 0.03, BONE, -0.08, 0.81, 0.275), B(0.06, 0.06, 0.03, BONE, 0.07, 0.71, 0.275), armL, armR, canopy);
    eyes(b, 0.14, 1.01, 0.265, 0.12, 0.1, X.eye);
    if (X.big) { canopy.add(B(0.5, 0.3, 0.5, leafL, -0.3, 0.8, -0.3), B(0.36, 0.26, 0.36, leaf, 0.46, 0.1, 0.4), rot(B(0.1, 0.5, 0.1, darker, 0, 1.0, -0.1), 0.2, 0, 0.1)); b.add(B(0.3, 0.2, 0.1, darker, -0.24, 0.2, 0.32), B(0.16, 0.16, 0.2, dark, 0.38, 0.9, 0.1)); }
    if (X.boss) { // Mossback boss: antlers, mossy beard, a nest, shoulder mushrooms
      for (const s of [-1, 1]) { canopy.add(rot(B(0.1, 0.7, 0.1, darker, s * 0.5, 1.0, 0.1), 0, 0, -s * 0.6), rot(B(0.08, 0.34, 0.08, darker, s * 0.6, 1.3, 0.1), 0, 0, s * 0.3), rot(B(0.07, 0.26, 0.07, darker, s * 0.84, 1.2, 0.1), 0, 0, -s * 1.1)); }
      canopy.add(B(0.3, 0.1, 0.3, 0x8a6a3a, 0.1, 0.94, 0.16), B(0.08, 0.1, 0.08, 0xd8f0ff, 0.06, 1.0, 0.16), B(0.08, 0.1, 0.08, 0xd8f0ff, 0.16, 1.0, 0.2));
      b.add(B(0.44, 0.34, 0.06, 0x6a9a4a, 0, 0.52, 0.29), B(0.3, 0.3, 0.06, 0x5a8a3e, 0, 0.26, 0.3), B(0.14, 0.2, 0.06, 0x6a9a4a, 0, 0.04, 0.3));
      armL.add(B(0.07, 0.12, 0.07, BONE, -0.06, 0.2, 0), B(0.22, 0.08, 0.22, 0xd84040, -0.06, 0.3, 0), B(0.06, 0.03, 0.06, 0xffffff, -0.1, 0.345, 0.04), B(0.05, 0.1, 0.05, BONE, 0.08, 0.18, 0.06), B(0.14, 0.06, 0.14, 0xd84040, 0.08, 0.26, 0.06));
      armR.add(B(0.3, 0.1, 0.3, 0x6a9a4a, 0.02, 0.18, 0), B(0.1, 0.3, 0.06, 0x5a8a3e, 0.12, -0.2, 0.12));
      // an amber heart-knot glowing through cracked bark, hanging moss, and roots clawing at the ground
      b.add(E(0.16, 0.2, 0.04, 0xffb030, 0.02, 0.66, 0.31), B(0.06, 0.3, 0.05, darker, -0.1, 0.66, 0.32), B(0.06, 0.26, 0.05, darker, 0.14, 0.64, 0.32), glow(0.36, 0.4, 0.1, 0xffb030, 0.02, 0.66, 0.32, 0.25));
      for (const [x, z, l] of [[-0.42, 0.3, 0.5], [0.4, 0.34, 0.46], [-0.2, -0.36, 0.4], [0.3, -0.3, 0.44]]) canopy.add(B(0.07, l, 0.07, 0x6a9a4a, x, -0.05 - l / 2, z), B(0.05, l * 0.6, 0.05, 0x5a8a3e, x + 0.06, -0.05 - l * 0.3, z - 0.04));
      for (const s of [-1, 1]) (s < 0 ? armL : armR).add(B(0.05, 0.34, 0.05, 0x6a9a4a, s * -0.08, -0.5, 0.1), B(0.05, 0.24, 0.05, 0x5a8a3e, s * 0.08, -0.72, -0.08));
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.4; g.add(sg(S(a) * 0.62, 0.06, C(a) * 0.62, 0, a, 0, rot(B(0.12, 0.12, 0.5, darker, 0, 0, 0.1), 0.25, 0, 0), B(0.09, 0.09, 0.26, dark, 0, -0.06, 0.4))); }
    }
    g.add(legL, legR, b);
    const anim = (t, moving, atk) => {
      const q = S(t * 5), a = moving ? q * 0.4 : 0, u = wind(atk), v = hit(atk), br = S(t * 1.3);
      legL.rotation.x = a; legR.rotation.x = -a;
      b.rotation.z = moving ? q * 0.05 : br * 0.02; b.rotation.x = 0.04 - u * 0.25 + v * 0.45; b.position.y = 0.5 + (moving ? Math.abs(q) * 0.04 : 0);
      canopy.rotation.z = S(t * 2.2) * 0.05 - (moving ? q * 0.05 : 0); canopy.rotation.x = C(t * 1.7) * 0.04 + v * 0.15;
      armL.rotation.x = -a * 0.6 - 1.3 * u - 0.5 * v; armR.rotation.x = a * 0.6 - 2.7 * u - 0.8 * v;
      armL.rotation.z = -0.12 - br * 0.04; armR.rotation.z = 0.12 + br * 0.04;
    };
    return { g, anim, h: 2.5, r: 0.55, top: [canopy, 0.88, 0.5] };
  },
  drake(def, X) { return drakeBody(X, { wings: def.wings !== false }); },
  elemental(def, X) {
    const { c, dark, light, darker } = X, g = new THREE.Group(), b = pivot(0, 0.2, 0), core = X.acc ?? (X.elem ? X.eye : light), tails = [];
    for (let i = 0; i < 3; i++) { const s = 0.34 - i * 0.1, tl = pivot(0, 0.36 - i * 0.18, 0, rot(B(s, 0.2 - i * 0.03, s, i % 2 ? c : dark, 0, 0, 0), 0, i * 0.5, 0)); tails.push(tl); b.add(tl); }
    const sh = (s) => pivot(s * 0.58, 1.28, 0, B(0.3, 0.24, 0.36, dark, 0, 0, 0), rot(B(0.1, 0.24, 0.1, core, s * 0.06, 0.2, 0, 0.7), 0, 0, -s * 0.3));
    const shL = sh(-1), shR = sh(1);
    const arm = (s) => pivot(s * 0.64, 1.14, 0.04, B(0.22, 0.4, 0.24, c, 0, -0.3, 0), B(0.32, 0.3, 0.34, darker, 0, -0.66, 0), B(0.34, 0.06, 0.36, core, 0, -0.5, 0, 0.7));
    const armL = arm(-1), armR = arm(1);
    const head = pivot(0, 1.4, 0.02, B(0.38, 0.36, 0.38, c, 0, 0.2, 0), B(0.42, 0.08, 0.14, dark, 0, 0.3, 0.16), rot(B(0.1, 0.26, 0.1, core, 0, 0.5, -0.06, 0.7), -0.2), rot(B(0.08, 0.2, 0.08, core, -0.15, 0.44, -0.02, 0.7), -0.1, 0, 0.3), rot(B(0.08, 0.2, 0.08, core, 0.15, 0.44, -0.02, 0.7), -0.1, 0, -0.3));
    eyes(head, 0.1, 0.2, 0.195, 0.1, 0.08, X.eye);
    b.add(B(0.46, 0.3, 0.36, dark, 0, 0.68, 0), B(0.72, 0.46, 0.46, c, 0, 1.04, 0), B(0.24, 0.24, 0.05, core, 0, 1.04, 0.235, 1), B(0.5, 0.06, 0.04, light, 0, 1.22, 0.235), B(0.3, 0.3, 0.08, darker, 0, 1.0, -0.24), shL, shR, armL, armR, head);
    const orb = pivot(0, 0.9, 0);
    const n = X.big ? 6 : 4;
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; orb.add(rot(B(0.12, 0.12, 0.12, i % 2 ? core : light, C(a) * 0.78, (i % 2 ? 0.25 : -0.2), S(a) * 0.78, i % 2 ? 0.8 : 0.3), 0.6, a, 0.6)); }
    b.add(orb); g.add(b);
    // each temple avatar wears its element: rock armour, a flame crown, a tide crest, storm blades
    let fl = null, fin = null;
    const e = X.elem, cl = shade(core, 1.25);
    if (e === 'earth') {
      for (const s of [-1, 1]) { const p = s < 0 ? shL : shR; p.add(rot(B(0.36, 0.3, 0.4, darker, s * 0.06, 0.12, 0), 0.2, 0, s * 0.3), rot(B(0.12, 0.32, 0.12, core, s * 0.14, 0.38, -0.04, 0.8), 0.2, 0, -s * 0.5), rot(B(0.09, 0.22, 0.09, cl, s * 0.02, 0.36, 0.1, 0.8), -0.2, 0, -s * 0.2)); }
      b.add(rot(B(0.16, 0.42, 0.16, core, -0.14, 1.32, -0.3, 0.8), -0.5, 0, 0.2), rot(B(0.12, 0.32, 0.12, cl, 0.16, 1.26, -0.32, 0.8), -0.6, 0, -0.3), rot(B(0.1, 0.24, 0.1, core, 0, 1.1, -0.34, 0.8), -0.8),
        B(0.5, 0.12, 0.1, darker, 0, 0.86, 0.22), B(0.14, 0.14, 0.06, dark, -0.22, 1.2, 0.24), B(0.14, 0.14, 0.06, dark, 0.22, 1.2, 0.24));
      armL.add(B(0.4, 0.12, 0.42, darker, 0, -0.84, 0)); armR.add(B(0.4, 0.12, 0.42, darker, 0, -0.84, 0));
      head.add(B(0.46, 0.1, 0.44, darker, 0, 0.42, 0), B(0.1, 0.06, 0.04, core, 0, 0.18, 0.2, 0.8));
    } else if (e === 'fire') {
      fl = pivot(0, 0.4, 0);
      for (let i = 0; i < 5; i++) { const k = (i - 2) / 2, hh = 0.5 - Math.abs(k) * 0.22; fl.add(rot(B(0.1, hh, 0.1, i % 2 ? core : 0xffe060, k * 0.17, hh / 2, -0.02, 1), -0.1, 0, -k * 0.3)); }
      fl.add(glow(0.5, 0.5, 0.36, core, 0, 0.24, 0, 0.2)); head.add(fl);
      for (const s of [-1, 1]) (s < 0 ? shL : shR).add(rot(B(0.1, 0.34, 0.1, 0xffe060, s * 0.08, 0.3, -0.06, 1), 0, 0, -s * 0.4), rot(B(0.08, 0.24, 0.08, core, s * 0.18, 0.26, 0.06, 1), 0, 0, -s * 0.7));
      b.add(rot(B(0.05, 0.36, 0.04, 0xffe060, -0.12, 1.02, 0.236, 1), 0, 0, 0.4), rot(B(0.05, 0.3, 0.04, 0xffe060, 0.14, 0.96, 0.236, 1), 0, 0, -0.5), B(0.04, 0.24, 0.04, core, 0.26, 1.12, 0.236, 1), B(0.04, 0.2, 0.04, core, -0.27, 0.9, 0.236, 1));
    } else if (e === 'water') {
      fin = pivot(0, 1.1, -0.26);
      for (let i = 0; i < 5; i++) fin.add(rot(B(0.06, 0.34 - i * 0.04, 0.18, i % 2 ? core : cl, 0, 0.1 + i * 0.16, -0.08 - i * 0.07, 0.4), -0.5 - i * 0.12, 0, 0));
      b.add(fin);
      head.add(rot(B(0.06, 0.24, 0.3, core, 0, 0.48, -0.1, 0.5), -0.4), rot(B(0.06, 0.16, 0.2, cl, -0.18, 0.36, -0.02, 0.5), -0.3, 0, 0.5), rot(B(0.06, 0.16, 0.2, cl, 0.18, 0.36, -0.02, 0.5), -0.3, 0, -0.5));
      for (const s of [-1, 1]) (s < 0 ? shL : shR).add(rot(B(0.38, 0.12, 0.42, cl, s * 0.04, 0.16, 0, 0.3), 0, 0, s * 0.35), B(0.12, 0.12, 0.12, 0xffffff, s * 0.16, 0.28, 0.1, 0.6));
      b.add(glow(0.9, 1.0, 0.7, core, 0, 1.0, 0, 0.12));
    } else if (e === 'wind') {
      fin = pivot(0, 1.2, -0.24);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) fin.add(rot(B(0.62 - i * 0.12, 0.06, 0.16, i === 1 ? 0xffffff : core, s * (0.34 + i * 0.12), 0.14 - i * 0.18, -0.1, i === 1 ? 0.8 : 0.5), 0, s * 0.3, s * (0.5 + i * 0.25)));
      b.add(fin);
      head.add(rot(B(0.08, 0.36, 0.08, 0xffffff, 0, 0.52, -0.1, 0.8), -0.6), rot(B(0.06, 0.26, 0.06, core, -0.14, 0.46, -0.06, 0.8), -0.5, 0, 0.4), rot(B(0.06, 0.26, 0.06, core, 0.14, 0.46, -0.06, 0.8), -0.5, 0, -0.4));
      const sash = pivot(0, 0.62, 0); for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; sash.add(rot(B(0.22, 0.04, 0.06, i % 2 ? 0xffffff : core, S(a) * 0.52, S(a * 2) * 0.05, C(a) * 0.52, 0.6), 0, a + PI / 2, 0)); }
      b.add(sash); fl = sash;
    }
    const anim = (t, moving, atk) => {
      const u = wind(atk), v = hit(atk), f = S(t * 2.2);
      if (fl) { if (e === 'fire') { fl.scale.y = 1 + S(t * 11) * 0.12 + u * 0.4; fl.rotation.z = S(t * 7) * 0.08; } else fl.rotation.y = t * 3; }
      if (fin) fin.rotation.x = S(t * 1.8) * 0.12 - u * 0.3;
      b.position.y = 0.2 + f * 0.08; b.rotation.x = (moving ? 0.16 : 0) - u * 0.15 + v * 0.3;
      for (let i = 0; i < 3; i++) { const tl = tails[i]; tl.rotation.y = t * (2 + i) * (i % 2 ? -1 : 1); tl.position.x = S(t * 3 - i) * 0.03 * (i + 1); tl.position.z = moving ? -0.06 * (i + 1) : 0; }
      shL.position.y = 1.28 + S(t * 2.2 + 1) * 0.04; shR.position.y = 1.28 + S(t * 2.2 + 2) * 0.04;
      const up = -2.2 * u - 1.5 * v;
      armL.rotation.x = S(t * 1.7) * 0.12 + up; armR.rotation.x = S(t * 1.7 + 1.5) * 0.12 + up; armL.rotation.z = -0.18 - f * 0.05 + v * 0.3; armR.rotation.z = 0.18 + f * 0.05 - v * 0.3;
      armL.position.y = 1.14 + S(t * 2.2 + 0.5) * 0.05; armR.position.y = 1.14 + S(t * 2.2 + 2.5) * 0.05;
      head.position.y = 1.4 + S(t * 2.2 + 0.8) * 0.03; head.rotation.y = atk > 0 || moving ? 0 : S(t * 0.9) * 0.3;
      orb.rotation.y = t * (1.5 + u * 5); orb.scale.setScalar(1 - u * 0.3 + v * 0.5);
    };
    return { g, anim, h: 2.05, r: 0.5, top: [head, 0.38, 0.38] };
  },
};

// ---------------------------------------------------------------------------------------
// v3 species.  One builder per species key; each returns { g, anim(t, moving, atk, st), h, r, top }.
// Chassis helpers keep the draw-mesh count low: every pivot is one merged mesh after baking.
// ---------------------------------------------------------------------------------------
const G = () => new THREE.Group();
const E = (w, h, d, c, x, y, z) => B(w, h, d, c, x, y, z, 1);
const NOST = {};
const SP = {};
const D = (key, c, acc, eye, f, o) => { SP[key] = { c, acc, eye, f, ...(o || {}) }; };
// translucent lit jelly: boxes merged into one see-through mesh
const gelCache = new Map();
function gel(opacity, ...boxes) {
  const m = boxes.length > 1 ? mergeBoxes(boxes) : boxes[0];
  let mt = gelCache.get(opacity);
  if (!mt) { mt = vcPatch(new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity, depthWrite: false })); gelCache.set(opacity, mt); }
  if (boxes.length > 1) m.material = mt; else { const k = 'g' + m.material.color.getHex() + '_' + opacity; let s = gelCache.get(k); if (!s) { s = new THREE.MeshLambertMaterial({ color: m.material.color, transparent: true, opacity, depthWrite: false }); gelCache.set(k, s); } m.material = s; }
  m.userData.b = 0; m.userData.noShadow = true; m.renderOrder = 1;
  return m;
}
const QL = [[-1, 1], [1, 1], [-1, -1], [1, -1]];
// four-legged chassis: body box w x h x l with its belly at height y, legs lw thick
function quadC(X, w, h, l, y, lw, o = {}) {
  const g = G(), b = pivot(0, 0, 0), legs = [], lx = w / 2 - lw / 2 + (o.lx || 0), lz = l / 2 - lw / 2 - 0.03, lc = o.leg ?? X.dark, fc = o.foot ?? X.darker;
  for (const [sx, sz] of QL) { const lg = pivot(sx * lx, y + 0.05, sz * lz, B(lw, y + 0.05, lw, lc, 0, -(y + 0.05) / 2, 0), B(lw + 0.04, 0.08, lw + 0.08, fc, 0, -y - 0.01, 0.03)); legs.push(lg); g.add(lg); }
  b.add(B(w, h, l, X.c, 0, y + h / 2, 0));
  const head = pivot(0, y + h * (o.hy ?? 0.65), l / 2 + (o.hz ?? -0.04)), tail = pivot(0, y + h * (o.ty ?? 0.75), -l / 2);
  b.add(head, tail); g.add(b);
  return { g, b, legs, head, tail };
}
function gait(L, t, mv, sp, amp) { const a = mv ? S(t * sp) * amp : 0; L[0].rotation.x = a; L[3].rotation.x = a; L[1].rotation.x = -a; L[2].rotation.x = -a; return a; }
// many-legged chassis: n legs a side, folded into four rigid sets that step as two tripods
function bugC(X, n, o) {
  const g = G(), b = pivot(0, 0, 0), sets = [pivot(0, 0, 0), pivot(0, 0, 0), pivot(0, 0, 0), pivot(0, 0, 0)];
  const { bx, by, z0, dz } = o, span = o.span ?? 0.42, th = o.th ?? 0.07, lc = o.leg ?? X.dark, lc2 = o.leg2 ?? X.darker, kh = by + 0.48 * span;
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
    const fan = -s * (o.fan ?? 0.8) * (n > 1 ? 1 - 2 * i / (n - 1) : 0);
    sets[(s > 0 ? 2 : 0) + ((i + (s > 0 ? 1 : 0)) % 2)].add(sg(s * bx, by, z0 - i * dz, 0, fan, 0,
      rot(B(span, th, th, lc, s * 0.44 * span, 0.24 * span, 0), 0, 0, s * 0.5),
      rot(B(th * 0.9, kh / 0.955, th * 0.9, lc2, s * (0.88 * span + 0.155 * kh), 0.48 * span - kh / 2, 0), 0, 0, s * 0.3)));
  }
  for (const st of sets) g.add(st);
  g.add(b);
  return { g, b, sets };
}
function scuttle(sets, t, mv, sp, amp) {
  for (let i = 0; i < 4; i++) { const ph = t * sp + (i % 2 ? PI : 0), st = sets[i]; st.rotation.y = (i < 2 ? 1 : -1) * (mv ? S(ph) * amp : S(t * 1.7 + i) * 0.02); st.position.y = mv ? Math.max(0, C(ph)) * 0.05 : 0; }
}
// two-legged chassis.  o: lh leg length, lw leg width, tw/th/td torso, aw/al arm, hw/hh/hd head
function bipC(X, o) {
  const { lh, lw, tw, th, td, aw, al, hw, hh, hd } = o, lx = o.lx ?? tw / 2 - lw / 2, c = X.c, lc = o.leg ?? X.dark, ac = o.arm ?? c, hc = o.headC ?? c, fc = o.foot ?? X.darker;
  const leg = (s) => pivot(s * lx, lh, 0, B(lw, lh, lw * 1.1, lc, 0, -lh / 2, 0), B(lw + 0.03, 0.1, lw * 1.1 + 0.1, fc, 0, -lh + 0.05, 0.04));
  const legL = leg(-1), legR = leg(1), t = pivot(0, lh, 0, B(tw, th, td, c, 0, th / 2, 0));
  const arm = (s) => pivot(s * (tw / 2 + aw / 2 - 0.01), th - (o.sh ?? 0.1), 0, B(aw, al, aw, ac, 0, -al / 2 + 0.1, 0));
  const armL = arm(-1), armR = arm(1), head = pivot(0, th, o.hz ?? 0, B(hw, hh, hd, hc, 0, hh / 2, 0));
  t.add(armL, armR, head);
  const g = G(); g.add(legL, legR, t);
  return { g, legL, legR, t, armL, armR, head, lh, H: lh + th + hh };
}
// shared biped motion.  mode 0 two-handed smash, 1 right-arm swing / throw, 2 arms held forward, 3 raise both arms (cast)
function bipMove(P, t, mv, u, v, sp, amp, mode) {
  const q = S(t * sp), a = mv ? q * amp : 0, br = S(t * 2);
  P.legL.rotation.x = a; P.legR.rotation.x = -a;
  let l = -a * 0.8, r = a * 0.8;
  if (mode === 0) { const up = -2.6 * u - 0.9 * v; l += up; r += up; }
  else if (mode === 1) r += -2.5 * u - 0.7 * v;
  else if (mode === 2) { l = -1.4 + br * 0.05 - u * 0.6 + v * 0.5; r = -1.4 - br * 0.05 - u * 0.6 + v * 0.5; }
  else { const k = Math.max(u, v); l = lerp(l, -2.8, k); r = lerp(r, -2.8, k); }
  P.armL.rotation.x = l; P.armR.rotation.x = r; P.armL.rotation.z = -0.08 - br * 0.03; P.armR.rotation.z = 0.08 + br * 0.03;
  P.t.position.y = P.lh + (mv ? Math.abs(q) * 0.04 : br * 0.01);
  return q;
}

// ---- zone 0: Valley -------------------------------------------------------------------
D('slime', 0x6cd96c, 0x3f9a3a, 0xffffff, (X) => {
  const { c, dark, light } = X, g = G(), b = pivot(0, 0, 0);
  b.add(B(0.96, 0.16, 0.96, dark, 0, 0.08, 0), B(0.84, 0.5, 0.84, c, 0, 0.4, 0), B(0.56, 0.12, 0.56, light, 0, 0.7, 0),
    B(0.16, 0.18, 0.03, 0xffffff, -0.18, 0.44, 0.425), B(0.16, 0.18, 0.03, 0xffffff, 0.18, 0.44, 0.425), B(0.08, 0.1, 0.03, INK, -0.17, 0.42, 0.435), B(0.08, 0.1, 0.03, INK, 0.17, 0.42, 0.435),
    B(0.2, 0.05, 0.03, shade(c, 0.4), 0, 0.25, 0.425), B(0.1, 0.08, 0.02, 0xffffff, -0.32, 0.62, 0.425), B(0.2, 0.1, 0.2, dark, 0.42, 0.05, 0.42), B(0.18, 0.1, 0.18, dark, -0.44, 0.05, -0.38),
    B(0.05, 0.14, 0.05, X.acc, 0, 0.82, 0), rot(B(0.2, 0.04, 0.12, X.acc, 0.09, 0.9, 0), 0, 0, 0.4));
  g.add(b);
  return { g, h: 0.9, r: 0.48, top: [b, 0.76, 0.5], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), ph = (t * 1.7) % 1, hop = mv ? Math.max(0, S(ph * PI * 1.25)) : 0, sq = mv ? (ph > 0.8 ? (ph - 0.8) * 5 : 0) : S(t * 3) * 0.3 + 0.3;
    b.position.y = hop * 0.42; b.position.z = v * 0.25;
    b.scale.y = 1 + hop * 0.2 - sq * 0.16 + u * 0.25 - v * 0.3; b.scale.x = b.scale.z = 1 - hop * 0.1 + sq * 0.08 - u * 0.1 + v * 0.15;
  } };
});
D('boar', 0x8a5a3a, 0x5a3a24, 0xff4040, (X) => {
  const { c, dark, darker, light, mini } = X, P = quadC(X, 0.62, 0.52, 1.0, 0.26, 0.17, { hy: 0.5 }), { b, head, tail } = P, tk = mini ? 0.34 : 0.17, sc = 0xe0a898;
  b.add(B(0.5, 0.14, 0.7, dark, 0, 0.84, 0.02), B(0.68, 0.3, 0.4, c, 0, 0.64, 0.28), B(0.5, 0.06, 0.8, light, 0, 0.27, 0));
  for (let i = 0; i < 4; i++) b.add(B(0.08, mini ? 0.24 : 0.12, 0.14, darker, 0, mini ? 1.0 : 0.95, 0.34 - i * 0.22));
  head.add(B(0.5, 0.44, 0.36, c, 0, 0, 0.14), B(0.3, 0.24, 0.22, light, 0, -0.1, 0.4), B(0.22, 0.14, 0.04, 0xd88a8a, 0, -0.1, 0.52), B(0.05, 0.06, 0.02, INK, -0.05, -0.1, 0.545), B(0.05, 0.06, 0.02, INK, 0.05, -0.1, 0.545),
    rot(B(0.07, tk, 0.07, BONE, -0.19, -0.14 + tk / 2, 0.42), 0.3, 0, 0.25), rot(B(0.07, tk, 0.07, BONE, 0.19, -0.14 + tk / 2, 0.42), 0.3, 0, -0.25),
    rot(B(0.14, 0.16, 0.05, dark, -0.2, 0.26, 0.02), 0, 0, 0.4), rot(B(0.14, 0.16, 0.05, dark, 0.2, 0.26, 0.02), 0, 0, -0.4), B(0.52, 0.06, 0.1, darker, 0, 0.12, 0.3));
  eyes(head, 0.14, 0.04, 0.325, 0.08, 0.07, X.eye);
  tail.add(B(0.07, 0.07, 0.18, dark, 0, 0.02, -0.08), B(0.09, 0.09, 0.09, darker, 0, 0.1, -0.18));
  if (mini) { // Big Bertha: scarred, tusked, ringed
    b.add(rot(B(0.03, 0.32, 0.05, sc, -0.32, 0.56, 0.12), 0.6), rot(B(0.03, 0.28, 0.05, sc, -0.32, 0.5, -0.08), 0.6), B(0.03, 0.05, 0.34, sc, 0.32, 0.6, -0.1), B(0.72, 0.2, 0.5, darker, 0, 0.82, 0.26),
      rot(B(0.08, 0.22, 0.08, BONE, -0.3, 0.96, 0.3), 0, 0, 0.5), rot(B(0.08, 0.22, 0.08, BONE, 0.3, 0.96, 0.3), 0, 0, -0.5), rot(B(0.08, 0.18, 0.08, BONE, -0.28, 0.94, 0.06), 0, 0, 0.5), rot(B(0.08, 0.18, 0.08, BONE, 0.28, 0.94, 0.06), 0, 0, -0.5));
    head.add(B(0.18, 0.04, 0.04, GOLD, 0, -0.25, 0.54), B(0.04, 0.1, 0.04, GOLD, -0.08, -0.2, 0.54), B(0.04, 0.1, 0.04, GOLD, 0.08, -0.2, 0.54), B(0.03, 0.2, 0.03, sc, 0.14, 0.08, 0.33), B(0.14, 0.08, 0.06, c, -0.24, 0.3, 0.06));
  }
  return { g: P.g, h: mini ? 1.14 : 1.0, r: 0.5, top: [head, 0.24, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 12, 0.7), ch = st.charge ? 1 : 0;
    b.position.y = mv ? Math.abs(a) * 0.05 : S(t * 2) * 0.01; b.rotation.x = ch * 0.1 - u * 0.1 + v * 0.14; b.position.z = -u * 0.12 + v * 0.22;
    head.rotation.x = ch * 0.45 + 0.5 * u - 0.6 * v + (mv || atk > 0 ? 0 : S(t * 1.2) * 0.12 + 0.12); head.rotation.z = u * S(t * 30) * 0.08;
    tail.rotation.y = S(t * 9) * 0.5; if (u > 0) P.legs[0].rotation.x = -0.5 - S(t * 16) * 0.4 * u;
  } };
});
D('wasp', 0xe8c030, 0x2a2420, 0xff4040, (X) => {
  const { c, mini } = X, k = X.acc, g = G(), b = pivot(0, 0.5, 0), wc = 0xe4f6ff;
  b.add(B(0.34, 0.32, 0.36, c, 0, 0, 0.02), B(0.36, 0.1, 0.38, k, 0, 0.12, 0.02), B(0.3, 0.28, 0.24, k, 0, 0.02, 0.3), B(0.1, 0.1, 0.06, c, 0, -0.08, 0.44),
    rot(B(0.03, 0.22, 0.03, k, -0.08, 0.24, 0.38), 0.7), rot(B(0.03, 0.22, 0.03, k, 0.08, 0.24, 0.38), 0.7),
    B(0.04, 0.2, 0.04, k, -0.14, -0.24, 0.1), B(0.04, 0.2, 0.04, k, 0.14, -0.24, 0.1), B(0.04, 0.16, 0.04, k, -0.14, -0.22, -0.06), B(0.04, 0.16, 0.04, k, 0.14, -0.22, -0.06),
    E(0.03, 0.14, 0.14, X.eye, -0.155, 0.05, 0.32), E(0.03, 0.14, 0.14, X.eye, 0.155, 0.05, 0.32));
  const abd = pivot(0, -0.02, -0.16, B(0.3, 0.3, 0.2, c, 0, -0.02, -0.1), B(0.34, 0.34, 0.12, k, 0, -0.03, -0.26), B(0.28, 0.28, 0.16, c, 0, -0.04, -0.4), B(0.2, 0.2, 0.12, k, 0, -0.05, -0.54), B(0.06, 0.06, 0.22, BONE, 0, -0.06, -0.7));
  const wl = pivot(-0.12, 0.17, 0.02, gel(0.55, B(0.56, 0.02, 0.24, wc, -0.3, 0, -0.06))), wr = pivot(0.12, 0.17, 0.02, gel(0.55, B(0.56, 0.02, 0.24, wc, 0.3, 0, -0.06)));
  let w2l = null, w2r = null;
  if (mini) { // Queen Buzz: crown, ruff, swollen abdomen, second wing pair
    abd.scale.set(1.3, 1.3, 1.35);
    abd.add(B(0.36, 0.36, 0.06, 0x8a3ac8, 0, -0.03, -0.18), B(0.1, 0.1, 0.08, 0xffe060, 0, 0.12, -0.3, 0.6));
    b.add(B(0.46, 0.12, 0.16, 0xfff4d8, 0, 0.0, 0.17), B(0.12, 0.08, 0.5, 0xfff4d8, 0, 0.2, 0.02), B(0.3, 0.05, 0.22, GOLD, 0, 0.18, 0.3), B(0.06, 0.12, 0.05, GOLD, -0.12, 0.25, 0.38), B(0.06, 0.16, 0.05, GOLD, 0, 0.27, 0.38), B(0.06, 0.12, 0.05, GOLD, 0.12, 0.25, 0.38), E(0.05, 0.05, 0.04, 0xff4060, 0, 0.3, 0.4));
    w2l = pivot(-0.12, 0.15, -0.1, gel(0.55, B(0.4, 0.02, 0.18, wc, -0.22, 0, -0.06))); w2r = pivot(0.12, 0.15, -0.1, gel(0.55, B(0.4, 0.02, 0.18, wc, 0.22, 0, -0.06))); b.add(w2l, w2r);
  }
  abd.rotation.x = -0.5; b.add(abd, wl, wr); g.add(b);
  return { g, h: 0.95, r: 0.36, fly: 'fly', top: [b, 0.18, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), f = S(t * 42) * 0.75;
    wl.rotation.z = f - 0.15; wr.rotation.z = -f + 0.15; if (w2l) { w2l.rotation.z = -f * 0.8 + 0.2; w2r.rotation.z = f * 0.8 - 0.2; }
    b.position.y = 0.5 + S(t * 6) * 0.03; b.position.x = S(t * 4.3) * 0.05; b.rotation.x = (mv ? 0.25 : 0.08) - u * 0.45 + v * 0.2; b.rotation.z = S(t * 4.3 + 1) * 0.08;
    abd.rotation.x = -0.5 + S(t * 5) * 0.06 - u * 1.0 + v * 0.5;
  } };
}, { fly: 'fly' });
D('bat', 0x4a3a6a, 0x6a5290, 0xffe060, (X) => {
  const { c, darker, light } = X, mem = X.acc, g = G(), b = pivot(0, 0.5, 0);
  b.add(B(0.34, 0.36, 0.3, c, 0, 0, 0), B(0.24, 0.2, 0.04, light, 0, -0.05, 0.155), rot(B(0.12, 0.3, 0.05, c, -0.14, 0.3, 0.02), 0, 0, 0.25), rot(B(0.12, 0.3, 0.05, c, 0.14, 0.3, 0.02), 0, 0, -0.25),
    rot(B(0.06, 0.18, 0.02, 0xd88a9a, -0.14, 0.29, 0.05), 0, 0, 0.25), rot(B(0.06, 0.18, 0.02, 0xd88a9a, 0.14, 0.29, 0.05), 0, 0, -0.25), B(0.1, 0.06, 0.05, darker, 0, 0.02, 0.17),
    B(0.04, 0.07, 0.03, BONE, -0.05, -0.05, 0.165), B(0.04, 0.07, 0.03, BONE, 0.05, -0.05, 0.165), B(0.06, 0.12, 0.06, darker, -0.08, -0.24, 0), B(0.06, 0.12, 0.06, darker, 0.08, -0.24, 0));
  eyes(b, 0.09, 0.09, 0.155, 0.08, 0.07, X.eye);
  const wing = (s) => {
    const o = pivot(s * 0.4, 0, 0, B(0.42, 0.04, 0.05, darker, s * 0.2, 0, 0.14), B(0.4, 0.03, 0.3, mem, s * 0.2, 0, -0.02), B(0.14, 0.03, 0.12, mem, s * 0.3, 0, -0.22), B(0.05, 0.05, 0.1, BONE, s * 0.02, 0.02, 0.2));
    return [pivot(s * 0.17, 0.06, 0, B(0.4, 0.04, 0.06, darker, s * 0.2, 0, 0.14), B(0.4, 0.03, 0.34, mem, s * 0.2, 0, -0.04), B(0.14, 0.03, 0.12, mem, s * 0.1, 0, -0.26), o), o];
  };
  const [wl, wlo] = wing(-1), [wr, wro] = wing(1);
  b.add(wl, wr); g.add(b);
  return { g, h: 0.95, r: 0.4, fly: 'fly', top: [b, 0.42, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), f = S(t * 9), f2 = S(t * 9 - 1.1), fold = v * 0.9;
    wl.rotation.z = -f * 0.8 * (1 - fold) - fold * 0.9; wr.rotation.z = -wl.rotation.z; wlo.rotation.z = -f2 * 0.7 * (1 - fold) - fold * 0.8; wro.rotation.z = -wlo.rotation.z;
    b.position.y = 0.5 - f * 0.07 + u * 0.15; b.rotation.x = (mv ? 0.2 : 0) - u * 0.35 + v * 0.9; b.rotation.z = S(t * 2.3) * 0.1;
  } };
}, { fly: 'fly' });
D('kingslime', 0x58c878, 0xf2c230, 0xffffff, (X) => {
  const { c, dark, light } = X, g = G(), b = pivot(0, 0, 0), deep = shade(c, 0.5);
  // things it swallowed, drifting inside
  const stuff = pivot(0, 0.5, 0, rot(B(0.08, 0.5, 0.05, 0xc8ccd4, -0.28, 0.08, 0.1), 0.3, 0, 0.7), rot(B(0.2, 0.06, 0.06, 0x8a5a2a, -0.4, -0.06, 0.1), 0.3, 0, 0.7), rot(B(0.3, 0.08, 0.08, BONE, 0.25, 0.2, -0.2), 0, 0.5, 0.3), B(0.12, 0.12, 0.1, BONE, 0.34, 0.26, -0.16),
    B(0.12, 0.12, 0.04, GOLD, 0.1, -0.2, 0.3, 0.3), B(0.1, 0.1, 0.04, GOLD, -0.2, 0.28, -0.3, 0.3), rot(B(0.2, 0.14, 0.14, 0x6a4a2a, 0.3, -0.16, 0.24), 0.2, 0.4, 0), B(0.14, 0.2, 0.14, 0x6a4a2a, 0.36, -0.06, 0.2), rot(B(0.22, 0.22, 0.22, BONE, -0.1, 0.0, -0.3), 0.4, 0.4, 0.2));
  b.add(stuff,
    B(0.26, 0.28, 0.03, 0xffffff, -0.28, 0.62, 0.66), B(0.26, 0.28, 0.03, 0xffffff, 0.28, 0.62, 0.66), B(0.13, 0.16, 0.03, INK, -0.26, 0.58, 0.675), B(0.13, 0.16, 0.03, INK, 0.26, 0.58, 0.675),
    rot(B(0.3, 0.06, 0.03, INK, -0.28, 0.82, 0.67), 0, 0, -0.3), rot(B(0.3, 0.06, 0.03, INK, 0.28, 0.82, 0.67), 0, 0, 0.3), B(0.5, 0.1, 0.03, INK, 0, 0.32, 0.66), B(0.08, 0.1, 0.03, BONE, -0.14, 0.36, 0.675), B(0.08, 0.1, 0.03, BONE, 0.14, 0.36, 0.675),
    B(0.3, 0.14, 0.3, dark, 0.62, 0.07, 0.6), B(0.26, 0.12, 0.26, dark, -0.66, 0.06, -0.5), B(0.2, 0.1, 0.2, dark, -0.6, 0.05, 0.66), B(0.22, 0.1, 0.22, dark, 0.56, 0.05, -0.64));
  b.add(gel(0.5, B(1.5, 0.22, 1.5, dark, 0, 0.11, 0), B(1.3, 0.8, 1.3, c, 0, 0.6, 0), B(0.9, 0.18, 0.9, light, 0, 1.08, 0), B(0.2, 0.16, 0.03, 0xffffff, -0.46, 0.9, 0.655), B(0.2, 0.2, 0.2, light, 0.5, 1.08, -0.3), B(0.14, 0.14, 0.14, light, -0.5, 1.06, 0.2)));
  const crown = pivot(0.12, 1.17, 0.05, B(0.3, 0.07, 0.3, GOLD, 0, 0.03, 0), B(0.07, 0.14, 0.07, GOLD, -0.115, 0.12, 0.115), B(0.07, 0.14, 0.07, GOLD, 0.115, 0.12, 0.115), B(0.07, 0.14, 0.07, GOLD, -0.115, 0.12, -0.115), B(0.07, 0.14, 0.07, GOLD, 0.115, 0.12, -0.115),
    B(0.07, 0.18, 0.07, GOLD, 0, 0.14, 0.115), E(0.06, 0.06, 0.04, 0xff4060, 0, 0.07, 0.155), E(0.05, 0.05, 0.05, 0x5ad0ff, 0, 0.26, 0.115));
  crown.rotation.z = -0.16; b.add(crown); g.add(b);
  return { g, h: 1.45, r: 0.75, top: [b, 1.3, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), ph = (t * 1.1) % 1, hop = mv ? Math.max(0, S(ph * PI * 1.25)) : 0, sq = mv ? (ph > 0.8 ? (ph - 0.8) * 5 : 0) : S(t * 2.2) * 0.3 + 0.3;
    b.position.y = hop * 0.3 + v * 0.0; b.scale.y = 1 + hop * 0.14 - sq * 0.1 + u * -0.28 + v * 0.3; b.scale.x = b.scale.z = 1 - hop * 0.07 + sq * 0.05 + u * 0.14 - v * 0.12;
    stuff.rotation.y = t * 0.5; stuff.position.y = 0.52 + S(t * 1.3) * 0.06; stuff.rotation.z = S(t * 0.9) * 0.2;
    crown.rotation.z = -0.16 + S(t * 2.2 + 1) * 0.07; crown.position.y = 1.17 + Math.max(0, -S(t * 2.2)) * 0.03;
  } };
}, { s: 2.6, boss: 1 });

// ---- zone 1: Woods --------------------------------------------------------------------
D('wolf', 0x5d6b4a, 0x4a8a3a, 0xffe060, (X) => {
  const { c, dark, darker, light, mini } = X, th = X.acc, P = quadC(X, 0.42, 0.4, 1.0, 0.46, 0.12, { hy: 0.9, hz: 0.02, ty: 0.8 }), { b, head, tail } = P;
  b.add(B(0.5, 0.5, 0.42, c, 0, 0.72, 0.3), B(0.36, 0.06, 0.5, light, 0, 0.45, -0.2), B(0.3, 0.3, 0.3, dark, 0, 0.84, 0.44));
  for (let i = 0; i < 4; i++) b.add(rot(B(0.07, 0.2, 0.07, th, (i % 2 ? 0.07 : -0.07), 1.0 - i * 0.03, 0.34 - i * 0.24), -0.5, 0, 0));
  const jaw = pivot(0, -0.1, 0.2, B(0.16, 0.05, 0.3, dark, 0, 0, 0.14), B(0.03, 0.06, 0.03, BONE, -0.06, 0.04, 0.26), B(0.03, 0.06, 0.03, BONE, 0.06, 0.04, 0.26));
  head.add(B(0.36, 0.32, 0.3, c, 0, 0.02, 0.12), B(0.2, 0.16, 0.3, c, 0, -0.03, 0.4), B(0.2, 0.05, 0.3, light, 0, -0.09, 0.4), B(0.1, 0.07, 0.05, INK, 0, 0.03, 0.56),
    rot(B(0.1, 0.24, 0.05, dark, -0.13, 0.27, 0.04), 0, 0, 0.15), rot(B(0.1, 0.24, 0.05, dark, 0.13, 0.27, 0.04), 0, 0, -0.15), B(0.44, 0.16, 0.1, light, 0, -0.08, 0.06),
    B(0.03, 0.09, 0.03, BONE, -0.08, -0.12, 0.5), B(0.03, 0.09, 0.03, BONE, 0.08, -0.12, 0.5), jaw);
  eyes(head, 0.1, 0.08, 0.275, 0.08, 0.05, X.eye);
  tail.add(rot(B(0.14, 0.14, 0.4, c, 0, -0.08, -0.16), 0.5), rot(B(0.18, 0.18, 0.26, dark, 0, -0.26, -0.4), 0.5), rot(B(0.1, 0.1, 0.14, light, 0, -0.36, -0.54), 0.5));
  if (mini) { // Old Grimfang: thorn mane, scar, grey muzzle, torn ear, long fangs
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.5; b.add(rot(B(0.08, 0.32, 0.08, i % 2 ? th : darker, S(a) * 0.3, 0.88 + C(a) * 0.3, 0.5), -0.5, 0, -a)); }
    head.add(B(0.21, 0.08, 0.2, 0xc8c8c0, 0, 0.03, 0.46), B(0.03, 0.26, 0.03, 0xe06050, -0.1, 0.08, 0.28), B(0.12, 0.1, 0.06, c, 0.13, 0.34, 0.04), B(0.04, 0.18, 0.04, BONE, -0.09, -0.16, 0.46), B(0.04, 0.18, 0.04, BONE, 0.09, -0.16, 0.46), E(0.1, 0.07, 0.03, X.eye, 0.1, 0.08, 0.28));
    tail.add(rot(B(0.07, 0.16, 0.07, th, 0, -0.2, -0.5), 1.2), rot(B(0.07, 0.16, 0.07, th, 0.1, -0.3, -0.44), 1.2, 0, -0.6), rot(B(0.07, 0.16, 0.07, th, -0.1, -0.3, -0.44), 1.2, 0, 0.6));
    b.add(B(0.03, 0.05, 0.3, 0xe06050, 0.215, 0.7, -0.2), B(0.03, 0.05, 0.24, 0xe06050, 0.215, 0.6, -0.12));
  }
  return { g: P.g, h: mini ? 1.3 : 1.2, r: 0.42, top: [head, 0.18, 0.36], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 11, 0.8), howl = st.cast > 0 && atk <= 0.69 ? st.cast : 0, cr = u * (1 - howl);
    b.position.y = (mv ? S(t * 11 + 1) * 0.05 : S(t * 2) * 0.012) - cr * 0.14 + v * 0.1; b.rotation.x = (mv ? C(t * 11) * 0.06 : 0) + cr * 0.12 - v * 0.3 - howl * 0.15; b.position.z = -cr * 0.1 + v * 0.3;
    head.rotation.x = -howl * 1.0 - 0.2 * cr + 0.3 * v + (mv ? 0 : S(t * 0.7) * 0.05); head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.9) * 0.3;
    jaw.rotation.x = 0.05 + 0.6 * Math.max(v, howl * 0.6); tail.rotation.y = S(t * 3) * 0.3; tail.rotation.x = mv ? -0.5 : -u * 0.4;
    if (v > 0) { P.legs[0].rotation.x = P.legs[1].rotation.x = -0.9 * v; P.legs[2].rotation.x = P.legs[3].rotation.x = 0.7 * v; }
  } };
});
D('sprite', 0x8a6a3a, 0x5cbf4a, 0xb8ff60, (X) => {
  const { c, dark, darker, light } = X, lf = X.acc, P = bipC(X, { lh: 0.24, lw: 0.07, tw: 0.26, th: 0.28, td: 0.22, aw: 0.06, al: 0.4, hw: 0.36, hh: 0.26, hd: 0.34, lx: 0.08, leg: darker, arm: darker, headC: light, sh: 0.06 });
  P.t.add(B(0.2, 0.05, 0.03, dark, 0, 0.1, 0.115), B(0.05, 0.2, 0.03, dark, 0.06, 0.16, 0.115), rot(B(0.12, 0.03, 0.08, lf, -0.12, 0.26, -0.1), 0, 0, 0.5));
  P.head.add(B(0.44, 0.14, 0.42, dark, 0, 0.27, 0), B(0.32, 0.08, 0.3, darker, 0, 0.37, 0), B(0.05, 0.12, 0.05, darker, 0.02, 0.46, 0), rot(B(0.2, 0.03, 0.12, lf, 0.12, 0.54, 0), 0, 0.3, 0.5), rot(B(0.14, 0.03, 0.1, lf, -0.07, 0.5, 0.02), 0, -0.3, -0.6),
    B(0.08, 0.03, 0.03, darker, 0, 0.04, 0.175));
  eyes(P.head, 0.09, 0.13, 0.175, 0.09, 0.11, X.eye);
  for (const [ar, s] of [[P.armL, -1], [P.armR, 1]]) ar.add(rot(B(0.04, 0.12, 0.04, darker, s * 0.04, -0.34, 0), 0, 0, s * 0.6), rot(B(0.04, 0.1, 0.04, darker, -s * 0.03, -0.34, 0.03), 0.4, 0, -s * 0.4));
  const nut = pivot(0, -0.34, 0.04, B(0.12, 0.1, 0.12, 0xb07a3a, 0, 0, 0), B(0.14, 0.05, 0.14, 0x5a3a20, 0, 0.07, 0)); P.armR.add(nut);
  return { g: P.g, h: 1.15, r: 0.26, top: [P.head, 0.4, 0.34], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 15, 0.9, 1);
    P.t.position.y = P.lh + (mv ? Math.abs(q) * 0.1 : Math.max(0, S(t * 3)) * 0.03); P.t.rotation.x = 0.1 - u * 0.3 + v * 0.5; P.t.rotation.z = mv ? q * 0.1 : S(t * 1.6) * 0.06;
    P.head.rotation.z = S(t * 1.6 + 1) * 0.12; P.head.rotation.y = mv ? 0 : S(t * 1.1) * 0.4; nut.visible = atk > 0 && v < 0.4; P.armL.rotation.z = -0.3 - u * 0.5;
  } };
});
D('spider', 0x4a4058, 0xd83a4a, 0xff4040, (X) => {
  const { c, dark, darker, light, mini } = X, P = bugC(X, 4, { bx: 0.2, by: 0.34, z0: 0.34, dz: 0.15, span: 0.46, fan: 0.9, leg2: mini ? X.acc : X.darker }), b = P.b;
  const abd = pivot(0, 0.46, -0.1, B(0.66, 0.52, 0.7, c, 0, 0.06, -0.38), B(0.5, 0.4, 0.14, dark, 0, 0.04, -0.78), B(0.2, 0.05, 0.2, X.acc, 0, 0.33, -0.3, 0.4), B(0.1, 0.05, 0.3, X.acc, 0, 0.33, -0.44, 0.4), B(0.3, 0.05, 0.1, X.acc, 0, 0.33, -0.52, 0.4), B(0.08, 0.08, 0.1, darker, 0, -0.1, -0.86));
  b.add(B(0.46, 0.28, 0.5, dark, 0, 0.4, 0.16), B(0.34, 0.1, 0.3, c, 0, 0.58, 0.12), B(0.08, 0.2, 0.08, darker, -0.1, 0.22, 0.42), B(0.08, 0.2, 0.08, darker, 0.1, 0.22, 0.42), B(0.05, 0.08, 0.05, BONE, -0.1, 0.1, 0.43), B(0.05, 0.08, 0.05, BONE, 0.1, 0.1, 0.43), abd);
  eyes(b, 0.1, 0.47, 0.415, 0.1, 0.09, X.eye); eyes(b, 0.19, 0.4, 0.415, 0.05, 0.05, X.eye); eyes(b, 0.06, 0.59, 0.275, 0.05, 0.05, X.eye);
  if (mini) { // Mother Weaver: egg sacs, back spines, crown of extra eyes
    abd.add(B(0.2, 0.2, 0.2, 0xf0ecd8, -0.2, -0.06, -0.86), B(0.24, 0.24, 0.2, 0xf0ecd8, 0.14, 0.0, -0.9), B(0.16, 0.16, 0.16, 0xf0ecd8, -0.04, 0.2, -0.88), B(0.14, 0.14, 0.14, 0xe0d8c0, 0.24, -0.2, -0.8),
      rot(B(0.08, 0.26, 0.08, X.acc, -0.2, 0.4, -0.2), -0.3, 0, 0.3), rot(B(0.08, 0.26, 0.08, X.acc, 0.2, 0.4, -0.2), -0.3, 0, -0.3), rot(B(0.08, 0.3, 0.08, X.acc, -0.22, 0.4, -0.5), -0.5, 0, 0.3), rot(B(0.08, 0.3, 0.08, X.acc, 0.22, 0.4, -0.5), -0.5, 0, -0.3));
    eyes(b, 0.15, 0.56, 0.35, 0.06, 0.06, X.eye); eyes(b, 0.22, 0.5, 0.3, 0.05, 0.05, X.eye);
    b.add(rot(B(0.07, 0.3, 0.07, darker, -0.16, 0.26, 0.5), -0.5), rot(B(0.07, 0.3, 0.07, darker, 0.16, 0.26, 0.5), -0.5));
  }
  return { g: P.g, h: mini ? 1.0 : 0.9, r: 0.6, top: [b, 0.63, 0.34], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    scuttle(P.sets, t, mv, 15, 0.26);
    b.position.y = (mv ? Math.abs(S(t * 15)) * 0.03 : S(t * 2.4) * 0.015) + u * 0.1; b.position.z = -u * 0.12 + v * 0.3; b.rotation.x = -u * 0.28 + v * 0.1;
    abd.rotation.x = S(t * 3) * 0.05 + u * 0.3 - v * 0.2; P.sets[0].rotation.z = P.sets[3].rotation.z = 0; P.sets[0].position.y += u * 0.1; P.sets[2].position.y += u * 0.1;
  } };
});
D('wisp', 0x58d6e8, 0xffffff, 0xffffff, (X, def) => MOB.wisp(def, X), { fly: 'float' });
D('treant', 0x5a4226, 0x3f9a3f, 0xffd060, (X, def) => { const R = MOB.treant(def, X); R.h = 3.3; return R; }, { s: 2.6, boss: 1 });

// ---- zone 2: Sand ---------------------------------------------------------------------
D('scorpion', 0xc8823c, 0x6a3a1c, 0xff6a2c, (X) => {
  const { c, dark, darker, light, mini } = X, P = bugC(X, 3, { bx: 0.24, by: 0.2, z0: 0.2, dz: 0.2, span: 0.34, fan: 0.6 }), b = P.b, tip = mini ? 0x9aff5a : X.eye;
  b.add(B(0.56, 0.2, 0.4, c, 0, 0.28, 0.26), B(0.62, 0.22, 0.3, dark, 0, 0.3, -0.06), B(0.54, 0.2, 0.26, c, 0, 0.3, -0.32), B(0.4, 0.18, 0.2, dark, 0, 0.3, -0.52), B(0.3, 0.06, 0.5, light, 0, 0.42, 0.0), B(0.1, 0.1, 0.06, darker, -0.1, 0.24, 0.48), B(0.1, 0.1, 0.06, darker, 0.1, 0.24, 0.48));
  eyes(b, 0.12, 0.36, 0.465, 0.08, 0.06, X.eye);
  const claw = (s) => pivot(s * 0.26, 0.28, 0.4, rot(B(0.1, 0.1, 0.4, dark, s * 0.1, 0, 0.16), 0, s * 0.5, 0), B(0.24, 0.16, 0.3, c, s * 0.24, 0, 0.44), B(0.09, 0.1, 0.24, darker, s * 0.32, 0.02, 0.7), B(0.07, 0.08, 0.2, darker, s * 0.16, -0.02, 0.68), ...(mini ? [B(0.06, 0.08, 0.06, BONE, s * 0.36, 0.1, 0.5), B(0.06, 0.08, 0.06, BONE, s * 0.36, 0.1, 0.36), B(0.26, 0.05, 0.1, GOLD, s * 0.24, 0.0, 0.3)] : []));
  const cl = claw(-1), cr = claw(1);
  const st3 = pivot(0, 0.3, 0, B(0.14, 0.3, 0.14, c, 0, 0.14, 0), B(0.2, 0.18, 0.22, dark, 0, 0.34, 0.02), E(0.08, 0.08, 0.26, tip, 0, 0.32, 0.24), ...(mini ? [B(0.16, 0.05, 0.16, GOLD, 0, 0.08, 0), E(0.05, 0.1, 0.05, tip, 0, 0.2, 0.36)] : []));
  const st2 = pivot(0, 0.34, 0, B(0.17, 0.34, 0.17, dark, 0, 0.16, 0), st3, ...(mini ? [B(0.19, 0.05, 0.19, GOLD, 0, 0.1, 0)] : []));
  const st1 = pivot(0, 0.34, -0.6, B(0.2, 0.38, 0.2, c, 0, 0.16, 0), st2);
  if (mini) { // Queen Sting: fan crest, gold bands, venom-green stinger
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.42; b.add(rot(B(0.1, 0.34 - Math.abs(i - 2) * 0.05, 0.05, i % 2 ? darker : X.acc, S(a) * 0.26, 0.46 + C(a) * 0.14, 0.2), -0.3, 0, -a)); }
    b.add(B(0.64, 0.05, 0.06, GOLD, 0, 0.42, -0.06), B(0.56, 0.05, 0.06, GOLD, 0, 0.41, -0.32), E(0.1, 0.06, 0.04, 0xff4060, 0, 0.44, 0.44));
  }
  b.add(cl, cr, st1);
  return { g: P.g, h: 0.9, r: 0.6, top: [b, 0.42, 0.36], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk);
    scuttle(P.sets, t, mv, 16, 0.3);
    b.position.y = mv ? Math.abs(S(t * 16)) * 0.02 : 0; b.position.z = -u * 0.1 + v * 0.22 + (st.charge ? 0.06 : 0);
    const o = 0.2 + S(t * 2.2) * 0.12 + u * 0.5 - v * 0.6; cl.rotation.y = -o; cr.rotation.y = o; cl.rotation.x = cr.rotation.x = -u * 0.5 - (st.charge ? 0.3 : 0);
    st1.rotation.x = 0.5 + S(t * 2) * 0.05 - u * 0.35 + v * 0.3; st2.rotation.x = 0.8 + S(t * 2 + 1) * 0.07 - u * 0.2 + v * 0.5; st3.rotation.x = 0.9 + S(t * 2 + 2) * 0.1 - u * 0.5 + v * 0.7;
  } };
});
D('mummy', 0xd8c8a0, 0x3a8a8a, 0x5affd0, (X) => {
  const { c, dark, darker, mini } = X, skin = 0x4a4038, P = bipC(X, { lh: 0.62, lw: 0.2, tw: 0.5, th: 0.6, td: 0.28, aw: 0.17, al: 0.66, hw: 0.42, hh: 0.42, hd: 0.4, leg: c, arm: c, lx: 0.13 });
  P.t.add(rot(B(0.52, 0.06, 0.3, dark, 0, 0.14, 0), 0, 0, 0.2), rot(B(0.52, 0.06, 0.3, dark, 0, 0.34, 0), 0, 0, -0.25), rot(B(0.52, 0.05, 0.3, dark, 0, 0.5, 0), 0, 0, 0.12), B(0.14, 0.12, 0.02, skin, 0.1, 0.24, 0.142), B(0.06, 0.3, 0.03, c, -0.2, -0.16, 0.15));
  P.head.add(rot(B(0.44, 0.05, 0.42, dark, 0, 0.1, 0), 0, 0, 0.15), rot(B(0.44, 0.05, 0.42, dark, 0, 0.32, 0), 0, 0, -0.12), B(0.3, 0.1, 0.02, skin, 0, 0.21, 0.202), E(0.09, 0.07, 0.03, X.eye, mini ? -0.09 : 0.08, 0.21, 0.21), B(0.06, 0.26, 0.03, c, -0.2, -0.1, -0.2), ...(mini ? [E(0.09, 0.07, 0.03, X.eye, 0.09, 0.21, 0.21)] : []));
  for (const l of [P.legL, P.legR]) l.add(rot(B(0.22, 0.05, 0.24, dark, 0, -0.2, 0), 0, 0, 0.2), rot(B(0.22, 0.05, 0.24, dark, 0, -0.42, 0), 0, 0, -0.2));
  for (const [ar, s] of [[P.armL, -1], [P.armR, 1]]) ar.add(rot(B(0.19, 0.05, 0.19, dark, 0, -0.14, 0), 0, 0, s * 0.3), rot(B(0.19, 0.05, 0.19, dark, 0, -0.36, 0), 0, 0, -s * 0.3), B(0.15, 0.1, 0.15, skin, 0, -0.6, 0));
  const wrap = pivot(0, -0.5, -0.06, B(0.05, 0.36, 0.03, c, 0.05, -0.16, 0), B(0.05, 0.2, 0.03, dark, -0.04, -0.08, 0)); P.armL.add(wrap);
  if (mini) { // Pharaoh Dustwrap: striped headdress, collar, crook
    const bl = X.acc;
    P.head.add(B(0.5, 0.16, 0.46, GOLD, 0, 0.4, -0.02), B(0.5, 0.06, 0.47, bl, 0, 0.4, -0.02), B(0.14, 0.56, 0.1, GOLD, -0.27, 0.12, 0.04), B(0.14, 0.56, 0.1, GOLD, 0.27, 0.12, 0.04), B(0.15, 0.06, 0.11, bl, -0.27, 0.22, 0.04), B(0.15, 0.06, 0.11, bl, 0.27, 0.22, 0.04), B(0.15, 0.06, 0.11, bl, -0.27, 0.02, 0.04), B(0.15, 0.06, 0.11, bl, 0.27, 0.02, 0.04),
      B(0.46, 0.5, 0.08, GOLD, 0, 0.16, -0.22), B(0.06, 0.16, 0.08, GOLD, 0, 0.5, 0.2), E(0.06, 0.06, 0.05, 0xff4060, 0, 0.58, 0.22), B(0.1, 0.22, 0.08, bl, 0, -0.12, 0.2));
    P.t.add(B(0.6, 0.12, 0.34, GOLD, 0, 0.56, 0), B(0.4, 0.08, 0.03, bl, 0, 0.47, 0.15), B(0.56, 0.22, 0.32, 0xf0ecd8, 0, -0.06, 0), B(0.14, 0.32, 0.03, GOLD, 0, -0.1, 0.165));
    P.armR.add(B(0.05, 1.3, 0.05, GOLD, 0, -0.3, 0.14), B(0.05, 0.05, 0.2, GOLD, 0, 0.36, 0.22), B(0.05, 0.14, 0.05, GOLD, 0, 0.3, 0.3), B(0.06, 0.08, 0.06, bl, 0, 0.1, 0.14), B(0.06, 0.08, 0.06, bl, 0, -0.14, 0.14), B(0.2, 0.06, 0.2, GOLD, 0, -0.44, 0));
    P.armL.add(B(0.2, 0.06, 0.2, GOLD, 0, -0.44, 0));
  }
  return { g: P.g, h: mini ? 1.95 : 1.7, r: 0.34, top: [P.head, 0.44, 0.42], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 5, 0.32, 2);
    if (mini) P.armR.rotation.x = -0.5 - u * 1.9 - v * 0.6;
    P.t.rotation.x = 0.18 - u * 0.2 + v * 0.35; P.t.rotation.z = (mv ? q * 0.09 : S(t * 1.1) * 0.03); P.head.rotation.z = 0.16 + S(t * 0.8) * 0.06; P.head.rotation.x = -0.1;
    P.legR.rotation.x *= 0.4; wrap.rotation.x = 1.3 + S(t * 3) * 0.2; wrap.rotation.z = S(t * 2.2) * 0.2;
  } };
});
D('sandworm', 0xd8a860, 0x9a5a30, 0xff6a2c, (X) => {
  const { c, dark, darker, light } = X, ring = X.acc, g = G(), segs = [], N = 5, sand = 0xe0c488;
  g.add(B(0.3, 0.12, 0.3, sand, 0.42, 0.06, 0.2), B(0.34, 0.16, 0.3, sand, -0.4, 0.08, 0.1), B(0.3, 0.12, 0.32, sand, 0.1, 0.06, -0.44), B(0.26, 0.1, 0.26, shade(sand, 0.85), -0.2, 0.05, 0.46), B(0.24, 0.1, 0.24, shade(sand, 0.85), 0.36, 0.05, -0.26), B(0.2, 0.08, 0.2, sand, -0.44, 0.04, -0.34));
  let par = g;
  for (let i = 0; i < N; i++) {
    const w = 0.52 - i * 0.03, s = pivot(0, i ? 0.3 : 0.02, 0, B(w, 0.3, w, i % 2 ? c : shade(c, 0.9), 0, 0.15, 0), B(w + 0.04, 0.07, w + 0.04, ring, 0, 0.02, 0), B(w * 0.6, 0.26, 0.03, light, 0, 0.16, w / 2 + 0.005));
    if (i === 2 || i === 3) s.add(rot(B(0.06, 0.14, 0.06, darker, -w / 2 - 0.03, 0.18, 0), 0, 0, 0.8), rot(B(0.06, 0.14, 0.06, darker, w / 2 + 0.03, 0.18, 0), 0, 0, -0.8));
    segs.push(s); par.add(s); par = s;
  }
  const head = pivot(0, 0.3, 0, B(0.46, 0.16, 0.46, c, 0, 0.08, 0), B(0.34, 0.06, 0.34, 0x3a1418, 0, 0.17, 0), E(0.14, 0.04, 0.14, 0xff5a3a, 0, 0.19, 0));
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; head.add(rot(B(0.07, 0.16, 0.05, BONE, S(a) * 0.19, 0.22, C(a) * 0.19), 0, a, 0)); }
  for (const [x, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) head.add(E(0.07, 0.06, 0.07, X.eye, x * 0.22, 0.08, z * 0.22));
  par.add(head);
  return { g, h: 1.85, r: 0.42, mound: sand, top: [head, 0.2, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    for (let i = 0; i < N; i++) { const s = segs[i]; s.rotation.x = (i ? 0.12 : 0.05) + S(t * 2 - i * 0.7) * 0.07 - u * 0.22 + v * 0.32; s.rotation.z = S(t * 1.5 - i * 0.6) * (mv ? 0.14 : 0.07); }
    head.rotation.x = 0.5 + u * 0.3 + v * 0.3 + S(t * 3) * 0.05; head.scale.y = 1 + u * 0.5;
  } };
});
D('cactus', 0x4a9a4a, 0xff6aa0, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, g = G(), b = pivot(0, 0.2, 0);
  const leg = (s) => pivot(s * 0.14, 0.22, 0, B(0.2, 0.22, 0.22, dark, 0, -0.1, 0), B(0.24, 0.08, 0.3, darker, 0, -0.18, 0.03)), legL = leg(-1), legR = leg(1);
  b.add(B(0.52, 1.2, 0.46, c, 0, 0.6, 0), B(0.4, 0.12, 0.36, c, 0, 1.26, 0), B(0.08, 1.2, 0.48, dark, -0.13, 0.6, 0), B(0.08, 1.2, 0.48, dark, 0.13, 0.6, 0), B(0.54, 1.1, 0.08, dark, 0, 0.6, 0),
    B(0.12, 0.14, 0.03, INK, -0.12, 0.92, 0.245), B(0.12, 0.14, 0.03, INK, 0.12, 0.92, 0.245), E(0.06, 0.07, 0.03, X.eye, -0.12, 0.92, 0.25), E(0.06, 0.07, 0.03, X.eye, 0.12, 0.92, 0.25), B(0.26, 0.08, 0.03, INK, 0, 0.7, 0.245), B(0.06, 0.05, 0.03, light, -0.06, 0.72, 0.25), B(0.06, 0.05, 0.03, light, 0.07, 0.68, 0.25),
    B(0.18, 0.06, 0.18, X.acc, 0.06, 1.35, 0.02), B(0.08, 0.06, 0.08, 0xffe060, 0.06, 1.39, 0.02));
  for (const [x, y, z] of [[-0.27, 0.4, 0.1], [0.27, 0.56, -0.1], [-0.27, 1.0, -0.08], [0.27, 1.1, 0.1], [0, 0.3, 0.24], [0.1, 1.14, 0.24], [-0.14, 0.5, -0.24], [0.1, 0.9, -0.24]]) b.add(B(x ? 0.06 : 0.03, 0.03, x ? 0.03 : 0.06, BONE, x, y, z));
  const arm = (s, y, up) => pivot(s * 0.26, y, 0, B(0.3, 0.2, 0.22, c, s * 0.14, 0, 0), B(0.2, up, 0.22, c, s * 0.28, up / 2 - 0.1, 0), B(0.06, up * 0.8, 0.24, dark, s * 0.28, up / 2, 0), B(0.05, 0.03, 0.03, BONE, s * 0.4, up * 0.6, 0), B(0.03, 0.03, 0.05, BONE, s * 0.28, up * 0.4, 0.12), B(0.14, 0.06, 0.16, c, s * 0.28, up - 0.08, 0));
  const armL = arm(-1, 0.56, 0.52), armR = arm(1, 0.78, 0.44);
  b.add(armL, armR); g.add(legL, legR, b);
  return { g, h: 1.62, r: 0.42, top: [b, 1.32, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = S(t * 6), a = mv ? q : 0, sh = u * S(t * 40) * 0.03;
    legL.rotation.x = a * 0.5; legR.rotation.x = -a * 0.5; b.rotation.z = a * 0.12 + S(t * 1.3) * 0.02 + sh; b.position.y = 0.2 + (mv ? Math.abs(q) * 0.04 : 0) - u * 0.06;
    const p = 1 + u * 0.14 - v * 0.1; b.scale.set(p, 1 - u * 0.06 + v * 0.08, p);
    armL.rotation.z = S(t * 1.7) * 0.05 + u * 0.5 - v * 0.9; armR.rotation.z = -S(t * 1.7 + 1) * 0.05 - u * 0.5 + v * 0.9;
  } };
});
D('scorpionking', 0x8c5a1e, 0xffc93c, 0xff6a2c, (X) => {
  const { c, dark, darker, light } = X, gd = X.acc, P = bugC(X, 4, { bx: 0.36, by: 0.34, z0: 0.3, dz: 0.24, span: 0.5, th: 0.1, fan: 0.7 }), b = P.b;
  b.add(B(0.8, 0.34, 0.5, c, 0, 0.5, 0.16), B(0.9, 0.36, 0.4, dark, 0, 0.52, -0.24), B(0.76, 0.32, 0.36, c, 0, 0.5, -0.58), B(0.56, 0.28, 0.3, dark, 0, 0.5, -0.88), B(0.94, 0.06, 0.08, gd, 0, 0.71, -0.24, 0.25), B(0.8, 0.06, 0.08, gd, 0, 0.67, -0.58, 0.25),
    rot(B(0.12, 0.3, 0.12, darker, -0.3, 0.8, -0.24), 0, 0, 0.4), rot(B(0.12, 0.3, 0.12, darker, 0.3, 0.8, -0.24), 0, 0, -0.4), rot(B(0.1, 0.24, 0.1, darker, -0.24, 0.76, -0.58), 0, 0, 0.4), rot(B(0.1, 0.24, 0.1, darker, 0.24, 0.76, -0.58), 0, 0, -0.4));
  // upright armoured torso with a crowned, horned head
  const head = pivot(0, 0.62, 0.04, B(0.34, 0.3, 0.34, dark, 0, 0.15, 0), B(0.38, 0.08, 0.14, darker, 0, 0.24, 0.13), B(0.2, 0.1, 0.1, c, 0, 0.03, 0.17), B(0.05, 0.12, 0.05, BONE, -0.08, -0.04, 0.19), B(0.05, 0.12, 0.05, BONE, 0.08, -0.04, 0.19),
    rot(B(0.09, 0.34, 0.09, BONE, -0.22, 0.36, -0.02), 0, 0, 0.6), rot(B(0.09, 0.34, 0.09, BONE, 0.22, 0.36, -0.02), 0, 0, -0.6), B(0.36, 0.07, 0.36, gd, 0, 0.32, 0, 0.3), B(0.07, 0.16, 0.07, gd, 0, 0.42, 0.15, 0.3), B(0.07, 0.12, 0.07, gd, -0.15, 0.4, 0.15, 0.3), B(0.07, 0.12, 0.07, gd, 0.15, 0.4, 0.15, 0.3), B(0.07, 0.12, 0.07, gd, -0.15, 0.4, -0.15, 0.3), B(0.07, 0.12, 0.07, gd, 0.15, 0.4, -0.15, 0.3), E(0.06, 0.06, 0.04, 0xff4060, 0, 0.33, 0.19));
  eyes(head, 0.09, 0.17, 0.175, 0.09, 0.06, X.eye);
  const claw = (s) => pivot(s * 0.44, 0.5, 0.02, B(0.24, 0.24, 0.26, darker, 0, 0.02, 0), rot(B(0.16, 0.16, 0.56, dark, s * 0.1, -0.1, 0.26), 0.3, s * 0.3, 0), B(0.4, 0.3, 0.44, c, s * 0.24, -0.22, 0.66), B(0.14, 0.14, 0.4, light, s * 0.36, -0.16, 1.04), B(0.12, 0.1, 0.34, light, s * 0.12, -0.26, 1.0), B(0.42, 0.06, 0.1, gd, s * 0.24, -0.22, 0.5, 0.25),
    B(0.08, 0.12, 0.08, BONE, s * 0.42, -0.04, 0.7), B(0.08, 0.12, 0.08, BONE, s * 0.42, -0.04, 0.52));
  const cl = claw(-1), cr = claw(1);
  const torso = pivot(0, 0.6, 0.3, B(0.5, 0.3, 0.36, dark, 0, 0.12, 0), B(0.7, 0.4, 0.42, c, 0, 0.42, 0), B(0.4, 0.3, 0.04, gd, 0, 0.42, 0.215, 0.2), E(0.12, 0.12, 0.03, X.eye, 0, 0.44, 0.24), B(0.3, 0.12, 0.04, light, 0, 0.16, 0.19), head, cl, cr);
  const st3 = pivot(0, 0.5, 0, B(0.22, 0.44, 0.22, c, 0, 0.2, 0), B(0.34, 0.3, 0.36, dark, 0, 0.5, 0.04), E(0.12, 0.12, 0.44, X.eye, 0, 0.5, 0.4), E(0.07, 0.07, 0.12, 0xffffff, 0, 0.5, 0.66), B(0.26, 0.06, 0.26, gd, 0, 0.3, 0, 0.25));
  const st2 = pivot(0, 0.52, 0, B(0.26, 0.5, 0.26, dark, 0, 0.24, 0), B(0.3, 0.06, 0.3, gd, 0, 0.14, 0, 0.25), B(0.08, 0.14, 0.08, BONE, 0, 0.3, -0.16), st3);
  const st1 = pivot(0, 0.56, -0.96, B(0.32, 0.56, 0.32, c, 0, 0.26, 0), B(0.1, 0.16, 0.1, BONE, 0, 0.3, -0.2), st2);
  b.add(torso, st1);
  return { g: P.g, h: 2.0, r: 0.85, mound: 0xe0c488, top: [head, 0.46, 0.3], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), br = S(t * 1.8);
    scuttle(P.sets, t, mv, 11, 0.24);
    b.position.y = mv ? Math.abs(S(t * 11)) * 0.03 : br * 0.01; b.position.z = -u * 0.12 + v * 0.26;
    torso.rotation.x = 0.06 + br * 0.03 - u * 0.25 + v * 0.4 + (st.charge ? 0.3 : 0); head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.8) * 0.3;
    const o = 0.15 + S(t * 1.6) * 0.12 + u * 0.5 - v * 0.5; cl.rotation.y = -o; cr.rotation.y = o; cl.rotation.x = -u * 0.9 + v * 0.3 + br * 0.04; cr.rotation.x = -u * 0.9 + v * 0.3 - br * 0.04;
    st1.rotation.x = 0.35 + br * 0.05 - u * 0.3 + v * 0.3; st2.rotation.x = 0.7 + S(t * 1.8 + 1) * 0.06 - u * 0.2 + v * 0.5; st3.rotation.x = 0.85 + S(t * 1.8 + 2) * 0.08 - u * 0.5 + v * 0.7;
  } };
}, { s: 2.5, boss: 1 });

// ---- zone 3: Water --------------------------------------------------------------------
D('crab', 0xd9573c, 0xf4d8b8, 0x3cb8ff, (X) => {
  const { c, dark, darker, light } = X, pale = X.acc, P = bugC(X, 3, { bx: 0.4, by: 0.2, z0: 0.12, dz: 0.16, span: 0.28, fan: 0.3 }), b = P.b;
  b.add(B(0.92, 0.26, 0.56, c, 0, 0.32, 0), B(0.7, 0.1, 0.42, light, 0, 0.5, -0.02), B(0.8, 0.08, 0.5, pale, 0, 0.17, 0), B(0.16, 0.08, 0.08, darker, 0.2, 0.52, -0.1), B(0.12, 0.06, 0.1, darker, -0.24, 0.53, 0.04),
    B(0.05, 0.26, 0.05, dark, -0.16, 0.56, 0.24), B(0.05, 0.26, 0.05, dark, 0.16, 0.56, 0.24), B(0.11, 0.11, 0.11, 0xffffff, -0.16, 0.72, 0.25), B(0.11, 0.11, 0.11, 0xffffff, 0.16, 0.72, 0.25), E(0.06, 0.07, 0.03, INK, -0.16, 0.72, 0.31), E(0.06, 0.07, 0.03, INK, 0.16, 0.72, 0.31),
    B(0.2, 0.05, 0.03, darker, 0, 0.26, 0.285));
  const claw = (s, k) => pivot(s * 0.44, 0.34, 0.2, rot(B(0.12, 0.3, 0.12, dark, s * 0.06, 0.1, 0.06), 0.3, 0, -s * 0.4), B(0.3 * k, 0.3 * k, 0.22 * k, c, s * 0.16, 0.36, 0.14), B(0.12 * k, 0.26 * k, 0.2 * k, pale, s * (0.16 + 0.1 * k), 0.36 + 0.26 * k, 0.14), B(0.1 * k, 0.2 * k, 0.18 * k, pale, s * (0.16 - 0.09 * k), 0.36 + 0.22 * k, 0.14));
  const cl = claw(-1, 0.8), cr = claw(1, 1.25);
  b.add(cl, cr);
  return { g: P.g, h: 1.1, r: 0.56, top: [b, 0.55, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    scuttle(P.sets, t, mv, 18, 0.2);
    b.position.x = mv ? S(t * 9) * 0.07 : 0; b.position.y = mv ? Math.abs(S(t * 18)) * 0.02 : S(t * 2) * 0.01; b.rotation.z = mv ? S(t * 9) * 0.06 : 0; b.position.z = v * 0.2;
    cl.rotation.x = S(t * 3) * 0.12 - u * 0.5 + v * 0.9; cr.rotation.x = S(t * 3 + 2) * 0.12 - u * 0.7 + v * 1.1; cl.rotation.z = 0.15 + S(t * 4) * 0.1; cr.rotation.z = -0.15 - S(t * 4 + 1) * 0.1;
  } };
});
D('jelly', 0x7ad8ff, 0xff8ad0, 0xffffff, (X) => {
  const { c, light } = X, g = G(), b = pivot(0, 1.15, 0), tent = [];
  const bell = pivot(0, 0, 0, gel(0.6, B(0.78, 0.14, 0.78, c, 0, -0.04, 0), B(0.7, 0.26, 0.7, c, 0, 0.14, 0), B(0.5, 0.14, 0.5, light, 0, 0.33, 0), B(0.28, 0.08, 0.28, light, 0, 0.43, 0)));
  const core = pivot(0, 0.1, 0, E(0.26, 0.22, 0.26, X.acc, 0, 0, 0), E(0.14, 0.12, 0.14, 0xffffff, 0, 0.14, 0), B(0.07, 0.09, 0.03, INK, -0.12, 0.02, 0.355), B(0.07, 0.09, 0.03, INK, 0.12, 0.02, 0.355));
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; bell.add(B(0.14, 0.1, 0.14, i % 2 ? X.acc : light, S(a) * 0.36, -0.14, C(a) * 0.36, 0.3)); }
  for (let i = 0; i < 4; i++) {
    const a = i / 4 * PI * 2 + 0.78, tl = pivot(S(a) * 0.22, -0.14, C(a) * 0.22, B(0.09, 0.3, 0.09, c, 0, -0.15, 0), B(0.07, 0.3, 0.07, X.acc, 0.02, -0.44, 0, 0.3), B(0.05, 0.26, 0.05, c, -0.01, -0.7, 0.02), E(0.07, 0.07, 0.07, X.acc, -0.01, -0.86, 0.02));
    tl.userData.a = a; tent.push(tl); b.add(tl);
  }
  b.add(core, bell); g.add(b);
  return { g, h: 1.5, r: 0.42, fly: 'float', top: [b, 0.46, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), p = S(t * 3.2), k = 1 + p * 0.08 - u * 0.2 + v * 0.3;
    b.position.y = 1.15 + S(t * 3.2 - 1.2) * 0.09 + u * 0.15 - v * 0.2; bell.scale.set(k, 1 - p * 0.1 + u * 0.25 - v * 0.2, k); b.rotation.x = mv ? 0.25 : 0;
    core.scale.setScalar(1 + S(t * 6) * 0.06 + u * 0.5);
    for (let i = 0; i < 4; i++) { const tl = tent[i], a = tl.userData.a, sw = 0.12 + p * 0.14 + v * 0.9 - u * 0.1; tl.rotation.x = -C(a) * sw + S(t * 2 + i) * 0.08 - (mv ? 0.3 : 0); tl.rotation.z = S(a) * sw; }
  } };
}, { fly: 'float' });
D('sailor', 0x2c4a6a, 0x7ab8a8, 0x9be8d8, (X) => {
  const { c, dark, darker, light, mini } = X, skin = X.acc, P = bipC(X, { lh: 0.6, lw: 0.2, tw: 0.48, th: 0.56, td: 0.28, aw: 0.17, al: 0.62, hw: 0.42, hh: 0.42, hd: 0.4, leg: 0x4a4038, headC: skin, lx: 0.13 });
  P.t.add(B(0.3, 0.4, 0.02, 0xe8e0d0, 0, 0.3, 0.142), B(0.3, 0.06, 0.03, 0xb04040, 0, 0.42, 0.143), B(0.3, 0.06, 0.03, 0xb04040, 0, 0.26, 0.143), B(0.52, 0.1, 0.3, darker, 0, 0.04, 0), B(0.1, 0.1, 0.03, GOLD, 0, 0.04, 0.155), B(0.5, 0.24, 0.06, c, 0, -0.14, -0.14), B(0.1, 0.2, 0.06, dark, -0.22, -0.2, -0.12), B(0.16, 0.05, 0.3, 0x4a8a4a, -0.2, 0.58, 0), B(0.05, 0.2, 0.05, 0x4a8a4a, -0.24, 0.46, 0.13));
  P.head.add(B(0.3, 0.06, 0.03, INK, 0, 0.1, 0.205), B(0.06, 0.05, 0.03, BONE, -0.06, 0.1, 0.21), B(0.06, 0.05, 0.03, BONE, 0.07, 0.1, 0.21), B(0.44, 0.1, 0.06, shade(skin, 0.7), 0, 0.3, 0.2));
  eyes(P.head, 0.1, 0.22, 0.205, 0.09, 0.07, X.eye);
  for (const ar of [P.armL, P.armR]) ar.add(B(0.19, 0.08, 0.19, dark, 0, -0.26, 0), B(0.15, 0.14, 0.15, skin, 0, -0.5, 0));
  if (!mini) { // tricorn and cutlass
    P.head.add(B(0.6, 0.06, 0.6, darker, 0, 0.42, 0), B(0.36, 0.16, 0.36, darker, 0, 0.5, 0), rot(B(0.5, 0.16, 0.05, dark, 0, 0.5, 0.28), -0.3, 0, 0), rot(B(0.05, 0.16, 0.5, dark, -0.29, 0.5, -0.06), 0, -0.4, 0.3), rot(B(0.05, 0.16, 0.5, dark, 0.29, 0.5, -0.06), 0, 0.4, -0.3), B(0.08, 0.08, 0.03, BONE, 0, 0.5, 0.3));
    P.armR.add(B(0.06, 0.06, 0.2, 0x6a4a2a, 0, -0.5, 0.1), B(0.2, 0.05, 0.05, GOLD, 0, -0.5, 0.2), B(0.04, 0.12, 0.5, 0xc8ccd4, 0, -0.48, 0.44), rot(B(0.04, 0.1, 0.26, 0xc8ccd4, 0, -0.4, 0.74), -0.4, 0, 0));
    P.legL.add(B(0.1, 0.34, 0.03, darker, 0.04, -0.2, 0.115));
  } else { // Bosun Barnacle: bandana, beard, eyepatch, a ship's anchor for a club, barnacles
    P.head.add(B(0.46, 0.14, 0.44, 0xc83838, 0, 0.38, 0), B(0.1, 0.1, 0.2, 0xc83838, 0.22, 0.34, -0.26), B(0.08, 0.2, 0.06, 0xc83838, 0.26, 0.2, -0.3), B(0.44, 0.24, 0.1, 0x8a9a9a, 0, 0.02, 0.2), B(0.3, 0.16, 0.08, 0x8a9a9a, 0, -0.14, 0.2), B(0.14, 0.12, 0.03, INK, -0.1, 0.22, 0.215), B(0.46, 0.04, 0.03, INK, 0, 0.27, 0.21), E(0.06, 0.08, 0.04, GOLD, 0.23, 0.12, 0.0));
    for (const [x, y, z] of [[-0.3, 0.56, 0.02], [-0.2, 0.6, -0.1], [0.3, 0.56, -0.04], [0.22, 0.42, -0.16], [-0.1, 0.3, -0.16]]) P.t.add(B(0.12, 0.1, 0.12, 0xc8c4b0, x, y, z), B(0.05, 0.04, 0.05, 0x5a5a50, x, y + 0.06, z));
    P.armR.add(B(0.07, 1.0, 0.07, 0x5a626e, 0, -0.5, 0.36), B(0.2, 0.06, 0.08, 0x5a626e, 0, -0.06, 0.36), B(0.16, 0.16, 0.05, 0x5a626e, 0, 0.06, 0.36), B(0.6, 0.1, 0.08, 0x3e4650, 0, -1.0, 0.36), rot(B(0.1, 0.26, 0.08, 0x3e4650, -0.3, -0.9, 0.36), 0, 0, -0.5), rot(B(0.1, 0.26, 0.08, 0x3e4650, 0.3, -0.9, 0.36), 0, 0, 0.5), B(0.04, 0.3, 0.04, 0x8a7a5a, 0.03, 0.2, 0.36));
    P.legL.add(B(0.26, 0.1, 0.26, 0xc8c4b0, 0, -0.3, 0)); P.armL.add(B(0.12, 0.1, 0.03, INK, -0.02, -0.2, 0.09));
  }
  return { g: P.g, h: mini ? 1.72 : 1.85, r: 0.34, top: [P.head, 0.6, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 7, 0.55, 1), ch = st.charge ? 1 : 0;
    P.t.rotation.x = 0.2 + ch * 0.2 - u * 0.25 + v * 0.45; P.t.rotation.y = -u * 0.5 + v * 0.6; P.t.rotation.z = mv ? q * 0.06 : S(t * 1.2) * 0.04;
    P.head.rotation.z = -0.12; P.head.rotation.x = -0.15; P.armL.rotation.x = 0.2 + S(t * 1.4) * 0.1 - ch * 0.6;
    if (ch) P.armR.rotation.x = -1.4;
    if (mini && atk <= 0 && !ch) P.armR.rotation.x = -0.35 + S(t * 1.4) * 0.05;
  } };
});
D('seaserpent', 0x2c8a9a, 0x9be8d8, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, fin = X.acc, g = G(), neck = [], humps = [];
  let par = g;
  for (let i = 0; i < 3; i++) {
    const w = 0.4 - i * 0.03, s = pivot(0, i ? 0.4 : 0, i ? 0 : 0.3, B(w, 0.42, w, i % 2 ? shade(c, 0.9) : c, 0, 0.2, 0), B(w * 0.7, 0.4, 0.04, light, 0, 0.2, w / 2), rot(B(0.05, 0.3, 0.22, fin, 0, 0.22, -w / 2 - 0.08, 0.2), 0.2, 0, 0));
    neck.push(s); par.add(s); par = s;
  }
  const jaw = pivot(0, 0.0, 0.1, B(0.26, 0.07, 0.44, light, 0, 0, 0.22), B(0.04, 0.08, 0.04, BONE, -0.09, 0.06, 0.38), B(0.04, 0.08, 0.04, BONE, 0.09, 0.06, 0.38));
  const head = pivot(0, 0.44, 0.04, B(0.4, 0.26, 0.4, c, 0, 0.17, 0.08), B(0.28, 0.16, 0.3, c, 0, 0.13, 0.42), B(0.42, 0.07, 0.24, dark, 0, 0.31, 0.06), B(0.04, 0.1, 0.04, BONE, -0.11, 0.0, 0.5), B(0.04, 0.1, 0.04, BONE, 0.11, 0.0, 0.5),
    rot(B(0.3, 0.05, 0.24, fin, -0.32, 0.2, -0.08, 0.2), 0, 0.4, 0.4), rot(B(0.3, 0.05, 0.24, fin, 0.32, 0.2, -0.08, 0.2), 0, -0.4, -0.4), rot(B(0.05, 0.3, 0.3, fin, 0, 0.44, -0.1, 0.2), 0.4, 0, 0), jaw);
  head.add(E(0.03, 0.1, 0.12, X.eye, -0.205, 0.2, 0.16), E(0.03, 0.1, 0.12, X.eye, 0.205, 0.2, 0.16), E(0.08, 0.07, 0.03, X.eye, -0.13, 0.21, 0.285), E(0.08, 0.07, 0.03, X.eye, 0.13, 0.21, 0.285));
  par.add(head);
  for (let i = 0; i < 2; i++) {
    const w = 0.34 - i * 0.07, hp = pivot(0, 0, -0.36 - i * 0.66, B(w, 0.3, 0.2, c, 0, 0.12, 0.2), B(w, 0.2, 0.34, shade(c, 0.9), 0, 0.3, 0), B(w, 0.3, 0.2, c, 0, 0.12, -0.2), B(0.05, 0.16, 0.26, fin, 0, 0.46, 0, 0.2));
    humps.push(hp); g.add(hp);
  }
  const tail = pivot(0, 0, -1.6, rot(B(0.14, 0.4, 0.14, c, 0, 0.16, 0), -0.5, 0, 0), rot(B(0.05, 0.3, 0.34, fin, 0, 0.42, -0.14, 0.2), -0.5, 0, 0));
  g.add(tail);
  return { g, h: 1.85, r: 0.5, top: [head, 0.34, 0.36], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), sp = mv ? 6 : 2.2;
    for (let i = 0; i < 3; i++) { const s = neck[i]; s.rotation.z = S(t * sp - i * 0.8) * (mv ? 0.16 : 0.1); s.rotation.x = (i === 0 ? -0.1 : 0.12) - u * 0.2 + v * 0.3; }
    head.rotation.x = 0.35 + u * 0.3 - v * 0.2 + S(t * 1.6) * 0.05; head.rotation.y = atk > 0 ? 0 : S(t * 1.1) * 0.3; jaw.rotation.x = 0.06 + Math.max(u * 0.4, v) * 0.7;
    for (let i = 0; i < 2; i++) { const hp = humps[i], k = S(t * sp - 1.6 - i * 1.3); hp.position.y = -0.1 + k * 0.1; hp.position.x = C(t * sp - 1.6 - i * 1.3) * 0.08; }
    tail.rotation.z = S(t * sp - 4) * 0.4; tail.position.y = S(t * sp - 4.4) * 0.06 - 0.04;
  } };
});
D('tentacle', 0x8a3a6a, 0xf0b8c8, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, suck = X.acc, g = G(), segs = [], N = 6, foam = 0xe8f8ff;
  g.add(B(0.4, 0.1, 0.3, foam, 0.5, 0.05, 0.3), B(0.36, 0.12, 0.3, foam, -0.52, 0.06, 0.16), B(0.3, 0.1, 0.4, foam, 0.14, 0.05, -0.56), B(0.3, 0.08, 0.3, 0x9ad8f0, -0.3, 0.04, 0.54), B(0.3, 0.08, 0.3, 0x9ad8f0, 0.5, 0.04, -0.3), B(0.26, 0.1, 0.26, foam, -0.5, 0.05, -0.4), B(0.9, 0.04, 0.9, 0x9ad8f0, 0, 0.02, 0));
  let par = g;
  for (let i = 0; i < N; i++) {
    const w = 0.5 - i * 0.055, s = pivot(0, i ? 0.36 : 0, 0, B(w, 0.38, w, i % 2 ? dark : c, 0, 0.18, 0), B(w * 0.5, 0.34, 0.05, suck, 0, 0.18, w / 2), B(w * 0.3, 0.1, 0.04, light, 0, 0.1, w / 2 + 0.03), B(w * 0.3, 0.1, 0.04, light, 0, 0.26, w / 2 + 0.03));
    segs.push(s); par.add(s); par = s;
  }
  par.add(B(0.34, 0.3, 0.3, c, 0, 0.5, 0), B(0.2, 0.2, 0.05, suck, 0, 0.5, 0.15), rot(B(0.07, 0.2, 0.07, BONE, -0.14, 0.7, 0.06), 0.4, 0, 0.4), rot(B(0.07, 0.2, 0.07, BONE, 0.14, 0.7, 0.06), 0.4, 0, -0.4), rot(B(0.07, 0.22, 0.07, BONE, 0, 0.72, 0.08), 0.5, 0, 0), E(0.1, 0.08, 0.03, X.eye, 0, 0.5, 0.18));
  const small = (x, z, ph) => { const s2 = pivot(0, 0.34, 0, B(0.14, 0.3, 0.14, dark, 0, 0.14, 0), B(0.1, 0.16, 0.1, c, 0, 0.36, 0)), s1 = pivot(x, 0, z, B(0.2, 0.36, 0.2, c, 0, 0.17, 0), B(0.1, 0.3, 0.04, suck, 0, 0.17, 0.1), s2); s1.userData.ph = ph; s1.userData.k = s2; g.add(s1); return s1; };
  const sA = small(-0.62, -0.1, 0), sB = small(0.56, 0.3, 2);
  return { g, h: 2.5, r: 0.55, mound: 0x9ad8f0, top: [par, 0.66, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    for (let i = 0; i < N; i++) { const s = segs[i]; s.rotation.x = (i > 2 ? 0.2 : -0.03) + S(t * 1.7 - i * 0.6) * 0.1 - u * 0.24 + v * 0.42; s.rotation.z = S(t * 1.3 - i * 0.7) * 0.09; }
    for (let i = 0; i < 2; i++) { const s = i ? sB : sA, ph = s.userData.ph; s.rotation.x = S(t * 2 + ph) * 0.2; s.rotation.z = C(t * 1.6 + ph) * 0.2; s.userData.k.rotation.x = S(t * 2 + ph - 1) * 0.4 + 0.3; }
  } };
}, { s: 1.9, mini: 1 });
D('captain', 0x1c4a58, 0x9be8d8, 0x9be8d8, (X) => {
  const { c, dark, darker, light } = X, skin = 0x6aa898, gd = GOLD, P = bipC(X, { lh: 0.6, lw: 0.24, tw: 0.66, th: 0.66, td: 0.36, aw: 0.2, al: 0.68, hw: 0.44, hh: 0.42, hd: 0.42, leg: 0x2a2a30, headC: skin, lx: 0.17, foot: 0x1a1a1e });
  P.g.remove(P.legL); // peg leg
  const peg = pivot(-0.17, 0.6, 0, B(0.24, 0.24, 0.26, 0x2a2a30, 0, -0.12, 0), B(0.1, 0.4, 0.1, 0x8a6a3a, 0, -0.4, 0), B(0.14, 0.05, 0.14, 0x5a626e, 0, -0.26, 0)); P.g.add(peg); P.legL = peg;
  P.legR.add(B(0.28, 0.2, 0.3, 0x1a1a1e, 0, -0.34, 0), B(0.3, 0.06, 0.32, gd, 0, -0.26, 0));
  P.t.add(B(0.2, 0.5, 0.03, 0xe8e0d0, 0, 0.36, 0.182), B(0.06, 0.6, 0.04, gd, -0.14, 0.34, 0.185), B(0.06, 0.6, 0.04, gd, 0.14, 0.34, 0.185), B(0.7, 0.12, 0.4, 0x3a2a20, 0, 0.06, 0), B(0.14, 0.14, 0.03, gd, 0, 0.06, 0.205), E(0.06, 0.06, 0.03, X.eye, 0, 0.06, 0.22),
    B(0.3, 0.16, 0.42, gd, -0.4, 0.66, 0), B(0.3, 0.16, 0.42, gd, 0.4, 0.66, 0), B(0.06, 0.12, 0.44, 0xffe890, -0.52, 0.58, 0), B(0.06, 0.12, 0.44, 0xffe890, 0.52, 0.58, 0), B(0.12, 0.2, 0.12, 0x3a3a30, 0.3, -0.1, 0.2), E(0.08, 0.1, 0.08, 0xffd060, 0.3, -0.1, 0.2));
  // ship's wheel strapped to his back
  const wh = sg(0, 0.42, -0.26, 0, 0, 0.4);
  for (let i = 0; i < 4; i++) wh.add(rot(B(1.0, 0.07, 0.06, 0x8a6a3a, 0, 0, 0), 0, 0, i * PI / 4));
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; wh.add(rot(B(0.3, 0.08, 0.08, 0x6a4a2a, C(a) * 0.36, S(a) * 0.36, 0), 0, 0, a + PI / 2)); }
  wh.add(B(0.16, 0.16, 0.1, gd, 0, 0, 0)); P.t.add(wh);
  const coat = pivot(0, 0.04, -0.1, B(0.7, 0.56, 0.08, c, 0, -0.3, -0.08), B(0.1, 0.5, 0.36, c, -0.33, -0.28, 0.06), B(0.1, 0.5, 0.36, c, 0.33, -0.28, 0.06), B(0.72, 0.05, 0.1, gd, 0, -0.56, -0.08), B(0.2, 0.2, 0.09, dark, -0.16, -0.46, -0.08)); P.t.add(coat);
  P.head.add(B(0.3, 0.07, 0.03, INK, 0, 0.12, 0.215), B(0.06, 0.06, 0.03, gd, -0.06, 0.12, 0.22), B(0.06, 0.06, 0.03, BONE, 0.06, 0.12, 0.22), B(0.46, 0.08, 0.1, shade(skin, 0.6), 0, 0.3, 0.2),
    B(1.0, 0.1, 0.5, 0x14181e, 0, 0.44, 0), B(0.9, 0.3, 0.1, 0x14181e, 0, 0.62, 0.16), B(0.9, 0.36, 0.1, 0x14181e, 0, 0.64, -0.16), B(0.6, 0.14, 0.1, 0x14181e, 0, 0.84, -0.16), B(0.92, 0.05, 0.11, gd, 0, 0.76, 0.16), B(0.18, 0.16, 0.03, BONE, 0, 0.6, 0.215), B(0.05, 0.06, 0.03, INK, -0.04, 0.62, 0.225), B(0.05, 0.06, 0.03, INK, 0.04, 0.62, 0.225),
    rot(B(0.1, 0.44, 0.14, 0xe04848, 0.36, 0.9, -0.2), -0.4, 0, -0.5));
  eyes(P.head, 0.1, 0.24, 0.215, 0.1, 0.08, X.eye);
  const beard = pivot(0, 0.06, 0.2, B(0.4, 0.14, 0.1, 0x3a7a5a, 0, 0, 0), B(0.1, 0.4, 0.09, 0x3a7a5a, -0.14, -0.22, 0), B(0.1, 0.52, 0.09, 0x2c6a4a, 0, -0.28, 0.01), B(0.1, 0.36, 0.09, 0x3a7a5a, 0.14, -0.2, 0), B(0.05, 0.08, 0.03, suckC, -0.14, -0.36, 0.05), B(0.05, 0.08, 0.03, suckC, 0, -0.48, 0.06)); P.head.add(beard);
  for (const ar of [P.armL, P.armR]) ar.add(B(0.24, 0.24, 0.24, c, 0, -0.28, 0), B(0.25, 0.06, 0.25, gd, 0, -0.42, 0));
  P.armL.add(B(0.16, 0.1, 0.16, 0x5a626e, 0, -0.62, 0), B(0.05, 0.2, 0.05, 0xc8ccd4, 0, -0.76, 0), B(0.05, 0.05, 0.18, 0xc8ccd4, 0, -0.86, 0.07), B(0.05, 0.12, 0.05, 0xc8ccd4, 0, -0.8, 0.14));
  P.armR.add(B(0.18, 0.14, 0.18, skin, 0, -0.58, 0), B(0.08, 0.08, 0.26, 0x3a2a20, 0, -0.58, 0.12), B(0.3, 0.07, 0.07, gd, 0, -0.58, 0.26), B(0.05, 0.3, 0.05, gd, 0, -0.66, 0.16), B(0.05, 0.18, 0.7, 0xd8dce4, 0, -0.56, 0.6), rot(B(0.05, 0.14, 0.4, 0xd8dce4, 0, -0.42, 1.02), -0.45, 0, 0), E(0.03, 0.04, 0.6, X.eye, 0.03, -0.56, 0.6));
  return { g: P.g, h: 2.6, r: 0.5, top: [P.head, 0.9, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 6, 0.5, 1), br = S(t * 1.6);
    peg.rotation.x *= 0.6; P.t.rotation.x = 0.06 - u * 0.2 + v * 0.4 + (st.charge ? 0.25 : 0); P.t.rotation.y = -u * 0.5 + v * 0.7; P.t.rotation.z = mv ? q * 0.07 : br * 0.02;
    P.armL.rotation.x = -0.5 + br * 0.06 - (st.cast > 0 ? 1.6 : 0); P.armL.rotation.z = -0.25; coat.rotation.x = 0.06 + (mv ? 0.25 + q * 0.06 : br * 0.02);
    beard.rotation.x = S(t * 2.3) * 0.08 + (mv ? -0.2 : 0); beard.rotation.z = S(t * 1.7) * 0.06; P.head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.25;
  } };
}, { s: 2.4, boss: 1 });
const suckC = 0xc8e8d8;

// ---- zone 4: Mountains ----------------------------------------------------------------
D('golem', 0x8a8c94, null, 0xffa040, (X, def) => { const R = MOB.golem(def, X); if (X.mini) R.h = 2.85; return R; });
D('harpy', 0xa87848, 0xd8c8a0, 0xffe060, (X) => {
  const { c, dark, darker, light, mini } = X, pale = X.acc, skin = 0xe0b090, g = G(), b = pivot(0, 0.62, 0), zap = 0xfff6a0;
  b.add(B(0.34, 0.44, 0.26, c, 0, 0, 0), B(0.26, 0.3, 0.04, pale, 0, 0.02, 0.135), B(0.4, 0.14, 0.3, dark, 0, 0.2, 0), B(0.3, 0.16, 0.24, dark, 0, -0.28, -0.02));
  const head = pivot(0, 0.26, 0.02, B(0.3, 0.3, 0.3, skin, 0, 0.15, 0), B(0.34, 0.12, 0.34, dark, 0, 0.3, -0.02), B(0.32, 0.2, 0.1, dark, 0, 0.12, -0.16), B(0.1, 0.1, 0.14, 0xf0b030, 0, 0.1, 0.2), B(0.06, 0.06, 0.06, 0xf0b030, 0, 0.04, 0.24),
    rot(B(0.08, 0.3, 0.08, pale, 0, 0.46, -0.08), -0.5, 0, 0), rot(B(0.08, 0.24, 0.08, c, 0, 0.4, -0.2), -0.9, 0, 0));
  eyes(head, 0.09, 0.19, 0.155, 0.08, 0.06, X.eye);
  const wing = (s) => {
    const o = pivot(s * 0.44, 0, 0, B(0.46, 0.06, 0.1, dark, s * 0.22, 0, 0.14), B(0.44, 0.04, 0.4, c, s * 0.22, 0, -0.08), B(0.16, 0.04, 0.34, pale, s * 0.16, -0.01, -0.36), B(0.16, 0.04, 0.4, pale, s * 0.34, -0.01, -0.34), B(0.12, 0.04, 0.3, mini ? zap : light, s * 0.5, 0, -0.2, mini ? 0.8 : 0));
    return [pivot(s * 0.18, 0.14, 0, B(0.46, 0.07, 0.12, dark, s * 0.22, 0, 0.12), B(0.44, 0.05, 0.42, c, s * 0.22, 0, -0.1), B(0.2, 0.04, 0.3, pale, s * 0.14, -0.01, -0.4), B(0.2, 0.04, 0.34, pale, s * 0.34, -0.01, -0.42), o), o];
  };
  const [wl, wlo] = wing(-1), [wr, wro] = wing(1);
  const legs = pivot(0, -0.34, 0, B(0.1, 0.3, 0.1, 0xf0b030, -0.1, -0.14, 0), B(0.1, 0.3, 0.1, 0xf0b030, 0.1, -0.14, 0), B(0.16, 0.06, 0.24, 0xf0b030, -0.1, -0.3, 0.06), B(0.16, 0.06, 0.24, 0xf0b030, 0.1, -0.3, 0.06),
    B(0.04, 0.1, 0.04, INK, -0.14, -0.34, 0.17), B(0.04, 0.1, 0.04, INK, -0.06, -0.34, 0.17), B(0.04, 0.1, 0.04, INK, 0.06, -0.34, 0.17), B(0.04, 0.1, 0.04, INK, 0.14, -0.34, 0.17), B(0.14, 0.14, 0.14, c, -0.1, 0.02, 0), B(0.14, 0.14, 0.14, c, 0.1, 0.02, 0));
  const tail = pivot(0, -0.26, -0.12, rot(B(0.14, 0.04, 0.44, c, 0, 0, -0.2), 0, 0, 0), rot(B(0.12, 0.04, 0.4, pale, -0.13, 0, -0.2), 0, -0.35, 0), rot(B(0.12, 0.04, 0.4, pale, 0.13, 0, -0.2), 0, 0.35, 0));
  if (mini) { // Stormfeather: tall crest, crackling pinions, eyed tail fan, gold torque
    head.add(rot(B(0.08, 0.5, 0.08, zap, 0, 0.6, -0.04, 0.6), -0.3, 0, 0), rot(B(0.08, 0.4, 0.08, pale, -0.12, 0.52, -0.06), -0.3, 0, 0.4), rot(B(0.08, 0.4, 0.08, pale, 0.12, 0.52, -0.06), -0.3, 0, -0.4));
    tail.add(rot(B(0.14, 0.04, 0.6, dark, -0.26, 0, -0.26), 0, -0.7, 0), rot(B(0.14, 0.04, 0.6, dark, 0.26, 0, -0.26), 0, 0.7, 0), E(0.1, 0.05, 0.1, zap, 0, 0, -0.44), E(0.09, 0.05, 0.09, zap, -0.3, 0, -0.4), E(0.09, 0.05, 0.09, zap, 0.3, 0, -0.4));
    b.add(B(0.42, 0.06, 0.32, GOLD, 0, 0.26, 0), E(0.08, 0.08, 0.04, zap, 0, 0.2, 0.15), B(0.5, 0.12, 0.2, pale, 0, 0.14, -0.1));
  }
  b.add(head, wl, wr, legs, tail); g.add(b);
  return { g, h: mini ? 1.6 : 1.4, r: 0.42, fly: 'fly', top: [head, 0.38, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), f = S(t * 7), f2 = S(t * 7 - 1), sw = v;
    wl.rotation.z = -f * 0.7 * (1 - sw) + u * 0.6; wr.rotation.z = -wl.rotation.z; wlo.rotation.z = -f2 * 0.6 * (1 - sw); wro.rotation.z = -wlo.rotation.z;
    wl.rotation.y = -sw * 1.0 + u * 0.3; wr.rotation.y = -wl.rotation.y;
    b.position.y = 0.62 - f * 0.08 + u * 0.12; b.rotation.x = (mv ? 0.35 : 0.05) - u * 0.4 + v * 0.5;
    legs.rotation.x = (mv ? 0.6 : 0.1) + S(t * 3) * 0.06 - v * 1.5 + u * 0.3; tail.rotation.x = (mv ? 0.2 : -0.3) + f * 0.08; head.rotation.x = (mv ? -0.3 : 0) + u * 0.2 - v * 0.3; head.rotation.y = mv || atk > 0 ? 0 : S(t * 1.2) * 0.4;
  } };
}, { fly: 'fly' });
D('ram', 0xe8e0d0, 0x4a4038, 0xffe060, (X) => {
  const { c, light } = X, dk = X.acc, horn = 0xc8b080, hornD = 0x9a8458, P = quadC(X, 0.52, 0.48, 0.9, 0.4, 0.13, { leg: dk, foot: 0x2a2420, hy: 0.85, hz: 0.0 }), { b, head, tail } = P;
  b.add(B(0.6, 0.3, 0.5, c, 0, 0.82, 0.14), B(0.4, 0.2, 0.4, light, 0, 0.98, -0.1), B(0.58, 0.3, 0.3, light, 0, 0.56, -0.32), B(0.3, 0.2, 0.3, c, 0.18, 0.92, 0.3), B(0.3, 0.2, 0.3, c, -0.2, 0.9, -0.3), B(0.36, 0.3, 0.2, c, 0, 0.6, 0.44));
  const hn = (s) => [B(0.14, 0.14, 0.3, horn, s * 0.2, 0.2, -0.08), B(0.14, 0.34, 0.14, hornD, s * 0.26, 0.06, -0.24), B(0.14, 0.14, 0.34, horn, s * 0.3, -0.14, -0.1), B(0.12, 0.24, 0.12, hornD, s * 0.33, -0.08, 0.1), B(0.1, 0.1, 0.16, horn, s * 0.34, 0.06, 0.16)];
  head.add(B(0.3, 0.32, 0.34, dk, 0, 0, 0.14), B(0.22, 0.2, 0.2, dk, 0, -0.1, 0.38), B(0.16, 0.05, 0.04, 0x2a2420, 0, -0.06, 0.485), B(0.34, 0.14, 0.2, c, 0, 0.2, 0.08), B(0.12, 0.06, 0.06, dk, -0.2, 0.02, 0.0), B(0.12, 0.06, 0.06, dk, 0.2, 0.02, 0.0), B(0.08, 0.14, 0.08, c, 0, -0.24, 0.34), ...hn(-1), ...hn(1));
  eyes(head, 0.1, 0.04, 0.315, 0.07, 0.05, X.eye);
  tail.add(B(0.12, 0.12, 0.12, c, 0, 0, -0.05));
  return { g: P.g, h: 1.15, r: 0.44, top: [head, 0.28, 0.36], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 13, 0.6), ch = st.charge ? 1 : 0;
    b.position.y = (mv ? Math.abs(a) * 0.08 : S(t * 2) * 0.01) + u * 0.12; b.rotation.x = -u * 0.4 + v * 0.3 + ch * 0.08; b.position.z = -u * 0.1 + v * 0.3;
    head.rotation.x = ch * 0.7 - u * 0.3 + v * 0.9 + (mv || atk > 0 ? 0 : Math.max(0, S(t * 0.8)) * 0.5); head.rotation.y = mv || atk > 0 ? 0 : S(t * 1.3) * 0.15;
    if (u > 0) { P.legs[0].rotation.x = -0.9 * u + S(t * 14) * 0.3 * u; P.legs[1].rotation.x = -0.9 * u - S(t * 14) * 0.3 * u; }
    tail.rotation.y = S(t * 8) * 0.4;
  } };
});
D('stormcloud', 0x5a6478, 0xfff6a0, 0xfff6a0, (X) => {
  const { c, dark, darker, light } = X, zap = X.acc, g = G(), b = pivot(0, 1.45, 0);
  b.add(B(0.9, 0.36, 0.6, c, 0, 0, 0), B(0.6, 0.3, 0.5, light, -0.1, 0.26, 0), B(0.4, 0.24, 0.4, light, 0.26, 0.2, -0.04), B(0.36, 0.3, 0.4, c, -0.52, -0.02, 0.02), B(0.4, 0.34, 0.44, c, 0.5, 0.0, 0), B(0.3, 0.2, 0.3, shade(c, 1.5), -0.14, 0.46, 0.02),
    B(1.0, 0.1, 0.5, darker, 0, -0.2, 0), B(0.5, 0.3, 0.3, dark, 0.1, 0.0, -0.3), rot(B(0.22, 0.06, 0.03, INK, -0.2, 0.1, 0.305), 0, 0, -0.35), rot(B(0.22, 0.06, 0.03, INK, 0.2, 0.1, 0.305), 0, 0, 0.35), B(0.2, 0.05, 0.03, INK, 0, -0.12, 0.305),
    E(0.14, 0.1, 0.03, X.eye, -0.2, 0.0, 0.305), E(0.14, 0.1, 0.03, X.eye, 0.2, 0.0, 0.305));
  const bolt = pivot(0.05, -0.26, 0.05, rot(E(0.1, 0.34, 0.08, zap, 0.04, -0.14, 0), 0, 0, -0.4), rot(E(0.1, 0.3, 0.08, zap, 0.02, -0.4, 0), 0, 0, 0.5), rot(E(0.08, 0.3, 0.07, 0xffffff, 0.04, -0.64, 0), 0, 0, -0.4), rot(E(0.06, 0.2, 0.06, zap, -0.3, -0.12, 0.06), 0, 0, 0.4));
  const rain = pivot(0, -0.3, 0);
  for (const [x, y, z] of [[-0.36, 0, 0.1], [-0.1, -0.3, -0.14], [0.34, -0.16, 0.12], [0.2, -0.46, -0.06], [-0.26, -0.56, 0.0], [0.4, -0.66, -0.1]]) rain.add(B(0.04, 0.14, 0.04, 0x9ad8ff, x, y, z, 0.3));
  const puffs = pivot(0, 0, 0, B(0.2, 0.16, 0.2, light, -0.76, 0.16, 0.1), B(0.16, 0.14, 0.16, light, 0.78, 0.26, -0.1), B(0.14, 0.12, 0.14, c, 0.1, 0.5, -0.36));
  b.add(bolt, rain, puffs); g.add(b);
  return { g, h: 2.05, r: 0.5, fly: 'float', top: [b, 0.5, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), k = 1 + S(t * 2.4) * 0.04 + u * 0.2 - v * 0.12;
    b.position.y = 1.45 + S(t * 1.9) * 0.08; b.scale.set(k, 1 + S(t * 2.4 + 1) * 0.05 + u * 0.14, k); b.rotation.z = S(t * 1.3) * 0.04; b.rotation.x = mv ? 0.14 : 0;
    const fl = S(t * 23) + S(t * 37); bolt.visible = atk > 0 ? S(t * 60) > -0.6 : fl > 1.1; bolt.scale.setScalar(1 + u * 0.5 + v * 1.2); bolt.rotation.y = Math.floor(t * 6) * 2.1;
    rain.position.y = -0.3 - ((t * 1.6) % 1) * 0.3; puffs.rotation.y = S(t * 0.9) * 0.3; puffs.position.y = S(t * 2.2) * 0.04;
  } };
}, { fly: 'float' });
D('colossus', 0x6c6e78, 0xffe08a, 0xffe08a, (X) => {
  const { c, dark, darker, light } = X, rune = X.acc, moss = 0x5a8a4a, g = G();
  const leg = (s) => pivot(s * 0.36, 0.62, 0, B(0.4, 0.4, 0.44, dark, 0, -0.16, 0), B(0.5, 0.3, 0.56, c, 0, -0.47, 0.02), B(0.54, 0.08, 0.6, darker, 0, -0.58, 0.04), E(0.06, 0.2, 0.03, rune, 0, -0.44, 0.305), B(0.3, 0.1, 0.1, moss, s * 0.1, -0.3, 0.26));
  const legL = leg(-1), legR = leg(1);
  const arm = (s) => pivot(s * 0.92, 1.36, 0, B(0.36, 0.5, 0.4, dark, 0, -0.2, 0), B(0.52, 0.74, 0.58, c, s * 0.02, -0.82, 0.02), B(0.58, 0.3, 0.64, light, s * 0.02, -1.32, 0.04), B(0.6, 0.06, 0.66, darker, s * 0.02, -1.14, 0.04), E(0.2, 0.05, 0.03, rune, s * 0.02, -0.7, 0.325), E(0.05, 0.3, 0.03, rune, s * 0.02, -0.84, 0.325), E(0.2, 0.05, 0.03, rune, s * 0.02, -0.98, 0.325));
  const armL = arm(-1), armR = arm(1);
  const head = pivot(0, 1.4, 0.16, B(0.36, 0.3, 0.36, c, 0, 0.12, 0), B(0.4, 0.1, 0.3, dark, 0, 0.3, -0.02), B(0.3, 0.12, 0.1, darker, 0, 0.0, 0.16), E(0.26, 0.07, 0.03, X.eye, 0, 0.16, 0.185), B(0.08, 0.22, 0.04, darker, 0, 0.16, 0.19));
  const t = pivot(0, 0.62, 0, B(0.8, 0.3, 0.5, dark, 0, 0.12, 0), B(1.2, 0.5, 0.66, c, 0, 0.5, 0), B(1.56, 0.56, 0.76, c, 0, 1.0, 0), B(1.7, 0.2, 0.8, light, 0, 1.34, -0.02), E(0.26, 0.26, 0.04, rune, 0, 0.94, 0.385), E(0.5, 0.05, 0.03, rune, 0, 1.16, 0.385), E(0.05, 0.3, 0.03, rune, -0.4, 0.9, 0.385), E(0.05, 0.3, 0.03, rune, 0.4, 0.9, 0.385), E(0.3, 0.05, 0.03, rune, 0, 0.56, 0.335),
    B(1.24, 0.08, 0.7, 0x4a4038, 0, 0.28, 0), B(0.16, 0.2, 0.06, 0x4a4038, 0.3, 0.16, 0.34), B(0.16, 0.3, 0.06, 0x4a4038, -0.34, 0.12, 0.34),
    // ruined tower on one shoulder, pine and moss on the other
    B(0.44, 0.5, 0.44, 0x9a9488, -0.58, 1.68, -0.06), B(0.5, 0.08, 0.5, 0x7a7468, -0.58, 1.9, -0.06), B(0.14, 0.2, 0.14, 0x9a9488, -0.74, 2.04, -0.22), B(0.14, 0.14, 0.14, 0x9a9488, -0.42, 2.0, 0.1), B(0.14, 0.26, 0.14, 0x9a9488, -0.42, 2.06, -0.22), B(0.1, 0.16, 0.03, INK, -0.58, 1.66, 0.165),
    B(0.6, 0.1, 0.6, moss, 0.56, 1.48, -0.04), B(0.3, 0.14, 0.2, moss, 0.3, 1.3, 0.38), B(0.1, 0.3, 0.1, 0x5a4226, 0.6, 1.66, -0.1), B(0.44, 0.2, 0.44, 0x2e6a3a, 0.6, 1.84, -0.1), B(0.3, 0.2, 0.3, 0x3a7a46, 0.6, 2.02, -0.1), B(0.16, 0.18, 0.16, 0x2e6a3a, 0.6, 2.2, -0.1), B(0.24, 0.16, 0.2, 0x8a8c94, 0.3, 1.5, -0.3),
    armL, armR, head);
  g.add(legL, legR, t);
  return { g, h: 2.9, r: 0.95, top: [head, 0.34, 0.36], anim(t2, mv, atk, st) {
    const q = S(t2 * 4.2), a = mv ? q * 0.4 : 0, u = wind(atk), v = hit(atk), br = S(t2 * 1.2);
    legL.rotation.x = a; legR.rotation.x = -a; t.rotation.z = mv ? q * 0.05 : 0; t.position.y = 0.62 + (mv ? Math.abs(q) * 0.05 : br * 0.01); t.rotation.x = 0.05 - u * 0.25 + v * 0.5 + (st.charge ? 0.2 : 0);
    const up = -2.5 * u - 0.6 * v; armL.rotation.x = -a * 0.4 + up; armR.rotation.x = a * 0.4 + up * 0.9 - (st.cast > 0 ? 0.4 : 0); armL.rotation.z = -0.1 - br * 0.02 - u * 0.25; armR.rotation.z = 0.1 + br * 0.02 + u * 0.25;
    head.rotation.y = mv || atk > 0 ? 0 : S(t2 * 0.6) * 0.4; head.rotation.x = u * 0.2;
  } };
}, { s: 2.6, boss: 1 });

// ---- zone 9: Caves --------------------------------------------------------------------
D('beetle', 0x3a4a5a, 0xffd060, 0xffd060, (X) => {
  const { c, dark, darker, light } = X, lamp = X.acc, P = bugC(X, 3, { bx: 0.26, by: 0.18, z0: 0.22, dz: 0.2, span: 0.28, fan: 0.6 }), b = P.b;
  b.add(B(0.6, 0.3, 0.7, c, 0, 0.36, -0.1), B(0.48, 0.12, 0.56, light, 0, 0.55, -0.1), B(0.03, 0.14, 0.6, darker, 0, 0.56, -0.1), B(0.44, 0.24, 0.26, dark, 0, 0.32, 0.36), B(0.5, 0.08, 0.2, darker, 0, 0.44, 0.3),
    rot(B(0.1, 0.4, 0.1, darker, 0, 0.5, 0.52), 0.7, 0, 0), B(0.08, 0.12, 0.08, darker, 0, 0.72, 0.6), B(0.22, 0.06, 0.08, darker, 0, 0.74, 0.6), E(0.08, 0.06, 0.03, lamp, -0.2, 0.4, 0.14), E(0.08, 0.06, 0.03, lamp, 0.2, 0.4, 0.14), E(0.03, 0.08, 0.08, lamp, -0.305, 0.4, -0.1), E(0.03, 0.08, 0.08, lamp, 0.305, 0.4, -0.1), E(0.03, 0.08, 0.08, lamp, -0.305, 0.4, -0.3), E(0.03, 0.08, 0.08, lamp, 0.305, 0.4, -0.3));
  eyes(b, 0.13, 0.34, 0.495, 0.08, 0.07, X.eye);
  const lantern = pivot(0, 0.36, -0.46, E(0.36, 0.3, 0.26, lamp, 0, 0, -0.1), E(0.2, 0.18, 0.12, 0xffffff, 0, 0, -0.24), B(0.4, 0.05, 0.05, darker, 0, 0.0, -0.1), glow(0.56, 0.5, 0.46, lamp, 0, 0, -0.1, 0.18));
  b.add(lantern);
  return { g: P.g, h: 0.85, r: 0.5, top: [b, 0.6, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk);
    scuttle(P.sets, t, mv, 12, 0.3);
    b.position.y = mv ? Math.abs(S(t * 12)) * 0.02 : 0; b.rotation.x = (st.charge ? 0.25 : 0) - u * 0.2 + v * 0.3; b.position.z = -u * 0.14 + v * 0.26;
    lantern.scale.setScalar(1 + S(t * 3) * 0.07 + u * 0.2);
  } };
});
D('cavebat', 0x6a7a8a, 0x7ae0ff, 0x7ae0ff, (X) => {
  const { c, dark, darker, light } = X, gl = X.acc, g = G(), b = pivot(0, 0.5, 0);
  b.add(B(0.26, 0.3, 0.24, c, 0, 0, 0), E(0.14, 0.14, 0.03, gl, 0, -0.04, 0.125), B(0.24, 0.22, 0.22, dark, 0, 0.24, 0.02), B(0.08, 0.1, 0.06, 0xd8a0a8, 0, 0.26, 0.15), B(0.14, 0.04, 0.04, 0xd8a0a8, 0, 0.32, 0.15),
    B(0.05, 0.1, 0.05, darker, -0.06, -0.2, 0), B(0.05, 0.1, 0.05, darker, 0.06, -0.2, 0), rot(B(0.3, 0.03, 0.34, darker, 0, -0.16, -0.2), 0.5, 0, 0));
  eyes(b, 0.08, 0.27, 0.135, 0.06, 0.05, X.eye);
  const ears = pivot(0, 0.34, 0, rot(B(0.14, 0.46, 0.05, dark, -0.14, 0.2, 0), 0, 0, 0.3), rot(B(0.14, 0.46, 0.05, dark, 0.14, 0.2, 0), 0, 0, -0.3), rot(B(0.07, 0.3, 0.02, gl, -0.14, 0.2, 0.03, 0.4), 0, 0, 0.3), rot(B(0.07, 0.3, 0.02, gl, 0.14, 0.2, 0.03, 0.4), 0, 0, -0.3));
  const jaw = pivot(0, 0.16, 0.08, B(0.16, 0.05, 0.1, darker, 0, 0, 0.03), B(0.03, 0.06, 0.03, BONE, -0.05, 0.04, 0.06), B(0.03, 0.06, 0.03, BONE, 0.05, 0.04, 0.06));
  const wing = (s) => {
    const o = pivot(s * 0.34, 0, 0, rot(B(0.6, 0.04, 0.05, darker, s * 0.28, 0, 0.1), 0, s * 0.25, 0), rot(B(0.5, 0.02, 0.2, light, s * 0.26, 0, -0.02), 0, s * 0.25, 0), rot(B(0.2, 0.02, 0.2, light, s * 0.12, 0, -0.2), 0, s * 0.25, 0), B(0.05, 0.12, 0.05, BONE, 0, 0.06, 0.12));
    return [pivot(s * 0.13, 0.08, 0, B(0.34, 0.04, 0.05, darker, s * 0.17, 0, 0.12), B(0.34, 0.02, 0.36, light, s * 0.17, 0, -0.06), o), o];
  };
  const [wl, wlo] = wing(-1), [wr, wro] = wing(1);
  b.add(ears, jaw, wl, wr); g.add(b);
  return { g, h: 1.3, r: 0.36, fly: 'fly', top: [b, 0.36, 0.24], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), f = S(t * 13), f2 = S(t * 13 - 1.3);
    wl.rotation.z = -f * 0.5 - 0.1 + v * 0.7; wr.rotation.z = -wl.rotation.z; wlo.rotation.z = -f2 * 0.9 + 0.2; wro.rotation.z = -wlo.rotation.z;
    b.position.y = 0.5 - f * 0.04 + S(t * 2.1) * 0.08; b.position.x = S(t * 3.1) * 0.08; b.rotation.x = (mv ? 0.3 : 0.1) - u * 0.3 + v * 0.8; b.rotation.z = C(t * 3.1) * 0.12;
    jaw.rotation.x = 0.1 + Math.max(u, v * 0.6) * 0.9; ears.rotation.x = -u * 0.4 + S(t * 5) * 0.04; ears.scale.x = 1 + u * 0.4;
  } };
}, { fly: 'fly' });
D('shroom', 0x8a4ac8, 0x9ff4ff, 0x9ff4ff, (X) => {
  const { c, dark, darker, light, mini } = X, spot = X.acc, stem = 0xe8e0c8, stemD = 0xc8bca0, g = G(), b = pivot(0, 0.16, 0);
  const leg = (s) => pivot(s * 0.13, 0.18, 0, B(0.16, 0.18, 0.2, stemD, 0, -0.08, 0.02), B(0.2, 0.07, 0.26, 0xa89878, 0, -0.145, 0.04)), legL = leg(-1), legR = leg(1);
  b.add(B(0.44, 0.5, 0.4, stem, 0, 0.25, 0), B(0.5, 0.12, 0.46, stemD, 0, 0.06, 0), B(0.52, 0.06, 0.48, stemD, 0, 0.5, 0), B(0.09, 0.05, 0.03, INK, -0.1, 0.33, 0.205), B(0.09, 0.05, 0.03, INK, 0.1, 0.33, 0.205), E(0.05, 0.03, 0.03, X.eye, -0.1, 0.31, 0.21), E(0.05, 0.03, 0.03, X.eye, 0.1, 0.31, 0.21), B(0.1, 0.06, 0.03, INK, 0, 0.2, 0.205));
  const arm = (s) => pivot(s * 0.24, 0.34, 0, rot(B(0.1, 0.26, 0.1, stemD, s * 0.03, -0.1, 0), 0, 0, s * 0.3), B(0.12, 0.1, 0.12, stem, s * 0.08, -0.24, 0)), armL = arm(-1), armR = arm(1);
  const cap = pivot(0, 0.52, 0);
  if (!mini) {
    cap.add(B(1.0, 0.14, 1.0, dark, 0, 0.05, 0), B(0.9, 0.2, 0.9, c, 0, 0.2, 0), B(0.64, 0.16, 0.64, c, 0, 0.38, 0), B(0.36, 0.1, 0.36, light, 0, 0.5, 0), B(0.8, 0.04, 0.8, 0xd8c8e8, 0, -0.03, 0));
    for (const [x, y, z, w] of [[-0.26, 0.31, 0.2, 0.18], [0.28, 0.31, -0.14, 0.2], [0.06, 0.47, 0.1, 0.14], [-0.14, 0.47, -0.2, 0.1], [0.36, 0.13, 0.36, 0.14], [-0.4, 0.13, -0.3, 0.16], [0, 0.2, 0.455, 0.16], [-0.455, 0.2, 0.1, 0.14], [0.455, 0.2, 0.0, 0.12]]) cap.add(E(Math.abs(x) > 0.45 ? 0.03 : w, 0.03 + (Math.abs(x) > 0.45 || Math.abs(z) > 0.45 ? w * 0.6 : 0), Math.abs(z) > 0.45 ? 0.03 : w, spot, x, y, z));
  } else { // Morel, the Fungus King: tall honeycombed cap, crown of little shrooms, mossy beard, lantern staff
    for (let i = 0; i < 5; i++) { const w = 0.86 - i * 0.14; cap.add(B(w, 0.2, w, i % 2 ? c : dark, 0, 0.08 + i * 0.19, 0)); for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) cap.add(B(sx ? 0.03 : 0.14, 0.1, sz ? 0.03 : 0.14, darker, sx * w / 2, 0.08 + i * 0.19, sz * w / 2), E(sx ? 0.03 : 0.05, 0.05, sz ? 0.03 : 0.05, spot, sx * w / 2 + sx * 0.005 + (sx ? 0 : 0.2), 0.1 + i * 0.19, sz * w / 2 + sz * 0.005 + (sz ? 0 : -0.16))); }
    cap.add(B(0.2, 0.14, 0.2, light, 0, 1.06, 0), B(0.96, 0.06, 0.96, GOLD, 0, 0.0, 0), E(0.1, 0.1, 0.04, 0xff5ad0, 0, 0.0, 0.49));
    for (const [x, z, hh] of [[-0.4, 0.34, 0.2], [0.42, 0.3, 0.26], [0.4, -0.36, 0.2], [-0.42, -0.34, 0.24]]) cap.add(B(0.06, hh, 0.06, stem, x, 0.03 + hh / 2, z), E(0.18, 0.08, 0.18, spot, x, 0.06 + hh, z));
    b.add(B(0.36, 0.3, 0.06, 0x5a8a4a, 0, 0.12, 0.22), B(0.2, 0.2, 0.06, 0x4a7a3e, 0, -0.06, 0.22), B(0.5, 0.1, 0.44, 0x7a3ca0, 0, 0.44, 0));
    armR.add(B(0.05, 0.9, 0.05, 0x6a4a2a, 0.08, -0.06, 0.12), E(0.2, 0.1, 0.2, spot, 0.08, 0.44, 0.12), B(0.06, 0.1, 0.06, stem, 0.08, 0.36, 0.12), glow(0.34, 0.26, 0.34, spot, 0.08, 0.44, 0.12, 0.2));
  }
  b.add(armL, armR, cap); g.add(legL, legR, b);
  return { g, h: mini ? 1.9 : 1.25, r: mini ? 0.46 : 0.5, top: [cap, mini ? 1.12 : 0.54, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = S(t * 9), a = mv ? q : 0;
    legL.rotation.x = a * 0.7; legR.rotation.x = -a * 0.7; b.rotation.z = a * 0.1; b.position.y = 0.16 + (mv ? Math.abs(q) * 0.05 : 0); b.rotation.x = -u * 0.12 + v * 0.2;
    cap.rotation.z = -a * 0.08 + S(t * 1.6) * 0.03; cap.rotation.x = S(t * 1.3) * 0.03; const k = 1 + u * 0.16 - v * 0.14; cap.scale.set(k, 1 - u * 0.3 + v * 0.35, k); cap.position.y = 0.52 - u * 0.04 + v * 0.06;
    armL.rotation.x = -a * 0.8 - u * 1.2; armR.rotation.x = a * 0.8 - (mini ? 0.2 + u * 0.8 : u * 1.2); armL.rotation.z = -u * 0.4; armR.rotation.z = mini ? 0 : u * 0.4;
  } };
});
D('lurker', 0x2a3a4a, 0x7affc8, 0xd8e8f0, (X) => {
  const { c, dark, darker, light } = X, lure = X.acc, belly = 0x8a9aa8, g = G(), b = pivot(0, 0.42, 0);
  b.add(B(0.7, 0.36, 0.8, c, 0, 0.2, -0.06), B(0.6, 0.2, 0.5, dark, 0, 0.42, -0.2), B(0.74, 0.14, 0.5, c, 0, 0.12, 0.34), B(0.66, 0.05, 0.4, 0x4a1a2a, 0, 0.03, 0.36),
    rot(B(0.08, 0.26, 0.2, darker, 0, 0.58, -0.1), -0.4, 0, 0), rot(B(0.08, 0.22, 0.18, darker, 0, 0.52, -0.36), -0.5, 0, 0), B(0.3, 0.2, 0.24, dark, 0, 0.14, -0.56), B(0.14, 0.12, 0.2, darker, 0, 0.1, -0.76),
    E(0.06, 0.06, 0.03, X.eye, -0.26, 0.24, 0.595), E(0.06, 0.06, 0.03, X.eye, 0.26, 0.24, 0.595), E(0.04, 0.04, 0.03, X.eye, -0.16, 0.26, 0.595), E(0.04, 0.04, 0.03, X.eye, 0.16, 0.26, 0.595));
  for (let i = 0; i < 5; i++) b.add(B(0.07, 0.12, 0.05, BONE, -0.28 + i * 0.14, 0.0, 0.57));
  const jaw = pivot(0, 0.02, -0.04, B(0.76, 0.16, 0.66, c, 0, -0.1, 0.3), B(0.6, 0.06, 0.5, belly, 0, -0.19, 0.3), B(0.66, 0.04, 0.5, 0x4a1a2a, 0, -0.01, 0.34));
  for (let i = 0; i < 4; i++) jaw.add(B(0.07, 0.14, 0.05, BONE, -0.21 + i * 0.14, 0.04, 0.6));
  jaw.add(B(0.06, 0.2, 0.06, BONE, -0.33, 0.06, 0.58), B(0.06, 0.2, 0.06, BONE, 0.33, 0.06, 0.58));
  const bulb = pivot(0, 0.36, 0.3, E(0.14, 0.14, 0.14, lure, 0, 0, 0.44), glow(0.3, 0.3, 0.3, lure, 0, 0, 0.44, 0.22), rot(B(0.04, 0.04, 0.44, darker, 0, 0, 0.2), 0, 0, 0));
  const stalk = pivot(0, 0.5, 0.0, rot(B(0.05, 0.4, 0.05, darker, 0, 0.18, 0.06), 0.3, 0, 0), bulb);
  const arm = (s) => pivot(s * 0.42, 0.44, 0.1, rot(B(0.16, 0.5, 0.18, dark, s * 0.08, -0.16, 0.04), 0.2, 0, -s * 0.3), B(0.2, 0.34, 0.24, c, s * 0.18, -0.52, 0.12), B(0.26, 0.1, 0.34, darker, s * 0.18, -0.74, 0.18), B(0.05, 0.08, 0.1, BONE, s * 0.1, -0.78, 0.38), B(0.05, 0.08, 0.1, BONE, s * 0.26, -0.78, 0.38));
  const armL = arm(-1), armR = arm(1);
  const hind = pivot(0, 0.3, -0.4, B(0.16, 0.3, 0.2, dark, -0.26, -0.12, 0), B(0.16, 0.3, 0.2, dark, 0.26, -0.12, 0), B(0.2, 0.07, 0.28, darker, -0.26, -0.265, 0.04), B(0.2, 0.07, 0.28, darker, 0.26, -0.265, 0.04));
  b.add(jaw, stalk, armL, armR); g.add(hind, b);
  return { g, h: 1.15, r: 0.55, top: [b, 0.52, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = S(t * 7), a = mv ? q : 0, br = S(t * 1.5);
    armL.rotation.x = a * 0.6 - u * 0.5 + v * 0.4; armR.rotation.x = -a * 0.6 - u * 0.5 + v * 0.4; hind.rotation.x = -a * 0.3;
    b.position.y = 0.42 + (mv ? Math.abs(q) * 0.06 : br * 0.015) - u * 0.08; b.rotation.z = a * 0.07; b.rotation.x = -u * 0.2 + v * 0.25; b.position.z = -u * 0.12 + v * 0.3;
    jaw.rotation.x = 0.12 + br * 0.04 + Math.max(u, v * 0.4) * 0.8; stalk.rotation.x = 0.2 + S(t * 1.9) * 0.14 - u * 0.5; bulb.rotation.x = 0.5 + S(t * 2.6) * 0.2; stalk.rotation.z = S(t * 1.1) * 0.15;
  } };
});
D('mole', 0x5a4a42, 0xe89aa8, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, pink = X.acc, g = G(), b = pivot(0, 0.2, 0);
  const leg = (s) => pivot(s * 0.26, 0.22, -0.1, B(0.24, 0.24, 0.3, dark, 0, -0.1, 0), B(0.26, 0.08, 0.4, pink, 0, -0.18, 0.08)), legL = leg(-1), legR = leg(1);
  b.add(B(0.84, 0.74, 0.8, c, 0, 0.38, -0.06), B(0.6, 0.5, 0.06, light, 0, 0.3, 0.345), B(0.66, 0.2, 0.6, dark, 0, 0.82, -0.1), B(0.16, 0.14, 0.2, dark, 0, 0.16, -0.54),
    B(0.86, 0.3, 0.82, 0x3a5a7a, 0, 0.34, -0.06), B(0.3, 0.3, 0.05, c, 0, 0.34, 0.345), B(0.14, 0.14, 0.03, 0xc8a040, 0.28, 0.4, 0.36), B(0.08, 0.3, 0.06, 0x2a4460, -0.3, 0.6, 0.33), B(0.08, 0.3, 0.06, 0x2a4460, 0.3, 0.6, 0.33));
  const head = pivot(0, 0.82, 0.16, B(0.56, 0.44, 0.5, c, 0, 0.2, 0), B(0.3, 0.24, 0.3, light, 0, 0.1, 0.34), B(0.14, 0.12, 0.1, pink, 0, 0.12, 0.52), B(0.3, 0.04, 0.04, pink, 0, 0.12, 0.56), B(0.04, 0.3, 0.04, pink, 0, 0.12, 0.56),
    B(0.14, 0.14, 0.03, GOLD, -0.14, 0.28, 0.255), B(0.14, 0.14, 0.03, GOLD, 0.14, 0.28, 0.255), B(0.08, 0.08, 0.03, 0xd8f0ff, -0.14, 0.28, 0.265), B(0.08, 0.08, 0.03, 0xd8f0ff, 0.14, 0.28, 0.265), B(0.04, 0.04, 0.03, INK, -0.14, 0.28, 0.275), B(0.04, 0.04, 0.03, INK, 0.14, 0.28, 0.275), B(0.14, 0.03, 0.03, GOLD, 0, 0.3, 0.255),
    B(0.03, 0.03, 0.2, BONE, -0.26, 0.08, 0.36), B(0.03, 0.03, 0.2, BONE, 0.26, 0.08, 0.36), B(0.6, 0.1, 0.56, 0xd8a030, 0, 0.44, 0), B(0.46, 0.16, 0.44, 0xd8a030, 0, 0.56, -0.02), B(0.12, 0.14, 0.06, 0x8a929e, 0, 0.56, 0.24), E(0.08, 0.08, 0.04, 0xfff6a0, 0, 0.56, 0.27),
    B(0.2, 0.12, 0.03, 0x8a8a80, 0, -0.04, 0.44), B(0.03, 0.08, 0.03, BONE, -0.04, 0.0, 0.5), B(0.03, 0.08, 0.03, BONE, 0.04, 0.0, 0.5));
  const arm = (s) => { const p = pivot(s * 0.48, 0.6, 0.14, B(0.22, 0.3, 0.26, dark, 0, -0.1, 0), B(0.36, 0.14, 0.36, pink, s * 0.04, -0.3, 0.14)); for (let i = 0; i < 4; i++) p.add(rot(B(0.06, 0.06, 0.4, BONE, s * 0.04 + (i - 1.5) * 0.095, -0.32, 0.46), 0.25, 0, 0)); return p; };
  const armL = arm(-1), armR = arm(1);
  b.add(head, armL, armR); g.add(legL, legR, b);
  return { g, h: 1.85, r: 0.6, top: [head, 0.64, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = S(t * 7), a = mv ? q : 0, dig = st.burrow > 0 ? 1 : 0, br = S(t * 1.6);
    legL.rotation.x = a * 0.6; legR.rotation.x = -a * 0.6; b.rotation.z = a * 0.08; b.position.y = 0.2 + (mv ? Math.abs(q) * 0.04 : br * 0.012); b.rotation.x = 0.06 - u * 0.2 + v * 0.4 + dig * 0.5;
    const up = -2.4 * u - 0.5 * v; armL.rotation.x = -a * 0.5 + up - dig * (1.0 + S(t * 22) * 0.7); armR.rotation.x = a * 0.5 + up - dig * (1.0 - S(t * 22) * 0.7);
    head.rotation.x = u * 0.2 - v * 0.2 + (mv || atk > 0 ? 0 : S(t * 4) * 0.03); head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.9) * 0.3;
  } };
}, { s: 1.9, mini: 1 });
D('wyrm', 0x5a4a3a, 0x9aff5a, 0x9aff5a, (X) => {
  const { c, dark, darker, light } = X, glw = X.acc, belly = 0xc8b898, g = G(), segs = [], N = 7, rock = 0x6a6258;
  g.add(B(0.5, 0.2, 0.44, rock, 0.6, 0.1, 0.2), B(0.44, 0.26, 0.4, rock, -0.6, 0.13, 0.0), B(0.4, 0.18, 0.5, shade(rock, 0.8), 0.1, 0.09, -0.64), B(0.36, 0.16, 0.36, rock, -0.3, 0.08, 0.6), B(0.4, 0.16, 0.36, shade(rock, 0.8), 0.56, 0.08, -0.4), B(0.3, 0.14, 0.3, rock, -0.6, 0.07, -0.5), B(0.3, 0.3, 0.2, shade(rock, 1.2), 0.3, 0.15, 0.62));
  let par = g;
  for (let i = 0; i < N; i++) {
    const w = 0.7 - i * 0.03, s = pivot(0, i ? 0.4 : 0, 0, B(w, 0.42, w, i % 2 ? c : shade(c, 0.88), 0, 0.2, 0), B(w * 0.66, 0.4, 0.05, belly, 0, 0.2, w / 2), B(w + 0.06, 0.2, w * 0.6, dark, 0, 0.24, -w * 0.26), rot(B(0.12, 0.3, 0.12, darker, 0, 0.3, -w / 2 - 0.1), -0.7, 0, 0),
      E(0.04, 0.1, 0.1, glw, -w / 2 - 0.005, 0.14, 0.08), E(0.04, 0.1, 0.1, glw, w / 2 + 0.005, 0.14, 0.08));
    segs.push(s); par.add(s); par = s;
  }
  const mand = (s) => pivot(s * 0.26, 0.26, 0.1, rot(B(0.12, 0.14, 0.4, darker, s * 0.1, 0, 0.18), 0, s * 0.5, 0), rot(B(0.09, 0.1, 0.34, BONE, s * 0.14, 0, 0.5), 0, -s * 0.4, 0), B(0.07, 0.07, 0.12, BONE, s * 0.02, 0, 0.66));
  const ml = mand(-1), mr = mand(1);
  const head = pivot(0, 0.42, 0, B(0.66, 0.4, 0.6, c, 0, 0.2, 0), B(0.72, 0.16, 0.5, dark, 0, 0.42, -0.06), B(0.44, 0.3, 0.06, 0x3a1418, 0, 0.2, 0.3), E(0.2, 0.14, 0.04, glw, 0, 0.18, 0.31),
    rot(B(0.12, 0.34, 0.12, darker, -0.26, 0.6, -0.1), -0.4, 0, 0.3), rot(B(0.12, 0.34, 0.12, darker, 0.26, 0.6, -0.1), -0.4, 0, -0.3), rot(B(0.1, 0.4, 0.1, darker, 0, 0.64, -0.16), -0.5, 0, 0), ml, mr);
  for (const [x, y] of [[-0.24, 0.36], [0.24, 0.36], [-0.28, 0.2], [0.28, 0.2], [-0.14, 0.42], [0.14, 0.42]]) head.add(E(0.07, 0.06, 0.03, X.eye, x, y, 0.305));
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; head.add(B(0.06, 0.06, 0.14, BONE, C(a) * 0.19, 0.2 + S(a) * 0.13, 0.36)); }
  par.add(head);
  const tail = pivot(0.9, 0, -0.7, rot(B(0.3, 0.5, 0.3, c, 0, 0.2, 0), 0, 0, -0.3), rot(B(0.2, 0.4, 0.2, dark, 0.14, 0.56, 0), 0, 0, -0.5), rot(B(0.1, 0.3, 0.1, darker, 0.3, 0.84, 0), 0, 0, -0.7), B(0.4, 0.14, 0.4, rock, 0, 0.07, 0));
  g.add(tail);
  return { g, h: 2.95, r: 0.9, mound: rock, top: [head, 0.5, 0.5], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk);
    for (let i = 0; i < N; i++) { const s = segs[i]; s.rotation.x = (i < 2 ? -0.06 : 0.26) + S(t * 1.5 - i * 0.6) * 0.06 - u * 0.16 + v * 0.2; s.rotation.z = S(t * 1.1 - i * 0.7) * (mv ? 0.1 : 0.06); }
    head.rotation.x = 0.3 + u * -0.3 + v * 0.3 + S(t * 2) * 0.04; head.rotation.z = S(t * 0.9) * 0.1;
    const o = 0.1 + S(t * 3) * 0.12 + Math.max(u, st.cast > 0 ? 1 : 0) * 0.6 - v * 0.5; ml.rotation.y = -o; mr.rotation.y = o;
    tail.rotation.z = S(t * 1.7) * 0.2; tail.rotation.x = C(t * 1.3) * 0.15;
  } };
}, { s: 2.6, boss: 1 });

// ---- zone 5: Frost --------------------------------------------------------------------
D('sabrecat', 0xcfe6f4, 0x6a8aa8, 0x3cb8ff, (X) => {
  const { c, dark, darker, light, mini } = X, st = X.acc, P = quadC(X, 0.42, 0.38, 1.04, 0.4, 0.14, { leg: c, foot: light, hy: 0.85, hz: 0.0, ty: 0.9 }), { b, head, tail } = P, fl = mini ? 0.42 : 0.24;
  b.add(B(0.5, 0.46, 0.4, c, 0, 0.64, 0.3), B(0.3, 0.06, 0.6, light, 0, 0.39, -0.1), B(0.46, 0.1, 0.3, light, 0, 0.9, 0.3));
  for (let i = 0; i < 4; i++) b.add(B(0.44, 0.05, 0.08, st, 0, 0.785, 0.02 - i * 0.16), B(0.03, 0.2, 0.08, st, -0.215, 0.7, 0.02 - i * 0.16), B(0.03, 0.2, 0.08, st, 0.215, 0.7, 0.02 - i * 0.16));
  const jaw = pivot(0, -0.12, 0.14, B(0.24, 0.07, 0.26, light, 0, 0, 0.12));
  head.add(B(0.42, 0.34, 0.34, c, 0, 0.02, 0.14), B(0.28, 0.18, 0.16, light, 0, -0.04, 0.36), B(0.1, 0.06, 0.04, 0x3a4a5a, 0, 0.03, 0.445), B(0.12, 0.12, 0.06, st, -0.16, 0.22, 0.06), B(0.12, 0.12, 0.06, st, 0.16, 0.22, 0.06), B(0.5, 0.2, 0.1, light, 0, -0.08, 0.06),
    B(0.06, fl, 0.06, BONE, -0.1, -0.12 - fl / 2 + 0.04, 0.4), B(0.06, fl, 0.06, BONE, 0.1, -0.12 - fl / 2 + 0.04, 0.4), B(0.03, 0.03, 0.03, INK, -0.14, 0.14, 0.315), jaw);
  eyes(head, 0.11, 0.08, 0.315, 0.09, 0.06, X.eye);
  tail.add(rot(B(0.1, 0.1, 0.22, c, 0, 0.04, -0.08), -0.5, 0, 0), B(0.11, 0.11, 0.1, st, 0, 0.12, -0.2));
  if (mini) { // Whiteout: frozen spine, ruff, long sabres
    for (let i = 0; i < 6; i++) b.add(rot(E(0.08, 0.3 - Math.abs(i - 2) * 0.03, 0.08, ICE, 0, 1.02 - i * 0.03, 0.4 - i * 0.2), -0.5, 0, 0));
    b.add(B(0.62, 0.3, 0.16, light, 0, 0.74, 0.44), B(0.1, 0.24, 0.14, light, -0.3, 0.6, 0.42), B(0.1, 0.24, 0.14, light, 0.3, 0.6, 0.42));
    head.add(E(0.11, 0.08, 0.03, X.eye, -0.11, 0.08, 0.32), E(0.11, 0.08, 0.03, X.eye, 0.11, 0.08, 0.32), rot(B(0.1, 0.2, 0.05, light, -0.24, 0.0, 0.1), 0, 0, 0.5), rot(B(0.1, 0.2, 0.05, light, 0.24, 0.0, 0.1), 0, 0, -0.5));
    for (const l of P.legs) l.add(E(0.16, 0.05, 0.16, ICE, 0, -0.3, 0));
  }
  return { g: P.g, h: mini ? 1.25 : 1.1, r: 0.44, top: [head, 0.19, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 10, 0.75);
    b.position.y = (mv ? -0.06 + S(t * 10 + 1) * 0.03 : S(t * 1.8) * 0.012) - u * 0.2 + v * 0.14; b.rotation.x = u * 0.18 - v * 0.35; b.position.z = -u * 0.16 + v * 0.4;
    head.rotation.x = (mv ? 0.15 : 0) - u * 0.3 + v * 0.2; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.8) * 0.35; jaw.rotation.x = 0.04 + Math.max(u * 0.5, v) * 0.7;
    tail.rotation.y = S(t * 5) * 0.5 * (1 + u); tail.rotation.x = u * 0.6;
    if (v > 0) { P.legs[0].rotation.x = P.legs[1].rotation.x = -1.0 * v; P.legs[2].rotation.x = P.legs[3].rotation.x = 0.8 * v; }
    else if (u > 0) { P.legs[2].rotation.x = P.legs[3].rotation.x = -0.4 * u; }
  } };
});
function yetiBody(X, king) {
  const { c, dark, darker, light } = X, face = X.acc, P = bipC(X, { lh: 0.5, lw: 0.28, tw: 0.84, th: 0.7, td: 0.48, aw: 0.26, al: 0.92, hw: 0.46, hh: 0.4, hd: 0.42, leg: c, lx: 0.24, foot: face, hz: 0.1, sh: 0.14 });
  P.t.add(B(0.94, 0.3, 0.56, light, 0, 0.6, -0.02), B(0.6, 0.4, 0.05, light, 0, 0.3, 0.245), B(0.9, 0.14, 0.52, dark, 0, 0.0, 0), B(0.2, 0.16, 0.06, dark, -0.3, -0.1, 0.22), B(0.2, 0.2, 0.06, dark, 0.26, -0.12, 0.22), B(0.24, 0.16, 0.06, dark, 0, -0.1, -0.24), B(0.3, 0.2, 0.2, light, 0, 0.74, -0.2));
  P.head.add(B(0.34, 0.26, 0.05, face, 0, 0.16, 0.215), B(0.4, 0.08, 0.1, darker, 0, 0.31, 0.2), B(0.2, 0.06, 0.03, INK, 0, 0.07, 0.245), B(0.05, 0.08, 0.04, BONE, -0.09, 0.11, 0.25), B(0.05, 0.08, 0.04, BONE, 0.09, 0.11, 0.25), B(0.5, 0.14, 0.44, light, 0, 0.36, -0.02),
    rot(B(0.08, 0.18, 0.08, 0x5a6a7a, -0.22, 0.46, 0), 0, 0, 0.5), rot(B(0.08, 0.18, 0.08, 0x5a6a7a, 0.22, 0.46, 0), 0, 0, -0.5), B(0.1, 0.24, 0.3, light, -0.26, 0.08, 0), B(0.1, 0.24, 0.3, light, 0.26, 0.08, 0));
  eyes(P.head, 0.09, 0.22, 0.245, 0.08, 0.05, X.eye);
  for (const ar of [P.armL, P.armR]) ar.add(B(0.32, 0.26, 0.34, light, 0, 0.02, 0), B(0.3, 0.3, 0.32, c, 0, -0.5, 0), B(0.3, 0.1, 0.06, dark, 0, -0.66, 0.14), B(0.28, 0.2, 0.3, face, 0, -0.78, 0), B(0.06, 0.08, 0.06, INK, -0.08, -0.9, 0.1), B(0.06, 0.08, 0.06, INK, 0.08, -0.9, 0.1));
  for (const l of [P.legL, P.legR]) l.add(B(0.32, 0.14, 0.34, light, 0, -0.26, 0), B(0.06, 0.06, 0.06, INK, -0.08, -0.46, 0.2), B(0.06, 0.06, 0.06, INK, 0.08, -0.46, 0.2));
  void king;
  return P;
}
D('yeti', 0xe6eef6, 0x6a9ac8, 0x3cb8ff, (X) => {
  const P = yetiBody(X), ball = pivot(0, -0.96, 0.06, B(0.26, 0.26, 0.26, 0xffffff, 0, 0, 0), B(0.14, 0.1, 0.14, 0xd8ecff, 0.08, 0.12, 0.04)); P.armR.add(ball);
  return { g: P.g, h: 1.75, r: 0.52, top: [P.head, 0.44, 0.46], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), slam = st.slam ? 0 : 1, q = bipMove(P, t, mv, u, v, 6, 0.5, slam);
    P.t.rotation.x = 0.22 - u * 0.3 + v * 0.5; P.t.rotation.z = mv ? q * 0.08 : S(t * 1.3) * 0.02; P.head.rotation.x = -0.15 + u * 0.15; P.head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.9) * 0.3;
    P.armL.rotation.z = -0.16; P.armR.rotation.z = 0.16; ball.visible = atk > 0 && v < 0.35;
    if (!mv && atk <= 0) { const th = Math.max(0, S(t * 0.7) - 0.6) * 2.5; P.armL.rotation.x = -th * 1.6 * Math.abs(S(t * 9)); P.armR.rotation.x = -th * 1.6 * Math.abs(C(t * 9)); } // chest-beating now and then
  } };
});
D('icicle', 0x9fe0ff, 0xffffff, 0xffffff, (X) => {
  const { c, light, dark } = X, g = G(), b = pivot(0, 1.0, 0), ring = pivot(0, 0, 0), ring2 = pivot(0, 0.34, 0);
  b.add(rot(B(0.36, 0.36, 0.36, c, 0, 0, 0, 0.35), 0.6155, 0, PI / 4), rot(B(0.2, 0.9, 0.2, light, 0, 0.0, 0, 0.35), 0, PI / 4, 0), rot(B(0.12, 0.5, 0.12, c, 0, -0.5, 0, 0.35), 0, 0.3, 0), B(0.07, 0.1, 0.03, INK, -0.08, 0.04, 0.2), B(0.07, 0.1, 0.03, INK, 0.08, 0.04, 0.2), E(0.03, 0.04, 0.03, X.eye, -0.08, 0.06, 0.21), E(0.03, 0.04, 0.03, X.eye, 0.08, 0.06, 0.21));
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; ring.add(rot(B(0.1, 0.34 + (i % 2) * 0.12, 0.1, i % 2 ? light : c, S(a) * 0.46, (i % 2 ? 0.06 : -0.08), C(a) * 0.46, 0.5), 0.35, a, 0.25)); }
  for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; ring2.add(rot(B(0.07, 0.22, 0.07, X.acc, S(a) * 0.22, 0.12, C(a) * 0.22, 0.6), -0.4, a, 0)); }
  b.add(ring, ring2); g.add(b);
  return { g, h: 1.6, r: 0.42, fly: 'float', top: [b, 0.5, 0.2], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    b.position.y = 1.0 + S(t * 2.6) * 0.07; b.rotation.y = t * 0.6; b.rotation.z = S(t * 1.9) * 0.06 + u * S(t * 45) * 0.05; b.rotation.x = mv ? 0.18 : 0;
    ring.rotation.y = t * (1.6 + u * 7); ring.scale.setScalar(1 - u * 0.4 + v * 1.1); ring2.rotation.y = -t * 2.4; b.scale.setScalar(1 + u * 0.12);
  } };
}, { fly: 'float' });
D('mammoth', 0x7a5a48, 0xf4f0e0, 0x3cb8ff, (X) => {
  const { c, dark, darker, light } = X, tusk = X.acc, P = quadC(X, 0.8, 0.66, 1.2, 0.46, 0.24, { leg: dark, foot: 0x3a2e28, hy: 0.86, hz: 0.06, ty: 0.6 }), { b, head, tail } = P;
  b.add(B(0.74, 0.36, 0.56, c, 0, 1.24, 0.24), B(0.5, 0.16, 0.4, dark, 0, 1.46, 0.26), B(0.7, 0.16, 0.5, c, 0, 1.14, -0.28), B(0.86, 0.3, 1.1, darker, 0, 0.5, 0), B(0.1, 0.26, 0.9, dark, -0.4, 0.4, 0), B(0.1, 0.26, 0.9, dark, 0.4, 0.4, 0), B(0.5, 0.2, 0.1, dark, 0, 0.42, -0.6));
  const tk = (s) => [rot(B(0.1, 0.1, 0.36, tusk, s * 0.2, -0.36, 0.34), 0.5, s * 0.2, 0), rot(B(0.09, 0.09, 0.4, tusk, s * 0.3, -0.36, 0.66), -0.3, s * 0.25, 0), rot(B(0.07, 0.07, 0.3, tusk, s * 0.34, -0.16, 0.9), -1.0, 0, 0)];
  const tr2 = pivot(0, -0.34, 0, B(0.14, 0.3, 0.14, dark, 0, -0.14, 0), B(0.12, 0.1, 0.16, c, 0, -0.3, 0.04));
  const tr1 = pivot(0, -0.2, 0.34, B(0.2, 0.36, 0.2, c, 0, -0.16, 0), tr2);
  head.add(B(0.56, 0.56, 0.44, c, 0, 0.02, 0.16), B(0.44, 0.2, 0.36, dark, 0, 0.36, 0.12), B(0.3, 0.3, 0.14, c, 0, -0.14, 0.38), B(0.08, 0.3, 0.26, dark, -0.32, 0.06, 0.04), B(0.08, 0.3, 0.26, dark, 0.32, 0.06, 0.04), B(0.6, 0.1, 0.1, darker, 0, 0.16, 0.36), ...tk(-1), ...tk(1), tr1);
  eyes(head, 0.17, 0.08, 0.385, 0.07, 0.06, X.eye);
  tail.add(B(0.06, 0.34, 0.06, darker, 0, -0.14, -0.03), B(0.1, 0.1, 0.1, darker, 0, -0.34, -0.03));
  return { g: P.g, h: 1.6, r: 0.72, top: [head, 0.46, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 6.5, 0.45), ch = st.charge ? 1 : 0;
    b.position.y = mv ? Math.abs(a) * 0.05 : S(t * 1.4) * 0.012; b.rotation.z = mv ? a * 0.06 : 0; b.rotation.x = ch * 0.06 - u * 0.08 + v * 0.1; b.position.z = -u * 0.1 + v * 0.2;
    head.rotation.x = ch * 0.35 + u * 0.5 - v * 0.7 + S(t * 1.1) * 0.04; head.rotation.z = mv ? -a * 0.08 : S(t * 0.7) * 0.06;
    tr1.rotation.x = 0.1 + S(t * 1.7) * 0.15 - ch * 0.9 - v * 1.0; tr2.rotation.x = 0.2 + S(t * 1.7 - 1) * 0.25 - ch * 1.2 - v * 0.8; tr1.rotation.z = S(t * 1.2) * 0.15; tail.rotation.z = S(t * 3) * 0.3;
  } };
});
D('snowmage', 0x8ab8e0, 0x3a5ad8, 0x9fe0ff, (X) => {
  const { c, dark, darker, light } = X, skin = 0xd4ecff, P = bipC(X, { lh: 0.5, lw: 0.13, tw: 0.36, th: 0.5, td: 0.24, aw: 0.11, al: 0.56, hw: 0.34, hh: 0.34, hd: 0.32, leg: 0x3a4a6a, headC: skin, lx: 0.09, foot: 0xffffff });
  P.t.add(B(0.4, 0.1, 0.28, 0xffffff, 0, 0.47, 0), B(0.06, 0.44, 0.03, 0xffffff, 0, 0.22, 0.125), E(0.06, 0.06, 0.03, ICE, 0, 0.34, 0.14), E(0.06, 0.06, 0.03, ICE, 0, 0.2, 0.14), B(0.38, 0.06, 0.26, dark, 0, 0.03, 0));
  const coat = pivot(0, 0.02, 0, B(0.4, 0.42, 0.05, c, 0, -0.2, -0.13), B(0.05, 0.4, 0.26, c, -0.19, -0.2, 0), B(0.05, 0.4, 0.26, c, 0.19, -0.2, 0), B(0.42, 0.06, 0.06, 0xffffff, 0, -0.42, -0.13), B(0.06, 0.06, 0.28, 0xffffff, -0.19, -0.41, 0), B(0.06, 0.06, 0.28, 0xffffff, 0.19, -0.41, 0)); P.t.add(coat);
  const scarf = pivot(0.1, 0.5, -0.12, B(0.12, 0.06, 0.4, X.acc, 0, 0, -0.2), B(0.12, 0.06, 0.2, 0xffffff, 0, 0, -0.46), B(0.12, 0.06, 0.14, X.acc, 0, 0, -0.62)); P.t.add(scarf, B(0.42, 0.1, 0.3, X.acc, 0, 0.52, 0));
  P.head.add(B(0.05, 0.05, 0.16, 0xa8dcff, 0, 0.14, 0.22), B(0.14, 0.03, 0.03, 0x4a6a9a, 0.02, 0.06, 0.165), rot(B(0.04, 0.14, 0.1, skin, -0.19, 0.2, 0), 0, 0, 0.5), rot(B(0.04, 0.14, 0.1, skin, 0.19, 0.2, 0), 0, 0, -0.5));
  for (let i = 0; i < 5; i++) P.head.add(rot(E(0.09, 0.3 + (i % 2) * 0.12, 0.09, i % 2 ? 0xffffff : ICE, (i - 2) * 0.08, 0.42 + (i % 2) * 0.04, -0.04 - Math.abs(i - 2) * 0.03), -0.5, 0, -(i - 2) * 0.28));
  P.head.add(B(0.36, 0.1, 0.34, 0xe8f6ff, 0, 0.32, -0.01));
  eyes(P.head, 0.08, 0.2, 0.165, 0.07, 0.06, X.eye);
  const flake = sg(0, 0.56, 0.1, 0, 0, 0);
  for (let i = 0; i < 4; i++) flake.add(rot(E(0.44, 0.05, 0.05, i % 2 ? 0xffffff : ICE, 0, 0, 0), 0, 0, i * PI / 4));
  flake.add(E(0.12, 0.12, 0.08, 0xffffff, 0, 0, 0));
  P.armR.add(B(0.05, 1.3, 0.05, 0x5a6a8a, 0, -0.2, 0.1), flake, glow(0.5, 0.5, 0.1, ICE, 0, 0.56, 0.1, 0.2), B(0.13, 0.1, 0.13, skin, 0, -0.42, 0));
  P.armL.add(B(0.13, 0.1, 0.13, skin, 0, -0.42, 0), B(0.13, 0.05, 0.13, 0xffffff, 0, -0.34, 0));
  const orb = pivot(0, 0.3, 0);
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; orb.add(rot(E(0.07, 0.2, 0.07, i % 2 ? 0xffffff : ICE, S(a) * 0.5, (i % 2 ? 0.2 : -0.1), C(a) * 0.5), 0.4, a, 0.3)); }
  P.t.add(orb);
  return { g: P.g, h: 1.75, r: 0.32, top: [P.head, 0.5, 0.3], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), k = Math.max(u, v), br = S(t * 2);
    P.legL.rotation.x = 0.25 + (mv ? 0.2 : 0) + br * 0.04; P.legR.rotation.x = 0.05 + (mv ? 0.3 : 0) - br * 0.04; P.t.position.y = P.lh + 0.1 + S(t * 2.4) * 0.05; P.legL.position.y = P.legR.position.y = P.t.position.y;
    P.armR.rotation.x = -0.25 - u * 2.2 - v * 1.1; P.armR.rotation.z = 0.1; P.armL.rotation.x = -k * 1.4 + br * 0.05; P.armL.rotation.z = -0.15 - k * 0.5;
    P.t.rotation.x = (mv ? 0.18 : 0.02) - u * 0.1 + v * 0.2; coat.rotation.x = (mv ? 0.5 : 0.08) + br * 0.04; scarf.rotation.x = (mv ? 0.1 : -0.9) + S(t * 3) * 0.12; scarf.rotation.y = S(t * 2.1) * 0.2;
    orb.rotation.y = t * (1.4 + k * 6); orb.position.y = 0.3 + k * 0.3; P.head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.9) * 0.3;
  } };
}, { s: 1.9, mini: 1 });
D('yetiking', 0xdfe8f2, 0x5a8ac0, 0x3cb8ff, (X) => {
  const { c, dark, darker, light } = X, P = yetiBody(X, true), ice = ICE;
  for (let i = 0; i < 7; i++) { const a = i / 7 * PI * 2; P.head.add(rot(E(0.1, 0.3 + (i % 2) * 0.14, 0.1, i % 2 ? 0xffffff : ice, S(a) * 0.2, 0.56 + (i % 2) * 0.06, C(a) * 0.2 - 0.02), C(a) * 0.3, 0, -S(a) * 0.3)); }
  P.head.add(B(0.5, 0.08, 0.46, GOLD, 0, 0.44, -0.02), E(0.08, 0.08, 0.04, 0xff4060, 0, 0.44, 0.22), rot(B(0.08, 0.3, 0.08, BONE, -0.16, 0.02, 0.3), 0.5, 0, 0.2), rot(B(0.08, 0.3, 0.08, BONE, 0.16, 0.02, 0.3), 0.5, 0, -0.2),
    E(0.07, 0.24, 0.05, ice, -0.12, -0.14, 0.24), E(0.07, 0.34, 0.05, 0xffffff, 0, -0.18, 0.25), E(0.07, 0.24, 0.05, ice, 0.12, -0.14, 0.24), B(0.36, 0.12, 0.08, light, 0, 0.0, 0.22));
  P.t.add(B(1.06, 0.24, 0.62, 0x8a6a4a, 0, 0.66, -0.04), B(1.1, 0.08, 0.64, 0xffffff, 0, 0.54, -0.04), B(0.3, 0.26, 0.3, BONE, -0.52, 0.8, 0), B(0.05, 0.08, 0.03, INK, -0.58, 0.82, 0.155), B(0.05, 0.08, 0.03, INK, -0.46, 0.82, 0.155), rot(B(0.08, 0.2, 0.08, BONE, -0.66, 0.94, 0), 0, 0, 0.6), rot(B(0.08, 0.2, 0.08, BONE, -0.38, 0.94, 0), 0, 0, -0.6),
    B(0.4, 0.4, 0.05, 0x5a626e, 0, 0.26, 0.275), E(0.14, 0.14, 0.03, ice, 0, 0.28, 0.305), B(0.08, 0.1, 0.05, BONE, -0.24, 0.5, 0.27), B(0.08, 0.1, 0.05, BONE, -0.08, 0.46, 0.27), B(0.08, 0.1, 0.05, BONE, 0.08, 0.46, 0.27), B(0.08, 0.1, 0.05, BONE, 0.24, 0.5, 0.27));
  const cape = pivot(0, 0.66, -0.3, B(0.96, 0.9, 0.06, 0x7a5a40, 0, -0.44, -0.03), B(0.96, 0.1, 0.07, 0xffffff, 0, -0.86, -0.03)); P.t.add(cape);
  // club: a torn-up trunk capped with a block of ice
  P.armR.add(sg(0, -0.86, 0.2, -0.5, 0, 0, B(0.16, 0.16, 1.2, 0x6a4a2a, 0, 0, 0.3), B(0.2, 0.2, 0.1, 0x4a3420, 0, 0, 0), B(0.44, 0.44, 0.5, ice, 0, 0, 0.9, 0.25), B(0.3, 0.3, 0.2, 0xffffff, 0, 0, 1.2, 0.2), rot(E(0.1, 0.34, 0.1, 0xffffff, 0, 0.3, 0.9), 0.3, 0, 0), rot(E(0.1, 0.3, 0.1, 0xffffff, 0.26, 0, 0.94), 0, 0, -1.4), rot(E(0.1, 0.3, 0.1, 0xffffff, -0.26, 0, 0.94), 0, 0, 1.4), rot(E(0.1, 0.3, 0.1, 0xffffff, 0, -0.28, 0.9), -0.3, 0, 0), B(0.06, 0.2, 0.06, 0x4a7a3e, 0.1, 0.16, 0.5)));
  return { g: P.g, h: 2.25, r: 0.6, top: [P.head, 0.8, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 5, 0.45, 1), br = S(t * 1.4);
    P.t.rotation.x = 0.16 - u * 0.3 + v * 0.55 + (st.charge ? 0.2 : 0); P.t.rotation.y = -u * 0.4 + v * 0.5; P.t.rotation.z = mv ? q * 0.07 : 0; P.head.rotation.x = -0.1 + u * 0.2 - (st.cast > 0 ? 0.4 : 0); P.head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.3;
    P.armL.rotation.z = -0.2 - u * 0.3; P.armR.rotation.z = 0.14; if (atk <= 0) P.armR.rotation.x = -0.3 + br * 0.04 + (mv ? q * 0.2 : 0);
    cape.rotation.x = 0.1 + (mv ? 0.25 : 0) + br * 0.03 + v * 0.3;
  } };
}, { s: 2.5, boss: 1 });

// ---- zone 6: Crystal ------------------------------------------------------------------
D('gembeetle', 0x2a6a5a, 0xff7ae0, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, gem = X.acc, gem2 = 0x7ae0ff, P = bugC(X, 3, { bx: 0.3, by: 0.16, z0: 0.2, dz: 0.2, span: 0.26, fan: 0.6, leg: GOLD, leg2: 0xb08a20 }), b = P.b;
  b.add(B(0.76, 0.2, 0.76, c, 0, 0.3, -0.08), B(0.6, 0.08, 0.6, light, 0, 0.44, -0.08), B(0.8, 0.05, 0.8, GOLD, 0, 0.2, -0.08), B(0.5, 0.18, 0.24, dark, 0, 0.28, 0.4), B(0.03, 0.1, 0.6, GOLD, 0, 0.45, -0.08),
    rot(B(0.08, 0.08, 0.34, GOLD, -0.16, 0.3, 0.62), 0, 0.5, 0), rot(B(0.08, 0.08, 0.34, GOLD, 0.16, 0.3, 0.62), 0, -0.5, 0), B(0.06, 0.06, 0.12, GOLD, -0.12, 0.3, 0.8), B(0.06, 0.06, 0.12, GOLD, 0.12, 0.3, 0.8));
  eyes(b, 0.16, 0.3, 0.525, 0.07, 0.06, X.eye);
  const gems = pivot(0, 0.46, -0.08);
  for (const [x, z, hh, rx, rz, col] of [[-0.16, 0.1, 0.4, 0.2, 0.3, gem], [0.14, 0.0, 0.5, -0.1, -0.25, gem2], [0.0, -0.2, 0.36, -0.4, 0.05, gem], [-0.2, -0.14, 0.26, -0.3, 0.4, gem2], [0.22, -0.22, 0.28, -0.3, -0.4, gem], [0.06, 0.2, 0.24, 0.4, -0.1, 0xffffff]]) gems.add(rot(E(0.12, hh, 0.12, col, x, hh * 0.4, z), rx, 0.5, rz));
  b.add(gems);
  return { g: P.g, h: 0.95, r: 0.52, top: [b, 0.5, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk);
    scuttle(P.sets, t, mv, 17, 0.26);
    b.position.y = mv ? Math.abs(S(t * 17)) * 0.015 : 0; b.rotation.x = (st.charge ? 0.2 : 0) - u * 0.25 + v * 0.3; b.position.z = -u * 0.14 + v * 0.28; b.rotation.z = mv ? S(t * 8.5) * 0.04 : 0;
    gems.scale.y = 1 + S(t * 2.4) * 0.05 + u * 0.3;
  } };
});
D('prism', 0xd8f4ff, 0xb48cff, 0xff7ae0, (X) => {
  const { c, light } = X, g = G(), b = pivot(0, 1.15, 0), orb = pivot(0, 0, 0);
  const shell = pivot(0, 0, 0, gel(0.5, rot(B(0.62, 0.62, 0.62, c, 0, 0, 0), 0.6155, 0, PI / 4), rot(B(0.26, 1.2, 0.26, X.acc, 0, 0, 0), 0, PI / 4, 0)));
  const eye = pivot(0, 0, 0.12, E(0.36, 0.36, 0.1, 0xffffff, 0, 0, 0.1), E(0.2, 0.2, 0.06, X.eye, 0, 0, 0.17), B(0.09, 0.14, 0.04, INK, 0, 0, 0.2), B(0.4, 0.06, 0.12, X.acc, 0, 0.21, 0.1), B(0.4, 0.06, 0.12, X.acc, 0, -0.21, 0.1));
  const rb = [0xff6a6a, 0xffe060, 0x6aff9a, 0x6ac8ff];
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; orb.add(rot(E(0.1, 0.3, 0.16, rb[i], S(a) * 0.62, 0, C(a) * 0.62), 0, a, 0.5)); }
  orb.rotation.z = 0.35; b.add(shell, eye, orb); g.add(b);
  return { g, h: 1.65, r: 0.44, fly: 'float', top: [b, 0.6, 0.2], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    b.position.y = 1.15 + S(t * 2.1) * 0.08; shell.rotation.y = t * 0.9; orb.rotation.y = -t * (1.3 + u * 5); orb.scale.setScalar(1 - u * 0.4 + v * 0.3); b.rotation.x = mv ? 0.12 : 0;
    eye.scale.setScalar(1 + u * 0.35 - v * 0.15 + S(t * 3) * 0.03); eye.position.z = 0.12 + u * 0.06;
  } };
}, { fly: 'float' });
D('shardgolem', 0x4a3e7a, 0xc8a0ff, 0x7ae0ff, (X) => {
  const { c, dark, darker, light } = X, cr = X.acc, cr2 = 0x7ae0ff, g = G();
  const leg = (s) => pivot(s * 0.2, 0.66, 0, rot(B(0.2, 0.4, 0.22, dark, 0, -0.16, 0), 0, 0, s * 0.1), rot(E(0.14, 0.4, 0.14, s < 0 ? cr : cr2, s * 0.04, -0.46, 0.02), 0, 0.5, s * 0.08), B(0.22, 0.08, 0.3, darker, s * 0.06, -0.62, 0.04));
  const legL = leg(-1), legR = leg(1);
  const armL = pivot(-0.5, 0.7, 0, B(0.2, 0.3, 0.22, dark, 0, -0.1, 0), rot(E(0.2, 0.9, 0.14, cr, -0.04, -0.7, 0.06), 0.1, 0.4, 0), rot(E(0.14, 0.6, 0.1, 0xffffff, 0.06, -0.6, 0.12), 0.2, 0.4, -0.1), rot(E(0.12, 0.5, 0.1, cr2, -0.14, -0.5, 0.0), 0.0, 0.4, 0.15), rot(E(0.14, 0.4, 0.14, cr, -0.1, 0.2, 0), 0, 0.5, 0.4));
  const armR = pivot(0.48, 0.7, 0, B(0.2, 0.44, 0.22, dark, 0, -0.16, 0), B(0.24, 0.2, 0.26, c, 0.02, -0.46, 0), rot(E(0.08, 0.3, 0.08, cr2, -0.06, -0.7, 0.08), 0.3, 0, 0.2), rot(E(0.08, 0.34, 0.08, cr2, 0.06, -0.7, 0.08), 0.3, 0, -0.2), rot(E(0.08, 0.26, 0.08, cr2, 0.02, -0.68, -0.06), -0.3, 0, 0), rot(E(0.12, 0.5, 0.12, cr2, 0.1, 0.26, 0), 0, 0.5, -0.4), rot(E(0.1, 0.3, 0.1, 0xffffff, -0.04, 0.2, -0.06), -0.3, 0.5, -0.1));
  const head = pivot(0, 0.84, 0.06, B(0.3, 0.26, 0.3, dark, 0, 0.1, 0), E(0.22, 0.05, 0.03, X.eye, 0, 0.12, 0.155), rot(E(0.1, 0.36, 0.1, cr, 0, 0.36, -0.04), -0.2, 0.5, 0), rot(E(0.08, 0.24, 0.08, cr2, -0.12, 0.3, 0), -0.1, 0.5, 0.4), rot(E(0.08, 0.24, 0.08, cr2, 0.12, 0.3, 0), -0.1, 0.5, -0.4));
  const t = pivot(0, 0.66, 0, B(0.36, 0.3, 0.3, dark, 0, 0.14, 0), B(0.8, 0.46, 0.44, c, 0, 0.56, 0), B(0.5, 0.2, 0.36, light, 0, 0.36, 0.02), E(0.18, 0.24, 0.04, cr, 0, 0.56, 0.225), rot(E(0.14, 0.5, 0.14, cr, -0.2, 0.86, -0.2), -0.4, 0.5, 0.3), rot(E(0.12, 0.4, 0.12, cr2, 0.22, 0.84, -0.22), -0.4, 0.5, -0.3), rot(E(0.1, 0.3, 0.1, 0xffffff, 0, 0.78, -0.26), -0.6, 0.5, 0), armL, armR, head);
  g.add(legL, legR, t);
  return { g, h: 2.0, r: 0.5, top: [head, 0.5, 0.26], anim(tm, mv, atk) {
    const q = S(tm * 6.5), a = mv ? (q > 0 ? 1 : -1) * Math.min(1, Math.abs(q) * 2) * 0.4 : 0, u = wind(atk), v = hit(atk), br = S(tm * 1.7);
    legL.rotation.x = a; legR.rotation.x = -a; t.position.y = 0.66 + (mv ? Math.abs(q) * 0.05 : br * 0.01); t.rotation.z = mv ? a * 0.15 : 0; t.rotation.x = 0.04 - u * 0.25 + v * 0.45; t.rotation.y = u * 0.5 - v * 0.5;
    armL.rotation.x = -a * 0.5 - 2.6 * u - 0.9 * v; armL.rotation.z = -0.15 - br * 0.03 - v * 0.4; armR.rotation.x = a * 0.5 - 0.8 * u; armR.rotation.z = 0.15 + br * 0.03 + u * 0.7 + v * 0.3;
    head.rotation.y = mv || atk > 0 ? 0 : S(tm * 0.9) * 0.4; head.position.y = 0.84 + S(tm * 1.7 + 1) * 0.02;
  } };
});
D('mirrorknight', 0xd8e4f0, 0xb48cff, 0xffffff, (X) => {
  const { c, dark, darker, light, mini } = X, tr = X.acc, mir = 0xeaf6ff, pk = 0xff8ad8, cy = 0x7ae0ff;
  const P = bipC(X, { lh: 0.62, lw: 0.18, tw: 0.44, th: 0.56, td: 0.26, aw: 0.15, al: 0.62, hw: 0.36, hh: 0.38, hd: 0.36, leg: dark, lx: 0.12, foot: darker });
  const M = (w, h, d, x, y, z) => B(w, h, d, mir, x, y, z, 0.45);
  P.t.add(M(0.3, 0.3, 0.03, 0, 0.34, 0.135), B(0.5, 0.1, 0.3, dark, 0, 0.03, 0), B(0.48, 0.05, 0.28, tr, 0, 0.1, 0, 0.3), M(0.2, 0.2, 0.03, 0, 0.3, -0.135), rot(B(0.03, 0.34, 0.03, dark, 0, 0.34, 0.15), 0, 0, 0.78), B(0.2, 0.26, 0.06, dark, -0.12, -0.14, 0.12), B(0.2, 0.26, 0.06, dark, 0.12, -0.14, 0.12));
  P.head.add(M(0.3, 0.3, 0.03, 0, 0.19, 0.185), B(0.04, 0.24, 0.035, INK, 0, 0.19, 0.19), B(0.4, 0.08, 0.4, dark, 0, 0.36, 0), B(0.38, 0.1, 0.1, dark, 0, 0.03, 0.14));
  for (const [ar, s] of [[P.armL, -1], [P.armR, 1]]) ar.add(B(0.22, 0.16, 0.24, dark, s * 0.02, 0.04, 0), M(0.03, 0.12, 0.18, s * 0.125, 0.04, 0), B(0.18, 0.2, 0.18, dark, 0, -0.36, 0), B(0.16, 0.08, 0.16, darker, 0, -0.5, 0));
  for (const l of [P.legL, P.legR]) l.add(M(0.14, 0.2, 0.03, 0, -0.36, 0.105), B(0.2, 0.08, 0.06, dark, 0, -0.22, 0.1));
  const blade = (ar, col) => ar.add(B(0.05, 0.05, 0.16, darker, 0, -0.5, 0.1), B(0.22, 0.05, 0.05, tr, 0, -0.5, 0.2, 0.3), B(0.03, 0.1, 0.74, mir, 0, -0.5, 0.58, 0.5), B(0.03, 0.06, 0.12, mir, 0, -0.5, 1.0, 0.5), E(0.035, 0.03, 0.6, col, 0, -0.5, 0.56));
  let halo = null;
  if (!mini) {
    P.head.add(B(0.06, 0.3, 0.3, tr, 0, 0.52, -0.04, 0.3), B(0.06, 0.16, 0.14, tr, 0, 0.44, -0.26, 0.3));
    blade(P.armR, tr);
    const sh = sg(-0.12, -0.3, 0.06, 0, 0, 0, rot(B(0.04, 0.5, 0.5, dark, 0, 0, 0), PI / 4, 0, 0), rot(B(0.05, 0.4, 0.4, mir, -0.01, 0, 0, 0.5), PI / 4, 0, 0), E(0.06, 0.1, 0.1, tr, -0.02, 0, 0)); P.armL.add(sh);
  } else { // Facet, the Twin Mirror: two faces, twin crests, a blade in each hand, a ring of mirror shards
    P.head.add(M(0.3, 0.3, 0.03, 0, 0.19, -0.185), B(0.04, 0.24, 0.035, INK, 0, 0.19, -0.19), rot(B(0.06, 0.4, 0.2, pk, -0.14, 0.56, 0, 0.4), 0, 0, 0.4), rot(B(0.06, 0.4, 0.2, cy, 0.14, 0.56, 0, 0.4), 0, 0, -0.4), E(0.36, 0.04, 0.38, pk, -0.03, 0.31, 0), E(0.2, 0.04, 0.38, cy, 0.09, 0.311, 0));
    blade(P.armR, cy); blade(P.armL, pk);
    P.t.add(E(0.22, 0.05, 0.28, pk, -0.12, 0.5, 0), E(0.22, 0.05, 0.28, cy, 0.12, 0.5, 0), B(0.3, 0.5, 0.04, pk, -0.14, -0.26, -0.14), B(0.3, 0.5, 0.04, cy, 0.14, -0.26, -0.14));
    halo = pivot(0, 0.4, -0.3);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; halo.add(rot(B(0.14, 0.3, 0.03, mir, S(a) * 0.6, C(a) * 0.6, 0, 0.6), 0, 0, -a), rot(E(0.06, 0.12, 0.035, i % 2 ? pk : cy, S(a) * 0.6, C(a) * 0.6, 0), 0, 0, -a)); }
    P.t.add(halo);
  }
  return { g: P.g, h: mini ? 1.95 : 1.95, r: 0.34, top: [P.head, 0.4, 0.36], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 9, 0.6, 1), br = S(t * 2);
    P.t.rotation.x = 0.04 - u * 0.1 + v * 0.3 + (st.charge ? 0.2 : 0); P.t.rotation.y = -u * 0.9 + v * 1.4; P.head.rotation.y = u * 0.6 - v * 0.8 + (mv || atk > 0 ? 0 : S(t * 0.8) * 0.2);
    if (mini) { P.armL.rotation.x = -q * 0.3 - 2.3 * v - 0.4 * u; P.armL.rotation.z = -0.1 - u * 0.5; halo.rotation.z = t * 0.9; }
    else { P.armL.rotation.x = -0.7 - (st.shield ? 0.6 : 0) + br * 0.03; P.armL.rotation.z = 0.25; }
    P.armR.rotation.z = 0.1 + u * 0.5;
  } };
});
D('glassspider', 0xbfe8f4, 0xff4a6a, 0xff4a6a, (X) => {
  const { c, dark, darker, light } = X, core = X.acc, body = 0x3a4a6a, P = bugC(X, 4, { bx: 0.16, by: 0.62, z0: 0.24, dz: 0.12, span: 0.62, th: 0.05, fan: 1.0, leg: light, leg2: c }), b = P.b;
  b.add(B(0.36, 0.24, 0.42, body, 0, 0.66, 0.12), B(0.26, 0.1, 0.26, shade(body, 1.3), 0, 0.8, 0.1), rot(B(0.06, 0.34, 0.06, light, -0.08, 0.44, 0.34), -0.3, 0, 0), rot(B(0.06, 0.34, 0.06, light, 0.08, 0.44, 0.34), -0.3, 0, 0), E(0.04, 0.1, 0.04, core, -0.08, 0.3, 0.4), E(0.04, 0.1, 0.04, core, 0.08, 0.3, 0.4));
  eyes(b, 0.09, 0.72, 0.335, 0.08, 0.08, X.eye); eyes(b, 0.16, 0.66, 0.335, 0.05, 0.05, X.eye); eyes(b, 0.05, 0.82, 0.235, 0.05, 0.04, X.eye);
  const abd = pivot(0, 0.72, -0.08, E(0.16, 0.14, 0.16, core, 0, 0.12, -0.42), E(0.08, 0.08, 0.08, 0xffffff, 0, 0.02, -0.42), E(0.16, 0.14, 0.16, core, 0, -0.08, -0.42), B(0.2, 0.16, 0.14, body, 0, 0.02, -0.06),
    gel(0.5, B(0.6, 0.56, 0.66, c, 0, 0.04, -0.42), B(0.4, 0.4, 0.14, light, 0, 0.02, -0.8), rot(B(0.1, 0.5, 0.1, light, -0.16, 0.46, -0.3), -0.3, 0, 0.3), rot(B(0.1, 0.5, 0.1, light, 0.16, 0.46, -0.3), -0.3, 0, -0.3), rot(B(0.1, 0.6, 0.1, light, 0, 0.5, -0.56), -0.6, 0, 0), rot(B(0.08, 0.36, 0.08, light, -0.22, 0.34, -0.66), -0.7, 0, 0.3), rot(B(0.08, 0.36, 0.08, light, 0.22, 0.34, -0.66), -0.7, 0, -0.3)));
  b.add(abd);
  return { g: P.g, h: 1.0, r: 0.7, top: [b, 0.86, 0.26], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    scuttle(P.sets, t, mv, 10, 0.22);
    b.position.y = (mv ? Math.abs(S(t * 10)) * 0.04 : S(t * 1.8) * 0.03) - u * 0.14 + v * 0.06; b.position.z = -u * 0.12 + v * 0.3; b.rotation.x = -u * 0.3 + v * 0.2;
    abd.rotation.x = S(t * 2.2) * 0.06 + u * 0.5 - v * 0.3; abd.scale.setScalar(1 + S(t * 2.2) * 0.03);
  } };
}, { s: 1.9, mini: 1 });
D('seraph', 0xd890ff, 0x9ff4ff, 0xffffff, (X) => {
  const { c, dark, darker, light } = X, sh = X.acc, g = G(), b = pivot(0, 0, 0), wings = [];
  b.add(rot(B(0.3, 0.6, 0.3, c, 0, 0.9, 0), 0, PI / 4, 0), rot(B(0.22, 0.5, 0.22, dark, 0, 0.5, 0), 0, PI / 4, 0), rot(E(0.12, 0.44, 0.12, sh, 0, 0.2, 0), 0, PI / 4, 0), B(0.5, 0.14, 0.34, c, 0, 1.14, 0), B(0.36, 0.44, 0.24, light, 0, 1.4, 0), B(0.56, 0.14, 0.3, c, 0, 1.62, 0),
    rot(E(0.14, 0.14, 0.05, sh, 0, 1.46, 0.125), 0, 0, PI / 4), B(0.2, 0.3, 0.26, dark, 0, 1.2, 0), rot(B(0.1, 0.5, 0.04, c, -0.2, 0.86, 0.16), 0.15, 0, 0.12), rot(B(0.1, 0.5, 0.04, c, 0.2, 0.86, 0.16), 0.15, 0, -0.12), rot(B(0.1, 0.6, 0.04, dark, -0.16, 0.8, -0.18), -0.15, 0, 0.1), rot(B(0.1, 0.6, 0.04, dark, 0.16, 0.8, -0.18), -0.15, 0, -0.1));
  const halo = pivot(0, 0.52, -0.02);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; halo.add(rot(E(0.07, 0.07, i % 2 ? 0.2 : 0.3, i % 2 ? 0xffffff : sh, S(a) * 0.3, 0, C(a) * 0.3), 0, a, 0)); }
  const head = pivot(0, 1.7, 0.02, B(0.28, 0.32, 0.28, 0xf4ecff, 0, 0.16, 0), B(0.3, 0.1, 0.3, c, 0, 0.3, 0), B(0.2, 0.2, 0.06, c, 0, 0.14, -0.16), rot(E(0.07, 0.3, 0.07, sh, 0, 0.5, 0), 0, PI / 4, 0), rot(E(0.06, 0.2, 0.06, sh, -0.12, 0.42, 0), 0, 0, 0.4), rot(E(0.06, 0.2, 0.06, sh, 0.12, 0.42, 0), 0, 0, -0.4), B(0.03, 0.14, 0.03, darker, 0, 0.1, 0.145), halo);
  eyes(head, 0.07, 0.19, 0.145, 0.08, 0.03, X.eye);
  const arm = (s) => pivot(s * 0.34, 1.6, 0, B(0.1, 0.44, 0.1, light, 0, -0.2, 0), B(0.09, 0.4, 0.09, c, 0, -0.58, 0.02), B(0.16, 0.12, 0.2, c, s * 0.02, 0.02, 0), rot(E(0.05, 0.6, 0.12, sh, 0, -0.9, 0.06), 0.15, 0, 0), rot(E(0.04, 0.2, 0.08, 0xffffff, 0, -1.2, 0.1), 0.15, 0, 0));
  const armL = arm(-1), armR = arm(1);
  const wing = (s, y, len, n, tilt) => { const w = pivot(s * 0.14, y, -0.14); for (let i = 0; i < n; i++) { const a = tilt + i * 0.36, l = len * (1 - i * 0.14); w.add(rot(B(l, 0.1, 0.05, i % 2 ? c : light, s * C(a) * l * 0.55, S(a) * l * 0.55, -i * 0.03, 0.25), 0, 0, s * a), rot(E(l * 0.3, 0.07, 0.055, sh, s * C(a) * l * 0.98, S(a) * l * 0.98, -i * 0.03), 0, 0, s * a)); } w.userData.s = s; wings.push(w); b.add(w); return w; };
  wing(-1, 1.56, 1.2, 4, 0.1); wing(1, 1.56, 1.2, 4, 0.1); wing(-1, 1.34, 0.9, 3, -0.5); wing(1, 1.34, 0.9, 3, -0.5); wing(-1, 1.14, 0.6, 2, -1.0); wing(1, 1.14, 0.6, 2, -1.0);
  b.add(head, armL, armR); g.add(b);
  return { g, h: 2.4, r: 0.6, fly: 'fly', top: [head, 0.36, 0.28], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), k = Math.max(u, v);
    b.position.y = 0.1 + S(t * 1.8) * 0.08; b.rotation.x = (mv ? 0.14 : 0) - u * 0.12 + v * 0.2; b.rotation.z = S(t * 1.1) * 0.03;
    for (let i = 0; i < 6; i++) { const w = wings[i], s = w.userData.s, f = S(t * 3 - (i >> 1) * 0.7) * 0.22; w.rotation.y = s * (-0.35 - f + k * 0.5); w.rotation.z = s * (f * 0.4 + u * 0.3); }
    armL.rotation.x = -0.1 - k * 1.5 + S(t * 1.5) * 0.05; armR.rotation.x = -0.1 - k * 1.5 - S(t * 1.5) * 0.05; armL.rotation.z = -0.3 - u * 0.7 + v * 0.5; armR.rotation.z = 0.3 + u * 0.7 - v * 0.5;
    halo.rotation.y = t * 1.2; halo.position.y = 0.52 + S(t * 2.4) * 0.03; head.rotation.x = -u * 0.2 + v * 0.15; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.25;
    if (st.shield) halo.scale.setScalar(1.5); else halo.scale.setScalar(1);
  } };
}, { s: 2.5, boss: 1, fly: 'fly' });

// ---- zone 7: Lava ---------------------------------------------------------------------
D('imp', 0xc8321e, 0xffb040, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, fl = X.acc, P = bipC(X, { lh: 0.22, lw: 0.1, tw: 0.3, th: 0.3, td: 0.24, aw: 0.08, al: 0.36, hw: 0.44, hh: 0.38, hd: 0.4, lx: 0.08, sh: 0.06 });
  P.t.add(B(0.2, 0.18, 0.03, light, 0, 0.12, 0.125));
  P.head.add(rot(B(0.08, 0.26, 0.08, BONE, -0.17, 0.46, 0), 0, 0, 0.35), rot(B(0.08, 0.26, 0.08, BONE, 0.17, 0.46, 0), 0, 0, -0.35), rot(B(0.06, 0.12, 0.06, BONE, -0.12, 0.62, 0), 0, 0, -0.3), rot(B(0.06, 0.12, 0.06, BONE, 0.12, 0.62, 0), 0, 0, 0.3),
    rot(B(0.26, 0.14, 0.04, dark, -0.32, 0.2, 0), 0, 0, 0.3), rot(B(0.26, 0.14, 0.04, dark, 0.32, 0.2, 0), 0, 0, -0.3), B(0.28, 0.08, 0.03, INK, 0, 0.09, 0.205), B(0.05, 0.06, 0.03, BONE, -0.09, 0.1, 0.21), B(0.05, 0.06, 0.03, BONE, 0.09, 0.1, 0.21), B(0.05, 0.05, 0.03, BONE, 0, 0.07, 0.21), B(0.08, 0.08, 0.08, darker, 0, 0.18, 0.22));
  eyes(P.head, 0.1, 0.24, 0.205, 0.11, 0.09, X.eye);
  const wl = pivot(-0.1, 0.24, -0.13, B(0.3, 0.04, 0.04, darker, -0.15, 0.06, 0), B(0.28, 0.2, 0.03, dark, -0.16, -0.04, 0), B(0.1, 0.1, 0.03, dark, -0.24, -0.16, 0)), wr = pivot(0.1, 0.24, -0.13, B(0.3, 0.04, 0.04, darker, 0.15, 0.06, 0), B(0.28, 0.2, 0.03, dark, 0.16, -0.04, 0), B(0.1, 0.1, 0.03, dark, 0.24, -0.16, 0));
  const tail = pivot(0, 0.04, -0.12, rot(B(0.05, 0.05, 0.3, dark, 0, 0, -0.14), 0.4, 0, 0), rot(B(0.05, 0.24, 0.05, dark, 0, 0.16, -0.3), 0, 0, 0), E(0.12, 0.14, 0.1, fl, 0, 0.34, -0.3), E(0.07, 0.1, 0.06, 0xffffff, 0, 0.44, -0.3));
  const ball = pivot(0, -0.34, 0.06, E(0.2, 0.2, 0.2, fl, 0, 0, 0), E(0.1, 0.12, 0.1, 0xffffff, 0, 0.12, 0), glow(0.34, 0.34, 0.34, fl, 0, 0, 0, 0.25)); P.armR.add(ball);
  P.t.add(wl, wr, tail);
  return { g: P.g, h: 1.4, r: 0.28, top: [P.head, 0.4, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), f = S(t * 18);
    bipMove(P, t, false, u, v, 1, 0, 1);
    const hop = 0.14 + S(t * 4) * 0.05 + (mv ? Math.abs(S(t * 8)) * 0.08 : 0); P.t.position.y = P.lh + hop; P.legL.position.y = P.legR.position.y = P.lh + hop; P.legL.rotation.x = 0.4 + S(t * 4) * 0.2; P.legR.rotation.x = 0.2 - S(t * 4) * 0.2;
    wl.rotation.y = f * 0.6 + 0.3; wr.rotation.y = -f * 0.6 - 0.3; tail.rotation.y = S(t * 3) * 0.5; tail.rotation.x = S(t * 2) * 0.2;
    P.t.rotation.x = (mv ? 0.25 : 0.05) - u * 0.3 + v * 0.5; P.head.rotation.z = S(t * 2.2) * 0.1; P.armL.rotation.x = -0.4 + S(t * 4) * 0.2; P.armL.rotation.z = -0.5;
    ball.visible = atk > 0 && v < 0.4; ball.scale.setScalar(0.4 + u * 0.8);
  } };
});
D('hound', 0x3a2622, 0xff6a2c, 0xffe060, (X) => {
  const { c, dark, darker, light, mini } = X, mag = X.acc, hot = 0xffd060, P = quadC(X, 0.5, 0.44, 1.0, 0.42, 0.16, { hy: 0.8, hz: 0.0, ty: 0.8 }), { b, head, tail } = P;
  b.add(B(0.6, 0.52, 0.44, c, 0, 0.68, 0.28), B(0.4, 0.3, 0.3, dark, 0, 0.62, -0.38), E(0.04, 0.06, 0.5, mag, -0.255, 0.66, -0.1), E(0.04, 0.3, 0.06, mag, -0.255, 0.6, 0.06), E(0.04, 0.06, 0.4, mag, 0.255, 0.58, -0.16), E(0.04, 0.26, 0.06, mag, 0.255, 0.68, -0.3), E(0.3, 0.04, 0.06, mag, 0, 0.865, -0.2), E(0.06, 0.04, 0.4, mag, 0.1, 0.865, -0.12), E(0.34, 0.06, 0.7, mag, 0, 0.41, 0));
  for (const l of P.legs) l.add(E(0.17, 0.05, 0.17, mag, 0, -0.26, 0));
  const jaw = pivot(0, -0.12, 0.14, B(mini ? 0.44 : 0.34, 0.12, mini ? 0.46 : 0.4, dark, 0, -0.02, 0.2), E(0.24, 0.03, 0.3, mag, 0, 0.045, 0.2), B(0.05, mini ? 0.2 : 0.1, 0.05, BONE, -0.13, 0.08, 0.36), B(0.05, mini ? 0.2 : 0.1, 0.05, BONE, 0.13, 0.08, 0.36), ...(mini ? [B(0.05, 0.12, 0.05, BONE, -0.19, 0.08, 0.2), B(0.05, 0.12, 0.05, BONE, 0.19, 0.08, 0.2), E(0.05, 0.2, 0.04, mag, 0.08, -0.16, 0.4)] : []));
  head.add(B(0.4, 0.32, 0.36, c, 0, 0.04, 0.14), B(0.3, 0.18, 0.26, dark, 0, 0.0, 0.42), B(0.44, 0.08, 0.2, darker, 0, 0.2, 0.2), rot(B(0.1, 0.2, 0.08, darker, -0.16, 0.28, 0.02), -0.3, 0, 0.3), rot(B(0.1, 0.2, 0.08, darker, 0.16, 0.28, 0.02), -0.3, 0, -0.3), E(0.08, 0.04, 0.03, mag, -0.07, 0.02, 0.555), E(0.08, 0.04, 0.03, mag, 0.07, 0.02, 0.555), jaw);
  eyes(head, 0.11, 0.1, 0.325, 0.1, 0.06, X.eye);
  const mane = pivot(0, 0.94, 0.3);
  for (let i = 0; i < 5; i++) mane.add(rot(E(0.14 - i * 0.01, 0.3 - i * 0.03 + (mini ? 0.14 : 0), 0.12, i % 2 ? hot : mag, (i % 2 ? 0.06 : -0.06), 0.1, 0.14 - i * 0.17), -0.5, 0, 0));
  b.add(mane);
  tail.add(rot(E(0.1, 0.1, 0.3, mag, 0, 0.06, -0.12), -0.5, 0, 0), rot(E(0.14, 0.14, 0.2, hot, 0, 0.2, -0.3), -0.5, 0, 0), rot(E(0.08, 0.08, 0.14, 0xffffff, 0, 0.3, -0.42), -0.5, 0, 0));
  let tail2 = null;
  if (mini) { // Cinderjaw: underbite full of tusks, spiked chain collar, shoulder spikes, twin flame tails
    b.add(B(0.66, 0.12, 0.14, 0x6a727e, 0, 0.74, 0.5), B(0.7, 0.14, 0.1, 0x8a929e, 0, 0.74, 0.5));
    for (const [x, y] of [[-0.3, 0.9], [0.3, 0.9], [-0.36, 0.74], [0.36, 0.74], [0, 0.98]]) b.add(rot(B(0.07, 0.2, 0.07, 0xc8ccd4, x, y + 0.04, 0.5), 0, 0, -x * 1.6));
    b.add(rot(B(0.1, 0.3, 0.1, darker, -0.3, 0.98, 0.24), 0, 0, 0.5), rot(B(0.1, 0.3, 0.1, darker, 0.3, 0.98, 0.24), 0, 0, -0.5), B(0.06, 0.2, 0.06, 0x6a727e, 0.1, 0.6, 0.54), B(0.08, 0.08, 0.06, 0x6a727e, 0.1, 0.46, 0.54));
    tail2 = pivot(0.1, 0.76, -0.5, rot(E(0.09, 0.09, 0.3, hot, 0, 0.06, -0.12), -0.5, 0.4, 0), rot(E(0.12, 0.12, 0.18, mag, 0.1, 0.2, -0.28), -0.5, 0.4, 0)); b.add(tail2);
  }
  return { g: P.g, h: mini ? 1.35 : 1.2, r: 0.46, top: [head, 0.24, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 13, 0.85), ch = st.charge ? 1 : 0, br = st.cast > 0 && atk <= 0.69 ? 1 : 0;
    b.position.y = (mv ? S(t * 13 + 1) * 0.06 : S(t * 2.4) * 0.015) - u * 0.08; b.rotation.x = (mv ? C(t * 13) * 0.08 : 0) + ch * 0.1 + u * 0.1 - v * 0.14; b.position.z = -u * 0.14 + v * 0.3;
    head.rotation.x = ch * 0.2 - u * 0.25 + v * 0.3 - br * 0.2; head.rotation.y = mv || atk > 0 ? 0 : S(t * 1.0) * 0.3; jaw.rotation.x = 0.1 + S(t * 6) * 0.04 + Math.max(u * 0.6, v, br) * 0.7;
    mane.scale.y = 1 + S(t * 11) * 0.12 + S(t * 17) * 0.08 + u * 0.4; mane.rotation.x = mv ? -0.3 : 0; tail.rotation.y = S(t * 5) * 0.4; tail.scale.setScalar(1 + S(t * 13) * 0.1);
    if (tail2) { tail2.rotation.y = S(t * 5 + 2) * 0.4; tail2.scale.setScalar(1 + S(t * 15) * 0.1); }
  } };
});
D('tortoise', 0x5a4a42, 0xff6a2c, 0xffe060, (X) => {
  const { c, dark, darker, light } = X, mag = X.acc, skin = 0x8a6a4a, P = quadC(X, 0.84, 0.26, 0.96, 0.2, 0.24, { lx: 0.1, leg: skin, foot: 0x5a4430, hy: 0.4, hz: 0.0, ty: 0.3 }), { b, head, tail } = P;
  b.add(B(1.1, 0.26, 1.2, c, 0, 0.5, -0.02), B(1.16, 0.08, 1.26, darker, 0, 0.36, -0.02), B(0.84, 0.26, 0.92, dark, 0, 0.74, -0.02), B(0.54, 0.24, 0.6, c, 0, 0.98, -0.02), B(0.36, 0.1, 0.4, darker, 0, 1.12, -0.02), E(0.22, 0.06, 0.26, mag, 0, 1.16, -0.02),
    E(0.08, 0.3, 0.04, mag, 0.12, 0.92, 0.285), E(0.08, 0.26, 0.04, mag, 0.2, 0.66, 0.445), E(0.04, 0.3, 0.08, mag, -0.275, 0.9, -0.1), E(0.04, 0.24, 0.08, mag, -0.425, 0.66, -0.2), E(0.08, 0.2, 0.04, mag, -0.1, 0.92, -0.325), E(0.04, 0.2, 0.1, mag, 0.555, 0.5, 0.2), E(0.1, 0.2, 0.04, mag, -0.3, 0.5, 0.585),
    rot(B(0.14, 0.24, 0.14, darker, -0.4, 0.94, 0.36), 0.3, 0, 0.4), rot(B(0.14, 0.24, 0.14, darker, 0.4, 0.94, 0.36), 0.3, 0, -0.4), rot(B(0.14, 0.24, 0.14, darker, -0.4, 0.94, -0.4), -0.3, 0, 0.4), rot(B(0.14, 0.24, 0.14, darker, 0.4, 0.94, -0.4), -0.3, 0, -0.4));
  head.add(B(0.26, 0.24, 0.3, skin, 0, 0, 0.12), B(0.3, 0.3, 0.34, skin, 0, 0.04, 0.42), B(0.2, 0.12, 0.12, 0x5a4430, 0, -0.04, 0.62), B(0.32, 0.06, 0.2, 0x5a4430, 0, 0.2, 0.4), B(0.22, 0.04, 0.03, INK, 0, -0.06, 0.595));
  eyes(head, 0.13, 0.08, 0.595, 0.07, 0.07, X.eye);
  tail.add(rot(B(0.12, 0.1, 0.24, skin, 0, 0, -0.1), 0.4, 0, 0));
  const lava = pivot(0, 1.17, -0.02, E(0.16, 0.2, 0.18, 0xffd060, 0, 0.1, 0), E(0.1, 0.14, 0.1, 0xffffff, 0.02, 0.26, 0.02), glow(0.3, 0.3, 0.3, mag, 0, 0.14, 0, 0.25));
  b.add(lava);
  return { g: P.g, h: 1.25, r: 0.68, top: [b, 1.18, 0.4], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), a = gait(P.legs, t, mv, 5, 0.5);
    b.position.y = mv ? Math.abs(a) * 0.03 : S(t * 1.2) * 0.008; b.rotation.z = mv ? a * 0.06 : 0; b.rotation.x = u * 0.06 - v * 0.1;
    head.position.z = 0.48 - u * 0.26 + v * 0.06 + S(t * 0.9) * 0.02; head.rotation.x = -0.1 + S(t * 0.9) * 0.05 - v * 0.3; head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.6) * 0.35;
    lava.scale.set(1 + u * 0.3, 0.5 + S(t * 4) * 0.2 + u * 1.4 + v * 2.2, 1 + u * 0.3); tail.rotation.y = S(t * 2) * 0.3;
  } };
});
D('wraith', 0x3a3434, 0xff6a2c, 0xffb040, (X) => {
  const { c, dark, darker, light } = X, em = X.acc, g = G(), b = pivot(0, 1.2, 0), tails = [];
  b.add(B(0.5, 0.44, 0.3, c, 0, 0.1, 0), B(0.66, 0.16, 0.36, dark, 0, 0.3, 0), B(0.42, 0.3, 0.28, dark, 0, -0.2, 0), B(0.4, 0.4, 0.4, dark, 0, 0.58, 0.02), B(0.3, 0.12, 0.34, c, 0, 0.82, -0.04), B(0.16, 0.1, 0.2, c, 0, 0.9, -0.14), B(0.3, 0.3, 0.04, INK, 0, 0.56, 0.205), B(0.44, 0.5, 0.06, c, 0, 0.5, -0.2),
    E(0.04, 0.2, 0.03, em, -0.1, 0.1, 0.155), E(0.04, 0.14, 0.03, em, 0.06, 0.02, 0.155), E(0.12, 0.04, 0.03, em, 0.02, 0.2, 0.155));
  eyes(b, 0.08, 0.58, 0.225, 0.08, 0.05, X.eye);
  let par = b;
  for (let i = 0; i < 3; i++) { const w = 0.38 - i * 0.1, s = pivot(0, i ? -0.26 : -0.34, 0, B(w, 0.28, w * 0.7, i % 2 ? c : dark, 0, -0.13, 0), B(w * 0.3, 0.16, 0.05, darker, -w * 0.3, -0.3, 0), B(w * 0.3, 0.2, 0.05, darker, w * 0.3, -0.32, 0.02)); tails.push(s); par.add(s); par = s; }
  const arm = (s) => pivot(s * 0.36, 0.3, 0, rot(B(0.1, 0.5, 0.1, c, 0, -0.22, 0), 0, 0, 0), B(0.16, 0.2, 0.16, dark, 0, -0.06, 0), B(0.08, 0.44, 0.08, darker, 0, -0.66, 0.02), B(0.03, 0.2, 0.03, BONE, -0.05, -0.96, 0.04), B(0.03, 0.24, 0.03, BONE, 0, -0.98, 0.06), B(0.03, 0.2, 0.03, BONE, 0.05, -0.96, 0.04), B(0.14, 0.2, 0.04, c, 0, -0.4, -0.06));
  const armL = arm(-1), armR = arm(1);
  const emb = pivot(0, 0, 0);
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; emb.add(E(0.06, 0.06, 0.06, i % 2 ? em : 0xffe060, S(a) * 0.5, -0.4 + i * 0.26, C(a) * 0.5)); }
  b.add(armL, armR, emb); g.add(b);
  return { g, h: 2.15, r: 0.36, fly: 'float', top: [b, 0.94, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    b.position.y = 1.2 + S(t * 1.7) * 0.09; b.rotation.x = (mv ? 0.3 : 0.06) - u * 0.2 + v * 0.4; b.rotation.z = S(t * 1.1) * 0.04;
    for (let i = 0; i < 3; i++) { const s = tails[i]; s.rotation.x = -(mv ? 0.3 : 0.05) + S(t * 2.4 - i * 0.9) * 0.14; s.rotation.z = S(t * 1.9 - i * 0.8) * 0.16; }
    armL.rotation.x = -0.3 + S(t * 1.5) * 0.1 - u * 1.2 - v * 1.4; armR.rotation.x = -0.3 - S(t * 1.5) * 0.1 - u * 1.2 - v * 1.4; armL.rotation.z = -0.2 - u * 0.7 + v * 0.6; armR.rotation.z = 0.2 + u * 0.7 - v * 0.6;
    emb.rotation.y = t * 1.3; emb.position.y = S(t * 2.3) * 0.08;
  } };
}, { fly: 'float' });
D('forgetitan', 0x3e3a3a, 0xff6a2c, 0xffd060, (X) => {
  const { c, dark, darker, light } = X, mag = X.acc, steel = 0x6a727e, P = bipC(X, { lh: 0.5, lw: 0.3, tw: 0.92, th: 0.8, td: 0.56, aw: 0.28, al: 0.82, hw: 0.36, hh: 0.3, hd: 0.34, lx: 0.26, hz: 0.1, leg: dark, sh: 0.16 });
  P.t.add(E(0.5, 0.36, 0.04, mag, 0, 0.3, 0.285), E(0.3, 0.2, 0.05, 0xffe060, 0, 0.26, 0.29), B(0.05, 0.4, 0.06, darker, -0.16, 0.3, 0.3), B(0.05, 0.4, 0.06, darker, 0, 0.3, 0.3), B(0.05, 0.4, 0.06, darker, 0.16, 0.3, 0.3), B(0.6, 0.06, 0.07, steel, 0, 0.52, 0.3), B(0.6, 0.06, 0.07, steel, 0, 0.08, 0.3),
    B(1.0, 0.2, 0.62, steel, 0, 0.74, 0), B(0.2, 0.5, 0.2, darker, -0.34, 1.1, -0.14), B(0.24, 0.06, 0.24, steel, -0.34, 1.36, -0.14), E(0.14, 0.04, 0.14, mag, -0.34, 1.4, -0.14), B(0.16, 0.36, 0.16, darker, 0.36, 1.02, -0.16), B(0.2, 0.06, 0.2, steel, 0.36, 1.22, -0.16), E(0.1, 0.04, 0.1, mag, 0.36, 1.26, -0.16),
    B(0.96, 0.12, 0.6, darker, 0, 0.0, 0), B(0.1, 0.5, 0.1, steel, -0.3, 0.3, -0.32), B(0.1, 0.5, 0.1, steel, 0.3, 0.3, -0.32), B(0.5, 0.1, 0.1, steel, 0, 0.56, -0.32));
  for (const [x, y] of [[-0.38, 0.64], [0.38, 0.64], [-0.38, 0.1], [0.38, 0.1]]) P.t.add(B(0.07, 0.07, 0.04, 0xc8ccd4, x, y, 0.285));
  P.head.add(B(0.4, 0.12, 0.38, steel, 0, 0.26, 0), E(0.26, 0.06, 0.03, X.eye, 0, 0.14, 0.175), B(0.1, 0.14, 0.06, darker, 0, 0.02, 0.17));
  P.armL.add(B(0.5, 0.14, 0.44, steel, -0.08, 0.12, 0), B(0.34, 0.14, 0.3, darker, -0.06, 0.26, 0), B(0.6, 0.1, 0.4, steel, -0.1, 0.38, 0), B(0.34, 0.34, 0.36, steel, 0, -0.6, 0), E(0.36, 0.05, 0.38, mag, 0, -0.4, 0));
  P.armR.add(B(0.36, 0.2, 0.38, steel, 0.04, 0.1, 0), B(0.34, 0.34, 0.36, steel, 0, -0.6, 0), E(0.36, 0.05, 0.38, mag, 0, -0.4, 0),
    B(0.1, 0.1, 1.3, 0x5a4a3a, 0, -0.62, 0.5), B(0.5, 0.46, 0.4, darker, 0, -0.62, 1.1), B(0.54, 0.5, 0.08, steel, 0, -0.62, 0.92), B(0.54, 0.5, 0.08, steel, 0, -0.62, 1.28), E(0.36, 0.3, 0.04, mag, 0, -0.62, 1.325), E(0.04, 0.2, 0.2, mag, 0.255, -0.62, 1.1));
  for (const l of [P.legL, P.legR]) l.add(B(0.36, 0.2, 0.4, steel, 0, -0.38, 0.02), B(0.32, 0.1, 0.06, steel, 0, -0.14, 0.17));
  const smoke = pivot(0, 0, 0, B(0.16, 0.14, 0.16, 0x8a8a8a, -0.34, 1.5, -0.14), B(0.22, 0.18, 0.22, 0xa8a8a8, -0.3, 1.74, -0.18), B(0.14, 0.12, 0.14, 0x8a8a8a, 0.36, 1.4, -0.16)); P.t.add(smoke);
  return { g: P.g, h: 2.0, r: 0.62, top: [P.head, 0.32, 0.36], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 4.6, 0.45, 1), br = S(t * 1.3);
    P.t.rotation.x = 0.06 - u * 0.25 + v * 0.5; P.t.rotation.y = -u * 0.5 + v * 0.6; P.t.rotation.z = mv ? q * 0.08 : 0; P.armL.rotation.z = -0.15 - br * 0.02; P.armR.rotation.z = 0.12;
    if (atk <= 0) P.armR.rotation.x = -0.2 + (mv ? q * 0.15 : 0);
    const k = (t * 0.6) % 1; smoke.position.y = k * 0.4; smoke.scale.setScalar(0.6 + k * 0.8); smoke.position.x = S(t * 2) * 0.04;
    P.head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.4;
  } };
}, { s: 1.9, mini: 1 });
D('drake', 0x7a2416, 0xffa030, 0xffe060, (X) => {
  const R = drakeBody(X, { wingScale: 1.5 }), b = R.b, head = R.top[0], mag = X.acc, dk = X.darker;
  b.add(E(0.04, 0.06, 0.7, mag, -0.355, 0.8, 0), E(0.04, 0.24, 0.06, mag, -0.355, 0.7, 0.2), E(0.04, 0.2, 0.06, mag, -0.355, 0.72, -0.3), E(0.04, 0.06, 0.7, mag, 0.355, 0.7, -0.04), E(0.04, 0.24, 0.06, mag, 0.355, 0.8, 0.1), E(0.04, 0.2, 0.06, mag, 0.355, 0.62, -0.36), E(0.36, 0.04, 0.8, mag, 0, 0.415, 0),
    rot(B(0.12, 0.4, 0.14, dk, 0, 1.24, 0.3), -0.4, 0, 0), rot(B(0.12, 0.46, 0.14, dk, 0, 1.26, 0.02), -0.4, 0, 0), rot(B(0.12, 0.4, 0.14, dk, 0, 1.22, -0.26), -0.4, 0, 0), rot(B(0.12, 0.34, 0.12, BONE, -0.38, 1.04, 0.3), 0, 0, 0.7), rot(B(0.12, 0.34, 0.12, BONE, 0.38, 1.04, 0.3), 0, 0, -0.7), E(0.3, 0.3, 0.04, mag, 0, 0.74, 0.605));
  head.add(rot(B(0.08, 0.08, 0.5, BONE, -0.2, 0.3, -0.2), 0.6, -0.3, 0), rot(B(0.08, 0.08, 0.5, BONE, 0.2, 0.3, -0.2), 0.6, 0.3, 0), rot(B(0.07, 0.07, 0.3, mag, -0.24, 0.12, -0.14, 0.5), 0.2, -0.5, 0), rot(B(0.07, 0.07, 0.3, mag, 0.24, 0.12, -0.14, 0.5), 0.2, 0.5, 0), B(0.1, 0.16, 0.1, BONE, 0, 0.24, 0.58), E(0.05, 0.04, 0.03, mag, -0.08, 0.06, 0.665), E(0.05, 0.04, 0.03, mag, 0.08, 0.06, 0.665),
    B(0.06, 0.12, 0.06, BONE, -0.1, -0.12, 0.3), B(0.06, 0.12, 0.06, BONE, 0.1, -0.12, 0.3));
  R.h = 1.75; R.r = 0.8;
  return R;
}, { s: 2.8, boss: 1 });

// ---- zone 8: Shadow -------------------------------------------------------------------
D('voidknight', 0x1c1830, 0x8a4cff, 0xb44cff, (X) => {
  const { c, dark, darker, light } = X, vg = X.acc, P = bipC(X, { lh: 0.6, lw: 0.24, tw: 0.62, th: 0.62, td: 0.36, aw: 0.22, al: 0.68, hw: 0.4, hh: 0.4, hd: 0.4, lx: 0.17, leg: dark });
  P.t.add(B(0.5, 0.4, 0.04, light, 0, 0.36, 0.185), E(0.06, 0.26, 0.03, vg, 0, 0.36, 0.21), E(0.2, 0.06, 0.03, vg, 0, 0.42, 0.21), B(0.66, 0.12, 0.4, darker, 0, 0.03, 0), B(0.22, 0.3, 0.06, light, -0.18, -0.16, 0.17), B(0.22, 0.3, 0.06, light, 0.18, -0.16, 0.17), B(0.2, 0.36, 0.06, light, 0, -0.2, 0.18));
  P.head.add(B(0.44, 0.1, 0.44, light, 0, 0.36, 0), B(0.3, 0.08, 0.03, INK, 0, 0.2, 0.205), E(0.26, 0.04, 0.03, vg, 0, 0.2, 0.21), B(0.06, 0.3, 0.05, light, 0, 0.2, 0.215), rot(B(0.1, 0.4, 0.1, light, -0.24, 0.5, 0), 0, 0, 0.5), rot(B(0.1, 0.4, 0.1, light, 0.24, 0.5, 0), 0, 0, -0.5), rot(B(0.08, 0.3, 0.08, vg, -0.3, 0.78, 0, 0.4), 0, 0, -0.2), rot(B(0.08, 0.3, 0.08, vg, 0.3, 0.78, 0, 0.4), 0, 0, 0.2), B(0.3, 0.14, 0.1, darker, 0, 0.02, 0.18));
  for (const [ar, s] of [[P.armL, -1], [P.armR, 1]]) ar.add(B(0.36, 0.22, 0.4, light, s * 0.04, 0.08, 0), rot(B(0.1, 0.3, 0.1, light, s * 0.16, 0.28, 0), 0, 0, -s * 0.6), E(0.03, 0.08, 0.3, vg, s * 0.225, 0.06, 0), B(0.26, 0.24, 0.26, light, 0, -0.44, 0), B(0.2, 0.12, 0.2, darker, 0, -0.62, 0));
  for (const l of [P.legL, P.legR]) l.add(B(0.28, 0.24, 0.3, light, 0, -0.4, 0.02), B(0.2, 0.12, 0.06, light, 0, -0.2, 0.13));
  const cape = pivot(0, 0.6, -0.19, B(0.6, 0.7, 0.04, 0x3a1c5a, 0, -0.34, -0.02), B(0.2, 0.3, 0.04, 0x3a1c5a, -0.2, -0.82, -0.02), B(0.16, 0.2, 0.04, 0x3a1c5a, 0.06, -0.78, -0.02), B(0.14, 0.34, 0.04, 0x3a1c5a, 0.23, -0.84, -0.02)); P.t.add(cape);
  P.armR.add(B(0.07, 0.07, 0.36, darker, 0, -0.62, 0.1), B(0.4, 0.08, 0.08, light, 0, -0.62, 0.3), B(0.16, 0.06, 1.1, darker, 0, -0.62, 0.88), B(0.1, 0.06, 0.2, darker, 0, -0.62, 1.5), E(0.04, 0.07, 1.0, vg, 0, -0.62, 0.86), E(0.1, 0.1, 0.06, vg, 0, -0.62, 0.3));
  return { g: P.g, h: 2.1, r: 0.42, top: [P.head, 0.42, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv, u, v, 7, 0.5, 1), br = S(t * 1.6);
    P.t.rotation.x = 0.04 - u * 0.2 + v * 0.45 + (st.charge ? 0.22 : 0); P.t.rotation.y = -u * 0.7 + v * 1.0; P.t.rotation.z = mv ? q * 0.05 : 0;
    if (atk <= 0) P.armR.rotation.x = st.charge ? -1.3 : -0.5 + br * 0.03; P.armR.rotation.z = 0.1; P.armL.rotation.z = -0.14;
    cape.rotation.x = 0.08 + (mv || st.charge ? 0.4 + q * 0.06 : br * 0.03) + v * 0.3; P.head.rotation.y = u * 0.4 - v * 0.5 + (mv || atk > 0 ? 0 : S(t * 0.7) * 0.25);
  } };
});
D('shade', 0x14121c, 0x6a4a9a, 0xffffff, (X) => {
  const { c, dark, darker, light } = X, vg = X.acc, g = G(), b = pivot(0, 0.95, 0), wisps = [];
  b.add(B(0.34, 0.7, 0.22, c, 0, 0.36, 0), B(0.46, 0.16, 0.26, c, 0, 0.72, 0), B(0.26, 0.3, 0.2, c, 0, -0.1, 0), E(0.03, 0.4, 0.03, vg, -0.175, 0.4, 0.1), E(0.03, 0.4, 0.03, vg, 0.175, 0.4, 0.1));
  const head = pivot(0, 0.8, 0.02, B(0.28, 0.42, 0.28, c, 0, 0.22, 0), B(0.2, 0.1, 0.22, c, 0, 0.46, -0.02), rot(E(0.1, 0.05, 0.03, X.eye, -0.07, 0.26, 0.145), 0, 0, -0.4), rot(E(0.1, 0.05, 0.03, X.eye, 0.07, 0.26, 0.145), 0, 0, 0.4));
  let par = b;
  for (let i = 0; i < 2; i++) { const w = 0.22 - i * 0.08, s = pivot(0, i ? -0.3 : -0.24, 0, B(w, 0.32, w * 0.8, c, 0, -0.15, 0), B(w * 0.5, 0.16, 0.04, c, i ? 0.03 : -0.04, -0.38, 0)); wisps.push(s); par.add(s); par = s; }
  const arm = (s) => pivot(s * 0.26, 0.72, 0, B(0.08, 0.6, 0.08, c, 0, -0.28, 0), B(0.07, 0.56, 0.07, c, 0, -0.84, 0.02), B(0.03, 0.3, 0.03, c, -0.04, -1.24, 0.03), B(0.03, 0.36, 0.03, c, 0, -1.27, 0.05), B(0.03, 0.3, 0.03, c, 0.04, -1.24, 0.03));
  const armL = arm(-1), armR = arm(1);
  const smoke = pivot(0, 0, 0, B(0.1, 0.1, 0.1, c, -0.26, 0.9, -0.1), B(0.08, 0.08, 0.08, c, 0.24, 1.1, -0.06), B(0.07, 0.07, 0.07, c, -0.06, 1.42, -0.1), B(0.08, 0.08, 0.08, c, 0.3, 0.5, -0.12));
  b.add(head, armL, armR, smoke); g.add(b);
  return { g, h: 2.55, r: 0.3, fly: 'float', top: [head, 0.52, 0.24], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    b.position.y = 0.95 + S(t * 1.4) * 0.06; b.rotation.x = (mv ? 0.35 : 0.1) - u * 0.25 + v * 0.45; b.rotation.z = S(t * 0.9) * 0.05;
    for (let i = 0; i < 2; i++) { const s = wisps[i]; s.rotation.x = -(mv ? 0.5 : 0.1) + S(t * 2.2 - i) * 0.15; s.rotation.z = S(t * 1.7 - i * 0.9) * 0.2; }
    armL.rotation.x = (mv ? 0.3 : 0.05) + S(t * 1.2) * 0.06 - u * 2.4 - v * 1.2; armR.rotation.x = (mv ? 0.3 : 0.05) - S(t * 1.2) * 0.06 - u * 2.4 - v * 1.2; armL.rotation.z = -0.1 - u * 0.4; armR.rotation.z = 0.1 + u * 0.4;
    head.rotation.z = S(t * 0.7) * 0.2; head.rotation.x = 0.15 - u * 0.3; const k = (t * 0.5) % 1; smoke.position.y = k * 0.3; smoke.scale.setScalar(1.2 - k * 0.8);
  } };
}, { fly: 'float' });
D('gazer', 0x6a2a5a, 0xd8c8a0, 0x5affa0, (X) => {
  const { c, dark, darker, light, mini } = X, bone = X.acc, g = G(), b = pivot(0, 1.2, 0);
  b.add(B(0.7, 0.7, 0.66, c, 0, 0, 0), B(0.54, 0.84, 0.5, c, 0, 0, 0), B(0.84, 0.54, 0.5, c, 0, 0, 0), B(0.5, 0.5, 0.82, dark, 0, 0, -0.02), B(0.48, 0.48, 0.06, 0xf4f0e8, 0, 0, 0.37), E(0.05, 0.18, 0.03, 0xe04060, -0.18, 0.1, 0.405), E(0.16, 0.04, 0.03, 0xe04060, 0.14, -0.18, 0.405), E(0.04, 0.12, 0.03, 0xe04060, 0.2, 0.14, 0.405),
    B(0.2, 0.12, 0.2, dark, -0.2, 0.42, -0.1), B(0.16, 0.1, 0.16, dark, 0.24, 0.4, 0.1));
  const iris = pivot(0, 0, 0.4, E(0.26, 0.26, 0.04, X.eye, 0, 0, 0.01), B(0.08, 0.22, 0.04, INK, 0, 0, 0.03), E(0.05, 0.05, 0.03, 0xffffff, 0.07, 0.07, 0.04));
  const lid = pivot(0, 0.3, 0.2, B(0.6, 0.14, 0.3, dark, 0, 0.0, 0.1), B(0.5, 0.06, 0.06, darker, 0, -0.08, 0.22));
  const ring = pivot(0, 0, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; ring.add(rot(B(0.42, 0.08, 0.1, bone, S(a) * 0.7, 0, C(a) * 0.7), 0, a, 0)); if (i % 2 === 0) ring.add(rot(B(0.08, mini ? 0.34 : 0.2, 0.08, mini ? 0xff5a7a : bone, S(a) * 0.74, 0.1, C(a) * 0.74, mini ? 0.5 : 0), 0, a, 0)); }
  ring.rotation.z = 0.3;
  const tend = pivot(0, -0.36, 0);
  for (const [x, z, l] of [[-0.18, 0.06, 0.5], [0.16, 0.1, 0.4], [0, -0.16, 0.6], [0.2, -0.1, 0.3]]) tend.add(B(0.08, l, 0.08, dark, x, -l / 2, z), B(0.06, 0.14, 0.06, darker, x + 0.02, -l - 0.05, z));
  let stalks = null, ring2 = null;
  if (mini) { // Oculon, the Dread Gazer: eye-stalks, crossed second ring, fanged under-jaw
    stalks = pivot(0, 0.4, 0);
    for (const [x, z, hh, tz] of [[-0.24, 0.1, 0.4, 0.5], [0.24, 0.1, 0.44, -0.5], [-0.1, -0.2, 0.5, 0.2], [0.12, -0.16, 0.34, -0.25]]) stalks.add(sg(x, 0, z, 0, 0, tz, B(0.07, hh, 0.07, dark, 0, hh / 2, 0), B(0.16, 0.16, 0.16, 0xf4f0e8, 0, hh + 0.06, 0), E(0.08, 0.08, 0.03, X.eye, 0, hh + 0.06, 0.085)));
    ring2 = pivot(0, 0, 0);
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; ring2.add(rot(B(0.5, 0.07, 0.08, 0x8a4cff, S(a) * 0.9, 0, C(a) * 0.9, 0.4), 0, a, 0)); }
    ring2.rotation.z = -0.5;
    b.add(stalks, ring2, B(0.5, 0.12, 0.3, dark, 0, -0.38, 0.22), B(0.06, 0.14, 0.05, BONE, -0.18, -0.28, 0.36), B(0.06, 0.18, 0.05, BONE, -0.06, -0.26, 0.36), B(0.06, 0.18, 0.05, BONE, 0.06, -0.26, 0.36), B(0.06, 0.14, 0.05, BONE, 0.18, -0.28, 0.36));
  }
  b.add(iris, lid, ring, tend); g.add(b);
  return { g, h: mini ? 2.2 : 1.85, r: 0.5, fly: 'float', top: [b, 0.44, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), bl = (t * 0.31) % 1 > 0.94 && atk <= 0 ? 1 : 0;
    b.position.y = 1.2 + S(t * 1.6) * 0.09; b.rotation.x = (mv ? 0.1 : 0) + S(t * 0.9) * 0.04 - u * 0.1 + v * 0.15;
    iris.position.x = atk > 0 ? 0 : S(t * 0.8) * 0.08; iris.position.y = atk > 0 ? 0 : S(t * 1.3) * 0.05; iris.scale.setScalar(1 - u * 0.35 + v * 0.5);
    lid.rotation.x = bl ? 0.9 : -0.25 - u * 0.3; ring.rotation.y = t * (0.9 + u * 4); tend.rotation.x = (mv ? -0.4 : 0) + S(t * 2) * 0.12; tend.rotation.z = S(t * 1.5) * 0.1;
    if (stalks) { stalks.rotation.z = S(t * 1.4) * 0.12; stalks.rotation.x = S(t * 1.1) * 0.1 - u * 0.3; ring2.rotation.y = -t * 0.7; }
  } };
}, { fly: 'float' });
D('voidspawn', 0x241a3a, 0xb44cff, 0xe0b0ff, (X) => {
  const { c, dark, darker, light } = X, vg = X.acc, g = G(), b = pivot(0, 0, 0), tent = [];
  b.add(B(0.8, 0.4, 0.8, c, 0, 0.22, 0), B(0.56, 0.3, 0.6, dark, 0.06, 0.52, -0.06), B(0.36, 0.2, 0.36, c, -0.2, 0.46, 0.2), B(0.3, 0.14, 0.3, light, 0.1, 0.7, -0.1), B(0.3, 0.16, 0.3, dark, 0.44, 0.1, -0.36), B(0.26, 0.14, 0.26, dark, -0.46, 0.08, -0.3), E(0.4, 0.05, 0.03, vg, 0, 0.14, 0.405), B(0.06, 0.08, 0.04, BONE, -0.12, 0.18, 0.41), B(0.06, 0.08, 0.04, BONE, 0.02, 0.18, 0.41), B(0.06, 0.08, 0.04, BONE, 0.14, 0.18, 0.41),
    rot(B(0.1, 0.36, 0.1, darker, -0.16, 0.8, -0.2), -0.4, 0, 0.3), rot(B(0.1, 0.44, 0.1, darker, 0.2, 0.86, -0.22), -0.5, 0, -0.2), rot(B(0.08, 0.3, 0.08, darker, 0.36, 0.6, 0.0), 0, 0, -0.8), rot(B(0.08, 0.26, 0.08, darker, -0.4, 0.5, -0.1), 0, 0, 0.8),
    E(0.16, 0.16, 0.03, X.eye, -0.18, 0.36, 0.405), E(0.1, 0.1, 0.03, X.eye, 0.14, 0.34, 0.405), E(0.07, 0.07, 0.03, X.eye, 0.26, 0.24, 0.405), E(0.1, 0.1, 0.03, X.eye, -0.2, 0.52, 0.385), E(0.07, 0.07, 0.03, X.eye, 0.1, 0.6, 0.245), B(0.07, 0.09, 0.03, INK, -0.18, 0.36, 0.415), B(0.04, 0.06, 0.03, INK, 0.14, 0.34, 0.415));
  for (let i = 0; i < 3; i++) { const a = (i - 1) * 0.9, tl = pivot(S(a) * 0.36, 0.14, C(a) * 0.36, rot(B(0.14, 0.12, 0.34, dark, 0, 0, 0.14), 0, 0, 0), B(0.1, 0.1, 0.2, c, 0, -0.03, 0.38), E(0.06, 0.06, 0.06, vg, 0, -0.03, 0.5)); tl.rotation.y = a; tl.userData.a = a; tent.push(tl); b.add(tl); }
  g.add(b);
  return { g, h: 1.05, r: 0.5, top: [b, 0.76, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), q = S(t * (mv ? 7 : 2.4));
    b.scale.set(1 + q * 0.05 + u * 0.14 - v * 0.1, 1 - q * 0.07 + u * 0.2 * S(t * 30) + u * 0.1 + v * 0.3, 1 + q * 0.05 + u * 0.14 - v * 0.1); b.position.z = v * 0.22; b.rotation.y = mv ? S(t * 3.5) * 0.12 : 0;
    for (let i = 0; i < 3; i++) { const tl = tent[i]; tl.rotation.x = S(t * (mv ? 7 : 2) + i * 2.1) * (mv ? 0.5 : 0.15) - u * 0.6 + v * 0.3; tl.rotation.y = tl.userData.a + S(t * 1.7 + i) * 0.2; }
  } };
});
D('shadowhero', 0x1a1626, 0xe07cff, 0xffffff, (X) => {
  const { c, dark, darker, light } = X, vg = X.acc, g = humanoid({ skin: c, shirt: darker, pants: darker, hair: X.darker, hs: 'spiky', face: false, glove: c, boot: 0x0c0a12 }), p = g.userData.parts, t = p.torso, h = p.head;
  h.add(rot(E(0.12, 0.06, 0.03, X.eye, -0.1, 0.24, 0.255), 0, 0, -0.2), rot(E(0.12, 0.06, 0.03, X.eye, 0.1, 0.24, 0.255), 0, 0, 0.2), E(0.03, 0.2, 0.03, vg, 0.16, 0.14, 0.255), E(0.1, 0.03, 0.03, vg, 0.12, 0.06, 0.255));
  t.add(B(0.26, 0.26, 0.03, INK, 0, 0.4, 0.16), E(0.3, 0.04, 0.035, vg, 0, 0.54, 0.16), E(0.3, 0.04, 0.035, vg, 0, 0.26, 0.16), E(0.04, 0.3, 0.035, vg, -0.14, 0.4, 0.16), E(0.04, 0.3, 0.035, vg, 0.14, 0.4, 0.16), E(0.08, 0.08, 0.03, 0xffffff, 0, 0.4, 0.17), B(0.26, 0.26, 0.03, INK, 0, 0.4, -0.16), E(0.03, 0.3, 0.03, vg, 0.2, 0.2, 0.155), E(0.2, 0.03, 0.03, vg, -0.14, 0.1, 0.155));
  const cape = pivot(0, 0.62, -0.17, B(0.5, 0.6, 0.04, 0x2a1840, 0, -0.3, -0.02), B(0.16, 0.36, 0.04, 0x2a1840, -0.17, -0.74, -0.02), B(0.12, 0.2, 0.04, 0x2a1840, 0.02, -0.68, -0.02), B(0.14, 0.44, 0.04, 0x2a1840, 0.18, -0.78, -0.02)); t.add(cape);
  const sw = pivot(0, -0.66, 0.06, B(0.06, 0.06, 0.2, darker, 0, 0, 0.02), B(0.26, 0.06, 0.06, dark, 0, 0, 0.14), B(0.1, 0.04, 0.8, INK, 0, 0, 0.56), E(0.03, 0.05, 0.76, vg, 0, 0, 0.56), B(0.06, 0.04, 0.12, INK, 0, 0, 1.0)); p.armR.add(sw);
  const bits = pivot(0, 0.9, 0);
  for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2; bits.add(rot(B(0.09, 0.09, 0.09, i % 2 ? c : INK, S(a) * 0.56, (i - 2) * 0.24, C(a) * 0.56), 0.5, a, 0.4)); if (i % 2) bits.add(E(0.04, 0.04, 0.04, vg, S(a) * 0.5, (i - 2) * 0.24 + 0.1, C(a) * 0.5)); }
  p.rig.add(bits);
  return { g, h: 2.0, r: 0.34, top: [h, 0.5, 0.44], anim(tm, mv, atk, st) {
    const a = mv ? S(tm * 10) * 0.75 : 0, u = wind(atk), v = hit(atk), br = S(tm * 2), ch = st.charge ? 1 : 0;
    p.legL.rotation.x = a; p.legR.rotation.x = -a; p.armL.rotation.x = -a * 0.7 - (st.cast > 0 ? 1.5 : 0); p.armR.rotation.x = ch ? -1.4 : a * 0.7 - 0.25 - 2.3 * u - 0.6 * v;
    t.rotation.x = (mv ? 0.1 : 0) + ch * 0.25 - u * 0.15 + v * 0.35; t.rotation.y = -u * 0.6 + v * 0.8; h.rotation.y = u * 0.4 - v * 0.5; h.rotation.z = mv || atk > 0 ? 0 : S(tm * 0.6) * 0.12 + 0.1;
    p.rig.position.y = mv ? Math.abs(a) * 0.05 : br * 0.008; cape.rotation.x = 0.08 + (mv || ch ? 0.45 : br * 0.04); bits.rotation.y = tm * 0.8; bits.position.y = 0.9 + br * 0.05;
  } };
}, { s: 1.7, mini: 1 });
D('voidking', 0x1c1428, 0xb44cff, 0xff5ad0, (X) => {
  const { c, dark, darker, light, phase } = X, vg = X.acc, core = X.elem ? X.eye : vg, cl = shade(vg, 0.4), P = bipC(X, { lh: 0.66, lw: 0.24, tw: 0.64, th: 0.7, td: 0.36, aw: 0.2, al: 0.74, hw: 0.42, hh: 0.42, hd: 0.42, lx: 0.17, leg: c, foot: INK });
  const big = phase >= 2 ? 1.5 : 1;
  P.t.add(B(0.4, 0.44, 0.04, cl, 0, 0.36, 0.185), E(0.2 * big, 0.2 * big, 0.04, core, 0, 0.42, 0.21), E(0.08, 0.08, 0.03, 0xffffff, 0, 0.42, 0.235), B(0.68, 0.12, 0.4, darker, 0, 0.03, 0), B(0.12, 0.12, 0.03, GOLD, 0, 0.03, 0.205), B(0.26, 0.3, 0.05, cl, 0, -0.16, 0.17), B(0.9, 0.16, 0.46, cl, 0, 0.68, -0.01), B(0.92, 0.05, 0.48, GOLD, 0, 0.6, -0.01),
    B(0.7, 0.44, 0.06, cl, 0, 0.94, -0.2), B(0.06, 0.4, 0.2, cl, -0.33, 0.92, -0.1), B(0.06, 0.4, 0.2, cl, 0.33, 0.92, -0.1), E(0.72, 0.04, 0.07, vg, 0, 1.17, -0.2), B(0.1, 0.1, 0.07, dark, 0, 0.22, -0.19), B(0.1, 0.1, 0.07, dark, 0, 0.44, -0.19));
  P.head.add(B(0.48, 0.09, 0.12, dark, 0, 0.33, 0.17), B(0.36, 0.13, 0.12, dark, 0, 0.05, 0.18), B(0.05, 0.09, 0.03, BONE, -0.11, 0.13, 0.245), B(0.05, 0.09, 0.03, BONE, 0.11, 0.13, 0.245),
    B(0.5, 0.1, 0.5, GOLD, 0, 0.44, 0), E(0.1, 0.12, 0.04, vg, 0, 0.46, 0.255), ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => B(0.09, 0.2, 0.09, GOLD, sx * 0.2, 0.58, sz * 0.2)), B(0.1, 0.34, 0.09, GOLD, 0, 0.64, 0.2), B(0.09, 0.26, 0.09, GOLD, 0, 0.6, -0.2), B(0.09, 0.26, 0.09, GOLD, -0.2, 0.6, 0), B(0.09, 0.26, 0.09, GOLD, 0.2, 0.6, 0), E(0.07, 0.07, 0.07, core, 0, 0.84, 0.2),
    rot(B(0.1, 0.3 * big, 0.1, vg, -0.27, 0.34 + 0.1 * big, -0.06, 0.3), 0, 0, 0.5), rot(B(0.1, 0.3 * big, 0.1, vg, 0.27, 0.34 + 0.1 * big, -0.06, 0.3), 0, 0, -0.5));
  eyes(P.head, 0.1, 0.24, 0.215, 0.1, 0.07, core);
  for (const [ar, s] of [[P.armL, -1], [P.armR, 1]]) ar.add(B(0.3, 0.2, 0.34, dark, s * 0.03, 0.06, 0), rot(B(0.1, 0.34 * big, 0.1, vg, s * 0.12, 0.3, 0, 0.3), 0, 0, -s * 0.5), B(0.25, 0.28, 0.27, dark, 0, -0.44, 0), E(0.26, 0.05, 0.28, vg, 0, -0.32, 0), B(0.05, 0.12, 0.05, BONE, -0.06, -0.7, 0.07), B(0.05, 0.12, 0.05, BONE, 0.06, -0.7, 0.07));
  for (const l of [P.legL, P.legR]) l.add(B(0.28, 0.14, 0.06, darker, 0, -0.3, 0.13), E(0.26, 0.04, 0.3, vg, 0, -0.5, 0.02));
  let cloak = null, wl = null, wr = null, orb = null, gl = null, gr = null;
  if (phase < 1) { // phase 0: regal - closed cloak and an orb sceptre
    cloak = pivot(0, 0.64, -0.19, B(0.86, 1.2, 0.05, cl, 0, -0.58, -0.03), B(0.86, 0.06, 0.055, GOLD, 0, -1.16, -0.03), B(0.12, 1.0, 0.3, cl, -0.42, -0.5, 0.12), B(0.12, 1.0, 0.3, cl, 0.42, -0.5, 0.12)); P.t.add(cloak);
    P.armR.add(B(0.06, 1.5, 0.06, GOLD, 0, -0.3, 0.12), E(0.2, 0.2, 0.2, core, 0, 0.56, 0.12), B(0.26, 0.05, 0.26, GOLD, 0, 0.42, 0.12), glow(0.34, 0.34, 0.34, core, 0, 0.56, 0.12, 0.22));
  } else { // phase 1+: the cloak tears into wings, the sceptre becomes a blade
    const wing = (s) => { const w = pivot(s * 0.24, 0.62, -0.2); for (let i = 0; i < 4; i++) { const a = 0.5 - i * 0.42, l = 1.1 - i * 0.12; w.add(rot(B(l, 0.16, 0.04, i % 2 ? cl : dark, s * C(a) * l * 0.5, S(a) * l * 0.5, -i * 0.02), 0, 0, s * a), rot(E(0.16, 0.06, 0.045, vg, s * C(a) * l, S(a) * l, -i * 0.02), 0, 0, s * a)); } return w; };
    wl = wing(-1); wr = wing(1); P.t.add(wl, wr);
    P.armR.add(B(0.07, 0.07, 0.3, GOLD, 0, -0.66, 0.1), B(0.36, 0.08, 0.08, GOLD, 0, -0.66, 0.28), B(0.14, 0.05, 1.2, INK, 0, -0.66, 0.9), E(0.04, 0.06, 1.16, core, 0, -0.66, 0.9), B(0.08, 0.05, 0.2, INK, 0, -0.66, 1.58));
    for (let i = 0; i < 5; i++) P.head.add(rot(E(0.07, 0.24, 0.07, i % 2 ? 0xffffff : core, (i - 2) * 0.1, 0.92 + (i % 2) * 0.06, 0), 0, 0, -(i - 2) * 0.2));
  }
  if (phase >= 2) { // phase 2: unbound - orbiting rift shards and a pair of spectral arms
    orb = pivot(0, 0.5, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; orb.add(rot(E(0.1, 0.34, 0.1, HARMONY[i % 4], S(a) * 0.95, (i % 2 ? 0.2 : -0.2), C(a) * 0.95), 0.4, a, 0.3)); }
    const ga = (s) => { const p = pivot(s * 0.36, 0.5, -0.1, gel(0.5, B(0.16, 0.6, 0.16, core, s * 0.16, 0.2, 0, 0.6), B(0.14, 0.5, 0.14, core, s * 0.4, 0.5, 0.1, 0.6), B(0.2, 0.2, 0.2, 0xffffff, s * 0.48, 0.8, 0.14, 0.6), B(0.05, 0.2, 0.05, 0xffffff, s * 0.42, 0.98, 0.14, 0.6), B(0.05, 0.2, 0.05, 0xffffff, s * 0.54, 0.98, 0.14, 0.6))); return p; };
    gl = ga(-1); gr = ga(1); P.t.add(orb, gl, gr);
  }
  return { g: P.g, h: X.phase > 1 ? 2.8 : X.phase > 0 ? 2.5 : 2.3, r: 0.5, top: [P.head, 0.84, 0.44], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), q = bipMove(P, t, mv && phase < 2, u, v, 6, 0.5, 1), br = S(t * 1.5), k = Math.max(u, v);
    P.t.rotation.x = 0.06 - u * 0.2 + v * 0.4 + (st.charge ? 0.2 : 0); P.t.rotation.y = -u * 0.5 + v * 0.7; P.head.rotation.y = mv || atk > 0 ? 0 : S(t * 0.7) * 0.25; P.head.rotation.x = -0.05 + u * 0.15;
    P.armL.rotation.x = -0.2 - (st.cast > 0 || atk > 0 ? k * 1.6 : 0) + br * 0.04; P.armL.rotation.z = -0.15 - k * 0.4; P.armR.rotation.z = 0.12;
    if (phase < 1 && atk <= 0) P.armR.rotation.x = -0.35;
    if (cloak) cloak.rotation.x = 0.06 + (mv ? 0.3 + q * 0.05 : br * 0.03);
    if (wl) { const f = S(t * 2.2) * 0.14 + k * 0.4; wl.rotation.y = 0.5 + f + (mv ? 0.2 : 0); wr.rotation.y = -wl.rotation.y; wl.rotation.z = -f * 0.5; wr.rotation.z = f * 0.5; }
    if (orb) { const lift = 0.3 + S(t * 1.8) * 0.06; P.t.position.y = P.lh + lift; P.legL.position.y = P.legR.position.y = P.lh + lift; P.legL.rotation.x = 0.2 + br * 0.05; P.legR.rotation.x = 0.05 - br * 0.05;
      orb.rotation.y = t * (1.2 + k * 4); gl.rotation.z = -0.2 + S(t * 1.3) * 0.15 - k * 0.5; gr.rotation.z = 0.2 - S(t * 1.3 + 1) * 0.15 + k * 0.5; gl.rotation.x = gr.rotation.x = -k * 0.8; }
  } };
}, { s: 2.6, boss: 1 });

// ---- ritual objects and the Storm Rift boss -------------------------------------------
D('totem', 0x5a4226, 0xb44cff, 0xb44cff, (X, def) => {
  const v = def.variant || 'root', g = G(), b = pivot(0, 0, 0), fx = pivot(0, 0, 0);
  let anim;
  if (v === 'iceseal') {
    const ice = def.color ?? 0x9fd8ff, lt = 0xe8f8ff, rune = def.accent ?? 0x3c8cff;
    b.add(B(0.8, 1.5, 0.4, ice, 0, 0.95, 0, 0.15), B(0.6, 0.4, 0.34, lt, 0, 1.86, 0, 0.15), rot(B(0.3, 0.4, 0.3, lt, 0, 2.06, 0, 0.15), 0, PI / 4, 0), B(1.0, 0.26, 0.6, ice, 0, 0.13, 0), rot(B(0.3, 0.6, 0.3, lt, -0.5, 0.36, 0.1, 0.15), 0, 0.4, 0.4), rot(B(0.26, 0.5, 0.26, ice, 0.5, 0.3, -0.06, 0.15), 0, 0.3, -0.5), rot(B(0.2, 0.4, 0.2, lt, 0.2, 0.26, 0.3, 0.15), 0.4, 0.2, -0.2),
      rot(B(0.03, 0.6, 0.02, 0xffffff, -0.2, 0.7, 0.205), 0, 0, 0.5), rot(B(0.03, 0.4, 0.02, 0xffffff, -0.06, 0.52, 0.205), 0, 0, -0.6), rot(B(0.03, 0.5, 0.02, 0xffffff, 0.22, 1.5, 0.205), 0, 0, 0.3), B(0.4, 0.06, 0.1, 0x6a727e, 0, 0.5, 0.2), B(0.4, 0.06, 0.1, 0x6a727e, 0, 1.6, 0.2));
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; fx.add(rot(E(0.16, 0.06, 0.03, rune, S(a) * 0.26, C(a) * 0.26, 0), 0, 0, -a)); }
    fx.add(E(0.06, 0.3, 0.03, rune, 0, 0, 0), E(0.3, 0.06, 0.03, rune, 0, 0, 0), E(0.1, 0.1, 0.04, 0xffffff, 0, 0, 0)); fx.position.set(0, 1.08, 0.215);
    anim = (t, mv, atk) => { fx.rotation.z = t * 0.6; fx.scale.setScalar(1 + S(t * 3) * 0.06 + atk * 0.3); b.rotation.z = atk > 0 ? S(t * 40) * 0.02 : 0; };
  } else if (v === 'anchor') {
    const iron = def.color ?? 0x2a2438, lt = 0x4a4260, vg = def.accent ?? 0xb44cff;
    b.add(B(0.2, 1.5, 0.2, iron, 0, 1.25, 0), B(0.9, 0.16, 0.2, lt, 0, 1.8, 0), B(0.14, 0.14, 0.24, lt, -0.45, 1.8, 0), B(0.14, 0.14, 0.24, lt, 0.45, 1.8, 0), B(0.4, 0.08, 0.1, iron, 0, 2.2, 0), B(0.08, 0.3, 0.1, iron, -0.16, 2.08, 0), B(0.08, 0.3, 0.1, iron, 0.16, 2.08, 0),
      rot(B(0.2, 0.7, 0.2, iron, -0.3, 0.62, 0), 0, 0, -0.9), rot(B(0.2, 0.7, 0.2, iron, 0.3, 0.62, 0), 0, 0, 0.9), rot(B(0.26, 0.3, 0.22, lt, -0.62, 0.92, 0), 0, 0, -0.3), rot(B(0.26, 0.3, 0.22, lt, 0.62, 0.92, 0), 0, 0, 0.3), B(0.3, 0.3, 0.26, lt, 0, 0.46, 0),
      E(0.14, 0.4, 0.03, vg, 0, 1.3, 0.105), E(0.14, 0.4, 0.03, vg, 0, 1.3, -0.105), E(0.12, 0.12, 0.28, vg, 0, 0.46, 0), E(0.03, 0.5, 0.03, vg, 0, 0.9, 0.105));
    g.add(B(0.5, 0.14, 0.5, 0x3a3448, 0, 0.07, 0), B(0.3, 0.1, 0.3, 0x2a2438, 0.3, 0.05, 0.3), B(0.26, 0.1, 0.26, 0x2a2438, -0.34, 0.05, -0.2));
    for (let i = 0; i < 4; i++) fx.add(rot(B(0.1, 0.16, 0.05, 0x6a6480, (i % 2 ? 0.03 : -0.03), 0.16 + i * 0.07, 0), 0, i % 2 ? PI / 2 : 0, 0));
    for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; fx.add(E(0.08, 0.08, 0.08, vg, S(a) * 0.7, 1.2 + i * 0.3, C(a) * 0.7)); }
    anim = (t, mv, atk) => { b.position.y = 0.12 + S(t * 1.5) * 0.06; b.rotation.y = S(t * 0.6) * 0.3; b.rotation.z = atk > 0 ? S(t * 40) * 0.03 : S(t * 1.1) * 0.03; fx.rotation.y = t * 0.9; };
  } else {
    const bark = def.color ?? 0x4a3626, dk = shade(bark, 0.7), vg = def.accent ?? 0xb44cff;
    b.add(rot(B(0.6, 0.6, 0.56, bark, 0, 0.3, 0), 0, 0.2, 0.06), rot(B(0.5, 0.6, 0.46, dk, 0.06, 0.84, 0.02), 0, 0.6, -0.1), rot(B(0.42, 0.56, 0.4, bark, -0.04, 1.36, 0), 0, 1.0, 0.12), rot(B(0.3, 0.44, 0.3, dk, 0.04, 1.8, 0.02), 0, 1.4, -0.14), rot(B(0.16, 0.3, 0.16, bark, 0.0, 2.1, 0), 0, 0.3, 0.2),
      rot(B(0.16, 0.6, 0.16, dk, -0.5, 0.2, 0.2), 0, 0, 1.0), rot(B(0.16, 0.7, 0.16, dk, 0.5, 0.22, -0.2), 0, 0, -0.9), rot(B(0.14, 0.5, 0.14, bark, 0.1, 0.16, 0.5), -1.0, 0, 0), rot(B(0.14, 0.5, 0.14, bark, -0.1, 0.16, -0.5), 1.0, 0, 0),
      rot(B(0.08, 0.3, 0.08, 0x2a1c14, -0.32, 1.1, 0.1), 0, 0, 1.0), rot(B(0.08, 0.3, 0.08, 0x2a1c14, 0.3, 1.5, -0.06), 0, 0, -1.0), rot(B(0.08, 0.26, 0.08, 0x2a1c14, 0.06, 0.8, 0.3), -1.0, 0, 0), rot(B(0.1, 0.4, 0.1, dk, -0.26, 1.9, 0), 0, 0, 0.7), rot(B(0.1, 0.34, 0.1, dk, 0.24, 2.0, 0.06), 0, 0, -0.8),
      E(0.05, 0.5, 0.03, vg, 0.1, 0.4, 0.29), E(0.05, 0.4, 0.03, vg, -0.1, 0.96, 0.25), E(0.04, 0.3, 0.03, vg, 0.04, 1.4, 0.22));
    fx.add(E(0.2, 0.2, 0.2, vg, 0.24, 0.6, 0.22), E(0.16, 0.16, 0.16, vg, -0.24, 1.2, 0.14), E(0.14, 0.14, 0.14, vg, 0.16, 1.66, 0.12), E(0.16, 0.16, 0.16, vg, -0.1, 0.5, -0.3), E(0.12, 0.12, 0.12, 0xffffff, 0.0, 2.3, 0), glow(0.3, 0.3, 0.3, vg, 0.24, 0.6, 0.22, 0.25), glow(0.24, 0.24, 0.24, vg, -0.24, 1.2, 0.14, 0.25));
    anim = (t, mv, atk) => { const p = 1 + S(t * 2.6) * 0.05 + atk * 0.15; fx.scale.set(p, 1, p); b.rotation.z = S(t * 0.8) * 0.02 + (atk > 0 ? S(t * 40) * 0.02 : 0); b.rotation.x = C(t * 0.6) * 0.02; };
  }
  b.add(fx); g.add(b);
  return { g, h: 2.3, r: 0.5, top: [b, 2.3, 0.2], anim };
});
D('rifthorror', 0x1a1030, 0x7ae0ff, 0xfff6a0, (X) => {
  const { c, dark, darker, light } = X, edge = X.acc, vio = 0xb48cff, g = G(), b = pivot(0, 1.5, 0), arms = [];
  for (const [x, y, w, hh] of [[0.04, 0.96, 0.14, 0.3], [-0.06, 0.7, 0.3, 0.3], [0.05, 0.42, 0.46, 0.3], [-0.02, 0.12, 0.6, 0.34], [0.04, -0.2, 0.52, 0.34], [-0.06, -0.5, 0.36, 0.3], [0.05, -0.78, 0.22, 0.3], [-0.02, -1.04, 0.1, 0.26]])
    b.add(B(w, hh, 0.1, INK, x, y, 0), E(0.06, hh + 0.02, 0.12, edge, x - w / 2 - 0.03, y, 0), E(0.06, hh + 0.02, 0.12, vio, x + w / 2 + 0.03, y, 0));
  b.add(rot(E(0.05, 0.3, 0.05, edge, -0.36, 0.76, 0), 0, 0, 0.8), rot(E(0.05, 0.36, 0.05, vio, 0.4, -0.5, 0), 0, 0, 0.9), rot(E(0.05, 0.3, 0.05, edge, 0.34, 0.9, 0), 0, 0, -0.7), rot(E(0.05, 0.24, 0.05, vio, -0.4, -0.7, 0), 0, 0, -0.8), glow(1.0, 2.5, 0.3, edge, 0, 0, 0, 0.1));
  const eye = pivot(0, 0.1, 0.08, E(0.4, 0.26, 0.04, X.eye, 0, 0, 0), E(0.3, 0.36, 0.04, X.eye, 0, 0, 0), B(0.08, 0.3, 0.04, INK, 0, 0, 0.02), E(0.05, 0.05, 0.03, 0xffffff, 0.08, 0.08, 0.03));
  const arm = (s, y, k) => { const fore = pivot(s * 0.5 * k, 0, 0.1 * k, B(0.5 * k, 0.14 * k, 0.14 * k, dark, s * 0.24 * k, 0, 0.06), B(0.2 * k, 0.2 * k, 0.2 * k, c, s * 0.5 * k, 0, 0.1));
    for (let i = 0; i < 3; i++) fore.add(rot(B(0.3 * k, 0.05 * k, 0.05 * k, BONE, s * 0.7 * k, (i - 1) * 0.1 * k, 0.16 + Math.abs(i - 1) * -0.04), 0, -s * 0.5, s * (i - 1) * 0.35));
    const up = pivot(s * 0.16, y, 0.04, B(0.5 * k, 0.16 * k, 0.16 * k, c, s * 0.26 * k, 0, 0.04), E(0.3 * k, 0.03, 0.03, edge, s * 0.26 * k, 0.09 * k, 0.04), fore); up.userData.s = s; up.userData.f = fore; up.userData.y = y; arms.push(up); b.add(up); return up; };
  arm(-1, 0.5, 1.1); arm(1, 0.36, 1.1); arm(-1, -0.4, 0.75); arm(1, -0.56, 0.75);
  const deb = pivot(0, 0, 0);
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; deb.add(rot(B(0.12, 0.12, 0.12, i % 2 ? 0x5a5a6a : 0x3a3a48, S(a) * 0.9, (i - 2.5) * 0.4, C(a) * 0.9), 0.5, a, 0.3)); if (i % 2) deb.add(E(0.05, 0.2, 0.05, 0xffffff, S(a + 0.5) * 0.8, (i - 2.5) * 0.4, C(a + 0.5) * 0.8)); }
  b.add(eye, deb); g.add(b);
  return { g, h: 2.75, r: 0.6, fly: 'float', top: [b, 1.1, 0.1], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    b.position.y = 1.5 + S(t * 1.3) * 0.06; b.scale.x = 1 + S(t * 3.1) * 0.05 + S(t * 7.3) * 0.03 + u * 0.3; b.rotation.y = S(t * 0.7) * 0.12;
    eye.position.x = atk > 0 ? 0 : S(t * 0.9) * 0.08; eye.scale.setScalar(1 + u * 0.4 - v * 0.2 + S(t * 4) * 0.04);
    for (let i = 0; i < 4; i++) { const a = arms[i], s = a.userData.s; a.rotation.y = s * (-0.9 + S(t * 1.6 + i * 1.7) * 0.2 + u * 0.6 - v * 0.5); a.rotation.z = s * (S(t * 1.2 + i) * 0.2 + (i < 2 ? 0.2 : -0.3)); a.userData.f.rotation.y = s * (-0.7 + S(t * 2 + i) * 0.25 + u * 0.5 - v * 0.9); a.position.y = a.userData.y + S(t * 1.9 + i * 2) * 0.05; }
    deb.rotation.y = t * 0.8; deb.rotation.z = S(t * 0.5) * 0.2;
  } };
}, { s: 2.0, boss: 1, fly: 'float' });

// ---- potion areas: Sunken Abyss (swimmers), Sky Isles (fliers), Magma Heart ---------------
// Swimmers face +Z with the body level and centred near y = h / 2: userData.swim, and userData.pitch when the
// root may be tilted toward the swim direction.  Fins drawn as (back, up) profiles stand in the YZ plane via finP.
const finP = (pts, th, c, x, y, z, em = 0) => rot(poly(pts, th, c, x, y, z, em), 0, PI / 2, 0);
const finH = (pts, th, c, x, y, z, em = 0) => rot(poly(pts, th, c, x, y, z, em), PI / 2, 0, 0); // (side, -back) profile laid flat
const hang = (w, h, d, c, x, y, z) => rot(rb(w, h, d, c, x, y, z, 0, 0.2, 0.3), 0, 0, PI); // downward fang / drip
D('anglerfish', 0x2a3550, 0x9ff0ff, 0x9ff0ff, (X) => {
  const { c, dark, darker } = X, lure = X.acc ?? 0x9ff0ff, belly = shade(c, 1.35), gum = 0x3a0c18, g = G(), b = pivot(0, 0.62, 0);
  b.add(rr(0.94, 0.84, 0.92, c, 0, 0.02, -0.06, 0.3), rr(0.76, 0.32, 0.72, belly, 0, -0.27, 0.02, 0.13), rr(0.58, 0.2, 0.62, dark, 0, 0.38, -0.12, 0.08),
    B(0.76, 0.18, 0.06, gum, 0, -0.1, 0.4), rb(0.84, 0.1, 0.14, darker, 0, -0.02, 0.4, 0.03),
    finP([[0, 0], [0.12, 0.3], [0.48, 0.18], [0.52, 0]], 0.04, dark, 0, 0.38, 0.04), finP([[0, 0], [0.3, -0.2], [0.4, 0]], 0.04, dark, 0, -0.4, -0.12));
  for (let i = 0; i < 6; i++) b.add(hang(0.07, 0.15, 0.05, BONE, -0.3 + i * 0.12, -0.12, 0.45));
  for (const s of [-1, 1]) b.add(rr(0.1, 0.22, 0.22, 0xe8f4ff, s * 0.43, 0.18, 0.2, 0.05), E(0.04, 0.12, 0.12, X.eye, s * 0.48, 0.18, 0.22), B(0.16, 0.05, 0.18, darker, s * 0.38, 0.31, 0.2),
    E(0.04, 0.06, 0.06, lure, s * 0.47, -0.06, -0.12), E(0.04, 0.05, 0.05, lure, s * 0.46, -0.16, -0.3), E(0.04, 0.05, 0.05, lure, s * 0.45, 0.02, -0.34));
  const jaw = pivot(0, -0.2, 0.14, rb(0.9, 0.2, 0.5, c, 0, -0.06, 0.2, 0.05), rb(0.74, 0.05, 0.42, gum, 0, 0.05, 0.18, 0), rb(0.7, 0.08, 0.4, belly, 0, -0.16, 0.2, 0.03));
  for (let i = 0; i < 6; i++) jaw.add(rb(0.07, 0.18, 0.05, BONE, -0.3 + i * 0.12, 0.12, 0.42, 0, 0.2, 0.3));
  for (const s of [-1, 1]) jaw.add(rb(0.05, 0.14, 0.05, BONE, s * 0.4, 0.1, 0.26, 0, 0.2, 0.3), rb(0.05, 0.12, 0.05, BONE, s * 0.4, 0.09, 0.1, 0, 0.2, 0.3));
  const bulb = pivot(0, 0.38, 0, E(0.16, 0.16, 0.16, lure, 0, 0, 0), E(0.08, 0.08, 0.18, 0xffffff, 0, 0, 0), glow(0.26, 0.26, 0.26, lure, 0, 0, 0, 0.3));
  const s2 = pivot(0, 0.38, 0, rb(0.05, 0.38, 0.05, dark, 0, 0.19, 0, 0), bulb), s1 = pivot(0, 0.38, 0.14, rb(0.07, 0.4, 0.07, dark, 0, 0.2, 0, 0), s2);
  const pec = (s) => pivot(s * 0.46, -0.12, 0.0, finH([[0, 0.08], [s * 0.32, 0.02], [s * 0.3, -0.16], [0, -0.14]], 0.03, dark, 0, 0, 0));
  const pL = pec(-1), pR = pec(1);
  const tail = pivot(0, 0.02, -0.5, rb(0.36, 0.42, 0.3, c, 0, 0, -0.1, 0.06, 0.6, 1), finP([[0, 0.06], [0.5, 0.44], [0.4, 0.02]], 0.05, dark, 0, 0, -0.2), finP([[0, -0.06], [0.4, -0.02], [0.5, -0.44]], 0.05, dark, 0, 0, -0.2),
    E(0.04, 0.06, 0.06, lure, 0, 0.36, -0.62), E(0.04, 0.06, 0.06, lure, 0, -0.36, -0.62));
  b.add(jaw, s1, pL, pR, tail); g.add(b);
  return { g, h: 1.45, r: 0.55, swim: true, pitch: true, top: [b, 0.44, 0.5], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), sp = mv ? 8 : 3, w = S(t * sp);
    b.position.y = 0.62 + S(t * 1.6) * 0.05; b.position.z = v * 0.35 - u * 0.12; b.rotation.y = -w * 0.06; b.rotation.x = S(t * 1.6 + 1) * 0.04 - u * 0.2 + v * 0.2;
    tail.rotation.y = w * (mv ? 0.55 : 0.3); pL.rotation.z = 0.2 + S(t * 5) * 0.3; pR.rotation.z = -pL.rotation.z; pL.rotation.y = -0.3; pR.rotation.y = 0.3;
    jaw.rotation.x = 0.14 + S(t * 1.3) * 0.05 + u * 0.75;
    s1.rotation.x = 0.4 + S(t * 2.2) * 0.1 - u * 0.25; s2.rotation.x = 1.3 + S(t * 2.2 - 0.8) * 0.15 - u * 0.4;     bulb.scale.setScalar(1 + S(t * 4) * 0.08 + u * 0.5);
  } };
}, { swim: true, pitch: true });
D('volteel', 0x2e5f7a, 0xfff26a, 0xfff26a, (X) => {
  const { c, dark, darker } = X, zap = X.acc ?? 0xfff26a, belly = shade(c, 1.45), g = G(), N = 7, L = 0.36, segs = [], shells = [], b = pivot(0, 0.4, 0.9);
  const jaw = pivot(0, -0.06, 0.12, rb(0.22, 0.07, 0.36, dark, 0, -0.02, 0.18, 0.02, 0.8, 1), B(0.03, 0.06, 0.03, BONE, -0.07, 0.03, 0.32), B(0.03, 0.06, 0.03, BONE, 0.07, 0.03, 0.32));
  const spk = pivot(0, 0.06, 0.05, rot(E(0.04, 0.22, 0.04, 0xffffff, -0.24, 0.06, 0), 0, 0, 0.7), rot(E(0.04, 0.18, 0.04, zap, -0.32, 0.2, -0.06), 0, 0, -0.5), rot(E(0.04, 0.22, 0.04, zap, 0.25, 0.04, 0.08), 0, 0, -0.7),
    rot(E(0.04, 0.16, 0.04, 0xffffff, 0.32, 0.18, 0.02), 0, 0, 0.5), rot(E(0.04, 0.2, 0.04, zap, 0.04, 0.32, -0.04), 0.6, 0, 0.3));
  b.add(rr(0.32, 0.3, 0.42, c, 0, 0.02, 0.02, 0.1), rb(0.26, 0.16, 0.3, c, 0, 0.04, 0.3, 0.04, 0.85, 0.9), B(0.22, 0.05, 0.36, belly, 0, -0.12, 0.14), B(0.3, 0.06, 0.18, darker, 0, 0.17, 0.08),
    E(0.04, 0.08, 0.1, X.eye, -0.16, 0.07, 0.14), E(0.04, 0.08, 0.1, X.eye, 0.16, 0.07, 0.14), E(0.07, 0.05, 0.03, X.eye, -0.1, 0.08, 0.235), E(0.07, 0.05, 0.03, X.eye, 0.1, 0.08, 0.235),
    E(0.06, 0.04, 0.3, zap, 0, 0.205, 0.02), rot(E(0.05, 0.2, 0.05, zap, -0.08, 0.24, -0.08), -0.6, 0, 0.35), rot(E(0.05, 0.2, 0.05, zap, 0.08, 0.24, -0.08), -0.6, 0, -0.35),
    finH([[0, 0.04], [-0.2, -0.04], [-0.16, -0.16], [0, -0.1]], 0.03, dark, -0.15, -0.04, -0.06), finH([[0, 0.04], [0.2, -0.04], [0.16, -0.16], [0, -0.1]], 0.03, dark, 0.15, -0.04, -0.06), jaw, spk);
  let par = b;
  for (let i = 0; i < N; i++) {
    const w = 0.28 - i * 0.024, hh = 0.3 - i * 0.026, s = pivot(0, 0, i ? -L : -0.18, rb(w, hh, L + 0.05, i % 2 ? c : shade(c, 0.88), 0, 0, -L / 2, 0.05), B(w * 0.7, 0.05, L, belly, 0, -hh / 2, -L / 2),
      B(0.04, 0.08, L, darker, 0, hh / 2 + 0.03, -L / 2), E(w + 0.02, hh * 0.5, 0.06, zap, 0, 0.04, -L * 0.55), E(0.03, 0.04, L * 0.3, zap, -w / 2, -0.03, -L * 0.2), E(0.03, 0.04, L * 0.3, zap, w / 2, -0.03, -L * 0.2));
    if (i === N - 1) s.add(finP([[0, 0.16], [0.42, 0.04], [0.42, -0.04], [0, -0.16]], 0.03, dark, 0, 0, -L + 0.04), E(0.04, 0.05, 0.05, zap, 0, 0, -L - 0.3));
    const sh = glow(w + 0.2, hh + 0.2, L + 0.12, zap, 0, 0, -L / 2, 0.3); sh.visible = false; s.add(sh); shells.push(sh);
    segs.push(s); par.add(s); par = s;
  }
  g.add(b);
  return { g, h: 0.8, r: 0.45, swim: true, pitch: true, top: [b, 0.26, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), sp = mv ? 8 : 3.4, a = (mv ? 0.32 : 0.17) * (1 - u * 0.5), on = atk > 0;
    b.position.y = 0.4 + S(t * 1.5) * 0.04; b.position.z = 0.9 + v * 0.45 - u * 0.15; b.rotation.y = S(t * sp + 0.85) * a * 0.5; b.rotation.x = -u * 0.2 + v * 0.15;
    for (let i = 0; i < N; i++) { segs[i].rotation.y = S(t * sp - i * 0.85) * a + (on ? S(t * 40 + i * 2) * 0.04 : 0); segs[i].rotation.x = S(t * 1.5 - i * 0.5) * 0.03; const sh = shells[i]; sh.visible = on && S(t * 37 + i * 1.7) > -0.6; sh.scale.setScalar(1 + u * 0.2 + S(t * 29 + i) * 0.1); }
    jaw.rotation.x = 0.05 + u * 0.6; spk.visible = on && S(t * 53) > -0.5; spk.rotation.z = Math.floor(t * 14) * 1.3; spk.scale.setScalar(0.8 + u * 0.6 + v * 0.4);
  } };
}, { swim: true, pitch: true });
D('leviathan', 0x1d3b5c, 0x6ff7ff, 0x6ff7ff, (X) => {
  const { c, dark, darker } = X, bio = X.acc ?? 0x6ff7ff, belly = shade(c, 1.55), plate = shade(c, 0.58), memb = shade(bio, 0.5), gum = 0x3a0c1c, g = G(), N = 7, L = 0.52, segs = [], b = pivot(0, 0.86, 0.9);
  const jaw = pivot(0, -0.22, 0.2, rb(0.72, 0.22, 0.98, dark, 0, -0.08, 0.44, 0.05, 0.9, 1), rb(0.58, 0.05, 0.84, gum, 0, 0.04, 0.42, 0), rb(0.52, 0.08, 0.78, belly, 0, -0.2, 0.4, 0.03),
    rot(rb(0.05, 0.36, 0.05, dark, -0.22, -0.3, 0.76, 0, 0.4, 0.4), 0.5, 0, 0.2), rot(rb(0.05, 0.36, 0.05, dark, 0.22, -0.3, 0.76, 0, 0.4, 0.4), 0.5, 0, -0.2), E(0.06, 0.06, 0.06, bio, -0.27, -0.46, 0.68), E(0.06, 0.06, 0.06, bio, 0.27, -0.46, 0.68));
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) jaw.add(rb(0.07, 0.16, 0.07, BONE, s * (0.29 - i * 0.012), 0.12, 0.86 - i * 0.15, 0, 0.2, 0.2));
  jaw.add(rb(0.09, 0.24, 0.08, BONE, -0.13, 0.14, 0.88, 0, 0.15, 0.3), rb(0.09, 0.24, 0.08, BONE, 0.13, 0.14, 0.88, 0, 0.15, 0.3));
  const eg = pivot(0, 0.16, 0.26, glow(0.14, 0.34, 0.36, X.eye, -0.5, 0, 0, 0.3), glow(0.14, 0.34, 0.36, X.eye, 0.5, 0, 0, 0.3));
  const head = pivot(0, 0, 0, rr(0.98, 0.68, 0.86, c, 0, 0.08, 0.04, 0.22), rb(0.8, 0.38, 0.74, c, 0, 0.08, 0.66, 0.06, 0.9, 0.9), rb(1.06, 0.16, 0.66, plate, 0, 0.44, 0.06, 0.05, 0.8, 1), rb(0.72, 0.12, 0.6, plate, 0, 0.29, 0.66, 0.04, 0.8, 1),
    rb(0.7, 0.1, 0.5, plate, 0, 0.1, -0.36, 0.03), B(0.72, 0.1, 0.06, gum, 0, -0.08, 1.02), jaw, eg);
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) head.add(hang(0.07, 0.16, 0.07, BONE, s * (0.32 - i * 0.012), -0.16, 0.96 - i * 0.15));
  for (const s of [-1, 1]) head.add(E(0.05, 0.11, 0.16, X.eye, s * 0.49, 0.22, 0.3), E(0.05, 0.07, 0.09, X.eye, s * 0.49, 0.06, 0.16), E(0.12, 0.08, 0.03, X.eye, s * 0.34, 0.27, 0.47), B(0.2, 0.06, 0.24, plate, s * 0.42, 0.33, 0.3),
    rot(rb(0.18, 0.16, 0.8, plate, s * 0.38, 0.46, -0.36, 0.04, 0.4, 1), 0.3, s * 0.25, 0), rot(rb(0.14, 0.12, 0.6, plate, s * 0.46, 0.2, -0.3, 0.03, 0.4, 1), 0.1, s * 0.4, 0),
    rot(poly([[0, 0.06], [s * 0.52, 0.36], [s * 0.66, 0.06], [s * 0.5, -0.24]], 0.04, memb, s * 0.46, 0.02, -0.22, 0.3), 0, s * 0.8, 0), rot(E(0.5, 0.04, 0.05, bio, s * 0.68, 0.18, -0.4), 0, s * 0.8, 0.5 * s),
    E(0.04, 0.05, 0.05, bio, s * 0.495, -0.08, 0.5), E(0.04, 0.05, 0.05, bio, s * 0.42, 0.0, 0.84));
  for (let i = 0; i < 3; i++) head.add(finP([[0, 0], [0.06, 0.5 - i * 0.1], [0.24, 0.44 - i * 0.1], [0.4, 0]], 0.05, memb, 0, 0.5, 0.34 - i * 0.34, 0.3), rb(0.06, 0.5 - i * 0.08, 0.06, plate, 0, 0.72 - i * 0.04, 0.32 - i * 0.34, 0, 0.3, 0.3));
  head.scale.setScalar(1.2); b.add(head);
  const pecs = [];
  let par = b;
  for (let i = 0; i < N; i++) {
    const w = 0.92 - i * 0.075, hh = w * 0.88, rad = Math.min(0.2, w * 0.3), s = pivot(0, 0, i ? -L : -0.28, rr(w, hh, L + 0.08, i % 2 ? c : shade(c, 0.9), 0, 0, -L / 2, rad), rb(w * 0.8, 0.12, L * 0.8, plate, 0, hh / 2, -L / 2, 0.04, 0.8, 1),
      rb(w * 0.66, 0.08, L * 0.9, belly, 0, -hh / 2, -L / 2, 0.02), finP([[0, 0], [0.06, 0.4 - i * 0.03], [0.26, 0.34 - i * 0.03], [0.44, 0]], 0.04, memb, 0, hh / 2 + 0.04, -0.04, 0.3), rb(0.05, 0.42 - i * 0.03, 0.05, plate, 0, hh / 2 + 0.24 - i * 0.015, -0.06, 0, 0.3, 0.3));
    for (const sd of [-1, 1]) s.add(E(0.04, 0.07, 0.07, bio, sd * (w / 2 + 0.005), 0.06, -L * 0.3), E(0.04, 0.05, 0.05, bio, sd * (w / 2 - 0.02), -hh * 0.3, -L * 0.7));
    if (i === 0) for (const sd of [-1, 1]) { const p = pivot(sd * w / 2, -hh * 0.25, -0.2, finH([[0, 0.12], [sd * 0.8, -0.12], [sd * 0.66, -0.46], [0, -0.26]], 0.04, memb, 0, 0, 0, 0.3), rot(E(0.7, 0.04, 0.05, bio, sd * 0.38, 0.01, 0.0), 0, sd * 0.32, 0)); p.userData.s = sd; pecs.push(p); s.add(p); }
    if (i === N - 1) s.add(finH([[0, 0.06], [0.62, -0.42], [0.48, -0.6], [0, -0.22]], 0.05, memb, 0, 0, -L + 0.06, 0.3), finH([[0, 0.06], [-0.62, -0.42], [-0.48, -0.6], [0, -0.22]], 0.05, memb, 0, 0, -L + 0.06, 0.3),
      E(0.06, 0.06, 0.06, bio, 0.5, 0, -L - 0.42), E(0.06, 0.06, 0.06, bio, -0.5, 0, -L - 0.42));
    segs.push(s); par.add(s); par = s;
  }
  g.add(b);
  return { g, h: 2.0, r: 1.0, swim: true, pitch: true, top: [head, 0.58, 0.9], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), sp = mv ? 4.5 : 2, a = (mv ? 0.2 : 0.11) * (1 - u * 0.5);
    b.position.y = 0.86 + S(t * 1.1) * 0.06; b.position.z = 0.9 + v * 0.55 - u * 0.25; b.rotation.y = S(t * sp + 0.75) * a * 0.5;
    for (let i = 0; i < N; i++) { segs[i].rotation.y = S(t * sp - i * 0.75) * a; segs[i].rotation.x = S(t * sp * 0.6 - i * 0.9) * 0.09 + (i < 2 ? u * 0.18 : 0); }
    head.rotation.x = -u * 0.5 + v * 0.4 + S(t * 1.1) * 0.03; head.rotation.y = atk > 0 ? 0 : S(t * 0.7) * 0.12; jaw.rotation.x = 0.1 + S(t * 1.3) * 0.05 + u * 0.95;
    eg.visible = u > 0; eg.scale.set(1, 0.6 + u * 0.8, 1);
    for (const p of pecs) p.rotation.z = p.userData.s * (S(t * (mv ? 4 : 2)) * 0.3 - 0.1);
  } };
}, { s: 2.6, boss: 1, swim: true, pitch: true });

// Sky Isles: a shared feathered bird chassis (body at y, wings of two pivots, fan tail, tucked talons)
function rocC(X, o) {
  const { c, dark, darker, light } = X, k = o.k, pale = o.pale, beak = o.beak, trim = o.trim, talon = o.talon, g = G(), b = pivot(0, o.y, 0);
  b.add(rr(0.62, 0.56, 0.94, c, 0, 0, -0.02, 0.22), rr(0.46, 0.44, 0.36, pale, 0, -0.04, 0.34, 0.15), rr(0.5, 0.16, 0.62, dark, 0, 0.25, -0.12, 0.06), rr(0.36, 0.2, 0.5, pale, 0, -0.24, 0.02, 0.08));
  const head = pivot(0, 0.28, 0.42, rr(0.42, 0.4, 0.44, c, 0, 0.1, 0.04, 0.15), rr(0.3, 0.2, 0.1, pale, 0, 0.0, 0.24, 0.05), rot(rb(0.18, 0.3, 0.16, beak, 0, 0.06, 0.38, 0.03, 0.4, 0.6), PI / 2, 0, 0),
    rot(rb(0.08, 0.12, 0.08, shade(beak, 0.7), 0, -0.02, 0.5, 0.01, 0.4, 0.6), PI, 0, 0), B(0.03, 0.03, 0.03, INK, -0.05, 0.1, 0.42), B(0.03, 0.03, 0.03, INK, 0.05, 0.1, 0.42),
    rot(B(0.16, 0.05, 0.08, darker, -0.11, 0.22, 0.25), 0, 0, -0.3), rot(B(0.16, 0.05, 0.08, darker, 0.11, 0.22, 0.25), 0, 0, 0.3), E(0.09, 0.07, 0.03, X.eye, -0.11, 0.15, 0.265), E(0.09, 0.07, 0.03, X.eye, 0.11, 0.15, 0.265),
    rot(leaf(0.3, 0.12, 0.04, dark, 0, 0.22, -0.16), -1.9, 0, 0), rot(leaf(0.24, 0.1, 0.04, c, -0.1, 0.18, -0.16), -1.9, 0, 0.3), rot(leaf(0.24, 0.1, 0.04, c, 0.1, 0.18, -0.16), -1.9, 0, -0.3));
  const wing = (s) => {
    const outer = pivot(s * 0.62 * k, 0, 0, B(0.56 * k, 0.07, 0.12, dark, s * 0.28 * k, 0, 0.1), rb(0.56 * k, 0.05, 0.3 * k, c, s * 0.28 * k, 0, -0.04, 0.02));
    for (let j = 0; j < 5; j++) outer.add(rot(leaf((0.62 - j * 0.02) * k, 0.15 * k, 0.04, j % 2 ? light : c, s * (0.06 + j * 0.12) * k, -0.01, 0.0), PI / 2, 0, s * (0.08 + j * 0.16)));
    if (trim != null) outer.add(B(0.56 * k, 0.075, 0.05, trim, s * 0.28 * k, 0.005, 0.17, o.trimE || 0), rot(leaf(0.34 * k, 0.1 * k, 0.045, trim, s * 0.58 * k, 0, -0.06, o.trimE || 0), PI / 2, 0, s * 0.9));
    const inner = pivot(s * 0.28, 0.12, 0.06, B(0.62 * k, 0.09, 0.14, dark, s * 0.31 * k, 0, 0.1), rb(0.62 * k, 0.06, 0.36 * k, c, s * 0.31 * k, 0, -0.06, 0.02), outer);
    for (let j = 0; j < 4; j++) inner.add(rot(leaf(0.46 * k, 0.18 * k, 0.04, j % 2 ? c : light, s * (0.08 + j * 0.16) * k, -0.015, -0.12 * k), PI / 2, 0, 0));
    b.add(inner); return [inner, outer];
  };
  const [wl, wlo] = wing(-1), [wr, wro] = wing(1);
  const tail = pivot(0, -0.02, -0.46);
  for (let j = -2; j <= 2; j++) tail.add(rot(leaf(0.56 - Math.abs(j) * 0.06, 0.16, 0.04, j % 2 ? c : pale, j * 0.07, 0, 0), PI / 2, 0, j * 0.24));
  const legs = pivot(0, -0.26, 0.04);
  for (const s of [-1, 1]) legs.add(B(0.1, 0.12, 0.1, c, s * 0.12, 0.02, 0), B(0.07, 0.18, 0.07, talon, s * 0.12, -0.1, 0), B(0.14, 0.05, 0.18, talon, s * 0.12, -0.2, 0.04), B(0.03, 0.08, 0.03, INK, s * 0.17, -0.24, 0.13), B(0.03, 0.08, 0.03, INK, s * 0.07, -0.24, 0.13));
  b.add(head, tail, legs); g.add(b);
  return { g, b, head, wl, wlo, wr, wro, tail, legs, y: o.y };
}
function rocMove(P, t, mv, u, v, sp) {
  const f = S(t * sp), f2 = S(t * sp - 1.1), sw = v;
  P.wl.rotation.z = -f * 0.6 * (1 - sw) - 0.1 - u * 0.8; P.wr.rotation.z = -P.wl.rotation.z; P.wlo.rotation.z = -f2 * 0.5 * (1 - sw) + u * 0.5; P.wro.rotation.z = -P.wlo.rotation.z;
  P.wl.rotation.y = -sw * 0.9 + u * 0.35; P.wr.rotation.y = -P.wl.rotation.y;
  P.b.position.y = P.y + f * 0.07 + u * 0.14; P.b.rotation.x = (mv ? 0.3 : 0.04) - u * 0.4 + v * 0.55;
  P.legs.rotation.x = (mv ? 0.7 : 0.2) - v * 1.5 + u * 0.4; P.tail.rotation.x = (mv ? 0.1 : -0.2) + f * 0.06 - u * 0.25; P.head.rotation.x = (mv ? -0.25 : 0) + u * 0.25 - v * 0.3;
  P.head.rotation.y = mv || u + v > 0 ? 0 : S(t * 1.1) * 0.4;
  return f;
}
D('stormroc', 0x8fa6c8, 0xffffff, 0xffe060, (X) => {
  const P = rocC(X, { k: 1, y: 0.7, pale: X.acc ?? 0xffffff, beak: 0xe8b040, talon: 0xe8b040, trim: shade(X.c, 0.6) }), cl = 0x6a7488, zap = 0xfff6a0;
  const tuft = pivot(0, 0.34, -0.02, rr(0.28, 0.16, 0.26, cl, 0, 0.04, 0, 0.07), rr(0.2, 0.16, 0.2, shade(cl, 1.25), -0.1, 0.12, 0.04, 0.07), rr(0.18, 0.14, 0.18, shade(cl, 0.85), 0.1, 0.1, -0.08, 0.06), rr(0.14, 0.12, 0.14, shade(cl, 1.25), 0.04, 0.2, -0.02, 0.05));
  const bolt = pivot(0.02, 0.04, 0.04, rot(E(0.05, 0.16, 0.04, zap, 0.12, -0.04, 0.1), 0, 0, -0.5), rot(E(0.05, 0.14, 0.04, 0xffffff, 0.14, -0.16, 0.1), 0, 0, 0.5), rot(E(0.04, 0.14, 0.04, zap, -0.14, 0.0, -0.08), 0, 0, 0.6));
  tuft.add(bolt); P.head.add(tuft);
  return { g: P.g, h: 1.45, r: 0.6, fly: 'fly', top: [P.head, 0.56, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk);
    rocMove(P, t, mv, u, v, mv ? 7 : 4.5);
    tuft.scale.setScalar(1 + S(t * 3) * 0.05 + u * 0.25); bolt.visible = atk > 0 ? S(t * 47) > -0.5 : S(t * 23) + S(t * 31) > 1.3;
  } };
}, { fly: 'fly' });
D('thunderroc', 0x4a5a8a, 0xffe066, 0xffe066, (X) => {
  const gold = X.acc ?? 0xffe066, zap = 0xfff6c0, P = rocC(X, { k: 1.3, y: 0.85, pale: 0xe8ecf8, beak: gold, talon: gold, trim: gold, trimE: 0.25 }), b = P.b;
  b.add(rb(0.5, 0.08, 0.3, gold, 0, 0.16, 0.36, 0.02, 1, 1, 0.2), E(0.12, 0.12, 0.05, zap, 0, 0.06, 0.53), rot(E(0.1, 0.1, 0.05, gold, 0, 0.06, 0.52), 0, 0, PI / 4));
  const crown = pivot(0, 0.28, 0.0);
  for (let i = 0; i < 7; i++) { const a = (i - 3) / 3 * 1.3, l = 0.42 - Math.abs(i - 3) * 0.05; crown.add(sg(S(a) * 0.17, 0, 0.02 - C(a) * 0.1, -0.35, 0, -S(a) * 0.55, rb(0.08, l, 0.05, i % 2 ? X.light : 0xe8ecf8, 0, l / 2, 0, 0, 0.35, 0.6), E(0.06, 0.12, 0.05, gold, 0, l + 0.02, 0))); }
  const crackle = pivot(0, 0, 0, rot(E(0.04, 0.16, 0.04, 0xffffff, -0.2, 0.46, -0.08), 0, 0, 0.6), rot(E(0.04, 0.16, 0.04, zap, 0.22, 0.5, -0.1), 0, 0, -0.6), rot(E(0.04, 0.14, 0.04, zap, 0.02, 0.6, -0.2), 0.5, 0, 0.4), glow(0.46, 0.4, 0.3, gold, 0, 0.36, -0.08, 0.2));
  crown.add(crackle); P.head.add(crown);
  const sparks = [];
  for (const o of [P.wlo, P.wro]) { const s = o === P.wlo ? -1 : 1, sk = pivot(s * 0.6, 0, -0.1, glow(0.34, 0.3, 0.34, gold, s * 0.36, -0.16, 0.06, 0.3), rot(E(0.05, 0.3, 0.05, zap, s * 0.3, -0.1, 0.1), 0, 0, 0.8), rot(E(0.05, 0.26, 0.05, 0xffffff, s * 0.42, -0.24, 0.0), 0, 0, -0.6)); sk.visible = false; o.add(sk); sparks.push(sk); }
  const bolt = pivot(0, -0.5, 0.2, rot(E(0.08, 0.34, 0.07, zap, 0.04, -0.12, 0), 0, 0, -0.4), rot(E(0.08, 0.3, 0.07, gold, 0.02, -0.38, 0), 0, 0, 0.5), rot(E(0.07, 0.3, 0.06, 0xffffff, 0.04, -0.62, 0), 0, 0, -0.4), glow(0.36, 0.9, 0.3, gold, 0, -0.36, 0, 0.25));
  b.add(bolt);
  return { g: P.g, h: 2.0, r: 0.8, fly: 'fly', top: [P.head, 0.8, 0.3], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), on = atk > 0 || st.cast > 0;
    rocMove(P, t, mv, u, v, mv ? 5.5 : 3.6);
    crown.scale.setScalar(1 + u * 0.2); crackle.visible = on || S(t * 13) + S(t * 29) > 1.2; crackle.rotation.y = Math.floor(t * 9) * 0.7;
    for (const sk of sparks) { sk.visible = on && S(t * 41) > -0.6; sk.scale.setScalar(0.7 + u * 0.6 + v * 0.3); }
    bolt.visible = v > 0 || (u > 0.5 && S(t * 60) > 0); bolt.scale.setScalar(0.8 + v * 1.2); bolt.rotation.y = Math.floor(t * 10) * 1.9;
  } };
}, { s: 2.5, boss: 1, fly: 'fly' });
D('puffsprite', 0xeef4ff, 0xffe066, 0x2a2a40, (X) => {
  const { c } = X, zap = X.acc ?? 0xffe066, sh = shade(c, 0.84), g = G(), b = pivot(0, 1.1, 0);
  const cloud = pivot(0, 0, 0, rr(0.66, 0.46, 0.52, c, 0, 0, 0, 0.2), rr(0.36, 0.34, 0.38, c, -0.32, 0.06, -0.02, 0.15), rr(0.38, 0.36, 0.38, c, 0.3, 0.09, -0.02, 0.15), rr(0.42, 0.32, 0.38, c, -0.06, 0.26, -0.04, 0.14),
    rr(0.26, 0.24, 0.26, c, 0.16, 0.34, -0.08, 0.1), rr(0.58, 0.18, 0.44, sh, 0, -0.2, -0.02, 0.08), rr(0.32, 0.28, 0.3, sh, 0, 0.06, -0.26, 0.11),
    B(0.1, 0.14, 0.03, INK, -0.13, 0.03, 0.265), B(0.1, 0.14, 0.03, INK, 0.13, 0.03, 0.265), B(0.04, 0.05, 0.02, 0xffffff, -0.15, 0.07, 0.285), B(0.04, 0.05, 0.02, 0xffffff, 0.11, 0.07, 0.285),
    B(0.1, 0.05, 0.02, 0xffb0c8, -0.23, -0.06, 0.262), B(0.1, 0.05, 0.02, 0xffb0c8, 0.23, -0.06, 0.262), B(0.08, 0.03, 0.02, INK, 0, -0.08, 0.265), B(0.03, 0.03, 0.02, INK, -0.05, -0.06, 0.265), B(0.03, 0.03, 0.02, INK, 0.05, -0.06, 0.265));
  const tuft = pivot(0, 0.42, -0.04, rot(E(0.08, 0.18, 0.06, zap, 0.02, 0.08, 0), 0, 0, -0.5), rot(E(0.08, 0.18, 0.06, zap, 0.0, 0.22, 0), 0, 0, 0.6), rot(E(0.07, 0.16, 0.05, 0xffffff, 0.03, 0.36, 0), 0, 0, -0.5));
  const arm = (s) => pivot(s * 0.46, -0.06, 0.06, rr(0.18, 0.15, 0.17, c, s * 0.06, 0, 0, 0.07));
  const aL = arm(-1), aR = arm(1), wisp = pivot(0, -0.3, -0.04, rr(0.22, 0.14, 0.2, sh, 0, 0, 0, 0.06), rr(0.13, 0.1, 0.12, sh, 0.05, -0.13, -0.02, 0.04));
  const spk = pivot(0, 0, 0, rot(E(0.04, 0.16, 0.04, zap, -0.5, 0.26, 0.1), 0, 0, 0.6), rot(E(0.04, 0.16, 0.04, zap, 0.52, 0.3, 0.06), 0, 0, -0.6), rot(E(0.04, 0.14, 0.04, 0xffffff, 0.3, -0.34, 0.16), 0, 0, 0.5), rot(E(0.04, 0.14, 0.04, zap, -0.34, -0.3, 0.12), 0, 0, -0.5));
  b.add(cloud, tuft, aL, aR, wisp, spk); g.add(b);
  return { g, h: 1.9, r: 0.42, fly: 'float', top: [b, 0.42, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), k = 1 + S(t * 2.6) * 0.04 + u * 0.18 - v * 0.1;
    b.position.y = 1.1 + S(t * 2.2) * 0.1 + u * 0.06; b.rotation.x = mv ? 0.2 : 0; b.rotation.z = S(t * 1.4) * 0.06;
    cloud.scale.set(k, 1 + S(t * 2.6 + 1) * 0.05 + u * 0.12 - v * 0.2, k);
    tuft.rotation.z = S(t * 5) * 0.15; tuft.scale.setScalar(1 + u * 0.6 + v * 0.3);
    aL.rotation.z = -0.3 - S(t * 4) * 0.3 - u * 0.8; aR.rotation.z = 0.3 + S(t * 4 + 1) * 0.3 + u * 0.8; aL.position.x = -0.46 * k; aR.position.x = 0.46 * k;
    wisp.rotation.z = S(t * 3) * 0.3; wisp.position.x = S(t * 2) * 0.03;
    spk.visible = atk > 0 && S(t * 45) > -0.4; spk.rotation.z = Math.floor(t * 8) * 0.9;
  } };
}, { fly: 'float' });

// Magma Heart
D('cinderslug', 0x5a2a1a, 0xff7a1a, 0xfff4e0, (X) => {
  const { c, dark, darker, light } = X, lava = X.acc ?? 0xff7a1a, rock = 0x3c3634, rockD = 0x2a2524, g = G(), segs = [];
  for (let i = 0; i < 4; i++) { const w = 0.62 - Math.abs(i - 1.2) * 0.07, s = pivot(0, 0, 0.36 - i * 0.28, rr(w, 0.24, 0.34, i % 2 ? c : shade(c, 0.9), 0, 0.12, 0, 0.08), B(w + 0.04, 0.05, 0.3, darker, 0, 0.025, 0)); s.userData.z = s.position.z; segs.push(s); g.add(s); }
  segs[3].add(rb(0.3, 0.14, 0.34, c, 0, 0.07, -0.26, 0.04, 0.6, 1), E(0.06, 0.04, 0.2, lava, 0, 0.145, -0.26));
  const shell = pivot(0, 0.2, -0.12, rr(0.7, 0.38, 0.86, rock, 0, 0.16, 0, 0.12), rb(0.52, 0.22, 0.62, rockD, 0, 0.4, -0.04, 0.06, 0.8, 0.8), E(0.72, 0.04, 0.88, lava, 0, -0.01, 0),
    rb(0.16, 0.22, 0.16, rockD, -0.16, 0.56, 0.08, 0.02, 0.3, 0.3), rb(0.16, 0.26, 0.16, rockD, 0.14, 0.58, -0.14, 0.02, 0.3, 0.3), rb(0.12, 0.18, 0.12, rock, 0.02, 0.56, 0.18, 0.02, 0.3, 0.3), rb(0.12, 0.18, 0.12, rock, -0.06, 0.54, -0.32, 0.02, 0.3, 0.3));
  const hotC = pivot(0, 0, 0), crack = (col, k, o) => {
    for (const [x, z, ry, l] of [[-0.08, 0.2, 0.6, 0.24], [0.06, 0.04, -0.5, 0.26], [-0.04, -0.16, 0.5, 0.22], [0.08, -0.3, -0.6, 0.2]]) o.add(rot(E(0.035 * k, 0.03 * k, l, col, x, 0.515, z), 0, ry, 0));
    for (const s of [-1, 1]) for (const [z, y, rz] of [[0.24, 0.14, 0.4], [-0.02, 0.2, -0.3], [-0.28, 0.12, 0.5]]) o.add(rot(E(0.03 * k, 0.18, 0.04 * k, col, s * 0.355, y, z), 0, 0, s * rz), rot(E(0.03 * k, 0.03 * k, 0.14, col, s * 0.3, 0.33, z + 0.04), 0, s * 0.4, 0));
  };
  crack(lava, 1, shell); crack(0xffe8a0, 1.6, hotC); hotC.visible = false; shell.add(hotC);
  const stalk = (s) => pivot(s * 0.11, 0.3, 0.12, rb(0.06, 0.32, 0.06, c, 0, 0.16, 0, 0, 0.8, 0.8), rr(0.15, 0.15, 0.15, 0xfff4e0, 0, 0.36, 0, 0.06), B(0.07, 0.09, 0.03, INK, 0, 0.36, 0.07), B(0.03, 0.03, 0.02, 0xffffff, -0.015, 0.39, 0.085));
  const stL = stalk(-1), stR = stalk(1), mouth = pivot(0, 0.06, 0.26, E(0.14, 0.06, 0.03, 0xffe8a0, 0, 0, 0.005), E(0.2, 0.1, 0.02, lava, 0, 0, 0)); mouth.visible = false;
  const head = pivot(0, 0.1, 0.52, rr(0.44, 0.34, 0.36, c, 0, 0.16, 0.06, 0.12), rr(0.34, 0.12, 0.08, light, 0, 0.06, 0.22, 0.04), B(0.12, 0.03, 0.02, INK, 0, 0.08, 0.265), B(0.03, 0.03, 0.02, INK, -0.07, 0.1, 0.265), B(0.03, 0.03, 0.02, INK, 0.07, 0.1, 0.265),
    E(0.06, 0.04, 0.02, lava, -0.15, 0.13, 0.245), E(0.06, 0.04, 0.02, lava, 0.15, 0.13, 0.245), rot(rb(0.05, 0.14, 0.05, c, -0.16, 0.04, 0.24, 0, 0.6, 0.6), 0.9, 0, 0.3), rot(rb(0.05, 0.14, 0.05, c, 0.16, 0.04, 0.24, 0, 0.6, 0.6), 0.9, 0, -0.3), stL, stR, mouth);
  const emb = pivot(0, 0.7, -0.12, E(0.05, 0.05, 0.05, lava, -0.12, 0, 0.1), E(0.04, 0.04, 0.04, 0xffd070, 0.1, 0.12, -0.14), E(0.05, 0.05, 0.05, lava, 0.02, 0.26, -0.02));
  g.add(shell, head, emb);
  return { g, h: 0.95, r: 0.45, mound: rock, top: [shell, 0.6, 0.4], anim(t, mv, atk, st) {
    const u = wind(atk), v = hit(atk), sp = mv ? 3.4 : 1.2, amp = mv ? 1 : 0.35;
    for (let i = 0; i < 4; i++) { const q = S(t * sp - i * 1.1), s = segs[i]; s.position.y = Math.max(0, q) * 0.05 * amp; s.scale.y = 1 + q * 0.08 * amp; s.position.z = s.userData.z + C(t * sp - i * 1.1) * 0.03 * amp; }
    shell.position.y = 0.2 + S(t * sp - 1.6) * 0.02 * amp + u * 0.04; shell.rotation.x = -u * 0.06;
    head.position.y = 0.1 + u * 0.14 - v * 0.06; head.position.z = 0.52 + S(t * sp) * 0.03 * amp + v * 0.1; head.rotation.x = -u * 0.45 + v * 0.5;
    stL.rotation.z = 0.25 + S(t * 1.7) * 0.15 + u * 0.2; stR.rotation.z = -0.25 - S(t * 1.7 + 1.3) * 0.15 - u * 0.2; stL.rotation.x = stR.rotation.x = -0.1 + S(t * 1.3) * 0.1 + u * 0.3;
    hotC.visible = (atk > 0 || st.cast > 0) && S(t * 18) > -0.7; mouth.visible = atk > 0; mouth.scale.setScalar(0.8 + u * 0.7 + v * 0.5);
    const k = (t * 0.5) % 1; emb.position.y = 0.66 + k * 0.5; emb.scale.setScalar(1.1 - k * 0.8); emb.rotation.y = t;
  } };
});
D('emberdrake', 0xc0401a, 0xffc040, 0xffe060, (X) => {
  const { c, dark, darker } = X, fl = X.acc ?? 0xffc040, belly = 0xf2c46a, g = G(), b = pivot(0, 0.62, 0);
  b.add(rr(0.42, 0.4, 0.56, c, 0, 0, 0, 0.15), rr(0.3, 0.28, 0.42, belly, 0, -0.08, 0.08, 0.1));
  for (let j = 0; j < 3; j++) b.add(rb(0.06, 0.12, 0.08, fl, 0, 0.24, 0.14 - j * 0.16, 0, 0.3, 0.6));
  for (const s of [-1, 1]) b.add(B(0.1, 0.14, 0.12, c, s * 0.15, -0.2, 0.12), B(0.1, 0.12, 0.12, c, s * 0.15, -0.2, -0.14), B(0.1, 0.03, 0.04, BONE, s * 0.15, -0.28, 0.18), B(0.1, 0.03, 0.04, BONE, s * 0.15, -0.27, -0.08));
  const mg = pivot(0, 0.02, 0.36, E(0.12, 0.06, 0.1, 0xffe080, 0, 0, 0), glow(0.26, 0.2, 0.24, fl, 0, 0, 0.02, 0.35)); mg.visible = false;
  const jaw = pivot(0, 0.0, 0.2, rb(0.22, 0.07, 0.22, dark, 0, -0.03, 0.12, 0.02), rb(0.16, 0.03, 0.16, 0x5a1410, 0, 0.01, 0.12, 0), B(0.03, 0.04, 0.03, BONE, -0.07, 0.03, 0.2), B(0.03, 0.04, 0.03, BONE, 0.07, 0.03, 0.2));
  const head = pivot(0, 0.2, 0.24, rr(0.44, 0.38, 0.4, c, 0, 0.16, 0.06, 0.14), rr(0.28, 0.16, 0.24, c, 0, 0.08, 0.32, 0.06), B(0.04, 0.03, 0.02, INK, -0.06, 0.13, 0.44), B(0.04, 0.03, 0.02, INK, 0.06, 0.13, 0.44),
    B(0.12, 0.14, 0.03, 0xffffff, -0.11, 0.23, 0.265), B(0.12, 0.14, 0.03, 0xffffff, 0.11, 0.23, 0.265), B(0.07, 0.1, 0.03, INK, -0.1, 0.22, 0.272), B(0.07, 0.1, 0.03, INK, 0.1, 0.22, 0.272),
    B(0.03, 0.03, 0.02, 0xffffff, -0.12, 0.25, 0.285), B(0.03, 0.03, 0.02, 0xffffff, 0.08, 0.25, 0.285),
    rot(rb(0.07, 0.24, 0.07, BONE, -0.13, 0.38, -0.02, 0, 0.3, 0.3), -0.8, 0, 0.25), rot(rb(0.07, 0.24, 0.07, BONE, 0.13, 0.38, -0.02, 0, 0.3, 0.3), -0.8, 0, -0.25),
    rot(leaf(0.14, 0.12, 0.03, fl, -0.22, 0.2, -0.04), 0, 0, -1.2), rot(leaf(0.14, 0.12, 0.03, fl, 0.22, 0.2, -0.04), 0, 0, 1.2), jaw, mg);
  const memb = shade(fl, 0.85), [wl, wlo] = mkWing(-1, -0.16, 0.14, -0.02, 0.4, 0.42, dark, memb, fl), [wr, wro] = mkWing(1, 0.16, 0.14, -0.02, 0.4, 0.42, dark, memb, fl);
  const flame = pivot(0, 0, -0.26, E(0.14, 0.14, 0.16, fl, 0, 0, -0.06), rot(E(0.1, 0.2, 0.1, 0xffe080, 0, 0.1, -0.08), -0.4, 0, 0), rot(E(0.08, 0.16, 0.08, 0xff6020, 0.04, 0.12, -0.14), -0.6, 0, 0.3), glow(0.24, 0.28, 0.26, fl, 0, 0.06, -0.08, 0.3));
  const t2 = pivot(0, 0, -0.26, rb(0.13, 0.12, 0.28, c, 0, 0, -0.13, 0.03, 0.7, 0.7), rb(0.05, 0.07, 0.08, fl, 0, 0.08, -0.1, 0, 0.3, 0.6), flame);
  const t1 = pivot(0, -0.02, -0.26, rb(0.2, 0.18, 0.3, c, 0, 0, -0.14, 0.04, 0.8, 0.8), t2);
  b.add(head, wl, wr, t1); g.add(b);
  return { g, h: 1.3, r: 0.4, fly: 'fly', top: [head, 0.34, 0.3], anim(t, mv, atk) {
    const u = wind(atk), v = hit(atk), f = S(t * (mv ? 12 : 9)), f2 = S(t * (mv ? 12 : 9) - 1);
    wl.rotation.z = -f * 0.7 - 0.1 + u * 0.5; wr.rotation.z = -wl.rotation.z; wlo.rotation.z = -f2 * 0.5 + 0.1; wro.rotation.z = -wlo.rotation.z;
    b.position.y = 0.62 + f * 0.05; b.rotation.x = (mv ? 0.25 : 0) - u * 0.3 + v * 0.45; b.position.z = v * 0.2;
    head.rotation.x = (mv ? -0.2 : 0) - u * 0.35 + v * 0.35; head.rotation.y = mv || atk > 0 ? 0 : S(t * 1.3) * 0.35; jaw.rotation.x = 0.05 + u * 0.55;
    mg.visible = atk > 0; mg.scale.setScalar(0.6 + u * 0.8 + S(t * 31) * 0.1);
    t1.rotation.x = 0.25 + S(t * 3) * 0.08; t1.rotation.y = S(t * 4) * 0.3; t2.rotation.y = S(t * 4 - 0.8) * 0.45; t2.rotation.x = -0.4;
    flame.scale.setScalar(1 + S(t * 23) * 0.12 + S(t * 37) * 0.08 + u * 0.3); flame.rotation.x = 0.3;
  } };
}, { fly: 'fly' });
D('moltencolossus', 0x3a2a28, 0xff6a10, 0xffb040, (X) => {
  const { c, dark, darker } = X, mag = X.acc ?? 0xff6a10, hot = 0xffd070, rock = shade(c, 1.12), g = G();
  const leg = (s) => pivot(s * 0.4, 0.66, 0, rb(0.44, 0.42, 0.46, dark, 0, -0.16, 0, 0.05), E(0.46, 0.04, 0.48, mag, 0, -0.38, 0), rb(0.56, 0.34, 0.6, c, 0, -0.5, 0.02, 0.06), rb(0.62, 0.1, 0.68, darker, 0, -0.62, 0.05, 0.03),
    B(0.16, 0.1, 0.12, darker, -0.16, -0.62, 0.38), B(0.16, 0.1, 0.12, darker, 0.16, -0.62, 0.38), rot(E(0.03, 0.2, 0.03, mag, s * 0.1, -0.5, 0.315), 0, 0, 0.4));
  const legL = leg(-1), legR = leg(1);
  const arm = (s) => pivot(s * 1.0, 1.42, 0, rb(0.42, 0.52, 0.46, dark, 0, -0.18, 0, 0.06), E(0.44, 0.04, 0.48, mag, 0, -0.46, 0), rb(0.5, 0.52, 0.54, c, s * 0.02, -0.74, 0.02, 0.07), rb(0.56, 0.12, 0.6, darker, s * 0.02, -0.98, 0.02, 0.04),
    rot(E(0.03, 0.3, 0.03, mag, s * 0.06, -0.74, 0.295), 0, 0, 0.4), E(0.62, 0.52, 0.62, mag, s * 0.02, -1.3, 0.04), B(0.64, 0.12, 0.32, darker, s * 0.02, -1.1, -0.14), B(0.2, 0.3, 0.3, darker, s * 0.33, -1.28, -0.1),
    E(0.5, 0.1, 0.1, hot, s * 0.02, -1.2, 0.36), E(0.5, 0.1, 0.1, hot, s * 0.02, -1.4, 0.36), glow(0.9, 0.8, 0.9, mag, s * 0.02, -1.3, 0.04, 0.22));
  const armL = arm(-1), armR = arm(1);
  const head = pivot(0, 1.44, 0.18, rb(0.44, 0.36, 0.4, c, 0, 0.14, 0, 0.05), rb(0.52, 0.1, 0.36, darker, 0, 0.3, -0.02, 0.03), E(0.32, 0.06, 0.03, X.eye, 0, 0.18, 0.205), E(0.2, 0.05, 0.03, mag, 0, 0.05, 0.205),
    B(0.08, 0.04, 0.03, darker, 0, 0.18, 0.21), rot(rb(0.08, 0.22, 0.08, darker, -0.2, 0.38, 0.0, 0, 0.2, 0.2), 0, 0, 0.45), rot(rb(0.08, 0.22, 0.08, darker, 0.2, 0.38, 0.0, 0, 0.2, 0.2), 0, 0, -0.45));
  const core = pivot(0, 0.98, 0.42, E(0.36, 0.36, 0.12, mag, 0, 0, 0), E(0.22, 0.22, 0.14, hot, 0, 0, 0.01), E(0.08, 0.08, 0.16, 0xffffff, 0, 0, 0.02), glow(0.62, 0.62, 0.3, mag, 0, 0, 0, 0.3));
  const t = pivot(0, 0.66, 0, rb(0.86, 0.32, 0.54, dark, 0, 0.12, 0, 0.05), E(1.0, 0.04, 0.6, mag, 0, 0.3, 0), rb(1.2, 0.48, 0.66, c, 0, 0.52, 0, 0.07, 1.12, 1), rb(1.62, 0.62, 0.84, c, 0, 1.02, 0, 0.08), rb(0.8, 0.2, 0.88, rock, -0.46, 1.38, -0.02, 0.05), rb(0.8, 0.22, 0.84, shade(rock, 0.85), 0.46, 1.39, 0.0, 0.05), E(0.12, 0.2, 0.9, mag, 0, 1.36, -0.02),
    B(0.6, 0.1, 0.1, darker, 0, 1.24, 0.43), B(0.6, 0.1, 0.1, darker, 0, 0.72, 0.43), B(0.1, 0.5, 0.1, darker, -0.25, 0.98, 0.43), B(0.1, 0.5, 0.1, darker, 0.25, 0.98, 0.43), armL, armR, head, core);
  for (const s of [-1, 1]) t.add(rot(E(0.04, 0.3, 0.03, mag, s * 0.44, 1.06, 0.425), 0, 0, s * 0.6), rot(E(0.04, 0.22, 0.03, mag, s * 0.56, 0.84, 0.425), 0, 0, -s * 0.4), rot(E(0.04, 0.26, 0.03, mag, s * 0.3, 0.5, 0.335), 0, 0, s * 0.5),
    rot(E(0.03, 0.4, 0.04, mag, s * 0.815, 1.0, 0.1), 0.3, 0, 0), E(0.06, 0.06, 0.03, hot, s * 0.62, 1.2, 0.425),
    sg(s * 0.6, 1.46, -0.08, -0.15, 0, -s * 0.3, rb(0.32, 0.72, 0.32, darker, 0, 0.36, 0, 0.03, 0.2, 0.2), E(0.07, 0.12, 0.07, mag, 0, 0.7, 0)),
    sg(s * 0.84, 1.42, 0.12, 0.15, 0, -s * 0.75, rb(0.24, 0.5, 0.24, dark, 0, 0.25, 0, 0.03, 0.2, 0.2)), sg(s * 0.34, 1.44, -0.32, -0.55, 0, -s * 0.2, rb(0.22, 0.52, 0.22, darker, 0, 0.26, 0, 0.03, 0.2, 0.2), E(0.06, 0.1, 0.06, mag, 0, 0.5, 0)));
  const emb = pivot(0, 0, 0, E(0.07, 0.07, 0.07, mag, -0.6, 2.2, -0.1), E(0.05, 0.05, 0.05, hot, 0.66, 2.3, 0.0), E(0.06, 0.06, 0.06, mag, 0.3, 2.4, -0.3), E(0.05, 0.05, 0.05, hot, -0.2, 2.5, -0.2));
  g.add(legL, legR, t, emb);
  return { g, h: 2.95, r: 0.95, mound: 0x3a3030, top: [head, 0.36, 0.44], anim(t2, mv, atk, st) {
    const q = S(t2 * 4), a = mv ? q * 0.4 : 0, u = wind(atk), v = hit(atk), br = S(t2 * 1.2);
    legL.rotation.x = a; legR.rotation.x = -a; t.rotation.z = mv ? q * 0.05 : 0; t.position.y = 0.66 + (mv ? Math.abs(q) * 0.05 : br * 0.012) - v * 0.06; t.rotation.x = 0.05 - u * 0.22 + v * 0.45 + (st.charge ? 0.2 : 0);
    const up = -2.5 * u - 0.6 * v; armL.rotation.x = -a * 0.4 + up; armR.rotation.x = a * 0.4 + up * 0.9 - (st.cast > 0 ? 0.4 : 0); armL.rotation.z = -0.12 - br * 0.02 - u * 0.25; armR.rotation.z = 0.12 + br * 0.02 + u * 0.25;
    head.rotation.y = mv || atk > 0 ? 0 : S(t2 * 0.6) * 0.4; head.rotation.x = u * 0.2;
    core.scale.setScalar(1 + S(t2 * 3) * 0.07 + u * 0.55 + v * 0.25);
    const k = (t2 * 0.4) % 1; emb.position.y = k * 0.8; emb.scale.setScalar(1.2 - k); emb.rotation.y = t2 * 0.5;
  } };
}, { s: 2.5, boss: 1 });

function addCrown(top, gem, royal) {
  const [o, y, w] = top, e = w / 2;
  o.add(B(w + 0.08, 0.1, w + 0.08, GOLD, 0, y + 0.03, 0), B(0.1, 0.12, 0.05, gem, 0, y + 0.07, e + 0.05, 1));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.add(B(0.09, 0.16, 0.09, GOLD, sx * e, y + 0.14, sz * e));
  o.add(B(0.1, royal ? 0.3 : 0.2, 0.09, GOLD, 0, y + (royal ? 0.2 : 0.16), e), B(0.07, 0.07, 0.07, gem, 0, y + (royal ? 0.38 : 0.29), e, 1));
  if (royal) o.add(B(0.09, 0.2, 0.09, GOLD, 0, y + 0.16, -e), B(0.09, 0.2, 0.09, GOLD, -e, y + 0.16, 0), B(0.09, 0.2, 0.09, GOLD, e, y + 0.16, 0));
}
// pieces that only exist once a monster uses a state (burrow mound, shield bubble, cast spark)
function mkMound(col, r) {
  const m = pivot(0, 0, 0, B(r * 1.0, r * 0.34, r * 1.0, shade(col, 0.75), 0, r * 0.14, 0));
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.3, w = r * (0.5 + (i % 3) * 0.12); m.add(rot(B(w, r * (0.24 + (i % 2) * 0.12), w, i % 2 ? shade(col, 0.88) : col, S(a) * r * 0.72, r * 0.1, C(a) * r * 0.72), 0, a, 0)); }
  return bake(m);
}
// boss regalia: what a guardian / mini boss / avatar / titan grows as it loses health (state.phase 1 at 66%, 2 at 33%):
// a rune circle at its feet (also flares while it winds up a signature ability), orbiting shards, horns, then a
// blazing crest and a second ring of red-hot shards.  ~5 extra draw calls per boss, nothing per ordinary monster.
function mkRegalia(R, X, r0, h0, col) {
  const hot = X.elem === 'fire' ? 0xffe060 : 0xff4a2a, dk = shade(col, 0.45), rr = r0 + 0.55, top = R.top;
  const rune = pivot(0, 0.05, 0);
  for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; rune.add(rot(B(0.36, 0.04, 0.08, i % 3 ? col : 0xffffff, S(a) * rr, 0, C(a) * rr, 1), 0, a + PI / 2, 0)); if (i % 3 === 0) rune.add(rot(B(0.16, 0.05, 0.16, col, S(a) * (rr + 0.28), 0, C(a) * (rr + 0.28), 1), 0, a + PI / 4, 0)); }
  for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.26; rune.add(rot(B(0.05, 0.03, rr * 0.9, dk, S(a) * rr * 0.5, 0, C(a) * rr * 0.5, 0.6), 0, a, 0)); }
  const shard = (o, n, rad, c, sz) => { for (let i = 0; i < n; i++) { const a = i / n * PI * 2; o.add(rot(B(sz, sz * 2.2, sz, c, S(a) * rad, (i % 2) * 0.18, C(a) * rad, 1), 0.3, a, 0.5)); } return o; };
  const orb1 = shard(pivot(0, h0 * 0.62, 0), 3, r0 + 0.5, col, 0.13), orb2 = shard(pivot(0, h0 * 0.38, 0), 5, r0 + 0.75, hot, 0.11);
  let horns = null, crest = null;
  if (top) {
    const [o, y, w] = top, e = w / 2;
    horns = pivot(0, y, 0); crest = pivot(0, y, 0);
    for (const sx of [-1, 1]) horns.add(rot(B(0.09, 0.34, 0.09, dk, sx * (e + 0.02), 0.12, 0), 0, 0, -sx * 0.55), rot(B(0.07, 0.18, 0.07, col, sx * (e + 0.16), 0.34, 0, 0.9), 0, 0, -sx * 0.15));
    for (let i = 0; i < 5; i++) { const k = (i - 2) / 2, hh = 0.36 - Math.abs(k) * 0.12; crest.add(rot(B(0.08, hh, 0.08, i % 2 ? hot : 0xffffff, k * e * 0.8, 0.12 + hh / 2, -e * 0.3, 1), -0.25, 0, -k * 0.35)); }
    crest.add(glow(w + 0.3, 0.5, w + 0.3, hot, 0, 0.28, 0, 0.18));
    o.add(horns, crest); horns.visible = crest.visible = false;
  }
  const g = pivot(0, 0, 0, rune, orb1, orb2); rune.visible = orb1.visible = orb2.visible = false;
  let pop = 0, lastT = 0, prevSig = 0;
  return { g, anim(t, st) {
    const ph = st.phase | 0, sig = st.sig || 0, dt = clamp(t - lastT, 0, 0.1); lastT = t;
    if (prevSig > 0.25 && sig === 0) pop = 1; prevSig = sig; pop = Math.max(0, pop - dt * 3);
    rune.visible = ph >= 1 || sig > 0 || pop > 0; rune.rotation.y = t * (0.4 + ph * 0.3 + sig * 3); rune.scale.setScalar(0.85 + sig * 0.45 + pop * 0.5 + (ph >= 2 ? S(t * 6) * 0.04 : 0));
    orb1.visible = ph >= 1; orb1.rotation.y = t * 1.3; orb1.position.y = h0 * 0.62 + S(t * 2) * 0.08; orb1.scale.setScalar(1 - sig * 0.35 + pop * 0.4);
    orb2.visible = ph >= 2; orb2.rotation.y = -t * 2.4; orb2.position.y = h0 * 0.38 + S(t * 3 + 1) * 0.1;
    if (horns) { horns.visible = ph >= 1; crest.visible = ph >= 2; if (crest.visible) crest.scale.y = 1 + S(t * 9) * 0.08; }
    return { sig, pop };
  } };
}
let bubbleGeo = null;
const wireCache = new Map();
function mkBubble(col) {
  if (!bubbleGeo) bubbleGeo = new THREE.IcosahedronGeometry(1, 1);
  let w = wireCache.get(col);
  if (!w) { w = new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.55, depthWrite: false }); wireCache.set(col, w); }
  const a = new THREE.Mesh(bubbleGeo, glowMat(col, 0.16)), b = new THREE.Mesh(bubbleGeo, w), g = pivot(0, 0, 0, a, b);
  a.renderOrder = b.renderOrder = 3; a.userData.noShadow = b.userData.noShadow = true;
  return g;
}

// mobModel(def) -> group with userData.{ anim(t, moving, atk, state), h, r, s, fly, species }
//   def.model  species key (see SP) or a v2 archetype (blob quad biped flyer serpent elemental)
//   def.mini   giant variant with its own extra features (default scale 1.9)
//   def.color / def.accent / def.elem / def.scale / def.small  as in v2;  def.phase 0..2 (voidking);  def.variant (totem)
//   state = { burrow 0..1, stealth 0..1, shield bool, charge bool, cast 0..1 }  (all optional)
export function mobModel(def) {
  def = def || {};
  const sp = SP[def.model], elem = elemOf(def.elem), c = def.color ?? (sp ? sp.c : 0x88aa66);
  const mini = !!(sp && (def.mini || sp.mini)), sc = (def.scale || (sp && sp.s) || (mini ? 1.9 : 1)) * (def.small ? 0.7 : 1), acc = def.accent ?? (sp ? sp.acc : null);
  const X = { c, dark: shade(c, 0.7), darker: shade(c, 0.48), light: shade(c, 1.3), acc, hasAcc: sp ? acc != null : def.accent != null, elem, big: sc >= 1.9, mini, boss: !!(sp && sp.boss), phase: def.phase | 0, variant: def.variant,
    eye: elem ? EGEM[elem] : sp ? sp.eye : def.accent ?? (def.model === 'flyer' || def.model === 'blob' ? 0xffffff : 0xff4040) };
  const R = sp ? sp.f(X, def) : (MOB[def.model] || MOB.biped)(def, X), body = R.g, g = G(), h0 = R.h, r0 = R.r;
  g.add(body);
  const champ = !!(def.champ || def.boss || def.mini), reg = champ ? mkRegalia(R, X, r0, h0, acc ?? (elem ? EGEM[elem] : 0xffc93c)) : null;
  if (reg) g.add(reg.g);
  let h = h0;
  const auraC = elem ? ELEM_COLORS[elem] : 0xffc93c;
  if (def.crown || def.elite) { addCrown(R.top, def.crown ? def.accent ?? 0xe04040 : auraC, !!def.crown); h += def.crown ? 0.4 : 0.3; }
  let ring = null, motes = null, sparks = null;
  if (def.elite) {
    const [o, y, w] = R.top, hc = elem ? EGEM[elem] : 0xff5030;
    for (const s of [-1, 1]) o.add(rot(B(0.11, 0.3, 0.11, hc, s * (w / 2 + 0.1), y + 0.06, -0.04, 0.8), 0, 0, -s * 0.6), rot(B(0.08, 0.2, 0.08, 0xffffff, s * (w / 2 + 0.24), y + 0.26, -0.04, 0.9), 0, 0, -s * 0.2));
    ring = pivot(0, 0.06, 0); sparks = [];
    const rr = r0 + 0.38;
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; ring.add(rot(B(0.26, 0.05, 0.1, i % 2 ? 0xffffff : auraC, S(a) * rr, 0, C(a) * rr, 1), 0, a, 0)); }
    for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + 0.6, m = B(0.09, 0.2, 0.09, auraC, S(a) * (rr - 0.12), 0, C(a) * (rr - 0.12), 1); m.userData.b = 0; sparks.push(m); g.add(m); }
    g.add(ring, glow(rr * 2 + 0.3, 0.04, rr * 2 + 0.3, auraC, 0, 0.03, 0, 0.3), glow(r0 * 2 + 0.5, h0 * 0.95, r0 * 2 + 0.5, auraC, 0, h0 * 0.5, 0, 0.1));
  }
  if (elem && !sp) {
    motes = pivot(0, h0 * 0.55, 0); motes.rotation.z = 0.22;
    const n = X.big ? 5 : 3, rr = r0 + 0.24;
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; motes.add(rot(B(0.1, 0.1, 0.1, i % 2 && elem === 'wind' ? 0xb48cff : ELEM_COLORS[elem], S(a) * rr, 0, C(a) * rr, 1), 0.6, 0.6, 0)); }
    g.add(motes);
  }
  const base = R.anim, hs = h0 * 1.05, moundC = def.mound ?? R.mound ?? 0x7a5a3a, fxC = elem ? EGEM[elem] : X.eye;
  let dirty = false, mound = null, bubble = null, orb = null, fade = null, lastK = 0;
  const setFade = (k) => {
    if (k === lastK) return;
    lastK = k;
    if (!fade) {
      fade = []; const mm = new Map();
      body.traverse((o) => {
        if (!o.isMesh) return;
        let m1 = mm.get(o.material);
        if (!m1) { const m0 = o.material; m1 = m0.clone(); if (m0.userData.vc) vcPatch(m1); m1.userData.o0 = m0.transparent ? m0.opacity : 1; m1.transparent = true; mm.set(m0, m1); }
        fade.push({ o, m0: o.material, m1, cs: o.castShadow });
      });
    }
    for (let i = 0; i < fade.length; i++) {
      const f = fade[i];
      if (k > 0) { if (f.o.material !== f.m1) { f.cs = f.o.castShadow; f.o.material = f.m1; } f.m1.opacity = f.m1.userData.o0 * (1 - k * 0.92); f.o.castShadow = f.cs && k < 0.5; }
      else if (f.o.material === f.m1) { f.o.material = f.m0; f.o.castShadow = f.cs; }
    }
  };
  g.userData.anim = (t, moving, atk, st) => {
    let a = atk || 0;
    if (st && st.cast > 0 && a < st.cast * 0.69) a = st.cast * 0.69;
    base(t, moving, a, st || NOST);
    // shared body language: breathing at rest, a squash while winding up, a stretch on the strike; bosses crouch
    // while charging a signature ability and spring up when it fires
    const R2 = reg && st ? reg.anim(t, st) : null, sig = R2 ? R2.sig : 0, pop = R2 ? R2.pop : 0, u = wind(a), v = hit(a);
    const br = moving ? 0 : S(t * (champ ? 1.6 : 2.3)) * (champ ? 0.018 : 0.028), sy = 1 + br - u * 0.05 + v * 0.06 - sig * 0.12 + pop * 0.14, sxz = 1 - br * 0.5 + u * 0.03 - v * 0.03 + sig * 0.07 - pop * 0.06;
    body.scale.set(sxz, sy, sxz);
    if (motes) motes.rotation.y = t * 1.8;
    if (ring) {
      ring.rotation.y = -t * 1.3;
      for (let i = 0; i < 4; i++) { const k = (t * 0.5 + i * 0.25) % 1, m = sparks[i]; m.position.y = k * hs; m.scale.setScalar(1.1 - k * 0.8); }
    }
    if (!st) {
      if (dirty) { dirty = false; setFade(0); body.position.y = 0; body.rotation.x = 0; body.scale.setScalar(1); body.visible = true; if (mound) mound.visible = false; if (bubble) bubble.visible = false; if (orb) orb.visible = false; }
      return;
    }
    dirty = true;
    const bk = st.burrow > 0 ? Math.min(1, st.burrow) : 0;
    if (bk > 0) {
      if (!mound) { mound = mkMound(moundC, Math.max(0.4, r0 * 0.95)); g.add(mound); }
      const mk = Math.min(1, bk * 3), w = 0.6 + mk * 0.4;
      mound.visible = true; mound.scale.set(w, mk * (1 + S(t * 15) * 0.1 * bk), w); mound.rotation.y = S(t * 9) * 0.1 * bk;
      body.position.y = -bk * hs; body.visible = bk < 0.97;
    } else { body.position.y = 0; body.visible = true; if (mound) mound.visible = false; }
    body.rotation.x = (st.charge ? 0.16 : 0) - sig * 0.1 + pop * 0.12;
    setFade(st.stealth > 0 ? Math.min(1, st.stealth) : 0);
    if (st.shield) {
      if (!bubble) { bubble = mkBubble(auraC); g.add(bubble); }
      const p = 1 + S(t * 5) * 0.03, br = r0 + 0.42;
      bubble.visible = true; bubble.position.y = h0 * 0.5; bubble.scale.set(br * p, (h0 * 0.56 + 0.22) * p, br * p); bubble.rotation.y = t * 0.7;
    } else if (bubble) bubble.visible = false;
    if (st.cast > 0) {
      if (!orb) { orb = pivot(0, 0, 0, E(0.16, 0.16, 0.16, fxC, 0, 0, 0), glow(0.3, 0.3, 0.3, fxC, 0, 0, 0, 0.3)); g.add(orb); }
      const k = Math.min(1, st.cast);
      orb.visible = true; orb.position.set(0, h0 * 0.72, r0 + 0.3); orb.scale.setScalar(0.3 + k * 1.1 + S(t * 30) * 0.06); orb.rotation.set(t * 5, t * 7, 0);
    } else if (orb) orb.visible = false;
  };
  g.scale.setScalar(sc);
  g.userData.s = sc; g.userData.h = h * sc; g.userData.r = Math.min(1.4, r0 * sc);
  g.userData.fly = R.fly || (sp && sp.fly) || (def.model === 'flyer' ? 'fly' : null); g.userData.species = sp ? def.model : null; g.userData.mini = mini; g.userData.boss = X.boss;
  g.userData.swim = !!(R.swim || (sp && sp.swim)); g.userData.pitch = !!(R.pitch || (sp && sp.pitch));
  g.userData.anim(0, false, 0);
  return bake(g);
}
export const MOB_KEYS = Object.keys(SP);
// Extra species live in their own modules (js/arenabeasts.js, js/arenatech.js, js/arenamyth.js: the Battle Arena bosses).
// They register with defineMob(key, color, accent, eye, build, opts), the same as D() above, and build with the kit below.
export function defineMob(key, c, acc, eye, f, o) { D(key, c, acc, eye, f, o); if (!MOB_KEYS.includes(key)) MOB_KEYS.push(key); }
export const KIT = { THREE, PI, S, C, lerp, wind, hit, B, E, G, box, glow, gel, mesh, cgeo, rgeo, pgeo, pivot, rot, sg, shade, eyes, mkWing, drakeBody, quadC, gait, bugC, scuttle, bipC, bipMove, rocC, rocMove, yetiBody, BONE, INK, GOLD, ICE, ELEM_COLORS, EGEM };

// ---------------------------------------------------------------------------------------
// mounts.  mountModel(kind) -> group with userData.{ anim(t, moving), seatY, kind }
//   Put the rider's root at mount.position + (0, seatY, 0) and animate it with opts.mounted.
// ---------------------------------------------------------------------------------------
function saddle(parent, y, w, z = 0, blanket = 0xc8463c) {
  parent.add(B(w + 0.1, 0.05, 0.62, blanket, 0, y - 0.06, z), B(0.05, 0.26, 0.5, blanket, -w / 2 - 0.03, y - 0.18, z), B(0.05, 0.26, 0.5, blanket, w / 2 + 0.03, y - 0.18, z),
    B(w - 0.06, 0.08, 0.5, 0x6a4226, 0, y - 0.02, z), B(w - 0.1, 0.12, 0.1, 0x4a2e1a, 0, y + 0.04, z - 0.26), B(0.12, 0.1, 0.08, 0x4a2e1a, 0, y + 0.03, z + 0.26),
    B(0.03, 0.05, 0.5, GOLD, -w / 2 - 0.04, y - 0.29, z), B(0.03, 0.05, 0.5, GOLD, w / 2 + 0.04, y - 0.29, z));
}
const MOUNT = {
  strider() { // tall two-legged plains bird
    const c = 0x3fa8a0, dark = 0x2c7a7a, belly = 0xf2e6c0, org = 0xf09a30, crest = 0xe0507a, g = new THREE.Group(), b = pivot(0, 0, 0);
    const leg = (s) => {
      const shin = pivot(0, -0.42, 0.04, B(0.1, 0.5, 0.1, org, 0, -0.24, 0), B(0.22, 0.07, 0.36, org, 0, -0.5, 0.1), B(0.06, 0.06, 0.1, 0x3a2a1c, -0.07, -0.5, 0.3), B(0.06, 0.06, 0.1, 0x3a2a1c, 0.07, -0.5, 0.3));
      const l = pivot(s * 0.22, 0.98, 0, B(0.22, 0.46, 0.3, c, 0, -0.2, 0), B(0.24, 0.12, 0.32, dark, 0, -0.02, 0), shin);
      l.userData.shin = shin; return l;
    };
    const legL = leg(-1), legR = leg(1);
    const head = pivot(0, 0.62, 0.1, B(0.32, 0.3, 0.36, c, 0, 0.12, 0.04), B(0.18, 0.12, 0.28, org, 0, 0.06, 0.34), B(0.14, 0.05, 0.2, 0xd07a20, 0, -0.02, 0.3), B(0.34, 0.1, 0.1, belly, 0, 0.0, 0.16),
      B(0.03, 0.09, 0.09, INK, -0.165, 0.16, 0.12), B(0.03, 0.09, 0.09, INK, 0.165, 0.16, 0.12), B(0.035, 0.04, 0.04, 0xffffff, -0.17, 0.18, 0.14), B(0.035, 0.04, 0.04, 0xffffff, 0.17, 0.18, 0.14),
      rot(B(0.06, 0.26, 0.14, crest, 0, 0.36, -0.06), -0.5), rot(B(0.06, 0.22, 0.12, 0xf2c230, 0, 0.3, -0.18), -0.8), rot(B(0.06, 0.16, 0.1, crest, 0, 0.22, -0.26), -1.1));
    const neck = pivot(0, 1.36, 0.36, rot(B(0.22, 0.7, 0.22, c, 0, 0.3, 0.05), 0.18), rot(B(0.24, 0.1, 0.24, belly, 0, 0.1, 0.03), 0.18), head);
    const tail = pivot(0, 1.36, -0.46, rot(B(0.12, 0.5, 0.08, crest, 0, 0.2, -0.1), -0.9), rot(B(0.12, 0.56, 0.08, dark, -0.14, 0.2, -0.08), -0.7, 0, 0.25), rot(B(0.12, 0.56, 0.08, dark, 0.14, 0.2, -0.08), -0.7, 0, -0.25));
    const wl = pivot(-0.33, 1.34, 0.1, B(0.07, 0.34, 0.6, dark, 0, -0.14, -0.2), B(0.07, 0.16, 0.24, crest, 0, -0.2, -0.56)), wr = pivot(0.33, 1.34, 0.1, B(0.07, 0.34, 0.6, dark, 0, -0.14, -0.2), B(0.07, 0.16, 0.24, crest, 0, -0.2, -0.56));
    b.add(B(0.62, 0.6, 0.94, c, 0, 1.2, 0), B(0.5, 0.12, 0.8, belly, 0, 0.88, 0.02), B(0.5, 0.4, 0.2, c, 0, 1.24, 0.5), B(0.4, 0.3, 0.16, belly, 0, 1.08, 0.56), neck, tail, wl, wr,
      B(0.04, 0.04, 0.7, 0x4a2e1a, -0.2, 1.62, 0.36), B(0.04, 0.04, 0.7, 0x4a2e1a, 0.2, 1.62, 0.36));
    saddle(b, 1.56, 0.6, -0.04);
    g.add(legL, legR, b);
    const anim = (t, moving) => {
      const q = S(t * 10), a = moving ? q * 0.7 : 0, br = S(t * 2);
      legL.rotation.x = a; legR.rotation.x = -a; legL.userData.shin.rotation.x = moving ? Math.max(0, -q) * 0.9 : 0; legR.userData.shin.rotation.x = moving ? Math.max(0, q) * 0.9 : 0;
      b.position.y = moving ? Math.abs(q) * 0.06 : br * 0.012; b.rotation.x = moving ? 0.06 : 0;
      neck.rotation.x = moving ? 0.2 + S(t * 20) * 0.07 : br * 0.04; head.rotation.x = moving ? -0.15 : S(t * 0.7) * 0.1; head.rotation.y = moving ? 0 : S(t * 0.9) * 0.4;
      tail.rotation.x = (moving ? -0.3 : 0) + S(t * 3) * 0.06; wl.rotation.z = -0.05 - (moving ? 0.25 + q * 0.12 : br * 0.03); wr.rotation.z = -wl.rotation.z;
    };
    return { g, anim, seatY: 1.6 };
  },
  wolf() { // big saddled wolf
    const c = 0x8a94a8, dark = 0x5a6478, belly = 0xe8ecf2, g = new THREE.Group(), b = pivot(0, 0, 0), legs = [];
    for (const [x, z] of [[-0.24, 0.48], [0.24, 0.48], [-0.24, -0.5], [0.24, -0.5]]) {
      const l = pivot(x, 0.62, z, B(0.2, 0.36, 0.26, c, 0, -0.14, 0), B(0.16, 0.3, 0.16, dark, 0, -0.44, 0.0), B(0.2, 0.08, 0.26, belly, 0, -0.58, 0.04)); legs.push(l); g.add(l);
    }
    const jaw = pivot(0, -0.12, 0.34, B(0.2, 0.06, 0.3, dark, 0, 0, 0.12), B(0.16, 0.04, 0.2, BONE, 0, 0.04, 0.16));
    const head = pivot(0, 0.98, 0.74, B(0.44, 0.4, 0.4, c, 0, 0.04, 0.12), B(0.26, 0.2, 0.3, c, 0, -0.03, 0.44), B(0.26, 0.08, 0.3, belly, 0, -0.1, 0.44), B(0.12, 0.08, 0.06, INK, 0, 0.04, 0.6),
      B(0.5, 0.2, 0.1, belly, 0, -0.1, 0.1), rot(B(0.12, 0.24, 0.08, dark, -0.15, 0.32, 0.02), -0.15, 0, 0.2), rot(B(0.12, 0.24, 0.08, dark, 0.15, 0.32, 0.02), -0.15, 0, -0.2),
      B(0.09, 0.07, 0.03, 0xffd040, -0.12, 0.1, 0.325, 0.8), B(0.09, 0.07, 0.03, 0xffd040, 0.12, 0.1, 0.325, 0.8), B(0.46, 0.06, 0.1, dark, 0, 0.17, 0.3), jaw);
    const tail = pivot(0, 0.98, -0.74, B(0.2, 0.2, 0.44, c, 0, 0, -0.2), B(0.16, 0.16, 0.26, belly, 0, 0, -0.5));
    b.add(B(0.6, 0.54, 1.44, c, 0, 0.86, 0), B(0.48, 0.1, 1.2, belly, 0, 0.58, 0), B(0.68, 0.36, 0.5, dark, 0, 0.98, 0.46), B(0.24, 0.1, 0.5, dark, 0, 1.17, -0.44), B(0.5, 0.3, 0.2, belly, 0, 0.74, 0.76), head, tail);
    saddle(b, 1.19, 0.6, -0.04, 0x3a6ac8);
    g.add(b);
    const anim = (t, moving) => {
      const q = S(t * 11), a = moving ? q * 0.7 : 0, a2 = moving ? S(t * 11 + 0.9) * 0.7 : 0;
      legs[0].rotation.x = a; legs[1].rotation.x = a2; legs[2].rotation.x = -a2; legs[3].rotation.x = -a;
      b.position.y = moving ? Math.abs(q) * 0.06 : S(t * 2) * 0.012; b.rotation.x = moving ? q * 0.04 : 0;
      head.rotation.x = moving ? 0.1 - q * 0.06 : S(t * 0.8) * 0.06; head.rotation.y = moving ? 0 : S(t * 1.1) * 0.25; jaw.rotation.x = moving ? 0.25 + q * 0.1 : 0.05;
      tail.rotation.y = S(t * (moving ? 6 : 3)) * 0.35; tail.rotation.x = moving ? 0.1 : -0.5;
    };
    return { g, anim, seatY: 1.23 };
  },
  drake() { // saddled riding drake with small wings
    const c = 0x4a9a5a, X = { c, dark: shade(c, 0.7), darker: shade(c, 0.48), light: 0xe8d890, acc: 0xf09a30, hasAcc: true, eye: 0xffd040, big: false };
    const R = drakeBody(X, { wingScale: 0.8 }), g = R.g;
    saddle(R.b, 1.14, 0.7, -0.08, 0x7a3a9a);
    g.scale.setScalar(1.12);
    return { g, anim: (t, moving) => R.anim(t, moving, 0), seatY: 1.18 * 1.12 };
  },
};
export function mountModel(kind) {
  const k = MOUNT[kind] ? kind : 'strider', R = MOUNT[k](), g = R.g;
  g.userData.anim = R.anim; g.userData.seatY = R.seatY; g.userData.kind = k;
  R.anim(0, false);
  return bake(g);
}

// ---------------------------------------------------------------------------------------
// NPCs.  npcModel(key) -> humanoid with the same parts as heroes (works with animateHumanoid)
// ---------------------------------------------------------------------------------------
const WOOD = 0x7a5a36;
// zone palettes [main, second, trim] for valley, woods, sand, water, mountains, frost, crystal, lava
const ZP = [[0x6cb04a, 0xe8dcc0, 0xd8b04a], [0x3f7a3a, 0x5a4226, 0xb8622a], [0xe8d8a8, 0xb86a3c, 0x3c8a8a], [0x2a5a8a, 0xf0f0f0, 0xd8b04a],
  [0x9a3a2a, 0x6a6a74, 0xe8e0d0], [0xd8e8f4, 0x6a7a9a, 0x8a5a36], [0xc87ae0, 0x6a3a9a, 0x7ae0ff], [0x4a2a22, 0x2a2222, 0xff7a2c]];
const HATS = {
  straw: (h, c, t) => h.add(B(0.74, 0.04, 0.74, c, 0, 0.44, 0), B(0.42, 0.14, 0.42, c, 0, 0.52, 0), B(0.44, 0.05, 0.44, t, 0, 0.48, 0)),
  cap: (h, c, t) => h.add(B(0.5, 0.13, 0.5, c, 0, 0.46, 0), B(0.42, 0.04, 0.18, t, 0, 0.42, 0.32), B(0.1, 0.06, 0.1, t, 0, 0.55, 0)),
  hood: (h, c) => h.add(B(0.52, 0.2, 0.52, c, 0, 0.42, -0.01), B(0.52, 0.44, 0.12, c, 0, 0.2, -0.22), B(0.05, 0.3, 0.36, c, -0.245, 0.25, -0.05), B(0.05, 0.3, 0.36, c, 0.245, 0.25, -0.05), B(0.2, 0.12, 0.2, c, 0, 0.5, -0.22)),
  turban: (h, c, t) => h.add(B(0.54, 0.2, 0.54, c, 0, 0.42, 0), B(0.4, 0.1, 0.4, shade(c, 0.9), 0, 0.56, 0), B(0.09, 0.11, 0.04, t, 0, 0.44, 0.28, 0.6), B(0.1, 0.34, 0.06, c, 0.2, 0.18, -0.26)),
  captain: (h, c, t) => h.add(B(0.54, 0.12, 0.5, c, 0, 0.45, 0), B(0.74, 0.16, 0.22, c, 0, 0.55, 0), B(0.76, 0.04, 0.24, t, 0, 0.64, 0), B(0.1, 0.1, 0.03, t, 0, 0.55, 0.125)),
  fur: (h, c, t) => h.add(B(0.54, 0.2, 0.54, c, 0, 0.42, 0), B(0.08, 0.28, 0.3, c, -0.25, 0.2, 0), B(0.08, 0.28, 0.3, c, 0.25, 0.2, 0), B(0.36, 0.07, 0.36, t, 0, 0.55, 0)),
  wizard: (h, c, t) => h.add(B(0.64, 0.05, 0.64, c, 0, 0.46, 0), B(0.38, 0.07, 0.38, t, 0, 0.52, 0), B(0.34, 0.18, 0.34, c, 0, 0.58, 0), B(0.2, 0.16, 0.2, c, 0, 0.74, -0.04), B(0.1, 0.12, 0.1, c, 0, 0.86, -0.1)),
  bandana: (h, c) => h.add(B(0.5, 0.1, 0.5, c, 0, 0.4, 0), B(0.14, 0.1, 0.08, c, 0.1, 0.38, -0.28), rot(B(0.08, 0.2, 0.03, c, 0.14, 0.26, -0.3), 0.3)),
  bonnet: (h, c, t) => h.add(B(0.52, 0.32, 0.4, c, 0, 0.36, -0.08), B(0.54, 0.06, 0.07, t, 0, 0.46, 0.14), B(0.06, 0.2, 0.04, t, -0.2, 0.0, 0.2)),
  goggles: (h, c, t) => h.add(B(0.47, 0.08, 0.47, 0x2a2424, 0, 0.39, 0), B(0.15, 0.12, 0.04, c, -0.11, 0.39, 0.24), B(0.15, 0.12, 0.04, c, 0.11, 0.39, 0.24), B(0.09, 0.07, 0.03, t, -0.11, 0.39, 0.262, 0.6), B(0.09, 0.07, 0.03, t, 0.11, 0.39, 0.262, 0.6)),
  helm: (h, c, t) => h.add(B(0.5, 0.18, 0.5, c, 0, 0.44, 0), B(0.52, 0.05, 0.52, t, 0, 0.37, 0), B(0.06, 0.16, 0.04, c, 0, 0.28, 0.235), B(0.08, 0.12, 0.2, t, 0, 0.58, 0)),
  crown: (h, c, t) => h.add(B(0.4, 0.1, 0.4, 0xa81e2a, 0, 0.56, 0), B(0.52, 0.12, 0.52, c, 0, 0.5, 0), B(0.54, 0.03, 0.54, shade(c, 0.75), 0, 0.445, 0),
    B(0.09, 0.14, 0.09, c, -0.215, 0.62, 0.215), B(0.09, 0.14, 0.09, c, 0.215, 0.62, 0.215), B(0.09, 0.14, 0.09, c, -0.215, 0.62, -0.215), B(0.09, 0.14, 0.09, c, 0.215, 0.62, -0.215),
    B(0.09, 0.2, 0.05, c, 0, 0.64, 0.24), B(0.05, 0.2, 0.09, c, -0.24, 0.64, 0), B(0.05, 0.2, 0.09, c, 0.24, 0.64, 0), B(0.08, 0.12, 0.08, c, 0, 0.66, 0), B(0.06, 0.06, 0.06, c, 0, 0.75, 0),
    B(0.1, 0.08, 0.03, t, 0, 0.5, 0.27, 0.9), B(0.06, 0.06, 0.03, 0x3cb8ff, -0.15, 0.5, 0.265, 0.8), B(0.06, 0.06, 0.03, 0x3cb8ff, 0.15, 0.5, 0.265, 0.8)),
  tiara: (h, c, t) => h.add(B(0.5, 0.05, 0.5, c, 0, 0.45, 0), B(0.16, 0.08, 0.03, c, 0, 0.5, 0.25), B(0.08, 0.14, 0.03, c, 0, 0.54, 0.25), B(0.06, 0.06, 0.03, t, 0, 0.52, 0.265, 0.9),
    B(0.06, 0.08, 0.03, c, -0.13, 0.5, 0.25), B(0.06, 0.08, 0.03, c, 0.13, 0.5, 0.25), B(0.04, 0.04, 0.03, 0xffffff, -0.13, 0.55, 0.255, 0.6), B(0.04, 0.04, 0.03, 0xffffff, 0.13, 0.55, 0.255, 0.6)),
  chef: (h, c, t) => h.add(B(0.5, 0.12, 0.5, c, 0, 0.47, 0), B(0.44, 0.22, 0.44, c, 0, 0.62, 0), B(0.56, 0.16, 0.56, shade(c, 0.96), 0, 0.78, 0), B(0.3, 0.06, 0.3, c, 0, 0.88, 0), B(0.51, 0.03, 0.51, t, 0, 0.44, 0)),
  maid: (h, c, t) => h.add(B(0.5, 0.05, 0.5, t, 0, 0.43, 0), B(0.42, 0.1, 0.05, c, 0, 0.5, 0.1), B(0.46, 0.04, 0.06, shade(c, 0.92), 0, 0.555, 0.1), B(0.12, 0.08, 0.04, t, 0.18, 0.44, 0.24)),
  kettle: (h, c, t) => h.add(B(0.5, 0.17, 0.5, c, 0, 0.45, 0), B(0.38, 0.08, 0.38, c, 0, 0.56, 0), B(0.7, 0.04, 0.7, c, 0, 0.37, 0), B(0.52, 0.04, 0.52, t, 0, 0.41, 0), B(0.06, 0.1, 0.06, t, 0, 0.64, 0), B(0.71, 0.02, 0.71, shade(c, 0.7), 0, 0.35, 0)),
  plume: (h, c, t, pl) => h.add(B(0.52, 0.22, 0.52, c, 0, 0.43, 0), B(0.05, 0.26, 0.3, c, -0.25, 0.2, 0.05), B(0.05, 0.26, 0.3, c, 0.25, 0.2, 0.05), B(0.06, 0.2, 0.03, c, 0, 0.24, 0.235),
    B(0.54, 0.04, 0.54, t, 0, 0.33, 0), B(0.06, 0.06, 0.4, t, 0, 0.56, 0), B(0.08, 0.16, 0.34, pl ?? 0xc83030, 0, 0.66, -0.04), B(0.08, 0.26, 0.12, pl ?? 0xc83030, 0, 0.58, -0.26)),
  ranger: (h, c, t) => h.add(B(0.72, 0.04, 0.68, c, 0, 0.45, 0), B(0.44, 0.16, 0.42, c, 0, 0.54, 0), B(0.46, 0.05, 0.44, t, 0, 0.49, 0), rot(B(0.04, 0.28, 0.08, 0xe05a3a, 0.24, 0.62, -0.06), 0, 0, -0.45), rot(B(0.04, 0.2, 0.06, 0xffd040, 0.27, 0.58, -0.1), 0, 0, -0.6)),
  circlet: (h, c, t) => h.add(B(0.5, 0.06, 0.5, c, 0, 0.37, 0), B(0.1, 0.12, 0.03, t, 0, 0.38, 0.255, 0.9), rot(B(0.07, 0.16, 0.07, t, -0.2, 0.62, 0, 0.8), 0.4, 0.4), rot(B(0.08, 0.2, 0.08, t, 0, 0.68, -0.06, 0.8), 0.4, 0.4), rot(B(0.07, 0.16, 0.07, t, 0.2, 0.62, 0, 0.8), 0.4, 0.4)),
};
const TOOLS = {
  staff: (c, t) => [B(0.06, 1.6, 0.06, c, 0, 0.3, 0), B(0.16, 0.06, 0.16, shade(c, 0.7), 0, 1.08, 0), rot(B(0.15, 0.15, 0.15, t, 0, 1.22, 0, 1), 0.6, 0.6)],
  cane: (c) => [B(0.05, 0.72, 0.05, c, 0, -0.3, 0.04), B(0.05, 0.05, 0.16, c, 0, 0.06, 0.0)],
  hammer: (c, t) => [B(0.06, 0.06, 0.56, c, 0, 0, 0.2), B(0.3, 0.2, 0.2, 0x6a6a74, 0, 0, 0.5), B(0.32, 0.08, 0.22, t, 0, 0, 0.5, t === 0x4a4a54 ? 0 : 0.7)],
  spear: (c, t) => [B(0.05, 1.9, 0.05, c, 0, 0.35, 0), B(0.08, 0.2, 0.04, 0xc6ced9, 0, 1.38, 0), B(0.03, 0.22, 0.3, t, 0, 1.12, -0.17), B(0.03, 0.12, 0.14, t, 0, 1.07, -0.38)],
  lantern: (c, t) => [B(0.04, 0.14, 0.04, 0x3a3a40, 0, -0.1, 0.02), B(0.16, 0.2, 0.16, t, 0, -0.26, 0.02, 1), B(0.2, 0.04, 0.2, 0x3a3a40, 0, -0.15, 0.02), B(0.2, 0.04, 0.2, 0x3a3a40, 0, -0.37, 0.02)],
  spyglass: () => [B(0.08, 0.08, 0.3, 0xc89a3c, 0, 0, 0.12), B(0.1, 0.1, 0.16, 0x8a6a2a, 0, 0, 0.34), B(0.06, 0.06, 0.02, 0x9fe8f4, 0, 0, 0.43, 0.6)],
  axe: (c) => [B(0.05, 0.05, 0.6, c, 0, 0, 0.2), B(0.3, 0.06, 0.08, 0xc6ced9, 0.06, 0, 0.48), B(0.06, 0.06, 0.12, 0xc6ced9, 0.2, -0.05, 0.48), B(0.06, 0.06, 0.1, 0xc6ced9, 0, 0, -0.14)],
  fork: (c) => [B(0.05, 1.7, 0.05, c, 0, 0.3, 0), B(0.3, 0.05, 0.05, 0x8d95a2, 0, 1.14, 0), B(0.04, 0.26, 0.04, 0x8d95a2, -0.13, 1.28, 0), B(0.04, 0.26, 0.04, 0x8d95a2, 0, 1.28, 0), B(0.04, 0.26, 0.04, 0x8d95a2, 0.13, 1.28, 0)],
  sword: (c) => [B(0.07, 0.07, 0.18, 0x4a3626, 0, 0, 0.04), B(0.2, 0.06, 0.05, c, 0, 0, 0.14), B(0.08, 0.05, 0.7, c, 0, 0, 0.5)],
  mug: (c, t) => [B(0.15, 0.18, 0.15, c, 0, 0.0, 0.1), B(0.13, 0.04, 0.13, t, 0, 0.1, 0.1), B(0.04, 0.1, 0.06, c, 0.09, 0, 0.1)],
  sceptre: (c, t) => [B(0.05, 0.76, 0.05, c, 0, 0.14, 0), B(0.1, 0.05, 0.1, c, 0, 0.44, 0), B(0.15, 0.15, 0.15, t, 0, 0.54, 0, 0.9), B(0.05, 0.08, 0.05, c, 0, 0.66, 0), B(0.09, 0.03, 0.03, c, 0, 0.68, 0), B(0.08, 0.06, 0.08, c, 0, -0.24, 0)],
  halberd: (c, t) => [B(0.05, 2.0, 0.05, c, 0, 0.4, 0), B(0.05, 0.3, 0.04, 0xd8dee8, 0, 1.54, 0), B(0.03, 0.3, 0.26, 0xc6ced9, 0, 1.26, 0.15), B(0.03, 0.12, 0.08, 0xc6ced9, 0, 1.36, 0.3), B(0.03, 0.08, 0.14, 0xc6ced9, 0, 1.26, -0.08),
    B(0.08, 0.08, 0.08, t, 0, 1.08, 0), B(0.05, 0.14, 0.05, t, 0, 0.98, 0.04), B(0.07, 0.06, 0.07, t, 0, -0.58, 0)],
  ladle: (c) => [B(0.05, 0.05, 0.44, c, 0, 0, 0.2), B(0.16, 0.1, 0.16, 0xa8b0bc, 0, -0.04, 0.46), B(0.12, 0.03, 0.12, 0xe8b860, 0, 0.015, 0.46)],
  duster: (c, t) => [B(0.04, 0.04, 0.36, c, 0, 0, 0.16), B(0.16, 0.14, 0.18, t, 0, 0, 0.42), B(0.1, 0.2, 0.12, shade(t, 0.88), 0, 0.02, 0.5), B(0.2, 0.08, 0.1, shade(t, 1.1), 0, 0, 0.5)],
  crook: (c, t) => [B(0.05, 1.6, 0.05, c, 0, 0.3, 0), B(0.05, 0.05, 0.22, c, 0, 1.1, 0.09), B(0.05, 0.2, 0.05, c, 0, 1.02, 0.2), B(0.08, 0.08, 0.08, t, 0, 0.78, 0), B(0.03, 0.14, 0.06, 0xe05a3a, 0.04, 0.68, 0)],
  basket: (c, t) => [B(0.3, 0.16, 0.24, c, 0, -0.14, 0.08), B(0.04, 0.14, 0.04, c, 0, -0.03, 0.08), B(0.14, 0.1, 0.12, t, -0.06, -0.04, 0.06), B(0.1, 0.08, 0.1, 0xd8a050, 0.08, -0.05, 0.1)],
};
// s: { shirt, pants, hair, skin, wide, hs, sleeveLen, boot, glove, eye, blush, scale,
//      hat:[kind,c,t], beard:c|[c,'long'], apron:c, robe:[c,t], skirt:c, cape:c, pack:[c,t], scarf:c, belt:c, collar:c, vest:c, buttons:c, epaul:c, veil:c, bow:1, tool:[kind,c,t], toolTilt }
function dress(s) {
  const g = humanoid({ boot: 0x3a2a1c, ...s }), p = g.userData.parts, t = p.torso, h = p.head, W = p.W;
  if (s.robe) { t.add(B(0.6 * W, 0.52, 0.4, s.robe[0], 0, -0.2, 0), B(0.64 * W, 0.06, 0.44, s.robe[1], 0, -0.45, 0), B(0.1, 0.5, 0.03, s.robe[1], 0, 0.3, 0.155)); p.stride = 0.5; }
  if (s.gown) { const [c, r] = s.gown; t.add(B(0.6 * W, 0.4, 0.42, c, 0, -0.14, 0), B(0.72 * W, 0.34, 0.52, shade(c, 0.9), 0, -0.5, 0), B(0.74 * W, 0.05, 0.54, r, 0, -0.66, 0), B(0.54 * W, 0.06, 0.32, r, 0, 0.06, 0), B(0.12, 0.42, 0.03, r, 0, -0.3, 0.265)); p.stride = 0.25; }
  if (s.tabard) {
    const [c, r] = s.tabard;
    t.add(B(0.4 * W, 0.62, 0.03, c, 0, 0.3, 0.165), B(0.4 * W, 0.62, 0.03, c, 0, 0.3, -0.165), B(0.36 * W, 0.26, 0.03, c, 0, -0.12, 0.17), B(0.36 * W, 0.26, 0.03, c, 0, -0.12, -0.17),
      B(0.37 * W, 0.04, 0.035, r, 0, -0.24, 0.17), B(0.04, 0.88, 0.035, r, -0.2 * W, 0.18, 0.17), B(0.04, 0.88, 0.035, r, 0.2 * W, 0.18, 0.17),
      B(0.14, 0.04, 0.03, r, 0, 0.38, 0.185), B(0.04, 0.2, 0.03, r, 0, 0.36, 0.185), rot(B(0.08, 0.08, 0.03, r, 0, 0.44, 0.19), 0, 0, PI / 4));
  }
  if (s.skirt) { t.add(B(0.6, 0.36, 0.4, s.skirt, 0, -0.1, 0), B(0.66, 0.14, 0.46, shade(s.skirt, 0.88), 0, -0.3, 0)); p.stride = 0.6; }
  if (s.vest) t.add(B(0.17 * W, 0.5, 0.03, s.vest, -0.18 * W, 0.38, 0.16), B(0.17 * W, 0.5, 0.03, s.vest, 0.18 * W, 0.38, 0.16), B(0.54 * W, 0.5, 0.03, s.vest, 0, 0.38, -0.16));
  if (s.buttons) for (let i = 0; i < 3; i++) t.add(B(0.05, 0.05, 0.02, s.buttons, 0, 0.2 + i * 0.16, 0.16));
  if (s.apron) t.add(B(0.44 * W, 0.46, 0.04, s.apron, 0, 0.22, 0.165), B(0.42 * W, 0.3, 0.04, s.apron, 0, -0.14, 0.15), B(0.16, 0.1, 0.02, shade(s.apron, 0.8), 0.08, 0.14, 0.19), B(0.06, 0.2, 0.03, s.apron, -0.14 * W, 0.56, 0.16), B(0.06, 0.2, 0.03, s.apron, 0.14 * W, 0.56, 0.16));
  if (s.belt) t.add(B(0.56 * W, 0.08, 0.33, s.belt, 0, 0.06, 0), B(0.1, 0.1, 0.03, GOLD, 0, 0.06, 0.17));
  if (s.scarf) t.add(B(0.5, 0.1, 0.36, s.scarf, 0, 0.625, 0), B(0.12, 0.26, 0.04, s.scarf, 0.12, 0.46, 0.185));
  if (s.collar) t.add(B(0.68 * W, 0.14, 0.44, s.collar, 0, 0.61, -0.01));
  if (s.epaul) for (const ar of [p.armL, p.armR]) ar.add(B(0.25, 0.07, 0.27, s.epaul, 0, 0.08, 0));
  if (s.cuffs) for (const ar of [p.armL, p.armR]) ar.add(B(0.22, 0.1, 0.24, s.cuffs, 0, -0.5, 0));
  if (s.pack) {
    const [c, r] = s.pack;
    t.add(B(0.46, 0.56, 0.26, c, 0, 0.34, -0.3), B(0.48, 0.14, 0.28, shade(c, 0.75), 0, 0.56, -0.3), B(0.58, 0.16, 0.16, r, 0, 0.72, -0.3), B(0.12, 0.22, 0.2, shade(c, 0.8), -0.28, 0.22, -0.3), B(0.12, 0.22, 0.2, shade(c, 0.8), 0.28, 0.22, -0.3),
      B(0.07, 0.5, 0.03, shade(c, 0.6), -0.17 * W, 0.4, 0.16), B(0.07, 0.5, 0.03, shade(c, 0.6), 0.17 * W, 0.4, 0.16), B(0.1, 0.14, 0.06, 0xd8b04a, 0.22, 0.52, -0.46));
  }
  if (s.bow) t.add(rot(B(0.05, 0.9, 0.05, WOOD, 0, 0.36, -0.2), 0, 0, 0.5), rot(B(0.02, 0.86, 0.02, 0xf0f0e0, 0.04, 0.33, -0.24), 0, 0, 0.5), rot(B(0.12, 0.5, 0.12, 0x6a4a2a, -0.1, 0.4, -0.25), 0, 0, -0.4));
  if (s.cape) {
    const L = s.capeLen ?? 0.8;
    p.cape = pivot(0, 0.62, -0.17, B(0.6 * W, L, 0.04, s.cape, 0, -L / 2, -0.02)); t.add(p.cape, B(0.66 * W, 0.1, 0.4, s.cape, 0, 0.62, -0.01));
    if (s.capeTrim) p.cape.add(B(0.62 * W, 0.08, 0.05, s.capeTrim, 0, -L + 0.04, -0.02));
  }
  if (s.hat) HATS[s.hat[0]](h, s.hat[1], s.hat[2] ?? shade(s.hat[1], 0.7), s.hat[3]);
  if (s.veil) h.add(B(0.46, 0.17, 0.04, s.veil, 0, 0.09, 0.225));
  if (s.beard) {
    const [c, long] = Array.isArray(s.beard) ? s.beard : [s.beard];
    h.add(B(0.36, 0.18, 0.08, c, 0, 0.04, 0.2), B(0.22, 0.04, 0.03, c, 0, 0.14, 0.23), B(0.05, 0.2, 0.2, c, -0.235, 0.12, 0.1), B(0.05, 0.2, 0.2, c, 0.235, 0.12, 0.1));
    if (long) h.add(B(0.28, 0.24, 0.07, c, 0, -0.14, 0.2), B(0.16, 0.12, 0.06, c, 0, -0.3, 0.2));
  }
  if (s.tool) {
    const [k, c, r] = s.tool, w = hold(p.armR, ...TOOLS[k](c ?? WOOD, r ?? 0xffd060));
    const fwd = k === 'hammer' || k === 'axe' || k === 'sword' || k === 'spyglass' || k === 'ladle' || k === 'duster';
    w.rotation.x = fwd ? -0.4 : 0; w.userData.rx = w.rotation.x;
    p.weapon = w; p.wUp = fwd ? -PI / 2 : k === 'staff' || k === 'spear' || k === 'fork' || k === 'halberd' || k === 'crook' || k === 'sceptre' ? 0 : null;
  }
  if (s.shield) { const [c, r] = s.shield; p.offhand = hold(p.armL, B(0.05, 0.46, 0.36, c, -0.09, 0.04, 0.04), B(0.06, 0.5, 0.04, r, -0.09, 0.04, 0.22), B(0.06, 0.5, 0.04, r, -0.09, 0.04, -0.14), B(0.06, 0.04, 0.36, r, -0.09, 0.28, 0.04), B(0.06, 0.04, 0.3, r, -0.09, -0.2, 0.04), B(0.07, 0.12, 0.12, r, -0.1, 0.06, 0.04)); }
  if (s.extra) s.extra(p, g);
  if (s.scale) g.scale.setScalar(s.scale);
  return g;
}
const ROYAL = 0x24408a;
// small extras for the royal court looks
// Aeris the Wingwright wears a pair of Zephyr wings (the aura is unlit and unbaked, so bake() leaves it alone)
function wingwright(p) {
  const w = wingPair('zephyr', 2, 0x9affdc); w.L.position.set(-0.08, 0.5, -0.2); w.R.position.set(0.08, 0.5, -0.2); p.torso.add(w.L, w.R);
  wingAnim(w, 0, false, null, false); p.gw = w;
}
function ermine(p) { for (const [x, y] of [[-0.24, 0.62], [0.24, 0.62], [-0.08, 0.64], [0.1, 0.6]]) p.torso.add(B(0.04, 0.05, 0.02, INK, x, y, 0.225)); p.torso.add(B(0.04, 0.05, 0.02, INK, -0.2, -0.45, 0.225), B(0.04, 0.05, 0.02, INK, 0.16, -0.45, 0.225)); }
function plate(p) {
  const st = 0xc6ced9, W = p.W;
  p.torso.add(B(0.3 * W, 0.24, 0.04, st, 0, 0.5, 0.18), B(0.3 * W, 0.03, 0.045, GOLD, 0, 0.38, 0.18));
  for (const ar of [p.armL, p.armR]) ar.add(B(0.26, 0.14, 0.28, st, 0, 0.04, 0));
  for (const l of [p.legL, p.legR]) l.add(B(0.26 * W, 0.2, 0.06, st, 0, -0.28, 0.13), B(0.2, 0.1, 0.07, GOLD, 0, -0.28, 0.15));
}
function tamer(p) { // satchel across the body + a little songbird on the shoulder
  const t = p.torso;
  t.add(rot(B(0.06, 0.8, 0.03, 0x4a3020, 0, 0.36, 0.17), 0, 0, 0.62), B(0.24, 0.2, 0.12, 0x9a6a3a, -0.26, 0.08, 0.12), B(0.25, 0.08, 0.13, 0x7a5432, -0.26, 0.16, 0.12), B(0.06, 0.06, 0.02, GOLD, -0.26, 0.12, 0.19),
    B(0.06, 0.12, 0.06, 0xd8c070, -0.18, 0.24, 0.1));
  const bird = pivot(-0.32, 0.76, -0.02, B(0.12, 0.11, 0.16, 0x3c9ad8, 0, 0.06, 0), B(0.1, 0.06, 0.1, 0xffe0a0, 0, 0.03, 0.05), B(0.11, 0.1, 0.1, 0x3c9ad8, 0, 0.15, 0.06),
    B(0.04, 0.03, 0.05, 0xf09a30, 0, 0.14, 0.13), B(0.02, 0.03, 0.02, INK, -0.056, 0.17, 0.09), B(0.02, 0.03, 0.02, INK, 0.056, 0.17, 0.09), B(0.06, 0.03, 0.1, 0x2a6aa0, 0, 0.06, -0.12),
    B(0.03, 0.08, 0.12, 0x2a6aa0, -0.06, 0.06, -0.01), B(0.03, 0.08, 0.12, 0x2a6aa0, 0.06, 0.06, -0.01), B(0.03, 0.05, 0.03, 0xe05a3a, 0, 0.22, 0.05));
  bird.scale.setScalar(1.25); t.add(bird); fxBob(p, bird, 0.012, 5);
}
const G_SKIN = [0xe0b088, 0xc8946a, 0xf0c8a0, 0x8a5a3c], G_HAIR = [0x2a1a10, 0x5a3a1c, 0xb8622a, 0x14141c];
function guardLook(i) {
  return { shirt: 0x8a929e, pants: 0x2a2e3a, hair: G_HAIR[i], skin: G_SKIN[i], beard: i === 1 ? G_HAIR[i] : undefined, tabard: [ROYAL, GOLD], cuffs: 0x8a929e, glove: 0x4a3626, belt: 0x3a2a1c, boot: 0x2a2a30,
    epaul: 0xc6ced9, hat: ['kettle', 0xb8c0cc, GOLD], tool: ['halberd', 0x6a4a2a, GOLD] };
}
function knightLook(i) {
  return { shirt: 0xc6ced9, pants: 0x5a626e, hair: G_HAIR[i + 1], skin: G_SKIN[i + 2], wide: true, tabard: [ROYAL, GOLD], cuffs: 0xc6ced9, glove: 0x8a929e, boot: 0x8a929e, cape: i ? 0x1a2c66 : undefined,
    hat: ['plume', 0xd8dee8, GOLD, i ? 0xf4f0e6 : ROYAL], tool: ['spear', 0x6a4a2a, GOLD], shield: [ROYAL, GOLD], extra: plate };
}
const NPC = {
  elder: { shirt: 0x6a4aa0, pants: 0x4a3470, hair: 0xe8e8e8, skin: 0xe6c09a, hs: 'long', brow: 0xe8e8e8, beard: [0xf0f0f0, 1], robe: [0x6a4aa0, GOLD], collar: 0x8a6ac0, hat: ['circlet', GOLD, 0x8fd14f], cuffs: GOLD, tool: ['staff', 0x8a6a3e, 0xffe680] },
  smith: { shirt: 0x6a4a3a, pants: 0x33333a, hair: 0xb84a24, skin: 0xd8a47c, wide: true, sleeveLen: 0.18, glove: 0x3a3a40, beard: 0xb84a24, apron: 0x4a3a30, belt: 0x2a2420, hat: ['bandana', 0xb83030], tool: ['hammer', WOOD, 0x4a4a54] },
  wingwright: { shirt: 0xeaf6ff, pants: 0x5a7ab8, hair: 0xf0f4ff, skin: 0xf0d0b0, hs: 'long', brow: 0xd8e0f0, blush: true, robe: [0xbfe6f4, 0x9affdc], collar: 0xffffff, cuffs: 0x9affdc, belt: 0x5a7ab8, hat: ['circlet', 0xd8f4ff, 0x9affdc], tool: ['staff', 0xf4f0e0, 0x9affdc], extra: wingwright },
  inn: { shirt: 0x3c9a70, pants: 0xe8dcc0, hair: 0x3a2618, skin: 0xf0c8a0, hs: 'bun', blush: true, skirt: 0x3c9a70, apron: 0xf4f0e6, cuffs: 0xf4f0e6, tool: ['mug', 0x8a5a2a, 0xfff8e0] },
  stable: { shirt: 0xc8a050, pants: 0x4a66a0, hair: 0x8a6a3a, skin: 0xe0b088, hat: ['straw', 0xe0c870, 0x8a3a2a], vest: 0x4a66a0, scarf: 0xc83030, boot: 0x5a4226, tool: ['fork', WOOD] },
  trainer: { shirt: 0xf0ece0, pants: 0x2a2a30, hair: 0x1c1410, skin: 0xc8946a, hs: 'pony', sleeveLen: 0.2, wide: true, belt: 0xc83030, hat: ['bandana', 0xc83030], cuffs: 0x2a2a30, boot: 0x2a2a30, tool: ['sword', 0xb8904a] },
  v1: { shirt: 0xa8843c, pants: 0x5a6a3a, hair: 0x8a6a3a, hat: ['straw', 0xd8c070, 0x5a6a3a], vest: 0x6a5a2a, belt: 0x3a2a1c, beard: 0x8a6a3a },
  v2: { shirt: 0xe0607a, pants: 0xf0d0c0, hair: 0x2a1a10, hs: 'long', blush: true, skirt: 0xe0607a, apron: 0xfff0f0, hat: ['bandana', 0xfff0a0], tool: ['basket', 0xb88a4a, 0xe04040] },
  v3: { shirt: 0x8a8a96, pants: 0x4a4a56, hair: 0xd0d0d0, skin: 0xe0b890, hs: 'balding', brow: 0xd0d0d0, beard: [0xd8d8d8, 1], vest: 0x5a4a3a, tool: ['cane', 0x5a3a1c] },
  v4: { shirt: 0x40a0e0, pants: 0x8a5a36, hair: 0xd8a848, hs: 'spiky', blush: true, hat: ['cap', 0xe04040, 0xffffff], scarf: 0xffd040, scale: 0.72 },
  v5: { shirt: 0xd8c8a0, pants: 0x7a5a4a, hair: 0x9a5a2a, skin: 0xe8b890, hs: 'bun', blush: true, skirt: 0x8a5aa0, apron: 0xf6f0e0, hat: ['bonnet', 0xf6f0e0, 0xe0a0b0], tool: ['basket', 0xb88a4a, 0xd8a050] },
  keeper1: { shirt: 0x3f7a3a, pants: 0x5a4226, hair: 0xb8622a, skin: 0xe8c098, hat: ['hood', 0x2f5a2e], cape: 0x2f5a2e, vest: 0x6a4a2a, belt: 0x3a2a1c, scarf: 0x8fd14f, bow: 1, cuffs: 0x6a4a2a, boot: 0x4a3626 },
  keeper2: { shirt: 0xe8d8a8, pants: 0xb89858, hair: 0x1c1410, skin: 0xb8804c, hat: ['turban', 0xf4ecd0, 0x3cb8a8], veil: 0xd8c898, robe: [0xe8d8a8, 0xd8703c], belt: 0xd8703c, cape: 0xc8a868, tool: ['spear', 0x8a6a3e, 0xd8703c] },
  keeper3: { shirt: 0x24487a, pants: 0xf0f0f0, hair: 0x9a9a9a, skin: 0xe0b088, brow: 0x9a9a9a, beard: 0xe0e0e0, hat: ['captain', 0x1c3660, GOLD], buttons: GOLD, epaul: GOLD, cuffs: GOLD, belt: 0x4a2e1a, boot: 0x1c1c22, tool: ['spyglass'] },
  keeper4: { shirt: 0xc8402a, pants: 0x4a4a54, hair: 0xd8a848, skin: 0xe8b890, wide: true, beard: 0xd8a848, hat: ['goggles', 0x8d95a2, 0x9fe8f4], collar: 0xe8e0d0, pack: [0x5a6a3a, 0xc8a050], belt: 0x3a2a1c, glove: 0x3a3a40, boot: 0x3a3028, tool: ['axe', 0x8a6a3e] },
  keeper5: { shirt: 0xb8d0e4, pants: 0x6a7a9a, hair: 0x1a1a22, skin: 0xf0d0b8, hat: ['fur', 0x8a6a4a, 0xf4f0e6], collar: 0xf4f0e6, cuffs: 0xf4f0e6, robe: [0xb8d0e4, 0xf4f0e6], scarf: 0xd8503c, glove: 0x8a6a4a, boot: 0x8a6a4a, tool: ['lantern', 0, 0x9fe0ff] },
  keeper6: { shirt: 0xc87ae0, pants: 0x7a4a9a, hair: 0xf4f4ff, skin: 0xd8b0c0, hs: 'long', brow: 0xf4f4ff, eye: 0x7ae0ff, eyeGlow: 0.8, robe: [0xa85ac8, 0x7ae0ff], collar: 0x6a3a9a, cuffs: 0x7ae0ff, hat: ['circlet', 0xe8d8ff, 0x7ae0ff], tool: ['staff', 0xe8d8ff, 0x7ae0ff] },
  // royal court (palace).  Royal palette: deep blue + gold
  king: { shirt: 0xa81e2a, pants: 0x6a1420, hair: 0xe4e4ec, skin: 0xe8bc94, brow: 0xe4e4ec, beard: [0xf0f0f4, 1], robe: [0xa81e2a, 0xf4f0e6], collar: 0xf4f0e6, cuffs: 0xf4f0e6, belt: GOLD,
    cape: 0x8a1622, capeLen: 1.22, capeTrim: 0xf4f0e6, hat: ['crown', GOLD, 0xe03040], tool: ['sceptre', GOLD, 0x3cb8ff], boot: 0x4a1a1a, extra: ermine },
  queen: { shirt: ROYAL, pants: ROYAL, hair: 0x6a3a1c, skin: 0xf0c8a0, hs: 'long', blush: true, gown: [ROYAL, GOLD], collar: 0xf4f0e6, cuffs: GOLD, cape: 0x1a2c66, capeLen: 1.1, capeTrim: GOLD,
    hat: ['tiara', GOLD, 0xe03040], extra: (p) => p.torso.add(B(0.18, 0.06, 0.03, GOLD, 0, 0.5, 0.165), B(0.06, 0.06, 0.03, 0xe03040, 0, 0.47, 0.18, 0.6)) },
  princess: { shirt: 0xf08ab8, pants: 0xf08ab8, hair: 0xf0c860, skin: 0xf6d4b4, hs: 'long', blush: true, gown: [0xf08ab8, 0xfff0f6], cuffs: 0xfff0f6, sleeveLen: 0.3, hat: ['tiara', GOLD, 0x7ae0ff], scale: 0.8,
    extra: (p) => p.torso.add(B(0.2, 0.08, 0.03, 0xfff0f6, 0, 0.56, 0.165), rot(B(0.12, 0.1, 0.04, 0xe05a8a, 0, 0.06, 0.24), 0, 0, PI / 4)) },
  captain: { shirt: 0x8a929e, pants: 0x2a2e3a, hair: 0x5a3a1c, skin: 0xd8a47c, wide: true, beard: 0x5a3a1c, tabard: [ROYAL, GOLD], epaul: GOLD, cuffs: 0xc6ced9, glove: 0x5a626e, boot: 0x2a2a30,
    cape: ROYAL, capeTrim: GOLD, belt: 0x3a2a1c, hat: ['plume', 0xc6ced9, GOLD, GOLD], tool: ['sword', 0xd8dee8], shield: [ROYAL, GOLD], extra: plate },
  mage: { shirt: 0x2a2470, pants: 0x1c1850, hair: 0xb8b8c8, skin: 0xe6c09a, brow: 0xd8d8e0, beard: [0xe0e0e8, 1], robe: [0x2a2470, GOLD], collar: 0x3a3490, cuffs: GOLD,
    hat: ['wizard', 0x2a2470, GOLD], tool: ['staff', 0x5a3a8a, 0x7ad0ff], extra: (p) => p.torso.add(B(0.06, 0.06, 0.02, 0xfff0a0, -0.16, 0.18, 0.165, 0.8), B(0.06, 0.06, 0.02, 0xfff0a0, 0.14, 0.42, 0.165, 0.8), B(0.05, 0.05, 0.02, 0xfff0a0, -0.12, -0.3, 0.205, 0.8)) },
  cook: { shirt: 0xf6f2ea, pants: 0x3a3a44, hair: 0x2a1a10, skin: 0xe0a880, wide: true, sleeveLen: 0.3, apron: 0xffffff, scarf: 0xc83030, belt: 0x3a2a1c, hat: ['chef', 0xffffff, 0xe8e0d0], tool: ['ladle', 0x8a6a3e], blush: true,
    extra: (p) => p.head.add(B(0.2, 0.05, 0.03, 0x2a1a10, 0, 0.14, 0.232)) },
  maid: { shirt: 0x24305a, pants: 0x1c2444, hair: 0x7a3a1c, skin: 0xf0c8a0, hs: 'bun', blush: true, skirt: 0x24305a, apron: 0xffffff, collar: 0xffffff, cuffs: 0xffffff, hat: ['maid', 0xffffff, 0x24305a], tool: ['duster', 0x5a3a1c, 0xf4d0e0] },
  petkeeper: { shirt: 0x6a9a48, pants: 0x5a4a32, hair: 0xb8622a, skin: 0xd8a47c, hs: 'pony', vest: 0x7a5432, belt: 0x4a3020, glove: 0x7a5432, cuffs: 0x4a3020, boot: 0x4a3020, scarf: 0xe8a040,
    hat: ['ranger', 0x7a5a3a, 0x3c8a6a], tool: ['crook', 0x8a6a3e, 0x8fd14f], extra: tamer },
  guardN: guardLook(0), guardS: guardLook(1), guardE: guardLook(2), guardW: guardLook(3), knight1: knightLook(0), knight2: knightLook(1),
  keeper7: { shirt: 0x4a2a22, pants: 0x2a2222, hair: 0xe8562a, skin: 0xa8704c, wide: true, hs: 'spiky', sleeveLen: 0.18, beard: 0xe8562a, apron: 0x2a2424, belt: 0xff7a2c, glove: 0x6a3020, hat: ['goggles', 0x4a4a54, 0xff9a3c], epaul: 0x5a626e, boot: 0x1c1818, tool: ['hammer', 0x2a2424, 0xff7a2c] },
};
const M_HATC = [0xe0c870, 0x2f5a2e, 0xf4ecd0, 0xc83030, 0x8a6a4a, 0xe8eef4, 0x6a3a9a, 0x4a4a54];
const M_HAT = ['straw', 'hood', 'turban', 'bandana', 'fur', 'fur', 'wizard', 'goggles'], S_HAT = ['cap', 'hood', 'bandana', 'cap', 'helm', 'hood', 'hood', 'helm'];
const SKINS = [0xf0c8a0, 0xe0b088, 0xc8946a, 0xa8704c, 0xf0d8c0, 0x8a5a3c], HAIRS = [0x5a3a1c, 0x2a1a10, 0xb8622a, 0xd8a848, 0x8a8a8a, 0x14141c, 0x8a4a2a, 0xe8e0d0];
function merchantLook(i) {
  const z = ZP[i % 8];
  return { shirt: z[0], pants: shade(z[1], 0.8), hair: HAIRS[(i * 3 + 1) % 8], skin: SKINS[(i * 2 + 1) % 6], wide: i === 4 || i === 7, hs: i % 3 === 2 ? 'bun' : 'short', blush: i % 3 === 2,
    hat: [M_HAT[i % 8], M_HATC[i % 8], z[2]],
    apron: i % 2 ? 0x8a5a36 : 0xe8dcc0, pack: [i % 2 ? 0x6a5a3a : 0x8a5a36, z[2]], belt: 0x3a2a1c, scarf: i === 5 || i === 4 ? z[2] : undefined, beard: i % 4 === 1 ? HAIRS[(i * 3 + 1) % 8] : undefined,
    collar: i === 5 ? 0xf4f0e6 : undefined, cuffs: z[2], tool: i % 2 ? ['lantern', 0, i === 7 ? 0xff9a3c : 0xffd060] : undefined };
}
function scoutLook(i) {
  const z = ZP[i % 8];
  return { shirt: shade(z[0], 0.8), pants: shade(z[1], 0.6), hair: HAIRS[(i * 5 + 2) % 8], skin: SKINS[(i * 3 + 2) % 6], hs: i % 2 ? 'pony' : 'short',
    hat: [S_HAT[i % 8], i % 8 === 4 ? 0x8d95a2 : shade(z[0], 0.6), z[2]], cape: shade(z[0], 0.6), belt: 0x3a2a1c, scarf: z[2], cuffs: 0x4a3626, vest: 0x5a4226, boot: 0x3a2a1c,
    tool: i % 2 ? ['spear', 0x8a6a3e, z[0] === 0x4a2a22 ? 0xff7a2c : z[0]] : ['spyglass'] };
}
function hashLook(key) {
  let n = 2166136261; for (let i = 0; i < key.length; i++) { n ^= key.charCodeAt(i); n = Math.imul(n, 16777619) >>> 0; }
  const pick = (a) => { n = (Math.imul(n, 1103515245) + 12345) >>> 0; return a[(n >>> 8) % a.length]; };
  const shirt = pick([0xa8843c, 0xe0607a, 0x4a8ac8, 0x6cb04a, 0x8a5aa0, 0xd8a030, 0x3c9a8a, 0xc85a3a, 0x8a8a96, 0xe8dcc0]);
  const hat = pick([null, null, null, 'straw', 'cap', 'bandana', 'hood', 'bonnet']), extra = pick([0, 1, 2, 3, 4, 5, 6, 7]);
  return { shirt, pants: pick([0x444a66, 0x5a4226, 0x4a4a56, 0x5a6a3a, 0x7a5a4a, 0x2a3a5a]), hair: pick(HAIRS), skin: pick(SKINS), hs: pick(['short', 'short', 'long', 'bun', 'pony', 'bob', 'spiky']),
    hat: hat ? [hat, pick([0xd8c070, 0xc83030, 0x3a6ac8, 0x5a6a3a, 0xf0e8d8]), pick([0xffffff, 0x3a2a1c, GOLD])] : undefined,
    apron: extra === 1 ? 0xe8dcc0 : undefined, scarf: extra === 2 || extra === 5 ? pick([0xc83030, 0xffd040, 0x3a6ac8]) : undefined, vest: extra === 3 || extra === 5 ? shade(shirt, 0.6) : undefined,
    beard: extra === 4 ? 0x6a4a2a : undefined, belt: extra > 5 ? 0x3a2a1c : undefined, skirt: extra === 7 ? shade(shirt, 0.8) : undefined, blush: extra === 7,
    tool: pick([null, null, null, ['lantern', 0, 0xffd060], ['cane', 0x5a3a1c], ['mug', 0x8a5a2a, 0xfff8e0], ['basket', 0xb88a4a, 0xd8a050]]) || undefined };
}
export function npcModel(key) {
  key = String(key ?? 'npc');
  if (HERO[key] || key === 'twinA' || key === 'twinB') { // twins / heroes standing around unarmed
    const g = heroModel(key === 'twinA' ? 'leo' : key === 'twinB' ? 'luna' : key); g.userData.parts.weapon.visible = false; if (g.userData.parts.offhand) g.userData.parts.offhand.visible = false; return g;
  }
  let m;
  const look = NPC[key] || ((m = /^merchant(\d+)$/.exec(key)) ? merchantLook(+m[1]) : (m = /^scout(\d+)$/.exec(key)) ? scoutLook(+m[1]) : hashLook(key));
  const g = dress(look);
  g.userData.npc = key;
  return bake(g);
}

// ---------------------------------------------------------------------------------------
// crops.  cropModel(kind, stage 0..3): one block footprint, origin at the soil top
// ---------------------------------------------------------------------------------------
const CROP = {
  wheat(g, st) {
    const green = st >= 3 ? 0xd8b848 : st === 2 ? 0xa8b848 : 0x6cb04a, hgt = [0.14, 0.36, 0.62, 0.8][st], pos = [[-0.3, -0.28], [0.02, -0.32], [0.3, -0.24], [-0.16, 0.0], [0.18, 0.04], [-0.32, 0.28], [0.0, 0.3], [0.32, 0.3]];
    for (let i = 0; i < (st ? 8 : 5); i++) {
      const [x, z] = pos[i], h = hgt * (0.86 + (i * 37 % 10) / 36), lean = ((i * 53 % 7) - 3) * 0.035;
      g.add(rot(B(0.06, h, 0.06, i % 2 ? green : shade(green, 0.85), x, h / 2, z), lean, 0, -lean));
      if (st >= 2) g.add(rot(B(0.11, st === 3 ? 0.24 : 0.14, 0.11, st === 3 ? 0xf0cc50 : 0xc8c860, x - lean * 0.3, h + (st === 3 ? 0.06 : 0.03), z + lean * 0.3), lean * 2, 0, -lean * 2));
      if (st === 1) g.add(rot(B(0.14, 0.04, 0.05, green, x + 0.06, h * 0.6, z), 0, i, 0.5));
    }
  },
  carrot(g, st) {
    const leaf = 0x4fa83a, n = st ? 3 : 2, pos = [[-0.24, -0.18], [0.22, -0.06], [-0.04, 0.26]];
    for (let i = 0; i < n; i++) {
      const [x, z] = pos[i], h = [0.12, 0.22, 0.34, 0.44][st];
      g.add(B(0.05, h, 0.05, leaf, x, h / 2, z));
      if (st >= 1) g.add(rot(B(0.05, h * 0.9, 0.05, shade(leaf, 0.85), x - 0.07, h * 0.42, z + 0.02), 0, 0, 0.5), rot(B(0.05, h * 0.9, 0.05, shade(leaf, 1.15), x + 0.07, h * 0.42, z - 0.02), 0, 0, -0.5), B(0.16, 0.07, 0.16, leaf, x, h, z));
      if (st >= 2) g.add(rot(B(0.05, h * 0.8, 0.05, leaf, x, h * 0.4, z + 0.08), 0.5), rot(B(0.05, h * 0.8, 0.05, shade(leaf, 0.85), x, h * 0.4, z - 0.08), -0.5), B(st === 3 ? 0.17 : 0.11, st === 3 ? 0.1 : 0.05, st === 3 ? 0.17 : 0.11, 0xf08a2c, x, st === 3 ? 0.04 : 0.02, z));
      if (st === 3) g.add(B(0.19, 0.03, 0.19, 0xd86a1c, x, 0.03, z));
    }
  },
  pumpkin(g, st) {
    const vine = 0x3f8a3a, leaf = 0x4fa83a;
    if (st === 0) { g.add(B(0.05, 0.12, 0.05, vine, 0, 0.06, 0), B(0.14, 0.03, 0.08, leaf, -0.06, 0.13, 0), B(0.14, 0.03, 0.08, leaf, 0.06, 0.13, 0)); return; }
    g.add(B(0.7, 0.05, 0.06, vine, 0, 0.03, 0.26), B(0.06, 0.05, 0.6, vine, -0.32, 0.03, 0), B(0.26, 0.03, 0.22, leaf, -0.3, 0.1, -0.26), B(0.22, 0.03, 0.26, leaf, 0.3, 0.08, 0.3), B(0.05, 0.08, 0.05, vine, -0.3, 0.06, -0.26));
    if (st >= 2) g.add(B(0.24, 0.03, 0.2, shade(leaf, 0.85), -0.28, 0.12, 0.3), B(0.2, 0.03, 0.22, shade(leaf, 1.1), 0.34, 0.07, -0.24));
    if (st === 2) g.add(B(0.26, 0.2, 0.26, 0x8ab040, 0.06, 0.1, -0.02), B(0.2, 0.22, 0.2, 0x9ac048, 0.06, 0.11, -0.02), B(0.05, 0.07, 0.05, vine, 0.06, 0.24, -0.02), B(0.1, 0.03, 0.1, 0xf2d040, -0.1, 0.1, 0.3));
    if (st === 3) g.add(B(0.52, 0.36, 0.46, 0xf08a2c, 0.06, 0.18, -0.02), B(0.42, 0.4, 0.52, 0xe87a20, 0.06, 0.2, -0.02), B(0.3, 0.42, 0.4, 0xf89a3c, 0.06, 0.21, -0.02), B(0.07, 0.12, 0.07, vine, 0.06, 0.46, -0.02), B(0.12, 0.03, 0.12, 0xf2d040, -0.14, 0.12, 0.32));
  },
  starfruit(g, st) {
    const leaf = 0x3a9a8a, dark = 0x2a7a72, star = 0xffe680;
    g.add(B(0.07, [0.12, 0.3, 0.46, 0.56][st], 0.07, 0x6a5a8a, 0, [0.06, 0.15, 0.23, 0.28][st], 0));
    if (st === 0) { g.add(B(0.14, 0.03, 0.08, leaf, -0.06, 0.13, 0), B(0.14, 0.03, 0.08, leaf, 0.06, 0.13, 0)); return; }
    const top = [0, 0.3, 0.46, 0.56][st], w = [0, 0.3, 0.46, 0.56][st];
    g.add(B(w, w * 0.55, w, leaf, 0, top - 0.02, 0), B(w * 0.7, w * 0.4, w * 0.7, shade(leaf, 1.15), 0.02, top + w * 0.3, -0.02), B(w * 0.5, w * 0.36, w * 0.5, dark, -w * 0.45, top - 0.1, w * 0.3), B(w * 0.46, w * 0.32, w * 0.46, dark, w * 0.45, top - 0.06, -w * 0.3));
    if (st === 2) g.add(B(0.08, 0.08, 0.08, 0xd8f0c0, 0.2, top + 0.06, 0.2), B(0.08, 0.08, 0.08, 0xd8f0c0, -0.2, top + 0.14, 0.1), B(0.08, 0.08, 0.08, 0xd8f0c0, 0.04, top + 0.3, -0.16));
    if (st === 3) {
      const fruit = (x, y, z, s) => g.add(B(0.16 * s, 0.07 * s, 0.07 * s, star, x, y, z, 0.9), B(0.07 * s, 0.16 * s, 0.07 * s, star, x, y, z, 0.9), B(0.07 * s, 0.07 * s, 0.16 * s, star, x, y, z, 0.9));
      fruit(0.28, top + 0.02, 0.26, 1); fruit(-0.28, top + 0.12, 0.14, 1); fruit(0.06, top + 0.4, -0.18, 1); fruit(-0.1, top - 0.04, -0.32, 0.9); fruit(0.3, top + 0.2, -0.2, 0.8);
      const sp = pivot(0, top + 0.62, 0, rot(B(0.07, 0.07, 0.07, 0xffffff, 0, 0, 0, 1), 0.6, 0.6)); g.add(sp); g.userData.sparkle = sp;
    }
  },
};
export function cropModel(kind, stage) {
  const g = new THREE.Group(), st = clamp(Math.round(stage || 0), 0, 3), k = CROP[kind] ? kind : 'wheat';
  CROP[k](g, st);
  const sp = g.userData.sparkle;
  g.userData.kind = k; g.userData.stage = st;
  g.userData.anim = sp ? (t) => { sp.position.y = sp.userData.y0 + S(t * 3) * 0.05; sp.rotation.y = t * 2; } : () => {};
  if (sp) sp.userData.y0 = sp.position.y;
  return bake(g);
}

// ---------------------------------------------------------------------------------------
// companion pets.  petModel(kind, stage 0..2) -> group facing +Z, origin on the ground.
//   Heights about 0.45 / 0.7 / 1.0 blocks (fliers include their hover gap).  Drive it with
//   animatePet(g, t, moving, act, opts).  userData.{ kind, stage, fly, h, parts }
// ---------------------------------------------------------------------------------------
const PET_H = [0.45, 0.7, 1.0];
// big glossy pet eyes: dark eye + white glint
function petEyes(o, x, y, z, s, col = INK) {
  o.add(B(s, s * 1.15, 0.03, col, -x, y, z), B(s, s * 1.15, 0.03, col, x, y, z),
    B(s * 0.42, s * 0.42, 0.02, 0xffffff, -x + s * 0.18, y + s * 0.24, z + 0.02, 0.3), B(s * 0.42, s * 0.42, 0.02, 0xffffff, x + s * 0.18, y + s * 0.24, z + 0.02, 0.3));
}
function petLeg(x, z, h, w, c, foot) {
  const l = pivot(x, h, z, B(w, h, w, c, 0, -h / 2, 0));
  if (foot != null) l.add(B(w + 0.02, 0.05, w + 0.05, foot, 0, -h + 0.025, 0.02));
  return l;
}
// parts: b body pivot, head, tail, tail2, legs, legAx, wingL, wingR, wingRest, flap, spark, glows, orbit, bub, mode, walk, wag, fly, y0
function petParts(o) { return { legs: [], legAx: 'x', glows: [], wag: 0.3, walk: 14, mode: 'pounce', wingRest: 0, flap: 0.5, y0: 0, ...o }; }
const PET = {
  pebble(st) { // stone-shelled armadillo pup (earth)
    const sh = 0x9a9286, sh2 = 0x7e776c, top = 0xb4ad9f, belly = 0xe6c8a0, skin = 0xd8a888, moss = 0x6cb04a, gem = 0x8fd14f, b = pivot(0, 0, 0);
    const legs = [petLeg(-0.16, 0.17, 0.13, 0.11, shade(skin, 0.85), 0x5a4a3a), petLeg(0.16, 0.17, 0.13, 0.11, shade(skin, 0.85), 0x5a4a3a), petLeg(-0.16, -0.17, 0.13, 0.11, shade(skin, 0.85), 0x5a4a3a), petLeg(0.16, -0.17, 0.13, 0.11, shade(skin, 0.85), 0x5a4a3a)];
    b.add(...legs, B(0.4, 0.12, 0.56, belly, 0, 0.18, 0));
    const hh = [0.22, 0.3, 0.33, 0.3, 0.21];
    for (let i = 0; i < 5; i++) {
      const z = 0.27 - i * 0.135, h = hh[i];
      b.add(B(0.52, h, 0.14, i % 2 ? sh2 : sh, 0, 0.13 + h / 2, z), B(0.4, 0.04, 0.12, top, 0, 0.15 + h, z));
      if (st === 2 && i < 4) b.add(B(0.53, h - 0.06, 0.02, gem, 0, 0.13 + h / 2, z - 0.07, 0.7));
    }
    b.add(B(0.18, 0.04, 0.16, moss, -0.1, 0.49, -0.02), B(0.1, 0.04, 0.1, shade(moss, 1.2), 0.12, 0.46, 0.14), B(0.08, 0.03, 0.08, shade(moss, 0.8), 0.06, 0.5, -0.12));
    if (st >= 1) b.add(B(0.08, 0.06, 0.08, sh2, 0.14, 0.5, -0.06), B(0.07, 0.05, 0.07, sh, -0.16, 0.45, 0.16));
    if (st === 2) {
      b.add(rot(B(0.08, 0.2, 0.08, gem, 0.02, 0.56, -0.04, 0.9), 0.2, 0.4, 0.2), rot(B(0.06, 0.14, 0.06, gem, -0.1, 0.53, 0.04, 0.9), -0.3, 0.3, -0.4), rot(B(0.06, 0.13, 0.06, gem, 0.12, 0.52, 0.08, 0.9), 0.3, 0, 0.5),
        B(0.42, 0.04, 0.46, GOLD, 0, 0.13, 0));
    }
    const head = pivot(0, 0.25, 0.34, B(0.26, 0.22, 0.2, skin, 0, 0, 0.06), B(0.14, 0.1, 0.14, skin, 0, -0.04, 0.22), B(0.07, 0.05, 0.03, 0x4a3a3a, 0, -0.02, 0.295),
      B(0.3, 0.07, 0.2, sh, 0, 0.12, 0.04), B(0.2, 0.04, 0.1, top, 0, 0.16, 0.04), rot(B(0.08, 0.12, 0.04, skin, -0.12, 0.15, -0.02), 0, 0, 0.3), rot(B(0.08, 0.12, 0.04, skin, 0.12, 0.15, -0.02), 0, 0, -0.3),
      B(0.05, 0.07, 0.02, 0xe89a9a, -0.12, 0.15, 0.0), B(0.05, 0.07, 0.02, 0xe89a9a, 0.12, 0.15, 0.0), B(0.05, 0.03, 0.02, 0xf2a0a0, -0.1, -0.05, 0.161), B(0.05, 0.03, 0.02, 0xf2a0a0, 0.1, -0.05, 0.161));
    petEyes(head, 0.07, 0.03, 0.161, 0.06);
    if (st === 2) head.add(B(0.07, 0.07, 0.03, gem, 0, 0.12, 0.15, 1));
    const tail = pivot(0, 0.19, -0.33, B(0.12, 0.1, 0.14, sh2, 0, 0, -0.06), B(0.08, 0.07, 0.12, sh, 0, -0.02, -0.18), B(0.05, 0.05, 0.08, sh2, 0, -0.03, -0.27));
    b.add(head, tail);
    return { b, h: 0.55, P: petParts({ head, tail, legs, wag: 0.35, walk: 15 }) };
  },
  skyclaw(st) { // griffin chick: feathered front, tawny hind, stubby wings
    const fur = 0xd8a058, dark = 0xb07a3a, fea = 0xf6efe0, beak = 0xf2c230, tal = 0xe8b040, wing = 0xe0cfb0, sky = 0x7ad0ff, b = pivot(0, 0, 0);
    const legs = [petLeg(-0.1, 0.14, 0.2, 0.08, tal, shade(tal, 0.8)), petLeg(0.1, 0.14, 0.2, 0.08, tal, shade(tal, 0.8)), petLeg(-0.11, -0.16, 0.2, 0.1, fur, dark), petLeg(0.11, -0.16, 0.2, 0.1, fur, dark)];
    b.add(...legs, B(0.34, 0.28, 0.5, fur, 0, 0.33, 0), B(0.3, 0.06, 0.4, shade(fur, 1.15), 0, 0.2, 0), B(0.34, 0.3, 0.14, fea, 0, 0.37, 0.22), B(0.24, 0.1, 0.06, fea, 0, 0.24, 0.27));
    const head = pivot(0, 0.52, 0.24, B(0.36, 0.32, 0.32, fea, 0, 0.12, 0.04), B(0.12, 0.1, 0.12, beak, 0, 0.06, 0.24), B(0.08, 0.06, 0.06, shade(beak, 0.75), 0, 0.01, 0.3),
      B(0.08, 0.05, 0.03, 0xc8a070, -0.1, 0.25, 0.205), B(0.08, 0.05, 0.03, 0xc8a070, 0.1, 0.25, 0.205), B(0.06, 0.04, 0.02, 0xf2a0a0, -0.14, 0.06, 0.205), B(0.06, 0.04, 0.02, 0xf2a0a0, 0.14, 0.06, 0.205),
      rot(B(0.05, 0.14, 0.05, fea, -0.06, 0.32, -0.06), -0.5, 0, 0.3), rot(B(0.05, 0.16, 0.05, fea, 0.04, 0.33, -0.08), -0.6, 0, -0.2));
    petEyes(head, 0.09, 0.15, 0.205, 0.075);
    const mkW = (s) => {
      const L = [0.26, 0.32, 0.42][st], w = pivot(s * 0.17, 0.44, 0.06, B(0.05, 0.18, L, wing, s * 0.01, -0.03, -L / 2 + 0.04), B(0.05, 0.1, L * 0.6, shade(wing, 0.88), s * 0.01, -0.14, -L * 0.55));
      if (st === 2) w.add(B(0.055, 0.08, 0.12, sky, s * 0.012, -0.12, -L + 0.02, 0.8));
      return w;
    };
    const wingL = mkW(-1), wingR = mkW(1);
    const tail = pivot(0, 0.4, -0.25, rot(B(0.06, 0.06, 0.28, fur, 0, 0.05, -0.12), 0.5), B(0.12, 0.12, 0.12, st === 2 ? GOLD : dark, 0, 0.13, -0.26));
    if (st === 2) {
      head.add(rot(B(0.05, 0.2, 0.06, GOLD, 0, 0.36, -0.12), -0.7), rot(B(0.04, 0.16, 0.05, sky, -0.07, 0.32, -0.12, 0.7), -0.8, 0, 0.3), rot(B(0.04, 0.16, 0.05, sky, 0.07, 0.32, -0.12, 0.7), -0.8, 0, -0.3));
      b.add(B(0.36, 0.05, 0.16, GOLD, 0, 0.5, 0.2), B(0.06, 0.06, 0.03, sky, 0, 0.47, 0.29, 0.9));
      tail.add(rot(B(0.04, 0.14, 0.04, sky, 0, 0.22, -0.3, 0.8), -0.4));
    }
    b.add(head, wingL, wingR, tail);
    return { b, h: 0.86, P: petParts({ head, tail, legs, wingL, wingR, flap: 0.25, wag: 0.25, walk: 13 }) };
  },
  cinder(st) { // ember fox with a flame-tipped tail
    const c = 0xe8642c, dark = 0xb8441c, cr = 0xfff0d8, paw = 0x3a2420, f1 = 0xff9a28, f2 = 0xffd050, f3 = 0xfff6c0, b = pivot(0, 0, 0);
    const legs = [petLeg(-0.09, 0.15, 0.2, 0.09, dark, paw), petLeg(0.09, 0.15, 0.2, 0.09, dark, paw), petLeg(-0.09, -0.15, 0.2, 0.09, dark, paw), petLeg(0.09, -0.15, 0.2, 0.09, dark, paw)];
    b.add(...legs, B(0.26, 0.22, 0.46, c, 0, 0.3, 0), B(0.22, 0.18, 0.1, cr, 0, 0.31, 0.21), B(0.2, 0.04, 0.36, cr, 0, 0.19, 0));
    const head = pivot(0, 0.43, 0.23, B(0.3, 0.25, 0.26, c, 0, 0.06, 0.04), B(0.14, 0.1, 0.14, cr, 0, -0.02, 0.22), B(0.06, 0.04, 0.03, INK, 0, 0.02, 0.29),
      B(0.08, 0.08, 0.06, cr, -0.14, -0.02, 0.12), B(0.08, 0.08, 0.06, cr, 0.14, -0.02, 0.12),
      rot(B(0.1, 0.18, 0.05, c, -0.1, 0.26, 0.0), 0, 0, 0.15), rot(B(0.1, 0.18, 0.05, c, 0.1, 0.26, 0.0), 0, 0, -0.15),
      rot(B(0.1, 0.06, 0.055, paw, -0.115, 0.36, 0.0), 0, 0, 0.15), rot(B(0.1, 0.06, 0.055, paw, 0.115, 0.36, 0.0), 0, 0, -0.15),
      B(0.05, 0.1, 0.02, 0xffc0a0, -0.1, 0.25, 0.03), B(0.05, 0.1, 0.02, 0xffc0a0, 0.1, 0.25, 0.03),
      B(0.05, 0.03, 0.02, f2, -0.13, 0.04, 0.171, 0.8), B(0.05, 0.03, 0.02, f2, 0.13, 0.04, 0.171, 0.8));
    petEyes(head, 0.075, 0.08, 0.171, 0.065);
    const ts = [0.8, 0.95, 1.15][st];
    const tail = pivot(0, 0.36, -0.22, rot(B(0.14 * ts, 0.14 * ts, 0.22, c, 0, 0.04, -0.1), -0.5), B(0.2 * ts, 0.2 * ts, 0.18 * ts, f1, 0, 0.13, -0.24, 0.6),
      B(0.14 * ts, 0.18 * ts, 0.14 * ts, f2, 0, 0.13 + 0.15 * ts, -0.28, 0.9), B(0.07, 0.1, 0.07, f3, 0, 0.13 + 0.28 * ts, -0.3, 1));
    if (st >= 1) b.add(B(0.06, 0.03, 0.2, f1, 0, 0.42, -0.06, 0.7), B(0.04, 0.03, 0.03, f2, 0, 0.415, 0.12, 0.7));
    if (st === 2) {
      tail.add(glow(0.3, 0.42, 0.3, 0xffa030, 0, 0.3, -0.26, 0.25), rot(B(0.08, 0.14, 0.08, f2, 0.1, 0.2, -0.32, 0.9), 0, 0, -0.5), rot(B(0.08, 0.14, 0.08, f2, -0.1, 0.2, -0.32, 0.9), 0, 0, 0.5));
      head.add(B(0.06, 0.12, 0.06, f2, 0, 0.24, 0.08, 0.9), B(0.04, 0.08, 0.04, f3, 0, 0.32, 0.08, 1));
      b.add(B(0.32, 0.14, 0.12, f1, 0, 0.42, 0.17, 0.6), B(0.24, 0.1, 0.1, f2, 0, 0.48, 0.13, 0.85));
      for (const l of legs) l.add(B(0.095, 0.04, 0.095, f1, 0, -0.08, 0, 0.7));
    }
    b.add(head, tail);
    return { b, h: 0.8, P: petParts({ head, tail, legs, glows: [tail], wag: 0.35, walk: 16 }) };
  },
  fizzle(st) { // fire salamander with a spark crest
    const c = 0xd8402a, bl = 0xffc860, sp = 0xffd040, cr = 0xffa020, b = pivot(0, 0, 0), y = 0.2;
    const legs = [];
    for (const [sx, sz] of QL) {
      const l = pivot(sx * 0.15, y - 0.02, sz * 0.15, B(0.14, 0.07, 0.08, c, sx * 0.07, 0, 0), B(0.08, 0.16, 0.08, shade(c, 0.85), sx * 0.13, -0.07, 0), B(0.12, 0.03, 0.12, bl, sx * 0.14, -0.15, 0.02));
      legs.push(l);
    }
    b.add(...legs, B(0.3, 0.16, 0.5, c, 0, y, 0), B(0.26, 0.04, 0.44, bl, 0, y - 0.09, 0));
    for (const [x, z] of [[-0.09, 0.12], [0.08, -0.04], [-0.06, -0.17], [0.1, 0.18]]) b.add(B(0.07, 0.02, 0.07, sp, x, y + 0.085, z));
    const n = [3, 4, 6][st], ch = [0.07, 0.1, 0.14][st];
    for (let i = 0; i < n; i++) { const z = 0.18 - i * (0.4 / n), hh = ch * (1 - Math.abs(i - n / 2) / n * 0.6); b.add(B(0.04, hh, 0.07, i % 2 ? sp : cr, 0, y + 0.08 + hh / 2, z, 0.8)); }
    const jaw = pivot(0, -0.03, 0.02, B(0.28, 0.05, 0.2, bl, 0, -0.03, 0.1));
    const spark = pivot(0, -0.02, 0.3, B(0.09, 0.09, 0.09, 0xffe070, 0, 0, 0, 1), B(0.05, 0.05, 0.05, 0xffffff, 0, 0, 0.05, 1), glow(0.18, 0.18, 0.18, 0xff9a30, 0, 0, 0, 0.35));
    spark.scale.setScalar(0.001);
    const head = pivot(0, y + 0.06, 0.25, B(0.34, 0.14, 0.24, c, 0, 0.02, 0.1), B(0.1, 0.1, 0.08, c, -0.11, 0.1, 0.08), B(0.1, 0.1, 0.08, c, 0.11, 0.1, 0.08),
      B(0.2, 0.02, 0.02, shade(c, 0.45), 0, -0.02, 0.222), B(0.06, 0.04, 0.02, 0xff8a8a, -0.13, 0.0, 0.222), B(0.06, 0.04, 0.02, 0xff8a8a, 0.13, 0.0, 0.222), B(0.04, 0.12 + ch * 0.5, 0.08, cr, 0, 0.14 + ch * 0.25, 0.04, 0.8), jaw, spark);
    petEyes(head, 0.11, 0.11, 0.122, 0.07);
    if (st >= 1) head.add(rot(B(0.03, 0.1, 0.04, sp, -0.19, 0.06, 0.02, 0.7), 0, 0, 0.7), rot(B(0.03, 0.1, 0.04, sp, 0.19, 0.06, 0.02, 0.7), 0, 0, -0.7));
    if (st === 2) head.add(rot(B(0.03, 0.12, 0.04, cr, -0.2, 0.1, -0.04, 0.8), 0, 0, 0.4), rot(B(0.03, 0.12, 0.04, cr, 0.2, 0.1, -0.04, 0.8), 0, 0, -0.4), B(0.08, 0.06, 0.03, GOLD, 0, 0.1, 0.205, 0.5));
    const tail2 = pivot(0, 0, -0.2, B(0.12, 0.08, 0.2, c, 0, -0.01, -0.1), B(0.06, 0.05, 0.14, c, 0, -0.02, -0.26), B(0.05, 0.03, 0.05, sp, 0, 0.03, -0.12), B(0.03, 0.06, 0.06, cr, 0, 0.04, -0.22, 0.8));
    if (st === 2) tail2.add(B(0.08, 0.08, 0.08, 0xffe070, 0, 0, -0.35, 1), glow(0.16, 0.16, 0.16, 0xff9a30, 0, 0, -0.35, 0.3));
    const tail = pivot(0, y - 0.01, -0.24, B(0.18, 0.12, 0.22, c, 0, 0, -0.1), B(0.04, 0.06, 0.06, cr, 0, 0.08, -0.08, 0.8), tail2);
    b.add(head, tail);
    return { b, h: 0.6, P: petParts({ head, tail, tail2, legs, legAx: 'y', jaw, spark, mode: 'spit', wag: 0.3, walk: 16 }) };
  },
  nimbus(st) { // cloud owl (flier); cloud puffs are softly self-lit so they read white in shade
    const cl = 0xf4f8ff, cl2 = 0xd4e2f4, face = 0xffffff, beak = 0xf2c230, b = pivot(0, 0, 0), B = (w, h, d, c, x, y, z, e) => box(w, h, d, c, x, y, z, e ?? (c === cl || c === cl2 || c === face ? 0.22 : 0));
    b.add(B(0.42, 0.34, 0.36, cl, 0, 0.46, 0), B(0.5, 0.2, 0.28, cl2, 0, 0.42, -0.02), B(0.32, 0.14, 0.42, cl, 0, 0.38, 0), B(0.3, 0.26, 0.04, face, 0, 0.44, 0.18),
      B(0.06, 0.06, 0.08, 0x8a94a8, -0.08, 0.27, 0.08), B(0.06, 0.06, 0.08, 0x8a94a8, 0.08, 0.27, 0.08), B(0.22, 0.1, 0.16, cl2, 0, 0.36, -0.22), B(0.14, 0.08, 0.12, cl, 0, 0.32, -0.3));
    const head = pivot(0, 0.62, 0.0, B(0.46, 0.32, 0.38, cl, 0, 0.12, 0), B(0.5, 0.16, 0.3, cl2, 0, 0.06, -0.04), B(0.38, 0.22, 0.03, face, 0, 0.1, 0.19),
      B(0.15, 0.15, 0.02, 0xffd860, -0.09, 0.12, 0.2, 0.25), B(0.15, 0.15, 0.02, 0xffd860, 0.09, 0.12, 0.2, 0.25), B(0.07, 0.06, 0.06, beak, 0, 0.02, 0.21), B(0.05, 0.04, 0.05, shade(beak, 0.8), 0, -0.02, 0.22),
      rot(B(0.08, 0.16, 0.08, cl2, -0.17, 0.32, 0), 0, 0, 0.45), rot(B(0.08, 0.16, 0.08, cl2, 0.17, 0.32, 0), 0, 0, -0.45), B(0.05, 0.03, 0.02, 0xf4b0c0, -0.17, 0.03, 0.2), B(0.05, 0.03, 0.02, 0xf4b0c0, 0.17, 0.03, 0.2));
    petEyes(head, 0.09, 0.11, 0.212, 0.075);
    const mkW = (s) => {
      const k = [0.8, 0.95, 1.15][st], w = pivot(s * 0.22, 0.5, 0, B(0.3 * k, 0.07, 0.26, cl2, s * 0.15 * k, 0, -0.02), B(0.18 * k, 0.08, 0.2, cl, s * 0.32 * k, -0.02, -0.04), B(0.12, 0.08, 0.14, cl, s * 0.1, 0.03, 0.06));
      if (st === 2) w.add(B(0.1, 0.06, 0.08, 0xfff27a, s * 0.4 * k, -0.03, -0.12, 0.7));
      return w;
    };
    const wingL = mkW(-1), wingR = mkW(1);
    b.add(head, wingL, wingR);
    const P = petParts({ head, wingL, wingR, fly: true, mode: 'flap', flap: 0.45, wingRest: 0.1, y0: 0.06 });
    if (st >= 1) b.add(B(0.1, 0.05, 0.02, 0xc8dcf4, -0.06, 0.48, 0.205), B(0.1, 0.05, 0.02, 0xc8dcf4, 0.06, 0.4, 0.205));
    if (st === 2) {
      b.add(rot(B(0.04, 0.12, 0.02, 0xfff27a, -0.02, 0.45, 0.205, 1), 0, 0, -0.4), rot(B(0.04, 0.12, 0.02, 0xfff27a, 0.02, 0.37, 0.205, 1), 0, 0, -0.4));
      const orbit = pivot(0, 0.5, 0);
      for (let i = 0; i < 3; i++) { const a = i / 3 * PI * 2; orbit.add(B(0.1, 0.07, 0.08, cl2, S(a) * 0.42, 0.02 * i, C(a) * 0.42), B(0.03, 0.05, 0.03, 0x9fe0ff, S(a) * 0.42, -0.06 + 0.02 * i, C(a) * 0.42, 0.8)); }
      b.add(orbit); P.orbit = orbit;
    }
    return { b, h: 0.98, P };
  },
  shelly(st) { // tide turtle with a bubbly shell
    const sk = 0x6ad0b0, sh = 0x2a7ac8, shL = 0x5aaae8, shD = 0x1e5a9a, rim = 0xf0e0b0, bub = 0xbff4ff, b = pivot(0, 0, 0);
    const legs = [];
    for (const [sx, sz] of QL) { const l = pivot(sx * 0.2, 0.1, sz * 0.15, B(0.16, 0.08, 0.13, sk, sx * 0.06, -0.04, sz * 0.02), B(0.06, 0.04, 0.08, shade(sk, 0.85), sx * 0.14, -0.06, sz * 0.04)); legs.push(l); }
    b.add(...legs, B(0.42, 0.08, 0.48, rim, 0, 0.11, 0), B(0.54, 0.05, 0.6, st === 2 ? GOLD : shD, 0, 0.16, 0), B(0.5, 0.12, 0.56, sh, 0, 0.23, 0), B(0.42, 0.1, 0.46, sh, 0, 0.33, 0), B(0.28, 0.07, 0.32, shL, 0, 0.41, 0));
    for (const [x, z] of [[-0.14, 0.14], [0.14, 0.14], [-0.14, -0.14], [0.14, -0.14]]) b.add(B(0.13, 0.03, 0.13, shL, x, 0.385, z));
    for (const [x, z] of [[-0.25, 0.1], [0.25, 0.1], [-0.25, -0.12], [0.25, -0.12]]) b.add(B(0.02, 0.07, 0.12, shL, x, 0.24, z));
    const bp = pivot(0, 0.46, 0);
    const bs = st === 0 ? [[0.06, 0.02, 0.02, 0.08]] : st === 1 ? [[0.06, 0.02, 0.02, 0.08], [-0.08, 0.0, -0.06, 0.06]] : [[0.06, 0.04, 0.02, 0.09], [-0.09, 0.0, -0.07, 0.07], [0.0, 0.1, -0.02, 0.05], [-0.04, 0.0, 0.12, 0.05]];
    for (const [x, yy, z, s] of bs) bp.add(B(s, s, s, bub, x, yy, z, 0.45), B(s * 0.35, s * 0.35, 0.02, 0xffffff, x + s * 0.2, yy + s * 0.2, z + s / 2, 0.6));
    if (st === 2) bp.add(B(0.1, 0.1, 0.1, 0xfff4f8, 0, -0.01, -0.14, 0.9), glow(0.16, 0.16, 0.16, 0xbff4ff, 0, -0.01, -0.14, 0.35), rot(B(0.04, 0.12, 0.04, 0xff8aa8, 0.16, -0.04, -0.12), 0, 0, -0.4), rot(B(0.04, 0.09, 0.04, 0xff8aa8, 0.2, -0.06, -0.06), 0, 0, -0.8), rot(B(0.04, 0.1, 0.04, 0xff8aa8, -0.17, -0.05, 0.1), 0, 0, 0.5));
    const spark = pivot(0, 0.0, 0.26, B(0.08, 0.08, 0.1, 0x8ae0ff, 0, 0, 0, 0.8), B(0.05, 0.05, 0.05, 0xffffff, 0, 0.02, 0.06, 0.8), glow(0.16, 0.16, 0.16, 0x3cb8ff, 0, 0, 0, 0.3));
    spark.scale.setScalar(0.001);
    const head = pivot(0, 0.22, 0.3, B(0.22, 0.2, 0.22, sk, 0, 0.04, 0.08), B(0.16, 0.06, 0.06, sk, 0, -0.02, 0.0), B(0.1, 0.02, 0.02, shade(sk, 0.5), 0, -0.01, 0.192),
      B(0.05, 0.03, 0.02, 0xf2a0b0, -0.08, 0.0, 0.191), B(0.05, 0.03, 0.02, 0xf2a0b0, 0.08, 0.0, 0.191), spark);
    if (st >= 1) head.add(B(0.18, 0.04, 0.12, shL, 0, 0.15, 0.08));
    petEyes(head, 0.065, 0.08, 0.191, 0.06);
    const tail = pivot(0, 0.14, -0.3, B(0.08, 0.06, 0.1, sk, 0, 0, -0.04));
    b.add(head, tail, bp);
    const P = petParts({ head, tail, legs, legAx: 'y', spark, bub: bp, mode: 'spit', wag: 0.2, walk: 8 });
    return { b, h: 0.6, P };
  },
  glint(st) { // crystal moth / prism sprite (flier)
    const bd = 0xf4eeff, fz = 0xe0d0ff, gem = 0xe07cff, wc = [0xff9ad8, 0x8ff0ff, 0xc8a0ff, 0xfff0a0], b = pivot(0, 0, 0);
    b.add(B(0.2, 0.2, 0.2, fz, 0, 0.5, 0), B(0.16, 0.16, 0.24, bd, 0, 0.46, -0.2), B(0.1, 0.1, 0.1, fz, 0, 0.44, -0.36), B(0.24, 0.08, 0.04, shade(fz, 0.9), 0, 0.46, -0.2),
      B(0.28, 0.08, 0.26, 0xffffff, 0, 0.6, 0.02));
    const head = pivot(0, 0.63, 0.08, B(0.24, 0.22, 0.22, bd, 0, 0.08, 0.04), B(0.05, 0.03, 0.02, 0xf4a0d0, -0.08, 0.02, 0.151), B(0.05, 0.03, 0.02, 0xf4a0d0, 0.08, 0.02, 0.151),
      rot(B(0.03, 0.22, 0.03, fz, -0.07, 0.28, 0.02), 0.3, 0, 0.35), rot(B(0.03, 0.22, 0.03, fz, 0.07, 0.28, 0.02), 0.3, 0, -0.35),
      B(0.1, 0.1, 0.03, gem, -0.13, 0.38, 0.06, 0.8), B(0.1, 0.1, 0.03, gem, 0.13, 0.38, 0.06, 0.8));
    petEyes(head, 0.065, 0.08, 0.151, 0.08);
    const k = [0.75, 0.95, 1.15][st];
    const mkW = (s) => {
      const w = pivot(s * 0.09, 0.54, 0, B(0.4 * k, 0.03, 0.26 * k, wc[0], s * 0.22 * k, 0.04, 0.06, 0.45), B(0.28 * k, 0.03, 0.2 * k, wc[1], s * 0.16 * k, -0.02, -0.16 * k, 0.45),
        B(0.12 * k, 0.035, 0.1 * k, wc[3], s * 0.3 * k, 0.045, 0.06, 0.6), B(0.4 * k, 0.035, 0.03, 0xffffff, s * 0.22 * k, 0.05, 0.06 + 0.13 * k, 0.3));
      if (st >= 1) w.add(B(0.16 * k, 0.035, 0.12 * k, wc[2], s * 0.24 * k, -0.015, -0.2 * k, 0.6));
      if (st === 2) w.add(B(0.06, 0.03, 0.22, wc[1], s * 0.12, -0.03, -0.34 * k, 0.8), B(0.07, 0.04, 0.07, 0xffffff, s * 0.42 * k, 0.05, 0.06, 1));
      return w;
    };
    const wingL = mkW(-1), wingR = mkW(1);
    b.add(head, wingL, wingR);
    const P = petParts({ head, wingL, wingR, fly: true, mode: 'glow', flap: 0.55, wingRest: 0.35, y0: 0.08 });
    const core = pivot(0, 0.5, 0.11, B(0.08, 0.08, 0.04, gem, 0, 0, 0, 1));
    if (st === 2) core.add(glow(0.16, 0.16, 0.12, gem, 0, 0, 0, 0.3), rot(B(0.06, 0.06, 0.06, 0xffffff, 0, 0, 0.02, 1), PI / 4, PI / 4));
    b.add(core); P.glows.push(core);
    if (st === 2) {
      const orbit = pivot(0, 0.5, 0);
      for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; orbit.add(rot(B(0.05, 0.05, 0.05, wc[i], S(a) * 0.36, (i % 2) * 0.12 - 0.06, C(a) * 0.36, 1), PI / 4, PI / 4)); }
      b.add(orbit); P.orbit = orbit;
    }
    return { b, h: 0.98, P };
  },
  sleet(st) { // frost wolf cub
    const c = 0xeaf4ff, mk = 0x7096c8, wh = 0xffffff, ice = 0x9fe0ff, b = pivot(0, 0, 0);
    const legs = [petLeg(-0.1, 0.15, 0.21, 0.1, c, wh), petLeg(0.1, 0.15, 0.21, 0.1, c, wh), petLeg(-0.1, -0.15, 0.21, 0.1, c, wh), petLeg(0.1, -0.15, 0.21, 0.1, c, wh)];
    for (const l of legs) l.add(B(0.13, 0.07, 0.15, wh, 0, -0.17, 0.02));
    b.add(...legs, B(0.3, 0.24, 0.48, c, 0, 0.32, 0), B(0.24, 0.04, 0.34, mk, 0, 0.45, -0.04), B(0.36, 0.24, 0.14, wh, 0, 0.36, 0.2));
    const head = pivot(0, 0.46, 0.25, B(0.3, 0.26, 0.26, c, 0, 0.06, 0.04), B(0.15, 0.1, 0.14, wh, 0, -0.01, 0.22), B(0.07, 0.05, 0.03, INK, 0, 0.03, 0.295),
      B(0.14, 0.05, 0.03, mk, 0, 0.17, 0.172), B(0.09, 0.08, 0.06, wh, -0.14, -0.02, 0.12), B(0.09, 0.08, 0.06, wh, 0.14, -0.02, 0.12),
      rot(B(0.1, 0.14, 0.06, mk, -0.1, 0.25, -0.01), 0, 0, 0.2), rot(B(0.1, 0.14, 0.06, mk, 0.1, 0.25, -0.01), 0, 0, -0.2), B(0.05, 0.08, 0.02, 0xf0c8d8, -0.1, 0.24, 0.025), B(0.05, 0.08, 0.02, 0xf0c8d8, 0.1, 0.24, 0.025));
    petEyes(head, 0.075, 0.08, 0.171, 0.065, st === 2 ? 0x1c4a8a : 0x24304a);
    const n = [1, 3, 5][st];
    for (let i = 0; i < n; i++) { const z = 0.16 - i * 0.08, hh = 0.1 + (i % 2) * 0.04 + st * 0.02; b.add(rot(B(0.05, hh, 0.05, ice, (i % 2 ? 0.05 : -0.05) * (i ? 1 : 0), 0.46 + hh / 2, z, 0.6), -0.4, 0, (i % 2 ? -0.2 : 0.2) * (i ? 1 : 0))); }
    const tail = pivot(0, 0.4, -0.24, rot(B(0.15, 0.15, 0.26, c, 0, 0.06, -0.11), -0.6), rot(B(0.13, 0.13, 0.12, st === 2 ? ice : wh, 0, 0.17, -0.22, st === 2 ? 0.7 : 0), -0.6));
    if (st >= 1) head.add(B(0.05, 0.08, 0.05, ice, 0, 0.22, 0.12, 0.6));
    if (st === 2) {
      tail.add(glow(0.22, 0.22, 0.22, ice, 0, 0.17, -0.22, 0.25));
      b.add(rot(B(0.06, 0.14, 0.06, ice, -0.17, 0.42, 0.2, 0.8), 0, 0, 0.6), rot(B(0.06, 0.14, 0.06, ice, 0.17, 0.42, 0.2, 0.8), 0, 0, -0.6), rot(B(0.05, 0.12, 0.05, ice, -0.12, 0.28, 0.27, 0.8), 0.5, 0, 0.3), rot(B(0.05, 0.12, 0.05, ice, 0.12, 0.28, 0.27, 0.8), 0.5, 0, -0.3));
      head.add(rot(B(0.04, 0.12, 0.04, ice, -0.06, 0.24, 0.1, 0.9), 0, 0, 0.3), rot(B(0.04, 0.12, 0.04, ice, 0.06, 0.24, 0.1, 0.9), 0, 0, -0.3));
    }
    b.add(head, tail);
    return { b, h: 0.8, P: petParts({ head, tail, legs, glows: st === 2 ? [tail] : [], wag: 0.4, walk: 15 }) };
  },
};
export const PET_KINDS = Object.keys(PET);
export function petModel(kind, stage = 0) {
  const k = PET[kind] ? kind : 'pebble', st = clamp(Math.round(stage || 0), 0, 2), R = PET[k](st), g = new THREE.Group(), P = R.P;
  P.b = R.b; P.ph = (k.length * 1.7) % 6.28; P.y0 = R.b.position.y + (P.y0 || 0);
  if (P.fly) P.y0 += 0.12;
  if (P.head && st < 2) P.head.scale.setScalar(st === 0 ? 1.32 : 1.12); // big-headed babies
  g.add(R.b);
  const sc = PET_H[st] / R.h;
  g.scale.setScalar(sc);
  g.userData.parts = P; g.userData.kind = k; g.userData.stage = st; g.userData.fly = !!P.fly; g.userData.h = PET_H[st]; g.userData.pet = true;
  animatePet(g, 0, false, 0, { time: 0 });
  return bake(g);
}
// animatePet(g, t, moving, act = 0..1 attack/cast pulse, opts = { time })
export function animatePet(g, t, moving, act = 0, opts) {
  const P = g.userData.parts; if (!P) return;
  const now = opts && opts.time != null ? opts.time : performance.now() * 0.001;
  if (P.egg) { // idle wobble with an occasional excited shake
    const sh = Math.pow(Math.max(0, S(now * 0.9 + P.ph)), 8);
    P.e.rotation.z = S(now * 1.6) * 0.04 + S(now * 18) * 0.14 * sh; P.e.rotation.x = C(now * 1.3) * 0.03;
    if (P.glows) for (const o of P.glows) o.scale.setScalar(1 + S(now * 3) * 0.1);
    return;
  }
  const a = clamp(act || 0, 0, 1), k = a > 0 ? S(PI * a) : 0, br = S(now * 2.2 + P.ph), b = P.b;
  let by = P.y0, bz = 0, brx = 0;
  if (P.fly) { by += S(now * 2.4 + P.ph) * 0.05; brx = moving ? 0.2 : 0; }
  else if (moving) by += Math.abs(S(t * P.walk)) * 0.035;
  // legs
  const L = P.legs;
  if (L.length === 4) {
    const sw = moving ? S(t * P.walk) * (P.legAx === 'y' ? 0.5 : 0.7) : 0;
    for (let i = 0; i < 4; i++) L[i].rotation[P.legAx] = (i === 0 || i === 3 ? sw : -sw) * (P.legAx === 'y' && i % 2 ? -1 : 1);
  }
  // head: idle look-around + breathing nod
  if (P.head) { P.head.rotation.y = moving ? 0 : S(now * 0.6 + P.ph) * 0.3; P.head.rotation.x = br * 0.04; }
  if (P.tail) P.tail.rotation.y = S(now * (moving ? 11 : 4.5)) * P.wag;
  if (P.tail2) P.tail2.rotation.y = S(now * (moving ? 11 : 4.5) - 1.1) * P.wag * 1.2;
  // wings
  let flap = P.wingL ? (P.fly ? S(now * (moving ? 15 : 9)) * P.flap : S(now * 2.5) * 0.04 + (moving ? S(t * P.walk) * 0.08 : 0)) : 0;
  // attack / cast pulse
  if (k > 0) {
    switch (P.mode) {
      case 'pounce': { const s2 = S(PI * 2 * a); bz = k * 0.22; by += k * 0.12; brx = -s2 * 0.3; if (L.length === 4) { L[0].rotation.x = L[1].rotation.x = -k * 1.0; L[2].rotation.x = L[3].rotation.x = k * 0.7; } if (P.wingL) flap += k * 0.9; break; }
      case 'spit': if (P.head) P.head.rotation.x = -S(PI * 2 * a) * 0.45; bz = -k * 0.05; break;
      case 'flap': flap = k * 1.1 + S(now * 24) * 0.3 * k; by += k * 0.1; brx = -k * 0.25; break;
      case 'glow': flap = flap * (1 - k) + k * 0.7; by += k * 0.05; break;
    }
  }
  b.position.y = by; b.position.z = bz; b.rotation.x = brx;
  b.scale.set(1 + br * 0.012, 1 + br * 0.02, 1);
  if (P.wingL) { P.wingL.rotation.z = -(P.wingRest + flap); P.wingR.rotation.z = P.wingRest + flap; }
  if (P.jaw) P.jaw.rotation.x = P.mode === 'spit' ? k * 0.7 : 0;
  if (P.spark) P.spark.scale.setScalar(k > 0.05 ? 0.3 + k * 1.1 : 0.001);
  for (let i = 0; i < P.glows.length; i++) P.glows[i].scale.setScalar(1 + S(now * 4 + i) * 0.06 + (P.mode === 'glow' ? k * 0.9 : k * 0.15));
  if (P.orbit) { P.orbit.rotation.y = now * 1.6; P.orbit.position.y = 0.5 + S(now * 2) * 0.03; }
  if (P.bub) P.bub.position.y = 0.46 + S(now * 2.6) * 0.02 + k * 0.06;
}

// petEgg(kind) -> decorated egg ~0.5 tall for hatchery nests (origin at the bottom). animatePet(egg, t) wobbles it.
const EGG_ROWS = [[0.18, 0.03], [0.28, 0.05], [0.33, 0.07], [0.35, 0.08], [0.34, 0.08], [0.31, 0.07], [0.26, 0.06], [0.2, 0.04], [0.12, 0.03]];
function eggW(y) { let y0 = 0; for (const [w, h] of EGG_ROWS) { if (y < y0 + h) return w; y0 += h; } return 0.1; }
const EGG = {
  pebble: [0x9a9286, (d) => { d.dot(0, 0.12, 0.2, 0.09, 0x6cb04a); d.dot(1, -0.06, 0.3, 0.07, 0x6cb04a); d.dot(2, 0.04, 0.16, 0.1, 0x7e776c); d.dot(3, 0, 0.26, 0.08, 0x7e776c); d.band(0.08, 0.03, 0xb4ad9f); d.dot(0, -0.04, 0.32, 0.06, 0x8fd14f, 0.9); d.top(0x6cb04a); }],
  skyclaw: [0xf6efe0, (d) => { d.band(0.18, 0.05, 0xd8a058); for (let f = 0; f < 4; f++) d.dot(f, 0.08, 0.27, 0.05, 0xd8a058); d.band(0.34, 0.02, GOLD); d.feather(0x7ad0ff); }],
  cinder: [0xe8642c, (d) => { for (let f = 0; f < 4; f++) { d.dot(f, -0.06, 0.1, 0.08, 0xffd050, 0.5); d.dot(f, 0.0, 0.17, 0.06, 0xff9a28, 0.5); d.dot(f, 0.07, 0.22, 0.05, 0xffd050, 0.6); } d.band(0.05, 0.03, 0xb8441c); d.top(0xffd050, 0.9); }],
  fizzle: [0xd8402a, (d) => { d.dot(0, -0.06, 0.12, 0.07, 0xffd040); d.dot(0, 0.06, 0.26, 0.06, 0xffd040); d.dot(1, 0.04, 0.18, 0.08, 0xffd040); d.dot(2, -0.05, 0.3, 0.06, 0xffd040); d.dot(3, 0.03, 0.1, 0.07, 0xffd040); d.dot(3, -0.04, 0.33, 0.05, 0xffd040); d.top(0xffa020, 0.8); }],
  nimbus: [0xeaf2ff, (d) => { d.band(0.14, 0.07, 0xffffff); d.band(0.2, 0.03, 0xd4e2f4); for (let f = 0; f < 4; f++) d.dot(f, 0.08, 0.3, 0.05, 0xc8dcf4); d.dot(0, 0, 0.3, 0.04, 0xfff27a, 1); }],
  shelly: [0x5ac0a0, (d) => { for (let f = 0; f < 4; f++) { d.dot(f, -0.08, 0.2, 0.1, 0x2a7ac8); d.dot(f, 0.08, 0.2, 0.1, 0x5aaae8); } d.band(0.08, 0.03, 0xf0e0b0); d.bubble(0xbff4ff); }],
  glint: [0xe8dcff, (d) => { d.dot(0, 0, 0.2, 0.08, 0xff9ad8, 0.6); d.dot(1, 0, 0.24, 0.08, 0x8ff0ff, 0.6); d.dot(2, 0, 0.18, 0.08, 0xfff0a0, 0.6); d.dot(3, 0, 0.26, 0.08, 0xc8a0ff, 0.6); d.band(0.36, 0.02, 0xffffff); d.shard(0xe07cff); }],
  sleet: [0xd8ecff, (d) => { d.band(0.12, 0.04, 0x8aa4c4); for (let f = 0; f < 4; f++) d.dot(f, 0.05, 0.24, 0.05, 0x9fe0ff, 0.5); d.dot(0, -0.08, 0.3, 0.04, 0x9fe0ff, 0.5); d.shard(0x9fe0ff); }],
};
export function petEgg(kind) {
  const k = EGG[kind] ? kind : 'pebble', [col, deco] = EGG[k], g = new THREE.Group(), e = pivot(0, 0, 0), glows = [];
  let y = 0;
  EGG_ROWS.forEach(([w, h], i) => { const c = i % 2 ? col : shade(col, 1.05); e.add(B(w, h, w * 0.78, c, 0, y + h / 2, 0), B(w * 0.78, h, w, c, 0, y + h / 2, 0)); y += h; });
  const face = (f, u, yy, s, c, em = 0) => { const r = eggW(yy) / 2 + 0.005, [x, z] = [[u, r], [r, -u], [-u, -r], [-r, u]][f]; e.add(rot(B(s, s, 0.03, c, x, yy, z, em), 0, f * PI / 2, 0)); };
  const d = {
    dot: face,
    band: (yy, h, c) => { const w = eggW(yy) + 0.02; e.add(B(w, h, w * 0.8, c, 0, yy, 0), B(w * 0.8, h, w, c, 0, yy, 0)); },
    top: (c, em = 0.5) => e.add(B(0.08, 0.04, 0.08, c, 0, y + 0.01, 0, em)),
    feather: (c) => e.add(rot(B(0.04, 0.14, 0.03, c, 0.03, y + 0.05, 0, 0.6), 0, 0, -0.4), rot(B(0.04, 0.1, 0.03, 0xffffff, -0.03, y + 0.03, 0), 0, 0, 0.4)),
    bubble: (c) => e.add(B(0.07, 0.07, 0.07, c, 0.04, y + 0.03, 0.02, 0.5), B(0.05, 0.05, 0.05, c, -0.06, y + 0.06, -0.03, 0.5)),
    shard: (c) => { const s = pivot(0, y + 0.06, 0, rot(B(0.07, 0.14, 0.07, c, 0, 0, 0, 0.9), 0, PI / 4, 0), rot(B(0.04, 0.09, 0.04, c, 0.06, -0.02, 0.02, 0.9), 0, 0, -0.5)); e.add(s); glows.push(s); },
  };
  deco(d);
  g.add(e);
  g.userData.parts = { egg: true, e, glows, ph: k.length };
  g.userData.kind = k; g.userData.egg = true; g.userData.h = y;
  return bake(g);
}

// ---------------------------------------------------------------------------------------
// loot drops.  lootModel(kind, rarity) -> tiny baked group, origin at the bottom centre.
//   kind: 'coin' | 'coins' | 'item' | 'gear';  rarity 0..4 indexes RARITY in data.js
// ---------------------------------------------------------------------------------------
const RARITY_HEX = [0xd8d8d8, 0x6fdc6f, 0x5aa8ff, 0xc77dff, 0xffb347]; // RARITY[i].css in data.js
const COIN = 0xf6c83a, COIN_D = 0xc8961c, COIN_L = 0xfff0a0;
function coinFlat(o, x, y, z, ry = 0) { o.add(rot(B(0.2, 0.05, 0.14, COIN, x, y, z, 0.15), 0, ry, 0), rot(B(0.14, 0.05, 0.2, COIN, x, y, z, 0.15), 0, ry, 0), rot(B(0.1, 0.055, 0.1, COIN_D, x, y, z), 0, ry, 0)); }
export function lootModel(kind, rarity = 0) {
  const r = clamp(rarity | 0, 0, 4), rc = RARITY_HEX[r], g = new THREE.Group();
  if (kind === 'coin') {
    g.add(B(0.28, 0.2, 0.07, COIN, 0, 0.14, 0, 0.2), B(0.2, 0.28, 0.07, COIN, 0, 0.14, 0, 0.2), B(0.24, 0.24, 0.05, COIN_D, 0, 0.14, 0), B(0.08, 0.12, 0.09, COIN_L, 0, 0.14, 0, 0.35), B(0.12, 0.04, 0.09, COIN_L, 0, 0.14, 0, 0.35));
  } else if (kind === 'coins') {
    coinFlat(g, 0, 0.025, 0); coinFlat(g, 0.02, 0.075, 0.01, 0.4); coinFlat(g, -0.01, 0.125, -0.01, 0.9);
    coinFlat(g, -0.12, 0.025, 0.07, 0.6); coinFlat(g, 0.12, 0.025, -0.05, 1.2); coinFlat(g, -0.08, 0.07, -0.08, 0.2);
    g.add(rot(B(0.18, 0.14, 0.05, COIN, 0.06, 0.2, 0.08, 0.2), 0.25, 0.3, 0.1), rot(B(0.14, 0.18, 0.05, COIN, 0.06, 0.2, 0.08, 0.2), 0.25, 0.3, 0.1), rot(B(0.06, 0.08, 0.06, COIN_L, 0.06, 0.2, 0.08, 0.35), 0.25, 0.3, 0.1));
  } else if (kind === 'gear') {
    const wood = 0x8a5a36, lid = shade(rc, 0.8), band = r >= 3 ? GOLD : 0xb8c0cc;
    g.add(B(0.36, 0.18, 0.26, wood, 0, 0.09, 0), B(0.38, 0.1, 0.28, lid, 0, 0.23, 0), B(0.3, 0.05, 0.2, shade(rc, 0.95), 0, 0.3, 0),
      B(0.04, 0.27, 0.29, band, -0.12, 0.15, 0), B(0.04, 0.27, 0.29, band, 0.12, 0.15, 0), B(0.39, 0.03, 0.29, band, 0, 0.18, 0),
      B(0.09, 0.1, 0.03, band, 0, 0.16, 0.14), B(0.07, 0.07, 0.04, rc, 0, 0.23, 0.15, 1));
    if (r >= 2) g.add(rot(B(0.07, 0.07, 0.07, rc, 0, 0.36, 0, 1), PI / 4, 0, PI / 4));
    if (r >= 3) g.add(glow(0.46, 0.36, 0.36, rc, 0, 0.18, 0, 0.18));
  } else { // 'item': tied cloth pouch tinted by rarity
    const cl = r === 0 ? 0xc8b48a : shade(rc, 0.85), tie = r >= 2 ? GOLD : 0x6a4a2a, lt = shade(cl, 1.12);
    g.add(B(0.2, 0.04, 0.2, shade(cl, 0.85), 0, 0.02, 0), B(0.3, 0.15, 0.22, cl, 0, 0.11, 0), B(0.22, 0.15, 0.3, cl, 0, 0.11, 0), B(0.2, 0.05, 0.2, cl, 0, 0.205, 0),
      B(0.11, 0.04, 0.11, tie, 0, 0.245, 0), B(0.22, 0.05, 0.14, lt, 0, 0.285, 0), B(0.14, 0.05, 0.22, lt, 0, 0.285, 0), B(0.05, 0.04, 0.05, lt, 0.09, 0.32, 0.09), B(0.05, 0.04, 0.05, lt, -0.09, 0.32, -0.09),
      rot(B(0.03, 0.1, 0.03, tie, 0.05, 0.2, 0.06), 0.3, 0, -0.3), B(0.07, 0.07, 0.03, rc, 0, 0.12, 0.155, r ? 0.9 : 0.2));
  }
  g.userData.kind = kind; g.userData.rarity = r;
  return bake(g);
}

export function nameSprite(text, color = '#ffffff') {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 48;
  const g = c.getContext('2d');
  g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const w = Math.min(250, g.measureText(text).width + 20);
  g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(128 - w / 2, 4, w, 40);
  g.fillStyle = color; g.fillText(text, 128, 25, 240);
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(2.6, 0.5, 1);
  s.renderOrder = 5;
  return s;
}

export { box, pivot };
