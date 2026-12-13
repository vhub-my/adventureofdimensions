// Adventure of Dimensions — RPG rules. Pure logic on the player state object `P` (no DOM, no three.js).
// Functions that change something return { ok, msg } unless noted. Persistent fields of P are listed in newState().
import {
  HEROES, ITEMS, ELEMENTS, ELEM_ORDER, MASTERY_XP, PASSIVES, MAX_RANK, rankCost, passiveCost, skillSpTo, passiveSpTo, SP_FULL, PASSIVE_ORDER, BAG_SIZE, STASH_SIZE, MAX_ENH, ENH_STEP, SELL_RATE,
  ENH_ORE, SHOP_EXTRA, ZONE_INFO, AVATARS, FEARS, SIDE, STAT_LABEL, STAT_UNIT, MAX_LEVEL, xpNeed, zoneLevel,
  CHAPTER, STORY, spForLevel, rankLevel, MASTERY_PER, PARTY_QUESTS, TIER_COUNT,
  COMPANIONS, HERO_PET, PET_NAMES, PET_MAX, petNeed, petStage, GRADES, gradeFor, healId, BREWS,
  PERK_STEPS, WPERK, WEAPON_PERKS_BY_STYLE, WEAPON_FINISHER, CHARGE, CHARGE_MOVE,
  GEAR_SLOTS, GEAR_FN, WING_TIERS, WING_LVL, PET_GEAR_SLOTS, PET_SLOT_NAME,
} from './data.js';
import { newCoach, fixCoach } from './lessons.js';
import { fixPet, petGearItem, petEnhCost, rankBlock, rankCost as petRankCost, rankOf, respecCost, bondStats, RANK, PET_AURA } from './petsyn.js';

const ok = (msg = '') => ({ ok: true, msg });
const no = (msg) => ({ ok: false, msg });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ state
// bag slots: BAG_SIZE for everyone; main.js raises it (GM_BAG_SIZE) for the game master account before the hero loads
let bagCap = BAG_SIZE;
export function setBagSize(n) { bagCap = Math.max(BAG_SIZE, n | 0); }
export const bagSize = () => bagCap;
// the bag grows by 10 slots at every 10 levels (30 at level 1, 40 at 10 ... 130 at 100); the game master's is bigger
export const BAG_PER_TEN = 10;
export const bagFor = (P) => Math.max(bagCap, BAG_SIZE + BAG_PER_TEN * Math.floor(((P && P.level) || 1) / 10));
// fit the bag to its size: grow it with empty slots; when it would shrink (a reset), items past the end move into
// empty bag slots, then storage, and only if both are full does the bag stay bigger. Returns slots gained (> 0 = grew)
export function fitBag(P) {
  const n = bagFor(P), was = Array.isArray(P.bag) ? P.bag.length : 0;
  let bag = (P.bag || []).map((e) => (e && ITEMS[e.id] ? e : null));
  while (bag.length < n) bag.push(null);
  if (bag.length > n) {
    const over = bag.slice(n).filter(Boolean); bag = bag.slice(0, n);
    for (const e of over) {
      let i = bag.indexOf(null); if (i >= 0) { bag[i] = e; continue; }
      i = P.stash ? P.stash.indexOf(null) : -1; if (i >= 0) { P.stash[i] = e; continue; }
      bag.push(e);
    }
  }
  P.bag = bag; return bag.length - was;
}
export function newState(hero) {
  const P = {
    hero, level: 1, xp: 0, sp: SP_FULL, coins: 0,
    elems: [HEROES[hero].elem], elem: HEROES[hero].elem, trials: [], mastery: { earth: 0, fire: 0, water: 0, wind: 0 },
    skills: [0, 0, 0, 0],                 // rank per slot, 0 = not learned yet (Trainer Hale teaches the first)
    passives: { vit: 0, pow: 0, focus: 0, haste: 0, attune: 0 },
    equip: { weapon: { id: `w_${hero}_0`, enh: 0 }, armor: null, accessory: null, wings: HEROES[hero].startWings ? { id: HEROES[hero].startWings, enh: 0 } : null, helmet: null, mask: null, boots: null },
    bag: new Array(bagCap).fill(null), stash: new Array(STASH_SIZE).fill(null),
    mounts: [], mount: null,              // owned mount kinds, selected kind
    side: {},                             // id -> { s: 1 active | 2 claimed, base }
    elites: {},                           // (v2, unused)
    minis: {},                            // 'zone-i' -> times that mini boss was beaten
    bosses: {},                           // zone -> times that guardian was beaten
    party: { kills: 0, combos: 0, rifts: 0, riftZones: [], vaults: 0, revives: 0, bosses: 0, minis: 0 }, partyDone: {}, // party quest counters, id -> 1 claimed
    vaults: {},                           // zone -> 1 when its Twin Seal treasure was taken
    riftDay: {},                          // zone -> dayKey of the last full Storm Rift reward
    track: null,                          // tracked side/party quest id
    bounty: null, bountyDone: {},         // active bounty, id -> dayKey claimed
    farm: new Array(8).fill(null),        // { seed, t } per plot (t = Date.now() when planted)
    counts: { kills: 0, chests: 0, harvests: 0, elites: 0, bounties: 0, deaths: 0, helps: 0 },
    buffs: [],                            // { k: 'atk'|'guard'|'speed'|'regen'|'xp', v, t } seconds left
    tips: {},
    coach: newCoach(),                    // Quill the coach (js/lessons.js): lessons done, settings
    pet: null,                            // { kind, name, lvl, xp, out, trainAt (ms), trains, syn, sp, ranks, gear, synT } (js/petsyn.js fixPet)
    book: {},                             // 'zone:code' -> kills (0 = seen)
    styles: {},                           // hero key -> Wardrobe style { skin, hair, hairStyle, outfit, trim, eyes } (indexes, see models.js HERO_STYLE)
    // activities (js/activities.js keeps the inner fields valid: fixActs)
    fish: { rod: 0, caught: {}, best: {}, total: 0, daily: null, dailyDone: 0 }, // fishing: rod tier, fish id -> count / best size, catch of the day
    cook: { made: {}, total: 0 },         // recipe id -> times cooked
    journal: { got: {}, seen: {} },       // sticker id -> 1 claimed / 1 announced
    stars: { day: -1, got: [], hunts: 0 }, // Little Pip's daily Star Hunt in Valley City
    quick: ['', ''],                      // the two quick-use slots: item ids pinned from the bag
    tickets: 0,                           // Fair Tickets (js/fairdata.js): won at the Castle Fair booth games, spent at the Prize Booth
    fair: { day: -1, today: 0, plays: 0, games: 0, best: {}, own: {}, held: '', frame: '' }, // the Castle Fair (fairdata fixFair keeps it valid)
  };
  addItem(P, 'potion_s', 2);
  return P;
}
// SP spent on skill and talent ranks, and the top-up that keeps spent + unspent at SP_FULL or more (everyone can max out)
export const spSpent = (P) => P.skills.reduce((n, r) => n + skillSpTo(r), 0) + PASSIVE_ORDER.reduce((n, k) => n + passiveSpTo((P.passives && P.passives[k]) || 0), 0);
export function topUpSp(P) { const want = SP_FULL - spSpent(P); if (!(P.sp >= want)) P.sp = Math.max(P.sp | 0, want); }
// fill in anything missing after loading an older save
export function fixState(P) {
  const d = newState(P.hero);
  for (const k in d) if (P[k] === undefined || P[k] === null && k !== 'mount' && k !== 'bounty') P[k] = d[k];
  for (const k of ['mastery', 'passives', 'counts', 'party']) P[k] = { ...d[k], ...P[k] };
  P.skills = P.skills.map((r) => clamp(r | 0, 0, MAX_RANK));
  topUpSp(P);
  P.equip = { weapon: null, armor: null, accessory: null, wings: null, helmet: null, mask: null, boots: null, ...P.equip };
  for (const s in P.equip) if (P.equip[s] && !ITEMS[P.equip[s].id]) P.equip[s] = null;
  if (!P.equip.weapon) P.equip.weapon = { id: `w_${P.hero}_0`, enh: 0 };
  for (const s of ['accessory', ...GEAR_SLOTS]) if (P.equip[s] && slotOf(ITEMS[P.equip[s].id]) !== s) P.equip[s] = null; // never a ring on the head
  // Luna's early wings (wings_luna, 2.0) are gone: below level 30 they are taken away; from 30 they become the Glimmer Wings everyone gets
  { let enh = -1; const drop = (e) => { if (e && e.id === 'wings_luna') { enh = Math.max(enh, e.enh || 0); return true; } return false; };
    if (drop(P.equip.wings)) P.equip.wings = null;
    for (const a of [P.bag, P.stash]) if (Array.isArray(a)) for (let i = 0; i < a.length; i++) if (drop(a[i])) a[i] = null;
    if (enh >= 0 && P.level >= WING_LVL && !ownsWings(P)) P.equip.wings = { id: 'wings_1', enh }; }
  const fit = (a, n) => { a = (a || []).map((e) => (e && ITEMS[e.id] ? e : null)); while (a.length < n) a.push(null); return a.slice(0, n); };
  P.stash = fit(P.stash, STASH_SIZE); fitBag(P);
  while (P.farm.length < 8) P.farm.push(null);
  if (!P.elems.includes(P.elem)) P.elem = P.elems[0];
  if (typeof P.styles !== 'object' || Array.isArray(P.styles)) P.styles = {};
  if (P.pet && typeof P.pet === 'object' && COMPANIONS[P.pet.kind]) fixPet(P.pet); else P.pet = null;
  P.coach = fixCoach(P.coach);
  P.quick = [0, 1].map((i) => { const id = Array.isArray(P.quick) ? P.quick[i] : ''; return typeof id === 'string' && ITEMS[id] && ITEMS[id].type === 'consumable' ? id : ''; });
  return P;
}
export const PERSIST = ['hero', 'level', 'xp', 'sp', 'coins', 'elems', 'elem', 'trials', 'mastery', 'skills', 'passives', 'equip', 'bag', 'stash', 'mounts', 'mount',
  'side', 'elites', 'minis', 'bosses', 'party', 'partyDone', 'vaults', 'riftDay', 'track', 'bounty', 'bountyDone', 'farm', 'counts', 'buffs', 'tips', 'coach', 'pet', 'book', 'styles',
  'fish', 'cook', 'journal', 'stars', 'quick', 'tickets', 'fair'];

