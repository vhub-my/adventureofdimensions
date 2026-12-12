#!/usr/bin/env node
// Bakes the parts of the v6 world layout that are too slow to compute on a phone into js/world/baked.js:
//   1. the zone grid: one cell per 4 x 4 blocks (500 x 500), zone id + land bit, from the land field (site discs,
//      extra anchors, isles, bays, noise) and the weighted zone seeds with border rivers / ridges (docs/WORLD_V6.md 1.3)
//   2. the roads: A* over the real height field (js/world/terrain.js) for every edge of EDGES, simplified to control
//      points; js/world/terrain.js turns them into road samples at load exactly as before (docs/WORLD_V6.md 1.5)
//   node tools/worldbake.mjs           bake both (about a minute)
//   node tools/worldbake.mjs --check   exit 1 if js/world/baked.js is stale (the inputs changed since the bake)
// The bake is deterministic. Re-run it after any change to js/world/layout.js, terrain.js, caves.js or this file.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(root + '/js/vendor/three.module.min.js').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return n(s, c); }`));
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };

const args = new Set(process.argv.slice(2));
const OUT = root + '/js/world/baked.js';
const sigOf = () => createHash('sha1').update(['js/world/layout.js', 'js/world/terrain.js', 'js/world/caves.js', 'js/world/util.js', 'tools/worldbake.mjs'].map((f) => readFileSync(root + '/' + f, 'utf8')).join('\n')).digest('hex').slice(0, 16);
const current = () => { if (!existsSync(OUT)) return null; const m = /sig: '([0-9a-f]+)'/.exec(readFileSync(OUT, 'utf8')); return m ? m[1] : null; };

if (args.has('--check')) {
  const ok = current() === sigOf();
  console.log(ok ? 'baked.js is up to date' : 'js/world/baked.js is stale: run node tools/worldbake.mjs');
  process.exit(ok ? 0 : 1);
}

const L = await import(pathToFileURL(root + '/js/world/layout.js').href);
const U = await import(pathToFileURL(root + '/js/world/util.js').href);
const { WORLD, SITES, SITE_BY } = L, { sn, sn2, smooth } = U;
const RES = 4, N = WORLD / RES;

