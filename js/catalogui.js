// Adventure of Dimensions — the Item Catalogue page: every item in the game, and where to find it.
// Data: js/catalog.js (built from the real shop, drop, quest and recipe tables). This file only draws.
//
//   renderCatalog(body, opts)  draws the catalogue into a panel body (ui.js addPanel calls it on every redraw; the
//                              tab, search, map filter and picked item are kept in module state, so a redraw keeps them)
//   openCatalog(host, opts)    the same inside a complete window (title bar and close button), for pages without ui.js
//   opts = { P,                       the hero (owned items are marked; weapons default to the hero's own)
//            icon(id) -> canvas,      the game's pixel icon (UI.icon); a simple badge is drawn without it
//            onShowMap(target, entry) optional: target = { zone, npc?, place? } (catalog.js src.map); adds Map buttons
//            onClose(),               openCatalog only: the close button
//            sfx(name) }              optional: 'ui' on taps
import { buildCatalog, ownInfo, zoneName, placeOf, GROUPS } from './catalog.js';

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (p, ...kids) => { for (const k of kids) if (k != null && k !== false) p.append(k); return p; };
const btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };

const PAGE = 48; // tiles drawn at a time; more are added as the list scrolls (phones stay quick)
const GROUP_ICON = { shop: '🛒', drop: '⚔️', boss: '👑', make: '🔨', treasure: '🎁', quest: '📜', arena: '🏟️' };
const CHANCE = { always: 'always', often: 'often', sometimes: 'sometimes', rarely: 'rare' };
const SORTS = [['lvl', 'Level ↑', 'Lv ↑', 'Lowest level first'], ['lvlD', 'Level ↓', 'Lv ↓', 'Highest level first'], ['name', 'A to Z', 'A–Z', 'By name, A to Z']]; // [key, label, short label (phones), what it does]
const TAB_TIP = {
  all: 'Every item in the game. Tap one to see where to find it.',
  weapon: 'Weapons for your hero. Shops sell one new tier in every dimension; guardians drop the best ones.',
  armor: 'Mail is tough, Garb is quick. Helmets, masks and boots give special powers too.',
  charm: 'Charms are worn in the Charm slot. Many come from quests, mini bosses and the Battle Arena.',
  potion: 'Healing potions, brews and scrolls. Drink the grade that matches your level.',
  material: 'Ore for the smith, monster parts and treasures to sell.',
  pet: 'Treats and gear for your Companion. Keeper Fen in the Companion Grove sells them.',
  ride: 'Mounts make you fast. Wings come at level 30 and the Wingwright makes them grow.',
  farm: 'Seeds, crops, fish, bait and meals. Farm in Valley City, fish anywhere with water.',
  fair: 'Prizes from the Castle Fair: win Fair Tickets at the booth games, swap them at the Prize Booth.',
  special: 'Rare treasures you cannot buy: boss prizes, arena prizes and quest rewards.',
};

// kept between redraws (ui.js redraws a panel when coins change, a tap happens, ...)
const S = { cat: 'all', q: '', zone: 'any', sort: 'lvl', mine: true, sel: null, more: {} };

