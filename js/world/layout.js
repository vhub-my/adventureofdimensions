// World size constants and the map layout as data: zones, towns, sites, shrines, the walled city's geometry,
// the road graph (EDGES), terrain shapes, carved paths (CP), the v6 continent (land anchors, bays, isles, zone seeds,
// border rivers and ridges) and the anchors of the cave massif and the potion-only special areas.
// No terrain maths here (see terrain.js). Part of js/world.js (see docs/WORLD_V6.md, "Module map").

export const CH = 16, WH = 80, SEA = 20, WORLD = 2000, LAVA_LVL = 23;
// the world layout version, stored in saves (wv): positions from another version mean nothing on this map
// (6: the 2000 x 2000 continent; 7: Valley City four times larger, docs/WORLD_V6.md section 17)
export const WORLD_VERSION = 7;

// ---------------------------------------------------------------- v6 placement
// The content of every dimension (towns, arenas, outposts, dens, shrines, shapes, rivers) was authored on the old
// 1280 x 1280 map ("v5"). World v6 keeps that content and moves each dimension onto the 2000 x 2000 continent with one
// transform per zone: P(zone, x, z) = new anchor + (v5 point - v5 anchor) x scale. The anchors push every dimension
// out from Valley City so the Valley gets a real countryside (scale 1.9 for its own sites, the city itself is not
// scaled) and the other dimensions grow by 1.25. The caves move but keep their size (the cavern grid is fixed
// geometry). Phases 2-5 replace these v5 coordinates zone by zone; until then read every P(...) as "v5 spot, moved".
// [v5 anchor x, z, v6 anchor x, z, scale]
const XF = [
  [640, 680, 1000, 1040, 1.9], // 0 Valley: Valley City in the middle of the countryside
  [904, 680, 1500, 1040, 1.25], // 1 Woods (east)
  [356, 720, 477, 1114, 1.25], // 2 Sand (west)
  [660, 956, 1032, 1485, 1.25], // 3 Water (south)
  [640, 456, 1000, 590, 1.25], // 4 Mountains (north)
  [672, 208, 1049, 321, 1.25], // 5 Frost (far north)
  [960, 392, 1526, 566, 1.25], // 6 Crystal (north-east)
  [304, 1012, 459, 1575, 1.25], // 7 Lava (south-west)
  [1056, 1056, 1646, 1624, 1.25], // 8 Shadow (south-east island)
  [356, 304, 542, 434, 1], // 9 Caves (north-west massif, moved only)
];
export function P(zone, x, z) { const t = XF[zone]; return [Math.round(t[2] + (x - t[0]) * t[4]), Math.round(t[3] + (z - t[1]) * t[4])]; }
// integer shift that moves a whole piece of fixed geometry (cave grid, special areas) with its zone's anchor point
export function SHIFT(zone, x, z) { const p = P(zone, x, z); return [p[0] - Math.round(x), p[1] - Math.round(z)]; }
const S = (zone, r) => Math.round(r * XF[zone][4]);
const P5 = (zone, x, z) => { const t = XF[zone]; return [Math.round(t[0] + (x - t[2]) / t[4]), Math.round(t[1] + (z - t[3]) / t[4])]; }; // inverse of P

