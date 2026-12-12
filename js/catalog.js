// Adventure of Dimensions — the Item Catalogue's data: every item in the game, what it does and WHERE TO FIND IT.
// Pure data, no DOM: js/catalogui.js draws it, tools/catalogcheck.mjs checks it in node (three.js mapped to js/vendor).
//
// Nothing here is a hand-typed item list. Sources are read from the real tables and rules:
//   shops        rpg.shopStock + data.SHOP_EXTRA (index 10 = Keeper Fen's Grove shop)
//   drops        rpg.rollDrops / chestLoot / riftLoot / vaultLoot, run many times with a seeded random (so the chances
//                are measured from the game's own code), ZONE_INFO monsters, mini bosses, guardians, SPECIAL titans, AVATARS
//   quests       data.buildQuest (story), SIDE, PARTY_QUESTS, activities STICKERS (journal)
//   arena        arena.reward / MILESTONES / MEDAL_SHOP / MILESTONE_PRICE
//   making       activities RECIPES (cooking), FISH + RODS (fishing), seeds (farming), world.GATHER (digging),
//                data.WING_TIERS (Aeris the Wingwright), rpg.newState (what a new hero starts with)
// A few rules live only inside main.js / activities.js functions (companion gear from bosses, titan charms, Star Hunt jar,
// Angler Gilly's bait). Those are in RUNTIME below, each with the exact source text it was read from: catalogcheck
// fails when that text is no longer in the file, so they cannot drift silently.
//
// API
//   buildCatalog()            -> { items: [entry], byId, cats: CATS, zones: ZONES }   (built once, cached)
//   entry = { id, icon, name, type, cat, kind, rarity, rarityName, color, tier, lvl, sortLvl, hero, heroName, desc,
//             stats: [line], fn: [[name, text]], sell, sources: [src], uses: [line], zones: [z], special }
//   src   = { kind, group, text, zone (number | 'arena' | null), npc (NPC key | null), chance ('always' | 'often' |
//             'sometimes' | 'rarely' | null), map: { zone, npc?, place? } | null }
//   ownInfo(P, entry) -> { n, worn, had, label }   what this hero has of it (bag, storage, worn, companion, mounts...)
//   zoneName(z), placeOf(z), npcName(key), npcZone(key)
import * as D from './data.js';
import * as R from './rpg.js';
import * as AR from './arena.js';
import * as ACT from './activities.js';
import * as FD from './fairdata.js';
import { GATHER, BLOCKS } from './world.js';

const { ITEMS, ZONE_INFO, STORY, CHAPTER, HEROES, HERO_ORDER, NPC_NAMES, RARITY, TIERS } = D;

// ------------------------------------------------------------------ categories (tabs) and maps
export const CATS = [
  { k: 'all', name: 'All' },
  { k: 'weapon', name: 'Weapons' },
  { k: 'armor', name: 'Armour' },
  { k: 'charm', name: 'Charms' },
  { k: 'potion', name: 'Potions' },
  { k: 'material', name: 'Materials' },
  { k: 'pet', name: 'Companion' },
  { k: 'ride', name: 'Mounts & Wings' },
  { k: 'farm', name: 'Farm & Fish' },
  { k: 'fair', name: 'Fair prizes' },
  { k: 'special', name: 'Special' },
];
// the maps, in story order, plus the Battle Arena (it has no ZONE_INFO dimension: its gate is in Valley City)
export const ZONES = [...STORY.map((z) => ({ z, name: zoneName(z), place: placeOf(z), lvl: D.zoneLevel(z) })),
  { z: 'arena', name: 'Battle Arena', place: 'Valley City', lvl: AR.ARENA_LVL }];
export function zoneName(z) { return z === 'arena' ? 'Battle Arena' : ((ZONE_INFO[z] || {}).name || '').replace('Dimension of ', ''); }
// the Valley's town is called Valley City almost everywhere in the game (ZONE_INFO says Valley Village)
export function placeOf(z) { return z === 'arena' || z === 0 ? 'Valley City' : (ZONE_INFO[z] || {}).place || ''; }

// NPC key -> the dimension they stand in (keepers, merchants, scouts and innkeepers carry the zone in their key)
export function npcZone(key) { const m = /^(?:keeper|merchant|scout|inn)(\d)$/.exec(key || ''); return m ? +m[1] : 0; }
const EXTRA_NPC = { angler: 'Angler Gilly', fairkeeper: 'Fair Keeper Wren' }; // added by js/activities.js (H.addNpc('angler', 'Angler Gilly', ...))
export function npcName(key) {
  const m = /^keeper(\d)$/.exec(key || '');
  if (m && ZONE_INFO[+m[1]] && !NPC_NAMES[key]) return ZONE_INFO[+m[1]].keeper;
  return NPC_NAMES[key] || EXTRA_NPC[key] || key;
}
// shops past the ten dimensions: SHOP_EXTRA index -> the NPC who runs it
export const SHOP_NPC = { 10: 'petkeeper' };
const SHOP_PLACE = { petkeeper: 'the Companion Grove in Valley City' };