const CSS = `
.pn-catalog { display: grid !important; grid-template-columns: minmax(0, 1.25fr) minmax(240px, 1fr); grid-template-rows: minmax(0, 1fr); gap: 8px; min-height: 0; }
.ctl-l { display: flex; flex-direction: column; gap: 6px; min-width: 0; min-height: 0; }
.ctl-tabs { flex: none; display: flex; gap: 4px; overflow-x: auto; overflow-y: hidden; padding: 2px 2px 4px; touch-action: pan-x; scrollbar-width: thin; scrollbar-color: #4a5488 transparent; -webkit-overflow-scrolling: touch; }
.ctl-tabs button { flex: none; min-height: 44px; padding: 0 12px; font-size: 13px; }
.ctl-tabs button.on, .ctl-bar button.on { background: linear-gradient(#ffe07a, #dc9c22); color: #2a1a00; text-shadow: 0 1px 0 rgba(255,255,255,.45); }
.ctl-tabs .n { font-size: 10.5px; font-weight: 800; opacity: .75; margin-left: 4px; }
.ctl-bar { flex: none; display: flex; gap: 5px; align-items: center; min-width: 0; }
.ctl-bar input { flex: 1 1 110px; min-width: 96px; min-height: 44px; padding: 4px 10px; text-align: left; font-size: 16px; }
.ctl-bar input::-webkit-search-cancel-button { -webkit-appearance: none; display: none; }
.ctl-clr { position: relative; flex: 1 1 110px; min-width: 96px; display: flex; } .ctl-clr input { flex: 1; min-width: 0; }
.ctl-clr .x { position: absolute; right: 2px; top: 2px; bottom: 2px; width: 40px; min-height: 0 !important; padding: 0 !important; border: 0; box-shadow: none; background: none; color: var(--mute); font-size: 16px; }
.ctl-clr.has input { padding-right: 40px; } .ctl-clr:not(.has) .x { display: none; }
.ctl-bar select { flex: 0 1 auto; min-width: 0; max-width: 150px; min-height: 44px; font: inherit; font-weight: 800; font-size: 13px; color: #fff; background: linear-gradient(#2e3763, #1d2444); border: 3px solid var(--line); border-radius: 6px; padding: 0 6px; }
.ctl-bar select.on { box-shadow: 0 0 0 2px var(--gold); }
.ctl-bar button { flex: none; min-height: 44px; padding: 0 10px; font-size: 12.5px; white-space: nowrap; }
.ctl-info { flex: none; display: flex; gap: 8px; align-items: center; font-size: 11.5px; font-weight: 700; color: var(--mute); min-height: 16px; }
.ctl-info b { color: var(--ink); } .ctl-info .tip { flex: 1; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ctl-grid { flex: 1 1 auto; min-height: 0; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 5px; align-content: start; padding: 2px; scrollbar-width: thin; scrollbar-color: #4a5488 transparent; }
.ctl-it { position: relative; display: flex; align-items: center; gap: 7px; min-height: 50px; padding: 3px 7px 3px 4px; text-align: left; border: 2px solid var(--rc, #2a3360); border-radius: 7px; background: linear-gradient(#1f2650, #141a36); box-shadow: none; text-shadow: none; color: var(--ink); font-weight: 700; }
.ctl-it:active { transform: none; filter: brightness(1.2); } .ctl-it.on { background: linear-gradient(#5a4a14, #2e260a); border-color: #ffe07a; box-shadow: 0 0 0 2px #ffe07a; }
.ctl-it .ic { flex: none; width: 38px; height: 38px; border-radius: 6px; background: radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--rc, #2a3360) 35%, transparent), rgba(0,0,0,.25) 75%); display: grid; place-items: center; }
.ctl-it .ic canvas, .ctl-it .ic .fb { width: 32px; height: 32px; image-rendering: pixelated; }
.ctl-it .tx { min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.ctl-it .nm { font-size: 12.5px; line-height: 1.15; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.ctl-it .lv { font-size: 10.5px; color: var(--mute); font-weight: 800; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.ctl-it .own { position: absolute; right: -4px; top: -6px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: linear-gradient(#9af58a, #3fae3c); color: #0c2a0c; border: 2px solid var(--line); font-size: 11px; font-weight: 900; line-height: 16px; text-align: center; }
.ctl-it .own.had { background: linear-gradient(#9fd8ff, #3c7ad8); color: #08183a; }
.ctl-empty { grid-column: 1 / -1; padding: 16px 8px; text-align: center; color: var(--mute); font-weight: 700; display: flex; flex-direction: column; align-items: center; gap: 10px; } .ctl-empty button { min-height: 44px; padding: 0 16px; font-size: 13px; }
.ctl-more { grid-column: 1 / -1; min-height: 44px; }
.ctl-r { min-width: 0; min-height: 0; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; border: 2px solid var(--line); border-radius: 8px; padding: 8px; background: rgba(8,10,22,.45); display: flex; flex-direction: column; gap: 7px; scrollbar-width: thin; scrollbar-color: #4a5488 transparent; }
.ctl-hd { display: flex; gap: 10px; align-items: center; }
.ctl-hd .big { flex: none; width: 58px; height: 58px; border-radius: 8px; border: 3px solid var(--rc, #2a3360); background: radial-gradient(circle at 50% 40%, color-mix(in srgb, var(--rc, #2a3360) 40%, transparent), #0a0d1c 80%); display: grid; place-items: center; box-shadow: 0 0 12px color-mix(in srgb, var(--rc, #000) 45%, transparent); }
.ctl-hd .big canvas, .ctl-hd .big .fb { width: 44px; height: 44px; image-rendering: pixelated; }
.ctl-hd .nm { font-size: 17px; font-weight: 900; color: var(--rc, var(--gold)); line-height: 1.15; text-shadow: 0 2px 0 rgba(0,0,0,.5); }
.ctl-hd .sub { font-size: 11.5px; font-weight: 800; color: var(--mute); margin-top: 2px; }
.ctl-pills { display: flex; flex-wrap: wrap; gap: 4px; }
.ctl-pill { font-size: 11px; font-weight: 900; padding: 1px 8px; border-radius: 9px; background: var(--slate3); border: 2px solid var(--line); color: #fff; white-space: nowrap; }
.ctl-pill.rar { background: var(--rc); color: #10131f; } .ctl-pill.own { background: linear-gradient(#9af58a, #3fae3c); color: #0c2a0c; } .ctl-pill.had { background: linear-gradient(#9fd8ff, #3c7ad8); color: #08183a; } .ctl-pill.need { background: #4a3040; color: #ffd0d8; }
.ctl-ds { font-size: 12.5px; color: var(--ink); font-weight: 600; line-height: 1.3; }
.ctl-st { display: flex; flex-wrap: wrap; gap: 4px; } .ctl-st span { font-size: 12px; font-weight: 800; color: #9fe0a0; background: rgba(127,227,127,.08); border: 1px solid rgba(127,227,127,.25); border-radius: 6px; padding: 1px 6px; }
.ctl-fn { font-size: 12px; font-weight: 600; color: var(--ink); } .ctl-fn b { color: #9fd8ff; }
.ctl-lab { font-size: 11px; font-weight: 900; color: var(--gold); text-transform: uppercase; letter-spacing: .07em; border-bottom: 2px solid rgba(255,215,94,.3); padding-bottom: 2px; margin-top: 2px; }
.ctl-grp { display: flex; flex-direction: column; gap: 4px; }
.ctl-gt { font-size: 12px; font-weight: 900; color: #ffe9a0; display: flex; align-items: center; gap: 5px; }
.ctl-src { display: flex; align-items: center; gap: 6px; min-height: 44px; padding: 3px 4px 3px 8px; border-radius: 7px; background: linear-gradient(#232b58, #181e40); border: 2px solid var(--line); }
.ctl-src.here { border-color: #c8922a; box-shadow: inset 4px 0 0 var(--gold); }
.ctl-src .t { flex: 1; min-width: 0; font-size: 12.5px; font-weight: 700; line-height: 1.25; }
.ctl-src .t i { font-style: normal; font-size: 10.5px; font-weight: 900; padding: 0 6px; border-radius: 8px; margin-left: 5px; white-space: nowrap; background: var(--slate3); color: #dfe5ff; }
.ctl-src .t i.always { background: #2c6a32; color: #d8ffd0; } .ctl-src .t i.often { background: #3f6a2c; color: #e8ffd0; } .ctl-src .t i.sometimes { background: #6a5a1c; color: #fff2c0; } .ctl-src .t i.rarely { background: #5a2c40; color: #ffd0e0; }
.ctl-src button { flex: none; min-height: 40px; min-width: 52px; padding: 0 8px; font-size: 12px; }
.ctl-src.more { justify-content: center; padding: 0; } .ctl-src.more button { flex: 1; min-height: 40px; box-shadow: none; border: 0; background: none; color: var(--gold); }
.ctl-use { font-size: 12px; font-weight: 700; color: var(--ink); padding-left: 10px; position: relative; } .ctl-use::before { content: '•'; position: absolute; left: 0; color: var(--gold); }
.ctl-sell { font-size: 12px; font-weight: 800; color: #ffe9a0; }
.ctl-intro { font-size: 13px; font-weight: 600; line-height: 1.4; color: var(--ink); } .ctl-intro b { color: var(--gold); }
.ctl-back { display: none; }
.fb { display: grid; place-items: center; border-radius: 50%; background: var(--rc, #5a6490); color: #10131f; font-weight: 900; font-size: 15px; }
@media (max-width: 760px) { .pn-catalog { grid-template-columns: minmax(0, 1.4fr) minmax(220px, 1fr); } .ctl-grid { grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); } .ctl-bar select { max-width: 104px; } .ctl-bar .srt { padding: 0 8px; } .ctl-bar .srt .l { display: none; } }
.ctl-bar .srt .s { display: none; } @media (max-width: 760px) { .ctl-bar .srt .s { display: inline; } }
@media (max-height: 460px) {
  .pn-catalog { gap: 6px; } .ctl-l { gap: 4px; } .ctl-tabs { padding-bottom: 2px; } .ctl-tabs button { font-size: 12px; padding: 0 10px; }
  .ctl-it { min-height: 46px; } .ctl-it .ic { width: 34px; height: 34px; } .ctl-it .ic canvas, .ctl-it .ic .fb { width: 28px; height: 28px; }
  .ctl-info { display: none; } .ctl-r { padding: 6px; gap: 5px; } .ctl-hd .big { width: 48px; height: 48px; } .ctl-hd .big canvas, .ctl-hd .big .fb { width: 36px; height: 36px; } .ctl-hd .nm { font-size: 15px; }
}
/* very narrow (a phone held upright): one column, the card opens over the list */
@media (max-width: 560px) {
  .pn-catalog { grid-template-columns: minmax(0, 1fr); }
  .pn-catalog.picked .ctl-l { display: none; } .pn-catalog:not(.picked) .ctl-r { display: none; }
  .ctl-back { display: block; min-height: 44px; }
}
`;
function css() { if (document.getElementById('ctlCss')) return; const s = el('style'); s.id = 'ctlCss'; s.textContent = CSS; document.head.append(s); }

