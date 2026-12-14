// Adventure of Dimensions — the far landscape.
// Only the chunks near the player are built as real blocks; everything further away used to vanish into a flat fog wall.
// This draws the whole world once as one light, low-detail terrain mesh (one sample every STEP blocks, coloured like
// the map), sunk a little below the real ground and cut away inside the loaded radius, so hills, coasts, lakes and the
// city stay visible on the horizon and fade into the sky colour far away.  One draw call, built a few rows per frame.
import * as THREE from 'three';

export class Horizon {
  constructor(scene, { calcColumn, mapColor, WORLD, step = 8, sink = 1.4 }) {
    this.scene = scene; this.calc = calcColumn; this.color = mapColor; this.W = WORLD; this.step = step; this.sink = sink;
    this.n = Math.floor(WORLD / step) + 1; this.row = 0; this.mesh = null; this.o = {};
    this.pos = new Float32Array(this.n * this.n * 3); this.col = new Float32Array(this.n * this.n * 3);
    this.U = { uCenter: { value: new THREE.Vector2() }, uInner: { value: 0 }, uBand: { value: 0 } };
  }
  get ready() { return !!this.mesh; }
  // sample a few rows of the world per call; builds the mesh when the last row is done
  build(rows = 12) {
    if (this.mesh) return true;
    const { n, step, o, pos, col } = this;
    for (let r = 0; r < rows && this.row < n; r++, this.row++) {
      const z = Math.min(this.W - 1, this.row * step);
      for (let i = 0; i < n; i++) {
        const x = Math.min(this.W - 1, i * step), k = (this.row * n + i) * 3;
        for (const key in o) delete o[key];
        this.calc(x, z, o);
        const top = Math.max(o.h || 0, o.lvl || 0) + 1;            // block tops sit one above the column height
        pos[k] = x + 0.5; pos[k + 1] = top - this.sink; pos[k + 2] = z + 0.5;
        const c = this.color(o); col[k] = (c[0] / 255) ** 2.2; col[k + 1] = (c[1] / 255) ** 2.2; col[k + 2] = (c[2] / 255) ** 2.2; // map colours are sRGB
      }
    }
    if (this.row < n) return false;
    const idx = new Uint32Array((n - 1) * (n - 1) * 6); let t = 0;
    for (let zi = 0; zi < n - 1; zi++) for (let xi = 0; xi < n - 1; xi++) {
      const a = zi * n + xi, b = a + 1, c = a + n, d = c + 1;
      idx[t++] = a; idx[t++] = c; idx[t++] = b; idx[t++] = b; idx[t++] = c; idx[t++] = d;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeVertexNormals(); g.computeBoundingSphere();
    const m = new THREE.MeshLambertMaterial({ vertexColors: true });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vHorXZ;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvHorXZ = (modelMatrix * vec4(transformed, 1.0)).xz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vHorXZ; uniform vec2 uCenter; uniform float uInner, uBand;')
        .replace('void main() {', 'void main() {\n  { float hd = distance(vHorXZ, uCenter); float hF = uBand > 0.0 ? clamp((uInner - hd) / uBand, 0.0, 1.0) : (hd < uInner ? 1.0 : 0.0); if (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) <= hF) discard; } // the real blocks are drawn here (dissolving over uBand)');
    };
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = -1;
    this.mesh.matrixAutoUpdate = false; this.mesh.updateMatrix();
    this.scene.add(this.mesh); this.pos = this.col = null;
    return true;
  }
  // cx, cz = centre of the loaded area (centre of the player's chunk), inner = radius covered by built chunks
  update(cx, cz, inner, visible = true) {
    if (!this.mesh) return;
    this.mesh.visible = visible; this.U.uCenter.value.set(cx, cz); this.U.uInner.value = inner;
  }
}
