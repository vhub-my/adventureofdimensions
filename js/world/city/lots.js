// Valley City lots (docs/WORLD_V6.md 6.2, WP-D2): fills the street frontage of the districts between the inner and the
// outer wall with small houses of six house types in district palettes, so the four-times-larger city is lived in
// without placing every house by hand. Pure placement on an occupancy grid; js/world/city.js stamps the houses with the
// World's building kit (World.house). Deterministic: every player gets the same city.
import { B } from '../blocks.js';
import { hash2 } from '../util.js';

// the eight districts by compass sector (0 = north, clockwise), each with its house palettes [wall, roof, post, floor]
export const DISTRICTS = [
  { name: 'Lantern Lanes', pal: [[B.PLANKS, B.ROOF, B.LOG, B.PLANKS], [B.WHITELOG, B.SPRUCE, B.DARKPLANK, B.PLANKS], [B.PLANKS, B.WOOL_BLUE, B.LOG, B.DARKPLANK]] },
  { name: 'Lantern Lanes', pal: [[B.WHITELOG, B.ROOF, B.LOG, B.PLANKS], [B.PLANKS, B.SPRUCE, B.LOG, B.PLANKS]] },
  { name: 'Crafts Quarter', pal: [[B.COBBLE, B.SPRUCE, B.DARKPLANK, B.PLANKS], [B.BRICK, B.DARKPLANK, B.LOG, B.COBBLE], [B.COBBLE, B.ROOF, B.LOG, B.PLANKS]] },
  { name: 'Market Row', pal: [[B.BRICK, B.ROOF, B.DARKPLANK, B.PLANKS], [B.PLANKS, B.WOOL_RED, B.LOG, B.PLANKS], [B.WHITELOG, B.ROOF, B.LOG, B.PLANKS]] },
  { name: 'Market Row', pal: [[B.BRICK, B.SPRUCE, B.DARKPLANK, B.PLANKS], [B.PLANKS, B.WOOL_YELLOW, B.LOG, B.PLANKS], [B.WHITELOG, B.ROOF, B.LOG, B.PLANKS]] },
  { name: 'Grove and Farms', pal: [[B.PLANKS, B.HAY, B.LOG, B.PLANKS], [B.LOG, B.HAY, B.DARKPLANK, B.PLANKS], [B.WHITELOG, B.LEAVES_DARK, B.LOG, B.PLANKS]] },
  { name: 'Riverside', pal: [[B.WHITELOG, B.WOOL_BLUE, B.LOG, B.PLANKS], [B.PLANKS, B.SPRUCE, B.LOG, B.PLANKS], [B.COBBLE, B.WOOL_BLUE, B.DARKPLANK, B.PLANKS]] },
  { name: 'Old Town', pal: [[B.COBBLE, B.SLATE, B.DARKPLANK, B.DARKPLANK], [B.BRICK, B.SLATE, B.LOG, B.PLANKS], [B.MOSSY, B.SPRUCE, B.DARKPLANK, B.PLANKS]] },
];
export const sectorOf = (dx, dz) => ((Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) % 8) + 8) % 8;
// house types: [w, d, wall height, extra]
const TYPES = [
  [7, 6, 4, 'cottage'], [6, 6, 7, 'tall'], [10, 6, 4, 'long'], [8, 7, 5, 'shop'], [5, 5, 8, 'tower'], [8, 6, 5, 'chimney'],
];
const SIDES = { s: [0, 1], n: [0, -1], e: [1, 0], w: [-1, 0] };

