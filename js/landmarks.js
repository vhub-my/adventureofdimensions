// Adventure of Dimensions — far landmarks and road signs (world v6, docs/WORLD_V6.md 1.6).
// Phones only load the chunks within 64 blocks, so the tall landmark of each dimension (world.landmarks: the keep, the
// Elder Tree, the pyramid, the lighthouse, the Summit Crown, the Lantern Spire, Frostfang, the Prism, Mount Cinder,
// the Void Throne) is drawn far away as a low-poly impostor: all of them in one merged mesh with vertex colours, one
// draw call, fog only partly applied so they show through the haze. An impostor hides itself once its real blocks are
// in the loaded radius. Road signposts (world.signs) get a text sprite when the hero is within 24 blocks.
import * as THREE from 'three';

// per kind: [parts] with each part = [shape, radius bottom, radius top, height fraction from, to, colour, sides]
const KIND = {
  keep: [['box', 16, 16, 0, 0.45, 0xb9b2a6], ['box', 9, 9, 0.45, 0.8, 0xc9c2b6], ['cone', 7, 0, 0.8, 1, 0x4a5a7a, 4]],
  tree: [['cyl', 3, 2.2, 0, 0.7, 0x6b4a2a, 6], ['ball', 11, 11, 0.55, 1, 0xe0b440, 7]],
  pyramid: [['cone', 15, 0, 0, 1, 0xe0c890, 4]],
  lighthouse: [['cyl', 3, 2.6, 0, 0.8, 0xe8e4dc, 8], ['cyl', 2.6, 2.6, 0.8, 0.92, 0xfff2a0, 8], ['cone', 2.8, 0, 0.92, 1, 0xa04030, 8]],
  crown: [['cone', 22, 8, 0, 0.75, 0x8c8c94, 7], ['cone', 8, 0, 0.75, 1, 0xf0f0f4, 7]],
  spire: [['box', 2.5, 2.5, 0, 0.9, 0x5a5a66], ['box', 1.6, 1.6, 0.9, 1, 0x80ffd0]],
  ice: [['cone', 6, 0, 0, 1, 0xbfe8ff, 6]],
  prism: [['cone', 1, 7, 0, 0.4, 0x70e8f0, 6], ['cone', 7, 0, 0.4, 1, 0x90f0ff, 6]],
  volcano: [['cone', 70, 12, 0, 0.92, 0x4a3a3a, 9], ['cyl', 12, 9, 0.92, 1, 0xff6020, 9]],
  throne: [['cyl', 8, 6, 0, 0.6, 0x3a2a50, 6], ['cone', 5, 0, 0.6, 1, 0xa060ff, 6]],
};

