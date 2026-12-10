// Adventure of Dimensions — game content: elements, heroes, skills, items, monsters, quests, guide.
// Pure data (no DOM, no three.js) so every module can import it.

// ------------------------------------------------------------------ dimensions, story order, levels
// Zone ids are fixed (they index ZONE_INFO and the world); the story visits them in STORY order.
// Caves is zone 9 and comes sixth, between the Mountains and the Frost.
export const ZONE_COUNT = 10;
export const STORY = [0, 1, 2, 3, 4, 9, 5, 6, 7, 8];
export const CHAPTER = []; STORY.forEach((z, c) => { CHAPTER[z] = c; }); // zone -> chapter index (0..9)
export const ZONE_LVL = [1, 8, 18, 28, 38, 58, 68, 78, 90, 48]; // monster base level per zone id
export const SHARD_ZONES = [1, 2, 3, 4, 9, 5, 6, 7]; // the eight guardian shards, in story order
export const MAX_LEVEL = 100;
export const xpNeed = (l) => Math.round(40 + 16 * l + 0.3 * l * l);
export const zoneLevel = (z) => ZONE_LVL[z] || 1; // monsters of zone z start at this level
export const spForLevel = (l) => 1 + (l % 5 === 0 ? 1 : 0); // SP gained on reaching level l

// ------------------------------------------------------------------ elements
// water > fire > wind > earth > water
export const ELEMENTS = {
  earth: { name: 'Earth', color: 0x8fd14f, css: '#8fd14f', icon: '◆', beats: 'water', status: 'Stagger: may stun' },
  fire: { name: 'Fire', color: 0xff6a2c, css: '#ff7a3c', icon: '▲', beats: 'wind', status: 'Burn: damage over time' },
  water: { name: 'Water', color: 0x3cb8ff, css: '#4cc0ff', icon: '●', beats: 'fire', status: 'Chill: slows enemies' },
  wind: { name: 'Wind', color: 0xd8f4ff, css: '#cfe8ff', icon: '≋', beats: 'earth', status: 'Gust: knocks back and exposes' },
};
export const ELEM_ORDER = ['earth', 'fire', 'water', 'wind'];
export const ELEM_NONE = { name: 'Neutral', color: 0xdddddd, css: '#dddddd', icon: '○' };
export const elemInfo = (e) => ELEMENTS[e] || ELEM_NONE;
// usage-based mastery: kills made with an element raise its level (each level +3% damage with it)
export const MASTERY_XP = [0, 12, 35, 80, 150, 250, 400, 600, 850, 1150, 1500];
export const MASTERY_PER = 0.03;

// ------------------------------------------------------------------ heroes & skills
const R = (a, b, dp = 2) => [0, 1, 2, 3, 4].map((i) => +(a + (b - a) * i / 4).toFixed(dp)); // ranks 1..5; ranks 6..10 are extended below
export const SKILL_SLOTS = ['Skill 1', 'Skill 2', 'Skill 3', 'Ultimate'];
// where each skill slot comes from (see buildQuest milestones)
export const SKILL_SOURCE = ['Taught by Trainer Hale in Valley Village', 'Awakens when King Gloop, the Valley guardian, falls', 'Awakens when Sandscourge, the third guardian, falls', 'Awakens at the halfway point: when Granitus, the fifth guardian, falls'];
export const MAX_RANK = 10;
export const rankCost = (rank) => 1 + Math.floor(rank / 3);    // SP to raise a skill from `rank` to rank+1
export const rankLevel = (rank) => (rank < 2 ? 1 : (rank - 1) * 10); // hero level needed to reach rank+1 (rank 3 at 10, rank 10 at 80)
export const passiveCost = (rank) => 1 + Math.floor(rank / 2); // SP to raise a passive from `rank` to rank+1
export const skillTier = (rank) => Math.max(1, Math.ceil(rank / 2)); // 1..5: how grand the effect looks
// Skill effect kinds (played by main.js, drawn by fx.js):
//  nova    {r, dmg, knock}                 burst around the hero
//  volley  {n, spread|'ring', speed, dmg, style, pierce, rad, g}  projectiles (rad = explosion radius, g = gravity)
//  beam    {len, w, dmg}                   instant line
//  dash    {dist, dmg}                     blink forward, cutting what is in the way
//  meteor  {n, r, dmg, area, self}         strikes from the sky around the aim point (self: around the hero)
//  buff    {dur, guard, atk, speed, regen, party}  timed boost (party = radius shared with allies)
//  heal    {pct, r}                        heals hero and allies in radius
//  spin    {dur, r, dmg}                   whirl hitting everything around the hero 3 times a second
//  chain   {jumps, dmg, range}             lightning that leaps between enemies
// Any numeric param may be an array of 5 values (ranks 1..5; extended to 10 ranks below). dmg is a multiple of the hero's attack.
export const HERO_ORDER = ['leo', 'kael', 'rokh', 'ignis', 'luna', 'nerissa', 'zia', 'yuki'];
export const HEROES = {
  leo: {
    name: 'Leo', sex: 'm', title: 'The Miner', role: 'Fighter', elem: 'earth', weapon: 'Pickaxe', style: 'melee', gear: 'm',
    hp: 1.15, atk: 1.15, speed: 1, range: 3.3, cd: 0.42, mine: 2.2,
    blurb: 'A fearless boy from the Waking World. His pickaxe hits hard and digs through anything.',
    skills: [
      { name: 'Quake Smash', cd: 8, desc: 'Slams the ground, damaging everything around him.', e: [{ kind: 'nova', r: R(4.5, 7), dmg: R(2, 3.6), knock: 1 }] },
      { name: 'Boulder Toss', cd: 7, desc: 'Hurls heavy boulders that burst on impact.', e: [{ kind: 'volley', n: [1, 1, 2, 2, 3], spread: 0.16, speed: 20, dmg: R(2.2, 3.4), style: 'bomb', rad: R(3, 4.4), g: 16 }] },
      { name: 'Whirling Pick', cd: 11, desc: 'Spins like a drill, shredding all nearby foes.', e: [{ kind: 'spin', dur: R(2.5, 4), r: R(3, 4), dmg: R(0.55, 0.95) }] },
      { name: 'Earthshatter', cd: 45, ult: true, desc: 'The ground erupts: boulders rain down all around Leo.', e: [{ kind: 'meteor', n: R(7, 14, 0), r: R(3.5, 4.5), dmg: R(3, 5), area: 9, self: true }, { kind: 'nova', r: R(7, 9), dmg: R(2, 3), knock: 2 }] },
    ],
  },
  kael: {
    name: 'Kael', sex: 'm', title: 'The Mountain Knight', role: 'Tank', elem: 'earth', weapon: 'Blade', style: 'melee', gear: 'm',
    hp: 1.5, atk: 0.95, speed: 0.95, range: 3.2, cd: 0.48, def: 3,
    blurb: 'Sworn shield of Highpass. Slow, steady and almost impossible to knock down.',
    skills: [
      { name: 'Shield Bash', cd: 6, desc: 'Charges forward shield-first, smashing through enemies.', e: [{ kind: 'dash', dist: R(5, 8), dmg: R(2, 3.4) }] },
      { name: 'Iron Guard', cd: 14, desc: 'Raises his shield: he and nearby allies take far less damage.', e: [{ kind: 'buff', dur: R(5, 8), guard: R(0.5, 0.8), party: 9 }] },
      { name: 'Blade Cyclone', cd: 10, desc: 'A spinning storm of steel.', e: [{ kind: 'spin', dur: R(2.5, 4), r: R(3, 4.2), dmg: R(0.6, 1) }] },
      { name: 'Aegis of the Mountain', cd: 50, ult: true, desc: 'A shockwave, then an unbreakable aura: huge protection and power for the whole party.', e: [{ kind: 'nova', r: R(7, 10), dmg: R(3, 5), knock: 2 }, { kind: 'buff', dur: R(8, 12), guard: R(0.7, 0.9), atk: R(0.2, 0.4), party: 14 }] },
    ],
  },
  rokh: {
    name: 'Rokh', sex: 'm', title: 'The Dune Ranger', role: 'Ranged', elem: 'fire', weapon: 'Longbow', style: 'arrow', gear: 'g',
    hp: 0.95, atk: 0.85, speed: 1.08, cd: 0.36,
    blurb: 'A desert scout whose arrows fly fast and far.',
    skills: [
      { name: 'Arrow Storm', cd: 8, desc: 'Looses a fan of arrows at once.', e: [{ kind: 'volley', n: [5, 7, 9, 11, 13], spread: 0.08, speed: 46, dmg: R(1.1, 1.6), style: 'arrow', g: 3 }] },
      { name: 'Blast Arrow', cd: 7, desc: 'An arrow that explodes where it lands.', e: [{ kind: 'volley', n: [1, 1, 1, 2, 3], spread: 0.12, speed: 40, dmg: R(2.4, 4), style: 'arrow', rad: R(3, 4.5), g: 3 }] },
      { name: "Hunter's Focus", cd: 18, desc: 'Sharpens his senses: faster and deadlier for a while.', e: [{ kind: 'buff', dur: R(6, 10), atk: R(0.25, 0.5), speed: R(0.15, 0.3) }] },
      { name: 'Rain of Arrows', cd: 45, ult: true, desc: 'Darkens the sky with arrows over a wide area.', e: [{ kind: 'meteor', n: R(16, 30, 0), r: R(2, 2.6), dmg: R(1.6, 2.6), area: 8 }] },
    ],
  },
  ignis: {
    name: 'Ignis', sex: 'm', title: 'The Bombardier', role: 'Area damage', elem: 'fire', weapon: 'Bombs', style: 'bomb', gear: 'm',
    hp: 1.05, atk: 1.05, speed: 0.98, cd: 0.8,
    blurb: 'A forge apprentice from the lava fields. Lobs bombs that explode over a wide area.',
    skills: [
      { name: 'Inferno', cd: 10, desc: 'A ring of flame erupts around him.', e: [{ kind: 'nova', r: R(5.5, 8), dmg: R(2.4, 4), knock: 1 }] },
      { name: 'Cluster Bombs', cd: 8, desc: 'Throws a spread of bombs.', e: [{ kind: 'volley', n: [3, 4, 5, 6, 7], spread: 0.2, speed: 16, dmg: R(1.3, 2), style: 'bomb', rad: R(2.6, 3.4), g: 18 }] },
      { name: 'Blazing Aura', cd: 14, desc: 'Wreathes himself in fire that scorches anything close.', e: [{ kind: 'spin', dur: R(4, 6), r: R(3.2, 4.4), dmg: R(0.45, 0.8) }] },
      { name: 'Meteor Strike', cd: 50, ult: true, desc: 'Calls down blazing meteors on the target.', e: [{ kind: 'meteor', n: [1, 2, 3, 4, 5], r: R(5, 6.5), dmg: R(6, 9), area: 4 }] },
    ],
  },
  luna: {
    name: 'Luna', sex: 'f', title: 'The Angel', role: 'Ranged flier', elem: 'wind', weapon: 'Staff', style: 'bolt', gear: 'g',
    hp: 0.95, atk: 0.92, speed: 1.05, cd: 0.44, wings: true,
    blurb: 'A girl from the Waking World, given wings by the scroll. Double-jumps, glides and fires bolts of starlight.',
    skills: [
      { name: 'Starburst', cd: 9, desc: 'Starlight bolts burst out in every direction.', e: [{ kind: 'volley', n: [10, 12, 14, 16, 20], spread: 'ring', speed: 24, dmg: R(1.3, 2), style: 'bolt' }] },
      { name: 'Healing Light', cd: 16, desc: 'A warm light heals her and nearby allies.', e: [{ kind: 'heal', pct: R(0.25, 0.5), r: 10 }] },
      { name: 'Gale Wings', cd: 10, desc: 'Dashes on a gust of wind and moves swiftly afterwards.', e: [{ kind: 'dash', dist: R(7, 11), dmg: R(1.6, 2.8) }, { kind: 'buff', dur: R(4, 7), speed: R(0.25, 0.45) }] },
      { name: 'Starfall', cd: 45, ult: true, desc: 'Stars fall from the heavens onto her foes.', e: [{ kind: 'meteor', n: R(8, 16, 0), r: R(3, 4), dmg: R(2.6, 4.4), area: 8 }] },
    ],
  },
  nerissa: {
    name: 'Nerissa', sex: 'f', title: 'The Tidecaller', role: 'Healer', elem: 'water', weapon: 'Trident', style: 'melee', gear: 'm',
    hp: 1.1, atk: 1, speed: 1, range: 4.3, cd: 0.5, swim: true,
    blurb: 'A sea-priestess of Port Coral. Her long trident keeps foes at bay and her magic heals the party.',
    skills: [
      { name: 'Healing Tide', cd: 14, desc: 'Heals herself and every ally nearby.', e: [{ kind: 'heal', pct: R(0.3, 0.6), r: 10 }] },
      { name: 'Tidal Lance', cd: 8, desc: 'A crashing line of water pierces everything ahead.', e: [{ kind: 'beam', len: R(16, 24), w: R(1.4, 2.4), dmg: R(2.4, 4) }] },
      { name: 'Whirlpool', cd: 11, desc: 'Spins her trident in a churning vortex.', e: [{ kind: 'spin', dur: R(2.5, 4), r: R(3.6, 4.8), dmg: R(0.55, 0.9) }] },
      { name: "Leviathan's Call", cd: 50, ult: true, desc: 'Geysers erupt across the battlefield while the tide heals the party.', e: [{ kind: 'meteor', n: R(7, 13, 0), r: R(3.5, 4.5), dmg: R(2.8, 4.6), area: 9, self: true }, { kind: 'heal', pct: R(0.4, 0.7), r: 14 }] },
    ],
  },
  zia: {
    name: 'Zia', sex: 'f', title: 'The Crystal Mage', role: 'Piercing magic', elem: 'wind', weapon: 'Orb', style: 'pierce', gear: 'g',
    hp: 0.9, atk: 0.8, speed: 1, cd: 0.5,
    blurb: 'A scholar of Prism Hollow. Her crystal shards pass straight through whole lines of monsters.',
    skills: [
      { name: 'Prism Ray', cd: 9, desc: 'A blinding beam strikes every monster in a line.', e: [{ kind: 'beam', len: R(26, 36), w: R(0.9, 1.8), dmg: R(3, 5) }] },
      { name: 'Chain Spark', cd: 7, desc: 'Lightning leaps from foe to foe.', e: [{ kind: 'chain', jumps: [3, 4, 5, 6, 8], dmg: R(1.6, 2.6), range: 9 }] },
      { name: 'Crystal Barrier', cd: 16, desc: 'A shell of crystal shields her and mends her wounds.', e: [{ kind: 'buff', dur: R(5, 8), guard: R(0.45, 0.7), regen: R(0.03, 0.06), party: 6 }] },
      { name: 'Prismatic Storm', cd: 45, ult: true, desc: 'Shards and rays burst in every direction.', e: [{ kind: 'volley', n: [16, 20, 24, 28, 36], spread: 'ring', speed: 26, dmg: R(1.8, 3), style: 'shard', pierce: true }, { kind: 'beam', len: 36, w: R(1.6, 2.6), dmg: R(4, 6.5) }] },
    ],
  },
  yuki: {
    name: 'Yuki', sex: 'f', title: 'The Frost Blade', role: 'Scout', elem: 'water', weapon: 'Daggers', style: 'melee', gear: 'g',
    hp: 0.95, atk: 0.62, speed: 1.25, range: 2.9, cd: 0.24,
    blurb: 'The fastest hunter of the frozen north. Strikes in a blur and is gone before the snow settles.',
    skills: [
      { name: 'Blink Dash', cd: 5, desc: 'Dashes forward in a flash, cutting everything in her path.', e: [{ kind: 'dash', dist: R(8, 12), dmg: R(3, 5) }] },
      { name: 'Frost Fan', cd: 7, desc: 'Flings a fan of icy knives.', e: [{ kind: 'volley', n: [5, 6, 7, 8, 9], spread: 0.11, speed: 34, dmg: R(1.6, 2.4), style: 'shard' }] },
      { name: "Winter's Edge", cd: 18, desc: 'Enters a deadly focus: faster, stronger.', e: [{ kind: 'buff', dur: R(6, 10), atk: R(0.3, 0.6), speed: R(0.15, 0.3) }] },
      { name: 'Thousand Cuts', cd: 45, ult: true, desc: 'A blizzard of slashes shreds everything around her.', e: [{ kind: 'spin', dur: R(3, 4.5), r: R(4.5, 6), dmg: R(1.3, 2.2) }, { kind: 'buff', dur: 4, guard: 0.6 }] },
    ],
  },
};
// Skill params given as 5 rank values grow on for ranks 6..10 (15% of the rank 1→5 gain per rank).
for (const h of HERO_ORDER) for (const s of HEROES[h].skills) for (const fx of s.e) for (const k in fx) {
  const v = fx[k]; if (!Array.isArray(v) || v.length !== 5) continue;
  const int = v.every((x) => Number.isInteger(x)), step = (v[4] - v[0]) * 0.15;
  for (let r = 6; r <= 10; r++) { const x = v[4] + step * (r - 5); v.push(int ? Math.round(x) : +x.toFixed(2)); }
}

