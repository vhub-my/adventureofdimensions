#!/usr/bin/env node
// Forest navigation check (docs/WORLD_V6.md 2.1): can a hero and the camera move through the Woods?
//   node tools/navcheck.mjs            report only (world v6 phase 1 keeps today's forest)
//   node tools/navcheck.mjs --strict   exit 1 when the phase 2 forest rules are broken:
//     - no leaf block 1 to 6 blocks above the ground (the camera sits ~4.5 up, so leaves would yank it in)
//     - at most one tree per 9 x 9 cell (a tree = a connected group of trunk columns: a 2 x 2 redwood, a giant
//       tree with its roots or a fallen log is one)
//     - every Woods clearing has a trail to a road (or lies next to one)
// It samples 2,000 random land columns (--n N, --seed S to change) of the Woods (dimension 1) of the real generated world. Columns inside a site
// (towns, arenas, lairs, shrines: their builders place their own trees and walls) are not counted.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(root + '/js/vendor/three.module.min.js').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return n(s, c); }`));
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };

const strict = process.argv.includes('--strict');
const W = await import(pathToFileURL(root + '/js/world.js').href);
const { B, WORLD, WH } = W;
const world = new W.World({ add() {}, remove() {} });
const LEAFY = new Set([B.LEAVES, B.SPRUCE, B.SNOWLEAF, B.LEAVES_GOLD, B.LEAVES_DARK, B.PALMLEAF].filter((v) => v !== undefined));
const TRUNK = new Set([B.LOG, B.WHITELOG, B.DEADWOOD].filter((v) => v !== undefined));
const flat = (x, z) => { const c = world.colCache(x >> 4, z >> 4); return c.flat[(x & 15) + (z & 15) * 16] === 1; };
const ground = (x, z) => { for (let y = WH - 2; y > 0; y--) { const b = world.get(x, y, z); if (b !== B.AIR && b !== B.WATER && !LEAFY.has(b) && !TRUNK.has(b) && world.solid(x, y, z)) return y; } return -1; };

const argv = process.argv, opt = (k, d) => { const i = argv.indexOf(k); return i > 0 ? +argv[i + 1] : d; };
let seed = opt('--seed', 12345); const N = opt('--n', 2000), rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
let n = 0, low = 0, tries = 0; const cells = new Map();
while (n < N && tries < 200 * N) {
  tries++;
  const x = Math.floor(rnd() * WORLD), z = Math.floor(rnd() * WORLD);
  if (world.zoneAt(x, z) !== 1 || flat(x, z)) continue;
  const g = ground(x, z); if (g < 0 || world.get(x, g + 1, z) === B.WATER) continue;
  n++;
  let leaf = false; for (let y = g + 1; y <= g + 6; y++) if (LEAFY.has(world.get(x, y, z))) leaf = true;
  if (leaf) { low++; if (process.argv.includes('--verbose')) console.log('  leaves low at', x, z, 'ground', g); }
  // trunks in this column's 9 x 9 cell (each cell scanned once)
  const ck = Math.floor(x / 9) + ',' + Math.floor(z / 9);
  if (!cells.has(ck)) {
    const x0 = Math.floor(x / 9) * 9, z0 = Math.floor(z / 9) * 9, tr = new Uint8Array(81);
    for (let zz = z0; zz < z0 + 9; zz++) for (let xx = x0; xx < x0 + 9; xx++) { const gg = ground(xx, zz); if (!flat(xx, zz) && gg > 0 && TRUNK.has(world.get(xx, gg + 1, zz))) tr[(xx - x0) + (zz - z0) * 9] = 1; }
    let t = 0; // connected groups (8 neighbours)
    for (let i = 0; i < 81; i++) if (tr[i] === 1) {
      t++; const st = [i]; tr[i] = 2;
      while (st.length) { const j = st.pop(), jx = j % 9, jz = (j / 9) | 0; for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const X = jx + dx, Z = jz + dz; if (X >= 0 && Z >= 0 && X < 9 && Z < 9 && tr[X + Z * 9] === 1) { tr[X + Z * 9] = 2; st.push(X + Z * 9); } } }
    }
    cells.set(ck, t);
    if (t > 1 && process.argv.includes('--verbose')) console.log('  cell', x0, z0, 'trees', t);
  }
}
const crowded = [...cells.values()].filter((t) => t > 1).length;
// clearings: each has a trail (dirt, planks over streams) from its rim to a road
const F = await import(pathToFileURL(root + '/js/world/flora.js').href);
const cl = F.clearingsNear(0, 0, WORLD - 1, WORLD - 1);
const top = (x, z) => { const c = world.colCache(x >> 4, z >> 4), i = (x & 15) + (z & 15) * 16; return { h: c.lvl[i] || c.h[i], road: c.road[i], flat: c.flat[i] }; };
const lost = cl.filter((c) => {
  if (!(c.len > 0)) return true;
  const L = Math.hypot(c.tx - c.x, c.tz - c.z), ux = (c.tx - c.x) / L, uz = (c.tz - c.z) / L;
  for (let d = c.r + 1; d <= L; d++) {
    const x = Math.round(c.x + ux * d), z = Math.round(c.z + uz * d), t = top(x, z);
    if (cl.some((o) => Math.hypot(x - o.x, z - o.z) < o.r)) continue; // crossing another clearing (open grass)
    if (t.road || t.flat) return false; // reached the road (or a site on it)
    if (world.get(x, t.h, z) !== B.PATH && world.get(x, t.h, z) !== B.PLANKS) { if (process.argv.includes('--verbose')) console.log('  trail broken at', x, z, 'clearing', c.x, c.z); return true; }
  }
  return false;
});
console.log(`Woods: ${cl.length} clearings, ${cl.length - lost.length} with a trail to a road (trails ${Math.round(cl.reduce((a, c) => a + c.len, 0))} blocks)`);
console.log(`Woods: ${n} land columns sampled; ${low} (${(100 * low / Math.max(1, n)).toFixed(1)}%) have leaves 1-6 blocks above the ground`);
console.log(`Woods: ${cells.size} 9x9 cells scanned; ${crowded} (${(100 * crowded / Math.max(1, cells.size)).toFixed(1)}%) hold more than one trunk`);
const bad = low > 0 || crowded > 0 || lost.length > 0;
if (strict && bad) { console.log('FAIL: the forest rules of docs/WORLD_V6.md 2.1 are not met'); process.exit(1); }
console.log(bad ? 'report only (phase 2 makes these zero; run with --strict to enforce)' : 'ok');
