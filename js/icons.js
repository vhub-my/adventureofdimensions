// Adventure of Dimensions — vector icons for the HUD and menus (skills, weapons, controls, elements, companions).
// Every icon is an inline SVG string on a 48 x 48 grid: bold dark outlines, flat fills, element tints, readable at 40 px.
// Use: el.innerHTML = skillIcon('leo', 0)   or   el.style.setProperty('--ic', iconUrl(CONTROL_ICONS.jump))

const O = '#10131f';
const C = {
  green: '#8fd14f', greenD: '#4f8a24', moss: '#6cbf3c', brown: '#a8713c', brownD: '#6a4420', stone: '#a3a9b8', stoneD: '#646a7c',
  steel: '#dfe5f0', steelD: '#8f98ad', wood: '#b07a3e', woodD: '#6a4420', gold: '#ffd75e', goldD: '#d0901c',
  fire: '#ff7a3c', fireL: '#ffd75e', fireD: '#d23c1c', water: '#4cc0ff', waterL: '#bfe8ff', waterD: '#2a78d0',
  wind: '#cfe8ff', windD: '#7fb4e0', white: '#ffffff', red: '#e2504a', pink: '#ff8ab8', violet: '#b48cff', violetD: '#6f4ad0',
  dark: '#2a2d3a', ink: O, cyan: '#8ff2ff', blue: '#5a7ac8', blueD: '#34508f',
};
const f1 = (n) => Math.round(n * 10) / 10;
const wrap = (body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" class="aic" aria-hidden="true"><g fill="none" stroke="${O}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`;
const p = (d, fill = 'none', ex = '') => `<path d="${d}" fill="${fill}"${ex}/>`;
const hl = (d, fill = 'rgba(255,255,255,.55)') => `<path d="${d}" fill="${fill}" stroke="none"/>`;
const c = (x, y, r, fill = 'none', ex = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${ex}/>`;
const dot = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="none"/>`;
const g = (tf, body, ex = '') => `<g transform="${tf}"${ex}>${body}</g>`;
// a thick outlined stroke ("stick"): handles, beams, arcs. d = path data, col = inner colour, w = inner width
const stick = (d, col, w = 4) => `<path d="${d}" stroke="${O}" stroke-width="${w + 3.4}" fill="none"/><path d="${d}" stroke="${col}" stroke-width="${w}" fill="none"/>`;
const line = (x1, y1, x2, y2, col, w) => stick(`M${x1} ${y1}L${x2} ${y2}`, col, w);
// n-pointed star polygon
function star(cx, cy, ro, ri, n = 5, rot = -90) {
  let d = '';
  for (let i = 0; i < n * 2; i++) { const r = i % 2 ? ri : ro, a = (rot + i * 180 / n) * Math.PI / 180; d += (i ? 'L' : 'M') + f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a)); }
  return d + 'Z';
}
// spiral path (whirlpool)
function spiral(cx, cy, r0, r1, turns, a0 = 0) {
  let d = ''; const n = Math.round(turns * 28);
  for (let i = 0; i <= n; i++) { const t = i / n, a = a0 + t * turns * Math.PI * 2, r = r0 + (r1 - r0) * t; d += (i ? 'L' : 'M') + f1(cx + r * Math.cos(a)) + ' ' + f1(cy + r * Math.sin(a)); }
  return d;
}
// canonical arrow along +x from (0,0), length L
function arrow(x, y, deg, L, head = C.steel, shaft = C.wood, fl = C.red) {
  return g(`translate(${x} ${y}) rotate(${deg})`, stick(`M3 0L${L - 8} 0`, shaft, 2.6) + p(`M${L - 11} -5.5L${L} 0L${L - 11} 5.5Z`, head) + p('M0 0L-4 -4.5L3 -4.5L7 0L3 4.5L-4 4.5Z', fl));
}
// canonical dagger pointing up, centred on (0,0), about 40 tall
const dagger = (blade = C.steel, guard = C.gold) =>
  p('M0 -20L4 -12L4 4L-4 4L-4 -12Z', blade) + hl('M0 -17L2 -12L2 2L0 2Z') + line(-8, 6, 8, 6, guard, 3) + line(0, 9, 0, 16, C.wood, 3.4) + c(0, 19, 2.6, guard);
// canonical pickaxe: handle from lower-left, head at top
const pick = (head = C.steel) =>
  line(12, 42, 29, 13, C.wood, 4.4) + p('M8 16Q25 1 43 12L41 17Q26 9 11 21Z', head) + hl('M12 15Q24 6 36 9L35 11Q24 9 13 17Z') + c(28, 12, 2.4, C.goldD);
const sword = (blade = C.steel) =>
  p('M-3.5 -21L0 -25L3.5 -21L3.5 6L-3.5 6Z', blade) + hl('M-1 -21L0 -23L1 -21L1 4L-1 4Z') + line(-9, 8, 9, 8, C.gold, 3.2) + line(0, 11, 0, 18, C.wood, 3.4) + c(0, 21, 2.6, C.gold);
const shieldKite = (fill = C.blue, rim = C.gold) =>
  p('M0 -18L14 -13Q14 6 0 18Q-14 6 -14 -13Z', fill) + p('M0 -13L9 -9.5Q9 4 0 12Q-9 4 -9 -9.5Z', 'none', ` stroke="${rim}" stroke-width="2"`) + hl('M-11 -11L-3 -14L-3 4Q-9 0 -11 -11Z', 'rgba(255,255,255,.3)');
const bomb = (x, y, r, spark = true) =>
  c(x, y, r, C.dark) + hl(`M${x - r * 0.62} ${y - r * 0.15}A${r * 0.7} ${r * 0.7} 0 0 1 ${x - r * 0.1} ${y - r * 0.66}L${x} ${y - r * 0.45}A${r * 0.45} ${r * 0.45} 0 0 0 ${x - r * 0.4} ${y}Z`, 'rgba(255,255,255,.45)') +
  p(`M${f1(x + r * 0.42)} ${f1(y - r * 0.98)}l${f1(r * 0.36)} ${f1(-r * 0.36)}l${f1(r * 0.3)} ${f1(r * 0.3)}l${f1(-r * 0.36)} ${f1(r * 0.36)}Z`, C.stoneD) +
  stick(`M${f1(x + r * 0.9)} ${f1(y - r * 1.2)}q${f1(r * 0.3)} ${f1(-r * 0.6)} ${f1(r * 0.8)} ${f1(-r * 0.5)}`, C.wood, 2) +
  (spark ? p(star(x + r * 1.75, y - r * 1.7, r * 0.62, r * 0.25, 6), C.fireL, ` stroke="${C.fireD}" stroke-width="1.6"`) : '');
const flame = (s = 1, tx = 0, ty = 0, outer = C.fire, inner = C.fireL, core = '#fff6d0') => g(`translate(${tx} ${ty}) scale(${s})`,
  p('M24 3Q35 15 34 25Q40 22 38 14Q47 25 43 35Q38 45 24 45Q10 45 6 35Q3 25 13 14Q13 22 18 24Q15 12 24 3Z', outer) +
  p('M24 18Q31 26 30 33Q34 31 33 27Q38 33 35 38Q32 43 24 43Q16 43 13 38Q11 33 16 28Q17 33 20 34Q19 26 24 18Z', inner, ' stroke="none"') +
  p('M24 30Q28 35 27 39Q24 42 21 39Q20 35 24 30Z', core, ' stroke="none"'));
const drop = (x, y, s, fill = C.water) => g(`translate(${x} ${y}) scale(${s})`, p('M0 -20Q14 -2 14 6A14 14 0 0 1 -14 6Q-14 -2 0 -20Z', fill) + hl('M-8 2Q-8 -4 -2 -11Q-4 -2 -4 4Z'));
const sparkle = (x, y, r, fill = C.white) => p(star(x, y, r, r * 0.32, 4), fill, ' stroke-width="1.6"');
const snowflake = (x, y, r, col = C.white) => {
  let d = '';
  for (let i = 0; i < 3; i++) { const a = i * 60 * Math.PI / 180, dx = Math.cos(a) * r, dy = Math.sin(a) * r; d += `M${f1(x - dx)} ${f1(y - dy)}L${f1(x + dx)} ${f1(y + dy)}`; }
  for (let i = 0; i < 6; i++) { const a = i * 60 * Math.PI / 180, bx = x + Math.cos(a) * r * 0.62, by = y + Math.sin(a) * r * 0.62; for (const s of [-1, 1]) { const b = a + s * 0.8; d += `M${f1(bx)} ${f1(by)}L${f1(bx + Math.cos(b) * r * 0.32)} ${f1(by + Math.sin(b) * r * 0.32)}`; } }
  return stick(d, col, 2.2);
};
const ground = (top = C.moss, body = C.brown) => p('M0 36Q12 33 24 35Q36 37 48 34V48H0Z', body) + p('M0 36Q12 33 24 35Q36 37 48 34V39Q36 41 24 39Q12 37 0 40Z', top, ' stroke="none"');
const rock = (d, fill = C.stone) => p(d, fill);
const slash = (tf, fill = C.white) => g(tf, p('M-17 4Q0 -11 17 -4Q2 -1 -17 4Z', fill, ' stroke-width="2"'));
const wave = (y, fill = C.water, top = C.waterL) => p(`M0 ${y}Q6 ${y - 6} 12 ${y}T24 ${y}T36 ${y}T48 ${y}V48H0Z`, fill) + p(`M0 ${y}Q6 ${y - 6} 12 ${y}T24 ${y}T36 ${y}T48 ${y}`, 'none', ` stroke="${top}" stroke-width="2.2"`);
const heart = (x, y, s, fill = C.pink) => g(`translate(${x} ${y}) scale(${s})`, p('M0 8Q-12 0 -12 -6A6 6 0 0 1 0 -8A6 6 0 0 1 12 -6Q12 0 0 8Z', fill) + hl('M-8 -5A3 3 0 0 1 -4 -7L-4 -5Z'));
const bolt = (d, col = C.fireL) => p(d, col, ' stroke-width="2.2"');
const rays = (cx, cy, r0, r1, n, col, w = 2.6, rot = 0) => { let d = ''; for (let i = 0; i < n; i++) { const a = (rot + i * 360 / n) * Math.PI / 180; d += `M${f1(cx + Math.cos(a) * r0)} ${f1(cy + Math.sin(a) * r0)}L${f1(cx + Math.cos(a) * r1)} ${f1(cy + Math.sin(a) * r1)}`; } return `<path d="${d}" stroke="${col}" stroke-width="${w}"/>`; };
const speed = (lines, col = C.white) => lines.map(([x1, y1, x2, y2]) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="${col}" stroke-width="2.4" opacity=".9"/>`).join('');

