// Adventure of Dimensions — game content: elements, heroes, skills, items, monsters, quests, guide.
// Pure data (no DOM, no three.js) so every module can import it.

// ------------------------------------------------------------------ levels
export const MAX_LEVEL = 40;
export const xpNeed = (l) => Math.round(40 + 18 * l + 1.5 * l * l);
export const zoneLevel = (z) => 1 + 3 * z; // monsters of zone z start at this level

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
// usage-based mastery: kills made with an element raise its level (each level +4% damage with it)
export const MASTERY_XP = [0, 12, 35, 80, 150, 250];

// ------------------------------------------------------------------ heroes & skills
const R = (a, b, dp = 2) => [0, 1, 2, 3, 4].map((i) => +(a + (b - a) * i / 4).toFixed(dp)); // value at ranks 1..5
export const SKILL_SLOTS = ['Skill 1', 'Skill 2', 'Skill 3', 'Ultimate'];
// where each skill slot comes from (see buildQuest milestones)
export const SKILL_SOURCE = ['Taught by Trainer Hale in Valley Village', 'Awakens when the first guardian falls', 'Awakens when the third guardian falls', 'Awakens at the halfway point: when the fourth guardian falls'];
export const MAX_RANK = 5;
export const rankCost = (rank) => rank;       // SP to raise a skill from `rank` to rank+1 (1,2,3,4)
export const passiveCost = (rank) => rank + 1; // SP to raise a passive from `rank` to rank+1 (1..5)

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
// Any numeric param may be an array of 5 values (one per rank). dmg is a multiple of the hero's attack.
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

// passive talents bought with SP (5 ranks each)
export const PASSIVES = {
  vit: { name: 'Vitality', desc: '+6% maximum health per rank', per: 0.06 },
  pow: { name: 'Power', desc: '+5% attack per rank', per: 0.05 },
  focus: { name: 'Focus', desc: '+3% critical chance per rank', per: 3 },
  haste: { name: 'Haste', desc: 'Skills recharge 4% faster per rank', per: 4 },
  attune: { name: 'Attunement', desc: '+8% extra damage when striking an elemental weakness, per rank', per: 0.08 },
};
export const PASSIVE_ORDER = ['vit', 'pow', 'focus', 'haste', 'attune'];

// ------------------------------------------------------------------ items
export const RARITY = [
  { name: 'Common', css: '#d8d8d8' }, { name: 'Uncommon', css: '#6fdc6f' }, { name: 'Rare', css: '#5aa8ff' },
  { name: 'Epic', css: '#c77dff' }, { name: 'Legendary', css: '#ffb347' },
];
export const TIERS = ['Copper', 'Iron', 'Steel', 'Silver', 'Golden', 'Crystal', 'Ember', 'Void', 'Star'];
export const TIER_COLORS = [0xc87f4a, 0x9aa4b0, 0xc8d0dc, 0xe8eef6, 0xf2c230, 0x7ae0ff, 0xff7a2c, 0x8a4ae0, 0xfff6c0];
export const ZONE_ELEM = ['none', 'earth', 'fire', 'water', 'wind', 'water', 'wind', 'fire', 'none'];
export const BAG_SIZE = 30, STASH_SIZE = 60, MAX_ENH = 10, ENH_STEP = 0.08, SELL_RATE = 0.4;
export const STAT_LABEL = { atk: 'Attack', hp: 'Health', def: 'Armour', crit: 'Crit chance', speed: 'Move speed', cdr: 'Cooldowns', lifesteal: 'Lifesteal', xp: 'Bonus XP', coin: 'Bonus coins', regen: 'Health regen' };
export const STAT_UNIT = { crit: '%', speed: '%', cdr: '%', lifesteal: '%', xp: '%', coin: '%', regen: '/s' };
export const ITEMS = {};
const item = (id, o) => { ITEMS[id] = { id, rarity: 0, price: 0, stack: ['weapon', 'armor', 'accessory', 'mount'].includes(o.type) ? 1 : 99, ...o }; };