// ------------------------------------------------------------------ items
export const itemOf = (e) => (e ? ITEMS[e.id] : null);
export function entryName(e) { const it = itemOf(e); return it ? it.name + (e.enh ? ` +${e.enh}` : '') : ''; }
// stats of a bag/equip entry with enhancement applied (atk, hp, def grow 8% per +1)
export function entryStats(e) {
  const it = itemOf(e); if (!it || !it.stats) return {};
  const m = 1 + ENH_STEP * (e.enh || 0), s = { ...it.stats };
  for (const k of ['atk', 'hp', 'def']) if (s[k]) s[k] = Math.round(s[k] * m * 10) / 10;
  return s;
}
// human readable stat lines for tooltips: ['+12 Attack', '+18% Fire damage', ...]
export function statLines(s) {
  const out = [];
  for (const k in STAT_LABEL) if (s[k]) out.push(`+${s[k]}${STAT_UNIT[k] || ''} ${STAT_LABEL[k]}`);
  const group = (o, f) => {
    if (!o) return; const ks = Object.keys(o);
    if (ks.length === 4 && ks.every((k) => o[k] === o[ks[0]])) out.push(f('all elements', o[ks[0]]));
    else for (const k of ks) out.push(f(ELEMENTS[k].name, o[k]));
  };
  group(s.elemDmg, (n, v) => `+${Math.round(v * 100)}% ${n === 'all elements' ? 'damage with all elements' : n + ' damage'}`);
  group(s.res, (n, v) => `-${Math.round(v * 100)}% damage from ${n === 'all elements' ? 'all elements' : n}`);
  return out;
}
// how well a graded potion works for this hero: full strength up to its level, weaker for much stronger heroes
// full strength until the next grade can be drunk, then it fades fast (a Minor tonic is ~25% at level 50)
export function potency(P, it) {
  if (!it || !it.lvl || !P) return 1;
  const next = (GRADES.find((g) => g.lvl > it.lvl) || { lvl: 101 }).lvl;
  return P.level < next ? 1 : Math.max(0.1, Math.min(1, ((next + 10) / (P.level + 10)) ** 2));
}
export function useText(it, P) {
  if (it.type === 'consumable' && it.lvl && P) {
    if (P.level < it.lvl) return `Needs level ${it.lvl}.`;
    const f = potency(P, it); if (f < 0.98) return `Made for level ${it.lvl}: only ${Math.round(f * 100)}% as strong for you now. Look for a stronger grade.`;
    return 'Full strength for you.';
  }
  if (it.type === 'seed') return 'Plant it in a farm plot in Valley Village.';
  if (it.type === 'mount') return 'Use to learn this mount.';
  return '';
}
export function countItem(P, id) { let n = 0; for (const e of P.bag) if (e && e.id === id) n += e.n; return n; }
export const freeSlots = (P) => P.bag.filter((e) => !e).length;
// returns how many could NOT be added (0 = everything fitted)
export function addItem(P, id, n = 1, enh = 0, list = P.bag) {
  const it = ITEMS[id]; if (!it) return n;
  if (it.stack > 1) for (const e of list) if (e && e.id === id && e.n < it.stack && n > 0) { const k = Math.min(n, it.stack - e.n); e.n += k; n -= k; }
  for (let i = 0; i < list.length && n > 0; i++) if (!list[i]) { const k = Math.min(n, it.stack); list[i] = { id, n: k, ...(enh ? { enh } : {}) }; n -= k; }
  return n;
}
export function removeItem(P, id, n = 1) {
  if (countItem(P, id) < n) return false;
  for (let i = P.bag.length - 1; i >= 0 && n > 0; i--) { const e = P.bag[i]; if (e && e.id === id) { const k = Math.min(n, e.n); e.n -= k; n -= k; if (e.n <= 0) P.bag[i] = null; } }
  return true;
}
function takeFrom(list, i, n) { const e = list[i]; if (!e) return null; n = Math.min(n, e.n); e.n -= n; if (e.n <= 0) list[i] = null; return { ...e, n }; }
export function sortBag(P, list = P.bag) {
  const order = { weapon: 0, armor: 1, wings: 2, helmet: 3, mask: 4, boots: 5, accessory: 6, petgear: 7, mount: 8, consumable: 9, seed: 10, material: 11 };
  const es = list.filter(Boolean).sort((a, b) => order[ITEMS[a.id].type] - order[ITEMS[b.id].type] || (ITEMS[b.id].tier || 0) - (ITEMS[a.id].tier || 0) || a.id.localeCompare(b.id));
  for (let i = 0; i < list.length; i++) list[i] = es[i] || null;
}
export const SLOT_TYPES = ['weapon', 'armor', 'accessory', ...GEAR_SLOTS];
export const slotOf = (it) => (it && SLOT_TYPES.includes(it.type) ? it.type : null);
export function canEquip(P, id) { const it = ITEMS[id]; return !!slotOf(it) && (!it.hero || it.hero === P.hero) && P.level >= (it.lvl || 1); }
export function equip(P, bagIdx) {
  const e = P.bag[bagIdx], it = itemOf(e); if (!it) return no('Nothing there.');
  const slot = slotOf(it); if (!slot) return no('That cannot be equipped.');
  if (it.hero && it.hero !== P.hero) return no(`Only ${HEROES[it.hero].name} can use that.`);
  if (P.level < (it.lvl || 1)) return no(`You need level ${it.lvl} to use that.`);
  const old = P.equip[slot]; P.equip[slot] = { id: e.id, enh: e.enh || 0 };
  P.bag[bagIdx] = old ? { id: old.id, n: 1, ...(old.enh ? { enh: old.enh } : {}) } : null;
  return ok(`Equipped ${entryName(e)}.`);
}
// one number for how strong a set of stats is (for "Equip best" and the ▲▼ marks on spare gear)
export function powerOf(S) {
  if (!S) return 0;
  return (S.atk || 0) * (1 + (S.crit || 0) / 200) * (1 + (S.cdr || 0) * 0.6) * (1 + (S.lifesteal || 0)) * (1 + Math.max(0, (S.speed || 1) - 1) * 0.3)
    + (S.def || 0) * 1.5 + (S.maxHp || 0) * 0.08 + (S.regen || 0) * 2;
}
// the hero's power with `entry` worn in its slot instead of what is there now (null: cannot wear it)
export function powerWith(P, entry) {
  const it = entry && ITEMS[entry.id], slot = slotOf(it);
  if (!slot || !canEquip(P, entry.id)) return null;
  const Q = Object.assign({}, P, { equip: Object.assign({}, P.equip, { [slot]: { id: entry.id, enh: entry.enh || 0 } }) });
  try { return powerOf(calcStats(Q)); } catch (e) { return null; }
}
export const BEST_SLOTS = ['weapon', 'armor', 'accessory', 'wings'];
// gear in the bag that would make the hero stronger than what is worn now: [{ slot, id, name }] (one per slot, the best)
export function betterGear(P, slots = BEST_SLOTS) {
  const out = []; let now;
  for (const slot of slots) {
    let best = null, bestP = 0;
    P.bag.forEach((e) => {
      if (!e || slotOf(ITEMS[e.id]) !== slot) return;
      if (now === undefined) now = powerOf(calcStats(P));
      const pw = powerWith(P, e); if (pw != null && pw > Math.max(bestP, now * 1.002 + 0.01)) { bestP = pw; best = e; }
    });
    if (best) out.push({ slot, id: best.id, name: entryName(best) });
  }
  return out;
}
// put on the strongest weapon, armour, charm and wings from the bag (gear with special powers, like helmets, masks
// and boots, is left as the player chose it)
export function equipBest(P, slots = BEST_SLOTS) {
  const done = [];
  for (const slot of slots) {
    let now = powerOf(calcStats(P)), best = -1, bestP = now * 1.002 + 0.01;
    P.bag.forEach((e, i) => { if (!e || slotOf(ITEMS[e.id]) !== slot) return; const pw = powerWith(P, e); if (pw != null && pw > bestP) { bestP = pw; best = i; } });
    if (best >= 0) { const name = entryName(P.bag[best]); if (equip(P, best).ok) done.push(name); }
  }
  return { ...ok(done.length ? `Now wearing: ${done.join(', ')}.` : 'You already wear your best gear.'), done };
}
export function unequip(P, slot) {
  const e = P.equip[slot]; if (!e) return no('Nothing equipped.');
  if (slot === 'weapon') return no('A hero always carries a weapon. Equip another to swap.');
  if (addItem(P, e.id, 1, e.enh || 0)) return no('Your bag is full.');
  P.equip[slot] = null; return ok(`Removed ${entryName(e)}.`);
}
export function stashPut(P, bagIdx, n = 1e9) {
  const e = P.bag[bagIdx]; if (!e) return no('Nothing there.');
  n = Math.min(n, e.n); const left = addItem(P, e.id, n, e.enh || 0, P.stash);
  takeFrom(P.bag, bagIdx, n - left); return left ? no('Storage is full.') : ok('Stored.');
}
export function stashTake(P, stashIdx, n = 1e9) {
  const e = P.stash[stashIdx]; if (!e) return no('Nothing there.');
  n = Math.min(n, e.n); const left = addItem(P, e.id, n, e.enh || 0);
  takeFrom(P.stash, stashIdx, n - left); return left ? no('Your bag is full.') : ok('Taken.');
}
export function discard(P, bagIdx) { if (!P.bag[bagIdx]) return no('Nothing there.'); if (ITEMS[P.bag[bagIdx].id].nosell && !ITEMS[P.bag[bagIdx].id].fair) return no('Your wings are part of you: you cannot throw them away.'); P.bag[bagIdx] = null; return ok('Discarded.'); }
// the best potion in the bag (used by the quick HEAL button): prefers the smallest one that fully heals the missing health
export function bestPotion(P, missingFrac) {
  let best = -1, bestScore = 1e9;
  P.bag.forEach((e, i) => { const it = itemOf(e); if (!it || !it.potion || (it.lvl || 0) > P.level) return; const h = it.use.heal * potency(P, it), score = h >= missingFrac ? h - missingFrac : 10 + missingFrac - h; if (score < bestScore) { bestScore = score; best = i; } });
  return best;
}
export const potionCount = (P) => P.bag.reduce((n, e) => n + (e && ITEMS[e.id].potion ? e.n : 0), 0);

