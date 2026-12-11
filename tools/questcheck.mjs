#!/usr/bin/env node
// Static check of the main story chain against the game data and the generated world.
//   node tools/questcheck.mjs          all checks, including a walk test over the whole voxel world (~20 s)
//   node tools/questcheck.mjs --fast   skip the walk test
//   node tools/questcheck.mjs --table  also print the chain as a markdown table (used for docs/STORY.md)
// Exit code 1 when any check fails. It loads js/data.js and js/world.js directly (three.js is mapped to
// js/vendor, and the few canvas calls of the texture atlas are stubbed), so it sees exactly the world the
// browser builds.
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
const W = await import(pathToFileURL(root + '/js/world.js').href);
const { ZONE_INFO, STORY, SHARD_ZONES, AVATARS, FEARS, NPC_NAMES, ITEMS, ELEM_ORDER } = D;
const H = await import(pathToFileURL(root + '/js/hints.js').href);
const t0 = Date.now();
const world = new W.World({ add() {}, remove() {} });
const quest = H.applyHints(D.buildQuest(), world); // exactly what main.js does

let fails = 0, warns = 0;
const fail = (i, msg) => { fails++; console.log(`FAIL step ${i}: ${msg}`); };
const warn = (i, msg) => { warns++; console.log(`warn step ${i}: ${msg}`); };
const STEP_TYPES = new Set(['talk', 'kill', 'practice', 'do', 'trial', 'mini', 'boss', 'portal', 'jewel']);
const DO_WHAT = new Set(['equip', 'skill', 'roll', 'map']);
const npcName = (k) => NPC_NAMES[k] || (k.startsWith('keeper') && ZONE_INFO[+k.slice(6)] ? ZONE_INFO[+k.slice(6)].keeper : null);
const idx = (f) => quest.findIndex(f);
const bossIdx = (z) => idx((q) => q.type === 'boss' && q.zone === z);
const arenaKind = { touch: 'touch', break: 'break', light: 'light', waves: 'waves' };

// ---- 1. every step is well formed and points at something that exists
quest.forEach((s, i) => {
  if (!STEP_TYPES.has(s.type)) fail(i, `unknown step type ${s.type}`);
  if (!s.text) fail(i, 'no text');
  if (!s.hint) fail(i, 'no hint (what to do, where, how)');
  if (!Array.isArray(s.stuck) || s.stuck.length < 2) fail(i, 'needs at least two "stuck?" hints, the second more explicit');
  if (s.zone !== undefined && !ZONE_INFO[s.zone]) fail(i, `zone ${s.zone} does not exist`);
  for (const tok of [...(s.items || [])]) {
    const [a] = tok.split('*'); if (/^(W|WG|A):\d+$/.test(a) || a === 'HEAL') continue;
    if (!ITEMS[a]) fail(i, `reward item ${a} does not exist`);
  }
  switch (s.type) {
    case 'talk': {
      if (!world.npcSpots[s.npc]) fail(i, `NPC ${s.npc} has no spot in the world`);
      if (!npcName(s.npc)) fail(i, `NPC ${s.npc} has no name, so it is never placed`);
      if (!Array.isArray(s.lines) || !s.lines.length) fail(i, 'talk step without lines');
      break;
    }
    case 'kill': {
      const zi = ZONE_INFO[s.zone]; if (!zi) break;
      if (!(s.n > 0)) fail(i, 'kill step needs n > 0');
      const day = zi.mobs.filter((m) => !m.night);
      if (!day.length) fail(i, `no daytime monsters spawn in zone ${s.zone}`);
      if (!W.ZONES[s.zone]) fail(i, 'no zone layout');
      break;
    }
    case 'practice': if (!world.npcSpots.trainer) fail(i, 'practice needs Trainer Hale'); break;
    case 'do': if (!DO_WHAT.has(s.what)) fail(i, `unknown do.what ${s.what}`); break;
    case 'trial': {
      if (!AVATARS[s.elem]) fail(i, `no avatar for ${s.elem}`);
      if (!world.temples[s.elem]) fail(i, `no temple of ${s.elem} in the world`);
      break;
    }
    case 'mini': {
      const zi = ZONE_INFO[s.zone]; if (!zi) break;
      if (!zi.minis || !zi.minis[s.i || 0]) fail(i, `zone ${s.zone} has no mini boss ${s.i}`);
      const l = world.lairs[s.zone] && world.lairs[s.zone][s.i || 0];
      if (!l) fail(i, `no lair ${s.zone}-${s.i} in the world, the mini boss never spawns`);
      break;
    }
    case 'boss': {
      const zi = ZONE_INFO[s.zone]; if (!zi) break;
      const a = world.arenas[s.zone];
      if (!zi.boss) fail(i, 'zone has no guardian');
      if (!a) { fail(i, `no arena for zone ${s.zone}`); break; }
      if (!a.nodes || !a.nodes.length) fail(i, 'arena has no ritual nodes');
      const want = zi.boss.arena && zi.boss.arena.ritual;
      if (want && arenaKind[want] !== a.kind) fail(i, `ritual ${want} but the world built a ${a.kind} arena`);
      // a guardian immune to elements: the hero must be sure to know another one by now
      const im = zi.boss.immune;
      if (im) {
        const trials = quest.slice(0, i).filter((q) => q.type === 'trial').length;
        if (trials < 1 && im.length >= 1) fail(i, `${zi.boss.name} is immune to ${im}, but no temple trial comes before it`);
      }
      // every story step of this dimension comes first (the seal on the arena)
      const talk = idx((q) => q.type === 'talk' && q.zone === s.zone);
      if (s.zone !== 0 && (talk < 0 || talk > i)) fail(i, 'the guardian comes before the keeper');
      break;
    }
    case 'portal': {
      if (!world.portal) fail(i, 'no Rift Gate in the world');
      for (const z of SHARD_ZONES) { const b = bossIdx(z); if (b < 0 || b > i) fail(i, `shard of zone ${z} is not won before the Rift Gate`); }
      break;
    }
    case 'jewel': {
      if (!world.altars[8]) fail(i, 'no Void Throne altar for the jewel');
      if (i !== quest.length - 1) fail(i, 'claiming the jewel must be the last step (it starts the ending)');
      if (bossIdx(8) < 0 || bossIdx(8) > i) fail(i, 'Malgrath must fall before the jewel');
      break;
    }
  }
});