// --- weapons: every hero has one line of 9 tiers, plus an epic "guardian" version dropped by each boss
const WEAPON_PERKS = [
  {}, { crit: 4 }, { elemDmg: { fire: 0.1 } }, { lifesteal: 3 }, { cdr: 6 }, { crit: 8 }, { elemDmg: { wind: 0.12 }, speed: 4 },
  { lifesteal: 5, crit: 6 }, { elemDmg: { earth: 0.12, fire: 0.12, water: 0.12, wind: 0.12 }, cdr: 8 },
];
const BOSS_SHORT = ['', 'Mossback', 'Sandscourge', 'Brine', 'Granitus', 'Frostmaw', 'Prisma', 'Ignarok', 'Malgrath'];
const ALL4 = (v) => ({ earth: v, fire: v, water: v, wind: v });
for (const h of HERO_ORDER) {
  const noun = HEROES[h].weapon;
  for (let t = 0; t < 9; t++) {
    const price = Math.round(40 + 55 * Math.pow(t, 1.6));
    item(`w_${h}_${t}`, { type: 'weapon', hero: h, tier: t, name: `${TIERS[t]} ${noun}`, rarity: t < 2 ? 0 : t < 5 ? 1 : 2, price,
      stats: { atk: 4 + 6 * t, ...WEAPON_PERKS[t] }, desc: `${HEROES[h].name}'s ${noun.toLowerCase()}.` });
    if (t >= 1) {
      const e = ZONE_ELEM[t];
      const st = { atk: Math.round((4 + 6 * t) * 1.18) + 2, crit: 5 + t, ...(e !== 'none' ? { elemDmg: { [e]: 0.18 } } : { elemDmg: ALL4(0.15), lifesteal: 6 }) };
      item(`w_${h}_${t}g`, { type: 'weapon', hero: h, tier: t, name: `${BOSS_SHORT[t]}'s ${noun}`, rarity: t === 8 ? 4 : 3, price: Math.round(price * 1.6), stats: st, guardian: true,
        desc: `Torn from ${BOSS_SHORT[t]}. Hums with ${e === 'none' ? 'every element' : e}.` });
    }
  }
}
// --- armour: Mail (tough) and Garb (quick) at every tier; resists the element of the zone it comes from
for (let t = 0; t < 9; t++) {
  const e = ZONE_ELEM[t], res = e !== 'none' ? { res: { [e]: 0.2 } } : (t === 8 ? { res: ALL4(0.15) } : {});
  const price = Math.round(34 + 46 * Math.pow(t, 1.6));
  item(`a_${t}_m`, { type: 'armor', tier: t, style: 'm', name: `${TIERS[t]} Mail`, rarity: t < 2 ? 0 : t < 5 ? 1 : 2, price, stats: { hp: 10 + 14 * t, def: +(1 + 1.4 * t).toFixed(1), ...res }, desc: 'Heavy plates: more health and armour.' });
  item(`a_${t}_g`, { type: 'armor', tier: t, style: 'g', name: `${TIERS[t]} Garb`, rarity: t < 2 ? 0 : t < 5 ? 1 : 2, price, stats: { hp: 6 + 8 * t, def: +(0.5 + 0.8 * t).toFixed(1), speed: 3 + Math.round(t * 0.6), crit: 2 + Math.round(t * 0.6), cdr: t, ...res }, desc: 'Light cloth: quicker, sharper, shorter cooldowns.' });
}
// --- accessories
const acc = (id, name, rarity, price, stats, desc) => item(id, { type: 'accessory', name, rarity, price, stats, desc });
acc('acc_vigor', 'Ring of Vigor', 1, 90, { hp: 30 }, 'A warm band that toughens the wearer.');
acc('acc_fang', 'Fang Charm', 1, 110, { crit: 6 }, 'Sharpens your eye for weak spots.');
acc('acc_boots', 'Swiftfoot Anklet', 1, 120, { speed: 8 }, 'Lightens every step.');
acc('acc_lens', "Scholar's Lens", 1, 140, { xp: 12 }, 'You learn faster from every fight.');
acc('acc_coin', "Merchant's Coin", 1, 140, { coin: 20 }, 'Monsters seem to carry more coins.');
acc('acc_locket', 'Mending Locket', 2, 260, { regen: 1.2, hp: 20 }, 'Slowly knits wounds closed.');
acc('acc_earth', 'Stone Sigil', 2, 300, { elemDmg: { earth: 0.15 }, res: { wind: 0.15 } }, 'Earth strikes harder; wind hurts less.');
acc('acc_fire', 'Ember Ring', 2, 300, { elemDmg: { fire: 0.15 }, res: { water: 0.15 } }, 'Fire strikes harder; water hurts less.');
acc('acc_water', 'Tide Pearl', 2, 300, { elemDmg: { water: 0.15 }, res: { earth: 0.15 } }, 'Water strikes harder; earth hurts less.');
acc('acc_wind', 'Gale Feather', 2, 300, { elemDmg: { wind: 0.15 }, res: { fire: 0.15 } }, 'Wind strikes harder; fire hurts less.');
acc('acc_tooth', 'Vampire Tooth', 2, 420, { lifesteal: 5 }, 'Every hit heals a little.');
acc('acc_glass', 'Frozen Hourglass', 3, 600, { cdr: 12 }, 'Skills return sooner.');
acc('acc_emblem', "Guardian's Emblem", 3, 700, { hp: 60, def: 3 }, 'The mark of a true protector.');
acc('acc_fury', 'Band of Fury', 3, 760, { atk: 14, crit: 6 }, 'Raw striking power.');
acc('acc_four', 'Emblem of Four', 4, 1500, { elemDmg: ALL4(0.2), hp: 50, cdr: 8 }, 'Awarded to those who master every element.');
// --- consumables, food, seeds, materials, mounts
item('potion_s', { type: 'consumable', name: 'Small Potion', price: 14, use: { heal: 0.35 }, potion: true, desc: 'Restores 35% health.' });
item('potion_m', { type: 'consumable', name: 'Potion', price: 34, rarity: 1, use: { heal: 0.6 }, potion: true, desc: 'Restores 60% health.' });
item('potion_l', { type: 'consumable', name: 'Grand Potion', price: 80, rarity: 2, use: { heal: 1 }, potion: true, desc: 'Restores all health.' });
item('elixir_atk', { type: 'consumable', name: 'Elixir of Might', price: 60, rarity: 1, use: { buff: { atk: 0.25, dur: 90 } }, desc: '+25% attack for 90 seconds.' });
item('elixir_guard', { type: 'consumable', name: 'Elixir of Stone', price: 60, rarity: 1, use: { buff: { guard: 0.3, dur: 90 } }, desc: 'Take 30% less damage for 90 seconds.' });
item('scroll_home', { type: 'consumable', name: 'Waystone Scroll', price: 40, rarity: 1, use: { home: true }, desc: 'Whisks you to the last waystone you rested at.' });
item('carrot', { type: 'consumable', name: 'Carrot', price: 6, use: { heal: 0.15 }, desc: 'Crunchy. Restores 15% health.' });
item('pumpkin', { type: 'consumable', name: 'Pumpkin Pie', price: 18, use: { heal: 0.3, buff: { regen: 0.02, dur: 30 } }, desc: 'Restores 30% health and mends you for a while.' });
item('starfruit', { type: 'consumable', name: 'Starfruit', price: 40, rarity: 2, use: { buff: { xp: 20, dur: 300 } }, desc: '+20% XP for five minutes.' });
item('cactus_fruit', { type: 'consumable', name: 'Cactus Fruit', price: 7, use: { heal: 0.12 }, desc: 'Juicy. Restores 12% health.' });
item('seed_wheat', { type: 'seed', name: 'Wheat Seeds', price: 4, crop: 'wheat', gives: 'wheat', grow: 150, yield: [3, 5], desc: 'Grows in a few minutes. Sells well in bulk.' });
item('seed_carrot', { type: 'seed', name: 'Carrot Seeds', price: 8, crop: 'carrot', gives: 'carrot', grow: 210, yield: [2, 4], desc: 'A healthy snack for the road.' });
item('seed_pumpkin', { type: 'seed', name: 'Pumpkin Seeds', price: 16, crop: 'pumpkin', gives: 'pumpkin', grow: 330, yield: [1, 3], desc: 'Slow, but worth it.' });
item('seed_starfruit', { type: 'seed', name: 'Starfruit Seeds', price: 45, rarity: 2, crop: 'starfruit', gives: 'starfruit', grow: 600, yield: [1, 2], desc: 'A rare crop from beyond the Rift.' });
const mat = (id, name, price, rarity = 0, desc = 'A material. Smiths use ore; merchants buy the rest.') => item(id, { type: 'material', name, price, rarity, desc });
mat('wheat', 'Wheat', 5); mat('herb', 'Wild Herb', 6); mat('wood', 'Timber', 3); mat('crystal_shard', 'Crystal Shard', 14, 1);
mat('ore_copper', 'Copper Ore', 8); mat('ore_iron', 'Iron Ore', 14); mat('ore_silver', 'Silver Ore', 24, 1); mat('ore_gold', 'Gold Ore', 40, 1); mat('ore_void', 'Void Ore', 70, 2);
mat('m_gel', 'Slime Gel', 4); mat('m_hide', 'Tough Hide', 6); mat('m_fang', 'Thorn Fang', 9); mat('m_bark', 'Living Bark', 9); mat('m_silk', 'Spider Silk', 10);
mat('m_shell', 'Hard Shell', 13); mat('m_wrap', 'Ancient Wrap', 13); mat('m_scale', 'Serpent Scale', 16); mat('m_brine', 'Sea Essence', 18, 1);
mat('m_stone', 'Golem Core', 22, 1); mat('m_feather', 'Storm Feather', 22, 1); mat('m_frostfur', 'Frost Fur', 26, 1); mat('m_shard', 'Living Shard', 30, 1);
mat('m_ember', 'Ember Heart', 36, 1); mat('m_void', 'Void Dust', 48, 2); mat('m_trophy', 'Elite Trophy', 90, 2, 'Proof you felled an elite monster. Worth a lot.');
item('mount_strider', { type: 'mount', name: 'Strider Whistle', rarity: 2, price: 260, mount: 'strider', mspeed: 1.6, desc: 'Calls a fleet-footed strider to ride.' });
item('mount_wolf', { type: 'mount', name: 'Frostwolf Horn', rarity: 3, price: 900, mount: 'wolf', mspeed: 1.85, desc: 'Calls a great wolf that outruns the wind.' });
item('mount_drake', { type: 'mount', name: 'Drake Whistle', rarity: 4, price: 2400, mount: 'drake', mspeed: 2.1, desc: 'Calls a young drake. Nothing on the ground is faster.' });
// which ore an enhancement needs, by item tier
export const ENH_ORE = ['ore_copper', 'ore_copper', 'ore_iron', 'ore_iron', 'ore_silver', 'ore_silver', 'ore_gold', 'ore_gold', 'ore_void'];