// ------------------------------------------------------------------ attack (weapon) icons, one per hero
export const WEAPON_ICONS = {
  leo: wrap(pick()),
  kael: wrap(g('translate(31 22) rotate(40)', sword()) + g('translate(17 28) scale(.85)', shieldKite(C.blue))),
  rokh: wrap(stick('M15 5Q39 24 15 43', C.wood, 4.2) + '<path d="M15 6L15 42" stroke="#f6f2e4" stroke-width="1.6"/>' + arrow(5, 24, 0, 40, C.steel, C.wood, C.fire)),
  ignis: wrap(bomb(20, 29, 13)),
  luna: wrap(line(10, 44, 30, 18, C.wood, 4) + p('M33 2L41 12L33 23L25 12Z', C.wind) + hl('M33 5L37 11L33 12L29 11Z', 'rgba(255,255,255,.8)') + p('M24 18Q33 26 42 18', 'none', ` stroke="${C.gold}" stroke-width="2.4"`) + sparkle(43, 26, 4, C.gold) + sparkle(20, 7, 3.4)),
  nerissa: wrap(g('rotate(38 24 24)', line(24, 46, 24, 17, C.gold, 3.4) + stick('M14 5L14 16Q14 21 24 21Q34 21 34 16L34 5', C.cyan, 3) + line(24, 21, 24, 3, C.cyan, 3) + p('M10 7L14 0L18 7Z', C.cyan, ' stroke-width="2"') + p('M30 7L34 0L38 7Z', C.cyan, ' stroke-width="2"') + p('M20 4L24 -3L28 4Z', C.cyan, ' stroke-width="2"'))),
  zia: wrap(p('M13 39L35 39L31 45L17 45Z', C.gold) + c(24, 22, 15, C.violet) + p('M14 26Q20 16 30 18Q24 22 26 30Q20 32 14 26Z', '#d9c4ff', ' stroke="none"') + hl('M15 17A10 10 0 0 1 24 10L24 13A7 7 0 0 0 18 18Z', 'rgba(255,255,255,.75)') + sparkle(41, 8, 4) + sparkle(7, 9, 3, C.cyan)),
  yuki: wrap(g('translate(24 25) rotate(-35)', dagger(C.waterL)) + g('translate(24 25) rotate(35)', dagger(C.waterL))),
};

