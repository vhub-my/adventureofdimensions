// Adventure of Dimensions — the hero's level aura (soft light, no blocks). It grows with the hero's level:
//   tier 1 (lv 10+)  a faint glow and a few star motes at the feet
//   tier 2 (lv 25+)  the Starlight Sigil: a fine rune circle turning on the ground, more motes
//   tier 3 (lv 45+)  a soft column of light, and one elemental wisp for every element the hero knows
//   tier 4 (lv 65+)  a second, outer rune ring, a halo of light over the head, brighter wisps with long trails
//   tier 5 (lv 85+)  everything stronger; all four wisps once the hero is Awakened
//   MAX   (lv 100)   Ascended: a gold-and-element sigil that pulses, rays of light sweeping around the hero, a radiant
//                    wave rolling out every few seconds, a crown of light, fast wisps and a sparkle trail when moving
// One LevelAura instance draws every hero's aura (yours and other players'). Phone friendly: a handful of meshes and
// two point clouds per hero, fewer particles when `low` is set.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const ELEM_RGB = { earth: [0.56, 0.9, 0.35], fire: [1, 0.48, 0.2], water: [0.3, 0.75, 1], wind: [0.85, 0.72, 1] };
const ELEMS = ['earth', 'fire', 'water', 'wind'];
export function auraTier(level) { return level >= 100 ? 6 : level >= 85 ? 5 : level >= 65 ? 4 : level >= 45 ? 3 : level >= 25 ? 2 : level >= 10 ? 1 : 0; }
export const AURA_TIER_NAME = ['', 'Glimmer', 'Starlight Sigil', 'Pillar of Light', 'Radiant Halo', 'Elemental Choir', 'Ascended'];

let softTex = null;
function soft() {
  if (softTex) return softTex;
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.75)'); r.addColorStop(0.6, 'rgba(255,255,255,.18)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64); softTex = new THREE.CanvasTexture(c); return softTex;
}
const VS = 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }';
const add = (frag, uniforms) => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false, uniforms, vertexShader: VS, fragmentShader: frag });

// the ground sigil: inner glow, rune circle, spokes; uK = intensity, uOuter = outer ring on/off, uMax = max-level pulse
const SIGIL = `uniform float t, uK, uOuter, uMax, uRunes; uniform vec3 uCol, uCol2; varying vec2 vUv;
  float ring(float d,float r,float w){ return smoothstep(w,0.,abs(d-r)); }
  void main(){ vec2 p=vUv*2.-1.; float d=length(p), a=atan(p.y,p.x);
    float ra=a+t*.35, rb=a-t*.6, ro=a-t*.22;
    float g = ring(d,.62,.016)*1.1*uRunes + ring(d,.52,.01)*.8*uRunes + ring(d,.27,.012)*.6*uRunes;
    float runes = step(.5,fract(ra*12./6.2832+.25)) * smoothstep(.02,0.,abs(d-.57)-.028) * (.55+.45*sin(ra*24.+t*3.)) * uRunes;
    float spokes = smoothstep(.012,0.,abs(sin(rb*3.))*d) * step(.27,d) * step(d,.52) * .55 * uRunes;
    float outer = (ring(d,.9,.014) + step(.5,fract(ro*20./6.2832)) * smoothstep(.02,0.,abs(d-.84)-.018) * .8 + ring(d,.78,.008)*.6) * uOuter;
    float pulse = uMax * smoothstep(.06,0.,abs(d - fract(t*.33)*1.)) * (1.-fract(t*.33));
    float fill = smoothstep(.7,0.,d)*(.22+.18*(1.-step(.5,uRunes)));
    float k = (g+runes+spokes+outer)*(.85+.15*sin(t*2.)) + fill + pulse*1.2;
    vec3 c = mix(uCol, uCol2, smoothstep(.2,1.,d)); c = mix(c, vec3(1.), pulse*.4);
    k *= uK * smoothstep(1.,.92,d); gl_FragColor = vec4(c*k, k); }`;