// merchant stock per zone (the hero's weapon and both armours of that tier are added by rpg.shopStock)
export const SHOP_EXTRA = [
  ['potion_s', 'carrot', 'seed_wheat', 'seed_carrot', 'seed_pumpkin', 'scroll_home', 'acc_vigor'],
  ['potion_s', 'potion_m', 'scroll_home', 'acc_fang', 'acc_boots', 'acc_earth'],
  ['potion_s', 'potion_m', 'elixir_atk', 'scroll_home', 'acc_lens', 'acc_coin', 'acc_fire'],
  ['potion_m', 'elixir_guard', 'scroll_home', 'acc_locket', 'acc_water', 'seed_starfruit'],
  ['potion_m', 'potion_l', 'elixir_atk', 'scroll_home', 'acc_wind', 'acc_tooth'],
  ['potion_m', 'potion_l', 'elixir_guard', 'scroll_home', 'acc_glass', 'mount_wolf'],
  ['potion_l', 'elixir_atk', 'elixir_guard', 'scroll_home', 'acc_emblem', 'acc_fury'],
  ['potion_l', 'elixir_atk', 'elixir_guard', 'scroll_home', 'acc_fury', 'mount_drake'],
  ['potion_l'],
];

// ------------------------------------------------------------------ dimensions & monsters
// mob: {name, model, color, elem, immune:[...], drop, night, ranged, fast, tough, small}
// models: blob quad biped flyer spider serpent golem wisp treant drake elemental
export const ZONE_INFO = [
  {
    name: 'Dimension of Valley', place: 'Valley Village', sky: [0.53, 0.78, 0.96], light: 1, elem: 'none', tag: 'A peaceful land of meadows and rivers',
    mobs: [
      { name: 'Meadow Slime', model: 'blob', color: 0x6cd96c, elem: 'none', drop: 'm_gel' },
      { name: 'Wild Boar', model: 'quad', color: 0x8a5a3a, elem: 'none', drop: 'm_hide', fast: true },
      { name: 'Field Wasp', model: 'flyer', color: 0xe8c030, elem: 'wind', drop: 'm_gel', small: true },
      { name: 'Moon Bat', model: 'flyer', color: 0x4a3a6a, elem: 'none', drop: 'm_hide', night: true },
    ],
  },
  {
    name: 'Dimension of Woods', place: 'Fernhollow Camp', keeper: 'Ranger Fern', sky: [0.46, 0.7, 0.62], light: 0.9, elem: 'earth', tag: 'Ancient trees and creatures of Earth',
    shard: 'Leaf Shard', shardColor: '#5fd35f', altarName: 'Grove Altar',
    mobs: [
      { name: 'Thorn Wolf', model: 'quad', color: 0x5d6b4a, elem: 'earth', drop: 'm_fang', fast: true },
      { name: 'Bark Sprite', model: 'biped', color: 0x7a5a36, elem: 'earth', drop: 'm_bark', small: true },
      { name: 'Web Spider', model: 'spider', color: 0x3a3a44, elem: 'none', drop: 'm_silk' },
      { name: 'Glow Wisp', model: 'wisp', color: 0x9af0b0, elem: 'wind', drop: 'm_bark', night: true },
    ],
    boss: { name: 'Mossback, the Elder Treant', model: 'treant', color: 0x5a4226, accent: 0x3f9a3f, scale: 2.6, elem: 'earth', moves: ['slam', 'summon'] },
    elite: { name: 'Old Grimfang', model: 'quad', color: 0x39402e, accent: 0xb8ff6a, elem: 'earth', fast: true },
    hello: ['Easy now, traveller. These woods bite back.', 'Something has soured the old treant Mossback. His roots choke every path.', 'Most things here are creatures of Earth — Wind cuts them down, Water barely scratches them.', 'Thin out the monsters first — prove you can handle yourself.'],
    done: ['Well fought! Mossback guards the Leaf Shard at the Grove Altar, further along the road.', 'Take this weapon. But first, seek the Temple of Earth deep in the woods — its trial will teach you a new element.'],
  },
  {
    name: 'Dimension of Sand', place: 'Dune Rest', keeper: 'Nomad Zahra', sky: [0.93, 0.82, 0.58], light: 1.05, elem: 'fire', tag: 'Burning dunes ruled by Fire',
    shard: 'Sun Shard', shardColor: '#ffc93c', altarName: 'Sun Altar',
    mobs: [
      { name: 'Dune Scorpion', model: 'spider', color: 0xb0843c, elem: 'fire', drop: 'm_shell' },
      { name: 'Dust Mummy', model: 'biped', color: 0xd8cfa8, elem: 'earth', drop: 'm_wrap', tough: true },
      { name: 'Sand Serpent', model: 'serpent', color: 0xd89a3c, elem: 'fire', drop: 'm_scale', ranged: true },
      { name: 'Cactus Golem', model: 'golem', color: 0x5a9a4a, elem: 'earth', drop: 'm_wrap', night: true, tough: true },
    ],
    boss: { name: 'Sandscourge, the Scorpion King', model: 'spider', color: 0x8c5a1e, accent: 0xffc93c, scale: 2.8, elem: 'fire', moves: ['charge', 'volley'] },
    elite: { name: 'Queen Sting', model: 'spider', color: 0x6a2a1a, accent: 0xff5030, elem: 'fire' },
    hello: ['Water, shade and a friendly face — rare things out here.', 'The Scorpion King Sandscourge hoards the Sun Shard beyond the dunes.', 'The desert burns with Fire. Bring Water if you can.', 'His brood crawls everywhere. Clear some away and I will show you the altar.'],
    done: ['The dunes are quieter already. Follow the road to the Sun Altar.', 'Watch his charge — roll aside at the last moment. The Temple of Fire stands out in the dunes, if you seek its trial.'],
  },
  {
    name: 'Dimension of Water', place: 'Port Coral', keeper: 'Captain Marlo', sky: [0.42, 0.74, 0.95], light: 1, elem: 'water', tag: 'Islands, bridges and the endless sea',
    shard: 'Tide Shard', shardColor: '#3cc8ff', altarName: 'Tide Altar',
    mobs: [
      { name: 'Reef Crab', model: 'spider', color: 0xd9573c, elem: 'water', drop: 'm_shell', tough: true },
      { name: 'Sea Wisp', model: 'wisp', color: 0x58d6e8, elem: 'water', immune: ['water'], drop: 'm_brine' },
      { name: 'Drowned Sailor', model: 'biped', color: 0x3a7a80, elem: 'water', drop: 'm_brine' },
      { name: 'Tide Serpent', model: 'serpent', color: 0x2a8ac8, elem: 'water', drop: 'm_scale', night: true, ranged: true },
    ],
    boss: { name: 'Captain Brine, the Drowned Tyrant', model: 'biped', color: 0x2c6a78, accent: 0x9be8d8, scale: 2.4, elem: 'water', moves: ['volley', 'charge'] },
    elite: { name: "The Kraken's Claw", model: 'spider', color: 0x7a2a5a, accent: 0xff8ad8, elem: 'water' },
    hello: ['Ahoy! You crossed the long bridge on foot? Braver than my whole crew.', 'My old captain, Brine, went down with his ship — and came back wrong.', 'Everything here is Water. Earth soaks it right up; Fire just fizzles.', 'Sink a few of his sea-spawn, then we talk about the Tide Altar.'],
    done: ['Ha! A true sailor. The bridge leads on to the Tide Altar.', 'Brine throws cursed water. Keep moving. And the Temple of Water sits on its own island — worth the trip.'],
  },
  {
    name: 'Dimension of Mountains', place: 'Highpass Lodge', keeper: 'Climber Bjorn', sky: [0.6, 0.76, 0.92], light: 0.98, elem: 'wind', tag: 'High peaks where the Wind never rests',
    shard: 'Stone Shard', shardColor: '#b8bcc8', altarName: 'Summit Altar',
    mobs: [
      { name: 'Rock Golem', model: 'golem', color: 0x8a8c94, elem: 'earth', drop: 'm_stone', tough: true },
      { name: 'Cliff Harpy', model: 'flyer', color: 0xa87848, elem: 'wind', drop: 'm_feather' },
      { name: 'Mountain Ram', model: 'quad', color: 0xc8c0b0, elem: 'none', drop: 'm_hide', fast: true },
      { name: 'Storm Wisp', model: 'wisp', color: 0xc8d8ff, elem: 'wind', immune: ['wind'], drop: 'm_feather', night: true },
    ],
    boss: { name: 'Granitus, the Stone Colossus', model: 'golem', color: 0x6c6e78, accent: 0xffe08a, scale: 3, elem: 'earth', moves: ['slam', 'charge'] },
    elite: { name: 'Stormfeather', model: 'flyer', color: 0x5a6a9a, accent: 0xfff6a0, elem: 'wind' },
    hello: ['You climbed all this way? Sit by the fire a moment.', 'The colossus Granitus woke when the dimensions split. Each step of his is a landslide.', 'Harpies ride the Wind up here, and the golems are pure Earth. Choose your element for each.', 'Golems and harpies block the pass. Help me clear it.'],
    done: ['The pass is open! The Summit Altar is up the high road.', 'When he leaps, get away from where he lands. The Temple of Wind crowns a high peak nearby.'],
  },
  {
    name: 'Dimension of Frost', place: 'Snowdrift Haven', keeper: 'Trapper Odo', sky: [0.8, 0.88, 0.96], light: 1.05, elem: 'water', tag: 'Frozen rivers and howling snow',
    shard: 'Frost Shard', shardColor: '#bfeaff', altarName: 'Glacier Altar',
    mobs: [
      { name: 'Ice Wolf', model: 'quad', color: 0xcfe6f4, elem: 'water', drop: 'm_frostfur', fast: true },
      { name: 'Snow Yeti', model: 'biped', color: 0xf0f4f8, elem: 'water', drop: 'm_frostfur', wide: true, tough: true },
      { name: 'Frost Wisp', model: 'wisp', color: 0xa8e8ff, elem: 'water', immune: ['water'], drop: 'm_brine' },
      { name: 'Glacier Golem', model: 'golem', color: 0x9ad0e8, elem: 'water', drop: 'm_stone', night: true, tough: true },
    ],
    boss: { name: 'Frostmaw, the Yeti King', model: 'biped', color: 0xe6eef6, accent: 0x66c8ff, scale: 3, wide: true, elem: 'water', moves: ['slam', 'volley', 'summon'] },
    elite: { name: 'Whiteout', model: 'quad', color: 0xf8fcff, accent: 0x40a0ff, elem: 'water', fast: true },
    hello: ['Brrr! Come close to the fire before your nose falls off.', 'Frostmaw the Yeti King has frozen the rivers solid and stolen the Frost Shard.', 'Ice is only Water standing still — Earth breaks it. Do not bother with Fire; it just hisses.', 'His pack hunts around the camp. Drive them off, would you?'],
    done: ['You are tougher than you look. The Glacier Altar lies across the ice.', 'He hurls ice and calls his pack. Deal with the little ones quickly.'],
  },
  {
    name: 'Dimension of Crystal', place: 'Prism Hollow', keeper: 'Sage Lumi', sky: [0.72, 0.62, 0.92], light: 1, elem: 'wind', tag: 'Singing crystals under a violet sky',
    shard: 'Prism Shard', shardColor: '#e08cff', altarName: 'Prism Altar',
    mobs: [
      { name: 'Shardling', model: 'biped', color: 0xe07cc4, elem: 'earth', drop: 'm_shard', small: true },
      { name: 'Crystal Wisp', model: 'wisp', color: 0x9fe8f4, elem: 'wind', immune: ['wind'], drop: 'm_shard' },
      { name: 'Prism Spider', model: 'spider', color: 0xb48cff, elem: 'wind', drop: 'm_silk' },
      { name: 'Echo Serpent', model: 'serpent', color: 0x7ae0d0, elem: 'wind', drop: 'm_scale', night: true, ranged: true },
    ],
    boss: { name: 'Prisma, the Shard Seraph', model: 'flyer', color: 0xd890ff, accent: 0x9ff4ff, scale: 3, elem: 'wind', moves: ['volley', 'summon', 'charge'] },
    elite: { name: 'The Glass Widow', model: 'spider', color: 0xf0f8ff, accent: 0xff70e0, elem: 'wind' },
    hello: ['The crystals sing of you, traveller.', 'Prisma, the Shard Seraph, once guarded this place. Malgrath\'s shadow twisted her light.', 'This hollow breathes Wind. Fire devours it.', 'Quiet the restless shardlings, and the song will lead you onward.'],
    done: ['The song is clearer now. The Prism Altar waits beyond the chasm.', 'She strikes from the air. Dodge her light, then strike back.'],
  },
  {
    name: 'Dimension of Lava', place: 'Cinder Outpost', keeper: 'Forgemaster Ash', sky: [0.36, 0.14, 0.1], light: 0.86, elem: 'fire', tag: 'Rivers of fire beneath a burning sky',
    shard: 'Ember Shard', shardColor: '#ff6a2c', altarName: 'Ember Altar',
    mobs: [
      { name: 'Magma Slime', model: 'blob', color: 0xff7a2c, elem: 'fire', immune: ['fire'], drop: 'm_ember' },
      { name: 'Fire Imp', model: 'biped', color: 0xc8321e, elem: 'fire', drop: 'm_ember', small: true, ranged: true },
      { name: 'Ash Drake', model: 'drake', color: 0x5a2a22, elem: 'fire', drop: 'm_scale', tough: true },
      { name: 'Obsidian Golem', model: 'golem', color: 0x2a2030, elem: 'earth', drop: 'm_stone', night: true, tough: true },
    ],
    boss: { name: 'Ignarok, the Magma Drake', model: 'drake', color: 0x7a2416, accent: 0xffa030, scale: 3.2, wings: true, elem: 'fire', immune: ['fire'], moves: ['charge', 'volley', 'slam'] },
    elite: { name: 'Cinderjaw', model: 'drake', color: 0x1c1414, accent: 0xff4010, elem: 'fire' },
    hello: ['Mind the lava! It does not care how brave you are.', 'The drake Ignarok nests below the volcano with the last shard — the Ember Shard.', 'Fire cannot burn what is already burning. You will need Water for Ignarok.', 'Cool down a few of these fire-pests and I will point the way.'],
    done: ['Ha! You fight like a forge hammer. The Ember Altar is past the lava fields.', 'Seven shards will open the Rift Gate. Finish this!'],
  },
  {
    name: 'Dimension of Shadow', place: 'Rift Landing', sky: [0.1, 0.05, 0.18], light: 0.72, elem: 'none', altarName: 'Void Throne', tag: 'The broken heart of the world',
    mobs: [
      { name: 'Shade', model: 'wisp', color: 0x6a3ca8, elem: 'random', drop: 'm_void' },
      { name: 'Void Knight', model: 'biped', color: 0x2a2238, elem: 'random', drop: 'm_void', tough: true },
      { name: 'Void Stalker', model: 'spider', color: 0x3a1a5a, elem: 'random', drop: 'm_void', fast: true },
      { name: 'Rift Wyrm', model: 'serpent', color: 0x5a2a8a, elem: 'random', drop: 'm_void', night: true, ranged: true },
    ],
    boss: { name: 'Malgrath, the Void King', model: 'biped', color: 0x1c1428, accent: 0xb44cff, scale: 3.2, crown: true, elem: 'none', cycle: true, moves: ['volley', 'charge', 'slam', 'summon'] },
  },
];
// Temple guardians. Each trial teaches the temple's element; if the hero already knows it, the Avatar reveals the
// element that one fears instead (FEARS chain), so the first three trials always teach something new and the fourth
// completes the hero's Awakening.
export const FEARS = { earth: 'wind', wind: 'fire', fire: 'water', water: 'earth' };
export const AVATARS = {
  earth: { name: 'Avatar of Earth', model: 'elemental', color: 0x6a8a3a, accent: 0x8fd14f, scale: 2.2, elem: 'earth', moves: ['slam', 'charge'], zone: 1, lvl: 5 },
  fire: { name: 'Avatar of Fire', model: 'elemental', color: 0xc8401c, accent: 0xffb040, scale: 2.2, elem: 'fire', moves: ['volley', 'charge'], zone: 2, lvl: 8 },
  water: { name: 'Avatar of Water', model: 'elemental', color: 0x1c6ac8, accent: 0x7ad8ff, scale: 2.2, elem: 'water', moves: ['volley', 'slam'], zone: 3, lvl: 11 },
  wind: { name: 'Avatar of Wind', model: 'elemental', color: 0x9a8ad8, accent: 0xe8f8ff, scale: 2.2, elem: 'wind', moves: ['charge', 'volley'], zone: 4, lvl: 14 },
};
export const TEMPLE_NAME = { earth: 'Temple of Earth', fire: 'Temple of Fire', water: 'Temple of Water', wind: 'Temple of Wind' };

