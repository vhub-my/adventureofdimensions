// Block ids, block definitions (BLOCKS), gather table, SOLID / OPAQUE lookups and the procedural texture atlas.
// Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import * as THREE from 'three';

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

export { ATLAS_N, DEF, N_BLOCKS, OPAQUE, SOLID, makeAtlas };
