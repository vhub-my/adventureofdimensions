// Adventure of Dimensions — eruption debris in the Lava dimension (docs/WORLD_V6.md 4.2 and 20).
// Mount Cinder throws glowing rocks onto the lava field. Where one will land, a red ring fills on the ground for 2.5 s
// while a shadow grows and a whistle rises; then the rock lands: 8% of max HP and a 2 s burn inside the ring (radius
// 2.5), a knock-back, and a cooling magma mark for 6 s. Every 180 s the volcano rumbles and a 20 s surge follows.
//
// Nothing is sent over the network: the schedule is the wall clock and a hash, so every client sees the same rocks.
//   tick = floor(Date.now() / 4000); the zone is cut into 24 x 24 cells; a cell gets a rock in a tick when
//   hash2(cell x, cell z, tick) < 0.06 (0.18 during a surge). The spot and a start offset (0..1.2 s) come from the same
//   hash. Rules that keep it fair (the same on every client, plan() below): no rock outside the Lava dimension's
//   surface, none inside a town + 12 blocks or on any site, waystone or the Magma Heart door (safe list), and never two
//   rocks within 4 blocks of each other in one tick. Each client also skips rocks near a downed hero, starts none
//   during a boss fight or a guardian ritual nearby, shows only half of them during a hero's first 2 minutes in the
//   dimension, and only hurts its own hero, and only when the ring was on screen for at least 1.5 s.
// The ring, fill, shadow, rocks and marks are five pooled instanced meshes (five draw calls at most, none when idle).
// tools/eruptcheck.mjs replays an hour of ticks against plan() and checks the rules and the rate.
import * as THREE from 'three';
import { calcColumn, hash2, SITES, ZONES, LANDMARKS } from '../world.js';

export const ERUPT = {
  CELL: 24, TICK: 4000, WARN: 2500, SPREAD: 1200, P: 0.06, P_SURGE: 0.18, R: 2.5, DMG: 0.08, BURN: 2, KNOCK: 6, MARK: 6000,
  NEAR: 40, SPACING: 4, CYCLE: 180, RUMBLE: 155, SURGE: 160, GRACE: 120, SEEN: 1500, FALL: 900,
};
// safe radius around each kind of site of the Lava dimension (added to the site's own radius); towns get 12 more
const PAD = { camp: 12, post: 6, altar: 6, lair: 4, rift: 4, vault: 4, shrine: 2, node: 3 };

// the volcano that throws the rocks (they fly in from its side)
const CINDER = (() => { const l = LANDMARKS.find((q) => q.zone === 7); return l ? [l.x, l.z] : [0, 0]; })();