function iconOf(o, e) {
  if (o.icon) { try { const c = o.icon(e.icon); if (c) return c; } catch (err) { /* fall back */ } }
  const f = el('span', 'fb', (e.name || '?').charAt(0)); f.style.setProperty('--rc', e.color); return f;
}
const lvTxt = (e) => [e.needs ? (e.needs.startsWith('Companion') ? 'Pet lv ' + e.needs.replace(/\D+/g, '') : 'Lv ' + e.needs.replace(/\D+/g, '')) : '', e.kind].filter(Boolean).join(' · ');

// ------------------------------------------------------------------ the list
function shown(cat, P) {
  const q = S.q.trim().toLowerCase(), words = q ? q.split(/\s+/) : [], hero = P && P.hero;
  let l = cat.items.filter((e) => {
    if (S.cat === 'special' ? !e.special : S.cat !== 'all' && e.cat !== S.cat) return false;
    if (S.mine && hero && e.hero && e.hero !== hero) return false;
    if (S.zone !== 'any' && !e.zones.some((z) => String(z) === S.zone)) return false;
    if (words.length) { if (!e.hay) e.hay = [e.name, e.kind, e.heroName, e.rarityName, e.tier || '', e.desc, ...e.sources.map((s) => s.text)].join(' ').toLowerCase(); if (!words.every((w) => e.hay.includes(w))) return false; }
    return true;
  });
  if (S.sort === 'name') l = [...l].sort((a, b) => a.name.localeCompare(b.name));
  else if (S.sort === 'lvlD') l = [...l].sort((a, b) => b.sortLvl - a.sortLvl || b.rarity - a.rarity || a.name.localeCompare(b.name));
  else l = [...l].sort((a, b) => a.sortLvl - b.sortLvl || a.rarity - b.rarity || a.name.localeCompare(b.name));
  return l;
}
function countFor(cat, k, P) { const keep = S.cat; S.cat = k; const n = shown(cat, P).length; S.cat = keep; return n; }