// passive talents bought with SP (10 ranks each)
export const PASSIVES = {
  vit: { name: 'Vitality', desc: '+4% maximum health per rank', per: 0.04 },
  pow: { name: 'Power', desc: '+3.5% attack per rank', per: 0.035 },
  focus: { name: 'Focus', desc: '+2% critical chance per rank', per: 2 },
  haste: { name: 'Haste', desc: 'Skills recharge 3% faster per rank', per: 3 },
  attune: { name: 'Attunement', desc: '+5% extra damage when striking an elemental weakness, per rank', per: 0.05 },
};
export const PASSIVE_ORDER = ['vit', 'pow', 'focus', 'haste', 'attune'];

// ------------------------------------------------------------------ items
export const RARITY = [
  { name: 'Common', css: '#d8d8d8' }, { name: 'Uncommon', css: '#6fdc6f' }, { name: 'Rare', css: '#5aa8ff' },
  { name: 'Epic', css: '#c77dff' }, { name: 'Legendary', css: '#ffb347' },
];
// one gear tier per chapter (story order): tier t is sold and found in the dimension STORY[t]
export const TIERS = ['Copper', 'Iron', 'Steel', 'Silver', 'Golden', 'Mithril', 'Frostforged', 'Crystal', 'Ember', 'Star'];
export const TIER_COLORS = [0xc87f4a, 0x9aa4b0, 0xc8d0dc, 0xe8eef6, 0xf2c230, 0x8af0d0, 0x9ad8ff, 0x7ae0ff, 0xff7a2c, 0xfff6c0];
export const TIER_COUNT = 10;
export const tierLevel = (t) => Math.max(1, ZONE_LVL[STORY[t]] - 4); // level needed to equip gear of tier t
export const ZONE_ELEM = ['none', 'earth', 'fire', 'water', 'wind', 'water', 'wind', 'fire', 'none', 'earth'];
export const TIER_ELEM = STORY.map((z) => ZONE_ELEM[z]);
export const BAG_SIZE = 30, STASH_SIZE = 60, MAX_ENH = 10, ENH_STEP = 0.08, SELL_RATE = 0.4;
export const STAT_LABEL = { atk: 'Attack', hp: 'Health', def: 'Armour', crit: 'Crit chance', speed: 'Move speed', cdr: 'Cooldowns', lifesteal: 'Lifesteal', xp: 'Bonus XP', coin: 'Bonus coins', regen: 'Health regen' };
export const STAT_UNIT = { crit: '%', speed: '%', cdr: '%', lifesteal: '%', xp: '%', coin: '%', regen: '/s' };
export const ITEMS = {};
const item = (id, o) => { ITEMS[id] = { id, rarity: 0, price: 0, stack: ['weapon', 'armor', 'accessory', 'mount'].includes(o.type) ? 1 : 99, ...o }; };

