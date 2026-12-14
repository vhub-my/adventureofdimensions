// Air and the Sunken Sea (docs/WORLD_V6.md 3 and 19). Split out of main.js updateSurvival: main.js keeps the potion
// timers, wings and heat (the Magma Heart / lava work hooks in there); this module owns air under water.
//  - air drains while the head is under water (15 s, 30 s with the Pearl); it refills at the surface and in air
//    pockets; the Abyss vents refill it fully, the sea-floor vents only top it up to half
//  - the open Sunken Sea pulls swimmers under (no breathing at the surface far from Port Coral), so a Bubble Brew
//    (or Diving Goggles) is needed to cross it; the lagoon around Port Coral and the road causeway stay calm
//  - the rescue bubble: drowning below 30% health carries the hero to the nearest air, once every 3 minutes
//  - Bubble Brews: 30 coins in Port Coral and at the Driftwood Bell kiosk, one free a day at the Bubble Tap
//  - phones load fewer chunks while deep under the sea (it is foggy down there anyway)
import { B } from './world/blocks.js';
import { SEA } from './world/layout.js';

export const SW_RULES = {
  rescueCd: 180, // seconds between rescue bubbles (the owner: once every 3 minutes)
  rescueHp: 0.3, // the bubble comes when drowning takes health below this
  ventFill: 0.5, // sea-floor vents top air up to this much
  brewPrice: 30,
  phoneDist: 3, // chunk radius on phones while under the open sea
  surfaceY: SEA + 1 - 1.55 - 0.35, // the swell keeps a hero's feet below this (the head stays under)
  arrowAir: 0.4, arrowBrew: 0.4, // the nearest-air arrow shows below these
};