// ---------------------------------------------------------------- zones & landmarks
// Zone index order is the story order.
export const VILLAGE = [1000, 1040];
const Z5 = [ // v5: c (map label spot), camp, altar, outpost
  [[640, 680], [640, 680], null, null], [[950, 680], [904, 680], [1040, 756], [1130, 600]], [[300, 720], [356, 720], [208, 656], [150, 420]],
  [[660, 1040], [660, 956], [704, 1124], [560, 1150]], [[640, 370], [640, 456], [584, 316], [430, 400]], [[660, 130], [672, 208], [744, 124], [400, 130]],
  [[1010, 330], [960, 392], [1090, 280], [1180, 430]], [[260, 1080], [304, 1012], [196, 1132], [100, 1000]], [[1090, 1090], [1056, 1056], [1175, 1175], [1190, 990]],
  [[300, 300], [356, 304], [290, 294], [232, 318]],
];
// v5 zone centres (the old one-seed-per-zone layout): terrain.js zoneV5 places old saves
export const ZONE_C5 = Z5.slice(0, 9).map((z) => z[0]);
const ELEM = ['none', 'earth', 'fire', 'water', 'wind', 'water', 'wind', 'fire', 'none', 'earth'];
export const ZONES = Z5.map((z, i) => ({ id: ['valley', 'woods', 'sand', 'water', 'mountains', 'frost', 'crystal', 'lava', 'shadow', 'caves'][i], c: P(i, ...z[0]), camp: P(i, ...z[1]), altar: z[2] && P(i, ...z[2]), outpost: z[3] && P(i, ...z[3]), elem: ELEM[i] }));
// zone 9 is underground: a rock massif north-west of the Mountains (see CAVE_POS below)
ZONES[0].c = [VILLAGE[0], VILLAGE[1] - 60];
ZONES[0].altar = P(0, 496, 614); // Slime Hollow
const CAMP_NAMES = ['Valley Village', 'Fernhollow Camp', 'Dune Rest', 'Port Coral', 'Highpass Lodge', 'Snowdrift Haven', 'Prism Hollow', 'Cinder Outpost', 'Rift Landing', 'Lantern Rest'];
const INN_NAMES = ['', 'The Mossy Mug', 'The Oasis Lamp', 'The Salty Gull', 'The Cliffside Hearth', 'The Snug Snowdrop', 'The Glimmer Rest', 'The Ember Kettle', 'The Last Light', 'The Glowcap Inn'];
// towns: the palisade ring sits at TOWN_R around each camp centre; the camp site (TOWN_SITE) keeps the whole town flat
const TOWN_R = 27, TOWN_SITE = 30;
const POST_NAMES = ['', 'Mossgate', 'Sunwell Oasis', 'Driftwood Bell', "Eagle's Perch", 'Glacier Watch', 'Echo Terrace', 'Ashfall Ridge', '', 'Mushroom Grotto'];
// boss arenas: [name, ritual kind, site radius, clear fighting radius]
const ARENAS = [
  ['Slime Hollow', 'touch', 18, 15], ['Heart Grove', 'break', 21, 15], ['Sunken Colosseum', 'light', 22, 14], ['Shipwreck Cove', 'waves', 20, 16],
  ['Summit Crown', 'touch', 16, 14], ['Frozen Lake', 'break', 20, 16], ['Prism Spire', 'light', 23, 14], ['The Caldera', 'waves', 18, 15],
  ['Void Throne', 'break', 18, 15], ['The Deep Hall', 'light', 18, 16],
];
const SUMMIT = ZONES[4].altar, CALDERA = ZONES[7].altar;
export const PORTAL_POS = [VILLAGE[0] + 16, VILLAGE[1] - 30];
const VOLCANO = P(7, 360, 1165);
const SHADOW_A = [...P(8, 1060, 1060), S(8, 100)], SHADOW_B = [...P(8, 1175, 1175), S(8, 36)];
// the cave massif (zone 9) and the potion-only special areas: fixed geometry moved by a whole-block shift
const CAVE_SHIFT = SHIFT(9, 300, 300);
const SP_SHIFT = { abyss: SHIFT(3, 600, 1232), sky: SHIFT(4, 646, 392), arena: SHIFT(8, 1220, 1220), magma: [VOLCANO[0] - 360, VOLCANO[1] - 1165] };

// the space Valley City takes since it grew to four times its size (docs/WORLD_V6.md 6.1 and 17: octagon edge 160,
// so its corners reach 173 blocks, plus the flattened apron): no other site is placed inside it, only countryside
export const CITY_RESERVE = 200;

