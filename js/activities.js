// Adventure of Dimensions — things to do when you are not digging or fighting:
//   Fishing      rods from Angler Gilly at the south bridge of Valley City, a tap-timing reel game, 31 fish (by dimension,
//                day / night, water / ice / lava), a Fish Book with best sizes, and a Catch of the Day.
//   Cooking      meals from fish and farm produce at the pot in Baker Suli's bakery or in your own home. Meals heal and
//                give the same timed buffs as brews (rpg.addBuff through main's useItem).
//   Journal      the Adventurer's Journal: stickers for things you have done all over the game, each with a reward.
//   Star Hunt    Little Pip hides five lucky stars around Valley City every (real) day; friends hunt the same stars.
// Pure content and rules are at the top (no DOM); the Activities class wires them into the game through a small host
// object from main.js (see the constructor). The player state lives in P.fish / P.cook / P.journal / P.stars
// (rpg.newState + PERSIST), kept valid by fixActs so old saves load.
import * as THREE from 'three';
import * as D from './data.js';
import * as R from './rpg.js';
import { B, VILLAGE } from './world.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lvlOf = (z) => (D.zoneLevel ? D.zoneLevel(z) : 1);
const zoneName = (z) => ((D.ZONE_INFO[z] || {}).name || '').replace('Dimension of ', '');
export const realDay = (now = Date.now()) => Math.floor((now - new Date(now).getTimezoneOffset() * 60000) / 86400000);
const seeded = (s) => () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

// ------------------------------------------------------------------ fishing content
export const RARITY_NAME = ['Common', 'Uncommon', 'Rare', 'Legendary'];
const RAR_CSS = ['#c8d0dc', '#7fe37f', '#4cc0ff', '#ffb347'];
// rods: tier 1..4. max = the rarest fish it can land, lava = can fish in lava, zone = wider catch zone in the reel game
export const RODS = [
  null,
  { name: 'Willow Rod', max: 1, lava: false, zone: 0, price: 0, lvl: 1, desc: 'A bendy starter rod. Lands common and uncommon fish.' },
  { name: 'Sturdy Rod', max: 2, lava: false, zone: 0.04, price: 250, lvl: 8, desc: 'Strong enough for rare fish, with a wider catch zone.' },
  { name: 'Ember Rod', max: 2, lava: true, zone: 0.05, price: 1200, lvl: 30, desc: 'Fireproof line: fish in lava as well as water.' },
  { name: 'Starlight Rod', max: 3, lava: true, zone: 0.08, price: 3000, lvl: 40, species: 15, desc: 'Lands legendary fish. Needs 15 kinds of fish in your Fish Book.' },
];
// [key, name, zones, rarity, time ('' any | 'day' | 'night'), fluid ('water' | 'lava'), size cm [min, max], colour, accent, note]
const FISH_ROWS = [
  ['minnow', 'Pond Minnow', [0], 0, '', 'water', [5, 11], '#9fb8c8', '#e8f0f8', 'Tiny and quick. Every angler starts here.'],
  ['perch', 'Moat Perch', [0, 1], 0, '', 'water', [14, 30], '#8fd14f', '#2a5a1a', 'Loves the moat around Valley City.'],
  ['carp', 'Golden Carp', [0], 2, 'day', 'water', [30, 62], '#f2c230', '#fff6c0', 'Said to bring luck. Basks in the sunshine.'],
  ['koi', 'Moonlit Koi', [0], 2, 'night', 'water', [28, 55], '#f4f4ff', '#e24a4a', 'Only rises when the moon is up.'],
  ['gloopfish', 'Gloopfish', [0], 3, '', 'water', [20, 44], '#6cd96c', '#d8ffd0', 'Half fish, half slime. King Gloop\'s wobbly cousin.'],
  ['trout', 'Mossy Trout', [1], 0, '', 'water', [24, 46], '#7aa84a', '#c8e89a', 'Hides under roots in the Woods streams.'],
  ['loach', 'Leaf Loach', [1], 1, '', 'water', [9, 20], '#a8c84a', '#5a7a2a', 'Looks just like a floating leaf.'],
  ['guppy', 'Firefly Guppy', [1], 2, 'night', 'water', [4, 9], '#ffe066', '#7a5a10', 'Its tail glows like a firefly at night.'],
  ['catfish', 'Oasis Catfish', [2], 0, '', 'water', [30, 72], '#b08a5a', '#5a3a1a', 'Lazy and whiskery. Found in desert oases.'],
  ['pupfish', 'Dune Pupfish', [2], 1, 'day', 'water', [3, 8], '#4cc0ff', '#ffe066', 'Tiny and bright blue. Loves warm water.'],
  ['snapper', 'Sunscale Snapper', [2], 2, 'day', 'water', [30, 52], '#ff7a3c', '#ffd0a0', 'Its scales flash like the desert sun.'],
  ['sardine', 'Reef Sardine', [3], 0, '', 'water', [10, 20], '#9fd8ff', '#3c6ad8', 'Swims in big silver schools around Port Coral.'],
  ['puffer', 'Bubble Puffer', [3], 1, '', 'water', [14, 30], '#ffd75e', '#c8922a', 'Puffs up like a ball when it is surprised.'],
  ['clown', 'Stripy Clownfish', [3], 1, 'day', 'water', [6, 12], '#ff8a2c', '#ffffff', 'Lives among the coral. Very cheeky.'],
  ['squid', 'Glass Squid', [3], 2, 'night', 'water', [20, 50], '#dff4ff', '#9fd8ff', 'You can see right through it!'],
  ['marlin', 'Captain\'s Marlin', [3], 3, 'day', 'water', [150, 320], '#3c6ad8', '#9fd8ff', 'The biggest fish of the open sea. A true legend.'],
  ['char', 'Cloud Char', [4], 1, '', 'water', [20, 42], '#e8f6ff', '#9aa4c8', 'Lives in the cold mountain pools.'],
  ['thunder', 'Thunder Trout', [4], 2, 'night', 'water', [30, 56], '#ffe066', '#6a7ad8', 'Jumps out of the water when lightning flashes.'],
  ['cavefish', 'Blind Cavefish', [9], 0, '', 'water', [8, 16], '#f0d8e0', '#c8a0b0', 'Has no eyes, but never misses a meal.'],
  ['gloweel', 'Glowcap Eel', [9], 1, '', 'water', [40, 92], '#7ae0ff', '#1a4a5a', 'Lights the underground lakes in blue.'],
  ['lantern', 'Lantern Angler', [9], 2, '', 'water', [20, 42], '#4a3a6a', '#ffe066', 'Fishes for fish with its own little lamp.'],
  ['iceperch', 'Ice Perch', [5], 0, '', 'water', [15, 30], '#cfe8ff', '#6a9ad8', 'Bite through a hole in the ice. Brrr!'],
  ['cod', 'Snowflake Cod', [5], 1, '', 'water', [30, 62], '#ffffff', '#9fd8ff', 'Covered in little snowflake spots.'],
  ['salmon', 'Aurora Salmon', [5], 2, 'night', 'water', [50, 92], '#b48cff', '#7af0c8', 'Shimmers in the colours of the northern lights.'],
  ['tetra', 'Prism Tetra', [6], 0, '', 'water', [3, 6], '#e07cc4', '#7ae0ff', 'Splits the light into rainbows.'],
  ['angelfish', 'Gem Angelfish', [6], 2, '', 'water', [15, 26], '#7ae0ff', '#e07cc4', 'Its fins are as hard as cut gems.'],
  ['cinder', 'Cinder Eel', [7], 1, '', 'lava', [40, 82], '#ff7a2c', '#5a1a0a', 'Swims in lava as if it were bath water.'],
  ['magmaray', 'Magma Ray', [7], 2, '', 'lava', [60, 124], '#c0442e', '#ffb020', 'Glides through the lava rivers of the volcano.'],
  ['phoenixkoi', 'Phoenix Koi', [7], 3, 'night', 'lava', [40, 72], '#ffd75e', '#ff5a2c', 'Reborn in the lava every night. Very hard to catch.'],
  ['voidlantern', 'Void Lanternfish', [8], 1, '', 'water', [10, 22], '#8a4ae0', '#ff70e0', 'Glows in the dark seas of the Shadow.'],
  ['leviathan', 'Rift Leviathan', [8], 3, 'night', 'water', [300, 620], '#2a1a4a', '#ff70e0', 'A whale from between the dimensions. Few have seen it.'],
];
export const FISH = FISH_ROWS.map(([key, name, zones, rarity, time, fluid, size, color, accent, note]) => {
  const L = lvlOf(zones[0]), id = 'fish_' + key;
  return { id, key, name, zones, rarity, time, fluid, size, color, accent, note, price: Math.round((4 + 0.8 * L) * [1, 2.2, 5, 14][rarity]), xp: Math.round((3 + 1.2 * L) * [1, 1.6, 3, 8][rarity]) };
});
export const FISH_BY_ID = Object.fromEntries(FISH.map((f) => [f.id, f]));
const FISH_ZONES = [0, 1, 2, 3, 4, 9, 5, 6, 7, 8]; // story order for the Fish Book
const BITE_W = { none: [62, 28, 9, 1], worm: [55, 30, 12, 3], glow: [38, 34, 21, 7] };
const ZONE_W = [0.3, 0.24, 0.18, 0.13];     // catch zone width (fraction of the bar) by rarity
const PERIOD = [1.9, 1.6, 1.3, 1.05];       // seconds for the needle to sweep there and back
const NEED = [2, 2, 3, 4];                  // good taps needed to land it

// items: fish (materials: merchants buy them, meals use them), bait, junk, rods (icons only, never in the bag)
const item = (id, o) => { D.ITEMS[id] = { id, rarity: 0, price: 0, stack: 99, ...o }; };
for (const f of FISH) item(f.id, { type: 'material', fish: true, name: f.name, rarity: Math.min(3, f.rarity + (f.rarity >= 2 ? 1 : 0)), price: f.price, icon: ['fish', f.color, f.accent],
  desc: `${RARITY_NAME[f.rarity]} fish from the ${f.zones.map(zoneName).join(' and ')}${f.time ? ` (${f.time === 'day' ? 'daytime' : 'at night'})` : ''}${f.fluid === 'lava' ? ', caught in lava' : ''}. Cook it, or sell it to any merchant.` });
item('bait_worm', { type: 'material', name: 'Wiggly Worms', price: 3, icon: ['wormjar', '#9a6a36', '#e8889a'], desc: 'Fishing bait, used up automatically when you cast. Fish bite sooner, and a little more often rare ones.' });
item('bait_glow', { type: 'material', name: 'Glow Bait', price: 20, rarity: 1, icon: ['wormjar', '#4a6aa8', '#7af0ff'], desc: 'Shiny fishing bait, used before worms. Fish bite sooner, and rare and legendary fish bite much more often.' });
item('junk_boot', { type: 'material', name: 'Old Boot', price: 2, icon: ['boot', '#6a5a3a'], desc: 'Someone lost this in the water a long time ago. Merchants will take it, just about.' });
RODS.forEach((r, i) => { if (r) item('rod_' + i, { type: 'material', name: r.name, price: r.price, rarity: Math.min(3, i - 1), stack: 1, icon: ['rod', ['#c89858', '#9aa4b0', '#ff7a3c', '#fff6c0'][i - 1], '#e24a4a'], desc: r.desc }); });

