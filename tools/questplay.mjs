#!/usr/bin/env node
// Headless play-test of the story's critical transitions (companion of tools/questcheck.mjs).
// Needs Playwright and a local server with a throw-away data folder, for example:
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .
//   node tools/questplay.mjs            (AOD_URL overrides http://127.0.0.1:8173/?q=0)
// It logs in as the game master account (created on first run) and writes test saves to localStorage.
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const URL = process.env.AOD_URL || 'http://127.0.0.1:8173/?q=0';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
let page = await ctx.newPage();
const errs = [];
page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
let fails = 0; const ok = (c, msg) => { console.log((c ? 'ok   ' : 'FAIL ') + msg); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const wait = async (fn, arg, t = 60000) => page.waitForFunction(fn, arg, { timeout: t, polling: 200 });

async function boot(save) {
  await page.goto(URL);
  await wait(() => window.AOD && window.AOD.mode === 'title', null, 120000);
  const r = await page.evaluate(async () => { let r = await AOD.G.auth.login('gamemaster', 'secret123'); if (!r || !r.ok) r = await AOD.G.auth.register('gamemaster', 'secret123'); return r; });
  if (!r || !r.ok) throw new Error('auth ' + JSON.stringify(r));
  if (save) await page.evaluate((s) => {
    const st = AOD.R.newState('leo');
    const o = { ...st, v: 2, hero: 'leo', name: 'gamemaster', x: 1000, y: 40, z: 1060, yaw: 0, wv: 7, hp: 999, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: 0, kc: 0, ended: false, playTime: 10, edits: {}, t: Date.now() + 100000, ...s };
    o.skills = [1, 1, 1, 1].map((v, i) => (i <= (o.step > 12 ? 3 : 0) ? 1 : 0));
    localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o));
  }, save);
  await page.evaluate(() => AOD.G.auth.enter());
  await wait(() => AOD.mode === 'play', null, 60000);
  await sleep(1500);
}
const ev = (fn, a) => page.evaluate(fn, a);
const closeDlg = () => ev(() => { document.querySelectorAll('#newsPop').forEach((e) => e.remove()); for (let i = 0; i < 20 && AOD.modal; i++) { const d = document.getElementById('dialog'); if (d) d.click(); } });
const idx = (f) => ev(f);

// ---- 1. a fresh hero: step 0 shows a hint, the arrow and points at Elder Rowan
await boot({ step: 0, x: 1000, y: 30, z: 1060 });
await closeDlg();
await sleep(800);
let st = await ev(() => ({ dir: document.getElementById('questDir').textContent, hint: document.getElementById('questHint').textContent, g: AOD.questWay(), elder: AOD.world.npcSpots.elder }));
ok(st.dir.includes('Elder Rowan') && / m /.test(st.dir), 'step 0 tracker arrow line: ' + st.dir);
ok(st.hint.length > 20, 'step 0 hint shown: ' + st.hint.slice(0, 70));
ok(Math.hypot(st.g.x - st.elder[0], st.g.z - st.elder[2]) < 1, 'step 0 goal = Elder Rowan');
// arrow direction: face the elder and the arrow should point up (0 deg)
st = await ev(() => { const P = AOD.P; const e = AOD.world.npcSpots.elder; return { yaw: P.yaw, dx: e[0] - P.pos.x, dz: e[2] - P.pos.z, arrow: document.querySelector('#questDir .qarrow').style.transform }; });
console.log('     arrow', JSON.stringify(st));

// ---- 2. every step: a goal where one is needed, the chain completes and ends with the ending
const res = await ev(() => {
  const out = []; const Q = AOD.quest;
  for (let i = 0; i < Q.length; i++) {
    if (AOD.P.step !== i) { out.push(`step mismatch ${AOD.P.step} != ${i}`); break; }
    const s = Q[i], g = AOD.questGoal();
    if (s.type !== 'do' && !(s.type === 'kill') && !g) out.push(`step ${i} ${s.type} has no goal`);
    if (!s.hint || !s.stuck) out.push(`step ${i} no hint`);
    AOD.advance(true);
  }
  return { out, step: AOD.P.step, ended: AOD.P.ended };
});
ok(!res.out.length, 'all steps have goals/hints and advance: ' + res.out.join('; '));
ok(res.ended, 'P.ended after the last step');
await sleep(2500);
ok(await ev(() => AOD.mode === 'cut'), 'the ending plays after the jewel');

