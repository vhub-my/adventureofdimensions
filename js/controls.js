// Adventure of Dimensions — control settings: control schemes, auto-aim, camera speed, the "How do you want to play?"
// chooser and the target marker. Settings are kept per device in localStorage (aod_controls). The game logic that uses
// them (auto camera, lock-on, tap to move) lives in main.js next to the rest of the input code.
//
// Schemes:
//   classic  joystick moves, drag on the right side (or the mouse) turns the camera
//   easy     joystick moves and turns the hero, the camera follows behind by itself ("auto camera" on desktop)
//   tap      like easy, plus tap the ground to walk there or tap a monster to fight it (touch only)

const KEY = 'aod_controls';
export const SCHEMES = ['classic', 'easy', 'tap'];
export const SPEEDS = [['Slow', 0.6], ['Normal', 1], ['Fast', 1.5]];

export function loadControls(isTouch) {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
  const c = { scheme: 'easy', aim: true, sens: 1, chosen: false }; // default: Easy, auto-aim on (every device)
  if (o && typeof o === 'object') {
    if (SCHEMES.includes(o.scheme)) c.scheme = o.scheme;
    if (typeof o.aim === 'boolean') c.aim = o.aim;
    if (+o.sens > 0.2 && +o.sens < 3) c.sens = +o.sens;
    c.chosen = !!o.chosen;
  }
  if (!isTouch && c.scheme === 'tap') c.scheme = 'easy';
  return c;
}
export function saveControls(c) {
  try { localStorage.setItem(KEY, JSON.stringify({ scheme: c.scheme, aim: !!c.aim, sens: c.sens, chosen: !!c.chosen })); } catch (e) { /* storage unavailable */ }
}

