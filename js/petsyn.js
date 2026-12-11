// Adventure of Dimensions — Pet Synergy numbers and rules (docs/PET_SYNERGY.md). Pure logic: no DOM, no three.js, so
// rpg.js, ui.js, main.js and the Node tools can all use it.
//   - the Synergy bar (P.pet.syn 0..100): fills from hits taken and given, kept in the save, emptied only by a transform
//   - the Synergy form: how long it lasts, how hard it hits, its two skills per Companion kind (FORM_SK)
//   - Pet SP and ranks (P.pet.ranks { a0..a3, f1, f2, surge, long, kin }): earned per Companion level, spent on ranks
//   - Companion gear (P.pet.gear { collar, vest, charm }: { id, enh }) and the Bond bonus it gives the hero
//   - the Companion aura tiers (Spark .. Bond Star)
import { ITEMS, COMPANIONS, PET_MAX, PET_GEAR_SLOTS, ENH_STEP, MAX_ENH } from './data.js';

// ---------------------------------------------------------------- the Synergy bar and the form
export const SYN = {
  max: 100,
  hurt: 60,        // taking damage: +60 x (damage / max health)
  hit: 0.5,        // each of your hits on a monster
  skill: 1.5,      // a skill or power hit
  hitGap: 0.12,    // hits closer together than this count once (a skill that hits ten monsters gives one fill)
  base: 12, perLvl: 0.4, long: 1.5, // form time: 12 s + 0.4 s per Companion level + 1.5 s per Long Bond rank (+ charms)
  atkEvery: 1,     // the form attacks about once a second
  atkMul: 0.8,     // ... for 80% of the hero's own hit
  train: 5,        // Synergy training in the Grove ring fills the bar this many times faster
};
// numbers that grow with Pet SP ranks
export const RANK = { ability: 0.12, abilityCd: 0.05, form: 0.15, surge: 0.08, kin: 0.25 };
export const RANK_IDS = ['a0', 'a1', 'a2', 'a3', 'f1', 'f2', 'surge', 'long', 'kin'];
export const RANK_MAX = { a0: 5, a1: 5, a2: 5, a3: 5, f1: 5, f2: 5, surge: 5, long: 5, kin: 3 };
export const BOND = [
  { id: 'surge', name: 'Synergy Surge', desc: 'The Synergy bar fills 8% faster per rank.' },
  { id: 'long', name: 'Long Bond', desc: 'The Synergy form lasts 1.5 s longer per rank.' },
  { id: 'kin', name: 'Kindred Aura', desc: 'Your Companion\'s aura bonus is 25% stronger per rank.' },
];
export const rankCost = (r) => (r >= 3 ? 2 : 1); // SP to go from rank r to r + 1 (ranks 1-3 cost 1, ranks 4-5 cost 2)
const COST_TO = [0, 1, 2, 3, 5, 7];
export const rankOf = (p, id) => (p && p.ranks ? p.ranks[id] | 0 : 0);
// Pet SP earned: 1 per Companion level, plus 2 at Young (10), Grown (25) and level 50
export const petSpTotal = (lvl) => (lvl | 0) + (lvl >= 10 ? 2 : 0) + (lvl >= 25 ? 2 : 0) + (lvl >= 50 ? 2 : 0);
export function petSpSpent(p) { let n = 0; for (const id of RANK_IDS) n += COST_TO[Math.min(5, rankOf(p, id))]; return n; }
export const petSpLeft = (p) => (p ? Math.max(0, petSpTotal(p.lvl) - petSpSpent(p)) : 0);
// can rank `id` go up now? -> '' (yes) or the reason it cannot
export function rankBlock(p, id) {
  if (!p || !(id in RANK_MAX)) return 'Unknown';
  const r = rankOf(p, id);
  if (r >= RANK_MAX[id]) return 'Max rank';
  if (id[0] === 'a') { const a = COMPANIONS[p.kind].abilities[+id[1]]; if (!a || p.lvl < a.lvl) return `Unlocks at companion level ${a ? a.lvl : '?'}`; }
  if (petSpLeft(p) < rankCost(r)) return 'Not enough Pet SP';
  return '';
}
export const respecCost = (p) => (p ? 40 + 15 * (p.lvl | 0) : 0);

