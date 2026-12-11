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
// like btnText(), but scrolls the button fully into its scrolling list first (a phone shows only part of a long list)
const btnInList = (root, re) => () => {
  const b = btnText(root, re)(); const sc = b && b.closest('.scroll'); if (!sc) return b;
  const r = b.getBoundingClientRect(), v = sc.getBoundingClientRect(); if (r.top < v.top - 1 || r.bottom > v.bottom + 1) b.scrollIntoView({ block: 'nearest' });
  return b;
};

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
    { id: 'wardrobe', sel: q('#panel .wd-open'), text: 'Your Wardrobe: change your look at home!', look: 4, tap: true, keep: true },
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
  // Keeper Fen's Companion lessons (side quests petgear, petsp, petsyn: docs/PET_SYNERGY.md)
  { id: 'petgear', when: (c) => c.side('petgear') === 1, steps: [
    { id: 'open', sel: q('#petChip'), text: 'Tap your Companion', desk: 'Press O to open the Companion page', done: (c) => c.ui === 'pet' || c.side('petgear') !== 1 },
    { id: 'tab', sel: q('#panel .ptabs button[data-tab="gear"]'), text: 'Tap Gear', done: (c) => c.petTab() === 'gear' || c.side('petgear') !== 1 },
    { id: 'put', sel: btnInList('#panel .pgear', /^Put on/), text: 'Tap Put on: the Sprout Collar!', done: (c) => c.side('petgear') !== 1 },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.side('petgear') !== 1 && c.ui !== 'pet' },
  ] },
  { id: 'petsp', when: (c) => c.side('petsp') === 1, steps: [
    { id: 'open', sel: q('#petChip'), text: 'Tap your Companion', desk: 'Press O to open the Companion page', done: (c) => c.ui === 'pet' || c.side('petsp') !== 1 },
    { id: 'tab', sel: q('#panel .ptabs button[data-tab="skills"]'), text: 'Tap Skills', done: (c) => c.petTab() === 'skills' || c.side('petsp') !== 1 },
    { id: 'rank', sel: btnInList('#panel .prank', /^\+/), text: 'Tap + to spend a Pet Skill Point!', done: (c) => c.side('petsp') !== 1 },
    { id: 'close', sel: q('#panel .pn-x'), text: 'Tap ✕ to close', done: (c) => c.side('petsp') !== 1 && c.ui !== 'pet' },
  ] },
  { id: 'petsyn', when: (c) => c.side('petsyn') === 1, steps: [
    { id: 'go', sel: null, goal: 'petRing', text: 'Synergy training! Go to the training ring. Follow the gold arrow!', done: (c) => c.syn.near || c.syn.train || c.syn.done },
    { id: 'start', sel: q('#tUse'), text: 'Tap TRAIN to start Synergy training', desk: 'Press E to start Synergy training', done: (c) => c.syn.train || c.syn.done },
    { id: 'fight', sel: q('#synBar'), text: 'Fight the dummy! Hitting it and getting hit fills the Synergy bar', done: (c) => c.syn.full || c.syn.on || c.syn.done },
    { id: 'tap', sel: q('#tSyn'), text: 'Synergy is full! Tap your Companion to transform!', desk: 'Synergy is full! Press T to transform!', done: (c) => c.syn.on || c.syn.done },
    { id: 'sk1', sel: q('#tFs1'), text: 'Tap a Synergy skill!', desk: 'Press Y: a Synergy skill!', done: (c) => (c.syn.used & 1) || c.syn.done },
    { id: 'sk2', sel: q('#tFs2'), text: 'Now the other one!', desk: 'Press U: the other Synergy skill!', done: (c) => c.syn.done },
    { id: 'back', sel: null, goal: 'petkeeper', text: 'Well done! Tell Keeper Fen. Follow the gold arrow!', done: (c) => c.side('petsyn') === 3 },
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
    const W = innerWidth, H = innerHeight, cs = getComputedStyle(document.documentElement), sa = (k) => parseFloat(cs.getPropertyValue(k)) || 0;
    // the safe box: screen edges minus the notch / home-bar insets
    const L = 6 + sa('--sl'), R = W - 6 - sa('--sr'), T = 4 + sa('--st'), B = H - 4 - sa('--sb');
    if (!tgt) { // no button: just the bubble, top middle, under the zone-name banner (it pops up when entering an area)
      // ... but not over an open panel, the map or the menu (a "press C" hint floating over the Bag makes no sense)
      if (document.body.classList.contains('ui-open') || ['menu', 'mapview'].some((id) => { const e = document.getElementById(id); return e && !e.classList.contains('hidden'); })) { w.classList.add('hidden'); return; }
      this.side = ''; w.className = 'free'; this.bub.style.left = this.bub.style.top = '';
      const bn = document.getElementById('banner'), br = bn && bn.textContent ? bn.getBoundingClientRect() : null;
      w.style.left = Math.round((L + R) / 2) + 'px'; w.style.top = Math.round(Math.max(H * 0.2, br ? br.bottom + 8 : 0)) + 'px'; return;
    }
    if (w.classList.contains('free')) w.className = 'down'; // measure the bubble at its normal size
    const r = tgt.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const bw = this.bub.offsetWidth || 200, bh = this.bub.offsetHeight || 40, A = 26, G = 30, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    // the four ways to stand next to the target: arrow (A long, 34 wide) touching it, bubble G past the anchor
    const at = (side) => {
      let x, y, bx, by, ar;
      if (side === 'up' || side === 'down') { // under (pointing up) / over (pointing down) the target
        x = clamp(cx, L + 17, R - 17); y = side === 'up' ? r.bottom + 2 : r.top - 2;
        ar = side === 'up' ? [x - 17, y, x + 17, y + A] : [x - 17, y - A, x + 17, y];
        bx = clamp(x - bw / 2, L, R - bw); by = side === 'up' ? y + G : y - G - bh;
      } else { // left of the target (pointing right) / right of it (pointing left)
        y = clamp(cy, T + 17, B - 17); x = side === 'rt' ? r.left - 2 : r.right + 2;
        ar = side === 'rt' ? [x - A, y - 17, x, y + 17] : [x, y - 17, x + A, y + 17];
        by = clamp(y - bh / 2, T, B - bh); bx = side === 'rt' ? x - G - bw : x + G;
      }
      return { side, x, y, bx, by, rects: [ar, [bx, by, bx + bw, by + bh]] };
    };
    // what the bubble and arrow must not cover: the target itself, and the buttons that are really on top (not ones a
    // panel or the map hides); toasts don't count (they come and go, and would make the arrow jump)
    const ob = [], near = [r.left - bw - G - 40, r.top - bh - G - 40, r.right + bw + G + 40, r.bottom + bh + G + 40];
    for (const e of document.querySelectorAll('button, [role=button], #mini, .sk, #joy, #panel .cell')) {
      if (e === tgt || e.contains(tgt) || tgt.contains(e)) continue;
      const o = e.getBoundingClientRect();
      if (o.right < near[0] || o.left > near[2] || o.bottom < near[1] || o.top > near[3] || !vis(e)) continue;
      const hit = document.elementFromPoint(o.left + o.width / 2, o.top + o.height / 2);
      if (hit && (hit === e || e.contains(hit))) ob.push([o.left, o.top, o.right, o.bottom]);
    }
    const ov = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const tr = [r.left, r.top, r.right, r.bottom], safe = [L, T, R, B];
    const cost = (p) => p.rects.reduce((s, q) => s + 20 * ((q[2] - q[0]) * (q[3] - q[1]) - ov(q, safe)) + 20 * ov(q, tr) + ob.reduce((t, o) => t + ov(q, o), 0), 0)
      + ({ up: 0, down: 0, rt: 600, lt: 700 }[p.side]) + ((p.side === 'up') === (cy < H * 0.5) ? 0 : 300);
    const all = ['up', 'down', 'rt', 'lt'].map(at), c = all.map(cost);
    let k = c.indexOf(Math.min(...c));
    // stay on the same side while it is still good (no jumping about as things move under the bubble)
    const was = this.side && this.sideOf === tgt ? all.findIndex((p) => p.side === this.side) : -1;
    if (was >= 0 && c[was] <= c[k] + 800) k = was;
    const p = all[k]; this.side = p.side; this.sideOf = tgt;
    if (w.className !== p.side) w.className = p.side;
    w.style.left = Math.round(p.x) + 'px'; w.style.top = Math.round(p.y) + 'px';
    this.bub.style.left = Math.round(p.bx - p.x) + 'px'; this.bub.style.top = Math.round(p.by - p.y) + 'px';
  }
}
