// The height field: zone terrain blend, shapes, carved rivers / canyons, site pads, road baking (ROADS) and
// calcColumn(), the one function that describes every column of the world. Also the per-zone road / bridge
// materials genChunk uses. Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';
import { ARENA_OUT, ARENA_R, CITY_X, CITY_Z, CP, C_ARENA, C_IN0, C_IN1, C_IN_GATE, C_MOAT0, C_MOAT1, C_R, C_WALL0, C_WALL1, EDGES, LAVA_LVL, MOAT_LVL, MOAT_PROF, RIDGES, SEA, SHADOW_A, SHADOW_B, SHAPES, SITES, SITE_BY, SP_SHIFT, TAG_GLACIER, TAG_KERB, TAG_STRATA, TAG_VOLCANO, VOLCANO, WH, WORLD, ZONE_C5, octD } from './layout.js';
import { lerp, smooth, sn, sn2 } from './util.js';
import { CAVE, CC, CF, CGD, CGW, CGX, CGZ, CK, CK_MOUTH, CK_TRENCH, CWL, buildCaveGrid, caveE } from './caves.js';
import { BAKE, ROAD_VIA, ZONES_RLE } from './baked.js';

// ---------------------------------------------------------------- height field
const BW = 64, KMIN = 0.35, ROAD_K_R = 26, ROAD_W = 2.3, RAIL_W = 3.2, ROAD_SLOPE = 0.25, KERB_W = 3.3;
const ISLET = 0.8; // Lava dimension: the noise above which a basalt islet breaks the lava (about 0.5% of the open field)
const NZ = 9; // surface zones in the zone grid (zone 9, the caves, is a masked region, see ground0)
let _zone = 0, _det = 0, _m2 = 0, _g5 = 0, _tag = 0, _lvl = 0, _fl = 0, _cI = -1, _cD = 99, _ocean = 0;

// ---- the baked zone grid (tools/worldbake.mjs): ZG = zone | 16 on land, one cell per ZR x ZR blocks
const ZN = BAKE.n, ZR = BAKE.res, ZG = new Uint8Array(ZN * ZN);
{
  const s = typeof atob === 'function' ? atob(ZONES_RLE) : Buffer.from(ZONES_RLE, 'base64').toString('latin1');
  for (let i = 0, k = 0; i + 1 < s.length; i += 2) { const n = s.charCodeAt(i + 1) + 1; ZG.fill(s.charCodeAt(i), k, k + n); k += n; }
}
// signed distance to the coast in blocks (> 0 on land), two chamfer passes over the land bit
const CDG = new Float32Array(ZN * ZN);
{
  const A = new Float32Array(ZN * ZN), Bd = new Float32Array(ZN * ZN), D2 = ZR * Math.SQRT2;
  for (let k = 0; k < ZN * ZN; k++) { const land = ZG[k] & 16; A[k] = land ? 1e6 : 0; Bd[k] = land ? 0 : 1e6; }
  for (const D of [A, Bd]) {
    for (let j = 0; j < ZN; j++) for (let i = 0; i < ZN; i++) {
      const k = j * ZN + i; let v = D[k]; if (!v) continue;
      if (i > 0) v = Math.min(v, D[k - 1] + ZR);
      if (j > 0) { v = Math.min(v, D[k - ZN] + ZR); if (i > 0) v = Math.min(v, D[k - ZN - 1] + D2); if (i < ZN - 1) v = Math.min(v, D[k - ZN + 1] + D2); }
      D[k] = v;
    }
    for (let j = ZN - 1; j >= 0; j--) for (let i = ZN - 1; i >= 0; i--) {
      const k = j * ZN + i; let v = D[k]; if (!v) continue;
      if (i < ZN - 1) v = Math.min(v, D[k + 1] + ZR);
      if (j < ZN - 1) { v = Math.min(v, D[k + ZN] + ZR); if (i < ZN - 1) v = Math.min(v, D[k + ZN + 1] + D2); if (i > 0) v = Math.min(v, D[k + ZN - 1] + D2); }
      D[k] = v;
    }
  }
  for (let k = 0; k < ZN * ZN; k++) CDG[k] = ZG[k] & 16 ? A[k] - ZR / 2 : -(Bd[k] - ZR / 2);
}
// v6 Lava field (docs/WORLD_V6.md 4.1): which land cells of other dimensions touch the Lava dimension. They carry the
// rock rim that keeps the lava sea (level 23) apart from their own sea level (20); the lava side has no rim at all.
const RIM7 = new Uint8Array(ZN * ZN);
for (let j = 0; j < ZN; j++) for (let i = 0; i < ZN; i++) {
  const k = j * ZN + i; if ((ZG[k] & 15) !== 7 || !(ZG[k] & 16)) continue;
  for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
    const ii = i + a, jj = j + b; if (ii < 0 || jj < 0 || ii >= ZN || jj >= ZN) continue;
    const q = jj * ZN + ii; if ((ZG[q] & 15) !== 7 && (ZG[q] & 16)) RIM7[q] = 1;
  }
}
// blend weights: the share of each zone in 32 x 32 block cells, read bilinearly between cell centres (about the
// same 64-block blend band the old one-seed-per-zone layout had)
const BC = 32, NB = Math.ceil(WORLD / BC), PER = BC / ZR, FR = new Float32Array(NZ * NB * NB), BMASK = new Uint16Array(NB * NB);
{
  const cnt = new Float32Array(NB * NB);
  for (let j = 0; j < ZN; j++) for (let i = 0; i < ZN; i++) { const c = Math.floor(j / PER) * NB + Math.floor(i / PER), zn = ZG[j * ZN + i] & 15; if (zn < NZ) { FR[zn * NB * NB + c]++; cnt[c]++; } }
  const m1 = new Uint16Array(NB * NB);
  for (let c = 0; c < NB * NB; c++) for (let zn = 0; zn < NZ; zn++) { if (cnt[c]) FR[zn * NB * NB + c] /= cnt[c]; if (FR[zn * NB * NB + c] > 0) m1[c] |= 1 << zn; }
  for (let j = 0; j < NB; j++) for (let i = 0; i < NB; i++) { let m = 0; for (let b = 0; b < 2; b++) for (let a = 0; a < 2; a++) m |= m1[Math.min(NB - 1, j + b) * NB + Math.min(NB - 1, i + a)]; BMASK[j * NB + i] = m || 1; }
}
const _w = new Float64Array(NZ);
// crisp zone of a column from the grid (the surface zone; the caves massif is decided in ground0)
const gridCell = (x, z) => (z < 0 ? 0 : z >= WORLD ? ZN - 1 : (z / ZR) | 0) * ZN + (x < 0 ? 0 : x >= WORLD ? ZN - 1 : (x / ZR) | 0);
function gridZone(x, z) { const i = x < 0 ? 0 : x >= WORLD ? ZN - 1 : (x / ZR) | 0, j = z < 0 ? 0 : z >= WORLD ? ZN - 1 : (z / ZR) | 0; return ZG[j * ZN + i] & 15; }
// signed coast distance at a column, bilinear between cell centres
function coastAt(x, z) {
  let fx = x / ZR - 0.5, fz = z / ZR - 0.5; fx = fx < 0 ? 0 : fx > ZN - 1.001 ? ZN - 1.001 : fx; fz = fz < 0 ? 0 : fz > ZN - 1.001 ? ZN - 1.001 : fz;
  const i = fx | 0, j = fz | 0, tx = fx - i, tz = fz - j, k = j * ZN + i;
  return (CDG[k] * (1 - tx) + CDG[k + 1] * tx) * (1 - tz) + (CDG[k + ZN] * (1 - tx) + CDG[k + ZN + 1] * tx) * tz;
}