// ------------------------------------------------------------------ main quest
// reward tokens: 'W:k' hero weapon tier k, 'WG:k' guardian weapon, 'A:k' armour (hero's style) tier k, or an item id (optionally 'id*n')
// step.unlock = skill slot (0..3) every hero gains when the step completes
export function buildQuest() {
  const S = [], part = (z, f) => Math.round(xpNeed(zoneLevel(z)) * f);
  S.push({ type: 'talk', npc: 'elder', text: 'Find Elder Rowan in Valley Village (the big hall by the plaza)', xp: 15,
    lines: ['By the old stars... heroes, answering the call! And children of the Waking World among you.',
      'Long ago our world was one. Then Malgrath, the Void King, shattered it into nine dimensions and hid the Jewel of Dimension upon his throne.',
      'While he holds the Jewel the dimensions drift apart, the guardians rage, and no door leads home.',
      'First, show me you can fight. Slimes and boars are trampling our fields — deal with a few outside the village.'] });
  S.push({ type: 'kill', zone: 0, n: 4, text: 'Defeat monsters in the meadows outside the village', xp: 25 });
  S.push({ type: 'talk', npc: 'elder', text: 'Return to Elder Rowan', xp: 30, coins: 50, items: ['A:0', 'potion_s*3'],
    lines: ['Well done! You have a hero\'s heart.', 'Take this armour — open your Bag and put it on. A hero is only as good as their gear.'] });
  S.push({ type: 'do', what: 'equip', text: 'Open your Bag and equip your new armour', xp: 10 });
  S.push({ type: 'talk', npc: 'trainer', id: 'trainer', unlock: 0, text: 'Visit Trainer Hale at the training yard in the village', xp: 25, sp: 2,
    lines: ['So you are the new heroes. Listen well.', 'Every creature belongs to an element. Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water. Strike a weakness and you hit half again as hard.',
      'You begin with one element. Four temples hide in the world — each trial you pass teaches you a new one. Pass all four and you will Awaken.',
      'Now: your first skill. Fights earn XP for levels, and SP for skills. I have given you two skill points — open Skills and spend one.'] });
  S.push({ type: 'do', what: 'skill', text: 'Open Skills and spend a skill point', xp: 10 });
  S.push({ type: 'talk', npc: 'elder', text: 'Speak with Elder Rowan about the seven shards', xp: 25, items: ['scroll_home'],
    lines: ['Seven guardians hold seven shards. Bring them all here and the Rift Gate in our plaza will open the way to Malgrath.',
      'Roads lead from the plaza to every dimension. Touch each waystone you pass — they are linked, and you can travel between them in a blink.',
      'Merchants trade in every camp, and each has a place to rest. Take bounties from the boards if you need coin.',
      'Start with the road to the Dimension of Woods. Go well!'] });
  for (let k = 1; k <= 7; k++) {
    const z = ZONE_INFO[k];
    S.push({ type: 'talk', npc: 'keeper' + k, zone: k, text: `Travel to ${z.place} in the ${z.name} and speak with ${z.keeper}`, xp: part(k, 0.25), lines: z.hello });
    S.push({ type: 'kill', zone: k, n: 6, text: `Defeat monsters in the ${z.name}`, xp: part(k, 0.3) });
    S.push({ type: 'talk', npc: 'keeper' + k, zone: k, text: `Return to ${z.keeper} at ${z.place}`, xp: part(k, 0.5), coins: 30 + k * 22, sp: 1, items: ['W:' + k, 'potion_m*2'], lines: z.done });
    if (k === 1) S.push({ type: 'trial', elem: 'earth', zone: 1, text: 'Find the Temple of Earth in the Woods and pass its trial (touch the temple altar)', xp: part(1, 0.6), sp: 1 });
    S.push({ type: 'boss', zone: k, id: 'boss' + k, text: `Defeat ${z.boss.name} at the ${z.altarName}`, xp: part(k, 1), sp: 3, coins: 40 + k * 30,
      ...(k === 1 ? { unlock: 1 } : k === 3 ? { unlock: 2 } : k === 4 ? { unlock: 3 } : {}),
      items: ['WG:' + k, ...(k === 2 ? ['mount_strider'] : []), ...(k % 2 === 0 ? ['A:' + k] : [])] });
  }
  S.push({ type: 'talk', npc: 'elder', text: 'Bring the seven shards to Elder Rowan in Valley Village', xp: part(8, 0.5), sp: 3, items: ['potion_l*3', 'A:8'],
    lines: ['All seven... I never thought I would live to see them together again.', 'Listen — the Rift Gate is humming. It will carry you to the Dimension of Shadow, to Malgrath\'s throne.',
      'His shades wear every element in turn, and so does he. Watch his colour and answer it.', 'Go with all our hope, heroes of the dimensions.'] });
  S.push({ type: 'portal', text: 'Step through the Rift Gate in the village plaza' });
  S.push({ type: 'boss', zone: 8, id: 'boss8', text: 'Reach the Void Throne and defeat Malgrath, the Void King', xp: part(8, 1), sp: 5, items: ['WG:8'] });
  S.push({ type: 'jewel', text: 'Claim the Jewel of Dimension' });
  return S;
}