// ------------------------------------------------------------------ control icons
export const CONTROL_ICONS = {
  down: wrap(p('M6 8Q24 12 42 8', 'none', ` stroke="${C.water}" stroke-width="3"`) + p('M24 45L39 29L30 29L30 15L18 15L18 29L9 29Z', C.white) + hl('M24 41L33 31L28 31L28 17L25 17L25 31Z', 'rgba(159,224,255,.65)')),
  jump: wrap(p('M6 42Q24 38 42 42', 'none', ` stroke="${C.green}" stroke-width="3"`) + p('M24 3L39 19L30 19L30 33L18 33L18 19L9 19Z', C.white) + hl('M24 7L33 17L28 17L28 31L25 31L25 17Z', 'rgba(159,224,255,.65)') + c(12, 41, 3, '#e8e8e8', ' stroke-width="2"') + c(37, 41, 2.6, '#e8e8e8', ' stroke-width="2"')),
  roll: wrap(stick('M39 26A15 15 0 1 1 25 10', '#b8f0c0', 5) + p('M22 2L34 10L22 18Z', '#b8f0c0') + c(24, 25, 6.5, C.white) + hl('M20 23A4 4 0 0 1 24 20L24 22A2 2 0 0 0 22 24Z', 'rgba(159,224,255,.9)')),
  heal: wrap(p('M18 3H30V9H18Z', C.wood) + p('M20 9L28 9L28 16Q38 20 38 30A14 14 0 0 1 10 30Q10 20 20 16Z', C.red) + p('M11.5 26Q24 30 36.5 26', 'none', ' stroke="#ff9a9a" stroke-width="2"') + hl('M14 28Q14 22 20 19L21 21Q16 24 16 29Z', 'rgba(255,255,255,.7)') + p('M21 26H27V30H31V36H27V40H21V36H17V30H21Z', C.white, ' stroke-width="2"')),
  ride: wrap(stick('M14 6L14 22A10 10 0 0 0 34 22L34 6', '#e8c890', 6.5) + dot(14, 12, 1.6, O) + dot(34, 12, 1.6, O) + dot(15.5, 21, 1.6, O) + dot(32.5, 21, 1.6, O) + dot(24, 30, 1.6, O) + p('M9 4H19V8H9Z', C.steel, ' stroke-width="2"') + p('M29 4H39V8H29Z', C.steel, ' stroke-width="2"') + sparkle(40, 36, 4.5, C.gold) + sparkle(8, 34, 3)),
  talk: wrap(p('M5 9Q5 5 9 5H39Q43 5 43 9V28Q43 32 39 32H21L11 41L13 32H9Q5 32 5 28Z', C.white) + dot(15, 18.5, 3, O) + dot(24, 18.5, 3, O) + dot(33, 18.5, 3, O)),
  interact: wrap(
    `<rect x="17" y="5" width="7" height="22" rx="3.5" fill="#ffd7a8"/><rect x="24" y="10" width="7" height="18" rx="3.5" fill="#ffd7a8"/><rect x="31" y="13" width="6.5" height="16" rx="3.25" fill="#ffd7a8"/><rect x="37.5" y="17" width="6" height="13" rx="3" fill="#ffd7a8"/>` +
    p('M17 24H43.5V33Q43.5 44 32 44H25Q18 44 14 37L8 29Q7 25.5 10.5 24.5Q13.5 24 17 28Z', '#ffd7a8', ' stroke="none"') + p('M43.5 28V33Q43.5 44 32 44H25Q18 44 14 37L8 29Q7 25.5 10.5 24.5Q13.5 24 17 28', 'none') +
    hl('M19 8A2 2 0 0 1 22 8V20H19Z', 'rgba(255,255,255,.6)') + sparkle(8, 9, 5, C.gold) + sparkle(42, 6, 3.4, C.gold)),
};

// ------------------------------------------------------------------ element icons
export const ELEMENT_ICONS = {
  earth: wrap(p('M3 41L17 14L24 25L31 17L45 41Z', C.green) + p('M17 14L21 21L17 25L13 21Z', '#e9ffd0', ' stroke="none"') + p('M17 14L24 25L19 41H3Z', C.greenD, ' stroke="none" opacity=".45"') + p('M3 41L17 14L24 25L31 17L45 41Z') + p('M8 41Q14 34 20 41', C.brown) + p('M27 41Q33 33 41 41', C.brown)),
  fire: wrap(flame()),
  water: wrap(drop(24, 25, 1.2)),
  wind: wrap(stick('M5 17H27A6 6 0 1 0 21 11', C.wind, 4) + stick('M5 28H35A6 6 0 1 1 29 34', C.wind, 4) + stick('M9 38H20', C.wind, 4)),
  none: wrap(p(star(24, 24, 19, 7, 4), C.white) + hl(star(24, 24, 9, 3, 4, -45), 'rgba(200,210,240,.8)')),
};

