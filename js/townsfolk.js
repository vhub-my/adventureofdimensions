// Townsfolk of Valley City (docs/WORLD_V6.md 6.4, WP-D3): people walking the streets of the four-times-larger city.
// Cheap by design:
//   - every walker follows a looping walk baked by the city builder (world.city.walks: closed loops of [x, z, pause]),
//     and its place is a pure function of the clock and its seed, so every player sees the same townsfolk with no
//     network traffic and no path finding;
//   - all walkers are boxes of ONE InstancedMesh (one draw call), only the nearest ones are drawn (24 on a computer,
//     12 on a phone, within 60 blocks), and only those within 30 blocks swing their arms and legs;
//   - they never collide, never block a door or an NPC, and are not monsters (not targeted, no ray casts).
// Tap TALK next to one for a one-line greeting: they stop for 3 s and face you.
import * as THREE from 'three';

const NAMES = ['Marlo', 'Tess', 'Old Bram', 'Juniper', 'Odo', 'Fenna', 'Hattie', 'Cobb', 'Wren', 'Linus', 'Posy', 'Gus', 'Ivy', 'Barnaby', 'Nell', 'Tamsin',
  'Otto', 'Della', 'Pim', 'Rosalind', 'Hugo', 'Maple', 'Abel', 'Clover', 'Edda', 'Fitz', 'Greta', 'Ned', 'Olwen', 'Percy', 'Quinn', 'Rhoda', 'Sol', 'Tilde',
  'Ulric', 'Vera', 'Walt', 'Yara', 'Zed', 'Bess'];
const ROLES = ['the baker\'s helper', 'a lamplighter', 'a city guard', 'a farmer', 'a weaver', 'a carpenter', 'a fisher', 'a traveller', 'a market trader', 'a student'];
const LINES = [
  'Lovely day for a walk!', 'Have you seen the fountain? Three tiers of water now!', 'The city carriage is free. Hop on at any stop!',
  'Mind the chickens in the Grove. They run if you rush at them!', 'Every hero has a bed in the Heroes\' Hall, next to the Fountain Plaza.',
  'I heard a fair is coming to the big plaza in the north!', 'My dog loves a good pat on the head.', 'Market Row has the best stalls in the whole city.',
  'Slimes outside the gates! Be careful out there.', 'The Silver Pond in Riverside is lovely for fishing.', 'The city is so big now, I still get lost sometimes!',
  'Good luck on your quest, hero!', 'The library in Old Town has more books than I could ever read.', 'Smell that? Fresh bread from the market!',
];
const SKIN = [0xf2d0b0, 0xe0b090, 0xc68c62, 0x9a6a44, 0x704a30];
const SHIRT = [0xc84a3c, 0x3c6ac8, 0x4a9a4a, 0xd8b040, 0x8a5ab0, 0xe07a3a, 0x3aa0a0, 0xdedede, 0x704830, 0xb04878];
const PANTS = [0x3a3a4a, 0x5a4030, 0x2a4a6a, 0x6a6a5a, 0x4a3a5a];
const HAIR = [0x2a1a10, 0x6a4020, 0xd0a040, 0x9a3a1a, 0xc8c8c8, 0x1a1a1a];
const HATS = [0, 1, 2, 3, 0];
const PARTS = 10; // instances per walker at most

