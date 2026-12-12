// v6 potion-only special areas (Sunken Abyss, Sky Isles, Magma Heart) and the Battle Arena island: pure geometry
// functions plus their builders (SpecialAreas, mixed into World). Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';
import { SEA, SP_SHIFT, WH } from './layout.js';
import { blobTree, column, hash2, smooth, sn2, vnoise } from './util.js';
import { calcColumn } from './terrain.js';

// ---------------------------------------------------------------- v6: potion-only special areas
// Three sealed places you can only reach (and survive) with a timed potion:
//   Sunken Abyss (zone 3)  - a flooded hall under the south sea, reached through a ~100 block submerged tunnel (Bubble Brew)
//   Sky Isles (zone 4)     - floating islands high above the mountains, far out of jumping reach (Cloudwalk Draught)
//   Magma Heart (zone 7)   - a chamber deep inside the volcano behind a lava-flooded passage (Ember Ward Tonic)
// Each area is a pure geometry function (block id for a cell, or -1 = leave the terrain alone), so chunk stamping,
// specialAt, isHot and the spawn lists always agree. The geometry functions set _sk: 0 outside, 1 wall/floor/island, 2 open
// interior (water / air / lava you can move through), and _ss: arc length along the nearest tunnel (path distance).
let _sk = 0, _ss = 0;
// polyline tunnel; ys squashes the vertical axis so the bore is taller than it is wide. The start of the first segment is
// left open (no end cap), which is the tunnel mouth.
function mkPath(pts, ys, pad) {
  const n = pts.length - 1, P = { n, ys, ax: [], ay: [], az: [], dx: [], dy: [], dz: [], l2: [], s0: [], L: 0 };
  let x0 = 1e9, x1 = -1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i <= n; i++) { const p = pts[i]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1];
    P.ax.push(a[0]); P.ay.push(a[1] / ys); P.az.push(a[2]);
    const dx = b[0] - a[0], dy = (b[1] - a[1]) / ys, dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz;
    P.dx.push(dx); P.dy.push(dy); P.dz.push(dz); P.l2.push(l2); P.s0.push(P.L); P.L += Math.sqrt(l2);
  }
  Object.assign(P, { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad, y1: y1 + pad * ys });
  return P;
}
// squared (squashed) distance from a cell centre to the tunnel's centre line; sets _ss
function pathD2(P, x, y, z) {
  let best = 1e9;
  y /= P.ys;
  for (let i = 0; i < P.n; i++) {
    const px = x - P.ax[i], py = y - P.ay[i], pz = z - P.az[i];
    let t = (px * P.dx[i] + py * P.dy[i] + pz * P.dz[i]) / P.l2[i];
    if (t < 0) { if (i === 0) continue; t = 0; } else if (t > 1) t = 1;
    const ex = px - P.dx[i] * t, ey = py - P.dy[i] * t, ez = pz - P.dz[i] * t, d2 = ex * ex + ey * ey + ez * ez;
    if (d2 < best) { best = d2; _ss = P.s0[i] + t * Math.sqrt(P.l2[i]); }
  }
  return best;
}
// lower bound of pathD2 from the horizontal distance only (used to skip whole columns)
function pathNear(P, x, z, r) {
  if (x < P.x0 || x > P.x1 || z < P.z0 || z > P.z1) return false;
  for (let i = 0; i < P.n; i++) {
    const px = x - P.ax[i], pz = z - P.az[i], h2 = P.dx[i] * P.dx[i] + P.dz[i] * P.dz[i];
    const t = h2 > 1e-6 ? Math.max(0, Math.min(1, (px * P.dx[i] + pz * P.dz[i]) / h2)) : 0;
    const ex = px - P.dx[i] * t, ez = pz - P.dz[i] * t;
    if (ex * ex + ez * ez < r * r) return true;
  }
  return false;
}
const ringAt = (c, a, d) => [c.x + Math.cos(a * Math.PI / 180) * d, c.z + Math.sin(a * Math.PI / 180) * d];