// ------------------------------------------------------------------ rules that live inside runtime functions
// evidence: [file, exact text] that tools/catalogcheck.mjs looks for, so a change there shows up as a failed check
export const RUNTIME = {
  petGear: { file: 'js/main.js', text: "D.PET_GEAR_DROPS[kind === 'titan' || ev.z >= 5 && Math.random() < 0.4 ? 'epic' : 'rare']" },
  petGearChance: { file: 'js/main.js', text: "Math.random() < (kind === 'boss' ? 0.25 : kind === 'titan' ? 0.3 : 0.1)" },
  titanCharm: { file: 'js/main.js', text: "sp.accessory && ITEMS[sp.accessory] && (P.minis[key] === 1 || Math.random() < 0.1)" },
  treat: { file: 'js/main.js', text: "Math.random() < 0.04) dropLoot(pos, 'item', { id: 'pet_treat', n: 1 })" },
  starJar: { file: 'js/activities.js', text: "pick = [['bait_glow*3'], ['seed_starfruit*2'], [D.brewId('lucky', L)], [D.brewId('scholar', L)], ['pet_treat*3'], [D.brewId('swift', L) + '*2']]" },
  anglerStart: { file: 'js/activities.js', text: "P.fish.rod = 1; R.addItem(P, 'bait_worm', 8)" },
  anglerWorms: { file: 'js/activities.js', text: "this.buyBait('bait_worm', 5, 15, n)" },
  anglerGlow: { file: 'js/activities.js', text: "this.buyBait('bait_glow', 3, 60, n)" },
  catchOfDay: { file: 'js/activities.js', text: "items: ['bait_glow*2'] }" },
  oldBoot: { file: 'js/activities.js', text: "if (j < 0.06) return { junk: 'boot' }" },
  rodShop: { file: 'js/activities.js', text: "for (let i = F.rod + 1; i < RODS.length; i++) {" },
  arenaMissed: { file: 'js/main.js', text: 'const missed = AR.MILESTONES.filter((m) => m.s <= best' },
  retiredLuna: { file: 'js/rpg.js', text: "Luna's early wings (wings_luna, 2.0) are gone" },
  shopFen: { file: 'js/main.js', text: "openUI('shop', { zone: 10, npc: n.name })" },
  wingwright: { file: 'js/main.js', text: "openUI('wings', { npc: n.name })" },
  cookPots: { file: 'js/activities.js', text: 'Cook at the big pot in Baker Suli' },
  bubbleTap: { file: 'js/survival.js', text: "'Bubble Tap: a free Bubble Brew today'" },
  bubbleKiosk: { file: 'js/survival.js', text: 'for (const k of S.kiosks || []) add(k.x, k.y, k.z, 2.6, `Buy a Bubble Brew (${SW_RULES.brewPrice} coins)`' },
};
// items that exist in ITEMS but can no longer be had (kept so old saves load)
export const RETIRED = ['wings_luna'];

// ------------------------------------------------------------------ helpers
const rnd32 = (seed) => () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const short = (n) => String(n || '').split(',')[0];
const plural = (n) => (/(s|sh|ch)$/.test(n) ? n + 'es' : /[^aeiou]y$/.test(n) ? n.slice(0, -1) + 'ies' : n + 's');
const list = (a) => (a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]);
export function chanceWord(p) { return p >= 0.99 ? 'always' : p >= 0.4 ? 'often' : p >= 0.1 ? 'sometimes' : 'rarely'; }
const inZone = (z) => (z === 0 ? 'in the Valley' : `in the ${zoneName(z)}`);
const npcAt = (key) => { const z = npcZone(key); return `${npcName(key)} at ${SHOP_PLACE[key] || placeOf(z)}`; };
const SAMPLE_HEROES = ['leo', 'rokh']; // one hero who wears Mail and one who wears Garb: together they cover every drop rule
// a sampled id for one hero -> the ids for every hero (weapons are per hero; armour already differs by Mail / Garb)
function expand(id) { const m = /^w_(?:leo|rokh)_(\d+g?)$/.exec(id); return m ? HERO_ORDER.map((h) => `w_${h}_${m[1]}`) : [id]; }
// reward token ('W:3', 'WG:3', 'A:3', 'HEAL', 'id*n') -> item ids for every hero. lvl: the hero's level when it is handed out
function tokIds(tok, lvl = 1) {
  const a = String(tok).split('*')[0], m = /^(W|WG|A):(\d+)/.exec(a);
  if (a === 'HEAL') return [D.healId(lvl)];
  if (!m) return [a];
  if (m[1] === 'W') return HERO_ORDER.map((h) => `w_${h}_${m[2]}`);
  if (m[1] === 'WG') return HERO_ORDER.map((h) => `w_${h}_${m[2]}g`);
  return [`a_${m[2]}_m`, `a_${m[2]}_g`];
}
// run a loot function many times and measure how often each item turns up: fn(P, rnd) -> [{id}] | [tokens]
function sample(fn, n, seed, P = null) {
  const out = new Map(); // id -> the best chance any sample hero had (a hero only ever rolls for their own weapon)
  for (const h of SAMPLE_HEROES) {
    const PP = { ...(P || {}), hero: h, level: (P && P.level) || 100 }, rnd = rnd32(seed), hits = new Map();
    for (let i = 0; i < n; i++) {
      const seen = new Set();
      for (const x of fn(PP, rnd) || []) {
        const id = typeof x === 'string' ? R.resolveReward(PP, x).id : Array.isArray(x) ? x[0] : x.id;
        for (const e of expand(id)) seen.add(e);
      }
      for (const id of seen) hits.set(id, (hits.get(id) || 0) + 1);
    }
    for (const [id, k] of hits) out.set(id, Math.max(out.get(id) || 0, k / n));
  }
  return out;
}