// one walk: a closed loop of points; t = time in seconds at walking speed v
class Walk {
  constructor(pts) {
    this.p = pts; this.seg = []; let T = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]);
      this.seg.push({ a, b, L, pause: a[2] || 0, yaw: Math.atan2(b[0] - a[0], b[1] - a[1]) }); T += L;
    }
    this.len = T; this.pauses = this.seg.reduce((a, s) => a + s.pause, 0);
  }
  // where a walker of speed v is after t seconds: writes out = { x, z, yaw, moving }
  at(t, v, out) {
    const period = this.len / v + this.pauses; let u = ((t % period) + period) % period;
    for (const s of this.seg) {
      if (u < s.pause) { out.x = s.a[0]; out.z = s.a[1]; out.yaw = s.yaw; out.moving = false; return out; }
      u -= s.pause;
      const d = s.L / v;
      if (u < d) { const f = u / d; out.x = s.a[0] + (s.b[0] - s.a[0]) * f; out.z = s.a[1] + (s.b[1] - s.a[1]) * f; out.yaw = s.yaw; out.moving = true; return out; }
      u -= d;
    }
    const s = this.seg[0]; out.x = s.a[0]; out.z = s.a[1]; out.yaw = s.yaw; out.moving = false; return out;
  }
}
const rnd = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };

export class Townsfolk {
  constructor({ scene, world, phone = false, count = 40 }) {
    this.world = world; this.scene = scene; this.cap = phone ? 12 : 24; this.walkers = []; this.mesh = null;
    const c = world.city; if (!c || !c.walks || !c.walks.length) return;
    this.y = c.gates[0].y; this.cx = c.cx; this.cz = c.cz;
    const walks = c.walks.map((p) => new Walk(p));
    // how many walk each loop (rings and the market are busy)
    const share = [6, 6, 4, 4, 3, 3, 10, 4];
    let n = 0;
    for (let w = 0; w < walks.length && n < count; w++) for (let k = 0; k < (share[w] || 2) && n < count; k++, n++) {
      const r = rnd(n * 7919 + 17), kid = r() < 0.18;
      this.walkers.push({
        id: n, walk: walks[w], v: (kid ? 1.5 : 1.0) + r() * 0.45, phase: r() * 10000, off: 0, hold: 0, hx: 0, hz: 0,
        name: NAMES[n % NAMES.length], role: ROLES[Math.floor(r() * ROLES.length)], line: Math.floor(r() * LINES.length),
        scale: kid ? 0.68 : 0.92 + r() * 0.14, night: n % 5 === 0, // the night shift: guards, the lamplighter, a baker...
        skin: SKIN[Math.floor(r() * SKIN.length)], shirt: SHIRT[Math.floor(r() * SHIRT.length)], pants: PANTS[Math.floor(r() * PANTS.length)],
        hair: HAIR[Math.floor(r() * HAIR.length)], hat: HATS[Math.floor(r() * HATS.length)], hatC: SHIRT[Math.floor(r() * SHIRT.length)],
        x: 0, z: 0, yaw: 0, moving: false, d: 1e9, show: false,
      });
    }
    const geo = new THREE.BoxGeometry(1, 1, 1), mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.cap * PARTS);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false; this.mesh.count = 0; this.mesh.name = 'townsfolk';
    this.mesh.raycast = () => {}; // never picked by taps or ray casts
    this.mesh.setColorAt(0, new THREE.Color(1, 1, 1));
    scene.add(this.mesh);
    this._E = new THREE.Matrix4(); this._M = new THREE.Matrix4(); this._T = new THREE.Matrix4(); this._R = new THREE.Matrix4(); this._S = new THREE.Matrix4(); this._c = new THREE.Color(); this._o = {}; this._v = new THREE.Vector3();
    this.t = 0;
  }
  // nearest drawn walker within r of (x, z), or null
  nearest(x, z, r) {
    let best = null, bd = r;
    for (const w of this.walkers) if (w.show) { const d = Math.hypot(w.x - x, w.z - z); if (d < bd) { bd = d; best = w; } }
    return best;
  }
  // a hero says hello: the walker stops for 3 s, faces them and answers one line
  greet(w, hx, hz) {
    w.hold = 3; w.hx = hx; w.hz = hz;
    const line = LINES[w.line % LINES.length]; w.line++;
    return { name: w.name, role: w.role, line };
  }
  // dt: seconds; pos: the hero; night: 0..1
  update(dt, pos, night = 0) {
    if (!this.mesh) return;
    const near = Math.hypot(pos.x - this.cx, pos.z - this.cz) < 230;
    this.mesh.visible = near; if (!near) { for (const w of this.walkers) w.show = false; return; }
    this.t += dt;
    const now = Date.now() / 1000, o = this._o, list = [];
    for (const w of this.walkers) {
      w.show = false;
      if (night > 0.6 && !w.night) continue;
      if (night > 0.3 && night <= 0.6 && !w.night && (w.id & 1)) continue; // evening: about half are home
      if (w.hold > 0) { // stopped to talk: the clock of this walker pauses (it walks on from the same spot)
        w.hold -= dt; w.off += dt; w.moving = false; w.yaw = Math.atan2(w.hx - w.x, w.hz - w.z);
      } else {
        w.walk.at(now - w.off + w.phase, w.v, o); w.x = o.x; w.z = o.z; w.yaw = o.yaw; w.moving = o.moving;
      }
      w.d = Math.hypot(w.x - pos.x, w.z - pos.z);
      if (w.d < 60) list.push(w);
    }
    list.sort((a, b) => a.d - b.d);
    let n = 0;
    for (let i = 0; i < list.length && i < this.cap; i++) { list[i].show = true; n = this.draw(list[i], n); }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
  draw(w, n) {
    const E = this._E, M = this._M, T = this._T, R = this._R, S = this._S, y = this.y, sc = w.scale;
    E.makeRotationY(w.yaw); E.scale(this._v.set(sc, sc, sc)); E.setPosition(w.x, y, w.z);
    const sw = w.moving && w.d < 30 ? Math.sin((this.t + w.phase) * 7 * w.v) * 0.55 : 0;
    const bob = w.moving && w.d < 30 ? Math.abs(Math.sin((this.t + w.phase) * 7 * w.v)) * 0.04 : 0;
    const part = (px, py, pz, ang, oy, sx, sy, sz, col) => {
      T.makeTranslation(px, py + bob, pz); R.makeRotationX(ang); M.copy(E).multiply(T).multiply(R);
      T.makeTranslation(0, oy, 0); M.multiply(T); S.makeScale(sx, sy, sz); M.multiply(S);
      this.mesh.setMatrixAt(n, M); this.mesh.setColorAt(n, this._c.setHex(col)); n++;
    };
    part(-0.11, 0.72, 0, sw, -0.36, 0.19, 0.72, 0.2, w.pants); // legs swing at the hip
    part(0.11, 0.72, 0, -sw, -0.36, 0.19, 0.72, 0.2, w.pants);
    part(0, 1.02, 0, 0, 0, 0.5, 0.64, 0.3, w.shirt);
    part(-0.32, 1.3, 0, -sw * 0.8, -0.28, 0.14, 0.58, 0.15, w.shirt); // arms swing at the shoulder
    part(0.32, 1.3, 0, sw * 0.8, -0.28, 0.14, 0.58, 0.15, w.shirt);
    part(0, 1.56, 0, 0, 0, 0.4, 0.4, 0.4, w.skin);
    if (w.hat === 0) part(0, 1.78, -0.03, 0, 0, 0.42, 0.1, 0.44, w.hair); // hair
    else if (w.hat === 1) { part(0, 1.8, 0, 0, 0, 0.44, 0.12, 0.44, w.hatC); part(0, 1.76, 0.24, 0, 0, 0.36, 0.05, 0.16, w.hatC); } // cap with a peak
    else if (w.hat === 2) { part(0, 1.77, 0, 0, 0, 0.66, 0.05, 0.66, 0xc8a060); part(0, 1.86, 0, 0, 0, 0.36, 0.16, 0.36, 0xc8a060); } // straw hat
    else part(0, 1.72, -0.06, 0, 0, 0.46, 0.38, 0.4, w.hatC); // a hood
    return n;
  }
  dispose() { if (this.mesh) { this.scene.remove(this.mesh); this.mesh.geometry.dispose(); this.mesh.material.dispose(); this.mesh = null; } }
}
