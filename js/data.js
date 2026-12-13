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
export const xpNeed = (l) => Math.round(50 + 22 * l + 0.45 * l * l);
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
export const SKILL_SOURCE = ['Taught by Trainer Hale at the training yard in the city', 'Awakens after your first hunt outside the city walls', 'Awakens when King Gloop, the Valley guardian, falls', 'Awakens when the guardian of the Woods falls'];
export const MAX_RANK = 10;
export const rankCost = (rank) => 1 + Math.floor(rank / 3);    // SP to raise a skill from `rank` to rank+1
export const rankLevel = (rank) => (rank < 2 ? 1 : (rank - 1) * 10); // hero level needed to reach rank+1 (rank 3 at 10, rank 10 at 80)
export const passiveCost = (rank) => 1 + Math.floor(rank / 2); // SP to raise a passive from `rank` to rank+1
// SP that buys every skill rank (rank 1 is free when a skill is learned) and every talent rank: every hero always has at least this
// much, spent or in hand (rpg.js topUpSp), so anyone can max out; ranks still wait for the levels rankLevel asks
export const skillSpTo = (r) => { let n = 0; for (let k = 1; k < r; k++) n += rankCost(k); return n; };
export const passiveSpTo = (r) => { let n = 0; for (let k = 0; k < r; k++) n += passiveCost(k); return n; };
export const SP_FULL = 4 * skillSpTo(MAX_RANK) + 5 * passiveSpTo(MAX_RANK);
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
//  rupture {len, w, dmg}                   a line of rock tearing forward along the aim, launching what stands on it
//  mountain {r, dmg}                       Leo's ultimate: a mountain rises at the aim point (1.1 s), then crashes down (2 s)
//  dash.tunnel: the dash goes underground (cracks instead of slashes, longer safe time)
//  citadel {r, dur, dmg, guard, atk}       Kael: stone walls; party guard/atk buff, monsters inside are hurled out every 0.75 s
//  sandstorm {r, dur, n, dmg}              Rokh: a storm at the aim point marks every monster in it; n arrows strike every 0.4 s
//  overdrive {r, dmg, dur, pulse}          Ignis: a blast of radius r, then Overheated for dur with a flame pulse (pulse x atk) every 0.6 s
//  sanctuary {r, dur, dmg, pct, guard}     Luna: a circle following her; every second heals pct and strikes monsters inside
//  leviathan {len, w, dmg}                 Nerissa: a sea spirit surging along the aim, w wide, throwing monsters back
//  refract {r, dmg}                        Zia: 5 prisms on a circle at the aim point (+ her crystals), 3 pulses of beams between them
//  frozen {r, n, dmg}                      Yuki: freezes monsters in r with 3 Frost Marks, n strikes between them, then a shatter burst
//  roll {len, r, dmg}  Leo: a boulder rolling along the ground.  shield {jumps, range, dmg}  Kael: a bouncing shield that comes back
//  trap {r, dmg, life}  Rokh: bursts when a monster comes within r.  vault {dist, n, dmg}  Rokh: leap back, n aimed arrows
//  vent {len, dmg}  Ignis: fire cone, x(1 + Heat/100).  rocket {dist, r, dmg}  Ignis: blast, fly forward, blast
//  comet {dist, r, dmg}  Luna: dive onto the aim point.  halo {barrier, pct, dur, guard, r}  Luna: shield + heal + party guard
//  tornado {len, dur, r, dmg}  Luna: a whirlwind pulling monsters in.  riptide {len, w, dmg}  Nerissa: out, then pulls back
//  bubble {dur, r, dmg}  Nerissa: traps one monster (+20% damage taken), bursts.  seed {n, r, dmg}  Zia: n crystals at the aim
//  warp {dist, r, dmg}  Zia: to the furthest crystal.  behind {range, dmg}  Yuki: behind a monster.  veil {r, dur, speed}  Yuki
//  dash.bash: shove + stun.  buff.retaliate: Kael's quake when hit.  volley.tag: 'hunt' (Rokh) | 'frost' (Yuki); volley.burn: burning ground
//  beam.refract: the beam bounces off the hero's crystals (Zia).  skill.stone: the skill spends Kael's Stone Charge
//  fault: true on a nova / volley (and always on rupture, mountain): sets off the hero's cracks it reaches (hero.trait, Leo's Ground Cracks)
// Any numeric param may be an array of 5 values (ranks 1..5; extended to 10 ranks below). dmg is a multiple of the hero's attack.
export const HERO_ORDER = ['leo', 'kael', 'rokh', 'ignis', 'luna', 'nerissa', 'zia', 'yuki'];
export const HEROES = {
  leo: {
    name: 'Leo', sex: 'm', title: 'The Miner', role: 'Fighter', elem: 'earth', weapon: 'Pickaxe', style: 'melee', gear: 'm',
    hp: 1.15, atk: 1.15, speed: 1, range: 3.3, cd: 0.42, mine: 2.2,
    blurb: 'A fearless boy from the Waking World. His pickaxe hits hard and digs through anything.',
    trait: { name: 'Ground Cracks', desc: 'Every third blow that lands cracks the ground under the monster. Quake Smash, Boulder Roll, Tunnel Breaker and his Ultimate make the cracks erupt.' },
    skills: [
      { name: 'Quake Smash', cd: 8, desc: 'Drives his pickaxe into the ground: a rupture of rock tears forward, launching foes and setting off every crack it crosses.', e: [{ kind: 'rupture', len: R(8, 13), w: R(1.6, 2.4), dmg: R(2.2, 3.8) }] },
      { name: 'Boulder Roll', cd: 7, desc: 'Rolls a huge boulder along the ground. It bowls over every monster in its way and sets off every crack it rolls across.', e: [{ kind: 'roll', len: R(12, 18), r: R(1.6, 2.2), dmg: R(3, 4.6) }] },
      { name: 'Tunnel Breaker', cd: 11, desc: 'Dives underground, tunnels forward safe from harm, then bursts up beneath his foes.', e: [{ kind: 'dash', tunnel: true, dist: R(7, 11), dmg: R(1.6, 2.8) }, { kind: 'nova', r: R(3.5, 5), dmg: R(2.6, 4.4), knock: 2, fault: true }] },
      { name: 'Heart of the Mountain', cd: 45, ult: true, desc: 'Stones rise and golden cracks race out from Leo\'s pick, then a mountain bursts from the ground and comes crashing down. Every crack erupts at once.', e: [{ kind: 'mountain', r: R(7, 10), dmg: R(12, 20) }] },
    ],
  },
  kael: {
    name: 'Kael', sex: 'm', title: 'The Mountain Knight', role: 'Tank', elem: 'earth', weapon: 'Blade', style: 'melee', gear: 'm',
    hp: 1.5, atk: 1, speed: 0.95, range: 3.2, cd: 0.48, def: 3,
    blurb: 'Sworn shield of Highpass. Slow, steady and almost impossible to knock down.',
    trait: { name: 'Stone Charge', meter: 'STONE', desc: 'Every blow Kael takes or lands stores power in his stone armour. Shield Bash and Citadel Eternal spend it all for up to double damage.' },
    skills: [
      { name: 'Shield Bash', cd: 6, desc: 'Charges shield-first, shoving monsters ahead of him and stunning them. Spends his Stone Charge for up to double damage.', stone: true, e: [{ kind: 'dash', bash: true, dist: R(5, 8), dmg: R(2.4, 4.2) }] },
      { name: 'Mountain Guard', cd: 14, desc: 'Plants his feet like a mountain. He and his friends take far less damage; every blow that lands on Kael stores double Stone and answers with a quake.', e: [{ kind: 'buff', dur: R(5, 8), guard: R(0.5, 0.8), party: 9, retaliate: R(0.9, 1.5) }] },
      { name: 'Shield Throw', cd: 9, desc: 'Hurls his tower shield. It bounces from monster to monster and flies back to his arm, adding Stone for every monster it hits.', e: [{ kind: 'shield', jumps: [3, 4, 4, 5, 6], range: 9, dmg: R(2.6, 4) }] },
      { name: 'Citadel Eternal', cd: 50, ult: true, stone: true, desc: 'Stone walls burst up around Kael: friends inside are shielded and grow stronger, and monsters that come close are hurled away again and again.', e: [{ kind: 'citadel', r: R(7, 9), dur: R(6, 9), dmg: R(0.55, 0.9), guard: R(0.6, 0.8), atk: R(0.2, 0.4) }] },
    ],
  },
  rokh: {
    name: 'Rokh', sex: 'm', title: 'The Dune Ranger', role: 'Ranged', elem: 'fire', weapon: 'Longbow', style: 'arrow', gear: 'g',
    hp: 0.95, atk: 0.85, speed: 1.08, cd: 0.36,
    blurb: 'A desert scout whose arrows fly fast and far.',
    trait: { name: "Hunter's Mark", desc: 'Hit the same monster three times and Rokh marks it: he deals 25% more damage to marked monsters. Fire Trap and his Ultimate mark monsters too, and Sunpiercer uses a mark up for double damage.' },
    skills: [
      { name: 'Sunpiercer', cd: 7, desc: 'A blazing arrow that flies straight through every monster in a line. A marked monster is Hunted: the mark is used up for double damage.', e: [{ kind: 'volley', n: 1, spread: 0, speed: 70, dmg: R(2.6, 4.2), style: 'arrow', pierce: true, g: 0, tag: 'hunt' }] },
      { name: 'Fire Trap', cd: 9, desc: 'Buries a trap of burning sand at his feet. When a monster comes close it bursts into flame, throwing monsters up and marking them all.', e: [{ kind: 'trap', r: R(2.6, 3.4), dmg: R(3.6, 5.6), life: 12 }] },
      { name: 'Vaulting Shot', cd: 10, desc: 'Flips backwards out of danger, firing an arrow at each nearby monster in mid-air. Marked monsters are shot first.', e: [{ kind: 'vault', dist: R(6, 8), n: [2, 3, 3, 4, 5], dmg: R(1.4, 2.2) }] },
      { name: 'Eye of the Sandstorm', cd: 45, ult: true, desc: 'A sandstorm swirls where he aims. Every monster caught in it is marked, and his arrows pick them off one after another.', e: [{ kind: 'sandstorm', r: R(7, 9), dur: R(3, 4), n: [2, 2, 3, 3, 4], dmg: R(1.1, 1.6) }] },
    ],
  },
  ignis: {
    name: 'Ignis', sex: 'm', title: 'The Bombardier', role: 'Area damage', elem: 'fire', weapon: 'Bombs', style: 'bomb', gear: 'm',
    hp: 1.05, atk: 1.05, speed: 0.98, cd: 0.8,
    blurb: 'A forge apprentice from the lava fields. Lobs bombs that explode over a wide area.',
    trait: { name: 'Heat', meter: 'HEAT', desc: 'Every hit heats up his gear. At full Heat he Overheats: 30% more damage for 6 seconds. Heat cools when he stops fighting.' },
    skills: [
      { name: 'Flame Vent', cd: 8, desc: 'Opens his furnace and blasts out a cone of fire. The more Heat he has stored, the hotter it burns (up to double), and it empties his Heat.', e: [{ kind: 'vent', len: R(7, 9), dmg: R(2, 3.4) }] },
      { name: 'Cluster Bombs', cd: 8, desc: 'Throws a spread of bombs that leave the ground burning for a few seconds.', e: [{ kind: 'volley', n: [3, 4, 5, 6, 7], spread: 0.2, speed: 16, dmg: R(1.3, 2), style: 'bomb', rad: R(2.6, 3.4), g: 18, burn: R(0.1, 0.16) }] },
      { name: 'Rocket Jump', cd: 10, desc: 'Fires his bombs at the ground and rockets forward through the air, exploding where he takes off and where he lands.', e: [{ kind: 'rocket', dist: R(8, 11), r: R(3.4, 4.4), dmg: R(2, 3.2) }] },
      { name: 'Furnace Overdrive', cd: 50, ult: true, desc: 'His gear roars into an overcharged furnace: a huge blast, then he stays Overheated with flames bursting around him.', e: [{ kind: 'overdrive', r: R(6, 8), dmg: R(5, 8), dur: R(8, 12), pulse: R(1, 1.6) }] },
    ],
  },
  luna: {
    name: 'Luna', sex: 'f', title: 'The Angel', role: 'Ranged flier', elem: 'wind', weapon: 'Staff', style: 'bolt', gear: 'g',
    hp: 0.95, atk: 0.92, speed: 1.05, cd: 0.44, // her wings come at level 30, like every hero's
    blurb: 'A girl from the Waking World, given a halo by the scroll. Fires bolts of starlight; her wings wake at level 30.',
    trait: { name: 'Guiding Stars', desc: 'Every fourth bolt that hits drops a little star that heals Luna and the friends around her.' },
    skills: [
      { name: 'Comet Dive', cd: 8, desc: 'Spreads her wings, flies up and dives onto the spot she aims at like a falling star, scattering the monsters there.', e: [{ kind: 'comet', dist: R(9, 12), r: R(3.6, 4.6), dmg: R(2.8, 4.4) }] },
      { name: 'Halo Shield', cd: 16, desc: 'Her halo shines over her: a shield of light soaks up damage, she heals a little, and friends near her are protected too.', e: [{ kind: 'halo', barrier: R(0.25, 0.45), pct: R(0.1, 0.2), dur: R(5, 8), guard: R(0.3, 0.5), r: 10 }] },
      { name: 'Whirlwind', cd: 10, desc: 'Beats her wings to send a whirlwind spinning forward. It pulls monsters together into a heap as it goes.', e: [{ kind: 'tornado', len: R(12, 16), dur: 2, r: R(2.6, 3.4), dmg: R(0.5, 0.8) }] },
      { name: 'Eclipse Sanctuary', cd: 45, ult: true, desc: 'A circle of starlight travels with her: friends inside heal and are protected, and the stars strike every monster in it.', e: [{ kind: 'sanctuary', r: R(7, 9), dur: R(5, 7), dmg: R(2.2, 3.4), pct: R(0.05, 0.08), guard: R(0.25, 0.4) }] },
    ],
  },
  nerissa: {
    name: 'Nerissa', sex: 'f', title: 'The Tidecaller', role: 'Healer', elem: 'water', weapon: 'Trident', style: 'melee', gear: 'm',
    hp: 1.1, atk: 1, speed: 1, range: 4.3, cd: 0.5, swim: true,
    blurb: 'A sea-priestess of Port Coral. Her long trident keeps foes at bay and her magic heals the party.',
    trait: { name: 'Tidal Rhythm', meter: 'TIDE', desc: 'Her magic flows like the tide: after a healing skill her next attack skill is 40% stronger, and after an attack skill her next heal is 40% stronger.' },
    skills: [
      { name: 'Healing Tide', cd: 14, desc: 'A wave rolls out from her trident: it heals every friend it touches and pushes monsters back.', e: [{ kind: 'heal', pct: R(0.3, 0.6), r: 10 }, { kind: 'nova', r: R(5, 7), dmg: R(0.6, 1), knock: 3 }] },
      { name: 'Riptide', cd: 8, desc: 'Sends a wave rushing out along her trident, then the current pulls every monster it hit back towards her.', e: [{ kind: 'riptide', len: R(14, 20), w: R(1.8, 2.4), dmg: R(1.6, 2.6) }] },
      { name: 'Bubble Prison', cd: 11, desc: 'Traps the monster she aims at in a giant bubble. It cannot move, takes 20% more damage from everyone, and the bubble bursts with a splash.', e: [{ kind: 'bubble', dur: R(2.5, 4), r: R(3.4, 4.4), dmg: R(3.4, 5.4) }] },
      { name: "Leviathan's Awakening", cd: 50, ult: true, desc: 'A giant spirit of the sea surges forward from her trident, sweeping monsters away while its spray heals the party.', e: [{ kind: 'leviathan', len: R(18, 26), w: R(3, 4), dmg: R(14, 22) }, { kind: 'heal', pct: R(0.4, 0.7), r: 14 }] },
    ],
  },
  zia: {
    name: 'Zia', sex: 'f', title: 'The Crystal Mage', role: 'Piercing magic', elem: 'wind', weapon: 'Orb', style: 'pierce', gear: 'g',
    hp: 0.9, atk: 0.88, speed: 1, cd: 0.5,
    blurb: 'A scholar of Prism Hollow. Her crystal shards pass straight through whole lines of monsters.',
    trait: { name: 'Prism Shards', desc: 'Every third shard that hits leaves a floating crystal behind (up to 5). Prism Ray and her Ultimate bounce off the crystals into more monsters, and Prism Step jumps to them.' },
    skills: [
      { name: 'Prism Ray', cd: 9, desc: 'A blinding beam strikes every monster in a line, then bounces off each of her crystals into another monster.', e: [{ kind: 'beam', len: R(26, 36), w: R(0.9, 1.8), dmg: R(4.5, 8), refract: true }] },
      { name: 'Crystal Seeds', cd: 8, desc: 'Throws three crystal seeds that grow into crystals where she aims, each one zapping the nearest monster. Perfect for Prism Ray.', e: [{ kind: 'seed', n: 3, r: 8, dmg: R(1.4, 2.3) }] },
      { name: 'Prism Step', cd: 9, desc: 'Steps through the crystals: she appears at her furthest crystal (or blinks ahead), leaves a new crystal behind and bursts with light.', e: [{ kind: 'warp', dist: R(8, 11), r: R(3, 4), dmg: R(1.6, 2.6) }] },
      { name: 'Dimensional Refraction', cd: 45, ult: true, desc: 'Five prisms rise in a ring where she aims and her crystals join them. Beams of light leap between them three times, striking every monster in the web.', e: [{ kind: 'refract', r: R(6, 8), dmg: R(3.4, 5.6) }] },
    ],
  },
  yuki: {
    name: 'Yuki', sex: 'f', title: 'The Frost Blade', role: 'Scout', elem: 'water', weapon: 'Daggers', style: 'melee', gear: 'g',
    hp: 0.95, atk: 0.62, speed: 1.25, range: 2.9, cd: 0.24,
    blurb: 'The fastest hunter of the frozen north. Strikes in a blur and is gone before the snow settles.',
    trait: { name: 'Frost Marks', desc: 'Her daggers leave frost on a monster, up to three marks. A skill that hits a monster with three marks Shatters it: double damage and a short freeze. Shadow Step and Frost Fan add marks; Snow Veil makes her next hit Shatter.' },
    skills: [
      { name: 'Shadow Step', cd: 5, desc: 'Vanishes and reappears behind a monster (the most frosted one first, else the one she aims at), striking from behind and leaving two Frost Marks.', e: [{ kind: 'behind', range: R(12, 16), dmg: R(5, 8) }] },
      { name: 'Frost Fan', cd: 7, desc: 'Flings a fan of icy knives. Each knife leaves a Frost Mark instead of shattering.', e: [{ kind: 'volley', n: [5, 6, 7, 8, 9], spread: 0.11, speed: 34, dmg: R(1.6, 2.4), style: 'shard', tag: 'frost' }] },
      { name: 'Snow Veil', cd: 14, desc: 'Disappears in a burst of snow that freezes the monsters around her for a moment. Her next hit always Shatters.', e: [{ kind: 'veil', r: R(4, 5.5), dur: 5, speed: R(0.2, 0.35) }] },
      { name: 'Frozen Moment', cd: 45, ult: true, desc: 'Time freezes around her. Every monster nearby is frozen with three Frost Marks, she flashes between them, and then the ice Shatters.', e: [{ kind: 'frozen', r: R(7, 9), n: [6, 7, 8, 9, 10], dmg: R(2.2, 3.4) }] },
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
export const GM_BAG_SIZE = 160; // the game master's bag (admin accounts only, see rpg.js setBagSize)
export const BAG_SIZE = 30, STASH_SIZE = 60, MAX_ENH = 10, ENH_STEP = 0.08, SELL_RATE = 0.4;
export const STAT_LABEL = { atk: 'Attack', hp: 'Health', def: 'Armour', crit: 'Crit chance', speed: 'Move speed', cdr: 'Cooldowns', lifesteal: 'Lifesteal', xp: 'Bonus XP', coin: 'Bonus coins', regen: 'Health regen' };
export const STAT_UNIT = { crit: '%', speed: '%', cdr: '%', lifesteal: '%', xp: '%', coin: '%', regen: '/s' };
export const ITEMS = {};
const item = (id, o) => { ITEMS[id] = { id, rarity: 0, price: 0, stack: ['weapon', 'armor', 'accessory', 'mount', 'wings', 'helmet', 'mask', 'boots', 'petgear'].includes(o.type) ? 1 : 99, ...o }; };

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
// --- weapon perks: the basic attack grows with the weapon's enhancement. One perk unlocks at each of +3, +5, +7 and +10,
// by attack style (HEROES[h].style); the +10 finisher is the hero's own. Mostly reach, area and looks; the extra damage
// is small (see WPERK and docs/BALANCE.md "Weapon perks"). rpg.weaponPerks(P | hero, enh) reads this table.
export const PERK_STEPS = [3, 5, 7, 10];
export const WPERK = {
  reach: 0.15,               // melee +3: reach x1.15
  speed: 1.15, life: 1.15,   // ranged +3: projectiles fly 15% faster and 15% longer (about 30% more range)
  arc: -0.3,                 // melee +5: swing arc (min dot) 0.2 -> -0.3 (about 145 degrees wide)
  splash: 0.3, splashR: 2,   // melee +5: 30% damage to monsters within 2 m of a struck monster
  blast: 4,                  // bomb +5: blast radius 3.2 -> 4
  wide: 0.35,                // zia +5: shard hit radius +0.35
  procEvery: 4, proc: 0.25,  // +7: every 4th basic hit adds a 25% element burst
  procR: 2.2, zaps: 2,       // fire / water burst radius, wind zaps up to 2 more monsters
  finEvery: 3, fin: 0.35,    // +10: every 3rd basic attack in a row (no gap over 1.6 s) also fires the finisher at 35%
  side: 0.5, bomblet: 0.2, chain: 0.4, // finisher extras: side shots 50%, bomblets 20% each, chain jumps 40%
};
const PROC_TXT = 'Every 4th hit bursts with your element: fire burns around, water chills, wind zaps, earth knocks back';
export const WEAPON_PERKS_BY_STYLE = {
  melee: [['Long Reach', '15% longer reach and a glowing swing trail'], ['Wide Sweep', 'Swings hit a wider arc and splash 30% damage onto monsters next to the target'], ['Element Strike', PROC_TXT]],
  arrow: [['Far Shot', 'Arrows fly faster and further, with a glowing trail'], ['Piercing Arrow', 'Arrows pass through one monster and hit the one behind it'], ['Element Strike', PROC_TXT]],
  bolt: [['Far Shot', 'Bolts fly faster and further, with a glowing trail'], ['Piercing Bolt', 'Bolts pass through one monster and hit the one behind it'], ['Element Strike', PROC_TXT]],
  pierce: [['Far Shot', 'Shards fly faster and further, with a glowing trail'], ['Wide Shards', 'Bigger shards hit monsters a little off their line'], ['Element Strike', PROC_TXT]],
  bomb: [['Long Throw', 'Bombs fly further, with a fizzing trail'], ['Big Blast', 'Bombs explode over a bigger area'], ['Element Strike', PROC_TXT]],
};
// +10 finisher per hero: k = what the game does (nova around the hero, wave ahead, fan of shots, bomblets, chain jumps)
export const WEAPON_FINISHER = {
  leo: { k: 'nova', r: 3.6, name: 'Quake Finisher', desc: 'Every 3rd hit in a row slams a shockwave around you' },
  kael: { k: 'nova', r: 3.6, knock: 2, name: 'Mountain Slam', desc: 'Every 3rd hit in a row slams a shockwave that throws monsters back' },
  nerissa: { k: 'wave', len: 8, w: 1.8, name: 'Tidal Thrust', desc: 'Every 3rd hit in a row sends a crashing wave ahead' },
  yuki: { k: 'nova', r: 3.2, name: 'Frost Flurry', desc: 'Every 3rd hit in a row whirls a ring of blades around you' },
  rokh: { k: 'fan', n: 3, name: 'Triple Shot', desc: 'Every 3rd shot in a row fires three arrows at once' },
  luna: { k: 'chain', n: 3, range: 8, name: 'Chain Starlight', desc: 'Every 3rd bolt in a row leaps to 3 more monsters' },
  zia: { k: 'fan', n: 3, name: 'Prism Split', desc: 'Every 3rd shard in a row splits into three' },
  ignis: { k: 'bomblets', n: 3, name: 'Cluster Bomb', desc: 'Every 3rd bomb in a row bursts into three little bombs' },
};
// --- charged attack: hold POWER (right mouse) to fill a ring around the hero (half at CHARGE.half s, full at CHARGE.full s), let go
// to unleash the hero's power attack. Normal attacks keep repeating while the button is held; the power attack is extra,
// so it costs a recovery (CHARGE.recover x the hero's attack cooldown) and does mult[level] x a basic hit.
export const CHARGE = { half: 0.55, full: 1.1, show: 0.2, mult: [1, 1.4, 2], recover: 1 };
export const CHARGE_MOVE = {
  leo: ['Power Smash', 'a huge swing; full charge slams the ground all around'],
  kael: ['Power Cleave', 'a huge swing; full charge slams the ground all around'],
  nerissa: ['Tide Sweep', 'a long trident sweep; full charge slams the ground all around'],
  yuki: ['Blade Rush', 'dashes forward, slicing everything in her path'],
  rokh: ['Power Shot', 'an arrow that flies through every monster in a line'],
  luna: ['Star Burst', 'a big bolt of starlight that bursts on impact'],
  zia: ['Prism Lance', 'a giant crystal that passes through every monster'],
  ignis: ['Big Bomb', 'a giant bomb with a huge blast'],
};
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
acc('acc_earth', 'Stone Sigil', 2, 300, { elemDmg: { earth: 0.15 }, res: { wind: 0.15 } }, 'Earth strikes harder; wind hurts less.', 8);
acc('acc_pearl', 'Pearl of the Deep', 3, 1800, { hp: 120, res: { water: 0.15 } }, 'Hold your breath twice as long underwater. Dropped by Mawdeep.', 30);
acc('acc_feather', 'Stormcrown Feather', 3, 2400, { speed: 8, res: { wind: 0.15 } }, 'Flying potions last half as long again. Dropped by Stormcrown.', 40);
acc('acc_ember', 'Heart of Embers', 3, 6000, { atk: 40, res: { fire: 0.2 } }, 'Volcano heat builds up half as fast. Dropped by Pyrrhus.', 75);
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
// Battle Arena charms (js/arena.js MILESTONES)
acc('acc_arena1', 'Rookie Ring Charm', 2, 900, { hp: 120, atk: 14 }, 'A bronze ring with a tiny trophy. Won at stage 10 of the Battle Arena.', 36);
acc('acc_twinmaw', 'Twinmaw Fang', 3, 3200, { elemDmg: { fire: 0.12, water: 0.12 }, hp: 160 }, 'A red-and-blue fang from the two-headed dragon.', 64);
acc('acc_eclipse', 'Eclipse Pearl', 4, 12000, { elemDmg: ALL4(0.15), cdr: 8, hp: 230 }, 'A black pearl with a golden ring, from Umbrawhal.', 100);
acc('acc_kaleido', 'Kaleido Heart', 4, 30000, { elemDmg: ALL4(0.2), atk: 50, hp: 350, lifesteal: 4 }, 'A living kaleidoscope gem: the heart of Kaleidrax.', 100);

// --- visible gear: four slots that show on the hero (wings, helmet, mask, boots). Each piece gives functions (fn, see
// GEAR_FN; main.js reads them from calcStats().fn) and modest stats. `look` picks the model (models.js GEAR_LOOK).
// The charm slot (type 'accessory' above) stays as it was. docs/DESIGN.md "Visible gear", docs/BALANCE.md "Visible gear".
export const GEAR_SLOTS = ['wings', 'helmet', 'mask', 'boots'];
export const GEAR_SLOT_NAME = { wings: 'Wings', helmet: 'Helmet', mask: 'Mask', boots: 'Boots' };
// what each function does, in words for kids: [short name, what it does]
export const GEAR_FN = {
  djump: ['Double jump', 'Press JUMP again in the air to jump a second time.'],
  slowfall: ['Float', 'Hold JUMP while falling to float gently down.'],
  glide: ['Glide', 'Hold JUMP while falling to glide far and fast.'],
  fly: ['Fly', 'Tap JUMP a third time in the air to take off. Hold JUMP to rise, DOWN to sink. The flight meter fills up again on the ground.'],
  starfly: ['Endless flight', 'Fly as long as you like, and faster than ever.'],
  lamp: ['Lamp', 'Lights up dark caves and dark nights around you.'],
  lamp2: ['Bright lamp', 'A big, bright light for the darkest caves.'],
  dig: ['Quick digging', 'Dig blocks and ore 50% faster.'],
  steady: ['Steady', 'Monsters cannot knock you back or pull you.'],
  warm: ['Warm', 'Ice cannot freeze you in place, and chills wear off fast.'],
  heat: ['Heat shield', 'Volcano heat cannot hurt you, you can wade through lava, and falling volcano rocks hurt half as much.'],
  poison: ['Poison filter', 'Poison and spores cannot hurt you.'],
  breath: ['Water breathing', 'Breathe underwater as long as you like.'],
  swim: ['Fast swimmer', 'Swim 45% faster.'],
  clear: ['Clear view', 'See much further underwater.'],
  seer: ['True sight', 'Hidden and invisible monsters cannot hide from you.'],
  treasure: ['Treasure sense', 'Golden sparkles show unopened treasure chests nearby.'],
  jump: ['High jump', 'Jump 25% higher.'],
  sand: ['Sand walker', 'Quicksand cannot slow you down.'],
  waterwalk: ['Water walker', 'Walk on water! Hold DOWN to dive in.'],
  grip: ['Ice grip', 'Ice cannot make you slip, and webs barely slow you.'],
  lavawalk: ['Lava walker', 'Run across lava without getting burned.'],
};
// wing tiers (index = tier). Tier 1 comes free at level 30 for every hero; the Wingwright in Valley City
// crafts the next tier from the wings you wear: level, coins and materials (cost). flight: seconds in the meter (0 = endless)
export const WING_LVL = 30;
export const WING_TIERS = [null,
  { id: 'wings_1', lvl: 30 },
  { id: 'wings_2', lvl: 50, cost: { coins: 3200, mats: [['m_feather', 12], ['mat_skystone', 3]] } },
  { id: 'wings_3', lvl: 70, flight: 25, cost: { coins: 7500, mats: [['m_gem', 10], ['mat_skystone', 5]] } },
  { id: 'wings_4', lvl: 90, flight: 0, cost: { coins: 14000, mats: [['m_ember', 8], ['m_void', 8], ['mat_skystone', 8]] } },
];
const gear = (id, type, name, rarity, price, lvl, stats, fn, look, desc, o = {}) => item(id, { type, name, rarity, price, lvl, stats, fn, look, desc, ...o });
// wings: never sold or thrown away (they are part of the hero); `wt` = tier
gear('wings_1', 'wings', 'Glimmer Wings', 2, 1500, 30, { speed: 3 }, ['djump', 'slowfall'], 'glimmer', 'Wings of soft light that every hero earns at level 30. The Wingwright in Valley City can make them grow.', { wt: 1, nosell: true });
gear('wings_luna', 'wings', 'Angel Wings', 2, 1500, 30, { speed: 3 }, ['djump', 'slowfall'], 'luna', 'Luna\'s own wings, a gift of the scroll. The Wingwright in Valley City can make them grow.', { wt: 1, nosell: true, hero: 'luna' });
gear('wings_2', 'wings', 'Zephyr Wings', 3, 4800, 50, { speed: 5, hp: 60 }, ['djump', 'glide'], 'zephyr', 'Wider wings that ride the wind.', { wt: 2, nosell: true });
gear('wings_3', 'wings', 'Aurora Wings', 3, 12000, 70, { speed: 7, hp: 150, crit: 4 }, ['djump', 'glide', 'fly'], 'aurora', 'Shimmering wings of the northern lights. They can carry you into the sky.', { wt: 3, nosell: true });
gear('wings_4', 'wings', 'Celestial Wings', 4, 26000, 90, { speed: 9, hp: 260, crit: 6 }, ['djump', 'glide', 'fly', 'starfly'], 'celestial', 'Wings of starlight. The sky is yours.', { wt: 4, nosell: true });
// helmets
gear('helm_lantern', 'helmet', 'Lantern Cap', 1, 260, 10, { def: 2, hp: 20 }, ['lamp'], 'lantern', 'A sturdy cap with a little lamp on the front.');
gear('helm_storm', 'helmet', 'Stormguard Helm', 2, 1400, 36, { def: 6, hp: 90, res: { wind: 0.1 } }, ['steady'], 'storm', 'A winged helm from Highpass. Plant your feet and nothing moves you.');
gear('helm_delver', 'helmet', 'Deepdelver Helm', 2, 1700, 46, { def: 7, hp: 110 }, ['lamp2', 'dig'], 'delver', 'The cave miners\' hard hat, with the brightest lamp under the mountains.');
gear('helm_frost', 'helmet', 'Frostfang Helm', 2, 2200, 56, { def: 9, hp: 150, res: { water: 0.1 } }, ['warm'], 'frost', 'Fur-lined and toasty. Frost cannot get a grip on you.');
gear('helm_magma', 'helmet', 'Magmaward Helm', 3, 6500, 74, { def: 14, hp: 240, res: { fire: 0.15 } }, ['heat'], 'magma', 'Forged from cooled lava. A heat shield for the Magma Heart, no tonic needed.');
// masks
gear('mask_leaf', 'mask', 'Leafweave Mask', 1, 200, 8, { hp: 25 }, ['poison'], 'leaf', 'Woven from fresh woodland leaves. It filters out poison and spores.');
gear('mask_dive', 'mask', 'Diving Goggles', 2, 900, 26, { hp: 40, res: { water: 0.08 } }, ['breath', 'swim', 'clear'], 'dive', 'Goggles with a snorkel of sea-glass. Breathe and see underwater, no Bubble Brew needed.');
gear('mask_seer', 'mask', 'Seer\'s Visor', 2, 1500, 44, { crit: 4 }, ['seer', 'treasure'], 'seer', 'A glowing visor of cave crystal. Nothing hides from it.');
gear('mask_star', 'mask', 'Starseer Mask', 3, 7000, 80, { crit: 8, hp: 120 }, ['seer', 'treasure', 'poison'], 'star', 'A mask that sees with starlight: hidden foes, hidden treasure and poison clouds.');
// boots
gear('boots_spring', 'boots', 'Springheel Boots', 1, 150, 6, { speed: 3 }, ['jump'], 'spring', 'Boots with a little spring in the heel.');
gear('boots_dune', 'boots', 'Dune Striders', 1, 420, 16, { speed: 4 }, ['sand'], 'dune', 'Wide-soled desert boots that skim over quicksand.');
gear('boots_tide', 'boots', 'Tide Treaders', 2, 1300, 30, { speed: 3, hp: 50 }, ['waterwalk', 'swim'], 'tide', 'Finned boots blessed by the sea-priests of Port Coral.');
gear('boots_frost', 'boots', 'Frostgrip Boots', 2, 2000, 54, { speed: 4, def: 5 }, ['grip'], 'frost', 'Furry boots with ice-claw soles.');
gear('boots_ember', 'boots', 'Emberwalk Boots', 3, 6000, 76, { speed: 6, res: { fire: 0.1 } }, ['lavawalk'], 'ember', 'Obsidian boots with soles that never melt.');
// Battle Arena milestone gear (js/arena.js MILESTONES): first clear of the stage, or the Arena Master's medal shop later.
// They reuse existing looks for now. Append only (GEAR_NET order).
gear('boots_stomp', 'boots', 'Stompjaw Sandals', 2, 1800, 43, { speed: 5, hp: 70 }, ['jump'], 'spring', 'Dinosaur-toe sandals from the Battle Arena. Every step a little stomp.', { arena: 20 });
gear('helm_longneck', 'helmet', 'Longneck Crest', 2, 2200, 47, { def: 7, hp: 120 }, ['steady'], 'storm', 'A leafy crest in Skyneck colours. Nothing knocks you over.', { arena: 25 });
gear('mask_junk', 'mask', 'Junkyard Goggles', 2, 2400, 50, { crit: 5, hp: 70 }, ['treasure'], 'seer', 'Mismatched lenses with a little headlamp, rescued from Rustbucket.', { arena: 30 });
gear('helm_frostwing', 'helmet', 'Frostwing Hood', 3, 3600, 57, { def: 10, hp: 170, res: { water: 0.1 } }, ['warm'], 'frost', 'A hood of Glacivern scales. Ice cannot hold you.', { arena: 40 });
gear('mask_brain', 'mask', 'Big-Brain Visor', 3, 4800, 71, { crit: 7, cdr: 6 }, ['seer'], 'seer', 'A glass dome visor. You think faster and see what hides.', { arena: 60 });
gear('helm_lighthouse', 'helmet', 'Lighthouse Lamp Helm', 3, 6000, 78, { def: 13, hp: 230 }, ['lamp2'], 'delver', 'Shellfort\'s lighthouse, on your head. The brightest lamp there is.', { arena: 70 });
gear('boots_storm', 'boots', 'Storm Engine Greaves', 3, 6500, 82, { speed: 6, def: 7 }, ['steady'], 'frost', 'Metal boots from Ampletron that crackle with sparks.', { arena: 75 });
gear('mask_riddle', 'mask', 'Riddle Mask', 3, 8000, 92, { crit: 9, xp: 10 }, ['seer', 'treasure'], 'star', 'The sphinx Riddlepaw\'s face. Nothing stays hidden from you.', { arena: 90 });
gear('helm_sunforge', 'helmet', 'Sunforge Crown', 4, 14000, 99, { def: 17, hp: 320, res: { fire: 0.15 } }, ['heat'], 'magma', 'A golden crown with sun rays, won from Solmagnus.', { arena: 100 });
gear('boots_reef', 'boots', 'Reefrunner Boots', 4, 14000, 100, { speed: 7, hp: 160 }, ['waterwalk', 'grip'], 'tide', 'Coral boots from Coralcrag\'s reef. Run on water and ice.', { arena: 110 });
gear('mask_starscale', 'mask', 'Starscale Visage', 4, 18000, 100, { crit: 11, hp: 190 }, ['seer', 'poison'], 'star', 'Nebulith\'s starry mask. Poison cannot reach you.', { arena: 140 });
gear('helm_arena', 'helmet', 'Crown of the Arena', 4, 30000, 100, { def: 19, hp: 340 }, ['steady'], 'storm', 'The banner crown of an Arena Legend: you beat all 150 stages.', { arena: 150 });
// network order for the synced look (append only: index + 1 is sent, 0 = nothing)
export const GEAR_NET = Object.keys(ITEMS).filter((id) => GEAR_SLOTS.includes(ITEMS[id].type));
// --- consumables, food, seeds, materials, mounts
// healing potions come in five grades. A grade made for a lower level works less well on a stronger hero
// (rpg.potency): drink the potion that matches your level.
item('potion_s', { type: 'consumable', name: 'Small Potion', price: 14, lvl: 1, use: { heal: 0.35 }, potion: true, desc: 'Restores 35% health.' });
item('potion_m', { type: 'consumable', name: 'Potion', price: 34, rarity: 1, lvl: 20, use: { heal: 0.5 }, potion: true, desc: 'Restores 50% health.' });
item('potion_l', { type: 'consumable', name: 'Grand Potion', price: 80, rarity: 2, lvl: 40, use: { heal: 0.65 }, potion: true, desc: 'Restores 65% health.' });
item('potion_xl', { type: 'consumable', name: 'Superior Potion', price: 170, rarity: 2, lvl: 60, use: { heal: 0.8 }, potion: true, icon: ['potL', '#4cc0ff', '#bfe8ff'], desc: 'Restores 80% health.' });
item('potion_xxl', { type: 'consumable', name: 'Legendary Potion', price: 320, rarity: 3, lvl: 80, use: { heal: 1 }, potion: true, icon: ['potL', '#ffd75e', '#ffffff'], desc: 'Restores all health.' });
item('antidote', { type: 'consumable', name: 'Antidote', price: 20, use: { cure: true, heal: 0.1 }, desc: 'Cures poison, burns, slows and roots.' });
item('elixir_atk', { type: 'consumable', name: 'Elixir of Might', price: 60, rarity: 1, lvl: 20, use: { buff: { atk: 0.25, dur: 90 } }, desc: '+25% attack for 90 seconds.' });
item('elixir_guard', { type: 'consumable', name: 'Elixir of Stone', price: 60, rarity: 1, lvl: 20, use: { buff: { guard: 0.3, dur: 90 } }, desc: 'Take 30% less damage for 90 seconds.' });
item('scroll_home', { type: 'consumable', name: 'Waystone Scroll', price: 40, rarity: 1, use: { home: true }, desc: 'Whisks you back to the fountain in Valley City, or to the last inn where you rented a bed.' });
item('carrot', { type: 'consumable', name: 'Carrot', price: 6, use: { heal: 0.15 }, desc: 'Crunchy. Restores 15% health.' });
item('pumpkin', { type: 'consumable', name: 'Pumpkin Pie', price: 18, use: { heal: 0.3, buff: { regen: 0.02, dur: 30 } }, desc: 'Restores 30% health and mends you for a while.' });
// survival potions for the special areas: timed effects (main.js: effects)
item('potion_breath', { type: 'consumable', name: 'Bubble Brew', price: 30, rarity: 1, use: { effect: 'breath', dur: 120 }, desc: 'Breathe underwater for 2 minutes: you need it to cross the Sunken Sea. Sold at Port Coral and the Driftwood Bell kiosk; the Bubble Tap on Port Coral\'s dock gives one free a day. (Diving Goggles let you breathe underwater for good.)' });
item('potion_fly', { type: 'consumable', name: 'Cloudwalk Draught', price: 70, rarity: 1, use: { effect: 'fly', dur: 60 }, desc: 'Fly for 1 minute: hold JUMP to rise, DOWN to sink. You float gently down when it ends. Sold at Highpass Lodge. (Aurora Wings, from the Wingwright at level 70, fly without it.)' });
item('potion_heat', { type: 'consumable', name: 'Ember Ward Tonic', price: 55, rarity: 1, use: { effect: 'heat', dur: 120 }, desc: 'Shrug off volcano heat and wade through lava for 2 minutes; falling volcano rocks hurt half as much and do not burn. Sold at Cinder Outpost. (A Magmaward Helm is a heat shield for good.)' });
// ---- brews: timed potions in five grades (ids family_1 .. family_5). Each shows an aura on the hero while it works.
export const GRADES = [{ name: 'Minor', lvl: 1 }, { name: '', lvl: 20 }, { name: 'Greater', lvl: 40 }, { name: 'Superior', lvl: 60 }, { name: 'Legendary', lvl: 80 }];
export const gradeFor = (level) => (level >= 80 ? 4 : level >= 60 ? 3 : level >= 40 ? 2 : level >= 20 ? 1 : 0);
const GRADE_PRICE = [1, 3, 6, 9, 12]; // brew price per grade: about 6-8 monsters' coins at every grade
const pc = (v) => Math.round(v * 100) + '%';
// buff: the stat it raises (rpg.calcStats), v: value per grade, dur: seconds (grades last a little longer)
export const BREWS = {
  mend: { name: 'Mending Brew', buff: 'regen', v: [0.02, 0.025, 0.03, 0.035, 0.04], dur: 20, price: 24, icon: ['potM', '#5ad86a', '#d8ffd0'], txt: (v, d) => `Heals ${pc(v)} of your health every second for ${d} s.` },
  might: { name: 'Might Tonic', buff: 'atk', v: [0.15, 0.2, 0.25, 0.3, 0.4], dur: 90, price: 40, icon: ['elixir', '#ff6a3c', '#ffd0a0'], txt: (v, d) => `+${pc(v)} attack for ${d} s.` },
  iron: { name: 'Ironskin Tonic', buff: 'guard', v: [0.1, 0.14, 0.18, 0.22, 0.28], dur: 90, price: 40, icon: ['elixir', '#6a9ad8', '#d8e8ff'], txt: (v, d) => `Take ${pc(v)} less damage for ${d} s.` },
  swift: { name: 'Swiftness Brew', buff: 'speed', v: [0.15, 0.18, 0.22, 0.26, 0.3], dur: 60, price: 30, icon: ['potS', '#7af0ff', '#ffffff'], txt: (v, d) => `Run ${pc(v)} faster for ${d} s.` },
  focus: { name: 'Focus Brew', buff: 'cdr', v: [0.15, 0.2, 0.25, 0.3, 0.35], dur: 60, price: 45, icon: ['potM', '#a86aff', '#e8d8ff'], txt: (v, d) => `Skills recharge ${pc(v)} faster for ${d} s.` },
  keen: { name: 'Keen Eye Tonic', buff: 'crit', v: [8, 10, 12, 15, 20], dur: 90, price: 40, icon: ['elixir', '#ffd75e', '#fff6c0'], txt: (v, d) => `+${v}% critical hit chance for ${d} s.` },
  blood: { name: 'Lifeblood Draught', buff: 'lifesteal', v: [0.04, 0.05, 0.06, 0.08, 0.1], dur: 60, price: 45, icon: ['potS', '#c0203c', '#ffb0c0'], txt: (v, d) => `Your hits heal you for ${pc(v)} of the damage for ${d} s.` },
  rune: { name: 'Rune Oil', buff: 'elem', v: [0.1, 0.14, 0.18, 0.24, 0.3], dur: 90, price: 45, icon: ['drop', '#fff0b0', '#ffffff'], txt: (v, d) => `+${pc(v)} elemental damage for ${d} s.` },
  scholar: { name: 'Scholar\'s Tea', buff: 'xp', v: [10, 15, 20, 25, 30], dur: 300, price: 50, icon: ['potM', '#9fe0ff', '#ffffff'], txt: (v, d) => `+${v}% XP for ${Math.round(d / 60)} minutes.` },
  lucky: { name: 'Lucky Clover Tea', buff: 'coin', v: [15, 20, 25, 30, 40], dur: 300, price: 50, icon: ['potM', '#9ad84a', '#f2ff9a'], txt: (v, d) => `+${v}% coins from monsters for ${Math.round(d / 60)} minutes.` },
  flask: { name: 'Thunder Flask', blast: [3, 3.5, 4, 4.5, 5], price: 30, icon: ['bomb', '#4cc0ff', '#ffe066'], txt: (v) => `Throw it: a thunderclap hits every monster near you for ${Math.round(v * 100)}% of your attack.` },
};
export const BREW_IDS = [];
for (const k in BREWS) {
  const b = BREWS[k];
  for (let g = 0; g < 5; g++) {
    const id = `${k}_${g + 1}`, gr = GRADES[g], dur = b.dur ? Math.round(b.dur * (1 + 0.1 * g)) : 0;
    item(id, { type: 'consumable', name: (gr.name ? gr.name + ' ' : '') + b.name, price: b.price * GRADE_PRICE[g], rarity: Math.min(3, g), lvl: gr.lvl, brew: k, grade: g, icon: b.icon,
      use: b.blast ? { blast: b.blast[g] } : { buff: { [b.buff]: b.v[g], dur } }, desc: b.blast ? b.txt(b.blast[g]) : b.txt(b.v[g], dur) });
    BREW_IDS.push(id);
  }
}
// the brew a merchant / monster of this level hands out
export const brewId = (fam, level) => `${fam}_${gradeFor(level) + 1}`;
export const healId = (level) => ['potion_s', 'potion_m', 'potion_l', 'potion_xl', 'potion_xxl'][gradeFor(level)];
item('phoenix', { type: 'consumable', name: 'Phoenix Feather', price: 900, rarity: 3, use: { effect: 'phoenix', dur: 600 }, icon: ['feather', '#ff9a3c', '#ffd75e'], desc: 'For 10 minutes: if you are defeated, you rise again at once with half your health (once).' });
item('starfruit', { type: 'consumable', name: 'Starfruit', price: 40, rarity: 2, use: { buff: { xp: 20, dur: 300 } }, desc: '+20% XP for five minutes.' });
item('cactus_fruit', { type: 'consumable', name: 'Cactus Fruit', price: 7, use: { heal: 0.12 }, desc: 'Juicy. Restores 12% health.' });
item('glowcap', { type: 'consumable', name: 'Glowcap Stew', price: 30, rarity: 1, use: { heal: 0.4, buff: { speed: 0.15, dur: 60 } }, desc: 'Restores 40% health and quickens your step.' });
item('seed_wheat', { type: 'seed', name: 'Wheat Seeds', price: 4, crop: 'wheat', gives: 'wheat', grow: 150, yield: [3, 5], desc: 'Grows in a few minutes. Sells well in bulk.' });
item('seed_carrot', { type: 'seed', name: 'Carrot Seeds', price: 3, crop: 'carrot', gives: 'carrot', grow: 210, yield: [2, 4], desc: 'A healthy snack for the road.' });
item('seed_pumpkin', { type: 'seed', name: 'Pumpkin Seeds', price: 9, crop: 'pumpkin', gives: 'pumpkin', grow: 330, yield: [1, 3], desc: 'Slow, but worth it.' });
item('seed_starfruit', { type: 'seed', name: 'Starfruit Seeds', price: 16, rarity: 2, crop: 'starfruit', gives: 'starfruit', grow: 600, yield: [1, 2], desc: 'A rare crop from beyond the Rift.' });
const mat = (id, name, price, rarity = 0, desc = 'A material. Smiths use ore; merchants buy the rest.') => item(id, { type: 'material', name, price, rarity, desc });
mat('mat_pearl', 'Abyss Pearl', 120, 2, 'A glowing pearl from the Sunken Abyss. Merchants pay well for it.');
mat('mat_skystone', 'Skystone', 160, 2, 'A stone that floats a little above your hand. From the Sky Isles.');
mat('mat_magmacore', 'Magma Core', 320, 2, 'Still warm. Found deep in the Magma Heart.');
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
  ['antidote', 'carrot', 'seed_wheat', 'seed_carrot', 'seed_pumpkin', 'scroll_home', 'acc_vigor', 'boots_spring', 'helm_lantern'],
  ['antidote', 'scroll_home', 'acc_fang', 'acc_boots', 'acc_earth', 'mask_leaf'],
  ['antidote', 'scroll_home', 'acc_lens', 'acc_coin', 'acc_fire', 'boots_dune'],
  ['potion_breath', 'antidote', 'scroll_home', 'acc_water', 'seed_starfruit', 'mask_dive', 'boots_tide'],
  ['potion_fly', 'antidote', 'scroll_home', 'acc_wind', 'acc_tooth', 'helm_storm'],
  ['antidote', 'scroll_home', 'acc_glass', 'mount_wolf', 'helm_frost', 'boots_frost'],
  ['antidote', 'scroll_home', 'acc_emblem'],
  ['potion_heat', 'antidote', 'scroll_home', 'acc_fury', 'mount_drake', 'helm_magma', 'boots_ember'],
  ['antidote', 'mask_star'],
  ['antidote', 'glowcap', 'scroll_home', 'acc_lantern', 'helm_delver', 'mask_seer'],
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
    name: 'Dimension of Water', place: 'Port Coral', keeper: 'Captain Marlo', sky: [0.42, 0.74, 0.95], light: 1, elem: 'water', tag: 'The Sunken Sea: deep water, air domes and bubble trails',
    shard: 'Tide Shard', shardColor: '#3cc8ff',
    mobs: [
      { name: 'Reef Crab', model: 'crab', color: 0xd9573c, elem: 'water', drop: 'm_shell', atk: 'bite', armor: true, hp: 1.2, floorWalk: true },
      { name: 'Stinger Jelly', model: 'jelly', color: 0xd8a0ff, elem: 'water', immune: ['water'], drop: 'm_pearl', swim: true, atk: 'bite', hit: 'freeze' },
      { name: 'Drowned Sailor', model: 'sailor', color: 0x3a7a80, elem: 'water', drop: 'm_brine', atk: 'charge', floorWalk: true },
      { name: 'Tide Serpent', model: 'seaserpent', color: 0x2a8ac8, elem: 'water', drop: 'm_scale', night: true, atk: 'beam', swim: true },
    ],
    minis: [
      { name: "The Kraken's Claw", model: 'tentacle', color: 0x7a2a5a, accent: 0xff8ad8, elem: 'water', still: true, moves: ['slam', 'lob', 'slam', 'pull'], lair: 'a churning tide pool' },
      { name: 'Bosun Barnacle', model: 'sailor', color: 0x2a5a60, accent: 0xffd060, elem: 'water', moves: ['spin', 'lob', 'summon', 'charge'], summon: [2], lair: 'a sunken wreck' },
    ],
    boss: { name: 'Captain Brine, the Drowned Tyrant', model: 'captain', color: 0x2c6a78, accent: 0x9be8d8, elem: 'water', moves: ['lob', 'charge', 'summon', 'pull', 'lob'], volley: 3, summon: [2],
      arena: { name: 'Shipwreck Cove', ritual: 'waves', node: "Ship's Bell", text: "Ring the Ship's Bell in Shipwreck Cove and beat back his crew" } },
    hello: ['Ahoy! Welcome to Port Coral, the only dry land in the Sunken Sea.', 'Out past the lagoon the swell pulls you under, so you cannot breathe at the surface. Drink a Bubble Brew before you dive: it lasts two minutes. Take these three!', 'Follow the bubble trails: red buoys up top, blue lanterns on the sea floor. They lead to air bells and the big glass domes, where you can breathe again. The Bubble Tap on the dock gives one free brew a day.', 'My old captain, Brine, went down with his ship and came back wrong. Sink a few of his sea-spawn, then we talk.'],
    done: ['Ha! A true sailor. Here, take this.', "Brine's wreck lies in Shipwreck Cove, under a great glass dome. Ring the ship's bell there and his drowned crew will come first — beat them back and Brine himself will rise.", 'He throws cursed water and drags you in with his chain. Keep moving. The Temple of Water sits under its own dome too. And if you ever run out of air, a rescue bubble will carry you to safety, but only once every three minutes!'],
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
// step types: talk {npc} | kill {zone, n} | practice {n} | do {what: 'equip'|'skill'|'roll'|'map'|'shop'|'smith'} | trial {elem} | mini {zone, i} | boss {zone} | portal | jewel
// reward tokens: 'W:k' hero weapon tier k ('W:k+n': already enhanced +n), 'WG:k' guardian weapon, 'A:k' armour (hero's style) tier k, 'HEAL' the heal potion that
// matches the hero's level when the reward is handed out, or an item id (optionally 'id*n')
// step.unlock = skill slot (0..3) every hero gains when the step completes; step.ch = chapter index
export function buildQuest() {
  const S = [], part = (z, f) => Math.round(xpNeed(zoneLevel(z) + 3) * f * 1.15); // story xp: the backbone of levelling (docs/BALANCE.md)
  let ch = 0; const add = (o) => S.push({ ch, ...o });
  const short = (n) => n.split(',')[0];
  // chapter 1: Valley
  add({ type: 'talk', npc: 'elder', id: 'wake', text: 'Find Elder Rowan in his hall in the north of the walled city', xp: 15,
    lines: ['By the old stars... heroes, answering the call! And children of the Waking World among you.',
      'Long ago our world was one. Then Malgrath, the Void King, shattered it into ten dimensions and hid the Jewel of Dimension upon his throne.',
      'While he holds the Jewel the dimensions drift apart, the guardians rage, and no door leads home.',
      'But the wilds are dangerous. The city guards will not open the gates for a new hero until you have learned to fight.',
      'Go to Trainer Hale at the training yard in the north-east quarter. Come back to me when he says you are ready.'] });
  add({ type: 'talk', npc: 'trainer', id: 'trainer', unlock: 0, text: 'Visit Trainer Hale at the training yard in the north-east quarter of the city', xp: 25,
    lines: ['So you are the new heroes. Listen well.', 'Every creature belongs to an element. Water beats Fire, Fire beats Wind, Wind beats Earth, Earth beats Water. Hit a monster with the element that beats it and you do one and a half times the damage!',
      'You begin with one element. Four temples hide in the world — each trial you pass teaches you a new one. Pass all four and you will Awaken.',
      'Monsters fight in many ways: some bite, some charge, some shoot from afar. Watch for red marks on the ground — that is where a big attack will land. Roll out of the way!',
      'Now — your first skill. Every hero has four, and I will teach you the first one today.',
      'Words are cheap, so let us see it in action! I will call up some practice monsters in the yard. Hit them with your new skill.'] });
  add({ type: 'practice', npc: 'trainer', id: 'practice', n: 3, text: 'Defeat Trainer Hale\'s practice monsters with help from your new skill', xp: 20, sp: 2,
    lines: ['Ha! That is how it is done.', 'Fights earn XP for levels, and SP for skills. I have given you two skill points — open Skills and spend one to make your skill stronger.',
      'One more thing: when you see red marks on the ground, a big attack is coming. Roll out of the way! Practise your roll now.',
      'Come back any time you want a practice fight. My monsters do not bite very hard.'] });
  add({ type: 'do', what: 'skill', id: 'skill', text: 'Open Skills and spend a skill point', xp: 10 });
  add({ type: 'do', what: 'roll', id: 'roll', n: 3, text: 'Practise your dodge roll three times (the ROLL button, or C)', xp: 10 });
  add({ type: 'talk', npc: 'elder', id: 'armour', text: 'Return to Elder Rowan in his hall', xp: 30, items: ['A:0', 'W:0+1', 'potion_s*3'],
    lines: ['Trainer Hale tells me you are a quick learner!', 'Take this armour, and this sharpened weapon. A hero is only as good as their gear.', 'And these potions: drink one when you are hurt.'] });
  add({ type: 'do', what: 'equip', id: 'equip', text: 'Open your Bag and put on your new armour and weapon', xp: 15 });
  add({ type: 'do', what: 'map', id: 'map', text: 'Open your map (tap the round minimap, or press M) to see where you have been', xp: 10 });
  add({ type: 'kill', zone: 0, n: 4, id: 'firstHunt', text: 'The city gates are open for you! Defeat monsters in the meadows outside the walls', xp: 25 });
  add({ type: 'talk', npc: 'elder', id: 'ready', unlock: 1, text: 'Return to Elder Rowan', xp: 30, coins: 60, items: ['ore_copper*2'],
    lines: ['Well done! You have a hero\'s heart — and I can see a second skill waking inside you. Try it on the next monster you meet.', 'Before the real danger: buy potions from Tilly, and let Brenna sharpen your weapon.', 'Take these coins and this copper ore. Brenna needs ore to work.'] });
  add({ type: 'do', what: 'shop', id: 'shop', text: 'Visit Tilly the Trader at the market: buy a potion, sell something you don\'t need', xp: 20, coins: 10 });
  add({ type: 'do', what: 'smith', id: 'smith', text: 'Ask Brenna the Smith to make your weapon stronger', xp: 20 });
  add({ type: 'talk', npc: 'elder', id: 'guardians', text: 'Speak with Elder Rowan about the guardians', xp: 30, items: ['scroll_home'],
    lines: ['Every dimension has a guardian, twisted by Malgrath\'s shadow. Even ours: King Gloop, the Great Slime, has woken in Slime Hollow.',
      'Each guardian is called in its own way. Ours wakes when the Old Bell in the Hollow rings.',
      'And every land has fierce mini bosses too — Big Bertha the giant boar has been flattening our farms!',
      'Deal with Bertha, then ring the bell. Touch every waystone you pass: they are linked, and you can travel between them in a blink.'] });
  add({ type: 'mini', zone: 0, i: 0, id: 'bertha', text: 'Defeat Big Bertha at her hog wallow in the meadows (marked on your map)', xp: part(0, 0.8), sp: 1, coins: 40 });
  add({ type: 'boss', zone: 0, unlock: 2, id: 'gloop', text: 'Ring the Old Bell in Slime Hollow and defeat King Gloop, the Great Slime', xp: part(0, 1.4), sp: 3, coins: 80, items: ['WG:0', 'HEAL*3'] });
  add({ type: 'talk', npc: 'elder', id: 'gloopTold', text: 'Tell Elder Rowan that King Gloop is beaten', xp: part(1, 0.2), items: ['potion_s*3'],
    lines: ['Ha! The whole city heard that bell — and then the splat!',
      'And look — a royal herald has been waiting for you all morning. King Aldric himself asks for the heroes who beat King Gloop.',
      'The castle stands in the middle of the city. Climb to the Throne Room at the very top. Do not keep a king waiting!'] });
  add({ type: 'talk', npc: 'king', id: 'king1', text: 'Climb the castle to the Throne Room and meet King Aldric', xp: part(1, 0.2), coins: 60,
    lines: ['So these are the heroes of the bell! Come closer. Forgive an old king his tired eyes.',
      'Three nights ago a shadow came through my daughter\'s window. Princess Elara is gone. My guards found only black feathers and the smell of deep caves.',
      'Elara loved the magical creatures of the Grove. She was raising eight rare eggs there — and this morning, the moment the bell rang, they began to hatch.',
      'Keeper Fen says the hatchlings are calling for heroes. Go to the Companion Grove in the city. If one chooses you, keep it close. Perhaps together you can find my girl.'] });
  add({ type: 'talk', npc: 'petkeeper', id: 'adopt', pet: true, text: 'Visit Keeper Fen at the Companion Grove and meet your Companion', xp: part(1, 0.2), items: ['pet_treat*5'],
    lines: ['Shh — listen. Do you hear that little cracking? This egg has been waiting for you.',
      'There! A Companion has chosen you. It will follow you, fight beside you, and grow stronger with every battle.',
      'Feed it treats and bring it to the training ring here to make it grow. Grown companions learn new tricks. Open the Companion page to see them.',
      'Now: the Elder says eight guardians in eight dimensions each hold a shard. Bring all eight home and the Rift Gate will open the way to Malgrath.',
      'Start with the road east, to the Dimension of Woods. And if you hear anything about the princess... the Queen will want to know.'] });
  // chapters 2..9
  const unlockAt = { 1: 3 }; // the Ultimate wakes when the Woods guardian falls
  for (ch = 1; ch < 9; ch++) {
    const z = STORY[ch], zi = ZONE_INFO[z], keeper = 'keeper' + z, mini = zi.minis[0], boss = zi.boss;
    add({ type: 'talk', npc: keeper, zone: z, text: `Travel to ${zi.place} in the ${zi.name} and speak with ${zi.keeper}`, xp: part(z, 0.3), lines: zi.hello, ...(z === 3 ? { items: ['potion_breath*3'] } : {}) }); // Marlo's three Bubble Brews for the Sunken Sea
    add({ type: 'kill', zone: z, n: 6, text: `Defeat monsters in the ${zi.name}`, xp: part(z, 0.4) });
    add({ type: 'talk', npc: keeper, zone: z, text: `Return to ${zi.keeper} at ${zi.place}`, xp: part(z, 0.6), coins: 30 + ch * 40, sp: 1, items: ['W:' + ch, 'HEAL*2'], lines: zi.done });
    if (z === 1) add({ type: 'trial', elem: 'earth', zone: 1, text: 'Find the Temple of Earth in the Woods and pass its trial (touch the temple altar)', xp: part(1, 0.6), sp: 1 });
    add({ type: 'mini', zone: z, i: 0, text: `Defeat the mini boss ${short(mini.name)} at ${mini.lair} (marked on your map)`, xp: part(z, 0.8), sp: 1, coins: 40 + ch * 30 });
    add({ type: 'boss', zone: z, text: `${boss.arena.text}, then defeat ${boss.name}`, xp: part(z, 1.4), sp: 3, coins: 60 + ch * 50, ...(unlockAt[z] !== undefined ? { unlock: unlockAt[z] } : {}),
      items: ['WG:' + ch, ...(z === 2 ? ['mount_strider'] : []), ...(ch % 2 === 0 ? ['A:' + ch] : [])] });
  }
  // chapter 10: Shadow
  ch = 9;
  const zs = ZONE_INFO[8];
  add({ type: 'talk', npc: 'elder', text: 'Bring the eight shards to Elder Rowan in Valley Village', xp: part(8, 0.4), sp: 3, items: ['HEAL*3', 'A:9'],
    lines: ['All eight... I never thought I would live to see them together again.', 'Listen — the Rift Gate is humming. It will carry you to the Dimension of Shadow, to Malgrath\'s throne.',
      'His creatures wear every element in turn, and so does he. Watch his colour and answer it.', 'Go with all our hope, heroes of the dimensions.'] });
  add({ type: 'portal', text: 'Step through the Rift Gate in the village plaza' });
  add({ type: 'talk', npc: 'keeper8', zone: 8, text: 'Find Warden Sol at Rift Landing', xp: part(8, 0.3), lines: zs.hello });
  add({ type: 'kill', zone: 8, n: 6, text: 'Defeat the creatures of the Void', xp: part(8, 0.4) });
  add({ type: 'talk', npc: 'keeper8', zone: 8, text: 'Return to Warden Sol', xp: part(8, 0.6), sp: 1, items: ['W:9', 'HEAL*3'], lines: zs.done });
  add({ type: 'mini', zone: 8, i: 0, text: `Defeat ${zs.minis[0].name} at ${zs.minis[0].lair}`, xp: part(8, 0.8), sp: 1 });
  add({ type: 'boss', zone: 8, text: `${zs.boss.arena.text}, then defeat Malgrath, the Void King`, xp: part(8, 1.6), sp: 5, items: ['WG:9'] });
  add({ type: 'jewel', text: 'Claim the Jewel of Dimension' });
  // story catch-up (rpg.storyXp): the level a hero who plays the chapter normally has when the step is done. A hero below
  // it gets more story XP, so a player who only follows the quest box still meets each guardian near its level.
  const LV = { talk: 3, kill: 3, trial: 4, mini: 6, boss: 10 };
  S.forEach((s, i) => { if (s.ch < 1 || LV[s.type] === undefined) return; const z = STORY[s.ch], back = s.type === 'talk' && S[i - 1] && S[i - 1].type === 'kill';
    s.lv = zoneLevel(z) + (back ? 4 : LV[s.type]); });
  return S;
}
// chapter titles for the quest manager
export const CHAPTER_NAMES = STORY.map((z, c) => `Chapter ${c + 1}: ${ZONE_INFO[z].name.replace('Dimension of ', 'The ')}`);

// ------------------------------------------------------------------ side quests (tracked per player)
// type: collect {item,n} | mini {zone,i} | harvest {n} | chests {n} | elements {n} | bounties {n}
// req: id of a side quest that must be finished first; lvl: level needed to be offered it
const MINI_ACC = ['acc_vigor', 'acc_boots', 'acc_lens', 'acc_water', 'acc_wind', 'acc_glass', 'acc_emblem', 'acc_fury', 'acc_heart', 'acc_tooth']; // by zone id (Caves: not the Lantern, Ossie's own quest gives that)
// ------------------------------------------------------------------ special areas: places you only survive with a potion
// codes in main.js: 20, 21 = the two species, 22 = the titan (a boss that is not the dimension's guardian)
export const SPECIAL = {
  3: { area: 'abyss', potion: 'potion_breath', accessory: 'acc_pearl', material: 'mat_pearl',
    mobs: [
      { name: 'Gloomlure Angler', lair: 'Sunken Abyss', model: 'anglerfish', color: 0x2a3550, accent: 0x9ff0ff, elem: 'water', atk: 'bite', alt: 'charge', altCd: 6, swim: true, hp: 1.3, drop: 'mat_pearl' },
      { name: 'Volt Eel', lair: 'Sunken Abyss', model: 'volteel', color: 0x2e5f7a, accent: 0xfff26a, elem: 'wind', atk: 'charge', alt: 'beam', altCd: 7, swim: true, hp: 1.1, drop: 'mat_pearl' },
    ],
    boss: { name: 'Mawdeep, the Trench Leviathan', lair: 'Sunken Abyss', model: 'leviathan', color: 0x1d3b5c, accent: 0x6ff7ff, elem: 'water', swim: true, moves: ['charge', 'beam', 'summon', 'pull', 'charge'], summon: [20, 21] } },
  4: { area: 'sky', potion: 'potion_fly', accessory: 'acc_feather', material: 'mat_skystone',
    mobs: [
      { name: 'Galewing Roc', lair: 'Sky Isles', model: 'stormroc', color: 0x8fa6c8, accent: 0xffffff, elem: 'wind', atk: 'swoop', alt: 'spread', altCd: 6, fly: 'fly', sky: true, drop: 'mat_skystone' },
      { name: 'Puffcloud Sprite', lair: 'Sky Isles', model: 'puffsprite', color: 0xeef4ff, accent: 0xffe066, elem: 'wind', atk: 'shot', fly: 'float', sky: true, small: true, drop: 'mat_skystone' },
    ],
    boss: { name: 'Stormcrown, the Thunder Roc', lair: 'Sky Isles', model: 'thunderroc', color: 0x4a5a8a, accent: 0xffe066, elem: 'wind', fly: 'fly', sky: true, moves: ['swoop', 'beam', 'summon', 'spread', 'swoop'], summon: [21, 20] } },
  7: { area: 'magma', potion: 'potion_heat', accessory: 'acc_ember', material: 'mat_magmacore',
    mobs: [
      { name: 'Cinder Slug', lair: 'Magma Heart', model: 'cinderslug', color: 0x5a2a1a, accent: 0xff7a1a, elem: 'fire', atk: 'lob', alt: 'bite', altCd: 5, armor: true, hp: 1.4, lavaproof: true, drop: 'mat_magmacore' },
      { name: 'Ember Drakeling', lair: 'Magma Heart', model: 'emberdrake', color: 0xc0401a, accent: 0xffc040, elem: 'fire', atk: 'breath', fly: 'fly', lavaproof: true, drop: 'mat_magmacore' },
    ],
    boss: { name: 'Pyrrhus, the Molten Colossus', lair: 'Magma Heart', model: 'moltencolossus', color: 0x3a2a28, accent: 0xff6a10, elem: 'fire', lavaproof: true, moves: ['slam', 'lob', 'summon', 'beam', 'slam'], summon: [20, 21] } },
};

export const SIDE = [
  { id: 'farm1', giver: 'v1', name: 'Green Thumbs', type: 'harvest', n: 3, text: 'Harvest 3 crops from the village farm plots', reward: { xp: 60, sp: 1, items: ['seed_pumpkin*3', 'seed_carrot*3'] },
    lines: ['Monsters trampled my field! Take these seeds — plant them in the soil plots in the fenced field.', 'Crops keep growing while you adventure. Come back, harvest them, and eat or sell what you grow.'], give: ['seed_wheat*4'], done: ['A fine harvest! Farming pays: every crop gives XP, and steady farmers earn skill points too.'] },
  { id: 'farm2', giver: 'v1', req: 'farm1', name: 'Master Farmer', type: 'harvest', n: 20, text: 'Harvest 20 crops', reward: { xp: 900, sp: 2, coins: 300, items: ['seed_starfruit*3'] },
    lines: ['You have the knack! Twenty more harvests and I will call you a master farmer.'], done: ['A master farmer! Take these — starfruit seeds, from beyond the Rift.'] },
  { id: 'chests1', giver: 'v2', name: 'Treasure Hunter', type: 'chests', n: 5, text: 'Open 5 treasure chests anywhere in the world', reward: { xp: 120, coins: 120, items: ['acc_coin'] },
    lines: ['Gran says every little shrine hides a chest! I bet you can\'t find five.'], done: ['FIVE?! You\'re the best treasure hunter ever. Here — my lucky coin.'] },
  { id: 'chests2', giver: 'v2', req: 'chests1', name: 'Treasure Legend', type: 'chests', n: 25, text: 'Open 25 treasure chests', reward: { xp: 2500, sp: 3, coins: 900, items: ['HEAL*3'] },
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
    if (z !== 8) out.push({ id: 'mat' + z, giver: 'merchant' + z, name: `Supplies for ${zi.place}`, type: 'collect', item: m.drop, n: 6, zone: z, text: `Bring 6 ${itemName} to the merchant at ${zi.place} (${m.name}s drop them)`, reward: { xp: x(0.5), coins: 40 + c * 60, items: ['HEAL*2'] },
      lines: [`Business is slow with monsters about. Bring me six ${itemName} and I will make it worth your while.`], done: ['Perfect quality! A pleasure doing business.'] });
    out.push({ id: 'mini' + z, giver: scout, name: `Hunt: ${mini.name.split(',')[0]}`, type: 'mini', zone: z, i: 1, n: 1, text: `Defeat the mini boss ${mini.name} at ${mini.lair} in the ${zi.name}`, reward: { xp: x(1), sp: 2, coins: 50 + c * 60, items: [MINI_ACC[z]] },
      lines: [`A beast called ${mini.name} has made its home in ${mini.lair} near here. It is no ordinary monster.`, 'Bring friends if you have them. I have marked it on your map.'], done: [`${mini.name.split(',')[0]} is gone? The whole camp owes you.`] });
    return out;
  }),
];

// ------------------------------------------------------------------ party quests (progress only while 2+ heroes play together)
// type is the party counter that counts toward it: kills, combos, rifts, riftZones, vaults, revives, bosses, minis
// reward.xpF: the XP is that many of the hero's current level bars (so a low hero is not rocketed up 20 levels)
export const PARTY_QUESTS = [
  { id: 'p_kills1', name: 'Better Together', type: 'kills', n: 30, text: 'Defeat 30 monsters with a friend beside you', reward: { xpF: 0.3, coins: 150, sp: 1, items: ['HEAL*3'] } },
  { id: 'p_combo1', name: 'Elemental Duet', type: 'combos', n: 5, text: 'Trigger 5 element combos: two heroes hit the same monster with two different elements', reward: { xpF: 0.4, sp: 1, items: ['elixir_atk*2'] } },
  { id: 'p_revive', name: 'No Hero Left Behind', type: 'revives', n: 3, text: 'Revive a fallen friend 3 times', reward: { xpF: 0.4, sp: 1, items: ['acc_bond'] } },
  { id: 'p_vault1', name: 'Twin Seals', type: 'vaults', n: 1, text: 'Open a Twin Seal vault: two heroes stand on its two rune plates at once', reward: { xpF: 0.6, sp: 2, coins: 400 } },
  { id: 'p_rift1', name: 'Into the Storm', type: 'rifts', n: 1, text: 'Close a Storm Rift together (touch a Rift Stone with 2+ heroes nearby)', reward: { xpF: 0.7, sp: 2, items: ['acc_storm'] } },
  { id: 'p_mini', name: 'Pack Hunters', type: 'minis', n: 5, text: 'Defeat 5 mini bosses as a party', reward: { xpF: 1.0, sp: 2, coins: 800, items: ['HEAL*3'] } },
  { id: 'p_boss', name: 'Guardian Breakers', type: 'bosses', n: 3, text: 'Defeat 3 guardians as a party (rematches count)', reward: { xpF: 1.2, sp: 3, coins: 1500 } },
  { id: 'p_kills2', name: 'Unstoppable Team', type: 'kills', n: 300, text: 'Defeat 300 monsters together', reward: { xpF: 1.5, sp: 3, coins: 3000, items: ['elixir_atk*3', 'elixir_guard*3'] } },
  { id: 'p_combo2', name: 'Perfect Harmony', type: 'combos', n: 50, text: 'Trigger 50 element combos', reward: { xpF: 1.8, sp: 4, items: ['acc_rift'] } },
  { id: 'p_vault2', name: 'Vault Raiders', type: 'vaults', n: 6, text: 'Open 6 Twin Seal vaults', reward: { xpF: 2.0, sp: 3, items: ['acc_twin'] } },
  { id: 'p_rift2', name: 'Stormchasers', type: 'riftZones', n: 5, text: 'Close Storm Rifts in 5 different dimensions', reward: { xpF: 3.0, sp: 5, items: ['acc_heart'] } },
];

export const NPC_NAMES = {
  arenamaster: 'Arena Master Brutus',
  inn1: 'Hazel the Innkeeper', inn2: 'Omar the Innkeeper', inn3: 'Marlo the Innkeeper', inn4: 'Greta the Innkeeper', inn5: 'Pip the Innkeeper', inn6: 'Ingrid the Innkeeper', inn7: 'Opal the Innkeeper', inn8: 'Cinder the Innkeeper', inn9: 'Nell the Innkeeper',
  elder: 'Elder Rowan', smith: 'Brenna the Smith', wingwright: 'Aeris the Wingwright', inn: 'Mira the Innkeeper', merchant0: 'Tilly the Trader', stable: 'Stablemaster Jory', trainer: 'Trainer Hale',
  v1: 'Farmer Tobin', v2: 'Little Pip', v3: 'Old Wren', v4: 'Guard Dunn', v5: 'Baker Suli',
  merchant1: 'Pedlar Ivo', merchant2: 'Trader Samir', merchant3: 'Chandler Nell', merchant4: 'Outfitter Greta', merchant5: 'Furrier Kai', merchant6: 'Gemcutter Rin', merchant7: 'Quartermaster Vol', merchant8: 'Wanderer Nyx', merchant9: 'Tinker Bolt',
  keeper8: 'Warden Sol', keeper9: 'Lampwright Ossie',
  king: 'King Aldric', queen: 'Queen Maren', princess: 'Princess Elara', princessCell: 'Princess Elara', captain: 'Captain Roderick', mage: 'Court Mage Elowen', cook: 'Royal Cook Bertram', maid: 'Maid Posy', petkeeper: 'Keeper Fen',
  guardN: 'Gate Guard Hollis', guardS: 'Gate Guard Bree', guardE: 'Gate Guard Oswin', guardW: 'Gate Guard Tamsin', knight1: 'Sir Gareth', knight2: 'Dame Isolde',
  scout1: 'Scout Bram', scout2: 'Scout Laila', scout3: 'Scout Finn', scout4: 'Scout Astrid', scout5: 'Scout Niko', scout6: 'Scout Mei', scout7: 'Scout Dax', scout8: 'Scout Vex', scout9: 'Scout Pell',
};
export const VILLAGERS = {
  v1: ['Plant seeds in the soil plots and come back later. Crops grow even while you are away.'],
  v2: ['I\'m going to be a hero too, when I\'m bigger!'],
  v3: ['Roads lead from the plaza to every dimension. Stay on them and you will not get lost.', 'Under the mountains there are caves so deep the sun has never seen them. Take a light — or a friend.'],
  v4: ['Monsters grow bolder at night — more of them, and nastier kinds. But they give more XP, too.', 'If a friend falls in battle, stand beside them for a moment and they will get back up.', 'Heard of the Storm Rifts? Strange stones in every land. They only open for two or more heroes together.'],
  guardN: ['The North Gate. The road to the mountains and the frost starts here.', 'Inside the walls no monster may tread — and no one may dig. King\'s orders.'],
  guardS: ['The South Gate. Salt on the wind — the sea is that way.', 'Fishing boats used to come up the river. Now it is mostly monsters.'],
  guardE: ['The East Gate. The Woods lie east, then the Sands.', 'Keep your companion close out there. They are braver than they look.'],
  guardW: ['The West Gate. Beyond it — the wilds, and Slime Hollow.', 'At night the bridge lanterns light themselves. Mage Elowen\'s doing.'],
  knight1: ['The castle is open to all heroes. The King insists.', 'Climb all the way up for the Throne Room. Mind the stairs — they are older than me.'],
  knight2: ['Princess Elara trained with us every morning. She was the best of us with a bow.', 'If you find who took her, save some of the fight for me.'],
  maid: ['The princess\'s room is on the royal floor. We have not touched a thing.', 'She left the Grove eggs in Keeper Fen\'s care. She always said they would choose real heroes one day.'],
  princess: ['Thank you, heroes. The castle feels like home again.', 'Look after your Companion — it was my favourite egg, you know. All of them were my favourite.'],
  v5: ['Dig with your tool and you can carry blocks to build with. Ore, herbs and crystals go to your bag instead — merchants pay for those.', 'There are old vaults out there with two rune plates outside. My grandpa said they open only when two friends stand on them at once.'],
};

// ------------------------------------------------------------------ guide (in-game help)
export const GUIDE = [
  { title: 'Your goal', body: ['Malgrath the Void King shattered the world into ten dimensions. Every dimension has a guardian; eight of them hold a shard.', 'Follow the QUEST box: help each camp keeper, beat the mini boss, then call the guardian at its arena — every guardian is called in its own way (ring a bell, light braziers, break seals...). Eight shards open the Rift Gate in Valley Village; beyond it wait Malgrath and the Jewel of Dimension.', 'The gold dot on your minimap points to your current quest. Open Quests (J) to see the whole story, side quests and party quests.'] },
  { title: 'Controls',
    touch: ['Left stick: move — push it all the way to sprint.', 'Drag the right half of the screen to look around.', 'ATTACK uses the selected slot: weapon, dig tool or a block to place. Tap the slots at the top to switch.', 'Hold the gold POWER button to charge a power attack: a ring fills around your hero. Let go when it is half or completely full. Holding ATTACK keeps doing quick attacks.', 'JUMP, ROLL (a quick dodge that avoids damage), the three SKILL buttons and ULT are on the right.', 'The round element button switches your element. HEAL drinks a potion. The gold button talks, opens and uses things nearby.', 'Bag, Skills, Quests and Guide are in the Menu.', 'The two gold quick slots next to your skills use any item you pin to them: open the Bag, tap an item and choose Quick slot 1 or 2.', 'Menu → Controls: pick Classic, Easy (the camera follows you by itself) or Tap to go, and turn on auto-aim (hold ATTACK to lock on to the nearest monster).'],
    desk: ['WASD move · Shift sprint · Space jump · Mouse look · Left click attack / dig / place', 'Ctrl or C: dodge roll (avoids damage for a moment)', 'Hold the right mouse button to charge a power attack; let go when the ring is half or completely full (holding the left button keeps doing quick attacks)', '1 2 3: skills · 4 or R: Ultimate · 5 6: quick slots · Tab or Z: switch element', 'Q potion · E interact · H mount · B bag · K skills · J quests · M map · G guide · Esc menu', 'Mouse wheel or [ ]: change slot (weapon, dig tool, blocks) · V first person', 'Esc → Controls: Mouse camera or Auto camera, camera speed, and auto-aim (hold the mouse button to lock on to the nearest monster)'] },
  { title: 'Levels, XP and SP', body: ['Defeating monsters, finishing quests, opening chests and harvesting crops all give XP. Fill the bar to gain a level: more health and attack, and 1 SP (2 SP every fifth level). The highest level is 100.', 'SP are Skill Points. Spend them in the Skills screen to rank up your skills — up to rank 10, and each rank looks and hits bigger — or to buy passive talents. Higher ranks need a higher level.', 'You also earn SP from guardians, mini bosses, bounties, party quests and many side quests.', 'Trainer Hale teaches your first skill. The second wakes after your first hunt outside the walls, King Gloop\'s fall awakens the third, and your Ultimate awakens when the guardian of the Woods falls.'] },
  { title: 'Monsters', body: ['Every dimension has its own monsters, and they fight in different ways. Some bite, some charge or leap at you, some shoot, lob or breathe from afar.', 'A red mark on the ground shows where a big attack will land: roll or run out of it!', 'Watch for tricks: webs and ice slow you, poison and burns hurt over time, some monsters burrow, turn invisible, hide behind a shield or explode when they fall.', 'Each dimension also has two mini bosses in their dens (red ✖ on the map) and a guardian. Guardians and mini bosses can be fought again for more loot.'] },
  { title: 'The four elements', body: ['Water beats Fire. Fire beats Wind. Wind beats Earth. Earth beats Water.', 'Hit a monster with the element that beats it for big "Weak!" damage. Hit it with the element it beats and it resists. A few monsters are immune to their own element.', 'A monster\'s element shows as a coloured mark on its health bar. Switch your element to match the fight — your attacks and skills change colour with it. A weakness hit also breaks monster shields.', 'You start with one element. Each temple trial you pass (Earth in the Woods, Fire in the Sands, Water at sea, Wind on the peaks) teaches a new one. Pass all four trials to Awaken: more health and power, a mightier Ultimate and a halo of all four elements.', 'Each element also has a side effect: Fire burns, Water chills and slows, Earth staggers, Wind knocks back and exposes.'] },
  { title: 'Gear, bag and storage', body: ['Your bag starts with 30 slots and grows by 10 more at every 10 levels (40 at level 10, 50 at level 20, up to 130).', 'Open your Bag to equip a weapon, armour and a charm (a ring or amulet). Each has its own bonuses — crit, speed, lifesteal, elemental power or resistance — so swap gear to suit the dimension you are in.', 'Your hero also wears a helmet, a mask, boots and wings, and you can see them on your hero. They give powers: a lamp for dark caves, goggles to breathe underwater, a heat shield for the volcano, boots that walk on water... Read what each one does in the Bag. Camp merchants sell the gear that suits their land.', 'Gear comes in ten tiers, one per dimension; better tiers need a higher level. Guardians drop their own powerful weapons.', 'Brenna the Smith in the village enhances weapons and armour (+1 to +10) for coins and ore. Enhanced weapons glow and grow, and at +3, +5, +7 and +10 your normal attack learns a new trick (look at the weapon in your Bag).', 'Your bag holds 30 stacks. Storage chests at the inn and in every camp share one big stash.'] },
  { title: 'Wings', body: ['Every hero earns wings at level 30. With wings you can double jump: press JUMP again in the air. Hold JUMP while falling to float down gently.', 'Aeris the Wingwright, next to the smithy in Valley City, makes your wings grow: Zephyr Wings (level 50) glide, Aurora Wings (level 70) fly — tap JUMP a third time in the air to take off — and Celestial Wings (level 90) fly as long as you like. She needs coins and materials: feathers, gems and Skystones from the Sky Isles.', 'Until your wings can fly, a Cloudwalk Draught still lifts you into the sky. Wings cannot fly in the arena.'] },
  { title: 'Coins and merchants', body: ['Monsters, chests, bounties and quests give coins. Every camp has a merchant with gear for that dimension, potions, antidotes and more — and they buy whatever you do not need.', 'Dig ore veins, herb bushes and crystals with your dig tool: they go into your bag as materials to sell or use at the smith. The caves hold the richest ore.', 'Bounty boards in the village and camps offer repeatable hunts for coins, XP and SP — a good way to grow stronger.'] },
  { title: 'Travel and places', body: ['Roads from the village plaza lead to every dimension; bridges cross rivers and seas. The Caves are entered from the Mountains.', 'Touch every waystone you find. From any waystone you can travel instantly to any other you have touched.', 'Each land has its own tricks: giant mushrooms bounce you high in the Woods, quicksand slows you in the Sands, wind vents throw you upward in the Mountains, ice is slippery in the Frost, prism pads teleport you in the Crystal hollows, lava geysers erupt in the Lava fields, and in the Shadow you jump twice as high.', 'A Waystone Scroll takes you back from anywhere. A mount makes long roads short.'] },
  { title: 'Companions and mounts', body: ['After King Gloop falls, Keeper Fen in the Companion Grove gives you a Companion. It fights beside you and grows with every battle.', 'Feed it treats and train it at the Grove ring. At level 10 and 25 it grows bigger and learns new tricks. Open the Companion page to see them.', 'Mounts make long roads short. Stablemaster Jory lends you a strider for 5 Tough Hides. Faster mounts are sold in the Frost and Lava camps.'] },
  { title: 'Secret places and the arena', body: ['Three places need a potion to survive: the Sunken Abyss (Bubble Brew), the Sky Isles (Cloudwalk Draught) and the Magma Heart (Ember Ward Tonic). Each hides a titan, stronger than any guardian. Bring friends and plenty of potions.', 'Beaten guardians can be called again for a rematch after a short rest.', 'From level 30, the Arena Master in Valley City sends you, or your whole party, to the Battle Arena: 150 stages of ever stronger bosses. Losing there costs nothing.'] },
  { title: 'Rest and healing', body: ['The bunks in the Heroes\' Hall in Valley City are free and heal you fully, and a splash in the city fountain heals you too. Camp inns rent a bed for a few coins (full health), and outposts have a free bedroll (half your health). Levelling up heals you fully too.', 'Potions heal in a pinch; antidotes cure poison, burns and slows; food from the farm heals as well.', 'If your health runs out you wake by the fountain in Valley City, or at the last inn where you rented a bed, and lose a few coins. You never lose items.'] },
  { title: 'Farming', body: ['The fenced field in Valley Village has soil plots. Plant seeds (buy them from Tilly the Trader), then come back later: crops keep growing while you adventure, even when you are not playing.', 'Harvest for food, coins and XP. Every 8 harvests earns a skill point.'] },
  { title: 'Playing as a party', body: ['Invite friends from Menu > Players & party. Up to five heroes play together; the party shares the story quest, kills and rewards. If the host is further in the story, joining moves your story forward to theirs.', 'Party quests (in the Quests screen) only count while two or more heroes play together.', 'Storm Rifts: a Rift Stone in every dimension opens only for two or more heroes. Survive three waves and the Rift Horror for rare loot found nowhere else.', 'Twin Seal vaults: two heroes stand on the two rune plates at the same moment to open the door and the treasure inside.', 'Element combos: when two heroes hit the same monster with two different elements within 4 seconds, it explodes with bonus damage.', 'Hero combos: one hero\'s skill sets a monster up, a friend\'s skill sets it off. Nerissa soaks it (Steam Burst with a fire skill, Deep Freeze with Yuki). Yuki frosts it (Shatter Quake with Leo or Kael). Ignis sets it burning (Wildfire with Luna: the fire spreads). Rokh marks it (Spotlight with Zia: it jumps to every marked monster). Leo and Kael launch it (Sky Slam with Rokh or Luna).', 'If a friend is down, stand next to them for three seconds to revive them. Guardians grow tougher with more heroes, and give better loot.'] },
];
// (the old tip cards live on as Quill's facts in js/lessons.js)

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
    { cam: 'zone0', text: 'In Valley City, Elder Rowan lit the Beacon of Calling. Its light crossed every dimension, and heroes from everywhere followed it.' },
    { cam: 'flash', text: 'The King gave each hero a little house inside the city walls. Alone, each of them would fall. Together, they might just mend the world...' },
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

// ------------------------------------------------------------------ companions (one magical pet per hero, adopted at the Companion Grove)
// ability kinds main.js knows: bite (melee hit) | bolt (ranged hit) | chain | charge | aoe | mark | shield | guard | heal | cdr | pounce
// st: status on hit (stun | slow | burn | knock | mark | dazzle); aura: stat bonus while the companion is out (+per 10 companion levels)
export const PET_MAX = 50;
export const petNeed = (l) => Math.round(50 + 18 * l + 1.6 * l * l);
export const petStage = (l) => (l >= 25 ? 2 : l >= 10 ? 1 : 0);
export const PET_STAGES = ['Hatchling', 'Young', 'Grown'];
export const petAtk = (l) => 5 + 2.4 * l + 0.035 * l * l;   // base damage of a companion hit at level l
export const PET_TRAIN_CD = 600;                            // seconds between training sessions
export const COMPANIONS = {
  pebble: { name: 'Stone Armadillo', hero: 'leo', elem: 'earth', color: '#b89a6a', desc: 'A round little digger with a shell like river stones. It rolls into fights and shields its friend with stone.', aura: { def: 3 },
    abilities: [
      { lvl: 1, kind: 'bite', name: 'Pebble Nip', desc: 'Nips at your target.', mul: 1, cd: 1.4 },
      { lvl: 5, kind: 'charge', name: 'Rock Roll', desc: 'Curls into a ball and rolls into a foe, stunning it.', mul: 2.4, cd: 9, st: 'stun' },
      { lvl: 15, kind: 'shield', name: 'Stone Skin', desc: 'Covers you in stone: a shield worth 12% of your health.', amt: 0.12, cd: 22 },
      { lvl: 30, kind: 'aoe', name: 'Tremor', desc: 'Stamps the ground: damages and stuns everything near it.', mul: 2.2, r: 4.5, cd: 16, st: 'stun' }] },
  skyclaw: { name: 'Griffin Chick', hero: 'kael', elem: 'earth', color: '#e0b860', desc: 'Half eagle, half lion, all heart. It dives from above and guards its friend with its wings.', aura: { hp: 30 },
    abilities: [
      { lvl: 1, kind: 'bite', name: 'Talon Swipe', desc: 'Swipes at your target.', mul: 1, cd: 1.3 },
      { lvl: 5, kind: 'charge', name: 'Dive Strike', desc: 'Dives from the sky, stunning a foe.', mul: 2.4, cd: 9, st: 'stun' },
      { lvl: 15, kind: 'guard', name: 'Guardian Wings', desc: 'Spreads its wings over you: 30% less damage for 5 seconds.', amt: 0.3, dur: 5, cd: 24 },
      { lvl: 30, kind: 'aoe', name: 'Roaring Gust', desc: 'A lion\'s roar that knocks back every foe nearby.', mul: 1.8, r: 5, cd: 15, st: 'knock' }] },
  cinder: { name: 'Ember Fox', hero: 'rokh', elem: 'fire', color: '#ff8a3c', desc: 'A quick fox whose tail burns like a campfire. It marks prey for its hunter.', aura: { crit: 2 },
    abilities: [
      { lvl: 1, kind: 'bite', name: 'Ember Bite', desc: 'A burning bite.', mul: 1, cd: 1.2, st: 'burn' },
      { lvl: 5, kind: 'mark', name: 'Hunter\'s Mark', desc: 'Marks your target: it takes 20% more damage for 6 seconds.', mul: 0.6, cd: 10, st: 'mark' },
      { lvl: 15, kind: 'bolt', name: 'Fox Fire', desc: 'Throws three wisps of fox fire.', mul: 1.1, n: 3, cd: 11, st: 'burn' },
      { lvl: 30, kind: 'pounce', name: 'Blaze Pounce', desc: 'Leaps on a weakened foe: triple damage below 35% health.', mul: 2, cd: 12 }] },
  fizzle: { name: 'Spark Salamander', hero: 'ignis', elem: 'fire', color: '#ff5a2c', desc: 'A crackling salamander that sneezes sparks. Things near it tend to catch fire.', aura: { atk: 2 },
    abilities: [
      { lvl: 1, kind: 'bolt', name: 'Spark Spit', desc: 'Spits a spark at your target.', mul: 0.9, cd: 1.5, st: 'burn' },
      { lvl: 5, kind: 'aoe', name: 'Flame Burst', desc: 'Bursts into flame, burning every foe nearby.', mul: 1.6, r: 4, cd: 10, st: 'burn' },
      { lvl: 15, kind: 'bolt', name: 'Spark Shower', desc: 'Sprays five sparks around your target.', mul: 0.8, n: 5, cd: 12, st: 'burn' },
      { lvl: 30, kind: 'aoe', name: 'Little Volcano', desc: 'A huge burst of flame around your target.', mul: 3, r: 5, cd: 18, st: 'burn', atTarget: true }] },
  nimbus: { name: 'Cloud Owl', hero: 'luna', elem: 'wind', color: '#d8f0ff', desc: 'A fluffy owl made of soft cloud. It whips up gusts and brings gentle rain to heal.', aura: { speed: 2 },
    abilities: [
      { lvl: 1, kind: 'bolt', name: 'Wind Feather', desc: 'Flings a sharp feather of wind.', mul: 0.9, cd: 1.4 },
      { lvl: 5, kind: 'aoe', name: 'Gust', desc: 'A gust that knocks foes away.', mul: 1.2, r: 4.5, cd: 9, st: 'knock' },
      { lvl: 15, kind: 'heal', name: 'Soothing Rain', desc: 'A soft rain that heals you and nearby friends by 12%.', amt: 0.12, cd: 20 },
      { lvl: 30, kind: 'chain', name: 'Thunderhoot', desc: 'A hoot of thunder that leaps between five foes.', mul: 1.8, n: 5, cd: 14, st: 'stun' }] },
  shelly: { name: 'Tide Turtle', hero: 'nerissa', elem: 'water', color: '#4cc0e8', desc: 'A gentle turtle with a shell full of sea bubbles. It shields whoever is hurt the most.', aura: { regen: 1 },
    abilities: [
      { lvl: 1, kind: 'bolt', name: 'Water Squirt', desc: 'Squirts water at your target.', mul: 0.9, cd: 1.5 },
      { lvl: 5, kind: 'shield', name: 'Bubble Shield', desc: 'Wraps you in a bubble: a shield worth 10% of your health.', amt: 0.1, cd: 16 },
      { lvl: 15, kind: 'aoe', name: 'Tidal Splash', desc: 'A splash that slows every foe nearby.', mul: 1.4, r: 4.5, cd: 12, st: 'slow' },
      { lvl: 30, kind: 'heal', name: 'Healing Spring', desc: 'Heals you and nearby friends by 20%.', amt: 0.2, cd: 22 }] },
  glint: { name: 'Crystal Moth', hero: 'zia', elem: 'wind', color: '#c8a8ff', desc: 'A moth with wings of living crystal. Its light dazzles foes and quickens its friend\'s magic.', aura: { cdr: 2 },
    abilities: [
      { lvl: 1, kind: 'bolt', name: 'Prism Spark', desc: 'A spark of split light.', mul: 0.9, cd: 1.4 },
      { lvl: 5, kind: 'chain', name: 'Prism Chain', desc: 'Light that jumps between three foes.', mul: 1.2, n: 3, cd: 9 },
      { lvl: 15, kind: 'cdr', name: 'Mana Mote', desc: 'Gives you a mote of light: your skill cooldowns drop by 2 seconds.', amt: 2, cd: 18 },
      { lvl: 30, kind: 'aoe', name: 'Dazzling Wings', desc: 'A flash of crystal light: foes nearby are stunned.', mul: 1.6, r: 5, cd: 16, st: 'stun' }] },
  sleet: { name: 'Frost Wolf Cub', hero: 'yuki', elem: 'water', color: '#bfe8ff', desc: 'A snowy cub with icy blue eyes. It hunts beside its friend and freezes the slow.', aura: { crit: 2 },
    abilities: [
      { lvl: 1, kind: 'bite', name: 'Frost Fang', desc: 'A chilling bite that slows.', mul: 1, cd: 1.2, st: 'slow' },
      { lvl: 5, kind: 'aoe', name: 'Frost Howl', desc: 'A howl that slows every foe nearby.', mul: 1.2, r: 4.5, cd: 10, st: 'slow' },
      { lvl: 15, kind: 'pounce', name: 'Pack Pounce', desc: 'Leaps on a weakened foe: triple damage below 35% health.', mul: 2, cd: 11 },
      { lvl: 30, kind: 'charge', name: 'Avalanche Dash', desc: 'Dashes through a foe in a burst of snow, stunning it.', mul: 3, cd: 13, st: 'stun' }] },
};
export const HERO_PET = { leo: 'pebble', kael: 'skyclaw', rokh: 'cinder', ignis: 'fizzle', luna: 'nimbus', nerissa: 'shelly', zia: 'glint', yuki: 'sleet' };
export const PET_NAMES = { pebble: 'Pebbles', skyclaw: 'Skye', cinder: 'Cinder', fizzle: 'Fizzle', nimbus: 'Nimbus', shelly: 'Shelly', glint: 'Glint', sleet: 'Sleet' };
item('pet_treat', { type: 'consumable', name: 'Companion Treat', price: 30, use: { pet: 0.35 }, desc: 'A crunchy treat from the Grove. Feed it to your Companion: a good chunk of companion XP.' });
item('pet_feast', { type: 'consumable', name: 'Grove Feast', price: 160, rarity: 1, use: { pet: 1.2 }, desc: 'A whole basket of Grove treats: more than a level of companion XP.' });
acc('acc_locket', 'Queen\'s Locket', 2, 600, { hp: 60, regen: 2 }, 'Queen Maren\'s silver locket. It holds a tiny portrait of the princess.', 8);
acc('acc_signet', 'Royal Signet', 2, 900, { atk: 10, crit: 5, coin: 10 }, 'The King\'s own seal. Merchants bow when they see it.', 15);
acc('acc_ribbon', 'Elara\'s Ribbon', 3, 2500, { atk: 18, crit: 8, speed: 6, xp: 10 }, 'The princess tied it to your Companion\'s collar. It glows when you are brave.', 45);
// --- companion gear (docs/PET_SYNERGY.md): three slots worn by the Companion. pst = companion stats: atk, crit (Collar);
// hp, def (Vest); fill (% faster Synergy), time (s longer form), pow (% stronger form skills) (Charm). plvl = companion
// level needed. 25% of a Collar's and Vest's atk / crit / hp / def is added to the hero too ("Bond bonus"). The smith
// enhances them like hero gear (+8% per +1 to every number). Fen sells Common to Rare; bosses drop Rare and Epic; the
// Arena Medal shop sells Epic and Legendary.
export const PET_GEAR_SLOTS = ['collar', 'vest', 'charm'];
export const PET_SLOT_NAME = { collar: 'Collar', vest: 'Vest', charm: 'Charm' };
export const PET_STAT_LABEL = { atk: 'Companion attack', crit: 'Companion crit', hp: 'Companion health', def: 'Companion defence', fill: 'Synergy fills faster', time: 'Synergy form lasts longer', pow: 'Form skills stronger' };
export const PET_STAT_UNIT = { crit: '%', fill: '%', time: ' s', pow: '%' };
const PG_SPR = { collar: 'ring', vest: 'garb', charm: 'charm' };
const pgear = (id, slot, name, rarity, price, plvl, pst, col, desc) => item(id, { type: 'petgear', slot, name, rarity, price, plvl, pst, desc, icon: [PG_SPR[slot], col, '#ffd75e'] });
pgear('pc_sprout', 'collar', 'Sprout Collar', 0, 40, 1, { atk: 4 }, '#7ccf5a', 'A soft collar of woven grass with a tiny leaf. Every Companion\'s first.');
pgear('pc_brave', 'collar', 'Brave Ribbon', 1, 260, 8, { atk: 10, crit: 2 }, '#ff7a6a', 'A bright red ribbon. Companions wearing it puff out their chest.');
pgear('pc_hunter', 'collar', 'Hunter\'s Collar', 2, 900, 18, { atk: 18, crit: 4 }, '#5aa8ff', 'Blue leather with a silver buckle, made for brave little hunters.');
pgear('pc_thunder', 'collar', 'Thunderfang Collar', 3, 3000, 28, { atk: 30, crit: 6 }, '#c77dff', 'A collar of storm-bright fangs. Dropped by guardians, or sold for Arena Medals.');
pgear('pc_royal', 'collar', 'Royal Star Collar', 4, 9000, 40, { atk: 46, crit: 9 }, '#ffb347', 'A golden collar with a star that never stops shining. Arena Medals only.');
pgear('pv_padded', 'vest', 'Padded Vest', 0, 50, 1, { hp: 40, def: 1 }, '#c8b48a', 'A warm, soft vest. Keeps little ones cosy in a scrap.');
pgear('pv_leaf', 'vest', 'Leafweave Vest', 1, 280, 8, { hp: 90, def: 3 }, '#6fdc6f', 'Leaves stitched so tight that arrows bounce off.');
pgear('pv_stone', 'vest', 'Stoneplate Vest', 2, 950, 18, { hp: 160, def: 6 }, '#5aa8ff', 'Thin plates of river stone. Heavier than it looks.');
pgear('pv_guard', 'vest', 'Guardian Vest', 3, 3200, 28, { hp: 260, def: 10 }, '#c77dff', 'Woven from a guardian\'s mane. Dropped by guardians, or sold for Arena Medals.');
pgear('pv_aegis', 'vest', 'Starlight Aegis', 4, 9500, 40, { hp: 400, def: 15 }, '#ffb347', 'Armour of starlight, as light as a feather. Arena Medals only.');
pgear('pm_acorn', 'charm', 'Lucky Acorn', 0, 60, 1, { fill: 6 }, '#c8903c', 'A shiny acorn on a string. The Synergy bar fills 6% faster.');
pgear('pm_bell', 'charm', 'Friendship Bell', 1, 300, 8, { fill: 10, time: 1 }, '#6fdc6f', 'It jingles when you are close. Synergy fills faster and the form lasts longer.');
pgear('pm_swift', 'charm', 'Swiftheart Charm', 2, 1000, 18, { fill: 15, time: 2 }, '#5aa8ff', 'A tiny heart that beats with yours.');
pgear('pm_starbond', 'charm', 'Starbond Charm', 3, 3400, 28, { fill: 15, time: 4, pow: 10 }, '#c77dff', 'Two stars tied together. Dropped by guardians, or sold for Arena Medals.');
pgear('pm_grove', 'charm', 'Heart of the Grove', 4, 10000, 40, { fill: 25, time: 6, pow: 18 }, '#ffb347', 'The oldest seed in the Grove, still glowing. Arena Medals only.');
export const PET_GEAR_DROPS = { rare: ['pc_hunter', 'pv_stone', 'pm_swift'], epic: ['pc_thunder', 'pv_guard', 'pm_starbond'] };
SHOP_EXTRA.push(['pet_treat', 'pet_feast', 'pc_sprout', 'pv_padded', 'pm_acorn', 'pc_brave', 'pv_leaf', 'pm_bell', 'pc_hunter', 'pv_stone', 'pm_swift', 'potion_s', 'potion_m', 'antidote']); // index 10: Keeper Fen in the Grove

// ------------------------------------------------------------------ the castle: the lost princess and royal errands
// extra side quest types: search {spot} (inspect a place) | talk {npc} (speak to someone) | rescue (free the princess) | pettrain {n} | petlvl {n} | petgear (Companion wears gear) | petsp (a Pet SP spent) | petsyn (Synergy training done)
SIDE.push(
  { id: 'abyss1', giver: 'keeper3', lvl: 36, name: 'The Sunken Abyss', type: 'mini', zone: 3, i: 't', text: 'Dive into the Sunken Abyss with Bubble Brew and defeat Mawdeep, the Trench Leviathan (bring a party!)', reward: { xp: 9000, coins: 900, sp: 3, items: ['potion_breath*3'] }, give: ['potion_breath*3'],
    lines: ['See that dark water past the reef? That is the Sunken Abyss. Something enormous lives at the bottom.', 'You cannot hold your breath long enough to reach it. Drink a Bubble Brew and you will breathe like a fish for two minutes.', 'Watch your air bubbles! If they run out, swim up fast, or find the bubble vents on the sea floor.', 'Take these three brews. More are sold at my stall, and so are Diving Goggles: wear them and you never need a brew again. And take friends: Mawdeep is far stronger than any guardian.'],
    done: ['You beat Mawdeep?! The whole port will sing about this!'] },
  { id: 'sky1', giver: 'keeper4', lvl: 46, name: 'The Sky Isles', type: 'mini', zone: 4, i: 't', text: 'Fly up to the Sky Isles with a Cloudwalk Draught and defeat Stormcrown, the Thunder Roc (bring a party!)', reward: { xp: 16000, coins: 1400, sp: 3, items: ['potion_fly*3'] }, give: ['potion_fly*3'],
    lines: ['Look up, way up. Those islands float above the clouds: the Sky Isles. Stormcrown, the Thunder Roc, nests on the highest one.', 'Climb to the launch ledge on the peak and drink a Cloudwalk Draught. Hold JUMP to rise and DOWN to sink.', 'A draught lasts one minute. Land on an island before it runs out! If it does, you will float down gently.', 'Here are three. Heroes with Aurora Wings can fly up without one. Fly together with friends: Stormcrown is the strongest bird in any dimension.'],
    done: ['Stormcrown is beaten! The skies are calm for the first time in years.'] },
  { id: 'magma1', giver: 'keeper7', lvl: 84, name: 'The Magma Heart', type: 'mini', zone: 7, i: 't', text: 'Enter the Magma Heart with Ember Ward Tonic and defeat Pyrrhus, the Molten Colossus (bring a party!)', reward: { xp: 60000, coins: 4000, sp: 4, items: ['potion_heat*3'] }, give: ['potion_heat*3'],
    lines: ['Deep inside the volcano is the Magma Heart. The heat in there would cook an egg in its shell.', 'Drink an Ember Ward Tonic before you go in: it keeps the heat off you and even lets you wade through lava. Watch the heat meter!', 'Pyrrhus, the Molten Colossus, sleeps on the ring of stone in the middle. Take friends, and plenty of tonic — or a Magmaward Helm from my stall: it keeps the heat off you for good.'],
    done: ['You came back from the Magma Heart, AND you beat Pyrrhus? Remarkable!'] },
  { id: 'royal1', giver: 'queen', name: 'The Empty Room', type: 'search', spot: 'princessRoom', text: 'Search Princess Elara\'s bedroom on the royal floor of the castle', reward: { xp: 120, coins: 80 }, pet: true,
    lines: ['You are the heroes my husband spoke of. Please... I cannot sleep for worrying.', 'Elara\'s room is just along the hall. The guards found nothing, but they did not have a Companion\'s nose. Look again, for me.'],
    found: ['A torn black feather, cold as ice... and a smear of glowing moss on the windowsill.', 'Your Companion sniffs the moss and shivers. Whatever took the princess came from somewhere deep and dark.'],
    done: ['Glowing moss? Then she is underground somewhere. Take this to Captain Roderick at once.'] },
  { id: 'royal2', giver: 'captain', req: 'royal1', name: 'The Shadow\'s Feather', type: 'talk', npc: 'mage', text: 'Show the black feather to Court Mage Elowen in the library tower', reward: { xp: 160, sp: 1 },
    lines: ['A feather like ice and moss that glows. That is magic, not any beast I know.', 'Elowen will know. Her tower is above the library. Hurry.'],
    talk: ['A Shade-Crow feather. Malgrath\'s spies fly on these. So the Void King took her — to make the King obey, I fear.', 'The moss is glowmoss. It grows in one place only: the Dimension of Caves, deep under the mountains.'],
    done: ['The Caves... that is a long and dangerous road. We will need to see more clearly before we march.'] },
  { id: 'royal3', giver: 'mage', req: 'royal2', name: 'A Scrying Potion', type: 'collect', item: ZONE_INFO[1].mobs[0].drop, n: 5, text: `Bring 5 ${ITEMS[ZONE_INFO[1].mobs[0].drop].name} from the Woods to Court Mage Elowen for a scrying potion (${ZONE_INFO[1].mobs[0].name}s drop them)`, reward: { xp: 900, coins: 300, items: ['pet_treat*5'] },
    lines: ['With a scrying potion I can follow the feather\'s trail and see exactly where she is kept.', 'Bring me five of what the creatures of the Woods carry. Your Companion will find them.'],
    done: ['The potion shows... a cell of black iron, deep in a maze of fresh tunnels in the Caves. A burrowing brute guards it — Old Diggory.', 'You are not ready for the Caves yet. Grow stronger — you and your Companion — and come back to me.'] },
  { id: 'royal4', giver: 'mage', req: 'royal3', lvl: 44, name: 'Into the Deep', type: 'rescue', text: 'Defeat Old Diggory in the Caves, then free Princess Elara from her cell', reward: { xp: 30000, sp: 3, coins: 2500 },
    lines: ['You are ready. Old Diggory guards her cell in the maze of fresh tunnels — I have marked it on your map.', 'Beat him, then open the cell. Bring her home.'],
    done: ['She is free? She is FREE! I must tell the King!'] },
  { id: 'royal5', giver: 'king', req: 'royal4', name: 'Homecoming', type: 'talk', npc: 'princess', text: 'Visit Princess Elara in her room in the castle', reward: { xp: 20000, sp: 3, coins: 3000, items: ['acc_ribbon', 'pet_feast*3'] },
    lines: ['My daughter is home. My daughter is HOME! Hero, the whole kingdom owes you.', 'She asked to see you — and your Companion — the moment you came back. Go up to her.'],
    talk: ['There you are! And there is my little hatchling, all grown up.', 'Malgrath wanted to use me to make Father give him the city. You ruined everything for him. Good.', 'Here — my ribbon. I tied it on every egg in the Grove. It belongs with you two now.'],
    done: ['Elara has not stopped talking about you. Every bard in the city is writing songs. Go, hero — finish what Malgrath started.'] },
  { id: 'queen2', giver: 'queen', req: 'royal1', lvl: 5, name: 'The Queen\'s Locket', type: 'chests', n: 4, text: 'Thieves hid the Queen\'s locket in a treasure chest somewhere. Open 4 chests to find it', reward: { xp: 400, items: ['acc_locket'] },
    lines: ['When the shadow came, thieves used the chaos to rob us. My locket — with Elara\'s portrait — was taken.', 'They hide their loot in old chests out in the wilds. Will you look?'],
    done: ['My locket! Keep it, please. It will remind you who you are fighting for.'] },
  { id: 'cook1', giver: 'cook', name: 'The Royal Feast', type: 'harvest', n: 8, text: 'Harvest 8 crops for Royal Cook Bertram\'s welcome-home feast', reward: { xp: 500, coins: 250, items: ['pet_treat*6', 'HEAL*2'] },
    lines: ['When the princess comes home there will be a FEAST. I am planning it already. Hope is the best spice.', 'Grow me eight crops in the city fields. And here — treats for your little one.'], give: ['seed_carrot*4'],
    done: ['Glorious! The feast will be legendary. Your Companion already had a taste, I think.'] },
  { id: 'captain2', giver: 'captain', req: 'royal2', name: 'Bounties of the Crown', type: 'bounties', n: 3, text: 'Complete 3 bounties from any bounty board', reward: { xp: 900, sp: 1, items: ['acc_signet'] },
    lines: ['With the princess gone, monsters grow bold on every road. The Crown pays for every hunt on the bounty boards.', 'Finish three and I will give you the King\'s own signet.'],
    done: ['Three hunts, three fewer worries. The King wanted you to have this.'] },
  // the Companion's first lessons (Pet Synergy): dress it, spend its first Pet SP, then Synergy training in the ring
  { id: 'petgear', giver: 'petkeeper', name: 'Dress Your Companion', type: 'petgear', n: 1, text: 'Open Companion > Gear and put the Sprout Collar on your Companion', reward: { xp: 120, coins: 60, items: ['pv_padded'] }, pet: true, give: ['pc_sprout'],
    lines: ['Every Companion needs a collar! Here, a Sprout Collar. I wove it myself.', 'Companions wear three things: a Collar, a Vest and a Charm. Open the Companion page, tap Gear, and put it on.', 'What your Companion wears makes it stronger, and a little of it makes YOU stronger too. We call that the Bond bonus.'],
    done: ['Oh, it suits it perfectly! Take this Padded Vest too. You can buy more gear in my shop.'] },
  { id: 'petsp', giver: 'petkeeper', req: 'petgear', name: 'Pet Skill Points', type: 'petsp', n: 1, text: 'Open Companion > Skills and spend a Pet Skill Point', reward: { xp: 150, items: ['pet_treat*3'] }, pet: true,
    lines: ['Your Companion has its own Skill Points: one every time it levels up, separate from yours.', 'Open the Companion page, tap Skills, and make one of its abilities stronger.', 'If you ever want to choose again, I can reset them for a few coins.'],
    done: ['Good choice! It is already showing off.'] },
  { id: 'petsyn', giver: 'petkeeper', req: 'petsp', name: 'Synergy Training', type: 'petsyn', n: 1, text: 'In the Grove\'s training ring: fill the Synergy bar, transform your Companion, and use both of its form skills', reward: { xp: 400, coins: 120, items: ['pet_treat*5'] }, pet: true,
    lines: ['Now the most wonderful secret of the Grove. Fight side by side, and your bond grows. That is the Synergy bar, under your health.', 'When it is full, tap your Companion\'s glowing portrait and it grows into a hero for a little while! It fights by your side and cannot be hurt.', 'Step into the training ring and start Synergy training. My practice dummy hits back softly, so the bar fills fast. Transform, then try both of its new skills!'],
    done: ['Did you see that?! I have goose bumps. Save the bar for a big fight: it stays full until you use it.'] },
  { id: 'pet1', giver: 'petkeeper', req: 'petsyn', name: 'First Lessons', type: 'pettrain', n: 2, text: 'Finish 2 training sessions with your Companion at the Grove\'s training ring', reward: { xp: 300, items: ['pet_treat*5'] }, pet: true,
    lines: ['Companions grow from battle, from treats — and most of all from training together.', 'Step into the training ring and start a session from the Companion page. Strike the glowing targets with your Companion!'],
    done: ['Look how proud it is! Training is good for both of you.'] },
  { id: 'pet2', giver: 'petkeeper', req: 'pet1', name: 'All Grown Up', type: 'petlvl', n: 10, text: 'Raise your Companion to level 10', reward: { xp: 2500, sp: 2, items: ['pet_feast*2'] }, pet: true,
    lines: ['At level 10 a hatchling grows into a young companion — bigger, braver, and with new tricks.'],
    done: ['It has grown! Elara would be so happy to see this.'] },
  { id: 'pet3', giver: 'petkeeper', req: 'pet2', name: 'Majestic', type: 'petlvl', n: 25, text: 'Raise your Companion to level 25, when it becomes fully grown', reward: { xp: 15000, sp: 3, items: ['pet_feast*3'] }, pet: true,
    lines: ['At level 25 a companion is fully grown, and its true power shows.'],
    done: ['Magnificent. There is no stronger bond in all ten dimensions.'] },
);