// ---------------------------------------------------------------- the schedule (pure, shared by every client and the tools)
// safe circles [x, z, r]: every site of the Lava dimension (towns + 12), plus what the world adds (waystones, the
// Magma Heart door, arenas and dens as built). Built once.
export function safeZones(world) {
  const out = [];
  for (const s of SITES) if (s.zone === 7 && PAD[s.kind] !== undefined) out.push([s.x, s.z, s.r + PAD[s.kind]]);
  if (world) {
    for (const w of world.waystones || []) if (zoneOf(w.x, w.z) === 7) out.push([w.x, w.z, 6]);
    const t = world.towns && world.towns[7]; if (t) out.push([t.x, t.z, t.r + 12]);
    const a = world.arenas && world.arenas[7]; if (a) out.push([a.x, a.z, (a.r || 16) + 6]);
    for (const l of (world.lairs && world.lairs[7]) || []) out.push([l.x, l.z, 12]);
    const mg = world.special && world.special.magma; if (mg && mg.entrance) out.push([mg.entrance[0], mg.entrance[2], 7]);
    for (const g of world.geysers || []) out.push([g.x + 0.5, g.z + 0.5, 3]);
  }
  return out;
}
const _o = {};
function zoneOf(x, z) { calcColumn(Math.floor(x), Math.floor(z), _o); return _o.zone; }
// the surge clock: rumble 5 s before a 20 s surge, once every 180 s (seconds since the epoch, so all clients agree)
export function surgeAt(ms) {
  const ph = (ms / 1000) % ERUPT.CYCLE;
  return { rumble: ph >= ERUPT.RUMBLE && ph < ERUPT.SURGE, surge: ph >= ERUPT.SURGE, phase: ph, left: ERUPT.CYCLE - ph };
}
// the raw rock of one cell in one tick, before any rule (or null)
export function rawStrike(i, j, k) {
  const surge = surgeAt(k * ERUPT.TICK).surge, roll = hash2(i, j, k), p = surge ? ERUPT.P_SURGE : ERUPT.P;
  if (roll >= p) return null;
  const C = ERUPT.CELL, x = i * C + 3 + hash2(j + 911, i, k) * (C - 6), z = j * C + 3 + hash2(i + 377, j, k) * (C - 6);
  const t0 = k * ERUPT.TICK + Math.floor(hash2(i, k, j + 53) * ERUPT.SPREAD);
  return { i, j, k, x, z, t0, t1: t0 + ERUPT.WARN, roll, p, surge };
}
// the rocks of tick k in the cells [i0..i1] x [j0..j1] after the shared rules (zone, safe list, spacing)
export function plan(k, i0, j0, i1, j1, safe) {
  const out = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const s = rawStrike(i, j, k); if (!s) continue;
    // spacing: a rock of an earlier neighbour cell (row by row) closer than 4 blocks wins (raw rocks, so this does not
    // depend on which cells a client looks at)
    let close = false;
    for (let b = -1; b <= 0 && !close; b++) for (let a = -1; a <= 1; a++) {
      if (b === 0 && a >= 0) break;
      const q = rawStrike(i + a, j + b, k); if (q && Math.hypot(q.x - s.x, q.z - s.z) < ERUPT.SPACING) { close = true; break; }
    }
    if (close) continue;
    calcColumn(Math.floor(s.x), Math.floor(s.z), _o);
    if (_o.zone !== 7 || _o.flat || (_o.lvl > 0 && _o.fluid === 0) || _o.cf) continue; // the Lava surface only (not the sea, a site, the caves)
    let ok = true;
    for (const c of safe) { const dx = s.x - c[0], dz = s.z - c[1], r = c[2] + ERUPT.R; if (dx * dx + dz * dz < r * r) { ok = false; break; } }
    if (!ok) continue;
    s.h = _o.lvl > 0 ? _o.lvl : _o.h; // top of the lava or of the ground (the client measures the real blocks)
    out.push(s);
  }
  return out;
}