// ------------------------------------------------------------------ cooking content
// ingredients: item id, or 'fish:R' = any fish of rarity R or better (the cheapest ones are used first)
export const RECIPES = [
  { id: 'grill', name: 'Campfire Fish', ing: [['fish:0', 1]], use: { heal: 0.35, buff: { regen: 0.015, dur: 30 } }, icon: ['fish', '#b0703a', '#ffd0a0'], desc: 'Restores 35% health and mends you for 30 s.' },
  { id: 'bread', name: 'Farmhouse Bread', ing: [['wheat', 3]], use: { heal: 0.45 }, icon: ['bread', '#d8a050'], desc: 'Restores 45% health. Warm from the oven.' },
  { id: 'soup', name: 'Carrot & Herb Soup', ing: [['carrot', 2], ['herb', 1]], use: { heal: 0.3, buff: { speed: 0.15, dur: 90 } }, icon: ['bowl', '#f08a2c', '#58b848'], desc: 'Restores 30% health. Run 15% faster for 90 s.' },
  { id: 'fishpie', name: 'Fisherman\'s Pie', ing: [['fish:0', 2], ['wheat', 2]], use: { heal: 0.55, buff: { atk: 0.12, dur: 120 } }, icon: ['pie', '#d89a4a'], desc: 'Restores 55% health. +12% attack for 2 minutes.' },
  { id: 'chowder', name: 'Lucky Chowder', ing: [['fish:0', 2], ['cactus_fruit', 1]], use: { heal: 0.25, buff: { coin: 20, dur: 300 } }, icon: ['bowl', '#f4ead0', '#e8508a'], desc: '+20% coins from monsters for 5 minutes.' },
  { id: 'stew', name: 'Hearty Harvest Stew', ing: [['pumpkin', 1], ['carrot', 1], ['fish:0', 1]], use: { heal: 0.6, buff: { guard: 0.15, dur: 120 } }, icon: ['bowl', '#c86a2c', '#f2c230'], desc: 'Restores 60% health. Take 15% less damage for 2 minutes.' },
  { id: 'searoll', name: 'Sea Roll', ing: [['fish:1', 1], ['wheat', 1]], use: { heal: 0.2, buff: { crit: 10, dur: 120 } }, icon: ['bread', '#f4f4f4', '#2a5a3a'], desc: '+10% critical hit chance for 2 minutes. Needs an uncommon fish or better.' },
  { id: 'tart', name: 'Starfruit Tart', ing: [['starfruit', 1], ['wheat', 2]], use: { heal: 0.2, buff: { xp: 25, dur: 600 } }, icon: ['pie', '#ffe14a', '#c77dff'], desc: '+25% XP for 10 minutes.' },
  { id: 'glowstew', name: 'Glowcap Stew', ing: [['herb', 2], ['m_spore', 1]], out: 'glowcap', desc: 'Restores 40% health and quickens your step. (Glow Spores come from the Caves.)' },
  { id: 'feast', name: 'Golden Feast', ing: [['fish:2', 1], ['starfruit', 1], ['pumpkin', 1]], use: { heal: 1, buff: { atk: 0.2, guard: 0.2, dur: 300 } }, icon: ['pie', '#f2c230', '#ffffff'], desc: 'Restores all health. +20% attack and 20% less damage for 5 minutes. Needs a rare fish.' },
];
for (const r of RECIPES) if (!r.out) { r.out = 'meal_' + r.id; item(r.out, { type: 'consumable', meal: true, name: r.name, price: 12 + 10 * r.ing.reduce((n, [, k]) => n + k, 0), rarity: r.id === 'feast' ? 2 : r.ing.some(([t]) => t === 'fish:1' || t === 'starfruit') ? 1 : 0, use: r.use, icon: r.icon, desc: r.desc }); }
export const RECIPE_BY_ID = Object.fromEntries(RECIPES.map((r) => [r.id, r]));

// ------------------------------------------------------------------ state
export function fixActs(P) {
  const obj = (v) => v && typeof v === 'object' && !Array.isArray(v);
  if (!obj(P.fish)) P.fish = {};
  const F = P.fish; F.rod = clamp(F.rod | 0, 0, RODS.length - 1);
  if (!obj(F.caught)) F.caught = {}; if (!obj(F.best)) F.best = {};
  F.total = Math.max(0, F.total | 0); F.dailyDone = Math.max(0, F.dailyDone | 0); F.boots = Math.max(0, F.boots | 0); F.pouches = Math.max(0, F.pouches | 0);
  if (!obj(F.daily)) F.daily = null;
  if (!obj(P.cook)) P.cook = {}; if (!obj(P.cook.made)) P.cook.made = {}; P.cook.total = Math.max(0, P.cook.total | 0);
  if (!obj(P.journal)) P.journal = {}; if (!obj(P.journal.got)) P.journal.got = {}; if (!obj(P.journal.seen)) P.journal.seen = {};
  if (!obj(P.stars)) P.stars = {}; const S = P.stars; if (!Array.isArray(S.got)) S.got = []; S.day = S.day | 0 || -1; S.hunts = Math.max(0, S.hunts | 0); S.total = Math.max(0, S.total | 0);
  return P;
}
export const speciesCount = (P, min = 0) => FISH.filter((f) => P.fish.caught[f.id] && f.rarity >= min).length;
// fish that can bite here: zone, 'water' | 'lava', night?, rod tier
export function fishPool(zone, fluid, night, rod) {
  const R0 = RODS[rod]; if (!R0) return [];
  return FISH.filter((f) => f.zones.includes(zone) && f.fluid === fluid && f.rarity <= R0.max && (!f.time || (f.time === 'night') === night));
}
// -> { fish } | { junk: 'boot' | 'pouch' } | null
export function rollCatch(pool, bait = 'none', rnd = Math.random, fluid = 'water') {
  if (fluid === 'water') { const j = rnd(); if (j < 0.06) return { junk: 'boot' }; if (j < 0.085) return { junk: 'pouch' }; }
  if (!pool.length) return null;
  const w = BITE_W[bait] || BITE_W.none; let tot = 0; for (const f of pool) tot += w[f.rarity];
  let x = rnd() * tot; for (const f of pool) { x -= w[f.rarity]; if (x <= 0) return { fish: f }; }
  return { fish: pool[pool.length - 1] };
}
export const fishSize = (f, rnd = Math.random) => Math.round((f.size[0] + (f.size[1] - f.size[0]) * Math.pow(rnd(), 1.6)) * 10) / 10;
// the Angler's request for today: a fish of a dimension the hero has reached, that their rod can land
export function dailyFish(P, day) {
  const rod = Math.max(1, P.fish.rod), cap = Math.min(1, RODS[rod].max);
  const ok = FISH.filter((f) => f.rarity <= cap && f.fluid === 'water' && !f.time && lvlOf(f.zones[0]) <= P.level + 2);
  const list = ok.length ? ok : FISH.filter((f) => f.zones.includes(0) && f.rarity === 0);
  const r = seeded(day * 7907 + 31); r(); return list[Math.floor(r() * list.length)];
}

// ------------------------------------------------------------------ cooking rules
function fishInBag(P, min) { return P.bag.map((e, i) => ({ e, i })).filter(({ e }) => e && FISH_BY_ID[e.id] && FISH_BY_ID[e.id].rarity >= min).sort((a, b) => FISH_BY_ID[a.e.id].price - FISH_BY_ID[b.e.id].price); }
export function have(P, tok) { const m = /^fish:(\d)$/.exec(tok); return m ? fishInBag(P, +m[1]).reduce((n, { e }) => n + e.n, 0) : R.countItem(P, tok); }
export const canCook = (P, r) => r.ing.every(([t, n]) => have(P, t) >= n);
export function cook(P, id) {
  const r = RECIPE_BY_ID[id]; if (!r) return { ok: false, msg: 'Unknown recipe.' };
  if (!canCook(P, r)) return { ok: false, msg: 'You are missing some ingredients.' };
  const used = [];
  for (const [t, n] of r.ing) {
    const m = /^fish:(\d)$/.exec(t);
    if (!m) { R.removeItem(P, t, n); continue; }
    let k = n; for (const { e, i } of fishInBag(P, +m[1])) { if (k <= 0) break; const take = Math.min(k, e.n); e.n -= take; k -= take; used.push(e.id); if (e.n <= 0) P.bag[i] = null; }
  }
  const left = R.addItem(P, r.out, 1); if (left) R.addItem(P, r.out, left, 0, P.stash);
  P.cook.made[id] = (P.cook.made[id] || 0) + 1; P.cook.total++;
  return { ok: true, msg: `You cooked ${D.ITEMS[r.out].name}!${left ? ' (Your bag was full: it went to storage.)' : ''}`, out: r.out, first: P.cook.made[id] === 1, used };
}
const ingName = (t) => { const m = /^fish:(\d)$/.exec(t); return m ? ['Any fish', 'Uncommon fish or better', 'Rare fish or better', 'Legendary fish'][+m[1]] : (D.ITEMS[t] || {}).name || t; };
const ingIcon = (t) => { const m = /^fish:(\d)$/.exec(t); return m ? ['fish_perch', 'fish_loach', 'fish_carp', 'fish_gloopfish'][+m[1]] : t; };