// ------------------------------------------------------------------ skill icons: SKILL_ICONS[hero][slot]
export const SKILL_ICONS = {
  leo: [
    // Quake Smash: a heavy blow cracks the ground and a shockwave rolls out
    wrap(stick('M3 30Q8 20 16 22', C.green, 3.6) + stick('M45 30Q40 20 32 22', C.green, 3.6) + ground() + p('M24 34L19 39L25 42L21 48M24 34L31 40L28 45M24 34L13 37', 'none', ' stroke-width="2.6"') +
      p(star(24, 25, 15, 6, 8, -90), C.fireL) + p(star(24, 25, 8, 3.4, 8, -67.5), '#fff6d0', ' stroke="none"') + rock('M5 8L11 5L13 11L7 13Z') + rock('M37 4L43 6L41 12L35 10Z') + rock('M17 2L21 1L22 5L18 6Z')),
    // Boulder Roll: a mossy boulder rolls along the ground, flattening everything
    wrap(ground() + speed([[2, 22, 12, 22], [1, 29, 10, 29], [3, 15, 13, 15]], C.wind) + c(28, 21, 14, C.stone) + p('M18 13Q28 6 38 14', 'none', ' stroke="' + C.moss + '" stroke-width="5"') + p('M20 30L26 22L36 26M26 22L28 12', 'none', ' stroke="' + C.stoneD + '" stroke-width="2"') + hl('M18 18Q20 11 27 9L26 12Q21 14 20 19Z') + rock('M5 38L8 34L12 37L9 40Z') + rock('M42 39L45 35L48 38L45 41Z')),
    // Tunnel Breaker: a crack runs under the ground and the pickaxe bursts up out of it in a spray of rock
    wrap(ground(C.moss, C.brownD) + p('M2 42L8 40L13 43L19 40L24 42', 'none', ' stroke="' + C.fireL + '" stroke-width="2.2" stroke-dasharray="3 2"') + p('M3 41Q10 46 18 42', 'none', ' stroke-width="2"') +
      rock('M27 34L31 28L36 31L34 36Z') + rock('M38 33L42 27L46 31L43 36Z') + rock('M30 22L33 18L37 20L35 24Z') + speed([[36, 14, 36, 4], [30, 16, 27, 8], [42, 16, 45, 8]], C.fireL) +
      g('translate(35 22) rotate(-20) scale(.62) translate(-26 -24)', pick())),
    // Heart of the Mountain: rock spikes burst from the ground
    wrap(rays(24, 30, 18, 23, 7, C.gold, 2.4, 200) + ground(C.moss, C.brownD) + p('M6 41L12 20L19 41Z', C.green) + p('M16 41L25 4L34 41Z', C.green) + p('M29 41L37 17L43 41Z', C.green) + p('M25 4L28 41H25Z', C.greenD, ' stroke="none" opacity=".5"') + p('M12 20L14 41H12Z', C.greenD, ' stroke="none" opacity=".5"') + p('M37 17L39 41H37Z', C.greenD, ' stroke="none" opacity=".5"') + hl('M25 9L22 30L20 30Z', 'rgba(255,255,255,.55)') + rock('M3 27L7 25L8 29L4 30Z') + rock('M41 9L45 8L45 12L41 12Z')),
  ],
  kael: [
    // Shield Bash
    wrap(speed([[2, 14, 9, 14], [1, 24, 7, 24], [2, 34, 9, 34]], C.white) + g('translate(22 24)', shieldKite(C.blue)) + p(star(40, 22, 8, 3.4, 6), C.fireL, ' stroke-width="2"')),
    // Mountain Guard: a stone shield ringed with green earth-light
    wrap(p('M24 2L42 8Q43 32 24 46Q5 32 6 8Z', 'none', ` stroke="${C.green}" stroke-width="3" opacity=".8"`) + p('M24 6L38 11Q38 31 24 42Q10 31 10 11Z', C.steel) + p('M24 6V42M10.5 19H37.5', 'none', ` stroke="${C.steelD}" stroke-width="3"`) + dot(14, 13, 1.6, O) + dot(34, 13, 1.6, O) + dot(17, 31, 1.6, O) + dot(31, 31, 1.6, O) + hl('M12 12L22 8L22 18L12 18Z', 'rgba(255,255,255,.5)')),
    // Shield Throw: the kite shield spins through the air, bouncing from foe to foe
    wrap(stick('M4 40Q10 20 22 24', C.windD, 2.4) + stick('M30 22Q38 8 46 14', C.windD, 2.4) + g('translate(26 22) rotate(-30)', shieldKite(C.blue)) + p(star(7, 41, 6, 2.6, 6), C.fireL, ' stroke-width="1.8"') + p(star(44, 13, 5, 2.2, 6), C.fireL, ' stroke-width="1.8"') + speed([[12, 10, 18, 14], [10, 16, 16, 19]], C.white)),
    // Aegis of the Mountain
    wrap(p('M1 44L15 18L21 25L30 9L47 44Z', C.stone) + p('M30 9L35 19L31 18L28 22L25 18Z', C.white, ' stroke-width="2"') + p('M15 18L18 24L14 23L12 25Z', C.white, ' stroke-width="2"') + rays(24, 30, 15, 21, 8, C.gold, 2.4, 22) + p('M24 18L34 22Q34 35 24 43Q14 35 14 22Z', C.gold) + p('M24 23L29 25Q29 33 24 38Q19 33 19 25Z', C.goldD, ' stroke="none"') + hl('M16 23L22 20L22 30Q17 28 16 23Z', 'rgba(255,255,255,.55)')),
  ],
  rokh: [
    // Sunpiercer: a single blazing arrow punches straight through
    wrap(rays(24, 24, 15, 21, 10, C.fireL, 2, 0) + c(24, 24, 11, C.fire) + c(24, 24, 6, C.fireL, ' stroke="none"') + arrow(2, 24, 0, 46, C.fireL, C.wood, C.fire)),
    // Fire Trap: a hidden fire rune, ready to burst when stepped on
    wrap(ground(C.moss, C.brownD) + p('M6 34L42 34L36 42L12 42Z', C.dark) + p(star(24, 24, 13, 5, 8), C.fire) + p(star(24, 24, 7, 3, 8, -67.5), C.fireL, ' stroke="none"') + c(24, 24, 3, '#fff6d0') + p('M8 34L4 28M40 34L44 28', 'none', ' stroke="' + C.steelD + '" stroke-width="2.4"')),
    // Vaulting Shot: Rokh leaps backward and fires down at the gap
    wrap(stick('M40 42Q30 6 8 12', C.windD, 2.4) + p('M40 44L44 36L36 36Z', C.white, ' stroke-width="2"') + arrow(10, 14, 50, 22, C.fireL, C.wood, C.fire) + arrow(14, 10, 70, 24, C.fireL, C.wood, C.fire) + p(star(26, 36, 7, 3, 8), C.fire) + ground(C.moss, C.brownD)),
    // Rain of Arrows
    wrap(p('M6 20Q2 13 9 10Q11 3 19 5Q24 0 31 4Q40 3 41 11Q47 14 43 20Z', '#5b5a7a') + p('M8 18Q24 23 41 18', 'none', ` stroke="${C.fire}" stroke-width="2.4"`) + arrow(12, 22, 90, 22, C.fireL, C.wood, C.fire) + arrow(24, 22, 90, 24, C.fireL, C.wood, C.fire) + arrow(36, 22, 90, 22, C.fireL, C.wood, C.fire)),
  ],
  ignis: [
    // Flame Vent: a roaring jet of fire spat in a straight line
    wrap(p('M2 18H12V30H2Z', C.steelD) + p('M12 21L46 12Q48 24 46 36L12 27Z', C.fire) + p('M12 22L40 18Q42 24 40 30L12 26Z', C.fireL, ' stroke="none"') + p('M12 23L28 22L28 26L12 25Z', '#fff6d0', ' stroke="none"') + sparkle(40, 6, 3, C.fireL) + sparkle(38, 42, 3, C.fireL)),
    // Cluster Bombs
    wrap(bomb(14, 34, 9) + bomb(33, 36, 8) + bomb(23, 17, 8)),
    // Rocket Jump: a blast under the boots launches Ignis skyward
    wrap(p(star(24, 40, 14, 6, 9), C.fire) + p(star(24, 40, 8, 3.4, 9, -70), C.fireL, ' stroke="none"') + p('M18 6L30 6L32 22L16 22Z', C.red) + p('M16 22L32 22L30 28L18 28Z', C.steelD) + hl('M20 8L23 8L22 20L19 20Z') + speed([[10, 6, 12, 20], [38, 6, 36, 20]], C.fireL)),
    // Furnace Overdrive: a roaring furnace core with flames bursting out of its vents
    wrap(rays(24, 26, 16, 22, 8, C.fireL, 2.4, 0) + flame(0.62, 2, 1) + flame(0.62, 26, 1) + p('M12 20H36V42H12Z', C.steelD) + p('M15 24H33V39H15Z', C.dark) +
      p('M18 27H30V36H18Z', C.fire) + p('M21 29H27V34H21Z', C.fireL, ' stroke="none"') + p('M10 18H38V22H10Z', C.steel) + dot(14, 40, 1.6, C.fireL) + dot(34, 40, 1.6, C.fireL)),
  ],
  luna: [
    // Comet Dive: Luna crashes down from the sky as a blazing comet
    wrap(p('M2 2L24 20L20 28Z', 'rgba(207,232,255,.7)', ' stroke="none"') + p('M8 2L28 18L22 22Z', C.wind) + ground(C.moss, C.brownD) + p(star(30, 28, 10, 4, 5), C.gold) + rays(30, 32, 11, 16, 7, C.fireL, 2.2, 180)),
    // Halo Shield: a glowing ring of wind and light guards the party
    wrap(c(24, 26, 20, 'rgba(255,244,184,.35)', ' stroke="none"') + p('M24 8L38 14Q38 32 24 42Q10 32 10 14Z', 'rgba(207,232,255,.6)') + p('M6 9A18 5 0 0 1 42 9A18 5 0 0 1 6 9Z', 'none', ' stroke="' + C.gold + '" stroke-width="3.4"') + sparkle(24, 25, 7, C.gold) + sparkle(40, 36, 3) + sparkle(8, 36, 3)),
    // Whirlwind: a spinning tornado that drags monsters along
    wrap(stick('M8 6H40', C.wind, 3.4) + stick('M12 15H36', C.wind, 3.2) + stick('M16 24H32', C.wind, 3) + stick('M19 32H29', C.wind, 2.8) + stick('M22 39H26', C.wind, 2.6) + speed([[4, 30, 12, 30], [36, 36, 44, 36]], C.windD) + rock('M38 18L42 15L45 19L41 21Z')),
    // Starfall
    wrap(speed([[44, 2, 34, 12], [32, 0, 24, 8], [46, 18, 38, 26]], C.wind) + p(star(28, 16, 7, 3, 5), C.gold, ' stroke-width="2"') + p(star(16, 30, 9, 3.8, 5), C.gold) + p(star(36, 32, 6, 2.6, 5), C.gold, ' stroke-width="2"') + p(star(9, 12, 4, 1.8, 5), C.white, ' stroke-width="1.8"') + speed([[30, 18, 38, 10]], C.gold)),
  ],
  nerissa: [
    // Healing Tide
    wrap(wave(34) + p('M4 30Q10 22 18 27', 'none', ` stroke="${C.white}" stroke-width="2.2"`) + heart(24, 17, 1.3) + sparkle(41, 9, 3.4) + sparkle(8, 10, 3)),
    // Riptide: a rushing current sweeps monsters away in a line
    wrap(wave(32, C.waterD, C.water) + stick('M2 22Q14 12 26 20T46 16', C.waterL, 3.4) + stick('M6 30Q16 22 28 28T46 24', C.white, 2.4) + p('M38 10L46 16L38 22Z', C.waterL) + drop(14, 10, 0.3)),
    // Bubble Prison: a monster trapped inside a big floating bubble
    wrap(c(24, 24, 20, 'rgba(191,232,255,.45)') + p('M14 30Q14 20 24 20Q34 20 34 30Z', C.greenD) + dot(20, 26, 2.2, C.white) + dot(28, 26, 2.2, C.white) + hl('M10 18A15 15 0 0 1 22 8L22 11A12 12 0 0 0 13 19Z', 'rgba(255,255,255,.85)') + c(40, 8, 3, 'rgba(191,232,255,.6)') + c(7, 40, 2.4, 'rgba(191,232,255,.6)')),
    // Leviathan's Call
    wrap(stick('M32 46Q40 30 28 22', '#3fb8a8', 8) + p('M29 23Q24 11 11 12Q6 15 9 20Q16 23 25 28Z', '#3fb8a8') + p('M14 19Q20 21 25 27', 'none', ' stroke-width="1.8"') + p('M26 14L30 6L32 15Z', C.cyan, ' stroke-width="2"') + p('M33 22L40 16L38 25Z', C.cyan, ' stroke-width="2"') + dot(17, 15, 2.2, C.gold) + dot(17, 15, 1, O) + wave(38) + sparkle(42, 8, 3.4)),
  ],
  zia: [
    // Prism Ray
    wrap('<path d="M1 27L17 24" stroke="#fff" stroke-width="4"/>' + '<path d="M30 23L47 13" stroke="#ff6a6a" stroke-width="3"/><path d="M30 24L47 20" stroke="#ffd75e" stroke-width="3"/><path d="M30 25L47 27" stroke="#8fd14f" stroke-width="3"/><path d="M30 26L47 34" stroke="#4cc0ff" stroke-width="3"/><path d="M30 27L47 41" stroke="#b48cff" stroke-width="3"/>' + p('M23 6L38 34L8 34Z', 'rgba(207,240,255,.85)') + hl('M22 12L15 28L19 28Z', 'rgba(255,255,255,.85)')),
    // Crystal Seeds: three crystals sprout from the ground
    wrap(ground(C.moss, C.brownD) + p('M8 38L12 22L16 38Z', '#8ff2ff') + p('M18 38L24 8L30 38Z', C.violet) + p('M32 38L36 20L40 38Z', '#ff8ab8') + hl('M21 34L24 14L25 34Z') + sparkle(10, 12, 3) + sparkle(40, 10, 3)),
    // Prism Step: Zia flashes forward through a rainbow, leaving shards behind
    wrap(p('M2 18L26 14L26 34L2 30Z', 'rgba(255,106,106,.45)', ' stroke="none"') + p('M2 22L26 20L26 28L2 26Z', 'rgba(143,242,255,.6)', ' stroke="none"') + p('M28 8L42 24L28 40L22 24Z', '#c9b8ff') + p('M28 8L28 40M22 24L42 24', 'none', ' stroke="' + C.violetD + '" stroke-width="1.6"') + sparkle(10, 40, 3, C.violet) + sparkle(14, 8, 3, '#8ff2ff')),
    // Prismatic Storm
    wrap((() => { const cols = ['#ff6a6a', '#ffd75e', '#8fd14f', '#4cc0ff', '#b48cff', '#ff8ab8']; let s = stick('M24 6A18 18 0 0 1 42 24', C.wind, 2.4) + stick('M24 42A18 18 0 0 1 6 24', C.wind, 2.4); cols.forEach((col, i) => { const a = (i * 60 - 80) * Math.PI / 180, x = f1(24 + Math.cos(a) * 16), y = f1(24 + Math.sin(a) * 16); s += g(`translate(${x} ${y}) rotate(${i * 60 + 10})`, p('M0 -7L4 0L0 7L-4 0Z', col, ' stroke-width="2"')); }); return s; })() + p(star(24, 24, 9, 3.6, 4), C.white) + dot(24, 24, 2.4, C.violet)),
  ],
  yuki: [
    // Shadow Step: Yuki vanishes and reappears behind the target
    wrap(c(14, 26, 11, 'rgba(60,60,110,.55)', ' stroke-dasharray="4 3"') + p('M10 26L18 26', 'none', ' stroke="' + C.waterL + '" stroke-width="2"') + stick('M14 12Q24 2 36 10', C.waterL, 2.2) + p('M32 6L38 11L31 13Z', C.waterL) + g('translate(34 30) rotate(-35) scale(.8)', dagger(C.waterL))),
    // Frost Fan
    wrap((() => { let s = ''; for (const a of [-56, -28, 0, 28, 56]) s += g(`translate(24 42) rotate(${a})`, p('M0 -6L4 -24L0 -36L-4 -24Z', C.waterL) + hl('M0 -10L1.6 -24L0 -32Z', 'rgba(255,255,255,.9)')); return s; })() + c(24, 42, 4.5, C.water)),
    // Snow Veil: a swirling snow cloud hides Yuki
    wrap(p('M4 30Q2 20 12 18Q14 8 26 10Q34 4 40 14Q48 18 44 30Z', 'rgba(223,240,255,.9)') + p('M4 30Q24 36 44 30L42 36Q24 40 6 36Z', C.windD) + snowflake(16, 22, 5, C.waterD) + snowflake(32, 20, 4, C.waterD) + snowflake(36, 42, 4, C.waterL) + snowflake(12, 42, 3.4, C.waterL)),
    // Thousand Cuts
    wrap(slash('translate(24 12) rotate(-12)', C.waterL) + slash('translate(18 24) rotate(28)', C.white) + slash('translate(30 26) rotate(-38)', C.waterL) + slash('translate(24 36) rotate(8)', C.white) + slash('translate(12 36) rotate(-60) scale(.7)', C.waterL) + slash('translate(38 12) rotate(60) scale(.7)', C.white) + sparkle(41, 38, 3.4) + sparkle(7, 10, 3)),
  ],
};