// ---------------------------------------------------------------- stage 2 (child process): roads
if (args.has('--roads')) {
  const T = await import(pathToFileURL(root + '/js/world/terrain.js').href);
  const C = await import(pathToFileURL(root + '/js/world/caves.js').href);
  const t0 = Date.now(), o = {};
  const H = new Float32Array(N * N), WET = new Uint8Array(N * N), NOGO = new Uint8Array(N * N), PAD = new Int16Array(N * N).fill(-1);
  const idx = (i, j) => j * N + i, cx = (i) => i * RES + RES / 2;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = cx(i), z = cx(j), k = idx(i, j);
    T.probeNatural(x, z, o);
    H[k] = o.h; WET[k] = o.lvl > o.h ? 1 + o.fl : 0;
    if (L.octD(x - L.CITY_X, z - L.CITY_Z) < L.C_R + 9) NOGO[k] = 1;
    if (C.caveE(x, z) < 0.97) NOGO[k] = 1;
  }
  SITES.forEach((s, si) => { if (s.kind === 'village' || s.noflat) return; const R = s.r + 5; for (let j = Math.max(0, Math.floor((s.z - R) / RES)); j <= Math.min(N - 1, (s.z + R) / RES); j++) for (let i = Math.max(0, Math.floor((s.x - R) / RES)); i <= Math.min(N - 1, (s.x + R) / RES); i++) if (Math.hypot(cx(i) - s.x, cx(j) - s.z) < R) PAD[idx(i, j)] = si; });
  console.log(`heights ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  const DIR = T.DIR8;
  // the same end points initLayout uses: [A, exit point, ..., entry point, B]
  const ends = (e) => {
    const A = SITE_BY[e[0]], B = SITE_BY[e[2]];
    const a = e[1] ? [A.x + DIR[e[1]][0] * (A.r + 8), A.z + DIR[e[1]][1] * (A.r + 8)] : [A.x, A.z];
    const b = e[3] ? [B.x + DIR[e[3]][0] * (B.r + 8), B.z + DIR[e[3]][1] * (B.r + 8)] : [B.x, B.z];
    return { A, B, a, b };
  };
  function segD(px, pz, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1; let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t); }
  const dp = (P0, eps) => { if (P0.length < 3) return P0; let md = 0, mi = 0; const A = P0[0], B = P0[P0.length - 1]; for (let i = 1; i < P0.length - 1; i++) { const d = segD(P0[i][0], P0[i][1], A, B); if (d > md) { md = d; mi = i; } } return md > eps ? [...dp(P0.slice(0, mi + 1), eps).slice(0, -1), ...dp(P0.slice(mi), eps)] : [A, B]; };
  const g = new Float32Array(N * N), from = new Int32Array(N * N), closed = new Uint8Array(N * N);
  function astar(a, b, A, B) {
    const cl = (v) => Math.max(0, Math.min(N - 1, Math.floor(v / RES)));
    const si = cl(a[0]), sj = cl(a[1]), ti = cl(b[0]), tj = cl(b[1]), M = 90;
    const bi0 = Math.max(0, Math.min(si, ti) - M), bi1 = Math.min(N - 1, Math.max(si, ti) + M), bj0 = Math.max(0, Math.min(sj, tj) - M), bj1 = Math.min(N - 1, Math.max(sj, tj) + M);
    for (let j = bj0; j <= bj1; j++) { g.fill(Infinity, idx(bi0, j), idx(bi1, j) + 1); from.fill(-1, idx(bi0, j), idx(bi1, j) + 1); closed.fill(0, idx(bi0, j), idx(bi1, j) + 1); }
    const heap = [];
    const push = (k, f) => { heap.push([f, k]); let n = heap.length - 1; while (n) { const p = (n - 1) >> 1; if (heap[p][0] <= heap[n][0]) break; [heap[p], heap[n]] = [heap[n], heap[p]]; n = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let n = 0; for (;;) { const l = 2 * n + 1, r = l + 1; let m = n; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === n) break; [heap[m], heap[n]] = [heap[n], heap[m]]; n = m; } } return top; };
    const s = idx(si, sj), t = idx(ti, tj); g[s] = 0; push(s, 0);
    const own = new Set([SITES.indexOf(A), SITES.indexOf(B)]);
    const near = (i, j) => Math.hypot(i - si, j - sj) < 5 || Math.hypot(i - ti, j - tj) < 5;
    while (heap.length) {
      const [, k] = pop(); if (closed[k]) continue; closed[k] = 1; if (k === t) break;
      const i = k % N, j = (k / N) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (ii < bi0 || jj < bj0 || ii > bi1 || jj > bj1) continue;
        const q = idx(ii, jj); if (closed[q]) continue;
        let c;
        if (NOGO[q] && !near(ii, jj)) continue;
        const dh = Math.abs(H[q] - H[k]);
        c = 1 + dh * 0.9 + (dh > 3 ? 6 : 0);
        if (WET[q]) c += WET[q] === 2 ? 9 : 5; // bridge over water, deck over lava
        if (H[q] > 48) c += (H[q] - 48) * 0.6;
        if (PAD[q] >= 0 && !own.has(PAD[q])) c += 25; // keep off other sites
        const ng = g[k] + c * (di && dj ? 1.414 : 1);
        if (ng < g[q]) { g[q] = ng; from[q] = k; push(q, ng + Math.hypot(ii - ti, jj - tj)); }
      }
    }
    if (from[t] < 0) return null;
    const pts = []; for (let k = t; k >= 0; k = from[k]) pts.push([cx(k % N), cx((k / N) | 0)]);
    pts.reverse(); pts[0] = a.slice(); pts[pts.length - 1] = b.slice();
    return dp(pts, 3.5);
  }
  const via = {}; let fails = 0, total = 0;
  for (const e of L.EDGES) {
    if (e.fixed) continue;
    const { A, B, a, b } = ends(e);
    const p = astar(a, b, A, B);
    if (!p) { fails++; console.log('no path', e[0], '->', e[2]); continue; }
    const mid = p.slice(1, -1).map((q) => [Math.round(q[0]), Math.round(q[1])]);
    via[e[0] + '>' + e[2]] = mid;
    let len = 0; for (let i = 1; i < p.length; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); total += len;
  }
  console.log(`roads: ${Object.keys(via).length} baked, ${fails} failed, ${(total / 1000).toFixed(1)} km, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  process.stdout.write('\n@@ROADS' + JSON.stringify(via) + '\n');
  process.exit(0);
}

