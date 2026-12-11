// Battle Arena: 150 stages of ever stronger bosses on a sealed stage of its own (world.js SP_AR).
// Pure data and maths, no three.js: main.js runs the fights, tools can import this in node.
// Design: docs/ARENA_BESTIARY.md (roster, bands, numbers, rewards). Decisions taken with the owner:
//   - boss HP and damage are 5x (stage 1) to 20x (stage 150) a story boss of the stage's level (M below),
//     but one hit never takes more than 35% of a hero's health (60% for a warned, dodgeable ability);
//   - runs start at stage 1 or right after any checkpoint (every 10th stage) the starter has cleared;
//   - heroes need level 30 to enter; the party leader (or a hero alone) starts the run;
//   - Arena Medals are earned per clear and spent at the Arena Master.
import { mobStats } from './rpg.js';

export const ARENA_Z = 20;            // the "dimension" id arena monsters carry (not a ZONE_INFO zone)
export const ARENA_LVL = 30;          // level needed to enter
export const MAX_STAGE = 150;
export const BOSS_CODE = 1000, CHAMP_CODE = 1100, DECOY_CODE = 1200; // mob codes: 1000 + roster index, 1100 + the crowned champion, 1200 + a decoy copy (the `decoy` move)
export const HIT_CAP = 0.35, ABILITY_CAP = 0.6;    // most of a hero's max health one hit / one ability can take
export const PARTY_HP = 0.6;           // boss health +60% per extra hero
export const FERVOR = 0.03, FERVOR_MAX = 0.3; // +3% damage per stage cleared this run, up to +30%
export const BREAK_S = 8;              // seconds between stages

// power multiplier (shown as "Power ×M"), boss level and the level we recommend
export const power = (s) => 5 + 15 * Math.pow((s - 1) / 149, 1.2);
export const bossLevel = (s) => Math.round(18 + 52 * Math.pow((s - 1) / 149, 0.9));
export const recLevel = (s) => Math.min(100, Math.round(30 + 0.7 * (s - 1)));
export const powerTxt = (s) => (Math.round(power(s) * 10) / 10).toFixed(1);