// ---------------------------------------------------------------- pictures for the cards (inline SVG, no assets)
const PHONE = '<rect x="4" y="10" width="152" height="80" rx="12" fill="#1b2142" stroke="#dfe6ff" stroke-width="3"/><rect x="14" y="18" width="132" height="64" rx="5" fill="#3d7a4a"/><path d="M14 58 L60 44 L96 52 L146 38 L146 82 L14 82Z" fill="#4f9a5a"/>';
const JOY = '<circle cx="36" cy="66" r="13" fill="rgba(255,255,255,.18)" stroke="#fff" stroke-width="2"/><circle cx="38" cy="63" r="6" fill="#fff"/>';
const THUMB_L = '<path d="M22 98 Q28 76 40 68 Q48 66 46 76 L40 100Z" fill="#f2c79b" stroke="#8a5a32" stroke-width="2"/>';
const HERO = (x, y) => `<rect x="${x - 4}" y="${y - 14}" width="8" height="8" fill="#ffd9b0"/><rect x="${x - 5}" y="${y - 6}" width="10" height="9" fill="#3a7bd5"/><rect x="${x - 4}" y="${y + 3}" width="3" height="5" fill="#333"/><rect x="${x + 1}" y="${y + 3}" width="3" height="5" fill="#333"/>`;
const SLIME = (x, y) => `<ellipse cx="${x}" cy="${y}" rx="8" ry="6" fill="#7ce07c" stroke="#2c6e2c" stroke-width="1.5"/><circle cx="${x - 3}" cy="${y - 1}" r="1.4" fill="#000"/><circle cx="${x + 3}" cy="${y - 1}" r="1.4" fill="#000"/>`;
const BTN = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" stroke="#fff" stroke-width="2"/>`;
const PICS = {
  classic: `${PHONE}${HERO(80, 52)}${JOY}${BTN(128, 66, 9, '#a33')}
    <path d="M100 30 q14 -10 28 0" fill="none" stroke="#ffd75e" stroke-width="3" stroke-linecap="round"/><path d="M124 24 l5 6 l-7 2" fill="none" stroke="#ffd75e" stroke-width="3" stroke-linecap="round"/>
    <path d="M104 36 q14 10 26 0" fill="none" stroke="#ffd75e" stroke-width="3" stroke-dasharray="3 4"/>
    ${THUMB_L}<path d="M150 98 Q140 60 124 40 Q116 34 116 44 L130 100Z" fill="#f2c79b" stroke="#8a5a32" stroke-width="2"/>`,
  easy: `${PHONE}${HERO(80, 50)}<path d="M80 64 L80 78" stroke="#ffd75e" stroke-width="2" stroke-dasharray="2 3"/>
    <rect x="70" y="72" width="20" height="12" rx="3" fill="#ffd75e" stroke="#7a4a00" stroke-width="2"/><circle cx="80" cy="78" r="3.5" fill="#7a4a00"/>
    <path d="M58 30 q22 -14 44 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M98 25 l5 6 l-7 2" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>
    ${JOY}${BTN(128, 66, 9, '#a33')}${THUMB_L}`,
  tap: `${PHONE}${HERO(46, 58)}${SLIME(116, 50)}
    <path d="M54 58 Q84 40 106 50" fill="none" stroke="#ffd75e" stroke-width="3" stroke-dasharray="4 4"/>
    <circle cx="116" cy="50" r="13" fill="none" stroke="#ff5040" stroke-width="2.5"/>
    <path d="M128 100 Q126 76 120 62 Q116 54 112 60 L112 100Z" fill="#f2c79b" stroke="#8a5a32" stroke-width="2"/>
    <circle cx="116" cy="56" r="4" fill="none" stroke="#fff" stroke-width="2"/><circle cx="116" cy="56" r="8" fill="none" stroke="#fff" stroke-width="1.5" opacity=".6"/>`,
};
const KEYS = '<g font-family="sans-serif" font-size="8" font-weight="900" text-anchor="middle">' + [['W', 34, 56], ['A', 22, 70], ['S', 34, 70], ['D', 46, 70]].map(([k, x, y]) => `<rect x="${x - 6}" y="${y - 7}" width="12" height="12" rx="2" fill="#eee" stroke="#333"/><text x="${x}" y="${y + 2}" fill="#222">${k}</text>`).join('') + '</g>';
const MOUSE = '<rect x="118" y="52" width="20" height="28" rx="10" fill="#eee" stroke="#333" stroke-width="2"/><path d="M128 52 L128 63 M118 63 L138 63" stroke="#333" stroke-width="1.5"/>';
PICS.dclassic = `${PHONE}${HERO(80, 52)}${KEYS}${MOUSE}<path d="M106 44 q22 -12 44 0" fill="none" stroke="#ffd75e" stroke-width="3" stroke-linecap="round"/><path d="M146 38 l5 6 l-7 2" fill="none" stroke="#ffd75e" stroke-width="3" stroke-linecap="round"/>`;
PICS.deasy = `${PHONE}${HERO(80, 50)}<path d="M80 64 L80 78" stroke="#ffd75e" stroke-width="2" stroke-dasharray="2 3"/><rect x="70" y="72" width="20" height="12" rx="3" fill="#ffd75e" stroke="#7a4a00" stroke-width="2"/><circle cx="80" cy="78" r="3.5" fill="#7a4a00"/>
    <path d="M58 30 q22 -14 44 0" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/><path d="M98 25 l5 6 l-7 2" fill="none" stroke="#fff" stroke-width="2.5" stroke-linecap="round"/>${KEYS}`;
const AIM_PIC = `<svg viewBox="0 0 60 40" width="54" height="36" aria-hidden="true">${SLIME(30, 24)}<circle cx="30" cy="24" r="14" fill="none" stroke="#ff5040" stroke-width="2.5"/><path d="M30 2 l-5 -0 l5 7 l5 -7z" fill="#ffd75e" stroke="#7a4a00"/></svg>`;