// ---------------------------------------------------------------- Companion gear
export const petGearItem = (e) => (e && ITEMS[e.id] && ITEMS[e.id].type === 'petgear' ? ITEMS[e.id] : null);
// a worn or bagged piece's numbers with its enhancement (+8% to every number per +1)
export function petEntryStats(e) {
  const it = petGearItem(e); if (!it) return {};
  const m = 1 + ENH_STEP * (e.enh || 0), out = {};
  for (const k in it.pst) out[k] = Math.round(it.pst[k] * m * 10) / 10;
  return out;
}
// everything the Companion wears, added up
export function petGearStats(p) {
  const s = { atk: 0, crit: 0, hp: 0, def: 0, fill: 0, time: 0, pow: 0 };
  if (!p || !p.gear) return s;
  for (const sl of PET_GEAR_SLOTS) { const st = petEntryStats(p.gear[sl]); for (const k in st) s[k] += st[k]; }
  return s;
}
// the Bond bonus: 25% of the Collar's and Vest's attack / crit / health / defence goes to the hero too
export const BOND_SHARE = 0.25;
export function bondStats(p) {
  const out = {}; if (!p || !p.gear) return out;
  for (const sl of ['collar', 'vest']) { const st = petEntryStats(p.gear[sl]); for (const k of ['atk', 'crit', 'hp', 'def']) if (st[k]) out[k] = Math.round(((out[k] || 0) + st[k] * BOND_SHARE) * 10) / 10; }
  return out;
}
export function petEnhCost(e) {
  const it = petGearItem(e); if (!it) return null;
  const lv = e.enh || 0; if (lv >= MAX_ENH) return null;
  const ores = ['ore_copper', 'ore_iron', 'ore_silver', 'ore_gold', 'ore_void'];
  return { coins: Math.round(30 * (lv + 1) * (1 + it.rarity * 0.8)), ore: ores[Math.min(4, it.rarity + (lv >= 6 ? 1 : 0))], n: 1 + (lv >> 1) };
}

// ---------------------------------------------------------------- the form
export const synDuration = (p) => (p ? SYN.base + SYN.perLvl * (p.lvl | 0) + SYN.long * rankOf(p, 'long') + petGearStats(p).time : SYN.base);
export const synFillMul = (p) => 1 + RANK.surge * rankOf(p, 'surge') + petGearStats(p).fill / 100;
// how hard the form hits, as a share of the hero's attack: 80%, a little more with a strong Collar
export const formAtkMul = (p) => SYN.atkMul * (1 + petGearStats(p).atk * 0.004);
// form skill power: +15% per rank, plus the Charm's skill power
export const formSkillMul = (p, n) => 1 + RANK.form * rankOf(p, 'f' + n) + petGearStats(p).pow / 100;
// The two skills of each form. pose = which pose of js/petforms.js the model holds (FORM_INFO.skills order).
// k = what main.js does: quake | wall | lance | dawn | volley | blaze | fists | erupt | thunder | gale | tidal | fortress |
// prism | dazzle | fangs | howl. mul = damage as a share of the hero's attack (per hit where n hits), r = radius.
export const FORM_SK = {
  pebble: [
    { name: 'Quake Slam', pose: 2, cd: 8, k: 'quake', mul: 2.6, r: 4.5, stun: 1.5, desc: 'Slams its mace down: the ground cracks and foes near the target are stunned.' },
    { name: 'Stone Wall', pose: 1, cd: 16, k: 'wall', guard: 0.4, dur: 5, desc: 'Raises its shield: you and friends take 40% less damage for 5 s.' }],
  skyclaw: [
    { name: 'Sky Lance Charge', pose: 1, cd: 8, k: 'lance', mul: 3, knock: 4, desc: 'Charges with its lance and knocks foes back.' },
    { name: 'Dawn Wings', pose: 2, cd: 16, k: 'dawn', heal: 0.2, desc: 'Wings of dawn light heal you and friends by 20%.' }],
  cinder: [
    { name: 'Flame Volley', pose: 1, cd: 7, k: 'volley', n: 9, mul: 0.36, desc: 'Burning arrows, one from each of its nine tails.' },
    { name: 'Nine-Tail Blaze', pose: 2, cd: 16, k: 'blaze', amp: 0.25, dur: 8, mul: 1, desc: 'Its tails blaze: the target takes 25% more damage for 8 s.' }],
  fizzle: [
    { name: 'Magma Fists', pose: 1, cd: 7, k: 'fists', n: 6, mul: 0.5, desc: 'A flurry of burning punches.' },
    { name: 'Eruption Roar', pose: 2, cd: 15, k: 'erupt', mul: 2.2, r: 6, desc: 'Fire erupts around it and burns every foe nearby.' }],
  nimbus: [
    { name: 'Thunderhead', pose: 1, cd: 7, k: 'thunder', n: 5, mul: 2, desc: 'Its thundercloud throws lightning that leaps between 5 foes.' },
    { name: 'Gale Ward', pose: 2, cd: 18, k: 'gale', heal: 0.25, dur: 5, r: 6, desc: 'A ring of wind pushes foes back and heals you and friends 25% over 5 s.' }],
  shelly: [
    { name: 'Tidal Surge', pose: 2, cd: 8, k: 'tidal', mul: 2.4, r: 6, desc: 'A ring of waves crashes into foes and slows them.' },
    { name: 'Shell Fortress', pose: 1, cd: 18, k: 'fortress', shield: 0.25, desc: 'Shields worth 25% health for you and friends.' }],
  glint: [
    { name: 'Prism Beam', pose: 1, cd: 7, k: 'prism', n: 3, mul: 1, len: 14, desc: 'A rainbow beam that hits 3 times.' },
    { name: 'Dazzle Burst', pose: 2, cd: 24, k: 'dazzle', r: 6, stun: 1.5, mul: 1, desc: 'A blaze of crystal light dazzles foes and refreshes your skill cooldowns.' }],
  sleet: [
    { name: 'Blizzard Fangs', pose: 1, cd: 8, k: 'fangs', n: 3, mul: 0.9, freeze: 2, desc: 'A flurry of ice-blade strikes that freezes the target for 2 s.' },
    { name: 'Howl of Winter', pose: 2, cd: 15, k: 'howl', mul: 1.8, r: 6.5, desc: 'Ice spikes erupt and a snowstorm slows every foe nearby.' }],
};
export const formSkills = (kind) => FORM_SK[kind] || FORM_SK.pebble;

