// Adventure of Dimensions — the game menu (Menu button / Esc / P) and the icons of the HUD quick buttons.
//
// The menu is one board of sections, so every choice is one tap away and nothing hides behind tabs:
//   Hero (Wardrobe, Companion) · Adventure (Journal and other activities, Item Catalogue, Monster Book, Guide) ·
//   Realm (Players and party, Account, Save, What's new) · Settings (Controls, Graphics (its own page: quality, frame rate, view distance, sharpness, grass, air particles, environment effects), Camera, Music, Sound effects, Quest guide, Friend markers, Coach Quill, Full screen) ·
//   Game master (GM only: tools, skip training).
// It never repeats the always-visible quick buttons: Bag and Skills are the top-right buttons, Quests is the quest
// scroll and Map is the minimap. The footer says so, and their keys (B K J M) also work while the menu is open.
//
// main.js owns the modal state: openPause() shows #menu with class "gm" and calls open(); openMenu() (the plain list
// menu used by GM tools and NPCs) swaps the board out and offers "Back" when it was opened from here.

const O = '#10131f';
const svg = (body) => `<svg viewBox="0 0 48 48" aria-hidden="true"><g stroke="${O}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const hl = (d) => `<path d="${d}" fill="rgba(255,255,255,.5)" stroke="none"/>`;
function starD(cx, cy, ro, ri, n = 5) {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = (-90 + i * 180 / n) * Math.PI / 180; d += (i ? 'L' : 'M') + (cx + r * Math.cos(a)).toFixed(1) + ' ' + (cy + r * Math.sin(a)).toFixed(1); }
  return d + 'Z';
}

// original vector icons on a 48 grid: dark outlines, flat fills, one highlight
export const MENU_ICONS = {
  bag: svg('<path d="M18 15v-3a6 6 0 0 1 12 0v3" fill="none"/><path d="M13 15h22a4 4 0 0 1 4 4v20a4 4 0 0 1-4 4H13a4 4 0 0 1-4-4V19a4 4 0 0 1 4-4z" fill="#c0843e"/><path d="M9 21h30v8H9z" fill="#8a5a2a"/><rect x="20" y="25" width="8" height="8" rx="1" fill="#ffd75e"/>' + hl('M13 18h8v2h-8z')),
  skills: svg(`<path d="${starD(24, 25, 19, 8.5)}" fill="#ffd75e"/><path d="${starD(24, 25, 9, 4)}" fill="#fff4c0" stroke="none"/>`),
  menu: svg('<rect x="8" y="10" width="32" height="7" rx="2" fill="#ffd75e"/><rect x="8" y="21" width="32" height="7" rx="2" fill="#ffd75e"/><rect x="8" y="32" width="32" height="7" rx="2" fill="#ffd75e"/>' + hl('M10 12h14v2H10zM10 23h14v2H10zM10 34h14v2H10z')),
  wardrobe: svg('<path d="M17 7l-11 7 4 9 5-2v20h18V21l5 2 4-9-11-7c-1 4-4 6-7 6s-6-2-7-6z" fill="#5a8ae0"/><path d="M17 7c1 4 4 6 7 6s6-2 7-6" fill="none" stroke="#ffd75e" stroke-width="3"/><path d="M15 34h18" stroke="#ffd75e" stroke-width="3"/>' + hl('M12 14l4-3 1 3-3 2z')),
  companion: svg('<ellipse cx="24" cy="32" rx="10" ry="8" fill="#ff9a6a"/><circle cx="11" cy="21" r="4.5" fill="#ff9a6a"/><circle cx="18" cy="12" r="4.5" fill="#ff9a6a"/><circle cx="30" cy="12" r="4.5" fill="#ff9a6a"/><circle cx="37" cy="21" r="4.5" fill="#ff9a6a"/>' + hl('M18 28q4-4 9-2l-1 3q-4-1-6 1z')),
  journal: svg(`<path d="M9 8h26a4 4 0 0 1 4 4v28H13a4 4 0 0 1-4-4z" fill="#3fae6c"/><path d="M9 36a4 4 0 0 1 4-4h26" fill="none"/><path d="M13 36h26v4" fill="#f3e2b3"/><path d="${starD(25, 20, 8, 3.6)}" fill="#ffd75e"/>`),
  book: svg('<path d="M9 8h26a4 4 0 0 1 4 4v28H13a4 4 0 0 1-4-4z" fill="#8a5cd0"/><path d="M13 36h26v4" fill="#f3e2b3"/><path d="M9 36a4 4 0 0 1 4-4h26" fill="none"/><path d="M16 26q8-14 16 0z" fill="#ff7a5a"/><circle cx="21" cy="22" r="1.6" fill="#fff" stroke="none"/><circle cx="27" cy="22" r="1.6" fill="#fff" stroke="none"/><path d="M19 26l2 3 2-3M25 26l2 3 2-3" fill="#fff" stroke-width="1.4"/>'),
  catalog: svg('<path d="M14 9h12v4l-2 2v4l7 8a6 6 0 0 1-5 10H12a6 6 0 0 1-5-10l7-8v-4l-2-2z" fill="#4cc0ff"/><path d="M8.5 30h23" stroke="none"/><path d="M9 31l5-6h12l5 6a5 5 0 0 1-4 5H13a5 5 0 0 1-4-5z" fill="#ff8ab8" stroke="none"/><circle cx="33" cy="19" r="8.5" fill="#dff4ff"/><path d="M39 25l5 5" stroke-width="5"/>' + hl('M29 15a5 5 0 0 1 5-2l-1 2a3 3 0 0 0-3 1z')),
  guide: svg('<circle cx="24" cy="24" r="17" fill="#4cc0ff"/><path d="M18 19a6 6 0 1 1 9 5c-2 1-3 2-3 5" fill="none" stroke="#fff" stroke-width="4.4"/><circle cx="24" cy="35" r="2.6" fill="#fff"/>'),
  party: svg('<circle cx="17" cy="16" r="6" fill="#ffd0a0"/><path d="M6 38c0-8 5-13 11-13s11 5 11 13z" fill="#4cc0ff"/><circle cx="32" cy="17" r="6" fill="#ffd0a0"/><path d="M22 39c0-8 4-12 10-12s10 4 10 12z" fill="#8fd14f"/>'),
  account: svg('<path d="M24 5l16 6v11c0 10-7 18-16 21C15 40 8 32 8 22V11z" fill="#5a7ac8"/><circle cx="24" cy="19" r="5" fill="#ffd0a0"/><path d="M15 33c1-5 5-8 9-8s8 3 9 8" fill="#ffd75e"/>'),
  save: svg('<path d="M9 9h25l5 5v25H9z" fill="#4c8ad0"/><path d="M15 9h16v10H15z" fill="#dfe5f0"/><path d="M27 11v6" stroke-width="3"/><path d="M14 26h20v13H14z" fill="#f6f2e4"/><path d="M17 31h14M17 35h10" stroke-width="2"/>'),
  controls: svg('<path d="M14 15h20c6 0 9 5 10 12s-1 11-5 11c-3 0-5-3-7-6H16c-2 3-4 6-7 6-4 0-6-4-5-11s4-12 10-12z" fill="#6f7fb8"/><path d="M14 21v8M10 25h8" stroke="#fff" stroke-width="3"/><circle cx="31" cy="22" r="2.4" fill="#ff7a5a"/><circle cx="36" cy="27" r="2.4" fill="#8fd14f"/>'),
  graphics: svg('<rect x="6" y="9" width="36" height="30" rx="3" fill="#4cc0ff"/><circle cx="32" cy="18" r="4.5" fill="#ffd75e"/><path d="M6 33l10-12 9 10 5-5 12 11v2H6z" fill="#8fd14f"/>'),
  music: svg('<path d="M19 33V11l20-5v22" fill="none" stroke-width="3"/><ellipse cx="14" cy="34" rx="6" ry="5" fill="#ff8ab8"/><ellipse cx="34" cy="29" rx="6" ry="5" fill="#ff8ab8"/><path d="M19 15l20-5" stroke-width="3"/>'),
  musicOff: svg('<path d="M19 33V11l20-5v22" fill="none" stroke-width="3" opacity=".45"/><ellipse cx="14" cy="34" rx="6" ry="5" fill="#8a93b8"/><ellipse cx="34" cy="29" rx="6" ry="5" fill="#8a93b8"/><path d="M8 8l32 32" stroke="#e2504a" stroke-width="5"/>'),
  sound: svg('<path d="M8 19h8l10-8v26l-10-8H8z" fill="#ffd75e"/><path d="M31 18q4 6 0 12M35 14q7 10 0 20" fill="none" stroke-width="3.4"/>'),
  camera: svg('<path d="M6 16a3 3 0 0 1 3-3h7l3-4h10l3 4h7a3 3 0 0 1 3 3v19a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#5a8ae0"/><circle cx="24" cy="25" r="8.5" fill="#2b3150"/><circle cx="24" cy="25" r="4.5" fill="#9fe0ff"/><rect x="34" y="17" width="5" height="3" rx="1" fill="#ffd75e"/>' + hl('M10 17h6v2h-6z')),
  compass: svg('<circle cx="24" cy="24" r="17" fill="#2b3150"/><circle cx="24" cy="24" r="17" fill="none" stroke="#ffd75e" stroke-width="3"/><path d="M24 9l6 17h-12z" fill="#ffd75e"/><path d="M24 39l-6-13h12z" fill="#8a93b8"/>'),
  soundOff: svg('<path d="M8 19h8l10-8v26l-10-8H8z" fill="#8a93b8"/><path d="M8 8l32 32" stroke="#e2504a" stroke-width="5"/>'),
  fullscreen: svg('<rect x="8" y="10" width="32" height="28" rx="3" fill="#2a335e"/><path d="M6 17V8h9M33 8h9v9M42 31v9h-9M15 40H6v-9" fill="none" stroke="#ffd75e" stroke-width="4"/>'),
  gm: svg('<path d="M7 36l-2-21 10 8 9-14 9 14 10-8-2 21z" fill="#ffd75e"/><path d="M7 36h34v5H7z" fill="#d0901c"/><circle cx="24" cy="28" r="3" fill="#e2504a"/><circle cx="14" cy="30" r="2" fill="#4cc0ff"/><circle cx="34" cy="30" r="2" fill="#8fd14f"/>'),
  skip: svg('<path d="M7 11l16 13-16 13z" fill="#b48cff"/><path d="M23 11l16 13-16 13z" fill="#b48cff"/><path d="M39 10v28" stroke-width="4"/>'),
  quit: svg('<path d="M10 6h20v36H10z" fill="#a8713c"/><circle cx="25" cy="25" r="2" fill="#ffd75e"/><path d="M30 24h12M37 18l6 6-6 6" fill="none" stroke-width="4"/>'),
  resume: svg('<path d="M14 8l26 16-26 16z" fill="#7fe37f"/>' + hl('M17 14l8 5-8 5z')),
  news: svg(`<path d="M8 12h28v26a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4z" fill="#f3e2b3"/><path d="M36 18h4v20a4 4 0 0 1-4 4" fill="#d8b06c"/><path d="M13 19h10M13 25h18M13 31h18M13 36h12" stroke-width="2"/><path d="${starD(33, 13, 9, 4)}" fill="#ff8ab8"/>`),
  star: svg(`<path d="${starD(24, 25, 18, 8)}" fill="#ff8ab8"/>`),
};

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function initGameMenu(H) {
  const root = document.getElementById('gameMenu');
  let flat = [], cols = [], page = 'main'; // page: 'main' = the board of sections, 'gfx' = the Graphics page

  // quick-button icons (kept as children: other modules add badge dots to these buttons)
  for (const [id, ic] of [['bBag', 'bag'], ['bSkills', 'skills'], ['bPause', 'menu']]) {
    const b = document.getElementById(id), q = b && b.querySelector('.qi'); if (q) q.innerHTML = MENU_ICONS[ic];
  }


  // the Graphics page: every picture setting in one place, in three short columns
  function gfxSections() {
    const q = H.quality(), tog = (id, label, desc, k) => ({ id, icon: 'graphics', label, value: H.fxOn(k) ? 'On' : 'Off', on: H.fxOn(k), stay: true, desc, fn: () => H.setFx(k, !H.fxOn(k)) });
    return [
      { id: 'perf', title: 'Performance', items: [
        { id: 'gfx', icon: 'graphics', label: 'Quality', value: { auto: 'Auto', 2: 'High', 1: 'Medium', 0: 'Low' }[q], desc: { auto: 'Fits your device', 2: 'Sharp shadows', 1: 'Soft shadows', 0: 'Fastest' }[q], stay: true,
          fn: () => { const o = ['auto', 2, 1, 0]; H.setQuality(o[(o.indexOf(H.quality()) + 1) % 4]); } },
        ...(H.fpsCap ? [{ id: 'fpscap', icon: 'graphics', label: 'Frame rate', value: H.fpsCapName(H.fpsCap()), stay: true,
          desc: 'Fewer frames save battery and keep the device cool: tap for 30, 45 or 60', fn: () => H.setFpsCap(H.nextFpsCap()) }] : []),
        ...(H.setViewDist ? [{ id: 'viewdist', icon: 'graphics', label: 'View distance', value: H.viewName(H.viewDist()), stay: true,
          desc: 'How far real blocks are drawn around you. Further looks better but is slower: tap to step up, it loops back to the nearest', fn: () => H.setViewDist(H.nextView()) }] : []),
        ...(H.resMode ? [{ id: 'sharp', icon: 'graphics', label: 'Sharpness', value: H.resMode() === 'full' ? 'Full' : 'Auto', stay: true,
          desc: 'Auto makes the picture a little softer when the device cannot keep up, so the game stays smooth. Full is always sharp', fn: () => H.setResMode(H.resMode() === 'full' ? 'auto' : 'full') }] : []),
      ] },
      { id: 'scenery', title: 'Scenery', items: H.fxOn ? [
        tog('fxgrass', 'Grass & flowers', 'The tufts and flowers around you. Off is faster', 'grass'),
        tog('fxair', 'Air particles', 'Drifting pollen, leaves, dust, snow and sparks', 'air'),
        tog('fxenv', 'Environment effects', 'Clouds, light shafts and butterflies', 'env'),
      ] : [] },
      { id: 'tools', title: 'Tools', items: [
        ...(H.fpsShow ? [{ id: 'fpsshow', icon: 'graphics', label: 'Show FPS', value: H.fpsShow() ? 'On' : 'Off', on: H.fpsShow(), stay: true,
          desc: 'A small number at the top right of the screen', fn: () => H.setFpsShow(!H.fpsShow()) }] : []),
        ...(H.speedTest ? [{ id: 'speedtest', icon: 'graphics', label: 'Speed test', value: 'Run',
          desc: 'Stand still where the game feels slow: it measures what costs the most', fn: () => H.speedTest() }] : []),
        ...(H.screenInfo ? [{ id: 'screeninfo', icon: 'graphics', label: 'Screen info', value: 'Show', desc: 'Shows the screen sizes the device reports (for fixing black bars)', fn: () => { H.close(); setTimeout(H.screenInfo, 150); } }] : []),
        { id: 'full', icon: 'fullscreen', label: 'Full screen', value: H.isFull() ? 'On' : 'Off', on: H.isFull(), fn: () => { H.fullscreen(); H.close(); } },
      ] },
    ];
  }

  function sections() {
    if (page === 'gfx') return gfxSections();
    const P = H.P(), gm = H.isGM(), q = H.quality();
    const act = (H.actItems() || []).map((it, i) => ({
      id: 'act' + i, icon: /journal/i.test(it.label) ? 'journal' : 'star', label: it.label.replace(/^Adventurer's /, ''), desc: it.desc,
      key: /journal/i.test(it.label) ? 'L' : '', badge: it.cls === 'gold', fn: it.fn,
    }));
    const S = [
      { id: 'hero', title: 'Hero', items: [
        { id: 'style', icon: 'wardrobe', label: 'Wardrobe', desc: H.wardrobeDesc ? H.wardrobeDesc() : 'Skin, hair, outfit and eye colours', fn: () => H.openUI('style') },
        { id: 'pet', icon: 'companion', label: 'Companion', desc: P.pet ? `${P.pet.name}, level ${P.pet.lvl}` : 'Adopt one at the Companion Grove', key: 'O', fn: () => H.openUI('pet') },
      ] },
      { id: 'adv', title: 'Adventure', items: [
        ...act,
        { id: 'catalog', icon: 'catalog', label: 'Item Catalogue', desc: 'Every item, and where to find it: shops, monsters, maps', key: 'I', fn: () => H.openUI('catalog') },
        { id: 'book', icon: 'book', label: 'Monster Book', desc: 'Monsters you have met and their weak spots', key: 'N', fn: () => H.openUI('book') },
        { id: 'guide', icon: 'guide', label: 'Guide', desc: 'How to play: levels, elements, gear, travel', key: 'G', fn: () => H.openUI('guide') },
      ] },
      { id: 'friends', title: 'Realm', items: [
        { id: 'social', icon: 'party', label: 'Players & party', desc: H.netInfo(), fn: () => H.openUI('social') },
        { id: 'account', icon: 'account', label: 'Account', desc: `${H.user()} · chat settings, log out`, fn: () => H.openUI('account') },
        { id: 'save', icon: 'save', label: 'Save game', desc: 'It also saves by itself', fn: () => { H.save(); H.close(); } },
        ...(H.whatsNew ? [{ id: 'news', icon: 'news', label: 'What\'s new', desc: H.whatsNew.desc(), fn: () => H.whatsNew.open() }] : []),
      ] },
      { id: 'set', title: 'Settings', items: [
        { id: 'controls', icon: 'controls', label: 'Controls', desc: H.controlsDesc ? H.controlsDesc() : (H.isTouch ? 'Buttons and how to play on touch' : 'Keys, mouse and how to play'), fn: () => H.openControls() },
        { id: 'gfxpage', icon: 'graphics', label: 'Graphics', value: { auto: 'Auto', 2: 'High', 1: 'Medium', 0: 'Low' }[q], stay: true,
          desc: 'Quality, frame rate, view distance, grass and effects', fn: () => { page = 'gfx'; } },
        ...(H.camDist ? [{ id: 'camdist', icon: 'camera', label: 'Camera', value: H.camDistName(H.camDist()), stay: true,
          desc: 'How far behind your hero: tap for Near, Normal or Far', fn: () => H.setCamDist(H.nextCamDist()) }] : []),
        { id: 'music', icon: H.musicOn() ? 'music' : 'musicOff', label: 'Music', value: H.musicOn() ? 'On' : 'Off', on: H.musicOn(), stay: true, fn: () => H.setMusic(!H.musicOn()) },
        ...(H.sfxLevel ? [{ id: 'sfx', icon: H.sfxLevel() ? 'sound' : 'soundOff', label: 'Sound effects', value: H.sfxLevelName(H.sfxLevel()), on: H.sfxLevel() > 0, stay: true,
          desc: 'Attacks, skills, hits: tap to change', fn: () => H.setSfxLevel((H.sfxLevel() + 1) % 4) }] : []),
        ...(H.arStyle ? [{ id: 'arguide', icon: 'compass', label: 'Quest guide', value: H.arStyleName(H.arStyle()), on: H.arStyle() !== 'off', stay: true,
          desc: 'Points the way to your quest: tap for Arrow, Ring or Off', fn: () => H.setArStyle(H.nextArStyle()) },
        { id: 'armates', icon: 'party', label: 'Friend markers', value: H.arMates() ? 'On' : 'Off', on: H.arMates(), stay: true,
          desc: 'Shows where party friends are when they are far or off screen', fn: () => H.setArMates(!H.arMates()) }] : []),
        ...(H.coachOn ? [{ id: 'coach', icon: 'guide', label: 'Coach Quill', value: { full: 'Full help', quick: 'Quick hints', off: 'Off' }[H.coachOn()], on: H.coachOn() !== 'off', stay: true,
          desc: 'Quill shows you how to play: tap for Full help, Quick hints or Off', fn: () => H.setCoachOn({ full: 'quick', quick: 'off', off: 'full' }[H.coachOn()]) },
        { id: 'coachsay', icon: H.coachSay() ? 'sound' : 'soundOff', label: 'Read tips aloud', value: H.coachSay() ? 'On' : 'Off', on: H.coachSay(), stay: true, desc: 'Quill reads its tips out loud', fn: () => H.setCoachSay(!H.coachSay()) },
        { id: 'calm', icon: 'graphics', label: 'Calm effects', value: H.coachCalm() ? 'On' : 'Off', on: H.coachCalm(), stay: true, desc: 'Less moving and pulsing on screen', fn: () => H.setCoachCalm(!H.coachCalm()) }] : []),
      ] },
    ];
    if (gm) S.push({ id: 'gm', title: 'Game master', gm: true, items: [
      { id: 'gmtools', icon: 'gm', label: 'GM tools', desc: 'Approvals, heroes, levels, gear, shortcuts', fn: () => H.openGM() },
      ...(H.coachGrad && !H.coachGrad() ? [{ id: 'skipcoach', icon: 'skip', label: 'Skip beginner coaching', desc: 'Quill stays quiet on this hero; the story stays as it is', fn: () => H.gmSkipBeginner('lessons') },
        { id: 'skipmap1', icon: 'skip', label: 'Skip to chapter 2', desc: 'Skip the coaching and the whole Valley story', fn: () => H.gmSkipBeginner('map1') }] : []),
    ] });
    return S;
  }

  function render() {
    const P = H.P(), S = sections(), fid = document.activeElement && root.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const old = root.querySelector('.gm-board'), keep = old ? old.scrollTop : 0; // a re-render (Music, Sound...) must not jump the board to the top
    flat = []; cols = [];
    const head = `<div class="gm-head">
      <div class="gm-who" data-elem="${esc(P.elem || 'none')}"><span class="gm-por">${H.portrait() ? `<img alt="" src="${H.portrait()}">` : ''}</span>
        <span class="gm-nm"><b>${esc(P.name)}</b><small>${esc(H.heroLine())}</small></span></div>
      ${page === 'main' ? '' : '<button class="gm-resume alt" data-id="back">‹ Back</button>'}
      <button class="gm-resume gold" data-id="resume"><span class="gi">${MENU_ICONS.resume}</span>Resume<kbd>Esc</kbd></button></div>`;
    let board = '';
    S.forEach((s, ci) => {
      cols.push([]);
      board += `<section class="gm-col${s.gm ? ' gm-gm' : ''}" data-s="${s.id}"><h3>${esc(s.title)}</h3>`;
      for (const it of s.items) {
        const idx = flat.length; flat.push(it); cols[ci].push(idx);
        board += `<button class="gt${it.badge ? ' ready' : ''}" data-i="${idx}" data-id="${it.id}"><span class="gi">${MENU_ICONS[it.icon] || ''}</span>`
          + `<span class="gx"><b>${esc(it.label)}${it.value ? ` <em class="gv${it.on === true ? ' on' : it.on === false ? ' off' : ''}">${esc(it.value)}</em>` : ''}</b>${it.desc ? `<small>${esc(it.desc)}</small>` : ''}</span>`
          + (it.key ? `<kbd>${it.key}</kbd>` : '') + (it.badge ? '<i class="dot on"></i>' : '') + '</button>';
      }
      board += '</section>';
    });
    const foot = `<div class="gm-foot"><span class="gm-tip">${H.isTouch
      ? '<b>Bag</b> and <b>Skills</b>: buttons at the top · <b>Quests</b>: tap the quest scroll · <b>Map</b>: tap the minimap'
      : '<b>Bag</b> <kbd>B</kbd> · <b>Skills</b> <kbd>K</kbd> · <b>Quests</b> <kbd>J</kbd> · <b>Map</b> <kbd>M</kbd> · arrows + Enter to pick'}</span>
      <button class="gm-quit warn" data-id="quit"><span class="gi">${MENU_ICONS.quit}</span>Save and quit</button></div>`;
    root.innerHTML = `<div class="gm-box frame">${head}<div class="gm-board scroll" style="--n:${S.length}">${board}</div>${foot}</div>`;
    root.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); pick(b); }));
    const g = root.querySelector('.gm-board'); if (g && keep) g.scrollTop = keep;
    if (fid) { const b = root.querySelector(`[data-id="${fid}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  function pick(b) {
    H.sfx();
    const id = b.dataset.id;
    if (id === 'resume') { H.close(); return; }
    if (id === 'back') { page = 'main'; render(); return; }
    if (id === 'quit') { H.quit(); return; }
    const it = flat[+b.dataset.i]; if (!it) return;
    it.fn(); if (it.stay && H.isOpen()) render();
  }
  function open() { page = 'main'; root.classList.remove('hidden'); render(); const g = root.querySelector('.gm-board'); if (g) g.scrollTop = 0; }

  // keyboard (desktop): arrows move between tiles, Enter picks, the tile keys and B K J M open their screens
  function key(e) {
    if (root.classList.contains('hidden')) return false;
    const c = e.code;
    const direct = { KeyB: () => H.openUI('bag'), KeyK: () => H.openUI('skills'), KeyJ: () => H.openUI('quests'), KeyM: () => H.openMap() };
    if (direct[c]) { e.preventDefault(); H.sfx(); direct[c](); return true; }
    const hot = flat.findIndex((it) => it.key && 'Key' + it.key === c);
    if (hot >= 0) { e.preventDefault(); const b = root.querySelector(`[data-i="${hot}"]`); if (b) pick(b); return true; }
    if (!/^Arrow/.test(c)) return false;
    e.preventDefault();
    const cur = document.activeElement && root.contains(document.activeElement) && document.activeElement.dataset.i != null ? +document.activeElement.dataset.i : -1;
    let ci = cols.findIndex((l) => l.includes(cur)), ri = ci >= 0 ? cols[ci].indexOf(cur) : 0;
    if (ci < 0) ci = 0;
    else if (c === 'ArrowDown') ri++;
    else if (c === 'ArrowUp') ri--;
    else if (c === 'ArrowRight') ci = (ci + 1) % cols.length;
    else if (c === 'ArrowLeft') ci = (ci - 1 + cols.length) % cols.length;
    const col = cols[ci]; ri = Math.max(0, Math.min(col.length - 1, ri));
    const b = root.querySelector(`[data-i="${col[ri]}"]`); if (b) b.focus();
    return true;
  }
  return { open, render, key };
}