// ------------------------------------------------------------------ side quests (tracked per player)
// type: collect {item,n} | elite {zone} | harvest {n} | chests {n} | elements {n}
const ELITE_ACC = ['', 'acc_boots', 'acc_lens', 'acc_water', 'acc_wind', 'acc_locket', 'acc_glass', 'acc_fury'];
export const SIDE = [
  { id: 'farm1', giver: 'v1', name: 'Green Thumbs', type: 'harvest', n: 3, text: 'Harvest 3 crops from the village farm plots', reward: { xp: 60, sp: 1, items: ['seed_pumpkin*3', 'seed_carrot*3'] },
    lines: ['Monsters trampled my field! Take these seeds — plant them in the soil plots in the fenced field.', 'Crops keep growing while you adventure. Come back, harvest them, and eat or sell what you grow.'], give: ['seed_wheat*4'], done: ['A fine harvest! Farming pays: every crop gives XP, and steady farmers earn skill points too.'] },
  { id: 'chests1', giver: 'v2', name: 'Treasure Hunter', type: 'chests', n: 5, text: 'Open 5 treasure chests anywhere in the world', reward: { xp: 120, coins: 120, items: ['acc_coin'] },
    lines: ['Gran says every little shrine hides a chest! I bet you can\'t find five.'], done: ['FIVE?! You\'re the best treasure hunter ever. Here — my lucky coin.'] },
  { id: 'elements', giver: 'trainer', name: 'The Four Temples', type: 'elements', n: 4, text: 'Pass all four temple trials: Earth, Fire, Water and Wind', reward: { xp: 600, sp: 5, items: ['acc_four'] },
    lines: ['Four temples: Earth in the Woods, Fire in the Sands, Water in the sea, Wind on the peaks.', 'Touch a temple altar to begin its trial. Defeat the Avatar and you learn a new element.', 'Pass all four and you Awaken — your Ultimate grows mightier and every element bends to you.'], done: ['Earth, Fire, Water, Wind — all yours. You have Awakened. I have nothing left to teach you.'] },
  { id: 'mount', giver: 'stable', name: 'A Faster Way', type: 'collect', item: 'm_hide', n: 5, text: 'Bring 5 Tough Hides to Stablemaster Jory (wild boars drop them)', reward: { xp: 80, items: ['mount_strider'] },
    lines: ['Long roads out there. Bring me five tough hides for saddles and I\'ll lend you a strider for good.'], done: ['Good hides! She\'s yours. Whistle and she\'ll come running.'] },
  ...[1, 2, 3, 4, 5, 6, 7].flatMap((k) => {
    const z = ZONE_INFO[k], m = z.mobs[0], itemName = ITEMS[m.drop].name;
    return [
      { id: 'mat' + k, giver: 'merchant' + k, name: `Supplies for ${z.place}`, type: 'collect', item: m.drop, n: 6, zone: k, text: `Bring 6 ${itemName} to the merchant at ${z.place} (${m.name}s drop them)`, reward: { xp: 40 + k * 30, coins: 40 + k * 35, items: ['potion_m*2'] },
        lines: [`Business is slow with monsters about. Bring me six ${itemName} and I will make it worth your while.`], done: ['Perfect quality! A pleasure doing business.'] },
      { id: 'elite' + k, giver: 'scout' + k, name: `Hunt: ${z.elite.name}`, type: 'elite', zone: k, n: 1, text: `Defeat ${z.elite.name} at its lair in the ${z.name}`, reward: { xp: 80 + k * 50, sp: 2, coins: 50 + k * 40, items: [ELITE_ACC[k]] },
        lines: [`A beast called ${z.elite.name} has made a lair near here. It is no ordinary monster.`, 'Bring friends if you have them. I have marked it on your map.'], done: [`${z.elite.name} is gone? The whole outpost owes you.`] },
    ];
  }),
];