// --- weapons: every hero has one line of 10 tiers, plus an epic "guardian" version dropped by each guardian
const WEAPON_PERKS = [
  {}, { crit: 4 }, { elemDmg: { fire: 0.1 } }, { lifesteal: 3 }, { cdr: 6 }, { crit: 6, elemDmg: { earth: 0.1 } }, { elemDmg: { water: 0.12 }, speed: 4 },
  { elemDmg: { wind: 0.12 }, crit: 6 }, { lifesteal: 5, crit: 8 }, { elemDmg: { earth: 0.12, fire: 0.12, water: 0.12, wind: 0.12 }, cdr: 8 },
];
export const BOSS_SHORT = ['Gloop', 'Mossback', 'Sandscourge', 'Brine', 'Granitus', 'Frostmaw', 'Prisma', 'Ignarok', 'Malgrath', 'Gloomfang']; // by zone
const ALL4 = (v) => ({ earth: v, fire: v, water: v, wind: v });
const rar = (t) => (t < 2 ? 0 : t < 5 ? 1 : t < 8 ? 2 : 3);
export const weaponAtk = (t) => Math.round(6 + 10 * t + 0.8 * t * t);
for (const h of HERO_ORDER) {
  const noun = HEROES[h].weapon;
  for (let t = 0; t < TIER_COUNT; t++) {
    const price = Math.round(40 + 60 * Math.pow(t, 1.7)), lvl = tierLevel(t);
    item(`w_${h}_${t}`, { type: 'weapon', hero: h, tier: t, lvl, name: `${TIERS[t]} ${noun}`, rarity: rar(t), price,
      stats: { atk: weaponAtk(t), ...WEAPON_PERKS[t] }, desc: `${HEROES[h].name}'s ${noun.toLowerCase()}.` });
    const z = STORY[t], e = ZONE_ELEM[z], boss = BOSS_SHORT[z];
    const st = { atk: Math.round(weaponAtk(t) * 1.2) + 3, crit: 5 + t, ...(e !== 'none' ? { elemDmg: { [e]: 0.18 } } : { elemDmg: ALL4(t === 9 ? 0.18 : 0.08), lifesteal: t === 9 ? 6 : 3 }) };
    item(`w_${h}_${t}g`, { type: 'weapon', hero: h, tier: t, lvl, name: `${boss}'s ${noun}`, rarity: t === 9 ? 4 : 3, price: Math.round(price * 1.6), stats: st, guardian: true,
      desc: `Won from ${boss}. Hums with ${e === 'none' ? 'every element' : e}.` });
  }
}
// --- armour: Mail (tough) and Garb (quick) at every tier; resists the element of the dimension it comes from
for (let t = 0; t < TIER_COUNT; t++) {
  const e = TIER_ELEM[t], res = e !== 'none' ? { res: { [e]: 0.2 } } : (t === 9 ? { res: ALL4(0.15) } : {});
  const price = Math.round(34 + 50 * Math.pow(t, 1.7)), lvl = tierLevel(t), hp = 14 + 24 * t + 2.2 * t * t;
  item(`a_${t}_m`, { type: 'armor', tier: t, lvl, style: 'm', name: `${TIERS[t]} Mail`, rarity: rar(t), price, stats: { hp: Math.round(hp), def: +(1 + 2 * t).toFixed(1), ...res }, desc: 'Heavy plates: more health and armour.' });
  item(`a_${t}_g`, { type: 'armor', tier: t, lvl, style: 'g', name: `${TIERS[t]} Garb`, rarity: rar(t), price, stats: { hp: Math.round(hp * 0.6), def: +(0.5 + 1.1 * t).toFixed(1), speed: 3 + Math.round(t * 0.6), crit: 2 + Math.round(t * 0.6), cdr: t, ...res }, desc: 'Light cloth: quicker, sharper, shorter cooldowns.' });
}
// --- accessories (lvl = level needed to wear)
const acc = (id, name, rarity, price, stats, desc, lvl = 1) => item(id, { type: 'accessory', name, rarity, price, stats, desc, lvl });
acc('acc_vigor', 'Ring of Vigor', 1, 90, { hp: 40 }, 'A warm band that toughens the wearer.');
acc('acc_fang', 'Fang Charm', 1, 110, { crit: 6 }, 'Sharpens your eye for weak spots.');
acc('acc_boots', 'Swiftfoot Anklet', 1, 120, { speed: 8 }, 'Lightens every step.');
acc('acc_lens', "Scholar's Lens", 1, 140, { xp: 12 }, 'You learn faster from every fight.');
acc('acc_coin', "Merchant's Coin", 1, 140, { coin: 20 }, 'Monsters seem to carry more coins.');
acc('acc_locket', 'Mending Locket', 2, 360, { regen: 4, hp: 80 }, 'Slowly knits wounds closed.', 20);
acc('acc_earth', 'Stone Sigil', 2, 300, { elemDmg: { earth: 0.15 }, res: { wind: 0.15 } }, 'Earth strikes harder; wind hurts less.', 8);
acc('acc_fire', 'Ember Ring', 2, 300, { elemDmg: { fire: 0.15 }, res: { water: 0.15 } }, 'Fire strikes harder; water hurts less.', 8);
acc('acc_water', 'Tide Pearl', 2, 300, { elemDmg: { water: 0.15 }, res: { earth: 0.15 } }, 'Water strikes harder; earth hurts less.', 8);
acc('acc_wind', 'Gale Feather', 2, 300, { elemDmg: { wind: 0.15 }, res: { fire: 0.15 } }, 'Wind strikes harder; fire hurts less.', 8);
acc('acc_tooth', 'Vampire Tooth', 2, 520, { lifesteal: 5 }, 'Every hit heals a little.', 30);
acc('acc_lantern', 'Miner\'s Lantern', 2, 700, { crit: 6, xp: 10, def: 4 }, 'A little light for dark places. Found deep in the caves.', 44);
acc('acc_glass', 'Frozen Hourglass', 3, 900, { cdr: 12 }, 'Skills return sooner.', 54);
acc('acc_emblem', "Guardian's Emblem", 3, 1100, { hp: 260, def: 10 }, 'The mark of a true protector.', 60);
acc('acc_fury', 'Band of Fury', 3, 1300, { atk: 40, crit: 8 }, 'Raw striking power.', 70);
acc('acc_four', 'Emblem of Four', 4, 2500, { elemDmg: ALL4(0.2), hp: 150, cdr: 8 }, 'Awarded to those who master every element.', 30);
// party-only treasures: Storm Rifts and Twin Seal vaults
acc('acc_bond', 'Friendship Band', 3, 800, { hp: 120, regen: 3, def: 4 }, 'Two hearts, one band. Earned by heroes who fight side by side.', 10);
acc('acc_storm', 'Stormcaller Charm', 3, 1400, { cdr: 10, crit: 6 }, 'Crackles with the energy of a closed Storm Rift.', 20);
acc('acc_rift', 'Riftwalker Band', 3, 1800, { speed: 10, lifesteal: 4, xp: 10 }, 'Lets you step between storms. Only found in Storm Rifts.', 40);
acc('acc_heart', 'Heart of the Storm', 4, 4000, { elemDmg: ALL4(0.15), hp: 300, atk: 30 }, 'The core of a Rift Horror. Only the bravest parties ever see one.', 70);
acc('acc_twin', 'Twin Seal Signet', 3, 1600, { crit: 8, def: 8, coin: 15 }, 'Opens doors meant for two. Found in Twin Seal vaults.', 20);
// --- consumables, food, seeds, materials, mounts
item('potion_s', { type: 'consumable', name: 'Small Potion', price: 14, use: { heal: 0.35 }, potion: true, desc: 'Restores 35% health.' });
item('potion_m', { type: 'consumable', name: 'Potion', price: 34, rarity: 1, use: { heal: 0.6 }, potion: true, desc: 'Restores 60% health.' });
item('potion_l', { type: 'consumable', name: 'Grand Potion', price: 80, rarity: 2, use: { heal: 1 }, potion: true, desc: 'Restores all health.' });
item('antidote', { type: 'consumable', name: 'Antidote', price: 20, use: { cure: true, heal: 0.1 }, desc: 'Cures poison, burns, slows and roots.' });
item('elixir_atk', { type: 'consumable', name: 'Elixir of Might', price: 60, rarity: 1, use: { buff: { atk: 0.25, dur: 90 } }, desc: '+25% attack for 90 seconds.' });
item('elixir_guard', { type: 'consumable', name: 'Elixir of Stone', price: 60, rarity: 1, use: { buff: { guard: 0.3, dur: 90 } }, desc: 'Take 30% less damage for 90 seconds.' });
item('scroll_home', { type: 'consumable', name: 'Waystone Scroll', price: 40, rarity: 1, use: { home: true }, desc: 'Whisks you to the last waystone you rested at.' });
item('carrot', { type: 'consumable', name: 'Carrot', price: 6, use: { heal: 0.15 }, desc: 'Crunchy. Restores 15% health.' });
item('pumpkin', { type: 'consumable', name: 'Pumpkin Pie', price: 18, use: { heal: 0.3, buff: { regen: 0.02, dur: 30 } }, desc: 'Restores 30% health and mends you for a while.' });
item('starfruit', { type: 'consumable', name: 'Starfruit', price: 40, rarity: 2, use: { buff: { xp: 20, dur: 300 } }, desc: '+20% XP for five minutes.' });
item('cactus_fruit', { type: 'consumable', name: 'Cactus Fruit', price: 7, use: { heal: 0.12 }, desc: 'Juicy. Restores 12% health.' });
item('glowcap', { type: 'consumable', name: 'Glowcap Stew', price: 30, rarity: 1, use: { heal: 0.4, buff: { speed: 0.15, dur: 60 } }, desc: 'Restores 40% health and quickens your step.' });
item('seed_wheat', { type: 'seed', name: 'Wheat Seeds', price: 4, crop: 'wheat', gives: 'wheat', grow: 150, yield: [3, 5], desc: 'Grows in a few minutes. Sells well in bulk.' });
item('seed_carrot', { type: 'seed', name: 'Carrot Seeds', price: 8, crop: 'carrot', gives: 'carrot', grow: 210, yield: [2, 4], desc: 'A healthy snack for the road.' });
item('seed_pumpkin', { type: 'seed', name: 'Pumpkin Seeds', price: 16, crop: 'pumpkin', gives: 'pumpkin', grow: 330, yield: [1, 3], desc: 'Slow, but worth it.' });
item('seed_starfruit', { type: 'seed', name: 'Starfruit Seeds', price: 45, rarity: 2, crop: 'starfruit', gives: 'starfruit', grow: 600, yield: [1, 2], desc: 'A rare crop from beyond the Rift.' });
const mat = (id, name, price, rarity = 0, desc = 'A material. Smiths use ore; merchants buy the rest.') => item(id, { type: 'material', name, price, rarity, desc });
mat('wheat', 'Wheat', 5); mat('herb', 'Wild Herb', 6); mat('wood', 'Timber', 3); mat('crystal_shard', 'Crystal Shard', 14, 1);
mat('ore_copper', 'Copper Ore', 8); mat('ore_iron', 'Iron Ore', 14); mat('ore_silver', 'Silver Ore', 24, 1); mat('ore_gold', 'Gold Ore', 40, 1); mat('ore_void', 'Void Ore', 70, 2);
// monster materials, roughly priced by the chapter they come from
[['m_gel', 'Slime Gel', 0], ['m_hide', 'Tough Hide', 0], ['m_sting', 'Wasp Stinger', 0], ['m_wing', 'Leather Wing', 0],
  ['m_fang', 'Thorn Fang', 1], ['m_bark', 'Living Bark', 1], ['m_silk', 'Spider Silk', 1],
  ['m_shell', 'Hard Shell', 2], ['m_wrap', 'Ancient Wrap', 2], ['m_scale', 'Serpent Scale', 2],
  ['m_brine', 'Sea Essence', 3], ['m_pearl', 'Jelly Pearl', 3],
  ['m_stone', 'Golem Core', 4], ['m_feather', 'Storm Feather', 4],
  ['m_chitin', 'Beetle Chitin', 5], ['m_spore', 'Glow Spore', 5],
  ['m_frostfur', 'Frost Fur', 6], ['m_icecore', 'Ice Core', 6], ['m_tusk', 'Woolly Tusk', 6],
  ['m_shard', 'Living Shard', 7], ['m_gem', 'Raw Gem', 7],
  ['m_ember', 'Ember Heart', 8], ['m_ash', 'Ash Veil', 8],
  ['m_void', 'Void Dust', 9]].forEach(([id, name, c]) => mat(id, name, 4 + 6 * c, c >= 7 ? 1 : 0));
mat('m_trophy', 'Mini Boss Trophy', 90, 2, 'Proof you felled a mini boss. Worth a lot to merchants.');
mat('m_riftcore', 'Rift Core', 160, 3, 'A crackling shard of a Storm Rift. Merchants pay handsomely.');
item('mount_strider', { type: 'mount', name: 'Strider Whistle', rarity: 2, price: 260, mount: 'strider', mspeed: 1.6, desc: 'Calls a fleet-footed strider to ride.' });
item('mount_wolf', { type: 'mount', name: 'Frostwolf Horn', rarity: 3, price: 1800, mount: 'wolf', mspeed: 1.85, desc: 'Calls a great wolf that outruns the wind.' });
item('mount_drake', { type: 'mount', name: 'Drake Whistle', rarity: 4, price: 6000, mount: 'drake', mspeed: 2.1, desc: 'Calls a young drake. Nothing on the ground is faster.' });
// which ore an enhancement needs, by item tier
export const ENH_ORE = ['ore_copper', 'ore_copper', 'ore_iron', 'ore_iron', 'ore_silver', 'ore_silver', 'ore_gold', 'ore_gold', 'ore_void', 'ore_void'];

// merchant stock per zone id (the hero's weapon and both armours of that dimension's tier are added by rpg.shopStock)
export const SHOP_EXTRA = [
  ['potion_s', 'antidote', 'carrot', 'seed_wheat', 'seed_carrot', 'seed_pumpkin', 'scroll_home', 'acc_vigor'],
  ['potion_s', 'potion_m', 'antidote', 'scroll_home', 'acc_fang', 'acc_boots', 'acc_earth'],
  ['potion_s', 'potion_m', 'antidote', 'elixir_atk', 'scroll_home', 'acc_lens', 'acc_coin', 'acc_fire'],
  ['potion_m', 'antidote', 'elixir_guard', 'scroll_home', 'acc_locket', 'acc_water', 'seed_starfruit'],
  ['potion_m', 'potion_l', 'antidote', 'elixir_atk', 'scroll_home', 'acc_wind', 'acc_tooth'],
  ['potion_m', 'potion_l', 'antidote', 'elixir_guard', 'scroll_home', 'acc_glass', 'mount_wolf'],
  ['potion_l', 'antidote', 'elixir_atk', 'elixir_guard', 'scroll_home', 'acc_emblem'],
  ['potion_l', 'antidote', 'elixir_atk', 'elixir_guard', 'scroll_home', 'acc_fury', 'mount_drake'],
  ['potion_l', 'antidote', 'elixir_atk', 'elixir_guard'],
  ['potion_m', 'potion_l', 'antidote', 'glowcap', 'elixir_guard', 'scroll_home', 'acc_lantern'],
];