// ------------------------------------------------------------------ shops & smith
export const buyPrice = (id) => ITEMS[id].price;
// enhanced gear also pays back part of the coins spent at the smith (never more than it cost, so enhancing to sell is no profit)
function enhSpent(e) { let n = 0; for (let l = 0; l < (e.enh || 0); l++) { const c = enhCost({ id: e.id, enh: l }); if (c) n += c.coins; } return n; }
export function sellPrice(e) { const it = itemOf(e); return it ? Math.max(1, Math.round((it.price + enhSpent(e)) * SELL_RATE)) : 0; }
// what a merchant in `zone` sells to this hero. progress = the furthest chapter reached (the village shop grows with it).
export function shopStock(P, zone, progress = 0) {
  if (zone >= ZONE_INFO.length) return [...(SHOP_EXTRA[zone] || [])];
  const t = zone === 0 ? clamp(progress, 0, TIER_COUNT - 1) : CHAPTER[zone], out = [];
  const gear = (k) => { out.push(`w_${P.hero}_${k}`, `a_${k}_m`, `a_${k}_g`); };
  if (zone === 0) { gear(0); if (t > 0) gear(t); } else gear(t);
  // potions: the city shop brews for the hero's own level, every other merchant for its dimension's monsters
  const L = zone === 0 ? P.level : zoneLevel(zone), g = gradeFor(L);
  out.push(healId(L)); if (g > 0) out.push(healId(GRADES[g - 1].lvl));
  const fams = ['mend', 'might', 'iron', 'swift', 'flask', ...SPECIALTY[zone % SPECIALTY.length]];
  for (const f of fams) if (BREWS[f]) out.push(`${f}_${g + 1}`);
  if (CHAPTER[zone] >= 4 || (zone === 0 && P.level >= 50)) out.push('phoenix');
  for (const id of SHOP_EXTRA[zone] || []) out.push(id);
  return [...new Set(out)];
}
const SPECIALTY = [['scholar', 'lucky'], ['keen', 'focus'], ['blood', 'rune'], ['focus', 'scholar'], ['keen', 'blood'], ['rune', 'lucky']];
// o.free: a gift (Tilly's first potion on the Beginner's Road, so a hero with no coins never gets stuck)
export function buy(P, id, n = 1, o = {}) {
  const it = ITEMS[id]; if (!it) return no('Unknown item.');
  if (it.type === 'mount' && P.mounts.includes(it.mount)) return no('You already own that mount.');
  if (o.free && it.type !== 'mount') { const left = addItem(P, id, n); return n - left ? ok(`Tilly gives you ${it.name}!`) : no('Your bag is full.'); }
  const cost = it.price * n; if (P.coins < cost) return no('Not enough coins.');
  if (it.type === 'mount') { P.coins -= cost; learnMount(P, it.mount); return ok(`${it.name} is yours!`); }
  const left = addItem(P, id, n); const got = n - left; P.coins -= it.price * got;
  return got ? ok(`Bought ${got > 1 ? got + ' × ' : ''}${it.name}.`) : no('Your bag is full.');
}
export function sell(P, bagIdx, n = 1) {
  const e = P.bag[bagIdx]; if (!e) return no('Nothing there.');
  if (ITEMS[e.id].nosell) return no(ITEMS[e.id].fair ? 'Fair prizes cannot be sold.' : 'Your wings are part of you: they cannot be sold.');
  n = Math.min(n, e.n); const gain = sellPrice(e) * n; takeFrom(P.bag, bagIdx, n); P.coins += gain;
  return ok(`Sold for ${gain} coins.`);
}
export function learnMount(P, kind) { if (!P.mounts.includes(kind)) P.mounts.push(kind); P.mount = kind; }
export function enhCost(e) {
  const it = itemOf(e); if (!it || (it.type !== 'weapon' && it.type !== 'armor')) return null;
  const lv = e.enh || 0; if (lv >= MAX_ENH) return null;
  return { coins: Math.round(25 * (lv + 1) * (1 + (it.tier || 0) * 0.6)), ore: ENH_ORE[it.tier || 0], n: 1 + (lv >> 1) };
}
// o.free: Brenna's first enhance on the Beginner's Road costs nothing
export function enhance(P, slot, o = {}) {
  const e = P.equip[slot]; if (!e) return no('Nothing equipped there.');
  const c = enhCost(e); if (!c) return no(e.enh >= MAX_ENH ? 'Already at +10, the finest there is.' : 'That cannot be enhanced.');
  if (!o.free) {
    if (P.coins < c.coins) return no('Not enough coins.');
    if (countItem(P, c.ore) < c.n) return no(`You need ${c.n} ${ITEMS[c.ore].name}. Dig ore veins with your dig tool.`);
    P.coins -= c.coins; removeItem(P, c.ore, c.n);
  }
  e.enh = (e.enh || 0) + 1;
  const pk = slot === 'weapon' ? newWeaponPerk(itemOf(e), e.enh) : null;
  return { ...ok(`${entryName(e)}!${pk ? ` New perk: ${pk.name}!` : ''}`), perk: pk };
}

// ------------------------------------------------------------------ weapon perks (the basic attack grows with enhancement)
// the four perks of a hero's weapon line: [{ at: 3|5|7|10, name, desc }]
export function weaponPerkList(hero) {
  const h = HEROES[hero]; if (!h) return [];
  const st = WEAPON_PERKS_BY_STYLE[h.style] || WEAPON_PERKS_BY_STYLE.melee, f = WEAPON_FINISHER[hero];
  return PERK_STEPS.map((at, i) => (i < 3 ? { at, name: st[i][0], desc: st[i][1] } : { at, name: f ? f.name : 'Finisher', desc: f ? f.desc : '' }));
}
// what the basic attack of this hero gets at this enhancement (+tier for looks): numbers the game and the balance model use
export function weaponPerks(hero, enh = 0, tier = 0) {
  const h = HEROES[hero] || {}, melee = h.style === 'melee', n = PERK_STEPS.filter((a) => enh >= a).length;
  return {
    n, style: h.style, tier,
    trail: n >= 1,                                                         // +3: swing / projectile trail
    glow: Math.min(1, 0.35 + 0.065 * tier + 0.03 * enh),                  // trail / glow intensity 0..1 (tier and enhancement)
    reach: melee && n >= 1 ? 1 + WPERK.reach : 1,
    speed: !melee && n >= 1 ? WPERK.speed : 1, life: !melee && n >= 1 ? WPERK.life : 1,
    arc: melee && n >= 2 ? WPERK.arc : 0.2,
    splash: melee && n >= 2 ? WPERK.splash : 0,
    pierce1: n >= 2 && (h.style === 'arrow' || h.style === 'bolt'),
    blast: h.style === 'bomb' ? (n >= 2 ? WPERK.blast : 3.2) : 0,
    wide: h.style === 'pierce' && n >= 2 ? WPERK.wide : 0,
    proc: n >= 3, fin: n >= 4 ? WEAPON_FINISHER[hero] || null : null,
  };
}
// the perk a weapon gains on reaching enhancement `enh` (null when that level unlocks nothing)
export function newWeaponPerk(it, enh) {
  if (!it || it.type !== 'weapon') return null;
  return weaponPerkList(it.hero).find((p) => p.at === enh) || null;
}
// tooltip lines for a weapon entry: [{ text, on, at, name, desc }] (on = unlocked)
export function weaponPerkLines(e) {
  const it = itemOf(e); if (!it || it.type !== 'weapon' || !it.hero) return [];
  const lv = e.enh || 0;
  return weaponPerkList(it.hero).map((p) => ({ text: `+${p.at}: ${p.name}: ${p.desc}`, on: lv >= p.at, at: p.at, name: p.name, desc: p.desc }));
}
// the hero's charged (hold POWER) power attack, for tooltips
export function chargeLine(hero) {
  const m = CHARGE_MOVE[hero]; return m ? `Hold POWER (right mouse button on a computer) to charge ${m[0]}: ${m[1]} (x${CHARGE.mult[1]} damage at half charge, x${CHARGE.mult[2]} when full).` : '';
}
// expected extra single-target basic damage from the perks (share of a basic hit), for the balance model
export function weaponPerkDmg(hero, enh) {
  const k = weaponPerks(hero, enh); let x = 0;
  if (k.proc) x += WPERK.proc / WPERK.procEvery;
  if (k.fin && (k.fin.k === 'nova' || k.fin.k === 'wave')) x += WPERK.fin / WPERK.finEvery;
  if (k.fin && k.fin.k === 'bomblets') x += WPERK.bomblet * k.fin.n * 0.5 / WPERK.finEvery; // about half the bomblets land on a big target
  return x;
}

