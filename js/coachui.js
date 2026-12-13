// Adventure of Dimensions — Quill the coach on screen (docs/BEGINNER_COACH.md 4, 10.1). Draws what js/lessons.js decides:
// the spotlight hole, the gold ring, the hand (touch) or key cap (keyboard), the speech bubble with the speaker's face,
// world labels that follow things in the 3D world, and Quill's little face in the quest box. Nothing here blocks a
// tap: the layer has pointer-events: none, only the bubble's OK / ✕ buttons and Quill's face take taps.
// Also: the Coach notes page (inside the Guide) and the game master's start card.

const CSS = `
#coachLayer { position: fixed; inset: 0; pointer-events: none; z-index: 50; --gold: #ffd75e; --cream: #fff6dc; --ink: #1d1a2e; }
#coachLayer.off { display: none; }
#coachLayer .c-hole { position: absolute; border-radius: 12px; box-shadow: 0 0 0 150vmax rgba(8,10,24,.56); transition: left .25s, top .25s, width .25s, height .25s; display: none; }
/* a page is already dark: dim it harder so the one bright thing still stands out */
body.ui-open #coachLayer .c-hole, body:has(#mapview:not(.hidden)) #coachLayer .c-hole { box-shadow: 0 0 0 150vmax rgba(2,3,10,.66); }
#coachLayer .c-ring { position: absolute; border: 3px solid var(--gold); border-radius: 12px; box-shadow: 0 0 12px rgba(255,215,94,.8); display: none; animation: cqPulse 1.2s ease-in-out infinite; }
#coachLayer .c-ring.two { animation: none; border-style: dashed; }
#coachLayer .round { border-radius: 50%; }
#coachLayer .c-hand { position: absolute; width: 34px; height: 34px; display: none; animation: cqTap 1s ease-in-out infinite; filter: drop-shadow(0 2px 2px #0008); }
#coachLayer .c-hand.hold { animation: cqHold 2s ease-in-out infinite; } #coachLayer .c-hand.drag { animation: cqDrag 1.6s ease-in-out infinite; }
#coachLayer .c-key { position: absolute; display: none; padding: 3px 8px; border-radius: 6px; background: #f6f2e4; color: var(--ink); border: 2px solid #8a7430; border-bottom-width: 5px; font: 900 13px/1.2 system-ui, sans-serif; white-space: nowrap; animation: cqKey 1s ease-in-out infinite; }
#coachLayer .c-bub { position: absolute; display: none; left: 0; top: 0; width: max-content; max-width: 270px; min-height: 48px; padding: 7px 26px 7px 48px; background: var(--cream); color: var(--ink); border: 3px solid var(--gold); border-radius: 14px;
  box-shadow: 0 4px 14px rgba(0,0,0,.45); font: 800 15px/1.25 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; pointer-events: auto; text-align: left; }
#coachLayer .c-bub .face { position: absolute; left: 6px; top: 50%; width: 36px; height: 36px; margin-top: -18px; }
#coachLayer .c-bub .x { position: absolute; right: 0; top: 0; width: 26px; height: 26px; padding: 0; border: 0; border-radius: 50%; background: none; box-shadow: none; text-shadow: none; color: #8a7a5a; font: 900 14px/26px system-ui, sans-serif; cursor: pointer; }
#coachLayer .c-bub .x::before { content: ''; position: absolute; inset: -9px; }
#coachLayer .c-bub .ok::after { content: ''; position: absolute; inset: -6px -8px; } /* a 44 px tap area round the smaller button */
#coachLayer .c-bub .ok { position: relative; display: inline-block; margin-top: 5px; padding: 4px 16px; min-height: 34px; min-width: 56px; border-radius: 8px; border: 2px solid #b0801a; background: linear-gradient(#ffe08a, #e0a830); font: 900 13px/1 system-ui, sans-serif; color: #2a1a00; cursor: pointer; }
#coachLayer .c-bub .dots { display: block; font-size: 8px; letter-spacing: 3px; color: #b0a070; margin-top: 2px; }
#coachLayer .c-bub .dots:empty { display: none; }
#coachLayer .kc { display: inline-block; padding: 0 5px; margin: 0 1px; border-radius: 4px; border: 1px solid #8a7430; border-bottom-width: 3px; background: #fff; font-size: 12px; }
#coachLayer .c-bub .arr { position: absolute; width: 0; height: 0; border: 9px solid transparent; }
#coachLayer .c-bub.small { font-size: 13px; min-height: 0; padding: 4px 22px 4px 36px; } #coachLayer .c-bub.small .face { width: 26px; height: 26px; margin-top: -13px; left: 5px; }
#coachLayer .c-bub.wow .face { animation: cqHop .5s 2; }
#coachLayer .c-bub .nice { color: #2a8a2a; }
#coachLayer .c-world { position: absolute; display: none; padding: 3px 9px; background: var(--cream); color: var(--ink); border: 2px solid var(--gold); border-radius: 10px; font: 800 12px/1.25 system-ui, sans-serif; white-space: nowrap; transform: translate(-50%, -100%); box-shadow: 0 2px 8px rgba(0,0,0,.4); }
#coachLayer .c-world::after { content: ''; position: absolute; left: 50%; bottom: -8px; margin-left: -6px; border: 6px solid transparent; border-top-color: var(--gold); }
#coachLayer .c-world .face { display: inline-block; width: 16px; height: 16px; vertical-align: -3px; margin-right: 4px; }
#coachLayer .c-check { position: absolute; display: none; font: 900 26px/1 system-ui, sans-serif; color: #4ad04a; text-shadow: 0 0 6px #fff, 0 2px 0 #0006; }
#coachLayer .c-check.go { display: block; animation: cqPop .9s ease-out forwards; }
@keyframes cqPulse { 50% { transform: scale(1.08); box-shadow: 0 0 20px rgba(255,215,94,1); } }
@keyframes cqTap { 0%, 100% { transform: translate(0, 0) scale(1); } 45% { transform: translate(-4px, -4px) scale(.9); } }
@keyframes cqHold { 0% { transform: translate(0,0); } 20%, 80% { transform: translate(-4px,-4px) scale(.9); } 100% { transform: translate(0,0); } }
@keyframes cqDrag { 0% { transform: translateX(-40px); opacity: 0; } 15% { opacity: 1; } 85% { opacity: 1; } 100% { transform: translateX(60px); opacity: 0; } }
@keyframes cqKey { 50% { transform: translateY(3px); border-bottom-width: 2px; } }
@keyframes cqHop { 50% { transform: translateY(-6px); } }
@keyframes cqPop { 0% { transform: scale(.4); opacity: 0; } 30% { transform: scale(1.3); opacity: 1; } 100% { transform: scale(1) translateY(-20px); opacity: 0; } }
#coachLayer.calm .c-ring, #coachLayer.calm .c-hand, #coachLayer.calm .c-key, #coachLayer.calm .c-bub.wow .face, #coachLayer.calm .c-check { animation: none !important; }
#coachLayer.calm .c-ring { box-shadow: 0 0 0 3px #000, 0 0 0 6px var(--gold); } #coachLayer.calm .c-hole { transition: none; }
@media (prefers-reduced-motion: reduce) { #coachLayer .c-ring, #coachLayer .c-hand, #coachLayer .c-key, #coachLayer .c-bub.wow .face, #coachLayer .c-check, #quest .q-quill.hop svg { animation: none !important; } #coachLayer .c-hole { transition: none; } #coachLayer .c-ring { box-shadow: 0 0 0 3px #000, 0 0 0 6px var(--gold); } }
@media (min-width: 1000px) and (pointer: fine) { #coachLayer .c-bub { font-size: 16px; } #coachLayer .c-bub .face { width: 40px; height: 40px; margin-top: -20px; } }
body.coach-spot .qb .dot, body.coach-spot #quest.ready::after { visibility: hidden; }
/* Quill's home: a small face at the top-right corner of the quest box */
#quest .q-quill { position: absolute; right: -8px; top: -10px; width: 28px; height: 28px; padding: 0; border: 0; background: none; box-shadow: none; cursor: pointer; z-index: 2; pointer-events: auto; }
#quest .q-quill::before { content: ''; position: absolute; inset: -8px; }
#quest .q-quill svg { width: 100%; height: 100%; display: block; filter: drop-shadow(0 1px 1px #0008); }
#quest .q-quill .dot { position: absolute; right: -1px; top: -1px; width: 10px; height: 10px; border-radius: 50%; background: #e2504a; border: 2px solid #fff; display: none; }
#quest .q-quill.has .dot { display: block; } #quest .q-quill.hop svg { animation: cqHop .5s 2; }
#quest .q-quill.off { opacity: .55; }
body.calm-fx #quest .q-quill.hop svg { animation: none; }
/* Coach notes (inside the Guide) */
#panel .gsw { display: flex; gap: 6px; margin-bottom: 6px; flex: none; }
#panel .pn-guide > .notescol { grid-column: 1 / -1; } /* the notes use the whole page, not the Guide's narrow list column */
#panel .notescol { flex: 1 1 auto; min-width: 0; }
#panel .cnotes h4 { margin: 8px 0 0; font-size: 11px; letter-spacing: .08em; color: #a8b0d8; text-transform: uppercase; }
#panel .cnotes .grp { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 330px), 1fr)); gap: 4px 8px; }
#panel .cnotes .cn { display: flex; gap: 8px; align-items: center; padding: 5px 6px 5px 8px; border-radius: 8px; background: rgba(40,48,100,.55); min-height: 46px; }
#panel .cnotes .cn .face { width: 26px; height: 26px; flex: none; }
#panel .cnotes .cn .t { flex: 1 1 auto; min-width: 0; font-weight: 700; line-height: 1.25; overflow-wrap: break-word; }
#panel .cnotes .cn .st { display: block; margin-top: 1px; font-size: 11px; font-weight: 800; color: #8ef08e; }
#panel .cnotes .cn.todo .st, #panel .cnotes .cn.skip .st { color: #c8b080; } #panel .cnotes .cn.todo .t > span, #panel .cnotes .cn.skip .t > span { opacity: .8; }
#panel .cnotes .cn button { flex: none; min-height: 36px; white-space: nowrap; }
#panel .cnotes .intro { display: flex; gap: 10px; align-items: center; background: #fff6dc; color: #1d1a2e; border: 2px solid #ffd75e; border-radius: 12px; padding: 6px 10px; font-weight: 800; }
#panel .cnotes .intro .face { width: 40px; height: 40px; flex: none; }
#panel .cnotes .setrow { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 4px; }
#panel .cnotes .setrow b { margin-right: 4px; } #panel .cnotes .setrow button { min-height: 36px; }
#panel .cnotes .setrow button.on { background: #c8a040; color: #2a1a00; border-color: #ffd75e; }
/* the game master's start card */
#gmCoach { position: fixed; inset: 0; display: flex; align-items: center; justify-content: center; background: rgba(6,8,18,.6); z-index: 61; padding: 10px; }
#gmCoach .box { width: min(470px, 96vw); background: #fff6dc; color: #1d1a2e; border: 3px solid #ffd75e; border-radius: 16px; padding: 12px 16px 14px 78px; position: relative; font: 600 14px/1.35 system-ui, sans-serif; }
#gmCoach .box .face { position: absolute; left: 12px; top: 14px; width: 54px; height: 54px; }
#gmCoach .box b { font-size: 16px; } #gmCoach .row { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }
#gmCoach button { text-shadow: none; font: 800 14px/1.2 system-ui, sans-serif; padding: 9px 14px; min-height: 44px; border-radius: 9px; border: 2px solid #b0801a; background: #fff; color: #2a1a00; cursor: pointer; }
#gmCoach button.gold { background: linear-gradient(#ffe08a, #e0a830); }
`;

