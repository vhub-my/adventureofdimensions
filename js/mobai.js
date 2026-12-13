// Monster leash (docs/WORLD_V6.md section 9): monsters give up a chase, walk home, heal and leave the hero alone
// for a while, so running away works. main.js updateMob / spawnMobs call these; the client that owns a monster
// (m.mine) runs them, the others see the result through the normal monster sync (position, hp).
//
// One table, by monster kind:
//   r      leash radius from home (night: rNight); past it the monster turns back
//   far    give up when the nearest hero is farther than this
//   chase  give up after chasing this long without a hit either way (hero hit, or monster hit)
//   heal   share of max HP healed per second while walking home (small monsters)
//   calm   seconds a monster that gave up ignores heroes (it fights back at once if hit)
//   homeMax walking home longer than this: it fades away (small) or blinks home (big, main.js blinkHome)
//   fullHeal mini bosses: full heal after this long at home with no hero within quietR
export const LEASH = {
  mob: { r: 32, rNight: 40, far: 20, chase: 8, heal: 0.2, calm: 6, homeSpd: 1.2, homeMax: 10, homeR: 3 },
  mini: { r: 25, far: 30, chase: 15, calm: 6, fullHeal: 8, quietR: 26 },
};
// spawning while a hero runs: no new monster near a spot where one just gave up, none ahead of a fast hero,
// and a hero on a mount is only noticed by monsters very close by
// graceR / graceT: no spawn this close to where a monster gave up, for this long (small, so the fields stay busy)
// minD / maxD: wild spawns this far from the hero; seeR: a wild monster notices a hero this close; prowlR: an idle one
// drifts towards a hero this close; idleR / idleT: idle this far from every hero for this long, it makes room;
// fleeT: for this long after a chase, spawns stay out of the cone ahead of a running hero (running away works)
export const SPAWN = { graceR: 16, graceT: 5, fastSpd: 5, coneCos: Math.SQRT1_2, mountedAggro: 6, minD: 16, maxD: 30, seeR: 20, prowlR: 36, idleR: 38, idleT: 25, fleeT: 8 };

// which monsters follow the small-monster rules: wild ones only (not story waves, rift or arena monsters,
// practice dummies, decoys or the children a boss splits off)
export function leashKind(m, arenaZone) {
  if (m.practice || m.synDummy || m.bound || m.rift || m.stage || m.child || m.def.decoy || m.zone === arenaZone) return null;
  if (m.kind === 'mob') return LEASH.mob;
  if (m.kind === 'mini') return LEASH.mini;
  return null; // guardians, titans, rift horrors, arena bosses: their arenas hold them (main.js)
}

// the hero's own speed, measured from position changes (P.vel does not include mounts and knockback the same way)
const hero = { x: 0, z: 0, vx: 0, vz: 0, ok: false };
export function trackHero(pos, dt) {
  if (!hero.ok || dt <= 0 || dt > 0.5) { hero.x = pos.x; hero.z = pos.z; hero.vx = hero.vz = 0; hero.ok = true; return; }
  const vx = (pos.x - hero.x) / dt, vz = (pos.z - hero.z) / dt, k = Math.min(1, dt * 4);
  if (Math.hypot(vx, vz) > 40) { hero.vx = hero.vz = 0; } // a teleport
  else { hero.vx += (vx - hero.vx) * k; hero.vz += (vz - hero.vz) * k; }
  hero.x = pos.x; hero.z = pos.z;
}
export const heroSpeed = () => Math.hypot(hero.vx, hero.vz);
export const heroHeading = () => Math.atan2(hero.vx, hero.vz); // the angle main.js uses (x = sin, z = cos)

const grace = []; // { x, z, until }
let giveUpT = -99; // when a monster last gave up a chase: for SPAWN.fleeT after it, the field stays calm (no prowling, short sight)
export const fleeing = (now) => now - giveUpT < SPAWN.fleeT;
export function noteGiveUp(x, z, now) {
  giveUpT = now;
  for (let i = grace.length - 1; i >= 0; i--) if (grace[i].until < now) grace.splice(i, 1);
  if (grace.length < 16) grace.push({ x, z, until: now + SPAWN.graceT });
}
// may a wild monster appear at (x, z) now? hx / hz: the hero spawning it
export let spawnWhy = ''; // why the last spawnAllowed said no: 'grace' or 'ahead' (main.js SPN counts them)
// fleeing: a monster is chasing the hero; only then is the cone ahead kept clear, so running away works
export function spawnAllowed(x, z, hx, hz, now, fleeing = true) {
  for (const g of grace) if (g.until > now && Math.hypot(x - g.x, z - g.z) < SPAWN.graceR) { spawnWhy = 'grace'; return false; }
  const s = heroSpeed();
  if (fleeing && s > SPAWN.fastSpd) {
    const dx = x - hx, dz = z - hz, l = Math.hypot(dx, dz) || 1;
    if ((dx * hero.vx + dz * hero.vz) / (l * s) > SPAWN.coneCos) { spawnWhy = 'ahead'; return false; } // inside the 90 degree cone ahead
  }
  return true;
}
export function resetSpawnGrace() { grace.length = 0; hero.ok = false; giveUpT = -99; }

