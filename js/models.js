// Blocky character, creature, mount and crop models built from boxes (v2).
// Everything is assembled from cached box geometries, then each rigid group is baked into
// one merged vertex-coloured mesh, so a 60-box hero costs roughly 15-25 draw calls.
import * as THREE from 'three';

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
  m.position.set(x, y, z); m.renderOrder = 2;
  return m;
}
function pivot(x, y, z, ...kids) { const g = new THREE.Group(); g.position.set(x, y, z); for (const k of kids) g.add(k); return g; }
const rot = (m, x = 0, y = 0, z = 0) => { m.rotation.set(x, y, z); return m; };
const B = box;

const _c = new THREE.Color(), _white = new THREE.Color(0xffffff);
// f < 1 darkens, f > 1 lightens towards white by (f - 1)
function shade(hex, f) { _c.setHex(hex); if (f <= 1) _c.multiplyScalar(f); else { _c.multiplyScalar(1 + (f - 1) * 1.6); _c.r = Math.min(1, _c.r); _c.g = Math.min(1, _c.g); _c.b = Math.min(1, _c.b); _c.lerp(_white, (f - 1) * 0.35); } return _c.getHex(); }

// ---------------------------------------------------------------------------------------
// baking: merge the static boxes of every group into one mesh (shared via a signature cache)
// ---------------------------------------------------------------------------------------
const VC = new THREE.MeshLambertMaterial({ vertexColors: true });
const bakeCache = new Map();
const _m3 = new THREE.Matrix3(), _v = new THREE.Vector3();
const f3 = (n) => Math.round(n * 1000);
function mergeBoxes(list, vc) {
  let key = vc ? 'v' : 'm';
  for (const m of list) {
    const q = m.geometry.parameters, p = m.position, r = m.rotation, s = m.scale;
    key += '|' + f3(q.width) + ',' + f3(q.height) + ',' + f3(q.depth) + ',' + f3(p.x) + ',' + f3(p.y) + ',' + f3(p.z);
    if (r.x || r.y || r.z) key += 'r' + f3(r.x) + ',' + f3(r.y) + ',' + f3(r.z);
    if (s.x !== 1 || s.y !== 1 || s.z !== 1) key += 's' + f3(s.x) + ',' + f3(s.y) + ',' + f3(s.z);
    if (vc) key += 'c' + m.material.color.getHex();
  }
  let g = bakeCache.get(key);
  if (!g) {
    const n = list.length, pos = new Float32Array(n * 72), nor = new Float32Array(n * 72), col = vc ? new Float32Array(n * 72) : null;
    const idx = new Uint16Array(n * 36);
    for (let i = 0; i < n; i++) {
      const m = list[i], sp = m.geometry.attributes.position, sn = m.geometry.attributes.normal, si = m.geometry.index.array, c = m.material.color;
      m.updateMatrix(); _m3.getNormalMatrix(m.matrix);
      for (let j = 0; j < 24; j++) {
        const o = (i * 24 + j) * 3;
        _v.fromBufferAttribute(sp, j).applyMatrix4(m.matrix); pos[o] = _v.x; pos[o + 1] = _v.y; pos[o + 2] = _v.z;
        _v.fromBufferAttribute(sn, j).applyMatrix3(_m3).normalize(); nor[o] = _v.x; nor[o + 1] = _v.y; nor[o + 2] = _v.z;
        if (vc) { col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b; }
      }
      for (let j = 0; j < 36; j++) idx[i * 36 + j] = si[j] + i * 24;
    }
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    if (vc) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    bakeCache.set(key, g);
  }
  return new THREE.Mesh(g, vc ? VC : list[0].material);
}
function bake(root) {
  const todo = [root];
  let boxes = 0;
  while (todo.length) {
    const o = todo.pop();
    let lit = null, em = null;
    for (const c of o.children) {
      if (c.isMesh) {
        boxes++;
        const b = c.userData.b;
        if (b === 1) (lit || (lit = [])).push(c);
        else if (b === 2) { em = em || new Map(); let l = em.get(c.material); if (!l) em.set(c.material, l = []); l.push(c); }
      } else if (c.children.length) todo.push(c);
    }
    if (lit && lit.length > 1) { const m = mergeBoxes(lit, true); for (const c of lit) o.remove(c); o.add(m); }
    if (em) for (const l of em.values()) if (l.length > 1) { const m = mergeBoxes(l, false); for (const c of l) o.remove(c); o.add(m); }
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
// Ambient motion (auras, floating shards, idle sway) runs on wall-clock time unless opts.time is given.
// ---------------------------------------------------------------------------------------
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
  if (atk > 0) {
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
  if (p.wingL) {
    const f = flying ? S(now * 16) * 0.6 : S(now * 2.5) * 0.12 - wing * 0.3;
    p.wingL.rotation.y = 0.35 + f; p.wingR.rotation.y = -0.35 - f;
    p.wingL.rotation.z = -wing * 0.35; p.wingR.rotation.z = wing * 0.35;
  }
  if (p.halo) p.halo.position.y = p.halo.userData.y0 + S(now * 2.2) * 0.02;
  if (p.cape) p.cape.rotation.x = 0.06 + (flying ? 0.7 : moving ? 0.38 + S(t * 10) * 0.08 : idle * 0.03) + (mounted ? 0.3 : 0);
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
];
const HGLOW = { leo: 0xffd060, kael: 0x6a9cff, rokh: 0x58e0c0, ignis: 0xff8a2c, luna: 0x7ae0ff, nerissa: 0x9be8d8, zia: 0xe07cff, yuki: 0x9fe0ff };
const GOLD = 0xf2c230, ICE = 0x66c8ff;

// generic armour pieces layered over a hero.  o = { paul, knee, chest } set false to skip
function armour(p, aT, o = {}) {
  const a = AT[aT]; if (!a) return;
  const W = p.W, M = (w, h, d, x, y, z) => B(w, h, d, a.m, x, y, z, aT >= 5 ? 0.12 : 0), T = (w, h, d, x, y, z) => B(w, h, d, a.t, x, y, z, a.g);
  for (const [l, s] of [[p.legL, -1], [p.legR, 1]]) {
    l.add(M(0.27 * W, 0.25, 0.33, 0, -0.58, 0.02), T(0.28 * W, 0.05, 0.34, 0, -0.47, 0.02));
    if (aT >= 3 && o.knee !== false) l.add(M(0.2 * W, 0.13, 0.05, 0, -0.3, 0.14));
    if (aT >= 6) l.add(T(0.08, 0.08, 0.03, 0, -0.3, 0.17));
    void s;
  }
  for (const [ar, s] of [[p.armL, -1], [p.armR, 1]]) {
    ar.add(M(0.22, 0.2, 0.24, 0, -0.4, 0), T(0.23, 0.04, 0.25, 0, -0.31, 0));
    if (aT >= 2 && o.paul !== false) ar.add(M(0.27, 0.14, 0.3, s * 0.02, 0.05, 0));
    if (aT >= 3 && o.paul !== false) ar.add(T(0.29, 0.05, 0.32, s * 0.02, -0.03, 0), M(0.2, 0.08, 0.24, s * 0.05, 0.15, 0));
    if (aT >= 5) ar.add(rot(T(0.08, 0.2, 0.08, s * 0.1, 0.26, 0), 0, 0, -s * 0.35));
    if (aT >= 7) ar.add(rot(T(0.06, 0.16, 0.18, s * 0.15, 0.2, -0.1), 0.5, 0, -s * 0.5));
  }
  const t = p.torso;
  if (aT >= 2 && o.chest !== false) t.add(M(0.4 * W, 0.3, 0.04, 0, 0.42, 0.165), T(0.4 * W, 0.04, 0.045, 0, 0.28, 0.166));
  if (aT >= 3) t.add(M(0.46 * W, 0.2, 0.04, 0, 0.44, -0.165));
  if (aT >= 4) t.add(T(0.1, 0.1, 0.03, 0, 0.46, 0.195), T(0.12, 0.1, 0.03, 0, 0.05, 0.185));
  if (aT >= 6) t.add(rot(T(0.05, 0.2, 0.03, -0.1 * W, 0.36, 0.19), 0, 0, 0.7), rot(T(0.05, 0.2, 0.03, 0.1 * W, 0.36, 0.19), 0, 0, -0.7));
  if (aT >= 8) t.add(T(0.3, 0.045, 0.03, 0, 0.46, 0.2), T(0.045, 0.24, 0.03, 0, 0.46, 0.2), B(0.07, 0.07, 0.03, 0x6ab8ff, 0, 0.46, 0.215, 1), T(0.1, 0.3, 0.04, 0, 0.5, -0.2));
}
// head trim for heroes without a signature hat
function circlet(p, aT, y = 0.36) {
  const a = AT[aT]; if (!a || aT < 2) return;
  const h = p.head;
  h.add(B(0.5, 0.06, 0.5, a.m, 0, y, 0), B(0.1, 0.1, 0.03, a.t, 0, y + 0.01, 0.255, Math.max(a.g, aT >= 4 ? 0.5 : 0)));
  if (aT >= 5) h.add(rot(B(0.03, 0.16, 0.1, a.t, -0.26, y + 0.06, -0.02, a.g), 0.4), rot(B(0.03, 0.16, 0.1, a.t, 0.26, y + 0.06, -0.02, a.g), 0.4));
  if (aT >= 8) h.add(B(0.06, 0.14, 0.03, a.t, 0, y + 0.1, 0.255, a.g));
}

const HERO = {
  leo(a, aT) { // boy miner: helmet lamp, overalls, backpack
    const g = humanoid({ shirt: 0xd9642c, pants: 0x5a4a3c, hair: 0x6b4226, boot: 0x2a2420, glove: 0x8a6a3e }), p = g.userData.parts, t = p.torso, h = p.head;
    t.add(B(0.34, 0.28, 0.03, 0x5a4a3c, 0, 0.2, 0.16), B(0.07, 0.32, 0.03, 0x5a4a3c, -0.13, 0.5, 0.16), B(0.07, 0.32, 0.03, 0x5a4a3c, 0.13, 0.5, 0.16),
      B(0.05, 0.05, 0.02, GOLD, -0.13, 0.33, 0.18), B(0.05, 0.05, 0.02, GOLD, 0.13, 0.33, 0.18),
      B(0.56, 0.09, 0.33, 0x3a2a1c, 0, 0.05, 0), B(0.1, 0.1, 0.03, GOLD, 0, 0.05, 0.17),
      B(0.48, 0.09, 0.36, 0x3a6ac8, 0, 0.625, 0), B(0.12, 0.12, 0.04, 0x3a6ac8, 0.1, 0.55, 0.17),
      B(0.38, 0.44, 0.18, 0x7a5a36, 0, 0.36, -0.24), B(0.4, 0.12, 0.2, 0x5a4226, 0, 0.54, -0.24), B(0.5, 0.14, 0.14, 0xb8c070, 0, 0.67, -0.25), B(0.16, 0.16, 0.04, 0x5a4226, 0, 0.26, -0.34));
    const band = a && aT >= 2 ? a.m : 0xc89a20;
    h.add(B(0.5, 0.17, 0.5, GOLD, 0, 0.47, 0), B(0.54, 0.05, 0.62, band, 0, 0.4, 0.03), B(0.14, 0.05, 0.5, band, 0, 0.57, 0),
      B(0.16, 0.13, 0.05, 0x4a4038, 0, 0.47, 0.265), B(0.1, 0.08, 0.04, 0xfff6c0, 0, 0.47, 0.295, 1));
    if (aT >= 4) h.add(B(0.06, 0.2, 0.3, a.m, -0.245, 0.3, 0.0), B(0.06, 0.2, 0.3, a.m, 0.245, 0.3, 0.0));
    if (aT >= 5) h.add(B(0.08, 0.1, 0.08, a.t, 0, 0.63, -0.1, a.g), B(0.52, 0.04, 0.52, a.t, 0, 0.44, 0, a.g));
    return g;
  },
  kael(a, aT) { // knight: plumed helm, tabard, cape
    const metal = aT >= 2 ? a.m : 0xa8b2c0, trim = aT >= 2 ? a.t : GOLD, tg = aT >= 2 ? a.g : 0;
    const g = humanoid({ shirt: 0x8a94a4, pants: 0x5a6270, hair: null, wide: true, boot: 0x4a5260, glove: 0x6a7484 }), p = g.userData.parts, t = p.torso, h = p.head;
    t.add(B(0.38, 0.52, 0.04, 0x3a5aa8, 0, 0.3, 0.165), rot(B(0.15, 0.15, 0.02, GOLD, 0, 0.4, 0.19), 0, 0, PI / 4),
      B(0.32, 0.28, 0.04, 0x3a5aa8, 0, -0.12, 0.15), B(0.32, 0.04, 0.045, GOLD, 0, -0.24, 0.15),
      B(0.64, 0.1, 0.38, metal, 0, 0.63, 0), B(0.74, 0.09, 0.34, 0x4a3626, 0, 0.04, 0), B(0.12, 0.1, 0.03, trim, 0, 0.04, 0.175, tg));
    for (const [ar, s] of [[p.armL, -1], [p.armR, 1]]) ar.add(B(0.3, 0.16, 0.32, metal, s * 0.03, 0.05, 0), B(0.32, 0.05, 0.34, trim, s * 0.03, -0.04, 0, tg));
    for (const l of [p.legL, p.legR]) l.add(B(0.26, 0.13, 0.05, metal, 0, -0.3, 0.14));
    h.add(B(0.5, 0.16, 0.5, metal, 0, 0.42, 0), B(0.5, 0.34, 0.14, metal, 0, 0.19, -0.19), B(0.06, 0.28, 0.3, metal, -0.235, 0.15, 0.07), B(0.06, 0.28, 0.3, metal, 0.235, 0.15, 0.07),
      B(0.5, 0.07, 0.05, trim, 0, 0.345, 0.235, tg), B(0.07, 0.2, 0.05, metal, 0, 0.26, 0.235),
      B(0.08, 0.22, 0.36, 0xc83030, 0, 0.6, -0.04), B(0.08, 0.18, 0.14, 0xc83030, 0, 0.5, -0.3));
    p.cape = pivot(0, 0.62, -0.17, B(0.66, 0.95, 0.04, 0x2a4a98, 0, -0.47, -0.02), B(0.66, 0.05, 0.045, GOLD, 0, -0.9, -0.02));
    t.add(p.cape);
    return g;
  },
  rokh(a, aT) { // desert ranger: teal hood and scarf, quiver, short cloak
    const H = 0x3c8a8a;
    const g = humanoid({ shirt: 0xc8a86a, pants: 0x7a5a36, hair: 0x1c1410, skin: 0xc8946a, boot: 0x5a4226, glove: 0x4a3626, mouth: false }), p = g.userData.parts, t = p.torso, h = p.head;
    h.add(B(0.52, 0.2, 0.52, H, 0, 0.42, -0.01), B(0.52, 0.44, 0.12, H, 0, 0.2, -0.22), B(0.05, 0.3, 0.36, H, -0.245, 0.25, -0.05), B(0.05, 0.3, 0.36, H, 0.245, 0.25, -0.05),
      B(0.36, 0.06, 0.06, shade(H, 0.8), 0, 0.37, 0.26), B(0.46, 0.15, 0.04, shade(H, 0.85), 0, 0.085, 0.225),
      rot(B(0.04, 0.24, 0.1, 0xf4f0e0, 0.2, 0.58, -0.12), -0.5), rot(B(0.045, 0.08, 0.11, 0xd8502a, 0.2, 0.66, -0.17), -0.5));
    if (aT >= 3) h.add(B(0.3, 0.07, 0.03, a.m, 0, 0.44, 0.255), B(0.08, 0.08, 0.03, a.t, 0, 0.44, 0.27, Math.max(a.g, 0.3)));
    t.add(B(0.7, 0.12, 0.42, H, 0, 0.61, -0.01), rot(B(0.07, 0.76, 0.03, 0x4a3626, 0, 0.33, 0.16), 0, 0, 0.72),
      B(0.56, 0.08, 0.33, H, 0, 0.06, 0), B(0.1, 0.1, 0.03, GOLD, 0, 0.06, 0.17), B(0.14, 0.14, 0.08, 0x6a4a2a, -0.17, -0.02, 0.18),
      rot(B(0.14, 0.56, 0.14, 0x6a4a2a, 0.12, 0.42, -0.26), 0, 0, -0.3), rot(B(0.15, 0.06, 0.15, 0x3a2a1c, 0.19, 0.64, -0.26), 0, 0, -0.3),
      rot(B(0.05, 0.16, 0.05, 0xf4f0e0, 0.21, 0.76, -0.23), 0, 0, -0.3), rot(B(0.05, 0.16, 0.05, 0xd8502a, 0.25, 0.74, -0.29), 0, 0, -0.3), rot(B(0.05, 0.14, 0.05, 0xf4f0e0, 0.17, 0.74, -0.29), 0, 0, -0.3));
    for (const ar of [p.armL, p.armR]) ar.add(B(0.22, 0.18, 0.24, 0x4a3626, 0, -0.42, 0));
    p.cape = pivot(0, 0.6, -0.17, B(0.58, 0.5, 0.04, H, 0, -0.25, -0.02), B(0.2, 0.12, 0.04, H, -0.17, -0.55, -0.02), B(0.16, 0.18, 0.04, H, 0.12, -0.58, -0.02));
    t.add(p.cape);
    return g;
  },
  ignis(a, aT) { // bombardier: flame mohawk, goggles, apron, satchel
    const g = humanoid({ shirt: 0x5a2a22, pants: 0x2a2424, hair: null, skin: 0xb8845c, boot: 0x1c1818, glove: 0x3a3a40, face: false, sleeveLen: 0.34 }), p = g.userData.parts, t = p.torso, h = p.head;
    const frame = aT >= 2 ? a.m : 0x6a6a70;
    h.add(B(0.46, 0.05, 0.46, 0x8a3a1c, 0, 0.455, 0), B(0.14, 0.2, 0.42, 0xff8a2c, 0, 0.55, -0.02, 0.6), B(0.1, 0.14, 0.24, 0xffc040, 0, 0.7, -0.05, 0.8), B(0.1, 0.1, 0.12, 0xff8a2c, 0, 0.5, -0.26, 0.6),
      B(0.47, 0.1, 0.47, 0x2a2424, 0, 0.26, 0), B(0.17, 0.15, 0.04, frame, -0.11, 0.26, 0.24), B(0.17, 0.15, 0.04, frame, 0.11, 0.26, 0.24),
      B(0.11, 0.09, 0.03, 0xffb040, -0.11, 0.26, 0.262, 0.9), B(0.11, 0.09, 0.03, 0xffb040, 0.11, 0.26, 0.262, 0.9),
      B(0.18, 0.045, 0.02, 0xffffff, 0, 0.1, 0.225), B(0.1, 0.03, 0.02, 0x7a4a30, -0.11, 0.37, 0.225), B(0.1, 0.03, 0.02, 0x7a4a30, 0.11, 0.37, 0.225));
    if (aT >= 4) h.add(B(0.49, 0.04, 0.49, a.t, 0, 0.33, 0, a.g));
    t.add(B(0.46, 0.5, 0.05, 0x8a5a36, 0, 0.22, 0.165), B(0.4, 0.22, 0.05, 0x8a5a36, 0, -0.12, 0.15), B(0.12, 0.1, 0.02, 0x4a3020, 0.1, 0.16, 0.195), B(0.08, 0.07, 0.02, 0x4a3020, -0.12, 0.32, 0.195),
      B(0.56, 0.1, 0.34, 0x1c1818, 0, 0.04, 0), B(0.5, 0.1, 0.36, 0xd8a030, 0, 0.625, 0), B(0.12, 0.2, 0.04, 0xd8a030, -0.12, 0.5, 0.185),
      rot(B(0.07, 0.78, 0.03, 0x4a3626, 0, 0.33, -0.165), 0, 0, 0.72), B(0.3, 0.3, 0.14, 0x6a4a2a, -0.2, 0.0, -0.23), B(0.32, 0.1, 0.15, 0x4a3626, -0.2, 0.13, -0.235));
    for (const ar of [p.armL, p.armR]) ar.add(B(0.24, 0.2, 0.26, 0x3a3a40, 0, -0.55, 0), B(0.25, 0.05, 0.27, 0x8a5a36, 0, -0.44, 0));
    return g;
  },
  luna(a, aT) { // winged angel girl: white dress, halo, feathered wings
    const g = humanoid({ shirt: 0xf6f2ea, pants: 0xf6d2b4, hair: 0xf2d060, skin: 0xf6d2b4, eye: 0x3a7ac8, hs: 'long', blush: true, boot: 0xfaf8f2, sleeveLen: 0.3 }), p = g.userData.parts, t = p.torso, h = p.head;
    t.add(B(0.6, 0.36, 0.4, 0xf6f2ea, 0, -0.1, 0), B(0.68, 0.16, 0.48, 0xe8e2d4, 0, -0.3, 0), B(0.7, 0.04, 0.5, GOLD, 0, -0.39, 0), B(0.54, 0.07, 0.32, GOLD, 0, 0.1, 0),
      B(0.3, 0.14, 0.08, 0x7ac0f0, 0, 0.1, -0.19), B(0.1, 0.26, 0.04, 0x7ac0f0, -0.09, -0.08, -0.215), B(0.1, 0.22, 0.04, 0x7ac0f0, 0.09, -0.06, -0.215),
      B(0.5, 0.06, 0.34, GOLD, 0, 0.635, 0), B(0.09, 0.09, 0.03, 0x7ae0ff, 0, 0.46, 0.16, 1), B(0.3, 0.03, 0.02, GOLD, 0, 0.34, 0.155));
    for (const ar of [p.armL, p.armR]) ar.add(B(0.24, 0.2, 0.26, 0xf6f2ea, 0, -0.02, 0), B(0.21, 0.05, 0.23, GOLD, 0, -0.5, 0));
    for (const l of [p.legL, p.legR]) l.add(B(0.27, 0.04, 0.33, GOLD, 0, -0.49, 0.02));
    h.add(B(0.09, 0.09, 0.03, 0xffe680, 0.17, 0.4, 0.25, 1));
    const hc = 0xffe680;
    p.halo = pivot(0, 0.64, 0, B(0.42, 0.04, 0.07, hc, 0, 0, 0.175, 1), B(0.42, 0.04, 0.07, hc, 0, 0, -0.175, 1), B(0.07, 0.04, 0.28, hc, -0.175, 0, 0, 1), B(0.07, 0.04, 0.28, hc, 0.175, 0, 0, 1));
    p.halo.userData.y0 = 0.64; h.add(p.halo);
    const wing = (s) => pivot(s * 0.08, 0.5, -0.17,
      B(0.5, 0.56, 0.05, 0xffffff, s * 0.28, 0.12, 0), B(0.4, 0.42, 0.05, 0xf0f4ff, s * 0.66, 0.03, 0), B(0.24, 0.28, 0.05, 0xe2eaff, s * 0.94, -0.09, 0),
      B(0.14, 0.16, 0.05, 0xf0f4ff, s * 0.36, -0.22, 0), B(0.12, 0.14, 0.05, 0xe2eaff, s * 0.68, -0.24, 0), B(0.1, 0.12, 0.05, 0xd0dcff, s * 1.0, -0.28, 0),
      B(0.3, 0.08, 0.06, 0xffffff, s * 0.3, 0.43, 0));
    p.wingL = wing(-1); p.wingR = wing(1); t.add(p.wingL, p.wingR);
    circlet(p, aT, 0.37);
    p.stride = 0.6;
    return g;
  },
  nerissa(a, aT) { // tidecaller: sea-blue hair, shell tiara, wave skirt
    const tc = aT >= 3 ? a.m : 0xf6e8c8;
    const g = humanoid({ shirt: 0x2c9aa8, pants: 0x1c6a8a, hair: 0x2a4ac8, skin: 0xe8c8a8, eye: 0x1c8a8a, hs: 'long', boot: 0x165a78, sleeveLen: 0.2 }), p = g.userData.parts, t = p.torso, h = p.head;
    t.add(B(0.6, 0.4, 0.38, 0x1c6a8a, 0, -0.12, 0), B(0.64, 0.06, 0.42, 0x9be8d8, 0, -0.33, 0), B(0.66, 0.03, 0.44, 0xe8fbf8, 0, -0.37, 0), B(0.22, 0.3, 0.03, 0x58d6e8, 0, -0.12, 0.195),
      B(0.54, 0.07, 0.32, 0x9be8d8, 0, 0.1, 0), B(0.12, 0.11, 0.04, 0xf6e8c8, 0, 0.1, 0.17), B(0.5, 0.05, 0.34, 0xf6e8c8, 0, 0.635, 0), B(0.1, 0.1, 0.03, 0x9be8d8, 0, 0.52, 0.16, 0.8),
      B(0.36, 0.04, 0.02, 0x58d6e8, 0, 0.3, 0.155), B(0.24, 0.04, 0.02, 0x58d6e8, 0, 0.22, 0.155));
    for (const [ar, s] of [[p.armL, -1], [p.armR, 1]]) ar.add(B(0.25, 0.1, 0.27, 0xf6e8c8, s * 0.01, 0.07, 0), B(0.08, 0.06, 0.29, 0xe8d0a8, s * 0.01, 0.13, 0), B(0.22, 0.16, 0.24, 0x9be8d8, 0, -0.42, 0));
    for (const l of [p.legL, p.legR]) l.add(B(0.27, 0.04, 0.33, 0x9be8d8, 0, -0.49, 0.02));
    h.add(B(0.44, 0.1, 0.11, 0x58d6e8, 0, -0.24, -0.22), B(0.5, 0.06, 0.5, tc, 0, 0.44, 0), B(0.1, 0.13, 0.05, 0x9be8d8, 0, 0.475, 0.25, 0.8),
      B(0.06, 0.1, 0.05, tc, -0.1, 0.5, 0.25), B(0.06, 0.1, 0.05, tc, 0.1, 0.5, 0.25),
      rot(B(0.03, 0.2, 0.16, 0x9be8d8, -0.245, 0.28, -0.04), 0.5), rot(B(0.03, 0.2, 0.16, 0x9be8d8, 0.245, 0.28, -0.04), 0.5));
    if (aT >= 5) h.add(B(0.06, 0.16, 0.05, a.t, 0, 0.6, 0.25, a.g));
    p.stride = 0.6;
    return g;
  },
  zia(a, aT) { // crystal mage: pointed hat, robe, white bob
    const C2 = aT >= 4 ? a.t : 0x7ae0ff;
    const g = humanoid({ shirt: 0x8a4ac8, pants: 0x5a2a8a, hair: 0xf4f4ff, skin: 0xd8a888, eye: 0xe07cff, hs: 'bob', boot: 0x3a1c5a }), p = g.userData.parts, t = p.torso, h = p.head;
    t.add(B(0.62, 0.5, 0.4, 0x5a2a8a, 0, -0.18, 0), B(0.66, 0.06, 0.44, 0x7ae0ff, 0, -0.42, 0), B(0.2, 0.56, 0.03, 0xa86ae0, 0, -0.1, 0.205), rot(B(0.1, 0.1, 0.02, 0x7ae0ff, 0, 0.4, 0.16, 1), 0, 0, PI / 4),
      B(0.54, 0.07, 0.32, 0x7ae0ff, 0, 0.1, 0), B(0.06, 0.16, 0.04, 0xe07cff, 0.16, -0.03, 0.2, 0.8), B(0.52, 0.1, 0.36, 0x5a2a8a, 0, 0.63, -0.01),
      B(0.05, 0.4, 0.02, 0xa86ae0, -0.2, 0.38, 0.155), B(0.05, 0.4, 0.02, 0xa86ae0, 0.2, 0.38, 0.155));
    for (const ar of [p.armL, p.armR]) ar.add(B(0.25, 0.14, 0.27, 0x5a2a8a, 0, -0.46, 0), B(0.26, 0.04, 0.28, 0x7ae0ff, 0, -0.53, 0));
    p.armL.add(rot(B(0.1, 0.22, 0.1, 0xe07cff, -0.03, 0.14, 0, 0.7), 0, 0, 0.35), rot(B(0.07, 0.14, 0.07, 0x7ae0ff, 0.05, 0.1, 0.06, 0.7), 0.2, 0, -0.1));
    h.add(B(0.66, 0.05, 0.66, 0x5a2a8a, 0, 0.46, 0), B(0.4, 0.07, 0.4, C2, 0, 0.52, 0, aT >= 4 ? a.g : 0), B(0.36, 0.2, 0.36, 0x5a2a8a, 0, 0.58, 0),
      B(0.22, 0.16, 0.22, 0x6a34a0, 0, 0.74, -0.04), B(0.12, 0.1, 0.12, 0x8a4ac8, 0, 0.84, -0.1), B(0.1, 0.1, 0.1, 0x7ae0ff, 0, 0.9, -0.16, 1));
    p.stride = 0.55;
    return g;
  },
  yuki(a, aT) { // frost blade: mask, headband, ponytail, scarf tail
    const plate = aT >= 2 ? a.m : 0xd8f0ff;
    const g = humanoid({ shirt: 0x2a3a5a, pants: 0x1c2438, hair: 0x14141c, skin: 0xf0d8c0, eye: 0x66c8ff, boot: 0x14141c, glove: 0x1c2438, hs: 'pony', mouth: false }), p = g.userData.parts, t = p.torso, h = p.head;
    h.add(B(0.46, 0.17, 0.05, 0x2a3a5a, 0, 0.1, 0.225), B(0.5, 0.07, 0.5, ICE, 0, 0.37, 0), B(0.2, 0.1, 0.03, plate, 0, 0.37, 0.255), B(0.3, 0.06, 0.03, 0x14141c, 0.06, 0.435, 0.232),
      rot(B(0.06, 0.28, 0.03, ICE, 0.13, 0.26, -0.3), 0.35, 0, 0.15), rot(B(0.06, 0.2, 0.03, ICE, -0.12, 0.29, -0.29), 0.45, 0, -0.15));
    if (aT >= 4) h.add(B(0.08, 0.08, 0.03, a.t, 0, 0.37, 0.27, Math.max(a.g, 0.4)));
    t.add(B(0.5, 0.1, 0.36, ICE, 0, 0.625, 0), B(0.54, 0.08, 0.32, ICE, 0, 0.06, 0), B(0.1, 0.22, 0.04, ICE, -0.14, -0.07, 0.17),
      B(0.16, 0.04, 0.02, 0xd8f0ff, 0, 0.42, 0.16), B(0.04, 0.16, 0.02, 0xd8f0ff, 0, 0.42, 0.16), B(0.3, 0.05, 0.02, 0x3a4a6e, 0, 0.2, 0.155),
      rot(B(0.09, 0.62, 0.06, 0x14141c, -0.04, 0.36, -0.19), 0, 0, 0.6), rot(B(0.1, 0.12, 0.07, ICE, -0.25, 0.65, -0.19), 0, 0, 0.6));
    for (const ar of [p.armL, p.armR]) ar.add(B(0.21, 0.05, 0.23, 0x4a5a7e, 0, -0.32, 0), B(0.21, 0.05, 0.23, 0x4a5a7e, 0, -0.43, 0));
    for (const l of [p.legL, p.legR]) l.add(B(0.25, 0.05, 0.27, 0x3a4a6e, 0, -0.32, 0), B(0.25, 0.05, 0.27, 0x3a4a6e, 0, -0.41, 0));
    p.cape = pivot(0.15, 0.6, -0.18, B(0.14, 0.5, 0.04, ICE, 0, -0.25, -0.02), B(0.14, 0.1, 0.04, 0xd8f0ff, 0, -0.54, -0.02));
    t.add(p.cape);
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
    if (K.gemOn) o.add(G(0.04, 0.12 * s, 0.12 * s, x - 0.07, 0, 0));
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
    const t = p.torso, bb = (x) => t.add(B(0.14, 0.14, 0.14, body, x, 0.0, 0.2), M(0.155, 0.05, 0.155, x, 0.0, 0.2), B(0.04, 0.06, 0.04, spark, x, 0.1, 0.2, 1));
    bb(-0.2); bb(0.2); if (T >= 3) bb(0); if (T >= 6) t.add(B(0.13, 0.11, 0.1, body, -0.12, 0.2, -0.23), B(0.04, 0.05, 0.04, spark, -0.12, 0.28, -0.23, 1));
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
// enhancement extras: glow shell at +6, orbiting shards at +9 / +10
function enchant(K, p, w, f, wEnh) {
  const [x, y, z, sw, sh, sd, ax] = f;
  if (K.E >= 2) { const g = glow(sw, sh, sd, K.glow, x, y, z, K.E >= 3 ? 0.2 : 0.13); w.add(g); fxPulse(p, g, x + z); }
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
function harmonyAura(g, p) {
  const ring = pivot(0, 0.05, 0), motes = pivot(0, 1.0, 0), crown = pivot(0, 2.12, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; ring.add(rot(B(0.26, 0.04, 0.1, HARMONY[i % 4], S(a) * 0.68, 0, C(a) * 0.68, 1), 0, a, 0)); }
  for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2; motes.add(rot(B(0.11, 0.11, 0.11, HARMONY[i], S(a) * 0.66, 0, C(a) * 0.66, 1), 0.6, 0.6, 0)); crown.add(B(0.07, 0.07, 0.07, HARMONY[i], S(a) * 0.2, 0, C(a) * 0.2, 1)); }
  for (const m of motes.children) m.userData.b = 0; // each mote bobs on its own
  for (let i = 0; i < 4; i++) { const a = (i + 0.5) / 4 * PI * 2; ring.add(glow(0.07, 1.5, 0.07, HARMONY[i], S(a) * 0.6, 0.78, C(a) * 0.6, 0.3)); }
  g.add(ring, motes, crown);
  p.aura = { ring, motes, crown };
}

// heroModel(key, look): look = { wTier 0..8, wEnh 0..10, aTier 0..8, elem, harmony }
export function heroModel(key, look) {
  const lk = look || {}, k = HERO[key] ? key : 'leo';
  const wT = clamp(Math.round(lk.wTier || 0), 0, 8), wEnh = clamp(Math.round(lk.wEnh || 0), 0, 10), aT = clamp(Math.round(lk.aTier || 0), 0, 8);
  const E = wEnh >= 9 ? 3 : wEnh >= 6 ? 2 : wEnh >= 3 ? 1 : 0, elem = elemOf(lk.elem);
  const g = HERO[k](AT[aT], aT), p = g.userData.parts;
  armour(p, aT, k === 'kael' ? { paul: false, knee: false, chest: false } : k === 'ignis' ? { chest: false } : undefined);
  const K = weaponCtx(k, wT, E, elem), r = WEAPON[k](K, p);
  p.weapon = r.w; p.style = r.style; p.wUp = r.up;
  if (r.w.userData.rx == null) r.w.userData.rx = r.w.rotation.x;
  enchant(K, p, r.w, r.f, wEnh);
  if (k === 'yuki') enchant(K, p, p.offhand, r.f, wEnh);
  if (lk.harmony) harmonyAura(g, p);
  g.userData.hero = k; g.userData.look = { wTier: wT, wEnh, aTier: aT, elem: elem || 'none', harmony: !!lk.harmony };
  return bake(g);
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
    const anim = (t, moving, atk) => {
      const u = wind(atk), v = hit(atk), f = S(t * 2.2);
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

function addCrown(top, gem, royal) {
  const [o, y, w] = top, e = w / 2;
  o.add(B(w + 0.08, 0.1, w + 0.08, GOLD, 0, y + 0.03, 0), B(0.1, 0.12, 0.05, gem, 0, y + 0.07, e + 0.05, 1));
  for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) o.add(B(0.09, 0.16, 0.09, GOLD, sx * e, y + 0.14, sz * e));
  o.add(B(0.1, royal ? 0.3 : 0.2, 0.09, GOLD, 0, y + (royal ? 0.2 : 0.16), e), B(0.07, 0.07, 0.07, gem, 0, y + (royal ? 0.38 : 0.29), e, 1));
  if (royal) o.add(B(0.09, 0.2, 0.09, GOLD, 0, y + 0.16, -e), B(0.09, 0.2, 0.09, GOLD, -e, y + 0.16, 0), B(0.09, 0.2, 0.09, GOLD, e, y + 0.16, 0));
}

export function mobModel(def) {
  def = def || {};
  const c = def.color ?? 0x88aa66, elem = elemOf(def.elem), sc = (def.scale || 1) * (def.small ? 0.7 : 1);
  const X = { c, dark: shade(c, 0.7), darker: shade(c, 0.48), light: shade(c, 1.3), acc: def.accent ?? null, hasAcc: def.accent != null, elem, big: sc >= 1.9,
    eye: elem ? EGEM[elem] : def.accent ?? (def.model === 'flyer' ? 0xffffff : def.model === 'blob' ? 0xffffff : 0xff4040) };
  const R = (MOB[def.model] || MOB.biped)(def, X), g = R.g, h0 = R.h, r0 = R.r;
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
  if (elem) {
    motes = pivot(0, h0 * 0.55, 0); motes.rotation.z = 0.22;
    const n = X.big ? 5 : 3, rr = r0 + 0.24;
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2; motes.add(rot(B(0.1, 0.1, 0.1, i % 2 && elem === 'wind' ? 0xb48cff : ELEM_COLORS[elem], S(a) * rr, 0, C(a) * rr, 1), 0.6, 0.6, 0)); }
    g.add(motes);
  }
  const base = R.anim, hs = h0 * 1.05;
  g.userData.anim = !ring && !motes ? (t, moving, atk) => base(t, moving, atk || 0) : (t, moving, atk) => {
    base(t, moving, atk || 0);
    if (motes) motes.rotation.y = t * 1.8;
    if (ring) {
      ring.rotation.y = -t * 1.3;
      for (let i = 0; i < 4; i++) { const k = (t * 0.5 + i * 0.25) % 1, m = sparks[i]; m.position.y = k * hs; m.scale.setScalar(1.1 - k * 0.8); }
    }
  };
  g.scale.setScalar(sc);
  g.userData.s = sc; g.userData.h = h * sc; g.userData.r = Math.min(1.4, r0 * sc);
  g.userData.anim(0, false, 0);
  return bake(g);
}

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
  basket: (c, t) => [B(0.3, 0.16, 0.24, c, 0, -0.14, 0.08), B(0.04, 0.14, 0.04, c, 0, -0.03, 0.08), B(0.14, 0.1, 0.12, t, -0.06, -0.04, 0.06), B(0.1, 0.08, 0.1, 0xd8a050, 0.08, -0.05, 0.1)],
};
// s: { shirt, pants, hair, skin, wide, hs, sleeveLen, boot, glove, eye, blush, scale,
//      hat:[kind,c,t], beard:c|[c,'long'], apron:c, robe:[c,t], skirt:c, cape:c, pack:[c,t], scarf:c, belt:c, collar:c, vest:c, buttons:c, epaul:c, veil:c, bow:1, tool:[kind,c,t], toolTilt }
function dress(s) {
  const g = humanoid({ boot: 0x3a2a1c, ...s }), p = g.userData.parts, t = p.torso, h = p.head, W = p.W;
  if (s.robe) { t.add(B(0.6 * W, 0.52, 0.4, s.robe[0], 0, -0.2, 0), B(0.64 * W, 0.06, 0.44, s.robe[1], 0, -0.45, 0), B(0.1, 0.5, 0.03, s.robe[1], 0, 0.3, 0.155)); p.stride = 0.5; }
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
  if (s.cape) { p.cape = pivot(0, 0.62, -0.17, B(0.6 * W, 0.8, 0.04, s.cape, 0, -0.4, -0.02)); t.add(p.cape, B(0.66 * W, 0.1, 0.4, s.cape, 0, 0.62, -0.01)); }
  if (s.hat) HATS[s.hat[0]](h, s.hat[1], s.hat[2] ?? shade(s.hat[1], 0.7));
  if (s.veil) h.add(B(0.46, 0.17, 0.04, s.veil, 0, 0.09, 0.225));
  if (s.beard) {
    const [c, long] = Array.isArray(s.beard) ? s.beard : [s.beard];
    h.add(B(0.36, 0.18, 0.08, c, 0, 0.04, 0.2), B(0.22, 0.04, 0.03, c, 0, 0.14, 0.23), B(0.05, 0.2, 0.2, c, -0.235, 0.12, 0.1), B(0.05, 0.2, 0.2, c, 0.235, 0.12, 0.1));
    if (long) h.add(B(0.28, 0.24, 0.07, c, 0, -0.14, 0.2), B(0.16, 0.12, 0.06, c, 0, -0.3, 0.2));
  }
  if (s.tool) {
    const [k, c, r] = s.tool, w = hold(p.armR, ...TOOLS[k](c ?? WOOD, r ?? 0xffd060));
    const fwd = k === 'hammer' || k === 'axe' || k === 'sword' || k === 'spyglass';
    w.rotation.x = fwd ? -0.4 : 0; w.userData.rx = w.rotation.x;
    p.weapon = w; p.wUp = fwd ? -PI / 2 : k === 'staff' || k === 'spear' || k === 'fork' ? 0 : null;
  }
  if (s.scale) g.scale.setScalar(s.scale);
  return g;
}
const NPC = {
  elder: { shirt: 0x6a4aa0, pants: 0x4a3470, hair: 0xe8e8e8, skin: 0xe6c09a, hs: 'long', brow: 0xe8e8e8, beard: [0xf0f0f0, 1], robe: [0x6a4aa0, GOLD], collar: 0x8a6ac0, hat: ['circlet', GOLD, 0x8fd14f], cuffs: GOLD, tool: ['staff', 0x8a6a3e, 0xffe680] },
  smith: { shirt: 0x6a4a3a, pants: 0x33333a, hair: 0xb84a24, skin: 0xd8a47c, wide: true, sleeveLen: 0.18, glove: 0x3a3a40, beard: 0xb84a24, apron: 0x4a3a30, belt: 0x2a2420, hat: ['bandana', 0xb83030], tool: ['hammer', WOOD, 0x4a4a54] },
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