// ------------------------------------------------------------------ companion portraits (original creatures)
const eyes = (lx, rx, y, r = 3.6, iris = O, shine = C.white) => c(lx, y, r, iris, ' stroke-width="1.8"') + dot(lx + r * 0.35, y - r * 0.38, r * 0.36, shine) + c(rx, y, r, iris, ' stroke-width="1.8"') + dot(rx + r * 0.35, y - r * 0.38, r * 0.36, shine);
const blush = (lx, rx, y) => dot(lx, y, 2.4, 'rgba(255,120,150,.6)') + dot(rx, y, 2.4, 'rgba(255,120,150,.6)');
export const PET_ICONS = {
  // Pebble: a stone armadillo, banded rock shell
  pebble: wrap(p('M5 34Q4 12 24 9Q44 12 43 34Q34 40 24 40Q14 40 5 34Z', '#a39a8c') + p('M10 20Q24 13 38 20M7 27Q24 20 41 27', 'none', ' stroke="#5a5448" stroke-width="2.2"') + p('M15 32Q15 24 24 24Q33 24 33 32Q33 41 24 43Q15 41 15 32Z', '#e3c9a0') + p('M20 41Q24 46 28 41Z', '#c9a77a', ' stroke-width="2"') + eyes(20, 28, 31, 2.8) + dot(24, 38, 1.5, O) + p('M10 12L13 6L17 11Z', '#a39a8c', ' stroke-width="2"') + dot(14, 18, 2, C.moss) + dot(36, 16, 1.6, C.moss)),
  // Skyclaw: a fluffy griffin chick
  skyclaw: wrap(p('M6 26Q2 18 8 16Q8 26 14 30Z', '#f2e2b8') + p('M42 26Q46 18 40 16Q40 26 34 30Z', '#f2e2b8') + c(24, 27, 16, '#ffe9a8') + p('M18 11Q22 2 24 9Q27 1 30 11', '#ffe9a8', ' stroke-width="2"') + p('M14 36Q24 46 34 36Q24 40 14 36Z', '#fff6dc', ' stroke="none"') + eyes(18, 30, 24, 3.6) + p('M20 29L28 29L24 36Z', C.gold) + blush(13, 35, 31)),
  // Cinder: an ember fox
  cinder: wrap(p('M8 6L18 16L9 22Z', C.fire) + p('M40 6L30 16L39 22Z', C.fire) + p('M10 9L15 15L11 18Z', '#ffd0a0', ' stroke="none"') + p('M38 9L33 15L37 18Z', '#ffd0a0', ' stroke="none"') + p('M7 22Q8 12 24 12Q40 12 41 22Q42 34 24 42Q6 34 7 22Z', C.fire) + p('M8 26Q16 28 24 42Q12 38 8 26ZM40 26Q32 28 24 42Q36 38 40 26Z', '#fff2dc', ' stroke="none"') + eyes(17, 31, 25, 3.2) + p('M21 33L27 33L24 37Z', O) + p('M24 12Q20 4 24 0Q28 4 26 8Q30 6 28 13Z', C.fireL, ' stroke-width="2"')),
  // Fizzle: a fire salamander with a flame crest
  fizzle: wrap(p('M14 12Q18 2 22 10Q24 0 28 10Q32 2 34 12Z', C.fireL, ' stroke-width="2"') + p('M5 28Q5 12 24 11Q43 12 43 28Q43 40 24 41Q5 40 5 28Z', '#ff5a4a') + dot(12, 18, 2, '#ffb030') + dot(36, 17, 2.4, '#ffb030') + dot(40, 30, 1.8, '#ffb030') + eyes(15, 33, 23, 4.2, O) + p('M12 31Q24 39 36 31', 'none', ' stroke-width="2.4"') + blush(10, 38, 30) + dot(21, 28, 1.1, O) + dot(27, 28, 1.1, O)),
  // Nimbus: a cloud owl
  nimbus: wrap(p('M6 30Q2 22 9 19Q8 9 18 10Q22 3 30 8Q40 6 40 16Q47 20 43 29Q44 40 32 40H16Q4 40 6 30Z', '#eef6ff') + p('M10 12L14 4L18 11Z', '#eef6ff', ' stroke-width="2"') + p('M30 11L34 4L38 12Z', '#eef6ff', ' stroke-width="2"') + c(17, 23, 7, '#cfe2ff', ' stroke-width="2"') + c(31, 23, 7, '#cfe2ff', ' stroke-width="2"') + eyes(17, 31, 23, 4.2, '#203060') + p('M21 29L27 29L24 34Z', C.gold) + p('M12 36Q16 40 20 36M28 36Q32 40 36 36', 'none', ` stroke="${C.windD}" stroke-width="1.8"`)),
  // Shelly: a tide turtle peeking from its shell
  shelly: wrap(p('M3 38Q2 16 24 14Q46 16 45 38Z', '#2e9ab0') + p('M24 14V38M13 17L17 38M35 17L31 38M4 28H44', 'none', ' stroke="#1c6a7c" stroke-width="2"') + p('M3 38H45', 'none') + c(24, 30, 10, '#9ee09a') + eyes(20, 28, 28, 2.8) + p('M20 34Q24 37 28 34', 'none', ' stroke-width="2"') + blush(16, 32, 33) + p(`M4 10Q10 4 16 10`, 'none', ` stroke="${C.waterL}" stroke-width="2.2"`) + drop(40, 8, 0.25, C.water)),
  // Glint: a crystal moth
  glint: wrap(p('M22 22Q8 2 3 12Q2 24 20 26Z', '#e8a8ff') + p('M26 22Q40 2 45 12Q46 24 28 26Z', '#e8a8ff') + p('M21 28Q6 32 9 42Q16 44 22 32Z', '#b48cff') + p('M27 28Q42 32 39 42Q32 44 26 32Z', '#b48cff') + p('M8 12L14 16L12 22M40 12L34 16L36 22', 'none', ' stroke="#fff" stroke-width="1.6"') + `<ellipse cx="24" cy="27" rx="5" ry="10" fill="#fff0ff"/>` + eyes(22, 26, 24, 1.8) + p('M22 17Q18 8 14 6M26 17Q30 8 34 6', 'none', ' stroke-width="2"') + p(star(14, 6, 2.8, 1.1, 4), C.cyan, ' stroke-width="1.4"') + p(star(34, 6, 2.8, 1.1, 4), C.cyan, ' stroke-width="1.4"')),
  // Sleet: a frost wolf cub
  sleet: wrap(p('M8 4L18 16L8 20Z', '#e6f2fa') + p('M40 4L30 16L40 20Z', '#e6f2fa') + p('M10 8L15 15L10 17Z', '#9fd8ff', ' stroke="none"') + p('M38 8L33 15L38 17Z', '#9fd8ff', ' stroke="none"') + p('M6 24Q6 12 24 12Q42 12 42 24Q42 36 24 42Q6 36 6 24Z', '#e6f2fa') + p('M17 30Q24 26 31 30Q31 40 24 42Q17 40 17 30Z', '#ffffff', ' stroke-width="2"') + eyes(17, 31, 24, 3.4, '#2a78d0') + p('M21 31L27 31L24 35Z', O) + p('M18 12L21 6L24 12L27 6L30 12', '#ffffff', ' stroke-width="2"')),
};
export const PET_ORDER = ['pebble', 'skyclaw', 'cinder', 'fizzle', 'nimbus', 'shelly', 'glint', 'sleet'];
// hero -> companion kind (one kind per hero), used when only the hero is known
export const HERO_PET = { leo: 'pebble', kael: 'skyclaw', rokh: 'cinder', ignis: 'fizzle', luna: 'nimbus', nerissa: 'shelly', zia: 'glint', yuki: 'sleet' };
export const PET_EGG = wrap(p('M24 4Q38 6 40 28Q40 44 24 44Q8 44 8 28Q10 6 24 4Z', '#e8dcc8') + p('M10 26L16 22L22 27L28 21L34 26L39 23', 'none', ' stroke="#a08a6a" stroke-width="2"') + dot(18, 14, 2.4, C.violet) + dot(30, 34, 3, C.water) + dot(16, 36, 2, C.fire) + dot(32, 15, 1.8, C.green) + hl('M14 14Q16 8 22 7L21 10Q17 11 16 16Z', 'rgba(255,255,255,.7)'));