// ---- Sunken Abyss: a domed hall under the open south sea (floor y 3-6, ceiling y 11-16, roof shell below the
// surface). The only way in is a sea-glass ringed well that drops from the surface into a winding flooded tunnel.
// v5 geometry moved as one piece by SP_SHIFT (layout.js) with the zone it lies in
const [ABX, ABZ] = SP_SHIFT.abyss, [SKX, SKZ] = SP_SHIFT.sky, [ARX, ARZ] = SP_SHIFT.arena, [MGX, MGZ] = SP_SHIFT.magma;
const SP_AB = { x: 600.5 + ABX, z: 1232.5 + ABZ, R: 30, tr: 1.8, sh: 2.2 };
const AB_PATH = mkPath([[716.5, 22, 1228.5], [716.5, 8.5, 1228.5], [700.5, 7.5, 1211.5], [680.5, 6.5, 1215.5], [664.5, 6, 1233.5], [646.5, 5.5, 1238.5], [626.5, 5.5, 1234.5]].map((p) => [p[0] + ABX, p[1], p[2] + ABZ]), 1, 5);
const AB_VENTS = [45, 135, 225, 315].map((a) => ringAt(SP_AB, a, 20).map(Math.floor));
const AB_PILLARS = [100, 220, 340].map((a) => ringAt(SP_AB, a, 24));
const abFloor = (d, x, z) => (d < 12.6 ? 3 : Math.max(3, 3 + Math.min(3, Math.round(3 * smooth((d - 12.6) / 14) + 0.9 * (vnoise(x / 5, z / 5, 142) - 0.3)))));
const abCeil = (d, x, z) => Math.min(16, Math.round(16 - 5 * (d / SP_AB.R) * (d / SP_AB.R) + 1.4 * (vnoise(x / 6, z / 6, 143) - 0.5)));
function abFloorMat(x, z, d) {
  if (d < 12.6) { // the titan arena: a sea-glass ring, eight sea-glass spokes and a water rune in the middle
    if (d > 11.4) return B.SEAGLASS;
    if (d < 1.5) return B.RUNE_WATER;
    const a = Math.atan2(z + 0.5 - SP_AB.z, x + 0.5 - SP_AB.x) / (Math.PI / 4), f = a - Math.floor(a);
    if (d > 3 && (f < 0.06 || f > 0.94)) return B.SEAGLASS;
    return (x + z) & 1 ? B.ABYSS_ROCK : B.DEEPSTONE;
  }
  const n = hash2(x, z, 144);
  return n < 0.45 ? B.SAND : n < 0.64 ? B.GRAVEL : n < 0.78 ? B.GLOWMOSS : B.ABYSS_ROCK;
}
const AC = { x: -1, z: -1, d: 0, R: 0, f: 0, c: 0, near: false }; // per-column cache
function abyssGeo(x, y, z) {
  _sk = 0;
  if (y < 1 || y > SEA + 2) return -1;
  const A = SP_AB, cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
  if (AC.x !== x || AC.z !== z) {
    AC.x = x; AC.z = z; AC.d = Math.hypot(cx - A.x, cz - A.z); AC.R = 0;
    if (AC.d < A.R + 5) { AC.R = A.R + 1.6 * sn2(x / 9, z / 9, 141); AC.f = abFloor(AC.d, x, z); AC.c = abCeil(AC.d, x, z); }
    AC.near = pathNear(AB_PATH, cx, cz, A.tr + A.sh);
  }
  let hallIn = false, hallSh = false, floor = false;
  const d = AC.d;
  if (d < AC.R + 3) {
    const R = AC.R, f = AC.f, c = AC.c;
    if (d < R && y > f && y <= c) hallIn = true;
    else if (y >= f - 2 && y <= c + 2) { hallSh = true; floor = d < R && y === f; }
  }
  let tIn = false, tSh = false;
  const P = AB_PATH;
  if (AC.near && cy < P.y1) {
    const d2 = pathD2(P, cx, cy, cz);
    if (d2 < A.tr * A.tr) tIn = true; else if (d2 < (A.tr + A.sh) * (A.tr + A.sh)) tSh = true;
  }
  if (hallIn || tIn) { _sk = 2; return y <= SEA ? B.WATER : B.AIR; }
  if (hallSh || tSh) {
    _sk = 1;
    if (floor) return abFloorMat(x, z, d);
    if (y > SEA || hash2(x * 3 + y, z * 5 - y, 153) < 0.045) return B.SEAGLASS; // rim of the well, glowing specks
    return B.ABYSS_ROCK;
  }
  return -1;
}

