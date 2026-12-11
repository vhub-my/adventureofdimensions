// Adventure of Dimensions — the game master's Item catalogue (panel 'gmcat' in js/ui.js's #panel).
// Every item in the game (js/data.js ITEMS plus the ones js/activities.js adds) and the building blocks, searchable and
// filtered by kind; tap one, choose how many (and +N for weapons and armour), and it goes into the bag.
// Only the game master sees it (main.js opens it from Game master tools); nothing here talks to the server: the bag is
// saved like any other change.
// initGMTools(H): H = { UI, D, rpg, P: () => P, blocks: [[id, name]], blockIcon(id) -> canvas, changed(what), sfx(name),
//   toast(msg, colour) } returns { open() }.

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (p, ...kids) => { for (const k of kids) if (k != null && k !== false) p.append(k); return p; };
const btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };

const CSS = `
#menuBody .mi.head { min-height: 0; padding: 8px 10px 0; background: none; border: 0; box-shadow: none; } #menuBody .mi.head div { color: var(--gold); font-size: 12px; font-weight: 900; letter-spacing: .06em; text-transform: uppercase; }
.pn-gmcat { display: grid !important; grid-template-columns: minmax(0, 1fr) 236px; gap: 8px; min-height: 0; }
.gmc-l { display: flex; flex-direction: column; gap: 5px; min-width: 0; min-height: 0; }
.gmc-top { flex: none; display: flex; gap: 5px; align-items: center; }
.gmc-top input { flex: 1 1 auto; min-width: 90px; min-height: 36px; padding: 4px 8px; text-align: left; }
.gmc-top .n { font-size: 11.5px; color: var(--mute); font-weight: 700; white-space: nowrap; }
.gmc-cats { flex: none; display: flex; gap: 4px; overflow-x: auto; overflow-y: hidden; padding-bottom: 3px; touch-action: pan-x; scrollbar-width: thin; scrollbar-color: #4a5488 transparent; -webkit-overflow-scrolling: touch; }
.gmc-cats button { flex: none; min-height: 32px; padding: 0 10px; font-size: 12px; }
.gmc-cats button.on, .gmc-chips button.on { background: linear-gradient(#ffe07a, #dc9c22); color: #2a1a00; text-shadow: none; }
.gmc-grid { flex: 1 1 auto; min-height: 0; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; display: grid; grid-template-columns: repeat(auto-fill, minmax(138px, 1fr)); gap: 4px; align-content: start; scrollbar-width: thin; scrollbar-color: #4a5488 transparent; }
.gmc-it { display: flex; align-items: center; gap: 6px; min-height: 40px; padding: 2px 6px 2px 3px; text-align: left; border: 2px solid var(--rc, #2a3360); border-radius: 6px; background: linear-gradient(#1f2650, #141a36); box-shadow: none; text-shadow: none; color: var(--ink); font-size: 11.5px; font-weight: 700; line-height: 1.15; }
.gmc-it:active { transform: none; } .gmc-it.on { background: linear-gradient(#5a4a14, #2e260a); border-color: #ffe07a; }
.gmc-it canvas { flex: none; width: 30px; height: 30px; image-rendering: pixelated; }
.gmc-it span { min-width: 0; overflow: hidden; text-overflow: ellipsis; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
.gmc-r { display: flex; flex-direction: column; gap: 6px; min-height: 0; overflow-y: auto; touch-action: pan-y; overscroll-behavior: contain; border: 2px solid var(--line); border-radius: 8px; padding: 7px; background: rgba(8,10,22,.45); }
.gmc-r .ttl { display: flex; gap: 8px; align-items: center; } .gmc-r .ttl canvas { width: 40px; height: 40px; image-rendering: pixelated; flex: none; }
.gmc-r .nm { font-size: 14px; font-weight: 900; color: #ffe9a0; } .gmc-r .sub { font-size: 11px; color: var(--mute); font-weight: 700; }
.gmc-r .ds { font-size: 11.5px; color: var(--ink); font-weight: 600; } .gmc-r .st { font-size: 11.5px; color: #9fe0a0; font-weight: 700; }
.gmc-r .lab { font-size: 11px; font-weight: 900; color: var(--gold); text-transform: uppercase; letter-spacing: .05em; }
.gmc-chips { display: flex; flex-wrap: wrap; gap: 4px; } .gmc-chips button { min-height: 32px; min-width: 40px; padding: 0 8px; font-size: 12px; }
.gmc-go { min-height: 42px; font-size: 14px; }
.gmc-note { font-size: 11.5px; color: var(--mute); font-weight: 600; }
@media (max-width: 700px) { .pn-gmcat { grid-template-columns: minmax(0, 1fr) 188px; } .gmc-grid { grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); } }
@media (max-height: 460px) { .gmc-it { min-height: 34px; } .gmc-it canvas { width: 26px; height: 26px; } .gmc-top input { min-height: 32px; } .gmc-cats button, .gmc-chips button { min-height: 30px; } .gmc-go { min-height: 36px; } }
`;