// ---- 3. the meadow hunt: inside the city the arrow leads to a gate, outside there is no marker
const hunt = await idx(() => AOD.quest.findIndex((q) => q.id === 'firstHunt'));
await boot({ step: hunt, x: 1000, y: 30, z: 1060 }); await closeDlg(); await sleep(500);
st = await ev(() => AOD.questWay());
ok(st && /gate/.test(st.label), 'hunt in the city → ' + (st && st.label));
await ev(() => { const g = AOD.world.city.gates[0]; AOD.teleport(g.x, g.y + 2, g.z - 42); }); await sleep(600);
st = await ev(() => AOD.questWay());
ok(!st, 'hunt outside the walls → no marker');

// ---- 4. the caves: from Highpass Lodge the arrow leads to a cave mouth, inside to Lampwright Ossie
const cave = await idx(() => AOD.quest.findIndex((q) => q.type === 'talk' && q.npc === 'keeper9'));
await boot({ step: cave, x: 1000, y: 40, z: 604, level: 50 }); await closeDlg(); await sleep(500);
st = await ev(() => ({ w: AOD.questWay(), m: AOD.world.caveMouths }));
ok(st.w && /cave mouth/.test(st.w.label), 'caves from the mountains → ' + (st.w && st.w.label) + ` (${Math.round(st.w.x)},${Math.round(st.w.z)})`);
await ev(() => { const k = AOD.world.npcSpots.keeper9; AOD.teleport(k[0] + 3, k[1], k[2] + 3); }); await sleep(800);
st = await ev(() => AOD.questWay());
ok(st && /Ossie/.test(st.label), 'caves inside → ' + (st && st.label));
// ...and out again: the step after the caves guardian (Frost keeper) from Lantern Rest leads to a mouth
await ev(() => { while (AOD.quest[AOD.P.step].npc !== 'keeper5') AOD.advance(true); }); await sleep(300);
st = await ev(() => AOD.questWay());
ok(st && /way out/.test(st.label), 'leaving the caves → ' + (st && st.label));

// ---- 5. stuck hints
await ev(() => { AOD.P.stepT = 1000; }); await sleep(800);
st = await ev(() => ({ h: document.getElementById('questHint').textContent, t: [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent), q: (AOD.coachEng.dyn.stuck || '') + ' ' + ((AOD.coachEng.view && AOD.coachEng.view.text) || '') }));
ok(/💡/.test(st.h), 'stuck hint in tracker: ' + st.h.slice(0, 80));
ok(!st.t.some((x) => /Stuck\?/.test(x)) && st.q.trim().length > 10, 'stuck hint goes to Quill, not a toast: ' + st.q.trim().slice(0, 80));