// ------------------------------------------------------------------ journal (stickers)
const xpN = (L) => (D.xpNeed ? D.xpNeed(L) : 50 + 16 * L);
const REW = {
  S: (P) => ({ coins: 25 + 3 * P.level, xp: Math.round(xpN(P.level) * 0.1) }),
  M: (P) => ({ coins: 60 + 6 * P.level, xp: Math.round(xpN(P.level) * 0.25), items: [D.healId(P.level) + '*2'] }),
  L: (P) => ({ coins: 150 + 12 * P.level, xp: Math.round(xpN(P.level) * 0.5), sp: 1, items: [D.brewId('might', P.level)] }),
};
const plus = (base, extra) => (P) => { const r = REW[base](P); return { ...r, items: [...(r.items || []), ...extra] }; };
const sum = (o) => Object.values(o || {}).reduce((n, v) => n + (+v || 0), 0);
const stk = (id, cat, name, desc, ic, need, have2, reward) => ({ id, cat, name, desc, ic, need, have: have2, reward: typeof reward === 'function' ? reward : REW[reward] });
export const STICKER_CATS = [['explore', 'Explorer', '#9fe0ff'], ['hero', 'Hero', '#ff9a7a'], ['home', 'Farm and home', '#8fd14f'], ['fish', 'Angler', '#4cc0ff'], ['cook', 'Chef', '#ffb347'], ['star', 'Star Hunt', '#ffe066'], ['friends', 'Friends', '#ff8ad8'], ['book', 'Sticker book', '#ffd75e']];
export const STICKERS = [
  stk('journal', 'book', 'My Journal', 'Open your Adventurer\'s Journal', 'sp', 1, () => 1, 'S'),
  stk('ways3', 'explore', 'Pathfinder', 'Touch 3 waystones', 'scroll_home', 3, (P) => (P.ways || []).length, 'S'),
  stk('ways10', 'explore', 'Waystone Wanderer', 'Touch 10 waystones', 'scroll_home', 10, (P) => (P.ways || []).length, 'M'),
  stk('chests5', 'explore', 'Treasure Seeker', 'Open 5 treasure chests', 'acc_coin', 5, (P) => P.counts.chests, 'S'),
  stk('chests25', 'explore', 'Treasure Hoarder', 'Open 25 treasure chests', 'acc_coin', 25, (P) => P.counts.chests, 'L'),
  stk('shard1', 'explore', 'First Shard', 'Win a guardian\'s shard', 'crystal_shard', 1, (P, c) => c.shards, 'M'),
  stk('shard4', 'explore', 'Halfway Hero', 'Win 4 shards', 'crystal_shard', 4, (P, c) => c.shards, 'L'),
  stk('shard8', 'explore', 'Shard Keeper', 'Win all 8 shards', 'crystal_shard', 8, (P, c) => c.shards, 'L'),
  stk('trial1', 'explore', 'Temple Trial', 'Pass a temple trial', 'acc_earth', 1, (P) => P.trials.length, 'M'),
  stk('awaken', 'explore', 'Awakened', 'Pass all four temple trials', 'acc_four', 4, (P) => P.trials.length, 'L'),
  stk('lvl10', 'hero', 'Getting Stronger', 'Reach level 10', 'xp', 10, (P) => P.level, 'S'),
  stk('lvl25', 'hero', 'Seasoned Hero', 'Reach level 25', 'xp', 25, (P) => P.level, 'M'),
  stk('lvl50', 'hero', 'Champion', 'Reach level 50', 'xp', 50, (P) => P.level, 'L'),
  stk('lvl100', 'hero', 'Legend', 'Reach level 100', 'xp', 100, (P) => P.level, 'L'),
  stk('kills100', 'hero', 'Monster Hunter', 'Defeat 100 monsters', 'm_fang', 100, (P) => P.counts.kills, 'S'),
  stk('kills1000', 'hero', 'Hero of the Wilds', 'Defeat 1000 monsters', 'm_fang', 1000, (P) => P.counts.kills, 'L'),
  stk('book20', 'hero', 'Monster Scholar', 'Meet 20 kinds of monster (Monster Book)', 'm_wrap', 20, (P) => Object.keys(P.book || {}).length, 'M'),
  stk('book50', 'hero', 'Monster Professor', 'Meet 50 kinds of monster', 'm_wrap', 50, (P) => Object.keys(P.book || {}).length, 'L'),
  stk('minis5', 'hero', 'Giant Slayer', 'Defeat 5 mini bosses', 'm_trophy', 5, (P) => sum(P.minis), 'M'),
  stk('bounty5', 'hero', 'Bounty Hunter', 'Finish 5 bounties from a bounty board', 'coin', 5, (P) => P.counts.bounties, 'M'),
  stk('help1', 'hero', 'Good Friend', 'Help a party member finish a story quest', 'acc_heart', 1, (P) => P.counts.helps || 0, 'S'),
  stk('help10', 'hero', 'Trusty Teammate', 'Help party members with 10 story quests', 'acc_heart', 10, (P) => P.counts.helps || 0, 'M'),
  stk('help30', 'hero', 'Hero of Heroes', 'Help party members with 30 story quests', 'acc_heart', 30, (P) => P.counts.helps || 0, 'L'),
  stk('arena1', 'hero', 'Arena Star', 'Win a fight in the Valley Arena', 'acc_fury', 1, (P) => (P.arena && P.arena.w) || 0, 'M'),
  stk('harvest1', 'home', 'Green Thumb', 'Harvest your first crop', 'carrot', 1, (P) => P.counts.harvests, plus('S', ['seed_carrot*3'])),
  stk('harvest50', 'home', 'Master Farmer', 'Harvest 50 crops', 'wheat', 50, (P) => P.counts.harvests, plus('L', ['seed_starfruit*2'])),
  stk('pet10', 'home', 'Best Friends', 'Raise your Companion to level 10', 'pet_treat', 10, (P) => (P.pet ? P.pet.lvl : 0), plus('M', ['pet_treat*3'])),
  stk('pet25', 'home', 'Grown Up Together', 'Raise your Companion to level 25', 'pet_feast', 25, (P) => (P.pet ? P.pet.lvl : 0), plus('L', ['pet_feast'])),
  stk('mount1', 'home', 'Saddle Up', 'Get your first mount', 'mount_strider', 1, (P) => P.mounts.length, 'M'),
  stk('style1', 'home', 'Looking Good', 'Change your look in the Wardrobe', 'acc_glass', 1, (P) => (P.styles && P.styles[P.hero] ? 1 : 0), 'S'),
  stk('fish1', 'fish', 'First Catch', 'Catch your first fish', 'fish_minnow', 1, (P) => P.fish.total, plus('S', ['bait_worm*5'])),
  stk('fish5', 'fish', 'Fish Spotter', 'Catch 5 different kinds of fish', 'fish_perch', 5, (P) => speciesCount(P), plus('M', ['bait_glow*3'])),
  stk('fish15', 'fish', 'Fish Collector', 'Catch 15 different kinds of fish', 'fish_trout', 15, (P) => speciesCount(P), plus('L', ['bait_glow*5'])),
  stk('fish25', 'fish', 'Fish Master', 'Catch 25 different kinds of fish', 'fish_marlin', 25, (P) => speciesCount(P), plus('L', ['bait_glow*10'])),
  stk('fish100', 'fish', 'Busy Bobber', 'Catch 100 fish', 'bait_worm', 100, (P) => P.fish.total, plus('M', ['bait_glow*5'])),
  stk('legend', 'fish', 'Legendary Angler', 'Catch a legendary fish', 'fish_gloopfish', 1, (P) => speciesCount(P, 3), 'L'),
  stk('boot', 'fish', 'Lucky Boot', 'Fish up an old boot (it happens to everyone)', 'junk_boot', 1, (P) => P.fish.boots, 'S'),
  stk('daily5', 'fish', 'Catch of the Day', 'Bring Angler Gilly 5 Catches of the Day', 'fish_carp', 5, (P) => P.fish.dailyDone, plus('M', ['bait_glow*5'])),
  stk('cook1', 'cook', 'Little Chef', 'Cook your first meal', 'meal_grill', 1, (P) => P.cook.total, 'S'),
  stk('cook5', 'cook', 'Recipe Explorer', 'Cook 5 different recipes', 'meal_soup', 5, (P) => Object.keys(P.cook.made).length, 'M'),
  stk('cookall', 'cook', 'Royal Chef', `Cook all ${RECIPES.length} recipes`, 'meal_feast', RECIPES.length, (P) => Object.keys(P.cook.made).length, 'L'),
  stk('cook50', 'cook', 'Busy Kitchen', 'Cook 50 meals', 'meal_fishpie', 50, (P) => P.cook.total, 'M'),
  stk('star1', 'star', 'Twinkle Twinkle', 'Find one of Little Pip\'s lucky stars', 'starfruit', 1, (P) => P.stars.total, 'S'),
  stk('hunt1', 'star', 'Star Catcher', 'Find all five stars in one day', 'starfruit', 1, (P) => P.stars.hunts, 'M'),
  stk('hunt7', 'star', 'Star Collector', 'Finish 7 Star Hunts', 'seed_starfruit', 7, (P) => P.stars.hunts, 'L'),
  stk('team25', 'friends', 'Team Spirit', 'Defeat 25 monsters with your party', 'acc_emblem', 25, (P) => (P.party && P.party.kills) || 0, 'M'),
  stk('rift1', 'friends', 'Storm Chaser', 'Close a Storm Rift with friends', 'm_riftcore', 1, (P) => (P.party && P.party.rifts) || 0, 'L'),
  stk('revive1', 'friends', 'Helping Hand', 'Help a fallen friend back up', 'acc_locket', 1, (P) => (P.party && P.party.revives) || 0, 'M'),
  stk('vault1', 'friends', 'Twin Seal', 'Open a Twin Seal vault with a friend', 'acc_four', 1, (P) => (P.party && P.party.vaults) || 0, 'L'),
  stk('stick10', 'book', 'Sticker Fan', 'Collect 10 stickers', 'sp', 10, (P) => Object.keys(P.journal.got).length, 'M'),
  stk('stick25', 'book', 'Sticker Champion', 'Collect 25 stickers', 'sp', 25, (P) => Object.keys(P.journal.got).length, 'L'),
];
export const STICKER_BY_ID = Object.fromEntries(STICKERS.map((s) => [s.id, s]));
export const stickerHave = (P, s, c) => Math.min(s.need, Math.max(0, +s.have(P, c) || 0));
export const stickerReady = (P, s, c) => !P.journal.got[s.id] && stickerHave(P, s, c) >= s.need;
export function claimSticker(P, id, c) {
  const s = STICKER_BY_ID[id]; if (!s) return { ok: false, msg: 'Unknown sticker.' };
  if (P.journal.got[id]) return { ok: false, msg: 'Already in your Journal.' };
  if (!stickerReady(P, s, c)) return { ok: false, msg: 'Not yet!' };
  P.journal.got[id] = 1; return { ok: true, reward: s.reward(P), sticker: s };
}

// ------------------------------------------------------------------ guide and tips
if (Array.isArray(D.GUIDE)) D.GUIDE.push(
  { title: 'Fishing', body: ['Angler Gilly waits by the moat just outside the south gate of Valley City. Talk to her for your first rod and a jar of worms.', 'Stand by water, face it and use FISH. Wait for the splash, then tap quickly! Tap REEL when the moving marker is inside the green zone: a few good taps land the fish, three misses snap the line.', 'Every dimension has its own fish; some only bite by day, some only at night. In the Frost you fish through the ice, and with the Ember Rod even in lava. Better rods land rarer fish; bait makes fish bite sooner and rare fish more often.', 'Gilly asks for a Catch of the Day and pays well for it. Fishing next to a party member makes fish bite faster.'] },
  { title: 'Cooking', body: ['Cook at the big pot in Baker Suli\'s bakery or at the pot in your own home. Meals use fish and farm crops.', 'Meals heal you and give a buff: faster running, more attack, less damage taken, more coins or XP. Eat them from your Bag. Every recipe is in the Cookbook in your Journal.'] },
  { title: 'Journal and Star Hunt', body: ['The Adventurer\'s Journal (Menu, or L on a keyboard) collects stickers for the things you do all over the world: exploring, fighting, farming, fishing, cooking, and playing with friends. Each sticker has a reward: tap Collect!', 'Little Pip hides five lucky stars around Valley City every day. Walk into a star to pick it up; find all five for a Star Jar. Pip gives hints, and friends see the very same stars.'] },
);
if (D.TIPS) Object.assign(D.TIPS, {
  fishhint: ['Fishing!', 'Angler Gilly, by the moat outside the south gate of Valley City, gives fishing rods to young heroes.'],
  fish: ['Gone fishing', 'Wait for the splash, then tap fast! Tap REEL while the marker is in the green zone.'],
  cook: ['Cooking', 'Pick a recipe. Meals heal and give buffs: eat them from your Bag.'],
  journal: ['Sticker ready!', 'You earned a sticker. Open the Journal from the Menu to collect its reward.'],
  stars: ['Lucky stars', 'Walk into a glowing star to pick it up. Ask Little Pip for a hint if you get stuck.'],
});

// ------------------------------------------------------------------ pixel sprites for ui.js icons
const SPRITES = {
  fish: ['................', '................', '................', '......oooo......', '....oobbbbo..oo.', '...obbbbaaaooaao', '..obwkbaaaaaoaco', '.obbkkbaaxaaaaco', '.oabbbaaaxaaacco', '..ooaaaaaxaaoaco', '....occaaaacooco', '.....oocccco.oo.', '.......oooo.....', '................', '................', '................'],
  bowl: ['................', '.....w....w.....', '......w....w....', '.....w....w.....', '................', '..oooooooooooo..', '.oxyyxxxxyyxxxo.', '.oaaaaaaaaaaaao.', '.obaaaaaaaaaaco.', '..obaaaaaaaaco..', '..obaaaaaaaaco..', '...obaaaaaacco..', '....ooaaaacoo...', '......oooooo....', '................', '................'],
  bread: ['................', '................', '................', '.....oooooo.....', '...oobbbbbbaoo..', '..obbwbbbwbbaao.', '.obbbbbbbbbbbaco', '.obabbbabbbabaco', '.oaaaaaaaaaaaaco', '.oaaaaaaaaaaacco', '..occcccccccccoo', '...oooooooooooo.', '................', '................', '................', '................'],
  wormjar: ['................', '.....e..ee......', '....e.ee..e.....', '...oooooooooo...', '...ohhhhhhhho...', '...oooooooooo...', '....obbbbbbo....', '....obxxyxbo....', '....obxyxxao....', '....obxxxyao....', '....obyxxxao....', '....obxxyxco....', '....oaaaaaco....', '.....oooooo.....', '................', '................'],
  rod: ['..............o.', '.............obo', '............oao.', '...........oao..', '..........oao...', '.........oao..w.', '........oao...w.', '.......oao....w.', '......oao.....w.', '.....ohho.....w.', '....ohho......w.', '...ogho......oxo', '..ohhgo......oyo', '.ohho.........o.', '.oho............', '..o.............'],
};