// ------------------------------------------------------------------ stats
export const isAwakened = (P) => P.trials.length >= 4;
export const masteryPer = MASTERY_PER;
export function masteryLevel(P, e) { const x = P.mastery[e] || 0; let l = 0; while (l < MASTERY_XP.length - 1 && x >= MASTERY_XP[l + 1]) l++; return l; }
// a kill made with element e; returns the new mastery level when it rises, else 0
export function addMastery(P, e) { if (!ELEMENTS[e]) return 0; const a = masteryLevel(P, e); P.mastery[e] = (P.mastery[e] || 0) + 1; const b = masteryLevel(P, e); return b > a ? b : 0; }
export function buffValue(P, k) { let v = 0; for (const b of P.buffs) if (b.k === k && b.t > 0) v = Math.max(v, b.v); return v; }
export function addBuff(P, k, v, t) { const b = P.buffs.find((x) => x.k === k); if (!b) P.buffs.push({ k, v, t, d: t }); else if (v > b.v) { b.v = v; b.t = t; b.d = t; } else if (v >= b.v * 0.999) { b.t = Math.max(b.t, t); b.d = Math.max(b.d || 0, b.t); } }
export function tickBuffs(P, dt) { let ch = false; for (let i = P.buffs.length - 1; i >= 0; i--) { P.buffs[i].t -= dt; if (P.buffs[i].t <= 0) { P.buffs.splice(i, 1); ch = true; } } return ch; }
export function calcStats(P) {
  const h = HEROES[P.hero], g = { atk: 0, hp: 0, def: 0, crit: 0, speed: 0, cdr: 0, lifesteal: 0, xp: 0, coin: 0, regen: 0 };
  const res = { earth: 0, fire: 0, water: 0, wind: 0 }, elemDmg = { earth: 0, fire: 0, water: 0, wind: 0 };
  for (const slot in P.equip) {
    const s = entryStats(P.equip[slot]);
    for (const k in g) if (s[k]) g[k] += s[k];
    for (const e in s.res || {}) res[e] += s.res[e];
    for (const e in s.elemDmg || {}) elemDmg[e] += s.elemDmg[e];
  }
  g.crit += buffValue(P, 'crit'); g.cdr += buffValue(P, 'cdr') * 100; g.lifesteal += buffValue(P, 'lifesteal') * 100;
  const pa = petAura(P); for (const k in pa) if (k in g) g[k] += pa[k];
  if (P.pet && P.pet.out) { const bd = bondStats(P.pet); for (const k in bd) if (k in g) g[k] += bd[k]; } // Companion gear: the Bond bonus
  const aw = isAwakened(P), awM = aw ? 1.1 : 1;
  const be = buffValue(P, 'elem');
  for (const e of ELEM_ORDER) { elemDmg[e] += masteryLevel(P, e) * MASTERY_PER + (aw ? 0.1 : 0) + be; res[e] = Math.min(0.6, res[e]); }
  const w = itemOf(P.equip.weapon), a = itemOf(P.equip.armor);
  // visible gear: functions (fn.lamp, fn.breath ...), wing tier, and the look keys the models draw
  const fn = {}, gl = { w: '', wt: 0, h: '', m: '', b: '' };
  for (const sl of GEAR_SLOTS) {
    const it = itemOf(P.equip[sl]); if (!it || (it.hero && it.hero !== P.hero) || P.level < (it.lvl || 1)) continue;
    for (const f of it.fn || []) fn[f] = 1;
    if (sl === 'wings') { gl.w = it.look; gl.wt = it.wt || 1; } else gl[sl[0]] = it.look;
  }
  const wt = gl.wt, wing = { t: wt, flight: wt >= 3 ? WING_TIERS[wt].flight || 0 : -1, endless: !!fn.starfly };
  const maxHp = Math.round((80 + 14 * (P.level - 1) + g.hp) * h.hp * (1 + P.passives.vit * PASSIVES.vit.per) * awM);
  return {
    maxHp,
    atk: (6 + 1.25 * (P.level - 1) + g.atk) * h.atk * (1 + P.passives.pow * PASSIVES.pow.per) * (1 + buffValue(P, 'atk')) * awM,
    def: g.def + (h.def || 0),
    crit: 8 + g.crit + P.passives.focus * PASSIVES.focus.per,              // percent
    speed: 1 + g.speed / 100 + buffValue(P, 'speed'),                      // multiplier
    cdr: Math.min(60, g.cdr + P.passives.haste * PASSIVES.haste.per) / 100, // 0..0.5
    lifesteal: g.lifesteal / 100, xp: g.xp + buffValue(P, 'xp'), coin: g.coin + buffValue(P, 'coin'),
    regen: g.regen + buffValue(P, 'regen') * maxHp,                        // health per second
    guard: buffValue(P, 'guard'),                                           // 0..0.9 damage reduction
    res, elemDmg, awakened: aw, fn, wing,
    look: { wTier: w ? w.tier : 0, wEnh: P.equip.weapon ? P.equip.weapon.enh || 0 : 0, wGuardian: !!(w && w.guardian), aTier: a ? a.tier : -1, aStyle: a ? a.style : '', aEnh: P.equip.armor ? P.equip.armor.enh || 0 : 0, elem: P.elem, harmony: aw, style: (P.styles && P.styles[P.hero]) || null, gear: gl },
  };
}
// ------------------------------------------------------------------ wings and gear functions
const gearEntries = (P) => [...Object.values(P.equip), ...P.bag, ...P.stash].filter(Boolean);
export function ownsWings(P) { return gearEntries(P).some((e) => ITEMS[e.id] && ITEMS[e.id].type === 'wings'); }
// level 30 (or later, on load): the hero's first wings. Returns the wings' item id when they were given (worn if the slot was empty).
export function grantWings(P) {
  if (P.level < WING_LVL || ownsWings(P)) return null;
  const id = WING_TIERS[1].id;
  if (!P.equip.wings) P.equip.wings = { id, enh: 0 }; else if (addItem(P, id, 1)) return null;
  return id;
}
// the wings the Wingwright works on: the pair you wear. -> { cur: item, next: tier info + item, t } or null
export function wingNext(P) {
  const cur = itemOf(P.equip.wings); if (!cur || cur.type !== 'wings') return null;
  const t = cur.wt || 1, nx = WING_TIERS[t + 1];
  return { cur, t, next: nx ? { ...nx, it: ITEMS[nx.id], t: t + 1 } : null };
}
// what is still missing for the next tier: [] when it can be crafted now
export function wingMissing(P) {
  const w = wingNext(P); if (!w) return ['Wear your wings first.']; if (!w.next) return ['These are the finest wings there are.'];
  const n = w.next, out = [];
  if (P.level < n.lvl) out.push(`Reach level ${n.lvl}`);
  if (P.coins < n.cost.coins) out.push(`${n.cost.coins - P.coins} more coins`);
  for (const [id, k] of n.cost.mats) { const have = countItem(P, id); if (have < k) out.push(`${k - have} more ${ITEMS[id].name}`); }
  return out;
}
export function upgradeWings(P) {
  const w = wingNext(P); if (!w) return no('Wear your wings first, then I can work on them.'); if (!w.next) return no('These are the finest wings there are!');
  const miss = wingMissing(P); if (miss.length) return no('Not yet: ' + miss.join(', ') + '.');
  P.coins -= w.next.cost.coins; for (const [id, k] of w.next.cost.mats) removeItem(P, id, k);
  P.equip.wings = { id: w.next.id, enh: 0 };
  return { ...ok(`${w.next.it.name}!`), tier: w.next.t };
}
// the look of visible gear from item ids in GEAR_SLOTS order (other players' gear, sent as GEAR_NET indexes)
export function gearLook(ids) {
  const gl = { w: '', wt: 0, h: '', m: '', b: '' };
  GEAR_SLOTS.forEach((sl, i) => { const it = ITEMS[ids[i]]; if (!it || it.type !== sl) return; if (sl === 'wings') { gl.w = it.look; gl.wt = it.wt || 1; } else gl[sl[0]] = it.look; });
  return gl;
}
// tooltip lines: what a piece of visible gear does, in words for kids -> [[name, text]]
export const gearFnLines = (it) => (it && it.fn ? it.fn.filter((f) => GEAR_FN[f]).map((f) => GEAR_FN[f]) : []);

