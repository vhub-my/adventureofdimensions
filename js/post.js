// Post-processing for Adventure of Dimensions: one cheap final pass (tone map + colour grade + golden haze), a soft bloom
// on glowing things and a sun-shaft pass. Contract: docs/DESIGN.md "Living blocks: atmosphere and post".
//
// Everything is opt-in per frame. With no feature switched on (quality 0) render() is exactly renderer.render(): no render
// target exists, nothing is allocated. Targets are created lazily, rebuilt when the drawing buffer changes size (window
// resize, orientation, pixel ratio) and freed when the features go away or on dispose().
//
// The scene is drawn into a half-float target that stores DISPLAY-referred colour (the same numbers the canvas would
// hold): see _sceneTarget(). So every material, including the hand-written glow shaders that skip colour management,
// looks the same as without post; the final pass then decodes, adds glow/shafts/haze in linear light, tone maps,
// re-encodes and grades.
import * as THREE from 'three';

const VERT = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const LIN = 'vec3 toLin(vec3 c) { return pow(max(c, vec3(0.0)), vec3(2.2)); }\n';

const FRAG_BRIGHT = `uniform sampler2D tScene; uniform vec2 uTexel; uniform float uTh, uKnee; varying vec2 vUv;
${LIN}
vec3 tap(vec2 o) {
  vec3 c = toLin(texture2D(tScene, vUv + o).rgb);
  float l = max(c.r, max(c.g, c.b)), rq = clamp(l - uTh + uKnee, 0.0, 2.0 * uKnee);
  rq = rq * rq / (4.0 * uKnee + 1e-4);
  return c * (max(rq, l - uTh) / max(l, 1e-4));
}
void main() { gl_FragColor = vec4((tap(uTexel * vec2(-1.0, -1.0)) + tap(uTexel * vec2(1.0, -1.0)) + tap(uTexel * vec2(-1.0, 1.0)) + tap(uTexel * vec2(1.0, 1.0))) * 0.25, 1.0); }`;

const FRAG_DOWN = `uniform sampler2D tSrc; uniform vec2 uTexel; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv).rgb * 4.0;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, -1.0)).rgb;
  c += texture2D(tSrc, vUv + uTexel * vec2(-1.0, 1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 1.0)).rgb;
  gl_FragColor = vec4(c * 0.125, 1.0);
}`;

// upsample (additive into the next bigger level)
const FRAG_UP = `uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uK; varying vec2 vUv;
void main() {
  vec3 c = texture2D(tSrc, vUv + uTexel * vec2(-1.0, 0.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(1.0, 0.0)).rgb
         + texture2D(tSrc, vUv + uTexel * vec2(0.0, -1.0)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0.0, 1.0)).rgb;
  c += (texture2D(tSrc, vUv + uTexel * vec2(-0.7, -0.7)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0.7, -0.7)).rgb
      + texture2D(tSrc, vUv + uTexel * vec2(-0.7, 0.7)).rgb + texture2D(tSrc, vUv + uTexel * vec2(0.7, 0.7)).rgb) * 2.0;
  gl_FragColor = vec4(c * (uK / 12.0), 1.0);
}`;

// radial sun shafts: how much open sky lies between this pixel and the sun (depth 1 = nothing drawn = sky)
const FRAG_SHAFT = `uniform sampler2D tDepth; uniform vec2 uSun; uniform float uAspect; varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  const int N = 18;
  vec2 d = (uSun - vUv) * 0.92 / float(N);
  vec2 p = vUv + d * hash(gl_FragCoord.xy);
  float sum = 0.0, w = 1.0;
  for (int i = 0; i < N; i++) {
    vec2 q = (p - uSun) * vec2(uAspect, 1.0);
    float s = max(0.0, 1.0 - length(q) * 1.6);
    float sky = step(0.99999, texture2D(tDepth, p).x);
    sum += sky * s * s * w; w *= 0.955; p += d;
  }
  gl_FragColor = vec4(vec3(sum / float(N) * 2.2), 1.0);
}`;