// ------------------------------------------------------------------ styles (injected once)
const CSS = `
#actFish { position: fixed; left: 50%; bottom: calc(10px + var(--sb, 0px)); transform: translateX(-50%); z-index: 24; width: min(470px, calc(100% - 24px)); padding: 8px 10px 10px; display: flex; flex-direction: column; gap: 7px; animation: afIn .18s ease-out; pointer-events: auto; touch-action: manipulation; }
@keyframes afIn { from { opacity: 0; margin-bottom: -14px; } }
#actFish .af-sub:empty { display: none; }
#actFish .af-top { display: flex; align-items: center; gap: 8px; font-weight: 900; font-size: 15px; color: var(--gold); text-shadow: 0 2px 0 rgba(0,0,0,.5); min-height: 22px; }
#actFish .af-top .af-t { flex: 1; min-width: 0; }
#actFish .af-hearts { letter-spacing: 2px; color: #ff6a6a; font-size: 16px; } #actFish .af-hearts .off { color: #4a4f66; }
#actFish .af-sub { font-size: 12px; color: var(--mute); font-weight: 700; min-height: 15px; }
#actFish .af-bar { position: relative; height: 30px; border-radius: 8px; border: 3px solid var(--line); background: linear-gradient(#173052, #0d1c33); overflow: hidden; box-shadow: inset 0 3px 0 rgba(0,0,0,.35); }
#actFish .af-zone { position: absolute; top: 0; bottom: 0; background: linear-gradient(#7fe37f, #3f9a3f); box-shadow: 0 0 10px #7fe37f; border-left: 2px solid #d8ffd0; border-right: 2px solid #d8ffd0; transition: left .18s ease-out; }
#actFish .af-needle { position: absolute; top: -3px; bottom: -3px; width: 6px; margin-left: -3px; background: #fff; border-radius: 3px; box-shadow: 0 0 6px #fff, 0 0 0 2px #10131f; }
#actFish .af-bar.hit { animation: afHit .25s; } #actFish .af-bar.miss { animation: afMiss .3s; }
@keyframes afHit { 50% { box-shadow: 0 0 16px 4px #7fe37f; } } @keyframes afMiss { 25% { transform: translateX(-6px); border-color: #ff6a6a; } 75% { transform: translateX(6px); border-color: #ff6a6a; } }
#actFish .af-prog { display: flex; gap: 5px; justify-content: center; min-height: 12px; } #actFish .af-prog i { width: 12px; height: 12px; border-radius: 50%; background: #2a3360; border: 2px solid var(--line); } #actFish .af-prog i.on { background: #7fe37f; box-shadow: 0 0 6px #7fe37f; }
#actFish .af-acts { display: flex; gap: 8px; } #actFish .af-main { flex: 1; min-height: 58px; font-size: 20px; font-weight: 900; } #actFish .af-stop { flex: none; min-height: 58px; min-width: 84px; }
#actFish .af-main.bite { animation: afBite .35s ease-in-out infinite; background: linear-gradient(#ffe07a, #dc9c22); color: #2a1a00; text-shadow: none; }
@keyframes afBite { 50% { transform: scale(1.05); filter: brightness(1.25); } }
#actFish .af-card { display: flex; gap: 10px; align-items: center; } #actFish .af-card canvas { width: 54px; height: 54px; image-rendering: pixelated; background: var(--line); border: 3px solid var(--rc, #2a3360); border-radius: 8px; padding: 3px; flex: none; }
#actFish .af-card .nm { font-size: 17px; font-weight: 900; color: var(--rc, var(--gold)); } #actFish .af-card .tags { display: flex; gap: 5px; flex-wrap: wrap; margin-top: 2px; }
.af-tag { font-size: 11px; font-weight: 900; padding: 1px 7px; border-radius: 9px; background: #2a3360; color: #fff; } .af-tag.new { background: #e24a4a; } .af-tag.rec { background: #c8922a; } .af-tag.day { background: #3f7428; }
body.fishing #touch, body.fishing #actionBar, body.fishing #skillbar, body.fishing #hotbar { opacity: .2; pointer-events: none !important; }
body.fishing #touch * { pointer-events: none !important; }
body.touch #actFish { left: auto; right: calc(8px + var(--sr, 0px)); transform: none; bottom: calc(6px + var(--sb, 0px)); width: min(400px, 49vw); padding: 6px 8px 8px; gap: 5px; } body.touch #actFish .af-top { font-size: 14px; } body.touch #actFish .af-sub { font-size: 11px; } body.touch #actFish .af-main, body.touch #actFish .af-stop { min-height: 54px; }
.pn-journal { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
.aj-tabs { justify-self: start; max-width: 100%; } .aj-tabs button { position: relative; white-space: nowrap; padding: 0 clamp(8px, 1.6vw, 16px); } .aj-tabs .dot { top: -4px; right: -4px; }
.aj-main { min-height: 0; display: grid; gap: 8px; grid-template-rows: minmax(0, 1fr); }
.aj-two { grid-template-columns: minmax(0, 1.25fr) minmax(200px, .85fr); }
.aj-sum { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; font-weight: 800; color: #ffe9a0; }
.col > .scroll.aj-grid:not(.cells), .aj-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(148px, 1fr)); gap: 7px; align-content: start; }
.stk { position: relative; display: flex; flex-direction: column; align-items: center; text-align: center; gap: 3px; padding: 8px 6px 7px; border-radius: 10px; background: rgba(6,8,20,.55); border: 2px solid #2a3360; }
.stk .disc { width: 62px; height: 62px; border-radius: 50%; display: grid; place-items: center; background: radial-gradient(circle at 35% 30%, #ffffff, var(--sc) 45%, color-mix(in srgb, var(--sc) 55%, #000)); border: 3px solid #fff; box-shadow: 0 3px 0 rgba(0,0,0,.45), 0 0 0 2px var(--line); transform: rotate(-6deg); }
.stk .disc canvas { width: 36px; height: 36px; image-rendering: pixelated; filter: drop-shadow(0 2px 0 rgba(0,0,0,.4)); }
.stk.locked .disc { background: #1b2240; border: 3px dashed #4a5486; box-shadow: none; transform: none; } .stk.locked .disc canvas { filter: grayscale(1) brightness(.85); opacity: .6; }
.stk.ready { border-color: var(--gold2); background: rgba(255,215,94,.1); } .stk.ready .disc { animation: stkWob 1.2s ease-in-out infinite; }
@keyframes stkWob { 50% { transform: rotate(6deg) scale(1.06); } }
.stk .nm { font-weight: 900; font-size: 13px; color: var(--gold); line-height: 1.15; } .stk.locked .nm { color: var(--mute); }
.stk .ds { font-size: 11px; color: #d9dff4; line-height: 1.25; min-height: 28px; }
.stk .pb { width: 100%; height: 8px; border-radius: 4px; background: #10142a; border: 1px solid var(--line); overflow: hidden; } .stk .pb i { display: block; height: 100%; background: linear-gradient(90deg, #4cc0ff, #7fe37f); }
.stk .pt { font-size: 11px; font-weight: 800; color: var(--mute); } .stk .ok { font-size: 12px; font-weight: 900; color: var(--good); }
.stk button { min-height: 38px; padding: 3px 12px; font-size: 13px; width: 100%; }
.aj-cat { grid-column: 1 / -1; font-size: 11px; font-weight: 900; letter-spacing: .08em; color: var(--sc); text-transform: uppercase; margin-top: 4px; }
.fz { display: flex; flex-direction: column; gap: 4px; } .fz .zh { font-size: 11px; font-weight: 900; letter-spacing: .06em; color: var(--mute); text-transform: uppercase; }
.fz .row { display: flex; flex-wrap: wrap; gap: 5px; }
.fcell { --cell: 50px; } .fcell .cell { width: 50px; height: 50px; } .fcell.unk canvas { filter: brightness(0) invert(.25); }
.rcp { display: grid; grid-template-columns: 46px minmax(0, 1fr) auto; gap: 4px 10px; align-items: center; }
.rcp > canvas { width: 42px; height: 42px; image-rendering: pixelated; background: var(--line); border: 2px solid #2a3360; border-radius: 6px; padding: 2px; grid-row: span 2; }
.rcp .nm { font-weight: 900; color: var(--gold); } .rcp .ings { grid-column: 2 / 4; display: flex; gap: 5px; flex-wrap: wrap; }
.ing { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 800; padding: 1px 6px 1px 2px; border-radius: 6px; background: #1b2240; border: 1px solid #2a3360; } .ing canvas { width: 20px; height: 20px; image-rendering: pixelated; } .ing.no { color: var(--bad); border-color: #6a2a2a; } .ing.yes { color: var(--good); }
.rcp button { min-height: 42px; min-width: 88px; }
.starrow { display: flex; gap: 10px; justify-content: center; font-size: 40px; line-height: 1; } .starrow i { font-style: normal; color: #3a4270; text-shadow: 0 3px 0 rgba(0,0,0,.5); } .starrow i.on { color: #ffe066; text-shadow: 0 0 12px #ffd75e, 0 3px 0 rgba(0,0,0,.5); }
@media (max-width: 720px) { .aj-two { grid-template-columns: minmax(0, 1fr) minmax(170px, .8fr); } .aj-grid { grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); } .stk .disc { width: 52px; height: 52px; } .stk .disc canvas { width: 30px; height: 30px; } }
`;

// ------------------------------------------------------------------ the runtime
const $ = (id) => document.getElementById(id);
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function add(p, ...kids) { for (const k of kids) if (k != null && k !== false) p.append(k); return p; }
function btn(text, cls, fn) { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; }
const YAW_OFF = -0.55; // turn a little so the bobber is not hidden behind the hero
const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
const STATE_TXT = { cast: 'Casting…', wait: 'Waiting for a bite…', bite: 'A BITE! Tap now!', reel: 'Reel it in!', caught: '', lost: '' };

export class Activities {
  // H: host from main.js — { P, world, scene, fx, UI, isTouch, toast, say, openMenu, closeModal, openUI, sfx, stinger, grant,
  //   gainXp, changed, zone, night, mode, modal, setModal, addNpc, npcs, partyNear, floatText, progress, trainingDone, nameSprite }
  constructor(H) {
    this.H = H; this.P = H.P; this.t = 0; this.scanT = 0; this.spot = null; this.slowT = 0; this.fish = null;
    this.pots = []; this.stars = []; this.starDay = null; this.npc = {}; this.marks = new Map(); this.homeKey = '';
    this.lastReady = -1; this.friendSaid = false;
    const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
    if (H.UI.addSprites) H.UI.addSprites(SPRITES);
    if (H.UI.addPanel) H.UI.addPanel('journal', (body, o) => this.renderJournal(body, o), (o) => (o.pot ? ['Cooking pot', o.where || ''] : ['Adventurer\'s Journal', `${this.P.name || ''}`]));
    this.buildFishUI();
    window.addEventListener('keydown', (e) => this.onKey(e), true);
    const bp = $('bPause'); if (bp && !bp.querySelector('.dot')) bp.append(el('i', 'dot'));
  }
  get rod() { return RODS[this.P.fish.rod] || null; }
  ctx() { return { shards: this.H.progress ? this.H.progress() : 0 }; }