function terr(h, st) { const q = Math.floor(h / st), f = h / st - q; return (q + smooth(smooth(f))) * st; }

function zoneH(i, x, z, k, low, det) {
  switch (i) {
    case 0: { // valley: rolling meadows, round hills, a few ponds
      const hill = sn2(x / 64, z / 64, 31) - 0.12;
      let h = 26 + k * (4.5 * low + 1.3 * det + (hill > 0 ? 26 * hill * hill : 0));
      const lk = sn2(x / 70, z / 70, 33);
      if (lk < -0.6) h = lerp(h, 16, smooth((-0.6 - lk) / 0.1));
      return h;
    }
    case 1: { // woods: ridged hills with terraces
      const rg = 1 - Math.abs(sn2(x / 60, z / 60, 41));
      let h = 27 + k * (6 * low + 2.2 * det + 9 * rg * rg * rg);
      const tm = sn2(x / 110, z / 110, 42);
      if (tm > 0.05) h = lerp(h, terr(h, 4), smooth((tm - 0.05) / 0.2) * 0.85);
      return h;
    }
    case 2: { // sand: dunes and mesas
      const r = 1 - Math.abs(sn2(x / 46, z / 46, 4));
      let h = 24.5 + k * (5.5 * r * r + 0.9 * det + 2 * low);
      const m = sn2(x / 90, z / 90, 43) - 0.22;
      if (m > 0) { const f = smooth(m / 0.09); h += k * f * (10 + 3 * low); _m2 = f * k; }
      return h;
    }
    case 3: { // the Sunken Sea: a deep floor (y 4 to 15) of sand flats, reef ridges and deep hollows; only Port Coral is dry
      let h = 8.6 + 3.2 * low + 1.2 * det;
      const rf = sn2(x / 21, z / 21, 51);
      if (rf > 0.3) h = Math.max(h, Math.min(14.6, 9.5 + (rf - 0.3) * 24)); // reef ridges
      const dp = sn2(x / 64, z / 64, 5);
      if (dp < -0.35) h -= Math.min(3.5, (-0.35 - dp) * 12); // deep hollows
      return h < 4.4 ? 4.4 : h > 14.6 ? 14.6 : h;
    }
    case 4: { // mountains: ridges, crags, cliffs
      const r = 1 - Math.abs(sn2(x / 100, z / 100, 6)), crag = sn2(x / 38, z / 38, 61);
      let h = 30 + k * (27 * r * r * r * (0.75 + 0.5 * low) + (crag > 0 ? 7 * crag : 0) + 3 * det + 3 * low);
      h = lerp(h, terr(h, 6), 0.55 * k);
      return h > 60.4 ? 60.4 : h;
    }
    case 5: { // frost: snow drifts and glacier plateaus
      const r = 1 - Math.abs(sn2(x / 50, z / 50, 52));
      let h = 26.5 + k * (5 * low + 1.6 * det + 4 * r * r);
      const gl = sn2(x / 95, z / 95, 53) - 0.2;
      if (gl > 0) { const f = smooth(gl / 0.07); h += k * f * 8; _g5 = f * k; }
      return h;
    }
    case 6: { // crystal: stepped terraces and spire hills
      let h = 29.5 + k * (5.5 * low + 1.8 * det);
      const sp = sn2(x / 45, z / 45, 62);
      if (sp > 0.3) h += k * (sp - 0.3) * 22;
      return lerp(h, terr(h, 3), 0.85);
    }
    case 7: { // lava (v6, docs/WORLD_V6.md 4.1): a lava sea over a basalt floor at y 17 to 21 (lava level 23), with rare
      // basalt islets; the dry land is the causeways (calcColumn), the site islands (initLayout), Mount Cinder (carve)
      let h = 19 + 1.6 * low + 0.7 * det;
      const is = sn2(x / 29, z / 29, 74);
      if (is > ISLET) h = lerp(h, 25.4 + 1.6 * det, smooth((is - ISLET) / 0.05));
      return h;
    }
    default: { // shadow: a jagged island and the throne islet in a dark sea
      const e = 0.14 * det + 0.2 * low;
      const d1 = Math.hypot(x - SHADOW_A[0], z - SHADOW_A[1]) / SHADOW_A[2], d2 = Math.hypot(x - SHADOW_B[0], z - SHADOW_B[1]) / SHADOW_B[2];
      const m = Math.max(smooth((1 - d1 + e) * 4), smooth((1 - d2 + e * 0.5) * 4));
      let land = 27.5 + k * (4 * low + 2.4 * det);
      const sp = sn2(x / 28, z / 28, 81);
      if (sp > 0.35) land += k * (sp - 0.35) * 20;
      return lerp(8 + 3 * low, land, m);
    }
  }
}

