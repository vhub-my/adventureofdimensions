// Adventure of Dimensions — seasonal Christmas decorations for Valley City (December, or ?xmas=1 for testing).
// Everything here is plain three.js meshes added to the scene (never world blocks), so the saved world is untouched
// and dispose() removes it all. Static pieces are baked per area into one vertex-coloured mesh (+ one mesh for the
// twinkling bulbs + one additive point cloud for their glow), so the whole city costs ~30 draw calls.
//   isHolidaySeason(date)  true from Dec 1 to Dec 31 (local time), or with ?xmas=1 (?xmas=0 forces it off)
//   new Holiday(scene, world).build() / .update(dt, time, camPos) / .dispose()
import * as THREE from 'three';

export function isHolidaySeason(date = new Date()) {
  try {
    const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('xmas') : null;
    if (q === '1') return true;
    if (q === '0') return false;
  } catch (e) { /* no location */ }
  return date.getMonth() === 11;
}

const PI = Math.PI, TAU = PI * 2;
const COL = {
  pine: 0x1d6b34, pine2: 0x27803f, pine3: 0x175a2c, snow: 0xf4f8ff, trunk: 0x6b4426, wood: 0x7a5232, darkwood: 0x4a3020,
  red: 0xd42a2a, darkred: 0x9c1c22, white: 0xfafafa, gold: 0xffc93c, wire: 0x1f3a22, black: 0x1b1b1f, carrot: 0xff8a1c,
  holly: 0x2a8a3c, holly2: 0x1e6e30, berry: 0xe8202a,
};
const BAUBLES = [0xe02a2a, 0xffc832, 0x2f7bff, 0xd6dde8, 0xb04ce0, 0xff5fa8, 0x22c2c2];
const PRESENTS = [[0xd42a2a, 0xffd34a], [0x2f6fe0, 0xfafafa], [0x2aa84a, 0xd42a2a], [0x9a45d6, 0xffd34a], [0xf2c230, 0xd42a2a], [0xfafafa, 0x2aa84a], [0xff6fa8, 0xfafafa]];
const PAL = [0xff3a3a, 0xffd23a, 0x3a9bff, 0x3aff6a, 0xff5ae0]; // the bulbs cycle through these

// ---------------------------------------------------------------- box mesher
const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const CORN = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler();
const _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _n = new THREE.Vector3(), _c = new THREE.Color();
const UPV = new THREE.Vector3(0, 1, 0);

// kind 'lit': position, normal, color, emc (emissive rgb), sw (sway phase, amplitude)
// kind 'bulb': position, normal, color, tw (twinkle phase, mode: 0 cycle palette, 1 own colour)
class Mesher {
  constructor(kind) {
    this.kind = kind; this.P = []; this.N = []; this.C = []; this.A = []; this.I = []; this.n = 0;
    this.G = null; this.Gq = new THREE.Quaternion();
  }
  // run fn with every box placed in a local frame at (x, y, z) turned by ry
  grp(x, y, z, ry, fn) {
    const g = new THREE.Matrix4(), gq = new THREE.Quaternion().setFromAxisAngle(UPV, ry);
    g.compose(new THREE.Vector3(x, y, z), gq, new THREE.Vector3(1, 1, 1));
    const pg = this.G, pq = this.Gq; this.G = g; this.Gq = gq; fn(); this.G = pg; this.Gq = pq;
  }
  // box of size (w, h, d) centred at (x, y, z); o: { rx, ry, rz, q, e (glow 0..1), ec, sw: [phase, amp], tw: [phase, mode] }
  box(w, h, d, color, x, y, z, o = {}) {
    if (o.q) _q.copy(o.q); else _q.setFromEuler(_e.set(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ'));
    _m.compose(_p.set(x, y, z), _q, _s.set(w, h, d));
    if (this.G) { _m.premultiply(this.G); _q2.copy(this.Gq).multiply(_q); } else _q2.copy(_q);
    _c.setHex(color);
    const cr = _c.r, cg = _c.g, cb = _c.b;
    let a0 = 0, a1 = 0, a2 = 0, a3 = 0, a4 = 0;
    if (this.kind === 'lit') {
      if (o.e) { _c.setHex(o.ec ?? color); a0 = _c.r * o.e; a1 = _c.g * o.e; a2 = _c.b * o.e; }
      if (o.sw) { a3 = o.sw[0]; a4 = o.sw[1]; }
    } else if (o.tw) { a0 = o.tw[0]; a1 = o.tw[1]; }
    for (const [n, u, v] of FACES) {
      _n.set(n[0], n[1], n[2]).applyQuaternion(_q2);
      for (const [su, sv] of CORN) {
        _v.set(n[0] * 0.5 + u[0] * su * 0.5 + v[0] * sv * 0.5, n[1] * 0.5 + u[1] * su * 0.5 + v[1] * sv * 0.5, n[2] * 0.5 + u[2] * su * 0.5 + v[2] * sv * 0.5).applyMatrix4(_m);
        this.P.push(_v.x, _v.y, _v.z); this.N.push(_n.x, _n.y, _n.z); this.C.push(cr, cg, cb);
        if (this.kind === 'lit') this.A.push(a0, a1, a2, a3, a4); else this.A.push(a0, a1);
      }
      const b = this.n; this.I.push(b, b + 1, b + 2, b, b + 2, b + 3); this.n += 4;
    }
  }
  // a square rod of thickness t from point a to point b
  seg(a, b, t, color, o = {}) {
    _v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const L = _v.length(); if (L < 1e-4) return;
    const q = new THREE.Quaternion().setFromUnitVectors(UPV, _v.multiplyScalar(1 / L));
    this.box(t, L + t * 0.3, t, color, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, { ...o, q });
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3));
    if (this.kind === 'lit') {
      const A = this.A, nv = this.n, emc = new Float32Array(nv * 3), sw = new Float32Array(nv * 2);
      for (let i = 0; i < nv; i++) { emc[i * 3] = A[i * 5]; emc[i * 3 + 1] = A[i * 5 + 1]; emc[i * 3 + 2] = A[i * 5 + 2]; sw[i * 2] = A[i * 5 + 3]; sw[i * 2 + 1] = A[i * 5 + 4]; }
      g.setAttribute('emc', new THREE.BufferAttribute(emc, 3));
      g.setAttribute('sw', new THREE.BufferAttribute(sw, 2));
    } else g.setAttribute('tw', new THREE.Float32BufferAttribute(this.A, 2));
    g.setIndex(this.n > 65535 ? new THREE.Uint32BufferAttribute(this.I, 1) : new THREE.Uint16BufferAttribute(this.I, 1));
    g.computeBoundingSphere();
    return g;
  }
}