// ------------------------------------------------------------------ dimensions & monsters
// Monster species (no species is shared between dimensions). Fields:
//  name, model (species key for models.js), color, accent, elem ('random' = rolled per monster), immune: [elems], drop,
//  night (only after dark), fly: 'fly' (winged, swoops) | 'float' (hovers), small, hp (health multiplier), spd (+speed),
//  atk: main attack  bite | charge | leap | slam | spin | swoop | shot | spread | lob | beam | breath
//  alt: second ability (altCd seconds)  howl | heal | summon | burrow | blink | pull | slam | spread | spin
//  hit: on-hit effect  web | freeze | burn | poison | leech      pool: ground pool a lob leaves  gel | poison | spore | lava
//  death: split | explode      armor (basic attacks do less), stealth (unseen until close), shield (bubble ability)
// Mini bosses and guardians use `moves` (abilities they rotate through) and `summon` (indexes into the zone's mobs).
// Guardians also have `arena` (where and how they are called: ritual touch | light | break | waves).
export const ZONE_INFO = [
  { // 0
    name: 'Dimension of Valley', place: 'Valley Village', keeper: 'Elder Rowan', sky: [0.53, 0.78, 0.96], light: 1, elem: 'none', tag: 'A peaceful land of meadows and rivers',
    mobs: [
      { name: 'Meadow Slime', model: 'slime', color: 0x6cd96c, elem: 'none', drop: 'm_gel', atk: 'bite', hop: true },
      { name: 'Wild Boar', model: 'boar', color: 0x8a5a3a, elem: 'none', drop: 'm_hide', atk: 'charge', spd: 0.6 },
      { name: 'Field Wasp', model: 'wasp', color: 0xe8c030, elem: 'wind', drop: 'm_sting', fly: 'fly', small: true, atk: 'shot' },
      { name: 'Moon Bat', model: 'bat', color: 0x4a3a6a, elem: 'none', drop: 'm_wing', fly: 'fly', night: true, atk: 'swoop', hit: 'leech' },
    ],
    minis: [
      { name: 'Big Bertha', model: 'boar', color: 0x6a3a22, accent: 0xffd060, elem: 'earth', moves: ['charge', 'slam', 'charge'], lair: 'a trampled hog wallow' },
      { name: 'Queen Buzz', model: 'wasp', color: 0xf0b020, accent: 0xff5030, elem: 'wind', fly: 'fly', moves: ['spread', 'summon', 'shot'], summon: [2], lair: 'a giant hive in an old oak' },
    ],
    boss: { name: 'King Gloop, the Great Slime', model: 'kingslime', color: 0x58d058, accent: 0xffd75e, elem: 'none', moves: ['leap', 'lob', 'slam'], pool: 'gel', splitAt: [0.66, 0.33], summon: [0],
      arena: { name: 'Slime Hollow', ritual: 'touch', node: 'Old Bell', text: 'Ring the Old Bell in Slime Hollow' } },
  },
  { // 1
    name: 'Dimension of Woods', place: 'Fernhollow Camp', keeper: 'Ranger Fern', sky: [0.46, 0.7, 0.62], light: 0.9, elem: 'earth', tag: 'Ancient trees and creatures of Earth',
    shard: 'Leaf Shard', shardColor: '#5fd35f',
    mobs: [
      { name: 'Thorn Wolf', model: 'wolf', color: 0x5d6b4a, elem: 'earth', drop: 'm_fang', atk: 'leap', alt: 'howl', altCd: 12, spd: 0.6 },
      { name: 'Bark Sprite', model: 'sprite', color: 0x7a5a36, elem: 'earth', drop: 'm_bark', small: true, atk: 'lob' },
      { name: 'Web Spider', model: 'spider', color: 0x3a3a44, elem: 'none', drop: 'm_silk', atk: 'shot', hit: 'web' },
      { name: 'Glow Wisp', model: 'wisp', color: 0x9af0b0, elem: 'wind', drop: 'm_bark', fly: 'float', night: true, atk: 'shot', alt: 'blink', altCd: 6 },
    ],
    minis: [
      { name: 'Old Grimfang', model: 'wolf', color: 0x39402e, accent: 0xb8ff6a, elem: 'earth', moves: ['leap', 'howl', 'summon', 'leap'], summon: [0], lair: 'a den under a fallen giant tree' },
      { name: 'Mother Weaver', model: 'spider', color: 0x2a2a34, accent: 0xb8ff6a, elem: 'none', moves: ['spread', 'summon', 'shot'], hit: 'web', summon: [2], lair: 'a hollow choked with webs' },
    ],
    boss: { name: 'Mossback, the Elder Treant', model: 'treant', color: 0x5a4226, accent: 0x3f9a3f, elem: 'earth', moves: ['slam', 'beam', 'summon', 'slam'], summon: [1], hit: 'web',
      arena: { name: 'Heart Grove', ritual: 'break', variant: 'root', node: 'Corrupted Root', text: 'Destroy the Corrupted Roots in the Heart Grove' } },
    hello: ['Easy now, traveller. These woods bite back.', 'Something has soured the old treant Mossback. His roots choke every path.', 'Most things here are creatures of Earth — Wind cuts them down, Water barely scratches them.', 'Watch your step on the giant mushrooms: they bounce you sky-high. Handy for reaching high places!', 'Thin out the monsters first — prove you can handle yourself.'],
    done: ['Well fought! Take this weapon.', 'Mossback sleeps in the Heart Grove, bound by Corrupted Roots. Destroy the roots and he will come for you.', 'But first, seek the Temple of Earth deep in the woods — its trial will teach you a new element. And beware Old Grimfang, the pack leader.'],
  },
  { // 2
    name: 'Dimension of Sand', place: 'Dune Rest', keeper: 'Nomad Zahra', sky: [0.93, 0.82, 0.58], light: 1.05, elem: 'fire', tag: 'Burning dunes ruled by Fire',
    shard: 'Sun Shard', shardColor: '#ffc93c',
    mobs: [
      { name: 'Dune Scorpion', model: 'scorpion', color: 0xb0843c, elem: 'fire', drop: 'm_shell', atk: 'bite', hit: 'poison', armor: true },
      { name: 'Dust Mummy', model: 'mummy', color: 0xd8cfa8, elem: 'earth', drop: 'm_wrap', atk: 'bite', alt: 'pull', altCd: 7, hp: 1.3, spd: -0.8 },
      { name: 'Sand Wyrm', model: 'sandworm', color: 0xd89a3c, elem: 'fire', drop: 'm_scale', atk: 'shot', alt: 'burrow', altCd: 8 },
      { name: 'Cactus Golem', model: 'cactus', color: 0x5a9a4a, elem: 'earth', drop: 'cactus_fruit', night: true, atk: 'spread', ring: true, hp: 1.4, spd: -0.6 },
    ],
    minis: [
      { name: 'Queen Sting', model: 'scorpion', color: 0x6a2a1a, accent: 0xff5030, elem: 'fire', moves: ['charge', 'lob', 'bite', 'lob'], pool: 'poison', hit: 'poison', lair: 'a nest of bones in the dunes' },
      { name: 'Pharaoh Dustwrap', model: 'mummy', color: 0xe8dcb0, accent: 0xffd75e, elem: 'earth', moves: ['summon', 'pull', 'beam', 'pull'], summon: [1], lair: 'a half-buried tomb' },
    ],
    boss: { name: 'Sandscourge, the Scorpion King', model: 'scorpionking', color: 0x8c5a1e, accent: 0xffc93c, elem: 'fire', moves: ['charge', 'burrow', 'spread', 'slam'], hit: 'poison', summon: [0],
      arena: { name: 'Sunken Colosseum', ritual: 'light', node: 'Sun Brazier', text: 'Light the Sun Braziers around the Sunken Colosseum' } },
    hello: ['Water, shade and a friendly face — rare things out here.', 'The Scorpion King Sandscourge hoards the Sun Shard in the Sunken Colosseum.', 'The desert burns with Fire. Bring Water if you can — and mind the quicksand, it drags at your feet.', 'His brood crawls everywhere. Clear some away and I will show you the way.'],
    done: ['The dunes are quieter already. Take this, you have earned it.', 'Light the four Sun Braziers around the Colosseum and Sandscourge will rise from the sand. Watch his charge — roll aside at the last moment.', 'The Temple of Fire stands out in the dunes, if you seek its trial.'],
  },
  { // 3
    name: 'Dimension of Water', place: 'Port Coral', keeper: 'Captain Marlo', sky: [0.42, 0.74, 0.95], light: 1, elem: 'water', tag: 'Islands, bridges and the endless sea',
    shard: 'Tide Shard', shardColor: '#3cc8ff',
    mobs: [
      { name: 'Reef Crab', model: 'crab', color: 0xd9573c, elem: 'water', drop: 'm_shell', atk: 'bite', armor: true, hp: 1.2 },
      { name: 'Stinger Jelly', model: 'jelly', color: 0xd8a0ff, elem: 'water', immune: ['water'], drop: 'm_pearl', fly: 'float', atk: 'slam', hit: 'freeze' },
      { name: 'Drowned Sailor', model: 'sailor', color: 0x3a7a80, elem: 'water', drop: 'm_brine', atk: 'charge' },
      { name: 'Tide Serpent', model: 'seaserpent', color: 0x2a8ac8, elem: 'water', drop: 'm_scale', night: true, atk: 'beam' },
    ],
    minis: [
      { name: "The Kraken's Claw", model: 'tentacle', color: 0x7a2a5a, accent: 0xff8ad8, elem: 'water', still: true, moves: ['slam', 'lob', 'slam', 'pull'], lair: 'a churning tide pool' },
      { name: 'Bosun Barnacle', model: 'sailor', color: 0x2a5a60, accent: 0xffd060, elem: 'water', moves: ['spin', 'lob', 'summon', 'charge'], summon: [2], lair: 'a beached wreck' },
    ],
    boss: { name: 'Captain Brine, the Drowned Tyrant', model: 'captain', color: 0x2c6a78, accent: 0x9be8d8, elem: 'water', moves: ['lob', 'charge', 'summon', 'pull', 'lob'], volley: 3, summon: [2],
      arena: { name: 'Shipwreck Cove', ritual: 'waves', node: "Ship's Bell", text: "Ring the Ship's Bell in Shipwreck Cove and beat back his crew" } },
    hello: ['Ahoy! You crossed the long bridge on foot? Braver than my whole crew.', 'My old captain, Brine, went down with his ship — and came back wrong. His wreck lies in Shipwreck Cove.', 'Everything here is Water. Earth soaks it right up; Fire just fizzles.', 'Sink a few of his sea-spawn, then we talk.'],
    done: ['Ha! A true sailor. Here, take this.', "Ring the ship's bell in the Cove and his drowned crew will come first — beat them back and Brine himself will rise.", 'He throws cursed water and drags you in with his chain. Keep moving. The Temple of Water sits on its own island — worth the trip.'],
  },
  { // 4
    name: 'Dimension of Mountains', place: 'Highpass Lodge', keeper: 'Climber Bjorn', sky: [0.6, 0.76, 0.92], light: 0.98, elem: 'wind', tag: 'High peaks where the Wind never rests',
    shard: 'Stone Shard', shardColor: '#b8bcc8',
    mobs: [
      { name: 'Rock Golem', model: 'golem', color: 0x8a8c94, elem: 'earth', drop: 'm_stone', atk: 'slam', armor: true, hp: 1.4, spd: -0.6 },
      { name: 'Cliff Harpy', model: 'harpy', color: 0xa87848, elem: 'wind', drop: 'm_feather', fly: 'fly', atk: 'swoop', alt: 'spread', altCd: 6 },
      { name: 'Mountain Ram', model: 'ram', color: 0xc8c0b0, elem: 'none', drop: 'm_hide', atk: 'charge', spd: 0.6 },
      { name: 'Thunderhead', model: 'stormcloud', color: 0xc8d8ff, elem: 'wind', immune: ['wind'], drop: 'm_feather', fly: 'float', night: true, atk: 'lob', bolt: true },
    ],
    minis: [
      { name: 'Stormfeather', model: 'harpy', color: 0x5a6a9a, accent: 0xfff6a0, elem: 'wind', fly: 'fly', moves: ['swoop', 'spread', 'summon', 'swoop'], summon: [1], lair: 'a great nest on a crag' },
      { name: 'Boulderback', model: 'golem', color: 0x6a6c74, accent: 0xffb040, elem: 'earth', moves: ['charge', 'lob', 'slam'], armor: true, lair: 'a rockslide cave' },
    ],
    boss: { name: 'Granitus, the Stone Colossus', model: 'colossus', color: 0x6c6e78, accent: 0xffe08a, elem: 'earth', moves: ['slam', 'leap', 'rockfall', 'charge'], armor: true,
      arena: { name: 'Summit Crown', ritual: 'touch', node: 'Summit Cairn', text: 'Climb to the Summit Crown and touch the Summit Cairn' } },
    hello: ['You climbed all this way? Sit by the fire a moment.', 'The colossus Granitus woke when the dimensions split. He stands on the Summit Crown above the clouds.', 'Harpies ride the Wind up here, and the golems are pure Earth. Choose your element for each.', 'The wind vents on the ledges will throw you upward — step on one and hold on to your hat!', 'Golems and harpies block the pass. Help me clear it.'],
    done: ['The pass is open! Take this.', 'Follow the high path and the vents to the Summit Crown. Touch the old cairn and Granitus will wake.', 'When he leaps, get away from where he lands. The Temple of Wind crowns a high peak nearby.'],
  },
  { // 5
    name: 'Dimension of Frost', place: 'Snowdrift Haven', keeper: 'Trapper Odo', sky: [0.8, 0.88, 0.96], light: 1.05, elem: 'water', tag: 'Frozen rivers and howling snow',
    shard: 'Frost Shard', shardColor: '#bfeaff',
    mobs: [
      { name: 'Frost Sabre', model: 'sabrecat', color: 0xcfe6f4, elem: 'water', drop: 'm_frostfur', atk: 'leap', hit: 'freeze', spd: 0.8 },
      { name: 'Snow Yeti', model: 'yeti', color: 0xf0f4f8, elem: 'water', drop: 'm_frostfur', atk: 'lob', hit: 'freeze', alt: 'slam', altCd: 7, hp: 1.4 },
      { name: 'Ice Shardling', model: 'icicle', color: 0xa8e8ff, elem: 'water', immune: ['water'], drop: 'm_icecore', fly: 'float', atk: 'spread', death: 'explode' },
      { name: 'Woolly Tusker', model: 'mammoth', color: 0x8a6a4a, elem: 'water', drop: 'm_tusk', night: true, atk: 'charge', hp: 1.6 },
    ],
    minis: [
      { name: 'Whiteout', model: 'sabrecat', color: 0xf8fcff, accent: 0x40a0ff, elem: 'water', stealth: true, moves: ['leap', 'howl', 'bite', 'leap'], hit: 'freeze', lair: 'a snow cave behind a frozen falls' },
      { name: 'Jack Rime', model: 'snowmage', color: 0xd8ecff, accent: 0x66c8ff, elem: 'water', moves: ['beam', 'blink', 'summon', 'beam'], hit: 'freeze', summon: [2], lair: 'a ring of ice spires' },
    ],
    boss: { name: 'Frostmaw, the Yeti King', model: 'yetiking', color: 0xe6eef6, accent: 0x66c8ff, elem: 'water', moves: ['slam', 'lob', 'breath', 'leap', 'summon'], volley: 3, hit: 'freeze', summon: [1],
      arena: { name: 'Frozen Lake', ritual: 'break', variant: 'iceseal', node: 'Ice Seal', text: 'Shatter the Ice Seals around the Frozen Lake' } },
    hello: ['Brrr! Come close to the fire before your nose falls off.', 'Frostmaw the Yeti King has frozen the rivers solid and stolen the Frost Shard.', 'Ice is only Water standing still — Earth breaks it. Do not bother with Fire; it just hisses.', 'And the ice is slippery — stop early or you will slide right past.', 'His pack hunts around the camp. Drive them off, would you?'],
    done: ['You are tougher than you look. Take this.', 'Frostmaw sleeps under the Frozen Lake, held there by three Ice Seals. Shatter them and he will burst out.', 'He hurls ice and breathes a blizzard. Deal with the little ones quickly.'],
  },
  { // 6
    name: 'Dimension of Crystal', place: 'Prism Hollow', keeper: 'Sage Lumi', sky: [0.72, 0.62, 0.92], light: 1, elem: 'wind', tag: 'Singing crystals under a violet sky',
    shard: 'Prism Shard', shardColor: '#e08cff',
    mobs: [
      { name: 'Gem Scarab', model: 'gembeetle', color: 0x40c8a0, elem: 'earth', drop: 'm_gem', atk: 'charge', armor: true },
      { name: 'Prism Eye', model: 'prism', color: 0x9fe8f4, elem: 'wind', immune: ['wind'], drop: 'm_shard', fly: 'float', atk: 'beam' },
      { name: 'Shard Golem', model: 'shardgolem', color: 0xe07cc4, elem: 'earth', drop: 'm_shard', atk: 'slam', alt: 'spread', altCd: 6, hp: 1.4, spd: -0.5 },
      { name: 'Mirror Knight', model: 'mirrorknight', color: 0xd8e0f0, elem: 'wind', drop: 'm_gem', night: true, atk: 'bite', alt: 'blink', altCd: 6, shield: true },
    ],
    minis: [
      { name: 'The Glass Widow', model: 'glassspider', color: 0xf0f8ff, accent: 0xff70e0, elem: 'wind', moves: ['shot', 'beam', 'summon', 'spread'], hit: 'web', summon: [1], lair: 'a cavern of glass threads' },
      { name: 'Facet, the Twin Mirror', model: 'mirrorknight', color: 0xc0d0ff, accent: 0xff70e0, elem: 'wind', moves: ['blink', 'spin', 'charge'], splitAt: [0.5], shield: true, lair: 'a hall of mirrors' },
    ],
    boss: { name: 'Prisma, the Shard Seraph', model: 'seraph', color: 0xd890ff, accent: 0x9ff4ff, elem: 'wind', fly: 'float', moves: ['beam', 'spread', 'blink', 'shield', 'summon'], summon: [1],
      arena: { name: 'Prism Spire', ritual: 'light', node: 'Prism Pylon', text: 'Align the Prism Pylons of the Prism Spire' } },
    hello: ['The crystals sing of you, traveller.', 'Prisma, the Shard Seraph, once guarded this place. Malgrath\'s shadow twisted her light.', 'This hollow breathes Wind. Fire devours it.', 'The prism pads carry you across the chasms in a flash — step on one and see.', 'Quiet the restless crystal beasts, and the song will lead you onward.'],
    done: ['The song is clearer now. This is for you.', 'Wake the four Prism Pylons of the Spire and Prisma will descend.', 'She strikes from the air and hides behind a crystal shield. Hit her with Fire to break it.'],
  },
  { // 7
    name: 'Dimension of Lava', place: 'Cinder Outpost', keeper: 'Forgemaster Ash', sky: [0.36, 0.14, 0.1], light: 0.86, elem: 'fire', tag: 'Rivers of fire beneath a burning sky',
    shard: 'Ember Shard', shardColor: '#ff6a2c',
    mobs: [
      { name: 'Ember Imp', model: 'imp', color: 0xc8321e, elem: 'fire', drop: 'm_ember', small: true, atk: 'shot', hit: 'burn', alt: 'blink', altCd: 7 },
      { name: 'Lava Hound', model: 'hound', color: 0x5a2a22, elem: 'fire', drop: 'm_ember', atk: 'charge', hit: 'burn', spd: 0.8 },
      { name: 'Magma Tortoise', model: 'tortoise', color: 0x3a2a2a, elem: 'fire', immune: ['fire'], drop: 'm_stone', atk: 'lob', pool: 'lava', armor: true, hp: 1.6, spd: -0.9 },
      { name: 'Ash Wraith', model: 'wraith', color: 0x504048, elem: 'fire', drop: 'm_ash', night: true, atk: 'bite', stealth: true, hit: 'leech' },
    ],
    minis: [
      { name: 'Cinderjaw', model: 'hound', color: 0x1c1414, accent: 0xff4010, elem: 'fire', moves: ['charge', 'breath', 'charge', 'bite'], hit: 'burn', lair: 'a scorched den' },
      { name: 'Slag, the Forge Titan', model: 'forgetitan', color: 0x3a3030, accent: 0xff8030, elem: 'fire', moves: ['slam', 'lob', 'shield', 'slam'], pool: 'lava', armor: true, lair: 'an abandoned forge' },
    ],
    boss: { name: 'Ignarok, the Magma Drake', model: 'drake', color: 0x7a2416, accent: 0xffa030, elem: 'fire', immune: ['fire'], moves: ['breath', 'spread', 'charge', 'meteor', 'summon'], hit: 'burn', summon: [0],
      arena: { name: 'The Caldera', ritual: 'waves', node: 'War Gong', text: 'Strike the War Gong in the Caldera and survive the onslaught' } },
    hello: ['Mind the lava! It does not care how brave you are.', 'The drake Ignarok nests in the Caldera, on an island in a lake of fire.', 'Fire cannot burn what is already burning. You will need Water for Ignarok.', 'The geysers spit fire every few seconds — wait for the rumble to stop before you cross.', 'Cool down a few of these fire-pests and I will point the way.'],
    done: ['Ha! You fight like a forge hammer. Take this.', 'Strike the War Gong in the Caldera: his imps and hounds will come first, then Ignarok himself.', 'After him, only Malgrath remains. Finish this!'],
  },
  { // 8
    name: 'Dimension of Shadow', place: 'Rift Landing', keeper: 'Warden Sol', sky: [0.1, 0.05, 0.18], light: 0.72, elem: 'none', tag: 'The broken heart of the world', lowGravity: true,
    mobs: [
      { name: 'Void Knight', model: 'voidknight', color: 0x2a2238, elem: 'random', drop: 'm_void', atk: 'charge', alt: 'spin', altCd: 7, shield: true, hp: 1.3 },
      { name: 'Shade', model: 'shade', color: 0x6a3ca8, elem: 'random', drop: 'm_void', atk: 'bite', stealth: true, alt: 'blink', altCd: 6, hit: 'leech' },
      { name: 'Gazer', model: 'gazer', color: 0x5a2a8a, elem: 'random', drop: 'm_void', fly: 'float', atk: 'beam', alt: 'pull', altCd: 9 },
      { name: 'Void Spawn', model: 'voidspawn', color: 0x3a1a5a, elem: 'random', drop: 'm_void', night: true, atk: 'bite', death: 'split', spd: 0.6 },
    ],
    minis: [
      { name: 'The Hollow Twin', model: 'shadowhero', color: 0x2a2040, accent: 0xb44cff, elem: 'random', moves: ['charge', 'spread', 'blink', 'spin'], lair: 'a broken mirror of the village plaza' },
      { name: 'Oculon, the Dread Gazer', model: 'gazer', color: 0x4a1a6a, accent: 0xff4060, elem: 'random', fly: 'float', moves: ['beam', 'summon', 'pull', 'beam'], summon: [2], lair: 'a floating ring of stones' },
    ],
    boss: { name: 'Malgrath, the Void King', model: 'voidking', color: 0x1c1428, accent: 0xb44cff, elem: 'none', cycle: true, moves: ['spread', 'charge', 'slam', 'summon', 'beam', 'meteor', 'blink', 'pull'], summon: [0, 1],
      arena: { name: 'Void Throne', ritual: 'break', variant: 'anchor', node: 'Void Anchor', text: 'Break the Void Anchors around the Void Throne' } },
    hello: ['So. You came through the Rift. I am Sol — I kept watch here when the world broke, and I have kept watch ever since.', 'Malgrath sits on the Void Throne, chained to this place by four Void Anchors.', 'Out here the ground floats and you will jump higher than you ever have. Use it.', 'His creatures wear every element in turn. Read each one before you strike.'],
    done: ['You are ready. Rest by the fire first.', 'Break the four Void Anchors around the Throne. When the last one falls, so does his shield.', 'Malgrath changes his element as he fights — watch the mark beside his name and switch yours to beat it.'],
  },
  { // 9
    name: 'Dimension of Caves', place: 'Lantern Rest', keeper: 'Lampwright Ossie', sky: [0.16, 0.14, 0.13], light: 0.8, elem: 'earth', tag: 'Glowing tunnels deep under the mountains', underground: true,
    shard: 'Geode Shard', shardColor: '#ffb347',
    mobs: [
      { name: 'Lantern Beetle', model: 'beetle', color: 0x6a4a2a, elem: 'earth', drop: 'm_chitin', atk: 'charge', armor: true },
      { name: 'Gloom Bat', model: 'cavebat', color: 0x3a3050, elem: 'wind', drop: 'm_wing', fly: 'fly', atk: 'swoop', hit: 'web' },
      { name: 'Spore Cap', model: 'shroom', color: 0xc04040, elem: 'earth', drop: 'm_spore', atk: 'lob', pool: 'spore', hit: 'poison', death: 'explode' },
      { name: 'Deep Lurker', model: 'lurker', color: 0x2a3a3a, elem: 'none', drop: 'm_chitin', night: true, atk: 'bite', stealth: true, alt: 'pull', altCd: 8 },
    ],
    minis: [
      { name: 'Morel, the Fungus King', model: 'shroom', color: 0x9a2a6a, accent: 0xffd75e, elem: 'earth', moves: ['lob', 'summon', 'heal', 'lob'], pool: 'spore', summon: [2], lair: 'a cavern of giant mushrooms' },
      { name: 'Old Diggory', model: 'mole', color: 0x5a4a3a, accent: 0xffd060, elem: 'earth', moves: ['burrow', 'slam', 'lob', 'burrow'], lair: 'a maze of fresh tunnels' },
    ],
    boss: { name: 'Gloomfang, the Cavern Wyrm', model: 'wyrm', color: 0x4a3a2a, accent: 0xff9a3c, elem: 'earth', moves: ['burrow', 'rockfall', 'breath', 'summon', 'charge'], hit: 'poison', summon: [0],
      arena: { name: 'The Deep Hall', ritual: 'light', node: 'Great Lantern', text: 'Light the Great Lanterns of the Deep Hall' } },
    hello: ['Mind your head! Welcome to Lantern Rest, the last bright place before the deep.', 'Something huge has been tunnelling under the mountains. The miners call it Gloomfang.', 'Most things down here are Earth. Wind blows them away. And the dark hides more than bats...', 'The richest ore in the world is in these walls — dig it out and the smith will make you something fine.', 'Clear a few of the creatures near camp and I will tell you where the wyrm sleeps.'],
    done: ['You have good eyes for the dark. Take this lantern-blade — well, it is a weapon, anyway.', 'Gloomfang sleeps in the Deep Hall. Light its three Great Lanterns and it will come to see who dares.', 'It burrows and comes up under your feet. When the ground shakes, move!'],
  },
];
// the Storm Rift boss (party event) and the guardians' ritual objects
export const RIFT_HORROR = { name: 'Rift Horror', model: 'rifthorror', color: 0x6040c0, accent: 0x9ff4ff, elem: 'random', fly: 'float', moves: ['beam', 'spread', 'pull', 'summon', 'blink'], summon: [0, 1] };
export const TOTEMS = {
  root: { name: 'Corrupted Root', model: 'totem', variant: 'root', color: 0x4a3020, accent: 0x9a40ff, elem: 'earth', still: true },
  iceseal: { name: 'Ice Seal', model: 'totem', variant: 'iceseal', color: 0x9ad8ff, accent: 0xffffff, elem: 'water', still: true },
  anchor: { name: 'Void Anchor', model: 'totem', variant: 'anchor', color: 0x2a1a3a, accent: 0xb44cff, elem: 'random', still: true },
};
// Temple guardians. Each trial teaches the temple's element; if the hero already knows it, the Avatar reveals the
// element that one fears instead (FEARS chain), so the first three trials always teach something new and the fourth
// completes the hero's Awakening.
export const FEARS = { earth: 'wind', wind: 'fire', fire: 'water', water: 'earth' };
export const AVATARS = {
  earth: { name: 'Avatar of Earth', model: 'elemental', color: 0x6a8a3a, accent: 0x8fd14f, scale: 2.2, elem: 'earth', moves: ['slam', 'charge', 'rockfall'], zone: 1, lvl: 11 },
  fire: { name: 'Avatar of Fire', model: 'elemental', color: 0xc8401c, accent: 0xffb040, scale: 2.2, elem: 'fire', moves: ['spread', 'charge', 'breath'], hit: 'burn', zone: 2, lvl: 22 },
  water: { name: 'Avatar of Water', model: 'elemental', color: 0x1c6ac8, accent: 0x7ad8ff, scale: 2.2, elem: 'water', moves: ['lob', 'slam', 'beam'], hit: 'freeze', zone: 3, lvl: 32 },
  wind: { name: 'Avatar of Wind', model: 'elemental', color: 0x9a8ad8, accent: 0xe8f8ff, scale: 2.2, elem: 'wind', moves: ['charge', 'spread', 'blink'], zone: 4, lvl: 42 },
};
export const TEMPLE_NAME = { earth: 'Temple of Earth', fire: 'Temple of Fire', water: 'Temple of Water', wind: 'Temple of Wind' };

