// Hero portraits and the bedroom cutscene set.
import * as THREE from 'three';
import { heroModel, box } from './models.js';

export function makePortraits(renderer, keys) {
  const out = {};
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x27305a);
  sc.add(new THREE.AmbientLight(0xffffff, 1.5));
  const d = new THREE.DirectionalLight(0xffffff, 1.6); d.position.set(2, 4, 5); sc.add(d);
  const cam = new THREE.PerspectiveCamera(30, 0.8, 0.1, 30);
  cam.position.set(1.5, 1.5, 4.6); cam.lookAt(0, 0.98, 0);
  renderer.setPixelRatio(1);
  renderer.setSize(160, 200, false);
  for (const k of keys) {
    const m = heroModel(k);
    m.rotation.y = 0.25;
    sc.add(m);
    renderer.render(sc, cam);
    out[k] = renderer.domElement.toDataURL('image/png');
    sc.remove(m);
  }
  return out;
}

export class Room {
  constructor() {
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0x0a0c1c);
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.1, 60);
    this.amb = new THREE.AmbientLight(0x8090c8, 0.9); s.add(this.amb);
    this.moon = new THREE.DirectionalLight(0xa8c0ff, 1.1); this.moon.position.set(0, 4, -6); s.add(this.moon);
    this.glow = new THREE.PointLight(0xc070ff, 0, 9); this.glow.position.set(-0.6, 0.6, 0.9); s.add(this.glow);
    const add = (...m) => m.forEach((x) => s.add(x));
    // floor planks, walls
    for (let i = -4; i < 4; i++) add(box(0.96, 0.1, 8, i % 2 ? 0x8a6238 : 0x7a5630, i + 0.5, -0.05, 0));
    add(box(8, 4, 0.2, 0xb8a888, 0, 2, -4.1), box(0.2, 4, 8, 0xa89878, -4.1, 2, 0), box(0.2, 4, 8, 0xa89878, 4.1, 2, 0));
    // window
    this.window = box(1.8, 1.4, 0.06, 0xbcd0ff, 0, 2.2, -3.98, 1);
    add(this.window, box(2.1, 0.12, 0.3, 0x6a4a2a, 0, 1.44, -3.9), box(0.08, 1.4, 0.08, 0x6a4a2a, 0, 2.2, -3.94), box(1.8, 0.08, 0.08, 0x6a4a2a, 0, 2.2, -3.94));
    // beds
    const bed = (x, blanket) => add(box(1.5, 0.4, 2.6, 0x6a4a2a, x, 0.2, -2.5), box(1.4, 0.2, 2.5, 0xf0f0ea, x, 0.5, -2.5),
      box(1.44, 0.14, 1.5, blanket, x, 0.62, -2.0), box(0.8, 0.14, 0.4, 0xffffff, x, 0.64, -3.4), box(1.5, 0.9, 0.12, 0x6a4a2a, x, 0.6, -3.8));
    bed(-2.3, 0x3a6ac8); bed(2.3, 0xe07aa8);
    // rug, toy chest, shelf
    add(box(2.6, 0.03, 1.6, 0xb84a4a, 1.0, 0.015, 1.2), box(1.0, 0.6, 0.6, 0x8a5a2a, 3.3, 0.3, 2.6), box(0.3, 1.6, 1.2, 0x6a4a2a, -3.8, 0.8, 1.5),
      box(0.2, 0.3, 0.2, 0xe05050, -3.8, 1.75, 1.2), box(0.2, 0.4, 0.2, 0x50a0e0, -3.8, 1.8, 1.7));
    // the loose plank and the scroll
    this.plank = new THREE.Group(); this.plank.position.set(-0.85, 0.02, 0.9);
    this.plank.add(box(0.5, 0.06, 1.4, 0x9a7240, 0.25, 0, 0)); s.add(this.plank);
    add(box(0.5, 0.04, 1.4, 0x1a120a, -0.6, -0.015, 0.9));
    this.scrollMat = new THREE.MeshLambertMaterial({ color: 0xcfc6a8, emissive: 0xc070ff, emissiveIntensity: 0 });
    this.scroll = new THREE.Group();
    const roll = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.9), this.scrollMat);
    const cap1 = box(0.2, 0.2, 0.06, 0x8a6a3e, 0, 0, 0.47), cap2 = box(0.2, 0.2, 0.06, 0x8a6a3e, 0, 0, -0.47);
    this.scroll.add(roll, cap1, cap2); this.scroll.position.set(-0.6, 0.12, 0.9); s.add(this.scroll);
    // jewel for the ending
    this.jewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.16), new THREE.MeshLambertMaterial({ color: 0xff70e0, emissive: 0xff70e0, emissiveIntensity: 0.9 }));
    this.jewel.position.set(0.5, 1.72, -3.86); s.add(this.jewel);
    // the twins
    this.austin = heroModel('austin'); this.abigail = heroModel('abigail');
    for (const m of [this.austin, this.abigail]) { const p = m.userData.parts; if (p.weapon) p.weapon.visible = false; }
    const ap = this.abigail.userData.parts; ap.wingL.visible = ap.wingR.visible = ap.halo.visible = false;
    add(this.austin, this.abigail);
    this.from = new THREE.Vector3(); this.to = new THREE.Vector3();
  }
  pose(m, x, y, z, ry, lying) { m.position.set(x, y, z); m.rotation.set(lying ? -Math.PI / 2 : 0, lying ? 0 : ry, 0); }
  // returns false for slides rendered from the game world ("dream")
  apply(cam, t) {
    if (cam === 'dream' || cam.startsWith('zone')) return false;
    const A = this.austin, G = this.abigail;
    let night = true, glow = 0, plankUp = 0, scroll = false, jewel = false;
    const asleep = () => { this.pose(A, -2.3, 0.72, -1.55, 0, true); this.pose(G, 2.3, 0.72, -1.55, 0, true); };
    switch (cam) {
      case 'wide': asleep(); this.from.set(5.2, 4.2, 6.2); this.to.set(0, 0.8, -1); break;
      case 'beds': asleep(); this.from.set(0, 3.4, 2.2); this.to.set(0, 0.6, -2.6); break;
      case 'awake': this.pose(A, -0.9, 0, -0.2, Math.PI / 2); this.pose(G, 0.9, 0, -0.2, -Math.PI / 2); this.from.set(0, 1.9, 4.4); this.to.set(0, 1.1, 0); break;
      case 'plank': this.pose(A, -1.6, 0, 0.9, Math.PI / 2); this.pose(G, 0.7, 0, 0.9, -Math.PI / 2); plankUp = 0.5; this.from.set(-0.2, 1.0, 3.4); this.to.set(-0.7, 0.3, 0.9); break;
      case 'scroll': this.pose(A, -1.6, 0, 0.9, Math.PI / 2); this.pose(G, 0.4, 0, 0.9, -Math.PI / 2); plankUp = 1.3; scroll = true; glow = 0.6; this.from.set(0.2, 2.5, 3.6); this.to.set(-0.6, 0.3, 0.9); break;
      case 'touch': case 'flash': this.pose(A, -1.4, 0, 0.9, Math.PI / 2); this.pose(G, 0.2, 0, 0.9, -Math.PI / 2); plankUp = 1.3; scroll = true; glow = 3 + Math.sin(t * 9) * 0.8; this.from.set(1.6, 1.7, 3.6); this.to.set(-0.6, 0.6, 0.9); break;
      case 'morning': night = false; this.pose(A, -0.9, 0, 0.4, 0.3); this.pose(G, 0.9, 0, 0.4, -0.3); this.from.set(4.6, 3.4, 5.8); this.to.set(0, 1, -1); break;
      default: night = false; jewel = true; this.pose(A, -0.6, 0, -1.6, Math.PI); this.pose(G, 0.9, 0, -1.6, Math.PI); this.from.set(1.9, 2.3, -0.4); this.to.set(0.4, 1.6, -3.9);
    }
    const arm = cam === 'touch' || cam === 'flash' ? -1.1 : 0;
    A.userData.parts.armR.rotation.x = arm; G.userData.parts.armR.rotation.x = arm;
    this.scene.background.setHex(night ? 0x0a0c1c : 0xf0d8a8);
    this.amb.color.setHex(night ? 0x8090c8 : 0xfff0d8); this.amb.intensity = night ? 0.9 : 1.7;
    this.moon.color.setHex(night ? 0xa8c0ff : 0xffe0a0); this.moon.intensity = night ? 1.1 : 2;
    this.window.material.color.setHex(night ? 0xbcd0ff : 0xfff2c0);
    this.glow.intensity = glow * 2; this.scrollMat.emissiveIntensity = Math.min(1, glow * 0.4);
    this.plank.rotation.z = plankUp; this.scroll.visible = scroll;
    this.jewel.visible = jewel; this.jewel.rotation.y = t * 1.5;
    this.camera.position.copy(this.from); this.camera.position.x += Math.sin(t * 0.3) * 0.25; this.camera.position.y += Math.sin(t * 0.23) * 0.1;
    this.camera.lookAt(this.to);
    return true;
  }
}