// Blended zone terrain (no shapes, carving, roads or sites), with the coast. Sets _zone and _ocean.
function natural(x, z, k) {
  const low = sn(x / 96, z / 96, 1), det = sn(x / 17, z / 17, 2);
  _det = det; _m2 = 0; _g5 = 0;
  _zone = gridZone(x, z);
  let fx = x / BC - 0.5, fz = z / BC - 0.5; fx = fx < 0 ? 0 : fx > NB - 1.001 ? NB - 1.001 : fx; fz = fz < 0 ? 0 : fz > NB - 1.001 ? NB - 1.001 : fz;
  const i0 = fx | 0, j0 = fz | 0, tx = fx - i0, tz = fz - j0, c = j0 * NB + i0, i1 = i0 + 1 < NB ? 1 : 0, j1 = j0 + 1 < NB ? NB : 0, mask = BMASK[c];
  let hs = 0, ws = 0, h7 = 0;
  for (let i = 0; i < NZ; i++) {
    _w[i] = 0; if (!(mask & (1 << i))) continue;
    const o = i * NB * NB + c, w = (FR[o] * (1 - tx) + FR[o + i1] * tx) * (1 - tz) + (FR[o + j1] * (1 - tx) + FR[o + j1 + i1] * tx) * tz;
    if (w <= 0.0001) continue;
    const w2 = w * w, zh = zoneH(i, x, z, k, low, det); _w[i] = w2; hs += w2 * zh; ws += w2; if (i === 7) h7 = zh;
  }
  if (!ws) { _w[_zone] = 1; hs = zoneH(_zone, x, z, k, low, det); ws = 1; if (_zone === 7) h7 = hs; }
  let h = hs / ws;
  // the lava sea does not blend with its neighbours: inside it the floor stays under the lava, outside it the land
  // keeps its own height (a rock rim parts the two, below)
  const w7 = _w[7];
  if (w7 > 0 && w7 < ws) h = _zone === 7 ? h7 : (hs - w7 * h7) / (ws - w7);
  // the coast: beaches, basalt cliffs in the Lava dimension, the ocean floor. The Water and Shadow dimensions keep
  // their own seas (their terrain already is sea floor and islands).
  _ocean = 0;
  const own = (_w[3] + _w[8]) / ws;
  if (own < 0.999) {
    const cd = coastAt(x, z) + 3 * sn2(x / 13, z / 13, 17), lava = _zone === 7;
    let hc;
    if (cd >= 0) hc = lava ? (cd < 1.2 ? Math.max(h, 25 + 0.6 * det) : h) : lerp(SEA + 0.6 + 0.6 * det, h, smooth(cd / 36)); // lava meets the ocean: a thin basalt cliff
    else { hc = lerp(lava ? 25 : SEA + 0.6, SEA - 2 - Math.min(13, -cd * 0.12), smooth(-cd / (lava ? 1.6 : 7))); if (own < 0.5) _ocean = 1; }
    h = lerp(hc, h, own);
  }
  // a rock rim always separates the lava dimension (lava level 23) from its neighbours (sea level 20): the neighbour's
  // land cells touching the lava sea rise to y 27 or more
  if (w7 > 0 && _zone !== 7 && RIM7[gridCell(x, z)]) { const rim = 27.5 + 1.5 * det; if (h < rim) h = rim; }
  return h;
}

// ---- spatial grids
const SGN = Math.ceil(WORLD / 32), RGN = Math.ceil(WORLD / 16);
const SHG = new Array(SGN * SGN).fill(null), STG = new Array(SGN * SGN).fill(null);
function gridAdd(G, n, sh, obj, x, z, rad) {
  const x0 = Math.max(0, (x - rad) >> sh), x1 = Math.min(n - 1, (x + rad) >> sh), z0 = Math.max(0, (z - rad) >> sh), z1 = Math.min(n - 1, (z + rad) >> sh);
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) (G[gz * n + gx] || (G[gz * n + gx] = [])).push(obj);
}
function addShape(s) { if (!SHAPES.includes(s)) SHAPES.push(s); gridAdd(SHG, SGN, 5, s, s.x, s.z, s.r + (s.t === 'basin' ? 30 : 4)); }