// ------------------------------------------------------------------ main quest (10 chapters, one per dimension in STORY order)
// step types: talk {npc} | kill {zone, n} | do {what: 'equip'|'skill'} | trial {elem} | mini {zone, i} | boss {zone} | portal | jewel
// reward tokens: 'W:k' hero weapon tier k, 'WG:k' guardian weapon, 'A:k' armour (hero's style) tier k, or an item id (optionally 'id*n')
// step.unlock = skill slot (0..3) every hero gains when the step completes; step.ch = chapter index
export function buildQuest() {
  const S = [], part = (z, f) => Math.round(xpNeed(zoneLevel(z) + 3) * f);
  let ch = 0; const add = (o) => S.push({ ch, ...o });
  const short = (n) => n.split(',')[0];
  // chapter 1: Valley
  add({ type: 'talk', npc: 'elder', text: 'Find Elder Rowan in Valley Village (the big hall by the plaza)', xp: 15,
    lines: ['By the old stars... heroes, answering the call! And children of the Waking World among you.',
      'Long ago our world was one. Then Malgrath, the Void King, shattered it into ten dimensions and hid the Jewel of Dimension upon his throne.',
      'While he holds the Jewel the dimensions drift apart, the guardians rage, and no door leads home.',
      'First, show me you can fight. Slimes and boars are trampling our fields — deal with a few outside the village.'] });
  add({ type: 'kill', zone: 0, n: 4, text: 'Defeat monsters in the meadows outside the village', xp: 25 });
  add({ type: 'talk', npc: 'elder', text: 'Return to Elder Rowan', xp: 30, coins: 50, items: ['A:0', 'potion_s*3'],
    lines: ['Well done! You have a hero\'s heart.', 'Take this armour — open your Bag and put it on. A hero is only as good as their gear.'] });
  add({ type: 'do', what: 'equip', text: 'Open your Bag and equip your new armour', xp: 10 });
  add({ type: 'talk', npc: 'trainer', id: 'trainer', unlock: 0, text: 'Visit Trainer Hale at the training yard in the village', xp: 25, sp: 2,
    lines: ['So you are the new heroes. Listen well.', 'Every creature belongs to an element. Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water. Strike a weakness and you hit half again as hard.',
      'You begin with one element. Four temples hide in the world — each trial you pass teaches you a new one. Pass all four and you will Awaken.',
      'Monsters fight in many ways: some bite, some charge, some shoot from afar. Watch for red marks on the ground — that is where a big attack will land. Roll out of the way!',
      'Now: your first skill. Fights earn XP for levels, and SP for skills. I have given you two skill points — open Skills and spend one.'] });
  add({ type: 'do', what: 'skill', text: 'Open Skills and spend a skill point', xp: 10 });
  add({ type: 'talk', npc: 'elder', text: 'Speak with Elder Rowan about the guardians', xp: 30, items: ['scroll_home'],
    lines: ['Every dimension has a guardian, twisted by Malgrath\'s shadow. Even ours: King Gloop, the Great Slime, has woken in Slime Hollow.',
      'Each guardian is called in its own way. Ours wakes when the Old Bell in the Hollow rings.',
      'And every land has fierce mini bosses too — Big Bertha the giant boar has been flattening our farms!',
      'Deal with Bertha, then ring the bell. Touch every waystone you pass: they are linked, and you can travel between them in a blink.'] });
  add({ type: 'mini', zone: 0, i: 0, text: 'Defeat Big Bertha at her hog wallow in the meadows (marked on your map)', xp: part(0, 0.8), sp: 1, coins: 40 });
  add({ type: 'boss', zone: 0, unlock: 1, text: 'Ring the Old Bell in Slime Hollow and defeat King Gloop, the Great Slime', xp: part(0, 1.4), sp: 3, coins: 80, items: ['WG:0', 'potion_m*2'] });
  add({ type: 'talk', npc: 'elder', text: 'Tell Elder Rowan that King Gloop is beaten', xp: part(1, 0.2), items: ['potion_s*3'],
    lines: ['Ha! The whole village heard that bell — and then the splat!',
      'Now the real journey begins. Eight guardians in eight dimensions each hold a shard. Bring all eight here and the Rift Gate in our plaza will open the way to Malgrath.',
      'Merchants trade in every camp, and each has a place to rest. Take bounties from the boards if you need coin.',
      'Start with the road east, to the Dimension of Woods. Go well!'] });
  // chapters 2..9
  const unlockAt = { 2: 2, 4: 3 };
  for (ch = 1; ch < 9; ch++) {
    const z = STORY[ch], zi = ZONE_INFO[z], keeper = 'keeper' + z, mini = zi.minis[0], boss = zi.boss;
    add({ type: 'talk', npc: keeper, zone: z, text: `Travel to ${zi.place} in the ${zi.name} and speak with ${zi.keeper}`, xp: part(z, 0.3), lines: zi.hello });
    add({ type: 'kill', zone: z, n: 6, text: `Defeat monsters in the ${zi.name}`, xp: part(z, 0.4) });
    add({ type: 'talk', npc: keeper, zone: z, text: `Return to ${zi.keeper} at ${zi.place}`, xp: part(z, 0.6), coins: 30 + ch * 40, sp: 1, items: ['W:' + ch, ch < 4 ? 'potion_m*2' : 'potion_l*2'], lines: zi.done });
    if (z === 1) add({ type: 'trial', elem: 'earth', zone: 1, text: 'Find the Temple of Earth in the Woods and pass its trial (touch the temple altar)', xp: part(1, 0.6), sp: 1 });
    add({ type: 'mini', zone: z, i: 0, text: `Defeat the mini boss ${short(mini.name)} at ${mini.lair} (marked on your map)`, xp: part(z, 0.8), sp: 1, coins: 40 + ch * 30 });
    add({ type: 'boss', zone: z, text: `${boss.arena.text}, then defeat ${boss.name}`, xp: part(z, 1.4), sp: 3, coins: 60 + ch * 50, ...(unlockAt[z] !== undefined ? { unlock: unlockAt[z] } : {}),
      items: ['WG:' + ch, ...(z === 2 ? ['mount_strider'] : []), ...(ch % 2 === 0 ? ['A:' + ch] : [])] });
  }
  // chapter 10: Shadow
  ch = 9;
  const zs = ZONE_INFO[8];
  add({ type: 'talk', npc: 'elder', text: 'Bring the eight shards to Elder Rowan in Valley Village', xp: part(8, 0.4), sp: 3, items: ['potion_l*3', 'A:9'],
    lines: ['All eight... I never thought I would live to see them together again.', 'Listen — the Rift Gate is humming. It will carry you to the Dimension of Shadow, to Malgrath\'s throne.',
      'His creatures wear every element in turn, and so does he. Watch his colour and answer it.', 'Go with all our hope, heroes of the dimensions.'] });
  add({ type: 'portal', text: 'Step through the Rift Gate in the village plaza' });
  add({ type: 'talk', npc: 'keeper8', zone: 8, text: 'Find Warden Sol at Rift Landing', xp: part(8, 0.3), lines: zs.hello });
  add({ type: 'kill', zone: 8, n: 6, text: 'Defeat the creatures of the Void', xp: part(8, 0.4) });
  add({ type: 'talk', npc: 'keeper8', zone: 8, text: 'Return to Warden Sol', xp: part(8, 0.6), sp: 1, items: ['W:9', 'potion_l*3'], lines: zs.done });
  add({ type: 'mini', zone: 8, i: 0, text: `Defeat ${zs.minis[0].name} at ${zs.minis[0].lair}`, xp: part(8, 0.8), sp: 1 });
  add({ type: 'boss', zone: 8, text: `${zs.boss.arena.text}, then defeat Malgrath, the Void King`, xp: part(8, 1.6), sp: 5, items: ['WG:9'] });
  add({ type: 'jewel', text: 'Claim the Jewel of Dimension' });
  return S;
}
// chapter titles for the quest manager
export const CHAPTER_NAMES = STORY.map((z, c) => `Chapter ${c + 1}: ${ZONE_INFO[z].name.replace('Dimension of ', 'The ')}`);