// ---- 2. order: each dimension's chapter goes keeper -> hunt -> keeper -> (trial) -> mini -> boss, in STORY order
STORY.forEach((z, c) => {
  const steps = quest.map((q, i) => ({ q, i })).filter(({ q }) => q.ch === c);
  if (!steps.length) { fail('-', `chapter ${c + 1} (${ZONE_INFO[z].name}) has no steps`); return; }
  const bi = bossIdx(z);
  if (bi < 0) fail('-', `chapter ${c + 1} has no guardian step`);
  const mi = idx((q) => q.type === 'mini' && q.zone === z);
  if (mi < 0) fail('-', `chapter ${c + 1} has no mini boss step`);
  if (mi > bi) fail(mi, 'mini boss after the guardian');
  if (z !== 0 && z !== 8) {
    const hello = idx((q) => q.type === 'talk' && q.npc === 'keeper' + z), kill = idx((q) => q.type === 'kill' && q.zone === z);
    if (!(hello < kill && kill < mi)) fail(hello, `chapter ${c + 1}: keeper, hunt and mini boss are out of order`);
  }
  if (c > 0) { const prev = bossIdx(STORY[c - 1]); if (prev > steps[0].i) fail(steps[0].i, `chapter ${c + 1} starts before the guardian of chapter ${c}`); }
});
// skill unlocks: each slot 0..3 exactly once, slot 3 (ultimate) last
{
  const u = quest.map((q, i) => [q.unlock, i]).filter(([k]) => k !== undefined);
  for (let k = 0; k < 4; k++) if (u.filter(([x]) => x === k).length !== 1) fail('-', `skill slot ${k} must unlock exactly once (unlocks: ${JSON.stringify(u)})`);
}
// the earth trial teaches a second element: check every starting element learns a new one
for (const e of ELEM_ORDER) {
  let learn = 'earth'; const have = [e]; for (let k = 0; k < 4 && have.includes(learn); k++) learn = FEARS[learn];
  if (have.includes(learn)) fail('-', `a ${e} hero learns nothing at the Temple of Earth`);
}