// Sampled polyline through control points with a gentle sideways wander. s0/s1 keep the first/last segment straight.
function polyPath(pts, amp, seed, sp, s0, s1) {
  const n = pts.length, dx = [], dz = [];
  const tan = (i) => {
    const a = pts[i - 1] || pts[i], b = pts[i + 1] || pts[i];
    return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
  };
  for (let i = 0; i < n - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(2, Math.ceil(len * 2));
    const lin = (i === 0 && s0) || (i === n - 2 && s1);
    let m1 = tan(i), m2 = tan(i + 1);
    if (!lin) {
      if (i === 1 && s0) { const d = Math.hypot(p1[0] - pts[0][0], p1[1] - pts[0][1]); m1 = [(p1[0] - pts[0][0]) / d * len * 0.6, (p1[1] - pts[0][1]) / d * len * 0.6]; }
      if (i === n - 3 && s1) { const q = pts[n - 1], d = Math.hypot(q[0] - p2[0], q[1] - p2[1]); m2 = [(q[0] - p2[0]) / d * len * 0.6, (q[1] - p2[1]) / d * len * 0.6]; }
      for (const mm of [m1, m2]) { const l = Math.hypot(mm[0], mm[1]); if (l > len) { mm[0] *= len / l; mm[1] *= len / l; } }
    }
    for (let j = 0; j < m; j++) {
      const t = j / m;
      if (lin) { dx.push(lerp(p1[0], p2[0], t)); dz.push(lerp(p1[1], p2[1], t)); continue; }
      const t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      dx.push(a * p1[0] + b * m1[0] + c * p2[0] + d * m2[0]); dz.push(a * p1[1] + b * m1[1] + c * p2[1] + d * m2[1]);
    }
  }
  dx.push(pts[n - 1][0]); dz.push(pts[n - 1][1]);
  const N = dx.length, cum = new Float64Array(N);
  for (let i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(dx[i] - dx[i - 1], dz[i] - dz[i - 1]);
  const L = cum[N - 1];
  const e0 = s0 ? Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : 0, e1 = s1 ? Math.hypot(pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]) : 0;
  const wx = new Float64Array(N), wz = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const s = cum[i], tp = smooth(Math.min(s - e0, L - e1 - s) / 45);
    wx[i] = dx[i]; wz[i] = dz[i];
    if (tp > 0 && amp > 0) {
      const a = Math.max(0, i - 3), b = Math.min(N - 1, i + 3);
      let tx = dx[b] - dx[a], tz = dz[b] - dz[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const off = amp * tp * sn2(s / 75 + seed * 17.3, seed * 9.1, 300);
      wx[i] -= tz * off; wz[i] += tx * off;
    }
  }
  // resample at uniform spacing
  const ox = [wx[0]], oz = [wz[0]];
  let acc = 0;
  for (let i = 1; i < N; i++) {
    let sx = wx[i - 1], sz = wz[i - 1];
    let seg = Math.hypot(wx[i] - sx, wz[i] - sz);
    while (acc + seg >= sp) {
      const t = (sp - acc) / seg;
      sx = lerp(sx, wx[i], t); sz = lerp(sz, wz[i], t);
      ox.push(sx); oz.push(sz);
      seg = Math.hypot(wx[i] - sx, wz[i] - sz); acc = 0;
    }
    acc += seg;
  }
  if (Math.hypot(ox[ox.length - 1] - wx[N - 1], oz[oz.length - 1] - wz[N - 1]) > 0.3) { ox.push(wx[N - 1]); oz.push(wz[N - 1]); }
  return { x: ox, z: oz };
}

// ---- carve paths
let cvX = new Float32Array(0), cvZ = cvX, cvF = cvX, cvP = new Uint8Array(0);
const CVG = new Array(RGN * RGN).fill(null);
function carveLookup(x, z) {
  const c = CVG[(z >> 4) * RGN + (x >> 4)];
  _cI = -1; _cD = 99;
  if (!c) return;
  let best = 1e9, bi = -1;
  for (let j = 0; j < c.length; j++) { const i = c[j], ax = x - cvX[i], az = z - cvZ[i], d2 = ax * ax + az * az; if (d2 < best) { best = d2; bi = i; } }
  _cI = bi; _cD = Math.sqrt(best);
}

