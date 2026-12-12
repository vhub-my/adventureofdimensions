#!/usr/bin/env node
// Check of the Lava dimension (docs/WORLD_V6.md 4 and 20): the eruption debris schedule of js/hazards/eruption.js and
// how much of the dimension is lava.
//   node tools/eruptcheck.mjs            replay one hour of ticks over the whole dimension + the lava coverage (~10 s)
//   node tools/eruptcheck.mjs --hours 3  replay longer
// Debris rules checked on every rock of the replay: inside the Lava dimension's surface (not the sea, not a site),
// never inside a safe circle (towns + 12, outposts, the Caldera, dens, waystones, the Magma Heart door ...), never two
// rocks closer than 4 blocks in one tick, warning 2.5 s, the same rocks whatever part of the map a client looks at,
// the first-visit grace is a subset; and the rate band (rocks within 20 blocks of a hero standing in the open field,
// normal time and surges). Coverage: the share of lava in the open field (outside the town, the site islands and the
// causeways) must be at least 95%; the zone totals are printed. Exit code 1 when a check fails.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(root + '/js/vendor/three.module.min.js').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return n(s, c); }`));
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };

const argv = process.argv.slice(2), hours = +(argv[argv.indexOf('--hours') + 1] || 0) || 1;
const W = await import(pathToFileURL(root + '/js/world.js').href);
const E = await import(pathToFileURL(root + '/js/hazards/eruption.js').href);
const world = new W.World({ add() {}, remove() {} });
const { ERUPT, plan, rawStrike, safeZones, surgeAt } = E;
let fails = 0;
const fail = (m) => { if (fails++ < 25) console.log('FAIL ' + m); };
const t0 = Date.now(), o = {};

// ---- the Lava dimension's cells
let x0 = 1e9, z0 = 1e9, x1 = -1, z1 = -1;
for (let z = 0; z < W.WORLD; z += 8) for (let x = 0; x < W.WORLD; x += 8) { W.calcColumn(x, z, o); if (o.zone === 7) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); } }
const C = ERUPT.CELL, i0 = Math.floor(x0 / C) - 1, j0 = Math.floor(z0 / C) - 1, i1 = Math.floor(x1 / C) + 1, j1 = Math.floor(z1 / C) + 1;
const safe = safeZones(world);
console.log(`Lava dimension: x ${x0}..${x1}, z ${z0}..${z1}, ${(i1 - i0 + 1) * (j1 - j0 + 1)} cells of ${C} x ${C}; ${safe.length} safe circles`);
// the safe circles the rules promise, rebuilt here from the world (not from eruption.js), as a cross-check
const promised = [];
for (const s of W.SITES) if (s.zone === 7) promised.push([s.x, s.z, s.kind === 'camp' ? s.r + 12 : s.r, s.kind + ' ' + s.name]);
for (const w of world.waystones) { W.calcColumn(Math.floor(w.x), Math.floor(w.z), o); if (o.zone === 7) promised.push([w.x, w.z, 4, 'waystone ' + w.id]); }
if (world.towns[7]) promised.push([world.towns[7].x, world.towns[7].z, world.towns[7].r + 12, 'town']);
if (world.arenas[7]) promised.push([world.arenas[7].x, world.arenas[7].z, world.arenas[7].r || 16, 'the Caldera']);
if (world.special.magma) promised.push([world.special.magma.entrance[0], world.special.magma.entrance[2], 4, 'the Magma Heart door']);