// ------------------------------------------------------------------ the build
let CACHE = null;
export function buildCatalog() {
  if (CACHE) return CACHE;
  const E = {}, add = (id, src) => { if (E[id]) E[id].sources.push(src); };
  const use = (id, text) => { if (E[id] && !E[id].uses.includes(text)) E[id].uses.push(text); };

  // ---- every item
  for (const id in ITEMS) {
    if (RETIRED.includes(id)) continue;
    const it = ITEMS[id]; if (!it || !it.name) continue;
    E[id] = entryOf(id, it);
  }

  // ---- shops
  const shops = new Map(); // id -> Map(shopIdx -> note)
  const shopAdd = (idx, id, note) => { if (!shops.has(id)) shops.set(id, new Map()); const m = shops.get(id); if (!m.has(idx) || (m.get(idx) && !note)) m.set(idx, note || ''); };
  for (let z = 0; z < ZONE_INFO.length; z++) {
    for (const h of HERO_ORDER) {
      if (z === 0) {
        for (let pr = 0; pr < D.TIER_COUNT; pr++) for (const id of R.shopStock({ hero: h, level: 1 }, 0, pr)) shopAdd(0, id, pr ? `once you reach Chapter ${pr + 1}` : '');
        for (const L of [1, 20, 40, 50, 60, 80]) for (const id of R.shopStock({ hero: h, level: L }, 0, 0)) shopAdd(0, id, L > 1 ? `from level ${L}` : '');
      } else for (const id of R.shopStock({ hero: h, level: 1 }, z, 0)) shopAdd(z, id, '');
    }
  }
  for (let i = ZONE_INFO.length; i < D.SHOP_EXTRA.length; i++) for (const id of R.shopStock({ hero: 'leo', level: 1 }, i, 0)) shopAdd(i, id, '');
  for (const [id, m] of shops) for (const [idx, note] of m) {
    const it = ITEMS[id]; if (!it) continue;
    const npc = idx < ZONE_INFO.length ? 'merchant' + idx : SHOP_NPC[idx] || null, z = npc ? npcZone(npc) : 0;
    const who = npc ? npcAt(npc) : 'a shop';
    add(id, { kind: 'shop', group: 'shop', zone: z, npc, chance: null, price: it.price,
      text: `Buy from ${who} for ${it.price} coins${note ? ` (${note})` : ''}`, map: { zone: z, npc } });
  }

  // ---- what a new hero starts with
  for (const h of HERO_ORDER) {
    const P = R.newState(h);
    for (const e of [...Object.values(P.equip), ...P.bag]) if (e && E[e.id] && !E[e.id].sources.some((s) => s.kind === 'start'))
      add(e.id, { kind: 'start', group: 'quest', zone: null, npc: null, chance: null, text: 'Every new hero starts with it', map: null });
  }

  // ---- monsters: their own drop, then what any monster of the dimension can drop
  const KIND_N = { mob: 3000, mini: 1200, boss: 1200, titan: 1200, avatar: 1200 };
  const dropsOf = (def, z, kind, n = KIND_N[kind]) => sample((P, rnd) => R.rollDrops(P, def, z, kind, rnd), n, 7 + z * 31 + kind.length);
  for (let z = 0; z < ZONE_INFO.length; z++) {
    const zi = ZONE_INFO[z];
    const mobs = [...zi.mobs.map((m) => ({ m, where: inZone(z) })), ...((D.SPECIAL[z] && D.SPECIAL[z].mobs) || []).map((m) => ({ m, where: `in the ${m.lair} (${zoneName(z)})` }))];
    for (const { m, where } of mobs) if (m.drop && E[m.drop]) {
      const p = dropsOf(m, z, 'mob', 300).get(m.drop) || 0; // only this monster's own drop is read here
      add(m.drop, { kind: 'mob', group: 'drop', zone: z, npc: null, chance: chanceWord(p), text: `${plural(m.name)} ${where}${m.night ? ' (they come out at night)' : ''}`, map: { zone: z } });
    }
    for (const [id, p] of dropsOf({}, z, 'mob')) add(id, { kind: 'zonemob', group: 'drop', zone: z, npc: null, chance: chanceWord(p), zt: 'Any monster in the {Z}', text: `Any monster ${inZone(z)}`, map: { zone: z } });
    const minis = zi.minis.map((m) => short(m.name));
    for (const [id, p] of dropsOf({}, z, 'mini')) add(id, { kind: 'mini', group: 'boss', zone: z, npc: null, chance: chanceWord(p), text: `Mini bosses ${inZone(z)}: ${list(minis)}`, map: { zone: z } });
    const b = zi.boss;
    for (const [id, p] of dropsOf({}, z, 'boss')) add(id, { kind: 'boss', group: 'boss', zone: z, npc: null, chance: chanceWord(p), text: `Guardian ${b.name}${b.arena ? ` (${b.arena.name})` : ''}`, map: { zone: z, place: b.arena && b.arena.name } });
    const sp = D.SPECIAL[z];
    if (sp && sp.boss) {
      for (const [id, p] of dropsOf({}, z, 'titan')) add(id, { kind: 'titan', group: 'boss', zone: z, npc: null, chance: chanceWord(p), text: `Titan ${sp.boss.name} in the ${sp.boss.lair} (bring a party!)`, map: { zone: z, place: sp.boss.lair } });
      if (sp.accessory) add(sp.accessory, { kind: 'titan', group: 'boss', zone: z, npc: null, chance: null, rule: 'titanCharm', text: `Titan ${sp.boss.name} in the ${sp.boss.lair}: always the first time you beat it, then sometimes`, map: { zone: z, place: sp.boss.lair } });
    }
  }
  for (const e in D.AVATARS) {
    const a = D.AVATARS[e], z = a.zone;
    for (const [id, p] of dropsOf({}, z, 'avatar')) add(id, { kind: 'avatar', group: 'boss', zone: z, npc: null, chance: chanceWord(p), text: `${a.name} at the ${D.TEMPLE_NAME[e]} (${zoneName(z)})`, map: { zone: z, place: D.TEMPLE_NAME[e] } });
  }
  // companion gear from guardians, mini bosses and titans (main.js creditKill, RUNTIME.petGear)
  { const rare = D.PET_GEAR_DROPS.rare || [], epic = D.PET_GEAR_DROPS.epic || [];
    for (const id of rare) add(id, { kind: 'petdrop', group: 'boss', zone: null, npc: null, chance: 'rarely', rule: 'petGear', text: 'Guardians and mini bosses, when your Companion is with you', map: null });
    for (const id of epic) add(id, { kind: 'petdrop', group: 'boss', zone: null, npc: null, chance: 'rarely', rule: 'petGear', text: `Titans, and guardians and mini bosses from the ${zoneName(5)} onwards, when your Companion is with you`, map: null });
    add('pet_treat', { kind: 'zonemob', group: 'drop', zone: null, npc: null, chance: 'rarely', rule: 'treat', text: 'Any monster, while your Companion is out', map: null }); }

  // the Sunken Sea (js/survival.js): the Bubble Tap in Port Coral and the brew kiosk in Driftwood Bell
  add('potion_breath', { kind: 'shop', group: 'shop', zone: 3, npc: null, chance: null, rule: 'bubbleKiosk', price: ITEMS.potion_breath.price, text: `Buy at the brew kiosk in Driftwood Bell, the air dome out in the Sunken Sea, for ${ITEMS.potion_breath.price} coins`, map: { zone: 3, place: 'Driftwood Bell' } });
  add('potion_breath', { kind: 'free', group: 'shop', zone: 3, npc: null, chance: null, rule: 'bubbleTap', text: 'One free each day from the Bubble Tap on the dock of Port Coral', map: { zone: 3, place: 'Port Coral' } });

  // ---- treasure: chests, Storm Rifts, Twin Seal vaults
  for (let z = 0; z < ZONE_INFO.length; z++) {
    const sm = (fn, n, P) => sample((PP, rnd) => fn(PP, rnd).items, n, 99 + z * 13, P);
    for (const [id, p] of sm((P, rnd) => R.chestLoot(P, z, rnd), 1000)) add(id, { kind: 'chest', group: 'treasure', zone: z, npc: null, chance: chanceWord(p), zt: 'Treasure chests in the {Z}', text: `Treasure chests ${inZone(z)}`, map: { zone: z } });
    for (const [id, p] of sm((P, rnd) => R.riftLoot(P, z, true, rnd), 1000, { level: 100 })) add(id, { kind: 'rift', group: 'treasure', zone: z, npc: null, chance: chanceWord(p), zt: 'Storm Rifts in the {Z} (with friends)', text: `Storm Rifts ${inZone(z)} (with friends)`, map: { zone: z } });
    for (const [id, p] of sm((P, rnd) => R.vaultLoot(P, z, rnd), 1000)) add(id, { kind: 'vault', group: 'treasure', zone: z, npc: null, chance: chanceWord(p), zt: 'Twin Seal vaults in the {Z} (with a friend)', text: `Twin Seal vaults ${inZone(z)} (with a friend)`, map: { zone: z } });
  }
  // Little Pip's Star Hunt jar (activities pickStar, RUNTIME.starJar): one of these, by the day
  for (const id of ['bait_glow', 'seed_starfruit', 'pet_treat', ...[1, 20, 40, 60, 80].flatMap((L) => ['lucky', 'scholar', 'swift'].map((f) => D.brewId(f, L)))])
    add(id, { kind: 'star', group: 'treasure', zone: 0, npc: 'v2', chance: 'sometimes', rule: 'starJar', text: `Star Jar: find all five of Little Pip's lucky stars in Valley City`, map: { zone: 0, npc: 'v2' } });

  // ---- story quest
  const quest = D.buildQuest();
  quest.forEach((s) => {
    if (!s.items) return;
    const z = s.zone != null ? s.zone : STORY[s.ch] != null ? STORY[s.ch] : 0, lvl = s.lv || D.zoneLevel(STORY[s.ch] || 0);
    const npc = s.type === 'talk' ? s.npc : null;
    const what = s.type === 'boss' ? `beat ${short(ZONE_INFO[s.zone].boss.name)}` : npc ? `from ${npcName(npc)}` : s.text;
    for (const tok of s.items) for (const id of tokIds(tok, lvl))
      add(id, { kind: 'story', group: 'quest', zone: npc ? npcZone(npc) : z, npc, chance: null, text: `Story, ${D.CHAPTER_NAMES[s.ch] || 'Chapter ' + (s.ch + 1)}: ${what}`, map: npc ? { zone: npcZone(npc), npc } : { zone: z } });
  });
  // ---- side quests (items handed over at the start count too)
  for (const q of D.SIDE) {
    const z = q.zone != null ? q.zone : npcZone(q.giver), lvl = Math.max(q.lvl || 1, D.zoneLevel(z));
    const toks = [...((q.reward && q.reward.items) || []).map((t) => [t, '']), ...(q.give || []).map((t) => [t, ' (given when you start it)'])];
    for (const [tok, note] of toks) for (const id of tokIds(tok, lvl))
      add(id, { kind: 'side', group: 'quest', zone: npcZone(q.giver), npc: q.giver, chance: null, text: `Side quest "${q.name}" from ${npcAt(q.giver)}${note}`, map: { zone: npcZone(q.giver), npc: q.giver } });
    if (q.type === 'collect' && q.item) use(q.item, `Side quest "${q.name}": bring ${q.n} to ${npcName(q.giver)}`);
  }
  // ---- party quests and journal stickers. A potion "that matches your level" (HEAL, healId / brewId of the hero's level)
  // is not one item: those are gathered into one line per potion instead of one line per quest.
  const graded = new Map(); // id -> how many quests / stickers hand it out
  const levelSet = (fn) => { const per = [1, 20, 40, 60, 80].map((L) => new Set(fn(L))); return { fixed: [...per[0]].filter((id) => per.every((s) => s.has(id))), lvl: [...new Set(per.flatMap((s) => [...s]))].filter((id) => !per.every((s) => s.has(id))) }; };
  for (const q of D.PARTY_QUESTS) {
    const { fixed, lvl } = levelSet((L) => ((q.reward && q.reward.items) || []).flatMap((tok) => tokIds(tok, L)));
    for (const id of fixed) add(id, { kind: 'party', group: 'quest', zone: null, npc: null, chance: null, text: `Party quest "${q.name}" (play with friends)`, map: null });
    for (const id of lvl) graded.set(id, (graded.get(id) || 0) + 1);
  }
  for (const s of ACT.STICKERS) {
    const { fixed, lvl } = levelSet((L) => ((s.reward({ level: L, hero: 'leo' }) || {}).items || []).flatMap((tok) => tokIds(tok, L)));
    for (const id of fixed) add(id, { kind: 'sticker', group: 'quest', zone: null, npc: null, chance: null, text: `Journal sticker "${s.name}": ${s.desc.charAt(0).toLowerCase() + s.desc.slice(1)}`, map: null });
    for (const id of lvl) graded.set(id, (graded.get(id) || 0) + 1);
  }
  for (const [id, k] of graded) if (ITEMS[id] && ITEMS[id].lvl != null)
    add(id, { kind: 'sticker', group: 'quest', zone: null, npc: null, chance: null, text: `${k} journal stickers and party quests give the grade that matches your level (level ${ITEMS[id].lvl}+)`, map: null });

  // ---- Battle Arena
  { const range = new Map(); // id -> [first stage, last stage]
    for (let s = 1; s <= AR.MAX_STAGE; s++) {
      const rnd = rnd32(s * 17);
      for (const streak of [1, 5, 10]) for (let k = 0; k < 6; k++) for (const [id] of AR.reward(s, true, streak, rnd).items) { const r = range.get(id); if (!r) range.set(id, [s, s]); else { r[0] = Math.min(r[0], s); r[1] = Math.max(r[1], s); } }
    }
    for (const [id, [a, b]] of range) add(id, { kind: 'arena', group: 'arena', zone: 'arena', npc: 'arenamaster', chance: null, text: `Battle Arena prize, stages ${a} to ${b} (level ${AR.ARENA_LVL}+)`, map: { zone: 0, npc: 'arenamaster' } });
    for (const m of AR.MILESTONES) {
      add(m.id, { kind: 'arena', group: 'arena', zone: 'arena', npc: 'arenamaster', chance: 'always', text: `Battle Arena: win stage ${m.s} for the first time`, map: { zone: 0, npc: 'arenamaster' } });
      add(m.id, { kind: 'medal', group: 'arena', zone: 'arena', npc: 'arenamaster', chance: null, rule: 'arenaMissed', medals: AR.MILESTONE_PRICE(m.s), text: `${npcName('arenamaster')} sells it for ${AR.MILESTONE_PRICE(m.s)} Arena Medals once you are past stage ${m.s}`, map: { zone: 0, npc: 'arenamaster' } });
    }
    for (const [id, n, cost] of AR.MEDAL_SHOP) add(id, { kind: 'medal', group: 'shop', zone: 'arena', npc: 'arenamaster', chance: null, medals: cost, text: `${npcName('arenamaster')}'s medal shop in Valley City: ${n > 1 ? n + ' for ' : ''}${cost} Arena Medals`, map: { zone: 0, npc: 'arenamaster' } }); }

  // ---- making things: cooking, farming, digging, fishing, wings
  const ingName = (t) => { const m = /^fish:(\d)$/.exec(t); return m ? ['any fish', 'an uncommon fish or better', 'a rare fish or better', 'a legendary fish'][+m[1]] : (ITEMS[t] || {}).name || t; };
  for (const r of ACT.RECIPES) {
    const ing = r.ing.map(([t, n]) => (/^fish:/.test(t) ? (n > 1 ? `${n} × ${ingName(t)}` : ingName(t)) : `${n} ${ingName(t)}`));
    add(r.out, { kind: 'cook', group: 'make', zone: 0, npc: 'v5', chance: null, rule: 'cookPots', text: `Cook it from ${list(ing)} (Baker Suli's pot, or the pot in the Heroes' Hall kitchen)`, map: { zone: 0, npc: 'v5' } });
    for (const [t] of r.ing) { const m = /^fish:(\d)$/.exec(t); if (m) { for (const f of ACT.FISH) if (f.rarity >= +m[1]) use(f.id, `Cooking: ${r.name}`); } else use(t, `Cooking: ${r.name}`); }
  }
  for (const id in ITEMS) { const it = ITEMS[id]; if (it.type === 'seed' && it.gives) {
    add(it.gives, { kind: 'farm', group: 'make', zone: 0, npc: 'v1', chance: null, text: `Grow it from ${it.name} in the farm plots of Valley City (about ${Math.ceil(it.grow / 60)} minutes)`, map: { zone: 0, npc: 'v1' } });
    use(id, `Plant it to grow ${(ITEMS[it.gives] || {}).name}`); } }
  { const byItem = new Map(); for (const b in GATHER) { const id = GATHER[b], nm = (BLOCKS[b] || {}).name; if (!nm) continue; if (!byItem.has(id)) byItem.set(id, []); if (!byItem.get(id).includes(nm)) byItem.get(id).push(nm); }
    for (const [id, names] of byItem) add(id, { kind: 'gather', group: 'make', zone: null, npc: null, chance: null, text: `Dig ${list(names)} blocks with your dig tool`, map: null }); }
  for (const f of ACT.FISH) {
    const rod = ACT.RODS.findIndex((r) => r && r.max >= f.rarity && (f.fluid !== 'lava' || r.lava));
    const when = f.time === 'day' ? ', in the daytime' : f.time === 'night' ? ', at night' : '';
    for (const z of f.zones) { const zt = `Fish ${f.fluid === 'lava' ? 'in lava pools ' : ''}in the {Z}${when} (${rod > 1 && ACT.RODS[rod] ? ACT.RODS[rod].name + ' or better' : 'any rod'})`;
      add(f.id, { kind: 'fish', group: 'make', zone: z, npc: null, chance: null, zt, text: zt.replace('{Z}', zoneName(z)), map: { zone: z } }); }
  }
  add('junk_boot', { kind: 'fish', group: 'make', zone: null, npc: null, chance: 'rarely', rule: 'oldBoot', text: 'Fished up from any water now and then', map: null });
  ACT.RODS.forEach((r, i) => {
    if (!r) return;
    if (i === 1) add('rod_1', { kind: 'gift', group: 'shop', zone: 0, npc: 'angler', chance: null, rule: 'anglerStart', text: 'Angler Gilly by the south gate of Valley City gives it to you (with 8 Wiggly Worms)', map: { zone: 0, npc: 'angler' } });
    else add('rod_' + i, { kind: 'shop', group: 'shop', zone: 0, npc: 'angler', chance: null, rule: 'rodShop', price: r.price, text: `Buy from Angler Gilly for ${r.price} coins (level ${r.lvl}${r.species ? `, ${r.species} kinds of fish in your Fish Book` : ''})`, map: { zone: 0, npc: 'angler' } });
  });
  add('bait_worm', { kind: 'gift', group: 'shop', zone: 0, npc: 'angler', chance: null, rule: 'anglerStart', text: 'Angler Gilly gives you 8 with your first rod', map: { zone: 0, npc: 'angler' } });
  add('bait_worm', { kind: 'shop', group: 'shop', zone: 0, npc: 'angler', chance: null, rule: 'anglerWorms', text: 'Buy from Angler Gilly: 5 for 15 coins', map: { zone: 0, npc: 'angler' } });
  add('bait_glow', { kind: 'shop', group: 'shop', zone: 0, npc: 'angler', chance: null, rule: 'anglerGlow', text: 'Buy from Angler Gilly: 3 for 60 coins', map: { zone: 0, npc: 'angler' } });
  add('bait_glow', { kind: 'side', group: 'quest', zone: 0, npc: 'angler', chance: null, rule: 'catchOfDay', text: 'Bring Angler Gilly her Catch of the Day', map: { zone: 0, npc: 'angler' } });
  for (const f of ACT.FISH) use(f.id, 'Angler Gilly may ask for it as the Catch of the Day');
  // wings: the first pair at level 30, then Aeris the Wingwright grows them (rpg.grantWings / upgradeWings)
  D.WING_TIERS.forEach((w, t) => {
    if (!w) return;
    if (!w.cost) { add(w.id, { kind: 'level', group: 'quest', zone: null, npc: null, chance: null, text: `Every hero grows them at level ${w.lvl}`, map: null }); return; }
    const prev = ITEMS[D.WING_TIERS[t - 1].id].name, mats = w.cost.mats.map(([id, n]) => `${n} ${ITEMS[id].name}`);
    add(w.id, { kind: 'craft', group: 'make', zone: 0, npc: 'wingwright', chance: null, rule: 'wingwright', text: `${npcName('wingwright')} in Valley City grows your ${prev} into these: level ${w.lvl}, ${w.cost.coins} coins, ${list(mats)}`, map: { zone: 0, npc: 'wingwright' } });
    for (const [id, n] of w.cost.mats) use(id, `${npcName('wingwright')} needs ${n} to make ${ITEMS[w.id].name}`);
  });

  // the Castle Fair's Prize Booth (js/fairdata.js PRIZES): fixed ticket prices, Fair Tickets come from the booth games
  for (const p of FD.PRIZES) add(p.id, { kind: 'fair', group: 'shop', zone: 0, npc: 'fairkeeper', chance: null, tickets: p.price, text: `Castle Fair, Prize Booth: ${p.n > 1 ? p.n + ' for ' : ''}${p.price} Fair Tickets (win them at the booth games)`, map: { zone: 0, npc: 'fairkeeper' } });

  // ---- what things are used for
  { const tiersOf = {}; D.ENH_ORE.forEach((o, t) => { (tiersOf[o] ||= []).push(TIERS[t]); });
    for (const o in tiersOf) use(o, `${npcName('smith')} uses it to make ${list(tiersOf[o])} weapons and armour stronger`); }
  for (const id in E) {
    const it = ITEMS[id];
    if (it.use && it.use.pet) use(id, 'Feed it to your Companion for companion XP');
    if (it.type === 'material' && !it.fish && !/^rod_|^bait_/.test(id)) use(id, 'Any merchant buys it');
    if (it.fish) use(id, 'Cook it, or sell it to any merchant');
    if (it.type === 'mount') use(id, 'Learn it once: the mount is yours for good');
    if (it.type === 'petgear') use(id, `Your Companion wears it (${D.PET_SLOT_NAME[it.slot]})`);
  }

  // ---- finish
  const items = Object.values(E);
  for (const e of items) {
    const seen = new Set(); e.sources = e.sources.filter((s) => { const k = s.kind + '|' + s.text; if (seen.has(k)) return false; seen.add(k); return true; });
    // the same thing in several dimensions ("Treasure chests in the Valley", "... in the Woods") becomes one line
    const merged = new Map(), out = [];
    for (const s of e.sources) {
      if (!s.zt) { out.push(s); continue; }
      const k = s.kind + '|' + s.zt + '|' + s.chance, m = merged.get(k);
      if (m) { m.zoneList.push(s.zone); continue; }
      const c = { ...s, zoneList: [s.zone] }; merged.set(k, c); out.push(c);
    }
    for (const c of merged.values()) {
      c.zoneList.sort((a, b) => zoneOrder(a) - zoneOrder(b)); c.zone = c.zoneList[0]; c.map = { zone: c.zone };
      c.text = c.zoneList.length >= ZONE_INFO.length ? c.zt.replace('in the {Z}', 'in every dimension') : c.zt.replace('{Z}', list(c.zoneList.map(zoneName)));
    }
    for (const s of out) { if (!s.zoneList) s.zoneList = s.zone != null ? [s.zone] : []; delete s.zt; }
    e.sources = out;
    e.sources.sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || zoneOrder(a.zone) - zoneOrder(b.zone));
    e.zones = [...new Set(e.sources.flatMap((s) => s.zoneList))].sort((a, b) => zoneOrder(a) - zoneOrder(b));
    const zl = e.zones.filter((z) => typeof z === 'number').map((z) => D.zoneLevel(z));
    e.sortLvl = e.lvl > 1 ? e.lvl : zl.length ? Math.min(...zl) : e.lvl || 1;
    e.special = !!e.sources.length && !e.sources.some((s) => s.group === 'shop' || s.group === 'make' || s.kind === 'mob' || s.kind === 'zonemob' || s.kind === 'start' || s.kind === 'chest');
  }
  const order = Object.keys(TYPE_NAME);
  items.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || a.sortLvl - b.sortLvl || (a.tier || 0) - (b.tier || 0) || a.name.localeCompare(b.name));
  CACHE = { items, byId: Object.fromEntries(items.map((e) => [e.id, e])), cats: CATS, zones: ZONES };
  return CACHE;
}
export const GROUPS = { shop: 'Buy it', drop: 'Monsters drop it', boss: 'Bosses drop it', make: 'Make, grow, dig or fish it', treasure: 'Treasure', quest: 'Quest and journal rewards', arena: 'Battle Arena' };
const GROUP_ORDER = Object.keys(GROUPS);
const zoneOrder = (z) => (z === 'arena' ? 50 : z == null ? 60 : CHAPTER[z] ?? 40);

