// The coach: walks every hero once through each way of growing stronger, the first time it becomes possible:
// wearing stronger gear, skills and talents, a charm, the smith, the Companion (adopt and train), switching
// element, riding a mount, the wings (double jump, glide, fly) and the Wingwright, and waystone travel.
//
// One lesson shows at a time, in a small card under the quest box: what to do and a "Show me" button (it opens the
// right page, or points the quest arrow at the person to visit). A lesson is done when the hero has really done it
// once; it then never shows again (P.tips['c_<id>'] = 1). Things a hero already did before the coach existed are
// marked done quietly. "Later" hides a lesson for 10 minutes.
//
// main.js gives a ctx each check: { P, ST, better (gear list), did(k), spot(key) -> [x,y,z] | null, merchant() ->
// [x,y,z,name], waystone() -> [x,y,z,name], canEnhance, petTrainable, wingTier, linkedWays, fighting, training }

export const LESSONS = [
  { id: 'equip', icon: '▲', title: 'Stronger gear!', text: 'Open the Bag and tap ★ Equip best.',
    ready: (c) => c.better.length > 0, done: (c, shown) => shown && c.better.length === 0, show: 'bag' },
  { id: 'skill', icon: '★', title: 'Train a skill', text: 'You have SP: open Skills and power up a skill.',
    ready: (c) => c.skillUp, done: (c) => c.P.skills.some((r) => r >= 2), show: 'skills' },
  { id: 'talent', icon: '✚', title: 'Pick a talent', text: 'Spend SP on a talent like Vitality or Power, in Skills.',
    ready: (c) => c.P.sp >= 1 && c.P.level >= 3, done: (c) => Object.values(c.P.passives).some((r) => r > 0), show: 'skills' },
  { id: 'charm', icon: '◎', title: 'Wear a charm', text: 'Buy a charm from a merchant and wear it for extra power.',
    ready: (c) => c.P.level >= 2 && !c.P.equip.accessory && c.P.coins >= 100, done: (c) => !!c.P.equip.accessory, show: 'merchant' },
  { id: 'smith', icon: '⚒', title: 'Upgrade your gear', text: 'Brenna the Smith (Valley City) upgrades gear with ore and coins.',
    ready: (c) => c.canEnhance, done: (c) => ['weapon', 'armor'].some((s) => c.P.equip[s] && c.P.equip[s].enh > 0), show: 'smith' },
  { id: 'pet', icon: '🥚', title: 'A Companion is waiting', text: 'An egg at the Companion Grove (Valley City) wants to choose you!',
    ready: (c) => !c.P.pet && (c.P.bosses[0] || 0) > 0, done: (c) => !!c.P.pet, show: 'petkeeper' },
  { id: 'pettrain', icon: '🐾', title: 'Train your Companion', text: 'Train together at the ring in the Companion Grove.',
    ready: (c) => !!c.P.pet && !(c.P.pet.trains > 0) && c.petTrainable, done: (c) => !!c.P.pet && c.P.pet.trains > 0, show: 'petRing' },
  { id: 'elem', icon: '◆', title: 'Switch element', text: 'Tap the element button (Tab) to change element.',
    ready: (c) => c.P.elems.length >= 2, done: (c) => c.did('elem'), show: 'elemBtn' },
  { id: 'ride', icon: '🐎', title: 'Ride your mount', text: 'Tap RIDE (or press H) to ride your mount: much faster!',
    ready: (c) => c.P.mounts.length > 0, done: (c) => c.did('ride'), show: 'tMount' },
  { id: 'djump', icon: '🪽', title: 'Use your wings', text: 'Press JUMP again in the air to double jump.',
    ready: (c) => c.wingTier >= 1, done: (c) => c.did('djump'), show: 'jump' },
  { id: 'wing2', icon: '🪽', title: 'Grow your wings', text: 'Aeris the Wingwright (Valley City) can make them glide.',
    ready: (c) => c.P.level >= 50 && c.wingTier === 1, done: (c) => c.wingTier >= 2, show: 'wingwright' },
  { id: 'glide', icon: '🪽', title: 'Glide', text: 'Jump from up high and hold JUMP while falling.',
    ready: (c) => c.wingTier >= 2, done: (c) => c.did('glide'), show: 'jump' },
  { id: 'wing3', icon: '🪽', title: 'Wings that fly', text: 'Aeris the Wingwright (Valley City) can make them fly.',
    ready: (c) => c.P.level >= 70 && c.wingTier === 2, done: (c) => c.wingTier >= 3, show: 'wingwright' },
  { id: 'fly', icon: '🪽', title: 'Fly!', text: 'Press JUMP three times to take off, hold JUMP to rise.',
    ready: (c) => c.wingTier >= 3, done: (c) => c.did('fly'), show: 'jump' },
  { id: 'travel', icon: '💠', title: 'Travel by waystone', text: 'Touch a waystone to jump to any other awake one.',
    ready: (c) => c.linkedWays >= 2, done: (c) => c.did('travel'), show: 'waystone' },
];

