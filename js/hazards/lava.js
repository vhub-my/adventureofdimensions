// Adventure of Dimensions — lava bounce, safe wake-up and dry spawn spots for the Lava dimension (docs/WORLD_V6.md
// 4.1 and 20). Most of the Lava dimension is a lava sea, so falling in is common and must never be a disaster:
//   - LavaGuard: a hero who steps into lava without heat protection (Ember Ward Tonic, Magmaward Helm) is thrown back
//     to the last safe spot they stood on after 0.6 s, with one hit of 15% of max HP and a short burn. With heat
//     protection they wade as before (main.js: 1.3x in lava). main.js calls update() every frame from updatePlayer.
//   - wakeSpot(): a save whose hero stood where there is lava now (the lava sea of world v6) wakes at the town.
//   - drySpawn(): monster spawn spots in the Lava dimension are moved onto dry ground (causeways, islands).
import { calcColumn } from '../world.js';

export const BOUNCE = { WAIT: 0.6, DMG: 0.15, SAFE_EVERY: 0.2, SEARCH: 24 };

const _o = {};
// is this block column a place to stand: dry top, no lava within one block around (so a bounce never lands at the edge)
function dryAt(world, B, x, y, z) {
  const X = Math.floor(x), Z = Math.floor(z), Y = Math.floor(y);
  if (!world.solid(X, Y - 1, Z) || world.get(X, Y - 1, Z) === B.LAVA) return false;
  if (world.solid(X, Y, Z) || world.solid(X, Y + 1, Z)) return false;
  if (world.get(X, Y, Z) === B.LAVA) return false;
  for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { // the columns around: their top must not be lava (down to 4 below the feet)
    for (let yy = Y + 1; yy >= Y - 4; yy--) { const q = world.get(X + a, yy, Z + b); if (q === B.LAVA) return false; if (world.solid(X + a, yy, Z + b)) break; }
  }
  return true;
}
// the nearest standing spot without lava around (x, z), searching rings out to r blocks; [x, y, z] (feet) or null
export function nearestDry(world, B, x, z, r = BOUNCE.SEARCH) {
  for (let d = 0; d <= r; d++) {
    const n = Math.max(1, Math.round(d * 6.3)), a0 = (x * 7 + z * 3) % 6.28;
    for (let k = 0; k < n; k++) {
      const a = a0 + (k / n) * Math.PI * 2, X = Math.floor(x + Math.cos(a) * d), Z = Math.floor(z + Math.sin(a) * d);
      const y = world.surfaceY(X + 0.5, Z + 0.5); if (y < 1) continue;
      if (dryAt(world, B, X + 0.5, y + 1, Z + 0.5)) return [X + 0.5, y + 1, Z + 0.5];
    }
  }
  return null;
}

export class LavaGuard {
  // ctx: { P, world, B, heat() (heat protection), hurt(d) (environment damage), burn(t, d), teleport(x, y, z),
  //   fallback() -> [x, y, z] (the town of the zone), fx, sfx(name, o), say(key, msg, col) }
  constructor(ctx) { this.ctx = ctx; this.safe = null; this.prev = null; this.t = 0; this.inT = 0; this.bounces = 0; this.last = null; }
  // every frame; fl = the fluid at the hero's middle (main.js fluidAt), down = the hero is down
  update(dt, fl) {
    const c = this.ctx, P = c.P, B = c.B, inLava = fl === B.LAVA || c.world.get(Math.floor(P.pos.x), Math.floor(P.pos.y), Math.floor(P.pos.z)) === B.LAVA;
    // remember where the hero last stood safely (on solid ground, not next to lava)
    this.t -= dt;
    if (!inLava && P.onGround && this.t <= 0) {
      this.t = BOUNCE.SAFE_EVERY;
      if (dryAt(c.world, B, P.pos.x, P.pos.y + 0.05, P.pos.z)) {
        const p = [P.pos.x, Math.floor(P.pos.y + 0.05), P.pos.z];
        if (!this.safe || Math.hypot(p[0] - this.safe[0], p[2] - this.safe[2]) > 0.6) { this.prev = this.safe; this.safe = p; }
      }
    }
    if (!inLava || P.down || c.heat()) { this.inT = 0; return; }
    this.inT += dt;
    if (this.inT < BOUNCE.WAIT) return;
    this.inT = 0;
    this.bounce();
  }
  bounce() {
    const c = this.ctx, P = c.P, from = [P.pos.x, P.pos.y, P.pos.z];
    c.hurt(P.maxHp * BOUNCE.DMG); c.burn(0.6, Math.max(1, Math.round(P.maxHp * 0.02)));
    if (P.down) return;
    let to = this.safe;
    if (to && Math.hypot(to[0] - P.pos.x, to[2] - P.pos.z) > 60) to = null; // a safe spot from far away (a teleport since): look around instead
    if (to && !this.still(to)) to = this.prev && this.still(this.prev) ? this.prev : null;
    if (!to) to = nearestDry(c.world, c.B, P.pos.x, P.pos.z);
    if (!to) to = c.fallback();
    this.bounces++; this.last = { from, to: to.slice(), t: Date.now() };
    if (c.fx) { c.fx.burst({ x: from[0], y: from[1] + 0.6, z: from[2] }, 0xff6a1c, 16, 6); c.fx.ring(to[0], to[1], to[2], 1.6, 0xffb04c); }
    c.sfx('boom', { elem: 'fire' });
    c.teleport(to[0], to[1], to[2]);
    P.safeT = Math.max(P.safeT || 0, 1); // a moment to get your bearings
    c.say('lavabounce', 'Too hot! The lava threw you back. Stay on the causeways, or drink an Ember Ward Tonic to wade.', '#ff9a4c');
  }
  still(p) { const c = this.ctx; return dryAt(c.world, c.B, p[0], p[1], p[2]); }
}

// Where a hero saved at (x, y, z) wakes when that spot is in the lava now: [x, y, z] of the zone's town waystone, else
// null. Works before the chunks are built (calcColumn).
export function wakeSpot(world, x, y, z) {
  calcColumn(Math.floor(x), Math.floor(z), _o);
  if (!(_o.lvl > 0 && _o.fluid === 1 && y < _o.lvl + 1.5) || _o.flat) return null;
  const w = world.waystones.find((q) => q.id === 'camp' + _o.zone) || world.waystones.find((q) => q.id === 'camp7');
  return w ? [w.x + 1.5, w.y, w.z + 0.5, w.name] : null;
}

// A monster spawn spot in the Lava dimension: if (x, z) is lava, the first dry column on the same ring around the
// hero (hx, hz), turning both ways from the first angle; else (x, z) unchanged.
export function drySpawn(x, z, hx, hz) {
  calcColumn(Math.floor(x), Math.floor(z), _o);
  if (_o.zone !== 7 || !(_o.lvl > 0)) return [x, z];
  const d = Math.hypot(x - hx, z - hz), a0 = Math.atan2(x - hx, z - hz);
  for (let k = 1; k <= 30; k++) {
    const a = a0 + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 0.21, X = hx + Math.sin(a) * d, Z = hz + Math.cos(a) * d;
    calcColumn(Math.floor(X), Math.floor(Z), _o);
    if (!(_o.lvl > 0) && !_o.flat) return [X, Z];
  }
  return [x, z];
}