// ---- the bosses. model: an existing model (models.js) recoloured; `soon` marks a stand-in look until its own model is built.
// kit abilities use main.js KITS primitives (quake, leapquake, star, rain, whirl, sweep, nova, vortex, walk, barrage, field, summon, rush,
// and the arena's grid, safezone and tailwhip). Moves may also use dive, tailwhip, decoy, grid and safezone.
// dizzy: { after: [move or kit primitive], every: n, t: seconds } — worn out after that move: stunned, takes x1.5 damage.
// finale: { n, t } — at 10% health one last safe-zone ability with a safe spot per hero, then it kneels (dizzy) for t seconds.
const K = (n, k, o = {}) => ({ n, k, ...o });
export const ROSTER = [
  // dragons
  { k: 'sparkscale', name: 'Sparkscale, the Pocket Dragon', fam: 'Dragon', elem: 'fire', model: 'emberdrake', color: 0xe0502a, accent: 0xffd27a, scale: 2.0, fly: 'fly', moves: ['breath', 'leap', 'spread', 'bite'], hit: 'burn', dizzy: { after: ['breath'], t: 2.5 }, kit: [K('Sneeze Sparks', 'rain', { look: 'meteor', n2: 6 }), K('Tiny Tantrum', 'quake', { rings: 1 })] },
  { k: 'glacivern', name: 'Glacivern, the Frostwing Dragon', fam: 'Dragon', elem: 'water', model: 'drake', color: 0x7ec8f0, accent: 0xe8f8ff, scale: 2.6, moves: ['breath', 'swoop', 'slam', 'lob', 'dive'], hit: 'freeze', kit: [K('Hailstorm', 'rain', { look: 'ice', st: 'freeze' }), K('Glacier Spikes', 'star', { lines: 8, volleys: 1, col: 0xbfeaff, el: 'water' }), K('Frozen Floor', 'field', { pk: 'gel', ph: 1 })] },
  { k: 'mossmantle', name: 'Mossmantle, the Bloom Dragon', fam: 'Dragon', elem: 'earth', model: 'drake', color: 0x4a7a3a, accent: 0xff7ab8, scale: 2.8, moves: ['breath', 'charge', 'summon', 'heal'], pool: 'spore', summon: [2], kit: [K('Root Eruption', 'star', { lines: 6, volleys: 2, col: 0x8a6a3a, el: 'earth' }), K('Pollen Storm', 'field', { pk: 'spore' }), K('Thornquake', 'quake', { rings: 2 })] },
  { k: 'galequill', name: 'Galequill, the Feathered Dragon', fam: 'Dragon', elem: 'wind', model: 'drake', color: 0x5a78c8, accent: 0xfff6a0, scale: 2.6, moves: ['swoop', 'spread', 'blink', 'beam'], dizzy: { after: ['swoop'], every: 3, t: 4 }, kit: [K('Feather Storm', 'barrage', { waves: 3 }), K('Cyclone Wings', 'whirl', { n2: 3 }), K('Sky Lance', 'sweep', { arc: 2.6, ph: 1 })] },
  { k: 'twinmaw', name: 'Twinmaw, the Two-Headed Tempest Dragon', fam: 'Dragon', elem: 'fire', cycle: true, model: 'drake', color: 0xd8401c, accent: 0x7ad8ff, scale: 3.2, moves: ['breath', 'charge', 'meteor', 'lob', 'summon'], summon: [0, 6], show: true, kit: [K('Steam Clash', 'sweep', { arc: 3 }), K('Fire-and-Flood', 'rain', { look: 'elem', n2: 12 }), K('Twin Roar', 'quake', { rings: 3 }), K('Boiling Sea', 'field', { pk: 'lava', ph: 1 })] },
  { k: 'solmagnus', name: 'Solmagnus, the Sunforge Dragon', fam: 'Dragon', elem: 'fire', model: 'drake', color: 0xffc93c, accent: 0xfff4e0, scale: 3.6, moves: ['breath', 'meteor', 'swoop', 'beam', 'shield', 'dive'], immune: ['fire'], show: true, kit: [K('Solar Flare', 'nova', { r: 9 }), K('Sunfall', 'rain', { look: 'meteor', n2: 12, st: 'burn' }), K('Corona Lines', 'star', { lines: 8, volleys: 2, col: 0xffc93c, el: 'fire' }), K('Eclipse', 'safezone', { ph: 2 })] },
  { k: 'nebulith', name: 'Nebulith, the Star Dragon', fam: 'Dragon', elem: 'wind', model: 'seaserpent', color: 0x1a1c48, accent: 0x9ff4ff, scale: 3.0, fly: 'float', moves: ['beam', 'blink', 'pull', 'spread', 'summon'], summon: [6], kit: [K('Starfall', 'rain', { look: 'bolt', n2: 12, col: 0x9ff4ff }), K('Constellation', 'grid', { col: 0x9ff4ff }), K('Black Hole Coil', 'vortex', { ph: 1 })] },
  // dinosaurs and prehistoric giants
  { k: 'stompjaw', name: 'Stompjaw, the Thunder Lizard', fam: 'Dinosaur', elem: 'earth', model: 'drake', soon: true, color: 0x5a6a3a, accent: 0xd8c890, scale: 2.8, moves: ['bite', 'charge', 'slam', 'howl', 'tailwhip'], kit: [K('Stomp Stomp Stomp', 'rush', { q: ['charge', 'charge', 'charge'] }), K('Thunder Roar', 'quake', { rings: 2 }), K('Tail Swipe', 'tailwhip')] },
  { k: 'skyneck', name: 'Skyneck, the Mountain-Tall Longneck', fam: 'Dinosaur', elem: 'earth', model: 'mammoth', soon: true, color: 0x7a8a6a, accent: 0xc8c8a8, scale: 3.6, moves: ['slam', 'rockfall', 'charge', 'spin', 'tailwhip'], show: true, dizzy: { after: ['charge', 'rush'], every: 2, t: 3.5 }, kit: [K('Earthshaker', 'quake', { rings: 3 }), K('Treetop Toss', 'rain', { look: 'rock', n2: 10 }), K('Long Reach', 'sweep', { arc: 2.2 })] },
  { k: 'shieldhorn', name: 'Shieldhorn, the Three-Horn Titan', fam: 'Dinosaur', elem: 'earth', model: 'mammoth', color: 0x8a5a3a, accent: 0xd8a048, scale: 2.8, moves: ['charge', 'shield', 'slam', 'bite'], armor: true, dizzy: { after: ['charge'], every: 2, t: 2.5 }, kit: [K('Horn Rush', 'rush', { q: ['charge', 'charge', 'charge'] }), K('Frill Bash', 'quake', { rings: 2 }), K('Stampede Dust', 'whirl', { n2: 2, col: 0xe8c890 })] },
  { k: 'clubtail', name: 'Clubtail, the Armoured Rumbler', fam: 'Dinosaur', elem: 'earth', model: 'tortoise', soon: true, color: 0x6a6458, accent: 0xd8d0b8, scale: 2.8, moves: ['spin', 'charge', 'rockfall', 'slam', 'tailwhip'], armor: true, dizzy: { after: ['spin'], t: 3 }, kit: [K('Wrecking Spin', 'whirl', { n2: 2 }), K('Club Quake', 'quake', { rings: 3 }), K('Pebble Storm', 'rain', { look: 'rock' })] },
  { k: 'snapdash', name: 'Snapdash and the Quickfeet', fam: 'Dinosaur', elem: 'wind', model: 'sabrecat', soon: true, color: 0x3a8a8a, accent: 0xfff6a0, scale: 2.0, moves: ['leap', 'blink', 'bite', 'summon', 'howl', 'decoy'], spd: 1.2, summon: [3], kit: [K('Pack Pounce', 'rush', { q: ['blink', 'leap', 'blink', 'leap'] }), K('Pack Call', 'summon'), K('Claw Lines', 'star', { lines: 4, volleys: 2 })] },
  { k: 'tuskquake', name: 'Tuskquake, the Ice Age Mammoth', fam: 'Dinosaur', elem: 'water', model: 'mammoth', color: 0x6a4a38, accent: 0xf4f0e0, scale: 3.2, moves: ['charge', 'slam', 'breath', 'rockfall'], hit: 'freeze', kit: [K('Glacier Plough', 'walk'), K('Avalanche', 'rain', { look: 'ice', n2: 12, st: 'freeze' }), K('Tusk Toss', 'leapquake', { rings: 2 })] },
  // sky beasts
  { k: 'hootmoon', name: 'Hootmoon, the Midnight Owl', fam: 'Sky', elem: 'wind', model: 'stormroc', color: 0x4a3a6a, accent: 0xffe066, scale: 2.4, fly: 'fly', moves: ['swoop', 'spread', 'blink', 'pull'], kit: [K('Moon Feathers', 'barrage', { waves: 2 }), K('Night Gale', 'whirl', { n2: 2 })] },
  { k: 'cliffbeak', name: 'Cliffbeak, the Crested Pterosaur', fam: 'Sky', elem: 'wind', model: 'stormroc', color: 0xb87848, accent: 0xd89a68, scale: 2.6, fly: 'fly', moves: ['swoop', 'pull', 'spread', 'swoop', 'dive'], kit: [K('Cliff Gust', 'whirl', { n2: 3 }), K('Pebble Drop', 'rain', { look: 'rock', n2: 8 })] },
  { k: 'nimbus', name: 'Nimbus Grand, the Cloud Whale', fam: 'Sky', elem: 'wind', model: 'leviathan', color: 0xc8d8f0, accent: 0xffffff, scale: 3.6, fly: 'float', moves: ['beam', 'rockfall', 'summon', 'pull'], summon: [6], dizzy: { after: ['beam'], every: 2, t: 4 }, kit: [K('Thunder Shower', 'rain', { look: 'bolt', n2: 12 }), K('Wind Song', 'vortex'), K('Spout Gale', 'whirl', { n2: 3 })] },
  { k: 'emberplume', name: 'Emberplume, the Rebirth Bird', fam: 'Sky', elem: 'fire', model: 'thunderroc', color: 0xff6a10, accent: 0xffe060, scale: 2.6, fly: 'fly', moves: ['swoop', 'meteor', 'breath', 'heal'], hit: 'burn', immune: ['fire'], kit: [K('Flame Wings', 'whirl', { n2: 3, st: 'burn', el: 'fire', col: 0xff7a2c }), K('Sunburst', 'nova'), K('Ember Rain', 'rain', { look: 'meteor' })] },
  { k: 'skyray', name: 'Skyray, the Gliding Manta', fam: 'Sky', elem: 'water', model: 'stormroc', soon: true, color: 0x2a4a6a, accent: 0xe8f4ff, scale: 2.8, fly: 'float', moves: ['swoop', 'lob', 'beam', 'spread'], pool: 'gel', kit: [K('Bubble Bombs', 'rain', { look: 'lob', pk: 'gel', st: 'web' }), K('Tide Ripple', 'quake', { rings: 2 }), K('Glide Line', 'sweep', { arc: 2.4 })] },
  // sea beasts
  { k: 'boulderclaw', name: 'Boulderclaw, the King Crab', fam: 'Sea', elem: 'water', model: 'crab', color: 0xd9573c, accent: 0xf4d8b8, scale: 2.6, moves: ['bite', 'charge', 'slam', 'spread'], armor: true, dizzy: { after: ['slam'], every: 2, t: 2.5 }, kit: [K('Claw Crunch', 'quake', { rings: 1 }), K('Bubble Burst', 'barrage', { waves: 1 })] },
  { k: 'finstorm', name: 'Finstorm, the Sand Shark', fam: 'Sea', elem: 'water', model: 'sandworm', color: 0x4a6a8a, accent: 0xe8e8e8, scale: 2.6, moves: ['burrow', 'bite', 'charge', 'leap'], kit: [K('Fin Rush', 'rush', { q: ['burrow', 'burrow', 'burrow'] }), K('Splash Down', 'leapquake', { rings: 2 }), K('Sand Spray', 'star', { lines: 6, volleys: 1 })] },
  { k: 'inkwell', name: 'Inkwell, the Giant Octopus', fam: 'Sea', elem: 'water', model: 'tentacle', soon: true, color: 0x8a3a6a, accent: 0xf0b8c8, scale: 2.8, moves: ['pull', 'slam', 'lob', 'spin', 'summon'], pool: 'poison', summon: [0], kit: [K('Ink Rain', 'rain', { look: 'lob', pk: 'poison', col: 0x3a2a5a }), K('Tentacle Lash', 'star', { lines: 8, volleys: 1 }), K('Whirlpool', 'vortex')] },
  { k: 'shellfort', name: 'Shellfort, the Island Turtle', fam: 'Sea', elem: 'water', model: 'tortoise', color: 0x5a8a6a, accent: 0xffe060, scale: 3.4, moves: ['slam', 'lob', 'shield', 'beam', 'summon'], armor: true, summon: [4], kit: [K('Coconut Barrage', 'rain', { look: 'lob', n2: 10 }), K('Lighthouse Sweep', 'sweep', { arc: 3, col: 0xffe060 }), K('Tidal Rings', 'quake', { rings: 3 })] },
  { k: 'glimmerjelly', name: 'Glimmerjelly Matriarch', fam: 'Sea', elem: 'water', model: 'jelly', color: 0xd8a0ff, accent: 0xff8ad0, scale: 3.0, fly: 'float', moves: ['slam', 'spread', 'pull', 'heal'], hit: 'freeze', splitAt: [0.66, 0.33], summon: [6], kit: [K('Sting Rain', 'rain', { look: 'ice' }), K('Glimmer Nova', 'nova'), K('Ribbon Lines', 'star', { lines: 8, volleys: 2, col: 0xff8ad0 })] },
  { k: 'coralcrag', name: 'Coralcrag, the Reef Kaiju', fam: 'Sea', elem: 'water', model: 'colossus', soon: true, color: 0xff7a6a, accent: 0xffb04a, scale: 3.6, moves: ['slam', 'charge', 'lob', 'summon', 'safezone'], summon: [4], kit: [K('Reef Quake', 'quake', { rings: 3 }), K('Coral Spikes', 'star', { lines: 8, volleys: 2, col: 0xff7a6a }), K('Riptide', 'vortex'), K('Tide Pools', 'field', { pk: 'gel', ph: 1 })] },
  { k: 'umbrawhal', name: 'Umbrawhal, the Eclipse Whale', fam: 'Sea', elem: 'water', cycle: true, model: 'leviathan', color: 0x14121c, accent: 0xb48cff, scale: 4.0, fly: 'float', moves: ['beam', 'pull', 'summon', 'meteor', 'safezone'], summon: [6], show: true, kit: [K('Swallow the Sun', 'vortex'), K('Elemental Cataclysm', 'rain', { look: 'elem', n2: 12 }), K('Dark Song', 'barrage', { waves: 3 }), K('Total Eclipse', 'safezone', { ph: 2 })] },
  // land giants
  { k: 'grizzlord', name: 'Grizzlord, the Mountain Bear', fam: 'Land giant', elem: 'earth', model: 'yeti', soon: true, color: 0x6a4a2a, accent: 0xffc93c, scale: 3.0, moves: ['charge', 'slam', 'bite', 'lob'], pool: 'gel', dizzy: { after: ['lob'], every: 2, t: 3 }, kit: [K('Bear Hug Quake', 'leapquake', { rings: 2 }), K('Honey Rain', 'rain', { look: 'lob', pk: 'gel', st: 'web', col: 0xffc93c }), K('Rockslide', 'rain', { look: 'rock' })] },
  { k: 'rhinorok', name: 'Rhinorok, the Iron Rhino', fam: 'Land giant', elem: 'earth', model: 'boar', soon: true, color: 0x7a7a80, accent: 0x4a4a54, scale: 3.0, moves: ['charge', 'spin', 'slam', 'shield', 'tailwhip'], armor: true, kit: [K('Iron Stampede', 'rush', { q: ['charge', 'charge', 'charge', 'charge'] }), K('Horn Quake', 'quake', { rings: 2 }), K('Scrap Rain', 'rain', { look: 'rock' })] },
  { k: 'sunmane', name: 'Sunmane, the Golden Lion', fam: 'Land giant', elem: 'fire', model: 'sabrecat', color: 0xe8b048, accent: 0xff8a2c, scale: 2.8, moves: ['leap', 'howl', 'charge', 'breath'], hit: 'burn', summon: [3], kit: [K('Sun Roar', 'nova'), K('Mane Flare', 'star', { lines: 6, volleys: 1, col: 0xff8a2c, el: 'fire' }), K('Pride Call', 'summon')] },
  { k: 'mountainheart', name: 'Mountainheart, the Walking Peak', fam: 'Land giant', elem: 'earth', model: 'colossus', color: 0x6a6c74, accent: 0xf4f8ff, scale: 3.6, moves: ['slam', 'rockfall', 'leap', 'charge'], armor: true, kit: [K('Earthshatter', 'quake', { rings: 4 }), K('Avalanche', 'rain', { look: 'rock', n2: 12 }), K('Fault Lines', 'star', { lines: 4, volleys: 3 })] },
  // robots and machines
  { k: 'clockspring', name: 'Captain Clockspring, the Wind-Up Soldier', fam: 'Robot', elem: 'none', model: 'biped', color: 0xc8323c, accent: 0xffc93c, scale: 2.4, moves: ['charge', 'shot', 'spin', 'summon'], summon: [1], dizzy: { after: ['spin', 'walk'], every: 2, t: 3.5 }, kit: [K('March Step', 'walk'), K('Drum Roll', 'barrage', { waves: 2 })] },
  { k: 'rustbucket', name: 'Rustbucket, the Junkyard Giant', fam: 'Robot', elem: 'earth', model: 'forgetitan', color: 0x8a5a3a, accent: 0xffe060, scale: 2.8, moves: ['slam', 'lob', 'spin', 'summon', 'shield'], armor: true, summon: [1, 5], kit: [K('Junk Rain', 'rain', { look: 'rock', n2: 10 }), K('Spin Cycle', 'vortex'), K('Bolt Lines', 'star', { lines: 6, volleys: 1 })] },
  { k: 'drillmole', name: 'Drillmole MK-II', fam: 'Robot', elem: 'earth', model: 'mole', color: 0xffc030, accent: 0x2a2a2a, scale: 2.6, moves: ['burrow', 'charge', 'rockfall', 'spread'], kit: [K('Tunnel Rush', 'rush', { q: ['burrow', 'burrow', 'burrow'] }), K('Ore Blast', 'star', { lines: 8, volleys: 1 }), K('Cave-in', 'rain', { look: 'rock', n2: 12 })] },
  { k: 'ampletron', name: 'Ampletron, the Storm Engine', fam: 'Robot', elem: 'wind', model: 'shardgolem', soon: true, color: 0x3a4a6a, accent: 0xfff26a, scale: 3.6, moves: ['beam', 'slam', 'charge', 'summon', 'shield', 'grid'], summon: [1], show: true, kit: [K('Lightning Grid', 'grid'), K('Thunder Strike', 'rain', { look: 'bolt', n2: 12, col: 0xfff26a }), K('Overload', 'nova', { r: 9, ph: 1 }), K('Rocket Stomp', 'leapquake', { rings: 3, ph: 2 })] },
  { k: 'tockwarden', name: 'Tockwarden, the Clocktower Knight', fam: 'Robot', elem: 'none', model: 'mirrorknight', color: 0x8a8c94, accent: 0xc89a3c, scale: 2.8, moves: ['blink', 'charge', 'spin', 'beam', 'decoy'], kit: [K('Tick-Tock Lines', 'star', { lines: 12, volleys: 2, col: 0xc89a3c }), K('Pendulum Sweep', 'sweep', { arc: 3 }), K('Midnight Toll', 'nova')] },
  { k: 'clanksalot', name: 'Sir Clanksalot, the Haunted Armour', fam: 'Robot', elem: 'none', model: 'voidknight', color: 0xc6ced9, accent: 0x9affd0, scale: 2.6, moves: ['charge', 'spin', 'blink', 'shield', 'slam'], kit: [K('Clatter Quake', 'quake', { rings: 2 }), K('Armour Toss', 'rain', { look: 'rock', n2: 8 }), K('Spirit Lines', 'star', { lines: 6, volleys: 1, col: 0x9affd0 })] },
  // aliens and cosmic
  { k: 'zorbleflux', name: 'Zorbleflux, the Saucer Squid', fam: 'Alien', elem: 'wind', model: 'jelly', soon: true, color: 0xc6ced9, accent: 0x7affc8, scale: 2.6, fly: 'float', moves: ['pull', 'beam', 'spread', 'summon'], summon: [6], kit: [K('Probe Rain', 'rain', { look: 'bolt', col: 0x7affc8 }), K('Crop Circles', 'star', { lines: 8, volleys: 1, col: 0x7affc8 }), K('Gravity Lift', 'vortex')] },
  { k: 'blipblorp', name: 'Blipblorp, the Brain in a Jar', fam: 'Alien', elem: 'none', model: 'prism', soon: true, color: 0x9fe8f4, accent: 0xff8ad0, scale: 2.6, moves: ['beam', 'blink', 'shield', 'pull', 'decoy'], kit: [K('Brain Wave', 'quake', { rings: 3 }), K('Mind Bolts', 'barrage', { waves: 3 }), K('Think Tank', 'grid', { ph: 1 })] },
  { k: 'kometa', name: 'Kometa, the Comet Hound', fam: 'Alien', elem: 'fire', model: 'hound', color: 0x5a4a5a, accent: 0xff6a10, scale: 2.4, moves: ['charge', 'meteor', 'leap', 'spread'], hit: 'burn', kit: [K('Comet Dash', 'rush', { q: ['charge', 'charge', 'charge'] }), K('Space Rocks', 'rain', { look: 'meteor', n2: 12 }), K('Burning Trail', 'field', { pk: 'lava' })] },
  { k: 'orbicus', name: 'Orbicus, the Gravity Eye', fam: 'Alien', elem: 'none', model: 'gazer', color: 0xf0f0f0, accent: 0xb44cff, scale: 2.8, fly: 'float', moves: ['beam', 'pull', 'blink', 'summon'], summon: [6], kit: [K('Event Horizon', 'vortex'), K('Gravity Wells', 'field', { pk: 'gel', st: 'web' }), K('Orbit Sweep', 'sweep', { arc: 3.4 }), K('Star Grid', 'grid', { ph: 1 })] },
  { k: 'nullmaw', name: 'Nullmaw, the Hungry Black Hole', fam: 'Alien', elem: 'none', model: 'voidspawn', soon: true, color: 0x14101c, accent: 0xff8a2c, scale: 3.0, fly: 'float', moves: ['pull', 'beam', 'spread', 'blink'], kit: [K('Event Horizon', 'vortex'), K('Spaghetti Lines', 'star', { lines: 8, volleys: 2, col: 0xff8a2c }), K('Star Spit', 'barrage', { waves: 3 })] },
  // bugs
  { k: 'hornbuster', name: 'Hornbuster, the Rhino Beetle', fam: 'Bug', elem: 'earth', model: 'gembeetle', color: 0x2a6a3a, accent: 0x8fd14f, scale: 2.4, moves: ['charge', 'bite', 'slam', 'shield'], armor: true, dizzy: { after: ['charge'], every: 2, t: 2.5 }, kit: [K('Horn Flip', 'quake', { rings: 1 }), K('Beetle Rush', 'rush', { q: ['charge', 'charge'] })] },
  { k: 'crumbs', name: 'Colonel Crumbs, the Army Ant General', fam: 'Bug', elem: 'earth', model: 'beetle', soon: true, color: 0x8a2a1a, accent: 0xffc93c, scale: 2.4, moves: ['summon', 'howl', 'lob', 'bite', 'charge'], summon: [4], kit: [K('March!', 'walk'), K('Ant Wave', 'summon'), K('Sticky Crumbs', 'field', { pk: 'gel' })] },
  { k: 'scythara', name: 'Scythara, the Orchid Mantis', fam: 'Bug', elem: 'wind', model: 'wasp', soon: true, color: 0xffb0d8, accent: 0xffffff, scale: 2.6, moves: ['blink', 'charge', 'spin', 'spread', 'decoy'], kit: [K('Petal Storm', 'whirl', { n2: 3, col: 0xffb0d8 }), K('Blade Lines', 'star', { lines: 4, volleys: 3 }), K('Bloom Trap', 'field', { pk: 'spore', ph: 1 })] },
  { k: 'moonmoth', name: 'Moonmoth Lumina', fam: 'Bug', elem: 'wind', model: 'cavebat', soon: true, color: 0xe8e0d0, accent: 0xb8c8ff, scale: 2.8, fly: 'fly', moves: ['swoop', 'spread', 'blink', 'heal'], pool: 'spore', hit: 'poison', kit: [K('Moon Dust', 'field', { pk: 'spore' }), K('Wing Gale', 'whirl', { n2: 2 }), K('Moonbeams', 'rain', { look: 'bolt', col: 0xfff6a0 })] },
  { k: 'harrow', name: 'The Hundred-Step Harrow', fam: 'Bug', elem: 'earth', model: 'wyrm', color: 0x6a2a1a, accent: 0xffc93c, scale: 2.6, moves: ['burrow', 'charge', 'breath', 'spin'], hit: 'poison', kit: [K('Coil Trap', 'vortex'), K('Tunnel Ambush', 'rush', { q: ['burrow', 'burrow', 'burrow'] }), K('Venom Rain', 'rain', { look: 'lob', pk: 'poison', st: 'poison' })] },
  { k: 'starmite', name: 'Starmite Queen', fam: 'Bug', elem: 'wind', model: 'glassspider', color: 0x7ae0ff, accent: 0xb48cff, scale: 2.8, moves: ['summon', 'beam', 'spread', 'shield', 'heal'], hit: 'web', summon: [6], kit: [K('Crystal Web', 'star', { lines: 6, volleys: 1, st: 'web', col: 0x7ae0ff }), K('Egg Rain', 'rain', { look: 'lob', pk: 'gel' }), K('Prism Sweep', 'sweep', { arc: 2.8 })] },
  // mythic
  { k: 'talonmane', name: 'Talonmane, the Griffin Lord', fam: 'Mythic', elem: 'wind', model: 'thunderroc', soon: true, color: 0xf4f0e0, accent: 0xc8a070, scale: 2.8, fly: 'fly', moves: ['swoop', 'charge', 'howl', 'dive'], kit: [K('Sky Screech', 'quake', { rings: 2 }), K('Feather Volley', 'barrage', { waves: 2 }), K('Gale Pounce', 'whirl', { n2: 2 })] },
  { k: 'grumble', name: 'Grumble, Rumble & Tumble, the Three-Headed Hound', fam: 'Mythic', elem: 'fire', model: 'hound', color: 0x3a2622, accent: 0xff6a2c, scale: 2.8, moves: ['breath', 'bite', 'charge', 'howl'], hit: 'burn', dizzy: { after: ['breath'], every: 3, t: 3 }, kit: [K('Triple Fire', 'star', { lines: 3, volleys: 3, col: 0xff6a2c, el: 'fire' }), K('Fire Snore', 'field', { pk: 'lava' }), K('Puppy Rush', 'rush', { q: ['charge', 'charge', 'charge'] })] },
  { k: 'riddlepaw', name: 'Riddlepaw, the Sky Sphinx', fam: 'Mythic', elem: 'earth', model: 'sabrecat', soon: true, color: 0xd8b878, accent: 0x2a5a9a, scale: 3.0, moves: ['beam', 'slam', 'rockfall', 'shield', 'summon'], summon: [3], kit: [K('Sand Riddle', 'grid', { col: 0xe8c890 }), K('Pyramid Lines', 'star', { lines: 4, volleys: 3 }), K('Sandstorm', 'whirl', { n2: 3, col: 0xe8c890 })] },
  { k: 'prismhorn', name: 'Prismhorn, the Rainbow Unicorn', fam: 'Mythic', elem: 'earth', cycle: true, model: 'ram', color: 0xf4f8ff, accent: 0xff7ab8, scale: 2.6, moves: ['charge', 'beam', 'leap', 'heal'], kit: [K('Rainbow Sweep', 'sweep', { arc: 3.2 }), K('Prism Rain', 'rain', { look: 'elem' }), K('Hoof Quake', 'quake', { rings: 2 })] },
  { k: 'mazehorn', name: 'Mazehorn, the Labyrinth Bull', fam: 'Mythic', elem: 'earth', model: 'golem', soon: true, color: 0x5a3a2a, accent: 0xf4f0e0, scale: 3.0, moves: ['charge', 'slam', 'spin', 'summon'], summon: [4], dizzy: { after: ['charge', 'rush'], every: 2, t: 3 }, kit: [K('Maze Walls', 'grid', { col: 0x8a6a4a }), K('Horn Charge', 'rush', { q: ['charge', 'charge', 'charge'] }), K('Stone Quake', 'quake', { rings: 3 })] },
  // elementals
  { k: 'blazeheart', name: 'Blazeheart, the Living Bonfire', fam: 'Elemental', elem: 'fire', model: 'elemental', color: 0x3a2a28, accent: 0xff6a10, scale: 3.0, moves: ['breath', 'meteor', 'spread', 'charge'], immune: ['fire'], hit: 'burn', kit: [K('Flame Ring', 'nova'), K('Fire Lines', 'star', { lines: 6, volleys: 2, el: 'fire' }), K('Lava Floor', 'field', { pk: 'lava', ph: 1 })] },
  { k: 'tidecrown', name: 'Tidecrown, the Wave Giant', fam: 'Elemental', elem: 'water', model: 'elemental', color: 0x1c6ac8, accent: 0x7ad8ff, scale: 3.0, moves: ['slam', 'lob', 'pull', 'beam'], hit: 'freeze', kit: [K('Tidal Rings', 'quake', { rings: 3 }), K('Waterspouts', 'whirl', { n2: 3, el: 'water' }), K('Big Wave', 'safezone', { el: 'water', ph: 1 })] },
  { k: 'galeheart', name: 'Galeheart, the Whirlwind Lord', fam: 'Elemental', elem: 'wind', model: 'elemental', color: 0x9a8ad8, accent: 0xe8f8ff, scale: 3.0, moves: ['blink', 'spread', 'charge', 'pull'], kit: [K('Cyclones', 'whirl', { n2: 4 }), K('Gale Blades', 'barrage', { waves: 3 }), K('Thunderclap', 'rain', { look: 'bolt', col: 0xfff6a0 })] },
  { k: 'quadrael', name: 'Quadrael, the Four-Fold Elemental', fam: 'Elemental', elem: 'earth', cycle: true, model: 'elemental', color: 0x6a8a3a, accent: 0xc8401c, scale: 3.4, moves: ['slam', 'breath', 'beam', 'charge', 'summon'], summon: [6], kit: [K('Elemental Cataclysm', 'rain', { look: 'elem', n2: 12 }), K('Four Winds', 'whirl', { n2: 4 }), K('Element Grid', 'grid'), K('Prime Nova', 'nova', { r: 10, ph: 2 })] },
  // wildcards: candy, toys, plants, haunted
  { k: 'gummaroo', name: 'Gummaroo, the Gummy Bear Giant', fam: 'Wildcard', elem: 'none', model: 'kingslime', color: 0xff4a5a, accent: 0xffffff, scale: 2.6, moves: ['leap', 'lob', 'slam'], pool: 'gel', splitAt: [0.5], summon: [0], kit: [K('Belly Bounce', 'leapquake', { rings: 1 }), K('Gummy Rain', 'rain', { look: 'lob', pk: 'gel', col: 0xff4a5a })] },
  { k: 'chompetal', name: 'Chompetal, the Giant Flytrap', fam: 'Wildcard', elem: 'earth', model: 'cactus', soon: true, color: 0x3f9a3a, accent: 0xff5a7a, scale: 2.8, still: true, moves: ['bite', 'spread', 'pull', 'summon'], summon: [2], kit: [K('Seed Spray', 'barrage', { waves: 2 }), K('Root Lines', 'star', { lines: 6, volleys: 1, col: 0x8a6a3a }), K('Pollen Puff', 'field', { pk: 'spore' })] },
  { k: 'pumpkrin', name: 'Pumpkrin, the Harvest Lantern', fam: 'Wildcard', elem: 'fire', model: 'treant', color: 0xff8a1c, accent: 0xffe060, scale: 2.6, moves: ['lob', 'summon', 'charge', 'breath'], pool: 'lava', summon: [7], kit: [K('Pumpkin Patch', 'field', { pk: 'lava' }), K('Candle Flare', 'nova'), K('Seed Rain', 'rain', { look: 'lob' })] },
  { k: 'calliope', name: 'Phantom Calliope, the Haunted Carousel', fam: 'Wildcard', elem: 'none', model: 'shroom', soon: true, color: 0xff7ab8, accent: 0x9fe8f4, scale: 3.2, moves: ['spin', 'summon', 'spread', 'beam'], summon: [3], kit: [K('Merry-Go-Round', 'whirl', { n2: 4, col: 0xff7ab8 }), K('Music Box Barrage', 'barrage', { waves: 3 }), K('Carousel Grid', 'grid', { col: 0xff9ad0 })] },
  { k: 'jackbox', name: 'Jack-in-the-Boxer', fam: 'Wildcard', elem: 'wind', model: 'imp', soon: true, color: 0x3a5ad8, accent: 0xffc93c, scale: 2.6, moves: ['burrow', 'leap', 'bite', 'blink', 'decoy'], kit: [K('Pop Goes the Punch', 'rush', { q: ['burrow', 'leap', 'burrow', 'leap'] }), K('Confetti Barrage', 'barrage', { waves: 2 }), K('Spring Quake', 'quake', { rings: 2 })] },
  // the grand finale
  { k: 'kaleidrax', name: 'Kaleidrax, the Thousand-Form Titan', fam: 'Finale', elem: 'earth', cycle: true, model: 'voidking', soon: true, color: 0xd8e4f0, accent: 0xff5a5a, scale: 4.2, moves: ['charge', 'leap', 'breath', 'beam', 'summon', 'meteor', 'tailwhip', 'dive', 'grid', 'safezone'], summon: [0, 6, 1], show: true, finale: { n: 'Kaleido Shatter', t: 6 },
    ph: ['Beast Form', 'Final Form'], kit: [K('Stampede', 'rush', { q: ['charge', 'charge', 'charge'] }), K('Earthshatter', 'quake', { rings: 3 }), K('Kaleidoscope Storm', 'rain', { look: 'elem', n2: 12 }), K('Prism Grid', 'grid', { ph: 1 }), K('Thousand Forms', 'nova', { r: 11, ph: 2 }), K('Shatter Realm', 'barrage', { waves: 3, ph: 2 })] },
];
export const BY_KEY = Object.fromEntries(ROSTER.map((b, i) => [b.k, i]));