// c: { P, world, SURV, airMax, canBreathe, effects, effTotal, toast, sayOnce, sfx, burst(x, y, z, col, n, s), fluidAt, envHurt, teleport, isTouch,
//      zone(), alive(), addItem(id, n) (true when the bag is full), dayKey(), viewYaw(), cev(k) }
export function createSurvival(c) {
  const { P, world, SURV } = c;
  const st = { bubbleAt: 0, tapDay: -1, vd0: world.viewDist, vd: world.viewDist, visT: 0, near: null, nearT: 0, sea: false, pulled: false, brewHalf: false, brew20: false };
  const inSea = () => !!world.sea && c.zone() === 3;
  const rescueLeft = () => Math.max(0, SW_RULES.rescueCd - (Date.now() - st.bubbleAt) / 1000);
  const dirWord = (n) => {
    if (!n) return '';
    const vy = c.viewYaw(), dx = n.ax - P.pos.x, dz = n.az - P.pos.z, f = -Math.sin(vy) * dx - Math.cos(vy) * dz, r = Math.cos(vy) * dx - Math.sin(vy) * dz;
    const a = Math.atan2(r, f) * 180 / Math.PI;
    return Math.abs(a) < 35 ? 'ahead' : Math.abs(a) > 145 ? 'behind you' : a > 0 ? 'to your right' : 'to your left';
  };
  const nearTxt = (n) => (n ? `${n.name}, ${Math.round(n.d)} m ${dirWord(n)}` : 'Port Coral');

  // the rescue bubble: lifts a drowning hero to the nearest air
  function rescue() {
    const n = world.nearestAir(P.pos.x, P.pos.y, P.pos.z); if (!n) return false;
    st.bubbleAt = Date.now();
    c.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0x9fe0ff, 18, 4);
    c.teleport(n.x, n.y, n.z);
    P.safeT = Math.max(P.safeT || 0, 3); SURV.air = c.airMax(); SURV.hurtT = 0;
    c.burst(P.pos.x, P.pos.y + 1, P.pos.z, 0x9fe0ff, 18, 4);
    c.sfx.coin();
    c.toast(`Rescue bubble! You are safe in ${n.name}. It comes only once every 3 minutes.`, '#9fe0ff');
    c.cev && c.cev('seaRescue');
    return true;
  }

  // air, every frame (main.js updateSurvival). Returns whether the head is under water.
  function water(dt) {
    const under = c.fluidAt(P.pos.x, P.pos.y + 1.55, P.pos.z) === B.WATER;
    const abyssVent = under && !!(world.inVent && world.inVent(P.pos.x, P.pos.y + 1, P.pos.z));
    const seaVent = under && !abyssVent && !!(world.seaVentAt && world.seaVentAt(P.pos.x, P.pos.y + 1, P.pos.z));
    const vent = abyssVent || seaVent;
    SURV.under = under; st.sea = inSea();
    if (vent && !SURV.vent) {
      c.toast(seaVent ? 'Bubble vent: a few gulps of air (up to half). Keep going to the next air bell!' : 'Bubble vent: you breathe the bubbles!', '#9fe0ff'); c.sfx.coin();
    }
    SURV.vent = vent;
    const am = c.airMax(), breathe = c.canBreathe();
    if (!under || abyssVent) { SURV.air = Math.min(am, SURV.air + dt * (abyssVent ? 8 : 6)); SURV.hurtT = 0; }
    else if (seaVent) { if (SURV.air < am * SW_RULES.ventFill) SURV.air = Math.min(am * SW_RULES.ventFill, SURV.air + dt * 8); SURV.hurtT = 0; }
    else if (!breathe && c.alive()) {
      const was = SURV.air; SURV.air = Math.max(0, SURV.air - dt);
      if (was > am * 0.34 && SURV.air <= am * 0.34) {
        if (st.sea) { const n = world.nearestAir(P.pos.x, P.pos.y, P.pos.z); c.sayOnce('air', `Running out of air! Nearest air: ${nearTxt(n)}. Or drink a Bubble Brew!`, '#ff9080', 8); }
        else c.sayOnce('air', 'Running out of air: swim up!', '#ff9080', 8);
      }
      if (SURV.air <= 0) {
        SURV.hurtT -= dt;
        if (SURV.hurtT <= 0) {
          SURV.hurtT = 1; c.envHurt(P.maxHp * 0.12, 'air');
          if (st.sea && P.hp > 0 && P.hp < P.maxHp * SW_RULES.rescueHp && !P.down && rescueLeft() <= 0 && rescue()) return false;
          c.sayOnce('drown', st.sea ? 'No air left! Drink a Bubble Brew or get to an air bell!' : 'No air left! Swim up, drink a Bubble Brew or wear Diving Goggles!', '#ff9080', 4);
        }
      }
    }
    // the Bubble Brew running low out in the sea: say where the nearest air is
    const left = c.effects.breath || 0, tot = c.effTotal.breath || 0;
    if (left <= 0) { st.brewHalf = st.brew20 = false; }
    else if (st.sea && under && tot > 0) {
      if (!st.brewHalf && left <= tot * 0.5) { st.brewHalf = true; c.toast(`Bubble Brew half gone. Nearest air: ${nearTxt(world.nearestAir(P.pos.x, P.pos.y, P.pos.z))}.`, '#9fe0ff'); }
      if (!st.brew20 && left <= 20 && left > 10) { st.brew20 = true; c.toast(`Bubble Brew: 20 seconds left! Head for ${nearTxt(world.nearestAir(P.pos.x, P.pos.y, P.pos.z))}.`, '#ffd75e'); c.sfx.error(); }
      if (left > tot * 0.5) st.brewHalf = false;
      if (left > 20) st.brew20 = false;
    }
    // the nearest air (for the HUD arrow), a few times a second
    if ((st.nearT -= dt) <= 0) { st.nearT = 0.25; st.near = st.sea && (under || left > 0) ? world.nearestAir(P.pos.x, P.pos.y, P.pos.z) : null; }
    view(dt, under);
    return under;
  }

  // the open sea's swell (called from the swim branch of the hero's movement, after the swim velocity is set)
  function swim(fl) {
    if (fl !== B.WATER || !world.seaOpen || c.canBreathe()) { st.pulled = false; return; }
    if (!world.seaOpen(P.pos.x, P.pos.z)) { st.pulled = false; return; }
    if (P.pos.y > SW_RULES.surfaceY) {
      P.vel.y = Math.min(P.vel.y, -1.4);
      if (!st.pulled) { st.pulled = true; c.sayOnce('swell', 'The deep swell pulls you under! Out here you need a Bubble Brew (or Diving Goggles) to breathe.', '#9fe0ff', 30); }
    } else st.pulled = false;
  }

  // phones: a shorter chunk radius deep under the open sea, far chunks hidden (the fog hides them anyway)
  function view(dt, under) {
    if (!c.isTouch) return;
    const base = world.viewBase || st.vd0, want = under && st.sea && P.pos.y < SEA - 3 ? Math.min(base, SW_RULES.phoneDist) : base;
    if (want !== st.vd) { st.vd = want; world.viewDist = want; world.lastC = null; st.visT = 0; }
    if ((st.visT -= dt) > 0) return;
    st.visT = 0.5;
    const ccx = Math.floor(P.pos.x) >> 4, ccz = Math.floor(P.pos.z) >> 4, r2 = (st.vd + 0.5) * (st.vd + 0.5) + 2, all = st.vd >= (world.viewBase || st.vd0);
    for (const ch of world.chunks.values()) {
      const dx = ch.cx - ccx, dz = ch.cz - ccz, v = all || dx * dx + dz * dz <= r2;
      if (ch.mesh) ch.mesh.visible = v; if (ch.water) ch.water.visible = v;
    }
  }

  // what the HUD shows (ui.js: the air bar, the brew line, the nearest-air arrow)
  function meters(m) {
    const left = c.effects.breath || 0, tot = c.effTotal.breath || left;
    const air = m.air;
    const brew = left > 0 ? { left, frac: tot ? left / tot : 1 } : null;
    let near = null;
    const n = st.near;
    if (n && n.d > 2 && ((air != null && air < SW_RULES.arrowAir && SURV.under) || (brew && brew.frac < SW_RULES.arrowBrew))) {
      const vy = c.viewYaw(), dx = n.ax - P.pos.x, dz = n.az - P.pos.z;
      near = { name: n.name, d: Math.round(n.d), ang: Math.atan2(Math.cos(vy) * dx - Math.sin(vy) * dz, -Math.sin(vy) * dx - Math.cos(vy) * dz) };
    }
    m.sea = { on: st.sea && (SURV.under || !!brew || air != null), brew, near, rescue: Math.ceil(rescueLeft()), under: SURV.under };
    return m;
  }

  // the Bubble Tap (Port Coral, one free brew a day) and the brew kiosks (Driftwood Bell)
  function interact(add) {
    const S = world.sea; if (!S) return;
    const t = S.tap;
    if (t) add(t.x, t.y, t.z, 2.6, st.tapDay === c.dayKey() ? 'Bubble Tap (come back tomorrow)' : 'Bubble Tap: a free Bubble Brew today', 'BREW', () => {
      if (st.tapDay === c.dayKey()) { c.toast('The Bubble Tap gives one free Bubble Brew a day. Come back tomorrow, or buy one for 30 coins.', '#9fe0ff'); c.sfx.error(); return; }
      if (c.addItem('potion_breath', 1)) { c.toast('Your bag is full'); c.sfx.error(); return; }
      st.tapDay = c.dayKey(); c.sfx.coin(); c.toast('The Bubble Tap fills a Bubble Brew for you. Drink it before you dive!', '#9fe0ff');
    });
    for (const k of S.kiosks || []) add(k.x, k.y, k.z, 2.6, `Buy a Bubble Brew (${SW_RULES.brewPrice} coins)`, 'BUY', () => {
      if (P.coins < SW_RULES.brewPrice) { c.toast(`A Bubble Brew costs ${SW_RULES.brewPrice} coins — you have ${P.coins}.`, '#ffb0a0'); c.sfx.error(); return; }
      if (c.addItem('potion_breath', 1)) { c.toast('Your bag is full'); c.sfx.error(); return; }
      P.coins -= SW_RULES.brewPrice; c.sfx.coin(); c.toast('One Bubble Brew, fresh from the kiosk!', '#9fe0ff');
    });
  }

  // an old save standing in what is now deep water wakes safely in Port Coral (main.js applySave says so)
  function wake() {
    if (!world.seaWake) return false;
    const s = world.seaWake(P.pos.x, P.pos.y, P.pos.z); if (!s) return false;
    P.pos.set(s.x, s.y, s.z); P.vel.set(0, 0, 0); SURV.air = c.airMax();
    return true;
  }

  return {
    water, swim, meters, interact, wake, rescue, rescueLeft,
    save: () => ({ b: st.bubbleAt, t: st.tapDay }),
    load: (o) => { st.bubbleAt = o && +o.b ? Math.min(+o.b, Date.now()) : 0; st.tapDay = o && o.t != null ? +o.t : -1; },
    get state() { return st; },
  };
}
