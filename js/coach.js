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

export class Coach {
  constructor() { this.cur = null; this.later = {}; this.goal = null; }
  // returns { lesson, fresh: [lessons just finished after being shown] }
  check(c, now) {
    const P = c.P, tips = P.tips || (P.tips = {}), fresh = [];
    let pick = null;
    for (const L of LESSONS) {
      if (tips['c_' + L.id]) continue;
      const shown = !!tips['s_' + L.id];
      let isDone = false; try { isDone = L.done(c, shown); } catch (e) { isDone = false; }
      if (isDone) { tips['c_' + L.id] = 1; if (shown) fresh.push(L); continue; }
      if (pick || (this.later[L.id] || 0) > now) continue;
      let rd = false; try { rd = L.ready(c); } catch (e) { rd = false; }
      if (rd) pick = L;
    }
    if (c.fighting || c.training) pick = null;
    if (pick) tips['s_' + pick.id] = 1;
    if (this.cur !== pick) this.goal = null;
    this.cur = pick;
    return { lesson: pick, fresh };
  }
  snooze(now) { if (this.cur) { this.later[this.cur.id] = now + 600000; this.cur = null; this.goal = null; } }
}