const COLUMN = `uniform float t, uK; uniform vec3 uCol; varying vec2 vUv; void main(){
    float f=pow(1.-vUv.y,1.8)*.32*(.8+.2*sin(t*2.+vUv.x*31.4)); float streak=pow(max(0.,sin(vUv.x*6.2832*9.+t*.7)),18.)*pow(1.-vUv.y,1.5)*.35;
    float k=(f+streak)*uK; gl_FragColor=vec4(uCol*k,k);} `;
const RAYS = `uniform float t, uK; uniform vec3 uCol; varying vec2 vUv; void main(){
    float beam = pow(max(0., sin(vUv.x*6.2832*3. + t*.9)), 24.) + pow(max(0., sin(vUv.x*6.2832*5. - t*1.3)), 30.)*.7;
    float k = beam * pow(1.-vUv.y, 1.3) * smoothstep(0.,.08,vUv.y) * uK; gl_FragColor=vec4(uCol*k,k);} `;
const WAVE = `uniform float t, uK; uniform vec3 uCol; varying vec2 vUv; void main(){ vec2 p=vUv*2.-1.; float d=length(p);
    float ph = fract(t/3.2), r = ph; float k = smoothstep(.05,0.,abs(d-r)) * (1.-ph) * uK * step(d,1.);
    gl_FragColor=vec4(mix(uCol,vec3(1.),.4)*k,k);} `;

function points(n, low) {
  const N = low ? Math.ceil(n * 0.6) : n;
  const pos = new Float32Array(N * 3), col = new Float32Array(N * 3), size = new Float32Array(N);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('size', new THREE.BufferAttribute(size, 1));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { map: { value: soft() }, px: { value: 400 } },
    vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float px; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=size*px/max(.5,-mv.z); gl_Position=projectionMatrix*mv; }',
    fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ vec4 t=texture2D(map,gl_PointCoord); gl_FragColor=vec4(vC*t.a, t.a); }' });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.N = N; p.pos = pos; p.col = col; p.size = size;
  p.flush = () => { g.attributes.position.needsUpdate = g.attributes.color.needsUpdate = g.attributes.size.needsUpdate = true; };
  return p;
}
const rnd = (a, b) => a + Math.random() * (b - a);

