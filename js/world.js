// World generation, chunk storage and meshing for Adventure of Dimensions (v2 world, 1280 x 1280).
import * as THREE from 'three';

export const CH = 16, WH = 64, SEA = 20, WORLD = 1280, LAVA_LVL = 23;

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
};

// [name, top, side, bottom, flags]  flags: s=solid o=opaque f=fluid u=unbreakable b=bright
const DEF = [];
function def(id, name, top, side, bottom, flags = 'so') {
  DEF[id] = {
    name, tiles: [top, side, bottom], solid: flags.includes('s'), opaque: flags.includes('o'),
    fluid: flags.includes('f'), unbreakable: flags.includes('u'), bright: flags.includes('b'),
  };
}
const def1 = (id, name, t, flags) => def(id, name, t, t, t, flags);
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
  { id: 'shadow', c: [1090, 1090], camp: [1056, 1056], altar: [1175, 1175], outpost: null, elem: 'none' },
];
const CAMP_NAMES = ['Valley Village', 'Fernhollow Camp', 'Dune Rest', 'Port Coral', 'Highpass Lodge', 'Snowdrift Haven', 'Prism Hollow', 'Cinder Outpost', 'Rift Landing'];
const POST_NAMES = ['', 'Mossgate', 'Sunwell Oasis', 'Driftwood Isle', "Eagle's Perch", 'Glacier Watch', 'Echo Terrace', 'Ashfall Ridge'];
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
site('village', 'village', VILLAGE[0], VILLAGE[1], 60, { zone: 0, bl: 12, fixH: 26, onRoad: 1 });
ZONES.forEach((zn, i) => {
  if (i > 0) zn.campSite = site('camp', 'camp' + i, zn.camp[0], zn.camp[1], 17, { zone: i, onRoad: 1 });
  if (zn.altar) zn.altarSite = site('altar', 'altar' + i, zn.altar[0], zn.altar[1], 15, { zone: i, onRoad: 1 });
  if (zn.outpost) zn.postSite = site('post', 'post' + i, zn.outpost[0], zn.outpost[1], i === 2 ? 19 : 12, { zone: i, onRoad: 1 });
});
ZONES[0].campSite = SITES[0];
const LAIRS = [null, [900, 810], [215, 560], [535, 1000], [500, 330], [850, 70], [900, 200], [200, 930]];
LAIRS.forEach((l, i) => { if (l) site('lair', 'lair' + i, l[0], l[1], 11, { zone: i, onRoad: 1 }); });
const TEMPLES = { earth: [1010, 570, 1], fire: [110, 790, 2], water: [790, 1010, 3], wind: [750, 400, 4] };
for (const e in TEMPLES) site('temple', 'temple_' + e, TEMPLES[e][0], TEMPLES[e][1], 19, { zone: TEMPLES[e][2], elem: e, onRoad: 1 });
site('node', 'J1', 930, 600, 4, { onRoad: 1 }); site('node', 'J2', 270, 575, 4, { onRoad: 1 });
site('node', 'J3', 590, 985, 4, { onRoad: 1 }); site('node', 'J4', 660, 372, 4, { onRoad: 1 });
site('node', 'J7', 215, 1000, 4, { onRoad: 1 });
site('pyramid', 'pyramid', 340, 600, 21, { zone: 2 });
site('lighthouse', 'lighthouse', 694, 930, 5, { zone: 3 });
site('wreck', 'wreck', 545, 100, 0, { zone: 5, noflat: 1 });
[[720, 600, 0], [1170, 770, 1], [575, 485, 4], [60, 640, 2], [300, 170, 5], [1210, 360, 6]].forEach((r, i) => site('ruin', 'ruin' + i, r[0], r[1], 6, { zone: r[2] }));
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