// ---- 6. a waves ritual left half-way does not lock the gong (Shipwreck Cove)
const b3 = await idx(() => AOD.quest.findIndex((q) => q.type === 'boss' && q.zone === 3));
await boot({ step: b3, level: 40, x: 660, y: 40, z: 960 }); await closeDlg();
await ev(() => { const a = AOD.arenaOf(3), n = a.nodes[0]; AOD.teleport(n.x + 2, n.y + 1, n.z + 2); }); await sleep(1500);
await ev(() => AOD.useNode(3, 0)); await sleep(800);
st = await ev(() => ({ wave: AOD.rit[3] && AOD.rit[3].wave, mobs: AOD.mobs.filter((m) => m.ritual === 3).length }));
ok(st.wave === 1 && st.mobs > 0, `ritual started: wave ${st.wave}, ${st.mobs} monsters`);
await ev(() => { AOD.teleport(1000, 30, 1060); }); // run home: the wave monsters are left behind
{ const t0 = Date.now(); try { await wait(() => AOD.rit[3].wave === 0, null, 90000); } catch (e) { /* reported below */ } console.log('     reset after', (Date.now() - t0) / 1000, 's real', JSON.stringify(await ev(() => AOD.rit[3]))); }
st = await ev(() => ({ wave: AOD.rit[3] && AOD.rit[3].wave, mobs: AOD.mobs.filter((m) => m.ritual === 3).length }));
ok(st.wave === 0, `ritual put back after leaving: wave ${st.wave}, ${st.mobs} monsters left`);
// and a wave lost while standing in the arena moves on to the next one
await ev(() => { const a = AOD.arenaOf(3), n = a.nodes[0]; AOD.teleport(n.x + 2, n.y + 1, n.z + 2); }); await sleep(1500);
await ev(() => AOD.useNode(3, 0)); await sleep(800);
await ev(() => { for (const m of AOD.mobs.slice()) if (m.ritual === 3) { m.hp = 0; const i = AOD.mobs.indexOf(m); AOD.mobs.splice(i, 1); AOD.world.scene && m.model && m.model.parent && m.model.parent.remove(m.model); } });
try { await wait(() => AOD.rit[3].wave === 2 && AOD.mobs.some((m) => m.ritual === 3), null, 60000); } catch (e) { /* reported below */ }
st = await ev(() => ({ wave: AOD.rit[3] && AOD.rit[3].wave, mobs: AOD.mobs.filter((m) => m.ritual === 3).length }));
ok(st.wave === 2 && st.mobs > 0, `lost wave 1 → wave ${st.wave} with ${st.mobs} monsters`);

// ---- 7. relog keeps the step and its timer
await ev(() => { AOD.P.stepT = 200; AOD.saveGame(true); });
await sleep(500);
await boot(null); await closeDlg();
st = await ev(() => ({ step: AOD.P.step, t: AOD.P.stepT }));
ok(st.step === b3 && st.t >= 200, `relog: step ${st.step}, stepT ${Math.round(st.t)}`);

// ---- 8. travel tips: a dimension far above your level, a potion-only place
// (travel tips now go to Quill's bubble: record every tip the coach is given)
const tipsSeen = () => { if (!window.__tipHook) { window.__tipHook = 1; window.__tips = []; const E = AOD.coachEng, o = E.ev.bind(E); E.ev = (n, d, t) => { if (n === 'travelTip' && d && d.text) window.__tips.push(d.text); return o(n, d, t); }; } return window.__tips.splice(0); };
await boot({ step: 16, level: 3, x: 1000, y: 30, z: 1060 }); await closeDlg();
await ev(() => { const t = AOD.world.towns[5]; AOD.teleport(t.x + 40, 40, t.z + 40); });
{ const seen = []; for (let i = 0; i < 30 && !seen.some((x) => /level 58\+/.test(x)); i++) { await sleep(1000); seen.push(...await ev(tipsSeen)); } st = [...new Set(seen)]; }
ok(st.some((x) => /level 58\+/.test(x)), 'warning for the Frost at level 3: ' + st.join(' / ').slice(0, 160));
await ev(() => { const e = AOD.world.special.abyss.entrance; AOD.teleport(e[0] + 6, 60, e[2]); });
await ev(() => { AOD.travelTips.last = -1e9; AOD.travelTips.keys = {}; }); const seenT = []; for (let i = 0; i < 25; i++) { await sleep(1000); await ev(() => { for (const m of AOD.mobs) m.aggro = false; }); seenT.push(...await ev(tipsSeen)); }
st = [...new Set(seenT)];
ok(st.some((x) => /Bubble Brew/.test(x)), 'potion tip at the Sunken Abyss: ' + st.join(' / ').slice(0, 200));

