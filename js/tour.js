// The tour: a big bouncing gold arrow with a speech bubble that points at the button to tap next, for brand-new
// heroes. Two parts:
//   - the city tour, while the training quests run and just after: Skills (rank up, close), ROLL, the Bag (Wardrobe,
//     Equip best, close), the map (City / World tabs, Me, close), then the Menu, the Journal and the first sticker;
//   - the first hunt outside the walls (the 'firstHunt' story step): POWER attack, ROLL to dodge, HEAL potion, and
//     picking up coins and items, then a look in the Bag. Its monsters are weaker (main.js: huntEasy) until it ends.
//
// Each step: { id, sel: css selector or () => element, text, when?: (c) => bool (step can start now),
//   done: (c) => bool (step finished), look?: seconds (a "look here" step that finishes by itself), tap?: true (a tap on
//   the target finishes it) }. A chain runs its steps in order; a finished chain is remembered in P.tips['tr_<id>'].
// main.js calls tick(ctx) a few times a second, with ctx = { P, step (quest step), ui (open panel or ''), map (bool),
//   menu (bool), touch, did(k), hunt (bool: the first hunt is on), hurt (hp fraction), loot (bool: loot lying near) }.

const $ = (id) => document.getElementById(id);
const vis = (e) => { if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false; const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth; };
const q = (sel) => () => [...document.querySelectorAll(sel)].find(vis) || null;
const tileOf = (re) => () => [...document.querySelectorAll('#gameMenu button.gt')].find((b) => vis(b) && re.test(b.textContent)) || null;
// like q(), but scrolls a match that sits outside its scrolling list into view first
const qScroll = (sel) => () => { const e = document.querySelector(sel); if (!e) return null; if (!vis(e) || e.getBoundingClientRect().bottom > innerHeight - 20) e.scrollIntoView({ block: 'center' }); return vis(e) ? e : null; };
const btnText = (root, re) => () => [...document.querySelectorAll(root + ' button')].find((b) => vis(b) && !b.disabled && re.test(b.textContent)) || null;