// ---- 3. save layout fingerprint: inserting or removing steps needs a new qv and a migrateSave rule in main.js
{
  const main = readFileSync(root + '/js/main.js', 'utf8'), qv = +(/qv: (\d+), fx:/.exec(main) || [])[1];
  const sig = quest.map((q) => q.type[0] + (q.npc || q.what || q.elem || (q.zone ?? ''))).join(' ');
  const KNOWN = { // qv -> layout signature (type initial + npc / what / elem / zone)
    6: 'telder ttrainer ptrainer dskill droll telder dequip dmap k0 telder telder m0 b0 telder tking tpetkeeper tkeeper1 k1 tkeeper1 tearth m1 b1 tkeeper2 k2 tkeeper2 m2 b2 tkeeper3 k3 tkeeper3 m3 b3 tkeeper4 k4 tkeeper4 m4 b4 tkeeper9 k9 tkeeper9 m9 b9 tkeeper5 k5 tkeeper5 m5 b5 tkeeper6 k6 tkeeper6 m6 b6 tkeeper7 k7 tkeeper7 m7 b7 telder p tkeeper8 k8 tkeeper8 m8 b8 j',
  };
  if (!qv) fail('-', 'could not read the save version (qv) from saveGame in main.js');
  else if (KNOWN[qv] && KNOWN[qv] !== sig) fail('-', `the step layout changed but saves are still qv ${qv}: bump qv in saveGame, add a migrateSave rule, and record the new layout here.\n  now: ${sig}`);
  else if (!KNOWN[qv]) warn('-', `no recorded layout for qv ${qv}; add it to KNOWN in tools/questcheck.mjs:\n  ${sig}`);
  if (!/function migrateSave/.test(main)) fail('-', 'migrateSave is missing');
}