// ---------------------------------------------------------------- stage 1: zone grid + land
const t0 = Date.now();
const { LAND_R, LAND_EXTRA, ISLES, BAYS, SEED_W, SEEDS_EXTRA, RIVERS, RIDGES, BORDER_PEN } = L;
const anchors = [];
for (const s of SITES) if (s.zone !== 3 && s.zone !== 8 && LAND_R[s.kind]) anchors.push([s.x, s.z, LAND_R[s.kind]]);
for (const a of [...LAND_EXTRA, ...ISLES]) anchors.push(a);
function landField(x, z) {
  const wx = x + 50 * sn2(x / 220, z / 220, 11), wz = z + 50 * sn2(x / 220, z / 220, 12);
  let v = -1;
  for (const a of anchors) { const dx = wx - a[0], dz = wz - a[1]; if (dx > a[2] || dx < -a[2] || dz > a[2] || dz < -a[2]) continue; v = Math.max(v, 1 - Math.sqrt(dx * dx + dz * dz) / a[2]); }
  for (const b of BAYS) v = Math.min(v, Math.hypot(wx - b[0], wz - b[1]) / b[2] - 1);
  v += 0.15 * sn(x / 120, z / 120, 14) + 0.045 * sn(x / 36, z / 36, 15);
  const edge = Math.min(x, z, WORLD - 1 - x, WORLD - 1 - z);
  if (edge < 80) v = Math.min(v, (edge - 80) / 120);
  return v;
}
const seeds = [];
for (const s of SITES) if (s.zone !== undefined && s.zone !== 9 && SEED_W[s.kind] !== undefined) seeds.push([s.zone, s.x, s.z, SEED_W[s.kind]]);
for (const s of SEEDS_EXTRA) seeds.push(s);
const claims = SITES.filter((s) => s.zone !== undefined && s.zone !== 9 && s.kind !== 'node' && s.kind !== 'mouth');
const BORDERS = [...RIVERS.filter((r) => r.border).map((r) => r.pts), ...RIDGES.map((r) => r.pts)];
function segX(ax, az, bx, bz, cx, cz, dx, dz) { const d1 = (bx - ax) * (cz - az) - (bz - az) * (cx - ax), d2 = (bx - ax) * (dz - az) - (bz - az) * (dx - ax), d3 = (dx - cx) * (az - cz) - (dz - cz) * (ax - cx), d4 = (dx - cx) * (bz - cz) - (dz - cz) * (bx - cx); return d1 * d2 < 0 && d3 * d4 < 0; }
function crosses(x, z, sx, sz) { for (const P of BORDERS) for (let i = 0; i + 1 < P.length; i++) if (segX(x, z, sx, sz, P[i][0], P[i][1], P[i + 1][0], P[i + 1][1])) return true; return false; }
function zoneAt(x, z) {
  let cb = 1e9, cz = -1; // site claims: a site's own surroundings always belong to its zone
  for (const s of claims) { const d = Math.hypot(x - s.x, z - s.z) - s.r - 34; if (d < 0 && d < cb) { cb = d; cz = s.zone; } }
  if (cz >= 0) return cz;
  const wx = x + 120 * sn2(x / 260, z / 260, 21) + 30 * sn2(x / 70, z / 70, 23), wz = z + 120 * sn2(x / 260, z / 260, 22) + 30 * sn2(x / 70, z / 70, 24);
  let best = 1e9, bz = 0;
  for (const s of seeds) {
    let d = Math.hypot(wx - s[1], wz - s[2]) - s[3];
    if (d - BORDER_PEN > best) continue;
    if (s[0] !== 8 && crosses(x, z, s[1], s[2])) d += BORDER_PEN;
    if (d < best) { best = d; bz = s[0]; }
  }
  return bz;
}
const G = new Uint8Array(N * N);
for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
  const x = i * RES + RES / 2, z = j * RES + RES / 2;
  G[j * N + i] = zoneAt(x, z) | (landField(x, z) > 0 ? 16 : 0);
}
// run-length code: pairs (value, run - 1), run <= 256
const bytes = [];
for (let k = 0; k < G.length;) { let n = 1; while (k + n < G.length && G[k + n] === G[k] && n < 256) n++; bytes.push(G[k], n - 1); k += n; }
const zoneB64 = Buffer.from(bytes).toString('base64');
console.log(`zone grid ${N} x ${N}: ${bytes.length / 2} runs, ${(zoneB64.length / 1024).toFixed(1)} KB, ${((Date.now() - t0) / 1000).toFixed(1)} s`);
const write = (roads) => writeFileSync(OUT, `// Generated by tools/worldbake.mjs: do not edit by hand (re-run the tool after changing the layout).
// ZONES_RLE: the ${N} x ${N} zone grid (one cell per ${RES} x ${RES} blocks), run-length coded pairs (zone | 16 if land, run - 1), base64.
// ROAD_VIA: A* control points of every road in EDGES ('from>to': [[x, z], ...]), see js/world/terrain.js initLayout.
export const BAKE = { sig: '${sigOf()}', res: ${RES}, n: ${N} };
export const ZONES_RLE = '${zoneB64}';
export const ROAD_VIA = ${JSON.stringify(roads)};
`);
let oldRoads = {};
try { const m = /ROAD_VIA = (\{.*\});/s.exec(readFileSync(OUT, 'utf8')); if (m) oldRoads = JSON.parse(m[1]); } catch (e) { oldRoads = {}; }
write(oldRoads);
if (args.has('--zones')) process.exit(0);
// stage 2 in a fresh process, so terrain.js loads the zone grid just written
const res = execFileSync(process.execPath, [fileURLToPath(import.meta.url), '--roads'], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'inherit'] });
const m = /@@ROADS(.*)/.exec(res);
process.stdout.write(res.replace(/@@ROADS.*\n?/, ''));
if (!m) { console.log('road stage failed'); process.exit(1); }
write(JSON.parse(m[1]));
console.log(`wrote ${path.relative(root, OUT)} (${(readFileSync(OUT).length / 1024).toFixed(1)} KB)`);
