// Animals of Valley City (docs/WORLD_V6.md 6.5, WP-D4): dogs, cats and chickens.
//   - chickens peck around their yards and flap away if a hero runs at them;
//   - cats sit on the fountain rim, benches and sunny steps, stroll a little, and sometimes follow you for a few seconds;
//   - dogs trot around their street corner; after a pat they follow the hero for 20 s inside the city, then go home.
// Cheap: one InstancedMesh of boxes for all of them (one draw call), only the nearest 12 (10 on a phone) within 45
// blocks are drawn and moved, the rest wait where they are. Behaviour is local to each player (the starting places
// come from the city builder, world.city.pets, so everyone sees them in the same places). Animals never block the
// hero or an NPC, are not monsters (never targeted, no ray casts), and petting works only out of combat.
import * as THREE from 'three';

const DOG_NAMES = ['Biscuit', 'Pepper', 'Rufus', 'Daisy', 'Scout', 'Mochi', 'Bear', 'Ziggy'];
const CAT_NAMES = ['Pumpkin', 'Smudge', 'Socks', 'Tibbles', 'Marmalade', 'Pebble', 'Shadow', 'Clover', 'Noodle', 'Button'];
const HEN_NAMES = ['Henrietta', 'Clucky', 'Nugget', 'Peep', 'Dot', 'Feathers', 'Goldie', 'Hazel', 'Ruby', 'Olive', 'Penny', 'Maple', 'Fern', 'Bea'];
const DOG_COATS = [[0x8a5a30, 0x5a3a20], [0xd8a850, 0xb07a30], [0x2a2a2a, 0xf0f0f0], [0x9a9aa0, 0x5a5a60]];
const CAT_COATS = [[0xe08a30, 0xf0c080], [0x8a8a90, 0x5a5a60], [0x2a2a2e, 0x2a2a2e], [0xf2f2ee, 0xe0a0a0]];
const HEN_COATS = [0xf4f2ea, 0xb86a30, 0xe8d8b0];
const REACT = { dog: ['wags happily!', 'gives you a big lick!', 'rolls over for a belly rub!'], cat: ['purrs softly.', 'rubs against your leg.', 'blinks slowly at you. That means "I like you"!'], chicken: ['clucks happily!', 'fluffs up its feathers.', 'goes "bawk!" and pecks at your boot.'] };
const MAX_PARTS = 13;

const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