// Natural ground: zones + shapes + plateau uplift around canyon/chasm. This is what roads are profiled on.
function ground0(x, z, k, gi) {
  let h = natural(x, z, k);
  _tag = 0;
  const sh = SHG[gi];
  if (sh) for (let j = 0; j < sh.length; j++) {
    const s = sh[j];
    if (s.t === 'basin') continue;
    const ax = x - s.x, az = z - s.z;
    if (ax > s.r || ax < -s.r || az > s.r || az < -s.r) continue;
    if (s.t === 'ridge') { // a mountain spine along one segment, jagged by noise
      const dx = s.bx - s.ax, dz = s.bz - s.az, l2 = dx * dx + dz * dz;
      let t = ((x - s.ax) * dx + (z - s.az) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const d = Math.hypot(x - s.ax - dx * t, z - s.az - dz * t) * (1 + 0.22 * _det);
      if (d < s.R) { const f = Math.pow(smooth(1 - d / s.R), 1.4), tg = lerp(h, s.top + 5 * _det + 6 * Math.max(0, sn2(x / 23, z / 23, 63)), f); if (tg > h) h = tg; }
      continue;
    }
    const d = Math.sqrt(ax * ax + az * az) * (1 + (s.t === 'tiers' ? 0.04 : 0.16) * _det);
    if (d >= s.r) continue;
    const t = 1 - d / s.r;
    let f, tg;
    if (s.t === 'tiers') {
      tg = d < 19 ? s.top : d < 21 ? s.top - 10 * smooth((d - 19) / 2) : d < 37 ? s.top - 10 : d < 39 ? s.top - 10 - 10 * smooth((d - 37) / 2) : s.top - 20 - (d - 39) * 0.45;
      h = d < 40 ? tg : lerp(tg, Math.max(h, tg), smooth((d - 40) / 14)); _tag = 0;
      continue;
    }
    if (s.t === 'peak') f = Math.pow(t, s.pow); else if (s.t === 'mesa') f = smooth(smooth(t * 2.4)); else f = smooth(t * 2.2);
    tg = s.low + (s.top - s.low) * f;
    if (tg > h) { h = tg; if (s.tag) _tag = s.tag; }
  }
  // the cave massif (zone 9)
  if (x > CAVE.x - 135 && x < CAVE.x + 135 && z > CAVE.z - 105 && z < CAVE.z + 105) {
    const e = caveE(x, z);
    if (e < 1) {
      _zone = 9; _m2 = 0; _g5 = 0; _tag = 0;
      const rg = 1 - Math.abs(sn2(x / 48, z / 48, 92));
      h = lerp(h, 43.5 + 7 * rg * rg + 2.2 * _det, smooth((1 - e) / 0.15));
    }
  }
  carveLookup(x, z);
  if (_cI >= 0) { const p = CP[cvP[_cI]]; if (p.up && _cD < p.upR) h += p.up * smooth(1 - _cD / p.upR); }
  return h;
}

// Apply carve paths and basins to a natural height. Sets _lvl (fluid surface), _fl (0 water, 1 lava), _tag.
function carve(x, z, h, gi) {
  const lava = _zone === 7 && !_ocean;
  _lvl = lava ? LAVA_LVL : SEA; _fl = lava ? 1 : 0;
  if (_cI >= 0) {
    const p = CP[cvP[_cI]], fl = cvF[_cI], e = _cD - p.w - 0.7 * _det;
    let t = fl;
    if (e > 0) {
      const s = e * p.slope;
      if (p.type === 'canyon' || p.type === 'chasm') { const q = Math.floor(s / 5); t = fl + q * 5 + Math.min(5, (s - q * 5) * 2.2); }
      else t = fl + s;
    } else if (p.type === 'canyon' && _cD < 1.7 && fl < 21.6) t = 18.6;
    if (t < h) { h = t; if (p.tag) _tag = p.tag; }
    if (p.dry && _cD < p.w + 13) _lvl = 0;
  }
  const sh = SHG[gi];
  if (sh) for (let j = 0; j < sh.length; j++) {
    const s = sh[j];
    if (s.t !== 'basin') continue;
    const ax = x - s.x, az = z - s.z, R = s.r + 30;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az) * (1 + 0.12 * _det);
    if (d < s.r) {
      const q = d / s.r, bowl = s.floor + (s.lvl + 1.2 - s.floor) * q * q * q;
      if (bowl < h) h = bowl;
      if (s.rim) { _lvl = s.lvl; _fl = s.fl; }
    } else if (s.rim) {
      const tg = s.lvl + 1.4 - Math.max(0, d - s.r - 3) * 1.5;
      if (tg > h) h = tg;
    }
  }
  if (_zone === 7 && _tag === TAG_VOLCANO && h > LAVA_LVL + 0.5) h = cinderFlow(x, z, h); // its sea side too: lava runs into the ocean
  return h;
}

// Mount Cinder (v6, docs/WORLD_V6.md 4.1): lava runs down the flanks in six winding streams and the foot of the mountain
// is one sheet of lava (a block of lava over the slope). Kept dry: the sites on the mountain and the passage into the
// Magma Heart. Sets _lvl / _fl for the lava columns and returns the ground under them.
const MG_DOOR = [426.5 + SP_SHIFT.magma[0], 1165.5 + SP_SHIFT.magma[1]];
const CINDER_DRY = [[MG_DOOR[0], MG_DOOR[1], 11], [MG_DOOR[0] - 9, MG_DOOR[1], 7]];
for (const s of SITES) if (s.zone === 7 && Math.hypot(s.x - VOLCANO[0], s.z - VOLCANO[1]) < 90) CINDER_DRY.push([s.x, s.z, s.r + 9]);
function cinderFlow(x, z, h) {
  const dx = x - VOLCANO[0], dz = z - VOLCANO[1], d = Math.sqrt(dx * dx + dz * dz);
  if (d < 15) return h; // the crater rim
  for (const p of CINDER_DRY) { const ax = x - p[0], az = z - p[1]; if (ax * ax + az * az < p[2] * p[2]) return h; }
  const a = Math.atan2(dz, dx), band = Math.cos(a * 6 + 1.1 * sn2(d / 16, a * 2.5, 75) + d * 0.035);
  if (band < 0.15 - 1.4 * smooth((d - 40) / 12)) return h;
  const top = Math.round(h); _lvl = top; _fl = 1;
  return top - 1;
}

function sitePads(x, z, h, gi) {
  const st = STG[gi];
  if (st) for (let j = 0; j < st.length; j++) {
    const s = st[j], ax = x - s.x, az = z - s.z, R = s.r + s.bl;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az);
    if (d < R) h = lerp(h, s.h, 1 - smooth((d - s.r) / s.bl));
  }
  return h;
}

// ---- init: carve samples, site heights, roads
const DIR8 = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [Math.SQRT1_2, -Math.SQRT1_2], nw: [-Math.SQRT1_2, -Math.SQRT1_2], se: [Math.SQRT1_2, Math.SQRT1_2], sw: [-Math.SQRT1_2, Math.SQRT1_2] };
const gidx = (x, z) => (Math.max(0, Math.min(WORLD - 1, z | 0)) >> 5) * SGN + (Math.max(0, Math.min(WORLD - 1, x | 0)) >> 5);
const fluidLevel = (zone) => (zone === 7 ? LAVA_LVL : SEA);
let RX = new Float32Array(0), RZ = RX, RP = RX;
const RGRID = new Array(RGN * RGN).fill(null);
export const ROADS = []; // { a, b, i0, i1 } sample ranges into roadSamples()
export function roadSamples() { return { x: RX, z: RZ, p: RP }; }
// carved path samples (rivers, lava, the Dry Wash canyon, the Glimmer chasm): CP[k].i0..i1 index them, 2 blocks apart
export function carveSamples() { return { x: cvX, z: cvZ, f: cvF, p: cvP }; }