// ---- helper monsters the bosses call (summon codes 0..7)
export const ADDS = [
  { name: 'Arena Gummy', model: 'slime', color: 0xff6ab0, accent: 0xffffff, elem: 'none', atk: 'bite', hop: true },
  { name: 'Gear Drone', model: 'prism', color: 0x8a8c94, accent: 0xfff26a, elem: 'wind', atk: 'shot', fly: 'float' },
  { name: 'Snapbud', model: 'cactus', color: 0x4aa040, accent: 0xff5a7a, elem: 'earth', atk: 'shot', still: true },
  { name: 'Quickfoot', model: 'sabrecat', color: 0x3a8a8a, accent: 0xfff6a0, elem: 'wind', atk: 'bite', small: true, spd: 1 },
  { name: 'Ant Soldier', model: 'scorpion', color: 0x8a2a1a, accent: 0x3a1a10, elem: 'earth', atk: 'bite' },
  { name: 'Junk Crawler', model: 'beetle', color: 0x8a5a3a, accent: 0xffe060, elem: 'fire', atk: 'bite', death: 'explode' },
  { name: 'Star Spark', model: 'wisp', color: 0x9ff4ff, accent: 0xffffff, elem: 'wind', atk: 'shot', fly: 'float' },
  { name: 'Pumpkin Pal', model: 'slime', color: 0xff8a1c, accent: 0xffe060, elem: 'fire', atk: 'bite', hop: true, death: 'explode' },
];

