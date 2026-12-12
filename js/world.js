// World generation, chunk storage and meshing for Adventure of Dimensions (v2 world, 1280 x 1280).
// This file is the public entry: every other file imports from './world.js' only. It owns the World class core
// (column cache, chunk generation and storage, edits, streaming, ray casts) and the map colours. Everything else
// lives in js/world/*.js (module map: docs/WORLD_V6.md, "Module map"); the builder classes there are mixed into
// World.prototype below, so `this.buildCity(...)` etc. work exactly as before.
import { B, SOLID, makeAtlas } from './world/blocks.js';
import { NCH, SEA, SITES, TAG_CHASM, TAG_GLACIER, TAG_KERB, TAG_RIVER, TAG_STRATA, TAG_VOLCANO, TOWN_R, VOLCANO, WH, WORLD } from './world/layout.js';
import { hash2, key, vnoise } from './world/util.js';
import { ChunkMesher, makeWorldMaterials } from './world/mesher.js';
import { CF, CGD, CGW, CGX, CGZ, CK_CLEAR, CK_LAMP, CK_LINE, CK_MOUTH, CK_PATH, CK_SIDE, CK_TRENCH, CaveBuilders, nearMouth } from './world/caves.js';
import { CAVE_ORE, DECK, PILLAR, RAIL, ROAD_TOP, STRATA, calcColumn } from './world/terrain.js';
import { SpecialAreas } from './world/special.js';
import { FloraFeatures, MEGA, forestSlot, stampMega } from './world/flora.js';
import { TownBuilders } from './world/towns.js';
import { CityBuilders } from './world/city.js';
import { SiteBuilders } from './world/sites.js';
import { SeaBuilders } from './world/sea.js';

