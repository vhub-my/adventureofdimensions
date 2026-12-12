// World generation, chunk storage and meshing for Adventure of Dimensions (v2 world, 1280 x 1280).
import * as THREE from 'three';
import { HEROES, HERO_ORDER } from './data.js';

export const CH = 16, WH = 80, SEA = 20, WORLD = 1280, LAVA_LVL = 23;

// ---------------------------------------------------------------- blocks
export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, SANDSTONE: 5, WATER: 6, LOG: 7, LEAVES: 8, PLANKS: 9,
  SNOW: 10, ICE: 11, LAVA: 12, BASALT: 13, OBSIDIAN: 14, CRYS_PINK: 15, CRYS_CYAN: 16, CRYS_PURPLE: 17,
  TURF: 18, PATH: 19, COBBLE: 20, ROOF: 21, GLASS: 22, CACTUS: 23, SPRUCE: 24, VOID: 25, DEADWOOD: 26,
  GLOW: 27, MAGMA: 28, BEDROCK: 29, WAYSTONE: 30, ALTAR: 31, CHEST: 32, PORTAL: 33, WOOL_RED: 34,
  WOOL_WHITE: 35, HAY: 36, SNOWLEAF: 37, BRICK: 38, WHITELOG: 39, GOLD: 40, SNOWGRASS: 41,
  // v2
  ORE_COPPER: 42, ORE_IRON: 43, ORE_SILVER: 44, ORE_GOLD: 45, ORE_VOID: 46, BLOOM: 47, STASH: 48, BOARD: 49,
  SOIL: 50, FENCE: 51, BED: 52, MOSSY: 53, DARKPLANK: 54, LANTERN: 55, WOOL_BLUE: 56, WOOL_GREEN: 57,
  WOOL_YELLOW: 58, MARBLE: 59, CORAL_PINK: 60, CORAL_ORANGE: 61, LEAVES_GOLD: 62, LEAVES_DARK: 63,
  MUSHROOM: 64, PACKED_ICE: 65, CLAY_RED: 66, CLAY_ORANGE: 67, ASH: 68, CRATE: 69, BARREL: 70, DUMMY: 71,
  ANVIL: 72, RUNE_EARTH: 73, RUNE_FIRE: 74, RUNE_WATER: 75, RUNE_WIND: 76, VOIDGRASS: 77, GRAVEL: 78,
  MOSSGRASS: 79, DRYGRASS: 80, FLOWERS: 81, PALMLEAF: 82, WOOL_PURPLE: 83, BONE: 84,
  // v3: mechanic blocks, ritual objects, party sites, caves
  QUICKSAND: 85, BOUNCE: 86, VENT: 87, WEB: 88, BRAZIER_OFF: 89, BRAZIER_ON: 90, LANTERN_OFF: 91, LANTERN_ON: 92,
  PYLON_OFF: 93, PYLON_ON: 94, BELL: 95, GONG: 96, GEYSER: 97, PRISM: 98, RIFT_STONE: 99, RUNE_PLATE: 100,
  SEAL: 101, VAULTSTONE: 102, GLOWSHROOM: 103, DEEPSTONE: 104, MUD: 105, SIGIL: 106, GLOWMOSS: 107,
  // v4: the walled city
  BOOKSHELF: 108, EGG: 109,
  // v5: slate roofs for the castle spires
  SLATE: 110,
  // v6: the potion-only special areas (Sunken Abyss, Sky Isles, Magma Heart)
  ABYSS_ROCK: 111, SEAGLASS: 112, BUBBLE_VENT: 113, CLOUD: 114, HEARTSTONE: 115,
};

// tile indices in the atlas
const T = {
  grassTop: 0, grassSide: 1, dirt: 2, stone: 3, sand: 4, sandstone: 5, water: 6, logSide: 7, logTop: 8,
  leaves: 9, planks: 10, snow: 11, ice: 12, lava: 13, basalt: 14, obsidian: 15, crysPink: 16, crysCyan: 17,
  crysPurple: 18, turfTop: 19, turfSide: 20, path: 21, cobble: 22, roof: 23, glass: 24, cactus: 25,
  spruce: 26, voidstone: 27, deadwood: 28, glow: 29, magma: 30, bedrock: 31, waystone: 32, altar: 33,
  chest: 34, portal: 35, woolRed: 36, woolWhite: 37, hay: 38, snowleaf: 39, brick: 40, whitelog: 41,
  gold: 42, snowSide: 43, chestTop: 44, amethyst: 45,
  oreCopper: 46, oreIron: 47, oreSilver: 48, oreGold: 49, oreVoid: 50, bloom: 51, stash: 52, stashTop: 53,
  board: 54, soilTop: 55, fence: 56, bedTop: 57, bedSide: 58, mossy: 59, darkplank: 60, lantern: 61,
  woolBlue: 62, woolGreen: 63, woolYellow: 64, marble: 65, coralPink: 66, coralOrange: 67, leavesGold: 68,
  leavesDark: 69, mushroom: 70, packedIce: 71, clayRed: 72, clayOrange: 73, ash: 74, crate: 75,
  barrel: 76, barrelTop: 77, dummy: 78, anvil: 79, runeEarth: 80, runeFire: 81, runeWater: 82, runeWind: 83,
  voidgrassTop: 84, voidgrassSide: 85, gravel: 86, mossgrassTop: 87, mossgrassSide: 88, drygrassTop: 89,
  drygrassSide: 90, flowers: 91, palmleaf: 92, woolPurple: 93, bone: 94, soilSide: 95,
  quicksand: 96, bounceTop: 97, bounceSide: 98, ventTop: 99, ventSide: 100, web: 101, brazierOff: 102, brazierOn: 103,
  brazierTopOff: 104, brazierTopOn: 105, lanternOff: 106, lanternOn: 107, pylonOff: 108, pylonOn: 109, bell: 110,
  gong: 111, geyserTop: 112, prism: 113, riftStone: 114, runePlate: 115, seal: 116, vaultstone: 117, glowshroom: 118,
  deepstone: 119, mud: 120, sigil: 121, glowmoss: 122, bookshelf: 123, eggTop: 124, egg: 125, slate: 126,
  abyssRock: 127, seaGlass: 128, bubbleVent: 129, cloud: 130, heartstone: 131,
};

// [name, top, side, bottom, flags, glow]  flags: s=solid o=opaque f=fluid u=unbreakable b=bright
// glow = light emitted by the block, 0..1 (used by the mesher's block-light bake)
const DEF = [];
function def(id, name, top, side, bottom, flags = 'so', glow = 0) {
  DEF[id] = {
    name, tiles: [top, side, bottom], solid: flags.includes('s'), opaque: flags.includes('o'),
    fluid: flags.includes('f'), unbreakable: flags.includes('u'), bright: flags.includes('b'), glow,
  };
}
const def1 = (id, name, t, flags, glow) => def(id, name, t, t, t, flags, glow);
def(B.AIR, 'Air', 0, 0, 0, '');
def(B.GRASS, 'Grass', T.grassTop, T.grassSide, T.dirt);
def1(B.DIRT, 'Dirt', T.dirt);
def1(B.STONE, 'Stone', T.stone);
def1(B.SAND, 'Sand', T.sand);
def1(B.SANDSTONE, 'Sandstone', T.sandstone);
def1(B.WATER, 'Water', T.water, 'fu');
def(B.LOG, 'Log', T.logTop, T.logSide, T.logTop);
def1(B.LEAVES, 'Leaves', T.leaves);
def1(B.PLANKS, 'Planks', T.planks);
def1(B.SNOW, 'Snow', T.snow);
def1(B.ICE, 'Ice', T.ice);
def1(B.LAVA, 'Lava', T.lava, 'ofub');
def1(B.BASALT, 'Basalt', T.basalt);
def1(B.OBSIDIAN, 'Obsidian', T.obsidian);
def1(B.CRYS_PINK, 'Rose Crystal', T.crysPink, 'sob');
def1(B.CRYS_CYAN, 'Sky Crystal', T.crysCyan, 'sob');
def1(B.CRYS_PURPLE, 'Dusk Crystal', T.crysPurple, 'sob');
def(B.TURF, 'Crystal Turf', T.turfTop, T.turfSide, T.amethyst);
def(B.PATH, 'Path', T.path, T.path, T.dirt);
def1(B.COBBLE, 'Cobble', T.cobble);
def1(B.ROOF, 'Roof Tile', T.roof);
def1(B.GLASS, 'Glass', T.glass);
def1(B.CACTUS, 'Cactus', T.cactus);
def1(B.SPRUCE, 'Pine Needles', T.spruce);
def1(B.VOID, 'Voidstone', T.voidstone);
def1(B.DEADWOOD, 'Deadwood', T.deadwood);
def1(B.GLOW, 'Glowstone', T.glow, 'sob');
def1(B.MAGMA, 'Magma Rock', T.magma, 'sob');
def1(B.BEDROCK, 'Bedrock', T.bedrock, 'sou');
def1(B.WAYSTONE, 'Waystone', T.waystone, 'soub');
def1(B.ALTAR, 'Altar', T.altar, 'soub');
def(B.CHEST, 'Chest', T.chestTop, T.chest, T.chestTop, 'sou');
def1(B.PORTAL, 'Rift', T.portal, 'ub');
def1(B.WOOL_RED, 'Red Cloth', T.woolRed);
def1(B.WOOL_WHITE, 'White Cloth', T.woolWhite);
def1(B.HAY, 'Hay', T.hay);
def(B.SNOWLEAF, 'Snowy Needles', T.snow, T.snowleaf, T.spruce);
def1(B.BRICK, 'Stone Brick', T.brick);
def(B.WHITELOG, 'Pale Log', T.logTop, T.whitelog, T.logTop);
def1(B.GOLD, 'Gold Block', T.gold, 'sob');
def(B.SNOWGRASS, 'Snowy Ground', T.snow, T.snowSide, T.dirt);
def1(B.ORE_COPPER, 'Copper Ore', T.oreCopper);
def1(B.ORE_IRON, 'Iron Ore', T.oreIron);
def1(B.ORE_SILVER, 'Silver Ore', T.oreSilver);
def1(B.ORE_GOLD, 'Gold Ore', T.oreGold);
def1(B.ORE_VOID, 'Void Ore', T.oreVoid, 'sob');
def1(B.BLOOM, 'Herb Bloom', T.bloom);
def(B.STASH, 'Storage Chest', T.stashTop, T.stash, T.stashTop, 'sou');
def(B.BOARD, 'Bounty Board', T.planks, T.board, T.planks, 'sou');
def(B.SOIL, 'Farm Soil', T.soilTop, T.soilSide, T.dirt, 'sou');
def(B.FENCE, 'Fence', T.planks, T.fence, T.planks);
def(B.BED, 'Bed', T.bedTop, T.bedSide, T.planks, 'sou');
def1(B.MOSSY, 'Mossy Stone', T.mossy);
def1(B.DARKPLANK, 'Dark Planks', T.darkplank);
def1(B.LANTERN, 'Lantern', T.lantern, 'sob');
def1(B.WOOL_BLUE, 'Blue Cloth', T.woolBlue);
def1(B.WOOL_GREEN, 'Green Cloth', T.woolGreen);
def1(B.WOOL_YELLOW, 'Yellow Cloth', T.woolYellow);
def1(B.MARBLE, 'Marble', T.marble);
def1(B.CORAL_PINK, 'Rose Coral', T.coralPink);
def1(B.CORAL_ORANGE, 'Fire Coral', T.coralOrange);
def1(B.LEAVES_GOLD, 'Golden Leaves', T.leavesGold);
def1(B.LEAVES_DARK, 'Dark Leaves', T.leavesDark);
def1(B.MUSHROOM, 'Mushroom Cap', T.mushroom);
def1(B.PACKED_ICE, 'Glacier Ice', T.packedIce);
def1(B.CLAY_RED, 'Red Rock', T.clayRed);
def1(B.CLAY_ORANGE, 'Amber Rock', T.clayOrange);
def1(B.ASH, 'Ash', T.ash);
def1(B.CRATE, 'Crate', T.crate);
def(B.BARREL, 'Barrel', T.barrelTop, T.barrel, T.barrelTop);
def(B.DUMMY, 'Training Dummy', T.hay, T.dummy, T.hay, 'sou');
def1(B.ANVIL, 'Anvil', T.anvil);
def1(B.RUNE_EARTH, 'Earth Rune', T.runeEarth, 'soub');
def1(B.RUNE_FIRE, 'Fire Rune', T.runeFire, 'soub');
def1(B.RUNE_WATER, 'Water Rune', T.runeWater, 'soub');
def1(B.RUNE_WIND, 'Wind Rune', T.runeWind, 'soub');
def(B.VOIDGRASS, 'Gloom Moss', T.voidgrassTop, T.voidgrassSide, T.voidstone);
def1(B.GRAVEL, 'Gravel', T.gravel);
def(B.MOSSGRASS, 'Deep Grass', T.mossgrassTop, T.mossgrassSide, T.dirt);
def(B.DRYGRASS, 'Dry Grass', T.drygrassTop, T.drygrassSide, T.dirt);
def1(B.FLOWERS, 'Flowers', T.flowers);
def1(B.PALMLEAF, 'Palm Fronds', T.palmleaf);
def1(B.WOOL_PURPLE, 'Purple Cloth', T.woolPurple);
def1(B.BONE, 'Bone', T.bone);
def1(B.QUICKSAND, 'Quicksand', T.quicksand, 'sou');
def(B.BOUNCE, 'Bounce Cap', T.bounceTop, T.bounceSide, T.bounceSide, 'sou');
def(B.VENT, 'Wind Vent', T.ventTop, T.ventSide, T.stone, 'sou');
def1(B.WEB, 'Spider Web', T.web, '');
def(B.BRAZIER_OFF, 'Sun Brazier', T.brazierTopOff, T.brazierOff, T.brazierOff, 'sou');
def(B.BRAZIER_ON, 'Lit Sun Brazier', T.brazierTopOn, T.brazierOn, T.brazierOff, 'soub', 1);
def1(B.LANTERN_OFF, 'Great Lantern', T.lanternOff, 'sou');
def1(B.LANTERN_ON, 'Lit Great Lantern', T.lanternOn, 'soub', 1);
def1(B.PYLON_OFF, 'Prism Pylon', T.pylonOff, 'sou');
def1(B.PYLON_ON, 'Aligned Prism Pylon', T.pylonOn, 'soub', 0.9);
def1(B.BELL, 'Bell', T.bell, 'soub');
def1(B.GONG, 'War Gong', T.gong, 'soub');
def(B.GEYSER, 'Geyser Vent', T.geyserTop, T.basalt, T.basalt, 'sou', 0.3);
def(B.PRISM, 'Warp Prism', T.prism, T.prism, T.marble, 'soub', 0.7);
def1(B.RIFT_STONE, 'Rift Stone', T.riftStone, 'soub', 0.6);
def(B.RUNE_PLATE, 'Rune Plate', T.runePlate, T.brick, T.brick, 'sou', 0.4);
def1(B.SEAL, 'Twin Seal', T.seal, 'soub', 0.4);
def1(B.VAULTSTONE, 'Vault Stone', T.vaultstone, 'sou');
def1(B.GLOWSHROOM, 'Glow Cap', T.glowshroom, 'sob', 0.7);
def1(B.DEEPSTONE, 'Deepstone', T.deepstone);
def1(B.MUD, 'Mud', T.mud);
def(B.SIGIL, 'Ritual Sigil', T.sigil, T.vaultstone, T.vaultstone, 'sou', 0.4);
def(B.GLOWMOSS, 'Glow Moss', T.glowmoss, T.deepstone, T.deepstone, 'so', 0.35);
def(B.BOOKSHELF, 'Bookshelf', T.planks, T.bookshelf, T.planks);
def(B.EGG, 'Companion Egg', T.eggTop, T.egg, T.eggTop, 'soub', 0.3);
def1(B.SLATE, 'Slate Roof', T.slate);
def1(B.ABYSS_ROCK, 'Abyss Rock', T.abyssRock, 'sou');
def1(B.SEAGLASS, 'Sea Glass', T.seaGlass, 'soub', 0.6);
def(B.BUBBLE_VENT, 'Bubble Vent', T.bubbleVent, T.abyssRock, T.abyssRock, 'soub', 0.8);
def1(B.CLOUD, 'Cloud', T.cloud, 'sou');
def1(B.HEARTSTONE, 'Heartstone', T.heartstone, 'sou', 0.15);
{ // light emitted by the v1/v2 blocks
  const G = { LAVA: 1, GLOW: 1, MAGMA: 0.6, LANTERN: 0.9, CRYS_PINK: 0.45, CRYS_CYAN: 0.45, CRYS_PURPLE: 0.45, PORTAL: 0.8,
    WAYSTONE: 0.5, ALTAR: 0.5, ORE_VOID: 0.3, RUNE_EARTH: 0.35, RUNE_FIRE: 0.35, RUNE_WATER: 0.35, RUNE_WIND: 0.35 };
  for (const k in G) DEF[B[k]].glow = G[k];
}
export const BLOCKS = DEF;

// Blocks that give a material item instead of the block itself when dug.
export const GATHER = {
  [B.ORE_COPPER]: 'ore_copper', [B.ORE_IRON]: 'ore_iron', [B.ORE_SILVER]: 'ore_silver', [B.ORE_GOLD]: 'ore_gold',
  [B.ORE_VOID]: 'ore_void', [B.BLOOM]: 'herb', [B.CRYS_PINK]: 'crystal_shard', [B.CRYS_CYAN]: 'crystal_shard',
  [B.CRYS_PURPLE]: 'crystal_shard', [B.LOG]: 'wood', [B.WHITELOG]: 'wood', [B.DEADWOOD]: 'wood',
  [B.CACTUS]: 'cactus_fruit', [B.HAY]: 'wheat',
};

const N_BLOCKS = 128;
const SOLID = new Uint8Array(N_BLOCKS), OPAQUE = new Uint8Array(N_BLOCKS);
DEF.forEach((d, i) => { SOLID[i] = d.solid ? 1 : 0; OPAQUE[i] = d.opaque ? 1 : 0; });

// ---------------------------------------------------------------- atlas
const ATLAS_N = 16, TILE = 16;
let atlasCanvas = null;
export function tileCanvas() { return atlasCanvas; }
export function blockIconUV(id) { const t = DEF[id].tiles[1]; return [(t % ATLAS_N) * TILE, Math.floor(t / ATLAS_N) * TILE]; }

function makeAtlas() {
  const c = document.createElement('canvas');
  c.width = c.height = ATLAS_N * TILE;
  const g = c.getContext('2d');
  let seed = 1234;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const px = (t, x, y, r, gg, b) => {
    g.fillStyle = `rgb(${r | 0},${gg | 0},${b | 0})`;
    g.fillRect((t % ATLAS_N) * TILE + x, Math.floor(t / ATLAS_N) * TILE + y, 1, 1);
  };
  // speckled base tile; fn(x,y,rand) may return a brightness multiplier or an [r,g,b] override
  const tile = (t, col, v = 14, fn = null) => {
    for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) {
      let m = 1 + (rnd() - 0.5) * v / 50, o = null;
      if (fn) { const r = fn(x, y, rnd); if (Array.isArray(r)) o = r; else if (typeof r === 'number') m *= r; }
      const cc = o || col;
      px(t, x, y, Math.min(255, cc[0] * m), Math.min(255, cc[1] * m), Math.min(255, cc[2] * m));
    }
  };
  const brickFn = (w, h) => (x, y) => {
    const row = Math.floor(y / h); const off = (row % 2) * (w / 2);
    return (y % h === 0 || (x + off) % w === 0) ? 0.72 : 1;
  };
  const edge = (x, y) => x === 0 || y === 0 || x === 15 || y === 15;
  tile(T.grassTop, [98, 170, 72], 16);
  tile(T.dirt, [128, 92, 62], 16);
  const sideOf = (t, base, top, n = 3) => tile(t, base, 16, (x, y, r) => (y < n + (r() * 3 | 0) ? [top[0] + r() * 12, top[1], top[2]] : null));
  sideOf(T.grassSide, [128, 92, 62], [98, 170, 72]);
  tile(T.stone, [130, 132, 138], 10, (x, y, r) => (r() < 0.08 ? 0.8 : 1));
  tile(T.sand, [226, 208, 152], 8);
  tile(T.sandstone, [208, 184, 126], 6, (x, y) => (y % 5 === 0 ? 0.86 : 1));
  tile(T.water, [58, 128, 220], 8, (x, y) => ((x + y * 3) % 9 === 0 ? 1.18 : 1));
  tile(T.logSide, [108, 78, 48], 10, (x) => (x % 4 === 0 ? 0.78 : 1));
  const rings = (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.6 ? 0.6 : ((d | 0) % 2 ? 0.9 : 1); };
  tile(T.logTop, [168, 132, 84], 8, rings);
  const leafy = (t, col) => tile(t, col, 22, (x, y, r) => (r() < 0.16 ? 0.62 : 1));
  leafy(T.leaves, [58, 132, 52]);
  const plankFn = (x, y) => (y % 4 === 0 ? 0.74 : ((x + (Math.floor(y / 4) % 2) * 8) % 16 === 0 ? 0.8 : 1));
  tile(T.planks, [186, 146, 92], 8, plankFn);
  tile(T.snow, [240, 246, 252], 4);
  tile(T.ice, [160, 208, 240], 6, (x, y) => ((x * 2 + y) % 11 === 0 ? 1.12 : 1));
  tile(T.lava, [246, 120, 26], 20, (x, y, r) => (r() < 0.2 ? [255, 214, 70] : (r() < 0.12 ? [200, 60, 16] : null)));
  tile(T.basalt, [62, 58, 64], 12, (x) => (x % 5 === 0 ? 0.8 : 1));
  tile(T.obsidian, [34, 24, 52], 16, (x, y, r) => (r() < 0.06 ? [110, 70, 170] : null));
  const crys = (t, col) => tile(t, col, 10, (x, y) => ((x + y) % 6 === 0 ? 1.3 : ((x - y + 16) % 7 === 0 ? 0.8 : 1)));
  crys(T.crysPink, [244, 130, 196]); crys(T.crysCyan, [110, 226, 238]); crys(T.crysPurple, [170, 112, 240]);
  tile(T.turfTop, [84, 190, 178], 14);
  tile(T.amethyst, [112, 88, 150], 12);
  sideOf(T.turfSide, [112, 88, 150], [84, 190, 178]);
  tile(T.path, [176, 152, 110], 14, (x, y, r) => (r() < 0.1 ? 0.8 : 1));
  tile(T.cobble, [118, 118, 122], 14, brickFn(6, 5));
  tile(T.roof, [176, 70, 58], 10, brickFn(8, 4));
  tile(T.glass, [182, 226, 244], 3, (x, y) => (edge(x, y) ? 0.7 : ((x - y === 3 || x - y === 4) && x < 10 ? 1.2 : 1)));
  tile(T.cactus, [72, 150, 70], 10, (x) => (x % 4 === 1 ? 0.76 : 1));
  leafy(T.spruce, [38, 92, 62]);
  tile(T.voidstone, [48, 40, 66], 14, (x, y, r) => (r() < 0.04 ? [150, 80, 220] : null));
  tile(T.deadwood, [72, 62, 62], 10, (x) => (x % 4 === 0 ? 0.75 : 1));
  tile(T.glow, [250, 216, 120], 16, (x, y, r) => (r() < 0.2 ? [255, 246, 190] : null));
  tile(T.magma, [70, 40, 36], 14, (x, y, r) => ((x * 3 + y * 5) % 7 === 0 || r() < 0.08 ? [250, 130, 30] : null));
  tile(T.bedrock, [52, 52, 56], 30);
  tile(T.waystone, [92, 100, 130], 8, (x, y) => ((x === 7 || x === 8) && y > 2 && y < 13 ? [120, 240, 255] : ((y === 5 || y === 9) && x > 4 && x < 11 ? [120, 240, 255] : null)));
  tile(T.altar, [70, 60, 90], 8, (x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 5 && d > 3 ? [255, 210, 90] : (d < 1.5 ? [255, 120, 220] : null); });
  tile(T.chest, [150, 100, 48], 8, (x, y) => (edge(x, y) || y === 6 ? 0.6 : ((x === 7 || x === 8) && y > 4 && y < 9 ? [240, 208, 80] : 1)));
  tile(T.chestTop, [150, 100, 48], 8, (x, y) => (edge(x, y) ? 0.6 : 1));
  tile(T.portal, [150, 70, 230], 26, (x, y, r) => (r() < 0.14 ? [230, 170, 255] : null));
  tile(T.woolRed, [196, 60, 60], 8); tile(T.woolWhite, [236, 236, 232], 6);
  tile(T.hay, [214, 180, 60], 12, (x) => (x % 3 === 0 ? 0.84 : 1));
  tile(T.snowleaf, [38, 92, 62], 22, (x, y, r) => (y < 4 + (r() * 3 | 0) ? [240, 246, 252] : (r() < 0.16 ? 0.62 : 1)));
  tile(T.brick, [142, 140, 146], 8, brickFn(8, 8));
  tile(T.whitelog, [226, 222, 230], 6, (x, y, r) => (r() < 0.07 ? [90, 80, 110] : null));
  tile(T.gold, [246, 206, 60], 10, (x, y) => (x === 0 || y === 0 ? 1.2 : (x === 15 || y === 15 ? 0.75 : 1)));
  sideOf(T.snowSide, [128, 92, 62], [240, 246, 252], 4);
  // ---- v2 tiles
  const NUG = [[3, 3], [11, 2], [7, 8], [13, 10], [3, 12], [9, 13]];
  const ore = (t, base, col) => tile(t, base, 10, (x, y) => {
    for (const [nx, ny] of NUG) {
      const d = Math.abs(x - nx) + Math.abs(y - ny);
      if (d === 0) return [Math.min(255, col[0] * 1.25), Math.min(255, col[1] * 1.25), Math.min(255, col[2] * 1.25)];
      if (d === 1) return col;
      if (d === 2 && x >= nx && y >= ny) return 0.7;
    }
    return null;
  });
  ore(T.oreCopper, [130, 132, 138], [224, 128, 66]);
  ore(T.oreIron, [130, 132, 138], [206, 176, 150]);
  ore(T.oreSilver, [118, 124, 136], [226, 238, 248]);
  ore(T.oreGold, [130, 132, 138], [250, 210, 60]);
  ore(T.oreVoid, [44, 36, 60], [214, 90, 250]);
  tile(T.bloom, [62, 140, 58], 22, (x, y, r) => {
    const fx = (x + 2) % 5, fy = (y + 1) % 5;
    if (fx === 1 && fy === 1) return [255, 226, 110];
    if ((fx === 0 || fx === 2) && fy === 1 || fx === 1 && (fy === 0 || fy === 2)) return ((x + y) % 4 < 2 ? [250, 150, 200] : [244, 240, 250]);
    return r() < 0.16 ? 0.62 : 1;
  });
  tile(T.stash, [96, 72, 56], 8, (x, y) => (edge(x, y) ? 0.55 : (x === 3 || x === 12 || y === 5 ? [150, 156, 170] : ((x === 7 || x === 8) && y > 3 && y < 8 ? [90, 220, 250] : 1))));
  tile(T.stashTop, [96, 72, 56], 8, (x, y) => (edge(x, y) ? 0.55 : (x === 3 || x === 12 ? [150, 156, 170] : 1)));
  tile(T.board, [150, 112, 70], 8, (x, y) => {
    if (edge(x, y) || x === 1 || x === 14) return 0.62;
    const note = (x0, y0, w, h) => x >= x0 && x < x0 + w && y >= y0 && y < y0 + h;
    if (note(3, 2, 4, 5) || note(9, 3, 4, 6) || note(4, 9, 5, 5)) {
      if ((x === 4 && y === 2) || (x === 10 && y === 3) || (x === 6 && y === 9)) return [210, 50, 50];
      return y % 2 === 0 && x % 4 !== 3 ? [150, 130, 100] : [240, 228, 196];
    }
    return 1;
  });
  tile(T.soilTop, [92, 62, 42], 12, (x, y) => (y % 4 === 0 ? 0.7 : (y % 4 === 2 ? 1.12 : 1)));
  sideOf(T.soilSide, [128, 92, 62], [92, 62, 42], 3);
  tile(T.fence, [176, 138, 88], 8, (x, y) => ((x < 3 || x > 12) ? (x === 2 || x === 13 ? 0.7 : 1) : ((y > 1 && y < 6) || (y > 8 && y < 13) ? (y === 5 || y === 12 ? 0.75 : 1) : [58, 44, 34])));
  tile(T.bedTop, [190, 56, 62], 8, (x, y) => (edge(x, y) ? 0.7 : (y < 5 ? [240, 240, 236] : (y === 5 || y === 11 ? [236, 200, 90] : 1))));
  tile(T.bedSide, [150, 108, 66], 8, (x, y) => (y < 7 ? (x < 5 ? [240, 240, 236] : [190, 56, 62]) : (y === 7 || (x % 13 < 2 && y > 11) ? 0.7 : 1)));
  tile(T.mossy, [118, 118, 122], 14, (x, y, r) => { const b = brickFn(6, 5)(x, y); return ((x * 7 + y * 3) % 11 < 3 || r() < 0.12) ? [78 * b, 128 * b, 70 * b] : b; });
  tile(T.darkplank, [112, 80, 52], 8, plankFn);
  tile(T.lantern, [255, 214, 120], 8, (x, y) => (edge(x, y) || x === 7 || x === 8 ? [60, 50, 44] : (Math.abs(x - 7.5) + Math.abs(y - 7.5) < 4 ? [255, 246, 200] : 1)));
  tile(T.woolBlue, [64, 110, 200], 8); tile(T.woolGreen, [72, 156, 84], 8); tile(T.woolYellow, [234, 196, 70], 8); tile(T.woolPurple, [140, 84, 190], 8);
  tile(T.marble, [232, 230, 236], 4, (x, y) => ((x + y * 2) % 13 === 0 || (x * 3 - y + 32) % 17 === 0 ? 0.88 : 1));
  const coral = (t, col) => tile(t, col, 14, (x, y) => ((x % 4 === 1 && y % 4 === 1) ? 1.3 : ((x + y) % 4 === 0 ? 0.74 : 1)));
  coral(T.coralPink, [240, 110, 150]); coral(T.coralOrange, [250, 150, 70]);
  leafy(T.leavesGold, [218, 152, 48]); leafy(T.leavesDark, [34, 96, 50]);
  tile(T.mushroom, [204, 54, 50], 8, (x, y) => { const fx = (x + 1) % 6, fy = (y + 4) % 6; return fx < 2 && fy < 2 ? [248, 244, 236] : 1; });
  tile(T.packedIce, [128, 178, 236], 6, (x, y) => ((x - y + 16) % 9 === 0 || (x + y * 2) % 14 === 0 ? 1.2 : 1));
  tile(T.clayRed, [176, 92, 64], 8, (x, y) => (y % 4 === 0 ? 0.86 : 1));
  tile(T.clayOrange, [216, 146, 86], 8, (x, y) => (y % 5 === 2 ? 0.88 : 1));
  tile(T.ash, [98, 94, 98], 14, (x, y, r) => (r() < 0.1 ? 0.7 : 1));
  tile(T.crate, [176, 136, 84], 8, (x, y) => (edge(x, y) || x === 1 || y === 1 || x === 14 || y === 14 ? 0.6 : (x === y || x === 15 - y ? 0.72 : 1)));
  tile(T.barrel, [150, 104, 60], 8, (x, y) => (y === 3 || y === 12 ? [80, 80, 88] : (x % 4 === 0 ? 0.78 : 1)));
  tile(T.barrelTop, [150, 104, 60], 8, (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d > 7.4 ? 0.5 : (d > 6 ? [80, 80, 88] : (y % 4 === 0 ? 0.8 : 1)); });
  tile(T.dummy, [214, 180, 60], 12, (x, y) => { const d = Math.hypot(x - 7.5, y - 7.5); return d < 1.6 ? [200, 40, 40] : (d < 3.6 ? [244, 240, 232] : (d < 5.6 ? [200, 40, 40] : (x % 3 === 0 ? 0.84 : 1))); });
  tile(T.anvil, [62, 64, 72], 8, (x, y) => (y < 2 ? 1.5 : (edge(x, y) ? 0.7 : (y === 8 ? 1.25 : 1))));
  const rune = (t, col, fn) => tile(t, [74, 72, 88], 8, (x, y) => (edge(x, y) ? 0.7 : (fn(x, y) ? col : null)));
  rune(T.runeEarth, [143, 209, 79], (x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return (d > 4 && d < 6) || d < 1.5; });
  rune(T.runeFire, [255, 106, 44], (x, y) => { const w = (y - 2) * 0.45; return y > 2 && y < 13 && Math.abs(x - 7.5) < w && !(y > 8 && Math.abs(x - 7.5) < (y - 8) * 0.5); });
  rune(T.runeWater, [60, 184, 255], (x, y) => x > 2 && x < 13 && [4, 8, 12].some((b) => y === b + Math.round(Math.sin(x * 1.1))));
  rune(T.runeWind, [216, 244, 255], (x, y) => { const dx = x - 7.5, dy = y - 7.5, d = Math.hypot(dx, dy), a = Math.atan2(dy, dx); return d > 1 && d < 6 && Math.abs(((a + Math.PI) / (2 * Math.PI) * 4.6 + 1.2 - d + 12) % 2.3) < 0.75; });
  tile(T.voidgrassTop, [84, 62, 124], 14, (x, y, r) => (r() < 0.05 ? [170, 110, 240] : null));
  sideOf(T.voidgrassSide, [48, 40, 66], [84, 62, 124]);
  tile(T.gravel, [128, 124, 120], 34);
  tile(T.mossgrassTop, [66, 138, 58], 18);
  sideOf(T.mossgrassSide, [128, 92, 62], [66, 138, 58]);
  tile(T.drygrassTop, [178, 170, 88], 14);
  sideOf(T.drygrassSide, [128, 92, 62], [178, 170, 88]);
  tile(T.flowers, [84, 160, 66], 16, (x, y) => { const fx = (x + (y >> 2)) % 4, fy = y % 4; return fx === 1 && fy === 1 ? [[240, 70, 80], [250, 214, 70], [246, 244, 250], [240, 130, 220]][((x >> 2) + (y >> 2) * 3) % 4] : null; });
  tile(T.palmleaf, [86, 164, 62], 12, (x, y) => ((x + y) % 4 === 0 ? 0.7 : 1));
  tile(T.bone, [232, 226, 206], 6, (x, y) => (edge(x, y) ? 0.8 : 1));
  // ---- v3 tiles
  const ring = (x, y) => Math.hypot(x - 7.5, y - 7.5);
  tile(T.quicksand, [206, 178, 112], 10, (x, y) => { const d = ring(x, y), a = Math.atan2(y - 7.5, x - 7.5); return Math.abs(((d - a * 1.3 + 20) % 4) - 2) < 0.6 ? 0.78 : 1; });
  tile(T.bounceTop, [232, 86, 170], 8, (x, y) => { const d = ring(x, y); return d < 2.2 ? [255, 240, 150] : (d > 4.5 && d < 6 ? [250, 170, 220] : (edge(x, y) ? 0.8 : 1)); });
  tile(T.bounceSide, [232, 86, 170], 8, (x, y) => (y > 12 ? [246, 226, 200] : ((x + 2) % 6 < 2 && (y + 1) % 6 < 2 ? [255, 240, 150] : 1)));
  tile(T.ventTop, [120, 124, 134], 8, (x, y) => { const d = ring(x, y); return d < 5.4 ? ((x + y) % 3 === 0 ? [224, 246, 255] : [40, 46, 60]) : (edge(x, y) ? 0.7 : 1); });
  tile(T.ventSide, [120, 124, 134], 8, (x, y) => (y < 3 ? [190, 226, 240] : (y % 5 === 0 ? 0.8 : 1)));
  tile(T.web, [236, 236, 240], 4, (x, y) => (x === y || x === 15 - y || x === 7 || y === 8 || Math.abs(ring(x, y) - 4) < 0.5 || Math.abs(ring(x, y) - 7) < 0.5 ? 1 : 0.86));
  const bowl = (lit) => (x, y) => (y < 3 ? (lit ? [255, 200 + (x % 3) * 20, 70] : [50, 44, 42]) : (y < 6 ? [196, 150, 60] : (Math.abs(x - 7.5) < 2 + (y > 12 ? 3 : 0) ? [150, 110, 50] : [176, 150, 110])));
  tile(T.brazierOff, [176, 150, 110], 6, bowl(false)); tile(T.brazierOn, [176, 150, 110], 6, bowl(true));
  tile(T.brazierTopOff, [196, 150, 60], 6, (x, y) => (ring(x, y) < 5.5 ? [50, 44, 42] : 1));
  tile(T.brazierTopOn, [196, 150, 60], 6, (x, y, r) => (ring(x, y) < 5.5 ? (r() < 0.4 ? [255, 240, 140] : [255, 150, 40]) : 1));
  const cage = (lit) => (x, y) => (edge(x, y) || x === 5 || x === 10 || y === 5 || y === 10 ? [70, 58, 40] : (lit ? (ring(x, y) < 4 ? [255, 250, 210] : [255, 206, 96]) : [96, 100, 112]));
  tile(T.lanternOff, [96, 100, 112], 6, cage(false)); tile(T.lanternOn, [255, 206, 96], 6, cage(true));
  const pyl = (lit) => (x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 5 ? (lit ? (d < 2.5 ? [255, 255, 255] : [150, 240, 255]) : (d < 2.5 ? [120, 110, 150] : [92, 84, 120])) : (edge(x, y) ? 0.75 : 1); };
  tile(T.pylonOff, [206, 204, 216], 4, pyl(false)); tile(T.pylonOn, [226, 230, 244], 4, pyl(true));
  tile(T.bell, [226, 176, 56], 8, (x, y) => (y < 2 ? [90, 70, 40] : (Math.abs(x - 7.5) > 2.5 + y * 0.4 ? [70, 56, 40] : (y > 12 ? 0.8 : (x === 6 ? 1.25 : 1)))));
  tile(T.gong, [190, 130, 50], 8, (x, y) => { const d = ring(x, y); return d > 7.6 ? [60, 40, 34] : (d < 2 ? [250, 220, 110] : (Math.abs(d - 5) < 0.6 ? 0.75 : 1)); });
  tile(T.geyserTop, [62, 58, 64], 12, (x, y) => { const d = ring(x, y); return d < 3 ? [20, 16, 20] : (d < 5 ? [240, 150, 50] : (d < 6 ? [150, 80, 40] : 1)); });
  tile(T.prism, [232, 230, 240], 4, (x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 3 ? [255, 255, 255] : (d < 6 ? [[250, 150, 210], [130, 230, 244], [180, 130, 250]][(x + y) % 3] : (edge(x, y) ? 0.8 : 1)); });
  tile(T.riftStone, [48, 40, 70], 10, (x, y) => { const z = 7.5 + Math.sin(y * 1.3) * 2; return Math.abs(x - z) < 1.3 ? [220, 150, 255] : (Math.abs(x - z) < 2.3 ? [130, 70, 200] : (edge(x, y) ? 0.7 : 1)); });
  tile(T.runePlate, [142, 140, 146], 8, (x, y) => { const d = ring(x, y); return edge(x, y) ? 0.7 : (Math.abs(d - 5) < 0.7 || (d < 3 && (x === 7 || y === 8)) ? [110, 230, 250] : 1); });
  tile(T.seal, [70, 66, 92], 8, (x, y) => { const d = ring(x, y); return edge(x, y) ? [220, 190, 90] : (Math.abs(d - 5.5) < 0.7 ? [110, 230, 250] : (d < 3.6 && (Math.abs(x - 5) < 1 || Math.abs(x - 10) < 1) ? [250, 220, 120] : 1)); });
  tile(T.vaultstone, [86, 84, 104], 8, brickFn(8, 8));
  tile(T.glowshroom, [70, 210, 200], 10, (x, y) => { const fx = (x + 1) % 6, fy = (y + 4) % 6; return fx < 2 && fy < 2 ? [220, 255, 240] : 1; });
  tile(T.deepstone, [84, 84, 96], 12, (x, y, r) => (r() < 0.1 ? 0.78 : ((x * 3 + y * 7) % 13 === 0 ? 1.12 : 1)));
  tile(T.mud, [98, 72, 52], 14, (x, y, r) => (r() < 0.12 ? [120, 150, 70] : (r() < 0.1 ? 0.8 : 1)));
  tile(T.sigil, [86, 84, 104], 8, (x, y) => { const d = ring(x, y); return Math.abs(d - 6) < 0.7 || (d < 4 && (Math.abs(x - y) < 1 || Math.abs(x + y - 15) < 1)) ? [250, 90, 110] : (edge(x, y) ? 0.7 : 1); });
  tile(T.glowmoss, [84, 84, 96], 12, (x, y, r) => (r() < 0.45 ? [90, 220, 170] : null));
  { // bookshelf: two shelves of coloured spines in a plank frame
    const SP = [[150, 50, 50], [60, 90, 160], [70, 130, 70], [190, 150, 60], [120, 70, 140], [160, 110, 70]];
    tile(T.bookshelf, [150, 112, 70], 6, (x, y) => {
      if (y === 0 || y === 7 || y === 8 || y === 15 || x === 0 || x === 15) return 0.72;
      const sh = y < 8 ? 0 : 1, b = (x * 5 + sh * 3) % 6, top = sh ? 9 + ((x * 7) % 3) : 1 + ((x * 3) % 3);
      if (y < top) return [70, 52, 36];
      return x % 3 === 0 ? SP[b].map((v) => v * 0.8) : SP[b];
    });
  }
  // companion egg: a cream shell with teal and rose speckles
  tile(T.egg, [238, 228, 204], 6, (x, y, r) => (r() < 0.09 ? [90, 200, 190] : r() < 0.06 ? [240, 130, 170] : (y > 11 ? 0.9 : 1)));
  tile(T.eggTop, [244, 236, 214], 6, (x, y, r) => (Math.hypot(x - 7.5, y - 7.5) < 3 ? [250, 246, 230] : r() < 0.08 ? [90, 200, 190] : 1));
  // slate roof: overlapping rows of rounded blue-grey shingles
  tile(T.slate, [72, 82, 102], 8, (x, y) => {
    const row = y >> 2, xo = (x + (row & 1) * 2) & 3, yo = y & 3;
    return yo === 3 || (yo === 2 && (xo === 0 || xo === 3)) ? 0.62 : xo === 0 ? 0.82 : yo === 0 ? 1.12 : 1;
  });
  // v6 special-area blocks
  tile(T.abyssRock, [32, 44, 68], 12, (x, y, r) => (r() < 0.035 ? [96, 226, 232] : (x * 3 + y * 7) % 17 === 0 ? 0.72 : 1));
  tile(T.seaGlass, [84, 204, 196], 8, (x, y) => (edge(x, y) ? 0.72 : (x + y) % 6 === 0 ? 1.28 : (x - y + 16) % 7 === 0 ? 0.88 : 1));
  tile(T.bubbleVent, [36, 52, 78], 10, (x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d < 2.4) return [196, 248, 255];
    if (d < 3.6) return [84, 200, 230];
    for (const [bx, by] of [[3, 3], [12, 4], [4, 12], [11, 11]]) if (Math.hypot(x - bx, y - by) < 1.3) return [150, 236, 250];
    return d > 6.8 ? 0.7 : 1;
  });
  tile(T.cloud, [238, 244, 252], 5, (x, y, r) => (y > 11 ? 0.92 : r() < 0.05 ? 1.04 : 1));
  tile(T.heartstone, [64, 26, 24], 12, (x, y, r) => (r() < 0.05 ? [240, 120, 40] : Math.abs(((x * 5 + y * 3) % 23) - 11) < 1 ? [196, 64, 22] : 1));
  atlasCanvas = c;
  const tex = new THREE.CanvasTexture(c);
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false; tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---------------------------------------------------------------- noise
function hash2(x, z, s) {
  let h = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(s, 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
export { hash2 };
function vnoise(x, z, s) {
  const ix = Math.floor(x), iz = Math.floor(z);
  let fx = x - ix, fz = z - iz;
  fx = fx * fx * (3 - 2 * fx); fz = fz * fz * (3 - 2 * fz);
  const a = hash2(ix, iz, s), b = hash2(ix + 1, iz, s), c = hash2(ix, iz + 1, s), d = hash2(ix + 1, iz + 1, s);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}
// signed fbm, roughly -1..1
function sn(x, z, s) {
  return (vnoise(x, z, s) * 0.57 + vnoise(x * 2.1, z * 2.1, s + 50) * 0.29 + vnoise(x * 4.3, z * 4.3, s + 99) * 0.14 - 0.5) * 2.4;
}
// cheaper two-octave version for broad shapes
function sn2(x, z, s) {
  return (vnoise(x, z, s) * 0.68 + vnoise(x * 2.3, z * 2.3, s + 50) * 0.32 - 0.5) * 2.4;
}
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- zones & landmarks
// Zone index order is the story order.
export const VILLAGE = [640, 680];
export const ZONES = [
  { id: 'valley', c: [640, 680], camp: [640, 680], altar: null, outpost: null, elem: 'none' },
  { id: 'woods', c: [950, 680], camp: [904, 680], altar: [1040, 756], outpost: [1130, 600], elem: 'earth' },
  { id: 'sand', c: [300, 720], camp: [356, 720], altar: [208, 656], outpost: [150, 420], elem: 'fire' },
  { id: 'water', c: [660, 1040], camp: [660, 956], altar: [704, 1124], outpost: [560, 1150], elem: 'water' },
  { id: 'mountains', c: [640, 370], camp: [640, 456], altar: [584, 316], outpost: [430, 400], elem: 'wind' },
  { id: 'frost', c: [660, 130], camp: [672, 208], altar: [744, 124], outpost: [400, 130], elem: 'water' },
  { id: 'crystal', c: [1010, 330], camp: [960, 392], altar: [1090, 280], outpost: [1180, 430], elem: 'wind' },
  { id: 'lava', c: [260, 1080], camp: [304, 1012], altar: [196, 1132], outpost: [100, 1000], elem: 'fire' },
  { id: 'shadow', c: [1090, 1090], camp: [1056, 1056], altar: [1175, 1175], outpost: [1190, 990], elem: 'none' },
  // zone 9 is underground: a rock massif between Mountains, Sand and Frost (see CAVE below)
  { id: 'caves', c: [300, 300], camp: [356, 304], altar: [290, 294], outpost: [232, 318], elem: 'earth' },
];
ZONES[0].altar = [496, 614]; // Slime Hollow
const CAMP_NAMES = ['Valley Village', 'Fernhollow Camp', 'Dune Rest', 'Port Coral', 'Highpass Lodge', 'Snowdrift Haven', 'Prism Hollow', 'Cinder Outpost', 'Rift Landing', 'Lantern Rest'];
const INN_NAMES = ['', 'The Mossy Mug', 'The Oasis Lamp', 'The Salty Gull', 'The Cliffside Hearth', 'The Snug Snowdrop', 'The Glimmer Rest', 'The Ember Kettle', 'The Last Light', 'The Glowcap Inn'];
// towns: the palisade ring sits at TOWN_R around each camp centre; the camp site (TOWN_SITE) keeps the whole town flat
const TOWN_R = 27, TOWN_SITE = 30;
const POST_NAMES = ['', 'Mossgate', 'Sunwell Oasis', 'Driftwood Isle', "Eagle's Perch", 'Glacier Watch', 'Echo Terrace', 'Ashfall Ridge', '', 'Mushroom Grotto'];
// boss arenas: [name, ritual kind, site radius, clear fighting radius]
const ARENAS = [
  ['Slime Hollow', 'touch', 18, 15], ['Heart Grove', 'break', 21, 15], ['Sunken Colosseum', 'light', 22, 14], ['Shipwreck Cove', 'waves', 20, 16],
  ['Summit Crown', 'touch', 16, 14], ['Frozen Lake', 'break', 20, 16], ['Prism Spire', 'light', 23, 14], ['The Caldera', 'waves', 18, 15],
  ['Void Throne', 'break', 18, 15], ['The Deep Hall', 'light', 18, 16],
];
const SUMMIT = [584, 316], CALDERA = [196, 1132];
export const PORTAL_POS = [VILLAGE[0] + 16, VILLAGE[1] - 30];
const VOLCANO = [360, 1165];
const SHADOW_A = [1060, 1060, 100], SHADOW_B = [1175, 1175, 36];

// Flat build sites. kind decides which structure is stamped there.
export const SITES = [];
const SITE_BY = {};
function site(kind, name, x, z, r, extra = {}) {
  const s = { kind, name, x, z, r, h: -1, bl: 8, ...extra };
  SITES.push(s); SITE_BY[name] = s; return s;
}
site('village', 'village', VILLAGE[0], VILLAGE[1], 92, { zone: 0, bl: 14, fixH: 26, onRoad: 1 }); // the walled city (see CITY below)
ZONES.forEach((zn, i) => {
  if (i === 9) return; // the cave hubs are underground rooms, not surface sites
  if (i > 0) zn.campSite = site('camp', 'camp' + i, zn.camp[0], zn.camp[1], TOWN_SITE, { zone: i, onRoad: 1 });
  if (zn.altar) zn.altarSite = site('altar', 'altar' + i, zn.altar[0], zn.altar[1], ARENAS[i][2], { zone: i, onRoad: 1, ...(i === 4 ? { fixH: 54, bl: 3 } : i === 7 ? { fixH: 27 } : {}) });
  if (zn.outpost) zn.postSite = site('post', 'post' + i, zn.outpost[0], zn.outpost[1], i === 2 ? 19 : 12, { zone: i, onRoad: 1 });
});
ZONES[0].campSite = SITES[0];
const LAIRS = [null, [900, 810], [215, 560], [535, 1000], [500, 330], [850, 70], [900, 200], [200, 930]];
LAIRS.forEach((l, i) => { if (l) site('lair', 'lair' + i, l[0], l[1], 11, { zone: i, onRoad: 1, li: 0 }); });
// v3 sites: [name, kind, x, z, r, zone, hub it hangs off, exit side of that hub]
const V3_SITES = [
  ['lair0', 'lair', 700, 800, 11, 0, 'village', 's'], ['lair0b', 'lair', 472, 530, 11, 0, 'altar0', 'n'], ['rift0', 'rift', 706, 554, 14, 0, 'village', 'n'],
  ['lair1b', 'lair', 1028, 860, 11, 1, 'altar1', 's'], ['rift1', 'rift', 932, 866, 14, 1, 'lair1b', 'w'], ['vault1', 'vault', 848, 824, 10, 1, 'rift1', 'w'],
  ['lair2b', 'lair', 202, 750, 11, 2, 'altar2', 's'], ['rift2', 'rift', 286, 792, 14, 2, 'lair2b', 'e'], ['vault2', 'vault', 106, 678, 10, 2, 'altar2', 'w'],
  ['lair3b', 'lair', 840, 938, 11, 3, 'temple_water', 'ne'], ['rift3', 'rift', 804, 1160, 14, 3, 'altar3', 'e'], ['vault3', 'vault', 630, 1046, 10, 3, 'camp3', 'sw'],
  ['lair4b', 'lair', 772, 496, 11, 4, 'temple_wind', 's'], ['rift4', 'rift', 814, 400, 14, 4, 'lair4b', 'ne'], ['vault4', 'vault', 574, 394, 10, 4, 'J4', 'w'],
  ['lair5b', 'lair', 636, 118, 11, 5, 'camp5', 'n'], ['rift5', 'rift', 468, 196, 14, 5, 'post5', 'se'], ['vault5', 'vault', 798, 214, 10, 5, 'altar5', 'se'],
  ['lair6b', 'lair', 914, 112, 11, 6, 'lair6', 'n'], ['rift6', 'rift', 998, 64, 14, 6, 'lair6b', 'e'], ['vault6', 'vault', 1160, 520, 10, 6, 'post6', 's'],
  ['lair7b', 'lair', 124, 888, 11, 7, 'lair7', 'w'], ['rift7', 'rift', 370, 936, 14, 7, 'camp7', 'ne'], ['vault7', 'vault', 460, 930, 10, 7, 'rift7', 'e'],
  ['lair8', 'lair', 1116, 1068, 11, 8, 'camp8', 'e'], ['lair8b', 'lair', 1044, 990, 11, 8, 'camp8', 'n'], ['rift8', 'rift', 1010, 1120, 14, 8, 'camp8', 'sw'],
  ['vault8', 'vault', 992, 1062, 10, 8, 'camp8', 'w'],
  // cave mouths (surface end of the two entrance tunnels)
  ['mouth1', 'mouth', 432, 322, 7, 4, 'post4', 'n'], ['mouth2', 'mouth', 240, 390, 7, 2, 'post2', 'e'],
];
V3_SITES.forEach((v) => site(v[1], v[0], v[2], v[3], v[4], { zone: v[5], onRoad: 1, li: v[0].endsWith('b') ? 1 : 0, ...(v[1] === 'mouth' ? { maxH: 34 } : {}) }));
// off-road extras: two warp-prism spires in Crystal, a bounce-mushroom climb in Woods
site('spire', 'spire0', 1023, 135, 6, { zone: 6 }); site('spire', 'spire1', 1154, 248, 6, { zone: 6 });
site('bounce', 'bounce0', 1046, 669, 10, { zone: 1 });
const TEMPLES = { earth: [1010, 570, 1], fire: [110, 790, 2], water: [790, 1010, 3], wind: [750, 400, 4] };
for (const e in TEMPLES) site('temple', 'temple_' + e, TEMPLES[e][0], TEMPLES[e][1], 19, { zone: TEMPLES[e][2], elem: e, onRoad: 1 });
site('node', 'J1', 930, 600, 4, { onRoad: 1 }); site('node', 'J2', 270, 575, 4, { onRoad: 1 });
site('node', 'J3', 590, 985, 4, { onRoad: 1 }); site('node', 'J4', 660, 372, 4, { onRoad: 1 });
site('node', 'J7', 215, 1000, 4, { onRoad: 1 });
site('pyramid', 'pyramid', 340, 600, 21, { zone: 2 });
site('lighthouse', 'lighthouse', 694, 930, 5, { zone: 3 });
site('wreck', 'wreck', 545, 100, 0, { zone: 5, noflat: 1 });
[[742, 584, 0], [1170, 770, 1], [575, 485, 4], [60, 640, 2], [300, 170, 5], [1210, 360, 6]].forEach((r, i) => site('ruin', 'ruin' + i, r[0], r[1], 6, { zone: r[2] }));
// treasure shrines: [x, z, zone]
export const SHRINES = [
  [520, 760, 0], [764, 580, 0], [575, 565, 0], [760, 825, 0],
  [960, 770, 1], [1040, 640, 1], [1190, 700, 1], [885, 555, 1], [1200, 540, 1],
  [240, 824, 2], [144, 730, 2], [420, 810, 2], [60, 580, 2], [310, 400, 2], [90, 290, 2],
  [600, 1080, 3], [770, 1100, 3], [520, 905, 3], [745, 905, 3], [630, 1195, 3],
  [505, 405, 4], [700, 470, 4], [765, 300, 4], [430, 300, 4], [630, 290, 4],
  [460, 70, 5], [800, 60, 5], [250, 120, 5], [815, 170, 5], [600, 190, 5],
  [904, 250, 6], [1125, 425, 6], [1185, 180, 6], [1100, 115, 6], [890, 330, 6], [1200, 300, 6],
  [110, 1180, 7], [280, 1185, 7], [130, 938, 7], [390, 985, 7], [356, 1138, 7],
  [1005, 1035, 8], [1045, 1118, 8], [1104, 1008, 8], [995, 1092, 8],
];
SHRINES.forEach((s, i) => site('shrine', 'shrine' + i, s[0], s[1], 4, { zone: s[2] }));

// ---- the walled city of Valley (zone 0): an octagonal curtain wall with four gatehouses and bridges over a stepped
// moat, streets and quarters inside, and the castle keep in the middle. Distances are "octagon distances" from the
// centre (octD), so every ring of the city is a regular octagon. The village site above flattens the whole area.
const CITY_X = VILLAGE[0], CITY_Z = VILLAGE[1];
const C_WALL0 = 66, C_WALL1 = 70, C_MOAT0 = 72, C_MOAT1 = 83, C_R = 85; // wall band, moat band, outer edge
const MOAT_PROF = [25, 24, 23, 22, 21, 21, 21, 22, 23, 24, 25], MOAT_LVL = 23; // terraced banks: you can always climb out
const C_GATES = [['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['W', -1, 0]];
// the Battle Arena gate: the old round arena in the south-west quarter, where the Arena Master stands: centre offset from the city centre, fightable floor radius, outer radius
const C_ARENA = [-40, 25], ARENA_R = 9, ARENA_OUT = 13;
function octD(dx, dz) { const a = dx < 0 ? -dx : dx, b = dz < 0 ? -dz : dz; return Math.max(a, b, (a + b) * Math.SQRT1_2); }
// true inside the city's outer edge (wall, moat and bridges included)
export function cityHas(x, z) { return octD(Math.floor(x) - CITY_X, Math.floor(z) - CITY_Z) < C_R; }

// Road graph: [from, exit side, to, entry side]. Roads leave/enter hubs along their axes.
const EDGES = [
  ['village', 'e', 'camp1', 'w'], ['village', 'w', 'camp2', 'e'], ['village', 's', 'camp3', 'n'], ['village', 'n', 'camp4', 's'],
  ['camp1', 'e', 'altar1', 'w'], ['camp1', 'n', 'J1', 0], ['J1', 0, 'temple_earth', 'w'], ['J1', 0, 'camp6', 's'],
  ['temple_earth', 'e', 'post1', 'w'], ['camp1', 's', 'lair1', 'n'],
  ['camp2', 'w', 'altar2', 'e'], ['camp2', 'n', 'J2', 0], ['J2', 0, 'lair2', 'e'], ['J2', 0, 'post2', 's'],
  ['altar2', 's', 'temple_fire', 'n'], ['camp2', 's', 'camp7', 'n'],
  ['camp3', 's', 'altar3', 'n'], ['camp3', 'e', 'temple_water', 'w'], ['camp3', 'w', 'J3', 0], ['J3', 0, 'lair3', 'e'], ['J3', 0, 'post3', 'n'],
  ['camp4', 'n', 'J4', 0], ['J4', 0, 'altar4', 'e'], ['J4', 0, 'camp5', 's'], ['camp4', 'w', 'post4', 'e'],
  ['camp4', 'e', 'temple_wind', 'w'], ['post4', 'ne', 'lair4', 's'],
  ['camp5', 'e', 'altar5', 's'], ['camp5', 'w', 'post5', 'e'], ['altar5', 'e', 'lair5', 'w'],
  ['camp6', 'e', 'altar6', 's'], ['camp6', 'n', 'lair6', 's'], ['altar6', 'e', 'post6', 'n'],
  ['camp7', 'w', 'J7', 0], ['J7', 0, 'post7', 'e'], ['J7', 0, 'lair7', 's'], ['camp7', 's', 'altar7', 'e'],
  ['camp8', 's', 'altar8', 'w'], ['village', 'w', 'altar0', 0], // every city road leaves through one of its four gates
];
{ // the Summit Crown road winds once around the peak (ramps cut through both cliff tiers)
  const e = EDGES.find((q) => q[0] === 'J4' && q[2] === 'altar4');
  const P = (d, a) => [Math.round(SUMMIT[0] + Math.cos(a * Math.PI / 180) * d), Math.round(SUMMIT[1] + Math.sin(a * Math.PI / 180) * d)];
  e[3] = 0; e[4] = [P(52, 36), P(39, 78), P(30, 122), P(29, 168), P(29, 214), P(28, 258), P(24, 298), P(18, 330)];
}
V3_SITES.forEach((v) => {
  const A = SITE_BY[v[6]], dx = A.x - v[2], dz = A.z - v[3];
  EDGES.push([v[6], v[7], v[0], Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : (dz > 0 ? 's' : 'n')]);
});

// Explicit terrain shapes. peak/mesa/isle raise the land, basin digs a lake (optionally above sea level).
const SHAPES = [
  { t: 'peak', x: VOLCANO[0], z: VOLCANO[1], r: 72, top: 60, low: 24, pow: 1.15, tag: 4 },
  { t: 'peak', x: 750, z: 400, r: 74, top: 47.4, low: 22, pow: 1.2 },
  { t: 'mesa', x: 430, z: 400, r: 36, top: 45.4, low: 22 },
  { t: 'mesa', x: 1180, z: 430, r: 32, top: 41.4, low: 22 },
  { t: 'mesa', x: 400, z: 130, r: 32, top: 37.4, low: 20 },
  { t: 'mesa', x: 100, z: 1000, r: 36, top: 39.4, low: 22 },
  { t: 'basin', x: 742, z: 762, r: 34, floor: 13, lvl: SEA, fl: 0 },
  { t: 'basin', x: 545, z: 100, r: 44, floor: 13, lvl: SEA, fl: 0 },
  { t: 'basin', x: VOLCANO[0], z: VOLCANO[1], r: 11, floor: 46, lvl: 52, fl: 1, rim: 1 },
  { t: 'basin', x: 712, z: 318, r: 15, floor: 0, lvl: 0, fl: 0, rim: 1, auto: 1 },
  { t: 'tiers', x: SUMMIT[0], z: SUMMIT[1], r: 56, top: 54.4, low: 30 }, // Summit Crown: two 10-block cliff tiers
  { t: 'basin', x: CALDERA[0], z: CALDERA[1], r: 44, floor: 15, lvl: LAVA_LVL, fl: 1 }, // the Caldera lava lake
];

// Carved paths: rivers, lava rivers, the sand canyon and the crystal chasm.
const TAG_STRATA = 1, TAG_GLACIER = 2, TAG_CHASM = 3, TAG_VOLCANO = 4, TAG_RIVER = 5;
const CP = [
  { type: 'river', pts: [[545, 445], [520, 520], [545, 610], [530, 700], [558, 790], [600, 860], [612, 905]], w: 2.8, floor: SEA - 3, slope: 1.1, reach: 32, tag: TAG_RIVER },
  { type: 'river', pts: [[1088, 540], [1075, 600], [1100, 680], [1108, 760], [1090, 840], [1078, 905]], w: 2.8, floor: SEA - 3, slope: 1.1, reach: 30, tag: TAG_RIVER },
  { type: 'river', pts: [[835, 560], [838, 640], [825, 740], [800, 830], [792, 890]], w: 2.4, floor: SEA - 3, slope: 1.1, reach: 30, tag: TAG_RIVER },
  { type: 'lava', pts: [[318, 1118], [262, 1078], [214, 1062], [150, 1078], [82, 1112], [40, 1165], [10, 1200]], w: 3, floor: LAVA_LVL - 3, slope: 1.3, reach: 26 },
  { type: 'canyon', pts: [[60, 468], [140, 498], [232, 470], [318, 492], [345, 478]], w: 6, floor: 21, slope: 2.4, reach: 72, up: 10, upR: 70, ramp: 46, tag: TAG_STRATA },
  { type: 'chasm', pts: [[1012, 150], [1040, 250], [1020, 340], [1060, 430], [1085, 482]], w: 4.5, floor: 7, slope: 3.2, reach: 48, up: 4, upR: 46, ramp: 72, dry: 1, tag: TAG_CHASM },
];

// ---------------------------------------------------------------- height field
const BW = 64, KMIN = 0.35, ROAD_K_R = 26, ROAD_W = 2.3, RAIL_W = 3.2, ROAD_SLOPE = 0.25;
const NZ = 9; // surface zones in the Voronoi layout (zone 9, the caves, is a masked region)
const ZCX = new Float64Array(NZ), ZCZ = new Float64Array(NZ), _zd = new Float64Array(NZ);
ZONES.forEach((zn, i) => { ZCX[i] = zn.c[0]; ZCZ[i] = zn.c[1]; });
let _zone = 0, _det = 0, _m2 = 0, _g5 = 0, _tag = 0, _lvl = 0, _fl = 0, _cI = -1, _cD = 99;

function terr(h, st) { const q = Math.floor(h / st), f = h / st - q; return (q + smooth(smooth(f))) * st; }

function zoneH(i, x, z, k, low, det) {
  switch (i) {
    case 0: { // valley: rolling meadows, round hills, a few ponds
      const hill = sn2(x / 64, z / 64, 31) - 0.12;
      let h = 26 + k * (4.5 * low + 1.3 * det + (hill > 0 ? 26 * hill * hill : 0));
      const lk = sn2(x / 70, z / 70, 33);
      if (lk < -0.55) h = lerp(h, 16, smooth((-0.55 - lk) / 0.1));
      return h;
    }
    case 1: { // woods: ridged hills with terraces
      const rg = 1 - Math.abs(sn2(x / 60, z / 60, 41));
      let h = 27 + k * (6 * low + 2.2 * det + 9 * rg * rg * rg);
      const tm = sn2(x / 110, z / 110, 42);
      if (tm > 0.05) h = lerp(h, terr(h, 4), smooth((tm - 0.05) / 0.2) * 0.85);
      return h;
    }
    case 2: { // sand: dunes and mesas
      const r = 1 - Math.abs(sn2(x / 46, z / 46, 4));
      let h = 24.5 + k * (5.5 * r * r + 0.9 * det + 2 * low);
      const m = sn2(x / 90, z / 90, 43) - 0.22;
      if (m > 0) { const f = smooth(m / 0.09); h += k * f * (10 + 3 * low); _m2 = f * k; }
      return h;
    }
    case 3: { // water: open sea, islands, reefs and sandbars
      let h = 11.5 + 4.5 * low + 1.8 * det;
      const isl = sn2(x / 56, z / 56, 5);
      if (isl > 0.26) h += Math.min(16, (isl - 0.26) * 55);
      const rf = sn2(x / 21, z / 21, 51);
      if (rf > 0.4) h = Math.max(h, Math.min(21.4, 13 + (rf - 0.4) * 34));
      return h;
    }
    case 4: { // mountains: ridges, crags, cliffs
      const r = 1 - Math.abs(sn2(x / 100, z / 100, 6)), crag = sn2(x / 38, z / 38, 61);
      let h = 30 + k * (27 * r * r * r * (0.75 + 0.5 * low) + (crag > 0 ? 7 * crag : 0) + 3 * det + 3 * low);
      h = lerp(h, terr(h, 6), 0.55 * k);
      return h > 60.4 ? 60.4 : h;
    }
    case 5: { // frost: snow drifts and glacier plateaus
      const r = 1 - Math.abs(sn2(x / 50, z / 50, 52));
      let h = 26.5 + k * (5 * low + 1.6 * det + 4 * r * r);
      const gl = sn2(x / 95, z / 95, 53) - 0.2;
      if (gl > 0) { const f = smooth(gl / 0.07); h += k * f * 8; _g5 = f * k; }
      return h;
    }
    case 6: { // crystal: stepped terraces and spire hills
      let h = 29.5 + k * (5.5 * low + 1.8 * det);
      const sp = sn2(x / 45, z / 45, 62);
      if (sp > 0.3) h += k * (sp - 0.3) * 22;
      return lerp(h, terr(h, 3), 0.85);
    }
    case 7: { // lava: basalt plains, lava lakes and glowing cracks
      const r = 1 - Math.abs(sn2(x / 55, z / 55, 71));
      let h = 28 + k * (6 * low + 2 * det + 5 * r * r * r);
      const lk = sn2(x / 75, z / 75, 72);
      if (lk < -0.42) h = lerp(h, 19, smooth((-0.42 - lk) / 0.1));
      if (k > 0.6) { const cr = Math.abs(sn2(x / 34, z / 34, 73)); if (cr < 0.035) h = Math.min(h, lerp(lerp(h, 21.5, (k - 0.6) / 0.4), h, cr / 0.035)); }
      return h;
    }
    default: { // shadow: a jagged island and the throne islet in a dark sea
      const e = 0.14 * det + 0.2 * low;
      const d1 = Math.hypot(x - SHADOW_A[0], z - SHADOW_A[1]) / SHADOW_A[2], d2 = Math.hypot(x - SHADOW_B[0], z - SHADOW_B[1]) / SHADOW_B[2];
      const m = Math.max(smooth((1 - d1 + e) * 4), smooth((1 - d2 + e * 0.5) * 4));
      let land = 27.5 + k * (4 * low + 2.4 * det);
      const sp = sn2(x / 28, z / 28, 81);
      if (sp > 0.35) land += k * (sp - 0.35) * 20;
      return lerp(8 + 3 * low, land, m);
    }
  }
}

// Blended zone terrain (no shapes, carving, roads or sites). Sets _zone.
function natural(x, z, k) {
  const wx = x + 38 * sn2(x / 170, z / 170, 11), wz = z + 38 * sn2(x / 170, z / 170, 12);
  let dmin = 1e9, imin = 0;
  for (let i = 0; i < NZ; i++) {
    const ax = wx - ZCX[i], az = wz - ZCZ[i], d = Math.sqrt(ax * ax + az * az);
    _zd[i] = d; if (d < dmin) { dmin = d; imin = i; }
  }
  const low = sn(x / 96, z / 96, 1), det = sn(x / 17, z / 17, 2);
  _det = det; _m2 = 0; _g5 = 0;
  let hs = 0, ws = 0, w7 = 0;
  for (let i = 0; i < NZ; i++) {
    const t = 1 - (_zd[i] - dmin) / BW;
    if (t > 0) { const w = t * t; hs += w * zoneH(i, x, z, k, low, det); ws += w; if (i === 7) w7 = w; }
  }
  _zone = imin;
  let h = hs / ws;
  const e = Math.min(x, z, WORLD - 1 - x, WORLD - 1 - z);
  if (e < 40) h = lerp(7, h, smooth(e / 40));
  // a rock rim always separates the lava dimension (lava level 23) from its neighbours (sea level 20)
  if (w7 > 0 && w7 < ws) {
    const wr = w7 / ws, b = 4 * wr * (1 - wr);
    if (b > 0.3) { const rim = 27.5 + 2.5 * det; if (h < rim) h = lerp(h, rim, smooth((b - 0.3) / 0.4)); }
  }
  return h;
}

// ---- caves (zone 9): a rock massif with a hollow interior described by a precomputed grid
const CAVE = { x: 300, z: 300, a: 112, b: 84 };
const caveE = (x, z) => { const ax = (x - CAVE.x) / CAVE.a, az = (z - CAVE.z) / CAVE.b; return Math.sqrt(ax * ax + az * az) + 0.07 * sn2(x / 38, z / 38, 91); };
const CGX = 168, CGZ = 200, CGW = 280, CGD = 208;
const CF = new Uint8Array(CGW * CGD), CC = new Uint8Array(CGW * CGD), CWL = new Uint8Array(CGW * CGD), CK = new Uint8Array(CGW * CGD);
const CK_PATH = 1, CK_CLEAR = 2, CK_MOUTH = 4, CK_SIDE = 8, CK_TRENCH = 16;
// rooms: [x, z, radius, floor y, clear (no decor) radius]
const CROOM = {
  camp: [356, 304, 31, 17, 29], hall: [290, 294, 31, 13, 20], lake: [296, 247, 21, 13, 0], grotto: [232, 318, 19, 15, 13],
  lairA: [246, 262, 14, 15, 10], lairB: [350, 252, 14, 16, 10], rift: [312, 347, 17, 15, 14], vault: [216, 282, 12, 16, 11],
};
const CTUN = [['mouth1', 'camp'], ['mouth2', 'grotto'], ['camp', 'hall'], ['hall', 'grotto'], ['lake', 'lairA'], ['lake', 'lairB'],
  ['camp', 'lairB'], ['hall', 'rift'], ['rift', 'camp'], ['grotto', 'vault'], ['vault', 'lairA']];
const CLAKE = [300, 243, 14, 12]; // underground lake: x, z, radius, water level
ZONES[9].campSite = { x: 356, z: 304, h: 17, r: TOWN_R + 1, zone: 9 };
ZONES[9].altarSite = { x: 290, z: 294, h: 13, r: 18, zone: 9 };
ZONES[9].postSite = { x: 232, z: 318, h: 15, r: 12, zone: 9 };
function buildCaveGrid() {
  const N = CGW * CGD, F = new Float32Array(N), open = new Uint8Array(N);
  const rooms = Object.values(CROOM);
  const tun = CTUN.map(([a, b]) => {
    const m = SITE_BY[a], A = m ? [m.x, m.z, 16, m.h] : CROOM[a], Bm = CROOM[b];
    const L = Math.hypot(Bm[0] - A[0], Bm[1] - A[1]);
    return { ax: A[0], az: A[1], ux: (Bm[0] - A[0]) / L, uz: (Bm[1] - A[1]) / L, L, ra: A[2], rb: Bm[2], ha: A[3], hb: Bm[3], mouth: m ? 1 : 0 };
  });
  for (let gz = 0; gz < CGD; gz++) for (let gx = 0; gx < CGW; gx++) {
    const x = CGX + gx, z = CGZ + gz, i = gx + gz * CGW;
    const wob = 2.4 * sn2(x / 9, z / 9, 95);
    let isOpen = false, hs = 0, ws = 0, flag = 0, exact = -1;
    for (const r of rooms) {
      const d = Math.hypot(x - r[0], z - r[1]);
      if (d < r[2] + wob) { isOpen = true; exact = r[3]; if (d < r[4]) flag |= CK_CLEAR; }
      const o = Math.max(0, d - r[2]) + 1.5, w = 1 / (o * o * o); hs += w * r[3]; ws += w;
    }
    const mx = 7 * sn2(x / 34, z / 34, 96), mz = 7 * sn2(x / 34, z / 34, 97);
    for (const t of tun) {
      // tunnels wander sideways between their ends
      let s = (x - t.ax) * t.ux + (z - t.az) * t.uz;
      const tp = smooth(Math.min(s - t.ra, t.L - t.rb - s) / 14);
      const px = x + mx * tp, pz = z + mz * tp;
      s = Math.max(0, Math.min(t.L, (px - t.ax) * t.ux + (pz - t.az) * t.uz));
      const d = Math.hypot(px - t.ax - t.ux * s, pz - t.az - t.uz * s);
      const hh = lerp(t.ha, t.hb, smooth(Math.max(0, Math.min(1, (s - t.ra) / (t.L - t.ra - t.rb)))));
      if (d < 4.7 + 0.4 * wob) { isOpen = true; if (t.mouth && s < t.L - t.rb) flag |= CK_MOUTH; }
      if (d < 1.7) flag |= CK_PATH; else if (d < 3.3) flag |= CK_SIDE;
      const o = d + 1.5, w = 1 / (o * o * o); hs += w * hh; ws += w;
    }
    if (!isOpen || gx < 2 || gz < 2 || gx > CGW - 3 || gz > CGD - 3) continue;
    if (!(flag & CK_MOUTH) && caveE(x, z) > 0.93) continue;
    let f = exact >= 0 ? exact : hs / ws;
    const ld = Math.hypot(x - CLAKE[0], z - CLAKE[1]);
    if (ld < CLAKE[2]) { f -= 5.4 * smooth(1 - ld / CLAKE[2]); flag &= ~(CK_PATH | CK_SIDE); }
    open[i] = 1; F[i] = f; CK[i] = flag;
  }
  for (let i = 0; i < N; i++) if (open[i]) CF[i] = Math.round(F[i]);
  // never more than one block of step between neighbouring floor cells
  for (let pass = 0, ch = true; ch && pass < 40; pass++) {
    ch = false;
    for (let i = CGW; i < N - CGW; i++) if (CF[i]) {
      let m = CF[i];
      for (const j of [i - 1, i + 1, i - CGW, i + CGW]) if (CF[j] && CF[j] + 1 < m) m = CF[j] + 1;
      if (m < CF[i]) { CF[i] = m; ch = true; }
    }
  }
  // ceiling: higher the further a cell is from the walls
  const D = new Uint8Array(N);
  for (let i = 0; i < N; i++) D[i] = CF[i] ? 60 : 0;
  for (let i = CGW; i < N - CGW; i++) if (D[i]) D[i] = Math.min(D[i], D[i - 1] + 1, D[i - CGW] + 1);
  for (let i = N - CGW - 1; i >= CGW; i--) if (D[i]) D[i] = Math.min(D[i], D[i + 1] + 1, D[i + CGW] + 1);
  for (let gz = 0; gz < CGD; gz++) for (let gx = 0; gx < CGW; gx++) {
    const i = gx + gz * CGW; if (!CF[i]) continue;
    const x = CGX + gx, z = CGZ + gz;
    const hh = 3.2 + 0.62 * D[i] + 2.2 * vnoise(x / 6, z / 6, 98);
    CC[i] = CF[i] + Math.max(3, Math.min(15, Math.round(hh)));
    if (CF[i] < CLAKE[3] && Math.hypot(x - CLAKE[0], z - CLAKE[1]) < CLAKE[2] + 2) CWL[i] = CLAKE[3];
  }
}

// ---- spatial grids
const SGN = WORLD >> 5, RGN = WORLD >> 4;
const SHG = new Array(SGN * SGN).fill(null), STG = new Array(SGN * SGN).fill(null);
function gridAdd(G, n, sh, obj, x, z, rad) {
  const x0 = Math.max(0, (x - rad) >> sh), x1 = Math.min(n - 1, (x + rad) >> sh), z0 = Math.max(0, (z - rad) >> sh), z1 = Math.min(n - 1, (z + rad) >> sh);
  for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) (G[gz * n + gx] || (G[gz * n + gx] = [])).push(obj);
}
function addShape(s) { if (!SHAPES.includes(s)) SHAPES.push(s); gridAdd(SHG, SGN, 5, s, s.x, s.z, s.r + (s.t === 'basin' ? 30 : 4)); }

// Sampled polyline through control points with a gentle sideways wander. s0/s1 keep the first/last segment straight.
function polyPath(pts, amp, seed, sp, s0, s1) {
  const n = pts.length, dx = [], dz = [];
  const tan = (i) => {
    const a = pts[i - 1] || pts[i], b = pts[i + 1] || pts[i];
    return [(b[0] - a[0]) / 2, (b[1] - a[1]) / 2];
  };
  for (let i = 0; i < n - 1; i++) {
    const p1 = pts[i], p2 = pts[i + 1];
    const len = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]), m = Math.max(2, Math.ceil(len * 2));
    const lin = (i === 0 && s0) || (i === n - 2 && s1);
    let m1 = tan(i), m2 = tan(i + 1);
    if (!lin) {
      if (i === 1 && s0) { const d = Math.hypot(p1[0] - pts[0][0], p1[1] - pts[0][1]); m1 = [(p1[0] - pts[0][0]) / d * len * 0.6, (p1[1] - pts[0][1]) / d * len * 0.6]; }
      if (i === n - 3 && s1) { const q = pts[n - 1], d = Math.hypot(q[0] - p2[0], q[1] - p2[1]); m2 = [(q[0] - p2[0]) / d * len * 0.6, (q[1] - p2[1]) / d * len * 0.6]; }
      for (const mm of [m1, m2]) { const l = Math.hypot(mm[0], mm[1]); if (l > len) { mm[0] *= len / l; mm[1] *= len / l; } }
    }
    for (let j = 0; j < m; j++) {
      const t = j / m;
      if (lin) { dx.push(lerp(p1[0], p2[0], t)); dz.push(lerp(p1[1], p2[1], t)); continue; }
      const t2 = t * t, t3 = t2 * t, a = 2 * t3 - 3 * t2 + 1, b = t3 - 2 * t2 + t, c = -2 * t3 + 3 * t2, d = t3 - t2;
      dx.push(a * p1[0] + b * m1[0] + c * p2[0] + d * m2[0]); dz.push(a * p1[1] + b * m1[1] + c * p2[1] + d * m2[1]);
    }
  }
  dx.push(pts[n - 1][0]); dz.push(pts[n - 1][1]);
  const N = dx.length, cum = new Float64Array(N);
  for (let i = 1; i < N; i++) cum[i] = cum[i - 1] + Math.hypot(dx[i] - dx[i - 1], dz[i] - dz[i - 1]);
  const L = cum[N - 1];
  const e0 = s0 ? Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]) : 0, e1 = s1 ? Math.hypot(pts[n - 1][0] - pts[n - 2][0], pts[n - 1][1] - pts[n - 2][1]) : 0;
  const wx = new Float64Array(N), wz = new Float64Array(N);
  for (let i = 0; i < N; i++) {
    const s = cum[i], tp = smooth(Math.min(s - e0, L - e1 - s) / 45);
    wx[i] = dx[i]; wz[i] = dz[i];
    if (tp > 0 && amp > 0) {
      const a = Math.max(0, i - 3), b = Math.min(N - 1, i + 3);
      let tx = dx[b] - dx[a], tz = dz[b] - dz[a]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl;
      const off = amp * tp * sn2(s / 75 + seed * 17.3, seed * 9.1, 300);
      wx[i] -= tz * off; wz[i] += tx * off;
    }
  }
  // resample at uniform spacing
  const ox = [wx[0]], oz = [wz[0]];
  let acc = 0;
  for (let i = 1; i < N; i++) {
    let sx = wx[i - 1], sz = wz[i - 1];
    let seg = Math.hypot(wx[i] - sx, wz[i] - sz);
    while (acc + seg >= sp) {
      const t = (sp - acc) / seg;
      sx = lerp(sx, wx[i], t); sz = lerp(sz, wz[i], t);
      ox.push(sx); oz.push(sz);
      seg = Math.hypot(wx[i] - sx, wz[i] - sz); acc = 0;
    }
    acc += seg;
  }
  if (Math.hypot(ox[ox.length - 1] - wx[N - 1], oz[oz.length - 1] - wz[N - 1]) > 0.3) { ox.push(wx[N - 1]); oz.push(wz[N - 1]); }
  return { x: ox, z: oz };
}

// ---- carve paths
let cvX = new Float32Array(0), cvZ = cvX, cvF = cvX, cvP = new Uint8Array(0);
const CVG = new Array(RGN * RGN).fill(null);
function carveLookup(x, z) {
  const c = CVG[(z >> 4) * RGN + (x >> 4)];
  _cI = -1; _cD = 99;
  if (!c) return;
  let best = 1e9, bi = -1;
  for (let j = 0; j < c.length; j++) { const i = c[j], ax = x - cvX[i], az = z - cvZ[i], d2 = ax * ax + az * az; if (d2 < best) { best = d2; bi = i; } }
  _cI = bi; _cD = Math.sqrt(best);
}

// Natural ground: zones + shapes + plateau uplift around canyon/chasm. This is what roads are profiled on.
function ground0(x, z, k, gi) {
  let h = natural(x, z, k);
  _tag = 0;
  const sh = SHG[gi];
  if (sh) for (let j = 0; j < sh.length; j++) {
    const s = sh[j];
    if (s.t === 'basin') continue;
    const ax = x - s.x, az = z - s.z;
    if (ax > s.r || ax < -s.r || az > s.r || az < -s.r) continue;
    const d = Math.sqrt(ax * ax + az * az) * (1 + (s.t === 'tiers' ? 0.04 : 0.16) * _det);
    if (d >= s.r) continue;
    const t = 1 - d / s.r;
    let f, tg;
    if (s.t === 'tiers') {
      tg = d < 19 ? s.top : d < 21 ? s.top - 10 * smooth((d - 19) / 2) : d < 37 ? s.top - 10 : d < 39 ? s.top - 10 - 10 * smooth((d - 37) / 2) : s.top - 20 - (d - 39) * 0.45;
      h = d < 40 ? tg : lerp(tg, Math.max(h, tg), smooth((d - 40) / 14)); _tag = 0;
      continue;
    }
    if (s.t === 'peak') f = Math.pow(t, s.pow); else if (s.t === 'mesa') f = smooth(smooth(t * 2.4)); else f = smooth(t * 2.2);
    tg = s.low + (s.top - s.low) * f;
    if (tg > h) { h = tg; if (s.tag) _tag = s.tag; }
  }
  // the cave massif (zone 9)
  if (x > CAVE.x - 135 && x < CAVE.x + 135 && z > CAVE.z - 105 && z < CAVE.z + 105) {
    const e = caveE(x, z);
    if (e < 1) {
      _zone = 9; _m2 = 0; _g5 = 0; _tag = 0;
      const rg = 1 - Math.abs(sn2(x / 48, z / 48, 92));
      h = lerp(h, 43.5 + 7 * rg * rg + 2.2 * _det, smooth((1 - e) / 0.15));
    }
  }
  carveLookup(x, z);
  if (_cI >= 0) { const p = CP[cvP[_cI]]; if (p.up && _cD < p.upR) h += p.up * smooth(1 - _cD / p.upR); }
  return h;
}

// Apply carve paths and basins to a natural height. Sets _lvl (fluid surface), _fl (0 water, 1 lava), _tag.
function carve(x, z, h, gi) {
  _lvl = _zone === 7 ? LAVA_LVL : SEA; _fl = _zone === 7 ? 1 : 0;
  if (_cI >= 0) {
    const p = CP[cvP[_cI]], fl = cvF[_cI], e = _cD - p.w - 0.7 * _det;
    let t = fl;
    if (e > 0) {
      const s = e * p.slope;
      if (p.type === 'canyon' || p.type === 'chasm') { const q = Math.floor(s / 5); t = fl + q * 5 + Math.min(5, (s - q * 5) * 2.2); }
      else t = fl + s;
    } else if (p.type === 'canyon' && _cD < 1.7 && fl < 21.6) t = 18.6;
    if (t < h) { h = t; if (p.tag) _tag = p.tag; }
    if (p.dry && _cD < p.w + 13) _lvl = 0;
  }
  const sh = SHG[gi];
  if (sh) for (let j = 0; j < sh.length; j++) {
    const s = sh[j];
    if (s.t !== 'basin') continue;
    const ax = x - s.x, az = z - s.z, R = s.r + 30;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az) * (1 + 0.12 * _det);
    if (d < s.r) {
      const q = d / s.r, bowl = s.floor + (s.lvl + 1.2 - s.floor) * q * q * q;
      if (bowl < h) h = bowl;
      if (s.rim) { _lvl = s.lvl; _fl = s.fl; }
    } else if (s.rim) {
      const tg = s.lvl + 1.4 - Math.max(0, d - s.r - 3) * 1.5;
      if (tg > h) h = tg;
    }
  }
  return h;
}

function sitePads(x, z, h, gi) {
  const st = STG[gi];
  if (st) for (let j = 0; j < st.length; j++) {
    const s = st[j], ax = x - s.x, az = z - s.z, R = s.r + s.bl;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az);
    if (d < R) h = lerp(h, s.h, 1 - smooth((d - s.r) / s.bl));
  }
  return h;
}

// ---- init: carve samples, site heights, roads
const DIR8 = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0], ne: [Math.SQRT1_2, -Math.SQRT1_2], nw: [-Math.SQRT1_2, -Math.SQRT1_2], se: [Math.SQRT1_2, Math.SQRT1_2], sw: [-Math.SQRT1_2, Math.SQRT1_2] };
const gidx = (x, z) => (Math.max(0, Math.min(WORLD - 1, z | 0)) >> 5) * SGN + (Math.max(0, Math.min(WORLD - 1, x | 0)) >> 5);
const fluidLevel = (zone) => (zone === 7 ? LAVA_LVL : SEA);
let RX = new Float32Array(0), RZ = RX, RP = RX;
const RGRID = new Array(RGN * RGN).fill(null);
export const ROADS = []; // { a, b, i0, i1 } sample ranges into roadSamples()
export function roadSamples() { return { x: RX, z: RZ, p: RP }; }

(function initLayout() {
  SHAPES.forEach((s) => { if (!s.auto) addShape(s); });
  // carve path samples (spacing 2)
  {
    const xs = [], zs = [], fs = [], ps = [];
    CP.forEach((p, pi) => {
      const path = polyPath(p.pts, p.type === 'chasm' || p.type === 'canyon' ? 14 : 11, pi + 3, 2, false, false);
      p.i0 = xs.length;
      for (let i = 0; i < path.x.length; i++) { xs.push(path.x[i]); zs.push(path.z[i]); fs.push(p.floor); ps.push(pi); }
      p.i1 = xs.length;
    });
    cvX = Float32Array.from(xs); cvZ = Float32Array.from(zs); cvF = Float32Array.from(fs); cvP = Uint8Array.from(ps);
    const cells = new Map();
    for (let i = 0; i < cvX.length; i++) {
      const R = CP[cvP[i]].reach, x = cvX[i], z = cvZ[i];
      const x0 = Math.max(0, (x - R) >> 4), x1 = Math.min(RGN - 1, (x + R) >> 4), z0 = Math.max(0, (z - R) >> 4), z1 = Math.min(RGN - 1, (z + R) >> 4);
      for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
        const cx = Math.max(gx * 16, Math.min(x, gx * 16 + 15)), cz = Math.max(gz * 16, Math.min(z, gz * 16 + 15));
        if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > R * R) continue;
        const k = gz * RGN + gx; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(i);
      }
    }
    for (const [k, a] of cells) CVG[k] = Int32Array.from(a);
    // canyon / chasm floors ramp up to the surface at both ends so you can always walk out
    for (const p of CP) if (p.ramp) {
      const n = p.i1 - p.i0;
      const endH = (i) => { const x = Math.round(cvX[i]), z = Math.round(cvZ[i]); return ground0(x, z, 1, gidx(x, z)) + 1; };
      const h0 = endH(p.i0), h1 = endH(p.i1 - 1);
      for (let j = 0; j < n; j++) {
        const d0 = j * 2, d1 = (n - 1 - j) * 2;
        let f = p.floor;
        if (d0 < p.ramp) f = Math.max(f, lerp(h0, p.floor, smooth(d0 / p.ramp)));
        if (d1 < p.ramp) f = Math.max(f, lerp(h1, p.floor, smooth(d1 / p.ramp)));
        cvF[p.i0 + j] = f;
      }
    }
  }
  // auto basin levels (mountain tarn sits just under the natural ground at its centre)
  for (const s of SHAPES) if (s.auto) {
    const g = ground0(s.x, s.z, 1, gidx(s.x, s.z));
    s.lvl = Math.round(g) - 1; s.floor = s.lvl - 5; addShape(s);
  }
  // site heights (sites standing in water get an island under them)
  for (const s of SITES) {
    if (s.noflat) { s.h = SEA; continue; }
    const k = s.onRoad ? KMIN : 1, gi = gidx(s.x, s.z);
    let h = carve(s.x, s.z, ground0(s.x, s.z, k, gi), gi);
    const lv = fluidLevel(_zone);
    if (s.zone === undefined) s.zone = _zone;
    if (h < lv + 2.5 && !s.fixH) {
      addShape({ t: 'isle', x: s.x, z: s.z, r: s.r + 16, top: lv + 3.6, low: 9 });
      h = carve(s.x, s.z, ground0(s.x, s.z, k, gi), gi);
    }
    s.h = s.fixH || Math.max(lv + 3, Math.min(s.maxH || 50, Math.round(h)));
    s.natZone = _zone;
  }
  for (const s of SITES) if (!s.noflat) gridAdd(STG, SGN, 5, s, s.x, s.z, s.r + s.bl + 1);
  buildCaveGrid();
  // roads (diagonal exits start at the rim of the hub instead of its centre)
  const DIR = DIR8;
  const xs = [], zs = [], ps = [];
  EDGES.forEach((e, ei) => {
    const A = SITE_BY[e[0]], Bs = SITE_BY[e[2]];
    if (e[1]) (A.exits || (A.exits = [])).push(e[1]);
    if (e[3]) Bs.entry = e[3];
    const pts = [[A.x, A.z]];
    if (e[1]) { const d = DIR[e[1]]; if (e[1].length > 1) pts[0] = [A.x + d[0] * (A.r - 1), A.z + d[1] * (A.r - 1)]; pts.push([A.x + d[0] * (A.r + 8), A.z + d[1] * (A.r + 8)]); }
    if (e[4]) for (const v of e[4]) pts.push(v);
    if (e[3]) { const d = DIR[e[3]]; pts.push([Bs.x + d[0] * (Bs.r + 8), Bs.z + d[1] * (Bs.r + 8)]); }
    pts.push([Bs.x, Bs.z]);
    const L = Math.hypot(Bs.x - A.x, Bs.z - A.z);
    const path = polyPath(pts, Math.min(10, L / 20), ei + 40, 1, !!e[1], !!e[3]);
    const n = path.x.length, Tn = new Float64Array(n), P = new Float64Array(n), pin = new Uint8Array(n), LV = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const x = Math.round(path.x[i]), z = Math.round(path.z[i]), gi = gidx(x, z);
      let h = ground0(x, z, KMIN, gi);
      const lv = fluidLevel(_zone);
      h = sitePads(x, z, h, gi);
      Tn[i] = Math.max(h, lv + 2); LV[i] = lv;
    }
    // smooth, pin to the hubs at both ends, then limit the slope
    let src = Tn, dst = P;
    const tmp = new Float64Array(n);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - 10); j <= Math.min(n - 1, i + 10); j++) { s += src[j]; c++; } dst[i] = Math.max(s / c, 0); }
      src = dst; dst = tmp;
    }
    if (src !== P) P.set(src);
    for (let i = 0; i < n; i++) {
      P[i] = Math.max(P[i], LV[i] + 2);
      for (const s of [A, Bs]) if (Math.hypot(path.x[i] - s.x, path.z[i] - s.z) <= s.r + 1.5) { P[i] = s.h; pin[i] = 1; }
    }
    for (let i = 1; i < n; i++) if (!pin[i]) P[i] = Math.min(P[i], P[i - 1] + ROAD_SLOPE);
    for (let i = n - 2; i >= 0; i--) if (!pin[i]) P[i] = Math.min(P[i], P[i + 1] + ROAD_SLOPE);
    for (let i = 1; i < n; i++) if (!pin[i]) P[i] = Math.max(P[i], P[i - 1] - ROAD_SLOPE);
    for (let i = n - 2; i >= 0; i--) if (!pin[i]) P[i] = Math.max(P[i], P[i + 1] - ROAD_SLOPE);
    ROADS.push({ a: A, b: Bs, i0: xs.length, i1: xs.length + n });
    for (let i = 0; i < n; i++) { xs.push(path.x[i]); zs.push(path.z[i]); ps.push(P[i]); }
  });
  RX = Float32Array.from(xs); RZ = Float32Array.from(zs); RP = Float32Array.from(ps);
  const cells = new Map(), R = ROAD_K_R + 1;
  for (let i = 0; i < RX.length; i++) {
    const x = RX[i], z = RZ[i];
    const x0 = Math.max(0, (x - R) >> 4), x1 = Math.min(RGN - 1, (x + R) >> 4), z0 = Math.max(0, (z - R) >> 4), z1 = Math.min(RGN - 1, (z + R) >> 4);
    for (let gz = z0; gz <= z1; gz++) for (let gx = x0; gx <= x1; gx++) {
      const cx = Math.max(gx * 16, Math.min(x, gx * 16 + 15)), cz = Math.max(gz * 16, Math.min(z, gz * 16 + 15));
      if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > R * R) continue;
      const k = gz * RGN + gx; let a = cells.get(k); if (!a) cells.set(k, a = []); a.push(i);
    }
  }
  for (const [k, a] of cells) RGRID[k] = Int32Array.from(a);
})();
export function siteHeight(s) { return s.h; }

// Column info: h = top solid y, zone, road: 0 none 1 path 2 bridge deck 3 bridge rail (deck = deck block y),
// flat = inside a site, lvl = fluid surface y (0 = dry column), fluid: 0 water 1 lava, rd = distance to the
// nearest road centre line (99 = far), tag = terrain flavour.
export function calcColumn(x, z, out) {
  const qx = x < 0 ? 0 : x >= WORLD ? WORLD - 1 : x, qz = z < 0 ? 0 : z >= WORLD ? WORLD - 1 : z;
  let rd = 99, rp = 0;
  const rc = RGRID[(qz >> 4) * RGN + (qx >> 4)];
  if (rc) {
    let best = 1e9, bi = 0;
    for (let j = 0; j < rc.length; j++) { const i = rc[j], ax = x - RX[i], az = z - RZ[i], d2 = ax * ax + az * az; if (d2 < best) { best = d2; bi = i; } }
    rd = Math.sqrt(best); rp = RP[bi];
  }
  const k = rd >= ROAD_K_R ? 1 : KMIN + (1 - KMIN) * smooth((rd - 4) / (ROAD_K_R - 4));
  const gi = (qz >> 5) * SGN + (qx >> 5);
  const hn = ground0(qx, qz, k, gi);
  let zone = _zone;
  let h = carve(qx, qz, hn, gi);
  let lvl = _lvl, fl = _fl, tag = _tag;
  if (!tag) { if (_m2 > 0.5 && zone === 2) tag = TAG_STRATA; else if (_g5 > 0.5 && zone === 5) tag = TAG_GLACIER; }
  let flat = 0, site = null;
  out.sd = 99; // distance to the centre of the site this column is flat for
  const st = STG[gi];
  if (st) for (let j = 0; j < st.length; j++) {
    const s = st[j], ax = x - s.x, az = z - s.z, R = s.r + s.bl;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az);
    if (d < R) {
      h = lerp(h, s.h, 1 - smooth((d - s.r) / s.bl));
      if (d <= s.r) { flat = 1; site = s; zone = s.zone; h = s.h; out.sd = d; }
    }
  }
  // the walled city: 1 ground, 2 wall/gatehouse, 3 moat, 4 castle, 5 bridge over the moat
  let city = 0;
  { const dx = qx - CITY_X, dz = qz - CITY_Z;
    if (dx > -C_R && dx < C_R && dz > -C_R && dz < C_R) {
      const od = octD(dx, dz);
      if (od < C_R) {
        const adx = dx < 0 ? -dx : dx, adz = dz < 0 ? -dz : dz, ap = adx < adz ? adx : adz;
        if (od >= C_MOAT0 && od < C_MOAT1) { city = ap <= 3 ? 5 : 3; h = MOAT_PROF[Math.floor(od) - C_MOAT0]; lvl = MOAT_LVL; fl = 0; }
        else if ((od >= C_WALL0 && od < C_WALL1) || (ap <= 6 && od >= 62 && od < C_MOAT0)) city = ap <= 2 ? 1 : 2;
        else if ((adx <= 16 && adz <= 16) || Math.hypot(adx - 16, adz - 16) < 4.6) city = 4;
        else { const ad = Math.hypot(dx - C_ARENA[0], dz - C_ARENA[1]); city = ad < ARENA_R + 0.5 ? 6 : ad < ARENA_OUT + 0.5 ? 7 : 1; } // 6/7: arena floor / stands
      }
    }
  }
  let road = 0, deck = 0;
  if (flat) { if (rd < ROAD_W && city !== 3 && city !== 5) road = 1; }
  else if (rd < 9) {
    const bridge = h < rp - 2.5 && (h < hn - 1.5 || h < lvl + 1);
    if (rd < ROAD_W) { if (bridge) { road = 2; deck = Math.round(rp); } else { h = rp; road = 1; } }
    else if (bridge) { if (rd < RAIL_W) { road = 3; deck = Math.round(rp); } }
    else h = lerp(rp, h, smooth((rd - ROAD_W) / (9 - ROAD_W)));
  }
  // caves: cf/cc = floor and ceiling y of the cavern under this column (0 = solid rock), cw = cave water level
  let cf = 0, cc = 0, cw = 0, ck = 0;
  if (qx >= CGX && qx < CGX + CGW && qz >= CGZ && qz < CGZ + CGD) {
    const gi2 = (qx - CGX) + (qz - CGZ) * CGW;
    if (CF[gi2] && !flat) {
      cf = CF[gi2]; cc = CC[gi2]; cw = CWL[gi2]; ck = CK[gi2];
      if ((ck & CK_MOUTH) && h <= cc + 2.5) { h = cf; cf = 0; cc = 0; ck |= CK_TRENCH; road = 0; } // open cutting at a cave mouth
      else if (h < cc + 4) h = cc + 4; // always a solid roof
    }
  }
  h = Math.round(h);
  h = h < 1 ? 1 : h > WH - 3 ? WH - 3 : h;
  out.cf = cf; out.cc = cc; out.cw = cw; out.ck = ck;
  out.h = h; out.zone = zone; out.road = road; out.flat = flat; out.site = site; out.deck = deck;
  out.lvl = h < lvl ? lvl : 0; out.fluid = fl; out.rd = rd; out.tag = tag; out.city = city;
  return out;
}

// ---------------------------------------------------------------- world
const key = (cx, cz) => cx * 4096 + cz;
const NCH = WORLD / 16;
const DIRS = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };

function fill(set, x0, y0, z0, x1, y1, z1, id) {
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) set(x, y, z, id);
}
function column(set, x, y0, y1, z, id) { for (let y = y0; y <= y1; y++) set(x, y, z, id); }
// round canopy tree used by structures and features (soft = only into air)
function blobTree(set, x, y, z, trunk, leaf, th, rad) {
  for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
  for (let k = th - 2; k <= th + 1; k++) {
    const rr = k >= th ? rad - 1 : rad;
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) {
      if (Math.abs(i) === rr && Math.abs(j) === rr && rr > 0 && (k === th + 1 || hash2(x + i, z + j, k) < 0.5)) continue;
      set(x + i, y + k, z + j, leaf, true);
    }
  }
}
function palmTree(set, x, y, z, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, B.LOG);
  for (let i = -3; i <= 3; i++) {
    const dy = Math.abs(i) === 3 ? -2 : Math.abs(i) === 2 ? -1 : 0;
    set(x + i, y + th + dy, z, B.PALMLEAF, true); set(x, y + th + dy, z + i, B.PALMLEAF, true);
    if (Math.abs(i) === 1) { set(x + i, y + th, z + i, B.PALMLEAF, true); set(x + i, y + th, z - i, B.PALMLEAF, true); }
  }
}

// ---------------------------------------------------------------- v6: potion-only special areas
// Three sealed places you can only reach (and survive) with a timed potion:
//   Sunken Abyss (zone 3)  - a flooded hall under the south sea, reached through a ~100 block submerged tunnel (Bubble Brew)
//   Sky Isles (zone 4)     - floating islands high above the mountains, far out of jumping reach (Cloudwalk Draught)
//   Magma Heart (zone 7)   - a chamber deep inside the volcano behind a lava-flooded passage (Ember Ward Tonic)
// Each area is a pure geometry function (block id for a cell, or -1 = leave the terrain alone), so chunk stamping,
// specialAt, isHot and the spawn lists always agree. The geometry functions set _sk: 0 outside, 1 wall/floor/island, 2 open
// interior (water / air / lava you can move through), and _ss: arc length along the nearest tunnel (path distance).
let _sk = 0, _ss = 0;
// polyline tunnel; ys squashes the vertical axis so the bore is taller than it is wide. The start of the first segment is
// left open (no end cap), which is the tunnel mouth.
function mkPath(pts, ys, pad) {
  const n = pts.length - 1, P = { n, ys, ax: [], ay: [], az: [], dx: [], dy: [], dz: [], l2: [], s0: [], L: 0 };
  let x0 = 1e9, x1 = -1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (let i = 0; i <= n; i++) { const p = pts[i]; x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); }
  for (let i = 0; i < n; i++) {
    const a = pts[i], b = pts[i + 1];
    P.ax.push(a[0]); P.ay.push(a[1] / ys); P.az.push(a[2]);
    const dx = b[0] - a[0], dy = (b[1] - a[1]) / ys, dz = b[2] - a[2], l2 = dx * dx + dy * dy + dz * dz;
    P.dx.push(dx); P.dy.push(dy); P.dz.push(dz); P.l2.push(l2); P.s0.push(P.L); P.L += Math.sqrt(l2);
  }
  Object.assign(P, { x0: x0 - pad, x1: x1 + pad, z0: z0 - pad, z1: z1 + pad, y1: y1 + pad * ys });
  return P;
}
// squared (squashed) distance from a cell centre to the tunnel's centre line; sets _ss
function pathD2(P, x, y, z) {
  let best = 1e9;
  y /= P.ys;
  for (let i = 0; i < P.n; i++) {
    const px = x - P.ax[i], py = y - P.ay[i], pz = z - P.az[i];
    let t = (px * P.dx[i] + py * P.dy[i] + pz * P.dz[i]) / P.l2[i];
    if (t < 0) { if (i === 0) continue; t = 0; } else if (t > 1) t = 1;
    const ex = px - P.dx[i] * t, ey = py - P.dy[i] * t, ez = pz - P.dz[i] * t, d2 = ex * ex + ey * ey + ez * ez;
    if (d2 < best) { best = d2; _ss = P.s0[i] + t * Math.sqrt(P.l2[i]); }
  }
  return best;
}
// lower bound of pathD2 from the horizontal distance only (used to skip whole columns)
function pathNear(P, x, z, r) {
  if (x < P.x0 || x > P.x1 || z < P.z0 || z > P.z1) return false;
  for (let i = 0; i < P.n; i++) {
    const px = x - P.ax[i], pz = z - P.az[i], h2 = P.dx[i] * P.dx[i] + P.dz[i] * P.dz[i];
    const t = h2 > 1e-6 ? Math.max(0, Math.min(1, (px * P.dx[i] + pz * P.dz[i]) / h2)) : 0;
    const ex = px - P.dx[i] * t, ez = pz - P.dz[i] * t;
    if (ex * ex + ez * ez < r * r) return true;
  }
  return false;
}
const ringAt = (c, a, d) => [c.x + Math.cos(a * Math.PI / 180) * d, c.z + Math.sin(a * Math.PI / 180) * d];

// ---- Sunken Abyss: a domed hall under the open south sea (floor y 3-6, ceiling y 11-16, roof shell below the
// surface). The only way in is a sea-glass ringed well that drops from the surface into a winding flooded tunnel.
const SP_AB = { x: 600.5, z: 1232.5, R: 30, tr: 1.8, sh: 2.2 };
const AB_PATH = mkPath([[716.5, 22, 1228.5], [716.5, 8.5, 1228.5], [700.5, 7.5, 1211.5], [680.5, 6.5, 1215.5], [664.5, 6, 1233.5], [646.5, 5.5, 1238.5], [626.5, 5.5, 1234.5]], 1, 5);
const AB_VENTS = [45, 135, 225, 315].map((a) => ringAt(SP_AB, a, 20).map(Math.floor));
const AB_PILLARS = [100, 220, 340].map((a) => ringAt(SP_AB, a, 24));
const abFloor = (d, x, z) => (d < 12.6 ? 3 : Math.max(3, 3 + Math.min(3, Math.round(3 * smooth((d - 12.6) / 14) + 0.9 * (vnoise(x / 5, z / 5, 142) - 0.3)))));
const abCeil = (d, x, z) => Math.min(16, Math.round(16 - 5 * (d / SP_AB.R) * (d / SP_AB.R) + 1.4 * (vnoise(x / 6, z / 6, 143) - 0.5)));
function abFloorMat(x, z, d) {
  if (d < 12.6) { // the titan arena: a sea-glass ring, eight sea-glass spokes and a water rune in the middle
    if (d > 11.4) return B.SEAGLASS;
    if (d < 1.5) return B.RUNE_WATER;
    const a = Math.atan2(z + 0.5 - SP_AB.z, x + 0.5 - SP_AB.x) / (Math.PI / 4), f = a - Math.floor(a);
    if (d > 3 && (f < 0.06 || f > 0.94)) return B.SEAGLASS;
    return (x + z) & 1 ? B.ABYSS_ROCK : B.DEEPSTONE;
  }
  const n = hash2(x, z, 144);
  return n < 0.45 ? B.SAND : n < 0.64 ? B.GRAVEL : n < 0.78 ? B.GLOWMOSS : B.ABYSS_ROCK;
}
const AC = { x: -1, z: -1, d: 0, R: 0, f: 0, c: 0, near: false }; // per-column cache
function abyssGeo(x, y, z) {
  _sk = 0;
  if (y < 1 || y > SEA + 2) return -1;
  const A = SP_AB, cx = x + 0.5, cy = y + 0.5, cz = z + 0.5;
  if (AC.x !== x || AC.z !== z) {
    AC.x = x; AC.z = z; AC.d = Math.hypot(cx - A.x, cz - A.z); AC.R = 0;
    if (AC.d < A.R + 5) { AC.R = A.R + 1.6 * sn2(x / 9, z / 9, 141); AC.f = abFloor(AC.d, x, z); AC.c = abCeil(AC.d, x, z); }
    AC.near = pathNear(AB_PATH, cx, cz, A.tr + A.sh);
  }
  let hallIn = false, hallSh = false, floor = false;
  const d = AC.d;
  if (d < AC.R + 3) {
    const R = AC.R, f = AC.f, c = AC.c;
    if (d < R && y > f && y <= c) hallIn = true;
    else if (y >= f - 2 && y <= c + 2) { hallSh = true; floor = d < R && y === f; }
  }
  let tIn = false, tSh = false;
  const P = AB_PATH;
  if (AC.near && cy < P.y1) {
    const d2 = pathD2(P, cx, cy, cz);
    if (d2 < A.tr * A.tr) tIn = true; else if (d2 < (A.tr + A.sh) * (A.tr + A.sh)) tSh = true;
  }
  if (hallIn || tIn) { _sk = 2; return y <= SEA ? B.WATER : B.AIR; }
  if (hallSh || tSh) {
    _sk = 1;
    if (floor) return abFloorMat(x, z, d);
    if (y > SEA || hash2(x * 3 + y, z * 5 - y, 153) < 0.045) return B.SEAGLASS; // rim of the well, glowing specks
    return B.ABYSS_ROCK;
  }
  return -1;
}

// ---- Sky Isles: a flat-topped arena island ringed by six small islands, all far above the mountain tops.
// [x, z, radius, top block y, depth]; the first one is the titan arena (fight radius 12, fenced rim at 13-14).
const SP_SKY = { x: 646.5, z: 392.5, R: 50, launch: [699, 338] };
const SKY_IS = [[646.5, 392.5, 14, 73, 9], [678.5, 392.5, 6, 69, 4], [662.5, 420.5, 5, 71, 4], [630.5, 420.5, 6, 72, 4],
  [614.5, 392.5, 5, 72, 4], [630.5, 364.5, 6, 67, 4], [662.5, 364.5, 5, 71, 4]].map((v, i) => ({ x: v[0], z: v[1], r: v[2], t: v[3], D: v[4], i }));
const SKY_Y0 = Math.min(...SKY_IS.map((I) => I.t - I.D - 2)) - 2; // bottom of the no-build volume
const KC = { x: -1, z: -1, I: null, d: 0, q: 0, dep: 0 }; // per-column cache: the island over this column
function skyGeo(x, y, z) {
  _sk = 0;
  if (y < SKY_Y0 || y >= WH) return -1;
  if (KC.x !== x || KC.z !== z) {
    KC.x = x; KC.z = z; KC.I = null;
    for (const I of SKY_IS) {
      const dx = x + 0.5 - I.x, dz = z + 0.5 - I.z;
      if (dx > I.r + 2 || dx < -I.r - 2 || dz > I.r + 2 || dz < -I.r - 2) continue;
      const d = Math.hypot(dx, dz), rr = I.i ? I.r + 0.9 * sn2(x / 4, z / 4, 160 + I.i) : I.r;
      if (d >= rr) continue;
      const q = d / rr;
      KC.I = I; KC.d = d; KC.q = q; KC.a = Math.atan2(dz, dx);
      KC.dep = Math.max(1, Math.round(1 + (I.D - 1) * (1 - q * q) + 1.2 * (vnoise(x / 3, z / 3, 161) - 0.5)));
      break;
    }
  }
  const I = KC.I;
  if (!I || y > I.t || y < I.t - KC.dep) return -1;
  const d = KC.d, q = KC.q, dep = KC.dep;
  _sk = 1;
  if (y === I.t - dep) { // fluffy cloud tufts under the island, stone elsewhere
    if (q < 0.8 && hash2(x, z, 162 + I.i) < 0.55) return B.CLOUD;
    return dep > 2 ? B.STONE : B.DIRT;
  }
  if (y === I.t) {
    if (I.i) return q > 0.82 && hash2(x, z, 163) < 0.5 ? B.MOSSGRASS : B.GRASS;
    if (d < 1.5) return B.RUNE_WIND;
    if (d > 12.4) return B.CLOUD;
    if (d > 11.4) return B.MARBLE;
    const a = KC.a / (Math.PI / 3), f = a - Math.floor(a);
    return d > 3 && (f < 0.05 || f > 0.95) ? B.MARBLE : B.GRASS;
  }
  if (y >= I.t - 2) return B.DIRT;
  return hash2(x * 7 + y, z, 164) < 0.06 ? B.CRYS_CYAN : B.STONE;
}

// ---- Magma Heart: a domed chamber deep under the volcano (floor y 7, ceiling 14-21) with a lava moat, lava streams and
// lava falls around a raised titan ring. The only way in is a passage from the volcano's east foot that is flooded with
// lava for ~24 blocks.
// ---- Battle Arena: a sealed round stage far above the void sea in the south-east corner. Heroes only get here through
// the Arena Master in Valley City (main.js teleports them in), so it plays like a dimension of its own: main.js gives it
// its own sky and fog, which hide the world below. R: fight radius (the stage disc), S: outer edge of the stands.
export const SP_AR = { x: 1220.5, z: 1220.5, R: 32, F: 58, S: 40 };
const AR_SEATS = [B.WOOL_RED, B.WOOL_BLUE, B.WOOL_YELLOW, B.WOOL_PURPLE];
function arenaGeo(x, y, z) {
  const A = SP_AR, F = A.F, dx = x + 0.5 - A.x, dz = z + 0.5 - A.z, d = Math.hypot(dx, dz);
  if (d >= A.S + 0.5 || y < F - 5 || y > F + 9) return -1;
  if (d < A.R) { // the stage: marble with slate spokes, gold rings and the boss gate in the middle
    if (y > F) return -1;
    if (y === F) {
      if (d < 2.5) return B.RUNE_PLATE;
      if (d < 3.5 || Math.abs(d - 12) < 0.5 || Math.abs(d - 24) < 0.5) return B.GOLD;
      if (Math.abs(dx) < 0.6 || Math.abs(dz) < 0.6 || Math.abs(Math.abs(dx) - Math.abs(dz)) < 0.8) return B.SLATE;
      if (d > A.R - 1.2) return B.BRICK;
      return B.MARBLE;
    }
    if (y >= F - 3) return B.STONE;
    if (y === F - 4 && d < A.R - 2) return hash2(x, z, 171) < 0.5 ? B.CLOUD : B.OBSIDIAN;
    return -1;
  }
  // the rim: a low fence with eight lantern pillars, then the stands rising in four colours, then a high outer wall
  const a = Math.atan2(dz, dx), sec = ((a / (Math.PI / 4)) + 8.5 | 0) % 8;
  if (d < A.R + 1) {
    const ca = sec * Math.PI / 4 - Math.PI, px = A.x + Math.cos(ca) * (A.R + 0.5), pz = A.z + Math.sin(ca) * (A.R + 0.5);
    const pillar = Math.hypot(x + 0.5 - px, z + 0.5 - pz) < 1.1;
    if (y === F + 6 && pillar) return B.LANTERN;
    if (y > F && y <= F + 5 && pillar) return B.BRICK;
    if (y === F + 1) return B.FENCE;
    if (y > F) return -1;
    return y >= F - 3 ? B.STONE : -1;
  }
  const step = Math.min(4, Math.floor((d - A.R - 1) / 1.4)), top = F + 1 + step;
  if (d >= A.S - 1) { // outer wall with banners between lanterns
    if (y > F + 8) return -1;
    if (y === F + 8) return Math.abs((a * 20) | 0) % 5 === 0 ? B.LANTERN : B.BRICK;
    if (y >= F + 5 && y <= F + 7 && (((a * 40) | 0) & 7) === 0) return AR_SEATS[sec & 3];
    return y >= F - 4 ? B.BRICK : -1;
  }
  if (y > top) return -1;
  if (y === top) return (Math.round(d * 1.2) & 1) ? AR_SEATS[sec & 3] : B.SANDSTONE;
  return y >= F - 4 + step ? B.SANDSTONE : -1;
}
const SP_MG = { x: 360.5, z: 1165.5, R: 28, F: 7, tr: 1.6, ys: 1.35, sh: 2.6, lava0: 6.5, lava1: 31 };
const MG_PATH = mkPath([[424.5, 29.5, 1165.5], [414.5, 25.5, 1165.5], [393.5, 12, 1165.5], [382.5, 10.2, 1165.5]], SP_MG.ys, 6);
const MG_FALLS = [60, 180, 300], MG_BRIDGES = [0, 120, 240];
const MG_PILLARS = [30, 90, 150, 210, 270, 330].map((a) => ringAt(SP_MG, a, 21));
const mgCeil = (d, x, z) => Math.round(SP_MG.F + 14 - 7 * (d / SP_MG.R) * (d / SP_MG.R) + 1.6 * (vnoise(x / 5, z / 5, 146) - 0.5));
// distance of a point from the ray at angle a (degrees) through the chamber centre (only on the ray's side)
function rayPerp(dx, dz, a) {
  const ux = Math.cos(a * Math.PI / 180), uz = Math.sin(a * Math.PI / 180), al = dx * ux + dz * uz;
  return al <= 0 ? 99 : Math.abs(dx * uz - dz * ux);
}
const MC = { x: -1, z: -1, d: 0, R: 0, c: 0, near: false }; // per-column cache
function magmaGeo(x, y, z) {
  _sk = 0;
  if (y < 1 || y > 42) return -1;
  const M = SP_MG, cx = x + 0.5, cy = y + 0.5, cz = z + 0.5, dx = cx - M.x, dz = cz - M.z;
  if (MC.x !== x || MC.z !== z) {
    MC.x = x; MC.z = z; MC.d = Math.hypot(dx, dz); MC.R = 0;
    if (MC.d < M.R + 6) { MC.R = M.R + 1.5 * sn2(x / 8, z / 8, 145); MC.c = mgCeil(MC.d, x, z); }
    MC.near = pathNear(MG_PATH, cx, cz, M.tr + M.sh);
  }
  const d = MC.d, R = MC.R, c = MC.c;
  let cIn = false, cSh = false;
  if (d < R + 3) {
    if (d < R && y > M.F && y <= c) cIn = true;
    else if (y >= M.F - 3 && y <= c + 3) cSh = true;
  }
  let pIn = false, pSh = false;
  const P = MG_PATH;
  if (MC.near && cy < P.y1) {
    const d2 = pathD2(P, cx, cy, cz);
    if (d2 < M.tr * M.tr) pIn = true; else if (d2 < (M.tr + M.sh) * (M.tr + M.sh)) pSh = true;
  }
  if (cIn) {
    _sk = 2;
    if (d < 13 && y === M.F + 1) { _sk = 1; return d > 12.2 ? B.OBSIDIAN : d < 1.5 ? B.RUNE_FIRE : d > 6 && d < 6.9 ? B.MAGMA : B.BASALT; } // raised ring
    for (const a of MG_FALLS) if (d > R - 2.2 && rayPerp(dx, dz, a) < 1.3) return B.LAVA;
    for (const p of MG_PILLARS) if (Math.hypot(cx - p[0], cz - p[1]) < 1.7) { _sk = 1; return y % 5 === 0 ? B.MAGMA : B.BASALT; }
    return B.AIR;
  }
  if (pIn) { _sk = 2; return _ss >= M.lava0 && _ss <= M.lava1 ? B.LAVA : B.AIR; }
  if (cSh || pSh) {
    _sk = 1;
    if (cSh && d < R && y === M.F) { // chamber floor: lava moat with three bridges, lava streams from the falls
      if (d < 13) return B.BASALT;
      if (d > 14.6 && d < 16.6 && !MG_BRIDGES.some((a) => rayPerp(dx, dz, a) < 1.6)) return B.LAVA;
      if (d > 16 && MG_FALLS.some((a) => rayPerp(dx, dz, a) < (d > R - 2.2 ? 1.3 : 1.0))) return B.LAVA;
      const n = hash2(x, z, 147);
      return n < 0.12 ? B.OBSIDIAN : n < 0.2 ? B.MAGMA : n < 0.35 ? B.ASH : B.BASALT;
    }
    return B.HEARTSTONE;
  }
  return -1;
}

const SPECIAL_NEAR = [[SP_AB.x, SP_AB.z, SP_AB.R + 14], [SP_MG.x + 64, SP_MG.z, 14], [SP_SKY.launch[0], SP_SKY.launch[1], 8]];
function specialNear(x, z) {
  for (const s of SPECIAL_NEAR) if (Math.hypot(x - s[0], z - s[1]) < s[2]) return true;
  const P = AB_PATH;
  return x > P.x0 - 8 && x < P.x1 + 8 && z > P.z0 - 8 && z < P.z1 + 8;
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.cols = new Map();
    this.edits = new Map(); // chunkKey -> Map(index -> id)
    this.texture = makeAtlas();
    // lit world materials (see makeWorldMaterials): this.lightU holds the shared lighting uniforms driven by js/sky.js
    ({ solid: this.matSolid, water: this.matWater, U: this.lightU } = makeWorldMaterials(this.texture));
    this.viewDist = 6;
    this.queue = [];
    this.lastC = null;
    this.structures = [];
    this.structGrid = new Map(); // chunkKey -> [structure]
    this.megaCache = new Map();
    this.chests = []; // {x,y,z,zone,id}
    this.waystones = []; // {id,name,x,y,z,zone}
    this.altars = [];
    this.npcSpots = {}; // name -> [x,y,z]
    this.restSpots = []; this.stashes = []; this.boards = []; this.temples = {}; this.lairs = []; this.farmPlots = [];
    // v3: boss arenas, party sites and map mechanics
    this.arenas = []; this.rifts = []; this.vaults = []; this.geysers = []; this.warps = []; this.vents = [];
    this.buildStructures();
  }

  // ---- column cache
  colCache(cx, cz) {
    const k = key(cx, cz);
    let c = this.cols.get(k);
    if (!c) {
      c = { h: new Uint8Array(256), zone: new Uint8Array(256), road: new Uint8Array(256), flat: new Uint8Array(256), deck: new Uint8Array(256), lvl: new Uint8Array(256), fluid: new Uint8Array(256), rd: new Uint8Array(256), tag: new Uint8Array(256), city: new Uint8Array(256), cf: null, cc: null, cw: null, ck: null };
      const o = {};
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        calcColumn(cx * 16 + x, cz * 16 + z, o);
        const i = x + z * 16;
        c.h[i] = o.h; c.zone[i] = o.zone; c.road[i] = o.road; c.flat[i] = o.flat; c.deck[i] = o.deck;
        c.lvl[i] = o.lvl; c.fluid[i] = o.fluid; c.rd[i] = o.rd > 31 ? 255 : o.rd * 8; c.tag[i] = o.tag; c.city[i] = o.city;
        if (o.cf || o.ck) { // cave data only exists for chunks that touch the caves
          if (!c.cf) { c.cf = new Uint8Array(256); c.cc = new Uint8Array(256); c.cw = new Uint8Array(256); c.ck = new Uint8Array(256); }
          c.cf[i] = o.cf; c.cc[i] = o.cc; c.cw[i] = o.cw; c.ck[i] = o.ck;
        }
      }
      this.cols.set(k, c);
    }
    return c;
  }
  colH(x, z) { const c = this.colCache(x >> 4, z >> 4); return c.h[(x & 15) + (z & 15) * 16]; }
  // floor y (top solid block) of the cavern under a column, or -1 where there is no cave
  caveFloor(x, z) {
    x = Math.floor(x); z = Math.floor(z);
    if (x < CGX || z < CGZ || x >= CGX + CGW || z >= CGZ + CGD) return -1;
    const c = this.colCache(x >> 4, z >> 4);
    return c.cf && c.cf[(x & 15) + (z & 15) * 16] ? c.cf[(x & 15) + (z & 15) * 16] : -1;
  }
  zoneAt(x, z) {
    x = Math.max(0, Math.min(WORLD - 1, Math.floor(x))); z = Math.max(0, Math.min(WORLD - 1, Math.floor(z)));
    const c = this.colCache(x >> 4, z >> 4); return c.zone[(x & 15) + (z & 15) * 16];
  }

  // ---- structures
  buildStructures() {
    const add = (x0, z0, x1, z1, y, fn) => {
      const s = { x0, z0, x1, z1, y, fn };
      this.structures.push(s);
      for (let cz = z0 >> 4; cz <= z1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x1 >> 4; cx++) {
        const k = key(cx, cz); let a = this.structGrid.get(k); if (!a) this.structGrid.set(k, a = []); a.push(s);
      }
    };
    for (const s of SITES) {
      const y = s.h + 1; // first air layer
      switch (s.kind) {
        case 'village': this.buildCity(s, y, add); break;
        case 'camp': this.buildCamp(s, y, add); break;
        case 'post': this.buildOutpost(s, y, add); break;
        case 'altar': this.buildArena(s, y, add); break;
        case 'rift': this.buildRift(s, y, add); break;
        case 'vault': this.buildVault(s, y, add); break;
        case 'mouth': this.buildMouth(s, y, add); break;
        case 'spire': this.buildSpire(s, y, add); break;
        case 'bounce': this.buildBounce(s, y, add); break;
        case 'lair': this.buildLair(s, y, add); break;
        case 'temple': this.buildTemple(s, y, add); break;
        case 'shrine': this.buildShrine(s, y, add); break;
        case 'ruin': this.buildRuin(s, y, add); break;
        case 'pyramid': this.buildPyramid(s, y, add); break;
        case 'lighthouse': this.buildLighthouse(s, y, add); break;
        case 'wreck': this.buildWreck(s, y, add); break;
        case 'node': this.buildNode(s, y, add); break;
      }
    }
    this.buildCaves(add);
    this.buildMechanics(add);
    this.buildSpecial(add);
    // waystones: village, camps, then outposts (camps first so "first waystone of a zone" is the camp)
    const rank = (w) => (w.id === 'village' ? 0 : w.id.startsWith('camp') ? 1 : 2);
    this.waystones.sort((a, b) => rank(a) - rank(b) || a.zone - b.zone);
  }
  house(add, x, z, w, d, y, opt = {}) {
    // x,z = min corner; door faces opt.door: 's' (+z), 'n', 'e', 'w'
    const wall = opt.wall || B.PLANKS, roof = opt.roof || B.ROOF, hgt = opt.h || 4, post = opt.post || B.LOG, floor = opt.floor || B.PLANKS;
    add(x - 2, z - 2, x + w + 1, z + d + 1, y, (set) => {
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        set(x + i, y - 1, z + j, floor);
        const edge = i === 0 || j === 0 || i === w - 1 || j === d - 1;
        const corner = (i === 0 || i === w - 1) && (j === 0 || j === d - 1);
        for (let k = 0; k < hgt; k++) {
          let b = B.AIR;
          if (corner) b = post;
          else if (edge) b = (k === 1 && ((i + j) % 3 === 1)) ? B.GLASS : (k === hgt - 1 ? post : wall);
          set(x + i, y + k, z + j, b);
        }
      }
      // roof (stepped)
      for (let k = 0; k * 2 < Math.min(w, d) + 2; k++) {
        for (let i = -1 + k; i <= w - k; i++) for (let j = -1 + k; j <= d - k; j++) set(x + i, y + hgt + k, z + j, roof);
      }
      if (opt.chimney) column(set, x + opt.chimney[0], y + hgt, y + hgt + 2 + (Math.min(w, d) >> 2), z + opt.chimney[1], B.BRICK);
      // door (+ a step of path outside)
      const door = opt.door || 's', dw = opt.door2 ? 2 : 1;
      for (let t = 0; t < dw; t++) {
        const dx = door === 'e' ? x + w - 1 : door === 'w' ? x : x + (w >> 1) + t;
        const dz = door === 's' ? z + d - 1 : door === 'n' ? z : z + (d >> 1) + t;
        set(dx, y, dz, B.AIR); set(dx, y + 1, dz, B.AIR);
        const o = DIRS[door]; set(dx + o[0], y - 1, dz + o[1], B.PATH);
      }
      // furniture
      if (opt.inside) opt.inside(set);
      else {
        set(x + 1, y, z + 1, B.BED); set(x + 2, y, z + 1, B.WOOL_RED); set(x + w - 2, y, z + d - 2, B.CRATE);
        set(x + (w >> 1), y + hgt - 1, z + (d >> 1), B.LANTERN);
      }
    });
  }
  lamp(add, x, z, y, post = B.LOG, light = B.LANTERN) {
    add(x, z, x, z, y, (set) => { column(set, x, y, y + 2, z, post); set(x, y + 3, z, light); });
  }
  waystone(add, x, z, y, zone, id, name) {
    this.waystones.push({ id, name, x: x + 0.5, y, z: z + 0.5, zone });
    add(x - 1, z - 1, x + 1, z + 1, y, (set) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(x + i, y - 1, z + j, B.BRICK);
      set(x, y, z, B.WAYSTONE); set(x, y + 1, z, B.WAYSTONE); set(x, y + 2, z, B.GLOW);
    });
  }
  chest(x, y, z, zone) { this.chests.push({ x: x + 0.5, y, z: z + 0.5, zone, id: x + '_' + z }); }
  // market stall: the merchant stands at (x,z) behind a counter that faces `front`
  stall(add, x, z, y, front, cloth) {
    const f = DIRS[front], l = [-f[1], f[0]];
    add(x - 3, z - 3, x + 3, z + 3, y, (set) => {
      const at = (a, b, yy, id) => set(x + f[0] * a + l[0] * b, yy, z + f[1] * a + l[1] * b, id);
      for (let b = -2; b <= 2; b++) for (let a = -1; a <= 2; a++) at(a, b, y + 3, (b + 2) % 2 ? B.WOOL_WHITE : cloth);
      for (const b of [-2, 2]) for (const a of [-1, 1]) for (let k = 0; k < 3; k++) at(a, b, y + k, B.LOG);
      at(1, -1, y, B.PLANKS); at(1, 0, y, B.PLANKS); at(1, 1, y, B.PLANKS);
      at(-1, -1, y, B.BARREL); at(-1, 0, y, B.CRATE); at(-1, 1, y, B.CRATE); at(-1, 1, y + 1, B.CRATE);
      at(0, -2, y, B.CRATE); at(0, 2, y, B.BARREL);
    });
  }
  // rest tent: open towards `open`; centre of the opening row at (x,z); returns the standing cell next to the bed
  tent(add, x, z, y, open, cloth) {
    const f = DIRS[open], l = [-f[1], f[0]];
    const cell = (t, b) => [x - f[0] * t + l[0] * b, z - f[1] * t + l[1] * b];
    add(x - 5, z - 5, x + 5, z + 5, y, (set) => {
      for (let t = 0; t <= 4; t++) for (let b = -3; b <= 3; b++) {
        const [X, Z] = cell(t, b), ab = Math.abs(b), top = ab === 3 ? 1 : ab === 2 ? 2 : 3;
        for (let k = 0; k <= 3; k++) {
          let id = B.AIR;
          if (ab === 3 ? k <= 1 : k === top) id = (t + ab) % 2 ? cloth : B.WOOL_WHITE;
          else if (t === 4 && k < top) id = cloth;
          set(X, y + k, Z, id);
        }
      }
      let c = cell(3, -2); set(c[0], y, c[1], B.BED);
      c = cell(2, -2); set(c[0], y, c[1], cloth);
      c = cell(3, 2); set(c[0], y, c[1], B.CRATE);
      c = cell(2, 0); set(c[0], y + 3, c[1], B.LANTERN);
    });
    return cell(2, -1);
  }
  // bounty board: two board columns starting at (x,z) along `axis`
  board(add, x, z, y, axis, zone) {
    const ax = axis === 'x' ? 1 : 0, az = 1 - ax;
    add(x - 1, z - 1, x + 2, z + 2, y, (set) => {
      for (let t = -1; t <= 2; t++) {
        const X = x + ax * t, Z = z + az * t, end = t === -1 || t === 2;
        set(X, y, Z, end ? B.LOG : B.BOARD); set(X, y + 1, Z, end ? B.LOG : B.BOARD); set(X, y + 2, Z, B.DARKPLANK);
      }
    });
    this.boards.push({ x: x + (ax ? 1 : 0.5), y, z: z + (az ? 1 : 0.5), zone });
  }
  stashAt(x, y, z, zone) { this.stashes.push({ x: x + 0.5, y, z: z + 0.5, zone }); }

  // ---- the walled city (replaces the old open village; every village feature lives on inside the walls)
  buildCity(s, y, add) {
    const cx = s.x, cz = s.z;
    const spot = (k, x, z, yy = y) => { this.npcSpots[k] = [cx + x + 0.5, yy, cz + z + 0.5]; };
    const at = (x, z, yy = y) => [cx + x + 0.5, yy, cz + z + 0.5];
    this.villageR = C_R;
    // ground, curtain wall, towers, gatehouses, bridges and wall stairs: one column at a time over the whole city
    add(cx - C_R, cz - C_R, cx + C_R, cz + C_R, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) cityCol(set, x - cx, z - cz, x, z, y);
    });
    // the castle keep
    const deco = keepDecor(cx, cz, y);
    add(cx - 21, cz - 21, cx + 21, cz + 21, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) keepCol(set, x - cx, z - cz, x, z, y);
      for (let k = 0; k < deco.length; k += 4) set(deco[k], deco[k + 1], deco[k + 2], deco[k + 3]);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) keepRoofCol(set, x - cx, z - cz, x, z, y);
    });
    // paths from doors to the streets
    const paths = [[-10, -36, -3, -34], [-7, -51, -3, -51], [3, -49, 6, -49], [-26, -6, -26, -3], [-45, -4, -43, -3], [-56, 3, -56, 5],
      [50, -7, 50, -3], [41, -25, 43, -3], [42, 3, 42, 12],
      [-37, 39, -18, 39], [16, 39, 17, 40], [-35, -17, -34, -4], [3, -31, 8, -29]];
    for (const p of paths) add(cx + p[0], cz + p[1], cx + p[2], cz + p[3], y, (set, x0, z0, x1, z1) => fill(set, x0, y - 1, z0, x1, y - 1, z1, B.PATH));
    // castle square south of the keep: fountain, market stalls, waystone, bounty board, treasure chest
    const fz = cz + 37;
    add(cx - 3, fz - 3, cx + 3, fz + 3, y, (set) => {
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const e = Math.max(Math.abs(i), Math.abs(j)), m = Math.abs(i) + Math.abs(j);
        if (m > 5) continue;
        set(cx + i, y - 1, fz + j, B.MARBLE);
        set(cx + i, y, fz + j, e === 3 || m === 5 ? B.MARBLE : B.WATER);
      }
      column(set, cx, y, y + 2, fz, B.MARBLE); set(cx, y + 3, fz, B.CRYS_CYAN);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(cx + i, y + 1, fz + j, B.WATER);
    });
    this.stall(add, cx + 12, cz + 31, y, 'w', B.WOOL_RED);
    this.stall(add, cx + 12, cz + 37, y, 'w', B.WOOL_BLUE);
    this.stall(add, cx + 12, cz + 43, y, 'w', B.WOOL_YELLOW);
    add(cx - 9, cz + 43, cx - 9, cz + 43, y, (set) => set(cx - 9, y, cz + 43, B.CHEST));
    this.chest(cx - 9, y, cz + 43, 0);
    this.board(add, cx - 14, cz + 38, y, 'z', 0);
    this.waystone(add, cx - 10, cz + 32, y, 0, 'village', CAMP_NAMES[0]);
    // Rift Gate court (north-east, unchanged spot)
    const [px, pz] = PORTAL_POS;
    add(px - 7, pz - 4, px + 7, pz + 4, y, (set) => {
      for (let i = -7; i <= 7; i++) for (let j = -4; j <= 4; j++) set(px + i, y - 1, pz + j, Math.abs(i) === 7 || Math.abs(j) === 4 || (i + j) % 3 === 0 ? B.OBSIDIAN : B.BRICK);
      for (let i = -3; i <= 3; i++) for (let k = 0; k <= 7; k++) set(px + i, y + k, pz, Math.abs(i) === 3 || k === 7 ? B.OBSIDIAN : B.PORTAL);
      set(px - 3, y + 8, pz, B.CRYS_PURPLE); set(px + 3, y + 8, pz, B.CRYS_PURPLE); set(px, y + 8, pz, B.CRYS_PURPLE);
      for (const [i, j] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) { column(set, px + i, y, y + 1, pz + j, B.OBSIDIAN); set(px + i, y + 2, pz + j, B.CRYS_PURPLE); }
    });
    this.portal = { x: px + 0.5, y, z: pz + 0.5 };
    // houses along the streets
    const H = (x, z, w, d, o) => this.house(add, cx + x, cz + z, w, d, y, o);
    H(7, -52, 8, 7, { door: 'w', roof: B.HAY, wall: B.COBBLE });
    H(-15, -54, 8, 7, { door: 'e', roof: B.ROOF, chimney: [1, 1] });
    H(-30, -13, 8, 7, { door: 's', roof: B.SPRUCE });
    H(-60, 6, 8, 7, { door: 'n', roof: B.ROOF });
    H(46, -14, 8, 7, { door: 's', roof: B.SPRUCE, chimney: [1, 1] });
    { // elder hall (north-west quarter)
      const ox = cx - 5, oz = cz - 9;
      this.house(add, ox - 17, oz - 31, 12, 11, y, { door: 'e', h: 6, wall: B.BRICK, roof: B.SPRUCE, floor: B.DARKPLANK, chimney: [2, 2], inside: (set) => {
        fill(set, ox - 14, y, oz - 27, ox - 12, y, oz - 25, B.DARKPLANK); set(ox - 13, y + 1, oz - 26, B.LANTERN);
        for (let j = -29; j <= -23; j += 2) { set(ox - 16, y, oz + j, B.CRATE); set(ox - 16, y + 1, oz + j, B.CRATE); }
        set(ox - 16, y, oz - 22, B.BED); set(ox - 15, y, oz - 22, B.WOOL_BLUE); set(ox - 11, y + 5, oz - 26, B.LANTERN);
      } });
      add(ox - 5, oz - 29, ox - 5, oz - 23, y, (set) => { for (const j of [-28, -24]) { set(ox - 5, y + 3, oz + j, B.WOOL_BLUE); set(ox - 5, y + 4, oz + j, B.WOOL_BLUE); } });
    }
    { // general store (south-west quarter)
      const bx = cx - 42, bz = cz + 40;
      this.house(add, bx, bz, 10, 8, y, { door: 'n', roof: B.HAY, inside: (set) => {
        for (let i = 1; i <= 8; i++) if (i !== 4 && i !== 5) { set(bx + i, y, bz + 6, i % 2 ? B.BARREL : B.CRATE); if (i % 3 === 0) set(bx + i, y + 1, bz + 6, B.CRATE); }
        fill(set, bx + 2, y, bz + 3, bx + 7, y, bz + 3, B.PLANKS); set(bx + 5, y + 3, bz + 4, B.LANTERN);
      } });
      add(bx + 2, bz - 1, bx + 8, bz - 1, y, (set) => {
        for (let i = 3; i <= 7; i++) set(bx + i, y + 3, bz - 1, i % 2 ? B.WOOL_GREEN : B.WOOL_WHITE);
        set(bx + 2, y, bz - 1, B.CRATE); set(bx + 3, y, bz - 1, B.CRATE); set(bx + 2, y + 1, bz - 1, B.CRATE); set(bx + 8, y, bz - 1, B.BARREL);
      });
    }
    { // inn (south-east, its door opens onto the square)
      const ox = cx + 13, oz = cz + 18;
      this.house(add, ox + 5, oz + 16, 13, 11, y, { door: 'w', door2: true, h: 5, roof: B.ROOF, chimney: [6, 1], inside: (set) => {
        for (const j of [18, 20, 22, 24]) { set(ox + 16, y, oz + j, B.BED); set(ox + 15, y, oz + j, B.WOOL_RED); }
        fill(set, ox + 8, y, oz + 24, ox + 10, y, oz + 24, B.PLANKS); set(ox + 7, y, oz + 25, B.BARREL); set(ox + 8, y, oz + 25, B.BARREL);
        set(ox + 11, y, oz + 17, B.MAGMA); set(ox + 10, y, oz + 17, B.BRICK); set(ox + 12, y, oz + 17, B.BRICK); set(ox + 11, y + 1, oz + 17, B.BRICK);
        set(ox + 8, y, oz + 19, B.PLANKS); set(ox + 8, y, oz + 20, B.PLANKS);
        set(ox + 9, y + 4, oz + 21, B.LANTERN); set(ox + 13, y + 4, oz + 21, B.LANTERN);
      } });
      add(ox + 4, oz + 18, ox + 4, oz + 23, y, (set) => {
        for (let j = 18; j <= 23; j++) set(ox + 4, y + 3, oz + j, j % 2 ? B.WOOL_YELLOW : B.WOOL_RED);
        set(ox + 4, y, oz + 19, B.STASH);
      });
      this.stashAt(ox + 4, y, oz + 19, 0);
      this.restSpots.push({ x: ox + 14.5, y, z: oz + 20.5, zone: 0 });
      spot('inn', 3 + 13, 24 + 18);
    }
    { // smithy: an open-fronted forge north of the east street (the old forge, mirrored to face the street)
      const ox = cx + 15, M = (j) => cz - j;
      add(ox + 12, M(13), ox + 24, M(4), y, (set) => {
        for (let i = 13; i <= 23; i++) for (let j = 5; j <= 12; j++) {
          set(ox + i, y - 1, M(j), B.COBBLE);
          const wall = i === 13 || i === 23 || j === 12;
          for (let k = 0; k < 4; k++) set(ox + i, y + k, M(j), wall ? B.BRICK : B.AIR);
        }
        fill(set, ox + 12, y + 4, M(13), ox + 24, y + 4, M(4), B.BASALT);
        for (const i of [13, 23]) column(set, ox + i, y, y + 3, M(5), B.LOG);
        set(ox + 21, y, M(10), B.MAGMA); set(ox + 21, y, M(11), B.MAGMA); set(ox + 20, y, M(11), B.BRICK); set(ox + 22, y, M(11), B.BRICK);
        column(set, ox + 21, y + 1, y + 7, M(11), B.BRICK);
        set(ox + 17, y, M(8), B.ANVIL); set(ox + 15, y, M(10), B.BARREL); set(ox + 14, y, M(11), B.CRATE); set(ox + 15, y, M(11), B.CRATE);
        set(ox + 18, y + 3, M(8), B.LANTERN);
      });
      spot('smith', 18 + 15, -3);
      spot('wingwright', 18 + 15 + 8, -3); // Aeris the Wingwright, just east of the smithy
    }
    { // stable with paddock (east quarter, south of the street)
      const ox = cx + 4, oz = cz + 6;
      add(ox + 29, oz + 6, ox + 47, oz + 27, y, (set) => {
        for (let i = 30; i <= 46; i++) {
          for (let k = 0; k < 3; k++) set(ox + i, y + k, oz + 16, B.PLANKS);
          if (i % 4 === 2) { for (let j = 10; j <= 15; j++) set(ox + i, y, oz + j, B.FENCE); column(set, ox + i, y, y + 2, oz + 10, B.LOG); }
          set(ox + i, y, oz + 27, i === 38 ? B.AIR : B.FENCE);
        }
        for (let j = 8; j <= 16; j++) for (let k = 0; k < 3; k++) { set(ox + 30, y + k, oz + j, B.PLANKS); set(ox + 46, y + k, oz + j, B.PLANKS); }
        for (const i of [30, 38, 46]) column(set, ox + i, y, y + 2, oz + 7, B.LOG);
        fill(set, ox + 29, y + 3, oz + 6, ox + 47, y + 3, oz + 17, B.HAY);
        for (let j = 17; j <= 27; j++) { set(ox + 30, y, oz + j, B.FENCE); set(ox + 46, y, oz + j, B.FENCE); }
        set(ox + 31, y, oz + 15, B.HAY); set(ox + 32, y, oz + 15, B.HAY); set(ox + 31, y + 1, oz + 15, B.HAY); set(ox + 44, y, oz + 9, B.BARREL);
        set(ox + 43, y, oz + 15, B.HAY); set(ox + 36, y + 2, oz + 15, B.LANTERN);
      });
      spot('stable', 38 + 4, 4 + 6);
    }
    { // training yard (north-east quarter)
      const ox = cx + 4, oz = cz - 20;
      add(ox + 26, oz - 22, ox + 44, oz - 6, y, (set) => {
        for (let i = 26; i <= 44; i++) { set(ox + i, y, oz - 22, B.FENCE); if (i < 37 || i > 39) set(ox + i, y, oz - 6, B.FENCE); }
        for (let j = -22; j <= -6; j++) { set(ox + 26, y, oz + j, B.FENCE); set(ox + 44, y, oz + j, B.FENCE); }
        for (const [i, j] of [[26, -22], [44, -22], [26, -6], [44, -6], [36, -6], [40, -6]]) column(set, ox + i, y, y + 1, oz + j, B.LOG);
        for (const [i, j] of [[30, -17], [35, -18], [40, -17]]) { set(ox + i, y, oz + j, B.FENCE); set(ox + i, y + 1, oz + j, B.DUMMY); }
        for (const i of [31, 39]) { set(ox + i, y, oz - 21, B.HAY); set(ox + i, y + 1, oz - 21, B.DUMMY); set(ox + i + 1, y, oz - 21, B.HAY); }
        set(ox + 43, y, oz - 12, B.CRATE); set(ox + 43, y, oz - 13, B.BARREL); set(ox + 43, y + 1, oz - 12, B.CRATE); set(ox + 27, y, oz - 9, B.ANVIL);
      });
      spot('trainer', 38 + 4, -9 - 20);
    }
    // farm: fenced field, 8 soil plots, irrigation, scarecrow. West quarter, between the Companion Grove and the west road;
    // laid out in the old field coordinates (i, j) and mapped with X = i - 6, Z = 9 - j (so its gate faces the road)
    const plotX = [-44, -41, -35, -32], plotZ = [19, 29], FX = (i) => cx + i - 6, FZ = (j) => cz + 9 - j;
    add(FX(-46), FZ(34), FX(-30), FZ(14), y, (set0) => {
      const set = (i, yy, j, id) => set0(FX(i), yy, FZ(j), id);
      for (let i = -46; i <= -30; i++) for (let j = 14; j <= 34; j++) {
        const e = i === -46 || i === -30 || j === 14 || j === 34;
        if (e) { if (!(j === 14 && i >= -39 && i <= -37)) set(i, y, j, (i === -46 || i === -30) && (j === 14 || j === 34) ? B.LOG : B.FENCE); continue; }
        for (let k = 0; k < 4; k++) set(i, y + k, j, B.AIR);
        if (j === 24) { set(i, y - 1, j, i >= -39 && i <= -37 ? B.PLANKS : B.WATER); continue; }
        set(i, y - 1, j, i >= -39 && i <= -37 ? B.PATH : B.DIRT);
      }
      for (const i of plotX) for (const j of plotZ) set(i, y - 1, j, B.SOIL);
      set(-44, y, 32, B.FENCE); set(-44, y + 1, 32, B.HAY); set(-44, y + 2, 32, B.MUSHROOM); set(-45, y + 1, 32, B.WOOL_RED); set(-43, y + 1, 32, B.WOOL_RED);
      set(-31, y, 32, B.HAY); set(-32, y, 32, B.HAY); set(-31, y, 33, B.HAY); set(-31, y + 1, 32, B.HAY);
      for (const i of [-40, -36]) column((x, yy, z, id) => set0(x, yy, z, id), FX(i), y, y + 1, FZ(14), B.LOG);
    });
    for (const j of plotZ) for (const i of plotX) this.farmPlots.push({ x: FX(i) + 0.5, y, z: FZ(j) + 0.5 });
    // windmill
    add(cx - 26, cz + 27, cx - 19, cz + 39, y, (set) => {
      for (let i = -25; i <= -21; i++) for (let j = 31; j <= 35; j++) {
        const e = i === -25 || i === -21 || j === 31 || j === 35, c = (i === -25 || i === -21) && (j === 31 || j === 35);
        set(cx + i, y - 1, cz + j, B.COBBLE);
        if (c) continue;
        for (let k = 0; k < 10; k++) set(cx + i, y + k, cz + j, e ? (k < 3 ? B.COBBLE : (k === 5 && (i === -23 || j === 33) ? B.GLASS : B.PLANKS)) : B.AIR);
        set(cx + i, y + 10, cz + j, B.ROOF);
        if (!e) set(cx + i, y + 11, cz + j, B.ROOF);
      }
      set(cx - 23, y + 12, cz + 33, B.ROOF);
      set(cx - 23, y, cz + 31, B.AIR); set(cx - 23, y + 1, cz + 31, B.AIR);
      set(cx - 20, y + 7, cz + 33, B.LOG);
      for (let t = 1; t <= 5; t++) for (const [a, b] of [[t, 0], [-t, 0], [0, t], [0, -t]]) set(cx - 20, y + 7 + a, cz + 33 + b, t === 1 ? B.LOG : B.WOOL_WHITE);
      for (let t = 2; t <= 5; t++) { set(cx - 20, y + 7 + t, cz + 34, B.WOOL_WHITE); set(cx - 20, y + 7 - t, cz + 32, B.WOOL_WHITE); set(cx - 20, y + 8, cz + 33 - t, B.WOOL_WHITE); set(cx - 20, y + 6, cz + 33 + t, B.WOOL_WHITE); }
    });
    // well (now the water trough of the Companion Grove)
    add(cx - 39, cz - 31, cx - 37, cz - 29, y, (set) => {
      for (let i = -39; i <= -37; i++) for (let j = -31; j <= -29; j++) { const c = i === -38 && j === -30; set(cx + i, y, cz + j, c ? B.WATER : B.COBBLE); if (c) set(cx + i, y - 1, cz + j, B.WATER); set(cx + i, y + 3, cz + j, B.ROOF); }
      column(set, cx - 39, y + 1, y + 2, cz - 31, B.LOG); column(set, cx - 37, y + 1, y + 2, cz - 29, B.LOG);
    });
    this.buildGrove(cx, cz, y, add);
    this.buildHeroRow(cx, cz, y, add);
    const arena = this.buildPvpArena(cx, cz, y, add);
    // street lamps and trees
    for (const [lx, lz] of [[22, -10], [10, -22], [-10, -22], [-22, -10], [-22, 10], [-10, 22], [10, 22], [22, 10],
      [3, -32], [-3, -44], [3, -58], [-3, 50], [3, 60], [32, 3], [44, -3], [56, 3], [-32, -3], [-44, 3], [-56, -3], [16, 29], [-16, 29], [16, 46], [-16, 46]]) this.lamp(add, cx + lx, cz + lz, y);
    for (const [tx, tz, th] of [[24, -50, 5], [20, -60, 6], [56, -24, 5], [-56, 30, 5], [-58, -26, 6], [-24, -54, 5], [-44, -42, 5], [34, 46, 5], [-6, -60, 5]]) {
      add(cx + tx - 3, cz + tz - 3, cx + tx + 3, cz + tz + 3, y, (set) => blobTree(set, cx + tx, y, cz + tz, B.LOG, (tx + tz) % 3 === 0 ? B.LEAVES_GOLD : B.LEAVES, th, 2));
    }
    // townsfolk, guards and the royal household
    spot('elder', -9, -33); spot('merchant0', 12, 37);
    spot('v1', -27, -4); spot('v2', -5, 45); spot('v3', 4, -45); spot('v4', -36, 12); spot('v5', 24, 27);
    spot('twinA', -5, 30); spot('twinB', 5, 30);
    const F = [y, y + 7, y + 14, y + 21];
    spot('king', 0, -12, F[3] + 1); spot('queen', -7, -6, F[2]); spot('princess', -8, 7, F[2]); spot('maid', 5, 6, F[2]);
    spot('mage', -7, -5, F[1]); spot('cook', -8, 9, F[1]); spot('captain', 0, -13, F[0]);
    spot('knight1', -3, 19); spot('knight2', 3, 19);
    spot('guardN', 4, -60); spot('guardS', -4, 60); spot('guardE', 60, 4); spot('guardW', -60, -4);
    this.spawn = [cx + 0.5, y, cz + 30.5];
    this.city = {
      cx: cx + 0.5, cz: cz + 0.5, x0: cx - C_R + 1, z0: cz - C_R + 1, x1: cx + C_R - 1, z1: cz + C_R - 1,
      gates: C_GATES.map(([dir, gx, gz]) => ({ dir, x: cx + gx * 67 + 0.5, y, z: cz + gz * 67 + 0.5 })),
      castle: { x: cx + 0.5, z: cz + 0.5, top: y + 52 },
      rooms: { hall: at(0, 0, F[0]), kitchen: at(-8, 8, F[1]), library: at(-6, -6, F[1]), barracks: at(5, -8, F[1]), chambers: at(-8, -8, F[2]), princessRoom: at(-8, 8, F[2]), throne: at(0, -4, F[3]), roof: at(0, 12, y + 28) },
      petRing: at(-33, -49), grove: at(-42, -36), arena,
    };
  }
  inCity(x, z) { return cityHas(x, z); }
  // Companion Grove: a hatchery with nests, a pond and a fenced training ring for pet companions (north-west quarter)
  buildGrove(cx, cz, y, add) {
    // meadow: flowers on the grass, a path loop
    add(cx - 62, cz - 60, cx - 24, cz - 18, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz;
        if (octD(dx, dz) > 63 || (dx >= -53 && dx <= -35 && dz >= -26)) continue;
        const r = hash2(x, z, 151);
        if (Math.abs(Math.hypot(dx + 42, dz + 36) - 9) < 0.8) set(x, y - 1, z, B.PATH);
        else if (r < 0.022) set(x, y, z, B.FLOWERS);
      }
    });
    // hatchery hut with nests and a warm brazier
    const hx = cx - 52, hz = cz - 32;
    this.house(add, hx, hz, 9, 7, y, { door: 'e', wall: B.WHITELOG, roof: B.WOOL_YELLOW, post: B.DARKPLANK, floor: B.HAY, inside: (set) => {
      for (const [i, j] of [[1, 1], [3, 1], [5, 1], [1, 5], [3, 5], [5, 5]]) { set(hx + i, y, hz + j, B.HAY); set(hx + i, y + 1, hz + j, B.EGG); }
      set(hx + 1, y, hz + 3, B.MAGMA); set(hx + 1, y + 1, hz + 3, B.BRICK);
      set(hx + 4, y + 3, hz + 3, B.LANTERN);
    } });
    add(hx + 9, hz + 1, hx + 9, hz + 5, y, (set) => { for (let j = 1; j <= 5; j++) if (j !== 3) set(hx + 9, y + 3, hz + j, j % 2 ? B.WOOL_GREEN : B.WOOL_YELLOW); });
    this.npcSpots.petkeeper = [cx - 42 + 0.5, y, cz - 29 + 0.5];
    // nests in the meadow: a ring of hay around a glowing egg
    for (const [nx, nz] of [[-28, -21], [-30, -27], [-56, -22], [-48, -40], [-36, -36]]) {
      const X = cx + nx, Z = cz + nz;
      add(X - 1, Z - 1, X + 1, Z + 1, y, (set) => {
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) set(X + i, y, Z + j, B.HAY);
        set(X, y - 1, Z, B.HAY); set(X, y, Z, B.EGG);
      });
    }
    // pond
    const px = cx - 28, pz = cz - 34;
    add(px - 4, pz - 4, px + 4, pz + 4, y, (set) => {
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j);
        if (d < 3) { set(px + i, y - 2, pz + j, B.SAND); set(px + i, y - 1, pz + j, B.WATER); } else if (d < 3.7) set(px + i, y - 1, pz + j, B.MOSSY);
      }
    });
    // training ring: round fence with an east gate, sand floor, hurdles, hay bales and a target dummy
    const rx = cx - 33, rz = cz - 49;
    add(rx - 7, rz - 7, rx + 7, rz + 7, y, (set) => {
      for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
        const d = Math.hypot(i, j);
        if (d < 6) set(rx + i, y - 1, rz + j, (i + j) % 5 === 0 ? B.GRAVEL : B.SAND);
        else if (d < 6.9 && !(i > 4 && Math.abs(j) <= 1)) set(rx + i, y, rz + j, (Math.abs(i) === 6 || Math.abs(j) === 6) && (i === 0 || j === 0) ? B.LOG : B.FENCE);
      }
      for (const j of [-2, 2]) column(set, rx + 7, y, y + 2, rz + j, B.LOG);
      set(rx + 7, y + 3, rz - 2, B.LANTERN); set(rx + 7, y + 3, rz + 2, B.LANTERN);
      for (let j = -1; j <= 1; j++) set(rx, y, rz - 3 + j, B.FENCE); // hurdle
      set(rx - 3, y, rz + 2, B.HAY); set(rx - 3, y, rz + 3, B.HAY); set(rx - 3, y + 1, rz + 3, B.HAY); set(rx + 3, y, rz + 3, B.HAY);
      set(rx - 4, y, rz - 2, B.FENCE); set(rx - 4, y + 1, rz - 2, B.DUMMY);
    });
  }
  // the city arena (the Battle Arena's gate since 2.4; heroes no longer fight each other here): an open round sand floor (radius ARENA_R) behind a low barrier, two tiers of stands, an outer wall with
  // banners and lanterns, and one gated entrance on the east side
  buildPvpArena(cx, cz, y, add) {
    const ax = cx + C_ARENA[0], az = cz + C_ARENA[1], RO = ARENA_OUT;
    add(ax - RO - 1, az - RO - 1, ax + RO + 1, az + RO + 1, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - ax, dz = z - az, d = Math.hypot(dx, dz);
        if (d >= RO + 0.5) continue;
        const gate = dx > 0 && Math.abs(dz) <= 1; // the entrance passage (east)
        for (let k = 0; k <= 7; k++) set(x, y + k, z, B.AIR);
        if (d < ARENA_R + 0.5) { // the floor: raked sand with marble rings
          const r = Math.abs(d - 4.5) < 0.5 || d < 1 || Math.abs(d - ARENA_R) < 0.5;
          set(x, y - 1, z, r ? B.MARBLE : hash2(x, z, 171) < 0.07 ? B.SANDSTONE : B.SAND);
          continue;
        }
        set(x, y - 1, z, B.BRICK);
        if (gate) { set(x, y - 1, z, B.PATH); if (d >= RO - 0.5) { set(x, y + 2, z, B.FENCE); for (let k = 3; k <= 5; k++) set(x, y + k, z, k === 5 ? B.MARBLE : B.BRICK); } continue; }
        if (d < ARENA_R + 1.5) set(x, y, z, B.BRICK); // low barrier around the floor
        else if (d < ARENA_R + 2.5) set(x, y, z, B.DARKPLANK); // first tier
        else if (d < ARENA_R + 3.5) { set(x, y, z, B.BRICK); set(x, y + 1, z, B.DARKPLANK); } // second tier
        else { // outer wall
          for (let k = 0; k <= 4; k++) set(x, y + k, z, k === 4 ? B.MARBLE : B.BRICK);
          if (((x + z) & 1) === 0) set(x, y + 5, z, B.BRICK);
        }
      }
      // banners on the inner face of the outer wall, lantern posts on top, banners and lanterns at the gate
      for (let a = 0; a < 8; a++) {
        const an = a * Math.PI / 4 + Math.PI / 8, bx = ax + Math.round(Math.cos(an) * (RO - 0.6)), bz = az + Math.round(Math.sin(an) * (RO - 0.6));
        for (let k = 2; k <= 4; k++) set(bx, y + k, bz, a & 1 ? B.WOOL_BLUE : B.WOOL_RED);
        set(bx, y + 5, bz, B.WOOL_YELLOW);
        const an2 = a * Math.PI / 4 + Math.PI / 4, lx = ax + Math.round(Math.cos(an2) * RO), lz = az + Math.round(Math.sin(an2) * RO);
        if (a !== 7) { set(lx, y + 5, lz, B.BRICK); set(lx, y + 6, lz, B.LANTERN); }
      }
      for (const s of [-2, 2]) { for (let k = 0; k <= 5; k++) set(ax + RO, y + k, az + s, k >= 2 ? (k === 5 ? B.WOOL_YELLOW : B.WOOL_RED) : B.BRICK); set(ax + RO, y + 6, az + s, B.LANTERN); }
      set(ax, y - 1, az, B.GOLD);
    });
    this.npcSpots.arenamaster = [ax + RO + 1.5, y, az - 3 + 0.5];
    return { x: ax + 0.5, y, z: az + 0.5, r: ARENA_R, gate: [ax + RO + 1.5, y, az + 0.5] };
  }
  // a small cottage built in a local frame: a runs left -> right as seen from outside the door, b runs from the
  // front wall (b = 0, door at a = da) to the back wall (b = d - 1); k is the height above the floor.
  // t: { wall, post, roof, floor, eave, win, win2, skylight, inside(S, F), outside(S, F) }
  cottage(add, x0, z0, w, d, y, door, t) {
    const L = door === 's' ? (a, b) => [x0 + a, z0 + d - 1 - b] : (a, b) => [x0 + w - 1 - a, z0 + b];
    const H = t.h || 4, da = t.da === undefined ? w >> 1 : t.da, win = t.win || B.GLASS;
    add(x0 - 2, z0 - 2, x0 + w + 1, z0 + d + 1, y, (set) => {
      const S = (a, b, k, id) => { const p = L(a, b); set(p[0], y + k, p[1], id); };
      const F = (a, b, id) => S(a, b, -1, id);
      for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) {
        F(a, b, t.floor);
        const ea = a === 0 || a === w - 1, eb = b === 0 || b === d - 1;
        for (let k = 0; k < H; k++) {
          let id = B.AIR;
          if (ea && eb) id = t.post;
          else if (ea || eb) id = k === H - 1 ? t.post : (k === 1 || (k === 2 && t.win2)) && (a + b) % 3 === 1 ? win : t.wall;
          S(a, b, k, id);
        }
      }
      for (let r = 0; 2 * r < Math.min(w, d) + 2; r++) for (let a = r - 1; a <= w - r; a++) for (let b = r - 1; b <= d - r; b++) {
        const sky = t.skylight && a >= (w >> 1) - 1 && a <= w >> 1 && b >= (d >> 1) - 1 && b <= d >> 1;
        S(a, b, H + r, sky ? B.GLASS : r === 0 && t.eave ? t.eave : t.roof);
      }
      S(da, 0, 0, B.AIR); S(da, 0, 1, B.AIR); F(da, -1, B.PATH);
      if (t.inside) t.inside(S, F);
      if (t.outside) t.outside(S, F);
    });
    const c = (a, b) => { const p = L(a, b); return [p[0] + 0.5, y, p[1] + 0.5]; };
    return { bed: c(2, d - 3), door: c(da, 0), at: c };
  }
  // Heroes' Row: eight small cottages, one per hero, along a lane south of the castle square (z +53..+55)
  buildHeroRow(cx, cz, y, add) {
    this.homes = {};
    add(cx - 29, cz + 53, cx + 29, cz + 55, y, (set, x0, z0, x1, z1) => fill(set, x0, y - 1, z0, x1, y - 1, z1, B.PATH));
    for (const [lx, lz] of [[-29, 53], [29, 53], [-19, 53], [19, 53], [-29, 55], [29, 55]]) this.lamp(add, cx + lx, cz + lz, y);
    const BED = (S, cloth) => { S(1, 4, 0, B.BED); S(1, 3, 0, cloth); };
    // the Wardrobe mirror: a tall pane of glass set into the left wall, next to the foot of the bed
    const MIRROR = (S) => { S(0, 2, 1, B.SEAGLASS); S(0, 2, 2, B.SEAGLASS); S(0, 2, 0, B.DARKPLANK); };
    const banners = (S, cloth) => { S(2, 0, 2, cloth); S(4, 0, 2, cloth); S(3, 0, 2, B.LANTERN); };
    const T = {
      leo: { wall: B.COBBLE, post: B.LOG, roof: B.DARKPLANK, eave: B.LOG, floor: B.PLANKS, cloth: B.WOOL_GREEN, inside: (S) => {
        S(6, 4, 0, B.CRATE); S(6, 4, 1, B.ORE_IRON); S(5, 4, 0, B.CRATE); S(5, 4, 1, B.ORE_COPPER); S(6, 3, 0, B.ORE_GOLD);
        S(6, 1, 0, B.ANVIL); S(1, 1, 0, B.BARREL); S(1, 1, 1, B.ORE_SILVER);
        S(3, 5, 1, B.ORE_IRON); S(4, 5, 2, B.ORE_GOLD); S(2, 5, 2, B.ORE_COPPER); // ore seams set into the back wall
        S(3, 2, 3, B.LANTERN);
      }, outside: (S) => { S(0, -1, 0, B.CRATE); S(0, -1, 1, B.ORE_IRON); S(7, -1, 0, B.STONE); S(7, -1, 1, B.ORE_COPPER); } },
      kael: { wall: B.BRICK, post: B.COBBLE, roof: B.ROOF, floor: B.DARKPLANK, cloth: B.WOOL_BLUE, inside: (S) => {
        S(6, 4, 0, B.FENCE); S(6, 4, 1, B.ANVIL); S(6, 4, 2, B.MARBLE); // armour stand
        S(6, 2, 0, B.FENCE); S(6, 2, 1, B.FENCE); S(6, 1, 0, B.CRATE);
        for (const a of [3, 4]) { S(a, 5, 1, B.WOOL_YELLOW); S(a, 5, 2, B.WOOL_BLUE); S(a, 5, 3, B.WOOL_BLUE); } // the knight's banner
        S(1, 1, 0, B.BARREL); S(3, 2, 3, B.LANTERN);
      }, outside: (S) => { S(-1, 0, 2, B.WOOL_BLUE); S(-1, 0, 1, B.WOOL_YELLOW); S(8, 0, 2, B.WOOL_BLUE); S(8, 0, 1, B.WOOL_YELLOW); } },
      rokh: { wall: B.LOG, post: B.DARKPLANK, roof: B.SPRUCE, eave: B.DARKPLANK, floor: B.PLANKS, cloth: B.WOOL_YELLOW, inside: (S, F) => {
        for (let a = 2; a <= 4; a++) for (let b = 2; b <= 3; b++) F(a, b, (a + b) % 2 ? B.WOOL_WHITE : B.HAY); // pelt rug
        S(3, 5, 2, B.BONE); S(2, 5, 3, B.BONE); S(4, 5, 3, B.BONE); // antlers over the hearth wall
        S(6, 4, 0, B.FENCE); S(6, 4, 1, B.DUMMY); S(6, 2, 0, B.BARREL); S(6, 2, 1, B.FENCE); S(6, 1, 0, B.CRATE);
        S(1, 1, 0, B.HAY); S(1, 1, 1, B.WOOL_WHITE); S(3, 2, 3, B.LANTERN);
      }, outside: (S) => { S(0, -1, 0, B.FENCE); S(0, -1, 1, B.WOOL_WHITE); S(7, -1, 0, B.HAY); } },
      ignis: { wall: B.DARKPLANK, post: B.BRICK, roof: B.BASALT, floor: B.COBBLE, cloth: B.WOOL_RED, inside: (S) => {
        S(6, 4, 0, B.MAGMA); S(5, 4, 0, B.BRICK); S(6, 3, 0, B.BRICK); for (let k = 1; k <= 9; k++) S(6, 4, k, B.BRICK); // forge + chimney
        S(6, 2, 0, B.ANVIL);
        S(6, 1, 0, B.BARREL); S(6, 1, 1, B.BARREL); S(5, 1, 0, B.BARREL); S(1, 1, 0, B.BARREL); S(1, 1, 1, B.WOOL_RED); // bomb barrels
        S(3, 2, 3, B.LANTERN);
      }, outside: (S) => { S(7, -1, 0, B.BARREL); S(0, -1, 0, B.CRATE); } },
      luna: { wall: B.WHITELOG, post: B.MARBLE, roof: B.WOOL_BLUE, eave: B.MARBLE, floor: B.MARBLE, cloth: B.WOOL_WHITE, win2: 1, skylight: 1, inside: (S) => {
        S(6, 4, 0, B.WOOL_WHITE); S(6, 4, 1, B.WOOL_WHITE); S(5, 4, 0, B.WOOL_WHITE); S(6, 3, 0, B.WOOL_WHITE); // a heap of feathers
        S(6, 1, 0, B.HAY); S(6, 1, 1, B.FLOWERS); S(1, 1, 0, B.CRATE); S(1, 1, 1, B.FLOWERS);
        S(5, 2, 3, B.LANTERN);
      }, outside: (S) => { S(0, -1, 0, B.FLOWERS); S(7, -1, 0, B.FLOWERS); } },
      nerissa: { wall: B.MARBLE, post: B.CORAL_PINK, roof: B.CORAL_PINK, eave: B.CORAL_ORANGE, floor: B.SANDSTONE, cloth: B.WOOL_BLUE, inside: (S, F) => {
        for (const [a, b] of [[4, 3], [5, 3], [4, 4], [5, 4], [6, 3]]) { S(a, b, -2, B.SAND); F(a, b, B.WATER); } // little pool
        S(6, 4, 0, B.CORAL_ORANGE); S(6, 4, 1, B.CORAL_PINK); S(6, 1, 0, B.CRYS_CYAN); S(1, 1, 0, B.CRATE);
        S(3, 2, 3, B.LANTERN);
      }, outside: (S) => { S(0, -1, 0, B.CORAL_PINK); S(7, -1, 0, B.CORAL_ORANGE); } },
      zia: { wall: B.PLANKS, post: B.DARKPLANK, roof: B.WOOL_PURPLE, eave: B.DARKPLANK, floor: B.DARKPLANK, cloth: B.WOOL_PURPLE, inside: (S) => {
        for (let b = 1; b <= 4; b++) for (let k = 0; k <= 2; k++) if (!(b === 1 && k === 0)) S(6, b, k, B.BOOKSHELF);
        for (const a of [4, 5]) for (let k = 0; k <= 1; k++) S(a, 4, k, B.BOOKSHELF);
        S(6, 1, 0, B.CRYS_CYAN); S(1, 1, 0, B.CRYS_PINK); S(3, 2, 3, B.CRYS_PURPLE); S(4, 4, 2, B.CRYS_CYAN);
      }, outside: (S) => { S(0, -1, 0, B.CRYS_PURPLE); S(7, -1, 0, B.CRYS_CYAN); } },
      yuki: { wall: B.WHITELOG, post: B.DARKPLANK, roof: B.SNOW, eave: B.DARKPLANK, floor: B.HAY, cloth: B.WOOL_RED, inside: (S) => {
        S(6, 4, 0, B.FENCE); S(6, 4, 1, B.DUMMY); S(6, 2, 0, B.FENCE); S(6, 2, 1, B.FENCE); S(6, 1, 0, B.CRATE);
        S(1, 1, 0, B.WOOL_WHITE); S(3, 2, 3, B.LANTERN);
      }, outside: (S, F) => {
        for (let b = -1; b <= 6; b++) { F(-1, b, B.SNOW); F(8, b, B.SNOW); }
        S(-1, 5, 0, B.SNOWLEAF); S(8, 5, 0, B.ICE); S(-1, 4, 0, B.SNOW);
      } },
    };
    const lots = [[-28, 47, 's'], [-17, 47, 's'], [10, 47, 's'], [21, 47, 's'], [-26, 56, 'n'], [-15, 56, 'n'], [8, 56, 'n'], [19, 56, 'n']];
    HERO_ORDER.forEach((k, i) => {
      const [lx, lz, door] = lots[i], t = T[k], inside = t.inside;
      t.inside = (S, F) => { BED(S, t.cloth); banners(S, t.cloth); inside(S, F); MIRROR(S); };
      const h = this.cottage(add, cx + lx, cz + lz, 8, 6, y, door, t);
      const nm = HEROES[k].name;
      this.homes[k] = { bed: h.bed, door: h.door, mirror: h.at(1, 2), name: nm + (nm.endsWith('s') ? "' " : "'s ") + 'Cottage', x: h.at(3.5, 2.5)[0], z: h.at(3.5, 2.5)[2] };
    });
  }
  // the princess's cell: a crack behind the second Deep Caves lair leads to a barred cell (lairs[9][1])
  buildCell(add) {
    const [lx, lz, , f] = CROOM.lairB, y = f + 1, x0 = lx + 12, zc = lz + 1;
    add(x0, zc - 5, x0 + 18, zc + 5, y, (set) => {
      // the crack: one block wide, webbed, then a low passage
      for (let x = x0; x <= x0 + 8; x++) {
        const w = x < x0 + 4 ? 0 : 1;
        for (let dz = -w; dz <= 0; dz++) { set(x, y - 1, zc + dz, B.GRAVEL); for (let k = 0; k <= (x < x0 + 4 ? 1 : 2); k++) set(x, y + k, zc + dz, B.AIR); }
      }
      set(x0 + 1, y, zc, B.WEB); set(x0 + 1, y + 1, zc, B.WEB); set(x0 + 5, y + 2, zc - 1, B.WEB);
      set(x0 + 7, y + 2, zc, B.LANTERN);
      // the cell: 7 x 9, bars across the front with the door hanging open
      const c0 = x0 + 10, c1 = x0 + 16;
      for (let x = x0 + 9; x <= c1; x++) for (let dz = -4; dz <= 4; dz++) {
        set(x, y - 1, zc + dz, x === x0 + 9 ? B.COBBLE : B.DEEPSTONE);
        for (let k = 0; k <= 4; k++) set(x, y + k, zc + dz, x === x0 + 9 ? (k < 4 ? B.FENCE : B.COBBLE) : B.AIR);
      }
      set(x0 + 9, y, zc, B.AIR); set(x0 + 9, y + 1, zc, B.AIR); set(x0 + 9, y, zc - 1, B.AIR); set(x0 + 9, y + 1, zc - 1, B.AIR);
      set(c1, y, zc - 3, B.HAY); set(c1, y, zc - 2, B.HAY); set(c1 - 1, y, zc - 3, B.WOOL_RED);
      set(c1, y, zc + 3, B.CRATE); set(c0, y, zc + 4, B.BARREL);
      set(c0 + 3, y + 4, zc, B.LANTERN); set(c0 + 1, y + 4, zc - 3, B.LANTERN); set(c1 - 1, y + 4, zc + 3, B.LANTERN); set(c0, y + 4, zc - 4, B.WEB); set(c1, y + 4, zc + 4, B.WEB);
      set(c1, y, zc + 1, B.WHITELOG); set(c1, y + 1, zc + 1, B.GLOWSHROOM);
    });
    this.npcSpots.princessCell = [x0 + 13 + 0.5, y, zc + 1 + 0.5];
  }

  // ---- towns: every camp of zones 1..9 is a small walled village with an inn (monster-free; see world.towns)
  buildCamp(s, y, add) {
    const { x: cx, z: cz, zone } = s, cave = zone === 9;
    const floors = [0, B.PATH, B.SANDSTONE, B.PLANKS, B.COBBLE, B.DARKPLANK, B.MARBLE, B.BRICK, B.OBSIDIAN, B.COBBLE];
    const rims = [0, B.MOSSY, B.CLAY_ORANGE, B.BRICK, B.BRICK, B.PACKED_ICE, B.CRYS_CYAN, B.BASALT, B.VOID, B.BRICK];
    const cloths = [0, B.WOOL_GREEN, B.WOOL_RED, B.WOOL_BLUE, B.WOOL_WHITE, B.WOOL_BLUE, B.WOOL_PURPLE, B.WOOL_YELLOW, B.WOOL_PURPLE, B.WOOL_YELLOW];
    const posts = [0, B.LOG, B.LOG, B.LOG, B.LOG, B.LOG, B.WHITELOG, B.BASALT, B.DEADWOOD, B.LOG];
    const lights = [0, B.LANTERN, B.LANTERN, B.LANTERN, B.LANTERN, B.LANTERN, B.CRYS_PINK, B.MAGMA, B.CRYS_PURPLE, B.LANTERN];
    // house palette per zone: wall, roof, post, floor, eave
    const PAL = [null,
      [B.PLANKS, B.LEAVES_DARK, B.LOG, B.PLANKS, B.LOG], [B.SANDSTONE, B.CLAY_ORANGE, B.CLAY_RED, B.PLANKS, B.SANDSTONE],
      [B.WHITELOG, B.WOOL_BLUE, B.LOG, B.PLANKS, B.PLANKS], [B.COBBLE, B.SPRUCE, B.LOG, B.PLANKS, B.DARKPLANK],
      [B.DARKPLANK, B.SNOW, B.LOG, B.PLANKS, B.DARKPLANK], [B.MARBLE, B.CRYS_PURPLE, B.WHITELOG, B.MARBLE, B.MARBLE],
      [B.BRICK, B.BASALT, B.OBSIDIAN, B.DARKPLANK, B.BASALT], [B.DARKPLANK, B.VOID, B.DEADWOOD, B.DARKPLANK, B.OBSIDIAN],
      [B.COBBLE, B.DARKPLANK, B.LOG, B.PLANKS, B.DARKPLANK]][zone];
    // palisade: body, cap
    const WALL = [null, [B.LOG, B.LOG], [B.SANDSTONE, B.CLAY_ORANGE], [B.LOG, B.PLANKS], [B.COBBLE, B.BRICK], [B.LOG, B.SNOW],
      [B.MARBLE, B.CRYS_CYAN], [B.BASALT, B.BRICK], [B.OBSIDIAN, B.VOID], [B.BRICK, B.COBBLE]][zone];
    const gateAt = (x, z) => { // roads (and cave tunnels) pass through the ring here
      const c = this.colCache(x >> 4, z >> 4), i = (x & 15) + (z & 15) * 16;
      return cave ? !!(c.ck && (c.ck[i] & (CK_PATH | CK_SIDE))) : c.rd[i] < 27;
    };
    const R0 = TOWN_R - 0.5, R1 = TOWN_R + 0.5, ring = (x, z) => { const d = Math.hypot(x - cx, z - cz); return d >= R0 && d < R1; };
    const wallH = cave ? 2 : 3;
    add(cx - TOWN_R - 1, cz - TOWN_R - 1, cx + TOWN_R + 1, cz + TOWN_R + 1, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 10.4) { set(x, y - 1, z, d > 9.6 || (d < 3.4 && d > 2.2) ? rims[zone] : floors[zone]); continue; }
        if (d < R0 - 1 && d >= R0 - 2.2 && !this.colCache(x >> 4, z >> 4).road[(x & 15) + (z & 15) * 16]) { set(x, y - 1, z, cave ? B.COBBLE : B.PATH); continue; } // lane inside the wall
        if (!ring(x, z) || gateAt(x, z)) continue;
        let post = false;
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) if (ring(x + i, z + j) && gateAt(x + i, z + j)) post = true;
        set(x, y - 1, z, WALL[0]);
        for (let k = 0; k < wallH; k++) set(x, y + k, z, post ? posts[zone] : WALL[0]);
        if (post) { set(x, y + wallH, z, posts[zone]); set(x, y + wallH + 1, z, lights[zone]); }
        else if (((x + z) & 1) === 0) set(x, y + wallH, z, WALL[1]);
      }
    });
    add(cx - 10, cz - 12, cx + 10, cz + 12, y, (set) => {
      // campfire with log seats
      set(cx, y, cz, B.MAGMA); set(cx, y - 1, cz, B.COBBLE);
      for (const [i, j] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) set(cx + i, y, cz + j, posts[zone]);
      set(cx - 9, y, cz + 5, B.CHEST);
      set(cx - 6, y, cz + 7, B.STASH);
      // zone flavour in the south-west corner
      const ex = cx - 9, ez = cz + 10;
      switch (zone) {
        case 1: fill(set, ex - 1, y, ez, ex + 1, y, ez, B.LOG); fill(set, ex - 1, y + 1, ez, ex, y + 1, ez, B.LOG); set(ex + 3, y, ez, B.BLOOM); break;
        case 2: palmTree(set, ex, y, ez, 6); set(ex + 2, y, ez, B.BARREL); set(ex + 3, y, ez, B.CRATE); break;
        case 3: fill(set, ex - 1, y, ez - 1, ex + 2, y, ez, B.PLANKS); fill(set, ex, y, ez - 1, ex + 1, y, ez - 1, B.AIR); set(ex + 3, y, ez - 1, B.BARREL); column(set, ex + 1, y + 1, y + 3, ez, B.LOG); set(ex, y + 3, ez, B.WOOL_WHITE); set(ex, y + 2, ez, B.WOOL_WHITE); break;
        case 4: fill(set, ex - 1, y, ez - 1, ex + 2, y + 2, ez + 1, B.LOG); fill(set, ex - 1, y + 3, ez - 1, ex + 2, y + 3, ez + 1, B.SPRUCE); fill(set, ex, y, ez - 1, ex + 1, y + 1, ez, B.AIR); set(ex, y + 2, ez, B.LANTERN); break;
        case 5: for (let i = -2; i <= 2; i++) for (let j = -2; j <= 1; j++) for (let k = 0; k <= 2; k++) { const m = Math.max(Math.abs(i), Math.abs(j + 0.5)); if (m + k * 0.9 < 2.9 && (m + k * 0.9 > 1.7)) set(ex + i, y + k, ez + j, B.SNOW); } set(ex, y, ez - 2, B.AIR); set(ex, y + 1, ez - 2, B.AIR); break;
        case 6: column(set, ex, y, y + 4, ez, B.CRYS_PINK); column(set, ex + 1, y, y + 2, ez, B.CRYS_CYAN); column(set, ex, y, y + 1, ez - 1, B.CRYS_PURPLE); set(ex + 3, y, ez, B.CRATE); break;
        case 7: set(ex, y, ez, B.ANVIL); set(ex + 2, y, ez, B.MAGMA); set(ex + 2, y + 1, ez, B.BRICK); set(ex + 3, y, ez, B.BRICK); set(ex + 1, y, ez + 1, B.BARREL); break;
        case 9: set(ex, y, ez, B.CRATE); set(ex, y + 1, ez, B.LANTERN); set(ex + 1, y, ez, B.ORE_GOLD); set(ex + 2, y, ez, B.ORE_SILVER); set(ex + 2, y, ez + 1, B.ANVIL); set(ex - 1, y, ez, B.BARREL); break;
        default: column(set, ex - 1, y, y + 4, ez, B.OBSIDIAN); column(set, ex + 2, y, y + 4, ez, B.OBSIDIAN); fill(set, ex - 1, y + 5, ez, ex + 2, y + 5, ez, B.VOID); set(ex, y + 5, ez, B.CRYS_PURPLE); set(ex + 1, y + 4, ez, B.CRYS_PURPLE);
      }
    });
    this.chest(cx - 9, y, cz + 5, zone);
    this.stashAt(cx - 6, y, cz + 7, zone);
    this.stall(add, cx + 8, cz - 9, y, 's', cloths[zone] === B.WOOL_RED ? B.WOOL_YELLOW : B.WOOL_RED);
    this.waystone(add, cx + 7, cz + 7, y, zone, 'camp' + zone, CAMP_NAMES[zone]);
    this.board(add, cx + 4, cz + 12, y, 'x', zone);
    this.npcSpots['keeper' + zone] = [cx - 4.5, y, cz + 4.5];
    this.npcSpots['merchant' + zone] = [cx + 8.5, y, cz - 8.5];
    // houses (kept off the four axis streets and the diagonals)
    const [wall, roof, post, floor, eave] = PAL, ho = { wall, roof, post, floor };
    const houses = [[15, -10, 7, 6, 'w'], [5, -21, 6, 6, 'w'], [15, 5, 7, 6, 'w'], [5, 16, 6, 6, 'w'], [-21, 5, 7, 6, 'e'], [-10, 16, 6, 6, 'e']];
    houses.forEach(([hx, hz, w, d, door], n) => this.house(add, cx + hx, cz + hz, w, d, y, { ...ho, door, h: 4, chimney: n % 3 === 0 && !cave ? [1, 1] : null }));
    add(cx - 22, cz - 22, cx + 22, cz + 22, y, (set) => { // a cloth awning over each door
      for (const [hx, hz, w, d, door] of houses) {
        const X = cx + hx, Z = cz + hz, dx = door === 'e' ? X + w : X - 1, dz = Z + (d >> 1);
        set(dx, y + 2, dz, cloths[zone]); set(dx, y + 2, dz - 1, eave); set(dx, y + 2, dz + 1, eave);
      }
    });
    // the inn (north-west): beds along the back wall, a counter with the innkeeper, a hearth and tables
    const ix = cx - 18, iz = cz - 16; // 10 x 8, door (double) on the south side at x = ix + 5, ix + 6
    this.house(add, ix, iz, 10, 8, y, { ...ho, door: 's', door2: true, h: 5, chimney: cave ? null : [0, 5], inside: (set) => {
      for (const bx of [1, 3, 5]) { set(ix + bx, y, iz + 1, B.BED); set(ix + bx, y, iz + 2, cloths[zone]); }
      fill(set, ix + 7, y, iz + 2, ix + 7, y, iz + 4, B.PLANKS); set(ix + 8, y, iz + 1, B.BARREL); set(ix + 7, y, iz + 1, B.BARREL); set(ix + 8, y + 1, iz + 1, B.CRATE);
      set(ix + 1, y, iz + 5, B.MAGMA); set(ix + 1, y, iz + 4, B.BRICK); set(ix + 1, y, iz + 6, B.BRICK); set(ix + 1, y + 1, iz + 5, B.BRICK);
      set(ix + 3, y, iz + 5, B.PLANKS); set(ix + 3, y + 1, iz + 5, B.LANTERN);
      set(ix + 3, y + 4, iz + 2, B.LANTERN); set(ix + 7, y + 4, iz + 5, B.LANTERN);
    } });
    add(ix + 3, iz + 8, ix + 8, iz + 9, y, (set) => { // sign and lanterns over the door
      set(ix + 5, y + 3, iz + 8, cloths[zone]); set(ix + 6, y + 3, iz + 8, cloths[zone]); set(ix + 4, y + 3, iz + 8, B.LANTERN); set(ix + 7, y + 3, iz + 8, B.LANTERN);
      set(ix + 5, y - 1, iz + 9, B.PATH); set(ix + 6, y - 1, iz + 9, B.PATH);
    });
    this.npcSpots['inn' + zone] = [ix + 8.5, y, iz + 3.5];
    const bed = [ix + 2.5, y, iz + 1.5];
    this.restSpots.push({ x: bed[0], y, z: bed[2], zone, inn: zone });
    // lamps: around the plaza, then along the inner lane (skipping the streets and houses)
    const L = [[-4, -13], [13, 4], [-13, 4], [12, -4]];
    const cand = [];
    for (let a = 0; a < 16; a++) { const an = (a + 0.5) * Math.PI / 8; cand.push([Math.round(Math.cos(an) * 22.5), Math.round(Math.sin(an) * 22.5)]); }
    if (cave) for (let a = 0; a < 8; a++) { const an = (a + 0.5) * Math.PI / 4; cand.push([Math.round(Math.cos(an) * 15), Math.round(Math.sin(an) * 15)]); }
    const busy = (x, z) => Math.abs(x) <= 4 || Math.abs(z) <= 4 || Math.abs(Math.abs(x) - Math.abs(z)) <= 3 ||
      houses.some(([hx, hz, w, d]) => x >= hx - 2 && x <= hx + w + 1 && z >= hz - 2 && z <= hz + d + 1) || (x >= -20 && x <= -7 && z >= -18 && z <= -6);
    for (const p of cand) if (!busy(p[0], p[1]) && !L.some((q) => Math.abs(q[0] - p[0]) + Math.abs(q[1] - p[1]) < 5)) L.push(p);
    for (const [lx, lz] of L) this.lamp(add, cx + lx, cz + lz, y, posts[zone], lights[zone]);
    if (cave) { // lanterns hanging on chains from the cavern roof over the plaza and the streets
      const hang = [];
      for (let a = 0; a < 8; a++) { const an = a * Math.PI / 4 + 0.2; hang.push([Math.round(Math.cos(an) * 7), Math.round(Math.sin(an) * 7)]); }
      for (let a = 0; a < 4; a++) for (const r of [14, 20]) { const an = a * Math.PI / 2; hang.push([Math.round(Math.cos(an) * r) + (a & 1 ? 2 : 0), Math.round(Math.sin(an) * r) + (a & 1 ? 0 : 2)]); }
      for (const [hx, hz] of hang) {
        const X = cx + hx, Z = cz + hz;
        add(X, Z, X, Z, y, (set) => {
          const c = this.colCache(X >> 4, Z >> 4), cc = c.cc ? c.cc[(X & 15) + (Z & 15) * 16] : 0;
          if (!cc || cc < y + 5) return;
          const ly = Math.max(y + 4, cc - 3);
          for (let k = ly + 1; k <= cc; k++) set(X, k, Z, B.FENCE);
          set(X, ly, Z, B.LANTERN);
        });
      }
    }
    (this.towns || (this.towns = {}))[zone] = {
      x: cx + 0.5, z: cz + 0.5, y, r: TOWN_R + 2, name: CAMP_NAMES[zone], innName: INN_NAMES[zone],
      inn: this.npcSpots['inn' + zone], bed, door: [ix + 5.5, y, iz + 7.5],
    };
  }

  buildOutpost(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const floors = [0, B.MOSSY, B.SANDSTONE, B.PLANKS, B.COBBLE, B.DARKPLANK, B.MARBLE, B.BASALT];
    const posts = [0, B.LOG, B.LOG, B.LOG, B.LOG, B.LOG, B.WHITELOG, B.BASALT];
    const roofs = [0, B.LEAVES_DARK, B.WOOL_RED, B.WOOL_BLUE, B.SPRUCE, B.SNOW, B.CRYS_PURPLE, B.BRICK];
    const cloths = [0, B.WOOL_GREEN, B.WOOL_YELLOW, B.WOOL_BLUE, B.WOOL_WHITE, B.WOOL_BLUE, B.WOOL_PURPLE, B.WOOL_RED];
    const lights = [0, B.LANTERN, B.LANTERN, B.LANTERN, B.LANTERN, B.LANTERN, B.CRYS_CYAN, B.MAGMA];
    const R = s.r;
    add(cx - R - 4, cz - R - 4, cx + R + 4, cz + R + 4, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d < 10.6) { set(x, y - 1, z, d > 9.4 ? B.BRICK : floors[zone]); continue; }
        if (zone === 2 && d < R - 0.4) { // Sunwell Oasis: a spring-fed pool wraps the west and north sides
          const wet = d > 12.2 && d < 16.6 && !(Math.abs(dx) < 4 && dz > 0) && !(Math.abs(dz) < 4 && dx > 0) && (dx < 3 || dz < -3);
          if (wet) { set(x, y - 1, z, B.WATER); set(x, y - 2, z, B.WATER); set(x, y - 3, z, B.SAND); } else set(x, y - 1, z, B.GRASS);
        }
      }
      if (zone === 2) for (const [i, j, t] of [[-11, -5, 6], [-4, -11, 7], [-17, 4, 6], [6, -17, 7], [-17, -6, 5], [12, 13, 6], [-12, 13, 7]]) {
        palmTree(set, cx + i, y, cz + j, t); if (Math.hypot(i + 1, j + 1) < 17.5) set(cx + i + 1, y, cz + j + 1, B.BLOOM);
      }
      // watchtower (north-east)
      for (const [i, j] of [[4, -7], [7, -7], [4, -4], [7, -4]]) column(set, cx + i, y, y + 8, cz + j, posts[zone]);
      fill(set, cx + 3, y + 5, cz - 8, cx + 8, y + 5, cz - 3, B.PLANKS);
      for (let i = 3; i <= 8; i++) for (let j = -8; j <= -3; j++) if (i === 3 || i === 8 || j === -8 || j === -3) set(cx + i, y + 6, cz + j, B.FENCE);
      fill(set, cx + 3, y + 9, cz - 8, cx + 8, y + 9, cz - 3, roofs[zone]); fill(set, cx + 4, y + 10, cz - 7, cx + 7, y + 10, cz - 4, roofs[zone]);
      set(cx + 5, y + 8, cz - 6, lights[zone]);
      // campfire, bedroll under a lean-to (south-west)
      set(cx - 4, y, cz + 4, B.MAGMA); set(cx - 4, y - 1, cz + 4, B.COBBLE);
      set(cx - 7, y, cz + 6, B.BED); set(cx - 7, y, cz + 5, cloths[zone]);
      column(set, cx - 8, y, y + 1, cz + 4, posts[zone]); column(set, cx - 8, y, y + 1, cz + 7, posts[zone]);
      fill(set, cx - 8, y + 2, cz + 4, cx - 6, y + 2, cz + 7, cloths[zone]);
      set(cx - 3, y, cz + 7, posts[zone]);
      // supplies and banner (north-west)
      set(cx - 6, y, cz - 6, B.CRATE); set(cx - 7, y, cz - 5, B.BARREL); set(cx - 6, y + 1, cz - 6, B.CRATE); set(cx - 5, y, cz - 7, B.CRATE);
      column(set, cx - 7, y, y + 5, cz - 7, posts[zone]); set(cx - 6, y + 5, cz - 7, cloths[zone]); set(cx - 6, y + 4, cz - 7, cloths[zone]); set(cx - 5, y + 5, cz - 7, cloths[zone]);
      if (zone === 1) { blobTree(set, cx - 3, y, cz - 8, B.LOG, B.LEAVES_DARK, 9, 3); }
      if (zone === 3) { fill(set, cx - 9, y, cz + 9, cx - 8, y, cz + 9, B.PLANKS); set(cx + 8, y, cz + 3, B.BARREL); }
    });
    this.waystone(add, cx + 5, cz + 5, y, zone, 'post' + zone, POST_NAMES[zone]);
    this.lamp(add, cx + 3, cz + 8, y, posts[zone], lights[zone]);
    this.lamp(add, cx - 8, cz - 3, y, posts[zone], lights[zone]);
    this.restSpots.push({ x: cx - 5.5, y, z: cz + 6.5, zone, post: zone }); // an outpost bedroll (not a town inn)
    this.npcSpots['scout' + zone] = [cx - 3.5, y, cz - 3.5];
  }

  // ---- v3: boss arenas. Every map has its own place and ritual objects (nodes).
  buildArena(s, y, add0) {
    const { x: cx, z: cz, zone } = s, [name, kind, , clear] = ARENAS[zone];
    // rim decorations never block a road: the first three layers above a road column stay open
    const add = (x0, z0, x1, z1, yy, fn) => add0(x0, z0, x1, z1, yy, (set, a, b, c, d) => fn((x, yv, z, id, soft) => {
      if (id && yv >= y && yv < y + 3 && Math.hypot(x - cx, z - cz) > 13 && this.colCache(x >> 4, z >> 4).road[(x & 15) + (z & 15) * 16]) return;
      set(x, yv, z, id, soft);
    }, a, b, c, d));
    const nodes = [];
    let fy = y, spawn = null;
    const node = (x, yy, z, on, off) => { const n = { x, y: yy, z }; if (on) { n.on = on; n.off = off; } nodes.push(n); };
    const disc = (set, x0, z0, x1, z1, R, fn) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const d = Math.hypot(x - cx, z - cz); if (d < R) fn(x, z, d); }
    };
    switch (zone) {
      case 0: { // Slime Hollow: a muddy dell with a pond and the Old Bell
        const bx = cx - 7, bz = cz + 7, px = cx + 7, pz = cz - 6;
        node(bx, y + 2, bz);
        add(cx - 18, cz - 18, cx + 18, cz + 18, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 17.2, (x, z, d) => {
            const n = hash2(x, z, 120), pd = Math.hypot(x - px, z - pz);
            set(x, y - 1, z, d > 15.8 ? B.MOSSGRASS : n < 0.55 ? B.MUD : n < 0.8 ? B.MOSSGRASS : B.DIRT);
            if (pd < 4.3) { set(x, y - 1, z, B.WATER); set(x, y - 2, z, B.MUD); } else if (pd < 5.4 && n < 0.3) set(x, y, z, B.LEAVES);
          });
          column(set, bx - 1, y, y + 2, bz, B.LOG); column(set, bx + 1, y, y + 2, bz, B.LOG);
          for (let i = -1; i <= 1; i++) set(bx + i, y + 3, bz, B.DARKPLANK);
          set(bx, y + 2, bz, B.BELL);
          ringPts(7, 15.6, 0.5).forEach(([i, j], a) => { if (Math.abs(i) < 4 || Math.abs(j) < 4 || Math.abs(Math.abs(i) - Math.abs(j)) < 4) return; set(cx + i, y, cz + j, B.MOSSY); if (a % 2) set(cx + i, y + 1, cz + j, B.MOSSY); set(cx + i + 1, y, cz + j, a % 3 ? B.MOSSY : B.BLOOM); });
          for (let t = 0; t < 4; t++) set(cx - 10 + t, y, cz - 9, B.LOG);
          set(cx + 3, y, cz + 11, B.MUSHROOM); set(cx - 12, y, cz - 2, B.BLOOM); set(px, y - 1, pz, B.LEAVES);
        });
        break;
      }
      case 1: { // Heart Grove: a ring of giant trees, roots everywhere, three Corrupted Roots
        const roots = [[0, -9], [8, 5], [-8, 5]], trees = ringPts(8, 17.5);
        roots.forEach(([i, j]) => node(cx + i, y, cz + j));
        add(cx - 24, cz - 24, cx + 24, cz + 24, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 20.5, (x, z) => set(x, y - 1, z, hash2(x, z, 121) < 0.3 ? B.GRASS : B.MOSSGRASS));
          trees.forEach(([i, j], a) => {
            const L = 8 + (a % 3) * 2, th = 12 + (a % 3), tx = cx + i, tz = cz + j;
            for (let t = 0; t <= L; t++) {
              const X = Math.round(cx + i * (1 - t / 17.5) + Math.sin(t * 0.9 + a) * 1.2), Z = Math.round(cz + j * (1 - t / 17.5) + Math.cos(t * 0.8 + a) * 1.2);
              set(X, y - 1, Z, B.LOG); if (t < 3) set(X, y, Z, B.LOG);
            }
            for (let k = -1; k < th; k++) { set(tx, y + k, tz, B.LOG); if (k < th - 3) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(tx + p, y + k, tz + q, B.LOG); }
            for (let k = -3; k <= 3; k++) {
              const R = 5.6 * Math.sqrt(Math.max(0, 1 - (k * k) / 12));
              for (let p = -6; p <= 6; p++) for (let q = -6; q <= 6; q++) if (Math.hypot(p, q) < R) set(tx + p, y + th + k, tz + q, hash2(tx + p, tz + q, k + 60) < 0.3 ? B.LEAVES_DARK : B.LEAVES, true);
            }
            set(tx - Math.sign(i), y + 3, tz - Math.sign(j), B.LANTERN, true);
          });
          for (const [i, j] of roots) set(cx + i, y - 1, cz + j, B.SIGIL);
          set(cx, y - 1, cz, B.RUNE_EARTH);
        });
        break;
      }
      case 2: { // Sunken Colosseum: a stepped pit with four Sun Braziers
        fy = y - 4;
        const br = [[8, 8], [-8, 8], [8, -8], [-8, -8]];
        br.forEach(([i, j]) => node(cx + i, fy + 1, cz + j, B.BRAZIER_ON, B.BRAZIER_OFF));
        add(cx - 22, cz - 22, cx + 22, cz + 22, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 21.6, (x, z, d) => {
            const L = d < 14.5 ? 4 : d < 16 ? 3 : d < 17.5 ? 2 : d < 19 ? 1 : 0;
            for (let k = 0; k < L; k++) set(x, y - 1 - k, z, B.AIR);
            set(x, y - 1 - L, z, L === 4 ? (Math.abs(d - 9) < 0.6 || d < 1.5 ? B.CLAY_RED : B.SAND) : (L === 0 ? B.SANDSTONE : ((x + z) & 1 ? B.SANDSTONE : B.CLAY_ORANGE)));
            set(x, y - 2 - L, z, B.SANDSTONE);
          });
          ringPts(12, 20.3, 0.26).forEach(([i, j], a) => { const hh = 3 + (a * 5 % 4); column(set, cx + i, y, y + hh - 1, cz + j, B.SANDSTONE); set(cx + i, y + hh, cz + j, a % 3 ? B.CLAY_RED : B.GOLD); });
          for (const [i, j] of br) { set(cx + i, fy, cz + j, B.SANDSTONE); set(cx + i, fy + 1, cz + j, B.BRAZIER_OFF); }
        });
        break;
      }
      case 3: { // Shipwreck Cove: a galleon broken in two on a sandbar, the Ship's Bell on its deck
        const hz = cz - 8;
        node(cx + 1, y + 3, hz); spawn = [cx + 0.5, y, cz + 4.5];
        add(cx - 20, cz - 20, cx + 20, cz + 20, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 19.6, (x, z, d) => {
            const wet = d > 16.6 && Math.abs(x - cx) > 3 && Math.abs(z - cz) > 3 && Math.abs(Math.abs(x - cx) - Math.abs(z - cz)) > 4;
            set(x, y - 1, z, wet ? B.WATER : (hash2(x, z, 123) < 0.08 ? B.GRAVEL : B.SAND)); if (wet) set(x, y - 2, z, B.SAND);
          });
          for (let i = -12; i <= 12; i++) {
            if (i === -1 || i === 0) continue; // where the keel snapped
            const hw = Math.abs(i) > 10 ? 1 : Math.abs(i) > 8 ? 2 : 3, stern = i >= 8;
            for (let j = -hw; j <= hw; j++) {
              const side = Math.abs(j) === hw || Math.abs(i) === 12;
              set(cx + i, y, hz + j, B.DARKPLANK); set(cx + i, y + 1, hz + j, side ? B.DARKPLANK : B.PLANKS);
              if (stern) { set(cx + i, y + 2, hz + j, B.DARKPLANK); set(cx + i, y + 3, hz + j, side ? B.DARKPLANK : B.PLANKS); if (side && hash2(i, j, 5) > 0.3) set(cx + i, y + 4, hz + j, B.FENCE); }
              else if (side && j < 0 && hash2(i, j, 6) > 0.25) set(cx + i, y + 2, hz + j, B.DARKPLANK);
            }
          }
          for (const i of [-6, -5, 4, 5]) set(cx + i, y, hz + 4, B.PLANKS); // boarding steps on the lagoon side
          for (let j = -1; j <= 1; j++) set(cx + 7, y + 2, hz + j, B.PLANKS); // stair to the stern castle
          column(set, cx - 4, y + 2, y + 11, hz, B.LOG);
          for (let j = -3; j <= 3; j++) set(cx - 4, y + 9, hz + j, B.LOG);
          for (let k = 5; k <= 8; k++) for (let j = -3; j <= 3; j++) if (j && hash2(k, j, 7) > 0.35) set(cx - 4, y + k, hz + j, B.WOOL_WHITE);
          for (let t = 0; t <= 7; t++) set(cx + 2 + t, y, cz + 2 + (t >> 1), B.LOG); // fallen mast
          set(cx + 1, y + 2, hz, B.FENCE); set(cx + 1, y + 3, hz, B.BELL);
          set(cx + 10, y + 4, hz, B.BARREL); set(cx - 8, y + 2, hz + 1, B.CRATE); set(cx - 9, y + 2, hz - 1, B.BARREL);
          set(cx - 9, y, cz + 6, B.ANVIL); set(cx - 10, y, cz + 6, B.FENCE); set(cx + 9, y, cz + 10, B.CRATE); set(cx + 10, y, cz + 10, B.BARREL);
          set(cx - 5, y, cz + 11, B.CORAL_PINK); set(cx + 4, y, cz + 13, B.CORAL_ORANGE);
        });
        break;
      }
      case 4: { // Summit Crown: a flat peak above the clouds with the Summit Cairn
        const kz = cz - 9;
        node(cx, y + 2, kz);
        add(cx - 16, cz - 16, cx + 16, cz + 16, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 15.6, (x, z, d) => set(x, y - 1, z, d > 14.2 ? B.MARBLE : (Math.abs(d - 8) < 0.6 ? B.BRICK : hash2(x, z, 124) < 0.5 ? B.SNOW : B.STONE)));
          ringPts(8, 13.4).forEach(([i, j], a) => { const hh = 2 + (a % 2) * 3; column(set, cx + i, y, y + hh - 1, cz + j, B.STONE); set(cx + i, y + hh, cz + j, B.GLOW); if (a % 2) set(cx + i, y + hh - 1, cz + j + (j > 0 ? -1 : 1), a % 4 === 1 ? B.WOOL_BLUE : B.WOOL_WHITE); });
          for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y, kz + j, i && j ? B.COBBLE : B.STONE);
          for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1], [0, 0]]) set(cx + i, y + 1, kz + j, i || j ? B.COBBLE : B.STONE);
          set(cx, y + 2, kz, B.RUNE_WIND); set(cx, y + 3, kz, B.FENCE); set(cx, y + 4, kz, B.WOOL_RED); set(cx + 1, y + 4, kz, B.WOOL_RED);
        });
        break;
      }
      case 5: { // Frozen Lake: wide flat ice ringed by ice spires, three Ice Seals
        const seals = [[0, -10], [9, 5], [-9, 5]];
        seals.forEach(([i, j]) => node(cx + i, y, cz + j));
        add(cx - 21, cz - 21, cx + 21, cz + 21, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 19.6, (x, z, d) => {
            if (d < 17.3) { set(x, y - 1, z, ((x * 3 + z * 5) % 17 === 0 || (x - z * 2 + 4000) % 23 === 0) ? B.PACKED_ICE : B.ICE); set(x, y - 2, z, B.PACKED_ICE); } else set(x, y - 1, z, B.SNOW);
          });
          ringPts(8, 18.3).forEach(([i, j], a) => {
            const H = 5 + (a * 7 % 6);
            for (let k = 0; k < H; k++) { const id = k < H * 0.5 ? B.PACKED_ICE : B.ICE; set(cx + i, y + k, cz + j, id); if (k < H * 0.55) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(cx + i + p, y + k, cz + j + q, id); }
          });
          ringPts(4, 18.6, Math.PI / 4).forEach(([i, j], a) => column(set, cx + i, y, y + 2 + a, cz + j, B.ICE));
          for (const [i, j] of seals) set(cx + i, y - 1, cz + j, B.SIGIL);
        });
        break;
      }
      case 6: { // Prism Spire: a terraced crystal amphitheatre under a great spire, four Prism Pylons
        const py = [[7, 7], [-7, 7], [7, -7], [-7, -7]];
        py.forEach(([i, j]) => node(cx + i, y + 2, cz + j, B.PYLON_ON, B.PYLON_OFF));
        add(cx - 23, cz - 23, cx + 23, cz + 23, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 22.2, (x, z, d) => {
            const L = d < 14.5 ? 0 : d < 16 ? 1 : d < 17.5 ? 2 : d < 19 ? 3 : d < 20.5 ? 2 : 1;
            set(x, y - 1, z, L ? B.MARBLE : (Math.abs(d - 11.5) < 0.6 ? B.CRYS_PURPLE : d < 2.6 ? B.CRYS_CYAN : B.MARBLE));
            for (let k = 0; k < L; k++) set(x, y + k, z, k === L - 1 ? B.MARBLE : B.CRYS_PURPLE);
          });
          for (let k = 0; k <= 15; k++) {
            const R = 2.7 * (1 - k / 17);
            for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) <= R) set(cx + i, y + 3 + k, cz - 18 + j, k > 12 ? B.GLOW : [B.CRYS_CYAN, B.CRYS_PINK, B.CRYS_PURPLE][(k >> 2) % 3]);
          }
          ringPts(8, 18.2).forEach(([i, j], a) => { if (j < -14) return; const hh = 2 + (a * 3 % 4); column(set, cx + i, y + 3, y + 2 + hh, cz + j, a % 2 ? B.CRYS_PINK : B.CRYS_CYAN); });
          for (const [i, j] of py) { column(set, cx + i, y, y + 1, cz + j, B.MARBLE); set(cx + i, y + 2, cz + j, B.PYLON_OFF); }
        });
        break;
      }
      case 7: { // The Caldera: an island in a lava lake with the War Gong
        const gz = cz - 10;
        node(cx, y + 1, gz);
        add(cx - 18, cz - 18, cx + 18, cz + 18, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 17.6, (x, z, d) => { const n = hash2(x, z, 125); set(x, y - 1, z, d > 16.2 || Math.abs(d - 6) < 0.6 || Math.abs(d - 12) < 0.6 ? B.OBSIDIAN : n < 0.04 ? B.MAGMA : n < 0.25 ? B.ASH : B.BASALT); });
          ringPts(8, 16.4).forEach(([i, j], a) => { const H = 3 + (a * 5 % 4); for (let k = 0; k < H; k++) set(cx + i, y + k, cz + j, k === H - 1 ? B.MAGMA : B.OBSIDIAN); set(cx + i + (i > 0 ? -1 : 1), y, cz + j, B.OBSIDIAN); });
          column(set, cx - 2, y, y + 3, gz, B.BASALT); column(set, cx + 2, y, y + 3, gz, B.BASALT);
          for (let i = -2; i <= 2; i++) set(cx + i, y + 4, gz, B.BASALT);
          set(cx, y + 3, gz, B.FENCE); set(cx, y + 2, gz, B.GONG); set(cx, y + 1, gz, B.GONG);
          set(cx - 2, y + 5, gz, B.MAGMA); set(cx + 2, y + 5, gz, B.MAGMA);
        });
        break;
      }
      case 8: { // Void Throne: a platform ringed by floating pillars, four Void Anchors
        const an = [[7, 7], [-7, 7], [7, -7], [-7, -7]];
        an.forEach(([i, j]) => node(cx + i, y, cz + j));
        add(cx - 22, cz - 22, cx + 22, cz + 22, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 17.5, (x, z, d) => set(x, y - 1, z, d > 16.2 || Math.abs(d - 8) < 0.6 ? B.VOID : (d < 2.6 ? B.CRYS_PURPLE : ((x + z) % 5 === 0 ? B.VOID : B.OBSIDIAN))));
          ringPts(8, 14.6).forEach(([i, j], a) => { const H = 6 + (a % 2) * 2; set(cx + i, y + 2, cz + j, B.CRYS_PURPLE); column(set, cx + i, y + 3, y + 2 + H, cz + j, B.VOID); set(cx + i, y + 3 + H, cz + j, B.CRYS_PURPLE); });
          for (let n = 0; n < 10; n++) {
            const a = n * 0.63 + 0.3, r = 19.5 + hash2(n, 3, 126) * 2, X = Math.round(cx + Math.cos(a) * r), Z = Math.round(cz + Math.sin(a) * r), yy = y + 5 + Math.floor(hash2(n, 5, 127) * 7);
            if (Math.abs(X - cx) < 4 && X < cx) continue;
            set(X, yy, Z, B.VOID); set(X + 1, yy, Z, B.OBSIDIAN); set(X, yy + 1, Z, n % 3 ? B.OBSIDIAN : B.CRYS_PURPLE); set(X, yy - 1, Z, B.VOID);
          }
          // the throne looms on the east side
          for (let j = -3; j <= 3; j++) for (let k = 0; k <= 9 - Math.abs(j) * 2 + (Math.abs(j) === 3 ? 3 : 0); k++) set(cx + 11, y + k, cz + j, k > 6 && j === 0 ? B.CRYS_PURPLE : B.VOID);
          fill(set, cx + 9, y, cz - 2, cx + 10, y, cz + 2, B.OBSIDIAN); fill(set, cx + 10, y + 1, cz - 1, cx + 10, y + 1, cz + 1, B.OBSIDIAN);
          set(cx + 11, y + 7, cz - 3, B.CRYS_PURPLE); set(cx + 11, y + 7, cz + 3, B.CRYS_PURPLE);
          for (const [i, j] of an) set(cx + i, y - 1, cz + j, B.SIGIL);
        });
        break;
      }
      default: { // The Deep Hall (caves): a huge cavern with stalagmites, three Great Lanterns
        const ln = [[0, -12], [10, 6], [-10, 6]];
        ln.forEach(([i, j]) => node(cx + i, y + 2, cz + j, B.LANTERN_ON, B.LANTERN_OFF));
        add(cx - 20, cz - 20, cx + 20, cz + 20, y, (set, x0, z0, x1, z1) => {
          disc(set, x0, z0, x1, z1, 17.5, (x, z, d) => set(x, y - 1, z, Math.abs(d - 16.6) < 0.7 || Math.abs(d - 7) < 0.6 ? B.COBBLE : hash2(x, z, 128) < 0.2 ? B.GRAVEL : B.DEEPSTONE));
          ringPts(9, 18.8, 0.2).forEach(([i, j], a) => {
            const H = 3 + (a * 5 % 5);
            for (let k = 0; k < H; k++) { set(cx + i, y + k, cz + j, B.DEEPSTONE); if (k < H * 0.5) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(cx + i + p, y + k, cz + j + q, B.DEEPSTONE); }
            if (a % 3 === 0) set(cx + i, y + H, cz + j, B.CRYS_CYAN);
          });
          for (const [i, j] of ln) { column(set, cx + i, y, y + 1, cz + j, B.BRICK); set(cx + i, y + 2, cz + j, B.LANTERN_OFF); }
          set(cx, y - 1, cz, B.RUNE_EARTH);
        });
      }
    }
    this.arenas[zone] = { x: cx + 0.5, y: fy, z: cz + 0.5, r: clear, kind, name, nodes, spawn: spawn || [cx + 0.5, fy, cz + 0.5], zone };
    this.altars[zone] = { x: cx + 0.5, y: fy, z: cz + 0.5, zone };
  }

  // ---- v3: mini-boss dens, two per map, each themed to its mini boss. The middle stays clear;
  // the set piece sits on the side away from the road (a = towards the back, b = sideways).
  buildLair(s, y, add) {
    const { x: cx, z: cz, zone } = s, li = s.li || 0;
    const bk = DIRS[backSide(s)], lt = [-bk[1], bk[0]];
    const X = (a, b) => cx + bk[0] * a + lt[0] * b, Z = (a, b) => cz + bk[1] * a + lt[1] * b;
    const F1 = [B.MUD, B.MOSSGRASS, B.SAND, B.SAND, B.GRAVEL, B.SNOW, B.MARBLE, B.ASH, B.VOID, B.DEEPSTONE][zone];
    const F2 = [B.DIRT, B.MOSSY, B.SANDSTONE, B.GRAVEL, B.COBBLE, B.PACKED_ICE, B.CRYS_PURPLE, B.BASALT, B.OBSIDIAN, B.GRAVEL][zone];
    const key2 = zone * 2 + li;
    // ring positions in (a, b) that do not sit on a road approach
    const ringF = (n, d, off) => ringPts(n, d, off).filter(([a, b]) => !approach(s, bk[0] * a + lt[0] * b, bk[1] * a + lt[1] * b));
    add(cx - 14, cz - 14, cx + 14, cz + 14, y, (set, x0, z0, x1, z1) => {
      const at = (a, b, k, id, soft) => set(X(a, b), y + k, Z(a, b), id, soft);
      const col = (a, b, k0, k1, id) => { for (let k = k0; k <= k1; k++) at(a, b, k, id); };
      const dome = (ca, R, H, idf, mouth) => { // half dome at the back with an opening towards the middle
        for (let da = -R; da <= R; da++) for (let db = -R - 1; db <= R + 1; db++) for (let dk = 0; dk <= H; dk++) {
          const e = (da * da) / (R * R) + (db * db) / ((R + 1) * (R + 1)) + (dk * dk) / (H * H);
          if (e > 1 || ca + da > 13) continue;
          if (mouth && Math.abs(db) < 2 && dk < 2 && da < 1) { at(ca + da, db, dk, B.AIR); continue; }
          at(ca + da, db, dk, idf(da, db, dk));
        }
      };
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (Math.hypot(x - cx, z - cz) < 12.6) set(x, y - 1, z, hash2(x, z, 77) < 0.3 ? F2 : F1);
      const hs = (a, b, n) => hash2(cx + a * 7 + n, cz + b * 13, 78);
      switch (key2) {
        case 0: // Big Bertha: a boar wallow inside a broken paddock
          ringF(30, 12).forEach(([a, b]) => { if (hs(a, b, 1) > 0.3) at(a, b, 0, hs(a, b, 2) > 0.85 ? B.LOG : B.FENCE); });
          for (let b = -2; b <= 2; b++) { at(10, b, 0, B.HAY); if (b % 2 === 0) at(10, b, 1, B.HAY); }
          at(9, 4, 0, B.BARREL); at(9, -4, 0, B.CRATE); at(9, -5, 0, B.HAY);
          break;
        case 1: { // Queen Buzz: a giant hive hanging from a dead tree, honeycomb stacks
          col(11, 0, 0, 9, B.LOG); at(10, 0, 9, B.LOG); at(9, 0, 9, B.LOG); at(11, 1, 7, B.LOG); at(11, -1, 8, B.LOG);
          for (let da = -2; da <= 2; da++) for (let db = -2; db <= 2; db++) for (let dk = -2; dk <= 2; dk++) if (da * da + db * db + dk * dk * 0.8 <= 5.5) at(8 + da, db, 6 + dk, (dk + da) & 1 ? B.HAY : B.WOOL_YELLOW);
          ringF(6, 11).forEach(([a, b], i) => { if (a > 7) return; col(a, b, 0, 1 + (i % 2), i % 2 ? B.WOOL_YELLOW : B.HAY); });
          ringF(10, 10.4, 0.1).forEach(([a, b]) => { if (a < 7) at(a, b, 0, B.FLOWERS, true); });
          break;
        }
        case 2: // Old Grimfang: a wolf den under a mossy rock, bones and trophy poles
          dome(10, 3, 4, (da, db, dk) => (hs(da, db, dk) < 0.4 ? B.MOSSY : B.STONE), true);
          col(7, -6, 0, 3, B.LOG); at(7, -6, 4, B.BONE); at(6, -6, 3, B.WOOL_RED); col(7, 6, 0, 2, B.LOG); at(7, 6, 3, B.BONE);
          at(5, 8, 0, B.BONE); at(4, -9, 0, B.BONE); at(-2, 10, 0, B.BONE); at(1, -10, 0, B.BONE);
          break;
        case 3: { // Mother Weaver: dead trees draped in webs, cocoons
          const tr = ringF(7, 11.2);
          tr.forEach(([a, b], i) => {
            col(a, b, 0, 6 + (i % 3), B.DEADWOOD); at(a, b, 7 + (i % 3), B.WEB, true);
            const n = tr[(i + 1) % tr.length];
            if (Math.hypot(n[0] - a, n[1] - b) < 12) for (let t = 1; t < 8; t++) { const pa = Math.round(lerp(a, n[0], t / 8)), pb = Math.round(lerp(b, n[1], t / 8)); for (let k = 3; k <= 5; k++) if (hs(pa, pb, k) < 0.7) at(pa, pb, k, B.WEB, true); }
            const ia = Math.round(a * 0.84), ib = Math.round(b * 0.84); at(ia, ib, 0, B.WOOL_WHITE, true); if (i % 2) at(ia, ib, 1, B.WOOL_WHITE, true);
          });
          ringF(9, 8.6, 0.1).forEach(([a, b]) => at(a, b, 0, B.WEB, true));
          break;
        }
        case 4: // Queen Sting: a burrow mound ringed by giant ribs
          dome(10, 3, 3, (da, db, dk) => (dk > 1 ? B.CLAY_ORANGE : B.SANDSTONE), true);
          ringF(10, 11.5, 0.2).forEach(([a, b]) => { if (a > 6) return; col(a, b, 0, 2, B.BONE); at(Math.round(a * 0.9), Math.round(b * 0.9), 3, B.BONE); });
          break;
        case 5: // Pharaoh Dustwrap: a tomb front with obelisks and a sarcophagus
          for (let b = -4; b <= 4; b++) for (let k = 0; k <= 5; k++) at(12, b, k, k === 5 ? B.GOLD : (Math.abs(b) <= 1 && k < 3 ? B.OBSIDIAN : (Math.abs(b) === 4 ? B.CLAY_RED : B.SANDSTONE)));
          for (const b of [-4, 4]) col(11, b, 0, 4, B.CLAY_ORANGE);
          for (const b of [-8, 8]) { col(7, b, 0, 5, B.SANDSTONE); at(7, b, 6, B.GOLD); }
          at(9, 0, 0, B.GOLD); at(9, 1, 0, B.CLAY_RED); at(9, -1, 0, B.CLAY_RED); at(10, 3, 0, B.BONE);
          break;
        case 6: // The Kraken's Claw: a deep tide pool in the middle, coral around it
          for (let a = -6; a <= 6; a++) for (let b = -6; b <= 6; b++) {
            const d = Math.hypot(a, b);
            if (d < 4.6) { at(a, b, -1, B.WATER); at(a, b, -2, B.WATER); at(a, b, -3, B.SAND); } else if (d < 5.7) at(a, b, -1, hs(a, b, 3) < 0.5 ? B.GRAVEL : B.SAND);
          }
          ringF(8, 6.8, 0.1).forEach(([a, b], i) => col(a, b, 0, i % 2, i % 2 ? B.CORAL_PINK : B.CORAL_ORANGE));
          ringF(6, 11.5).forEach(([a, b], i) => col(a, b, 0, i % 3, i % 2 ? B.MOSSY : B.STONE));
          break;
        case 7: // Bosun Barnacle: the bow of a beached wreck, cannon and cargo
          for (let da = 0; da <= 5; da++) {
            const hw = da > 3 ? 5 - da : 3;
            for (let b = -hw; b <= hw; b++) { at(8 + da, b, 0, B.DARKPLANK); if (Math.abs(b) === hw || da === 5) { at(8 + da, b, 1, B.DARKPLANK); if (hs(da, b, 4) > 0.4) at(8 + da, b, 2, B.DARKPLANK); } }
          }
          col(10, 0, 1, 7, B.LOG); for (let k = 4; k <= 6; k++) { at(10, 1, k, B.WOOL_WHITE); if (k < 6) at(10, -1, k, B.WOOL_WHITE); }
          at(7, -5, 0, B.BASALT); at(6, -5, 0, B.BASALT); at(7, 5, 0, B.BARREL); at(8, 6, 0, B.CRATE); at(7, 6, 0, B.CRATE); at(9, 1, 1, B.BARREL);
          break;
        case 8: // Stormfeather: a harpy eyrie, a great nest on stone pillars
          ringF(6, 11.5).forEach(([a, b], i) => { if (a > 6) return; col(a, b, 0, 3 + (i % 3) * 2, B.STONE); at(a, b, 4 + (i % 3) * 2, B.WOOL_WHITE); });
          for (let da = -1; da <= 1; da++) for (let b = -1; b <= 1; b++) col(10 + da, b, 0, 5, da || b ? B.STONE : B.COBBLE);
          for (let da = -2; da <= 2; da++) for (let b = -2; b <= 2; b++) { at(10 + da, b, 6, B.HAY); if (Math.abs(da) === 2 || Math.abs(b) === 2) at(10 + da, b, 7, B.LOG); }
          at(10, 0, 7, B.WOOL_WHITE); at(10, 1, 7, B.WOOL_WHITE); at(9, 0, 7, B.BONE);
          break;
        case 9: // Boulderback: a ring of great boulders
          ringF(7, 11.2).forEach(([a, b], i) => blob(set, X(a, b), y + 1, Z(a, b), 2 + (i % 2) * 0.5, 2 + (i % 3) * 0.5, 2 + (i % 2) * 0.5, (px, py, pz) => (hash2(px + py * 7, pz, 206) < 0.12 ? B.ORE_IRON : hash2(px, pz + py * 5, 207) < 0.25 ? B.GRAVEL : B.STONE)));
          break;
        case 10: // Whiteout: a snow den, icicle fangs, old kills
          dome(10, 3, 4, (da, db, dk) => (dk < 1 ? B.PACKED_ICE : B.SNOW), true);
          ringF(8, 11.5, 0.2).forEach(([a, b], i) => { if (a > 6) return; col(a, b, 0, 1 + (i % 3), B.ICE); });
          at(5, 7, 0, B.BONE); at(6, -7, 0, B.BONE); at(-3, 9, 0, B.BONE);
          break;
        case 11: // Jack Rime: an ice sculpture garden around a frozen throne
          ringF(6, 11).forEach(([a, b], i) => { if (a > 7) return; col(a, b, 0, 2, B.PACKED_ICE); at(a, b, 3, B.ICE); at(a + (b > 0 ? 0 : 0), b + (i % 2 ? 1 : -1), 2, B.ICE, true); });
          for (let b = -1; b <= 1; b++) { at(11, b, 0, B.PACKED_ICE); col(12, b, 0, 3 + (b === 0 ? 1 : 0), B.ICE); }
          at(11, -1, 1, B.ICE); at(11, 1, 1, B.ICE); at(12, 0, 5, B.GLOW);
          for (const b of [-6, 6]) { at(8, b, 0, B.SNOW); at(8, b, 1, B.SNOW); at(8, b, 2, B.WOOL_WHITE); }
          break;
        case 12: { // The Glass Widow: glass threads strung between crystal pillars, glowing egg sacs
          const pl = ringF(7, 11.3).filter(([a, b]) => !(b > 7 && Math.abs(a) < 5));
          pl.forEach(([a, b], i) => {
            col(a, b, 0, 6, B.CRYS_PURPLE);
            const n = pl[(i + 1) % pl.length];
            if (Math.hypot(n[0] - a, n[1] - b) < 12) for (let t = 1; t < 8; t++) { const pa = Math.round(lerp(a, n[0], t / 8)), pb = Math.round(lerp(b, n[1], t / 8)); if (pb > 7 && Math.abs(pa) < 5) continue; at(pa, pb, 5, B.GLASS, true); if (t % 2) at(pa, pb, 4, B.WEB, true); if (t === 4) at(pa, pb, 3, B.WEB, true); }
            at(Math.round(a * 0.85), Math.round(b * 0.85), 0, B.GLOW, true);
          });
          break;
        }
        case 13: // Facet, the Twin Mirror: tall mirrors facing the middle over a checkered floor
          for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) if (Math.hypot(a, b) < 8.6) at(a, b, -1, (a + b) & 1 ? B.MARBLE : B.OBSIDIAN);
          ringF(6, 11.6, 0.52).forEach(([a, b]) => {
            const l = Math.hypot(a, b), ta = Math.round(-b / l), tb = Math.round(a / l);
            for (let w = -1; w <= 1; w++) { at(a + ta * w, b + tb * w, 0, B.MARBLE); for (let k = 1; k <= 3; k++) at(a + ta * w, b + tb * w, k, B.GLASS); at(a + ta * w, b + tb * w, 4, w ? B.MARBLE : B.CRYS_CYAN); }
          });
          break;
        case 14: // Cinderjaw: a scorched kennel, chain posts, gnawed bones
          dome(10, 3, 3, (da, db, dk) => (hs(da, db, dk) < 0.15 ? B.MAGMA : dk > 1 ? B.OBSIDIAN : B.BASALT), true);
          ringF(6, 11.4, 0.2).forEach(([a, b]) => { if (a > 6) return; col(a, b, 0, 2, B.BASALT); at(a, b, 3, B.FENCE); });
          at(4, 8, 0, B.BONE); at(5, -8, 0, B.BONE); at(-4, 9, 0, B.BONE); at(6, 0, -1, B.MAGMA); at(0, 10, -1, B.MAGMA); at(0, -10, -1, B.MAGMA);
          break;
        case 15: // Slag, the Forge Titan: a great furnace and chimney, anvils, slag heaps
          for (let da = 0; da <= 2; da++) for (let b = -2; b <= 2; b++) for (let k = 0; k <= 3; k++) at(10 + da, b, k, da === 0 && b === 0 && k < 2 ? (k ? B.AIR : B.MAGMA) : B.BRICK);
          col(12, 0, 4, 8, B.BRICK); at(11, 0, 4, B.MAGMA); at(10, 0, 3, B.BASALT);
          at(9, 4, 0, B.ANVIL); at(9, -4, 0, B.ANVIL); at(9, -5, 0, B.BARREL);
          ringF(5, 11.3, 1.2).forEach(([a, b]) => { if (a > 6) return; blob(set, X(a, b), y, Z(a, b), 1.8, 1.6, 1.8, (px, py, pz) => (hash2(px, pz + py, 208) < 0.3 ? B.MAGMA : B.BASALT)); });
          break;
        case 16: // The Hollow Twin: a dark mirror of the village fountain, two hero statues
          for (let da = -2; da <= 2; da++) for (let b = -2; b <= 2; b++) { const m = Math.abs(da) + Math.abs(b); if (m <= 3) at(10 + da, b, 0, m === 3 || Math.max(Math.abs(da), Math.abs(b)) === 2 ? B.OBSIDIAN : B.PORTAL); }
          col(10, 0, 0, 2, B.OBSIDIAN); at(10, 0, 3, B.CRYS_PURPLE);
          for (const b of [-6, 6]) { at(8, b, 0, B.OBSIDIAN); at(8, b, 1, B.VOID); at(8, b, 2, B.VOID); at(8, b, 3, B.BONE); }
          ringF(4, 11.5, Math.PI / 4).forEach(([a, b]) => { col(a, b, 0, 2, B.DEADWOOD); at(a, b, 3, B.CRYS_PURPLE); });
          break;
        case 17: // Oculon: a ring of eye monoliths
          ringF(6, 11.4, 0.52).forEach(([a, b]) => { col(a, b, 0, 4, B.OBSIDIAN); at(a, b, 3, B.PORTAL); at(a, b, 5, B.CRYS_PURPLE); });
          for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.hypot(a, b) < 2.4) at(a, b, -1, a || b ? B.CRYS_PURPLE : B.GLOW);
          break;
        case 18: // Morel, the Fungus King: a ring of giant glowing mushrooms
          ringF(6, 10.6).forEach(([a, b], i) => {
            const th = 3 + (i % 3);
            col(a, b, 0, th - 1, B.WHITELOG);
            for (let p = -2; p <= 2; p++) for (let q = -2; q <= 2; q++) if (Math.abs(p) + Math.abs(q) < 4) at(a + p, b + q, th, B.GLOWSHROOM);
          });
          ringF(8, 9.4, 0.1).forEach(([a, b], i) => at(a, b, 0, i % 2 ? B.MUSHROOM : B.GLOWMOSS, true));
          break;
        default: // Old Diggory: a dig site, pit props, spoil heaps and an ore pile
          for (const b of [-5, 5]) { col(9, b, 0, 3, B.LOG); col(11, b, 0, 3, B.LOG); at(10, b, 3, B.PLANKS); }
          for (let b = -4; b <= 4; b++) at(9, b, 4, B.PLANKS);
          at(10, -1, 0, B.ORE_GOLD); at(10, 0, 0, B.ORE_IRON); at(10, 1, 0, B.ORE_COPPER); at(10, 0, 1, B.ORE_SILVER); at(11, 0, 0, B.CRATE); at(11, 1, 0, B.CRATE); at(8, 3, 0, B.ANVIL); at(9, 0, 3, B.LANTERN);
          ringF(5, 10.8, 1.4).forEach(([a, b]) => { if (a > 6) return; blob(set, X(a, b), y, Z(a, b), 2, 1.7, 2, () => B.DIRT); });
      }
    });
    (this.lairs[zone] || (this.lairs[zone] = []))[li] = { x: cx, y, z: cz, zone };
  }

  // ---- v3: Storm Rift site: a cracked stone ring on open ground with the Rift Stone in the middle
  buildRift(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const mat = [B.COBBLE, B.MOSSY, B.SANDSTONE, B.BRICK, B.STONE, B.PACKED_ICE, B.MARBLE, B.BASALT, B.VOID, B.DEEPSTONE][zone];
    add(cx - 14, cz - 14, cx + 14, cz + 14, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d >= 13) continue;
        const a = Math.atan2(dz, dx) + Math.PI;
        if (d > 10.8 && d < 12.6) {
          const g = hash2(Math.floor(a * 5), zone, 130);
          if (g > 0.3) { set(x, y - 1, z, mat); if (g > 0.72 && Math.abs(dx) > 3 && Math.abs(dz) > 3 && Math.abs(Math.abs(dx) - Math.abs(dz)) > 5) set(x, y, z, mat); }
        } else if (d < 2.4) set(x, y - 1, z, B.VAULTSTONE);
        else if (d < 10.8 && Math.abs(((a * 3 + d * 0.33 + zone) % 1.9) - 0.95) < 0.09) set(x, y - 1, z, B.OBSIDIAN);
      }
      set(cx, y, cz, B.VAULTSTONE); set(cx, y + 1, cz, B.RIFT_STONE);
    });
    this.rifts[zone] = { x: cx, y, z: cz, zone };
  }

  // ---- v3: Twin Seal vault: two rune plates outside, a sealed door, a treasure chest inside
  buildVault(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const bk = DIRS[backSide(s)], lt = [-bk[1], bk[0]];
    const W = (a, b) => [cx + bk[0] * a + lt[0] * b, cz + bk[1] * a + lt[1] * b];
    const mat = [B.COBBLE, B.MOSSY, B.SANDSTONE, B.BRICK, B.STONE, B.PACKED_ICE, B.MARBLE, B.BASALT, B.VOID, B.DEEPSTONE][zone];
    const plates = [W(-1, -4), W(-1, 4)], door = W(3, 0), chest = W(7, 0), front = W(1, 0);
    add(cx - 11, cz - 11, cx + 11, cz + 11, y, (set, x0, z0, x1, z1) => {
      const at = (a, b, k, id) => { const p = W(a, b); set(p[0], y + k, p[1], id); };
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (Math.hypot(x - cx, z - cz) < 9.7) set(x, y - 1, z, hash2(x, z, 131) < 0.3 ? B.GRAVEL : mat);
      for (let a = 3; a <= 9; a++) for (let b = -3; b <= 3; b++) {
        at(a, b, -1, B.VAULTSTONE);
        for (let k = 0; k <= 4; k++) at(a, b, k, a === 3 || a === 9 || Math.abs(b) === 3 || k === 4 ? B.VAULTSTONE : B.AIR);
      }
      at(3, 0, 0, B.SEAL); at(3, 0, 1, B.SEAL); at(3, 0, 2, B.GOLD); at(3, -1, 2, B.GOLD); at(3, 1, 2, B.GOLD);
      at(7, 0, 0, B.CHEST); at(8, -2, 3, B.LANTERN); at(8, 2, 3, B.LANTERN); at(8, 1, 0, B.GOLD); at(8, -1, 0, B.CRATE);
      for (const b of [-4, 4]) { at(-1, b, -1, B.RUNE_PLATE); at(-2, b + Math.sign(b), 0, mat); at(-2, b + Math.sign(b), 1, B.GLOW); }
      for (const b of [-3, 3]) at(3, b, 5, B.GLOW);
    });
    this.vaults[zone] = {
      plates: plates.map((p) => [p[0], y - 1, p[1]]), door: [[door[0], y, door[1]], [door[0], y + 1, door[1]]],
      chest: { id: 'vault' + zone, x: chest[0], y, z: chest[1], zone }, x: front[0], y, z: front[1], zone,
    };
  }

  // cave mouth: lantern posts, banners and a signpost at the surface end of an entrance tunnel
  buildMouth(s, y, add) {
    const { x: cx, z: cz } = s;
    (this.caveMouths || (this.caveMouths = [])).push({ x: cx + 0.5, y, z: cz + 0.5, zone: s.zone }); // for quest routing into the caves
    add(cx - 6, cz - 6, cx + 6, cz + 6, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) if (Math.hypot(x - cx, z - cz) < 6.6) set(x, y - 1, z, hash2(x, z, 132) < 0.35 ? B.GRAVEL : B.COBBLE);
      for (const [i, j] of [[5, 5], [-5, 5], [5, -5], [-5, -5]]) {
        column(set, cx + i, y, y + 3, cz + j, B.LOG); set(cx + i, y + 4, cz + j, B.LANTERN);
        set(cx + i - Math.sign(i), y + 3, cz + j, B.WOOL_YELLOW); set(cx + i - Math.sign(i), y + 2, cz + j, B.PLANKS);
      }
      set(cx + 4, y, cz + 5, B.CRATE); set(cx - 4, y, cz - 5, B.BARREL); set(cx - 5, y, cz + 4, B.ORE_IRON);
    });
  }

  // crystal spire: a tall pillar with a warp prism and a chest on top (reached only through a warp pad)
  buildSpire(s, y, add) {
    const { x: cx, z: cz } = s, H = Math.min(12, WH - 5 - y);
    add(cx - 3, cz - 3, cx + 3, cz + 3, y, (set) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = -2; k < H; k++) set(cx + i, y + k, cz + j, [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE][((k + 2) >> 2) % 3]);
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) set(cx + i, y + H, cz + j, B.MARBLE);
      set(cx, y + H, cz, B.PRISM); set(cx + 2, y + H + 1, cz + 2, B.CHEST); set(cx - 2, y + H + 1, cz - 2, B.GLOW);
    });
    this.chest(cx + 2, y + H + 1, cz + 2, s.zone);
    s.pad = [cx, y + H, cz];
  }

  // bounce climb: mushroom caps of rising height lead up to a chest
  buildBounce(s, y, add) {
    const { x: cx, z: cz } = s;
    add(cx - 10, cz - 10, cx + 10, cz + 10, y, (set) => {
      set(cx - 9, y - 1, cz, B.BOUNCE); // a sprout in the ground starts the climb
      for (const [i, j, th] of [[-6, 0, 3], [-1, -1, 6]]) bounceShroom(set, cx + i, y, cz + j, th);
      // the last cap is an ordinary giant mushroom that carries the chest
      for (let k = 0; k < 9; k++) { set(cx + 5, y + k, cz + 2, B.WHITELOG); if (k < 2) for (const [p, q] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(cx + 5 + p, y + k, cz + 2 + q, B.WHITELOG); }
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i, j) < 3.6) set(cx + 5 + i, y + 9, cz + 2 + j, B.MUSHROOM);
      set(cx + 5, y + 10, cz + 2, B.CHEST); set(cx - 7, y, cz + 4, B.BLOOM); set(cx + 2, y, cz - 6, B.BLOOM);
    });
    this.chest(cx + 5, y + 10, cz + 2, s.zone);
  }

  // warp prism pad set into the floor; returns the block position of the prism
  warpPad(add, x, z, y) {
    add(x - 1, z - 1, x + 1, z + 1, y, (set) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { set(x + i, y - 1, z + j, i || j ? B.MARBLE : B.PRISM); set(x + i, y, z + j, B.AIR); set(x + i, y + 1, z + j, B.AIR); }
    });
    return [x, y - 1, z];
  }

  // ---- v3: everything inside the caves (zone 9)
  buildCaves(add) {
    const R = CROOM, mk = (r, extra) => ({ x: r[0], z: r[1], r: r[2], h: r[3], zone: 9, ...extra });
    this.buildCamp(mk(R.camp), R.camp[3] + 1, add);
    { // Mushroom Grotto outpost
      const [cx, cz, , f] = R.grotto, y = f + 1;
      const shrooms = [[-12, -6, 5], [11, -9, 6], [13, 7, 4], [-11, 10, 6], [2, -14, 4], [-15, 2, 3]];
      add(cx - 18, cz - 18, cx + 18, cz + 18, y, (set, x0, z0, x1, z1) => {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const d = Math.hypot(x - cx, z - cz); if (d < 10.6) set(x, y - 1, z, d > 9.4 ? B.BRICK : hash2(x, z, 133) < 0.3 ? B.GLOWMOSS : B.MOSSY); }
        for (const [i, j, th] of shrooms) {
          for (let k = -1; k < th; k++) set(cx + i, y + k, cz + j, B.WHITELOG);
          const cr = th > 4 ? 3 : 2;
          for (let p = -cr; p <= cr; p++) for (let q = -cr; q <= cr; q++) if (Math.hypot(p, q) < cr + 0.6) { set(cx + i + p, y + th, cz + j + q, B.GLOWSHROOM); if (Math.hypot(p, q) < cr - 0.9) set(cx + i + p, y + th + 1, cz + j + q, B.GLOWSHROOM); }
        }
        set(cx - 4, y, cz + 4, B.MAGMA); set(cx - 4, y - 1, cz + 4, B.COBBLE);
        set(cx - 7, y, cz + 6, B.BED); set(cx - 7, y, cz + 5, B.WOOL_YELLOW);
        set(cx - 6, y, cz - 6, B.CRATE); set(cx - 7, y, cz - 5, B.BARREL); set(cx - 5, y, cz - 7, B.MUSHROOM);
        column(set, cx - 7, y, y + 3, cz - 7, B.LOG); set(cx - 6, y + 3, cz - 7, B.WOOL_YELLOW); set(cx - 6, y + 2, cz - 7, B.WOOL_YELLOW);
      });
      this.waystone(add, cx + 5, cz + 5, y, 9, 'post9', POST_NAMES[9]);
      this.lamp(add, cx + 3, cz + 8, y); this.lamp(add, cx - 8, cz - 3, y);
      this.restSpots.push({ x: cx - 5.5, y, z: cz + 6.5, zone: 9, post: 9 });
      this.npcSpots.scout9 = [cx - 3.5, y, cz - 3.5];
    }
    this.buildArena(mk(R.hall, { r: 18 }), R.hall[3] + 1, add);
    this.buildLair(mk(R.lairA, { li: 0, back: 'n' }), R.lairA[3] + 1, add);
    this.buildLair(mk(R.lairB, { li: 1, back: 'n' }), R.lairB[3] + 1, add);
    this.buildRift(mk(R.rift), R.rift[3] + 1, add);
    this.buildVault(mk(R.vault, { back: 'w' }), R.vault[3] + 1, add);
    this.buildCell(add);
  }

  // ---- v3: warp prisms (Crystal), geysers (Lava), wind vents (Mountains)
  buildMechanics(add) {
    const S = SITE_BY, o = {};
    // warp prisms: pairs of pads linking far-apart or high places
    const pad = (name, i, j) => this.warpPad(add, S[name].x + i, S[name].z + j, S[name].h + 1);
    const framed = (name, a, b) => { const s = S[name], bk = DIRS[backSide(s)]; return this.warpPad(add, s.x + bk[0] * a - bk[1] * b, s.z + bk[1] * a + bk[0] * b, s.h + 1); };
    this.warps.push({ a: pad('camp6', -9, -4), b: pad('post6', -9, 0) });
    this.warps.push({ a: pad('altar6', -12, 0), b: S.spire0.pad });
    this.warps.push({ a: pad('rift6', 6, 6), b: framed('vault6', -4, -7) });
    this.warps.push({ a: framed('lair6', 0, 10), b: S.spire1.pad });
    // geysers: vents beside the Lava roads
    for (const R of ROADS) for (let i = R.i0 + 12, n = 0; i < R.i1 - 12; i += 17, n++) {
      const tx = RX[i + 2] - RX[i - 2], tz = RZ[i + 2] - RZ[i - 2], tl = Math.hypot(tx, tz) || 1, sd = n % 2 ? 4.6 : -4.6;
      const x = Math.round(RX[i] - tz / tl * sd), z = Math.round(RZ[i] + tx / tl * sd);
      calcColumn(x, z, o);
      if (o.zone !== 7 || o.flat || o.road || o.lvl || o.rd < 3.4 || o.rd > 6.5 || Math.abs(o.h - RP[i]) > 1.2) continue;
      if (this.geysers.some((g) => Math.hypot(g.x - x, g.z - z) < 12)) continue;
      const h = o.h;
      add(x, z, x, z, h + 1, (set) => { set(x, h, z, B.GEYSER); set(x, h + 1, z, B.AIR); set(x, h + 2, z, B.AIR); });
      this.geysers.push({ x, y: h, z });
    }
    // wind vents on the two Summit Crown cliffs: one at the foot throws you onto a ledge half-way up,
    // a second one on the ledge carries you over the rim (each hop is 5 blocks)
    for (const rc of [38, 20]) {
      let cnt = 0;
      for (let a = 0; a < 16 && cnt < 4; a++) {
        const an = a * Math.PI / 8 + 0.2, ux = Math.cos(an), uz = Math.sin(an), P = (d) => [Math.round(SUMMIT[0] + ux * d), Math.round(SUMMIT[1] + uz * d)];
        for (let d = rc + 4; d >= rc - 1; d -= 0.5) {
          const [ax, az] = P(d), [mx, mz] = P(d - 2), [bx, bz] = P(d - 4.6);
          if (Math.max(Math.abs(ax - mx), Math.abs(az - mz)) < 2 || Math.max(Math.abs(bx - mx), Math.abs(bz - mz)) < 2) continue;
          calcColumn(ax, az, o); const ha = o.h;
          if (o.road || o.flat || o.rd < 10) continue;
          calcColumn(bx, bz, o);
          const up = o.h - ha;
          if (o.road || up < 9 || up > 10) continue;
          let ok = true;
          for (let i = -1; i <= 1 && ok; i++) for (let j = -1; j <= 1; j++) { calcColumn(ax + i, az + j, o); if (Math.abs(o.h - ha) > 1) ok = false; calcColumn(bx + i, bz + j, o); if (o.h !== ha + up) ok = false; }
          if (!ok) continue;
          if (this.vents.some((v) => Math.hypot(v.x - ax, v.z - az) < 14)) break;
          const ly = ha + 5;
          add(ax - 1, az - 1, ax + 1, az + 1, ha + 1, (set) => { set(ax, ha, az, B.VENT); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = i || j ? 2 : 1; k <= 9; k++) set(ax + i, ha + k, az + j, B.AIR); });
          add(mx - 1, mz - 1, mx + 1, mz + 1, ha + 1, (set) => {
            for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
              for (let k = ha - 1; k <= ly; k++) set(mx + i, k, mz + j, k === ly ? (i || j ? B.COBBLE : B.VENT) : B.STONE);
              for (let k = ly + 1; k <= ha + up + 3; k++) set(mx + i, k, mz + j, B.AIR);
            }
          });
          this.vents.push({ x: ax, y: ha, z: az, up: 5, to: [mx, ly + 1, mz] }, { x: mx, y: ly, z: mz, up: up - 5, to: [bx, ha + up + 1, bz] });
          cnt++; break;
        }
      }
    }
  }

  // ---- v6: the three potion-only special areas (see SP_AB / SP_SKY / SP_MG). Fills this.special.
  buildSpecial(add) {
    const o = {};
    // stamp a geometry function over a box, then run the decor pass
    const stamp = (x0, z0, x1, z1, ylo, yhi, geo, decor) => add(Math.floor(x0), Math.floor(z0), Math.ceil(x1), Math.ceil(z1), ylo, (set, a0, b0, a1, b1) => {
      for (let x = a0; x <= a1; x++) for (let z = b0; z <= b1; z++) for (let y = ylo; y <= yhi; y++) { const id = geo(x, y, z); if (id >= 0) set(x, y, z, id); }
      if (decor) decor(set, a0, b0, a1, b1);
    });
    // true if (x, z) is at least r from every [x, z] point
    const far = (x, z, list, r) => list.every((p) => Math.hypot(x + 0.5 - p[0], z + 0.5 - p[1]) >= r);
    const xz = (p) => [p[0], p[2]];

    // -- Sunken Abyss
    const A = SP_AB, ab = { zone: 3, name: 'Sunken Abyss', x: A.x, z: A.z, r: A.R };
    const fAt = (x, z) => abFloor(Math.hypot(x + 0.5 - A.x, z + 0.5 - A.z), x, z);
    ab.floorY = abFloor(0, 0, 0) + 1;
    ab.arena = { x: A.x, y: ab.floorY, z: A.z, r: 12 };
    ab.vents = AB_VENTS.map(([x, z]) => [x + 0.5, fAt(x, z) + 1, z + 0.5]);
    ab.spawns = [];
    for (let k = 0; k < 10; k++) { const [x, z] = ringAt(A, 18 + k * 36, 17 + (k % 3) * 3.5).map(Math.floor); ab.spawns.push([x + 0.5, fAt(x, z) + 3, z + 0.5]); }
    ab.entrance = [AB_PATH.ax[0], SEA, AB_PATH.az[0]];
    const tEnd = [AB_PATH.ax[AB_PATH.n - 1] + AB_PATH.dx[AB_PATH.n - 1], AB_PATH.az[AB_PATH.n - 1] + AB_PATH.dz[AB_PATH.n - 1]];
    const keep = [...ab.vents.map(xz), ...ab.spawns.map(xz), ...AB_PILLARS, tEnd];
    const P = AB_PATH;
    stamp(Math.min(A.x - A.R - 5, P.x0), Math.min(A.z - A.R - 5, P.z0), Math.max(A.x + A.R + 5, P.x1), Math.max(A.z + A.R + 5, P.z1), 1, SEA + 2, abyssGeo, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x + 0.5 - A.x, z + 0.5 - A.z);
        if (d > A.R + 2) continue;
        const f = abFloor(d, x, z), c = abCeil(d, x, z);
        if (abyssGeo(x, f + 1, z) !== B.WATER) continue; // not an open hall column
        for (const p of AB_PILLARS) if (Math.hypot(x + 0.5 - p[0], z + 0.5 - p[1]) < 1.9) { for (let y = f + 1; y <= c; y++) set(x, y, z, (y - f) % 4 === 0 ? B.SEAGLASS : B.ABYSS_ROCK); }
        if (d < 13.5 || !far(x, z, keep, 2.6)) continue;
        const r = hash2(x, z, 150), r2 = hash2(x, z, 151);
        if (r < 0.045) { const h = 1 + (r2 * 3 | 0), cc = r2 < 0.5 ? B.CORAL_PINK : B.CORAL_ORANGE; for (let k = 1; k <= h && f + k < c - 1; k++) set(x, f + k, z, cc); }
        else if (r < 0.07) { set(x, f + 1, z, B.SEAGLASS); if (r2 > 0.6) set(x, f + 2, z, B.SEAGLASS); }
        else if (r < 0.08) set(x, f + 1, z, B.CRYS_CYAN);
        if (c - f > 5 && hash2(x, z, 152) < 0.035) { set(x, c, z, r2 < 0.5 ? B.SEAGLASS : B.GLOWMOSS); if (r2 > 0.7) set(x, c - 1, z, B.SEAGLASS); }
      }
      for (const [vx, vz] of AB_VENTS) { // bubble vents: a glowing vent block in a ring of sea glass
        const f = fAt(vx, vz);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(vx + i, f, vz + j, i || j ? B.SEAGLASS : B.BUBBLE_VENT);
      }
    });

    // -- Sky Isles
    const S = SP_SKY, sky = { zone: 4, name: 'Sky Isles', x: S.x, z: S.z, r: S.R };
    const AI = SKY_IS[0];
    sky.arena = { x: AI.x, y: AI.t + 1, z: AI.z, r: 12 };
    sky.islands = SKY_IS.map((I) => ({ x: I.x, y: I.t + 1, z: I.z, r: I.r }));
    sky.spawns = SKY_IS.slice(1).map((I) => { const a = Math.atan2(I.z - S.z, I.x - S.x), d = I.r + 3; return [I.x + Math.cos(a) * d, I.t + 2, I.z + Math.sin(a) * d]; }); // just off each island's outer edge
    for (let k = 0; k < 6; k++) { const [x, z] = ringAt(S, 30 + k * 60, 23); sky.spawns.push([x, AI.t - 3, z]); } // in the gaps between the islands
    const trees = [];
    SKY_IS.forEach((I) => { if (!I.i) return;
      const n = I.r >= 6 ? 2 : 1;
      for (let k = 0; k < n; k++) { const a = hash2(I.i, k, 165) * 360, [x, z] = ringAt(I, a, I.r * 0.45).map(Math.floor); trees.push([x, I.t + 1, z, I.t >= 71 ? 3 : 4, hash2(I.i, k, 166)]); }
    });
    const treeXZ = trees.map((t) => [t[0] + 0.5, t[2] + 0.5]);
    stamp(S.x - S.R, S.z - S.R, S.x + S.R, S.z + S.R, SKY_Y0, WH - 1, skyGeo, (set, x0, z0, x1, z1) => {
      for (const [x, y, z, th, r] of trees) blobTree(set, x, y, z, r < 0.3 ? B.WHITELOG : B.LOG, r < 0.3 ? B.LEAVES_GOLD : r < 0.6 ? B.LEAVES : B.LEAVES_DARK, th, 2);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const da = Math.hypot(x + 0.5 - AI.x, z + 0.5 - AI.z);
        if (da >= 13.2 && da < 14) { set(x, AI.t + 1, z, hash2(x, z, 167) < 0.12 ? B.LANTERN : B.FENCE); continue; } // arena rim
        skyGeo(x, SKY_Y0, z); // fills the column cache with the island over (x, z)
        const I = KC.I;
        if (!I || !I.i || KC.d > I.r - 1 || !far(x, z, treeXZ, 2.5)) continue;
        {
          const r = hash2(x, z, 168);
          if (r < 0.05) { set(x, I.t + 1, z, B.CRYS_CYAN); if (r < 0.02) set(x, I.t + 2, z, B.CRYS_CYAN); }
          else if (r < 0.1) set(x, I.t + 1, z, B.BLOOM);
          else if (r < 0.13) set(x, I.t + 1, z, B.FLOWERS);
        }
      }
    });
    { // launch ledge on the nearest mountain peak: a cobble platform, a banner pole and lanterns
      const [lx, lz] = S.launch;
      calcColumn(lx, lz, o);
      const h = o.h;
      add(lx - 3, lz - 3, lx + 3, lz + 3, h + 1, (set) => {
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
          set(lx + i, h, lz + j, Math.abs(i) === 2 || Math.abs(j) === 2 ? B.BRICK : (i + j) & 1 ? B.COBBLE : B.MARBLE);
          for (let y = h - 1; y > h - 12; y--) set(lx + i, y, lz + j, B.STONE, true);
          for (let y = h + 1; y <= h + 5; y++) set(lx + i, y, lz + j, B.AIR);
        }
        set(lx, h, lz, B.RUNE_WIND);
        column(set, lx + 2, h + 1, h + 4, lz + 2, B.FENCE);
        set(lx + 2, h + 5, lz + 2, B.LANTERN);
        set(lx + 1, h + 4, lz + 2, B.WOOL_BLUE); set(lx + 1, h + 3, lz + 2, B.WOOL_WHITE); set(lx + 1, h + 2, lz + 2, B.WOOL_BLUE);
        set(lx - 2, h + 1, lz - 2, B.LANTERN); set(lx + 2, h + 1, lz - 2, B.LANTERN); set(lx - 2, h + 1, lz + 2, B.LANTERN);
      });
      sky.launch = [lx + 0.5, h + 1, lz + 0.5];
    }

    // -- Magma Heart
    const M = SP_MG, mg = { zone: 7, name: 'Magma Heart', x: M.x, z: M.z, r: M.R, y: M.F + 1 };
    mg.arena = { x: M.x, y: M.F + 2, z: M.z, r: 12 };
    mg.spawns = [];
    [10, 45, 75, 110, 135, 165, 195, 240, 285, 345].forEach((a, k) => { const [x, z] = ringAt(M, a, 19.5 + (k % 2) * 4).map(Math.floor); mg.spawns.push([x + 0.5, M.F + 1, z + 0.5]); }); // clear of the pillars, streams and falls
    {
      const ex = Math.floor(MG_PATH.ax[0] + 2), ez = Math.floor(MG_PATH.az[0]);
      calcColumn(ex, ez, o);
      mg.entrance = [ex + 0.5, o.h + 1, ez + 0.5];
    }
    const Q = MG_PATH;
    const mkeep = [...mg.spawns.map(xz), ...MG_PILLARS];
    stamp(Math.min(M.x - M.R - 6, Q.x0), Math.min(M.z - M.R - 6, Q.z0), Math.max(M.x + M.R + 6, Q.x1), Math.max(M.z + M.R + 6, Q.z1), 1, 42, magmaGeo, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x + 0.5 - M.x, dz = z + 0.5 - M.z, d = Math.hypot(dx, dz);
        if (d < 17.5 || d > M.R + 2 || magmaGeo(x, M.F + 1, z) !== B.AIR || magmaGeo(x, M.F, z) === B.LAVA) continue;
        if (Math.abs(Math.atan2(dz, dx)) < 0.3 || !far(x, z, mkeep, 2.6)) continue; // keep the way in from the passage clear
        const c = mgCeil(d, x, z), r = hash2(x, z, 148), r2 = hash2(x, z, 149);
        if (r < 0.03) { const h = 1 + (r2 * 3 | 0); for (let k = 1; k <= h; k++) set(x, M.F + k, z, k === h && r2 > 0.5 ? B.MAGMA : B.BASALT); }
        else if (r < 0.04) set(x, M.F + 1, z, B.OBSIDIAN);
        if (hash2(x, z, 150) < 0.05 && magmaGeo(x, c, z) === B.AIR) { set(x, c, z, r2 < 0.3 ? B.GLOW : B.BASALT); if (r2 > 0.6) set(x, c - 1, z, B.MAGMA); }
      }
      // a heartstone arch and a warning brazier at the passage mouth
      const mx = Math.floor(Q.ax[0]) + 1, mz = Math.floor(Q.az[0]), my = mg.entrance[1];
      for (let k = 0; k <= 5; k++) { set(mx, my - 1 + k, mz - 3, B.HEARTSTONE); set(mx, my - 1 + k, mz + 3, B.HEARTSTONE); }
      for (let j = -3; j <= 3; j++) set(mx, my + 5, mz + j, j % 3 ? B.HEARTSTONE : B.MAGMA);
      set(mx + 1, my - 1, mz - 4, B.BASALT); set(mx + 1, my, mz - 4, B.BRAZIER_ON);
    });

    this.special = { abyss: ab, sky, magma: mg };
    // -- Battle Arena (a stage of its own, see SP_AR)
    {
      const A = SP_AR;
      stamp(A.x - A.S - 1, A.z - A.S - 1, A.x + A.S + 1, A.z + A.S + 1, A.F - 5, A.F + 9, arenaGeo, null);
      const spots = []; for (let k = 0; k < 5; k++) { const [x, z] = ringAt(A, 90 + (k - 2) * 24, 18); spots.push([x, A.F + 1, z]); }
      this.special.arena = { zone: -1, name: 'Battle Arena', x: A.x, z: A.z, r: A.R, y: A.F + 1, spots, center: [A.x, A.F + 1, A.z] };
    }

  }

  // 'abyss' | 'sky' | 'magma' | null: inside one of the special areas (walls, floors and tunnels included). Digging and
  // building should be blocked there. The sky volume is the whole open air around the islands, from below their
  // undersides up to the sky limit, so you cannot tower or bridge up to them.
  specialAt(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (y >= SKY_Y0 && Math.hypot(x + 0.5 - SP_SKY.x, z + 0.5 - SP_SKY.z) < SP_SKY.R) return 'sky';
    if (x > 1170 && z > 1170 && y >= SP_AR.F - 10 && Math.hypot(x + 0.5 - SP_AR.x, z + 0.5 - SP_AR.z) < SP_AR.S + 3) return 'arena';
    if (z > 1100 && abyssGeo(x, y, z) >= 0) return 'abyss';
    if (x < 440 && z > 1100 && magmaGeo(x, y, z) >= 0) return 'magma';
    return null;
  }
  // heat builds up inside the Magma Heart chamber and along its passage
  isHot(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (x < 320 || x > 440 || z < 1120 || z > 1210) return false;
    const id = magmaGeo(x, y, z);
    if (id < 0 || (_sk !== 2 && id !== B.LAVA)) return false;
    return Math.hypot(x + 0.5 - SP_MG.x, z + 0.5 - SP_MG.z) < SP_MG.R + 2 || _ss > 3;
  }
  // inside a Sunken Abyss bubble vent column (refills air)
  inVent(x, y, z) {
    if (z < 1190 || z > 1270) return false;
    for (const v of this.special.abyss.vents) if (Math.abs(x - v[0]) < 1.6 && Math.abs(z - v[2]) < 1.6 && y >= v[1] - 0.5 && y <= v[1] + 6 && Math.hypot(x - v[0], z - v[2]) <= 1.5) return true;
    return false;
  }

  buildShrine(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const mats = [B.COBBLE, B.LOG, B.SANDSTONE, B.BRICK, B.STONE, B.PACKED_ICE, B.CRYS_PINK, B.BASALT, B.VOID];
    const roofs = [B.ROOF, B.LEAVES_DARK, B.CLAY_RED, B.WOOL_BLUE, B.SPRUCE, B.SNOW, B.CRYS_CYAN, B.OBSIDIAN, B.OBSIDIAN];
    add(cx - 3, cz - 3, cx + 3, cz + 3, y, (set) => {
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        set(cx + i, y - 1, cz + j, (i + j) % 2 ? B.BRICK : B.MOSSY);
        if (Math.abs(i) === 2 && Math.abs(j) === 2) column(set, cx + i, y, y + 2, cz + j, mats[zone]);
        set(cx + i, y + 3, cz + j, Math.abs(i) === 2 || Math.abs(j) === 2 ? roofs[zone] : B.GLOW);
        if (Math.abs(i) <= 1 && Math.abs(j) <= 1) set(cx + i, y + 4, cz + j, roofs[zone]);
      }
      set(cx, y, cz, B.CHEST);
    });
    this.chest(cx, y, cz, zone);
  }

  buildRuin(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    add(cx - 5, cz - 5, cx + 5, cz + 5, y, (set) => {
      for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
        const d = Math.hypot(i, j);
        if (d < 5.4) set(cx + i, y - 1, cz + j, hash2(cx + i, cz + j, 60) < 0.5 ? B.MOSSY : B.COBBLE);
        if (d > 3.4 && d < 4.6 && !(Math.abs(i) < 2 && j > 0)) {
          const a = Math.atan2(j, i), hh = 2 + Math.floor((0.5 + 0.5 * Math.sin(a * 2 + cx)) * 6 + hash2(cx + i, cz + j, 61) * 1.5);
          for (let k = 0; k < hh; k++) set(cx + i, y + k, cz + j, k === 2 && hash2(cx + i, cz + j, 62) < 0.25 ? B.AIR : (hash2(cx + i, cz + j + k, 63) < 0.4 ? B.MOSSY : B.BRICK));
        }
      }
      set(cx, y, cz, B.CHEST); set(cx - 2, y, cz - 1, B.BONE); set(cx + 2, y, cz, B.CRATE);
    });
    this.chest(cx, y, cz, zone);
  }

  buildNode(s, y, add) {
    // signpost beside the crossroads, on the corner furthest from the roads
    let best = null; const o = {};
    for (const [i, j] of [[3, 3], [-3, 3], [3, -3], [-3, -3]]) { calcColumn(s.x + i, s.z + j, o); if (!best || o.rd > best[2]) best = [i, j, o.rd]; }
    const px = s.x + best[0], pz = s.z + best[1];
    add(px - 1, pz - 1, px + 1, pz + 1, y, (set) => { column(set, px, y, y + 2, pz, B.LOG); set(px, y + 3, pz, B.LANTERN); set(px + 1, y + 2, pz, B.PLANKS); set(px, y + 2, pz + 1, B.PLANKS); });
  }

  buildPyramid(s, y, add) {
    const { x: cx, z: cz } = s;
    add(cx - 15, cz - 15, cx + 15, cz + 15, y, (set, x0, z0, x1, z1) => {
      for (let k = 0; k <= 13; k++) {
        const r = 14 - k;
        for (let x = Math.max(x0, cx - r); x <= Math.min(x1, cx + r); x++) for (let z = Math.max(z0, cz - r); z <= Math.min(z1, cz + r); z++) {
          const e = Math.max(Math.abs(x - cx), Math.abs(z - cz)) === r;
          set(x, y + k, z, k === 13 ? B.GOLD : (e && (k % 4 === 3) ? B.CLAY_ORANGE : B.SANDSTONE));
        }
      }
      set(cx, y + 14, cz, B.CHEST);
    });
    this.chest(cx, y + 14, cz, 2);
  }

  buildLighthouse(s, y, add) {
    const { x: cx, z: cz } = s;
    add(cx - 4, cz - 4, cx + 4, cz + 4, y, (set) => {
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j);
        if (d < 4.6) set(cx + i, y - 1, cz + j, B.BRICK);
        if (d < 2.9) for (let k = 0; k < 15; k++) set(cx + i, y + k, cz + j, d > 1.6 || k > 12 ? (k < 2 ? B.BRICK : (Math.floor(k / 3) % 2 ? B.WOOL_RED : B.WOOL_WHITE)) : B.AIR);
        if (d < 3.9) set(cx + i, y + 15, cz + j, B.DARKPLANK);
        if (d >= 2.9 && d < 3.9) set(cx + i, y + 16, cz + j, B.FENCE);
        if (d < 2.3) { for (let k = 16; k <= 17; k++) set(cx + i, y + k, cz + j, d < 1.2 ? B.GLOW : B.GLASS); set(cx + i, y + 18, cz + j, B.ROOF); }
        if (d < 1.2) set(cx + i, y + 19, cz + j, B.ROOF);
      }
      set(cx, y, cz + 2, B.AIR); set(cx, y + 1, cz + 2, B.AIR);
    });
  }

  buildWreck(s, y0, add) {
    const { x: cx, z: cz } = s, y = SEA; // the hull is frozen into the lake ice
    add(cx - 10, cz - 5, cx + 10, cz + 5, y, (set) => {
      for (let i = -9; i <= 9; i++) {
        const hw = Math.abs(i) > 7 ? 1 : Math.abs(i) > 5 ? 2 : 3, tilt = i > 2 ? 1 : 0;
        for (let j = -hw; j <= hw; j++) {
          const side = Math.abs(j) === hw || Math.abs(i) === 9;
          set(cx + i, y + tilt, cz + j, B.DARKPLANK);
          if (side) { set(cx + i, y + 1 + tilt, cz + j, B.DARKPLANK); if (hash2(i, j, 5) > 0.35) set(cx + i, y + 2 + tilt, cz + j, B.DARKPLANK); }
          else if (i > 3 && hash2(i, j, 6) > 0.3) set(cx + i, y + 3 + tilt, cz + j, B.PLANKS);
        }
      }
      for (let k = 1; k <= 9; k++) set(cx - 2 + (k > 5 ? 1 : 0), y + k, cz, B.LOG);
      for (let k = 5; k <= 8; k++) for (let j = -2; j <= 2; j++) if (hash2(k, j, 7) > 0.3) set(cx - 1 + (k > 5 ? 1 : 0), y + k, cz + j, B.WOOL_WHITE);
      for (const [i, j, k] of [[-10, 2, 2], [-8, -4, 3], [5, 4, 4], [9, -3, 2], [0, -4, 2], [-4, 4, 1]]) column(set, cx + i, y + 1, y + k, cz + j, B.PACKED_ICE);
      fill(set, cx, y + 1, cz + 3, cx + 2, y + 3, cz + 3, B.AIR);
      set(cx + 1, y + 1, cz, B.CHEST); set(cx - 5, y + 1, cz + 1, B.BARREL); set(cx - 6, y + 1, cz - 1, B.CRATE);
    });
    this.chest(cx + 1, y + 1, cz, 5);
  }

  buildTemple(s, y, add) {
    const { x: cx, z: cz, zone, elem } = s;
    let ay = y; // standing level beside the altar pedestal
    if (elem === 'earth') {
      ay = y + 2;
      add(cx - 16, cz - 16, cx + 16, cz + 16, y, (set, x0, z0, x1, z1) => {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const i = x - cx, j = z - cz, m = Math.max(Math.abs(i), Math.abs(j));
          if (m <= 12) set(x, y, z, hash2(x, z, 90) < 0.45 ? B.MOSSY : B.BRICK);
          if (m <= 9) set(x, y + 1, z, m === 9 ? B.MOSSY : (hash2(x, z, 91) < 0.3 ? B.MOSSGRASS : B.MOSSY));
        }
        // four living pillars carrying a leaf vault with a skylight
        for (const [i, j] of [[-7, -7], [6, -7], [-7, 6], [6, 6]]) {
          fill(set, cx + i, y + 2, cz + j, cx + i + 1, y + 12, cz + j + 1, B.LOG);
          set(cx + i + (i < 0 ? 2 : -1), y + 4, cz + j + (j < 0 ? 1 : 0), B.RUNE_EARTH);
          set(cx + i + (i < 0 ? 1 : 0), y + 4, cz + j + (j < 0 ? 2 : -1), B.RUNE_EARTH);
        }
        for (let i = -11; i <= 11; i++) for (let j = -11; j <= 11; j++) {
          const d = Math.hypot(i, j);
          if (d > 11.5 || d < 3.2) continue;
          const yy = y + 13 - Math.floor(Math.max(0, d - 6) * 0.6);
          set(cx + i, yy, cz + j, hash2(cx + i, cz + j, 92) < 0.3 ? B.LEAVES_DARK : B.LEAVES, true);
          if (d > 7 && hash2(cx + i, cz + j, 93) < 0.5) set(cx + i, yy - 1, cz + j, B.LEAVES, true);
          if (d > 9.5 && hash2(cx + i, cz + j, 94) < 0.3) for (let k = 2; k < 2 + hash2(cx + i, cz + j, 95) * 5; k++) set(cx + i, yy - k, cz + j, B.LEAVES_DARK, true);
        }
        for (const [i, j] of [[-3, -12], [3, -12], [-3, 12], [3, 12], [-12, -3], [-12, 3], [12, -3], [12, 3]]) { column(set, cx + i, y + 1, y + 3, cz + j, B.MOSSY); set(cx + i, y + 4, cz + j, B.LANTERN); }
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y + 2, cz + j, (i + j) % 2 ? B.RUNE_EARTH : B.MOSSY);
        set(cx, y + 3, cz, B.ALTAR);
        for (const [i, j] of [[-4, -4], [4, -4], [-4, 4], [4, 4]]) set(cx + i, y + 2, cz + j, B.BLOOM);
      });
    } else if (elem === 'fire') {
      ay = y + 3;
      add(cx - 16, cz - 16, cx + 16, cz + 16, y, (set, x0, z0, x1, z1) => {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const m = Math.max(Math.abs(x - cx), Math.abs(z - cz));
          if (m <= 13) set(x, y, z, m === 13 ? B.CLAY_RED : B.SANDSTONE);
          if (m <= 11) set(x, y + 1, z, m === 11 ? B.CLAY_ORANGE : B.SANDSTONE);
          if (m <= 9) set(x, y + 2, z, m === 9 ? B.CLAY_RED : ((x + z) % 2 ? B.SANDSTONE : B.CLAY_ORANGE));
        }
        for (const [i, j] of [[-12, -12], [11, -12], [-12, 11], [11, 11]]) { fill(set, cx + i, y + 1, cz + j, cx + i + 1, y + 10, cz + j + 1, B.SANDSTONE); fill(set, cx + i, y + 11, cz + j, cx + i + 1, y + 11, cz + j + 1, B.GOLD); set(cx + i, y + 6, cz + j, B.RUNE_FIRE); set(cx + i + 1, y + 6, cz + j + 1, B.RUNE_FIRE); }
        const cols = [[-7, -4], [-7, 4], [7, -4], [7, 4], [-4, -7], [4, -7], [-4, 7], [4, 7]];
        for (const [i, j] of cols) { column(set, cx + i, y + 3, y + 8, cz + j, B.SANDSTONE); set(cx + i, y + 5, cz + j, B.CLAY_RED); }
        for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
          const m = Math.max(Math.abs(i), Math.abs(j));
          if (m === 7) set(cx + i, y + 9, cz + j, B.CLAY_RED);
          else if (m === 6 || m === 5) set(cx + i, y + 10, cz + j, m === 5 ? B.CLAY_ORANGE : B.SANDSTONE);
          else if (m === 4) set(cx + i, y + 11, cz + j, B.GOLD);
        }
        for (const [i, j] of [[-5, -5], [5, -5], [-5, 5], [5, 5]]) { set(cx + i, y + 3, cz + j, B.SANDSTONE); set(cx + i, y + 4, cz + j, B.MAGMA); }
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y + 3, cz + j, (i + j) % 2 ? B.RUNE_FIRE : B.GOLD);
        set(cx, y + 4, cz, B.ALTAR);
        set(cx, y + 13, cz, B.MAGMA); set(cx, y + 12, cz, B.GOLD);
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(cx + i, y + 12, cz + j, B.GOLD);
      });
    } else if (elem === 'water') {
      ay = y + 1;
      add(cx - 16, cz - 16, cx + 16, cz + 16, y, (set, x0, z0, x1, z1) => {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const i = x - cx, j = z - cz, d = Math.hypot(i, j);
          if (d >= 13.5) continue;
          const bridge = Math.abs(i) < 2 || Math.abs(j) < 2;
          if (d < 12.6) set(x, y - 1, z, B.MARBLE);
          if (d >= 5.5 && d < 9.5 && !bridge) set(x, y, z, B.WATER);
          else set(x, y, z, d >= 12.4 ? B.BRICK : (d < 5.5 && (i + j) % 2 === 0 ? B.CRYS_CYAN : B.MARBLE));
        }
        for (let a = 0; a < 12; a++) {
          const an = (a + 0.5) * Math.PI / 6, X = Math.round(cx + Math.cos(an) * 11), Z = Math.round(cz + Math.sin(an) * 11);
          column(set, X, y + 1, y + 7, Z, B.MARBLE); set(X, y + 8, Z, B.CRYS_CYAN);
          if (a % 3 === 1) column(set, Math.round(cx + Math.cos(an) * 9.9), y + 1, y + 6, Math.round(cz + Math.sin(an) * 9.9), B.WATER);
          for (let t = 0.12; t < 0.95; t += 0.07) {
            const r = 11 * (1 - t), yy = y + 8 + Math.round(5.5 * Math.sin(t * Math.PI / 2));
            set(Math.round(cx + Math.cos(an) * r), yy, Math.round(cz + Math.sin(an) * r), a % 2 ? B.GLASS : B.CRYS_CYAN);
          }
        }
        set(cx, y + 14, cz, B.GLOW);
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y + 1, cz + j, (i + j) % 2 ? B.RUNE_WATER : B.MARBLE);
        set(cx, y + 2, cz, B.ALTAR);
      });
    } else {
      ay = y + 1;
      add(cx - 16, cz - 16, cx + 16, cz + 16, y, (set, x0, z0, x1, z1) => {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const i = x - cx, j = z - cz, d = Math.hypot(i, j);
          if (d < 12.5) set(x, y, z, d > 11.3 || Math.abs(d - 6.5) < 0.6 ? B.BRICK : B.MARBLE);
        }
        // spiral of slender pillars, each a little taller than the last
        for (let a = 0; a < 8; a++) {
          const an = a * Math.PI / 4 + 0.39, X = Math.round(cx + Math.cos(an) * 9.6), Z = Math.round(cz + Math.sin(an) * 9.6), hh = 6 + a;
          column(set, X, y + 1, y + hh, Z, B.MARBLE); set(X, y + hh + 1, Z, B.GLOW);
          set(X, y + hh - 1, Z + (Z > cz ? -1 : 1), B.WOOL_WHITE); set(X, y + hh - 2, Z + (Z > cz ? -1 : 1), a % 2 ? B.WOOL_BLUE : B.WOOL_WHITE);
        }
        // floating rings and drifting stones
        for (let a = 0; a < 40; a++) {
          const an = a * Math.PI / 20;
          set(Math.round(cx + Math.cos(an) * 6.4), y + 9, Math.round(cz + Math.sin(an) * 6.4), a % 5 === 0 ? B.RUNE_WIND : B.MARBLE);
          if (a % 2 === 0) set(Math.round(cx + Math.cos(an) * 3.3), y + 12, Math.round(cz + Math.sin(an) * 3.3), B.WOOL_WHITE);
        }
        set(cx, y + 13, cz, B.GLOW); set(cx, y + 14, cz, B.CRYS_CYAN);
        for (let n = 0; n < 12; n++) {
          const an = n * 2.4 + 0.6, r = 13 + hash2(n, 3, 96) * 3, X = Math.round(cx + Math.cos(an) * r), Z = Math.round(cz + Math.sin(an) * r), yy = y + 5 + Math.floor(hash2(n, 5, 97) * 7);
          set(X, yy, Z, B.MARBLE); set(X, yy + 1, Z, n % 3 ? B.MARBLE : B.CRYS_CYAN); if (n % 2) set(X + 1, yy, Z, B.MARBLE);
        }
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y + 1, cz + j, (i + j) % 2 ? B.RUNE_WIND : B.MARBLE);
        set(cx, y + 2, cz, B.ALTAR);
      });
    }
    this.temples[elem] = { x: cx + 0.5, y: ay, z: cz + 0.5, zone, elem };
  }

  // ---- chunk generation
  genChunk(cx, cz) {
    const data = new Uint8Array(16 * 16 * WH);
    const col = this.colCache(cx, cz);
    const X0 = cx * 16, Z0 = cz * 16;
    const inCave = X0 + 16 > CGX && X0 < CGX + CGW && Z0 + 16 > CGZ && Z0 < CGZ + CGD;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const ci = x + z * 16, h = col.h[ci], zone = col.zone[ci], road = col.road[ci], lvl = col.lvl[ci], tag = col.tag[ci];
      const wx = X0 + x, wz = Z0 + z, ck = col.ck ? col.ck[ci] : 0;
      const wet = lvl > 0, beach = h <= SEA + 1;
      let top, sub, deep = B.STONE;
      switch (zone) {
        case 0: top = wet ? (h < SEA - 4 ? B.GRAVEL : B.SAND) : beach ? B.SAND : B.GRASS; sub = beach ? B.SAND : B.DIRT; break;
        case 1: top = wet ? (h < SEA - 4 ? B.GRAVEL : B.SAND) : beach ? B.SAND : (vnoise(wx / 9, wz / 9, 13) > 0.5 ? B.MOSSGRASS : B.GRASS); sub = beach ? B.SAND : B.DIRT; break;
        case 2:
          top = !wet && h > SEA + 2 && vnoise(wx / 11, wz / 11, 14) > 0.72 ? B.DRYGRASS : B.SAND; sub = B.SANDSTONE;
          if (top === B.SAND && !wet && h > SEA + 2 && !road && !col.flat[ci] && col.rd[ci] > 44 && !tag && vnoise(wx / 13, wz / 13, 23) > 0.74) top = B.QUICKSAND;
          break;
        case 3: top = h <= SEA + 2 ? (h < 11 ? B.GRAVEL : B.SAND) : B.GRASS; sub = h <= SEA + 2 ? B.SAND : B.DIRT; break;
        case 4: { const n = hash2(wx, wz, 7); top = h > 44 + n * 3 ? B.SNOW : h > 35 + n * 4 ? (n > 0.9 ? B.GRAVEL : B.STONE) : beach ? (wet ? B.GRAVEL : B.SAND) : B.GRASS; sub = h > 35 ? B.STONE : B.DIRT; break; }
        case 5: top = wet ? B.GRAVEL : (h > 33 ? B.SNOW : B.SNOWGRASS); sub = h > 33 ? B.SNOW : B.DIRT; break;
        case 6: top = wet ? B.SAND : B.TURF; sub = B.STONE; break;
        case 7: { const n = hash2(wx, wz, 8); top = n < 0.035 ? B.MAGMA : (vnoise(wx / 10, wz / 10, 15) > 0.6 ? B.ASH : B.BASALT); sub = B.BASALT; deep = B.BASALT; break; }
        case 9: { const n = hash2(wx, wz, 7); top = h > 47 + n * 3 ? B.SNOW : (n > 0.8 ? B.GRAVEL : n > 0.5 ? B.DEEPSTONE : B.STONE); sub = B.STONE; deep = B.DEEPSTONE; break; }
        default: { const n = hash2(wx, wz, 9); top = wet ? B.VOID : n < 0.025 ? B.OBSIDIAN : (vnoise(wx / 8, wz / 8, 16) > 0.55 ? B.VOIDGRASS : B.VOID); sub = B.VOID; deep = B.VOID; }
      }
      if (tag === TAG_GLACIER) { top = B.SNOW; sub = B.PACKED_ICE; } else if (tag === TAG_RIVER && h <= SEA + 1 && zone !== 7) top = h < SEA - 1 ? B.GRAVEL : B.SAND;
      if (road === 1) top = ROAD_TOP[zone];
      else if (col.city[ci] === 3 || col.city[ci] === 5) { top = wet ? B.GRAVEL : hash2(wx, wz, 41) < 0.25 ? B.MOSSY : B.BRICK; sub = B.STONE; }
      if ((ck & CK_TRENCH) && (ck & CK_PATH)) top = B.COBBLE;
      data[ci] = B.BEDROCK;
      const hs = h - 3;
      for (let y = 1; y <= hs; y++) data[ci + y * 256] = deep;
      for (let y = hs < 1 ? 1 : hs + 1; y < h; y++) data[ci + y * 256] = sub;
      if (tag === TAG_STRATA) {
        for (let y = 19; y < h; y++) data[ci + y * 256] = STRATA[y & 7];
        if (road !== 1) top = h >= 29 ? (hash2(wx, wz, 17) < 0.3 ? B.SAND : STRATA[h & 7]) : (wet ? B.GRAVEL : (h <= 21 && hash2(wx, wz, 18) < 0.4 ? B.GRASS : B.SAND));
      } else if (tag === TAG_CHASM) {
        for (let y = 3; y < h; y++) data[ci + y * 256] = (wx * 7 + y * 13 + wz * 5) % 29 === 0 ? B.CRYS_PURPLE : (y % 6 < 2 ? B.OBSIDIAN : B.STONE);
        if (road !== 1) top = h < 26 ? (hash2(wx, wz, 19) < 0.07 ? B.CRYS_CYAN : (h % 6 < 2 ? B.OBSIDIAN : B.STONE)) : top;
      } else if (tag === TAG_VOLCANO && road !== 1 && h > 31) {
        const a = Math.atan2(wz - VOLCANO[1], wx - VOLCANO[0]);
        top = h > 53 ? B.OBSIDIAN : (hash2(Math.floor(a * 16), 3, 20) < 0.22 && hash2(wx, wz, 21) < 0.8 ? B.MAGMA : (hash2(wx, wz, 22) < 0.2 ? B.ASH : B.BASALT));
      }
      data[ci + h * 256] = top;
      if (wet) {
        const f = col.fluid[ci] ? B.LAVA : B.WATER;
        for (let y = h + 1; y <= lvl; y++) data[ci + y * 256] = f;
        if (zone === 5 && f === B.WATER) data[ci + lvl * 256] = B.ICE;
      }
      if (inCave) {
        const cf = col.cf ? col.cf[ci] : 0;
        if (cf) { // hollow out the cavern, lay its floor, scatter single-column decor
          const cc = col.cc[ci], cw = col.cw[ci], n = hash2(wx, wz, 110), H = cc - cf;
          for (let y = cf + 1; y <= cc; y++) data[ci + y * 256] = B.AIR;
          const lake = cw && cf < cw;
          let fb = ck & CK_PATH ? B.COBBLE : (n < 0.14 ? B.GRAVEL : n > 0.9 ? B.GLOWMOSS : B.DEEPSTONE);
          if (lake) { fb = n < 0.5 ? B.GRAVEL : B.SAND; for (let y = cf + 1; y <= cw; y++) data[ci + y * 256] = B.WATER; }
          data[ci + cf * 256] = fb;
          if (hash2(wx, wz, 114) < 0.05) data[ci + (cc + 1) * 256] = hash2(wx, wz, 115) < 0.5 ? B.GLOWMOSS : CAVE_ORE[(n * 4) | 0];
          if (!lake && !(ck & (CK_PATH | CK_CLEAR))) {
            const r = hash2(wx, wz, 111), r2 = hash2(wx, wz, 112), b = ci + (cf + 1) * 256;
            if (ck & CK_SIDE) { if (r < 0.04 && H >= 4) { data[b] = B.FENCE; data[b + 256] = B.FENCE; data[b + 512] = B.LANTERN; } }
            else if (r < 0.03) { const t = 1 + Math.floor(r2 * Math.min(4, H - 3)); for (let k = 0; k < t; k++) data[b + k * 256] = k === t - 1 && r2 > 0.6 ? B.STONE : B.DEEPSTONE; }
            else if (r < 0.06 && H >= 6) { const t = 1 + Math.floor(r2 * 3); for (let k = 0; k < t; k++) data[ci + (cc - k) * 256] = B.DEEPSTONE; }
            else if (r < 0.08 && H >= 4) { data[b] = B.WHITELOG; data[b + 256] = B.GLOWSHROOM; }
            else if (r < 0.094) { const c = [B.CRYS_CYAN, B.CRYS_PURPLE, B.CRYS_PINK][(r2 * 3) | 0]; data[b] = c; if (r2 * 3 % 1 > 0.5) data[b + 256] = c; }
            else if (r < 0.112) { data[b] = CAVE_ORE[(r2 * 4) | 0]; if (r2 * 4 % 1 > 0.6 && H >= 4) data[b + 256] = CAVE_ORE[(r2 * 4) | 0]; }
            else if (r < 0.118) data[b] = B.MUSHROOM;
          }
        } else if (zone === 9 && wx > CGX && wz > CGZ && wx < CGX + CGW - 1 && wz < CGZ + CGD - 1) {
          // ore veins in the cavern walls (the caves are the mining map)
          const gi = (wx - CGX) + (wz - CGZ) * CGW, nf = CF[gi - 1] || CF[gi + 1] || CF[gi - CGW] || CF[gi + CGW];
          if (nf) {
            const r = hash2(wx, wz, 113);
            if (r < 0.2) { const y = nf + 1 + Math.floor(hash2(wx, wz, 116) * 3), ore = CAVE_ORE[(r * 20) | 0]; data[ci + y * 256] = ore; if (r < 0.07) data[ci + (y + 1) * 256] = ore; }
            else if (r < 0.26) data[ci + (nf + 2) * 256] = B.GLOWMOSS;
          }
        }
      }
      if (road >= 2) {
        const dy = col.deck[ci];
        data[ci + dy * 256] = DECK[zone];
        if (road === 3) {
          data[ci + (dy + 1) * 256] = RAIL[zone];
          const m = (((wx + wz) % 12) + 12) % 12;
          if (m === 0 || m === 6) for (let y = h + 1; y < dy; y++) data[ci + y * 256] = PILLAR[zone];
          if (m === 0) { data[ci + (dy + 2) * 256] = RAIL[zone]; data[ci + (dy + 3) * 256] = zone === 8 ? B.CRYS_PURPLE : zone === 6 ? B.CRYS_CYAN : B.LANTERN; }
        }
      }
    }
    const set = (x, y, z, id, soft) => {
      x -= X0; z -= Z0;
      if (x < 0 || x > 15 || z < 0 || z > 15 || y < 1 || y >= WH) return;
      const i = x + z * 16 + y * 256;
      if (soft && data[i] !== B.AIR) return;
      data[i] = id;
    };
    // vegetation / decor (scan margin so features crossing chunk borders match)
    for (let z = -4; z < 20; z++) for (let x = -4; x < 20; x++) {
      const wx = X0 + x, wz = Z0 + z;
      if (wx < 4 || wz < 4 || wx > WORLD - 5 || wz > WORLD - 5) continue;
      const r = hash2(wx, wz, 31);
      if (r > 0.06) continue;
      const cc = this.colCache(wx >> 4, wz >> 4), ci = (wx & 15) + (wz & 15) * 16;
      if (cc.flat[ci] || cc.road[ci] || cc.rd[ci] < 28 || (cc.ck && (cc.ck[ci] & CK_TRENCH))) continue;
      this.feature(set, wx, cc.h[ci] + 1, wz, cc.zone[ci], r, hash2(wx, wz, 32), cc.lvl[ci], cc.tag[ci]);
    }
    // landmark-sized features
    for (let mz = Math.floor((Z0 - 9) / MEGA); mz <= Math.floor((Z0 + 24) / MEGA); mz++) for (let mx = Math.floor((X0 - 9) / MEGA); mx <= Math.floor((X0 + 24) / MEGA); mx++) {
      const m = this.megaAt(mx, mz);
      if (m && m.x > X0 - 10 && m.x < X0 + 25 && m.z > Z0 - 10 && m.z < Z0 + 25) stampMega(set, m);
    }
    // keep the road corridor clear of overhanging foliage and rocks (3 blocks of headroom)
    for (let ci = 0; ci < 256; ci++) {
      const r = col.road[ci];
      if ((r === 1 || r === 2) && !col.flat[ci]) { const y0 = (r === 2 ? col.deck[ci] : col.h[ci]) + 1; for (let y = y0; y < y0 + 3; y++) data[ci + y * 256] = B.AIR; }
    }
    // structures
    const st = this.structGrid.get(key(cx, cz));
    if (st) {
      const X1 = X0 + 15, Z1 = Z0 + 15;
      const hard = (x, y, z, id, soft) => set(x, y, z, id, soft);
      for (const s of st) s.fn(hard, Math.max(s.x0, X0), Math.max(s.z0, Z0), Math.min(s.x1, X1), Math.min(s.z1, Z1));
    }
    // player edits
    const ed = this.edits.get(key(cx, cz));
    if (ed) for (const [i, id] of ed) data[i] = id;
    return data;
  }

  megaAt(mx, mz) {
    const k = (mx + 64) * 4096 + mz + 64;
    let m = this.megaCache.get(k);
    if (m !== undefined) return m;
    m = null;
    const x = mx * MEGA + 8 + Math.floor(hash2(mx, mz, 202) * (MEGA - 16)), z = mz * MEGA + 8 + Math.floor(hash2(mx, mz, 203) * (MEGA - 16));
    if (x > 50 && z > 50 && x < WORLD - 50 && z < WORLD - 50) {
      const c = this.colCache(x >> 4, z >> 4), ci = (x & 15) + (z & 15) * 16;
      const zone = c.zone[ci], wet = c.lvl[ci] > 0, h = c.h[ci], tag = c.tag[ci], r = hash2(mx, mz, 201);
      let ok = !c.flat[ci] && !c.road[ci] && c.rd[ci] > 100 && tag !== TAG_CHASM && tag !== TAG_VOLCANO && tag !== TAG_RIVER && !(tag === TAG_STRATA && h < 29);
      if (ok) { const st = STG[gidx(x, z)]; if (st) for (const s of st) if (Math.hypot(x - s.x, z - s.z) < s.r + 9) ok = false; }
      if (ok && specialNear(x, z)) ok = false;
      if (ok && x > CGX + 8 && z > CGZ + 8 && x < CGX + CGW - 8 && z < CGZ + CGD - 8) {
        for (let j = -6; j <= 6; j += 6) for (let i = -6; i <= 6; i += 6) if (CK[(x + i - CGX) + (z + j - CGZ) * CGW] & CK_MOUTH) ok = false;
      }
      if (ok) {
        let type = null;
        if (wet) { if (zone === 3 && r < 0.4 && h < SEA - 3) type = 'stack'; }
        else switch (zone) {
          case 0: type = r < 0.22 ? 'stones' : r < 0.5 ? 'bigoak' : null; break;
          case 1: type = r < 0.5 ? 'giant' : r < 0.8 ? 'shroom' : null; break;
          case 2: type = r < 0.3 ? 'arch' : r < 0.55 ? 'rocks' : null; break;
          case 3: type = h > SEA + 2 && r < 0.3 ? 'bigpalm' : null; break;
          case 4: type = r < 0.45 ? 'crag' : null; break;
          case 5: type = r < 0.55 ? 'spikes' : null; break;
          case 6: type = r < 0.65 ? 'cluster' : null; break;
          case 7: type = r < 0.45 ? 'columns' : null; break;
          case 9: type = r < 0.5 ? 'crag' : null; break;
          default: type = r < 0.6 ? 'spire' : null;
        }
        if (type) m = { x, z, y: h + 1, zone, type, s: hash2(mx, mz, 204) };
      }
    }
    if (this.megaCache.size > 6000) this.megaCache.clear();
    this.megaCache.set(k, m);
    return m;
  }

  // a bounce mushroom you can actually climb: a sprout cap in the ground throws you onto the cap (3 tall)
  // or onto a side shelf three blocks below the cap (taller ones)
  bounceFeature(set, x, y, z, th, dir) {
    bounceShroom(set, x, y, z, th);
    const [ux, uz] = DIRS4[dir], tall = th > 3;
    const px = tall ? x + ux * 4 - uz * 2 : x + ux * 3, pz = tall ? z + uz * 4 + ux * 2 : z + uz * 3;
    const c = this.colCache(px >> 4, pz >> 4), ci = (px & 15) + (pz & 15) * 16;
    if (c.road[ci] || c.flat[ci] || c.rd[ci] < 36 || c.lvl[ci] || Math.abs(c.h[ci] + 1 - y) > 1) return;
    if (tall) for (let d = 1; d <= 4; d++) for (let w = -1; w <= 1; w++) {
      if (d >= 3) set(x + ux * d - uz * w, y + th - 3, z + uz * d + ux * w, B.BOUNCE); else if (!w) set(x + ux * d, y + th - 3, z + uz * d, B.MUSHROOM, true);
    }
    set(px, c.h[ci], pz, B.BOUNCE); set(px, c.h[ci] + 1, pz, B.AIR); set(px, c.h[ci] + 2, pz, B.AIR);
  }

  feature(set, x, y, z, zone, r, r2, lvl, tag) {
    if (lvl) { // under water / lava
      if (zone === 3 && r < 0.03 && y > lvl - 9 && y < lvl) {
        const c = r2 < 0.5 ? B.CORAL_PINK : B.CORAL_ORANGE, n = 1 + (r2 * 7 % 3 | 0);
        for (let k = 0; k < n && y + k < lvl; k++) set(x, y + k, z, c);
        if (r2 > 0.6 && y + 1 < lvl) set(x + 1, y, z, r2 > 0.8 ? B.CORAL_PINK : B.CORAL_ORANGE, true);
      }
      return;
    }
    const t = 4 + (r2 * 3 | 0);
    switch (zone) {
      case 0:
        if (r < 0.0042) blobTree(set, x, y, z, B.LOG, r2 > 0.85 ? B.LEAVES_GOLD : B.LEAVES, t + (r2 > 0.6 ? 1 : 0), 2);
        else if (r < 0.0068) set(x, y, z, B.BLOOM);
        else if (r < 0.0082) set(x, y, z, B.FLOWERS);
        else if (r < 0.0094) outcrop(set, x, y, z, B.STONE, B.ORE_COPPER, r2);
        else if (r < 0.0100) { set(x, y, z, B.MOSSY); if (r2 > 0.5) set(x + 1, y, z, B.STONE); }
        break;
      case 1:
        if (r < 0.022) {
          if (r2 < 0.5) blobTree(set, x, y, z, B.LOG, B.LEAVES, t + 1, 2);
          else if (r2 < 0.7) blobTree(set, x, y, z, B.LOG, B.LEAVES_DARK, t + 5, 3);
          else if (r2 < 0.86) tallPine(set, x, y, z, B.LOG, B.SPRUCE, 8 + (r2 * 40 % 5 | 0));
          else blobTree(set, x, y, z, B.WHITELOG, B.LEAVES_GOLD, t + 2, 2);
        } else if (r < 0.026) { set(x, y, z, r2 > 0.5 ? B.LEAVES : B.LEAVES_DARK); if (r2 > 0.75) set(x, y + 1, z, B.LEAVES); }
        else if (r < 0.0295) set(x, y, z, B.BLOOM);
        else if (r < 0.031) outcrop(set, x, y, z, B.MOSSY, B.ORE_COPPER, r2);
        else if (r < 0.0325) { const dx = r2 > 0.5 ? 1 : 0; for (let k = -1; k <= 2; k++) set(x + dx * k, y, z + (1 - dx) * k, B.LOG, true); }
        else if (r < 0.034) { set(x, y, z, B.WHITELOG); set(x, y + 1, z, B.MUSHROOM); }
        else if (r < 0.039) this.bounceFeature(set, x, y, z, 3 + (r2 * 4 | 0), (r2 * 16) & 3);
        else if (r < 0.0425) { for (const [i, j] of [[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1]]) if (hash2(x + i, z + j, 36) < 0.75) set(x + i, y, z + j, B.WEB, true); if (r2 > 0.4) set(x, y + 1, z, B.WEB, true); }
        break;
      case 2:
        if (y <= SEA + 3 && r < 0.03) palmTree(set, x, y, z, 5 + (r2 * 3 | 0));
        else if (r < 0.004) { for (let k = 0; k < 1 + (r2 * 3 | 0); k++) set(x, y + k, z, B.CACTUS); if (r2 > 0.7) { set(x + 1, y + 1, z, B.CACTUS); set(x + 1, y + 2, z, B.CACTUS); } }
        else if (r < 0.0052) spire(set, x, y, z, tag === TAG_STRATA ? B.CLAY_RED : B.SANDSTONE, 2 + (r2 * 4 | 0), true);
        else if (r < 0.0064) { set(x, y, z, B.DEADWOOD); if (r2 > 0.5) set(x, y + 1, z, B.DEADWOOD); }
        else if (r < 0.0077) outcrop(set, x, y, z, B.SANDSTONE, B.ORE_IRON, r2);
        else if (r < 0.0081) { set(x, y, z, B.BONE); if (r2 > 0.5) set(x + 1, y, z, B.BONE); }
        break;
      case 3:
        if (r < 0.018) palmTree(set, x, y, z, 5 + (r2 * 3 | 0));
        else if (r < 0.023) set(x, y, z, B.BLOOM);
        else if (r < 0.025) outcrop(set, x, y, z, B.STONE, B.ORE_IRON, r2);
        else if (r < 0.027) set(x, y, z, B.FLOWERS);
        break;
      case 4:
        if (y < 45 && r < 0.009) { if (r2 > 0.6) tallPine(set, x, y, z, B.LOG, B.SPRUCE, 7 + (r2 * 30 % 4 | 0)); else pineTree(set, x, y, z, B.LOG, B.SPRUCE, t + 2); }
        else if (r > 0.009 && r < 0.012) spire(set, x, y, z, B.STONE, 1 + (r2 * 3 | 0), true);
        else if (r > 0.012 && r < 0.0145) outcrop(set, x, y, z, B.STONE, y > 39 ? B.ORE_SILVER : B.ORE_IRON, r2);
        else if (r > 0.0145 && r < 0.0165 && y < 38) set(x, y, z, B.BLOOM);
        break;
      case 5:
        if (r < 0.011) { if (r2 > 0.65) tallPine(set, x, y, z, B.LOG, B.SNOWLEAF, 7 + (r2 * 30 % 4 | 0)); else pineTree(set, x, y, z, B.LOG, B.SNOWLEAF, t + 2); }
        else if (r < 0.0135) spire(set, x, y, z, r2 > 0.5 ? B.ICE : B.PACKED_ICE, 2 + (r2 * 6 | 0), r2 > 0.4);
        else if (r < 0.0152) outcrop(set, x, y, z, B.STONE, B.ORE_SILVER, r2);
        else if (r < 0.016) { set(x, y, z, B.PACKED_ICE); set(x, y, z + 1, B.SNOW, true); }
        break;
      case 6:
        if (tag === TAG_CHASM && y < 24) { if (r < 0.045) spire(set, x, y, z, [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE, B.GLOW][(r2 * 4) | 0], 1 + ((r2 * 37) % 4 | 0), false); }
        else if (r < 0.012) spire(set, x, y, z, [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE][(r2 * 3) | 0], 2 + ((r2 * 37) % 8 | 0), r2 > 0.3);
        else if (r < 0.018) blobTree(set, x, y, z, B.WHITELOG, r2 > 0.5 ? B.CRYS_PINK : B.CRYS_CYAN, t, 2);
        else if (r < 0.0196) outcrop(set, x, y, z, B.STONE, B.ORE_GOLD, r2);
        else if (r < 0.021) set(x, y, z, B.BLOOM);
        break;
      case 7:
        if (r < 0.006) spire(set, x, y, z, B.BASALT, 2 + (r2 * 6 | 0), true);
        else if (r < 0.010) { for (let k = 0; k < t; k++) set(x, y + k, z, B.DEADWOOD); set(x + 1, y + t - 2, z, B.DEADWOOD); set(x - 1, y + t - 1, z, B.DEADWOOD); }
        else if (r < 0.0115) outcrop(set, x, y, z, B.BASALT, B.ORE_GOLD, r2);
        else if (r < 0.0128) outcrop(set, x, y, z, B.OBSIDIAN, B.ORE_VOID, r2);
        else if (r < 0.0136) { set(x, y - 1, z, B.MAGMA); set(x + 1, y, z, B.BASALT); set(x - 1, y, z, B.BASALT); set(x, y, z + 1, B.BASALT); set(x, y, z - 1, B.BASALT); }
        break;
      case 9:
        if (r < 0.006) spire(set, x, y, z, B.DEEPSTONE, 2 + (r2 * 5 | 0), true);
        else if (r < 0.012) outcrop(set, x, y, z, B.STONE, CAVE_ORE[(r2 * 4) | 0], r2);
        else if (r < 0.015 && y < 46) pineTree(set, x, y, z, B.LOG, B.SPRUCE, t + 2);
        break;
      default:
        if (r < 0.008) { for (let k = 0; k < t + 1; k++) set(x, y + k, z, B.DEADWOOD); set(x + 1, y + t - 1, z, B.DEADWOOD); set(x - 1, y + t, z, B.DEADWOOD); set(x, y + t - 2, z + 1, B.DEADWOOD); }
        else if (r < 0.013) spire(set, x, y, z, B.OBSIDIAN, 3 + (r2 * 8 | 0), true);
        else if (r < 0.016) spire(set, x, y, z, B.CRYS_PURPLE, 1 + (r2 * 3 | 0), false);
        else if (r < 0.018) outcrop(set, x, y, z, B.VOID, B.ORE_VOID, r2);
    }
  }

  // ---- block access
  chunk(cx, cz) {
    const k = key(cx, cz);
    let c = this.chunks.get(k);
    if (!c) {
      c = { cx, cz, data: this.genChunk(cx, cz), mesh: null, water: null, dirty: true, queued: false };
      this.chunks.set(k, c);
    }
    return c;
  }
  get(x, y, z) {
    if (y < 0) return B.BEDROCK;
    if (y >= WH || x < 0 || z < 0 || x >= WORLD || z >= WORLD) return B.AIR;
    return this.chunk(x >> 4, z >> 4).data[(x & 15) + (z & 15) * 16 + y * 256];
  }
  solid(x, y, z) {
    if (x < 0 || z < 0 || x >= WORLD || z >= WORLD) return true;
    return SOLID[this.get(x, y, z)] === 1;
  }
  set(x, y, z, id, record = true) {
    if (y < 1 || y >= WH || x < 0 || z < 0 || x >= WORLD || z >= WORLD) return;
    const cx = x >> 4, cz = z >> 4, c = this.chunk(cx, cz);
    const i = (x & 15) + (z & 15) * 16 + y * 256;
    c.data[i] = id;
    if (record) {
      const k = key(cx, cz);
      let m = this.edits.get(k); if (!m) { m = new Map(); this.edits.set(k, m); }
      m.set(i, id);
    }
    this.remeshNow(c);
    const lx = x & 15, lz = z & 15;
    const nb = (dx, dz) => { const n = this.chunks.get(key(cx + dx, cz + dz)); if (n && n.mesh !== null) this.remeshNow(n); };
    if (lx === 0) nb(-1, 0); if (lx === 15) nb(1, 0); if (lz === 0) nb(0, -1); if (lz === 15) nb(0, 1);
  }
  // highest solid block y at a column (for spawning), or -1
  surfaceY(x, z) {
    x = Math.floor(x); z = Math.floor(z);
    for (let y = WH - 2; y > 0; y--) if (this.solid(x, y, z)) return y;
    return -1;
  }
  // top-most standable y searching down from a given height
  groundBelow(x, y, z) {
    x = Math.floor(x); z = Math.floor(z);
    for (let yy = Math.min(WH - 2, Math.floor(y)); yy > 0; yy--) if (this.solid(x, yy, z)) return yy + 1;
    return 1;
  }
  exportEdits() {
    const o = {};
    for (const [k, m] of this.edits) { const a = []; for (const [i, id] of m) a.push(i, id); o[k] = a; }
    return o;
  }
  importEdits(o) {
    const touched = new Set(this.edits.keys());
    this.edits.clear();
    if (o) for (const k in o) { const m = new Map(), a = o[k]; for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); this.edits.set(+k, m); touched.add(+k); }
    // chunks that were generated before the edits arrived are rebuilt so saved edits always apply
    const redo = new Set();
    for (const k of touched) {
      const c = this.chunks.get(k);
      if (!c) continue;
      c.data = this.genChunk(c.cx, c.cz);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) { const n = this.chunks.get(key(c.cx + dx, c.cz + dz)); if (n && n.mesh !== null) redo.add(n); }
    }
    for (const c of redo) this.buildMesh(c);
  }
  reset() {
    for (const c of this.chunks.values()) this.dispose(c);
    this.chunks.clear(); this.queue.length = 0; this.lastC = null;
  }

  // ---- meshing
  dispose(c) {
    if (c.mesh) { this.scene.remove(c.mesh); c.mesh.geometry.dispose(); c.mesh = null; }
    if (c.water) { this.scene.remove(c.water); c.water.geometry.dispose(); c.water = null; }
  }
  remeshNow(c) { this.buildMesh(c); }
  // Baked light at a block cell: { sky: 0..1 (1 = open sky), block: 0..1 (glowing blocks nearby) }.
  // Reads the light grid the mesher stored for the chunk; falls back to a heightmap guess for unmeshed chunks.
  lightAt(x, y, z) {
    x = Math.floor(x); y = Math.floor(y); z = Math.floor(z);
    if (x < 0 || z < 0 || x >= WORLD || z >= WORLD || y >= WH) return { sky: 1, block: 0 };
    if (y < 0) return { sky: 0, block: 0 };
    const c = this.chunks.get(key(x >> 4, z >> 4));
    if (!c || !c.light) {
      if (!c) return { sky: 1, block: 0 };
      const info = chunkLightInfo(c);
      return { sky: y > info.hm[(x & 15) + (z & 15) * 16] ? 1 : 0.35, block: 0 };
    }
    let i = (x & 15) + (z & 15) * 16 + y * 256;
    if (OPAQUE[c.data[i]] && y < WH - 1) i += 256; // inside a block (sunk feet): use the cell above
    const v = c.light[i];
    return { sky: (v >> 4) / 15, block: Math.min(1, (v & 15) / LMAX_BLOCK) };
  }
  buildMesh(c) {
    if (!lightReady) initLight();
    // padded copy of the 3x3 chunk neighbourhood: x,z in -1..16, y in -1..WH (bedrock below, air above)
    const P = World._padL || (World._padL = new Uint8Array(PAD_N));
    const { cx, cz, data } = c;
    const X0 = cx * 16, Z0 = cz * 16;
    const nbs = [], nbc = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ncx = cx + dx, ncz = cz + dz;
      const n = ncx < 0 || ncz < 0 || ncx >= NCH || ncz >= NCH ? null : (dx === 0 && dz === 0 ? c : this.chunk(ncx, ncz));
      nbc.push(n); nbs.push(n ? n.data : null);
    }
    let maxY = 0;
    P.fill(B.BEDROCK, 0, 324); P.fill(B.AIR, (WH + 1) * 324);
    for (let y = 0; y < WH; y++) for (let z = -1; z <= 16; z++) {
      const nz = z < 0 ? 0 : z > 15 ? 2 : 1, lz = z & 15;
      let pi = (z + 1) * 18 + (y + 1) * 324;
      for (let x = -1; x <= 16; x++, pi++) {
        const nx = x < 0 ? 0 : x > 15 ? 2 : 1;
        const d = nbs[nx + nz * 3];
        const v = d ? d[(x & 15) + lz * 16 + y * 256] : B.AIR;
        P[pi] = v;
        if (v && y > maxY) maxY = y;
      }
    }
    // sky + block light for the padded cells (PS/PB, same layout as P); also stores c.light for lightAt
    const PS = World._padS || (World._padS = new Uint8Array(PAD_N)), PB = World._padB || (World._padB = new Uint8Array(PAD_N));
    const hasBlock = bakeLight(c, nbc, nbs, maxY, PS, PB);
    const S = MB_SOLID.reset(), W = MB_WATER.reset();
    const AOB = AO_BYTE, ts = 1 / ATLAS_N, eps = 0.0008;
    const a = [0, 0, 0, 0], ls = [0, 0, 0, 0], lb = [0, 0, 0, 0];
    for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const id = data[x + z * 16 + y * 256];
      if (!id) continue;
      const d = DEF[id];
      const trans = !d.opaque && !d.solid; // water / portal
      const pi = (x + 1) + (z + 1) * 18 + (y + 1) * 324;
      const self = LSELF[id];
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], FL = FACE_L[f];
        const ni = pi + FL.o, nb = P[ni];
        if (trans) { if (nb === id || OPAQUE[nb]) continue; if (id === B.WATER && nb !== B.AIR) continue; }
        else if (OPAQUE[nb]) continue;
        const tile = d.tiles[F.t];
        const u0 = (tile % ATLAS_N) * ts + eps, v0 = 1 - (Math.floor(tile / ATLAS_N) + 1) * ts + eps, us = ts - 2 * eps;
        const M = trans ? W : S;
        const base = M.nv;
        M.grow();
        const topLow = id === B.WATER && P[pi + 324] !== B.WATER ? 0.14 : 0;
        let w4 = self;
        if (trans) {
          // fluids: flat light from the cell in front; water stores its depth (0..0.5) in w, the portal glows (w = 1)
          const s0 = PS[ni], b0 = hasBlock ? PB[ni] : 0;
          for (let k = 0; k < 4; k++) { a[k] = 3; ls[k] = s0 * 4; lb[k] = b0 * 4; }
          if (id === B.WATER) { let dd = 1; while (dd < 8 && P[pi - dd * 324] === B.WATER) dd++; w4 = dd * 16; }
          else w4 = 255;
        } else {
          for (let k = 0; k < 4; k++) {
            // classic voxel AO (side1, side2, corner) + smooth light averaged over the open cells around the vertex
            const o = FL.k[k];
            const i1 = ni + o[0], i2 = ni + o[1], i3 = ni + o[2];
            const s1 = OPAQUE[P[i1]], s2 = OPAQUE[P[i2]], cn = s1 && s2 ? 1 : OPAQUE[P[i3]];
            a[k] = s1 && s2 ? 0 : 3 - s1 - s2 - cn;
            let n = 1, sv = PS[ni], bv = hasBlock ? PB[ni] : 0;
            if (!s1) { n++; sv += PS[i1]; if (hasBlock) bv += PB[i1]; }
            if (!s2) { n++; sv += PS[i2]; if (hasBlock) bv += PB[i2]; }
            if (!cn) { n++; sv += PS[i3]; if (hasBlock) bv += PB[i3]; }
            ls[k] = sv * 4 / n; lb[k] = bv * 4 / n;
            if (self) a[k] = 3;
          }
        }
        const pp = M.pos, uu = M.uv, ll = M.lit, nn = M.nrm;
        let p3 = base * 3, p2 = base * 2, p4 = base * 4;
        for (let k = 0; k < 4; k++, p3 += 3, p2 += 2, p4 += 4) {
          const C = F.c[k];
          pp[p3] = X0 + x + C[0]; pp[p3 + 1] = y + C[1] - (C[1] ? topLow : 0); pp[p3 + 2] = Z0 + z + C[2];
          uu[p2] = u0 + (k === 1 || k === 2 ? us : 0); uu[p2 + 1] = v0 + (k >= 2 ? us : 0);
          ll[p4] = AOB[a[k]]; ll[p4 + 1] = (ls[k] * 4.25 + 0.5) | 0; ll[p4 + 2] = Math.min(255, (lb[k] * LB_SCALE + 0.5) | 0); ll[p4 + 3] = w4;
          nn[p3] = FL.n[0]; nn[p3 + 1] = FL.n[1]; nn[p3 + 2] = FL.n[2];
        }
        // flip the quad diagonal toward the brighter pair so AO/light gradients stay symmetric
        const q0 = a[0] * 24 + ls[0] + lb[0], q1 = a[1] * 24 + ls[1] + lb[1], q2 = a[2] * 24 + ls[2] + lb[2], q3 = a[3] * 24 + ls[3] + lb[3];
        const ix = M.idx; let ii = M.ni;
        if (q0 + q2 < q1 + q3) { ix[ii++] = base + 1; ix[ii++] = base + 2; ix[ii++] = base + 3; ix[ii++] = base + 1; ix[ii++] = base + 3; ix[ii++] = base; }
        else { ix[ii++] = base; ix[ii++] = base + 1; ix[ii++] = base + 2; ix[ii++] = base; ix[ii++] = base + 2; ix[ii++] = base + 3; }
        M.ni = ii; M.nv = base + 4;
      }
    }
    this.dispose(c);
    const mk = (M, mat) => {
      if (!M.ni) return null;
      const g = M.geometry();
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      m.castShadow = mat === this.matSolid; m.receiveShadow = true;
      this.scene.add(m);
      return m;
    };
    c.mesh = mk(S, this.matSolid) || false;
    c.water = mk(W, this.matWater);
    if (c.water) c.water.renderOrder = 2;
    c.dirty = false; c.queued = false;
  }

  // Load/unload chunks around a focus point. budget = max meshes built this call. Returns remaining queue length.
  update(fx, fz, budget = 1) {
    const ccx = Math.floor(fx) >> 4, ccz = Math.floor(fz) >> 4, vd = this.viewDist;
    if (!this.lastC || this.lastC[0] !== ccx || this.lastC[1] !== ccz) {
      this.lastC = [ccx, ccz];
      const want = [];
      for (let dz = -vd; dz <= vd; dz++) for (let dx = -vd; dx <= vd; dx++) {
        const cx = ccx + dx, cz = ccz + dz;
        if (cx < 0 || cz < 0 || cx >= NCH || cz >= NCH || dx * dx + dz * dz > vd * vd + 2) continue;
        const c = this.chunks.get(key(cx, cz));
        if (!c || c.mesh === null) want.push([dx * dx + dz * dz, cx, cz]);
      }
      want.sort((a, b) => a[0] - b[0]);
      this.queue = want;
      for (const [k, c] of this.chunks) {
        const dx = c.cx - ccx, dz = c.cz - ccz;
        if (dx * dx + dz * dz > (vd + 3) * (vd + 3)) { this.dispose(c); this.chunks.delete(k); }
      }
      if (this.cols.size > 1400) this.cols.clear();
    }
    while (budget-- > 0 && this.queue.length) {
      const [, cx, cz] = this.queue.shift();
      const c = this.chunk(cx, cz);
      if (c.mesh === null) this.buildMesh(c);
    }
    return this.queue.length;
  }

  // Voxel ray cast (DDA). Returns {x,y,z, nx,ny,nz, id, dist} or null.
  raycast(ox, oy, oz, dx, dy, dz, maxD) {
    let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
    const sx = dx > 0 ? 1 : -1, sy = dy > 0 ? 1 : -1, sz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(1 / dx), tdy = Math.abs(1 / dy), tdz = Math.abs(1 / dz);
    let tx = dx === 0 ? 1e9 : ((dx > 0 ? x + 1 - ox : ox - x) * tdx);
    let ty = dy === 0 ? 1e9 : ((dy > 0 ? y + 1 - oy : oy - y) * tdy);
    let tz = dz === 0 ? 1e9 : ((dz > 0 ? z + 1 - oz : oz - z) * tdz);
    let nx = 0, ny = 0, nz = 0, t = 0;
    for (let i = 0; i < 200; i++) {
      const id = this.get(x, y, z);
      if (id && SOLID[id]) return { x, y, z, nx, ny, nz, id, dist: t };
      if (tx < ty && tx < tz) { t = tx; tx += tdx; x += sx; nx = -sx; ny = 0; nz = 0; }
      else if (ty < tz) { t = ty; ty += tdy; y += sy; nx = 0; ny = -sy; nz = 0; }
      else { t = tz; tz += tdz; z += sz; nx = 0; ny = 0; nz = -sz; }
      if (t > maxD) return null;
    }
    return null;
  }
}

const FACES = [
  { d: [1, 0, 0], c: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], s: 0.8, t: 1 },
  { d: [-1, 0, 0], c: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], s: 0.8, t: 1 },
  { d: [0, 1, 0], c: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], s: 1, t: 0 },
  { d: [0, -1, 0], c: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], s: 0.5, t: 2 },
  { d: [0, 0, 1], c: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], s: 0.65, t: 1 },
  { d: [0, 0, -1], c: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], s: 0.65, t: 1 },
];

// ---------------------------------------------------------------- lighting: baked voxel light + lit materials
// The mesher bakes per vertex: AO (classic side1/side2/corner), sky light (open sky = 15, flood-filled under
// cover, -1 per block, leaves -3) and block light (from glowing blocks, ~10 block reach). js/sky.js drives the
// uniforms in world.lightU and owns the scene lights/shadows.
const PAD_N = 18 * 18 * (WH + 2);
const LMAX_BLOCK = 11, LB_SCALE = 255 / (LMAX_BLOCK * 4);
const AO_BYTE = [0.5, 0.67, 0.83, 1].map((v) => Math.round(v * 255));
const LEAFY = [B.LEAVES, B.SPRUCE, B.SNOWLEAF, B.LEAVES_GOLD, B.LEAVES_DARK, B.PALMLEAF];
// fallback glow when a block definition has no `glow` (0..1); unknown `bright` blocks glow 0.5
const GLOW_DEFAULT = {
  [B.LAVA]: 1, [B.GLOW]: 1, [B.LANTERN]: 0.95, [B.MAGMA]: 0.55, [B.CRYS_PINK]: 0.6, [B.CRYS_CYAN]: 0.6, [B.CRYS_PURPLE]: 0.6,
  [B.PORTAL]: 0.8, [B.WAYSTONE]: 0.45, [B.ALTAR]: 0.45, [B.ORE_VOID]: 0.3, [B.GOLD]: 0.2,
  [B.RUNE_EARTH]: 0.4, [B.RUNE_FIRE]: 0.5, [B.RUNE_WATER]: 0.4, [B.RUNE_WIND]: 0.4,
};
const LCOST = new Uint8Array(N_BLOCKS), LEMIT = new Uint8Array(N_BLOCKS), LSELF = new Uint8Array(N_BLOCKS);
const FACE_L = [];
let lightReady = 0;
function initLight() {
  for (let i = 0; i < N_BLOCKS; i++) {
    const d = DEF[i];
    if (!d) { LCOST[i] = 1; continue; }
    LCOST[i] = d.opaque ? (LEAFY.includes(i) ? 3 : 0) : 1;
    const g = d.glow !== undefined ? +d.glow : GLOW_DEFAULT[i] !== undefined ? GLOW_DEFAULT[i] : d.bright ? 0.5 : 0;
    LEMIT[i] = g > 0 ? Math.max(2, Math.round(g * LMAX_BLOCK)) : 0;
    LSELF[i] = Math.round(255 * Math.min(1, d.bright ? Math.max(0.85, g) : g * 0.8));
  }
  for (const F of FACES) {
    const [dx, dy, dz] = F.d;
    const k = F.c.map((C) => {
      const ox = C[0] * 2 - 1, oy = (C[1] * 2 - 1) * 324, oz = (C[2] * 2 - 1) * 18;
      if (dx) return [oy, oz, oy + oz];
      if (dy) return [ox, oz, ox + oz];
      return [ox, oy, ox + oy];
    });
    FACE_L.push({ o: dx + dz * 18 + dy * 324, n: [dx * 127, dy * 127, dz * 127], k });
  }
  lightReady = 1;
}

// growable typed vertex buffers (reused between meshes)
class MeshBuf {
  constructor() { this.cap = 0; this.nv = 0; this.ni = 0; this.alloc(4096); }
  alloc(cap) {
    const o = this;
    const pos = new Float32Array(cap * 3), uv = new Float32Array(cap * 2), lit = new Uint8Array(cap * 4), nrm = new Int8Array(cap * 3), idx = new Uint32Array(cap * 1.5);
    if (o.cap) { pos.set(o.pos); uv.set(o.uv); lit.set(o.lit); nrm.set(o.nrm); idx.set(o.idx); }
    Object.assign(o, { pos, uv, lit, nrm, idx, cap });
  }
  reset() { this.nv = 0; this.ni = 0; return this; }
  grow() { if (this.nv + 4 > this.cap) this.alloc(this.cap * 2); }
  geometry() {
    const g = new THREE.BufferGeometry(), nv = this.nv;
    g.setAttribute('position', new THREE.BufferAttribute(this.pos.slice(0, nv * 3), 3));
    g.setAttribute('uv', new THREE.BufferAttribute(this.uv.slice(0, nv * 2), 2));
    g.setAttribute('normal', new THREE.BufferAttribute(this.nrm.slice(0, nv * 3), 3, true));
    g.setAttribute('lit', new THREE.BufferAttribute(this.lit.slice(0, nv * 4), 4, true));
    g.setIndex(new THREE.BufferAttribute(nv > 65535 ? this.idx.slice(0, this.ni) : Uint16Array.from(this.idx.subarray(0, this.ni)), 1));
    return g;
  }
}
const MB_SOLID = new MeshBuf(), MB_WATER = new MeshBuf();

// per-chunk heightmap (top opaque y, -1 = none) and emitter list [index, level, ...]; cached by data identity
function chunkLightInfo(n, force) {
  let a = n.lx;
  if (a && a.data === n.data && !force) return a;
  if (!a) a = n.lx = { data: null, hm: new Int8Array(256), em: [] };
  const d = n.data, hm = a.hm, em = a.em;
  hm.fill(-1); em.length = 0;
  for (let i = 0, N = d.length; i < N; i++) {
    const id = d[i];
    if (id === 0) continue;
    if (OPAQUE[id]) hm[i & 255] = i >> 8;
    const e = LEMIT[id];
    if (e) em.push(i, e);
  }
  a.data = d;
  return a;
}

// Flood-fill sky and block light over the 3x3 chunk neighbourhood (48 x 48 x WH grid), then copy the padded
// 18 x 18 window around chunk c into PS/PB (mesher layout) and the chunk interior into c.light (sky << 4 | block).
const LG = 48, LG2 = LG * LG;
let SKYG = null, BLKG = null, HMG = null;
const BK = []; for (let i = 0; i < 16; i++) BK.push([]);
function lightSpread(G, nbs, sky, yMax) {
  for (let L = 15; L >= 2; L--) {
    const q = BK[L];
    for (let qi = 0; qi < q.length; qi++) {
      const g = q[qi];
      if (G[g] !== L) continue;
      const y = (g / LG2) | 0, r = g - y * LG2, gz = (r / LG) | 0, gx = r - gz * LG;
      for (let s = 0; s < 6; s++) {
        let nx = gx, ny = y, nz = gz;
        if (s === 0) { if (gx === LG - 1) continue; nx++; } else if (s === 1) { if (gx === 0) continue; nx--; }
        else if (s === 2) { if (gz === LG - 1) continue; nz++; } else if (s === 3) { if (gz === 0) continue; nz--; }
        else if (s === 4) { if (y >= yMax) continue; ny++; } else { if (y === 0) continue; ny--; }
        const col = nx + nz * LG;
        if (sky && ny > HMG[col]) continue; // open sky: already full
        const d = nbs[(nx >> 4) + (nz >> 4) * 3];
        const cst = LCOST[d ? d[(nx & 15) + ((nz & 15) << 4) + (ny << 8)] : 0];
        if (!cst) continue;
        const nl = L - cst, ng = col + ny * LG2;
        if (nl < 1 || G[ng] >= nl) continue;
        G[ng] = nl;
        if (nl >= 2) BK[nl].push(ng);
      }
    }
    q.length = 0;
  }
}
function bakeLight(c, nbc, nbs, maxY, PS, PB) {
  if (!SKYG) { SKYG = new Uint8Array(LG2 * WH); BLKG = new Uint8Array(LG2 * WH); HMG = new Int8Array(LG2); }
  let HY = 0, nEm = 0;
  const infos = [];
  for (let j = 0; j < 9; j++) {
    const n = nbc[j], ox = (j % 3) * 16, oz = ((j / 3) | 0) * 16;
    if (!n) { for (let z = 0; z < 16; z++) HMG.fill(-1, ox + (oz + z) * LG, ox + (oz + z) * LG + 16); infos.push(null); continue; }
    const info = chunkLightInfo(n, n === c), hm = info.hm;
    infos.push(info);
    for (let z = 0; z < 16; z++) {
      const o = ox + (oz + z) * LG;
      for (let x = 0; x < 16; x++) { const h = hm[x + z * 16]; HMG[o + x] = h; if (h > HY) HY = h; }
    }
    nEm += info.em.length;
  }
  // ---- sky: seeds are covered cells next to an open-sky column, and the top of leaf canopies
  const sky = SKYG;
  sky.fill(0, 0, (HY + 1) * LG2);
  for (let gz = 0; gz < LG; gz++) for (let gx = 0; gx < LG; gx++) {
    const col = gx + gz * LG, h = HMG[col];
    if (h < 1) continue;
    const d = nbs[(gx >> 4) + (gz >> 4) * 3];
    if (!d) continue;
    const cb = (gx & 15) + ((gz & 15) << 4);
    const tc = LCOST[d[cb + (h << 8)]];
    if (tc > 1 && sky[col + h * LG2] < 15 - tc) { sky[col + h * LG2] = 15 - tc; BK[15 - tc].push(col + h * LG2); }
    let lo = h;
    if (gx > 0 && HMG[col - 1] < lo) lo = HMG[col - 1];
    if (gx < LG - 1 && HMG[col + 1] < lo) lo = HMG[col + 1];
    if (gz > 0 && HMG[col - LG] < lo) lo = HMG[col - LG];
    if (gz < LG - 1 && HMG[col + LG] < lo) lo = HMG[col + LG];
    for (let y = lo + 1; y < h; y++) {
      const cst = LCOST[d[cb + (y << 8)]];
      if (!cst) continue;
      // lit only if a horizontal neighbour is open sky at this height
      if (!((gx > 0 && HMG[col - 1] < y) || (gx < LG - 1 && HMG[col + 1] < y) || (gz > 0 && HMG[col - LG] < y) || (gz < LG - 1 && HMG[col + LG] < y))) continue;
      const g = col + y * LG2, lv = 15 - cst;
      if (sky[g] < lv) { sky[g] = lv; BK[lv].push(g); }
    }
  }
  lightSpread(sky, nbs, true, HY);
  // ---- block light from emitters that can reach the centre chunk
  let hasBlock = false, maxE = 0;
  // block light never needs to climb above the neighbourhood's highest block (air there is uniform)
  let yTop = WH - 1;
  if (nEm) {
    for (const info of infos) if (info) for (let k = 0; k < info.em.length; k += 2) { const ey = info.em[k] >> 8; if (ey > maxE) maxE = ey; }
    yTop = Math.min(WH - 1, Math.max(maxY, HY, maxE) + 2);
    BLKG.fill(0, 0, (yTop + 1) * LG2);
    for (let j = 0; j < 9; j++) {
      const info = infos[j];
      if (!info || !info.em.length) continue;
      const ox = (j % 3) * 16, oz = ((j / 3) | 0) * 16, em = info.em;
      for (let k = 0; k < em.length; k += 2) {
        const i = em[k], lv = em[k + 1];
        const gx = ox + (i & 15), gz = oz + ((i >> 4) & 15), y = i >> 8;
        const dist = Math.max(0, 15 - gx, gx - 32) + Math.max(0, 15 - gz, gz - 32);
        if (dist >= lv) continue;
        const g = gx + gz * LG + y * LG2;
        if (BLKG[g] < lv) { BLKG[g] = lv; BK[lv].push(g); hasBlock = true; }
      }
    }
    if (hasBlock) lightSpread(BLKG, nbs, false, yTop);
  }
  // ---- copy out
  const yLim = hasBlock ? yTop : Math.min(WH - 1, Math.max(maxY + 1, HY + 1));
  const L = c.light || (c.light = new Uint8Array(16 * 16 * WH));
  PS.fill(0, 0, 324); PB.fill(0, 0, 324);
  for (let y = 0; y <= yLim; y++) {
    const gy = y * LG2;
    for (let z = -1; z <= 16; z++) {
      let pi = (z + 1) * 18 + (y + 1) * 324, col = 15 + (z + 16) * LG;
      for (let x = -1; x <= 16; x++, pi++, col++) {
        const s = y > HMG[col] ? 15 : sky[col + gy], b = hasBlock ? BLKG[col + gy] : 0;
        PS[pi] = s; PB[pi] = b;
        if (x >= 0 && x < 16 && z >= 0 && z < 16) L[x + z * 16 + y * 256] = (s << 4) | b;
      }
    }
  }
  if (yLim < WH - 1) { PS.fill(15, (yLim + 2) * 324); PB.fill(0, (yLim + 2) * 324); L.fill(15 << 4, (yLim + 1) * 256); }
  else { PS.fill(15, (WH + 1) * 324); PB.fill(0, (WH + 1) * 324); }
  return hasBlock;
}

// Lit world materials: final = albedo x AO x (sky^2 x hemisphere ambient x face shade + sun x N.L x shadow x sky-visibility
// + block x warm torch) with self-lit glowing blocks; water adds depth tint, fresnel sky reflection and a sun glint.
function makeWorldMaterials(tex) {
  const U = {
    uSkyCol: { value: new THREE.Color(0.55, 0.6, 0.68) }, uGndCol: { value: new THREE.Color(0.34, 0.32, 0.28) },
    uTorch: { value: new THREE.Color(1.15, 0.78, 0.45) }, uMinAmb: { value: new THREE.Color(0.06, 0.065, 0.08) },
    uSunComp: { value: 1 }, uSelfK: { value: 1 }, uTime: { value: 0 },
    uSunDirW: { value: new THREE.Vector3(0.5, 0.8, 0.3).normalize() }, uSunCol: { value: new THREE.Color(1, 0.95, 0.85) },
    uHorizon: { value: new THREE.Color(0.6, 0.78, 0.95) },
    uLamp: { value: new THREE.Vector4(0, -999, 0, 0) }, uLampK: { value: 0 }, // a lamp the hero wears (helmets): position, strength; how dark it is (0 day .. 1 night)
  };
  const VS = [
    ['#include <common>', '#include <common>\nattribute vec4 lit;\nvarying vec4 vLit;\nvarying vec3 vWN;\nvarying vec3 vWP;'],
    ['#include <begin_vertex>', '#include <begin_vertex>\nvLit = lit; vWN = normal;'],
    ['#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;'],
  ];
  const FS_HEAD = `#include <common>
uniform vec3 uSkyCol, uGndCol, uTorch, uMinAmb, uSunDirW, uSunCol, uHorizon;
uniform float uSunComp, uSelfK, uTime, uLampK;
uniform vec4 uLamp;
varying vec4 vLit; varying vec3 vWN; varying vec3 vWP;`;
  const FS_LIGHT = `#include <aomap_fragment>
  float lAo = vLit.x, lSk = vLit.y, lBl = vLit.z;
  vec3 lN = normalize(vWN);
  float lSh = lN.y > 0.5 ? 1.0 : (lN.y < -0.5 ? 0.62 : (abs(lN.x) > 0.5 ? 0.86 : 0.76));
  vec3 lAmb = mix(uGndCol, uSkyCol, lN.y * 0.5 + 0.5) * lSh * (lSk * lSk) + uMinAmb;
  float lB = lBl * lBl * (3.0 - 2.0 * lBl);
  vec3 lLv = uLamp.xyz - vWP; float lLd = length(lLv);
  lB += uLamp.w * (1.0 - smoothstep(1.5, 10.0, lLd)) * (0.55 + 0.45 * max(dot(lN, lLv / max(lLd, 0.001)), 0.0)) * max(uLampK, 1.0 - lSk);
  reflectedLight.indirectDiffuse = diffuseColor.rgb * (lAmb + uTorch * lB) * lAo;
  reflectedLight.directDiffuse *= uSunComp * smoothstep(0.84, 1.0, lSk) * (0.5 + 0.5 * lAo);`;
  const OUT = 'vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;';
  const patch = (mat, water) => {
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      for (const [a, b] of VS) sh.vertexShader = sh.vertexShader.replace(a, b);
      let f = sh.fragmentShader.replace('#include <common>', FS_HEAD).replace('#include <aomap_fragment>', FS_LIGHT);
      if (!water) f = f.replace(OUT, OUT + '\n  outgoingLight = max(outgoingLight, diffuseColor.rgb * vLit.w * uSelfK);');
      else {
        f = f.replace('#include <color_fragment>', `#include <color_fragment>
  float wDep = vLit.w < 0.75 ? vLit.w * 2.0 : 0.0;
  diffuseColor.rgb *= mix(1.0, 0.55, wDep);
  diffuseColor.a = min(1.0, diffuseColor.a * mix(0.92, 1.3, wDep));`);
        f = f.replace(OUT, OUT + `
  float wSelf = step(0.75, vLit.w);
  outgoingLight = max(outgoingLight, diffuseColor.rgb * wSelf * uSelfK);
  {
    vec3 V = normalize(cameraPosition - vWP), N = normalize(vWN);
    if (N.y > 0.5) { vec2 rp = vWP.xz; N = normalize(vec3(sin(rp.x * 1.9 + rp.y * 0.7 + uTime * 1.3) * 0.07 + sin(rp.y * 3.1 - uTime * 1.7) * 0.04, 1.0, cos(rp.y * 1.7 + rp.x * 0.5 - uTime * 1.1) * 0.07)); }
    float vis = smoothstep(0.7, 0.98, vLit.y) * (1.0 - wSelf);
    float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0) * vis;
    outgoingLight = mix(outgoingLight, uHorizon, fr * 0.45);
    float sp = pow(max(dot(N, normalize(uSunDirW + V)), 0.0), 120.0) * vis;
    outgoingLight += uSunCol * sp * 2.0;
    diffuseColor.a = min(1.0, diffuseColor.a + sp + fr * 0.3);
  }`);
      }
      sh.fragmentShader = f;
    };
    mat.customProgramCacheKey = () => (water ? 'aod-water-lit' : 'aod-solid-lit');
    return mat;
  };
  const solid = patch(new THREE.MeshLambertMaterial({ map: tex }), false);
  solid.shadowSide = THREE.FrontSide; // voxel meshes have no back faces: cast from the faces the light sees
  const water = patch(new THREE.MeshLambertMaterial({ map: tex, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide }), true);
  return { solid, water, U };
}

// ---------------------------------------------------------------- surface themes & features
const MEGA = 48;
const ROAD_TOP = [B.PATH, B.PATH, B.CLAY_ORANGE, B.PATH, B.COBBLE, B.PATH, B.MARBLE, B.BRICK, B.OBSIDIAN, B.COBBLE];
const DECK = [B.PLANKS, B.PLANKS, B.PLANKS, B.PLANKS, B.COBBLE, B.DARKPLANK, B.MARBLE, B.BRICK, B.OBSIDIAN, B.COBBLE];
const RAIL = [B.FENCE, B.FENCE, B.FENCE, B.FENCE, B.BRICK, B.FENCE, B.CRYS_PINK, B.BASALT, B.VOID, B.BRICK];
const PILLAR = [B.LOG, B.LOG, B.LOG, B.LOG, B.BRICK, B.LOG, B.MARBLE, B.BASALT, B.VOID, B.BRICK];
const CAVE_ORE = [B.ORE_COPPER, B.ORE_IRON, B.ORE_SILVER, B.ORE_GOLD];
// points on a circle (integer offsets)
function ringPts(n, d, off = 0.39) {
  const a = [];
  for (let i = 0; i < n; i++) a.push([Math.round(Math.cos(i * 2 * Math.PI / n + off) * d), Math.round(Math.sin(i * 2 * Math.PI / n + off) * d)]);
  return a;
}
// which side of a small site its set piece goes on: away from the road that enters it
function backSide(s) {
  if (s.back) return s.back;
  const opp = { n: 's', s: 'n', e: 'w', w: 'e' }, e = s.entry || 's', used = s.exits || [];
  for (const c of [opp[e], e === 'n' || e === 's' ? 'e' : 'n', e === 'n' || e === 's' ? 'w' : 's']) if (!used.includes(c)) return c;
  return opp[e];
}
// true where a road enters or leaves a site (keep those approaches clear)
function approach(s, dx, dz) {
  for (const k of [s.entry, ...(s.exits || [])]) {
    const v = DIR8[k]; if (!v) continue;
    if (dx * v[0] + dz * v[1] > 4 && Math.abs(dx * v[1] - dz * v[0]) < 3.6) return true;
  }
  return false;
}
// giant mushroom with a bouncy cap (jump pad)
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
function bounceShroom(set, x, y, z, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, B.WHITELOG);
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) if (Math.abs(i) + Math.abs(j) < 4) { set(x + i, y + th, z + j, B.BOUNCE); if (Math.abs(i) === 2 || Math.abs(j) === 2) set(x + i, y + th - 1, z + j, B.MUSHROOM, true); }
}
const STRATA = [B.CLAY_RED, B.CLAY_RED, B.SANDSTONE, B.CLAY_ORANGE, B.CLAY_ORANGE, B.SANDSTONE, B.CLAY_RED, B.SANDSTONE];

function pineTree(set, x, y, z, trunk, leaf, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
  for (let k = 2; k <= th; k++) {
    const rr = k === th ? 0 : ((th - k) % 2 === 0 ? 1 : 2);
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) if (Math.abs(i) + Math.abs(j) <= rr + (rr > 1 ? 1 : 0)) set(x + i, y + k, z + j, leaf, true);
  }
  set(x, y + th + 1, z, leaf, true);
}
function tallPine(set, x, y, z, trunk, leaf, th) {
  for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
  for (let k = 3; k <= th; k++) {
    const lv = th - k, rr = lv === 0 ? 0 : Math.min(3, 1 + (lv >> 1)) - (lv % 2 === 0 ? 1 : 0);
    for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) if (Math.abs(i) + Math.abs(j) <= rr + (rr > 1 ? 1 : 0)) set(x + i, y + k, z + j, leaf, true);
  }
  set(x, y + th + 1, z, leaf, true);
}
function spire(set, x, y, z, id, hgt, fat) {
  for (let k = 0; k < hgt; k++) set(x, y + k, z, id);
  if (fat) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < hgt * (0.3 + 0.4 * hash2(x + i, z + j, 5)); k++) set(x + i, y + k, z + j, id);
}
// ore outcrop: a small surface vein / boulder
function outcrop(set, x, y, z, rock, ore, r2) {
  set(x, y - 1, z, ore); set(x, y, z, ore);
  const n = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  for (let q = 0; q < 4; q++) {
    const hq = hash2(x + n[q][0], z + n[q][1], 34);
    if (hq < 0.7) { set(x + n[q][0], y - 1, z + n[q][1], hq < 0.3 ? ore : rock); if (hq < 0.45) set(x + n[q][0], y, z + n[q][1], hq < 0.18 ? ore : rock); }
  }
  if (r2 > 0.55) set(x, y + 1, z, r2 > 0.8 ? ore : rock);
}
function blob(set, cx, cy, cz, rx, ry, rz, idf) {
  for (let j = -Math.ceil(rz); j <= rz; j++) for (let i = -Math.ceil(rx); i <= rx; i++) for (let k = -Math.ceil(ry); k <= ry; k++) {
    if ((i * i) / (rx * rx) + (k * k) / (ry * ry) + (j * j) / (rz * rz) <= 1) set(cx + i, cy + k, cz + j, idf(cx + i, cy + k, cz + j));
  }
}
function stampMega(set, m) {
  const { x, y, z, s } = m;
  const hh = (a, b) => hash2(x * 31 + a, z * 17 + b, 205);
  switch (m.type) {
    case 'giant': { // giant tree
      const th = 13 + (s * 7 | 0);
      for (let k = -2; k < th; k++) {
        set(x, y + k, z, B.LOG);
        if (k < th - 4) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + k, z + j, B.LOG);
        if (k < 2) for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1], [2, 0], [-2, 0], [0, 2], [0, -2]]) if (k < 1 || hh(i, j) < 0.5) set(x + i, y + k, z + j, B.LOG);
      }
      for (let t = 1; t <= 3; t++) { set(x + t + 1, y + th - 6 + (t >> 1), z, B.LOG); set(x - t - 1, y + th - 4 + (t >> 1), z, B.LOG); set(x, y + th - 5 + (t >> 1), z + t + 1, B.LOG); set(x, y + th - 7 + (t >> 1), z - t - 1, B.LOG); }
      for (let k = -4; k <= 4; k++) {
        const R = 6.6 * Math.sqrt(Math.max(0, 1 - (k * k) / 22));
        for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
          const d = Math.hypot(i, j);
          if (d < R && (d < R - 1.2 || hash2(x + i, z + j, k + 40) > 0.3)) set(x + i, y + th + k, z + j, hash2(x + i, z + j, k + 60) < 0.25 ? B.LEAVES_DARK : B.LEAVES, true);
        }
      }
      break;
    }
    case 'bigoak': {
      const th = 8 + (s * 3 | 0), leaf = s > 0.7 ? B.LEAVES_GOLD : B.LEAVES;
      for (let k = -1; k < th; k++) { set(x, y + k, z, B.LOG); if (k < 3) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + k, z + j, B.LOG); }
      for (let k = -2; k <= 3; k++) {
        const R = 5.2 * Math.sqrt(Math.max(0, 1 - (k * k) / 11));
        for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) { const d = Math.hypot(i, j); if (d < R && (d < R - 1.2 || hash2(x + i, z + j, k + 40) > 0.3)) set(x + i, y + th + k, z + j, leaf, true); }
      }
      break;
    }
    case 'shroom': { // giant mushroom
      const th = 6 + (s * 4 | 0);
      for (let k = -1; k < th; k++) { set(x, y + k, z, B.WHITELOG); if (k < 2) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(x + i, y + k, z + j, B.WHITELOG); }
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j);
        if (d < 4.6) set(x + i, y + th, z + j, d >= 3.2 ? B.BOUNCE : B.MUSHROOM, true);
        if (d < 3.2) set(x + i, y + th + 1, z + j, B.BOUNCE, true);
        if (d >= 3.6 && d < 4.6) set(x + i, y + th - 1, z + j, B.MUSHROOM, true);
      }
      break;
    }
    case 'stones': { // standing stones
      for (let a = 0; a < 8; a++) {
        const X = Math.round(x + Math.cos(a * Math.PI / 4 + 0.39) * 5.2), Z = Math.round(z + Math.sin(a * Math.PI / 4 + 0.39) * 5.2), H = 3 + (hh(a, 1) * 2 | 0);
        for (let k = -2; k < H; k++) set(X, y + k, Z, hh(a, k) < 0.4 ? B.MOSSY : B.STONE);
        if (a % 2 === 0) { const X2 = Math.round(x + Math.cos((a + 1) * Math.PI / 4 + 0.39) * 5.2), Z2 = Math.round(z + Math.sin((a + 1) * Math.PI / 4 + 0.39) * 5.2); for (let t = 0; t <= 4; t++) set(Math.round(lerp(X, X2, t / 4)), y + 4, Math.round(lerp(Z, Z2, t / 4)), B.STONE); }
      }
      set(x, y - 1, z, B.MOSSY); set(x, y, z, B.MOSSY); set(x + 1, y, z, B.BLOOM); set(x - 1, y, z + 1, B.BLOOM);
      break;
    }
    case 'arch': { // desert rock arch
      const ax = s > 0.5 ? 1 : 0, az = 1 - ax, H = 7 + (s * 30 % 3 | 0);
      for (let t = -6; t <= 6; t++) for (let w = -1; w <= 1; w++) {
        const X = x + ax * t + az * w, Z = z + az * t + ax * w, leg = Math.abs(t) >= 4;
        const k0 = leg ? -3 : H - 2 + (Math.abs(t) === 3 ? -1 : 0), k1 = H - (Math.abs(t) === 6 ? 2 : 0) + (Math.abs(w) === 1 ? -1 : 0);
        for (let k = k0; k <= k1; k++) set(X, y + k, Z, STRATA[(y + k) & 7]);
      }
      break;
    }
    case 'rocks': {
      const idf = (X, Y) => STRATA[Y & 7];
      blob(set, x, y + 1, z, 3.6, 3.4, 3.2, idf); blob(set, x + 3, y, z + 2, 2.5, 2.2, 2.6, idf); blob(set, x - 2, y, z - 3, 2.2, 1.8, 2.2, idf);
      break;
    }
    case 'bigpalm': {
      for (const [i, j, t] of [[0, 0, 9], [3, 2, 7], [-2, 3, 6]]) palmTree(set, x + i, y, z + j, t);
      set(x + 1, y, z - 2, B.BLOOM); set(x - 3, y, z, B.FLOWERS);
      break;
    }
    case 'stack': { // sea stack rising out of the water
      const top = SEA + 5 + (s * 6 | 0);
      for (let k = y - 2; k <= top; k++) {
        const R = 3.1 - 1.4 * (k - y) / (top - y) + (k === top ? -0.3 : 0);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i + 0.3 * Math.sin(k), j) < R) set(x + i, k, z + j, k === top ? B.GRASS : (k > top - 2 ? B.DIRT : (hh(i + k, j) < 0.2 ? B.MOSSY : B.STONE)));
      }
      set(x, top + 1, z, B.LEAVES); set(x + 1, top + 1, z, B.BLOOM, true);
      break;
    }
    case 'crag': { // boulder pile with ore
      const ore = y > 39 ? B.ORE_SILVER : B.ORE_IRON;
      const idf = (X, Y, Z) => (hash2(X + Y * 7, Z, 206) < 0.14 ? ore : (hash2(X, Z + Y * 5, 207) < 0.2 ? B.GRAVEL : B.STONE));
      blob(set, x, y + 1, z, 3.4, 3.6, 3.2, idf); blob(set, x + 3, y, z - 2, 2.4, 2.4, 2.6, idf); blob(set, x - 3, y - 1, z + 2, 2.6, 2.2, 2.4, idf);
      break;
    }
    case 'spikes': { // ice spike field
      const n = 5 + (s * 4 | 0);
      for (let q = 0; q < n; q++) {
        const a = hh(q, 2) * 6.283, d0 = q === 0 ? 0 : 2 + hh(q, 3) * 4.5, bx = Math.round(x + Math.cos(a) * d0), bz = Math.round(z + Math.sin(a) * d0);
        const H = q === 0 ? 13 + (s * 6 | 0) : 4 + (hh(q, 4) * 10 | 0);
        for (let k = -3; k < H; k++) {
          const id = k < H * 0.5 ? B.PACKED_ICE : B.ICE;
          set(bx, y + k, bz, id);
          if (k < H * 0.55) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(bx + i, y + k, bz + j, id);
          if (k < H * 0.25) for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) set(bx + i, y + k, bz + j, id);
        }
      }
      break;
    }
    case 'cluster': { // giant crystal cluster
      const n = 4 + (s * 4 | 0), cols = [B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE];
      for (let q = 0; q < n; q++) {
        const a = hh(q, 2) * 6.283, d0 = q === 0 ? 0 : 1.5 + hh(q, 3) * 3, bx = x + Math.cos(a) * d0, bz = z + Math.sin(a) * d0;
        const H = q === 0 ? 14 + (s * 7 | 0) : 5 + (hh(q, 4) * 10 | 0), lx = q === 0 ? 0.08 : Math.cos(a) * 0.32, lz = q === 0 ? -0.06 : Math.sin(a) * 0.32, id = cols[(q + (s * 3 | 0)) % 3];
        for (let k = -3; k < H; k++) {
          const X = Math.round(bx + lx * k), Z = Math.round(bz + lz * k);
          set(X, y + k, Z, id);
          if (k < H * 0.7) { set(X + 1, y + k, Z, id); set(X, y + k, Z + 1, id); }
          if (k < H * 0.4) { set(X + 1, y + k, Z + 1, id); if (q === 0) { set(X - 1, y + k, Z, id); set(X, y + k, Z - 1, id); } }
        }
      }
      break;
    }
    case 'columns': { // basalt columns around a magma vent
      for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
        const d = Math.hypot(i, j);
        if (d > 5.2) continue;
        const H = Math.round((5.6 - d) * 1.5 + hh(i >> 1, j >> 1) * 2.4) - (d < 1.5 ? 3 : 0);
        for (let k = -3; k < H; k++) set(x + i, y + k, z + j, d < 1.5 && k === H - 1 ? B.MAGMA : B.BASALT);
      }
      break;
    }
    default: { // 'spire': obsidian fang with a crystal tip
      const H = 12 + (s * 9 | 0);
      for (let k = -3; k < H; k++) {
        const R = 3.2 * (1 - k / H);
        for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) if (Math.hypot(i - 0.05 * k, j) <= R) set(x + i + Math.round(0.08 * k), y + k, z + j, k >= H - 2 ? B.CRYS_PURPLE : (k < 1 ? B.VOID : B.OBSIDIAN));
      }
      for (let q = 0; q < 3; q++) { const a = hh(q, 6) * 6.283, X = Math.round(x + Math.cos(a) * 3.4), Z = Math.round(z + Math.sin(a) * 3.4); for (let k = -1; k < 2 + (hh(q, 7) * 3 | 0); k++) set(X, y + k, Z, B.CRYS_PURPLE); }
    }
  }
}

// Colour used on the map for a column.
// ---------------------------------------------------------------- the walled city: column builders
// (dx, dz) = offset from the city centre, (X, Z) = world column, y = first air layer of the city (ground block y - 1)
function cityCol(set, dx, dz, X, Z, y) {
  const adx = dx < 0 ? -dx : dx, adz = dz < 0 ? -dz : dz, od = octD(dx, dz);
  if (od >= C_R) return;
  const G = y - 1, WT = G + 10; // WT: top block of the curtain wall (the wall walk)
  const ns = adz >= adx, p = ns ? dx : dz, al = ns ? adz : adx, ap = p < 0 ? -p : p;
  // ---- paving: castle plaza, ring road, street curbs and the castle square
  if (od < C_WALL0) {
    if (od < 25) set(X, G, Z, ap <= 1 || adx === adz ? B.MARBLE : Math.floor(od) % 6 === 0 ? B.BRICK : B.COBBLE);
    else if (od < 29) set(X, G, Z, od < 26 || od >= 28 ? B.BRICK : B.PATH);
    else if (ap === 3) set(X, G, Z, B.COBBLE);
    if (dx >= -17 && dx <= 17 && dz >= 29 && dz <= 46) set(X, G, Z, dx === -17 || dx === 17 || dz === 46 ? B.BRICK : ((Math.floor((dx + 18) / 3) + Math.floor(dz / 3)) & 1) ? B.COBBLE : B.PATH);
  }
  // ---- gatehouses, towers, curtain wall, wall stairs
  if (ap <= 6 && al >= 62 && al < C_MOAT0) gateCol(set, X, Z, ap, al, y);
  else {
    const gt = Math.hypot(ap - 9.5, al - 67.5);
    const a = adx > adz ? adx : adz, b = adx > adz ? adz : adx, vt = Math.hypot(a - 68, b - 28.17);
    if (gt < 4.6) towerCol(set, X, Z, gt, od, y, G + 17, 4.6);
    else if (vt < 5) towerCol(set, X, Z, vt, od, y, G + 15, 5);
    else if (od >= C_WALL0 && od < C_WALL1) {
      for (let yy = y; yy < WT; yy++) set(X, yy, Z, yy === y ? B.COBBLE : hash2(X * 7 + yy, Z, 61) < 0.12 ? B.MOSSY : B.BRICK);
      set(X, WT, Z, B.COBBLE);
      const m = ((X + Z) % 16 + 16) % 16;
      if (od < C_WALL0 + 1 && m % 8 === 0) set(X, y + 3, Z, B.LANTERN); // sconces on the inner face
      if (od >= C_WALL1 - 1) { if (((X + Z) & 1) === 0) set(X, WT + 1, Z, B.BRICK); if (m === 4) set(X, y + 5, Z, B.LANTERN); }
    } else {
      const sg = (ns ? dz < 0 : dx > 0) ? 1 : -1, k = p * sg - 13; // one stair up to the wall walk per wall segment
      if (al >= 64 && al < C_WALL0 && k >= 1 && k <= 10) { for (let yy = y; yy < G + k; yy++) set(X, yy, Z, B.BRICK); set(X, G + k, Z, B.COBBLE); }
    }
  }
  // ---- machicolations and slate cones on the wall towers (they overhang the tower walls by a block)
  if (od >= C_WALL0 - 8) {
    const gt = Math.hypot(ap - 9.5, al - 67.5);
    const a = adx > adz ? adx : adz, b = adx > adz ? adz : adx, vt = Math.hypot(a - 68, b - 28.17);
    if (gt < 5.8) towerCap(set, X, Z, gt, G + 17, 4.6, 12);
    else if (vt < 6.2) towerCap(set, X, Z, vt, G + 15, 5, 13);
  }
  // ---- stone bridges over the moat in front of each gate
  if (ap <= 3 && al >= C_MOAT0) {
    const t = al - C_MOAT0;
    set(X, G, Z, ap === 3 ? B.BRICK : B.COBBLE);
    if (t <= 10) {
      set(X, G - 1, Z, B.BRICK);
      if (t <= 2 || t >= 8) for (let yy = 18; yy < G - 1; yy++) set(X, yy, Z, B.BRICK);
      else if (t === 3 || t === 7) set(X, G - 2, Z, B.BRICK);
      if (ap === 3) {
        if (t === 0 || t === 10) { column(set, X, y, y + 1, Z, B.BRICK); set(X, y + 2, Z, B.LANTERN); }
        else { set(X, y, Z, B.BRICK); if ((t & 1) === 0) set(X, y + 1, Z, B.BRICK); }
      }
    }
  }
}
// gatehouse: a stone block over the road with an arched passage, a raised portcullis, banners and lanterns
function gateCol(set, X, Z, ap, al, y) {
  const G = y - 1, top = G + 14, face = al === 62 || al === C_MOAT0 - 1, rim = ap === 6 || face;
  for (let yy = y; yy <= top; yy++) {
    let id = yy === y + 6 || yy === top ? B.MARBLE : B.BRICK;
    if (ap <= 2 && yy <= y + 5 && !(ap === 2 && yy === y + 5)) id = al === C_MOAT0 - 1 && yy >= y + 4 ? B.FENCE : B.AIR;
    else if (face && ap === 4 && yy >= y + 7 && yy <= y + 12) id = yy === y + 7 ? B.WOOL_YELLOW : B.WOOL_RED;
    else if (face && ap === 0 && yy === y + 8) id = B.GOLD;
    else if (ap === 3 && (al === 64 || al === 69) && yy === y + 3) id = B.LANTERN;
    set(X, yy, Z, id);
  }
  if (ap <= 2) set(X, G, Z, B.COBBLE);
  // a steep hipped slate roof with a gilded finial; corbels and a marble eave under it
  const m = Math.min(6.5 - ap, al - 61.5, C_MOAT0 - 0.5 - al), hgt = Math.floor(m * 2);
  if (rim && ((X + Z) & 1) === 0) set(X, top - 1, Z, B.BRICK);
  for (let yy = top + 1; yy <= top + hgt; yy++) set(X, yy, Z, B.SLATE);
  if (m < 1) set(X, top + 1, Z, B.MARBLE);
  if (ap === 0 && (al === 66 || al === 67)) { set(X, top + hgt + 1, Z, B.GOLD); set(X, top + hgt + 2, Z, B.GOLD); }
}
// a hollow conical slate roof: base y0, base radius r0, height h; d = distance from the axis; fin = finial block
function cone(set, X, Z, d, y0, r0, h, fin) {
  for (let k = 0; k < h; k++) { const r = r0 * (1 - k / h); if (d < r && d > r - 1.8) set(X, y0 + k, Z, B.SLATE); }
  if (d < 0.75) { set(X, y0 + h, Z, fin || B.GOLD); set(X, y0 + h + 1, Z, B.GOLD); }
}
// wall tower cap: a corbelled parapet one block out from the tower wall, then a slate cone
function towerCap(set, X, Z, d, top, R, h) {
  if (d >= R) { if (((X + Z) & 1) === 0) set(X, top - 2, Z, B.BRICK); set(X, top - 1, Z, B.MARBLE); set(X, top, Z, B.MARBLE); }
  cone(set, X, Z, d, top + 1, R + 1.2, h);
}
// round tower: solid core up to the wall walk, a hollow room above it with doors onto the walk, then a roof
function towerCol(set, X, Z, d, od, y, top, R) {
  const G = y - 1, WT = G + 10;
  if (d < R - 1.1) {
    for (let yy = y; yy <= WT; yy++) set(X, yy, Z, B.BRICK);
    set(X, top, Z, B.COBBLE); if (d < 0.8) set(X, top - 1, Z, B.LANTERN);
  } else {
    for (let yy = y; yy <= top; yy++) set(X, yy, Z, yy === WT || yy === top ? B.MARBLE : hash2(X * 5 + yy, Z, 62) < 0.1 ? B.MOSSY : B.BRICK);
    if (od >= C_WALL0 && od < C_WALL1) for (let yy = WT + 1; yy <= WT + 3; yy++) set(X, yy, Z, B.AIR);
    else if (od > C_WALL1 && ((X * 3 + Z) & 3) === 0) set(X, WT + 2, Z, B.GLASS);
  }
}

// The castle keep: 33 x 33 with four round corner towers; four floors joined by one switchback stair well on the
// east side (lanes A and B take turns), a roof terrace and a tall glazed crown over the throne room.
//   ground (y): Great Hall      y+7: kitchen (SW), library (NW), barracks (E)
//   y+14: queen (NW), princess (SW, broken window), maid / sitting room (E)      y+21: Throne Room      y+27: roof
const K_LA = (i) => i === 11 || i === 12, K_LB = (i) => i === 14 || i === 15;
function keepCol(set, i, j, X, Z, y) {
  const ai = i < 0 ? -i : i, aj = j < 0 ? -j : j;
  const tr = Math.hypot(ai - 16, aj - 16), tIn = tr < 3.5, tRing = !tIn && tr < 4.6;
  const sq = ai <= 15 && aj <= 15, inner = sq || tIn;
  if (!(ai <= 16 && aj <= 16) && !tIn && !tRing) return;
  const R = y + 27, TT = R + 4, F = [y, y + 7, y + 14, y + 21];
  const run = i > 0 && j >= -2 && j <= 3; // the stair runs
  if (tRing && !sq) { // outer tower wall
    const win = ai === 16 || aj === 16 || ai === aj;
    for (let yy = y - 1; yy <= TT; yy++) {
      const f = (yy - y) % 7;
      set(X, yy, Z, win && yy > y && yy < R && (f === 2 || f === 3) ? B.GLASS : f === 6 || yy < y + 1 ? B.BRICK : B.MARBLE);
    }
    return;
  }
  if (!inner) { // the keep's outer wall
    const along = ai === 16 ? j : i, a6 = (along + 66) % 6, south = j === 16, west = i === -16;
    for (let yy = y - 1; yy <= R + 1; yy++) {
      const f = Math.min(3, Math.floor((yy - y) / 7)), o = yy - F[f];
      let id = yy <= y || o === 6 || yy === R ? B.BRICK : B.MARBLE;
      if (yy > y && yy < R) {
        if (a6 === 3 && o >= 1 && o <= (f === 3 ? 4 : 3) && !(south && f === 0 && ai <= 4)) id = B.GLASS;
        else if (a6 === 0 && o === 3 && !(south && f === 0)) id = B.LANTERN;
      }
      if (south && ai <= 2 && yy >= y && yy <= y + 4 && !(ai === 2 && yy === y + 4)) id = B.AIR; // great door
      if (south && ai === 0 && yy === y + 6) id = B.GOLD;
      if (west && f === 2 && j >= 7 && j <= 10) { // the princess's window, smashed from outside
        const k = j * 8 + o;
        if ([57, 58, 65, 66, 67, 73, 74, 75, 76, 83].includes(k)) id = B.AIR;
        else if (k === 59 || k === 82) id = B.GLASS;
      }
      set(X, yy, Z, id);
    }
    if (south && ai <= 1) set(X, y - 1, Z, B.WOOL_RED);
    if (((X + Z) & 1) === 0) set(X, R + 2, Z, B.MARBLE);
    return;
  }
  // ---- inside: floors (with the stair openings), partitions, pillars, stairs and the crown
  const crownIn = ai <= 6 && aj <= 6;
  for (let L = 0; L <= 4; L++) {
    const s = L < 4 ? F[L] - 1 : R;
    if (run && (L === 1 || L === 3) && K_LA(i)) continue;
    if (run && (L === 2 || L === 4) && K_LB(i)) continue;
    if (L === 4 && crownIn) continue;
    let id = B.BRICK;
    if (L === 0) id = ai <= 1 && j >= -11 ? B.WOOL_RED : ((((i + 64) >> 2) + ((j + 64) >> 2)) & 1) ? B.MARBLE : B.BRICK;
    else if (L === 1) id = i < 0 && j > 0 ? B.COBBLE : i < 0 && j < 0 ? (i >= -10 && i <= -4 && j >= -10 && j <= -4 ? B.WOOL_PURPLE : B.PLANKS) : B.DARKPLANK;
    else if (L === 2) id = i >= -10 && i <= -4 && j >= -8 && j <= -3 ? B.WOOL_PURPLE : i >= -10 && i <= -4 && j >= 4 && j <= 10 ? B.WOOL_YELLOW : B.PLANKS;
    else if (L === 3) id = ai <= 1 && j >= -10 ? B.WOOL_RED : ai === 4 && (j === -9 || j === 0 || j === 9) ? B.GLOW : B.MARBLE;
    set(X, s, Z, id);
  }
  if (tRing) { // tower wall above the roof, with a door from the roof terrace
    for (let yy = R + 1; yy <= TT; yy++) set(X, yy, Z, Math.abs(ai - aj) <= 1 && yy <= R + 3 ? B.AIR : B.MARBLE);
    return;
  }
  // partitions on the two middle floors
  for (const L of [1, 2]) {
    const Y = F[L];
    const wall = (i === 0 && aj <= 15) || (j === 0 && i < 0);
    if (!wall) continue;
    const door = i === 0 ? (aj === 7 || aj === 8) : (i === -7 || i === -8);
    for (let yy = Y; yy <= Y + 5; yy++) if (!(door && yy <= Y + 2)) set(X, yy, Z, i === 0 && j === 0 ? B.LOG : B.DARKPLANK);
  }
  // pillars: great hall and throne room
  if (ai === 6 && (j === -10 || j === -4 || j === 2 || j === 8)) for (let yy = y; yy <= y + 5; yy++) set(X, yy, Z, yy === y || yy === y + 5 ? B.BRICK : B.MARBLE);
  if (ai === 9 && (j === -8 || j === -2 || j === 4 || j === 10)) for (let yy = F[3]; yy <= F[3] + 5; yy++) set(X, yy, Z, yy === F[3] + 5 ? B.GOLD : B.MARBLE);
  // the stair well: separator wall with lanterns, then the four flights
  if (run) {
    if (i === 13) for (let yy = y; yy <= R + 1; yy++) set(X, yy, Z, j === 0 && (yy - y) % 7 === 3 ? B.LANTERN : B.BRICK);
    const flight = (y0, top) => { for (let yy = y0; yy < top; yy++) set(X, yy, Z, B.BRICK); set(X, top, Z, B.DARKPLANK); };
    if (K_LA(i)) { flight(y, y - 1 + (4 - j)); flight(F[2], F[2] - 1 + (4 - j)); }
    if (K_LB(i)) { flight(F[1], F[1] - 1 + (j + 3)); flight(F[3], F[3] - 1 + (j + 3)); }
  }
  // the crown over the throne room: glazed walls and a ceiling slab (the slate spire above is keepRoofCol's)
  if (ai <= 7 && aj <= 7) {
    if (ai === 7 || aj === 7) {
      const along = ai === 7 ? j : i;
      for (let yy = R; yy <= R + 5; yy++) set(X, yy, Z, yy >= R + 2 && yy <= R + 4 && ai !== aj && (along & 1) === 0 ? B.GLASS : B.MARBLE);
    }
    set(X, R + 6, Z, B.BRICK);
  }
}
// the keep's roofs: tall slate cones on the corner towers (machicolations under them), an octagonal slate spire with
// dormers over the throne-room crown, corbelled bartizans with little cones on the walls, and tall chimneys
const K_TURRETS = [[-8, -16], [8, -16], [-8, 16], [8, 16], [-16, -7], [-16, 7], [16, -9], [16, 9]];
const K_CHIMNEYS = [[-11, -13], [-10, -13], [10, -13], [11, -13], [-11, 13], [-10, 13]];
function keepRoofCol(set, i, j, X, Z, y) {
  const ai = i < 0 ? -i : i, aj = j < 0 ? -j : j, R = y + 27, TT = R + 4;
  const tr = Math.hypot(ai - 16, aj - 16);
  if (tr < 5.8) {
    if (tr >= 4.6 && !(ai <= 15 && aj <= 15)) { if (((X + Z) & 1) === 0) set(X, TT - 2, Z, B.BRICK); set(X, TT - 1, Z, B.MARBLE); set(X, TT, Z, B.MARBLE); }
    cone(set, X, Z, tr, TT + 1, 5.8, 17, i < 0 && j < 0 ? B.CRYS_PURPLE : B.GOLD); // the north-west one is the mage's tower
    return;
  }
  const oc = Math.max(ai, aj, (ai + aj) * Math.SQRT1_2);
  if (oc < 9.4) {
    if (oc >= 7.5) { if (((X + Z) & 1) === 0) set(X, R + 5, Z, B.BRICK); set(X, R + 6, Z, B.MARBLE); }
    const H = 17;
    for (let k = 0; k < H; k++) {
      const r = 9.4 * (1 - k / H);
      if (oc < r && oc > r - 1.8) set(X, R + 7 + k, Z, k >= 2 && k <= 3 && (ai <= 1 || aj <= 1) && ai !== aj ? B.GLASS : B.SLATE);
    }
    if (ai === 0 && aj === 0) { set(X, R + 7 + H, Z, B.GOLD); set(X, R + 8 + H, Z, B.GOLD); }
    return;
  }
  for (const [ti, tj] of K_TURRETS) {
    const d = Math.hypot(i - ti, j - tj);
    if (d >= 3) continue;
    if (d < 2.1) for (let yy = R - 1; yy <= R + 4; yy++) set(X, yy, Z, yy === R + 4 ? B.MARBLE : (yy === R + 2 && ((X + Z) & 1) === 0) ? B.GLASS : B.MARBLE);
    if (d < 1.5) set(X, R - 2, Z, B.BRICK);
    if (d < 0.8) set(X, R - 3, Z, B.BRICK);
    cone(set, X, Z, d, R + 5, 3, 8);
    return;
  }
  for (const [ci, cj] of K_CHIMNEYS) if (i === ci && j === cj) { for (let yy = R + 1; yy <= R + 8; yy++) set(X, yy, Z, B.BRICK); set(X, R + 9, Z, B.COBBLE); }
}
// furniture and lights of the keep, as a flat [x, y, z, id, ...] list (absolute coordinates)
function keepDecor(cx, cz, y) {
  const D = [], R = y + 27, F = [y, y + 7, y + 14, y + 21];
  const d = (i, yy, j, id) => D.push(cx + i, yy, cz + j, id);
  const col = (i, y0, y1, j, id) => { for (let yy = y0; yy <= y1; yy++) d(i, yy, j, id); };
  const row = (i0, i1, yy, j0, j1, id) => { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) d(i, yy, j, id); };
  // entrance: lamp posts, banners and the castle crest above the great door
  for (const s of [-1, 1]) { col(5 * s, y, y + 2, 17, B.BRICK); d(5 * s, y + 3, 17, B.LANTERN); col(3 * s, y + 6, y + 9, 17, B.WOOL_BLUE); d(3 * s, y + 5, 17, B.WOOL_YELLOW); }
  // ---- Great Hall
  let Y = F[0];
  for (const i of [-11, -3, 3]) for (const j of [-11, -4, 3, 10]) d(i, Y + 5, j, B.LANTERN);
  d(8, Y + 5, -11, B.LANTERN); d(8, Y + 5, 10, B.LANTERN);
  row(-4, 4, Y, -11, -11, B.DARKPLANK); // the captain's table
  row(-2, 2, Y, -15, -15, B.BRICK); row(-1, 1, Y, -15, -15, B.MAGMA); d(-2, Y + 1, -15, B.BRICK); d(2, Y + 1, -15, B.BRICK);
  row(-2, 2, Y + 2, -15, -15, B.BRICK); for (let yy = Y + 3; yy <= Y + 5; yy++) row(-1, 1, yy, -15, -15, B.BRICK);
  for (const s of [-1, 1]) {
    row(3 * s, 3 * s, Y, -6, 8, B.PLANKS); // feast tables
    for (const i of [5, 9]) { col(i * s, Y + 2, Y + 5, -15, B.WOOL_RED); d(i * s, Y + 1, -15, B.WOOL_YELLOW); }
  }
  d(-14, Y, -14, B.CRATE); d(-13, Y, -14, B.CRATE); d(-14, Y + 1, -14, B.CRATE); d(14, Y, 14, B.BARREL); d(13, Y, 14, B.BARREL);
  for (const j of [-8, -2, 4]) { d(-15, Y, j, B.FENCE); d(-15, Y + 1, j, B.ANVIL); }
  // ---- floor 1: barracks (east), library (north-west), kitchen (south-west)
  Y = F[1];
  for (const i of [2, 4, 6, 8, 10, 12]) { d(i, Y, -15, B.BED); d(i, Y, -14, B.WOOL_BLUE); d(i, Y, 15, B.BED); d(i, Y, 14, B.WOOL_BLUE); }
  d(14, Y, 9, B.ANVIL); d(14, Y, 10, B.CRATE); d(14, Y, 11, B.BARREL); d(14, Y + 1, 10, B.CRATE); row(4, 6, Y, 0, 0, B.PLANKS);
  for (const [i, j] of [[5, -10], [5, 0], [5, 10], [12, -10], [12, 11]]) d(i, Y + 5, j, B.LANTERN);
  for (let k = -11; k <= -2; k++) if (k !== -3 && k !== -9) { col(k, Y, Y + 2, -15, B.BOOKSHELF); col(-15, Y, Y + 2, k, B.BOOKSHELF); }
  for (let j = -9; j <= -5; j++) col(-12, Y, Y + 2, j, B.BOOKSHELF);
  d(-6, Y, -12, B.DARKPLANK); d(-5, Y, -12, B.DARKPLANK); d(-8, Y, -8, B.DARKPLANK); d(-8, Y + 1, -8, B.CRYS_PURPLE);
  d(-16, Y, -16, B.DARKPLANK); d(-16, Y + 1, -16, B.CRYS_CYAN); d(-17, Y + 3, -17, B.GLOW);
  for (const [i, j] of [[-8, -4], [-4, -11], [-12, -2], [-8, -8]]) d(i, Y + 5, j, B.LANTERN);
  row(-15, -15, Y, 5, 9, B.BRICK); row(-15, -15, Y, 6, 8, B.MAGMA); d(-15, Y + 1, 5, B.BRICK); d(-15, Y + 1, 9, B.BRICK);
  row(-15, -15, Y + 2, 5, 9, B.BRICK); for (let yy = Y + 3; yy <= Y + 5; yy++) row(-15, -15, yy, 6, 8, B.BRICK);
  row(-12, -4, Y, 15, 15, B.PLANKS); d(-13, Y, 15, B.BARREL); d(-3, Y, 15, B.BARREL); d(-3, Y + 1, 15, B.BARREL);
  row(-12, -10, Y, 3, 5, B.COBBLE); d(-11, Y, 4, B.WATER);
  row(-6, -4, Y, 9, 10, B.PLANKS); d(-2, Y, 13, B.HAY); d(-2, Y, 14, B.HAY); d(-2, Y + 1, 14, B.HAY); d(-16, Y, 16, B.CRATE); d(-17, Y, 16, B.BARREL);
  for (const [i, j] of [[-11, 4], [-5, 12], [-12, 12], [-4, 4]]) d(i, Y + 5, j, B.LANTERN);
  // ---- floor 2: queen's chamber (north-west), princess's bedroom (south-west), sitting room and maid (east)
  Y = F[2];
  d(-12, Y, -13, B.BED); d(-11, Y, -13, B.BED); d(-12, Y, -12, B.WOOL_PURPLE); d(-11, Y, -12, B.WOOL_PURPLE);
  for (const [i, j] of [[-13, -14], [-10, -14], [-13, -11], [-10, -11]]) col(i, Y, Y + 2, j, B.DARKPLANK);
  row(-13, -10, Y + 3, -14, -11, B.WOOL_PURPLE);
  col(-15, Y, Y + 2, -6, B.DARKPLANK); col(-15, Y, Y + 2, -5, B.DARKPLANK); d(-4, Y, -14, B.PLANKS); col(-4, Y + 1, Y + 2, -15, B.GLASS);
  d(-2, Y, -2, B.BARREL); d(-2, Y + 1, -2, B.LEAVES);
  for (const [i, j] of [[-8, -8], [-4, -4], [-12, -4], [-4, -11]]) d(i, Y + 5, j, B.LANTERN);
  d(-13, Y, 13, B.BED); d(-12, Y, 13, B.BED); d(-13, Y, 12, B.WOOL_YELLOW); d(-12, Y, 12, B.WOOL_YELLOW);
  for (const [i, j] of [[-14, 11], [-11, 11], [-14, 14], [-11, 14]]) col(i, Y, Y + 2, j, B.WHITELOG);
  row(-14, -11, Y + 3, 11, 14, B.WOOL_RED);
  d(-4, Y, 14, B.CRATE); d(-2, Y, 2, B.FLOWERS); d(-4, Y, 9, B.DARKPLANK); d(-4, Y + 1, 9, B.CRYS_PINK); d(-13, Y, 6, B.CRATE);
  for (const [i, j] of [[-8, 8], [-4, 4], [-12, 5]]) d(i, Y + 5, j, B.LANTERN);
  row(2, 5, Y, -15, -15, B.WOOL_BLUE); row(3, 4, Y, -12, -12, B.PLANKS); d(9, Y, -15, B.BARREL); d(9, Y + 1, -15, B.LEAVES);
  d(2, Y, 15, B.BED); d(2, Y, 14, B.WOOL_WHITE); d(4, Y, 15, B.WOOL_WHITE); d(5, Y, 15, B.WOOL_WHITE); d(6, Y, 15, B.BARREL);
  col(8, Y, Y + 2, 15, B.DARKPLANK); col(9, Y, Y + 2, 15, B.DARKPLANK);
  for (const [i, j] of [[5, -8], [5, 8], [12, -11], [12, 11]]) d(i, Y + 5, j, B.LANTERN);
  // ---- floor 3: the Throne Room
  Y = F[3];
  for (let i = -5; i <= 5; i++) for (let j = -15; j <= -11; j++) {
    const ai = Math.abs(i);
    d(i, Y, j, ai <= 1 ? B.WOOL_RED : ai === 5 || j === -11 ? B.GOLD : B.MARBLE);
    if (ai <= 3 && j <= -13) d(i, Y + 1, j, ai <= 1 ? B.WOOL_RED : ai === 3 || j === -13 ? B.GOLD : B.MARBLE);
  }
  d(0, Y + 2, -14, B.GOLD); col(0, Y + 2, Y + 4, -15, B.GOLD); d(-1, Y + 2, -14, B.GOLD); d(1, Y + 2, -14, B.GOLD); d(0, Y + 5, -15, B.CRYS_CYAN);
  for (const s of [-1, 1]) { col(4 * s, Y + 3, Y + 5, -15, B.WOOL_BLUE); d(4 * s, Y + 2, -15, B.WOOL_YELLOW); col(8 * s, Y + 1, Y + 5, -15, B.WOOL_RED); d(8 * s, Y, -15, B.WOOL_YELLOW); }
  for (const i of [-3, 3]) for (const j of [-3, 3]) d(i, R + 5, j, B.LANTERN);
  for (const [i, j] of [[-11, -12], [11, -12], [-11, 10], [11, 10], [-11, 0]]) d(i, Y + 5, j, B.LANTERN);
  // ---- rails around the stair openings, lanterns on the roof terrace
  for (let j = -2; j <= 3; j++) { d(10, F[1], j, B.FENCE); d(10, F[3], j, B.FENCE); }
  for (const i of [11, 12]) { d(i, F[1], 4, B.FENCE); d(i, F[3], 4, B.FENCE); }
  for (const i of [14, 15]) { d(i, F[2], -3, B.FENCE); d(i, R + 1, -3, B.FENCE); }
  for (const [i, j] of [[-12, -12], [12, -12], [-12, 12], [10, 12]]) d(i, R + 1, j, B.LANTERN);
  return D;
}

const MAP_BASE = [[104, 178, 80], [50, 128, 60], [228, 208, 150], [120, 190, 96], [150, 150, 156], [238, 244, 250], [120, 200, 200], [82, 60, 62], [70, 52, 100], [70, 64, 76]];
export function mapColor(o) {
  const z = o.zone, h = o.h;
  if (o.cf) { // caverns are drawn as a light footprint inside the dark massif
    if (o.cw && o.cf < o.cw) return [70, 130, 190];
    if (o.ck & CK_PATH) return [214, 190, 132];
    const s = 0.9 + (o.cf - 12) * 0.025;
    return [150 * s, 140 * s, 126 * s];
  }
  if (o.city) { // the walled city: dark curtain wall, pale castle, stone bridges and moat terraces
    const c = o.city;
    if (c === 4) return [236, 228, 210];
    if (c === 2) return [92, 88, 92];
    if (c === 5) return [178, 164, 140];
    if (c === 3 && !o.lvl) return [138, 136, 132];
    if (c === 6) return [222, 196, 138];
    if (c === 7) return [150, 70, 60];
  }
  if (o.road === 1) return [196, 170, 120];
  if (o.road >= 2) return [150, 106, 66];
  if (o.lvl) {
    if (o.fluid) return [240, 110 + (o.lvl - h) * 4, 30];
    if (z === 5) return [176, 218, 240];
    const d = o.lvl - h;
    return [Math.max(24, 78 - d * 5), Math.max(84, 158 - d * 7), Math.max(170, 232 - d * 4)];
  }
  if (o.flat && o.site) {
    const k = o.site.kind;
    if (k === 'village') return [150, 190, 110];
    if (k === 'camp') { // towns: plaza, houses' ground and the palisade ring
      const d = o.sd;
      if (d >= TOWN_R - 0.5 && d < TOWN_R + 0.5) return o.zone === 8 ? [40, 30, 56] : [112, 82, 52];
      if (d < 10.4) return [214, 200, 172];
      if (d < TOWN_R) return [184, 170, 140];
    }
    if (k !== 'shrine' && k !== 'ruin' && k !== 'node') return [190, 184, 168];
  }
  const sh = 0.8 + (h - 22) * 0.014;
  let base = MAP_BASE[z];
  if (o.tag === TAG_STRATA) base = h < 29 ? [214, 180, 120] : [206, 140, 92];
  else if (o.tag === TAG_GLACIER) base = [200, 228, 244];
  else if (o.tag === TAG_CHASM) base = [70, 60, 120];
  else if (o.tag === TAG_VOLCANO) base = h > 53 ? [40, 30, 50] : [70, 52, 54];
  else if (z === 4 && h > 45) return [245, 248, 252];
  else if (z === 3 && h <= SEA + 2) base = [226, 212, 160];
  return [Math.min(255, base[0] * sh), Math.min(255, base[1] * sh), Math.min(255, base[2] * sh)];
}