(function initLayout() {
  SHAPES.forEach((s) => { if (!s.auto) addShape(s); });
  for (const r of RIDGES) for (let i = 0; i + 1 < r.pts.length; i++) { // ridges: one shape per segment
    const [ax, az] = r.pts[i], [bx, bz] = r.pts[i + 1], hl = Math.hypot(bx - ax, bz - az) / 2;
    addShape({ t: 'ridge', ax, az, bx, bz, x: (ax + bx) / 2, z: (az + bz) / 2, r: hl + r.r, R: r.r, top: r.top });
  }
  // carve path samples (spacing 2)
  {
    const xs = [], zs = [], fs = [], ps = [];
    CP.forEach((p, pi) => {
      const path = polyPath(p.pts, p.type === 'chasm' || p.type === 'canyon' ? 14 : 11, pi + 3, 2, false, false);
      p.i0 = xs.length;
      for (let i = 0; i < path.x.length; i++) { xs.push(path.x[i]); zs.push(path.z[i]); fs.push(p.floor); ps.push(pi); }
      p.i1 = xs.length;
    });
    cvX = Float32Array.from(xs); cvZ = Float32Array.from(zs); cvF = Float32Array.from(fs); cvP = Uint8Array.from(ps);
    const cells = new Map();
    for (let i = 0; i < cvX.length; i++) {
      const R = CP[cvP[i]].reach, x = cvX[i], z = cvZ[i];
      const x0 = Math.max(0, (x - R) >> 4), x1 = Math.min(RGN - 1, (x + R) >> 4), z0 = Math.max(0, (z - R) >> 4), z1 = Math.min(RGN - 1, (z + R) >> 4);
      for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
        const cx = Math.max(gx * 16, Math.min(x, gx * 16 + 15)), cz = Math.max(gz * 16, Math.min(z, gz * 16 + 15));
        if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > R * R) continue;
        const k = gz * RGN + gx; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(i);
      }
    }
    for (const [k, a] of cells) CVG[k] = Int32Array.from(a);
    // canyon / chasm floors ramp up to the surface at both ends so you can always walk out
    for (const p of CP) if (p.ramp) {
      const n = p.i1 - p.i0;
      const endH = (i) => { const x = Math.round(cvX[i]), z = Math.round(cvZ[i]); return ground0(x, z, 1, gidx(x, z)) + 1; };
      const h0 = endH(p.i0), h1 = endH(p.i1 - 1);
      for (let j = 0; j < n; j++) {
        const d0 = j * 2, d1 = (n - 1 - j) * 2;
        let f = p.floor;
        if (d0 < p.ramp) f = Math.max(f, lerp(h0, p.floor, smooth(d0 / p.ramp)));
        if (d1 < p.ramp) f = Math.max(f, lerp(h1, p.floor, smooth(d1 / p.ramp)));
        cvF[p.i0 + j] = f;
      }
    }
  }
  // auto basin levels (mountain tarn sits just under the natural ground at its centre)
  for (const s of SHAPES) if (s.auto) {
    const g = ground0(s.x, s.z, 1, gidx(s.x, s.z));
    s.lvl = Math.round(g) - 1; s.floor = s.lvl - 5; addShape(s);
  }
  // site heights (sites standing in water get an island under them)
  for (const s of SITES) {
    if (s.noflat) { s.h = SEA; continue; }
    const k = s.onRoad ? KMIN : 1, gi = gidx(s.x, s.z);
    if (s.sea) { // the Sunken Sea (layout.js): on the sea floor, no island; a dome site sits in a hollow so its dome stays under water
      const hf = carve(s.x, s.z, ground0(s.x, s.z, 1, gi), gi);
      if (s.zone === undefined) s.zone = _zone;
      s.h = s.dome ? 3 : Math.max(5, Math.min(12, Math.round(hf))); s.natZone = _zone;
      continue;
    }
    let h = carve(s.x, s.z, ground0(s.x, s.z, k, gi), gi);
    const lv = fluidLevel(_zone);
    if (s.zone === undefined) s.zone = _zone;
    if (h < lv + 2.5 && !s.fixH) {
      addShape({ t: 'isle', x: s.x, z: s.z, r: s.r + (_zone === 7 ? 5 : 16), top: lv + 3.6, low: 9 }); // lava: small islands (the dry 5%)
      h = carve(s.x, s.z, ground0(s.x, s.z, k, gi), gi);
    }
    s.h = s.fixH || Math.max(lv + 3, Math.min(s.maxH || 50, Math.round(h)));
    s.natZone = _zone;
  }
  for (const s of SITES) if (!s.noflat) gridAdd(STG, SGN, 5, s, s.x, s.z, s.r + s.bl + 1);
  buildCaveGrid();
  // roads (diagonal exits start at the rim of the hub instead of its centre)
  const DIR = DIR8;
  const xs = [], zs = [], ps = [];
  EDGES.forEach((e, ei) => {
    const A = SITE_BY[e[0]], Bs = SITE_BY[e[2]];
    if (e[1]) (A.exits || (A.exits = [])).push(e[1]);
    if (e[3]) Bs.entry = e[3];
    const pts = [[A.x, A.z]];
    if (e[1]) { const d = DIR[e[1]]; if (e[1].length > 1) pts[0] = [A.x + d[0] * (A.r - 1), A.z + d[1] * (A.r - 1)]; pts.push([A.x + d[0] * (A.r + 8), A.z + d[1] * (A.r + 8)]); }
    const via = e[4] || ROAD_VIA[e[0] + '>' + e[2]];
    if (via) for (const v of via) pts.push(v);
    if (e[3]) { const d = DIR[e[3]]; pts.push([Bs.x + d[0] * (Bs.r + 8), Bs.z + d[1] * (Bs.r + 8)]); }
    pts.push([Bs.x, Bs.z]);
    const L = Math.hypot(Bs.x - A.x, Bs.z - A.z);
    const path = polyPath(pts, e[4] ? Math.min(10, L / 20) : Math.min(2.5, L / 40), ei + 40, 1, !!e[1], !!e[3]); // baked roads already wind
    const n = path.x.length, Tn = new Float64Array(n), P = new Float64Array(n), pin = new Uint8Array(n), LV = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = Math.round(path.x[i]), z = Math.round(path.z[i]), gi = gidx(x, z);
      let h = ground0(x, z, KMIN, gi);
      const lv = fluidLevel(_zone);
      h = sitePads(x, z, h, gi);
      Tn[i] = Math.max(h, lv + 2); LV[i] = lv;
    }
    // smooth, pin to the hubs at both ends, then limit the slope
    let src = Tn, dst = P;
    const tmp = new Float64Array(n);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - 10); j <= Math.min(n - 1, i + 10); j++) { s += src[j]; c++; } dst[i] = Math.max(s / c, 0); }
      src = dst; dst = tmp;
    }
    if (src !== P) P.set(src);
    for (let i = 0; i < n; i++) {
      P[i] = Math.max(P[i], LV[i] + 2);
      for (const s of [A, Bs]) if (Math.hypot(path.x[i] - s.x, path.z[i] - s.z) <= s.r + 1.5) { P[i] = s.h; pin[i] = 1; }
    }
    for (let i = 1; i < n; i++) if (!pin[i]) P[i] = Math.min(P[i], P[i - 1] + ROAD_SLOPE);
    for (let i = n - 2; i >= 0; i--) if (!pin[i]) P[i] = Math.min(P[i], P[i + 1] + ROAD_SLOPE);
    for (let i = 1; i < n; i++) if (!pin[i]) P[i] = Math.max(P[i], P[i - 1] - ROAD_SLOPE);
    for (let i = n - 2; i >= 0; i--) if (!pin[i]) P[i] = Math.max(P[i], P[i + 1] - ROAD_SLOPE);
    ROADS.push({ a: A, b: Bs, i0: xs.length, i1: xs.length + n });
    for (let i = 0; i < n; i++) { xs.push(path.x[i]); zs.push(path.z[i]); ps.push(P[i]); }
  });
  RX = Float32Array.from(xs); RZ = Float32Array.from(zs); RP = Float32Array.from(ps);
  const cells = new Map(), R = ROAD_K_R + 1;
  for (let i = 0; i < RX.length; i++) {
    const x = RX[i], z = RZ[i];
    const x0 = Math.max(0, (x - R) >> 4), x1 = Math.min(RGN - 1, (x + R) >> 4), z0 = Math.max(0, (z - R) >> 4), z1 = Math.min(RGN - 1, (z + R) >> 4);
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const cx = Math.max(gx * 16, Math.min(x, gx * 16 + 15)), cz = Math.max(gz * 16, Math.min(z, gz * 16 + 15));
      if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > R * R) continue;
      const k = gz * RGN + gx; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(i);
    }
  }
  for (const [k, a] of cells) RGRID[k] = Int32Array.from(a);
})();
export function siteHeight(s) { return s.h; }
// The zone a point was in on the v5 map (1280 x 1280, one Voronoi seed per zone and the old cave massif): saves
// from before world v6 wake at the town of the dimension they were standing in (main.js migrateWorld).
export function zoneV5(x, z) {
  const ax = (x - 300) / 112, az = (z - 300) / 84;
  if (Math.sqrt(ax * ax + az * az) + 0.07 * sn2(x / 38, z / 38, 91) < 1) return 9;
  const wx = x + 38 * sn2(x / 170, z / 170, 11), wz = z + 38 * sn2(x / 170, z / 170, 12);
  let best = 1e9, bi = 0;
  ZONE_C5.forEach((c, i) => { const d = Math.hypot(wx - c[0], wz - c[1]); if (d < best) { best = d; bi = i; } });
  return bi;
}
// natural ground of a column (zones, shapes, rivers, site pads; no roads or city): the road bake profiles on this
export function probeNatural(x, z, out) {
  const gi = gidx(x, z), h0 = ground0(x, z, 1, gi); out.zone = _zone;
  out.h = sitePads(x, z, carve(x, z, h0, gi), gi); out.lvl = _lvl; out.fl = _fl; out.ocean = _ocean; return out;
}

