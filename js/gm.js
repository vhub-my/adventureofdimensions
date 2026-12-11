// Adventure of Dimensions — the game master's account control panel (panel 'gm' in js/ui.js's #panel).
// Overview (accounts, who is playing), a sortable player list, a page per player (play time, sessions per day,
// approve / suspend / reset password / sign out / delete) and game-wide analytics (level bands, where players
// are stuck in the story, session length). Data comes from auth.php gm_overview / gm_player / gm_act
// (server/gm.php); the server checks the game master session on every call.
// Game master powers on a player's page: bring them here, go to them, send them to a map spot / waystone / another
// player, heal or revive, give coins and skill points, reset their hero to level 1 (server/gm.php 'tp', 'heal', 'gift',
// 'reset1'; the server sends the command to the player's game, see lib.php aod_realm_push).
// initGM(H): H = { UI, account, ITEMS, HEROES, quest: () => ({ steps, chapters }), sfx(name), toast(msg, colour),
//   me() -> {x, y, z}, where() -> [{id, pid, user, realm, x, y, z, zn, lv}] | null, goTo(p), waystones() -> [{name, zone, x, y, z}],
//   pickMap(text, fn(x, z)), resetMine() }
// returns { open() }.

const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
const add = (p, ...kids) => { for (const k of kids) if (k != null && k !== false) p.append(k); return p; };
const btn = (text, cls, fn) => { const b = el('button', cls, text); b.type = 'button'; if (fn) b.addEventListener('click', fn); return b; };
const num = (n) => (n == null ? '–' : Math.round(n).toLocaleString('en-US'));
function dur(s) {
  s = Math.max(0, Math.round(s || 0));
  if (s < 60) return s + ' s';
  const m = Math.round(s / 60); if (m < 60) return m + ' min';
  const h = Math.floor(m / 60); return h < 48 ? `${h} h ${m % 60 ? (m % 60) + ' m' : ''}`.trim() : `${Math.round(h / 24)} days`;
}
function ago(t, now) {
  if (!t) return 'never';
  const s = Math.max(0, now - t); if (s < 90) return 'just now';
  const m = Math.round(s / 60); if (m < 60) return m + ' min ago';
  const h = Math.round(m / 60); if (h < 36) return h + ' h ago';
  return Math.round(h / 24) + ' days ago';
}
const date = (t) => (t ? new Date(t * 1000).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: '2-digit' }) : '–');
const dayLabel = (d) => new Date(d * 86400000).toLocaleDateString(undefined, { day: 'numeric', month: 'numeric', timeZone: 'UTC' });