// a monster saw a fight this moment (it hit a hero, or a hero / pet hit it)
export function engaged(m, now) { m.engT = now; }

// Called every frame for a monster this client owns, before it picks a target.
//   t / td: the hero it would chase and the distance; night: night time; now: game time
// Returns 'fade' when a small monster walking home for too long should vanish; otherwise null.
// Sets m.aggro = false and m.ret (walking home) when it gives up; m.calmUntil keeps it calm for a while.
export function leashTick(m, L, td, night, now, dt) {
  if (!L) return null;
  const homeD = Math.hypot(m.pos.x - m.home.x, m.pos.z - m.home.z);
  if (m.aggro) {
    if (m.ret || m.mend) { m.ret = 0; m.mend = 0; m.engT = now; } // hit while walking home: it fights back
    if (m.chaseT0 == null) { m.chaseT0 = now; if (m.engT == null || m.engT < now - 1) m.engT = now; }
    const R = night && L.rNight ? L.rNight : L.r;
    const tired = now - Math.max(m.engT ?? now, m.chaseT0) > L.chase;
    // past the leash radius it turns back once the blows stop for a moment (a fight in progress is not cut off)
    const leashed = L === LEASH.mob && homeD > R && now - (m.engT ?? 0) > 2;
    if (td > L.far || tired || leashed) { giveUp(m, L, now); return null; }
    return null;
  }
  m.chaseT0 = null;
  if (m.mend) { // healing after a give-up, on the way home and at home, until full or hit again
    if (m.hp < m.maxHp) { const h = m.maxHp * L.heal * dt; m.hp = Math.min(m.maxHp, m.hp + h); m.healAcc = (m.healAcc || 0) + h; } else m.mend = 0;
  }
  if (m.ret) {
    m.retT = (m.retT || 0) + dt;
    if (homeD < (L.homeR || 3)) { m.ret = 0; m.retT = 0; }
    else if (L.homeMax && m.retT > L.homeMax) return 'fade';
  }
  return null;
}
function giveUp(m, L, now) {
  m.aggro = false; m.retT = 0; m.chaseT0 = null; m.tgtY = null;
  m.calmUntil = now + L.calm; m.gaveUp = (m.gaveUp || 0) + 1;
  if (L === LEASH.mini) m.homing = 1e-3; // main.js walks big monsters home (and blinks them if the way is blocked)
  else { m.ret = 1; m.mend = L.heal ? 1 : 0; }
  noteGiveUp(m.pos.x, m.pos.z, now);
}
// may this monster start a chase on its own (it always fights back when hit)?
export const calm = (m, now) => m.calmUntil != null && now < m.calmUntil;
// heading home for a small monster that gave up: [dx, dz, speed factor] or null
export function homeStep(m) {
  if (!m.ret) return null;
  const hx = m.home.x - m.pos.x, hz = m.home.z - m.pos.z, l = Math.hypot(hx, hz) || 1;
  return [hx / l, hz / l, LEASH.mob.homeSpd];
}
// mini bosses: full heal once nobody has come within quietR for fullHeal seconds
export function quietHeal(m, L, nearD, dt) {
  if (!L || !L.fullHeal || m.aggro || m.hp >= m.maxHp) { m.quietT = 0; return false; }
  if (nearD < L.quietR) { m.quietT = 0; return false; }
  m.quietT = (m.quietT || 0) + dt;
  if (m.quietT < L.fullHeal) return false;
  m.quietT = 0; m.hp = m.maxHp; return true;
}
// green numbers for healing: returns the whole amount to show (once per second), or 0
export function healShown(m, dt) {
  m.healShowT = (m.healShowT || 0) + dt;
  if (m.healShowT < 1 || !(m.healAcc >= 1)) return 0;
  const v = Math.round(m.healAcc); m.healAcc = 0; m.healShowT = 0; return v;
}