// Steps are checked in order every tick: the first one not done (and whose `when` holds) is pointed at. done() mostly
// reads the live state, so a hero who closes a page too early is simply shown the way back. Steps marked keep (taps,
// "look here" steps, things done once) stay done once done: c.f('chain.step').
export const CHAINS = [
  { id: 'skills', when: (c) => c.step && c.step.type === 'do' && c.step.what === 'skill', steps: [
    { id: 'open', sel: q('#bSkills'), text: 'Tap Skills', done: (c) => c.ui === 'skills' || c.trained },
    { id: 'rank', sel: btnText('#panel', /Rank up/), text: 'Tap to make your skill stronger!', done: (c) => c.trained },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.trained && c.ui !== 'skills' },
  ] },
  { id: 'roll', when: (c) => c.touch && c.step && c.step.type === 'do' && c.step.what === 'roll', steps: [
    { id: 'roll', sel: q('#tDodge'), text: 'Tap ROLL to dodge!', done: (c) => !(c.step && c.step.what === 'roll') },
  ] },
  { id: 'bag', when: (c) => c.step && c.step.type === 'do' && c.step.what === 'equip', steps: [
    { id: 'open', sel: q('#bBag'), text: 'Tap Bag', done: (c) => c.ui === 'bag' || c.ui === 'style' || (c.armour && c.f('bag.wardrobe')) },
    { id: 'wardrobe', sel: q('#panel .wd-open'), text: 'Your Wardrobe! Change your look at your home', look: 4, tap: true, keep: true },
    { id: 'back', sel: btnText('#panel', /Back to bag/), text: 'Tap to go back to your Bag', when: (c) => c.ui === 'style', optional: true },
    { id: 'equip', sel: q('#panel .best-btn'), text: 'Tap ★ Equip best to put on your armour', done: (c) => c.armour },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.armour && !c.ui },
  ] },
  { id: 'map', when: (c) => c.step && c.step.type === 'do' && c.step.what === 'map', steps: [
    { id: 'open', sel: q('#mini'), text: 'Tap the map', done: (c) => c.map || c.f('map.me') },
    { id: 'world', sel: q('#mapTabWorld'), text: 'Tap World to see all the lands', tap: true, keep: true },
    { id: 'city', sel: q('#mapTabCity'), text: 'Tap City to see the city', tap: true, keep: true },
    { id: 'me', sel: q('#mapCenter'), text: 'Tap Me to find yourself', tap: true, keep: true },
    { id: 'close', sel: q('#bMapClose'), text: 'Tap to close the map', done: (c) => !c.map },
  ] },
  { id: 'journal', when: (c) => c.step && c.step.id === 'firstHunt' && c.inCity && !c.hunt, steps: [
    { id: 'menu', sel: q('#bPause'), text: 'Tap Menu', done: (c) => c.menu || c.ui === 'journal' || c.f('journal.sticker') },
    { id: 'journal', sel: tileOf(/Journal/), text: 'Tap your Journal', done: (c) => c.ui === 'journal' || c.f('journal.sticker') },
    { id: 'sticker', sel: qScroll('#panel .stk.ready button'), text: 'Your first sticker! Tap Collect!', keep: true, done: (c) => c.stickers > 0 },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => !c.ui && !c.menu },
  ] },
  // first shopping trip, once the hero has coins for a potion and a charm: walk to the merchant (gold arrow), buy both,
  // then wear the charm
  { id: 'shop', when: (c) => c.shopReady, steps: [
    { id: 'go', sel: null, goal: 'merchant', text: 'You have coins! Visit the merchant to buy a potion and your first charm. Follow the gold arrow!', done: (c) => c.ui === 'shop' || (c.did('buypot') && c.did('buyacc')) },
    { id: 'pot', sel: (c) => c.cellOf('potion'), text: 'Tap a potion', done: (c) => c.did('buypot') || c.selKind() === 'potion' },
    { id: 'buypot', sel: btnText('#panel', /^Buy ·/), text: 'Tap Buy: potions heal you in a fight', done: (c) => c.did('buypot') },
    { id: 'charm', sel: (c) => c.cellOf('charm'), text: 'Now tap a charm: it gives you extra power', done: (c) => c.did('buyacc') || c.selKind() === 'charm' },
    { id: 'buyacc', sel: btnText('#panel', /^Buy ·/), text: 'Tap Buy', done: (c) => c.did('buyacc') },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.ui !== 'shop' },
    { id: 'bag', sel: q('#bBag'), text: 'Tap Bag to wear your charm', done: (c) => c.ui === 'bag' || c.charm },
    { id: 'equip', sel: q('#panel .best-btn'), text: 'Tap ★ Equip best to wear your charm', done: (c) => c.charm },
    { id: 'close2', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.charm && !c.ui },
  ] },
  // the first upgrade at the smith, once the hero has the coins and ore for it
  { id: 'smith', when: (c) => c.smithReady, steps: [
    { id: 'go', sel: null, goal: 'smith', text: 'You can make your gear stronger! Visit Brenna the Smith. Follow the gold arrow!', done: (c) => c.ui === 'smith' || c.enhanced },
    { id: 'up', sel: btnText('#panel', /^Enhance to/), text: 'Tap Enhance: stronger gear! Your armour can be enhanced too', done: (c) => c.enhanced },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.enhanced && c.ui !== 'smith' },
  ] },
  // the first hunt outside the walls (weaker monsters while it runs)
  { id: 'hunt', when: (c) => c.hunt, steps: [
    { id: 'pow', sel: q('#tPow'), text: 'Hold POWER, then let go: a mighty hit!', desk: 'Hold the right mouse button, then let go: a mighty hit!', done: (c) => c.did('hpow') },
    { id: 'roll', sel: q('#tDodge'), text: 'Monsters hit back! Tap ROLL to dodge away', desk: 'Monsters hit back! Press C to roll away', done: (c) => c.did('hroll') },
    { id: 'pot', sel: q('#tPot'), text: 'Hurt? Tap HEAL to drink a potion', desk: 'Hurt? Press Q to drink a potion', when: (c) => c.hurt < 0.9, done: (c) => c.did('hpot'), optional: true },
    { id: 'loot', sel: null, text: 'Monsters drop coins and items! Walk over them to pick them up', when: (c) => c.loot, done: (c) => c.did('hloot') },
    { id: 'bag', sel: q('#bBag'), text: 'See what you found: tap Bag', desk: 'See what you found: press B', keep: true, done: (c) => c.ui === 'bag' },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.ui !== 'bag' },
  ] },
];