const CSS = `
.pn-gm { display: flex !important; flex-direction: column; gap: 6px; }
.gm-tabs { flex: none; display: flex; gap: 4px; align-items: center; flex-wrap: wrap; }
.gm-tabs button { min-height: 38px; padding: 0 14px; font-size: 13px; }
.gm-tabs button.on { background: linear-gradient(#ffe07a, #dc9c22); color: #2a1a00; text-shadow: 0 1px 0 rgba(255,255,255,.45); }
.gm-tabs .sp { flex: 1; }
.gm-sc { flex: 1 1 auto; min-height: 0; overflow: auto; touch-action: pan-x pan-y; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; scrollbar-width: thin; scrollbar-color: #4a5488 transparent; }
.gm-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(128px, 1fr)); gap: 6px; }
.gm-tile { border: 2px solid var(--line); border-radius: 8px; background: rgba(255,255,255,.04); padding: 6px 9px; text-align: left; box-shadow: none; text-shadow: none; font-weight: 700; color: var(--ink); }
button.gm-tile { background: rgba(255,255,255,.04); } button.gm-tile:active { transform: none; }
.gm-tile b { display: block; font-size: 22px; color: #ffe9a0; line-height: 1.15; }
.gm-tile span { display: block; font-size: 11.5px; color: var(--mute); font-weight: 700; }
.gm-tile.hot { border-color: var(--gold); background: rgba(255,215,94,.12); }
.gm-h { font-size: 12px; font-weight: 900; color: var(--gold); letter-spacing: .05em; margin: 8px 0 4px; text-transform: uppercase; }
.gm-note { font-size: 12px; color: var(--mute); font-weight: 600; margin: 4px 0; }
.gm-find { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; }
.gm-find input { flex: 1 1 140px; min-width: 110px; max-width: 260px; min-height: 36px; padding: 4px 8px; text-align: left; }
.gm-find button { min-height: 36px; padding: 0 10px; font-size: 12.5px; }
.gm-find button.on { background: linear-gradient(#ffe07a, #dc9c22); color: #2a1a00; text-shadow: none; }
table.gm-t { border-collapse: separate; border-spacing: 0; font-size: 12.5px; min-width: 100%; white-space: nowrap; }
.gm-t th { position: sticky; top: 0; z-index: 2; background: #232a52; color: var(--mute); font-size: 11px; text-transform: uppercase; letter-spacing: .04em; padding: 6px 7px; text-align: left; cursor: pointer; user-select: none; border-bottom: 2px solid var(--line); }
.gm-t th.on { color: var(--gold); } .gm-t th.num, .gm-t td.num { text-align: right; }
.gm-t td { padding: 6px 7px; border-bottom: 1px solid rgba(255,255,255,.07); font-weight: 700; }
.gm-t tr.row { cursor: pointer; } .gm-t tr.row:hover td, .gm-t tr.row:active td { background: rgba(255,215,94,.09); }
.gm-t td:first-child, .gm-t th:first-child { position: sticky; left: 0; z-index: 1; background: #1a2042; } .gm-t th:first-child { z-index: 3; background: #232a52; }
.gm-t td small { display: block; color: var(--mute); font-size: 11px; font-weight: 600; max-width: 210px; overflow: hidden; text-overflow: ellipsis; }
.gm-dot { display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #555c7a; margin-right: 5px; vertical-align: 1px; }
.gm-dot.on { background: var(--good); box-shadow: 0 0 6px var(--good); }
.gm-st { display: inline-block; padding: 0 6px; border-radius: 8px; font-size: 11px; font-weight: 800; border: 2px solid var(--line); }
.gm-st.ok { background: #2f6b3a; } .gm-st.pending { background: #8a6a12; } .gm-st.suspended { background: #8a3a30; } .gm-st.admin { background: #5a3f99; }
.gm-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }
@media (max-width: 700px) { .gm-two { grid-template-columns: minmax(0, 1fr); } }
.gm-bars { display: flex; align-items: flex-end; gap: 3px; height: 92px; padding: 4px 2px 0; border-bottom: 2px solid var(--edge); }
.gm-bar { flex: 1; min-width: 6px; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; height: 100%; }
.gm-bar i { display: block; width: 100%; background: linear-gradient(#ffe07a, #dc9c22); border-radius: 3px 3px 0 0; min-height: 1px; }
.gm-bar.alt i { background: linear-gradient(#8fb0ff, #4a6bd0); }
.gm-bar em { font-style: normal; font-size: 10px; color: var(--ink); font-weight: 800; }
.gm-lab { display: flex; gap: 3px; padding: 2px 2px 0; } .gm-lab span { flex: 1; min-width: 6px; text-align: center; font-size: 9.5px; color: var(--mute); font-weight: 700; overflow: hidden; }
.gm-hb { display: grid; grid-template-columns: minmax(70px, auto) 1fr auto; gap: 4px 8px; align-items: center; font-size: 12.5px; font-weight: 700; }
.gm-hb .bg { height: 12px; background: rgba(255,255,255,.06); border-radius: 6px; overflow: hidden; } .gm-hb .bg i { display: block; height: 100%; background: linear-gradient(90deg, #dc9c22, #ffe07a); }
.gm-hb small { color: var(--mute); font-weight: 600; }
.gm-steps { display: flex; flex-direction: column; gap: 4px; }
.gm-steps div { display: flex; gap: 8px; align-items: baseline; font-size: 12.5px; font-weight: 700; padding: 4px 6px; border: 2px solid var(--line); border-radius: 6px; background: rgba(255,255,255,.03); }
.gm-steps b { color: #ffe9a0; min-width: 28px; text-align: right; } .gm-steps span { flex: 1; min-width: 0; } .gm-steps small { display: block; color: var(--mute); font-weight: 600; }
.gm-log { display: flex; flex-direction: column; gap: 2px; font-size: 12px; font-weight: 600; color: var(--mute); }
.gm-log b { color: var(--ink); }
.gm-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.gm-head .nm { font-size: 19px; font-weight: 900; color: #ffe9a0; }
.gm-acts { display: flex; flex-wrap: wrap; gap: 6px; }
.gm-acts button { min-height: 40px; padding: 0 12px; font-size: 13px; }
.gm-box { border: 2px solid var(--line); border-radius: 8px; padding: 8px; background: rgba(8,10,22,.45); display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.gm-box.warn { border-color: #d0605a; background: rgba(140,40,40,.25); }
.gm-box .row { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; } .gm-box input { flex: 1 1 150px; min-width: 120px; min-height: 40px; text-align: left; }
.gm-box .row button { min-height: 40px; }
.gm-pass { font-size: 20px; font-weight: 900; color: #7fe37f; letter-spacing: .06em; user-select: all; -webkit-user-select: all; }
.gm-msg { font-size: 12.5px; font-weight: 700; color: var(--bad); } .gm-msg:empty { display: none; }
@media (max-height: 460px) { .gm-tabs button, .gm-find button, .gm-find input { min-height: 32px; } .gm-tile { padding: 3px 8px; } .gm-tile b { font-size: 18px; } .gm-t td { padding: 4px 7px; } }
.gm-load { padding: 30px; text-align: center; color: var(--mute); font-weight: 800; }
.gm-acts.pow button { background: linear-gradient(#7a5ad0, #4a3490); } .gm-acts.pow button.warn { background: linear-gradient(#c8604f, #8a3a30); }
.gm-box select { flex: 1 1 150px; min-width: 120px; min-height: 40px; font: inherit; font-weight: 700; color: var(--ink); background: #1a2042; border: 2px solid var(--line); border-radius: 6px; padding: 0 6px; }
.gm-box input.sm { flex: 0 1 110px; min-width: 80px; }
button.armed { background: linear-gradient(#ff7a5a, #c0301c) !important; }
`;