// occ: Uint8Array of (2R + 1)^2 cells, offsets -R..R from the centre: 0 free, 1 street, 2 taken.
// (cells where no house may stand are marked 2 by the caller). Returns up to max lots
// { x0, z0, w, d, h, type, door, dist, pal, path: [[dx, dz], ...] } in offsets.
export function placeLots(occ, R, max = 80) {
  const N = 2 * R + 1, at = (dx, dz) => (dx < -R || dz < -R || dx > R || dz > R ? 2 : occ[(dz + R) * N + dx + R]);
  const mark = (dx, dz, v) => { if (dx >= -R && dz >= -R && dx <= R && dz <= R) occ[(dz + R) * N + dx + R] = v; };
  // anchors only within 8 cells of a street (a separable dilation of the street mask keeps this fast on phones)
  const K = 8, rowN = new Uint8Array(N * N), near = new Uint8Array(N * N);
  for (let j = 0; j < N; j++) { let last = -99; for (let i = 0; i < N; i++) { if (occ[j * N + i] === 1) last = i; if (i - last <= K) rowN[j * N + i] = 1; } last = 1e9; for (let i = N - 1; i >= 0; i--) { if (occ[j * N + i] === 1) last = i; if (last - i <= K) rowN[j * N + i] = 1; } }
  for (let i = 0; i < N; i++) { let last = -99; for (let j = 0; j < N; j++) { if (rowN[j * N + i]) last = j; if (j - last <= K) near[j * N + i] = 1; } last = 1e9; for (let j = N - 1; j >= 0; j--) { if (rowN[j * N + i]) last = j; if (last - j <= K) near[j * N + i] = 1; } }
  const cand = [];
  for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) if (near[(dz + R) * N + dx + R] && at(dx, dz) === 0) cand.push([hash2(dx, dz, 977), dx, dz]);
  cand.sort((a, b) => a[0] - b[0]);
  const lots = [];
  for (const [hv, cx, cz] of cand) {
    if (lots.length >= max) break;
    const T = TYPES[Math.floor(hash2(cx, cz, 978) * TYPES.length)];
    const order = ['s', 'n', 'e', 'w'], k0 = Math.floor(hv * 4);
    for (let r = 0; r < 4; r++) {
      const door = order[(k0 + r) & 3], [fx, fz] = SIDES[door];
      const w = fz ? T[0] : T[1], d = fz ? T[1] : T[0]; // the long side faces the street
      const x0 = cx - (w >> 1), z0 = cz - (d >> 1), x1 = x0 + w - 1, z1 = z0 + d - 1;
      // the door cell and the way out to a street (at most 8 cells, so houses also line the diagonal streets)
      const ddx = fx > 0 ? x1 : fx < 0 ? x0 : x0 + (w >> 1), ddz = fz > 0 ? z1 : fz < 0 ? z0 : z0 + (d >> 1);
      const path = []; let reach = false;
      for (let t = 1; t <= 8; t++) { const v = at(ddx + fx * t, ddz + fz * t); if (v === 1) { reach = true; break; } if (v !== 0) break; path.push([ddx + fx * t, ddz + fz * t]); }
      if (!reach || !path.length) continue;
      let free = true;
      for (let z = z0 - 1; z <= z1 + 1 && free; z++) for (let x = x0 - 1; x <= x1 + 1; x++) if (at(x, z) !== 0) { free = false; break; }
      if (!free) continue;
      for (let z = z0 - 1; z <= z1 + 1; z++) for (let x = x0 - 1; x <= x1 + 1; x++) if (at(x, z) === 0) mark(x, z, 2);
      for (const q of path) mark(q[0], q[1], 2);
      const dist = DISTRICTS[sectorOf(cx, cz)];
      lots.push({ x0, z0, w, d, h: T[2], type: T[3], door, dist: dist.name, pal: dist.pal[Math.floor(hash2(cx, cz, 979) * dist.pal.length)], path });
      break;
    }
  }
  return lots;
}

// stamp the lots with the World's house kit (W = the World, offsets from (cx, cz))
export function buildLots(W, add, cx, cz, y, lots) {
  for (const L of lots) {
    const [wall, roof, post, floor] = L.pal, X = cx + L.x0, Z = cz + L.z0;
    const o = { door: L.door, wall, roof, post, floor, h: L.h };
    if (L.type === 'chimney' || L.type === 'tall') o.chimney = [1, 1];
    if (L.type === 'tall' || L.type === 'tower') { // an upper floor with a ladder-like stair of crates in one corner
      o.inside = (set) => {
        for (let i = 1; i < L.w - 1; i++) for (let j = 1; j < L.d - 1; j++) if (!(i === 1 && j <= 2)) set(X + i, y + 3, Z + j, B.PLANKS);
        set(X + 1, y, Z + 1, B.CRATE); set(X + 1, y + 1, Z + 2, B.CRATE);
        set(X + L.w - 2, y, Z + L.d - 2, B.BED); set(X + L.w - 2, y + 4, Z + L.d - 2, B.CRATE);
        set(X + (L.w >> 1), y + 2, Z + (L.d >> 1), B.LANTERN); set(X + (L.w >> 1), y + L.h - 1, Z + (L.d >> 1), B.LANTERN);
      };
    }
    W.house(add, X, Z, L.w, L.d, y, o);
    add(cx + Math.min(...L.path.map((q) => q[0])), cz + Math.min(...L.path.map((q) => q[1])), cx + Math.max(...L.path.map((q) => q[0])), cz + Math.max(...L.path.map((q) => q[1])), y, (set) => {
      for (const q of L.path) set(cx + q[0], y - 1, cz + q[1], B.PATH);
    });
    if (L.type === 'shop') { // a striped awning over the door
      const [fx, fz] = SIDES[L.door], ddx = fx > 0 ? L.x0 + L.w - 1 : fx < 0 ? L.x0 : L.x0 + (L.w >> 1), ddz = fz > 0 ? L.z0 + L.d - 1 : fz < 0 ? L.z0 : L.z0 + (L.d >> 1);
      const ax = cx + ddx + fx, az = cz + ddz + fz, lx = fz ? 1 : 0, lz = fx ? 1 : 0;
      add(ax - 2, az - 2, ax + 2, az + 2, y, (set) => { for (let t = -1; t <= 1; t++) set(ax + lx * t, y + 2, az + lz * t, t ? B.WOOL_WHITE : B.WOOL_RED); });
    }
  }
}