// ------------------------------------------------------------------ main
export function renderCatalog(body, o = {}) {
  css();
  const cat = buildCatalog(), P = o.P || null, tap = () => { if (o.sfx) o.sfx('ui'); };
  if (!P || !P.hero) S.mine = false;
  body.classList.add('pn-catalog');
  body.textContent = '';
  const left = el('div', 'ctl-l'), right = el('div', 'ctl-r scroll'); // .scroll: main.js placeToasts() and Quill count only the part shown
  right.dataset.sc = 'ctl-r';

  // tabs
  const tabs = el('div', 'ctl-tabs'); tabs.dataset.sc = 'ctl-tabs'; tabs.setAttribute('role', 'tablist');
  for (const c of cat.cats) {
    const b = btn('', 'plain' + (S.cat === c.k ? ' on' : ''), () => { if (S.cat === c.k) return; tap(); S.cat = c.k; S.sel = null; redraw(); });
    b.setAttribute('role', 'tab'); b.setAttribute('aria-selected', S.cat === c.k ? 'true' : 'false');
    add(b, c.name, el('span', 'n', String(countFor(cat, c.k, P)))); tabs.append(b);
  }
  // search, map filter, sort, whose weapons
  const bar = el('div', 'ctl-bar'), inp = el('input');
  inp.type = 'search'; inp.placeholder = 'Search: name, place, monster…'; inp.value = S.q; inp.maxLength = 40; inp.autocomplete = 'off'; inp.setAttribute('aria-label', 'Search items');
  inp.setAttribute('enterkeyhint', 'search'); inp.setAttribute('autocapitalize', 'off'); inp.setAttribute('autocorrect', 'off'); inp.spellcheck = false;
  const clr = el('div', 'ctl-clr' + (S.q ? ' has' : '')), xq = btn('✕', 'plain x', () => { tap(); inp.value = ''; S.q = ''; clr.classList.remove('has'); fill(); updTabs(); });
  xq.setAttribute('aria-label', 'Clear the search'); add(clr, inp, xq);
  const sel = el('select' + ''); sel.setAttribute('aria-label', 'Show items from one map'); if (S.zone !== 'any') sel.classList.add('on');
  sel.append(new Option('All maps', 'any'));
  for (const z of cat.zones) sel.append(new Option(z.name, String(z.z)));
  sel.value = S.zone;
  sel.addEventListener('change', () => { tap(); S.zone = sel.value; redraw(); });
  const so = SORTS.find((s) => s[0] === S.sort);
  const sortB = btn('', 'plain srt', () => { tap(); const i = SORTS.findIndex((s) => s[0] === S.sort); S.sort = SORTS[(i + 1) % SORTS.length][0]; redraw(); });
  add(sortB, el('span', 'l', so[1]), el('span', 's', so[2])); sortB.title = so[3] + ' (tap to change the order)'; sortB.setAttribute('aria-label', 'Order: ' + so[3]);
  add(bar, clr, sel, sortB);
  if (P && P.hero && ['all', 'weapon', 'special'].includes(S.cat)) {
    const hb = btn(S.mine ? 'My hero' : 'All heroes', 'plain' + (S.mine ? ' on' : ''), () => { tap(); S.mine = !S.mine; redraw(); });
    hb.title = 'Weapons: only your hero\'s, or every hero\'s'; bar.append(hb);
  }
  const info = el('div', 'ctl-info'), cnt = el('b'), tip = el('span', 'tip', TAB_TIP[S.cat] || '');
  add(info, cnt, tip);
  const grid = el('div', 'ctl-grid scroll'); grid.dataset.sc = 'ctl-grid-' + S.cat;

  let list = [], drawn = 0, io = null;
  function tile(e) {
    const own = ownInfo(P, e), b = btn('', 'ctl-it' + (S.sel === e.id ? ' on' : ''), () => { tap(); S.sel = S.sel === e.id ? null : e.id; grid.querySelectorAll('.ctl-it.on').forEach((n) => n.classList.remove('on')); if (S.sel) b.classList.add('on'); body.classList.toggle('picked', !!S.sel); detail(); });
    b.style.setProperty('--rc', e.color); b.title = e.name; b.dataset.id = e.id;
    add(b, add(el('span', 'ic'), iconOf(o, e)), add(el('span', 'tx'), el('span', 'nm', e.name), el('span', 'lv', lvTxt(e) || e.kind)));
    if (own.n) b.append(el('span', 'own', own.worn && own.n === 1 ? '✓' : String(own.n))); else if (own.had) b.append(el('span', 'own had', '✓'));
    return b;
  }
  function more() {
    const end = Math.min(list.length, drawn + PAGE), frag = document.createDocumentFragment();
    for (let i = drawn; i < end; i++) frag.append(tile(list[i]));
    drawn = end;
    const old = grid.querySelector('.ctl-more'); if (old) old.remove();
    grid.append(frag);
    if (drawn < list.length) {
      const m = btn(`Show more (${list.length - drawn})`, 'plain ctl-more', () => { tap(); more(); });
      grid.append(m);
      if (io) io.observe(m);
    }
  }
  function fill() {
    grid.textContent = ''; list = shown(cat, P); drawn = 0;
    cnt.textContent = `${list.length} item${list.length === 1 ? '' : 's'}`;
    if (!list.length) { // say why, and offer one tap that shows everything again (search, map and tab)
      const why = [S.q.trim() ? `called "${S.q.trim()}"` : '', S.zone !== 'any' ? 'on this map' : '', S.cat !== 'all' ? 'in this tab' : ''].filter(Boolean).join(', ');
      const box = el('div', 'ctl-empty', `Nothing ${why || 'here'}.`);
      box.append(btn('Show every item', 'gold', () => { tap(); inp.value = ''; S.q = ''; S.zone = 'any'; S.cat = 'all'; S.sel = null; redraw(); }));
      grid.append(box); return;
    }
    // make sure the picked item is drawn even when it is far down the list
    const at = S.sel ? list.findIndex((e) => e.id === S.sel) : -1;
    more(); while (at >= drawn && drawn < list.length) more();
  }
  if (typeof IntersectionObserver === 'function') io = new IntersectionObserver((ents) => { for (const en of ents) if (en.isIntersecting && en.target.isConnected) { io.unobserve(en.target); more(); } }, { root: grid, rootMargin: '200px' });
  let qT = 0;
  inp.addEventListener('input', () => { clr.classList.toggle('has', !!inp.value); clearTimeout(qT); qT = setTimeout(() => { S.q = inp.value; fill(); updTabs(); }, 120); });
  inp.addEventListener('keydown', (ev) => { ev.stopPropagation(); if (ev.key === 'Enter') inp.blur(); });
  function updTabs() { tabs.querySelectorAll('button').forEach((b, i) => { const n = b.querySelector('.n'); if (n) n.textContent = String(countFor(cat, cat.cats[i].k, P)); }); }

  // ---- the card on the right
  function detail() {
    right.textContent = ''; right.scrollTop = 0;
    const e = S.sel && cat.byId[S.sel];
    if (!e) { intro(); return; }
    const own = ownInfo(P, e);
    right.style.setProperty('--rc', e.color);
    const back = btn('◀ Back to the list', 'plain ctl-back', () => { tap(); S.sel = null; body.classList.remove('picked'); grid.querySelectorAll('.ctl-it.on').forEach((n) => n.classList.remove('on')); detail(); });
    const big = add(el('div', 'big'), iconOf(o, e));
    const sub = [e.kind, e.tier, e.heroName ? `for ${e.heroName}` : ''].filter(Boolean).join(' · ');
    add(right, back, add(el('div', 'ctl-hd'), big, add(el('div'), el('div', 'nm', e.name), el('div', 'sub', sub))));
    const pills = el('div', 'ctl-pills'), rp = el('span', 'ctl-pill rar', e.rarityName); rp.style.setProperty('--rc', e.color); pills.append(rp);
    if (e.needs) { const n = el('span', 'ctl-pill' + (P && !e.needs.startsWith('Companion') && P.level < e.lvl ? ' need' : ''), e.needs + ' needed'); pills.append(n); }
    if (own.label) pills.append(el('span', 'ctl-pill ' + (own.n ? 'own' : 'had'), own.label));
    right.append(pills);
    if (e.desc) right.append(el('div', 'ctl-ds', e.desc));
    if (e.stats.length) { const st = el('div', 'ctl-st'); for (const s of e.stats) st.append(el('span', null, s)); right.append(st); }
    for (const [n, t] of e.fn) right.append(add(el('div', 'ctl-fn'), el('b', null, n + ': '), t));
    right.append(el('div', 'ctl-sell', e.sell != null ? `Sells for ${e.sell} coins` : /^rod_/.test(e.id) ? 'A fishing rod stays with you: it is not kept in the bag' : 'Cannot be sold: it is part of you'));

    right.append(el('div', 'ctl-lab', 'Where to find it'));
    if (!e.sources.length) right.append(el('div', 'ctl-ds', 'Nobody knows yet! It cannot be found in the game right now.'));
    // with one map picked, the ways to find it on that map come first in every group (and are marked)
    const here = (s) => S.zone !== 'any' && (s.zoneList || []).some((z) => String(z) === S.zone);
    const srcs0 = S.zone === 'any' ? e.sources : [...e.sources.filter(here), ...e.sources.filter((s) => !here(s))];
    const groups = new Map(); for (const s of srcs0) { if (!groups.has(s.group)) groups.set(s.group, []); groups.get(s.group).push(s); }
    for (const [g, srcs] of groups) {
      const box = el('div', 'ctl-grp'), key = e.id + '|' + g, max = S.more[key] ? srcs.length : 4;
      box.append(el('div', 'ctl-gt', `${GROUP_ICON[g] || '•'} ${GROUPS[g] || g}`));
      for (const s of srcs.slice(0, max)) {
        const row = el('div', 'ctl-src' + (here(s) ? ' here' : '')), t = el('div', 't', s.text);
        if (s.chance) t.append(el('i', s.chance, CHANCE[s.chance] || s.chance));
        row.append(t);
        if (o.onShowMap && s.map && s.map.zone != null) {
          const tgt = here(s) && s.zoneList.length > 1 && !s.map.npc ? { ...s.map, zone: +S.zone } : s.map; // "in the Valley, Woods and Sand": the map you picked
          const zn = zoneName(tgt.zone), mb = btn('Map', 'alt', () => { tap(); o.onShowMap(tgt, e, s); });
          mb.title = `Show ${s.map.npc ? 'them' : zn} on the map`; mb.setAttribute('aria-label', `Show on the map: ${placeOf(tgt.zone) || zn}`);
          row.append(mb);
        }
        box.append(row);
      }
      if (srcs.length > max) box.append(add(el('div', 'ctl-src more'), btn(`Show ${srcs.length - max} more`, 'plain', () => { tap(); S.more[key] = 1; const y = right.scrollTop; detail(); right.scrollTop = y; })));
      right.append(box);
    }
    if (e.uses.length) {
      right.append(el('div', 'ctl-lab', 'What it is for'));
      for (const u of e.uses.slice(0, 8)) right.append(el('div', 'ctl-use', u));
    }
  }
  function intro() {
    right.style.removeProperty('--rc');
    const mineAll = P ? cat.items.filter((e) => !e.hero || e.hero === P.hero) : cat.items, mine = P ? mineAll.filter((e) => ownInfo(P, e).had).length : 0;
    add(right, el('div', 'ctl-lab', 'Item Catalogue'),
      add(el('div', 'ctl-intro'), 'Every item in all ten dimensions. ', el('b', null, 'Tap an item'), ' to see what it does and ', el('b', null, 'where to find it'), ': which shop sells it, which monsters and bosses drop it, and which quests give it.'),
      add(el('div', 'ctl-intro'), 'Use the tabs, type in the search box (try ', el('b', null, 'Sand'), ', ', el('b', null, 'Tilly'), ' or ', el('b', null, 'fish'), '), or pick one map to see what you can find there.'),
      P ? add(el('div', 'ctl-intro'), 'A ', el('b', null, 'green tick'), ` means you have it. You have found ${mine} of the ${mineAll.length} items for your hero.`) : null);
  }

  function redraw() { clearTimeout(qT); S.q = inp.value; renderCatalog(body, o); } // a search still being typed is kept
  add(left, tabs, bar, info, grid);
  add(body, left, right);
  body.classList.toggle('picked', !!S.sel && !!cat.byId[S.sel]);
  fill(); detail();
  // keep the chosen tab in view in the tab strip
  const on = tabs.querySelector('.on'); if (on && on.scrollIntoView && tabs.scrollWidth > tabs.clientWidth) requestAnimationFrame(() => { const r = on.offsetLeft - tabs.clientWidth / 2 + on.offsetWidth / 2; tabs.scrollLeft = Math.max(0, r); });
  if (S.sel) requestAnimationFrame(() => { const t = grid.querySelector(`.ctl-it[data-id="${CSS_ID(S.sel)}"]`); if (t && (t.offsetTop < grid.scrollTop || t.offsetTop > grid.scrollTop + grid.clientHeight - 40)) grid.scrollTop = t.offsetTop - 8; });
}
const CSS_ID = (s) => String(s).replace(/["\\]/g, '\\$&');

// pick an item from outside (e.g. "what is this?" from the bag): opens its card
export function catalogSelect(id, o = {}) { const cat = buildCatalog(); if (!cat.byId[id]) return false; S.sel = id; S.q = ''; S.zone = 'any'; if (o.tab !== false) S.cat = cat.byId[id].cat; return true; }

// a complete window, for pages that do not have ui.js's panel (tools/catalogview.html)
export function openCatalog(host, o = {}) {
  css();
  host.textContent = '';
  const win = el('div', 'pn-win frame'), hd = el('div', 'pn-head'), body = el('div', 'pn-body pn-catalog');
  const tt = el('div', 'pn-title', 'Item Catalogue'); tt.append(el('small', null, 'where to find everything'));
  const res = el('div', 'pn-res'); if (o.P) res.append(el('span', 'res coin', String(o.P.coins | 0)));
  const x = btn('✕', 'plain pn-x', () => { if (o.sfx) o.sfx('ui'); if (o.onClose) o.onClose(); }); x.setAttribute('aria-label', 'Close');
  add(hd, tt, res, x); add(win, hd, body); host.append(win);
  renderCatalog(body, o);
  return { body, refresh: () => renderCatalog(body, o) };
}