// ------------------------------------------------------------------ monster portraits: a creature glyph per kind, tinted
export function monsterIcon(kind, color = '#8a93b8', seen = true) {
  const body = seen ? color : '#0b0e1c', o = seen ? '' : ' stroke="#2a3360"';
  const face = seen ? eyes(18, 30, 25, kind === 'boss' ? 3.4 : 3.8, O) + p('M18 33Q24 37 30 33', 'none', ' stroke-width="2.2"') : `<text x="24" y="33" text-anchor="middle" font-size="18" font-weight="900" fill="#3a4470" stroke="none" font-family="system-ui,sans-serif">?</text>`;
  if (kind === 'boss') return wrap(p('M12 12L16 2L21 9L24 1L27 9L32 2L36 12Z', seen ? C.gold : body, o) + p('M5 30Q5 12 24 12Q43 12 43 30Q43 44 24 45Q5 44 5 30Z', body, o) + (seen ? hl('M10 22Q12 15 20 14L19 17Q14 18 13 24Z', 'rgba(255,255,255,.35)') + p('M13 21L20 24M35 21L28 24', 'none', ' stroke-width="2.6"') : '') + face);
  if (kind === 'mini') return wrap(p('M9 18L5 4L17 13Z', seen ? '#f2e8d0' : body, o) + p('M39 18L43 4L31 13Z', seen ? '#f2e8d0' : body, o) + p('M6 32Q6 13 24 13Q42 13 42 32Q42 44 24 44Q6 44 6 32Z', body, o) + (seen ? hl('M11 24Q13 17 20 16L19 19Q15 20 14 26Z', 'rgba(255,255,255,.35)') : '') + face);
  return wrap(p('M6 36Q6 14 24 12Q42 14 42 36Q42 42 36 42H12Q6 42 6 36Z', body, o) + (seen ? hl('M11 26Q13 18 20 16L19 19Q15 21 14 27Z', 'rgba(255,255,255,.35)') : '') + face);
}