class HeroAura {
  constructor(scene, low) { this.scene = scene; this.low = low; this.key = ''; this.parts = []; this.t = Math.random() * 10; }
  build(tier, elems, h) {
    this.dispose();
    const S = this.scene, low = this.low, max = tier >= 6, k = [0, 0.85, 0.85, 0.9, 1, 1.15, 1.35][tier];
    const gold = new THREE.Color(1, 0.86, 0.45), pale = new THREE.Color(0.78, 0.9, 1);
    const mainE = ELEM_RGB[elems[0]] || [1, 0.86, 0.45];
    this.h = h; this.tier = tier; this.elems = elems; this.U = [];
    const mk = (geo, mat, y = 0, flat = false) => { const m = new THREE.Mesh(geo, mat); if (flat) m.rotation.x = -Math.PI / 2; m.position.y = y; m.renderOrder = 3; m.frustumCulled = false; this.group.add(m); this.U.push(mat.uniforms); return m; };
    this.group = new THREE.Group(); S.add(this.group); this.parts.push(this.group);
    // ground sigil (tier 1 is only the soft glow: runes off)
    const sigU = { t: { value: 0 }, uK: { value: k }, uOuter: { value: tier >= 4 ? 1 : 0 }, uMax: { value: max ? 1 : 0 }, uRunes: { value: tier >= 2 ? 1 : 0.7 },
      uCol: { value: gold }, uCol2: { value: max ? new THREE.Color(...mainE).lerp(pale, 0.3) : pale } };
    const R = tier >= 4 ? 1.75 : 1.35;
    mk(new THREE.PlaneGeometry(R * 2, R * 2), add(SIGIL, sigU), 0.04, true);
    if (tier >= 3) { // light column
      mk(new THREE.CylinderGeometry(0.8, 1.0, 4.2 + tier * 0.25, 32, 1, true), add(COLUMN, { t: { value: 0 }, uK: { value: 1.0 + 0.3 * (tier - 3) }, uCol: { value: gold } }), (4.2 + tier * 0.25) / 2);
    }
    if (max) { // sweeping rays and the radiant wave
      mk(new THREE.CylinderGeometry(1.3, 1.9, 7, 40, 1, true), add(RAYS, { t: { value: 0 }, uK: { value: 0.9 }, uCol: { value: new THREE.Color(1, 0.92, 0.7) } }), 3.5);
      mk(new THREE.PlaneGeometry(9, 9), add(WAVE, { t: { value: 0 }, uK: { value: 0.9 }, uCol: { value: gold } }), 0.06, true);
    }
    if (tier >= 4) { // halo (crown of light at max)
      const halo = new THREE.Mesh(new THREE.TorusGeometry(max ? 0.38 : 0.32, max ? 0.045 : 0.032, 8, 64), new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
      halo.rotation.x = Math.PI / 2; halo.renderOrder = 3; this.group.add(halo); this.halo = halo;
    } else this.halo = null;
    // rising star motes (local to the hero)
    this.motes = points([0, 10, 18, 26, 32, 40, 56][tier], low); this.group.add(this.motes);
    this.ms = []; for (let i = 0; i < this.motes.N; i++) this.ms.push({ a: rnd(0, TAU), r: rnd(0.35, tier >= 4 ? 1.4 : 1.1), y: rnd(0, 3), v: rnd(0.35, 0.8) * (max ? 1.4 : 1), ph: rnd(0, TAU), e: i & 3 });
    // wisps with trails (world space, so trails stream behind a moving hero) + max-level sparkle trail
    const nW = tier >= 5 ? Math.max(elems.length, tier >= 5 && elems.length >= 4 ? 4 : elems.length) : tier >= 3 ? Math.max(1, Math.min(elems.length, tier - 2)) : 0;
    this.wEl = (elems.length ? elems : ['earth']).slice(0, Math.max(1, nW)); if (!nW) this.wEl = [];
    this.TR = tier >= 4 ? 34 : 22; if (low) this.TR = Math.ceil(this.TR * 0.6);
    this.hist = this.wEl.map(() => []);
    const trailN = this.wEl.length * this.TR + (max ? (low ? 24 : 44) : 0);
    this.trail = trailN ? points(trailN, false) : null; if (this.trail) { S.add(this.trail); this.parts.push(this.trail); }
    this.spark = max ? Array.from({ length: low ? 24 : 44 }, () => ({ life: 0 })) : null; this.sparkI = 0; this.lastPos = null;
  }
  dispose() {
    for (const o of this.parts) { o.parent && o.parent.remove(o); o.traverse((m) => { if (m.geometry) m.geometry.dispose(); if (m.material) m.material.dispose(); }); }
    this.parts = []; this.group = null; this.trail = null;
  }
  update(dt, obj, px) {
    const t = (this.t += dt), max = this.tier >= 6, h = this.h, g = this.group;
    obj.getWorldPosition(g.position);
    for (const u of this.U) { u.t.value = t; }
    if (this.halo) { this.halo.position.y = h + 0.3 + Math.sin(t * 2) * 0.04; this.halo.rotation.z = t * 0.6; }
    // motes
    const M = this.motes; M.material.uniforms.px.value = px;
    for (let i = 0; i < M.N; i++) {
      const s = this.ms[i]; s.y += s.v * dt; if (s.y > 3.4) { s.y = 0; s.a = rnd(0, TAU); }
      const tw = 0.55 + 0.45 * Math.sin(t * 5 + s.ph), f = Math.min(1, s.y * 2) * (1 - s.y / 3.4) * (this.tier === 1 ? 0.6 : 1);
      const ec = max && (i & 1) ? ELEM_RGB[ELEMS[s.e]] : [1.4, 1.25, 0.85];
      M.pos.set([Math.cos(s.a + t * 0.3) * s.r, s.y, Math.sin(s.a + t * 0.3) * s.r], i * 3);
      M.col.set([ec[0] * tw * f, ec[1] * tw * f, ec[2] * tw * f], i * 3); M.size[i] = (0.12 + 0.11 * tw) * (max ? 1.2 : 1);
    }
    M.flush();
    if (!this.trail) return;
    const T = this.trail, P = g.position, TR = this.TR; T.material.uniforms.px.value = px; let j = 0;
    const speed = max ? 2.4 : 1.6, n = this.wEl.length;
    for (let w = 0; w < n; w++) {
      const a = t * speed + w * TAU / n, r = 1.0 + 0.12 * Math.sin(t * 2 + w), y = 0.55 + w * 0.08 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.3 + w * 1.7)) * (h * 0.65);
      const hs = this.hist[w]; hs.unshift([P.x + Math.cos(a) * r, P.y + y, P.z + Math.sin(a) * r]); if (hs.length > TR) hs.pop();
      const c = ELEM_RGB[this.wEl[w]], b0 = this.tier >= 4 ? 1.7 : 1.35;
      for (let k = 0; k < TR; k++, j++) {
        const q = hs[Math.min(k, hs.length - 1)], f = 1 - k / TR, b = k === 0 ? b0 : 1.1;
        T.pos.set(q, j * 3); T.col.set([c[0] * f * b, c[1] * f * b, c[2] * f * b], j * 3); T.size[j] = k === 0 ? (max ? 0.75 : 0.6) : k < 3 ? 0.4 : 0.3 * f + 0.05;
      }
    }
    if (this.spark) { // sparkles left behind while moving
      const lp = this.lastPos, moved = lp ? Math.hypot(P.x - lp.x, P.z - lp.z) : 0; this.lastPos = { x: P.x, z: P.z };
      if (moved > 0.02 && moved < 3) for (let e = 0; e < 2; e++) { const s = this.spark[this.sparkI++ % this.spark.length]; s.life = 1; s.x = P.x + rnd(-0.5, 0.5); s.y = P.y + rnd(0.1, 1.4); s.z = P.z + rnd(-0.5, 0.5); s.e = ELEMS[(Math.random() * 4) | 0]; }
      for (const s of this.spark) {
        if (s.life > 0) { s.life -= dt * 1.1; s.y += dt * 0.5; }
        const f = Math.max(0, s.life), c = ELEM_RGB[s.e] || [1, 1, 1];
        T.pos.set(f > 0 ? [s.x, s.y, s.z] : [0, -999, 0], j * 3); T.col.set([c[0] * f * 1.3, c[1] * f * 1.3, c[2] * f * 1.3], j * 3); T.size[j] = 0.25 * f; j++;
      }
    }
    T.flush();
  }
}

