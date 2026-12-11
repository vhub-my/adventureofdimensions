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
const page = await ctx.newPage();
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
    const o = { ...st, v: 2, hero: 'leo', name: 'gamemaster', x: 640, y: 40, z: 700, yaw: 0, hp: 999, blocks: {}, slot: 0, home: 'home', ways: ['village'], qv: 6, fx: {}, chests: {}, step: 0, kc: 0, ended: false, playTime: 10, edits: {}, t: Date.now() + 100000, ...s };
    o.skills = [1, 1, 1, 1].map((v, i) => (i <= (o.step > 12 ? 3 : 0) ? 1 : 0));
    localStorage.setItem('aod_save_v2:gamemaster', JSON.stringify(o));
  }, save);
  await page.evaluate(() => AOD.G.auth.enter());
  await wait(() => AOD.mode === 'play', null, 60000);
  await sleep(1500);
}
const ev = (fn, a) => page.evaluate(fn, a);
const closeDlg = () => ev(() => { for (let i = 0; i < 20 && AOD.modal; i++) { const d = document.getElementById('dialog'); if (d) d.click(); } });
const idx = (f) => ev(f);

// ---- 1. a fresh hero: step 0 shows a hint, the arrow and points at Elder Rowan
await boot({ step: 0, x: 640, y: 30, z: 700 });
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
await boot({ step: hunt, x: 640, y: 30, z: 700 }); await closeDlg(); await sleep(500);
st = await ev(() => AOD.questWay());
ok(st && /gate/.test(st.label), 'hunt in the city → ' + (st && st.label));
await ev(() => { const g = AOD.world.city.gates[0]; AOD.teleport(g.x, g.y + 2, g.z - 30); }); await sleep(600);
st = await ev(() => AOD.questWay());
ok(!st, 'hunt outside the walls → no marker');

// ---- 4. the caves: from Highpass Lodge the arrow leads to a cave mouth, inside to Lampwright Ossie
const cave = await idx(() => AOD.quest.findIndex((q) => q.type === 'talk' && q.npc === 'keeper9'));
await boot({ step: cave, x: 640, y: 40, z: 470, level: 50 }); await closeDlg(); await sleep(500);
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
st = await ev(() => ({ h: document.getElementById('questHint').textContent, t: [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent) }));
ok(/💡/.test(st.h), 'stuck hint in tracker: ' + st.h.slice(0, 80));
ok(st.t.some((x) => /Stuck\?/.test(x)), 'stuck toast');

// ---- 6. a waves ritual left half-way does not lock the gong (Shipwreck Cove)
const b3 = await idx(() => AOD.quest.findIndex((q) => q.type === 'boss' && q.zone === 3));
await boot({ step: b3, level: 40, x: 660, y: 40, z: 960 }); await closeDlg();
await ev(() => { const a = AOD.arenaOf(3), n = a.nodes[0]; AOD.teleport(n.x + 2, n.y + 1, n.z + 2); }); await sleep(1500);
await ev(() => AOD.useNode(3, 0)); await sleep(800);
st = await ev(() => ({ wave: AOD.rit[3] && AOD.rit[3].wave, mobs: AOD.mobs.filter((m) => m.ritual === 3).length }));
ok(st.wave === 1 && st.mobs > 0, `ritual started: wave ${st.wave}, ${st.mobs} monsters`);
await ev(() => { AOD.teleport(640, 30, 700); }); // run home: the wave monsters are left behind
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
await boot({ step: 16, level: 3, x: 640, y: 30, z: 700 }); await closeDlg();
await ev(() => { const t = AOD.world.towns[5]; AOD.teleport(t.x + 40, 40, t.z + 40); });
{ const seen = []; for (let i = 0; i < 30 && !seen.some((x) => /level 58\+/.test(x)); i++) { await sleep(1000); seen.push(...await ev(() => [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent))); } st = [...new Set(seen)]; }
ok(st.some((x) => /level 58\+/.test(x)), 'warning for the Frost at level 3: ' + st.join(' / ').slice(0, 160));
await ev(() => { const e = AOD.world.special.abyss.entrance; AOD.teleport(e[0] + 6, 60, e[2]); });
await ev(() => { AOD.travelTips.last = -1e9; AOD.travelTips.keys = {}; }); const seenT = []; for (let i = 0; i < 25; i++) { await sleep(1000); await ev(() => { for (const m of AOD.mobs) m.aggro = false; }); seenT.push(...await ev(() => [...document.querySelectorAll('#toasts .toast')].map((x) => x.textContent))); }
st = [...new Set(seenT)];
ok(st.some((x) => /just ahead/.test(x) && /Bubble Brew/.test(x)), 'potion tip at the Sunken Abyss: ' + st.join(' / ').slice(0, 200));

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
console.log(errs.length ? 'page errors:\n  ' + [...new Set(errs)].slice(0, 12).join('\n  ') : 'no page errors');
await browser.close();
console.log(fails ? `${fails} FAILED` : 'all passed');
process.exit(fails ? 1 : 0);