export const NPC_NAMES = {
  elder: 'Elder Rowan', smith: 'Brenna the Smith', inn: 'Mira the Innkeeper', merchant0: 'Tilly the Trader', stable: 'Stablemaster Jory', trainer: 'Trainer Hale',
  v1: 'Farmer Tobin', v2: 'Little Pip', v3: 'Old Wren', v4: 'Guard Dunn', v5: 'Baker Suli',
  merchant1: 'Pedlar Ivo', merchant2: 'Trader Samir', merchant3: 'Chandler Nell', merchant4: 'Outfitter Greta', merchant5: 'Furrier Kai', merchant6: 'Gemcutter Rin', merchant7: 'Quartermaster Vol', merchant8: 'Wanderer Nyx', keeper8: 'Warden Sol',
  scout1: 'Scout Bram', scout2: 'Scout Laila', scout3: 'Scout Finn', scout4: 'Scout Astrid', scout5: 'Scout Niko', scout6: 'Scout Mei', scout7: 'Scout Dax',
};
export const VILLAGERS = {
  v1: ['Plant seeds in the soil plots and come back later. Crops grow even while you are away.'],
  v2: ['I\'m going to be a hero too, when I\'m bigger!'],
  v3: ['Roads lead from the plaza to every dimension. Stay on them and you will not get lost.', 'Where a road meets water, there is always a bridge.'],
  v4: ['Monsters grow bolder at night — more of them, and nastier kinds. But they give more XP, too.', 'If a friend falls in battle, stand beside them for a moment and they will get back up.'],
  v5: ['Dig with your tool and you can carry blocks to build with. Ore, herbs and crystals go to your bag instead — merchants pay for those.'],
};

