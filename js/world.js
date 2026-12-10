// World generation, chunk storage and meshing for Adventure of Dimensions.
import * as THREE from 'three';

export const CH = 16, WH = 64, SEA = 20, WORLD = 640, LAVA_LVL = 23;

// ---------------------------------------------------------------- blocks
export const B = {
  AIR: 0, GRASS: 1, DIRT: 2, STONE: 3, SAND: 4, SANDSTONE: 5, WATER: 6, LOG: 7, LEAVES: 8, PLANKS: 9,
  SNOW: 10, ICE: 11, LAVA: 12, BASALT: 13, OBSIDIAN: 14, CRYS_PINK: 15, CRYS_CYAN: 16, CRYS_PURPLE: 17,
  TURF: 18, PATH: 19, COBBLE: 20, ROOF: 21, GLASS: 22, CACTUS: 23, SPRUCE: 24, VOID: 25, DEADWOOD: 26,
  GLOW: 27, MAGMA: 28, BEDROCK: 29, WAYSTONE: 30, ALTAR: 31, CHEST: 32, PORTAL: 33, WOOL_RED: 34,
  WOOL_WHITE: 35, HAY: 36, SNOWLEAF: 37, BRICK: 38, WHITELOG: 39, GOLD: 40, SNOWGRASS: 41,
};

// tile indices in the atlas
const T = {
  grassTop: 0, grassSide: 1, dirt: 2, stone: 3, sand: 4, sandstone: 5, water: 6, logSide: 7, logTop: 8,
  leaves: 9, planks: 10, snow: 11, ice: 12, lava: 13, basalt: 14, obsidian: 15, crysPink: 16, crysCyan: 17,
  crysPurple: 18, turfTop: 19, turfSide: 20, path: 21, cobble: 22, roof: 23, glass: 24, cactus: 25,
  spruce: 26, voidstone: 27, deadwood: 28, glow: 29, magma: 30, bedrock: 31, waystone: 32, altar: 33,
  chest: 34, portal: 35, woolRed: 36, woolWhite: 37, hay: 38, snowleaf: 39, brick: 40, whitelog: 41,
  gold: 42, snowSide: 43, chestTop: 44, amethyst: 45,
};

// [name, top, side, bottom, flags]  flags: s=solid o=opaque f=fluid u=unbreakable b=bright
const DEF = [];
function def(id, name, top, side, bottom, flags = 'so') {
  DEF[id] = {
    name, tiles: [top, side, bottom], solid: flags.includes('s'), opaque: flags.includes('o'),
    fluid: flags.includes('f'), unbreakable: flags.includes('u'), bright: flags.includes('b'),
  };
}
def(B.AIR, 'Air', 0, 0, 0, '');
def(B.GRASS, 'Grass', T.grassTop, T.grassSide, T.dirt);
def(B.DIRT, 'Dirt', T.dirt, T.dirt, T.dirt);
def(B.STONE, 'Stone', T.stone, T.stone, T.stone);
def(B.SAND, 'Sand', T.sand, T.sand, T.sand);
def(B.SANDSTONE, 'Sandstone', T.sandstone, T.sandstone, T.sandstone);
def(B.WATER, 'Water', T.water, T.water, T.water, 'fu');
def(B.LOG, 'Log', T.logTop, T.logSide, T.logTop);
def(B.LEAVES, 'Leaves', T.leaves, T.leaves, T.leaves);
def(B.PLANKS, 'Planks', T.planks, T.planks, T.planks);
def(B.SNOW, 'Snow', T.snow, T.snow, T.snow);
def(B.ICE, 'Ice', T.ice, T.ice, T.ice);
def(B.LAVA, 'Lava', T.lava, T.lava, T.lava, 'ofub');
def(B.BASALT, 'Basalt', T.basalt, T.basalt, T.basalt);
def(B.OBSIDIAN, 'Obsidian', T.obsidian, T.obsidian, T.obsidian);
def(B.CRYS_PINK, 'Rose Crystal', T.crysPink, T.crysPink, T.crysPink, 'sob');
def(B.CRYS_CYAN, 'Sky Crystal', T.crysCyan, T.crysCyan, T.crysCyan, 'sob');
def(B.CRYS_PURPLE, 'Dusk Crystal', T.crysPurple, T.crysPurple, T.crysPurple, 'sob');
def(B.TURF, 'Crystal Turf', T.turfTop, T.turfSide, T.amethyst);
def(B.PATH, 'Path', T.path, T.path, T.dirt);
def(B.COBBLE, 'Cobble', T.cobble, T.cobble, T.cobble);
def(B.ROOF, 'Roof Tile', T.roof, T.roof, T.roof);
def(B.GLASS, 'Glass', T.glass, T.glass, T.glass);
def(B.CACTUS, 'Cactus', T.cactus, T.cactus, T.cactus);
def(B.SPRUCE, 'Pine Needles', T.spruce, T.spruce, T.spruce);
def(B.VOID, 'Voidstone', T.voidstone, T.voidstone, T.voidstone);
def(B.DEADWOOD, 'Deadwood', T.deadwood, T.deadwood, T.deadwood);
def(B.GLOW, 'Glowstone', T.glow, T.glow, T.glow, 'sob');
def(B.MAGMA, 'Magma Rock', T.magma, T.magma, T.magma, 'sob');
def(B.BEDROCK, 'Bedrock', T.bedrock, T.bedrock, T.bedrock, 'sou');
def(B.WAYSTONE, 'Waystone', T.waystone, T.waystone, T.waystone, 'soub');
def(B.ALTAR, 'Altar', T.altar, T.altar, T.altar, 'soub');
def(B.CHEST, 'Chest', T.chestTop, T.chest, T.chestTop, 'sou');
def(B.PORTAL, 'Rift', T.portal, T.portal, T.portal, 'ub');
def(B.WOOL_RED, 'Red Cloth', T.woolRed, T.woolRed, T.woolRed);
def(B.WOOL_WHITE, 'White Cloth', T.woolWhite, T.woolWhite, T.woolWhite);
def(B.HAY, 'Hay', T.hay, T.hay, T.hay);
def(B.SNOWLEAF, 'Snowy Needles', T.snow, T.snowleaf, T.spruce);
def(B.BRICK, 'Stone Brick', T.brick, T.brick, T.brick);
def(B.WHITELOG, 'Pale Log', T.logTop, T.whitelog, T.logTop);
def(B.GOLD, 'Gold Block', T.gold, T.gold, T.gold, 'sob');
def(B.SNOWGRASS, 'Snowy Ground', T.snow, T.snowSide, T.dirt);
export const BLOCKS = DEF;

