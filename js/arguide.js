// AR way-finding: a 3D guide that points to the next quest goal, a light beacon over the goal, and on-screen
// markers for party members (at the screen edge when they are out of view, over their heads when far away).
// Styles (Menu > Settings > Quest guide): 'arrow' (default) a floating arrow over the hero's head, 'ring' a compass
// ring around the hero's feet, 'off'. 'trail' (glowing chevrons on the ground) is kept but not offered.
import * as THREE from 'three';

const GOLD = 0xffd75e;
function arrowShape(w = 0.55, len = 1.25, head = 0.62, stem = 0.22) {
  const s = new THREE.Shape();
  s.moveTo(0, len / 2); s.lineTo(w, len / 2 - head); s.lineTo(stem, len / 2 - head); s.lineTo(stem, -len / 2);
  s.lineTo(-stem, -len / 2); s.lineTo(-stem, len / 2 - head); s.lineTo(-w, len / 2 - head); s.closePath();
  return s;
}
function chevronShape(w = 0.6, d = 0.42, t = 0.2) {
  const s = new THREE.Shape();
  s.moveTo(0, d); s.lineTo(w, 0); s.lineTo(w - t * 1.4, 0); s.lineTo(0, d - t * 1.4); s.lineTo(-w + t * 1.4, 0); s.lineTo(-w, 0); s.closePath();
  return s;
}
const addMat = (c, o = 0.9) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false });
// solid, always-on-top material: guides must read clearly over bright grass and never hide inside terrain
const topMat = (c, o = 0.95) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false, side: THREE.DoubleSide, fog: false });