// catch-up: a hero who is behind the monsters of a dimension learns faster from them (+12% xp per level behind, up to
// x2.5), so a player who skips side quests is never stuck grinding. Heroes at or above the dimension's level get x1.
export function catchUpXp(P, zone) { return 1 + 0.12 * clamp(zoneLevel(zone) + 2 - P.level, 0, 12.5); }
// story catch-up: a main-quest step pays up to STORY_CATCH.per more XP for each level the hero is below the step's
// target level (step.lv, set in buildQuest), up to STORY_CATCH.max levels. Heroes at or above the target get x1.
export const STORY_CATCH = { per: 0.5, max: 10 };
export function storyXp(P, s) { return Math.round((s.xp || 0) * (1 + STORY_CATCH.per * clamp((s.lv || 0) - P.level, 0, STORY_CATCH.max))); }
// adds xp; returns the number of levels gained (each level also grants SP: see spForLevel)
export function gainXp(P, n) {
  let up = 0; P.xp += Math.max(0, Math.round(n));
  while (P.level < MAX_LEVEL && P.xp >= xpNeed(P.level)) { P.xp -= xpNeed(P.level); P.level++; P.sp += spForLevel(P.level); up++; }
  if (P.level >= MAX_LEVEL) P.xp = Math.min(P.xp, xpNeed(P.level) - 1);
  return up;
}

// ------------------------------------------------------------------ skills
const at = (v, rank) => (Array.isArray(v) ? v[clamp(rank, 1, v.length) - 1] : v);
// the skill in slot i resolved for a rank: { name, desc, cd, ult, rank, e: [{kind, ...numbers}] }
export function skillInfo(hero, i, rank) {
  const s = HEROES[hero].skills[i], r = Math.max(1, rank);
  return { name: s.name, desc: s.desc, cd: s.cd, ult: !!s.ult, rank, e: s.e.map((fx) => { const o = {}; for (const k in fx) o[k] = at(fx[k], r); return o; }) };
}
const pct = (v) => Math.round(v * 100) + '%', r1 = (v) => Math.round(v * 10) / 10;
// short numeric summary lines for the skills screen
export function skillLines(hero, i, rank) {
  const out = [];
  for (const e of skillInfo(hero, i, rank).e) {
    switch (e.kind) {
      case 'nova': out.push(`${pct(e.dmg)} damage within ${e.r} blocks${e.fault ? ', sets off cracks' : ''}`); break;
      case 'volley': out.push(`${e.n} × ${pct(e.dmg)} damage${e.rad ? `, explodes (${e.rad} blocks)` : ''}${e.pierce ? ', pierces' : ''}${e.fault ? ', sets off cracks' : ''}${e.tag === 'hunt' ? ', double on a marked monster' : e.tag === 'frost' ? ', each adds a Frost Mark' : ''}${e.burn ? ', leaves burning ground' : ''}`); break;
      case 'beam': out.push(`${pct(e.dmg)} damage in a ${e.len}-block line${e.refract ? ', bounces off crystals' : ''}`); break;
      case 'dash': out.push(e.bash ? `Charges ${e.dist} blocks for ${pct(e.dmg)} damage, shoves and stuns` : e.tunnel ? `Tunnel ${e.dist} blocks underground for ${pct(e.dmg)} damage` : `Dash ${e.dist} blocks for ${pct(e.dmg)} damage`); break;
      case 'roll': out.push(`${pct(e.dmg)} damage to every monster in a ${e.len}-block roll, sets off cracks`); break;
      case 'shield': out.push(`${pct(e.dmg)} damage, bounces to ${e.jumps} monsters, +8% Stone each`); break;
      case 'trap': out.push(`${pct(e.dmg)} damage within ${r1(e.r * 1.4)} blocks when a monster comes near, marks them (waits ${e.life}s)`); break;
      case 'vault': out.push(`Leaps back ${e.dist} blocks, ${e.n} arrows of ${pct(e.dmg)} damage`); break;
      case 'vent': out.push(`${pct(e.dmg)} to ${pct(e.dmg * 2)} damage in a ${e.len}-block cone (more with Heat)`); break;
      case 'rocket': out.push(`Flies ${e.dist} blocks; ${pct(e.dmg * 0.6)} damage taking off, ${pct(e.dmg)} landing (${e.r} blocks)`); break;
      case 'comet': out.push(`Dives up to ${e.dist} blocks, ${pct(e.dmg)} damage within ${e.r} blocks`); break;
      case 'halo': out.push(`A shield of ${pct(e.barrier)} of your health, heals ${pct(e.pct)}, friends take ${pct(e.guard)} less damage for ${e.dur}s`); break;
      case 'tornado': out.push(`${pct(e.dmg)} damage 4 times a second for ${e.dur}s, pulls monsters in`); break;
      case 'riptide': out.push(`${pct(e.dmg)} damage going out, ${pct(e.dmg * 0.8)} pulling back (${e.len} blocks)`); break;
      case 'bubble': out.push(`Traps a monster for ${e.dur}s (+20% damage taken), bursts for ${pct(e.dmg)} within ${e.r} blocks`); break;
      case 'seed': out.push(`${e.n} crystals, each zaps for ${pct(e.dmg)} damage`); break;
      case 'warp': out.push(`Jumps to a crystal (or ${e.dist} blocks), ${pct(e.dmg)} damage within ${e.r} blocks`); break;
      case 'behind': out.push(`Strikes from behind for ${pct(e.dmg)} damage, +2 Frost Marks`); break;
      case 'veil': out.push(`Freezes monsters within ${e.r} blocks, +${pct(e.speed)} speed for ${e.dur}s, next hit Shatters`); break;
      case 'citadel': out.push(`${pct(e.dmg)} damage every 0.75s to monsters inside (${e.r} blocks) for ${e.dur}s; allies inside take ${pct(e.guard)} less damage and deal ${pct(e.atk)} more`); break;
      case 'sandstorm': out.push(`Marks every monster in the storm (${e.r} blocks) for ${e.dur}s; ${e.n} arrows of ${pct(e.dmg)} damage every 0.4s`); break;
      case 'overdrive': out.push(`${pct(e.dmg)} damage within ${e.r} blocks, then Overheated for ${e.dur}s with flames dealing ${pct(e.pulse)} every 0.6s`); break;
      case 'sanctuary': out.push(`For ${e.dur}s: heals ${pct(e.pct)} each second, allies take ${pct(e.guard)} less damage, stars deal ${pct(e.dmg)} to monsters inside (${e.r} blocks)`); break;
      case 'leviathan': out.push(`${pct(e.dmg)} damage along ${e.len} blocks, ${e.w} blocks wide, throws monsters back`); break;
      case 'refract': out.push(`3 pulses of ${pct(e.dmg)} damage along beams between 5 prisms (${e.r} blocks) and her crystals`); break;
      case 'frozen': out.push(`Freezes monsters within ${e.r} blocks, ${e.n} strikes of ${pct(e.dmg)}, then a Shatter of ${pct(e.dmg * 3)}`); break;
      case 'rupture': out.push(`${pct(e.dmg)} damage in a ${e.len}-block rupture, launches foes, sets off cracks`); break;
      case 'mountain': out.push(`${pct(e.dmg * 0.35)} damage as the mountain rises, then ${pct(e.dmg)} as it crashes down (${e.r} blocks); every crack in reach erupts`); break;
      case 'meteor': out.push(`${e.n} strike${e.n > 1 ? 's' : ''} of ${pct(e.dmg)} damage (${e.r} blocks each)`); break;
      case 'buff': out.push((e.retaliate ? `Blows taken answer with a ${pct(e.retaliate)} quake. ` : '') + [e.guard && `-${pct(e.guard)} damage taken`, e.atk && `+${pct(e.atk)} attack`, e.speed && `+${pct(e.speed)} speed`, e.regen && `heals ${pct(e.regen)} per second`].filter(Boolean).join(', ') + ` for ${e.dur}s${e.party ? ' (allies too)' : ''}`); break;
      case 'heal': out.push(`Heals ${pct(e.pct)} of health to you and allies within ${e.r} blocks`); break;
      case 'spin': out.push(`${pct(e.dmg)} damage 3 times a second for ${e.dur}s (${e.r} blocks)`); break;
      case 'chain': out.push(`${pct(e.dmg)} damage, leaps to ${e.jumps} enemies`); break;
    }
  }
  return out;
}
export function skillCd(P, i, stats) { const s = HEROES[P.hero].skills[i]; return s.cd * (1 - stats.cdr) * (s.ult && stats.awakened ? 0.8 : 1); }
export function unlockSkill(P, i) { if (P.skills[i] > 0) return false; P.skills[i] = 1; return true; }
export function skillUp(P, i) {
  const r = P.skills[i]; if (!r) return no('You have not learned this skill yet.');
  if (r >= MAX_RANK) return no('Already at the highest rank.');
  if (P.level < rankLevel(r)) return no(`Rank ${r + 1} needs level ${rankLevel(r)}.`);
  if (P.sp < rankCost(r)) return no(`You need ${rankCost(r)} SP.`);
  P.sp -= rankCost(r); P.skills[i]++; return ok(`${HEROES[P.hero].skills[i].name} is now rank ${P.skills[i]}!`);
}
export function passiveUp(P, k) {
  const r = P.passives[k] || 0; if (!PASSIVES[k]) return no('Unknown talent.');
  if (r >= MAX_RANK) return no('Already at the highest rank.');
  if (P.sp < passiveCost(r)) return no(`You need ${passiveCost(r)} SP.`);
  P.sp -= passiveCost(r); P.passives[k] = r + 1; return ok(`${PASSIVES[k].name} is now rank ${r + 1}!`);
}

