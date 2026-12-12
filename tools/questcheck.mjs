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
const DO_WHAT = new Set(['equip', 'skill', 'roll', 'map', 'shop', 'smith']);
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
    const [a] = tok.split('*'); if (/^(W|WG|A):\d+(\+\d+)?$/.test(a) || a === 'HEAL') continue;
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
    7: 'telder ttrainer ptrainer dskill droll telder dequip dmap k0 telder dshop dsmith telder m0 b0 telder tking tpetkeeper tkeeper1 k1 tkeeper1 tearth m1 b1 tkeeper2 k2 tkeeper2 m2 b2 tkeeper3 k3 tkeeper3 m3 b3 tkeeper4 k4 tkeeper4 m4 b4 tkeeper9 k9 tkeeper9 m9 b9 tkeeper5 k5 tkeeper5 m5 b5 tkeeper6 k6 tkeeper6 m6 b6 tkeeper7 k7 tkeeper7 m7 b7 telder p tkeeper8 k8 tkeeper8 m8 b8 j',
  };
  if (!qv) fail('-', 'could not read the save version (qv) from saveGame in main.js');
  else if (KNOWN[qv] && KNOWN[qv] !== sig) fail('-', `the step layout changed but saves are still qv ${qv}: bump qv in saveGame, add a migrateSave rule, and record the new layout here.\n  now: ${sig}`);
  else if (!KNOWN[qv]) warn('-', `no recorded layout for qv ${qv}; add it to KNOWN in tools/questcheck.mjs:\n  ${sig}`);
  if (!/function migrateSave/.test(main)) fail('-', 'migrateSave is missing');
  if (qv >= 7 && !/\(s\.qv \|\| 0\) < 7 && P\.step >= 10\) P\.step \+= 2/.test(main)) fail('-', 'migrateSave has no qv 7 rule (the shop and smith steps)');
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
    const up = world.zoneAt(x, z) === 8 ? 2 : 1, swim = wet(x, y, z) || wet(x, y + 1, z) || wet(x, y - 1, z); // (at the surface a hero can dive)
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
  // world v6: every town and every waystone on the continent can be walked to (the Shadow is reached by the Rift Gate)
  for (const z in world.towns) { if (+z === 8) continue; const t = world.towns[z]; check('-', `the town of ${t.name}`, [t.x, t.y, t.z], 6, 6); }
  for (const w of world.waystones) if (world.zoneAt(w.x, w.z) !== 8) check('-', `waystone ${w.id}`, [w.x, w.y, w.z], 4, 6);
  // the Lava dimension is a lava sea (docs/WORLD_V6.md 4.1): its causeways reach every one of its sites
  for (const s of W.SITES) if (s.zone === 7 && s.kind !== 'node') check('-', `Lava site ${s.name}`, [s.x, s.h + 1, s.z], Math.min(6, s.r), 6);
  // Shadow is reached through the Rift Gate: everything there must be reachable from Rift Landing too
  // (the fill above already covers the overland road if there is one)
}