// GLSL shared by the bulb mesh and the glow points: the colour of a bulb (palette chase or own colour) and its twinkle
const TWINKLE = `
  float hk = mod(floor(uT * 1.15) + tw.x, 5.0);
  vec3 pc = uPal[0]; if (hk >= 0.5) pc = uPal[1]; if (hk >= 1.5) pc = uPal[2]; if (hk >= 2.5) pc = uPal[3]; if (hk >= 3.5) pc = uPal[4];
  vec3 bc = tw.y > 0.5 ? color : pc;
  float tws = 0.62 + 0.38 * sin(uT * 2.3 + tw.x * 1.91);
`;

function radialTexture(n, stops) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [o, s] of stops) gr.addColorStop(o, s);
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Holiday {
  constructor(scene, world) {
    this.scene = scene; this.world = world;
    this.root = null; this.areas = []; this.built = false;
    this.U = { uT: { value: 0 }, uDark: { value: 0 }, uPal: { value: PAL.map((h) => new THREE.Color(h)) }, uPx: { value: 400 } };
    this.snowOn = 0;
  }

  // ------------------------------------------------------------ materials
  makeMaterials() {
    const U = this.U;
    const lit = new THREE.MeshLambertMaterial({ vertexColors: true });
    lit.onBeforeCompile = (sh) => {
      sh.uniforms.uT = U.uT;
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec3 emc;\nattribute vec2 sw;\nvarying vec3 vEmc;\nuniform float uT;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEmc = emc;\nif (sw.y > 0.0) { transformed.x += sin(uT * 1.7 + sw.x) * sw.y; transformed.z += cos(uT * 1.3 + sw.x * 1.37) * sw.y; }');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vEmc;')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += vEmc;');
    };
    lit.customProgramCacheKey = () => 'aod-xmas-lit';
    const bulb = new THREE.MeshBasicMaterial({ vertexColors: true });
    bulb.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { uT: U.uT, uDark: U.uDark, uPal: U.uPal });
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec2 tw;\nuniform float uT, uDark;\nuniform vec3 uPal[5];')
        .replace('#include <color_vertex>', '#include <color_vertex>\n' + TWINKLE + 'vColor.rgb = bc * (0.45 + 0.55 * tws) * (1.0 + 0.5 * uDark);');
    };
    bulb.customProgramCacheKey = () => 'aod-xmas-bulb';
    const glow = new THREE.ShaderMaterial({
      uniforms: { uT: U.uT, uDark: U.uDark, uPal: U.uPal, uPx: U.uPx, uMap: { value: this.dotTex } },
      vertexShader: `attribute vec2 tw; attribute vec3 color; attribute float sz; uniform float uT, uDark, uPx; uniform vec3 uPal[5]; varying vec3 vC;
        void main() {` + TWINKLE + `
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          float d = -mv.z, fade = 1.0 - smoothstep(38.0, 70.0, d);
          vC = bc * tws * fade * (0.22 + 0.78 * uDark);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = clamp(sz * projectionMatrix[1][1] * uPx / max(d, 0.5), 0.0, 96.0);
        }`,
      fragmentShader: `uniform sampler2D uMap; varying vec3 vC; void main() { float a = texture2D(uMap, gl_PointCoord).a; gl_FragColor = vec4(vC * a * 1.5, 1.0); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    this.mats = { lit, bulb, glow };
  }

  area(name) {
    const a = { name, lit: new Mesher('lit'), bulb: new Mesher('bulb'), gp: [], gc: [], gt: [], gs: [], shadow: false };
    this.areas.push(a);
    return a;
  }
  // a glow dot (additive) for a bulb: colour used when mode 1
  glowAt(a, x, y, z, phase, mode = 0, color = 0xffffff, size = 0.55) {
    _c.setHex(color); a.gp.push(x, y, z); a.gc.push(_c.r, _c.g, _c.b); a.gt.push(phase, mode); a.gs.push(size);
  }
  bulbAt(a, x, y, z, idx, s = 0.2, mode = 0, color = 0xffffff) {
    a.lit.box(s * 0.55, s * 0.35, s * 0.55, 0x2b2b2b, x, y + s * 0.55, z); // little socket
    a.bulb.box(s, s * 1.15, s, color, x, y, z, { tw: [idx, mode], ry: 0.6 });
    this.glowAt(a, x, y, z, idx, mode, color, s * 4.0);
  }
  // a light string from A to B sagging by `sag`; returns the next bulb index
  lightString(a, A, B, sag, idx = 0, o = {}) {
    const L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]);
    const sp = o.spacing || 0.55, n = Math.max(2, Math.ceil(L / 0.35)), nb = Math.max(1, Math.round(L / sp));
    const at = (t) => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t];
    let prev = at(0);
    for (let i = 1; i <= n; i++) { const p = at(i / n); a.lit.seg(prev, p, o.wire || 0.045, COL.wire); prev = p; }
    for (let i = 0; i < nb; i++) {
      const p = at((i + 0.5) / nb);
      this.bulbAt(a, p[0], p[1] - (o.drop ?? 0.13), p[2], idx++, o.size || 0.2, o.mode || 0, o.color);
    }
    return idx;
  }
  // scalloped string over a row of hooks
  scallops(a, hooks, sag, idx = 0, o = {}) {
    for (let i = 0; i + 1 < hooks.length; i++) {
      idx = this.lightString(a, hooks[i], hooks[i + 1], sag, idx, o);
      if (o.hookColor !== undefined) a.lit.box(0.1, 0.1, 0.1, o.hookColor, ...hooks[i]);
    }
    return idx;
  }

  // ------------------------------------------------------------ decorations
  build() {
    if (this.built || !this.world || !this.world.city) return;
    this.built = true;
    const w = this.world, c = w.city;
    this.dotTex = radialTexture(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.55)'], [0.6, 'rgba(255,255,255,0.12)'], [1, 'rgba(255,255,255,0)']]);
    this.makeMaterials();
    this.root = new THREE.Group(); this.root.name = 'holiday';
    const Y = c.gates[0].y; // first air layer of the city
    const M = [Math.floor(c.cx) + 0.5, Math.floor(c.cz) + 0.5]; // centre of the city's middle block
    this.Y = Y; this.M = M;
    const gy = (x, z) => { const g = w.groundBelow(x, Y + 3, z); return g > Y - 3 && g < Y + 3 ? g : Y; };

    // ---- the great tree in the castle square, west of the fountain (clear of the waystone, board, chest and fountain)
    this.tree = [M[0] - 8.5, M[1] + 37.5];
    this.buildTree(this.area('tree'), this.tree[0], Y, this.tree[1]);

    // ---- castle square: light strings between the corner lamps, snowmen with lanterns
    {
      const a = this.area('square');
      let k = 0;
      for (const z of [29, 46]) k = this.lightString(a, [M[0] - 16, Y + 4.08, M[1] + z], [M[0] + 16, Y + 4.08, M[1] + z], 1.05, k, { size: 0.22 });
      for (const [x, z, f] of [[-19, 24, 0.6], [19, 24, -0.6], [-14, 44, 2.3]]) this.snowman(a, M[0] + x, gy(M[0] + x, M[1] + z), M[1] + z, f);
    }

    // ---- the south avenue (castle square -> Heroes' Row -> south gate): candy canes and strings across the street
    {
      const a = this.area('avenue');
      for (const z of [48, 51, 57]) { this.candyCane(a, M[0] - 4, gy(M[0] - 4, M[1] + z), M[1] + z, 0); this.candyCane(a, M[0] + 4, gy(M[0] + 4, M[1] + z), M[1] + z, PI); }
      let k = 0;
      for (const z of [49.5, 58.5]) k = this.lightString(a, [M[0] - 8.5, Y + 3.98, M[1] + z], [M[0] + 8.5, Y + 3.98, M[1] + z], 0.8, k, { size: 0.22 });
    }

    // ---- Heroes' Row: a wreath on every door and lights under every front eave
    if (w.homes) {
      const a = this.area('heroes');
      let k = 0;
      for (const h of Object.values(w.homes)) {
        if (!h || !h.door) continue;
        const [dx, , dz] = h.door, n = dz > h.z ? 1 : -1;
        this.wreath(a, dx, Y + 2.5, dz + n * 0.57, 0, n, 0.46);
        const ez = dz + n * 1.47, hooks = [];
        for (let x = h.x - 4.9; x <= h.x + 4.95; x += 1.65) hooks.push([x, Y + 3.96, ez]);
        k = this.scallops(a, hooks, 0.28, k, { size: 0.18, spacing: 0.5 });
      }
    }

    // ---- the four gates: wreaths on both faces, scalloped lights over the arches and along the wall tops beside them
    for (const g of c.gates) {
      const a = this.area('gate' + g.dir);
      const ax = g.dir === 'E' || g.dir === 'W' ? 'x' : 'z', sg = g.dir === 'S' || g.dir === 'E' ? 1 : -1;
      // P(lat, d, h): lat = sideways offset, d = signed distance outward from the city centre, h = height above Y
      const P = (lat, d, h) => (ax === 'z' ? [M[0] + lat, Y + h, M[1] + sg * d] : [M[0] + sg * d, Y + h, M[1] + lat]);
      const nIn = -sg, nOut = sg;
      const wr = (d, n) => { const p = P(0, d, 8.5); this.wreath(a, p[0], p[1], p[2], ax === 'x' ? n : 0, ax === 'z' ? n : 0, 1.05); };
      wr(61.5 + 0.08 * -1, nIn); wr(71.5 + 0.08, nOut);
      let k = 0;
      for (const [d, off] of [[61.5 - 0.1, 0], [71.5 + 0.1, 0]]) {
        const hooks = []; for (let l = -6.3; l <= 6.31; l += 2.1) hooks.push(P(l, d + off, 7.02));
        k = this.scallops(a, hooks, 0.42, k, { size: 0.22 });
      }
      for (const s of [-1, 1]) { // the curtain wall's inner top edge, from the gate tower to the corner tower
        const hooks = []; for (let l = 14.4; l <= 23.3; l += 2.2) hooks.push(P(s * l, 65.5 - 0.08, 9.98));
        k = this.scallops(a, hooks, 0.5, k, { size: 0.24 });
      }
    }

    // ---- the castle front: a garland round the great door, swags along the first band, a sleigh full of presents
    {
      const a = this.area('castle');
      const fz = M[1] + 16.5 + 0.2; // just in front of the keep's south face
      const door = [[-2.95, 0.15], [-2.95, 2.2], [-2.95, 4.2], [-2.45, 5.25], [-1.2, 5.45], [0, 5.5], [1.2, 5.45], [2.45, 5.25], [2.95, 4.2], [2.95, 2.2], [2.95, 0.15]];
      let k = 0;
      const pts = door.map(([x, h]) => [M[0] + x, Y + h, fz]);
      k = this.garland(a, pts, k, 0);
      for (const [x, h] of [[-2.95, 4.5], [0, 5.65], [2.95, 4.5]]) this.bow(a, M[0] + x, Y + h, fz + 0.2, 0, 1, 0.5);
      for (const s of [-1, 1]) {
        const hooks = [4.2, 6.6, 9.0, 11.4].map((x) => [M[0] + s * x, Y + 6.95, fz]);
        for (let i = 0; i + 1 < hooks.length; i++) k = this.garland(a, this.sagPts(hooks[i], hooks[i + 1], 0.75, 7), k, 0);
        for (const h of hooks) this.bow(a, h[0], h[1] + 0.05, fz + 0.2, 0, 1, 0.42);
      }
      this.sleigh(a, M[0] + 6.8, gy(M[0] + 6.8, M[1] + 22.5), M[1] + 22.5, PI);
    }

    // ---- bake every area
    for (const a of this.areas) {
      const objs = [];
      if (a.lit.n) { const m = new THREE.Mesh(a.lit.geometry(), this.mats.lit); m.castShadow = a.shadow; m.receiveShadow = a.shadow; objs.push(m); }
      if (a.bulb.n) objs.push(new THREE.Mesh(a.bulb.geometry(), this.mats.bulb));
      if (a.gp.length) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(a.gp, 3));
        g.setAttribute('color', new THREE.Float32BufferAttribute(a.gc, 3));
        g.setAttribute('tw', new THREE.Float32BufferAttribute(a.gt, 2));
        g.setAttribute('sz', new THREE.Float32BufferAttribute(a.gs, 1));
        g.computeBoundingSphere(); g.boundingSphere.radius += 1;
        const p = new THREE.Points(g, this.mats.glow); p.renderOrder = 3; objs.push(p);
      }
      for (const o of objs) { o.name = 'holiday-' + a.name; o.matrixAutoUpdate = false; o.updateMatrix(); this.root.add(o); }
      a.lit = a.bulb = null; a.gp = a.gc = a.gt = a.gs = null;
    }

    // ---- the star on the tree (pulses) with its halo, and one warm light that glows on the square at night
    {
      const s = new Mesher('lit'), st = new THREE.Group();
      for (const ry of [0, PI / 2]) s.grp(0, 0, 0, ry, () => {
        s.box(0.62, 0.62, 0.3, COL.gold, 0, 0, 0, { rz: PI / 4 });
        for (let i = 0; i < 5; i++) { const an = PI / 2 + i * TAU / 5; s.box(0.34, 0.8, 0.26, COL.gold, Math.cos(an) * 0.52, Math.sin(an) * 0.52, 0, { rz: an - PI / 2 }); }
      });
      const mat = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffb020, emissiveIntensity: 0.7 });
      this.starMat = mat;
      const m = new THREE.Mesh(s.geometry(), mat); st.add(m);
      st.position.set(this.tree[0], Y + 13.55, this.tree[1]);
      this.haloTex = radialTexture(64, [[0, 'rgba(255,240,180,1)'], [0.3, 'rgba(255,210,90,0.5)'], [1, 'rgba(255,190,60,0)']]);
      const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.haloTex, color: 0xffd060, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.6 }));
      halo.scale.setScalar(3.4); halo.position.copy(st.position); halo.renderOrder = 3;
      this.star = st; this.halo = halo;
      this.root.add(st, halo);
      this.light = new THREE.PointLight(0xffb86a, 0, 15, 1.4);
      this.light.position.set(this.tree[0], Y + 4.5, this.tree[1] + 0.5);
      this.root.add(this.light);
    }

    // ---- falling snow (one point cloud that follows the camera while it is inside the city walls)
    {
      const N = 700, R = 24, H = 22;
      this.snowR = R; this.snowH = H;
      const pos = new Float32Array(N * 3), sp = new Float32Array(N * 2);
      for (let i = 0; i < N; i++) {
        pos[i * 3] = (Math.random() * 2 - 1) * R; pos[i * 3 + 1] = Math.random() * H; pos[i * 3 + 2] = (Math.random() * 2 - 1) * R;
        sp[i * 2] = 0.9 + Math.random() * 0.9; sp[i * 2 + 1] = Math.random() * TAU;
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
      g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), R * 1.6);
      this.flakeTex = radialTexture(32, [[0, 'rgba(255,255,255,1)'], [0.45, 'rgba(255,255,255,0.9)'], [1, 'rgba(255,255,255,0)']]);
      const mat = new THREE.PointsMaterial({ color: 0xffffff, size: 0.12, map: this.flakeTex, transparent: true, depthWrite: false, opacity: 0, sizeAttenuation: true });
      mat.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <fog_vertex>', '#include <fog_vertex>\ngl_PointSize *= smoothstep(1.3, 3.0, -mvPosition.z);'); }; // no giant flakes on the lens
      mat.customProgramCacheKey = () => 'aod-xmas-snow';
      this.snow = new THREE.Points(g, mat); this.snow.visible = false; this.snow.name = 'holiday-snow'; this.snow.renderOrder = 2;
      this.snowSp = sp; this.snowInit = false;
      this.root.add(this.snow);
    }
    this.scene.add(this.root);
  }

  // the great tree: tiered boxes, snow on the branch tips, baubles, a spiral of lights and presents underneath
  buildTree(a, tx, Y, tz) {
    a.shadow = true;
    const L = a.lit;
    L.box(1.0, 1.5, 1.0, COL.trunk, tx, Y + 0.75, tz);
    const tiers = [[2.9, 1.1], [2.5, 2.95], [2.1, 4.75], [1.7, 6.5], [1.28, 8.2], [0.88, 9.85]];
    const slabs = []; // [half width, y0, y1]
    let bi = 0;
    tiers.forEach(([r, yb], t) => {
      for (let j = 0; j < 3; j++) {
        const s = r * (1 - j * 0.25), y0 = yb + j * 0.6, h = 0.8;
        const col = j === 1 ? COL.pine2 : t % 2 ? COL.pine3 : COL.pine;
        L.box(2 * s, h, 2 * s, col, tx, Y + y0 + h / 2, tz, { ry: t * 0.4 });
        L.box(2 * s * 0.9, h - 0.04, 2 * s * 0.9, col, tx, Y + y0 + h / 2, tz, { ry: t * 0.4 + PI / 4 });
        slabs.push([s, y0, y0 + h, t * 0.4]);
        if (j === 0) { // snow resting on the lowest branches of each tier
          L.box(2 * s * 0.98, 0.1, 2 * s * 0.98, COL.snow, tx, Y + y0 + h + 0.03, tz, { ry: t * 0.4 });
          L.box(2 * s * 0.88, 0.1, 2 * s * 0.88, COL.snow, tx, Y + y0 + h + 0.03, tz, { ry: t * 0.4 + PI / 4 });
          // baubles hanging from the eight corners
          const size = 0.42 - t * 0.035;
          for (let k = 0; k < 8; k++) {
            const sq = k % 2, an = t * 0.4 + (sq ? PI / 4 : 0) + PI / 4 + Math.floor(k / 2) * PI / 2, rr = s * (sq ? 0.9 : 1) * Math.SQRT2 * 0.93;
            const bx = tx + Math.cos(an) * rr, bz = tz + Math.sin(an) * rr, by = Y + y0 - size * 0.45;
            const col2 = BAUBLES[(bi++ * 3 + t) % BAUBLES.length], sw = [bi * 1.3, 0.035];
            L.box(size, size, size, col2, bx, by, bz, { ry: an, e: 0.18, sw });
            L.box(size * 0.4, 0.08, size * 0.4, COL.gold, bx, by + size * 0.55, bz, { ry: an, sw });
          }
        } else if (j === 1 && t < 5) { // and a few on the faces of the middle layer
          for (let k = 0; k < 4; k++) {
            const an = t * 0.4 + k * PI / 2 + 0.3, rr = s * 1.0, size = 0.28;
            const bx = tx + Math.cos(an) * rr, bz = tz + Math.sin(an) * rr;
            L.box(size, size, size, BAUBLES[(bi++ * 5) % BAUBLES.length], bx, Y + y0 + 0.2, bz, { ry: an, e: 0.18, sw: [bi * 0.7, 0.02] });
          }
        }
      }
    });
    L.box(0.42, 1.0, 0.42, COL.pine2, tx, Y + 12.2, tz);
    L.box(0.2, 0.5, 0.2, COL.gold, tx, Y + 12.85, tz);
    // the light spiral hugs the outside of the branches
    const surf = (an, h) => {
      let best = 0.3;
      for (const [s, y0, y1, ry] of slabs) {
        if (h < y0 - 0.05 || h > y1 + 0.05) continue;
        for (const [ss, rot] of [[s, ry], [s * 0.9, ry + PI / 4]]) {
          const d = an - rot, r = ss / Math.max(Math.abs(Math.cos(d)), Math.abs(Math.sin(d)));
          if (r > best) best = r;
        }
      }
      return best;
    };
    const turns = 4.5, h0 = 1.45, h1 = 11.6;
    let prev = null, k = 0, acc = 0;
    for (let i = 0; i <= 420; i++) {
      const t = i / 420, an = t * turns * TAU, h = h0 + (h1 - h0) * t, r = surf(an, h) + 0.1;
      const p = [tx + Math.cos(an) * r, Y + h, tz + Math.sin(an) * r];
      if (prev) {
        a.lit.seg(prev, p, 0.05, COL.wire);
        acc += Math.hypot(p[0] - prev[0], p[1] - prev[1], p[2] - prev[2]);
        if (acc > 0.5) { acc = 0; this.bulbAt(a, p[0], p[1] - 0.08, p[2], k++, 0.24); }
      }
      prev = p;
    }
    // presents tucked under the lowest branches
    const gifts = [[0.2, 2.3, 0.8, 0.6, 0.7], [0.9, 2.0, 0.6, 0.9, 0.6], [1.7, 2.5, 1.0, 0.55, 0.7], [2.5, 2.2, 0.7, 0.75, 0.7], [3.2, 2.45, 0.9, 0.5, 0.9],
      [4.0, 2.1, 0.6, 0.6, 0.6], [4.75, 2.4, 0.95, 0.8, 0.75], [5.55, 2.2, 0.7, 0.45, 0.7], [1.3, 1.45, 0.55, 1.0, 0.55], [3.6, 1.45, 0.6, 0.85, 0.6], [5.1, 1.5, 0.5, 0.95, 0.5]];
    gifts.forEach(([an, r, w, h, d], i) => this.present(a, tx + Math.cos(an) * r, Y, tz + Math.sin(an) * r, w, h, d, PRESENTS[i % PRESENTS.length], an + 0.3));
  }

  present(a, x, y, z, w, h, d, [col, rib], ry = 0) {
    const L = a.lit;
    L.grp(x, y, z, ry, () => {
      L.box(w, h, d, col, 0, h / 2, 0);
      L.box(w + 0.03, h + 0.03, 0.12, rib, 0, h / 2, 0);
      L.box(0.12, h + 0.03, d + 0.03, rib, 0, h / 2, 0);
      L.box(0.2, 0.14, 0.12, rib, -0.09, h + 0.08, 0, { rz: 0.5 });
      L.box(0.2, 0.14, 0.12, rib, 0.09, h + 0.08, 0, { rz: -0.5 });
      L.box(0.09, 0.09, 0.14, rib, 0, h + 0.06, 0);
    });
  }

  // a striped candy cane, hook curling toward local +x (turned by ry)
  candyCane(a, x, y, z, ry) {
    const L = a.lit, s = 0.24;
    L.grp(x, y, z, ry, () => {
      L.box(0.5, 0.08, 0.5, COL.snow, 0, 0.04, 0);
      for (let i = 0; i < 9; i++) L.box(s, s + 0.01, s, i % 2 ? COL.white : COL.red, 0, s / 2 + i * s, 0);
      const top = 9 * s, R = 0.36;
      for (let k = 0; k <= 6; k++) {
        const an = PI - k * PI / 6;
        L.box(s, s * 0.95, s, k % 2 ? COL.red : COL.white, R + R * Math.cos(an), top + R * Math.sin(an), 0, { rz: an - PI / 2 });
      }
      L.box(s, s, s, COL.red, 2 * R, top - s * 0.8, 0);
      L.box(s * 1.15, 0.07, s * 1.15, COL.snow, R, top + R + s / 2 + 0.02, 0); // a pinch of snow on the curve
      L.box(0.12, 0.08, 0.3, COL.holly, 0.1, top - 0.6, 0.13, { ry: 0.5 }); // holly sprig with berries
      L.box(0.08, 0.08, 0.08, COL.berry, 0.16, top - 0.55, 0.24);
    });
  }

  // a snowman holding a lantern, facing local +z turned by ry
  snowman(a, x, y, z, ry) {
    const L = a.lit;
    let lx = 0, ly = 0, lz = 0;
    L.grp(x, y, z, ry, () => {
      const ball = (r, cy) => {
        L.box(2 * r, 1.5 * r, 1.5 * r, COL.snow, 0, cy, 0); L.box(1.5 * r, 2 * r, 1.5 * r, COL.snow, 0, cy, 0); L.box(1.5 * r, 1.5 * r, 2 * r, COL.snow, 0, cy, 0);
      };
      L.box(1.5, 0.1, 1.4, COL.snow, 0, 0.05, 0);
      ball(0.5, 0.52); ball(0.38, 1.28); ball(0.28, 1.86);
      for (const sx of [-0.1, 0.1]) L.box(0.08, 0.08, 0.05, COL.black, sx, 1.93, 0.29);
      L.box(0.09, 0.09, 0.32, COL.carrot, 0, 1.85, 0.42);
      for (const by of [1.12, 1.3, 1.48]) L.box(0.08, 0.08, 0.05, COL.black, 0, by, 0.39);
      L.box(0.62, 0.06, 0.62, COL.black, 0, 2.14, 0); L.box(0.4, 0.38, 0.4, COL.black, 0, 2.35, 0); L.box(0.42, 0.08, 0.42, COL.red, 0, 2.22, 0);
      L.box(0.6, 0.14, 0.6, COL.red, 0, 1.6, 0); L.box(0.15, 0.4, 0.06, COL.red, 0.17, 1.42, 0.32, { rz: 0.15 });
      L.seg([-0.33, 1.3, 0], [-0.82, 1.68, 0.05], 0.07, COL.darkwood); L.seg([-0.68, 1.58, 0.04], [-0.78, 1.82, 0.04], 0.05, COL.darkwood);
      L.seg([0.33, 1.3, 0], [0.78, 1.42, 0.18], 0.07, COL.darkwood);
      L.box(0.03, 0.14, 0.03, COL.black, 0.8, 1.36, 0.2);
      L.box(0.24, 0.06, 0.24, COL.black, 0.8, 1.26, 0.2); L.box(0.24, 0.06, 0.24, COL.black, 0.8, 0.95, 0.2);
      L.box(0.18, 0.26, 0.18, 0xffd27a, 0.8, 1.1, 0.2, { e: 1.0, ec: 0xffb347 });
    });
    const cr = Math.cos(ry), sr = Math.sin(ry);
    lx = x + 0.8 * cr + 0.2 * sr; ly = y + 1.1; lz = z - 0.8 * sr + 0.2 * cr;
    this.glowAt(a, lx, ly, lz, 3.3, 1, 0xffb040, 1.2);
  }

  // a wreath of holly in the plane facing (nx, nz), with berries and a red bow at the bottom
  wreath(a, x, y, z, nx, nz, R) {
    const L = a.lit, ry = Math.atan2(nx, nz), N = 14;
    L.grp(x, y, z, ry, () => {
      for (let i = 0; i < N; i++) {
        const an = i * TAU / N;
        L.box(R * 0.62, R * 0.44, R * 0.26, i % 2 ? COL.holly : COL.holly2, Math.cos(an) * R * 0.78, Math.sin(an) * R * 0.78, 0, { rz: an + PI / 2 });
        if (i % 3 === 1) L.box(R * 0.14, R * 0.14, R * 0.12, COL.berry, Math.cos(an + 0.2) * R * 0.8, Math.sin(an + 0.2) * R * 0.8, R * 0.17, { e: 0.2 });
        if (i % 4 === 3) L.box(R * 0.12, R * 0.12, R * 0.12, COL.gold, Math.cos(an - 0.15) * R * 0.66, Math.sin(an - 0.15) * R * 0.66, R * 0.16, { e: 0.2 });
      }
    });
    this.bow(a, x + nx * R * 0.12, y - R * 0.78, z + nz * R * 0.12, nx, nz, R * 0.9);
  }

  bow(a, x, y, z, nx, nz, s) {
    const L = a.lit, ry = Math.atan2(nx, nz);
    L.grp(x, y, z, ry, () => {
      L.box(s * 0.5, s * 0.34, s * 0.14, COL.red, -s * 0.24, s * 0.05, 0.02, { rz: -0.45 });
      L.box(s * 0.5, s * 0.34, s * 0.14, COL.red, s * 0.24, s * 0.05, 0.02, { rz: 0.45 });
      L.box(s * 0.18, s * 0.2, s * 0.18, COL.darkred, 0, 0, 0.05);
      L.box(s * 0.12, s * 0.42, s * 0.08, COL.red, -s * 0.1, -s * 0.26, 0.03, { rz: -0.3 });
      L.box(s * 0.12, s * 0.42, s * 0.08, COL.red, s * 0.1, -s * 0.26, 0.03, { rz: 0.3 });
    });
  }

  sagPts(A, B, sag, n) {
    const pts = [];
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t]); }
    return pts;
  }
  // a thick fir garland through the points, with a bulb now and then
  garland(a, pts, idx, _r) {
    let acc = 0, j = 0;
    for (let i = 0; i + 1 < pts.length; i++) {
      const A = pts[i], B = pts[i + 1], L = Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), n = Math.max(1, Math.ceil(L / 0.22));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t];
        const sz = 0.3 + ((j * 7) % 3) * 0.03;
        a.lit.box(sz, sz, sz * 0.8, j % 2 ? COL.holly : COL.holly2, p[0], p[1], p[2], { rx: (j % 3) * 0.3, ry: (j % 2) * 0.6, rz: j * 0.7 });
        j++; acc += L / n;
        if (acc > 0.75) { acc = 0; this.bulbAt(a, p[0], p[1] - 0.05, p[2] + 0.17, idx++, 0.17); }
      }
    }
    return idx;
  }

  // Santa's sleigh, front toward local +x (turned by ry), loaded with a sack and presents
  sleigh(a, x, y, z, ry) {
    const L = a.lit;
    L.grp(x, y, z, ry, () => {
      for (const sz of [-0.62, 0.62]) {
        L.box(2.7, 0.1, 0.12, COL.gold, -0.1, 0.06, sz);
        L.seg([1.25, 0.06, sz], [1.62, 0.3, sz], 0.11, COL.gold); L.seg([1.62, 0.3, sz], [1.62, 0.62, sz], 0.11, COL.gold); L.seg([1.62, 0.62, sz], [1.4, 0.78, sz], 0.11, COL.gold);
        for (const sx of [-0.9, 0.7]) L.box(0.1, 0.32, 0.1, COL.gold, sx, 0.25, sz);
      }
      L.box(2.3, 0.62, 1.4, COL.red, -0.1, 0.68, 0);
      L.box(2.34, 0.08, 1.44, COL.gold, -0.1, 0.4, 0);
      L.box(0.45, 0.95, 1.4, COL.red, 1.0, 0.95, 0, { rz: -0.25 }); // the curled front
      L.box(0.12, 0.12, 1.46, COL.gold, 1.2, 1.42, 0);
      L.box(0.35, 1.2, 1.4, COL.red, -1.15, 1.2, 0); // seat back
      L.box(0.12, 0.12, 1.46, COL.gold, -1.15, 1.85, 0);
      for (const sz of [-0.72, 0.72]) L.box(2.3, 0.1, 0.06, COL.gold, -0.1, 0.98, sz);
      L.box(0.8, 0.18, 1.2, 0x2a7a3c, -0.6, 1.05, 0); // seat cushion
      L.box(0.95, 0.95, 0.95, 0x8a5a3a, 0.2, 1.42, 0.05); L.box(0.75, 0.3, 0.75, 0x8a5a3a, 0.2, 2.0, 0.05); // the sack
      L.box(0.16, 0.12, 0.16, COL.gold, 0.2, 2.2, 0.05);
      L.box(0.12, 0.6, 0.12, COL.darkwood, 1.25, 1.75, 0.55); // lantern pole
      L.box(0.26, 0.06, 0.26, COL.black, 1.25, 2.1, 0.55); L.box(0.26, 0.06, 0.26, COL.black, 1.25, 1.75, 0.55);
      L.box(0.2, 0.3, 0.2, 0xffd27a, 1.25, 1.92, 0.55, { e: 1.0, ec: 0xffb347 });
    });
    this.present(a, x + Math.cos(ry) * -0.65 - Math.sin(ry) * 0.3, y + 1.14, z - Math.sin(ry) * -0.65 - Math.cos(ry) * 0.3, 0.5, 0.45, 0.5, PRESENTS[0], 0.3);
    this.present(a, x + Math.cos(ry) * 0.6 + Math.sin(ry) * -0.45, y + 0.99, z - Math.sin(ry) * 0.6 + Math.cos(ry) * -0.45, 0.4, 0.4, 0.4, PRESENTS[1], -0.4);
    this.present(a, x + Math.cos(ry) * -1.8 + Math.sin(ry) * 0.9, y, z - Math.sin(ry) * -1.8 + Math.cos(ry) * 0.9, 0.6, 0.5, 0.6, PRESENTS[3], 0.6);
    this.present(a, x + Math.cos(ry) * -2.0 + Math.sin(ry) * 0.1, y, z - Math.sin(ry) * -2.0 + Math.cos(ry) * 0.1, 0.45, 0.7, 0.45, PRESENTS[4], -0.3);
    const lx = x + Math.cos(ry) * 1.25 + Math.sin(ry) * 0.55, lz = z - Math.sin(ry) * 1.25 + Math.cos(ry) * 0.55;
    this.glowAt(a, lx, y + 1.92, lz, 1.7, 1, 0xffb040, 1.3);
  }

  // ------------------------------------------------------------ per frame
  update(dt, time, camPos) {
    if (!this.built) return;
    const U = this.U;
    U.uT.value = time;
    // how dark it is, from the ambient sky colour js/sky.js feeds the world materials
    const sk = this.world.lightU && this.world.lightU.uSkyCol ? this.world.lightU.uSkyCol.value : null;
    const lum = sk ? sk.r * 0.3 + sk.g * 0.5 + sk.b * 0.2 : 0.5;
    const dark = Math.min(1, Math.max(0, (0.45 - lum) / 0.25));
    U.uDark.value = this.dk0 ? U.uDark.value + (dark - U.uDark.value) * Math.min(1, dt * 2) : dark; this.dk0 = true;
    const dk = U.uDark.value;
    if (typeof window !== 'undefined') U.uPx.value = (window.innerHeight || 600) * Math.min(window.devicePixelRatio || 1, 2) * 0.5;
    // the star pulses and turns slowly
    const pulse = 0.5 + 0.5 * Math.sin(time * 2.2);
    this.star.rotation.y = time * 0.5;
    this.star.scale.setScalar(1 + pulse * 0.1);
    this.starMat.emissiveIntensity = 0.55 + 0.45 * pulse + dk * 0.4;
    this.halo.material.opacity = (0.35 + dk * 0.55) * (0.7 + 0.3 * pulse);
    this.halo.scale.setScalar(3.0 + pulse * 0.8 + dk * 1.2);
    this.light.intensity = dk * (9 + 2 * Math.sin(time * 3.1) * Math.sin(time * 1.7));
    // snow, only while the camera is inside the city walls
    if (!camPos) return;
    const inC = this.world.inCity ? this.world.inCity(camPos.x, camPos.z) : false;
    const sn = this.snow, mat = sn.material;
    mat.opacity += ((inC ? 0.9 : 0) - mat.opacity) * Math.min(1, dt * 1.5);
    if (mat.opacity < 0.02) { sn.visible = false; this.snowInit = false; return; }
    sn.visible = true;
    const pa = sn.geometry.attributes.position, p = pa.array, sp = this.snowSp, R = this.snowR, H = this.snowH, N = pa.count;
    const cx = camPos.x, cy = camPos.y - 7, cz = camPos.z;
    if (!this.snowInit) { // scatter around the camera
      this.snowInit = true;
      for (let i = 0; i < N; i++) { p[i * 3] = cx + (Math.random() * 2 - 1) * R; p[i * 3 + 1] = cy + Math.random() * H; p[i * 3 + 2] = cz + (Math.random() * 2 - 1) * R; }
    }
    const d = Math.min(dt, 0.1), wx = Math.sin(time * 0.23) * 0.35;
    for (let i = 0; i < N; i++) {
      const o = i * 3, v = sp[i * 2], ph = sp[i * 2 + 1];
      let x = p[o] + (wx + Math.sin(time * 1.1 + ph) * 0.3) * d, y = p[o + 1] - v * d, z = p[o + 2] + Math.cos(time * 0.9 + ph) * 0.3 * d;
      if (y < cy) y += H; else if (y > cy + H) y -= H;
      if (x < cx - R) x += 2 * R; else if (x > cx + R) x -= 2 * R;
      if (z < cz - R) z += 2 * R; else if (z > cz + R) z -= 2 * R;
      p[o] = x; p[o + 1] = y; p[o + 2] = z;
    }
    pa.needsUpdate = true;
    sn.geometry.boundingSphere.center.set(cx, cy + H / 2, cz);
  }

  dispose() {
    if (!this.root) { this.built = false; return; }
    this.scene.remove(this.root);
    const mats = new Set();
    this.root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) mats.add(o.material);
    });
    for (const m of mats) m.dispose();
    for (const m of Object.values(this.mats || {})) m.dispose();
    for (const t of [this.dotTex, this.haloTex, this.flakeTex]) if (t) t.dispose();
    if (this.light) this.light.dispose();
    this.root = null; this.areas = []; this.star = this.halo = this.light = this.snow = null; this.built = false;
  }
}