const EXPIRE = 600000; // a chain left half done for 10 minutes is dropped (marked done)
export class Tour {
  constructor() {
    this.chain = null; this.goal = null; this.t0 = 0; this.since = 0; this.sid = ''; this.cur = null;
    const w = this.el = document.createElement('div'); w.id = 'tour'; w.className = 'hidden';
    w.innerHTML = '<div class="tr-arrow"></div><div class="tr-bub"></div>';
    document.body.append(w);
    this.bub = w.querySelector('.tr-bub');
    // a tap on the pointed-at element finishes a "tap" step (capture: panels stop the click from bubbling)
    document.addEventListener('click', (e) => { if (this.cur && this.tapKey && (e.target === this.cur || this.cur.contains(e.target))) this.mark(this.tapKey); }, true);
  }
  left(P, id) { return !(P.tips && P.tips['tr_' + id]); }
  mark(k) { if (this.P) (this.P.tips || (this.P.tips = {}))['tt_' + k] = 1; }
  flag(k) { return !!(this.P && this.P.tips && this.P.tips['tt_' + k]); }
  hide() { this.el.classList.add('hidden'); this.cur = null; this.tapKey = ''; }
  tick(c, now) {
    const P = this.P = c.P; c.f = (k) => this.flag(k);
    if (this.chain && !this.left(P, this.chain.id)) this.chain = null;
    if (!this.chain) {
      this.chain = CHAINS.find((ch) => this.left(P, ch.id) && ch.when(c)) || null;
      this.since = now; this.sid = '';
      if (!this.chain) { this.hide(); return; }
    }
    const ch = this.chain, key = (s) => ch.id + '.' + s.id;
    const isDone = (s) => this.flag(key(s)) || (!!s.done && s.done(c) && (s.keep ? (this.mark(key(s)), true) : true));
    // the whole chain is done (optional steps need not happen), or was left half done too long
    if (ch.steps.every((s) => s.optional || isDone(s)) || now - this.since > EXPIRE) { (P.tips || (P.tips = {}))['tr_' + ch.id] = 1; this.chain = null; this.sid = ''; this.hide(); return; }
    if (!ch.when(c) && !this.sid) { this.chain = null; this.hide(); return; } // never started and no longer wanted
    let s = null;
    for (const st of ch.steps) { if (isDone(st)) continue; if (st.when && !st.when(c)) { if (st.optional) continue; break; } s = st; break; }
    this.goal = null;
    if (!s || c.busy || (!s.sel && (c.fighting || c.ui || c.map || c.menu))) { this.hide(); return; }
    const tgt = typeof s.sel === 'function' ? s.sel(c) : null;
    this.goal = s.goal || null;
    if (s.sel && !tgt) { if (!c.touch && s.desk) { this.cur = null; this.tapKey = ''; this.show(null, s.desk); } else this.hide(); return; } // its button is not on screen (yet); on a computer: the keys instead
    if (this.sid !== key(s)) { this.sid = key(s); this.t0 = now; }
    if (s.look && now - this.t0 > s.look * 1000) { this.mark(key(s)); return; }
    this.cur = tgt; this.tapKey = s.tap ? key(s) : '';
    this.show(tgt, !c.touch && s.desk ? s.desk : s.text);
  }
  show(tgt, text) {
    const w = this.el; w.classList.remove('hidden');
    if (this.bub.textContent !== text) this.bub.textContent = text;
    const W = innerWidth, H = innerHeight;
    if (!tgt) { // no button: just the bubble, top middle
      w.className = 'free'; this.bub.style.left = ''; w.style.left = W / 2 + 'px'; w.style.top = Math.round(H * 0.2) + 'px'; return;
    }
    const r = tgt.getBoundingClientRect(), cx = r.left + r.width / 2, below = r.top + r.height / 2 < H * 0.5;
    // the arrow sits below a target in the top half (pointing up), above one in the bottom half (pointing down)
    w.className = below ? 'up' : 'down';
    w.style.left = Math.round(Math.min(W - 8, Math.max(8, cx))) + 'px';
    w.style.top = Math.round(below ? r.bottom + 2 : r.top - 2) + 'px';
    // keep the bubble on screen: shift it left/right of the arrow near the edges
    const bw = this.bub.offsetWidth || 200; let off = -bw / 2;
    if (cx + off < 6) off = 6 - cx; if (cx + off + bw > W - 6) off = W - 6 - cx - bw;
    this.bub.style.left = Math.round(off) + 'px';
  }
}