// Flat build sites. kind decides which structure is stamped there.
export const SITES = [];
const SITE_BY = {};
function site(kind, name, x, z, r, extra = {}) {
  const s = { kind, name, x, z, r, h: -1, bl: 8, ...extra };
  SITES.push(s); SITE_BY[name] = s; return s;
}
site('village', 'village', VILLAGE[0], VILLAGE[1], 176, { zone: 0, bl: 14, fixH: 26, onRoad: 1 }); // the walled city (see CITY below): r covers the octagon's corners
ZONES.forEach((zn, i) => {
  if (i === 9) return; // the cave hubs are underground rooms, not surface sites
  if (i > 0) zn.campSite = site('camp', 'camp' + i, zn.camp[0], zn.camp[1], TOWN_SITE, { zone: i, onRoad: 1 });
  if (zn.altar) zn.altarSite = site('altar', 'altar' + i, zn.altar[0], zn.altar[1], ARENAS[i][2], { zone: i, onRoad: 1, ...(i === 4 ? { fixH: 54, bl: 3 } : i === 7 ? { fixH: 27 } : {}) });
  if (zn.outpost) zn.postSite = site('post', 'post' + i, zn.outpost[0], zn.outpost[1], i === 2 ? 19 : 12, { zone: i, onRoad: 1 });
});
ZONES[0].campSite = SITES[0];
const LAIRS = [null, [900, 810], [215, 560], [535, 1000], [500, 330], [850, 70], [900, 200], [200, 930]];
LAIRS.forEach((l, i) => { if (l) site('lair', 'lair' + i, ...P(i, l[0], l[1]), 11, { zone: i, onRoad: 1, li: 0 }); });
// v3 sites: [name, kind, v5 x, v5 z, r, zone, hub it hangs off, exit side of that hub]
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
  // cave mouths (surface end of the two entrance tunnels): they move with the caves, not with their surface zone
  ['mouth1', 'mouth', 432, 322, 7, 4, 'post4', 'n'], ['mouth2', 'mouth', 240, 390, 7, 2, 'post2', 'e'],
];
V3_SITES.forEach((v) => site(v[1], v[0], ...P(v[1] === 'mouth' ? 9 : v[5], v[2], v[3]), v[4], { zone: v[5], onRoad: 1, li: v[0].endsWith('b') ? 1 : 0, ...(v[1] === 'mouth' ? { maxH: 34, xf: 9 } : {}) }));
// off-road extras: two warp-prism spires in Crystal, a bounce-mushroom climb in Woods
site('spire', 'spire0', ...P(6, 1023, 135), 6, { zone: 6 }); site('spire', 'spire1', ...P(6, 1154, 248), 6, { zone: 6 });
site('bounce', 'bounce0', ...P(1, 1046, 669), 10, { zone: 1 });
const TEMPLES = { earth: [1010, 570, 1], fire: [110, 790, 2], water: [790, 1010, 3], wind: [750, 400, 4] };
for (const e in TEMPLES) site('temple', 'temple_' + e, ...P(TEMPLES[e][2], TEMPLES[e][0], TEMPLES[e][1]), 19, { zone: TEMPLES[e][2], elem: e, onRoad: 1 });
site('node', 'J1', ...P(1, 930, 600), 4, { onRoad: 1 }); site('node', 'J2', ...P(2, 270, 575), 4, { onRoad: 1 });
site('node', 'J3', ...P(3, 590, 985), 4, { onRoad: 1 }); site('node', 'J4', ...P(4, 660, 372), 4, { onRoad: 1 });
site('node', 'J7', ...P(7, 215, 1000), 4, { onRoad: 1 });
site('pyramid', 'pyramid', ...P(2, 340, 600), 21, { zone: 2 });
site('lighthouse', 'lighthouse', ...P(3, 694, 930), 5, { zone: 3 });
site('wreck', 'wreck', ...P(5, 545, 100), 0, { zone: 5, noflat: 1 });
[[742, 584, 0], [1170, 770, 1], [575, 485, 4], [60, 640, 2], [300, 170, 5], [1210, 360, 6]].forEach((r, i) => site('ruin', 'ruin' + i, ...P(r[2], r[0], r[1]), 6, { zone: r[2] }));
// the Valley countryside (v6): farmsteads with fields, an orchard and a windmill between the city and the four roads
// [name, x, z, style]
const FARMS = [['farm0', 1215, 905, 'mill'], ['farm1', 800, 900, 'field'], ['farm2', 1225, 1215, 'orchard'], ['farm3', 760, 1260, 'field'], ['farm4', 1110, 700, 'field']];
FARMS.forEach((f) => site('farm', f[0], f[1], f[2], 16, { zone: 0, style: f[3], bl: 10 }));
// treasure shrines: [v5 x, z, zone]
const SHRINES5 = [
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
export const SHRINES = SHRINES5.map((s) => [...P(s[2], s[0], s[1]), s[2]]);
SHRINES.forEach((s, i) => site('shrine', 'shrine' + i, s[0], s[1], 4, { zone: s[2] }));
// v6 Lava field: the sites of the lava sea are islands with short shores (the dry 5%, docs/WORLD_V6.md 4.1)
for (const s of SITES) if (s.zone === 7 && s.kind !== 'altar' && s.kind !== 'node') s.bl = 4;
// ---- the Sunken Sea (zone 3, docs/WORLD_V6.md 3.2 and 19): the whole dimension lies under deep water except Port Coral
// (its atoll and the lighthouse rock). Every other zone 3 site stands on the sea floor (sea: 1, no island under it);
// the guardian arena, the outpost and the temple stand inside big air domes (dome: radius). js/world/sea.js builds
// the domes, the small air bells and the bubble trails that replace the old zone 3 roads (SEA_TRAILS below).
const SEA_DOME_R = 22;
for (const s of SITES) if ((s.zone === 3 || s.name === 'J3') && s.kind !== 'camp' && s.kind !== 'lighthouse') {
  s.sea = 1;
  if (s.kind === 'altar' || s.kind === 'post' || s.kind === 'temple') s.dome = SEA_DOME_R;
}
// where each site stood on the v5 map (new sites such as the farms have none)
for (const s of SITES) if (s.kind !== 'farm') s.v5 = s.kind === 'village' ? [640, 680] : s.zone === undefined ? null : P5(s.xf ?? s.zone, s.x, s.z);
for (const n of ['J1', 'J2', 'J3', 'J4', 'J7']) SITE_BY[n].v5 = P5(+n[1], SITE_BY[n].x, SITE_BY[n].z);
// Old saves keep their opened chests: a chest id is its block position ("x_z"), so a chest that moved with its site
// had the id of its position minus the site's move. Returns the candidate v5 ids of a chest at (x, z).
export function chestIdsV5(x, z) {
  const out = [], add = (d) => { const id = (x - d[0]) + '_' + (z - d[1]); if (!out.includes(id)) out.push(id); };
  for (const s of SITES) if (s.v5 && Math.abs(x - s.x) <= s.r + 14 && Math.abs(z - s.z) <= s.r + 14) add([s.x - s.v5[0], s.z - s.v5[1]]);
  add(CAVE_SHIFT); for (const k in SP_SHIFT) add(SP_SHIFT[k]);
  return out;
}

// ---- the walled city of Valley (zone 0): an octagonal curtain wall with four gatehouses and bridges over a stepped
// moat, the districts inside it, the old inner wall around the castle square and the Castle Ward, and the keep in the
// middle. Distances are "octagon distances" from the centre (octD), so every ring of the city is a regular octagon.
// The village site above flattens the whole area. Since world version 7 the city is four times larger: the old wall
// (66 to 70) is the inner wall, its moat became the inner ring street, and the new outer wall stands at 132 to 137.
const CITY_X = VILLAGE[0], CITY_Z = VILLAGE[1];
const C_WALL0 = 132, C_WALL1 = 137, C_MOAT0 = 140, C_MOAT1 = 156, C_R = 160; // outer wall band, moat band, outer edge
const C_IN0 = 66, C_IN1 = 70, C_IN_GATE = 72; // the inner wall band and the end of its gatehouses
const MOAT_PROF = [25, 24, 23, 22, 21, 21, 21, 21, 21, 21, 21, 21, 22, 23, 24, 25], MOAT_LVL = 23; // terraced banks: you can always climb out
const C_GATES = [['N', 0, -1], ['S', 0, 1], ['E', 1, 0], ['W', -1, 0]];
// the Battle Arena gate: the old round arena in the south-west quarter, where the Arena Master stands: centre offset from the city centre, fightable floor radius, outer radius
const C_ARENA = [-40, 25], ARENA_R = 9, ARENA_OUT = 13;
function octD(dx, dz) { const a = dx < 0 ? -dx : dx, b = dz < 0 ? -dz : dz; return Math.max(a, b, (a + b) * Math.SQRT1_2); }
// true inside the city's outer edge (wall, moat and bridges included)
export function cityHas(x, z) { return octD(Math.floor(x) - CITY_X, Math.floor(z) - CITY_Z) < C_R; }

// Road graph: [from, exit side, to, entry side, via points]. Roads leave/enter hubs along their axes. The via points
// of every road except the Summit Crown spiral come from tools/worldbake.mjs (A* over the height field, see
// js/world/baked.js), so roads follow valleys and cross rivers where they are narrow.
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
  // v6 countryside lanes: from the city roads out to the farmsteads
  ['village', 'e', 'farm0', 0], ['village', 'w', 'farm1', 0], ['village', 's', 'farm2', 0], ['village', 's', 'farm3', 0], ['village', 'n', 'farm4', 0],
];
{ // the Summit Crown road winds once around the peak (ramps cut through both cliff tiers)
  const e = EDGES.find((q) => q[0] === 'J4' && q[2] === 'altar4');
  const Pt = (d, a) => [Math.round(SUMMIT[0] + Math.cos(a * Math.PI / 180) * d), Math.round(SUMMIT[1] + Math.sin(a * Math.PI / 180) * d)];
  e[3] = 0; e[4] = [Pt(52, 36), Pt(39, 78), Pt(30, 122), Pt(29, 168), Pt(29, 214), Pt(28, 258), Pt(24, 298), Pt(18, 330)]; e.fixed = 1;
}
V3_SITES.forEach((v) => {
  const A = SITE_BY[v[6]], Bs = SITE_BY[v[0]], dx = A.x - Bs.x, dz = A.z - Bs.z;
  EDGES.push([v[6], v[7], v[0], Math.abs(dx) > Math.abs(dz) ? (dx > 0 ? 'e' : 'w') : (dz > 0 ? 's' : 'n')]);
});
// v6 Lava field (docs/WORLD_V6.md 4.1): the lava sea covers the open land, so basalt causeways also reach the five
// treasure shrines (shrine40 sits on the flank of Mount Cinder: its causeway is the way up the volcano). Appended last
// so the index (and so the wander seed) of every other road stays the same.
EDGES.push(['altar7', 'w', 'shrine36', 0], ['altar7', 's', 'shrine37', 0], ['lair7b', 's', 'shrine38', 0], ['rift7', 's', 'shrine39', 0], ['camp7', 's', 'shrine40', 0]);
// the Sunken Sea has no roads: an edge between two sea sites (or from Port Coral out to one) becomes a bubble trail
// (glowing buoys on the surface, blue lantern posts on the floor, air bells along it: js/world/sea.js). Only the
// causeway from Valley City to Port Coral stays a road.
const SEA_TRAILS = [];
for (let i = EDGES.length - 1; i >= 0; i--) { const e = EDGES[i]; if (SITE_BY[e[0]].sea || SITE_BY[e[2]].sea) SEA_TRAILS.unshift(EDGES.splice(i, 1)[0]); }

