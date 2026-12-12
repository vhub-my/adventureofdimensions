// The Sunken Sea (zone 3, docs/WORLD_V6.md 3 and 19): the whole Water dimension lies under deep water except Port
// Coral. This module builds what makes it playable: glass air domes over the guardian arena, the outpost and the
// temple, small air bells along bubble trails (glowing buoys on the surface, blue lantern posts on the floor) from
// Port Coral to every sea site, bubble vents that top up air, docks out of Port Coral, and the floor decor (kelp
// forests, coral, sunken wrecks and ruins). SeaBuilders is mixed into World by js/world.js.
// Water never flows, so a dome is simply a GLASS shell with AIR inside; its doors are open gaps (a water curtain).
import { B } from './blocks.js';
import { SEA, SEA_TRAILS, SITES, SITE_BY, TOWN_R, WORLD } from './layout.js';
import { column, hash2, vnoise } from './util.js';
import { DIR8, calcColumn } from './terrain.js';
import { specialNear } from './special.js';

// ---------------------------------------------------------------- numbers
export const SEA_RULES = {
  domeH: 15, // big domes: radius from SITE.dome (22), height 15 above the floor (top at y 18, under the surface)
  bellR: 7, bellH: 6, bellMaxY: 12, // small air bells along the trails
  bellGap: 80, // a new bell when the trail is this far from the edge of the nearest air
  endBell: 30, // a site further than this from air gets a bell beside it
  airGapMax: 130, // tools/questcheck.mjs: the longest swim between two airs on the way to any zone 3 target
  ventGap: 45, ventFill: 0.5, // bubble vents along the trails top air up to half (never a full breath)
  lagoonR: 60, // Port Coral's lagoon: the surface is calm (no pull) within this radius of the town centre
  pcR: 40, // Port Coral counts as air within this radius (the dry island)
};
const PC = SITE_BY.camp3;
const DOME_NAME = { altar: 'Shipwreck Cove', post: 'Driftwood Bell', temple: 'Temple of Water' };

// ---------------------------------------------------------------- geometry
// 0 outside, 1 shell (glass), 2 inside (air). Below the first air layer the dome is a cylinder, so it always meets
// the ground; above, an ellipsoid. The shell is 1.5 blocks thick in both axes, so no inside cell touches the water.
function airCell(A, x, y, z) {
  const dx = x + 0.5 - A.x, dz = z + 0.5 - A.z, h2 = dx * dx + dz * dz;
  if (h2 >= A.R * A.R) return 0;
  const dy = Math.max(0, y + 0.5 - A.cy);
  if (h2 / (A.R * A.R) + dy * dy / (A.H * A.H) >= 1) return 0;
  const ri = A.R - 1.5, hi = A.H - 1.5;
  return h2 / (ri * ri) + dy * dy / (hi * hi) < 1 ? 2 : 1;
}
// is (x, y, z) a door cell of A (a 3 wide, 3 high gap through the shell)?
function doorCell(A, x, y, z) {
  if (y < A.y0 + 1 || y > A.y0 + 3) return false;
  const dx = x + 0.5 - A.x, dz = z + 0.5 - A.z;
  for (const d of A.doors) { const al = dx * d[0] + dz * d[1]; if (al > A.R - 4 && Math.abs(dx * d[1] - dz * d[0]) < 1.6) return true; }
  return false;
}
const dist2 = (ax, az, bx, bz) => Math.hypot(ax - bx, az - bz);

