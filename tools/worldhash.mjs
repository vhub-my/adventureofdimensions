#!/usr/bin/env node
// Fingerprint of the generated world, used to prove a refactor of js/world.js (and js/world/*) changes nothing.
//   node tools/worldhash.mjs            every chunk of the map + tables + meshes of a few chunks (~4 s)
//   node tools/worldhash.mjs --fast     chunks around every site, the special areas and a coarse grid (~2 s)
//   node tools/worldhash.mjs --verbose  also print one hash per part, to find what changed
// Prints a summary and a final "world <hash>" line (baseline and module map: docs/WORLD_V6.md section 14).
// Same loader as tools/questcheck.mjs (three.js mapped to js/vendor, canvas calls of the texture atlas stubbed),
// so it hashes exactly what the browser generates.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(root + '/js/vendor/three.module.min.js').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return n(s, c); }`));
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };

const args = new Set(process.argv.slice(2));
const FAST = args.has('--fast'), VERBOSE = args.has('--verbose');
const t0 = Date.now();
const W = await import(pathToFileURL(root + '/js/world.js').href);
const tLoad = Date.now() - t0;
const world = new W.World({ add() {}, remove() {} });
const tInit = Date.now() - t0;

const parts = [];
const all = createHash('sha256');
function part(name, feed) {
  const h = createHash('sha256');
  feed((v) => h.update(typeof v === 'string' ? v : Buffer.from(v.buffer, v.byteOffset, v.byteLength)));
  const d = h.digest('hex').slice(0, 16);
  all.update(name + ':' + d + '\n');
  parts.push([name, d]);
}
// stable JSON: sorted keys, functions by source, shared objects written once and then by path
function stable(v) {
  const seen = new Map();
  const walk = (x, p) => {
    if (x === null || typeof x !== 'object') return typeof x === 'function' ? 'fn:' + x.toString() : typeof x === 'number' && !Number.isFinite(x) ? String(x) : x;
    if (seen.has(x)) return { $ref: seen.get(x) };
    seen.set(x, p);
    if (ArrayBuffer.isView(x)) return { $ta: x.constructor.name, v: Array.from(x) };
    if (x instanceof Map) return { $map: [...x].map(([k, y], i) => [walk(k, p + '.k' + i), walk(y, p + '.v' + i)]) };
    if (x instanceof Set) return { $set: [...x].map((y, i) => walk(y, p + '.' + i)) };
    if (Array.isArray(x)) return x.map((y, i) => walk(y, p + '.' + i));
    const o = {};
    for (const k of Object.keys(x).sort()) o[k] = walk(x[k], p + '.' + k);
    return o;
  };
  return JSON.stringify(walk(v, '$'));
}

// ---- 1. exported constants and tables
const exportNames = Object.keys(W).sort();
part('exports', (u) => u(exportNames.join(',')));
for (const k of exportNames) {
  if (k === 'World') continue;
  const v = W[k];
  if (typeof v === 'function') part('fn:' + k, (u) => u(v.toString().length + ''));
  else part('tbl:' + k, (u) => u(stable(v)));
}
part('roadSamples', (u) => { const r = W.roadSamples(); u(r.x); u(r.z); u(r.p); });
part('siteHeight', (u) => u(W.SITES.map(W.siteHeight).join(',')));
part('blockIconUV', (u) => u(stable(W.BLOCKS.map((b, i) => W.blockIconUV(i)))));
part('cityHas', (u) => { const a = new Uint8Array(W.WORLD / 4 * W.WORLD / 4); let n = 0; for (let z = 0; z < W.WORLD; z += 4) for (let x = 0; x < W.WORLD; x += 4) a[n++] = W.cityHas(x + 0.3, z + 0.7) ? 1 : 0; u(a); });
part('mapColor+calcColumn', (u) => {
  const o = {}, step = FAST ? 8 : 2, out = [];
  for (let z = 0; z < W.WORLD; z += step) {
    out.length = 0;
    for (let x = (z * 7) % step; x < W.WORLD; x += step) {
      W.calcColumn(x, z, o);
      out.push(o.h, o.zone, o.road, o.flat, o.deck, o.lvl, o.fluid, Math.round(o.rd * 1000), o.tag, o.city, o.cf, o.cc, o.cw, o.ck, Math.round(o.sd * 1000), o.site ? o.site.name : '-', W.mapColor(o).join('.'));
    }
    u(out.join(','));
  }
});
// ---- 2. the world instance after buildStructures (npc spots, waystones, chests, stashes, rest spots ...)
const inst = {};
for (const k of Object.keys(world).sort()) {
  if (['scene', 'chunks', 'cols', 'texture', 'matSolid', 'matWater', 'lightU', 'megaCache', 'structGrid', 'queue'].includes(k)) continue;
  inst[k] = world[k];
}
for (const k of Object.keys(inst)) part('world.' + k, (u) => u(stable(inst[k])));
part('world.structGrid', (u) => u(stable([...world.structGrid].map(([k, a]) => [k, a.map((s) => world.structures.indexOf(s))]))));
part('world.proto', (u) => u(Object.getOwnPropertyNames(W.World.prototype).sort().join(',')));

