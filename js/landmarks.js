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
      sh.vertexShader = 'attribute float lmId;\nuniform float uHide[16];\nvarying float vLmVis;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vLmVis = 1.0 - uHide[int(lmId + 0.5)]; if (vLmVis < 0.02) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);');
      sh.fragmentShader = 'varying float vLmVis;\n' + sh.fragmentShader.replace('void main() {', 'void main() {\n  if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) > vLmVis) discard;');
      // far landmarks are only partly fogged so they read through the haze
      sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', THREE.ShaderChunk.fog_fragment.replace('fogColor, fogFactor )', 'fogColor, fogFactor * 0.35 )'));
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
    scene.add(this.mesh);
    this.signs = []; this.signT = 0;
  }
  // px, pz: the centre of the loaded chunks; loadedR: their radius in blocks; cam: the camera, viewH: the view's
  // height in css px (the sign text keeps a readable size on a phone however far the sign is)
  update(px, pz, loadedR, dt = 0.016, cam = null, viewH = 390) {
    this.list.forEach((L, k) => { this.hide[k] = 1 - Math.min(1, Math.max(0, (Math.hypot(L.x - px, L.z - pz) - (loadedR - 6)) / 30)); }); // 1 = fully hidden: the impostor dissolves away as the real blocks dissolve in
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