// ------------------------------------------------------------------ elements
// damage multiplier of an attack of element `e` on a monster { elem, immune:[...] }.  tag: '' | 'weak' | 'resist' | 'immune'
export function elemMult(P, stats, e, mob) {
  const me = mob.elem; let m = 1, tag = '';
  if (mob.immune && mob.immune.includes(e)) return { m: 0, tag: 'immune' };
  if (ELEMENTS[e] && ELEMENTS[me]) {
    if (ELEMENTS[e].beats === me) { m = 1.5 + (P.passives.attune || 0) * PASSIVES.attune.per; tag = 'weak'; }
    else if (ELEMENTS[me].beats === e) { m = 0.65; tag = 'resist'; }
  }
  if (ELEMENTS[e]) m *= 1 + (stats.elemDmg[e] || 0);
  return { m, tag };
}
// multiplier on damage a hero takes from a monster of element me while attuned to element pe
export function elemDefMult(stats, pe, me) {
  let m = 1; if (!ELEMENTS[me]) return m;
  if (ELEMENTS[pe] && ELEMENTS[pe].beats === me) m = 0.8; else if (ELEMENTS[pe] && ELEMENTS[me].beats === pe) m = 1.25;
  return m * (1 - (stats.res[me] || 0));
}
// Passing the trial of the temple of element e. Returns { elem: newly learned element or null, awakened: true when this completed the set }.
export function passTrial(P, e) {
  if (P.trials.includes(e)) return { elem: null, awakened: false, repeat: true };
  P.trials.push(e);
  let learn = e; for (let i = 0; i < 4 && P.elems.includes(learn); i++) learn = FEARS[learn];
  if (P.elems.includes(learn)) learn = null; else P.elems.push(learn);
  return { elem: learn, awakened: P.trials.length >= 4 };
}
export function nextElem(P) { const i = P.elems.indexOf(P.elem); P.elem = P.elems[(i + 1) % P.elems.length]; return P.elem; }

// ------------------------------------------------------------------ rewards
// 'W:3' | 'WG:3' | 'A:3' | 'HEAL' | 'id' | 'id*n'  ->  { id, n }   (HEAL = the heal potion graded for the hero's level now,
// so a reward potion is never one the hero cannot drink yet or one that has gone weak)
export function resolveReward(P, tok) {
  const [a, b] = tok.split('*'), n = b ? +b : 1, m = /^(W|WG|A):(\d+)(?:\+(\d+))?$/.exec(a);
  if (a === 'HEAL') return { id: healId(P.level || 1), n };
  if (!m) return { id: a, n };
  const enh = m[3] ? +m[3] : 0;
  if (m[1] === 'W') return { id: `w_${P.hero}_${m[2]}`, n, enh };
  if (m[1] === 'WG') return { id: `w_${P.hero}_${m[2]}g`, n, enh };
  return { id: `a_${m[2]}_${HEROES[P.hero].gear}`, n, enh };
}
// gives { xp, coins, sp, items:[tokens] }. Items that do not fit go to storage. Returns { lines, levels, got:[{id,n}] }.
export function grant(P, r, stats) {
  const lines = [], got = []; let levels = 0;
  if (r.coins) { P.coins += r.coins; lines.push(`+${r.coins} coins`); }
  if (r.sp) { P.sp += r.sp; lines.push(`+${r.sp} SP`); }
  for (const tok of r.items || []) {
    const { id, n, enh } = resolveReward(P, tok), it = ITEMS[id]; if (!it) continue;
    if (it.type === 'mount') { if (!P.mounts.includes(it.mount)) { learnMount(P, it.mount); lines.push(`New mount: ${it.name}`); got.push({ id, n: 1 }); } else { P.coins += Math.round(it.price * SELL_RATE); lines.push(`+${Math.round(it.price * SELL_RATE)} coins`); } continue; }
    const left = addItem(P, id, n, enh || 0); if (left) addItem(P, id, left, enh || 0, P.stash);
    lines.push(`${n > 1 ? n + ' × ' : ''}${it.name}${enh ? ' +' + enh : ''}${left ? ' (sent to storage)' : ''}`); got.push({ id, n, enh: enh || 0 });
  }
  if (r.xp) { const x = Math.round(r.xp * (1 + ((stats && stats.xp) || 0) / 100)); levels = gainXp(P, x); lines.unshift(`+${x} XP`); }
  return { lines, levels, got };
}

// ------------------------------------------------------------------ monsters
// kind: 'mob' | 'mini' | 'boss' | 'avatar' | 'rift' | 'totem' | 'titan' (the potion-only areas' great monsters)
export function mobLevel(zone, kind = 'mob', night = false, rnd = Math.random) {
  const L = zoneLevel(zone);
  if (kind === 'boss') return L + (L < 5 ? 7 : 10); // King Gloop is level 8: the first guardian should not tower over a new hero
  if (kind === 'titan') return L + 14;
  if (kind === 'mini') return L + 5;
  if (kind === 'rift') return L + 8;
  if (kind === 'totem') return L + 6;
  return L + Math.floor(rnd() * 5) + (night ? 1 : 0);
}
// Balance (see docs/BALANCE.md, tools/balance.mjs): heroes grow faster than a plain level curve (skill ranks, talents,
// crits, elements), so health grows a little faster with level (grow) and the big monsters' health multipliers grow
// with level too. Guardians are tuned so one on-level hero needs about a minute; a party gets extra health per hero (main.js).
export function mobStats(L, def = {}, kind = 'mob') {
  const grow = 1.3 + L / 250;
  let hp = (26 + 7 * L + 0.12 * L * L) * grow, dmg = 3 + 1.0 * L + 0.006 * L * L, xp = 5 + 2.6 * L, coins = 2 + 0.8 * L, spd = 3.2 + Math.min(1, L * 0.02);
  hp *= def.hp || 1; if (def.small) { hp *= 0.75; xp *= 0.9; } spd += def.spd || 0; if (def.armor) dmg *= 1.05;
  if (['shot', 'spread', 'lob', 'beam'].includes(def.atk)) hp *= 0.85;
  if (kind === 'mini') { hp *= 12 + 0.6 * L; dmg *= 1.25; xp *= 6; coins *= 10; spd += 0.4; }
  if (kind === 'boss') { hp *= 10 + 2 * Math.min(L, 90); dmg *= 0.6 + 0.0085 * L; xp *= 15; coins *= 35; spd = 3.9 + Math.min(1, L * 0.01); }
  if (kind === 'titan') { hp *= 16 + 2.1 * L; dmg *= 1.3 + 0.01 * L; xp *= 35; coins *= 30; spd = 4 + Math.min(1, L * 0.01); } // a party fight in a place you need a potion to reach
  if (kind === 'avatar') { hp *= 12 + 0.6 * L; dmg *= 1.3; xp *= 8; coins *= 8; spd = 3.8; }
  if (kind === 'rift') { hp *= 20 + 1.0 * L; dmg *= 1.6; xp *= 15; coins *= 15; spd = 3.6; }
  if (kind === 'totem') { hp *= 3; dmg *= 0.6; xp *= 2; coins = 0; spd = 0; }
  return { hp: Math.round(hp), dmg, xp: Math.round(xp), coins: Math.round(coins), spd: Math.max(1.2, spd) };
}
const BREW_DROP = ['mend', 'might', 'iron', 'swift', 'focus', 'keen', 'blood', 'rune', 'scholar', 'lucky', 'flask'];
const brewDrop = (zone, rnd) => `${BREW_DROP[Math.floor(rnd() * BREW_DROP.length)]}_${gradeFor(zoneLevel(zone)) + 1}`;
// loot for the player from one kill: [{id, n}] (coins are separate, see mobStats)
export function rollDrops(P, def, zone, kind = 'mob', rnd = Math.random) {
  const out = [], t = CHAPTER[zone] ?? 0, pot = healId(zoneLevel(zone));
  if (def.drop && rnd() < (kind === 'mob' ? 0.45 : 1)) out.push({ id: def.drop, n: kind === 'mob' ? 1 : 3 });
  if (kind === 'mob') {
    if (rnd() < 0.05) out.push({ id: pot, n: 1 });
    if (rnd() < 0.04) out.push({ id: brewDrop(zone, rnd), n: 1 });
    if (rnd() < 0.03) out.push({ id: ENH_ORE[t], n: 1 });
    if (rnd() < 0.02) out.push({ id: rnd() < 0.5 ? `w_${P.hero}_${t}` : `a_${t}_${rnd() < 0.5 ? 'm' : 'g'}`, n: 1 });
  } else if (kind === 'mini' || kind === 'avatar') {
    out.push({ id: 'm_trophy', n: 1 }, { id: pot, n: 2 }, { id: ENH_ORE[t], n: 3 }, { id: brewDrop(zone, rnd), n: 1 });
    if (rnd() < 0.35) out.push({ id: rnd() < 0.5 ? `w_${P.hero}_${t}` : `a_${t}_${HEROES[P.hero].gear}`, n: 1 });
  } else if (kind === 'titan') {
    out.push({ id: pot, n: 3 }, { id: ENH_ORE[t], n: 6 }, { id: 'm_trophy', n: 1 }, { id: brewDrop(zone, rnd), n: 2 }, { id: brewDrop(zone, rnd), n: 2 });
    if (rnd() < 0.3) out.push({ id: 'phoenix', n: 1 });
    if (rnd() < 0.35) out.push({ id: `w_${P.hero}_${t}g`, n: 1 });
  } else if (kind === 'boss') {
    out.push({ id: pot, n: 3 }, { id: ENH_ORE[t], n: 5 }, { id: brewDrop(zone, rnd), n: 2 });
    if (rnd() < 0.15) out.push({ id: 'phoenix', n: 1 });
    if (rnd() < 0.25) out.push({ id: `w_${P.hero}_${t}g`, n: 1 });
  } else if (kind === 'totem') {
    if (rnd() < 0.5) out.push({ id: ENH_ORE[t], n: 1 });
  }
  return out;
}
export function chestLoot(P, zone, rnd = Math.random) {
  const t = CHAPTER[zone] ?? 0, items = [healId(zoneLevel(zone)) + '*' + (1 + (rnd() < 0.4 ? 1 : 0))];
  const r = rnd();
  if (r < 0.3) items.push(ENH_ORE[t] + '*' + (2 + Math.floor(rnd() * 3)));
  else if (r < 0.45) items.push(rnd() < 0.5 ? 'W:' + t : 'A:' + t);
  else if (r < 0.55) items.push([brewDrop(zone, rnd), brewDrop(zone, rnd) + '*2', 'scroll_home', 'seed_starfruit', 'antidote*2'][Math.floor(rnd() * 5)]);
  return { coins: 20 + 30 * t + Math.floor(rnd() * 12), xp: Math.round(xpNeed(zoneLevel(zone)) * 0.12), items };
}
// party treasures. full = first Storm Rift of the day in that dimension (later ones give a little less)
export function riftLoot(P, zone, full = true, rnd = Math.random) {
  const t = CHAPTER[zone] ?? 0, L = zoneLevel(zone), items = ['m_riftcore', ENH_ORE[t] + '*4', healId(L) + '*2', brewDrop(zone, rnd) + '*2'];
  if (full) {
    items.push(rnd() < 0.5 ? 'W:' + t : 'A:' + t);
    const r = rnd(); items.push(r < 0.04 && P.level >= 70 ? 'acc_heart' : r < 0.18 && P.level >= 40 ? 'acc_rift' : r < 0.4 ? 'acc_storm' : brewDrop(zone, rnd) + '*3');
  }
  return { coins: Math.round((60 + 90 * t) * (full ? 1 : 0.4)), xp: Math.round(xpNeed(L + 5) * (full ? 0.6 : 0.25)), sp: full ? 1 : 0, items };
}
export function vaultLoot(P, zone, rnd = Math.random) {
  const t = CHAPTER[zone] ?? 0;
  const items = [rnd() < 0.5 ? 'W:' + t : 'A:' + t, ENH_ORE[t] + '*5', healId(zoneLevel(zone)) + '*3', brewDrop(zone, rnd) + '*2'];
  if (rnd() < 0.5) items.push('acc_twin'); else items.push(['acc_fang', 'acc_boots', 'acc_tooth', 'acc_locket'][Math.floor(rnd() * 4)]);
  return { coins: 120 + 120 * t, xp: Math.round(xpNeed(zoneLevel(zone) + 3) * 0.5), sp: 1, items };
}
// a defeat costs a tenth of the purse, but never more than a handful of monsters' worth of coins (kind to young savers)
export const deathCost = (P) => Math.max(0, Math.min(Math.floor(P.coins * 0.1), 5 + 3 * (P.level || 1)));