// ---------------------------------------------------------------- the client: effects, sound and the hit on my hero
const MAXN = 24;
export class Eruptions {
  // ctx: { scene, world, fx, P, B, sfx(name, o), hurt(d) (environment damage, armour does not help), heat() (Ember
  // Ward / Magmaward), active() (the hero is on the Lava surface and playing), calm() (no boss fight or ritual near),
  // downed() ([[x, z], ...] downed heroes), toast(msg, col), shake(v), tip(key), float(pos, text, col), now() }
  constructor(ctx) {
    this.ctx = ctx; this.safe = null; this.live = new Map(); this.marks = []; this.done = new Set();
    this.surge = false; this.rumbleT = -1; this.tint = 0; this.wasOn = false; this.stats = { shown: 0, landed: 0, hits: 0, skipped: 0 };
    const flat = (g) => { g.rotateX(-Math.PI / 2); return g; };
    const mat = (o) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, ...o });
    const inst = (geo, m, order) => {
      const im = new THREE.InstancedMesh(geo, m, MAXN); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      im.count = 0; im.visible = false; im.frustumCulled = false; im.renderOrder = order; ctx.scene.add(im); return im;
    };
    // the ring: a red band between a dark outer edge and a yellow inner edge, so it reads on bright lava and dark rock
    // alike (one geometry with vertex colours: still one draw call)
    const bands = [[0.99, 1.13, 0x1a0602], [0.86, 0.99, 0xff2a1a], [0.78, 0.86, 0xffe14a]].map(([a, b, col]) => {
      const g = flat(new THREE.RingGeometry(a, b, 40)).toNonIndexed(), c = new THREE.Color(col), n = g.attributes.position.count, arr = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.toArray(arr, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(arr, 3)); return g;
    });
    const rg = new THREE.BufferGeometry();
    for (const k of ['position', 'color']) rg.setAttribute(k, new THREE.BufferAttribute(new Float32Array(bands.reduce((a, g) => a.concat(Array.from(g.attributes[k].array)), [])), 3));
    this.ring = inst(rg, mat({ vertexColors: true, opacity: 0.95 }), 3);
    this.fill = inst(flat(new THREE.CircleGeometry(1, 32)), mat({ color: 0xff3a1a, opacity: 0.42 }), 2);
    this.shadow = inst(flat(new THREE.CircleGeometry(1, 24)), mat({ color: 0x000000, opacity: 0.38 }), 1);
    this.mark = inst(flat(new THREE.CircleGeometry(1, 20)), mat({ color: 0xffffff, opacity: 0.85 }), 1);
    this.mark.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAXN * 3), 3); this.mark.instanceColor.setUsage(THREE.DynamicDrawUsage);
    this.rock = inst(new THREE.IcosahedronGeometry(0.75, 0), new THREE.MeshBasicMaterial({ color: 0xff7a24 }), 4);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(); this._c = new THREE.Color();
  }
  now() { return this.ctx.now ? this.ctx.now() : Date.now(); }
  // the sky of the Lava dimension during a surge: a deeper red (main.js updateSky passes the zone info through this)
  skyInfo(zi, zone) {
    if (zone !== 7 || this.tint <= 0.01 || !zi) return zi;
    const k = this.tint, s = zi.sky || [0.5, 0.5, 0.5], o = this._zi || (this._zi = {});
    Object.assign(o, zi); o.sky = [s[0] + (0.62 - s[0]) * k, s[1] + (0.12 - s[1]) * k, s[2] + (0.06 - s[2]) * k]; o.light = (zi.light ?? 1) * (1 - 0.12 * k);
    return o;
  }
  // top of the highest solid or fluid block at a column (the ring lies on it)
  groundY(x, z, hint) {
    const W = this.ctx.world, B = this.ctx.B, X = Math.floor(x), Z = Math.floor(z);
    for (let y = Math.min(78, Math.floor(hint) + 8); y > 0; y--) { const b = W.get(X, y, Z); if (b !== B.AIR && (W.solid(X, y, Z) || b === B.LAVA || b === B.WATER)) return y + 1; }
    return hint + 1;
  }
  update(dt) {
    const c = this.ctx, P = c.P, now = this.now();
    if (!this.safe) this.safe = safeZones(c.world);
    const on = c.active();
    // the volcano's clock: rumble, then a surge
    const su = surgeAt(now);
    if (on && su.rumble && this.rumbleT < 0) {
      this.rumbleT = 5; c.toast('Mount Cinder is waking! Watch for red rings!', '#ff9a4c'); c.shake(0.2); c.sfx('rumble', { dur: 5 });
    }
    if (!su.rumble) this.rumbleT = -1;
    if (on && su.rumble) c.shake(0.2 * Math.min(1, (ERUPT.SURGE - su.phase) / 5 + 0.3) * (Math.random() < 0.08 ? 1 : 0));
    if (on && su.surge && !this.surge) c.toast('Eruption! Rocks are raining down!', '#ff7a4c');
    if (on && this.surge && !su.surge) c.toast('Mount Cinder calms down.', '#ffd0a0');
    this.surge = su.surge;
    const want = on && (su.surge || su.rumble) ? (su.surge ? 1 : (su.phase - ERUPT.RUMBLE) / 5) : 0;
    this.tint += (want - this.tint) * Math.min(1, dt * 1.5);
    if (on && P.counts) P.counts.lavaT = Math.min(99999, (P.counts.lavaT || 0) + dt); // time on the lava field (the first-visit grace)
    if (on !== this.wasOn) { this.wasOn = on; if (!on) this.clear(); }
    if (on) this.spawn(now, P);
    this.step(now, P);
  }
  // add the rocks whose warning has started near my hero
  spawn(now, P) {
    const c = this.ctx, C = ERUPT.CELL, R = ERUPT.NEAR;
    const i0 = Math.floor((P.pos.x - R) / C), i1 = Math.floor((P.pos.x + R) / C), j0 = Math.floor((P.pos.z - R) / C), j1 = Math.floor((P.pos.z + R) / C);
    const k1 = Math.floor(now / ERUPT.TICK), k0 = Math.floor((now - ERUPT.SPREAD - ERUPT.WARN) / ERUPT.TICK);
    const key0 = i0 + ',' + j0 + ',' + i1 + ',' + j1;
    for (let k = k0; k <= k1; k++) {
      let list = this._plan && this._plan.get(k);
      if (!list || list.key !== key0) { list = plan(k, i0, j0, i1, j1, this.safe); list.key = key0; (this._plan || (this._plan = new Map())).set(k, list); }
      for (const s of list) {
        const id = s.k + ':' + s.i + ':' + s.j;
        if (this.live.has(id) || this.done.has(id) || now < s.t0 || now >= s.t1) continue;
        if (Math.hypot(s.x - P.pos.x, s.z - P.pos.z) > R + 8) continue;
        // first two minutes in the dimension: half the rocks (a subset of what the others see)
        if ((P.counts && (P.counts.lavaT || 0) < ERUPT.GRACE) && s.roll >= s.p / 2) { this.done.add(id); continue; }
        if (!c.calm() || (c.downed() || []).some((d) => Math.hypot(d[0] - s.x, d[1] - s.z) < 3 + ERUPT.R)) { this.done.add(id); this.stats.skipped++; continue; }
        if (this.live.size >= MAXN) break;
        const y = this.groundY(s.x, s.z, s.h);
        this.live.set(id, { ...s, id, y, seen: now, hit: false });
        this.stats.shown++;
        const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z);
        if (d < 34) c.sfx('debris', { dur: (s.t1 - now) / 1000, dist: d });
        if (d < 20) c.tip('eruption');
      }
    }
    if (this._plan && this._plan.size > 8) for (const k of this._plan.keys()) if (k < k0) this._plan.delete(k);
    if (this.done.size > 400) this.done.clear();
  }
  // move the rings, shadows and rocks; land the rocks; fade the marks
  step(now, P) {
    const c = this.ctx, E = ERUPT;
    for (const s of this.live.values()) {
      if (now < s.t1) continue;
      this.live.delete(s.id); this.done.add(s.id); this.stats.landed++;
      this.marks.push({ x: s.x, y: s.y, z: s.z, t: now });
      const d = Math.hypot(P.pos.x - s.x, P.pos.z - s.z);
      if (c.fx) { const p = this._v.set(s.x, s.y + 0.3, s.z); c.fx.burst(p, 0xff7a24, 14, 6); c.fx.burst(p, 0x3a2a28, 8, 4); c.fx.ring(s.x, s.y, s.z, E.R + 0.6, 0xff6a1c); }
      if (d < 50) c.sfx('impact', { elem: 'fire', dist: d });
      if (d < 18) c.shake(d < E.R + 1 ? 0.35 : 0.12);
      // my hero only, once, and only if the warning was on screen long enough
      if (!s.hit && d < E.R && Math.abs(P.pos.y - s.y) < 3 && s.t1 - s.seen >= E.SEEN && c.active()) {
        s.hit = true; this.stats.hits++;
        if (P.rollT > 0) { c.float('Dodged!', '#cfe8ff'); continue; }
        const ward = c.heat();
        c.hurt(P.maxHp * E.DMG * (ward ? 0.5 : 1), ward);
        const l = d || 1, dx = d > 0.05 ? (P.pos.x - s.x) / l : 1, dz = d > 0.05 ? (P.pos.z - s.z) / l : 0;
        P.vel.x += dx * E.KNOCK; P.vel.z += dz * E.KNOCK; P.vel.y = Math.max(P.vel.y, 4);
        if (!ward && P.deb) { P.deb.burn = Math.max(P.deb.burn || 0, E.BURN); P.deb.burnD = Math.max(P.deb.burnD || 0, Math.max(1, Math.round(P.maxHp * 0.015))); }
      }
    }
    while (this.marks.length && now - this.marks[0].t > E.MARK) this.marks.shift();
    // draw
    const m = this._m, q = this._q, v = this._v, sc = this._s;
    let n = 0, nr = 0;
    for (const s of this.live.values()) {
      const f = Math.min(1, Math.max(0, (now - s.t0) / E.WARN)), y = s.y + 0.06;
      const pulse = 1 + 0.06 * Math.sin(now / 90) * f;
      m.compose(v.set(s.x, y + 0.02, s.z), q.identity(), sc.set(E.R * pulse, 1, E.R * pulse)); this.ring.setMatrixAt(n, m);
      m.compose(v.set(s.x, y + 0.01, s.z), q.identity(), sc.set(E.R * f, 1, E.R * f)); this.fill.setMatrixAt(n, m);
      const sh = 0.3 + 1.6 * f * f; m.compose(v.set(s.x, y, s.z), q.identity(), sc.set(sh, 1, sh)); this.shadow.setMatrixAt(n, m);
      n++;
      const left = s.t1 - now;
      if (left < E.FALL) { // the rock: in from the volcano's side, down onto the ring
        const t = 1 - left / E.FALL, ax = s.x - CINDER[0], az = s.z - CINDER[1], al = Math.hypot(ax, az) || 1, back = 16 * (1 - t);
        v.set(s.x - ax / al * back, s.y + 0.6 + 30 * (1 - t) * (1 - t), s.z - az / al * back);
        q.setFromAxisAngle(this._s.set(0.3, 1, 0.2).normalize(), now / 120);
        m.compose(v, q, sc.set(1, 1, 1)); this.rock.setMatrixAt(nr++, m);
        if (c.fx && Math.random() < 0.6) c.fx.trail(v, 0xff8a2c);
      }
    }
    let nm = 0;
    for (const k of this.marks) {
      const a = Math.min(1, (now - k.t) / E.MARK), col = this._c.setRGB(1 - 0.84 * a, 0.42 - 0.32 * a, 0.12 - 0.04 * a);
      m.compose(v.set(k.x, k.y + 0.05, k.z), q.identity(), sc.set(2.1, 1, 2.1)); this.mark.setMatrixAt(nm, m); this.mark.setColorAt(nm, col); nm++;
      if (nm >= MAXN) break;
    }
    for (const [im, cnt] of [[this.ring, n], [this.fill, n], [this.shadow, n], [this.rock, nr], [this.mark, nm]]) {
      im.count = cnt; im.visible = cnt > 0; if (cnt) im.instanceMatrix.needsUpdate = true;
    }
    if (nm) this.mark.instanceColor.needsUpdate = true;
  }
  clear() { this.live.clear(); this.marks.length = 0; for (const im of [this.ring, this.fill, this.shadow, this.rock, this.mark]) { im.count = 0; im.visible = false; } }
  // for tests (playwright): the rocks on their way now and the counters
  debug() { return { live: [...this.live.values()].map((s) => ({ x: s.x, z: s.z, y: s.y, t0: s.t0, t1: s.t1, seen: s.seen })), marks: this.marks.length, surge: this.surge, tint: +this.tint.toFixed(2), stats: { ...this.stats }, draws: [this.ring, this.fill, this.shadow, this.rock, this.mark].filter((m) => m.visible).length }; }
}

// ZONES is re-exported for tools that want the Lava town without loading main.js
export { ZONES };