export class ArGuide {
  constructor(scene, camera, opts = {}) {
    this.scene = scene; this.camera = camera; this.style = 'off'; this.chevTilt = -0.9; this.t = 0; this.hud = opts.hud || document.body;
    this.root = new THREE.Group(); this.root.renderOrder = 5; scene.add(this.root);
    // floating arrow: a thick extruded arrow with a soft glow copy behind it
    const ag = new THREE.ExtrudeGeometry(arrowShape(), { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 1 });
    ag.translate(0, 0, -0.07); ag.rotateX(-Math.PI / 2); // lying flat, pointing along -z
    this.arrow = new THREE.Group();
    const core = new THREE.Mesh(ag, topMat(GOLD, 0.97)); core.renderOrder = 7;
    const edge = new THREE.Mesh(ag, topMat(0x7a4a00, 0.85)); edge.scale.set(1.18, 0.6, 1.18); edge.position.y = -0.03; edge.renderOrder = 6;
    const glow = new THREE.Mesh(ag, addMat(0xffb43a, 0.3)); glow.scale.setScalar(1.3);
    this.arrowParts = [[core, 0.97], [edge, 0.85], [glow, 0.3]]; this.arrowA = 1;
    this.arrow.add(glow, edge, core); this.root.add(this.arrow);
    // ground trail: chevrons
    const cg = new THREE.ShapeGeometry(chevronShape(1.1, 0.85, 0.32)); cg.rotateX(-Math.PI / 2); cg.rotateY(Math.PI);
    this.chev = [];
    for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(cg, topMat(GOLD, 0.9)); m.renderOrder = 6; this.root.add(m); this.chev.push(m); }
    // compass ring
    const rg = new THREE.RingGeometry(1.7, 1.95, 64); rg.rotateX(-Math.PI / 2);
    this.ring = new THREE.Group();
    const rm = new THREE.Mesh(rg, topMat(GOLD, 0.8)); rm.renderOrder = 6; this.ring.add(rm);
    const tg = new THREE.ShapeGeometry(chevronShape(0.8, 0.8, 0.3)); tg.rotateX(-Math.PI / 2); tg.rotateY(Math.PI); tg.translate(0, 0.01, -2.15);
    const tm = new THREE.Mesh(tg, topMat(GOLD, 0.97)); tm.renderOrder = 7; this.ring.add(tm); this.root.add(this.ring);
    // beacon over the goal: a tall soft column of light with a ring on the ground
    const bg = new THREE.CylinderGeometry(0.55, 0.9, 40, 16, 1, true); bg.translate(0, 20, 0);
    const bc = document.createElement('canvas'); bc.width = 4; bc.height = 64; const x = bc.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 64);
    gr.addColorStop(0, 'rgba(255,215,94,0)'); gr.addColorStop(0.7, 'rgba(255,215,94,0.35)'); gr.addColorStop(1, 'rgba(255,240,190,0.9)'); x.fillStyle = gr; x.fillRect(0, 0, 4, 64);
    const bt = new THREE.CanvasTexture(bc);
    this.beacon = new THREE.Group();
    this.beacon.add(new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ map: bt, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })));
    const br = new THREE.RingGeometry(1.4, 1.75, 40); br.rotateX(-Math.PI / 2); this.beaconRing = new THREE.Mesh(br, addMat(GOLD, 0.7)); this.beacon.add(this.beaconRing);
    this.root.add(this.beacon);
    this.setStyle('off');
    // party markers (DOM)
    this.marks = new Map(); this.box = document.createElement('div'); this.box.id = 'arMarks'; this.hud.appendChild(this.box);
    this._v = new THREE.Vector3(); this._d = new THREE.Vector3();
  }
  setStyle(s) {
    this.style = ['arrow', 'trail', 'ring'].includes(s) ? s : 'off';
    this.arrow.visible = this.style === 'arrow'; this.ring.visible = this.style === 'ring';
    for (const c of this.chev) c.visible = this.style === 'trail';
    if (this.style === 'off') this.beacon.visible = false;
  }
  // hero: {x,y,z}; goal: {x,y,z,label} or null; ground(x,y,z) -> floor height
  update(dt, hero, goal, ground, vel) {
    this.t += dt;
    const on = this.style !== 'off' && goal;
    const dx = on ? goal.x - hero.x : 0, dz = on ? goal.z - hero.z : 0, d = Math.hypot(dx, dz) || 1, yaw = Math.atan2(dx, dz);
    const near = d < 8, show = on && !near;
    this.beacon.visible = !!on && d > 6;
    if (this.beacon.visible) {
      const gy = goal.y != null ? goal.y : ground(goal.x, hero.y + 20, goal.z);
      this.beacon.position.set(goal.x, gy + 0.05, goal.z);
      const p = 1 + Math.sin(this.t * 2.2) * 0.08; this.beaconRing.scale.set(p, 1, p);
    }
    if (this.style === 'arrow') {
      this.arrow.visible = !!show;
      if (show) { // 2.2 m ahead of the hero towards the goal, at chest height, bobbing, tilted a little up so it reads from behind
        // a small arrow just over the hero's head, tipped up toward the camera so its face (not its edge) shows.
        // While you already head the right way it fades to a faint hint; it comes back when you stop or turn away.
        const a = this.arrow; a.position.set(hero.x + dx / d * 0.5, hero.y + 2.75 + Math.sin(this.t * 3) * 0.06, hero.z + dz / d * 0.5);
        a.rotation.set(0, yaw + Math.PI, 0); a.rotateX(0.85);
        const s = 0.62 + Math.sin(this.t * 3) * 0.03; a.scale.setScalar(s);
        const sp = vel ? Math.hypot(vel.x, vel.z) : 0, onWay = sp > 1.5 && (vel.x * dx + vel.z * dz) / (sp * d) > 0.8;
        const want = onWay ? 0.25 : 0.9; this.arrowA += (want - this.arrowA) * Math.min(1, dt * (onWay ? 1.5 : 5));
        for (const [m, o] of this.arrowParts) m.material.opacity = o * this.arrowA;
      }
    } else if (this.style === 'trail') {
      this.chev.forEach((c, i) => {
        c.visible = !!show; if (!show) return;
        const f = ((this.t * 1.1 + i / this.chev.length) % 1), r = 3 + f * 8; // marching away from the hero
        const x = hero.x + dx / d * r, z = hero.z + dz / d * r;
        c.position.set(x, ground(x, hero.y + 2, z) + 0.35, z); c.rotation.set(0, yaw + Math.PI, 0); c.rotateX(this.chevTilt);
        c.material.opacity = Math.min(1, Math.sin(f * Math.PI) * 1.3);
      });
    } else if (this.style === 'ring') {
      this.ring.visible = !!on;
      if (on) { this.ring.position.set(hero.x, ground(hero.x, hero.y + 1, hero.z) + 0.06, hero.z); this.ring.rotation.set(0, yaw + Math.PI, 0); this.ring.children[1].visible = !near; this.ring.children[0].material.opacity = 0.7 + Math.sin(this.t * 2.5) * 0.15; }
    }
  }
  // party members: [{ id, name, pos:{x,y,z}, img, hp (0..1), down }]; screen markers when off screen or far away
  updateMates(list, hero, W, H) {
    const seen = new Set(), cam = this.camera, pad = 44;
    for (const o of list) {
      const id = String(o.id); seen.add(id);
      let m = this.marks.get(id);
      if (!m) {
        m = document.createElement('div'); m.className = 'armk';
        m.innerHTML = '<i class="ap"></i><span class="an"></span><b class="ad"></b><i class="aa">▲</i>';
        this.box.appendChild(m); this.marks.set(id, m);
      }
      const dist = Math.hypot(o.pos.x - hero.x, o.pos.z - hero.z);
      this._v.set(o.pos.x, o.pos.y + 2.4, o.pos.z).project(cam);
      const behind = this._v.z > 1, inView = !behind && Math.abs(this._v.x) < 0.92 && Math.abs(this._v.y) < 0.88;
      if (inView && dist < 26) { m.style.display = 'none'; continue; } // close and visible: the name tag is enough
      m.style.display = '';
      let sx = (this._v.x + 1) / 2 * W, sy = (1 - this._v.y) / 2 * H;
      const edge = !inView;
      if (edge) { // clamp to the screen border along the direction to the friend
        let vx = this._v.x, vy = this._v.y; if (behind) { vx = -vx; vy = -vy; }
        const k = Math.max(Math.abs(vx) / 0.92, Math.abs(vy) / 0.88, 1e-3);
        vx /= k; vy /= k; sx = (vx + 1) / 2 * W; sy = (1 - vy) / 2 * H;
        sx = Math.min(W - pad, Math.max(pad, sx)); sy = Math.min(H - pad, Math.max(pad, sy));
        if (document.body.classList.contains('touch')) { // keep clear of the touch buttons and the quest box
          sy = Math.min(sy, H * (sx > W - 130 ? 0.45 : 0.6));
          if (sx < 230 && sy < H * 0.62) sx = 230;
        }
        const ang = Math.atan2(sx - W / 2, -(sy - H / 2)); m.querySelector('.aa').style.transform = `rotate(${ang}rad)`;
      }
      m.classList.toggle('edge', edge); m.classList.toggle('down', !!o.down);
      m.style.transform = `translate(${sx | 0}px, ${sy | 0}px)`;
      const ap = m.querySelector('.ap'); if (ap.dataset.img !== o.img) { ap.dataset.img = o.img; ap.style.backgroundImage = o.img ? `url(${o.img})` : ''; }
      m.querySelector('.an').textContent = o.name || 'Friend';
      m.querySelector('.ad').textContent = dist > 999 ? (dist / 1000).toFixed(1) + ' km' : Math.round(dist) + ' m';
    }
    for (const [id, m] of this.marks) if (!seen.has(id)) { m.remove(); this.marks.delete(id); }
  }
}