// ---------------------------------------------------------------- the plan (domes, bells, trails, vents)
// Built once per World from the layout (pure: the same for every client and for the tools).
function makePlan() {
  const o = {}, floorAt = (x, z) => { calcColumn(Math.round(x), Math.round(z), o); return o.h; };
  const airs = [], trails = [], vents = [], docks = [];
  const air = (A) => { airs.push(A); return A; };
  // Port Coral: the dry island is air
  air({ kind: 'town', name: 'Port Coral', x: PC.x + 0.5, z: PC.z + 0.5, R: SEA_RULES.pcR, y0: PC.h, cy: PC.h + 1, H: 30, site: PC });
  for (const s of SITES) if (s.dome) {
    air({ kind: 'dome', name: DOME_NAME[s.kind] || 'Air dome', x: s.x + 0.5, z: s.z + 0.5, R: s.dome, H: SEA_RULES.domeH, y0: s.h, cy: s.h + 1, site: s,
      doors: [[0, -1], [1, 0], [0, 1], [-1, 0]] });
  }
  // distance from a point to the edge of the nearest air (and that air)
  function nearAirD(x, z) { let bd = 1e9; for (const A of airs) { const d = dist2(x, z, A.x, A.z) - A.R; if (d < bd) bd = d; } return bd; }
  const nearAir = (x, z) => { let bd = 1e9, ba = null; for (const A of airs) { const d = Math.max(0, dist2(x, z, A.x, A.z) - A.R); if (d < bd) { bd = d; ba = A; } } return [bd, ba]; };
  const centreGap = nearAirD;
  const addBell = (x, z, dir, name) => {
    x = Math.round(x); z = Math.round(z);
    const near = airs.find((A) => A.kind === 'bell' && dist2(x, z, A.x, A.z) < 32); if (near) return near;
    const y0 = Math.min(SEA_RULES.bellMaxY, floorAt(x, z));
    return air({ kind: 'bell', name: name || 'Air bell', x: x + 0.5, z: z + 0.5, R: SEA_RULES.bellR, H: SEA_RULES.bellH, y0, cy: y0 + 1, doors: [dir, [-dir[0], -dir[1]]] });
  };
  // where a trail leaves a site: Port Coral at its dock (the first deep water out from the town gate), a dome at its
  // door, any other site at its centre
  const exitOf = (S, side, toward) => {
    if (S === PC) {
      const d = DIR8[side] || [Math.sign(toward[0] - S.x), Math.sign(toward[1] - S.z)], l = Math.hypot(d[0], d[1]) || 1, ux = d[0] / l, uz = d[1] / l;
      let r = TOWN_R + 2; while (r < 90 && floorAt(S.x + ux * r, S.z + uz * r) > SEA - 5) r += 1;
      docks.push({ x: S.x, z: S.z, ux, uz, r0: TOWN_R - 2, r1: r, y: S.h });
      return [S.x + ux * r, S.z + uz * r];
    }
    return [S.x, S.z];
  };
  for (const e of SEA_TRAILS) {
    const A = SITE_BY[e[0]], Bs = SITE_BY[e[2]];
    const a = exitOf(A, e[1], [Bs.x, Bs.z]), b = exitOf(Bs, e[3], [A.x, A.z]);
    const L = dist2(a[0], a[1], b[0], b[1]), ux = (b[0] - a[0]) / L, uz = (b[1] - a[1]) / L, dir = [ux, uz];
    const T = { a: e[0], b: e[2], x0: a[0], z0: a[1], x1: b[0], z1: b[1], L, ux, uz };
    trails.push(T);
    // bells every bellGap from the nearest air along the way
    for (let t = 0; t <= L; t += 2) {
      const x = a[0] + ux * t, z = a[1] + uz * t;
      if (centreGap(x, z) >= SEA_RULES.bellGap && L - t > 20) addBell(x, z, dir);
    }
  }
  // every sea site without a dome gets a bell beside it when air is far; a site off the trails (the shrines) first
  // gets its own short trail from the nearest air
  for (const s of SITES) {
    if (!s.sea || s.dome) continue;
    let [d, A] = nearAir(s.x, s.z);
    if (d <= SEA_RULES.endBell) continue;
    const onTrail = trails.some((T) => T.b === s.name || T.a === s.name);
    if (!onTrail) {
      const L = dist2(A.x, A.z, s.x, s.z), ux = (s.x - A.x) / L, uz = (s.z - A.z) / L, a = [A.x + ux * A.R, A.z + uz * A.R];
      const T = { a: A.site ? A.site.name : A.name, b: s.name, x0: a[0], z0: a[1], x1: s.x, z1: s.z, L: L - A.R, ux, uz, spur: 1 };
      trails.push(T);
      for (let t = 0; t <= T.L; t += 2) { const x = a[0] + ux * t, z = a[1] + uz * t; if (centreGap(x, z) >= SEA_RULES.bellGap && T.L - t > 20) addBell(x, z, [ux, uz]); }
      [d, A] = nearAir(s.x, s.z);
      if (d <= SEA_RULES.endBell) continue;
    }
    // beside the site, on the side the trail comes from
    const T = trails.find((q) => q.b === s.name) || trails.find((q) => q.a === s.name);
    const back = T ? (T.b === s.name ? [-T.ux, -T.uz] : [T.ux, T.uz]) : [0, -1], off = s.r + 9;
    addBell(s.x + back[0] * off, s.z + back[1] * off, [back[1], -back[0]], s.kind === 'node' ? 'Crossing bell' : 'Air bell');
  }
  // vents between the airs, ventGap apart, never close to air
  for (const T of trails) {
    for (let t = SEA_RULES.ventGap * 0.5; t < T.L; t += 2) {
      const x = T.x0 + T.ux * t, z = T.z0 + T.uz * t;
      if (nearAir(x, z)[0] < 24 || vents.some((v) => dist2(v[0], v[2], x, z) < SEA_RULES.ventGap)) continue;
      const vx = Math.round(x + T.uz * 3), vz = Math.round(z - T.ux * 3); // beside the trail line
      vents.push([vx + 0.5, floorAt(vx, vz) + 1, vz + 0.5]);
    }
  }
  return { airs, trails, vents, docks };
}