// ------------------------------------------------------------------ farming
export function cropState(plot, now = Date.now()) {
  if (!plot) return { stage: -1, ready: false, left: 0 };
  const it = ITEMS[plot.seed], f = clamp((now - plot.t) / 1000 / it.grow, 0, 1);
  return { crop: it.crop, stage: f >= 1 ? 3 : f >= 0.6 ? 2 : f >= 0.25 ? 1 : 0, ready: f >= 1, left: Math.ceil(it.grow * (1 - f)) };
}
export function plant(P, plot, seedId, now = Date.now()) {
  if (P.farm[plot]) return no('Something is already growing here.');
  const it = ITEMS[seedId]; if (!it || it.type !== 'seed') return no('That is not a seed.');
  if (!removeItem(P, seedId, 1)) return no('You have none of those seeds.');
  P.farm[plot] = { seed: seedId, t: now }; return ok(`Planted ${it.name.replace(' Seeds', '').toLowerCase()}. Come back in ${Math.ceil(it.grow / 60)} minutes.`);
}
// returns { ok, msg, id, n, xp, sp }
export function harvest(P, plot, now = Date.now(), rnd = Math.random) {
  const pl = P.farm[plot], st = cropState(pl, now);
  if (!pl) return no('Nothing is planted here.');
  if (!st.ready) return no(`Not ready yet: about ${st.left > 90 ? Math.ceil(st.left / 60) + ' minutes' : st.left + ' seconds'} to go.`);
  const it = ITEMS[pl.seed], n = it.yield[0] + Math.floor(rnd() * (it.yield[1] - it.yield[0] + 1));
  if (addItem(P, it.gives, n)) return no('Your bag is full.');
  P.farm[plot] = null; P.counts.harvests++;
  const sp = P.counts.harvests % 8 === 0 ? 1 : 0; if (sp) P.sp += sp;
  // the level part of the XP grows with the crop's growing time: quick wheat tended non-stop (8 plots every 150 s) gave
  // 1.5-2x the XP an hour of hunting; now every crop gives about the same per hour (about hunting's rate at level 10,
  // under half of it from level 50), and a slow crop harvested on a visit still pays well
  return { ok: true, msg: `Harvested ${n} × ${ITEMS[it.gives].name}`, id: it.gives, n, xp: 6 + Math.round(it.grow / 12) + Math.round(P.level * 2 * Math.min(1, it.grow / 600)), sp };
}
export const seedsInBag = (P) => [...new Set(P.bag.filter((e) => e && ITEMS[e.id].type === 'seed').map((e) => e.id))];

// ------------------------------------------------------------------ side quests
export const sideById = (id) => SIDE.find((q) => q.id === id);
export const sidesOf = (npcKey) => SIDE.filter((q) => q.giver === npcKey);
// [have, need]
export function sideProgress(P, q) {
  const st = P.side[q.id] || {};
  switch (q.type) {
    case 'collect': return [Math.min(q.n, countItem(P, q.item)), q.n];
    case 'elite': return [P.elites[q.zone] ? 1 : 0, 1];
    case 'mini': return [P.minis[q.zone + '-' + q.i] ? 1 : 0, 1];
    case 'bounties': return [Math.min(q.n, P.counts.bounties - (st.base || 0)), q.n];
    case 'harvest': return [Math.min(q.n, P.counts.harvests - (st.base || 0)), q.n];
    case 'chests': return [Math.min(q.n, P.counts.chests - (st.base || 0)), q.n];
    case 'elements': return [P.trials.length, 4];
    case 'search': case 'talk': return [st.f ? 1 : 0, 1];
    case 'rescue': return [st.f ? 1 : 0, 1];
    case 'pettrain': return [Math.min(q.n, ((P.pet && P.pet.trains) || 0) - (st.base || 0)), q.n];
    case 'petlvl': return [Math.min(q.n, P.pet ? P.pet.lvl : 0), q.n];
    case 'petgear': return [P.pet && P.pet.gear && PET_GEAR_SLOTS.some((sl) => P.pet.gear[sl]) ? 1 : 0, 1];
    case 'petsp': return [P.pet && P.pet.ranks && Object.keys(P.pet.ranks).length ? 1 : 0, 1];
    case 'petsyn': return [P.pet && P.pet.synT ? 1 : 0, 1];
  }
  return [0, 1];
}
// 0 not taken, 1 active, 2 ready to hand in, 3 done
export function sideState(P, q) {
  const st = P.side[q.id]; if (!st) return 0; if (st.s === 2) return 3;
  const [a, b] = sideProgress(P, q); return a >= b ? 2 : 1;
}
export function acceptSide(P, q) {
  if (P.side[q.id]) return no('Already accepted.');
  P.side[q.id] = { s: 1, base: q.type === 'harvest' ? P.counts.harvests : q.type === 'chests' ? P.counts.chests : q.type === 'bounties' ? P.counts.bounties : q.type === 'pettrain' ? (P.pet ? P.pet.trains || 0 : 0) : q.type === 'rescue' ? (P.minis['9-1'] || 0) : 0 };
  for (const tok of q.give || []) { const { id, n } = resolveReward(P, tok); addItem(P, id, n); }
  return ok(`New quest: ${q.name}`);
}
// hands the quest in; returns grant() result plus ok
export function claimSide(P, q, stats) {
  if (sideState(P, q) !== 2) return no('Not finished yet.');
  if (q.type === 'collect') removeItem(P, q.item, q.n);
  P.side[q.id].s = 2; return { ok: true, msg: `Quest complete: ${q.name}`, ...grant(P, q.reward, stats) };
}
// can this side quest be offered yet? (prerequisite quest and level)
export function sideAvailable(P, q) { return (!q.req || sideState(P, sideById(q.req)) === 3) && P.level >= (q.lvl || 1) && (!q.pet || !!P.pet); }
export const activeSides = (P) => SIDE.filter((q) => { const s = sideState(P, q); return s === 1 || s === 2; });