// Explicit terrain shapes. peak/mesa/isle raise the land, basin digs a lake (optionally above sea level), ridge raises a
// mountain spine along a polyline (and is a zone border, see RIDGES).
const SHAPES = [
  { t: 'peak', x: VOLCANO[0], z: VOLCANO[1], r: 72, top: 60, low: 24, pow: 1.15, tag: 4 },
  { t: 'peak', x: P(4, 750, 400)[0], z: P(4, 750, 400)[1], r: 74, top: 47.4, low: 22, pow: 1.2 },
  { t: 'mesa', x: P(4, 430, 400)[0], z: P(4, 430, 400)[1], r: 36, top: 45.4, low: 22 },
  { t: 'mesa', x: P(6, 1180, 430)[0], z: P(6, 1180, 430)[1], r: 32, top: 41.4, low: 22 },
  { t: 'mesa', x: P(5, 400, 130)[0], z: P(5, 400, 130)[1], r: 32, top: 37.4, low: 20 },
  { t: 'mesa', x: P(7, 100, 1000)[0], z: P(7, 100, 1000)[1], r: 27, top: 39.4, low: 22 }, // Ashfall Ridge: a basalt table in the lava sea (v6: narrower)
  { t: 'basin', x: 1260, z: 1110, r: 30, floor: 13, lvl: SEA, fl: 0 }, // Millpond, in the countryside south-east of the city
  { t: 'basin', x: P(5, 545, 100)[0], z: P(5, 545, 100)[1], r: 44, floor: 13, lvl: SEA, fl: 0 },
  { t: 'basin', x: VOLCANO[0], z: VOLCANO[1], r: 11, floor: 46, lvl: 52, fl: 1, rim: 1 },
  { t: 'basin', x: P(4, 712, 318)[0], z: P(4, 712, 318)[1], r: 15, floor: 0, lvl: 0, fl: 0, rim: 1, auto: 1 },
  { t: 'tiers', x: SUMMIT[0], z: SUMMIT[1], r: 56, top: 54.4, low: 30 }, // Summit Crown: two 10-block cliff tiers
  { t: 'basin', x: CALDERA[0], z: CALDERA[1], r: 44, floor: 15, lvl: LAVA_LVL, fl: 1 }, // the Caldera lava lake
];