// monster definition for an arena code (null if unknown)
const defs = new Map();
export function arenaDef(code) {
  if (defs.has(code)) return defs.get(code);
  let d = null;
  if (code >= 0 && code < ADDS.length) d = { ...ADDS[code], lair: 'Battle Arena', arenaAdd: true };
  else if (code >= BOSS_CODE && code < BOSS_CODE + ROSTER.length || code >= CHAMP_CODE && code < CHAMP_CODE + ROSTER.length) {
    const crown = code >= CHAMP_CODE, b = ROSTER[code - (crown ? CHAMP_CODE : BOSS_CODE)];
    d = { ...b, lair: 'Battle Arena', elem: b.elem, scale: b.scale * (crown ? 1.2 : 1), crown, kit: { ph: b.ph || ['Rising Fury', 'Last Stand'], ab: b.kit }, summon: b.summon || [0, 6], arenaBoss: true };
    if (crown) d.name = b.name.split(',')[0] + ' the Champion';
  } else if (code >= DECOY_CODE && code < DECOY_CODE + ROSTER.length) { // a look-alike copy: an ordinary monster that pops in a few hits
    const b = ROSTER[code - DECOY_CODE];
    d = { k: b.k, name: b.name.split(',')[0] + '?', model: b.model, color: b.color, accent: b.accent, scale: b.scale, elem: b.elem, fly: b.fly, atk: b.fly ? 'shot' : 'bite', moves: [], lair: 'Battle Arena', decoy: true };
  }
  defs.set(code, d); return d;
}