// When the card shows (so it helps new heroes and stays out of the way of experienced ones):
// - only in a safe place (Valley City or a camp), after standing there a moment, never while fighting or in a menu;
// - once per visit: it hides by itself after a while (30 s for new heroes, 12 s for experienced ones) and comes back
//   only on a later visit, at least 4 minutes on;
// - a lesson shown on 5 visits (2 for experienced heroes) without being done retires quietly: the hero has seen it;
// - "Later" retires the lesson for 30 minutes and counts as a visit;
// - experienced heroes (level 15+, or 5 lessons already done) skip "Stronger gear" (the ▲ on the Bag says it already).
const SETTLE = 2000, VISIT_GAP = 240000, SNOOZE = 1800000;
export class Coach {
  constructor() { this.cur = null; this.later = {}; this.goal = null; this.safeT = 0; this.showT = 0; this.visitDone = false; this.lastShow = {}; }
  expert(P) { const t = P.tips || {}; return P.level >= 15 || LESSONS.filter((L) => t['c_' + L.id]).length >= 5; }
  // returns { lesson: the lesson to show now (or null), fresh: [lessons just finished after being shown] }
  check(c, now, safe = true) {
    const P = c.P, tips = P.tips || (P.tips = {}), fresh = [], ex = this.expert(P);
    let pick = null;
    for (const L of LESSONS) {
      if (tips['c_' + L.id]) continue;
      const shown = !!tips['s_' + L.id];
      let isDone = false; try { isDone = L.done(c, shown); } catch (e) { isDone = false; }
      if (isDone) { tips['c_' + L.id] = 1; if (shown) fresh.push(L); continue; }
      if (pick || (this.later[L.id] || 0) > now) continue;
      if (ex && L.id === 'equip') continue;
      if ((tips['n_' + L.id] || 0) >= (ex ? 2 : 5)) { tips['c_' + L.id] = 1; continue; } // seen enough: retire quietly
      let rd = false; try { rd = L.ready(c); } catch (e) { rd = false; }
      if (rd) pick = L;
    }
    // visits: the clock starts when the hero comes into a safe place
    if (!safe) { if (this.safeT) { this.safeT = 0; this.visitDone = false; } pick = null; }
    else if (!this.safeT) this.safeT = now;
    if (pick && (c.fighting || c.training || c.busy || now - this.safeT < SETTLE || this.visitDone)) pick = null;
    if (pick && this.cur !== pick && (now - (this.lastShow[pick.id] || 0)) < VISIT_GAP) pick = null;
    if (pick && this.cur !== pick) { // a new showing
      tips['s_' + pick.id] = 1; tips['n_' + pick.id] = (tips['n_' + pick.id] || 0) + 1; this.lastShow[pick.id] = now; this.showT = now;
    }
    if (pick && now - this.showT > (ex ? 12000 : 30000)) { this.visitDone = true; pick = null; } // shown long enough for this visit
    if (this.goal && (tips['c_' + this.goal.id] || (pick && pick.id !== this.goal.id))) this.goal = null; // the arrow stays while the card hides
    this.cur = pick;
    return { lesson: pick, fresh };
  }
  snooze(now) { if (this.cur) { this.later[this.cur.id] = now + SNOOZE; this.cur = null; this.visitDone = true; } }
}
