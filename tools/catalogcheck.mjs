#!/usr/bin/env node
// Check of the Item Catalogue data (js/catalog.js) against the game.
//   node tools/catalogcheck.mjs            all checks
//   node tools/catalogcheck.mjs --list     also print every item with its sources (a long read)
// It also builds the world (js/world.js) and warns about any NPC a "Map" button points at who does not stand in it.
// Checks: every item in the game is in the catalogue (except RETIRED); every item has at least one source (the ones
// without are either unobtainable in the game or a gap in the compiler); no duplicate ids, names or source lines;
// every NPC and dimension a source names exists; every RUNTIME rule's source text is still in its file; every extra
// shop (SHOP_EXTRA past the ten dimensions) has an NPC. Exit code 1 when any check fails.
import { register } from 'node:module';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const three = pathToFileURL(root + '/js/vendor/three.module.min.js').href;
register('data:text/javascript,' + encodeURIComponent(`export async function resolve(s, c, n) { if (s === 'three') return { url: ${JSON.stringify(three)}, shortCircuit: true }; return n(s, c); }`));
const noop = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => 0 : noop), apply: () => noop, set: () => true });
globalThis.document = { createElement: () => ({ width: 0, height: 0, style: {}, getContext: () => noop }) };

const args = new Set(process.argv.slice(2));
const D = await import(pathToFileURL(root + '/js/data.js').href);
const C = await import(pathToFileURL(root + '/js/catalog.js').href);
const t0 = Date.now();
const cat = C.buildCatalog();
const ms = Date.now() - t0;

let fails = 0, warns = 0;
const fail = (msg) => { fails++; console.log('FAIL ' + msg); };
const warn = (msg) => { warns++; console.log('warn ' + msg); };

// ---- every item, once
const ids = new Set();
for (const e of cat.items) { if (ids.has(e.id)) fail(`duplicate item ${e.id}`); ids.add(e.id); }
for (const id in D.ITEMS) if (!ids.has(id) && !C.RETIRED.includes(id)) fail(`${id} (${D.ITEMS[id].name}) is in the game but not in the catalogue`);
for (const id of C.RETIRED) if (ids.has(id)) fail(`${id} is RETIRED but still listed`);
{ const byName = new Map(); for (const e of cat.items) { const k = e.name + '|' + (e.hero || ''); if (byName.has(k)) warn(`two items are called "${e.name}"${e.hero ? ' for ' + e.hero : ''}: ${byName.get(k)} and ${e.id}`); else byName.set(k, e.id); } }
const CAT_KEYS = new Set(cat.cats.map((c) => c.k));
for (const e of cat.items) {
  if (!CAT_KEYS.has(e.cat)) fail(`${e.id}: unknown tab "${e.cat}"`);
  if (!e.name || !e.icon || !D.ITEMS[e.icon]) fail(`${e.id}: no name or icon`);
  if (!D.RARITY[e.rarity]) fail(`${e.id}: unknown rarity ${e.rarity}`);
}