// ---- 3. generated blocks
const NCH = W.WORLD / 16, want = new Set();
const addC = (cx, cz) => { if (cx >= 0 && cz >= 0 && cx < NCH && cz < NCH) want.add(cx * 4096 + cz); };
if (FAST) {
  for (const s of W.SITES) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) addC((s.x >> 4) + dx, (s.z >> 4) + dz);
  for (const z of W.ZONES) for (const k of ['campSite', 'altarSite', 'postSite']) if (z[k]) addC(z[k].x >> 4, z[k].z >> 4);
  for (const [x, z] of [[600, 1232], [716, 1228], [660, 1230], [646, 392], [699, 338], [1220, 1220], [360, 1165], [424, 1165], [300, 300], [356, 304], [290, 294], [296, 247], [312, 347]]) for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) addC((x >> 4) + dx, (z >> 4) + dz);
  for (let cz = 0; cz < NCH; cz += 5) for (let cx = 0; cx < NCH; cx += 5) addC(cx, cz);
} else for (let cz = 0; cz < NCH; cz++) for (let cx = 0; cx < NCH; cx++) addC(cx, cz);
const keys = [...want].sort((a, b) => a - b);
const t1 = Date.now();
part('chunks(' + keys.length + ')', (u) => {
  for (const k of keys) {
    const cx = Math.floor(k / 4096), cz = k % 4096;
    u(world.genChunk(cx, cz));
    if (world.cols.size > 1400) world.cols.clear();
  }
});
const tChunks = Date.now() - t1;
// per-zone chunk counts (sanity: every zone is in the sample)
const zc = new Array(10).fill(0);
for (const k of keys) { const cx = Math.floor(k / 4096), cz = k % 4096; zc[world.zoneAt(cx * 16 + 8, cz * 16 + 8)]++; }

// ---- 4. meshes and baked light of a few chunks (city, a town, caves, sea, lava, the abyss)
const t2 = Date.now();
part('meshes', (u) => {
  for (const [x, z] of [[640, 680], [904, 680], [356, 304], [660, 1040], [304, 1012], [600, 1232], [360, 1165], [1220, 1220]]) {
    const c = world.chunk(x >> 4, z >> 4);
    world.buildMesh(c);
    for (const m of [c.mesh, c.water]) {
      if (!m) { u('none'); continue; }
      const g = m.geometry;
      for (const n of Object.keys(g.attributes).sort()) { u(n); u(g.attributes[n].array); }
      if (g.index) u(g.index.array);
    }
    if (c.light) u(c.light);
    u(stable(world.lightAt(x + 0.5, 30, z + 0.5)));
  }
});
const tMesh = Date.now() - t2;

if (VERBOSE) for (const [n, d] of parts) console.log(d, n);
console.log(`parts ${parts.length}, chunks ${keys.length} (per zone ${zc.join('/')})`);
console.log(`time: load ${tLoad} ms, World() ${tInit - tLoad} ms, chunks ${tChunks} ms (${(tChunks / keys.length).toFixed(2)} ms each), meshes ${tMesh} ms`);
console.log('world ' + all.digest('hex'));