// ---- Sky Isles: a flat-topped arena island ringed by six small islands, all far above the mountain tops.
// [x, z, radius, top block y, depth]; the first one is the titan arena (fight radius 12, fenced rim at 13-14).
const SP_SKY = { x: 646.5 + SKX, z: 392.5 + SKZ, R: 50, launch: [699 + SKX, 338 + SKZ] };
const SKY_IS = [[646.5, 392.5, 14, 73, 9], [678.5, 392.5, 6, 69, 4], [662.5, 420.5, 5, 71, 4], [630.5, 420.5, 6, 72, 4],
  [614.5, 392.5, 5, 72, 4], [630.5, 364.5, 6, 67, 4], [662.5, 364.5, 5, 71, 4]].map((v, i) => ({ x: v[0] + SKX, z: v[1] + SKZ, r: v[2], t: v[3], D: v[4], i }));
const SKY_Y0 = Math.min(...SKY_IS.map((I) => I.t - I.D - 2)) - 2; // bottom of the no-build volume
const KC = { x: -1, z: -1, I: null, d: 0, q: 0, dep: 0 }; // per-column cache: the island over this column
function skyGeo(x, y, z) {
  _sk = 0;
  if (y < SKY_Y0 || y >= WH) return -1;
  if (KC.x !== x || KC.z !== z) {
    KC.x = x; KC.z = z; KC.I = null;
    for (const I of SKY_IS) {
      const dx = x + 0.5 - I.x, dz = z + 0.5 - I.z;
      if (dx > I.r + 2 || dx < -I.r - 2 || dz > I.r + 2 || dz < -I.r - 2) continue;
      const d = Math.hypot(dx, dz), rr = I.i ? I.r + 0.9 * sn2(x / 4, z / 4, 160 + I.i) : I.r;
      if (d >= rr) continue;
      const q = d / rr;
      KC.I = I; KC.d = d; KC.q = q; KC.a = Math.atan2(dz, dx);
      KC.dep = Math.max(1, Math.round(1 + (I.D - 1) * (1 - q * q) + 1.2 * (vnoise(x / 3, z / 3, 161) - 0.5)));
      break;
    }
  }
  const I = KC.I;
  if (!I || y > I.t || y < I.t - KC.dep) return -1;
  const d = KC.d, q = KC.q, dep = KC.dep;
  _sk = 1;
  if (y === I.t - dep) { // fluffy cloud tufts under the island, stone elsewhere
    if (q < 0.8 && hash2(x, z, 162 + I.i) < 0.55) return B.CLOUD;
    return dep > 2 ? B.STONE : B.DIRT;
  }
  if (y === I.t) {
    if (I.i) return q > 0.82 && hash2(x, z, 163) < 0.5 ? B.MOSSGRASS : B.GRASS;
    if (d < 1.5) return B.RUNE_WIND;
    if (d > 12.4) return B.CLOUD;
    if (d > 11.4) return B.MARBLE;
    const a = KC.a / (Math.PI / 3), f = a - Math.floor(a);
    return d > 3 && (f < 0.05 || f > 0.95) ? B.MARBLE : B.GRASS;
  }
  if (y >= I.t - 2) return B.DIRT;
  return hash2(x * 7 + y, z, 164) < 0.06 ? B.CRYS_CYAN : B.STONE;
}

