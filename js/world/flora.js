// Trees, plants, rocks and landmark-sized features ("megas") scattered over the terrain: FloraFeatures (mixed into
// World: feature, megaAt, bounceFeature) and the tree / rock stamp helpers the builders share.
// Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';
import { SEA, TAG_CHASM, TAG_RIVER, TAG_STRATA, TAG_VOLCANO, WORLD } from './layout.js';
import { blobTree, hash2, lerp, palmTree, vnoise } from './util.js';
import { CGD, CGW, CGX, CGZ, CK, CK_MOUTH } from './caves.js';
import { CAVE_ORE, STG, STRATA, gidx } from './terrain.js';
import { specialNear } from './special.js';

// ---------------------------------------------------------------- surface themes & features
const MEGA = 48;
// giant mushroom with a bouncy cap (jump pad)
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function bounceShroom(set, x, y, z, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, B.WHITELOG);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) < 4) { set(x + i, y + th, z + j, B.BOUNCE); if (Math.abs(i) === 2 || Math.abs(j) === 2) set(x + i, y + th - 1, z + j, B.MUSHROOM, true); }
}

function pineTree(set, x, y, z, trunk, leaf, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
  for (let k = 2; k <= th; k++) {
    const rr = k === th ? 0 : ((th - k) % 2 === 0 ? 1 : 2);
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) if (Math.abs(i) + Math.abs(j) <= rr + (rr > 1 ? 1 : 0)) set(x + i, y + k, z + j, leaf, true);
  }
  set(x, y + th + 1, z, leaf, true);
}
function tallPine(set, x, y, z, trunk, leaf, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
  for (let k = 3; k <= th; k++) {
    const lv = th - k, rr = lv === 0 ? 0 : Math.min(3, 1 + (lv >> 1)) - (lv % 2 === 0 ? 1 : 0);
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) if (Math.abs(i) + Math.abs(j) <= rr + (rr > 1 ? 1 : 0)) set(x + i, y + k, z + j, leaf, true);
  }
  set(x, y + th + 1, z, leaf, true);
}
function spire(set, x, y, z, id, hgt, fat) {
  for (let k = 0; k < hgt; k++) set(x, y + k, z, id);
  if (fat) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < hgt * (0.3 + 0.4 * hash2(x + i, z + j, 5)); k++) set(x + i, y + k, z + j, id);
}
// ore outcrop: a small surface vein / boulder
function outcrop(set, x, y, z, rock, ore, r2) {
  set(x, y - 1, z, ore); set(x, y, z, ore);
  const n = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let q = 0; q < 4; q++) {
    const hq = hash2(x + n[q][0], z + n[q][1], 34);
    if (hq < 0.7) { set(x + n[q][0], y - 1, z + n[q][1], hq < 0.3 ? ore : rock); if (hq < 0.45) set(x + n[q][0], y, z + n[q][1], hq < 0.18 ? ore : rock); }
  }
  if (r2 > 0.55) set(x, y + 1, z, r2 > 0.8 ? ore : rock);
}
function blob(set, cx, cy, cz, rx, ry, rz, idf) {
  for (let j = -Math.ceil(rz); j <= rz; j++) for (let i = -Math.ceil(rx); i <= rx; i++) for (let k = -Math.ceil(ry); k <= ry; k++) {
    if ((i * i) / (rx * rx) + (k * k) / (ry * ry) + (j * j) / (rz * rz) <= 1) set(cx + i, cy + k, cz + j, idf(cx + i, cy + k, cz + j));
  }
}
function stampMega(set, m) {
  const { x, y, z, s } = m;
  const hh = (a, b) => hash2(x * 31 + a, z * 17 + b, 205);
  switch (m.type) {
    case 'giant': { // giant tree
      const th = 13 + (s * 7 | 0);
      for (let k = -2; k < th; k++) {
        set(x, y + k, z, B.LOG);
        if (k < th - 4) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + k, z + j, B.LOG);
        if (k < 2) for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (k < 1 || hh(i, j) < 0.5) set(x + i, y + k, z + j, B.LOG);
      }
      for (let t = 1; t <= 3; t++) { set(x + t + 1, y + th - 6 + (t >> 1), z, B.LOG); set(x - t - 1, y + th - 4 + (t >> 1), z, B.LOG); set(x, y + th - 5 + (t >> 1), z + t + 1, B.LOG); set(x, y + th - 7 + (t >> 1), z - t - 1, B.LOG); }
      for (let k = -4; k <= 4; k++) {
        const R = 6.6 * Math.sqrt(Math.max(0, 1 - (k * k) / 22));
        for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
          const d = Math.hypot(i, j);
          if (d < R && (d < R - 1.2 || hash2(x + i, z + j, k + 40) > 0.3)) set(x + i, y + th + k, z + j, hash2(x + i, z + j, k + 60) < 0.25 ? B.LEAVES_DARK : B.LEAVES, true);
        }
      }
      break;
    }
    case 'bigoak': {
      const th = 8 + (s * 3 | 0), leaf = s > 0.7 ? B.LEAVES_GOLD : B.LEAVES;
      for (let k = -1; k < th; k++) { set(x, y + k, z, B.LOG); if (k < 3) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + k, z + j, B.LOG); }
      for (let k = -2; k <= 3; k++) {
        const R = 5.2 * Math.sqrt(Math.max(0, 1 - (k * k) / 11));
        for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const d = Math.hypot(i, j); if (d < R && (d < R - 1.2 || hash2(x + i, z + j, k + 40) > 0.3)) set(x + i, y + th + k, z + j, leaf, true); }
      }
      break;
    }
    case 'shroom': { // giant mushroom
      const th = 6 + (s * 4 | 0);
      for (let k = -1; k < th; k++) { set(x, y + k, z, B.WHITELOG); if (k < 2) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + k, z + j, B.WHITELOG); }
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j);
        if (d < 4.6) set(x + i, y + th, z + j, d >= 3.2 ? B.BOUNCE : B.MUSHROOM, true);
        if (d < 3.2) set(x + i, y + th + 1, z + j, B.BOUNCE, true);
        if (d >= 3.6 && d < 4.6) set(x + i, y + th - 1, z + j, B.MUSHROOM, true);
      }
      break;
    }
    case 'stones': { // standing stones
      for (let a = 0; a < 8; a++) {
        const X = Math.round(x + Math.cos(a * Math.PI / 4 + 0.39) * 5.2), Z = Math.round(z + Math.sin(a * Math.PI / 4 + 0.39) * 5.2), H = 3 + (hh(a, 1) * 2 | 0);
        for (let k = -2; k < H; k++) set(X, y + k, Z, hh(a, k) < 0.4 ? B.MOSSY : B.STONE);
        if (a % 2 === 0) { const X2 = Math.round(x + Math.cos((a + 1) * Math.PI / 4 + 0.39) * 5.2), Z2 = Math.round(z + Math.sin((a + 1) * Math.PI / 4 + 0.39) * 5.2); for (let t = 0; t <= 4; t++) set(Math.round(lerp(X, X2, t / 4)), y + 4, Math.round(lerp(Z, Z2, t / 4)), B.STONE); }
      }
      set(x, y - 1, z, B.MOSSY); set(x, y, z, B.MOSSY); set(x + 1, y, z, B.BLOOM); set(x - 1, y, z + 1, B.BLOOM);
      break;
    }
    case 'arch': { // desert rock arch
      const ax = s > 0.5 ? 1 : 0, az = 1 - ax, H = 7 + (s * 30 % 3 | 0);
      for (let t = -6; t <= 6; t++) for (let w = -1; w <= 1; w++) {
        const X = x + ax * t + az * w, Z = z + az * t + ax * w, leg = Math.abs(t) >= 4;
        const k0 = leg ? -3 : H - 2 + (Math.abs(t) === 3 ? -1 : 0), k1 = H - (Math.abs(t) === 6 ? 2 : 0) + (Math.abs(w) === 1 ? -1 : 0);
        for (let k = k0; k <= k1; k++) set(X, y + k, Z, STRATA[(y + k) & 7]);
      }
      break;
    }
    case 'rocks': {
      const idf = (X, Y) => STRATA[Y & 7];
      blob(set, x, y + 1, z, 3.6, 3.4, 3.2, idf); blob(set, x + 3, y, z + 2, 2.5, 2.2, 2.6, idf); blob(set, x - 2, y, z - 3, 2.2, 1.8, 2.2, idf);
      break;
    }
    case 'bigpalm': {
      for (const [i, j, t] of [[0, 0, 9], [3, 2, 7], [-2, 3, 6]]) palmTree(set, x + i, y, z + j, t);
      set(x + 1, y, z - 2, B.BLOOM); set(x - 3, y, z, B.FLOWERS);
      break;
    }
    case 'stack': { // sea stack rising out of the water
      const top = SEA + 5 + (s * 6 | 0);
      for (let k = y - 2; k <= top; k++) {
        const R = 3.1 - 1.4 * (k - y) / (top - y) + (k === top ? -0.3 : 0);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i + 0.3 * Math.sin(k), j) < R) set(x + i, k, z + j, k === top ? B.GRASS : (k > top - 2 ? B.DIRT : (hh(i + k, j) < 0.2 ? B.MOSSY : B.STONE)));
      }
      set(x, top + 1, z, B.LEAVES); set(x + 1, top + 1, z, B.BLOOM, true);
      break;
    }
    case 'crag': { // boulder pile with ore
      const ore = y > 39 ? B.ORE_SILVER : B.ORE_IRON;
      const idf = (X, Y, Z) => (hash2(X + Y * 7, Z, 206) < 0.14 ? ore : (hash2(X, Z + Y * 5, 207) < 0.2 ? B.GRAVEL : B.STONE));
      blob(set, x, y + 1, z, 3.4, 3.6, 3.2, idf); blob(set, x + 3, y, z - 2, 2.4, 2.4, 2.6, idf); blob(set, x - 3, y - 1, z + 2, 2.6, 2.2, 2.4, idf);
      break;
    }
    case 'spikes': { // ice spike field
      const n = 5 + (s * 4 | 0);
      for (let q = 0; q < n; q++) {
        const a = hh(q, 2) * 6.283, d0 = q === 0 ? 0 : 2 + hh(q, 3) * 4.5, bx = Math.round(x + Math.cos(a) * d0), bz = Math.round(z + Math.sin(a) * d0);
        const H = q === 0 ? 13 + (s * 6 | 0) : 4 + (hh(q, 4) * 10 | 0);
        for (let k = -3; k < H; k++) {
          const id = k < H * 0.5 ? B.PACKED_ICE : B.ICE;
          set(bx, y + k, bz, id);
          if (k < H * 0.55) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(bx + i, y + k, bz + j, id);
          if (k < H * 0.25) for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) set(bx + i, y + k, bz + j, id);
        }
      }
      break;
    }
    case 'cluster': { // giant crystal cluster
      const n = 4 + (s * 4 | 0), cols = [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE];
      for (let q = 0; q < n; q++) {
        const a = hh(q, 2) * 6.283, d0 = q === 0 ? 0 : 1.5 + hh(q, 3) * 3, bx = x + Math.cos(a) * d0, bz = z + Math.sin(a) * d0;
        const H = q === 0 ? 14 + (s * 7 | 0) : 5 + (hh(q, 4) * 10 | 0), lx = q === 0 ? 0.08 : Math.cos(a) * 0.32, lz = q === 0 ? -0.06 : Math.sin(a) * 0.32, id = cols[(q + (s * 3 | 0)) % 3];
        for (let k = -3; k < H; k++) {
          const X = Math.round(bx + lx * k), Z = Math.round(bz + lz * k);
          set(X, y + k, Z, id);
          if (k < H * 0.7) { set(X + 1, y + k, Z, id); set(X, y + k, Z + 1, id); }
          if (k < H * 0.4) { set(X + 1, y + k, Z + 1, id); if (q === 0) { set(X - 1, y + k, Z, id); set(X, y + k, Z - 1, id); } }
        }
      }
      break;
    }
    case 'columns': { // basalt columns around a magma vent
      for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
        const d = Math.hypot(i, j);
        if (d > 5.2) continue;
        const H = Math.round((5.6 - d) * 1.5 + hh(i >> 1, j >> 1) * 2.4) - (d < 1.5 ? 3 : 0);
        for (let k = -3; k < H; k++) set(x + i, y + k, z + j, d < 1.5 && k === H - 1 ? B.MAGMA : B.BASALT);
      }
      break;
    }
    default: { // 'spire': obsidian fang with a crystal tip
      const H = 12 + (s * 9 | 0);
      for (let k = -3; k < H; k++) {
        const R = 3.2 * (1 - k / H);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i - 0.05 * k, j) <= R) set(x + i + Math.round(0.08 * k), y + k, z + j, k >= H - 2 ? B.CRYS_PURPLE : (k < 1 ? B.VOID : B.OBSIDIAN));
      }
      for (let q = 0; q < 3; q++) { const a = hh(q, 6) * 6.283, X = Math.round(x + Math.cos(a) * 3.4), Z = Math.round(z + Math.sin(a) * 3.4); for (let k = -1; k < 2 + (hh(q, 7) * 3 | 0); k++) set(X, y + k, Z, B.CRYS_PURPLE); }
    }
  }
}

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class FloraFeatures {
  megaAt(mx, mz) {
    const k = (mx + 64) * 4096 + mz + 64;
    let m = this.megaCache.get(k);
    if (m !== undefined) return m;
    m = null;
    const x = mx * MEGA + 8 + Math.floor(hash2(mx, mz, 202) * (MEGA - 16)), z = mz * MEGA + 8 + Math.floor(hash2(mx, mz, 203) * (MEGA - 16));
    if (x > 50 && z > 50 && x < WORLD - 50 && z < WORLD - 50) {
      const c = this.colCache(x >> 4, z >> 4), ci = (x & 15) + (z & 15) * 16;
      const zone = c.zone[ci], wet = c.lvl[ci] > 0, h = c.h[ci], tag = c.tag[ci], r = hash2(mx, mz, 201);
      let ok = !c.flat[ci] && !c.road[ci] && c.rd[ci] > 100 && tag !== TAG_CHASM && tag !== TAG_VOLCANO && tag !== TAG_RIVER && !(tag === TAG_STRATA && h < 29);
      if (ok) { const st = STG[gidx(x, z)]; if (st) for (const s of st) if (Math.hypot(x - s.x, z - s.z) < s.r + 9) ok = false; }
      if (ok && specialNear(x, z)) ok = false;
      if (ok && x > CGX + 8 && z > CGZ + 8 && x < CGX + CGW - 8 && z < CGZ + CGD - 8) {
        for (let j = -6; j <= 6; j += 6) for (let i = -6; i <= 6; i += 6) if (CK[(x + i - CGX) + (z + j - CGZ) * CGW] & CK_MOUTH) ok = false;
      }
      if (ok) {
        let type = null;
        if (wet) { if (zone === 3 && r < 0.4 && h < SEA - 3) type = 'stack'; }
        else switch (zone) {
          case 0: type = r < 0.22 ? 'stones' : r < 0.5 ? 'bigoak' : null; break;
          case 1: type = r < 0.5 ? 'giant' : r < 0.8 ? 'shroom' : null; break;
          case 2: type = r < 0.3 ? 'arch' : r < 0.55 ? 'rocks' : null; break;
          case 3: type = h > SEA + 2 && r < 0.3 ? 'bigpalm' : null; break;
          case 4: type = r < 0.45 ? 'crag' : null; break;
          case 5: type = r < 0.55 ? 'spikes' : null; break;
          case 6: type = r < 0.65 ? 'cluster' : null; break;
          case 7: type = r < 0.45 ? 'columns' : null; break;
          case 9: type = r < 0.5 ? 'crag' : null; break;
          default: type = r < 0.6 ? 'spire' : null;
        }
        if (type) m = { x, z, y: h + 1, zone, type, s: hash2(mx, mz, 204) };
      }
    }
    if (this.megaCache.size > 6000) this.megaCache.clear();
    this.megaCache.set(k, m);
    return m;
  }

  // a bounce mushroom you can actually climb: a sprout cap in the ground throws you onto the cap (3 tall)
  // or onto a side shelf three blocks below the cap (taller ones)
  bounceFeature(set, x, y, z, th, dir) {
    bounceShroom(set, x, y, z, th);
    const [ux, uz] = DIRS4[dir], tall = th > 3;
    const px = tall ? x + ux * 4 - uz * 2 : x + ux * 3, pz = tall ? z + uz * 4 + ux * 2 : z + uz * 3;
    const c = this.colCache(px >> 4, pz >> 4), ci = (px & 15) + (pz & 15) * 16;
    if (c.road[ci] || c.flat[ci] || c.rd[ci] < 36 || c.lvl[ci] || Math.abs(c.h[ci] + 1 - y) > 1) return;
    if (tall) for (let d = 1; d <= 4; d++) for (let w = -1; w <= 1; w++) {
      if (d >= 3) set(x + ux * d - uz * w, y + th - 3, z + uz * d + ux * w, B.BOUNCE); else if (!w) set(x + ux * d, y + th - 3, z + uz * d, B.MUSHROOM, true);
    }
    set(px, c.h[ci], pz, B.BOUNCE); set(px, c.h[ci] + 1, pz, B.AIR); set(px, c.h[ci] + 2, pz, B.AIR);
  }

  feature(set, x, y, z, zone, r, r2, lvl, tag) {
    if (lvl) { // under water / lava
      if (zone === 3 && r < 0.03 && y > lvl - 9 && y < lvl) {
        const c = r2 < 0.5 ? B.CORAL_PINK : B.CORAL_ORANGE, n = 1 + (r2 * 7 % 3 | 0);
        for (let k = 0; k < n && y + k < lvl; k++) set(x, y + k, z, c);
        if (r2 > 0.6 && y + 1 < lvl) set(x + 1, y, z, r2 > 0.8 ? B.CORAL_PINK : B.CORAL_ORANGE, true);
      }
      return;
    }
    const t = 4 + (r2 * 3 | 0);
    switch (zone) {
      case 0: // meadows; copses of oak where the noise says so (v6 countryside: small woods and woods edges)
        if (r < (vnoise(x / 90, z / 90, 175) > 0.7 ? 0.016 : 0.0042)) blobTree(set, x, y, z, B.LOG, r2 > 0.85 ? B.LEAVES_GOLD : B.LEAVES, t + (r2 > 0.6 ? 1 : 0), 2);
        else if (r < 0.0068) set(x, y, z, B.BLOOM);
        else if (r < 0.0082) set(x, y, z, B.FLOWERS);
        else if (r < 0.0094) outcrop(set, x, y, z, B.STONE, B.ORE_COPPER, r2);
        else if (r < 0.0100) { set(x, y, z, B.MOSSY); if (r2 > 0.5) set(x + 1, y, z, B.STONE); }
        break;
      case 1:
        if (r < 0.022) {
          if (r2 < 0.5) blobTree(set, x, y, z, B.LOG, B.LEAVES, t + 1, 2);
          else if (r2 < 0.7) blobTree(set, x, y, z, B.LOG, B.LEAVES_DARK, t + 5, 3);
          else if (r2 < 0.86) tallPine(set, x, y, z, B.LOG, B.SPRUCE, 8 + (r2 * 40 % 5 | 0));
          else blobTree(set, x, y, z, B.WHITELOG, B.LEAVES_GOLD, t + 2, 2);
        } else if (r < 0.026) { set(x, y, z, r2 > 0.5 ? B.LEAVES : B.LEAVES_DARK); if (r2 > 0.75) set(x, y + 1, z, B.LEAVES); }
        else if (r < 0.0295) set(x, y, z, B.BLOOM);
        else if (r < 0.031) outcrop(set, x, y, z, B.MOSSY, B.ORE_COPPER, r2);
        else if (r < 0.0325) { const dx = r2 > 0.5 ? 1 : 0; for (let k = -1; k <= 2; k++) set(x + dx * k, y, z + (1 - dx) * k, B.LOG, true); }
        else if (r < 0.034) { set(x, y, z, B.WHITELOG); set(x, y + 1, z, B.MUSHROOM); }
        else if (r < 0.039) this.bounceFeature(set, x, y, z, 3 + (r2 * 4 | 0), (r2 * 16) & 3);
        else if (r < 0.0425) { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (hash2(x + i, z + j, 36) < 0.75) set(x + i, y, z + j, B.WEB, true); if (r2 > 0.4) set(x, y + 1, z, B.WEB, true); }
        break;
      case 2:
        if (y <= SEA + 3 && r < 0.03) palmTree(set, x, y, z, 5 + (r2 * 3 | 0));
        else if (r < 0.004) { for (let k = 0; k < 1 + (r2 * 3 | 0); k++) set(x, y + k, z, B.CACTUS); if (r2 > 0.7) { set(x + 1, y + 1, z, B.CACTUS); set(x + 1, y + 2, z, B.CACTUS); } }
        else if (r < 0.0052) spire(set, x, y, z, tag === TAG_STRATA ? B.CLAY_RED : B.SANDSTONE, 2 + (r2 * 4 | 0), true);
        else if (r < 0.0064) { set(x, y, z, B.DEADWOOD); if (r2 > 0.5) set(x, y + 1, z, B.DEADWOOD); }
        else if (r < 0.0077) outcrop(set, x, y, z, B.SANDSTONE, B.ORE_IRON, r2);
        else if (r < 0.0081) { set(x, y, z, B.BONE); if (r2 > 0.5) set(x + 1, y, z, B.BONE); }
        break;
      case 3:
        if (r < 0.018) palmTree(set, x, y, z, 5 + (r2 * 3 | 0));
        else if (r < 0.023) set(x, y, z, B.BLOOM);
        else if (r < 0.025) outcrop(set, x, y, z, B.STONE, B.ORE_IRON, r2);
        else if (r < 0.027) set(x, y, z, B.FLOWERS);
        break;
      case 4:
        if (y < 45 && r < 0.009) { if (r2 > 0.6) tallPine(set, x, y, z, B.LOG, B.SPRUCE, 7 + (r2 * 30 % 4 | 0)); else pineTree(set, x, y, z, B.LOG, B.SPRUCE, t + 2); }
        else if (r > 0.009 && r < 0.012) spire(set, x, y, z, B.STONE, 1 + (r2 * 3 | 0), true);
        else if (r > 0.012 && r < 0.0145) outcrop(set, x, y, z, B.STONE, y > 39 ? B.ORE_SILVER : B.ORE_IRON, r2);
        else if (r > 0.0145 && r < 0.0165 && y < 38) set(x, y, z, B.BLOOM);
        break;
      case 5:
        if (r < 0.011) { if (r2 > 0.65) tallPine(set, x, y, z, B.LOG, B.SNOWLEAF, 7 + (r2 * 30 % 4 | 0)); else pineTree(set, x, y, z, B.LOG, B.SNOWLEAF, t + 2); }
        else if (r < 0.0135) spire(set, x, y, z, r2 > 0.5 ? B.ICE : B.PACKED_ICE, 2 + (r2 * 6 | 0), r2 > 0.4);
        else if (r < 0.0152) outcrop(set, x, y, z, B.STONE, B.ORE_SILVER, r2);
        else if (r < 0.016) { set(x, y, z, B.PACKED_ICE); set(x, y, z + 1, B.SNOW, true); }
        break;
      case 6:
        if (tag === TAG_CHASM && y < 24) { if (r < 0.045) spire(set, x, y, z, [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE, B.GLOW][(r2 * 4) | 0], 1 + ((r2 * 37) % 4 | 0), false); }
        else if (r < 0.012) spire(set, x, y, z, [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE][(r2 * 3) | 0], 2 + ((r2 * 37) % 8 | 0), r2 > 0.3);
        else if (r < 0.018) blobTree(set, x, y, z, B.WHITELOG, r2 > 0.5 ? B.CRYS_PINK : B.CRYS_CYAN, t, 2);
        else if (r < 0.0196) outcrop(set, x, y, z, B.STONE, B.ORE_GOLD, r2);
        else if (r < 0.021) set(x, y, z, B.BLOOM);
        break;
      case 7:
        if (r < 0.006) spire(set, x, y, z, B.BASALT, 2 + (r2 * 6 | 0), true);
        else if (r < 0.010) { for (let k = 0; k < t; k++) set(x, y + k, z, B.DEADWOOD); set(x + 1, y + t - 2, z, B.DEADWOOD); set(x - 1, y + t - 1, z, B.DEADWOOD); }
        else if (r < 0.0115) outcrop(set, x, y, z, B.BASALT, B.ORE_GOLD, r2);
        else if (r < 0.0128) outcrop(set, x, y, z, B.OBSIDIAN, B.ORE_VOID, r2);
        else if (r < 0.0136) { set(x, y - 1, z, B.MAGMA); set(x + 1, y, z, B.BASALT); set(x - 1, y, z, B.BASALT); set(x, y, z + 1, B.BASALT); set(x, y, z - 1, B.BASALT); }
        break;
      case 9:
        if (r < 0.006) spire(set, x, y, z, B.DEEPSTONE, 2 + (r2 * 5 | 0), true);
        else if (r < 0.012) outcrop(set, x, y, z, B.STONE, CAVE_ORE[(r2 * 4) | 0], r2);
        else if (r < 0.015 && y < 46) pineTree(set, x, y, z, B.LOG, B.SPRUCE, t + 2);
        break;
      default:
        if (r < 0.008) { for (let k = 0; k < t + 1; k++) set(x, y + k, z, B.DEADWOOD); set(x + 1, y + t - 1, z, B.DEADWOOD); set(x - 1, y + t, z, B.DEADWOOD); set(x, y + t - 2, z + 1, B.DEADWOOD); }
        else if (r < 0.013) spire(set, x, y, z, B.OBSIDIAN, 3 + (r2 * 8 | 0), true);
        else if (r < 0.016) spire(set, x, y, z, B.CRYS_PURPLE, 1 + (r2 * 3 | 0), false);
        else if (r < 0.018) outcrop(set, x, y, z, B.VOID, B.ORE_VOID, r2);
    }
  }
}

export { MEGA, blob, bounceShroom, stampMega };