export class LevelAura {
  constructor(scene, { low = false } = {}) { this.scene = scene; this.low = low; this.map = new Map(); }
  // obj = the hero's model, level, elems = elements known (array of names), awakened = all four trials passed
  set(id, obj, level, elems, awakened) {
    let a = this.map.get(id);
    const tier = obj ? auraTier(level) : 0;
    const el = awakened ? ELEMS.slice() : (elems || []).filter((e) => ELEM_RGB[e]);
    const key = `${tier}|${el.join(',')}|${obj ? obj.uuid : ''}`;
    if (!tier) { if (a) { a.dispose(); this.map.delete(id); } return; }
    if (!a) { a = new HeroAura(this.scene, this.low); this.map.set(id, a); }
    a.obj = obj;
    if (a.key !== key) { a.key = key; a.build(tier, el, (obj.userData && obj.userData.h) || 1.8); }
  }
  forget(id) { const a = this.map.get(id); if (a) { a.dispose(); this.map.delete(id); } }
  update(dt, renderer) {
    const px = renderer ? renderer.domElement.height * 0.5 : 400;
    for (const [id, a] of this.map) {
      if (!a.obj || !a.obj.parent) { a.dispose(); this.map.delete(id); continue; }
      a.group.visible = a.obj.visible !== false; if (a.trail) a.trail.visible = a.group.visible;
      if (a.group.visible) a.update(dt, a.obj, px);
    }
  }
}