export class Animals {
  constructor({ scene, world, phone = false, sfx = null }) {
    this.world = world; this.scene = scene; this.cap = phone ? 10 : 12; this.list = []; this.mesh = null; this.sfx = sfx; this.hearts = [];
    const c = world.city, P = c && c.pets; if (!P) return;
    this.y = c.gates[0].y; this.cx = c.cx; this.cz = c.cz;
    let n = 0;
    const add = (kind, name, x, y, z, o) => { const r = rnd(++n * 104729); this.list.push({ id: kind + (this.list.filter((a) => a.kind === kind).length), kind, name, x, y, z, hx: x, hy: y, hz: z, tx: x, tz: z, yaw: r() * 6.28, t: r() * 10, wait: r() * 4, state: 'idle', speed: 0, follow: 0, flap: 0, r, coat: 0, d: 1e9, show: false, ...o }); };
    (P.yards || []).forEach((Y, yi) => { for (let k = 0; k < Y.n; k++) { const f = (k + 0.5) / Y.n; add('chicken', HEN_NAMES[this.list.filter((a) => a.kind === 'chicken').length % HEN_NAMES.length], Y.x0 + (Y.x1 - Y.x0) * ((k * 0.618) % 1), this.y, Y.z0 + (Y.z1 - Y.z0) * f, { yard: Y, coat: (k + yi) % HEN_COATS.length }); } });
    (P.cats || []).forEach((p, i) => add('cat', CAT_NAMES[i % CAT_NAMES.length], p[0], p[1], p[2], { coat: i % CAT_COATS.length, perch: p[1] > this.y + 0.5 }));
    (P.dogs || []).forEach((p, i) => add('dog', DOG_NAMES[i % DOG_NAMES.length], p[0], p[1], p[2], { coat: i % DOG_COATS.length }));
    const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.cap * MAX_PARTS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.name = 'animals'; this.mesh.raycast = () => {};
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.mesh);
    this._E = new THREE.Matrix4(); this._M = new THREE.Matrix4(); this._T = new THREE.Matrix4(); this._R = new THREE.Matrix4(); this._S = new THREE.Matrix4(); this._c = new THREE.Color();
    this.heartTex = null;
  }
  // a cell the animal may stand in: loaded, solid floor, two free cells (feet at y)
  free(x, y, z) {
    const w = this.world, X = Math.floor(x), Z = Math.floor(z), Y = Math.floor(y + 0.01);
    if (!w.chunks.get((X >> 4) * 4096 + (Z >> 4))) return false;
    return w.solid(X, Y - 1, Z) && !w.solid(X, Y, Z) && !w.solid(X, Y + 1, Z);
  }
  nearest(x, z, r) {
    let best = null, bd = r;
    for (const a of this.list) if (a.show) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  // a pat: hearts, a happy sound, the animal's reaction; dogs then follow for 20 s. Returns the words to show.
  pet(a, hero) {
    a.yaw = Math.atan2(hero.x - a.x, hero.z - a.z); a.state = 'idle'; a.wait = 2; a.happy = 1.2;
    if (a.kind === 'dog') a.follow = 20; else if (a.kind === 'cat' && !a.perch) a.follow = 5; else if (a.kind === 'chicken') a.flap = 0.8;
    this.heart(a.x, a.y + (a.kind === 'chicken' ? 0.9 : 1.1), a.z);
    if (this.sfx) this.sfx(a.kind === 'chicken' ? 'pickup' : 'use_treat');
    const L = REACT[a.kind]; return `${a.name} the ${a.kind} ${L[Math.floor(Math.random() * L.length)]}`;
  }
  heart(x, y, z) {
    if (!this.heartTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
      g.fillStyle = '#ff4f8a'; g.strokeStyle = '#ffffff'; g.lineWidth = 4;
      g.beginPath(); g.moveTo(32, 54); g.bezierCurveTo(4, 34, 8, 8, 32, 20); g.bezierCurveTo(56, 8, 60, 34, 32, 54); g.closePath(); g.fill(); g.stroke();
      this.heartTex = new THREE.CanvasTexture(cv);
    }
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.heartTex, transparent: true, depthWrite: false }));
    s.position.set(x, y, z); s.scale.setScalar(0.55); this.scene.add(s); this.hearts.push({ s, t: 0 });
  }
  // dt seconds; hero = { x, y, z, speed, inCity }
  update(dt, hero) {
    for (let i = this.hearts.length - 1; i >= 0; i--) { const h = this.hearts[i]; h.t += dt; h.s.position.y += dt * 0.8; h.s.material.opacity = Math.max(0, 1 - h.t / 1.3); if (h.t > 1.3) { this.scene.remove(h.s); h.s.material.dispose(); this.hearts.splice(i, 1); } }
    if (!this.mesh) return;
    const near = Math.hypot(hero.x - this.cx, hero.z - this.cz) < 230;
    this.mesh.visible = near; if (!near) { for (const a of this.list) a.show = false; return; }
    const act = [];
    for (const a of this.list) { a.show = false; a.d = Math.hypot(a.x - hero.x, a.z - hero.z); if (a.d < 45 || a.follow > 0) act.push(a); }
    act.sort((p, q) => p.d - q.d);
    let n = 0;
    for (let i = 0; i < act.length && i < this.cap; i++) { const a = act[i]; this.think(a, dt, hero); a.show = true; n = this.draw(a, n); }
    this.mesh.count = n; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  think(a, dt, hero) {
    a.t += dt; a.happy = Math.max(0, (a.happy || 0) - dt); a.flap = Math.max(0, a.flap - dt);
    const r = a.r;
    if (a.follow > 0) {
      a.follow -= dt;
      if (!hero.inCity) a.follow = 0;
      else { const dx = hero.x - a.x, dz = hero.z - a.z, d = Math.hypot(dx, dz); if (d > 2.2) { a.tx = hero.x - dx / d * 1.6; a.tz = hero.z - dz / d * 1.6; a.state = 'walk'; a.speed = Math.min(6.5, 1.5 + d * 0.9); } else { a.state = 'idle'; a.speed = 0; a.yaw = Math.atan2(dx, dz); } }
      if (a.follow <= 0) { a.tx = a.hx; a.tz = a.hz; a.state = 'walk'; a.speed = a.kind === 'dog' ? 3 : 1.2; a.going = 1; }
    } else if (a.kind === 'chicken') {
      const Y = a.yard, hd = Math.hypot(hero.x - a.x, hero.z - a.z);
      if (hd < 3 && hero.speed > 3.2 && a.state !== 'flee') { // a hero runs at it: flap away 4 blocks
        const ux = (a.x - hero.x) / (hd || 1), uz = (a.z - hero.z) / (hd || 1);
        a.tx = Math.min(Y.x1, Math.max(Y.x0, a.x + ux * 4)); a.tz = Math.min(Y.z1, Math.max(Y.z0, a.z + uz * 4)); a.state = 'flee'; a.speed = 4.2; a.flap = 1;
      } else if (a.state === 'idle' && (a.wait -= dt) <= 0) { a.tx = Y.x0 + (Y.x1 - Y.x0) * r(); a.tz = Y.z0 + (Y.z1 - Y.z0) * r(); a.state = 'walk'; a.speed = 1.1; }
    } else if (a.state === 'idle' && (a.wait -= dt) <= 0) {
      if (a.kind === 'cat' && a.perch) { a.wait = 4 + r() * 8; a.yaw += (r() - 0.5) * 1.5; } // perched cats only look around
      else if (a.kind === 'cat' && r() < 0.15 && Math.hypot(hero.x - a.x, hero.z - a.z) < 6) { a.follow = 5; }
      else { const R = a.kind === 'dog' ? 9 : 4, an = r() * 6.28, dd = R * (0.3 + 0.7 * r()); a.tx = a.hx + Math.sin(an) * dd; a.tz = a.hz + Math.cos(an) * dd; a.state = 'walk'; a.speed = a.kind === 'dog' ? 2.2 : 0.9; }
    }
    if (a.state === 'walk' || a.state === 'flee') {
      const dx = a.tx - a.x, dz = a.tz - a.z, d = Math.hypot(dx, dz);
      if (d < 0.25) { a.state = 'idle'; a.wait = a.kind === 'cat' ? 6 + r() * 20 : a.kind === 'dog' ? 2 + r() * 5 : 1 + r() * 3; a.going = 0; return; }
      const st = Math.min(d, a.speed * dt), nx = a.x + dx / d * st, nz = a.z + dz / d * st;
      a.yaw = Math.atan2(dx, dz);
      if (this.free(nx, a.y, nz)) { a.x = nx; a.z = nz; }
      else if (a.going && a.d > 30) { a.x = a.hx; a.z = a.hz; a.state = 'idle'; a.going = 0; } // far from the hero and stuck: home again
      else { a.state = 'idle'; a.wait = 0.5 + r(); }
    }
  }
  draw(a, n) {
    const E = this._E, M = this._M, T = this._T, R = this._R, S = this._S, moving = a.state !== 'idle';
    E.makeRotationY(a.yaw); E.setPosition(a.x, a.y, a.z);
    const w = moving ? Math.sin(a.t * (a.kind === 'chicken' ? 16 : 11) * Math.max(0.6, a.speed / 2)) * 0.6 : 0;
    const part = (px, py, pz, ang, oy, sx, sy, sz, col, oz = 0) => {
      T.makeTranslation(px, py, pz); R.makeRotationX(ang); M.copy(E).multiply(T).multiply(R);
      T.makeTranslation(0, oy, oz); M.multiply(T); S.makeScale(sx, sy, sz); M.multiply(S);
      this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n, this._c.setHex(col)); n++;
    };
    const hop = a.happy > 0 ? Math.abs(Math.sin(a.happy * 9)) * 0.12 : 0;
    if (a.kind === 'dog') {
      const [c1, c2] = DOG_COATS[a.coat], wag = Math.sin(a.t * (a.happy > 0 || a.follow > 0 ? 22 : 6)) * 0.6;
      for (const [x, z, s] of [[-0.12, 0.24, 1], [0.12, 0.24, -1], [-0.12, -0.24, -1], [0.12, -0.24, 1]]) part(x, 0.34 + hop, z, w * s, -0.17, 0.1, 0.34, 0.1, c2);
      part(0, 0.47 + hop, 0, 0, 0, 0.34, 0.28, 0.66, c1);
      part(0, 0.7 + hop, 0.4, 0, 0, 0.3, 0.28, 0.28, c1);
      part(0, 0.63 + hop, 0.59, 0, 0, 0.16, 0.13, 0.14, c2);
      part(0, 0.66 + hop, 0.67, 0, 0, 0.06, 0.06, 0.03, 0x1a1a1a); // nose
      part(-0.12, 0.88 + hop, 0.37, 0.3, 0, 0.08, 0.14, 0.06, c2); part(0.12, 0.88 + hop, 0.37, 0.3, 0, 0.08, 0.14, 0.06, c2);
      T.makeTranslation(0, 0.56 + hop, -0.32); R.makeRotationY(wag); M.copy(E).multiply(T).multiply(R); R.makeRotationX(-0.7); M.multiply(R); T.makeTranslation(0, 0, -0.14); M.multiply(T); S.makeScale(0.07, 0.07, 0.3); M.multiply(S);
      this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n, this._c.setHex(c1)); n++;
    } else if (a.kind === 'cat') {
      const [c1, c2] = CAT_COATS[a.coat], sit = !moving, tail = Math.sin(a.t * 2.2) * 0.35;
      if (sit) { part(0, 0.22, -0.06, -0.5, 0, 0.24, 0.3, 0.36, c1); part(-0.07, 0.08, 0.14, 0, 0, 0.07, 0.16, 0.07, c2); part(0.07, 0.08, 0.14, 0, 0, 0.07, 0.16, 0.07, c2); }
      else {
        for (const [x, z, s] of [[-0.08, 0.16, 1], [0.08, 0.16, -1], [-0.08, -0.16, -1], [0.08, -0.16, 1]]) part(x, 0.21, z, w * s, -0.1, 0.07, 0.21, 0.07, c2);
        part(0, 0.3, 0, 0, 0, 0.22, 0.2, 0.48, c1);
      }
      const hy = sit ? 0.5 : 0.44, hz = sit ? 0.08 : 0.3;
      part(0, hy + hop, hz, 0, 0, 0.24, 0.22, 0.22, c1);
      part(-0.08, hy + 0.15 + hop, hz, 0, 0, 0.07, 0.09, 0.05, c1); part(0.08, hy + 0.15 + hop, hz, 0, 0, 0.07, 0.09, 0.05, c1);
      part(0, hy + hop, hz + 0.12, 0, 0, 0.12, 0.05, 0.02, 0x6ad04a); // eyes
      T.makeTranslation(0, sit ? 0.1 : 0.34, sit ? -0.22 : -0.24); R.makeRotationY(tail); M.copy(E).multiply(T).multiply(R); R.makeRotationX(sit ? -1.35 : -0.9); M.multiply(R); T.makeTranslation(0, 0, -0.18); M.multiply(T); S.makeScale(0.06, 0.06, 0.38); M.multiply(S);
      this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n, this._c.setHex(c2)); n++;
    } else {
      const c1 = HEN_COATS[a.coat], peck = !moving ? Math.max(0, Math.sin(a.t * 3)) * 0.5 : 0, fl = a.flap > 0 ? Math.sin(a.t * 40) * 0.8 : 0, lift = a.flap > 0 ? 0.15 : 0;
      part(-0.06, 0.16 + lift, 0, w, -0.08, 0.04, 0.16, 0.04, 0xe8b030); part(0.06, 0.16 + lift, 0, -w, -0.08, 0.04, 0.16, 0.04, 0xe8b030);
      part(0, 0.3 + lift + hop, 0, 0, 0, 0.26, 0.24, 0.32, c1);
      part(0, 0.42 + lift, -0.17, -0.5, 0, 0.14, 0.16, 0.06, c1); // tail
      T.makeTranslation(-0.14, 0.38 + lift, 0); R.makeRotationZ(fl); M.copy(E).multiply(T).multiply(R); T.makeTranslation(0, -0.06, 0); M.multiply(T); S.makeScale(0.05, 0.16, 0.24); M.multiply(S); this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n, this._c.setHex(c1)); n++;
      T.makeTranslation(0.14, 0.38 + lift, 0); R.makeRotationZ(-fl); M.copy(E).multiply(T).multiply(R); T.makeTranslation(0, -0.06, 0); M.multiply(T); S.makeScale(0.05, 0.16, 0.24); M.multiply(S); this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n, this._c.setHex(c1)); n++;
      part(0, 0.42 + lift, 0.12, peck, 0.08, 0.15, 0.18, 0.15, c1); // head (pecks)
      part(0, 0.42 + lift, 0.12, peck, 0.1, 0.06, 0.05, 0.1, 0xf0a020, 0.11); // beak
      part(0, 0.42 + lift, 0.12, peck, 0.2, 0.04, 0.07, 0.1, 0xd83030); // comb
    }
    return n;
  }
  dispose() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } for (const h of this.hearts) this.scene.remove(h.s); this.hearts = []; }
}