// ---- 4. walk test: can a hero on foot reach every target from the city?
// A flood fill over standing places (2 blocks of air over something solid, or in water), stepping up at
// most one block (low gravity in the Shadow: two), dropping any height, never into lava.
if (!args.has('--fast')) {
  const N = W.WORLD, H = W.WH, B = W.B;
  const SOL = new Uint8Array(256);
  { const c = world.chunk(0, 0), old = c.data[256]; for (let id = 0; id < 256; id++) { c.data[256] = id; SOL[id] = world.solid(0, 1, 0) ? 1 : 0; } c.data[256] = old; }
  const blk = new Uint8Array(N * N * H), I = (x, y, z) => x + z * N + y * N * N;
  for (let cz = 0; cz < N / 16; cz++) for (let cx = 0; cx < N / 16; cx++) {
    const d = world.chunk(cx, cz).data;
    for (let y = 0; y < H; y++) for (let z = 0; z < 16; z++) { const o = I(cx * 16, y, cz * 16 + z), s = z * 16 + y * 256; for (let x = 0; x < 16; x++) blk[o + x] = d[s + x]; }
    world.chunks.delete(cx * 4096 + cz);
  }
  const solid = (x, y, z) => x < 0 || z < 0 || x >= N || z >= N || y < 0 || (y < H && SOL[blk[I(x, y, z)]] === 1);
  const at = (x, y, z) => (y < 0 || y >= H || x < 0 || z < 0 || x >= N || z >= N ? 0 : blk[I(x, y, z)]);
  const free = (x, y, z) => !solid(x, y, z) && !solid(x, y + 1, z) && at(x, y, z) !== B.LAVA && at(x, y + 1, z) !== B.LAVA;
  const wet = (x, y, z) => at(x, y, z) === B.WATER;
  const settle = (x, y, z) => { while (y > 1 && !solid(x, y - 1, z) && !wet(x, y, z) && !wet(x, y - 1, z)) y--; return at(x, y - 1, z) === B.LAVA || at(x, y, z) === B.LAVA ? -1 : y; };
  const seen = new Uint8Array(N * N * H), Q = new Int32Array(1 << 25); let qh = 0, qt = 0;
  const push = (x, y, z) => { if (y < 1 || y >= H - 2) return; const k = I(x, y, z); if (seen[k]) return; seen[k] = 1; Q[qt++ & ((1 << 25) - 1)] = k; };
  const sp = world.spawn; push(Math.floor(sp[0]), settle(Math.floor(sp[0]), Math.floor(sp[1]) + 1, Math.floor(sp[2])), Math.floor(sp[2]));
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (qh < qt) {
    const k = Q[qh++ & ((1 << 25) - 1)], x = k % N, z = Math.floor(k / N) % N, y = Math.floor(k / (N * N));
    const up = world.zoneAt(x, z) === 8 ? 2 : 1, swim = wet(x, y, z) || wet(x, y + 1, z);
    if (swim && free(x, y + 1, z)) push(x, y + 1, z);
    if (swim && free(x, y - 1, z)) push(x, y - 1, z);
    for (const [dx, dz] of DIRS) {
      const nx = x + dx, nz = z + dz;
      for (let dy = up; dy >= 0; dy--) {
        if (dy > 0 && (solid(x, y + 1 + dy, z) || (!swim && !solid(x, y - 1, z)))) continue; // head room to jump, and ground to jump from
        if (!free(nx, y + dy, nz)) continue;
        const ny = settle(nx, y + dy, nz); if (ny > 0) push(nx, ny, nz);
        break;
      }
    }
  }
  console.log(`walk test: ${qt} standing places reached from the city (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  const reach = (x, y, z, r, dyMax = 4) => {
    x = Math.floor(x); z = Math.floor(z); y = Math.floor(y); let best = Infinity;
    for (let yy = Math.max(1, y - dyMax); yy <= Math.min(H - 3, y + dyMax); yy++) for (let zz = z - Math.ceil(r); zz <= z + Math.ceil(r); zz++) for (let xx = x - Math.ceil(r); xx <= x + Math.ceil(r); xx++) {
      if (xx < 0 || zz < 0 || xx >= N || zz >= N) continue; const d = Math.hypot(xx + 0.5 - x - 0.5, zz + 0.5 - z - 0.5);
      if (d <= r && seen[I(xx, yy, zz)] && d < best) best = d;
    }
    return best < Infinity;
  };
  const check = (i, what, p, r, dy) => { if (!reach(p[0], p[1], p[2], r, dy)) fail(i, `${what} at ${p.map(Math.round).join(',')} cannot be reached on foot`); };
  quest.forEach((s, i) => {
    if (s.type === 'talk' && world.npcSpots[s.npc]) check(i, npcName(s.npc), world.npcSpots[s.npc], 3);
    if (s.type === 'practice') { const t = world.npcSpots.trainer; check(i, 'the training yard', [t[0] - 3, t[1], t[2] - 5], 4); }
    if (s.type === 'kill' && s.zone) { const c = W.ZONES[s.zone].camp; check(i, `the ${ZONE_INFO[s.zone].place} hunting grounds`, [c[0], world.npcSpots['keeper' + s.zone][1], c[1]], 30, 12); }
    if (s.type === 'trial' && world.temples[s.elem]) { const t = world.temples[s.elem]; check(i, `the ${s.elem} temple altar`, [t.x, t.y, t.z], 3.5); }
    if (s.type === 'mini') { const l = world.lairs[s.zone] && world.lairs[s.zone][s.i || 0]; if (l) check(i, `lair ${s.zone}-${s.i || 0}`, [l.x, l.y, l.z], 8); }
    if (s.type === 'boss' && world.arenas[s.zone]) {
      const a = world.arenas[s.zone];
      a.nodes.forEach((n, k) => check(i, `${ZONE_INFO[s.zone].boss.arena.node} ${k + 1}`, [n.x + 0.5, n.y, n.z + 0.5], a.kind === 'break' ? 5 : 3.2, 5));
      check(i, 'the guardian spawn', a.spawn || [a.x, a.y, a.z], 6, 5);
    }
    if (s.type === 'portal') check(i, 'the Rift Gate', [world.portal.x, world.portal.y, world.portal.z], 3.4);
    if (s.type === 'jewel') { const a = world.altars[8]; check(i, 'the jewel', [a.x, a.y + 2, a.z], 4.2, 6); }
  });
  // Shadow is reached through the Rift Gate: everything there must be reachable from Rift Landing too
  // (the fill above already covers the overland road if there is one)
}

// ---- 5. the chain as a table
if (args.has('--table')) {
  const where = (s) => s.where || '';
  console.log('\n| # | Ch | Goal | Where | Hint |\n|---|---|---|---|---|');
  quest.forEach((s, i) => console.log(`| ${i} | ${(s.ch ?? 0) + 1} | ${s.text.replace(/\|/g, '/')} | ${where(s)} | ${(s.hint || '').replace(/\|/g, '/')} |`));
}
console.log(`\n${quest.length} story steps, ${fails} failure(s), ${warns} warning(s)`);
process.exit(fails ? 1 : 0);
