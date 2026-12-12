// The walled city of Valley (zone 0): wall, gates, moat, keep, quarters, the grove, the PvP arena and the hero row.
// CityBuilders is mixed into World. Part of js/world.js (see docs/WORLD_V6.md, "Module map").
import { HEROES, HERO_ORDER } from '../data.js';
import { B } from './blocks.js';
import { ARENA_OUT, ARENA_R, CAMP_NAMES, C_ARENA, C_GATES, C_IN0, C_IN1, C_MOAT0, C_MOAT1, C_R, C_WALL0, C_WALL1, PORTAL_POS, cityHas, octD } from './layout.js';
import { buildLots, placeLots } from './city/lots.js';
import { blobTree, column, fill, hash2 } from './util.js';
import { buildFairground } from './fairground.js';

// ---------------------------------------------------------------- the walled city: column builders
// Two curtain walls share one builder (wallCol): the inner wall (the old v6 wall, unchanged: it rings the castle square,
// the old quarters and the Castle Ward) and the outer wall of the four-times-larger city (world version 7).
// a / b = the folded offsets (a >= b); towers: [a, b, radius, top above ground, cap height]
const W_IN = { w0: C_IN0, w1: C_IN1, g0: 62, len: 10, gh: 14, wt: 10, gtA: 67.5, gtTop: 17, stair0: 64, towers: [[68, 28.17, 5, 15, 13]] };
const W_OUT = { w0: C_WALL0, w1: C_WALL1, g0: C_WALL0 - 4, len: C_MOAT0 - C_WALL0 + 4, gh: 16, wt: 12, gtA: 134.5, gtTop: 20, stair0: C_WALL0 - 2,
  towers: [[134.5, 32.6, 4.6, 16, 12], [134.5, 55.7, 5.5, 18, 14], [114.8, 75.4, 4.6, 16, 12], [95.1, 95.1, 5.5, 18, 14]] };
// the fairground plaza outside the inner north gate (kept clear and flat for the castle fun fair): offsets from the centre
export const FAIR = { x0: -30, x1: 29, z0: -127, z1: -79 };
// points on the octagon of apothem r (octagon distance r), deg clockwise from north (offsets from the centre)
function octAt(r, deg) { const a = deg * Math.PI / 180, sx = Math.sin(a), sz = -Math.cos(a), k = r / octD(sx, sz); return [sx * k, sz * k]; }
const octVerts = (r) => Array.from({ length: 16 }, (_, i) => octAt(r, i * 22.5));
function octRing(r, step) {
  const v = octVerts(r), out = [];
  for (let i = 0; i < 16; i++) { const a = v[i], b = v[(i + 1) % 16], L = Math.hypot(b[0] - a[0], b[1] - a[1]); for (let t = step / 2; t < L; t += step) out.push([a[0] + (b[0] - a[0]) * t / L, a[1] + (b[1] - a[1]) * t / L]); }
  return out;
}
const inFair = (dx, dz) => dx >= FAIR.x0 && dx <= FAIR.x1 && dz >= FAIR.z0 && dz <= FAIR.z1;
// the street plan of the districts between the two walls (offsets from the centre): the inner ring street where the old
// moat was (od 70..79), four avenues (ap <= 4), the outer ring road (od 98..104), four diagonal lanes, the wall lane
// (od 124..132) and the fair plaza. Returns the ground block of a street cell, or 0.
export function streetAt(dx, dz) {
  const adx = dx < 0 ? -dx : dx, adz = dz < 0 ? -dz : dz, od = octD(dx, dz), ap = adx < adz ? adx : adz, dg = adx > adz ? adx - adz : adz - adx;
  if (od < C_IN1 || od >= C_WALL0) return 0;
  if (od < 79) return od < 71 || od >= 78 ? B.BRICK : B.COBBLE;
  if (inFair(dx, dz)) return dx === FAIR.x0 || dx === FAIR.x1 || dz === FAIR.z0 || dz === FAIR.z1 ? B.BRICK : (((dx >> 2) + (dz >> 2)) & 1) ? B.COBBLE : B.PATH;
  if (ap <= 4) return ap === 4 ? B.BRICK : B.COBBLE;
  if (od >= 98 && od < 104) return od < 99 || od >= 103 ? B.BRICK : B.COBBLE;
  if (dg <= 2 && od < 124) return dg < 1 ? B.COBBLE : B.PATH;
  if (od >= 124) return B.PATH;
  return 0;
}
// (dx, dz) = offset from the city centre, (X, Z) = world column, y = first air layer of the city (ground block y - 1)
function cityCol(set, dx, dz, X, Z, y) {
  const adx = dx < 0 ? -dx : dx, adz = dz < 0 ? -dz : dz, od = octD(dx, dz);
  if (od >= C_R) return;
  const G = y - 1;
  const ns = adz >= adx, p = ns ? dx : dz, al = ns ? adz : adx, ap = p < 0 ? -p : p;
  const a = adx > adz ? adx : adz, b = adx > adz ? adz : adx, sg = (ns ? dz < 0 : dx > 0) ? 1 : -1;
  // ---- paving: castle plaza, ring road, street curbs and the castle square
  if (od < C_IN0) {
    if (od < 25) set(X, G, Z, ap <= 1 || adx === adz ? B.MARBLE : Math.floor(od) % 6 === 0 ? B.BRICK : B.COBBLE);
    else if (od < 29) set(X, G, Z, od < 26 || od >= 28 ? B.BRICK : B.PATH);
    else if (ap === 3) set(X, G, Z, B.COBBLE);
    if (dx >= -17 && dx <= 17 && dz >= 29 && dz <= 46) set(X, G, Z, dx === -17 || dx === 17 || dz === 46 ? B.BRICK : ((Math.floor((dx + 18) / 3) + Math.floor(dz / 3)) & 1) ? B.COBBLE : B.PATH);
  } else if (od < C_WALL0) { // the districts: streets, and a few wild flowers on the lawns
    const id = streetAt(dx, dz);
    if (id) set(X, G, Z, id); else if (od >= 80 && hash2(X, Z, 163) < 0.012) set(X, y, Z, B.FLOWERS);
  }
  // ---- gatehouses, towers, curtain walls, wall stairs (inner wall, then the outer wall)
  if (od < 80) wallCol(set, X, Z, od, ap, al, p, sg, a, b, y, W_IN);
  else if (od >= 120) wallCol(set, X, Z, od, ap, al, p, sg, a, b, y, W_OUT);
  // ---- stone bridges over the moat in front of each outer gate
  if (ap <= 3 && al >= C_MOAT0) {
    const t = al - C_MOAT0, L = C_MOAT1 - C_MOAT0 - 1;
    set(X, G, Z, ap === 3 ? B.BRICK : B.COBBLE);
    if (t <= L) {
      set(X, G - 1, Z, B.BRICK);
      if (t <= 2 || t >= L - 2) for (let yy = 18; yy < G - 1; yy++) set(X, yy, Z, B.BRICK);
      else if (t === 3 || t === L - 3) set(X, G - 2, Z, B.BRICK);
      if (ap === 3) {
        if (t === 0 || t === L) { column(set, X, y, y + 1, Z, B.BRICK); set(X, y + 2, Z, B.LANTERN); }
        else { set(X, y, Z, B.BRICK); if ((t & 1) === 0) set(X, y + 1, Z, B.BRICK); }
      }
    }
  }
}
function wallCol(set, X, Z, od, ap, al, p, sg, a, b, y, W) {
  const G = y - 1, WT = G + W.wt;
  if (ap <= 6 && al >= W.g0 && al < W.g0 + W.len) gateCol(set, X, Z, ap, al - W.g0, y, W.len, W.gh);
  else {
    const gt = Math.hypot(ap - 9.5, al - W.gtA);
    let tw = null;
    if (gt < 4.6) tw = [gt, W.gtTop, 4.6];
    else for (const t of W.towers) { const d = Math.hypot(a - t[0], b - t[1]); if (d < t[2]) { tw = [d, t[3], t[2]]; break; } }
    if (tw) towerCol(set, X, Z, tw[0], od, y, G + tw[1], tw[2], W);
    else if (od >= W.w0 && od < W.w1) {
      for (let yy = y; yy < WT; yy++) set(X, yy, Z, yy === y ? B.COBBLE : hash2(X * 7 + yy, Z, 61) < 0.12 ? B.MOSSY : B.BRICK);
      set(X, WT, Z, B.COBBLE);
      const m = ((X + Z) % 16 + 16) % 16;
      if (od < W.w0 + 1 && m % 8 === 0) set(X, y + 3, Z, B.LANTERN); // sconces on the inner face
      if (od >= W.w1 - 1) { if (((X + Z) & 1) === 0) set(X, WT + 1, Z, B.BRICK); if (m === 4) set(X, y + 5, Z, B.LANTERN); }
    } else {
      const k = p * sg - 13; // one stair up to the wall walk per wall segment
      if (al >= W.stair0 && al < W.w0 && k >= 1 && k <= W.wt) { for (let yy = y; yy < G + k; yy++) set(X, yy, Z, B.BRICK); set(X, G + k, Z, B.COBBLE); }
    }
  }
  // ---- machicolations and slate cones on the wall towers (they overhang the tower walls by a block)
  if (od >= W.w0 - 8) {
    const gt = Math.hypot(ap - 9.5, al - W.gtA);
    if (gt < 5.8) towerCap(set, X, Z, gt, G + W.gtTop, 4.6, 12);
    else for (const t of W.towers) { const d = Math.hypot(a - t[0], b - t[1]); if (d < t[2] + 1.2) { towerCap(set, X, Z, d, G + t[3], t[2], t[4]); break; } }
  }
}
// gatehouse: a stone block over the road with an arched passage, a raised portcullis, banners and lanterns
// t = 0 .. len - 1 from the inner face to the outer face, gh = height of the top above the ground block
function gateCol(set, X, Z, ap, t, y, len, gh) {
  const G = y - 1, top = G + gh, face = t === 0 || t === len - 1, rim = ap === 6 || face;
  for (let yy = y; yy <= top; yy++) {
    let id = yy === y + 6 || yy === top ? B.MARBLE : B.BRICK;
    if (ap <= 2 && yy <= y + 5 && !(ap === 2 && yy === y + 5)) id = t === len - 1 && yy >= y + 4 ? B.FENCE : B.AIR;
    else if (face && ap === 4 && yy >= y + 7 && yy <= y + 12) id = yy === y + 7 ? B.WOOL_YELLOW : B.WOOL_RED;
    else if (face && ap === 0 && yy === y + 8) id = B.GOLD;
    else if (ap === 3 && (t === 2 || t === len - 3) && yy === y + 3) id = B.LANTERN;
    set(X, yy, Z, id);
  }
  if (ap <= 2) set(X, G, Z, B.COBBLE);
  // a steep hipped slate roof with a gilded finial; corbels and a marble eave under it
  const m = Math.min(6.5 - ap, t + 0.5, len - 0.5 - t), hgt = Math.floor(m * 2);
  if (rim && ((X + Z) & 1) === 0) set(X, top - 1, Z, B.BRICK);
  for (let yy = top + 1; yy <= top + hgt; yy++) set(X, yy, Z, B.SLATE);
  if (m < 1) set(X, top + 1, Z, B.MARBLE);
  if (ap === 0 && (t === (len >> 1) - 1 || t === len >> 1)) { set(X, top + hgt + 1, Z, B.GOLD); set(X, top + hgt + 2, Z, B.GOLD); }
}
// a hollow conical slate roof: base y0, base radius r0, height h; d = distance from the axis; fin = finial block
function cone(set, X, Z, d, y0, r0, h, fin) {
  for (let k = 0; k < h; k++) { const r = r0 * (1 - k / h); if (d < r && d > r - 1.8) set(X, y0 + k, Z, B.SLATE); }
  if (d < 0.75) { set(X, y0 + h, Z, fin || B.GOLD); set(X, y0 + h + 1, Z, B.GOLD); }
}
// wall tower cap: a corbelled parapet one block out from the tower wall, then a slate cone
function towerCap(set, X, Z, d, top, R, h) {
  if (d >= R) { if (((X + Z) & 1) === 0) set(X, top - 2, Z, B.BRICK); set(X, top - 1, Z, B.MARBLE); set(X, top, Z, B.MARBLE); }
  cone(set, X, Z, d, top + 1, R + 1.2, h);
}
// round tower: solid core up to the wall walk, a hollow room above it with doors onto the walk, then a roof
function towerCol(set, X, Z, d, od, y, top, R, W) {
  const G = y - 1, WT = G + W.wt;
  if (d < R - 1.1) {
    for (let yy = y; yy <= WT; yy++) set(X, yy, Z, B.BRICK);
    set(X, top, Z, B.COBBLE); if (d < 0.8) set(X, top - 1, Z, B.LANTERN);
  } else {
    for (let yy = y; yy <= top; yy++) set(X, yy, Z, yy === WT || yy === top ? B.MARBLE : hash2(X * 5 + yy, Z, 62) < 0.1 ? B.MOSSY : B.BRICK);
    if (od >= W.w0 && od < W.w1) for (let yy = WT + 1; yy <= WT + 3; yy++) set(X, yy, Z, B.AIR);
    else if (od > W.w1 && ((X * 3 + Z) & 3) === 0) set(X, WT + 2, Z, B.GLASS);
  }
}