export function initGM(H) {
  const { UI, account } = H;
  const S = { tab: 'overview', data: null, loading: false, err: '', sort: 'seen', dir: -1, filter: 'all', q: '', id: null, det: null, detErr: '', box: null, pass: null, msg: '' };
  let prices = null;
  const priceTable = () => {
    if (prices) return prices;
    prices = {};
    for (const id in H.ITEMS) { const it = H.ITEMS[id]; if (it && it.price > 0) prices[id] = [it.price, it.tier || 0, it.type === 'weapon' || it.type === 'armor' ? 1 : 0]; }
    return prices;
  };
  const st = document.createElement('style'); st.textContent = CSS; document.head.append(st);
  const live = () => UI.current === 'gm';
  const refresh = () => { if (live()) UI.refresh(); };

  // ---- story labels from the client's quest list
  function stepLabel(step, ended) {
    if (ended) return ['The end', 'Finished the story'];
    const q = H.quest(), s = q.steps[step];
    if (!s) return ['Step ' + step, ''];
    const c = s.ch ?? 0, ch = q.chapters.find((x) => x.ch === c), same = (x) => (x.ch ?? 0) === c;
    return [`${ch ? ch.name : 'Chapter ' + (c + 1)} · ${q.steps.slice(0, step + 1).filter(same).length}/${q.steps.filter(same).length}`, s.text || ''];
  }
  const heroName = (k) => (H.HEROES[k] ? H.HEROES[k].name : k || '–');

  async function load() {
    S.loading = true; S.err = ''; refresh();
    const r = await account.gm('gm_overview', { prices: priceTable() });
    S.loading = false;
    if (r.ok) S.data = r; else S.err = r.msg || 'Could not load the players.';
    refresh();
  }
  async function loadPlayer(id) {
    S.id = id; S.det = null; S.detErr = ''; S.box = null; S.pass = null; S.msg = ''; S.tab = 'player'; refresh();
    const r = await account.gm('gm_player', { id, prices: priceTable() });
    if (S.id !== id) return;
    if (r.ok) S.det = r; else S.detErr = r.msg || 'Could not load this player.';
    refresh();
  }
  async function act(op, extra = {}, who = null) {
    if (!S.det && !who) return;
    const p = who || S.det.p;
    const r = await account.gm('gm_act', { id: p.id, op, ...extra });
    if (!r.ok) { S.msg = r.msg || 'That did not work.'; if (!live()) H.toast(S.msg, '#ff9080'); H.sfx('ui'); refresh(); return; }
    H.sfx('equip');
    const later = `${p.user} is not in the game: it happens when they next play.`;
    const done = { approve: `${p.user} can play now.`, reject: `${p.user}'s request was removed.`, suspend: `${p.user} is paused and signed out.`, unsuspend: `${p.user} can play again.`,
      logout: `${p.user} was signed out everywhere.`, password: `New password set for ${p.user}.`, delete: `${p.user} was deleted.`, restore: `${p.user}'s hero was restored.`,
      reset1: `${p.user}'s hero is back to level 1${r.now ? ' (their game restarts now)' : ''}. A backup was kept.`,
      tp: r.now ? `${p.user} was teleported.` : later, heal: `${p.user} was healed.`, gift: r.now ? `Gift sent to ${p.user}.` : later }[op];
    H.toast(done, '#c8a8ff');
    if (who) return;
    S.data = null; load();
    if (op === 'delete' || op === 'reject') { S.tab = 'players'; S.id = null; S.det = null; return; }
    const keepPass = op === 'password' ? r.pass : null;
    await loadPlayer(p.id);
    if (keepPass) { S.pass = keepPass; S.box = 'pass'; refresh(); }
  }

  // ---- the panel
  function render(body) {
    body.classList.add('pn-gm');
    const tabs = el('div', 'gm-tabs');
    for (const [k, label] of [['overview', 'Overview'], ['players', 'Players'], ['stats', 'Analytics']]) {
      tabs.append(btn(label, 'plain' + (S.tab === k || (k === 'players' && S.tab === 'player') ? ' on' : ''), () => { H.sfx('ui'); S.tab = k; S.id = null; UI.refresh(); }));
    }
    add(tabs, el('span', 'sp'), btn(S.loading ? 'Loading…' : '↻ Refresh', 'alt', () => { H.sfx('ui'); if (S.tab === 'player' && S.id) loadPlayer(S.id); load(); }));
    const sc = el('div', 'gm-sc'); sc.dataset.sc = 'gm-' + S.tab;
    add(body, tabs, sc);
    if (S.tab === 'player') return renderPlayer(sc);
    if (!S.data) { sc.append(el('div', 'gm-load', S.err || 'Loading the players…')); if (!S.loading && !S.err) load(); return; }
    if (S.tab === 'overview') renderOverview(sc);
    else if (S.tab === 'players') renderPlayers(sc);
    else renderStats(sc);
  }

  const tile = (value, label, fn, hot) => { const t = fn ? btn('', 'gm-tile' + (hot ? ' hot' : ''), fn) : el('div', 'gm-tile' + (hot ? ' hot' : '')); add(t, el('b', null, value), el('span', null, label)); return t; };
  const goPlayers = (f) => () => { H.sfx('ui'); S.filter = f; S.tab = 'players'; UI.refresh(); };

  function renderOverview(sc) {
    const d = S.data, s = d.stats;
    add(sc, add(el('div', 'gm-tiles'),
      tile(num(s.total), 'accounts', goPlayers('all')),
      tile(num(s.now), 'playing now', goPlayers('online'), s.now > 0),
      tile(num(s.day), 'active in the last 24 h', goPlayers('day')),
      tile(num(s.week), 'active this week', goPlayers('week')),
      tile(num(s.pending), 'waiting for approval', goPlayers('pending'), s.pending > 0),
      tile(num(s.suspended), 'suspended', goPlayers('suspended')),
      tile(num(s.new7), 'new this week'),
      tile(dur(s.avgSession), 'average session (14 days)')));
    const pend = d.list.filter((p) => p.status === 'pending');
    if (pend.length) {
      sc.append(el('div', 'gm-h', 'Waiting for approval'));
      sc.append(table(pend.slice(0, 20), true));
    }
    const on = d.list.filter((p) => p.online);
    sc.append(el('div', 'gm-h', `Playing now (${on.length})`));
    if (on.length) sc.append(table(on, true)); else sc.append(el('div', 'gm-note', 'Nobody is in the game right now.'));
    sc.append(el('div', 'gm-h', 'Game master actions'));
    sc.append(logList(d.log, d.now, true));
  }

  const COLS = [
    ['user', 'Player'], ['status', 'Status'], ['hero', 'Hero'], ['lv', 'Lv', 1], ['step', 'Story'], ['coins', 'Coins', 1], ['worth', 'Net worth', 1],
    ['kills', 'Kills', 1], ['deaths', 'Deaths', 1], ['play', 'Play time', 1], ['seen', 'Last active'], ['created', 'Joined'], ['realm', 'Online'],
  ];
  function matches(p) {
    const now = S.data.now;
    if (S.q && !(p.user.toLowerCase().includes(S.q) || (p.name || '').toLowerCase().includes(S.q))) return false;
    switch (S.filter) {
      case 'online': return !!p.online;
      case 'day': return p.seen > now - 86400;
      case 'week': return p.seen > now - 7 * 86400;
      case 'pending': case 'suspended': return p.status === S.filter;
    }
    return true;
  }
  function sorted(list) {
    const k = S.sort, dir = S.dir;
    const val = (p) => (k === 'user' ? p.user.toLowerCase() : k === 'hero' ? heroName(p.hero) : k === 'status' ? p.status : k === 'realm' ? (p.online ? 1 + (p.realm || 0) : 0) : k === 'step' ? (p.end ? 1e6 : p.step ?? -1) : p[k] ?? -1);
    return list.slice().sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || a.id - b.id; });
  }
  function table(list, mini) {
    const now = S.data ? S.data.now : Date.now() / 1000, t = el('table', 'gm-t'), hr = el('tr');
    for (const [k, label, isNum] of COLS) {
      const th = el('th', (isNum ? 'num' : '') + (S.sort === k && !mini ? ' on' : ''), label + (S.sort === k && !mini ? (S.dir > 0 ? ' ▲' : ' ▼') : ''));
      if (!mini) th.addEventListener('click', () => { H.sfx('ui'); if (S.sort === k) S.dir = -S.dir; else { S.sort = k; S.dir = isNum || k === 'seen' || k === 'created' || k === 'step' ? -1 : 1; } UI.refresh(); });
      hr.append(th);
    }
    const tb = el('tbody');
    add(t, add(el('thead'), hr), tb);
    for (const p of list) {
      const tr = el('tr', 'row'), td = (v, cls, sub) => { const c = el('td', cls || null, v); if (sub) c.append(el('small', null, sub)); tr.append(c); return c; };
      const nm = td(''); add(nm, el('span', 'gm-dot' + (p.online ? ' on' : '')), document.createTextNode(p.user));
      const stc = td(''); stc.append(el('span', 'gm-st ' + (p.admin ? 'admin' : p.status), p.admin ? 'game master' : p.status === 'ok' ? 'ok' : p.status));
      const has = p.lv != null;
      td(has ? heroName(p.hero) : '–'); td(has ? p.lv : '–', 'num');
      if (has) { const [a, b] = stepLabel(p.step, p.end); td(a, null, b); } else td('–');
      td(has ? num(p.coins) : '–', 'num'); td(has ? num(p.worth) : '–', 'num'); td(has ? num(p.kills) : '–', 'num'); td(has ? num(p.deaths) : '–', 'num');
      td(has ? dur(p.play) : '–', 'num'); td(ago(p.seen, now)); td(date(p.created)); td(p.online ? (p.realm ? 'Realm ' + p.realm : 'yes') : '–');
      tr.addEventListener('click', () => { H.sfx('ui'); loadPlayer(p.id); });
      tb.append(tr);
    }
    return t;
  }
  function renderPlayers(sc) {
    const d = S.data, find = el('div', 'gm-find'), inp = el('input');
    inp.type = 'search'; inp.placeholder = 'Find a player'; inp.value = S.q; inp.maxLength = 20; inp.autocomplete = 'off';
    const wrap = el('div');
    const draw = () => { const l = sorted(d.list.filter(matches)); wrap.textContent = ''; wrap.append(l.length ? table(l) : el('div', 'gm-note', 'No players match.')); count.textContent = `${l.length} of ${d.list.length}`; };
    inp.addEventListener('input', () => { S.q = inp.value.trim().toLowerCase(); draw(); });
    find.append(inp);
    for (const [k, label] of [['all', 'All'], ['online', 'Online'], ['day', '24 h'], ['week', 'Week'], ['pending', 'Pending'], ['suspended', 'Suspended']]) {
      find.append(btn(label, 'plain' + (S.filter === k ? ' on' : ''), () => { H.sfx('ui'); S.filter = k; UI.refresh(); }));
    }
    const count = el('span', 'gm-note');
    find.append(count);
    add(sc, find, wrap, el('div', 'gm-note', 'Tap a column to sort, tap a player for details. Net worth = coins + bag + storage + equipment (shop prices, smith costs for +N gear).'));
    draw();
  }

  function bars(days, today, val, label, alt) {
    const box = el('div'), b = el('div', 'gm-bars'), lab = el('div', 'gm-lab');
    const by = {}; for (const x of days) by[x.day] = x;
    const vals = []; for (let d = today - 13; d <= today; d++) vals.push([d, by[d] ? val(by[d]) : 0]);
    const max = Math.max(1, ...vals.map((v) => v[1]));
    for (const [d, v] of vals) {
      const c = el('div', 'gm-bar' + (alt ? ' alt' : '')), i = el('i'); i.style.height = (v / max * 78) + '%';
      c.title = `${dayLabel(d)}: ${label(v)}`;
      add(c, el('em', null, v ? label(v) : ''), i); b.append(c);
      lab.append(el('span', null, d === today ? 'today' : dayLabel(d)));
    }
    return add(box, b, lab);
  }
  function hbars(rows) {
    const g = el('div', 'gm-hb'), max = Math.max(1, ...rows.map((r) => r[1]));
    for (const [l, v, sub] of rows) { const bg = el('div', 'bg'), i = el('i'); i.style.width = (v / max * 100) + '%'; bg.append(i); add(g, el('span', null, l), bg, add(el('span', null, String(v)), sub ? el('small', null, ' ' + sub) : null)); }
    return g;
  }
  function logList(log, now, who) {
    const l = el('div', 'gm-log');
    if (!log || !log.length) { l.append(el('span', null, 'Nothing yet.')); return l; }
    const V = { approve: 'approved', reject: 'rejected', suspend: 'suspended', unsuspend: 'un-suspended', logout: 'signed out', password: 'reset the password of', delete: 'deleted', restore: 'restored a backup of',
      reset1: 'reset the hero of', tp: 'teleported', heal: 'healed', gift: 'gave a gift to' };
    for (const x of log) { const r = el('div'); add(r, el('b', null, x.gm), document.createTextNode(` ${V[x.act] || x.act} `), who ? el('b', null, x.who) : null, document.createTextNode(` · ${ago(x.t, now)}${x.info ? ' · ' + x.info : ''}`)); l.append(r); }
    return l;
  }

  function renderStats(sc) {
    const d = S.data, s = d.stats, played = d.list.filter((p) => p.lv != null && !p.admin && p.status !== 'pending');
    add(sc, add(el('div', 'gm-tiles'),
      tile(dur(s.avgSession), 'average session'), tile(num(s.sessions14), 'sessions in 14 days'), tile(dur(s.secs14), 'played in 14 days'),
      tile(played.length ? Math.round(played.reduce((a, p) => a + p.lv, 0) / played.length) : '–', 'average level'),
      tile(played.length ? dur(played.reduce((a, p) => a + (p.play || 0), 0) / played.length) : '–', 'average hero play time')));
    const two = el('div', 'gm-two'), c1 = el('div'), c2 = el('div');
    c1.append(el('div', 'gm-h', 'Players per level'));
    c1.append(hbars(d.bands.map((n, i) => [i === 0 ? 'Lv 1–9' : i === 9 ? 'Lv 90–100' : `Lv ${i * 10}–${i * 10 + 9}`, n])));
    c1.append(el('div', 'gm-h', 'Players per day (14 days)'));
    c1.append(bars(d.days, d.today, (x) => x.players, (v) => String(v), true));
    c1.append(el('div', 'gm-h', 'Minutes played per day'));
    c1.append(bars(d.days, d.today, (x) => Math.round(x.secs / 60), (v) => v + 'm'));
    c2.append(el('div', 'gm-h', 'Where players are in the story'));
    c2.append(el('div', 'gm-note', 'The most common current story step. A big number on one step may mean players are stuck there.'));
    const steps = el('div', 'gm-steps');
    if (!d.steps.length) steps.append(el('div', null, 'No saves yet.'));
    for (const [step, n] of d.steps) { const [a, b] = stepLabel(step, false); steps.append(add(el('div'), el('b', null, String(n)), add(el('span', null, a), el('small', null, `Step ${step}: ${b}`)))); }
    c2.append(steps);
    add(sc, add(two, c1, c2));
  }

  function renderPlayer(sc) {
    if (S.detErr) { sc.append(el('div', 'gm-load', S.detErr)); return; }
    if (!S.det) { sc.append(el('div', 'gm-load', 'Loading…')); return; }
    const { p, now, today, log } = S.det, has = p.lv != null;
    const head = el('div', 'gm-head');
    add(head, btn('‹ Players', 'plain', () => { H.sfx('ui'); S.tab = 'players'; S.id = null; UI.refresh(); }), el('span', 'gm-dot' + (p.online ? ' on' : '')), el('span', 'nm', p.user),
      el('span', 'gm-st ' + (p.admin ? 'admin' : p.status), p.admin ? 'game master' : p.status),
      el('span', 'gm-note', p.online ? `playing now${p.realm ? ' in realm ' + p.realm : ''}` : `last active ${ago(p.seen, now)}`));
    sc.append(head);
    const tiles = el('div', 'gm-tiles');
    if (has) {
      const [a, b] = stepLabel(p.step, p.end);
      add(tiles, tile(heroName(p.hero), 'hero'), tile(p.lv, 'level'), tile(num(p.coins), 'coins'), tile(num(p.worth), 'net worth'),
        tile(dur(p.play), 'hero play time'), tile(num(p.kills), 'monsters beaten'), tile(num(p.deaths), 'times defeated'), tile(`${p.elems}/4`, 'temple trials'),
        tile(num(p.chests), 'chests'), tile(num(p.bounties), 'bounties'), p.pet ? tile(`Lv ${p.pet[1]}`, 'companion') : null);
      sc.append(tiles);
      sc.append(add(el('div', 'gm-note'), el('b', null, 'Story: '), document.createTextNode(`${a} — ${b}`)));
    } else { add(tiles, tile('–', 'no hero saved yet')); sc.append(tiles); }
    sc.append(add(el('div', 'gm-tiles'), tile(dur(p.secs60), 'online, last 60 days'), tile(num(p.n60), 'sessions, 60 days'), tile(num(p.active60), 'days played, 60 days'),
      tile(p.n60 ? dur(p.secs60 / p.n60) : '–', 'average session'), tile(date(p.created), 'joined'), tile(p.saved ? ago(p.saved, now) : 'never', 'last save'), tile(num(p.devices), 'devices signed in')));
    const two = el('div', 'gm-two'), c1 = el('div'), c2 = el('div');
    c1.append(el('div', 'gm-h', 'Minutes per day (14 days)'));
    c1.append(bars(p.days, today, (x) => Math.round(x.secs / 60), (v) => v + 'm'));
    c1.append(el('div', 'gm-h', 'Sessions per day'));
    c1.append(bars(p.days, today, (x) => x.n, (v) => String(v), true));
    c2.append(el('div', 'gm-h', 'Controls'));
    const acts = el('div', 'gm-acts'), msg = el('div', 'gm-msg', S.msg);
    const box = (k) => () => { H.sfx('ui'); S.box = S.box === k ? null : k; S.msg = ''; if (k !== 'pass') S.pass = null; UI.refresh(); };
    if (!p.admin) {
      if (p.status === 'pending') add(acts, btn('Approve', '', () => act('approve')), btn('Reject', 'warn', () => act('reject')));
      if (p.status === 'ok') acts.append(btn('Suspend', 'warn', box('suspend')));
      if (p.status === 'suspended') acts.append(btn('Unsuspend', '', () => act('unsuspend')));
      if (p.status !== 'pending') acts.append(btn('Reset password', 'alt', box('pass')));
    }
    acts.append(btn('Sign out everywhere', 'alt', () => act('logout')));
    if (p.backups && p.backups.length) acts.append(btn('Restore a backup', 'alt', box('restore')));
    if (!p.admin) acts.append(btn('Delete account', 'warn', box('delete')));
    add(c2, acts, msg);
    // game master powers on this player's hero
    const mine = String(p.user).toLowerCase() === String(account.user || '').toLowerCase();
    if (p.status === 'ok' && has) {
      c2.append(el('div', 'gm-h', 'Game master powers'));
      const pw = el('div', 'gm-acts pow');
      if (!mine) {
        add(pw, btn('Bring here', '', () => act('tp', { ...H.me(), place: 'next to the game master' })),
          btn('Go to them', '', async () => { H.sfx('ui'); const l = await H.where(); const q = l && l.find((x) => x.id === p.id); if (q) H.goTo(q); else { S.msg = `${p.user} is not in the game right now.`; refresh(); } }),
          btn('Send to…', '', box('send')), btn('Heal / revive', '', () => act('heal')), btn('Give coins…', '', box('gift')));
      }
      pw.append(btn(mine ? 'Reset my hero to level 1' : 'Reset to level 1…', 'warn', mine ? () => { H.sfx('ui'); H.resetMine(); } : box('reset1')));
      c2.append(pw);
      c2.append(el('div', 'gm-note', p.online ? 'Teleports, healing and gifts reach their game at once.' : 'Not playing now: a teleport or gift waits in their save for the next time they play (healing only works while they play).'));
    }
    if (S.box === 'suspend') {
      const b = el('div', 'gm-box warn');
      add(b, el('div', 'gm-note', `${p.user} will be signed out and cannot log in until you unsuspend the account. Their hero is kept.`),
        add(el('div', 'row'), btn('Suspend ' + p.user, 'warn', () => act('suspend')), btn('Cancel', 'plain', box('suspend'))));
      c2.append(b);
    } else if (S.box === 'pass') {
      const b = el('div', 'gm-box');
      if (S.pass) {
        add(b, el('div', 'gm-note', `The new password for ${p.user} (shown only now, write it down):`), el('div', 'gm-pass', S.pass),
          el('div', 'gm-note', 'They are signed out everywhere. Ask them to change it in Account after logging in.'), add(el('div', 'row'), btn('Done', 'gold', () => { S.pass = null; S.box = null; UI.refresh(); })));
        requestAnimationFrame(() => { if (b.isConnected) b.scrollIntoView({ block: 'nearest' }); });
      } else {
        const inp = el('input'); inp.type = 'text'; inp.placeholder = 'New password (empty = make one up)'; inp.maxLength = 64; inp.autocomplete = 'off';
        add(b, el('div', 'gm-note', 'Sets a temporary password and signs the player out everywhere.'),
          add(el('div', 'row'), inp, btn('Set password', 'alt', () => { const v = inp.value.trim(); if (v && (v.length < 6 || v.length > 64)) { S.msg = 'Passwords need 6 to 64 characters.'; UI.refresh(); return; } act('password', v ? { pass: v } : {}); })));
      }
      c2.append(b);
    } else if (S.box === 'restore') {
      // daily copies (14 days), the copy kept before "Start over" or an earlier restore, and the save before the last one
      const b = el('div', 'gm-box'), K = { day: 'start of the day', reset: 'before Start over', restore: 'before a restore', gmreset: 'before a game master reset', prev: 'the save before the last' };
      add(b, el('div', 'gm-note', `Puts ${p.user}'s hero back the way it was at that time. The hero as it is now is kept as a backup too. If they are playing, their game stops and loads the restored hero.`));
      for (const k of p.backups) {
        const when = k.t ? new Date(k.t * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '–';
        const what = k.lv ? `${heroName(k.hero)} Lv ${k.lv} · ${stepLabel(k.step, k.end)[0]} · played ${dur(k.pt)}` : 'no hero';
        add(b, add(el('div', 'row'), el('span', 'gm-note', `${when} (${K[k.kind] || k.kind}) — ${what}`), btn('Restore', 'warn', () => act('restore', { bak: k.id }))));
      }
      c2.append(b);
      requestAnimationFrame(() => { if (b.isConnected) b.scrollIntoView({ block: 'nearest' }); });
    } else if (S.box === 'send') {
      const b = el('div', 'gm-box');
      add(b, el('div', 'gm-note', `Where should ${p.user} go?`),
        add(el('div', 'row'), btn('A spot on the map', 'alt', () => { const who = p; H.pickMap(`tap where to send ${who.user}`, (x, z) => act('tp', { x, z, place: 'map' }, who)); })));
      const ws = el('select'), wl = H.waystones();
      wl.forEach((w, i) => { const o = el('option', null, `${w.name}${w.zone ? ' · ' + w.zone : ''}`); o.value = i; ws.append(o); });
      add(b, add(el('div', 'row'), ws, btn('Send to waystone', 'alt', () => { const w = wl[+ws.value]; if (w) act('tp', { x: w.x, y: w.y, z: w.z, place: w.name }); })));
      const ps = el('select'), prow = add(el('div', 'row'), ps, btn('Send to player', 'alt', () => { if (ps.value) act('tp', { near: +ps.value }); }));
      ps.append(el('option', null, 'Loading players…')); ps.disabled = true;
      H.where().then((l) => {
        ps.textContent = ''; const others = (l || []).filter((x) => x.id !== p.id);
        if (!others.length) { ps.append(el('option', null, l ? 'Nobody else is playing' : 'Could not load the players')); return; }
        ps.disabled = false; for (const x of others) { const o = el('option', null, `${x.user} (level ${x.lv}, realm ${x.realm})`); o.value = x.id; ps.append(o); }
      });
      add(b, prow, el('div', 'gm-note', 'A player in another realm will not see the other players there until they change realm.'));
      c2.append(b);
      requestAnimationFrame(() => { if (b.isConnected) b.scrollIntoView({ block: 'nearest' }); });
    } else if (S.box === 'gift') {
      const b = el('div', 'gm-box'), ci = el('input'), si = el('input');
      ci.type = 'number'; ci.min = 0; ci.max = 1000000; ci.placeholder = 'Coins'; ci.className = 'sm'; ci.inputMode = 'numeric';
      si.type = 'number'; si.min = 0; si.max = 100; si.placeholder = 'Skill points'; si.className = 'sm'; si.inputMode = 'numeric';
      add(b, el('div', 'gm-note', `A gift for ${p.user}: coins (up to 1,000,000) and skill points (up to 100).`),
        add(el('div', 'row'), ci, si, btn('Give', 'gold', () => { const c = Math.max(0, Math.min(1000000, +ci.value || 0)), sp = Math.max(0, Math.min(100, +si.value || 0)); if (!c && !sp) { S.msg = 'Type how many coins or skill points.'; refresh(); return; } act('gift', { coins: c, sp }); })));
      c2.append(b);
      requestAnimationFrame(() => { if (b.isConnected) b.scrollIntoView({ block: 'nearest' }); });
    } else if (S.box === 'reset1') {
      const b = el('div', 'gm-box warn'); let armed = false, tm = 0;
      const go = btn(`Reset ${p.user} to level 1`, 'warn', () => {
        if (!armed) { armed = true; go.textContent = 'Tap again to confirm'; go.classList.add('armed'); H.sfx('ui'); tm = setTimeout(() => { armed = false; go.textContent = `Reset ${p.user} to level 1`; go.classList.remove('armed'); }, 4000); return; }
        clearTimeout(tm); act('reset1');
      });
      add(b, el('div', 'gm-note', `${p.user}'s ${heroName(p.hero)} (level ${p.lv}) starts again as a brand-new hero: level 1, the start of the story, no items or coins. The hero, name and look stay.`),
        el('div', 'gm-note', 'A backup is kept first: Restore a backup ("before a game master reset") undoes it. If they are playing, their game restarts with the new hero.'),
        add(el('div', 'row'), go, btn('Cancel', 'plain', box('reset1'))));
      c2.append(b);
      requestAnimationFrame(() => { if (b.isConnected) b.scrollIntoView({ block: 'nearest' }); });
    } else if (S.box === 'delete') {
      const b = el('div', 'gm-box warn'), inp = el('input');
      inp.type = 'text'; inp.placeholder = 'Type ' + p.user; inp.maxLength = 20; inp.autocomplete = 'off';
      add(b, el('div', 'gm-note', `This deletes ${p.user} and their hero for ever. Type the account name to confirm.`),
        add(el('div', 'row'), inp, btn('Delete for ever', 'warn', () => act('delete', { confirm: inp.value.trim() }))));
      c2.append(b);
    }
    c2.append(el('div', 'gm-h', 'Game master actions on this account'));
    c2.append(logList(log, now, false));
    add(sc, add(two, c1, c2));
  }

  UI.addPanel('gm', (body) => render(body), () => ['Players', 'game master']);
  return {
    open(tab) { S.tab = tab || (S.tab === 'player' ? 'players' : S.tab); S.id = null; S.data = null; S.err = ''; H.openUI('gm'); },
  };
}