// ---- Magma Heart: a domed chamber deep under the volcano (floor y 7, ceiling 14-21) with a lava moat, lava streams and
// lava falls around a raised titan ring. The only way in is a passage from the volcano's east foot that is flooded with
// lava for ~24 blocks.
// ---- Battle Arena: a sealed round stage far above the void sea in the south-east corner. Heroes only get here through
// the Arena Master in Valley City (main.js teleports them in), so it plays like a dimension of its own: main.js gives it
// its own sky and fog, which hide the world below. R: fight radius (the stage disc), S: outer edge of the stands.
export const SP_AR = { x: 1220.5 + ARX, z: 1220.5 + ARZ, R: 32, F: 58, S: 40 };
const AR_SEATS = [B.WOOL_RED, B.WOOL_BLUE, B.WOOL_YELLOW, B.WOOL_PURPLE];
function arenaGeo(x, y, z) {
  const A = SP_AR, F = A.F, dx = x + 0.5 - A.x, dz = z + 0.5 - A.z, d = Math.hypot(dx, dz);
  if (d >= A.S + 0.5 || y < F - 5 || y > F + 9) return -1;
  if (d < A.R) { // the stage: marble with slate spokes, gold rings and the boss gate in the middle
    if (y > F) return -1;
    if (y === F) {
      if (d < 2.5) return B.RUNE_PLATE;
      if (d < 3.5 || Math.abs(d - 12) < 0.5 || Math.abs(d - 24) < 0.5) return B.GOLD;
      if (Math.abs(dx) < 0.6 || Math.abs(dz) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dz)) < 0.8) return B.SLATE;
      if (d > A.R - 1.2) return B.BRICK;
      return B.MARBLE;
    }
    if (y >= F - 3) return B.STONE;
    if (y === F - 4 && d < A.R - 2) return hash2(x, z, 171) < 0.5 ? B.CLOUD : B.OBSIDIAN;
    return -1;
  }
  // the rim: a low fence with eight lantern pillars, then the stands rising in four colours, then a high outer wall
  const a = Math.atan2(dz, dx), sec = ((a / (Math.PI / 4)) + 8.5 | 0) % 8;
  if (d < A.R + 1) {
    const ca = sec * Math.PI / 4 - Math.PI, px = A.x + Math.cos(ca) * (A.R + 0.5), pz = A.z + Math.sin(ca) * (A.R + 0.5);
    const pillar = Math.hypot(x + 0.5 - px, z + 0.5 - pz) < 1.1;
    if (y === F + 6 && pillar) return B.LANTERN;
    if (y > F && y <= F + 5 && pillar) return B.BRICK;
    if (y === F + 1) return B.FENCE;
    if (y > F) return -1;
    return y >= F - 3 ? B.STONE : -1;
  }
  const step = Math.min(4, Math.floor((d - A.R - 1) / 1.4)), top = F + 1 + step;
  if (d >= A.S - 1) { // outer wall with banners between lanterns
    if (y > F + 8) return -1;
    if (y === F + 8) return Math.abs((a * 20) | 0) % 5 === 0 ? B.LANTERN : B.BRICK;
    if (y >= F + 5 && y <= F + 7 && (((a * 40) | 0) & 7) === 0) return AR_SEATS[sec & 3];
    return y >= F - 4 ? B.BRICK : -1;
  }
  if (y > top) return -1;
  if (y === top) return (Math.round(d * 1.2) & 1) ? AR_SEATS[sec & 3] : B.SANDSTONE;
  return y >= F - 4 + step ? B.SANDSTONE : -1;
}
const SP_MG = { x: 360.5 + MGX, z: 1165.5 + MGZ, R: 28, F: 7, tr: 1.6, ys: 1.35, sh: 2.6, lava0: 6.5, lava1: 31 };
const MG_PATH = mkPath([[424.5, 29.5, 1165.5], [414.5, 25.5, 1165.5], [393.5, 12, 1165.5], [382.5, 10.2, 1165.5]].map((p) => [p[0] + MGX, p[1], p[2] + MGZ]), SP_MG.ys, 6);
const MG_FALLS = [60, 180, 300], MG_BRIDGES = [0, 120, 240];
const MG_PILLARS = [30, 90, 150, 210, 270, 330].map((a) => ringAt(SP_MG, a, 21));
const mgCeil = (d, x, z) => Math.round(SP_MG.F + 14 - 7 * (d / SP_MG.R) * (d / SP_MG.R) + 1.6 * (vnoise(x / 5, z / 5, 146) - 0.5));
// distance of a point from the ray at angle a (degrees) through the chamber centre (only on the ray's side)
function rayPerp(dx, dz, a) {
  const ux = Math.cos(a * Math.PI / 180), uz = Math.sin(a * Math.PI / 180), al = dx * ux + dz * uz;
  return al <= 0 ? 99 : Math.abs(dx * uz - dz * ux);
}
const MC = { x: -1, z: -1, d: 0, R: 0, c: 0, near: false }; // per-column cache
function magmaGeo(x, y, z) {
  _sk = 0;
  if (y < 1 || y > 42) return -1;
  const M = SP_MG, cx = x + 0.5, cy = y + 0.5, cz = z + 0.5, dx = cx - M.x, dz = cz - M.z;
  if (MC.x !== x || MC.z !== z) {
    MC.x = x; MC.z = z; MC.d = Math.hypot(dx, dz); MC.R = 0;
    if (MC.d < M.R + 6) { MC.R = M.R + 1.5 * sn2(x / 8, z / 8, 145); MC.c = mgCeil(MC.d, x, z); }
    MC.near = pathNear(MG_PATH, cx, cz, M.tr + M.sh);
  }
  const d = MC.d, R = MC.R, c = MC.c;
  let cIn = false, cSh = false;
  if (d < R + 3) {
    if (d < R && y > M.F && y <= c) cIn = true;
    else if (y >= M.F - 3 && y <= c + 3) cSh = true;
  }
  let pIn = false, pSh = false;
  const P = MG_PATH;
  if (MC.near && cy < P.y1) {
    const d2 = pathD2(P, cx, cy, cz);
    if (d2 < M.tr * M.tr) pIn = true; else if (d2 < (M.tr + M.sh) * (M.tr + M.sh)) pSh = true;
  }
  if (cIn) {
    _sk = 2;
    if (d < 13 && y === M.F + 1) { _sk = 1; return d > 12.2 ? B.OBSIDIAN : d < 1.5 ? B.RUNE_FIRE : d > 6 && d < 6.9 ? B.MAGMA : B.BASALT; } // raised ring
    for (const a of MG_FALLS) if (d > R - 2.2 && rayPerp(dx, dz, a) < 1.3) return B.LAVA;
    for (const p of MG_PILLARS) if (Math.hypot(cx - p[0], cz - p[1]) < 1.7) { _sk = 1; return y % 5 === 0 ? B.MAGMA : B.BASALT; }
    return B.AIR;
  }
  if (pIn) { _sk = 2; return _ss >= M.lava0 && _ss <= M.lava1 ? B.LAVA : B.AIR; }
  if (cSh || pSh) {
    _sk = 1;
    if (cSh && d < R && y === M.F) { // chamber floor: lava moat with three bridges, lava streams from the falls
      if (d < 13) return B.BASALT;
      if (d > 14.6 && d < 16.6 && !MG_BRIDGES.some((a) => rayPerp(dx, dz, a) < 1.6)) return B.LAVA;
      if (d > 16 && MG_FALLS.some((a) => rayPerp(dx, dz, a) < (d > R - 2.2 ? 1.3 : 1.0))) return B.LAVA;
      const n = hash2(x, z, 147);
      return n < 0.12 ? B.OBSIDIAN : n < 0.2 ? B.MAGMA : n < 0.35 ? B.ASH : B.BASALT;
    }
    return B.HEARTSTONE;
  }
  return -1;
}

