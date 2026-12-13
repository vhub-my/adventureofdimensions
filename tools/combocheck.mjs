#!/usr/bin/env node
// Headless test of the hero combos (js/main.js heroCombo): two heroes in one realm, Nerissa (arenaA) and Ignis (arenaB).
// Nerissa's skill soaks a monster; Ignis's fire skill sets off a Steam Burst that both heroes see; a hero never sets off
// their own priming. Needs a local server with a throw-away data folder (accounts arenaA / arenaB, password secret123;
// new accounts wait for the game master: approve them once, e.g. UPDATE users SET status = 'ok' in the test database):
//   AOD_DATA=/tmp/aod-test php -S 127.0.0.1:8173 -t .   then   node tools/combocheck.mjs   (AOD_URL overrides; SHOTS=dir)
let chromium;
try { ({ chromium } = await import('playwright')); } catch (e) { ({ chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs')); }
const BASE = (process.env.AOD_URL || 'http://127.0.0.1:8173').replace(/\/?(\?.*)?$/, ''), URL = BASE + '/?q=0', SHOTS = process.env.SHOTS || '';
const browser = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
let fails = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fails++; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const errs = [];
async function hero(name, heroKey) {
  const ctx = await browser.newContext({ viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errs.push(name + ' pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errs.push(name + ' console: ' + m.text()); });
  await page.goto(URL);
  await page.waitForFunction(() => window.AOD && AOD.mode === 'title', null, { timeout: 180000 });
  await page.evaluate(async ([n, h]) => {
    let r = await AOD.G.auth.login(n, 'secret123'); if (!r || !r.ok) await AOD.G.auth.register(n, 'secret123');
    localStorage.setItem('aod_news_seen', '9.9'); localStorage.setItem('aod_controls', JSON.stringify({ scheme: 'easy', aim: true, cam: 1, chosen: true }));
    const WM = await import('./js/world.js'), st = AOD.R.newState(h);
    const o = { ...st, v: 2, wv: WM.WORLD_VERSION || 6, hero: h, name: n, level: 30, skills: [5, 5, 5, 0], x: WM.ZONES[1].camp[0] + 40.5, y: 60, z: WM.ZONES[1].camp[1] + 0.5, yaw: 0, blocks: {}, slot: 0, home: 'village', ways: ['village'], qv: 7, fx: {}, chests: {}, step: AOD.quest.length - 2, kc: 0, ended: false, playTime: 9000, edits: {}, t: Date.now() + 100000 };
    localStorage.setItem('aod_save_v2:' + n.toLowerCase(), JSON.stringify(o));
  }, [name, heroKey]);
  await page.evaluate(() => AOD.G.auth.enter());
  try { await page.waitForFunction(() => AOD.mode === 'play', null, { timeout: 120000 }); } catch (e) { console.log(name, 'stuck:', await page.evaluate(() => [AOD.mode, AOD.modal, document.querySelector('#title, .screen.on, .on')?.id].join(' ')), errs); await page.screenshot({ path: '/tmp/claude-0/s/843726532231/scratchpad/combo/stuck.png' }); throw e; }
  await page.evaluate(() => { while (AOD.modal) AOD.closeModal(); AOD.coachEng.skipAll('b', 'gm'); AOD.hcLog = []; AOD.P.hp = AOD.P.maxHp = 99999; });
  return page;
}
const ev = (p, fn, a) => p.evaluate(fn, a);
const A = await hero('arenaA', 'nerissa'), B = await hero('arenaB', 'ignis');
// both on one spot: A at home, B beside her
const home = await ev(A, () => { const P = AOD.P; return { x: P.pos.x, y: P.pos.y, z: P.pos.z }; });
await ev(B, (h) => { AOD.teleport(h.x + 1.5, h.y + 0.5, h.z + 1); AOD.P.yaw = 0; }, home);
await ev(A, () => { AOD.P.yaw = 0; });
let seen = false; for (let i = 0; i < 40 && !seen; i++) { seen = await ev(A, () => [...AOD.others.values()].some((o) => o.name === 'arenaB')) && await ev(B, () => [...AOD.others.values()].some((o) => o.name === 'arenaA')); if (!seen) await sleep(500); }
ok(seen, 'the two heroes see each other');
// A owns one tough, still monster just in front of both
const mid = await ev(A, () => { const P = AOD.P, W = AOD.world, x = P.pos.x + 0.6, z = P.pos.z - 4, m = AOD.makeMob(1, 0, x, W.groundBelow(x, P.pos.y + 6, z) + 0.05, z, true, 'combo' + Math.random(), null);
  m.hp = m.maxHp = 1e6; m.still = true; m.aggro = false; m.elem = 'none';
  const at = m.pos.clone(); setInterval(() => { m.pos.copy(at); m.vel.set(0, 0, 0); }, 30); // a test dummy: pinned, so every hero's aim finds it
  return m.id; });
let onB = false; for (let i = 0; i < 30 && !onB; i++) { onB = await ev(B, (id) => AOD.mobs.some((m) => m.id === id), mid); if (!onB) await sleep(300); }
ok(onB, 'the other hero sees the monster');
const cast = (p, i, ms = 900) => ev(p, async ([i, ms]) => { AOD.P.cds[i] = 0; AOD.useSkill(i); await new Promise((r) => setTimeout(r, ms)); }, [i, ms]);
const prime = () => ev(A, (id) => { const m = AOD.mobs.find((q) => q.id === id); const c = m && m.co || {}; return Object.fromEntries(Object.entries(c).map(([k, v]) => [k, { left: +(v.t - AOD.gameTime()).toFixed(1), by: v.by === AOD.net.id ? 'A' : 'B' }])); }, mid);
// a hero cannot set off their own priming: Ignis burns it, then Ignis again
await cast(B, 0, 1200); await cast(B, 0, 1200);
let p = await prime();
ok(p.burning && p.burning.by === 'B' && !(await ev(A, () => AOD.hcLog.length)), `Ignis primes it Burning, and his own second hit is no combo (${JSON.stringify(p)})`);
// Nerissa soaks it (Riptide), Ignis sets it off (Flame Vent): Steam Burst
await cast(A, 1, 1500); p = await prime();
ok(p.soaked && p.soaked.by === 'A', `Nerissa's Riptide soaks it (${JSON.stringify(p)})`);
const hp0 = await ev(A, (id) => AOD.mobs.find((q) => q.id === id).hp, mid);
for (const pg of [A, B]) await ev(pg, () => { while (AOD.modal) AOD.closeModal(); for (const b of document.querySelectorAll('button')) if (/Let.s go/.test(b.textContent) && b.offsetParent) b.click(); });
await cast(B, 0, 350); if (SHOTS) await B.screenshot({ path: SHOTS + '/combo-B.png' }); await sleep(1150);
const la = await ev(A, () => AOD.hcLog.slice()), lb = await ev(B, () => AOD.hcLog.slice()), hp1 = await ev(A, (id) => AOD.mobs.find((q) => q.id === id).hp, mid);
ok(la.includes('steam') && lb.includes('steam'), `Steam Burst, seen by both heroes (A ${la}, B ${lb}; monster lost ${Math.round(hp0 - hp1)})`);
ok(!(await prime()).soaked, 'the combo uses up the soak');
ok(!errs.length, 'no page errors' + (errs.length ? ': ' + errs.slice(0, 4).join(' || ') : ''));
await browser.close();
console.log(fails ? `${fails} failure(s)` : 'all passed');
process.exit(fails ? 1 : 0);
