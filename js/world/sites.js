// Map sites outside towns: boss arenas, lairs, rifts, vaults, cave mouths, spires, temples, shrines, ruins, the
// pyramid, lighthouse and wreck, and the map mechanics (warp prisms, geysers, wind vents). SiteBuilders is mixed
// into World. Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';
import { ARENAS, CAMP_NAMES, CP, EDGES, LANDMARKS, POST_NAMES, SEA, SITES, SITE_BY, SUMMIT, VILLAGE, WH, cityHas } from './layout.js';
import { DIRS, blobTree, column, fill, hash2, lerp } from './util.js';
import { DIR8, ROADS, RP, RX, RZ, calcColumn, carveSamples } from './terrain.js';
import { blob, bounceShroom } from './flora.js';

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

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class SiteBuilders {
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
    { // phase 2: a sign over each warp prism says where it leads
      const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
      const dirWord = (dx, dz) => COMPASS[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];
      const near = (p) => { let best = null, bd = 1e9; for (const s of SITES) { const d = Math.hypot(s.x - p[0], s.z - p[2]); if (d < bd) { bd = d; best = s; } } return best; };
      const label = (p) => { const s = near(p); if (!s) return 'the other prism'; switch (s.kind) { case 'camp': return CAMP_NAMES[s.zone]; case 'post': return POST_NAMES[s.zone]; case 'altar': return ARENAS[s.zone][0]; case 'spire': return 'Crystal spire top'; case 'rift': return 'Rift stones'; case 'vault': return 'Old vault'; case 'lair': return 'Monster den'; default: return 'the other prism'; } };
      for (const w of this.warps) for (const [p, q] of [[w.a, w.b], [w.b, w.a]]) {
        if (!p || !q) continue;
        this.signs.push({ x: p[0] + 0.5, y: p[1] + 3, z: p[2] + 0.5, lines: [{ name: 'Warp to ' + label(q), m: Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 10) * 10, dir: dirWord(q[0] - p[0], q[2] - p[2]), zone: 6 }] });
      }
    }
    this.buildCrossings(add);
    // geysers: vents in the kerb of the Lava causeways (v6: the lava sea leaves no verge beside the road), so a hero
    // can pass on the far side or wait for the burst
    for (const R of ROADS) for (let i = R.i0 + 12, n = 0; i < R.i1 - 12; i += 34, n++) { // every 34 blocks, sides taking turns
      const tx = RX[i + 2] - RX[i - 2], tz = RZ[i + 2] - RZ[i - 2], tl = Math.hypot(tx, tz) || 1, sd = n % 2 ? 2.8 : -2.8;
      const x = Math.round(RX[i] - tz / tl * sd), z = Math.round(RZ[i] + tx / tl * sd);
      calcColumn(x, z, o);
      if (o.zone !== 7 || o.flat || o.road || o.lvl || o.rd < 2.3 || o.rd > 6.5 || Math.abs(o.h - RP[i]) > 1.2) continue;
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
          { // a flag beside the foot vent, so it can be found (phase 2)
            const fx = Math.round(ax - uz * 2.5), fz = Math.round(az + ux * 2.5); calcColumn(fx, fz, o);
            if (!o.road && !o.flat && Math.abs(o.h - ha) <= 2) { const fy = o.h + 1, fdx = ux > 0 ? 1 : -1; add(fx - 1, fz - 1, fx + 1, fz + 1, fy, (set) => { column(set, fx, fy, fy + 4, fz, B.FENCE); set(fx + fdx, fy + 4, fz, B.WOOL_RED); set(fx + fdx, fy + 3, fz, B.WOOL_RED); }); }
          }
          cnt++; break;
        }
      }
    }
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

  // v6 Valley countryside: a farmstead on its own flat pad (radius 16): a cottage, a fenced field of crop rows with hay
  // bales, a scarecrow; style 'mill' adds a windmill, 'orchard' rows of fruit trees instead of the field
  buildFarm(s, y, add) {
    const { x: cx, z: cz, style } = s;
    const t = hash2(cx, cz, 170), door = t < 0.5 ? 'e' : 'w', hx = door === 'e' ? cx - 13 : cx + 6;
    this.house(add, hx, cz - 12, 7, 6, y, { door, wall: B.PLANKS, roof: B.ROOF, chimney: [1, 1] });
    if (style === 'orchard') {
      for (let i = -1; i <= 2; i++) for (let j = 0; j <= 2; j++) {
        const tx = cx - 6 + i * 6 + (door === 'e' ? 6 : -6), tz = cz - 2 + j * 6;
        add(tx - 2, tz - 2, tx + 2, tz + 2, y, (set) => { set(tx, y - 1, tz, B.DIRT); blobTree(set, tx, y, tz, B.LOG, (i + j) % 2 ? B.LEAVES_GOLD : B.LEAVES, 4, 2); });
      }
    } else {
      const x0 = cx - 12, x1 = cx + 12, z0 = cz - 2, z1 = cz + 13;
      add(x0, z0, x1, z1, y, (set) => {
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
          const e = x === x0 || x === x1 || z === z0 || z === z1;
          if (e) { if (!(z === z0 && Math.abs(x - cx) <= 1)) set(x, y, z, (x === x0 || x === x1) && (z === z0 || z === z1) ? B.LOG : B.FENCE); continue; }
          const row = (z - z0) % 3;
          set(x, y - 1, z, row === 0 ? B.PATH : row === 1 ? B.SOIL : B.DIRT);
          if (row === 2 && hash2(x, z, 171) < 0.5) set(x, y, z, B.FLOWERS);
          if (row === 1 && hash2(x, z, 172) < 0.08) set(x, y, z, B.HAY);
        }
        // scarecrow
        set(cx + 5, y, cz + 7, B.FENCE); set(cx + 5, y + 1, cz + 7, B.HAY); set(cx + 5, y + 2, cz + 7, B.WOOL_YELLOW); set(cx + 4, y + 1, cz + 7, B.WOOL_RED); set(cx + 6, y + 1, cz + 7, B.WOOL_RED);
      });
    }
    // hay stack and a cart by the house
    const sx = door === 'e' ? cx - 3 : cx + 2;
    add(sx - 1, cz - 13, sx + 1, cz - 10, y, (set) => { set(sx, y, cz - 12, B.HAY); set(sx + 1, y, cz - 12, B.HAY); set(sx, y + 1, cz - 12, B.HAY); set(sx, y, cz - 11, B.HAY); set(sx - 1, y, cz - 10, B.BARREL); });
    this.lamp(add, door === 'e' ? cx - 4 : cx + 3, cz - 4, y);
    if (style === 'mill') {
      const mx = cx + (door === 'e' ? 9 : -9), mz = cz - 9;
      add(mx - 6, mz - 6, mx + 6, mz + 6, y, (set) => {
        for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
          const e = Math.abs(i) === 2 || Math.abs(j) === 2, c = Math.abs(i) === 2 && Math.abs(j) === 2;
          set(mx + i, y - 1, mz + j, B.COBBLE);
          if (c) continue;
          for (let k = 0; k < 10; k++) set(mx + i, y + k, mz + j, e ? (k < 3 ? B.COBBLE : (k === 5 && (i === 0 || j === 0) ? B.GLASS : B.PLANKS)) : B.AIR);
          set(mx + i, y + 10, mz + j, B.ROOF); if (!e) set(mx + i, y + 11, mz + j, B.ROOF);
        }
        set(mx, y + 12, mz, B.ROOF); set(mx, y, mz + 2, B.AIR); set(mx, y + 1, mz + 2, B.AIR);
        // the sails turn towards the south (+z), on a hub over the door
        set(mx, y + 7, mz + 3, B.LOG);
        for (let t2 = 1; t2 <= 5; t2++) for (const [a, b] of [[t2, 0], [-t2, 0], [0, t2], [0, -t2]]) set(mx + b, y + 7 + a, mz + 3, t2 === 1 ? B.LOG : B.WOOL_WHITE);
        for (let t2 = 2; t2 <= 5; t2++) { set(mx + 1, y + 7 + t2, mz + 3, B.WOOL_WHITE); set(mx - 1, y + 7 - t2, mz + 3, B.WOOL_WHITE); set(mx - t2, y + 8, mz + 3, B.WOOL_WHITE); set(mx + t2, y + 6, mz + 3, B.WOOL_WHITE); }
      });
    }
  }

  // ---- v6 landmarks (docs/WORLD_V6.md 1.6): one tall thing per dimension, seen from afar as an impostor
  // (js/landmarks.js). The keep, pyramid, lighthouse, Summit Crown, volcano and Void Throne already exist; the Elder
  // Tree, Frostfang Spire, the Prism and the Lantern Spire are built here on a clear spot near their LANDMARKS point.
  buildLandmarks(add) {
    this.landmarks = [];
    const o = {}, clear = (x, z, r) => { // dry, off roads and sites, fairly level ground in a ring of radius r
      let lo = 99, hi = 0;
      for (let k = 0; k < 12; k++) for (const d of [0, r * 0.5, r]) {
        const a = k * Math.PI / 6, px = Math.round(x + Math.cos(a) * d), pz = Math.round(z + Math.sin(a) * d);
        calcColumn(px, pz, o);
        if (o.lvl || o.flat || o.rd < r * 0.35 + 3 || o.cf || cityHas(px, pz)) return -1;
        lo = Math.min(lo, o.h); hi = Math.max(hi, o.h);
      }
      return hi - lo <= 5 ? lo : -1;
    };
    const spot = (x0, z0, r) => {
      for (let d = 0; d <= 90; d += 6) for (let k = 0; k < Math.max(1, d / 3); k++) {
        const a = k / Math.max(1, d / 3) * Math.PI * 2, x = Math.round(x0 + Math.cos(a) * d), z = Math.round(z0 + Math.sin(a) * d), y = clear(x, z, r);
        if (y > 0) return [x, z, y + 1];
      }
      calcColumn(x0, z0, o); return [x0, z0, o.h + 1];
    };
    for (const L of LANDMARKS) {
      let { x, z } = L, y0 = 0, top = L.top;
      switch (L.kind) {
        case 'keep': { const c = this.city.castle; x = c.x; z = c.z; top = c.top; y0 = top - 52; break; }
        case 'pyramid': { const s = SITE_BY.pyramid; y0 = s.h + 1; top = y0 + 14; break; }
        case 'lighthouse': { const s = SITE_BY.lighthouse; y0 = s.h + 1; top = y0 + 19; break; }
        case 'crown': y0 = 30; top = 57; break; // the Summit Crown terrain tiers and arena
        case 'volcano': y0 = 24; top = 61; break; // Mount Cinder (a terrain peak with a lava crater)
        case 'throne': { const a = this.arenas[8]; y0 = a ? a.y : 28; top = y0 + 16; if (a) { x = a.x; z = a.z; } break; }
        case 'tree': { [x, z, y0] = spot(x, z, 10); top = y0 + 38; this.elderTree(add, x, z, y0); break; }
        case 'ice': { [x, z, y0] = spot(x, z, 7); top = y0 + 40; this.iceSpire(add, x, z, y0); break; }
        case 'prism': { [x, z, y0] = spot(x, z, 8); top = y0 + 36; this.bigPrism(add, x, z, y0); break; }
        case 'spire': { [x, z, y0] = spot(x, z, 4); top = y0 + 20; this.lanternSpire(add, x, z, y0); break; }
      }
      this.landmarks.push({ name: L.name, zone: L.zone, kind: L.kind, x: Math.floor(x) + 0.5, z: Math.floor(z) + 0.5, y0, top });
    }
  }
  elderTree(add, cx, cz, y) {
    add(cx - 12, cz - 12, cx + 12, cz + 12, y, (set) => {
      for (let k = -1; k < 30; k++) for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { // trunk with a root flare
        const r = k < 3 ? 3.6 - k * 0.4 : 2.3 - (k > 22 ? (k - 22) * 0.15 : 0), d = Math.hypot(i, j);
        if (d < r) set(cx + i, y + k, cz + j, k < 0 ? B.DIRT : B.LOG);
      }
      for (const [ux, uz, k0] of [[1, 0, 14], [-1, 0, 18], [0, 1, 20], [0, -1, 16]]) for (let t = 0; t < 7; t++) set(cx + ux * (2 + t), y + k0 + (t >> 1), cz + uz * (2 + t), B.LOG); // limbs
      const blob = (bx, by, bz, r, leaf) => { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (let k = -r; k <= r; k++) if (i * i + j * j + k * k * 2.2 <= r * r + hash2(bx + i, bz + j, 173 + k) * 4) set(bx + i, by + k, bz + j, leaf, true); };
      blob(cx, y + 30, cz, 9, B.LEAVES_GOLD); blob(cx + 6, y + 25, cz + 1, 6, B.LEAVES_GOLD); blob(cx - 6, y + 27, cz - 1, 6, B.LEAVES); blob(cx, y + 26, cz + 6, 5, B.LEAVES_GOLD); blob(cx + 1, y + 24, cz - 6, 5, B.LEAVES);
      set(cx, y + 36, cz, B.GLOW);
      for (const [i, j] of [[3, 0], [-3, 0], [0, 3], [0, -3]]) set(cx + i, y + 8, cz + j, B.LANTERN);
    });
  }
  iceSpire(add, cx, cz, y) {
    add(cx - 8, cz - 8, cx + 8, cz + 8, y, (set) => {
      for (let k = -1; k < 40; k++) {
        const r = 5.5 * (1 - k / 41), ox = Math.round(Math.sin(k / 9) * 1.2), oz = Math.round(Math.cos(k / 11) * 1.2);
        for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) if (Math.hypot(i - ox, j - oz) < r) set(cx + i, y + k, cz + j, k % 7 === 3 || Math.hypot(i - ox, j - oz) < r - 1.4 ? B.PACKED_ICE : B.ICE);
      }
      for (let a = 0; a < 6; a++) { const px = cx + Math.round(Math.cos(a) * 7), pz = cz + Math.round(Math.sin(a) * 7); for (let k = -1; k < 3 + (a % 3) * 2; k++) set(px, y + k, pz, B.ICE); }
      set(cx, y + 40, cz, B.GLOW);
    });
  }
  bigPrism(add, cx, cz, y) {
    add(cx - 9, cz - 9, cx + 9, cz + 9, y, (set) => {
      for (let i = -8; i <= 8; i++) for (let j = -8; j <= 8; j++) if (Math.hypot(i, j) < 8.5) set(cx + i, y - 1, cz + j, Math.hypot(i, j) > 7.5 ? B.CRYS_PURPLE : B.MARBLE);
      for (let k = 0; k < 36; k++) { // a hexagonal bipyramid standing on its tip, glowing at the core
        const r = k < 14 ? 1 + k * 0.42 : 6.9 * (1 - (k - 14) / 22);
        for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
          const hx = Math.max(Math.abs(i) * 0.866 + Math.abs(j) * 0.5, Math.abs(j));
          if (hx < r) set(cx + i, y + k, cz + j, hx < r - 1.6 ? (k > 8 && k < 24 && hx < 1.5 ? B.GLOW : B.CRYS_CYAN) : (k + i + j) % 5 === 0 ? B.CRYS_PINK : B.CRYS_CYAN);
        }
      }
      for (const [i, j] of [[6, 0], [-6, 0], [0, 6], [0, -6]]) for (let k = 0; k < 4; k++) set(cx + i, y + k, cz + j, B.CRYS_PURPLE);
    });
  }
  lanternSpire(add, cx, cz, y) {
    add(cx - 3, cz - 3, cx + 3, cz + 3, y, (set) => {
      for (let k = -1; k < 20; k++) for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) {
        const e = Math.abs(i) === 2 || Math.abs(j) === 2, c = Math.abs(i) === 2 && Math.abs(j) === 2;
        if (k > 16 && c) continue;
        set(cx + i, y + k, cz + j, !e ? (k > 15 ? B.GLOW : B.AIR) : k % 4 === 2 && !c ? B.LANTERN : c ? B.DEEPSTONE : B.COBBLE);
      }
      set(cx, y + 20, cz, B.GLOWSHROOM);
    });
  }

  // ---- v6 road marks (docs/WORLD_V6.md 1.6): a signpost where roads leave every hub (world.signs: the text sprites
  // main.js draws within 24 blocks), and a waypost every 64 blocks along every road, topped with a lantern over a block
  // in the colour of the dimension the road leads to.
  buildRoadMarks(add) {
    const o = {}, name = (s) => {
      switch (s.kind) {
        case 'village': return 'Valley City';
        case 'camp': return CAMP_NAMES[s.zone].replace(' Camp', '');
        case 'altar': return ARENAS[s.zone][0];
        case 'post': return POST_NAMES[s.zone];
        case 'temple': return 'Temple of ' + s.elem[0].toUpperCase() + s.elem.slice(1);
        case 'lair': return 'Monster den';
        case 'rift': return 'Rift stones';
        case 'vault': return 'Old vault';
        case 'mouth': return 'Cave mouth';
        case 'farm': return s.style === 'mill' ? 'Windmill Farm' : s.style === 'orchard' ? 'Orchard' : 'Farmstead';
        default: return null;
      }
    };
    const len = (r) => r.i1 - r.i0; // samples are one block apart
    const COMPASS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
    const dirWord = (dx, dz) => COMPASS[((Math.round(Math.atan2(dz, dx) / (Math.PI / 4)) % 8) + 8) % 8];
    // destinations of a road, following it through crossroads (nodes)
    const dests = (r, d0, seen) => {
      const out = [], d = d0 + len(r), B2 = r.b;
      if (B2.kind !== 'node') { const n = name(B2); if (n) out.push({ name: n, d, zone: B2.zone, x: B2.x, z: B2.z }); return out; }
      seen.add(B2);
      for (const q of ROADS) if (q.a === B2 && !seen.has(q.b)) out.push(...dests(q, d, seen));
      return out;
    };
    if (!this.signs) this.signs = []; // the warp prism signs (buildMechanics) are already in it
    const byExit = new Map();
    ROADS.forEach((r, ri) => {
      const e = EDGES[ri]; if (!e || !e[1]) return;
      const k = r.a.name + ':' + e[1]; if (!byExit.has(k)) byExit.set(k, { r, side: e[1], list: [] });
      byExit.get(k).list.push(...dests(r, 0, new Set([r.a])));
    });
    // a level spot beside the road (phase 2: no sign on a slope): 8 to 18 blocks out, right side first, 3.5 or 4.5 off
    const levelSpot = (r) => {
      let first = null;
      for (const t of [10, 12, 8, 14, 16, 18]) for (const sd of r.a.zone === 7 ? [2.8, -2.8] : [3.5, -3.5, 4.5, -4.5]) { // Lava: on the causeway kerb
        const i = Math.min(r.i1 - 2, r.i0 + Math.round(r.a.r + t)), x = RX[i], z = RZ[i], tx = RX[i + 1] - RX[i - 1], tz = RZ[i + 1] - RZ[i - 1], tl = Math.hypot(tx, tz) || 1;
        const px = Math.round(x - tz / tl * sd), pz = Math.round(z + tx / tl * sd);
        calcColumn(px, pz, o); if (o.lvl || o.city || o.cf || o.road) continue;
        const h = o.h; let lo = h, hi = h;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { calcColumn(px + a, pz + b, o); if (!o.road) { lo = Math.min(lo, o.h); hi = Math.max(hi, o.h); } }
        const c = { i, x, z, tx, tz, px, pz, h };
        if (hi - lo <= 1 && Math.abs(h - RP[i]) <= 1.5) return c;
        if (!first) first = c;
      }
      return first;
    };
    for (const { r, list } of byExit.values()) {
      const sp = levelSpot(r); if (!sp) continue;
      const { x, z, tx, tz, px, pz } = sp;
      const y = sp.h + 1, seen = new Set(), lines = [];
      for (const q of list.sort((a, b) => a.d - b.d)) if (!seen.has(q.name)) { seen.add(q.name); lines.push({ name: q.name, m: Math.round(q.d / 10) * 10, dir: dirWord(q.x - x, q.z - z), zone: q.zone }); }
      if (!lines.length) continue;
      this.signs.push({ x: px + 0.5, y: y + 3.2, z: pz + 0.5, lines: lines.slice(0, 4) });
      add(px - 1, pz - 1, px + 1, pz + 1, y, (set) => {
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { set(px + a, y - 1, pz + b, B.COBBLE); for (let k = 0; k < 3; k++) if (a || b) set(px + a, y + k, pz + b, B.AIR); } // a small level base
        column(set, px, y, y + 2, pz, B.LOG); set(px, y + 3, pz, B.LANTERN); set(px + (tx > 0 ? 1 : -1), y + 2, pz, B.PLANKS); set(px, y + 2, pz + (tz > 0 ? 1 : -1), B.PLANKS);
      });
    }
    const COL = [B.WOOL_WHITE, B.WOOL_GREEN, B.WOOL_YELLOW, B.WOOL_BLUE, B.COBBLE, B.PACKED_ICE, B.CRYS_PINK, B.WOOL_RED, B.WOOL_PURPLE, B.GLOWSHROOM];
    this.wayposts = 0;
    for (const r of ROADS) {
      const zone = r.b.zone ?? r.a.zone ?? 0, L = len(r);
      for (let t = 40; t < L - 30; t += zone === 5 ? 48 : 64) { // Frost: every 48 blocks (snow blindness)
        const i = r.i0 + t, x = RX[i], z = RZ[i], tx = RX[i + 1] - RX[i - 1], tz = RZ[i + 1] - RZ[i - 1], tl = Math.hypot(tx, tz) || 1;
        const sd = zone === 7 ? 2.8 : 3.4, px = Math.round(x - tz / tl * sd), pz = Math.round(z + tx / tl * sd); // Lava: on the causeway kerb
        calcColumn(px, pz, o);
        if (o.lvl || o.flat || o.road || o.city || o.cf || Math.abs(o.h - RP[i]) > 2 || Math.hypot(px - VILLAGE[0], pz - VILLAGE[1]) < 100) continue;
        const y = o.h + 1; this.wayposts++;
        if (zone === 5) add(px, pz, px, pz, y, (set) => { column(set, px, y, y + 2, pz, B.PACKED_ICE); set(px, y + 3, pz, B.LANTERN); set(px, y + 4, pz, B.SNOW); }); // a snow lantern
        else add(px, pz, px, pz, y, (set) => { column(set, px, y, y + 1, pz, B.FENCE); set(px, y + 2, pz, COL[zone] || B.WOOL_WHITE); set(px, y + 3, pz, B.LANTERN); });
      }
    }
    this.roadSides(add);
  }

  // phase 2 (docs/WORLD_V6.md 2.3): along the roads, Mountain cliff edges get a railing and the Shadow roads are lit by
  // purple crystals every 16 blocks
  roadSides(add) {
    const o = {};
    this.rails = 0; this.roadLights = 0;
    for (const r of ROADS) {
      let run = null;
      const flush = () => { if (run && run.pts.length) { const P = run.pts; let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [x, , z] of P) { x0 = Math.min(x0, x); z0 = Math.min(z0, z); x1 = Math.max(x1, x); z1 = Math.max(z1, z); } add(x0, z0, x1, z1, P[0][1], (set) => { for (const [x, y, z] of P) set(x, y, z, B.FENCE); }); this.rails += P.length; } run = null; };
      for (let i = r.i0 + 2; i < r.i1 - 2; i++) {
        const tx = RX[i + 1] - RX[i - 1], tz = RZ[i + 1] - RZ[i - 1], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
        calcColumn(Math.round(RX[i]), Math.round(RZ[i]), o); const zone = o.zone;
        if (zone === 4 && o.road === 1 && !o.flat) {
          for (const sd of [1, -1]) { // the edge column of the road and the ground just beyond it
            const ex = Math.round(RX[i] + nx * sd * 1.9), ez = Math.round(RZ[i] + nz * sd * 1.9);
            calcColumn(ex, ez, o); if (o.road !== 1 || o.flat) continue;
            const eh = o.h; let drop = 0;
            for (const dd of [4, 6, 9, 12]) { calcColumn(Math.round(RX[i] + nx * sd * dd), Math.round(RZ[i] + nz * sd * dd), o); if (!o.road) drop = Math.max(drop, eh - o.h); }
            // the ground falls 5+ blocks within 12 of the road: a railing on its edge
            if (drop >= 5) { (run || (run = { pts: [] })).pts.push([ex, eh + 1, ez]); if (run.pts.length > 40) flush(); }
          }
        } else flush();
        if (zone === 8 && (i - r.i0) % 16 === 8) { // Shadow: a purple crystal at the road side, left and right in turn
          const sd = ((i - r.i0) >> 4) & 1 ? 3.3 : -3.3, x = Math.round(RX[i] + nx * sd), z = Math.round(RZ[i] + nz * sd);
          calcColumn(x, z, o);
          if (!o.road && !o.flat && !o.lvl && Math.abs(o.h - RP[i]) <= 1.5) { const y = o.h + 1; add(x, z, x, z, y, (set) => { set(x, y, z, B.OBSIDIAN); set(x, y + 1, z, B.CRYS_PURPLE); }); this.roadLights++; }
        }
      }
      flush();
    }
  }

  // phase 2 (docs/WORLD_V6.md 2.3): plank-and-crystal bridges across the Glimmer chasm every ~150 blocks, and stairs
  // up the walls of the Dry Wash canyon every ~120 blocks (left and right in turn), so nobody is stuck down there
  buildCrossings(add) {
    const C = carveSamples(), o = {};
    this.crossings = [];
    const hAt = (x, z) => { calcColumn(Math.round(x), Math.round(z), o); return o; };
    CP.forEach((p) => {
      if (p.type !== 'chasm' && p.type !== 'canyon') return;
      const step = p.type === 'chasm' ? 75 : 60, reach = p.reach; // samples are 2 blocks apart
      for (let k = p.i0 + step; k < p.i1 - step / 2; k += step) {
        if (p.type === 'chasm') {
          // the best spot near k: both rims at about the same height, no road close by
          let best = null;
          for (let j = Math.max(p.i0 + 4, k - 12); j <= Math.min(p.i1 - 5, k + 12); j += 2) {
            const tx = C.x[j + 2] - C.x[j - 2], tz = C.z[j + 2] - C.z[j - 2], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl, nz = tx / tl;
            const ends = [];
            for (const sd of [1, -1]) {
              let rim = null;
              for (let d = 3; d < reach + 10; d++) { const q = hAt(C.x[j] + nx * sd * d, C.z[j] + nz * sd * d); if (q.road || q.flat || q.rd < 12) { rim = null; break; } if (q.tag !== p.tag) { rim = { d, h: q.h }; break; } }
              if (!rim) break; ends.push(rim);
            }
            if (ends.length < 2) continue;
            const diff = Math.abs(ends[0].h - ends[1].h), span = ends[0].d + ends[1].d;
            if (diff <= 2 && span < 70 && (!best || diff * 10 + span < best.score)) best = { j, nx, nz, ends, score: diff * 10 + span };
          }
          if (!best) continue;
          const { j, nx, nz, ends } = best, cx = C.x[j], cz = C.z[j], y = Math.max(ends[0].h, ends[1].h); // deck top = rim height
          const pts = [];
          for (let d = -ends[1].d - 2; d <= ends[0].d + 2; d++) for (let w = -1; w <= 1; w++) {
            const X = Math.round(cx + nx * d - nz * w), Z = Math.round(cz + nz * d + nx * w); pts.push([X, Z, w, d]);
          }
          let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [X, Z] of pts) { x0 = Math.min(x0, X - 1); z0 = Math.min(z0, Z - 1); x1 = Math.max(x1, X + 1); z1 = Math.max(z1, Z + 1); }
          add(x0, z0, x1, z1, y + 1, (set) => {
            for (const [X, Z, w, d] of pts) {
              set(X, y, Z, B.MARBLE); for (let k2 = 1; k2 <= 3; k2++) set(X, y + k2, Z, B.AIR); // deck, clear above (cuts into a slightly higher rim)
              if (w) { const inner = d > -ends[1].d && d < ends[0].d; if (inner) set(X, y + 1, Z, Math.abs(d) % 6 === 0 ? B.CRYS_PINK : B.FENCE); }
              else if (Math.abs(d) % 6 === 3 && d > -ends[1].d + 2 && d < ends[0].d - 2) { set(X, y - 1, Z, B.MARBLE); }
            }
          });
          this.crossings.push({ kind: 'bridge', x: Math.round(cx), z: Math.round(cz), y, span: ends[0].d + ends[1].d });
        } else {
          // canyon stairs: from the floor at the centre line straight out to one side, rising one block per block
          const side = (((k - p.i0) / step) & 1) ? 1 : -1, tx = C.x[k + 2] - C.x[k - 2], tz = C.z[k + 2] - C.z[k - 2], tl = Math.hypot(tx, tz) || 1, nx = -tz / tl * side, nz = tx / tl * side;
          let d0 = 0, q0 = null; // the first dry floor beside the stream down the middle
          for (; d0 < 14; d0++) { q0 = hAt(C.x[k] + nx * d0, C.z[k] + nz * d0); if (!q0.lvl) break; }
          const cx = C.x[k] + nx * d0, cz = C.z[k] + nz * d0;
          if (!q0 || q0.road || q0.flat || q0.lvl) continue;
          const y0 = q0.h, steps = []; let t = y0, ok = false;
          for (let d = 1; d < reach + 20; d++) {
            const X = Math.round(cx + nx * d), Z = Math.round(cz + nz * d), q = hAt(X, Z);
            if (q.road || q.flat || q.lvl) break;
            if (q.h <= t + 1) { t = q.h; if (d > 6 && steps.length && q.h >= steps[steps.length - 1][2]) { ok = true; break; } steps.push([X, Z, q.h, q.h]); continue; }
            t += 1; steps.push([X, Z, t, q.h]);
          }
          if (!ok || steps.length < 4 || !steps.some((s2) => s2[3] > s2[2] + 1)) continue; // no wall to climb here
          let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const [X, Z] of steps) { x0 = Math.min(x0, X - 2); z0 = Math.min(z0, Z - 2); x1 = Math.max(x1, X + 2); z1 = Math.max(z1, Z + 2); }
          add(x0, z0, x1, z1, y0 + 1, (set) => {
            for (const [X, Z, sy, top] of steps) for (let w = -1; w <= 1; w++) {
              const XX = Math.round(X - nz * w), ZZ = Math.round(Z + nx * w);
              set(XX, sy, ZZ, B.SANDSTONE); for (let yy = sy + 1; yy <= Math.max(top, sy) + 3; yy++) set(XX, yy, ZZ, B.AIR);
            }
          });
          this.crossings.push({ kind: 'stairs', x: Math.round(cx), z: Math.round(cz), y: y0, n: steps.length });
        }
      }
    });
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
}