const CSS = `
#ctlPick{position:fixed;inset:0;z-index:49;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(4px,1.6vh,10px);
 padding:calc(6px + var(--st,0px)) calc(10px + var(--srf,0px)) calc(6px + var(--sb,0px)) calc(10px + var(--slf,0px));background:rgba(8,10,24,.94);overflow:auto;touch-action:pan-y}
#ctlPick.hidden{display:none}
#ctlPick h2{margin:0;font-size:clamp(18px,5.4vh,30px);color:var(--gold,#ffd75e);text-shadow:0 2px 0 #7a3a10,0 4px 0 rgba(0,0,0,.5);text-align:center}
#ctlPick .sub{font-size:clamp(13px,3.6vh,16px);opacity:.9;text-align:center;margin-top:-2px}
#ctlPick .cards{display:flex;gap:clamp(6px,1.6vw,14px);justify-content:center;width:100%;max-width:820px}
#ctlPick .ccard{flex:1 1 0;max-width:260px;min-width:0;background:linear-gradient(#2a3260,#171c38);border:3px solid var(--line,#5a6aa8);border-radius:12px;padding:6px 8px 8px;
 display:flex;flex-direction:column;align-items:center;cursor:pointer;box-shadow:0 3px 0 rgba(0,0,0,.4);transition:transform .1s;color:#fff;text-align:center}
#ctlPick .ccard svg{width:100%;max-height:min(26vh,120px);display:block}
#ctlPick .ccard b{font-size:clamp(15px,4.4vh,20px);margin-top:2px}
#ctlPick .ccard span{font-size:clamp(12px,3.3vh,14px);line-height:1.2;opacity:.92}
#ctlPick .ccard.sel{border-color:var(--gold,#ffd75e);transform:translateY(-3px);box-shadow:0 0 0 3px var(--gold2,#dc9c22),0 6px 0 rgba(0,0,0,.4);background:linear-gradient(#3b4a8a,#1f2650)}
#ctlPick .ccard.sel b::before{content:'✓ ';color:var(--gold,#ffd75e)}
#ctlPick .row{display:flex;gap:10px;align-items:center;justify-content:center;flex-wrap:wrap;width:100%;max-width:820px}
#ctlPick .opt{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.07);border:2px solid rgba(255,255,255,.2);border-radius:12px;padding:4px 10px;cursor:pointer;font-size:clamp(13px,3.6vh,16px);font-weight:800;color:#fff}
#ctlPick .opt small{display:block;font-weight:600;font-size:12px;opacity:.85}
#ctlPick .sw{flex:none;width:46px;height:26px;border-radius:13px;background:#555;position:relative;transition:background .15s}
#ctlPick .sw::after{content:'';position:absolute;left:3px;top:3px;width:20px;height:20px;border-radius:50%;background:#fff;transition:left .15s}
#ctlPick .opt.on .sw{background:#3cb24a}#ctlPick .opt.on .sw::after{left:23px}
#ctlPick .spd{display:flex;gap:4px;align-items:center;font-size:clamp(13px,3.6vh,16px);font-weight:800}
#ctlPick .spd button{min-width:62px;padding:6px 8px;font-size:14px}
#ctlPick .spd button.sel{outline:3px solid var(--gold,#ffd75e)}
#ctlPick .go{font-size:clamp(16px,4.6vh,22px);padding:8px 30px;min-width:180px}
`;

function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }

