// Adventure of Dimensions — the Companion aura (docs/PET_SYNERGY.md section 5). Like the hero's level aura
// (js/levelaura.js) it only adds light, in the Companion's element colour, and grows with the Companion's level:
//   1 Spark (5)      a soft ring under its feet
//   2 Glow (15)      the ring glows, and motes of light rise
//   3 Crest (25)     its element sigil turns under it
//   4 Halo (35)      a small halo floats above it
//   5 Radiance (45)  twin rings turn in opposite directions, and sparkles appear
//   6 Bond Star (50) prismatic rings, and a star shines above it
// One PetAura per Companion (yours and other players'). It is a group in the scene that follows an Object3D; scale()
// makes it big for the Synergy form, flare() makes it blaze up while the Companion transforms. Cheap on phones: a few
// planes with shared canvas textures and one small point cloud.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const tex = {};
function canvasTex(key, size, draw) {
  if (tex[key]) return tex[key];
  const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.translate(size / 2, size / 2); draw(g, size / 2);
  const t = new THREE.CanvasTexture(c); t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return (tex[key] = t);
}
const glowTex = () => canvasTex('glow', 128, (g, R) => { const r = g.createRadialGradient(0, 0, 0, 0, 0, R); r.addColorStop(0, 'rgba(255,255,255,.75)'); r.addColorStop(0.45, 'rgba(255,255,255,.25)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-R, -R, R * 2, R * 2); });
const ringTex = () => canvasTex('ring', 256, (g, R) => { g.strokeStyle = '#fff'; g.shadowColor = '#fff'; g.shadowBlur = 10; g.lineWidth = 7; g.beginPath(); g.arc(0, 0, R * 0.86, 0, TAU); g.stroke(); g.lineWidth = 2; g.globalAlpha = 0.6; g.setLineDash([10, 12]); g.beginPath(); g.arc(0, 0, R * 0.72, 0, TAU); g.stroke(); });
const dotTex = () => canvasTex('dot', 64, (g, R) => { const r = g.createRadialGradient(0, 0, 0, 0, 0, R); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.3, 'rgba(255,255,255,.6)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-R, -R, R * 2, R * 2); });
const starTex = () => canvasTex('star', 128, (g, R) => {
  const r = g.createRadialGradient(0, 0, 0, 0, 0, R * 0.5); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(-R, -R, R * 2, R * 2);
  g.fillStyle = '#fff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * TAU - Math.PI / 2, d = i & 1 ? R * 0.28 : R * 0.9; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } g.closePath(); g.fill();
});
// the element sigils: simple original shapes (earth: a mountain in a square, fire: a flame, water: a drop and waves, wind: a spiral)
function sigilTex(elem) {
  return canvasTex('sig_' + elem, 256, (g, R) => {
    g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = 6; g.lineCap = g.lineJoin = 'round'; g.shadowColor = '#fff'; g.shadowBlur = 8;
    g.beginPath(); g.arc(0, 0, R * 0.9, 0, TAU); g.stroke();
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; g.beginPath(); g.moveTo(Math.cos(a) * R * 0.8, Math.sin(a) * R * 0.8); g.lineTo(Math.cos(a) * R * (i % 3 ? 0.74 : 0.66), Math.sin(a) * R * (i % 3 ? 0.74 : 0.66)); g.stroke(); }
    const S = R * 0.45; g.lineWidth = 7; g.beginPath();
    if (elem === 'earth') { g.rect(-S, -S, S * 2, S * 2); g.moveTo(-S * 0.8, S * 0.6); g.lineTo(-S * 0.2, -S * 0.5); g.lineTo(S * 0.15, S * 0.1); g.lineTo(S * 0.45, -S * 0.25); g.lineTo(S * 0.8, S * 0.6); }
    else if (elem === 'fire') { g.moveTo(0, -S * 1.1); g.bezierCurveTo(S * 0.9, -S * 0.2, S * 0.8, S * 0.9, 0, S); g.bezierCurveTo(-S * 0.8, S * 0.9, -S * 0.9, -S * 0.2, 0, -S * 1.1); g.moveTo(0, -S * 0.2); g.bezierCurveTo(S * 0.4, S * 0.2, S * 0.3, S * 0.7, 0, S * 0.7); g.bezierCurveTo(-S * 0.3, S * 0.7, -S * 0.4, S * 0.2, 0, -S * 0.2); }
    else if (elem === 'water') { g.moveTo(0, -S * 1.05); g.bezierCurveTo(S * 0.9, 0, S * 0.7, S * 0.75, 0, S * 0.75); g.bezierCurveTo(-S * 0.7, S * 0.75, -S * 0.9, 0, 0, -S * 1.05); g.moveTo(-S * 1.1, S * 1.05); g.quadraticCurveTo(-S * 0.55, S * 0.8, 0, S * 1.05); g.quadraticCurveTo(S * 0.55, S * 1.3, S * 1.1, S * 1.05); }
    else { for (let a = 0; a < TAU * 2.2; a += 0.15) { const d = S * 0.08 + a * S * 0.08; g.lineTo(Math.cos(a) * d, Math.sin(a) * d); } }
    g.stroke();
  });
}
const prismTex = () => canvasTex('prism', 256, (g, R) => {
  for (let i = 0; i < 72; i++) { const a0 = i / 72 * TAU, a1 = (i + 1.3) / 72 * TAU; g.strokeStyle = `hsl(${i * 5},100%,65%)`; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, R * 0.84, a0, a1); g.stroke(); }
});
const addMat = (map, color, o = 1) => new THREE.MeshBasicMaterial({ map, color, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
function flat(map, color, size, o) { const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), addMat(map, color, o)); m.renderOrder = 3; m.frustumCulled = false; m.userData.noShadow = true; return m; }
function sprite(map, color, size) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); s.scale.setScalar(size); s.renderOrder = 4; return s; }

export class PetAura {
  constructor(scene, low = false) { this.scene = scene; this.low = low; this.g = new THREE.Group(); this.g.visible = false; scene.add(this.g); this.key = ''; this.k = 1; this.kTo = 1; this.fl = 0; this.t = 0; this.parts = null; }
  // tier 0..6, colour (0xRRGGBB), elem name; h = the Companion's height
  set(tier, color, elem, h) {
    const key = tier + ':' + color + ':' + elem + ':' + (h || 0).toFixed(2); if (key === this.key) return; this.key = key;
    this.clear(); this.tier = tier; this.h = h || 0.8; if (!tier) return;
    const c = new THREE.Color(color), w = new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.55), p = this.parts = { motes: null };
    p.glow = flat(glowTex(), c, 1.9, tier >= 2 ? 0.75 : 0.45); p.glow.position.y = 0.03;
    p.ring = flat(ringTex(), w, 1.5, 0.9); p.ring.position.y = 0.05;
    this.g.add(p.glow, p.ring);
    if (tier >= 2) { // motes rising
      const n = this.low ? 6 : tier >= 5 ? 14 : 9, geo = new THREE.BufferGeometry(), pos = new Float32Array(n * 3); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      p.motes = new THREE.Points(geo, new THREE.PointsMaterial({ map: dotTex(), color: w, size: 0.14, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
      p.motes.frustumCulled = false; p.motes.renderOrder = 4; p.seed = Array.from({ length: n }, (_, i) => [i * 2.39, 0.35 + (i * 0.37) % 0.4, (i * 0.61) % 1]); this.g.add(p.motes);
    }
    if (tier >= 3) { p.sig = flat(sigilTex(elem || 'earth'), w, 1.25, 0.85); p.sig.position.y = 0.06; this.g.add(p.sig); }
    if (tier >= 4) { p.halo = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 6, 28).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: w, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false, fog: false })); p.halo.renderOrder = 4; this.g.add(p.halo); }
    if (tier >= 5) { p.ring2 = flat(ringTex(), c, 2.05, 0.6); p.ring2.position.y = 0.04; this.g.add(p.ring2); p.spk = [0, 1, 2].map(() => { const s = sprite(starTex(), w, 0.16); this.g.add(s); return s; }); }
    if (tier >= 6) { p.prism = flat(prismTex(), new THREE.Color(0xffffff), 2.4, 0.7); p.prism.position.y = 0.045; p.star = sprite(starTex(), new THREE.Color(0xfff6c8), 0.42); this.g.add(p.prism, p.star); }
    this.g.visible = true;
  }
  clear() { for (const o of this.g.children.slice()) { this.g.remove(o); if (o.geometry) o.geometry.dispose(); if (o.material) o.material.dispose(); } this.parts = null; this.g.visible = false; }
  dispose() { this.clear(); this.scene.remove(this.g); }
  scale(k) { this.kTo = k; }            // 1 = the Companion; bigger for the Synergy form
  flare(dur = 1.4) { this.fl = Math.max(this.fl, dur); this.flDur = dur; } // the transformation flash
  // follow obj (its world position); h = height for the halo and star; vis = draw at all
  update(dt, obj, h, vis = true) {
    const p = this.parts; if (!p || !obj) { this.g.visible = false; return; }
    this.g.visible = vis && obj.visible !== false; if (!this.g.visible) return;
    this.t += dt; this.k += (this.kTo - this.k) * Math.min(1, dt * 4); this.fl = Math.max(0, this.fl - dt);
    const t = this.t, k = this.k, f = this.fl > 0 ? Math.sin(Math.PI * this.fl / (this.flDur || 1)) : 0, top = (h || this.h);
    obj.getWorldPosition(this.g.position);
    this.g.scale.setScalar(k * (1 + f * 0.8));
    const pulse = 0.85 + Math.sin(t * 2.2) * 0.15;
    p.glow.material.opacity = Math.min(1, (this.tier >= 2 ? 0.7 : 0.45) * pulse + f);
    p.ring.rotation.y = t * 0.5; p.ring.material.opacity = Math.min(1, 0.85 + f);
    if (p.sig) p.sig.rotation.y = -t * 0.35;
    if (p.ring2) p.ring2.rotation.y = -t * 0.8;
    if (p.prism) p.prism.rotation.y = t * 0.3;
    const hk = top / k; // heights in the group's own (scaled) units
    if (p.halo) { p.halo.position.y = hk + 0.12 + Math.sin(t * 1.6) * 0.03; p.halo.rotation.y = t; }
    if (p.star) { p.star.position.y = hk + (p.halo ? 0.42 : 0.3); const s = 0.38 + Math.sin(t * 2.6) * 0.06 + f * 0.3; p.star.scale.setScalar(s); }
    if (p.spk) p.spk.forEach((s, i) => { const a = t * 0.9 + i * TAU / 3, tw = Math.max(0, Math.sin(t * 3 + i * 2)); s.position.set(Math.cos(a) * 0.62, 0.25 + hk * 0.5 + Math.sin(t * 1.3 + i) * 0.2, Math.sin(a) * 0.62); s.scale.setScalar(0.08 + tw * 0.14); });
    if (p.motes) {
      const a = p.motes.geometry.attributes.position, n = a.count;
      for (let i = 0; i < n; i++) { const [ph, r, o] = p.seed[i], u = (t * 0.35 + o) % 1, ang = ph + t * 0.6; a.setXYZ(i, Math.cos(ang) * r, u * (hk + 0.4), Math.sin(ang) * r); }
      a.needsUpdate = true; p.motes.material.opacity = 0.9;
    }
  }
}