// ---------------------------------------------------------------- World methods
export class SeaBuilders {
  // the domes are registered before the sites, so the arena / outpost / temple built inside them overwrite their air
  buildSeaDomes(add) {
    const plan = this.sea = makePlan();
    for (const A of plan.airs) {
      if (A.kind === 'town') continue;
      const R = Math.ceil(A.R), x0 = Math.floor(A.x) - R, z0 = Math.floor(A.z) - R, big = A.kind === 'dome', T = 16;
      add(x0 - T, z0 - T, x0 + 2 * R + T, z0 + 2 * R + T, A.y0 + 1, (set, a0, b0, a1, b1) => {
        // the floor inside is dug down to the dome's level (the sea floor around it is higher): the slopes stay
        // under the glass rim, so the shell is closed by the ground there and the doors open onto ramps
        for (let x = a0; x <= a1; x++) for (let z = b0; z <= b1; z++) {
          const dx = x + 0.5 - A.x, dz = z + 0.5 - A.z, hd = Math.hypot(dx, dz);
          if (hd >= A.R) continue;
          const g = this.colH(x, z), an = Math.atan2(dz, dx) / (Math.PI / 4), rib = big && Math.abs(an - Math.round(an)) * (hd + 1) < 0.9;
          for (let y = Math.min(g, A.y0) + 1; y <= A.cy + A.H; y++) {
            const k = airCell(A, x, y, z);
            if (!k) break;
            if (k === 2 || doorCell(A, x, y, z)) set(x, y, z, B.AIR);
            else if (y > g) set(x, y, z, rib || y === g + 1 || (big && hd < 2.5) ? B.SEAGLASS : B.GLASS);
          }
          if (hd < 2.6 && !big) set(x, A.y0, z, B.COBBLE); // a small cobble floor in the bell
        }
        // a ramp down to each door through the higher sea floor outside (water: it is outside the dome)
        for (const d of A.doors) for (let r = A.R - 2; r <= A.R + T; r += 0.5) for (let w = -2; w <= 2; w += 0.5) {
          const x = Math.floor(A.x + d[0] * r - d[1] * w), z = Math.floor(A.z + d[1] * r + d[0] * w);
          if (x < a0 || x > a1 || z < b0 || z > b1 || airCell(A, x, A.y0 + 1, z)) continue;
          const f = A.y0 + Math.max(0, Math.floor((r - A.R) / 2)), g = this.colH(x, z);
          for (let y = f + 1; y <= Math.max(Math.min(g, SEA), Math.min(SEA, f + 8)); y++) set(x, y, z, B.WATER); // (kelp and coral too)
        }
        if (!big) { // a lantern hangs in the bell
          const cx = Math.floor(A.x), cz = Math.floor(A.z), top = A.cy + A.H - 2;
          if (cx >= a0 && cx <= a1 && cz >= b0 && cz <= b1) { set(cx, top, cz, B.FENCE); set(cx, top - 1, cz, B.LANTERN); }
        }
      });
    }
  }