// The walled city seen from afar: the two octagonal curtain walls and their towers (numbers from js/world/city.js: wall
// bands C_IN0..C_IN1 = 66..70 and C_WALL0..C_WALL1 = 132..137 in octagon distance, wall height 10 / 12, tower [a, b, radius,
// top, cap] as offsets from the centre, mirrored eight ways). Hidden fragment by fragment where the real blocks are loaded.
const CITY_WALLS = [
  { w0: 66, w1: 70, h: 10, col: 0xb9b2a6, towers: [[68, 28.17, 5, 15, 13], [9.5, 67.5, 4.6, 17, 12]] },
  { w0: 132, w1: 137, h: 12, col: 0xb9b2a6, towers: [[134.5, 32.6, 4.6, 16, 12], [134.5, 55.7, 5.5, 18, 14], [114.8, 75.4, 4.6, 16, 12], [95.1, 95.1, 5.5, 18, 14], [9.5, 134.5, 4.6, 20, 12]] },
];
function cityWallsGeometry(cx, cz, y) { // y = first air layer of the city (the ground block is y - 1)
  const pos = [], col = [], c = new THREE.Color(), T = Math.SQRT2 - 1;
  const tri = (a, b, d) => { for (const p of [a, b, d]) { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); } };
  const quad = (a, b, d, e) => { tri(a, b, d); tri(b, e, d); };
  const G = y - 1;
  for (const W of CITY_WALLS) {
    const y1 = G + W.h + 0.7;
    const ring = (r) => [[r, T * r], [T * r, r], [-T * r, r], [-r, T * r], [-r, -T * r], [-T * r, -r], [T * r, -r], [r, -T * r]].map(([x, z]) => [cx + x, cz + z]);
    const o = ring(W.w1 - 0.3), n = ring(W.w0 + 0.3);
    c.setHex(W.col).convertSRGBToLinear();
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8, A = o[i], B = o[j], a = n[i], b = n[j];
      quad([A[0], G, A[1]], [B[0], G, B[1]], [A[0], y1, A[1]], [B[0], y1, B[1]]); // outer face
      quad([b[0], G, b[1]], [a[0], G, a[1]], [b[0], y1, b[1]], [a[0], y1, a[1]]); // inner face
      quad([A[0], y1, A[1]], [B[0], y1, B[1]], [a[0], y1, a[1]], [b[0], y1, b[1]]); // wall walk
    }
    c.setHex(0xc9c2b6).convertSRGBToLinear();
    const seen = new Set();
    for (const [a, b, r, top, cap] of W.towers) {
      for (const [dx, dz] of [[a, b], [-a, b], [a, -b], [-a, -b], [b, a], [-b, a], [b, -a], [-b, -a]]) {
        const key = Math.round(dx * 10) + ',' + Math.round(dz * 10); if (seen.has(key)) continue; seen.add(key);
        const x = cx + dx, z = cz + dz, yt = G + top, n8 = 8;
        for (let k = 0; k < n8; k++) {
          const a0 = k / n8 * Math.PI * 2, a1 = (k + 1) / n8 * Math.PI * 2;
          const P0 = [x + Math.cos(a0) * r, z + Math.sin(a0) * r], P1 = [x + Math.cos(a1) * r, z + Math.sin(a1) * r];
          c.setHex(0xc9c2b6).convertSRGBToLinear(); quad([P0[0], G, P0[1]], [P1[0], G, P1[1]], [P0[0], yt, P0[1]], [P1[0], yt, P1[1]]);
          c.setHex(0x4a5a7a).convertSRGBToLinear(); tri([P0[0], yt, P0[1]], [P1[0], yt, P1[1]], [x, yt + cap, z]);
        }
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals(); g.computeBoundingSphere();
  return g;
}

const SIGN_FONT = 32, SIGN_MIN_PX = 11; // canvas px of the sign text; its least height on screen (css px)

export class Landmarks {
  constructor(scene, world) {
    this.scene = scene; this.world = world; this.list = world.landmarks || [];
    this.hide = new Float32Array(16);
    const pos = [], col = [], id = [], c = new THREE.Color();
    const tri = (a, b, d, color, k) => { for (const p of [a, b, d]) { pos.push(p[0], p[1], p[2]); col.push(color.r, color.g, color.b); id.push(k); } };
    this.list.forEach((L, k) => {
      const parts = KIND[L.kind] || KIND.spire, H = Math.max(6, L.top - L.y0);
      for (const [shape, r0, r1, f0, f1, hex, sides0] of parts) {
        c.setHex(hex).convertSRGBToLinear();
        const y0 = L.y0 + H * f0, y1 = L.y0 + H * f1;
        if (shape === 'ball') { // a low-poly canopy: a squashed octahedron-ish ring
          const n = sides0 || 7, cy = (y0 + y1) / 2, ry = (y1 - y0) / 2;
          for (let i = 0; i < n; i++) {
            const a = i / n * Math.PI * 2, b = (i + 1) / n * Math.PI * 2, A = [L.x + Math.cos(a) * r0, cy, L.z + Math.sin(a) * r0], Bp = [L.x + Math.cos(b) * r0, cy, L.z + Math.sin(b) * r0];
            tri([L.x, cy + ry, L.z], Bp, A, c, k); tri([L.x, cy - ry, L.z], A, Bp, c, k);
          }
          continue;
        }
        const n = shape === 'box' ? 4 : sides0 || 6, off = shape === 'box' ? Math.PI / 4 : 0, k0 = shape === 'box' ? Math.SQRT2 : 1;
        for (let i = 0; i < n; i++) {
          const a = off + i / n * Math.PI * 2, b = off + (i + 1) / n * Math.PI * 2;
          const A0 = [L.x + Math.cos(a) * r0 * k0, y0, L.z + Math.sin(a) * r0 * k0], B0 = [L.x + Math.cos(b) * r0 * k0, y0, L.z + Math.sin(b) * r0 * k0];
          const A1 = [L.x + Math.cos(a) * r1 * k0, y1, L.z + Math.sin(a) * r1 * k0], B1 = [L.x + Math.cos(b) * r1 * k0, y1, L.z + Math.sin(b) * r1 * k0];
          tri(A0, A1, B0, c, k); if (r1 > 0) tri(B0, A1, B1, c, k);
          if (r1 > 0) tri([L.x, y1, L.z], B1, A1, c, k); // flat top
        }
      }
    });
    this.tris = pos.length / 9;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('lmId', new THREE.Float32BufferAttribute(id, 1));
    g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    const U = { uHide: { value: this.hide } };
    m.onBeforeCompile = (sh) => {
      sh.uniforms.uHide = U.uHide;
      sh.vertexShader = 'attribute float lmId;\nuniform float uHide[16];\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  if (uHide[int(lmId + 0.5)] > 0.5) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      // far landmarks are only partly fogged so they read through the haze
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogColor, fogFactor )', 'fogColor, fogFactor * 0.35 )'));
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
    scene.add(this.mesh);
    this.ensureWalls();
    this.signs = []; this.signT = 0;
  }
  ensureWalls() {
    if (this.walls) return;
    // the city walls (a child of the landmark mesh: it is hidden with it): each fragment is dropped where real blocks are drawn
    const city = this.world.city;
    if (!(city && city.castle)) return;
    {
      this.wallU = { uWc: { value: new THREE.Vector2() }, uWr: { value: 0 } };
      const wm = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      wm.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, this.wallU);
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vWxz;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWxz = (modelMatrix * vec4(transformed, 1.0)).xz;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vWxz; uniform vec2 uWc; uniform float uWr;').replace('void main() {', 'void main() {\n  if (distance(vWxz, uWc) < uWr) discard;')
          .replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogColor, fogFactor )', 'fogColor, fogFactor * 0.35 )'));
      };
      this.walls = new THREE.Mesh(cityWallsGeometry(city.cx, city.cz, city.castle.top - 52), wm); this.walls.frustumCulled = false; this.walls.renderOrder = -1;
      this.mesh.add(this.walls);
    }
  }
  // px, pz: the centre of the loaded chunks; loadedR: their radius in blocks; cam: the camera, viewH: the view's
  // height in css px (the sign text keeps a readable size on a phone however far the sign is)
  update(px, pz, loadedR, dt = 0.016, cam = null, viewH = 390) {
    if (!this.walls) this.ensureWalls();
    if (this.wallU) { this.wallU.uWc.value.set(px, pz); this.wallU.uWr.value = loadedR; }
    this.list.forEach((L, k) => { this.hide[k] = Math.hypot(L.x - px, L.z - pz) < loadedR - 6 ? 1 : 0; });
    const cx = cam ? cam.position.x : px, cz = cam ? cam.position.z : pz;
    if ((this.signT -= dt) <= 0) { // road sign text: a sprite above each signpost within 24 blocks of the camera
      this.signT = 0.3; this.near = [];
      for (const s of this.world.signs || []) {
        const near = Math.hypot(s.x - cx, s.z - cz) < 24;
        if (near && !s.sprite) s.sprite = this.signSprite(s);
        if (s.sprite) s.sprite.visible = near;
        if (near) this.near.push(s);
      }
    }
    // the sign's text is at least ~11 css px tall: far away the board grows (constant size on screen), close up it is 4.6 blocks wide
    if (cam && this.near) {
      const k = 2 * Math.tan((cam.fov || 70) * Math.PI / 360) * SIGN_MIN_PX / Math.max(200, viewH);
      for (const s of this.near) {
        const sp = s.sprite, d = Math.max(1, Math.hypot(s.x - cx, (s.y + 2) - cam.position.y, s.z - cz)), u = sp.userData;
        const w = Math.max(4.6, d * k * u.W / SIGN_FONT), hh = w * u.H / u.W;
        sp.scale.set(w, hh, 1); sp.position.y = s.y + hh / 2 + 0.4;
      }
    }
  }
  signSprite(s) {
    const lines = s.lines, LH = SIGN_FONT + 14, Hh = LH * lines.length + 16, cv = document.createElement('canvas'), font = `bold ${SIGN_FONT}px system-ui, sans-serif`;
    let g = cv.getContext('2d'); g.font = font; // as wide as the longest name plus the longest distance (no overlap)
    const nw = Math.max(...lines.map((l) => g.measureText(l.name).width)), dw = Math.max(...lines.map((l) => g.measureText(l.m + ' m ' + l.dir).width));
    const W = Math.ceil(Math.max(300, nw + dw + 36 + 30)); cv.width = W; cv.height = Hh; g = cv.getContext('2d');
    g.fillStyle = 'rgba(70,46,24,0.92)'; g.strokeStyle = '#2a1a0c'; g.lineWidth = 6; g.beginPath(); g.roundRect ? g.roundRect(3, 3, W - 6, Hh - 6, 14) : g.rect(3, 3, W - 6, Hh - 6); g.fill(); g.stroke();
    g.font = font; g.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y = 8 + LH * i + LH / 2;
      g.fillStyle = '#ffe9b0'; g.textAlign = 'left'; g.fillText(l.name, 18, y);
      g.fillStyle = '#d8c090'; g.textAlign = 'right'; g.fillText(l.m + ' m ' + l.dir, W - 18, y);
    });
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 2;
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthWrite: false, fog: false }));
    const w = 4.6; sp.scale.set(w, w * Hh / W, 1); sp.position.set(s.x, s.y + w * Hh / W / 2 + 0.4, s.z); sp.userData = { W, H: Hh };
    this.scene.add(sp); return sp;
  }
}