// ---------------------------------------------------------------- the Companion aura
export const PET_AURA = [
  { lvl: 5, name: 'Spark', desc: 'A soft ring under its feet' },
  { lvl: 15, name: 'Glow', desc: 'The ring glows, and motes of light rise' },
  { lvl: 25, name: 'Crest', desc: 'Its element sigil turns under it' },
  { lvl: 35, name: 'Halo', desc: 'A small halo floats above it' },
  { lvl: 45, name: 'Radiance', desc: 'Twin rings turn, and sparkles appear' },
  { lvl: 50, name: 'Bond Star', desc: 'Prismatic rings, and a star shines above it' },
];
export const petAuraTier = (lvl) => PET_AURA.reduce((t, a, i) => ((lvl | 0) >= a.lvl ? i + 1 : t), 0);

// ---------------------------------------------------------------- save data
// fills in and cleans P.pet's Synergy fields (old saves: syn 0, all Pet SP to spend, no gear)
export function fixPet(p) {
  if (!p || typeof p !== 'object') return p;
  p.lvl = Math.max(1, Math.min(PET_MAX, p.lvl | 0 || 1));
  p.syn = Math.max(0, Math.min(SYN.max, +p.syn || 0));
  const r = p.ranks && typeof p.ranks === 'object' ? p.ranks : {}, ranks = {};
  for (const id of RANK_IDS) { const v = Math.max(0, Math.min(RANK_MAX[id], r[id] | 0)); if (v) ranks[id] = v; }
  p.ranks = ranks;
  while (petSpSpent(p) > petSpTotal(p.lvl)) { const id = RANK_IDS.slice().reverse().find((k) => p.ranks[k]); if (!id) break; if (--p.ranks[id] <= 0) delete p.ranks[id]; } // never more spent than earned
  const g = p.gear && typeof p.gear === 'object' ? p.gear : {}, gear = {};
  for (const sl of PET_GEAR_SLOTS) { const e = g[sl], it = petGearItem(e); gear[sl] = it && it.slot === sl ? { id: e.id, enh: Math.max(0, Math.min(MAX_ENH, (e.enh ?? e.l) | 0)) } : null; }
  p.gear = gear;
  p.sp = petSpLeft(p); // kept in the save for reading; the game always works it out from the level and ranks
  p.synT = p.synT ? 1 : 0; // Synergy training done
  return p;
}