// ---------------------------------------------------------------- the faces (original art)
const QUILL = '<svg viewBox="0 0 48 48" width="100%" height="100%"><g stroke="#3a2a14" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round">'
  + '<path d="M33 4c4 2 6 7 3 12" fill="none" stroke="#7a5ac8" stroke-width="3"/><path d="M34 5l-3 8M37 8l-5 6" stroke="#b48cff" stroke-width="1.6"/>'
  + '<rect x="9" y="12" width="30" height="28" rx="4" fill="#f6e6b8"/><path d="M9 16c-4 0-4-6 0-6h30c4 0 4 6 0 6" fill="#d8b06c"/><path d="M9 40c-4 0-4-6 0-6M39 40c4 0 4-6 0-6" fill="#d8b06c"/>'
  + '<circle cx="19" cy="25" r="3.2" fill="#1d1a2e" stroke="none"/><circle cx="29" cy="25" r="3.2" fill="#1d1a2e" stroke="none"/><circle cx="20" cy="24" r="1" fill="#fff" stroke="none"/><circle cx="30" cy="24" r="1" fill="#fff" stroke="none"/>'
  + '<path d="M20 31q4 4 8 0" fill="none"/><circle cx="14.5" cy="30" r="2.2" fill="#ff9a9a" stroke="none" opacity=".7"/><circle cx="33.5" cy="30" r="2.2" fill="#ff9a9a" stroke="none" opacity=".7"/></g></svg>';