  // buoys, lantern posts, vents, docks, wrecks and ruins (registered after the sites)
  buildSea(add) {
    const plan = this.sea, o = {};
    // bubble trails: a glowing buoy on the surface every 16 blocks, a blue lantern post on the floor every 8 (both sides)
    for (const T of plan.trails) {
      const n = Math.floor(T.L / 8);
      for (let i = 1; i < n; i++) {
        const t = i * 8, x = T.x0 + T.ux * t, z = T.z0 + T.uz * t;
        if (this.seaAirAt(x, 10, z) || plan.airs.some((A) => A.kind !== 'bell' && dist2(x, z, A.x, A.z) < A.R + 3)) continue;
        if (i % 2 === 0) { // surface buoy
          const bx = Math.round(x), bz = Math.round(z);
          calcColumn(bx, bz, o); if (!o.lvl) continue;
          add(bx, bz, bx, bz, SEA + 1, (set) => { set(bx, SEA, bz, B.WOOL_RED); set(bx, SEA + 1, bz, B.SEAGLASS); });
        }
        const sd = i % 2 ? 2.5 : -2.5, px = Math.round(x + T.uz * sd), pz = Math.round(z - T.ux * sd);
        calcColumn(px, pz, o); if (!o.lvl || o.lvl - o.h < 4) continue;
        const y = o.h + 1;
        add(px, pz, px, pz, y, (set) => { column(set, px, y, y + 1, pz, B.FENCE); set(px, y + 2, pz, B.SEAGLASS); });
      }
    }
    // bubble vents: a vent block in a ring of sea glass
    for (const v of plan.vents) {
      const vx = Math.floor(v[0]), vz = Math.floor(v[2]), f = v[1] - 1;
      add(vx - 1, vz - 1, vx + 1, vz + 1, f, (set) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) set(vx + i, f, vz + j, i || j ? B.SEAGLASS : B.BUBBLE_VENT); });
    }
    // docks out of Port Coral: a gap in the palisade, a plank pier down to the water and a diving board
    for (const D of plan.docks) {
      const pts = [];
      for (let r = D.r0; r <= D.r1 + 2; r += 0.5) for (let w = -1.5; w <= 1.5; w += 0.5) pts.push([Math.round(D.x + D.ux * r - D.uz * w), Math.round(D.z + D.uz * r + D.ux * w), r]);
      let x0 = 1e9, z0 = 1e9, x1 = -1e9, z1 = -1e9; for (const p of pts) { x0 = Math.min(x0, p[0]); z0 = Math.min(z0, p[1]); x1 = Math.max(x1, p[0]); z1 = Math.max(z1, p[1]); }
      add(x0, z0, x1, z1, D.y, (set) => {
        for (const [x, z, r] of pts) {
          calcColumn(x, z, o);
          const deck = r < TOWN_R + 3 ? D.y : Math.max(SEA + 1, Math.min(D.y, o.h));
          set(x, deck, z, r > D.r1 ? B.DARKPLANK : B.PLANKS);
          for (let y = deck + 1; y <= deck + 4; y++) set(x, y, z, B.AIR);
        }
        const ex = Math.round(D.x + D.ux * (D.r1 + 2)), ez = Math.round(D.z + D.uz * (D.r1 + 2));
        set(ex - Math.round(D.uz * 2), SEA + 2, ez + Math.round(D.ux * 2), B.LANTERN); set(ex + Math.round(D.uz * 2), SEA + 2, ez - Math.round(D.ux * 2), B.LANTERN);
      });
    }
    // the Bubble Tap on Port Coral's first dock (one free Bubble Brew a day) and the brew kiosk in Driftwood Bell
    if (plan.docks.length) {
      const D = plan.docks[0], r = TOWN_R - 5, tx = Math.round(D.x + D.ux * r + D.uz * 3), tz = Math.round(D.z + D.uz * r - D.ux * 3), ty = D.y + 1;
      plan.tap = { x: tx + 0.5, y: ty, z: tz + 0.5 };
      add(tx - 1, tz - 1, tx + 1, tz + 1, ty + 2, (set) => {
        set(tx, ty - 1, tz, B.PLANKS); set(tx, ty, tz, B.BARREL); set(tx, ty + 1, tz, B.SEAGLASS); set(tx, ty + 2, tz, B.BUBBLE_VENT);
      });
    }
    plan.kiosks = [];
    for (const A of plan.airs) if (A.site && A.site.kind === 'post') {
      const kx = Math.floor(A.x) + 9, kz = Math.floor(A.z) - 9, ky = this.colH(kx, kz) + 1;
      plan.kiosks.push({ x: kx + 0.5, y: ky, z: kz + 0.5, name: A.name });
      add(kx - 1, kz - 1, kx + 1, kz + 1, ky + 2, (set) => {
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let y = ky; y <= ky + 2; y++) set(kx + i, y, kz + j, B.AIR);
        set(kx, ky, kz, B.CRATE); set(kx + 1, ky, kz, B.BARREL); set(kx, ky + 1, kz, B.LANTERN);
      });
    }
    // wrecks and ruins on the open floor: one try per 96-block cell
    const S = 96;
    this.seaWrecks = [];
    for (let gz = Math.floor(1300 / S); gz <= Math.floor(1990 / S); gz++) for (let gx = Math.floor(700 / S); gx <= Math.floor(1450 / S); gx++) {
      const r = hash2(gx, gz, 190); if (r > 0.55) continue;
      const x = gx * S + 12 + Math.floor(hash2(gx, gz, 191) * (S - 24)), z = gz * S + 12 + Math.floor(hash2(gx, gz, 192) * (S - 24));
      calcColumn(x, z, o);
      if (x > WORLD - 40 || z > WORLD - 40 || o.zone !== 3 || !o.lvl || o.lvl - o.h < 7 || o.flat || o.road || o.rd < 30) continue;
      if (specialNear(x, z) || specialNear(x + 12, z) || specialNear(x - 12, z)) continue;
      if (SITES.some((s) => dist2(x, z, s.x, s.z) < s.r + 26) || plan.airs.some((A) => dist2(x, z, A.x, A.z) < A.R + 14)) continue;
      if (plan.trails.some((T) => { const t = Math.max(0, Math.min(T.L, (x - T.x0) * T.ux + (z - T.z0) * T.uz)); return dist2(x, z, T.x0 + T.ux * t, T.z0 + T.uz * t) < 14; })) continue;
      const y = o.h + 1, kind = r < 0.3 ? 'wreck' : 'ruin', a = hash2(gx, gz, 193) < 0.5;
      this.seaWrecks.push({ kind, x, y, z });
      if (kind === 'wreck') add(x - 11, z - 11, x + 11, z + 11, y, (set) => seaWreck(set, x, y, z, a, hash2(gx, gz, 194)));
      else add(x - 9, z - 9, x + 9, z + 9, y, (set) => seaRuin(set, x, y, z, hash2(gx, gz, 195)));
    }
  }

  // floor decor of one chunk (called by genChunk before the structures): kelp forests, coral, glow moss, sea glass
  seaDecor(set, X0, Z0, col) {
    for (let z = 0; z < 16; z++) for (let x = 0; x < 16; x++) {
      const ci = x + z * 16;
      if (col.zone[ci] !== 3 || !col.lvl[ci] || col.flat[ci] || col.road[ci]) continue;
      const h = col.h[ci], dep = col.lvl[ci] - h; if (dep < 4) continue;
      const wx = X0 + x, wz = Z0 + z, r = hash2(wx, wz, 186), y = h + 1;
      if (this.sea && this.seaSafe(wx + 0.5, wz + 0.5, 6)) continue; // nothing grows in front of the domes and bells
      const forest = vnoise(wx / 46, wz / 46, 181);
      if (forest > 0.62 && r < 0.07) { // kelp: tall single fronds reaching up towards the light (thin, so swimmers pass)
        const t = 2 + Math.floor(hash2(wx, wz, 187) * Math.min(7, dep - 4));
        for (let k = 0; k < t; k++) set(wx, y + k, wz, k === t - 1 && r < 0.05 ? B.LEAVES_GOLD : B.PALMLEAF);
      } else if (r < 0.012) { const c = hash2(wx, wz, 188) < 0.5 ? B.CORAL_PINK : B.CORAL_ORANGE, n = 1 + (hash2(wx, wz, 189) * 3 | 0); for (let k = 0; k < n; k++) set(wx, y + k, wz, c); }
      else if (r < 0.02) set(wx, h, wz, B.GLOWMOSS);
      else if (r < 0.023) set(wx, y, wz, B.SEAGLASS);
      else if (r < 0.03 && h > 10) set(wx, y, wz, hash2(wx, wz, 196) < 0.5 ? B.CORAL_PINK : B.MOSSY);
    }
  }

  // ---- queries (main.js, js/survival.js, tools)
  // the air pocket (dome / bell / Port Coral) the cell (x, y, z) is in, or null
  seaAirAt(x, y, z) {
    const S = this.sea; if (!S) return null;
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
    for (const A of S.airs) {
      if (Math.abs(x - A.x) > A.R || Math.abs(z - A.z) > A.R) continue;
      if (A.kind === 'town') { if (dist2(x, z, A.x, A.z) < A.R && y >= SEA) return A; continue; }
      if (airCell(A, X, Y, Z) === 2 || (doorCell(A, X, Y, Z) && airCell(A, X, Y, Z))) return A;
    }
    return null;
  }
  // inside a dome or bell footprint (monsters never spawn or stay there), pad grows it
  seaSafe(x, z, pad = 0) {
    const S = this.sea; if (!S) return false;
    for (const A of S.airs) if (A.kind !== 'town' && dist2(x, z, A.x, A.z) < A.R + pad) return true;
    return false;
  }
  // the nearest air from (x, y, z): { x, y, z (a safe standing spot inside), d (swim to its edge), name, kind }
  nearestAir(x, y, z) {
    const S = this.sea; if (!S) return null;
    let best = null, bd = 1e9;
    for (const A of S.airs) { const d = Math.max(0, dist2(x, z, A.x, A.z) - A.R); if (d < bd) { bd = d; best = A; } }
    if (!best) return null;
    return { ...this.seaSpot(best), d: bd, name: best.name, kind: best.kind, ax: best.x, az: best.z };
  }
  // where a hero stands safely in an air pocket (the rescue bubble puts them there)
  seaSpot(A) {
    if (A.kind === 'town') { const w = this.waystones.find((q) => q.id === 'camp3'); return w ? { x: w.x + 1.5, y: w.y, z: w.z } : { x: A.x, y: A.y0 + 1, z: A.z }; }
    if (A.site && A.site.kind === 'post') { const w = this.waystones.find((q) => q.id === 'post3'); if (w) return { x: w.x + 1.5, y: w.y, z: w.z }; }
    if (A.site && A.site.kind === 'temple') { const t = this.temples.water; if (t) return { x: t.x + 3.5, y: t.y, z: t.z + 3.5 }; }
    if (A.site && A.site.kind === 'altar') { const a = this.arenas[3]; if (a) return { x: a.spawn[0], y: a.spawn[1], z: a.spawn[2] + 6 }; }
    return { x: A.x + 1.6, y: Math.max(A.y0 + 1, this.colH(Math.floor(A.x + 1.6), Math.floor(A.z)) + 1), z: A.z };
  }
  // inside a sea bubble vent column (tops air up)
  seaVentAt(x, y, z) {
    const S = this.sea; if (!S) return false;
    for (const v of S.vents) if (Math.abs(x - v[0]) < 1.5 && Math.abs(z - v[2]) < 1.5 && y >= v[1] - 0.5 && y <= v[1] + 7) return true;
    return false;
  }
  // the open Sunken Sea: deep zone 3 water away from Port Coral's lagoon, where the swell pulls swimmers under
  seaOpen(x, z) {
    const S = this.sea; if (!S || x < 0 || z < 0 || x >= WORLD || z >= WORLD) return false;
    if (dist2(x, z, PC.x, PC.z) < SEA_RULES.lagoonR) return false;
    const c = this.colCache(Math.floor(x) >> 4, Math.floor(z) >> 4), i = (Math.floor(x) & 15) + (Math.floor(z) & 15) * 16;
    return c.zone[i] === 3 && c.lvl[i] > 0 && c.lvl[i] - c.h[i] >= 4 && !c.road[i] && c.rd[i] > 10 * 8;
  }
  // an old save standing in what is now deep water (outside any air) wakes in Port Coral: returns the spot, or null
  seaWake(x, y, z) {
    const S = this.sea; if (!S) return null;
    calcColumn(Math.floor(x), Math.floor(z), _w);
    if (_w.zone !== 3 || !_w.lvl || y > _w.lvl + 0.5 || this.seaAirAt(x, y + 1, z)) return null;
    return this.seaSpot(S.airs[0]);
  }
}
const _w = {};