const FRAG_COMP = `uniform sampler2D tScene, tBloom, tShaft;
uniform float uExposure, uBloomK, uShaftK, uHaze, uSat, uGamma, uVig, uAspect, uContrast, uTone, uFake, uTime;
uniform vec3 uGain, uLift, uShaftCol, uHazeCol; uniform vec2 uSun;
varying vec2 vUv;
${LIN}
vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
// gentle shoulder: identity below 0.8, rolls highlights off without touching the mid tones (or the sky's blue)
vec3 shoulder(vec3 x) { vec3 o = max(x - 0.8, vec3(0.0)); return min(x, vec3(0.8)) + 0.2 * (1.0 - exp(-o * 5.0)); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec3 lin = toLin(texture2D(tScene, vUv).rgb);
  #ifdef BLOOM
  lin += texture2D(tBloom, vUv).rgb * uBloomK;
  #endif
  #ifdef SHAFT
  lin += uShaftCol * texture2D(tShaft, vUv).r * uShaftK;
  #endif
  vec2 sd = (vUv - uSun) * vec2(uAspect, 1.0);
  lin += uHazeCol * (exp(-dot(sd, sd) * 2.2) * 0.75 + exp(-dot(sd, sd) * 0.35) * 0.25) * uHaze;
  float l0 = max(lin.r, max(lin.g, lin.b));
  lin += lin * max(l0 - 0.7, 0.0) * uFake; // quality 1: no blur, just a slightly hotter look on bright things
  lin *= uExposure;
  vec3 t = mix(shoulder(lin), aces(lin), uTone);
  vec3 g = pow(max(t, vec3(0.0)), vec3(1.0 / 2.2));
  g = (g - 0.5) * uContrast + 0.5;
  g = g * uGain + uLift * (1.0 - g);
  g = pow(max(g, vec3(0.0)), vec3(1.0 / uGamma));
  float y = dot(g, vec3(0.299, 0.587, 0.114));
  g = mix(vec3(y), g, uSat);
  vec2 vv = (vUv - 0.5) * vec2(1.0, 0.8);
  g *= 1.0 - uVig * smoothstep(0.3, 0.9, length(vv));
  g += (hash(gl_FragCoord.xy + uTime) - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(g, 0.0, 1.0), 1.0);
}`;