// ---- the stage plan: 15 bands of 10 (docs/ARENA_BESTIARY.md 3.2)
export const BANDS = [
  { name: 'Rookie Ring', pool: ['gummaroo', 'boulderclaw', 'sparkscale', 'hornbuster'], champ: 'hornbuster' },
  { name: 'Bronze Bout', pool: ['stompjaw', 'hootmoon', 'clockspring', 'chompetal', 'sparkscale'], champ: 'stompjaw' },
  { name: 'Dust Bowl', pool: ['cliffbeak', 'finstorm', 'crumbs', 'rustbucket'], champ: 'rustbucket', show: { 25: 'skyneck' } },
  { name: 'Frost Pit', pool: ['glacivern', 'grizzlord', 'zorbleflux', 'pumpkrin'], champ: 'glacivern' },
  { name: 'Bloom Court', pool: ['shieldhorn', 'inkwell', 'scythara', 'mossmantle'], show: { 50: 'twinmaw' } },
  { name: 'Iron Yard', pool: ['rhinorok', 'blipblorp', 'moonmoth', 'clanksalot', 'skyray'], champ: 'blipblorp' },
  { name: 'High Winds', pool: ['galequill', 'shellfort', 'drillmole', 'talonmane'], champ: 'shellfort' },
  { name: 'Storm Ring', pool: ['nimbus', 'clubtail', 'grumble', 'blazeheart'], champ: 'grumble', show: { 75: 'ampletron' } },
  { name: 'Sun Court', pool: ['tidecrown', 'snapdash', 'kometa', 'riddlepaw'], champ: 'riddlepaw' },
  { name: 'Rainbow Rise', pool: ['galeheart', 'harrow', 'prismhorn', 'stompjaw'], show: { 100: 'solmagnus' } },
  { name: 'Titan Steps', pool: ['mountainheart', 'coralcrag', 'sunmane', 'tockwarden'], champ: 'coralcrag' },
  { name: 'Ember Sky', pool: ['emberplume', 'starmite', 'tuskquake', 'rustbucket'], champ: 'tuskquake' },
  { name: 'Moonlit Fair', pool: ['orbicus', 'glimmerjelly', 'calliope', 'jackbox'], champ: 'orbicus', show: { 125: 'umbrawhal' } },
  { name: 'Starfall', pool: ['nebulith', 'mazehorn', 'glacivern', 'shellfort'], champ: 'nebulith' },
  { name: 'Hall of Legends', pool: ['quadrael', 'nullmaw', 'skyneck', 'twinmaw', 'ampletron', 'solmagnus', 'umbrawhal'], show: { 150: 'kaleidrax' } },
];
// what stage s holds: { s, band, bandName, key, code, kind: 'regular' | 'champion' | 'showcase', name, M, lvl, rec, hpMul }
export function stage(s) {
  s = Math.max(1, Math.min(MAX_STAGE, Math.round(s) || 1));
  const bi = Math.floor((s - 1) / 10), band = BANDS[bi], inBand = s - bi * 10;
  let key, kind = 'regular';
  if (band.show && band.show[s]) { key = band.show[s]; kind = 'showcase'; }
  else if (inBand === 10 && band.champ) { key = band.champ; kind = 'champion'; }
  else {
    let i = 0; for (let t = bi * 10 + 1; t < s; t++) if (!(band.show && band.show[t])) i++; // regular stages before this one in the band
    key = band.pool[i % band.pool.length];
    if (inBand === 9 && key === band.champ) key = band.pool[(i + 1) % band.pool.length]; // never the same boss twice in a row
  }
  const idx = BY_KEY[key], b = ROSTER[idx], crown = kind === 'champion';
  return { s, band: bi + 1, bandName: band.name, key, code: (crown ? CHAMP_CODE : BOSS_CODE) + idx, kind,
    name: crown ? b.name.split(',')[0] + ' the Champion' : b.name, M: power(s), lvl: bossLevel(s), rec: recLevel(s),
    hpMul: power(s) * (kind === 'showcase' ? 1.3 : crown ? 1.15 : 1) };
}
export const partyHp = (n) => 1 + PARTY_HP * Math.max(0, n - 1);
// stages a run may start from, given the highest stage cleared
export function starts(best) { const l = [1]; for (let c = 10; c <= Math.min(best, MAX_STAGE - 1); c += 10) l.push(c + 1); return l; }
export const fervor = (cleared) => Math.min(FERVOR_MAX, FERVOR * cleared);