// ------------------------------------------------------------------ side quests (tracked per player)
// type: collect {item,n} | mini {zone,i} | harvest {n} | chests {n} | elements {n} | bounties {n}
// req: id of a side quest that must be finished first; lvl: level needed to be offered it
const MINI_ACC = ['acc_vigor', 'acc_boots', 'acc_lens', 'acc_water', 'acc_wind', 'acc_glass', 'acc_emblem', 'acc_fury', 'acc_heart', 'acc_lantern'];
export const SIDE = [
  { id: 'farm1', giver: 'v1', name: 'Green Thumbs', type: 'harvest', n: 3, text: 'Harvest 3 crops from the village farm plots', reward: { xp: 60, sp: 1, items: ['seed_pumpkin*3', 'seed_carrot*3'] },
    lines: ['Monsters trampled my field! Take these seeds — plant them in the soil plots in the fenced field.', 'Crops keep growing while you adventure. Come back, harvest them, and eat or sell what you grow.'], give: ['seed_wheat*4'], done: ['A fine harvest! Farming pays: every crop gives XP, and steady farmers earn skill points too.'] },
  { id: 'farm2', giver: 'v1', req: 'farm1', name: 'Master Farmer', type: 'harvest', n: 20, text: 'Harvest 20 crops', reward: { xp: 900, sp: 2, coins: 300, items: ['seed_starfruit*3'] },
    lines: ['You have the knack! Twenty more harvests and I will call you a master farmer.'], done: ['A master farmer! Take these — starfruit seeds, from beyond the Rift.'] },
  { id: 'chests1', giver: 'v2', name: 'Treasure Hunter', type: 'chests', n: 5, text: 'Open 5 treasure chests anywhere in the world', reward: { xp: 120, coins: 120, items: ['acc_coin'] },
    lines: ['Gran says every little shrine hides a chest! I bet you can\'t find five.'], done: ['FIVE?! You\'re the best treasure hunter ever. Here — my lucky coin.'] },
  { id: 'chests2', giver: 'v2', req: 'chests1', name: 'Treasure Legend', type: 'chests', n: 25, text: 'Open 25 treasure chests', reward: { xp: 2500, sp: 3, coins: 900, items: ['potion_l*3'] },
    lines: ['Twenty-five chests. Nobody has ever found twenty-five. Not even Gran!'], done: ['You are a LEGEND. I\'m writing a song about you.'] },
  { id: 'bounty1', giver: 'v4', name: 'Board Regular', type: 'bounties', n: 5, text: 'Complete 5 bounties from any bounty board', reward: { xp: 600, sp: 2, items: ['acc_fang'] },
    lines: ['Those boards in every camp pay good coin for monster hunts. Do five and I will give you my old charm.'], done: ['Five bounties! The boards will run out of monsters at this rate.'] },
  { id: 'ore1', giver: 'smith', lvl: 25, name: 'Fuel for the Forge', type: 'collect', item: 'ore_silver', n: 6, text: 'Bring 6 Silver Ore to Brenna the Smith', reward: { xp: 900, coins: 400, sp: 1, items: ['elixir_atk*2', 'elixir_guard*2'] },
    lines: ['My forge is hungry. Silver ore glints in the walls of the mountains and the caves — dig me six and I will pay well.'], done: ['Beautiful ore. Come back any time you want something sharpened.'] },
  { id: 'elements', giver: 'trainer', name: 'The Four Temples', type: 'elements', n: 4, text: 'Pass all four temple trials: Earth, Fire, Water and Wind', reward: { xp: 3000, sp: 5, items: ['acc_four'] },
    lines: ['Four temples: Earth in the Woods, Fire in the Sands, Water in the sea, Wind on the peaks.', 'Touch a temple altar to begin its trial. Defeat the Avatar and you learn a new element.', 'Pass all four and you Awaken — your Ultimate grows mightier and every element bends to you.'], done: ['Earth, Fire, Water, Wind — all yours. You have Awakened. I have nothing left to teach you.'] },
  { id: 'mount', giver: 'stable', name: 'A Faster Way', type: 'collect', item: 'm_hide', n: 5, text: 'Bring 5 Tough Hides to Stablemaster Jory (wild boars drop them)', reward: { xp: 80, items: ['mount_strider'] },
    lines: ['Long roads out there. Bring me five tough hides for saddles and I\'ll lend you a strider for good.'], done: ['Good hides! She\'s yours. Whistle and she\'ll come running.'] },
  { id: 'lantern', giver: 'keeper9', name: 'Light in the Dark', type: 'collect', item: 'm_spore', n: 8, text: 'Bring 8 Glow Spores to Lampwright Ossie (Spore Caps drop them)', reward: { xp: 4000, sp: 1, items: ['glowcap*5', 'acc_lantern'] },
    lines: ['My lanterns run on glow spores. The Spore Caps carry them — careful, they burst when they fall.'], done: ['Look how bright! Take a lantern of your own, and some stew for the road.'] },
  ...STORY.flatMap((z) => {
    const zi = ZONE_INFO[z], c = CHAPTER[z], m = zi.mobs[0], itemName = ITEMS[m.drop].name, L = zoneLevel(z), x = (f) => Math.round(xpNeed(L + 3) * f);
    const mini = zi.minis[1], scout = z === 0 ? 'v4' : 'scout' + z;
    const out = [];
    if (z !== 8) out.push({ id: 'mat' + z, giver: 'merchant' + z, name: `Supplies for ${zi.place}`, type: 'collect', item: m.drop, n: 6, zone: z, text: `Bring 6 ${itemName} to the merchant at ${zi.place} (${m.name}s drop them)`, reward: { xp: x(0.5), coins: 40 + c * 60, items: [c < 3 ? 'potion_m*2' : 'potion_l*2'] },
      lines: [`Business is slow with monsters about. Bring me six ${itemName} and I will make it worth your while.`], done: ['Perfect quality! A pleasure doing business.'] });
    out.push({ id: 'mini' + z, giver: scout, name: `Hunt: ${mini.name.split(',')[0]}`, type: 'mini', zone: z, i: 1, n: 1, text: `Defeat the mini boss ${mini.name} at ${mini.lair} in the ${zi.name}`, reward: { xp: x(1), sp: 2, coins: 50 + c * 60, items: [MINI_ACC[z]] },
      lines: [`A beast called ${mini.name} has made its home in ${mini.lair} near here. It is no ordinary monster.`, 'Bring friends if you have them. I have marked it on your map.'], done: [`${mini.name.split(',')[0]} is gone? The whole camp owes you.`] });
    return out;
  }),
];