const HALE = '<svg viewBox="0 0 48 48" width="100%" height="100%"><g stroke="#2a1a10" stroke-width="2.2" stroke-linejoin="round"><circle cx="24" cy="24" r="19" fill="#5a7ac8"/><circle cx="24" cy="22" r="11" fill="#f0c890"/><path d="M13 20q11-10 22 0" fill="#7a4a2a"/><circle cx="20" cy="22" r="1.6" fill="#1d1a2e" stroke="none"/><circle cx="28" cy="22" r="1.6" fill="#1d1a2e" stroke="none"/><path d="M19 28q5 3 10 0" fill="none"/></g></svg>';
const TILLY = '<svg viewBox="0 0 48 48" width="100%" height="100%"><g stroke="#2a1a10" stroke-width="2.2" stroke-linejoin="round"><circle cx="24" cy="24" r="19" fill="#e0a830"/><circle cx="24" cy="24" r="11" fill="#f6d0a8"/><path d="M12 22q12-14 24 0q-3-4-12-4t-12 4z" fill="#c85a3a"/><circle cx="20" cy="24" r="1.6" fill="#1d1a2e" stroke="none"/><circle cx="28" cy="24" r="1.6" fill="#1d1a2e" stroke="none"/><path d="M19 29q5 3 10 0" fill="none"/></g></svg>';
const BRENNA = '<svg viewBox="0 0 48 48" width="100%" height="100%"><g stroke="#2a1a10" stroke-width="2.2" stroke-linejoin="round"><circle cx="24" cy="24" r="19" fill="#8a3a2a"/><path d="M11 26q0-16 13-16t13 16" fill="#d0602a"/><circle cx="24" cy="25" r="10.5" fill="#e8b890"/><path d="M13.5 20h21" stroke="#4a4a58" stroke-width="3.4"/><circle cx="20" cy="25" r="1.6" fill="#1d1a2e" stroke="none"/><circle cx="28" cy="25" r="1.6" fill="#1d1a2e" stroke="none"/><path d="M20 30q4 2.5 8 0" fill="none"/><path d="M29 28.5l2 1" stroke="#5a4a40" stroke-width="1.4"/></g></svg>';
const FEN = '<svg viewBox="0 0 48 48" width="100%" height="100%"><g stroke="#1a2a10" stroke-width="2.2" stroke-linejoin="round"><circle cx="24" cy="24" r="19" fill="#4a9a5a"/><path d="M10 34q0-24 14-24t14 24z" fill="#2e6a3a"/><circle cx="24" cy="26" r="9.5" fill="#f2d2a8"/><path d="M24 6q6 1 6 7q-6 0-6-7z" fill="#9ade6a"/><circle cx="20.5" cy="26" r="1.5" fill="#1d1a2e" stroke="none"/><circle cx="27.5" cy="26" r="1.5" fill="#1d1a2e" stroke="none"/><path d="M21 30.5q3 2 6 0" fill="none"/></g></svg>';
export const FACES = { quill: QUILL, hale: HALE, tilly: TILLY, brenna: BRENNA, fen: FEN };
const HAND = '<svg viewBox="0 0 34 34" width="34" height="34"><path d="M12 30c-3-2-7-7-8-10-1-2 1-4 3-3l3 3V6a2.5 2.5 0 0 1 5 0v8l1-1a2.4 2.4 0 0 1 4 1 2.4 2.4 0 0 1 4 1 2.4 2.4 0 0 1 4 2v6c0 4-2 6-4 7z" fill="#ffe2c0" stroke="#3a2a1a" stroke-width="1.6" stroke-linejoin="round"/></svg>';