// a sunken ship on its side: hull, broken mast, cargo spilled on the sand, coral growing over it
function seaWreck(set, x, y, z, alongX, r) {
  const P = (i, j, k, id) => (alongX ? set(x + i, y + k, z + j, id) : set(x + j, y + k, z + i, id));
  for (let i = -9; i <= 9; i++) {
    const hw = Math.abs(i) > 7 ? 1 : Math.abs(i) > 5 ? 2 : 3, broken = i > 2 && i < 5;
    for (let j = -hw; j <= hw; j++) {
      const side = Math.abs(j) === hw || Math.abs(i) === 9;
      if (!broken) P(i, j, 0, B.DARKPLANK);
      if (side && !broken) { P(i, j, 1, B.DARKPLANK); if (j > 0 || hash2(i, j, 197) > 0.4) P(i, j, 2, B.DARKPLANK); if (j > 0 && Math.abs(i) < 7) P(i, j, 3, B.PLANKS); }
    }
  }
  for (let k = 1; k <= 7; k++) P(-2 + (k > 4 ? 1 : 0), k > 4 ? 1 : 0, k, B.LOG); // the mast leans over
  for (let t = 0; t < 6; t++) P(-1 + t, 4 + (t >> 1), 0, B.LOG);
  P(-5, 0, 1, B.BARREL); P(-6, 1, 1, B.CRATE); P(6, -1, 1, B.CRATE); P(7, 5, 0, B.BARREL); P(-8, -4, 0, B.CRATE);
  P(0, -4, 0, r < 0.5 ? B.CORAL_PINK : B.CORAL_ORANGE); P(1, -4, 0, B.CORAL_PINK); P(5, 4, 0, B.SEAGLASS); P(-3, 0, 3, B.CORAL_ORANGE);
}
// sunken ruins: a ring of broken marble columns around a rune stone, an arch still standing
function seaRuin(set, x, y, z, r) {
  for (let i = -7; i <= 7; i++) for (let j = -7; j <= 7; j++) { const d = Math.hypot(i, j); if (d < 7.5 && hash2(x + i, z + j, 198) < 0.55) set(x + i, y - 1, z + j, d < 2 ? B.MARBLE : B.MOSSY); }
  for (let a = 0; a < 8; a++) {
    const an = a * Math.PI / 4 + r, X = Math.round(x + Math.cos(an) * 6), Z = Math.round(z + Math.sin(an) * 6), t = 1 + Math.floor(hash2(a, x, 199) * 5);
    for (let k = 0; k < t; k++) set(X, y + k, Z, k === t - 1 && t > 3 ? B.MOSSY : B.MARBLE);
    if (a === 2) { for (let k = 0; k < 6; k++) set(X, y + k, Z, B.MARBLE); }
  }
  set(x, y, z, B.RUNE_WATER); set(x + 1, y, z, B.CORAL_PINK); set(x - 2, y, z + 1, B.CORAL_ORANGE); set(x, y, z - 2, B.SEAGLASS);
}
