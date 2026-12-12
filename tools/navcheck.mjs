#!/usr/bin/env node
// Forest navigation check (docs/WORLD_V6.md 2.1): can a hero and the camera move through the Woods?
//   node tools/navcheck.mjs            report only (world v6 phase 1 keeps today's forest)
//   node tools/navcheck.mjs --strict   exit 1 when the phase 2 forest rules are broken:
//     - no leaf block 1 to 6 blocks above the ground (the camera sits ~4.5 up, so leaves would yank it in)
//     - at most one trunk per 9 x 9 cell
// It samples 2,000 random land columns of the Woods (dimension 1) of the real generated world.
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
const ground = (x, z) => { for (let y = WH - 2; y > 0; y--) { const b = world.get(x, y, z); if (b !== B.AIR && b !== B.WATER && !LEAFY.has(b) && !TRUNK.has(b) && world.solid(x, y, z)) return y; } return -1; };

let seed = 12345; const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
let n = 0, low = 0, tries = 0; const cells = new Map();
while (n < 2000 && tries < 400000) {
  tries++;
  const x = Math.floor(rnd() * WORLD), z = Math.floor(rnd() * WORLD);
  if (world.zoneAt(x, z) !== 1) continue;
  const g = ground(x, z); if (g < 0 || world.get(x, g + 1, z) === B.WATER) continue;
  n++;
  let leaf = false; for (let y = g + 1; y <= g + 6; y++) if (LEAFY.has(world.get(x, y, z))) leaf = true;
  if (leaf) low++;
  // trunks in this column's 9 x 9 cell (each cell scanned once)
  const ck = Math.floor(x / 9) + ',' + Math.floor(z / 9);
  if (!cells.has(ck)) {
    let t = 0; const x0 = Math.floor(x / 9) * 9, z0 = Math.floor(z / 9) * 9;
    for (let zz = z0; zz < z0 + 9; zz++) for (let xx = x0; xx < x0 + 9; xx++) { const gg = ground(xx, zz); if (gg > 0 && TRUNK.has(world.get(xx, gg + 1, zz))) t++; }
    cells.set(ck, t);
  }
}
const crowded = [...cells.values()].filter((t) => t > 1).length;
console.log(`Woods: ${n} land columns sampled; ${low} (${(100 * low / Math.max(1, n)).toFixed(1)}%) have leaves 1-6 blocks above the ground`);
console.log(`Woods: ${cells.size} 9x9 cells scanned; ${crowded} (${(100 * crowded / Math.max(1, cells.size)).toFixed(1)}%) hold more than one trunk`);
const bad = low > 0 || crowded > 0;
if (strict && bad) { console.log('FAIL: the forest rules of docs/WORLD_V6.md 2.1 are not met'); process.exit(1); }
console.log(bad ? 'report only (phase 2 makes these zero; run with --strict to enforce)' : 'ok');