// The castle keep: 33 x 33 with four round corner towers; four floors joined by one switchback stair well on the
// east side (lanes A and B take turns), a roof terrace and a tall glazed crown over the throne room.
//   ground (y): Great Hall      y+7: kitchen (SW), library (NW), barracks (E)
//   y+14: queen (NW), princess (SW, broken window), maid / sitting room (E)      y+21: Throne Room      y+27: roof
const K_LA = (i) => i === 11 || i === 12, K_LB = (i) => i === 14 || i === 15;
function keepCol(set, i, j, X, Z, y) {
  const ai = i < 0 ? -i : i, aj = j < 0 ? -j : j;
  const tr = Math.hypot(ai - 16, aj - 16), tIn = tr < 3.5, tRing = !tIn && tr < 4.6;
  const sq = ai <= 15 && aj <= 15, inner = sq || tIn;
  if (!(ai <= 16 && aj <= 16) && !tIn && !tRing) return;
  const R = y + 27, TT = R + 4, F = [y, y + 7, y + 14, y + 21];
  const run = i > 0 && j >= -2 && j <= 3; // the stair runs
  if (tRing && !sq) { // outer tower wall
    const win = ai === 16 || aj === 16 || ai === aj;
    for (let yy = y - 1; yy <= TT; yy++) {
      const f = (yy - y) % 7;
      set(X, yy, Z, win && yy > y && yy < R && (f === 2 || f === 3) ? B.GLASS : f === 6 || yy < y + 1 ? B.BRICK : B.MARBLE);
    }
    return;
  }
  if (!inner) { // the keep's outer wall
    const along = ai === 16 ? j : i, a6 = (along + 66) % 6, south = j === 16, west = i === -16;
    for (let yy = y - 1; yy <= R + 1; yy++) {
      const f = Math.min(3, Math.floor((yy - y) / 7)), o = yy - F[f];
      let id = yy <= y || o === 6 || yy === R ? B.BRICK : B.MARBLE;
      if (yy > y && yy < R) {
        if (a6 === 3 && o >= 1 && o <= (f === 3 ? 4 : 3) && !(south && f === 0 && ai <= 4)) id = B.GLASS;
        else if (a6 === 0 && o === 3 && !(south && f === 0)) id = B.LANTERN;
      }
      if (south && ai <= 2 && yy >= y && yy <= y + 4 && !(ai === 2 && yy === y + 4)) id = B.AIR; // great door
      if (south && ai === 0 && yy === y + 6) id = B.GOLD;
      if (west && f === 2 && j >= 7 && j <= 10) { // the princess's window, smashed from outside
        const k = j * 8 + o;
        if ([57, 58, 65, 66, 67, 73, 74, 75, 76, 83].includes(k)) id = B.AIR;
        else if (k === 59 || k === 82) id = B.GLASS;
      }
      set(X, yy, Z, id);
    }
    if (south && ai <= 1) set(X, y - 1, Z, B.WOOL_RED);
    if (((X + Z) & 1) === 0) set(X, R + 2, Z, B.MARBLE);
    return;
  }
  // ---- inside: floors (with the stair openings), partitions, pillars, stairs and the crown
  const crownIn = ai <= 6 && aj <= 6;
  for (let L = 0; L <= 4; L++) {
    const s = L < 4 ? F[L] - 1 : R;
    if (run && (L === 1 || L === 3) && K_LA(i)) continue;
    if (run && (L === 2 || L === 4) && K_LB(i)) continue;
    if (L === 4 && crownIn) continue;
    let id = B.BRICK;
    if (L === 0) id = ai <= 1 && j >= -11 ? B.WOOL_RED : ((((i + 64) >> 2) + ((j + 64) >> 2)) & 1) ? B.MARBLE : B.BRICK;
    else if (L === 1) id = i < 0 && j > 0 ? B.COBBLE : i < 0 && j < 0 ? (i >= -10 && i <= -4 && j >= -10 && j <= -4 ? B.WOOL_PURPLE : B.PLANKS) : B.DARKPLANK;
    else if (L === 2) id = i >= -10 && i <= -4 && j >= -8 && j <= -3 ? B.WOOL_PURPLE : i >= -10 && i <= -4 && j >= 4 && j <= 10 ? B.WOOL_YELLOW : B.PLANKS;
    else if (L === 3) id = ai <= 1 && j >= -10 ? B.WOOL_RED : ai === 4 && (j === -9 || j === 0 || j === 9) ? B.GLOW : B.MARBLE;
    set(X, s, Z, id);
  }
  if (tRing) { // tower wall above the roof, with a door from the roof terrace
    for (let yy = R + 1; yy <= TT; yy++) set(X, yy, Z, Math.abs(ai - aj) <= 1 && yy <= R + 3 ? B.AIR : B.MARBLE);
    return;
  }
  // partitions on the two middle floors
  for (const L of [1, 2]) {
    const Y = F[L];
    const wall = (i === 0 && aj <= 15) || (j === 0 && i < 0);
    if (!wall) continue;
    const door = i === 0 ? (aj === 7 || aj === 8) : (i === -7 || i === -8);
    for (let yy = Y; yy <= Y + 5; yy++) if (!(door && yy <= Y + 2)) set(X, yy, Z, i === 0 && j === 0 ? B.LOG : B.DARKPLANK);
  }
  // pillars: great hall and throne room
  if (ai === 6 && (j === -10 || j === -4 || j === 2 || j === 8)) for (let yy = y; yy <= y + 5; yy++) set(X, yy, Z, yy === y || yy === y + 5 ? B.BRICK : B.MARBLE);
  if (ai === 9 && (j === -8 || j === -2 || j === 4 || j === 10)) for (let yy = F[3]; yy <= F[3] + 5; yy++) set(X, yy, Z, yy === F[3] + 5 ? B.GOLD : B.MARBLE);
  // the stair well: separator wall with lanterns, then the four flights
  if (run) {
    if (i === 13) for (let yy = y; yy <= R + 1; yy++) set(X, yy, Z, j === 0 && (yy - y) % 7 === 3 ? B.LANTERN : B.BRICK);
    const flight = (y0, top) => { for (let yy = y0; yy < top; yy++) set(X, yy, Z, B.BRICK); set(X, top, Z, B.DARKPLANK); };
    if (K_LA(i)) { flight(y, y - 1 + (4 - j)); flight(F[2], F[2] - 1 + (4 - j)); }
    if (K_LB(i)) { flight(F[1], F[1] - 1 + (j + 3)); flight(F[3], F[3] - 1 + (j + 3)); }
  }
  // the crown over the throne room: glazed walls and a ceiling slab (the slate spire above is keepRoofCol's)
  if (ai <= 7 && aj <= 7) {
    if (ai === 7 || aj === 7) {
      const along = ai === 7 ? j : i;
      for (let yy = R; yy <= R + 5; yy++) set(X, yy, Z, yy >= R + 2 && yy <= R + 4 && ai !== aj && (along & 1) === 0 ? B.GLASS : B.MARBLE);
    }
    set(X, R + 6, Z, B.BRICK);
  }
}
// the keep's roofs: tall slate cones on the corner towers (machicolations under them), an octagonal slate spire with
// dormers over the throne-room crown, corbelled bartizans with little cones on the walls, and tall chimneys
const K_TURRETS = [[-8, -16], [8, -16], [-8, 16], [8, 16], [-16, -7], [-16, 7], [16, -9], [16, 9]];
const K_CHIMNEYS = [[-11, -13], [-10, -13], [10, -13], [11, -13], [-11, 13], [-10, 13]];
function keepRoofCol(set, i, j, X, Z, y) {
  const ai = i < 0 ? -i : i, aj = j < 0 ? -j : j, R = y + 27, TT = R + 4;
  const tr = Math.hypot(ai - 16, aj - 16);
  if (tr < 5.8) {
    if (tr >= 4.6 && !(ai <= 15 && aj <= 15)) { if (((X + Z) & 1) === 0) set(X, TT - 2, Z, B.BRICK); set(X, TT - 1, Z, B.MARBLE); set(X, TT, Z, B.MARBLE); }
    cone(set, X, Z, tr, TT + 1, 5.8, 17, i < 0 && j < 0 ? B.CRYS_PURPLE : B.GOLD); // the north-west one is the mage's tower
    return;
  }
  const oc = Math.max(ai, aj, (ai + aj) * Math.SQRT1_2);
  if (oc < 9.4) {
    if (oc >= 7.5) { if (((X + Z) & 1) === 0) set(X, R + 5, Z, B.BRICK); set(X, R + 6, Z, B.MARBLE); }
    const H = 17;
    for (let k = 0; k < H; k++) {
      const r = 9.4 * (1 - k / H);
      if (oc < r && oc > r - 1.8) set(X, R + 7 + k, Z, k >= 2 && k <= 3 && (ai <= 1 || aj <= 1) && ai !== aj ? B.GLASS : B.SLATE);
    }
    if (ai === 0 && aj === 0) { set(X, R + 7 + H, Z, B.GOLD); set(X, R + 8 + H, Z, B.GOLD); }
    return;
  }
  for (const [ti, tj] of K_TURRETS) {
    const d = Math.hypot(i - ti, j - tj);
    if (d >= 3) continue;
    if (d < 2.1) for (let yy = R - 1; yy <= R + 4; yy++) set(X, yy, Z, yy === R + 4 ? B.MARBLE : (yy === R + 2 && ((X + Z) & 1) === 0) ? B.GLASS : B.MARBLE);
    if (d < 1.5) set(X, R - 2, Z, B.BRICK);
    if (d < 0.8) set(X, R - 3, Z, B.BRICK);
    cone(set, X, Z, d, R + 5, 3, 8);
    return;
  }
  for (const [ci, cj] of K_CHIMNEYS) if (i === ci && j === cj) { for (let yy = R + 1; yy <= R + 8; yy++) set(X, yy, Z, B.BRICK); set(X, R + 9, Z, B.COBBLE); }
}
// furniture and lights of the keep, as a flat [x, y, z, id, ...] list (absolute coordinates)
function keepDecor(cx, cz, y) {
  const D = [], R = y + 27, F = [y, y + 7, y + 14, y + 21];
  const d = (i, yy, j, id) => D.push(cx + i, yy, cz + j, id);
  const col = (i, y0, y1, j, id) => { for (let yy = y0; yy <= y1; yy++) d(i, yy, j, id); };
  const row = (i0, i1, yy, j0, j1, id) => { for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) d(i, yy, j, id); };
  // entrance: lamp posts, banners and the castle crest above the great door
  for (const s of [-1, 1]) { col(5 * s, y, y + 2, 17, B.BRICK); d(5 * s, y + 3, 17, B.LANTERN); col(3 * s, y + 6, y + 9, 17, B.WOOL_BLUE); d(3 * s, y + 5, 17, B.WOOL_YELLOW); }
  // ---- Great Hall
  let Y = F[0];
  for (const i of [-11, -3, 3]) for (const j of [-11, -4, 3, 10]) d(i, Y + 5, j, B.LANTERN);
  d(8, Y + 5, -11, B.LANTERN); d(8, Y + 5, 10, B.LANTERN);
  row(-4, 4, Y, -11, -11, B.DARKPLANK); // the captain's table
  row(-2, 2, Y, -15, -15, B.BRICK); row(-1, 1, Y, -15, -15, B.MAGMA); d(-2, Y + 1, -15, B.BRICK); d(2, Y + 1, -15, B.BRICK);
  row(-2, 2, Y + 2, -15, -15, B.BRICK); for (let yy = Y + 3; yy <= Y + 5; yy++) row(-1, 1, yy, -15, -15, B.BRICK);
  for (const s of [-1, 1]) {
    row(3 * s, 3 * s, Y, -6, 8, B.PLANKS); // feast tables
    for (const i of [5, 9]) { col(i * s, Y + 2, Y + 5, -15, B.WOOL_RED); d(i * s, Y + 1, -15, B.WOOL_YELLOW); }
  }
  d(-14, Y, -14, B.CRATE); d(-13, Y, -14, B.CRATE); d(-14, Y + 1, -14, B.CRATE); d(14, Y, 14, B.BARREL); d(13, Y, 14, B.BARREL);
  for (const j of [-8, -2, 4]) { d(-15, Y, j, B.FENCE); d(-15, Y + 1, j, B.ANVIL); }
  // ---- floor 1: barracks (east), library (north-west), kitchen (south-west)
  Y = F[1];
  for (const i of [2, 4, 6, 8, 10, 12]) { d(i, Y, -15, B.BED); d(i, Y, -14, B.WOOL_BLUE); d(i, Y, 15, B.BED); d(i, Y, 14, B.WOOL_BLUE); }
  d(14, Y, 9, B.ANVIL); d(14, Y, 10, B.CRATE); d(14, Y, 11, B.BARREL); d(14, Y + 1, 10, B.CRATE); row(4, 6, Y, 0, 0, B.PLANKS);
  for (const [i, j] of [[5, -10], [5, 0], [5, 10], [12, -10], [12, 11]]) d(i, Y + 5, j, B.LANTERN);
  for (let k = -11; k <= -2; k++) if (k !== -3 && k !== -9) { col(k, Y, Y + 2, -15, B.BOOKSHELF); col(-15, Y, Y + 2, k, B.BOOKSHELF); }
  for (let j = -9; j <= -5; j++) col(-12, Y, Y + 2, j, B.BOOKSHELF);
  d(-6, Y, -12, B.DARKPLANK); d(-5, Y, -12, B.DARKPLANK); d(-8, Y, -8, B.DARKPLANK); d(-8, Y + 1, -8, B.CRYS_PURPLE);
  d(-16, Y, -16, B.DARKPLANK); d(-16, Y + 1, -16, B.CRYS_CYAN); d(-17, Y + 3, -17, B.GLOW);
  for (const [i, j] of [[-8, -4], [-4, -11], [-12, -2], [-8, -8]]) d(i, Y + 5, j, B.LANTERN);
  row(-15, -15, Y, 5, 9, B.BRICK); row(-15, -15, Y, 6, 8, B.MAGMA); d(-15, Y + 1, 5, B.BRICK); d(-15, Y + 1, 9, B.BRICK);
  row(-15, -15, Y + 2, 5, 9, B.BRICK); for (let yy = Y + 3; yy <= Y + 5; yy++) row(-15, -15, yy, 6, 8, B.BRICK);
  row(-12, -4, Y, 15, 15, B.PLANKS); d(-13, Y, 15, B.BARREL); d(-3, Y, 15, B.BARREL); d(-3, Y + 1, 15, B.BARREL);
  row(-12, -10, Y, 3, 5, B.COBBLE); d(-11, Y, 4, B.WATER);
  row(-6, -4, Y, 9, 10, B.PLANKS); d(-2, Y, 13, B.HAY); d(-2, Y, 14, B.HAY); d(-2, Y + 1, 14, B.HAY); d(-16, Y, 16, B.CRATE); d(-17, Y, 16, B.BARREL);
  for (const [i, j] of [[-11, 4], [-5, 12], [-12, 12], [-4, 4]]) d(i, Y + 5, j, B.LANTERN);
  // ---- floor 2: queen's chamber (north-west), princess's bedroom (south-west), sitting room and maid (east)
  Y = F[2];
  d(-12, Y, -13, B.BED); d(-11, Y, -13, B.BED); d(-12, Y, -12, B.WOOL_PURPLE); d(-11, Y, -12, B.WOOL_PURPLE);
  for (const [i, j] of [[-13, -14], [-10, -14], [-13, -11], [-10, -11]]) col(i, Y, Y + 2, j, B.DARKPLANK);
  row(-13, -10, Y + 3, -14, -11, B.WOOL_PURPLE);
  col(-15, Y, Y + 2, -6, B.DARKPLANK); col(-15, Y, Y + 2, -5, B.DARKPLANK); d(-4, Y, -14, B.PLANKS); col(-4, Y + 1, Y + 2, -15, B.GLASS);
  d(-2, Y, -2, B.BARREL); d(-2, Y + 1, -2, B.LEAVES);
  for (const [i, j] of [[-8, -8], [-4, -4], [-12, -4], [-4, -11]]) d(i, Y + 5, j, B.LANTERN);
  d(-13, Y, 13, B.BED); d(-12, Y, 13, B.BED); d(-13, Y, 12, B.WOOL_YELLOW); d(-12, Y, 12, B.WOOL_YELLOW);
  for (const [i, j] of [[-14, 11], [-11, 11], [-14, 14], [-11, 14]]) col(i, Y, Y + 2, j, B.WHITELOG);
  row(-14, -11, Y + 3, 11, 14, B.WOOL_RED);
  d(-4, Y, 14, B.CRATE); d(-2, Y, 2, B.FLOWERS); d(-4, Y, 9, B.DARKPLANK); d(-4, Y + 1, 9, B.CRYS_PINK); d(-13, Y, 6, B.CRATE);
  for (const [i, j] of [[-8, 8], [-4, 4], [-12, 5]]) d(i, Y + 5, j, B.LANTERN);
  row(2, 5, Y, -15, -15, B.WOOL_BLUE); row(3, 4, Y, -12, -12, B.PLANKS); d(9, Y, -15, B.BARREL); d(9, Y + 1, -15, B.LEAVES);
  d(2, Y, 15, B.BED); d(2, Y, 14, B.WOOL_WHITE); d(4, Y, 15, B.WOOL_WHITE); d(5, Y, 15, B.WOOL_WHITE); d(6, Y, 15, B.BARREL);
  col(8, Y, Y + 2, 15, B.DARKPLANK); col(9, Y, Y + 2, 15, B.DARKPLANK);
  for (const [i, j] of [[5, -8], [5, 8], [12, -11], [12, 11]]) d(i, Y + 5, j, B.LANTERN);
  // ---- floor 3: the Throne Room
  Y = F[3];
  for (let i = -5; i <= 5; i++) for (let j = -15; j <= -11; j++) {
    const ai = Math.abs(i);
    d(i, Y, j, ai <= 1 ? B.WOOL_RED : ai === 5 || j === -11 ? B.GOLD : B.MARBLE);
    if (ai <= 3 && j <= -13) d(i, Y + 1, j, ai <= 1 ? B.WOOL_RED : ai === 3 || j === -13 ? B.GOLD : B.MARBLE);
  }
  d(0, Y + 2, -14, B.GOLD); col(0, Y + 2, Y + 4, -15, B.GOLD); d(-1, Y + 2, -14, B.GOLD); d(1, Y + 2, -14, B.GOLD); d(0, Y + 5, -15, B.CRYS_CYAN);
  for (const s of [-1, 1]) { col(4 * s, Y + 3, Y + 5, -15, B.WOOL_BLUE); d(4 * s, Y + 2, -15, B.WOOL_YELLOW); col(8 * s, Y + 1, Y + 5, -15, B.WOOL_RED); d(8 * s, Y, -15, B.WOOL_YELLOW); }
  for (const i of [-3, 3]) for (const j of [-3, 3]) d(i, R + 5, j, B.LANTERN);
  for (const [i, j] of [[-11, -12], [11, -12], [-11, 10], [11, 10], [-11, 0]]) d(i, Y + 5, j, B.LANTERN);
  // ---- rails around the stair openings, lanterns on the roof terrace
  for (let j = -2; j <= 3; j++) { d(10, F[1], j, B.FENCE); d(10, F[3], j, B.FENCE); }
  for (const i of [11, 12]) { d(i, F[1], 4, B.FENCE); d(i, F[3], 4, B.FENCE); }
  for (const i of [14, 15]) { d(i, F[2], -3, B.FENCE); d(i, R + 1, -3, B.FENCE); }
  for (const [i, j] of [[-12, -12], [12, -12], [-12, 12], [10, 12]]) d(i, R + 1, j, B.LANTERN);
  return D;
}

