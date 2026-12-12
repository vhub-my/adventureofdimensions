// The Deep Caves (zone 9): the cave massif outline, the precomputed cavern grid (floor / ceiling / water / flags),
// the cave hub sites, and the builders for everything inside the caves (CaveBuilders, mixed into World).
// Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { B } from './blocks.js';
import { CAVE_SHIFT, POST_NAMES, SITE_BY, TOWN_R, ZONES } from './layout.js';
import { column, hash2, lerp, smooth, sn2, vnoise } from './util.js';

// ---- caves (zone 9): a rock massif with a hollow interior described by a precomputed grid
// v5 geometry moved as one piece by CAVE_SHIFT (layout.js): DX / DZ are added to every x / z below
const [DX, DZ] = CAVE_SHIFT;
const CAVE = { x: 300 + DX, z: 300 + DZ, a: 112, b: 84 };
const caveE = (x, z) => { const ax = (x - CAVE.x) / CAVE.a, az = (z - CAVE.z) / CAVE.b; return Math.sqrt(ax * ax + az * az) + 0.07 * sn2(x / 38, z / 38, 91); };
const CGX = 168 + DX, CGZ = 200 + DZ, CGW = 280, CGD = 208;
const CF = new Uint8Array(CGW * CGD), CC = new Uint8Array(CGW * CGD), CWL = new Uint8Array(CGW * CGD), CK = new Uint8Array(CGW * CGD);
const CK_PATH = 1, CK_CLEAR = 2, CK_MOUTH = 4, CK_SIDE = 8, CK_TRENCH = 16, CK_LAMP = 32, CK_LINE = 64, CK_ROOM = 128;
// v6 phase 2 (docs/WORLD_V6.md 2.2): tunnels at least 11 wide (radius TUN_R0 + 0.4 wob, never under TUN_MIN), 8 blocks of
// headroom over the path and its sides, no decor within 5.5 blocks of the path line, a glow-moss line down the middle
// (CK_LINE) and lanterns hanging by the tunnel wall every 10 blocks (CK_LAMP cells). CK_ROOM marks room floors.
const TUN_R0 = 5.8, TUN_MIN = 5.4, SIDE_R = 5.5, HEAD_MIN = 8;

// rooms: [x, z, radius, floor y, clear (no decor) radius]
const CROOM = {
  camp: [356, 304, 31, 17, 29], hall: [290, 294, 31, 13, 20], lake: [296, 247, 21, 13, 0], grotto: [232, 318, 19, 15, 13],
  lairA: [246, 262, 14, 15, 10], lairB: [350, 252, 14, 16, 10], rift: [312, 347, 17, 15, 14], vault: [216, 282, 12, 16, 11],
};
for (const k in CROOM) { CROOM[k][0] += DX; CROOM[k][1] += DZ; }
const CTUN = [['mouth1', 'camp'], ['mouth2', 'grotto'], ['camp', 'hall'], ['hall', 'grotto'], ['lake', 'lairA'], ['lake', 'lairB'],
  ['camp', 'lairB'], ['hall', 'rift'], ['rift', 'camp'], ['grotto', 'vault'], ['vault', 'lairA']];
const CLAKE = [300 + DX, 243 + DZ, 14, 12]; // underground lake: x, z, radius, water level
ZONES[9].campSite = { x: CROOM.camp[0], z: CROOM.camp[1], h: 17, r: TOWN_R + 1, zone: 9 };
ZONES[9].altarSite = { x: CROOM.hall[0], z: CROOM.hall[1], h: 13, r: 18, zone: 9 };
ZONES[9].postSite = { x: CROOM.grotto[0], z: CROOM.grotto[1], h: 15, r: 12, zone: 9 };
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
      if (d < r[2] + wob) { isOpen = true; exact = r[3]; flag |= CK_ROOM; if (d < r[4]) flag |= CK_CLEAR; }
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
      const tr = Math.max(TUN_MIN, TUN_R0 + 0.4 * wob);
      if (d < tr) { isOpen = true; if (t.mouth && s < t.L - t.rb) flag |= CK_MOUTH; }
      if (d < 1.7) { flag |= CK_PATH; if (d < 0.7) flag |= CK_LINE; } else if (d < SIDE_R) flag |= CK_SIDE;
      if (d > tr - 1.6 && d < tr && s > t.ra + 3 && s < t.L - t.rb - 3 && s % 10 < 1.4 && ((px - t.ax) * t.uz - (pz - t.az) * t.ux > 0) === ((Math.floor(s / 10) & 1) === 0)) flag |= CK_LAMP; // left and right in turn
      const o = d + 1.5, w = 1 / (o * o * o); hs += w * hh; ws += w;
    }
    if (!isOpen || gx < 2 || gz < 2 || gx > CGW - 3 || gz > CGD - 3) continue;
    if (!(flag & CK_MOUTH) && caveE(x, z) > 0.93) continue;
    let f = exact >= 0 ? exact : hs / ws;
    const ld = Math.hypot(x - CLAKE[0], z - CLAKE[1]);
    if (ld < CLAKE[2]) { f -= 5.4 * smooth(1 - ld / CLAKE[2]); flag &= ~(CK_PATH | CK_SIDE); }
    if (flag & (CK_PATH | CK_ROOM)) flag &= ~CK_LAMP; // lanterns only at the walls of a tunnel, never in a crossing or a room
    if (flag & CK_ROOM) flag &= ~CK_LINE;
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
    CC[i] = CF[i] + Math.max(CK[i] & (CK_PATH | CK_SIDE) ? HEAD_MIN : 3, Math.min(15, Math.round(hh)));
    if (CF[i] < CLAKE[3] && Math.hypot(x - CLAKE[0], z - CLAKE[1]) < CLAKE[2] + 2) CWL[i] = CLAKE[3];
  }
}

// is a cave-mouth cell within r blocks (axes and diagonals)? Nothing grows there, so the way in stays clear.
function nearMouth(x, z, r) {
  const gx = x - CGX, gz = z - CGZ;
  if (gx < -r || gz < -r || gx >= CGW + r || gz >= CGD + r) return false;
  for (let j = -r; j <= r; j += r) for (let i = -r; i <= r; i += r) {
    const X = gx + i, Z = gz + j;
    if (X >= 0 && Z >= 0 && X < CGW && Z < CGD && (CK[X + Z * CGW] & CK_MOUTH)) return true;
  }
  return false;
}

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class CaveBuilders {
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
}

export { CAVE, CC, CF, CGD, CGW, CGX, CGZ, CK, CK_CLEAR, CK_LAMP, CK_LINE, CK_MOUTH, CK_PATH, CK_ROOM, CK_SIDE, CK_TRENCH, CWL, buildCaveGrid, caveE, nearMouth };