const N_BLOCKS = 64;
const SOLID = new Uint8Array(N_BLOCKS), OPAQUE = new Uint8Array(N_BLOCKS);
DEF.forEach((d, i) => { SOLID[i] = d.solid ? 1 : 0; OPAQUE[i] = d.opaque ? 1 : 0; });

// ---------------------------------------------------------------- atlas
const ATLAS_N = 8, TILE = 16;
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
  tile(T.grassTop, [98, 170, 72], 16);
  tile(T.dirt, [128, 92, 62], 16);
  tile(T.grassSide, [128, 92, 62], 16, (x, y, r) => (y < 3 + (r() * 3 | 0) ? [98 + r() * 12, 170, 72] : null));
  tile(T.stone, [130, 132, 138], 10, (x, y, r) => (r() < 0.08 ? 0.8 : 1));
  tile(T.sand, [226, 208, 152], 8);
  tile(T.sandstone, [208, 184, 126], 6, (x, y) => (y % 5 === 0 ? 0.86 : 1));
  tile(T.water, [58, 128, 220], 8, (x, y) => ((x + y * 3) % 9 === 0 ? 1.18 : 1));
  tile(T.logSide, [108, 78, 48], 10, (x) => (x % 4 === 0 ? 0.78 : 1));
  tile(T.logTop, [168, 132, 84], 8, (x, y) => { const d = Math.max(Math.abs(x - 7.5), Math.abs(y - 7.5)); return d > 6.6 ? 0.6 : ((d | 0) % 2 ? 0.9 : 1); });
  tile(T.leaves, [58, 132, 52], 22, (x, y, r) => (r() < 0.16 ? 0.62 : 1));
  tile(T.planks, [186, 146, 92], 8, (x, y) => (y % 4 === 0 ? 0.74 : ((x + (Math.floor(y / 4) % 2) * 8) % 16 === 0 ? 0.8 : 1)));
  tile(T.snow, [240, 246, 252], 4);
  tile(T.ice, [160, 208, 240], 6, (x, y) => ((x * 2 + y) % 11 === 0 ? 1.12 : 1));
  tile(T.lava, [246, 120, 26], 20, (x, y, r) => (r() < 0.2 ? [255, 214, 70] : (r() < 0.12 ? [200, 60, 16] : null)));
  tile(T.basalt, [62, 58, 64], 12, (x) => (x % 5 === 0 ? 0.8 : 1));
  tile(T.obsidian, [34, 24, 52], 16, (x, y, r) => (r() < 0.06 ? [110, 70, 170] : null));
  const crys = (t, col) => tile(t, col, 10, (x, y) => ((x + y) % 6 === 0 ? 1.3 : ((x - y + 16) % 7 === 0 ? 0.8 : 1)));
  crys(T.crysPink, [244, 130, 196]); crys(T.crysCyan, [110, 226, 238]); crys(T.crysPurple, [170, 112, 240]);
  tile(T.turfTop, [84, 190, 178], 14);
  tile(T.amethyst, [112, 88, 150], 12);
  tile(T.turfSide, [112, 88, 150], 12, (x, y, r) => (y < 3 + (r() * 3 | 0) ? [84, 190, 178] : null));
  tile(T.path, [176, 152, 110], 14, (x, y, r) => (r() < 0.1 ? 0.8 : 1));
  tile(T.cobble, [118, 118, 122], 14, brickFn(6, 5));
  tile(T.roof, [176, 70, 58], 10, brickFn(8, 4));
  tile(T.glass, [182, 226, 244], 3, (x, y) => (x === 0 || y === 0 || x === 15 || y === 15 ? 0.7 : ((x - y === 3 || x - y === 4) && x < 10 ? 1.2 : 1)));
  tile(T.cactus, [72, 150, 70], 10, (x) => (x % 4 === 1 ? 0.76 : 1));
  tile(T.spruce, [38, 92, 62], 22, (x, y, r) => (r() < 0.16 ? 0.62 : 1));
  tile(T.voidstone, [48, 40, 66], 14, (x, y, r) => (r() < 0.04 ? [150, 80, 220] : null));
  tile(T.deadwood, [72, 62, 62], 10, (x) => (x % 4 === 0 ? 0.75 : 1));
  tile(T.glow, [250, 216, 120], 16, (x, y, r) => (r() < 0.2 ? [255, 246, 190] : null));
  tile(T.magma, [70, 40, 36], 14, (x, y, r) => ((x * 3 + y * 5) % 7 === 0 || r() < 0.08 ? [250, 130, 30] : null));
  tile(T.bedrock, [52, 52, 56], 30);
  tile(T.waystone, [92, 100, 130], 8, (x, y) => ((x === 7 || x === 8) && y > 2 && y < 13 ? [120, 240, 255] : ((y === 5 || y === 9) && x > 4 && x < 11 ? [120, 240, 255] : null)));
  tile(T.altar, [70, 60, 90], 8, (x, y) => { const d = Math.abs(x - 7.5) + Math.abs(y - 7.5); return d < 5 && d > 3 ? [255, 210, 90] : (d < 1.5 ? [255, 120, 220] : null); });
  tile(T.chest, [150, 100, 48], 8, (x, y) => (x === 0 || x === 15 || y === 0 || y === 15 || y === 6 ? 0.6 : ((x === 7 || x === 8) && y > 4 && y < 9 ? [240, 208, 80] : 1)));
  tile(T.chestTop, [150, 100, 48], 8, (x, y) => (x === 0 || x === 15 || y === 0 || y === 15 ? 0.6 : 1));
  tile(T.portal, [150, 70, 230], 26, (x, y, r) => (r() < 0.14 ? [230, 170, 255] : null));
  tile(T.woolRed, [196, 60, 60], 8); tile(T.woolWhite, [236, 236, 232], 6);
  tile(T.hay, [214, 180, 60], 12, (x) => (x % 3 === 0 ? 0.84 : 1));
  tile(T.snowleaf, [38, 92, 62], 22, (x, y, r) => (y < 4 + (r() * 3 | 0) ? [240, 246, 252] : (r() < 0.16 ? 0.62 : 1)));
  tile(T.brick, [142, 140, 146], 8, brickFn(8, 8));
  tile(T.whitelog, [226, 222, 230], 6, (x, y, r) => (r() < 0.07 ? [90, 80, 110] : null));
  tile(T.gold, [246, 206, 60], 10, (x, y) => (x === 0 || y === 0 ? 1.2 : (x === 15 || y === 15 ? 0.75 : 1)));
  tile(T.snowSide, [128, 92, 62], 16, (x, y, r) => (y < 4 + (r() * 3 | 0) ? [240, 246, 252] : null));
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
const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------------------------------------------------------------- zones & landmarks
// Zone index order is the story order.
export const ZONES = [
  { id: 'valley', c: [320, 340], camp: [320, 340], altar: null },
  { id: 'woods', c: [475, 340], camp: [452, 340], altar: [520, 378] },
  { id: 'sand', c: [150, 360], camp: [178, 360], altar: [104, 328] },
  { id: 'water', c: [330, 520], camp: [330, 478], altar: [352, 562] },
  { id: 'mountains', c: [320, 185], camp: [320, 228], altar: [292, 158] },
  { id: 'frost', c: [330, 65], camp: [336, 104], altar: [372, 62] },
  { id: 'crystal', c: [505, 165], camp: [480, 196], altar: [545, 140] },
  { id: 'lava', c: [130, 540], camp: [152, 506], altar: [98, 566] },
  { id: 'shadow', c: [545, 545], camp: [528, 528], altar: [566, 566] },
];
const VOLCANO = [190, 578];
export const PORTAL_POS = [320, 326];

