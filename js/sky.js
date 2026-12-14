// Sky, sun/moon, clouds, scene lights and shadows for Adventure of Dimensions.
// Contract: docs/DESIGN.md "Lighting (js/sky.js + mesher)". The world materials (world.matSolid / matWater)
// read their ambient from world.lightU (set here) and their sun from this file's DirectionalLight (+ shadow map).
import * as THREE from 'three';
import { Post } from './post.js';

// Fade shadows out toward the edge of the shadow map so its boundary never shows as a hard line.
if (!THREE.ShaderChunk.shadowmap_pars_fragment.includes('aodShadowFade')) {
  THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(
    'return mix( 1.0, shadow, shadowIntensity );',
    'vec2 aodShadowFade = min( shadowCoord.xy, 1.0 - shadowCoord.xy );\n\t\treturn mix( 1.0, shadow, shadowIntensity * clamp( min( aodShadowFade.x, aodShadowFade.y ) * 7.0, 0.0, 1.0 ) );',
  );
}

const PI = Math.PI;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// same clock as main.js: the sun rises at 0 and sets at 0.65 (night 0.62..1)
const sunAngle = (ph) => (ph < 0.65 ? ph / 0.65 * PI : PI + (ph - 0.65) / 0.35 * PI);
const col = (r, g, b) => new THREE.Color(r, g, b);
const C = {
  zenDay: col(0.16, 0.38, 0.86), zenNight: col(0.006, 0.01, 0.03), zenDusk: col(0.2, 0.22, 0.5),
  horNight: col(0.025, 0.035, 0.08), horDusk: col(1.0, 0.45, 0.22), glowDusk: col(1.0, 0.42, 0.12), glowDay: col(1.0, 0.92, 0.7),
  ambDay: col(0.42, 0.48, 0.6), ambNight: col(0.13, 0.16, 0.27), ambDusk: col(0.5, 0.38, 0.38),
  gndDay: col(0.3, 0.28, 0.23), gndNight: col(0.06, 0.07, 0.1),
  sunDay: col(1.0, 0.95, 0.86), sunDusk: col(1.0, 0.55, 0.28), moon: col(0.55, 0.66, 1.0),
  torch: col(1.15, 0.76, 0.42), cave: col(0.07, 0.072, 0.09), caveFog: col(0.02, 0.022, 0.03),
};
// Colour grade per dimension (docs/ART_DIRECTION.md 3.4 / 10), index = zone id (js/world/layout.js ZONES).
// gain/lift are gentle tints (about 12% at most) so element and fx colours survive; e = exposure, s = saturation,
// c = contrast, v = vignette, b = bloom strength, g = gamma. Blended smoothly while crossing dimensions.
const GRADE = [
  { e: 1.00, gain: [1.03, 1.00, 0.98], lift: [0.020, 0.012, 0.000], s: 1.12, c: 1.05, v: 0.14, b: 0.45, g: 1.00 }, // 0 Valley: warm gold
  { e: 0.98, gain: [0.93, 1.04, 0.98], lift: [0.000, 0.014, 0.012], s: 1.10, c: 1.05, v: 0.18, b: 0.55, g: 1.00 }, // 1 Woods: teal green
  { e: 1.04, gain: [1.08, 0.99, 0.84], lift: [0.020, 0.010, 0.000], s: 1.06, c: 1.04, v: 0.14, b: 0.40, g: 1.00 }, // 2 Sand: ochre
  { e: 1.00, gain: [0.90, 1.00, 1.09], lift: [0.000, 0.010, 0.022], s: 1.10, c: 1.04, v: 0.16, b: 0.50, g: 1.00 }, // 3 Water: sea blue
  { e: 1.00, gain: [0.95, 0.99, 1.06], lift: [0.004, 0.008, 0.016], s: 0.90, c: 1.07, v: 0.15, b: 0.40, g: 1.00 }, // 4 Mountains: cool grey-blue
  { e: 1.06, gain: [0.93, 1.00, 1.10], lift: [0.008, 0.014, 0.026], s: 0.88, c: 1.04, v: 0.14, b: 0.55, g: 1.02 }, // 5 Frost: cold white-blue
  { e: 1.00, gain: [1.02, 0.96, 1.07], lift: [0.008, 0.002, 0.016], s: 1.12, c: 1.05, v: 0.16, b: 0.75, g: 1.00 }, // 6 Crystal: violet
  { e: 0.98, gain: [1.10, 0.94, 0.84], lift: [0.020, 0.000, 0.000], s: 1.14, c: 1.09, v: 0.22, b: 0.80, g: 0.98 }, // 7 Lava: red-orange
  { e: 1.00, gain: [0.98, 0.90, 1.04], lift: [0.014, 0.004, 0.026], s: 0.68, c: 1.07, v: 0.24, b: 0.60, g: 1.00 }, // 8 Shadow: desaturated violet
  { e: 1.06, gain: [1.12, 0.96, 0.80], lift: [0.014, 0.006, 0.000], s: 1.02, c: 1.10, v: 0.30, b: 0.80, g: 0.96 }, // 9 Caves: warm lantern
];
const _c = new THREE.Color(), _c2 = new THREE.Color(), _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _m = new THREE.Matrix4(), _mT = new THREE.Matrix4();
const ORIGIN = new THREE.Vector3(), UP_Y = new THREE.Vector3(0, 1, 0), UP_Z = new THREE.Vector3(0, 0, 1);