// ---------------------------------------------------------------- finding things on screen
export const vis = (e) => {
  if (!e || !e.isConnected) return false; const r = e.getBoundingClientRect(); if (r.width < 4 || r.height < 4) return false;
  const s = getComputedStyle(e); return s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
};
const all = (sel) => { try { return [...document.querySelectorAll(sel)]; } catch (e) { return []; } };
const firstVis = (sel) => all(sel).find(vis) || null;
// keep a target inside its scrolling list (a phone shows only part of a long list)
function inList(e) {
  const sc = e && e.closest('.scroll'); if (!sc) return e;
  const r = e.getBoundingClientRect(), v = sc.getBoundingClientRect(); if (r.top < v.top - 1 || r.bottom > v.bottom + 1) e.scrollIntoView({ block: 'nearest' });
  return e;
}
// a target spec (js/lessons.js) -> an element, a { rect } or null
export function findTarget(t) {
  if (!t) return null;
  if (typeof t === 'string') { const e = firstVis(t) || (t.includes('.stk.ready') ? all(t)[0] : null); if (e && !vis(e)) { e.scrollIntoView({ block: 'center' }); return vis(e) ? e : null; } return e; }
  if (t.btn) { const b = all((t.root || '#panel') + ' button').find((x) => vis(x) && !x.disabled && t.btn.test(x.textContent.trim())); return b && t.scroll ? inList(b) : b || null; }
  if (t.tile) return all('#gameMenu button.gt').find((b) => vis(b) && t.tile.test(b.textContent)) || null;
  if (t.cell) {
    const list = all(`#panel .cell[data-kind="${t.cell}"]`).filter((c) => !c.closest('.gear') && vis(c));
    if (t.cell === 'weapon') list.sort((a, b) => (+b.dataset.enh || 0) - (+a.dataset.enh || 0));
    return list[0] ? inList(list[0]) : null;
  }
  if (t.two) { const a = findTarget(t.two[0]), b = findTarget(t.two[1]); return a && b ? { two: [a, b] } : a || b; }
  if (t.zone === 'look') return { rect: { left: innerWidth * 0.58, top: innerHeight * 0.3, width: innerWidth * 0.26, height: innerHeight * 0.32, right: innerWidth * 0.84, bottom: innerHeight * 0.62 }, zone: true };
  return null;
}
// is the element really on screen, not under an open page, the map or the Menu? (HUD parts may not take taps, so only
// these covers count.) A few points inside it are enough.
const COVERS = '#panel, #menu, #mapview, #dialog, #newsPop, #catchPop, #gmCoach';
const onTop = (e) => {
  if (!e) return true;
  const r = e.getBoundingClientRect();
  for (const [fx, fy] of [[0.5, 0.5], [0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]]) {
    const x = r.left + r.width * fx, y = r.top + r.height * fy; if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) continue;
    const h = document.elementFromPoint(x, y), cov = h && h.closest && h.closest(COVERS);
    if (!cov || cov.contains(e)) return true;
  }
  return false;
};
const rectOf = (f) => {
  if (!f) return null;
  if (f.rect) return f.rect;
  if (f.two) { const a = f.two[0].getBoundingClientRect(), b = f.two[1].getBoundingClientRect(); const l = Math.min(a.left, b.left), t = Math.min(a.top, b.top), r = Math.max(a.right, b.right), bo = Math.max(a.bottom, b.bottom); return { left: l, top: t, right: r, bottom: bo, width: r - l, height: bo - t }; }
  return f.getBoundingClientRect();
};
const isRound = (e) => { if (!e || !e.nodeType) return false; const s = getComputedStyle(e), r = e.getBoundingClientRect(), br = s.borderTopLeftRadius || ''; return br.endsWith('%') ? parseFloat(br) >= 40 : parseFloat(br) >= Math.min(r.width, r.height) * 0.4; };
const ov = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const box = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height });
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const withKeys = (s) => esc(s).replace(/\[([^\]]+)\]/g, '<span class="kc">$1</span>');

const HARD = ['stats', 'hpBar']; // hpBar again: a target inside the hero frame (XP bar, level) lifts 'stats', never the HP bar
const HARD_TOUCH = ['joy'];
const WORLD_AVOID = ['stats', 'quest', 'mini', 'bBag', 'bSkills', 'bPause', 'hotbar', 'bossbar'];
const COMBAT_BTNS = ['tAct', 'tPow', 'tDodge', 'tJump', 'tPot', 'tUse'];
const SOFT = ['quest', 'hotbar', 'bBag', 'bSkills', 'bPause', 'mini', 'sk0', 'sk1', 'sk2', 'sk3', 'potBelt', 'commBtns', 'banner', 'petChip'];