// Opens the chooser. o: { isTouch, ctl (the live settings object), first (first-time wording), sfx(name), onDone() }
export function openChooser(o) {
  if (!document.getElementById('ctlPickCss')) { const st = el('style'); st.id = 'ctlPickCss'; st.textContent = CSS; document.head.append(st); }
  let box = document.getElementById('ctlPick');
  if (!box) { box = el('div'); box.id = 'ctlPick'; document.body.append(box); }
  box.textContent = ''; box.classList.remove('hidden');
  const c = o.ctl, t = o.isTouch, sfx = (n) => { try { o.sfx(n); } catch (e) { /* no sound */ } };
  const info = t ? {
    classic: ['Classic', 'Left thumb moves. Slide your right thumb on the screen to look around.'],
    easy: ['Easy', 'Only your left thumb moves you. The camera follows you by itself!'],
    tap: ['Tap to go', 'Tap the ground to walk there. Tap a monster to fight it!'],
  } : {
    classic: ['Mouse camera', 'W A S D to move. Move the mouse to look around.'],
    easy: ['Auto camera', 'W A S D to move and turn. The camera follows you by itself.'],
  };
  box.append(el('h2', null, o.first ? 'How do you want to play?' : 'Controls'), el('div', 'sub', o.first ? 'Pick what feels best. You can change it any time in the Menu.' : 'Pick what feels best for you.'));
  const cards = el('div', 'cards'), cardEls = {};
  for (const k of Object.keys(info)) {
    const cd = el('div', 'ccard' + (c.scheme === k ? ' sel' : '')); cd.dataset.k = k; cd.setAttribute('role', 'button');
    cd.innerHTML = `<svg viewBox="0 0 160 100" aria-hidden="true">${PICS[t ? k : 'd' + k]}</svg>`;
    cd.append(el('b', null, info[k][0]), el('span', null, info[k][1]));
    cd.addEventListener('click', () => { if (c.scheme === k) return; c.scheme = k; for (const x in cardEls) cardEls[x].classList.toggle('sel', x === k); sfx('ui'); });
    cardEls[k] = cd; cards.append(cd);
  }
  box.append(cards);
  const row = el('div', 'row');
  const aim = el('div', 'opt' + (c.aim ? ' on' : '')); aim.setAttribute('role', 'switch'); aim.id = 'ctlAim';
  aim.innerHTML = AIM_PIC; const at = el('div'); at.append(document.createTextNode('Auto-aim'), el('small', null, t ? 'Hold ATTACK to fight the nearest monster' : 'Hold the mouse button to fight the nearest monster')); aim.append(at, el('i', 'sw'));
  aim.addEventListener('click', () => { c.aim = !c.aim; aim.classList.toggle('on', c.aim); sfx('ui'); });
  const spd = el('div', 'spd'); spd.append(el('span', null, 'Camera speed:'));
  for (const [label, v] of SPEEDS) {
    const b = el('button', 'alt' + (Math.abs(c.sens - v) < 0.01 ? ' sel' : ''), label);
    b.addEventListener('click', () => { c.sens = v; for (const x of spd.querySelectorAll('button')) x.classList.toggle('sel', x === b); sfx('ui'); });
    spd.append(b);
  }
  row.append(aim, spd);
  const go = el('button', 'gold go', o.first ? 'Let\'s go!' : 'Done'); go.id = 'ctlGo';
  go.addEventListener('click', () => { c.chosen = true; saveControls(c); box.classList.add('hidden'); sfx(o.first ? 'level' : 'ui'); if (o.onDone) o.onDone(); });
  box.append(row, go);
  return box;
}
export const chooserOpen = () => { const b = document.getElementById('ctlPick'); return !!b && !b.classList.contains('hidden'); };

// ---------------------------------------------------------------- the lock-on marker (a spinning ring under the target and a bouncing arrow over it)
export function targetMarker(THREE, scene) {
  const g = new THREE.Group(); g.visible = false;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.78, 1.1, 40), new THREE.MeshBasicMaterial({ color: 0xff4a3a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5;
  const ticks = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 0.42), new THREE.MeshBasicMaterial({ color: 0xffd75e, depthWrite: false }));
    const a = i * Math.PI / 2; t.position.set(Math.sin(a) * 1.22, 0, Math.cos(a) * 1.22); t.rotation.y = a; ticks.add(t);
  }
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.62, 4), new THREE.MeshBasicMaterial({ color: 0xffd75e, depthTest: false, transparent: true }));
  arrow.rotation.x = Math.PI; arrow.renderOrder = 20;
  const goal = new THREE.Mesh(new THREE.RingGeometry(0.3, 0.45, 24), new THREE.MeshBasicMaterial({ color: 0x7dff8a, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  goal.rotation.x = -Math.PI / 2; goal.visible = false;
  g.add(ring, ticks); scene.add(g, arrow, goal); arrow.visible = false;
  return {
    // m: the locked monster or null; soft: drawn fainter (kept briefly after letting go of ATTACK)
    update(m, time, soft) {
      const on = !!m; g.visible = on; arrow.visible = on; if (!on) return;
      const s = Math.max(0.6, (m.r || 0.6) + 0.3);
      g.position.set(m.pos.x, m.pos.y + 0.08, m.pos.z); g.scale.set(s, 1, s); ticks.rotation.y = time * 2.2;
      ring.material.opacity = soft ? 0.45 : 0.9;
      const p = 1 + Math.sin(time * 8) * 0.06; ring.scale.set(p, p, 1);
      arrow.position.set(m.pos.x, m.pos.y + (m.h || 1.5) + 1.5 + Math.abs(Math.sin(time * 5)) * 0.3, m.pos.z); arrow.rotation.y = time * 3;
      arrow.material.opacity = soft ? 0.5 : 1;
    },
    // a small green ring where a "tap to go" walk ends
    goal(x, y, z, time) { goal.visible = x != null; if (x == null) return; goal.position.set(x, y + 0.06, z); const p = 1 + Math.sin(time * 7) * 0.15; goal.scale.set(p, p, 1); },
  };
}