function pixTex(n, fn) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d');
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = fn(x, y); if (v) { g.fillStyle = v; g.fillRect(x, y, 1, 1); } }
  const t = new THREE.CanvasTexture(c); t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function radialTex(n, stops) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d'), gr = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
  for (const [o, s] of stops) gr.addColorStop(o, s);
  g.fillStyle = gr; g.fillRect(0, 0, n, n);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Sky {
  constructor(scene, renderer, camera, world, { quality = 'auto' } = {}) {
    this.scene = scene; this.renderer = renderer; this.camera = camera; this.world = world;
    this.sunDir = new THREE.Vector3(0.5, 0.8, 0.2).normalize(); // toward the sun (read-only for callers)
    this.lightDir = new THREE.Vector3().copy(this.sunDir); // toward whichever of sun/moon lights the world
    this.focusSky = 1; this.focusBlock = 0;
    this.frame = 0; this._dirKey = ''; this._ft = []; this._ftT = 0; this._hold = 4;
    this.blobs = new Map();
    this.group = new THREE.Group(); this.group.name = 'sky'; scene.add(this.group);

    // ---- lights: hemisphere (characters' ambient) + one directional light (sun or moon) with the shadow map
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, PI);
    this.sun = new THREE.DirectionalLight(0xffffff, PI * 0.6);
    this.sun.shadow.camera.near = 1; this.sun.shadow.camera.far = 260;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    scene.add(this.hemi, this.sun, this.sun.target);

    // ---- gradient dome with horizon haze and a sun halo
    this.domeU = {
      uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGnd: { value: new THREE.Color() },
      uSunDir: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Color() }, uHaze: { value: 0.5 },
    };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(360, 24, 14), new THREE.ShaderMaterial({
      uniforms: this.domeU, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uZen, uHor, uGnd, uGlow, uSunDir; uniform float uHaze; varying vec3 vDir;
        void main() {
          vec3 d = normalize(vDir); float h = d.y;
          vec3 c = mix(uHor, uZen, smoothstep(0.0, 0.6, h) * (1.0 - uHaze * 0.35));
          c = mix(c, uGnd, smoothstep(0.0, -0.3, h));
          float s = max(dot(d, uSunDir), 0.0);
          float band = exp(-abs(h) * 6.0);
          c += uGlow * (pow(s, 5.0) * (0.25 + 0.45 * band) + pow(s, 60.0) * 0.6);
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    }));
    this.dome.renderOrder = -1000; this.dome.frustumCulled = false;
    this.group.add(this.dome);

    // ---- blocky sun and moon discs + soft glow sprites
    const sunT = pixTex(8, (x, y) => { const e = x === 0 || y === 0 || x === 7 || y === 7; return e ? '#ffe9a0' : '#fffbe8'; });
    const moonT = pixTex(8, (x, y) => ([[2, 2], [5, 4], [3, 5], [4, 5], [5, 1]].some(([a, b]) => a === x && b === y) ? '#b8c2dc' : (x === 0 || y === 0 || x === 7 || y === 7 ? '#d6def2' : '#eef2ff')));
    const disc = (t, s) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: t, fog: false, depthWrite: false, transparent: true })); m.renderOrder = -990; return m; };
    this.sunM = disc(sunT, 24); this.moonM = disc(moonT, 16);
    const glowT = radialTex(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.45)'], [1, 'rgba(255,255,255,0)']]);
    const glow = (s) => { const g = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowT, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, transparent: true })); g.scale.setScalar(s); g.renderOrder = -991; return g; };
    this.sunGlow = glow(150); this.moonGlow = glow(70);
    this.group.add(this.sunM, this.moonM, this.sunGlow, this.moonGlow);

    // ---- stars
    const sp = [];
    for (let i = 0; i < 320; i++) { const u = Math.random() * PI * 2, v = Math.random() * 0.95 + 0.05, r = 330; sp.push(Math.cos(u) * Math.sqrt(1 - v * v) * r, v * r, Math.sin(u) * Math.sqrt(1 - v * v) * r); }
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3));
    this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, fog: false, depthWrite: false }));
    this.stars.renderOrder = -995; this.stars.frustumCulled = false;
    this.group.add(this.stars);

    // ---- light shafts (a fan of soft rays behind the low sun; terrain occludes them by depth) + lens glow
    {
      const pos = [], al = [], N = 16;
      let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < N; i++) {
        const a = (i / N) * PI * 2 + rnd() * 0.3, w = 0.035 + rnd() * 0.05, len = 120 + rnd() * 150;
        pos.push(0, 0, 0, Math.cos(a - w) * len, Math.sin(a - w) * len, 0, Math.cos(a + w) * len, Math.sin(a + w) * len, 0);
        al.push(0.5 + rnd() * 0.5, 0, 0);
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('alpha', new THREE.Float32BufferAttribute(al, 1));
      this.shaftU = { uCol: { value: new THREE.Color(1, 0.7, 0.4) }, uOp: { value: 0 } };
      this.shafts = new THREE.Mesh(g, new THREE.ShaderMaterial({
        uniforms: this.shaftU, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
        vertexShader: 'attribute float alpha; varying float vA; void main() { vA = alpha; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform vec3 uCol; uniform float uOp; varying float vA; void main() { gl_FragColor = vec4(uCol * vA * vA * uOp, 1.0); }',
      }));
      this.shafts.renderOrder = 5; this.shafts.frustumCulled = false; this.shafts.visible = false;
      this.group.add(this.shafts);
      this.flare = glow(40); this.flare.material = this.flare.material.clone(); this.flare.renderOrder = 6; this.flare.material.depthTest = false;
      this.group.add(this.flare);
    }

    // ---- drifting voxel clouds (instanced boxes, wrapped around the camera in the shader)
    {
      const boxes = [];
      let seed = 31; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
      for (let i = 0; i < 46; i++) {
        const cx = (rnd() - 0.5) * 768, cz = (rnd() - 0.5) * 768, n = 2 + (rnd() * 4 | 0), y = 92 + (rnd() * 8 | 0);
        for (let k = 0; k < n; k++) boxes.push([cx + ((rnd() - 0.5) * 30 | 0), y + (k === 0 ? 0 : (rnd() * 2 | 0) * 2), cz + ((rnd() - 0.5) * 22 | 0), 12 + (rnd() * 18 | 0), 3 + (rnd() * 2 | 0), 10 + (rnd() * 14 | 0)]);
      }
      this.cloudU = { uCam: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector2() }, uTop: { value: new THREE.Color() }, uBot: { value: new THREE.Color() }, uOp: { value: 0.85 } };
      const mat = new THREE.ShaderMaterial({
        uniforms: this.cloudU, transparent: true, depthWrite: false, fog: false,
        vertexShader: `uniform vec3 uCam; uniform vec2 uDrift; varying float vS; varying float vF;
          void main() {
            vec3 base = instanceMatrix[3].xyz;
            vec4 ip = instanceMatrix * vec4(position, 1.0);
            vec2 rel = mod(base.xz + uDrift - uCam.xz + 384.0, 768.0) - 384.0;
            vec3 wp = vec3(ip.x - base.x + uCam.x + rel.x, ip.y, ip.z - base.z + uCam.z + rel.y);
            vS = normal.y > 0.5 ? 1.0 : (normal.y < -0.5 ? 0.0 : 0.55);
            vF = 1.0 - smoothstep(230.0, 370.0, length(rel));
            gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          }`,
        fragmentShader: `uniform vec3 uTop, uBot; uniform float uOp; varying float vS; varying float vF;
          void main() { gl_FragColor = vec4(mix(uBot, uTop, vS), uOp * vF);
          #include <colorspace_fragment>
          }`,
      });
      this.clouds = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat, boxes.length);
      const m = new THREE.Matrix4();
      boxes.forEach((b, i) => { m.makeScale(b[3], b[4], b[5]); m.setPosition(b[0], b[1], b[2]); this.clouds.setMatrixAt(i, m); });
      this.clouds.frustumCulled = false; this.clouds.renderOrder = -980;
      this.group.add(this.clouds);
    }

    // ---- blob shadows (quality 0, or when the shadow map is off)
    this.blobGeo = new THREE.CircleGeometry(1, 16).rotateX(-PI / 2);
    this.blobMat = new THREE.MeshBasicMaterial({ map: radialTex(32, [[0, 'rgba(0,0,0,0.55)'], [0.6, 'rgba(0,0,0,0.35)'], [1, 'rgba(0,0,0,0)']]), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });

    // ---- post-processing (js/post.js): grade, bloom, sun shafts. Quality 0 never allocates anything.
    this.post = new Post(renderer);
    this.postLevel = 3; this._postCap = 3; // 3 = bloom + shafts + grade, 2 = shafts + grade, 1 = grade, 0 = none (auto drops these first)
    this._look = { e: 1.2, gain: new THREE.Vector3(1, 1, 1), lift: new THREE.Vector3(), s: 1.1, c: 1.04, v: 0.14, b: 0.5, g: 1, tone: 0.55, init: false };
    this._sunUV = new THREE.Vector3();

    renderer.shadowMap.autoUpdate = false;
    this.quality = 0; this._qWant = quality;
    this.setQuality(quality);
  }

  // ---- quality: 0 = no shadow map, 1 = 1024 hard map (~30 blocks, refreshed every 3rd frame), 2 = 2048 soft PCF (~48 blocks)
  setQuality(q) {
    this._qWant = q;
    const auto = q === 'auto';
    const nq = auto ? Sky.pickQuality() : Math.max(0, Math.min(2, q | 0));
    this.auto = auto;
    this._postCap = nq === 2 ? 3 : nq === 1 ? 1 : 0; this.postLevel = this._postCap;
    this._apply(nq);
  }
  // the post features that follow from the quality and the auto ladder: 2 = all, 1 = grade + golden haze + hot highlights, 0 = none
  _applyPost() {
    const lv = Math.min(this.postLevel, this._postCap), q = this.quality;
    this.post.setFeatures({ grade: lv >= 1, haze: lv >= 1, bloom: lv >= 3 && q === 2, shafts: lv >= 2 && q === 2, fake: lv >= 1 && q === 1 });
  }
  // draw the frame (replaces renderer.render(scene, camera) in main.js)
  render(scene, camera) { this.post.render(scene, camera); }
  static pickQuality() {
    const nav = typeof navigator !== 'undefined' ? navigator : {};
    const touch = typeof window !== 'undefined' && (('ontouchstart' in window) || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches));
    const mem = nav.deviceMemory || 4, cores = nav.hardwareConcurrency || 4;
    const px = typeof screen !== 'undefined' ? screen.width * screen.height * Math.min(2, window.devicePixelRatio || 1) ** 2 : 2e6;
    if (touch) return mem >= 4 && cores >= 6 ? 1 : 0;
    if (cores >= 8 && mem >= 8 && px <= 4.2e6) return 2;
    return cores >= 4 ? 1 : 0;
  }
  _apply(q) {
    const r = this.renderer, sun = this.sun, on = q > 0;
    const type = q === 2 ? THREE.PCFSoftShadowMap : THREE.BasicShadowMap; // r170 PCF = 9 unpacked taps: too slow for phones
    const changed = r.shadowMap.enabled !== on || (on && r.shadowMap.type !== type) || this.quality !== q;
    this.quality = q; this._postCap = Math.min(this._postCap, q === 2 ? 3 : q === 1 ? 1 : 0); this._applyPost();
    r.shadowMap.enabled = on; r.shadowMap.type = type;
    sun.castShadow = on;
    if (on) {
      const size = q === 2 ? 2048 : 1024, R = q === 2 ? 48 : 30;
      if (sun.shadow.map && sun.shadow.mapSize.x !== size) { sun.shadow.map.dispose(); sun.shadow.map = null; }
      sun.shadow.mapSize.set(size, size);
      const cam = sun.shadow.camera;
      cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.updateProjectionMatrix();
      sun.shadow.radius = q === 2 ? 2 : 1;
      this.radius = R; this.texel = (2 * R) / size;
    }
    for (const b of this.blobs.values()) b.visible = !on;
    if (changed) {
      this.scene.traverse((o) => { if (o.material) for (const m of Array.isArray(o.material) ? o.material : [o.material]) m.needsUpdate = true; });
      r.shadowMap.needsUpdate = true;
      this._hold = 4; this._ft.length = 0; this._ftT = 0;
    }
  }

  // Characters: cast and receive shadows on every mesh except glow/transparent bits and userData.noShadow.
  prepare(obj) {
    obj.traverse((o) => {
      if (!o.isMesh) return;
      const m = Array.isArray(o.material) ? o.material[0] : o.material;
      const glowy = !m || (m.transparent && (m.blending === THREE.AdditiveBlending || m.opacity < 0.6)) || o.userData.noShadow;
      o.castShadow = !glowy; o.receiveShadow = !glowy;
    });
    return obj;
  }
  addBlob(obj, r = 0.5) {
    if (this.blobs.has(obj)) return;
    const b = new THREE.Mesh(this.blobGeo, this.blobMat);
    b.scale.setScalar(r * 1.15); b.renderOrder = 1; b.visible = this.quality === 0; b.userData.r = r;
    this.scene.add(b); this.blobs.set(obj, b);
  }
  removeBlob(obj) { const b = this.blobs.get(obj); if (b) { this.scene.remove(b); this.blobs.delete(obj); } }

  update(dt, { phase = 0.25, nightF = 0, zone = 0, zoneInfo = null, focus = null, time = 0, lamp = 0, wet = false } = {}) {
    dt = Math.min(dt || 0.016, 0.25);
    const cam = this.camera, U = this.world.lightU, zi = zoneInfo || { sky: [0.53, 0.78, 0.96], light: 1 };
    const zl = zi.light === undefined ? 1 : zi.light, zsky = zi.sky || [0.53, 0.78, 0.96];
    const fp = focus || cam.position;
    this.frame++;

    // ---- sun position (same clock as main.js), dusk factors
    const ang = sunAngle(((phase % 1) + 1) % 1);
    this.sunDir.set(Math.cos(ang), Math.sin(ang), 0.19).normalize();
    const e = this.sunDir.y;
    const dayF = sm(-0.1, 0.22, e) * (1 - nightF * 0.85);
    const dusk = 1 - sm(0.06, 0.42, Math.abs(e)); // sunrise / sunset glow
    const under = zone === 9, voidZone = zone === 8;

    // ---- what lights the world: the sun by day, the moon by night (cross-fade through the horizon)
    const sunUp = e > -0.03;
    this.lightDir.copy(this.sunDir); if (!sunUp) this.lightDir.negate();
    const le = this.lightDir.y;
    if (le < 0.16) { this.lightDir.y = 0.16; this.lightDir.normalize(); } // keep shadows from stretching forever
    const sunI = sunUp ? 0.72 * sm(-0.03, 0.14, e) : 0.2 * sm(0.0, 0.18, -e) * nightF;
    _c.copy(C.sunDay).lerp(C.sunDusk, dusk * 0.85);
    const lightCol = sunUp ? _c : C.moon;

    // ---- sky colours
    const zs = _c2.setRGB(zsky[0], zsky[1], zsky[2]);
    const hor = this.domeU.uHor.value.copy(zs).lerp(C.horDusk, dusk * 0.6 * (1 - nightF)).lerp(C.horNight, nightF * 0.96);
    const zen = this.domeU.uZen.value.copy(C.zenDay).lerp(zs, 0.45).lerp(C.zenDusk, dusk * 0.35).lerp(C.zenNight, nightF * 0.97);
    if (voidZone) { zen.copy(zs).multiplyScalar(0.6); hor.copy(zs).multiplyScalar(1.1 - nightF * 0.4); }
    this.domeU.uGnd.value.copy(hor).multiplyScalar(0.75);
    this.domeU.uSunDir.value.copy(this.sunDir);
    this.domeU.uGlow.value.copy(C.glowDay).lerp(C.glowDusk, dusk).multiplyScalar(sm(-0.2, 0.05, e) * (1 - nightF) * (voidZone ? 0.3 : 1));
    this.domeU.uHaze.value = 0.4 + dusk * 0.4;

    // ---- focus light (caves, under roofs): fades sun and ambient for characters; terrain keeps its baked light
    if (focus) {
      const l = this.world.lightAt(fp.x, fp.y + 0.9, fp.z);
      const k = Math.min(1, dt * 3);
      this.focusSky += (l.sky - this.focusSky) * k; this.focusBlock += (l.block - this.focusBlock) * k;
    }
    const fs = this.focusSky, fb = this.focusBlock;
    const sunFade = Math.max(0.04, sm(0.45, 0.95, fs)), ambFade = 0.18 + 0.82 * fs * fs;

    // ---- ambient (hemisphere) colours shared by terrain (uniforms) and characters (HemisphereLight)
    const amb = U.uSkyCol.value.copy(C.ambDay).lerp(zs, 0.25).lerp(C.ambDusk, dusk * 0.5 * (1 - nightF)).lerp(C.ambNight, Math.max(nightF, 1 - sm(-0.15, 0.1, e)));
    amb.multiplyScalar(zl);
    const gnd = U.uGndCol.value.copy(C.gndDay).lerp(C.gndNight, nightF).multiplyScalar(zl);
    U.uMinAmb.value.copy(C.cave).multiplyScalar(under ? 1.6 : 1);
    U.uTorch.value.copy(C.torch).multiplyScalar(1 + nightF * 0.15);
    U.uSunComp.value = 1 / sunFade;
    U.uSelfK.value = 1;
    U.uTime.value = time;
    U.uSunDirW.value.copy(this.lightDir);
    U.uSunCol.value.copy(lightCol).multiplyScalar(sunUp ? sm(0.0, 0.2, e) : 0.35 * nightF);
    U.uHorizon.value.copy(hor);
    this.hemi.color.copy(amb).multiplyScalar(ambFade).add(C.cave);
    this.hemi.color.r += C.torch.r * fb * fb * 0.9; this.hemi.color.g += C.torch.g * fb * fb * 0.9; this.hemi.color.b += C.torch.b * fb * fb * 0.9;
    // a lamp on the hero's helmet: lights the terrain around (world.js uLamp) and a little of the characters where it is dark
    const dark = Math.max(1 - dayF, under ? 1 : 0), lampK = lamp * Math.max(dark, 1 - fs);
    U.uLamp.value.set(fp.x, fp.y + 1.7, fp.z, lamp); U.uLampK.value = dark;
    if (lampK > 0) { const k = lampK * 0.22; this.hemi.color.r += C.torch.r * k; this.hemi.color.g += C.torch.g * k; this.hemi.color.b += C.torch.b * k; }
    this.hemi.groundColor.copy(gnd).multiplyScalar(ambFade);
    this.sun.color.copy(lightCol);
    this.sun.intensity = PI * sunI * zl * sunFade;

    // ---- fog: horizon colour, warmed toward the sun at dusk, dark in caves
    cam.getWorldDirection(_v);
    const facing = _v.dot(this.sunDir);
    if (this.scene.fog) {
      const fc = this.scene.fog.color.copy(hor).lerp(this.domeU.uGlow.value, Math.max(0, facing) ** 3 * 0.25 * dusk);
      fc.lerp(C.caveFog, 1 - sm(0.2, 0.75, fs));
    }
    if (this.scene.background && this.scene.background.isColor) this.scene.background.copy(hor);

    // ---- sky objects ride with the camera
    this.group.position.copy(cam.position);
    this.sunM.position.copy(this.sunDir).multiplyScalar(300); this.sunM.lookAt(cam.position);
    this.moonM.position.copy(this.sunDir).multiplyScalar(-300); this.moonM.lookAt(cam.position);
    this.sunM.position.y < -20 ? (this.sunM.visible = false) : (this.sunM.visible = !voidZone);
    this.moonM.visible = this.moonM.position.y > -20;
    this.sunGlow.position.copy(this.sunM.position); this.moonGlow.position.copy(this.moonM.position);
    this.sunGlow.visible = this.sunM.visible; this.moonGlow.visible = this.moonM.visible;
    this.sunGlow.material.color.copy(C.glowDay).lerp(C.glowDusk, dusk).multiplyScalar(0.55 * (1 - nightF));
    this.moonGlow.material.color.setRGB(0.25, 0.3, 0.45).multiplyScalar(nightF);
    this.sunM.material.color.copy(C.sunDay).lerp(C.sunDusk, dusk * 0.5);
    this.stars.material.opacity = nightF * (voidZone ? 0.4 : 0.95);
    this.stars.rotation.y = ang * 0.2;

    // shafts + lens glow when looking toward a low sun from outside
    const shaftOp = dusk * sm(0.55, 0.95, facing) * sm(0.5, 0.9, fs) * (1 - nightF) * (e > -0.04 ? 1 : 0) * (voidZone ? 0 : 1);
    this.shafts.visible = shaftOp > 0.01 && this.envOn !== false;
    if (this.shafts.visible) {
      this.shafts.position.copy(this.sunDir).multiplyScalar(290);
      this.shafts.lookAt(_v2.copy(cam.position).sub(this.group.position));
      this.shafts.rotateZ(time * 0.02);
      this.shaftU.uOp.value = shaftOp * 0.5; this.shaftU.uCol.value.copy(C.glowDusk).lerp(C.glowDay, 0.35);
    }
    const flareOp = sm(0.8, 0.99, facing) * sm(0.5, 0.9, fs) * (1 - nightF) * sm(-0.05, 0.1, e) * (voidZone ? 0 : 1);
    this.flare.visible = flareOp > 0.01;
    if (this.flare.visible) {
      this.flare.position.copy(this.sunDir).multiplyScalar(120);
      this.flare.material.color.copy(C.glowDay).lerp(C.glowDusk, dusk).multiplyScalar(0.35 * flareOp);
    }

    // clouds
    const cu = this.cloudU;
    cu.uCam.value.copy(cam.position); cu.uDrift.value.set(time * 1.6, time * 0.5);
    cu.uTop.value.setRGB(1, 1, 1).lerp(_c.setRGB(1, 0.72, 0.55), dusk * 0.7).lerp(_c.setRGB(0.1, 0.12, 0.2), nightF * 0.92).multiplyScalar(zl);
    cu.uBot.value.copy(cu.uTop.value).multiplyScalar(0.72).lerp(hor, 0.25);
    if (zone === 7) { cu.uTop.value.multiplyScalar(0.45).lerp(_c.setRGB(0.4, 0.12, 0.08), 0.4); cu.uBot.value.multiplyScalar(0.4); }
    this.clouds.visible = !voidZone && this.envOn !== false;
    cu.uOp.value = 0.86;

    // ---- directional light + shadow camera following the focus, snapped to shadow texels
    const qd = 0.004; // quantise the light direction so the shadow map only re-aims every ~0.25 degrees
    const kx = Math.round(this.lightDir.x / qd), ky = Math.round(this.lightDir.y / qd), kz = Math.round(this.lightDir.z / qd);
    const dk = kx + ',' + ky + ',' + kz;
    const ld = _v2.set(kx * qd, ky * qd, kz * qd).normalize();
    if (this.quality > 0) {
      _m.lookAt(ld, ORIGIN, Math.abs(ld.y) > 0.99 ? UP_Z : UP_Y);
      const inv = _v.copy(fp).applyMatrix4(_mT.copy(_m).transpose());
      const t = this.texel;
      inv.x = Math.round(inv.x / t) * t; inv.y = Math.round(inv.y / t) * t;
      inv.applyMatrix4(_m);
      this.sun.target.position.copy(inv);
      this.sun.position.copy(inv).addScaledVector(ld, 120);
      const every = this.quality === 1 ? 3 : 1;
      if (dk !== this._dirKey || this.frame % every === 0) this.renderer.shadowMap.needsUpdate = true;
    } else {
      this.sun.target.position.copy(fp); this.sun.position.copy(fp).addScaledVector(ld, 120);
    }
    this._dirKey = dk;
    this.sun.target.updateMatrixWorld();

    // ---- blob shadows
    if (this.quality === 0) for (const [o, b] of this.blobs) {
      if (!o.parent || !o.visible) { b.visible = false; continue; }
      o.getWorldPosition(_v);
      const gy = this.world.groundBelow(_v.x, _v.y + 0.5, _v.z), hgt = Math.max(0, _v.y - gy);
      b.visible = hgt < 6;
      b.position.set(_v.x, gy + 0.02, _v.z);
      b.scale.setScalar(b.userData.r * 1.15 * (1 + hgt * 0.08));
      b.material.opacity = 1;
    }

    this._updateLook(dt, { zone, e, nightF, dusk, dayF, facing, fs, wet, voidZone, under, zl, time });

    // ---- auto quality: step down when the 3-second average frame time stays above ~22 ms
    if (this.auto) {
      if (this._hold > 0) this._hold -= dt;
      else {
        this._ft.push(dt); this._ftT += dt;
        if (this._ftT >= 3) {
          const avg = this._ftT / this._ft.length;
          this._ft.length = 0; this._ftT = 0;
          if (avg > 0.022) {
            // ladder: bloom, then shafts, then the grade pass, and only then the shadow quality
            if (this.postLevel > 0 && this._postCap > 0) { this.postLevel--; this._postCap = Math.min(this._postCap, this.postLevel); this._applyPost(); this._hold = 4; }
            else if (this.quality > 0) this._apply(this.quality - 1);
          }
        }
      }
    }
  }

  // Colour grade, haze, shafts and bloom strength for this frame: the dimension's grade, warmed at dusk, cooled (but kept
  // readable) at night, eased smoothly so crossing a border or the day never pops.
  _updateLook(dt, a) {
    const P = this.post, U = P.U, L = this._look, g = GRADE[a.zone] || GRADE[0], k = L.init ? 1 - Math.exp(-dt * 1.6) : 1;
    L.init = true;
    const dusk = a.dusk * (1 - a.nightF), night = a.nightF;
    let e = g.e, sat = g.s, con = g.c, bl = g.b;
    const gx = g.gain[0], gy = g.gain[1], gz = g.gain[2];
    let r = gx, gg = gy, b = gz, lr = g.lift[0], lg = g.lift[1], lb = g.lift[2];
    r *= 1 + 0.07 * dusk; gg *= 1 - 0.02 * dusk; b *= 1 - 0.10 * dusk; sat += 0.06 * dusk;       // golden hour
    r *= 1 - 0.07 * night; gg *= 1 - 0.01 * night; b *= 1 + 0.10 * night; sat -= 0.04 * night; // moonlit, still readable
    lr += 0.004 * night; lg += 0.008 * night; lb += 0.022 * night; e *= 1 + 0.16 * night; bl *= 1 + 0.5 * night;
    if (a.wet) { r *= 0.93; gg *= 1.0; b *= 1.07; lb += 0.012; }
    L.e += (e - L.e) * k; L.s += (sat - L.s) * k; L.c += (con - L.c) * k; L.v += (g.v - L.v) * k; L.b += (bl - L.b) * k; L.g += (g.g - L.g) * k;
    L.gain.x += (r - L.gain.x) * k; L.gain.y += (gg - L.gain.y) * k; L.gain.z += (b - L.gain.z) * k;
    L.lift.x += (lr - L.lift.x) * k; L.lift.y += (lg - L.lift.y) * k; L.lift.z += (lb - L.lift.z) * k;
    U.uExposure.value = L.e * 1.04; U.uSat.value = L.s; U.uContrast.value = L.c; U.uVig.value = L.v; U.uGamma.value = L.g;
    U.uGain.value.copy(L.gain); U.uLift.value.copy(L.lift); U.uBloomK.value = L.b * 0.5;
    // sun on screen: haze and shafts (open sky only; not underground, in the void, or under water)
    const open = sm(0.5, 0.9, a.fs) * (a.under || a.voidZone || a.wet ? 0 : 1) * (a.e > -0.04 ? 1 : 0);
    const v = this._sunUV.copy(this.camera.position).addScaledVector(this.sunDir, 200).project(this.camera);
    const front = sm(-0.05, 0.3, a.facing);
    U.uSun.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    const low = 0.28 + 0.72 * a.dusk; // strongest at low sun
    const sunUp = sm(-0.02, 0.14, a.e) * (1 - a.nightF);
    const hz = open * sunUp * front;
    U.uHaze.value = hz * (0.01 + 0.07 * a.dusk);
    U.uHazeCol.value.set(1.0, 0.78 - 0.1 * a.dusk, 0.46 - 0.12 * a.dusk);
    U.uShaftK.value = hz * low * 0.3;
    U.uShaftCol.value.set(1.0, 0.78 - 0.14 * a.dusk, 0.5 - 0.2 * a.dusk);
    U.uFake.value = P.features.fake ? 0.22 : 0;
    U.uTone.value = 0.2;
  }

  dispose() {
    this.post.dispose();
    for (const b of this.blobs.values()) this.scene.remove(b);
    this.blobs.clear();
    this.scene.remove(this.group, this.hemi, this.sun, this.sun.target);
    this.group.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } });
    this.blobGeo.dispose(); this.blobMat.map.dispose(); this.blobMat.dispose();
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.renderer.shadowMap.enabled = false;
  }
}