// ------------------------------------------------------------------ guide (in-game help)
export const GUIDE = [
  { title: 'Your goal', body: ['Malgrath the Void King shattered the world into nine dimensions. Seven guardians each hold a shard.', 'Follow the QUEST box: travel to each dimension, help the camp keeper, then defeat the guardian at its altar. Seven shards open the Rift Gate in Valley Village — beyond it waits Malgrath and the Jewel of Dimension.', 'The gold dot on your minimap always points to your current quest.'] },
  { title: 'Controls',
    touch: ['Left stick: move — push it all the way to sprint.', 'Drag the right half of the screen to look around.', 'ATTACK uses the selected slot: weapon, dig tool or a block to place. Tap the slots at the top to switch.', 'JUMP, ROLL (a quick dodge that avoids damage), the three SKILL buttons and ULT are on the right.', 'The round element button switches your element. HEAL drinks a potion. The gold button talks, opens and uses things nearby.', 'Bag, Skills, Quests and Guide are in the Menu.'],
    desk: ['WASD move · Shift sprint · Space jump · Mouse look · Left click attack / dig / place', 'Ctrl or C: dodge roll (avoids damage for a moment)', '1 2 3: skills · 4 or R: Ultimate · Tab or Z: switch element', 'Q potion · E interact · H mount · B bag · K skills · J quests · M map · G guide · Esc menu', 'Mouse wheel or [ ]: change slot (weapon, dig tool, blocks) · V first person'] },
  { title: 'Levels, XP and SP', body: ['Defeating monsters, finishing quests, opening chests and harvesting crops all give XP. Fill the bar to gain a level: more health, more attack, and 2 SP.', 'SP are Skill Points. Spend them in the Skills screen to rank up your skills (stronger, bigger, flashier) or to buy passive talents.', 'You also earn SP from guardians, elite monsters, bounties and many side quests.', 'Skills unlock along the journey: the first from Trainer Hale, more as guardians fall, and your Ultimate at the halfway point.'] },
  { title: 'The four elements', body: ['Water beats Fire. Fire beats Wind. Wind beats Earth. Earth beats Water.', 'Hit a monster with the element that beats it for big "Weak!" damage. Hit it with the element it beats and it resists. A few monsters are immune to their own element.', 'A monster\'s element shows as a coloured mark on its health bar. Switch your element to match the fight — your attacks and skills change colour with it.', 'You start with one element. Each temple trial you pass (Earth in the Woods, Fire in the Sands, Water at sea, Wind on the peaks) teaches a new one. Pass all four trials to Awaken: more health and power, a mightier Ultimate and a halo of all four elements.', 'Each element also has a side effect: Fire burns, Water chills and slows, Earth staggers, Wind knocks back and exposes.', 'Your own element matters for defence too: monsters of the element you beat hurt you less; the one that beats you hurts more.'] },
  { title: 'Gear, bag and storage', body: ['Open your Bag to equip a weapon, armour and an accessory. Each has its own bonuses — crit, speed, lifesteal, elemental power or resistance — so swap gear to suit the dimension you are in.', 'Quests reward gear made for your hero. Guardians drop their own powerful weapons.', 'Brenna the Smith in the village enhances weapons and armour (+1 to +10) for coins and ore. Enhanced weapons glow and grow.', 'Your bag holds 30 stacks. Storage chests at the inn and in every camp share one big stash for everything else.'] },
  { title: 'Coins and merchants', body: ['Monsters, chests, bounties and quests give coins. Every camp has a merchant with gear for that dimension, potions and more — and they buy whatever you do not need.', 'Dig ore veins, herb bushes and crystals with your dig tool: they go into your bag as materials to sell or use at the smith.', 'Bounty boards in the village and camps offer repeatable hunts for coins, XP and SP — a good way to grow stronger.'] },
  { title: 'Travel', body: ['Roads from the village plaza lead to every dimension; bridges cross rivers and seas.', 'Touch every waystone you find. From any waystone you can travel instantly to any other you have touched, and you wake at the last one if you fall.', 'A Waystone Scroll takes you back from anywhere. A mount makes long roads short — earn one in the Sands or from the stablemaster.', 'Open the map to see camps, outposts, temples, lairs and your party.'] },
  { title: 'Rest and healing', body: ['Every camp and outpost has a bed or campfire: rest there to restore all health for free. Waystones heal you too.', 'Potions heal in a pinch; food from the farm heals as well.', 'If your health runs out you wake at your last waystone and lose a few coins.'] },
  { title: 'Farming', body: ['The fenced field in Valley Village has soil plots. Plant seeds (buy them from Tilly the Trader), then come back later: crops keep growing while you adventure, even when you are not playing.', 'Harvest for food, coins and XP. Every 8 harvests earns a skill point.'] },
  { title: 'Playing as a party', body: ['Host a party from the title screen and share the 4-letter code. Up to four heroes play together.', 'The party shares the main quest, kills and rewards — everyone nearby gets XP and loot, with a bonus for fighting side by side.', 'Guardians grow tougher with more heroes, so mix your roles and elements: a tank, a healer, ranged damage.', 'If a friend is down, stand next to them for three seconds to revive them.'] },
];
export const TIPS = {
  move: ['Welcome!', 'Follow the QUEST box. The gold dot on the minimap shows where to go. Open the Menu for the Guide any time.'],
  mob: ['Monsters!', 'Use ATTACK. Each monster shows its level and an element mark on its health bar.'],
  weak: ['Weak!', 'That element is super effective. Match your element to each monster for big damage.'],
  resist: ['Resisted', 'This monster resists your element. Switch element if you know another, or just keep hitting.'],
  immune: ['Immune!', 'This monster cannot be hurt by its own element. Switch to another element.'],
  level: ['Level up!', 'You gained 2 SP. Open Skills to spend them.'],
  loot: ['Loot', 'Monsters drop materials and sometimes gear. Sell what you do not need to any merchant.'],
  night: ['Nightfall', 'More and nastier monsters come out at night — but they give 25% more XP.'],
  way: ['Waystone', 'Waystones heal you, set where you wake up, and link to every other waystone you have touched.'],
  bagfull: ['Bag full', 'Sell items to a merchant or put them in a storage chest at any camp.'],
  mount: ['Mount', 'Press H (or the mount button) to ride. You dismount when you attack.'],
  elem: ['New element!', 'Switch elements with Tab or the element button. Your attacks and skills take on the active element.'],
  gather: ['Gathered', 'Ore, herbs and crystals go into your bag. The smith needs ore to enhance gear; merchants buy the rest.'],
};