const ROADS = [
  [[320, 340], [452, 340], [520, 378]],
  [[320, 340], [178, 360], [104, 328]],
  [[320, 340], [330, 478], [352, 562]],
  [[320, 340], [320, 228], [292, 158]],
  [[320, 228], [345, 160], [336, 104], [372, 62]],
  [[452, 340], [480, 196], [545, 140]],
  [[178, 360], [152, 506], [98, 566]],
  [[528, 528], [566, 566]],
];

// Flat build sites. kind decides which structure is stamped there.
export const SITES = [];
function site(kind, x, z, r, extra = {}) { const s = { kind, x, z, r, h: -1, ...extra }; SITES.push(s); return s; }
site('village', 320, 340, 38, { zone: 0 });
ZONES.forEach((zn, i) => {
  if (i > 0) zn.campSite = site('camp', zn.camp[0], zn.camp[1], 9, { zone: i });
  if (zn.altar) zn.altarSite = site('altar', zn.altar[0], zn.altar[1], 14, { zone: i });
});
ZONES[0].campSite = SITES[0];
site('pyramid', 214, 300, 13, { zone: 2 });
// treasure shrines: [x, z, zone]
export const SHRINES = [
  [262, 392, 0], [382, 290, 0], [430, 402, 1], [540, 300, 1], [120, 412, 2], [72, 372, 2],
  [270, 548, 3], [404, 500, 3], [258, 196, 4], [384, 204, 4], [276, 76, 5], [420, 110, 5],
  [452, 122, 6], [560, 212, 6], [78, 500, 7], [206, 520, 7], [504, 572, 8], [586, 520, 8],
];
SHRINES.forEach((s) => site('shrine', s[0], s[1], 4, { zone: s[2] }));