// the kinds shown as filter buttons: [key, label, test(item)]
const isPet = (it) => it.type === 'petgear' || (it.type === 'consumable' && it.use && it.use.pet);
const isFood = (it) => it.type === 'consumable' && !isPet(it) && !it.potion && !it.lvl && it.use && !it.use.cure && !it.use.effect && !it.use.home && !it.use.blast && (it.use.heal || it.use.buff);
const CATS = [
  ['all', 'All', () => true],
  ['weapon', 'Weapons', (it) => it.type === 'weapon'],
  ['armor', 'Armour', (it) => it.type === 'armor'],
  ['accessory', 'Charms', (it) => it.type === 'accessory'],
  ['helmet', 'Helmets', (it) => it.type === 'helmet'],
  ['mask', 'Masks', (it) => it.type === 'mask'],
  ['boots', 'Boots', (it) => it.type === 'boots'],
  ['wings', 'Wings', (it) => it.type === 'wings'],
  ['potion', 'Potions', (it) => it.type === 'consumable' && !isPet(it) && !isFood(it)],
  ['food', 'Food', isFood],
  ['material', 'Materials', (it) => it.type === 'material'],
  ['mount', 'Mounts', (it) => it.type === 'mount'],
  ['pet', 'Pet items', isPet],
  ['seed', 'Seeds', (it) => it.type === 'seed'],
  ['block', 'Blocks', null],
];
const TYPE_NAME = { weapon: 'Weapon', armor: 'Armour', accessory: 'Charm', helmet: 'Helmet', mask: 'Mask', boots: 'Boots', wings: 'Wings', consumable: 'Use item', material: 'Material', mount: 'Mount', seed: 'Seed', petgear: 'Companion gear' };