// Road graph: [from, exit side, to, entry side]. Roads leave/enter hubs along their axes.
const EDGES = [
  ['village', 'e', 'camp1', 'w'], ['village', 'w', 'camp2', 'e'], ['village', 's', 'camp3', 'n'], ['village', 'n', 'camp4', 's'],
  ['camp1', 'e', 'altar1', 'w'], ['camp1', 'n', 'J1', 0], ['J1', 0, 'temple_earth', 'w'], ['J1', 0, 'camp6', 's'],
  ['temple_earth', 'e', 'post1', 'w'], ['camp1', 's', 'lair1', 'n'],
  ['camp2', 'w', 'altar2', 'e'], ['camp2', 'n', 'J2', 0], ['J2', 0, 'lair2', 'e'], ['J2', 0, 'post2', 's'],
  ['altar2', 's', 'temple_fire', 'n'], ['camp2', 's', 'camp7', 'n'],
  ['camp3', 's', 'altar3', 'n'], ['camp3', 'e', 'temple_water', 'w'], ['camp3', 'w', 'J3', 0], ['J3', 0, 'lair3', 'e'], ['J3', 0, 'post3', 'n'],
  ['camp4', 'n', 'J4', 0], ['J4', 0, 'altar4', 'e'], ['J4', 0, 'camp5', 's'], ['camp4', 'w', 'post4', 'e'],
  ['camp4', 'e', 'temple_wind', 'w'], ['altar4', 'w', 'lair4', 'e'],
  ['camp5', 'e', 'altar5', 's'], ['camp5', 'w', 'post5', 'e'], ['altar5', 'e', 'lair5', 'w'],
  ['camp6', 'e', 'altar6', 's'], ['camp6', 'n', 'lair6', 's'], ['altar6', 'e', 'post6', 'n'],
  ['camp7', 'w', 'J7', 0], ['J7', 0, 'post7', 'e'], ['J7', 0, 'lair7', 's'], ['camp7', 's', 'altar7', 'e'],
  ['camp8', 's', 'altar8', 'w'],
];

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
const NZ = ZONES.length;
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
    const d = Math.sqrt(ax * ax + az * az) * (1 + 0.16 * _det);
    if (d >= s.r) continue;
    const t = 1 - d / s.r;
    let f;
    if (s.t === 'peak') f = Math.pow(t, s.pow); else if (s.t === 'mesa') f = smooth(smooth(t * 2.4)); else f = smooth(t * 2.2);
    const tg = s.low + (s.top - s.low) * f;
    if (tg > h) { h = tg; if (s.tag) _tag = s.tag; }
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
    s.h = s.fixH || Math.max(lv + 3, Math.min(50, Math.round(h)));
    s.natZone = _zone;
  }
  for (const s of SITES) if (!s.noflat) gridAdd(STG, SGN, 5, s, s.x, s.z, s.r + s.bl + 1);
  // roads
  const DIR = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] };
  const xs = [], zs = [], ps = [];
  EDGES.forEach((e, ei) => {
    const A = SITE_BY[e[0]], Bs = SITE_BY[e[2]];
    const pts = [[A.x, A.z]];
    if (e[1]) { const d = DIR[e[1]]; pts.push([A.x + d[0] * (A.r + 8), A.z + d[1] * (A.r + 8)]); }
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
  let lvl = _lvl; const fl = _fl; let tag = _tag;
  if (!tag) { if (_m2 > 0.5 && zone === 2) tag = TAG_STRATA; else if (_g5 > 0.5 && zone === 5) tag = TAG_GLACIER; }
  let flat = 0, site = null;
  const st = STG[gi];
  if (st) for (let j = 0; j < st.length; j++) {
    const s = st[j], ax = x - s.x, az = z - s.z, R = s.r + s.bl;
    if (ax > R || ax < -R || az > R || az < -R) continue;
    const d = Math.sqrt(ax * ax + az * az);
    if (d < R) {
      h = lerp(h, s.h, 1 - smooth((d - s.r) / s.bl));
      if (d <= s.r) { flat = 1; site = s; zone = s.zone; h = s.h; }
    }
  }
  let road = 0, deck = 0;
  if (flat) { if (rd < ROAD_W) road = 1; }
  else if (rd < 9) {
    const bridge = h < rp - 2.5 && (h < hn - 1.5 || h < lvl + 1);
    if (rd < ROAD_W) { if (bridge) { road = 2; deck = Math.round(rp); } else { h = rp; road = 1; } }
    else if (bridge) { if (rd < RAIL_W) { road = 3; deck = Math.round(rp); } }
    else h = lerp(rp, h, smooth((rd - ROAD_W) / (9 - ROAD_W)));
  }
  h = Math.round(h);
  h = h < 1 ? 1 : h > WH - 3 ? WH - 3 : h;
  out.h = h; out.zone = zone; out.road = road; out.flat = flat; out.site = site; out.deck = deck;
  out.lvl = h < lvl ? lvl : 0; out.fluid = fl; out.rd = rd; out.tag = tag;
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

export class World {
  constructor(scene) {
    this.scene = scene;
    this.chunks = new Map();
    this.cols = new Map();
    this.edits = new Map(); // chunkKey -> Map(index -> id)
    this.texture = makeAtlas();
    this.matSolid = new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true });
    this.matWater = new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true, transparent: true, opacity: 0.72, depthWrite: false, side: THREE.DoubleSide });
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
    this.buildStructures();
  }

  // ---- column cache
  colCache(cx, cz) {
    const k = key(cx, cz);
    let c = this.cols.get(k);
    if (!c) {
      c = { h: new Uint8Array(256), zone: new Uint8Array(256), road: new Uint8Array(256), flat: new Uint8Array(256), deck: new Uint8Array(256), lvl: new Uint8Array(256), fluid: new Uint8Array(256), rd: new Uint8Array(256), tag: new Uint8Array(256) };
      const o = {};
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        calcColumn(cx * 16 + x, cz * 16 + z, o);
        const i = x + z * 16;
        c.h[i] = o.h; c.zone[i] = o.zone; c.road[i] = o.road; c.flat[i] = o.flat; c.deck[i] = o.deck;
        c.lvl[i] = o.lvl; c.fluid[i] = o.fluid; c.rd[i] = o.rd > 31 ? 255 : o.rd * 8; c.tag[i] = o.tag;
      }
      this.cols.set(k, c);
    }
    return c;
  }
  colH(x, z) { const c = this.colCache(x >> 4, z >> 4); return c.h[(x & 15) + (z & 15) * 16]; }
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
        case 'village': this.buildVillage(s, y, add); break;
        case 'camp': this.buildCamp(s, y, add); break;
        case 'post': this.buildOutpost(s, y, add); break;
        case 'altar': this.buildAltar(s, y, add); break;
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

  buildVillage(s, y, add) {
    const cx = s.x, cz = s.z;
    const spot = (k, x, z) => { this.npcSpots[k] = [cx + x + 0.5, y, cz + z + 0.5]; };
    const paths = [[-5, -27, -3, -25], [3, -31, 8, -29], [-7, -44, -3, -44], [3, -49, 6, -49], [34, -5, 36, -3], [-26, -6, -26, -3],
      [-42, -6, -42, -3], [-22, 3, -22, 4], [-39, 3, -37, 13], [3, 21, 4, 22], [3, 35, 4, 35], [-5, 39, -3, 39], [13, 3, 23, 4],
      [30, 3, 46, 5], [-5, 13, -3, 31], [27, -21, 43, -7]];
    // plaza, streets and lanes
    add(cx - 58, cz - 58, cx + 58, cz + 58, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d < 11.5) { set(x, y - 1, z, d > 10.3 ? B.BRICK : ((dx + dz) % 4 === 0 && (dx - dz) % 4 === 0 ? B.COBBLE : B.PATH)); continue; }
        if ((Math.abs(dx) < 2.5 || Math.abs(dz) < 2.5) && d < 58.5) { set(x, y - 1, z, B.PATH); continue; }
        for (const p of paths) if (dx >= p[0] && dx <= p[2] && dz >= p[1] && dz <= p[3]) { set(x, y - 1, z, B.PATH); break; }
        // flower beds around the plaza
        if (d > 12.2 && d < 13.4 && Math.abs(dx) > 5 && Math.abs(dz) > 5 && ((dx + dz) & 1) === 0) set(x, y, z, B.FLOWERS);
      }
    });
    // fountain
    add(cx - 3, cz - 3, cx + 3, cz + 3, y, (set) => {
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const e = Math.max(Math.abs(i), Math.abs(j)), m = Math.abs(i) + Math.abs(j);
        if (m > 5) continue;
        set(cx + i, y - 1, cz + j, B.MARBLE);
        set(cx + i, y, cz + j, e === 3 || m === 5 ? B.MARBLE : B.WATER);
      }
      column(set, cx, y, y + 2, cz, B.MARBLE); set(cx, y + 3, cz, B.CRYS_CYAN);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) set(cx + i, y + 1, cz + j, B.WATER);
    });
    // Rift Gate court (north-east of the plaza)
    const [px, pz] = PORTAL_POS;
    add(px - 7, pz - 4, px + 7, pz + 4, y, (set) => {
      for (let i = -7; i <= 7; i++) for (let j = -4; j <= 4; j++) set(px + i, y - 1, pz + j, Math.abs(i) === 7 || Math.abs(j) === 4 || (i + j) % 3 === 0 ? B.OBSIDIAN : B.BRICK);
      for (let i = -3; i <= 3; i++) for (let k = 0; k <= 7; k++) set(px + i, y + k, pz, Math.abs(i) === 3 || k === 7 ? B.OBSIDIAN : B.PORTAL);
      set(px - 3, y + 8, pz, B.CRYS_PURPLE); set(px + 3, y + 8, pz, B.CRYS_PURPLE); set(px, y + 8, pz, B.CRYS_PURPLE);
      for (const [i, j] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) { column(set, px + i, y, y + 1, pz + j, B.OBSIDIAN); set(px + i, y + 2, pz + j, B.CRYS_PURPLE); }
    });
    this.portal = { x: px + 0.5, y, z: pz + 0.5 };
    // buildings
    const H = (x, z, w, d, o) => this.house(add, cx + x, cz + z, w, d, y, o);
    H(-17, -31, 12, 11, { door: 'e', h: 6, wall: B.BRICK, roof: B.SPRUCE, floor: B.DARKPLANK, chimney: [2, 2], inside: (set) => { // elder hall
      fill(set, cx - 14, y, cz - 27, cx - 12, y, cz - 25, B.DARKPLANK); set(cx - 13, y + 1, cz - 26, B.LANTERN);
      for (let j = -29; j <= -23; j += 2) { set(cx - 16, y, cz + j, B.CRATE); set(cx - 16, y + 1, cz + j, B.CRATE); }
      set(cx - 16, y, cz - 22, B.BED); set(cx - 15, y, cz - 22, B.WOOL_BLUE); set(cx - 11, y + 5, cz - 26, B.LANTERN);
    } });
    add(cx - 5, cz - 29, cx - 5, cz - 23, y, (set) => { for (const j of [-28, -24]) { set(cx - 5, y + 3, cz + j, B.WOOL_BLUE); set(cx - 5, y + 4, cz + j, B.WOOL_BLUE); } });
    H(-15, -47, 8, 7, { door: 'e', roof: B.ROOF, chimney: [1, 1] });
    H(7, -52, 8, 7, { door: 'w', roof: B.HAY, wall: B.COBBLE });
    H(-30, -13, 8, 7, { door: 's', roof: B.SPRUCE });
    H(-46, -14, 9, 8, { door: 's', roof: B.ROOF, wall: B.COBBLE, chimney: [1, 1] });
    H(-27, 5, 10, 8, { door: 'n', roof: B.HAY, inside: (set) => { // general store
      for (let i = -26; i <= -19; i++) if (i !== -22 && i !== -23) { set(cx + i, y, cz + 11, i % 2 ? B.CRATE : B.BARREL); if (i % 3 === 0) set(cx + i, y + 1, cz + 11, B.CRATE); }
      fill(set, cx - 25, y, cz + 8, cx - 20, y, cz + 8, B.PLANKS); set(cx - 22, y + 3, cz + 9, B.LANTERN);
    } });
    add(cx - 25, cz + 4, cx - 19, cz + 4, y, (set) => {
      for (let i = -24; i <= -20; i++) set(cx + i, y + 3, cz + 4, i % 2 ? B.WOOL_GREEN : B.WOOL_WHITE);
      set(cx - 25, y, cz + 4, B.CRATE); set(cx - 24, y, cz + 4, B.CRATE); set(cx - 25, y + 1, cz + 4, B.CRATE); set(cx - 19, y, cz + 4, B.BARREL);
    });
    H(5, 16, 13, 11, { door: 'w', door2: true, h: 5, roof: B.ROOF, chimney: [6, 1], inside: (set) => { // inn
      for (const j of [18, 20, 22, 24]) { set(cx + 16, y, cz + j, B.BED); set(cx + 15, y, cz + j, B.WOOL_RED); }
      fill(set, cx + 8, y, cz + 24, cx + 10, y, cz + 24, B.PLANKS); set(cx + 7, y, cz + 25, B.BARREL); set(cx + 8, y, cz + 25, B.BARREL);
      set(cx + 11, y, cz + 17, B.MAGMA); set(cx + 10, y, cz + 17, B.BRICK); set(cx + 12, y, cz + 17, B.BRICK); set(cx + 11, y + 1, cz + 17, B.BRICK);
      set(cx + 8, y, cz + 19, B.PLANKS); set(cx + 8, y, cz + 20, B.PLANKS);
      set(cx + 9, y + 4, cz + 21, B.LANTERN); set(cx + 13, y + 4, cz + 21, B.LANTERN);
    } });
    add(cx + 4, cz + 18, cx + 4, cz + 23, y, (set) => {
      for (let j = 18; j <= 23; j++) set(cx + 4, y + 3, cz + j, j % 2 ? B.WOOL_YELLOW : B.WOOL_RED);
      set(cx + 4, y, cz + 19, B.STASH);
    });
    this.stashAt(cx + 4, y, cz + 19, 0);
    this.restSpots.push({ x: cx + 14.5, y, z: cz + 20.5, zone: 0 });
    H(5, 32, 8, 7, { door: 'w', roof: B.SPRUCE });
    H(-13, 36, 8, 7, { door: 'e', roof: B.ROOF, wall: B.COBBLE });
    // smithy: open-fronted forge
    add(cx + 12, cz + 4, cx + 24, cz + 13, y, (set) => {
      for (let i = 13; i <= 23; i++) for (let j = 5; j <= 12; j++) {
        set(cx + i, y - 1, cz + j, B.COBBLE);
        const wall = i === 13 || i === 23 || j === 12;
        for (let k = 0; k < 4; k++) set(cx + i, y + k, cz + j, wall ? B.BRICK : B.AIR);
      }
      fill(set, cx + 12, y + 4, cz + 4, cx + 24, y + 4, cz + 13, B.BASALT);
      for (const i of [13, 23]) column(set, cx + i, y, y + 3, cz + 5, B.LOG);
      set(cx + 21, y, cz + 10, B.MAGMA); set(cx + 21, y, cz + 11, B.MAGMA); set(cx + 20, y, cz + 11, B.BRICK); set(cx + 22, y, cz + 11, B.BRICK);
      column(set, cx + 21, y + 1, y + 7, cz + 11, B.BRICK);
      set(cx + 17, y, cz + 8, B.ANVIL); set(cx + 15, y, cz + 10, B.BARREL); set(cx + 14, y, cz + 11, B.CRATE); set(cx + 15, y, cz + 11, B.CRATE);
      set(cx + 18, y + 3, cz + 8, B.LANTERN);
    });
    // stable with paddock
    add(cx + 29, cz + 6, cx + 47, cz + 27, y, (set) => {
      for (let i = 30; i <= 46; i++) {
        for (let k = 0; k < 3; k++) set(cx + i, y + k, cz + 16, B.PLANKS);
        if (i % 4 === 2) { for (let j = 10; j <= 15; j++) set(cx + i, y, cz + j, B.FENCE); column(set, cx + i, y, y + 2, cz + 10, B.LOG); }
        set(cx + i, y, cz + 27, i === 38 ? B.AIR : B.FENCE);
      }
      for (let j = 8; j <= 16; j++) for (let k = 0; k < 3; k++) { set(cx + 30, y + k, cz + j, B.PLANKS); set(cx + 46, y + k, cz + j, B.PLANKS); }
      for (const i of [30, 38, 46]) column(set, cx + i, y, y + 2, cz + 7, B.LOG);
      fill(set, cx + 29, y + 3, cz + 6, cx + 47, y + 3, cz + 17, B.HAY);
      for (let j = 17; j <= 27; j++) { set(cx + 30, y, cz + j, B.FENCE); set(cx + 46, y, cz + j, B.FENCE); }
      set(cx + 31, y, cz + 15, B.HAY); set(cx + 32, y, cz + 15, B.HAY); set(cx + 31, y + 1, cz + 15, B.HAY); set(cx + 44, y, cz + 9, B.BARREL);
      set(cx + 43, y, cz + 15, B.HAY); set(cx + 36, y + 2, cz + 15, B.LANTERN);
    });
    // training yard
    add(cx + 26, cz - 22, cx + 44, cz - 6, y, (set) => {
      for (let i = 26; i <= 44; i++) { set(cx + i, y, cz - 22, B.FENCE); if (i < 34 || i > 36) set(cx + i, y, cz - 6, B.FENCE); }
      for (let j = -22; j <= -6; j++) { set(cx + 26, y, cz + j, B.FENCE); set(cx + 44, y, cz + j, B.FENCE); }
      for (const [i, j] of [[26, -22], [44, -22], [26, -6], [44, -6], [33, -6], [37, -6]]) column(set, cx + i, y, y + 1, cz + j, B.LOG);
      for (const [i, j] of [[30, -17], [35, -18], [40, -17]]) { set(cx + i, y, cz + j, B.FENCE); set(cx + i, y + 1, cz + j, B.DUMMY); }
      for (const i of [31, 39]) { set(cx + i, y, cz - 21, B.HAY); set(cx + i, y + 1, cz - 21, B.DUMMY); set(cx + i + 1, y, cz - 21, B.HAY); }
      set(cx + 43, y, cz - 12, B.CRATE); set(cx + 43, y, cz - 13, B.BARREL); set(cx + 43, y + 1, cz - 12, B.CRATE); set(cx + 27, y, cz - 9, B.ANVIL);
    });
    // farm: fenced field, 8 soil plots, irrigation, scarecrow
    const plotX = [-44, -41, -35, -32], plotZ = [19, 29];
    add(cx - 46, cz + 14, cx - 30, cz + 34, y, (set, x0, z0, x1, z1) => {
      for (let x = Math.max(x0, cx - 46); x <= Math.min(x1, cx - 30); x++) for (let z = Math.max(z0, cz + 14); z <= Math.min(z1, cz + 34); z++) {
        const i = x - cx, j = z - cz, e = i === -46 || i === -30 || j === 14 || j === 34;
        if (e) { if (!(j === 14 && i >= -39 && i <= -37)) set(x, y, z, (i === -46 || i === -30) && (j === 14 || j === 34) ? B.LOG : B.FENCE); continue; }
        if (j === 24) { set(x, y - 1, z, i >= -39 && i <= -37 ? B.PLANKS : B.WATER); continue; }
        set(x, y - 1, z, i >= -39 && i <= -37 ? B.PATH : B.DIRT);
      }
      for (const i of plotX) for (const j of plotZ) set(cx + i, y - 1, cz + j, B.SOIL);
      set(cx - 44, y, cz + 32, B.FENCE); set(cx - 44, y + 1, cz + 32, B.HAY); set(cx - 44, y + 2, cz + 32, B.MUSHROOM); set(cx - 45, y + 1, cz + 32, B.WOOL_RED); set(cx - 43, y + 1, cz + 32, B.WOOL_RED);
      set(cx - 31, y, cz + 32, B.HAY); set(cx - 32, y, cz + 32, B.HAY); set(cx - 31, y, cz + 33, B.HAY); set(cx - 31, y + 1, cz + 32, B.HAY);
      for (const i of [-40, -36]) column(set, cx + i, y, y + 1, cz + 14, B.LOG);
    });
    for (const j of plotZ) for (const i of plotX) this.farmPlots.push({ x: cx + i + 0.5, y, z: cz + j + 0.5 });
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
    // well
    add(cx - 39, cz - 31, cx - 37, cz - 29, y, (set) => {
      for (let i = -39; i <= -37; i++) for (let j = -31; j <= -29; j++) { const c = i === -38 && j === -30; set(cx + i, y, cz + j, c ? B.WATER : B.COBBLE); if (c) set(cx + i, y - 1, cz + j, B.WATER); set(cx + i, y + 3, cz + j, B.ROOF); }
      column(set, cx - 39, y + 1, y + 2, cz - 31, B.LOG); column(set, cx - 37, y + 1, y + 2, cz - 29, B.LOG);
    });
    // market stalls along the south street, treasure chest, bounty board, waystone
    this.stall(add, cx - 7, cz + 16, y, 'e', B.WOOL_RED);
    this.stall(add, cx - 7, cz + 22, y, 'e', B.WOOL_BLUE);
    this.stall(add, cx - 7, cz + 28, y, 'e', B.WOOL_YELLOW);
    add(cx - 8, cz + 5, cx - 8, cz + 5, y, (set) => set(cx - 8, y, cz + 5, B.CHEST));
    this.chest(cx - 8, y, cz + 5, 0);
    this.board(add, cx + 5, cz - 8, y, 'x', 0);
    this.waystone(add, cx + 7, cz + 7, y, 0, 'village', CAMP_NAMES[0]);
    for (const [lx, lz] of [[10, -10], [-10, -10], [-10, 10], [10, 10], [3, -18], [-3, -36], [3, -40], [18, -3], [26, 3], [48, -3], [3, 14], [3, 30],
      [3, 44], [-3, 44], [-14, -3], [-34, -3], [-14, 3], [-30, 3], [-50, 3], [-3, -54], [54, 3], [3, 54], [-54, -3]]) this.lamp(add, cx + lx, cz + lz, y);
    for (const [tx, tz, th] of [[-30, -40, 5], [-46, -30, 6], [30, -42, 5], [46, -32, 6], [28, 36, 6], [-18, 50, 5], [40, 38, 5], [21, -15, 5], [-22, -20, 5], [18, 44, 6]]) {
      add(cx + tx - 3, cz + tz - 3, cx + tx + 3, cz + tz + 3, y, (set) => blobTree(set, cx + tx, y, cz + tz, B.LOG, (tx + tz) % 3 === 0 ? B.LEAVES_GOLD : B.LEAVES, th, 2));
    }
    spot('elder', -4, -24); spot('smith', 18, 3); spot('inn', 3, 24); spot('merchant0', -7, 22); spot('stable', 38, 4);
    spot('trainer', 35, -10); spot('v1', -27, -4); spot('v2', -4, 12); spot('v3', 4, -45); spot('v4', -36, 12); spot('v5', 24, 27);
    spot('twinA', -5, 7); spot('twinB', 4, 8);
    this.spawn = [cx + 0.5, y, cz + 9.5];
  }

  buildCamp(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const floors = [0, B.PATH, B.SANDSTONE, B.PLANKS, B.COBBLE, B.DARKPLANK, B.MARBLE, B.BRICK, B.OBSIDIAN];
    const rims = [0, B.MOSSY, B.CLAY_ORANGE, B.BRICK, B.BRICK, B.PACKED_ICE, B.CRYS_CYAN, B.BASALT, B.VOID];
    const cloths = [0, B.WOOL_GREEN, B.WOOL_RED, B.WOOL_BLUE, B.WOOL_WHITE, B.WOOL_BLUE, B.WOOL_PURPLE, B.WOOL_YELLOW, B.WOOL_PURPLE];
    const posts = [0, B.LOG, B.LOG, B.LOG, B.LOG, B.LOG, B.WHITELOG, B.BASALT, B.DEADWOOD];
    const lights = [0, B.LANTERN, B.LANTERN, B.LANTERN, B.LANTERN, B.LANTERN, B.CRYS_PINK, B.MAGMA, B.CRYS_PURPLE];
    add(cx - 16, cz - 16, cx + 16, cz + 16, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 15.6) set(x, y - 1, z, d > 14.4 ? rims[zone] : (d < 3.4 && d > 2.2 ? rims[zone] : floors[zone]));
      }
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
        default: column(set, ex - 1, y, y + 4, ez, B.OBSIDIAN); column(set, ex + 2, y, y + 4, ez, B.OBSIDIAN); fill(set, ex - 1, y + 5, ez, ex + 2, y + 5, ez, B.VOID); set(ex, y + 5, ez, B.CRYS_PURPLE); set(ex + 1, y + 4, ez, B.CRYS_PURPLE);
      }
    });
    this.chest(cx - 9, y, cz + 5, zone);
    this.stashAt(cx - 6, y, cz + 7, zone);
    const rest = this.tent(add, cx - 8, cz - 5, y, 's', cloths[zone]);
    this.restSpots.push({ x: rest[0] + 0.5, y, z: rest[1] + 0.5, zone });
    this.stall(add, cx + 8, cz - 9, y, 's', cloths[zone] === B.WOOL_RED ? B.WOOL_YELLOW : B.WOOL_RED);
    this.waystone(add, cx + 7, cz + 7, y, zone, 'camp' + zone, CAMP_NAMES[zone]);
    this.board(add, cx + 4, cz + 12, y, 'x', zone);
    for (const [lx, lz] of [[-4, -13], [13, 4], [-13, 4], [12, -4]]) this.lamp(add, cx + lx, cz + lz, y, posts[zone], lights[zone]);
    this.npcSpots['keeper' + zone] = [cx - 4.5, y, cz + 4.5];
    this.npcSpots['merchant' + zone] = [cx + 8.5, y, cz - 8.5];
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
    this.restSpots.push({ x: cx - 5.5, y, z: cz + 6.5, zone });
    this.npcSpots['scout' + zone] = [cx - 3.5, y, cz - 3.5];
  }

  buildAltar(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const mats = [0, B.LOG, B.SANDSTONE, B.BRICK, B.STONE, B.PACKED_ICE, B.CRYS_PURPLE, B.OBSIDIAN, B.VOID];
    const tops = [0, B.LEAVES, B.GOLD, B.CRYS_CYAN, B.GLOW, B.CRYS_CYAN, B.CRYS_PINK, B.MAGMA, B.CRYS_PURPLE];
    const floors = [0, B.MOSSY, B.SANDSTONE, B.BRICK, B.COBBLE, B.BRICK, B.MARBLE, B.BASALT, B.OBSIDIAN];
    add(cx - 14, cz - 14, cx + 14, cz + 14, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 13.5) set(x, y - 1, z, d > 12.2 || (Math.abs(d - 7) < 0.6) ? mats[zone] : (d < 2.6 ? B.OBSIDIAN : floors[zone]));
      }
      for (let a = 0; a < 8; a++) {
        const X = Math.round(cx + Math.cos(a * Math.PI / 4 + 0.39) * 11.3), Z = Math.round(cz + Math.sin(a * Math.PI / 4 + 0.39) * 11.3);
        const hh = 5 + (a % 2) * 2;
        column(set, X, y, y + hh - 1, Z, mats[zone]);
        set(X, y + hh, Z, tops[zone]);
      }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y, cz + j, B.OBSIDIAN);
      set(cx, y + 1, cz, B.ALTAR);
      if (zone === 8) { // the Void Throne looms behind the altar
        for (let j = -3; j <= 3; j++) for (let k = 0; k <= 9 - Math.abs(j) * 2 + (Math.abs(j) === 3 ? 3 : 0); k++) set(cx + 9, y + k, cz + j, k > 6 && j === 0 ? B.CRYS_PURPLE : B.VOID);
        fill(set, cx + 7, y, cz - 2, cx + 8, y, cz + 2, B.OBSIDIAN); fill(set, cx + 8, y + 1, cz - 1, cx + 8, y + 1, cz + 1, B.OBSIDIAN);
        set(cx + 9, y + 7, cz - 3, B.CRYS_PURPLE); set(cx + 9, y + 7, cz + 3, B.CRYS_PURPLE);
      }
    });
    this.altars[zone] = { x: cx + 0.5, y, z: cz + 0.5, zone };
  }

  buildLair(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const walls = [0, B.MOSSY, B.SANDSTONE, B.MOSSY, B.COBBLE, B.PACKED_ICE, B.CRYS_PURPLE, B.BASALT];
    const floors = [0, B.MOSSGRASS, B.SAND, B.GRAVEL, B.GRAVEL, B.SNOW, B.MARBLE, B.ASH];
    const totems = [0, B.LOG, B.DEADWOOD, B.LOG, B.LOG, B.DEADWOOD, B.WHITELOG, B.DEADWOOD];
    add(cx - 10, cz - 10, cx + 10, cz + 10, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d >= 9.6) continue;
        set(x, y - 1, z, hash2(x, z, 77) < 0.35 ? walls[zone] : floors[zone]);
        if (d > 8.2 && Math.abs(dx) > 2.5 && Math.abs(dz) > 2.5) {
          const hh = 1 + Math.floor(hash2(x >> 1, z >> 1, 78) * 3.4);
          if (hash2(x >> 1, z >> 1, 79) > 0.22) column(set, x, y, y + hh - 1, z, walls[zone]);
        }
      }
      // trophy totem and bones
      column(set, cx + 5, y, y + 3, cz - 5, totems[zone]); set(cx + 5, y + 4, cz - 5, B.BONE); set(cx + 4, y + 3, cz - 5, B.WOOL_RED); set(cx + 4, y + 2, cz - 5, B.WOOL_RED);
      column(set, cx - 5, y, y + 2, cz - 5, totems[zone]); set(cx - 5, y + 3, cz - 5, B.BONE);
      set(cx - 6, y, cz + 4, B.BONE); set(cx - 5, y, cz + 5, B.BONE); set(cx + 6, y, cz + 5, B.BONE); set(cx + 4, y, cz + 6, zone === 7 ? B.MAGMA : B.BONE);
    });
    this.lairs[zone] = { x: cx + 0.5, y, z: cz + 0.5, zone };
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
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const ci = x + z * 16, h = col.h[ci], zone = col.zone[ci], road = col.road[ci], lvl = col.lvl[ci], tag = col.tag[ci];
      const wx = X0 + x, wz = Z0 + z;
      const wet = lvl > 0, beach = h <= SEA + 1;
      let top, sub, deep = B.STONE;
      switch (zone) {
        case 0: top = wet ? (h < SEA - 4 ? B.GRAVEL : B.SAND) : beach ? B.SAND : B.GRASS; sub = beach ? B.SAND : B.DIRT; break;
        case 1: top = wet ? (h < SEA - 4 ? B.GRAVEL : B.SAND) : beach ? B.SAND : (vnoise(wx / 9, wz / 9, 13) > 0.5 ? B.MOSSGRASS : B.GRASS); sub = beach ? B.SAND : B.DIRT; break;
        case 2: top = !wet && h > SEA + 2 && vnoise(wx / 11, wz / 11, 14) > 0.72 ? B.DRYGRASS : B.SAND; sub = B.SANDSTONE; break;
        case 3: top = h <= SEA + 2 ? (h < 11 ? B.GRAVEL : B.SAND) : B.GRASS; sub = h <= SEA + 2 ? B.SAND : B.DIRT; break;
        case 4: { const n = hash2(wx, wz, 7); top = h > 44 + n * 3 ? B.SNOW : h > 35 + n * 4 ? (n > 0.9 ? B.GRAVEL : B.STONE) : beach ? (wet ? B.GRAVEL : B.SAND) : B.GRASS; sub = h > 35 ? B.STONE : B.DIRT; break; }
        case 5: top = wet ? B.GRAVEL : (h > 33 ? B.SNOW : B.SNOWGRASS); sub = h > 33 ? B.SNOW : B.DIRT; break;
        case 6: top = wet ? B.SAND : B.TURF; sub = B.STONE; break;
        case 7: { const n = hash2(wx, wz, 8); top = n < 0.035 ? B.MAGMA : (vnoise(wx / 10, wz / 10, 15) > 0.6 ? B.ASH : B.BASALT); sub = B.BASALT; deep = B.BASALT; break; }
        default: { const n = hash2(wx, wz, 9); top = wet ? B.VOID : n < 0.025 ? B.OBSIDIAN : (vnoise(wx / 8, wz / 8, 16) > 0.55 ? B.VOIDGRASS : B.VOID); sub = B.VOID; deep = B.VOID; }
      }
      if (tag === TAG_GLACIER) { top = B.SNOW; sub = B.PACKED_ICE; } else if (tag === TAG_RIVER && h <= SEA + 1 && zone !== 7) top = h < SEA - 1 ? B.GRAVEL : B.SAND;
      if (road === 1) top = ROAD_TOP[zone];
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
      if (cc.flat[ci] || cc.road[ci] || cc.rd[ci] < 28) continue;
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
          default: type = r < 0.6 ? 'spire' : null;
        }
        if (type) m = { x, z, y: h + 1, zone, type, s: hash2(mx, mz, 204) };
      }
    }
    if (this.megaCache.size > 6000) this.megaCache.clear();
    this.megaCache.set(k, m);
    return m;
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
  buildMesh(c) {
    const P = World._pad || (World._pad = new Uint8Array(18 * 18 * WH));
    const { cx, cz, data } = c;
    const X0 = cx * 16, Z0 = cz * 16;
    // fill padded copy
    const nbs = [];
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const ncx = cx + dx, ncz = cz + dz;
      nbs.push(ncx < 0 || ncz < 0 || ncx >= NCH || ncz >= NCH ? null : (dx === 0 && dz === 0 ? data : this.chunk(ncx, ncz).data));
    }
    let maxY = 0;
    for (let y = 0; y < WH; y++) for (let z = -1; z <= 16; z++) {
      const nz = z < 0 ? 0 : z > 15 ? 2 : 1, lz = z & 15;
      for (let x = -1; x <= 16; x++) {
        const nx = x < 0 ? 0 : x > 15 ? 2 : 1;
        const d = nbs[nx + nz * 3];
        const v = d ? d[(x & 15) + lz * 16 + y * 256] : B.AIR;
        P[(x + 1) + (z + 1) * 18 + y * 324] = v;
        if (v && y > maxY) maxY = y;
      }
    }
    const pos = [], uv = [], colr = [], idx = [];
    const wpos = [], wuv = [], wcol = [], widx = [];
    // below the world counts as bedrock so the hidden underside is never meshed
    const at = (x, y, z) => (y < 0 ? B.BEDROCK : y >= WH ? 0 : P[(x + 1) + (z + 1) * 18 + y * 324]);
    const op = (x, y, z) => OPAQUE[at(x, y, z)];
    const AO = [0.52, 0.68, 0.84, 1];
    const eps = 0.0008, ts = 1 / ATLAS_N;
    const a = [0, 0, 0, 0];
    for (let y = 0; y <= maxY; y++) for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const id = data[x + z * 16 + y * 256];
      if (!id) continue;
      const d = DEF[id];
      const trans = !d.opaque && !d.solid; // water / portal
      for (let f = 0; f < 6; f++) {
        const F = FACES[f], dx = F.d[0], dy = F.d[1], dz = F.d[2];
        const nb = at(x + dx, y + dy, z + dz);
        if (trans) { if (nb === id || OPAQUE[nb]) continue; if (id === B.WATER && nb !== B.AIR) continue; }
        else if (OPAQUE[nb]) continue;
        const tile = d.tiles[F.t];
        const u0 = (tile % ATLAS_N) * ts + eps, v0 = 1 - (Math.floor(tile / ATLAS_N) + 1) * ts + eps, us = ts - 2 * eps;
        const p = trans ? wpos : pos, uu = trans ? wuv : uv, cc = trans ? wcol : colr, ii = trans ? widx : idx;
        const base = p.length / 3;
        a[0] = a[1] = a[2] = a[3] = 0;
        const topLow = id === B.WATER && at(x, y + 1, z) !== B.WATER ? 0.14 : 0;
        for (let k = 0; k < 4; k++) {
          const C = F.c[k];
          p.push(X0 + x + C[0], y + C[1] - (C[1] ? topLow : 0), Z0 + z + C[2]);
          uu.push(u0 + (k === 1 || k === 2 ? us : 0), v0 + (k >= 2 ? us : 0));
          let br = F.s;
          if (d.bright) br = 0.92 + F.s * 0.08;
          else if (!trans) {
            // ambient occlusion
            let s1, s2, cn;
            const ox = C[0] * 2 - 1, oy = C[1] * 2 - 1, oz = C[2] * 2 - 1;
            if (dx) { s1 = op(x + dx, y + oy, z); s2 = op(x + dx, y, z + oz); cn = op(x + dx, y + oy, z + oz); }
            else if (dy) { s1 = op(x + ox, y + dy, z); s2 = op(x, y + dy, z + oz); cn = op(x + ox, y + dy, z + oz); }
            else { s1 = op(x + ox, y, z + dz); s2 = op(x, y + oy, z + dz); cn = op(x + ox, y + oy, z + dz); }
            a[k] = s1 && s2 ? 0 : 3 - s1 - s2 - cn;
            br *= AO[a[k]];
          }
          cc.push(br, br, br);
        }
        if (a[0] + a[2] < a[1] + a[3]) ii.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
        else ii.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
    this.dispose(c);
    const mk = (p, u, cl, ix, mat) => {
      if (!ix.length) return null;
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
      g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3));
      g.setIndex(ix);
      g.computeBoundingSphere();
      const m = new THREE.Mesh(g, mat);
      m.matrixAutoUpdate = false;
      this.scene.add(m);
      return m;
    };
    c.mesh = mk(pos, uv, colr, idx, this.matSolid) || false;
    c.water = mk(wpos, wuv, wcol, widx, this.matWater);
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