// ---------------------------------------------------------------- height field
const dists = new Float64Array(ZONES.length);
function riverCarve(h, x, z) {
  const rv = Math.abs(sn(x / 120, z / 120, 3));
  return rv < 0.07 ? lerp(SEA - 3, h, smooth(rv / 0.07)) : h;
}
function zoneH(i, x, z, k) {
  const low = sn(x / 64, z / 64, 1), det = sn(x / 13, z / 13, 2) * k;
  switch (i) {
    case 0: return riverCarve(25 + 4 * low * k + 1.2 * det, x, z);
    case 1: return riverCarve(26.5 + 6 * low * k + 2 * det, x, z);
    case 2: { const r = 1 - Math.abs(sn(x / 44, z / 44, 4)); return 24 + 5 * r * r * k + det; }
    case 3: { const isl = sn(x / 46, z / 46, 5); return 11 + 6 * low + 2 * det + (isl > 0.22 ? Math.min(16, (isl - 0.22) * 46) : 0); }
    case 4: { const r = 1 - Math.abs(sn(x / 70, z / 70, 6)); return Math.min(61, 31 + 26 * r * r * (0.75 + 0.5 * low) * k + 3 * det); }
    case 5: return riverCarve(26 + 5 * low * k + 1.5 * det, x, z);
    case 6: return 27 + 7 * low * k + 2 * det;
    case 7: {
      let h = 26.5 + 8 * low * k + 2 * det;
      const dv = Math.hypot(x - VOLCANO[0], z - VOLCANO[1]);
      if (dv < 38) { h += (38 - dv) * 0.85; if (dv < 9) h = Math.min(h, 26.5 + 24 - (9 - dv) * 2.4); }
      return h;
    }
    default: {
      const ds = Math.hypot(x - ZONES[8].c[0], z - ZONES[8].c[1]);
      return 27 + 4 * low * k + 2 * det - (ds > 66 ? (ds - 66) * 0.7 : 0);
    }
  }
}
let _zone = 0;
function blendH(x, z, k) {
  const wx = x + 20 * sn(x / 80, z / 80, 11), wz = z + 20 * sn(x / 80, z / 80, 12);
  let dmin = 1e9, imin = 0;
  for (let i = 0; i < ZONES.length; i++) {
    const d = Math.hypot(wx - ZONES[i].c[0], wz - ZONES[i].c[1]);
    dists[i] = d; if (d < dmin) { dmin = d; imin = i; }
  }
  // keep landmark sites inside their own zone
  let hs = 0, ws = 0;
  for (let i = 0; i < ZONES.length; i++) {
    const t = 1 - (dists[i] - dmin) / 38;
    if (t > 0) { const w = t * t; hs += w * zoneH(i, x, z, k); ws += w; }
  }
  _zone = imin;
  let h = hs / ws;
  const e = Math.min(x, z, WORLD - 1 - x, WORLD - 1 - z);
  if (e < 36) h = lerp(7, h, smooth(e / 36));
  return h;
}
function segDist(px, pz, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  let t = ((px - a[0]) * dx + (pz - a[1]) * dz) / (dx * dx + dz * dz);
  t = t < 0 ? 0 : t > 1 ? 1 : t;
  return Math.hypot(px - a[0] - dx * t, pz - a[1] - dz * t);
}
function roadDist(x, z) {
  const qx = x + 5 * sn(x / 36, z / 36, 21), qz = z + 5 * sn(x / 36, z / 36, 22);
  let m = 1e9;
  for (const r of ROADS) for (let i = 0; i < r.length - 1; i++) {
    const a = r[i], b = r[i + 1];
    if (qx < Math.min(a[0], b[0]) - 12 || qx > Math.max(a[0], b[0]) + 12 || qz < Math.min(a[1], b[1]) - 12 || qz > Math.max(a[1], b[1]) + 12) continue;
    const d = segDist(qx, qz, a, b); if (d < m) m = d;
  }
  return m;
}
function baseH(x, z, out) {
  let h = blendH(x, z, 1);
  const zone = _zone;
  const rd = roadDist(x, z);
  if (rd < 9) h = lerp(h, blendH(x, z, 0.4), 1 - smooth((rd - 2.5) / 6.5));
  if (out) { out.zone = zone; out.rd = rd; }
  return h;
}
function siteH(s) {
  if (s.h < 0) {
    let h = Math.round(baseH(s.x, s.z, null));
    if (s.kind === 'village') h = 26;
    s.h = Math.max(SEA + 3, Math.min(54, h));
  }
  return s.h;
}
export function siteHeight(s) { return siteH(s); }

const _o = { zone: 0, rd: 0 };
// Column info: h = top solid y, zone, road: 0 none 1 path 2 bridge deck 3 bridge rail, flat = inside a site
export function calcColumn(x, z, out) {
  let h = baseH(x, z, _o);
  let flat = 0;
  for (let i = 0; i < SITES.length; i++) {
    const s = SITES[i];
    const dx = x - s.x, dz = z - s.z;
    if (dx > s.r + 9 || dx < -s.r - 9 || dz > s.r + 9 || dz < -s.r - 9) continue;
    const d = Math.hypot(dx, dz);
    if (d < s.r + 8) {
      const t = 1 - smooth((d - s.r) / 8);
      h = lerp(h, siteH(s), t);
      if (d <= s.r) { flat = 1; out.site = s; }
      if (s.zone !== undefined && d <= s.r) _o.zone = s.zone;
    }
  }
  h = Math.max(1, Math.min(WH - 3, Math.round(h)));
  const level = _o.zone === 7 ? LAVA_LVL : SEA;
  let road = 0;
  if (_o.rd < 3.2) {
    if (h <= level) road = _o.rd < 2.3 ? 2 : 3;
    else if (_o.rd < 2.3) road = 1;
  }
  out.h = h; out.zone = _o.zone; out.road = road; out.flat = flat;
  if (!flat) out.site = null;
  return out;
}