// ---- rewards for clearing stage s (first: never cleared before by this hero; streak: stages cleared in this run, this one included)
export const ORE_BANDS = [[20, 'ore_copper', 2, 3], [45, 'ore_iron', 3, 4], [75, 'ore_silver', 3, 5], [110, 'ore_gold', 4, 5], [150, 'ore_void', 4, 6]];
export function oreFor(s) { return ORE_BANDS.find((o) => s <= o[0]) || ORE_BANDS[ORE_BANDS.length - 1]; }
export const MEDAL_PER = { regular: 1, champion: 3, showcase: 10 };
export function reward(s, first, streak = 1, rnd = Math.random) {
  const st = stage(s), base = mobStats(st.lvl, {}, 'boss'), k = first ? 1 : 0.3;
  const [, ore, lo, hi] = oreFor(s), mul = st.kind === 'showcase' ? 3 : st.kind === 'champion' ? 2 : 1;
  const items = [];
  const on = Math.max(1, Math.round((lo + Math.floor(rnd() * (hi - lo + 1))) * mul * k)); items.push([ore, on]);
  if (st.kind !== 'regular' && first) items.push([BREWS[Math.floor(rnd() * BREWS.length)] + '_' + brewGrade(s), 1]);
  if (streak > 0 && streak % 10 === 0) items.push([BREWS[Math.floor(rnd() * BREWS.length)] + '_' + brewGrade(s), 1], [ore, 2]);
  else if (streak > 0 && streak % 5 === 0) items.push([ore, 1]);
  const gear = first ? MILESTONES.filter((m) => m.s === s).map((m) => m.id) : [];
  return { coins: Math.round(base.coins * 0.5 * st.M / 5 * k), xp: Math.round(base.xp * (1 + st.M / 10) * k), items, gear,
    medals: MEDAL_PER[st.kind] + (streak > 0 && streak % 10 === 0 ? 3 : 0), potions: streak > 0 && streak % 5 === 0 ? 2 : 0 };
}
const BREWS = ['might', 'iron', 'swift', 'focus', 'keen'];
const brewGrade = (s) => Math.min(5, 2 + Math.floor(s / 40));