  // ---------------------------------------------------------------- world pieces: Angler Gilly, cooking pots, stars
  build() {
    const H = this.H, w = H.world, c = w.city; fixActs(this.P);
    if (c) { // Angler Gilly stands on the outer bank of the moat, east of the south bridge, looking at the water
      const s = this.standSpot(Math.floor(c.cx) + 7, Math.floor(c.cz) + 84, 4);
      if (s) { const n = H.addNpc('angler', 'Angler Gilly', [s[0] + 0.5, s[1], s[2] + 0.5]); n.model.rotation.y = Math.PI; this.npc.angler = n; this.decorAngler(n.pos); }
    }
    const sp = w.npcSpots && w.npcSpots.v5;
    if (sp) { const s = this.standSpot(Math.floor(sp[0]) + 2, Math.floor(sp[2]), 3, sp[1]); if (s) this.addPot(s[0] + 0.5, s[1], s[2] + 0.5, 'Baker Suli\'s bakery', true); }
    this.homePot();
  }
  // a free standing cell near (x, z): solid ground under two air blocks; y0 = the expected floor height
  standSpot(x, z, r, y0) {
    const w = this.H.world;
    for (let d = 0; d <= r; d++) for (let dx = -d; dx <= d; dx++) for (let dz = -d; dz <= d; dz++) {
      if (Math.max(Math.abs(dx), Math.abs(dz)) !== d) continue;
      const gx = x + dx, gz = z + dz, y = y0 != null ? Math.floor(y0) : w.groundBelow(gx, 60, gz);
      if (w.solid(gx, y - 1, gz) && !w.solid(gx, y, gz) && !w.solid(gx, y + 1, gz) && w.get(gx, y, gz) !== B.WATER) return [gx, y, gz];
    }
    return null;
  }
  decorAngler(p) { // a bucket of fish and a little rod rack beside Gilly
    const g = new THREE.Group(), m = (col) => new THREE.MeshLambertMaterial({ color: col });
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.34, 10), m(0x8a6a4a)); bucket.position.set(0.8, 0.17, 0.4); g.add(bucket);
    const water = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.02, 10), m(0x3c8ad8)); water.position.set(0.8, 0.31, 0.4); g.add(water);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 0.1), m(0xf2c230)); tail.position.set(0.82, 0.38, 0.4); tail.rotation.z = 0.4; g.add(tail);
    for (let i = 0; i < 2; i++) { const r = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.05), m(i ? 0x9aa4b0 : 0xc89858)); r.position.set(-0.8 - i * 0.22, 0.85, 0.3); r.rotation.z = 0.12; g.add(r); }
    g.position.set(p.x, p.y, p.z); g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }); this.H.scene.add(g);
  }
  addPot(x, y, z, where, bakery) {
    const g = new THREE.Group(), m = (col, e) => (e ? new THREE.MeshBasicMaterial({ color: col }) : new THREE.MeshLambertMaterial({ color: col }));
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.32, 0.5, 12), m(0x2a2d3a)); pot.position.y = 0.55; g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.05, 6, 16), m(0x4a4f66)); rim.rotation.x = Math.PI / 2; rim.position.y = 0.8; g.add(rim);
    const soup = new THREE.Mesh(new THREE.CircleGeometry(0.38, 14), m(0xf0a040, true)); soup.rotation.x = -Math.PI / 2; soup.position.y = 0.76; g.add(soup);
    for (let i = 0; i < 3; i++) { const a = i / 3 * Math.PI * 2, leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.34, 0.07), m(0x1a1c26)); leg.position.set(Math.cos(a) * 0.3, 0.17, Math.sin(a) * 0.3); g.add(leg); }
    const fire = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.3, 6), m(0xff7a2c, true)); fire.position.y = 0.2; g.add(fire);
    const steam = []; for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.12), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, depthWrite: false })); g.add(s); steam.push(s); }
    g.position.set(x, y, z); g.traverse((o) => { if (o.isMesh && !o.material.transparent) o.castShadow = true; }); this.H.scene.add(g);
    const p = { x, y, z, where, g, fire, steam, bakery }; this.pots.push(p); return p;
  }
  homePot() {
    const H = this.H, hm = H.world.homes && H.world.homes[this.P.hero], key = hm ? this.P.hero : '';
    if (key === this.homeKey) return; this.homeKey = key;
    const old = this.pots.findIndex((p) => p.home); if (old >= 0) { H.scene.remove(this.pots[old].g); this.pots.splice(old, 1); }
    if (!hm || !hm.bed || !hm.door) return;
    // halfway between the bed and the door, on the floor of the cottage
    const s = this.standSpot(Math.floor((hm.bed[0] + hm.door[0]) / 2), Math.floor((hm.bed[2] + hm.door[2]) / 2), 2, hm.bed[1]);
    if (s) { const p = this.addPot(s[0] + 0.5, s[1], s[2] + 0.5, 'your home', false); p.home = true; p.g.scale.setScalar(0.8); }
  }
  // ---------------------------------------------------------------- Star Hunt
  starSpots(day) {
    const w = this.H.world, c = w.city; if (!c) return [];
    const gy = c.gates[0].y, r = seeded(day * 9301 + 49297), out = [];
    for (let k = 0; k < 600 && out.length < 5; k++) {
      const a = r() * Math.PI * 2, d = 20 + r() * 42, x = Math.floor(c.cx + Math.cos(a) * d), z = Math.floor(c.cz + Math.sin(a) * d);
      if (w.groundBelow(x, 90, z) !== gy || w.solid(x, gy, z) || w.solid(x, gy + 1, z) || w.get(x, gy - 1, z) === B.WATER || w.get(x, gy - 1, z) === B.SOIL) continue;
      if (out.some((o) => Math.hypot(o[0] - x, o[2] - z) < 18)) continue;
      out.push([x + 0.5, gy, z + 0.5]);
    }
    return out;
  }
  buildStars() {
    const H = this.H, day = realDay(), S = this.P.stars;
    if (S.day !== day) { S.day = day; S.got = []; }
    if (this.starDay === day && this.starHero === this.P.hero) return;
    for (const s of this.stars) H.scene.remove(s.g);
    this.stars = []; this.starDay = day; this.starHero = this.P.hero;
    if (!this.glowTex) {
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 2, 32, 32, 32);
      gr.addColorStop(0, 'rgba(255,248,200,1)'); gr.addColorStop(0.35, 'rgba(255,215,94,.55)'); gr.addColorStop(1, 'rgba(255,215,94,0)'); g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      this.glowTex = new THREE.CanvasTexture(cv);
    }
    this.starSpots(day).forEach((p, i) => {
      const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ color: 0xffd75e });
      const a = new THREE.Mesh(new THREE.OctahedronGeometry(0.32), mat); a.scale.set(1, 1.25, 0.35); g.add(a);
      const b = a.clone(); b.rotation.z = Math.PI / 4; g.add(b);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); glow.scale.set(1.8, 1.8, 1); g.add(glow);
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 16, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
      beam.position.y = 8; g.add(beam);
      g.position.set(p[0], p[1] + 1, p[2]); H.scene.add(g);
      this.stars.push({ i, g, x: p[0], y: p[1], z: p[2], spin: a, spin2: b });
    });
  }
  starsLeft() { const S = this.P.stars; return this.stars.filter((s) => !S.got.includes(s.i)); }
  updateStars(dt) {
    const P = this.P, H = this.H, S = P.stars;
    if (this.starDay !== realDay() || this.starHero !== P.hero || (S.day !== realDay())) this.buildStars();
    for (const s of this.stars) {
      const on = !S.got.includes(s.i); s.g.visible = on; if (!on) continue;
      s.g.position.y = s.y + 1 + Math.sin(this.t * 2 + s.i) * 0.18; s.spin.rotation.y += dt * 1.6; s.spin2.rotation.y += dt * 1.6;
      if (H.modal() || P.down) continue;
      if (Math.hypot(P.pos.x - s.x, P.pos.z - s.z) < 1.4 && Math.abs(P.pos.y - s.y) < 2.5) this.pickStar(s);
    }
  }
  pickStar(s) {
    const P = this.P, H = this.H, S = P.stars; if (S.got.includes(s.i)) return;
    S.got.push(s.i); S.total++;
    const n = S.got.length, coins = 8 + 2 * P.level; P.coins += coins;
    H.fx.burst(s.g.position, 0xffe066, 18, 4); H.fx.ring(s.x, s.y + 0.1, s.z, 2.4, 0xffd75e); H.sfx('coin');
    H.floatText(s.g.position, `★ ${n}/5  +${coins}`, '#ffe066', true);
    if (n === 1) H.UI.tip('stars');
    if (n >= 5) {
      S.hunts++;
      const L = P.level, pick = [['bait_glow*3'], ['seed_starfruit*2'], [D.brewId('lucky', L)], [D.brewId('scholar', L)], ['pet_treat*3'], [D.brewId('swift', L) + '*2']];
      const items = pick[(realDay() + S.hunts) % pick.length];
      H.stinger('chest'); H.fx.pillar(P.pos.x, P.pos.y, P.pos.z, 1.2, 0xffe066, 20);
      H.grant({ coins: 40 + 5 * L, xp: Math.round(xpN(L) * 0.15), items }, 'Star Hunt complete! You found the Star Jar.', '#ffe066');
    } else H.toast(`Lucky star ${n} of 5! ${5 - n} more hidden in the city.`, '#ffe066');
    H.changed('bag');
  }
  starHint() {
    const P = this.P, left = this.starsLeft();
    if (!left.length) return 'You found all my stars today! Come back tomorrow: I will hide new ones.';
    let best = left[0], bd = 1e9; for (const s of left) { const d = Math.hypot(s.x - P.pos.x, s.z - P.pos.z); if (d < bd) { bd = d; best = s; } }
    const a = Math.atan2(best.z - P.pos.z, best.x - P.pos.x), dir = DIRS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
    const far = bd < 12 ? 'really close — look around you!' : bd < 30 ? 'not far away.' : 'quite far away.';
    return `The nearest star is to the ${dir}, ${far} Stars glow, and a soft light rises above them.`;
  }

  // ---------------------------------------------------------------- fishing: finding water
  fluidAt(x, y, z) {
    const b = this.H.world.get(x, y, z);
    if (b === B.WATER) return 'water';
    if (b === B.ICE || b === B.PACKED_ICE) return 'ice';
    if (b === B.LAVA) return 'lava';
    return null;
  }
  scanWater() {
    const P = this.P, w = this.H.world, fx = Math.floor(P.pos.x), fz = Math.floor(P.pos.z), fy = Math.floor(P.pos.y + 0.05);
    if (P.inFluid || !P.onGround) return null;
    const fwx = -Math.sin(P.yaw), fwz = -Math.cos(P.yaw); let best = null, bs = 1e9;
    for (let dx = -6; dx <= 6; dx++) for (let dz = -6; dz <= 6; dz++) {
      const d = Math.hypot(dx, dz); if (d < 1.4 || d > 6.2) continue;
      const x = fx + dx, z = fz + dz;
      for (let y = fy + 1; y >= fy - 6; y--) {
        const b = w.get(x, y, z); if (b === B.AIR) continue;
        const f = this.fluidAt(x, y, z);
        if (f && w.get(x, y + 1, z) === B.AIR) { const sc = d - 2.2 * ((dx * fwx + dz * fwz) / d) + (f === 'ice' ? 0.5 : 0); if (sc < bs) { bs = sc; best = { x: x + 0.5, y: y + 1, z: z + 0.5, fluid: f } } }
        break;
      }
    }
    return best;
  }
  // ---------------------------------------------------------------- per frame
  update(dt) {
    const H = this.H, P = this.P; this.t += dt;
    if (H.mode() !== 'play') { if (this.fish) this.endFish(true); return; }
    this.slowT -= dt;
    if (this.slowT <= 0) {
      this.slowT = 1; fixActs(P); this.homePot(); this.updateMarks();
      const c = this.ctx(), ready = STICKERS.filter((s) => stickerReady(P, s, c));
      const fresh = ready.filter((s) => !P.journal.seen[s.id]);
      if (fresh.length && H.trainingDone() && !H.modal()) {
        for (const s of fresh) P.journal.seen[s.id] = 1;
        H.toast(fresh.length === 1 ? `New sticker: ${fresh[0].name}! Open the Journal to collect it.` : `${fresh.length} new stickers! Open the Journal to collect them.`, '#ffd75e');
        H.sfx('equip'); H.UI.tip('journal');
      }
      const bp = $('bPause'), dot = bp && bp.querySelector('.dot'); if (dot) dot.classList.toggle('on', ready.length > 0 && H.trainingDone());
      this.lastReady = ready.length;
    }
    this.updateStars(dt);
    for (const p of this.pots) { p.fire.scale.y = 0.8 + Math.sin(this.t * 13 + p.x) * 0.25; p.steam.forEach((s, i) => { const k = (this.t * 0.6 + i / 3) % 1; s.position.set(Math.sin(this.t + i * 2) * 0.12, 0.85 + k * 1.1, Math.cos(this.t * 1.3 + i) * 0.12); s.material.opacity = 0.45 * (1 - k); s.scale.setScalar(0.6 + k * 1.2); }); }
    this.scanT -= dt;
    if (this.scanT <= 0 && !this.fish) {
      this.scanT = 0.25; this.spot = P.fish.rod > 0 && !H.modal() ? this.scanWater() : null;
      if (!P.fish.rod && H.trainingDone() && !H.modal() && (P.tips || {}).fishhint !== 1) { const sw = this.scanWater(); if (sw && sw.fluid === 'water') H.UI.tip('fishhint'); }
    }
    if (this.fish) this.updateFish(dt);
  }
  updateMarks() { // "!" over Gilly / Suli / Pip when they have something new for you (only when no quest mark is shown)
    const P = this.P, want = {
      angler: !P.fish.rod ? '!' : (P.fish.daily && P.fish.daily.day === realDay() && !P.fish.daily.done && R.countItem(P, P.fish.daily.id) > 0) ? '?' : '',
      v5: !P.cook.total && P.fish.rod ? '!' : '',
      v2: P.stars.got.length < 5 && this.H.trainingDone() ? '★' : '',
    };
    for (const n of this.H.npcs) {
      if (!(n.key in want)) continue;
      const k = n.markKey ? '' : want[n.key], cur = this.marks.get(n);
      if (cur && cur.k === k) continue;
      if (cur) n.model.remove(cur.s); this.marks.delete(n);
      if (k) { const s = this.H.nameSprite(k, k === '?' ? '#7dff8a' : k === '★' ? '#ffe066' : '#ffd75e'); s.position.y = 3.0; s.scale.multiplyScalar(1.7); n.model.add(s); this.marks.set(n, { k, s }); }
    }
  }
  // ---------------------------------------------------------------- interact (main.js interactables)
  interact(add) {
    const P = this.P, H = this.H;
    for (const p of this.pots) add(p.x, p.y, p.z, 2.4, 'Cook at the pot', 'COOK', () => this.openPot(p));
    const s = this.spot;
    if (s && P.fish.rod > 0 && !H.modal()) {
      const lava = s.fluid === 'lava', okLava = !lava || this.rod.lava;
      add(s.x, P.pos.y, s.z, 6.5, lava ? (okLava ? 'Fish in the lava' : 'Lava! Only the Ember Rod can fish here') : s.fluid === 'ice' ? 'Fish through the ice' : 'Go fishing', 'FISH', () => (okLava ? this.startFish(s) : (H.toast('Your line would burn up! Angler Gilly sells the fireproof Ember Rod.', '#ffb070'), H.sfx('error'))));
    }
  }
  openPot(p) { this.H.openUI('journal', { tab: 'cook', pot: true, where: p.where }); this.H.UI.tip('cook'); }
  menuItems() {
    const P = this.P, c = this.ctx(), ready = STICKERS.filter((s) => stickerReady(P, s, c)).length;
    return [{ label: 'Adventurer\'s Journal', desc: ready ? `${ready} sticker${ready > 1 ? 's' : ''} ready to collect!` : `${Object.keys(P.journal.got).length}/${STICKERS.length} stickers · ${speciesCount(P)} kinds of fish · ${Object.keys(P.cook.made).length} recipes`, btn: ready ? 'Collect' : 'Open', cls: ready ? 'gold' : '', fn: () => this.H.openUI('journal', { tab: 'stickers' }) }];
  }
  onKey(e) {
    const H = this.H;
    if (this.fish) {
      if (e.target && e.target.tagName === 'INPUT') return;
      if (['Space', 'KeyE', 'Enter', 'NumpadEnter'].includes(e.code)) { if (!e.repeat) this.mainPress(); }
      else if (e.code === 'Escape' || e.code === 'KeyQ') this.endFish();
      else return;
      e.preventDefault(); e.stopImmediatePropagation(); return;
    }
    if (e.code === 'KeyL' && !e.repeat && H.mode() === 'play' && !H.modal() && !(e.target && e.target.tagName === 'INPUT')) { e.preventDefault(); e.stopImmediatePropagation(); H.openUI('journal', { tab: 'stickers' }); }
  }

  // ---------------------------------------------------------------- NPCs (main.js talk() calls this before the generic lines)
  talk(n) {
    const k = n.key;
    if (k === 'angler') { this.talkAngler(n); return true; }
    if (k === 'v5') { this.talkBaker(n); return true; }
    if (k === 'v2' && this.H.trainingDone()) { this.talkPip(n); return true; }
    return false;
  }
  talkAngler(n) {
    const H = this.H, P = this.P; fixActs(P);
    if (!P.fish.rod) {
      H.say(n.name, ['Shh! You\'ll scare the fish! …Oh, hello, young hero.', 'Monsters, monsters, monsters. Everyone needs a rest sometimes! Have you ever been fishing?', 'Here: my old Willow Rod, and a jar of wiggly worms. Stand by any water, face it and use FISH.',
        'When the bobber splashes, tap quickly! Then tap REEL while the marker is in the green zone. Every dimension has its own fish to find. Bring me the Catch of the Day and I will pay you well!'], () => {
        P.fish.rod = 1; R.addItem(P, 'bait_worm', 8); H.sfx('level'); H.stinger('quest'); H.toast('You got the Willow Rod and 8 Wiggly Worms! Stand by water and use FISH.', '#9fe0ff'); H.UI.tip('fish'); H.changed('bag');
      });
      return;
    }
    const day = realDay(), F = P.fish;
    if (!F.daily || F.daily.day !== day) { const f = dailyFish(P, day); F.daily = { day, id: f.id, done: 0 }; }
    const want = FISH_BY_ID[F.daily.id], have2 = R.countItem(P, want.id), pay = { coins: want.price * 4 + 20, xp: want.xp * 3, items: ['bait_glow*2'] };
    const items = [
      { label: `Catch of the Day: ${want.name}`, desc: F.daily.done ? 'Done for today, thank you! A new one tomorrow.' : `${want.note} (${zoneName(want.zones[0])}). Reward: ${pay.coins} coins, ${pay.xp} XP, 2 Glow Bait. You have ${have2}.`,
        btn: F.daily.done ? 'Done' : 'Give', cls: !F.daily.done && have2 ? 'gold' : '', enabled: !F.daily.done && have2 > 0,
        fn: () => { if (!R.removeItem(P, want.id, 1)) return; F.daily.done = 1; F.dailyDone++; H.closeModal(); H.stinger('quest'); H.sfx('coin'); H.grant(pay, `Catch of the Day! Gilly is delighted with your ${want.name}.`); H.changed('bag'); } },
      { label: 'Wiggly Worms ×5', desc: 'Bait: fish bite sooner. 15 coins.', btn: 'Buy', enabled: P.coins >= 15, fn: () => this.buyBait('bait_worm', 5, 15, n) },
      { label: 'Glow Bait ×3', desc: 'Shiny bait: rare and legendary fish bite much more often. 60 coins.', btn: 'Buy', enabled: P.coins >= 60, fn: () => this.buyBait('bait_glow', 3, 60, n) },
    ];
    for (let i = F.rod + 1; i < RODS.length; i++) {
      const r = RODS[i], sp = speciesCount(P), lack = P.level < r.lvl ? `Needs level ${r.lvl}.` : r.species && sp < r.species ? `Needs ${r.species} kinds of fish in your Fish Book (you have ${sp}).` : P.coins < r.price ? `Costs ${r.price} coins (you have ${P.coins}).` : '';
      items.push({ label: `${r.name} — ${r.price} coins`, desc: r.desc + (lack ? ' ' + lack : ''), btn: 'Buy', cls: lack ? '' : 'gold', enabled: !lack, fn: () => { P.coins -= r.price; F.rod = i; H.sfx('level'); H.stinger('quest'); H.toast(`New rod: ${r.name}!`, '#9fe0ff'); H.changed('bag'); this.talkAngler(n); } });
      break; // one upgrade at a time
    }
    items.push({ label: 'Fish Book', desc: `${speciesCount(P)} of ${FISH.length} kinds of fish caught · ${F.total} fish in all`, btn: 'Open', fn: () => H.openUI('journal', { tab: 'fish' }) });
    items.push({ label: 'Fishing tips', btn: 'Listen', cls: 'alt', fn: () => { H.closeModal(); H.say(n.name, ['Some fish only bite in the daytime, some only at night. Look at the Fish Book for hints.', 'In the Frost you can fish right through the ice. In the volcano… only with my Ember Rod!', 'Glow Bait brings the rare ones. And fishing next to a friend makes the fish bite faster. Fish love company.']); } });
    H.openMenu(`${n.name} — ${this.rod ? this.rod.name : ''}`, items, `You have ${P.coins} coins, ${R.countItem(P, 'bait_worm')} worms and ${R.countItem(P, 'bait_glow')} glow bait.`);
  }
  buyBait(id, n, cost, npc) {
    const P = this.P, H = this.H; if (P.coins < cost) { H.sfx('error'); return; }
    if (R.addItem(P, id, n)) { H.toast('Your bag is full.', '#ffb0a0'); H.sfx('error'); return; }
    P.coins -= cost; H.sfx('coin'); H.changed('bag'); this.talkAngler(npc);
  }
  talkBaker(n) {
    const H = this.H, P = this.P, pot = this.pots.find((p) => p.bakery);
    H.openMenu(n.name, [
      { label: 'Cook something', desc: 'Use the big pot: meals from fish and farm crops heal you and give buffs.', btn: 'Cook', cls: 'gold', fn: () => { H.closeModal(); if (pot) this.openPot(pot); } },
      { label: 'Cookbook', desc: `${Object.keys(P.cook.made).length} of ${RECIPES.length} recipes cooked`, btn: 'Read', fn: () => H.openUI('journal', { tab: 'cook' }) },
      { label: 'Chat', btn: 'Listen', cls: 'alt', fn: () => { H.closeModal(); H.say(n.name, [...(D.VILLAGERS.v5 || []), 'Fish from Angler Gilly\'s moat and carrots from Farmer Tobin\'s field make a lovely stew. There is a pot in your own cottage too!']); } },
    ], 'Baker Suli\'s bakery: something always smells good here.');
  }
  talkPip(n) {
    const H = this.H, P = this.P; this.buildStars();
    const got = P.stars.got.length;
    const lines = got >= 5 ? ['You found ALL my lucky stars today! You\'re the best star finder ever!', 'I\'ll hide new ones tomorrow. Promise!']
      : got === 0 ? ['Psst! I hid five lucky stars all around the city. They glow, and a soft light rises over each one!', 'Find all five and you get my Star Jar! Your friends can look for the same stars.', this.starHint()]
      : [`You found ${got} of my 5 stars! Keep going!`, this.starHint()];
    H.say(n.name, lines);
  }

  // ---------------------------------------------------------------- fishing: the reel game
  buildFishUI() {
    const root = el('div', 'frame hidden'); root.id = 'actFish';
    const top = el('div', 'af-top'), title = el('span', 'af-t'), hearts = el('span', 'af-hearts');
    const sub = el('div', 'af-sub'), bar = el('div', 'af-bar'), zone = el('i', 'af-zone'), needle = el('i', 'af-needle'), prog = el('div', 'af-prog'), card = el('div', 'af-card');
    const main = btn('REEL!', 'af-main'), stop = btn('Stop', 'plain af-stop');
    add(bar, zone, needle); add(top, title, hearts);
    add(root, top, sub, bar, prog, card, add(el('div', 'af-acts'), main, stop));
    main.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.mainPress(); });
    stop.addEventListener('click', (e) => { e.stopPropagation(); this.endFish(); });
    for (const ev of ['pointerdown', 'touchstart', 'mousedown', 'click']) root.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    document.body.append(root);
    this.ui = { root, title, hearts, sub, bar, zone, needle, prog, card, main, stop };
  }
  startFish(spot) {
    const H = this.H, P = this.P; if (this.fish || H.modal() || P.down) return;
    if (P.riding && H.dismount) H.dismount();
    const hd = Math.hypot(spot.x - P.pos.x, spot.z - P.pos.z);
    P.yaw = Math.atan2(-(spot.x - P.pos.x), -(spot.z - P.pos.z)) + YAW_OFF; P.pitch = clamp(-Math.atan2(P.pos.y + 1.7 - spot.y, hd) * 0.75, -0.8, -0.12); P.vel.set(0, P.vel.y, 0);
    H.setModal('fish'); document.body.classList.add('fishing');
    this.fish = { spot, state: 'cast', t: 0, at: P.pos.clone(), hp: P.hp, hearts: 3, hits: 0, f: null, size: 0, zc: 0.5, needle: 0, catches: 0 };
    this.makeGear(); this.cast(); this.ui.root.classList.remove('hidden'); H.UI.tip('fish');
  }
  makeGear() {
    if (this.gear) return;
    const m = (c) => new THREE.MeshLambertMaterial({ color: c }), rod = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.7, 0.05), m([0xc89858, 0xc89858, 0x9aa4b0, 0xff7a2c, 0xfff6c0][this.P.fish.rod] || 0xc89858)); pole.position.y = 0.85; rod.add(pole);
    const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.06, 8), m(0x4a4f66)); reel.rotation.z = Math.PI / 2; reel.position.set(0.05, 0.25, 0); rod.add(reel);
    const tip = new THREE.Object3D(); tip.position.y = 1.7; rod.add(tip);
    rod.position.set(-0.32, 0.95, 0.25); rod.rotation.x = 0.85;
    const bob = new THREE.Group(), b1 = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), new THREE.MeshBasicMaterial({ color: 0xff3a3a })), b2 = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    b2.position.y = 0.16; const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.03, 4, 18), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 })); ring.rotation.x = Math.PI / 2; bob.add(b1, b2, ring); bob.scale.setScalar(1.5);
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(10 * 3), 3));
    const line = new THREE.Line(lg, new THREE.LineBasicMaterial({ color: 0xf4f4f4, transparent: true, opacity: 0.8 })); line.frustumCulled = false;
    this.gear = { rod, tip, bob, line, host: null };
    this.H.scene.add(bob, line);
  }
  dropGear() {
    const g = this.gear; if (!g) return; this.gear = null;
    if (g.rod.parent) g.rod.parent.remove(g.rod); this.H.scene.remove(g.bob, g.line);
    const w = this.P.model && this.P.model.userData.parts && this.P.model.userData.parts.weapon; if (w) w.visible = true;
  }
  cast() {
    const f = this.fish, P = this.P;
    f.state = 'cast'; f.t = 0; f.hits = 0; f.hearts = 3; f.f = null; f.junk = null;
    const bait = R.countItem(P, 'bait_glow') ? 'glow' : R.countItem(P, 'bait_worm') ? 'worm' : 'none';
    f.bait = bait;
    const friends = this.H.partyNear(P.pos.x, P.pos.z, 14) > 1;
    if (friends && !this.friendSaid) { this.friendSaid = true; this.H.toast('Fishing with friends: the fish bite faster!', '#9fe0ff'); }
    f.wait = (2.4 + Math.random() * 3.8) * (bait === 'none' ? 1.35 : bait === 'glow' ? 0.8 : 0.9) * (friends ? 0.8 : 1);
    this.H.sfx('roll'); this.render();
  }
  mainPress() {
    const f = this.fish; if (!f) return;
    if (f.state === 'wait' || f.state === 'cast') { this.ui.sub.textContent = 'Not yet… wait for the splash!'; return; }
    if (f.state === 'bite') return this.hook();
    if (f.state === 'reel') return this.reelTap();
    if (f.state === 'caught' || f.state === 'lost') { this.cast(); }
  }
  hook() {
    const f = this.fish, P = this.P, z = this.H.zone(), fluid = f.spot.fluid === 'ice' ? 'water' : f.spot.fluid;
    // the bait goes now, whatever happens next
    if (f.bait !== 'none') R.removeItem(P, f.bait === 'glow' ? 'bait_glow' : 'bait_worm', 1);
    const res = rollCatch(fishPool(z, fluid, this.H.night(), P.fish.rod), f.bait, Math.random, fluid);
    if (!res) { f.state = 'lost'; f.msg = fluid === 'lava' ? 'Nothing lives in this lava…' : 'Only tiny tiddlers here. Try water in another place!'; this.render(); return; }
    if (res.junk) { this.landJunk(res.junk); return; }
    f.f = res.fish; f.state = 'reel'; f.t = 0; f.hits = 0; f.need = NEED[f.f.rarity];
    f.w = ZONE_W[f.f.rarity] + (this.rod ? this.rod.zone : 0) + (this.H.isTouch ? 0.03 : 0); f.period = PERIOD[f.f.rarity];
    f.zc = 0.25 + Math.random() * 0.5; this.H.sfx('weak'); this.render();
  }
  reelTap() {
    const f = this.fish, u = f.needle, ui = this.ui;
    const hit = Math.abs(u - f.zc) <= f.w / 2 + 0.012;
    ui.bar.classList.remove('hit', 'miss'); void ui.bar.offsetWidth; ui.bar.classList.add(hit ? 'hit' : 'miss');
    if (hit) {
      f.hits++; this.H.sfx('coin'); this.splash(0.6);
      if (f.hits >= f.need) return this.land();
      let c = 0.5; for (let i = 0; i < 20; i++) { c = f.w / 2 + Math.random() * (1 - f.w); if (Math.abs(c - u) >= 0.25) break; } f.zc = c;
      f.period *= 0.93;
    } else {
      f.hearts--; this.H.sfx('error');
      if (f.hearts <= 0) { f.state = 'lost'; f.msg = `Snap! The ${RARITY_NAME[f.f.rarity].toLowerCase()} fish broke the line and swam away.`; this.splash(1); }
    }
    this.render();
  }
  splash(k) { const b = this.gear && this.gear.bob; if (!b) return; this.H.fx.burst(b.position, 0xbfe8ff, Math.round(6 + 8 * k), 2 + 2 * k); this.H.fx.ring(b.position.x, b.position.y, b.position.z, 1 + k, 0xbfe8ff); }
  land() {
    const f = this.fish, P = this.P, H = this.H, F = P.fish, fish = f.f, size = fishSize(fish), first = !F.caught[fish.id], rec = !first && size > (F.best[fish.id] || 0);
    F.caught[fish.id] = (F.caught[fish.id] || 0) + 1; F.total++; if (!F.best[fish.id] || size > F.best[fish.id]) F.best[fish.id] = size;
    const left = R.addItem(P, fish.id, 1), stash = left ? R.addItem(P, fish.id, 1, 0, P.stash) === 0 : false;
    const xp = fish.xp * (first ? 3 : 1); H.gainXp(xp);
    f.state = 'caught'; f.size = size; f.first = first; f.rec = rec; f.daily = F.daily && F.daily.day === realDay() && F.daily.id === fish.id && !F.daily.done; f.xp = xp;
    f.msg = left ? (stash ? 'Your bag is full: it went to your storage chest.' : 'Your bag and storage are full: you let it go.') : '';
    this.splash(1.4); H.fx.loot(f.spot && this.gear ? this.gear.bob.position : P.pos, Math.min(3, fish.rarity + 1));
    if (fish.rarity >= 2 || first) H.stinger(fish.rarity >= 3 ? 'shard' : 'chest'); else H.sfx('level');
    if (fish.rarity >= 3) H.toast(`LEGENDARY! You caught ${fish.name}!`, '#ffb347');
    H.changed('bag'); this.render();
  }
  landJunk(kind) {
    const f = this.fish, P = this.P, H = this.H;
    if (kind === 'boot') { P.fish.boots++; if (R.addItem(P, 'junk_boot', 1)) R.addItem(P, 'junk_boot', 1, 0, P.stash); f.junk = { id: 'junk_boot', name: 'Old Boot', txt: 'Well… it\'s a boot. At least it\'s not a monster!' }; H.sfx('error'); }
    else { const c = 20 + 4 * lvlOf(this.H.zone()); P.fish.pouches++; P.coins += c; f.junk = { id: 'coin', name: 'Soggy Coin Pouch', txt: `Someone dropped their coins! +${c} coins.` }; H.sfx('coin'); }
    f.state = 'caught'; f.f = null; this.splash(0.8); H.changed('bag'); this.render();
  }
  endFish(silent) {
    const f = this.fish; if (!f) return; this.fish = null;
    this.dropGear(); this.ui.root.classList.add('hidden'); document.body.classList.remove('fishing');
    if (this.H.modal() === 'fish') this.H.setModal(null);
    this.P.safeT = Math.max(this.P.safeT || 0, 0.4);
    if (!silent) this.H.sfx('ui');
  }
  updateFish(dt) {
    const f = this.fish, P = this.P, H = this.H, g = this.gear; f.t += dt;
    if (P.down || P.hp < f.hp - 0.5 || P.pos.distanceTo(f.at) > 1.5 || H.modal() !== 'fish') { if (P.hp < f.hp - 0.5 && !P.down) H.toast('Ouch! You dropped your rod.', '#ffb0a0'); return this.endFish(true); }
    f.hp = Math.max(f.hp, P.hp);
    // the rod in the hero's hands, the bobber and the line
    const M = P.model;
    if (g && M && g.rod.parent !== M) { M.add(g.rod); }
    const wpn = M && M.userData.parts && M.userData.parts.weapon; if (wpn) wpn.visible = false;
    const s = f.spot, bob = g.bob, tipW = new THREE.Vector3(); g.tip.getWorldPosition(tipW);
    if (f.state === 'cast') {
      const k = Math.min(1, f.t / 0.7); bob.position.set(tipW.x + (s.x - tipW.x) * k, tipW.y + (s.y - tipW.y) * k + Math.sin(k * Math.PI) * 2, tipW.z + (s.z - tipW.z) * k);
      if (k >= 1) { f.state = 'wait'; f.t = 0; this.splash(0.3); this.render(); }
    } else {
      let dip = 0, ox = 0, oz = 0;
      if (f.state === 'wait') { dip = Math.sin(f.t * 3) * 0.04; if (f.t > f.wait - 0.9) dip -= Math.abs(Math.sin(f.t * 22)) * 0.06; if (f.t >= f.wait) { f.state = 'bite'; f.t = 0; f.win = H.isTouch ? 1.5 : 1.3; this.splash(0.9); H.sfx('jump'); H.floatText(bob.position, '!', '#ffe066', true); this.render(); } }
      else if (f.state === 'bite') { dip = -0.1 + Math.sin(f.t * 30) * 0.06; if (f.t > f.win) { f.state = 'lost'; f.msg = 'Too slow: the fish nibbled and swam off. Tap as soon as it splashes!'; this.render(); } }
      else if (f.state === 'reel') { dip = -0.05; ox = Math.sin(f.t * 2.3) * 0.5; oz = Math.cos(f.t * 1.7) * 0.5; }
      else if (f.state === 'caught' || f.state === 'lost') { dip = 0.04 * Math.sin(f.t * 2); }
      bob.position.set(s.x + ox, s.y + 0.06 + dip, s.z + oz);
      if (f.state === 'reel' && Math.random() < dt * 4) H.fx.burst(bob.position, 0xbfe8ff, 2, 1.2);
    }
    // the line sags between the rod tip and the bobber
    const pa = g.line.geometry.attributes.position, n = pa.count, taut = f.state === 'reel' || f.state === 'bite' ? 0.15 : 0.8;
    for (let i = 0; i < n; i++) { const k = i / (n - 1); pa.setXYZ(i, tipW.x + (bob.position.x - tipW.x) * k, tipW.y + (bob.position.y - tipW.y) * k - Math.sin(k * Math.PI) * taut, tipW.z + (bob.position.z - tipW.z) * k); }
    pa.needsUpdate = true;
    if (f.state === 'reel') { f.needle = 0.5 - 0.5 * Math.cos(f.t / f.period * Math.PI * 2); this.ui.needle.style.left = (f.needle * 100).toFixed(1) + '%'; }
  }
  render() {
    const f = this.fish, ui = this.ui; if (!f) return;
    const reel = f.state === 'reel', done = f.state === 'caught' || f.state === 'lost';
    ui.title.textContent = f.state === 'caught' ? (f.junk ? 'Caught… something!' : 'Caught!') : f.state === 'lost' ? 'It got away…' : STATE_TXT[f.state];
    ui.hearts.textContent = ''; if (reel) for (let i = 0; i < 3; i++) ui.hearts.append(el('span', i < f.hearts ? '' : 'off', '♥'));
    const bait = f.bait === 'glow' ? 'Glow Bait' : f.bait === 'worm' ? 'Wiggly Worms' : 'no bait';
    ui.sub.textContent = reel ? `A ${RARITY_NAME[f.f.rarity].toLowerCase()} fish is pulling! Tap when the white marker is in the green.` : done ? (f.msg || '') : f.state === 'bite' ? 'Tap the button!' : `Using ${bait}${f.spot.fluid === 'ice' ? ' through a hole in the ice' : f.spot.fluid === 'lava' ? ' in the lava' : ''}.`;
    ui.bar.classList.toggle('hidden', !reel); ui.prog.classList.toggle('hidden', !reel);
    if (reel) { ui.zone.style.left = ((f.zc - f.w / 2) * 100).toFixed(1) + '%'; ui.zone.style.width = (f.w * 100).toFixed(1) + '%'; ui.prog.textContent = ''; for (let i = 0; i < f.need; i++) ui.prog.append(el('i', i < f.hits ? 'on' : '')); }
    ui.card.textContent = ''; ui.card.classList.toggle('hidden', f.state !== 'caught');
    if (f.state === 'caught') {
      const id = f.junk ? f.junk.id : f.f.id, cv = this.H.UI.icon(id), info = el('div');
      if (!f.junk) { ui.card.style.setProperty('--rc', RAR_CSS[f.f.rarity]); const tags = el('div', 'tags'); add(tags, el('span', 'af-tag', '★'.repeat(f.f.rarity + 1) + ' ' + RARITY_NAME[f.f.rarity]), el('span', 'af-tag', `${f.size} cm`), f.first && el('span', 'af-tag new', 'NEW!'), f.rec && el('span', 'af-tag rec', 'Record!'), f.daily && el('span', 'af-tag day', 'Catch of the Day!')); add(info, el('div', 'nm', f.f.name), tags, el('div', 'af-sub', `${f.f.note} +${f.xp} XP${f.first ? ' (first catch bonus)' : ''}`)); }
      else { ui.card.style.setProperty('--rc', '#c8d0dc'); add(info, el('div', 'nm', f.junk.name), el('div', 'af-sub', f.junk.txt)); }
      add(ui.card, cv, info);
    }
    ui.main.textContent = reel ? 'REEL!' : f.state === 'bite' ? 'TAP!' : done ? 'Cast again' : 'Wait…';
    ui.main.className = 'af-main' + (f.state === 'bite' ? ' bite' : done || reel ? ' gold' : ' plain');
    ui.stop.textContent = done ? 'Done' : 'Stop';
  }

  // ---------------------------------------------------------------- the Journal panel (stickers, fish, cookbook, stars)
  renderJournal(body, o) {
    const P = this.P, H = this.H, UI = H.UI; fixActs(P);
    if (!o.tab) o.tab = 'stickers';
    const c = this.ctx(), ready = STICKERS.filter((s) => stickerReady(P, s, c)).length;
    const tabs = el('div', 'seg aj-tabs');
    for (const [k, label] of [['stickers', 'Stickers'], ['fish', 'Fish Book'], ['cook', 'Cookbook'], ['stars', 'Star Hunt']]) {
      const b = btn(label, k === o.tab ? 'on' : '', () => { if (o.tab !== k) { H.sfx('ui'); o.tab = k; UI.refresh(); } });
      if (k === 'stickers' && ready && o.tab !== 'stickers') { const d = el('i', 'dot on'); b.append(d); }
      tabs.append(b);
    }
    const main = el('div', 'aj-main');
    add(body, tabs, main);
    if (o.tab === 'stickers') this.pStickers(main, o, c);
    else if (o.tab === 'fish') this.pFish(main, o);
    else if (o.tab === 'cook') this.pCook(main, o);
    else this.pStars(main, o);
  }
  pStickers(main, o, c) {
    const P = this.P, H = this.H, got = Object.keys(P.journal.got).length, readyL = STICKERS.filter((s) => stickerReady(P, s, c));
    const col = el('div', 'col'), head = el('div', 'aj-sum'), sc = el('div', 'scroll aj-grid'); sc.dataset.sc = 'stk';
    add(head, el('span', null, `${got} / ${STICKERS.length} stickers`));
    if (readyL.length > 1) head.append(btn(`Collect all (${readyL.length})`, 'gold mini-btn', () => { for (const s of readyL) this.claim(s.id, true); H.sfx('level'); H.stinger('quest'); H.UI.refresh(); }));
    if (o.claimed) head.append(el('span', 'note good', o.claimed));
    const order = (s) => (stickerReady(P, s, c) ? 0 : P.journal.got[s.id] ? 2 : 1);
    for (const [cat, name, css] of STICKER_CATS) {
      const list = STICKERS.filter((s) => s.cat === cat).sort((a, b) => order(a) - order(b));
      const hd = el('div', 'aj-cat', `${name} · ${list.filter((s) => P.journal.got[s.id]).length}/${list.length}`); hd.style.setProperty('--sc', css); sc.append(hd);
      for (const s of list) {
        const isGot = !!P.journal.got[s.id], rdy = !isGot && stickerReady(P, s, c), h = stickerHave(P, s, c);
        const card = el('div', 'stk' + (isGot ? '' : rdy ? ' ready' : ' locked')); card.style.setProperty('--sc', css);
        const disc = el('div', 'disc'); disc.append(H.UI.icon(s.ic));
        add(card, disc, el('div', 'nm', s.name), el('div', 'ds', s.desc));
        if (isGot) card.append(el('div', 'ok', '✓ Collected'));
        else if (rdy) card.append(btn('Collect!', 'gold', () => { this.claim(s.id); }));
        else { const pb = el('div', 'pb'), i = el('i'); i.style.width = (h / s.need * 100).toFixed(0) + '%'; pb.append(i); add(card, pb, el('div', 'pt', `${h} / ${s.need}`)); }
        sc.append(card);
      }
    }
    add(col, head, sc); main.append(col);
  }
  claim(id, quiet) {
    const P = this.P, H = this.H, r = claimSticker(P, id, this.ctx()); if (!r.ok) { H.toast(r.msg); return; }
    P.journal.seen[id] = 1;
    H.grant(r.reward, `Sticker: ${r.sticker.name}!`);
    if (!quiet) { H.sfx('level'); H.stinger('quest'); }
    H.changed('bag'); H.UI.refresh();
  }
  pFish(main, o) {
    const P = this.P, H = this.H, F = P.fish; main.classList.add('aj-two');
    const c1 = el('div', 'col'), sc = el('div', 'scroll'); sc.dataset.sc = 'fish';
    add(c1, add(el('div', 'aj-sum'), el('span', null, `${speciesCount(P)} / ${FISH.length} kinds`), el('span', 'note', `${F.total} fish caught`)), sc);
    for (const z of FISH_ZONES) {
      const list = FISH.filter((f) => f.zones[0] === z); if (!list.length) continue;
      const box = el('div', 'fz'), row = el('div', 'row');
      for (const f of list) {
        const known = !!F.caught[f.id], cell = el('div', 'fcell' + (known ? '' : ' unk')), ce = el('div', 'cell has' + (o.fsel === f.id ? ' sel' : ''));
        ce.style.setProperty('--rc', RAR_CSS[f.rarity]); ce.append(H.UI.icon(f.id)); if (known) ce.append(el('span', 'n', F.caught[f.id]));
        ce.addEventListener('click', () => { H.sfx('ui'); o.fsel = f.id; H.UI.refresh(); }); cell.append(ce); row.append(cell);
      }
      add(box, el('div', 'zh', zoneName(z)), row); sc.append(box);
    }
    const c2 = el('div', 'col'), sc2 = el('div', 'scroll'); sc2.dataset.sc = 'fdet';
    const f = FISH_BY_ID[o.fsel];
    if (f) {
      const known = !!F.caught[f.id], card = el('div', 'card'), ttl = el('div', 'ttl'); card.style.setProperty('--rc', RAR_CSS[f.rarity]);
      const cv = H.UI.icon(f.id); if (!known) cv.style.filter = 'brightness(0) invert(.25)';
      add(ttl, cv, add(el('div'), el('div', 'nm', known ? f.name : '???'), el('div', 'sub', '★'.repeat(f.rarity + 1) + ' ' + RARITY_NAME[f.rarity])));
      add(card, ttl, el('div', 'desc', known ? f.note : 'You have not caught this fish yet.'),
        el('div', 'note', `Where: ${f.zones.map(zoneName).join(', ')}${f.fluid === 'lava' ? ' (in lava: Ember Rod)' : f.zones.includes(5) ? ' (through the ice)' : ''}. When: ${f.time === 'day' ? 'daytime' : f.time === 'night' ? 'night' : 'any time'}.`),
        el('div', 'note', `Needs: ${RODS.find((r, i) => r && r.max >= f.rarity && (f.fluid !== 'lava' || r.lava) && i >= 1).name} or better.`),
        known && el('div', 'note good', `Caught ${F.caught[f.id]} · best ${F.best[f.id]} cm · sells for about ${Math.round(f.price * (D.SELL_RATE || 0.4))} coins`));
      sc2.append(card);
    } else sc2.append(add(el('div', 'card'), el('div', 'desc', 'Tap a fish to see where and when it bites. Dark ones are still waiting to be caught!')));
    const rod = this.rod, rc = el('div', 'card');
    add(rc, add(el('div', 'ttl'), H.UI.icon(rod ? 'rod_' + F.rod : 'rod_1'), add(el('div'), el('div', 'nm', rod ? rod.name : 'No rod yet'), el('div', 'sub', rod ? rod.desc : 'Angler Gilly by the south gate of Valley City has one for you.'))),
      el('div', 'note', `Bait: ${R.countItem(P, 'bait_worm')} worms, ${R.countItem(P, 'bait_glow')} glow bait`));
    if (F.daily && F.daily.day === realDay()) { const w = FISH_BY_ID[F.daily.id]; if (w) rc.append(el('div', F.daily.done ? 'note good' : 'note', F.daily.done ? `Catch of the Day (${w.name}): done!` : `Catch of the Day: ${w.name} — bring one to Angler Gilly.`)); }
    sc2.append(rc);
    add(c2, el('div', 'col-h', 'Details'), sc2);
    add(main, c1, c2);
  }
  pCook(main, o) {
    const P = this.P, H = this.H, UI = H.UI;
    const col = el('div', 'col'), sc = el('div', 'scroll'); sc.dataset.sc = 'cook';
    add(col, add(el('div', 'aj-sum'), el('span', null, `${Object.keys(P.cook.made).length} / ${RECIPES.length} recipes cooked`), el('span', 'note', o.pot ? `Cooking at ${o.where || 'the pot'}.` : 'Cook at the pot in Baker Suli\'s bakery or in your own home.'), o.cooked && el('span', 'note good', o.cooked)), sc);
    for (const r of RECIPES) {
      const card = el('div', 'card rcp' + (P.cook.made[r.id] ? '' : '')), ok = canCook(P, r), it = D.ITEMS[r.out];
      const info = add(el('div'), el('div', 'nm', it.name + (P.cook.made[r.id] ? ` ✓${P.cook.made[r.id] > 1 ? '×' + P.cook.made[r.id] : ''}` : '')), el('div', 'sub', r.desc || it.desc));
      const b = btn('Cook', ok && o.pot ? 'gold' : '', () => {
        const res = cook(P, r.id); if (!res.ok) { H.toast(res.msg); H.sfx('error'); return; }
        const xp = Math.round((10 + 1.5 * P.level) * (res.first ? 3 : 1)); H.gainXp(xp);
        o.cooked = `${res.msg} +${xp} XP${res.first ? ' (new recipe!)' : ''}`; H.sfx('level');
        const pot = this.pots.find((p) => p.where === o.where); if (pot) { H.fx.burst(new THREE.Vector3(pot.x, pot.y + 1, pot.z), 0xffe9a0, 14, 2.5); }
        H.changed('bag'); UI.refresh();
      });
      b.disabled = !ok || !o.pot;
      const ings = el('div', 'ings');
      for (const [t, n] of r.ing) { const h = have(P, t), chip = el('span', 'ing ' + (h >= n ? 'yes' : 'no')); add(chip, UI.icon(ingIcon(t)), `${ingName(t)} ${Math.min(h, 99)}/${n}`); ings.append(chip); }
      add(card, UI.icon(r.out), info, b, ings);
      sc.append(card);
    }
    main.append(col);
  }
  pStars(main) {
    const P = this.P, S = P.stars; this.buildStars();
    const col = el('div', 'col'), sc = el('div', 'scroll'), row = el('div', 'starrow');
    for (let i = 0; i < 5; i++) row.append(el('i', i < S.got.length ? 'on' : '', '★'));
    const card = el('div', 'card');
    add(card, row, el('div', 'desc', S.got.length >= 5 ? 'All five stars found today! Little Pip hides new ones every morning.' : `Little Pip hid five lucky stars around Valley City today. You have found ${S.got.length}. Walk into a star to pick it up. Each star gives coins; all five give a Star Jar.`),
      el('div', 'note', this.H.zone() === 0 ? 'Hint: ' + this.starHint() : 'The stars are in Valley City. Ask Little Pip near the south plaza for a hint.'),
      el('div', 'note', `Star Hunts finished: ${S.hunts} · stars found in all: ${S.total}. Friends in your realm see the very same stars, so you can hunt them together!`));
    sc.append(card); add(col, sc); main.append(col);
  }
  // debug hooks for tests (window.AOD.ACT)
  debugBite() { const f = this.fish; if (f && (f.state === 'wait' || f.state === 'cast')) { f.state = 'wait'; f.wait = 0; f.t = 0; } }
}