// ------------------------------------------------------------------ party quests (progress only while 2+ heroes play together)
// type is the party counter that counts toward it: kills, combos, rifts, riftZones, vaults, revives, bosses, minis
export const PARTY_QUESTS = [
  { id: 'p_kills1', name: 'Better Together', type: 'kills', n: 30, text: 'Defeat 30 monsters with a friend beside you', reward: { xp: 400, coins: 150, sp: 1, items: ['potion_m*3'] } },
  { id: 'p_combo1', name: 'Elemental Duet', type: 'combos', n: 5, text: 'Trigger 5 element combos: two heroes hit the same monster with two different elements', reward: { xp: 600, sp: 1, items: ['elixir_atk*2'] } },
  { id: 'p_revive', name: 'No Hero Left Behind', type: 'revives', n: 3, text: 'Revive a fallen friend 3 times', reward: { xp: 500, sp: 1, items: ['acc_bond'] } },
  { id: 'p_vault1', name: 'Twin Seals', type: 'vaults', n: 1, text: 'Open a Twin Seal vault: two heroes stand on its two rune plates at once', reward: { xp: 1200, sp: 2, coins: 400 } },
  { id: 'p_rift1', name: 'Into the Storm', type: 'rifts', n: 1, text: 'Close a Storm Rift together (touch a Rift Stone with 2+ heroes nearby)', reward: { xp: 1500, sp: 2, items: ['acc_storm'] } },
  { id: 'p_mini', name: 'Pack Hunters', type: 'minis', n: 5, text: 'Defeat 5 mini bosses as a party', reward: { xp: 3000, sp: 2, coins: 800, items: ['potion_l*3'] } },
  { id: 'p_boss', name: 'Guardian Breakers', type: 'bosses', n: 3, text: 'Defeat 3 guardians as a party (rematches count)', reward: { xp: 5000, sp: 3, coins: 1500 } },
  { id: 'p_kills2', name: 'Unstoppable Team', type: 'kills', n: 300, text: 'Defeat 300 monsters together', reward: { xp: 12000, sp: 3, coins: 3000, items: ['elixir_atk*3', 'elixir_guard*3'] } },
  { id: 'p_combo2', name: 'Perfect Harmony', type: 'combos', n: 50, text: 'Trigger 50 element combos', reward: { xp: 15000, sp: 4, items: ['acc_rift'] } },
  { id: 'p_vault2', name: 'Vault Raiders', type: 'vaults', n: 6, text: 'Open 6 Twin Seal vaults', reward: { xp: 20000, sp: 3, items: ['acc_twin'] } },
  { id: 'p_rift2', name: 'Stormchasers', type: 'riftZones', n: 5, text: 'Close Storm Rifts in 5 different dimensions', reward: { xp: 40000, sp: 5, items: ['acc_heart'] } },
];

export const NPC_NAMES = {
  elder: 'Elder Rowan', smith: 'Brenna the Smith', inn: 'Mira the Innkeeper', merchant0: 'Tilly the Trader', stable: 'Stablemaster Jory', trainer: 'Trainer Hale',
  v1: 'Farmer Tobin', v2: 'Little Pip', v3: 'Old Wren', v4: 'Guard Dunn', v5: 'Baker Suli',
  merchant1: 'Pedlar Ivo', merchant2: 'Trader Samir', merchant3: 'Chandler Nell', merchant4: 'Outfitter Greta', merchant5: 'Furrier Kai', merchant6: 'Gemcutter Rin', merchant7: 'Quartermaster Vol', merchant8: 'Wanderer Nyx', merchant9: 'Tinker Bolt',
  keeper8: 'Warden Sol', keeper9: 'Lampwright Ossie',
  scout1: 'Scout Bram', scout2: 'Scout Laila', scout3: 'Scout Finn', scout4: 'Scout Astrid', scout5: 'Scout Niko', scout6: 'Scout Mei', scout7: 'Scout Dax', scout8: 'Scout Vex', scout9: 'Scout Pell',
};
export const VILLAGERS = {
  v1: ['Plant seeds in the soil plots and come back later. Crops grow even while you are away.'],
  v2: ['I\'m going to be a hero too, when I\'m bigger!'],
  v3: ['Roads lead from the plaza to every dimension. Stay on them and you will not get lost.', 'Under the mountains there are caves so deep the sun has never seen them. Take a light — or a friend.'],
  v4: ['Monsters grow bolder at night — more of them, and nastier kinds. But they give more XP, too.', 'If a friend falls in battle, stand beside them for a moment and they will get back up.', 'Heard of the Storm Rifts? Strange stones in every land. They only open for two or more heroes together.'],
  v5: ['Dig with your tool and you can carry blocks to build with. Ore, herbs and crystals go to your bag instead — merchants pay for those.', 'There are old vaults out there with two rune plates outside. My grandpa said they open only when two friends stand on them at once.'],
};