// ---- replay
const k0 = Math.floor(Date.UTC(2026, 11, 12, 15, 0, 0) / ERUPT.TICK), K = Math.round(hours * 3600 * 1000 / ERUPT.TICK);
let rocks = 0, surgeRocks = 0, surgeTicks = 0, maxTick = 0, graceN = 0;
const byTick = [];
for (let k = k0; k < k0 + K; k++) {
  const L = plan(k, i0, j0, i1, j1, safe);
  byTick.push(L); rocks += L.length; maxTick = Math.max(maxTick, L.length);
  const sg = surgeAt(k * ERUPT.TICK).surge; if (sg) { surgeTicks++; surgeRocks += L.length; }
  for (const s of L) {
    if (s.t1 - s.t0 !== ERUPT.WARN) fail(`tick ${k}: warning ${s.t1 - s.t0} ms`);
    if (s.t0 < k * ERUPT.TICK || s.t0 >= k * ERUPT.TICK + ERUPT.SPREAD) fail(`tick ${k}: start ${s.t0} outside the tick`);
    W.calcColumn(Math.floor(s.x), Math.floor(s.z), o);
    if (o.zone !== 7) fail(`rock at ${s.x.toFixed(1)},${s.z.toFixed(1)} is outside the Lava dimension (zone ${o.zone})`);
    if (o.flat) fail(`rock at ${s.x.toFixed(1)},${s.z.toFixed(1)} lands on a site`);
    if (o.lvl > 0 && o.fluid === 0) fail(`rock at ${s.x.toFixed(1)},${s.z.toFixed(1)} lands in the sea`);
    for (const c of promised) { const d = Math.hypot(s.x - c[0], s.z - c[1]); if (d < c[2] + ERUPT.R) fail(`rock at ${s.x.toFixed(1)},${s.z.toFixed(1)} is ${d.toFixed(1)} from ${c[3]} (safe radius ${c[2]} + ring ${ERUPT.R})`); }
    for (const c of safe) { const d = Math.hypot(s.x - c[0], s.z - c[1]); if (d < c[2] + ERUPT.R - 1e-6) fail(`rock at ${s.x.toFixed(1)},${s.z.toFixed(1)} inside a safe circle`); }
    if (s.roll < s.p / 2) graceN++;
  }
  for (let a = 0; a < L.length; a++) for (let b = a + 1; b < L.length; b++) {
    const d = Math.hypot(L[a].x - L[b].x, L[a].z - L[b].z); if (d < ERUPT.SPACING) fail(`tick ${k}: two rocks ${d.toFixed(2)} apart`);
  }
}
// the same rocks whatever window a client asks for (a client only looks at the cells around its hero)
for (let n = 0; n < 300; n++) {
  const k = k0 + ((n * 7919) % K), ci = i0 + ((n * 31) % (i1 - i0 + 1)), cj = j0 + ((n * 17) % (j1 - j0 + 1));
  const a = plan(k, ci - 2, cj - 2, ci + 2, cj + 2, safe).filter((s) => s.i === ci && s.j === cj), b = byTick[k - k0].filter((s) => s.i === ci && s.j === cj);
  if (JSON.stringify(a) !== JSON.stringify(b)) fail(`tick ${k} cell ${ci},${cj}: a small window plans different rocks`);
}
// raw rolls are the same on every call (pure)
for (let n = 0; n < 200; n++) { const k = k0 + n * 13, a = rawStrike(i0 + (n % 20), j0 + (n % 15), k), b = rawStrike(i0 + (n % 20), j0 + (n % 15), k); if (JSON.stringify(a) !== JSON.stringify(b)) fail('rawStrike is not pure'); }