// ---- public API (unchanged since the split: everything other files import from ./world.js)
export { B, BLOCKS, GATHER, blockIconUV, tileCanvas } from './world/blocks.js';
export { CH, LANDMARKS, LAVA_LVL, chestIdsV5, PORTAL_POS, SEA, SHRINES, SITES, VILLAGE, WH, WORLD, WORLD_VERSION, ZONES, cityHas } from './world/layout.js';
export { hash2 } from './world/util.js';
export { ROADS, calcColumn, roadSamples, siteHeight, zoneV5 } from './world/terrain.js';
export { SP_AR } from './world/special.js';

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
    this.landmarks = []; this.signs = []; // v6: {name, zone, kind, x, z, y0, top}; signposts {x, y, z, lines: [{name, m, dir, zone}]}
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
    this.buildSeaDomes(add); // the Sunken Sea's air domes and bells (js/world/sea.js): first, so the sites inside overwrite their air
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
        case 'farm': this.buildFarm(s, y, add); break;
      }
    }
    this.buildCaves(add);
    this.buildMechanics(add);
    this.buildSpecial(add);
    this.buildSea(add); // the Sunken Sea: bubble trails, vents, docks, wrecks and ruins
    this.buildLandmarks(add); this.buildRoadMarks(add); // v6: landmarks, signposts and wayposts
    // waystones: village, camps, then outposts (camps first so "first waystone of a zone" is the camp)
    const rank = (w) => (w.id === 'village' ? 0 : w.id.startsWith('camp') ? 1 : 2);
    this.waystones.sort((a, b) => rank(a) - rank(b) || a.zone - b.zone);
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
          if (top === B.SAND && !wet && h > SEA + 2 && !road && !col.flat[ci] && col.rd[ci] > 68 && !tag && vnoise(wx / 13, wz / 13, 23) > 0.74) top = B.QUICKSAND;
          break;
        case 3: top = h <= SEA + 2 ? (h < 11 ? B.GRAVEL : B.SAND) : B.GRASS; sub = h <= SEA + 2 ? B.SAND : B.DIRT; break;
        case 4: { const n = hash2(wx, wz, 7); top = h > 44 + n * 3 ? B.SNOW : h > 35 + n * 4 ? (n > 0.9 ? B.GRAVEL : B.STONE) : beach ? (wet ? B.GRAVEL : B.SAND) : B.GRASS; sub = h > 35 ? B.STONE : B.DIRT; break; }
        case 5: top = wet ? B.GRAVEL : (h > 33 ? B.SNOW : B.SNOWGRASS); sub = h > 33 ? B.SNOW : B.DIRT; break;
        case 6: top = wet ? B.SAND : B.TURF; sub = B.STONE; break;
        case 7: { const n = hash2(wx, wz, 8); top = n < 0.035 ? B.MAGMA : (vnoise(wx / 10, wz / 10, 15) > 0.6 ? B.ASH : B.BASALT); sub = B.BASALT; deep = B.BASALT;
          if (tag === TAG_KERB) top = (wx * 7 + wz * 13) % 9 === 0 ? B.MAGMA : B.OBSIDIAN; // the causeway kerb, a glowing stud every few blocks
          break; }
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
          let fb = ck & CK_LINE ? B.GLOWMOSS : ck & CK_PATH ? B.COBBLE : (n < 0.14 ? B.GRAVEL : n > 0.9 ? B.GLOWMOSS : B.DEEPSTONE); // follow the glow moss
          if (lake) { fb = n < 0.5 ? B.GRAVEL : B.SAND; for (let y = cf + 1; y <= cw; y++) data[ci + y * 256] = B.WATER; }
          data[ci + cf * 256] = fb;
          if (hash2(wx, wz, 114) < 0.05) data[ci + (cc + 1) * 256] = hash2(wx, wz, 115) < 0.5 ? B.GLOWMOSS : CAVE_ORE[(n * 4) | 0];
          if (!lake && (ck & CK_LAMP) && H >= 4) data[ci + cc * 256] = B.LANTERN; // lanterns hang by the tunnel wall every 10 blocks
          else if (!lake && !(ck & (CK_PATH | CK_CLEAR | CK_SIDE))) { // decor keeps 5.5 blocks off the path line
            const r = hash2(wx, wz, 111), r2 = hash2(wx, wz, 112), b = ci + (cf + 1) * 256;
            if (r < 0.03) { const t = 1 + Math.floor(r2 * Math.min(4, H - 3)); for (let k = 0; k < t; k++) data[b + k * 256] = k === t - 1 && r2 > 0.6 ? B.STONE : B.DEEPSTONE; }
            else if (r < 0.06 && H >= 6) { const t = 1 + Math.floor(r2 * 3); for (let k = 0; k < t; k++) data[ci + (cc - k) * 256] = B.DEEPSTONE; }
            else if (r < 0.08 && H >= 4) { data[b] = B.WHITELOG; data[b + 256] = B.GLOWSHROOM; }
            else if (r < 0.094) { const c = [B.CRYS_CYAN, B.CRYS_PURPLE, B.CRYS_PINK][(r2 * 3) | 0]; data[b] = c; if (r2 * 3 % 1 > 0.5) data[b + 256] = c; }
            else if (r < 0.112) { data[b] = CAVE_ORE[(r2 * 4) | 0]; if (r2 * 4 % 1 > 0.6 && H >= 4) data[b + 256] = CAVE_ORE[(r2 * 4) | 0]; }
            else if (r < 0.118) data[b] = B.MUSHROOM;
          }
        } else if (zone === 9 && !(ck & CK_TRENCH) && wx > CGX && wz > CGZ && wx < CGX + CGW - 1 && wz < CGZ + CGD - 1) {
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
      const r = hash2(wx, wz, 31), fs = forestSlot(wx, wz);
      if (r > 0.06 && fs < 0) continue;
      const cc = this.colCache(wx >> 4, wz >> 4), ci = (wx & 15) + (wz & 15) * 16;
      if (cc.flat[ci] || cc.road[ci] || cc.rd[ci] < 28 || (cc.ck && (cc.ck[ci] & (CK_TRENCH | CK_MOUTH))) || nearMouth(wx, wz, 3)) continue; // nothing grows in or by a cave mouth
      if (fs >= 0 && cc.zone[ci] === 1 && !cc.lvl[ci] && cc.rd[ci] >= 48) this.woodsSlot(set, wx, cc.h[ci] + 1, wz, fs); // the Woods' tree grid
      if (r <= 0.06) this.feature(set, wx, cc.h[ci] + 1, wz, cc.zone[ci], r, hash2(wx, wz, 32), cc.lvl[ci], cc.tag[ci]);
    }
    this.woodsPass(set, col, X0, Z0); // Woods clearings and trails
    this.seaDecor(set, X0, Z0, col); // the Sunken Sea floor: kelp, coral, glow moss (js/world/sea.js)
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

// The builders, terrain features and the mesher live in js/world/*.js as plain classes. Their methods are installed on
// World.prototype here (same names, same `this`), so World behaves exactly as one class. A name defined twice throws.
for (const C of [TownBuilders, CityBuilders, CaveBuilders, SiteBuilders, SpecialAreas, FloraFeatures, ChunkMesher, SeaBuilders]) {
  for (const k of Object.getOwnPropertyNames(C.prototype)) {
    if (k === 'constructor') continue;
    if (Object.prototype.hasOwnProperty.call(World.prototype, k)) throw new Error('World method defined twice: ' + k);
    Object.defineProperty(World.prototype, k, Object.getOwnPropertyDescriptor(C.prototype, k));
  }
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