// ---- 6. beginner coach (js/lessons.js, docs/BEGINNER_COACH.md 12.1)
const LZ = await import(pathToFileURL(root + '/js/lessons.js').href);
{
  const { LESSONS, EVENTS, TOPICS, CoachEngine, newCoach, lineFor } = LZ;
  const lfail = (id, msg) => fail('coach ' + id, msg);
  const stepIdx = (k) => (k === 'adoptDone' ? (idx((q) => q.id === 'adopt') < 0 ? -1 : idx((q) => q.id === 'adopt') + 1) : idx((q) => q.id === k));
  const adopt = stepIdx('adopt');
  if (adopt < 0) lfail('-', 'no story step with id adopt');
  // ids, after, cycles
  const byId = {};
  for (const L of LESSONS) { if (byId[L.id]) lfail(L.id, 'duplicate lesson id'); byId[L.id] = L; }
  for (const L of LESSONS) for (const a of L.after || []) if (!byId[a]) lfail(L.id, `after: unknown lesson ${a}`);
  const seen = {}, cyc = (id, path) => { if (path.includes(id)) return true; if (seen[id]) return false; seen[id] = 1; return (byId[id].after || []).some((a) => byId[a] && cyc(a, [...path, id])); };
  for (const L of LESSONS) if (cyc(L.id, [])) { lfail(L.id, 'after: cycle'); break; }
  // step keys
  for (const L of LESSONS) for (const k of ['step', 'from', 'to']) if (L[k] && stepIdx(L[k]) < 0) lfail(L.id, `${k}: no story step ${L[k]}`);
  for (const L of LESSONS) if (L.ch === 'b' && (L.from || L.step) && stepIdx(L.from || L.step) > adopt + 1) lfail(L.id, 'chapter-1 lesson starts after the Companion');
  // events: lesson events are known, and every known event is emitted somewhere
  const src = ['main', 'ui', 'activities', 'coachui', 'gamemenu', 'pets', 'citymap', 'controls'].map((f) => { try { return readFileSync(root + `/js/${f}.js`, 'utf8'); } catch (e) { return ''; } }).join('\n');
  const html = readFileSync(root + '/index.html', 'utf8');
  for (const e of EVENTS) if (!new RegExp(`cev\\('${e}'`).test(src) && !new RegExp(`'${e}'`).test(src.replace(/^import .*$/gm, ''))) lfail('-', `event ${e} is never emitted (cev('${e}', ...))`);
  const mocks = [true, false].flatMap((touch) => ['easy', 'classic', 'tap'].map((scheme) => mockCtx({ touch, scheme })));
  function mockCtx(o = {}) {
    const P = { step: 0, level: 1, coins: 0, sp: 0, skills: [1, 0, 0, 0], equip: { weapon: { id: 'w', enh: 0 } }, bag: [], pet: null, coach: newCoach(), journal: { got: {} }, ways: [] };
    return { P, touch: true, scheme: 'easy', aim: true, at: () => false, reached: () => false, past: () => false, idx: stepIdx, near: {}, view: () => ({}), has: () => 0,
      weaponTier: () => 0, side: () => 0, petTab: () => '', syn: {}, dyn: {}, done: () => false, did: () => false, cnt: () => 0, pos: { x: 0, z: 0 }, hp: 1, ...o };
  }
  // targets: every #id named in lessons.js is in index.html or made by the game's scripts
  const lsrc = readFileSync(root + '/js/lessons.js', 'utf8');
  const ids = new Set([...html.matchAll(/id="([\w-]+)"/g)].map((m) => m[1]).concat([...src.matchAll(/id ?[=:] ?['"`]([\w-]+)['"`]/g)].map((m) => m[1]), [...src.matchAll(/id="([\w-]+)"/g)].map((m) => m[1])));
  for (const m of lsrc.matchAll(/'#([A-Za-z][\w-]*)/g)) if (!ids.has(m[1]) && !/^(sk|pk)\d/.test(m[1]) && !new RegExp(`['"\`]${m[1].replace(/\d+$/, '')}`).test(src)) lfail('-', `target #${m[1]} is not in index.html or the game scripts`);
  // copy rules
  const BTN = new Set(['ATTACK', 'POWER', 'ROLL', 'HEAL', 'JUMP', 'MAP', 'TALK', 'TAP', 'LEVEL', 'UP', 'XP', 'SP', 'HP', 'ME', 'RUN', 'DODGE', 'ROLL', 'OK', 'GO', 'NOW', 'SKIP', 'HUD', 'LV', 'BOSS', 'FLY', 'RIDE', 'RITUAL', 'TRAIN', 'ARMOUR', 'WEAPON', 'ULTIMATE']); // button and slot labels the player sees
  const lines = new Map();
  for (const L of LESSONS) L.beats.forEach((b, bi) => {
    for (const c of mocks) { let t = '', d = ''; try { t = lineFor(b, { ...c, touch: true }); d = lineFor(b, { ...c, touch: false }); } catch (e) { continue; }
      if (t) lines.set(L.id + ':' + bi + ':t:' + t, [L, 't', t]); if (d) lines.set(L.id + ':' + bi + ':d:' + d, [L, 'd', d]); }
  });
  for (const [, [L, k, line]] of lines) {
    if (L.ch === 'tip' || L.ch === 'fact') continue;
    if (k === 't' && line.length > 60) lfail(L.id, `touch line longer than 60 characters: ${line}`);
    if ((line.match(/[\w')][.!?]+(\s|$)/g) || []).length > 2) lfail(L.id, `line has more than 2 sentences: ${line}`);
    if (k === 't' && /\bclick/i.test(line)) lfail(L.id, `touch line says click: ${line}`);
    if (k === 'd' && /\btap\b/i.test(line) && !/\[/.test(line)) lfail(L.id, `desktop line says tap: ${line}`);
    for (const w of line.match(/\b[A-Z]{2,}\b/g) || []) if (!BTN.has(w)) lfail(L.id, `button word ${w} is not on screen: ${line}`);
  }
  // coverage
  for (const [topic, list] of Object.entries(TOPICS)) if (!list.some((id) => byId[id] && (byId[id].ch === 'b' || ['petgear', 'petsp', 'petsyn'].includes(id)))) lfail('-', `topic not taught in chapter 1: ${topic}`);
  // simulation over chapter 1: a hero who does what Quill says, one who ignores Quill, one with Quill off
  const STEP_NPC = (q) => q.npc || '';
  function run(kind) {
    const S = newCoach(); if (kind === 'off') S.on = 'off';
    const E = new CoachEngine(S); let now = 1e6, views = 0, errors = 0, step = 0;
    const P = { step: 0, level: 1, coins: 60, sp: 0, skills: [1, 0, 0, 0], equip: { weapon: { id: 'w', enh: 0 } }, bag: [], pet: null, coach: S, journal: { got: {} }, ways: [] };
    for (step = 0; step <= adopt + 1; step++) {
      P.step = step; const q = quest[step] || {};
      const c = mockCtx({ P, at: (k) => step === stepIdx(k), reached: (k) => stepIdx(k) >= 0 && step >= stepIdx(k), past: (k) => stepIdx(k) >= 0 && step > stepIdx(k),
        yard: step >= stepIdx('trainer') && step <= stepIdx('armour'), practice: q.type === 'practice' || q.id === 'roll', inCity: step < stepIdx('firstHunt'), safe: true,
        near: { npc: STEP_NPC(q) }, sinceScene: 99, coachVis: true });
      for (let t = 0; t < 240; t++) {
        now += 500; let r; try { r = E.tick({ ...c, pos: { x: 0, z: 0 } }, now); } catch (e) { errors++; if (errors < 3) lfail(E.cur ? E.cur.id : '-', 'tick threw: ' + e.message); break; }
        const v = r && r.view; if (!v) continue; views++;
        if (kind !== 'play') continue;
        const L = E.cur, b = L && L.beats[E.bi]; if (!b) continue;
        if (b.tap) E.ev('coachTap', { id: L.id, beat: E.bi }, now);
        else if (b.ev) { const evs = typeof b.ev === 'function' ? b.ev(c) : b.ev; const n = (typeof b.n === 'function' ? b.n(c) : b.n) || 1; for (const e of [].concat(evs)) for (let k = 0; k < n + 1; k++) E.ev(e, { i: 0, npc: q.npc, charge: 1, kind: 'mob', m: b.sum ? 5 : undefined, deg: b.sum ? 90 : undefined }, now); }
        else if (b.ok) E.ok(now);
      }
      if (kind === 'off' && views) lfail('-', `Quill is Off but a lesson was shown at step ${step}`);
      if (q.id === 'adopt') P.coach.grad = 1; // main.js: graduation when the Companion is adopted
      E.ev('step', { prev: q.id, i: step + 1 }, now);
      if (E.cur && E.cur.ch === 'b' && E.cur.step === q.id && !E.cur.to) lfail(E.cur.id, `still current after its step ${q.id} passed (${kind})`);
      for (const L of LESSONS) if (L.ch === 'b' && L.required && L.step === q.id && !L.to && !S.done[L.id] && !L.lingers) lfail(L.id, `required lesson not closed when step ${q.id} passed (${kind})`);
    }
    if (!S.grad) lfail('-', `not graduated after the Companion (${kind})`);
    return { views, done: Object.keys(S.done).length };
  }
  const play = run('play'), ign = run('ignore'), off = run('off');
  if (!play.views) lfail('-', 'the scripted chapter 1 never showed a lesson');
  // GM skip
  { const E = new CoachEngine(newCoach()); E.skipAll('b', 'gm'); const miss = LESSONS.filter((L) => L.ch === 'b' && !E.S.done[L.id]); if (miss.length || E.S.grad !== 1 || E.S.gm !== 1) lfail('-', 'skipAll(b, gm) left lessons: ' + miss.map((L) => L.id).join(' ')); }
  // migration of qv 6 saves (two new steps after Rowan's "ready")
  for (let old = 0; old <= 20; old++) {
    const ns = old >= 10 ? old + 2 : old, P = { step: ns, level: 1 + old, equip: {}, skills: [1, 0, 0, 0], tips: {}, ways: [] };
    const S = CoachEngine.migrate(P, stepIdx);
    for (const L of LESSONS) if (L.ch === 'b' && (L.from || L.step) && stepIdx(L.from || L.step) < ns && !S.done[L.id] && !S.grad) lfail(L.id, `pending after migrating an old step ${old} save (now ${ns})`);
    if (ns > adopt && !S.grad) lfail('-', `old step ${old} save past the Companion is not graduated`);
  }
  console.log(`coach: ${LESSONS.length} lessons, ${LESSONS.filter((L) => L.ch === 'b').length} in chapter 1; scripted run showed ${play.views} views (${play.done} done), ignore run ${ign.views}, off run ${off.views}`);
  if (args.has('--table')) {
    console.log('\n| Lesson | Ch | Step | Target | Line (touch) |\n|---|---|---|---|---|');
    for (const L of LESSONS) { if (L.ch === 'fact' || L.ch === 'tip') continue; const b = L.beats[0]; let line = ''; try { line = lineFor(b, mocks[0]); } catch (e) { line = ''; }
      const t = typeof b.target === 'function' ? '(depends)' : b.target ? (typeof b.target === 'string' ? b.target : JSON.stringify(b.target)) : b.world ? 'world:' + b.world : '';
      console.log(`| ${L.id} | ${L.ch} | ${L.from || L.step || ''} | ${t.replace(/\|/g, '/')} | ${String(line).replace(/\|/g, '/')} |`); }
  }
}

// ---- 7. world v6 layout (docs/WORLD_V6.md): the bake is fresh, every site sits on land in its own dimension and
// away from the city's growth ring, and the walk times along the roads from the city fountain stay in the plan's range
{
  const L = await import(pathToFileURL(root + '/js/world/layout.js').href);
  const BK = await import(pathToFileURL(root + '/js/world/baked.js').href);
  const { spawnSync } = await import('node:child_process');
  const bk = spawnSync(process.execPath, [root + '/tools/worldbake.mjs', '--check'], { encoding: 'utf8' });
  if (bk.status !== 0) fail('-', (bk.stdout || bk.stderr || 'worldbake --check failed').trim());
  const o = {}, sid = (st) => st.id || st.name || st.kind;
  for (const st of L.SITES) {
    if (st.kind === 'village') continue;
    W.calcColumn(Math.round(st.x), Math.round(st.z), o);
    if (st.zone !== undefined && st.natZone !== undefined && st.natZone !== st.zone && st.kind !== 'mouth') fail('-', `${sid(st)} (${st.kind}) at ${Math.round(st.x)},${Math.round(st.z)} lies in dimension ${st.natZone}, not ${st.zone}`);
    if (!st.noflat && !st.sea && st.h < 22) fail('-', `${sid(st)} at ${Math.round(st.x)},${Math.round(st.z)} is under water (pad height ${st.h})`);
    if (Math.hypot(st.x - L.VILLAGE[0], st.z - L.VILLAGE[1]) < L.CITY_RESERVE) fail('-', `${sid(st)} is inside the city's growth ring (${L.CITY_RESERVE} blocks)`);
  }
  // road graph: shortest road distance from the fountain to every town (control points only: the real road winds a little more)
  const len = (e) => { const A = L.SITE_BY[e[0]], Bs = L.SITE_BY[e[2]], via = e[4] || BK.ROAD_VIA[e[0] + '>' + e[2]] || []; const pts = [[A.x, A.z], ...via, [Bs.x, Bs.z]]; let d = 0; for (let i = 1; i < pts.length; i++) d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); return d; };
  const adj = {}; for (const e of L.EDGES) { const d = len(e); (adj[e[0]] = adj[e[0]] || []).push([e[2], d]); (adj[e[2]] = adj[e[2]] || []).push([e[0], d]); }
  const dist = { village: 0 }, todo = new Set(['village']);
  while (todo.size) { let u = null; for (const k of todo) if (u === null || dist[k] < dist[u]) u = k; todo.delete(u); for (const [v, d] of adj[u] || []) if (!(v in dist) || dist[u] + d < dist[v]) { dist[v] = dist[u] + d; todo.add(v); } }
  const WALK = 6.2, times = [];
  for (let z = 1; z <= 7; z++) {
    const d = dist['camp' + z]; if (d === undefined) { fail('-', `no road from the city to the town of dimension ${z}`); continue; }
    const min = d / WALK / 60; times.push(`${ZONE_INFO[z].place} ${Math.round(d)} m ${min.toFixed(1)} min`);
    if (min > 6) fail('-', `the walk from the fountain to ${ZONE_INFO[z].place} takes ${min.toFixed(1)} min (plan: at most 6)`);
  }
  console.log('walk from the fountain (roads, ' + WALK + ' blocks/s): ' + times.join(', '));
}

// ---- 8. cave tunnels (docs/WORLD_V6.md 2.2): every path cell of a tunnel (not the rooms) is at least 9 blocks wide
// (the shortest of four walkable runs through it: x, z and both diagonals; a run follows the floor up and down one
// block per step) and has at least 7 blocks of headroom. Columns of a site (the cave mouths) count as floor.
{
  const C = await import(pathToFileURL(root + '/js/world/caves.js').href);
  const floorAt = (x, z) => { const c = world.colCache(x >> 4, z >> 4), i = (x & 15) + (z & 15) * 16; if (c.cf && c.cf[i]) return c.cf[i]; if ((c.ck && c.ck[i]) || c.flat[i]) return c.h[i]; return -1; };
  const walkable = (x, z, f) => f > 0 && !world.solid(x, f + 1, z) && !world.solid(x, f + 2, z);
  let n = 0, wMin = 99, hMin = 99; const bad = [];
  for (let gz = 0; gz < C.CGD; gz++) for (let gx = 0; gx < C.CGW; gx++) {
    const ck = C.CK[gx + gz * C.CGW]; if (!(ck & C.CK_PATH) || (ck & C.CK_ROOM)) continue;
    const x = C.CGX + gx, z = C.CGZ + gz; { const c = world.colCache(x >> 4, z >> 4); if (c.flat[(x & 15) + (z & 15) * 16]) continue; }
    const fl = floorAt(x, z); n++;
    let w = 99;
    for (const [dx, dz] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
      let run = 1;
      for (const sg of [1, -1]) { let pf = fl; for (let k = 1; k <= 20; k++) { const X = x + dx * k * sg, Z = z + dz * k * sg, f = floorAt(X, Z); if (!walkable(X, Z, f) || Math.abs(f - pf) > (dx && dz ? 2 : 1)) break; pf = f; run++; } }
      w = Math.min(w, run * (dx && dz ? Math.SQRT2 : 1));
    }
    let hr = 0; while (hr < 30 && !world.solid(x, fl + 1 + hr, z)) hr++;
    wMin = Math.min(wMin, w); hMin = Math.min(hMin, hr);
    if ((w < 9 || hr < 7) && bad.length < 400) bad.push(`${x},${z} (width ${w.toFixed(1)}, headroom ${hr})`);
  }
  if (bad.length) fail('-', `${bad.length} cave tunnel path cells narrower than 9 or lower than 7: ${bad.slice(0, 8).join('; ')}`);
  console.log(`cave tunnels: ${n} path cells, narrowest ${wMin.toFixed(1)}, lowest headroom ${hMin}`);
}

// ---- 9. breath budget (docs/WORLD_V6.md 3 and 19): the Sunken Sea is deep water except Port Coral. Every air pocket
// (Port Coral, the domes, the bells) is linked to Port Coral by swims of at most SEA_RULES.airGapMax blocks between
// airs, and every zone 3 target lies within half of that from the nearest air (there and back on one stretch).
{
  const SEA = await import(pathToFileURL(root + '/js/world/sea.js').href), R = SEA.SEA_RULES, S = world.sea;
  if (!S) fail('-', 'world.sea (the Sunken Sea plan) is missing');
  else {
    const A = S.airs, gap = (a, b) => Math.max(0, Math.hypot(a.x - b.x, a.z - b.z) - a.R - b.R);
    // widest single swim on the best way from Port Coral to each air (a minimax path)
    const worst = A.map(() => Infinity); worst[0] = 0; const done = new Set();
    while (done.size < A.length) {
      let u = -1; for (let i = 0; i < A.length; i++) if (!done.has(i) && (u < 0 || worst[i] < worst[u])) u = i;
      if (worst[u] === Infinity) break; done.add(u);
      for (let v = 0; v < A.length; v++) if (!done.has(v)) worst[v] = Math.min(worst[v], Math.max(worst[u], gap(A[u], A[v])));
    }
    A.forEach((a, i) => { if (!(worst[i] <= R.airGapMax)) fail('-', `${a.name} at ${Math.round(a.x)},${Math.round(a.z)}: the longest swim on the way from Port Coral is ${Math.round(worst[i])} blocks (max ${R.airGapMax})`); });
    const toAir = (x, z) => Math.min(...A.map((a) => Math.max(0, Math.hypot(x - a.x, z - a.z) - a.R)));
    const T = [];
    const k = world.npcSpots.keeper3; if (k) T.push(['Captain Marlo', k[0], k[2]]);
    if (world.temples.water) T.push(['the Temple of Water altar', world.temples.water.x, world.temples.water.z]);
    for (const [i, l] of (world.lairs[3] || []).entries()) T.push([`lair 3-${i}`, l.x, l.z]);
    const ar = world.arenas[3]; if (ar) { T.push(['the guardian spawn', (ar.spawn || [ar.x])[0], (ar.spawn || [0, 0, ar.z])[2]]); ar.nodes.forEach((n, i) => T.push([`ship's bell ${i + 1}`, n.x, n.z])); }
    if (world.rifts && world.rifts[3]) T.push(['the Storm Rift', world.rifts[3].x, world.rifts[3].z]);
    if (world.vaults && world.vaults[3] && world.vaults[3].chest) T.push(['the Twin Seal vault', world.vaults[3].chest.x, world.vaults[3].chest.z]);
    for (const w of world.waystones) if (world.zoneAt(w.x, w.z) === 3) T.push([`waystone ${w.id}`, w.x, w.z]);
    for (const c of world.chests || []) if (world.zoneAt(c.x, c.z) === 3) T.push([`chest ${c.id}`, c.x, c.z]);
    let far = 0, fn = '';
    for (const [n, x, z] of T) { const d = toAir(x, z); if (d > far) { far = d; fn = n; } if (d > R.airGapMax / 2) fail('-', `${n} at ${Math.round(x)},${Math.round(z)} is ${Math.round(d)} blocks from the nearest air (max ${R.airGapMax / 2})`); }
    console.log(`breath budget: ${A.length} airs, longest swim between airs on the way ${Math.round(Math.max(...worst))} (max ${R.airGapMax}); ${T.length} zone 3 targets, furthest from air ${Math.round(far)} (${fn})`);
  }
}

// ---- 5. the chain as a table
if (args.has('--table')) {
  const where = (s) => s.where || '';
  console.log('\n| # | Ch | Goal | Where | Hint |\n|---|---|---|---|---|');
  quest.forEach((s, i) => console.log(`| ${i} | ${(s.ch ?? 0) + 1} | ${s.text.replace(/\|/g, '/')} | ${where(s)} | ${(s.hint || '').replace(/\|/g, '/')} |`));
}
console.log(`\n${quest.length} story steps, ${fails} failure(s), ${warns} warning(s)`);
process.exit(fails ? 1 : 0);