export class CoachUI {
  // o: { touch, worldPos(anchor) -> { x, y } | null, onOk(), onX(), onFace(), onExpand(), onTap(id, beat), onIgnored(n), onNotes(), sfx(name) }
  constructor(o) {
    this.o = o; this.view = null; this.dot = false; this.found = null; this.side = ''; this.sideOf = null; this.lastBox = null; this.shown = false; this.said = ''; this.calm = false; this.say = false;
    if (!document.getElementById('coachCss')) { const st = document.createElement('style'); st.id = 'coachCss'; st.textContent = CSS; document.head.append(st); }
    const L = this.layer = document.createElement('div'); L.id = 'coachLayer';
    L.innerHTML = '<div class="c-hole"></div><div class="c-ring"></div><div class="c-ring two"></div><div class="c-hand">' + HAND + '</div><div class="c-key"></div>'
      + '<div class="c-bub" role="status" aria-live="polite"><span class="face"></span><span class="txt"></span><span class="dots"></span><button class="x" aria-label="Not now">✕</button><i class="arr"></i></div>'
      + '<div class="c-world"></div><div class="c-check">✓</div>';
    document.body.append(L);
    const $ = (c) => L.querySelector(c);
    this.hole = $('.c-hole'); this.ring = $('.c-ring'); this.ring2 = $('.c-ring.two'); this.hand = $('.c-hand'); this.key = $('.c-key'); this.bub = $('.c-bub');
    this.face = $('.c-bub .face'); this.txt = $('.c-bub .txt'); this.dots = $('.c-bub .dots'); this.arr = $('.c-bub .arr'); this.world = $('.c-world'); this.check = $('.c-check');
    const stop = (e) => { e.stopPropagation(); };
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'click']) this.bub.addEventListener(ev, stop);
    $('.c-bub .x').addEventListener('click', (e) => { e.preventDefault(); this.o.sfx && this.o.sfx('ui'); this.o.onX && this.o.onX(); });
    this.bub.addEventListener('click', (e) => { if (e.target.closest('.ok')) { this.o.sfx && this.o.sfx('ui'); this.o.onOk && this.o.onOk(); } });
    // taps anywhere else: a tap on the target finishes a "tap" beat; other taps count as "ignored" (docs 5.3). Never blocked.
    window.addEventListener('pointerdown', (e) => this.onDown(e), true);
    this.mountFace();
  }
  // Quill's face in the quest box: tap = show the waiting lesson again (or the quest hint), hold = Coach notes
  mountFace() {
    const q = document.getElementById('quest'); if (!q) return;
    let f = q.querySelector('.q-quill');
    if (!f) {
      f = document.createElement('button'); f.className = 'q-quill'; f.type = 'button'; f.setAttribute('aria-label', 'Quill the coach'); f.innerHTML = QUILL + '<i class="dot"></i>';
      q.append(f); if (getComputedStyle(q).position === 'static') q.style.position = 'relative';
      let t = 0, held = false;
      const stopAll = (e) => { e.stopPropagation(); };
      f.addEventListener('pointerdown', (e) => { e.stopPropagation(); held = false; clearTimeout(t); t = setTimeout(() => { held = true; this.o.onNotes && this.o.onNotes(); }, 600); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) f.addEventListener(ev, () => clearTimeout(t));
      for (const ev of ['mousedown', 'touchstart']) f.addEventListener(ev, stopAll, { passive: true });
      f.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); if (held) return; this.o.sfx && this.o.sfx('ui'); if (this.dot && this.o.onExpand) this.o.onExpand(); else if (this.o.onFace) this.o.onFace(); });
    }
    this.qface = f;
  }
  setOpts({ calm, say, off } = {}) {
    this.calm = !!calm; this.say = !!say;
    this.layer.classList.toggle('calm', this.calm); document.body.classList.toggle('calm-fx', this.calm);
    if (this.qface) this.qface.classList.toggle('off', !!off);
    if (!this.say && window.speechSynthesis) try { speechSynthesis.cancel(); } catch (e) { /* no voice */ }
  }
  setDot(on) { this.dot = !!on; if (!this.qface || !this.qface.isConnected) this.mountFace(); if (this.qface) this.qface.classList.toggle('has', this.dot); }
  hop() { const f = this.qface; if (!f) return; f.classList.remove('hop'); void f.offsetWidth; f.classList.add('hop'); setTimeout(() => f.classList.remove('hop'), 1100); }
  // a lesson finished: a little tick where it was, Quill hops
  celebrate() {
    const r = this.lastBox; this.hop();
    if (r) { const c = this.check; c.style.left = Math.round(r.x + r.w / 2 - 10) + 'px'; c.style.top = Math.round(r.y - 6) + 'px'; c.classList.remove('go'); void c.offsetWidth; c.classList.add('go'); setTimeout(() => c.classList.remove('go'), 950); }
  }
  // the coach must stay out of the way of these (docs 5.2)
  quiet() {
    const on = (id) => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && vis(e); };
    return on('dialog') || on('cut') || on('ctlPick') || !!document.getElementById('newsPop') || !!document.getElementById('catchPop') || !!document.getElementById('gmCoach') || on('select');
  }
  // ---- the view from the engine (4 Hz)
  render(view) {
    const was = this.view; this.view = view;
    if (!view) { this.hideAll(); return; }
    if (!was || was.id !== view.id || was.beat !== view.beat) { this.side = ''; this.sideOf = null; this.lastBox = null; }
    this.face.innerHTML = FACES[view.speaker] || QUILL;
    const text = view.text || '';
    const html = withKeys(text) + (view.ok ? '<br><button class="ok" type="button">OK!</button>' : '');
    if (this.txt.innerHTML !== html) { this.txt.innerHTML = html; this.speak(text); }
    this.dots.textContent = view.of > 1 ? Array.from({ length: view.of }, (_, i) => (i <= view.beat ? '●' : '○')).join('') : '';
    this.bub.classList.toggle('small', !!view.small); this.bub.classList.toggle('wow', !!view.escalated);
    this.place();
  }
  speak(text) {
    if (!this.say || !text || !window.speechSynthesis || text === this.said) return; this.said = text;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/[[\]]/g, '')); u.rate = 0.95; speechSynthesis.speak(u); } catch (e) { /* no voice */ }
  }
  hideAll() {
    for (const e of [this.hole, this.ring, this.ring2, this.hand, this.key, this.bub, this.world]) e.style.display = 'none';
    document.body.classList.remove('coach-spot'); this.shown = false; this.found = null; this.mark(null);
  }
  // the element Quill points at gets the class "c-tgt": in a fight (combat HUD, index.html) it stays fully visible
  mark(f) {
    const now = f && f.nodeType ? [f] : f && f.two ? f.two : [], was = this.tgts || [];
    if (now.length === was.length && now.every((e, i) => e === was[i])) return;
    for (const e of was) e.classList.remove('c-tgt');
    for (const e of now) e.classList.add('c-tgt');
    this.tgts = now;
  }
  get visible() { return this.shown; }
  // ---- every frame: follow the target (panels scroll, monsters walk)
  place() {
    const v = this.view; if (!v) return;
    if (this.quiet()) { this.hideAll(); return; }
    const W = innerWidth, H = innerHeight;
    // world labels: a small tag above the thing, following it
    if (v.world && v.mode === 'world') {
      this.mark(null);
      for (const e of [this.hole, this.ring, this.ring2, this.hand, this.key, this.bub]) e.style.display = 'none';
      document.body.classList.remove('coach-spot');
      const p = this.o.worldPos ? this.o.worldPos(v.world) : null;
      if (!p || p.x < 8 || p.x > W - 8 || p.y < 30 || p.y > H) { this.world.style.display = 'none'; this.shown = false; return; }
      const html = '<span class="face">' + (FACES[v.speaker] || QUILL) + '</span>' + withKeys(v.collapsed ? v.short || v.text : v.text);
      if (this.world.innerHTML !== html) { this.world.innerHTML = html; this.speak(v.text); }
      this.world.style.display = 'block';
      // centred above the thing, but never over the hero frame, the quest box, the minimap or the top buttons: slide sideways off them
      const ww = this.world.offsetWidth, wh = this.world.offsetHeight;
      let x = Math.max(ww / 2 + 6, Math.min(W - ww / 2 - 6, p.x)), y = Math.max(wh + 4, p.y - 6);
      const avoid = WORLD_AVOID.map((id) => document.getElementById(id)).filter((e) => e && vis(e)).map((e) => e.getBoundingClientRect());
      const over = () => avoid.find((r) => !(x + ww / 2 < r.left || x - ww / 2 > r.right || y < r.top || y - wh > r.bottom));
      for (let k = 0, r; k < 6 && (r = over()); k++) x = r.left + r.width / 2 < W / 2 ? r.right + ww / 2 + 6 : r.left - ww / 2 - 6;
      if (over() || x - ww / 2 < 0 || x + ww / 2 > W) { x = Math.max(ww / 2 + 6, Math.min(W - ww / 2 - 6, p.x)); for (let k = 0, r; k < 4 && (r = over()); k++) y = r.bottom + wh + 6; }
      this.world.style.left = Math.round(x) + 'px'; this.world.style.top = Math.round(y) + 'px';
      this.lastBox = { x: p.x - 20, y: p.y - 30, w: 40, h: 30 }; this.shown = true; return;
    }
    this.world.style.display = 'none';
    let f = v.target ? findTarget(v.target) : null;
    if (f && !onTop(f.nodeType ? f : f.two ? f.two[0] : null)) f = null; // under a page, the map or the Menu: not on screen
    this.found = f; this.mark(f);
    if (v.target && !f) { this.hideAll(); this.view = v; return; } // its button is not on screen (yet)
    const r = f ? rectOf(f) : null, tr = r ? box(r) : null, el = f && f.nodeType ? f : f && f.two ? f.two[0] : null, round = isRound(el);
    const ring = (e, b, pad, rnd) => { e.style.left = (b.x - pad) + 'px'; e.style.top = (b.y - pad) + 'px'; e.style.width = (b.w + pad * 2) + 'px'; e.style.height = (b.h + pad * 2) + 'px'; e.classList.toggle('round', !!rnd); e.style.display = 'block'; };
    // ring on the target, the dim hole for a spotlight
    if (tr) {
      if (f.two) { ring(this.ring, box(f.two[0].getBoundingClientRect()), 5, isRound(f.two[0])); ring(this.ring2, box(f.two[1].getBoundingClientRect()), 5, isRound(f.two[1])); }
      else { ring(this.ring, tr, f.zone ? 0 : 5, round || f.zone); this.ring2.style.display = 'none'; }
      this.lastBox = tr;
    } else { this.ring.style.display = 'none'; this.ring2.style.display = 'none'; }
    const spot = v.dim && tr && !v.collapsed;
    if (spot) ring(this.hole, tr, 6, round); else this.hole.style.display = 'none';
    document.body.classList.toggle('coach-spot', !!spot);
    if (v.collapsed) { for (const e of [this.hand, this.key, this.bub]) e.style.display = 'none'; this.shown = !!tr; return; }
    // the hand (touch) or the key cap (keyboard)
    if (tr && this.o.touch && v.hand) {
      this.hand.className = 'c-hand' + (v.hand === 'hold' ? ' hold' : v.hand === 'drag' ? ' drag' : '');
      this.hand.style.left = Math.round(tr.x + tr.w * (v.hand === 'drag' ? 0.35 : 0.55)) + 'px'; this.hand.style.top = Math.round(tr.y + tr.h * 0.5) + 'px'; this.hand.style.display = 'block';
    } else this.hand.style.display = 'none';
    if (tr && !this.o.touch && v.key) {
      if (this.key.textContent !== v.key) this.key.textContent = v.key;
      this.key.style.left = Math.round(tr.x + tr.w / 2 - this.key.offsetWidth / 2) + 'px'; this.key.style.top = Math.round(Math.min(H - 30, tr.y + tr.h + 4)) + 'px'; this.key.style.display = 'block';
    } else this.key.style.display = 'none';
    // the bubble
    const b = this.bub; b.style.display = 'block'; b.style.maxWidth = (v.small ? 220 : !this.o.touch && W >= 1000 ? 360 : 270) + 'px';
    let p = this.spotFor(tr, el, v);
    // no good spot: try the short line (keeping the OK button); if that is no better, the long line goes back and is placed again
    if (p.cost >= 1e6 && v.short && v.short !== v.text) {
      const keep = this.txt.innerHTML; this.txt.innerHTML = withKeys(v.short) + (v.ok ? '<br><button class="ok" type="button">OK!</button>' : ''); const q = this.spotFor(tr, el, v);
      if (q.cost < p.cost) p = q; else { this.txt.innerHTML = keep; p = this.spotFor(tr, el, v); }
    }
    // move only when it really moved (no jitter)
    const lx = +b.dataset.x || -999, ly = +b.dataset.y || -999;
    if (Math.abs(lx - p.x) > 8 || Math.abs(ly - p.y) > 8 || b.dataset.side !== p.side) { b.style.left = Math.round(p.x) + 'px'; b.style.top = Math.round(p.y) + 'px'; b.dataset.x = p.x; b.dataset.y = p.y; b.dataset.side = p.side; }
    const bx = +b.dataset.x, by = +b.dataset.y, bw = b.offsetWidth, a = this.arr;
    a.style.cssText = '';
    if (tr) {
      const ax = Math.max(10, Math.min(bw - 28, tr.x + tr.w / 2 - bx - 9)), ay = Math.max(6, Math.min(b.offsetHeight - 24, tr.y + tr.h / 2 - by - 9));
      if (p.side === 'below') a.style.cssText = `left:${ax}px;top:-18px;border-bottom-color:#ffd75e`;
      else if (p.side === 'above') a.style.cssText = `left:${ax}px;bottom:-18px;border-top-color:#ffd75e`;
      else if (p.side === 'left') a.style.cssText = `right:-18px;top:${ay}px;border-left-color:#ffd75e`;
      else if (p.side === 'right') a.style.cssText = `left:-18px;top:${ay}px;border-right-color:#ffd75e`;
    }
    this.shown = true;
  }
  // where the bubble goes (docs 4.5): the four sides of the target, scored by what they would cover
  spotFor(tr, el, v) {
    const W = innerWidth, H = innerHeight, b = this.bub, bw = b.offsetWidth || 220, bh = b.offsetHeight || 48, G = 16;
    const cs = getComputedStyle(document.documentElement), sa = (k) => parseFloat(cs.getPropertyValue(k)) || 0;
    const L0 = 6 + sa('--sl'), R0 = W - 6 - sa('--sr'), T0 = 4 + sa('--st'), B0 = H - 4 - sa('--sb');
    const combat = !!v.combat, boss = document.body.classList.contains('boss-on'), uiOpen = document.body.classList.contains('ui-open');
    const ko = [];
    const add = (id, w) => { const e = document.getElementById(id); if (!e || (el && (e === el || e.contains(el) || el.contains(e))) || !vis(e)) return; ko.push([box(e.getBoundingClientRect()), w]); };
    if (!uiOpen) {
      for (const id of HARD) add(id, 1e6);
      if (this.o.touch) for (const id of HARD_TOUCH) add(id, 1e6);
      if (boss) { add('bossbar', 1e6); add('bossCall', 1e6); }
      for (const id of COMBAT_BTNS) add(id, combat ? 1e6 : 20);
      for (const id of SOFT) add(id, 20);
      add('toasts', 200); // notes draw above the coach: keep the bubble out from under them
      if (combat) ko.push([{ x: W / 2 - 80, y: H * 0.46, w: 160, h: H * 0.3 }, 1e6]); // the hero during a fight
    }
    const clampP = (c) => { c.x = Math.max(L0, Math.min(R0 - bw, c.x)); c.y = Math.max(T0, Math.min(B0 - bh, c.y)); return c; };
    const cost = (c) => { const r = { x: c.x, y: c.y, w: bw, h: bh }; let s = tr ? ov(r, tr) * 50 : 0; for (const [k, w] of ko) s += ov(r, k) * w; return s; };
    if (!tr) { // a free spot: under the hotbar, left of the middle (calm); low left in a boss fight; over an open page: top middle
      let c;
      if (uiOpen) c = { x: (W - bw) / 2, y: T0 + 4 };
      else if (boss) c = { x: W * 0.36 - bw / 2, y: H * 0.62 };
      else { const hb = document.getElementById('hotbar'), hr = hb && vis(hb) ? hb.getBoundingClientRect() : null; c = hr && hr.top < H / 2 ? { x: hr.left, y: hr.bottom + 10 } : { x: W * 0.3, y: 64 }; }
      c = clampP({ ...c, side: 'none' }); c.cost = cost(c); return c;
    }
    const cx = tr.x + tr.w / 2, cy = tr.y + tr.h / 2;
    const cands = [{ side: 'below', x: cx - bw / 2, y: tr.y + tr.h + G }, { side: 'above', x: cx - bw / 2, y: tr.y - G - bh },
      { side: 'left', x: tr.x - G - bw, y: cy - bh / 2 }, { side: 'right', x: tr.x + tr.w + G, y: cy - bh / 2 }];
    const bias = { below: 0, above: 0, left: 300, right: 400 };
    let best = null;
    for (const c of cands) { clampP(c); c.cost = cost(c) + bias[c.side]; if (!best || c.cost < best.cost) best = c; }
    // stay on the same side while it is still good (no jumping about)
    const was = this.side && this.sideOf === el ? cands.find((c) => c.side === this.side) : null;
    if (was && was.cost <= best.cost + 800 && was.cost < 1e6) best = was;
    // all four sides cover something that must stay clear (a fight round a corner button): the nearest clear spot anywhere
    if (best.cost >= 1e6) {
      let far = null; const hx = tr.x + tr.w / 2, hy = tr.y + tr.h / 2;
      for (let y = T0; y <= B0 - bh; y += 12) for (let x = L0; x <= R0 - bw; x += 12) {
        const k = cost({ x, y }); if (k >= 1e6) continue;
        const d = k + Math.hypot(x + bw / 2 - hx, y + bh / 2 - hy) * 4; if (!far || d < far.d) far = { x, y, d, cost: k };
      }
      if (far) best = { x: far.x, y: far.y, cost: far.cost, side: far.y + bh <= tr.y ? 'above' : far.y >= tr.y + tr.h ? 'below' : far.x + bw <= tr.x ? 'left' : far.x >= tr.x + tr.w ? 'right' : 'none' };
    }
    this.side = best.side; this.sideOf = el;
    return best;
  }
  onDown(e) {
    const v = this.view; if (!v || !this.shown || v.collapsed) return;
    if (e.target && e.target.closest && (e.target.closest('#coachLayer .c-bub') || e.target.closest('.q-quill'))) return;
    const f = this.found, el = f && f.nodeType ? f : null;
    const inT = el ? el.contains(e.target) : f && f.rect ? (e.clientX >= f.rect.left && e.clientX <= f.rect.right && e.clientY >= f.rect.top && e.clientY <= f.rect.bottom) : f && f.two ? f.two.some((x) => x.contains(e.target)) : false;
    if (inT) { if (v.tap && this.o.onTap) this.o.onTap(v.id, v.beat); return; }
    if (v.mode === 'world') return; // walking about near a labelled thing is not ignoring it
    if (this.o.onIgnored) this.o.onIgnored(1);
  }

  // ---------------------------------------------------------------- Coach notes (Guide → Coach notes)
  // groups: engine.notes(); h: { showMe(id), replay(), setOn(v), setSay(b), setCalm(b), state: P.coach, btn(label, cls, fn), el(tag, cls, text) }
  renderNotes(root, groups, h) {
    const { el, btn } = h, S = h.state;
    const wrap = el('div', 'cnotes');
    const intro = el('div', 'intro'); const fc = el('span', 'face'); fc.innerHTML = QUILL; intro.append(fc, el('span', null, S.grad ? 'Everything I taught you is kept here. Tap Show me to see it again!' : 'Hi! I\'m Quill. Everything I teach you is kept here.'));
    wrap.append(intro);
    for (const g of groups) {
      const grp = el('div', 'grp');
      wrap.append(el('h4', null, g.title), grp);
      for (const r of g.rows) {
        const row = el('div', 'cn ' + r.status), f = el('span', 'face'); f.innerHTML = FACES[r.speaker] || QUILL;
        const t = el('div', 't'); t.append(el('span', null, r.note || r.line), el('span', 'st', r.status === 'done' ? '✓ learned' : r.status === 'skip' ? 'skipped' : 'not tried yet'));
        row.append(f, t, btn('Show me', 'alt mini-btn', () => h.showMe(r.id)));
        grp.append(row);
      }
    }
    wrap.append(el('h4', null, 'Coach Quill'));
    const set = el('div', 'setrow'); set.append(el('b', null, 'Help:'));
    for (const [k, label] of [['full', 'Full help'], ['quick', 'Quick hints'], ['off', 'Off']]) set.append(btn(label, 'alt mini-btn' + (S.on === k ? ' on' : ''), () => h.setOn(k)));
    wrap.append(set);
    const set2 = el('div', 'setrow');
    set2.append(btn(S.say ? 'Read tips aloud: On' : 'Read tips aloud: Off', 'alt mini-btn' + (S.say ? ' on' : ''), () => h.setSay(!S.say)),
      btn(S.calm ? 'Calm effects: On' : 'Calm effects: Off', 'alt mini-btn' + (S.calm ? ' on' : ''), () => h.setCalm(!S.calm)));
    wrap.append(set2);
    const set3 = el('div', 'setrow'); set3.append(btn('Replay the Beginner\'s Road lessons', 'alt', () => h.replay())); wrap.append(set3);
    root.append(wrap);
  }

  // ---------------------------------------------------------------- the game master's start card (the one card: it is a choice, not a tip)
  gmCard(cb) {
    const old = document.getElementById('gmCoach'); if (old) old.remove();
    const d = document.createElement('div'); d.id = 'gmCoach';
    d.innerHTML = '<div class="box"><span class="face">' + QUILL + '</span><b>Hi, game master!</b><div>Do you want Quill\'s beginner coaching on this hero?</div>'
      + '<div class="row"><button class="gold" data-gm="coach">Coach me</button><button data-gm="lessons">Skip coaching</button><button data-gm="map1">Skip to chapter 2</button></div></div>';
    for (const ev of ['pointerdown', 'mousedown', 'touchstart', 'wheel']) d.addEventListener(ev, (e) => e.stopPropagation(), { passive: true });
    d.addEventListener('click', (e) => { e.stopPropagation(); const k = e.target.closest('[data-gm]'); if (!k) return; d.remove(); cb(k.dataset.gm); });
    document.body.append(d);
  }
}