// ------------------------------------------------------------------ bounties (repeatable hunts from the boards)
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
// three offers per zone, new ones every real day (dayKey = calendar day number). heroLevel (optional): a hero more than
// BOUNTY_SP_GAP levels above the dimension still gets the coins and XP but no SP, so the easy Valley hunts are not a
// daily skill-point farm for a strong hero.
export const BOUNTY_SP_GAP = 15;
export function bounties(zone, dayKey, heroLevel = 0) {
  const r = seeded(zone * 7919 + dayKey * 104729 + 17), zi = ZONE_INFO[zone], L = zoneLevel(zone), out = [];
  for (let i = 0; i < 3; i++) {
    const mob = Math.floor(r() * zi.mobs.length), need = [6, 8, 10][i] + Math.floor(r() * 3), m = zi.mobs[mob];
    out.push({ id: `b${zone}_${dayKey}_${i}`, zone, mob, need, name: `Hunt ${need} ${m.name}${m.name.endsWith('s') ? '' : 's'}${m.night ? ' (they come out at night)' : ''}`,
      coins: Math.round((18 + 9 * L) * need / 6), xp: Math.round(xpNeed(L) * 0.35 * need / 8), sp: heroLevel > L + BOUNTY_SP_GAP ? 0 : i === 2 ? 2 : 1 });
  }
  return out;
}
export function takeBounty(P, b) {
  if (P.bounty) return no('Finish or abandon your current bounty first.');
  if (P.bountyDone[b.id]) return no('You have already done that one today.');
  P.bounty = { ...b, n: 0 }; return ok(`Bounty accepted: ${b.name}`);
}
export function abandonBounty(P) { P.bounty = null; return ok('Bounty abandoned.'); }
// call on every kill; true when the bounty has just been completed
export function bountyKill(P, zone, mobIdx) {
  const b = P.bounty; if (!b || b.zone !== zone || b.mob !== mobIdx || b.n >= b.need) return false;
  b.n++; return b.n >= b.need;
}
export function claimBounty(P, stats) {
  const b = P.bounty; if (!b || b.n < b.need) return no('Not finished yet.');
  P.bounty = null; P.bountyDone[b.id] = 1; P.counts.bounties++;
  const keys = Object.keys(P.bountyDone); if (keys.length > 40) for (const k of keys.slice(0, keys.length - 40)) delete P.bountyDone[k];
  return { ok: true, msg: 'Bounty complete!', ...grant(P, { coins: b.coins, xp: b.xp, sp: b.sp }, stats) };
}

// ------------------------------------------------------------------ party quests
export const partyById = (id) => PARTY_QUESTS.find((q) => q.id === id);
export function partyProgress(P, q) { const v = P.party[q.type]; return [Math.min(q.n, Array.isArray(v) ? v.length : v || 0), q.n]; }
// 0 active, 2 ready to claim, 3 claimed
export function partyState(P, q) { if (P.partyDone[q.id]) return 3; const [a, b] = partyProgress(P, q); return a >= b ? 2 : 0; }
export function partyCount(P, type, v = 1) {
  if (type === 'riftZones') { if (!P.party.riftZones.includes(v)) P.party.riftZones.push(v); }
  else P.party[type] = (P.party[type] || 0) + v;
  return PARTY_QUESTS.filter((q) => q.type === type && partyState(P, q) === 2 && !P.partyDone[q.id]);
}
// a party quest's reward for this hero now: xpF level bars of XP
export function partyReward(P, q) { const r = q.reward || {}; if (r.xpF == null) return r; const { xpF, ...o } = r; return { ...o, xp: Math.round(xpF * xpNeed(P.level)) }; }
export function claimParty(P, id, stats) {
  const q = partyById(id); if (!q) return no('Unknown quest.');
  if (partyState(P, q) !== 2) return no(P.partyDone[id] ? 'Already claimed.' : 'Not finished yet.');
  P.partyDone[id] = 1; return { ok: true, msg: `Party quest complete: ${q.name}`, ...grant(P, partyReward(P, q), stats) };
}

// one-line summary used on the title screen and party list
export function heroLine(P) { const h = HEROES[P.hero]; return `${h.name}, ${h.title} · level ${P.level}`; }
export { AVATARS, STORY, CHAPTER };

// ------------------------------------------------------------------ companions
export const petKindOf = (hero) => HERO_PET[hero];
export function adoptPet(P) {
  if (P.pet) return no('You already have a Companion.');
  const kind = HERO_PET[P.hero];
  P.pet = fixPet({ kind, name: PET_NAMES[kind], lvl: 1, xp: 0, out: true, trainAt: 0, trains: 0, syn: 0, ranks: {}, gear: {} });
  return ok(`${PET_NAMES[kind]} the ${COMPANIONS[kind].name} has chosen you!`);
}
// returns the number of levels gained
export function petGainXp(P, n) {
  const p = P.pet; if (!p || p.lvl >= PET_MAX || n <= 0) return 0;
  let lv = 0; p.xp += Math.round(n);
  while (p.lvl < PET_MAX && p.xp >= petNeed(p.lvl)) { p.xp -= petNeed(p.lvl); p.lvl++; lv++; }
  if (p.lvl >= PET_MAX) p.xp = 0;
  if (lv) fixPet(p); // new Pet SP
  return lv;
}
// the four abilities, with their Pet SP ranks: +12% power and 5% shorter cooldown per rank
export const petAbilities = (P) => (P.pet ? COMPANIONS[P.pet.kind].abilities.map((a, i) => {
  const r = rankOf(P.pet, 'a' + i), k = 1 + RANK.ability * r, o = { ...a, rank: r, unlocked: P.pet.lvl >= a.lvl, cd: +(a.cd * (1 - RANK.abilityCd * r)).toFixed(2) };
  if (a.mul) o.mul = a.mul * k; if (a.amt) o.amt = a.kind === 'guard' ? Math.min(0.6, a.amt * k) : a.amt * k;
  return o;
}) : []);
// stat bonus while the companion is out: the kind's aura, growing every 10 levels, +25% per Kindred Aura rank
export function petAura(P) {
  const p = P.pet; if (!p || !p.out) return {};
  const c = COMPANIONS[p.kind], k = (1 + Math.floor(p.lvl / 10)) * (1 + RANK.kin * rankOf(p, 'kin')), out = {};
  for (const s in c.aura) out[s] = Math.round(c.aura[s] * k * 10) / 10;
  return out;
}
// ---- Companion gear, Pet SP (js/petsyn.js has the numbers)
export function petEquip(P, bagIdx) {
  const p = P.pet; if (!p) return no('You have no Companion yet.');
  const e = P.bag[bagIdx], it = petGearItem(e); if (!it) return no('That is not Companion gear.');
  if (p.lvl < (it.plvl || 1)) return no(`Your Companion needs level ${it.plvl} for that.`);
  const old = p.gear[it.slot]; p.gear[it.slot] = { id: e.id, enh: e.enh || 0 };
  P.bag[bagIdx] = old ? { id: old.id, n: 1, ...(old.enh ? { enh: old.enh } : {}) } : null;
  return ok(`${p.name} is wearing the ${entryName(e)}!`);
}
export function petUnequip(P, slot) {
  const p = P.pet, e = p && p.gear && p.gear[slot]; if (!e) return no('Nothing worn there.');
  if (addItem(P, e.id, 1, e.enh || 0)) return no('Your bag is full.');
  p.gear[slot] = null; return ok(`Took off the ${entryName(e)}.`);
}
export function petEnhance(P, slot) {
  const e = P.pet && P.pet.gear && P.pet.gear[slot]; if (!e) return no(`Your Companion wears no ${PET_SLOT_NAME[slot] || 'gear'} there.`);
  const c = petEnhCost(e); if (!c) return no('Already at +10, the finest there is.');
  if (P.coins < c.coins) return no('Not enough coins.');
  if (countItem(P, c.ore) < c.n) return no(`You need ${c.n} ${ITEMS[c.ore].name}. Dig ore veins with your dig tool.`);
  P.coins -= c.coins; removeItem(P, c.ore, c.n); e.enh = (e.enh || 0) + 1;
  return ok(`${entryName(e)}!`);
}
export function petRankUp(P, id) {
  const p = P.pet; if (!p) return no('You have no Companion yet.');
  const why = rankBlock(p, id); if (why) return no(why === 'Not enough Pet SP' ? 'Not enough Pet Skill Points. Your Companion earns one every level.' : why);
  p.ranks[id] = rankOf(p, id) + 1; fixPet(p);
  return ok(`Rank ${p.ranks[id]}!`);
}
export function petRespec(P) {
  const p = P.pet; if (!p) return no('You have no Companion yet.');
  if (!Object.keys(p.ranks || {}).length) return no('Nothing to reset: no Pet Skill Points are spent.');
  const c = respecCost(p); if (P.coins < c) return no(`You need ${c} coins.`);
  P.coins -= c; p.ranks = {}; fixPet(p); return ok(`All ${p.sp} Pet Skill Points are back to spend.`);
}
export { PET_AURA, petRankCost };
export const petStageOf = (P) => (P.pet ? petStage(P.pet.lvl) : 0);