// ---------------------------------------------------------------- surface themes & features
const MEGA = 48;
const ROAD_TOP = [B.PATH, B.PATH, B.CLAY_ORANGE, B.PATH, B.COBBLE, B.PATH, B.MARBLE, B.BRICK, B.OBSIDIAN];
const DECK = [B.PLANKS, B.PLANKS, B.PLANKS, B.PLANKS, B.COBBLE, B.DARKPLANK, B.MARBLE, B.BRICK, B.OBSIDIAN];
const RAIL = [B.FENCE, B.FENCE, B.FENCE, B.FENCE, B.BRICK, B.FENCE, B.CRYS_PINK, B.BASALT, B.VOID];
const PILLAR = [B.LOG, B.LOG, B.LOG, B.LOG, B.BRICK, B.LOG, B.MARBLE, B.BASALT, B.VOID];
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
        if (d < 4.6) set(x + i, y + th, z + j, B.MUSHROOM, true);
        if (d < 3.2) set(x + i, y + th + 1, z + j, B.MUSHROOM, true);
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
const MAP_BASE = [[104, 178, 80], [50, 128, 60], [228, 208, 150], [120, 190, 96], [150, 150, 156], [238, 244, 250], [120, 200, 200], [82, 60, 62], [70, 52, 100]];
export function mapColor(o) {
  const z = o.zone, h = o.h;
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