// ------------------------------------------------------------------ guide (in-game help)
export const GUIDE = [
  { title: 'Your goal', body: ['Malgrath the Void King shattered the world into ten dimensions. Every dimension has a guardian; eight of them hold a shard.', 'Follow the QUEST box: help each camp keeper, beat the mini boss, then call the guardian at its arena — every guardian is called in its own way (ring a bell, light braziers, break seals...). Eight shards open the Rift Gate in Valley Village; beyond it wait Malgrath and the Jewel of Dimension.', 'The gold dot on your minimap points to your current quest. Open Quests (J) to see the whole story, side quests and party quests.'] },
  { title: 'Controls',
    touch: ['Left stick: move — push it all the way to sprint.', 'Drag the right half of the screen to look around.', 'ATTACK uses the selected slot: weapon, dig tool or a block to place. Tap the slots at the top to switch.', 'JUMP, ROLL (a quick dodge that avoids damage), the three SKILL buttons and ULT are on the right.', 'The round element button switches your element. HEAL drinks a potion. The gold button talks, opens and uses things nearby.', 'Bag, Skills, Quests and Guide are in the Menu.'],
    desk: ['WASD move · Shift sprint · Space jump · Mouse look · Left click attack / dig / place', 'Ctrl or C: dodge roll (avoids damage for a moment)', '1 2 3: skills · 4 or R: Ultimate · Tab or Z: switch element', 'Q potion · E interact · H mount · B bag · K skills · J quests · M map · G guide · Esc menu', 'Mouse wheel or [ ]: change slot (weapon, dig tool, blocks) · V first person'] },
  { title: 'Levels, XP and SP', body: ['Defeating monsters, finishing quests, opening chests and harvesting crops all give XP. Fill the bar to gain a level: more health and attack, and 1 SP (2 SP every fifth level). The highest level is 100.', 'SP are Skill Points. Spend them in the Skills screen to rank up your skills — up to rank 10, and each rank looks and hits bigger — or to buy passive talents. Higher ranks need a higher level.', 'You also earn SP from guardians, mini bosses, bounties, party quests and many side quests.', 'Skills unlock along the journey: the first from Trainer Hale, more as guardians fall, and your Ultimate at the halfway point.'] },
  { title: 'Monsters', body: ['Every dimension has its own monsters, and they fight in different ways. Some bite, some charge or leap at you, some shoot, lob or breathe from afar.', 'A red mark on the ground shows where a big attack will land: roll or run out of it!', 'Watch for tricks: webs and ice slow you, poison and burns hurt over time, some monsters burrow, turn invisible, hide behind a shield or explode when they fall.', 'Each dimension also has two mini bosses in their dens (red ✖ on the map) and a guardian. Guardians and mini bosses can be fought again for more loot.'] },
  { title: 'The four elements', body: ['Water beats Fire. Fire beats Wind. Wind beats Earth. Earth beats Water.', 'Hit a monster with the element that beats it for big "Weak!" damage. Hit it with the element it beats and it resists. A few monsters are immune to their own element.', 'A monster\'s element shows as a coloured mark on its health bar. Switch your element to match the fight — your attacks and skills change colour with it. A weakness hit also breaks monster shields.', 'You start with one element. Each temple trial you pass (Earth in the Woods, Fire in the Sands, Water at sea, Wind on the peaks) teaches a new one. Pass all four trials to Awaken: more health and power, a mightier Ultimate and a halo of all four elements.', 'Each element also has a side effect: Fire burns, Water chills and slows, Earth staggers, Wind knocks back and exposes.'] },
  { title: 'Gear, bag and storage', body: ['Open your Bag to equip a weapon, armour and an accessory. Each has its own bonuses — crit, speed, lifesteal, elemental power or resistance — so swap gear to suit the dimension you are in.', 'Gear comes in ten tiers, one per dimension; better tiers need a higher level. Guardians drop their own powerful weapons.', 'Brenna the Smith in the village enhances weapons and armour (+1 to +10) for coins and ore. Enhanced weapons glow and grow.', 'Your bag holds 30 stacks. Storage chests at the inn and in every camp share one big stash.'] },
  { title: 'Coins and merchants', body: ['Monsters, chests, bounties and quests give coins. Every camp has a merchant with gear for that dimension, potions, antidotes and more — and they buy whatever you do not need.', 'Dig ore veins, herb bushes and crystals with your dig tool: they go into your bag as materials to sell or use at the smith. The caves hold the richest ore.', 'Bounty boards in the village and camps offer repeatable hunts for coins, XP and SP — a good way to grow stronger.'] },
  { title: 'Travel and places', body: ['Roads from the village plaza lead to every dimension; bridges cross rivers and seas. The Caves are entered from the Mountains.', 'Touch every waystone you find. From any waystone you can travel instantly to any other you have touched, and you wake at the last one if you fall.', 'Each land has its own tricks: giant mushrooms bounce you high in the Woods, quicksand slows you in the Sands, wind vents throw you upward in the Mountains, ice is slippery in the Frost, prism pads teleport you in the Crystal hollows, lava geysers erupt in the Lava fields, and in the Shadow you jump twice as high.', 'A Waystone Scroll takes you back from anywhere. A mount makes long roads short.'] },
  { title: 'Rest and healing', body: ['Every camp and outpost has a bed or campfire: rest there to restore all health for free. Waystones heal you too.', 'Potions heal in a pinch; antidotes cure poison, burns and slows; food from the farm heals as well.', 'If your health runs out you wake at your last waystone and lose a few coins.'] },
  { title: 'Farming', body: ['The fenced field in Valley Village has soil plots. Plant seeds (buy them from Tilly the Trader), then come back later: crops keep growing while you adventure, even when you are not playing.', 'Harvest for food, coins and XP. Every 8 harvests earns a skill point.'] },
  { title: 'Playing as a party', body: ['Host a party from the title screen and share the 4-letter code. Up to four heroes play together; the party shares the story quest, kills and rewards.', 'Party quests (in the Quests screen) only count while two or more heroes play together.', 'Storm Rifts: a Rift Stone in every dimension opens only for two or more heroes. Survive three waves and the Rift Horror for rare loot found nowhere else.', 'Twin Seal vaults: two heroes stand on the two rune plates at the same moment to open the door and the treasure inside.', 'Element combos: when two heroes hit the same monster with two different elements within 4 seconds, it explodes with bonus damage.', 'If a friend is down, stand next to them for three seconds to revive them. Guardians grow tougher with more heroes, and give better loot.'] },
];
export const TIPS = {
  move: ['Welcome!', 'Follow the QUEST box. The gold dot on the minimap shows where to go. Open the Menu for the Guide any time.'],
  mob: ['Monsters!', 'Use ATTACK. Each monster shows its level and an element mark on its health bar.'],
  weak: ['Weak!', 'That element is super effective. Match your element to each monster for big damage.'],
  resist: ['Resisted', 'This monster resists your element. Switch element if you know another, or just keep hitting.'],
  immune: ['Immune!', 'This monster cannot be hurt by its own element. Switch to another element.'],
  level: ['Level up!', 'You gained SP. Open Skills to spend them.'],
  loot: ['Loot', 'Monsters drop materials and sometimes gear. Sell what you do not need to any merchant.'],
  night: ['Nightfall', 'More and nastier monsters come out at night — but they give 25% more XP.'],
  way: ['Waystone', 'Waystones heal you, set where you wake up, and link to every other waystone you have touched.'],
  bagfull: ['Bag full', 'Sell items to a merchant or put them in a storage chest at any camp.'],
  mount: ['Mount', 'Press H (or the mount button) to ride. You dismount when you attack.'],
  elem: ['New element!', 'Switch elements with Tab or the element button. Your attacks and skills take on the active element.'],
  gather: ['Gathered', 'Ore, herbs and crystals go into your bag. The smith needs ore to enhance gear; merchants buy the rest.'],
  telegraph: ['Danger zone!', 'A red mark on the ground shows where a big attack will land. Roll or run out of it.'],
  mini: ['Mini boss!', 'Mini bosses are much tougher than normal monsters and have special attacks. They drop trophies and great loot.'],
  ritual: ['Guardian arena', 'Each guardian is called by a ritual. Follow the quest text: ring the bell, light the fires, or break the seals.'],
  poison: ['Poisoned', 'Poison hurts over time. Drink an antidote, or wait it out.'],
  slow: ['Slowed', 'Webs and ice slow you down for a few seconds. Roll to shake it off faster.'],
  shield: ['Shield!', 'This monster is behind a shield. Hit it with the element it is weak to, or wait for the shield to fade.'],
  rift: ['Storm Rift', 'A Rift Stone. It only opens for two or more heroes together. Host or join a party to take on the storm.'],
  vault: ['Twin Seal vault', 'Two rune plates guard this vault. Two heroes must stand on them at the same time.'],
  combo: ['Combo!', 'You and a friend hit the same monster with two different elements. Keep mixing elements for bonus damage!'],
  burrow: ['It burrowed!', 'When the ground shakes under you, move — it is coming up beneath your feet.'],
};

// ------------------------------------------------------------------ cutscene scripts
// Each slide is one music section (see Music.playCutscene): intro_solo 10, intro_party 7, ending_solo 7, ending_party 5.
export function introSlides() {
  return [
    { cam: 'wide', text: 'It was a quiet, moonlit night. The twins Leo and Luna were fast asleep in their attic bedroom.' },
    { cam: 'beds', text: 'That night, they shared the very same dream...' },
    { cam: 'dream', text: '...a world broken into ten dimensions — green valleys, burning deserts, endless oceans, glowing caves, mountains of frost, crystal and fire.' },
    { cam: 'zone8', text: 'And from the darkest corner of the dream, a voice whispered: "Find the Jewel of Dimension."' },
    { cam: 'awake', text: 'They woke at the very same moment. "Did you dream it too?" whispered Luna. Leo nodded.' },
    { cam: 'plank', text: 'Creeeak. Under the old rug, a loose floorboard shifted beneath Leo\'s foot.' },
    { cam: 'scroll', text: 'Beneath it lay a scroll, grey with a hundred years of dust — a map of a world that should not exist.' },
    { cam: 'touch', text: 'Their fingers touched the parchment together. The faded ink began to glow...' },
    { cam: 'flash', text: '...and the bedroom was gone.' },
    { cam: 'zone0', text: 'In the world of dimensions, six young champions felt the scroll awaken — and set out to meet the children it had chosen.' },
  ];
}
export function partyIntroSlides() {
  return [
    { cam: 'zone0', text: 'Once, the world was whole — one land beneath one sky, watched over by gentle guardians.' },
    { cam: 'zone8', text: 'Then Malgrath, the Void King, stole the Jewel of Dimension. With one terrible word he shattered the world into ten drifting dimensions.' },
    { cam: 'zone7', text: 'Monsters poured from the cracks between them. One by one the guardians fell under his shadow, and the roads grew dark.' },
    { cam: 'zone4', text: 'But in every dimension someone refused to give up: a knight of the mountains, a ranger of the dunes, a bombardier of the lava fields...' },
    { cam: 'zone6', text: '...a tidecaller of the sea, a mage of the crystal hollows, a blade of the frozen north — and two children from the Waking World, pulled in by a dusty old scroll.' },
    { cam: 'zone0', text: 'In Valley Village, Elder Rowan lit the Beacon of Calling. Its light crossed every dimension, and the heroes followed it.' },
    { cam: 'flash', text: 'Alone, each of them would fall. Together, they might just mend the world. Your party gathers at the fountain...' },
  ];
}
export function endingSlides(party) {
  if (party) return [
    { cam: 'zone8', text: "The Jewel of Dimension blazed in the party's hands. Malgrath's throne cracked, and the shadows fell apart like smoke." },
    { cam: 'zone6', text: 'The ten dimensions drifted together again: valley and woods, sand and sea, mountain and cave, frost, crystal and fire.' },
    { cam: 'zone0', text: 'In Valley Village the Beacon burned gold. Elder Rowan wept, the smith rang her anvil like a bell, and the feast lasted three days.' },
    { cam: 'zone0', text: 'No single hero could have done it. They had crossed every dimension side by side — and one world, whole again, would never forget their names.' },
    { cam: 'zone0', text: 'THE END', end: true },
  ];
  return [
    { cam: 'zone8', text: "The Jewel of Dimension blazed. Malgrath's throne cracked, and the shadows fell apart like smoke." },
    { cam: 'zone6', text: 'The ten dimensions drifted together again: valley and woods, sand and sea, mountain and cave, frost, crystal and fire. One world, whole.' },
    { cam: 'zone0', text: 'Kael, Rokh, Ignis, Nerissa, Zia and Yuki raised their weapons in farewell. "The road home is open. Go — and remember us."' },
    { cam: 'touch', text: 'Leo and Luna held the Jewel together, and the light carried them up, up, up...' },
    { cam: 'morning', text: '...and they woke. Morning sun. The same attic bedroom. The same creaky floorboard.' },
    { cam: 'jewel', text: 'But on the windowsill sat a small jewel, glowing softly. It had not been there the night before.' },
    { cam: 'jewel', text: 'THE END', end: true },
  ];
}