// Column info: h = top solid y, zone, road: 0 none 1 path 2 bridge deck 3 bridge rail (deck = deck block y),
// flat = inside a site, lvl = fluid surface y (0 = dry column), fluid: 0 water 1 lava, rd = distance to the
// nearest road centre line (99 = far), tag = terrain flavour.
export function calcColumn(x, z, out) {
  const qx = x < 0 ? 0 : x >= WORLD ? WORLD - 1 : x, qz = z < 0 ? 0 : z >= WORLD ? WORLD - 1 : z;
  let rd = 99, rp = 0;
  const rc = RGRID[(qz >> 4) * RGN + (qx >> 4)];
  if (rc) {
    let best = 1e9, bi = 0;
    for (let j = 0; j < rc.length; j++) { const i = rc[j], ax = x - RX[i], az = z - RZ[i], d2 = ax * ax + az * az; if (d2 < best) { best = d2; bi = i; } }
    rd = Math.sqrt(best); rp = RP[bi];
  }
  const k = rd >= ROAD_K_R ? 1 : KMIN + (1 - KMIN) * smooth((rd - 4) / (ROAD_K_R - 4));
  const gi = (qz >> 5) * SGN + (qx >> 5);
  const hn = ground0(qx, qz, k, gi);
  let zone = _zone;
  let h = carve(qx, qz, hn, gi);
  let lvl = _lvl, fl = _fl, tag = _tag;
  if (!tag) { if (_m2 > 0.5 && zone === 2) tag = TAG_STRATA; else if (_g5 > 0.5 && zone === 5) tag = TAG_GLACIER; }
  let flat = 0, site = null;
  out.sd = 99; // distance to the centre of the site this column is flat for
  const st = STG[gi];
  if (st) for (let j = 0; j < st.length; j++) {
    const s = st[j], ax = x - s.x, az = z - s.z, R = s.r + s.bl;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az);
    if (d < R) {
      h = lerp(h, s.h, 1 - smooth((d - s.r) / s.bl));
      if (d <= s.r) { flat = 1; site = s; zone = s.zone; h = s.h; out.sd = d; }
    }
  }
  // the walled city: 1 ground, 2 wall/gatehouse (outer and inner wall), 3 moat, 4 castle, 5 bridge over the moat
  let city = 0;
  { const dx = qx - CITY_X, dz = qz - CITY_Z;
    if (dx > -C_R && dx < C_R && dz > -C_R && dz < C_R) {
      const od = octD(dx, dz);
      if (od < C_R) {
        const adx = dx < 0 ? -dx : dx, adz = dz < 0 ? -dz : dz, ap = adx < adz ? adx : adz;
        if (od >= C_MOAT0 && od < C_MOAT1) { city = ap <= 3 ? 5 : 3; h = MOAT_PROF[Math.floor(od) - C_MOAT0]; lvl = MOAT_LVL; fl = 0; }
        else if ((od >= C_WALL0 && od < C_WALL1) || (ap <= 6 && od >= C_WALL0 - 4 && od < C_MOAT0)) city = ap <= 2 ? 1 : 2; // outer wall, gatehouses
        else if ((od >= C_IN0 && od < C_IN1) || (ap <= 6 && od >= C_IN0 - 4 && od < C_IN_GATE)) city = ap <= 2 ? 1 : 2; // inner wall
        else if ((adx <= 16 && adz <= 16) || Math.hypot(adx - 16, adz - 16) < 4.6) city = 4;
        else { const ad = Math.hypot(dx - C_ARENA[0], dz - C_ARENA[1]); city = ad < ARENA_R + 0.5 ? 6 : ad < ARENA_OUT + 0.5 ? 7 : 1; } // 6/7: arena floor / stands
      }
    }
  }
  let road = 0, deck = 0;
  if (flat) { if (rd < ROAD_W && city !== 3 && city !== 5) road = 1; }
  else if (rd < 9 && zone === 7 && fl === 1 && hn < LAVA_LVL + 1.5) { // a basalt causeway across the lava sea (no bridges here)
    if (rd < KERB_W) { h = rp; if (rd < ROAD_W) road = 1; else tag = TAG_KERB; lvl = 0; }
  } else if (rd < 9) {
    const bridge = h < rp - 2.5 && (h < hn - 1.5 || h < lvl + 1);
    if (rd < ROAD_W) { if (bridge) { road = 2; deck = Math.round(rp); } else { h = rp; road = 1; } }
    else if (bridge) { if (rd < RAIL_W) { road = 3; deck = Math.round(rp); } }
    else h = lerp(rp, h, smooth((rd - ROAD_W) / (9 - ROAD_W)));
    if (zone === 7 && rd < KERB_W && lvl > LAVA_LVL) lvl = 0; // no lava stream over a road up Mount Cinder
  }
  // caves: cf/cc = floor and ceiling y of the cavern under this column (0 = solid rock), cw = cave water level
  let cf = 0, cc = 0, cw = 0, ck = 0;
  if (qx >= CGX && qx < CGX + CGW && qz >= CGZ && qz < CGZ + CGD) {
    const gi2 = (qx - CGX) + (qz - CGZ) * CGW;
    if (CF[gi2] && !flat) {
      cf = CF[gi2]; cc = CC[gi2]; cw = CWL[gi2]; ck = CK[gi2];
      if ((ck & CK_MOUTH) && h <= cc + 2.5) { h = cf; cf = 0; cc = 0; ck |= CK_TRENCH; road = 0; } // open cutting at a cave mouth
      else if (h < cc + 4) h = cc + 4; // always a solid roof
    }
  }
  h = Math.round(h);
  h = h < 1 ? 1 : h > WH - 3 ? WH - 3 : h;
  out.cf = cf; out.cc = cc; out.cw = cw; out.ck = ck;
  out.h = h; out.zone = zone; out.road = road; out.flat = flat; out.site = site; out.deck = deck;
  out.lvl = h < lvl ? lvl : 0; out.fluid = fl; out.rd = rd; out.tag = tag; out.city = city;
  return out;
}
const ROAD_TOP = [B.PATH, B.PATH, B.CLAY_ORANGE, B.PATH, B.COBBLE, B.PATH, B.MARBLE, B.BRICK, B.OBSIDIAN, B.COBBLE];
const DECK = [B.PLANKS, B.PLANKS, B.PLANKS, B.PLANKS, B.COBBLE, B.DARKPLANK, B.MARBLE, B.BRICK, B.OBSIDIAN, B.COBBLE];
const RAIL = [B.FENCE, B.FENCE, B.FENCE, B.FENCE, B.BRICK, B.FENCE, B.CRYS_PINK, B.BASALT, B.VOID, B.BRICK];
const PILLAR = [B.LOG, B.LOG, B.LOG, B.LOG, B.BRICK, B.LOG, B.MARBLE, B.BASALT, B.VOID, B.BRICK];
const CAVE_ORE = [B.ORE_COPPER, B.ORE_IRON, B.ORE_SILVER, B.ORE_GOLD];
const STRATA = [B.CLAY_RED, B.CLAY_RED, B.SANDSTONE, B.CLAY_ORANGE, B.CLAY_ORANGE, B.SANDSTONE, B.CLAY_RED, B.SANDSTONE];

export { CAVE_ORE, DECK, DIR8, PILLAR, RAIL, ROAD_TOP, RP, RX, RZ, STG, STRATA, gidx };