// ---- the v6 continent (baked by tools/worldbake.mjs into js/world/baked.js: zone grid and land mask)
// Land = smooth union of discs around every site (LAND_R by kind, the city's disc is the Valley), plus the extra
// anchors and isles below, minus the bays, warped and roughened by noise. Ocean is forced near the map edge.
const LAND_R = { village: 380, camp: 175, altar: 120, post: 120, temple: 120, lair: 100, rift: 100, vault: 95, mouth: 100, spire: 90, bounce: 100, node: 110, pyramid: 120, lighthouse: 0, wreck: 110, ruin: 95, shrine: 80, farm: 120 };
const LAND_EXTRA = [ // x, z, radius: land that ties the dimensions together
  [1290, 700, 150], [720, 760, 150], [1250, 420, 130], [760, 430, 130], [330, 1330, 130], [300, 520, 120],
];
const ISLES = [[1900, 1880, 34], [150, 1870, 40], [1880, 190, 46], [110, 300, 36], [1300, 90, 40], [1930, 1120, 30], [700, 120, 30]];
const BAYS = [[1270, 1990, 170], [100, 1140, 80], [1990, 830, 90], [330, 60, 100], [1600, 30, 90], [700, 1960, 100], [1990, 1420, 90], [20, 700, 80], [900, 20, 70], [1990, 380, 60]];
// zone seeds for the power diagram: every site of a zone is a seed (weight by kind), plus a few shape seeds
const SEED_W = { village: 230, camp: 70, altar: 30, post: 30, temple: 30, lair: 15, rift: 15, vault: 10, shrine: 5, ruin: 5, pyramid: 30, spire: 10, bounce: 10, farm: 40, node: 15 };
const SEEDS_EXTRA = [ // zone, x, z, weight
  [0, 1000, 760, 80], [0, 1000, 1320, 60], [0, 740, 1040, 80], [0, 1260, 1040, 80], [8, 1646, 1624, 160], [3, 1032, 1640, 120],
];
// Border rivers and ridges: a seed on the far side of one gets +BORDER_PEN, so zone edges snap to them.
const BORDER_PEN = 110;
// Fernbrook: Valley | Woods. Frostmelt: Mountains | Frost. Silverrun: through the Valley, west of the city (inside the
// space the 4x city will take: it gets water gates in phase 4). Rivers carve to just under sea level.
const RIVERS = [
  { name: 'Fernbrook', border: 1, pts: [[1350, 640], [1320, 760], [1290, 880], [1300, 1010], [1330, 1140], [1380, 1250], [1450, 1350], [1500, 1440]], w: 3, reach: 32 },
  { name: 'Frostmelt', border: 1, pts: [[1250, 370], [1150, 372], [1060, 352], [960, 338], [860, 350], [770, 340], [690, 305], [610, 285], [520, 290], [430, 280], [330, 300]], w: 3, reach: 32 },
  { name: 'Silverrun', border: 0, pts: [[905, 760], [885, 860], [872, 960], [876, 1060], [885, 1160], [915, 1260], [960, 1350]], w: 2.6, reach: 30 },
];
const RIDGES = [ // the Greyback: Woods | Crystal
  { name: 'Greyback Ridge', pts: [[1400, 790], [1500, 760], [1600, 790], [1700, 770], [1800, 790]], r: 46, top: 44 },
];

