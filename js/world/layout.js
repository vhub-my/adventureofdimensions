// World size constants and the map layout as data: zones, towns, sites, shrines, the walled city's geometry,
// the road graph (EDGES), terrain shapes and carved paths (CP). No terrain maths here (see terrain.js).
// Part of js/world.js (see docs/WORLD_V6.md, "Module map").

export const CH = 16, WH = 80, SEA = 20, WORLD = 1280, LAVA_LVL = 23;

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
const NCH = WORLD / 16;

export { ARENAS, ARENA_OUT, ARENA_R, CAMP_NAMES, CITY_X, CITY_Z, CP, C_ARENA, C_GATES, C_MOAT0, C_MOAT1, C_R, C_WALL0, C_WALL1, EDGES, INN_NAMES, MOAT_LVL, MOAT_PROF, NCH, POST_NAMES, SHADOW_A, SHADOW_B, SHAPES, SITE_BY, SUMMIT, TAG_CHASM, TAG_GLACIER, TAG_RIVER, TAG_STRATA, TAG_VOLCANO, TOWN_R, VOLCANO, octD };