// ---------------------------------------------------------------- World methods
// Installed on World.prototype by js/world.js: inside them `this` is the World (this.colCache, this.npcSpots, ...).
export class CityBuilders {
  // ---- the walled city (replaces the old open village; every village feature lives on inside the walls)
  buildCity(s, y, add) {
    const cx = s.x, cz = s.z;
    const spot = (k, x, z, yy = y) => { this.npcSpots[k] = [cx + x + 0.5, yy, cz + z + 0.5]; };
    const at = (x, z, yy = y) => [cx + x + 0.5, yy, cz + z + 0.5];
    this.villageR = C_R;
    // ground, curtain wall, towers, gatehouses, bridges and wall stairs: one column at a time over the whole city
    add(cx - C_R, cz - C_R, cx + C_R, cz + C_R, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) cityCol(set, x - cx, z - cz, x, z, y);
    });
    // the castle keep
    const deco = keepDecor(cx, cz, y);
    add(cx - 21, cz - 21, cx + 21, cz + 21, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) keepCol(set, x - cx, z - cz, x, z, y);
      for (let k = 0; k < deco.length; k += 4) set(deco[k], deco[k + 1], deco[k + 2], deco[k + 3]);
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) keepRoofCol(set, x - cx, z - cz, x, z, y);
    });
    // paths from doors to the streets
    const paths = [[-10, -36, -3, -34], [-7, -51, -3, -51], [3, -49, 6, -49], [-26, -6, -26, -3], [-45, -4, -43, -3], [-56, 3, -56, 5],
      [50, -7, 50, -3], [41, -25, 43, -3], [42, 3, 42, 12],
      [-37, 39, -18, 39], [16, 39, 17, 40], [-35, -17, -34, -4], [3, -31, 8, -29]];
    for (const p of paths) add(cx + p[0], cz + p[1], cx + p[2], cz + p[3], y, (set, x0, z0, x1, z1) => fill(set, x0, y - 1, z0, x1, y - 1, z1, B.PATH));
    // castle square south of the keep: fountain, market stalls, waystone, bounty board, treasure chest
    const fz = cz + 37;
    add(cx - 3, fz - 3, cx + 3, fz + 3, y, (set) => { // the three-tier fountain of the Fountain Plaza (same footprint as before)
      for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
        const e = Math.max(Math.abs(i), Math.abs(j)), m = Math.abs(i) + Math.abs(j);
        if (m > 5) continue;
        set(cx + i, y - 1, fz + j, B.MARBLE);
        set(cx + i, y, fz + j, e === 3 || m === 5 ? B.MARBLE : B.WATER);
      }
      column(set, cx, y, y + 3, fz, B.MARBLE);
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { set(cx + i, y + 1, fz + j, B.MARBLE); set(cx + i, y + 2, fz + j, B.WATER); }
      for (const [i, j] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) set(cx + i, y + 1, fz + j, B.WATER);
      set(cx, y + 4, fz, B.WATER); set(cx, y + 5, fz, B.CRYS_CYAN);
    });
    this.stall(add, cx + 12, cz + 31, y, 'w', B.WOOL_RED);
    this.stall(add, cx + 12, cz + 37, y, 'w', B.WOOL_BLUE);
    this.stall(add, cx + 12, cz + 43, y, 'w', B.WOOL_YELLOW);
    add(cx - 9, cz + 43, cx - 9, cz + 43, y, (set) => set(cx - 9, y, cz + 43, B.CHEST));
    this.chest(cx - 9, y, cz + 43, 0);
    this.board(add, cx - 14, cz + 38, y, 'z', 0);
    this.waystone(add, cx - 10, cz + 32, y, 0, 'village', CAMP_NAMES[0]);
    // Rift Gate court (north-east, unchanged spot)
    const [px, pz] = PORTAL_POS;
    add(px - 7, pz - 4, px + 7, pz + 4, y, (set) => {
      for (let i = -7; i <= 7; i++) for (let j = -4; j <= 4; j++) set(px + i, y - 1, pz + j, Math.abs(i) === 7 || Math.abs(j) === 4 || (i + j) % 3 === 0 ? B.OBSIDIAN : B.BRICK);
      for (let i = -3; i <= 3; i++) for (let k = 0; k <= 7; k++) set(px + i, y + k, pz, Math.abs(i) === 3 || k === 7 ? B.OBSIDIAN : B.PORTAL);
      set(px - 3, y + 8, pz, B.CRYS_PURPLE); set(px + 3, y + 8, pz, B.CRYS_PURPLE); set(px, y + 8, pz, B.CRYS_PURPLE);
      for (const [i, j] of [[-7, -4], [7, -4], [-7, 4], [7, 4]]) { column(set, px + i, y, y + 1, pz + j, B.OBSIDIAN); set(px + i, y + 2, pz + j, B.CRYS_PURPLE); }
    });
    this.portal = { x: px + 0.5, y, z: pz + 0.5 };
    // houses along the streets
    const H = (x, z, w, d, o) => this.house(add, cx + x, cz + z, w, d, y, o);
    H(7, -52, 8, 7, { door: 'w', roof: B.HAY, wall: B.COBBLE });
    H(-15, -54, 8, 7, { door: 'e', roof: B.ROOF, chimney: [1, 1] });
    H(-30, -13, 8, 7, { door: 's', roof: B.SPRUCE });
    H(-60, 6, 8, 7, { door: 'n', roof: B.ROOF });
    H(46, -14, 8, 7, { door: 's', roof: B.SPRUCE, chimney: [1, 1] });
    { // elder hall (north-west quarter)
      const ox = cx - 5, oz = cz - 9;
      this.house(add, ox - 17, oz - 31, 12, 11, y, { door: 'e', h: 6, wall: B.BRICK, roof: B.SPRUCE, floor: B.DARKPLANK, chimney: [2, 2], inside: (set) => {
        fill(set, ox - 14, y, oz - 27, ox - 12, y, oz - 25, B.DARKPLANK); set(ox - 13, y + 1, oz - 26, B.LANTERN);
        for (let j = -29; j <= -23; j += 2) { set(ox - 16, y, oz + j, B.CRATE); set(ox - 16, y + 1, oz + j, B.CRATE); }
        set(ox - 16, y, oz - 22, B.BED); set(ox - 15, y, oz - 22, B.WOOL_BLUE); set(ox - 11, y + 5, oz - 26, B.LANTERN);
      } });
      add(ox - 5, oz - 29, ox - 5, oz - 23, y, (set) => { for (const j of [-28, -24]) { set(ox - 5, y + 3, oz + j, B.WOOL_BLUE); set(ox - 5, y + 4, oz + j, B.WOOL_BLUE); } });
    }
    { // general store (south-west quarter)
      const bx = cx - 42, bz = cz + 40;
      this.house(add, bx, bz, 10, 8, y, { door: 'n', roof: B.HAY, inside: (set) => {
        for (let i = 1; i <= 8; i++) if (i !== 4 && i !== 5) { set(bx + i, y, bz + 6, i % 2 ? B.BARREL : B.CRATE); if (i % 3 === 0) set(bx + i, y + 1, bz + 6, B.CRATE); }
        fill(set, bx + 2, y, bz + 3, bx + 7, y, bz + 3, B.PLANKS); set(bx + 5, y + 3, bz + 4, B.LANTERN);
      } });
      add(bx + 2, bz - 1, bx + 8, bz - 1, y, (set) => {
        for (let i = 3; i <= 7; i++) set(bx + i, y + 3, bz - 1, i % 2 ? B.WOOL_GREEN : B.WOOL_WHITE);
        set(bx + 2, y, bz - 1, B.CRATE); set(bx + 3, y, bz - 1, B.CRATE); set(bx + 2, y + 1, bz - 1, B.CRATE); set(bx + 8, y, bz - 1, B.BARREL);
      });
    }
    { // inn (south-east, its door opens onto the square)
      const ox = cx + 13, oz = cz + 18;
      this.house(add, ox + 5, oz + 16, 13, 11, y, { door: 'w', door2: true, h: 5, roof: B.ROOF, chimney: [6, 1], inside: (set) => {
        for (const j of [18, 20, 22, 24]) { set(ox + 16, y, oz + j, B.BED); set(ox + 15, y, oz + j, B.WOOL_RED); }
        fill(set, ox + 8, y, oz + 24, ox + 10, y, oz + 24, B.PLANKS); set(ox + 7, y, oz + 25, B.BARREL); set(ox + 8, y, oz + 25, B.BARREL);
        set(ox + 11, y, oz + 17, B.MAGMA); set(ox + 10, y, oz + 17, B.BRICK); set(ox + 12, y, oz + 17, B.BRICK); set(ox + 11, y + 1, oz + 17, B.BRICK);
        set(ox + 8, y, oz + 19, B.PLANKS); set(ox + 8, y, oz + 20, B.PLANKS);
        set(ox + 9, y + 4, oz + 21, B.LANTERN); set(ox + 13, y + 4, oz + 21, B.LANTERN);
      } });
      add(ox + 4, oz + 18, ox + 4, oz + 23, y, (set) => {
        for (let j = 18; j <= 23; j++) set(ox + 4, y + 3, oz + j, j % 2 ? B.WOOL_YELLOW : B.WOOL_RED);
        set(ox + 4, y, oz + 19, B.STASH);
      });
      this.stashAt(ox + 4, y, oz + 19, 0);
      this.restSpots.push({ x: ox + 14.5, y, z: oz + 20.5, zone: 0 });
      spot('inn', 3 + 13, 24 + 18);
    }
    { // smithy: an open-fronted forge north of the east street (the old forge, mirrored to face the street)
      const ox = cx + 15, M = (j) => cz - j;
      add(ox + 12, M(13), ox + 24, M(4), y, (set) => {
        for (let i = 13; i <= 23; i++) for (let j = 5; j <= 12; j++) {
          set(ox + i, y - 1, M(j), B.COBBLE);
          const wall = i === 13 || i === 23 || j === 12;
          for (let k = 0; k < 4; k++) set(ox + i, y + k, M(j), wall ? B.BRICK : B.AIR);
        }
        fill(set, ox + 12, y + 4, M(13), ox + 24, y + 4, M(4), B.BASALT);
        for (const i of [13, 23]) column(set, ox + i, y, y + 3, M(5), B.LOG);
        set(ox + 21, y, M(10), B.MAGMA); set(ox + 21, y, M(11), B.MAGMA); set(ox + 20, y, M(11), B.BRICK); set(ox + 22, y, M(11), B.BRICK);
        column(set, ox + 21, y + 1, y + 7, M(11), B.BRICK);
        set(ox + 17, y, M(8), B.ANVIL); set(ox + 15, y, M(10), B.BARREL); set(ox + 14, y, M(11), B.CRATE); set(ox + 15, y, M(11), B.CRATE);
        set(ox + 18, y + 3, M(8), B.LANTERN);
      });
      spot('smith', 18 + 15, -3);
      spot('wingwright', 18 + 15 + 8, -3); // Aeris the Wingwright, just east of the smithy
    }
    { // stable with paddock (east quarter, south of the street)
      const ox = cx + 4, oz = cz + 6;
      add(ox + 29, oz + 6, ox + 47, oz + 27, y, (set) => {
        for (let i = 30; i <= 46; i++) {
          for (let k = 0; k < 3; k++) set(ox + i, y + k, oz + 16, B.PLANKS);
          if (i % 4 === 2) { for (let j = 10; j <= 15; j++) set(ox + i, y, oz + j, B.FENCE); column(set, ox + i, y, y + 2, oz + 10, B.LOG); }
          set(ox + i, y, oz + 27, i === 38 ? B.AIR : B.FENCE);
        }
        for (let j = 8; j <= 16; j++) for (let k = 0; k < 3; k++) { set(ox + 30, y + k, oz + j, B.PLANKS); set(ox + 46, y + k, oz + j, B.PLANKS); }
        for (const i of [30, 38, 46]) column(set, ox + i, y, y + 2, oz + 7, B.LOG);
        fill(set, ox + 29, y + 3, oz + 6, ox + 47, y + 3, oz + 17, B.HAY);
        for (let j = 17; j <= 27; j++) { set(ox + 30, y, oz + j, B.FENCE); set(ox + 46, y, oz + j, B.FENCE); }
        set(ox + 31, y, oz + 15, B.HAY); set(ox + 32, y, oz + 15, B.HAY); set(ox + 31, y + 1, oz + 15, B.HAY); set(ox + 44, y, oz + 9, B.BARREL);
        set(ox + 43, y, oz + 15, B.HAY); set(ox + 36, y + 2, oz + 15, B.LANTERN);
      });
      spot('stable', 38 + 4, 4 + 6);
    }
    { // training yard (north-east quarter)
      const ox = cx + 4, oz = cz - 20;
      add(ox + 26, oz - 22, ox + 44, oz - 6, y, (set) => {
        for (let i = 26; i <= 44; i++) { set(ox + i, y, oz - 22, B.FENCE); if (i < 37 || i > 39) set(ox + i, y, oz - 6, B.FENCE); }
        for (let j = -22; j <= -6; j++) { set(ox + 26, y, oz + j, B.FENCE); set(ox + 44, y, oz + j, B.FENCE); }
        for (const [i, j] of [[26, -22], [44, -22], [26, -6], [44, -6], [36, -6], [40, -6]]) column(set, ox + i, y, y + 1, oz + j, B.LOG);
        for (const [i, j] of [[30, -17], [35, -18], [40, -17]]) { set(ox + i, y, oz + j, B.FENCE); set(ox + i, y + 1, oz + j, B.DUMMY); }
        for (const i of [31, 39]) { set(ox + i, y, oz - 21, B.HAY); set(ox + i, y + 1, oz - 21, B.DUMMY); set(ox + i + 1, y, oz - 21, B.HAY); }
        set(ox + 43, y, oz - 12, B.CRATE); set(ox + 43, y, oz - 13, B.BARREL); set(ox + 43, y + 1, oz - 12, B.CRATE); set(ox + 27, y, oz - 9, B.ANVIL);
      });
      spot('trainer', 38 + 4, -9 - 20);
    }
    // farm: fenced field, 8 soil plots, irrigation, scarecrow. West quarter, between the Companion Grove and the west road;
    // laid out in the old field coordinates (i, j) and mapped with X = i - 6, Z = 9 - j (so its gate faces the road)
    const plotX = [-44, -41, -35, -32], plotZ = [19, 29], FX = (i) => cx + i - 6, FZ = (j) => cz + 9 - j;
    add(FX(-46), FZ(34), FX(-30), FZ(14), y, (set0) => {
      const set = (i, yy, j, id) => set0(FX(i), yy, FZ(j), id);
      for (let i = -46; i <= -30; i++) for (let j = 14; j <= 34; j++) {
        const e = i === -46 || i === -30 || j === 14 || j === 34;
        if (e) { if (!(j === 14 && i >= -39 && i <= -37)) set(i, y, j, (i === -46 || i === -30) && (j === 14 || j === 34) ? B.LOG : B.FENCE); continue; }
        for (let k = 0; k < 4; k++) set(i, y + k, j, B.AIR);
        if (j === 24) { set(i, y - 1, j, i >= -39 && i <= -37 ? B.PLANKS : B.WATER); continue; }
        set(i, y - 1, j, i >= -39 && i <= -37 ? B.PATH : B.DIRT);
      }
      for (const i of plotX) for (const j of plotZ) set(i, y - 1, j, B.SOIL);
      set(-44, y, 32, B.FENCE); set(-44, y + 1, 32, B.HAY); set(-44, y + 2, 32, B.MUSHROOM); set(-45, y + 1, 32, B.WOOL_RED); set(-43, y + 1, 32, B.WOOL_RED);
      set(-31, y, 32, B.HAY); set(-32, y, 32, B.HAY); set(-31, y, 33, B.HAY); set(-31, y + 1, 32, B.HAY);
      for (const i of [-40, -36]) column((x, yy, z, id) => set0(x, yy, z, id), FX(i), y, y + 1, FZ(14), B.LOG);
    });
    for (const j of plotZ) for (const i of plotX) this.farmPlots.push({ x: FX(i) + 0.5, y, z: FZ(j) + 0.5 });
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
    // well (now the water trough of the Companion Grove)
    add(cx - 39, cz - 31, cx - 37, cz - 29, y, (set) => {
      for (let i = -39; i <= -37; i++) for (let j = -31; j <= -29; j++) { const c = i === -38 && j === -30; set(cx + i, y, cz + j, c ? B.WATER : B.COBBLE); if (c) set(cx + i, y - 1, cz + j, B.WATER); set(cx + i, y + 3, cz + j, B.ROOF); }
      column(set, cx - 39, y + 1, y + 2, cz - 31, B.LOG); column(set, cx - 37, y + 1, y + 2, cz - 29, B.LOG);
    });
    this.buildGrove(cx, cz, y, add);
    const hall = this.buildHeroesHall(cx, cz, y, add);
    const arena = this.buildPvpArena(cx, cz, y, add);
    const D = this.buildDistricts(cx, cz, y, add);
    // street lamps and trees
    for (const [lx, lz] of [[22, -10], [10, -22], [-10, -22], [-22, -10], [-22, 10], [-10, 22], [10, 22], [22, 10],
      [3, -32], [-3, -44], [3, -58], [-3, 50], [3, 60], [32, 3], [44, -3], [56, 3], [-32, -3], [-44, 3], [-56, -3], [16, 29], [-16, 29], [16, 46], [-16, 46]]) this.lamp(add, cx + lx, cz + lz, y);
    for (const [tx, tz, th] of [[24, -50, 5], [20, -60, 6], [56, -24, 5], [-56, 30, 5], [-58, -26, 6], [-24, -54, 5], [-44, -42, 5], [34, 46, 5], [-6, -60, 5]]) {
      add(cx + tx - 3, cz + tz - 3, cx + tx + 3, cz + tz + 3, y, (set) => blobTree(set, cx + tx, y, cz + tz, B.LOG, (tx + tz) % 3 === 0 ? B.LEAVES_GOLD : B.LEAVES, th, 2));
    }
    buildFairground(this, cx, cz, y, add, D.fair); // the Castle Fair on the fair plaza north of the inner gate (js/world/fairground.js)
    // townsfolk, guards and the royal household
    spot('elder', -9, -33); spot('merchant0', 12, 37);
    spot('v1', -27, -4); spot('v2', -5, 45); spot('v3', 4, -45); spot('v4', -36, 12); spot('v5', 24, 27);
    spot('twinA', -5, 30); spot('twinB', 5, 30);
    const F = [y, y + 7, y + 14, y + 21];
    spot('king', 0, -12, F[3] + 1); spot('queen', -7, -6, F[2]); spot('princess', -8, 7, F[2]); spot('maid', 5, 6, F[2]);
    spot('mage', -7, -5, F[1]); spot('cook', -8, 9, F[1]); spot('captain', 0, -13, F[0]);
    spot('knight1', -3, 19); spot('knight2', 3, 19);
    spot('guardN', 4, -60); spot('guardS', -4, 60); spot('guardE', 60, 4); spot('guardW', -60, -4);
    this.spawn = [cx + 0.5, y, cz + 30.5];
    this.city = {
      cx: cx + 0.5, cz: cz + 0.5, x0: cx - C_R + 1, z0: cz - C_R + 1, x1: cx + C_R - 1, z1: cz + C_R - 1,
      // gates: the outer gates (the way out of the city); innerGates: the four gates of the inner wall
      gates: C_GATES.map(([dir, gx, gz]) => ({ dir, x: cx + gx * 134 + 0.5, y, z: cz + gz * 134 + 0.5 })),
      innerGates: C_GATES.map(([dir, gx, gz]) => ({ dir, x: cx + gx * 67 + 0.5, y, z: cz + gz * 67 + 0.5 })),
      castle: { x: cx + 0.5, z: cz + 0.5, top: y + 52 },
      rooms: { hall: at(0, 0, F[0]), kitchen: at(-8, 8, F[1]), library: at(-6, -6, F[1]), barracks: at(5, -8, F[1]), chambers: at(-8, -8, F[2]), princessRoom: at(-8, 8, F[2]), throne: at(0, -4, F[3]), roof: at(0, 12, y + 28) },
      petRing: at(-33, -49), grove: at(-42, -36), arena, hall,
      fountain: at(0, 37), ...D,
    };
  }
  inCity(x, z) { return cityHas(x, z); }
  // Companion Grove: a hatchery with nests, a pond and a fenced training ring for pet companions (north-west quarter)
  buildGrove(cx, cz, y, add) {
    // meadow: flowers on the grass, a path loop
    add(cx - 62, cz - 60, cx - 24, cz - 18, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - cx, dz = z - cz;
        if (octD(dx, dz) > 63 || (dx >= -53 && dx <= -35 && dz >= -26)) continue;
        const r = hash2(x, z, 151);
        if (Math.abs(Math.hypot(dx + 42, dz + 36) - 9) < 0.8) set(x, y - 1, z, B.PATH);
        else if (r < 0.022) set(x, y, z, B.FLOWERS);
      }
    });
    // hatchery hut with nests and a warm brazier
    const hx = cx - 52, hz = cz - 32;
    this.house(add, hx, hz, 9, 7, y, { door: 'e', wall: B.WHITELOG, roof: B.WOOL_YELLOW, post: B.DARKPLANK, floor: B.HAY, inside: (set) => {
      for (const [i, j] of [[1, 1], [3, 1], [5, 1], [1, 5], [3, 5], [5, 5]]) { set(hx + i, y, hz + j, B.HAY); set(hx + i, y + 1, hz + j, B.EGG); }
      set(hx + 1, y, hz + 3, B.MAGMA); set(hx + 1, y + 1, hz + 3, B.BRICK);
      set(hx + 4, y + 3, hz + 3, B.LANTERN);
    } });
    add(hx + 9, hz + 1, hx + 9, hz + 5, y, (set) => { for (let j = 1; j <= 5; j++) if (j !== 3) set(hx + 9, y + 3, hz + j, j % 2 ? B.WOOL_GREEN : B.WOOL_YELLOW); });
    this.npcSpots.petkeeper = [cx - 42 + 0.5, y, cz - 29 + 0.5];
    // nests in the meadow: a ring of hay around a glowing egg
    for (const [nx, nz] of [[-28, -21], [-30, -27], [-56, -22], [-48, -40], [-36, -36]]) {
      const X = cx + nx, Z = cz + nz;
      add(X - 1, Z - 1, X + 1, Z + 1, y, (set) => {
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if (i || j) set(X + i, y, Z + j, B.HAY);
        set(X, y - 1, Z, B.HAY); set(X, y, Z, B.EGG);
      });
    }
    // pond
    const px = cx - 28, pz = cz - 34;
    add(px - 4, pz - 4, px + 4, pz + 4, y, (set) => {
      for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) {
        const d = Math.hypot(i, j);
        if (d < 3) { set(px + i, y - 2, pz + j, B.SAND); set(px + i, y - 1, pz + j, B.WATER); } else if (d < 3.7) set(px + i, y - 1, pz + j, B.MOSSY);
      }
    });
    // training ring: round fence with an east gate, sand floor, hurdles, hay bales and a target dummy
    const rx = cx - 33, rz = cz - 49;
    add(rx - 7, rz - 7, rx + 7, rz + 7, y, (set) => {
      for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) {
        const d = Math.hypot(i, j);
        if (d < 6) set(rx + i, y - 1, rz + j, (i + j) % 5 === 0 ? B.GRAVEL : B.SAND);
        else if (d < 6.9 && !(i > 4 && Math.abs(j) <= 1)) set(rx + i, y, rz + j, (Math.abs(i) === 6 || Math.abs(j) === 6) && (i === 0 || j === 0) ? B.LOG : B.FENCE);
      }
      for (const j of [-2, 2]) column(set, rx + 7, y, y + 2, rz + j, B.LOG);
      set(rx + 7, y + 3, rz - 2, B.LANTERN); set(rx + 7, y + 3, rz + 2, B.LANTERN);
      for (let j = -1; j <= 1; j++) set(rx, y, rz - 3 + j, B.FENCE); // hurdle
      set(rx - 3, y, rz + 2, B.HAY); set(rx - 3, y, rz + 3, B.HAY); set(rx - 3, y + 1, rz + 3, B.HAY); set(rx + 3, y, rz + 3, B.HAY);
      set(rx - 4, y, rz - 2, B.FENCE); set(rx - 4, y + 1, rz - 2, B.DUMMY);
    });
  }
  // the city arena (the Battle Arena's gate since 2.4; heroes no longer fight each other here): an open round sand floor (radius ARENA_R) behind a low barrier, two tiers of stands, an outer wall with
  // banners and lanterns, and one gated entrance on the east side
  buildPvpArena(cx, cz, y, add) {
    const ax = cx + C_ARENA[0], az = cz + C_ARENA[1], RO = ARENA_OUT;
    add(ax - RO - 1, az - RO - 1, ax + RO + 1, az + RO + 1, y, (set, x0, z0, x1, z1) => {
      for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) {
        const dx = x - ax, dz = z - az, d = Math.hypot(dx, dz);
        if (d >= RO + 0.5) continue;
        const gate = dx > 0 && Math.abs(dz) <= 1; // the entrance passage (east)
        for (let k = 0; k <= 7; k++) set(x, y + k, z, B.AIR);
        if (d < ARENA_R + 0.5) { // the floor: raked sand with marble rings
          const r = Math.abs(d - 4.5) < 0.5 || d < 1 || Math.abs(d - ARENA_R) < 0.5;
          set(x, y - 1, z, r ? B.MARBLE : hash2(x, z, 171) < 0.07 ? B.SANDSTONE : B.SAND);
          continue;
        }
        set(x, y - 1, z, B.BRICK);
        if (gate) { set(x, y - 1, z, B.PATH); if (d >= RO - 0.5) { set(x, y + 2, z, B.FENCE); for (let k = 3; k <= 5; k++) set(x, y + k, z, k === 5 ? B.MARBLE : B.BRICK); } continue; }
        if (d < ARENA_R + 1.5) set(x, y, z, B.BRICK); // low barrier around the floor
        else if (d < ARENA_R + 2.5) set(x, y, z, B.DARKPLANK); // first tier
        else if (d < ARENA_R + 3.5) { set(x, y, z, B.BRICK); set(x, y + 1, z, B.DARKPLANK); } // second tier
        else { // outer wall
          for (let k = 0; k <= 4; k++) set(x, y + k, z, k === 4 ? B.MARBLE : B.BRICK);
          if (((x + z) & 1) === 0) set(x, y + 5, z, B.BRICK);
        }
      }
      // banners on the inner face of the outer wall, lantern posts on top, banners and lanterns at the gate
      for (let a = 0; a < 8; a++) {
        const an = a * Math.PI / 4 + Math.PI / 8, bx = ax + Math.round(Math.cos(an) * (RO - 0.6)), bz = az + Math.round(Math.sin(an) * (RO - 0.6));
        for (let k = 2; k <= 4; k++) set(bx, y + k, bz, a & 1 ? B.WOOL_BLUE : B.WOOL_RED);
        set(bx, y + 5, bz, B.WOOL_YELLOW);
        const an2 = a * Math.PI / 4 + Math.PI / 4, lx = ax + Math.round(Math.cos(an2) * RO), lz = az + Math.round(Math.sin(an2) * RO);
        if (a !== 7) { set(lx, y + 5, lz, B.BRICK); set(lx, y + 6, lz, B.LANTERN); }
      }
      for (const s of [-2, 2]) { for (let k = 0; k <= 5; k++) set(ax + RO, y + k, az + s, k >= 2 ? (k === 5 ? B.WOOL_YELLOW : B.WOOL_RED) : B.BRICK); set(ax + RO, y + 6, az + s, B.LANTERN); }
      set(ax, y - 1, az, B.GOLD);
    });
    this.npcSpots.arenamaster = [ax + RO + 1.5, y, az - 3 + 0.5];
    return { x: ax + 0.5, y, z: az + 0.5, r: ARENA_R, gate: [ax + RO + 1.5, y, az + 0.5] };
  }
  // a small cottage built in a local frame: a runs left -> right as seen from outside the door, b runs from the
  // front wall (b = 0, door at a = da) to the back wall (b = d - 1); k is the height above the floor.
  // t: { wall, post, roof, floor, eave, win, win2, skylight, inside(S, F), outside(S, F) }
  cottage(add, x0, z0, w, d, y, door, t) {
    const L = door === 's' ? (a, b) => [x0 + a, z0 + d - 1 - b] : (a, b) => [x0 + w - 1 - a, z0 + b];
    const H = t.h || 4, da = t.da === undefined ? w >> 1 : t.da, win = t.win || B.GLASS;
    add(x0 - 2, z0 - 2, x0 + w + 1, z0 + d + 1, y, (set) => {
      const S = (a, b, k, id) => { const p = L(a, b); set(p[0], y + k, p[1], id); };
      const F = (a, b, id) => S(a, b, -1, id);
      for (let a = 0; a < w; a++) for (let b = 0; b < d; b++) {
        F(a, b, t.floor);
        const ea = a === 0 || a === w - 1, eb = b === 0 || b === d - 1;
        for (let k = 0; k < H; k++) {
          let id = B.AIR;
          if (ea && eb) id = t.post;
          else if (ea || eb) id = k === H - 1 ? t.post : (k === 1 || (k === 2 && t.win2)) && (a + b) % 3 === 1 ? win : t.wall;
          S(a, b, k, id);
        }
      }
      for (let r = 0; 2 * r < Math.min(w, d) + 2; r++) for (let a = r - 1; a <= w - r; a++) for (let b = r - 1; b <= d - r; b++) {
        const sky = t.skylight && a >= (w >> 1) - 1 && a <= w >> 1 && b >= (d >> 1) - 1 && b <= d >> 1;
        S(a, b, H + r, sky ? B.GLASS : r === 0 && t.eave ? t.eave : t.roof);
      }
      S(da, 0, 0, B.AIR); S(da, 0, 1, B.AIR); F(da, -1, B.PATH);
      if (t.inside) t.inside(S, F);
      if (t.outside) t.outside(S, F);
    });
    const c = (a, b) => { const p = L(a, b); return [p[0] + 0.5, y, p[1] + 0.5]; };
    return { bed: c(2, d - 3), door: c(da, 0), at: c };
  }
  // Heroes' Hall (east of the avenue between the Fountain Plaza and the inner south gate, where Heroes' Row stood):
  // the place every hero shares since player homes were retired. A free bunk room, one big mirror wall (the
  // Wardrobe), a kitchen pot, the storage chest, and a trophy alcove for each kind of hero.
  buildHeroesHall(cx, cz, y, add) {
    const x0 = cx + 10, z0 = cz + 48, w = 21, d = 14, x1 = x0 + w - 1, z1 = z0 + d - 1;
    const TROPHY = { leo: [B.CRATE, B.ORE_GOLD, B.WOOL_GREEN], kael: [B.FENCE, B.ANVIL, B.WOOL_BLUE], rokh: [B.HAY, B.BONE, B.WOOL_YELLOW], ignis: [B.BRICK, B.MAGMA, B.WOOL_RED],
      luna: [B.HAY, B.WOOL_WHITE, B.WOOL_WHITE], nerissa: [B.CORAL_ORANGE, B.CORAL_PINK, B.WOOL_BLUE], zia: [B.BOOKSHELF, B.CRYS_PURPLE, B.WOOL_PURPLE], yuki: [B.SNOW, B.ICE, B.WOOL_RED] };
    const AX = [13, 17, 21, 25], alcoves = [];
    this.house(add, x0, z0, w, d, y, { door: 'w', door2: true, h: 6, wall: B.MARBLE, roof: B.WOOL_BLUE, post: B.BRICK, floor: B.DARKPLANK, chimney: [3, 3], inside: (set) => {
      for (let x = x0 + 1; x < x1; x++) for (const z of [z0 + 7, z0 + 8]) set(x, y - 1, z, B.WOOL_RED); // carpet from the door to the mirror wall
      for (const z of [z0 + 1, z1 - 1]) for (const i of [11, 15, 19, 23, 27]) for (let k = 0; k < 3; k++) set(cx + i, y + k, z, B.DARKPLANK); // alcove pillars
      HERO_ORDER.forEach((k, n) => {
        const t = TROPHY[k] || [B.CRATE, B.GOLD, B.WOOL_WHITE], north = n < 4, x = cx + AX[n % 4], z = north ? z0 + 1 : z1 - 1, wz = north ? z0 : z1;
        set(x, y, z, t[0]); set(x, y + 1, z, t[1]); for (let k2 = 2; k2 <= 3; k2++) set(x, y + k2, wz, t[2]); set(x, y + 4, wz, B.LANTERN);
        alcoves.push({ hero: k, x: x + 0.5, y, z: z + (north ? 1.5 : -0.5) });
      });
      for (let j = 4; j <= 9; j++) for (let k = 0; k < 3; k++) set(x1, y + k, z0 + j, B.SEAGLASS); // the mirror wall
      for (const z of [z0 + 3, z1 - 3]) { set(x1 - 2, y, z, B.BED); set(x1 - 3, y, z, B.WOOL_BLUE); set(x1 - 1, y, z, B.BED); } // bunks
      set(x0 + 2, y, z0 + 3, B.STASH); set(x0 + 2, y, z1 - 2, B.BRICK); set(x0 + 3, y, z1 - 2, B.BARREL); set(x0 + 2, y + 1, z1 - 2, B.BRICK);
      for (const i of [5, 11, 16]) set(x0 + i, y + 5, z0 + 7, B.LANTERN);
    } });
    add(x0 - 1, z0 + 6, x0 - 1, z0 + 9, y, (set) => { for (const z of [z0 + 6, z0 + 9]) { column(set, x0 - 1, y, y + 2, z, B.BRICK); set(x0 - 1, y + 3, z, B.LANTERN); } });
    add(x0, z0 + 7, x0, z0 + 8, y, (set) => { set(x0, y + 4, z0 + 7, B.GOLD); set(x0, y + 4, z0 + 8, B.GOLD); });
    this.stashAt(x0 + 2, y, z0 + 3, 0);
    return { name: "Heroes' Hall", x0, z0, x1, z1, x: x0 + w / 2, z: z0 + d / 2, door: [x0 - 0.5, y, z0 + 8], bed: [x1 - 2.5, y, z0 + 4.5], bed2: [x1 - 2.5, y, z1 - 3.5],
      mirror: [x1 - 0.5, y, z0 + 7.5], pot: [x0 + 4.5, y, z1 - 2.5], alcoves };
  }
  // a horse-less city carriage at a stop: a cart with a striped canopy, a bench and a lantern post; (x, z) = the cart's
  // middle, along = 'x' or 'z' (the cart's long side)
  carriage(add, x, z, y, along) {
    const ax = along === 'x' ? 1 : 0, az = 1 - ax;
    add(x - 3, z - 3, x + 3, z + 3, y, (set) => {
      for (let t = -2; t <= 2; t++) for (let s2 = 0; s2 <= 1; s2++) {
        const X = x + ax * t + az * s2, Z = z + az * t + ax * s2;
        if (Math.abs(t) === 2) { set(X, y, Z, B.LOG); continue; } // wheels
        set(X, y, Z, B.DARKPLANK); if (Math.abs(t) === 1) set(X, y + 1, Z, B.FENCE);
        set(X, y + 2, Z, (t & 1) ? B.WOOL_YELLOW : B.WOOL_RED);
      }
      const bx = x - az * 2, bz = z - ax * 2; set(bx, y, bz, B.PLANKS); set(bx + ax, y, bz + az, B.PLANKS); // bench
      column(set, x + ax * 3, y, y + 1, z + az * 3, B.LOG); set(x + ax * 3, y + 2, z + az * 3, B.LANTERN);
    });
  }
  // everything between the inner and the outer wall: market stalls, carriage stops, the pond and docks, the chicken
  // yard, workshops, the library, parks, street lamps, the houses of the lot placer and trees; then the townsfolk walks
  // and the animals' places. Returns the extra tables of world.city.
  buildDistricts(cx, cz, y, add) {
    const R = C_WALL0 - 1, N = 2 * R + 1, occ = new Uint8Array(N * N);
    const mark = (x0, z0, x1, z1, v = 2) => { for (let z = Math.max(-R, z0); z <= Math.min(R, z1); z++) for (let x = Math.max(-R, x0); x <= Math.min(R, x1); x++) occ[(z + R) * N + x + R] = v; };
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const od = octD(x, z); occ[(z + R) * N + x + R] = od < 80 || od >= 124 ? 2 : streetAt(x, z) ? 1 : 0; }
    mark(FAIR.x0 - 2, FAIR.z0, FAIR.x1 + 2, FAIR.z1 + 1);
    const at = (x, z, yy = y) => [cx + x + 0.5, yy, cz + z + 0.5];
    // ---- Market Row: stalls on both sides of the south avenue
    const STALLS = [84, 92, 110, 118], CL = [B.WOOL_RED, B.WOOL_BLUE, B.WOOL_YELLOW, B.WOOL_GREEN, B.WOOL_PURPLE];
    STALLS.forEach((sz, i) => {
      this.stall(add, cx + 7, cz + sz, y, 'w', CL[i % 5]); this.stall(add, cx - 7, cz + sz, y, 'e', CL[(i + 2) % 5]);
      mark(4, sz - 3, 10, sz + 3); mark(-10, sz - 3, -4, sz + 3);
    });
    // ---- carriage stops: the plaza (south of the fountain) and inside each outer gate
    const stops = [];
    const stop = (id, name, sx, sz, cxo, czo, along) => { this.carriage(add, cx + cxo, cz + czo, y, along); stops.push({ id, name, x: cx + sx + 0.5, y, z: cz + sz + 0.5 }); mark(Math.min(cxo, sx) - 4, Math.min(czo, sz) - 4, Math.max(cxo, sx) + 4, Math.max(czo, sz) + 4); };
    stop('plaza', 'Fountain Plaza', -9, 50, -14, 50, 'x');
    stop('N', 'North Gate', -35, -118, -39, -118, 'z');
    stop('S', 'South Gate', -8, 121, -13, 121, 'z');
    stop('E', 'East Gate', 121, -8, 121, -13, 'x');
    stop('W', 'West Gate', -121, 8, -121, 13, 'x');
    // ---- the plaza garden west of the south avenue: flower beds, benches, two trees
    add(cx - 30, cz + 47, cx - 8, cz + 62, y, (set) => {
      for (let x = -28; x <= -19; x++) for (let z = 53; z <= 57; z++) if ((x + z) % 3) set(cx + x, y, cz + z, B.FLOWERS); else set(cx + x, y - 1, cz + z, B.PATH);
      for (const x of [-20, -21, -22]) { set(cx + x, y, cz + 50, B.PLANKS); set(cx + x, y, cz + 60, B.PLANKS); }
      blobTree(set, cx - 27, y, cz + 50, B.LOG, B.LEAVES, 5, 2); blobTree(set, cx - 12, y, cz + 58, B.LOG, B.LEAVES_GOLD, 5, 2);
    });
    // ---- Riverside: the Silver Pond with a fishing dock, west of the west avenue
    add(cx - 96, cz + 6, cx - 82, cz + 34, y, (set) => {
      for (let x = -96; x <= -82; x++) for (let z = 6; z <= 34; z++) {
        const e = (x - -89) / 6.5, f = (z - 20) / 13, r = e * e + f * f;
        if (r < 1) { set(cx + x, y - 3, cz + z, B.SAND); set(cx + x, y - 2, cz + z, B.WATER); set(cx + x, y - 1, cz + z, B.WATER); }
        else if (r < 1.3) set(cx + x, y - 1, cz + z, B.SAND);
      }
      for (let x = -86; x <= -82; x++) for (const z of [19, 20]) { set(cx + x, y - 1, cz + z, B.PLANKS); }
      for (const x of [-86, -84]) for (const z of [18, 21]) column(set, cx + x, y - 3, y - 1, cz + z, B.LOG);
      set(cx - 86, y, cz + 18, B.FENCE); set(cx - 86, y, cz + 21, B.FENCE); set(cx - 86, y + 1, cz + 18, B.LANTERN);
    });
    mark(-98, 4, -80, 36);
    // ---- Grove and Farms: the chicken yard with a coop and hay
    const CY = { x0: -68, z0: 94, x1: -57, z1: 105 };
    add(cx + CY.x0, cz + CY.z0, cx + CY.x1, cz + CY.z1, y, (set) => {
      for (let x = CY.x0; x <= CY.x1; x++) for (let z = CY.z0; z <= CY.z1; z++) {
        const e = x === CY.x0 || x === CY.x1 || z === CY.z0 || z === CY.z1;
        if (e) { if (!(z === CY.z0 && (x === -62 || x === -63))) set(cx + x, y, cz + z, (x === CY.x0 || x === CY.x1) && (z === CY.z0 || z === CY.z1) ? B.LOG : B.FENCE); }
        else if (hash2(x, z, 171) < 0.25) set(cx + x, y - 1, cz + z, B.DIRT);
      }
      for (let x = -67; x <= -65; x++) for (let z = 102; z <= 104; z++) { set(cx + x, y - 1, cz + z, B.HAY); if (x !== -66 || z !== 102) for (let k = 0; k < 2; k++) set(cx + x, y + k, cz + z, B.PLANKS); set(cx + x, y + 2, cz + z, B.HAY); }
      set(cx - 66, y, cz + 102, B.AIR); set(cx - 66, y + 1, cz + 102, B.AIR);
      set(cx - 59, y, cz + 96, B.HAY); set(cx - 59, y, cz + 97, B.HAY); set(cx - 58, y, cz + 96, B.BARREL);
    });
    mark(CY.x0 - 2, CY.z0 - 3, CY.x1 + 2, CY.z1 + 2);
    // ---- Crafts Quarter: the sawmill yard and the weaver's house; Old Town: the library
    add(cx + 82, cz - 31, cx + 95, cz - 19, y, (set) => {
      for (let x = 83; x <= 94; x++) for (let z = -30; z <= -20; z++) set(cx + x, y - 1, cz + z, B.GRAVEL);
      for (let x = 84; x <= 90; x++) for (let k = 0; k < 2; k++) { set(cx + x, y + k, cz - 29, B.LOG); set(cx + x, y, cz - 27, B.LOG); }
      fill(set, cx + 87, y, cz - 23, cx + 91, y, cz - 23, B.PLANKS); set(cx + 89, y + 1, cz - 23, B.ANVIL);
      for (const [x, z] of [[93, -29], [93, -21], [84, -21]]) { set(cx + x, y, cz + z, B.CRATE); set(cx + x, y + 1, cz + z, B.CRATE); }
      for (const x of [83, 94]) for (const z of [-30, -20]) column(set, cx + x, y, y + 2, cz + z, B.LOG);
      fill(set, cx + 83, y + 3, cz - 30, cx + 94, y + 3, cz - 26, B.SPRUCE);
    });
    mark(80, -33, 97, -17);
    this.house(add, cx + 83, cz + 12, 10, 9, y, { door: 'w', wall: B.WHITELOG, roof: B.WOOL_PURPLE, post: B.DARKPLANK, inside: (set) => {
      for (const i of [2, 4, 6]) { set(cx + 83 + i, y, cz + 19, B.WOOL_RED); set(cx + 83 + i + 1, y, cz + 19, i === 4 ? B.WOOL_BLUE : B.WOOL_YELLOW); }
      set(cx + 91, y, cz + 13, B.CRATE); set(cx + 88, y + 3, cz + 16, B.LANTERN);
    } });
    mark(80, 9, 95, 23);
    const LX = -78, LZ = -56;
    this.house(add, cx + LX, cz + LZ, 13, 11, y, { door: 'e', h: 6, wall: B.COBBLE, roof: B.SLATE, post: B.DARKPLANK, floor: B.DARKPLANK, chimney: [2, 2], inside: (set) => {
      for (let i = 1; i <= 11; i++) for (const j of [1, 9]) if (i !== 6) for (let k = 0; k < 3; k++) set(cx + LX + i, y + k, cz + LZ + j, B.BOOKSHELF);
      for (const i of [4, 8]) { set(cx + LX + i, y, cz + LZ + 5, B.DARKPLANK); set(cx + LX + i, y + 1, cz + LZ + 5, B.CRYS_CYAN); }
      for (const i of [3, 9]) set(cx + LX + i, y + 5, cz + LZ + 5, B.LANTERN);
    } });
    mark(LX - 3, LZ - 3, LX + 15, LZ + 13);
    // ---- parks: Lantern Green (north-east) and the Market Garden (south-east): a big tree, benches, flowers
    const parks = [[45, -75], [45, 75], [-45, 75]];
    for (const [px, pz] of parks) {
      add(cx + px - 7, cz + pz - 7, cx + px + 7, cz + pz + 7, y, (set) => {
        for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
          const r = Math.hypot(i, j);
          if (Math.abs(r - 5) < 0.6) set(cx + px + i, y - 1, cz + pz + j, B.PATH);
          else if (r > 5.6 && r < 6.6 && hash2(px + i, pz + j, 173) < 0.5) set(cx + px + i, y, cz + pz + j, B.FLOWERS);
        }
        for (const [i, j] of [[-5, 0], [5, 0], [0, 5]]) { set(cx + px + i, y, cz + pz + j, B.PLANKS); }
        blobTree(set, cx + px, y, cz + pz, B.LOG, (px + pz) % 3 ? B.LEAVES : B.LEAVES_GOLD, 7, 3);
      });
      mark(px - 8, pz - 8, px + 8, pz + 8);
    }
    // ---- street lamps: the inner ring street, the outer ring road, the avenues
    const lamps = [], lampAt = (x, z) => {
      const ax = Math.abs(x), az = Math.abs(z);
      if (inFair(x, z) || Math.min(ax, az) <= 5 && octD(x, z) >= 96 && octD(x, z) <= 106 || Math.abs(ax - az) <= 3 || (occ[(z + R) * N + x + R] === 2 && octD(x, z) >= 80)) return;
      if (octD(x, z) < 80 && Math.min(ax, az) <= 7) return; // not in the inner gates or on the avenues
      lamps.push([x, z]);
    };
    for (const [r, step] of [[78, 18], [103, 20]]) for (const q of octRing(r, step)) lampAt(Math.round(q[0]), Math.round(q[1]));
    for (let al = 84; al <= 122; al += 12) for (const [ux, uz] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) for (const s2 of [-5, 5]) {
      if (al >= 96 && al <= 106) continue;
      const x = ux * al + (ux ? 0 : s2), z = uz * al + (uz ? 0 : s2);
      if (uz === 1 && STALLS.some((sz) => Math.abs(sz - z) < 5)) continue;
      lampAt(x, z);
    }
    for (const [x, z] of lamps) { this.lamp(add, cx + x, cz + z, y); mark(x - 1, z - 1, x + 1, z + 1); }
    // ---- the houses
    for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) { const od = octD(x, z), k = (z + R) * N + x + R; if (occ[k] === 0 && (od < 81 || od > 122)) occ[k] = 2; }
    const lots = placeLots(occ, R, 76);
    buildLots(this, add, cx, cz, y, lots);
    // ---- trees in the gardens that are left
    let trees = 0;
    for (let z = -118; z <= 118 && trees < 36; z += 3) for (let x = -118; x <= 118 && trees < 36; x += 3) {
      const od = octD(x, z); if (od < 84 || od > 120 || hash2(x, z, 181) > 0.09) continue;
      let ok = true; for (let j = -3; j <= 3 && ok; j++) for (let i = -3; i <= 3; i++) if (occ[(z + j + R) * N + x + i + R] !== 0) { ok = false; break; }
      if (!ok) continue;
      mark(x - 3, z - 3, x + 3, z + 3); trees++;
      add(cx + x - 3, cz + z - 3, cx + x + 3, cz + z + 3, y, (set) => blobTree(set, cx + x, y, cz + z, B.LOG, hash2(x, z, 182) < 0.3 ? B.LEAVES_GOLD : B.LEAVES, 5 + ((x + z) & 1), 2));
    }
    // ---- townsfolk walks (js/townsfolk.js): closed loops of [x, z, pause seconds] in world coordinates
    const W = (pts) => pts.map((q) => [cx + q[0] + 0.5, cz + q[1] + 0.5, q[2] || 0]);
    const ring = (r, rev) => { const q = octVerts(r); return W(rev ? q.slice().reverse() : q); };
    const arc = (r, a0, a1) => { const out = []; for (let t = a0; t <= a1 + 1e-6; t += 22.5) out.push(octAt(r, t)); return out; };
    const quarter = (a0, a1) => { // inner ring a0 -> a1, out along the spoke at a1, outer ring back to a0, in along the spoke at a0
      const inn = arc(75.5, a0, a1), out = arc(101, a0, a1).reverse(); return W([...inn, ...out]);
    };
    const walks = [
      ring(74.6, false), ring(76.6, true),
      quarter(90, 180), quarter(180, 270), quarter(45, 90), quarter(270, 315),
      W([[-4.5, 31, 3], [-4.5, 45], [-1.5, 47], [-1.5, 82], [-1.5, 92, 4], [-1.5, 110, 4], [-1.5, 119], [1.5, 119], [1.5, 110, 4], [1.5, 84, 4], [1.5, 47], [4.5, 45], [4.5, 31, 3]]),
      W([[-1.5, 28.5, 2], [-1.5, 21, 3], [1.5, 21], [1.5, 28.5]]), // up to the castle door and back
    ];
    // ---- animals (js/animals.js): chicken yards, cat perches (y = where the paws are), dog patrol points
    const pets = {
      yards: [{ x0: cx + CY.x0 + 1.2, z0: cz + CY.z0 + 1.2, x1: cx + CY.x1 - 0.2, z1: cz + CY.z1 - 0.2, n: 10 }, { x0: cx - 50.8, z0: cz - 23.8, x1: cx - 37.2, z1: cz - 16.2, n: 4 }],
      cats: [at(-3, 37, y + 1), at(3, 37, y + 1), at(-21, 50, y + 1), at(-21, 60, y + 1), at(45, -70, y + 1), at(40, 75, y + 1), at(-45, 80, y + 1), at(-80, 18), at(-6, 113), at(-15, 45)],
      dogs: [at(0, 76), at(76, 0), at(-76, 0), at(0, 100), at(100, 0), at(-100, 0), at(-4, 40), at(71, 71)],
    };
    // the fair plaza, kept clear and flat for the castle fun fair (js/fair.js): centre, size, ground y
    const fair = { x: cx + (FAIR.x0 + FAIR.x1 + 1) / 2, z: cz + (FAIR.z0 + FAIR.z1 + 1) / 2, w: FAIR.x1 - FAIR.x0 + 1, d: FAIR.z1 - FAIR.z0 + 1, y, x0: cx + FAIR.x0, z0: cz + FAIR.z0, x1: cx + FAIR.x1 + 1, z1: cz + FAIR.z1 + 1 };
    const districts = [['Lantern Lanes', 30], ['Crafts Quarter', 90], ['Market Row', 157.5], ['Grove and Farms', 225], ['Riverside', 270], ['Old Town', 315]]
      .map(([name, deg]) => ({ name, x: cx + Math.sin(deg * Math.PI / 180) * 112, z: cz - Math.cos(deg * Math.PI / 180) * 112 }));
    districts.push({ name: 'Fairground', x: fair.x, z: fair.z });
    return { stops, walks, pets, fair, districts, lots: lots.length, ponds: [at(-89, 20)], market: at(0, 100), library: at(LX + 6.5, LZ + 5.5), sawmill: at(88, -25), coop: at(-62, 100) };
  }
}