export function initGMTools(H) {
  const { UI, D, rpg } = H;
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const S = { cat: 'all', q: '', sel: null, n: 1, enh: 0 }; // sel: item id, or 'b:<block id>'

  // the list (built when first opened, so items added by other modules are there)
  let list = null;
  function items() {
    if (list) return list;
    list = [];
    for (const id in D.ITEMS) {
      const it = D.ITEMS[id]; if (!it || !it.name || id === 'wings_luna') continue; // retired (Luna's early wings)
      const cat = (CATS.find((c) => c[0] !== 'all' && c[2] && c[2](it)) || ['other'])[0];
      const hero = it.hero && D.HEROES[it.hero] ? D.HEROES[it.hero].name : '';
      list.push({ key: id, id, it, cat, name: it.name, hay: `${it.name} ${id} ${hero} ${TYPE_NAME[it.type] || ''} ${it.desc || ''}`.toLowerCase(), order: [it.type, it.hero || '', it.tier || 0, it.lvl || 0] });
    }
    const typeOrder = Object.keys(TYPE_NAME);
    list.sort((a, b) => typeOrder.indexOf(a.it.type) - typeOrder.indexOf(b.it.type) || String(a.it.hero || '').localeCompare(String(b.it.hero || '')) || (a.it.tier || 0) - (b.it.tier || 0) || (a.it.lvl || 0) - (b.it.lvl || 0) || a.name.localeCompare(b.name));
    for (const [bid, name] of H.blocks) list.push({ key: 'b:' + bid, block: bid, cat: 'block', name, hay: (name + ' block').toLowerCase() });
    return list;
  }
  const shown = () => {
    const q = S.q, mine = H.P().hero;
    const l = items().filter((x) => (S.cat === 'all' || x.cat === S.cat) && (!q || q.split(/\s+/).every((w) => x.hay.includes(w))));
    // weapons: the hero I play first
    if (S.cat === 'weapon') l.sort((a, b) => (b.it.hero === mine) - (a.it.hero === mine));
    return l;
  };
  const rc = (it) => (((D.RARITY || [])[it.rarity] || {}).css || '#5a6490');
  const iconOf = (x) => (x.block != null ? H.blockIcon(x.block) : UI.icon(x.id));
  const enhanceable = (it) => it && (it.type === 'weapon' || it.type === 'armor');

  function render(body) {
    body.classList.add('pn-gmcat');
    const left = el('div', 'gmc-l'), right = el('div', 'gmc-r'); right.dataset.sc = 'gmc-r';
    const top = el('div', 'gmc-top'), inp = el('input'), count = el('span', 'n');
    inp.type = 'search'; inp.placeholder = 'Search every item…'; inp.value = S.q; inp.maxLength = 30; inp.autocomplete = 'off';
    add(top, inp, count);
    const cats = el('div', 'gmc-cats'); cats.dataset.sc = 'gmc-cats';
    for (const [k, label] of CATS) cats.append(btn(label, 'plain' + (S.cat === k ? ' on' : ''), () => { H.sfx('ui'); S.cat = k; UI.refresh(); }));
    const grid = el('div', 'gmc-grid'); grid.dataset.sc = 'gmc-' + S.cat;
    const draw = () => {
      grid.textContent = ''; const l = shown();
      count.textContent = `${l.length}`;
      for (const x of l) {
        const b = btn('', 'gmc-it' + (S.sel === x.key ? ' on' : ''), () => { H.sfx('ui'); S.sel = S.sel === x.key ? null : x.key; S.n = x.block != null ? 64 : 1; S.enh = 0; UI.refresh(); });
        if (x.it) b.style.setProperty('--rc', rc(x.it));
        add(b, iconOf(x), el('span', null, x.name)); b.title = x.name;
        grid.append(b);
      }
      if (!l.length) grid.append(el('div', 'gmc-note', 'Nothing matches.'));
    };
    inp.addEventListener('input', () => { S.q = inp.value.trim().toLowerCase(); draw(); });
    draw();
    add(left, top, cats, grid);
    detail(right);
    add(body, left, right);
  }

  function detail(box) {
    const P = H.P(), x = S.sel && items().find((y) => y.key === S.sel);
    if (!x) {
      add(box, el('div', 'nm', 'Item catalogue'), el('div', 'gmc-note', 'Every item in the game. Tap one, choose how many, then put it in your bag.'),
        el('div', 'gmc-note', `Bag: ${P.bag.filter((e) => !e).length} free of ${P.bag.length} slots.`));
      return;
    }
    if (x.block != null) {
      add(box, add(el('div', 'ttl'), iconOf(x), add(el('div'), el('div', 'nm', x.name), el('div', 'sub', 'Building block'))),
        el('div', 'gmc-note', `You carry ${P.blocks[x.block] || 0}. Blocks go in your hotbar.`), el('div', 'lab', 'How many'));
      box.append(chips([1, 10, 64, 200], S.n, (v) => { S.n = v; }));
      box.append(btn(`Add ${S.n} ${x.name}`, 'gold gmc-go', () => {
        P.blocks[x.block] = Math.min(9999, (P.blocks[x.block] || 0) + S.n); H.sfx('coin'); H.toast(`+${S.n} ${x.name}`, '#c8a8ff'); H.changed('blocks'); UI.refresh();
      }));
      return;
    }
    const it = x.it, stats = rpg.statLines(rpg.entryStats({ id: x.id, n: 1, enh: S.enh }));
    const sub = [TYPE_NAME[it.type] || it.type, it.hero && D.HEROES[it.hero] ? D.HEROES[it.hero].name : '', it.lvl > 1 ? 'level ' + it.lvl : '', ((D.RARITY || [])[it.rarity] || {}).name || ''].filter(Boolean).join(' · ');
    add(box, add(el('div', 'ttl'), iconOf(x), add(el('div'), el('div', 'nm', it.name + (S.enh ? ` +${S.enh}` : '')), el('div', 'sub', sub))));
    if (it.desc) box.append(el('div', 'ds', it.desc));
    if (stats.length) box.append(el('div', 'st', stats.join(' · ')));
    const max = Math.max(1, it.stack || 1);
    if (max > 1) {
      box.append(el('div', 'lab', 'How many'));
      box.append(chips([...new Set([1, 5, 10, 25, max].filter((v) => v <= max))], S.n, (v) => { S.n = v; }));
    } else S.n = Math.min(S.n, 1) || 1;
    if (enhanceable(it)) {
      box.append(el('div', 'lab', 'Enhancement'));
      box.append(chips([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10], S.enh, (v) => { S.enh = v; }, (v) => '+' + v));
    }
    const free = P.bag.filter((e) => !e).length;
    box.append(btn(`Put ${S.n > 1 ? S.n + ' × ' : ''}in my bag`, 'gold gmc-go', () => {
      const left = rpg.addItem(P, x.id, S.n, enhanceable(it) ? S.enh : 0), got = S.n - left;
      if (!got) { H.sfx('error'); H.toast('Your bag is full', '#ff9080'); return; }
      H.sfx('coin'); H.toast(`+${got > 1 ? got + ' × ' : ''}${it.name}${S.enh && enhanceable(it) ? ' +' + S.enh : ''}${left ? ` (${left} did not fit)` : ''}`, '#c8a8ff');
      H.changed('bag'); UI.refresh();
    }));
    box.append(el('div', 'gmc-note', `Bag: ${free} free of ${P.bag.length} slots.`));
  }
  function chips(vals, cur, set, label = String) {
    const c = el('div', 'gmc-chips');
    for (const v of vals) c.append(btn(label(v), 'plain' + (v === cur ? ' on' : ''), () => { H.sfx('ui'); set(v); UI.refresh(); }));
    return c;
  }

  UI.addPanel('gmcat', (body) => render(body), () => ['Item catalogue', 'game master']);
  return { open() { H.openUI('gmcat'); } };
}