// ------------------------------------------------------------------ one item's card data
const TYPE_NAME = { prize: 'Fair prize', weapon: 'Weapon', armor: 'Armour', helmet: 'Helmet', mask: 'Mask', boots: 'Boots', accessory: 'Charm', consumable: 'Potion', petgear: 'Companion gear', mount: 'Mount', wings: 'Wings', seed: 'Seeds', material: 'Material' };
export function catOf(it, id) {
  if (it.fair) return 'fair';
  if (it.type === 'weapon') return 'weapon';
  if (['armor', 'helmet', 'mask', 'boots'].includes(it.type)) return 'armor';
  if (it.type === 'accessory') return 'charm';
  if (it.type === 'petgear' || (it.use && it.use.pet)) return 'pet';
  if (it.type === 'mount' || it.type === 'wings') return 'ride';
  if (it.type === 'seed' || it.fish || it.meal || /^(rod_|bait_|junk_)/.test(id) || ['wheat', 'carrot', 'pumpkin', 'starfruit', 'cactus_fruit', 'glowcap'].includes(id)) return 'farm';
  if (it.type === 'consumable') return 'potion';
  return 'material';
}
function kindOf(it, id) {
  if (it.type === 'consumable') return it.meal ? 'Meal' : it.brew ? 'Brew' : it.use && it.use.cure ? 'Medicine' : it.potion ? 'Healing potion' : it.use && it.use.pet ? 'Companion food' : it.use && (it.use.home) ? 'Scroll' : it.use && it.use.effect ? 'Special potion' : 'Food';
  if (it.type === 'material') return it.fish ? 'Fish' : /^rod_/.test(id) ? 'Fishing rod' : /^bait_/.test(id) ? 'Bait' : /^ore_/.test(id) ? 'Ore' : /^m_/.test(id) ? 'Monster part' : 'Material';
  if (it.type === 'petgear') return `Companion ${D.PET_SLOT_NAME[it.slot] || 'gear'}`;
  if (it.type === 'weapon') return it.guardian ? 'Guardian weapon' : 'Weapon';
  if (it.type === 'armor') return it.style === 'm' ? 'Armour (Mail)' : 'Armour (Garb)';
  return TYPE_NAME[it.type] || it.type;
}
const pctTxt = (v) => Math.round(v * 100) + '%';
function statsOf(it) {
  const out = [];
  if (it.stats) out.push(...R.statLines(it.stats));
  if (it.type === 'petgear' && it.pst) for (const k in it.pst) out.push(`+${it.pst[k]}${D.PET_STAT_UNIT[k] || ''} ${D.PET_STAT_LABEL[k] || k}`);
  if (it.type === 'mount' && it.mspeed) out.push(`Runs ${it.mspeed}× as fast as walking`);
  if (it.use) {
    const u = it.use;
    if (u.heal) out.push(u.heal >= 1 ? 'Heals all your health' : `Heals ${pctTxt(u.heal)} of your health`);
    if (u.pet) out.push(`Companion XP: ${u.pet >= 1 ? 'more than a level' : 'a good chunk'}`);
  }
  if (it.type === 'seed') out.push(`Grows in about ${Math.ceil(it.grow / 60)} minutes, gives ${it.yield[0]} to ${it.yield[1]} ${(ITEMS[it.gives] || {}).name || ''}`);
  return out;
}
function entryOf(id, it) {
  const rar = Math.max(0, Math.min(RARITY.length - 1, it.rarity || 0));
  const fish = it.fish ? ACT.FISH_BY_ID[id] : null;
  return {
    id, icon: id, name: it.name, type: it.type, cat: catOf(it, id), kind: kindOf(it, id), rarity: rar, rarityName: fish ? ACT.RARITY_NAME[fish.rarity] : RARITY[rar].name, color: RARITY[rar].css,
    tier: it.tier != null ? TIERS[it.tier] : it.grade != null ? (D.GRADES[it.grade].name || 'Normal') + ' grade' : null,
    lvl: it.lvl || it.plvl || 1, needs: it.plvl ? `Companion level ${it.plvl}` : it.lvl > 1 ? `Level ${it.lvl}` : '', hero: it.hero || null, heroName: it.hero && HEROES[it.hero] ? HEROES[it.hero].name : '',
    desc: it.desc || '', stats: statsOf(it), fn: R.gearFnLines(it), sell: it.nosell || /^rod_/.test(id) ? null : R.sellPrice({ id, n: 1 }),
    sources: [], uses: [], zones: [], sortLvl: 1, special: false,
  };
}