export class Post {
  constructor(renderer) {
    this.renderer = renderer;
    this.features = { grade: false, bloom: false, shafts: false, haze: false, fake: false };
    // look uniforms, written by Sky.update (the look is computed there: zone, time of day, sun position)
    this.U = {
      uExposure: { value: 1.2 }, uBloomK: { value: 0.5 }, uShaftK: { value: 0 }, uHaze: { value: 0 }, uSat: { value: 1.08 }, uGamma: { value: 1 },
      uVig: { value: 0.14 }, uAspect: { value: 1.7 }, uContrast: { value: 1.04 }, uTone: { value: 0.55 }, uFake: { value: 0 }, uTime: { value: 0 },
      uGain: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3() },
      uShaftCol: { value: new THREE.Vector3(1, 0.8, 0.5) }, uHazeCol: { value: new THREE.Vector3(1, 0.7, 0.4) }, uSun: { value: new THREE.Vector2(0.8, 0.8) },
    };
    this.bloomTh = 0.82; this.bloomKnee = 0.45;
    this.stats = { calls: 0, tris: 0 };
    this.targetCount = 0; // live render targets (tests assert 0 at quality 0)
    this._rt = null; this._bl = null; this._sh = null; this._w = 0; this._h = 0; this._key = '';
    this._mats = new Map(); this._geo = null; this._mesh = null; this._cam = null; this._scene = null;
    this._size = new THREE.Vector2();
    this._float = false;
  }

  // ---- which passes run. Anything off costs nothing; all off = plain renderer.render.
  setFeatures(f) {
    const o = this.features;
    const n = { grade: !!f.grade, bloom: !!f.bloom, shafts: !!f.shafts, haze: !!f.haze, fake: !!f.fake };
    if (n.grade === o.grade && n.bloom === o.bloom && n.shafts === o.shafts && n.haze === o.haze && n.fake === o.fake) return;
    Object.assign(o, n);
    if (!this.active) this._free();
  }
  get active() { const f = this.features; return f.grade || f.bloom || f.shafts || f.haze; }

  _quad() {
    if (this._mesh) return;
    const g = this._geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this._mesh = new THREE.Mesh(g, null); this._mesh.frustumCulled = false;
    this._scene = new THREE.Scene(); this._scene.add(this._mesh);
    this._cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  }
  _mat(key, frag, uniforms, defines, blend) {
    let m = this._mats.get(key);
    if (!m) {
      m = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: frag, uniforms, defines: defines || {}, depthTest: false, depthWrite: false, fog: false, toneMapped: false });
      if (blend) { m.blending = THREE.CustomBlending; m.blendEquation = THREE.AddEquation; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneFactor; }
      this._mats.set(key, m);
    }
    return m;
  }

  _free() {
    for (const t of [this._rt, this._sh, ...(this._bl || [])]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); this.targetCount--; }
    this._rt = this._sh = null; this._bl = null; this._w = this._h = 0; this._key = '';
  }
  _target(w, h, type, depth) {
    const t = new THREE.WebGLRenderTarget(w, h, { type, depthBuffer: !!depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
    this.targetCount++; return t;
  }
  // (re)build the targets for the current drawing-buffer size and feature set
  _build(w, h) {
    this._free();
    const gl = this.renderer;
    this._float = gl.extensions.has('EXT_color_buffer_float') || gl.extensions.has('EXT_color_buffer_half_float');
    const type = this._float ? THREE.HalfFloatType : THREE.UnsignedByteType, f = this.features;
    const rt = this._rt = this._target(w, h, type, true);
    // Display-referred storage: three renders a non-XR target in linear light. Flagging it like an XR target makes every
    // material (and the hand-written shaders that never convert) write the same sRGB-encoded numbers the canvas gets.
    rt.isXRRenderTarget = true; rt.texture.colorSpace = THREE.SRGBColorSpace;
    if (f.shafts) { rt.depthTexture = new THREE.DepthTexture(w, h); rt.depthTexture.type = THREE.UnsignedIntType; this._sh = this._target(Math.max(2, w >> 1), Math.max(2, h >> 1), THREE.UnsignedByteType, false); }
    if (f.bloom) {
      this._bl = [];
      for (let i = 1; i <= 4; i++) this._bl.push(this._target(Math.max(2, w >> i), Math.max(2, h >> i), type, false));
    }
    this._w = w; this._h = h; this._key = Post.key(f);
  }
  static key(f) { return `${+f.grade}${+f.bloom}${+f.shafts}`; }

  _pass(mat, target) {
    const r = this.renderer; this._mesh.material = mat;
    r.setRenderTarget(target); r.render(this._scene, this._cam);
  }

  // Draws the scene. Replaces renderer.render(scene, camera) in the frame loop.
  render(scene, camera) {
    const r = this.renderer, f = this.features;
    if (!this.active) { r.render(scene, camera); this.stats.calls = r.info.render.calls; this.stats.tris = r.info.render.triangles; return; }
    r.getDrawingBufferSize(this._size);
    const w = this._size.x | 0, h = this._size.y | 0;
    if (!w || !h) { r.render(scene, camera); return; }
    if (!this._rt || w !== this._w || h !== this._h || this._key !== Post.key(f)) this._build(w, h);
    this._quad();
    const U = this.U, rt = this._rt, prevClear = r.autoClear, prevTarget = r.getRenderTarget();
    U.uAspect.value = w / h; U.uTime.value = (U.uTime.value + 1.37) % 100;

    r.setRenderTarget(rt); r.render(scene, camera);
    this.stats.calls = r.info.render.calls; this.stats.tris = r.info.render.triangles;
    r.autoClear = false;

    const bl = this._bl;
    if (f.bloom && bl) {
      const tex = rt.texture;
      const bm = this._mat('bright', FRAG_BRIGHT, { tScene: { value: tex }, uTexel: { value: new THREE.Vector2() }, uTh: { value: 0 }, uKnee: { value: 0 } });
      bm.uniforms.tScene.value = tex; bm.uniforms.uTexel.value.set(1 / w, 1 / h); bm.uniforms.uTh.value = this.bloomTh; bm.uniforms.uKnee.value = this.bloomKnee;
      this._pass(bm, bl[0]);
      for (let i = 1; i < bl.length; i++) {
        const m = this._mat('down' + i, FRAG_DOWN, { tSrc: { value: bl[i - 1].texture }, uTexel: { value: new THREE.Vector2(1 / bl[i - 1].width, 1 / bl[i - 1].height) } });
        this._pass(m, bl[i]);
      }
      for (let i = bl.length - 1; i > 0; i--) {
        const m = this._mat('up' + i, FRAG_UP, { tSrc: { value: bl[i].texture }, uTexel: { value: new THREE.Vector2(1 / bl[i].width, 1 / bl[i].height) }, uK: { value: 1 } }, null, true);
        this._pass(m, bl[i - 1]);
      }
    }
    if (f.shafts && this._sh && U.uShaftK.value > 0.004) {
      const m = this._mat('shaft', FRAG_SHAFT, { tDepth: { value: rt.depthTexture }, uSun: U.uSun, uAspect: U.uAspect });
      this._pass(m, this._sh);
    }
    const shaft = f.shafts && U.uShaftK.value > 0.004;
    const ck = `comp${+!!(f.bloom && bl)}${+shaft}`;
    let cm = this._mats.get(ck);
    if (!cm) {
      const d = {}; if (f.bloom && bl) d.BLOOM = 1; if (shaft) d.SHAFT = 1;
      cm = this._mat(ck, FRAG_COMP, { ...U, tScene: { value: rt.texture }, tBloom: { value: bl ? bl[0].texture : null }, tShaft: { value: this._sh ? this._sh.texture : null } }, d);
    }
    cm.uniforms.tScene.value = rt.texture; cm.uniforms.tBloom.value = bl ? bl[0].texture : null; cm.uniforms.tShaft.value = this._sh ? this._sh.texture : null;
    this._pass(cm, null);
    r.autoClear = prevClear; r.setRenderTarget(prevTarget);
  }

  dispose() {
    this._free();
    for (const m of this._mats.values()) m.dispose();
    this._mats.clear();
    if (this._geo) { this._geo.dispose(); this._geo = null; }
    this._mesh = null; this._scene = null;
  }
}