// ---- sources: every item has one; NPCs, dimensions and map targets are real
const zoneOk = (z) => z === 'arena' || (Number.isInteger(z) && z >= 0 && z < D.ZONE_INFO.length);
const npcOk = (k) => C.npcName(k) !== k;
const GROUPS = new Set(Object.keys(C.GROUPS));
const gaps = [];
for (const e of cat.items) {
  if (!e.sources.length) gaps.push(e);
  const seen = new Set();
  for (const s of e.sources) {
    const where = `${e.id} source "${s.text}"`;
    if (!s.text || /undefined|NaN|\[object/.test(s.text)) fail(`${where}: bad text`);
    if (seen.has(s.text)) fail(`${where}: listed twice`); seen.add(s.text);
    if (!GROUPS.has(s.group)) fail(`${where}: unknown group ${s.group}`);
    if (s.zone != null && !zoneOk(s.zone)) fail(`${where}: unknown dimension ${s.zone}`);
    for (const z of s.zoneList || []) if (!zoneOk(z)) fail(`${where}: unknown dimension ${z}`);
    if (s.npc && !npcOk(s.npc)) fail(`${where}: unknown NPC ${s.npc}`);
    if (s.map) { if (!zoneOk(s.map.zone) || s.map.zone === 'arena') fail(`${where}: map target zone ${s.map.zone}`); if (s.map.npc && !npcOk(s.map.npc)) fail(`${where}: map target NPC ${s.map.npc}`); }
    if (s.rule && !C.RUNTIME[s.rule]) fail(`${where}: unknown runtime rule ${s.rule}`);
    if (s.chance && !['always', 'often', 'sometimes', 'rarely'].includes(s.chance)) fail(`${where}: chance ${s.chance}`);
  }
  for (const u of e.uses) if (/undefined|NaN/.test(u)) fail(`${e.id} use "${u}": bad text`);
}
for (const e of gaps) fail(`${e.id} (${e.name}): no source at all — unobtainable, or a gap in js/catalog.js`);

// ---- runtime rules still match the code they were read from
for (const [k, r] of Object.entries(C.RUNTIME)) {
  let src = ''; try { src = readFileSync(path.join(root, r.file), 'utf8'); } catch (err) { fail(`RUNTIME.${k}: cannot read ${r.file}`); continue; }
  if (!src.includes(r.text)) fail(`RUNTIME.${k}: "${r.text}" is no longer in ${r.file}: check the rule and update js/catalog.js`);
}
// ---- shops past the ten dimensions need an NPC
for (let i = D.ZONE_INFO.length; i < D.SHOP_EXTRA.length; i++) if (!C.SHOP_NPC[i]) fail(`SHOP_EXTRA[${i}] has no NPC in catalog.js SHOP_NPC`);
// ---- the source tables: every monster drop, recipe and reward points at a real item
for (const zi of D.ZONE_INFO) for (const m of zi.mobs) if (m.drop && !D.ITEMS[m.drop]) fail(`${m.name} drops unknown item ${m.drop}`);
for (const k in D.SPECIAL) { const sp = D.SPECIAL[k]; for (const id of [sp.potion, sp.accessory, sp.material]) if (id && !D.ITEMS[id]) fail(`SPECIAL[${k}] names unknown item ${id}`); }

// ---- optional: every NPC a Map button points at stands in the world
{
  const W = await import(pathToFileURL(root + '/js/world.js').href);
  const world = new W.World({ add() {}, remove() {} });
  const spots = world.npcSpots || {}, need = new Set();
  for (const e of cat.items) for (const s of e.sources) if (s.map && s.map.npc) need.add(s.map.npc);
  for (const k of need) if (!spots[k] && k !== 'angler') warn(`Map target NPC ${k} has no spot in world.npcSpots`);
}

// ---- report
const per = {}; for (const c of cat.cats) per[c.k] = 0;
for (const e of cat.items) { per[e.cat]++; if (e.special) per.special++; }
per.all = cat.items.length;
console.log(`\nItem Catalogue: ${cat.items.length} items (built in ${ms} ms), ${cat.items.reduce((n, e) => n + e.sources.length, 0)} source lines`);
for (const c of cat.cats) console.log(`  ${c.name.padEnd(16)} ${String(per[c.k]).padStart(4)}${c.k === 'weapon' ? `  (${per[c.k] / D.HERO_ORDER.length} per hero)` : ''}`);
const kinds = {}; for (const e of cat.items) for (const s of e.sources) kinds[s.kind] = (kinds[s.kind] || 0) + 1;
console.log('  sources by kind: ' + Object.entries(kinds).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join(', '));
console.log(`  items with no source: ${gaps.length ? gaps.map((e) => e.id).join(', ') : 'none'}`);
if (args.has('--list')) for (const e of cat.items) { console.log(`\n${e.id}  ${e.name}  [${e.cat}${e.special ? ', special' : ''}]`); for (const s of e.sources) console.log(`   ${s.group.padEnd(8)} ${s.text}${s.chance ? ' (' + s.chance + ')' : ''}`); }
console.log(`\n${fails ? fails + ' FAILED' : 'all good'}${warns ? `, ${warns} warnings` : ''}`);
process.exit(fails ? 1 : 0);