// Carved paths: rivers, lava rivers, the sand canyon and the crystal chasm.
const TAG_STRATA = 1, TAG_GLACIER = 2, TAG_CHASM = 3, TAG_VOLCANO = 4, TAG_RIVER = 5, TAG_KERB = 6; // TAG_KERB: the obsidian kerb of a lava causeway
const PP = (z, pts) => pts.map((p) => P(z, p[0], p[1]));
const CP = [
  ...RIVERS.map((r) => ({ type: 'river', pts: r.pts, w: r.w, floor: SEA - 3, slope: 1.1, reach: r.reach, tag: TAG_RIVER, name: r.name })),
  { type: 'river', pts: PP(1, [[1088, 540], [1075, 600], [1100, 680], [1108, 760], [1090, 840], [1078, 905]]), w: 2.8, floor: SEA - 3, slope: 1.1, reach: 30, tag: TAG_RIVER },
  { type: 'lava', pts: PP(7, [[318, 1118], [262, 1078], [214, 1062], [150, 1078], [82, 1112], [40, 1165]]), w: 3, floor: LAVA_LVL - 3, slope: 1.3, reach: 26 },
  { type: 'canyon', pts: PP(2, [[60, 468], [140, 498], [232, 470], [318, 492], [345, 478]]), w: 6, floor: 21, slope: 2.4, reach: 72, up: 10, upR: 70, ramp: 46, tag: TAG_STRATA },
  { type: 'chasm', pts: PP(6, [[1012, 150], [1040, 250], [1020, 340], [1060, 430], [1085, 482]]), w: 4.5, floor: 7, slope: 3.2, reach: 48, up: 4, upR: 46, ramp: 72, dry: 1, tag: TAG_CHASM },
];
// tall things you can see from far away (js/landmarks.js draws them as impostors beyond the loaded chunks)
const LANDMARKS = [
  { zone: 0, name: 'Castle Keep', x: VILLAGE[0], z: VILLAGE[1], top: 78, kind: 'keep' },
  { zone: 1, name: 'The Elder Tree', x: ZONES[1].camp[0] + 20, z: ZONES[1].camp[1] - 46, top: 66, kind: 'tree' },
  { zone: 2, name: 'Sun Pyramid', x: SITE_BY.pyramid.x, z: SITE_BY.pyramid.z, top: 46, kind: 'pyramid' },
  { zone: 3, name: 'Coral Lighthouse', x: SITE_BY.lighthouse.x, z: SITE_BY.lighthouse.z, top: 58, kind: 'lighthouse' },
  { zone: 4, name: 'Summit Crown', x: SUMMIT[0], z: SUMMIT[1], top: 66, kind: 'crown' },
  { zone: 9, name: 'Lantern Spire', x: P(9, 356, 304)[0], z: P(9, 356, 304)[1], top: 62, kind: 'spire' },
  { zone: 5, name: 'Frostfang Spire', x: ZONES[5].altar[0] + 30, z: ZONES[5].altar[1] - 20, top: 70, kind: 'ice' },
  { zone: 6, name: 'The Prism', x: ZONES[6].altar[0], z: ZONES[6].altar[1], top: 74, kind: 'prism' },
  { zone: 7, name: 'Mount Cinder', x: VOLCANO[0], z: VOLCANO[1], top: 76, kind: 'volcano' },
  { zone: 8, name: 'Void Throne', x: ZONES[8].altar[0], z: ZONES[8].altar[1], top: 64, kind: 'throne' },
];
const NCH = Math.ceil(WORLD / 16);

export { SEA_DOME_R, SEA_TRAILS };
export { ARENAS, ARENA_OUT, ARENA_R, BAYS, BORDER_PEN, CAMP_NAMES, CAVE_SHIFT, CITY_X, CITY_Z, CP, C_ARENA, C_GATES, C_IN0, C_IN1, C_IN_GATE, C_MOAT0, C_MOAT1, C_R, C_WALL0, C_WALL1, EDGES, INN_NAMES, ISLES, LANDMARKS, LAND_EXTRA, LAND_R, MOAT_LVL, MOAT_PROF, NCH, POST_NAMES, RIDGES, RIVERS, SEEDS_EXTRA, SEED_W, SHADOW_A, SHADOW_B, SHAPES, SITE_BY, SP_SHIFT, SUMMIT, TAG_CHASM, TAG_GLACIER, TAG_KERB, TAG_RIVER, TAG_STRATA, TAG_VOLCANO, TOWN_R, VOLCANO, XF, octD };