// ------------------------------------------------------------------ cutscene scripts
// Each slide is one music section (see Music.playCutscene): intro_solo 10, intro_party 7, ending_solo 7, ending_party 5.
export function introSlides() {
  return [
    { cam: 'wide', text: 'It was a quiet, moonlit night. The twins Leo and Luna were fast asleep in their attic bedroom.' },
    { cam: 'beds', text: 'That night, they shared the very same dream...' },
    { cam: 'dream', text: '...a world broken into dimensions — green valleys, burning deserts, endless oceans, mountains of frost, crystal and fire.' },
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
    { cam: 'zone0', text: 'Once, the world was whole — one land beneath one sky, watched over by seven gentle guardians.' },
    { cam: 'zone8', text: 'Then Malgrath, the Void King, stole the Jewel of Dimension. With one terrible word he shattered the world into nine drifting dimensions.' },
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
    { cam: 'zone6', text: 'The nine dimensions drifted together again: valley and woods, sand and sea, mountain, frost, crystal and fire.' },
    { cam: 'zone0', text: 'In Valley Village the Beacon burned gold. Elder Rowan wept, the smith rang her anvil like a bell, and the feast lasted three days.' },
    { cam: 'zone0', text: 'No single hero could have done it. They had crossed every dimension side by side — and one world, whole again, would never forget their names.' },
    { cam: 'zone0', text: 'THE END', end: true },
  ];
  return [
    { cam: 'zone8', text: "The Jewel of Dimension blazed. Malgrath's throne cracked, and the shadows fell apart like smoke." },
    { cam: 'zone6', text: 'The nine dimensions drifted together again: valley and woods, sand and sea, mountain, frost, crystal and fire. One world, whole.' },
    { cam: 'zone0', text: 'Kael, Rokh, Ignis, Nerissa, Zia and Yuki raised their weapons in farewell. "The road home is open. Go — and remember us."' },
    { cam: 'touch', text: 'Leo and Luna held the Jewel together, and the light carried them up, up, up...' },
    { cam: 'morning', text: '...and they woke. Morning sun. The same attic bedroom. The same creaky floorboard.' },
    { cam: 'jewel', text: 'But on the windowsill sat a small jewel, glowing softly. It had not been there the night before.' },
    { cam: 'jewel', text: 'THE END', end: true },
  ];
}
