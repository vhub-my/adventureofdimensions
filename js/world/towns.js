// Towns (camps of zones 1..9) and outposts, plus the small building kit every builder uses (house, lamp, waystone,
// chest, stall, tent, board, stash). TownBuilders is mixed into World. Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';
import { CAMP_NAMES, INN_NAMES, POST_NAMES, TOWN_R } from './layout.js';
import { DIRS, blobTree, column, fill, palmTree } from './util.js';
import { CK_PATH, CK_SIDE } from './caves.js';

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class TownBuilders {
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
}