// ---- rate: heroes standing at random spots of the open field (lava or causeway, outside the safe circles)
const spots = [];
for (let n = 0; spots.length < 300 && n < 50000; n++) {
  const x = x0 + ((n * 7919) % (x1 - x0)), z = z0 + ((n * 104729) % (z1 - z0));
  W.calcColumn(x, z, o); if (o.zone !== 7 || o.flat || (o.lvl > 0 && o.fluid === 0)) continue;
  if (safe.some((c) => Math.hypot(x - c[0], z - c[1]) < c[2] + 6)) continue;
  spots.push([x, z]);
}
const rate = (R, surge) => {
  let n = 0, t = 0;
  byTick.forEach((L, q) => {
    if (surgeAt((k0 + q) * ERUPT.TICK).surge !== surge) return;
    t += ERUPT.TICK / 1000 * spots.length;
    for (const s of L) for (const p of spots) if (Math.abs(s.x - p[0]) < R && Math.abs(s.z - p[1]) < R && Math.hypot(s.x - p[0], s.z - p[1]) < R) n++;
  });
  return t / Math.max(1, n); // seconds between two rocks
};
const n20 = rate(20, false), s20 = rate(20, true), n40 = rate(40, false), s40 = rate(40, true);
console.log(`replay: ${hours} h = ${K} ticks, ${rocks} rocks (${(rocks / hours / 60).toFixed(0)} a minute over the whole dimension), most in one tick ${maxTick}; surges ${surgeTicks} ticks with ${surgeRocks} rocks; first-visit grace keeps ${graceN} (${(100 * graceN / Math.max(1, rocks)).toFixed(0)}%)`);
console.log(`rate at ${spots.length} spots of the open field: one rock within 20 blocks every ${n20.toFixed(1)} s (surge ${s20.toFixed(1)} s), within 40 blocks every ${n40.toFixed(1)} s (surge ${s40.toFixed(1)} s)`);
if (n20 < 20 || n20 > 60) fail(`normal rate within 20 blocks: every ${n20.toFixed(1)} s (band 20..60 s)`);
if (s20 < 6 || s20 > 20) fail(`surge rate within 20 blocks: every ${s20.toFixed(1)} s (band 6..20 s)`);
if (graceN < rocks * 0.4 || graceN > rocks * 0.6) fail(`the first-visit grace keeps ${graceN} of ${rocks} (about half expected)`);

// ---- coverage
{
  const sites = W.SITES.filter((s) => s.zone === 7), S2 = 2, A = S2 * S2, Cv = { all: [0, 0], town: [0, 0], islands: [0, 0], causeways: [0, 0], open: [0, 0], cinder: [0, 0] };
  const cinder = W.LANDMARKS.find((l) => l.zone === 7);
  for (let z = z0 - 8; z <= z1 + 8; z += S2) for (let x = x0 - 8; x <= x1 + 8; x += S2) {
    W.calcColumn(x, z, o); if (o.zone !== 7 || (o.lvl > 0 && o.fluid === 0)) continue; // the sea is not land
    const lava = o.lvl > 0 && o.fluid === 1 ? 1 : 0;
    let cat = 'open';
    for (const s of sites) if (Math.hypot(x - s.x, z - s.z) < s.r + s.bl + 6) { cat = s.kind === 'camp' ? 'town' : 'islands'; break; }
    if (cat === 'open' && o.rd < 3.8) cat = 'causeways';
    Cv.all[0]++; Cv.all[1] += lava; Cv[cat][0]++; Cv[cat][1] += lava;
    if (cat === 'open' && Math.hypot(x - cinder.x, z - cinder.z) < 75) { Cv.cinder[0]++; Cv.cinder[1] += lava; }
  }
  const pc = (c) => (100 * c[1] / Math.max(1, c[0])).toFixed(1) + '%';
  console.log('coverage (m², share of lava): ' + Object.entries(Cv).map(([k, c]) => `${k === 'cinder' ? 'Mount Cinder (part of open)' : k} ${c[0] * A} ${pc(c)}`).join(', '));
  const ex = [Cv.open[0] - Cv.cinder[0], Cv.open[1] - Cv.cinder[1]];
  console.log(`open field without Mount Cinder: ${pc(ex)} lava; dry 5% of the dimension: town ${(Cv.town[0] - Cv.town[1]) * A} m², site islands ${(Cv.islands[0] - Cv.islands[1]) * A} m², causeways ${(Cv.causeways[0] - Cv.causeways[1]) * A} m², open field ${(Cv.open[0] - Cv.open[1]) * A} m²`);
  if (Cv.open[1] / Cv.open[0] < 0.95) fail(`only ${pc(Cv.open)} of the open field is lava (at least 95%)`);
}
console.log(`${fails ? fails + ' failure(s)' : 'all eruption and lava checks passed'} (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
process.exit(fails ? 1 : 0);