// ---- 9. a mini boss beaten before its step counts; an old (pre-v4) save lands on the same story step
const m1 = await idx(() => AOD.quest.findIndex((q) => q.type === 'mini' && q.zone === 1));
await boot({ step: m1, level: 15, minis: { '1-0': 1 } }); await closeDlg();
try { await wait((n) => AOD.P.step > n, m1, 30000); } catch (e) { /* reported */ }
ok(await ev((n) => AOD.P.step === n + 1, m1), 'mini boss beaten earlier completes its step');
await boot({ step: 10, qv: 0 }); await closeDlg();
st = await ev(() => [AOD.P.step, AOD.quest[AOD.P.step].npc]);
ok(st[1] === 'keeper1', 'old save step 10 (Ranger Fern) migrates to ' + st.join(' '));
await boot({ step: 7, qv: 5 }); await closeDlg();
st = await ev(() => [AOD.P.step, AOD.quest[AOD.P.step].id]);
ok(st[1] === 'guardians', 'qv5 save step 7 (guardians talk) migrates to ' + st.join(' '));
// ---- 10. Quill the coach (docs/BEGINNER_COACH.md 12.2), on a phone: 844x390, touch
{
  const pctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  page = await pctx.newPage();
  page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  await page.addInitScript(() => localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true })));
  const coach = () => ev(() => {
    const vis = (e) => !!e && e.style.display !== 'none' && e.getBoundingClientRect().width > 0;
    const bub = document.querySelector('#coachLayer .c-bub'), br = vis(bub) ? bub.getBoundingClientRect() : null;
    const over = ['hpBar', 'joy', 'bossbar'].filter((id) => { const e = document.getElementById(id); if (!e || !br || !e.offsetParent) return false; const r = e.getBoundingClientRect(); return r.width > 0 && !(r.right <= br.left || r.left >= br.right || r.bottom <= br.top || r.top >= br.bottom); });
    const v = AOD.coachEng.view;
    return { id: v && v.id, mode: v && v.mode, bub: !!br, hole: vis(document.querySelector('#coachLayer .c-hole')), holes: document.querySelectorAll('#coachLayer .c-hole').length, over, dot: !!document.querySelector('#quest .q-quill.has'), collapsed: !!(v && v.collapsed), tip: !!document.getElementById('tipCard') };
  });
  // a hero waking up: Quill speaks, out of the way of the HP bar and the stick; no tip card
  await boot({ step: 0, x: 1000, y: 30, z: 1060 }); await closeDlg();
  let c = null; for (let i = 0; i < 40 && !(c && c.bub); i++) { await sleep(500); c = await coach(); }
  ok(c.bub && !c.over.length && !c.tip, 'step 0: Quill\'s bubble shows, not over HP bar / stick, no #tipCard: ' + JSON.stringify(c));
  // ignore it: the bubble collapses, a dot on Quill's face in the quest box; tapping the face brings it back
  let col = null; for (let i = 0; i < 70; i++) { await sleep(500); c = await coach(); if (c.collapsed || (c.dot && !c.bub)) { col = c; break; } }
  ok(!!col, 'ignored for a while: Quill collapses to a dot: ' + JSON.stringify(col || c));
  if (col) { await page.locator('#quest .q-quill').tap(); await sleep(800); c = await coach(); ok(c.id && !c.collapsed, 'tap Quill\'s face: the lesson comes back: ' + JSON.stringify(c)); }
  // combat: a monster next to a hero at 40% HP gives only a small nudge, never a spotlight
  const hunt = await idx(() => AOD.quest.findIndex((q) => q.id === 'firstHunt'));
  await boot({ step: hunt, x: 1000, y: 30, z: 1060 }); await closeDlg();
  await ev(() => { const g = AOD.world.city.gates[0]; AOD.teleport(g.x, g.y + 2, g.z - 42); }); await sleep(1500);
  await ev(() => { const P = AOD.P; P.hp = Math.round(P.maxHp * 0.4); P.potions = 3; AOD.R.addItem && AOD.R.addItem(P, 'potion_s', 3); const m = AOD.makeMob(0, 0, P.pos.x + 2, P.pos.y, P.pos.z + 2); m.aggro = true; });
  let spot = false, seen = []; for (let i = 0; i < 16; i++) { await sleep(500); c = await coach(); if (c.hole) spot = true; if (c.id) seen.push(c.id + ':' + c.mode); }
  ok(!spot, 'in a fight Quill never dims the screen (no spotlight): ' + [...new Set(seen)].join(' '));
  // a boss fight: the bubble never covers the boss bar
  const gl = await idx(() => AOD.quest.findIndex((q) => q.id === 'gloop'));
  await boot({ step: gl, level: 6, x: 1000, y: 30, z: 1060 }); await closeDlg();
  await ev(() => { AOD.P.hp = AOD.P.maxHp = 99999; AOD.summonBoss(0); }); let overB = [], shown = 0;
  for (let i = 0; i < 24; i++) { await sleep(500); c = await coach(); if (c.bub) shown++; if (c.over.includes('bossbar')) overB.push(c.id); }
  ok(!overB.length, `boss fight: bubble never over the boss bar (${shown} polls with a bubble) ` + overB.join(' '));
  // Quill Off: nothing shows; Coach notes still list the lessons
  await boot({ step: 0, x: 1000, y: 30, z: 1060 }); await closeDlg();
  await ev(() => { AOD.P.coach.on = 'off'; AOD.coachTick(); });
  let any = false; for (let i = 0; i < 20; i++) { await sleep(500); c = await coach(); if (c.bub || c.id) any = true; }
  ok(!any, 'Coach Quill Off: no coach view for 10 s');
  await ev(() => AOD.UI.open('guide', { tab: 'notes' })); await sleep(600);
  const rows = await ev(() => document.querySelectorAll('#panel .cnotes .cn').length);
  ok(rows > 10, 'Coach notes still list lessons with Quill off: ' + rows);
  await ev(() => AOD.UI.close());
  // game master: skip to chapter 2
  await boot({ step: 0, x: 1000, y: 30, z: 1060 }); await closeDlg();
  const before = await ev(() => ({ lv: AOD.P.level, coins: AOD.P.coins }));
  await ev(() => AOD.gmSkipBeginner('map1')); await sleep(800);
  st = await ev(() => ({ step: AOD.P.step, want: AOD.stepIdx('adopt') + 1, pet: !!AOD.P.pet, grad: AOD.P.coach.grad, gm: AOD.P.coach.gm, lv: AOD.P.level, coins: AOD.P.coins, card: !!document.getElementById('catchPop') }));
  ok(st.step === st.want && st.pet && st.grad === 1 && st.gm === 1 && st.lv > before.lv && st.coins > before.coins && st.card, 'GM "Skip to chapter 2": ' + JSON.stringify(st));
  await ev(() => { const d = document.getElementById('catchPop'); if (d) d.remove(); });
  // game master: skip coaching only (story unchanged)
  await boot({ step: 3, x: 1000, y: 30, z: 1060 }); await closeDlg();
  await ev(() => AOD.gmSkipBeginner('lessons')); await sleep(600);
  st = await ev(() => ({ step: AOD.P.step, grad: AOD.P.coach.grad, gm: AOD.P.coach.gm }));
  ok(st.step === 3 && st.grad === 1 && st.gm === 1, 'GM "Skip coaching": story step kept, coaching done: ' + JSON.stringify(st));
  await ev(() => { const d = document.getElementById('catchPop'); if (d) d.remove(); });
  // an old save (qv 6) at step 10 lands on step 12 and gets no chapter-1 spotlight
  await boot({ step: 10, qv: 6, level: 4, coach: undefined }); await closeDlg();
  st = await ev(() => ({ step: AOD.P.step, id: AOD.quest[AOD.P.step].id, legacy: AOD.P.coach.legacy }));
  ok(st.step === 12 && st.id === 'guardians' && st.legacy === 1, 'qv 6 save at step 10 → ' + JSON.stringify(st));
  let ch1 = []; for (let i = 0; i < 12; i++) { await sleep(500); c = await coach(); if (c.id && c.hole) ch1.push(c.id); }
  ok(!ch1.length, 'migrated hero: no chapter-1 spotlight: ' + ch1.join(' '));
}

console.log(errs.length ? 'page errors:\n  ' + [...new Set(errs)].slice(0, 12).join('\n  ') : 'no page errors');
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