// ------------------------------------------------------------------ helpers
export function skillIcon(hero, slot) { const s = SKILL_ICONS[hero]; return (s && s[slot]) || ELEMENT_ICONS.none; }
export function weaponIcon(hero) { return WEAPON_ICONS[hero] || WEAPON_ICONS.kael; }
export function elemIcon(e) { return ELEMENT_ICONS[e] || ELEMENT_ICONS.none; }
// pet icon by kind key ("pebble"), by a kind name ("Pebble the Stone Armadillo"), or by hero key
export function petIcon(kind) {
  if (!kind) return PET_EGG;
  const k = String(kind).toLowerCase();
  if (PET_ICONS[k]) return PET_ICONS[k];
  if (HERO_PET[k]) return PET_ICONS[HERO_PET[k]];
  for (const n in PET_ICONS) if (k.includes(n)) return PET_ICONS[n];
  return PET_EGG;
}
// CSS url() for an icon string (for backgrounds and ::before)
const urlCache = new Map();
export function iconUrl(svgStr) {
  let u = urlCache.get(svgStr);
  if (!u) { u = `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgStr)}")`; urlCache.set(svgStr, u); }
  return u;
}

// ------------------------------------------------------------------ social / account / map icons (chat, party, voice…)
const mic = (fill) => p('M17 8A7 7 0 0 1 31 8V22A7 7 0 0 1 17 22Z', fill) + hl('M20 9A4 4 0 0 1 24 5V12H20Z', 'rgba(255,255,255,.6)') + stick('M11 20Q11 33 24 33Q37 33 37 20', C.steel, 2.6) + line(24, 34, 24, 41, C.steel, 2.6) + line(16, 43, 32, 43, C.steel, 2.6);
const speaker = (fill) => p('M5 18H13L24 8V40L13 30H5Z', fill) + hl('M8 20H13V23H8Z', 'rgba(255,255,255,.5)');
const slashX = stick('M7 41L41 7', C.red, 3.6);
const person = (x, y, s, shirt) => g(`translate(${x} ${y}) scale(${s})`, c(0, -9, 6.5, '#ffd7a8') + p('M-11 12Q-11 0 0 0Q11 0 11 12Z', shirt));
const glass = (x, y) => c(x, y, 13, '#cfe8ff') + hl(`M${x - 9} ${y - 2}A9 9 0 0 1 ${x - 2} ${y - 9}L${x - 1} ${y - 6}A6 6 0 0 0 ${x - 6} ${y - 1}Z`, 'rgba(255,255,255,.8)') + line(x + 9, y + 9, x + 19, y + 19, C.wood, 4.4);
export const UI_ICONS = {
  travel: wrap(c(24, 24, 20, '#2a3a7a') + p('M24 8A16 16 0 1 1 8 24', 'none', ' stroke="#9fe0ff" stroke-width="3.4"') + p('M24 16A8 8 0 1 0 32 24', 'none', ' stroke="#ffffff" stroke-width="3"') + c(24, 24, 3, '#ffd75e') + p('M24 2L27 9L24 7L21 9Z', '#9fe0ff') + p('M24 46L27 39L24 41L21 39Z', '#9fe0ff')),
  chat: wrap(p('M4 9Q4 5 8 5H32Q36 5 36 9V24Q36 28 32 28H17L9 35L10 28H8Q4 28 4 24Z', C.white) + p('M24 32H32L40 40L39 32H40Q44 32 44 28V17Q44 13 40 13H39', '#9fe0ff') + dot(12, 16.5, 2.6, O) + dot(20, 16.5, 2.6, O) + dot(28, 16.5, 2.6, O)),
  party: wrap(person(13, 24, 0.8, C.blue) + person(35, 24, 0.8, C.green) + person(24, 30, 1, C.gold)),
  crown: wrap(p('M5 37L8 13L17 24L24 8L31 24L40 13L43 37Z', C.gold) + p('M5 37H43V43H5Z', C.goldD) + dot(24, 31, 3, C.red) + dot(14, 32, 2.2, C.water) + dot(34, 32, 2.2, C.green) + hl('M9 33L11 19L14 23L13 33Z', 'rgba(255,255,255,.6)')),
  micOn: wrap(mic(C.green) + `<path d="M6 12Q3 17 6 22M42 12Q45 17 42 22" stroke="${C.green}" stroke-width="2.6"/>`),
  micOff: wrap(mic(C.stone) + slashX),
  micMuted: wrap(mic(C.red) + slashX),
  invite: wrap(person(19, 26, 1.05, C.blue) + c(36, 34, 9, C.green) + p('M36 29V39M31 34H41', 'none', ` stroke="${C.white}" stroke-width="3.4"`)),
  mute: wrap(speaker(C.stone) + stick('M30 17L42 31M42 17L30 31', C.red, 3)),
  sound: wrap(speaker(C.steel) + `<path d="M30 17Q34 24 30 31M35 12Q42 24 35 36" stroke="${C.green}" stroke-width="3"/>`),
  account: wrap(c(24, 24, 20, C.blue) + c(24, 19, 7.5, '#ffd7a8') + p('M11 38Q13 28 24 28Q35 28 37 38Q31 44 24 44Q17 44 11 38Z', C.gold, ' stroke-width="2.2"')),
  logout: wrap(p('M6 6H28V16H24V10H10V38H24V32H28V42H6Z', C.wood) + p('M22 20H34V13L45 24L34 35V28H22Z', C.gold)),
  zoomIn: wrap(glass(20, 20) + p('M20 14V26M14 20H26', 'none', ' stroke-width="3.2"')),
  zoomOut: wrap(glass(20, 20) + p('M14 20H26', 'none', ' stroke-width="3.2"')),
  center: wrap(c(24, 24, 15, 'none', ` stroke="${C.white}" stroke-width="3"`) + c(24, 24, 15, 'none', ' stroke-width="1.2"') + p('M24 2V12M24 36V46M2 24H12M36 24H46', 'none', ' stroke-width="3"') + p('M24 15L31 31L24 27L17 31Z', C.gold)),
  eye: wrap(p('M3 24Q24 4 45 24Q24 44 3 24Z', C.white) + c(24, 24, 8, C.water) + dot(24, 24, 3.4, O) + dot(26.5, 21.5, 1.6, C.white)),
  eyeOff: wrap(p('M3 24Q24 4 45 24Q24 44 3 24Z', C.stone) + c(24, 24, 8, C.stoneD) + slashX),
  thermo: wrap(p('M19 8A5 5 0 0 1 29 8V28A9 9 0 1 1 19 28Z', C.white) + p('M22 18H26V31A5.5 5.5 0 1 1 22 31Z', C.fire, ' stroke="none"') + c(24, 35, 5.5, C.fire, ' stroke="none"') + p('M31 12H35M31 18H35M31 24H35', 'none', ' stroke-width="2"')),
  send: wrap(p('M4 22L44 5L33 44L23 29Z', C.water) + p('M23 29L44 5L18 25Z', C.waterL, ' stroke-width="2"')),
};