// ---------------------------------------------------------------- world
const key = (cx, cz) => cx * 4096 + cz;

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
    this.chests = []; // {x,y,z,zone,id}
    this.waystones = []; // {x,y,z,zone}
    this.altars = [];
    this.npcSpots = {}; // name -> [x,y,z]
    this.buildStructures();
  }

  // ---- column cache
  colCache(cx, cz) {
    const k = key(cx, cz);
    let c = this.cols.get(k);
    if (!c) {
      c = { h: new Uint8Array(256), zone: new Uint8Array(256), road: new Uint8Array(256), flat: new Uint8Array(256) };
      const o = {};
      for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
        calcColumn(cx * 16 + x, cz * 16 + z, o);
        const i = x + z * 16;
        c.h[i] = o.h; c.zone[i] = o.zone; c.road[i] = o.road; c.flat[i] = o.flat;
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
    const S = this.structures;
    const add = (x0, z0, x1, z1, y, fn) => S.push({ x0, z0, x1, z1, y, fn });
    for (const s of SITES) {
      const y = siteH(s) + 1; // first air layer
      if (s.kind === 'village') this.buildVillage(s, y, add);
      else if (s.kind === 'camp') this.buildCamp(s, y, add);
      else if (s.kind === 'altar') this.buildAltar(s, y, add);
      else if (s.kind === 'shrine') this.buildShrine(s, y, add);
      else if (s.kind === 'pyramid') this.buildPyramid(s, y, add);
    }
  }
  house(add, x, z, w, d, y, opt = {}) {
    // x,z = min corner; door faces opt.door: 's' (+z), 'n', 'e', 'w'
    const wall = opt.wall || B.PLANKS, roof = opt.roof || B.ROOF, hgt = opt.h || 4;
    add(x - 1, z - 1, x + w, z + d, y, (set) => {
      for (let i = 0; i < w; i++) for (let j = 0; j < d; j++) {
        set(x + i, y - 1, z + j, B.COBBLE);
        const edge = i === 0 || j === 0 || i === w - 1 || j === d - 1;
        const corner = (i === 0 || i === w - 1) && (j === 0 || j === d - 1);
        for (let k = 0; k < hgt; k++) {
          let b = B.AIR;
          if (corner) b = B.LOG;
          else if (edge) b = (k === 1 && ((i + j) % 2 === 0)) ? B.GLASS : wall;
          set(x + i, y + k, z + j, b);
        }
      }
      // roof (stepped)
      for (let k = 0; k * 2 < Math.min(w, d) + 2; k++) {
        for (let i = -1 + k; i <= w - k; i++) for (let j = -1 + k; j <= d - k; j++) set(x + i, y + hgt + k, z + j, roof);
      }
      // door
      const door = opt.door || 's';
      const dx = door === 'e' ? x + w - 1 : door === 'w' ? x : x + (w >> 1);
      const dz = door === 's' ? z + d - 1 : door === 'n' ? z : z + (d >> 1);
      set(dx, y, dz, B.AIR); set(dx, y + 1, dz, B.AIR);
      // furniture
      if (opt.inside) opt.inside(set);
      else { set(x + 1, y, z + 1, B.WOOL_RED); set(x + 2, y, z + 1, B.WOOL_WHITE); set(x + w - 2, y + hgt - 1, z + d - 2, B.GLOW); }
    });
  }
  lamp(add, x, z, y) {
    add(x, z, x, z, y, (set) => { set(x, y, z, B.LOG); set(x, y + 1, z, B.LOG); set(x, y + 2, z, B.LOG); set(x, y + 3, z, B.GLOW); });
  }
  waystone(add, x, z, y, zone) {
    this.waystones.push({ x: x + 0.5, y, z: z + 0.5, zone });
    add(x - 1, z - 1, x + 1, z + 1, y, (set) => {
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(x + i, y - 1, z + j, B.BRICK);
      set(x, y, z, B.WAYSTONE); set(x, y + 1, z, B.WAYSTONE); set(x, y + 2, z, B.GLOW);
    });
  }
  chest(x, y, z, zone) { this.chests.push({ x: x + 0.5, y, z: z + 0.5, zone, id: x + '_' + z }); }

  buildVillage(s, y, add) {
    const cx = s.x, cz = s.z;
    // plaza + roads inside the village
    add(cx - 38, cz - 38, cx + 38, cz + 38, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
        if (d < 8.5 || (Math.abs(dx) < 2 && Math.abs(dz) < 37) || (Math.abs(dz) < 2 && Math.abs(dx) < 37)) set(x, y - 1, z, d < 8.5 && d > 7 ? B.BRICK : B.PATH);
      }
    });
    // fountain
    add(cx - 2, cz - 2, cx + 2, cz + 2, y, (set) => {
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const e = Math.max(Math.abs(i), Math.abs(j));
        set(cx + i, y, cz + j, e === 2 ? B.BRICK : B.WATER);
      }
      set(cx, y, cz, B.BRICK); set(cx, y + 1, cz, B.BRICK); set(cx, y + 2, cz, B.WATER);
    });
    // Rift gate (north of plaza)
    const [px, pz] = PORTAL_POS;
    add(px - 3, pz - 1, px + 3, pz + 1, y, (set) => {
      for (let i = -3; i <= 3; i++) for (let j = -1; j <= 1; j++) set(px + i, y - 1, pz + j, B.OBSIDIAN);
      for (let i = -2; i <= 2; i++) for (let k = 0; k < 6; k++) {
        const frame = Math.abs(i) === 2 || k === 5;
        set(px + i, y + k, pz, frame ? B.OBSIDIAN : B.PORTAL);
      }
      set(px - 2, y + 6, pz, B.CRYS_PURPLE); set(px + 2, y + 6, pz, B.CRYS_PURPLE);
    });
    this.portal = { x: px + 0.5, y, z: pz + 0.5 };
    // houses
    const H = (x, z, w, d, o) => this.house(add, cx + x, cz + z, w, d, y, o);
    H(-9, -26, 9, 8, { door: 's', h: 5, wall: B.BRICK, roof: B.SPRUCE }); // elder hall (behind gate, west)
    H(12, -22, 7, 7, { door: 'w' });
    H(-24, -12, 7, 6, { door: 'e' });
    H(18, -10, 7, 6, { door: 'w', roof: B.SPRUCE });
    H(-25, 6, 8, 7, { door: 'e', roof: B.HAY });
    H(12, 14, 8, 7, { door: 'n' }); // inn
    H(-14, 16, 7, 7, { door: 'n', roof: B.HAY });
    // smithy: open-front stone shed east
    add(cx + 16, cz + 3, cx + 24, cz + 9, y, (set) => {
      for (let i = 0; i <= 8; i++) for (let j = 0; j <= 6; j++) {
        const X = cx + 16 + i, Z = cz + 3 + j;
        set(X, y - 1, Z, B.COBBLE);
        const back = i === 8 || j === 0 || j === 6;
        for (let k = 0; k < 4; k++) set(X, y + k, Z, back ? B.BRICK : B.AIR);
        set(X, y + 4, Z, B.BASALT);
      }
      set(cx + 16, y, cz + 3, B.LOG); set(cx + 16, y + 1, cz + 3, B.LOG); set(cx + 16, y + 2, cz + 3, B.LOG); set(cx + 16, y + 3, cz + 3, B.LOG);
      set(cx + 16, y, cz + 9, B.LOG); set(cx + 16, y + 1, cz + 9, B.LOG); set(cx + 16, y + 2, cz + 9, B.LOG); set(cx + 16, y + 3, cz + 9, B.LOG);
      set(cx + 22, y, cz + 5, B.MAGMA); set(cx + 22, y, cz + 6, B.MAGMA); set(cx + 22, y + 1, cz + 5, B.COBBLE);
      set(cx + 20, y, cz + 7, B.OBSIDIAN);
    });
    // farm
    add(cx - 30, cz + 20, cx - 20, cz + 30, y, (set) => {
      for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
        const e = i === 0 || j === 0 || i === 10 || j === 10;
        set(cx - 30 + i, y - 1, cz + 20 + j, e ? B.LOG : (i % 3 === 0 ? B.WATER : B.DIRT));
        if (!e && i % 3 !== 0 && (i + j) % 2 === 0) set(cx - 30 + i, y, cz + 20 + j, B.HAY);
      }
    });
    for (const [lx, lz] of [[-9, -9], [9, -9], [-9, 9], [9, 9], [-3, -22], [3, 22], [-22, 3], [22, -3], [-32, -3], [32, 3], [3, -34], [-3, 34]]) this.lamp(add, cx + lx, cz + lz, y);
    this.waystone(add, cx + 6, cz + 6, y, 0);
    add(cx - 7, cz + 6, cx - 7, cz + 6, y, (set) => set(cx - 7, y, cz + 6, B.CHEST));
    this.chest(cx - 7, y, cz + 6, 0);
    this.npcSpots.elder = [cx - 4.5, y, cz - 15.5];
    this.npcSpots.smith = [cx + 15.5, y, cz + 6.5];
    this.npcSpots.inn = [cx + 16.5, y, cz + 12.5];
    this.npcSpots.v1 = [cx - 16.5, y, cz - 8.5];
    this.npcSpots.v2 = [cx - 5.5, y, cz + 12.5];
    this.npcSpots.v3 = [cx + 8.5, y, cz - 17.5];
    this.spawn = [cx + 0.5, y, cz + 11.5];
  }
  buildCamp(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const floors = [0, B.PATH, B.SANDSTONE, B.PLANKS, B.COBBLE, B.SNOW, B.CRYS_CYAN, B.BASALT, B.OBSIDIAN];
    const tents = [0, B.WOOL_WHITE, B.WOOL_RED, B.PLANKS, B.BRICK, B.ICE, B.CRYS_PURPLE, B.BASALT, B.VOID];
    add(cx - 8, cz - 8, cx + 8, cz + 8, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 7.5) set(x, y - 1, z, d > 6.3 ? B.BRICK : (zone === 5 || zone === 6 ? B.PATH : floors[zone]));
      }
      // tent (west side)
      for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) for (let k = 0; k < 3; k++) {
        const X = cx - 6 + j, Z = cz - 2 + i;
        const shell = (k === 2) || j === 0 || i === 0 || i === 4;
        set(X, y + k, Z, shell ? tents[zone] : B.AIR);
      }
      set(cx - 5, y, cz - 1, B.WOOL_RED);
      // campfire
      set(cx, y, cz + 3, B.MAGMA); set(cx + 4, y, cz - 4, B.CHEST);
      set(cx - 4, y, cz + 5, B.LOG); set(cx - 4, y + 1, cz + 5, B.LOG); set(cx - 4, y + 2, cz + 5, B.GLOW);
    });
    this.chest(cx + 4, y, cz - 4, zone);
    this.waystone(add, cx + 4, cz + 3, y, zone);
    this.npcSpots['keeper' + zone] = [cx - 1.5, y, cz - 0.5];
  }
  buildAltar(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const mats = [0, B.LOG, B.SANDSTONE, B.BRICK, B.STONE, B.ICE, B.CRYS_PURPLE, B.OBSIDIAN, B.VOID];
    const tops = [0, B.LEAVES, B.GOLD, B.CRYS_CYAN, B.GLOW, B.CRYS_CYAN, B.CRYS_PINK, B.MAGMA, B.CRYS_PURPLE];
    add(cx - 13, cz - 13, cx + 13, cz + 13, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const d = Math.hypot(x - cx, z - cz);
        if (d < 12.5) set(x, y - 1, z, d > 11.2 || (Math.abs(d - 6) < 0.6) ? mats[zone] : B.BRICK);
      }
      for (let a = 0; a < 8; a++) {
        const X = Math.round(cx + Math.cos(a * Math.PI / 4 + 0.39) * 10.5), Z = Math.round(cz + Math.sin(a * Math.PI / 4 + 0.39) * 10.5);
        for (let k = 0; k < 5; k++) set(X, y + k, Z, mats[zone]);
        set(X, y + 5, Z, tops[zone]);
      }
      for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(cx + i, y, cz + j, B.OBSIDIAN);
      set(cx, y + 1, cz, B.ALTAR);
    });
    this.altars[zone] = { x: cx + 0.5, y, z: cz + 0.5, zone };
  }
  buildShrine(s, y, add) {
    const { x: cx, z: cz, zone } = s;
    const mats = [B.COBBLE, B.LOG, B.SANDSTONE, B.BRICK, B.STONE, B.ICE, B.CRYS_PINK, B.BASALT, B.VOID];
    add(cx - 2, cz - 2, cx + 2, cz + 2, y, (set) => {
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        set(cx + i, y - 1, cz + j, B.BRICK);
        if (Math.abs(i) === 2 && Math.abs(j) === 2) { for (let k = 0; k < 3; k++) set(cx + i, y + k, cz + j, mats[zone]); }
        set(cx + i, y + 3, cz + j, Math.abs(i) === 2 || Math.abs(j) === 2 ? mats[zone] : B.GLOW);
      }
      set(cx, y, cz, B.CHEST);
    });
    this.chest(cx, y, cz, zone);
  }
  buildPyramid(s, y, add) {
    const { x: cx, z: cz } = s;
    add(cx - 11, cz - 11, cx + 11, cz + 11, y, (set) => {
      for (let k = 0; k <= 10; k++) {
        const r = 10 - k;
        for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) set(cx + i, y + k, cz + j, k === 10 ? B.GOLD : B.SANDSTONE);
      }
      // stair notch on south face so it can be climbed easily
      set(cx, y + 11, cz, B.CHEST);
    });
    this.chest(cx, y + 11, cz, 2);
  }

  // ---- chunk generation
  genChunk(cx, cz) {
    const data = new Uint8Array(16 * 16 * WH);
    const col = this.colCache(cx, cz);
    const X0 = cx * 16, Z0 = cz * 16;
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const ci = x + z * 16, h = col.h[ci], zone = col.zone[ci], road = col.road[ci];
      const wx = X0 + x, wz = Z0 + z;
      const level = zone === 7 ? LAVA_LVL : SEA;
      let top, sub;
      const beach = h <= SEA + 1;
      switch (zone) {
        case 0: case 1: top = beach ? B.SAND : B.GRASS; sub = beach ? B.SAND : B.DIRT; break;
        case 2: top = B.SAND; sub = B.SANDSTONE; break;
        case 3: top = h <= SEA + 2 ? B.SAND : B.GRASS; sub = h <= SEA + 2 ? B.SAND : B.DIRT; break;
        case 4: top = h > 47 ? B.SNOW : h > 35 + hash2(wx, wz, 7) * 4 ? B.STONE : beach ? B.SAND : B.GRASS; sub = h > 35 ? B.STONE : B.DIRT; break;
        case 5: top = h < SEA ? B.SAND : B.SNOWGRASS; sub = B.DIRT; break;
        case 6: top = h < SEA ? B.SAND : B.TURF; sub = B.STONE; break;
        case 7: top = hash2(wx, wz, 8) < 0.04 ? B.MAGMA : B.BASALT; sub = B.BASALT; break;
        default: top = hash2(wx, wz, 9) < 0.02 ? B.OBSIDIAN : B.VOID; sub = B.VOID;
      }
      if (road === 1) top = B.PATH;
      let i = ci;
      data[i] = B.BEDROCK;
      for (let y = 1; y <= h; y++) data[ci + y * 256] = y === h ? top : y > h - 4 ? sub : (zone === 7 ? B.BASALT : zone === 8 ? B.VOID : B.STONE);
      for (let y = h + 1; y <= level; y++) data[ci + y * 256] = zone === 7 ? B.LAVA : (zone === 5 && y === SEA ? B.ICE : B.WATER);
      if (road >= 2) {
        const dy = level + 2;
        data[ci + dy * 256] = B.PLANKS;
        if (road === 3) {
          data[ci + (dy + 1) * 256] = B.LOG;
          if ((wx + wz) % 6 === 0) for (let y = h + 1; y < dy; y++) data[ci + y * 256] = B.LOG;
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
    const o = {};
    for (let z = -3; z < 19; z++) for (let x = -3; x < 19; x++) {
      const wx = X0 + x, wz = Z0 + z;
      if (wx < 4 || wz < 4 || wx > WORLD - 5 || wz > WORLD - 5) continue;
      const r = hash2(wx, wz, 31);
      if (r > 0.06) continue;
      const cc = this.colCache(wx >> 4, wz >> 4), ci = (wx & 15) + (wz & 15) * 16;
      if (cc.flat[ci] || cc.road[ci]) continue;
      const h = cc.h[ci], zone = cc.zone[ci];
      if (h <= (zone === 7 ? LAVA_LVL : SEA) + (zone === 3 ? 2 : 0)) continue;
      this.feature(set, wx, h + 1, wz, zone, r, hash2(wx, wz, 32));
    }
    // structures
    const X1 = X0 + 15, Z1 = Z0 + 15;
    const hard = (x, y, z, id) => set(x, y, z, id, false);
    for (const s of this.structures) {
      if (s.x1 < X0 || s.x0 > X1 || s.z1 < Z0 || s.z0 > Z1) continue;
      s.fn(hard, Math.max(s.x0, X0), Math.max(s.z0, Z0), Math.min(s.x1, X1), Math.min(s.z1, Z1));
    }
    // player edits
    const ed = this.edits.get(key(cx, cz));
    if (ed) for (const [i, id] of ed) data[i] = id;
    return data;
  }
  feature(set, x, y, z, zone, r, r2) {
    const tree = (trunk, leaf, th, rad) => {
      for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
      for (let k = th - 2; k <= th + 1; k++) {
        const rr = k >= th ? rad - 1 : rad;
        for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) {
          if (Math.abs(i) === rr && Math.abs(j) === rr && rr > 0 && (k === th + 1 || hash2(x + i, z + j, k) < 0.5)) continue;
          set(x + i, y + k, z + j, leaf, true);
        }
      }
    };
    const pine = (trunk, leaf, th) => {
      for (let k = 0; k < th; k++) set(x, y + k, z, trunk);
      for (let k = 2; k <= th; k++) {
        const rr = k === th ? 0 : ((th - k) % 2 === 0 ? 1 : 2);
        for (let i = -rr; i <= rr; i++) for (let j = -rr; j <= rr; j++) if (Math.abs(i) + Math.abs(j) <= rr + (rr > 1 ? 1 : 0)) set(x + i, y + k, z + j, leaf, true);
      }
      set(x, y + th + 1, z, leaf, true);
    };
    const spire = (id, hgt, fat) => {
      for (let k = 0; k < hgt; k++) set(x, y + k, z, id);
      if (fat) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let k = 0; k < hgt * (0.3 + 0.4 * hash2(x + i, z + j, 5)); k++) set(x + i, y + k, z + j, id);
    };
    const t = 4 + (r2 * 3 | 0);
    switch (zone) {
      case 0: if (r < 0.006) tree(B.LOG, B.LEAVES, t, 2); break;
      case 1: if (r < 0.034) tree(B.LOG, B.LEAVES, t + (r2 > 0.7 ? 3 : 0), 2); else if (r < 0.037) set(x, y, z, B.LEAVES); break;
      case 2: if (r < 0.005) { for (let k = 0; k < 1 + (r2 * 3 | 0); k++) set(x, y + k, z, B.CACTUS); } else if (r < 0.006) spire(B.SANDSTONE, 2 + (r2 * 3 | 0), true); break;
      case 3: if (r < 0.02) { // palm
        const th = 5 + (r2 * 2 | 0);
        for (let k = 0; k < th; k++) set(x, y + k, z, B.LOG);
        for (let i = -2; i <= 2; i++) { set(x + i, y + th - (Math.abs(i) === 2 ? 1 : 0), z, B.LEAVES, true); set(x, y + th - (Math.abs(i) === 2 ? 1 : 0), z + i, B.LEAVES, true); }
      } break;
      case 4: if (y < 46 && r < 0.008) pine(B.LOG, B.SPRUCE, t + 2); else if (r > 0.008 && r < 0.011) spire(B.STONE, 1 + (r2 * 2 | 0), true); break;
      case 5: if (r < 0.012) pine(B.LOG, B.SNOWLEAF, t + 2); else if (r < 0.015) spire(B.ICE, 3 + (r2 * 7 | 0), r2 > 0.4); break;
      case 6:
        if (r < 0.014) spire([B.CRYS_PINK, B.CRYS_CYAN, B.CRYS_PURPLE][(r2 * 3) | 0], 2 + ((r2 * 37) % 8 | 0), r2 > 0.3);
        else if (r < 0.02) tree(B.WHITELOG, r2 > 0.5 ? B.CRYS_PINK : B.CRYS_CYAN, t, 2);
        break;
      case 7: if (r < 0.007) spire(B.BASALT, 2 + (r2 * 6 | 0), true); else if (r < 0.011) { for (let k = 0; k < t; k++) set(x, y + k, z, B.DEADWOOD); set(x + 1, y + t - 2, z, B.DEADWOOD); set(x - 1, y + t - 1, z, B.DEADWOOD); } break;
      default:
        if (r < 0.008) { for (let k = 0; k < t + 1; k++) set(x, y + k, z, B.DEADWOOD); set(x + 1, y + t - 1, z, B.DEADWOOD); set(x - 1, y + t, z, B.DEADWOOD); set(x, y + t - 2, z + 1, B.DEADWOOD); }
        else if (r < 0.013) spire(B.OBSIDIAN, 3 + (r2 * 8 | 0), true);
        else if (r < 0.016) spire(B.CRYS_PURPLE, 1 + (r2 * 3 | 0), false);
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
    this.edits.clear();
    if (!o) return;
    for (const k in o) { const m = new Map(), a = o[k]; for (let i = 0; i < a.length; i += 2) m.set(a[i], a[i + 1]); this.edits.set(+k, m); }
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
      nbs.push(ncx < 0 || ncz < 0 || ncx >= WORLD / 16 || ncz >= WORLD / 16 ? null : (dx === 0 && dz === 0 ? data : this.chunk(ncx, ncz).data));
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
    const at = (x, y, z) => (y < 0 || y >= WH ? 0 : P[(x + 1) + (z + 1) * 18 + y * 324]);
    const op = (x, y, z) => OPAQUE[at(x, y, z)];
    const AO = [0.52, 0.68, 0.84, 1];
    const eps = 0.0008, ts = 1 / ATLAS_N;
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
        const a = [0, 0, 0, 0];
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
      const max = WORLD / 16;
      const want = [];
      for (let dz = -vd; dz <= vd; dz++) for (let dx = -vd; dx <= vd; dx++) {
        const cx = ccx + dx, cz = ccz + dz;
        if (cx < 0 || cz < 0 || cx >= max || cz >= max || dx * dx + dz * dz > vd * vd + 2) continue;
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

// Colour used on the map for a column.
export function mapColor(o) {
  const z = o.zone, h = o.h;
  if (o.road) return [196, 170, 120];
  if (z === 7 && h <= LAVA_LVL) return [240, 110, 30];
  if (h <= SEA) return z === 5 ? [170, 214, 240] : [52 + h, 110 + h * 2, 214];
  const sh = 0.82 + (h - 22) * 0.012;
  const base = [[104, 178, 80], [50, 128, 60], [228, 208, 150], [120, 190, 96], [150, 150, 156], [238, 244, 250], [120, 200, 200], [82, 60, 62], [58, 44, 84]][z];
  if (z === 4 && h > 47) return [245, 248, 252];
  return [Math.min(255, base[0] * sh), Math.min(255, base[1] * sh), Math.min(255, base[2] * sh)];
}