// first clear of these stages gives a piece of arena gear (data.js defines the items)
export const MILESTONES = [
  { s: 10, id: 'acc_arena1' }, { s: 20, id: 'boots_stomp' }, { s: 25, id: 'helm_longneck' }, { s: 30, id: 'mask_junk' },
  { s: 40, id: 'helm_frostwing' }, { s: 50, id: 'acc_twinmaw' }, { s: 60, id: 'mask_brain' }, { s: 70, id: 'helm_lighthouse' },
  { s: 75, id: 'boots_storm' }, { s: 90, id: 'mask_riddle' }, { s: 100, id: 'helm_sunforge' }, { s: 110, id: 'boots_reef' },
  { s: 125, id: 'acc_eclipse' }, { s: 140, id: 'mask_starscale' }, { s: 150, id: 'acc_kaleido' }, { s: 150, id: 'helm_arena' },
];
// the Arena Master's medal shop: [item id, how many, medals]. Milestone gear you missed comes back here once you are past it.
export const MEDAL_SHOP = [
  ['ore_copper', 5, 2], ['ore_iron', 5, 3], ['ore_silver', 5, 5], ['ore_gold', 5, 8], ['ore_void', 5, 12],
  ['elixir_atk', 2, 3], ['elixir_guard', 2, 3], ['phoenix', 1, 15],
];
export const MILESTONE_PRICE = (s) => 10 + Math.round(s / 5);