// ------------------------------------------------------------------ what the hero has
function countIn(arr, id) { let n = 0; for (const e of arr || []) if (e && e.id === id) n += e.n || 1; return n; }
export function ownInfo(P, e) {
  if (!P || !e) return { n: 0, worn: false, had: false, label: '' };
  const it = ITEMS[e.id] || {};
  let n = countIn(P.bag, e.id) + countIn(P.stash, e.id), worn = false, had = false;
  for (const s in P.equip || {}) if (P.equip[s] && P.equip[s].id === e.id) { worn = true; n++; }
  const pg = P.pet && P.pet.gear; if (pg) for (const s in pg) if (pg[s] && pg[s].id === e.id) { worn = true; n++; }
  if (it.type === 'mount' && (P.mounts || []).includes(it.mount)) { worn = true; n = Math.max(n, 1); }
  const rod = /^rod_(\d)$/.exec(e.id); if (rod && P.fish && (P.fish.rod | 0) >= +rod[1]) { worn = true; n = Math.max(n, 1); }
  if (it.fish && P.fish && P.fish.caught && P.fish.caught[e.id]) had = true;
  if (it.fair && P.fair && P.fair.own && P.fair.own[e.id]) { worn = true; n = Math.max(n, 1); }
  if (it.meal && P.cook && P.cook.made) { const r = ACT.RECIPES.find((x) => x.out === e.id); if (r && P.cook.made[r.id]) had = true; }
  const label = worn ? (it.type === 'mount' || (it.fair && it.type === 'prize') ? 'Yours' : /^rod_/.test(e.id) ? 'Your rod' : 'Wearing it') : n ? `You have ${n}` : had ? 'Found before' : '';
  return { n, worn, had: had || n > 0, label };
}