const SPECIAL_NEAR = [[SP_AB.x, SP_AB.z, SP_AB.R + 14], [SP_MG.x + 64, SP_MG.z, 14], [SP_SKY.launch[0], SP_SKY.launch[1], 8]];
function specialNear(x, z) {
  for (const s of SPECIAL_NEAR) if (Math.hypot(x - s[0], z - s[1]) < s[2]) return true;
  const P = AB_PATH;
  return x > P.x0 - 8 && x < P.x1 + 8 && z > P.z0 - 8 && z < P.z1 + 8;
}

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class SpecialAreas {
  // ---- v6: the three potion-only special areas (see SP_AB / SP_SKY / SP_MG). Fills this.special.
  buildSpecial(add) {
    const o = {};
    // stamp a geometry function over a box, then run the decor pass
    const stamp = (x0, z0, x1, z1, ylo, yhi, geo, decor) => add(Math.floor(x0), Math.floor(z0), Math.ceil(x1), Math.ceil(z1), ylo, (set, a0, b0, a1, b1) => {
      for (let x = a0; x <= a1; x++) for (let z = b0; z <= b1; z++) for (let y = ylo; y <= yhi; y++) { const id = geo(x, y, z); if (id >= 0) set(x, y, z, id); }
      if (decor) decor(set, a0, b0, a1, b1);
    });
    // true if (x, z) is at least r from every [x, z] point
    const far = (x, z, list, r) => list.every((p) => Math.hypot(x + 0.5 - p[0], z + 0.5 - p[1]) >= r);
    const xz = (p) => [p[0], p[2]];

    // -- Sunken Abyss
    const A = SP_AB, ab = { zone: 3, name: 'Sunken Abyss', x: A.x, z: A.z, r: A.R };
    const fAt = (x, z) => abFloor(Math.hypot(x + 0.5 - A.x, z + 0.5 - A.z), x, z);
    ab.floorY = abFloor(0, 0, 0) + 1;
    ab.arena = { x: A.x, y: ab.floorY, z: A.z, r: 12 };
    ab.vents = AB_VENTS.map(([x, z]) => [x + 0.5, fAt(x, z) + 1, z + 0.5]);
    ab.spawns = [];
    for (let k = 0; k < 10; k++) { const [x, z] = ringAt(A, 18 + k * 36, 17 + (k % 3) * 3.5).map(Math.floor); ab.spawns.push([x + 0.5, fAt(x, z) + 3, z + 0.5]); }
    ab.entrance = [AB_PATH.ax[0], SEA, AB_PATH.az[0]];
    const tEnd = [AB_PATH.ax[AB_PATH.n - 1] + AB_PATH.dx[AB_PATH.n - 1], AB_PATH.az[AB_PATH.n - 1] + AB_PATH.dz[AB_PATH.n - 1]];
    const keep = [...ab.vents.map(xz), ...ab.spawns.map(xz), ...AB_PILLARS, tEnd];
    const P = AB_PATH;
    stamp(Math.min(A.x - A.R - 5, P.x0), Math.min(A.z - A.R - 5, P.z0), Math.max(A.x + A.R + 5, P.x1), Math.max(A.z + A.R + 5, P.z1), 1, SEA + 2, abyssGeo, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x + 0.5 - A.x, z + 0.5 - A.z);
        if (d > A.R + 2) continue;
        const f = abFloor(d, x, z), c = abCeil(d, x, z);
        if (abyssGeo(x, f + 1, z) !== B.WATER) continue; // not an open hall column
        for (const p of AB_PILLARS) if (Math.hypot(x + 0.5 - p[0], z + 0.5 - p[1]) < 1.9) { for (let y = f + 1; y <= c; y++) set(x, y, z, (y - f) % 4 === 0 ? B.SEAGLASS : B.ABYSS_ROCK); }
        if (d < 13.5 || !far(x, z, keep, 2.6)) continue;
        const r = hash2(x, z, 150), r2 = hash2(x, z, 151);
        if (r < 0.045) { const h = 1 + (r2 * 3 | 0), cc = r2 < 0.5 ? B.CORAL_PINK : B.CORAL_ORANGE; for (let k = 1; k <= h && f + k < c - 1; k++) set(x, f + k, z, cc); }
        else if (r < 0.07) { set(x, f + 1, z, B.SEAGLASS); if (r2 > 0.6) set(x, f + 2, z, B.SEAGLASS); }
        else if (r < 0.08) set(x, f + 1, z, B.CRYS_CYAN);
        if (c - f > 5 && hash2(x, z, 152) < 0.035) { set(x, c, z, r2 < 0.5 ? B.SEAGLASS : B.GLOWMOSS); if (r2 > 0.7) set(x, c - 1, z, B.SEAGLASS); }
      }
      for (const [vx, vz] of AB_VENTS) { // bubble vents: a glowing vent block in a ring of sea glass
        const f = fAt(vx, vz);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(vx + i, f, vz + j, i || j ? B.SEAGLASS : B.BUBBLE_VENT);
      }
    });

    // -- Sky Isles
    const S = SP_SKY, sky = { zone: 4, name: 'Sky Isles', x: S.x, z: S.z, r: S.R };
    const AI = SKY_IS[0];
    sky.arena = { x: AI.x, y: AI.t + 1, z: AI.z, r: 12 };
    sky.islands = SKY_IS.map((I) => ({ x: I.x, y: I.t + 1, z: I.z, r: I.r }));
    sky.spawns = SKY_IS.slice(1).map((I) => { const a = Math.atan2(I.z - S.z, I.x - S.x), d = I.r + 3; return [I.x + Math.cos(a) * d, I.t + 2, I.z + Math.sin(a) * d]; }); // just off each island's outer edge
    for (let k = 0; k < 6; k++) { const [x, z] = ringAt(S, 30 + k * 60, 23); sky.spawns.push([x, AI.t - 3, z]); } // in the gaps between the islands
    const trees = [];
    SKY_IS.forEach((I) => { if (!I.i) return;
      const n = I.r >= 6 ? 2 : 1;
      for (let k = 0; k < n; k++) { const a = hash2(I.i, k, 165) * 360, [x, z] = ringAt(I, a, I.r * 0.45).map(Math.floor); trees.push([x, I.t + 1, z, I.t >= 71 ? 3 : 4, hash2(I.i, k, 166)]); }
    });
    const treeXZ = trees.map((t) => [t[0] + 0.5, t[2] + 0.5]);
    stamp(S.x - S.R, S.z - S.R, S.x + S.R, S.z + S.R, SKY_Y0, WH - 1, skyGeo, (set, x0, z0, x1, z1) => {
      for (const [x, y, z, th, r] of trees) blobTree(set, x, y, z, r < 0.3 ? B.WHITELOG : B.LOG, r < 0.3 ? B.LEAVES_GOLD : r < 0.6 ? B.LEAVES : B.LEAVES_DARK, th, 2);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const da = Math.hypot(x + 0.5 - AI.x, z + 0.5 - AI.z);
        if (da >= 13.2 && da < 14) { set(x, AI.t + 1, z, hash2(x, z, 167) < 0.12 ? B.LANTERN : B.FENCE); continue; } // arena rim
        skyGeo(x, SKY_Y0, z); // fills the column cache with the island over (x, z)
        const I = KC.I;
        if (!I || !I.i || KC.d > I.r - 1 || !far(x, z, treeXZ, 2.5)) continue;
        {
          const r = hash2(x, z, 168);
          if (r < 0.05) { set(x, I.t + 1, z, B.CRYS_CYAN); if (r < 0.02) set(x, I.t + 2, z, B.CRYS_CYAN); }
          else if (r < 0.1) set(x, I.t + 1, z, B.BLOOM);
          else if (r < 0.13) set(x, I.t + 1, z, B.FLOWERS);
        }
      }
    });
    { // launch ledge on the nearest mountain peak: a cobble platform, a banner pole and lanterns
      const [lx, lz] = S.launch;
      calcColumn(lx, lz, o);
      const h = o.h;
      add(lx - 3, lz - 3, lx + 3, lz + 3, h + 1, (set) => {
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
          set(lx + i, h, lz + j, Math.abs(i) === 2 || Math.abs(j) === 2 ? B.BRICK : (i + j) & 1 ? B.COBBLE : B.MARBLE);
          for (let y = h - 1; y > h - 12; y--) set(lx + i, y, lz + j, B.STONE, true);
          for (let y = h + 1; y <= h + 5; y++) set(lx + i, y, lz + j, B.AIR);
        }
        set(lx, h, lz, B.RUNE_WIND);
        column(set, lx + 2, h + 1, h + 4, lz + 2, B.FENCE);
        set(lx + 2, h + 5, lz + 2, B.LANTERN);
        set(lx + 1, h + 4, lz + 2, B.WOOL_BLUE); set(lx + 1, h + 3, lz + 2, B.WOOL_WHITE); set(lx + 1, h + 2, lz + 2, B.WOOL_BLUE);
        set(lx - 2, h + 1, lz - 2, B.LANTERN); set(lx + 2, h + 1, lz - 2, B.LANTERN); set(lx - 2, h + 1, lz + 2, B.LANTERN);
      });
      sky.launch = [lx + 0.5, h + 1, lz + 0.5];
    }

    // -- Magma Heart
    const M = SP_MG, mg = { zone: 7, name: 'Magma Heart', x: M.x, z: M.z, r: M.R, y: M.F + 1 };
    mg.arena = { x: M.x, y: M.F + 2, z: M.z, r: 12 };
    mg.spawns = [];
    [10, 45, 75, 110, 135, 165, 195, 240, 285, 345].forEach((a, k) => { const [x, z] = ringAt(M, a, 19.5 + (k % 2) * 4).map(Math.floor); mg.spawns.push([x + 0.5, M.F + 1, z + 0.5]); }); // clear of the pillars, streams and falls
    {
      const ex = Math.floor(MG_PATH.ax[0] + 2), ez = Math.floor(MG_PATH.az[0]);
      calcColumn(ex, ez, o);
      mg.entrance = [ex + 0.5, o.h + 1, ez + 0.5];
    }
    const Q = MG_PATH;
    const mkeep = [...mg.spawns.map(xz), ...MG_PILLARS];
    stamp(Math.min(M.x - M.R - 6, Q.x0), Math.min(M.z - M.R - 6, Q.z0), Math.max(M.x + M.R + 6, Q.x1), Math.max(M.z + M.R + 6, Q.z1), 1, 42, magmaGeo, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x + 0.5 - M.x, dz = z + 0.5 - M.z, d = Math.hypot(dx, dz);
        if (d < 17.5 || d > M.R + 2 || magmaGeo(x, M.F + 1, z) !== B.AIR || magmaGeo(x, M.F, z) === B.LAVA) continue;
        if (Math.abs(Math.atan2(dz, dx)) < 0.3 || !far(x, z, mkeep, 2.6)) continue; // keep the way in from the passage clear
        const c = mgCeil(d, x, z), r = hash2(x, z, 148), r2 = hash2(x, z, 149);
        if (r < 0.03) { const h = 1 + (r2 * 3 | 0); for (let k = 1; k <= h; k++) set(x, M.F + k, z, k === h && r2 > 0.5 ? B.MAGMA : B.BASALT); }
        else if (r < 0.04) set(x, M.F + 1, z, B.OBSIDIAN);
        if (hash2(x, z, 150) < 0.05 && magmaGeo(x, c, z) === B.AIR) { set(x, c, z, r2 < 0.3 ? B.GLOW : B.BASALT); if (r2 > 0.6) set(x, c - 1, z, B.MAGMA); }
      }
      // a heartstone arch and a warning brazier at the passage mouth
      const mx = Math.floor(Q.ax[0]) + 1, mz = Math.floor(Q.az[0]), my = mg.entrance[1];
      for (let k = 0; k <= 5; k++) { set(mx, my - 1 + k, mz - 3, B.HEARTSTONE); set(mx, my - 1 + k, mz + 3, B.HEARTSTONE); }
      for (let j = -3; j <= 3; j++) set(mx, my + 5, mz + j, j % 3 ? B.HEARTSTONE : B.MAGMA);
      set(mx + 1, my - 1, mz - 4, B.BASALT); set(mx + 1, my, mz - 4, B.BRAZIER_ON);
    });

    this.special = { abyss: ab, sky, magma: mg };
    // -- Battle Arena (a stage of its own, see SP_AR)
    {
      const A = SP_AR;
      stamp(A.x - A.S - 1, A.z - A.S - 1, A.x + A.S + 1, A.z + A.S + 1, A.F - 5, A.F + 9, arenaGeo, null);
      const spots = []; for (let k = 0; k < 5; k++) { const [x, z] = ringAt(A, 90 + (k - 2) * 24, 18); spots.push([x, A.F + 1, z]); }
      this.special.arena = { zone: -1, name: 'Battle Arena', x: A.x, z: A.z, r: A.R, y: A.F + 1, spots, center: [A.x, A.F + 1, A.z] };
    }

  }

  // 'abyss' | 'sky' | 'magma' | null: inside one of the special areas (walls, floors and tunnels included). Digging and
  // building should be blocked there. The sky volume is the whole open air around the islands, from below their
  // undersides up to the sky limit, so you cannot tower or bridge up to them.
  specialAt(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y >= SKY_Y0 && Math.hypot(x + 0.5 - SP_SKY.x, z + 0.5 - SP_SKY.z) < SP_SKY.R) return 'sky';
    if (x > SP_AR.x - 51 && z > SP_AR.z - 51 && y >= SP_AR.F - 10 && Math.hypot(x + 0.5 - SP_AR.x, z + 0.5 - SP_AR.z) < SP_AR.S + 3) return 'arena';
    if (z > 1100 + ABZ && abyssGeo(x, y, z) >= 0) return 'abyss';
    if (x < 440 + MGX && z > 1100 + MGZ && magmaGeo(x, y, z) >= 0) return 'magma';
    return null;
  }
  // heat builds up inside the Magma Heart chamber and along its passage
  isHot(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (x < 320 + MGX || x > 440 + MGX || z < 1120 + MGZ || z > 1210 + MGZ) return false;
    const id = magmaGeo(x, y, z);
    if (id < 0 || (_sk !== 2 && id !== B.LAVA)) return false;
    return Math.hypot(x + 0.5 - SP_MG.x, z + 0.5 - SP_MG.z) < SP_MG.R + 2 || _ss > 3;
  }
  // inside a Sunken Abyss bubble vent column (refills air)
  inVent(x, y, z) {
    if (z < 1190 + ABZ || z > 1270 + ABZ) return false;
    for (const v of this.special.abyss.vents) if (Math.abs(x - v[0]) < 1.6 && Math.abs(z - v[2]) < 1.6 && y >= v[1] - 0.5 && y <= v[1] + 6 && Math.hypot(x - v[0], z - v[2]) <= 1.5) return true;
    return false;
  }
}

export { specialNear };
